import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api/client.js';
import Layout from '../components/Layout.jsx';
import { COMPANY_MODULES } from '../config/zippyModules.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function CompanyHomePage() {
  const { user, hasAnyRole } = useAuth();
  const [summary, setSummary] = useState({
    today_leads: 0,
    calls_due_10m: 0,
    overdue_calls: 0,
    interested_leads: 0,
    confirmed_clients: 0,
    active_projects: 0,
    it_developers: {
      total: 0,
      web: 0,
      app: 0,
      ai_agent: 0,
      confirmed_pending_start: 0,
      in_development: 0,
      open_maintenance: 0,
    },
  });

  useEffect(() => {
    apiFetch('/home/summary')
      .then((res) => setSummary(res.summary || {}))
      .catch(() => {});
  }, []);

  const canAccessLeadsSales = hasAnyRole([
    'digital_marketing_manager',
    'digital_marketing_employee',
    'sales_manager',
    'sales_telecaller',
    'sales_executive',
    'finance_employee',
  ]);
  const canAccessItDevelopers = hasAnyRole([
    'developer',
    'web_developer',
    'app_developer',
    'ai_agent_developer',
  ]);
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
  if (!user?.isCeo && !roleSlugs.includes('developer')) {
    if (roleSlugs.includes('web_developer')) developerPath = '/it-developers/web';
    else if (roleSlugs.includes('app_developer')) developerPath = '/it-developers/app';
    else if (roleSlugs.includes('ai_agent_developer')) developerPath = '/it-developers/ai-agent';
  }

  return (
    <Layout title="Zippy Enterprises — Company App Home" hideSidebar>
      <div className="container py-4">
        <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center mb-4 gap-3">
          <div>
            <span className="badge bg-primary-subtle text-primary mb-2">ZIPPY ENTERPRISES PRIVATE LIMITED</span>
            <h2 className="fw-bold mb-1">Welcome, {user?.name}</h2>
            <p className="text-secondary mb-0">
              Role: <strong>{user?.primaryRole?.name || 'Employee'}</strong> · Company App Workspace
            </p>
          </div>
        </div>

        <div className="row g-4">
          {/* Active Box: Leads & Sales Management (No Developer Desk inside Leads & Sales) */}
          {canAccessLeadsSales && (
            <div className="col-lg-6">
              <Link to="/leads-sales" className="text-decoration-none text-body">
                <div className="zippy-module-box bg-body p-4 h-100 position-relative border-primary border-2">
                  <div className="d-flex justify-content-between align-items-start mb-3">
                    <div
                      className="rounded-4 bg-primary text-white d-flex align-items-center justify-content-center"
                      style={{ width: '56px', height: '56px' }}
                    >
                      <i className="bi bi-diagram-3-fill fs-3" />
                    </div>
                    <span className="badge bg-success-subtle text-success fs-6">Active Module</span>
                  </div>
                  <h4 className="fw-bold mb-2">Leads & Sales Management</h4>
                  <p className="text-secondary mb-3">
                    Digital Marketing, WhatsApp AI Automation, 10-Min Telecalling, Sales Executive,
                    Confirm Clients, Manager Deal Closure, Finance & CEO Control.
                  </p>
                  <div className="row g-2 text-center mb-3">
                    <div className="col-3">
                      <div className="p-2 rounded-3 bg-body-tertiary">
                        <div className="fw-bold fs-5">{summary.today_leads || 0}</div>
                        <div className="text-secondary" style={{ fontSize: '.72rem' }}>Today Leads</div>
                      </div>
                    </div>
                    <div className="col-3">
                      <div className="p-2 rounded-3 bg-body-tertiary">
                        <div className="fw-bold fs-5 text-warning">{summary.calls_due_10m || 0}</div>
                        <div className="text-secondary" style={{ fontSize: '.72rem' }}>10m Calls</div>
                      </div>
                    </div>
                    <div className="col-3">
                      <div className="p-2 rounded-3 bg-body-tertiary">
                        <div className="fw-bold fs-5 text-info">{summary.interested_leads || 0}</div>
                        <div className="text-secondary" style={{ fontSize: '.72rem' }}>Interested</div>
                      </div>
                    </div>
                    <div className="col-3">
                      <div className="p-2 rounded-3 bg-body-tertiary">
                        <div className="fw-bold fs-5 text-success">{summary.confirmed_clients ?? summary.active_projects ?? 0}</div>
                        <div className="text-secondary" style={{ fontSize: '.72rem' }}>Confirm Clients</div>
                      </div>
                    </div>
                  </div>
                  <div className="d-flex justify-content-between align-items-center pt-2 border-top">
                    <span className="text-primary fw-semibold">
                      Open Leads & Sales Management <i className="bi bi-arrow-right" />
                    </span>
                    <div className="d-flex gap-1">
                      {summary.submitted_pending_closure > 0 && (
                        <span className="badge bg-success">{summary.submitted_pending_closure} Ready to Close</span>
                      )}
                      {summary.overdue_calls > 0 && (
                        <span className="badge bg-danger sla-pulse">{summary.overdue_calls} Overdue SLA</span>
                      )}
                    </div>
                  </div>
                </div>
              </Link>
            </div>
          )}

          {/* Active Box: Developers Dashboard — Main Clients Success Dashboard for 3 Developer Tracks */}
          {canAccessItDevelopers && (
            <div className="col-lg-6">
              <Link to={developerPath} className="text-decoration-none text-body">
                <div className="zippy-module-box bg-body p-4 h-100 position-relative border-info border-2">
                  <div className="d-flex justify-content-between align-items-start mb-3">
                    <div
                      className="rounded-4 bg-info text-white d-flex align-items-center justify-content-center"
                      style={{ width: '56px', height: '56px' }}
                    >
                      <i className="bi bi-code-square fs-3" />
                    </div>
                    <span className="badge bg-info-subtle text-info fs-6">3 Developers · Clients Success</span>
                  </div>
                  <h4 className="fw-bold mb-2">Developers Dashboard</h4>
                  <p className="text-secondary mb-3">
                    Main Confirmed Clients workspace for Web Developer, App Developer & AI Agent Automation —
                    review sales-confirmed client requirements, start projects, submit deliverables & maintain systems.
                  </p>
                  <div className="row g-2 text-center mb-3">
                    <div className="col-3">
                      <div className="p-2 rounded-3 bg-body-tertiary">
                        <div className="fw-bold fs-5 text-info">{itStats.confirmed_pending_start || 0}</div>
                        <div className="text-secondary" style={{ fontSize: '.72rem' }}>Ready to Start</div>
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
                  <div className="d-flex justify-content-between align-items-center pt-2 border-top">
                    <span className="text-info fw-semibold">
                      Open Developers Dashboard <i className="bi bi-arrow-right" />
                    </span>
                    <div className="d-flex gap-2">
                      {itStats.open_maintenance > 0 && (
                        <span className="badge bg-warning text-dark">{itStats.open_maintenance} Tickets</span>
                      )}
                      <span className="badge bg-body-secondary text-body">{itStats.total || 0} Confirmed Clients</span>
                    </div>
                  </div>
                </div>
              </Link>
            </div>
          )}

          {/* Any future enabled modules */}
          {enabledExtraModules.map((mod) => (
            <div className="col-lg-6" key={mod.key}>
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
