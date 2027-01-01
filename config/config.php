<?php
/**
 * SBL Office Management Software ERP — PHP Configuration
 * Works out of the box on XAMPP, WAMP, cPanel, and Hostinger shared hosting.
 */

if (session_status() === PHP_SESSION_NONE) {
    session_set_cookie_params([
        'lifetime' => 0,
        'path'     => '/',
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

// Load .env from php/ or project root if present
function sbl_load_env(string $file): void {
    if (!is_file($file) || !is_readable($file)) {
        return;
    }
    $lines = file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    if ($lines === false) {
        return;
    }
    foreach ($lines as $idx => $line) {
        if ($idx === 0) {
            $line = preg_replace('/^\xEF\xBB\xBF/', '', $line) ?? $line;
        }
        $line = trim($line);
        if ($line === '' || str_starts_with($line, '#')) {
            continue;
        }
        $pos = strpos($line, '=');
        if ($pos === false) {
            continue;
        }
        $key = trim(substr($line, 0, $pos));
        $val = trim(substr($line, $pos + 1));
        $val = trim($val, "\"'");
        if ($key !== '' && getenv($key) === false && !isset($_ENV[$key])) {
            @putenv("{$key}={$val}");
            $_ENV[$key] = $val;
        }
    }
}

sbl_load_env(__DIR__ . '/../.env');
sbl_load_env(__DIR__ . '/../../.env');

function sbl_env(string $key, string $default = ''): string {
    $val = getenv($key);
    if ($val !== false && $val !== '') {
        return $val;
    }
    if (isset($_ENV[$key]) && $_ENV[$key] !== '') {
        return (string)$_ENV[$key];
    }
    if (isset($_SERVER[$key]) && $_SERVER[$key] !== '') {
        return (string)$_SERVER[$key];
    }
    return $default;
}

define('APP_NAME', 'SBL Office Management ERP');
define('APP_TAGLINE', 'CEO Founder Portal · Total Office Operations');

define('DB_HOST', sbl_env('DB_HOST', '127.0.0.1'));
define('DB_PORT', sbl_env('DB_PORT', '3306'));
define('DB_NAME', sbl_env('DB_DATABASE', sbl_env('DB_NAME', 'sbl_office_erp')));
define('DB_USER', sbl_env('DB_USERNAME', sbl_env('DB_USER', 'root')));
define('DB_PASS', sbl_env('DB_PASSWORD', sbl_env('DB_PASS', '')));

// Fallback company credentials when DB is not yet imported (change immediately in production)
define('DEFAULT_CEO_USER', sbl_env('CEO_USERNAME', 'zippyenterprises26@gmail.com'));
define('DEFAULT_CEO_EMAIL', sbl_env('CEO_EMAIL', 'zippyenterprises26@gmail.com'));
define('DEFAULT_CEO_PASS', sbl_env('CEO_PASSWORD', 'M.zippy@909'));

// Dedicated CEO & Founder Dashboard portal lock credentials
define('CEO_DASHBOARD_USER', sbl_env('CEO_DASHBOARD_USER', 'M.sblprime@909'));
define('CEO_DASHBOARD_PASS', sbl_env('CEO_DASHBOARD_PASS', 'M.zippy@909'));

// WhatsApp Business API Portal — Separate Dedicated Database Configuration
// Intentionally isolated from main ERP DB_* credentials.
define('WA_DB_DRIVER', strtolower(sbl_env('WA_DB_CONNECTION', sbl_env('WA_DB_DRIVER', 'mysql'))));
define('WA_DB_HOST', sbl_env('WA_DB_HOST', '127.0.0.1'));
define('WA_DB_PORT', sbl_env('WA_DB_PORT', '3306'));
define('WA_DB_NAME', sbl_env('WA_DB_DATABASE', sbl_env('WA_DB_NAME', 'sbl_whatsapp_api')));
define('WA_DB_USER', sbl_env('WA_DB_USERNAME', sbl_env('WA_DB_USER', 'root')));
define('WA_DB_PASS', sbl_env('WA_DB_PASSWORD', sbl_env('WA_DB_PASS', '')));

// WhatsApp Business API Management Module (Mock mode safe by default)
define('WA_DEFAULT_MODE', strtolower(sbl_env('WA_MODE', 'mock')) === 'live' ? 'live' : 'mock');
define('WA_GRAPH_VERSION', sbl_env('WA_GRAPH_VERSION', 'v21.0'));
define('WA_ENCRYPTION_KEY', sbl_env('WA_ENCRYPTION_KEY', sbl_env('APP_ENCRYPTION_KEY', '')));
define('WA_WEBHOOK_VERIFY_TOKEN', sbl_env('WA_WEBHOOK_VERIFY_TOKEN', sbl_env('WHATSAPP_VERIFY_TOKEN', '')));
define('WA_APP_SECRET', sbl_env('WA_APP_SECRET', sbl_env('WHATSAPP_APP_SECRET', '')));
define('WA_DEFAULT_RATE_LIMIT', (int)sbl_env('WA_DEFAULT_RATE_LIMIT', '60'));
define('WA_TAX_RATE', (float)sbl_env('WA_TAX_RATE', '18'));

// Website Instant Form -> Lead Management Auto-Sync
define('WEBSITE_LEAD_SOURCE_URL', sbl_env('WEBSITE_LEAD_SOURCE_URL', 'https://happy-paleturquoise-penguin-45.hostingersite.com/'));
define('SBL_WEBSITE_WEBHOOK_KEY', sbl_env('SBL_WEBSITE_WEBHOOK_KEY', sbl_env('WEBSITE_LEAD_API_KEY', sbl_env('ZIPPY_PUBLIC_API_KEY', ''))));
define('WEBSITE_LEAD_API_KEY', SBL_WEBSITE_WEBHOOK_KEY);

date_default_timezone_set('Asia/Kolkata');
