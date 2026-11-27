<?php

namespace App\Services\Integrations;

use App\Models\ApiIntegration;
use App\Models\Campaign;
use App\Models\MarketingAccount;
use Illuminate\Support\Facades\Http;
use RuntimeException;

class MetaClient
{
    private const GRAPH_BASE = 'https://graph.facebook.com/v21.0';

    public function verifyWebhookSignature(string $rawPayload, ?string $signatureHeader, ?string $appSecret): bool
    {
        if (! $signatureHeader || ! $appSecret || ! str_starts_with($signatureHeader, 'sha256=')) {
            return false;
        }

        $expected = 'sha256='.hash_hmac('sha256', $rawPayload, $appSecret);

        return hash_equals($expected, $signatureHeader);
    }

    public function testConnection(ApiIntegration $integration): array
    {
        $creds = $integration->getCredentials();
        $token = $creds['access_token'] ?? null;

        if (! $token) {
            throw new RuntimeException('Meta integration is missing an OAuth/System User access_token.');
        }

        $response = Http::timeout(15)
            ->withToken($token)
            ->get(self::GRAPH_BASE.'/me', ['fields' => 'id,name']);

        if ($response->failed()) {
            $message = $response->json('error.message') ?? $response->body();
            $integration->update([
                'last_health_check_at' => now(),
                'last_error' => $message,
            ]);

            throw new RuntimeException('Meta Graph API error: '.$message);
        }

        $integration->update([
            'last_health_check_at' => now(),
            'last_error' => null,
            'is_active' => true,
        ]);

        return $response->json();
    }

    public function fetchLeadGenDetails(ApiIntegration $integration, string $leadgenId): array
    {
        $creds = $integration->getCredentials();
        $token = $creds['access_token'] ?? null;

        if (! $token) {
            throw new RuntimeException('Meta Lead Ads integration has no access_token configured.');
        }

        $response = Http::timeout(15)
            ->withToken($token)
            ->get(self::GRAPH_BASE.'/'.$leadgenId, [
                'fields' => 'id,created_time,field_data,ad_id,ad_name,adset_id,campaign_id,campaign_name,form_id,platform',
            ]);

        if ($response->failed()) {
            throw new RuntimeException('Failed fetching Meta Leadgen '.$leadgenId.': '.($response->json('error.message') ?? $response->body()));
        }

        return $response->json();
    }

    public function syncCampaignsAndInsights(ApiIntegration $integration, MarketingAccount $account): int
    {
        $creds = $integration->getCredentials();
        $token = $creds['access_token'] ?? null;

        if (! $token || ! $account->external_account_id) {
            throw new RuntimeException('Meta access_token or Ad Account ID is missing.');
        }

        $adAccountId = str_starts_with($account->external_account_id, 'act_')
            ? $account->external_account_id
            : 'act_'.$account->external_account_id;

        $response = Http::timeout(20)
            ->withToken($token)
            ->get(self::GRAPH_BASE.'/'.$adAccountId.'/campaigns', [
                'fields' => 'id,name,status,daily_budget,lifetime_budget,insights.date_preset(last_30d){spend,impressions,clicks,actions}',
                'limit' => 50,
            ]);

        if ($response->failed()) {
            $error = $response->json('error.message') ?? $response->body();
            $integration->update(['last_error' => $error, 'last_health_check_at' => now()]);
            throw new RuntimeException('Meta Marketing API sync failed: '.$error);
        }

        $synced = 0;
        foreach ($response->json('data', []) as $item) {
            $insights = $item['insights']['data'][0] ?? [];
            $platform = str_contains(strtolower($item['name'] ?? ''), 'insta') ? 'instagram' : 'facebook';

            Campaign::updateOrCreate(
                ['external_campaign_id' => $item['id']],
                [
                    'marketing_account_id' => $account->id,
                    'platform' => $platform,
                    'name' => $item['name'],
                    'status' => strtolower($item['status'] ?? 'active'),
                    'budget' => isset($item['daily_budget']) ? ((float) $item['daily_budget']) / 100 : 0,
                    'spend' => (float) ($insights['spend'] ?? 0),
                    'impressions' => (int) ($insights['impressions'] ?? 0),
                    'clicks' => (int) ($insights['clicks'] ?? 0),
                    'last_synced_at' => now(),
                ]
            );
            $synced++;
        }

        $integration->update(['last_error' => null, 'last_health_check_at' => now()]);

        return $synced;
    }
}
