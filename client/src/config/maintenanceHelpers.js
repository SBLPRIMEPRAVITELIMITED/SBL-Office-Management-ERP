export const EXISTING_CATEGORY_CARDS = [
  {
    key: 'web_developer',
    label: 'Total Websites',
    shortLabel: 'Website',
    icon: 'bi-globe2',
    color: 'primary',
    description: 'Completed client websites, web apps & portals',
  },
  {
    key: 'app_developer',
    label: 'Mobile Apps',
    shortLabel: 'Mobile App',
    icon: 'bi-phone',
    color: 'success',
    description: 'Delivered Android, iOS & cross-platform apps',
  },
  {
    key: 'ai_agent_developer',
    label: 'AI Agent Automation',
    shortLabel: 'AI Agent',
    icon: 'bi-robot',
    color: 'info',
    description: 'Deployed AI agents, bots & workflow automations',
  },
  {
    key: 'startup_product',
    label: 'Startup Products',
    shortLabel: 'Startup Product',
    icon: 'bi-rocket-takeoff-fill',
    color: 'danger',
    description: 'Productized SaaS apps, internal software builds & client deployments',
  },
];

export const MAINTENANCE_PLANS = [
  { value: 'none', label: 'No AMC Plan' },
  { value: 'monthly', label: 'Monthly AMC' },
  { value: 'quarterly', label: 'Quarterly AMC' },
  { value: 'annual', label: 'Annual AMC' },
  { value: 'on_demand', label: 'On-Demand Support' },
];

export const MAINTENANCE_PLAN_MONTHS = {
  monthly: 1,
  quarterly: 3,
  annual: 12,
};

export const MAINTENANCE_STATUSES = [
  { value: 'active', label: 'Active' },
  { value: 'paused', label: 'Paused' },
  { value: 'expired', label: 'Expired' },
  { value: 'inactive', label: 'Inactive' },
];

export const TICKET_TYPES = [
  { value: 'general_maintenance', label: 'General Maintenance' },
  { value: 'bug_fix', label: 'Bug Fix / Patch' },
  { value: 'feature_upgrade', label: 'Feature Upgrade' },
  { value: 'server_renewal', label: 'Server / Hosting Renewal' },
  { value: 'ssl_domain', label: 'Domain / SSL Renewal' },
  { value: 'app_store_update', label: 'Play / App Store Update' },
  { value: 'prompt_tuning', label: 'AI Agent / Prompt Tuning' },
];

export const ENV_TYPES = [
  { value: 'domain_dns', label: 'Domain / DNS' },
  { value: 'hosting_server', label: 'Hosting / Server' },
  { value: 'database', label: 'Database' },
  { value: 'play_store', label: 'Google Play Store' },
  { value: 'app_store', label: 'Apple App Store' },
  { value: 'whatsapp_waba', label: 'WhatsApp WABA / Meta' },
  { value: 'llm_webhook', label: 'LLM / Webhook / Automation' },
  { value: 'admin_panel', label: 'Admin Panel / CMS' },
  { value: 'other', label: 'Other Asset' },
];

export function formatDateShort(value) {
  if (!value) return '-';
  const s = String(value).trim();
  const match = s.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : s.slice(0, 10);
}

export function addMonthsToIsoDate(baseDateStr, months) {
  const clean = formatDateShort(baseDateStr);
  const start = clean && clean !== '-' ? new Date(`${clean}T00:00:00Z`) : new Date();
  const d = Number.isNaN(start.getTime()) ? new Date() : start;
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
}

export function getMaintenanceExpiryBadge(project) {
  if (!project) return { cls: 'bg-secondary-subtle text-secondary', label: 'Inactive', detail: '' };
  const state = project.maintenance_expiry_state;
  const days = project.maintenance_days_remaining;

  if (state === 'expired') {
    const detail = days !== null && days < 0 ? `Expired ${Math.abs(days)}d ago` : 'Renewal overdue';
    return { cls: 'bg-danger text-white', label: 'EXPIRED', detail };
  }
  if (state === 'expiring_soon') {
    const detail = days === 0 ? 'Expires today' : `Valid ${days}d left`;
    return { cls: 'bg-warning text-dark', label: 'EXPIRING SOON', detail };
  }
  if (state === 'active') {
    const detail = days !== null ? `Valid ${days}d left` : 'Ongoing AMC';
    return { cls: 'bg-success text-white', label: 'ACTIVE AMC', detail };
  }
  if (state === 'paused') {
    return { cls: 'bg-secondary text-white', label: 'PAUSED', detail: 'On hold' };
  }
  if (state === 'no_plan') {
    return { cls: 'bg-light text-secondary border', label: 'NO PLAN', detail: 'Support not enrolled' };
  }
  return { cls: 'bg-secondary-subtle text-secondary', label: 'INACTIVE', detail: 'Not active' };
}
