<?php
declare(strict_types=1);

/**
 * Local Automated Test Suite — WhatsApp Business API Management Module
 * Runs completely isolated in-memory using SQLite PDO + MockWhatsAppProvider.
 * Never touches production MySQL data or live Meta API endpoints.
 *
 * Run: php tests/whatsapp_test.php
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit('CLI only.');
}

define('WA_DEFAULT_MODE', 'mock');
define('WA_GRAPH_VERSION', 'v21.0');
define('WA_ENCRYPTION_KEY', 'test-aes-256-gcm-secret-key-for-local-suite-32bytes');
define('WA_WEBHOOK_VERIFY_TOKEN', 'test_verify_token_123');
define('WA_APP_SECRET', 'test_meta_app_secret_xyz');
define('WA_DEFAULT_RATE_LIMIT', 60);
define('WA_TAX_RATE', 18.0);

require_once __DIR__ . '/../app/Core/Database.php';
require_once __DIR__ . '/../app/Services/WhatsApp/bootstrap.php';

use App\Services\WhatsApp\Crypto;
use App\Services\WhatsApp\PhoneHelper;
use App\Services\WhatsApp\TemplateRenderer;
use App\Services\WhatsApp\WhatsAppDatabase;
use App\Services\WhatsApp\WhatsAppService;

$passed = 0;
$failed = 0;

function assertTrue(bool $cond, string $label): void {
    global $passed, $failed;
    if ($cond) {
        $passed++;
        echo "[PASS] {$label}\n";
    } else {
        $failed++;
        echo "[FAIL] {$label}\n";
    }
}

// 1. Setup isolated in-memory SQLite schema mirroring database/Whatsapp business APi/migrations/001_create_whatsapp_schema.sql
$pdo = new PDO('sqlite::memory:');
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);

$sqliteSchema = <<<SQL
CREATE TABLE wa_schema_migrations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  migration TEXT NOT NULL UNIQUE,
  applied_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE wa_subscription_plans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  plan_name TEXT, plan_code TEXT UNIQUE, description TEXT,
  price_monthly REAL DEFAULT 0, price_utility REAL DEFAULT 0,
  price_marketing REAL DEFAULT 0, price_authentication REAL DEFAULT 0,
  price_service REAL DEFAULT 0, currency TEXT DEFAULT 'INR',
  monthly_message_limit INTEGER DEFAULT 1000, rate_limit_per_min INTEGER DEFAULT 60,
  max_businesses INTEGER DEFAULT 1, max_numbers INTEGER DEFAULT 1,
  is_active INTEGER DEFAULT 1, created_at TEXT, updated_at TEXT
);
CREATE TABLE wa_client_subscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER, plan_id INTEGER, status TEXT DEFAULT 'active',
  period_start TEXT, period_end TEXT, custom_monthly_limit INTEGER,
  custom_price_monthly REAL, custom_price_utility REAL,
  custom_price_marketing REAL, custom_price_auth REAL, custom_price_service REAL,
  notes TEXT, created_at TEXT, updated_at TEXT
);
CREATE TABLE wa_businesses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER, business_name TEXT, business_code TEXT UNIQUE,
  erp_type TEXT, contact_name TEXT, contact_phone TEXT, contact_email TEXT,
  gstin TEXT, timezone TEXT DEFAULT 'Asia/Kolkata', status TEXT DEFAULT 'active',
  created_at TEXT, updated_at TEXT
);
CREATE TABLE wa_accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER, business_id INTEGER, waba_id TEXT, display_name TEXT,
  api_mode TEXT DEFAULT 'mock', graph_version TEXT DEFAULT 'v21.0',
  webhook_verify_token_enc TEXT, status TEXT DEFAULT 'active',
  last_health_check_at TEXT, created_at TEXT, updated_at TEXT
);
CREATE TABLE wa_phone_numbers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER, business_id INTEGER, account_id INTEGER,
  phone_number_id TEXT UNIQUE, display_phone_number TEXT, verified_name TEXT,
  quality_rating TEXT DEFAULT 'UNKNOWN', is_default INTEGER DEFAULT 0,
  status TEXT DEFAULT 'active', created_at TEXT, updated_at TEXT
);
CREATE TABLE wa_credentials (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER, business_id INTEGER, account_id INTEGER,
  app_id TEXT, access_token_enc TEXT, app_secret_enc TEXT,
  token_preview TEXT, token_expires_at TEXT, is_active INTEGER DEFAULT 1,
  rotated_at TEXT, created_at TEXT, updated_at TEXT
);
CREATE TABLE wa_api_keys (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER, business_id INTEGER, key_name TEXT, key_prefix TEXT,
  key_hash TEXT UNIQUE, monthly_limit INTEGER DEFAULT 1000,
  rate_limit_per_min INTEGER DEFAULT 60, allowed_ips TEXT,
  is_active INTEGER DEFAULT 1, last_used_at TEXT, expires_at TEXT,
  created_by TEXT, created_at TEXT, updated_at TEXT
);
CREATE TABLE wa_contacts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER, business_id INTEGER, phone_e164 TEXT, name TEXT,
  consent_status TEXT DEFAULT 'opted_in', consent_source TEXT,
  consent_at TEXT, opt_out_at TEXT, opt_out_reason TEXT, tags TEXT,
  created_at TEXT, updated_at TEXT, UNIQUE(business_id, phone_e164)
);
CREATE TABLE wa_templates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER, business_id INTEGER, template_name TEXT, meta_template_name TEXT,
  category TEXT DEFAULT 'utility', language_code TEXT DEFAULT 'en',
  header_text TEXT, body_text TEXT, footer_text TEXT, variables_json TEXT,
  approval_status TEXT DEFAULT 'approved', is_active INTEGER DEFAULT 1,
  created_at TEXT, updated_at TEXT, UNIQUE(business_id, template_name, language_code)
);
CREATE TABLE wa_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER, business_id INTEGER, phone_number_id_ref INTEGER,
  contact_id INTEGER, template_id INTEGER, recipient_phone TEXT,
  direction TEXT DEFAULT 'outbound', message_type TEXT DEFAULT 'template',
  category TEXT DEFAULT 'utility', rendered_body TEXT, variables_json TEXT,
  api_mode TEXT DEFAULT 'mock', meta_message_id TEXT, status TEXT DEFAULT 'queued',
  unit_price REAL DEFAULT 0, currency TEXT DEFAULT 'INR',
  error_code TEXT, error_message TEXT, idempotency_key TEXT,
  source_erp TEXT, scheduled_job_id INTEGER,
  sent_at TEXT, delivered_at TEXT, read_at TEXT, created_at TEXT
);
CREATE TABLE wa_message_queue (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER, business_id INTEGER, message_id INTEGER, payload_json TEXT,
  status TEXT DEFAULT 'pending', attempts INTEGER DEFAULT 0, max_attempts INTEGER DEFAULT 3,
  next_run_at TEXT, locked_at TEXT, last_error TEXT, created_at TEXT, updated_at TEXT
);
CREATE TABLE wa_scheduled_jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER, business_id INTEGER, phone_number_id_ref INTEGER,
  template_id INTEGER, recipient_phone TEXT, variables_json TEXT,
  schedule_type TEXT DEFAULT 'once', run_at TEXT, next_run_at TEXT,
  last_run_at TEXT, status TEXT DEFAULT 'active', notes TEXT,
  created_by TEXT, created_at TEXT, updated_at TEXT
);
CREATE TABLE wa_webhook_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER, business_id INTEGER, event_type TEXT, meta_message_id TEXT,
  signature_valid INTEGER DEFAULT 0, payload_json TEXT,
  processing_status TEXT DEFAULT 'processed', error_message TEXT, received_at TEXT
);
CREATE TABLE wa_invoices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_no TEXT UNIQUE, client_id INTEGER, subscription_id INTEGER,
  billing_period TEXT, subscription_charge REAL DEFAULT 0,
  messages_count INTEGER DEFAULT 0, usage_charge REAL DEFAULT 0,
  subtotal REAL DEFAULT 0, tax_rate REAL DEFAULT 18, tax_amount REAL DEFAULT 0,
  total_amount REAL DEFAULT 0, currency TEXT DEFAULT 'INR',
  payment_status TEXT DEFAULT 'pending', paid_at TEXT, payment_ref TEXT,
  notes TEXT, created_at TEXT
);
CREATE TABLE wa_system_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER, business_id INTEGER, actor TEXT, level TEXT,
  action TEXT, endpoint TEXT, http_status INTEGER, context_json TEXT,
  ip_address TEXT, created_at TEXT
);
SQL;
$pdo->exec($sqliteSchema);
WhatsAppDatabase::setConnection($pdo);

// Test 0: Separate DB isolation, SQL splitter & migration tracking
$testSql = "-- comment;\nINSERT INTO t (a) VALUES ('hello; world'); /* block; comment */\nSELECT `x` FROM t # hash; comment\n;";
$stmts = WhatsAppDatabase::splitSqlStatements($testSql);
assertTrue(count($stmts) === 2 && str_contains($stmts[0], "'hello; world'"), 'SQL splitter preserves semicolons inside quotes and strips comments');
$waHealth = WhatsAppDatabase::healthCheck();
assertTrue($waHealth['connected'] === true && $waHealth['tables_count'] === 16, 'WhatsAppDatabase healthCheck reports all 16 tables');
$migFiles = glob(__DIR__ . '/../database/Whatsapp business APi/migrations/*.sql') ?: [];
sort($migFiles, SORT_STRING);
$combinedSchema = file_get_contents(__DIR__ . '/../database/Whatsapp business APi/schema.sql') ?: '';
$combinedStmts = WhatsAppDatabase::splitSqlStatements($combinedSchema);
assertTrue(count($migFiles) === 2 && count($combinedStmts) >= 20, 'Standalone database/Whatsapp business APi/schema.sql and migrations parse cleanly');
$mig001 = file_get_contents(__DIR__ . '/../database/Whatsapp business APi/migrations/001_create_whatsapp_schema.sql') ?: '';
$mig001Stmts = WhatsAppDatabase::splitSqlStatements($mig001);
assertTrue(count($mig001Stmts) === 19, 'Migration 001 has expected 19 statements (2 SET + 16 CREATE + 1 SET)');
$migStatusBefore = WhatsAppDatabase::migrationStatus($pdo);
assertTrue(count($migStatusBefore['pending']) === 2, 'Pending migrations detected accurately before applying');
$pdo->exec("INSERT INTO wa_schema_migrations (migration) VALUES ('001_create_whatsapp_schema.sql'), ('002_seed_default_plans.sql')");
$migStatusAfter = WhatsAppDatabase::migrationStatus($pdo);
assertTrue(count($migStatusAfter['applied']) === 2 && count($migStatusAfter['pending']) === 0, 'Applied migrations tracked accurately');
$refMainDb = new \ReflectionProperty(\App\Core\Database::class, 'injected');
assertTrue($refMainDb->getValue() === false, 'Main ERP Database class stays isolated from WhatsAppDatabase');
$envDiag = WhatsAppDatabase::envConfigStatus();
assertTrue(isset($envDiag['keys']['WA_DB_DATABASE'], $envDiag['keys']['WA_DB_PASSWORD']) && !isset($envDiag['password']), 'envConfigStatus returns safe key presence flags without exposing secrets');
$rowCounts = WhatsAppDatabase::tableRowCounts($pdo);
assertTrue(count($rowCounts) === 16 && $rowCounts['wa_schema_migrations'] === 2, 'tableRowCounts inspects all tables and accurate row counts');

