import { nowSql } from '../utils/crypto.js';
import { parseNullableNumber } from '../utils/trackAccess.js';
import { notifyRole, notifyUser } from './auditLogger.js';

export const LOAN_TYPES = [
  { key: 'home_loan', label: 'Home Loan', shortLabel: 'Home Loan', icon: 'bi-house-heart-fill', color: 'primary' },
  { key: 'personal_loan', label: 'Personal Loan', shortLabel: 'Personal Loan', icon: 'bi-person-check-fill', color: 'info' },
  { key: 'business_loan', label: 'Business Loan', shortLabel: 'Business Loan', icon: 'bi-briefcase-fill', color: 'success' },
  { key: 'loan_against_property', label: 'Loan Against Property (LAP)', shortLabel: 'LAP / Mortgage', icon: 'bi-building-fill-check', color: 'warning' },
  { key: 'vehicle_loan', label: 'Vehicle / Car Loan', shortLabel: 'Vehicle Loan', icon: 'bi-car-front-fill', color: 'danger' },
  { key: 'education_loan', label: 'Education Loan', shortLabel: 'Education Loan', icon: 'bi-mortarboard-fill', color: 'secondary' },
  { key: 'balance_transfer', label: 'Balance Transfer / Top-Up', shortLabel: 'Balance Transfer', icon: 'bi-arrow-left-right', color: 'dark' },
  { key: 'other', label: 'Other Loan', shortLabel: 'Other', icon: 'bi-cash-coin', color: 'secondary' },
];

export const VALID_LOAN_TYPES = LOAN_TYPES.map((t) => t.key);

export const VALID_LOAN_STATUSES = [
  'new_enquiry',
  'docs_pending',
  'logged_in_bank',
  'sanctioned',
  'disbursed',
  'rejected',
  'closed',
];

export const VALID_EMPLOYMENT_TYPES = ['salaried', 'self_employed', 'business_owner', 'professional'];
export const VALID_COMMISSION_STATUSES = ['pending', 'invoiced', 'received'];

export const BANK_PARTNERS = [
  'HDFC Bank',
  'State Bank of India (SBI)',
  'ICICI Bank',
  'Axis Bank',
  'Kotak Mahindra Bank',
  'Bajaj Finserv',
  'Tata Capital',
  'IDFC First Bank',
  'Bank of Baroda',
  'IndusInd Bank',
  'LIC Housing Finance',
  'Cholamandalam Finance',
];

/** Infers a DSA loan type key from free-text requirements or explicit hint. */
export function inferLoanType(input = '') {
  const raw = String(input || '').trim().toLowerCase();
  if (VALID_LOAN_TYPES.includes(raw)) return raw;
  if (/(home loan|housing|flat|plot purchase|home construction)/.test(raw)) return 'home_loan';
  if (/(lap|loan against property|mortgage|property loan)/.test(raw)) return 'loan_against_property';
  if (/(business loan|msme|working capital|od|cc limit|machinery)/.test(raw)) return 'business_loan';
  if (/(vehicle|car loan|auto loan|commercial vehicle|bike loan)/.test(raw)) return 'vehicle_loan';
  if (/(education|student|abroad study)/.test(raw)) return 'education_loan';
  if (/(balance transfer|top up|top-up|bt )/.test(raw)) return 'balance_transfer';
  if (/(personal loan|salary loan|instant loan)/.test(raw)) return 'personal_loan';
  return 'personal_loan';
}

/** Computes DSA commission INR when percentage is supplied and explicit amount is omitted. */
export function computeCommissionAmount({
  explicitAmount,
  commissionPct,
  disbursedAmount,
  sanctionedAmount,
  requestedAmount,
}) {
  const parsedExplicit = parseNullableNumber(explicitAmount);
  if (parsedExplicit !== null) return Number(parsedExplicit.toFixed(2));
  const pct = parseNullableNumber(commissionPct);
  if (pct === null || pct <= 0) return null;
  const base =
    parseNullableNumber(disbursedAmount)
    ?? parseNullableNumber(sanctionedAmount)
    ?? parseNullableNumber(requestedAmount)
    ?? 0;
  if (base <= 0) return null;
  return Number(((base * pct) / 100).toFixed(2));
}

export async function generateDsaCaseCode(tx) {
  const row = await tx.queryOne('SELECT COUNT(*) AS cnt FROM dsa_loan_cases');
  const seq = Number(row?.cnt || 0) + 1;
  const suffix = Math.random().toString(36).slice(2, 5).toUpperCase();
  return `ZIP-DSA-${String(seq).padStart(3, '0')}-${suffix}`;
}

