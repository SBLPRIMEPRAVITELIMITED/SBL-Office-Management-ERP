import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiFetch, getCachedApi, scrollToTopIfNeeded } from '../api/client.js';
import Layout from '../components/Layout.jsx';
import { ALL_TRACK_META, DELIVERY_BADGE, SERVICE_TRACK_LIST, TRACK_LIST, TRACK_META } from '../config/developerTracks.js';
import { useAuth } from '../context/AuthContext.jsx';

export { DELIVERY_BADGE, TRACK_META };

const EMPTY_FORM = {
  service_track: 'web_developer',
  business_name: '',
  client_name: '',
  client_phone: '',
  client_email: '',
  project_title: '',
  total_requirements: '',
  tech_stack: '',
  delivery_timeline: '',
  repository_url: '',
  live_url: '',
  assigned_developer_id: '',
  delivery_status: 'confirmed_pending_start',
  maintenance_plan: 'monthly',
  maintenance_status: 'active',
  maintenance_start_date: '',
  maintenance_renewal_date: '',
  maintenance_notes: '',
  linked_project_id: '',
};

export default function ItDevelopersHubPage({ activeTrack = 'all' }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const roleSlugs = (user?.roles || []).map((r) => r.slug);
  const canSeeAllTracks = Boolean(user?.isCeo || roleSlugs.includes('developer'));
  const allowedTracks = canSeeAllTracks
    ? SERVICE_TRACK_LIST
    : TRACK_LIST.filter((t) => roleSlugs.includes(t.key));
  const [data, setData] = useState({ stats: {}, projects: [], won_import_candidates: [], developers: [] });
  const [allProjectsForSubmit, setAllProjectsForSubmit] = useState([]);
  const [loading, setLoading] = useState(true);
  const hasLoadedRef = useRef(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showSubmitForm, setShowSubmitForm] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [maintFilter, setMaintFilter] = useState('');
  const [saving, setSaving] = useState(false);
  const [startingId, setStartingId] = useState(null);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const isZippyInternal = activeTrack === 'zippy_internal';
  const initialTrack = activeTrack !== 'all' && !isZippyInternal ? activeTrack : 'web_developer';
  const [form, setForm] = useState({
    ...EMPTY_FORM,
    service_track: initialTrack,
    tech_stack: ALL_TRACK_META[initialTrack]?.defaultTech || '',
  });
  const [submitForm, setSubmitForm] = useState({
    service_track: isZippyInternal ? 'zippy_internal' : initialTrack,
    it_project_id: '',
    title: 'Final Production Delivery & Handover',
    deliverable_type: 'deployment',
    artifact_url: '',
    repository_url: '',
    notes: '',
  });

  const loadDashboard = async () => {
    const qs = new URLSearchParams();
    if (!isZippyInternal && activeTrack !== 'all') qs.set('track', activeTrack);
    if (statusFilter) qs.set('status', statusFilter);
    if (!isZippyInternal && maintFilter) qs.set('maintenance_status', maintFilter);
    if (search.trim()) qs.set('search', search.trim());

    const primaryPath = isZippyInternal
      ? `/it-developers/zippy-projects?${qs.toString()}`
      : `/it-developers/dashboard?${qs.toString()}`;
    const cached = getCachedApi(primaryPath);
    if (cached) {
      if (isZippyInternal) {
        setData({
          stats: cached.stats || {},
          projects: cached.projects || [],
          won_import_candidates: [],
          developers: cached.developers || [],
        });
        setAllProjectsForSubmit(cached.projects || []);
      } else {
        setData(cached);
        setAllProjectsForSubmit(cached.projects || []);
      }
      hasLoadedRef.current = true;
      setLoading(false);
    } else if (!hasLoadedRef.current) {
      setLoading(true);
    }

    try {
      if (isZippyInternal) {
        const res = await apiFetch(primaryPath);
        hasLoadedRef.current = true;
        setData({
          stats: res.stats || {},
          projects: res.projects || [],
          won_import_candidates: [],
          developers: res.developers || [],
        });
        setAllProjectsForSubmit(res.projects || []);
        return;
      }

      const [res, allRes] = await Promise.all([
        apiFetch(primaryPath),
        canSeeAllTracks && (activeTrack !== 'all' || statusFilter || maintFilter || search.trim())
          ? apiFetch('/it-developers/dashboard')
          : Promise.resolve(null),
      ]);
      hasLoadedRef.current = true;
      setData(res);
      setAllProjectsForSubmit(allRes ? allRes.projects || [] : res.projects || []);
    } catch (err) {
      setFeedback({ type: 'danger', text: err.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isZippyInternal) {
      setForm((prev) => ({
        ...prev,
        service_track: activeTrack !== 'all' ? activeTrack : prev.service_track,
        tech_stack:
          activeTrack !== 'all' && (!prev.tech_stack || Object.values(ALL_TRACK_META).some((m) => m.defaultTech === prev.tech_stack))
            ? ALL_TRACK_META[activeTrack]?.defaultTech || prev.tech_stack
            : prev.tech_stack,
      }));
    }
    if (isZippyInternal) {
      setSubmitForm((prev) => ({ ...prev, service_track: 'zippy_internal', it_project_id: '' }));
    } else if (activeTrack !== 'all') {
      setSubmitForm((prev) => ({ ...prev, service_track: activeTrack, it_project_id: '' }));
    }
    loadDashboard();
  }, [activeTrack, statusFilter, maintFilter]);

  const handleTrackChange = (nextTrack) => {
    setForm((prev) => ({
      ...prev,
      service_track: nextTrack,
      tech_stack: ALL_TRACK_META[nextTrack]?.defaultTech || prev.tech_stack,
    }));
  };

  const getTrackCandidates = (track) => {
    const rawPool = allProjectsForSubmit.length ? allProjectsForSubmit : data.projects || [];
    const pool =
      track === 'zippy_internal'
        ? rawPool.filter((p) => p.project_scope === 'zippy_internal')
        : rawPool.filter((p) => p.service_track === track && p.project_scope !== 'zippy_internal');
    return pool.sort((a, b) => {
      const aDone = ['submitted_delivered', 'maintenance_active', 'completed'].includes(a.delivery_status) ? 1 : 0;
      const bDone = ['submitted_delivered', 'maintenance_active', 'completed'].includes(b.delivery_status) ? 1 : 0;
      return aDone - bDone;
    });
  };

  const openSubmitProjectForm = (proj = null) => {
    const isInternalProj = proj?.project_scope === 'zippy_internal' || isZippyInternal;
    const targetTrack = isInternalProj ? 'zippy_internal' : (proj?.service_track || (activeTrack !== 'all' ? activeTrack : submitForm.service_track || 'web_developer'));
    const candidates = getTrackCandidates(targetTrack);
    const picked = proj || candidates.find((p) => !['submitted_delivered', 'maintenance_active', 'completed'].includes(p.delivery_status)) || candidates[0] || null;
    setShowCreateForm(false);
    setShowSubmitForm(true);
    setSubmitForm({
      service_track: targetTrack,
      it_project_id: picked ? String(picked.id) : '',
      title: picked ? `${picked.project_title} — Final Delivery` : 'Final Production Delivery & Handover',
      deliverable_type: targetTrack === 'ai_agent_developer' ? 'handover' : 'deployment',
      artifact_url: picked?.live_url || '',
      repository_url: picked?.repository_url || '',
      notes: '',
    });
    if (proj) {
      scrollToTopIfNeeded();
    }
  };

  const handleSubmitRoleChange = (nextTrack) => {
    const candidates = getTrackCandidates(nextTrack);
    const picked = candidates.find((p) => !['submitted_delivered', 'maintenance_active', 'completed'].includes(p.delivery_status)) || candidates[0] || null;
    setSubmitForm((prev) => ({
      ...prev,
      service_track: nextTrack,
      it_project_id: picked ? String(picked.id) : '',
      title: picked ? `${picked.project_title} — Final Delivery` : 'Final Production Delivery & Handover',
      artifact_url: picked?.live_url || '',
      repository_url: picked?.repository_url || '',
    }));
  };

  const handleSubmitSelectProject = (projectId) => {
    const pool = allProjectsForSubmit.length ? allProjectsForSubmit : data.projects || [];
    const picked = pool.find((p) => String(p.id) === String(projectId));
    setSubmitForm((prev) => ({
      ...prev,
      it_project_id: projectId,
      title: picked ? `${picked.project_title} — Final Delivery` : prev.title,
      artifact_url: picked?.live_url || '',
      repository_url: picked?.repository_url || '',
    }));
  };

  const handleSubmitClientProject = async (e) => {
    e.preventDefault();
    if (!submitForm.it_project_id) {
      setFeedback({ type: 'danger', text: 'Please select a completed project to submit.' });
      return;
    }
    setSaving(true);
    setFeedback({ type: '', text: '' });
    try {
      const res = await apiFetch('/it-developers/submit-project', {
        method: 'POST',
        body: submitForm,
      });
      setShowSubmitForm(false);
      setFeedback({
        type: 'success',
        text:
          res.project.project_scope === 'zippy_internal'
            ? `Submitted Zippy Pvt Ltd build ${res.project.project_code} (${res.project.project_title}) to Manager Dashboard for internal expense review!`
            : `Submitted ${res.project.project_code} (${res.project.business_name}) to Manager Dashboard — ready for Manager to close deal money!`,
      });
      await loadDashboard();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleStartProject = async (proj) => {
    setStartingId(proj.id);
    setFeedback({ type: '', text: '' });
    try {
      const res = await apiFetch(`/it-developers/projects/${proj.id}/start`, { method: 'POST' });
      setFeedback({
        type: 'success',
        text: `Project started for ${res.project.business_name} (${res.project.project_code}) — status moved to In Development.`,
      });
      await loadDashboard();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.message });
    } finally {
      setStartingId(null);
    }
  };

  const handleImportWonProject = (cand) => {
    const model = (cand.model_code || '').toUpperCase();
    let inferredTrack = cand.service_track || (activeTrack !== 'all' ? activeTrack : 'web_developer');
    if (!cand.service_track) {
      if (model.includes('STARTUP') || model.includes('PRODUCT')) inferredTrack = 'startup_product';
      else if (model.includes('APP')) inferredTrack = 'app_developer';
      else if (model.includes('AI')) inferredTrack = 'ai_agent_developer';
      else if (model.includes('WEB')) inferredTrack = 'web_developer';
    }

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
      tech_stack: ALL_TRACK_META[inferredTrack]?.defaultTech || '',
      linked_project_id: String(cand.id),
    });
    setShowCreateForm(true);
    setFeedback({ type: 'info', text: `Loaded confirmed sales project ${cand.project_code}. Review details and save.` });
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
        tech_stack: ALL_TRACK_META[initialTrack]?.defaultTech || '',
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
  const activeMeta = !isZippyInternal && activeTrack !== 'all' ? (ALL_TRACK_META[activeTrack] || TRACK_META[activeTrack]) : null;
  const pageTitle = isZippyInternal
    ? 'Zippy Enterprises Private Limited Projects'
    : activeMeta
      ? `${activeMeta.label} — Confirmed Clients Dashboard`
      : 'Developers Dashboard — Confirmed Clients Hub';

  return (
    <Layout title={pageTitle}>
      <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3 mb-4">
        <div>
          <span className={`badge mb-1 ${isZippyInternal ? 'bg-danger-subtle text-danger' : 'bg-info-subtle text-info'}`}>
            {isZippyInternal
              ? 'ZIPPY ENTERPRISES PRIVATE LIMITED · INTERNAL COMPANY PROJECTS'
              : 'DEVELOPERS WORKSPACE · CLIENTS SUCCESS DASHBOARD'}
          </span>
          <h3 className="fw-bold mb-1">
            {isZippyInternal
              ? 'Zippy Enterprises Private Limited Projects'
              : activeMeta
                ? `${activeMeta.label} — Confirmed Clients`
                : 'Developers Dashboard — Main Confirmed Clients Hub'}
          </h3>
          <p className="text-secondary small mb-0">
            {isZippyInternal
              ? 'Internal company startup ideas, own websites & business apps sent from the Startup Ideas Portal — Start build, develop & submit to Manager for expense check.'
              : activeMeta
                ? `${activeMeta.subtitle} · Review confirmed client requirements from Sales and click Start Project.`
                : 'Main Clients Success dashboard for Web Developer, App Developer, AI Agent Automation & Zippy Pvt Ltd Projects — review requirements, start projects & manage maintenance.'}
          </p>
        </div>
        <div className="d-flex flex-wrap gap-2">
          <button
            type="button"
            className="btn btn-success fw-semibold"
            onClick={() => (showSubmitForm ? setShowSubmitForm(false) : openSubmitProjectForm())}
          >
            <i className={`bi ${showSubmitForm ? 'bi-x-lg' : 'bi-cloud-upload-fill'} me-1`} />
            {showSubmitForm ? 'Close Submit Form' : (isZippyInternal ? 'Submit Build to Manager' : 'Submit Client Project')}
          </button>
          {!isZippyInternal && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setShowSubmitForm(false);
                setShowCreateForm((v) => !v);
              }}
            >
              <i className={`bi ${showCreateForm ? 'bi-x-lg' : 'bi-plus-circle-fill'} me-1`} />
              {showCreateForm ? 'Close Intake Form' : 'New Client Project'}
            </button>
          )}
        </div>
      </div>

      {feedback.text && (
        <div className={`alert alert-${feedback.type || 'info'} alert-dismissible`}>
          {feedback.text}
          <button type="button" className="btn-close" onClick={() => setFeedback({ type: '', text: '' })} />
        </div>
      )}

      {/* Top Submit Project Form */}
      {showSubmitForm && (
        <div className="zippy-card bg-body p-4 mb-4 border border-success border-2">
          <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
            <div>
              <h5 className="fw-bold text-success mb-0">
                <i className="bi bi-cloud-check-fill me-2" />
                {submitForm.service_track === 'zippy_internal'
                  ? 'Submit Zippy Enterprises Pvt Ltd Project to Manager (Expense Check)'
                  : 'Submit Completed Client Project to Manager Dashboard'}
              </h5>
              <div className="small text-secondary">
                {submitForm.service_track === 'zippy_internal'
                  ? 'Submitting sends this internal company website/app build directly to Manager Dashboard to check build expenses and forward to CEO.'
                  : 'Select your developer role and the completed client project — submitting sends it directly to the Manager Dashboard to close deal money.'}
              </div>
            </div>
          </div>
          <form onSubmit={handleSubmitClientProject} className="row g-3">
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Developer Role / Track *</label>
              <select
                className="form-select fw-semibold"
                value={submitForm.service_track}
                onChange={(e) => handleSubmitRoleChange(e.target.value)}
                required
              >
                {allowedTracks.map((t) => (
                  <option key={t.key} value={t.key}>{t.label}</option>
                ))}
                <option value="zippy_internal">Zippy Enterprises Pvt Ltd Projects (Internal)</option>
              </select>
            </div>
            <div className="col-md-8">
              <label className="form-label small fw-semibold">Select Completed Project *</label>
              <select
                className="form-select"
                value={submitForm.it_project_id}
                onChange={(e) => handleSubmitSelectProject(e.target.value)}
                required
              >
                <option value="">-- Choose project --</option>
                {getTrackCandidates(submitForm.service_track).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.business_name} — {p.project_title} ({p.project_code}) [{DELIVERY_BADGE[p.delivery_status]?.label || p.delivery_status}]
                  </option>
                ))}
              </select>
            </div>
            <div className="col-md-5">
              <label className="form-label small fw-semibold">Deliverable / Completion Title *</label>
              <input
                type="text"
                className="form-control"
                placeholder="e.g., Final Production Build v1.0"
                value={submitForm.title}
                onChange={(e) => setSubmitForm({ ...submitForm, title: e.target.value })}
                required
              />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Deliverable Type</label>
              <select
                className="form-select"
                value={submitForm.deliverable_type}
                onChange={(e) => setSubmitForm({ ...submitForm, deliverable_type: e.target.value })}
              >
                <option value="deployment">Live Deployment</option>
                <option value="code">Source Code / Repo</option>
                <option value="handover">Client Sign-Off / AI Agent</option>
                <option value="documentation">Docs / API Guide</option>
                <option value="credentials">Credentials Handover</option>
              </select>
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Live / Production / App URL</label>
              <input
                type="text"
                className="form-control"
                placeholder="https://..."
                value={submitForm.artifact_url}
                onChange={(e) => setSubmitForm({ ...submitForm, artifact_url: e.target.value })}
              />
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Repository / Workflow Link</label>
              <input
                type="text"
                className="form-control"
                placeholder="https://github.com/..."
                value={submitForm.repository_url}
                onChange={(e) => setSubmitForm({ ...submitForm, repository_url: e.target.value })}
              />
            </div>
            <div className="col-md-8">
              <label className="form-label small fw-semibold">Completion &amp; Handover Notes for Manager</label>
              <input
                type="text"
                className="form-control"
                placeholder={submitForm.service_track === 'zippy_internal' ? 'Internal build completed; list tools/server costs if any for Manager...' : 'Completed all client requirements, QA verified, ready for Manager payment closure...'}
                value={submitForm.notes}
                onChange={(e) => setSubmitForm({ ...submitForm, notes: e.target.value })}
              />
            </div>
            <div className="col-12 d-flex justify-content-end gap-2">
              <button type="button" className="btn btn-outline-secondary" onClick={() => setShowSubmitForm(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-success fw-semibold" disabled={saving}>
                <i className="bi bi-send-check-fill me-1" />
                {saving ? 'Submitting...' : (submitForm.service_track === 'zippy_internal' ? 'Submit Build to Manager' : 'Submit Client Project to Manager')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Dedicated Developer Service Track Cards (scoped by role) */}
      <div className="row g-3 mb-4">
        {canSeeAllTracks && (
          <>
            <div className="col-md-3">
              <button
                type="button"
                onClick={() => navigate('/it-developers')}
                className={`w-100 text-start zippy-card p-3 bg-body border ${activeTrack === 'all' ? 'border-dark border-2 shadow-sm' : ''}`}
              >
                <div className="d-flex justify-content-between align-items-center mb-1">
                  <span className="fw-bold"><i className="bi bi-check2-circle me-2" />All Confirmed Clients</span>
                  <span className="badge bg-dark">{stats.total || 0}</span>
                </div>
                <div className="text-secondary small">
                  {stats.confirmed_pending_start || 0} ready · {stats.in_progress || 0} active · {stats.submitted || 0} delivered
                </div>
              </button>
            </div>

            {TRACK_LIST.map((t) => {
              const isSelected = activeTrack === t.key;
              return (
                <div className="col-md-3" key={t.key}>
                  <button
                    type="button"
                    onClick={() => navigate(t.devRoute || t.route)}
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
          </>
        )}

        <div className={canSeeAllTracks ? 'col-md-3' : 'col-md-6'}>
          <button
            type="button"
            onClick={() => navigate('/it-developers/zippy-projects')}
            className={`w-100 text-start zippy-card p-3 bg-body border ${isZippyInternal ? 'border-danger border-2 shadow-sm' : ''}`}
          >
            <div className="d-flex justify-content-between align-items-center mb-1">
              <span className="fw-bold">
                <i className="bi bi-building-fill-gear text-danger me-2" />
                Zippy Enterprises Pvt Ltd Projects
              </span>
              <span className="badge bg-danger">{isZippyInternal ? (stats.total || 0) : (stats.zippy_internal || 0)}</span>
            </div>
            <div className="text-secondary small text-truncate">
              Own Company Websites, Startup Apps &amp; AI Builds
            </div>
          </button>
        </div>
      </div>

      {/* Quick KPI Strip */}
      <div className="row g-3 mb-4">
        <div className="col-6 col-lg-3">
          <div className="zippy-card bg-body p-3 border-info">
            <div className="text-secondary small">Confirmed · Ready to Start</div>
            <div className="fs-4 fw-bold text-info">{stats.confirmed_pending_start || 0}</div>
          </div>
        </div>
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
            <div className="text-secondary small">Maintenance & Open Tickets</div>
            <div className="d-flex align-items-baseline justify-content-between">
              <div className="fs-4 fw-bold text-warning">
                {stats.active_maintenance || 0} <span className="fs-6 fw-normal text-secondary">AMC</span>
              </div>
              <div className="d-flex gap-1">
                {stats.open_tickets > 0 && (
                  <span className="badge bg-warning text-dark">{stats.open_tickets} Open</span>
                )}
                {stats.upcoming_renewals > 0 && (
                  <span className="badge bg-danger-subtle text-danger">{stats.upcoming_renewals} Due &lt;30d</span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* New Client Project Intake Form */}
      {showCreateForm && (
        <div className="zippy-card bg-body p-4 mb-4 border border-primary">
          <h5 className="fw-bold mb-3">
            <i className="bi bi-folder-plus text-primary me-2" />
            Enter Client Project & Total Requirements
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
                {allowedTracks.map((t) => (
                  <option key={t.key} value={t.key}>{t.label}</option>
                ))}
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
                <option value="confirmed_pending_start">Confirmed — Ready to Start</option>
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

      {/* Any legacy won projects awaiting track import */}
      {(data.won_import_candidates || []).length > 0 && (
        <div className="zippy-card bg-body p-3 mb-4 border border-success-subtle">
          <div className="d-flex justify-content-between align-items-center mb-2">
            <span className="fw-semibold small text-success">
              <i className="bi bi-arrow-down-circle-fill me-1" />
              Confirmed Sales Projects Pending Track Assignment ({data.won_import_candidates.length})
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

      {/* Filters + Confirmed Clients Table */}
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
              <option value="">All Project Stages</option>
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
          <div className="text-center text-secondary py-5">Loading Confirmed Clients...</div>
        ) : (data.projects || []).length === 0 ? (
          <div className="text-center text-secondary py-5">
            <i className="bi bi-check2-circle fs-1 d-block mb-2" />
            <div className="fw-semibold mb-1">No confirmed clients in this developer dashboard yet</div>
            <div className="small mb-3">
              Clients confirmed by the Sales team appear here automatically with full requirements so you can start the project.
            </div>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Confirmed Client Project</th>
                  <th>Track</th>
                  <th>Business & Client Requirements</th>
                  <th>Assigned Dev</th>
                  <th>Project Stage</th>
                  <th>Maintenance</th>
                  <th className="text-end">Action</th>
                </tr>
              </thead>
              <tbody>
                {data.projects.map((p) => {
                  const tm = ALL_TRACK_META[p.service_track] || TRACK_META.web_developer;
                  const dbadge = DELIVERY_BADGE[p.delivery_status] || DELIVERY_BADGE.confirmed_pending_start;
                  const isReadyToStart = ['confirmed_pending_start', 'intake'].includes(p.delivery_status);
                  const isSubmitted = ['submitted_delivered', 'maintenance_active', 'completed'].includes(p.delivery_status);
                  const isZippyInternal = p.project_scope === 'zippy_internal';
                  return (
                    <tr key={p.id} className={isReadyToStart ? 'table-info bg-opacity-10' : ''}>
                      <td>
                        <div className="fw-semibold">
                          {p.project_title}
                          {isZippyInternal && (
                            <span className="badge bg-danger text-white ms-2">Zippy Pvt Ltd</span>
                          )}
                        </div>
                        <div className="text-secondary small">
                          {p.project_code}
                          {p.product_code && <span className="badge bg-purple-subtle text-dark border ms-1">{p.product_code}</span>}
                          {p.sales_project_code && <span className="badge bg-success-subtle text-success ms-1">Sales: {p.sales_project_code}</span>}
                        </div>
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
                        {isZippyInternal && (
                          <div className="small text-danger fw-semibold mt-1">Own Company Build</div>
                        )}
                      </td>
                      <td style={{ maxWidth: '280px' }}>
                        <div className="fw-semibold">{p.business_name}</div>
                        <div className="text-secondary small">
                          {p.client_name}{p.client_phone ? ` · ${p.client_phone}` : ''}
                        </div>
                        <div className="text-secondary small text-truncate" title={p.total_requirements}>
                          {p.total_requirements}
                        </div>
                        {p.confirmed_by_name && (
                          <div className="text-secondary" style={{ fontSize: '.72rem' }}>
                            {isZippyInternal ? 'Submitted by' : 'Confirmed by'}: {p.confirmed_by_name}
                          </div>
                        )}
                      </td>
                      <td className="small">{p.developer_name || 'Track Queue'}</td>
                      <td>
                        <span className={`badge ${dbadge.cls}`}>{dbadge.label}</span>
                        {isSubmitted && (
                          <div className="mt-1">
                            <span className="badge bg-success-subtle text-success">
                              Submitted to Manager
                            </span>
                          </div>
                        )}
                        {isZippyInternal && p.manager_expense_status === 'checked' && (
                          <div className="mt-1">
                            <span className="badge bg-warning-subtle text-warning-emphasis">
                              Mgr Expense Checked{p.internal_expense_amount != null ? ` (₹${Number(p.internal_expense_amount).toLocaleString('en-IN')})` : ''}
                            </span>
                          </div>
                        )}
                        {isZippyInternal && p.ceo_review_status === 'approved' && (
                          <div className="mt-1">
                            <span className="badge bg-info-subtle text-info-emphasis">
                              CEO Approved · Maint. Active
                            </span>
                          </div>
                        )}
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
                        <div className="d-flex justify-content-end gap-1">
                          {isReadyToStart && (
                            <button
                              type="button"
                              className="btn btn-sm btn-success fw-semibold"
                              disabled={startingId === p.id}
                              onClick={() => handleStartProject(p)}
                            >
                              <i className="bi bi-play-fill me-1" />
                              {startingId === p.id ? 'Starting...' : 'Start Project'}
                            </button>
                          )}
                          {!isSubmitted && !isReadyToStart && (
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-success fw-semibold"
                              onClick={() => openSubmitProjectForm(p)}
                            >
                              <i className="bi bi-cloud-upload me-1" />
                              Submit
                            </button>
                          )}
                          <Link to={`/it-developers/projects/${p.id}`} className="btn btn-sm btn-outline-primary">
                            {isReadyToStart ? 'Details' : 'Manage'} <i className="bi bi-arrow-right" />
                          </Link>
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
    </Layout>
  );
}
