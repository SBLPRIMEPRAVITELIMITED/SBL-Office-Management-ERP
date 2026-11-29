import { Router } from 'express';
import { getDb, withTransaction } from '../db/client.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { logAudit, notifyRole } from '../services/auditLogger.js';
import {
  BANK_PARTNERS,
  LOAN_TYPES,
  VALID_COMMISSION_STATUSES,
  VALID_EMPLOYMENT_TYPES,
  VALID_LOAN_STATUSES,
  VALID_LOAN_TYPES,
  computeCommissionAmount,
  createOrSyncDsaLoanCase,
  inferLoanType,
  recordDsaLoanActivity,
} from '../services/dsaLoanService.js';
import { captureLead } from '../services/leadCaptureService.js';
import { nowSql } from '../utils/crypto.js';
import { parseNullableNumber } from '../utils/trackAccess.js';

const router = Router();
router.use(
  authenticate,
  requireRole(
    'dsa_loan_officer',
    'sales_manager',
    'sales_executive',
    'sales_telecaller',
    'manager',
    'finance_employee',
    'digital_marketing_manager',
    'accountant'
  )
);

const CASE_SELECT_SQL = `
  SELECT dlc.*,
         hu.name AS assigned_handler_name,
         cu.name AS created_by_name,
         l.lead_code AS linked_lead_code,
         l.lead_status AS linked_lead_status
  FROM dsa_loan_cases dlc
  LEFT JOIN users hu ON hu.id = dlc.assigned_handler_id
  LEFT JOIN users cu ON cu.id = dlc.created_by_user_id
  LEFT JOIN leads l ON l.id = dlc.linked_lead_id
`;

function buildCaseStats(cases) {
  const byType = {};
  for (const t of LOAN_TYPES) {
    const matching = cases.filter((c) => c.loan_type === t.key);
    byType[t.key] = {
      count: matching.length,
      requested_amount: matching.reduce((s, c) => s + Number(c.requested_amount || 0), 0),
      disbursed_amount: matching.reduce((s, c) => s + Number(c.disbursed_amount || 0), 0),
    };
  }

  return {
    total_cases: cases.length,
    new_enquiry: cases.filter((c) => c.case_status === 'new_enquiry').length,
    docs_pending: cases.filter((c) => c.case_status === 'docs_pending').length,
    logged_in_bank: cases.filter((c) => c.case_status === 'logged_in_bank').length,
    sanctioned: cases.filter((c) => c.case_status === 'sanctioned').length,
    disbursed: cases.filter((c) => c.case_status === 'disbursed').length,
    rejected: cases.filter((c) => c.case_status === 'rejected').length,
    closed: cases.filter((c) => c.case_status === 'closed').length,
    total_requested_amount: cases.reduce((s, c) => s + Number(c.requested_amount || 0), 0),
    total_sanctioned_amount: cases.reduce((s, c) => s + Number(c.sanctioned_amount || 0), 0),
    total_disbursed_amount: cases.reduce((s, c) => s + Number(c.disbursed_amount || 0), 0),
    total_commission_expected: cases.reduce((s, c) => s + Number(c.dsa_commission_amount || 0), 0),
    total_commission_received: cases
      .filter((c) => c.commission_status === 'received')
      .reduce((s, c) => s + Number(c.dsa_commission_amount || 0), 0),
    by_loan_type: byType,
  };
}

