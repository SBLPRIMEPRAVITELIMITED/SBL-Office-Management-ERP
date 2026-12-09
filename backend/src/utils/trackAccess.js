export const STARTUP_PRODUCT_TRACK = 'startup_product';
export const DSA_MARKETING_TARGET = 'dsa_loan';
export const VALID_TRACKS = ['web_developer', 'app_developer', 'ai_agent_developer', STARTUP_PRODUCT_TRACK];
export const VALID_SERVICE_TRACKS = [...VALID_TRACKS];
export const MARKETING_VALID_TARGETS = [...VALID_TRACKS, DSA_MARKETING_TARGET];

export const TRACK_PREFIX = {
  web_developer: 'WEB',
  app_developer: 'APP',
  ai_agent_developer: 'AI',
  startup_product: 'PRD',
};

export const VALID_DELIVERY_STATUSES = [
  'confirmed_pending_start',
  'intake',
  'in_development',
  'testing_qa',
  'client_review',
  'submitted_delivered',
  'maintenance_active',
  'on_hold',
  'completed',
];

export const COMPLETED_DELIVERY_STATUSES = [
  'submitted_delivered',
  'maintenance_active',
  'completed',
];

export const VALID_MAINTENANCE_PLANS = ['none', 'monthly', 'quarterly', 'annual', 'on_demand'];
export const MAINTENANCE_PLAN_MONTHS = {
  monthly: 1,
  quarterly: 3,
  annual: 12,
};
export const VALID_MAINTENANCE_STATUSES = ['inactive', 'active', 'paused', 'expired'];
export const VALID_TICKET_STATUSES = ['open', 'in_progress', 'resolved', 'closed'];
export const VALID_MILESTONE_STATUSES = ['pending', 'in_progress', 'done'];
export const VALID_ENV_TYPES = [
  'domain_dns',
  'hosting_server',
  'database',
  'play_store',
  'app_store',
  'whatsapp_waba',
  'llm_webhook',
  'admin_panel',
  'other',
];

export function nowSql() {
  return new Date().toISOString().slice(0, 19).replace('T', ' ');
}

export function normalizeDateStr(val) {
  if (!val) return null;
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val.toISOString().slice(0, 10);
  }
  const s = String(val).trim();
  const match = s.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : null;
}

export function addMonthsIso(baseDateStr, months) {
  const clean = normalizeDateStr(baseDateStr);
  const start = clean ? new Date(`${clean}T00:00:00Z`) : new Date();
  const d = Number.isNaN(start.getTime()) ? new Date() : start;
  d.setUTCMonth(d.getUTCMonth() + Number(months || 0));
  return d.toISOString().slice(0, 10);
}

export function parseNullableNumber(val) {
  if (val === undefined || val === null || val === '') return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
}

export const PRICING_ALLOWED_ROLES = [
  'manager',
  'sales_manager',
  'sales_executive',
  'web_sales',
  'app_sales',
  'ai_agent_sales',
  'finance_employee',
  'maintenance_manager',
];

export const SALES_TRACK_ROLES = ['web_sales', 'app_sales', 'ai_agent_sales'];

export const SALES_ROLE_TO_TRACK = {
  web_sales: 'web_developer',
  app_sales: 'app_developer',
  ai_agent_sales: 'ai_agent_developer',
};

export const TRACK_TO_SALES_ROLE = {
  web_developer: 'web_sales',
  app_developer: 'app_sales',
  ai_agent_developer: 'ai_agent_sales',
};

export function canUserViewPricing(user) {
  if (!user) return false;
  if (user.isCeo) return true;
  const slugs = (user.roles || []).map((r) => r.slug);
  return slugs.some((s) => PRICING_ALLOWED_ROLES.includes(s));
}

export function stripPricingFields(project) {
  if (!project) return project;
  return {
    ...project,
    confirmed_amount: null,
    resolved_confirmed_amount: null,
    paid_amount: null,
    total_paid_amount: null,
    deal_amount: null,
    balance_amount: null,
    maintenance_amount: null,
    sales_payment_status: null,
    advance_payment_status: null,
  };
}

