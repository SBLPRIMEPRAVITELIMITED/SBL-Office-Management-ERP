import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiFetch, formatInr } from '../api/client.js';
import Layout from '../components/Layout.jsx';
import { ALL_TRACK_META, DELIVERY_BADGE, SERVICE_TRACK_LIST, TRACK_LIST, TRACK_META, inferTrackFromLead, resolveSalesTrackScope } from '../config/developerTracks.js';
import { useAuth } from '../context/AuthContext.jsx';
import {
  MAINTENANCE_PLANS,
  MAINTENANCE_PLAN_MONTHS,
  MAINTENANCE_STATUSES,
  addMonthsToIsoDate,
  formatDateShort,
} from '../config/maintenanceHelpers.js';

const EMPTY_DIRECT_FORM = {
  business_name: '',
  client_name: '',
  client_phone: '',
  client_email: '',
  business_division_id: '',
  project_title: '',
  total_requirements: '',
  confirmed_amount: '',
  advance_payment_status: 'partial',
  advance_amount: '',
  service_track: 'web_developer',
  assigned_developer_id: '',
  tech_stack: TRACK_META.web_developer.defaultTech,
  delivery_timeline: '',
  maintenance_plan: 'none',
  maintenance_status: 'inactive',
  maintenance_amount: '',
  maintenance_start_date: '',
  maintenance_renewal_date: '',
  maintenance_notes: '',
  notes: '',
};

