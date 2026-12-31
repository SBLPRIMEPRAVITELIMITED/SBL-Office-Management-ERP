<?php
declare(strict_types=1);

/**
 * CLI Migration & Setup Runner for the Separate WhatsApp Business API Database.
 *
 * Usage:
 *   php "database/Whatsapp business APi/migrate.php" [--create-db] [--seed] [--status] [--help]
 *
 * Credentials are read strictly from .env / environment variables:
 *   WA_DB_HOST, WA_DB_PORT, WA_DB_DATABASE, WA_DB_USERNAME, WA_DB_PASSWORD
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit('CLI only.');
}

$args = array_slice($argv, 1);
if (in_array('--help', $args, true) || in_array('-h', $args, true)) {
    echo "WhatsApp Business API — Separate Database Setup & Migrator\n";
    echo "Usage: php \"database/Whatsapp business APi/migrate.php\" [--create-db] [--seed] [--status]\n\n";
    echo "Options:\n";
    echo "  --create-db   Create the target MySQL database if it does not exist (requires CREATE privilege)\n";
    echo "  --seed        Run database/Whatsapp business APi/seed.sql (idempotent INSERT IGNORE)\n";
    echo "  --status      Show connection health, applied migrations, and pending files without modifying DB\n";
    echo "  --help        Show this help message\n";
    exit(0);
}

$createDb   = in_array('--create-db', $args, true);
$runSeed    = in_array('--seed', $args, true);
$statusOnly = in_array('--status', $args, true);

require_once __DIR__ . '/../../config/config.php';
require_once __DIR__ . '/../../app/Services/WhatsApp/WhatsAppDatabase.php';

use App\Services\WhatsApp\WhatsAppDatabase;

echo "=== SBL WhatsApp Business API — Separate Database ===\n";
echo sprintf("Target: %s:%s / %s (user: %s)\n", WA_DB_HOST, WA_DB_PORT, WA_DB_NAME, WA_DB_USER);

if ($createDb && !$statusOnly) {
    $res = WhatsAppDatabase::createDatabaseIfMissing();
    if (!$res['ok']) {
        fwrite(STDERR, "[ERROR] Database creation failed: {$res['error']}\n");
        exit(1);
    }
    echo "[OK] Database ready: {$res['database']}\n";
}

$pdo = WhatsAppDatabase::connectRaw();
if (!$pdo) {
    fwrite(STDERR, "[ERROR] Could not connect to separate WhatsApp database.\n");
    fwrite(STDERR, "Reason: " . WhatsAppDatabase::lastError() . "\n");
    fwrite(STDERR, "Set WA_DB_HOST, WA_DB_PORT, WA_DB_DATABASE, WA_DB_USERNAME, WA_DB_PASSWORD in .env\n");
    exit(1);
}

if ($statusOnly) {
    $status = WhatsAppDatabase::migrationStatus($pdo);
    echo "[OK] Connected to separate WhatsApp database.\n";
    echo "Tables count: " . count($status['tables']) . "\n";
    foreach ($status['tables'] as $t) {
        echo "  - {$t}\n";
    }
    echo "Applied migrations (" . count($status['applied']) . "): " . (empty($status['applied']) ? 'none' : implode(', ', $status['applied'])) . "\n";
    echo "Pending migrations (" . count($status['pending']) . "): " . (empty($status['pending']) ? 'none' : implode(', ', $status['pending'])) . "\n";
    exit(0);
}

try {
    $result = WhatsAppDatabase::runMigrations($pdo, __DIR__ . '/migrations');
    echo sprintf(
        "[OK] Migrations complete — applied: %d, skipped: %d\n",
        count($result['applied']),
        count($result['skipped'])
    );
    foreach ($result['applied'] as $m) {
        echo "  + {$m}\n";
    }
    foreach ($result['skipped'] as $m) {
        echo "  = {$m} (already applied)\n";
    }

    if ($runSeed) {
        $seedFile = __DIR__ . '/seed.sql';
        $seedCount = WhatsAppDatabase::runSqlFile($pdo, $seedFile);
        echo "[OK] Seed executed ({$seedCount} statement(s) from seed.sql).\n";
    }

    $status = WhatsAppDatabase::migrationStatus($pdo);
    echo "Total tables in '" . WA_DB_NAME . "': " . count($status['tables']) . "\n";
    echo "Pending migrations: " . count($status['pending']) . "\n";
    exit(0);
} catch (Throwable $e) {
    fwrite(STDERR, "[ERROR] Migration failed: {$e->getMessage()}\n");
    exit(1);
}
