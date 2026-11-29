import { Router } from 'express';
import { getDb, withTransaction } from '../db/client.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { logLeadActivity, notifyRole, notifyUser } from '../services/auditLogger.js';
import { captureLead } from '../services/leadCaptureService.js';
import { nowSql } from '../utils/crypto.js';

const router = Router();
router.use(authenticate, requireRole('manager', 'sales_manager', 'finance_employee'));

async function recordClosurePaymentAndFinalize(
  tx,
  { project, itProject = null, actor, paymentAmount, confirmedAmountOverride = null, paymentMethod, paymentType, referenceNumber, notes, markFullyClosed = true }
) {
  const now = nowSql();
  const targetConfirmed = confirmedAmountOverride !== null && confirmedAmountOverride !== undefined && confirmedAmountOverride !== ''
    ? Number(confirmedAmountOverride)
    : Number(project.confirmed_amount || 0);

  if (confirmedAmountOverride !== null && confirmedAmountOverride !== undefined && confirmedAmountOverride !== '') {
    await tx.execute('UPDATE projects SET confirmed_amount = ? WHERE id = ?', [targetConfirmed, project.id]);
  }

  const payAmt = Number(paymentAmount || 0);
  if (payAmt > 0) {
    await tx.execute(
      `INSERT INTO payments
       (project_id, lead_id, recorded_by_user_id, payment_type, amount, currency, payment_method, reference_number, status, paid_at, notes)
       VALUES (?, ?, ?, ?, ?, 'INR', ?, ?, 'verified', ?, ?)`,
      [
        project.id,
        project.lead_id,
        actor.id,
        paymentType || 'final',
        payAmt,
        paymentMethod || 'UPI / NEFT',
        referenceNumber || null,
        now,
        notes || 'Deal closed from Manager Dashboard',
      ]
    );
  }

  const paidRow = await tx.queryOne(
    "SELECT COALESCE(SUM(amount), 0) AS total FROM payments WHERE project_id = ? AND status = 'verified'",
    [project.id]
  );
  const totalPaid = Number(paidRow?.total || 0);
  const isClosedPaid = Boolean(markFullyClosed) || (targetConfirmed > 0 && totalPaid >= targetConfirmed);
  const nextPayStatus = isClosedPaid ? 'paid' : totalPaid > 0 ? 'partial' : project.advance_payment_status;

  await tx.execute(
    `UPDATE projects
     SET advance_payment_status = ?, handover_status = 'completed', handed_over_at = COALESCE(handed_over_at, ?)
     WHERE id = ?`,
    [nextPayStatus, now, project.id]
  );

  if (itProject) {
    const nextDevStatus = isClosedPaid && itProject.delivery_status === 'submitted_delivered'
      ? (itProject.maintenance_status === 'active' ? 'maintenance_active' : 'completed')
      : itProject.delivery_status;
    await tx.execute(
      `UPDATE it_projects
       SET delivery_status = ?, confirmed_amount = COALESCE(?, confirmed_amount), updated_at = ?
       WHERE id = ?`,
      [nextDevStatus, targetConfirmed || null, now, itProject.id]
    );
  }

  if (project.lead_id) {
    await logLeadActivity(
      {
        leadId: project.lead_id,
        actorUserId: actor.id,
        type: 'deal_money_closed',
        title: `Deal money ${isClosedPaid ? 'closed' : 'payment recorded'}: ${project.project_code}`,
        description: `Collected ₹${payAmt.toLocaleString('en-IN')} (Total paid: ₹${totalPaid.toLocaleString('en-IN')}).${notes ? ` ${notes}` : ''}`,
        metadata: { project_id: project.id, it_project_id: itProject?.id || null, payment_amount: payAmt, total_paid: totalPaid },
      },
      tx
    );
  }

  await tx.execute(
    `INSERT INTO audit_logs (user_id, action, auditable_type, auditable_id, new_values_json)
     VALUES (?, 'project.deal_closed', 'project', ?, ?)`,
    [
      actor.id,
      project.id,
      JSON.stringify({
        project_code: project.project_code,
        payment_amount: payAmt,
        total_paid: totalPaid,
        advance_payment_status: nextPayStatus,
      }),
    ]
  );

  await notifyRole(
    'ceo',
    {
      category: 'deal_closed',
      title: `Deal Money Closed: ${itProject?.business_name || project.project_name}`,
      message: `${project.project_code} closed by ${actor.name} · Collected ₹${payAmt.toLocaleString('en-IN')} (Total ₹${totalPaid.toLocaleString('en-IN')}).`,
      actionUrl: '/manager',
      meta: { project_id: project.id, it_project_id: itProject?.id || null },
    },
    tx
  );

  if (itProject?.assigned_developer_id) {
    await notifyUser(
      {
        userId: itProject.assigned_developer_id,
        category: 'deal_closed',
        title: `Deal Closed by Manager: ${itProject.business_name}`,
        message: `${itProject.project_code} deal money settled by ${actor.name}.`,
        actionUrl: `/it-developers/projects/${itProject.id}`,
        meta: { it_project_id: itProject.id, project_id: project.id },
      },
      tx
    );
  }

  const [updatedProject, updatedItProject] = await Promise.all([
    tx.queryOne('SELECT * FROM projects WHERE id = ?', [project.id]),
    itProject ? tx.queryOne('SELECT * FROM it_projects WHERE id = ?', [itProject.id]) : null,
  ]);

  return {
    project: updatedProject,
    it_project: updatedItProject,
    total_paid: totalPaid,
    advance_payment_status: nextPayStatus,
  };
}

