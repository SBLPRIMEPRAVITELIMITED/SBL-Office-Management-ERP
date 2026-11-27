<?php

namespace App\Console\Commands;

use App\Services\CallingSlaService;
use Illuminate\Console\Command;

class CheckCallingSlaCommand extends Command
{
    protected $signature = 'zippy:check-calling-sla';

    protected $description = 'Mark overdue 10-minute calling tasks and escalate them to the Sales Manager';

    public function handle(CallingSlaService $slaService): int
    {
        $escalated = $slaService->processOverdueTasks();
        $this->info("Processed calling SLA queue. Escalated overdue tasks: {$escalated}");

        return self::SUCCESS;
    }
}
