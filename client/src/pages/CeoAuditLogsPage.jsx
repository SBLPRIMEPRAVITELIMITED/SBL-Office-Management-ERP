import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api/client.js';
import Layout from '../components/Layout.jsx';

export default function CeoAuditLogsPage() {
  const [logs, setLogs] = useState([]);
  useEffect(() => { apiFetch('/ceo/audit-logs').then((r) => setLogs(r.logs || [])).catch(() => {}); }, []);

  return (
    <Layout title="CEO Admin — Immutable Audit Logs" backTo="/ceo">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <Link to="/ceo" className="btn btn-sm btn-outline-secondary">
          <i className="bi bi-arrow-left me-1" /> Back to CEO Command Center
        </Link>
      </div>
      <div className="zippy-card bg-body p-4">
        <h5 className="fw-bold mb-3">System Audit Trail</h5>
        <div className="table-responsive">
          <table className="table table-sm table-hover align-middle mb-0">
            <thead><tr><th>Timestamp</th><th>Actor</th><th>Action</th><th>Subject</th><th>IP</th></tr></thead>
            <tbody>
              {logs.length === 0 ? (
                <tr><td colSpan={5} className="text-center text-secondary py-4">No audit events recorded yet.</td></tr>
              ) : (
                logs.map((l) => (
                  <tr key={l.id}>
                    <td className="small text-secondary">{l.created_at}</td>
                    <td>{l.user_name || 'System'}</td>
                    <td><code>{l.action}</code></td>
                    <td className="small">{l.auditable_type ? `${l.auditable_type} #${l.auditable_id}` : '-'}</td>
                    <td className="small text-secondary">{l.ip_address || '-'}</td>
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
