<?php

namespace App\Services\Integrations;

use App\Models\ApiIntegration;
use App\Models\Campaign;
use App\Models\MarketingAccount;
use Illuminate\Support\Facades\Http;
use RuntimeException;

class GoogleAdsClient
{
    private const ADS_API_BASE = 'https://googleads.googleapis.com/v18';

    public function refreshAccessToken(ApiIntegration $integration): string
    {
        $creds = $integration->getCredentials();
        foreach (['client_id', 'client_secret', 'refresh_token'] as $required) {
            if (empty($creds[$required])) {
                throw new RuntimeException("Google Ads OAuth credential '{$required}' is missing.");
            }
        }

        $response = Http::asForm()->timeout(15)->post('https://oauth2.googleapis.com/token', [
            'client_id' => $creds['client_id'],
            'client_secret' => $creds['client_secret'],
            'refresh_token' => $creds['refresh_token'],
            'grant_type' => 'refresh_token',
        ]);

        if ($response->failed() || ! $response->json('access_token')) {
            $err = $response->json('error_description') ?? $response->body();
            $integration->update(['last_error' => $err, 'last_health_check_at' => now()]);
            throw new RuntimeException('Google OAuth token refresh failed: '.$err);
        }

        return $response->json('access_token');
    }

    public function testConnection(ApiIntegration $integration): array
    {
        $creds = $integration->getCredentials();
        if (empty($creds['developer_token']) || empty($creds['customer_id'])) {
            throw new RuntimeException('Google Ads developer_token or customer_id is missing.');
        }

        $accessToken = $this->refreshAccessToken($integration);
        $customerId = preg_replace('/\D+/', '', $creds['customer_id']);

        $response = Http::timeout(15)
            ->withToken($accessToken)
            ->withHeaders([
                'developer-token' => $creds['developer_token'],
            ])
            ->post(self::ADS_API_BASE."/customers/{$customerId}/googleAds:search", [
                'query' => 'SELECT customer.id, customer.descriptive_name FROM customer LIMIT 1',
            ]);

        if ($response->failed()) {
            $err = $response->json('error.message') ?? $response->body();
            $integration->update(['last_error' => $err, 'last_health_check_at' => now()]);
            throw new RuntimeException('Google Ads API error: '.$err);
        }

        $integration->update(['last_error' => null, 'last_health_check_at' => now(), 'is_active' => true]);

        return $response->json();
    }

    public function syncCampaigns(ApiIntegration $integration, MarketingAccount $account): int
    {
        $creds = $integration->getCredentials();
        $accessToken = $this->refreshAccessToken($integration);
        $customerId = preg_replace('/\D+/', '', (string) ($account->external_account_id ?: ($creds['customer_id'] ?? '')));

        if ($customerId === '' || empty($creds['developer_token'])) {
            throw new RuntimeException('Google Ads customer_id or developer_token is missing.');
        }

        $response = Http::timeout(20)
            ->withToken($accessToken)
            ->withHeaders(['developer-token' => $creds['developer_token']])
            ->post(self::ADS_API_BASE."/customers/{$customerId}/googleAds:search", [
                'query' => 'SELECT campaign.id, campaign.name, campaign.status, metrics.impressions, metrics.clicks, metrics.cost_micros, metrics.conversions FROM campaign WHERE segments.date DURING LAST_30_DAYS',
            ]);

        if ($response->failed()) {
            $err = $response->json('error.message') ?? $response->body();
            $integration->update(['last_error' => $err, 'last_health_check_at' => now()]);
            throw new RuntimeException('Google Ads campaign sync failed: '.$err);
        }

        $synced = 0;
        foreach ($response->json('results', []) as $row) {
            $c = $row['campaign'] ?? [];
            $m = $row['metrics'] ?? [];
            if (empty($c['id'])) {
                continue;
            }

            Campaign::updateOrCreate(
                ['external_campaign_id' => (string) $c['id']],
                [
                    'marketing_account_id' => $account->id,
                    'platform' => 'google_ads',
                    'name' => $c['name'] ?? 'Google Campaign '.$c['id'],
                    'status' => strtolower($c['status'] ?? 'active'),
                    'impressions' => (int) ($m['impressions'] ?? 0),
                    'clicks' => (int) ($m['clicks'] ?? 0),
                    'spend' => isset($m['costMicros']) ? ((float) $m['costMicros']) / 1_000_000 : 0,
                    'conversions_count' => (int) round((float) ($m['conversions'] ?? 0)),
                    'last_synced_at' => now(),
                ]
            );
            $synced++;
        }

        $integration->update(['last_error' => null, 'last_health_check_at' => now()]);

        return $synced;
    }
}
