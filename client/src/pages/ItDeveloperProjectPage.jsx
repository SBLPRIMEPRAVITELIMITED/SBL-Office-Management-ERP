import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiFetch } from '../api/client.js';
import Layout from '../components/Layout.jsx';
import { ALL_TRACK_META, DELIVERY_BADGE, SERVICE_TRACK_LIST, TRACK_META } from '../config/developerTracks.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function ItDeveloperProjectPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const canSeeAllTracks = Boolean(user?.isCeo || (user?.roles || []).some((r) => r.slug === 'developer'));
  const [project, setProject] = useState(null);
  const [deliverables, setDeliverables] = useState([]);
  const [maintenanceLogs, setMaintenanceLogs] = useState([]);
  const [milestones, setMilestones] = useState([]);
  const [environments, setEnvironments] = useState([]);
  const [developers, setDevelopers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const [form, setForm] = useState({});
  const [milestoneForm, setMilestoneForm] = useState({ title: '', phase: 'development', due_date: '' });
  const [envForm, setEnvForm] = useState({
    env_type: 'hosting_server',
    label: '',
    provider_name: '',
    endpoint_url: '',
    access_identifier: '',
    renewal_date: '',
    notes: '',
  });
  const [delivForm, setDelivForm] = useState({
    title: '',
    deliverable_type: 'deployment',
    artifact_url: '',
    notes: '',
    mark_submitted: true,
  });
  const [maintForm, setMaintForm] = useState({
    ticket_type: 'general_maintenance',
    priority: 'medium',
    title: '',
    description: '',
    developer_id: '',
    status: 'open',
  });
  const [resolutionEdits, setResolutionEdits] = useState({});

  const loadProject = async () => {
    setLoading(true);
    try {
      const res = await apiFetch(`/it-developers/projects/${id}`);
      setProject(res.project);
      setForm({
        ...res.project,
        assigned_developer_id: res.project.assigned_developer_id || '',
        maintenance_start_date: res.project.maintenance_start_date ? String(res.project.maintenance_start_date).slice(0, 10) : '',
        maintenance_renewal_date: res.project.maintenance_renewal_date ? String(res.project.maintenance_renewal_date).slice(0, 10) : '',
      });
      setDeliverables(res.deliverables || []);
      setMaintenanceLogs(res.maintenance_logs || []);
      setMilestones(res.milestones || []);
      setEnvironments(res.environments || []);
      setDevelopers(res.developers || []);
    } catch (err) {
      setFeedback({ type: 'danger', text: err.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProject();
  }, [id]);

  const handleStartProject = async () => {
    setSaving(true);
    setFeedback({ type: '', text: '' });
    try {
      await apiFetch(`/it-developers/projects/${id}/start`, { method: 'POST' });
      setFeedback({ type: 'success', text: 'Project started! Delivery stage updated to In Development.' });
      await loadProject();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProject = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFeedback({ type: '', text: '' });
    try {
      await apiFetch(`/it-developers/projects/${id}`, {
        method: 'PUT',
        body: {
          ...form,
          assigned_developer_id: form.assigned_developer_id || null,
        },
      });
      setFeedback({ type: 'success', text: 'Client project requirements, delivery status & maintenance contract updated.' });
      await loadProject();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitDeliverable = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFeedback({ type: '', text: '' });
    try {
      await apiFetch(`/it-developers/projects/${id}/deliverables`, {
        method: 'POST',
        body: delivForm,
      });
      setDelivForm({ title: '', deliverable_type: 'deployment', artifact_url: '', notes: '', mark_submitted: true });
      setFeedback({ type: 'success', text: 'Deliverable submitted & project handover log updated.' });
      await loadProject();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleCreateMaintenance = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFeedback({ type: '', text: '' });
    try {
      await apiFetch(`/it-developers/projects/${id}/maintenance`, {
        method: 'POST',
        body: {
          ...maintForm,
          developer_id: maintForm.developer_id || null,
        },
      });
      setMaintForm({ ticket_type: 'general_maintenance', priority: 'medium', title: '', description: '', developer_id: '', status: 'open' });
      setFeedback({ type: 'success', text: 'Maintenance service ticket logged.' });
      await loadProject();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateTicket = async (log, nextStatus) => {
    try {
      const notes = resolutionEdits[log.id] !== undefined ? resolutionEdits[log.id] : log.resolution_notes;
      await apiFetch(`/it-developers/maintenance/${log.id}`, {
        method: 'PUT',
        body: {
          status: nextStatus || log.status,
          resolution_notes: notes,
        },
      });
      setFeedback({ type: 'success', text: `Maintenance ticket #${log.id} updated.` });
      await loadProject();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.message });
    }
  };

  const handleAddMilestone = async (e) => {
    e.preventDefault();
    if (!milestoneForm.title.trim()) return;
    setSaving(true);
    try {
      await apiFetch(`/it-developers/projects/${id}/milestones`, {
        method: 'POST',
        body: milestoneForm,
      });
      setMilestoneForm({ title: '', phase: 'development', due_date: '' });
      await loadProject();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleAutoSplitRequirements = async () => {
    setSaving(true);
    try {
      const res = await apiFetch(`/it-developers/projects/${id}/milestones`, {
        method: 'POST',
        body: { split_from_requirements: true },
      });
      setFeedback({ type: 'success', text: `Generated ${(res.milestones || []).length} requirement checklist items.` });
      await loadProject();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleMilestoneStatus = async (ms, nextStatus) => {
    try {
      await apiFetch(`/it-developers/milestones/${ms.id}`, {
        method: 'PUT',
        body: { status: nextStatus },
      });
      await loadProject();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.message });
    }
  };

  const handleDeleteMilestone = async (msId) => {
    try {
      await apiFetch(`/it-developers/milestones/${msId}`, { method: 'DELETE' });
      await loadProject();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.message });
    }
  };

  const handleAddEnvironment = async (e) => {
    e.preventDefault();
    if (!envForm.label.trim()) return;
    setSaving(true);
    try {
      await apiFetch(`/it-developers/projects/${id}/environments`, {
        method: 'POST',
        body: envForm,
      });
      setEnvForm({
        env_type: 'hosting_server',
        label: '',
        provider_name: '',
        endpoint_url: '',
        access_identifier: '',
        renewal_date: '',
        notes: '',
      });
      setFeedback({ type: 'success', text: 'Technical asset / environment record added.' });
      await loadProject();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEnvironment = async (envId) => {
    try {
      await apiFetch(`/it-developers/environments/${envId}`, { method: 'DELETE' });
      await loadProject();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.message });
    }
  };

  if (loading) {
    return (
      <Layout title="Loading IT Project...">
        <div className="p-5 text-center text-secondary">Loading project workspace...</div>
      </Layout>
    );
  }

  if (!project) {
    return (
      <Layout title="IT Project Not Found">
        <div className="alert alert-danger">Project not found.</div>
        <Link to="/it-developers" className="btn btn-outline-primary">Back to IT Developers Hub</Link>
      </Layout>
    );
  }

  const tm = ALL_TRACK_META[project.service_track] || TRACK_META.web_developer;
  const dbadge = DELIVERY_BADGE[project.delivery_status] || DELIVERY_BADGE.confirmed_pending_start;
  const isReadyToStart = ['confirmed_pending_start', 'intake'].includes(project.delivery_status);
  const doneCount = milestones.filter((m) => m.status === 'done').length;
  const progressPct = milestones.length > 0 ? Math.round((doneCount / milestones.length) * 100) : 0;

  return (
    <Layout title={`${project.project_code} — ${project.business_name}`}>
      <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3 mb-4">
        <div>
          <div className="d-flex align-items-center gap-2 mb-1">
            <Link
              to={project.project_scope === 'zippy_internal' ? '/it-developers/zippy-projects' : (tm.devRoute || tm.route)}
              className="btn btn-sm btn-outline-secondary"
            >
              <i className="bi bi-arrow-left" />{' '}
              {project.project_scope === 'zippy_internal' ? 'Zippy Enterprises Pvt Ltd Projects' : tm.label}
            </Link>
            <span className={`badge bg-${tm.color}-subtle text-${tm.color}`}>
              <i className={`bi ${tm.icon} me-1`} />
              {tm.label}
            </span>
            <span className={`badge ${dbadge.cls}`}>{dbadge.label}</span>
          </div>
          <h3 className="fw-bold mb-0">{project.project_title}</h3>
          <div className="text-secondary small">
            {project.project_code} · Business: <strong>{project.business_name}</strong> · Client: {project.client_name}
            {project.sales_project_code ? ` · Confirmed Sales Project: ${project.sales_project_code}` : ''}
            {project.confirmed_by_name ? ` · Confirmed by: ${project.confirmed_by_name}` : ''}
          </div>
        </div>
        <div className="d-flex gap-2">
          {isReadyToStart && (
            <button type="button" onClick={handleStartProject} disabled={saving} className="btn btn-sm btn-success fw-semibold">
              <i className="bi bi-play-fill me-1" /> Start Project Now
            </button>
          )}
          <button type="button" onClick={() => window.print()} className="btn btn-sm btn-outline-dark">
            <i className="bi bi-printer me-1" /> Print Handover & AMC Sheet
          </button>
        </div>
      </div>

      {isReadyToStart && (
        <div className="alert alert-info d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
          <div>
            <strong>Confirmed Client Ready to Start!</strong> Review the client requirements below and click{' '}
            <strong>Start Project Now</strong> to move this project into active development.
          </div>
          <button type="button" onClick={handleStartProject} disabled={saving} className="btn btn-sm btn-success fw-semibold">
            <i className="bi bi-play-fill me-1" /> Start Project
          </button>
        </div>
      )}

      {feedback.text && (
        <div className={`alert alert-${feedback.type || 'info'} alert-dismissible`}>
          {feedback.text}
          <button type="button" className="btn-close" onClick={() => setFeedback({ type: '', text: '' })} />
        </div>
      )}

      <div className="row g-4">
        {/* Column 1: Total Requirements, Client Details & Delivery / Maintenance Contract */}
        <div className="col-lg-7">
          <div className="zippy-card bg-body p-4">
            <h5 className="fw-bold mb-3">
              <i className="bi bi-file-earmark-code text-primary me-2" />
              Project Scope, Requirements & Maintenance Contract
            </h5>
            <form onSubmit={handleSaveProject} className="row g-3">
              <div className="col-md-6">
                <label className="form-label small fw-semibold">Service Track</label>
                <select
                  className="form-select"
                  value={form.service_track || 'web_developer'}
                  onChange={(e) => setForm({ ...form, service_track: e.target.value })}
                  disabled={!canSeeAllTracks}
                >
                  {SERVICE_TRACK_LIST.map((t) => (
                    <option key={t.key} value={t.key}>{t.label}</option>
                  ))}
                </select>
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-semibold">Delivery Stage</label>
                <select
                  className="form-select"
                  value={form.delivery_status || 'confirmed_pending_start'}
                  onChange={(e) => setForm({ ...form, delivery_status: e.target.value })}
                >
                  {Object.entries(DELIVERY_BADGE).map(([k, v]) => (
                    <option key={k} value={k}>{v.label}</option>
                  ))}
                </select>
              </div>

              <div className="col-md-6">
                <label className="form-label small fw-semibold">Business Name</label>
                <input
                  type="text"
                  className="form-control"
                  value={form.business_name || ''}
                  onChange={(e) => setForm({ ...form, business_name: e.target.value })}
                  required
                />
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-semibold">Project Title</label>
                <input
                  type="text"
                  className="form-control"
                  value={form.project_title || ''}
                  onChange={(e) => setForm({ ...form, project_title: e.target.value })}
                  required
                />
              </div>

              <div className="col-md-4">
                <label className="form-label small fw-semibold">Client Name</label>
                <input
                  type="text"
                  className="form-control"
                  value={form.client_name || ''}
                  onChange={(e) => setForm({ ...form, client_name: e.target.value })}
                  required
                />
              </div>
              <div className="col-md-4">
                <label className="form-label small fw-semibold">Client Phone</label>
                <input
                  type="text"
                  className="form-control"
                  value={form.client_phone || ''}
                  onChange={(e) => setForm({ ...form, client_phone: e.target.value })}
                />
              </div>
              <div className="col-md-4">
                <label className="form-label small fw-semibold">Client Email</label>
                <input
                  type="email"
                  className="form-control"
                  value={form.client_email || ''}
                  onChange={(e) => setForm({ ...form, client_email: e.target.value })}
                />
              </div>

              <div className="col-12">
                <label className="form-label small fw-semibold">Total Requirements</label>
                <textarea
                  className="form-control"
                  rows={5}
                  value={form.total_requirements || ''}
                  onChange={(e) => setForm({ ...form, total_requirements: e.target.value })}
                  required
                />
              </div>

              <div className="col-md-6">
                <label className="form-label small fw-semibold">Assigned Developer</label>
                <select
                  className="form-select"
                  value={form.assigned_developer_id || ''}
                  onChange={(e) => setForm({ ...form, assigned_developer_id: e.target.value })}
                >
                  <option value="">Unassigned</option>
                  {developers.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.role_name})
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-semibold">Tech Stack</label>
                <input
                  type="text"
                  className="form-control"
                  value={form.tech_stack || ''}
                  onChange={(e) => setForm({ ...form, tech_stack: e.target.value })}
                />
              </div>

              <div className="col-md-6">
                <label className="form-label small fw-semibold">Repository URL</label>
                <input
                  type="text"
                  className="form-control"
                  value={form.repository_url || ''}
                  onChange={(e) => setForm({ ...form, repository_url: e.target.value })}
                />
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-semibold">Live / Production URL</label>
                <input
                  type="text"
                  className="form-control"
                  value={form.live_url || ''}
                  onChange={(e) => setForm({ ...form, live_url: e.target.value })}
                />
              </div>

              <div className="col-12 border-top pt-3 mt-2">
                <h6 className="fw-bold mb-2">Maintenance & Support Plan</h6>
              </div>
              <div className="col-md-3">
                <label className="form-label small fw-semibold">AMC Plan</label>
                <select
                  className="form-select"
                  value={form.maintenance_plan || 'none'}
                  onChange={(e) => setForm({ ...form, maintenance_plan: e.target.value })}
                >
                  <option value="none">None</option>
                  <option value="monthly">Monthly</option>
                  <option value="quarterly">Quarterly</option>
                  <option value="annual">Annual</option>
                  <option value="on_demand">On-Demand</option>
                </select>
              </div>
              <div className="col-md-3">
                <label className="form-label small fw-semibold">AMC Status</label>
                <select
                  className="form-select"
                  value={form.maintenance_status || 'inactive'}
                  onChange={(e) => setForm({ ...form, maintenance_status: e.target.value })}
                >
                  <option value="inactive">Inactive</option>
                  <option value="active">Active</option>
                  <option value="paused">Paused</option>
                  <option value="expired">Expired</option>
                </select>
              </div>
              <div className="col-md-3">
                <label className="form-label small fw-semibold">Start Date</label>
                <input
                  type="date"
                  className="form-control"
                  value={form.maintenance_start_date || ''}
                  onChange={(e) => setForm({ ...form, maintenance_start_date: e.target.value })}
                />
              </div>
              <div className="col-md-3">
                <label className="form-label small fw-semibold">Renewal Date</label>
                <input
                  type="date"
                  className="form-control"
                  value={form.maintenance_renewal_date || ''}
                  onChange={(e) => setForm({ ...form, maintenance_renewal_date: e.target.value })}
                />
              </div>
              <div className="col-12">
                <label className="form-label small fw-semibold">Maintenance Scope / SLA Notes</label>
                <textarea
                  className="form-control"
                  rows={2}
                  value={form.maintenance_notes || ''}
                  onChange={(e) => setForm({ ...form, maintenance_notes: e.target.value })}
                  placeholder="Server hosting, backup schedule, WhatsApp bot token renewal, app store updates..."
                />
              </div>

              <div className="col-12 d-flex justify-content-end">
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : 'Save Project & Maintenance Settings'}
                </button>
              </div>
            </form>
          </div>

          {/* Requirement Milestones & Delivery Progress */}
          <div className="zippy-card bg-body p-4 mt-4">
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
              <div>
                <h5 className="fw-bold mb-0">
                  <i className="bi bi-list-check text-primary me-2" />
                  Requirement Checklist & Milestones
                </h5>
                <div className="text-secondary small">
                  {doneCount} of {milestones.length} completed ({progressPct}%)
                </div>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-outline-primary"
                onClick={handleAutoSplitRequirements}
                disabled={saving}
                title="Splits lines from Total Requirements above into trackable tasks"
              >
                <i className="bi bi-magic me-1" /> Auto-Split Requirements
              </button>
            </div>

            {milestones.length > 0 && (
              <div className="progress mb-3" style={{ height: '8px' }}>
                <div
                  className="progress-bar bg-success"
                  role="progressbar"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            )}

            <form onSubmit={handleAddMilestone} className="row g-2 mb-3">
              <div className="col-md-6">
                <input
                  type="text"
                  className="form-control form-control-sm"
                  placeholder="Add requirement / sprint milestone *"
                  value={milestoneForm.title}
                  onChange={(e) => setMilestoneForm({ ...milestoneForm, title: e.target.value })}
                  required
                />
              </div>
              <div className="col-md-3">
                <select
                  className="form-select form-select-sm"
                  value={milestoneForm.phase}
                  onChange={(e) => setMilestoneForm({ ...milestoneForm, phase: e.target.value })}
                >
                  <option value="planning">Planning</option>
                  <option value="design">UI / Design</option>
                  <option value="development">Development</option>
                  <option value="testing">Testing / QA</option>
                  <option value="deployment">Deployment</option>
                  <option value="handover">Handover</option>
                </select>
              </div>
              <div className="col-md-3 d-grid">
                <button type="submit" className="btn btn-sm btn-primary" disabled={saving}>
                  + Add Task
                </button>
              </div>
            </form>

            {milestones.length === 0 ? (
              <div className="text-secondary small text-center py-2">
                No milestones yet. Add tasks manually or click &ldquo;Auto-Split Requirements&rdquo;.
              </div>
            ) : (
              <div className="d-flex flex-column gap-2">
                {milestones.map((ms) => (
                  <div
                    key={ms.id}
                    className="d-flex justify-content-between align-items-center p-2 rounded-3 border bg-body-tertiary small gap-2"
                  >
                    <div className="d-flex align-items-center gap-2 min-w-0">
                      <span className={`badge ${ms.status === 'done' ? 'bg-success' : ms.status === 'in_progress' ? 'bg-primary' : 'bg-secondary'}`}>
                        {ms.phase}
                      </span>
                      <span className={ms.status === 'done' ? 'text-decoration-line-through text-secondary' : 'fw-semibold'}>
                        {ms.title}
                      </span>
                    </div>
                    <div className="d-flex align-items-center gap-1 flex-shrink-0">
                      <select
                        className="form-select form-select-sm py-0"
                        style={{ width: '122px', fontSize: '.78rem' }}
                        value={ms.status}
                        onChange={(e) => handleMilestoneStatus(ms, e.target.value)}
                      >
                        <option value="pending">Pending</option>
                        <option value="in_progress">In Progress</option>
                        <option value="done">Done</option>
                      </select>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-danger py-0 px-2"
                        onClick={() => handleDeleteMilestone(ms.id)}
                        title="Remove milestone"
                      >
                        <i className="bi bi-trash" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Column 2: Environments, Deliverables Submission & Maintenance Service Tickets */}
        <div className="col-lg-5 d-flex flex-column gap-4">
          {/* Client Technical Environments & Renewal Tracker */}
          <div className="zippy-card bg-body p-4">
            <h5 className="fw-bold mb-3">
              <i className="bi bi-hdd-network-fill text-info me-2" />
              Technical Environments & Renewal Assets
            </h5>
            <form onSubmit={handleAddEnvironment} className="row g-2 mb-3">
              <div className="col-md-5">
                <select
                  className="form-select form-select-sm"
                  value={envForm.env_type}
                  onChange={(e) => setEnvForm({ ...envForm, env_type: e.target.value })}
                >
                  <option value="domain_dns">Domain / DNS</option>
                  <option value="hosting_server">Hosting / Cloud Server</option>
                  <option value="database">Database</option>
                  <option value="play_store">Google Play Store</option>
                  <option value="app_store">Apple App Store</option>
                  <option value="whatsapp_waba">WhatsApp Cloud / WABA</option>
                  <option value="llm_webhook">AI Model / Webhook API</option>
                  <option value="admin_panel">Admin Portal</option>
                  <option value="other">Other Asset</option>
                </select>
              </div>
              <div className="col-md-7">
                <input
                  type="text"
                  className="form-control form-control-sm"
                  placeholder="Asset label (e.g., Production VPS / Play Console) *"
                  value={envForm.label}
                  onChange={(e) => setEnvForm({ ...envForm, label: e.target.value })}
                  required
                />
              </div>
              <div className="col-md-6">
                <input
                  type="text"
                  className="form-control form-control-sm"
                  placeholder="Provider (Hostinger, AWS, Meta...)"
                  value={envForm.provider_name}
                  onChange={(e) => setEnvForm({ ...envForm, provider_name: e.target.value })}
                />
              </div>
              <div className="col-md-6">
                <input
                  type="date"
                  className="form-control form-control-sm"
                  title="Renewal / Expiry Date"
                  value={envForm.renewal_date}
                  onChange={(e) => setEnvForm({ ...envForm, renewal_date: e.target.value })}
                />
              </div>
              <div className="col-md-6">
                <input
                  type="text"
                  className="form-control form-control-sm"
                  placeholder="Endpoint URL / Package ID"
                  value={envForm.endpoint_url}
                  onChange={(e) => setEnvForm({ ...envForm, endpoint_url: e.target.value })}
                />
              </div>
              <div className="col-md-6">
                <input
                  type="text"
                  className="form-control form-control-sm"
                  placeholder="Account / Vault Reference ID"
                  value={envForm.access_identifier}
                  onChange={(e) => setEnvForm({ ...envForm, access_identifier: e.target.value })}
                />
              </div>
              <div className="col-12 d-flex justify-content-end">
                <button type="submit" className="btn btn-sm btn-outline-info fw-semibold" disabled={saving}>
                  + Save Environment Asset
                </button>
              </div>
            </form>

            {environments.length === 0 ? (
              <div className="text-secondary small text-center py-2">
                No hosting, domain, app store, or AI endpoint assets recorded yet.
              </div>
            ) : (
              <div className="d-flex flex-column gap-2">
                {environments.map((env) => (
                  <div key={env.id} className="p-2 rounded-3 border bg-body-tertiary small d-flex justify-content-between align-items-start gap-2">
                    <div className="min-w-0">
                      <div className="fw-semibold">
                        <span className="badge bg-info-subtle text-info me-1">{env.env_type}</span>
                        {env.label}
                      </div>
                      <div className="text-secondary text-truncate">
                        {[env.provider_name, env.access_identifier, env.endpoint_url].filter(Boolean).join(' · ')}
                      </div>
                      {env.renewal_date && (
                        <div className="text-warning-emphasis" style={{ fontSize: '.75rem' }}>
                          Renewal: {String(env.renewal_date).slice(0, 10)}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-danger py-0 px-2"
                      onClick={() => handleDeleteEnvironment(env.id)}
                    >
                      <i className="bi bi-x-lg" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          {/* Submit Project Deliverable */}
          <div className="zippy-card bg-body p-4">
            <h5 className="fw-bold mb-3">
              <i className="bi bi-cloud-check-fill text-success me-2" />
              Project Submission & Deliverables
            </h5>
            <form onSubmit={handleSubmitDeliverable} className="row g-2 mb-3">
              <div className="col-md-7">
                <input
                  type="text"
                  className="form-control form-control-sm"
                  placeholder="Deliverable title (e.g., Production Build v1.0)"
                  value={delivForm.title}
                  onChange={(e) => setDelivForm({ ...delivForm, title: e.target.value })}
                  required
                />
              </div>
              <div className="col-md-5">
                <select
                  className="form-select form-select-sm"
                  value={delivForm.deliverable_type}
                  onChange={(e) => setDelivForm({ ...delivForm, deliverable_type: e.target.value })}
                >
                  <option value="deployment">Live Deployment</option>
                  <option value="code">Source Code / Repo</option>
                  <option value="documentation">Docs / API Guide</option>
                  <option value="credentials">Credentials Handover</option>
                  <option value="handover">Client Sign-Off</option>
                </select>
              </div>
              <div className="col-12">
                <input
                  type="text"
                  className="form-control form-control-sm"
                  placeholder="URL / Build Link / APK / Workflow Link"
                  value={delivForm.artifact_url}
                  onChange={(e) => setDelivForm({ ...delivForm, artifact_url: e.target.value })}
                />
              </div>
              <div className="col-12">
                <textarea
                  className="form-control form-control-sm"
                  rows={2}
                  placeholder="Submission & handover notes..."
                  value={delivForm.notes}
                  onChange={(e) => setDelivForm({ ...delivForm, notes: e.target.value })}
                />
              </div>
              <div className="col-12 d-flex justify-content-between align-items-center mt-1">
                <label className="form-check-label small">
                  <input
                    type="checkbox"
                    className="form-check-input me-1"
                    checked={delivForm.mark_submitted}
                    onChange={(e) => setDelivForm({ ...delivForm, mark_submitted: e.target.checked })}
                  />
                  Mark Project Submitted & Delivered
                </label>
                <button type="submit" className="btn btn-sm btn-success" disabled={saving}>
                  Submit Deliverable
                </button>
              </div>
            </form>

            {deliverables.length === 0 ? (
              <div className="text-secondary small text-center py-2">No deliverables submitted yet.</div>
            ) : (
              <div className="d-flex flex-column gap-2">
                {deliverables.map((d) => (
                  <div key={d.id} className="p-2 rounded-3 border bg-body-tertiary small">
                    <div className="d-flex justify-content-between">
                      <strong>{d.title}</strong>
                      <span className="badge bg-success-subtle text-success">{d.deliverable_type}</span>
                    </div>
                    {d.artifact_url && (
                      <div className="text-truncate">
                        <a href={d.artifact_url} target="_blank" rel="noreferrer">{d.artifact_url}</a>
                      </div>
                    )}
                    {d.notes && <div className="text-secondary">{d.notes}</div>}
                    <div className="text-secondary mt-1" style={{ fontSize: '.72rem' }}>
                      By {d.submitted_by_name || 'Developer'} · {String(d.submitted_at).slice(0, 16)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Maintenance Service & Support Tickets */}
          <div className="zippy-card bg-body p-4">
            <h5 className="fw-bold mb-3">
              <i className="bi bi-tools text-warning me-2" />
              Maintenance Services & Support Tickets
            </h5>
            <form onSubmit={handleCreateMaintenance} className="row g-2 mb-3">
              <div className="col-12">
                <input
                  type="text"
                  className="form-control form-control-sm"
                  placeholder="Maintenance task / bug / update title *"
                  value={maintForm.title}
                  onChange={(e) => setMaintForm({ ...maintForm, title: e.target.value })}
                  required
                />
              </div>
              <div className="col-md-6">
                <select
                  className="form-select form-select-sm"
                  value={maintForm.ticket_type}
                  onChange={(e) => setMaintForm({ ...maintForm, ticket_type: e.target.value })}
                >
                  <option value="general_maintenance">General Maintenance</option>
                  <option value="bug_fix">Bug Fix</option>
                  <option value="feature_update">Feature Update / Enhancement</option>
                  <option value="server_uptime">Server / Hosting / SSL</option>
                  <option value="backup_security">Backup & Security Patch</option>
                  <option value="ai_prompt_tuning">AI Agent Prompt / Flow Tuning</option>
                </select>
              </div>
              <div className="col-md-6">
                <select
                  className="form-select form-select-sm"
                  value={maintForm.priority}
                  onChange={(e) => setMaintForm({ ...maintForm, priority: e.target.value })}
                >
                  <option value="low">Low Priority</option>
                  <option value="medium">Medium Priority</option>
                  <option value="high">High Priority</option>
                  <option value="urgent">Urgent SLA</option>
                </select>
              </div>
              <div className="col-12">
                <textarea
                  className="form-control form-control-sm"
                  rows={2}
                  placeholder="Describe client request or maintenance checklist..."
                  value={maintForm.description}
                  onChange={(e) => setMaintForm({ ...maintForm, description: e.target.value })}
                />
              </div>
              <div className="col-12 d-flex justify-content-end">
                <button type="submit" className="btn btn-sm btn-warning fw-semibold" disabled={saving}>
                  + Log Maintenance Task
                </button>
              </div>
            </form>

            {maintenanceLogs.length === 0 ? (
              <div className="text-secondary small text-center py-2">No maintenance tickets logged yet.</div>
            ) : (
              <div className="d-flex flex-column gap-2">
                {maintenanceLogs.map((m) => (
                  <div key={m.id} className="p-3 rounded-3 border bg-body-tertiary small">
                    <div className="d-flex justify-content-between align-items-start gap-2 mb-1">
                      <div>
                        <strong>{m.title}</strong>
                        <div className="text-secondary" style={{ fontSize: '.75rem' }}>
                          {m.ticket_type} · {m.priority.toUpperCase()} · Dev: {m.developer_name || 'Team'}
                        </div>
                      </div>
                      <span className={`badge ${m.status === 'resolved' || m.status === 'closed' ? 'bg-success' : 'bg-warning text-dark'}`}>
                        {m.status}
                      </span>
                    </div>
                    {m.description && <div className="mb-2">{m.description}</div>}
                    <input
                      type="text"
                      className="form-control form-control-sm mb-2"
                      placeholder="Developer resolution notes..."
                      value={resolutionEdits[m.id] !== undefined ? resolutionEdits[m.id] : (m.resolution_notes || '')}
                      onChange={(e) => setResolutionEdits({ ...resolutionEdits, [m.id]: e.target.value })}
                    />
                    <div className="d-flex gap-1 justify-content-end">
                      {m.status !== 'in_progress' && m.status !== 'resolved' && (
                        <button type="button" className="btn btn-xs btn-sm btn-outline-primary py-0 px-2" onClick={() => handleUpdateTicket(m, 'in_progress')}>
                          Start
                        </button>
                      )}
                      {m.status !== 'resolved' && (
                        <button type="button" className="btn btn-xs btn-sm btn-success py-0 px-2" onClick={() => handleUpdateTicket(m, 'resolved')}>
                          Mark Resolved
                        </button>
                      )}
                      <button type="button" className="btn btn-xs btn-sm btn-outline-secondary py-0 px-2" onClick={() => handleUpdateTicket(m, m.status)}>
                        Save Notes
                      </button>
                    </div>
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
