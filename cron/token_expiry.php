<?php
declare(strict_types=1);

/**
 * Hostinger Cron Job — replaces Node.js 24h API Token Expiry check.
 * Schedule in Hostinger hPanel: 0 9 * * * php /home/USER/public_html/cron/token_expiry.php
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit('CLI only.');
}

require_once __DIR__ . '/../config/config.php';
require_once __DIR__ . '/../app/Core/Database.php';

use App\Core\Database;

$pdo = Database::connection();
if (!$pdo) {
    fwrite(STDERR, "[SBL Token Cron] MySQL not connected.\n");
    exit(1);
}

try {
    $expiring = Database::query(
        "SELECT id, provider, display_name, token_expires_at
         FROM api_integrations
         WHERE is_active = 1 AND token_expires_at IS NOT NULL AND token_expires_at <= DATE_ADD(NOW(), INTERVAL 7 DAY)"
    );
    echo '[SBL Token Cron] Expiring integrations found: ' . count($expiring) . "\n";
    foreach ($expiring as $item) {
        echo sprintf(" - %s (%s) expires on %s\n", $item['display_name'], $item['provider'], $item['token_expires_at']);
    }
} catch (\Throwable $e) {
    fwrite(STDERR, '[SBL Token Cron] Error: ' . $e->getMessage() . "\n");
    exit(1);
}