export async function recordDsaLoanActivity(tx, { caseId, actorUserId = null, type = 'update', title, notes = null }) {
  await tx.execute(
    `INSERT INTO dsa_loan_activities (dsa_loan_case_id, actor_user_id, activity_type, title, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [caseId, actorUserId || null, type, title, notes || null, nowSql()]
  );
}

/**
 * Resolves the default active DSA loan officer user ID when no explicit handler is chosen.
 */
async function resolveDefaultLoanHandlerId(tx, explicitHandlerId) {
  if (explicitHandlerId) return Number(explicitHandlerId);
  const officer = await tx.queryOne(
    `SELECT u.id FROM users u
     INNER JOIN role_user ru ON ru.user_id = u.id
     INNER JOIN roles r ON r.id = ru.role_id
     WHERE u.is_active = 1 AND r.slug = 'dsa_loan_officer'
     ORDER BY u.id ASC LIMIT 1`
  );
  return officer?.id || null;
}

/**
 * Creates a DSA loan case (standalone or linked to a CRM lead). Idempotent per linked_lead_id.
 */
export async function createOrSyncDsaLoanCase(tx, data, actorUserId = null) {
  const linkedLeadId = data.linked_lead_id ? Number(data.linked_lead_id) : null;
  if (linkedLeadId) {
    const existing = await tx.queryOne('SELECT * FROM dsa_loan_cases WHERE linked_lead_id = ?', [linkedLeadId]);
    if (existing) {
      return { loanCase: existing, created: false };
    }
  }

  const now = nowSql();
  const caseCode = await generateDsaCaseCode(tx);
  const loanType = VALID_LOAN_TYPES.includes(data.loan_type)
    ? data.loan_type
    : inferLoanType(data.loan_type || data.requirements_notes);
  const caseStatus = VALID_LOAN_STATUSES.includes(data.case_status) ? data.case_status : 'new_enquiry';
  const employmentType = VALID_EMPLOYMENT_TYPES.includes(data.employment_type) ? data.employment_type : null;
  const commissionStatus = VALID_COMMISSION_STATUSES.includes(data.commission_status)
    ? data.commission_status
    : 'pending';

  const requestedAmount = parseNullableNumber(data.requested_amount) ?? 0;
  const sanctionedAmount = parseNullableNumber(data.sanctioned_amount);
  const disbursedAmount = parseNullableNumber(data.disbursed_amount);
  const commissionPct = parseNullableNumber(data.dsa_commission_pct);
  const commissionAmount = computeCommissionAmount({
    explicitAmount: data.dsa_commission_amount,
    commissionPct,
    disbursedAmount,
    sanctionedAmount,
    requestedAmount,
  });

  const handlerId = await resolveDefaultLoanHandlerId(tx, data.assigned_handler_id);

  const ins = await tx.execute(
    `INSERT INTO dsa_loan_cases (
       case_code, linked_lead_id, customer_name, customer_phone, customer_email,
       business_or_employer_name, city_location, loan_type,
       requested_amount, sanctioned_amount, disbursed_amount, monthly_income, cibil_score,
       employment_type, bank_nbfc_partner, interest_rate, tenure_months,
       dsa_commission_pct, dsa_commission_amount, commission_status,
       case_status, assigned_handler_id, source_channel, requirements_notes, internal_notes,
       logged_in_at, sanctioned_at, disbursed_at, commission_received_at,
       created_by_user_id, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      caseCode,
      linkedLeadId,
      String(data.customer_name || 'Loan Customer').trim(),
      String(data.customer_phone || '').trim(),
      data.customer_email?.trim() || null,
      data.business_or_employer_name?.trim() || null,
      data.city_location?.trim() || null,
      loanType,
      requestedAmount,
      sanctionedAmount,
      disbursedAmount,
      parseNullableNumber(data.monthly_income),
      parseNullableNumber(data.cibil_score),
      employmentType,
      data.bank_nbfc_partner?.trim() || null,
      parseNullableNumber(data.interest_rate),
      parseNullableNumber(data.tenure_months),
      commissionPct,
      commissionAmount,
      commissionStatus,
      caseStatus,
      handlerId,
      data.source_channel?.trim() || 'direct',
      data.requirements_notes?.trim() || null,
      data.internal_notes?.trim() || null,
      caseStatus === 'logged_in_bank' ? now : null,
      caseStatus === 'sanctioned' ? now : null,
      caseStatus === 'disbursed' ? now : null,
      commissionStatus === 'received' ? now : null,
      actorUserId || null,
      now,
      now,
    ]
  );

  const loanCase = await tx.queryOne('SELECT * FROM dsa_loan_cases WHERE id = ?', [ins.insertId]);

  await recordDsaLoanActivity(tx, {
    caseId: loanCase.id,
    actorUserId,
    type: 'case_created',
    title: `DSA Loan Case created (${caseCode})`,
    notes: `${loanType.replace(/_/g, ' ').toUpperCase()} · Requested ₹${Number(requestedAmount).toLocaleString('en-IN')}${loanCase.bank_nbfc_partner ? ` · ${loanCase.bank_nbfc_partner}` : ''}`,
  });

  if (handlerId && handlerId !== actorUserId) {
    await notifyUser(
      {
        userId: handlerId,
        category: 'dsa_loan_assigned',
        title: `New DSA Loan Case: ${loanCase.customer_name}`,
        message: `${caseCode} (${loanType.replace(/_/g, ' ')}) — Requested ₹${Number(requestedAmount).toLocaleString('en-IN')}.`,
        actionUrl: '/dsa-loans',
        meta: { dsa_loan_case_id: loanCase.id, loan_type: loanType },
      },
      tx
    );
  }

  if (commissionStatus === 'received' && Number(commissionAmount || 0) > 0) {
    const revPayload = {
      category: 'dsa_commission_received',
      title: `DSA Loan Commission Received: ${loanCase.customer_name}`,
      message: `${caseCode} (${loanCase.bank_nbfc_partner || 'Bank Partner'}) commission ₹${Number(commissionAmount).toLocaleString('en-IN')} recorded in Accountant Revenue.`,
      actionUrl: '/accountant?tab=clients_revenue&track=dsa_loan',
      meta: { dsa_loan_case_id: loanCase.id, service_track: 'dsa_loan', amount: commissionAmount },
    };
    await notifyRole('accountant', revPayload, tx);
    await notifyRole('finance_employee', revPayload, tx);
  }

  return { loanCase, created: true };
}
