<?php
declare(strict_types=1);

namespace App\Services\WhatsApp;

/**
 * Local Mock WhatsApp Cloud API provider for safe development & testing
 * without live Meta credentials.
 * Numbers ending in "0000" simulate a transient failure for retry-queue testing.
 */
final class MockWhatsAppProvider implements WhatsAppProviderInterface
{
    public function getMode(): string
    {
        return 'mock';
    }

    public function sendTemplate(
        array $context,
        string $toE164,
        string $metaTemplateName,
        string $languageCode,
        array $components
    ): array {
        return $this->simulate($toE164, [
            'messaging_product' => 'whatsapp',
            'to'                => PhoneHelper::digitsOnly($toE164),
            'type'              => 'template',
            'template'          => [
                'name'       => $metaTemplateName,
                'language'   => ['code' => $languageCode],
                'components' => $components,
            ],
        ]);
    }

    public function sendText(array $context, string $toE164, string $text): array
    {
        return $this->simulate($toE164, [
            'messaging_product' => 'whatsapp',
            'to'                => PhoneHelper::digitsOnly($toE164),
            'type'              => 'text',
            'text'              => ['body' => $text],
        ]);
    }

    private function simulate(string $toE164, array $request): array
    {
        $digits = PhoneHelper::digitsOnly($toE164);
        if (str_ends_with($digits, '0000')) {
            return [
                'ok'            => false,
                'status'        => 'failed',
                'error_code'    => 'MOCK_TEMP_ERROR',
                'error_message' => 'Simulated transient delivery failure (recipient ends with 0000).',
                'raw'           => ['mock' => true, 'request' => $request],
            ];
        }

        $wamid = 'wamid.MOCK' . strtoupper(bin2hex(random_bytes(8)));
        return [
            'ok'              => true,
            'meta_message_id' => $wamid,
            'status'          => 'sent',
            'raw'             => [
                'mock'              => true,
                'messaging_product' => 'whatsapp',
                'contacts'          => [['input' => $digits, 'wa_id' => $digits]],
                'messages'          => [['id' => $wamid, 'message_status' => 'accepted']],
            ],
        ];
    }
}
