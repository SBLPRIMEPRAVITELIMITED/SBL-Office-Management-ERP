import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext.jsx';
import CeoAuditLogsPage from './pages/CeoAuditLogsPage.jsx';
import CeoDashboardPage from './pages/CeoDashboardPage.jsx';
import CeoDivisionsPage from './pages/CeoDivisionsPage.jsx';
import CeoEmployeesPage from './pages/CeoEmployeesPage.jsx';
import CompanyHomePage from './pages/CompanyHomePage.jsx';
import DeveloperAssignmentPage from './pages/DeveloperAssignmentPage.jsx';
import DeveloperDashboardPage from './pages/DeveloperDashboardPage.jsx';
import FinanceDashboardPage from './pages/FinanceDashboardPage.jsx';
import IntegrationsPage from './pages/IntegrationsPage.jsx';
import ItDeveloperProjectPage from './pages/ItDeveloperProjectPage.jsx';
import ItDevelopersHubPage from './pages/ItDevelopersHubPage.jsx';
import LeadDetailPage from './pages/LeadDetailPage.jsx';
import LeadsHubPage from './pages/LeadsHubPage.jsx';
import LeadsListPage from './pages/LeadsListPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import MarketingDashboardPage from './pages/MarketingDashboardPage.jsx';
import ProjectsPage from './pages/ProjectsPage.jsx';
import SalesDashboardPage from './pages/SalesDashboardPage.jsx';
import SalesLeadPage from './pages/SalesLeadPage.jsx';
import TelecallerDashboardPage from './pages/TelecallerDashboardPage.jsx';
import TelecallerLeadPage from './pages/TelecallerLeadPage.jsx';

function Protected({ roles = null, children }) {
  const { user, loading, hasAnyRole } = useAuth();
  if (loading) return <div className="p-5 text-center text-secondary">Loading Zippy Automation...</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !hasAnyRole(roles)) {
    return <div className="p-5 text-center text-danger fw-bold">403 — You are not authorized to access this department module.</div>;
  }
  return children;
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
          <Protected roles={['digital_marketing_manager', 'digital_marketing_employee', 'sales_manager', 'sales_telecaller', 'sales_executive', 'developer', 'finance_employee']}>
            <LeadsHubPage />
          </Protected>
        }
      />
      <Route
        path="/leads"
        element={
          <Protected roles={['digital_marketing_manager', 'digital_marketing_employee', 'sales_manager', 'sales_telecaller', 'sales_executive', 'developer', 'finance_employee']}>
            <LeadsListPage />
          </Protected>
        }
      />
      <Route
        path="/leads/:id"
        element={
          <Protected roles={['digital_marketing_manager', 'digital_marketing_employee', 'sales_manager', 'sales_telecaller', 'sales_executive', 'developer', 'finance_employee']}>
            <LeadDetailPage />
          </Protected>
        }
      />

      <Route
        path="/it-developers"
        element={
          <Protected roles={['developer', 'web_developer', 'app_developer', 'ai_agent_developer', 'sales_manager']}>
            <ItDevelopersHubPage activeTrack="all" />
          </Protected>
        }
      />
      <Route
        path="/it-developers/web"
        element={
          <Protected roles={['developer', 'web_developer', 'app_developer', 'ai_agent_developer', 'sales_manager']}>
            <ItDevelopersHubPage activeTrack="web_developer" />
          </Protected>
        }
      />
      <Route
        path="/it-developers/app"
        element={
          <Protected roles={['developer', 'web_developer', 'app_developer', 'ai_agent_developer', 'sales_manager']}>
            <ItDevelopersHubPage activeTrack="app_developer" />
          </Protected>
        }
      />
      <Route
        path="/it-developers/ai-agent"
        element={
          <Protected roles={['developer', 'web_developer', 'app_developer', 'ai_agent_developer', 'sales_manager']}>
            <ItDevelopersHubPage activeTrack="ai_agent_developer" />
          </Protected>
        }
      />
      <Route
        path="/it-developers/projects/:id"
        element={
          <Protected roles={['developer', 'web_developer', 'app_developer', 'ai_agent_developer', 'sales_manager']}>
            <ItDeveloperProjectPage />
          </Protected>
        }
      />

      <Route path="/marketing" element={<Protected roles={['digital_marketing_manager', 'digital_marketing_employee']}><MarketingDashboardPage /></Protected>} />
      <Route path="/telecaller" element={<Protected roles={['sales_manager', 'sales_telecaller']}><TelecallerDashboardPage /></Protected>} />
      <Route path="/telecaller/leads/:id" element={<Protected roles={['sales_manager', 'sales_telecaller']}><TelecallerLeadPage /></Protected>} />
      <Route path="/developer" element={<Protected roles={['sales_manager', 'developer']}><DeveloperDashboardPage /></Protected>} />
      <Route path="/developer/assignments/:id" element={<Protected roles={['sales_manager', 'developer']}><DeveloperAssignmentPage /></Protected>} />
      <Route path="/sales" element={<Protected roles={['sales_manager', 'sales_executive']}><SalesDashboardPage /></Protected>} />
      <Route path="/sales/leads/:id" element={<Protected roles={['sales_manager', 'sales_executive']}><SalesLeadPage /></Protected>} />
      <Route path="/sales/projects" element={<Protected roles={['sales_manager', 'sales_executive']}><ProjectsPage /></Protected>} />
      <Route path="/finance" element={<Protected roles={['finance_employee']}><FinanceDashboardPage /></Protected>} />
      <Route path="/integrations" element={<Protected roles={['digital_marketing_manager']}><IntegrationsPage /></Protected>} />

      <Route path="/ceo" element={<Protected roles={['ceo']}><CeoDashboardPage /></Protected>} />
      <Route path="/ceo/divisions" element={<Protected roles={['ceo']}><CeoDivisionsPage /></Protected>} />
      <Route path="/ceo/employees" element={<Protected roles={['ceo']}><CeoEmployeesPage /></Protected>} />
      <Route path="/ceo/audit-logs" element={<Protected roles={['ceo']}><CeoAuditLogsPage /></Protected>} />
      <Route path="*" element={<Navigate to="/home" replace />} />
    </Routes>
  );
}
