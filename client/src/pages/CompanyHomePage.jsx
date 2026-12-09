import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch, getCachedApi, prefetchApi } from '../api/client.js';
import Layout from '../components/Layout.jsx';
import { COMPANY_MODULES } from '../config/zippyModules.js';
import { ALL_TRACK_META, TRACK_META, resolveSalesTrackScope } from '../config/developerTracks.js';
import { useAuth } from '../context/AuthContext.jsx';

const ROLE_CARD_META = {
  ceo: { icon: 'bi-speedometer2', color: 'dark' },
  digital_marketing_manager: { icon: 'bi-megaphone-fill', color: 'primary' },
  digital_marketing_employee: { icon: 'bi-badge-ad-fill', color: 'primary' },
  sales_manager: { icon: 'bi-briefcase-fill', color: 'dark' },
  sales_telecaller: { icon: 'bi-telephone-inbound-fill', color: 'danger' },
  sales_executive: { icon: 'bi-person-workspace', color: 'secondary' },
  web_sales: { icon: 'bi-globe', color: 'primary' },
  app_sales: { icon: 'bi-phone-fill', color: 'success' },
  ai_agent_sales: { icon: 'bi-robot', color: 'info' },
  manager: { icon: 'bi-cash-coin', color: 'success' },
  maintenance_manager: { icon: 'bi-shield-check', color: 'warning' },
  developer: { icon: 'bi-code-square', color: 'info' },
  web_developer: { icon: 'bi-window-fullscreen', color: 'primary' },
  app_developer: { icon: 'bi-phone', color: 'success' },
  ai_agent_developer: { icon: 'bi-cpu-fill', color: 'info' },
  accountant: { icon: 'bi-calculator-fill', color: 'danger' },
  finance_employee: { icon: 'bi-bank', color: 'danger' },
};

