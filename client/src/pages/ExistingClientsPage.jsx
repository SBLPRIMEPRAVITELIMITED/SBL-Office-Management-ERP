import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiFetch, formatInr, getCachedApi } from '../api/client.js';
import Layout from '../components/Layout.jsx';
import { ALL_TRACK_META, DELIVERY_BADGE, TRACK_META } from '../config/developerTracks.js';
import {
  EXISTING_CATEGORY_CARDS,
  MAINTENANCE_PLANS,
  MAINTENANCE_STATUSES,
  addMonthsToIsoDate,
  formatDateShort,
  getMaintenanceExpiryBadge,
} from '../config/maintenanceHelpers.js';

const EMPTY_EXISTING_FORM = {
  service_track: 'web_developer',
  business_name: '',
  client_name: '',
  client_phone: '',
  client_email: '',
  project_title: '',
  total_requirements: '',
  tech_stack: TRACK_META.web_developer.defaultTech,
  live_url: '',
  repository_url: '',
  assigned_developer_id: '',
  confirmed_amount: '',
  maintenance_plan: 'annual',
  maintenance_status: 'active',
  maintenance_amount: '',
  maintenance_start_date: new Date().toISOString().slice(0, 10),
  maintenance_renewal_date: addMonthsToIsoDate(new Date().toISOString().slice(0, 10), 12),
  maintenance_notes: '',
};

