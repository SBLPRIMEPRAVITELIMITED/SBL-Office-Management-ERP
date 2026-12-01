import React, { useEffect, useRef, useState } from 'react';
import Chart from 'chart.js/auto';
import { Link, useSearchParams } from 'react-router-dom';
import { apiFetch, formatInr, getCachedApi } from '../api/client.js';
import Layout from '../components/Layout.jsx';
import { ALL_TRACK_META, DELIVERY_BADGE, TRACK_META } from '../config/developerTracks.js';
import { resolveDsaAppUrl } from '../config/dsaLoans.js';
import { formatDateShort, getMaintenanceExpiryBadge } from '../config/maintenanceHelpers.js';

const STAGE_TABS = [
  { key: 'all', label: 'All Stages (Systematic View)', icon: 'bi-diagram-3' },
  { key: 'interested', label: 'Interested Leads', icon: 'bi-fire' },
  { key: 'confirmed', label: 'Confirmed Clients', icon: 'bi-person-check' },
  { key: 'dev_pending', label: 'Developers Pending', icon: 'bi-code-square' },
  { key: 'mgr_pending', label: 'Manager Pending Money', icon: 'bi-cash-coin' },
  { key: 'maintenance', label: 'Delivered & Maintenance', icon: 'bi-shield-check' },
  { key: 'startup', label: 'Startup Builds, Expenses & Buyers', icon: 'bi-rocket-takeoff-fill' },
  { key: 'dsa_loans', label: 'DSA Loan Operations & Commissions', icon: 'bi-bank2' },
];

const EMPTY_CEO_DATA = {
  stats: {},
  division_breakdown: [],
  recent_projects: [],
  interested_leads_list: [],
  confirmed_clients_list: [],
  developers_pending_list: [],
  manager_pending_deals_list: [],
  completed_maintenance_list: [],
  startup_overview: { stats: {}, products: [], internal_projects: [], confirmed_clients: [] },
  dsa_loan_overview: { stats: {}, cases: [] },
};

