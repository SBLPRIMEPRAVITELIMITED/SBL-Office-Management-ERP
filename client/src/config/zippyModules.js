/*
 * Company App Home Modules Registry
 * Add future company management boxes here (e.g. HR, Inventory, Billing, Accounts).
 * Set `enabled: true` to display a module box on the Company App Home Page.
 */
export const COMPANY_MODULES = [
  {
    key: 'it_developers',
    title: 'IT Service Developers',
    description: 'Dedicated developer workspaces for Web Developer, App Developer, and AI Agent Automation projects, client requirements, submissions & maintenance.',
    icon: 'bi-code-square',
    path: '/it-developers',
    badge: 'Active Module — 3 Developer Tracks',
    badgeClass: 'bg-info-subtle text-info',
    roles: ['developer', 'web_developer', 'app_developer', 'ai_agent_developer', 'sales_manager'],
    enabled: false,
  },
  {
    key: 'hr_management',
    title: 'HR & Attendance Management',
    description: 'Employee shifts, attendance, leave approvals, and payroll.',
    icon: 'bi-person-badge',
    path: '/hr',
    badge: 'Coming Soon',
    badgeClass: 'bg-secondary-subtle text-secondary',
    roles: ['ceo'],
    enabled: false,
  },
  {
    key: 'inventory_ops',
    title: 'Inventory & Operations',
    description: 'Stock, dispatch, rice export shipments, and warehouse tracking.',
    icon: 'bi-box-seam',
    path: '/inventory',
    badge: 'Coming Soon',
    badgeClass: 'bg-secondary-subtle text-secondary',
    roles: ['ceo'],
    enabled: false,
  },
  {
    key: 'billing_accounts',
    title: 'Billing & GST Accounting',
    description: 'Company invoices, GST reports, expenses, and vendor payouts.',
    icon: 'bi-receipt',
    path: '/billing',
    badge: 'Coming Soon',
    badgeClass: 'bg-secondary-subtle text-secondary',
    roles: ['ceo', 'finance_employee'],
    enabled: false,
  },
];
