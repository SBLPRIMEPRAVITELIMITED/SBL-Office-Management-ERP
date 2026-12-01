import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiFetch, formatInr } from '../api/client.js';
import Layout from '../components/Layout.jsx';
import { ALL_TRACK_META, DELIVERY_BADGE, TRACK_META } from '../config/developerTracks.js';
import {
  ENV_TYPES,
  EXISTING_CATEGORY_CARDS,
  MAINTENANCE_PLANS,
  MAINTENANCE_STATUSES,
  TICKET_TYPES,
  addMonthsToIsoDate,
  formatDateShort,
  getMaintenanceExpiryBadge,
} from '../config/maintenanceHelpers.js';

export default function ExistingClientDetailPage() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [form, setForm] = useState(null);
  const [ticketForm, setTicketForm] = useState({
    ticket_type: 'general_maintenance',
    priority: 'medium',
    title: '',
    description: '',
    status: 'open',
  });
  const [envForm, setEnvForm] = useState({
    env_type: 'domain_dns',
    label: '',
    endpoint_url: '',
    access_identifier: '',
    provider_name: '',
    renewal_date: '',
    notes: '',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = async () => {
    setLoading(true);
    setErr('');
    try {
      const res = await apiFetch(`/existing-clients/projects/${id}`);
      setData(res);
      const p = res.project;
      setForm({
        client_name: p.client_name || '',
        business_name: p.business_name || '',
        client_phone: p.client_phone || '',
        client_email: p.client_email || '',
        project_title: p.project_title || '',
        service_track: p.service_track || 'web_developer',
        delivery_status: p.delivery_status || 'completed',
        assigned_developer_id: p.assigned_developer_id || '',
        live_url: p.live_url || '',
        repository_url: p.repository_url || '',
        tech_stack: p.tech_stack || '',
        confirmed_amount: p.confirmed_amount ?? p.resolved_confirmed_amount ?? '',
        maintenance_plan: p.maintenance_plan || 'none',
        maintenance_status: p.maintenance_status || 'inactive',
        maintenance_amount: p.maintenance_amount ?? '',
        maintenance_start_date: formatDateShort(p.maintenance_start_date) === '-' ? '' : formatDateShort(p.maintenance_start_date),
        maintenance_renewal_date: formatDateShort(p.maintenance_renewal_date) === '-' ? '' : formatDateShort(p.maintenance_renewal_date),
        maintenance_notes: p.maintenance_notes || '',
        total_requirements: p.total_requirements || '',
      });
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [id]);

  const handleSaveDetails = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      await apiFetch(`/existing-clients/projects/${id}`, {
        method: 'PUT',
        body: form,
      });
      setMsg('Client details and maintenance schedule updated.');
      await load();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSaving(false);
    }
  };

  const extendRenewal = (months) => {
    const baseDate = form.maintenance_renewal_date || form.maintenance_start_date || new Date().toISOString().slice(0, 10);
    setForm((prev) => ({
      ...prev,
      maintenance_start_date: prev.maintenance_start_date || new Date().toISOString().slice(0, 10),
      maintenance_renewal_date: addMonthsToIsoDate(baseDate, months),
      maintenance_status: 'active',
    }));
  };

  const handleAddTicket = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      await apiFetch(`/existing-clients/projects/${id}/maintenance`, {
        method: 'POST',
        body: ticketForm,
      });
      setTicketForm({ ticket_type: 'general_maintenance', priority: 'medium', title: '', description: '', status: 'open' });
      setMsg('Maintenance ticket logged.');
      await load();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSaving(false);
    }
  };

  const handleTicketStatus = async (logId, status) => {
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      await apiFetch(`/existing-clients/maintenance/${logId}`, {
        method: 'PUT',
        body: { status },
      });
      setMsg(`Ticket marked ${status.replace('_', ' ')}.`);
      await load();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSaving(false);
    }
  };

  const handleAddEnv = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      await apiFetch(`/existing-clients/projects/${id}/environments`, {
        method: 'POST',
        body: envForm,
      });
      setEnvForm({
        env_type: 'domain_dns',
        label: '',
        endpoint_url: '',
        access_identifier: '',
        provider_name: '',
        renewal_date: '',
        notes: '',
      });
      setMsg('Technical environment / renewal asset saved.');
      await load();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEnv = async (envId) => {
    setSaving(true);
    try {
      await apiFetch(`/existing-clients/environments/${envId}`, { method: 'DELETE' });
      await load();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading && !data) {
    return (
      <Layout title="Manage Existing Client">
        <div className="text-center text-secondary py-5">Loading client maintenance profile...</div>
      </Layout>
    );
  }

  if (!data || !form) {
    return (
      <Layout title="Manage Existing Client">
        <div className="alert alert-danger">{err || 'Existing client project not found.'}</div>
        <Link to="/existing-clients" className="btn btn-outline-secondary">Back to Existing Clients</Link>
      </Layout>
    );
  }

  const p = data.project;
  const canViewPricing = data.can_view_pricing !== false;
  const tm = ALL_TRACK_META[p.service_track] || TRACK_META.web_developer;
  const catCard = EXISTING_CATEGORY_CARDS.find((c) => c.key === p.service_track);
  const expBadge = getMaintenanceExpiryBadge(p);
  const dbadge = DELIVERY_BADGE[p.delivery_status] || DELIVERY_BADGE.completed;
  const deliverables = data.deliverables || [];
  const logs = data.maintenance_logs || [];
  const envs = data.environments || [];
  const milestones = data.milestones || [];
  const doneMilestones = milestones.filter((m) => m.status === 'done').length;

  return (
    <Layout title={`Manage Client: ${p.client_name}`}>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <Link to={`/existing-clients?track=${p.service_track}`} className="btn btn-sm btn-outline-secondary">
          <i className="bi bi-arrow-left me-1" /> Back to Existing Clients
        </Link>
        <div className="d-flex flex-wrap gap-2">
          {p.live_url && (
            <a href={p.live_url} target="_blank" rel="noreferrer" className="btn btn-sm btn-outline-primary">
              <i className="bi bi-box-arrow-up-right me-1" /> Open Live Site / App
            </a>
          )}
          <button type="button" className="btn btn-sm btn-outline-dark" onClick={() => window.print()}>
            <i className="bi bi-printer me-1" /> Print AMC Summary
          </button>
        </div>
      </div>

      {msg && <div className="alert alert-success py-2">{msg}</div>}
      {err && <div className="alert alert-danger py-2">{err}</div>}

      {/* Top Client Overview Banner */}
      <div className="zippy-card bg-body p-4 mb-4">
        <div className="d-flex flex-wrap justify-content-between align-items-start gap-3">
          <div>
            <div className="d-flex flex-wrap gap-2 mb-2">
              <span className={`badge bg-${tm.color}-subtle text-${tm.color}`}>
                <i className={`bi ${tm.icon} me-1`} />
                {catCard?.shortLabel || tm.shortLabel}
              </span>
              <span className={`badge ${dbadge.cls}`}>{dbadge.label}</span>
              <span className={`badge ${expBadge.cls}`}>{expBadge.label} {expBadge.detail ? `· ${expBadge.detail}` : ''}</span>
              <span className="badge bg-light text-dark border">{p.project_code}</span>
            </div>
            <h3 className="fw-bold mb-1">{p.client_name} — {p.business_name}</h3>
            <div className="text-secondary small">
              <strong>{p.project_title}</strong>
              {p.client_phone ? ` · ${p.client_phone}` : ''}
              {p.client_email ? ` · ${p.client_email}` : ''}
            </div>
          </div>
          <div className="text-md-end small">
            {canViewPricing && (
              <>
                <div>Maintenance Fee: <strong className="text-primary fs-6">{formatInr(p.maintenance_amount)}</strong></div>
                <div>Build Value: <strong>{formatInr(p.resolved_confirmed_amount)}</strong></div>
              </>
            )}
            <div className="text-secondary">
              AMC Window: <strong>{formatDateShort(p.maintenance_start_date)}</strong> to{' '}
              <strong className={p.maintenance_expiry_state === 'expired' ? 'text-danger' : 'text-success'}>
                {formatDateShort(p.maintenance_renewal_date)}
              </strong>
            </div>
          </div>
        </div>
      </div>

      <div className="row g-4">
        {/* Left: Manage Client Info & Maintenance Contract */}
        <div className="col-lg-7">
          <div className="zippy-card bg-body p-4 mb-4">
            <h5 className="fw-bold mb-3">
              <i className="bi bi-sliders text-primary me-2" />
              Manage Client Details &amp; Maintenance Validity
            </h5>
            <form onSubmit={handleSaveDetails} className="row g-3">
              <div className="col-md-6">
                <label className="form-label small fw-semibold">Client Name *</label>
                <input
                  type="text"
                  className="form-control"
                  value={form.client_name}
                  onChange={(e) => setForm({ ...form, client_name: e.target.value })}
                  required
                />
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-semibold">Business Name *</label>
                <input
                  type="text"
                  className="form-control"
                  value={form.business_name}
                  onChange={(e) => setForm({ ...form, business_name: e.target.value })}
                  required
                />
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-semibold">Phone</label>
                <input
                  type="text"
                  className="form-control"
                  value={form.client_phone}
                  onChange={(e) => setForm({ ...form, client_phone: e.target.value })}
                />
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-semibold">Email</label>
                <input
                  type="email"
                  className="form-control"
                  value={form.client_email}
                  onChange={(e) => setForm({ ...form, client_email: e.target.value })}
                />
              </div>
              <div className="col-md-8">
                <label className="form-label small fw-semibold">Project Title *</label>
                <input
                  type="text"
                  className="form-control"
                  value={form.project_title}
                  onChange={(e) => setForm({ ...form, project_title: e.target.value })}
                  required
                />
              </div>
              <div className="col-md-4">
                <label className="form-label small fw-semibold">Assigned Engineer</label>
                <select
                  className="form-select"
                  value={form.assigned_developer_id}
                  onChange={(e) => setForm({ ...form, assigned_developer_id: e.target.value })}
                >
                  <option value="">-- Unassigned --</option>
                  {(data.developers || []).map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-semibold">Live Website / App / Agent URL</label>
                <input
                  type="text"
                  className="form-control"
                  value={form.live_url}
                  onChange={(e) => setForm({ ...form, live_url: e.target.value })}
                />
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-semibold">Repository URL</label>
                <input
                  type="text"
                  className="form-control"
                  value={form.repository_url}
                  onChange={(e) => setForm({ ...form, repository_url: e.target.value })}
                />
              </div>

              <div className="col-12"><hr className="my-1" /></div>

              <div className={canViewPricing ? 'col-md-4' : 'col-md-6'}>
                <label className="form-label small fw-semibold">Maintenance Plan</label>
                <select
                  className="form-select"
                  value={form.maintenance_plan}
                  onChange={(e) => setForm({ ...form, maintenance_plan: e.target.value })}
                >
                  {MAINTENANCE_PLANS.map((m) => (
                    <option key={m.value} value={m.value}>{m.label}</option>
                  ))}
                </select>
              </div>
              <div className={canViewPricing ? 'col-md-4' : 'col-md-6'}>
                <label className="form-label small fw-semibold">Maintenance Status</label>
                <select
                  className="form-select"
                  value={form.maintenance_status}
                  onChange={(e) => setForm({ ...form, maintenance_status: e.target.value })}
                >
                  {MAINTENANCE_STATUSES.map((m) => (
                    <option key={m.value} value={m.value}>{m.label}</option>
                  ))}
                </select>
              </div>
              {canViewPricing && (
                <div className="col-md-4">
                  <label className="form-label small fw-semibold">Maintenance Fee (INR)</label>
                  <input
                    type="number"
                    className="form-control fw-bold"
                    value={form.maintenance_amount}
                    onChange={(e) => setForm({ ...form, maintenance_amount: e.target.value })}
                  />
                </div>
              )}
              <div className="col-md-5">
                <label className="form-label small fw-semibold">Maintenance Start Date</label>
                <input
                  type="date"
                  className="form-control"
                  value={form.maintenance_start_date}
                  onChange={(e) => setForm({ ...form, maintenance_start_date: e.target.value })}
                />
              </div>
              <div className="col-md-7">
                <label className="form-label small fw-semibold">Valid Until / Next Renewal Date</label>
                <div className="input-group">
                  <input
                    type="date"
                    className="form-control fw-semibold"
                    value={form.maintenance_renewal_date}
                    onChange={(e) => setForm({ ...form, maintenance_renewal_date: e.target.value })}
                  />
                  <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => extendRenewal(1)}>+1M</button>
                  <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => extendRenewal(3)}>+3M</button>
                  <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => extendRenewal(12)}>+1Y</button>
                </div>
              </div>
              <div className="col-12">
                <label className="form-label small fw-semibold">Maintenance Terms / SLAs / Notes</label>
                <textarea
                  rows="2"
                  className="form-control"
                  value={form.maintenance_notes}
                  onChange={(e) => setForm({ ...form, maintenance_notes: e.target.value })}
                />
              </div>
              <div className="col-12">
                <label className="form-label small fw-semibold">Delivered Scope / Requirements</label>
                <textarea
                  rows="3"
                  className="form-control"
                  value={form.total_requirements}
                  onChange={(e) => setForm({ ...form, total_requirements: e.target.value })}
                />
              </div>
              <div className="col-12 d-flex justify-content-end">
                <button type="submit" className="btn btn-primary fw-semibold" disabled={saving}>
                  <i className="bi bi-check2-circle me-1" />
                  {saving ? 'Saving...' : 'Save Client & Maintenance Changes'}
                </button>
              </div>
            </form>
          </div>

          {/* Environments & Renewal Assets */}
          <div className="zippy-card bg-body p-4">
            <h5 className="fw-bold mb-3">
              <i className="bi bi-hdd-network text-info me-2" />
              Domains, Hosting, Stores &amp; Automation Assets ({envs.length})
            </h5>
            <form onSubmit={handleAddEnv} className="row g-2 mb-3">
              <div className="col-md-4">
                <select
                  className="form-select form-select-sm"
                  value={envForm.env_type}
                  onChange={(e) => setEnvForm({ ...envForm, env_type: e.target.value })}
                >
                  {ENV_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>
              <div className="col-md-4">
                <input
                  type="text"
                  className="form-control form-control-sm"
                  placeholder="Label (e.g. Primary Domain)"
                  value={envForm.label}
                  onChange={(e) => setEnvForm({ ...envForm, label: e.target.value })}
                  required
                />
              </div>
              <div className="col-md-4">
                <input
                  type="date"
                  className="form-control form-control-sm"
                  title="Asset Renewal Date"
                  value={envForm.renewal_date}
                  onChange={(e) => setEnvForm({ ...envForm, renewal_date: e.target.value })}
                />
              </div>
              <div className="col-md-5">
                <input
                  type="text"
                  className="form-control form-control-sm"
                  placeholder="Endpoint / Dashboard URL"
                  value={envForm.endpoint_url}
                  onChange={(e) => setEnvForm({ ...envForm, endpoint_url: e.target.value })}
                />
              </div>
              <div className="col-md-4">
                <input
                  type="text"
                  className="form-control form-control-sm"
                  placeholder="Provider (Hostinger, AWS, Meta...)"
                  value={envForm.provider_name}
                  onChange={(e) => setEnvForm({ ...envForm, provider_name: e.target.value })}
                />
              </div>
              <div className="col-md-3 d-grid">
                <button type="submit" className="btn btn-sm btn-info text-white fw-semibold" disabled={saving}>
                  Add Asset
                </button>
              </div>
            </form>

            {envs.length === 0 ? (
              <div className="text-secondary small">No hosting/domain/store assets tracked yet.</div>
            ) : (
              <div className="list-group list-group-flush">
                {envs.map((env) => (
                  <div key={env.id} className="list-group-item px-0 d-flex justify-content-between align-items-center gap-2">
                    <div className="small">
                      <span className="badge bg-light text-dark border me-2">{env.env_type}</span>
                      <strong>{env.label}</strong>
                      {env.provider_name ? ` · ${env.provider_name}` : ''}
                      {env.renewal_date ? ` · Renew: ${formatDateShort(env.renewal_date)}` : ''}
                      {env.endpoint_url && (
                        <div>
                          <a href={env.endpoint_url} target="_blank" rel="noreferrer" className="text-primary text-decoration-none">
                            {env.endpoint_url}
                          </a>
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-danger"
                      onClick={() => handleDeleteEnv(env.id)}
                    >
                      <i className="bi bi-trash" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Maintenance Tickets + Handover Deliverables */}
        <div className="col-lg-5">
          <div className="zippy-card bg-body p-4 mb-4">
            <h5 className="fw-bold mb-3">
              <i className="bi bi-tools text-warning me-2" />
              Maintenance &amp; Support Logs ({logs.length})
            </h5>
            <form onSubmit={handleAddTicket} className="row g-2 mb-3">
              <div className="col-6">
                <select
                  className="form-select form-select-sm"
                  value={ticketForm.ticket_type}
                  onChange={(e) => setTicketForm({ ...ticketForm, ticket_type: e.target.value })}
                >
                  {TICKET_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>
              <div className="col-6">
                <select
                  className="form-select form-select-sm"
                  value={ticketForm.priority}
                  onChange={(e) => setTicketForm({ ...ticketForm, priority: e.target.value })}
                >
                  <option value="low">Low Priority</option>
                  <option value="medium">Medium Priority</option>
                  <option value="high">High Priority</option>
                  <option value="critical">Critical</option>
                </select>
              </div>
              <div className="col-12">
                <input
                  type="text"
                  className="form-control form-control-sm"
                  placeholder="Issue / Maintenance task title *"
                  value={ticketForm.title}
                  onChange={(e) => setTicketForm({ ...ticketForm, title: e.target.value })}
                  required
                />
              </div>
              <div className="col-12">
                <textarea
                  rows="2"
                  className="form-control form-control-sm"
                  placeholder="Details of update, renewal or bug report..."
                  value={ticketForm.description}
                  onChange={(e) => setTicketForm({ ...ticketForm, description: e.target.value })}
                />
              </div>
              <div className="col-12 d-grid">
                <button type="submit" className="btn btn-sm btn-warning fw-semibold" disabled={saving}>
                  <i className="bi bi-plus-circle me-1" /> Log Maintenance Ticket
                </button>
              </div>
            </form>

            {logs.length === 0 ? (
              <div className="text-secondary small">No maintenance tickets logged yet.</div>
            ) : (
              <div className="d-flex flex-column gap-2">
                {logs.map((l) => (
                  <div key={l.id} className="p-2 border rounded small">
                    <div className="d-flex justify-content-between align-items-center mb-1">
                      <span className="fw-bold">{l.title}</span>
                      <span className={`badge ${
                        l.status === 'resolved' || l.status === 'closed'
                          ? 'bg-success-subtle text-success'
                          : l.status === 'in_progress'
                            ? 'bg-info-subtle text-info'
                            : 'bg-warning-subtle text-warning'
                      }`}>
                        {String(l.status).toUpperCase()}
                      </span>
                    </div>
                    {l.description && <div className="text-secondary mb-1">{l.description}</div>}
                    <div className="d-flex justify-content-between align-items-center text-secondary" style={{ fontSize: '.74rem' }}>
                      <span>{l.ticket_type} · {l.developer_name || 'Team'}</span>
                      <div className="d-flex gap-1">
                        {l.status !== 'in_progress' && l.status !== 'resolved' && (
                          <button
                            type="button"
                            className="btn btn-outline-info btn-sm py-0 px-2"
                            onClick={() => handleTicketStatus(l.id, 'in_progress')}
                          >
                            Start
                          </button>
                        )}
                        {l.status !== 'resolved' && l.status !== 'closed' && (
                          <button
                            type="button"
                            className="btn btn-outline-success btn-sm py-0 px-2"
                            onClick={() => handleTicketStatus(l.id, 'resolved')}
                          >
                            Resolve
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="zippy-card bg-body p-4">
            <h5 className="fw-bold mb-2">
              <i className="bi bi-cloud-check text-success me-2" />
              Handover Deliverables &amp; Progress
            </h5>
            <div className="small text-secondary mb-3">
              Completed Milestones: <strong>{doneMilestones} / {milestones.length}</strong> · Delivered:{' '}
              <strong>{formatDateShort(p.submitted_at || p.created_at)}</strong>
            </div>
            {deliverables.length === 0 ? (
              <div className="text-secondary small">Added directly as existing client (no build deliverables attached).</div>
            ) : (
              <div className="d-flex flex-column gap-2">
                {deliverables.map((d) => (
                  <div key={d.id} className="p-2 border rounded small">
                    <div className="fw-semibold">{d.title}</div>
                    {d.artifact_url && (
                      <a href={d.artifact_url} target="_blank" rel="noreferrer" className="text-primary text-decoration-none d-block text-truncate">
                        {d.artifact_url}
                      </a>
                    )}
                    {d.notes && <div className="text-secondary">{d.notes}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}
