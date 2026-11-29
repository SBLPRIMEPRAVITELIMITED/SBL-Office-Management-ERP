import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch, formatInr } from '../api/client.js';
import Layout from '../components/Layout.jsx';
import { DELIVERY_BADGE, TRACK_META } from '../config/developerTracks.js';

export default function SalesDashboardPage() {
  const [data, setData] = useState({ pipeline_leads: [], overdue_escalations: [], projects: [] });

  useEffect(() => {
    apiFetch('/sales/dashboard').then(setData).catch(() => {});
  }, []);

  return (
    <Layout title="STEP 05 — Sales Executive & Client Conversion Dashboard">
      {data.overdue_escalations.length > 0 && (
        <div className="alert alert-danger d-flex justify-content-between align-items-center">
          <div><strong><i className="bi bi-bell-fill me-1" /> {data.overdue_escalations.length} Escalated Overdue Calling Task(s)</strong> require attention.</div>
          <Link to="/telecaller" className="btn btn-sm btn-danger">View Telecaller Queue</Link>
        </div>
      )}

      <div className="zippy-card bg-body p-4">
        <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
          <div>
            <h5 className="fw-bold mb-0">Sales Pipeline (Interest, Pricing, Requirements & Confirm Clients)</h5>
            <div className="small text-secondary">Convert interested leads, capture full client requirements, and confirm clients directly to Developers.</div>
          </div>
          <Link to="/sales/confirm-clients" className="btn btn-sm btn-success fw-semibold">
            <i className="bi bi-person-check-fill me-1" /> Confirm Clients ({data.projects.length})
          </Link>
        </div>
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead>
              <tr>
                <th>Lead</th>
                <th>Customer</th>
                <th>Division / Project</th>
                <th>Expected / Quote Price</th>
                <th>Confirm Clients Status</th>
                <th>Lead Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.pipeline_leads.length === 0 ? (
                <tr><td colSpan={7} className="text-center text-secondary py-4">No interested leads in the sales pipeline yet.</td></tr>
              ) : (
                data.pipeline_leads.map((l) => {
                  const tm = l.confirmed_service_track ? TRACK_META[l.confirmed_service_track] : null;
                  const dbadge = l.it_delivery_status ? DELIVERY_BADGE[l.it_delivery_status] : null;
                  return (
                    <tr key={l.id}>
                      <td className="fw-semibold">{l.lead_code}</td>
                      <td>
                        <div className="fw-semibold">{l.customer_name}</div>
                        <div className="small text-secondary">{l.phone_e164}</div>
                      </td>
                      <td>
                        <div>{l.division_name}</div>
                        <div className="small text-secondary">{l.model_name || '-'}</div>
                      </td>
                      <td>
                        <div>Exp: {l.expected_budget_amount ? formatInr(l.expected_budget_amount) : (l.expected_budget_range || '-')}</div>
                        {l.latest_quote_amount && <div className="small text-success fw-semibold">Quoted: {formatInr(l.latest_quote_amount)}</div>}
                      </td>
                      <td>
                        {l.it_project_code && tm ? (
                          <div>
                            <span className={`badge bg-${tm.color}-subtle text-${tm.color} me-1`}>{tm.shortLabel}</span>
                            {dbadge && <span className={`badge ${dbadge.cls}`}>{dbadge.label}</span>}
                            <div className="small text-secondary">{l.it_project_code}</div>
                          </div>
                        ) : l.confirmed_project_code ? (
                          <span className="badge bg-success-subtle text-success">Confirmed · {l.confirmed_project_code}</span>
                        ) : (
                          <span className="badge bg-secondary-subtle text-secondary">Pending Client Confirmation</span>
                        )}
                      </td>
                      <td><span className="badge bg-primary-subtle text-primary">{String(l.lead_status).replace(/_/g, ' ').toUpperCase()}</span></td>
                      <td className="text-end">
                        <Link to={`/sales/leads/${l.id}`} className="btn btn-sm btn-success">
                          {l.lead_status === 'project_won' ? 'View / Update' : 'Requirements & Confirm'}
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </Layout>
  );
}
