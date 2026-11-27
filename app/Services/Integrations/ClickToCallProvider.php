<?php

namespace App\Services\Integrations;

class ClickToCallProvider implements TelephonyProviderInterface
{
    public function providerName(): string
    {
        return 'click_to_call_manual';
    }

    public function buildClickToCallUri(string $phoneE164): string
    {
        return 'tel:'.preg_replace('/[^+\d]/', '', $phoneE164);
    }

    public function supportsAutomatedDialing(): bool
    {
        return false;
    }
}
