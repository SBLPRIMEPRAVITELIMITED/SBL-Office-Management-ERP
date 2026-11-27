import { Router } from 'express';
import { getDb } from '../db/client.js';
import { authenticate, requireRole } from '../middleware/auth.js';

const router = Router();

const VALID_TRACKS = ['web_developer', 'app_developer', 'ai_agent_developer'];
const TRACK_PREFIX = {
  web_developer: 'WEB',
  app_developer: 'APP',
  ai_agent_developer: 'AI',
};
const VALID_DELIVERY_STATUSES = [
  'intake',
  'in_development',
  'testing_qa',
  'client_review',
  'submitted_delivered',
  'maintenance_active',
  'on_hold',
  'completed',
];
const VALID_MAINTENANCE_PLANS = ['none', 'monthly', 'quarterly', 'annual', 'on_demand'];
const VALID_MAINTENANCE_STATUSES = ['inactive', 'active', 'paused', 'expired'];
const VALID_TICKET_STATUSES = ['open', 'in_progress', 'resolved', 'closed'];

const IT_DEV_GUARD = [
  authenticate,
  requireRole('developer', 'web_developer', 'app_developer', 'ai_agent_developer', 'sales_manager'),
];

function nowSql() {
  return new Date().toISOString().slice(0, 19).replace('T', ' ');
}

async function generateProjectCode(db, track) {
  const prefix = TRACK_PREFIX[track] || 'DEV';
  const row = await db.queryOne('SELECT COUNT(*) AS cnt FROM it_projects WHERE service_track = ?', [track]);
  const seq = Number(row?.cnt || 0) + 1;
  const suffix = Math.random().toString(36).slice(2, 5).toUpperCase();
  return `ZIP-${prefix}-${String(seq).padStart(3, '0')}-${suffix}`;
}

async function listItDevelopers(db) {
  return db.query(
    `SELECT DISTINCT u.id, u.name, u.email, r.slug AS role_slug, r.name AS role_name
     FROM users u
     JOIN role_user ru ON ru.user_id = u.id
     JOIN roles r ON r.id = ru.role_id
     WHERE u.is_active = 1 AND r.slug IN ('developer', 'web_developer', 'app_developer', 'ai_agent_developer')
     ORDER BY u.name ASC`
  );
}

