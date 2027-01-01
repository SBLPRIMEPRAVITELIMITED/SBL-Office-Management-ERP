<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\Response;

final class WebhooksController
{
    public static function receive(array $params): void
    {
        $provider = preg_replace('/[^a-zA-Z0-9_-]/', '', (string)($params['provider'] ?? 'unknown')) ?? 'unknown';
        if (in_array(strtolower($provider), ['website-lead', 'website', 'website_lead'], true)) {
            PublicEnquiriesController::store();
        }
        $raw = file_get_contents('php://input') ?: '';
        error_log("[SBL Webhook] provider={$provider} bytes=" . strlen($raw));
        Response::ok(['provider' => $provider], 'Webhook received');
    }
}
