<?php
declare(strict_types=1);

/**
 * Hostinger Cron Job — WhatsApp Queue Worker & Automatic Scheduler.
 * Schedule in Hostinger hPanel: * * * * * php /home/USER/public_html/cron/whatsapp_worker.php
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit('CLI only.');
}

require_once __DIR__ . '/../config/config.php';

require_once __DIR__ . '/../app/Services/WhatsApp/bootstrap.php';

use App\Services\WhatsApp\WhatsAppDatabase;
use App\Services\WhatsApp\WhatsAppService;

if (!WhatsAppDatabase::connection()) {
    fwrite(STDERR, '[SBL WA Worker] Separate WhatsApp MySQL database not connected: ' . WhatsAppDatabase::lastError() . "\n");
    exit(1);
}

$sched = WhatsAppService::processScheduledJobs(25);
$queue = WhatsAppService::processQueue(50);

echo sprintf(
    "[SBL WA Worker] Scheduled triggered=%d completed=%d | Queue processed=%d ok=%d retried=%d failed=%d\n",
    $sched['triggered'],
    $sched['completed'],
    $queue['processed'],
    $queue['succeeded'],
    $queue['retried'],
    $queue['failed']
);
