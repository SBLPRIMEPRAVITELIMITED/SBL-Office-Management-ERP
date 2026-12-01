import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext.jsx';
import AccountantDashboardPage from './pages/AccountantDashboardPage.jsx';
import CeoAuditLogsPage from './pages/CeoAuditLogsPage.jsx';
import CeoDashboardPage from './pages/CeoDashboardPage.jsx';
import CeoEmployeesPage from './pages/CeoEmployeesPage.jsx';
import CompanyHomePage from './pages/CompanyHomePage.jsx';
import ExistingClientDetailPage from './pages/ExistingClientDetailPage.jsx';
import ExistingClientsPage from './pages/ExistingClientsPage.jsx';
import IntegrationsPage from './pages/IntegrationsPage.jsx';
import ItDeveloperProjectPage from './pages/ItDeveloperProjectPage.jsx';
import ItDevelopersHubPage from './pages/ItDevelopersHubPage.jsx';
import LeadDetailPage from './pages/LeadDetailPage.jsx';
import LeadsHubPage from './pages/LeadsHubPage.jsx';
import LeadsListPage from './pages/LeadsListPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import ManagerDashboardPage from './pages/ManagerDashboardPage.jsx';
import MarketingDashboardPage from './pages/MarketingDashboardPage.jsx';
import ProjectsPage from './pages/ProjectsPage.jsx';
import SalesDashboardPage from './pages/SalesDashboardPage.jsx';
import SalesLeadPage from './pages/SalesLeadPage.jsx';
import StartupProductsPage from './pages/StartupProductsPage.jsx';
import TelecallerDashboardPage from './pages/TelecallerDashboardPage.jsx';
import TelecallerLeadPage from './pages/TelecallerLeadPage.jsx';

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

function Protected({ roles = null, children }) {
  const { user, loading, hasAnyRole } = useAuth();
  if (loading) return <div className="p-5 text-center text-secondary">Loading Zippy Automation...</div>;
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
      <Route path="/finance" element={<Protected roles={['accountant', 'finance_employee']}><AccountantDashboardPage /></Protected>} />
      <Route path="/integrations" element={<Protected roles={['digital_marketing_manager']}><IntegrationsPage /></Protected>} />

      <Route path="/ceo" element={<Protected roles={['ceo']}><CeoDashboardPage /></Protected>} />
      <Route path="/ceo/divisions" element={<Navigate to="/ceo" replace />} />
      <Route path="/ceo/employees" element={<Protected roles={['ceo']}><CeoEmployeesPage /></Protected>} />
      <Route path="/ceo/audit-logs" element={<Protected roles={['ceo']}><CeoAuditLogsPage /></Protected>} />
      <Route path="*" element={<Navigate to="/home" replace />} />
    </Routes>
  );
}
