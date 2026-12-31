<?php
declare(strict_types=1);

if (!defined('SBL_WA_APP')) {
    http_response_code(403);
    exit('Forbidden');
}

use App\Services\WhatsApp\Crypto;
use App\Services\WhatsApp\PhoneHelper;
use App\Services\WhatsApp\TemplateRenderer;
use App\Services\WhatsApp\WhatsAppDatabase;
use App\Services\WhatsApp\WhatsAppService;

$flashMsg = '';
$flashType = 'success';
$revealedApiKey = '';
$revealedVerifyToken = '';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    return;
}

if (!sbl_verify_csrf($_POST['csrf_token'] ?? null)) {
    $flashMsg = 'Security token expired. Please refresh and try again.';
    $flashType = 'danger';
    return;
}

if (defined('SBL_WA_UI_ONLY') && SBL_WA_UI_ONLY) {
    $flashMsg = 'Frontend UI/UX mode — actions will activate once the database is reconnected.';
    $flashType = 'info';
    return;
}

if (!WhatsAppDatabase::connection()) {
    $flashMsg = 'Separate WhatsApp database is not connected yet. Configure WA_DB_HOST, WA_DB_PORT, WA_DB_DATABASE, WA_DB_USERNAME, WA_DB_PASSWORD in .env and run php "database/Whatsapp business APi/migrate.php".';
    $flashType = 'warning';
    return;
}

$action = trim((string)($_POST['action'] ?? ''));
$actor = (string)(sbl_current_user()['email'] ?? sbl_current_user()['name'] ?? 'admin');