function HomeModuleCard({
  colCls,
  to,
  onMouseEnter,
  borderCls = 'border-2',
  borderStyle,
  iconCls,
  iconBgCls = '',
  iconStyle,
  badge,
  badgeCls = '',
  badgeStyle,
  title,
  desc,
  metrics = [],
  cta,
  ctaCls = '',
  ctaStyle,
  footerBadges,
}) {
  const metricColCls = metrics.length === 2 ? 'col-6' : metrics.length === 3 ? 'col-4' : 'col-3';
  return (
    <div className={colCls}>
      <Link to={to} onMouseEnter={onMouseEnter} className="text-decoration-none text-body">
        <div
          className={`zippy-module-box zippy-home-box bg-body p-3 h-100 position-relative d-flex flex-column justify-content-between ${borderCls}`}
          style={borderStyle}
        >
          <div>
            <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
              <div
                className={`rounded-3 d-flex align-items-center justify-content-center flex-shrink-0 ${iconBgCls}`}
                style={{ width: '38px', height: '38px', ...iconStyle }}
              >
                <i className={`bi ${iconCls} fs-6`} />
              </div>
              <span className={`badge ${badgeCls}`} style={{ fontSize: '0.68rem', ...badgeStyle }}>
                {badge}
              </span>
            </div>
            <h6 className="fw-bold mb-1" style={{ fontSize: '0.94rem' }}>{title}</h6>
            <p className="text-secondary mb-2 zippy-home-desc">{desc}</p>
            {metrics.length > 0 && (
              <div className="row g-1 text-center mb-2">
                {metrics.map((m) => (
                  <div className={metricColCls} key={m.label}>
                    <div className="py-1 px-1 rounded-2 bg-body-tertiary">
                      <div
                        className={`fw-bold ${m.cls || ''}`}
                        style={{ fontSize: m.small ? '0.78rem' : '0.92rem', ...m.style }}
                      >
                        {m.value}
                      </div>
                      <div
                        className="text-secondary text-truncate"
                        style={{ fontSize: '0.63rem' }}
                        title={m.label}
                      >
                        {m.label}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="d-flex justify-content-between align-items-center pt-2 border-top gap-1">
            <span className={`fw-semibold ${ctaCls}`} style={{ fontSize: '0.76rem', ...ctaStyle }}>
              {cta} <i className="bi bi-arrow-right" />
            </span>
            {footerBadges && (
              <div className="d-flex flex-wrap justify-content-end gap-1" style={{ fontSize: '0.68rem' }}>
                {footerBadges}
              </div>
            )}
          </div>
        </div>
      </Link>
    </div>
  );
}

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
  const [roles, setRoles] = useState(() => getCachedApi('/home/summary')?.roles || user?.roles || []);

  useEffect(() => {
    apiFetch('/home/summary')
      .then((res) => {
        if (res?.summary) setSummary(res.summary);
        if (Array.isArray(res?.roles)) setRoles(res.roles);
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

  const mktStats = summary.marketing || { campaigns: 0, total_ad_leads: 0, web_leads: 0, app_leads: 0, ai_agent_leads: 0, dsa_loan_leads: 0, dsa_synced_leads: 0 };
  const salesStats = summary.sales || { pipeline_leads: 0, web_leads: 0, app_leads: 0, ai_agent_leads: 0 };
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

  const spStats = summary.startup_products || {
    total: 0,
    ideas: 0,
    building: 0,
    selling: 0,
    product_leads: 0,
    sales_count: 0,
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
    (canAccessAccountant ? 1 : 0) +
    (canAccessCeo ? 1 : 0) +
    enabledExtraModules.length;
  const colCls =
    visibleMainCount === 1
      ? 'col-12 col-md-8 col-lg-5'
      : visibleMainCount === 2
        ? 'col-12 col-sm-6 col-lg-5'
        : visibleMainCount === 3
          ? 'col-12 col-sm-6 col-lg-4'
          : 'col-12 col-sm-6 col-lg-4 col-xl-3';

  return (
    <Layout title="SBL Office Management Software — Home" hideSidebar>
      <div className="container py-3">
        <div className="row g-3">
          {canAccessMarketing && (
            <HomeModuleCard
              colCls={colCls}
              to="/marketing"
              borderCls="border-primary border-2"
              iconCls="bi-megaphone-fill"
              iconBgCls="bg-primary text-white"
              badge="Marketing & Ad Leads"
              badgeCls="bg-primary-subtle text-primary"
              title="Digital Marketing & Ad Leads"
              desc="Run FB, Instagram, Google Ads, WhatsApp & Web campaigns — IT/Startup leads route to Sales; DSA campaign leads sync straight to SBL DSA Leads Portal."
              metrics={[
                { label: 'Campaigns', value: mktStats.campaigns || 0, cls: 'text-primary' },
                { label: 'Ad Leads', value: mktStats.total_ad_leads || summary.today_leads || 0 },
                { label: 'Web Role', value: mktStats.web_leads || 0, cls: 'text-info' },
                { label: 'App / AI', value: (mktStats.app_leads || 0) + (mktStats.ai_agent_leads || 0), cls: 'text-success' },
              ]}
              cta="Open Digital Marketing & Leads"
              ctaCls="text-primary"
              footerBadges={
                <span className="badge bg-danger-subtle text-danger">
                  {mktStats.dsa_loan_leads || 0} DSA Leads
                </span>
              }
            />
          )}

          {canAccessSalesRole && (
            <HomeModuleCard
              colCls={colCls}
              to={salesHomePath}
              borderCls="border-secondary border-2"
              iconCls="bi-briefcase-fill"
              iconBgCls="bg-dark text-white"
              badge={singleSalesMeta ? `${singleSalesMeta.shortLabel} Sales` : 'Sales Role'}
              badgeCls="bg-dark-subtle text-dark"
              title={singleSalesMeta ? `${singleSalesMeta.shortLabel} Sales Dashboard` : 'Sales Dashboard & Confirm Clients'}
              desc={
                singleSalesMeta
                  ? `Dedicated Sales workspace showing only ${singleSalesMeta.shortLabel} customer leads, requirements & client confirmations.`
                  : 'Receives Marketing Ad Leads sorted by Project Role — manage 10-Min calls, confirm requirements, Price & Maintenance.'
              }
              metrics={
                singleSalesMeta
                  ? [
                      { label: `${singleSalesMeta.shortLabel} Leads`, value: salesStats.pipeline_leads || 0, cls: `text-${singleSalesMeta.color}` },
                      { label: 'Confirmed Clients', value: summary.confirmed_clients ?? 0, cls: 'text-success' },
                    ]
                  : [
                      { label: 'Sales Leads', value: salesStats.pipeline_leads || 0 },
                      { label: 'Web Leads', value: salesStats.web_leads || 0, cls: 'text-primary' },
                      { label: 'App Leads', value: salesStats.app_leads || 0, cls: 'text-success' },
                      { label: 'AI Agent', value: salesStats.ai_agent_leads || 0, cls: 'text-info' },
                    ]
              }
              cta="Open Sales Role"
              ctaCls="text-body"
              footerBadges={
                <>
                  {summary.overdue_calls > 0 && (
                    <span className="badge bg-danger sla-pulse">{summary.overdue_calls} Overdue SLA</span>
                  )}
                  <span className="badge bg-success-subtle text-success">{summary.confirmed_clients ?? 0} Confirmed</span>
                </>
              }
            />
          )}

          {canAccessItDevelopers && (
            <HomeModuleCard
              colCls={colCls}
              to={developerPath}
              borderCls="border-info border-2"
              iconCls={singleTrackMeta ? singleTrackMeta.icon : 'bi-code-square'}
              iconBgCls="bg-info text-white"
              badge={singleTrackMeta ? singleTrackMeta.label : '4 Tracks · Clients Success'}
              badgeCls="bg-info-subtle text-info"
              title={singleTrackMeta ? `${singleTrackMeta.label} Dashboard` : 'Developers Dashboard'}
              desc={
                singleTrackMeta
                  ? `${singleTrackMeta.subtitle} — review confirmed client requirements, start project, submit completed work & manage maintenance.`
                  : 'Main Confirmed Clients workspace for Web Developer, App Developer, AI Agent Automation & Startup Products — start projects & submit completed work.'
              }
              metrics={
                singleTrackMeta
                  ? [
                      {
                        label: 'My Track Projects',
                        value:
                          singleTrackMeta.key === 'web_developer'
                            ? itStats.web || 0
                            : singleTrackMeta.key === 'app_developer'
                              ? itStats.app || 0
                              : itStats.ai_agent || 0,
                        cls: 'text-info',
                      },
                      { label: 'Open Tickets', value: itStats.open_maintenance || 0, cls: 'text-warning' },
                    ]
                  : [
                      { label: 'Ready Start', value: itStats.confirmed_pending_start || 0, cls: 'text-info' },
                      { label: 'Web Dev', value: itStats.web || 0, cls: 'text-primary' },
                      { label: 'App Dev', value: itStats.app || 0, cls: 'text-success' },
                      { label: 'AI Agent', value: itStats.ai_agent || 0, cls: 'text-warning' },
                    ]
              }
              cta={`Open ${singleTrackMeta ? singleTrackMeta.shortLabel : 'Developers'} Dashboard`}
              ctaCls="text-info"
              footerBadges={
                !singleTrackMeta && (
                  <>
                    {itStats.open_maintenance > 0 && (
                      <span className="badge bg-warning text-dark">{itStats.open_maintenance} Tickets</span>
                    )}
                    <span className="badge bg-danger-subtle text-danger">{itStats.startup_product || 0} Startup Apps</span>
                    <span className="badge bg-body-secondary text-body">{itStats.total || 0} Confirmed</span>
                  </>
                )
              }
            />
          )}

          {canAccessManager && (
            <HomeModuleCard
              colCls={colCls}
              to="/manager"
              borderCls="border-success border-2"
              iconCls="bi-cash-coin"
              iconBgCls="bg-success text-white"
              badge="Deal Closure · A-to-Z"
              badgeCls="bg-success-subtle text-success"
              title="Manager Dashboard"
              desc="Automatically receives completed client projects submitted by Web, App & AI Agent developers — verify delivery & close deal money."
              metrics={[
                { label: 'Ready Close', value: summary.submitted_pending_closure || 0, cls: 'text-warning' },
                { label: 'Submitted', value: summary.submitted_total || 0, cls: 'text-primary' },
                { label: 'Deals Closed', value: summary.closed_deals_count || 0, cls: 'text-success' },
                { label: 'In Dev', value: itStats.in_development || 0, cls: 'text-info' },
              ]}
              cta="Open Manager Dashboard"
              ctaCls="text-success"
              footerBadges={
                (summary.submitted_pending_closure || 0) > 0 && (
                  <span className="badge bg-success">{summary.submitted_pending_closure} Dev Submitted</span>
                )
              }
            />
          )}

          {canAccessExistingClients && (
            <HomeModuleCard
              colCls={colCls}
              to={existingClientsPath}
              borderCls="border-warning border-2"
              iconCls="bi-shield-check"
              iconBgCls="bg-warning text-dark"
              badge="AMC & Maintenance"
              badgeCls="bg-warning-subtle text-warning"
              title="Existing Clients & Maintenance"
              desc="Track completed Websites, Mobile Apps, AI Agent Automations & Startup Products with AMC end dates, renewal status & client search."
              metrics={[
                { label: 'Websites', value: existingStats.websites || 0, cls: 'text-primary' },
                { label: 'Apps', value: existingStats.apps || 0, cls: 'text-success' },
                { label: 'AI Agents', value: existingStats.ai_agents || 0, cls: 'text-info' },
                { label: 'Active AMC', value: existingStats.active_maintenance || 0, cls: 'text-warning' },
              ]}
              cta="Open Existing Clients"
              ctaCls="text-warning"
              footerBadges={
                <>
                  {(existingStats.expiring_soon || 0) > 0 && (
                    <span className="badge bg-warning text-dark">{existingStats.expiring_soon} Expiring &lt;30d</span>
                  )}
                  <span className="badge bg-danger-subtle text-danger">{existingStats.startup_products || 0} Startup Apps</span>
                  <span className="badge bg-body-secondary text-body">{existingStats.total || 0} Total</span>
                </>
              }
            />
          )}

          {canAccessStartupProducts && (
            <HomeModuleCard
              colCls={colCls}
              to="/startup-products"
              onMouseEnter={() => prefetchApi('/startup-products/dashboard')}
              borderCls="border-2"
              borderStyle={{ borderColor: '#6f42c1' }}
              iconCls="bi-rocket-takeoff-fill"
              iconBgCls="text-white"
              iconStyle={{ backgroundColor: '#6f42c1' }}
              badge="Own Sites, Apps & Ideas"
              badgeCls="text-white"
              badgeStyle={{ backgroundColor: '#6f42c1' }}
              title="IT Software Startup Ideas & Products"
              desc="Manage our own company websites, IT startup ideas & business apps for ourselves, promote via Digital Marketing & sell licenses."
              metrics={[
                { label: 'Products', value: spStats.total || 0, style: { color: '#6f42c1' } },
                { label: 'Building', value: spStats.building || 0, cls: 'text-warning' },
                { label: 'Selling', value: spStats.selling || 0, cls: 'text-primary' },
                { label: 'Leads', value: spStats.product_leads || 0, cls: 'text-success' },
              ]}
              cta="Open Startup Ideas & Products"
              ctaStyle={{ color: '#6f42c1' }}
              footerBadges={
                <>
                  {(spStats.product_leads || 0) > 0 && (
                    <span className="badge bg-info-subtle text-info">{spStats.product_leads} Buyer Leads</span>
                  )}
                  <span className="badge bg-body-secondary text-body">{spStats.sales_count || 0} Sold</span>
                </>
              }
            />
          )}

          {canAccessAccountant && (
            <HomeModuleCard
              colCls={colCls}
              to="/accountant"
              borderCls="border-danger border-2"
              iconCls="bi-calculator-fill"
              iconBgCls="bg-danger text-white"
              badge="Accountant"
              badgeCls="bg-danger-subtle text-danger"
              title="Accountant Dashboard"
              desc="Confidential accounts workspace — all deal amounts, office salaries, rent, expenses & profit balances are visible inside Accountant Dashboard only."
              metrics={[
                { label: 'Closed Deals', value: summary.closed_deals_count || 0, cls: 'text-body' },
                { label: 'Product Sales', value: spStats.sales_count || 0, cls: 'text-primary' },
                {
                  label: 'Money Totals',
                  value: (
                    <>
                      <i className="bi bi-lock-fill me-1" />
                      Private
                    </>
                  ),
                  cls: 'text-danger',
                  small: true,
                },
              ]}
              cta="Open Accountant Dashboard"
              ctaCls="text-danger"
              footerBadges={<span className="badge bg-danger-subtle text-danger">Accountant Only</span>}
            />
          )}

          {canAccessStartupClientMaint && (
            <HomeModuleCard
              colCls={colCls}
              to="/startup-product-maintenance"
              onMouseEnter={() => prefetchApi('/startup-client-maintenance/dashboard')}
              borderCls="border-danger border-2"
              iconCls="bi-tools"
              iconBgCls="bg-danger text-white"
              badge="Product Buyers Support"
              badgeCls="bg-danger-subtle text-danger"
              title="Startup Product Clients Maintenance"
              desc="Separate maintenance portal for confirmed SBL Startup Product buyers — view every product customer & resolve site issues directly."
              metrics={[
                { label: 'Customers', value: spMaintStats.total_customers || 0, cls: 'text-danger' },
                { label: 'Active Support', value: spMaintStats.active_support || 0, cls: 'text-success' },
                { label: 'Open Issues', value: spMaintStats.open_tickets || 0, cls: 'text-warning' },
              ]}
              cta="Open Product Clients Maint."
              ctaCls="text-danger"
              footerBadges={
                <span className="badge bg-body-secondary text-body">{spStats.ceo_approved || 0} Own Co. Approved</span>
              }
            />
          )}

          {canAccessCeo && (
            <HomeModuleCard
              colCls={colCls}
              to="/ceo"
              onMouseEnter={() => prefetchApi('/ceo/dashboard')}
              borderCls="border-dark border-2"
              iconCls="bi-speedometer2"
              iconBgCls="bg-dark text-white"
              badge="Executive Admin"
              badgeCls="bg-dark-subtle text-dark"
              title="CEO Command Center"
              desc="Executive overview, employees & role permissions, business divisions, and system audit logs."
              metrics={[]}
              cta="Open CEO Command Center"
              ctaCls="text-body"
              footerBadges={
                <span className="badge bg-body-secondary text-body">{summary.closed_deals_count || 0} Closed Deals</span>
              }
            />
          )}

          {enabledExtraModules.map((mod) => (
            <HomeModuleCard
              key={mod.key}
              colCls={colCls}
              to={mod.path}
              borderCls="border-1"
              iconCls={mod.icon}
              iconBgCls="bg-primary text-white"
              badge={mod.badge}
              badgeCls={mod.badgeClass}
              title={mod.title}
              desc={mod.description}
              cta={`Open ${mod.title}`}
              ctaCls="text-primary"
            />
          ))}
        </div>

        {roles.length > 0 && (
          <div className="mt-4 pt-3 border-top">
            <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
              <div>
                <h5 className="fw-bold mb-0">
                  <i className="bi bi-people-fill text-primary me-2" />
                  {user?.isCeo ? `All Company Roles & Direct Dashboards (${roles.length})` : `My Assigned Roles (${roles.length})`}
                </h5>
                <div className="text-secondary small">
                  {user?.isCeo
                    ? 'Open any department or staff role workspace directly from the company dashboard.'
                    : 'Your authorized department role workspaces.'}
                </div>
              </div>
              {user?.isCeo && (
                <Link to="/ceo/employees" className="btn btn-sm btn-outline-dark">
                  <i className="bi bi-person-gear me-1" /> Manage Employees &amp; Roles
                </Link>
              )}
            </div>

            <div className="row g-2">
              {roles.map((r) => {
                const meta = ROLE_CARD_META[r.slug] || { icon: 'bi-person-badge', color: 'primary' };
                const badgeTone = meta.color === 'dark' ? 'bg-dark-subtle text-dark' : `bg-${meta.color}-subtle text-${meta.color}`;
                return (
                  <div className="col-12 col-sm-6 col-md-4 col-lg-3" key={r.slug}>
                    <Link to={r.dashboard_route || '/home'} className="text-decoration-none text-body">
                      <div className="zippy-module-box bg-body p-3 h-100 d-flex flex-column justify-content-between border">
                        <div>
                          <div className="d-flex align-items-center justify-content-between gap-2 mb-2">
                            <span className={`badge ${badgeTone} px-2 py-1`}>
                              <i className={`bi ${meta.icon} me-1`} />
                              {r.name}
                            </span>
                          </div>
                          {r.description && (
                            <p className="text-secondary mb-2" style={{ fontSize: '0.74rem', lineHeight: 1.35 }}>
                              {r.description}
                            </p>
                          )}
                        </div>
                        <div className="d-flex justify-content-between align-items-center pt-2 border-top small">
                          <code className="text-secondary" style={{ fontSize: '0.68rem' }}>{r.dashboard_route || '/home'}</code>
                          <span className={`fw-semibold text-${meta.color}`}>
                            Open <i className="bi bi-arrow-right" />
                          </span>
                        </div>
                      </div>
                    </Link>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