export function sanitizeProjectForViewer(project, allowPricing) {
  return allowPricing ? project : stripPricingFields(project);
}

/**
 * Infers the service project role (web_developer, app_developer, ai_agent_developer, or startup_product)
 * from explicit selection, linked campaign role, startup product link, business division/model code, or keywords.
 */
export function inferLeadServiceTrack({
  explicitTrack = null,
  campaignTrack = null,
  startupProductId = null,
  divisionCode = null,
  modelCode = null,
  requirementsSummary = null,
  allowDsaTarget = false,
} = {}) {
  const allowedTargets = allowDsaTarget ? MARKETING_VALID_TARGETS : VALID_SERVICE_TRACKS;
  if (explicitTrack && allowedTargets.includes(explicitTrack)) return explicitTrack;
  if (campaignTrack && allowedTargets.includes(campaignTrack)) return campaignTrack;
  if (startupProductId) return STARTUP_PRODUCT_TRACK;

  const div = String(divisionCode || '').toUpperCase();
  const model = String(modelCode || '').toUpperCase();
  if (div === 'SOFTWARE_PRODUCTS' || ['LOAN_CONNECTOR', 'DSA_LOAN_SW', 'RICE_MILL_SW', 'CONSTRUCTION_SW', 'STARTUP_IDEAS'].includes(model)) {
    return STARTUP_PRODUCT_TRACK;
  }
  if (allowDsaTarget && (div === 'DSA_LOAN' || ['LOAN_ENQUIRY', 'LOAN_REQ', 'LOAN_FOLLOWUP'].includes(model))) {
    return DSA_MARKETING_TARGET;
  }
  if (model === 'WEB_DEV') return 'web_developer';
  if (model === 'APP_DEV') return 'app_developer';
  if (model === 'AI_AGENT') return 'ai_agent_developer';

  const text = String(requirementsSummary || '').toLowerCase();
  if (allowDsaTarget && /(home loan|personal loan|business loan|loan against property|mortgage loan|dsa loan|vehicle loan|car loan|education loan|balance transfer|cibil|mudra loan|gold loan|msme loan)/.test(text) && !/(software|connector|app|website|saas|crm|portal|development)/.test(text)) {
    return DSA_MARKETING_TARGET;
  }
  if (/(ai agent|automation|chatbot|whatsapp bot|llm|workflow|voice bot|bot )/.test(text)) {
    return 'ai_agent_developer';
  }
  if (/(mobile app|android|ios|flutter|react native|play store|app store|\bapp\b)/.test(text)) {
    return 'app_developer';
  }
  if (/(website|web app|web platform|ecommerce|e-commerce|web portal|landing page|\bweb\b)/.test(text)) {
    return 'web_developer';
  }
  if (/(startup product|saas product|software license|product demo|sbl product|zippy product)/.test(text)) {
    return STARTUP_PRODUCT_TRACK;
  }
  return null;
}

/**
 * Returns null when the user may access all 3 tracks (CEO or an unrestricted role),
 * otherwise returns the subset of VALID_TRACKS granted to the user.
 */
export function getAllowedTracksForUser(user, unrestrictedRoles = ['developer']) {
  if (!user) return [];
  if (user.isCeo) return null;
  const slugs = (user.roles || []).map((r) => r.slug);
  if (unrestrictedRoles.some((roleSlug) => slugs.includes(roleSlug))) return null;
  return VALID_TRACKS.filter((t) => slugs.includes(t));
}

export function canAccessTrack(user, serviceTrack, unrestrictedRoles = ['developer']) {
  const allowed = getAllowedTracksForUser(user, unrestrictedRoles);
  if (allowed === null) return true;
  return allowed.includes(serviceTrack);
}

/**
 * Returns null when the user may access all Sales project tracks (CEO, Sales Manager, or Senior Sales Executive),
 * otherwise returns the subset of VALID_TRACKS mapped from web_sales / app_sales / ai_agent_sales.
 */
