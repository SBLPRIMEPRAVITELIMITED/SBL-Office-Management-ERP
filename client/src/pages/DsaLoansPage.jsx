import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiFetch, formatInr } from '../api/client.js';
import Layout from '../components/Layout.jsx';
import {
  BANK_PARTNERS,
  COMMISSION_STATUS_META,
  EMPLOYMENT_TYPES,
  LOAN_STATUS_LIST,
  LOAN_STATUS_META,
  LOAN_TYPES,
  LOAN_TYPE_MAP,
} from '../config/dsaLoans.js';

const EMPTY_CASE_FORM = {
  id: null,
  customer_name: '',
  customer_phone: '',
  customer_email: '',
  business_or_employer_name: '',
  city_location: '',
  loan_type: 'home_loan',
  requested_amount: '',
  sanctioned_amount: '',
  disbursed_amount: '',
  monthly_income: '',
  cibil_score: '',
  employment_type: 'salaried',
  bank_nbfc_partner: '',
  interest_rate: '',
  tenure_months: '',
  dsa_commission_pct: '',
  dsa_commission_amount: '',
  commission_status: 'pending',
  case_status: 'new_enquiry',
  assigned_handler_id: '',
  source_channel: 'direct',
  requirements_notes: '',
  internal_notes: '',
  also_create_crm_lead: true,
  activity_note: '',
};

function computeAutoCommission(form) {
  const pct = Number(form.dsa_commission_pct);
  if (!Number.isFinite(pct) || pct <= 0) return '';
  const base =
    Number(form.disbursed_amount) ||
    Number(form.sanctioned_amount) ||
    Number(form.requested_amount) ||
    0;
  if (base <= 0) return '';
  return String(Number(((base * pct) / 100).toFixed(2)));
}

