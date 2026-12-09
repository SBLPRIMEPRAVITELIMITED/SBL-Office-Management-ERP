import { Router } from 'express';
import multer from 'multer';
import fs from 'node:fs';
import { STORAGE_UPLOADS_DIR } from '../config/paths.js';
import { getDb } from '../db/client.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { completeCallTask, processOverdueCallingTasks, startCallTask } from '../services/callingSlaService.js';

const uploadDir = STORAGE_UPLOADS_DIR;
fs.mkdirSync(uploadDir, { recursive: true });
const upload = multer({ dest: uploadDir, limits: { fileSize: 20 * 1024 * 1024 } });

const router = Router();
router.use(authenticate, requireRole('sales_telecaller', 'sales_manager'));

router.get('/dashboard', async (req, res, next) => {
  try {
    const db = await getDb();
    const isMgr = req.user.hasAnyRole(['ceo', 'sales_manager']);
    const filterSql = isMgr ? '' : 'AND ct.assigned_telecaller_id = ?';
    const leadFilterSql = isMgr ? '' : 'AND l.assigned_telecaller_id = ?';
    const params = isMgr ? [] : [req.user.id];

    const [dueWithin10Min, overdueCalls, completedCalls, callbackLeads, interestedLeads, allLeads] = await Promise.all([
      db.query(
        `SELECT ct.*, l.lead_code, l.customer_name, l.phone_e164, l.expected_budget_range, l.expected_budget_amount,
                d.name AS division_name, m.name AS model_name, s.name AS source_name, u.name AS telecaller_name
         FROM calling_tasks ct
         INNER JOIN leads l ON l.id = ct.lead_id
         LEFT JOIN business_divisions d ON d.id = l.business_division_id
         LEFT JOIN business_models m ON m.id = l.business_model_id
         LEFT JOIN lead_sources s ON s.id = l.lead_source_id
         LEFT JOIN users u ON u.id = ct.assigned_telecaller_id
         WHERE ct.status IN ('pending', 'in_progress') AND ct.is_overdue = 0 AND COALESCE(l.service_track, '') != 'dsa_loan' ${filterSql}
         ORDER BY ct.due_at ASC`,
        params
      ),
      db.query(
        `SELECT ct.*, l.lead_code, l.customer_name, l.phone_e164, d.name AS division_name, m.name AS model_name, u.name AS telecaller_name
         FROM calling_tasks ct
         INNER JOIN leads l ON l.id = ct.lead_id
         LEFT JOIN business_divisions d ON d.id = l.business_division_id
         LEFT JOIN business_models m ON m.id = l.business_model_id
         LEFT JOIN users u ON u.id = ct.assigned_telecaller_id
         WHERE ct.status = 'overdue' AND COALESCE(l.service_track, '') != 'dsa_loan' ${filterSql}
         ORDER BY ct.due_at ASC`,
        params
      ),
      db.query(
        `SELECT ct.*, l.lead_code, l.customer_name FROM calling_tasks ct
         INNER JOIN leads l ON l.id = ct.lead_id
         WHERE ct.status = 'completed' AND COALESCE(l.service_track, '') != 'dsa_loan' ${filterSql}
         ORDER BY ct.call_completed_at DESC LIMIT 25`,
        params
      ),
      db.query(
        `SELECT l.*, d.name AS division_name FROM leads l
         LEFT JOIN business_divisions d ON d.id = l.business_division_id
         WHERE l.lead_status = 'callback_required' AND COALESCE(l.service_track, '') != 'dsa_loan' ${leadFilterSql}
         ORDER BY l.updated_at DESC LIMIT 15`,
        params
      ),
      db.query(
        `SELECT l.*, d.name AS division_name FROM leads l
         LEFT JOIN business_divisions d ON d.id = l.business_division_id
         WHERE l.lead_status IN ('interested', 'highly_interested', 'developer_discussion_requested') AND COALESCE(l.service_track, '') != 'dsa_loan' ${leadFilterSql}
         ORDER BY l.updated_at DESC LIMIT 15`,
        params
      ),
      db.query(
        `SELECT l.lead_status, COUNT(*) AS cnt FROM leads l WHERE COALESCE(l.service_track, '') != 'dsa_loan' ${leadFilterSql} GROUP BY l.lead_status`,
        params
      ),
    ]);

    const statusMap = Object.fromEntries(allLeads.map((r) => [r.lead_status, Number(r.cnt)]));
    const counts = {
      new_leads: (statusMap.new || 0) + (statusMap.whatsapp_qualified || 0),
      pending_calls: dueWithin10Min.length,
      overdue_calls: overdueCalls.length,
      completed_calls: completedCalls.length,
      interested: (statusMap.interested || 0) + (statusMap.highly_interested || 0) + (statusMap.developer_discussion_requested || 0),
      not_interested: statusMap.not_interested || 0,
      callbacks: statusMap.callback_required || 0,
    };

    res.json({ due_within_10min: dueWithin10Min, overdue_calls: overdueCalls, completed_calls: completedCalls, callback_leads: callbackLeads, interested_leads: interestedLeads, counts });
  } catch (err) {
    next(err);
  }
});

