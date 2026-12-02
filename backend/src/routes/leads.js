import { Router } from 'express';
import { getDb } from '../db/client.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { createTenMinuteTask } from '../services/callingSlaService.js';
import { captureLead } from '../services/leadCaptureService.js';
import { nowSql } from '../utils/crypto.js';
import {
  denyTrackError,
  getAllowedSalesTracksForUser,
  inferLeadServiceTrack,
} from '../utils/trackAccess.js';

const router = Router();
const LEADS_GUARD = [
  authenticate,
  requireRole(
    'digital_marketing_manager',
    'digital_marketing_employee',
    'sales_manager',
    'sales_telecaller',
    'sales_executive',
    'web_sales',
    'app_sales',
    'ai_agent_sales',
    'finance_employee'
  ),
];

const UNRESTRICTED_LEADS_ROLES = [
  'digital_marketing_manager',
  'digital_marketing_employee',
  'sales_manager',
  'sales_telecaller',
  'sales_executive',
  'finance_employee',
];

function getRestrictedLeadTracks(user) {
  if (!user || user.isCeo) return null;
  const slugs = (user.roles || []).map((r) => r.slug);
  if (UNRESTRICTED_LEADS_ROLES.some((r) => slugs.includes(r))) return null;
  return getAllowedSalesTracksForUser(user);
}

