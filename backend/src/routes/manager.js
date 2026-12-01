import { Router } from 'express';
import { getDb, withTransaction } from '../db/client.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { logLeadActivity, notifyRole, notifyUser } from '../services/auditLogger.js';
import { captureLead } from '../services/leadCaptureService.js';
import { nowSql } from '../utils/crypto.js';
import {
  MAINTENANCE_PLAN_MONTHS,
  VALID_MAINTENANCE_PLANS,
  VALID_MAINTENANCE_STATUSES,
  VALID_TRACKS,
  addMonthsIso,
  enrichMaintenanceComputedFields,
  generateItProjectCode,
  normalizeDateStr,
  parseNullableNumber,
} from '../utils/trackAccess.js';

const router = Router();
router.use(authenticate, requireRole('manager', 'sales_manager', 'finance_employee'));

async function recordClosurePaymentAndFinalize(
  tx,
  {
    project,
    itProject = null,
    actor,
    paymentAmount,
    confirmedAmountOverride = null,
    paymentMethod,
    paymentType,
    referenceNumber,
    notes,
    markFullyClosed = true,
    serviceTrack = null,
    maintenancePlan = null,
    maintenanceStatus = null,
    maintenanceAmount = undefined,
    maintenanceStartDate = undefined,
    maintenanceRenewalDate = undefined,
    maintenanceNotes = undefined,
  }
) {
  const now = nowSql();
  const todayIso = now.slice(0, 10);
  const safePaymentType = paymentType || 'final';
  const hasExplicitConfirmed =
    confirmedAmountOverride !== null &&
    confirmedAmountOverride !== undefined &&
    confirmedAmountOverride !== '' &&
    safePaymentType !== 'maintenance';

  const targetConfirmed = hasExplicitConfirmed
    ? Number(confirmedAmountOverride)
    : Number(project.confirmed_amount || 0);

  if (hasExplicitConfirmed) {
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
        safePaymentType,
        payAmt,
        paymentMethod || 'UPI / NEFT',
        referenceNumber || null,
        now,
        notes || (safePaymentType === 'maintenance' ? 'Maintenance / AMC collected from Manager Dashboard' : 'Deal closed from Manager Dashboard'),
      ]
    );
  }

  const paidRow = await tx.queryOne(
    "SELECT COALESCE(SUM(amount), 0) AS total FROM payments WHERE project_id = ? AND status = 'verified'",
    [project.id]
  );
  const totalPaid = Number(paidRow?.total || 0);
  const isClosedPaid = Boolean(markFullyClosed) || (targetConfirmed > 0 && totalPaid >= targetConfirmed);
  const nextPayStatus = isClosedPaid
    ? 'paid'
    : totalPaid > 0
      ? (project.advance_payment_status === 'paid' ? 'paid' : 'partial')
      : project.advance_payment_status;

  // Determine maintenance configuration
  const requestedPlan = maintenancePlan && VALID_MAINTENANCE_PLANS.includes(maintenancePlan) ? maintenancePlan : null;
  let nextMaintPlan = requestedPlan || itProject?.maintenance_plan || 'none';
  if (safePaymentType === 'maintenance' && nextMaintPlan === 'none') {
    nextMaintPlan = 'annual';
  }

  const requestedStatus = maintenanceStatus && VALID_MAINTENANCE_STATUSES.includes(maintenanceStatus)
    ? maintenanceStatus
    : null;
  const wantsMaintenance =
    safePaymentType === 'maintenance' ||
    requestedStatus === 'active' ||
    (requestedPlan && requestedPlan !== 'none') ||
    itProject?.maintenance_status === 'active';

  const nextMaintStatus = requestedStatus
    || (wantsMaintenance ? 'active' : itProject?.maintenance_status || (nextMaintPlan !== 'none' ? 'active' : 'inactive'));

  const parsedMaintAmt = parseNullableNumber(maintenanceAmount);
  const nextMaintAmount =
    parsedMaintAmt !== null
      ? parsedMaintAmt
      : itProject?.maintenance_amount !== null && itProject?.maintenance_amount !== undefined
        ? Number(itProject.maintenance_amount)
        : safePaymentType === 'maintenance' && payAmt > 0
          ? payAmt
          : null;

  let nextMaintStart =
    maintenanceStartDate !== undefined
      ? (normalizeDateStr(maintenanceStartDate) || null)
      : normalizeDateStr(itProject?.maintenance_start_date);
  let nextMaintRenewal =
    maintenanceRenewalDate !== undefined
      ? (normalizeDateStr(maintenanceRenewalDate) || null)
      : normalizeDateStr(itProject?.maintenance_renewal_date);

  if (nextMaintStatus === 'active') {
    if (!nextMaintStart) nextMaintStart = todayIso;
    if (!nextMaintRenewal) {
      const monthsToAdd = MAINTENANCE_PLAN_MONTHS[nextMaintPlan] || (safePaymentType === 'maintenance' ? 12 : 0);
      if (monthsToAdd > 0) {
        nextMaintRenewal = addMonthsIso(nextMaintStart, monthsToAdd);
      }
    }
  }

  const nextMaintNotes =
    maintenanceNotes !== undefined
      ? (maintenanceNotes || null)
      : itProject?.maintenance_notes || (safePaymentType === 'maintenance' && notes ? notes : null);

  let activeItProject = itProject;
  const resolvedTrack =
    (serviceTrack && VALID_TRACKS.includes(serviceTrack) ? serviceTrack : null)
    || project.service_track
    || 'web_developer';

  // Ensure standalone sales deals automatically sync into Existing Clients & Maintenance on close/AMC
  if (!activeItProject && (isClosedPaid || safePaymentType === 'maintenance' || nextMaintStatus === 'active')) {
    const lead = project.lead_id
      ? await tx.queryOne('SELECT customer_name, phone_e164, email, requirements_summary FROM leads WHERE id = ?', [project.lead_id])
      : null;
    const itCode = await generateItProjectCode(tx, resolvedTrack);
    const ins = await tx.execute(
      `INSERT INTO it_projects (
        project_code, linked_project_id, service_track, business_name, client_name, client_phone, client_email,
        project_title, total_requirements, assigned_developer_id, delivery_status,
        confirmed_amount, confirmed_by_user_id, confirmed_at, started_at, submitted_at,
        maintenance_plan, maintenance_status, maintenance_amount, maintenance_start_date,
        maintenance_renewal_date, maintenance_notes, created_by_user_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        itCode,
        project.id,
        resolvedTrack,
        lead?.customer_name || project.project_name,
        lead?.customer_name || project.project_name,
        lead?.phone_e164 || null,
        lead?.email || null,
        project.project_name,
        project.requirements_summary || lead?.requirements_summary || project.project_name,
        project.developer_id || null,
        nextMaintStatus === 'active' ? 'maintenance_active' : 'completed',
        targetConfirmed || null,
        actor.id,
        project.confirmed_at || now,
        now,
        now,
        nextMaintPlan,
        nextMaintStatus,
        nextMaintAmount,
        nextMaintStart,
        nextMaintRenewal,
        nextMaintNotes,
        actor.id,
        now,
        now,
      ]
    );
    activeItProject = await tx.queryOne('SELECT * FROM it_projects WHERE id = ?', [ins.insertId]);
  } else if (activeItProject) {
    const shouldMarkSubmitted = isClosedPaid || safePaymentType === 'maintenance' || activeItProject.delivery_status === 'submitted_delivered';
    const nextDevStatus =
      nextMaintStatus === 'active' && shouldMarkSubmitted
        ? 'maintenance_active'
        : shouldMarkSubmitted
          ? 'completed'
          : activeItProject.delivery_status;
    const nextSubmittedAt =
      ['submitted_delivered', 'maintenance_active', 'completed'].includes(nextDevStatus)
        ? activeItProject.submitted_at || now
        : activeItProject.submitted_at;

    await tx.execute(
      `UPDATE it_projects
       SET delivery_status = ?,
           submitted_at = ?,
           confirmed_amount = COALESCE(?, confirmed_amount),
           maintenance_plan = ?,
           maintenance_status = ?,
           maintenance_amount = ?,
           maintenance_start_date = ?,
           maintenance_renewal_date = ?,
           maintenance_notes = ?,
           updated_at = ?
       WHERE id = ?`,
      [
        nextDevStatus,
        nextSubmittedAt,
        targetConfirmed || null,
        nextMaintPlan,
        nextMaintStatus,
        nextMaintAmount,
        nextMaintStart,
        nextMaintRenewal,
        nextMaintNotes,
        now,
        activeItProject.id,
      ]
    );
  }

  await tx.execute(
    `UPDATE projects
     SET advance_payment_status = ?,
         handover_status = 'completed',
         handed_over_at = COALESCE(handed_over_at, ?),
         service_track = COALESCE(service_track, ?)
     WHERE id = ?`,
    [nextPayStatus, now, activeItProject?.service_track || resolvedTrack, project.id]
  );

  if (project.lead_id) {
    await logLeadActivity(
      {
        leadId: project.lead_id,
        actorUserId: actor.id,
        type: safePaymentType === 'maintenance' ? 'maintenance_payment_closed' : 'deal_money_closed',
        title: `${safePaymentType === 'maintenance' ? 'Maintenance AMC settled' : `Deal money ${isClosedPaid ? 'closed' : 'payment recorded'}`}: ${project.project_code}`,
        description: `Collected ₹${payAmt.toLocaleString('en-IN')} (Total paid: ₹${totalPaid.toLocaleString('en-IN')}).${notes ? ` ${notes}` : ''}`,
        metadata: { project_id: project.id, it_project_id: activeItProject?.id || null, payment_amount: payAmt, total_paid: totalPaid },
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
        payment_type: safePaymentType,
        payment_amount: payAmt,
        total_paid: totalPaid,
        advance_payment_status: nextPayStatus,
        maintenance_plan: nextMaintPlan,
        maintenance_status: nextMaintStatus,
        maintenance_amount: nextMaintAmount,
      }),
    ]
  );

  await notifyRole(
    'ceo',
    {
      category: 'deal_closed',
      title: `Deal Money Closed: ${activeItProject?.business_name || project.project_name}`,
      message: `${project.project_code} closed by ${actor.name} · Collected ₹${payAmt.toLocaleString('en-IN')} (Total ₹${totalPaid.toLocaleString('en-IN')}).`,
      actionUrl: '/manager',
      meta: { project_id: project.id, it_project_id: activeItProject?.id || null },
    },
    tx
  );

  if (activeItProject && (isClosedPaid || nextMaintStatus === 'active')) {
    await notifyRole(
      'maintenance_manager',
      {
        category: 'existing_client_synced',
        title: `Synced to Existing Clients & Maintenance: ${activeItProject.business_name}`,
        message: `${activeItProject.client_name} (${activeItProject.project_code}) deal closed by ${actor.name} and is now live on Existing Clients & Maintenance.`,
        actionUrl: `/existing-clients/${activeItProject.id}`,
        meta: { project_id: project.id, it_project_id: activeItProject.id },
      },
      tx
    );
  }

  if (payAmt > 0 || isClosedPaid) {
    const revPayload = {
      category: 'client_revenue_synced',
      title: `Client Revenue Recorded: ${activeItProject?.business_name || project.project_name}`,
      message: `${project.project_code} closed by ${actor.name} · ₹${payAmt.toLocaleString('en-IN')} collected (Total ₹${totalPaid.toLocaleString('en-IN')}) — saved in Accountant Clients Revenue.`,
      actionUrl: `/accountant?tab=clients_revenue&track=${resolvedTrack}`,
      meta: { project_id: project.id, it_project_id: activeItProject?.id || null, service_track: resolvedTrack, payment_amount: payAmt, total_paid: totalPaid },
    };
    await notifyRole('accountant', revPayload, tx);
    await notifyRole('finance_employee', revPayload, tx);
  }

  if (activeItProject?.assigned_developer_id) {
    await notifyUser(
      {
        userId: activeItProject.assigned_developer_id,
        category: 'deal_closed',
        title: `Deal Closed by Manager: ${activeItProject.business_name}`,
        message: `${activeItProject.project_code} deal money settled by ${actor.name}.`,
        actionUrl: `/it-developers/projects/${activeItProject.id}`,
        meta: { it_project_id: activeItProject.id, project_id: project.id },
      },
      tx
    );
  }

  const [updatedProject, updatedItProject] = await Promise.all([
    tx.queryOne('SELECT * FROM projects WHERE id = ?', [project.id]),
    activeItProject ? tx.queryOne('SELECT * FROM it_projects WHERE id = ?', [activeItProject.id]) : null,
  ]);

  return {
    project: updatedProject,
    it_project: enrichMaintenanceComputedFields(updatedItProject),
    existing_client_id: updatedItProject?.id || null,
    existing_client_url: updatedItProject ? `/existing-clients/${updatedItProject.id}` : null,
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
                sp.id AS sales_project_id,
                sp.project_code AS sales_project_code,
                COALESCE(sp.confirmed_amount, p.confirmed_amount, 0) AS deal_amount,
                COALESCE(sp.advance_payment_status, 'unpaid') AS payment_status,
                COALESCE(cu.name, su.name, c.name) AS sales_owner_name,
                COALESCE((SELECT SUM(pay.amount) FROM payments pay WHERE pay.project_id = sp.id AND pay.status = 'verified'), 0) AS paid_amount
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

    const enrichedSubmitted = enrichBalance(submittedProjects, 'deal_amount').map(enrichMaintenanceComputedFields);
    const enrichedActiveDev = enrichBalance(activeDevProjects, 'deal_amount').map(enrichMaintenanceComputedFields);
    const enrichedNonIt = enrichBalance(nonItDeals, 'confirmed_amount');

    const roleCountsRows = await db.query(
      `SELECT service_track, COUNT(*) AS cnt FROM it_projects GROUP BY service_track`
    );
    const roleCounts = {
      all: roleCountsRows.reduce((s, r) => s + Number(r.cnt || 0), 0),
      web_developer: Number(roleCountsRows.find((r) => r.service_track === 'web_developer')?.cnt || 0),
      app_developer: Number(roleCountsRows.find((r) => r.service_track === 'app_developer')?.cnt || 0),
      ai_agent_developer: Number(roleCountsRows.find((r) => r.service_track === 'ai_agent_developer')?.cnt || 0),
      startup_product: Number(roleCountsRows.find((r) => r.service_track === 'startup_product')?.cnt || 0),
    };

    const submittedPendingClose = enrichedSubmitted.filter((r) => r.payment_status !== 'paid').length;
    const pendingBalanceAmount = [...enrichedSubmitted, ...enrichedActiveDev, ...enrichedNonIt]
      .filter((r) => (r.payment_status || r.advance_payment_status) !== 'paid')
      .reduce((acc, r) => acc + r.balance_amount, 0);
    const closedDealsCount =
      enrichedSubmitted.filter((r) => r.payment_status === 'paid').length +
      enrichedNonIt.filter((r) => r.advance_payment_status === 'paid').length;
    const totalCollectedRow = await db.queryOne("SELECT COALESCE(SUM(amount), 0) AS total FROM payments WHERE status = 'verified'");
    const activeMaintenanceCount = [...enrichedSubmitted, ...enrichedActiveDev].filter(
      (r) => r.maintenance_expiry_state === 'active' || r.maintenance_expiry_state === 'expiring_soon'
    ).length;

    res.json({
      stats: {
        submitted_pending_close: submittedPendingClose,
        submitted_total: enrichedSubmitted.length,
        active_in_dev: enrichedActiveDev.length,
        pending_balance_amount: pendingBalanceAmount,
        closed_deals_count: closedDealsCount,
        total_collected_revenue: Number(totalCollectedRow?.total || 0),
        active_maintenance_count: activeMaintenanceCount,
        role_counts: roleCounts,
      },
      submitted_projects: enrichedSubmitted,
      active_dev_projects: enrichedActiveDev,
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
        serviceTrack: body.service_track || null,
        maintenancePlan: body.maintenance_plan || null,
        maintenanceStatus: body.maintenance_status || null,
        maintenanceAmount: body.maintenance_amount,
        maintenanceStartDate: body.maintenance_start_date,
        maintenanceRenewalDate: body.maintenance_renewal_date,
        maintenanceNotes: body.maintenance_notes,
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
        serviceTrack: body.service_track || null,
        maintenancePlan: body.maintenance_plan || null,
        maintenanceStatus: body.maintenance_status || null,
        maintenanceAmount: body.maintenance_amount,
        maintenanceStartDate: body.maintenance_start_date,
        maintenanceRenewalDate: body.maintenance_renewal_date,
        maintenanceNotes: body.maintenance_notes,
      });
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
