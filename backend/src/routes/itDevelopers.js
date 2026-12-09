import { Router } from 'express';
import { getDb } from '../db/client.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { logLeadActivity, notifyRole, notifyUser } from '../services/auditLogger.js';
import {
  TRACK_PREFIX,
  VALID_DELIVERY_STATUSES,
  VALID_MAINTENANCE_PLANS,
  VALID_MAINTENANCE_STATUSES,
  VALID_MILESTONE_STATUSES,
  VALID_TRACKS,
  canAccessItProjectId,
  canAccessTrack,
  canUserViewPricing,
  createEnvironmentEntry,
  createMaintenanceLogEntry,
  denyTrackError,
  generateItProjectCode,
  getAllowedTracksForUser,
  getItProjectDetails,
  listItDevelopers,
  nowSql,
  parseNullableNumber,
  stripPricingFields,
  updateMaintenanceLogEntry,
} from '../utils/trackAccess.js';

const router = Router();

const IT_DEV_GUARD = [
  authenticate,
  requireRole('developer', 'web_developer', 'app_developer', 'ai_agent_developer'),
];

function canAccessDeveloperProject(user, project) {
  if (!project) return false;
  if (project.project_scope === 'zippy_internal') return true;
  return canAccessTrack(user, project.service_track);
}

