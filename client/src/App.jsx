import React, { Suspense, lazy, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext.jsx';

const AccountantDashboardPage = lazy(() => import('./pages/AccountantDashboardPage.jsx'));
const CeoAuditLogsPage = lazy(() => import('./pages/CeoAuditLogsPage.jsx'));
const CeoDashboardPage = lazy(() => import('./pages/CeoDashboardPage.jsx'));
const CeoEmployeesPage = lazy(() => import('./pages/CeoEmployeesPage.jsx'));
const CompanyHomePage = lazy(() => import('./pages/CompanyHomePage.jsx'));
const ExistingClientDetailPage = lazy(() => import('./pages/ExistingClientDetailPage.jsx'));
const ExistingClientsPage = lazy(() => import('./pages/ExistingClientsPage.jsx'));
const IntegrationsPage = lazy(() => import('./pages/IntegrationsPage.jsx'));
const ItDeveloperProjectPage = lazy(() => import('./pages/ItDeveloperProjectPage.jsx'));
const ItDevelopersHubPage = lazy(() => import('./pages/ItDevelopersHubPage.jsx'));
const LeadDetailPage = lazy(() => import('./pages/LeadDetailPage.jsx'));
const LeadsHubPage = lazy(() => import('./pages/LeadsHubPage.jsx'));
const LeadsListPage = lazy(() => import('./pages/LeadsListPage.jsx'));
const LoginPage = lazy(() => import('./pages/LoginPage.jsx'));
const ManagerDashboardPage = lazy(() => import('./pages/ManagerDashboardPage.jsx'));
const MarketingDashboardPage = lazy(() => import('./pages/MarketingDashboardPage.jsx'));
const MarketingDsaLeadsPage = lazy(() => import('./pages/MarketingDsaLeadsPage.jsx'));
const ProjectsPage = lazy(() => import('./pages/ProjectsPage.jsx'));
const SalesDashboardPage = lazy(() => import('./pages/SalesDashboardPage.jsx'));
const SalesLeadPage = lazy(() => import('./pages/SalesLeadPage.jsx'));
const StartupProductClientsMaintenancePage = lazy(() => import('./pages/StartupProductClientsMaintenancePage.jsx'));
const StartupProductsPage = lazy(() => import('./pages/StartupProductsPage.jsx'));
const TelecallerDashboardPage = lazy(() => import('./pages/TelecallerDashboardPage.jsx'));
const TelecallerLeadPage = lazy(() => import('./pages/TelecallerLeadPage.jsx'));

const LEADS_SALES_ROLES = [
  'digital_marketing_manager',
  'digital_marketing_employee',
  'sales_manager',
  'sales_telecaller',
  'sales_executive',
  'web_sales',
  'app_sales',
  'ai_agent_sales',
  'finance_employee',
];

const SALES_DASHBOARD_ROLES = [
  'sales_manager',
  'sales_executive',
  'web_sales',
  'app_sales',
  'ai_agent_sales',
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

const STARTUP_PRODUCTS_ROLES = [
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
];

const STARTUP_CLIENT_MAINTENANCE_ROLES = [
  'maintenance_manager',
  'manager',
  'sales_manager',
  'sales_executive',
  'developer',
  'web_developer',
  'app_developer',
  'ai_agent_developer',
];

function RouteFallbackSkeleton() {
  return (
    <div className="container-fluid p-4">
      <div className="zippy-skeleton mb-3" style={{ height: '42px', maxWidth: '380px' }} />
      <div className="row g-3 mb-4">
        {[1, 2, 3, 4].map((i) => (
          <div className="col-6 col-lg-3" key={i}>
            <div className="zippy-skeleton" style={{ height: '92px' }} />
          </div>
        ))}
      </div>
      <div className="zippy-skeleton" style={{ height: '240px' }} />
    </div>
  );
}

/**
 * Ensures any Bootstrap backdrop / body scroll lock is cleanly reset on route transitions
 * so pages can never get stuck behind faded overlays or frozen scroll state.
 */
function RouteOverlayCleanup() {
  const { pathname, search } = useLocation();

  useEffect(() => {
    document.querySelectorAll('.modal-backdrop, .offcanvas-backdrop').forEach((el) => el.remove());
    document.body.classList.remove('modal-open', 'offcanvas-backdrop');
    document.body.style.overflow = '';
    document.body.style.paddingRight = '';
  }, [pathname, search]);

  return null;
}

function Protected({ roles = null, children }) {
  const { user, loading, hasAnyRole } = useAuth();
  if (loading) return <RouteFallbackSkeleton />;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !hasAnyRole(roles)) {
    return <div className="p-5 text-center text-danger fw-bold">403 — You are not authorized to access this department module.</div>;
  }
  return children;
}

function DeveloperHubOrTrackRedirect() {
  const { user } = useAuth();
  const slugs = (user?.roles || []).map((r) => r.slug);
  if (!user?.isCeo && !slugs.includes('developer')) {
    if (slugs.includes('web_developer')) return <Navigate to="/it-developers/web" replace />;
    if (slugs.includes('app_developer')) return <Navigate to="/it-developers/app" replace />;
    if (slugs.includes('ai_agent_developer')) return <Navigate to="/it-developers/ai-agent" replace />;
  }
  return <ItDevelopersHubPage activeTrack="all" />;
}

export default function App() {
  return (
    <>
      <RouteOverlayCleanup />
      <Suspense fallback={<RouteFallbackSkeleton />}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<Navigate to="/home" replace />} />
          <Route path="/home" element={<Protected><CompanyHomePage /></Protected>} />
          <Route
            path="/leads-sales"
            element={
              <Protected roles={LEADS_SALES_ROLES}>
                <LeadsHubPage />
              </Protected>
            }
          />
          <Route
            path="/leads"
            element={
              <Protected roles={LEADS_SALES_ROLES}>
                <LeadsListPage />
              </Protected>
            }
          />
          <Route
            path="/leads/:id"
            element={
              <Protected roles={LEADS_SALES_ROLES}>
                <LeadDetailPage />
              </Protected>
            }
          />

          <Route
            path="/it-developers"
            element={
              <Protected roles={DEVELOPER_ROLES}>
                <DeveloperHubOrTrackRedirect />
              </Protected>
            }
          />
          <Route
            path="/it-developers/web"
            element={
              <Protected roles={['developer', 'web_developer']}>
                <ItDevelopersHubPage activeTrack="web_developer" />
              </Protected>
            }
          />
          <Route
            path="/it-developers/app"
            element={
              <Protected roles={['developer', 'app_developer']}>
                <ItDevelopersHubPage activeTrack="app_developer" />
              </Protected>
            }
          />
          <Route
            path="/it-developers/ai-agent"
            element={
              <Protected roles={['developer', 'ai_agent_developer']}>
                <ItDevelopersHubPage activeTrack="ai_agent_developer" />
              </Protected>
            }
          />
          <Route
            path="/it-developers/startup-products"
            element={
              <Protected roles={['developer']}>
                <ItDevelopersHubPage activeTrack="startup_product" />
              </Protected>
            }
          />
          <Route
            path="/it-developers/sbl-projects"
            element={
              <Protected roles={DEVELOPER_ROLES}>
                <ItDevelopersHubPage activeTrack="zippy_internal" />
              </Protected>
            }
          />
          <Route
            path="/it-developers/zippy-projects"
            element={
              <Protected roles={DEVELOPER_ROLES}>
                <ItDevelopersHubPage activeTrack="zippy_internal" />
              </Protected>
            }
          />
          <Route
            path="/it-developers/projects/:id"
            element={
              <Protected roles={DEVELOPER_ROLES}>
                <ItDeveloperProjectPage />
              </Protected>
            }
          />

          {/* Legacy /developer path shifted to Developers Dashboard */}
          <Route path="/developer" element={<Protected roles={DEVELOPER_ROLES}><Navigate to="/it-developers" replace /></Protected>} />
          <Route path="/developer/assignments/:id" element={<Protected roles={DEVELOPER_ROLES}><Navigate to="/it-developers" replace /></Protected>} />

          <Route path="/marketing" element={<Protected roles={['digital_marketing_manager', 'digital_marketing_employee']}><MarketingDashboardPage /></Protected>} />
          <Route path="/marketing/dsa-leads" element={<Protected roles={['digital_marketing_manager', 'digital_marketing_employee']}><MarketingDsaLeadsPage /></Protected>} />
          <Route path="/telecaller" element={<Protected roles={['sales_manager', 'sales_telecaller']}><TelecallerDashboardPage /></Protected>} />
          <Route path="/telecaller/leads/:id" element={<Protected roles={['sales_manager', 'sales_telecaller']}><TelecallerLeadPage /></Protected>} />
          <Route path="/sales" element={<Protected roles={SALES_DASHBOARD_ROLES}><SalesDashboardPage /></Protected>} />
          <Route path="/sales/leads/:id" element={<Protected roles={SALES_DASHBOARD_ROLES}><SalesLeadPage /></Protected>} />
          <Route path="/sales/confirm-clients" element={<Protected roles={SALES_DASHBOARD_ROLES}><ProjectsPage /></Protected>} />
          <Route path="/sales/projects" element={<Protected roles={SALES_DASHBOARD_ROLES}><ProjectsPage /></Protected>} />
          <Route path="/manager" element={<Protected roles={MANAGER_ROLES}><ManagerDashboardPage /></Protected>} />
          <Route path="/accountant" element={<Protected roles={['accountant', 'finance_employee']}><AccountantDashboardPage /></Protected>} />
          <Route path="/existing-clients" element={<Protected roles={EXISTING_CLIENTS_ROLES}><ExistingClientsPage /></Protected>} />
          <Route path="/existing-clients/:id" element={<Protected roles={EXISTING_CLIENTS_ROLES}><ExistingClientDetailPage /></Protected>} />
          <Route path="/startup-products" element={<Protected roles={STARTUP_PRODUCTS_ROLES}><StartupProductsPage /></Protected>} />
          <Route
            path="/startup-product-maintenance"
            element={
              <Protected roles={STARTUP_CLIENT_MAINTENANCE_ROLES}>
                <StartupProductClientsMaintenancePage />
              </Protected>
            }
          />
          <Route path="/finance" element={<Protected roles={['accountant', 'finance_employee']}><AccountantDashboardPage /></Protected>} />
          <Route path="/integrations" element={<Protected roles={['digital_marketing_manager']}><IntegrationsPage /></Protected>} />

          <Route path="/ceo" element={<Protected roles={['ceo']}><CeoDashboardPage /></Protected>} />
          <Route path="/ceo/divisions" element={<Navigate to="/ceo" replace />} />
          <Route path="/ceo/employees" element={<Protected roles={['ceo']}><CeoEmployeesPage /></Protected>} />
          <Route path="/ceo/audit-logs" element={<Protected roles={['ceo']}><CeoAuditLogsPage /></Protected>} />
          <Route path="*" element={<Navigate to="/home" replace />} />
        </Routes>
      </Suspense>
    </>
  );
}