export function getAllowedSalesTracksForUser(user) {
  if (!user) return [];
  if (user.isCeo) return null;
  const slugs = (user.roles || []).map((r) => r.slug);
  if (['sales_manager', 'sales_executive'].some((roleSlug) => slugs.includes(roleSlug))) return null;
  return [...new Set(slugs.map((slug) => SALES_ROLE_TO_TRACK[slug]).filter(Boolean))];
}

export function canAccessSalesTrack(user, serviceTrack) {
  const allowed = getAllowedSalesTracksForUser(user);
  if (allowed === null) return true;
  return allowed.includes(serviceTrack);
}

export function denyTrackError(res, message = 'You are not authorized to access another developer track.') {
  return res.status(403).json({ error: message });
}

export async function canAccessItProjectId(db, user, itProjectId, unrestrictedRoles = ['developer']) {
  if (getAllowedTracksForUser(user, unrestrictedRoles) === null) return true;
  const parent = await db.queryOne('SELECT service_track, project_scope FROM it_projects WHERE id = ?', [itProjectId]);
  if (!parent) return false;
  if (parent.project_scope === 'zippy_internal') return true;
  return canAccessTrack(user, parent.service_track, unrestrictedRoles);
}

export async function generateItProjectCode(db, track) {
  const prefix = TRACK_PREFIX[track] || 'DEV';
  const row = await db.queryOne('SELECT COUNT(*) AS cnt FROM it_projects WHERE service_track = ?', [track]);
  const seq = Number(row?.cnt || 0) + 1;
  const suffix = Math.random().toString(36).slice(2, 5).toUpperCase();
  return `ZIP-${prefix}-${String(seq).padStart(3, '0')}-${suffix}`;
}

export async function listItDevelopers(db) {
  return db.query(
    `SELECT DISTINCT u.id, u.name, u.email, r.slug AS role_slug, r.name AS role_name
     FROM users u
     JOIN role_user ru ON ru.user_id = u.id
     JOIN roles r ON r.id = ru.role_id
     WHERE u.is_active = 1 AND r.slug IN ('developer', 'web_developer', 'app_developer', 'ai_agent_developer')
     ORDER BY u.name ASC`
  );
}

export function enrichMaintenanceComputedFields(project) {
  if (!project) return project;
  const startDate = normalizeDateStr(project.maintenance_start_date);
  const renewalDate = normalizeDateStr(project.maintenance_renewal_date);
  const todayStr = new Date().toISOString().slice(0, 10);

  let daysRemaining = null;
  if (renewalDate) {
    const todayMs = Date.parse(`${todayStr}T00:00:00Z`);
    const renewalMs = Date.parse(`${renewalDate}T00:00:00Z`);
    if (Number.isFinite(todayMs) && Number.isFinite(renewalMs)) {
      daysRemaining = Math.round((renewalMs - todayMs) / 86400000);
    }
  }

  let expiryState = 'inactive';
  if (project.maintenance_status === 'paused') {
    expiryState = 'paused';
  } else if (project.maintenance_status === 'expired' || (project.maintenance_status === 'active' && daysRemaining !== null && daysRemaining < 0)) {
    expiryState = 'expired';
  } else if (project.maintenance_status === 'active') {
    if (daysRemaining !== null && daysRemaining <= 30) {
      expiryState = 'expiring_soon';
    } else {
      expiryState = 'active';
    }
  } else if (!project.maintenance_plan || project.maintenance_plan === 'none') {
    expiryState = 'no_plan';
  }

  return {
    ...project,
    maintenance_start_date: startDate,
    maintenance_renewal_date: renewalDate,
    maintenance_days_remaining: daysRemaining,
    maintenance_expiry_state: expiryState,
  };
}

