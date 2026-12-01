import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { logAudit, logLeadActivity, notifyRole, notifyUser } from './auditLogger.js';
import { DSA_LOAN_TRACK, normalizeDateStr, nowSql, parseNullableNumber } from '../utils/trackAccess.js';

export const VALID_LOAN_TYPES = [
  'home_loan',
  'personal_loan',
  'business_loan',
  'loan_against_property',
  'vehicle_loan',
  'education_loan',
  'balance_transfer',
  'other',
];

export const VALID_CASE_STATUSES = [
  'new_enquiry',
  'confirmed_client',
  'application_submitted',
  'logged_in_bank',
  'sanctioned',
  'disbursed',
  'closed',
  'rejected',
];

export const VALID_COMMISSION_STATUSES = ['pending', 'invoiced', 'received'];

export const VALID_EMPLOYMENT_TYPES = ['salaried', 'self_employed', 'business_owner', 'professional'];

export const VALID_DOC_TYPES = [
  'pan_card',
  'aadhaar_card',
  'photo_kyc',
  'bank_statements',
  'salary_slips_itr',
  'gst_business_proof',
  'property_docs',
  'other',
];

export const VALID_DOC_STATUSES = ['pending', 'collected', 'verified', 'rejected'];

export const DEFAULT_LOAN_DOCS = [
  { doc_type: 'pan_card', doc_label: 'PAN Card (Applicant & Co-Applicant)' },
  { doc_type: 'aadhaar_card', doc_label: 'Aadhaar Card / Address Proof' },
  { doc_type: 'photo_kyc', doc_label: 'Passport Photos & Signed Application Form' },
  { doc_type: 'bank_statements', doc_label: 'Last 6-12 Months Bank Statements' },
  { doc_type: 'salary_slips_itr', doc_label: 'Salary Slips / Form-16 / 2-3 Yrs ITR with Computation' },
  { doc_type: 'gst_business_proof', doc_label: 'GST / Udyam / Business Continuity Proof (if Business)' },
  { doc_type: 'property_docs', doc_label: 'Property Chain / Sale Agreement / Invoice (if Secured)' },
];

let dsaAppUrlOverride = null;
let dsaSyncFetchOverride = null;

export function getDsaAppUrl() {
  return (dsaAppUrlOverride || env.dsaAppUrl || 'https://reasoned-peachpuff-dog-80.hostingersite.com').replace(/\/+$/, '');
}

export function setDsaAppUrlOverride(url) {
  dsaAppUrlOverride = url ? String(url).replace(/\/+$/, '') : null;
}

export function setDsaSyncFetchOverride(fn) {
  dsaSyncFetchOverride = fn || null;
}