export default function ExistingClientsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTrack = searchParams.get('track') || '';
  const initialTab = ['sbl_internal', 'zippy_internal'].includes(searchParams.get('tab')) ? 'zippy_internal' : 'clients';

  const [data, setData] = useState({
    stats: {},
    projects: [],
    internal_zippy_projects: [],
    internal_zippy_tickets: [],
    developers: [],
    allowed_tracks: [],
    can_see_all_tracks: true,
  });
  const [activeTab, setActiveTab] = useState(initialTab);
  const [trackFilter, setTrackFilter] = useState(initialTrack);
  const [maintenanceFilter, setMaintenanceFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const hasLoadedRef = useRef(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [form, setForm] = useState(EMPTY_EXISTING_FORM);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    const paramTrack = searchParams.get('track') || '';
    const paramTab = ['sbl_internal', 'zippy_internal'].includes(searchParams.get('tab')) ? 'zippy_internal' : 'clients';
    if (paramTrack !== trackFilter) {
      setTrackFilter(paramTrack);
    }
    if (paramTab !== activeTab) {
      setActiveTab(paramTab);
    }
  }, [searchParams]);

  const load = async (activeTrack = trackFilter, activeMaint = maintenanceFilter) => {
    const params = new URLSearchParams();
    if (activeTrack) params.set('track', activeTrack);
    if (activeMaint) params.set('maintenance_status', activeMaint);
    const qs = params.toString() ? `?${params.toString()}` : '';
    const path = `/existing-clients/dashboard${qs}`;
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
      if (!res.can_see_all_tracks && res.allowed_tracks?.length === 1) {
        const onlyTrack = res.allowed_tracks[0];
        setForm((prev) => ({
          ...prev,
          service_track: onlyTrack,
          tech_stack: ALL_TRACK_META[onlyTrack]?.defaultTech || prev.tech_stack,
        }));
      }
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(trackFilter, maintenanceFilter);
  }, [trackFilter, maintenanceFilter]);

  const selectTrack = (nextTrack) => {
    setTrackFilter(nextTrack);
    const nextParams = new URLSearchParams(searchParams);
    if (nextTrack) nextParams.set('track', nextTrack);
    else nextParams.delete('track');
    setSearchParams(nextParams, { replace: true });
  };

  const visibleProjects = useMemo(() => {
    const list = data.projects || [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter((p) =>
      [
        p.client_name,
        p.business_name,
        p.client_phone,
        p.client_email,
        p.project_title,
        p.project_code,
        p.sales_project_code,
        p.live_url,
      ]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(q))
    );
  }, [data.projects, searchQuery]);

  const handleAddClient = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      const res = await apiFetch('/existing-clients/projects', {
        method: 'POST',
        body: form,
      });
      setMsg(`Added existing client ${res.project.client_name} (${res.project.project_code}) to Existing Clients & Maintenance.`);
      setShowAddForm(false);
      setForm({
        ...EMPTY_EXISTING_FORM,
        service_track: trackFilter || (data.allowed_tracks?.[0] || 'web_developer'),
        tech_stack: ALL_TRACK_META[trackFilter || data.allowed_tracks?.[0] || 'web_developer']?.defaultTech || '',
      });
      await load(trackFilter, maintenanceFilter);
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSaving(false);
    }
  };

  const s = data.stats || {};
  const canViewPricing = data.can_view_pricing !== false;
  const kpiColCls = canViewPricing ? 'col-6 col-lg-3' : 'col-md-4';
  const allowedCategoryCards = EXISTING_CATEGORY_CARDS.filter((c) =>
    data.can_see_all_tracks ? true : (data.allowed_tracks || []).includes(c.key)
  );
  const categoryCountMap = {
    web_developer: s.websites || 0,
    app_developer: s.apps || 0,
    ai_agent_developer: s.ai_agents || 0,
    startup_product: s.startup_products || 0,
  };

  const planLabel = (planVal) => MAINTENANCE_PLANS.find((m) => m.value === planVal)?.label || planVal || 'None';

  return (
    <Layout title="Existing Clients & Maintenance">
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-3">
        <div>
          <span className="badge bg-info-subtle text-info mb-1">
            EXISTING CLIENTS &amp; MAINTENANCE DASHBOARD
          </span>
          <h3 className="fw-bold mb-1">Delivered Client Projects &amp; Maintenance Validity</h3>
          <p className="text-secondary small mb-0">
            Track completed Websites, Mobile Apps, and AI Agent Automations with AMC plans, end dates, client search, and support history.
          </p>
        </div>
        <div className="d-flex flex-wrap gap-2">
          <Link to="/startup-product-maintenance" className="btn btn-outline-danger fw-semibold">
            <i className="bi bi-life-preserver me-1" /> Startup Product Clients Maint. (Separate)
          </Link>
          <button
            type="button"
            className="btn btn-primary fw-semibold"
            onClick={() => setShowAddForm((prev) => !prev)}
          >
            <i className={`bi ${showAddForm ? 'bi-x-lg' : 'bi-plus-circle'} me-1`} />
            {showAddForm ? 'Close Form' : 'Add Existing Client'}
          </button>
        </div>
      </div>

      {msg && <div className="alert alert-success py-2">{msg}</div>}
      {err && <div className="alert alert-danger py-2">{err}</div>}

      {/* Custom Client Maintenance vs Own Company (SBL Management Office) Maintenance */}
      <div className="d-flex flex-wrap gap-2 mb-4">
        <button
          type="button"
          onClick={() => {
            setActiveTab('clients');
            const np = new URLSearchParams(searchParams);
            np.delete('tab');
            setSearchParams(np, { replace: true });
          }}
          className={`btn ${activeTab === 'clients' ? 'btn-dark fw-semibold' : 'btn-outline-secondary'}`}
        >
          <i className="bi bi-shield-check me-1" />
          Client Agency Maintenance ({s.total || 0})
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('zippy_internal');
            const np = new URLSearchParams(searchParams);
            np.set('tab', 'sbl_internal');
            setSearchParams(np, { replace: true });
          }}
          className={`btn ${activeTab === 'zippy_internal' ? 'btn-danger fw-semibold' : 'btn-outline-danger'}`}
        >
          <i className="bi bi-building-fill-gear me-1" />
          Own Company Maintenance — SBL Office ({(data.internal_zippy_projects || []).length})
          {(data.internal_zippy_tickets || []).filter((t) => ['open', 'in_progress'].includes(t.status)).length > 0 && (
            <span className="badge bg-warning text-dark ms-2">
              {(data.internal_zippy_tickets || []).filter((t) => ['open', 'in_progress'].includes(t.status)).length} Open Checks
            </span>
          )}
        </button>
      </div>

      {activeTab === 'zippy_internal' && (
        <div className="zippy-card bg-body p-4 mb-4 border border-danger-subtle">
          <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
            <div>
              <h5 className="fw-bold mb-0">
                <i className="bi bi-building-fill-gear text-danger me-2" />
                SBL Management Office — Own Websites, Apps &amp; AI Maintenance ({(data.internal_zippy_projects || []).length})
              </h5>
              <div className="small text-secondary">
                Internal SBL builds approved by CEO and flagged from Startup Product Maintenance Checking for Developer maintenance.
              </div>
            </div>
            <Link to="/it-developers/sbl-projects" className="btn btn-sm btn-outline-danger">
              Open SBL Office Dev Projects
            </Link>
          </div>

          <div className="table-responsive mb-4">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>SBL Asset / Website / App</th>
                  <th>Live URL &amp; Developer</th>
                  <th>Status &amp; Tickets</th>
                  <th className="text-end">Action</th>
                </tr>
              </thead>
              <tbody>
                {(data.internal_zippy_projects || []).length === 0 ? (
                  <tr>
                    <td colSpan={4} className="text-center text-secondary py-4">
                      No CEO-approved internal SBL websites/apps active in maintenance yet.
                    </td>
                  </tr>
                ) : (
                  (data.internal_zippy_projects || []).map((p) => (
                    <tr key={p.id}>
                      <td>
                        <div className="fw-bold">{p.project_title}</div>
                        <div className="small text-secondary">{p.project_code} · SBL Management Office Software</div>
                      </td>
                      <td className="small">
                        <div>Dev: <strong>{p.developer_name || 'Developer Team'}</strong></div>
                        {p.live_url && (
                          <a href={p.live_url} target="_blank" rel="noreferrer" className="text-decoration-none">
                            {p.live_url}
                          </a>
                        )}
                      </td>
                      <td className="small">
                        <span className="badge bg-success-subtle text-success me-1">Active Own Maint.</span>
                        {Number(p.open_tickets) > 0 && (
                          <span className="badge bg-warning text-dark">{p.open_tickets} Open Checks</span>
                        )}
                      </td>
                      <td className="text-end">
                        <Link to={`/existing-clients/${p.id}`} className="btn btn-sm btn-danger fw-semibold">
                          Maintain / Resolve Tickets
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {(data.internal_zippy_tickets || []).length > 0 && (
            <>
              <h6 className="fw-bold mb-2">Maintenance Checks From Startup Portal ({data.internal_zippy_tickets.length})</h6>
              <div className="table-responsive">
                <table className="table table-sm table-hover align-middle mb-0">
                  <thead className="table-light">
                    <tr><th>Asset</th><th>Check / Issue</th><th>Priority</th><th>Status</th><th className="text-end">Workspace</th></tr>
                  </thead>
                  <tbody>
                    {data.internal_zippy_tickets.map((t) => (
                      <tr key={t.id}>
                        <td className="small fw-semibold">{t.project_title} ({t.project_code})</td>
                        <td className="small">
                          <div className="fw-semibold">{t.title}</div>
                          {t.description && <div className="text-secondary">{t.description}</div>}
                        </td>
                        <td><span className="badge bg-info-subtle text-info">{String(t.priority).toUpperCase()}</span></td>
                        <td>
                          <span className={`badge ${['resolved', 'closed'].includes(t.status) ? 'bg-success-subtle text-success' : 'bg-warning text-dark'}`}>
                            {String(t.status).toUpperCase()}
                          </span>
                        </td>
                        <td className="text-end">
                          <Link to={`/existing-clients/${t.it_project_id}`} className="btn btn-sm btn-outline-primary">Open</Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* Service Options Selector: Websites, Apps, AI Agent Services */}
      <div className="row g-3 mb-4">
        {data.can_see_all_tracks && (
          <div className="col-6 col-lg-3">
            <button
              type="button"
              onClick={() => selectTrack('')}
              className={`w-100 text-start zippy-card bg-body p-3 border-2 ${
                trackFilter === '' ? 'border-dark shadow-sm' : 'border-transparent'
              }`}
            >
              <div className="d-flex justify-content-between align-items-center mb-1">
                <span className="badge bg-dark-subtle text-dark">
                  <i className="bi bi-layers me-1" />ALL SERVICES
                </span>
                {trackFilter === '' && <i className="bi bi-check-circle-fill text-dark" />}
              </div>
              <div className="fs-3 fw-bold text-body">{s.total || 0}</div>
              <div className="small text-secondary">All Completed Clients</div>
            </button>
          </div>
        )}

        {allowedCategoryCards.map((cat) => {
          const isSelected = trackFilter === cat.key;
          return (
            <div key={cat.key} className={data.can_see_all_tracks ? 'col-6 col-lg-3' : 'col-12 col-md-4'}>
              <button
                type="button"
                onClick={() => data.can_see_all_tracks && selectTrack(cat.key)}
                className={`w-100 text-start zippy-card bg-body p-3 border-2 ${
                  isSelected ? `border-${cat.color} shadow-sm` : ''
                }`}
              >
                <div className="d-flex justify-content-between align-items-center mb-1">
                  <span className={`badge bg-${cat.color}-subtle text-${cat.color}`}>
                    <i className={`bi ${cat.icon} me-1`} />
                    {cat.label}
                  </span>
                  {isSelected && <i className={`bi bi-check-circle-fill text-${cat.color}`} />}
                </div>
                <div className={`fs-3 fw-bold text-${cat.color}`}>{categoryCountMap[cat.key]}</div>
                <div className="small text-secondary text-truncate">{cat.description}</div>
              </button>
            </div>
          );
        })}
      </div>

      {/* Maintenance Health KPI Strip */}
      <div className="row g-3 mb-4">
        <div className={kpiColCls}>
          <div
            role="button"
            tabIndex={0}
            onClick={() => setMaintenanceFilter(maintenanceFilter === 'active' ? '' : 'active')}
            onKeyDown={(e) => e.key === 'Enter' && setMaintenanceFilter(maintenanceFilter === 'active' ? '' : 'active')}
            className={`zippy-card bg-body p-3 ${maintenanceFilter === 'active' ? 'border border-success border-2' : ''}`}
          >
            <div className="small text-secondary">Active Maintenance Plans</div>
            <div className="fs-4 fw-bold text-success">{s.active_maintenance || 0}</div>
            <div className="text-secondary" style={{ fontSize: '.72rem' }}>Click to filter active AMC</div>
          </div>
        </div>
        {canViewPricing && (
          <div className={kpiColCls}>
            <div className="zippy-card bg-body p-3">
              <div className="small text-secondary">Active AMC Contract Value</div>
              <div className="fs-4 fw-bold text-primary">{formatInr(s.total_maintenance_value)}</div>
              <div className="text-secondary" style={{ fontSize: '.72rem' }}>Across active client contracts</div>
            </div>
          </div>
        )}
        <div className={kpiColCls}>
          <div
            role="button"
            tabIndex={0}
            onClick={() => setMaintenanceFilter(maintenanceFilter === 'expiring_soon' ? '' : 'expiring_soon')}
            onKeyDown={(e) => e.key === 'Enter' && setMaintenanceFilter(maintenanceFilter === 'expiring_soon' ? '' : 'expiring_soon')}
            className={`zippy-card bg-body p-3 ${maintenanceFilter === 'expiring_soon' ? 'border border-warning border-2' : ''}`}
          >
            <div className="small text-secondary">Expiring Within 30 Days</div>
            <div className="fs-4 fw-bold text-warning">{s.expiring_soon || 0}</div>
            <div className="text-secondary" style={{ fontSize: '.72rem' }}>Click to review upcoming renewals</div>
          </div>
        </div>
        <div className={kpiColCls}>
          <div
            role="button"
            tabIndex={0}
            onClick={() => setMaintenanceFilter(maintenanceFilter === 'expired' ? '' : 'expired')}
            onKeyDown={(e) => e.key === 'Enter' && setMaintenanceFilter(maintenanceFilter === 'expired' ? '' : 'expired')}
            className={`zippy-card bg-body p-3 ${maintenanceFilter === 'expired' ? 'border border-danger border-2' : ''}`}
          >
            <div className="small text-secondary">Expired AMC / Open Tickets</div>
            <div className="fs-4 fw-bold text-danger">
              {s.expired || 0} <span className="fs-6 text-secondary fw-normal">/ {s.open_tickets || 0} tickets</span>
            </div>
            <div className="text-secondary" style={{ fontSize: '.72rem' }}>Click to filter expired plans</div>
          </div>
        </div>
      </div>

      {/* Add Existing Client Drawer */}
      {showAddForm && (
        <div className="zippy-card bg-body p-4 mb-4 border border-primary border-2">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <h5 className="fw-bold mb-0">
              <i className="bi bi-building-add text-primary me-2" />
              Add Existing / Legacy Completed Client
            </h5>
            <button type="button" className="btn-close" onClick={() => setShowAddForm(false)} />
          </div>
          <form onSubmit={handleAddClient} className="row g-3">
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Service Category *</label>
              <select
                className="form-select"
                value={form.service_track}
                onChange={(e) => {
                  const next = e.target.value;
                  setForm({
                    ...form,
                    service_track: next,
                    tech_stack: ALL_TRACK_META[next]?.defaultTech || form.tech_stack,
                  });
                }}
              >
                {allowedCategoryCards.map((c) => (
                  <option key={c.key} value={c.key}>{c.label}</option>
                ))}
              </select>
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Client Name *</label>
              <input
                type="text"
                className="form-control"
                placeholder="e.g. Rajesh Kumar"
                value={form.client_name}
                onChange={(e) => setForm({ ...form, client_name: e.target.value })}
                required
              />
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Business / Company Name *</label>
              <input
                type="text"
                className="form-control"
                placeholder="e.g. Sri Sai Diagnostics"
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
                placeholder="e.g. Diagnostic Booking Website + Portal"
                value={form.project_title}
                onChange={(e) => setForm({ ...form, project_title: e.target.value })}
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
                placeholder="client@company.com"
                value={form.client_email}
                onChange={(e) => setForm({ ...form, client_email: e.target.value })}
              />
            </div>

            <div className="col-md-4">
              <label className="form-label small fw-semibold">Live Website / App / Agent URL</label>
              <input
                type="text"
                className="form-control"
                placeholder="https://..."
                value={form.live_url}
                onChange={(e) => setForm({ ...form, live_url: e.target.value })}
              />
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Assigned Developer / Engineer</label>
              <select
                className="form-select"
                value={form.assigned_developer_id}
                onChange={(e) => setForm({ ...form, assigned_developer_id: e.target.value })}
              >
                <option value="">-- Unassigned --</option>
                {(data.developers || []).map((d) => (
                  <option key={d.id} value={d.id}>{d.name} ({d.role_name})</option>
                ))}
              </select>
            </div>
            {canViewPricing && (
              <div className="col-md-4">
                <label className="form-label small fw-semibold">Original Project Value (INR)</label>
                <input
                  type="number"
                  className="form-control"
                  placeholder="e.g. 50000"
                  value={form.confirmed_amount}
                  onChange={(e) => setForm({ ...form, confirmed_amount: e.target.value })}
                />
              </div>
            )}

            <div className="col-md-3">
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
            <div className="col-md-2">
              <label className="form-label small fw-semibold">AMC Status</label>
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
              <div className="col-md-3">
                <label className="form-label small fw-semibold">Maintenance Fee (INR)</label>
                <input
                  type="number"
                  className="form-control"
                  placeholder="e.g. 12000"
                  value={form.maintenance_amount}
                  onChange={(e) => setForm({ ...form, maintenance_amount: e.target.value })}
                />
              </div>
            )}
            <div className="col-md-2">
              <label className="form-label small fw-semibold">Start Date</label>
              <input
                type="date"
                className="form-control"
                value={form.maintenance_start_date}
                onChange={(e) => setForm({ ...form, maintenance_start_date: e.target.value })}
              />
            </div>
            <div className="col-md-2">
              <label className="form-label small fw-semibold">Valid Until *</label>
              <input
                type="date"
                className="form-control"
                value={form.maintenance_renewal_date}
                onChange={(e) => setForm({ ...form, maintenance_renewal_date: e.target.value })}
              />
            </div>

            <div className="col-12">
              <label className="form-label small fw-semibold">Maintenance Scope &amp; Notes</label>
              <input
                type="text"
                className="form-control"
                placeholder="Included monthly backups, SSL renewal, content updates, webhook monitoring..."
                value={form.maintenance_notes}
                onChange={(e) => setForm({ ...form, maintenance_notes: e.target.value })}
              />
            </div>

            <div className="col-12 d-flex justify-content-end gap-2">
              <button type="button" className="btn btn-outline-secondary" onClick={() => setShowAddForm(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary fw-semibold" disabled={saving}>
                {saving ? 'Saving Client...' : 'Save Existing Client'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Search & Maintenance Table */}
      <div className="zippy-card bg-body p-4">
        <div className="row g-2 align-items-center mb-3">
          <div className="col-lg-5">
            <div className="input-group">
              <span className="input-group-text bg-transparent">
                <i className="bi bi-search" />
              </span>
              <input
                type="text"
                className="form-control"
                placeholder="Search by Client Name, Business, Phone, Email, Project..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button type="button" className="btn btn-outline-secondary" onClick={() => setSearchQuery('')}>
                  Clear
                </button>
              )}
            </div>
          </div>

          <div className="col-sm-6 col-lg-3">
            <select
              className="form-select"
              value={trackFilter}
              disabled={!data.can_see_all_tracks}
              onChange={(e) => selectTrack(e.target.value)}
            >
              <option value="">All Service Types</option>
              {allowedCategoryCards.map((c) => (
                <option key={c.key} value={c.key}>{c.label}</option>
              ))}
            </select>
          </div>

          <div className="col-sm-6 col-lg-4 d-flex gap-2">
            <select
              className="form-select"
              value={maintenanceFilter}
              onChange={(e) => setMaintenanceFilter(e.target.value)}
            >
              <option value="">All Maintenance Statuses</option>
              <option value="active">Active Maintenance</option>
              <option value="expiring_soon">Expiring Within 30 Days</option>
              <option value="expired">Expired Maintenance</option>
              <option value="paused">Paused</option>
              <option value="inactive">Inactive</option>
              <option value="no_plan">No AMC Plan</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="text-center text-secondary py-5">Loading existing client records...</div>
        ) : visibleProjects.length === 0 ? (
          <div className="text-center text-secondary py-5">
            <i className="bi bi-person-badge fs-1 d-block mb-2" />
            <div className="fw-semibold">No completed client projects match your filter</div>
            <div className="small">
              Projects submitted by developers or added as existing clients appear here with full maintenance tracking.
            </div>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Client &amp; Business</th>
                  <th>Service &amp; Project</th>
                  <th>{canViewPricing ? 'Maintenance Plan & Fee' : 'Maintenance Plan'}</th>
                  <th>Maintenance Valid Until</th>
                  <th>Support &amp; Engineer</th>
                  <th className="text-end">Action</th>
                </tr>
              </thead>
              <tbody>
                {visibleProjects.map((p) => {
                  const tm = ALL_TRACK_META[p.service_track] || TRACK_META.web_developer;
                  const catCard = EXISTING_CATEGORY_CARDS.find((c) => c.key === p.service_track);
                  const expBadge = getMaintenanceExpiryBadge(p);
                  const dbadge = DELIVERY_BADGE[p.delivery_status] || DELIVERY_BADGE.completed;
                  return (
                    <tr key={p.id}>
                      <td>
                        <div className="fw-bold">{p.client_name}</div>
                        <div className="small fw-semibold text-secondary">{p.business_name}</div>
                        <div className="text-secondary" style={{ fontSize: '.76rem' }}>
                          {p.client_phone || '-'}
                          {p.client_email ? ` · ${p.client_email}` : ''}
                        </div>
                      </td>

                      <td>
                        <div className="d-flex flex-wrap align-items-center gap-1 mb-1">
                          <span className={`badge bg-${tm.color}-subtle text-${tm.color}`}>
                            <i className={`bi ${tm.icon} me-1`} />
                            {catCard?.shortLabel || tm.shortLabel}
                          </span>
                          <span className={`badge ${dbadge.cls}`}>{dbadge.label}</span>
                        </div>
                        <div className="fw-semibold small">{p.project_title}</div>
                        <div className="d-flex flex-wrap align-items-center gap-2 small text-secondary">
                          <span>{p.project_code}</span>
                          {p.live_url && (
                            <a href={p.live_url} target="_blank" rel="noreferrer" className="text-primary text-decoration-none">
                              <i className="bi bi-box-arrow-up-right me-1" />Live URL
                            </a>
                          )}
                        </div>
                      </td>

                      <td className="small">
                        <div className="fw-semibold">{planLabel(p.maintenance_plan)}</div>
                        {canViewPricing && (
                          <>
                            <div className="text-primary fw-bold">
                              {p.maintenance_amount ? `${formatInr(p.maintenance_amount)}` : 'Fee not set'}
                            </div>
                            {p.resolved_confirmed_amount && (
                              <div className="text-secondary" style={{ fontSize: '.74rem' }}>
                                Build Value: {formatInr(p.resolved_confirmed_amount)}
                              </div>
                            )}
                          </>
                        )}
                      </td>

                      <td className="small">
                        <div className="d-flex align-items-center gap-2 mb-1">
                          <span className={`badge ${expBadge.cls}`}>{expBadge.label}</span>
                          <span className="fw-semibold text-secondary">{expBadge.detail}</span>
                        </div>
                        <div>
                          <span className="text-secondary">Start:</span>{' '}
                          <strong>{formatDateShort(p.maintenance_start_date)}</strong>
                        </div>
                        <div>
                          <span className="text-secondary">Valid Till:</span>{' '}
                          <strong className={p.maintenance_expiry_state === 'expired' ? 'text-danger' : ''}>
                            {formatDateShort(p.maintenance_renewal_date)}
                          </strong>
                        </div>
                      </td>

                      <td className="small">
                        <div className="fw-semibold">{p.developer_name || 'Unassigned'}</div>
                        <div className="d-flex flex-wrap gap-2 mt-1">
                          <span className={`badge ${Number(p.open_tickets) > 0 ? 'bg-warning-subtle text-warning' : 'bg-light text-secondary border'}`}>
                            {p.open_tickets || 0} open tickets
                          </span>
                          <span className="badge bg-light text-secondary border">
                            {p.environments_count || 0} assets
                          </span>
                        </div>
                      </td>

                      <td className="text-end">
                        <Link
                          to={`/existing-clients/${p.id}`}
                          className="btn btn-sm btn-primary fw-semibold"
                        >
                          <i className="bi bi-sliders me-1" />
                          Manage Details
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