router.get('/dashboard', async (req, res, next) => {
  try {
    const db = await getDb();
    const loanTypeFilter = req.query.loan_type ? String(req.query.loan_type) : '';
    const statusFilter = req.query.case_status ? String(req.query.case_status) : '';
    const bankFilter = req.query.bank ? String(req.query.bank).trim().toLowerCase() : '';
    const search = req.query.search ? String(req.query.search).trim().toLowerCase() : '';

    const [allCases, importableLeads, handlers] = await Promise.all([
      db.query(`${CASE_SELECT_SQL} ORDER BY dlc.updated_at DESC, dlc.id DESC`),
      db.query(
        `SELECT l.id, l.lead_code, l.customer_name, l.phone_e164, l.email,
                l.expected_budget_amount, l.requirements_summary, l.lead_status,
                ls.name AS source_name, c.name AS campaign_name
         FROM leads l
         LEFT JOIN business_divisions d ON d.id = l.business_division_id
         LEFT JOIN lead_sources ls ON ls.id = l.lead_source_id
         LEFT JOIN campaigns c ON c.id = l.campaign_id
         WHERE (d.code = 'DSA_LOAN' OR l.service_track = 'dsa_loan')
           AND NOT EXISTS (SELECT 1 FROM dsa_loan_cases dlc WHERE dlc.linked_lead_id = l.id)
         ORDER BY l.id DESC
         LIMIT 50`
      ),
      db.query(
        `SELECT DISTINCT u.id, u.name, u.email, r.slug AS role_slug, r.name AS role_name
         FROM users u
         INNER JOIN role_user ru ON ru.user_id = u.id
         INNER JOIN roles r ON r.id = ru.role_id
         WHERE u.is_active = 1
           AND r.slug IN ('dsa_loan_officer', 'sales_manager', 'sales_executive', 'sales_telecaller', 'manager', 'ceo')
         ORDER BY u.name ASC`
      ),
    ]);

    const filteredCases = allCases.filter((c) => {
      if (loanTypeFilter && VALID_LOAN_TYPES.includes(loanTypeFilter) && c.loan_type !== loanTypeFilter) {
        return false;
      }
      if (statusFilter && VALID_LOAN_STATUSES.includes(statusFilter) && c.case_status !== statusFilter) {
        return false;
      }
      if (bankFilter && !String(c.bank_nbfc_partner || '').toLowerCase().includes(bankFilter)) {
        return false;
      }
      if (search) {
        const hay = [
          c.case_code,
          c.customer_name,
          c.customer_phone,
          c.business_or_employer_name,
          c.bank_nbfc_partner,
          c.city_location,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    res.json({
      stats: buildCaseStats(allCases),
      cases: filteredCases,
      importable_leads: importableLeads,
      handlers,
      loan_types: LOAN_TYPES,
      case_statuses: VALID_LOAN_STATUSES,
      bank_partners: BANK_PARTNERS,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/cases', async (req, res, next) => {
  try {
    const b = req.body || {};
    if (!b.customer_name?.trim() || !b.customer_phone?.trim()) {
      return res.status(422).json({ error: 'customer_name and customer_phone are required.' });
    }
    if (b.loan_type && !VALID_LOAN_TYPES.includes(b.loan_type)) {
      return res.status(400).json({ error: 'Invalid loan_type selected.' });
    }

    const result = await withTransaction(async (tx) => {
      let linkedLeadId = b.linked_lead_id ? Number(b.linked_lead_id) : null;
      if (!linkedLeadId && b.also_create_crm_lead) {
        const div = await tx.queryOne("SELECT id FROM business_divisions WHERE code = 'DSA_LOAN' LIMIT 1");
        const leadRes = await captureLead(
          {
            customer_name: b.customer_name.trim(),
            phone: b.customer_phone.trim(),
            email: b.customer_email?.trim() || null,
            business_division_id: div?.id || null,
            service_track: 'dsa_loan',
            source_code: 'manual',
            requirements_summary: `${String(b.loan_type || 'personal_loan').replace(/_/g, ' ').toUpperCase()}${b.bank_nbfc_partner ? ` · ${b.bank_nbfc_partner}` : ''}${b.requirements_notes ? ` · ${b.requirements_notes}` : ''}`,
            expected_budget_amount: parseNullableNumber(b.requested_amount),
          },
          tx
        );
        linkedLeadId = leadRes.lead.id;
      }

      const created = await createOrSyncDsaLoanCase(
        tx,
        {
          ...b,
          linked_lead_id: linkedLeadId,
        },
        req.user.id
      );

      await logAudit({
        userId: req.user.id,
        action: 'dsa_loan_case.created',
        auditableType: 'DsaLoanCase',
        auditableId: created.loanCase.id,
        newValues: { case_code: created.loanCase.case_code, loan_type: created.loanCase.loan_type, requested_amount: created.loanCase.requested_amount },
        req,
      });

      return created.loanCase;
    });

    res.status(201).json({
      loan_case: result,
      message: `DSA Loan Case ${result.case_code} created for ${result.customer_name}.`,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/import-lead/:leadId', async (req, res, next) => {
  try {
    const leadId = Number(req.params.leadId);
    const result = await withTransaction(async (tx) => {
      const lead = await tx.queryOne(
        `SELECT l.*, ls.code AS source_code
         FROM leads l
         LEFT JOIN lead_sources ls ON ls.id = l.lead_source_id
         WHERE l.id = ?`,
        [leadId]
      );
      if (!lead) {
        const err = new Error('CRM lead not found.');
        err.status = 404;
        throw err;
      }

      const created = await createOrSyncDsaLoanCase(
        tx,
        {
          linked_lead_id: lead.id,
          customer_name: lead.customer_name,
          customer_phone: lead.phone_e164 || lead.phone_raw,
          customer_email: lead.email,
          loan_type: req.body?.loan_type || inferLoanType(lead.requirements_summary),
          requested_amount: req.body?.requested_amount ?? lead.expected_budget_amount ?? 0,
          bank_nbfc_partner: req.body?.bank_nbfc_partner || null,
          source_channel: lead.source_code || 'crm_lead',
          requirements_notes: lead.requirements_summary,
        },
        req.user.id
      );
      return created;
    });

    res.status(result.created ? 201 : 200).json({
      loan_case: result.loanCase,
      created: result.created,
      message: result.created
        ? `Imported CRM Lead into DSA Loan Case ${result.loanCase.case_code}.`
        : `Lead already linked to ${result.loanCase.case_code}.`,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/cases/:id', async (req, res, next) => {
  try {
    const db = await getDb();
    const loanCase = await db.queryOne(`${CASE_SELECT_SQL} WHERE dlc.id = ?`, [req.params.id]);
    if (!loanCase) return res.status(404).json({ error: 'DSA loan case not found.' });

    const activities = await db.query(
      `SELECT a.*, u.name AS actor_name
       FROM dsa_loan_activities a
       LEFT JOIN users u ON u.id = a.actor_user_id
       WHERE a.dsa_loan_case_id = ?
       ORDER BY a.created_at DESC, a.id DESC`,
      [loanCase.id]
    );

    res.json({ loan_case: loanCase, activities });
  } catch (err) {
    next(err);
  }
});

router.patch('/cases/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const b = req.body || {};

    const updated = await withTransaction(async (tx) => {
      const existing = await tx.queryOne('SELECT * FROM dsa_loan_cases WHERE id = ?', [id]);
      if (!existing) {
        const err = new Error('DSA loan case not found.');
        err.status = 404;
        throw err;
      }

      if (b.loan_type && !VALID_LOAN_TYPES.includes(b.loan_type)) {
        const err = new Error('Invalid loan_type value.');
        err.status = 400;
        throw err;
      }
      if (b.case_status && !VALID_LOAN_STATUSES.includes(b.case_status)) {
        const err = new Error('Invalid case_status value.');
        err.status = 400;
        throw err;
      }
      if (b.employment_type && !VALID_EMPLOYMENT_TYPES.includes(b.employment_type)) {
        const err = new Error('Invalid employment_type value.');
        err.status = 400;
        throw err;
      }
      if (b.commission_status && !VALID_COMMISSION_STATUSES.includes(b.commission_status)) {
        const err = new Error('Invalid commission_status value.');
        err.status = 400;
        throw err;
      }

      const now = nowSql();
      const nextStatus = b.case_status || existing.case_status;
      const nextCommissionStatus = b.commission_status || existing.commission_status;
      const nextRequested = b.requested_amount !== undefined
        ? (parseNullableNumber(b.requested_amount) ?? existing.requested_amount)
        : existing.requested_amount;
      const nextSanctioned = b.sanctioned_amount !== undefined
        ? parseNullableNumber(b.sanctioned_amount)
        : existing.sanctioned_amount;
      const nextDisbursed = b.disbursed_amount !== undefined
        ? parseNullableNumber(b.disbursed_amount)
        : existing.disbursed_amount;
      const nextPct = b.dsa_commission_pct !== undefined
        ? parseNullableNumber(b.dsa_commission_pct)
        : existing.dsa_commission_pct;

      const explicitCommAmt = b.dsa_commission_amount !== undefined ? b.dsa_commission_amount : existing.dsa_commission_amount;
      const nextCommAmount = computeCommissionAmount({
        explicitAmount: b.dsa_commission_amount !== undefined ? explicitCommAmt : (b.dsa_commission_pct !== undefined ? null : existing.dsa_commission_amount),
        commissionPct: nextPct,
        disbursedAmount: nextDisbursed,
        sanctionedAmount: nextSanctioned,
        requestedAmount: nextRequested,
      });

      const loggedInAt = nextStatus === 'logged_in_bank' && !existing.logged_in_at ? now : existing.logged_in_at;
      const sanctionedAt = nextStatus === 'sanctioned' && !existing.sanctioned_at ? now : existing.sanctioned_at;
      const disbursedAt = nextStatus === 'disbursed' && !existing.disbursed_at ? now : existing.disbursed_at;
      const commReceivedAt = nextCommissionStatus === 'received' && !existing.commission_received_at ? now : existing.commission_received_at;

      await tx.execute(
        `UPDATE dsa_loan_cases
         SET customer_name = ?,
             customer_phone = ?,
             customer_email = ?,
             business_or_employer_name = ?,
             city_location = ?,
             loan_type = ?,
             requested_amount = ?,
             sanctioned_amount = ?,
             disbursed_amount = ?,
             monthly_income = ?,
             cibil_score = ?,
             employment_type = ?,
             bank_nbfc_partner = ?,
             interest_rate = ?,
             tenure_months = ?,
             dsa_commission_pct = ?,
             dsa_commission_amount = ?,
             commission_status = ?,
             case_status = ?,
             assigned_handler_id = ?,
             requirements_notes = ?,
             internal_notes = ?,
             logged_in_at = ?,
             sanctioned_at = ?,
             disbursed_at = ?,
             commission_received_at = ?,
             updated_at = ?
         WHERE id = ?`,
        [
          b.customer_name?.trim() || existing.customer_name,
          b.customer_phone?.trim() || existing.customer_phone,
          b.customer_email !== undefined ? (b.customer_email?.trim() || null) : existing.customer_email,
          b.business_or_employer_name !== undefined ? (b.business_or_employer_name?.trim() || null) : existing.business_or_employer_name,
          b.city_location !== undefined ? (b.city_location?.trim() || null) : existing.city_location,
          b.loan_type || existing.loan_type,
          nextRequested,
          nextSanctioned,
          nextDisbursed,
          b.monthly_income !== undefined ? parseNullableNumber(b.monthly_income) : existing.monthly_income,
          b.cibil_score !== undefined ? parseNullableNumber(b.cibil_score) : existing.cibil_score,
          b.employment_type !== undefined ? (b.employment_type || null) : existing.employment_type,
          b.bank_nbfc_partner !== undefined ? (b.bank_nbfc_partner?.trim() || null) : existing.bank_nbfc_partner,
          b.interest_rate !== undefined ? parseNullableNumber(b.interest_rate) : existing.interest_rate,
          b.tenure_months !== undefined ? parseNullableNumber(b.tenure_months) : existing.tenure_months,
          nextPct,
          nextCommAmount,
          nextCommissionStatus,
          nextStatus,
          b.assigned_handler_id !== undefined ? (b.assigned_handler_id ? Number(b.assigned_handler_id) : null) : existing.assigned_handler_id,
          b.requirements_notes !== undefined ? (b.requirements_notes?.trim() || null) : existing.requirements_notes,
          b.internal_notes !== undefined ? (b.internal_notes?.trim() || null) : existing.internal_notes,
          loggedInAt,
          sanctionedAt,
          disbursedAt,
          commReceivedAt,
          now,
          id,
        ]
      );

      if (existing.linked_lead_id) {
        const linkedLeadStatus =
          nextStatus === 'disbursed' || nextStatus === 'sanctioned' || nextStatus === 'closed'
            ? 'project_won'
            : nextStatus === 'rejected'
              ? 'project_lost'
              : null;
        if (linkedLeadStatus) {
          await tx.execute('UPDATE leads SET lead_status = ?, updated_at = ? WHERE id = ?', [
            linkedLeadStatus,
            now,
            existing.linked_lead_id,
          ]);
        }
      }

      if (nextStatus !== existing.case_status) {
        await recordDsaLoanActivity(tx, {
          caseId: id,
          actorUserId: req.user.id,
          type: 'status_change',
          title: `Stage updated: ${existing.case_status.replace(/_/g, ' ')} -> ${nextStatus.replace(/_/g, ' ')}`,
          notes: b.activity_note || (b.bank_nbfc_partner ? `Partner: ${b.bank_nbfc_partner}` : null),
        });
      } else if (b.activity_note) {
        await recordDsaLoanActivity(tx, {
          caseId: id,
          actorUserId: req.user.id,
          type: 'update',
          title: 'Loan case updated',
          notes: b.activity_note,
        });
      }

      if (
        nextCommissionStatus === 'received' &&
        (existing.commission_status !== 'received' || Number(existing.dsa_commission_amount || 0) !== Number(nextCommAmount || 0)) &&
        Number(nextCommAmount || 0) > 0
      ) {
        const revPayload = {
          category: 'dsa_commission_received',
          title: `DSA Loan Commission Received: ${b.customer_name?.trim() || existing.customer_name}`,
          message: `${existing.case_code} (${b.bank_nbfc_partner?.trim() || existing.bank_nbfc_partner || 'Bank Partner'}) commission ₹${Number(nextCommAmount).toLocaleString('en-IN')} synced to Accountant.`,
          actionUrl: '/accountant?tab=clients_revenue&track=dsa_loan',
          meta: { dsa_loan_case_id: id, service_track: 'dsa_loan', amount: nextCommAmount },
        };
        await notifyRole('accountant', revPayload, tx);
        await notifyRole('finance_employee', revPayload, tx);
        await notifyRole('ceo', revPayload, tx);
      }

      await logAudit({
        userId: req.user.id,
        action: 'dsa_loan_case.updated',
        auditableType: 'DsaLoanCase',
        auditableId: id,
        oldValues: { case_status: existing.case_status, commission_status: existing.commission_status, dsa_commission_amount: existing.dsa_commission_amount },
        newValues: { case_status: nextStatus, commission_status: nextCommissionStatus, dsa_commission_amount: nextCommAmount },
        req,
      });

      return tx.queryOne(`${CASE_SELECT_SQL} WHERE dlc.id = ?`, [id]);
    });

    res.json({
      loan_case: updated,
      message: `Updated ${updated.case_code} (${updated.case_status.replace(/_/g, ' ').toUpperCase()}).`,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/cases/:id/activities', async (req, res, next) => {
  try {
    const db = await getDb();
    const id = Number(req.params.id);
    const existing = await db.queryOne('SELECT id FROM dsa_loan_cases WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ error: 'DSA loan case not found.' });

    const title = req.body?.title?.trim() || 'Follow-up Note';
    const notes = req.body?.notes?.trim() || null;
    if (!notes && !req.body?.title?.trim()) {
      return res.status(422).json({ error: 'Activity note or title is required.' });
    }

    await recordDsaLoanActivity(db, {
      caseId: id,
      actorUserId: req.user.id,
      type: req.body?.activity_type || 'followup',
      title,
      notes,
    });
    await db.execute('UPDATE dsa_loan_cases SET updated_at = ? WHERE id = ?', [nowSql(), id]);

    const activities = await db.query(
      `SELECT a.*, u.name AS actor_name
       FROM dsa_loan_activities a
       LEFT JOIN users u ON u.id = a.actor_user_id
       WHERE a.dsa_loan_case_id = ?
       ORDER BY a.created_at DESC, a.id DESC`,
      [id]
    );
    res.status(201).json({ activities });
  } catch (err) {
    next(err);
  }
});

export default router;
