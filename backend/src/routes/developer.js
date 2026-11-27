import { Router } from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { getDb } from '../db/client.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import {
  addDeveloperDiscussion,
  DEVELOPER_STATUSES,
  submitRequirementsAndProposal,
  updateDeveloperStatus,
} from '../services/developerWorkflowService.js';

const uploadDir = path.resolve('storage/uploads');
fs.mkdirSync(uploadDir, { recursive: true });
const upload = multer({ dest: uploadDir, limits: { fileSize: 10 * 1024 * 1024 } });

const router = Router();
router.use(authenticate, requireRole('developer', 'sales_manager'));

router.get('/assignments', async (req, res, next) => {
  try {
    const db = await getDb();
    const isMgr = req.user.hasAnyRole(['ceo', 'sales_manager']);
    const conds = [];
    const params = [];

    if (!isMgr) {
      conds.push('(da.developer_id = ? OR da.developer_id IS NULL)');
      params.push(req.user.id);
    }
    if (req.query.status) {
      conds.push('da.status = ?');
      params.push(String(req.query.status));
    }

    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const assignments = await db.query(
      `SELECT da.*, l.lead_code, l.customer_name, l.phone_e164, l.expected_budget_range, l.expected_budget_amount,
              d.name AS division_name, m.name AS model_name, u.name AS developer_name,
              pr.proposed_price, pr.project_name
       FROM developer_assignments da
       INNER JOIN leads l ON l.id = da.lead_id
       LEFT JOIN business_divisions d ON d.id = l.business_division_id
       LEFT JOIN business_models m ON m.id = l.business_model_id
       LEFT JOIN users u ON u.id = da.developer_id
       LEFT JOIN project_requirements pr ON pr.developer_assignment_id = da.id
       ${where}
       ORDER BY da.id DESC`,
      params
    );

    res.json({ assignments, statuses: DEVELOPER_STATUSES });
  } catch (err) {
    next(err);
  }
});

router.get('/assignments/:id', async (req, res, next) => {
  try {
    const db = await getDb();
    const assignment = await db.queryOne(
      `SELECT da.*, u.name AS developer_name FROM developer_assignments da
       LEFT JOIN users u ON u.id = da.developer_id WHERE da.id = ?`,
      [req.params.id]
    );
    if (!assignment) return res.status(404).json({ error: 'Developer assignment not found.' });

    const [lead, whatsappMessages, callLogs, discussions, requirement] = await Promise.all([
      db.queryOne(
        `SELECT l.*, d.name AS division_name, m.name AS model_name, s.name AS source_name, c.name AS campaign_name
         FROM leads l
         LEFT JOIN business_divisions d ON d.id = l.business_division_id
         LEFT JOIN business_models m ON m.id = l.business_model_id
         LEFT JOIN lead_sources s ON s.id = l.lead_source_id
         LEFT JOIN campaigns c ON c.id = l.campaign_id
         WHERE l.id = ?`,
        [assignment.lead_id]
      ),
      db.query('SELECT * FROM whatsapp_messages WHERE lead_id = ? ORDER BY sent_at ASC', [assignment.lead_id]),
      db.query(
        `SELECT cl.*, u.name AS telecaller_name FROM call_logs cl
         LEFT JOIN users u ON u.id = cl.telecaller_id
         WHERE cl.lead_id = ? ORDER BY cl.created_at DESC`,
        [assignment.lead_id]
      ),
      db.query(
        `SELECT dd.*, u.name AS developer_name FROM developer_discussions dd
         LEFT JOIN users u ON u.id = dd.developer_id
         WHERE dd.developer_assignment_id = ? ORDER BY dd.discussed_at DESC`,
        [assignment.id]
      ),
      db.queryOne('SELECT * FROM project_requirements WHERE developer_assignment_id = ?', [assignment.id]),
    ]);

    res.json({ assignment, lead, whatsapp_messages: whatsappMessages, call_logs: callLogs, discussions, requirement, statuses: DEVELOPER_STATUSES });
  } catch (err) {
    next(err);
  }
});

router.post('/assignments/:id/status', async (req, res, next) => {
  try {
    const updated = await updateDeveloperStatus(Number(req.params.id), req.body.status, req.user);
    res.json({ assignment: updated });
  } catch (err) {
    next(err);
  }
});

router.post('/assignments/:id/discussions', async (req, res, next) => {
  try {
    if (!req.body?.summary) {
      return res.status(422).json({ error: 'Discussion summary is required.' });
    }
    const discussion = await addDeveloperDiscussion(Number(req.params.id), req.user, req.body);
    res.status(201).json({ discussion });
  } catch (err) {
    next(err);
  }
});

router.post('/assignments/:id/requirements', upload.single('proposal_document'), async (req, res, next) => {
  try {
    const body = req.body || {};
    if (!body.project_name || !body.project_description || !body.proposed_price) {
      return res.status(422).json({ error: 'project_name, project_description, and proposed_price are required.' });
    }
    const requirement = await submitRequirementsAndProposal(Number(req.params.id), req.user, body, req.file);
    res.json({ requirement });
  } catch (err) {
    next(err);
  }
});

export default router;
