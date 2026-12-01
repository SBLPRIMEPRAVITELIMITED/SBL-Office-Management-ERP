import { DSA_LOAN_META } from './dsaLoans.js';
import { STARTUP_PRODUCT_META } from './startupProducts.js';

export const TRACK_META = {
  web_developer: {
    key: 'web_developer',
    label: 'Web Developer',
    shortLabel: 'Web Dev',
    route: '/it-developers/web',
    icon: 'bi-globe2',
    color: 'primary',
    subtitle: 'Websites, SaaS Portals, Admin Dashboards & E-Commerce',
    defaultTech: 'React.js + Node.js + MySQL 8',
  },
  app_developer: {
    key: 'app_developer',
    label: 'App Developer',
    shortLabel: 'App Dev',
    route: '/it-developers/app',
    icon: 'bi-phone-fill',
    color: 'success',
    subtitle: 'Android, iOS, Flutter / React Native Mobile Apps',
    defaultTech: 'Flutter / React Native + REST API',
  },
  ai_agent_developer: {
    key: 'ai_agent_developer',
    label: 'AI Agent Automation Developer',
    shortLabel: 'AI Agent Dev',
    route: '/it-developers/ai-agent',
    icon: 'bi-robot',
    color: 'warning',
    subtitle: 'Autonomous AI Agents, WhatsApp Bots & Business Automation',
    defaultTech: 'Gemini / LLM Agents + Node.js / Python + Webhooks',
  },
};

export const TRACK_LIST = Object.values(TRACK_META);
export const SERVICE_TRACK_LIST = [...TRACK_LIST, STARTUP_PRODUCT_META];
export const MARKETING_SALES_TRACK_LIST = [...TRACK_LIST, STARTUP_PRODUCT_META, DSA_LOAN_META];
export const ALL_TRACK_META = {
  ...TRACK_META,
  [STARTUP_PRODUCT_META.key]: STARTUP_PRODUCT_META,
  [DSA_LOAN_META.key]: DSA_LOAN_META,
};
export { DSA_LOAN_META, STARTUP_PRODUCT_META };

export const SALES_ROLE_TO_TRACK = {
  web_sales: 'web_developer',
  app_sales: 'app_developer',
  ai_agent_sales: 'ai_agent_developer',
  dsa_loan_officer: 'dsa_loan',
};

/**
 * Returns null if the user can view all Sales tracks (CEO, Sales Manager, Senior Sales Executive),
 * or an array of allowed track keys for track-scoped Sales roles (web_sales, app_sales, ai_agent_sales, dsa_loan_officer).
 */
export function resolveSalesTrackScope(user) {
  if (!user) return [];
  if (user.isCeo) return null;
  const slugs = (user.roles || []).map((r) => r.slug);
  if (['sales_manager', 'sales_executive'].some((roleSlug) => slugs.includes(roleSlug))) {
    return null;
  }
  return [...new Set(slugs.map((slug) => SALES_ROLE_TO_TRACK[slug]).filter(Boolean))];
}

export const DELIVERY_BADGE = {
  confirmed_pending_start: { label: 'Confirmed — Ready to Start', cls: 'bg-info-subtle text-info border border-info-subtle' },
  intake: { label: 'Confirmed — Ready to Start', cls: 'bg-info-subtle text-info border border-info-subtle' },
  in_development: { label: 'In Development', cls: 'bg-primary-subtle text-primary' },
  testing_qa: { label: 'Testing & QA', cls: 'bg-info-subtle text-info' },
  client_review: { label: 'Client Review', cls: 'bg-warning-subtle text-warning' },
  submitted_delivered: { label: 'Submitted & Delivered', cls: 'bg-success-subtle text-success' },
  maintenance_active: { label: 'Active Maintenance', cls: 'bg-success text-white' },
  on_hold: { label: 'On Hold', cls: 'bg-danger-subtle text-danger' },
  completed: { label: 'Completed', cls: 'bg-dark text-white' },
};

export function inferTrackFromLead(modelCode, divisionCode) {
  const model = String(modelCode || '').toUpperCase();
  const div = String(divisionCode || '').toUpperCase();
  if (div === 'SOFTWARE_PRODUCTS' || ['LOAN_CONNECTOR', 'DSA_LOAN_SW', 'RICE_MILL_SW', 'CONSTRUCTION_SW', 'STARTUP_IDEAS'].includes(model)) {
    return 'startup_product';
  }
  if (div === 'DSA_LOAN' || ['LOAN_ENQUIRY', 'LOAN_REQ', 'LOAN_FOLLOWUP'].includes(model)) return 'dsa_loan';
  if (div === 'RICE_EXPORTER') return 'none';
  if (model.includes('APP')) return 'app_developer';
  if (model.includes('AI')) return 'ai_agent_developer';
  if (model.includes('WEB') || div === 'IT_SERVICES' || div === 'INNOVATION_HUB') {
    return 'web_developer';
  }
  return 'web_developer';
}
