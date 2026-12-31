<?php
declare(strict_types=1);

namespace App\Services\WhatsApp;

/**
 * Official Meta WhatsApp Cloud API provider (Graph API).
 * Strictly uses official Meta HTTPS endpoints — never unofficial WhatsApp Web automation.
 */
final class MetaCloudProvider implements WhatsAppProviderInterface
{
    public function getMode(): string
    {
        return 'live';
    }

    public function sendTemplate(
        array $context,
        string $toE164,
        string $metaTemplateName,
        string $languageCode,
        array $components
    ): array {
        $payload = [
            'messaging_product' => 'whatsapp',
            'recipient_type'    => 'individual',
            'to'                => PhoneHelper::digitsOnly($toE164),
            'type'              => 'template',
            'template'          => [
                'name'     => $metaTemplateName,
                'language' => ['code' => $languageCode],
            ],
        ];
        if (!empty($components)) {
            $payload['template']['components'] = $components;
        }
        return $this->post($context, $payload);
    }

    public function sendText(array $context, string $toE164, string $text): array
    {
        return $this->post($context, [
            'messaging_product' => 'whatsapp',
            'recipient_type'    => 'individual',
            'to'                => PhoneHelper::digitsOnly($toE164),
            'type'              => 'text',
            'text'              => ['preview_url' => false, 'body' => $text],
        ]);
    }

    private function post(array $context, array $payload): array
    {
        $phoneNumberId = trim((string)($context['phone_number_id'] ?? ''));
        $accessToken   = trim((string)($context['access_token'] ?? ''));
        $version       = trim((string)($context['graph_version'] ?? (defined('WA_GRAPH_VERSION') ? WA_GRAPH_VERSION : 'v21.0')));

        if ($phoneNumberId === '' || $accessToken === '') {
            return [
                'ok'            => false,
                'status'        => 'failed',
                'error_code'    => 'MISSING_CREDENTIALS',
                'error_message' => 'Meta Phone Number ID or Access Token is not configured.',
            ];
        }

        if (!function_exists('curl_init')) {
            return [
                'ok'            => false,
                'status'        => 'failed',
                'error_code'    => 'CURL_MISSING',
                'error_message' => 'PHP cURL extension is required for live Meta Cloud API calls.',
            ];
        }

        $url = "https://graph.facebook.com/{$version}/{$phoneNumberId}/messages";
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_POST           => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT        => 20,
            CURLOPT_HTTPHEADER     => [
                'Authorization: Bearer ' . $accessToken,
                'Content-Type: application/json',
            ],
            CURLOPT_POSTFIELDS     => json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
        ]);

        $responseBody = curl_exec($ch);
        $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $curlErr = curl_error($ch);
        curl_close($ch);

        if ($responseBody === false) {
            return [
                'ok'            => false,
                'status'        => 'failed',
                'error_code'    => 'NETWORK_ERROR',
                'error_message' => $curlErr ?: 'Unable to reach Meta Graph API.',
            ];
        }

        $decoded = json_decode($responseBody, true);
        if (!is_array($decoded)) {
            $decoded = ['raw' => $responseBody];
        }

        if ($httpCode >= 200 && $httpCode < 300 && !empty($decoded['messages'][0]['id'])) {
            return [
                'ok'              => true,
                'meta_message_id' => (string)$decoded['messages'][0]['id'],
                'status'          => 'sent',
                'raw'             => $decoded,
            ];
        }

        $err = $decoded['error'] ?? [];
        return [
            'ok'            => false,
            'status'        => 'failed',
            'error_code'    => (string)($err['code'] ?? 'HTTP_' . $httpCode),
            'error_message' => (string)($err['message'] ?? 'Meta Cloud API rejected the request.'),
            'raw'           => $decoded,
        ];
    }
}
