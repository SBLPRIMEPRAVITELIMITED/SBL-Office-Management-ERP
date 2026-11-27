<?php

namespace App\Services\Integrations;

use App\Models\ApiIntegration;
use App\Models\Lead;
use App\Models\WhatsappConversation;
use App\Models\WhatsappMessage;
use Illuminate\Support\Facades\Http;
use RuntimeException;

class WhatsAppCloudClient
{
    private const GRAPH_BASE = 'https://graph.facebook.com/v21.0';

    public function getActiveIntegration(): ?ApiIntegration
    {
        return ApiIntegration::where('provider', 'whatsapp_cloud')
            ->where('is_active', true)
            ->latest('id')
            ->first();
    }

    public function sendText(WhatsappConversation $conversation, Lead $lead, string $text): WhatsappMessage
    {
        return $this->dispatchMessage($conversation, $lead, 'text', $text, [
            'messaging_product' => 'whatsapp',
            'recipient_type' => 'individual',
            'to' => ltrim($lead->phone_e164, '+'),
            'type' => 'text',
            'text' => ['preview_url' => false, 'body' => $text],
        ]);
    }

    public function sendInteractiveButtons(WhatsappConversation $conversation, Lead $lead, string $bodyText, array $buttons): WhatsappMessage
    {
        $formattedButtons = array_map(fn ($btn) => [
            'type' => 'reply',
            'reply' => [
                'id' => (string) $btn['id'],
                'title' => mb_substr((string) $btn['title'], 0, 20),
            ],
        ], array_slice($buttons, 0, 3));

        return $this->dispatchMessage($conversation, $lead, 'interactive_button', $bodyText, [
            'messaging_product' => 'whatsapp',
            'recipient_type' => 'individual',
            'to' => ltrim($lead->phone_e164, '+'),
            'type' => 'interactive',
            'interactive' => [
                'type' => 'button',
                'body' => ['text' => $bodyText],
                'action' => ['buttons' => $formattedButtons],
            ],
        ]);
    }

    public function sendInteractiveList(WhatsappConversation $conversation, Lead $lead, string $bodyText, string $buttonLabel, string $sectionTitle, array $rows): WhatsappMessage
    {
        $formattedRows = array_map(fn ($row) => [
            'id' => (string) $row['id'],
            'title' => mb_substr((string) $row['title'], 0, 24),
            'description' => isset($row['description']) ? mb_substr((string) $row['description'], 0, 72) : '',
        ], array_slice($rows, 0, 10));

        return $this->dispatchMessage($conversation, $lead, 'interactive_list', $bodyText, [
            'messaging_product' => 'whatsapp',
            'recipient_type' => 'individual',
            'to' => ltrim($lead->phone_e164, '+'),
            'type' => 'interactive',
            'interactive' => [
                'type' => 'list',
                'body' => ['text' => $bodyText],
                'action' => [
                    'button' => mb_substr($buttonLabel, 0, 20),
                    'sections' => [[
                        'title' => mb_substr($sectionTitle, 0, 24),
                        'rows' => $formattedRows,
                    ]],
                ],
            ],
        ]);
    }

    public function sendApprovedTemplate(WhatsappConversation $conversation, Lead $lead, string $templateName, string $languageCode = 'en', array $components = []): WhatsappMessage
    {
        return $this->dispatchMessage($conversation, $lead, 'template', "[Template: {$templateName}]", [
            'messaging_product' => 'whatsapp',
            'to' => ltrim($lead->phone_e164, '+'),
            'type' => 'template',
            'template' => [
                'name' => $templateName,
                'language' => ['code' => $languageCode],
                'components' => $components,
            ],
        ], $templateName);
    }

    private function dispatchMessage(
        WhatsappConversation $conversation,
        Lead $lead,
        string $messageType,
        string $bodyText,
        array $payload,
        ?string $templateName = null
    ): WhatsappMessage {
        if (in_array($lead->consent_status, ['opted_out', 'do_not_contact'], true)) {
            throw new RuntimeException('Outbound WhatsApp message blocked: customer has opted out / DNC.');
        }

        if ($messageType !== 'template' && ! $conversation->isWithinCustomerServiceWindow()) {
            throw new RuntimeException('24-hour customer service window expired. An approved WhatsApp template is required.');
        }

        $integration = $this->getActiveIntegration();
        if (! $integration) {
            return WhatsappMessage::create([
                'whatsapp_conversation_id' => $conversation->id,
                'lead_id' => $lead->id,
                'direction' => 'outbound',
                'message_type' => $messageType,
                'template_name' => $templateName,
                'body_text' => $bodyText,
                'payload_json' => $payload,
                'delivery_status' => 'failed',
                'error_message' => 'WhatsApp Business Cloud API integration is not configured or active.',
                'sent_at' => now(),
            ]);
        }

        $creds = $integration->getCredentials();
        $phoneNumberId = $creds['phone_number_id'] ?? null;
        $accessToken = $creds['access_token'] ?? null;

        if (! $phoneNumberId || ! $accessToken) {
            return WhatsappMessage::create([
                'whatsapp_conversation_id' => $conversation->id,
                'lead_id' => $lead->id,
                'direction' => 'outbound',
                'message_type' => $messageType,
                'template_name' => $templateName,
                'body_text' => $bodyText,
                'payload_json' => $payload,
                'delivery_status' => 'failed',
                'error_message' => 'Missing phone_number_id or access_token in WhatsApp Cloud API credentials.',
                'sent_at' => now(),
            ]);
        }

        $response = Http::timeout(15)
            ->withToken($accessToken)
            ->post(self::GRAPH_BASE."/{$phoneNumberId}/messages", $payload);

        if ($response->failed()) {
            $err = $response->json('error.message') ?? $response->body();
            $integration->update(['last_error' => $err, 'last_health_check_at' => now()]);

            return WhatsappMessage::create([
                'whatsapp_conversation_id' => $conversation->id,
                'lead_id' => $lead->id,
                'direction' => 'outbound',
                'message_type' => $messageType,
                'template_name' => $templateName,
                'body_text' => $bodyText,
                'payload_json' => $payload,
                'delivery_status' => 'failed',
                'error_message' => $err,
                'sent_at' => now(),
            ]);
        }

        $wamid = $response->json('messages.0.id');

        return WhatsappMessage::create([
            'whatsapp_conversation_id' => $conversation->id,
            'lead_id' => $lead->id,
            'direction' => 'outbound',
            'wamid' => $wamid,
            'message_type' => $messageType,
            'template_name' => $templateName,
            'body_text' => $bodyText,
            'payload_json' => $payload,
            'delivery_status' => 'sent',
            'sent_at' => now(),
        ]);
    }
}
