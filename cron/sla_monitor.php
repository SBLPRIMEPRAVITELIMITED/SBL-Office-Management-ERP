<?php
declare(strict_types=1);

/**
 * Hostinger Cron Job — replaces Node.js 60s Calling SLA setInterval monitor.
 * Schedule in Hostinger hPanel: * * * * * php /home/USER/public_html/cron/sla_monitor.php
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
    fwrite(STDERR, "[SBL SLA Cron] MySQL not connected.\n");
    exit(1);
}

try {
    $overdue = Database::query(
        "SELECT id, lead_id, due_at FROM calling_tasks WHERE status = 'pending' AND due_at < NOW() LIMIT 50"
    );
    $count = count($overdue);
    foreach ($overdue as $task) {
        Database::execute(
            "UPDATE calling_tasks SET status = 'overdue', escalated_at = NOW() WHERE id = :id AND status = 'pending'",
            [':id' => $task['id']]
        );
    }
    echo "[SBL SLA Cron] Checked overdue calling tasks. Escalated: {$count}\n";
} catch (\Throwable $e) {
    fwrite(STDERR, '[SBL SLA Cron] Error: ' . $e->getMessage() . "\n");
    exit(1);
}
