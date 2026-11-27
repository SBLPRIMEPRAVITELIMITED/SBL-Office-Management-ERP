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
  });

  useEffect(() => {
    apiFetch('/home/summary')
      .then((res) => setSummary(res.summary || {}))
      .catch(() => {});
  }, []);

  const rolePath = user?.primaryRole?.dashboard_route || '/leads-sales';
  const visibleModules = COMPANY_MODULES.filter((m) => hasAnyRole(m.roles));

  return (
    <Layout title="Zippy Enterprises — Company App Home" hideSidebar>
      <div className="container py-4">
        <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center mb-4 gap-3">
          <div>
            <span className="badge bg-primary-subtle text-primary mb-2">ZIPPY ENTERPRISES PRIVATE LIMITED</span>
            <h2 className="fw-bold mb-1">Welcome, {user?.name}</h2>
            <p className="text-secondary mb-0">
              Role: <strong>{user?.primaryRole?.name || 'Employee'}</strong> · Select an application module below.
            </p>
          </div>
          <Link to="/leads-sales" className="btn btn-primary">
            <i className="bi bi-box-arrow-in-right me-1" /> Open Leads & Sales Management
          </Link>
        </div>

        <div className="row g-4">
          <div className="col-lg-6">
            <Link to="/leads-sales" className="text-decoration-none text-body">
              <div className="zippy-module-box bg-body p-4 h-100 position-relative border-primary border-2">
                <div className="d-flex justify-content-between align-items-start mb-3">
                  <div className="rounded-4 bg-primary text-white d-flex align-items-center justify-content-center" style={{ width: '56px', height: '56px' }}>
                    <i className="bi bi-diagram-3-fill fs-3" />
                  </div>
                  <span className="badge bg-success-subtle text-success fs-6">Active Automation Suite</span>
                </div>
                <h4 className="fw-bold mb-2">Leads & Sales Management</h4>
                <p className="text-secondary mb-3">
                  Complete 7-step AI automation: Meta/Google Ads &rarr; Enquiry Capture &rarr; WhatsApp AI Bot &rarr;
                  10-Minute Sales Calling &rarr; Sales Executive &rarr; Developer Dashboard &rarr; Project Handover.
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
                    Enter Leads & Sales Management <i className="bi bi-arrow-right" />
                  </span>
                  {summary.overdue_calls > 0 && (
                    <span className="badge bg-danger sla-pulse">{summary.overdue_calls} Overdue SLA</span>
                  )}
                </div>
              </div>
            </Link>
          </div>

          <div className="col-lg-6">
            <Link to={rolePath} className="text-decoration-none text-body">
              <div className="zippy-module-box bg-body p-4 h-100">
                <div className="d-flex justify-content-between align-items-start mb-3">
                  <div className="rounded-4 text-white d-flex align-items-center justify-content-center" style={{ width: '56px', height: '56px', background: '#4f46e5' }}>
                    <i className="bi bi-person-workspace fs-3" />
                  </div>
                  <span className="badge bg-secondary-subtle text-secondary">{user?.primaryRole?.name}</span>
                </div>
                <h4 className="fw-bold mb-2">My Department Workspace</h4>
                <p className="text-secondary mb-4">
                  Jump straight to your assigned role dashboard, pending queue, and live action items.
                </p>
                <div className="d-flex justify-content-between align-items-center pt-3 border-top">
                  <span className="fw-semibold text-primary">Open My Dashboard <i className="bi bi-arrow-right" /></span>
                </div>
              </div>
            </Link>
          </div>

          {visibleModules.map((mod) => (
            <div className="col-md-4" key={mod.key}>
              <Link to={mod.path} className="text-decoration-none text-body">
                <div className="zippy-module-box bg-body p-4 h-100">
                  <div className="d-flex align-items-center gap-3 mb-2">
                    <i className={`bi ${mod.icon} fs-3 text-primary`} />
                    <h5 className="fw-bold mb-0">{mod.title}</h5>
                  </div>
                  <p className="text-secondary small mb-2">{mod.description}</p>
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
