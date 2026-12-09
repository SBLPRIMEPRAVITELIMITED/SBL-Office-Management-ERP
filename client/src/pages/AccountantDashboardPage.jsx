import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { apiFetch, formatInr, getCachedApi } from '../api/client.js';
import Layout from '../components/Layout.jsx';
import { ALL_TRACK_META, MARKETING_SALES_TRACK_LIST } from '../config/developerTracks.js';

const EXPENSE_GROUP_META = {
  salary: { label: 'Staff Salary', badge: 'bg-primary-subtle text-primary', icon: 'bi-person-workspace' },
  worker: { label: 'Workers / Support', badge: 'bg-warning-subtle text-warning', icon: 'bi-people' },
  office_rent: { label: 'Office Rent & Bills', badge: 'bg-info-subtle text-info', icon: 'bi-building' },
  custom: { label: 'Other / Custom', badge: 'bg-secondary-subtle text-secondary', icon: 'bi-plus-square' },
};

const PRESET_DEPARTMENTS = [
  'Digital Marketing',
  'Web Developer',
  'App Developer',
  'AI Agent Automation Developer',
  'Sales Executive',
  'Sales Telecaller',
  'Startup Products',
  'Manager / Operations',
  'Maintenance & Support',
  'Office / Workers',
  'Other',
];