// Test 1: Crypto AES-256-GCM encryption/decryption & masking
$secretToken = 'EAAG_SECRET_TEST_TOKEN_1234567890';
$enc = Crypto::encrypt($secretToken);
assertTrue(str_starts_with($enc, 'v1:') && $enc !== $secretToken, 'Token encrypted at rest with AES-256-GCM');
assertTrue(Crypto::decrypt($enc) === $secretToken, 'Token decrypts cleanly');
assertTrue(Crypto::maskToken($secretToken) === 'EAAG_S••••7890', 'Token mask hides secret core');

// Test 2: Phone normalization
assertTrue(PhoneHelper::normalize('9876543210') === '+919876543210', '10-digit Indian phone normalized to E.164');
assertTrue(PhoneHelper::isValidE164('+919876543210'), 'Normalized phone passes E.164 validation');

// Test 3: Template rendering & Meta components
$body = 'Hi {{customer_name}}, EMI Rs.{{amount}} due on {{due_date}}.';
assertTrue(TemplateRenderer::extractVariables($body) === ['customer_name', 'amount', 'due_date'], 'Template variables extracted in order');
assertTrue(TemplateRenderer::render($body, ['customer_name' => 'Ravi', 'amount' => '5000', 'due_date' => '05 Jan']) === 'Hi Ravi, EMI Rs.5000 due on 05 Jan.', 'Template rendered with associative variables');
$comps = TemplateRenderer::buildMetaComponents($body, ['Ravi', '5000', '05 Jan']);
assertTrue(count($comps[0]['parameters']) === 3 && $comps[0]['parameters'][1]['text'] === '5000', 'Meta components built from positional variables');

