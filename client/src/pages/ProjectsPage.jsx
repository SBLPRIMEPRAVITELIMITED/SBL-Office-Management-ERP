import React, { useEffect, useState } from 'react';
import { apiFetch, formatInr } from '../api/client.js';
import Layout from '../components/Layout.jsx';

export default function ProjectsPage() {
  const [projects, setProjects] = useState([]);
  useEffect(() => { apiFetch('/sales/projects').then((r) => setProjects(r.projects || [])).catch(() => {}); }, []);

  return (
    <Layout title="FINAL — Confirmed Projects & Delivery Handover">
      <div className="zippy-card bg-body p-4">
        <h5 className="fw-bold mb-3">Confirmed Projects (Project Won Records)</h5>
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead>
              <tr><th>Code</th><th>Project & Customer</th><th>Division</th><th>Team</th><th>Confirmed Value</th><th>Advance</th><th>Handover</th><th>Confirmed At</th></tr>
            </thead>
            <tbody>
              {projects.length === 0 ? (
                <tr><td colSpan={8} className="text-center text-secondary py-4">No confirmed projects yet.</td></tr>
              ) : (
                projects.map((p) => (
                  <tr key={p.id}>
                    <td className="fw-bold">{p.project_code}</td>
                    <td><div className="fw-semibold">{p.project_name}</div><div className="small text-secondary">{p.customer_name} ({p.phone_e164})</div></td>
                    <td>{p.division_name}</td>
                    <td className="small">Sales: {p.sales_exec_name}<br />Dev: {p.developer_name || '-'}</td>
                    <td className="fw-bold text-success">{formatInr(p.confirmed_amount)}</td>
                    <td><span className="badge bg-info-subtle text-info">{String(p.advance_payment_status).toUpperCase()}</span></td>
                    <td><span className="badge bg-success-subtle text-success">{String(p.handover_status).replace(/_/g, ' ').toUpperCase()}</span></td>
                    <td className="small text-secondary">{p.confirmed_at}</td>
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
