export const STARTUP_PRODUCT_META = {
  key: 'startup_product',
  label: 'IT Startup Ideas & Products',
  shortLabel: 'Startup Products',
  route: '/startup-products',
  devRoute: '/it-developers/startup-products',
  icon: 'bi-rocket-takeoff-fill',
  color: 'danger',
  defaultTech: 'React.js + Node.js + MySQL / SaaS Product Stack',
  subtitle: 'Own Company Websites, Startup Ideas, App Builds, Digital Marketing Sales & Revenue',
};

export const PRODUCT_TYPES = [
  { key: 'web_saas', label: 'Web SaaS / Cloud App', shortLabel: 'Web SaaS', icon: 'bi-cloud-check-fill', color: 'primary' },
  { key: 'company_website', label: 'Own Company Website / Portal', shortLabel: 'Company Website', icon: 'bi-globe2', color: 'danger' },
  { key: 'mobile_app', label: 'Mobile App (Android / iOS)', shortLabel: 'Mobile App', icon: 'bi-phone-fill', color: 'success' },
  { key: 'ai_agent_product', label: 'AI Agent / Automation Product', shortLabel: 'AI Product', icon: 'bi-robot', color: 'warning' },
  { key: 'desktop_software', label: 'Enterprise / Desktop Software', shortLabel: 'Enterprise SW', icon: 'bi-pc-display', color: 'info' },
  { key: 'api_tool', label: 'API / Developer Tool', shortLabel: 'API Tool', icon: 'bi-braces-asterisk', color: 'dark' },
];

export const PRODUCT_TYPE_MAP = Object.fromEntries(PRODUCT_TYPES.map((t) => [t.key, t]));

export const PRODUCT_STAGES = [
  { key: 'idea', label: '1. Startup Idea', cls: 'bg-secondary-subtle text-secondary' },
  { key: 'validation', label: '2. Validation & Scope', cls: 'bg-info-subtle text-info' },
  { key: 'mvp_building', label: '3. Building App / MVP', cls: 'bg-warning-subtle text-warning' },
  { key: 'ready_to_sell', label: '4. Ready to Sell', cls: 'bg-primary-subtle text-primary' },
  { key: 'live_selling', label: '5. Live Marketing & Sales', cls: 'bg-success-subtle text-success' },
  { key: 'scaling', label: '6. Scaling & Subscriptions', cls: 'bg-success text-white' },
  { key: 'paused', label: 'Paused / Hold', cls: 'bg-danger-subtle text-danger' },
];

export const PRODUCT_STAGE_MAP = Object.fromEntries(PRODUCT_STAGES.map((s) => [s.key, s]));

export const PRICING_MODELS = [
  { key: 'subscription', label: 'Monthly / Annual Subscription (SaaS)' },
  { key: 'one_time', label: 'One-Time Software License' },
  { key: 'freemium', label: 'Freemium + Paid Upgrade' },
  { key: 'enterprise_license', label: 'Enterprise Custom License' },
  { key: 'internal_company', label: 'Own Company / Internal Website & App (Self-Managed)' },
];

export const SALE_PAYMENT_STATUSES = [
  { key: 'paid', label: 'Paid (Syncs to Accountant)' },
  { key: 'partial', label: 'Partial Payment' },
  { key: 'pending', label: 'Pending Invoice' },
];
