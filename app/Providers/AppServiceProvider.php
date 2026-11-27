<?php

namespace App\Providers;

use App\Services\Integrations\ClickToCallProvider;
use App\Services\Integrations\TelephonyProviderInterface;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->bind(TelephonyProviderInterface::class, ClickToCallProvider::class);
    }

    public function boot(): void
    {
        //
    }
}
