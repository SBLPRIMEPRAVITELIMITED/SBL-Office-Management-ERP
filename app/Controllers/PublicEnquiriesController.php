<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\Database;
use App\Core\Response;
use App\Services\WebsiteLeadStore;

/**
 * Public server-to-server lead capture endpoint for company website instant forms
 * (e.g. https://happy-paleturquoise-penguin-45.hostingersite.com/api/submit-lead.php).
 *
 * Routes:
 *   - POST /api/webhooks/website-lead (primary — matches Website sbl_sync_lead_to_erp())
 *   - POST /api/webhooks/website
 *   - POST /api/v1/public/enquiries
 *   - POST /api/v1/public/leads
 *
 * Auth header (case-insensitive, with getallheaders() fallback for LiteSpeed/Apache/Nginx):
 *   - X-SBL-Webhook-Key (primary)
 *   - X-Zippy-Api-Key
 *   - X-SBL-Lead-Key
 *   - X-API-Key
 *   - Authorization: Bearer <key>
 */
final class PublicEnquiriesController
{
    private static function extractApiKey(): string
    {
        foreach ([
            'HTTP_X_SBL_WEBHOOK_KEY',
            'HTTP_X_ZIPPY_API_KEY',
            'HTTP_X_SBL_LEAD_KEY',
            'HTTP_X_API_KEY',
        ] as $hdr) {
            if (!empty($_SERVER[$hdr])) {
                return trim((string)$_SERVER[$hdr]);
            }
        }

        if (function_exists('getallheaders')) {
            $headers = getallheaders();
            if (is_array($headers)) {
                $lower = [];
                foreach ($headers as $k => $v) {
                    $lower[strtolower((string)$k)] = trim((string)$v);
                }
                foreach (['x-sbl-webhook-key', 'x-zippy-api-key', 'x-sbl-lead-key', 'x-api-key'] as $hk) {
                    if (!empty($lower[$hk])) {
                        return $lower[$hk];
                    }
                }
                if (!empty($lower['authorization']) && str_starts_with($lower['authorization'], 'Bearer ')) {
                    return trim(substr($lower['authorization'], 7));
                }
            }
        }

        $auth = (string)($_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '');
        if (str_starts_with($auth, 'Bearer ')) {
            return trim(substr($auth, 7));
        }
        return '';
    }

    /** @return array<string, mixed> */
    private static function readInput(): array
    {
        $raw = file_get_contents('php://input') ?: '';
        if ($raw !== '') {
            $json = json_decode($raw, true);
            if (is_array($json)) {
                return $json;
            }
        }
        return is_array($_POST) ? $_POST : [];
    }

    public static function status(): void
    {
        $pdo = Database::connection();
        Response::ok([
            'configured'  => WebsiteLeadStore::getApiKey() !== '',
            'key_source'  => WebsiteLeadStore::apiKeySource(),
            'source_site' => defined('WEBSITE_LEAD_SOURCE_URL') ? WEBSITE_LEAD_SOURCE_URL : 'https://happy-paleturquoise-penguin-45.hostingersite.com/',
            'storage'     => $pdo ? 'mysql' : 'file_buffer',
        ], 'Website lead intake endpoint ready');
    }

    public static function store(): void
    {
        if (WebsiteLeadStore::getApiKey() === '') {
            Response::error('Website sync key not configured yet. Generate one inside Lead Management or set WEBSITE_LEAD_API_KEY in .env.', 503);
        }

        $providedKey = self::extractApiKey();
        if (!WebsiteLeadStore::verifyApiKey($providedKey)) {
            Response::error('Invalid or missing website sync API key.', 401);
        }

        $ip = (string)($_SERVER['REMOTE_ADDR'] ?? '');
        if (!WebsiteLeadStore::checkRateLimit($ip)) {
            Response::error('Too many enquiry requests. Please retry shortly.', 429);
        }

        $input = self::readInput();
        $res = WebsiteLeadStore::captureLead($input, $ip, Database::connection());
        if (!$res['ok']) {
            Response::error((string)($res['error'] ?? 'Invalid enquiry payload.'), (int)($res['status_code'] ?? 422));
        }

        Response::json($res, (int)($res['status_code'] ?? 201));
    }
}
