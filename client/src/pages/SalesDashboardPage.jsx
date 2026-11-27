import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch, formatInr } from '../api/client.js';
import Layout from '../components/Layout.jsx';

export default function SalesDashboardPage() {
  const [data, setData] = useState({ pipeline_leads: [], overdue_escalations: [], projects: [] });

  useEffect(() => {
    apiFetch('/sales/dashboard').then(setData).catch(() => {});
  }, []);

  return (
    <Layout title="STEP 05 — Sales Executive & Finalization Dashboard">
      {data.overdue_escalations.length > 0 && (
        <div className="alert alert-danger d-flex justify-content-between align-items-center">
          <div><strong><i className="bi bi-bell-fill me-1" /> {data.overdue_escalations.length} Escalated Overdue Calling Task(s)</strong> require attention.</div>
          <Link to="/telecaller" className="btn btn-sm btn-danger">View Telecaller Queue</Link>
        </div>
      )}

      <div className="zippy-card bg-body p-4">
        <div className="d-flex justify-content-between align-items-center mb-3">
          <h5 className="fw-bold mb-0">Sales Pipeline (Interest, Price, Requirements & Developer Discussion Status)</h5>
          <Link to="/sales/projects" className="btn btn-sm btn-outline-success">View Confirmed Projects ({data.projects.length})</Link>
        </div>
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead>
              <tr><th>Lead</th><th>Customer</th><th>Division / Project</th><th>Expected / Proposed Price</th><th>Developer Discussion Status</th><th>Lead Status</th><th /></tr>
            </thead>
            <tbody>
              {data.pipeline_leads.length === 0 ? (
                <tr><td colSpan={7} className="text-center text-secondary py-4">No interested or developer-reviewed leads in the sales pipeline yet.</td></tr>
              ) : (
                data.pipeline_leads.map((l) => (
                  <tr key={l.id}>
                    <td className="fw-semibold">{l.lead_code}</td>
                    <td><div className="fw-semibold">{l.customer_name}</div><div className="small text-secondary">{l.phone_e164}</div></td>
                    <td><div>{l.division_name}</div><div className="small text-secondary">{l.model_name || '-'}</div></td>
                    <td>
                      <div>Exp: {l.expected_budget_amount ? formatInr(l.expected_budget_amount) : (l.expected_budget_range || '-')}</div>
                      {l.proposed_price && <div className="small text-success fw-semibold">Dev Proposed: {formatInr(l.proposed_price)}</div>}
                    </td>
                    <td>
                      {l.developer_discussion_required
                        ? <span className="badge bg-warning text-dark">YES — {String(l.dev_status || 'requested').replace(/_/g, ' ').toUpperCase()}</span>
                        : <span className="badge bg-secondary-subtle text-secondary">Not Required</span>}
                    </td>
                    <td><span className="badge bg-primary-subtle text-primary">{String(l.lead_status).replace(/_/g, ' ').toUpperCase()}</span></td>
                    <td className="text-end"><Link to={`/sales/leads/${l.id}`} className="btn btn-sm btn-success">Manage Quote & Finalize</Link></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </Layout>
  );
}
