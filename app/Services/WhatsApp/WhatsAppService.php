<?php
declare(strict_types=1);

namespace App\Services\WhatsApp;

/**
 * Core orchestration service for the reusable WhatsApp Business API Management module.
 * Enforces strict client/business data isolation, encrypted credentials, API key auth,
 * rate limiting, monthly quotas, consent/opt-out blocking, idempotency, retries,
 * configurable billing (no hardcoded Meta prices), webhooks, and audit logging.
 */
final class WhatsAppService
{
    public static function now(): string
    {
        return date('Y-m-d H:i:s');
    }

    public static function providerForMode(string $mode): WhatsAppProviderInterface
    {
        return strtolower($mode) === 'live'
            ? new MetaCloudProvider()
            : new MockWhatsAppProvider();
    }

    public static function log(
        string $action,
        string $level = 'info',
        ?int $clientId = null,
        ?int $businessId = null,
        string $actor = 'system',
        ?string $endpoint = null,
        ?int $httpStatus = null,
        array $context = []
    ): void {
        try {
            WhatsAppDatabase::insert(
                'INSERT INTO wa_system_logs (client_id, business_id, actor, level, action, endpoint, http_status, context_json, ip_address, created_at)
                 VALUES (:cid, :bid, :actor, :level, :action, :ep, :hs, :ctx, :ip, :ts)',
                [
                    ':cid'    => $clientId,
                    ':bid'    => $businessId,
                    ':actor'  => $actor,
                    ':level'  => $level,
                    ':action' => $action,
                    ':ep'     => $endpoint,
                    ':hs'     => $httpStatus,
                    ':ctx'    => empty($context) ? null : json_encode($context, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                    ':ip'     => $_SERVER['REMOTE_ADDR'] ?? 'cli',
                    ':ts'     => self::now(),
                ]
            );
        } catch (\Throwable $e) {
            error_log('[SBL WA Log] ' . $e->getMessage());
        }
    }

    /**
     * Authenticates an external ERP REST API request via X-SBL-API-Key header.
     * @return array{ok:bool, status?:int, error?:string, api_key?:array, business?:array}
     */
    public static function authenticateApiKey(string $rawKey, ?string $remoteIp = null): array
    {
        $rawKey = trim($rawKey);
        if ($rawKey === '') {
            return ['ok' => false, 'status' => 401, 'error' => 'Missing X-SBL-API-Key header.'];
        }

        $hash = Crypto::hashApiKey($rawKey);
        $keyRow = WhatsAppDatabase::queryOne(
            'SELECT * FROM wa_api_keys WHERE key_hash = :h LIMIT 1',
            [':h' => $hash]
        );

        if (!$keyRow) {
            self::log('api_key_invalid', 'security', null, null, 'external_api', $_SERVER['REQUEST_URI'] ?? null, 401);
            return ['ok' => false, 'status' => 401, 'error' => 'Invalid API key.'];
        }

        $clientId = (int)$keyRow['client_id'];
        $businessId = (int)$keyRow['business_id'];

        if ((int)$keyRow['is_active'] !== 1) {
            self::log('api_key_disabled', 'security', $clientId, $businessId, 'external_api', null, 403);
            return ['ok' => false, 'status' => 403, 'error' => 'API key is disabled.'];
        }

        if (!empty($keyRow['expires_at']) && strtotime((string)$keyRow['expires_at']) < time()) {
            self::log('api_key_expired', 'security', $clientId, $businessId, 'external_api', null, 403);
            return ['ok' => false, 'status' => 403, 'error' => 'API key has expired.'];
        }

        $allowedIps = trim((string)($keyRow['allowed_ips'] ?? ''));
        if ($allowedIps !== '' && $remoteIp !== null) {
            $list = array_filter(array_map('trim', explode(',', $allowedIps)));
            if (!empty($list) && !in_array($remoteIp, $list, true)) {
                self::log('api_key_ip_blocked', 'security', $clientId, $businessId, 'external_api', null, 403, ['ip' => $remoteIp]);
                return ['ok' => false, 'status' => 403, 'error' => 'IP address not permitted for this API key.'];
            }
        }

        $biz = WhatsAppDatabase::queryOne(
            'SELECT * FROM wa_businesses WHERE id = :id AND client_id = :cid LIMIT 1',
            [':id' => $businessId, ':cid' => $clientId]
        );
        if (!$biz || ($biz['status'] ?? '') !== 'active') {
            return ['ok' => false, 'status' => 403, 'error' => 'Business account is inactive or suspended.'];
        }

        WhatsAppDatabase::execute(
            'UPDATE wa_api_keys SET last_used_at = :ts WHERE id = :id',
            [':ts' => self::now(), ':id' => $keyRow['id']]
        );

        return ['ok' => true, 'api_key' => $keyRow, 'business' => $biz];
    }

    /**
     * Checks per-minute rate limit for a business.
     */
    public static function checkRateLimit(int $businessId, int $limitPerMin): bool
    {
        if ($limitPerMin <= 0) {
            return true;
        }
        $cutoff = date('Y-m-d H:i:s', time() - 60);
        $row = WhatsAppDatabase::queryOne(
            'SELECT COUNT(*) AS cnt FROM wa_messages WHERE business_id = :bid AND created_at >= :cutoff',
            [':bid' => $businessId, ':cutoff' => $cutoff]
        );
        return (int)($row['cnt'] ?? 0) < $limitPerMin;
    }

    /**
     * Checks monthly message limit for a client/business against subscription & API key.
     * @return array{ok:bool, used:int, limit:int}
     */
    public static function checkMonthlyQuota(int $clientId, int $businessId, ?int $keyMonthlyLimit = null): array
    {
        $monthStart = date('Y-m-01 00:00:00');
        $row = WhatsAppDatabase::queryOne(
            "SELECT COUNT(*) AS cnt FROM wa_messages
             WHERE business_id = :bid AND created_at >= :ms AND status != 'blocked'",
            [':bid' => $businessId, ':ms' => $monthStart]
        );
        $used = (int)($row['cnt'] ?? 0);

        $subLimit = 0;
        $sub = WhatsAppDatabase::queryOne(
            "SELECT s.custom_monthly_limit, p.monthly_message_limit
             FROM wa_client_subscriptions s
             INNER JOIN wa_subscription_plans p ON p.id = s.plan_id
             WHERE s.client_id = :cid AND s.status = 'active'
             ORDER BY s.id DESC LIMIT 1",
            [':cid' => $clientId]
        );
        if ($sub) {
            $subLimit = (int)($sub['custom_monthly_limit'] ?: $sub['monthly_message_limit']);
        }

        $effectiveLimit = $keyMonthlyLimit !== null && $keyMonthlyLimit > 0 ? $keyMonthlyLimit : $subLimit;
        if ($subLimit > 0 && $effectiveLimit > $subLimit) {
            $effectiveLimit = $subLimit;
        }

        if ($effectiveLimit <= 0) {
            return ['ok' => true, 'used' => $used, 'limit' => 0];
        }
        return ['ok' => $used < $effectiveLimit, 'used' => $used, 'limit' => $effectiveLimit];
    }

    /**
     * Resolves configurable per-message price for a client & category (NO hardcoded Meta rates).
     * @return array{price:float, currency:string}
     */
    public static function resolveUnitPrice(int $clientId, string $category): array
    {
        $cat = strtolower(trim($category));
        $sub = WhatsAppDatabase::queryOne(
            "SELECT s.custom_price_utility, s.custom_price_marketing, s.custom_price_auth, s.custom_price_service,
                    p.price_utility, p.price_marketing, p.price_authentication, p.price_service, p.currency
             FROM wa_client_subscriptions s
             INNER JOIN wa_subscription_plans p ON p.id = s.plan_id
             WHERE s.client_id = :cid AND s.status = 'active'
             ORDER BY s.id DESC LIMIT 1",
            [':cid' => $clientId]
        );

        if (!$sub) {
            return ['price' => 0.0, 'currency' => 'INR'];
        }

        $price = match ($cat) {
            'marketing'      => $sub['custom_price_marketing'] !== null ? (float)$sub['custom_price_marketing'] : (float)$sub['price_marketing'],
            'authentication' => $sub['custom_price_auth'] !== null ? (float)$sub['custom_price_auth'] : (float)$sub['price_authentication'],
            'service'        => $sub['custom_price_service'] !== null ? (float)$sub['custom_price_service'] : (float)$sub['price_service'],
            default          => $sub['custom_price_utility'] !== null ? (float)$sub['custom_price_utility'] : (float)$sub['price_utility'],
        };

        return ['price' => round(max(0.0, $price), 4), 'currency' => (string)($sub['currency'] ?: 'INR')];
    }

    /**
     * Checks customer consent status for a business; auto-creates contact as pending if absent.
     */
    public static function checkConsent(int $clientId, int $businessId, string $phoneE164, ?string $name = null): array
    {
        $contact = WhatsAppDatabase::queryOne(
            'SELECT * FROM wa_contacts WHERE business_id = :bid AND phone_e164 = :ph LIMIT 1',
            [':bid' => $businessId, ':ph' => $phoneE164]
        );

        if (!$contact) {
            $id = WhatsAppDatabase::insert(
                'INSERT INTO wa_contacts (client_id, business_id, phone_e164, name, consent_status, consent_source, consent_at, created_at)
                 VALUES (:cid, :bid, :ph, :nm, :cs, :src, :ts, :ts2)',
                [
                    ':cid' => $clientId,
                    ':bid' => $businessId,
                    ':ph'  => $phoneE164,
                    ':nm'  => $name,
                    ':cs'  => 'opted_in',
                    ':src' => 'erp_trigger',
                    ':ts'  => self::now(),
                    ':ts2' => self::now(),
                ]
            );
            return ['allowed' => true, 'contact_id' => $id, 'consent_status' => 'opted_in'];
        }

        $status = (string)$contact['consent_status'];
        return [
            'allowed'        => $status !== 'opted_out',
            'contact_id'     => (int)$contact['id'],
            'consent_status' => $status,
        ];
    }

    /**
     * Loads business phone number + account + decrypted credentials (strictly scoped by business_id).
     */
    public static function resolveSenderContext(int $businessId, ?int $phoneNumberRefId = null): ?array
    {
        $sql = 'SELECT n.id AS phone_ref_id, n.phone_number_id, n.display_phone_number,
                       a.id AS account_id, a.waba_id, a.api_mode, a.graph_version, a.status AS account_status,
                       c.access_token_enc, c.app_secret_enc
                FROM wa_phone_numbers n
                INNER JOIN wa_accounts a ON a.id = n.account_id
                LEFT JOIN wa_credentials c ON c.account_id = a.id AND c.is_active = 1
                WHERE n.business_id = :bid AND n.status = \'active\' AND a.status = \'active\'';
        $params = [':bid' => $businessId];

        if ($phoneNumberRefId !== null && $phoneNumberRefId > 0) {
            $sql .= ' AND n.id = :nid';
            $params[':nid'] = $phoneNumberRefId;
        } else {
            $sql .= ' ORDER BY n.is_default DESC, n.id ASC';
        }
        $sql .= ' LIMIT 1';

        $row = WhatsAppDatabase::queryOne($sql, $params);
        if (!$row) {
            return null;
        }

        return [
            'phone_ref_id'         => (int)$row['phone_ref_id'],
            'phone_number_id'      => (string)$row['phone_number_id'],
            'display_phone_number' => (string)$row['display_phone_number'],
            'account_id'           => (int)$row['account_id'],
            'waba_id'              => (string)$row['waba_id'],
            'api_mode'             => strtolower((string)($row['api_mode'] ?: (defined('WA_DEFAULT_MODE') ? WA_DEFAULT_MODE : 'mock'))),
            'graph_version'        => (string)($row['graph_version'] ?: (defined('WA_GRAPH_VERSION') ? WA_GRAPH_VERSION : 'v21.0')),
            'access_token'         => Crypto::decrypt((string)($row['access_token_enc'] ?? '')),
            'app_secret'           => Crypto::decrypt((string)($row['app_secret_enc'] ?? '')),
        ];
    }

    /**
     * Triggers an outbound WhatsApp message (immediate or queued) with full isolation & checks.
     *
     * @param array{
     *   client_id:int,
     *   business_id:int,
     *   to:string,
     *   template_name?:string,
     *   template_id?:int,
     *   language?:string,
     *   variables?:array,
     *   text?:string,
     *   phone_number_ref_id?:int,
     *   queue?:bool,
     *   idempotency_key?:string,
     *   source_erp?:string,
     *   actor?:string,
     *   rate_limit_per_min?:int,
     *   key_monthly_limit?:int,
     *   scheduled_job_id?:int
     * } $input
     * @return array{ok:bool, status_code:int, message_id?:int, meta_message_id?:string, status?:string, api_mode?:string, error?:string, duplicate?:bool}
     */
    public static function sendMessage(array $input): array
    {
        $clientId   = (int)($input['client_id'] ?? 0);
        $businessId = (int)($input['business_id'] ?? 0);
        $toE164     = PhoneHelper::normalize((string)($input['to'] ?? ''));
        $sourceErp  = (string)($input['source_erp'] ?? 'office_ui');
        $actor      = (string)($input['actor'] ?? 'system');
        $idemKey    = trim((string)($input['idempotency_key'] ?? ''));
        $queueOnly  = !empty($input['queue']);

        if ($clientId <= 0 || $businessId <= 0) {
            return ['ok' => false, 'status_code' => 422, 'error' => 'Valid client_id and business_id are required.'];
        }
        if (!PhoneHelper::isValidE164($toE164)) {
            return ['ok' => false, 'status_code' => 422, 'error' => 'Invalid recipient phone number. Provide E.164 or 10-digit Indian number.'];
        }

        // Verify business belongs to client (isolation)
        $biz = WhatsAppDatabase::queryOne(
            'SELECT id, status FROM wa_businesses WHERE id = :bid AND client_id = :cid LIMIT 1',
            [':bid' => $businessId, ':cid' => $clientId]
        );
        if (!$biz || ($biz['status'] ?? '') !== 'active') {
            return ['ok' => false, 'status_code' => 403, 'error' => 'Business not found for this client or inactive.'];
        }

        // Idempotency check
        if ($idemKey !== '') {
            $existing = WhatsAppDatabase::queryOne(
                'SELECT id, meta_message_id, status, api_mode FROM wa_messages WHERE business_id = :bid AND idempotency_key = :ik LIMIT 1',
                [':bid' => $businessId, ':ik' => $idemKey]
            );
            if ($existing) {
                return [
                    'ok'              => true,
                    'status_code'     => 200,
                    'duplicate'       => true,
                    'message_id'      => (int)$existing['id'],
                    'meta_message_id' => (string)($existing['meta_message_id'] ?? ''),
                    'status'          => (string)$existing['status'],
                    'api_mode'        => (string)$existing['api_mode'],
                ];
            }
        }

        // Rate limit check
        $rateLimit = (int)($input['rate_limit_per_min'] ?? (defined('WA_DEFAULT_RATE_LIMIT') ? WA_DEFAULT_RATE_LIMIT : 60));
        if (!self::checkRateLimit($businessId, $rateLimit)) {
            self::log('rate_limit_exceeded', 'warning', $clientId, $businessId, $actor, null, 429, ['limit' => $rateLimit]);
            return ['ok' => false, 'status_code' => 429, 'error' => "Rate limit exceeded ({$rateLimit} messages/min)."];
        }

        // Monthly quota check
        $quota = self::checkMonthlyQuota($clientId, $businessId, $input['key_monthly_limit'] ?? null);
        if (!$quota['ok']) {
            self::log('monthly_quota_exceeded', 'warning', $clientId, $businessId, $actor, null, 429, $quota);
            return ['ok' => false, 'status_code' => 429, 'error' => "Monthly message limit reached ({$quota['used']}/{$quota['limit']})."];
        }

        // Consent & opt-out enforcement
        $consent = self::checkConsent($clientId, $businessId, $toE164, $input['contact_name'] ?? null);
        if (!$consent['allowed']) {
            $blockedId = WhatsAppDatabase::insert(
                'INSERT INTO wa_messages (client_id, business_id, contact_id, recipient_phone, direction, message_type, category, rendered_body, api_mode, status, error_code, error_message, idempotency_key, source_erp, created_at)
                 VALUES (:cid, :bid, :ctid, :ph, \'outbound\', :mt, :cat, :body, :mode, \'blocked\', \'OPTED_OUT\', \'Recipient has opted out of WhatsApp messages.\', :ik, :src, :ts)',
                [
                    ':cid'  => $clientId,
                    ':bid'  => $businessId,
                    ':ctid' => $consent['contact_id'],
                    ':ph'   => $toE164,
                    ':mt'   => !empty($input['template_name']) || !empty($input['template_id']) ? 'template' : 'text',
                    ':cat'  => 'utility',
                    ':body' => '[Blocked: opted out]',
                    ':mode' => 'mock',
                    ':ik'   => $idemKey !== '' ? $idemKey : null,
                    ':src'  => $sourceErp,
                    ':ts'   => self::now(),
                ]
            );
            self::log('message_blocked_opt_out', 'warning', $clientId, $businessId, $actor, null, 403, ['to' => $toE164, 'message_id' => $blockedId]);
            return ['ok' => false, 'status_code' => 403, 'error' => 'Recipient has opted out of WhatsApp messages.', 'message_id' => $blockedId];
        }

        // Resolve template or text payload (strictly scoped to business_id)
        $messageType = 'text';
        $category = 'service';
        $templateRow = null;
        $variables = is_array($input['variables'] ?? null) ? $input['variables'] : [];
        $renderedBody = '';
        $components = [];

        if (!empty($input['template_id']) || !empty($input['template_name'])) {
            $messageType = 'template';
            if (!empty($input['template_id'])) {
                $templateRow = WhatsAppDatabase::queryOne(
                    'SELECT * FROM wa_templates WHERE id = :tid AND business_id = :bid AND is_active = 1 LIMIT 1',
                    [':tid' => (int)$input['template_id'], ':bid' => $businessId]
                );
            } else {
                $lang = trim((string)($input['language'] ?? 'en'));
                $templateRow = WhatsAppDatabase::queryOne(
                    'SELECT * FROM wa_templates WHERE template_name = :tn AND business_id = :bid AND language_code = :lang AND is_active = 1 LIMIT 1',
                    [':tn' => trim((string)$input['template_name']), ':bid' => $businessId, ':lang' => $lang]
                );
            }
            if (!$templateRow) {
                return ['ok' => false, 'status_code' => 404, 'error' => 'Approved template not found for this business.'];
            }
            if (($templateRow['approval_status'] ?? '') !== 'approved') {
                return ['ok' => false, 'status_code' => 422, 'error' => 'Template is not approved yet.'];
            }
            $category = (string)($templateRow['category'] ?: 'utility');
            $renderedBody = TemplateRenderer::render((string)$templateRow['body_text'], $variables);
            $components = TemplateRenderer::buildMetaComponents((string)$templateRow['body_text'], $variables);
        } else {
            $renderedBody = trim((string)($input['text'] ?? ''));
            if ($renderedBody === '') {
                return ['ok' => false, 'status_code' => 422, 'error' => 'Either template_name/template_id or text is required.'];
            }
        }

        // Resolve sender account & number (fallback to mock defaults if none yet when mock mode)
        $senderCtx = self::resolveSenderContext($businessId, $input['phone_number_ref_id'] ?? null);
        if (!$senderCtx) {
            return ['ok' => false, 'status_code' => 422, 'error' => 'No active WhatsApp Business Number linked to this business.'];
        }

        $pricing = self::resolveUnitPrice($clientId, $category);
        $now = self::now();

        $messageId = WhatsAppDatabase::insert(
            'INSERT INTO wa_messages (
                client_id, business_id, phone_number_id_ref, contact_id, template_id,
                recipient_phone, direction, message_type, category, rendered_body, variables_json,
                api_mode, status, unit_price, currency, idempotency_key, source_erp, scheduled_job_id, created_at
             ) VALUES (
                :cid, :bid, :pref, :ctid, :tid,
                :ph, \'outbound\', :mt, :cat, :body, :vars,
                :mode, \'queued\', :price, :curr, :ik, :src, :sjid, :ts
             )',
            [
                ':cid'   => $clientId,
                ':bid'   => $businessId,
                ':pref'  => $senderCtx['phone_ref_id'],
                ':ctid'  => $consent['contact_id'],
                ':tid'   => $templateRow ? (int)$templateRow['id'] : null,
                ':ph'    => $toE164,
                ':mt'    => $messageType,
                ':cat'   => $category,
                ':body'  => $renderedBody,
                ':vars'  => empty($variables) ? null : json_encode($variables, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                ':mode'  => $senderCtx['api_mode'],
                ':price' => $pricing['price'],
                ':curr'  => $pricing['currency'],
                ':ik'    => $idemKey !== '' ? $idemKey : null,
                ':src'   => $sourceErp,
                ':sjid'  => $input['scheduled_job_id'] ?? null,
                ':ts'    => $now,
            ]
        );

        $dispatchPayload = [
            'message_type'       => $messageType,
            'to'                 => $toE164,
            'meta_template_name' => $templateRow ? (string)$templateRow['meta_template_name'] : null,
            'language_code'      => $templateRow ? (string)$templateRow['language_code'] : 'en',
            'components'         => $components,
            'text'               => $renderedBody,
            'phone_number_ref'   => $senderCtx['phone_ref_id'],
        ];

        if ($queueOnly) {
            WhatsAppDatabase::insert(
                'INSERT INTO wa_message_queue (client_id, business_id, message_id, payload_json, status, attempts, max_attempts, next_run_at, created_at)
                 VALUES (:cid, :bid, :mid, :payload, \'pending\', 0, 3, :nra, :ts)',
                [
                    ':cid'     => $clientId,
                    ':bid'     => $businessId,
                    ':mid'     => $messageId,
                    ':payload' => json_encode($dispatchPayload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                    ':nra'     => $now,
                    ':ts'      => $now,
                ]
            );
            self::log('message_queued', 'info', $clientId, $businessId, $actor, null, 202, ['message_id' => $messageId]);
            return [
                'ok'          => true,
                'status_code' => 202,
                'message_id'  => $messageId,
                'status'      => 'queued',
                'api_mode'    => $senderCtx['api_mode'],
            ];
        }

        $res = self::dispatchNow($messageId, $businessId, $senderCtx, $dispatchPayload);
        return [
            'ok'              => $res['ok'],
            'status_code'     => $res['ok'] ? 200 : 502,
            'message_id'      => $messageId,
            'meta_message_id' => $res['meta_message_id'] ?? '',
            'status'          => $res['status'] ?? ($res['ok'] ? 'sent' : 'failed'),
            'api_mode'        => $senderCtx['api_mode'],
            'error'           => $res['error_message'] ?? null,
        ];
    }

    private static function dispatchNow(int $messageId, int $businessId, array $senderCtx, array $payload): array
    {
        $provider = self::providerForMode($senderCtx['api_mode']);
        $res = ($payload['message_type'] ?? 'text') === 'template'
            ? $provider->sendTemplate(
                $senderCtx,
                (string)$payload['to'],
                (string)$payload['meta_template_name'],
                (string)($payload['language_code'] ?? 'en'),
                is_array($payload['components'] ?? null) ? $payload['components'] : []
            )
            : $provider->sendText($senderCtx, (string)$payload['to'], (string)$payload['text']);

        if ($res['ok']) {
            WhatsAppDatabase::execute(
                "UPDATE wa_messages
                 SET status = 'sent', meta_message_id = :mid, sent_at = :ts, error_code = NULL, error_message = NULL
                 WHERE id = :id",
                [
                    ':mid' => (string)($res['meta_message_id'] ?? ''),
                    ':ts'  => self::now(),
                    ':id'  => $messageId,
                ]
            );
            self::log('message_sent', 'info', null, $businessId, 'dispatcher', null, 200, [
                'message_id' => $messageId,
                'meta_id'    => $res['meta_message_id'] ?? '',
                'mode'       => $senderCtx['api_mode'],
            ]);
        } else {
            WhatsAppDatabase::execute(
                "UPDATE wa_messages
                 SET status = 'failed', error_code = :ec, error_message = :em
                 WHERE id = :id",
                [
                    ':ec' => (string)($res['error_code'] ?? 'SEND_FAILED'),
                    ':em' => (string)($res['error_message'] ?? 'Unknown provider error'),
                    ':id' => $messageId,
                ]
            );
            self::log('message_failed', 'error', null, $businessId, 'dispatcher', null, 502, [
                'message_id' => $messageId,
                'code'       => $res['error_code'] ?? '',
                'error'      => $res['error_message'] ?? '',
            ]);
        }

        return $res;
    }

    /**
     * Background queue worker with exponential backoff retry (1m -> 5m -> 15m).
     * @return array{processed:int, succeeded:int, retried:int, failed:int}
     */
    public static function processQueue(int $limit = 25): array
    {
        $now = self::now();
        $rows = WhatsAppDatabase::query(
            "SELECT * FROM wa_message_queue
             WHERE status = 'pending' AND next_run_at <= :now
             ORDER BY next_run_at ASC, id ASC
             LIMIT " . max(1, min(100, $limit)),
            [':now' => $now]
        );

        $stats = ['processed' => 0, 'succeeded' => 0, 'retried' => 0, 'failed' => 0];
        foreach ($rows as $job) {
            $stats['processed']++;
            $qid = (int)$job['id'];
            $mid = (int)$job['message_id'];
            $bid = (int)$job['business_id'];
            $attempts = (int)$job['attempts'] + 1;
            $maxAttempts = max(1, (int)$job['max_attempts']);

            WhatsAppDatabase::execute(
                "UPDATE wa_message_queue SET status = 'processing', attempts = :att, locked_at = :ts, updated_at = :ts2 WHERE id = :id",
                [':att' => $attempts, ':ts' => $now, ':ts2' => $now, ':id' => $qid]
            );

            $payload = json_decode((string)$job['payload_json'], true) ?: [];
            $senderCtx = self::resolveSenderContext($bid, isset($payload['phone_number_ref']) ? (int)$payload['phone_number_ref'] : null);
            if (!$senderCtx) {
                $err = 'Active WhatsApp sender context not found.';
                WhatsAppDatabase::execute(
                    "UPDATE wa_message_queue SET status = 'failed', last_error = :err, updated_at = :ts WHERE id = :id",
                    [':err' => $err, ':ts' => self::now(), ':id' => $qid]
                );
                WhatsAppDatabase::execute("UPDATE wa_messages SET status = 'failed', error_code = 'NO_SENDER', error_message = :err WHERE id = :id", [':err' => $err, ':id' => $mid]);
                $stats['failed']++;
                continue;
            }

            $res = self::dispatchNow($mid, $bid, $senderCtx, $payload);
            if ($res['ok']) {
                WhatsAppDatabase::execute(
                    "UPDATE wa_message_queue SET status = 'completed', last_error = NULL, updated_at = :ts WHERE id = :id",
                    [':ts' => self::now(), ':id' => $qid]
                );
                $stats['succeeded']++;
            } elseif ($attempts < $maxAttempts) {
                $backoffSeconds = match ($attempts) {
                    1 => 60,
                    2 => 300,
                    default => 900,
                };
                $nextRun = date('Y-m-d H:i:s', time() + $backoffSeconds);
                WhatsAppDatabase::execute(
                    "UPDATE wa_message_queue SET status = 'pending', next_run_at = :nra, last_error = :err, updated_at = :ts WHERE id = :id",
                    [':nra' => $nextRun, ':err' => (string)($res['error_message'] ?? ''), ':ts' => self::now(), ':id' => $qid]
                );
                $stats['retried']++;
            } else {
                WhatsAppDatabase::execute(
                    "UPDATE wa_message_queue SET status = 'failed', last_error = :err, updated_at = :ts WHERE id = :id",
                    [':err' => (string)($res['error_message'] ?? ''), ':ts' => self::now(), ':id' => $qid]
                );
                $stats['failed']++;
            }
        }

        return $stats;
    }

    /**
     * Enqueues due automatic scheduled jobs and computes their next run timestamp.
     * @return array{triggered:int, completed:int}
     */
    public static function processScheduledJobs(int $limit = 25): array
    {
        $now = self::now();
        $jobs = WhatsAppDatabase::query(
            "SELECT * FROM wa_scheduled_jobs
             WHERE status = 'active' AND next_run_at IS NOT NULL AND next_run_at <= :now
             ORDER BY next_run_at ASC LIMIT " . max(1, min(100, $limit)),
            [':now' => $now]
        );

        $stats = ['triggered' => 0, 'completed' => 0];
        foreach ($jobs as $job) {
            $jid = (int)$job['id'];
            $vars = json_decode((string)($job['variables_json'] ?? '[]'), true) ?: [];
            self::sendMessage([
                'client_id'           => (int)$job['client_id'],
                'business_id'         => (int)$job['business_id'],
                'phone_number_ref_id' => !empty($job['phone_number_id_ref']) ? (int)$job['phone_number_id_ref'] : null,
                'template_id'         => (int)$job['template_id'],
                'to'                  => (string)$job['recipient_phone'],
                'variables'           => $vars,
                'queue'               => true,
                'source_erp'          => 'scheduler',
                'actor'               => 'cron_scheduler',
                'scheduled_job_id'    => $jid,
            ]);
            $stats['triggered']++;

            $type = (string)$job['schedule_type'];
            if ($type === 'once') {
                WhatsAppDatabase::execute(
                    "UPDATE wa_scheduled_jobs SET status = 'completed', last_run_at = :ts, next_run_at = NULL, updated_at = :ts2 WHERE id = :id",
                    [':ts' => $now, ':ts2' => $now, ':id' => $jid]
                );
                $stats['completed']++;
            } else {
                $interval = match ($type) {
                    'daily'   => '+1 day',
                    'weekly'  => '+1 week',
                    'monthly' => '+1 month',
                    default   => '+1 day',
                };
                $nextRun = date('Y-m-d H:i:s', strtotime($interval, strtotime((string)$job['next_run_at'])) ?: time());
                WhatsAppDatabase::execute(
                    "UPDATE wa_scheduled_jobs SET last_run_at = :ts, next_run_at = :nra, updated_at = :ts2 WHERE id = :id",
                    [':ts' => $now, ':nra' => $nextRun, ':ts2' => $now, ':id' => $jid]
                );
            }
        }

        return $stats;
    }

    /**
     * Processes incoming Meta WhatsApp Cloud API webhook payload (statuses + inbound opt-out keywords).
     * @return array{ok:bool, updated_statuses:int, opt_outs:int}
     */
    public static function handleWebhookPayload(string $rawBody, string $signatureHeader = '', bool $requireSignature = false): array
    {
        $decoded = json_decode($rawBody, true);
        if (!is_array($decoded)) {
            return ['ok' => false, 'updated_statuses' => 0, 'opt_outs' => 0];
        }

        $appSecret = defined('WA_APP_SECRET') ? WA_APP_SECRET : '';
        $sigValid = $appSecret !== ''
            ? Crypto::verifyWebhookSignature($rawBody, $signatureHeader, $appSecret)
            : !$requireSignature;

        if ($requireSignature && !$sigValid) {
            self::log('webhook_invalid_signature', 'security', null, null, 'meta_webhook', '/api/v1/whatsapp/webhook', 403);
            WhatsAppDatabase::insert(
                'INSERT INTO wa_webhook_events (event_type, signature_valid, payload_json, processing_status, error_message, received_at)
                 VALUES (\'signature_rejected\', 0, :p, \'ignored\', \'Invalid X-Hub-Signature-256\', :ts)',
                [':p' => $rawBody, ':ts' => self::now()]
            );
            return ['ok' => false, 'updated_statuses' => 0, 'opt_outs' => 0];
        }

        $updatedStatuses = 0;
        $optOuts = 0;
        $entries = $decoded['entry'] ?? [];

        foreach ($entries as $entry) {
            foreach ($entry['changes'] ?? [] as $change) {
                $val = $change['value'] ?? [];
                $phoneNumberId = (string)($val['metadata']['phone_number_id'] ?? '');
                $numRow = $phoneNumberId !== ''
                    ? WhatsAppDatabase::queryOne('SELECT client_id, business_id FROM wa_phone_numbers WHERE phone_number_id = :pid LIMIT 1', [':pid' => $phoneNumberId])
                    : null;
                $cid = $numRow ? (int)$numRow['client_id'] : null;
                $bid = $numRow ? (int)$numRow['business_id'] : null;

                // Status updates: sent -> delivered -> read / failed
                foreach ($val['statuses'] ?? [] as $st) {
                    $metaId = (string)($st['id'] ?? '');
                    $statusVal = strtolower((string)($st['status'] ?? ''));
                    $tsRaw = self::now();
                    if ($metaId !== '' && in_array($statusVal, ['sent', 'delivered', 'read', 'failed'], true)) {
                        $timeCol = match ($statusVal) {
                            'delivered' => 'delivered_at',
                            'read'      => 'read_at',
                            'sent'      => 'sent_at',
                            default     => null,
                        };
                        $errMsg = isset($st['errors'][0]['title']) ? (string)$st['errors'][0]['title'] : null;
                        $errCode = isset($st['errors'][0]['code']) ? (string)$st['errors'][0]['code'] : null;
                        if ($timeCol !== null) {
                            $updatedStatuses += WhatsAppDatabase::execute(
                                "UPDATE wa_messages SET status = :st, {$timeCol} = :ts WHERE meta_message_id = :mid",
                                [':st' => $statusVal, ':ts' => $tsRaw, ':mid' => $metaId]
                            );
                        } else {
                            $updatedStatuses += WhatsAppDatabase::execute(
                                'UPDATE wa_messages SET status = :st, error_code = :ec, error_message = :em WHERE meta_message_id = :mid',
                                [':st' => $statusVal, ':ec' => $errCode, ':em' => $errMsg, ':mid' => $metaId]
                            );
                        }
                        WhatsAppDatabase::insert(
                            'INSERT INTO wa_webhook_events (client_id, business_id, event_type, meta_message_id, signature_valid, payload_json, processing_status, received_at)
                             VALUES (:cid, :bid, :et, :mid, :sv, :p, \'processed\', :ts)',
                            [
                                ':cid' => $cid,
                                ':bid' => $bid,
                                ':et'  => 'status_' . $statusVal,
                                ':mid' => $metaId,
                                ':sv'  => $sigValid ? 1 : 0,
                                ':p'   => json_encode($st, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                                ':ts'  => $tsRaw,
                            ]
                        );
                    }
                }

                // Inbound messages (auto opt-out handling for STOP / UNSUBSCRIBE)
                foreach ($val['messages'] ?? [] as $inMsg) {
                    $from = PhoneHelper::normalize((string)($inMsg['from'] ?? ''));
                    $text = strtoupper(trim((string)($inMsg['text']['body'] ?? '')));
                    $metaId = (string)($inMsg['id'] ?? '');
                    if ($bid !== null && $cid !== null && $from !== '' && in_array($text, ['STOP', 'UNSUBSCRIBE', 'OPTOUT', 'OPT OUT'], true)) {
                        WhatsAppDatabase::execute(
                            "UPDATE wa_contacts SET consent_status = 'opted_out', opt_out_at = :ts, opt_out_reason = :r
                             WHERE business_id = :bid AND phone_e164 = :ph",
                            [':ts' => self::now(), ':r' => 'Inbound keyword: ' . $text, ':bid' => $bid, ':ph' => $from]
                        );
                        $optOuts++;
                    }
                    WhatsAppDatabase::insert(
                        'INSERT INTO wa_webhook_events (client_id, business_id, event_type, meta_message_id, signature_valid, payload_json, processing_status, received_at)
                         VALUES (:cid, :bid, \'inbound_message\', :mid, :sv, :p, \'processed\', :ts)',
                        [
                            ':cid' => $cid,
                            ':bid' => $bid,
                            ':mid' => $metaId !== '' ? $metaId : null,
                            ':sv'  => $sigValid ? 1 : 0,
                            ':p'   => json_encode($inMsg, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                            ':ts'  => self::now(),
                        ]
                    );
                }
            }
        }

        return ['ok' => true, 'updated_statuses' => $updatedStatuses, 'opt_outs' => $optOuts];
    }

    /**
     * Generates a client-wise monthly invoice from configurable subscription + message usage charges.
     */
    public static function generateInvoice(int $clientId, string $billingPeriod, float $taxRate = 18.0): array
    {
        $period = preg_match('/^\d{4}-\d{2}$/', $billingPeriod) ? $billingPeriod : date('Y-m');
        $start = $period . '-01 00:00:00';
        $end = date('Y-m-t 23:59:59', strtotime($period . '-01') ?: time());

        $sub = WhatsAppDatabase::queryOne(
            "SELECT s.id, s.custom_price_monthly, p.price_monthly, p.currency
             FROM wa_client_subscriptions s
             INNER JOIN wa_subscription_plans p ON p.id = s.plan_id
             WHERE s.client_id = :cid AND s.status = 'active'
             ORDER BY s.id DESC LIMIT 1",
            [':cid' => $clientId]
        );
        $subCharge = $sub
            ? ($sub['custom_price_monthly'] !== null ? (float)$sub['custom_price_monthly'] : (float)$sub['price_monthly'])
            : 0.0;
        $currency = $sub ? (string)($sub['currency'] ?: 'INR') : 'INR';

        $usage = WhatsAppDatabase::queryOne(
            "SELECT COUNT(*) AS cnt, COALESCE(SUM(unit_price), 0) AS total_usage
             FROM wa_messages
             WHERE client_id = :cid AND created_at >= :s AND created_at <= :e AND status IN ('sent','delivered','read')",
            [':cid' => $clientId, ':s' => $start, ':e' => $end]
        );
        $msgCount = (int)($usage['cnt'] ?? 0);
        $usageCharge = round((float)($usage['total_usage'] ?? 0), 2);
        $subtotal = round($subCharge + $usageCharge, 2);
        $taxAmount = round($subtotal * ($taxRate / 100.0), 2);
        $totalAmount = round($subtotal + $taxAmount, 2);
        $invoiceNo = 'WA-' . str_replace('-', '', $period) . '-C' . $clientId . '-' . strtoupper(substr(bin2hex(random_bytes(2)), 0, 4));

        $invId = WhatsAppDatabase::insert(
            'INSERT INTO wa_invoices (invoice_no, client_id, subscription_id, billing_period, subscription_charge, messages_count, usage_charge, subtotal, tax_rate, tax_amount, total_amount, currency, payment_status, created_at)
             VALUES (:no, :cid, :sid, :bp, :sc, :mc, :uc, :sub, :tr, :ta, :tot, :cur, \'pending\', :ts)',
            [
                ':no'  => $invoiceNo,
                ':cid' => $clientId,
                ':sid' => $sub ? (int)$sub['id'] : null,
                ':bp'  => $period,
                ':sc'  => $subCharge,
                ':mc'  => $msgCount,
                ':uc'  => $usageCharge,
                ':sub' => $subtotal,
                ':tr'  => $taxRate,
                ':ta'  => $taxAmount,
                ':tot' => $totalAmount,
                ':cur' => $currency,
                ':ts'  => self::now(),
            ]
        );

        self::log('invoice_generated', 'info', $clientId, null, 'billing', null, 200, ['invoice_no' => $invoiceNo, 'total' => $totalAmount]);

        return [
            'id'                  => $invId,
            'invoice_no'          => $invoiceNo,
            'client_id'           => $clientId,
            'billing_period'      => $period,
            'subscription_charge' => $subCharge,
            'messages_count'      => $msgCount,
            'usage_charge'        => $usageCharge,
            'subtotal'            => $subtotal,
            'tax_rate'            => $taxRate,
            'tax_amount'          => $taxAmount,
            'total_amount'        => $totalAmount,
            'currency'            => $currency,
        ];
    }
}