// Test 4: Seed two isolated businesses (Gold Loan ERP vs Rice Mill ERP)
$planId = WhatsAppDatabase::insert("INSERT INTO wa_subscription_plans (plan_name, plan_code, price_monthly, price_utility, monthly_message_limit, rate_limit_per_min) VALUES ('Gold Test', 'gold_test', 999.00, 1.25, 3, 60)");
WhatsAppDatabase::insert("INSERT INTO wa_client_subscriptions (client_id, plan_id, status) VALUES (101, {$planId}, 'active')");

$bizA = WhatsAppDatabase::insert("INSERT INTO wa_businesses (client_id, business_name, business_code, erp_type, status) VALUES (101, 'Sri Gold Loan', 'GOLD01', 'Gold Loan ERP', 'active')");
$bizB = WhatsAppDatabase::insert("INSERT INTO wa_businesses (client_id, business_name, business_code, erp_type, status) VALUES (202, 'Balaji Rice Mill', 'RICE01', 'Rice Mill ERP', 'active')");

$accA = WhatsAppDatabase::insert("INSERT INTO wa_accounts (client_id, business_id, waba_id, display_name, api_mode, status) VALUES (101, {$bizA}, 'WABA_A', 'Gold WABA', 'mock', 'active')");
WhatsAppDatabase::insert("INSERT INTO wa_phone_numbers (client_id, business_id, account_id, phone_number_id, display_phone_number, is_default, status) VALUES (101, {$bizA}, {$accA}, 'PID_A', '+919900112233', 1, 'active')");
WhatsAppDatabase::insert("INSERT INTO wa_credentials (client_id, business_id, account_id, access_token_enc, is_active) VALUES (101, {$bizA}, {$accA}, :t, 1)", [':t' => $enc]);