export async function getItProjectDetails(db, projectId) {
  const [deliverables, maintenanceLogs, milestones, environments, developers] = await Promise.all([
    db.query(
      `SELECT d.*, u.name AS submitted_by_name
       FROM it_project_deliverables d
       LEFT JOIN users u ON u.id = d.submitted_by_user_id
       WHERE d.it_project_id = ?
       ORDER BY d.submitted_at DESC, d.id DESC`,
      [projectId]
    ),
    db.query(
      `SELECT m.*, u.name AS developer_name
       FROM it_maintenance_logs m
       LEFT JOIN users u ON u.id = m.developer_id
       WHERE m.it_project_id = ?
       ORDER BY m.logged_at DESC, m.id DESC`,
      [projectId]
    ),
    db.query(
      `SELECT * FROM it_project_milestones
       WHERE it_project_id = ?
       ORDER BY sort_order ASC, id ASC`,
      [projectId]
    ),
    db.query(
      `SELECT * FROM it_project_environments
       WHERE it_project_id = ?
       ORDER BY id DESC`,
      [projectId]
    ),
    listItDevelopers(db),
  ]);

  return { deliverables, maintenance_logs: maintenanceLogs, milestones, environments, developers };
}

export async function createMaintenanceLogEntry(db, project, user, body) {
  const {
    ticket_type: ticketType = 'general_maintenance',
    priority = 'medium',
    title,
    description = null,
    resolution_notes: resolutionNotes = null,
    status = 'open',
    developer_id: developerId = null,
  } = body;

  const safeStatus = VALID_TICKET_STATUSES.includes(status) ? status : 'open';
  const now = nowSql();
  const resolvedAt = ['resolved', 'closed'].includes(safeStatus) ? now : null;
  const devId = developerId ? Number(developerId) : (project.assigned_developer_id || user.id);

  const resLog = await db.execute(
    `INSERT INTO it_maintenance_logs (it_project_id, developer_id, ticket_type, priority, title, description, resolution_notes, status, logged_at, resolved_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [project.id, devId, ticketType, priority, title.trim(), description || null, resolutionNotes || null, safeStatus, now, resolvedAt]
  );

  await db.execute('UPDATE it_projects SET updated_at = ? WHERE id = ?', [now, project.id]);

  return db.queryOne(
    `SELECT m.*, u.name AS developer_name
     FROM it_maintenance_logs m
     LEFT JOIN users u ON u.id = m.developer_id
     WHERE m.id = ?`,
    [resLog.insertId]
  );
}

export async function updateMaintenanceLogEntry(db, existing, body) {
  const safeStatus = body.status && VALID_TICKET_STATUSES.includes(body.status) ? body.status : existing.status;
  const now = nowSql();
  const resolvedAt = ['resolved', 'closed'].includes(safeStatus)
    ? existing.resolved_at || now
    : null;

  await db.execute(
    `UPDATE it_maintenance_logs
     SET status = ?, priority = ?, resolution_notes = ?, developer_id = ?, resolved_at = ?
     WHERE id = ?`,
    [
      safeStatus,
      body.priority || existing.priority,
      body.resolution_notes !== undefined ? (body.resolution_notes || null) : existing.resolution_notes,
      body.developer_id !== undefined ? (body.developer_id ? Number(body.developer_id) : null) : existing.developer_id,
      resolvedAt,
      existing.id,
    ]
  );

  return db.queryOne(
    `SELECT m.*, u.name AS developer_name
     FROM it_maintenance_logs m
     LEFT JOIN users u ON u.id = m.developer_id
     WHERE m.id = ?`,
    [existing.id]
  );
}

export async function createEnvironmentEntry(db, projectId, body) {
  const {
    env_type: envType = 'other',
    label,
    endpoint_url: endpointUrl = null,
    access_identifier: accessIdentifier = null,
    provider_name: providerName = null,
    renewal_date: renewalDate = null,
    notes = null,
  } = body;

  const safeType = VALID_ENV_TYPES.includes(envType) ? envType : 'other';
  const now = nowSql();

  const ins = await db.execute(
    `INSERT INTO it_project_environments (it_project_id, env_type, label, endpoint_url, access_identifier, provider_name, renewal_date, notes, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [projectId, safeType, label.trim(), endpointUrl || null, accessIdentifier || null, providerName || null, renewalDate || null, notes || null, now]
  );
  await db.execute('UPDATE it_projects SET updated_at = ? WHERE id = ?', [now, projectId]);
  return db.queryOne('SELECT * FROM it_project_environments WHERE id = ?', [ins.insertId]);
}
