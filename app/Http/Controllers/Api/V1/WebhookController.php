<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\ApiIntegration;
use App\Models\WebhookLog;
use App\Services\Integrations\MetaClient;
use App\Services\LeadCaptureService;
use App\Services\WhatsAppAutomationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Throwable;

class WebhookController extends Controller
{
    public function verifyMeta(Request $request): Response|JsonResponse
    {
        return $this->handleHubVerification($request, 'meta_lead_ads');
    }

    public function verifyWhatsapp(Request $request): Response|JsonResponse
    {
        return $this->handleHubVerification($request, 'whatsapp_cloud');
    }

    public function handleMeta(Request $request, MetaClient $meta, LeadCaptureService $capture): JsonResponse
    {
        $integration = ApiIntegration::where('provider', 'meta_lead_ads')->where('is_active', true)->latest('id')->first();
        $rawBody = $request->getContent();
        $signature = $request->header('X-Hub-Signature-256');
        $secret = $integration?->getWebhookSecret() ?: config('services.meta.app_secret');

        if (! $meta->verifyWebhookSignature($rawBody, $signature, $secret)) {
            WebhookLog::create([
                'provider' => 'meta_lead_ads',
                'event_type' => 'leadgen',
                'signature_valid' => false,
                'http_status' => 401,
                'payload_json' => $request->all(),
                'processing_status' => 'failed',
                'error_message' => 'Invalid X-Hub-Signature-256 header.',
                'received_at' => now(),
            ]);

            return response()->json(['error' => 'Invalid webhook signature'], 401);
        }

        $processed = 0;
        foreach ($request->input('entry', []) as $entry) {
            foreach ($entry['changes'] ?? [] as $change) {
                if (($change['field'] ?? '') !== 'leadgen') {
                    continue;
                }
                $leadgenId = $change['value']['leadgen_id'] ?? null;
                if (! $leadgenId) {
                    continue;
                }

                $log = WebhookLog::create([
                    'provider' => 'meta_lead_ads',
                    'event_type' => 'leadgen',
                    'idempotency_key' => $leadgenId,
                    'signature_valid' => true,
                    'http_status' => 200,
                    'payload_json' => $change,
                    'processing_status' => 'received',
                    'received_at' => now(),
                ]);

                try {
                    if (! $integration) {
                        throw new \RuntimeException('No active Meta Lead Ads integration configured to fetch leadgen details.');
                    }
                    $details = $meta->fetchLeadGenDetails($integration, $leadgenId);
                    $fields = collect($details['field_data'] ?? [])->mapWithKeys(fn ($f) => [$f['name'] => $f['values'][0] ?? null]);
                    $platform = ($details['platform'] ?? 'fb') === 'ig' ? 'instagram_lead_ad' : 'facebook_lead_ad';

                    $capture->capture([
                        'customer_name' => $fields->get('full_name') ?? $fields->get('first_name') ?? 'Meta Ad Lead',
                        'phone' => $fields->get('phone_number') ?? '',
                        'email' => $fields->get('email'),
                        'source_code' => $platform,
                        'external_lead_id' => $leadgenId,
                        'external_campaign_id' => $details['campaign_id'] ?? null,
                    ]);

                    $log->update(['processing_status' => 'processed']);
                    $processed++;
                } catch (Throwable $e) {
                    $log->update(['processing_status' => 'failed', 'error_message' => $e->getMessage()]);
                }
            }
        }

        return response()->json(['status' => 'ok', 'processed' => $processed]);
    }

    public function handleWhatsapp(Request $request, MetaClient $meta, WhatsAppAutomationService $waService): JsonResponse
    {
        $integration = ApiIntegration::where('provider', 'whatsapp_cloud')->latest('id')->first();
        $rawBody = $request->getContent();
        $signature = $request->header('X-Hub-Signature-256');
        $secret = $integration?->getWebhookSecret() ?: config('services.whatsapp.app_secret');

        if (! $meta->verifyWebhookSignature($rawBody, $signature, $secret)) {
            WebhookLog::create([
                'provider' => 'whatsapp_cloud',
                'event_type' => 'messages',
                'signature_valid' => false,
                'http_status' => 401,
                'payload_json' => $request->all(),
                'processing_status' => 'failed',
                'error_message' => 'Invalid X-Hub-Signature-256 header.',
                'received_at' => now(),
            ]);

            return response()->json(['error' => 'Invalid webhook signature'], 401);
        }

        $processed = 0;
        foreach ($request->input('entry', []) as $entry) {
            foreach ($entry['changes'] ?? [] as $change) {
                $value = $change['value'] ?? [];
                $contacts = collect($value['contacts'] ?? [])->keyBy('wa_id');

                foreach ($value['messages'] ?? [] as $message) {
                    $wamid = $message['id'] ?? null;
                    $from = $message['from'] ?? '';
                    $profileName = $contacts->get($from)['profile']['name'] ?? 'WhatsApp Customer';

                    $text = $message['text']['body'] ?? '';
                    $interactiveId = $message['interactive']['list_reply']['id']
                        ?? $message['interactive']['button_reply']['id']
                        ?? null;
                    if (! $text && $interactiveId) {
                        $text = $message['interactive']['list_reply']['title']
                            ?? $message['interactive']['button_reply']['title']
                            ?? '';
                    }

                    $log = WebhookLog::create([
                        'provider' => 'whatsapp_cloud',
                        'event_type' => 'message',
                        'idempotency_key' => $wamid,
                        'signature_valid' => true,
                        'http_status' => 200,
                        'payload_json' => $message,
                        'processing_status' => 'received',
                        'received_at' => now(),
                    ]);

                    try {
                        $result = $waService->handleInboundMessage([
                            'from' => $from,
                            'wamid' => $wamid,
                            'text' => $text,
                            'interactive_id' => $interactiveId,
                            'profile_name' => $profileName,
                            'referral_source_id' => $message['referral']['source_id'] ?? null,
                            'referral_campaign' => $message['referral']['headline'] ?? null,
                        ]);

                        $log->update(['processing_status' => $result['status'] === 'duplicate_ignored' ? 'duplicate_ignored' : 'processed']);
                        $processed++;
                    } catch (Throwable $e) {
                        $log->update(['processing_status' => 'failed', 'error_message' => $e->getMessage()]);
                    }
                }
            }
        }

        return response()->json(['status' => 'ok', 'processed' => $processed]);
    }

    private function handleHubVerification(Request $request, string $provider): Response|JsonResponse
    {
        $integration = ApiIntegration::where('provider', $provider)->latest('id')->first();
        $expectedToken = $integration?->getVerifyToken() ?: config('services.meta.verify_token');

        if (
            $request->query('hub_mode') === 'subscribe'
            && $expectedToken
            && hash_equals($expectedToken, (string) $request->query('hub_verify_token'))
        ) {
            return response((string) $request->query('hub_challenge'), 200);
        }

        return response()->json(['error' => 'Webhook verification failed'], 403);
    }
}
