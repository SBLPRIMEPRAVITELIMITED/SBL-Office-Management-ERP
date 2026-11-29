import { Router } from 'express';
import { getDb } from '../db/client.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import {
  confirmDirectClient,
  finalizeSalesLead,
  listTrackDevelopers,
  sendProjectToDeveloper,
} from '../services/salesFinalizationService.js';

const router = Router();
router.use(authenticate, requireRole('sales_executive', 'sales_manager'));

const CONFIRMED_PROJECTS_SQL = `
  SELECT p.*,
         l.lead_code, l.customer_name, l.phone_e164, l.email, l.requirements_summary AS lead_requirements,
         d.name AS division_name, d.code AS division_code,
         m.name AS model_name, m.code AS model_code,
         su.name AS sales_exec_name,
         du.name AS developer_name,
         ip.id AS it_project_id,
         ip.project_code AS it_project_code,
         ip.service_track AS it_service_track,
         ip.delivery_status AS it_delivery_status,
         ip.started_at AS it_started_at,
         ip.total_requirements AS it_total_requirements,
         ip.business_name AS it_business_name,
         ip.maintenance_plan AS it_maintenance_plan,
         ip.maintenance_status AS it_maintenance_status,
         ip.maintenance_amount AS it_maintenance_amount,
         ip.maintenance_start_date AS it_maintenance_start_date,
         ip.maintenance_renewal_date AS it_maintenance_renewal_date,
         idu.name AS assigned_dev_name
  FROM projects p
  LEFT JOIN leads l ON l.id = p.lead_id
  LEFT JOIN business_divisions d ON d.id = p.business_division_id
  LEFT JOIN business_models m ON m.id = l.business_model_id
  LEFT JOIN users su ON su.id = p.sales_executive_id
  LEFT JOIN users du ON du.id = p.developer_id
  LEFT JOIN it_projects ip ON ip.linked_project_id = p.id
  LEFT JOIN users idu ON idu.id = ip.assigned_developer_id
  ORDER BY p.confirmed_at DESC, p.id DESC
`;

router.get('/dashboard', async (req, res, next) => {
  try {
    const db = await getDb();
    const [pipelineLeads, overdueEscalations, projects, developers] = await Promise.all([
      db.query(
        `SELECT l.*, d.name AS division_name, d.code AS division_code, m.name AS model_name, m.code AS model_code,
                p.project_code AS confirmed_project_code, p.service_track AS confirmed_service_track,
                ip.project_code AS it_project_code, ip.delivery_status AS it_delivery_status,
                (SELECT q.final_amount FROM quotations q WHERE q.lead_id = l.id ORDER BY q.id DESC LIMIT 1) AS latest_quote_amount
         FROM leads l
         LEFT JOIN business_divisions d ON d.id = l.business_division_id
         LEFT JOIN business_models m ON m.id = l.business_model_id
         LEFT JOIN projects p ON p.lead_id = l.id
         LEFT JOIN it_projects ip ON ip.linked_project_id = p.id
         WHERE l.lead_status IN ('interested','highly_interested','developer_discussion_requested','developer_assigned','proposal_sent','negotiation','project_won','project_lost')
         ORDER BY l.updated_at DESC`
      ),
      db.query(
        `SELECT ct.*, l.lead_code, l.customer_name, u.name AS telecaller_name
         FROM calling_tasks ct
         INNER JOIN leads l ON l.id = ct.lead_id
         LEFT JOIN users u ON u.id = ct.assigned_telecaller_id
         WHERE ct.status = 'overdue' ORDER BY ct.due_at DESC`
      ),
      db.query(CONFIRMED_PROJECTS_SQL),
      listTrackDevelopers(db),
    ]);

    res.json({ pipeline_leads: pipelineLeads, overdue_escalations: overdueEscalations, projects, developers });
  } catch (err) {
    next(err);
  }
});

router.get('/leads/:id', async (req, res, next) => {
  try {
    const db = await getDb();
    const lead = await db.queryOne(
      `SELECT l.*, d.name AS division_name, d.code AS division_code, m.name AS model_name, m.code AS model_code
       FROM leads l
       LEFT JOIN business_divisions d ON d.id = l.business_division_id
       LEFT JOIN business_models m ON m.id = l.business_model_id
       WHERE l.id = ?`,
      [req.params.id]
    );
    if (!lead) return res.status(404).json({ error: 'Lead not found.' });

    const [callLogs, quotations, project, developers] = await Promise.all([
      db.query(
        `SELECT cl.*, u.name AS telecaller_name FROM call_logs cl
         LEFT JOIN users u ON u.id = cl.telecaller_id
         WHERE cl.lead_id = ? ORDER BY cl.created_at DESC`,
        [lead.id]
      ),
      db.query('SELECT * FROM quotations WHERE lead_id = ? ORDER BY id DESC', [lead.id]),
      db.queryOne('SELECT * FROM projects WHERE lead_id = ?', [lead.id]),
      listTrackDevelopers(db),
    ]);

    const itProject = project
      ? await db.queryOne(
          `SELECT ip.*, u.name AS assigned_dev_name
           FROM it_projects ip
           LEFT JOIN users u ON u.id = ip.assigned_developer_id
           WHERE ip.linked_project_id = ?`,
          [project.id]
        )
      : null;

    res.json({ lead, call_logs: callLogs, quotations, project, it_project: itProject, developers });
  } catch (err) {
    next(err);
  }
});

router.post('/leads/:id/finalize', async (req, res, next) => {
  try {
    const body = req.body || {};
    if (body.final_amount === undefined || !body.final_sales_status) {
      return res.status(422).json({ error: 'final_amount and final_sales_status are required.' });
    }
    const result = await finalizeSalesLead(Number(req.params.id), req.user, body);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

async function getConfirmClientsPayload(db) {
  const [projects, developers, divisions] = await Promise.all([
    db.query(CONFIRMED_PROJECTS_SQL),
    listTrackDevelopers(db),
    db.query('SELECT id, code, name FROM business_divisions WHERE is_active = 1 ORDER BY sort_order ASC'),
  ]);
  return { projects, developers, divisions };
}

router.get('/projects', async (req, res, next) => {
  try {
    const db = await getDb();
    res.json(await getConfirmClientsPayload(db));
  } catch (err) {
    next(err);
  }
});

router.get('/confirm-clients', async (req, res, next) => {
  try {
    const db = await getDb();
    res.json(await getConfirmClientsPayload(db));
  } catch (err) {
    next(err);
  }
});

router.post('/confirm-clients', async (req, res, next) => {
  try {
    const result = await confirmDirectClient(req.user, req.body || {});
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/projects/:id/send-to-developer', async (req, res, next) => {
  try {
    const result = await sendProjectToDeveloper(Number(req.params.id), req.user, req.body || {});
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
