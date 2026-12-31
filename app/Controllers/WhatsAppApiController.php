<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\Response;
use App\Services\WhatsApp\WhatsAppDatabase;
use App\Services\WhatsApp\PhoneHelper;
use App\Services\WhatsApp\TemplateRenderer;
use App\Services\WhatsApp\WhatsAppService;

/**
 * External REST API & Meta Webhook controller for WhatsApp Business API Management.
 * Enables Gold Loan ERP, Rice Mill ERP, Petrol Bunk ERP, School ERP, Fertilizer ERP,
 * Accountant Software, E-commerce Software & future client projects to send WhatsApp
 * messages securely using X-SBL-API-Key.
 */
final class WhatsAppApiController
{
    private static function readJson(): array
    {
        $raw = file_get_contents('php://input');
        $decoded = $raw ? json_decode($raw, true) : [];
        return is_array($decoded) ? $decoded : [];
    }

    private static function extractApiKey(): string
    {
        $headerKey = $_SERVER['HTTP_X_SBL_API_KEY'] ?? '';
        if ($headerKey !== '') {
            return trim($headerKey);
        }
        $auth = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
        if (str_starts_with($auth, 'Bearer ')) {
            return trim(substr($auth, 7));
        }
        return '';
    }

    /** @return array{api_key:array, business:array} */
    private static function requireAuth(): array
    {
        $auth = WhatsAppService::authenticateApiKey(self::extractApiKey(), $_SERVER['REMOTE_ADDR'] ?? null);
        if (!$auth['ok']) {
            Response::error((string)$auth['error'], (int)($auth['status'] ?? 401));
        }
        return $auth;
    }

    /**
     * GET /api/v1/whatsapp/health — Safe health status for the separate WhatsApp database.
     */
    public static function health(): void
    {
        $health = WhatsAppDatabase::healthCheck();
        Response::json([
            'ok'            => $health['connected'],
            'service'       => 'whatsapp_business_api',
            'api_mode'      => defined('WA_DEFAULT_MODE') ? WA_DEFAULT_MODE : 'mock',
            'graph_version' => defined('WA_GRAPH_VERSION') ? WA_GRAPH_VERSION : 'v21.0',
            'database'      => $health,
        ], $health['connected'] ? 200 : 503);
    }

    public static function sendMessage(): void
    {
        $auth = self::requireAuth();
        $key = $auth['api_key'];
        $biz = $auth['business'];
        $body = self::readJson();

        $res = WhatsAppService::sendMessage([
            'client_id'           => (int)$biz['client_id'],
            'business_id'         => (int)$biz['id'],
            'to'                  => (string)($body['to'] ?? ''),
            'contact_name'        => isset($body['name']) ? (string)$body['name'] : null,
            'template_name'       => isset($body['template_name']) ? (string)$body['template_name'] : null,
            'template_id'         => isset($body['template_id']) ? (int)$body['template_id'] : null,
            'language'            => (string)($body['language'] ?? 'en'),
            'variables'           => is_array($body['variables'] ?? null) ? $body['variables'] : [],
            'text'                => isset($body['text']) ? (string)$body['text'] : null,
            'phone_number_ref_id' => isset($body['phone_number_ref_id']) ? (int)$body['phone_number_ref_id'] : null,
            'queue'               => !empty($body['queue']),
            'idempotency_key'     => (string)($body['idempotency_key'] ?? ''),
            'source_erp'          => (string)($body['source_erp'] ?? $biz['erp_type'] ?? 'external_erp'),
            'actor'               => 'api_key:' . ($key['key_prefix'] ?? 'unknown'),
            'rate_limit_per_min'  => (int)($key['rate_limit_per_min'] ?? 60),
            'key_monthly_limit'   => (int)($key['monthly_limit'] ?? 0),
        ]);

        if (!$res['ok']) {
            Response::error((string)($res['error'] ?? 'Failed to send message.'), (int)$res['status_code'], [
                'message_id' => $res['message_id'] ?? null,
            ]);
        }

        Response::json($res, (int)$res['status_code']);
    }

