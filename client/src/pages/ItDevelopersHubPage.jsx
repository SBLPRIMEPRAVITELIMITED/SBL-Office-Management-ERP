import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiFetch } from '../api/client.js';
import Layout from '../components/Layout.jsx';

export const TRACK_META = {
  web_developer: {
    key: 'web_developer',
    label: 'Web Developer',
    shortLabel: 'Web Dev',
    route: '/it-developers/web',
    icon: 'bi-globe2',
    color: 'primary',
    subtitle: 'Websites, SaaS Portals, Admin Dashboards & E-Commerce',
    defaultTech: 'React.js + Node.js + MySQL 8',
  },
  app_developer: {
    key: 'app_developer',
    label: 'App Developer',
    shortLabel: 'App Dev',
    route: '/it-developers/app',
    icon: 'bi-phone-fill',
    color: 'success',
    subtitle: 'Android, iOS, Flutter / React Native Mobile Apps',
    defaultTech: 'Flutter / React Native + REST API',
  },
  ai_agent_developer: {
    key: 'ai_agent_developer',
    label: 'AI Agent Automation Developer',
    shortLabel: 'AI Agent Dev',
    route: '/it-developers/ai-agent',
    icon: 'bi-robot',
    color: 'warning',
    subtitle: 'Autonomous AI Agents, WhatsApp Bots & Business Automation',
    defaultTech: 'Gemini / LLM Agents + Node.js / Python + Webhooks',
  },
};

export const DELIVERY_BADGE = {
  intake: { label: 'Requirement Intake', cls: 'bg-secondary-subtle text-secondary' },
  in_development: { label: 'In Development', cls: 'bg-primary-subtle text-primary' },
  testing_qa: { label: 'Testing & QA', cls: 'bg-info-subtle text-info' },
  client_review: { label: 'Client Review', cls: 'bg-warning-subtle text-warning' },
  submitted_delivered: { label: 'Submitted & Delivered', cls: 'bg-success-subtle text-success' },
  maintenance_active: { label: 'Active Maintenance', cls: 'bg-success text-white' },
  on_hold: { label: 'On Hold', cls: 'bg-danger-subtle text-danger' },
  completed: { label: 'Completed', cls: 'bg-dark text-white' },
};

const EMPTY_FORM = {
  service_track: 'web_developer',
  business_name: '',
  client_name: '',
  client_phone: '',
  client_email: '',
  project_title: '',
  total_requirements: '',
  tech_stack: '',
  repository_url: '',
  live_url: '',
  assigned_developer_id: '',
  delivery_status: 'intake',
  maintenance_plan: 'monthly',
  maintenance_status: 'active',
  maintenance_start_date: '',
  maintenance_renewal_date: '',
  maintenance_notes: '',
  linked_project_id: '',
};