export function verifyDsaSyncKey(providedKey) {
  const expected = env.dsaSyncKey || '';
  if (!expected || typeof providedKey !== 'string' || !providedKey) return false;
  const a = Buffer.from(providedKey.trim(), 'utf8');
  const b = Buffer.from(expected.trim(), 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function generateDsaCaseCode(id) {
  const year = new Date().getUTCFullYear();
  const rnd = Math.floor(10 + Math.random() * 90);
  return `DSA-${year}-${String(id).padStart(4, '0')}-${rnd.toString(36).toUpperCase()}`;
}

export async function recordDsaLoanActivity(db, { caseId, actorUserId, type = 'note', title, notes }) {
  await db.execute(
    `INSERT INTO dsa_loan_activities (dsa_loan_case_id, actor_user_id, activity_type, title, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [caseId, actorUserId || null, type, title, notes || null, nowSql()]
  );
}

export async function ensureDefaultLoanDocuments(db, caseId) {
  const existing = await db.queryOne('SELECT COUNT(*) AS cnt FROM dsa_loan_documents WHERE dsa_loan_case_id = ?', [caseId]);
  if (Number(existing?.cnt || 0) > 0) return;

  const now = nowSql();
  for (const doc of DEFAULT_LOAN_DOCS) {
    await db.execute(
      `INSERT INTO dsa_loan_documents (dsa_loan_case_id, doc_type, doc_label, doc_status, created_at, updated_at)
       VALUES (?, ?, ?, 'pending', ?, ?)`,
      [caseId, doc.doc_type, doc.doc_label, now, now]
    );
  }
}

export function normalizeDsaCaseRow(row) {
  if (!row) return row;
  return {
    ...row,
    confirmed_by_sales: Boolean(row.confirmed_by_sales),
    requested_amount: Number(row.requested_amount || 0),
    sanctioned_amount: row.sanctioned_amount !== null && row.sanctioned_amount !== undefined ? Number(row.sanctioned_amount) : null,
    disbursed_amount: row.disbursed_amount !== null && row.disbursed_amount !== undefined ? Number(row.disbursed_amount) : null,
    monthly_income: row.monthly_income !== null && row.monthly_income !== undefined ? Number(row.monthly_income) : null,
    interest_rate: row.interest_rate !== null && row.interest_rate !== undefined ? Number(row.interest_rate) : null,
    dsa_commission_pct: row.dsa_commission_pct !== null && row.dsa_commission_pct !== undefined ? Number(row.dsa_commission_pct) : null,
    dsa_commission_amount: row.dsa_commission_amount !== null && row.dsa_commission_amount !== undefined ? Number(row.dsa_commission_amount) : null,
    tds_deduction_amount: row.tds_deduction_amount !== null && row.tds_deduction_amount !== undefined ? Number(row.tds_deduction_amount) : 0,
    net_commission_amount:
      row.net_commission_amount !== null && row.net_commission_amount !== undefined
        ? Number(row.net_commission_amount)
        : row.dsa_commission_amount !== null && row.dsa_commission_amount !== undefined
          ? Number(row.dsa_commission_amount)
          : null,
    docs_total: Number(row.docs_total || 0),
    docs_collected: Number(row.docs_collected || 0),
    docs_verified: Number(row.docs_verified || 0),
  };
}

export function buildConfirmedClientSyncPayload(row) {
  const c = normalizeDsaCaseRow(row);
  return {
    source_case_id: c.id,
    source_case_code: c.case_code,
    case_code: c.case_code,
    linked_lead_id: c.linked_lead_id || null,
    customer_name: c.customer_name,
    customer_phone: c.customer_phone,
    customer_email: c.customer_email || null,
    city_location: c.city_location || null,
    employment_type: c.employment_type || null,
    business_or_employer_name: c.business_or_employer_name || null,
    loan_type: c.loan_type,
    requested_amount: Number(c.requested_amount || 0),
    monthly_income: c.monthly_income,
    cibil_score: c.cibil_score,
    requirements_notes: c.requirements_notes || null,
    required_docs_summary: c.required_docs_summary || null,
    pan_number: c.pan_number || null,
    aadhaar_last4: c.aadhaar_last4 || null,
    date_of_birth: c.date_of_birth || null,
    residential_address: c.residential_address || null,
    co_applicant_name: c.co_applicant_name || null,
    co_applicant_phone: c.co_applicant_phone || null,
    collateral_details: c.collateral_details || null,
    bank_nbfc_partner: c.bank_nbfc_partner || null,
    dsa_commission_pct: c.dsa_commission_pct,
    dsa_commission_amount: c.dsa_commission_amount,
    tds_deduction_amount: c.tds_deduction_amount || 0,
    net_commission_amount: c.net_commission_amount ?? c.dsa_commission_amount,
    commission_status: c.commission_status || 'pending',
    case_status: c.case_status || 'confirmed_client',
    confirmed_by_name: c.confirmed_by_name || null,
    confirmed_at: c.confirmed_at || c.created_at || nowSql(),
    source_app_url: env.appUrl,
  };
}

/**
 * Real-time HTTP push of a Sales-confirmed DSA loan client directly into
 * the standalone Zippy DSA Software app (POST /api/v1/sync/confirmed-client).
 */
export async function pushConfirmedClientToDsaApp(savedCase) {
  const targetBase = getDsaAppUrl();
  if (!targetBase) {
    return { pushed: false, target_url: null, error: 'DSA_APP_URL is not configured.' };
  }
  if (env.nodeEnv === 'test' && !dsaAppUrlOverride && !dsaSyncFetchOverride && !process.env.DSA_APP_URL) {
    return { pushed: false, target_url: targetBase, skipped_in_test: true };
  }
  const targetUrl = `${targetBase}/api/v1/sync/confirmed-client`;
  const fetchImpl = dsaSyncFetchOverride || globalThis.fetch;
  if (typeof fetchImpl !== 'function') {
    return { pushed: false, target_url: targetUrl, error: 'Fetch unavailable.' };
  }

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const res = await fetchImpl(targetUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Zippy-Sync-Key': env.dsaSyncKey || '',
        },
        body: JSON.stringify(buildConfirmedClientSyncPayload(savedCase)),
        signal: AbortSignal.timeout(5000),
      });
      const body = await res.json().catch(() => null);
      if (res.ok) {
        return {
          pushed: true,
          status: res.status,
          target_url: targetBase,
          remote_id: body?.id || body?.case?.id || savedCase.case_code,
        };
      }
      if (res.status < 500 || attempt === 2) {
        return {
          pushed: false,
          status: res.status,
          target_url: targetUrl,
          error: body?.error || `HTTP ${res.status}`,
        };
      }
    } catch (err) {
      if (attempt === 2) {
        return {
          pushed: false,
          target_url: targetBase,
          error: err?.message || 'Unable to reach external Zippy DSA Software app',
        };
      }
    }
    await new Promise((r) => setTimeout(r, 600));
  }
}

/**
 * Confirms a DSA Loan client from Sales Dashboard and prepares sync payload
 * for the external Zippy DSA Software App -> Loan Confirm Clients.
 */
export async function confirmOrSaveDsaLoanClient(tx, body = {}, actorUser, req = null) {
  const customerName = body.customer_name?.trim() || body.client_name?.trim() || body.business_name?.trim();
  const customerPhone = body.customer_phone?.trim() || body.phone?.trim() || body.client_phone?.trim();
  const requestedAmount = Number(body.requested_amount ?? body.loan_amount ?? body.final_amount ?? body.confirmed_amount ?? 0);

  if (!customerName || !customerPhone) {
    const err = new Error('Customer name and phone number are required.');
    err.status = 422;
    throw err;
  }
  if (!Number.isFinite(requestedAmount) || requestedAmount <= 0) {
    const err = new Error('A valid positive requested loan amount is required.');
    err.status = 422;
    throw err;
  }

  const loanType = VALID_LOAN_TYPES.includes(body.loan_type) ? body.loan_type : 'home_loan';
  const employmentType = VALID_EMPLOYMENT_TYPES.includes(body.employment_type) ? body.employment_type : null;
  const linkedLeadId = body.linked_lead_id ? Number(body.linked_lead_id) : null;
  const monthlyIncome = parseNullableNumber(body.monthly_income);
  const cibilScore = body.cibil_score ? Number(body.cibil_score) : null;
  const commissionPct = parseNullableNumber(body.dsa_commission_pct);
  let commissionAmt = parseNullableNumber(body.dsa_commission_amount);
  if (commissionAmt === null && commissionPct !== null) {
    commissionAmt = Number(((requestedAmount * commissionPct) / 100).toFixed(2));
  }
  const tdsAmt = parseNullableNumber(body.tds_deduction_amount) ?? 0;
  const netCommAmt =
    parseNullableNumber(body.net_commission_amount) ??
    (commissionAmt !== null ? Math.max(0, Number((commissionAmt - tdsAmt).toFixed(2))) : null);

  let assignedHandlerId = body.assigned_handler_id ? Number(body.assigned_handler_id) : null;
  if (!assignedHandlerId) {
    const officer = await tx.queryOne(
      `SELECT u.id FROM users u
       INNER JOIN role_user ru ON ru.user_id = u.id
       INNER JOIN roles r ON r.id = ru.role_id
       WHERE u.is_active = 1 AND r.slug = 'dsa_loan_officer'
       ORDER BY u.id ASC LIMIT 1`
    );
    assignedHandlerId = officer?.id || actorUser.id;
  }

  const now = nowSql();
  let existing = null;
  if (body.id) {
    existing = await tx.queryOne('SELECT * FROM dsa_loan_cases WHERE id = ?', [Number(body.id)]);
  } else if (linkedLeadId) {
    existing = await tx.queryOne('SELECT * FROM dsa_loan_cases WHERE linked_lead_id = ?', [linkedLeadId]);
  }

  let caseId;
  if (existing) {
    caseId = existing.id;
    await tx.execute(
      `UPDATE dsa_loan_cases
       SET linked_lead_id = COALESCE(?, linked_lead_id),
           confirmed_by_sales = 1,
           confirmed_by_user_id = ?,
           confirmed_at = COALESCE(confirmed_at, ?),
           customer_name = ?,
           customer_phone = ?,
           customer_email = COALESCE(?, customer_email),
           city_location = COALESCE(?, city_location),
           employment_type = COALESCE(?, employment_type),
           business_or_employer_name = COALESCE(?, business_or_employer_name),
           loan_type = ?,
           requested_amount = ?,
           monthly_income = COALESCE(?, monthly_income),
           cibil_score = COALESCE(?, cibil_score),
           requirements_notes = COALESCE(?, requirements_notes),
           required_docs_summary = COALESCE(?, required_docs_summary),
           bank_nbfc_partner = COALESCE(?, bank_nbfc_partner),
           dsa_commission_pct = COALESCE(?, dsa_commission_pct),
           dsa_commission_amount = COALESCE(?, dsa_commission_amount),
           tds_deduction_amount = ?,
           net_commission_amount = COALESCE(?, net_commission_amount),
           assigned_handler_id = COALESCE(?, assigned_handler_id),
           case_status = CASE WHEN case_status = 'new_enquiry' THEN 'confirmed_client' ELSE case_status END,
           updated_at = ?
       WHERE id = ?`,
      [
        linkedLeadId,
        actorUser.id,
        now,
        customerName,
        customerPhone,
        body.customer_email?.trim() || null,
        body.city_location?.trim() || null,
        employmentType,
        body.business_or_employer_name?.trim() || null,
        loanType,
        requestedAmount,
        monthlyIncome,
        cibilScore,
        body.requirements_notes?.trim() || null,
        body.required_docs_summary?.trim() || null,
        body.bank_nbfc_partner?.trim() || null,
        commissionPct,
        commissionAmt,
        tdsAmt,
        netCommAmt,
        assignedHandlerId,
        now,
        caseId,
      ]
    );
  } else {
    const ins = await tx.execute(
      `INSERT INTO dsa_loan_cases
       (case_code, linked_lead_id, confirmed_by_sales, confirmed_by_user_id, confirmed_at,
        customer_name, customer_phone, customer_email, city_location,
        employment_type, business_or_employer_name, loan_type, requested_amount, monthly_income, cibil_score,
        requirements_notes, required_docs_summary,
        bank_nbfc_partner, dsa_commission_pct, dsa_commission_amount, tds_deduction_amount, net_commission_amount,
        commission_status, case_status, source_channel, assigned_handler_id, created_at, updated_at)
       VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'confirmed_client', ?, ?, ?, ?)`,
      [
        `TMP-DSA-${Date.now()}`,
        linkedLeadId,
        actorUser.id,
        now,
        customerName,
        customerPhone,
        body.customer_email?.trim() || null,
        body.city_location?.trim() || null,
        employmentType,
        body.business_or_employer_name?.trim() || null,
        loanType,
        requestedAmount,
        monthlyIncome,
        cibilScore,
        body.requirements_notes?.trim() || null,
        body.required_docs_summary?.trim() || null,
        body.bank_nbfc_partner?.trim() || null,
        commissionPct,
        commissionAmt,
        tdsAmt,
        netCommAmt,
        body.source_channel?.trim() || (linkedLeadId ? 'digital_marketing_sales' : 'sales_direct'),
        assignedHandlerId,
        now,
        now,
      ]
    );
    caseId = ins.insertId;
    await tx.execute('UPDATE dsa_loan_cases SET case_code = ? WHERE id = ?', [generateDsaCaseCode(caseId), caseId]);
  }

  await ensureDefaultLoanDocuments(tx, caseId);

  const savedCase = await tx.queryOne(
    `SELECT c.*, cu.name AS confirmed_by_name, hu.name AS assigned_handler_name
     FROM dsa_loan_cases c
     LEFT JOIN users cu ON cu.id = c.confirmed_by_user_id
     LEFT JOIN users hu ON hu.id = c.assigned_handler_id
     WHERE c.id = ?`,
    [caseId]
  );

  await recordDsaLoanActivity(tx, {
    caseId,
    actorUserId: actorUser.id,
    type: existing ? 'sales_reconfirmed' : 'sales_confirmed',
    title: `Loan Confirm Client pushed to Separate Zippy DSA Software (${savedCase.case_code})`,
    notes: `Loan Type: ${loanType.replace(/_/g, ' ')} | Requested: ₹${requestedAmount.toLocaleString('en-IN')} | Commission: ${commissionPct ?? '-'}% (₹${Number(commissionAmt || 0).toLocaleString('en-IN')})`,
  });

  if (linkedLeadId) {
    await tx.execute(
      `UPDATE leads
       SET lead_status = 'project_won',
           qualification_status = 'qualified',
           service_track = ?,
           expected_budget_amount = COALESCE(?, expected_budget_amount),
           assigned_sales_exec_id = COALESCE(assigned_sales_exec_id, ?),
           updated_at = ?
       WHERE id = ?`,
      [DSA_LOAN_TRACK, requestedAmount, actorUser.id, now, linkedLeadId]
    );
    await logLeadActivity(
      {
        leadId: linkedLeadId,
        userId: actorUser.id,
        type: 'dsa_loan_confirmed',
        title: `Confirmed to Separate Zippy DSA Software (${savedCase.case_code})`,
        description: `Loan: ₹${requestedAmount.toLocaleString('en-IN')} · Est. Commission: ₹${Number(commissionAmt || 0).toLocaleString('en-IN')}`,
      },
      tx
    );
  }

  const notif = {
    category: 'dsa_loan_confirmed',
    title: `Confirmed for Zippy DSA App: ${savedCase.case_code}`,
    message: `${customerName} — ₹${requestedAmount.toLocaleString('en-IN')} (${loanType.replace(/_/g, ' ')}) pushed to Zippy DSA Software -> Loan Confirm Clients.`,
    actionUrl: '/sales?track=dsa_loan',
    meta: { dsa_loan_case_id: savedCase.id, case_code: savedCase.case_code },
  };
  await notifyRole('dsa_loan_officer', notif, tx);
  await notifyRole('ceo', notif, tx);
  if (assignedHandlerId && assignedHandlerId !== actorUser.id) {
    await notifyUser({ userId: assignedHandlerId, ...notif }, tx);
  }

  await logAudit({
    userId: actorUser.id,
    action: 'dsa_loan.client_confirmed',
    auditableType: 'DsaLoanCase',
    auditableId: savedCase.id,
    newValues: {
      case_code: savedCase.case_code,
      loan_type: loanType,
      requested_amount: requestedAmount,
      dsa_commission_amount: commissionAmt,
    },
    req,
  });

  return normalizeDsaCaseRow(savedCase);
}

/**
 * Applies loan processing, sanction, disbursement & commission payout updates
 * pushed back from the separate Zippy DSA Software app so Accountant & CEO stay synced.
 */
export async function applyCaseStatusUpdate(tx, existing, b = {}, actorUserId = null, req = null) {
  const now = nowSql();
  const nextStatus = b.case_status && VALID_CASE_STATUSES.includes(b.case_status) ? b.case_status : existing.case_status;
  const nextLoanType = b.loan_type && VALID_LOAN_TYPES.includes(b.loan_type) ? b.loan_type : existing.loan_type;
  const nextEmp = b.employment_type && VALID_EMPLOYMENT_TYPES.includes(b.employment_type)
    ? b.employment_type
    : b.employment_type === ''
      ? null
      : existing.employment_type;
  const nextCommStatus = b.commission_status && VALID_COMMISSION_STATUSES.includes(b.commission_status)
    ? b.commission_status
    : existing.commission_status;

  const reqAmt = b.requested_amount !== undefined ? Number(b.requested_amount || 0) : Number(existing.requested_amount || 0);
  const sancAmt = b.sanctioned_amount !== undefined ? parseNullableNumber(b.sanctioned_amount) : existing.sanctioned_amount;
  const disbAmt = b.disbursed_amount !== undefined ? parseNullableNumber(b.disbursed_amount) : existing.disbursed_amount;
  const commPct = b.dsa_commission_pct !== undefined ? parseNullableNumber(b.dsa_commission_pct) : existing.dsa_commission_pct;

  let commAmt = b.dsa_commission_amount !== undefined ? parseNullableNumber(b.dsa_commission_amount) : existing.dsa_commission_amount;
  if (b.dsa_commission_pct !== undefined && b.dsa_commission_amount === undefined && commPct !== null) {
    const base = Number(disbAmt ?? sancAmt ?? reqAmt ?? 0);
    commAmt = Number(((base * commPct) / 100).toFixed(2));
  }
  const tdsAmt = b.tds_deduction_amount !== undefined ? (parseNullableNumber(b.tds_deduction_amount) ?? 0) : Number(existing.tds_deduction_amount || 0);
  const netComm =
    b.net_commission_amount !== undefined
      ? parseNullableNumber(b.net_commission_amount)
      : commAmt !== null && commAmt !== undefined
        ? Math.max(0, Number((Number(commAmt) - tdsAmt).toFixed(2)))
        : existing.net_commission_amount;

  const loggedInAt =
    b.logged_in_at !== undefined
      ? normalizeDateStr(b.logged_in_at) || b.logged_in_at || null
      : nextStatus === 'logged_in_bank' && !existing.logged_in_at
        ? now
        : existing.logged_in_at;
  const sanctionedAt =
    b.sanctioned_at !== undefined
      ? normalizeDateStr(b.sanctioned_at) || b.sanctioned_at || null
      : nextStatus === 'sanctioned' && !existing.sanctioned_at
        ? now
        : existing.sanctioned_at;
  const disbursedAt =
    b.disbursed_at !== undefined
      ? normalizeDateStr(b.disbursed_at) || b.disbursed_at || null
      : ['disbursed', 'closed'].includes(nextStatus) && !existing.disbursed_at
        ? now
        : existing.disbursed_at;
  const commReceivedAt =
    b.commission_received_at !== undefined
      ? normalizeDateStr(b.commission_received_at) || b.commission_received_at || null
      : nextCommStatus === 'received' && !existing.commission_received_at
        ? now
        : existing.commission_received_at;

  await tx.execute(
    `UPDATE dsa_loan_cases
     SET customer_name = COALESCE(?, customer_name),
         customer_phone = COALESCE(?, customer_phone),
         customer_email = ?,
         city_location = ?,
         employment_type = ?,
         business_or_employer_name = ?,
         loan_type = ?,
         requested_amount = ?,
         monthly_income = ?,
         cibil_score = ?,
         requirements_notes = ?,
         required_docs_summary = ?,
         pan_number = ?,
         aadhaar_last4 = ?,
         date_of_birth = ?,
         residential_address = ?,
         co_applicant_name = ?,
         co_applicant_phone = ?,
         collateral_details = ?,
         bank_nbfc_partner = ?,
         bank_application_ref = ?,
         interest_rate = ?,
         tenure_months = ?,
         sanctioned_amount = ?,
         sanction_letter_ref = ?,
         sanctioned_at = ?,
         disbursed_amount = ?,
         lan_account_no = ?,
         disbursed_at = ?,
         dsa_commission_pct = ?,
         dsa_commission_amount = ?,
         tds_deduction_amount = ?,
         net_commission_amount = ?,
         commission_status = ?,
         commission_payment_method = ?,
         commission_utr = ?,
         commission_received_at = ?,
         case_status = ?,
         assigned_handler_id = ?,
         internal_notes = ?,
         logged_in_at = ?,
         updated_at = ?
     WHERE id = ?`,
    [
      b.customer_name?.trim() || null,
      b.customer_phone?.trim() || null,
      b.customer_email !== undefined ? (b.customer_email?.trim() || null) : existing.customer_email,
      b.city_location !== undefined ? (b.city_location?.trim() || null) : existing.city_location,
      nextEmp,
      b.business_or_employer_name !== undefined ? (b.business_or_employer_name?.trim() || null) : existing.business_or_employer_name,
      nextLoanType,
      reqAmt,
      b.monthly_income !== undefined ? parseNullableNumber(b.monthly_income) : existing.monthly_income,
      b.cibil_score !== undefined ? (b.cibil_score ? Number(b.cibil_score) : null) : existing.cibil_score,
      b.requirements_notes !== undefined ? (b.requirements_notes?.trim() || null) : existing.requirements_notes,
      b.required_docs_summary !== undefined ? (b.required_docs_summary?.trim() || null) : existing.required_docs_summary,
      b.pan_number !== undefined ? (b.pan_number?.trim() ? b.pan_number.trim().toUpperCase() : null) : existing.pan_number,
      b.aadhaar_last4 !== undefined ? (b.aadhaar_last4?.trim() || null) : existing.aadhaar_last4,
      b.date_of_birth !== undefined ? normalizeDateStr(b.date_of_birth) : existing.date_of_birth,
      b.residential_address !== undefined ? (b.residential_address?.trim() || null) : existing.residential_address,
      b.co_applicant_name !== undefined ? (b.co_applicant_name?.trim() || null) : existing.co_applicant_name,
      b.co_applicant_phone !== undefined ? (b.co_applicant_phone?.trim() || null) : existing.co_applicant_phone,
      b.collateral_details !== undefined ? (b.collateral_details?.trim() || null) : existing.collateral_details,
      b.bank_nbfc_partner !== undefined ? (b.bank_nbfc_partner?.trim() || null) : existing.bank_nbfc_partner,
      b.bank_application_ref !== undefined ? (b.bank_application_ref?.trim() || null) : existing.bank_application_ref,
      b.interest_rate !== undefined ? parseNullableNumber(b.interest_rate) : existing.interest_rate,
      b.tenure_months !== undefined ? (b.tenure_months ? Number(b.tenure_months) : null) : existing.tenure_months,
      sancAmt,
      b.sanction_letter_ref !== undefined ? (b.sanction_letter_ref?.trim() || null) : existing.sanction_letter_ref,
      sanctionedAt,
      disbAmt,
      b.lan_account_no !== undefined ? (b.lan_account_no?.trim() || null) : existing.lan_account_no,
      disbursedAt,
      commPct,
      commAmt,
      tdsAmt,
      netComm,
      nextCommStatus,
      b.commission_payment_method !== undefined ? (b.commission_payment_method?.trim() || null) : existing.commission_payment_method,
      b.commission_utr !== undefined ? (b.commission_utr?.trim() || null) : existing.commission_utr,
      commReceivedAt,
      nextStatus,
      b.assigned_handler_id !== undefined ? (b.assigned_handler_id ? Number(b.assigned_handler_id) : null) : existing.assigned_handler_id,
      b.internal_notes !== undefined ? (b.internal_notes?.trim() || null) : existing.internal_notes,
      loggedInAt,
      now,
      existing.id,
    ]
  );

  if (b.case_status && b.case_status !== existing.case_status) {
    await recordDsaLoanActivity(tx, {
      caseId: existing.id,
      actorUserId,
      type: 'stage_change',
      title: `Zippy DSA App Stage -> ${nextStatus.replace(/_/g, ' ').toUpperCase()}`,
      notes:
        nextStatus === 'sanctioned' && sancAmt
          ? `Sanctioned: ₹${Number(sancAmt).toLocaleString('en-IN')} (${b.bank_nbfc_partner || existing.bank_nbfc_partner || 'Bank'})`
          : ['disbursed', 'closed'].includes(nextStatus) && disbAmt
            ? `Disbursed: ₹${Number(disbAmt).toLocaleString('en-IN')} | LAN: ${b.lan_account_no || existing.lan_account_no || '-'}`
            : b.activity_note?.trim() || null,
    });
  }

  if (nextCommStatus === 'received' && existing.commission_status !== 'received') {
    const finalCommAmt = Number(netComm ?? commAmt ?? 0);
    await recordDsaLoanActivity(tx, {
      caseId: existing.id,
      actorUserId,
      type: 'commission_received',
      title: `DSA Commission Paid / Credited (₹${finalCommAmt.toLocaleString('en-IN')})`,
      notes: `UTR: ${b.commission_utr || existing.commission_utr || 'Bank Payout'} | Synced to Accountant`,
    });

    await notifyRole(
      'accountant',
      {
        category: 'dsa_commission_credited',
        title: `DSA Commission Received: ${existing.case_code}`,
        message: `${existing.customer_name} — ₹${finalCommAmt.toLocaleString('en-IN')} credited & synced from Zippy DSA App.`,
        actionUrl: '/accountant?tab=clients_revenue&track=dsa_loan',
        meta: { dsa_loan_case_id: existing.id, amount: finalCommAmt },
      },
      tx
    );
  } else if (b.activity_note?.trim()) {
    await recordDsaLoanActivity(tx, {
      caseId: existing.id,
      actorUserId,
      type: 'application_update',
      title: 'Synced Update from Zippy DSA Software',
      notes: b.activity_note.trim(),
    });
  }

  await logAudit({
    userId: actorUserId,
    action: 'dsa_loan.synced_status',
    auditableType: 'DsaLoanCase',
    auditableId: existing.id,
    newValues: { case_status: nextStatus, commission_status: nextCommStatus, disbursed_amount: disbAmt, net_commission_amount: netComm },
    req,
  });

  const updated = await tx.queryOne(
    `SELECT c.*, cu.name AS confirmed_by_name, hu.name AS assigned_handler_name
     FROM dsa_loan_cases c
     LEFT JOIN users cu ON cu.id = c.confirmed_by_user_id
     LEFT JOIN users hu ON hu.id = c.assigned_handler_id
     WHERE c.id = ?`,
    [existing.id]
  );
  return normalizeDsaCaseRow(updated);
}