export default function DsaLoansPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [loanTypeFilter, setLoanTypeFilter] = useState(searchParams.get('loan_type') || '');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || '');
  const [bankFilter, setBankFilter] = useState('');
  const [search, setSearch] = useState('');

  const [data, setData] = useState({
    stats: { by_loan_type: {} },
    cases: [],
    importable_leads: [],
    handlers: [],
  });
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_CASE_FORM);
  const [saving, setSaving] = useState(false);
  const [activeTimelineCase, setActiveTimelineCase] = useState(null);
  const [activities, setActivities] = useState([]);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    const pType = searchParams.get('loan_type') || '';
    const pStatus = searchParams.get('status') || '';
    if (pType !== loanTypeFilter) setLoanTypeFilter(pType);
    if (pStatus !== statusFilter) setStatusFilter(pStatus);
  }, [searchParams]);

  const load = async (
    nextType = loanTypeFilter,
    nextStatus = statusFilter,
    nextBank = bankFilter,
    nextSearch = search
  ) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (nextType) qs.set('loan_type', nextType);
      if (nextStatus) qs.set('case_status', nextStatus);
      if (nextBank.trim()) qs.set('bank', nextBank.trim());
      if (nextSearch.trim()) qs.set('search', nextSearch.trim());
      const res = await apiFetch(`/dsa-loans/dashboard${qs.toString() ? `?${qs.toString()}` : ''}`);
      setData(res);
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(loanTypeFilter, statusFilter, bankFilter, search);
  }, [loanTypeFilter, statusFilter]);

  const updateFilterParams = (nextType, nextStatus) => {
    setLoanTypeFilter(nextType);
    setStatusFilter(nextStatus);
    const next = new URLSearchParams();
    if (nextType) next.set('loan_type', nextType);
    if (nextStatus) next.set('status', nextStatus);
    setSearchParams(next, { replace: true });
  };

  const openCreateForm = () => {
    setErr('');
    setMsg('');
    setForm({
      ...EMPTY_CASE_FORM,
      loan_type: loanTypeFilter || 'home_loan',
    });
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openEditForm = (c) => {
    setErr('');
    setMsg('');
    setForm({
      id: c.id,
      customer_name: c.customer_name || '',
      customer_phone: c.customer_phone || '',
      customer_email: c.customer_email || '',
      business_or_employer_name: c.business_or_employer_name || '',
      city_location: c.city_location || '',
      loan_type: c.loan_type || 'personal_loan',
      requested_amount: c.requested_amount ?? '',
      sanctioned_amount: c.sanctioned_amount ?? '',
      disbursed_amount: c.disbursed_amount ?? '',
      monthly_income: c.monthly_income ?? '',
      cibil_score: c.cibil_score ?? '',
      employment_type: c.employment_type || 'salaried',
      bank_nbfc_partner: c.bank_nbfc_partner || '',
      interest_rate: c.interest_rate ?? '',
      tenure_months: c.tenure_months ?? '',
      dsa_commission_pct: c.dsa_commission_pct ?? '',
      dsa_commission_amount: c.dsa_commission_amount ?? '',
      commission_status: c.commission_status || 'pending',
      case_status: c.case_status || 'new_enquiry',
      assigned_handler_id: c.assigned_handler_id ? String(c.assigned_handler_id) : '',
      source_channel: c.source_channel || 'direct',
      requirements_notes: c.requirements_notes || '',
      internal_notes: c.internal_notes || '',
      also_create_crm_lead: false,
      activity_note: '',
    });
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFieldWithCommission = (field, value) => {
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      if (['dsa_commission_pct', 'requested_amount', 'sanctioned_amount', 'disbursed_amount'].includes(field)) {
        const autoAmt = computeAutoCommission(next);
        if (autoAmt !== '') next.dsa_commission_amount = autoAmt;
      }
      return next;
    });
  };

  const handleSaveCase = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      const payload = { ...form };
      delete payload.id;
      if (!form.id) {
        const res = await apiFetch('/dsa-loans/cases', { method: 'POST', body: payload });
        setMsg(res.message);
      } else {
        const res = await apiFetch(`/dsa-loans/cases/${form.id}`, { method: 'PATCH', body: payload });
        setMsg(res.message);
      }
      setShowForm(false);
      await load(loanTypeFilter, statusFilter, bankFilter, search);
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSaving(false);
    }
  };

  const handleImportLead = async (leadId) => {
    setMsg('');
    setErr('');
    try {
      const res = await apiFetch(`/dsa-loans/import-lead/${leadId}`, { method: 'POST', body: {} });
      setMsg(res.message);
      await load(loanTypeFilter, statusFilter, bankFilter, search);
    } catch (e) {
      setErr(e.message);
    }
  };

  const openTimeline = async (loanCase) => {
    setActiveTimelineCase(loanCase);
    setNoteTitle('');
    setNoteBody('');
    try {
      const res = await apiFetch(`/dsa-loans/cases/${loanCase.id}`);
      setActiveTimelineCase(res.loan_case);
      setActivities(res.activities || []);
    } catch (e) {
      setErr(e.message);
    }
  };

  const handleAddActivity = async (e) => {
    e.preventDefault();
    if (!activeTimelineCase) return;
    try {
      const res = await apiFetch(`/dsa-loans/cases/${activeTimelineCase.id}/activities`, {
        method: 'POST',
        body: {
          title: noteTitle.trim() || 'Follow-up Note',
          notes: noteBody.trim(),
        },
      });
      setActivities(res.activities || []);
      setNoteTitle('');
      setNoteBody('');
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const s = data.stats || {};
  const byType = s.by_loan_type || {};
  const activeCount = (s.new_enquiry || 0) + (s.docs_pending || 0) + (s.logged_in_bank || 0);

  return (
    <Layout title="Zippy DSA Loan Services — Loan Pipeline, Banks & Commissions">
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
        <div>
          <span className="badge mb-1 text-white" style={{ backgroundColor: '#6f42c1' }}>
            <i className="bi bi-bank2 me-1" />
            ZIPPY DSA LOAN SERVICES
          </span>
          <h4 className="fw-bold mb-1">Loan Applications, Bank / NBFC Logins &amp; Commission Tracker</h4>
          <p className="text-secondary small mb-0">
            Manage Home, Personal, Business, LAP, Vehicle &amp; Education loans across partner Banks &amp; NBFCs — received commissions auto-sync to Accountant.
          </p>
        </div>
        <div className="d-flex flex-wrap gap-2">
          {(loanTypeFilter || statusFilter || bankFilter || search) && (
            <button
              type="button"
              className="btn btn-outline-secondary"
              onClick={() => {
                setBankFilter('');
                setSearch('');
                updateFilterParams('', '');
                load('', '', '', '');
              }}
            >
              Reset Filters
            </button>
          )}
          <button type="button" className="btn btn-primary fw-semibold" onClick={openCreateForm}>
            <i className="bi bi-plus-circle-fill me-1" />
            Add DSA Loan Case
          </button>
        </div>
      </div>

      {msg && <div className="alert alert-success py-2">{msg}</div>}
      {err && <div className="alert alert-danger py-2">{err}</div>}

      {/* Create / Edit DSA Loan Case Form */}
      {showForm && (
        <div className="zippy-card bg-body p-4 mb-4 border border-2" style={{ borderColor: '#6f42c1' }}>
          <div className="d-flex justify-content-between align-items-center mb-3">
            <h5 className="fw-bold mb-0">
              <i className="bi bi-bank2 me-2" style={{ color: '#6f42c1' }} />
              {form.id ? 'Update DSA Loan Case & Bank / Commission Details' : 'Create New DSA Loan Case'}
            </h5>
            <button type="button" className="btn-close" onClick={() => setShowForm(false)} />
          </div>

          <form onSubmit={handleSaveCase} className="row g-3">
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Customer Name *</label>
              <input
                type="text"
                className="form-control"
                value={form.customer_name}
                onChange={(e) => setForm({ ...form, customer_name: e.target.value })}
                placeholder="Borrower full name"
                required
              />
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Mobile / WhatsApp Number *</label>
              <input
                type="text"
                className="form-control"
                value={form.customer_phone}
                onChange={(e) => setForm({ ...form, customer_phone: e.target.value })}
                placeholder="+919876543210"
                required
              />
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Email</label>
              <input
                type="email"
                className="form-control"
                value={form.customer_email}
                onChange={(e) => setForm({ ...form, customer_email: e.target.value })}
                placeholder="customer@email.com"
              />
            </div>

            <div className="col-md-4">
              <label className="form-label small fw-semibold">Loan Type *</label>
              <select
                className="form-select fw-semibold"
                value={form.loan_type}
                onChange={(e) => setForm({ ...form, loan_type: e.target.value })}
              >
                {LOAN_TYPES.map((lt) => (
                  <option key={lt.key} value={lt.key}>{lt.label}</option>
                ))}
              </select>
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Requested Loan Amount (INR) *</label>
              <input
                type="number"
                className="form-control fw-bold"
                value={form.requested_amount}
                onChange={(e) => handleFieldWithCommission('requested_amount', e.target.value)}
                placeholder="e.g. 2500000"
                required
              />
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Bank / NBFC Partner</label>
              <input
                type="text"
                list="zippyBankPartners"
                className="form-control"
                value={form.bank_nbfc_partner}
                onChange={(e) => setForm({ ...form, bank_nbfc_partner: e.target.value })}
                placeholder="e.g. HDFC Bank, SBI, Bajaj Finserv"
              />
              <datalist id="zippyBankPartners">
                {BANK_PARTNERS.map((b) => <option key={b} value={b} />)}
              </datalist>
            </div>

            <div className="col-md-3">
              <label className="form-label small fw-semibold">Employment Type</label>
              <select
                className="form-select"
                value={form.employment_type}
                onChange={(e) => setForm({ ...form, employment_type: e.target.value })}
              >
                {EMPLOYMENT_TYPES.map((et) => (
                  <option key={et.key} value={et.key}>{et.label}</option>
                ))}
              </select>
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Company / Business Name</label>
              <input
                type="text"
                className="form-control"
                value={form.business_or_employer_name}
                onChange={(e) => setForm({ ...form, business_or_employer_name: e.target.value })}
                placeholder="Employer or MSME name"
              />
            </div>
            <div className="col-md-2">
              <label className="form-label small fw-semibold">Monthly Income (INR)</label>
              <input
                type="number"
                className="form-control"
                value={form.monthly_income}
                onChange={(e) => setForm({ ...form, monthly_income: e.target.value })}
              />
            </div>
            <div className="col-md-2">
              <label className="form-label small fw-semibold">CIBIL Score</label>
              <input
                type="number"
                className="form-control"
                value={form.cibil_score}
                onChange={(e) => setForm({ ...form, cibil_score: e.target.value })}
                placeholder="e.g. 765"
              />
            </div>
            <div className="col-md-2">
              <label className="form-label small fw-semibold">City</label>
              <input
                type="text"
                className="form-control"
                value={form.city_location}
                onChange={(e) => setForm({ ...form, city_location: e.target.value })}
                placeholder="Hyderabad"
              />
            </div>

            <div className="col-md-3">
              <label className="form-label small fw-semibold">Loan Stage</label>
              <select
                className="form-select fw-semibold"
                value={form.case_status}
                onChange={(e) => setForm({ ...form, case_status: e.target.value })}
              >
                {LOAN_STATUS_LIST.map((st) => (
                  <option key={st.key} value={st.key}>{st.label}</option>
                ))}
              </select>
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Sanctioned Amount (INR)</label>
              <input
                type="number"
                className="form-control"
                value={form.sanctioned_amount}
                onChange={(e) => handleFieldWithCommission('sanctioned_amount', e.target.value)}
              />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Disbursed Amount (INR)</label>
              <input
                type="number"
                className="form-control"
                value={form.disbursed_amount}
                onChange={(e) => handleFieldWithCommission('disbursed_amount', e.target.value)}
              />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Interest Rate (%) / Tenure (Mo)</label>
              <div className="input-group">
                <input
                  type="number"
                  step="0.01"
                  className="form-control"
                  placeholder="ROI %"
                  value={form.interest_rate}
                  onChange={(e) => setForm({ ...form, interest_rate: e.target.value })}
                />
                <input
                  type="number"
                  className="form-control"
                  placeholder="Months"
                  value={form.tenure_months}
                  onChange={(e) => setForm({ ...form, tenure_months: e.target.value })}
                />
              </div>
            </div>

            <div className="col-md-3">
              <label className="form-label small fw-semibold">DSA Commission %</label>
              <input
                type="number"
                step="0.01"
                className="form-control"
                value={form.dsa_commission_pct}
                onChange={(e) => handleFieldWithCommission('dsa_commission_pct', e.target.value)}
                placeholder="e.g. 1.25"
              />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">DSA Commission Amount (INR)</label>
              <input
                type="number"
                step="0.01"
                className="form-control fw-bold text-success"
                value={form.dsa_commission_amount}
                onChange={(e) => setForm({ ...form, dsa_commission_amount: e.target.value })}
                placeholder="Auto or manual"
              />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Commission Payout Status</label>
              <select
                className="form-select"
                value={form.commission_status}
                onChange={(e) => setForm({ ...form, commission_status: e.target.value })}
              >
                <option value="pending">Pending</option>
                <option value="invoiced">Invoiced to Bank</option>
                <option value="received">Received (Syncs to Accountant)</option>
              </select>
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Assigned Loan Officer</label>
              <select
                className="form-select"
                value={form.assigned_handler_id}
                onChange={(e) => setForm({ ...form, assigned_handler_id: e.target.value })}
              >
                <option value="">Auto-Assign DSA Officer</option>
                {(data.handlers || []).map((h) => (
                  <option key={h.id} value={h.id}>{h.name} ({h.role_name})</option>
                ))}
              </select>
            </div>

            <div className="col-12">
              <label className="form-label small fw-semibold">Borrower Requirements &amp; Document Notes</label>
              <textarea
                rows={2}
                className="form-control"
                value={form.requirements_notes}
                onChange={(e) => setForm({ ...form, requirements_notes: e.target.value })}
                placeholder="Property value, ITR/payslip status, existing EMIs, bank login remarks..."
              />
            </div>

            {!form.id && (
              <div className="col-12">
                <div className="form-check">
                  <input
                    id="dsaCreateCrmLead"
                    type="checkbox"
                    className="form-check-input"
                    checked={form.also_create_crm_lead}
                    onChange={(e) => setForm({ ...form, also_create_crm_lead: e.target.checked })}
                  />
                  <label htmlFor="dsaCreateCrmLead" className="form-check-label small fw-semibold">
                    Also record in Centralized CRM Leads (Zippy DSA Loan Services)
                  </label>
                </div>
              </div>
            )}

            {form.id && (
              <div className="col-12">
                <label className="form-label small fw-semibold">Activity / Stage Update Note</label>
                <input
                  type="text"
                  className="form-control"
                  value={form.activity_note}
                  onChange={(e) => setForm({ ...form, activity_note: e.target.value })}
                  placeholder="Optional remark added to case timeline..."
                />
              </div>
            )}

            <div className="col-12 d-flex justify-content-end gap-2">
              <button type="button" className="btn btn-outline-secondary" onClick={() => setShowForm(false)}>
                Cancel
              </button>
              <button type="submit" disabled={saving} className="btn btn-primary fw-semibold">
                {saving ? 'Saving...' : form.id ? 'Update Loan Case' : 'Create Loan Case'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* KPI Strip */}
      <div className="row g-3 mb-4">
        <div className="col-6 col-lg-3">
          <div className="zippy-card bg-body p-3 h-100">
            <div className="small text-secondary">Total Loan Cases</div>
            <div className="fs-3 fw-bold">{s.total_cases || 0}</div>
            <div className="small text-secondary">Active / Bank Login: <strong>{activeCount}</strong></div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="zippy-card bg-body p-3 h-100">
            <div className="small text-secondary">Sanctioned &amp; Disbursed</div>
            <div className="fs-3 fw-bold text-primary">{(s.sanctioned || 0) + (s.disbursed || 0)}</div>
            <div className="small text-secondary">Sanctioned: {formatInr(s.total_sanctioned_amount)}</div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="zippy-card bg-body p-3 h-100">
            <div className="small text-secondary">Total Loan Disbursed</div>
            <div className="fs-3 fw-bold text-success">{formatInr(s.total_disbursed_amount)}</div>
            <div className="small text-secondary">Requested: {formatInr(s.total_requested_amount)}</div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="zippy-card bg-body p-3 h-100">
            <div className="small text-secondary">DSA Commission Earned</div>
            <div className="fs-3 fw-bold text-success">{formatInr(s.total_commission_received)}</div>
            <div className="small text-secondary">Pipeline Expected: {formatInr(s.total_commission_expected)}</div>
          </div>
        </div>
      </div>

      {/* Loan Types Quick Cards */}
      <div className="row g-2 mb-4">
        {LOAN_TYPES.filter((lt) => lt.key !== 'other' || (byType[lt.key]?.count || 0) > 0).map((lt) => {
          const stat = byType[lt.key] || { count: 0, requested_amount: 0, disbursed_amount: 0 };
          const active = loanTypeFilter === lt.key;
          return (
            <div className="col-6 col-md-4 col-xl" key={lt.key}>
              <button
                type="button"
                onClick={() => updateFilterParams(active ? '' : lt.key, statusFilter)}
                className={`w-100 text-start zippy-card bg-body p-3 border-2 ${active ? `border-${lt.color} shadow-sm` : ''}`}
              >
                <div className="d-flex justify-content-between align-items-center mb-1">
                  <span className={`badge bg-${lt.color}-subtle text-${lt.color}`}>
                    <i className={`bi ${lt.icon} me-1`} />
                    {lt.shortLabel}
                  </span>
                  {active && <i className={`bi bi-check-circle-fill text-${lt.color}`} />}
                </div>
                <div className="fs-4 fw-bold">{stat.count}</div>
                <div className="text-secondary text-truncate" style={{ fontSize: '.72rem' }}>
                  {stat.disbursed_amount > 0 ? `Disb: ${formatInr(stat.disbursed_amount)}` : `Req: ${formatInr(stat.requested_amount)}`}
                </div>
              </button>
            </div>
          );
        })}
      </div>

      {/* Importable CRM Leads from Digital Marketing / WhatsApp / Sales */}
      {(data.importable_leads || []).length > 0 && (
        <div className="zippy-card bg-body p-3 mb-4 border border-info">
          <div className="d-flex justify-content-between align-items-center mb-2">
            <h6 className="fw-bold mb-0 text-info">
              <i className="bi bi-inbox-fill me-2" />
              Incoming DSA Loan CRM Enquiries Ready to Process ({data.importable_leads.length})
            </h6>
          </div>
          <div className="d-flex flex-wrap gap-2">
            {data.importable_leads.map((l) => (
              <div key={l.id} className="border rounded-3 px-3 py-2 d-flex align-items-center gap-3 bg-body-tertiary">
                <div className="small">
                  <div className="fw-bold">{l.customer_name} · {l.lead_code}</div>
                  <div className="text-secondary">
                    {l.phone_e164}
                    {l.expected_budget_amount ? ` · ${formatInr(l.expected_budget_amount)}` : ''}
                  </div>
                </div>
                <button type="button" className="btn btn-sm btn-primary" onClick={() => handleImportLead(l.id)}>
                  Create Loan Case
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Pipeline Status Filter + Search */}
      <div className="zippy-card bg-body p-3 mb-4">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div className="d-flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => updateFilterParams(loanTypeFilter, '')}
              className={`btn btn-sm ${statusFilter === '' ? 'btn-dark fw-semibold' : 'btn-outline-secondary'}`}
            >
              All ({s.total_cases || 0})
            </button>
            {LOAN_STATUS_LIST.map((st) => (
              <button
                key={st.key}
                type="button"
                onClick={() => updateFilterParams(loanTypeFilter, statusFilter === st.key ? '' : st.key)}
                className={`btn btn-sm ${statusFilter === st.key ? 'btn-primary fw-semibold' : 'btn-outline-secondary'}`}
              >
                {st.label} ({s[st.key] || 0})
              </button>
            ))}
          </div>
          <form
            className="d-flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              load(loanTypeFilter, statusFilter, bankFilter, search);
            }}
          >
            <input
              type="text"
              className="form-control form-control-sm"
              placeholder="Search name, phone, case..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <input
              type="text"
              className="form-control form-control-sm"
              placeholder="Bank / NBFC filter"
              value={bankFilter}
              onChange={(e) => setBankFilter(e.target.value)}
            />
            <button type="submit" className="btn btn-sm btn-dark">Search</button>
          </form>
        </div>

        {/* Loan Cases Table */}
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th>Case</th>
                <th>Borrower</th>
                <th>Loan Type</th>
                <th>Bank / NBFC Partner</th>
                <th>Loan Amounts</th>
                <th>DSA Commission</th>
                <th>Stage</th>
                <th className="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8} className="text-center text-secondary py-4">Loading DSA loan cases...</td></tr>
              ) : (data.cases || []).length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center text-secondary py-4">
                    No DSA loan cases found. Click <strong>Add DSA Loan Case</strong> to add your first customer loan application.
                  </td>
                </tr>
              ) : (
                (data.cases || []).map((c) => {
                  const lt = LOAN_TYPE_MAP[c.loan_type] || LOAN_TYPE_MAP.other;
                  const st = LOAN_STATUS_META[c.case_status] || LOAN_STATUS_META.new_enquiry;
                  const cs = COMMISSION_STATUS_META[c.commission_status] || COMMISSION_STATUS_META.pending;
                  return (
                    <tr key={c.id}>
                      <td>
                        <div className="fw-bold">{c.case_code}</div>
                        {c.linked_lead_code && (
                          <Link to={`/leads/${c.linked_lead_id}`} className="small text-decoration-none">
                            {c.linked_lead_code}
                          </Link>
                        )}
                      </td>
                      <td>
                        <div className="fw-semibold">{c.customer_name}</div>
                        <div className="small text-secondary">{c.customer_phone}{c.city_location ? ` · ${c.city_location}` : ''}</div>
                        {c.business_or_employer_name && (
                          <div className="small text-secondary">{c.business_or_employer_name}</div>
                        )}
                      </td>
                      <td>
                        <span className={`badge bg-${lt.color}-subtle text-${lt.color}`}>
                          <i className={`bi ${lt.icon} me-1`} />
                          {lt.shortLabel}
                        </span>
                        {c.cibil_score && <div className="small text-secondary mt-1">CIBIL: {c.cibil_score}</div>}
                      </td>
                      <td className="small">
                        <div className="fw-semibold">{c.bank_nbfc_partner || 'Not Assigned'}</div>
                        {(c.interest_rate || c.tenure_months) && (
                          <div className="text-secondary">
                            {c.interest_rate ? `${c.interest_rate}%` : '-'} · {c.tenure_months ? `${c.tenure_months} mo` : '-'}
                          </div>
                        )}
                      </td>
                      <td className="small">
                        <div>Req: <strong>{formatInr(c.requested_amount)}</strong></div>
                        {c.sanctioned_amount != null && <div className="text-primary">Sanc: {formatInr(c.sanctioned_amount)}</div>}
                        {c.disbursed_amount != null && <div className="text-success fw-semibold">Disb: {formatInr(c.disbursed_amount)}</div>}
                      </td>
                      <td className="small">
                        <div className="fw-bold text-success">
                          {c.dsa_commission_amount != null ? formatInr(c.dsa_commission_amount) : '-'}
                        </div>
                        <span className={`badge ${cs.cls}`}>{cs.label}</span>
                        {c.dsa_commission_pct != null && (
                          <span className="text-secondary ms-1">({c.dsa_commission_pct}%)</span>
                        )}
                      </td>
                      <td>
                        <span className={`badge ${st.cls}`}>{st.label}</span>
                        {c.assigned_handler_name && (
                          <div className="small text-secondary mt-1">{c.assigned_handler_name}</div>
                        )}
                      </td>
                      <td className="text-end">
                        <div className="d-inline-flex gap-1">
                          <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => openEditForm(c)}>
                            Update
                          </button>
                          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => openTimeline(c)}>
                            Timeline
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Case Timeline & Notes Drawer */}
      {activeTimelineCase && (
        <div className="zippy-card bg-body p-4 border border-2 border-primary">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <div>
              <h5 className="fw-bold mb-0">
                {activeTimelineCase.case_code} — {activeTimelineCase.customer_name} Timeline
              </h5>
              <div className="small text-secondary">
                {LOAN_TYPE_MAP[activeTimelineCase.loan_type]?.label || activeTimelineCase.loan_type} ·{' '}
                {activeTimelineCase.bank_nbfc_partner || 'No Bank Assigned'} ·{' '}
                Requested {formatInr(activeTimelineCase.requested_amount)}
              </div>
            </div>
            <button type="button" className="btn-close" onClick={() => setActiveTimelineCase(null)} />
          </div>

          <div className="row g-4">
            <div className="col-lg-5">
              <form onSubmit={handleAddActivity} className="border rounded-3 p-3 bg-body-tertiary">
                <h6 className="fw-bold mb-2">Log Bank / Follow-Up Update</h6>
                <div className="mb-2">
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    placeholder="Title (e.g. KYC & 6-Mo Bank Statement Collected)"
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                  />
                </div>
                <div className="mb-2">
                  <textarea
                    rows={2}
                    className="form-control form-control-sm"
                    placeholder="Notes from borrower or bank credit manager..."
                    value={noteBody}
                    onChange={(e) => setNoteBody(e.target.value)}
                    required
                  />
                </div>
                <button type="submit" className="btn btn-sm btn-primary fw-semibold">
                  Save Timeline Note
                </button>
              </form>
            </div>
            <div className="col-lg-7">
              <h6 className="fw-bold mb-2">Case Activity History ({activities.length})</h6>
              {activities.length === 0 ? (
                <div className="text-secondary small">No timeline entries yet.</div>
              ) : (
                <div className="d-flex flex-column gap-2">
                  {activities.map((a) => (
                    <div key={a.id} className="border rounded-3 p-2 small">
                      <div className="d-flex justify-content-between">
                        <strong>{a.title}</strong>
                        <span className="text-secondary">{String(a.created_at || '').slice(0, 16)}</span>
                      </div>
                      {a.notes && <div className="text-secondary mt-1">{a.notes}</div>}
                      {a.actor_name && <div className="text-muted mt-1">By: {a.actor_name}</div>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
