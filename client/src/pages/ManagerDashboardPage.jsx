import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiFetch, formatInr, getCachedApi, scrollToTopIfNeeded } from '../api/client.js';
import Layout from '../components/Layout.jsx';
import { ALL_TRACK_META, DELIVERY_BADGE, SERVICE_TRACK_LIST, TRACK_LIST, TRACK_META } from '../config/developerTracks.js';
import {
  MAINTENANCE_PLANS,
  MAINTENANCE_PLAN_MONTHS,
  MAINTENANCE_STATUSES,
  addMonthsToIsoDate,
  formatDateShort,
  getMaintenanceExpiryBadge,
} from '../config/maintenanceHelpers.js';

export default function ManagerDashboardPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTrack = searchParams.get('track') || '';
  const initialTab = searchParams.get('tab') === 'zippy_internal' ? 'zippy_internal' : 'deals';
  const [data, setData] = useState({
    stats: {},
    submitted_projects: [],
    active_dev_projects: [],
    non_it_deals: [],
    recent_payments: [],
    zippy_internal_projects: [],
    zippy_internal_stats: {},
  });
  const [activeTab, setActiveTab] = useState(initialTab);
  const [trackFilter, setTrackFilter] = useState(initialTrack);
  const [payFilter, setPayFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const hasLoadedRef = useRef(false);
  const [closingTarget, setClosingTarget] = useState(null);
  const [expenseTarget, setExpenseTarget] = useState(null);
  const [expenseForm, setExpenseForm] = useState({
    internal_expense_amount: '',
    internal_expense_notes: '',
    record_office_expense: true,
  });
  const [closeForm, setCloseForm] = useState({
    confirmed_amount: '',
    payment_amount: '',
    payment_type: 'final',
    payment_method: 'UPI / NEFT',
    reference_number: '',
    notes: '',
    mark_fully_closed: true,
    service_track: 'web_developer',
    maintenance_plan: 'none',
    maintenance_status: 'inactive',
    maintenance_amount: '',
    maintenance_start_date: '',
    maintenance_renewal_date: '',
    maintenance_notes: '',
  });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [lastSyncedUrl, setLastSyncedUrl] = useState('');
  const [err, setErr] = useState('');

  const load = async (track = trackFilter) => {
    const qs = track ? `?track=${encodeURIComponent(track)}` : '';
    const path = `/manager/dashboard${qs}`;
    const cached = getCachedApi(path);
    if (cached) {
      setData(cached);
      hasLoadedRef.current = true;
      setLoading(false);
    } else if (!hasLoadedRef.current) {
      setLoading(true);
    }
    try {
      const res = await apiFetch(path);
      hasLoadedRef.current = true;
      setData(res);
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const paramTrack = searchParams.get('track') || '';
    const paramTab = searchParams.get('tab') === 'zippy_internal' ? 'zippy_internal' : 'deals';
    if (paramTrack !== trackFilter) setTrackFilter(paramTrack);
    if (paramTab !== activeTab) setActiveTab(paramTab);
  }, [searchParams]);

  useEffect(() => { load(trackFilter); }, [trackFilter]);

  const selectTab = (nextTab) => {
    setActiveTab(nextTab);
    const nextParams = new URLSearchParams(searchParams);
    if (nextTab === 'zippy_internal') nextParams.set('tab', 'zippy_internal');
    else nextParams.delete('tab');
    setSearchParams(nextParams, { replace: true });
  };

  const handleCheckInternalExpense = async (e) => {
    e.preventDefault();
    if (!expenseTarget) return;
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      const res = await apiFetch(`/manager/internal-projects/${expenseTarget.id}/check-expense`, {
        method: 'POST',
        body: expenseForm,
      });
      setMsg(res.message);
      setExpenseTarget(null);
      await load(trackFilter);
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSaving(false);
    }
  };

  const selectTrack = (nextTrack) => {
    setTrackFilter(nextTrack);
    const nextParams = new URLSearchParams(searchParams);
    if (nextTrack) nextParams.set('track', nextTrack);
    else nextParams.delete('track');
    setSearchParams(nextParams, { replace: true });
  };

  const openCloseModal = (item, kind = 'it', mode = 'deal') => {
    const today = new Date().toISOString().slice(0, 10);
    const dealAmt = Number(item.deal_amount ?? item.confirmed_amount ?? 0);
    const balAmt = Number(item.balance_amount ?? Math.max(0, dealAmt - Number(item.paid_amount || 0)));
    const isMaintMode = mode === 'maintenance';
    const existingPlan = item.maintenance_plan && item.maintenance_plan !== 'none'
      ? item.maintenance_plan
      : isMaintMode
        ? 'annual'
        : 'none';
    const existingStart = formatDateShort(item.maintenance_start_date) !== '-'
      ? formatDateShort(item.maintenance_start_date)
      : (isMaintMode || existingPlan !== 'none' ? today : '');
    const existingRenewal = formatDateShort(item.maintenance_renewal_date) !== '-'
      ? (isMaintMode ? addMonthsToIsoDate(formatDateShort(item.maintenance_renewal_date), MAINTENANCE_PLAN_MONTHS[existingPlan] || 12) : formatDateShort(item.maintenance_renewal_date))
      : (isMaintMode || existingPlan !== 'none' ? addMonthsToIsoDate(existingStart || today, MAINTENANCE_PLAN_MONTHS[existingPlan] || 12) : '');

    setClosingTarget({ ...item, _kind: kind, _mode: mode });
    setCloseForm({
      confirmed_amount: dealAmt || '',
      payment_amount: isMaintMode ? (item.maintenance_amount ?? '') : (balAmt > 0 ? balAmt : ''),
      payment_type: isMaintMode ? 'maintenance' : 'final',
      payment_method: 'UPI / NEFT',
      reference_number: '',
      notes: '',
      mark_fully_closed: !isMaintMode || item.payment_status === 'paid',
      service_track: item.service_track || 'web_developer',
      maintenance_plan: existingPlan,
      maintenance_status: isMaintMode ? 'active' : (item.maintenance_status || (existingPlan !== 'none' ? 'active' : 'inactive')),
      maintenance_amount: item.maintenance_amount ?? '',
      maintenance_start_date: existingStart,
      maintenance_renewal_date: existingRenewal,
      maintenance_notes: item.maintenance_notes || '',
    });
    scrollToTopIfNeeded();
  };

  const handlePlanChange = (nextPlan) => {
    const today = new Date().toISOString().slice(0, 10);
    const start = closeForm.maintenance_start_date || today;
    const months = MAINTENANCE_PLAN_MONTHS[nextPlan];
    setCloseForm((prev) => ({
      ...prev,
      maintenance_plan: nextPlan,
      maintenance_status: nextPlan === 'none' ? 'inactive' : 'active',
      maintenance_start_date: nextPlan === 'none' ? prev.maintenance_start_date : start,
      maintenance_renewal_date: nextPlan === 'none'
        ? prev.maintenance_renewal_date
        : (months ? addMonthsToIsoDate(start, months) : prev.maintenance_renewal_date),
    }));
  };

  const handlePaymentTypeChange = (nextType) => {
    const today = new Date().toISOString().slice(0, 10);
    if (nextType === 'maintenance') {
      const nextPlan = closeForm.maintenance_plan === 'none' ? 'annual' : closeForm.maintenance_plan;
      const start = closeForm.maintenance_start_date || today;
      const months = MAINTENANCE_PLAN_MONTHS[nextPlan] || 12;
      setCloseForm((prev) => ({
        ...prev,
        payment_type: nextType,
        maintenance_plan: nextPlan,
        maintenance_status: 'active',
        maintenance_start_date: start,
        maintenance_renewal_date: prev.maintenance_renewal_date || addMonthsToIsoDate(start, months),
        maintenance_amount: prev.maintenance_amount || prev.payment_amount,
      }));
    } else {
      setCloseForm((prev) => ({ ...prev, payment_type: nextType }));
    }
  };

  const handleCloseDeal = async (e) => {
    e.preventDefault();
    if (!closingTarget) return;
    setSaving(true);
    setMsg('');
    setLastSyncedUrl('');
    setErr('');
    try {
      const endpoint =
        closingTarget._kind === 'non_it'
          ? `/manager/sales-projects/${closingTarget.id}/close-deal`
          : `/manager/projects/${closingTarget.id}/close-deal`;
      const res = await apiFetch(endpoint, { method: 'POST', body: closeForm });
      setMsg(
        `Closed & synced ${closingTarget.business_name || closingTarget.customer_name || closingTarget.project_name} (${res.project.project_code}) — Status: ${String(res.advance_payment_status).toUpperCase()}, Total Collected: ${formatInr(res.total_paid)}. Now visible in Existing Clients & Maintenance & Projects.`
      );
      setLastSyncedUrl(res.existing_client_url || '/existing-clients');
      setClosingTarget(null);
      await load(trackFilter);
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSaving(false);
    }
  };

  const s = data.stats || {};
  const submitted = (data.submitted_projects || []).filter((p) => {
    if (payFilter === 'pending') return p.payment_status !== 'paid';
    if (payFilter === 'paid') return p.payment_status === 'paid';
    return true;
  });

  return (
    <Layout title="Manager Dashboard — Developer Submitted Projects & Deal Closure">
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
        <div>
          <span className="badge bg-success-subtle text-success mb-1">MANAGER DASHBOARD · A-TO-Z DEAL CLOSURE</span>
          <h3 className="fw-bold mb-1">Developer Submitted Client Projects & Deal Money Closure</h3>
          <p className="text-secondary small mb-0">
            Completed client projects submitted by Web, App, and AI Agent developers appear here automatically so you can verify deliverables and close the deal money.
          </p>
        </div>
      </div>

      {msg && (
        <div className="alert alert-success py-2 d-flex flex-wrap justify-content-between align-items-center gap-2">
          <span>{msg}</span>
          <div className="d-flex gap-2">
            {lastSyncedUrl && (
              <Link to={lastSyncedUrl} className="btn btn-sm btn-success fw-semibold">
                View Client in Maintenance <i className="bi bi-arrow-right ms-1" />
              </Link>
            )}
            <Link to="/existing-clients" className="btn btn-sm btn-outline-success">
              Existing Clients Hub
            </Link>
          </div>
        </div>
      )}
      {err && <div className="alert alert-danger py-2">{err}</div>}

      {/* Top Switcher: Custom Client Deal Closures vs Zippy Enterprises Pvt Ltd Build Expenses */}
      <div className="d-flex flex-wrap gap-2 mb-4">
        <button
          type="button"
          onClick={() => selectTab('deals')}
          className={`btn ${activeTab === 'deals' ? 'btn-dark fw-semibold' : 'btn-outline-secondary'}`}
        >
          <i className="bi bi-cash-coin me-1" />
          Client Projects Deal Closures
        </button>
        <button
          type="button"
          onClick={() => selectTab('zippy_internal')}
          className={`btn ${activeTab === 'zippy_internal' ? 'btn-danger fw-semibold' : 'btn-outline-danger'}`}
        >
          <i className="bi bi-building-fill-gear me-1" />
          Zippy Enterprises Pvt Ltd — Internal Build Expenses ({(data.zippy_internal_projects || []).length})
          {(data.zippy_internal_stats?.pending_expense_check || 0) > 0 && (
            <span className="badge bg-warning text-dark ms-2">
              {data.zippy_internal_stats.pending_expense_check} Pending Check
            </span>
          )}
        </button>
      </div>

      {/* Expense Check Modal/Drawer for Zippy Enterprises Pvt Ltd Builds */}
      {expenseTarget && (
        <div className="zippy-card bg-body p-4 mb-4 border border-2 border-danger">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <div>
              <h5 className="fw-bold text-danger mb-0">
                <i className="bi bi-receipt-cutoff me-2" />
                Check Internal Build Expense — {expenseTarget.project_title} ({expenseTarget.project_code})
              </h5>
              <div className="small text-secondary">
                Developer: {expenseTarget.developer_name || 'Zippy Team'} · Live/Demo: {expenseTarget.latest_deliverable_url || expenseTarget.live_url || 'N/A'}
              </div>
            </div>
            <button type="button" className="btn-close" onClick={() => setExpenseTarget(null)} />
          </div>
          <form onSubmit={handleCheckInternalExpense} className="row g-3">
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Total Build Expense Spent (INR) *</label>
              <input
                type="number"
                className="form-control fw-bold"
                placeholder="e.g. 12500"
                value={expenseForm.internal_expense_amount}
                onChange={(e) => setExpenseForm({ ...expenseForm, internal_expense_amount: e.target.value })}
                required
              />
            </div>
            <div className="col-md-8">
              <label className="form-label small fw-semibold">Expense Breakdown Notes (Server, APIs, Dev Hours, Tools)</label>
              <input
                type="text"
                className="form-control"
                placeholder="e.g. Domain ₹999 + Cloud VPS ₹3,500 + AI API ₹2,000 + Dev effort"
                value={expenseForm.internal_expense_notes}
                onChange={(e) => setExpenseForm({ ...expenseForm, internal_expense_notes: e.target.value })}
              />
            </div>
            <div className="col-12 d-flex flex-wrap justify-content-between align-items-center gap-2">
              <label className="form-check-label small fw-semibold">
                <input
                  type="checkbox"
                  className="form-check-input me-2"
                  checked={expenseForm.record_office_expense}
                  onChange={(e) => setExpenseForm({ ...expenseForm, record_office_expense: e.target.checked })}
                />
                Also sync this build expense to Accountant Zippy Office Expenses ledger
              </label>
              <div className="d-flex gap-2">
                <button type="button" className="btn btn-outline-secondary" onClick={() => setExpenseTarget(null)}>Cancel</button>
                <button type="submit" disabled={saving} className="btn btn-danger fw-semibold">
                  <i className="bi bi-check2-circle me-1" />
                  {saving ? 'Verifying...' : 'Verify Expense & Send to CEO Startup Dashboard'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Zippy Enterprises Private Limited Internal Builds Queue (Visible when zippy_internal tab active or always accessible cleanly) */}
      {activeTab === 'zippy_internal' && (
        <div className="zippy-card bg-body p-4 mb-4 border border-danger-subtle">
          <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
            <div>
              <h5 className="fw-bold mb-0">
                <i className="bi bi-building-fill-gear text-danger me-2" />
                Zippy Enterprises Private Limited — Internal Build Expenses ({(data.zippy_internal_projects || []).length})
              </h5>
              <div className="small text-secondary">
                Check how much expense was incurred building our own company websites, apps &amp; startup ideas, then forward to CEO Dashboard.
              </div>
            </div>
            <div className="small text-end">
              Total Verified Build Expense: <strong className="text-danger fs-6">{formatInr(data.zippy_internal_stats?.total_internal_expense || 0)}</strong>
            </div>
          </div>

          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Zippy Project &amp; Product</th>
                  <th>Developer &amp; Build Links</th>
                  <th>Build Stage</th>
                  <th>Build Expense (INR)</th>
                  <th>CEO Review</th>
                  <th className="text-end">Action</th>
                </tr>
              </thead>
              <tbody>
                {(data.zippy_internal_projects || []).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center text-secondary py-4">
                      No Zippy Enterprises Pvt Ltd internal projects sent from Startup Ideas Portal yet.
                    </td>
                  </tr>
                ) : (
                  (data.zippy_internal_projects || []).map((p) => {
                    const dbadge = DELIVERY_BADGE[p.delivery_status] || DELIVERY_BADGE.confirmed_pending_start;
                    const liveUrl = p.latest_deliverable_url || p.live_url || p.landing_page_url || p.demo_url;
                    return (
                      <tr key={p.id} className={p.manager_expense_status !== 'checked' ? 'table-warning bg-opacity-10' : ''}>
                        <td>
                          <div className="fw-bold">{p.project_title}</div>
                          <div className="small text-secondary">
                            {p.project_code}{p.product_code ? ` · ${p.product_code}` : ''}
                          </div>
                        </td>
                        <td className="small">
                          <div>Dev: <strong>{p.developer_name || 'Zippy Team'}</strong></div>
                          {liveUrl && (
                            <a href={liveUrl} target="_blank" rel="noreferrer" className="text-decoration-none">
                              <i className="bi bi-box-arrow-up-right me-1" />{liveUrl}
                            </a>
                          )}
                        </td>
                        <td><span className={`badge ${dbadge.cls}`}>{dbadge.label}</span></td>
                        <td className="small">
                          <div className="fw-bold text-danger">{formatInr(p.internal_expense_amount || 0)}</div>
                          <span className={`badge ${p.manager_expense_status === 'checked' ? 'bg-success-subtle text-success' : 'bg-warning text-dark'}`}>
                            {p.manager_expense_status === 'checked' ? 'Expense Checked' : 'Pending Expense Check'}
                          </span>
                          {p.internal_expense_notes && <div className="text-secondary mt-1">{p.internal_expense_notes}</div>}
                        </td>
                        <td className="small">
                          {p.ceo_review_status === 'approved' ? (
                            <span className="badge bg-success">CEO Approved · Maint. On</span>
                          ) : p.manager_expense_status === 'checked' ? (
                            <span className="badge bg-primary-subtle text-primary">With CEO Review</span>
                          ) : (
                            <span className="badge bg-secondary-subtle text-secondary">Awaiting Manager</span>
                          )}
                        </td>
                        <td className="text-end">
                          <button
                            type="button"
                            className={`btn btn-sm ${p.manager_expense_status === 'checked' ? 'btn-outline-danger' : 'btn-danger fw-semibold'}`}
                            onClick={() => {
                              setExpenseTarget(p);
                              setExpenseForm({
                                internal_expense_amount: p.internal_expense_amount ? String(p.internal_expense_amount) : '',
                                internal_expense_notes: p.internal_expense_notes || p.latest_deliverable_notes || '',
                                record_office_expense: p.manager_expense_status !== 'checked',
                              });
                              scrollToTopIfNeeded();
                            }}
                          >
                            {p.manager_expense_status === 'checked' ? 'Update Expense' : 'Check Expense & Send CEO'}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'deals' && (
      <>
      {/* Project Role Selector Tabs (Web, App, AI Agent) */}
      <div className="row g-3 mb-4">
        <div className="col-6 col-lg-3">
          <button
            type="button"
            onClick={() => selectTrack('')}
            className={`w-100 text-start zippy-card bg-body p-3 border-2 ${trackFilter === '' ? 'border-dark shadow-sm' : ''}`}
          >
            <div className="d-flex justify-content-between align-items-center mb-1">
              <span className="badge bg-dark-subtle text-dark">ALL PROJECT ROLES</span>
              {trackFilter === '' && <i className="bi bi-check-circle-fill text-dark" />}
            </div>
            <div className="fs-4 fw-bold text-body">{s.role_counts?.all ?? ((data.submitted_projects || []).length + (data.active_dev_projects || []).length)}</div>
            <div className="text-secondary" style={{ fontSize: '.74rem' }}>All Web, App &amp; AI Projects</div>
          </button>
        </div>
        {SERVICE_TRACK_LIST.map((t) => {
          const isSelected = trackFilter === t.key;
          return (
            <div className="col-6 col-lg-3" key={t.key}>
              <button
                type="button"
                onClick={() => selectTrack(t.key)}
                className={`w-100 text-start zippy-card bg-body p-3 border-2 ${isSelected ? `border-${t.color} shadow-sm` : ''}`}
              >
                <div className="d-flex justify-content-between align-items-center mb-1">
                  <span className={`badge bg-${t.color}-subtle text-${t.color}`}>
                    <i className={`bi ${t.icon} me-1`} />
                    {t.shortLabel}
                  </span>
                  {isSelected && <i className={`bi bi-check-circle-fill text-${t.color}`} />}
                </div>
                <div className={`fs-4 fw-bold text-${t.color}`}>{s.role_counts?.[t.key] ?? 0}</div>
                <div className="text-secondary text-truncate" style={{ fontSize: '.74rem' }}>{t.label}</div>
              </button>
            </div>
          );
        })}
      </div>

      <div className="row g-3 mb-4">
        <div className="col-6 col-lg-3">
          <div className="zippy-card bg-body p-3 border-warning">
            <div className="small text-secondary">Submitted · Pending Deal Close</div>
            <div className="fs-4 fw-bold text-warning">{s.submitted_pending_close || 0}</div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="zippy-card bg-body p-3 border-danger">
            <div className="small text-secondary">Pending Balance to Collect</div>
            <div className="fs-4 fw-bold text-danger">{formatInr(s.pending_balance_amount)}</div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="zippy-card bg-body p-3 border-success">
            <div className="small text-secondary">Deals Closed & Paid</div>
            <div className="fs-4 fw-bold text-success">{s.closed_deals_count || 0}</div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="zippy-card bg-body p-3">
            <div className="small text-secondary">Total Collected Revenue</div>
            <div className="fs-4 fw-bold text-primary">{formatInr(s.total_collected_revenue)}</div>
          </div>
        </div>
      </div>

      {closingTarget && (
        <div className="zippy-card bg-body p-4 mb-4 border border-success border-2">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <div>
              <h5 className="fw-bold text-success mb-0">
                <i className="bi bi-cash-coin me-2" />
                Close Deal Money: {closingTarget.business_name || closingTarget.customer_name} — {closingTarget.project_title || closingTarget.project_name}
              </h5>
              <div className="small text-secondary">
                {closingTarget.project_code}
                {closingTarget.sales_project_code ? ` · Sales: ${closingTarget.sales_project_code}` : ''}
                {' · '}Paid so far: <strong>{formatInr(closingTarget.paid_amount)}</strong>
              </div>
            </div>
            <button type="button" className="btn-close" onClick={() => setClosingTarget(null)} />
          </div>

          <form onSubmit={handleCloseDeal} className="row g-3">
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Confirmed Deal Value (INR)</label>
              <input
                type="number"
                className="form-control"
                value={closeForm.confirmed_amount}
                onChange={(e) => setCloseForm({ ...closeForm, confirmed_amount: e.target.value })}
                disabled={closeForm.payment_type === 'maintenance'}
                required={closeForm.payment_type !== 'maintenance'}
              />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Collect Payment Amount (INR) *</label>
              <input
                type="number"
                className="form-control fw-bold"
                value={closeForm.payment_amount}
                onChange={(e) => {
                  const val = e.target.value;
                  setCloseForm((prev) => ({
                    ...prev,
                    payment_amount: val,
                    maintenance_amount: prev.payment_type === 'maintenance' ? val : prev.maintenance_amount,
                  }));
                }}
                placeholder="0"
              />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Payment Type</label>
              <select
                className="form-select"
                value={closeForm.payment_type}
                onChange={(e) => handlePaymentTypeChange(e.target.value)}
              >
                <option value="final">Final Deal Settlement</option>
                <option value="maintenance">Maintenance / AMC Payment</option>
                <option value="milestone">Milestone Payment</option>
                <option value="advance">Advance</option>
              </select>
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Payment Method</label>
              <select
                className="form-select"
                value={closeForm.payment_method}
                onChange={(e) => setCloseForm({ ...closeForm, payment_method: e.target.value })}
              >
                <option value="UPI / NEFT">UPI / NEFT</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Razorpay / Card">Razorpay / Card</option>
                <option value="Cash">Cash</option>
                <option value="Cheque">Cheque</option>
              </select>
            </div>

            {closingTarget._kind === 'non_it' && (
              <div className="col-md-4">
                <label className="form-label small fw-semibold">Service Category (for Maintenance Portal)</label>
                <select
                  className="form-select"
                  value={closeForm.service_track}
                  onChange={(e) => setCloseForm({ ...closeForm, service_track: e.target.value })}
                >
                  {SERVICE_TRACK_LIST.map((t) => (
                    <option key={t.key} value={t.key}>{t.label}</option>
                  ))}
                </select>
              </div>
            )}

            <div className={closingTarget._kind === 'non_it' ? 'col-md-4' : 'col-md-4'}>
              <label className="form-label small fw-semibold">Transaction / Reference #</label>
              <input
                type="text"
                className="form-control"
                placeholder="UTR / Txn ID"
                value={closeForm.reference_number}
                onChange={(e) => setCloseForm({ ...closeForm, reference_number: e.target.value })}
              />
            </div>
            <div className={closingTarget._kind === 'non_it' ? 'col-md-4' : 'col-md-8'}>
              <label className="form-label small fw-semibold">Manager Closure Notes</label>
              <input
                type="text"
                className="form-control"
                placeholder="Final invoice settled, deal closed..."
                value={closeForm.notes}
                onChange={(e) => setCloseForm({ ...closeForm, notes: e.target.value })}
              />
            </div>

            {/* Maintenance & Auto-Sync Settings */}
            <div className="col-12">
              <div className="p-3 rounded-3 bg-body-tertiary border">
                <div className="d-flex flex-wrap justify-content-between align-items-center mb-2 gap-2">
                  <div className="small fw-bold text-primary">
                    <i className="bi bi-shield-check me-1" />
                    Auto-Sync to Existing Clients &amp; Maintenance (Optional AMC Schedule)
                  </div>
                  <span className="badge bg-info-subtle text-info">
                    Closing automatically publishes client in Existing Clients &amp; Projects
                  </span>
                </div>
                <div className="row g-2">
                  <div className="col-md-3">
                    <label className="form-label small fw-semibold">Maintenance Plan</label>
                    <select
                      className="form-select form-select-sm"
                      value={closeForm.maintenance_plan}
                      onChange={(e) => handlePlanChange(e.target.value)}
                    >
                      {MAINTENANCE_PLANS.map((m) => (
                        <option key={m.value} value={m.value}>{m.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="col-md-2">
                    <label className="form-label small fw-semibold">AMC Status</label>
                    <select
                      className="form-select form-select-sm"
                      value={closeForm.maintenance_status}
                      onChange={(e) => setCloseForm({ ...closeForm, maintenance_status: e.target.value })}
                    >
                      {MAINTENANCE_STATUSES.map((m) => (
                        <option key={m.value} value={m.value}>{m.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="col-md-2">
                    <label className="form-label small fw-semibold">AMC Fee (INR)</label>
                    <input
                      type="number"
                      className="form-control form-control-sm"
                      placeholder="e.g. 12000"
                      value={closeForm.maintenance_amount}
                      onChange={(e) => setCloseForm({ ...closeForm, maintenance_amount: e.target.value })}
                    />
                  </div>
                  <div className="col-md-2">
                    <label className="form-label small fw-semibold">Start Date</label>
                    <input
                      type="date"
                      className="form-control form-control-sm"
                      value={closeForm.maintenance_start_date}
                      onChange={(e) => setCloseForm({ ...closeForm, maintenance_start_date: e.target.value })}
                    />
                  </div>
                  <div className="col-md-3">
                    <label className="form-label small fw-semibold">Valid Until</label>
                    <div className="input-group input-group-sm">
                      <input
                        type="date"
                        className="form-control"
                        value={closeForm.maintenance_renewal_date}
                        onChange={(e) => setCloseForm({ ...closeForm, maintenance_renewal_date: e.target.value })}
                      />
                      <button
                        type="button"
                        className="btn btn-outline-secondary"
                        onClick={() => setCloseForm((prev) => ({
                          ...prev,
                          maintenance_status: 'active',
                          maintenance_start_date: prev.maintenance_start_date || new Date().toISOString().slice(0, 10),
                          maintenance_renewal_date: addMonthsToIsoDate(
                            prev.maintenance_renewal_date || prev.maintenance_start_date || new Date().toISOString().slice(0, 10),
                            12
                          ),
                        }))}
                      >
                        +1Y
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="col-12 d-flex flex-wrap justify-content-between align-items-center gap-2">
              <label className="form-check-label small fw-semibold">
                <input
                  type="checkbox"
                  className="form-check-input me-2"
                  checked={closeForm.mark_fully_closed}
                  onChange={(e) => setCloseForm({ ...closeForm, mark_fully_closed: e.target.checked })}
                />
                Mark Deal Money Fully Closed &amp; Publish to Existing Clients &amp; Projects
              </label>
              <div className="d-flex gap-2">
                <button type="button" className="btn btn-outline-secondary" onClick={() => setClosingTarget(null)}>Cancel</button>
                <button type="submit" className="btn btn-success fw-semibold" disabled={saving}>
                  <i className="bi bi-check-circle-fill me-1" />
                  {saving ? 'Closing & Syncing...' : 'Close Money & Sync to Maintenance'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Developer Submitted Client Projects Queue */}
      <div className="zippy-card bg-body p-4 mb-4">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <h5 className="fw-bold mb-0">
            <i className="bi bi-cloud-check-fill text-success me-2" />
            Developers Submitted Client Projects
          </h5>
          <div className="d-flex flex-wrap gap-2">
            <select className="form-select form-select-sm" style={{ width: 'auto' }} value={trackFilter} onChange={(e) => selectTrack(e.target.value)}>
              <option value="">All Developer Roles</option>
              {SERVICE_TRACK_LIST.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
            </select>
            <select className="form-select form-select-sm" style={{ width: 'auto' }} value={payFilter} onChange={(e) => setPayFilter(e.target.value)}>
              <option value="">All Deal Statuses</option>
              <option value="pending">Pending Deal Close</option>
              <option value="paid">Deal Money Closed</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="text-center text-secondary py-4">Loading submitted client projects...</div>
        ) : submitted.length === 0 ? (
          <div className="text-center text-secondary py-5">
            <i className="bi bi-inbox fs-1 d-block mb-2" />
            <div className="fw-semibold">No developer-submitted client projects yet</div>
            <div className="small">As soon as Web, App, or AI Agent developers submit a completed project, it appears here automatically for deal closure.</div>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Client & Project</th>
                  <th>Developer Role</th>
                  <th>Submitted Deliverable & Links</th>
                  <th>Deal Value / Balance</th>
                  <th>Deal Status</th>
                  <th className="text-end">Close Deal Money</th>
                </tr>
              </thead>
              <tbody>
                {submitted.map((p) => {
                  const tm = ALL_TRACK_META[p.service_track] || TRACK_META.web_developer;
                  const dbadge = DELIVERY_BADGE[p.delivery_status] || DELIVERY_BADGE.submitted_delivered;
                  const expBadge = getMaintenanceExpiryBadge(p);
                  const liveUrl = p.latest_deliverable_url || p.live_url;
                  const isPaid = p.payment_status === 'paid';
                  const isSyncedToExisting = ['submitted_delivered', 'maintenance_active', 'completed'].includes(p.delivery_status) || Boolean(p.submitted_at);
                  return (
                    <tr key={p.id} className={!isPaid ? 'table-warning bg-opacity-10' : ''}>
                      <td>
                        <div className="fw-semibold">{p.business_name}</div>
                        <div className="small">{p.project_title}</div>
                        <div className="text-secondary small">
                          {p.project_code}
                          {p.sales_project_code ? ` · ${p.sales_project_code}` : ''}
                          {p.client_phone ? ` · ${p.client_phone}` : ''}
                        </div>
                      </td>
                      <td>
                        <span className={`badge bg-${tm.color}-subtle text-${tm.color}`}>
                          <i className={`bi ${tm.icon} me-1`} />
                          {tm.shortLabel}
                        </span>
                        <div className="small text-secondary mt-1">
                          Dev: {p.submitted_by_name || p.developer_name || 'Developer'}
                        </div>
                      </td>
                      <td style={{ maxWidth: '280px' }}>
                        <div className="fw-semibold small">{p.latest_deliverable_title || 'Completed Project Handover'}</div>
                        <div className="d-flex flex-wrap gap-2 small">
                          {liveUrl && (
                            <a href={liveUrl} target="_blank" rel="noreferrer" className="text-primary text-decoration-none">
                              <i className="bi bi-box-arrow-up-right me-1" />Live URL
                            </a>
                          )}
                          {p.repository_url && (
                            <a href={p.repository_url} target="_blank" rel="noreferrer" className="text-secondary text-decoration-none">
                              <i className="bi bi-git me-1" />Repo
                            </a>
                          )}
                        </div>
                        {(p.latest_deliverable_notes || p.submission_notes) && (
                          <div className="text-secondary small text-truncate" title={p.latest_deliverable_notes || p.submission_notes}>
                            {p.latest_deliverable_notes || p.submission_notes}
                          </div>
                        )}
                        {p.submitted_at && (
                          <div className="text-secondary" style={{ fontSize: '.72rem' }}>
                            Submitted: {String(p.submitted_at).slice(0, 16)}
                          </div>
                        )}
                      </td>
                      <td className="small">
                        <div>Deal: <strong className="text-body">{formatInr(p.deal_amount)}</strong></div>
                        <div className="text-success">Paid: {formatInr(p.paid_amount)}</div>
                        {p.balance_amount > 0 && !isPaid && (
                          <div className="text-danger fw-bold">Due: {formatInr(p.balance_amount)}</div>
                        )}
                      </td>
                      <td>
                        <div>
                          <span className={`badge ${isPaid ? 'bg-success' : p.payment_status === 'partial' ? 'bg-warning text-dark' : 'bg-danger-subtle text-danger'}`}>
                            {isPaid ? 'DEAL MONEY CLOSED' : String(p.payment_status || 'unpaid').toUpperCase()}
                          </span>
                        </div>
                        <div className="mt-1 d-flex flex-wrap gap-1">
                          <span className={`badge ${dbadge.cls}`}>{dbadge.label}</span>
                          {p.maintenance_plan && p.maintenance_plan !== 'none' && (
                            <span className={`badge ${expBadge.cls}`}>
                              AMC: {expBadge.label}
                            </span>
                          )}
                        </div>
                        {p.maintenance_renewal_date && (
                          <div className="text-secondary mt-1" style={{ fontSize: '.72rem' }}>
                            Valid Till: {formatDateShort(p.maintenance_renewal_date)}
                            {p.maintenance_amount ? ` · ${formatInr(p.maintenance_amount)}` : ''}
                          </div>
                        )}
                      </td>
                      <td className="text-end">
                        <div className="d-flex flex-column align-items-end gap-1">
                          {isPaid ? (
                            <button type="button" className="btn btn-sm btn-outline-success" onClick={() => openCloseModal(p, 'it', 'maintenance')}>
                              <i className="bi bi-shield-plus me-1" /> Collect AMC / Renew
                            </button>
                          ) : (
                            <button type="button" className="btn btn-sm btn-success fw-semibold" onClick={() => openCloseModal(p, 'it', 'deal')}>
                              <i className="bi bi-cash-coin me-1" /> Close Deal Money
                            </button>
                          )}
                          {isSyncedToExisting && (
                            <Link to={`/existing-clients/${p.id}`} className="btn btn-sm btn-outline-primary">
                              <i className="bi bi-box-arrow-up-right me-1" /> Maintenance Details
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Sales-Entered Price & Maintenance Queue + Non-IT Deals */}
      <div className="row g-4">
        <div className="col-lg-6">
          <div className="zippy-card bg-body p-4 h-100">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h6 className="fw-bold mb-0">
                <i className="bi bi-currency-rupee text-primary me-1" />
                Sales Price &amp; Maintenance Queue ({(data.active_dev_projects || []).length})
              </h6>
              <span className="badge bg-primary-subtle text-primary">Private from Dev</span>
            </div>
            {(data.active_dev_projects || []).length === 0 ? (
              <div className="text-secondary small">No ongoing projects with pending developer completion.</div>
            ) : (
              (data.active_dev_projects || []).map((p) => {
                const tm = ALL_TRACK_META[p.service_track] || TRACK_META.web_developer;
                const dbadge = DELIVERY_BADGE[p.delivery_status] || DELIVERY_BADGE.confirmed_pending_start;
                return (
                  <div key={p.id} className="d-flex justify-content-between align-items-center border-bottom py-2 small gap-2">
                    <div>
                      <div className="fw-semibold">
                        <span className={`badge bg-${tm.color}-subtle text-${tm.color} me-1`}>{tm.shortLabel}</span>
                        {p.business_name} — {p.project_title}
                      </div>
                      <div className="text-secondary">
                        {p.project_code} · Deal: <strong className="text-body">{formatInr(p.deal_amount)}</strong>
                        {' · '}Paid: <span className="text-success">{formatInr(p.paid_amount)}</span>
                        {p.balance_amount > 0 && <span className="text-danger"> · Due: {formatInr(p.balance_amount)}</span>}
                      </div>
                      <div className="text-secondary" style={{ fontSize: '.74rem' }}>
                        AMC: <strong>{p.maintenance_plan === 'none' ? 'None' : String(p.maintenance_plan).toUpperCase()}</strong>
                        {p.maintenance_amount ? ` (${formatInr(p.maintenance_amount)})` : ''}
                        {p.maintenance_renewal_date ? ` · Valid Till: ${formatDateShort(p.maintenance_renewal_date)}` : ''}
                      </div>
                    </div>
                    <div className="d-flex flex-column align-items-end gap-1">
                      <span className={`badge ${dbadge.cls}`}>{dbadge.label}</span>
                      <button type="button" className="btn btn-sm btn-outline-success" onClick={() => openCloseModal(p, 'it', 'deal')}>
                        Close / Sync
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="col-lg-6">
          <div className="zippy-card bg-body p-4 h-100">
            <h6 className="fw-bold mb-3">Non-IT / Direct Sales Deals ({(data.non_it_deals || []).length})</h6>
            {(data.non_it_deals || []).length === 0 ? (
              <div className="text-secondary small">No standalone non-IT deals pending closure.</div>
            ) : (
              (data.non_it_deals || []).map((p) => {
                const isPaid = p.advance_payment_status === 'paid';
                return (
                  <div key={p.id} className="d-flex justify-content-between align-items-center border-bottom py-2 small gap-2">
                    <div>
                      <div className="fw-semibold">{p.customer_name} — {p.project_name}</div>
                      <div className="text-secondary">
                        {p.project_code} · {p.division_name} · Deal: {formatInr(p.deal_amount)} · Due: {formatInr(p.balance_amount)}
                      </div>
                    </div>
                    {isPaid ? (
                      <span className="badge bg-success">Closed</span>
                    ) : (
                      <button type="button" className="btn btn-sm btn-success" onClick={() => openCloseModal(p, 'non_it', 'deal')}>
                        Close &amp; Sync
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
      </>
      )}
    </Layout>
  );
}
