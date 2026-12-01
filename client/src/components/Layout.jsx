import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { subscribeNetworkActivity } from '../api/client.js';
import { ALL_TRACK_META, TRACK_META, resolveSalesTrackScope } from '../config/developerTracks.js';
import { useAuth } from '../context/AuthContext.jsx';

const DEVELOPER_ROLES = [
  'developer',
  'web_developer',
  'app_developer',
  'ai_agent_developer',
];

const MANAGER_ROLES = [
  'manager',
  'sales_manager',
  'finance_employee',
];

const EXISTING_CLIENTS_ROLES = [
  'maintenance_manager',
  'manager',
  'sales_manager',
  'finance_employee',
  'developer',
  'web_developer',
  'app_developer',
  'ai_agent_developer',
];

function resolveFallbackBackPath(pathname, { isCeo, canAllDevTracks, resolvedExistingTrack, singleSalesTrack }) {
  if (pathname.startsWith('/ceo/employees') || pathname.startsWith('/ceo/audit-logs')) return '/ceo';
  if (pathname.startsWith('/it-developers/projects/')) {
    return !canAllDevTracks && resolvedExistingTrack ? `/it-developers/${resolvedExistingTrack === 'ai_agent_developer' ? 'ai-agent' : resolvedExistingTrack === 'app_developer' ? 'app' : 'web'}` : '/it-developers';
  }
  if (/^\/it-developers\/(web|app|ai-agent|startup-products|zippy-projects)/.test(pathname)) {
    return isCeo || canAllDevTracks ? '/it-developers' : '/home';
  }
  if (/^\/existing-clients\/[^/]+/.test(pathname)) {
    return !canAllDevTracks && resolvedExistingTrack ? `/existing-clients?track=${resolvedExistingTrack}` : '/existing-clients';
  }
  if (pathname.startsWith('/sales/leads/') || pathname.startsWith('/sales/confirm-clients') || pathname.startsWith('/sales/projects')) {
    return singleSalesTrack ? `/sales?track=${singleSalesTrack}` : '/sales';
  }
  if (pathname.startsWith('/telecaller/leads/')) return '/telecaller';
  if (pathname.startsWith('/startup-products') || pathname.startsWith('/startup-product-maintenance')) return '/home';
  if (/^\/leads\/[^/]+/.test(pathname)) return '/leads';
  if (pathname.startsWith('/integrations')) return '/marketing';
  if (pathname.startsWith('/developer/assignments/')) return '/it-developers';
  return '/home';
}

/**
 * Application shell with role-isolated left sidebar navigation across dashboard routes
 * (while keeping /home free of the sidebar per layout settings) and global Back navigation.
 */
