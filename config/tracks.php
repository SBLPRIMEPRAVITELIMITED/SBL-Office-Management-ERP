<?php
declare(strict_types=1);

/**
 * Shared Product / Project Track mapping across:
 * Digital Marketing -> Leads Management -> Sales Management -> Developer Portals
 */
function sbl_all_tracks(): array
{
    return [
        'web' => [
            'key'   => 'web',
            'label' => 'Web Developer',
            'short' => 'Web',
            'icon'  => 'bi-window-fullscreen',
            'color' => 'primary',
            'service' => 'Website Development',
        ],
        'app' => [
            'key'   => 'app',
            'label' => 'App Developer',
            'short' => 'Mobile App',
            'icon'  => 'bi-phone-fill',
            'color' => 'success',
            'service' => 'Mobile App Development',
        ],
        'ai_agent' => [
            'key'   => 'ai_agent',
            'label' => 'AI Agent Developer',
            'short' => 'AI Agent',
            'icon'  => 'bi-robot',
            'color' => 'info',
            'service' => 'AI Agent Automation',
        ],
        'erp' => [
            'key'   => 'erp',
            'label' => 'ERP / Software Dev',
            'short' => 'ERP Software',
            'icon'  => 'bi-cpu-fill',
            'color' => 'dark',
            'service' => 'ERP / Custom Software',
        ],
        'marketing' => [
            'key'   => 'marketing',
            'label' => 'Digital Marketing',
            'short' => 'Marketing',
            'icon'  => 'bi-megaphone-fill',
            'color' => 'warning',
            'service' => 'Digital Marketing / Ads',
        ],
    ];
}

function sbl_track_from_service(?string $service): string
{
    $s = strtolower(trim((string)$service));
    if (str_contains($s, 'app') || str_contains($s, 'mobile') || str_contains($s, 'android') || str_contains($s, 'ios')) {
        return 'app';
    }
    if (str_contains($s, 'ai') || str_contains($s, 'agent') || str_contains($s, 'automation') || str_contains($s, 'bot')) {
        return 'ai_agent';
    }
    if (str_contains($s, 'erp') || str_contains($s, 'software') || str_contains($s, 'custom') || str_contains($s, 'crm')) {
        return 'erp';
    }
    if (str_contains($s, 'market') || str_contains($s, 'ads') || str_contains($s, 'seo') || str_contains($s, 'reel')) {
        return 'marketing';
    }
    return 'web';
}

function sbl_track_meta(?string $track): array
{
    $tracks = sbl_all_tracks();
    $key = (string)$track;
    return $tracks[$key] ?? $tracks['web'];
}