router.get('/dashboard', ...IT_DEV_GUARD, async (req, res, next) => {
  try {
    const db = await getDb();
    const { track, status, maintenance_status: mStatus, search } = req.query;

    const where = ['1=1'];
    const params = [];
    if (track && VALID_TRACKS.includes(track)) {
      where.push('p.service_track = ?');
      params.push(track);
    }
    if (status && VALID_DELIVERY_STATUSES.includes(status)) {
      where.push('p.delivery_status = ?');
      params.push(status);
    }
    if (mStatus && VALID_MAINTENANCE_STATUSES.includes(mStatus)) {
      where.push('p.maintenance_status = ?');
      params.push(mStatus);
    }
    if (search && String(search).trim()) {
      const q = `%${String(search).trim()}%`;
      where.push('(p.business_name LIKE ? OR p.project_title LIKE ? OR p.client_name LIKE ? OR p.project_code LIKE ?)');
      params.push(q, q, q, q);
    }

    const [projects, allStatsRows, openTicketsRow, wonCandidates, developers] = await Promise.all([
      db.query(
        `SELECT p.*,
                u.name AS developer_name,
                u.email AS developer_email,
                (SELECT COUNT(*) FROM it_project_deliverables d WHERE d.it_project_id = p.id) AS deliverables_count,
                (SELECT COUNT(*) FROM it_maintenance_logs m WHERE m.it_project_id = p.id AND m.status IN ('open', 'in_progress')) AS open_tickets_count
         FROM it_projects p
         LEFT JOIN users u ON u.id = p.assigned_developer_id
         WHERE ${where.join(' AND ')}
         ORDER BY p.updated_at DESC, p.id DESC`,
        params
      ),
      db.query('SELECT service_track, delivery_status, maintenance_status FROM it_projects'),
      db.queryOne("SELECT COUNT(*) AS cnt FROM it_maintenance_logs WHERE status IN ('open', 'in_progress')"),
      db.query(
        `SELECT p.id, p.project_code, p.project_name, p.confirmed_at,
                l.customer_name, l.phone_e164, l.email, l.requirement_summary, l.additional_requirements,
                m.code AS model_code, m.name AS model_name
         FROM projects p
         JOIN leads l ON l.id = p.lead_id
         JOIN business_divisions d ON d.id = p.business_division_id
         LEFT JOIN business_models m ON m.id = l.business_model_id
         WHERE d.requires_developer_option = 1
           AND NOT EXISTS (SELECT 1 FROM it_projects ip WHERE ip.linked_project_id = p.id)
         ORDER BY p.confirmed_at DESC
         LIMIT 20`
      ),
      listItDevelopers(db),
    ]);

    const stats = {
      total: allStatsRows.length,
      web_developer: allStatsRows.filter((r) => r.service_track === 'web_developer').length,
      app_developer: allStatsRows.filter((r) => r.service_track === 'app_developer').length,
      ai_agent_developer: allStatsRows.filter((r) => r.service_track === 'ai_agent_developer').length,
      in_progress: allStatsRows.filter((r) => ['intake', 'in_development', 'testing_qa', 'client_review'].includes(r.delivery_status)).length,
      submitted: allStatsRows.filter((r) => ['submitted_delivered', 'maintenance_active', 'completed'].includes(r.delivery_status)).length,
      active_maintenance: allStatsRows.filter((r) => r.maintenance_status === 'active').length,
      open_tickets: Number(openTicketsRow?.cnt || 0),
    };

    res.json({
      stats,
      projects,
      won_import_candidates: wonCandidates,
      developers,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/projects', ...IT_DEV_GUARD, async (req, res, next) => {
  try {
    const db = await getDb();
    const {
      service_track: serviceTrack,
      business_name: businessName,
      client_name: clientName,
      client_phone: clientPhone = null,
      client_email: clientEmail = null,
      project_title: projectTitle,
      total_requirements: totalRequirements,
      tech_stack: techStack = null,
      repository_url: repositoryUrl = null,
      live_url: liveUrl = null,
      assigned_developer_id: assignedDeveloperId = null,
      delivery_status: deliveryStatus = 'intake',
      submission_notes: submissionNotes = null,
      maintenance_plan: maintenancePlan = 'none',
      maintenance_status: maintenanceStatus = null,
      maintenance_start_date: maintenanceStartDate = null,
      maintenance_renewal_date: maintenanceRenewalDate = null,
      maintenance_notes: maintenanceNotes = null,
      linked_project_id: linkedProjectId = null,
    } = req.body;

    if (!VALID_TRACKS.includes(serviceTrack)) {
      return res.status(400).json({ error: 'service_track must be web_developer, app_developer, or ai_agent_developer.' });
    }
    if (!businessName?.trim() || !clientName?.trim() || !projectTitle?.trim() || !totalRequirements?.trim()) {
      return res.status(400).json({ error: 'business_name, client_name, project_title, and total_requirements are required.' });
    }

    const safeDelivery = VALID_DELIVERY_STATUSES.includes(deliveryStatus) ? deliveryStatus : 'intake';
    const safePlan = VALID_MAINTENANCE_PLANS.includes(maintenancePlan) ? maintenancePlan : 'none';
    const derivedMaintenanceStatus = VALID_MAINTENANCE_STATUSES.includes(maintenanceStatus)
      ? maintenanceStatus
      : safePlan === 'none'
        ? 'inactive'
        : 'active';

    const code = await generateProjectCode(db, serviceTrack);
    const now = nowSql();
    const submittedAt = ['submitted_delivered', 'maintenance_active', 'completed'].includes(safeDelivery) ? now : null;
    const assignee = assignedDeveloperId ? Number(assignedDeveloperId) : req.user.id;

    const result = await db.execute(
      `INSERT INTO it_projects (
        project_code, linked_project_id, service_track, business_name, client_name, client_phone, client_email,
        project_title, total_requirements, tech_stack, repository_url, live_url, assigned_developer_id,
        delivery_status, submitted_at, submission_notes, maintenance_plan, maintenance_status,
        maintenance_start_date, maintenance_renewal_date, maintenance_notes, created_by_user_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        code,
        linkedProjectId ? Number(linkedProjectId) : null,
        serviceTrack,
        businessName.trim(),
        clientName.trim(),
        clientPhone || null,
        clientEmail || null,
        projectTitle.trim(),
        totalRequirements.trim(),
        techStack || null,
        repositoryUrl || null,
        liveUrl || null,
        assignee,
        safeDelivery,
        submittedAt,
        submissionNotes || null,
        safePlan,
        derivedMaintenanceStatus,
        maintenanceStartDate || null,
        maintenanceRenewalDate || null,
        maintenanceNotes || null,
        req.user.id,
        now,
        now,
      ]
    );

    const created = await db.queryOne('SELECT * FROM it_projects WHERE id = ?', [result.insertId]);

    await db.execute(
      `INSERT INTO audit_logs (user_id, action, auditable_type, auditable_id, new_values_json)
       VALUES (?, 'it_project.created', 'it_project', ?, ?)`,
      [req.user.id, created.id, JSON.stringify({ project_code: code, service_track: serviceTrack, business_name: businessName.trim() })]
    );

    if (assignee && assignee !== req.user.id) {
      await db.execute(
        `INSERT INTO notifications (user_id, category, title, message, action_url)
         VALUES (?, 'it_project_assigned', ?, ?, ?)`,
        [
          assignee,
          `New ${TRACK_PREFIX[serviceTrack]} Project Assigned: ${businessName.trim()}`,
          `${projectTitle.trim()} (${code}) was assigned to you.`,
          `/it-developers/projects/${created.id}`,
        ]
      );
    }

    res.status(201).json({ project: created });
  } catch (err) {
    next(err);
  }
});

router.get('/projects/:id', ...IT_DEV_GUARD, async (req, res, next) => {
  try {
    const db = await getDb();
    const project = await db.queryOne(
      `SELECT p.*,
              u.name AS developer_name,
              u.email AS developer_email,
              c.name AS created_by_name,
              sp.project_code AS sales_project_code
       FROM it_projects p
       LEFT JOIN users u ON u.id = p.assigned_developer_id
       LEFT JOIN users c ON c.id = p.created_by_user_id
       LEFT JOIN projects sp ON sp.id = p.linked_project_id
       WHERE p.id = ?`,
      [req.params.id]
    );
    if (!project) return res.status(404).json({ error: 'IT Project not found.' });

    const [deliverables, maintenanceLogs, developers] = await Promise.all([
      db.query(
        `SELECT d.*, u.name AS submitted_by_name
         FROM it_project_deliverables d
         LEFT JOIN users u ON u.id = d.submitted_by_user_id
         WHERE d.it_project_id = ?
         ORDER BY d.submitted_at DESC, d.id DESC`,
        [project.id]
      ),
      db.query(
        `SELECT m.*, u.name AS developer_name
         FROM it_maintenance_logs m
         LEFT JOIN users u ON u.id = m.developer_id
         WHERE m.it_project_id = ?
         ORDER BY m.logged_at DESC, m.id DESC`,
        [project.id]
      ),
      listItDevelopers(db),
    ]);

    res.json({ project, deliverables, maintenance_logs: maintenanceLogs, developers });
  } catch (err) {
    next(err);
  }
});

router.put('/projects/:id', ...IT_DEV_GUARD, async (req, res, next) => {
  try {
    const db = await getDb();
    const existing = await db.queryOne('SELECT * FROM it_projects WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'IT Project not found.' });

    const b = req.body;
    const serviceTrack = b.service_track && VALID_TRACKS.includes(b.service_track) ? b.service_track : existing.service_track;
    const deliveryStatus = b.delivery_status && VALID_DELIVERY_STATUSES.includes(b.delivery_status) ? b.delivery_status : existing.delivery_status;
    const maintenancePlan = b.maintenance_plan && VALID_MAINTENANCE_PLANS.includes(b.maintenance_plan) ? b.maintenance_plan : existing.maintenance_plan;
    const maintenanceStatus = b.maintenance_status && VALID_MAINTENANCE_STATUSES.includes(b.maintenance_status)
      ? b.maintenance_status
      : existing.maintenance_status;

    const now = nowSql();
    const shouldSetSubmitted =
      ['submitted_delivered', 'maintenance_active', 'completed'].includes(deliveryStatus) && !existing.submitted_at;

    await db.execute(
      `UPDATE it_projects
       SET service_track = ?, business_name = ?, client_name = ?, client_phone = ?, client_email = ?,
           project_title = ?, total_requirements = ?, tech_stack = ?, repository_url = ?, live_url = ?,
           assigned_developer_id = ?, delivery_status = ?, submitted_at = ?, submission_notes = ?,
           maintenance_plan = ?, maintenance_status = ?, maintenance_start_date = ?, maintenance_renewal_date = ?,
           maintenance_notes = ?, updated_at = ?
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
        shouldSetSubmitted ? now : existing.submitted_at,
        b.submission_notes !== undefined ? (b.submission_notes || null) : existing.submission_notes,
        maintenancePlan,
        maintenanceStatus,
        b.maintenance_start_date !== undefined ? (b.maintenance_start_date || null) : existing.maintenance_start_date,
        b.maintenance_renewal_date !== undefined ? (b.maintenance_renewal_date || null) : existing.maintenance_renewal_date,
        b.maintenance_notes !== undefined ? (b.maintenance_notes || null) : existing.maintenance_notes,
        now,
        existing.id,
      ]
    );

    const updated = await db.queryOne('SELECT * FROM it_projects WHERE id = ?', [existing.id]);
    res.json({ project: updated });
  } catch (err) {
    next(err);
  }
});

router.post('/projects/:id/deliverables', ...IT_DEV_GUARD, async (req, res, next) => {
  try {
    const db = await getDb();
    const project = await db.queryOne('SELECT * FROM it_projects WHERE id = ?', [req.params.id]);
    if (!project) return res.status(404).json({ error: 'IT Project not found.' });

    const {
      title,
      deliverable_type: deliverableType = 'deployment',
      artifact_url: artifactUrl = null,
      notes = null,
      mark_submitted: markSubmitted = false,
      new_delivery_status: newDeliveryStatus = null,
    } = req.body;

    if (!title?.trim()) return res.status(400).json({ error: 'Deliverable title is required.' });

    const now = nowSql();
    const resDeliv = await db.execute(
      `INSERT INTO it_project_deliverables (it_project_id, title, deliverable_type, artifact_url, notes, submitted_by_user_id, submitted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [project.id, title.trim(), deliverableType, artifactUrl || null, notes || null, req.user.id, now]
    );

    const nextStatus =
      newDeliveryStatus && VALID_DELIVERY_STATUSES.includes(newDeliveryStatus)
        ? newDeliveryStatus
        : markSubmitted
          ? 'submitted_delivered'
          : project.delivery_status;

    const shouldSetSubmitted =
      (markSubmitted || ['submitted_delivered', 'maintenance_active', 'completed'].includes(nextStatus)) &&
      !project.submitted_at;

    await db.execute(
      'UPDATE it_projects SET delivery_status = ?, submitted_at = ?, updated_at = ? WHERE id = ?',
      [nextStatus, shouldSetSubmitted ? now : project.submitted_at, now, project.id]
    );

    const [deliverable, updatedProject] = await Promise.all([
      db.queryOne('SELECT * FROM it_project_deliverables WHERE id = ?', [resDeliv.insertId]),
      db.queryOne('SELECT * FROM it_projects WHERE id = ?', [project.id]),
    ]);

    res.status(201).json({ deliverable, project: updatedProject });
  } catch (err) {
    next(err);
  }
});

router.post('/projects/:id/maintenance', ...IT_DEV_GUARD, async (req, res, next) => {
  try {
    const db = await getDb();
    const project = await db.queryOne('SELECT * FROM it_projects WHERE id = ?', [req.params.id]);
    if (!project) return res.status(404).json({ error: 'IT Project not found.' });

    const {
      ticket_type: ticketType = 'general_maintenance',
      priority = 'medium',
      title,
      description = null,
      resolution_notes: resolutionNotes = null,
      status = 'open',
      developer_id: developerId = null,
    } = req.body;

    if (!title?.trim()) return res.status(400).json({ error: 'Maintenance task title is required.' });

    const safeStatus = VALID_TICKET_STATUSES.includes(status) ? status : 'open';
    const now = nowSql();
    const resolvedAt = ['resolved', 'closed'].includes(safeStatus) ? now : null;
    const devId = developerId ? Number(developerId) : (project.assigned_developer_id || req.user.id);

    const resLog = await db.execute(
      `INSERT INTO it_maintenance_logs (it_project_id, developer_id, ticket_type, priority, title, description, resolution_notes, status, logged_at, resolved_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [project.id, devId, ticketType, priority, title.trim(), description || null, resolutionNotes || null, safeStatus, now, resolvedAt]
    );

    await db.execute('UPDATE it_projects SET updated_at = ? WHERE id = ?', [now, project.id]);

    const log = await db.queryOne(
      `SELECT m.*, u.name AS developer_name
       FROM it_maintenance_logs m
       LEFT JOIN users u ON u.id = m.developer_id
       WHERE m.id = ?`,
      [resLog.insertId]
    );

    res.status(201).json({ log });
  } catch (err) {
    next(err);
  }
});

router.put('/maintenance/:logId', ...IT_DEV_GUARD, async (req, res, next) => {
  try {
    const db = await getDb();
    const existing = await db.queryOne('SELECT * FROM it_maintenance_logs WHERE id = ?', [req.params.logId]);
    if (!existing) return res.status(404).json({ error: 'Maintenance log not found.' });

    const b = req.body;
    const safeStatus = b.status && VALID_TICKET_STATUSES.includes(b.status) ? b.status : existing.status;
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
        b.priority || existing.priority,
        b.resolution_notes !== undefined ? (b.resolution_notes || null) : existing.resolution_notes,
        b.developer_id !== undefined ? (b.developer_id ? Number(b.developer_id) : null) : existing.developer_id,
        resolvedAt,
        existing.id,
      ]
    );

    const updated = await db.queryOne(
      `SELECT m.*, u.name AS developer_name
       FROM it_maintenance_logs m
       LEFT JOIN users u ON u.id = m.developer_id
       WHERE m.id = ?`,
      [existing.id]
    );

    res.json({ log: updated });
  } catch (err) {
    next(err);
  }
});

export default router;