router.get('/leads', ...LEADS_GUARD, async (req, res, next) => {
  try {
    const db = await getDb();
    const restrictedTracks = getRestrictedLeadTracks(req.user);
    const conditions = ["COALESCE(l.service_track, '') != 'dsa_loan'"];
    const params = [];

    if (restrictedTracks !== null) {
      if (restrictedTracks.length === 0) return res.json({ leads: [], divisions: [], models: [], sources: [], campaigns: [] });
      if (req.query.track && !restrictedTracks.includes(String(req.query.track))) {
        return denyTrackError(res, 'You are not authorized to view leads for another sales project role.');
      }
      conditions.push(`COALESCE(p.service_track, ip.service_track, l.service_track) IN (${restrictedTracks.map(() => '?').join(',')})`);
      params.push(...restrictedTracks);
    }

    if (req.query.q) {
      const term = `%${String(req.query.q).trim()}%`;
      conditions.push('(l.lead_code LIKE ? OR l.customer_name LIKE ? OR l.phone_e164 LIKE ? OR l.email LIKE ?)');
      params.push(term, term, term, term);
    }
    if (req.query.division_id) {
      conditions.push('l.business_division_id = ?');
      params.push(Number(req.query.division_id));
    }
    if (req.query.source_id) {
      conditions.push('l.lead_source_id = ?');
      params.push(Number(req.query.source_id));
    }
    if (req.query.status) {
      conditions.push('l.lead_status = ?');
      params.push(String(req.query.status));
    }
    if (req.query.dev_only === '1' || req.query.dev_only === 'true') {
      conditions.push('l.developer_discussion_required = 1');
    }
    if (req.query.track) {
      conditions.push('COALESCE(p.service_track, ip.service_track, l.service_track) = ?');
      params.push(String(req.query.track));
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const leads = await db.query(
      `SELECT l.*, d.name AS division_name, m.name AS model_name, s.name AS source_name, s.code AS source_code,
              c.name AS campaign_name, c.platform AS campaign_platform,
              tu.name AS telecaller_name, su.name AS sales_exec_name, du.name AS developer_name,
              p.project_code AS confirmed_project_code, p.service_track AS confirmed_service_track,
              COALESCE(p.service_track, ip.service_track, l.service_track) AS resolved_service_track,
              ip.project_code AS it_project_code, ip.delivery_status AS it_delivery_status
       FROM leads l
       LEFT JOIN business_divisions d ON d.id = l.business_division_id
       LEFT JOIN business_models m ON m.id = l.business_model_id
       LEFT JOIN lead_sources s ON s.id = l.lead_source_id
       LEFT JOIN campaigns c ON c.id = l.campaign_id
       LEFT JOIN users tu ON tu.id = l.assigned_telecaller_id
       LEFT JOIN users su ON su.id = l.assigned_sales_exec_id
       LEFT JOIN users du ON du.id = l.assigned_developer_id
       LEFT JOIN projects p ON p.lead_id = l.id
       LEFT JOIN it_projects ip ON ip.linked_project_id = p.id
       ${whereClause}
       ORDER BY l.enquired_at DESC LIMIT 100`,
      params
    );

    const [divisions, models, sources, campaigns] = await Promise.all([
      db.query('SELECT * FROM business_divisions WHERE is_active = 1 ORDER BY sort_order ASC'),
      db.query('SELECT * FROM business_models WHERE is_active = 1 ORDER BY sort_order ASC'),
      db.query('SELECT * FROM lead_sources WHERE is_active = 1'),
      db.query('SELECT id, name, platform FROM campaigns ORDER BY name ASC'),
    ]);

    res.json({ leads, divisions, models, sources, campaigns });
  } catch (err) {
    next(err);
  }
});

router.post('/leads', ...LEADS_GUARD, async (req, res, next) => {
  try {
    const restrictedTracks = getRestrictedLeadTracks(req.user);
    const body = { ...(req.body || {}) };
    if (!body.customer_name || !body.phone || !body.business_division_id) {
      return res.status(422).json({ error: 'customer_name, phone, and business_division_id are required.' });
    }

    if (restrictedTracks !== null) {
      const targetTrack = body.service_track || inferLeadServiceTrack({ requirementsSummary: body.requirements_summary }) || restrictedTracks[0];
      if (!restrictedTracks.includes(targetTrack)) {
        return denyTrackError(res, 'You can only capture leads for your assigned sales project role.');
      }
      body.service_track = targetTrack;
    }

    const triggerSla = Boolean(body.trigger_10min_sla);
    const result = await captureLead({
      ...body,
      source_code: body.source_code || 'manual',
      qualification_status: triggerSla ? 'qualified' : 'new',
      qualified_at: triggerSla ? nowSql() : null,
      ip_address: req.ip,
    });

    if (triggerSla) {
      await createTenMinuteTask(result.lead);
    }

    res.status(result.created ? 201 : 200).json({
      lead: result.lead,
      created: result.created,
      message: result.created
        ? `Lead ${result.lead.lead_code} created successfully.`
        : `Existing active lead ${result.lead.lead_code} matched and updated (duplicate prevented).`,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/leads/:id', ...LEADS_GUARD, async (req, res, next) => {
  try {
    const db = await getDb();
    const restrictedTracks = getRestrictedLeadTracks(req.user);
    const lead = await db.queryOne(
      `SELECT l.*, d.name AS division_name, d.requires_developer_option, m.name AS model_name,
              s.name AS source_name, c.name AS campaign_name,
              tu.name AS telecaller_name, su.name AS sales_exec_name, du.name AS developer_name
       FROM leads l
       LEFT JOIN business_divisions d ON d.id = l.business_division_id
       LEFT JOIN business_models m ON m.id = l.business_model_id
       LEFT JOIN lead_sources s ON s.id = l.lead_source_id
       LEFT JOIN campaigns c ON c.id = l.campaign_id
       LEFT JOIN users tu ON tu.id = l.assigned_telecaller_id
       LEFT JOIN users su ON su.id = l.assigned_sales_exec_id
       LEFT JOIN users du ON du.id = l.assigned_developer_id
       WHERE l.id = ?`,
      [req.params.id]
    );
    if (!lead) return res.status(404).json({ error: 'Lead not found.' });

    const [activities, whatsappMessages, callingTasks, callLogs, devAssignment, quotations, project] = await Promise.all([
      db.query(
        `SELECT la.*, u.name AS actor_name FROM lead_activities la
         LEFT JOIN users u ON u.id = la.actor_user_id
         WHERE la.lead_id = ? ORDER BY la.occurred_at DESC`,
        [lead.id]
      ),
      db.query('SELECT * FROM whatsapp_messages WHERE lead_id = ? ORDER BY sent_at ASC', [lead.id]),
      db.query('SELECT * FROM calling_tasks WHERE lead_id = ? ORDER BY id DESC', [lead.id]),
      db.query(
        `SELECT cl.*, u.name AS telecaller_name FROM call_logs cl
         LEFT JOIN users u ON u.id = cl.telecaller_id
         WHERE cl.lead_id = ? ORDER BY cl.created_at DESC`,
        [lead.id]
      ),
      db.queryOne('SELECT * FROM developer_assignments WHERE lead_id = ? ORDER BY id DESC LIMIT 1', [lead.id]),
      db.query(
        `SELECT q.*, u.name AS sales_exec_name FROM quotations q
         LEFT JOIN users u ON u.id = q.sales_executive_id
         WHERE q.lead_id = ? ORDER BY q.id DESC`,
        [lead.id]
      ),
      db.queryOne(
        `SELECT p.*, ip.id AS it_project_id, ip.project_code AS it_project_code,
                ip.service_track AS it_service_track, ip.delivery_status AS it_delivery_status,
                du.name AS assigned_dev_name
         FROM projects p
         LEFT JOIN it_projects ip ON ip.linked_project_id = p.id
         LEFT JOIN users du ON du.id = COALESCE(ip.assigned_developer_id, p.developer_id)
         WHERE p.lead_id = ?`,
        [lead.id]
      ),
    ]);

    if (restrictedTracks !== null) {
      const resolvedTrack = project?.it_service_track || project?.service_track || lead.service_track || null;
      if (!resolvedTrack || !restrictedTracks.includes(resolvedTrack)) {
        return denyTrackError(res, 'You are not authorized to access leads belonging to another sales role.');
      }
    }

    let devDetails = null;
    if (devAssignment) {
      const [discussions, requirement] = await Promise.all([
        db.query(
          `SELECT dd.*, u.name AS developer_name FROM developer_discussions dd
           LEFT JOIN users u ON u.id = dd.developer_id
           WHERE dd.developer_assignment_id = ? ORDER BY dd.discussed_at DESC`,
          [devAssignment.id]
        ),
        db.queryOne('SELECT * FROM project_requirements WHERE developer_assignment_id = ?', [devAssignment.id]),
      ]);
      devDetails = { ...devAssignment, discussions, requirement };
    }

    res.json({
      lead,
      activities,
      whatsapp_messages: whatsappMessages,
      calling_tasks: callingTasks,
      call_logs: callLogs,
      developer_assignment: devDetails,
      quotations,
      project,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
