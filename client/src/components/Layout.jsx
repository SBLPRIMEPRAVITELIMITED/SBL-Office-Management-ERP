import React from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

const LEADS_SALES_ROLES = [
  'digital_marketing_manager',
  'digital_marketing_employee',
  'sales_manager',
  'sales_telecaller',
  'sales_executive',
  'finance_employee',
];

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

export default function Layout({ title = 'ZIPPY ENTERPRISES PRIVATE LIMITED', hideSidebar = false, children }) {
  const { user, notifications, logout, toggleTheme, markRead, hasAnyRole } = useAuth();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const activeSearchParams = new URLSearchParams(search);
  const activeExistingTrack = activeSearchParams.get('track') || '';
  const activeAccountantTab = activeSearchParams.get('tab') || 'zippy_office';

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const inDevelopersArea = pathname.startsWith('/it-developers');
  const inManagerArea = pathname.startsWith('/manager');
  const inExistingClientsArea = pathname.startsWith('/existing-clients');
  const inSalesArea = pathname.startsWith('/sales') || pathname.startsWith('/telecaller');
  const inAccountantArea = pathname.startsWith('/accountant') || pathname.startsWith('/finance');
  const inAdminArea = pathname.startsWith('/ceo');
  const inMarketingArea = !inDevelopersArea && !inManagerArea && !inExistingClientsArea && !inSalesArea && !inAccountantArea && !inAdminArea;

  const canMarketing = inMarketingArea && hasAnyRole(['digital_marketing_manager', 'digital_marketing_employee']);
  const canSales = inSalesArea && hasAnyRole(['sales_manager', 'sales_executive', 'sales_telecaller']);
  const canDevelopers = inDevelopersArea && hasAnyRole(DEVELOPER_ROLES);
  const canManager = inManagerArea && hasAnyRole(MANAGER_ROLES);
  const canExistingClients = inExistingClientsArea && hasAnyRole(EXISTING_CLIENTS_ROLES);
  const canAccountant = inAccountantArea && hasAnyRole(['accountant', 'finance_employee']);
  const canAdmin = inAdminArea && Boolean(user?.isCeo);
  const canAllDevTracks = hasAnyRole(['developer']);
  const roleSlugs = (user?.roles || []).map((r) => r.slug);
  const canAllExistingTracks =
    Boolean(user?.isCeo) ||
    ['developer', 'manager', 'sales_manager', 'finance_employee', 'maintenance_manager'].some((r) =>
      roleSlugs.includes(r)
    );

  return (
    <div className="d-flex min-vh-100">
      {user && !hideSidebar && (
        <aside className="zippy-sidebar bg-body p-3 d-none d-lg-flex flex-column justify-content-between">
          <div>
            <Link to="/home" className="d-flex align-items-center gap-2 text-decoration-none mb-4 px-2">
              <img src="/images/zippy-icon.svg" width="36" height="36" alt="Zippy" />
              <div>
                <div className="fw-bold text-body lh-1">ZIPPY</div>
                <small className="text-secondary" style={{ fontSize: '.7rem' }}>ENTERPRISES PVT LTD</small>
              </div>
            </Link>

            <div className="text-uppercase text-secondary fw-semibold px-2 mb-2" style={{ fontSize: '.72rem' }}>Company App</div>
            <nav className="d-flex flex-column gap-1 mb-3">
              <NavLink to="/home" className={({ isActive }) => `zippy-nav-link ${isActive ? 'active' : ''}`}>
                <i className="bi bi-grid-1x2-fill" /> Company Home
              </NavLink>
            </nav>

            {canMarketing && (
              <>
                <div className="text-uppercase text-secondary fw-semibold px-2 mb-2" style={{ fontSize: '.72rem' }}>Digital Marketing &amp; Leads</div>
                <nav className="d-flex flex-column gap-1 mb-3">
                  <NavLink to="/marketing" className={({ isActive }) => `zippy-nav-link ${isActive ? 'active' : ''}`}>
                    <i className="bi bi-megaphone-fill" /> Ad Campaigns &amp; Leads
                  </NavLink>
                  <NavLink to="/leads" className={({ isActive }) => `zippy-nav-link ${isActive ? 'active' : ''}`}>
                    <i className="bi bi-people-fill" /> All Captured Ad Leads
                  </NavLink>
                  <NavLink to="/leads-sales" className={({ isActive }) => `zippy-nav-link ${isActive ? 'active' : ''}`}>
                    <i className="bi bi-diagram-3-fill" /> Leads Funnel Overview
                  </NavLink>
                  {hasAnyRole(['digital_marketing_manager']) && (
                    <NavLink to="/integrations" className={({ isActive }) => `zippy-nav-link ${isActive ? 'active' : ''}`}>
                      <i className="bi bi-plug-fill" /> API Integrations
                    </NavLink>
                  )}
                </nav>
              </>
            )}

            {canSales && (
              <>
                <div className="text-uppercase text-secondary fw-semibold px-2 mb-2" style={{ fontSize: '.72rem' }}>Sales Role Workspace</div>
                <nav className="d-flex flex-column gap-1 mb-3">
                  {hasAnyRole(['sales_manager', 'sales_executive']) && (
                    <>
                      <Link
                        to="/sales"
                        className={`zippy-nav-link ${pathname === '/sales' && !activeExistingTrack ? 'active' : ''}`}
                      >
                        <i className="bi bi-briefcase-fill" /> All Sales Leads
                      </Link>
                      <Link
                        to="/sales?track=web_developer"
                        className={`zippy-nav-link ${activeExistingTrack === 'web_developer' ? 'active' : ''}`}
                      >
                        <i className="bi bi-globe2" /> Web Dev Ad Leads
                      </Link>
                      <Link
                        to="/sales?track=app_developer"
                        className={`zippy-nav-link ${activeExistingTrack === 'app_developer' ? 'active' : ''}`}
                      >
                        <i className="bi bi-phone-fill" /> App Dev Ad Leads
                      </Link>
                      <Link
                        to="/sales?track=ai_agent_developer"
                        className={`zippy-nav-link ${activeExistingTrack === 'ai_agent_developer' ? 'active' : ''}`}
                      >
                        <i className="bi bi-robot" /> AI Agent Ad Leads
                      </Link>
                      <NavLink to="/sales/confirm-clients" className={({ isActive }) => `zippy-nav-link ${isActive ? 'active' : ''}`}>
                        <i className="bi bi-person-check-fill" /> Confirm Clients
                      </NavLink>
                    </>
                  )}
                  {hasAnyRole(['sales_manager', 'sales_telecaller']) && (
                    <NavLink to="/telecaller" className={({ isActive }) => `zippy-nav-link ${isActive ? 'active' : ''}`}>
                      <i className="bi bi-telephone-outbound-fill" /> 10-Min Calling SLA
                    </NavLink>
                  )}
                </nav>
              </>
            )}

            {canDevelopers && (
              <>
                <div className="text-uppercase text-secondary fw-semibold px-2 mb-2" style={{ fontSize: '.72rem' }}>Developers — Clients Success</div>
                <nav className="d-flex flex-column gap-1 mb-3">
                  {canAllDevTracks && (
                    <NavLink to="/it-developers" end className={({ isActive }) => `zippy-nav-link ${isActive ? 'active' : ''}`}>
                      <i className="bi bi-check2-circle" /> Confirmed Clients Hub
                    </NavLink>
                  )}
                  {hasAnyRole(['developer', 'web_developer']) && (
                    <NavLink to="/it-developers/web" className={({ isActive }) => `zippy-nav-link ${isActive ? 'active' : ''}`}>
                      <i className="bi bi-globe2" /> Web Developer
                    </NavLink>
                  )}
                  {hasAnyRole(['developer', 'app_developer']) && (
                    <NavLink to="/it-developers/app" className={({ isActive }) => `zippy-nav-link ${isActive ? 'active' : ''}`}>
                      <i className="bi bi-phone-fill" /> App Developer
                    </NavLink>
                  )}
                  {hasAnyRole(['developer', 'ai_agent_developer']) && (
                    <NavLink to="/it-developers/ai-agent" className={({ isActive }) => `zippy-nav-link ${isActive ? 'active' : ''}`}>
                      <i className="bi bi-robot" /> AI Agent Automation
                    </NavLink>
                  )}
                </nav>
              </>
            )}

            {canManager && (
              <>
                <div className="text-uppercase text-secondary fw-semibold px-2 mb-2" style={{ fontSize: '.72rem' }}>Manager Workspace</div>
                <nav className="d-flex flex-column gap-1 mb-3">
                  <Link
                    to="/manager"
                    className={`zippy-nav-link ${pathname === '/manager' && !activeExistingTrack ? 'active' : ''}`}
                  >
                    <i className="bi bi-cash-coin" /> All Project Roles
                  </Link>
                  <Link
                    to="/manager?track=web_developer"
                    className={`zippy-nav-link ${activeExistingTrack === 'web_developer' ? 'active' : ''}`}
                  >
                    <i className="bi bi-globe2" /> Web Dev Projects
                  </Link>
                  <Link
                    to="/manager?track=app_developer"
                    className={`zippy-nav-link ${activeExistingTrack === 'app_developer' ? 'active' : ''}`}
                  >
                    <i className="bi bi-phone-fill" /> App Dev Projects
                  </Link>
                  <Link
                    to="/manager?track=ai_agent_developer"
                    className={`zippy-nav-link ${activeExistingTrack === 'ai_agent_developer' ? 'active' : ''}`}
                  >
                    <i className="bi bi-robot" /> AI Agent Projects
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
                      className={`zippy-nav-link ${pathname === '/existing-clients' && !activeExistingTrack ? 'active' : ''}`}
                    >
                      <i className="bi bi-shield-check" /> All Existing Clients
                    </Link>
                  )}
                  {(canAllExistingTracks || roleSlugs.includes('web_developer')) && (
                    <Link
                      to="/existing-clients?track=web_developer"
                      className={`zippy-nav-link ${activeExistingTrack === 'web_developer' ? 'active' : ''}`}
                    >
                      <i className="bi bi-globe2" /> Total Websites
                    </Link>
                  )}
                  {(canAllExistingTracks || roleSlugs.includes('app_developer')) && (
                    <Link
                      to="/existing-clients?track=app_developer"
                      className={`zippy-nav-link ${activeExistingTrack === 'app_developer' ? 'active' : ''}`}
                    >
                      <i className="bi bi-phone-fill" /> Mobile Apps
                    </Link>
                  )}
                  {(canAllExistingTracks || roleSlugs.includes('ai_agent_developer')) && (
                    <Link
                      to="/existing-clients?track=ai_agent_developer"
                      className={`zippy-nav-link ${activeExistingTrack === 'ai_agent_developer' ? 'active' : ''}`}
                    >
                      <i className="bi bi-robot" /> AI Agent Automation
                    </Link>
                  )}
                </nav>
              </>
            )}

            {canAccountant && (
              <>
                <div className="text-uppercase text-secondary fw-semibold px-2 mb-2" style={{ fontSize: '.72rem' }}>Accountant Options</div>
                <nav className="d-flex flex-column gap-1 mb-3">
                  <Link
                    to="/accountant?tab=zippy_office"
                    className={`zippy-nav-link ${pathname === '/accountant' && activeAccountantTab === 'zippy_office' ? 'active' : ''}`}
                  >
                    <i className="bi bi-building-gear" /> Zippy Office
                  </Link>
                  <Link
                    to="/accountant?tab=clients_revenue"
                    className={`zippy-nav-link ${pathname === '/accountant' && activeAccountantTab === 'clients_revenue' ? 'active' : ''}`}
                  >
                    <i className="bi bi-cash-stack" /> Clients Revenue
                  </Link>
                  <Link
                    to="/accountant?tab=remaining_balance"
                    className={`zippy-nav-link ${pathname === '/accountant' && activeAccountantTab === 'remaining_balance' ? 'active' : ''}`}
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
                  {user.isCeo && (
                    <>
                      <NavLink to="/ceo" end className={({ isActive }) => `zippy-nav-link ${isActive ? 'active' : ''}`}>
                        <i className="bi bi-speedometer2" /> CEO Command Center
                      </NavLink>
                      <NavLink to="/ceo/employees" className={({ isActive }) => `zippy-nav-link ${isActive ? 'active' : ''}`}>
                        <i className="bi bi-person-badge-fill" /> Employees & Roles
                      </NavLink>
                      <NavLink to="/ceo/audit-logs" className={({ isActive }) => `zippy-nav-link ${isActive ? 'active' : ''}`}>
                        <i className="bi bi-shield-check" /> Audit Logs
                      </NavLink>
                    </>
                  )}
                </nav>
              </>
            )}
          </div>

          <div className="border-top pt-3 mt-3 px-2">
            <div className="small fw-semibold">{user.name}</div>
            <div className="text-secondary" style={{ fontSize: '.78rem' }}>{user.primaryRole?.name || 'Employee'}</div>
          </div>
        </aside>
      )}

      <div className="flex-grow-1 d-flex flex-column min-w-0">
        {user && (
          <header className="bg-body border-bottom px-3 px-lg-4 py-2 d-flex align-items-center justify-content-between sticky-top">
            <div className="d-flex align-items-center gap-2">
              <Link to="/home" className="d-flex align-items-center gap-2 text-decoration-none d-lg-none">
                <img src="/images/zippy-icon.svg" width="28" height="28" alt="Zippy" />
              </Link>
              <span className="fw-semibold text-body">{title}</span>
            </div>
            <div className="d-flex align-items-center gap-2">
              <Link to="/home" className="btn btn-sm btn-outline-secondary">
                <i className="bi bi-grid-1x2" /> <span className="d-none d-sm-inline">Company Home</span>
              </Link>
              <button type="button" onClick={toggleTheme} className="btn btn-sm btn-outline-secondary" title="Toggle Theme">
                <i className={`bi ${user.preferred_theme === 'dark' ? 'bi-sun-fill' : 'bi-moon-stars-fill'}`} />
              </button>

              <div className="dropdown">
                <button className="btn btn-sm btn-outline-secondary position-relative" data-bs-toggle="dropdown">
                  <i className="bi bi-bell-fill" />
                  {notifications.length > 0 && (
                    <span className="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger">
                      {notifications.length}
                    </span>
                  )}
                </button>
                <div className="dropdown-menu dropdown-menu-end p-2 shadow" style={{ width: '340px', maxHeight: '400px', overflowY: 'auto' }}>
                  <div className="fw-semibold px-2 py-1 border-bottom mb-1">Notifications</div>
                  {notifications.length === 0 ? (
                    <div className="text-center text-secondary small py-3">No unread alerts.</div>
                  ) : (
                    notifications.map((n) => (
                      <div key={n.id} className="p-2 border-bottom small">
                        <div className="fw-semibold">{n.title}</div>
                        <div className="text-secondary mb-1">{n.message}</div>
                        <div className="d-flex justify-content-between">
                          {n.action_url && <Link to={n.action_url} className="text-primary text-decoration-none">Open</Link>}
                          <button type="button" onClick={() => markRead(n.id)} className="btn btn-link btn-sm p-0 text-secondary">Mark read</button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <button type="button" onClick={handleLogout} className="btn btn-sm btn-outline-danger">
                <i className="bi bi-box-arrow-right" /> <span className="d-none d-sm-inline">Logout</span>
              </button>
            </div>
          </header>
        )}

        <main className="p-3 p-lg-4 flex-grow-1">{children}</main>
      </div>
    </div>
  );
}