router.get('/dashboard', async (req, res, next) => {
  try {
    const db = await getDb();
    const track = req.query.track ? String(req.query.track) : '';

    const trackCond = track ? 'AND p.service_track = ?' : '';
    const trackParams = track ? [track] : [];

    const [submittedProjects, activeDevProjects, nonItDeals, recentPayments] = await Promise.all([
      db.query(
        `SELECT p.*,
                du.name AS developer_name,
                sp.id AS sales_project_id,
                sp.project_code AS sales_project_code,
                sp.lead_id,
                COALESCE(sp.confirmed_amount, p.confirmed_amount, 0) AS deal_amount,
                COALESCE(sp.advance_payment_status, 'unpaid') AS payment_status,
                sp.handover_status AS sales_handover_status,
                COALESCE(cu.name, su.name, c.name) AS sales_owner_name,
                l.lead_code,
                bd.name AS division_name,
                COALESCE((SELECT SUM(pay.amount) FROM payments pay WHERE pay.project_id = sp.id AND pay.status = 'verified'), 0) AS paid_amount,
                (SELECT d.title FROM it_project_deliverables d WHERE d.it_project_id = p.id ORDER BY d.submitted_at DESC, d.id DESC LIMIT 1) AS latest_deliverable_title,
                (SELECT d.deliverable_type FROM it_project_deliverables d WHERE d.it_project_id = p.id ORDER BY d.submitted_at DESC, d.id DESC LIMIT 1) AS latest_deliverable_type,
                (SELECT d.artifact_url FROM it_project_deliverables d WHERE d.it_project_id = p.id ORDER BY d.submitted_at DESC, d.id DESC LIMIT 1) AS latest_deliverable_url,
                (SELECT d.notes FROM it_project_deliverables d WHERE d.it_project_id = p.id ORDER BY d.submitted_at DESC, d.id DESC LIMIT 1) AS latest_deliverable_notes,
                (SELECT u2.name FROM it_project_deliverables d LEFT JOIN users u2 ON u2.id = d.submitted_by_user_id WHERE d.it_project_id = p.id ORDER BY d.submitted_at DESC, d.id DESC LIMIT 1) AS submitted_by_name
         FROM it_projects p
         LEFT JOIN users du ON du.id = p.assigned_developer_id
         LEFT JOIN projects sp ON sp.id = p.linked_project_id
         LEFT JOIN leads l ON l.id = sp.lead_id
         LEFT JOIN business_divisions bd ON bd.id = sp.business_division_id
         LEFT JOIN users cu ON cu.id = p.confirmed_by_user_id
         LEFT JOIN users su ON su.id = sp.sales_executive_id
         LEFT JOIN users c ON c.id = p.created_by_user_id
         WHERE (
           p.delivery_status IN ('submitted_delivered', 'maintenance_active', 'completed')
           OR p.submitted_at IS NOT NULL
           OR EXISTS (SELECT 1 FROM it_project_deliverables d WHERE d.it_project_id = p.id)
         )
         ${trackCond}
         ORDER BY CASE WHEN COALESCE(sp.advance_payment_status, 'unpaid') != 'paid' THEN 0 ELSE 1 END ASC,
                  COALESCE(p.submitted_at, p.updated_at) DESC, p.id DESC`,
        trackParams
      ),
      db.query(
        `SELECT p.*,
                du.name AS developer_name,
                sp.project_code AS sales_project_code,
                COALESCE(sp.confirmed_amount, p.confirmed_amount, 0) AS deal_amount,
                COALESCE(sp.advance_payment_status, 'unpaid') AS payment_status,
                COALESCE(cu.name, su.name, c.name) AS sales_owner_name
         FROM it_projects p
         LEFT JOIN users du ON du.id = p.assigned_developer_id
         LEFT JOIN projects sp ON sp.id = p.linked_project_id
         LEFT JOIN users cu ON cu.id = p.confirmed_by_user_id
         LEFT JOIN users su ON su.id = sp.sales_executive_id
         LEFT JOIN users c ON c.id = p.created_by_user_id
         WHERE p.delivery_status NOT IN ('submitted_delivered', 'maintenance_active', 'completed')
           AND p.submitted_at IS NULL
         ${trackCond}
         ORDER BY p.updated_at DESC, p.id DESC`,
        trackParams
      ),
      db.query(
        `SELECT sp.*,
                l.lead_code, l.customer_name, l.phone_e164,
                bd.name AS division_name,
                su.name AS sales_owner_name,
                COALESCE((SELECT SUM(pay.amount) FROM payments pay WHERE pay.project_id = sp.id AND pay.status = 'verified'), 0) AS paid_amount
         FROM projects sp
         LEFT JOIN leads l ON l.id = sp.lead_id
         LEFT JOIN business_divisions bd ON bd.id = sp.business_division_id
         LEFT JOIN users su ON su.id = sp.sales_executive_id
         WHERE NOT EXISTS (SELECT 1 FROM it_projects ip WHERE ip.linked_project_id = sp.id)
         ORDER BY sp.confirmed_at DESC, sp.id DESC`
      ),
      db.query(
        `SELECT pay.*, p.project_code, p.project_name, u.name AS recorded_by_name
         FROM payments pay
         LEFT JOIN projects p ON p.id = pay.project_id
         LEFT JOIN users u ON u.id = pay.recorded_by_user_id
         ORDER BY pay.paid_at DESC, pay.id DESC LIMIT 20`
      ),
    ]);

    const enrichBalance = (rows, amountKey = 'deal_amount') =>
      rows.map((r) => {
        const dealAmt = Number(r[amountKey] || 0);
        const paidAmt = Number(r.paid_amount || 0);
        const balanceAmt = Math.max(0, dealAmt - paidAmt);
        return { ...r, deal_amount: dealAmt, paid_amount: paidAmt, balance_amount: balanceAmt };
      });

    const enrichedSubmitted = enrichBalance(submittedProjects, 'deal_amount');
    const enrichedNonIt = enrichBalance(nonItDeals, 'confirmed_amount');

    const submittedPendingClose = enrichedSubmitted.filter((r) => r.payment_status !== 'paid').length;
    const pendingBalanceAmount = [...enrichedSubmitted, ...enrichedNonIt]
      .filter((r) => (r.payment_status || r.advance_payment_status) !== 'paid')
      .reduce((acc, r) => acc + r.balance_amount, 0);
    const closedDealsCount =
      enrichedSubmitted.filter((r) => r.payment_status === 'paid').length +
      enrichedNonIt.filter((r) => r.advance_payment_status === 'paid').length;
    const totalCollectedRow = await db.queryOne("SELECT COALESCE(SUM(amount), 0) AS total FROM payments WHERE status = 'verified'");

    res.json({
      stats: {
        submitted_pending_close: submittedPendingClose,
        submitted_total: enrichedSubmitted.length,
        active_in_dev: activeDevProjects.length,
        pending_balance_amount: pendingBalanceAmount,
        closed_deals_count: closedDealsCount,
        total_collected_revenue: Number(totalCollectedRow?.total || 0),
      },
      submitted_projects: enrichedSubmitted,
      active_dev_projects: activeDevProjects,
      non_it_deals: enrichedNonIt,
      recent_payments: recentPayments,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/projects/:id/close-deal', async (req, res, next) => {
  try {
    const body = req.body || {};
    const result = await withTransaction(async (tx) => {
      const itProject = await tx.queryOne('SELECT * FROM it_projects WHERE id = ?', [req.params.id]);
      if (!itProject) {
        const err = new Error('Developer project not found.');
        err.status = 404;
        throw err;
      }

      let project = itProject.linked_project_id
        ? await tx.queryOne('SELECT * FROM projects WHERE id = ?', [itProject.linked_project_id])
        : null;

      if (!project) {
        const now = nowSql();
        const year = new Date().getUTCFullYear();
        const div = await tx.queryOne("SELECT id FROM business_divisions WHERE code = 'IT_SERVICES' AND is_active = 1 LIMIT 1")
          || await tx.queryOne('SELECT id FROM business_divisions WHERE is_active = 1 ORDER BY sort_order ASC LIMIT 1');
        const { lead } = await captureLead(
          {
            customer_name: itProject.client_name || itProject.business_name,
            phone: itProject.client_phone || `+919999${String(itProject.id).padStart(6, '0')}`,
            email: itProject.client_email || null,
            business_division_id: div?.id || null,
            source_code: 'manual',
            requirements_summary: itProject.total_requirements,
            expected_budget_amount: Number(body.confirmed_amount ?? itProject.confirmed_amount ?? body.payment_amount ?? 0),
            qualification_status: 'qualified',
            qualified_at: now,
            lead_status: 'project_won',
          },
          tx
        );

        const maxP = await tx.queryOne('SELECT COALESCE(MAX(id), 0) AS max_id FROM projects');
        const projectCode = `PRJ-${year}-${String(Number(maxP.max_id) + 1).padStart(4, '0')}`;
        const dealAmt = Number(body.confirmed_amount ?? itProject.confirmed_amount ?? body.payment_amount ?? 0);
        const pRes = await tx.execute(
          `INSERT INTO projects
           (project_code, lead_id, business_division_id, sales_executive_id, developer_id, service_track,
            project_name, requirements_summary, confirmed_amount, advance_payment_status, handover_status, confirmed_at, handed_over_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'unpaid', 'completed', ?, ?)`,
          [
            projectCode,
            lead.id,
            div?.id,
            req.user.id,
            itProject.assigned_developer_id || null,
            itProject.service_track,
            itProject.project_title,
            itProject.total_requirements,
            dealAmt,
            now,
            now,
          ]
        );
        project = await tx.queryOne('SELECT * FROM projects WHERE id = ?', [pRes.insertId]);
        await tx.execute('UPDATE it_projects SET linked_project_id = ? WHERE id = ?', [project.id, itProject.id]);
      }

      return recordClosurePaymentAndFinalize(tx, {
        project,
        itProject,
        actor: req.user,
        paymentAmount: body.payment_amount,
        confirmedAmountOverride: body.confirmed_amount,
        paymentMethod: body.payment_method,
        paymentType: body.payment_type || 'final',
        referenceNumber: body.reference_number,
        notes: body.notes,
        markFullyClosed: body.mark_fully_closed !== false,
      });
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/sales-projects/:projectId/close-deal', async (req, res, next) => {
  try {
    const body = req.body || {};
    const result = await withTransaction(async (tx) => {
      const project = await tx.queryOne('SELECT * FROM projects WHERE id = ?', [req.params.projectId]);
      if (!project) {
        const err = new Error('Sales project not found.');
        err.status = 404;
        throw err;
      }
      const itProject = await tx.queryOne('SELECT * FROM it_projects WHERE linked_project_id = ?', [project.id]);
      return recordClosurePaymentAndFinalize(tx, {
        project,
        itProject,
        actor: req.user,
        paymentAmount: body.payment_amount,
        confirmedAmountOverride: body.confirmed_amount,
        paymentMethod: body.payment_method,
        paymentType: body.payment_type || 'final',
        referenceNumber: body.reference_number,
        notes: body.notes,
        markFullyClosed: body.mark_fully_closed !== false,
      });
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