export default function CeoDashboardPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCached = getCachedApi('/ceo/dashboard');
  const [data, setData] = useState(initialCached || EMPTY_CEO_DATA);
  const [stageTab, setStageTab] = useState(searchParams.get('stage') || 'all');
  const [loading, setLoading] = useState(!initialCached);
  const hasLoadedRef = useRef(Boolean(initialCached));
  const [approvingId, setApprovingId] = useState(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const channelRef = useRef(null);
  const divisionRef = useRef(null);

  const loadCeo = () => {
    const cached = getCachedApi('/ceo/dashboard');
    if (cached) {
      setData(cached);
      setLoading(false);
    } else if (!hasLoadedRef.current) {
      setLoading(true);
    }
    return apiFetch('/ceo/dashboard')
      .then((res) => {
        hasLoadedRef.current = true;
        setData(res);
      })
      .catch((e) => setErr(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadCeo();
  }, []);

  useEffect(() => {
    const paramStage = searchParams.get('stage');
    if (paramStage && paramStage !== stageTab) setStageTab(paramStage);
  }, [searchParams]);

  const handleApproveStartupBuild = async (itProject) => {
    setApprovingId(itProject.id);
    setMsg('');
    setErr('');
    try {
      const res = await apiFetch(`/ceo/startup-projects/${itProject.id}/approve`, {
        method: 'POST',
        body: { ceo_review_notes: 'CEO approved internal build — Startup Maintenance Checking Active' },
      });
      setMsg(res.message);
      await loadCeo();
    } catch (e) {
      setErr(e.message);
    } finally {
      setApprovingId(null);
    }
  };

  useEffect(() => {
    if (!channelRef.current || !divisionRef.current) return;
    const s = data.stats || {};
    const c1 = new Chart(channelRef.current, {
      type: 'doughnut',
      data: {
        labels: ['WhatsApp', 'Facebook', 'Instagram', 'Google Ads', 'Website'],
        datasets: [{
          data: [s.whatsapp_leads || 0, s.facebook_leads || 0, s.instagram_leads || 0, s.google_leads || 0, s.website_leads || 0],
          backgroundColor: ['#198754', '#0d6efd', '#d63384', '#ffc107', '#6c757d'],
        }],
      },
    });
    const c2 = new Chart(divisionRef.current, {
      type: 'bar',
      data: {
        labels: (data.division_breakdown || []).map((d) => d.name),
        datasets: [{ label: 'Total Leads', data: (data.division_breakdown || []).map((d) => Number(d.leads_count || 0)), backgroundColor: '#0d6efd' }],
      },
    });
    return () => { c1.destroy(); c2.destroy(); };
  }, [data]);

  const s = data.stats || {};
  const interestedList = data.interested_leads_list || [];
  const confirmedList = data.confirmed_clients_list || [];
  const devPendingList = data.developers_pending_list || [];
  const mgrPendingList = data.manager_pending_deals_list || [];
  const maintList = data.completed_maintenance_list || [];

  const startupInternalList = data.startup_overview?.internal_projects || [];
  const startupClientsList = data.startup_overview?.confirmed_clients || [];
  const dsaLoanCasesList = data.dsa_loan_overview?.cases || [];

  const stageCounts = {
    all: interestedList.length + confirmedList.length + devPendingList.length + mgrPendingList.length + maintList.length,
    interested: interestedList.length,
    confirmed: confirmedList.length,
    dev_pending: devPendingList.length,
    mgr_pending: mgrPendingList.length,
    maintenance: maintList.length,
    startup: startupInternalList.length + startupClientsList.length,
    dsa_loans: dsaLoanCasesList.length,
  };

  const showSection = (key) => stageTab === 'all' || stageTab === key;

  return (
    <Layout title="CEO Command Center — Systematic A-to-Z Pipeline">
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
        <div>
          <span className="badge bg-dark-subtle text-dark mb-1">CEO COMMAND CENTER · FULL PIPELINE VISIBILITY</span>
          <h3 className="fw-bold mb-1">End-to-End Business Operations &amp; Pending Trackers</h3>
          <p className="text-secondary small mb-0">
            Track Today &amp; Total Leads &rarr; Interested &amp; Client Confirmation Leads &rarr; Developers Pending Projects &rarr; Manager Pending Money Deals &rarr; Active Maintenance &amp; Startup Portfolio.
          </p>
        </div>
        <div className="d-flex flex-wrap gap-1">
          <Link to="/marketing" className="btn btn-sm btn-outline-primary">Marketing</Link>
          <Link to="/sales" className="btn btn-sm btn-outline-dark">Sales</Link>
          <Link to="/it-developers" className="btn btn-sm btn-outline-info">Developers</Link>
          <Link to="/manager" className="btn btn-sm btn-outline-success">Manager</Link>
          <Link to="/existing-clients" className="btn btn-sm btn-outline-warning">Maintenance</Link>
          <Link to="/startup-products" className="btn btn-sm btn-outline-primary">Startup Products</Link>
          <Link to="/startup-product-maintenance" className="btn btn-sm btn-outline-danger">Product Clients Maint.</Link>
          <a
            href={resolveDsaAppUrl(data?.dsa_app_url)}
            target="_blank"
            rel="noreferrer"
            className="btn btn-sm btn-danger fw-semibold"
          >
            <i className="bi bi-box-arrow-up-right me-1" /> Separate Zippy DSA App
          </a>
          <Link to="/accountant" className="btn btn-sm btn-outline-danger">Accountant</Link>
        </div>
      </div>

      {msg && <div className="alert alert-success py-2">{msg}</div>}
      {err && <div className="alert alert-danger py-2">{err}</div>}

      {/* Systematic Stage Tracker Strip */}
      <div className="row g-3 mb-4">
        <div className="col-6 col-md-4 col-xl-2">
          <div className="zippy-card bg-body p-3 h-100 border-primary">
            <div className="small text-secondary fw-semibold">1. Today / Total Leads</div>
            <div className="fs-4 fw-bold text-primary">
              {s.today_leads || 0} <span className="fs-6 text-secondary fw-normal">/ {s.total_leads || 0}</span>
            </div>
            <div className="text-secondary" style={{ fontSize: '.72rem' }}>
              Conv Rate: <strong>{s.conversion_rate || 0}%</strong>
            </div>
          </div>
        </div>

        <div className="col-6 col-md-4 col-xl-2">
          <button
            type="button"
            onClick={() => setStageTab(stageTab === 'interested' ? 'all' : 'interested')}
            className={`w-100 text-start zippy-card bg-body p-3 h-100 border-2 ${stageTab === 'interested' ? 'border-info shadow-sm' : ''}`}
          >
            <div className="small text-secondary fw-semibold">2. Interested Leads</div>
            <div className="fs-4 fw-bold text-info">{s.interested_leads || 0}</div>
            <div className="text-secondary" style={{ fontSize: '.72rem' }}>In Sales / Negotiation</div>
          </button>
        </div>

        <div className="col-6 col-md-4 col-xl-2">
          <button
            type="button"
            onClick={() => setStageTab(stageTab === 'confirmed' ? 'all' : 'confirmed')}
            className={`w-100 text-start zippy-card bg-body p-3 h-100 border-2 ${stageTab === 'confirmed' ? 'border-success shadow-sm' : ''}`}
          >
            <div className="small text-secondary fw-semibold">3. Confirmed Clients</div>
            <div className="fs-4 fw-bold text-success">{s.confirmed_clients ?? s.projects_won ?? 0}</div>
            <div className="text-secondary" style={{ fontSize: '.72rem' }}>
              Won / Lost: {s.projects_won || 0} / {s.projects_lost || 0}
            </div>
          </button>
        </div>

        <div className="col-6 col-md-4 col-xl-2">
          <button
            type="button"
            onClick={() => setStageTab(stageTab === 'dev_pending' ? 'all' : 'dev_pending')}
            className={`w-100 text-start zippy-card bg-body p-3 h-100 border-2 ${stageTab === 'dev_pending' ? 'border-warning shadow-sm' : ''}`}
          >
            <div className="small text-secondary fw-semibold">4. Developers Pending</div>
            <div className="fs-4 fw-bold text-warning">{s.developers_pending_projects || 0}</div>
            <div className="text-secondary" style={{ fontSize: '.72rem' }}>
              W:{s.developers_pending_web || 0} · A:{s.developers_pending_app || 0} · AI:{s.developers_pending_ai || 0} · SP:{s.developers_pending_startup || 0}
            </div>
          </button>
        </div>

        <div className="col-6 col-md-4 col-xl-2">
          <button
            type="button"
            onClick={() => setStageTab(stageTab === 'mgr_pending' ? 'all' : 'mgr_pending')}
            className={`w-100 text-start zippy-card bg-body p-3 h-100 border-2 ${stageTab === 'mgr_pending' ? 'border-danger shadow-sm' : ''}`}
          >
            <div className="small text-secondary fw-semibold">5. Manager Money Due</div>
            <div className="fs-4 fw-bold text-danger">{s.manager_pending_deals_count || 0}</div>
            <div className="text-secondary" style={{ fontSize: '.72rem' }}>
              {s.manager_pending_ready_to_close || 0} Dev Submitted Ready
            </div>
          </button>
        </div>

        <div className="col-6 col-md-4 col-xl-2">
          <button
            type="button"
            onClick={() => setStageTab(stageTab === 'maintenance' ? 'all' : 'maintenance')}
            className={`w-100 text-start zippy-card bg-body p-3 h-100 border-2 ${stageTab === 'maintenance' ? 'border-dark shadow-sm' : ''}`}
          >
            <div className="small text-secondary fw-semibold">6. Delivered &amp; AMC</div>
            <div className="fs-4 fw-bold text-body">{s.completed_and_maintenance_count || 0}</div>
            <div className="text-secondary" style={{ fontSize: '.72rem' }}>Total Dev Handovers: {s.confirmed_to_dev || 0}</div>
          </button>
        </div>
      </div>

      {/* Executive Revenue & Balance Strip */}
      <div className="row g-3 mb-4">
        <div className="col-6 col-lg-3">
          <div className="zippy-card bg-body p-3">
            <div className="small text-secondary">Expected Pipeline Value</div>
            <div className="fs-4 fw-bold text-primary">{formatInr(s.expected_revenue)}</div>
            <div className="text-secondary" style={{ fontSize: '.72rem' }}>Ad Spend: {formatInr(s.marketing_expenses)}</div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="zippy-card bg-body p-3 border-success">
            <div className="small text-secondary">Confirmed Client Deals Value</div>
            <div className="fs-4 fw-bold text-success">{formatInr(s.confirmed_revenue)}</div>
            <div className="text-secondary" style={{ fontSize: '.72rem' }}>Collected: {formatInr(s.collected_revenue)}</div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="zippy-card bg-body p-3 border-danger">
            <div className="small text-secondary">Manager Pending Deal Money</div>
            <div className="fs-4 fw-bold text-danger">{formatInr(s.manager_pending_balance_amount)}</div>
            <div className="text-secondary" style={{ fontSize: '.72rem' }}>{s.manager_pending_deals_count || 0} Open Deals</div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="zippy-card bg-body p-3">
            <div className="small text-secondary">Net Remaining (Accountant)</div>
            <div className={`fs-4 fw-bold ${(s.net_remaining_balance || 0) >= 0 ? 'text-primary' : 'text-danger'}`}>
              {formatInr(s.net_remaining_balance)}
            </div>
            <div className="text-secondary" style={{ fontSize: '.72rem' }}>After {formatInr(s.office_expenses)} Office Spend</div>
          </div>
        </div>
      </div>

      {/* Stage Filter Navigation Pills */}
      <div className="d-flex flex-wrap gap-2 mb-4">
        {STAGE_TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setStageTab(t.key)}
            className={`btn btn-sm ${stageTab === t.key ? 'btn-dark fw-semibold' : 'btn-outline-secondary'}`}
          >
            <i className={`bi ${t.icon} me-1`} />
            {t.label}
            {t.key !== 'all' && <span className="badge bg-light text-dark ms-2">{stageCounts[t.key]}</span>}
          </button>
        ))}
      </div>

      {loading && <div className="text-center text-secondary py-3">Loading live pipeline stages...</div>}

      {/* STAGE 2: Interested Leads */}
      {showSection('interested') && (
        <div className="zippy-card bg-body p-4 mb-4">
          <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
            <div>
              <h5 className="fw-bold mb-0">
                <i className="bi bi-fire text-info me-2" />
                Stage 2 — Interested &amp; Negotiation Leads ({interestedList.length})
              </h5>
              <div className="small text-secondary">Customers interested from Marketing / Calling SLA ready for Sales confirmation.</div>
            </div>
            <Link to="/sales" className="btn btn-sm btn-outline-info">Open Sales Pipeline</Link>
          </div>
          {interestedList.length === 0 ? (
            <div className="text-center text-secondary py-3 small">No interested leads waiting in Sales right now.</div>
          ) : (
            <div className="table-responsive">
              <table className="table table-sm table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr><th>Lead</th><th>Customer &amp; Phone</th><th>Project Role</th><th>Source / Campaign</th><th>Expected Budget</th><th>Stage</th><th>Team</th><th /></tr>
                </thead>
                <tbody>
                  {interestedList.map((l) => {
                    const tm = l.resolved_service_track ? ALL_TRACK_META[l.resolved_service_track] : null;
                    return (
                      <tr key={l.id}>
                        <td className="fw-semibold">{l.lead_code}</td>
                        <td className="small"><div className="fw-semibold">{l.customer_name}</div><div className="text-secondary">{l.phone_e164}</div></td>
                        <td>{tm ? <span className={`badge bg-${tm.color}-subtle text-${tm.color}`}>{tm.shortLabel}</span> : <span className="text-secondary small">General</span>}</td>
                        <td className="small">{l.source_name || '-'}{l.campaign_name ? ` · ${l.campaign_name}` : ''}</td>
                        <td className="small fw-semibold">{l.expected_budget_amount ? formatInr(l.expected_budget_amount) : (l.expected_budget_range || '-')}</td>
                        <td><span className="badge bg-info-subtle text-info">{String(l.lead_status).replace(/_/g, ' ').toUpperCase()}</span></td>
                        <td className="small">{l.sales_exec_name || l.telecaller_name || '-'}</td>
                        <td className="text-end"><Link to={`/sales/leads/${l.id}`} className="btn btn-sm btn-outline-primary">Open</Link></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* STAGE 3: Client Confirmation Leads */}
      {showSection('confirmed') && (
        <div className="zippy-card bg-body p-4 mb-4">
          <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
            <div>
              <h5 className="fw-bold mb-0">
                <i className="bi bi-person-check-fill text-success me-2" />
                Stage 3 — Client Confirmation Leads ({confirmedList.length})
              </h5>
              <div className="small text-secondary">Confirmed deals handed over from Sales with value, paid amount, and developer progress.</div>
            </div>
            <Link to="/sales/confirm-clients" className="btn btn-sm btn-outline-success">Open Confirm Clients</Link>
          </div>
          {confirmedList.length === 0 ? (
            <div className="text-center text-secondary py-3 small">No confirmed client deals yet.</div>
          ) : (
            <div className="table-responsive">
              <table className="table table-sm table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr><th>Code</th><th>Business / Customer</th><th>Project</th><th>Role</th><th>Confirmed Value</th><th>Paid / Due</th><th>Dev Status</th></tr>
                </thead>
                <tbody>
                  {confirmedList.map((p) => {
                    const tm = p.resolved_service_track ? ALL_TRACK_META[p.resolved_service_track] : null;
                    const dbadge = p.it_delivery_status ? DELIVERY_BADGE[p.it_delivery_status] : null;
                    return (
                      <tr key={p.id}>
                        <td className="fw-bold small">{p.project_code}</td>
                        <td className="small">
                          <div className="fw-semibold">{p.business_name && p.customer_name && p.business_name !== p.customer_name ? `${p.business_name} (${p.customer_name})` : (p.business_name || p.customer_name)}</div>
                          <div className="text-secondary">{p.division_name || '-'}</div>
                        </td>
                        <td className="small">{p.project_name}</td>
                        <td>{tm ? <span className={`badge bg-${tm.color}-subtle text-${tm.color}`}>{tm.shortLabel}</span> : <span className="text-secondary small">Non-IT</span>}</td>
                        <td className="fw-bold text-success small">{formatInr(p.confirmed_amount)}</td>
                        <td className="small">
                          <span className="text-success">{formatInr(p.paid_amount)}</span>
                          {p.balance_amount > 0 && <div className="text-danger fw-semibold">Due: {formatInr(p.balance_amount)}</div>}
                        </td>
                        <td>{dbadge ? <span className={`badge ${dbadge.cls}`}>{dbadge.label}</span> : <span className="badge bg-secondary-subtle text-secondary">Pending</span>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* STAGE 4 & 5 Side-by-Side or Stacked: Developers Pending Projects + Manager Pending Money Deals */}
      {showSection('dev_pending') && (
        <div className="zippy-card bg-body p-4 mb-4 border-warning">
          <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
            <div>
              <h5 className="fw-bold mb-0">
                <i className="bi bi-code-square text-warning me-2" />
                Stage 4 — Developers Pending / Balance Projects ({devPendingList.length})
              </h5>
              <div className="small text-secondary">Confirmed projects currently queued or in active build across Web, App &amp; AI Agent developers.</div>
            </div>
            <Link to="/it-developers" className="btn btn-sm btn-outline-warning">Open Developers Hub</Link>
          </div>
          {devPendingList.length === 0 ? (
            <div className="text-center text-secondary py-3 small">All confirmed developer projects have been completed and delivered.</div>
          ) : (
            <div className="table-responsive">
              <table className="table table-sm table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr><th>Code</th><th>Business &amp; Project</th><th>Developer Role</th><th>Assigned Dev</th><th>Stage</th><th>Milestones</th><th /></tr>
                </thead>
                <tbody>
                  {devPendingList.map((p) => {
                    const tm = ALL_TRACK_META[p.service_track] || TRACK_META.web_developer;
                    const dbadge = DELIVERY_BADGE[p.delivery_status] || DELIVERY_BADGE.confirmed_pending_start;
                    const pct = p.milestones_total > 0 ? Math.round((p.milestones_done / p.milestones_total) * 100) : 0;
                    return (
                      <tr key={p.id}>
                        <td className="fw-bold small">{p.project_code}</td>
                        <td className="small"><div className="fw-semibold">{p.business_name}</div><div className="text-secondary">{p.project_title}</div></td>
                        <td><span className={`badge bg-${tm.color}-subtle text-${tm.color}`}>{tm.shortLabel}</span></td>
                        <td className="small">{p.developer_name || 'Track Queue'}</td>
                        <td><span className={`badge ${dbadge.cls}`}>{dbadge.label}</span></td>
                        <td className="small" style={{ minWidth: '120px' }}>
                          {p.milestones_total > 0 ? `${p.milestones_done}/${p.milestones_total} (${pct}%)` : 'No milestones'}
                        </td>
                        <td className="text-end"><Link to={`/it-developers/projects/${p.id}`} className="btn btn-sm btn-outline-primary">Inspect</Link></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {showSection('mgr_pending') && (
        <div className="zippy-card bg-body p-4 mb-4 border-danger">
          <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
            <div>
              <h5 className="fw-bold mb-0">
                <i className="bi bi-cash-coin text-danger me-2" />
                Stage 5 — Manager Pending Money Deals ({mgrPendingList.length})
              </h5>
              <div className="small text-secondary">
                Deals awaiting final payment collection &amp; closure on Manager Dashboard (Total Balance Due: <strong className="text-danger">{formatInr(s.manager_pending_balance_amount)}</strong>).
              </div>
            </div>
            <Link to="/manager" className="btn btn-sm btn-success fw-semibold">Open Manager Dashboard</Link>
          </div>
          {mgrPendingList.length === 0 ? (
            <div className="text-center text-secondary py-3 small">No pending money deals — all confirmed deals have been collected and closed!</div>
          ) : (
            <div className="table-responsive">
              <table className="table table-sm table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr><th>Code</th><th>Client &amp; Project</th><th>Role</th><th>Work Status</th><th>Deal Value</th><th>Paid</th><th>Balance Due</th><th /></tr>
                </thead>
                <tbody>
                  {mgrPendingList.map((d) => {
                    const tm = d.service_track ? ALL_TRACK_META[d.service_track] : null;
                    return (
                      <tr key={`${d.kind}_${d.id}`}>
                        <td className="fw-bold small">{d.project_code}</td>
                        <td className="small"><div className="fw-semibold">{d.customer_name}</div><div className="text-secondary">{d.project_name}</div></td>
                        <td>{tm ? <span className={`badge bg-${tm.color}-subtle text-${tm.color}`}>{tm.shortLabel}</span> : <span className="text-secondary small">Non-IT</span>}</td>
                        <td>
                          {d.submitted_for_closure ? (
                            <span className="badge bg-warning text-dark">Dev Submitted · Close Now</span>
                          ) : (
                            <span className="badge bg-info-subtle text-info">In Development Queue</span>
                          )}
                        </td>
                        <td className="small">{formatInr(d.deal_amount)}</td>
                        <td className="small text-success">{formatInr(d.paid_amount)}</td>
                        <td className="fw-bold text-danger small">{formatInr(d.balance_amount)}</td>
                        <td className="text-end"><Link to="/manager" className="btn btn-sm btn-outline-success">Close Deal</Link></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* STAGE 6: Delivered & Active Maintenance */}
      {showSection('maintenance') && (
        <div className="zippy-card bg-body p-4 mb-4">
          <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
            <div>
              <h5 className="fw-bold mb-0">
                <i className="bi bi-shield-check text-success me-2" />
                Stage 6 — Completed Client Projects &amp; Maintenance ({maintList.length})
              </h5>
              <div className="small text-secondary">Delivered Websites, Mobile Apps &amp; AI Agent Automations synced to Existing Clients &amp; Maintenance.</div>
            </div>
            <Link to="/existing-clients" className="btn btn-sm btn-outline-dark">Open Maintenance Portal</Link>
          </div>
          {maintList.length === 0 ? (
            <div className="text-center text-secondary py-3 small">No delivered/maintenance projects yet.</div>
          ) : (
            <div className="table-responsive">
              <table className="table table-sm table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr><th>Code</th><th>Client &amp; Business</th><th>Category</th><th>AMC Plan &amp; Fee</th><th>Valid Until</th><th>Status</th><th /></tr>
                </thead>
                <tbody>
                  {maintList.map((p) => {
                    const tm = ALL_TRACK_META[p.service_track] || TRACK_META.web_developer;
                    const expBadge = getMaintenanceExpiryBadge(p);
                    return (
                      <tr key={p.id}>
                        <td className="fw-bold small">{p.project_code}</td>
                        <td className="small"><div className="fw-semibold">{p.client_name}</div><div className="text-secondary">{p.business_name} — {p.project_title}</div></td>
                        <td><span className={`badge bg-${tm.color}-subtle text-${tm.color}`}>{tm.shortLabel}</span></td>
                        <td className="small">{String(p.maintenance_plan || 'none').toUpperCase()}{p.maintenance_amount ? ` · ${formatInr(p.maintenance_amount)}` : ''}</td>
                        <td className="small">{formatDateShort(p.maintenance_renewal_date)}</td>
                        <td><span className={`badge ${expBadge.cls}`}>{expBadge.label}</span></td>
                        <td className="text-end"><Link to={`/existing-clients/${p.id}`} className="btn btn-sm btn-outline-primary">Manage</Link></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* STAGE 7: Startup Ideas, Internal Zippy Pvt Ltd Builds (Expenses Checked by Manager) & Confirmed Buyers */}
      {showSection('startup') && (
        <div className="zippy-card bg-body p-4 mb-4 border border-danger-subtle">
          <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
            <div>
              <h5 className="fw-bold mb-0">
                <i className="bi bi-rocket-takeoff-fill text-danger me-2" />
                Stage 7 — Startup Ideas, Zippy Pvt Ltd Internal Builds &amp; Confirmed Buyers
              </h5>
              <div className="small text-secondary">
                Review Manager-checked internal build expenses, approve to enable Startup Maintenance Checking, and monitor Startup Product Confirm Clients.
              </div>
            </div>
            <div className="d-flex gap-2">
              <Link to="/startup-products" className="btn btn-sm btn-outline-primary">Startup Ideas Portal</Link>
              <Link to="/startup-product-maintenance" className="btn btn-sm btn-outline-danger">Product Clients Maint.</Link>
            </div>
          </div>

          <div className="row g-2 mb-3">
            <div className="col-6 col-md-3">
              <div className="p-2 rounded-3 bg-body-tertiary">
                <div className="small text-secondary">Internal Builds Pending CEO</div>
                <div className="fs-5 fw-bold text-danger">{data.startup_overview?.stats?.awaiting_ceo_check || 0}</div>
              </div>
            </div>
            <div className="col-6 col-md-3">
              <div className="p-2 rounded-3 bg-body-tertiary">
                <div className="small text-secondary">Total Build Expenses</div>
                <div className="fs-5 fw-bold text-warning">{formatInr(data.startup_overview?.stats?.total_internal_expense || 0)}</div>
              </div>
            </div>
            <div className="col-6 col-md-3">
              <div className="p-2 rounded-3 bg-body-tertiary">
                <div className="small text-secondary">Product Confirm Clients</div>
                <div className="fs-5 fw-bold text-primary">{data.startup_overview?.stats?.confirmed_clients_count || 0}</div>
              </div>
            </div>
            <div className="col-6 col-md-3">
              <div className="p-2 rounded-3 bg-body-tertiary">
                <div className="small text-secondary">Product Sales Revenue</div>
                <div className="fs-5 fw-bold text-success">{formatInr(data.startup_overview?.stats?.startup_sales_revenue || 0)}</div>
              </div>
            </div>
          </div>

          <h6 className="fw-bold mb-2">Zippy Enterprises Pvt Ltd — Internal Projects ({(data.startup_overview?.internal_projects || []).length})</h6>
          {(data.startup_overview?.internal_projects || []).length === 0 ? (
            <div className="text-secondary small mb-3">No internal Zippy startup builds sent from Startup Portal yet.</div>
          ) : (
            <div className="table-responsive mb-4">
              <table className="table table-sm table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr><th>Code</th><th>Company Asset / Project</th><th>Developer</th><th>Manager Build Expense</th><th>CEO Review</th><th className="text-end">Action</th></tr>
                </thead>
                <tbody>
                  {(data.startup_overview?.internal_projects || []).map((ip) => (
                    <tr key={ip.id}>
                      <td className="fw-bold small">{ip.project_code}</td>
                      <td className="small">
                        <div className="fw-semibold">{ip.project_title}</div>
                        {ip.live_url && <a href={ip.live_url} target="_blank" rel="noreferrer">{ip.live_url}</a>}
                      </td>
                      <td className="small">{ip.developer_name || 'Developer Queue'}</td>
                      <td className="small">
                        <strong className="text-danger">{formatInr(ip.internal_expense_amount || 0)}</strong>{' '}
                        <span className={`badge ${ip.manager_expense_status === 'checked' ? 'bg-success-subtle text-success' : 'bg-warning text-dark'}`}>
                          {ip.manager_expense_status === 'checked' ? 'Manager Checked' : 'Pending Manager'}
                        </span>
                        {ip.internal_expense_notes && <div className="text-secondary">{ip.internal_expense_notes}</div>}
                      </td>
                      <td>
                        <span className={`badge ${ip.ceo_review_status === 'approved' ? 'bg-success' : 'bg-primary-subtle text-primary'}`}>
                          {ip.ceo_review_status === 'approved' ? 'Approved · Maint. Checking On' : 'Pending CEO Check'}
                        </span>
                      </td>
                      <td className="text-end">
                        {ip.ceo_review_status !== 'approved' ? (
                          <button
                            type="button"
                            disabled={approvingId === ip.id}
                            onClick={() => handleApproveStartupBuild(ip)}
                            className="btn btn-sm btn-success fw-semibold"
                          >
                            {approvingId === ip.id ? 'Approving...' : 'Approve & Activate Maint. Check'}
                          </button>
                        ) : (
                          <Link to="/startup-products?tab=maintenance_checking" className="btn btn-sm btn-outline-success">
                            Open Maint. Check
                          </Link>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <h6 className="fw-bold mb-2">Confirmed Product Buyers ({(data.startup_overview?.confirmed_clients || []).length})</h6>
          {(data.startup_overview?.confirmed_clients || []).length === 0 ? (
            <div className="text-secondary small">No external Startup Product buyers confirmed by Sales yet.</div>
          ) : (
            <div className="table-responsive">
              <table className="table table-sm table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr><th>Code</th><th>Customer &amp; Contact</th><th>Product</th><th>Confirmed Price</th><th>Sales Exec</th><th>Support Status</th></tr>
                </thead>
                <tbody>
                  {(data.startup_overview?.confirmed_clients || []).slice(0, 15).map((c) => (
                    <tr key={c.id}>
                      <td className="fw-bold small">{c.sale_code}</td>
                      <td className="small"><div className="fw-semibold">{c.buyer_business || c.buyer_name}</div><div className="text-secondary">{c.buyer_phone}</div></td>
                      <td className="small">{c.product_name}</td>
                      <td className="fw-bold text-success small">{formatInr(c.sale_amount)}</td>
                      <td className="small">{c.sold_by_name || '-'}</td>
                      <td><span className="badge bg-success-subtle text-success">{String(c.maintenance_status || 'active').toUpperCase()}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* STAGE 8: Zippy DSA Loan Services Pipeline, Disbursed Volume & Commissions */}
      {showSection('dsa_loans') && (
        <div className="zippy-card bg-body p-4 mb-4 border border-danger">
          <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
            <div>
              <h5 className="fw-bold mb-0">
                <i className="bi bi-bank2 text-danger me-2" />
                Stage 8 — Zippy DSA Loan Sales Executive &amp; Commission Pipeline ({dsaLoanCasesList.length})
              </h5>
              <div className="small text-secondary">
                Sales-confirmed Loan Confirm Clients pushed live to the separate Zippy DSA Software app, plus synced Bank Disbursements &amp; Commissions.
              </div>
            </div>
            <div className="d-flex gap-2">
              <Link to="/sales?track=dsa_loan" className="btn btn-sm btn-outline-danger fw-semibold">Sales DSA Confirmations</Link>
              <a
                href={resolveDsaAppUrl(data?.dsa_app_url)}
                target="_blank"
                rel="noreferrer"
                className="btn btn-sm btn-danger fw-semibold"
              >
                <i className="bi bi-box-arrow-up-right me-1" /> Open Separate Zippy DSA App
              </a>
            </div>
          </div>
          <div className="row g-2 mb-3">
            <div className="col-6 col-md-3">
              <div className="p-2 rounded-3 bg-body-tertiary">
                <div className="small text-secondary">Confirmed Loan Clients</div>
                <div className="fs-5 fw-bold text-danger">{data.dsa_loan_overview?.stats?.confirmed_clients || 0}</div>
              </div>
            </div>
            <div className="col-6 col-md-3">
              <div className="p-2 rounded-3 bg-body-tertiary">
                <div className="small text-secondary">Requested Volume</div>
                <div className="fs-5 fw-bold text-primary">{formatInr(data.dsa_loan_overview?.stats?.requested_volume || 0)}</div>
              </div>
            </div>
            <div className="col-6 col-md-3">
              <div className="p-2 rounded-3 bg-body-tertiary">
                <div className="small text-secondary">Disbursed Volume</div>
                <div className="fs-5 fw-bold text-success">{formatInr(data.dsa_loan_overview?.stats?.disbursed_volume || 0)}</div>
              </div>
            </div>
            <div className="col-6 col-md-3">
              <div className="p-2 rounded-3 bg-body-tertiary">
                <div className="small text-secondary">Commission Received</div>
                <div className="fs-5 fw-bold text-success">{formatInr(data.dsa_loan_overview?.stats?.received_commission || 0)}</div>
              </div>
            </div>
          </div>
          {dsaLoanCasesList.length === 0 ? (
            <div className="text-secondary small">No DSA Loan confirmed clients yet.</div>
          ) : (
            <div className="table-responsive">
              <table className="table table-sm table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr><th>Case</th><th>Customer</th><th>Loan &amp; Requested</th><th>Stage &amp; Bank</th><th>Disbursed</th><th>Commission</th></tr>
                </thead>
                <tbody>
                  {dsaLoanCasesList.slice(0, 15).map((d) => (
                    <tr key={d.id}>
                      <td className="fw-bold small">{d.case_code}</td>
                      <td className="small"><div className="fw-semibold">{d.customer_name}</div><div className="text-secondary">{d.customer_phone}</div></td>
                      <td className="small"><div>{String(d.loan_type).replace(/_/g, ' ')}</div><strong>{formatInr(d.requested_amount)}</strong></td>
                      <td className="small"><div>{String(d.case_status).replace(/_/g, ' ').toUpperCase()}</div><div className="text-secondary">{d.bank_nbfc_partner || '-'}</div></td>
                      <td className="fw-bold text-primary small">{d.disbursed_amount ? formatInr(d.disbursed_amount) : '-'}</td>
                      <td className="fw-bold text-success small">{formatInr(d.net_commission_amount ?? d.dsa_commission_amount ?? 0)} ({String(d.commission_status).toUpperCase()})</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Charts */}
      <div className="row g-4">
        <div className="col-lg-6"><div className="zippy-card bg-body p-4 h-100"><h6 className="fw-bold mb-3">Leads by Acquisition Channel</h6><canvas ref={channelRef} height="180" /></div></div>
        <div className="col-lg-6"><div className="zippy-card bg-body p-4 h-100"><h6 className="fw-bold mb-3">Service Pipeline Breakdown</h6><canvas ref={divisionRef} height="180" /></div></div>
      </div>
    </Layout>
  );
}