export default function AccountantDashboardPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawInitialTab = searchParams.get('tab') || 'sbl_office';
  const initialTab = rawInitialTab === 'zippy_office' ? 'sbl_office' : rawInitialTab;
  const initialTrack = searchParams.get('track') || '';

  const [activeTab, setActiveTab] = useState(
    ['sbl_office', 'clients_revenue', 'remaining_balance'].includes(initialTab) ? initialTab : 'sbl_office'
  );
  const [trackFilter, setTrackFilter] = useState(initialTrack);
  const [groupFilter, setGroupFilter] = useState('');
  const [monthFilter, setMonthFilter] = useState('');

  const [data, setData] = useState({
    clients_revenue: { deals: [], payments: [], role_revenue: {}, role_counts: {} },
    office_expenses: { items: [], totals: {} },
    summary: { monthly_breakdown: [] },
    staff_users: [],
  });
  const [expForm, setExpForm] = useState({
    expense_group: 'salary',
    category_label: 'Staff Salary',
    recipient_user_id: '',
    recipient_name: '',
    department_role: 'Digital Marketing',
    expense_month: new Date().toISOString().slice(0, 7),
    amount: '',
    expense_date: new Date().toISOString().slice(0, 10),
    payment_method: 'Bank Transfer',
    reference_number: '',
    notes: '',
  });
  const [loading, setLoading] = useState(true);
  const hasLoadedRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    const rawParamTab = searchParams.get('tab');
    const paramTab = rawParamTab === 'zippy_office' ? 'sbl_office' : rawParamTab;
    const paramTrack = searchParams.get('track') || '';
    if (paramTab && ['sbl_office', 'clients_revenue', 'remaining_balance'].includes(paramTab) && paramTab !== activeTab) {
      setActiveTab(paramTab);
    }
    if (paramTrack !== trackFilter) setTrackFilter(paramTrack);
  }, [searchParams]);

  const load = async (track = trackFilter, group = groupFilter, month = monthFilter) => {
    const qs = new URLSearchParams();
    if (track) qs.set('track', track);
    if (group) qs.set('expense_group', group);
    if (month) qs.set('month', month);
    const q = qs.toString() ? `?${qs.toString()}` : '';
    const path = `/accountant/dashboard${q}`;
    const cached = getCachedApi(path);
    if (cached) {
      setData(cached);
      hasLoadedRef.current = true;
      setLoading(false);
    } else if (!hasLoadedRef.current) {
      setLoading(true);
    }
    setErr('');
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
    load(trackFilter, groupFilter, monthFilter);
  }, [trackFilter, groupFilter, monthFilter]);

  const switchTab = (nextTab) => {
    setActiveTab(nextTab);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('tab', nextTab);
    setSearchParams(nextParams, { replace: true });
  };

  const selectTrack = (nextTrack) => {
    setTrackFilter(nextTrack);
    const nextParams = new URLSearchParams(searchParams);
    if (nextTrack) nextParams.set('track', nextTrack);
    else nextParams.delete('track');
    setSearchParams(nextParams, { replace: true });
  };

  const selectExpenseGroup = (group) => {
    const defaults = {
      salary: { category_label: 'Staff Salary', department_role: 'Digital Marketing' },
      worker: { category_label: 'Workers Wages', department_role: 'Office / Workers' },
      office_rent: { category_label: 'Office Rent', department_role: 'Office / Workers' },
      custom: { category_label: '', department_role: 'Other' },
    };
    setExpForm((prev) => ({
      ...prev,
      expense_group: group,
      category_label: defaults[group].category_label,
      department_role: defaults[group].department_role,
      recipient_user_id: group === 'salary' ? prev.recipient_user_id : '',
    }));
  };

  const handleStaffSelect = (userId) => {
    const u = (data.staff_users || []).find((st) => String(st.id) === String(userId));
    setExpForm((prev) => ({
      ...prev,
      recipient_user_id: userId,
      recipient_name: u ? u.name : prev.recipient_name,
      department_role: u ? (u.role_name || u.department || prev.department_role) : prev.department_role,
    }));
  };

  const handleSaveExpense = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      const res = await apiFetch('/accountant/expenses', {
        method: 'POST',
        body: {
          ...expForm,
          recipient_user_id: expForm.recipient_user_id || null,
        },
      });
      setMsg(`Saved ${res.expense.category_label} (${formatInr(res.expense.amount)}) under SBL Office.`);
      setExpForm((prev) => ({
        ...prev,
        recipient_name: prev.expense_group === 'salary' ? '' : prev.recipient_name,
        recipient_user_id: '',
        amount: '',
        reference_number: '',
        notes: '',
      }));
      await load(trackFilter, groupFilter, monthFilter);
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteExpense = async (id) => {
    setSaving(true);
    setErr('');
    try {
      await apiFetch(`/accountant/expenses/${id}`, { method: 'DELETE' });
      await load(trackFilter, groupFilter, monthFilter);
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSaving(false);
    }
  };

  const rev = data.clients_revenue || { deals: [], payments: [], role_revenue: {}, role_counts: {} };
  const exp = data.office_expenses || { items: [], totals: {} };
  const expTotals = exp.totals || {};
  const summary = data.summary || { monthly_breakdown: [] };
  const netBalance = Number(summary.net_remaining_balance || 0);

  return (
    <Layout title="Accountant Dashboard — SBL Management Office, Clients Revenue & Net Balance">
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-3">
        <div>
          <span className="badge bg-primary-subtle text-primary mb-1">ACCOUNTANT DASHBOARD · PRIVATE LEDGER</span>
          <h3 className="fw-bold mb-1">SBL Management Office Expenses, Clients Revenue &amp; Remaining Balance</h3>
          <p className="text-secondary small mb-0">
            Exclusive Accountant workspace: manage staff salaries &amp; office expenses, view Manager-closed client revenue by role, and check net profit remaining.
          </p>
        </div>
        <button type="button" className="btn btn-sm btn-outline-dark" onClick={() => window.print()}>
          <i className="bi bi-printer me-1" /> Print Statement
        </button>
      </div>

      {msg && <div className="alert alert-success py-2">{msg}</div>}
      {err && <div className="alert alert-danger py-2">{err}</div>}

      {/* Strictly the 3 Dedicated Accountant Options */}
      <div className="row g-3 mb-4">
        <div className="col-md-4">
          <button
            type="button"
            onClick={() => switchTab('sbl_office')}
            className={`w-100 text-start zippy-card bg-body p-3 border-2 ${activeTab === 'sbl_office' ? 'border-danger shadow-sm' : ''}`}
          >
            <div className="d-flex justify-content-between align-items-center mb-1">
              <span className="badge bg-danger-subtle text-danger">
                <i className="bi bi-building-gear me-1" />OPTION 1 · SBL OFFICE
              </span>
              {activeTab === 'sbl_office' && <i className="bi bi-check-circle-fill text-danger" />}
            </div>
            <div className="fs-4 fw-bold text-danger">{formatInr(expTotals.total)}</div>
            <div className="small text-secondary">Salaries, Workers, Office Rent &amp; Custom Expenses</div>
          </button>
        </div>

        <div className="col-md-4">
          <button
            type="button"
            onClick={() => switchTab('clients_revenue')}
            className={`w-100 text-start zippy-card bg-body p-3 border-2 ${activeTab === 'clients_revenue' ? 'border-success shadow-sm' : ''}`}
          >
            <div className="d-flex justify-content-between align-items-center mb-1">
              <span className="badge bg-success-subtle text-success">
                <i className="bi bi-cash-stack me-1" />OPTION 2 · CLIENTS REVENUE
              </span>
              {activeTab === 'clients_revenue' && <i className="bi bi-check-circle-fill text-success" />}
            </div>
            <div className="fs-4 fw-bold text-success">{formatInr(summary.total_client_revenue)}</div>
            <div className="small text-secondary">Auto-Saved When Manager Closes Deals ({summary.closed_deals_count || 0} Paid)</div>
          </button>
        </div>

        <div className="col-md-4">
          <button
            type="button"
            onClick={() => switchTab('remaining_balance')}
            className={`w-100 text-start zippy-card bg-body p-3 border-2 ${activeTab === 'remaining_balance' ? 'border-primary shadow-sm' : ''}`}
          >
            <div className="d-flex justify-content-between align-items-center mb-1">
              <span className="badge bg-primary-subtle text-primary">
                <i className="bi bi-wallet2 me-1" />OPTION 3 · REMAINING BALANCE
              </span>
              {activeTab === 'remaining_balance' && <i className="bi bi-check-circle-fill text-primary" />}
            </div>
            <div className={`fs-4 fw-bold ${netBalance >= 0 ? 'text-primary' : 'text-danger'}`}>{formatInr(netBalance)}</div>
            <div className="small text-secondary">Total Revenue Minus All Expenses ({summary.profit_margin_pct || 0}% Margin)</div>
          </button>
        </div>
      </div>

      {/* OPTION 1: SBL MANAGEMENT OFFICE (Salaries, Workers, Office Rents, Custom) */}
      {activeTab === 'sbl_office' && (
        <div>
          <div className="row g-3 mb-4">
            <div className="col-6 col-lg-3">
              <div className="zippy-card bg-body p-3">
                <div className="small text-secondary">Digital Marketing Salaries</div>
                <div className="fs-5 fw-bold text-primary">{formatInr(expTotals.digital_marketing_salaries)}</div>
              </div>
            </div>
            <div className="col-6 col-lg-3">
              <div className="zippy-card bg-body p-3">
                <div className="small text-secondary">Developers Salaries</div>
                <div className="fs-5 fw-bold text-info">{formatInr(expTotals.developer_salaries)}</div>
              </div>
            </div>
            <div className="col-6 col-lg-3">
              <div className="zippy-card bg-body p-3">
                <div className="small text-secondary">Workers &amp; Other Staff</div>
                <div className="fs-5 fw-bold text-warning">
                  {formatInr(Number(expTotals.workers || 0) + Number(expTotals.other_staff_salaries || 0))}
                </div>
              </div>
            </div>
            <div className="col-6 col-lg-3">
              <div className="zippy-card bg-body p-3">
                <div className="small text-secondary">Office Rent &amp; Custom</div>
                <div className="fs-5 fw-bold text-danger">
                  {formatInr(Number(expTotals.office_rent || 0) + Number(expTotals.custom || 0))}
                </div>
              </div>
            </div>
          </div>

          <div className="zippy-card bg-body p-4 mb-4 border border-primary">
            <h5 className="fw-bold mb-3">
              <i className="bi bi-building-add text-primary me-2" />
              SBL Management Office — Enter Salaries, Workers, Office Rent &amp; Other Expenses
            </h5>

            <div className="d-flex flex-wrap gap-2 mb-3">
              {Object.entries(EXPENSE_GROUP_META).map(([key, meta]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => selectExpenseGroup(key)}
                  className={`btn btn-sm ${expForm.expense_group === key ? 'btn-primary fw-semibold' : 'btn-outline-secondary'}`}
                >
                  <i className={`bi ${meta.icon} me-1`} />
                  {meta.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleSaveExpense} className="row g-3">
              {expForm.expense_group === 'salary' && (
                <div className="col-md-4">
                  <label className="form-label small fw-semibold">Select Employee (Optional)</label>
                  <select
                    className="form-select"
                    value={expForm.recipient_user_id}
                    onChange={(e) => handleStaffSelect(e.target.value)}
                  >
                    <option value="">-- Enter Custom Staff Name --</option>
                    {(data.staff_users || []).map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.role_name || u.department || 'Staff'})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="col-md-4">
                <label className="form-label small fw-semibold">
                  {expForm.expense_group === 'office_rent'
                    ? 'Landlord / Utility Provider'
                    : expForm.expense_group === 'custom'
                      ? 'Payee / Vendor Name'
                      : 'Employee / Worker Name *'}
                </label>
                <input
                  type="text"
                  className="form-control"
                  placeholder={expForm.expense_group === 'office_rent' ? 'e.g. Building Owner / BESCOM' : 'e.g. Ravi Kumar'}
                  value={expForm.recipient_name}
                  onChange={(e) => setExpForm({ ...expForm, recipient_name: e.target.value })}
                  required={expForm.expense_group === 'salary' || expForm.expense_group === 'worker'}
                />
              </div>

              <div className="col-md-4">
                <label className="form-label small fw-semibold">Role / Department</label>
                <select
                  className="form-select"
                  value={expForm.department_role}
                  onChange={(e) => setExpForm({ ...expForm, department_role: e.target.value })}
                >
                  {PRESET_DEPARTMENTS.map((dept) => (
                    <option key={dept} value={dept}>{dept}</option>
                  ))}
                </select>
              </div>

              <div className="col-md-4">
                <label className="form-label small fw-semibold">
                  {expForm.expense_group === 'custom' ? 'Custom Expense Category Name *' : 'Expense Category *'}
                </label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="e.g. Software Subscriptions / Wi-Fi / Office Supplies"
                  value={expForm.category_label}
                  onChange={(e) => setExpForm({ ...expForm, category_label: e.target.value })}
                  required
                />
              </div>

              <div className="col-md-3">
                <label className="form-label small fw-semibold">Amount (INR) *</label>
                <input
                  type="number"
                  step="0.01"
                  className="form-control fw-bold"
                  placeholder="e.g. 25000"
                  value={expForm.amount}
                  onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })}
                  required
                />
              </div>

              <div className="col-md-2">
                <label className="form-label small fw-semibold">Salary / Expense Month</label>
                <input
                  type="month"
                  className="form-control"
                  value={expForm.expense_month}
                  onChange={(e) => setExpForm({ ...expForm, expense_month: e.target.value })}
                />
              </div>

              <div className="col-md-3">
                <label className="form-label small fw-semibold">Paid Date *</label>
                <input
                  type="date"
                  className="form-control"
                  value={expForm.expense_date}
                  onChange={(e) => setExpForm({ ...expForm, expense_date: e.target.value })}
                  required
                />
              </div>

              <div className="col-md-3">
                <label className="form-label small fw-semibold">Payment Method</label>
                <select
                  className="form-select"
                  value={expForm.payment_method}
                  onChange={(e) => setExpForm({ ...expForm, payment_method: e.target.value })}
                >
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="UPI / NEFT">UPI / NEFT</option>
                  <option value="Cash">Cash</option>
                  <option value="Card">Corporate Card</option>
                  <option value="Cheque">Cheque</option>
                </select>
              </div>

              <div className="col-md-3">
                <label className="form-label small fw-semibold">Reference / Voucher #</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="UTR / Receipt #"
                  value={expForm.reference_number}
                  onChange={(e) => setExpForm({ ...expForm, reference_number: e.target.value })}
                />
              </div>

              <div className="col-md-6">
                <label className="form-label small fw-semibold">Notes</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="Optional details..."
                  value={expForm.notes}
                  onChange={(e) => setExpForm({ ...expForm, notes: e.target.value })}
                />
              </div>

              <div className="col-12 d-flex justify-content-end">
                <button type="submit" className="btn btn-primary fw-semibold" disabled={saving}>
                  <i className="bi bi-check2-circle me-1" />
                  {saving ? 'Saving Entry...' : 'Save SBL Office Expense'}
                </button>
              </div>
            </form>
          </div>

          <div className="zippy-card bg-body p-4">
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
              <h5 className="fw-bold mb-0">SBL Management Office Expense Register ({(exp.items || []).length})</h5>
              <div className="d-flex flex-wrap gap-2">
                <select
                  className="form-select form-select-sm"
                  style={{ width: 'auto' }}
                  value={groupFilter}
                  onChange={(e) => setGroupFilter(e.target.value)}
                >
                  <option value="">All Expense Types</option>
                  <option value="salary">Staff Salaries</option>
                  <option value="worker">Workers Wages</option>
                  <option value="office_rent">Office Rent &amp; Bills</option>
                  <option value="custom">Custom / Other</option>
                </select>
                <input
                  type="month"
                  className="form-control form-control-sm"
                  style={{ width: 'auto' }}
                  value={monthFilter}
                  onChange={(e) => setMonthFilter(e.target.value)}
                />
                {(groupFilter || monthFilter) && (
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    onClick={() => { setGroupFilter(''); setMonthFilter(''); }}
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>

            {loading ? (
              <div className="text-center text-secondary py-4">Loading office expenses...</div>
            ) : (exp.items || []).length === 0 ? (
              <div className="text-center text-secondary py-4">No SBL Office expenses recorded yet.</div>
            ) : (
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0">
                  <thead className="table-light">
                    <tr>
                      <th>Type &amp; Category</th>
                      <th>Payee / Role</th>
                      <th>Month / Paid Date</th>
                      <th>Method / Ref</th>
                      <th>Amount</th>
                      <th className="text-end">Remove</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(exp.items || []).map((item) => {
                      const gm = EXPENSE_GROUP_META[item.expense_group] || EXPENSE_GROUP_META.custom;
                      return (
                        <tr key={item.id}>
                          <td>
                            <span className={`badge ${gm.badge} me-1`}>{gm.label}</span>
                            <div className="fw-semibold small mt-1">{item.category_label}</div>
                          </td>
                          <td className="small">
                            <div className="fw-semibold">{item.recipient_name || item.recipient_user_name || '-'}</div>
                            <div className="text-secondary">{item.department_role || '-'}</div>
                          </td>
                          <td className="small">
                            <div><strong>{item.expense_month || '-'}</strong></div>
                            <div className="text-secondary">{item.expense_date}</div>
                          </td>
                          <td className="small text-secondary">
                            {item.payment_method || '-'}
                            {item.reference_number ? ` · ${item.reference_number}` : ''}
                            {item.notes && <div className="text-truncate" style={{ maxWidth: '180px' }}>{item.notes}</div>}
                          </td>
                          <td className="fw-bold text-danger">{formatInr(item.amount)}</td>
                          <td className="text-end">
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-danger"
                              onClick={() => handleDeleteExpense(item.id)}
                              disabled={saving}
                            >
                              <i className="bi bi-trash" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* OPTION 2: CLIENTS REVENUE (Auto-Synced From Manager Deal Closure by Project Role) */}
      {activeTab === 'clients_revenue' && (
        <div>
          <div className="row g-3 mb-4">
            <div className="col-6 col-md-4 col-xl">
              <button
                type="button"
                onClick={() => selectTrack('')}
                className={`w-100 text-start zippy-card bg-body p-3 border-2 ${trackFilter === '' ? 'border-dark shadow-sm' : ''}`}
              >
                <div className="small text-secondary fw-semibold">All Project Roles ({rev.role_counts?.all || 0})</div>
                <div className="fs-4 fw-bold text-success">{formatInr(rev.role_revenue?.all)}</div>
              </button>
            </div>
            {MARKETING_SALES_TRACK_LIST.map((t) => (
              <div className="col-6 col-md-4 col-xl" key={t.key}>
                <button
                  type="button"
                  onClick={() => selectTrack(t.key)}
                  className={`w-100 text-start zippy-card bg-body p-3 border-2 ${trackFilter === t.key ? `border-${t.color} shadow-sm` : ''}`}
                >
                  <div className={`small text-${t.color} fw-semibold`}>
                    <i className={`bi ${t.icon} me-1`} />
                    {t.shortLabel} ({rev.role_counts?.[t.key] || 0})
                  </div>
                  <div className={`fs-4 fw-bold text-${t.color}`}>{formatInr(rev.role_revenue?.[t.key])}</div>
                </button>
              </div>
            ))}
          </div>

          <div className="zippy-card bg-body p-4 mb-4">
            <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
              <div>
                <h5 className="fw-bold mb-0">
                  <i className="bi bi-cash-coin text-success me-2" />
                  Manager-Closed Deals &amp; Startup Product Sales ({(rev.deals || []).length})
                </h5>
                <div className="small text-secondary">
                  Automatically saved here when Manager closes client deals or Startup Product sales are paid.
                </div>
              </div>
              <select
                className="form-select form-select-sm"
                style={{ width: 'auto' }}
                value={trackFilter}
                onChange={(e) => selectTrack(e.target.value)}
              >
                <option value="">All Project Roles</option>
                {MARKETING_SALES_TRACK_LIST.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
                <option value="general">General / Non-IT</option>
              </select>
            </div>

            {(rev.deals || []).length === 0 ? (
              <div className="text-center text-secondary py-4">No closed client revenue recorded under this project role yet.</div>
            ) : (
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0">
                  <thead className="table-light">
                    <tr>
                      <th>Client &amp; Project</th>
                      <th>Project Role</th>
                      <th>Deal Value</th>
                      <th>Collected Revenue</th>
                      <th>Closed By / Date</th>
                      <th>Status &amp; AMC</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(rev.deals || []).map((d) => {
                      const tm = d.resolved_service_track ? ALL_TRACK_META[d.resolved_service_track] : null;
                      return (
                        <tr key={d.id}>
                          <td>
                            <div className="fw-bold">{d.client_display_name}</div>
                            <div className="small">{d.project_name}</div>
                            <div className="text-secondary small">
                              {d.project_code}
                              {d.it_project_code ? ` · ${d.it_project_code}` : ''}
                            </div>
                          </td>
                          <td>
                            {tm ? (
                              <span className={`badge bg-${tm.color}-subtle text-${tm.color}`}>
                                <i className={`bi ${tm.icon} me-1`} />
                                {tm.shortLabel}
                              </span>
                            ) : (
                              <span className="badge bg-secondary-subtle text-secondary">General</span>
                            )}
                          </td>
                          <td className="small">{formatInr(d.confirmed_amount)}</td>
                          <td>
                            <div className="fw-bold text-success">{formatInr(d.total_paid_amount)}</div>
                            {d.balance_amount > 0 && (
                              <div className="small text-danger">Due: {formatInr(d.balance_amount)}</div>
                            )}
                          </td>
                          <td className="small">
                            <div>{d.closed_by_name || d.sales_exec_name || 'Manager'}</div>
                            <div className="text-secondary">{String(d.last_paid_at || d.confirmed_at || '').slice(0, 16)}</div>
                          </td>
                          <td>
                            <span className={`badge ${d.advance_payment_status === 'paid' ? 'bg-success' : 'bg-warning text-dark'}`}>
                              {d.advance_payment_status === 'paid' ? 'CLOSED · PAID' : 'PARTIAL'}
                            </span>
                            {d.maintenance_plan && d.maintenance_plan !== 'none' && (
                              <div className="small text-secondary mt-1">
                                AMC: {String(d.maintenance_plan).toUpperCase()}
                                {d.maintenance_amount ? ` (${formatInr(d.maintenance_amount)})` : ''}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="zippy-card bg-body p-4">
            <h5 className="fw-bold mb-3">Verified Client Payment Receipts ({(rev.payments || []).length})</h5>
            {(rev.payments || []).length === 0 ? (
              <div className="text-center text-secondary py-3">No verified receipts yet.</div>
            ) : (
              <div className="table-responsive">
                <table className="table table-sm table-hover align-middle mb-0">
                  <thead className="table-light">
                    <tr><th>Date</th><th>Client / Project</th><th>Role</th><th>Type</th><th>Method / Ref</th><th>Amount</th><th>Recorded By</th></tr>
                  </thead>
                  <tbody>
                    {(rev.payments || []).map((pay) => {
                      const tm = pay.resolved_service_track ? ALL_TRACK_META[pay.resolved_service_track] : null;
                      return (
                        <tr key={pay.id}>
                          <td className="small text-secondary">{String(pay.paid_at || '').slice(0, 16)}</td>
                          <td className="small">
                            <div className="fw-semibold">{pay.client_display_name}</div>
                            <div className="text-secondary">{pay.project_code}</div>
                          </td>
                          <td>
                            {tm ? (
                              <span className={`badge bg-${tm.color}-subtle text-${tm.color}`}>{tm.shortLabel}</span>
                            ) : (
                              <span className="badge bg-secondary-subtle text-secondary">General</span>
                            )}
                          </td>
                          <td><span className="badge bg-info-subtle text-info">{String(pay.payment_type).toUpperCase()}</span></td>
                          <td className="small">{pay.payment_method || '-'} {pay.reference_number ? `· ${pay.reference_number}` : ''}</td>
                          <td className="fw-bold text-success">{formatInr(pay.amount)}</td>
                          <td className="small">{pay.recorded_by_name || '-'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* OPTION 3: REMAINING BALANCE (Total Revenue Minus All Expenses) */}
      {activeTab === 'remaining_balance' && (
        <div>
          <div className="row g-4 mb-4">
            <div className="col-lg-6">
              <div className="zippy-card bg-body p-4 h-100 border-success border-2">
                <h5 className="fw-bold text-success mb-3">
                  <i className="bi bi-arrow-down-left-circle-fill me-2" />
                  Total Clients Revenue (+)
                </h5>
                <div className="d-flex justify-content-between py-2 border-bottom">
                  <span>Web Developer Projects</span>
                  <strong>{formatInr(rev.role_revenue?.web_developer)}</strong>
                </div>
                <div className="d-flex justify-content-between py-2 border-bottom">
                  <span>App Developer Projects</span>
                  <strong>{formatInr(rev.role_revenue?.app_developer)}</strong>
                </div>
                <div className="d-flex justify-content-between py-2 border-bottom">
                  <span>AI Agent Automation Projects</span>
                  <strong>{formatInr(rev.role_revenue?.ai_agent_developer)}</strong>
                </div>
                <div className="d-flex justify-content-between py-2 border-bottom">
                  <span>IT Startup Products &amp; Apps Sales</span>
                  <strong>{formatInr(rev.role_revenue?.startup_product)}</strong>
                </div>
                <div className="d-flex justify-content-between py-2 border-bottom">
                  <span>General / Direct Projects</span>
                  <strong>{formatInr(rev.role_revenue?.general)}</strong>
                </div>
                <div className="d-flex justify-content-between pt-3 fs-5 fw-bold text-success">
                  <span>Total Revenue Collected (Includes {formatInr(summary.maintenance_collected)} AMC)</span>
                  <span>{formatInr(summary.total_client_revenue)}</span>
                </div>
              </div>
            </div>

            <div className="col-lg-6">
              <div className="zippy-card bg-body p-4 h-100 border-danger border-2">
                <h5 className="fw-bold text-danger mb-3">
                  <i className="bi bi-arrow-up-right-circle-fill me-2" />
                  Total SBL Management Office Expenses (-)
                </h5>
                <div className="d-flex justify-content-between py-2 border-bottom">
                  <span>Digital Marketing Staff Salaries</span>
                  <strong>{formatInr(expTotals.digital_marketing_salaries)}</strong>
                </div>
                <div className="d-flex justify-content-between py-2 border-bottom">
                  <span>Developers Salaries (Web / App / AI Agent)</span>
                  <strong>{formatInr(expTotals.developer_salaries)}</strong>
                </div>
                <div className="d-flex justify-content-between py-2 border-bottom">
                  <span>Other Staff Salaries</span>
                  <strong>{formatInr(expTotals.other_staff_salaries)}</strong>
                </div>
                <div className="d-flex justify-content-between py-2 border-bottom">
                  <span>Workers / Support Wages</span>
                  <strong>{formatInr(expTotals.workers)}</strong>
                </div>
                <div className="d-flex justify-content-between py-2 border-bottom">
                  <span>Office Rent &amp; Utility Bills</span>
                  <strong>{formatInr(expTotals.office_rent)}</strong>
                </div>
                <div className="d-flex justify-content-between py-2 border-bottom">
                  <span>Other / Custom Office Expenses</span>
                  <strong>{formatInr(expTotals.custom)}</strong>
                </div>
                <div className="d-flex justify-content-between pt-3 fs-5 fw-bold text-danger">
                  <span>Total SBL Management Office Expenses</span>
                  <span>{formatInr(summary.total_office_expenses)}</span>
                </div>
              </div>
            </div>
          </div>

          <div className={`zippy-card bg-body p-4 mb-4 border-2 ${netBalance >= 0 ? 'border-primary' : 'border-danger'}`}>
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3">
              <div>
                <div className="text-uppercase small fw-bold text-secondary">
                  Remaining Net Balance (After All Office Expenses, Salaries, Workers &amp; Rent)
                </div>
                <div className={`display-6 fw-bold ${netBalance >= 0 ? 'text-primary' : 'text-danger'}`}>
                  {formatInr(netBalance)}
                </div>
              </div>
              <div className="text-md-end">
                <span className={`badge fs-6 ${netBalance >= 0 ? 'bg-success' : 'bg-danger'}`}>
                  {netBalance >= 0 ? `PROFIT SURPLUS · ${summary.profit_margin_pct || 0}%` : 'DEFICIT / OVER EXPENSE'}
                </span>
                <div className="small text-secondary mt-1">
                  {formatInr(summary.total_client_revenue)} Revenue &minus; {formatInr(summary.total_office_expenses)} Expenses
                </div>
              </div>
            </div>
          </div>

          <div className="zippy-card bg-body p-4">
            <h5 className="fw-bold mb-3">Monthly Revenue vs Office Expenses &amp; Remaining Balance</h5>
            {(summary.monthly_breakdown || []).length === 0 ? (
              <div className="text-center text-secondary py-3">No monthly transactions yet.</div>
            ) : (
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0">
                  <thead className="table-light">
                    <tr>
                      <th>Month</th>
                      <th>Clients Revenue (+)</th>
                      <th>SBL Office Expenses (-)</th>
                      <th>Remaining Net Balance (=)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(summary.monthly_breakdown || []).map((row) => (
                      <tr key={row.month}>
                        <td className="fw-bold">{row.month}</td>
                        <td className="text-success fw-semibold">{formatInr(row.revenue)}</td>
                        <td className="text-danger fw-semibold">{formatInr(row.expenses)}</td>
                        <td className={`fw-bold ${row.remaining >= 0 ? 'text-primary' : 'text-danger'}`}>
                          {formatInr(row.remaining)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </Layout>
  );
}
