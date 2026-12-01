import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch, formatInr, getCachedApi, prefetchApi } from '../api/client.js';
import Layout from '../components/Layout.jsx';
import { COMPANY_MODULES } from '../config/zippyModules.js';
import { ALL_TRACK_META, TRACK_META, resolveSalesTrackScope } from '../config/developerTracks.js';
import { resolveDsaAppUrl } from '../config/dsaLoans.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function CompanyHomePage() {
  const { user, hasAnyRole } = useAuth();
  const defaultSummary = {
    today_leads: 0,
    calls_due_10m: 0,
    overdue_calls: 0,
    interested_leads: 0,
    confirmed_clients: 0,
    active_projects: 0,
    submitted_pending_closure: 0,
    submitted_total: 0,
    closed_deals_count: 0,
    it_developers: {
      total: 0,
      web: 0,
      app: 0,
      ai_agent: 0,
      confirmed_pending_start: 0,
      in_development: 0,
      open_maintenance: 0,
    },
  };
  const [summary, setSummary] = useState(() => getCachedApi('/home/summary')?.summary || defaultSummary);
  const [dsaAppUrl, setDsaAppUrl] = useState(() => resolveDsaAppUrl(getCachedApi('/home/summary')?.dsa_app_url));

  useEffect(() => {
    apiFetch('/home/summary')
      .then((res) => {
        if (res?.summary) setSummary(res.summary);
        if (res?.dsa_app_url) setDsaAppUrl(resolveDsaAppUrl(res.dsa_app_url));
      })
      .catch(() => {});
  }, []);

  const canAccessMarketing = hasAnyRole([
    'digital_marketing_manager',
    'digital_marketing_employee',
  ]);
  const canAccessSalesRole = hasAnyRole([
    'sales_manager',
    'sales_executive',
    'dsa_loan_officer',
    'web_sales',
    'app_sales',
    'ai_agent_sales',
    'sales_telecaller',
  ]);
  const canAccessItDevelopers = hasAnyRole([
    'developer',
    'web_developer',
    'app_developer',
    'ai_agent_developer',
  ]);
  const canAccessManager = hasAnyRole([
    'manager',
    'sales_manager',
    'finance_employee',
  ]);
  const canAccessExistingClients = hasAnyRole([
    'maintenance_manager',
    'manager',
    'sales_manager',
    'finance_employee',
    'developer',
    'web_developer',
    'app_developer',
    'ai_agent_developer',
  ]);
  const canAccessAccountant = hasAnyRole(['accountant', 'finance_employee']);
  const canAccessStartupProducts = hasAnyRole([
    'digital_marketing_manager',
    'digital_marketing_employee',
    'sales_manager',
    'sales_executive',
    'sales_telecaller',
    'developer',
    'web_developer',
    'app_developer',
    'ai_agent_developer',
    'manager',
    'accountant',
    'finance_employee',
  ]);
  const canAccessCeo = Boolean(user?.isCeo);
  const enabledExtraModules = COMPANY_MODULES.filter((m) => m.enabled && hasAnyRole(m.roles));
  const itStats = summary.it_developers || {
    total: 0,
    web: 0,
    app: 0,
    ai_agent: 0,
    confirmed_pending_start: 0,
    in_development: 0,
    open_maintenance: 0,
  };

  const roleSlugs = (user?.roles || []).map((r) => r.slug);
  let developerPath = '/it-developers';
  let singleTrackMeta = null;
  if (!user?.isCeo && !roleSlugs.includes('developer')) {
    if (roleSlugs.includes('web_developer')) singleTrackMeta = TRACK_META.web_developer;
    else if (roleSlugs.includes('app_developer')) singleTrackMeta = TRACK_META.app_developer;
    else if (roleSlugs.includes('ai_agent_developer')) singleTrackMeta = TRACK_META.ai_agent_developer;
    if (singleTrackMeta) developerPath = singleTrackMeta.route;
  }

  const existingStats = summary.existing_clients || {
    total: 0,
    websites: 0,
    apps: 0,
    ai_agents: 0,
    active_maintenance: 0,
    expiring_soon: 0,
    expired: 0,
  };
  const singleTrackKey = roleSlugs.find((s) =>
    ['web_developer', 'app_developer', 'ai_agent_developer'].includes(s)
  );
  const canAllExisting =
    Boolean(user?.isCeo) ||
    ['developer', 'manager', 'sales_manager', 'finance_employee', 'maintenance_manager'].some((r) =>
      roleSlugs.includes(r)
    );
  const existingClientsPath =
    !canAllExisting && singleTrackKey ? `/existing-clients?track=${singleTrackKey}` : '/existing-clients';

  const mktStats = summary.marketing || { campaigns: 0, total_ad_leads: 0, web_leads: 0, app_leads: 0, ai_agent_leads: 0 };
  const salesStats = summary.sales || { pipeline_leads: 0, web_leads: 0, app_leads: 0, ai_agent_leads: 0, dsa_loan_leads: 0 };
  const salesTrackScope = resolveSalesTrackScope(user);
  const singleSalesMeta =
    !user?.isCeo && salesTrackScope !== null && salesTrackScope.length === 1
      ? ALL_TRACK_META[salesTrackScope[0]] || TRACK_META[salesTrackScope[0]]
      : null;
  const salesHomePath = singleSalesMeta
    ? `/sales?track=${singleSalesMeta.key}`
    : hasAnyRole(['sales_manager', 'sales_executive'])
      ? '/sales'
      : '/telecaller';

  const dsaStats = summary.dsa_loans || {
    confirmed_clients: 0,
    in_processing: 0,
    sanctioned: 0,
    disbursed: 0,
    requested_volume: 0,
    disbursed_volume: 0,
    expected_commission: 0,
    received_commission: 0,
    dsa_loan_leads: 0,
  };
  const canAccessDsaLoans = hasAnyRole([
    'dsa_loan_officer',
    'sales_executive',
    'sales_manager',
    'manager',
    'accountant',
    'finance_employee',
  ]);

  const acctStats = summary.accountant || { client_revenue: 0, office_expenses: 0, net_remaining: 0 };
  const spStats = summary.startup_products || {
    total: 0,
    ideas: 0,
    building: 0,
    selling: 0,
    product_leads: 0,
    sales_count: 0,
    revenue: 0,
    zippy_internal_total: 0,
    ceo_approved: 0,
    maintenance_checking: 0,
  };
  const spMaintStats = summary.startup_client_maintenance || {
    total_customers: 0,
    active_support: 0,
    open_tickets: 0,
  };
  const canAccessStartupClientMaint = hasAnyRole([
    'maintenance_manager',
    'manager',
    'sales_manager',
    'sales_executive',
    'developer',
    'web_developer',
    'app_developer',
    'ai_agent_developer',
  ]);

  const visibleMainCount =
    (canAccessMarketing ? 1 : 0) +
    (canAccessSalesRole ? 1 : 0) +
    (canAccessItDevelopers ? 1 : 0) +
    (canAccessManager ? 1 : 0) +
    (canAccessExistingClients ? 1 : 0) +
    (canAccessStartupProducts ? 1 : 0) +
    (canAccessStartupClientMaint ? 1 : 0) +
    (canAccessDsaLoans ? 1 : 0) +
    (canAccessAccountant ? 1 : 0) +
    (canAccessCeo ? 1 : 0) +
    enabledExtraModules.length;
  const colCls = visibleMainCount === 1 ? 'col-lg-8' : (visibleMainCount === 2 || visibleMainCount === 4) ? 'col-lg-6' : 'col-lg-4';

  return (
    <Layout title="Zippy Enterprises — Company App Home" hideSidebar>
      <div className="container py-4">
        <div className="row g-4">
          {/* Module 1: Separate Digital Marketing & Ad Leads Dashboard */}
          {canAccessMarketing && (
            <div className={colCls}>
              <Link to="/marketing" className="text-decoration-none text-body">
                <div className="zippy-module-box bg-body p-4 h-100 position-relative border-primary border-2">
                  <div className="d-flex justify-content-between align-items-start mb-3">
                    <div
                      className="rounded-4 bg-primary text-white d-flex align-items-center justify-content-center"
                      style={{ width: '56px', height: '56px' }}
                    >
                      <i className="bi bi-megaphone-fill fs-3" />
                    </div>
                    <span className="badge bg-primary-subtle text-primary fs-6">Marketing &amp; Ad Leads</span>
                  </div>
                  <h4 className="fw-bold mb-2">Digital Marketing &amp; Ad Leads</h4>
                  <p className="text-secondary mb-3">
                    Run FB, Instagram, Google Ads &amp; Web campaigns — captured customer leads auto-route into Sales by Project Role.
                  </p>
                  <div className="row g-2 text-center mb-3">
                    <div className="col-3">
                      <div className="p-2 rounded-3 bg-body-tertiary">
                        <div className="fw-bold fs-5 text-primary">{mktStats.campaigns || 0}</div>
                        <div className="text-secondary" style={{ fontSize: '.72rem' }}>Campaigns</div>
                      </div>
                    </div>
                    <div className="col-3">
                      <div className="p-2 rounded-3 bg-body-tertiary">
                        <div className="fw-bold fs-5">{mktStats.total_ad_leads || summary.today_leads || 0}</div>
                        <div className="text-secondary" style={{ fontSize: '.72rem' }}>Ad Leads</div>
                      </div>
                    </div>
                    <div className="col-3">
                      <div className="p-2 rounded-3 bg-body-tertiary">
                        <div className="fw-bold fs-5 text-info">{mktStats.web_leads || 0}</div>
                        <div className="text-secondary" style={{ fontSize: '.72rem' }}>Web Role</div>
                      </div>
                    </div>
                    <div className="col-3">
                      <div className="p-2 rounded-3 bg-body-tertiary">
                        <div className="fw-bold fs-5 text-success">{(mktStats.app_leads || 0) + (mktStats.ai_agent_leads || 0)}</div>
                        <div className="text-secondary" style={{ fontSize: '.72rem' }}>App / AI</div>
                      </div>
                    </div>
                  </div>
                  <div className="d-flex justify-content-between align-items-center pt-2 border-top">
                    <span className="text-primary fw-semibold">
                      Open Digital Marketing &amp; Leads <i className="bi bi-arrow-right" />
                    </span>
                  </div>
                </div>
              </Link>
            </div>
          )}

          {/* Module 2: Separate Sales Role Dashboard */}
          {canAccessSalesRole && (
            <div className={colCls}>
              <Link to={salesHomePath} className="text-decoration-none text-body">
                <div className="zippy-module-box bg-body p-4 h-100 position-relative border-secondary border-2">
                  <div className="d-flex justify-content-between align-items-start mb-3">
                    <div
                      className="rounded-4 bg-dark text-white d-flex align-items-center justify-content-center"
                      style={{ width: '56px', height: '56px' }}
                    >
                      <i className="bi bi-briefcase-fill fs-3" />
                    </div>
                    <span className="badge bg-dark-subtle text-dark fs-6">
                      {singleSalesMeta ? `${singleSalesMeta.shortLabel} Sales` : 'Sales Role'}
                    </span>
                  </div>
                  <h4 className="fw-bold mb-2">
                    {singleSalesMeta ? `${singleSalesMeta.shortLabel} Sales Dashboard` : 'Sales Dashboard & Confirm Clients'}
                  </h4>
                  <p className="text-secondary mb-3">
                    {singleSalesMeta
                      ? `Dedicated Sales workspace showing only ${singleSalesMeta.shortLabel} customer leads, requirements & client confirmations.`
                      : 'Receives Marketing Ad Leads sorted by Project Role — manage 10-Min calls, confirm requirements, Price & Maintenance.'}
                  </p>
                  {singleSalesMeta ? (
                    <div className="row g-2 text-center mb-3">
                      <div className="col-6">
                        <div className="p-2 rounded-3 bg-body-tertiary">
                          <div className={`fw-bold fs-5 text-${singleSalesMeta.color}`}>{salesStats.pipeline_leads || 0}</div>
                          <div className="text-secondary" style={{ fontSize: '.72rem' }}>{singleSalesMeta.shortLabel} Leads</div>
                        </div>
                      </div>
                      <div className="col-6">
                        <div className="p-2 rounded-3 bg-body-tertiary">
                          <div className="fw-bold fs-5 text-success">{summary.confirmed_clients ?? 0}</div>
                          <div className="text-secondary" style={{ fontSize: '.72rem' }}>Confirmed Clients</div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="row g-2 text-center mb-3">
                      <div className="col-3">
                        <div className="p-2 rounded-3 bg-body-tertiary">
                          <div className="fw-bold fs-5">{salesStats.pipeline_leads || 0}</div>
                          <div className="text-secondary" style={{ fontSize: '.72rem' }}>Sales Leads</div>
                        </div>
                      </div>
                      <div className="col-3">
                        <div className="p-2 rounded-3 bg-body-tertiary">
                          <div className="fw-bold fs-5 text-primary">{salesStats.web_leads || 0}</div>
                          <div className="text-secondary" style={{ fontSize: '.72rem' }}>Web Leads</div>
                        </div>
                      </div>
                      <div className="col-3">
                        <div className="p-2 rounded-3 bg-body-tertiary">
                          <div className="fw-bold fs-5 text-success">{salesStats.app_leads || 0}</div>
                          <div className="text-secondary" style={{ fontSize: '.72rem' }}>App Leads</div>
                        </div>
                      </div>
                      <div className="col-3">
                        <div className="p-2 rounded-3 bg-body-tertiary">
                          <div className="fw-bold fs-5 text-info">{salesStats.ai_agent_leads || 0}</div>
                          <div className="text-secondary" style={{ fontSize: '.72rem' }}>AI Agent</div>
                        </div>
                      </div>
                    </div>
                  )}
                  <div className="d-flex justify-content-between align-items-center pt-2 border-top">
                    <span className="text-body fw-semibold">
                      Open Sales Role <i className="bi bi-arrow-right" />
                    </span>
                    <div className="d-flex gap-2">
                      {summary.overdue_calls > 0 && (
                        <span className="badge bg-danger sla-pulse">{summary.overdue_calls} Overdue SLA</span>
                      )}
                      <span className="badge bg-success-subtle text-success">{summary.confirmed_clients ?? 0} Confirmed</span>
                    </div>
                  </div>
                </div>
              </Link>
            </div>
          )}

          {/* Module 2: Developers Dashboard (3 Developer Roles) */}
          {canAccessItDevelopers && (
            <div className={colCls}>
              <Link to={developerPath} className="text-decoration-none text-body">
                <div className="zippy-module-box bg-body p-4 h-100 position-relative border-info border-2">
                  <div className="d-flex justify-content-between align-items-start mb-3">
                    <div
                      className="rounded-4 bg-info text-white d-flex align-items-center justify-content-center"
                      style={{ width: '56px', height: '56px' }}
                    >
                      <i className={`bi ${singleTrackMeta ? singleTrackMeta.icon : 'bi-code-square'} fs-3`} />
                    </div>
                    <span className="badge bg-info-subtle text-info fs-6">
                      {singleTrackMeta ? singleTrackMeta.label : '4 Tracks · Clients Success'}
                    </span>
                  </div>
                  <h4 className="fw-bold mb-2">
                    {singleTrackMeta ? `${singleTrackMeta.label} Dashboard` : 'Developers Dashboard'}
                  </h4>
                  <p className="text-secondary mb-3">
                    {singleTrackMeta
                      ? `${singleTrackMeta.subtitle} — review confirmed client requirements, start project, submit completed work & manage maintenance.`
                      : 'Main Confirmed Clients workspace for Web Developer, App Developer, AI Agent Automation & Startup Products — start projects & submit completed work.'}
                  </p>
                  {singleTrackMeta ? (
                    <div className="row g-2 text-center mb-3">
                      <div className="col-6">
                        <div className="p-2 rounded-3 bg-body-tertiary">
                          <div className="fw-bold fs-5 text-info">
                            {singleTrackMeta.key === 'web_developer'
                              ? itStats.web || 0
                              : singleTrackMeta.key === 'app_developer'
                                ? itStats.app || 0
                                : itStats.ai_agent || 0}
                          </div>
                          <div className="text-secondary" style={{ fontSize: '.72rem' }}>My Track Projects</div>
                        </div>
                      </div>
                      <div className="col-6">
                        <div className="p-2 rounded-3 bg-body-tertiary">
                          <div className="fw-bold fs-5 text-warning">{itStats.open_maintenance || 0}</div>
                          <div className="text-secondary" style={{ fontSize: '.72rem' }}>Open Tickets</div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="row g-2 text-center mb-3">
                      <div className="col-3">
                        <div className="p-2 rounded-3 bg-body-tertiary">
                          <div className="fw-bold fs-5 text-info">{itStats.confirmed_pending_start || 0}</div>
                          <div className="text-secondary" style={{ fontSize: '.72rem' }}>Ready Start</div>
                        </div>
                      </div>
                      <div className="col-3">
                        <div className="p-2 rounded-3 bg-body-tertiary">
                          <div className="fw-bold fs-5 text-primary">{itStats.web || 0}</div>
                          <div className="text-secondary" style={{ fontSize: '.72rem' }}>Web Dev</div>
                        </div>
                      </div>
                      <div className="col-3">
                        <div className="p-2 rounded-3 bg-body-tertiary">
                          <div className="fw-bold fs-5 text-success">{itStats.app || 0}</div>
                          <div className="text-secondary" style={{ fontSize: '.72rem' }}>App Dev</div>
                        </div>
                      </div>
                      <div className="col-3">
                        <div className="p-2 rounded-3 bg-body-tertiary">
                          <div className="fw-bold fs-5 text-warning">{itStats.ai_agent || 0}</div>
                          <div className="text-secondary" style={{ fontSize: '.72rem' }}>AI Agent</div>
                        </div>
                      </div>
                    </div>
                  )}
                  <div className="d-flex justify-content-between align-items-center pt-2 border-top">
                    <span className="text-info fw-semibold">
                      Open {singleTrackMeta ? singleTrackMeta.shortLabel : 'Developers'} Dashboard <i className="bi bi-arrow-right" />
                    </span>
                    <div className="d-flex flex-wrap gap-2">
                      {itStats.open_maintenance > 0 && !singleTrackMeta && (
                        <span className="badge bg-warning text-dark">{itStats.open_maintenance} Tickets</span>
                      )}
                      {!singleTrackMeta && (
                        <span className="badge bg-danger-subtle text-danger">{itStats.startup_product || 0} Startup Apps</span>
                      )}
                      {!singleTrackMeta && (
                        <span className="badge bg-body-secondary text-body">{itStats.total || 0} Confirmed</span>
                      )}
                    </div>
                  </div>
                </div>
              </Link>
            </div>
          )}

          {/* Module 3: Dedicated Manager Dashboard (Separate Box & Role) */}
          {canAccessManager && (
            <div className={colCls}>
              <Link to="/manager" className="text-decoration-none text-body">
                <div className="zippy-module-box bg-body p-4 h-100 position-relative border-success border-2">
                  <div className="d-flex justify-content-between align-items-start mb-3">
                    <div
                      className="rounded-4 bg-success text-white d-flex align-items-center justify-content-center"
                      style={{ width: '56px', height: '56px' }}
                    >
                      <i className="bi bi-cash-coin fs-3" />
                    </div>
                    <span className="badge bg-success-subtle text-success fs-6">Deal Closure · A-to-Z</span>
                  </div>
                  <h4 className="fw-bold mb-2">Manager Dashboard</h4>
                  <p className="text-secondary mb-3">
                    Automatically receives completed client projects submitted by Web, App &amp; AI Agent developers — verify delivery &amp; close deal money.
                  </p>
                  <div className="row g-2 text-center mb-3">
                    <div className="col-3">
                      <div className="p-2 rounded-3 bg-body-tertiary">
                        <div className="fw-bold fs-5 text-warning">{summary.submitted_pending_closure || 0}</div>
                        <div className="text-secondary" style={{ fontSize: '.72rem' }}>Ready Close</div>
                      </div>
                    </div>
                    <div className="col-3">
                      <div className="p-2 rounded-3 bg-body-tertiary">
                        <div className="fw-bold fs-5 text-primary">{summary.submitted_total || 0}</div>
                        <div className="text-secondary" style={{ fontSize: '.72rem' }}>Submitted</div>
                      </div>
                    </div>
                    <div className="col-3">
                      <div className="p-2 rounded-3 bg-body-tertiary">
                        <div className="fw-bold fs-5 text-success">{summary.closed_deals_count || 0}</div>
                        <div className="text-secondary" style={{ fontSize: '.72rem' }}>Deals Closed</div>
                      </div>
                    </div>
                    <div className="col-3">
                      <div className="p-2 rounded-3 bg-body-tertiary">
                        <div className="fw-bold fs-5 text-info">{itStats.in_development || 0}</div>
                        <div className="text-secondary" style={{ fontSize: '.72rem' }}>In Dev</div>
                      </div>
                    </div>
                  </div>
                  <div className="d-flex justify-content-between align-items-center pt-2 border-top">
                    <span className="text-success fw-semibold">
                      Open Manager Dashboard <i className="bi bi-arrow-right" />
                    </span>
                    {(summary.submitted_pending_closure || 0) > 0 && (
                      <span className="badge bg-success">{summary.submitted_pending_closure} Dev Submitted</span>
                    )}
                  </div>
                </div>
              </Link>
            </div>
          )}

          {/* Module 4: Separate Existing Clients & Maintenance Dashboard */}
          {canAccessExistingClients && (
            <div className={colCls}>
              <Link to={existingClientsPath} className="text-decoration-none text-body">
                <div className="zippy-module-box bg-body p-4 h-100 position-relative border-warning border-2">
                  <div className="d-flex justify-content-between align-items-start mb-3">
                    <div
                      className="rounded-4 bg-warning text-dark d-flex align-items-center justify-content-center"
                      style={{ width: '56px', height: '56px' }}
                    >
                      <i className="bi bi-shield-check fs-3" />
                    </div>
                    <span className="badge bg-warning-subtle text-warning fs-6">AMC &amp; Maintenance</span>
                  </div>
                  <h4 className="fw-bold mb-2">Existing Clients &amp; Maintenance</h4>
                  <p className="text-secondary mb-3">
                    Track completed Websites, Mobile Apps, AI Agent Automations &amp; Startup Products with AMC end dates, renewal status &amp; client search.
                  </p>
                  <div className="row g-2 text-center mb-3">
                    <div className="col-3">
                      <div className="p-2 rounded-3 bg-body-tertiary">
                        <div className="fw-bold fs-5 text-primary">{existingStats.websites || 0}</div>
                        <div className="text-secondary" style={{ fontSize: '.72rem' }}>Websites</div>
                      </div>
                    </div>
                    <div className="col-3">
                      <div className="p-2 rounded-3 bg-body-tertiary">
                        <div className="fw-bold fs-5 text-success">{existingStats.apps || 0}</div>
                        <div className="text-secondary" style={{ fontSize: '.72rem' }}>Apps</div>
                      </div>
                    </div>
                    <div className="col-3">
                      <div className="p-2 rounded-3 bg-body-tertiary">
                        <div className="fw-bold fs-5 text-info">{existingStats.ai_agents || 0}</div>
                        <div className="text-secondary" style={{ fontSize: '.72rem' }}>AI Agents</div>
                      </div>
                    </div>
                    <div className="col-3">
                      <div className="p-2 rounded-3 bg-body-tertiary">
                        <div className="fw-bold fs-5 text-warning">{existingStats.active_maintenance || 0}</div>
                        <div className="text-secondary" style={{ fontSize: '.72rem' }}>Active AMC</div>
                      </div>
                    </div>
                  </div>
                  <div className="d-flex justify-content-between align-items-center pt-2 border-top">
                    <span className="text-warning fw-semibold">
                      Open Existing Clients <i className="bi bi-arrow-right" />
                    </span>
                    <div className="d-flex flex-wrap gap-2">
                      {(existingStats.expiring_soon || 0) > 0 && (
                        <span className="badge bg-warning text-dark">{existingStats.expiring_soon} Expiring &lt;30d</span>
                      )}
                      <span className="badge bg-danger-subtle text-danger">{existingStats.startup_products || 0} Startup Apps</span>
                      <span className="badge bg-body-secondary text-body">{existingStats.total || 0} Total</span>
                    </div>
                  </div>
                </div>
              </Link>
            </div>
          )}

          {/* Module 5: IT Software Startup Ideas & Business Products */}
          {canAccessStartupProducts && (
            <div className={colCls}>
              <Link
                to="/startup-products"
                onMouseEnter={() => prefetchApi('/startup-products/dashboard')}
                className="text-decoration-none text-body"
              >
                <div className="zippy-module-box bg-body p-4 h-100 position-relative border-2" style={{ borderColor: '#6f42c1' }}>
                  <div className="d-flex justify-content-between align-items-start mb-3">
                    <div
                      className="rounded-4 text-white d-flex align-items-center justify-content-center"
                      style={{ width: '56px', height: '56px', backgroundColor: '#6f42c1' }}
                    >
                      <i className="bi bi-rocket-takeoff-fill fs-3" />
                    </div>
                    <span className="badge fs-6 text-white" style={{ backgroundColor: '#6f42c1' }}>
                      Own Sites, Apps &amp; Ideas
                    </span>
                  </div>
                  <h4 className="fw-bold mb-2">IT Software Startup Ideas &amp; Products</h4>
                  <p className="text-secondary mb-3">
                    Manage our own company websites, IT startup ideas &amp; business apps for ourselves, promote via Digital Marketing &amp; sell licenses.
                  </p>
                  <div className="row g-2 text-center mb-3">
                    <div className="col-3">
                      <div className="p-2 rounded-3 bg-body-tertiary">
                        <div className="fw-bold fs-5" style={{ color: '#6f42c1' }}>{spStats.total || 0}</div>
                        <div className="text-secondary" style={{ fontSize: '.72rem' }}>Products</div>
                      </div>
                    </div>
                    <div className="col-3">
                      <div className="p-2 rounded-3 bg-body-tertiary">
                        <div className="fw-bold fs-5 text-warning">{spStats.building || 0}</div>
                        <div className="text-secondary" style={{ fontSize: '.72rem' }}>Building</div>
                      </div>
                    </div>
                    <div className="col-3">
                      <div className="p-2 rounded-3 bg-body-tertiary">
                        <div className="fw-bold fs-5 text-primary">{spStats.selling || 0}</div>
                        <div className="text-secondary" style={{ fontSize: '.72rem' }}>Selling</div>
                      </div>
                    </div>
                    <div className="col-3">
                      <div className="p-2 rounded-3 bg-body-tertiary">
                        <div className="fw-bold small text-success">{formatInr(spStats.revenue || 0)}</div>
                        <div className="text-secondary" style={{ fontSize: '.7rem' }}>Sales Rev</div>
                      </div>
                    </div>
                  </div>
                  <div className="d-flex justify-content-between align-items-center pt-2 border-top">
                    <span className="fw-semibold" style={{ color: '#6f42c1' }}>
                      Open Startup Ideas &amp; Products <i className="bi bi-arrow-right" />
                    </span>
                    <div className="d-flex gap-2">
                      {(spStats.product_leads || 0) > 0 && (
                        <span className="badge bg-info-subtle text-info">{spStats.product_leads} Buyer Leads</span>
                      )}
                      <span className="badge bg-body-secondary text-body">{spStats.sales_count || 0} Sold</span>
                    </div>
                  </div>
                </div>
              </Link>
            </div>
          )}

          {/* Module 6: Dedicated Accountant Dashboard (Only Accountant & CEO) */}
          {canAccessAccountant && (
            <div className={colCls}>
              <Link to="/accountant" className="text-decoration-none text-body">
                <div className="zippy-module-box bg-body p-4 h-100 position-relative border-danger border-2">
                  <div className="d-flex justify-content-between align-items-start mb-3">
                    <div
                      className="rounded-4 bg-danger text-white d-flex align-items-center justify-content-center"
                      style={{ width: '56px', height: '56px' }}
                    >
                      <i className="bi bi-calculator-fill fs-3" />
                    </div>
                    <span className="badge bg-danger-subtle text-danger fs-6">Accountant</span>
                  </div>
                  <h4 className="fw-bold mb-2">Accountant Dashboard</h4>
                  <p className="text-secondary mb-3">
                    Zippy Office expenses (salaries, workers, office rent), auto-saved Clients Revenue by role &amp; Net Remaining balance.
                  </p>
                  <div className="row g-2 text-center mb-3">
                    <div className="col-4">
                      <div className="p-2 rounded-3 bg-body-tertiary">
                        <div className="fw-bold small text-success">{formatInr(acctStats.client_revenue)}</div>
                        <div className="text-secondary" style={{ fontSize: '.7rem' }}>Revenue</div>
                      </div>
                    </div>
                    <div className="col-4">
                      <div className="p-2 rounded-3 bg-body-tertiary">
                        <div className="fw-bold small text-danger">{formatInr(acctStats.office_expenses)}</div>
                        <div className="text-secondary" style={{ fontSize: '.7rem' }}>Office Spend</div>
                      </div>
                    </div>
                    <div className="col-4">
                      <div className="p-2 rounded-3 bg-body-tertiary">
                        <div className="fw-bold small text-primary">{formatInr(acctStats.net_remaining)}</div>
                        <div className="text-secondary" style={{ fontSize: '.7rem' }}>Remaining</div>
                      </div>
                    </div>
                  </div>
                  <div className="d-flex justify-content-between align-items-center pt-2 border-top">
                    <span className="text-danger fw-semibold">
                      Open Accountant Dashboard <i className="bi bi-arrow-right" />
                    </span>
                  </div>
                </div>
              </Link>
            </div>
          )}

          {/* Module 5B: Startup Product Clients Maintenance (Separate Portal for Product Buyers) */}
          {canAccessStartupClientMaint && (
            <div className={colCls}>
              <Link
                to="/startup-product-maintenance"
                onMouseEnter={() => prefetchApi('/startup-client-maintenance/dashboard')}
                className="text-decoration-none text-body"
              >
                <div className="zippy-module-box bg-body p-4 h-100 position-relative border-danger border-2">
                  <div className="d-flex justify-content-between align-items-start mb-3">
                    <div
                      className="rounded-4 bg-danger text-white d-flex align-items-center justify-content-center"
                      style={{ width: '56px', height: '56px' }}
                    >
                      <i className="bi bi-tools fs-3" />
                    </div>
                    <span className="badge bg-danger-subtle text-danger fs-6">Product Buyers Support</span>
                  </div>
                  <h4 className="fw-bold mb-2">Startup Product Clients Maintenance</h4>
                  <p className="text-secondary mb-3">
                    Separate maintenance portal for confirmed Zippy Startup Product buyers — view every product customer &amp; resolve site issues directly.
                  </p>
                  <div className="row g-2 text-center mb-3">
                    <div className="col-4">
                      <div className="p-2 rounded-3 bg-body-tertiary">
                        <div className="fw-bold fs-5 text-danger">{spMaintStats.total_customers || 0}</div>
                        <div className="text-secondary" style={{ fontSize: '.72rem' }}>Customers</div>
                      </div>
                    </div>
                    <div className="col-4">
                      <div className="p-2 rounded-3 bg-body-tertiary">
                        <div className="fw-bold fs-5 text-success">{spMaintStats.active_support || 0}</div>
                        <div className="text-secondary" style={{ fontSize: '.72rem' }}>Active Support</div>
                      </div>
                    </div>
                    <div className="col-4">
                      <div className="p-2 rounded-3 bg-body-tertiary">
                        <div className="fw-bold fs-5 text-warning">{spMaintStats.open_tickets || 0}</div>
                        <div className="text-secondary" style={{ fontSize: '.72rem' }}>Open Issues</div>
                      </div>
                    </div>
                  </div>
                  <div className="d-flex justify-content-between align-items-center pt-2 border-top">
                    <span className="text-danger fw-semibold">
                      Open Product Clients Maint. <i className="bi bi-arrow-right" />
                    </span>
                    <span className="badge bg-body-secondary text-body">{spStats.ceo_approved || 0} Own Co. Approved</span>
                  </div>
                </div>
              </Link>
            </div>
          )}

          {/* Module 5C: Sales Executive — DSA Loan Sales Executive (Confirms & Sends Live to Separate Zippy DSA App) */}
          {canAccessDsaLoans && (
            <div className={colCls}>
              <div className="zippy-module-box bg-body p-4 h-100 position-relative border-danger border-2 d-flex flex-column justify-content-between">
                <Link
                  to="/sales?track=dsa_loan"
                  onMouseEnter={() => prefetchApi('/sales/dashboard?track=dsa_loan')}
                  className="text-decoration-none text-body"
                >
                  <div className="d-flex justify-content-between align-items-start mb-3">
                    <div
                      className="rounded-4 bg-danger text-white d-flex align-items-center justify-content-center"
                      style={{ width: '56px', height: '56px' }}
                    >
                      <i className="bi bi-bank2 fs-3" />
                    </div>
                    <span className="badge bg-danger text-white fs-6">Sales Executive Portal</span>
                  </div>
                  <h4 className="fw-bold mb-2">Sales Executive — DSA Loan Sales Executive</h4>
                  <p className="text-secondary mb-3">
                    Call DSA ad leads, enter client loan requirements &amp; Zippy commission, and sync confirmed clients automatically to the <strong>separate Zippy DSA Software App</strong>.
                  </p>
                  <div className="row g-2 text-center mb-3">
                    <div className="col-4">
                      <div className="p-2 rounded-3 bg-body-tertiary">
                        <div className="fw-bold fs-5 text-danger">{dsaStats.confirmed_clients || 0}</div>
                        <div className="text-secondary" style={{ fontSize: '.72rem' }}>Confirm Clients</div>
                      </div>
                    </div>
                    <div className="col-4">
                      <div className="p-2 rounded-3 bg-body-tertiary">
                        <div className="fw-bold fs-5 text-primary">{dsaStats.disbursed || 0}</div>
                        <div className="text-secondary" style={{ fontSize: '.72rem' }}>Disbursed</div>
                      </div>
                    </div>
                    <div className="col-4">
                      <div className="p-2 rounded-3 bg-body-tertiary">
                        <div className="fw-bold fs-6 text-success">{formatInr(dsaStats.received_commission || 0)}</div>
                        <div className="text-secondary" style={{ fontSize: '.72rem' }}>Commission</div>
                      </div>
                    </div>
                  </div>
                </Link>
                <div className="d-flex justify-content-between align-items-center pt-2 border-top flex-wrap gap-2">
                  <Link
                    to="/sales?track=dsa_loan"
                    className="text-danger fw-semibold text-decoration-none"
                  >
                    Open DSA Sales Portal <i className="bi bi-arrow-right" />
                  </Link>
                  <a
                    href={dsaAppUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-sm btn-outline-danger py-0 px-2 fw-semibold"
                  >
                    <i className="bi bi-box-arrow-up-right me-1" /> Open Separate DSA App
                  </a>
                </div>
              </div>
            </div>
          )}

          {/* Module 7: CEO Command Center */}
          {canAccessCeo && (
            <div className={colCls}>
              <Link
                to="/ceo"
                onMouseEnter={() => prefetchApi('/ceo/dashboard')}
                className="text-decoration-none text-body"
              >
                <div className="zippy-module-box bg-body p-4 h-100 position-relative border-dark border-2">
                  <div className="d-flex justify-content-between align-items-start mb-3">
                    <div
                      className="rounded-4 bg-dark text-white d-flex align-items-center justify-content-center"
                      style={{ width: '56px', height: '56px' }}
                    >
                      <i className="bi bi-speedometer2 fs-3" />
                    </div>
                    <span className="badge bg-dark-subtle text-dark fs-6">Executive Admin</span>
                  </div>
                  <h4 className="fw-bold mb-2">CEO Command Center</h4>
                  <p className="text-secondary mb-3">
                    Executive overview, employees &amp; role permissions, business divisions, and system audit logs.
                  </p>
                  <div className="d-flex justify-content-between align-items-center pt-2 border-top">
                    <span className="text-body fw-semibold">
                      Open CEO Command Center <i className="bi bi-arrow-right" />
                    </span>
                    <span className="badge bg-body-secondary text-body">{summary.closed_deals_count || 0} Closed Deals</span>
                  </div>
                </div>
              </Link>
            </div>
          )}

          {/* Any future enabled modules */}
          {enabledExtraModules.map((mod) => (
            <div className={colCls} key={mod.key}>
              <Link to={mod.path} className="text-decoration-none text-body">
                <div className="zippy-module-box bg-body p-4 h-100">
                  <div className="d-flex align-items-center gap-3 mb-2">
                    <i className={`bi ${mod.icon} fs-3 text-primary`} />
                    <h4 className="fw-bold mb-0">{mod.title}</h4>
                  </div>
                  <p className="text-secondary mb-3">{mod.description}</p>
                  <span className={`badge ${mod.badgeClass}`}>{mod.badge}</span>
                </div>
              </Link>
            </div>
          ))}
        </div>
      </div>
    </Layout>
  );
}