export default function ItDevelopersHubPage({ activeTrack = 'all' }) {
  const navigate = useNavigate();
  const [data, setData] = useState({ stats: {}, projects: [], won_import_candidates: [], developers: [] });
  const [loading, setLoading] = useState(true);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [maintFilter, setMaintFilter] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const initialTrack = activeTrack !== 'all' ? activeTrack : 'web_developer';
  const [form, setForm] = useState({
    ...EMPTY_FORM,
    service_track: initialTrack,
    tech_stack: TRACK_META[initialTrack]?.defaultTech || '',
  });

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (activeTrack !== 'all') qs.set('track', activeTrack);
      if (statusFilter) qs.set('status', statusFilter);
      if (maintFilter) qs.set('maintenance_status', maintFilter);
      if (search.trim()) qs.set('search', search.trim());
      const res = await apiFetch(`/it-developers/dashboard?${qs.toString()}`);
      setData(res);
    } catch (err) {
      setFeedback({ type: 'danger', text: err.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setForm((prev) => ({
      ...prev,
      service_track: activeTrack !== 'all' ? activeTrack : prev.service_track,
      tech_stack:
        activeTrack !== 'all' && (!prev.tech_stack || Object.values(TRACK_META).some((m) => m.defaultTech === prev.tech_stack))
          ? TRACK_META[activeTrack].defaultTech
          : prev.tech_stack,
    }));
    loadDashboard();
  }, [activeTrack, statusFilter, maintFilter]);

  const handleTrackChange = (nextTrack) => {
    setForm((prev) => ({
      ...prev,
      service_track: nextTrack,
      tech_stack: TRACK_META[nextTrack]?.defaultTech || prev.tech_stack,
    }));
  };

  const handleImportWonProject = (cand) => {
    const model = (cand.model_code || '').toUpperCase();
    let inferredTrack = activeTrack !== 'all' ? activeTrack : 'web_developer';
    if (model.includes('APP')) inferredTrack = 'app_developer';
    else if (model.includes('AI')) inferredTrack = 'ai_agent_developer';
    else if (model.includes('WEB')) inferredTrack = 'web_developer';

    const reqLines = [cand.requirement_summary, cand.additional_requirements].filter(Boolean).join('\n\n');
    setForm({
      ...EMPTY_FORM,
      service_track: inferredTrack,
      business_name: cand.customer_name || '',
      client_name: cand.customer_name || '',
      client_phone: cand.phone_e164 || '',
      client_email: cand.email || '',
      project_title: cand.project_name || '',
      total_requirements: reqLines || cand.project_name || '',
      tech_stack: TRACK_META[inferredTrack]?.defaultTech || '',
      linked_project_id: String(cand.id),
    });
    setShowCreateForm(true);
    setFeedback({ type: 'info', text: `Loaded won project ${cand.project_code} into form. Review requirements and click Create Client Project.` });
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFeedback({ type: '', text: '' });
    try {
      const payload = {
        ...form,
        assigned_developer_id: form.assigned_developer_id || null,
        linked_project_id: form.linked_project_id || null,
      };
      const res = await apiFetch('/it-developers/projects', { method: 'POST', body: payload });
      setShowCreateForm(false);
      setForm({
        ...EMPTY_FORM,
        service_track: initialTrack,
        tech_stack: TRACK_META[initialTrack]?.defaultTech || '',
      });
      setFeedback({ type: 'success', text: `Created ${res.project.project_code} for ${res.project.business_name}.` });
      await loadDashboard();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const stats = data.stats || {};
  const activeMeta = activeTrack !== 'all' ? TRACK_META[activeTrack] : null;
  const pageTitle = activeMeta ? `IT Service Developers — ${activeMeta.label}` : 'IT Service Developers Hub';

  return (
    <Layout title={pageTitle}>
      <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3 mb-4">
        <div>
          <span className="badge bg-info-subtle text-info mb-1">IT SERVICE DEVELOPERS WORKSPACE</span>
          <h3 className="fw-bold mb-1">{activeMeta ? activeMeta.label : 'IT Service Developers — Project & Maintenance Hub'}</h3>
          <p className="text-secondary small mb-0">
            {activeMeta
              ? activeMeta.subtitle
              : 'Dedicated project intake, client requirements, developer delivery tracking & maintenance management across Web, App, and AI Agent teams.'}
          </p>
        </div>
        <div className="d-flex gap-2">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setShowCreateForm((v) => !v)}
          >
            <i className={`bi ${showCreateForm ? 'bi-x-lg' : 'bi-plus-circle-fill'} me-1`} />
            {showCreateForm ? 'Close Intake Form' : 'New Client Project'}
          </button>
        </div>
      </div>

      {feedback.text && (
        <div className={`alert alert-${feedback.type || 'info'} alert-dismissible`}>
          {feedback.text}
          <button type="button" className="btn-close" onClick={() => setFeedback({ type: '', text: '' })} />
        </div>
      )}

      {/* 3 Dedicated Developer Service Track Cards */}
      <div className="row g-3 mb-4">
        <div className="col-md-3">
          <button
            type="button"
            onClick={() => navigate('/it-developers')}
            className={`w-100 text-start zippy-card p-3 bg-body border ${activeTrack === 'all' ? 'border-dark border-2 shadow-sm' : ''}`}
          >
            <div className="d-flex justify-content-between align-items-center mb-1">
              <span className="fw-bold"><i className="bi bi-layers-fill me-2" />All IT Tracks</span>
              <span className="badge bg-dark">{stats.total || 0}</span>
            </div>
            <div className="text-secondary small">
              {stats.in_progress || 0} active · {stats.submitted || 0} delivered · {stats.open_tickets || 0} open tickets
            </div>
          </button>
        </div>

        {Object.values(TRACK_META).map((t) => {
          const isSelected = activeTrack === t.key;
          return (
            <div className="col-md-3" key={t.key}>
              <button
                type="button"
                onClick={() => navigate(t.route)}
                className={`w-100 text-start zippy-card p-3 bg-body border ${isSelected ? `border-${t.color} border-2 shadow-sm` : ''}`}
              >
                <div className="d-flex justify-content-between align-items-center mb-1">
                  <span className="fw-bold">
                    <i className={`bi ${t.icon} text-${t.color} me-2`} />
                    {t.label}
                  </span>
                  <span className={`badge bg-${t.color}`}>{stats[t.key] || 0}</span>
                </div>
                <div className="text-secondary small text-truncate">{t.subtitle}</div>
              </button>
            </div>
          );
        })}
      </div>

      {/* Quick KPI Strip */}
      <div className="row g-3 mb-4">
        <div className="col-6 col-lg-3">
          <div className="zippy-card bg-body p-3">
            <div className="text-secondary small">In Development / QA</div>
            <div className="fs-4 fw-bold text-primary">{stats.in_progress || 0}</div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="zippy-card bg-body p-3">
            <div className="text-secondary small">Submitted & Delivered</div>
            <div className="fs-4 fw-bold text-success">{stats.submitted || 0}</div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="zippy-card bg-body p-3">
            <div className="text-secondary small">Active Maintenance Plans</div>
            <div className="fs-4 fw-bold text-info">{stats.active_maintenance || 0}</div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="zippy-card bg-body p-3">
            <div className="text-secondary small">Open Maintenance Tickets</div>
            <div className="d-flex align-items-baseline justify-content-between">
              <div className="fs-4 fw-bold text-warning">{stats.open_tickets || 0}</div>
              {stats.upcoming_renewals > 0 && (
                <span className="badge bg-danger-subtle text-danger">{stats.upcoming_renewals} AMC Due &lt;30d</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* New Client Project Intake Form */}
      {showCreateForm && (
        <div className="zippy-card bg-body p-4 mb-4 border border-primary">
          <h5 className="fw-bold mb-3">
            <i className="bi bi-folder-plus text-primary me-2" />
            Enter New Client Project & Total Requirements
          </h5>
          <form onSubmit={handleCreateSubmit} className="row g-3">
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Developer Service Track *</label>
              <select
                className="form-select"
                value={form.service_track}
                onChange={(e) => handleTrackChange(e.target.value)}
                required
              >
                <option value="web_developer">Web Developer</option>
                <option value="app_developer">App Developer</option>
                <option value="ai_agent_developer">AI Agent Automation Developer</option>
              </select>
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Business / Company Name *</label>
              <input
                type="text"
                className="form-control"
                placeholder="e.g., Sri Lakshmi Traders Pvt Ltd"
                value={form.business_name}
                onChange={(e) => setForm({ ...form, business_name: e.target.value })}
                required
              />
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Project Title *</label>
              <input
                type="text"
                className="form-control"
                placeholder="e.g., E-Commerce Store & Admin Panel"
                value={form.project_title}
                onChange={(e) => setForm({ ...form, project_title: e.target.value })}
                required
              />
            </div>

            <div className="col-md-4">
              <label className="form-label small fw-semibold">Client Contact Name *</label>
              <input
                type="text"
                className="form-control"
                placeholder="Client point of contact"
                value={form.client_name}
                onChange={(e) => setForm({ ...form, client_name: e.target.value })}
                required
              />
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Client Phone</label>
              <input
                type="text"
                className="form-control"
                placeholder="+91..."
                value={form.client_phone}
                onChange={(e) => setForm({ ...form, client_phone: e.target.value })}
              />
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Client Email</label>
              <input
                type="email"
                className="form-control"
                placeholder="client@business.com"
                value={form.client_email}
                onChange={(e) => setForm({ ...form, client_email: e.target.value })}
              />
            </div>

            <div className="col-12">
              <label className="form-label small fw-semibold">Total Requirements & Scope *</label>
              <textarea
                className="form-control"
                rows={4}
                placeholder="Enter complete client requirements, features, integrations, credentials, hosting/store needs, and milestones..."
                value={form.total_requirements}
                onChange={(e) => setForm({ ...form, total_requirements: e.target.value })}
                required
              />
            </div>

            <div className="col-md-4">
              <label className="form-label small fw-semibold">Assign Developer</label>
              <select
                className="form-select"
                value={form.assigned_developer_id}
                onChange={(e) => setForm({ ...form, assigned_developer_id: e.target.value })}
              >
                <option value="">Assign to Me (Current User)</option>
                {(data.developers || []).map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.role_name})
                  </option>
                ))}
              </select>
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Tech Stack</label>
              <input
                type="text"
                className="form-control"
                value={form.tech_stack}
                onChange={(e) => setForm({ ...form, tech_stack: e.target.value })}
              />
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Initial Delivery Stage</label>
              <select
                className="form-select"
                value={form.delivery_status}
                onChange={(e) => setForm({ ...form, delivery_status: e.target.value })}
              >
                <option value="intake">Requirement Intake</option>
                <option value="in_development">In Development</option>
                <option value="testing_qa">Testing & QA</option>
                <option value="client_review">Client Review</option>
                <option value="submitted_delivered">Submitted & Delivered</option>
                <option value="maintenance_active">Active Maintenance</option>
              </select>
            </div>

            <div className="col-md-3">
              <label className="form-label small fw-semibold">Maintenance Service Plan</label>
              <select
                className="form-select"
                value={form.maintenance_plan}
                onChange={(e) =>
                  setForm({
                    ...form,
                    maintenance_plan: e.target.value,
                    maintenance_status: e.target.value === 'none' ? 'inactive' : 'active',
                  })
                }
              >
                <option value="none">No Maintenance Plan</option>
                <option value="monthly">Monthly AMC</option>
                <option value="quarterly">Quarterly AMC</option>
                <option value="annual">Annual AMC</option>
                <option value="on_demand">On-Demand Support</option>
              </select>
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Maintenance Status</label>
              <select
                className="form-select"
                value={form.maintenance_status}
                onChange={(e) => setForm({ ...form, maintenance_status: e.target.value })}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="paused">Paused</option>
                <option value="expired">Expired</option>
              </select>
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Repository URL</label>
              <input
                type="text"
                className="form-control"
                placeholder="https://github.com/..."
                value={form.repository_url}
                onChange={(e) => setForm({ ...form, repository_url: e.target.value })}
              />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Live / Demo URL</label>
              <input
                type="text"
                className="form-control"
                placeholder="https://..."
                value={form.live_url}
                onChange={(e) => setForm({ ...form, live_url: e.target.value })}
              />
            </div>

            <div className="col-12 d-flex justify-content-end gap-2 pt-2">
              <button type="button" className="btn btn-outline-secondary" onClick={() => setShowCreateForm(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving...' : 'Create Client Project'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Importable Won IT Projects from Leads & Sales */}
      {(data.won_import_candidates || []).length > 0 && (
        <div className="zippy-card bg-body p-3 mb-4 border border-success-subtle">
          <div className="d-flex justify-content-between align-items-center mb-2">
            <span className="fw-semibold small text-success">
              <i className="bi bi-arrow-down-circle-fill me-1" />
              Confirmed IT Sales Projects Ready for Developer Onboarding ({data.won_import_candidates.length})
            </span>
          </div>
          <div className="d-flex flex-wrap gap-2">
            {data.won_import_candidates.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => handleImportWonProject(c)}
                className="btn btn-sm btn-outline-success"
              >
                + Import {c.project_code}: {c.project_name} ({c.customer_name})
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Filters + Projects Table */}
      <div className="zippy-card bg-body p-4">
        <div className="row g-2 mb-3 align-items-center">
          <div className="col-md-5">
            <div className="input-group input-group-sm">
              <input
                type="text"
                className="form-control"
                placeholder="Search business name, client, project code..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && loadDashboard()}
              />
              <button type="button" className="btn btn-outline-primary" onClick={loadDashboard}>
                Search
              </button>
            </div>
          </div>
          <div className="col-md-3">
            <select className="form-select form-select-sm" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All Delivery Stages</option>
              {Object.entries(DELIVERY_BADGE).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </select>
          </div>
          <div className="col-md-3">
            <select className="form-select form-select-sm" value={maintFilter} onChange={(e) => setMaintFilter(e.target.value)}>
              <option value="">All Maintenance Status</option>
              <option value="active">Maintenance Active</option>
              <option value="inactive">Maintenance Inactive</option>
              <option value="paused">Paused</option>
              <option value="expired">Expired</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="text-center text-secondary py-5">Loading IT Service projects...</div>
        ) : (data.projects || []).length === 0 ? (
          <div className="text-center text-secondary py-5">
            <i className="bi bi-code-square fs-1 d-block mb-2" />
            <div className="fw-semibold mb-1">No projects in this developer workspace yet</div>
            <div className="small mb-3">Click &ldquo;New Client Project&rdquo; above to enter Business Name, Total Requirements, and Maintenance plan.</div>
            <button type="button" className="btn btn-sm btn-primary" onClick={() => setShowCreateForm(true)}>
              + Add First Project
            </button>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Project</th>
                  <th>Track</th>
                  <th>Business & Client</th>
                  <th>Assigned Dev</th>
                  <th>Delivery Stage</th>
                  <th>Maintenance & Tickets</th>
                  <th className="text-end">Action</th>
                </tr>
              </thead>
              <tbody>
                {data.projects.map((p) => {
                  const tm = TRACK_META[p.service_track] || TRACK_META.web_developer;
                  const dbadge = DELIVERY_BADGE[p.delivery_status] || DELIVERY_BADGE.intake;
                  return (
                    <tr key={p.id}>
                      <td>
                        <div className="fw-semibold">{p.project_title}</div>
                        <div className="text-secondary small">{p.project_code}</div>
                        {p.milestones_total > 0 && (
                          <div className="mt-1" style={{ maxWidth: '150px' }}>
                            <div className="progress" style={{ height: '5px' }}>
                              <div
                                className="progress-bar bg-success"
                                style={{ width: `${Math.round((p.milestones_done / p.milestones_total) * 100)}%` }}
                              />
                            </div>
                            <div className="text-secondary" style={{ fontSize: '.7rem' }}>
                              {p.milestones_done}/{p.milestones_total} milestones
                            </div>
                          </div>
                        )}
                      </td>
                      <td>
                        <span className={`badge bg-${tm.color}-subtle text-${tm.color}`}>
                          <i className={`bi ${tm.icon} me-1`} />
                          {tm.shortLabel}
                        </span>
                      </td>
                      <td>
                        <div className="fw-semibold">{p.business_name}</div>
                        <div className="text-secondary small">
                          {p.client_name}{p.client_phone ? ` · ${p.client_phone}` : ''}
                        </div>
                      </td>
                      <td className="small">{p.developer_name || 'Unassigned'}</td>
                      <td>
                        <span className={`badge ${dbadge.cls}`}>{dbadge.label}</span>
                        {p.deliverables_count > 0 && (
                          <div className="text-secondary" style={{ fontSize: '.75rem' }}>
                            {p.deliverables_count} deliverable(s)
                          </div>
                        )}
                      </td>
                      <td>
                        <span className={`badge ${p.maintenance_status === 'active' ? 'bg-success-subtle text-success' : 'bg-secondary-subtle text-secondary'} me-1`}>
                          {p.maintenance_plan === 'none' ? 'No AMC' : `${p.maintenance_plan.toUpperCase()} (${p.maintenance_status})`}
                        </span>
                        {p.open_tickets_count > 0 && (
                          <span className="badge bg-warning text-dark">{p.open_tickets_count} Open</span>
                        )}
                      </td>
                      <td className="text-end">
                        <Link to={`/it-developers/projects/${p.id}`} className="btn btn-sm btn-outline-primary">
                          Manage <i className="bi bi-arrow-right" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Layout>
  );
}
