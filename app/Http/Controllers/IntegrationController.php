<?php

namespace App\Http\Controllers;

use App\Models\ApiIntegration;
use App\Models\MarketingAccount;
use App\Models\WebhookLog;
use App\Services\AuditLogger;
use App\Services\Integrations\GoogleAdsClient;
use App\Services\Integrations\MetaClient;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\View\View;
use Throwable;

class IntegrationController extends Controller
{
    public function index(): View
    {
        $integrations = ApiIntegration::latest('id')->get();
        $webhookLogs = WebhookLog::latest('received_at')->limit(25)->get();

        return view('integrations.index', compact('integrations', 'webhookLogs'));
    }

    public function store(Request $request, AuditLogger $audit): RedirectResponse
    {
        $validated = $request->validate([
            'provider' => ['required', 'in:meta_marketing,meta_lead_ads,whatsapp_cloud,google_ads'],
            'display_name' => ['required', 'string', 'max:150'],
            'access_token' => ['nullable', 'string'],
            'phone_number_id' => ['nullable', 'string', 'max:100'],
            'waba_id' => ['nullable', 'string', 'max:100'],
            'ad_account_id' => ['nullable', 'string', 'max:100'],
            'client_id' => ['nullable', 'string', 'max:200'],
            'client_secret' => ['nullable', 'string', 'max:200'],
            'refresh_token' => ['nullable', 'string'],
            'developer_token' => ['nullable', 'string', 'max:200'],
            'customer_id' => ['nullable', 'string', 'max:100'],
            'webhook_secret' => ['nullable', 'string', 'max:255'],
            'verify_token' => ['nullable', 'string', 'max:255'],
            'token_expires_at' => ['nullable', 'date'],
        ]);

        $credentials = array_filter([
            'access_token' => $validated['access_token'] ?? null,
            'phone_number_id' => $validated['phone_number_id'] ?? null,
            'waba_id' => $validated['waba_id'] ?? null,
            'ad_account_id' => $validated['ad_account_id'] ?? null,
            'client_id' => $validated['client_id'] ?? null,
            'client_secret' => $validated['client_secret'] ?? null,
            'refresh_token' => $validated['refresh_token'] ?? null,
            'developer_token' => $validated['developer_token'] ?? null,
            'customer_id' => $validated['customer_id'] ?? null,
        ], fn ($v) => $v !== null && $v !== '');

        $integration = new ApiIntegration([
            'provider' => $validated['provider'],
            'display_name' => $validated['display_name'],
            'token_expires_at' => $validated['token_expires_at'] ?? null,
            'is_active' => false,
            'created_by_user_id' => $request->user()->id,
        ]);
        $integration->setCredentials($credentials);
        $integration->setWebhookSecret($validated['webhook_secret'] ?? null);
        $integration->setVerifyToken($validated['verify_token'] ?? null);
        $integration->save();

        if (in_array($validated['provider'], ['meta_marketing', 'google_ads'], true)) {
            $extAccountId = $validated['provider'] === 'meta_marketing'
                ? ($validated['ad_account_id'] ?? null)
                : ($validated['customer_id'] ?? null);

            if ($extAccountId) {
                MarketingAccount::create([
                    'platform' => $validated['provider'] === 'meta_marketing' ? 'meta' : 'google_ads',
                    'account_name' => $validated['display_name'],
                    'external_account_id' => $extAccountId,
                    'api_integration_id' => $integration->id,
                    'status' => 'active',
                ]);
            }
        }

        $audit->logAudit('integration.created', $integration, [], ['provider' => $integration->provider, 'display_name' => $integration->display_name]);

        return back()->with('success', "Encrypted integration '{$integration->display_name}' saved. Run 'Test Connection' to verify live API credentials.");
    }

    public function testConnection(ApiIntegration $integration, MetaClient $meta, GoogleAdsClient $google): RedirectResponse
    {
        try {
            if (in_array($integration->provider, ['meta_marketing', 'meta_lead_ads'], true)) {
                $res = $meta->testConnection($integration);

                return back()->with('success', 'Meta Graph API verified: '.($res['name'] ?? $res['id'] ?? 'Connected'));
            }

            if ($integration->provider === 'whatsapp_cloud') {
                $creds = $integration->getCredentials();
                $phoneId = $creds['phone_number_id'] ?? null;
                $token = $creds['access_token'] ?? null;
                if (! $phoneId || ! $token) {
                    throw new \RuntimeException('WhatsApp phone_number_id or access_token missing.');
                }

                $response = Http::timeout(15)->withToken($token)->get("https://graph.facebook.com/v21.0/{$phoneId}");
                if ($response->failed()) {
                    $err = $response->json('error.message') ?? $response->body();
                    $integration->update(['last_health_check_at' => now(), 'last_error' => $err, 'is_active' => false]);
                    throw new \RuntimeException($err);
                }

                $integration->update(['last_health_check_at' => now(), 'last_error' => null, 'is_active' => true]);

                return back()->with('success', 'WhatsApp Business Cloud API verified: '.($response->json('display_phone_number') ?? $phoneId));
            }

            if ($integration->provider === 'google_ads') {
                $google->testConnection($integration);

                return back()->with('success', 'Google Ads API OAuth & customer connection verified.');
            }

            return back()->with('error', 'Unsupported provider.');
        } catch (Throwable $e) {
            return back()->with('error', 'Connection verification failed: '.$e->getMessage());
        }
    }
}
