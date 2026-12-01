import { Router } from 'express';
import { getDb } from '../db/client.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import {
  COMPLETED_DELIVERY_STATUSES,
  VALID_MAINTENANCE_PLANS,
  VALID_MAINTENANCE_STATUSES,
  VALID_TRACKS,
  canAccessItProjectId,
  canAccessTrack,
  canUserViewPricing,
  createEnvironmentEntry,
  createMaintenanceLogEntry,
  denyTrackError,
  enrichMaintenanceComputedFields,
  generateItProjectCode,
  getAllowedTracksForUser,
  getItProjectDetails,
  listItDevelopers,
  nowSql,
  parseNullableNumber,
  sanitizeProjectForViewer,
  updateMaintenanceLogEntry,
} from '../utils/trackAccess.js';

const router = Router();

const EXISTING_CLIENTS_GUARD = [
  authenticate,
  requireRole(
    'maintenance_manager',
    'manager',
    'sales_manager',
    'finance_employee',
    'developer',
    'web_developer',
    'app_developer',
    'ai_agent_developer'
  ),
];

const ALL_TRACK_ROLES = [
  'developer',
  'manager',
  'sales_manager',
  'finance_employee',
  'maintenance_manager',
];

function canAccessExistingProject(user, project) {
  if (!project) return false;
  if (project.project_scope === 'zippy_internal') return true;
  return canAccessTrack(user, project.service_track, ALL_TRACK_ROLES);
}

const COMPLETED_SQL_CLAUSE = `(p.delivery_status IN ('submitted_delivered', 'maintenance_active', 'completed') OR p.submitted_at IS NOT NULL)`;

const PROJECT_LIST_SELECT = `
  SELECT p.*,
         u.name AS developer_name,
         u.email AS developer_email,
         c.name AS created_by_name,
         sp.project_code AS sales_project_code,
         sp.advance_payment_status,
         (SELECT COALESCE(SUM(pm.amount), 0) FROM payments pm WHERE pm.project_id = sp.id AND pm.status = 'verified') AS total_paid_amount,
         COALESCE(p.confirmed_amount, sp.confirmed_amount) AS resolved_confirmed_amount,
         (SELECT COUNT(*) FROM it_maintenance_logs m WHERE m.it_project_id = p.id AND m.status IN ('open', 'in_progress')) AS open_tickets,
         (SELECT COUNT(*) FROM it_maintenance_logs m WHERE m.it_project_id = p.id) AS total_tickets,
         (SELECT COUNT(*) FROM it_project_deliverables d WHERE d.it_project_id = p.id) AS deliverables_count,
         (SELECT COUNT(*) FROM it_project_environments e WHERE e.it_project_id = p.id) AS environments_count,
         (SELECT COUNT(*) FROM it_project_milestones ms WHERE ms.it_project_id = p.id AND ms.status = 'done') AS milestones_done,
         (SELECT COUNT(*) FROM it_project_milestones ms WHERE ms.it_project_id = p.id) AS milestones_total
  FROM it_projects p
  LEFT JOIN users u ON u.id = p.assigned_developer_id
  LEFT JOIN users c ON c.id = p.created_by_user_id
  LEFT JOIN projects sp ON sp.id = p.linked_project_id
`;

const EXISTING_ALLOWED_DELIVERY_STATUSES = ['submitted_delivered', 'maintenance_active', 'completed'];

function filterByMaintenanceView(projects, filterValue) {
  if (!filterValue) return projects;
  if (filterValue === 'expiring_soon') {
    return projects.filter((p) => p.maintenance_expiry_state === 'expiring_soon');
  }
  if (filterValue === 'expired') {
    return projects.filter((p) => p.maintenance_expiry_state === 'expired');
  }
  if (filterValue === 'active') {
    return projects.filter((p) => p.maintenance_expiry_state === 'active' || p.maintenance_expiry_state === 'expiring_soon');
  }
  if (filterValue === 'paused') {
    return projects.filter((p) => p.maintenance_status === 'paused');
  }
  if (filterValue === 'inactive') {
    return projects.filter((p) => p.maintenance_status === 'inactive');
  }
  if (filterValue === 'no_plan') {
    return projects.filter((p) => !p.maintenance_plan || p.maintenance_plan === 'none');
  }
  return projects;
}

