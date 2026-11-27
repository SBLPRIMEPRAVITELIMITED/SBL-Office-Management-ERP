import { Router } from 'express';
import { getDb } from '../db/client.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { finalizeSalesLead } from '../services/salesFinalizationService.js';

const router = Router();
router.use(authenticate, requireRole('sales_executive', 'sales_manager'));

router.get('/dashboard', async (req, res, next) => {
  try {
    const db = await getDb();
    const [pipelineLeads, overdueEscalations, projects] = await Promise.all([
      db.query(
        `SELECT l.*, d.name AS division_name, m.name AS model_name,
                da.status AS dev_status, pr.proposed_price, pr.project_name
         FROM leads l
         LEFT JOIN business_divisions d ON d.id = l.business_division_id
         LEFT JOIN business_models m ON m.id = l.business_model_id
         LEFT JOIN developer_assignments da ON da.lead_id = l.id
         LEFT JOIN project_requirements pr ON pr.developer_assignment_id = da.id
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
      db.query(
        `SELECT p.*, l.customer_name, l.phone_e164, d.name AS division_name, su.name AS sales_exec_name, du.name AS developer_name
         FROM projects p
         LEFT JOIN leads l ON l.id = p.lead_id
         LEFT JOIN business_divisions d ON d.id = p.business_division_id
         LEFT JOIN users su ON su.id = p.sales_executive_id
         LEFT JOIN users du ON du.id = p.developer_id
         ORDER BY p.confirmed_at DESC`
      ),
    ]);

    res.json({ pipeline_leads: pipelineLeads, overdue_escalations: overdueEscalations, projects });
  } catch (err) {
    next(err);
  }
});

router.get('/leads/:id', async (req, res, next) => {
  try {
    const db = await getDb();
    const lead = await db.queryOne(
      `SELECT l.*, d.name AS division_name, m.name AS model_name
       FROM leads l
       LEFT JOIN business_divisions d ON d.id = l.business_division_id
       LEFT JOIN business_models m ON m.id = l.business_model_id
       WHERE l.id = ?`,
      [req.params.id]
    );
    if (!lead) return res.status(404).json({ error: 'Lead not found.' });

    const [devAssignment, requirement, quotations, project] = await Promise.all([
      db.queryOne('SELECT * FROM developer_assignments WHERE lead_id = ? ORDER BY id DESC LIMIT 1', [lead.id]),
      db.queryOne('SELECT * FROM project_requirements WHERE lead_id = ? ORDER BY id DESC LIMIT 1', [lead.id]),
      db.query('SELECT * FROM quotations WHERE lead_id = ? ORDER BY id DESC', [lead.id]),
      db.queryOne('SELECT * FROM projects WHERE lead_id = ?', [lead.id]),
    ]);

    res.json({ lead, developer_assignment: devAssignment, requirement, quotations, project });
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
    const quotation = await finalizeSalesLead(Number(req.params.id), req.user, body);
    res.json({ quotation });
  } catch (err) {
    next(err);
  }
});

router.get('/projects', async (req, res, next) => {
  try {
    const db = await getDb();
    const projects = await db.query(
      `SELECT p.*, l.customer_name, l.phone_e164, d.name AS division_name, su.name AS sales_exec_name, du.name AS developer_name
       FROM projects p
       LEFT JOIN leads l ON l.id = p.lead_id
       LEFT JOIN business_divisions d ON d.id = p.business_division_id
       LEFT JOIN users su ON su.id = p.sales_executive_id
       LEFT JOIN users du ON du.id = p.developer_id
       ORDER BY p.confirmed_at DESC`
    );
    res.json({ projects });
  } catch (err) {
    next(err);
  }
});

export default router;
