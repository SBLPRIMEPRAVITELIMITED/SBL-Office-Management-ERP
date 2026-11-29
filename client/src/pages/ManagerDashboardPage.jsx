import React, { useEffect, useState } from 'react';
import { apiFetch, formatInr } from '../api/client.js';
import Layout from '../components/Layout.jsx';
import { DELIVERY_BADGE, TRACK_LIST, TRACK_META } from '../config/developerTracks.js';

export default function ManagerDashboardPage() {
  const [data, setData] = useState({
    stats: {},
    submitted_projects: [],
    active_dev_projects: [],
    non_it_deals: [],
    recent_payments: [],
  });
  const [trackFilter, setTrackFilter] = useState('');
  const [payFilter, setPayFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [closingTarget, setClosingTarget] = useState(null);
  const [closeForm, setCloseForm] = useState({
    confirmed_amount: '',
    payment_amount: '',
    payment_type: 'final',
    payment_method: 'UPI / NEFT',
    reference_number: '',
    notes: '',
    mark_fully_closed: true,
  });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = async (track = trackFilter) => {
    setLoading(true);
    try {
      const qs = track ? `?track=${encodeURIComponent(track)}` : '';
      const res = await apiFetch(`/manager/dashboard${qs}`);
      setData(res);
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(trackFilter); }, [trackFilter]);

  const openCloseModal = (item, kind = 'it') => {
    const dealAmt = Number(item.deal_amount ?? item.confirmed_amount ?? 0);
    const balAmt = Number(item.balance_amount ?? Math.max(0, dealAmt - Number(item.paid_amount || 0)));
    setClosingTarget({ ...item, _kind: kind });
    setCloseForm({
      confirmed_amount: dealAmt || '',
      payment_amount: balAmt > 0 ? balAmt : '',
      payment_type: 'final',
      payment_method: 'UPI / NEFT',
      reference_number: '',
      notes: '',
      mark_fully_closed: true,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCloseDeal = async (e) => {
    e.preventDefault();
    if (!closingTarget) return;
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      const endpoint =
        closingTarget._kind === 'non_it'
          ? `/manager/sales-projects/${closingTarget.id}/close-deal`
          : `/manager/projects/${closingTarget.id}/close-deal`;
      const res = await apiFetch(endpoint, { method: 'POST', body: closeForm });
      setMsg(
        `Deal money updated for ${closingTarget.business_name || closingTarget.project_name} (${res.project.project_code}) — Status: ${String(res.advance_payment_status).toUpperCase()}, Total Collected: ${formatInr(res.total_paid)}.`
      );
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

      {msg && <div className="alert alert-success py-2">{msg}</div>}
      {err && <div className="alert alert-danger py-2">{err}</div>}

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
                required
              />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Collect Payment Amount (INR) *</label>
              <input
                type="number"
                className="form-control fw-bold"
                value={closeForm.payment_amount}
                onChange={(e) => setCloseForm({ ...closeForm, payment_amount: e.target.value })}
                placeholder="0"
              />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Payment Type</label>
              <select
                className="form-select"
                value={closeForm.payment_type}
                onChange={(e) => setCloseForm({ ...closeForm, payment_type: e.target.value })}
              >
                <option value="final">Final Settlement</option>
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
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Transaction / Reference #</label>
              <input
                type="text"
                className="form-control"
                placeholder="UTR / Txn ID"
                value={closeForm.reference_number}
                onChange={(e) => setCloseForm({ ...closeForm, reference_number: e.target.value })}
              />
            </div>
            <div className="col-md-8">
              <label className="form-label small fw-semibold">Manager Closure Notes</label>
              <input
                type="text"
                className="form-control"
                placeholder="Final invoice settled, deal closed..."
                value={closeForm.notes}
                onChange={(e) => setCloseForm({ ...closeForm, notes: e.target.value })}
              />
            </div>
            <div className="col-12 d-flex flex-wrap justify-content-between align-items-center gap-2">
              <label className="form-check-label small fw-semibold">
                <input
                  type="checkbox"
                  className="form-check-input me-2"
                  checked={closeForm.mark_fully_closed}
                  onChange={(e) => setCloseForm({ ...closeForm, mark_fully_closed: e.target.checked })}
                />
                Mark Deal Money Fully Closed &amp; Project Completed
              </label>
              <div className="d-flex gap-2">
                <button type="button" className="btn btn-outline-secondary" onClick={() => setClosingTarget(null)}>Cancel</button>
                <button type="submit" className="btn btn-success fw-semibold" disabled={saving}>
                  <i className="bi bi-check-circle-fill me-1" />
                  {saving ? 'Closing Deal...' : 'Record Payment & Close Deal'}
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
            <select className="form-select form-select-sm" style={{ width: 'auto' }} value={trackFilter} onChange={(e) => setTrackFilter(e.target.value)}>
              <option value="">All Developer Roles</option>
              {TRACK_LIST.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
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
                  const tm = TRACK_META[p.service_track] || TRACK_META.web_developer;
                  const dbadge = DELIVERY_BADGE[p.delivery_status] || DELIVERY_BADGE.submitted_delivered;
                  const liveUrl = p.latest_deliverable_url || p.live_url;
                  const isPaid = p.payment_status === 'paid';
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
                        <div className="mt-1">
                          <span className={`badge ${dbadge.cls}`}>{dbadge.label}</span>
                        </div>
                      </td>
                      <td className="text-end">
                        {isPaid ? (
                          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => openCloseModal(p, 'it')}>
                            Add Payment
                          </button>
                        ) : (
                          <button type="button" className="btn btn-sm btn-success fw-semibold" onClick={() => openCloseModal(p, 'it')}>
                            <i className="bi bi-cash-coin me-1" /> Close Deal Money
                          </button>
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

      {/* Ongoing Developer Work + Non-IT Deals */}
      <div className="row g-4">
        <div className="col-lg-6">
          <div className="zippy-card bg-body p-4 h-100">
            <h6 className="fw-bold mb-3">In-Progress Developer Projects ({(data.active_dev_projects || []).length})</h6>
            {(data.active_dev_projects || []).length === 0 ? (
              <div className="text-secondary small">No ongoing projects waiting for developer submission.</div>
            ) : (
              (data.active_dev_projects || []).map((p) => {
                const tm = TRACK_META[p.service_track] || TRACK_META.web_developer;
                const dbadge = DELIVERY_BADGE[p.delivery_status] || DELIVERY_BADGE.confirmed_pending_start;
                return (
                  <div key={p.id} className="d-flex justify-content-between align-items-center border-bottom py-2 small">
                    <div>
                      <div className="fw-semibold">{p.business_name} — {p.project_title}</div>
                      <div className="text-secondary">{p.project_code} · {tm.shortLabel} · Dev: {p.developer_name || 'Queue'}</div>
                    </div>
                    <span className={`badge ${dbadge.cls}`}>{dbadge.label}</span>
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
                      <button type="button" className="btn btn-sm btn-outline-success" onClick={() => openCloseModal(p, 'non_it')}>
                        Close Deal
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}