router.get('/dashboard', ...EXISTING_CLIENTS_GUARD, async (req, res, next) => {
  try {
    const db = await getDb();
    const { track, maintenance_status: mStatus, search } = req.query;
    const allowedTracks = getAllowedTracksForUser(req.user, ALL_TRACK_ROLES);

    if (track && VALID_TRACKS.includes(track) && allowedTracks && !allowedTracks.includes(track)) {
      return denyTrackError(res);
    }

    const baseWhere = [COMPLETED_SQL_CLAUSE, "COALESCE(p.project_scope, 'client') != 'zippy_internal'"];
    const baseParams = [];
    if (allowedTracks) {
      if (allowedTracks.length === 0) return denyTrackError(res);
      baseWhere.push(`p.service_track IN (${allowedTracks.map(() => '?').join(',')})`);
      baseParams.push(...allowedTracks);
    }

    const [allCompletedRaw, internalZippyRaw, internalZippyTickets] = await Promise.all([
      db.query(
        `${PROJECT_LIST_SELECT}
         WHERE ${baseWhere.join(' AND ')}
         ORDER BY COALESCE(p.maintenance_renewal_date, '9999-12-31') ASC, COALESCE(p.submitted_at, p.updated_at) DESC, p.id DESC`,
        baseParams
      ),
      db.query(
        `${PROJECT_LIST_SELECT}
         WHERE p.project_scope = 'zippy_internal'
           AND (p.ceo_review_status = 'approved' OR p.delivery_status IN ('submitted_delivered', 'maintenance_active', 'completed') OR p.submitted_at IS NOT NULL)
         ORDER BY p.updated_at DESC, p.id DESC`
      ),
      db.query(
        `SELECT m.*, ip.project_code, ip.project_title, ip.startup_product_id, sp.product_type, u.name AS developer_name
         FROM it_maintenance_logs m
         INNER JOIN it_projects ip ON ip.id = m.it_project_id
         LEFT JOIN startup_products sp ON sp.id = ip.startup_product_id
         LEFT JOIN users u ON u.id = m.developer_id
         WHERE ip.project_scope = 'zippy_internal'
         ORDER BY CASE WHEN m.status IN ('open', 'in_progress') THEN 0 ELSE 1 END ASC, m.logged_at DESC
         LIMIT 100`
      ),
    ]);

    const allowPricing = canUserViewPricing(req.user);
    const allCompleted = allCompletedRaw.map(enrichMaintenanceComputedFields);

    const stats = {
      total: allCompleted.length,
      websites: allCompleted.filter((p) => p.service_track === 'web_developer').length,
      apps: allCompleted.filter((p) => p.service_track === 'app_developer').length,
      ai_agents: allCompleted.filter((p) => p.service_track === 'ai_agent_developer').length,
      startup_products: allCompleted.filter((p) => p.service_track === 'startup_product').length,
      active_maintenance: allCompleted.filter(
        (p) => p.maintenance_expiry_state === 'active' || p.maintenance_expiry_state === 'expiring_soon'
      ).length,
      expiring_soon: allCompleted.filter((p) => p.maintenance_expiry_state === 'expiring_soon').length,
      expired: allCompleted.filter((p) => p.maintenance_expiry_state === 'expired').length,
      open_tickets: allCompleted.reduce((sum, p) => sum + Number(p.open_tickets || 0), 0),
      total_maintenance_value: allowPricing
        ? allCompleted.reduce((sum, p) => {
            if (p.maintenance_expiry_state === 'active' || p.maintenance_expiry_state === 'expiring_soon') {
              return sum + Number(p.maintenance_amount || 0);
            }
            return sum;
          }, 0)
        : null,
    };

    let filtered = allCompleted;
    if (track && VALID_TRACKS.includes(track)) {
      filtered = filtered.filter((p) => p.service_track === track);
    }
    if (mStatus) {
      filtered = filterByMaintenanceView(filtered, String(mStatus).trim());
    }
    if (search?.trim()) {
      const q = search.trim().toLowerCase();
      filtered = filtered.filter((p) =>
        [
          p.client_name,
          p.business_name,
          p.client_phone,
          p.client_email,
          p.project_title,
          p.project_code,
          p.sales_project_code,
          p.live_url,
        ]
          .filter(Boolean)
          .some((field) => String(field).toLowerCase().includes(q))
      );
    }

    const developers = await listItDevelopers(db);

    res.json({
      stats,
      projects: filtered.map((p) => sanitizeProjectForViewer(p, allowPricing)),
      internal_zippy_projects: internalZippyRaw.map((p) => sanitizeProjectForViewer(enrichMaintenanceComputedFields(p), allowPricing)),
      internal_zippy_tickets: internalZippyTickets,
      developers,
      allowed_tracks: allowedTracks || VALID_TRACKS,
      can_see_all_tracks: allowedTracks === null,
      can_view_pricing: allowPricing,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/projects', ...EXISTING_CLIENTS_GUARD, async (req, res, next) => {
  try {
    const db = await getDb();
    const {
      service_track: serviceTrack,
      business_name: businessName,
      client_name: clientName,
      client_phone: clientPhone = null,
      client_email: clientEmail = null,
      project_title: projectTitle,
      total_requirements: totalRequirements = 'Completed client delivery & ongoing maintenance support.',
      tech_stack: techStack = null,
      repository_url: repositoryUrl = null,
      live_url: liveUrl = null,
      assigned_developer_id: assignedDeveloperId = null,
      delivery_status: deliveryStatus = null,
      confirmed_amount: confirmedAmount = null,
      maintenance_plan: maintenancePlan = 'annual',
      maintenance_status: maintenanceStatus = null,
      maintenance_amount: maintenanceAmount = null,
      maintenance_start_date: maintenanceStartDate = null,
      maintenance_renewal_date: maintenanceRenewalDate = null,
      maintenance_notes: maintenanceNotes = null,
      submission_notes: submissionNotes = null,
    } = req.body || {};

    if (!VALID_TRACKS.includes(serviceTrack)) {
      return res.status(400).json({ error: 'service_track must be web_developer, app_developer, ai_agent_developer, or startup_product.' });
    }
    if (!canAccessTrack(req.user, serviceTrack, ALL_TRACK_ROLES)) {
      return denyTrackError(res, 'You can only add existing clients within your assigned track.');
    }
    if (!businessName?.trim() || !clientName?.trim() || !projectTitle?.trim()) {
      return res.status(400).json({ error: 'business_name, client_name, and project_title are required.' });
    }

    const safePlan = VALID_MAINTENANCE_PLANS.includes(maintenancePlan) ? maintenancePlan : 'none';
    const derivedMaintenanceStatus = VALID_MAINTENANCE_STATUSES.includes(maintenanceStatus)
      ? maintenanceStatus
      : safePlan === 'none'
        ? 'inactive'
        : 'active';

    const safeDelivery = EXISTING_ALLOWED_DELIVERY_STATUSES.includes(deliveryStatus)
      ? deliveryStatus
      : derivedMaintenanceStatus === 'active'
        ? 'maintenance_active'
        : 'completed';

    const allowPricing = canUserViewPricing(req.user);
    const code = await generateItProjectCode(db, serviceTrack);
    const now = nowSql();

    const ins = await db.execute(
      `INSERT INTO it_projects (
        project_code, service_track, business_name, client_name, client_phone, client_email,
        project_title, total_requirements, tech_stack, repository_url, live_url, assigned_developer_id,
        delivery_status, confirmed_amount, confirmed_by_user_id, confirmed_at, started_at, submitted_at,
        submission_notes, maintenance_plan, maintenance_status, maintenance_amount,
        maintenance_start_date, maintenance_renewal_date, maintenance_notes, created_by_user_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        code,
        serviceTrack,
        businessName.trim(),
        clientName.trim(),
        clientPhone || null,
        clientEmail || null,
        projectTitle.trim(),
        String(totalRequirements || 'Completed client delivery & ongoing maintenance support.').trim(),
        techStack || null,
        repositoryUrl || null,
        liveUrl || null,
        assignedDeveloperId ? Number(assignedDeveloperId) : null,
        safeDelivery,
        allowPricing ? parseNullableNumber(confirmedAmount) : null,
        req.user.id,
        now,
        now,
        now,
        submissionNotes || null,
        safePlan,
        derivedMaintenanceStatus,
        allowPricing ? parseNullableNumber(maintenanceAmount) : null,
        maintenanceStartDate || null,
        maintenanceRenewalDate || null,
        maintenanceNotes || null,
        req.user.id,
        now,
        now,
      ]
    );

    const created = await db.queryOne('SELECT * FROM it_projects WHERE id = ?', [ins.insertId]);

    await db.execute(
      `INSERT INTO audit_logs (user_id, action, auditable_type, auditable_id, new_values_json)
       VALUES (?, 'existing_client.created', 'it_project', ?, ?)`,
      [
        req.user.id,
        created.id,
        JSON.stringify({ project_code: code, service_track: serviceTrack, client_name: clientName.trim() }),
      ]
    );

    res.status(201).json({
      project: sanitizeProjectForViewer(enrichMaintenanceComputedFields(created), allowPricing),
      can_view_pricing: allowPricing,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/projects/:id', ...EXISTING_CLIENTS_GUARD, async (req, res, next) => {
  try {
    const db = await getDb();
    const project = await db.queryOne(
      `SELECT p.*,
              u.name AS developer_name,
              u.email AS developer_email,
              c.name AS created_by_name,
              sp.project_code AS sales_project_code,
              sp.advance_payment_status,
              (SELECT COALESCE(SUM(pm.amount), 0) FROM payments pm WHERE pm.project_id = sp.id AND pm.status = 'verified') AS total_paid_amount,
              COALESCE(p.confirmed_amount, sp.confirmed_amount) AS resolved_confirmed_amount,
              COALESCE(p.confirmed_at, sp.confirmed_at, p.created_at) AS resolved_confirmed_at,
              COALESCE(cu.name, su.name, c.name) AS confirmed_by_name
       FROM it_projects p
       LEFT JOIN users u ON u.id = p.assigned_developer_id
       LEFT JOIN users c ON c.id = p.created_by_user_id
       LEFT JOIN projects sp ON sp.id = p.linked_project_id
       LEFT JOIN users cu ON cu.id = p.confirmed_by_user_id
       LEFT JOIN users su ON su.id = sp.sales_executive_id
       WHERE p.id = ? AND ${COMPLETED_SQL_CLAUSE}`,
      [req.params.id]
    );

    if (!project) return res.status(404).json({ error: 'Existing client project not found.' });
    if (!canAccessExistingProject(req.user, project)) return denyTrackError(res);

    const allowPricing = canUserViewPricing(req.user);
    const details = await getItProjectDetails(db, project.id);
    res.json({
      project: sanitizeProjectForViewer(enrichMaintenanceComputedFields(project), allowPricing),
      can_view_pricing: allowPricing,
      ...details,
    });
  } catch (err) {
    next(err);
  }
});

router.put('/projects/:id', ...EXISTING_CLIENTS_GUARD, async (req, res, next) => {
  try {
    const db = await getDb();
    const existing = await db.queryOne(
      `SELECT * FROM it_projects WHERE id = ? AND (delivery_status IN ('submitted_delivered', 'maintenance_active', 'completed') OR submitted_at IS NOT NULL)`,
      [req.params.id]
    );
    if (!existing) return res.status(404).json({ error: 'Existing client project not found.' });
    if (!canAccessExistingProject(req.user, existing)) return denyTrackError(res);

    const b = req.body || {};
    const serviceTrack = b.service_track && VALID_TRACKS.includes(b.service_track) ? b.service_track : existing.service_track;
    if (!canAccessTrack(req.user, serviceTrack, ALL_TRACK_ROLES)) {
      return denyTrackError(res, 'You cannot move a client project to another developer track.');
    }

    const deliveryStatus =
      b.delivery_status && EXISTING_ALLOWED_DELIVERY_STATUSES.includes(b.delivery_status)
        ? b.delivery_status
        : existing.delivery_status;
    const maintenancePlan =
      b.maintenance_plan && VALID_MAINTENANCE_PLANS.includes(b.maintenance_plan)
        ? b.maintenance_plan
        : existing.maintenance_plan;
    const maintenanceStatus =
      b.maintenance_status && VALID_MAINTENANCE_STATUSES.includes(b.maintenance_status)
        ? b.maintenance_status
        : existing.maintenance_status;

    const allowPricing = canUserViewPricing(req.user);
    const now = nowSql();

    await db.execute(
      `UPDATE it_projects
       SET service_track = ?, business_name = ?, client_name = ?, client_phone = ?, client_email = ?,
           project_title = ?, total_requirements = ?, tech_stack = ?, repository_url = ?, live_url = ?,
           assigned_developer_id = ?, delivery_status = ?, confirmed_amount = ?, submission_notes = ?,
           maintenance_plan = ?, maintenance_status = ?, maintenance_amount = ?,
           maintenance_start_date = ?, maintenance_renewal_date = ?, maintenance_notes = ?, updated_at = ?
       WHERE id = ?`,
      [
        serviceTrack,
        b.business_name?.trim() || existing.business_name,
        b.client_name?.trim() || existing.client_name,
        b.client_phone !== undefined ? (b.client_phone || null) : existing.client_phone,
        b.client_email !== undefined ? (b.client_email || null) : existing.client_email,
        b.project_title?.trim() || existing.project_title,
        b.total_requirements?.trim() || existing.total_requirements,
        b.tech_stack !== undefined ? (b.tech_stack || null) : existing.tech_stack,
        b.repository_url !== undefined ? (b.repository_url || null) : existing.repository_url,
        b.live_url !== undefined ? (b.live_url || null) : existing.live_url,
        b.assigned_developer_id !== undefined ? (b.assigned_developer_id ? Number(b.assigned_developer_id) : null) : existing.assigned_developer_id,
        deliveryStatus,
        allowPricing && b.confirmed_amount !== undefined ? parseNullableNumber(b.confirmed_amount) : existing.confirmed_amount,
        b.submission_notes !== undefined ? (b.submission_notes || null) : existing.submission_notes,
        maintenancePlan,
        maintenanceStatus,
        allowPricing && b.maintenance_amount !== undefined ? parseNullableNumber(b.maintenance_amount) : existing.maintenance_amount,
        b.maintenance_start_date !== undefined ? (b.maintenance_start_date || null) : existing.maintenance_start_date,
        b.maintenance_renewal_date !== undefined ? (b.maintenance_renewal_date || null) : existing.maintenance_renewal_date,
        b.maintenance_notes !== undefined ? (b.maintenance_notes || null) : existing.maintenance_notes,
        now,
        existing.id,
      ]
    );

    await db.execute(
      `INSERT INTO audit_logs (user_id, action, auditable_type, auditable_id, new_values_json)
       VALUES (?, 'existing_client.updated', 'it_project', ?, ?)`,
      [
        req.user.id,
        existing.id,
        JSON.stringify({
          maintenance_plan: maintenancePlan,
          maintenance_status: maintenanceStatus,
          maintenance_amount: allowPricing && b.maintenance_amount !== undefined ? parseNullableNumber(b.maintenance_amount) : existing.maintenance_amount,
          maintenance_renewal_date: b.maintenance_renewal_date !== undefined ? (b.maintenance_renewal_date || null) : existing.maintenance_renewal_date,
        }),
      ]
    );

    const updated = await db.queryOne('SELECT * FROM it_projects WHERE id = ?', [existing.id]);
    res.json({
      project: sanitizeProjectForViewer(enrichMaintenanceComputedFields(updated), allowPricing),
      can_view_pricing: allowPricing,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/projects/:id/maintenance', ...EXISTING_CLIENTS_GUARD, async (req, res, next) => {
  try {
    const db = await getDb();
    const project = await db.queryOne('SELECT * FROM it_projects WHERE id = ?', [req.params.id]);
    if (!project) return res.status(404).json({ error: 'Existing client project not found.' });
    if (!canAccessExistingProject(req.user, project)) return denyTrackError(res);

    if (!req.body?.title?.trim()) return res.status(400).json({ error: 'Maintenance task title is required.' });
    const log = await createMaintenanceLogEntry(db, project, req.user, req.body);
    res.status(201).json({ log });
  } catch (err) {
    next(err);
  }
});

router.put('/maintenance/:logId', ...EXISTING_CLIENTS_GUARD, async (req, res, next) => {
  try {
    const db = await getDb();
    const existing = await db.queryOne('SELECT * FROM it_maintenance_logs WHERE id = ?', [req.params.logId]);
    if (!existing) return res.status(404).json({ error: 'Maintenance log not found.' });
    if (!(await canAccessItProjectId(db, req.user, existing.it_project_id, ALL_TRACK_ROLES))) return denyTrackError(res);

    const updated = await updateMaintenanceLogEntry(db, existing, req.body || {});
    res.json({ log: updated });
  } catch (err) {
    next(err);
  }
});

router.post('/projects/:id/environments', ...EXISTING_CLIENTS_GUARD, async (req, res, next) => {
  try {
    const db = await getDb();
    const project = await db.queryOne('SELECT * FROM it_projects WHERE id = ?', [req.params.id]);
    if (!project) return res.status(404).json({ error: 'Existing client project not found.' });
    if (!canAccessExistingProject(req.user, project)) return denyTrackError(res);

    if (!req.body?.label?.trim()) return res.status(400).json({ error: 'Environment label is required.' });
    const environment = await createEnvironmentEntry(db, project.id, req.body);
    res.status(201).json({ environment });
  } catch (err) {
    next(err);
  }
});

router.delete('/environments/:envId', ...EXISTING_CLIENTS_GUARD, async (req, res, next) => {
  try {
    const db = await getDb();
    const existing = await db.queryOne('SELECT * FROM it_project_environments WHERE id = ?', [req.params.envId]);
    if (!existing) return res.status(404).json({ error: 'Environment entry not found.' });
    if (!(await canAccessItProjectId(db, req.user, existing.it_project_id, ALL_TRACK_ROLES))) return denyTrackError(res);

    await db.execute('DELETE FROM it_project_environments WHERE id = ?', [existing.id]);
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
