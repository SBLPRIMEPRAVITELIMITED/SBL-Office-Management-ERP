<?php

namespace App\Services\Integrations;

interface TelephonyProviderInterface
{
    public function providerName(): string;

    public function buildClickToCallUri(string $phoneE164): string;

    public function supportsAutomatedDialing(): bool;
}
