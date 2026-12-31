<?php
declare(strict_types=1);

namespace App\Services\WhatsApp;

interface WhatsAppProviderInterface
{
    public function getMode(): string;

    /**
     * @param array<string,mixed> $context phone_number_id, access_token, graph_version, etc.
     * @return array{ok:bool, meta_message_id?:string, status?:string, error_code?:string, error_message?:string, raw?:array}
     */
    public function sendTemplate(
        array $context,
        string $toE164,
        string $metaTemplateName,
        string $languageCode,
        array $components
    ): array;

    /**
     * @param array<string,mixed> $context
     * @return array{ok:bool, meta_message_id?:string, status?:string, error_code?:string, error_message?:string, raw?:array}
     */
    public function sendText(array $context, string $toE164, string $text): array;
}
