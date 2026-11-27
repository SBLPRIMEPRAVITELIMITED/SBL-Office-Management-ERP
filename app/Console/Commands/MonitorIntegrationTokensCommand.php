<?php

namespace App\Console\Commands;

use App\Models\ApiIntegration;
use App\Models\User;
use App\Notifications\ZippyAlertNotification;
use Illuminate\Console\Command;

class MonitorIntegrationTokensCommand extends Command
{
    protected $signature = 'zippy:monitor-tokens';

    protected $description = 'Alert CEO and Marketing Manager when Meta or Google API tokens are expiring within 7 days';

    public function handle(): int
    {
        $expiring = ApiIntegration::where('is_active', true)
            ->whereNotNull('token_expires_at')
            ->where('token_expires_at', '<=', now()->addDays(7))
            ->get();

        if ($expiring->isEmpty()) {
            $this->info('All active integration tokens are healthy.');

            return self::SUCCESS;
        }

        $recipients = User::where('is_active', true)
            ->whereHas('roles', fn ($q) => $q->whereIn('slug', ['ceo', 'digital_marketing_manager']))
            ->get();

        foreach ($expiring as $integration) {
            foreach ($recipients as $user) {
                $user->notify(new ZippyAlertNotification(
                    'token_expiry',
                    "API Token Expiring: {$integration->display_name}",
                    "Provider {$integration->provider} token expires on {$integration->token_expires_at->toDayDateTimeString()}.",
                    route('integrations.index'),
                    ['api_integration_id' => $integration->id]
                ));
            }
        }

        $this->info("Sent expiry alerts for {$expiring->count()} integrations.");

        return self::SUCCESS;
    }
}