export default function ProjectsPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const salesScope = resolveSalesTrackScope(user);
  const lockedTrack = salesScope !== null && salesScope.length === 1 ? salesScope[0] : '';
  const urlTrack = searchParams.get('track') || '';
  const activeTrack = urlTrack || lockedTrack;
  const availableTracks = lockedTrack ? [ALL_TRACK_META[lockedTrack]].filter(Boolean) : SERVICE_TRACK_LIST;
  const defaultTrack = lockedTrack || 'web_developer';

  const [data, setData] = useState({ projects: [], developers: [], divisions: [], can_see_all_tracks: salesScope === null });
  const [showNewForm, setShowNewForm] = useState(false);
  const [form, setForm] = useState({
    ...EMPTY_DIRECT_FORM,
    service_track: defaultTrack,
    tech_stack: ALL_TRACK_META[defaultTrack]?.defaultTech || '',
  });
  const [sendTarget, setSendTarget] = useState(null);
  const [sendForm, setSendForm] = useState({
    service_track: defaultTrack,
    business_name: '',
    project_title: '',
    total_requirements: '',
    assigned_developer_id: '',
    tech_stack: ALL_TRACK_META[defaultTrack]?.defaultTech || '',
    delivery_timeline: '',
    maintenance_plan: 'none',
    maintenance_status: 'inactive',
    maintenance_amount: '',
    maintenance_start_date: '',
    maintenance_renewal_date: '',
    maintenance_notes: '',
  });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = async () => {
    try {
      const qs = activeTrack ? `?track=${encodeURIComponent(activeTrack)}` : '';
      const res = await apiFetch(`/sales/confirm-clients${qs}`);
      setData(res);
      if (!form.business_division_id && res.divisions?.length) {
        setForm((prev) => ({ ...prev, business_division_id: String(res.divisions[0].id) }));
      }
    } catch (e) {
      setErr(e.message);
    }
  };

  useEffect(() => {
    setForm((prev) => ({
      ...prev,
      service_track: lockedTrack || prev.service_track,
      tech_stack: lockedTrack ? ALL_TRACK_META[lockedTrack]?.defaultTech || prev.tech_stack : prev.tech_stack,
    }));
  }, [lockedTrack]);

  useEffect(() => { load(); }, [activeTrack]);

  const handleTrackChange = (nextTrack) => {
    setForm((prev) => ({
      ...prev,
      service_track: nextTrack,
      tech_stack: nextTrack === 'none' ? '' : (ALL_TRACK_META[nextTrack]?.defaultTech || prev.tech_stack),
    }));
  };

  const handleDirectConfirm = async (e) => {
    e.preventDefault();
    setMsg(''); setErr('');
    setSaving(true);
    try {
      const res = await apiFetch('/sales/confirm-clients', {
        method: 'POST',
        body: {
          ...form,
          service_track: form.service_track === 'none' ? null : form.service_track,
          assigned_developer_id: form.assigned_developer_id || null,
        },
      });
      setShowNewForm(false);
      setForm({
        ...EMPTY_DIRECT_FORM,
        service_track: defaultTrack,
        tech_stack: ALL_TRACK_META[defaultTrack]?.defaultTech || '',
        business_division_id: data.divisions?.[0]?.id ? String(data.divisions[0].id) : '',
      });
      setMsg(
        res.it_project
          ? `Confirmed client ${res.project.project_code} and sent directly to ${ALL_TRACK_META[res.it_project.service_track]?.label || 'Developer'} Dashboard (${res.it_project.project_code})!`
          : `Confirmed client ${res.project.project_code} saved.`
      );
      await load();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSaving(false);
    }
  };

  const applyMaintPlan = (setter, prevObj, nextPlan) => {
    const today = new Date().toISOString().slice(0, 10);
    const start = prevObj.maintenance_start_date || today;
    const months = MAINTENANCE_PLAN_MONTHS[nextPlan];
    setter({
      ...prevObj,
      maintenance_plan: nextPlan,
      maintenance_status: nextPlan === 'none' ? 'inactive' : 'active',
      maintenance_start_date: nextPlan === 'none' ? prevObj.maintenance_start_date : start,
      maintenance_renewal_date: nextPlan === 'none'
        ? prevObj.maintenance_renewal_date
        : (months ? addMonthsToIsoDate(start, months) : prevObj.maintenance_renewal_date),
    });
  };

  const openSendModal = (proj) => {
    const inferred = proj.it_service_track
      || proj.service_track
      || inferTrackFromLead(proj.model_code, proj.division_code);
    const track = lockedTrack || (inferred === 'none' ? defaultTrack : inferred);
    setSendTarget(proj);
    setSendForm({
      service_track: track,
      business_name: proj.it_business_name || proj.customer_name || '',
      project_title: proj.project_name || '',
      total_requirements: proj.it_total_requirements || proj.requirements_summary || proj.lead_requirements || proj.project_name || '',
      assigned_developer_id: '',
      tech_stack: ALL_TRACK_META[track]?.defaultTech || '',
      delivery_timeline: '',
      maintenance_plan: proj.it_maintenance_plan || 'none',
      maintenance_status: proj.it_maintenance_status || 'inactive',
      maintenance_amount: proj.it_maintenance_amount ?? '',
      maintenance_start_date: formatDateShort(proj.it_maintenance_start_date) === '-' ? '' : formatDateShort(proj.it_maintenance_start_date),
      maintenance_renewal_date: formatDateShort(proj.it_maintenance_renewal_date) === '-' ? '' : formatDateShort(proj.it_maintenance_renewal_date),
      maintenance_notes: '',
    });
  };

  const handleSendToDeveloper = async (e) => {
    e.preventDefault();
    if (!sendTarget) return;
    setMsg(''); setErr('');
    setSaving(true);
    try {
      const res = await apiFetch(`/sales/projects/${sendTarget.id}/send-to-developer`, {
        method: 'POST',
        body: {
          ...sendForm,
          assigned_developer_id: sendForm.assigned_developer_id || null,
        },
      });
      setSendTarget(null);
      setMsg(
        `Sent ${res.project.project_code} directly to ${ALL_TRACK_META[res.it_project.service_track]?.label} Dashboard (${res.it_project.project_code}).`
      );
      await load();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSaving(false);
    }
  };

  const projects = data.projects || [];
  const sentToDevCount = projects.filter((p) => Boolean(p.it_project_id)).length;
  const pendingStartCount = projects.filter((p) => ['confirmed_pending_start', 'intake'].includes(p.it_delivery_status)).length;
  const activeOrDoneCount = projects.filter((p) =>
    ['in_development', 'testing_qa', 'client_review', 'submitted_delivered', 'maintenance_active', 'completed'].includes(p.it_delivery_status)
  ).length;

  const salesBackUrl = lockedTrack ? `/sales?track=${lockedTrack}` : '/sales';

  return (
    <Layout title="FINAL — Confirm Clients & Direct Developer Handover" backTo={salesBackUrl}>
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
        <div>
          <h3 className="fw-bold mb-1">
            {lockedTrack
              ? `Confirm Clients — ${TRACK_META[lockedTrack]?.shortLabel} Role Only`
              : 'Confirm Clients (Sales Success → Developer Dashboard)'}
          </h3>
          <p className="text-secondary mb-0">
            {lockedTrack
              ? `Showing & confirming clients exclusively for your ${TRACK_META[lockedTrack]?.shortLabel} workspace.`
              : 'Converted clients with confirmed requirements are sent straight to the 3 Developer Dashboards (Web, App, AI Agent) so developers can start work immediately.'}
          </p>
        </div>
        <div className="d-flex flex-wrap gap-2">
          <Link to={salesBackUrl} className="btn btn-outline-secondary">
            <i className="bi bi-arrow-left me-1" /> Back to Sales
          </Link>
          <button type="button" className="btn btn-success" onClick={() => setShowNewForm((v) => !v)}>
            <i className={`bi ${showNewForm ? 'bi-x-lg' : 'bi-person-plus-fill'} me-1`} />
            {showNewForm ? 'Close Form' : 'Confirm New Client to Developer'}
          </button>
        </div>
      </div>

      {!lockedTrack && data.can_see_all_tracks !== false && (
        <div className="d-flex flex-wrap gap-2 mb-3">
          <button
            type="button"
            className={`btn btn-sm ${!urlTrack ? 'btn-dark' : 'btn-outline-dark'}`}
            onClick={() => setSearchParams({}, { replace: true })}
          >
            All Project Roles
          </button>
          {SERVICE_TRACK_LIST.map((t) => (
            <button
              key={t.key}
              type="button"
              className={`btn btn-sm ${urlTrack === t.key ? `btn-${t.color}` : `btn-outline-${t.color}`}`}
              onClick={() => setSearchParams({ track: t.key }, { replace: true })}
            >
              <i className={`bi ${t.icon} me-1`} />
              {t.shortLabel}
            </button>
          ))}
        </div>
      )}

      {msg && <div className="alert alert-success py-2">{msg}</div>}
      {err && <div className="alert alert-danger py-2">{err}</div>}

      <div className="row g-3 mb-4">
        <div className="col-6 col-lg-3">
          <div className="zippy-card bg-body p-3">
            <div className="small text-secondary">Total Confirmed Clients</div>
            <div className="fs-4 fw-bold text-success">{projects.length}</div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="zippy-card bg-body p-3">
            <div className="small text-secondary">Sent to Developers</div>
            <div className="fs-4 fw-bold text-primary">{sentToDevCount}</div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="zippy-card bg-body p-3">
            <div className="small text-secondary">Waiting Dev Start</div>
            <div className="fs-4 fw-bold text-info">{pendingStartCount}</div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="zippy-card bg-body p-3">
            <div className="small text-secondary">Started / Delivered by Dev</div>
            <div className="fs-4 fw-bold text-success">{activeOrDoneCount}</div>
          </div>
        </div>
      </div>

      {showNewForm && (
        <div className="zippy-card bg-body p-4 mb-4 border border-success">
          <h5 className="fw-bold mb-3">
            <i className="bi bi-person-check-fill text-success me-2" />
            Confirm Converted Client & Send Direct to Developer Dashboard
          </h5>
          <form onSubmit={handleDirectConfirm} className="row g-3">
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Business / Company Name *</label>
              <input
                className="form-control"
                placeholder="e.g., Sri Lakshmi Traders Pvt Ltd"
                value={form.business_name}
                onChange={(e) => setForm({ ...form, business_name: e.target.value })}
                required
              />
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Client Contact Name *</label>
              <input
                className="form-control"
                placeholder="Client Name"
                value={form.client_name}
                onChange={(e) => setForm({ ...form, client_name: e.target.value })}
                required
              />
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Client Phone *</label>
              <input
                className="form-control"
                placeholder="+919876543210"
                value={form.client_phone}
                onChange={(e) => setForm({ ...form, client_phone: e.target.value })}
                required
              />
            </div>

            <div className="col-md-4">
              <label className="form-label small fw-semibold">Client Email</label>
              <input
                type="email"
                className="form-control"
                value={form.client_email}
                onChange={(e) => setForm({ ...form, client_email: e.target.value })}
              />
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Business Division *</label>
              <select
                className="form-select"
                value={form.business_division_id}
                onChange={(e) => setForm({ ...form, business_division_id: e.target.value })}
              >
                {(data.divisions || []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Project Title *</label>
              <input
                className="form-control"
                placeholder="e.g., E-Commerce Web Portal"
                value={form.project_title}
                onChange={(e) => setForm({ ...form, project_title: e.target.value })}
                required
              />
            </div>

            <div className="col-12">
              <div className="p-3 rounded-3 border bg-info-subtle row g-2 mx-0">
                <div className="col-12 d-flex justify-content-between align-items-center">
                  <span className="small fw-bold text-info-emphasis">
                    Option 1 — Developer Handoff (Requirements &amp; Role Only · Price Hidden from Developers)
                  </span>
                </div>
                <div className="col-12">
                  <label className="form-label small fw-semibold">Total Client Requirements *</label>
                  <textarea
                    rows={3}
                    className="form-control"
                    placeholder="Enter complete requirements collected by sales..."
                    value={form.total_requirements}
                    onChange={(e) => setForm({ ...form, total_requirements: e.target.value })}
                    required
                  />
                </div>
                <div className="col-md-4">
                  <label className="form-label small fw-semibold">Project Role / Developer Track *</label>
                  <select
                    className="form-select fw-semibold"
                    value={form.service_track}
                    onChange={(e) => handleTrackChange(e.target.value)}
                    disabled={Boolean(lockedTrack)}
                  >
                    {availableTracks.map((t) => (
                      <option key={t.key} value={t.key}>{t.label}</option>
                    ))}
                    {!lockedTrack && <option value="none">No Developer Needed (Non-IT)</option>}
                  </select>
                </div>
                <div className="col-md-4">
                  <label className="form-label small fw-semibold">Assign Developer</label>
                  <select
                    className="form-select"
                    value={form.assigned_developer_id}
                    onChange={(e) => setForm({ ...form, assigned_developer_id: e.target.value })}
                    disabled={form.service_track === 'none'}
                  >
                    <option value="">Auto-Assign Track Developer</option>
                    {(data.developers || []).map((d) => (
                      <option key={d.id} value={d.id}>{d.name} ({d.role_name})</option>
                    ))}
                  </select>
                </div>
                <div className="col-md-4">
                  <label className="form-label small fw-semibold">Delivery Timeline</label>
                  <input className="form-control" placeholder="e.g., 4 Weeks" value={form.delivery_timeline} onChange={(e) => setForm({ ...form, delivery_timeline: e.target.value })} />
                </div>
              </div>
            </div>

            <div className="col-12">
              <div className="p-3 rounded-3 border bg-success-subtle row g-2 mx-0">
                <div className="col-12">
                  <span className="small fw-bold text-success">
                    Option 2 — Price &amp; Maintenance (Synced Directly to Manager Dashboard Under Selected Role)
                  </span>
                </div>
                <div className="col-md-4">
                  <label className="form-label small fw-semibold">Confirmed Value (INR) *</label>
                  <input
                    type="number"
                    className="form-control"
                    value={form.confirmed_amount}
                    onChange={(e) => setForm({ ...form, confirmed_amount: e.target.value })}
                    required
                  />
                </div>
                <div className="col-md-4">
                  <label className="form-label small fw-semibold">Advance Status</label>
                  <select className="form-select" value={form.advance_payment_status} onChange={(e) => setForm({ ...form, advance_payment_status: e.target.value })}>
                    <option value="unpaid">Unpaid</option>
                    <option value="partial">Partial Advance</option>
                    <option value="paid">Paid</option>
                  </select>
                </div>
                <div className="col-md-4">
                  <label className="form-label small fw-semibold">Advance Amount (INR)</label>
                  <input type="number" className="form-control" value={form.advance_amount} onChange={(e) => setForm({ ...form, advance_amount: e.target.value })} />
                </div>
                <div className="col-md-3">
                  <label className="form-label small fw-semibold">Maintenance Plan</label>
                  <select className="form-select" value={form.maintenance_plan} onChange={(e) => applyMaintPlan(setForm, form, e.target.value)}>
                    {MAINTENANCE_PLANS.map((m) => (
                      <option key={m.value} value={m.value}>{m.label}</option>
                    ))}
                  </select>
                </div>
                <div className="col-md-2">
                  <label className="form-label small fw-semibold">AMC Status</label>
                  <select className="form-select" value={form.maintenance_status} onChange={(e) => setForm({ ...form, maintenance_status: e.target.value })}>
                    {MAINTENANCE_STATUSES.map((m) => (
                      <option key={m.value} value={m.value}>{m.label}</option>
                    ))}
                  </select>
                </div>
                <div className="col-md-2">
                  <label className="form-label small fw-semibold">AMC Fee (INR)</label>
                  <input type="number" className="form-control" value={form.maintenance_amount} onChange={(e) => setForm({ ...form, maintenance_amount: e.target.value })} />
                </div>
                <div className="col-md-2">
                  <label className="form-label small fw-semibold">Start Date</label>
                  <input type="date" className="form-control" value={form.maintenance_start_date} onChange={(e) => setForm({ ...form, maintenance_start_date: e.target.value })} />
                </div>
                <div className="col-md-3">
                  <label className="form-label small fw-semibold">Valid Until</label>
                  <input type="date" className="form-control" value={form.maintenance_renewal_date} onChange={(e) => setForm({ ...form, maintenance_renewal_date: e.target.value })} />
                </div>
              </div>
            </div>

            <div className="col-12 d-flex justify-content-end gap-2">
              <button type="button" className="btn btn-outline-secondary" onClick={() => setShowNewForm(false)}>Cancel</button>
              <button type="submit" className="btn btn-success fw-semibold" disabled={saving}>
                {saving ? 'Confirming...' : 'Confirm Client & Send to Developer'}
              </button>
            </div>
          </form>
        </div>
      )}

      {sendTarget && (
        <div className="zippy-card bg-body p-4 mb-4 border border-primary">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <h5 className="fw-bold mb-0">
              Send {sendTarget.project_code} ({sendTarget.customer_name}) to Developer Dashboard
            </h5>
            <button type="button" className="btn-close" onClick={() => setSendTarget(null)} />
          </div>
          <form onSubmit={handleSendToDeveloper} className="row g-3">
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Developer Track *</label>
              <select
                className="form-select"
                value={sendForm.service_track}
                onChange={(e) => setSendForm({
                  ...sendForm,
                  service_track: e.target.value,
                  tech_stack: ALL_TRACK_META[e.target.value]?.defaultTech || sendForm.tech_stack,
                })}
                disabled={Boolean(lockedTrack)}
              >
                {availableTracks.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
              </select>
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Business Name *</label>
              <input className="form-control" value={sendForm.business_name} onChange={(e) => setSendForm({ ...sendForm, business_name: e.target.value })} required />
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Assign Developer</label>
              <select className="form-select" value={sendForm.assigned_developer_id} onChange={(e) => setSendForm({ ...sendForm, assigned_developer_id: e.target.value })}>
                <option value="">Auto-Assign Track Developer</option>
                {(data.developers || []).map((d) => <option key={d.id} value={d.id}>{d.name} ({d.role_name})</option>)}
              </select>
            </div>
            <div className="col-12">
              <label className="form-label small fw-semibold">Total Client Requirements (Price stays hidden from Developers) *</label>
              <textarea rows={3} className="form-control" value={sendForm.total_requirements} onChange={(e) => setSendForm({ ...sendForm, total_requirements: e.target.value })} required />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Maintenance Plan (For Manager)</label>
              <select className="form-select" value={sendForm.maintenance_plan} onChange={(e) => applyMaintPlan(setSendForm, sendForm, e.target.value)}>
                {MAINTENANCE_PLANS.map((m) => (
                  <option key={m.value} value={m.value}>{m.label}</option>
                ))}
              </select>
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">AMC Fee (INR)</label>
              <input type="number" className="form-control" value={sendForm.maintenance_amount} onChange={(e) => setSendForm({ ...sendForm, maintenance_amount: e.target.value })} />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Start Date</label>
              <input type="date" className="form-control" value={sendForm.maintenance_start_date} onChange={(e) => setSendForm({ ...sendForm, maintenance_start_date: e.target.value })} />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Valid Until</label>
              <input type="date" className="form-control" value={sendForm.maintenance_renewal_date} onChange={(e) => setSendForm({ ...sendForm, maintenance_renewal_date: e.target.value })} />
            </div>
            <div className="col-12 d-flex justify-content-end gap-2">
              <button type="button" className="btn btn-outline-secondary" onClick={() => setSendTarget(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary fw-semibold" disabled={saving}>
                {saving ? 'Sending...' : 'Confirm & Send to Developer'}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="zippy-card bg-body p-4">
        <h5 className="fw-bold mb-3">Confirmed Clients Ledger</h5>
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead>
              <tr>
                <th>Code</th>
                <th>Business & Client</th>
                <th>Division & Requirements</th>
                <th>Confirmed Value</th>
                <th>Developer Track & Status</th>
                <th>Confirmed At</th>
                <th className="text-end">Action</th>
              </tr>
            </thead>
            <tbody>
              {projects.length === 0 ? (
                <tr><td colSpan={7} className="text-center text-secondary py-4">No confirmed clients yet.</td></tr>
              ) : (
                projects.map((p) => {
                  const tm = p.it_service_track ? (ALL_TRACK_META[p.it_service_track] || TRACK_META[p.it_service_track]) : null;
                  const dbadge = p.it_delivery_status ? DELIVERY_BADGE[p.it_delivery_status] : null;
                  return (
                    <tr key={p.id}>
                      <td>
                        <div className="fw-bold">{p.project_code}</div>
                        {p.it_project_code && <div className="small text-primary">{p.it_project_code}</div>}
                      </td>
                      <td>
                        <div className="fw-semibold">{p.it_business_name || p.customer_name}</div>
                        <div className="small text-secondary">{p.project_name} · {p.phone_e164}</div>
                        <div className="small text-secondary">Sales: {p.sales_exec_name}</div>
                      </td>
                      <td style={{ maxWidth: '280px' }}>
                        <div className="small fw-semibold">{p.division_name}</div>
                        <div className="small text-secondary text-truncate">
                          {p.it_total_requirements || p.requirements_summary || p.lead_requirements || '-'}
                        </div>
                      </td>
                      <td>
                        <div className="fw-bold text-success">{formatInr(p.confirmed_amount)}</div>
                        <span className={`badge ${p.advance_payment_status === 'paid' ? 'bg-success' : 'bg-info-subtle text-info'}`}>
                          {p.advance_payment_status === 'paid' ? 'DEAL CLOSED · PAID' : String(p.advance_payment_status).toUpperCase()}
                        </span>
                        {p.it_maintenance_status === 'active' && (
                          <div className="mt-1">
                            <span className="badge bg-warning text-dark">
                              AMC ACTIVE{p.it_maintenance_renewal_date ? ` · Till ${String(p.it_maintenance_renewal_date).slice(0, 10)}` : ''}
                            </span>
                          </div>
                        )}
                      </td>
                      <td>
                        {tm ? (
                          <div>
                            <span className={`badge bg-${tm.color}-subtle text-${tm.color} me-1`}>
                              <i className={`bi ${tm.icon} me-1`} />
                              {tm.shortLabel}
                            </span>
                            {dbadge && <span className={`badge ${dbadge.cls}`}>{dbadge.label}</span>}
                            <div className="small text-secondary mt-1">Dev: {p.assigned_dev_name || p.developer_name || 'Track Queue'}</div>
                          </div>
                        ) : (
                          <span className="badge bg-secondary-subtle text-secondary">Not Assigned to Dev</span>
                        )}
                      </td>
                      <td className="small text-secondary">{String(p.confirmed_at || '').slice(0, 16)}</td>
                      <td className="text-end">
                        <div className="d-flex justify-content-end gap-1">
                          <button
                            type="button"
                            className={`btn btn-sm ${p.it_project_id ? 'btn-outline-secondary' : 'btn-primary'}`}
                            onClick={() => openSendModal(p)}
                          >
                            {p.it_project_id ? 'Update Dev' : 'Send to Developer'}
                          </button>
                          {p.lead_id && (
                            <Link to={`/sales/leads/${p.lead_id}`} className="btn btn-sm btn-outline-success">
                              Lead
                            </Link>
                          )}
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
    </Layout>
  );
}
