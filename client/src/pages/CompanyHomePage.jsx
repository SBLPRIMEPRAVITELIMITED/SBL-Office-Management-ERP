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
    dev_discussions: 0,
    active_projects: 0,
    it_developers: {
      total: 0,
      web: 0,
      app: 0,
      ai_agent: 0,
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
    'developer',
    'finance_employee',
  ]);
  const canAccessItDevelopers = hasAnyRole([
    'developer',
    'web_developer',
    'app_developer',
    'ai_agent_developer',
    'sales_manager',
  ]);
  const enabledExtraModules = COMPANY_MODULES.filter((m) => m.enabled && hasAnyRole(m.roles));
  const itStats = summary.it_developers || { total: 0, web: 0, app: 0, ai_agent: 0, open_maintenance: 0 };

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
          {/* Active Box: Leads & Sales Management (Strictly Leads & Sales Roles) */}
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
                    Marketing, WhatsApp AI Automation, 10-Min Telecalling, Sales Executive, Developer Desk,
                    Finance & CEO Control.
                  </p>
                  <div className="row g-2 text-center mb-3">
                    <div className="col-3">
                      <div className="p-2 rounded-3 bg-body-tertiary">
                        <div className="fw-bold fs-5">{summary.today_leads}</div>
                        <div className="text-secondary" style={{ fontSize: '.72rem' }}>Today Leads</div>
                      </div>
                    </div>
                    <div className="col-3">
                      <div className="p-2 rounded-3 bg-body-tertiary">
                        <div className="fw-bold fs-5 text-warning">{summary.calls_due_10m}</div>
                        <div className="text-secondary" style={{ fontSize: '.72rem' }}>10m Calls</div>
                      </div>
                    </div>
                    <div className="col-3">
                      <div className="p-2 rounded-3 bg-body-tertiary">
                        <div className="fw-bold fs-5 text-info">{summary.dev_discussions}</div>
                        <div className="text-secondary" style={{ fontSize: '.72rem' }}>Dev Queue</div>
                      </div>
                    </div>
                    <div className="col-3">
                      <div className="p-2 rounded-3 bg-body-tertiary">
                        <div className="fw-bold fs-5 text-success">{summary.active_projects}</div>
                        <div className="text-secondary" style={{ fontSize: '.72rem' }}>Projects Won</div>
                      </div>
                    </div>
                  </div>
                  <div className="d-flex justify-content-between align-items-center pt-2 border-top">
                    <span className="text-primary fw-semibold">
                      Open Leads & Sales Management <i className="bi bi-arrow-right" />
                    </span>
                    {summary.overdue_calls > 0 && (
                      <span className="badge bg-danger sla-pulse">{summary.overdue_calls} Overdue SLA</span>
                    )}
                  </div>
                </div>
              </Link>
            </div>
          )}

          {/* Active Box: IT Service Developers (Web, App, AI Agent Automation) */}
          {canAccessItDevelopers && (
            <div className="col-lg-6">
              <Link to="/it-developers" className="text-decoration-none text-body">
                <div className="zippy-module-box bg-body p-4 h-100 position-relative border-info border-2">
                  <div className="d-flex justify-content-between align-items-start mb-3">
                    <div
                      className="rounded-4 bg-info text-white d-flex align-items-center justify-content-center"
                      style={{ width: '56px', height: '56px' }}
                    >
                      <i className="bi bi-code-square fs-3" />
                    </div>
                    <span className="badge bg-info-subtle text-info fs-6">3 Developer Tracks</span>
                  </div>
                  <h4 className="fw-bold mb-2">IT Service Developers</h4>
                  <p className="text-secondary mb-3">
                    Web Developer, App Developer & AI Agent Automation software workspaces — client project intake,
                    total requirements, project submission & maintenance services.
                  </p>
                  <div className="row g-2 text-center mb-3">
                    <div className="col-3">
                      <div className="p-2 rounded-3 bg-body-tertiary">
                        <div className="fw-bold fs-5 text-primary">{itStats.web}</div>
                        <div className="text-secondary" style={{ fontSize: '.72rem' }}>Web Dev</div>
                      </div>
                    </div>
                    <div className="col-3">
                      <div className="p-2 rounded-3 bg-body-tertiary">
                        <div className="fw-bold fs-5 text-success">{itStats.app}</div>
                        <div className="text-secondary" style={{ fontSize: '.72rem' }}>App Dev</div>
                      </div>
                    </div>
                    <div className="col-3">
                      <div className="p-2 rounded-3 bg-body-tertiary">
                        <div className="fw-bold fs-5 text-warning">{itStats.ai_agent}</div>
                        <div className="text-secondary" style={{ fontSize: '.72rem' }}>AI Agent</div>
                      </div>
                    </div>
                    <div className="col-3">
                      <div className="p-2 rounded-3 bg-body-tertiary">
                        <div className="fw-bold fs-5 text-danger">{itStats.open_maintenance}</div>
                        <div className="text-secondary" style={{ fontSize: '.72rem' }}>Open Tickets</div>
                      </div>
                    </div>
                  </div>
                  <div className="d-flex justify-content-between align-items-center pt-2 border-top">
                    <span className="text-info fw-semibold">
                      Open IT Service Developers <i className="bi bi-arrow-right" />
                    </span>
                    <span className="badge bg-body-secondary text-body">{itStats.total} Total Projects</span>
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

          {/* Placeholder box indicating future company modules */}
          <div className="col-lg-6">
            <div className="zippy-card bg-body p-4 h-100 border-dashed d-flex flex-column justify-content-center align-items-center text-center text-secondary">
              <div className="rounded-4 bg-body-tertiary d-flex align-items-center justify-content-center mb-3" style={{ width: '56px', height: '56px' }}>
                <i className="bi bi-plus-square-dotted fs-3" />
              </div>
              <h5 className="fw-bold text-body mb-1">More Company Management Modules</h5>
              <p className="small mb-0">
                Additional modules (HR, Inventory, Billing, Operations) will appear here as boxes when added.
              </p>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