    public static function scheduleMessage(): void
    {
        $auth = self::requireAuth();
        $key = $auth['api_key'];
        $biz = $auth['business'];
        $body = self::readJson();

        $to = PhoneHelper::normalize((string)($body['to'] ?? ''));
        $tplId = (int)($body['template_id'] ?? 0);
        $tplName = trim((string)($body['template_name'] ?? ''));
        $runAt = trim((string)($body['run_at'] ?? ''));
        $scheduleType = strtolower(trim((string)($body['schedule_type'] ?? 'once')));

        if (!in_array($scheduleType, ['once', 'daily', 'weekly', 'monthly'], true)) {
            Response::error('Invalid schedule_type. Use once, daily, weekly, or monthly.', 422);
        }
        if (!PhoneHelper::isValidE164($to)) {
            Response::error('Valid recipient phone number is required.', 422);
        }
        $ts = strtotime($runAt);
        if ($ts === false) {
            Response::error('Valid run_at datetime is required (e.g. 2026-12-31 18:30:00).', 422);
        }

        if ($tplId <= 0 && $tplName !== '') {
            $row = WhatsAppDatabase::queryOne(
                'SELECT id FROM wa_templates WHERE business_id = :bid AND template_name = :tn AND is_active = 1 LIMIT 1',
                [':bid' => (int)$biz['id'], ':tn' => $tplName]
            );
            $tplId = $row ? (int)$row['id'] : 0;
        }
        if ($tplId <= 0) {
            Response::error('Valid template_id or template_name belonging to this business is required.', 422);
        }

        $tpl = WhatsAppDatabase::queryOne(
            'SELECT id FROM wa_templates WHERE id = :id AND business_id = :bid LIMIT 1',
            [':id' => $tplId, ':bid' => (int)$biz['id']]
        );
        if (!$tpl) {
            Response::error('Template not found for this business.', 404);
        }

        $formattedRun = date('Y-m-d H:i:s', $ts);
        $jobId = WhatsAppDatabase::insert(
            'INSERT INTO wa_scheduled_jobs (client_id, business_id, phone_number_id_ref, template_id, recipient_phone, variables_json, schedule_type, run_at, next_run_at, status, notes, created_by, created_at)
             VALUES (:cid, :bid, :pref, :tid, :ph, :vars, :st, :ra, :nra, \'active\', :notes, :by, :ts)',
            [
                ':cid'   => (int)$biz['client_id'],
                ':bid'   => (int)$biz['id'],
                ':pref'  => isset($body['phone_number_ref_id']) ? (int)$body['phone_number_ref_id'] : null,
                ':tid'   => $tplId,
                ':ph'    => $to,
                ':vars'  => json_encode(is_array($body['variables'] ?? null) ? $body['variables'] : [], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                ':st'    => $scheduleType,
                ':ra'    => $formattedRun,
                ':nra'   => $formattedRun,
                ':notes' => isset($body['notes']) ? substr((string)$body['notes'], 0, 255) : null,
                ':by'    => 'api_key:' . ($key['key_prefix'] ?? 'unknown'),
                ':ts'    => WhatsAppService::now(),
            ]
        );

        Response::json([
            'ok'            => true,
            'job_id'        => $jobId,
            'schedule_type' => $scheduleType,
            'next_run_at'   => $formattedRun,
        ], 201);
    }

    public static function getMessage(array $params): void
    {
        $auth = self::requireAuth();
        $biz = $auth['business'];
        $id = (int)($params['id'] ?? 0);

        $row = WhatsAppDatabase::queryOne(
            'SELECT id, recipient_phone, message_type, category, api_mode, meta_message_id, status, unit_price, currency, error_code, error_message, sent_at, delivered_at, read_at, created_at
             FROM wa_messages WHERE id = :id AND business_id = :bid LIMIT 1',
            [':id' => $id, ':bid' => (int)$biz['id']]
        );
        if (!$row) {
            Response::error('Message not found for this business.', 404);
        }
        Response::ok(['message_record' => $row]);
    }

    public static function listMessages(): void
    {
        $auth = self::requireAuth();
        $biz = $auth['business'];
        $limit = max(1, min(100, (int)($_GET['limit'] ?? 25)));

        $rows = WhatsAppDatabase::query(
            "SELECT id, recipient_phone, message_type, category, api_mode, meta_message_id, status, unit_price, currency, sent_at, delivered_at, read_at, created_at
             FROM wa_messages WHERE business_id = :bid ORDER BY id DESC LIMIT {$limit}",
            [':bid' => (int)$biz['id']]
        );
        Response::ok(['messages' => $rows]);
    }

    public static function listTemplates(): void
    {
        $auth = self::requireAuth();
        $biz = $auth['business'];

        $rows = WhatsAppDatabase::query(
            "SELECT id, template_name, meta_template_name, category, language_code, body_text, approval_status
             FROM wa_templates WHERE business_id = :bid AND is_active = 1 AND approval_status = 'approved'
             ORDER BY template_name ASC",
            [':bid' => (int)$biz['id']]
        );
        foreach ($rows as &$r) {
            $r['variables'] = TemplateRenderer::extractVariables((string)$r['body_text']);
        }
        unset($r);
        Response::ok(['templates' => $rows]);
    }

    public static function setOptOut(): void
    {
        self::updateConsent('opted_out');
    }

    public static function setOptIn(): void
    {
        self::updateConsent('opted_in');
    }

    private static function updateConsent(string $status): void
    {
        $auth = self::requireAuth();
        $biz = $auth['business'];
        $body = self::readJson();
        $phone = PhoneHelper::normalize((string)($body['phone'] ?? ''));

        if (!PhoneHelper::isValidE164($phone)) {
            Response::error('Valid phone number is required.', 422);
        }

        $existing = WhatsAppDatabase::queryOne(
            'SELECT id FROM wa_contacts WHERE business_id = :bid AND phone_e164 = :ph LIMIT 1',
            [':bid' => (int)$biz['id'], ':ph' => $phone]
        );
        $now = WhatsAppService::now();

        if ($existing) {
            WhatsAppDatabase::execute(
                'UPDATE wa_contacts SET consent_status = :cs, ' . ($status === 'opted_out' ? 'opt_out_at = :ts, opt_out_reason = :r' : 'consent_at = :ts, opt_out_reason = NULL') . ' WHERE id = :id',
                $status === 'opted_out'
                    ? [':cs' => $status, ':ts' => $now, ':r' => (string)($body['reason'] ?? 'API opt-out'), ':id' => $existing['id']]
                    : [':cs' => $status, ':ts' => $now, ':id' => $existing['id']]
            );
        } else {
            WhatsAppDatabase::insert(
                'INSERT INTO wa_contacts (client_id, business_id, phone_e164, name, consent_status, consent_source, consent_at, opt_out_at, opt_out_reason, created_at)
                 VALUES (:cid, :bid, :ph, :nm, :cs, \'api\', :ca, :oa, :r, :ts)',
                [
                    ':cid' => (int)$biz['client_id'],
                    ':bid' => (int)$biz['id'],
                    ':ph'  => $phone,
                    ':nm'  => isset($body['name']) ? (string)$body['name'] : null,
                    ':cs'  => $status,
                    ':ca'  => $status === 'opted_in' ? $now : null,
                    ':oa'  => $status === 'opted_out' ? $now : null,
                    ':r'   => $status === 'opted_out' ? (string)($body['reason'] ?? 'API opt-out') : null,
                    ':ts'  => $now,
                ]
            );
        }

        Response::ok(['phone' => $phone, 'consent_status' => $status]);
    }

    public static function usage(): void
    {
        $auth = self::requireAuth();
        $key = $auth['api_key'];
        $biz = $auth['business'];
        $cid = (int)$biz['client_id'];
        $bid = (int)$biz['id'];
        $monthStart = date('Y-m-01 00:00:00');

        $quota = WhatsAppService::checkMonthlyQuota($cid, $bid, (int)($key['monthly_limit'] ?? 0));
        $breakdown = WhatsAppDatabase::query(
            'SELECT status, COUNT(*) AS cnt, COALESCE(SUM(unit_price), 0) AS charge
             FROM wa_messages WHERE business_id = :bid AND created_at >= :ms GROUP BY status',
            [':bid' => $bid, ':ms' => $monthStart]
        );

        Response::ok([
            'business' => ['id' => $bid, 'name' => $biz['business_name'], 'erp_type' => $biz['erp_type']],
            'quota'    => $quota,
            'period'   => date('Y-m'),
            'breakdown' => $breakdown,
        ]);
    }

    /**
     * GET /api/v1/whatsapp/webhook — Meta Cloud API verification handshake.
     */
    public static function verifyWebhook(): void
    {
        $mode = (string)($_GET['hub_mode'] ?? $_GET['hub.mode'] ?? '');
        $token = (string)($_GET['hub_verify_token'] ?? $_GET['hub.verify_token'] ?? '');
        $challenge = (string)($_GET['hub_challenge'] ?? $_GET['hub.challenge'] ?? '');
        $expected = defined('WA_WEBHOOK_VERIFY_TOKEN') ? WA_WEBHOOK_VERIFY_TOKEN : '';

        if ($mode === 'subscribe' && $expected !== '' && hash_equals($expected, $token)) {
            header('Content-Type: text/plain; charset=utf-8');
            echo $challenge;
            exit;
        }
        Response::error('Webhook verification failed.', 403);
    }

    /**
     * POST /api/v1/whatsapp/webhook — Delivery statuses & inbound opt-outs.
     */
    public static function receiveWebhook(): void
    {
        $rawBody = file_get_contents('php://input') ?: '';
        $sigHeader = (string)($_SERVER['HTTP_X_HUB_SIGNATURE_256'] ?? '');
        $requireSig = defined('WA_DEFAULT_MODE') && WA_DEFAULT_MODE === 'live' && defined('WA_APP_SECRET') && WA_APP_SECRET !== '';

        $res = WhatsAppService::handleWebhookPayload($rawBody, $sigHeader, $requireSig);
        if (!$res['ok']) {
            Response::error('Webhook rejected.', 403);
        }
        Response::ok($res, 'Webhook processed');
    }
}
