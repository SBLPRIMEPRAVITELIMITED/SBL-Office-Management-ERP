<?php
declare(strict_types=1);

/**
 * Shared Department / Product Track mapping across:
 * Digital Marketing -> Lead Management -> Sales Management -> Department Portals
 */
function sbl_all_tracks(): array
{
    return [
        'web' => [
            'key'     => 'web',
            'label'   => 'Website Development',
            'short'   => 'Website Dev',
            'icon'    => 'bi-window-fullscreen',
            'color'   => 'primary',
            'service' => 'Website Development',
            'desc'    => 'Business websites, landing pages, redesigns, hosting & maintenance leads.',
        ],
        'app' => [
            'key'     => 'app',
            'label'   => 'App Development',
            'short'   => 'App Dev',
            'icon'    => 'bi-phone-fill',
            'color'   => 'success',
            'service' => 'App Development',
            'desc'    => 'Android, iOS, Flutter & mobile application leads and builds.',
        ],
        'erp' => [
            'key'     => 'erp',
            'label'   => 'Software Development',
            'short'   => 'Software Dev',
            'icon'    => 'bi-cpu-fill',
            'color'   => 'dark',
            'service' => 'Software Development',
            'desc'    => 'Custom software, ERP, CRM, billing & inventory system leads.',
        ],
        'ai_agent' => [
            'key'     => 'ai_agent',
            'label'   => 'AI Agent Automation',
            'short'   => 'AI Agent',
            'icon'    => 'bi-robot',
            'color'   => 'info',
            'service' => 'AI Agent Automation',
            'desc'    => 'AI agents, chatbots, WhatsApp bots & workflow automation leads.',
        ],
        'marketing' => [
            'key'     => 'marketing',
            'label'   => 'Digital Marketing Executive',
            'short'   => 'Digital Marketing',
            'icon'    => 'bi-megaphone-fill',
            'color'   => 'warning',
            'service' => 'Digital Marketing Executive',
            'desc'    => 'Meta Ads, Google Ads, SEO, social media, email & reels campaign leads.',
        ],
    ];
}

function sbl_track_from_service(?string $service): string
{
    $s = strtolower(trim((string)$service));
    if ($s === '') {
        return 'web';
    }
    if (str_contains($s, 'market') || str_contains($s, 'seo') || str_contains($s, 'reel') || str_contains($s, 'social') || str_contains($s, 'campaign') || preg_match('/\bads?\b/', $s) === 1) {
        return 'marketing';
    }
    if (preg_match('/\bai\b/', $s) === 1 || str_contains($s, 'agent') || str_contains($s, 'automation') || str_contains($s, 'chatbot') || preg_match('/\bbots?\b/', $s) === 1) {
        return 'ai_agent';
    }
    if (str_contains($s, 'erp') || str_contains($s, 'software') || str_contains($s, 'custom') || str_contains($s, 'crm') || str_contains($s, 'billing') || str_contains($s, 'inventory') || str_contains($s, 'analytics') || str_contains($s, 'business intelligence') || str_contains($s, 'power bi') || preg_match('/\bbi\b/', $s) === 1) {
        return 'erp';
    }
    if (str_contains($s, 'mobile') || str_contains($s, 'android') || str_contains($s, 'ios') || str_contains($s, 'flutter') || preg_match('/\bapp\b/', $s) === 1) {
        return 'app';
    }
    return 'web';
}

function sbl_resolve_lead_track(array $lead): string
{
    $tracks = sbl_all_tracks();
    $explicit = trim((string)($lead['project_track'] ?? ''));
    if ($explicit !== '' && isset($tracks[$explicit])) {
        return $explicit;
    }
    return sbl_track_from_service((string)($lead['service_type'] ?? ''));
}

function sbl_resolve_project_track(array $project): string
{
    $tracks = sbl_all_tracks();
    $explicit = trim((string)($project['track'] ?? ''));
    if ($explicit !== '' && isset($tracks[$explicit])) {
        return $explicit;
    }
    return 'web';
}

function sbl_track_meta(?string $track): array
{
    $tracks = sbl_all_tracks();
    $key = (string)$track;
    return $tracks[$key] ?? $tracks['web'];
}
