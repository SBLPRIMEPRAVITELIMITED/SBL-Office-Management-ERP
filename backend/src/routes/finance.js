import { Router } from 'express';
import { getDb } from '../db/client.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { logLeadActivity } from '../services/auditLogger.js';
import { nowSql } from '../utils/crypto.js';

const router = Router();
router.use(authenticate, requireRole('finance_employee'));

router.get('/dashboard', async (req, res, next) => {
  try {
    const db = await getDb();
    const [projects, payments, spendRow] = await Promise.all([
      db.query('SELECT * FROM projects ORDER BY confirmed_at DESC'),
      db.query(
        `SELECT pay.*, p.project_code, u.name AS recorder_name
         FROM payments pay
         LEFT JOIN projects p ON p.id = pay.project_id
         LEFT JOIN users u ON u.id = pay.recorded_by_user_id
         ORDER BY pay.paid_at DESC LIMIT 30`
      ),
      db.queryOne('SELECT COALESCE(SUM(spend), 0) AS total FROM campaigns'),
    ]);

    const confirmedRevenue = projects.reduce((acc, p) => acc + Number(p.confirmed_amount || 0), 0);
    const receivedPayments = payments.filter((p) => p.status === 'verified').reduce((acc, p) => acc + Number(p.amount || 0), 0);

    res.json({
      projects,
      payments,
      totals: {
        confirmed_revenue: confirmedRevenue,
        received_payments: receivedPayments,
        pending_receivables: Math.max(0, confirmedRevenue - receivedPayments),
        marketing_spend: Number(spendRow.total || 0),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/payments', async (req, res, next) => {
  try {
    const db = await getDb();
    const { project_id, payment_type, amount, payment_method, reference_number, notes } = req.body || {};
    const project = await db.queryOne('SELECT * FROM projects WHERE id = ?', [project_id]);
    if (!project) return res.status(404).json({ error: 'Project not found.' });

    const ins = await db.execute(
      `INSERT INTO payments (project_id, lead_id, recorded_by_user_id, payment_type, amount, currency, payment_method, reference_number, status, paid_at, notes)
       VALUES (?, ?, ?, ?, ?, 'INR', ?, ?, 'verified', ?, ?)`,
      [project.id, project.lead_id, req.user.id, payment_type || 'advance', Number(amount), payment_method || 'UPI / NEFT', reference_number || null, nowSql(), notes || null]
    );

    const totalPaid = await db.queryOne("SELECT COALESCE(SUM(amount), 0) AS total FROM payments WHERE project_id = ? AND status = 'verified'", [project.id]);
    const nextPayStatus = Number(totalPaid.total) >= Number(project.confirmed_amount) ? 'paid' : 'partial';
    await db.execute('UPDATE projects SET advance_payment_status = ? WHERE id = ?', [nextPayStatus, project.id]);

    await logLeadActivity({
      leadId: project.lead_id,
      actorUserId: req.user.id,
      type: 'payment_recorded',
      title: `Payment recorded: ₹${Number(amount).toLocaleString('en-IN')}`,
      description: `Type: ${payment_type || 'advance'} (${payment_method || 'UPI / NEFT'})`,
    });

    res.status(201).json({ payment_id: ins.insertId, advance_payment_status: nextPayStatus });
  } catch (err) {
    next(err);
  }
});

export default router;
