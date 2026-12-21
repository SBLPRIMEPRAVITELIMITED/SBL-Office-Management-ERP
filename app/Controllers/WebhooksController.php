<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\Response;

final class WebhooksController
{
    public static function receive(array $params): void
    {
        $provider = preg_replace('/[^a-zA-Z0-9_-]/', '', (string)($params['provider'] ?? 'unknown'));
        $raw = file_get_contents('php://input') ?: '';
        error_log("[SBL Webhook] provider={$provider} bytes=" . strlen($raw));
        Response::ok(['provider' => $provider], 'Webhook received');
    }
}
