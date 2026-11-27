import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch, formatInr } from '../api/client.js';
import Layout from '../components/Layout.jsx';

export default function DeveloperDashboardPage() {
  const [data, setData] = useState({ assignments: [], statuses: {} });
  const [statusFilter, setStatusFilter] = useState('');

  const load = (st = statusFilter) => {
    apiFetch(`/developer/assignments${st ? `?status=${st}` : ''}`).then(setData).catch(() => {});
  };
  useEffect(() => { load(); }, []);

  return (
    <Layout title="STEP 06 — Developer Discussion & Requirements Dashboard">
      <div className="mb-3">
        <h4 className="fw-bold mb-1">Developer Discussion Requests</h4>
        <p className="text-secondary mb-0">Customers who requested technical discussion during telecalling appear here with full context.</p>
      </div>

      <div className="mb-3 d-flex flex-wrap gap-2">
        <button className={`btn btn-sm ${!statusFilter ? 'btn-primary' : 'btn-outline-secondary'}`} onClick={() => { setStatusFilter(''); load(''); }}>
          All ({data.assignments.length})
        </button>
        {Object.entries(data.statuses).map(([key, label]) => (
          <button key={key} className={`btn btn-sm ${statusFilter === key ? 'btn-primary' : 'btn-outline-secondary'}`} onClick={() => { setStatusFilter(key); load(key); }}>
            {label}
          </button>
        ))}
      </div>

      <div className="zippy-card bg-body p-3">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead>
              <tr><th>Lead ID</th><th>Customer & Phone</th><th>Division / Project Model</th><th>Expected Budget</th><th>Assigned Dev</th><th>10-Stage Status</th><th>Proposal Price</th><th /></tr>
            </thead>
            <tbody>
              {data.assignments.length === 0 ? (
                <tr><td colSpan={8} className="text-center text-secondary py-4">No developer discussion requests found.</td></tr>
              ) : (
                data.assignments.map((item) => (
                  <tr key={item.id}>
                    <td className="fw-semibold">{item.lead_code}</td>
                    <td><div className="fw-semibold">{item.customer_name}</div><div className="small text-primary">{item.phone_e164}</div></td>
                    <td><div>{item.division_name || '-'}</div><div className="small text-secondary">{item.model_name || '-'}</div></td>
                    <td>{item.expected_budget_range || (item.expected_budget_amount ? formatInr(item.expected_budget_amount) : '-')}</td>
                    <td>{item.developer_name || 'Unassigned'}</td>
                    <td><span className="badge bg-info-subtle text-info">{data.statuses[item.status] || item.status}</span></td>
                    <td>{item.proposed_price ? <strong className="text-success">{formatInr(item.proposed_price)}</strong> : <span className="text-secondary small">Pending</span>}</td>
                    <td className="text-end"><Link to={`/developer/assignments/${item.id}`} className="btn btn-sm btn-primary">Open Discussion</Link></td>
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