$tplA = WhatsAppDatabase::insert("INSERT INTO wa_templates (client_id, business_id, template_name, meta_template_name, category, language_code, body_text, approval_status, is_active) VALUES (101, {$bizA}, 'emi_due', 'emi_due_v1', 'utility', 'en', :b, 'approved', 1)", [':b' => $body]);

// Test 5: API key generation, SHA-256 auth & disabled key blocking
$k = Crypto::generateApiKey();
$keyId = WhatsAppDatabase::insert("INSERT INTO wa_api_keys (client_id, business_id, key_name, key_prefix, key_hash, monthly_limit, rate_limit_per_min, is_active) VALUES (101, {$bizA}, 'Gold Key', :p, :h, 10, 60, 1)", [':p' => $k['prefix'], ':h' => $k['hash']]);
assertTrue(WhatsAppService::authenticateApiKey($k['plain'])['ok'] === true, 'Valid API key authenticates');
assertTrue(WhatsAppService::authenticateApiKey('sbl_wa_wrong')['ok'] === false, 'Invalid API key rejected');

// Test 6: Send template message in MOCK mode + idempotency duplicate protection
$send1 = WhatsAppService::sendMessage([
    'client_id'       => 101,
    'business_id'     => $bizA,
    'to'              => '9876543210',
    'template_name'   => 'emi_due',
    'language'        => 'en',
    'variables'       => ['customer_name' => 'Ravi', 'amount' => '5500', 'due_date' => '05 Jan'],
    'idempotency_key' => 'emi-1001',
    'source_erp'      => 'Gold Loan ERP',
]);
assertTrue($send1['ok'] === true && str_starts_with((string)$send1['meta_message_id'], 'wamid.MOCK'), 'Mock template message sent successfully');

$sendDup = WhatsAppService::sendMessage([
    'client_id'       => 101,
    'business_id'     => $bizA,
    'to'              => '9876543210',
    'template_name'   => 'emi_due',
    'idempotency_key' => 'emi-1001',
]);
assertTrue($sendDup['ok'] === true && !empty($sendDup['duplicate']) && $sendDup['message_id'] === $send1['message_id'], 'Idempotency prevents duplicate send');