try {
    switch ($action) {
        case 'create_business':
            $clientId = max(1, (int)($_POST['client_id'] ?? 1));
            $bizName  = trim((string)($_POST['business_name'] ?? ''));
            $bizCode  = strtoupper(preg_replace('/[^a-zA-Z0-9_-]/', '', trim((string)($_POST['business_code'] ?? ''))) ?? '');
            $erpType  = trim((string)($_POST['erp_type'] ?? 'Custom ERP'));
            if ($bizName === '') {
                throw new RuntimeException('Business name is required.');
            }
            if ($bizCode === '') {
                $bizCode = 'BIZ-' . strtoupper(substr(bin2hex(random_bytes(3)), 0, 6));
            }
            $bid = WhatsAppDatabase::insert(
                'INSERT INTO wa_businesses (client_id, business_name, business_code, erp_type, contact_name, contact_phone, contact_email, gstin, status, created_at)
                 VALUES (:cid, :bn, :bc, :erp, :cn, :cp, :ce, :gst, \'active\', :ts)',
                [
                    ':cid' => $clientId,
                    ':bn'  => $bizName,
                    ':bc'  => $bizCode,
                    ':erp' => $erpType,
                    ':cn'  => trim((string)($_POST['contact_name'] ?? '')) ?: null,
                    ':cp'  => trim((string)($_POST['contact_phone'] ?? '')) ?: null,
                    ':ce'  => trim((string)($_POST['contact_email'] ?? '')) ?: null,
                    ':gst' => strtoupper(trim((string)($_POST['gstin'] ?? ''))) ?: null,
                    ':ts'  => WhatsAppService::now(),
                ]
            );
            WhatsAppService::log('business_created', 'info', $clientId, $bid, $actor, 'whatsapp_portal.php', 200, ['code' => $bizCode]);
            $flashMsg = "Business '{$bizName}' ({$bizCode}) created.";
            break;

        case 'toggle_business':
            $bid = (int)($_POST['business_id'] ?? 0);
            $newSt = ($_POST['new_status'] ?? 'active') === 'suspended' ? 'suspended' : 'active';
            WhatsAppDatabase::execute('UPDATE wa_businesses SET status = :st WHERE id = :id', [':st' => $newSt, ':id' => $bid]);
            WhatsAppService::log('business_status_changed', 'info', null, $bid, $actor, null, 200, ['status' => $newSt]);
            $flashMsg = "Business status updated to {$newSt}.";
            break;

        case 'create_account':
            $bizId   = (int)($_POST['business_id'] ?? 0);
            $wabaId  = trim((string)($_POST['waba_id'] ?? ''));
            $disp    = trim((string)($_POST['display_name'] ?? ''));
            $apiMode = ($_POST['api_mode'] ?? 'mock') === 'live' ? 'live' : 'mock';
            $graphV  = trim((string)($_POST['graph_version'] ?? WA_GRAPH_VERSION));
            $bizRow  = WhatsAppDatabase::queryOne('SELECT client_id FROM wa_businesses WHERE id = :id LIMIT 1', [':id' => $bizId]);
            if (!$bizRow || $wabaId === '' || $disp === '') {
                throw new RuntimeException('Select a valid business and enter Display Name & WABA ID.');
            }
            $verifyPlain = Crypto::generateVerifyToken();
            $accId = WhatsAppDatabase::insert(
                'INSERT INTO wa_accounts (client_id, business_id, waba_id, display_name, api_mode, graph_version, webhook_verify_token_enc, status, created_at)
                 VALUES (:cid, :bid, :waba, :disp, :mode, :gv, :vt, \'active\', :ts)',
                [
                    ':cid'  => (int)$bizRow['client_id'],
                    ':bid'  => $bizId,
                    ':waba' => $wabaId,
                    ':disp' => $disp,
                    ':mode' => $apiMode,
                    ':gv'   => $graphV ?: 'v21.0',
                    ':vt'   => Crypto::encrypt($verifyPlain),
                    ':ts'   => WhatsAppService::now(),
                ]
            );
            $revealedVerifyToken = $verifyPlain;
            WhatsAppService::log('waba_account_created', 'info', (int)$bizRow['client_id'], $bizId, $actor, null, 200, ['account_id' => $accId, 'mode' => $apiMode]);
            $flashMsg = "WhatsApp Business Account '{$disp}' added in " . strtoupper($apiMode) . " mode. Copy the Verify Token shown below.";
            break;

        case 'toggle_account_mode':
            $accId = (int)($_POST['account_id'] ?? 0);
            $newMode = ($_POST['api_mode'] ?? 'mock') === 'live' ? 'live' : 'mock';
            WhatsAppDatabase::execute('UPDATE wa_accounts SET api_mode = :m WHERE id = :id', [':m' => $newMode, ':id' => $accId]);
            WhatsAppService::log('account_mode_switched', 'info', null, null, $actor, null, 200, ['account_id' => $accId, 'mode' => $newMode]);
            $flashMsg = 'Account switched to ' . strtoupper($newMode) . ' mode.';
            break;

        case 'add_number':
            $accId    = (int)($_POST['account_id'] ?? 0);
            $phoneId  = trim((string)($_POST['phone_number_id'] ?? ''));
            $displayN = trim((string)($_POST['display_phone_number'] ?? ''));
            $verified = trim((string)($_POST['verified_name'] ?? ''));
            $isDef    = !empty($_POST['is_default']) ? 1 : 0;
            $acc = WhatsAppDatabase::queryOne('SELECT client_id, business_id FROM wa_accounts WHERE id = :id LIMIT 1', [':id' => $accId]);
            if (!$acc || $phoneId === '' || $displayN === '') {
                throw new RuntimeException('Account, Meta Phone Number ID, and Display Number are required.');
            }
            if ($isDef === 1) {
                WhatsAppDatabase::execute('UPDATE wa_phone_numbers SET is_default = 0 WHERE business_id = :bid', [':bid' => (int)$acc['business_id']]);
            }
            WhatsAppDatabase::insert(
                'INSERT INTO wa_phone_numbers (client_id, business_id, account_id, phone_number_id, display_phone_number, verified_name, is_default, status, created_at)
                 VALUES (:cid, :bid, :aid, :pid, :dp, :vn, :def, \'active\', :ts)',
                [
                    ':cid' => (int)$acc['client_id'],
                    ':bid' => (int)$acc['business_id'],
                    ':aid' => $accId,
                    ':pid' => $phoneId,
                    ':dp'  => $displayN,
                    ':vn'  => $verified ?: null,
                    ':def' => $isDef,
                    ':ts'  => WhatsAppService::now(),
                ]
            );
            WhatsAppService::log('phone_number_added', 'info', (int)$acc['client_id'], (int)$acc['business_id'], $actor, null, 200, ['phone_number_id' => $phoneId]);
            $flashMsg = "Business number '{$displayN}' registered.";
            break;

        case 'save_credential':
            $accId     = (int)($_POST['account_id'] ?? 0);
            $appId     = trim((string)($_POST['app_id'] ?? ''));
            $token     = trim((string)($_POST['access_token'] ?? ''));
            $secret    = trim((string)($_POST['app_secret'] ?? ''));
            $expiresAt = trim((string)($_POST['token_expires_at'] ?? ''));
            $acc = WhatsAppDatabase::queryOne('SELECT client_id, business_id FROM wa_accounts WHERE id = :id LIMIT 1', [':id' => $accId]);
            if (!$acc || $token === '') {
                throw new RuntimeException('Valid account and Access Token are required.');
            }
            WhatsAppDatabase::execute('UPDATE wa_credentials SET is_active = 0 WHERE account_id = :aid', [':aid' => $accId]);
            WhatsAppDatabase::insert(
                'INSERT INTO wa_credentials (client_id, business_id, account_id, app_id, access_token_enc, app_secret_enc, token_preview, token_expires_at, is_active, rotated_at, created_at)
                 VALUES (:cid, :bid, :aid, :appid, :tok, :sec, :prev, :exp, 1, :ts, :ts2)',
                [
                    ':cid'   => (int)$acc['client_id'],
                    ':bid'   => (int)$acc['business_id'],
                    ':aid'   => $accId,
                    ':appid' => $appId ?: null,
                    ':tok'   => Crypto::encrypt($token),
                    ':sec'   => $secret !== '' ? Crypto::encrypt($secret) : null,
                    ':prev'  => Crypto::maskToken($token),
                    ':exp'   => $expiresAt !== '' ? str_replace('T', ' ', $expiresAt) . ':00' : null,
                    ':ts'    => WhatsAppService::now(),
                    ':ts2'   => WhatsAppService::now(),
                ]
            );
            WhatsAppService::log('credential_saved_encrypted', 'security', (int)$acc['client_id'], (int)$acc['business_id'], $actor, null, 200, ['account_id' => $accId]);
            $flashMsg = 'API credentials encrypted with AES-256-GCM and stored securely.';
            break;

        case 'create_api_key':
            $bizId      = (int)($_POST['business_id'] ?? 0);
            $keyName    = trim((string)($_POST['key_name'] ?? 'ERP API Key'));
            $monthlyLim = max(0, (int)($_POST['monthly_limit'] ?? 2000));
            $rateLim    = max(1, (int)($_POST['rate_limit_per_min'] ?? 60));
            $allowedIps = trim((string)($_POST['allowed_ips'] ?? ''));
            $expiresAt  = trim((string)($_POST['expires_at'] ?? ''));
            $bizRow = WhatsAppDatabase::queryOne('SELECT client_id FROM wa_businesses WHERE id = :id LIMIT 1', [':id' => $bizId]);
            if (!$bizRow) {
                throw new RuntimeException('Select a valid business.');
            }
            $gen = Crypto::generateApiKey();
            WhatsAppDatabase::insert(
                'INSERT INTO wa_api_keys (client_id, business_id, key_name, key_prefix, key_hash, monthly_limit, rate_limit_per_min, allowed_ips, is_active, expires_at, created_by, created_at)
                 VALUES (:cid, :bid, :kn, :kp, :kh, :ml, :rl, :ips, 1, :exp, :by, :ts)',
                [
                    ':cid' => (int)$bizRow['client_id'],
                    ':bid' => $bizId,
                    ':kn'  => $keyName,
                    ':kp'  => $gen['prefix'],
                    ':kh'  => $gen['hash'],
                    ':ml'  => $monthlyLim,
                    ':rl'  => $rateLim,
                    ':ips' => $allowedIps ?: null,
                    ':exp' => $expiresAt !== '' ? str_replace('T', ' ', $expiresAt) . ':00' : null,
                    ':by'  => $actor,
                    ':ts'  => WhatsAppService::now(),
                ]
            );
            $revealedApiKey = $gen['plain'];
            WhatsAppService::log('api_key_created', 'security', (int)$bizRow['client_id'], $bizId, $actor, null, 200, ['key_name' => $keyName, 'prefix' => $gen['prefix']]);
            $flashMsg = "API key '{$keyName}' created! Copy it now — it will never be shown again.";
            break;

        case 'toggle_api_key':
            $kid = (int)($_POST['key_id'] ?? 0);
            $newState = !empty($_POST['is_active']) ? 1 : 0;
            WhatsAppDatabase::execute('UPDATE wa_api_keys SET is_active = :st WHERE id = :id', [':st' => $newState, ':id' => $kid]);
            WhatsAppService::log($newState ? 'api_key_enabled' : 'api_key_disabled', 'security', null, null, $actor, null, 200, ['key_id' => $kid]);
            $flashMsg = $newState ? 'API key enabled.' : 'API key disabled.';
            break;

        case 'save_contact':
            $bizId   = (int)($_POST['business_id'] ?? 0);
            $phone   = PhoneHelper::normalize((string)($_POST['phone'] ?? ''));
            $name    = trim((string)($_POST['name'] ?? ''));
            $consent = in_array($_POST['consent_status'] ?? '', ['opted_in', 'opted_out', 'pending'], true) ? $_POST['consent_status'] : 'opted_in';
            $tags    = trim((string)($_POST['tags'] ?? ''));
            $bizRow  = WhatsAppDatabase::queryOne('SELECT client_id FROM wa_businesses WHERE id = :id LIMIT 1', [':id' => $bizId]);
            if (!$bizRow || !PhoneHelper::isValidE164($phone)) {
                throw new RuntimeException('Valid business and phone number are required.');
            }
            $existing = WhatsAppDatabase::queryOne('SELECT id FROM wa_contacts WHERE business_id = :bid AND phone_e164 = :ph LIMIT 1', [':bid' => $bizId, ':ph' => $phone]);
            $now = WhatsAppService::now();
            if ($existing) {
                WhatsAppDatabase::execute(
                    'UPDATE wa_contacts SET name = :nm, consent_status = :cs, tags = :tg, opt_out_at = :oa, updated_at = :ts WHERE id = :id',
                    [':nm' => $name ?: null, ':cs' => $consent, ':tg' => $tags ?: null, ':oa' => $consent === 'opted_out' ? $now : null, ':ts' => $now, ':id' => $existing['id']]
                );
            } else {
                WhatsAppDatabase::insert(
                    'INSERT INTO wa_contacts (client_id, business_id, phone_e164, name, consent_status, consent_source, consent_at, opt_out_at, tags, created_at)
                     VALUES (:cid, :bid, :ph, :nm, :cs, \'office_ui\', :ca, :oa, :tg, :ts)',
                    [
                        ':cid' => (int)$bizRow['client_id'],
                        ':bid' => $bizId,
                        ':ph'  => $phone,
                        ':nm'  => $name ?: null,
                        ':cs'  => $consent,
                        ':ca'  => $consent === 'opted_in' ? $now : null,
                        ':oa'  => $consent === 'opted_out' ? $now : null,
                        ':tg'  => $tags ?: null,
                        ':ts'  => $now,
                    ]
                );
            }
            $flashMsg = "Contact {$phone} saved ({$consent}).";
            break;

        case 'toggle_consent':
            $ctId = (int)($_POST['contact_id'] ?? 0);
            $newCs = ($_POST['consent_status'] ?? 'opted_in') === 'opted_out' ? 'opted_out' : 'opted_in';
            $now = WhatsAppService::now();
            WhatsAppDatabase::execute(
                'UPDATE wa_contacts SET consent_status = :cs, opt_out_at = :oa, opt_out_reason = :r, updated_at = :ts WHERE id = :id',
                [':cs' => $newCs, ':oa' => $newCs === 'opted_out' ? $now : null, ':r' => $newCs === 'opted_out' ? 'Manual opt-out by staff' : null, ':ts' => $now, ':id' => $ctId]
            );
            $flashMsg = "Contact consent updated to {$newCs}.";
            break;

        case 'save_template':
            $bizId   = (int)($_POST['business_id'] ?? 0);
            $tplName = trim((string)($_POST['template_name'] ?? ''));
            $metaTpl = trim((string)($_POST['meta_template_name'] ?? $tplName));
            $cat     = in_array($_POST['category'] ?? '', ['utility', 'marketing', 'authentication', 'service'], true) ? $_POST['category'] : 'utility';
            $lang    = trim((string)($_POST['language_code'] ?? 'en'));
            $header  = trim((string)($_POST['header_text'] ?? ''));
            $bodyTxt = trim((string)($_POST['body_text'] ?? ''));
            $footer  = trim((string)($_POST['footer_text'] ?? ''));
            $appSt   = in_array($_POST['approval_status'] ?? '', ['approved', 'pending', 'rejected', 'draft'], true) ? $_POST['approval_status'] : 'approved';
            $bizRow  = WhatsAppDatabase::queryOne('SELECT client_id FROM wa_businesses WHERE id = :id LIMIT 1', [':id' => $bizId]);
            if (!$bizRow || $tplName === '' || $bodyTxt === '') {
                throw new RuntimeException('Business, template name, and body text are required.');
            }
            $vars = TemplateRenderer::extractVariables($bodyTxt);
            WhatsAppDatabase::insert(
                'INSERT INTO wa_templates (client_id, business_id, template_name, meta_template_name, category, language_code, header_text, body_text, footer_text, variables_json, approval_status, is_active, created_at)
                 VALUES (:cid, :bid, :tn, :mtn, :cat, :lang, :hd, :bd, :ft, :vars, :ast, 1, :ts)',
                [
                    ':cid'  => (int)$bizRow['client_id'],
                    ':bid'  => $bizId,
                    ':tn'   => $tplName,
                    ':mtn'  => $metaTpl,
                    ':cat'  => $cat,
                    ':lang' => $lang,
                    ':hd'   => $header ?: null,
                    ':bd'   => $bodyTxt,
                    ':ft'   => $footer ?: null,
                    ':vars' => json_encode($vars, JSON_UNESCAPED_UNICODE),
                    ':ast'  => $appSt,
                    ':ts'   => WhatsAppService::now(),
                ]
            );
            $flashMsg = "Template '{$tplName}' saved with " . count($vars) . ' dynamic variable(s).';
            break;

        case 'send_message':
            $bizId = (int)($_POST['business_id'] ?? 0);
            $bizRow = WhatsAppDatabase::queryOne('SELECT client_id FROM wa_businesses WHERE id = :id LIMIT 1', [':id' => $bizId]);
            if (!$bizRow) {
                throw new RuntimeException('Select a valid business.');
            }
            $varsRaw = trim((string)($_POST['variables_json'] ?? ''));
            $vars = [];
            if ($varsRaw !== '') {
                $decoded = json_decode($varsRaw, true);
                if (is_array($decoded)) {
                    $vars = $decoded;
                } else {
                    $vars = array_map('trim', explode(',', $varsRaw));
                }
            }
            $res = WhatsAppService::sendMessage([
                'client_id'           => (int)$bizRow['client_id'],
                'business_id'         => $bizId,
                'phone_number_ref_id' => (int)($_POST['phone_number_ref_id'] ?? 0) ?: null,
                'to'                  => (string)($_POST['recipient_phone'] ?? ''),
                'template_id'         => (int)($_POST['template_id'] ?? 0) ?: null,
                'variables'           => $vars,
                'text'                => (string)($_POST['text_body'] ?? ''),
                'queue'               => !empty($_POST['send_queued']),
                'source_erp'          => 'office_ui',
                'actor'               => $actor,
            ]);
            if (!$res['ok']) {
                $flashType = 'danger';
                $flashMsg = 'Send failed: ' . ($res['error'] ?? 'Unknown error');
            } else {
                $flashMsg = sprintf(
                    'Message #%d %s (%s mode)%s.',
                    (int)$res['message_id'],
                    strtoupper((string)$res['status']),
                    strtoupper((string)$res['api_mode']),
                    !empty($res['meta_message_id']) ? ' · ID: ' . $res['meta_message_id'] : ''
                );
            }
            break;

        case 'create_schedule':
            $bizId   = (int)($_POST['business_id'] ?? 0);
            $tplId   = (int)($_POST['template_id'] ?? 0);
            $to      = PhoneHelper::normalize((string)($_POST['recipient_phone'] ?? ''));
            $type    = in_array($_POST['schedule_type'] ?? '', ['once', 'daily', 'weekly', 'monthly'], true) ? $_POST['schedule_type'] : 'once';
            $runAtRaw = trim((string)($_POST['run_at'] ?? ''));
            $ts = strtotime($runAtRaw);
            $bizRow = WhatsAppDatabase::queryOne('SELECT client_id FROM wa_businesses WHERE id = :id LIMIT 1', [':id' => $bizId]);
            if (!$bizRow || $tplId <= 0 || !PhoneHelper::isValidE164($to) || $ts === false) {
                throw new RuntimeException('Business, template, valid phone, and schedule date/time are required.');
            }
            $varsRaw = trim((string)($_POST['variables_json'] ?? ''));
            $vars = [];
            if ($varsRaw !== '') {
                $decoded = json_decode($varsRaw, true);
                $vars = is_array($decoded) ? $decoded : array_map('trim', explode(',', $varsRaw));
            }
            $runAt = date('Y-m-d H:i:s', $ts);
            WhatsAppDatabase::insert(
                'INSERT INTO wa_scheduled_jobs (client_id, business_id, phone_number_id_ref, template_id, recipient_phone, variables_json, schedule_type, run_at, next_run_at, status, notes, created_by, created_at)
                 VALUES (:cid, :bid, :pref, :tid, :ph, :vars, :st, :ra, :nra, \'active\', :notes, :by, :ts)',
                [
                    ':cid'   => (int)$bizRow['client_id'],
                    ':bid'   => $bizId,
                    ':pref'  => (int)($_POST['phone_number_ref_id'] ?? 0) ?: null,
                    ':tid'   => $tplId,
                    ':ph'    => $to,
                    ':vars'  => json_encode($vars, JSON_UNESCAPED_UNICODE),
                    ':st'    => $type,
                    ':ra'    => $runAt,
                    ':nra'   => $runAt,
                    ':notes' => trim((string)($_POST['notes'] ?? '')) ?: null,
                    ':by'    => $actor,
                    ':ts'    => WhatsAppService::now(),
                ]
            );
            $flashMsg = "Scheduled ({$type}) WhatsApp job created for {$runAt}.";
            break;

        case 'toggle_schedule':
            $jid = (int)($_POST['job_id'] ?? 0);
            $newSt = in_array($_POST['status'] ?? '', ['active', 'paused', 'cancelled'], true) ? $_POST['status'] : 'paused';
            WhatsAppDatabase::execute('UPDATE wa_scheduled_jobs SET status = :st WHERE id = :id', [':st' => $newSt, ':id' => $jid]);
            $flashMsg = "Schedule #{$jid} set to {$newSt}.";
            break;

        case 'run_worker_now':
            $sched = WhatsAppService::processScheduledJobs(25);
            $q = WhatsAppService::processQueue(50);
            $flashMsg = "Worker executed — Scheduled triggered: {$sched['triggered']} | Queue processed: {$q['processed']} (ok: {$q['succeeded']}, retried: {$q['retried']}, failed: {$q['failed']}).";
            break;

        case 'simulate_webhook':
            $metaId = trim((string)($_POST['meta_message_id'] ?? ''));
            $status = in_array($_POST['webhook_status'] ?? '', ['delivered', 'read', 'failed'], true) ? $_POST['webhook_status'] : 'delivered';
            $phoneId = trim((string)($_POST['phone_number_id'] ?? ''));
            $payload = json_encode([
                'object' => 'whatsapp_business_account',
                'entry'  => [[
                    'changes' => [[
                        'value' => [
                            'metadata' => ['phone_number_id' => $phoneId],
                            'statuses' => [['id' => $metaId, 'status' => $status, 'timestamp' => (string)time()]],
                        ],
                    ]],
                ]],
            ]);
            $res = WhatsAppService::handleWebhookPayload((string)$payload, '', false);
            $flashMsg = "Simulated webhook '{$status}' processed — updated rows: {$res['updated_statuses']}.";
            break;

        case 'save_plan':
            $planName = trim((string)($_POST['plan_name'] ?? ''));
            $planCode = strtolower(preg_replace('/[^a-zA-Z0-9_-]/', '', trim((string)($_POST['plan_code'] ?? ''))) ?? '');
            if ($planName === '' || $planCode === '') {
                throw new RuntimeException('Plan name and unique code are required.');
            }
            WhatsAppDatabase::insert(
                'INSERT INTO wa_subscription_plans (plan_name, plan_code, description, price_monthly, price_utility, price_marketing, price_authentication, price_service, monthly_message_limit, rate_limit_per_min, max_businesses, max_numbers, is_active)
                 VALUES (:pn, :pc, :desc, :pm, :pu, :pmk, :pa, :ps, :lim, :rl, :mb, :mn, 1)',
                [
                    ':pn'   => $planName,
                    ':pc'   => $planCode,
                    ':desc' => trim((string)($_POST['description'] ?? '')) ?: null,
                    ':pm'   => max(0.0, (float)($_POST['price_monthly'] ?? 0)),
                    ':pu'   => max(0.0, (float)($_POST['price_utility'] ?? 0)),
                    ':pmk'  => max(0.0, (float)($_POST['price_marketing'] ?? 0)),
                    ':pa'   => max(0.0, (float)($_POST['price_authentication'] ?? 0)),
                    ':ps'   => max(0.0, (float)($_POST['price_service'] ?? 0)),
                    ':lim'  => max(0, (int)($_POST['monthly_message_limit'] ?? 1000)),
                    ':rl'   => max(1, (int)($_POST['rate_limit_per_min'] ?? 60)),
                    ':mb'   => max(1, (int)($_POST['max_businesses'] ?? 1)),
                    ':mn'   => max(1, (int)($_POST['max_numbers'] ?? 1)),
                ]
            );
            $flashMsg = "Subscription plan '{$planName}' created with configurable pricing.";
            break;

        case 'assign_subscription':
            $cid = max(1, (int)($_POST['client_id'] ?? 1));
            $pid = (int)($_POST['plan_id'] ?? 0);
            if ($pid <= 0) {
                throw new RuntimeException('Select a valid subscription plan.');
            }
            WhatsAppDatabase::insert(
                'INSERT INTO wa_client_subscriptions (client_id, plan_id, status, period_start, period_end, custom_monthly_limit, custom_price_monthly, custom_price_utility, custom_price_marketing, custom_price_auth, custom_price_service, notes, created_at)
                 VALUES (:cid, :pid, \'active\', :ps, :pe, :cml, :cpm, :cpu, :cpmk, :cpa, :cps, :nt, :ts)',
                [
                    ':cid'  => $cid,
                    ':pid'  => $pid,
                    ':ps'   => trim((string)($_POST['period_start'] ?? '')) ?: date('Y-m-d'),
                    ':pe'   => trim((string)($_POST['period_end'] ?? '')) ?: date('Y-m-d', strtotime('+1 month')),
                    ':cml'  => ($_POST['custom_monthly_limit'] ?? '') !== '' ? max(0, (int)$_POST['custom_monthly_limit']) : null,
                    ':cpm'  => ($_POST['custom_price_monthly'] ?? '') !== '' ? max(0.0, (float)$_POST['custom_price_monthly']) : null,
                    ':cpu'  => ($_POST['custom_price_utility'] ?? '') !== '' ? max(0.0, (float)$_POST['custom_price_utility']) : null,
                    ':cpmk' => ($_POST['custom_price_marketing'] ?? '') !== '' ? max(0.0, (float)$_POST['custom_price_marketing']) : null,
                    ':cpa'  => ($_POST['custom_price_auth'] ?? '') !== '' ? max(0.0, (float)$_POST['custom_price_auth']) : null,
                    ':cps'  => ($_POST['custom_price_service'] ?? '') !== '' ? max(0.0, (float)$_POST['custom_price_service']) : null,
                    ':nt'   => trim((string)($_POST['notes'] ?? '')) ?: null,
                    ':ts'   => WhatsAppService::now(),
                ]
            );
            $flashMsg = "Subscription assigned to Client #{$cid}.";
            break;

        case 'generate_invoice':
            $cid = max(1, (int)($_POST['client_id'] ?? 1));
            $period = trim((string)($_POST['billing_period'] ?? date('Y-m')));
            $taxRate = max(0.0, (float)($_POST['tax_rate'] ?? WA_TAX_RATE));
            $inv = WhatsAppService::generateInvoice($cid, $period, $taxRate);
            $flashMsg = "Invoice {$inv['invoice_no']} generated — Total ₹" . number_format($inv['total_amount'], 2);
            break;

        case 'mark_invoice_paid':
            $invId = (int)($_POST['invoice_id'] ?? 0);
            $ref   = trim((string)($_POST['payment_ref'] ?? ''));
            WhatsAppDatabase::execute(
                "UPDATE wa_invoices SET payment_status = 'paid', paid_at = :ts, payment_ref = :ref WHERE id = :id",
                [':ts' => WhatsAppService::now(), ':ref' => $ref ?: null, ':id' => $invId]
            );
            $flashMsg = "Invoice #{$invId} marked as PAID.";
            break;

        case 'run_wa_migrations':
            $conn = WhatsAppDatabase::connection();
            if (!$conn) {
                throw new RuntimeException('Separate WhatsApp database is not connected.');
            }
            $migRes = WhatsAppDatabase::runMigrations($conn);
            $flashMsg = sprintf(
                'Migrations complete — applied: %d, already applied: %d.',
                count($migRes['applied']),
                count($migRes['skipped'])
            );
            break;
    }
} catch (Throwable $e) {
    $flashType = 'danger';
    $flashMsg = $e->getMessage();
}