router.get('/leads/:id', async (req, res, next) => {
  try {
    const db = await getDb();
    const lead = await db.queryOne(
      `SELECT l.*, d.name AS division_name, d.requires_developer_option, m.name AS model_name,
              s.name AS source_name, c.name AS campaign_name
       FROM leads l
       LEFT JOIN business_divisions d ON d.id = l.business_division_id
       LEFT JOIN business_models m ON m.id = l.business_model_id
       LEFT JOIN lead_sources s ON s.id = l.lead_source_id
       LEFT JOIN campaigns c ON c.id = l.campaign_id
       WHERE l.id = ?`,
      [req.params.id]
    );
    if (!lead || lead.service_track === 'dsa_loan') return res.status(404).json({ error: 'Lead not found.' });

    const [whatsappMessages, activeTask, callLogs] = await Promise.all([
      db.query('SELECT * FROM whatsapp_messages WHERE lead_id = ? ORDER BY sent_at ASC', [lead.id]),
      db.queryOne("SELECT * FROM calling_tasks WHERE lead_id = ? ORDER BY CASE WHEN status = 'completed' THEN 1 ELSE 0 END, id DESC LIMIT 1", [lead.id]),
      db.query(
        `SELECT cl.*, u.name AS telecaller_name FROM call_logs cl
         LEFT JOIN users u ON u.id = cl.telecaller_id
         WHERE cl.lead_id = ? ORDER BY cl.created_at DESC`,
        [lead.id]
      ),
    ]);

    res.json({
      lead,
      whatsapp_messages: whatsappMessages,
      active_task: activeTask,
      call_logs: callLogs,
      click_to_call_uri: `tel:${String(lead.phone_e164).replace(/[^+\d]/g, '')}`,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/tasks/:id/start', async (req, res, next) => {
  try {
    const task = await startCallTask(Number(req.params.id), req.user);
    res.json({ task });
  } catch (err) {
    next(err);
  }
});

router.post('/tasks/:id/complete', upload.single('recording_file'), async (req, res, next) => {
  try {
    const body = req.body || {};
    if (!body.outcome) {
      return res.status(422).json({ error: 'Call outcome is required.' });
    }
    const callLog = await completeCallTask(Number(req.params.id), req.user, {
      ...body,
      recording_path: req.file?.filename || null,
    });
    res.json({ call_log: callLog });
  } catch (err) {
    next(err);
  }
});

router.post('/sla/check', async (req, res, next) => {
  try {
    const escalated = await processOverdueCallingTasks();
    res.json({ escalated });
  } catch (err) {
    next(err);
  }
});

export default router;