// Test 7: Client data isolation (Client B cannot use Client A's business/template)
$cross = WhatsAppService::sendMessage([
    'client_id'     => 202,
    'business_id'   => $bizA,
    'to'            => '9876543210',
    'template_name' => 'emi_due',
]);
assertTrue($cross['ok'] === false && $cross['status_code'] === 403, 'Cross-client data access blocked (403)');

// Test 8: Webhook HMAC verification + delivery status update + inbound STOP opt-out
$whBody = json_encode([
    'entry' => [[
        'changes' => [[
            'value' => [
                'metadata' => ['phone_number_id' => 'PID_A'],
                'statuses' => [['id' => $send1['meta_message_id'], 'status' => 'delivered']],
                'messages' => [['id' => 'wamid.IN1', 'from' => '919876543210', 'text' => ['body' => 'STOP']]],
            ],
        ]],
    ]],
]);
$validSig = 'sha256=' . hash_hmac('sha256', (string)$whBody, WA_APP_SECRET);
assertTrue(WhatsAppService::handleWebhookPayload((string)$whBody, 'sha256=bad', true)['ok'] === false, 'Invalid webhook HMAC signature rejected');
$whOk = WhatsAppService::handleWebhookPayload((string)$whBody, $validSig, true);
assertTrue($whOk['ok'] === true && $whOk['updated_statuses'] === 1 && $whOk['opt_outs'] === 1, 'Valid webhook updates delivery status & processes STOP opt-out');

// Test 9: Opted-out contact is blocked on next send
$blocked = WhatsAppService::sendMessage([
    'client_id'     => 101,
    'business_id'   => $bizA,
    'to'            => '9876543210',
    'template_name' => 'emi_due',
]);
assertTrue($blocked['ok'] === false && $blocked['status_code'] === 403, 'Opted-out contact blocked automatically');

// Test 10: Queue & retry mechanism (phone ending 0000 simulates failure)
$qFail = WhatsAppService::sendMessage([
    'client_id'     => 101,
    'business_id'   => $bizA,
    'to'            => '9876500000',
    'template_name' => 'emi_due',
    'queue'         => true,
]);
assertTrue($qFail['ok'] === true && $qFail['status'] === 'queued', 'Message enqueued cleanly');
$qStats = WhatsAppService::processQueue(10);
assertTrue($qStats['processed'] === 1 && $qStats['retried'] === 1, 'Failed queued job scheduled for retry');

// Test 11: Monthly quota enforcement (limit = 3; 2 non-blocked messages already exist)
$send3 = WhatsAppService::sendMessage([
    'client_id'     => 101,
    'business_id'   => $bizA,
    'to'            => '9123456789',
    'template_name' => 'emi_due',
]);
$overQuota = WhatsAppService::sendMessage([
    'client_id'     => 101,
    'business_id'   => $bizA,
    'to'            => '9123456780',
    'template_name' => 'emi_due',
]);
assertTrue($send3['ok'] === true && $overQuota['ok'] === false && $overQuota['status_code'] === 429, 'Monthly quota blocks message over subscription limit (429)');

// Test 12: Invoice generation using configurable subscription + per-message pricing
$inv = WhatsAppService::generateInvoice(101, date('Y-m'), 18.0);
// 2 sent/delivered messages * 1.25 = 2.50 usage + 999.00 sub = 1001.50 subtotal -> 18% GST = 180.27 -> 1181.77
assertTrue($inv['messages_count'] === 2 && abs($inv['usage_charge'] - 2.50) < 0.01 && abs($inv['total_amount'] - 1181.77) < 0.01, 'Configurable invoice calculation accurate (sub + usage + 18% GST)');

// Test 13: Scheduled job runner
$past = date('Y-m-d H:i:s', time() - 60);
WhatsAppDatabase::insert("INSERT INTO wa_scheduled_jobs (client_id, business_id, template_id, recipient_phone, schedule_type, run_at, next_run_at, status) VALUES (101, {$bizA}, {$tplA}, '+919111222333', 'daily', :p, :p2, 'active')", [':p' => $past, ':p2' => $past]);
$schedRes = WhatsAppService::processScheduledJobs(10);
assertTrue($schedRes['triggered'] === 1, 'Scheduled job triggered automatically');

echo "\nSUMMARY: Passed={$passed}, Failed={$failed}\n";
exit($failed > 0 ? 1 : 0);
