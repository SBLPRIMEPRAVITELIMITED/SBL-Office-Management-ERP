<?php

return [
    /*
    |--------------------------------------------------------------------------
    | Zippy Enterprises Company App Modules
    |--------------------------------------------------------------------------
    | Add new company management boxes here as new modules are built
    | (e.g., HR, Inventory, Billing, Project Delivery, Asset Management).
    */
    'modules' => [
        [
            'key' => 'leads_sales',
            'title' => 'Leads & Sales Management',
            'description' => 'Complete 7-step AI automation: Meta/Google Ads -> Enquiry Capture -> WhatsApp AI Bot -> 10-Minute Sales Calling -> Sales Executive -> Developer Dashboard -> Project Handover.',
            'icon' => 'bi-diagram-3-fill',
            'route' => 'leads.automation',
            'badge' => 'Active Automation Suite',
            'badge_class' => 'bg-success-subtle text-success',
            'featured' => true,
            'roles' => ['*'],
        ],
        [
            'key' => 'divisions',
            'title' => 'Business Divisions & Products',
            'description' => 'Configure IT Services, Innovation Hub, DSA Loan, Rice Exporter & Software Products.',
            'icon' => 'bi-building-gear',
            'route' => 'ceo.divisions',
            'badge' => 'CEO Configurable',
            'badge_class' => 'bg-primary-subtle text-primary',
            'featured' => false,
            'roles' => ['ceo'],
        ],
        [
            'key' => 'integrations',
            'title' => 'Meta & Google APIs',
            'description' => 'Manage WhatsApp Cloud API, Facebook/Instagram Lead Ads & Google Ads OAuth.',
            'icon' => 'bi-plug-fill',
            'route' => 'integrations.index',
            'badge' => 'Official APIs',
            'badge_class' => 'bg-success-subtle text-success',
            'featured' => false,
            'roles' => ['ceo', 'digital_marketing_manager'],
        ],
        [
            'key' => 'finance',
            'title' => 'Finance & Advances',
            'description' => 'Track project confirmation values, advance payments & marketing ad spend.',
            'icon' => 'bi-currency-rupee',
            'route' => 'finance.dashboard',
            'badge' => 'Ledger',
            'badge_class' => 'bg-warning-subtle text-warning',
            'featured' => false,
            'roles' => ['ceo', 'finance_employee'],
        ],
        [
            'key' => 'projects',
            'title' => 'Project Delivery & Handover',
            'description' => 'Track won projects, technical handovers, milestones & delivery status.',
            'icon' => 'bi-kanban-fill',
            'route' => 'sales.projects',
            'badge' => 'Operations',
            'badge_class' => 'bg-info-subtle text-info',
            'featured' => false,
            'roles' => ['ceo', 'sales_manager', 'sales_executive'],
        ],
    ],
];