router.get(['/sbl-projects', '/zippy-projects'], ...IT_DEV_GUARD, async (req, res, next) => {
  try {
    const db = await getDb();
    const { status, search } = req.query;

    const where = ["p.project_scope = 'zippy_internal'"];
    const params = [];
    if (status && VALID_DELIVERY_STATUSES.includes(status)) {
      where.push('p.delivery_status = ?');
      params.push(status);
    }
    if (search && String(search).trim()) {
      const q = `%${String(search).trim()}%`;
      where.push('(p.project_title LIKE ? OR p.project_code LIKE ? OR pr.product_code LIKE ?)');
      params.push(q, q, q);
    }

    const [projects, allInternal, developers] = await Promise.all([
      db.query(
        `SELECT p.*,
                u.name AS developer_name,
                pr.product_code, pr.product_type, pr.stage AS product_stage, pr.landing_page_url, pr.demo_url,
                mc.name AS manager_checked_by_name,
                cr.name AS ceo_reviewed_by_name,
                (SELECT COUNT(*) FROM it_project_deliverables d WHERE d.it_project_id = p.id) AS deliverables_count,
                (SELECT COUNT(*) FROM it_maintenance_logs m WHERE m.it_project_id = p.id AND m.status IN ('open', 'in_progress')) AS open_tickets_count,
                (SELECT COUNT(*) FROM it_project_milestones ms WHERE ms.it_project_id = p.id) AS milestones_total,
                (SELECT COUNT(*) FROM it_project_milestones ms WHERE ms.it_project_id = p.id AND ms.status = 'done') AS milestones_done
         FROM it_projects p
         LEFT JOIN users u ON u.id = p.assigned_developer_id
         LEFT JOIN startup_products pr ON pr.id = p.startup_product_id
         LEFT JOIN users mc ON mc.id = p.manager_checked_by_user_id
         LEFT JOIN users cr ON cr.id = p.ceo_reviewed_by_user_id
         WHERE ${where.join(' AND ')}
         ORDER BY CASE WHEN p.delivery_status IN ('confirmed_pending_start', 'intake') THEN 0 ELSE 1 END ASC,
                  p.updated_at DESC, p.id DESC`,
        params
      ),
      db.query("SELECT delivery_status, manager_expense_status, ceo_review_status FROM it_projects WHERE project_scope = 'zippy_internal'"),
      listItDevelopers(db),
    ]);

    const stats = {
      total: allInternal.length,
      pending_start: allInternal.filter((r) => ['confirmed_pending_start', 'intake'].includes(r.delivery_status)).length,
      in_progress: allInternal.filter((r) => ['in_development', 'testing_qa', 'client_review'].includes(r.delivery_status)).length,
      submitted_to_manager: allInternal.filter((r) => ['submitted_delivered', 'maintenance_active', 'completed'].includes(r.delivery_status)).length,
      manager_checked: allInternal.filter((r) => r.manager_expense_status === 'checked').length,
      ceo_approved: allInternal.filter((r) => r.ceo_review_status === 'approved').length,
    };

    res.json({
      stats,
      projects: projects.map(stripPricingFields),
      developers,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/dashboard', ...IT_DEV_GUARD, async (req, res, next) => {
  try {
    const db = await getDb();
    const { track, status, maintenance_status: mStatus, search } = req.query;
    const allowedTracks = getAllowedTracksForUser(req.user);

    if (track && VALID_TRACKS.includes(track) && allowedTracks && !allowedTracks.includes(track)) {
      return denyTrackError(res);
    }

    const where = ["COALESCE(p.project_scope, 'client') != 'zippy_internal'"];
    const params = [];
    if (allowedTracks) {
      if (allowedTracks.length === 0) {
        return denyTrackError(res);
      }
      where.push(`p.service_track IN (${allowedTracks.map(() => '?').join(',')})`);
      params.push(...allowedTracks);
    }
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

    const [projects, allStatsRows, openTicketsRow, zippyInternalRow, wonCandidates, developers] = await Promise.all([
      db.query(
        `SELECT p.*,
                u.name AS developer_name,
                u.email AS developer_email,
                sp.project_code AS sales_project_code,
                COALESCE(p.confirmed_at, sp.confirmed_at, p.created_at) AS resolved_confirmed_at,
                COALESCE(cu.name, su.name, c.name) AS confirmed_by_name,
                (SELECT COUNT(*) FROM it_project_deliverables d WHERE d.it_project_id = p.id) AS deliverables_count,
                (SELECT COUNT(*) FROM it_maintenance_logs m WHERE m.it_project_id = p.id AND m.status IN ('open', 'in_progress')) AS open_tickets_count,
                (SELECT COUNT(*) FROM it_project_milestones ms WHERE ms.it_project_id = p.id) AS milestones_total,
                (SELECT COUNT(*) FROM it_project_milestones ms WHERE ms.it_project_id = p.id AND ms.status = 'done') AS milestones_done
         FROM it_projects p
         LEFT JOIN users u ON u.id = p.assigned_developer_id
         LEFT JOIN projects sp ON sp.id = p.linked_project_id
         LEFT JOIN users cu ON cu.id = p.confirmed_by_user_id
         LEFT JOIN users su ON su.id = sp.sales_executive_id
         LEFT JOIN users c ON c.id = p.created_by_user_id
         WHERE ${where.join(' AND ')}
         ORDER BY CASE WHEN p.delivery_status IN ('confirmed_pending_start', 'intake') THEN 0 ELSE 1 END ASC,
                  p.updated_at DESC, p.id DESC`,
        params
      ),
      allowedTracks
        ? db.query(
            `SELECT service_track, delivery_status, maintenance_status, maintenance_renewal_date
             FROM it_projects WHERE COALESCE(project_scope, 'client') != 'zippy_internal' AND service_track IN (${allowedTracks.map(() => '?').join(',')})`,
            allowedTracks
          )
        : db.query("SELECT service_track, delivery_status, maintenance_status, maintenance_renewal_date FROM it_projects WHERE COALESCE(project_scope, 'client') != 'zippy_internal'"),
      allowedTracks
        ? db.queryOne(
            `SELECT COUNT(*) AS cnt FROM it_maintenance_logs m
             JOIN it_projects ip ON ip.id = m.it_project_id
             WHERE COALESCE(ip.project_scope, 'client') != 'zippy_internal' AND m.status IN ('open', 'in_progress') AND ip.service_track IN (${allowedTracks.map(() => '?').join(',')})`,
            allowedTracks
          )
        : db.queryOne("SELECT COUNT(*) AS cnt FROM it_maintenance_logs m JOIN it_projects ip ON ip.id = m.it_project_id WHERE COALESCE(ip.project_scope, 'client') != 'zippy_internal' AND m.status IN ('open', 'in_progress')"),
      db.queryOne("SELECT COUNT(*) AS cnt FROM it_projects WHERE project_scope = 'zippy_internal'"),
      db.query(
        `SELECT p.id, p.project_code, p.project_name, p.confirmed_at,
                l.customer_name, l.phone_e164, l.email, COALESCE(p.requirements_summary, l.requirements_summary) AS requirement_summary,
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

    const in30Days = new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10);
    const todayStr = new Date().toISOString().slice(0, 10);

    const stats = {
      total: allStatsRows.length,
      web_developer: allStatsRows.filter((r) => r.service_track === 'web_developer').length,
      app_developer: allStatsRows.filter((r) => r.service_track === 'app_developer').length,
      ai_agent_developer: allStatsRows.filter((r) => r.service_track === 'ai_agent_developer').length,
      startup_product: allStatsRows.filter((r) => r.service_track === 'startup_product').length,
      zippy_internal: Number(zippyInternalRow?.cnt || 0),
      confirmed_pending_start: allStatsRows.filter((r) => ['confirmed_pending_start', 'intake'].includes(r.delivery_status)).length,
      in_progress: allStatsRows.filter((r) => ['in_development', 'testing_qa', 'client_review'].includes(r.delivery_status)).length,
      submitted: allStatsRows.filter((r) => ['submitted_delivered', 'maintenance_active', 'completed'].includes(r.delivery_status)).length,
      active_maintenance: allStatsRows.filter((r) => r.maintenance_status === 'active').length,
      open_tickets: Number(openTicketsRow?.cnt || 0),
      upcoming_renewals: allStatsRows.filter((r) => {
        if (!r.maintenance_renewal_date || r.maintenance_status !== 'active') return false;
        const d = String(r.maintenance_renewal_date).slice(0, 10);
        return d >= todayStr && d <= in30Days;
      }).length,
    };

    res.json({
      stats,
      projects: projects.map(stripPricingFields),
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
      delivery_timeline: deliveryTimeline = null,
      repository_url: repositoryUrl = null,
      live_url: liveUrl = null,
      assigned_developer_id: assignedDeveloperId = null,
      delivery_status: deliveryStatus = 'confirmed_pending_start',
      submission_notes: submissionNotes = null,
      maintenance_plan: maintenancePlan = 'none',
      maintenance_status: maintenanceStatus = null,
      maintenance_amount: maintenanceAmount = null,
      maintenance_start_date: maintenanceStartDate = null,
      maintenance_renewal_date: maintenanceRenewalDate = null,
      maintenance_notes: maintenanceNotes = null,
      linked_project_id: linkedProjectId = null,
    } = req.body;

    if (!VALID_TRACKS.includes(serviceTrack)) {
      return res.status(400).json({ error: 'service_track must be web_developer, app_developer, ai_agent_developer, or startup_product.' });
    }
    if (!canAccessTrack(req.user, serviceTrack)) {
      return denyTrackError(res, 'You can only create projects within your assigned developer track.');
    }
    if (!businessName?.trim() || !clientName?.trim() || !projectTitle?.trim() || !totalRequirements?.trim()) {
      return res.status(400).json({ error: 'business_name, client_name, project_title, and total_requirements are required.' });
    }

    const safeDelivery = VALID_DELIVERY_STATUSES.includes(deliveryStatus) ? deliveryStatus : 'confirmed_pending_start';
    const safePlan = VALID_MAINTENANCE_PLANS.includes(maintenancePlan) ? maintenancePlan : 'none';
    const derivedMaintenanceStatus = VALID_MAINTENANCE_STATUSES.includes(maintenanceStatus)
      ? maintenanceStatus
      : safePlan === 'none'
        ? 'inactive'
        : 'active';

    const code = await generateItProjectCode(db, serviceTrack);
    const now = nowSql();
    const startedAt = ['in_development', 'testing_qa', 'client_review', 'submitted_delivered', 'maintenance_active', 'completed'].includes(safeDelivery) ? now : null;
    const submittedAt = ['submitted_delivered', 'maintenance_active', 'completed'].includes(safeDelivery) ? now : null;
    const assignee = assignedDeveloperId ? Number(assignedDeveloperId) : req.user.id;

    const result = await db.execute(
      `INSERT INTO it_projects (
        project_code, linked_project_id, service_track, business_name, client_name, client_phone, client_email,
        project_title, total_requirements, tech_stack, delivery_timeline, repository_url, live_url, assigned_developer_id,
        delivery_status, confirmed_at, started_at, submitted_at, submission_notes, maintenance_plan, maintenance_status, maintenance_amount,
        maintenance_start_date, maintenance_renewal_date, maintenance_notes, created_by_user_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
        deliveryTimeline || null,
        repositoryUrl || null,
        liveUrl || null,
        assignee,
        safeDelivery,
        now,
        startedAt,
        submittedAt,
        submissionNotes || null,
        safePlan,
        derivedMaintenanceStatus,
        canUserViewPricing(req.user) ? parseNullableNumber(maintenanceAmount) : null,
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

    res.status(201).json({ project: stripPricingFields(created) });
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
              sp.project_code AS sales_project_code,
              COALESCE(p.confirmed_at, sp.confirmed_at, p.created_at) AS resolved_confirmed_at,
              COALESCE(cu.name, su.name, c.name) AS confirmed_by_name
       FROM it_projects p
       LEFT JOIN users u ON u.id = p.assigned_developer_id
       LEFT JOIN users c ON c.id = p.created_by_user_id
       LEFT JOIN projects sp ON sp.id = p.linked_project_id
       LEFT JOIN users cu ON cu.id = p.confirmed_by_user_id
       LEFT JOIN users su ON su.id = sp.sales_executive_id
       WHERE p.id = ?`,
      [req.params.id]
    );
    if (!project) return res.status(404).json({ error: 'IT Project not found.' });
    if (!canAccessDeveloperProject(req.user, project)) return denyTrackError(res);

    const details = await getItProjectDetails(db, project.id);
    res.json({ project: stripPricingFields(project), ...details });
  } catch (err) {
    next(err);
  }
});

router.put('/projects/:id', ...IT_DEV_GUARD, async (req, res, next) => {
  try {
    const db = await getDb();
    const existing = await db.queryOne('SELECT * FROM it_projects WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'IT Project not found.' });
    if (!canAccessDeveloperProject(req.user, existing)) return denyTrackError(res);

    const b = req.body;
    const serviceTrack = b.service_track && VALID_TRACKS.includes(b.service_track) ? b.service_track : existing.service_track;
    if (!canAccessTrack(req.user, serviceTrack)) {
      return denyTrackError(res, 'You cannot move a project to another developer track.');
    }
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
           maintenance_plan = ?, maintenance_status = ?, maintenance_amount = ?, maintenance_start_date = ?, maintenance_renewal_date = ?,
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
        canUserViewPricing(req.user) && b.maintenance_amount !== undefined
          ? parseNullableNumber(b.maintenance_amount)
          : existing.maintenance_amount,
        b.maintenance_start_date !== undefined ? (b.maintenance_start_date || null) : existing.maintenance_start_date,
        b.maintenance_renewal_date !== undefined ? (b.maintenance_renewal_date || null) : existing.maintenance_renewal_date,
        b.maintenance_notes !== undefined ? (b.maintenance_notes || null) : existing.maintenance_notes,
        now,
        existing.id,
      ]
    );

    const updated = await db.queryOne('SELECT * FROM it_projects WHERE id = ?', [existing.id]);
    res.json({ project: stripPricingFields(updated) });
  } catch (err) {
    next(err);
  }
});

router.post('/projects/:id/start', ...IT_DEV_GUARD, async (req, res, next) => {
  try {
    const db = await getDb();
    const existing = await db.queryOne('SELECT * FROM it_projects WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'IT Project not found.' });
    if (!canAccessDeveloperProject(req.user, existing)) return denyTrackError(res);

    const now = nowSql();
    const assigneeId = existing.assigned_developer_id || req.user.id;
    const nextStatus = ['confirmed_pending_start', 'intake', 'on_hold'].includes(existing.delivery_status)
      ? 'in_development'
      : existing.delivery_status;

    await db.execute(
      `UPDATE it_projects
       SET delivery_status = ?, started_at = COALESCE(started_at, ?),
           assigned_developer_id = COALESCE(assigned_developer_id, ?), updated_at = ?
       WHERE id = ?`,
      [nextStatus, now, assigneeId, now, existing.id]
    );

    if (existing.linked_project_id) {
      await db.execute(
        `UPDATE projects
         SET handover_status = 'in_delivery', developer_id = COALESCE(developer_id, ?)
         WHERE id = ?`,
        [assigneeId, existing.linked_project_id]
      );

      const sp = await db.queryOne(
        'SELECT id, lead_id, sales_executive_id, project_code FROM projects WHERE id = ?',
        [existing.linked_project_id]
      );
      if (sp) {
        const notifyTarget = sp.sales_executive_id || existing.confirmed_by_user_id;
        if (notifyTarget) {
          await notifyUser(
            {
              userId: notifyTarget,
              category: 'project_started',
              title: `Project Started: ${existing.business_name}`,
              message: `${req.user.name} started ${existing.project_title} (${existing.project_code}).`,
              actionUrl: '/sales/confirm-clients',
              meta: { it_project_id: existing.id, project_id: sp.id },
            },
            db
          );
        }
        if (sp.lead_id) {
          await logLeadActivity(
            {
              leadId: sp.lead_id,
              actorUserId: req.user.id,
              type: 'developer_project_started',
              title: `Developer started project: ${existing.project_code}`,
              description: `${req.user.name} began development for ${existing.business_name}.`,
              metadata: { it_project_id: existing.id },
            },
            db
          );
        }
      }
    }

    await db.execute(
      `INSERT INTO audit_logs (user_id, action, auditable_type, auditable_id, new_values_json)
       VALUES (?, 'it_project.started', 'it_project', ?, ?)`,
      [req.user.id, existing.id, JSON.stringify({ project_code: existing.project_code, delivery_status: nextStatus })]
    );

    const updated = await db.queryOne('SELECT * FROM it_projects WHERE id = ?', [existing.id]);
    res.json({ project: stripPricingFields(updated) });
  } catch (err) {
    next(err);
  }
});

async function submitDeliverableAndSyncManager(db, project, user, body) {
  const {
    title,
    deliverable_type: deliverableType = 'deployment',
    artifact_url: artifactUrl = null,
    repository_url: repositoryUrl = null,
    notes = null,
    mark_submitted: markSubmitted = false,
    new_delivery_status: newDeliveryStatus = null,
  } = body;

  const now = nowSql();
  const resDeliv = await db.execute(
    `INSERT INTO it_project_deliverables (it_project_id, title, deliverable_type, artifact_url, notes, submitted_by_user_id, submitted_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [project.id, title.trim(), deliverableType, artifactUrl || null, notes || null, user.id, now]
  );

  const isInternalZippy = project.project_scope === 'zippy_internal';
  const nextStatus =
    newDeliveryStatus && VALID_DELIVERY_STATUSES.includes(newDeliveryStatus)
      ? newDeliveryStatus
      : markSubmitted
        ? 'submitted_delivered'
        : project.delivery_status;

  const isSubmitted = Boolean(markSubmitted) || ['submitted_delivered', 'maintenance_active', 'completed'].includes(nextStatus);
  const nextSubmittedAt = isSubmitted ? (project.submitted_at || now) : project.submitted_at;
  const submittedExpense = parseNullableNumber(body.internal_expense_amount);

  await db.execute(
    `UPDATE it_projects
     SET delivery_status = ?,
         submitted_at = ?,
         submission_notes = COALESCE(NULLIF(?, ''), submission_notes),
         live_url = COALESCE(NULLIF(?, ''), live_url),
         repository_url = COALESCE(NULLIF(?, ''), repository_url),
         internal_expense_amount = COALESCE(?, internal_expense_amount),
         internal_expense_notes = COALESCE(NULLIF(?, ''), internal_expense_notes),
         manager_expense_status = CASE WHEN ? = 1 AND manager_expense_status IS NULL THEN 'pending_review' ELSE manager_expense_status END,
         updated_at = ?
     WHERE id = ?`,
    [
      nextStatus,
      nextSubmittedAt,
      notes || '',
      artifactUrl || '',
      repositoryUrl || '',
      isInternalZippy ? submittedExpense : null,
      isInternalZippy ? (body.internal_expense_notes || '') : '',
      isInternalZippy && isSubmitted ? 1 : 0,
      now,
      project.id,
    ]
  );

  if (isInternalZippy && project.startup_product_id) {
    await db.execute(
      `UPDATE startup_products
       SET demo_url = COALESCE(NULLIF(?, ''), demo_url),
           repository_url = COALESCE(NULLIF(?, ''), repository_url),
           updated_at = ?
       WHERE id = ?`,
      [artifactUrl || '', repositoryUrl || '', now, project.startup_product_id]
    );
    await db.execute(
      `INSERT INTO startup_product_activities (startup_product_id, actor_user_id, activity_type, title, notes, created_at)
       VALUES (?, ?, 'developer_submitted', ?, ?, ?)`,
      [
        project.startup_product_id,
        user.id,
        `Developer Submitted SBL Office Build (${project.project_code})`,
        notes || title.trim(),
        now,
      ]
    );
  }

  if (isSubmitted) {
    const notifiedUsers = new Set();
    if (!isInternalZippy && project.linked_project_id) {
      await db.execute(
        `UPDATE projects
         SET handover_status = 'completed', handed_over_at = COALESCE(handed_over_at, ?)
         WHERE id = ?`,
        [now, project.linked_project_id]
      );
      const sp = await db.queryOne(
        'SELECT id, lead_id, sales_executive_id, project_code FROM projects WHERE id = ?',
        [project.linked_project_id]
      );
      if (sp?.lead_id) {
        await logLeadActivity(
          {
            leadId: sp.lead_id,
            actorUserId: user.id,
            type: 'developer_project_submitted',
            title: `Developer submitted completed project: ${project.project_code}`,
            description: `${title.trim()} submitted by ${user.name} for Manager deal closure.`,
            metadata: { it_project_id: project.id, deliverable_id: resDeliv.insertId },
          },
          db
        );
      }
      if (sp?.sales_executive_id) {
        notifiedUsers.add(sp.sales_executive_id);
      }
    }

    const alertPayload = isInternalZippy
      ? {
          category: 'zippy_internal_submitted_for_expense',
          title: `SBL Office Build Submitted — Check Expense: ${project.project_title}`,
          message: `${user.name} submitted internal project ${project.project_title} (${project.project_code}) — check build expense on Manager Dashboard.`,
          actionUrl: '/manager?tab=sbl_internal',
          meta: { it_project_id: project.id, startup_product_id: project.startup_product_id, deliverable_id: resDeliv.insertId },
        }
      : {
          category: 'project_submitted_for_closure',
          title: `Project Submitted by Developer: ${project.business_name}`,
          message: `${user.name} submitted ${project.project_title} (${project.project_code}) — ready on Manager Dashboard to close deal money.`,
          actionUrl: '/manager',
          meta: { it_project_id: project.id, deliverable_id: resDeliv.insertId },
        };

    await notifyRole('manager', alertPayload, db);
    if (!isInternalZippy) {
      await notifyRole('sales_manager', alertPayload, db);
      await notifyRole('finance_employee', alertPayload, db);
    }
    await notifyRole('ceo', alertPayload, db);
    for (const uid of notifiedUsers) {
      await notifyUser({ userId: uid, ...alertPayload }, db);
    }

    await db.execute(
      `INSERT INTO audit_logs (user_id, action, auditable_type, auditable_id, new_values_json)
       VALUES (?, 'it_project.submitted_to_manager', 'it_project', ?, ?)`,
      [user.id, project.id, JSON.stringify({ project_code: project.project_code, title: title.trim() })]
    );
  }

  const [deliverable, updatedProject] = await Promise.all([
    db.queryOne('SELECT * FROM it_project_deliverables WHERE id = ?', [resDeliv.insertId]),
    db.queryOne('SELECT * FROM it_projects WHERE id = ?', [project.id]),
  ]);

  return { deliverable, project: stripPricingFields(updatedProject) };
}

router.post('/submit-project', ...IT_DEV_GUARD, async (req, res, next) => {
  try {
    const db = await getDb();
    const { it_project_id: projectId, title } = req.body || {};
    if (!projectId) return res.status(400).json({ error: 'Please select the completed client project.' });
    if (!title?.trim()) return res.status(400).json({ error: 'Submission title is required.' });

    const project = await db.queryOne('SELECT * FROM it_projects WHERE id = ?', [Number(projectId)]);
    if (!project) return res.status(404).json({ error: 'IT Project not found.' });
    if (!canAccessDeveloperProject(req.user, project)) return denyTrackError(res);

    const out = await submitDeliverableAndSyncManager(db, project, req.user, {
      ...req.body,
      mark_submitted: true,
    });
    res.status(201).json(out);
  } catch (err) {
    next(err);
  }
});

router.post('/projects/:id/deliverables', ...IT_DEV_GUARD, async (req, res, next) => {
  try {
    const db = await getDb();
    const project = await db.queryOne('SELECT * FROM it_projects WHERE id = ?', [req.params.id]);
    if (!project) return res.status(404).json({ error: 'IT Project not found.' });
    if (!canAccessDeveloperProject(req.user, project)) return denyTrackError(res);

    const body = req.body || {};
    if (!body.title?.trim()) return res.status(400).json({ error: 'Deliverable title is required.' });

    const out = await submitDeliverableAndSyncManager(db, project, req.user, body);
    res.status(201).json(out);
  } catch (err) {
    next(err);
  }
});

router.post('/projects/:id/maintenance', ...IT_DEV_GUARD, async (req, res, next) => {
  try {
    const db = await getDb();
    const project = await db.queryOne('SELECT * FROM it_projects WHERE id = ?', [req.params.id]);
    if (!project) return res.status(404).json({ error: 'IT Project not found.' });
    if (!canAccessDeveloperProject(req.user, project)) return denyTrackError(res);

    if (!req.body?.title?.trim()) return res.status(400).json({ error: 'Maintenance task title is required.' });
    const log = await createMaintenanceLogEntry(db, project, req.user, req.body);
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
    if (!(await canAccessItProjectId(db, req.user, existing.it_project_id))) return denyTrackError(res);

    const updated = await updateMaintenanceLogEntry(db, existing, req.body || {});
    res.json({ log: updated });
  } catch (err) {
    next(err);
  }
});

router.post('/projects/:id/milestones', ...IT_DEV_GUARD, async (req, res, next) => {
  try {
    const db = await getDb();
    const project = await db.queryOne('SELECT * FROM it_projects WHERE id = ?', [req.params.id]);
    if (!project) return res.status(404).json({ error: 'IT Project not found.' });
    if (!canAccessDeveloperProject(req.user, project)) return denyTrackError(res);

    const { title, phase = 'development', due_date: dueDate = null, split_from_requirements: splitFromReq = false } = req.body;
    const now = nowSql();

    if (splitFromReq) {
      const existingCountRow = await db.queryOne('SELECT COUNT(*) AS cnt FROM it_project_milestones WHERE it_project_id = ?', [project.id]);
      let order = Number(existingCountRow?.cnt || 0);
      const rawLines = String(project.total_requirements || '')
        .split(/[\n,;]+/)
        .map((s) => s.replace(/^[-*\d.)\s]+/, '').trim())
        .filter((s) => s.length >= 3);

      const created = [];
      for (const line of rawLines.slice(0, 25)) {
        order += 1;
        const ins = await db.execute(
          `INSERT INTO it_project_milestones (it_project_id, title, phase, status, sort_order, created_at)
           VALUES (?, ?, 'development', 'pending', ?, ?)`,
          [project.id, line.slice(0, 210), order, now]
        );
        created.push(await db.queryOne('SELECT * FROM it_project_milestones WHERE id = ?', [ins.insertId]));
      }
      await db.execute('UPDATE it_projects SET updated_at = ? WHERE id = ?', [now, project.id]);
      return res.status(201).json({ milestones: created });
    }

    if (!title?.trim()) return res.status(400).json({ error: 'Milestone title is required.' });

    const orderRow = await db.queryOne('SELECT COALESCE(MAX(sort_order), 0) AS max_ord FROM it_project_milestones WHERE it_project_id = ?', [project.id]);
    const nextOrder = Number(orderRow?.max_ord || 0) + 1;
    const ins = await db.execute(
      `INSERT INTO it_project_milestones (it_project_id, title, phase, status, due_date, sort_order, created_at)
       VALUES (?, ?, ?, 'pending', ?, ?, ?)`,
      [project.id, title.trim(), phase || 'development', dueDate || null, nextOrder, now]
    );
    await db.execute('UPDATE it_projects SET updated_at = ? WHERE id = ?', [now, project.id]);
    const milestone = await db.queryOne('SELECT * FROM it_project_milestones WHERE id = ?', [ins.insertId]);
    res.status(201).json({ milestone });
  } catch (err) {
    next(err);
  }
});

router.put('/milestones/:milestoneId', ...IT_DEV_GUARD, async (req, res, next) => {
  try {
    const db = await getDb();
    const existing = await db.queryOne('SELECT * FROM it_project_milestones WHERE id = ?', [req.params.milestoneId]);
    if (!existing) return res.status(404).json({ error: 'Milestone not found.' });
    if (!(await canAccessItProjectId(db, req.user, existing.it_project_id))) return denyTrackError(res);

    const safeStatus = req.body.status && VALID_MILESTONE_STATUSES.includes(req.body.status) ? req.body.status : existing.status;
    const now = nowSql();
    const completedAt = safeStatus === 'done' ? existing.completed_at || now : null;

    await db.execute(
      `UPDATE it_project_milestones SET title = ?, phase = ?, status = ?, due_date = ?, completed_at = ? WHERE id = ?`,
      [
        req.body.title?.trim() || existing.title,
        req.body.phase || existing.phase,
        safeStatus,
        req.body.due_date !== undefined ? (req.body.due_date || null) : existing.due_date,
        completedAt,
        existing.id,
      ]
    );
    await db.execute('UPDATE it_projects SET updated_at = ? WHERE id = ?', [now, existing.it_project_id]);
    const updated = await db.queryOne('SELECT * FROM it_project_milestones WHERE id = ?', [existing.id]);
    res.json({ milestone: updated });
  } catch (err) {
    next(err);
  }
});

router.delete('/milestones/:milestoneId', ...IT_DEV_GUARD, async (req, res, next) => {
  try {
    const db = await getDb();
    const existing = await db.queryOne('SELECT * FROM it_project_milestones WHERE id = ?', [req.params.milestoneId]);
    if (!existing) return res.status(404).json({ error: 'Milestone not found.' });
    if (!(await canAccessItProjectId(db, req.user, existing.it_project_id))) return denyTrackError(res);
    await db.execute('DELETE FROM it_project_milestones WHERE id = ?', [existing.id]);
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

router.post('/projects/:id/environments', ...IT_DEV_GUARD, async (req, res, next) => {
  try {
    const db = await getDb();
    const project = await db.queryOne('SELECT * FROM it_projects WHERE id = ?', [req.params.id]);
    if (!project) return res.status(404).json({ error: 'IT Project not found.' });
    if (!canAccessDeveloperProject(req.user, project)) return denyTrackError(res);

    if (!req.body?.label?.trim()) return res.status(400).json({ error: 'Environment label is required.' });
    const environment = await createEnvironmentEntry(db, project.id, req.body);
    res.status(201).json({ environment });
  } catch (err) {
    next(err);
  }
});

router.delete('/environments/:envId', ...IT_DEV_GUARD, async (req, res, next) => {
  try {
    const db = await getDb();
    const existing = await db.queryOne('SELECT * FROM it_project_environments WHERE id = ?', [req.params.envId]);
    if (!existing) return res.status(404).json({ error: 'Environment entry not found.' });
    if (!(await canAccessItProjectId(db, req.user, existing.it_project_id))) return denyTrackError(res);
    await db.execute('DELETE FROM it_project_environments WHERE id = ?', [existing.id]);
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