export default function Layout({
  title = 'ZIPPY ENTERPRISES PRIVATE LIMITED',
  hideSidebar = false,
  backTo = null,
  backLabel = 'Back',
  children,
}) {
  const { user, notifications, logout, toggleTheme, markRead, markAllRead, hasAnyRole } = useAuth();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const [networkBusy, setNetworkBusy] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  useEffect(() => subscribeNetworkActivity((count) => setNetworkBusy(count > 0)), []);

  useEffect(() => {
    setMobileMenuOpen(false);
    setNotifOpen(false);
  }, [pathname, search]);

  useEffect(() => {
    if (!mobileMenuOpen && !notifOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        setNotifOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileMenuOpen, notifOpen]);

  const activeSearchParams = new URLSearchParams(search);
  const activeTrack = activeSearchParams.get('track') || '';
  const activeTab = activeSearchParams.get('tab') || '';
  const activeAccountantTab = activeSearchParams.get('tab') || 'zippy_office';

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const roleSlugs = (user?.roles || []).map((r) => r.slug);
  const hasExactRole = (slugs) => roleSlugs.some((slug) => slugs.includes(slug));

  const isMarketingStaff = hasExactRole(['digital_marketing_manager', 'digital_marketing_employee']);
  const isSalesStaff = hasExactRole([
    'sales_manager',
    'sales_executive',
    'dsa_loan_officer',
    'web_sales',
    'app_sales',
    'ai_agent_sales',
    'sales_telecaller',
  ]);
  const inLeadsPath = pathname.startsWith('/leads');

  const inDevelopersArea = pathname.startsWith('/it-developers');
  const inManagerArea = pathname.startsWith('/manager');
  const inExistingClientsArea = pathname.startsWith('/existing-clients');
  const inStartupProductsArea = pathname.startsWith('/startup-products');
  const inStartupClientMaintArea = pathname.startsWith('/startup-product-maintenance');
  const inAccountantArea = pathname.startsWith('/accountant') || pathname.startsWith('/finance');
  const inAdminArea = pathname.startsWith('/ceo');
  const inMarketingArea =
    pathname.startsWith('/marketing') ||
    pathname.startsWith('/integrations') ||
    (inLeadsPath && (Boolean(user?.isCeo) || isMarketingStaff));
  const inSalesArea =
    pathname.startsWith('/sales') ||
    pathname.startsWith('/telecaller') ||
    (inLeadsPath && !user?.isCeo && !isMarketingStaff && isSalesStaff);

  const canMarketing = inMarketingArea && hasAnyRole(['digital_marketing_manager', 'digital_marketing_employee']);
  const canSales =
    inSalesArea &&
    hasAnyRole(['sales_manager', 'sales_executive', 'dsa_loan_officer', 'web_sales', 'app_sales', 'ai_agent_sales', 'sales_telecaller']);
  const canDevelopers = inDevelopersArea && hasAnyRole(DEVELOPER_ROLES);
  const canManager = inManagerArea && hasAnyRole(MANAGER_ROLES);
  const canExistingClients = inExistingClientsArea && hasAnyRole(EXISTING_CLIENTS_ROLES);
  const canStartupProducts =
    (inStartupProductsArea || inStartupClientMaintArea) &&
    hasAnyRole([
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
  const canStartupClientMaintOnly =
    inStartupClientMaintArea && !canStartupProducts && hasAnyRole([...EXISTING_CLIENTS_ROLES, 'sales_executive']);
  const canAccountant = inAccountantArea && hasAnyRole(['accountant', 'finance_employee']);
  const canAdmin = inAdminArea && Boolean(user?.isCeo);

  const salesTrackScope = resolveSalesTrackScope(user);
  const canAllSalesTracks = salesTrackScope === null;
  const singleSalesTrack = !canAllSalesTracks && salesTrackScope.length === 1 ? salesTrackScope[0] : '';

  const canAllDevTracks = hasAnyRole(['developer']);
  const canAllExistingTracks =
    Boolean(user?.isCeo) ||
    hasExactRole(['developer', 'manager', 'sales_manager', 'finance_employee', 'maintenance_manager']);

  const isPureTelecaller =
    !user?.isCeo &&
    hasExactRole(['sales_telecaller']) &&
    !hasExactRole(['sales_manager', 'sales_executive', 'web_sales', 'app_sales', 'ai_agent_sales']);

  const salesSectionTitle = isPureTelecaller
    ? 'Telecaller — 10m Calling'
    : singleSalesTrack
      ? `${(ALL_TRACK_META[singleSalesTrack] || TRACK_META[singleSalesTrack])?.shortLabel || 'Role'} Sales Workspace`
      : 'Sales Role Workspace';

  const devSectionTitle =
    user?.isCeo || hasExactRole(['developer'])
      ? 'Developers — Clients Success'
      : hasExactRole(['web_developer'])
        ? 'Web Developer Workspace'
        : hasExactRole(['app_developer'])
          ? 'App Developer Workspace'
          : 'AI Agent Developer';

  const resolvedExistingTrack =
    activeTrack ||
    (!canAllExistingTracks
      ? roleSlugs.find((s) => ['web_developer', 'app_developer', 'ai_agent_developer'].includes(s)) || ''
      : '');

  const showBackButton = pathname !== '/home' && pathname !== '/login';
  const fallbackBackPath =
    backTo ||
    resolveFallbackBackPath(pathname, {
      isCeo: Boolean(user?.isCeo),
      canAllDevTracks,
      resolvedExistingTrack,
      singleSalesTrack,
    });

  const handleBack = () => {
    if (typeof window !== 'undefined' && (window.history.state?.idx || 0) > 0) {
      navigate(-1);
      return;
    }
    navigate(fallbackBackPath);
  };

  const renderSidebarBody = (mobileDismiss = false) => {
    const dismissProps = mobileDismiss ? { onClick: () => setMobileMenuOpen(false) } : {};
    return (
      <>
        <div>
          <Link to="/home" className="d-flex align-items-center gap-2 text-decoration-none mb-4 px-2" {...dismissProps}>
            <img src="/images/zippy-icon.svg" width="36" height="36" alt="Zippy" />
            <div>
              <div className="fw-bold text-body lh-1">ZIPPY</div>
              <small className="text-secondary" style={{ fontSize: '.7rem' }}>ENTERPRISES PVT LTD</small>
            </div>
          </Link>

          <div className="text-uppercase text-secondary fw-semibold px-2 mb-2" style={{ fontSize: '.72rem' }}>Company App</div>
          <nav className="d-flex flex-column gap-1 mb-3">
            <NavLink to="/home" className={({ isActive }) => `zippy-nav-link ${isActive ? 'active' : ''}`} {...dismissProps}>
              <i className="bi bi-grid-1x2-fill" /> Company Home
            </NavLink>
          </nav>

          {canMarketing && (
            <>
              <div className="text-uppercase text-secondary fw-semibold px-2 mb-2" style={{ fontSize: '.72rem' }}>Digital Marketing &amp; Leads</div>
              <nav className="d-flex flex-column gap-1 mb-3">
                <NavLink to="/marketing" className={({ isActive }) => `zippy-nav-link ${isActive ? 'active' : ''}`} {...dismissProps}>
                  <i className="bi bi-megaphone-fill" /> Ad Campaigns &amp; Leads
                </NavLink>
                <NavLink to="/leads" className={({ isActive }) => `zippy-nav-link ${isActive ? 'active' : ''}`} {...dismissProps}>
                  <i className="bi bi-people-fill" /> All Captured Ad Leads
                </NavLink>
                {hasAnyRole(['digital_marketing_manager']) && (
                  <NavLink to="/integrations" className={({ isActive }) => `zippy-nav-link ${isActive ? 'active' : ''}`} {...dismissProps}>
                    <i className="bi bi-plug-fill" /> API Integrations
                  </NavLink>
                )}
              </nav>
            </>
          )}

          {canSales && (
            <>
              <div className="text-uppercase text-secondary fw-semibold px-2 mb-2" style={{ fontSize: '.72rem' }}>
                {salesSectionTitle}
              </div>
              <nav className="d-flex flex-column gap-1 mb-3">
                {canAllSalesTracks && (
                  <Link
                    to="/sales"
                    className={`zippy-nav-link ${pathname === '/sales' && !activeTrack ? 'active' : ''}`}
                    {...dismissProps}
                  >
                    <i className="bi bi-briefcase-fill" /> All Sales Leads
                  </Link>
                )}
                {hasAnyRole(['sales_manager', 'sales_executive', 'web_sales']) && (
                  <Link
                    to="/sales?track=web_developer"
                    className={`zippy-nav-link ${pathname === '/sales' && (activeTrack === 'web_developer' || (!activeTrack && singleSalesTrack === 'web_developer')) ? 'active' : ''}`}
                    {...dismissProps}
                  >
                    <i className="bi bi-globe2" /> Web Dev Ad Leads
                  </Link>
                )}
                {hasAnyRole(['sales_manager', 'sales_executive', 'app_sales']) && (
                  <Link
                    to="/sales?track=app_developer"
                    className={`zippy-nav-link ${pathname === '/sales' && (activeTrack === 'app_developer' || (!activeTrack && singleSalesTrack === 'app_developer')) ? 'active' : ''}`}
                    {...dismissProps}
                  >
                    <i className="bi bi-phone-fill" /> App Dev Ad Leads
                  </Link>
                )}
                {hasAnyRole(['sales_manager', 'sales_executive', 'ai_agent_sales']) && (
                  <Link
                    to="/sales?track=ai_agent_developer"
                    className={`zippy-nav-link ${pathname === '/sales' && (activeTrack === 'ai_agent_developer' || (!activeTrack && singleSalesTrack === 'ai_agent_developer')) ? 'active' : ''}`}
                    {...dismissProps}
                  >
                    <i className="bi bi-robot" /> AI Agent Ad Leads
                  </Link>
                )}
                {hasAnyRole(['sales_manager', 'sales_executive']) && (
                  <Link
                    to="/sales?track=startup_product"
                    className={`zippy-nav-link ${pathname === '/sales' && activeTrack === 'startup_product' ? 'active' : ''}`}
                    {...dismissProps}
                  >
                    <i className="bi bi-rocket-takeoff-fill" /> Zippy Enterprises Startup Ideas
                  </Link>
                )}
                {hasAnyRole(['sales_manager', 'sales_executive', 'dsa_loan_officer']) && (
                  <>
                    <Link
                      to="/sales?track=dsa_loan"
                      className={`zippy-nav-link ${pathname === '/sales' && (activeTrack === 'dsa_loan' || (!activeTrack && singleSalesTrack === 'dsa_loan')) ? 'active' : ''}`}
                      {...dismissProps}
                    >
                      <i className="bi bi-bank2 text-danger" /> DSA Loan Service
                    </Link>
                    <a
                      href={import.meta.env.VITE_DSA_APP_URL || 'https://reasoned-peachpuff-dog-80.hostingersite.com'}
                      target="_blank"
                      rel="noreferrer"
                      className="zippy-nav-link text-danger fw-semibold"
                    >
                      <i className="bi bi-box-arrow-up-right" /> Open Separate DSA App
                    </a>
                  </>
                )}
                {hasAnyRole(['sales_manager', 'sales_executive', 'web_sales', 'app_sales', 'ai_agent_sales']) && (
                  <NavLink
                    to={singleSalesTrack ? `/sales/confirm-clients?track=${singleSalesTrack}` : '/sales/confirm-clients'}
                    className={({ isActive }) => `zippy-nav-link ${isActive ? 'active' : ''}`}
                    {...dismissProps}
                  >
                    <i className="bi bi-person-check-fill" /> Confirm Clients
                  </NavLink>
                )}
                {hasAnyRole(['sales_manager', 'sales_telecaller']) && (
                  <NavLink to="/telecaller" className={({ isActive }) => `zippy-nav-link ${isActive ? 'active' : ''}`} {...dismissProps}>
                    <i className="bi bi-telephone-outbound-fill" /> 10-Min Calling SLA
                  </NavLink>
                )}
              </nav>
            </>
          )}

          {canDevelopers && (
            <>
              <div className="text-uppercase text-secondary fw-semibold px-2 mb-2" style={{ fontSize: '.72rem' }}>{devSectionTitle}</div>
              <nav className="d-flex flex-column gap-1 mb-3">
                {canAllDevTracks && (
                  <NavLink to="/it-developers" end className={({ isActive }) => `zippy-nav-link ${isActive ? 'active' : ''}`} {...dismissProps}>
                    <i className="bi bi-check2-circle" /> Confirmed Clients Hub
                  </NavLink>
                )}
                {hasAnyRole(['developer', 'web_developer']) && (
                  <NavLink to="/it-developers/web" className={({ isActive }) => `zippy-nav-link ${isActive ? 'active' : ''}`} {...dismissProps}>
                    <i className="bi bi-globe2" /> Web Developer
                  </NavLink>
                )}
                {hasAnyRole(['developer', 'app_developer']) && (
                  <NavLink to="/it-developers/app" className={({ isActive }) => `zippy-nav-link ${isActive ? 'active' : ''}`} {...dismissProps}>
                    <i className="bi bi-phone-fill" /> App Developer
                  </NavLink>
                )}
                {hasAnyRole(['developer', 'ai_agent_developer']) && (
                  <NavLink to="/it-developers/ai-agent" className={({ isActive }) => `zippy-nav-link ${isActive ? 'active' : ''}`} {...dismissProps}>
                    <i className="bi bi-robot" /> AI Agent Automation
                  </NavLink>
                )}
                <NavLink to="/it-developers/zippy-projects" className={({ isActive }) => `zippy-nav-link ${isActive ? 'active' : ''}`} {...dismissProps}>
                  <i className="bi bi-building-fill-gear text-danger" /> Zippy Enterprises Pvt Ltd Projects
                </NavLink>
              </nav>
            </>
          )}

          {canManager && (
            <>
              <div className="text-uppercase text-secondary fw-semibold px-2 mb-2" style={{ fontSize: '.72rem' }}>Manager Workspace</div>
              <nav className="d-flex flex-column gap-1 mb-3">
                <Link
                  to="/manager"
                  className={`zippy-nav-link ${pathname === '/manager' && !activeTrack && activeTab !== 'zippy_internal' ? 'active' : ''}`}
                  {...dismissProps}
                >
                  <i className="bi bi-cash-coin" /> All Project Roles
                </Link>
                <Link
                  to="/manager?tab=zippy_internal"
                  className={`zippy-nav-link ${pathname === '/manager' && activeTab === 'zippy_internal' ? 'active' : ''}`}
                  {...dismissProps}
                >
                  <i className="bi bi-building-fill-gear text-danger" /> Zippy Pvt Ltd Build Expenses
                </Link>
                <Link
                  to="/manager?track=web_developer"
                  className={`zippy-nav-link ${activeTrack === 'web_developer' ? 'active' : ''}`}
                  {...dismissProps}
                >
                  <i className="bi bi-globe2" /> Web Dev Projects
                </Link>
                <Link
                  to="/manager?track=app_developer"
                  className={`zippy-nav-link ${activeTrack === 'app_developer' ? 'active' : ''}`}
                  {...dismissProps}
                >
                  <i className="bi bi-phone-fill" /> App Dev Projects
                </Link>
                <Link
                  to="/manager?track=ai_agent_developer"
                  className={`zippy-nav-link ${activeTrack === 'ai_agent_developer' ? 'active' : ''}`}
                  {...dismissProps}
                >
                  <i className="bi bi-robot" /> AI Agent Projects
                </Link>
                <Link
                  to="/manager?track=startup_product"
                  className={`zippy-nav-link ${activeTrack === 'startup_product' ? 'active' : ''}`}
                  {...dismissProps}
                >
                  <i className="bi bi-rocket-takeoff-fill" /> Startup Products
                </Link>
              </nav>
            </>
          )}

          {canExistingClients && (
            <>
              <div className="text-uppercase text-secondary fw-semibold px-2 mb-2" style={{ fontSize: '.72rem' }}>Existing Clients &amp; Maintenance</div>
              <nav className="d-flex flex-column gap-1 mb-3">
                {canAllExistingTracks && (
                  <Link
                    to="/existing-clients"
                    className={`zippy-nav-link ${pathname === '/existing-clients' && !activeTrack ? 'active' : ''}`}
                    {...dismissProps}
                  >
                    <i className="bi bi-shield-check" /> All Existing Clients
                  </Link>
                )}
                {(canAllExistingTracks || roleSlugs.includes('web_developer')) && (
                  <Link
                    to="/existing-clients?track=web_developer"
                    className={`zippy-nav-link ${resolvedExistingTrack === 'web_developer' ? 'active' : ''}`}
                    {...dismissProps}
                  >
                    <i className="bi bi-globe2" /> Total Websites
                  </Link>
                )}
                {(canAllExistingTracks || roleSlugs.includes('app_developer')) && (
                  <Link
                    to="/existing-clients?track=app_developer"
                    className={`zippy-nav-link ${resolvedExistingTrack === 'app_developer' ? 'active' : ''}`}
                    {...dismissProps}
                  >
                    <i className="bi bi-phone-fill" /> Mobile Apps
                  </Link>
                )}
                {(canAllExistingTracks || roleSlugs.includes('ai_agent_developer')) && (
                  <Link
                    to="/existing-clients?track=ai_agent_developer"
                    className={`zippy-nav-link ${resolvedExistingTrack === 'ai_agent_developer' ? 'active' : ''}`}
                    {...dismissProps}
                  >
                    <i className="bi bi-robot" /> AI Agent Automation
                  </Link>
                )}
                {canAllExistingTracks && (
                  <Link
                    to="/existing-clients?track=startup_product"
                    className={`zippy-nav-link ${resolvedExistingTrack === 'startup_product' ? 'active' : ''}`}
                    {...dismissProps}
                  >
                    <i className="bi bi-rocket-takeoff-fill" /> Startup Products
                  </Link>
                )}
                <Link
                  to="/existing-clients?tab=zippy_internal"
                  className={`zippy-nav-link ${pathname === '/existing-clients' && activeTab === 'zippy_internal' ? 'active' : ''}`}
                  {...dismissProps}
                >
                  <i className="bi bi-building-fill-gear text-danger" /> Own Company Maintenance
                </Link>
                <Link
                  to="/startup-product-maintenance"
                  className="zippy-nav-link text-danger fw-semibold"
                  {...dismissProps}
                >
                  <i className="bi bi-life-preserver" /> Startup Product Clients Maint.
                </Link>
              </nav>
            </>
          )}

          {canStartupProducts && (
            <>
              <div className="text-uppercase text-secondary fw-semibold px-2 mb-2" style={{ fontSize: '.72rem' }}>Startup Ideas &amp; Products</div>
              <nav className="d-flex flex-column gap-1 mb-3">
                <Link
                  to="/startup-products"
                  className={`zippy-nav-link ${pathname === '/startup-products' && !activeTab && !activeSearchParams.get('stage') ? 'active' : ''}`}
                  {...dismissProps}
                >
                  <i className="bi bi-rocket-takeoff-fill" /> Own Sites, Apps &amp; Ideas
                </Link>
                <Link
                  to="/startup-products?tab=maintenance_checking"
                  className={`zippy-nav-link ${pathname === '/startup-products' && activeTab === 'maintenance_checking' ? 'active' : ''}`}
                  {...dismissProps}
                >
                  <i className="bi bi-wrench-adjustable-circle-fill" /> Startup Product Maint. Check
                </Link>
                <Link
                  to="/startup-products?tab=confirm_clients"
                  className={`zippy-nav-link ${pathname === '/startup-products' && activeTab === 'confirm_clients' ? 'active' : ''}`}
                  {...dismissProps}
                >
                  <i className="bi bi-person-check-fill" /> Product Confirm Clients
                </Link>
                {hasAnyRole(['maintenance_manager', 'manager', 'sales_manager', 'sales_executive', 'developer', 'web_developer', 'app_developer', 'ai_agent_developer']) && (
                  <NavLink
                    to="/startup-product-maintenance"
                    className={({ isActive }) => `zippy-nav-link ${isActive ? 'active' : ''}`}
                    {...dismissProps}
                  >
                    <i className="bi bi-life-preserver text-danger" /> Startup Product Clients Maint.
                  </NavLink>
                )}
                <Link
                  to="/startup-products?stage=idea"
                  className={`zippy-nav-link ${activeSearchParams.get('stage') === 'idea' ? 'active' : ''}`}
                  {...dismissProps}
                >
                  <i className="bi bi-lightbulb-fill" /> Startup Ideas Only
                </Link>
                <Link
                  to="/startup-products?stage=live_selling"
                  className={`zippy-nav-link ${activeSearchParams.get('stage') === 'live_selling' ? 'active' : ''}`}
                  {...dismissProps}
                >
                  <i className="bi bi-megaphone-fill" /> Live Marketing &amp; Sales
                </Link>
              </nav>
            </>
          )}

          {canStartupClientMaintOnly && (
            <>
              <div className="text-uppercase text-secondary fw-semibold px-2 mb-2" style={{ fontSize: '.72rem' }}>Product Clients Support</div>
              <nav className="d-flex flex-column gap-1 mb-3">
                <NavLink
                  to="/startup-product-maintenance"
                  className={({ isActive }) => `zippy-nav-link ${isActive ? 'active' : ''}`}
                  {...dismissProps}
                >
                  <i className="bi bi-life-preserver text-danger" /> Startup Product Clients Maint.
                </NavLink>
                <Link to="/existing-clients" className="zippy-nav-link" {...dismissProps}>
                  <i className="bi bi-shield-check" /> Custom Clients Maintenance
                </Link>
              </nav>
            </>
          )}

          {canAccountant && (
            <>
              <div className="text-uppercase text-secondary fw-semibold px-2 mb-2" style={{ fontSize: '.72rem' }}>Accountant Options</div>
              <nav className="d-flex flex-column gap-1 mb-3">
                <Link
                  to="/accountant?tab=zippy_office"
                  className={`zippy-nav-link ${inAccountantArea && activeAccountantTab === 'zippy_office' ? 'active' : ''}`}
                  {...dismissProps}
                >
                  <i className="bi bi-building-gear" /> Zippy Office
                </Link>
                <Link
                  to="/accountant?tab=clients_revenue"
                  className={`zippy-nav-link ${inAccountantArea && activeAccountantTab === 'clients_revenue' ? 'active' : ''}`}
                  {...dismissProps}
                >
                  <i className="bi bi-cash-stack" /> Clients Revenue
                </Link>
                <Link
                  to="/accountant?tab=remaining_balance"
                  className={`zippy-nav-link ${inAccountantArea && activeAccountantTab === 'remaining_balance' ? 'active' : ''}`}
                  {...dismissProps}
                >
                  <i className="bi bi-wallet2" /> Remaining Balance
                </Link>
              </nav>
            </>
          )}

          {canAdmin && (
            <>
              <div className="text-uppercase text-secondary fw-semibold px-2 mb-2" style={{ fontSize: '.72rem' }}>Executive Administration</div>
              <nav className="d-flex flex-column gap-1">
                <NavLink to="/ceo" end className={({ isActive }) => `zippy-nav-link ${isActive ? 'active' : ''}`} {...dismissProps}>
                  <i className="bi bi-speedometer2" /> CEO Command Center
                </NavLink>
                <NavLink to="/ceo/employees" className={({ isActive }) => `zippy-nav-link ${isActive ? 'active' : ''}`} {...dismissProps}>
                  <i className="bi bi-person-badge-fill" /> Employees &amp; Roles
                </NavLink>
                <NavLink to="/ceo/audit-logs" className={({ isActive }) => `zippy-nav-link ${isActive ? 'active' : ''}`} {...dismissProps}>
                  <i className="bi bi-shield-check" /> Audit Logs
                </NavLink>
              </nav>
            </>
          )}
        </div>

        <div className="border-top pt-3 mt-3 px-2">
          <div className="small fw-semibold">{user.name}</div>
          <span className="badge bg-primary-subtle text-primary mt-1">{user.primaryRole?.name || 'Employee'}</span>
        </div>
      </>
    );
  };

  return (
    <div className="d-flex min-vh-100">
      {networkBusy && <div className="zippy-top-progress" aria-hidden="true" />}

      {user && !hideSidebar && (
        <>
          <aside className="zippy-sidebar bg-body p-3 d-none d-lg-flex flex-column justify-content-between">
            {renderSidebarBody(false)}
          </aside>

          {mobileMenuOpen && (
            <div
              className="d-lg-none position-fixed top-0 start-0 end-0 bottom-0"
              style={{ zIndex: 1055, backgroundColor: 'rgba(15, 23, 42, 0.45)' }}
              onClick={() => setMobileMenuOpen(false)}
            >
              <aside
                className="zippy-sidebar bg-body p-3 d-flex flex-column justify-content-between h-100 shadow-lg overflow-y-auto"
                style={{ maxWidth: '82vw' }}
                onClick={(e) => e.stopPropagation()}
              >
                <div>
                  <div className="d-flex justify-content-between align-items-center pb-2 mb-3 border-bottom">
                    <span className="fw-bold">{user.primaryRole?.name || 'Role Menu'}</span>
                    <button type="button" className="btn-close" onClick={() => setMobileMenuOpen(false)} aria-label="Close" />
                  </div>
                  {renderSidebarBody(true)}
                </div>
              </aside>
            </div>
          )}
        </>
      )}

      <div className="flex-grow-1 d-flex flex-column min-w-0">
        {user && (
          <header className="bg-body border-bottom px-3 px-lg-4 py-2 d-flex align-items-center justify-content-between sticky-top" style={{ zIndex: 1020 }}>
            <div className="d-flex align-items-center gap-2 min-w-0">
              {!hideSidebar && (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary d-lg-none"
                  onClick={() => setMobileMenuOpen(true)}
                  aria-label="Open role navigation"
                >
                  <i className="bi bi-list" />
                </button>
              )}
              {showBackButton && (
                <button
                  type="button"
                  onClick={handleBack}
                  className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1 flex-shrink-0"
                  title={`Go ${backLabel}`}
                >
                  <i className="bi bi-arrow-left" />
                  <span>{backLabel}</span>
                </button>
              )}
              <Link to="/home" className="d-flex align-items-center gap-2 text-decoration-none d-lg-none flex-shrink-0">
                <img src="/images/zippy-icon.svg" width="28" height="28" alt="Zippy" />
              </Link>
              <span className="fw-semibold text-body text-truncate">{title}</span>
            </div>
            <div className="d-flex align-items-center gap-2">
              <Link to="/home" className="btn btn-sm btn-outline-secondary">
                <i className="bi bi-grid-1x2" /> <span className="d-none d-sm-inline">Company Home</span>
              </Link>
              <button type="button" onClick={toggleTheme} className="btn btn-sm btn-outline-secondary" title="Toggle Theme">
                <i className={`bi ${user.preferred_theme === 'dark' ? 'bi-sun-fill' : 'bi-moon-stars-fill'}`} />
              </button>

              <div className="position-relative">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary position-relative"
                  onClick={() => setNotifOpen((v) => !v)}
                  aria-expanded={notifOpen}
                  aria-label="Notifications"
                >
                  <i className="bi bi-bell-fill" />
                  {notifications.length > 0 && (
                    <span className="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger">
                      {notifications.length}
                    </span>
                  )}
                </button>
                {notifOpen && (
                  <>
                    <div
                      className="position-fixed top-0 start-0 end-0 bottom-0"
                      style={{ zIndex: 1039 }}
                      onClick={() => setNotifOpen(false)}
                    />
                    <div
                      className="card bg-body border shadow-lg p-2 position-absolute end-0 mt-2"
                      style={{ width: '340px', maxWidth: '90vw', maxHeight: '400px', overflowY: 'auto', zIndex: 1040 }}
                    >
                      <div className="d-flex justify-content-between align-items-center fw-semibold px-2 py-1 border-bottom mb-1">
                        <span>Notifications</span>
                        {notifications.length > 0 && (
                          <button type="button" onClick={markAllRead} className="btn btn-link btn-sm p-0 text-decoration-none">
                            Mark all read
                          </button>
                        )}
                      </div>
                      {notifications.length === 0 ? (
                        <div className="text-center text-secondary small py-3">No unread alerts.</div>
                      ) : (
                        notifications.map((n) => (
                          <div key={n.id} className="p-2 border-bottom small">
                            <div className="fw-semibold">{n.title}</div>
                            <div className="text-secondary mb-1">{n.message}</div>
                            <div className="d-flex justify-content-between">
                              {n.action_url && (
                                <Link to={n.action_url} onClick={() => setNotifOpen(false)} className="text-primary text-decoration-none">
                                  Open
                                </Link>
                              )}
                              <button type="button" onClick={() => markRead(n.id)} className="btn btn-link btn-sm p-0 text-secondary">
                                Mark read
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </>
                )}
              </div>

              <button type="button" onClick={handleLogout} className="btn btn-sm btn-outline-danger">
                <i className="bi bi-box-arrow-right" /> <span className="d-none d-sm-inline">Logout</span>
              </button>
            </div>
          </header>
        )}

        <main className="p-3 p-lg-4 flex-grow-1 zippy-page-enter">{children}</main>
      </div>
    </div>
  );
}
