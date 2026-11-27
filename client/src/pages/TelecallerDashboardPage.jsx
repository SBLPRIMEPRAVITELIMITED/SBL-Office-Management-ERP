import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch, formatInr } from '../api/client.js';
import Layout from '../components/Layout.jsx';

function SlaCountdown({ dueAt }) {
  const [tick, setTick] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const iso = String(dueAt || '').includes('T') ? dueAt : `${String(dueAt || '').replace(' ', 'T')}Z`;
  const diffSec = Math.floor((Date.parse(iso) - tick) / 1000);
  if (Number.isNaN(diffSec)) return <span className="badge bg-secondary">-</span>;
  if (diffSec <= 0) return <span className="badge bg-danger fs-6 sla-pulse">OVERDUE</span>;
  const mins = String(Math.floor(diffSec / 60)).padStart(2, '0');
  const secs = String(diffSec % 60).padStart(2, '0');
  return <span className={`badge fs-6 ${diffSec <= 120 ? 'bg-danger' : 'bg-warning text-dark'}`}>{mins}:{secs} left</span>;
}

export default function TelecallerDashboardPage() {
  const [data, setData] = useState({ due_within_10min: [], overdue_calls: [], completed_calls: [], callback_leads: [], interested_leads: [], counts: {} });

  const load = () => apiFetch('/telecaller/dashboard').then(setData).catch(() => {});
  useEffect(() => {
    load();
    const id = setInterval(load, 15000);
    return () => clearInterval(id);
  }, []);

  const c = data.counts || {};

  return (
    <Layout title="STEP 04 — 10-Minute Sales Calling Dashboard">
      <div className="row g-3 mb-4">
        <div className="col-6 col-md-3 col-xl"><div className="zippy-card bg-body p-3"><div className="small text-secondary">Due Within 10 Min</div><div className="fs-3 fw-bold text-warning">{c.pending_calls || 0}</div></div></div>
        <div className="col-6 col-md-3 col-xl"><div className="zippy-card bg-body p-3 border-danger"><div className="small text-danger fw-semibold">Overdue Calls</div><div className="fs-3 fw-bold text-danger">{c.overdue_calls || 0}</div></div></div>
        <div className="col-6 col-md-3 col-xl"><div className="zippy-card bg-body p-3"><div className="small text-secondary">Completed Calls</div><div className="fs-3 fw-bold text-success">{c.completed_calls || 0}</div></div></div>
        <div className="col-6 col-md-3 col-xl"><div className="zippy-card bg-body p-3"><div className="small text-secondary">Interested</div><div className="fs-3 fw-bold text-primary">{c.interested || 0}</div></div></div>
        <div className="col-6 col-md-3 col-xl"><div className="zippy-card bg-body p-3"><div className="small text-secondary">Callbacks / Not Int.</div><div className="fs-4 fw-bold">{c.callbacks || 0} / {c.not_interested || 0}</div></div></div>
      </div>

      {data.overdue_calls.length > 0 && (
        <div className="zippy-card bg-danger-subtle border-danger p-3 mb-4">
          <h5 className="fw-bold text-danger mb-3"><i className="bi bi-exclamation-octagon-fill me-1" /> Overdue Calls (Missed 10-Minute SLA)</h5>
          <div className="table-responsive">
            <table className="table table-sm align-middle mb-0">
              <thead><tr><th>Lead</th><th>Customer & Phone</th><th>Division / Model</th><th>Due Time</th><th>Telecaller</th><th /></tr></thead>
              <tbody>
                {data.overdue_calls.map((t) => (
                  <tr key={t.id}>
                    <td className="fw-bold">{t.lead_code}</td>
                    <td>{t.customer_name} ({t.phone_e164})</td>
                    <td>{t.division_name} / {t.model_name || '-'}</td>
                    <td className="text-danger fw-semibold">{t.due_at}</td>
                    <td>{t.telecaller_name || 'Unassigned'}</td>
                    <td className="text-end"><Link to={`/telecaller/leads/${t.lead_id}`} className="btn btn-sm btn-danger">Call Immediately</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="zippy-card bg-body p-4 mb-4">
        <h5 className="fw-bold mb-3"><i className="bi bi-stopwatch-fill text-warning me-1" /> Active 10-Minute Calling Queue</h5>
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead><tr><th>Countdown</th><th>Lead</th><th>Customer</th><th>Division / Project</th><th>Budget</th><th>Source</th><th /></tr></thead>
            <tbody>
              {data.due_within_10min.length === 0 ? (
                <tr><td colSpan={7} className="text-center text-secondary py-4">No calls currently waiting inside the 10-minute SLA queue.</td></tr>
              ) : (
                data.due_within_10min.map((t) => (
                  <tr key={t.id}>
                    <td><SlaCountdown dueAt={t.due_at} /></td>
                    <td className="fw-semibold">{t.lead_code}</td>
                    <td><div className="fw-semibold">{t.customer_name}</div><div className="small text-secondary">{t.phone_e164}</div></td>
                    <td><div>{t.division_name || '-'}</div><div className="small text-secondary">{t.model_name || '-'}</div></td>
                    <td>{t.expected_budget_range || (t.expected_budget_amount ? formatInr(t.expected_budget_amount) : '-')}</td>
                    <td><span className="badge bg-light text-dark border">{t.source_name}</span></td>
                    <td className="text-end"><Link to={`/telecaller/leads/${t.lead_id}`} className="btn btn-sm btn-primary">Open & Call</Link></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="row g-4">
        <div className="col-lg-6">
          <div className="zippy-card bg-body p-4 h-100">
            <h6 className="fw-bold mb-3">Interested & Developer-Requested Leads</h6>
            {data.interested_leads.length === 0 ? (
              <div className="text-secondary small">No interested leads yet.</div>
            ) : (
              data.interested_leads.map((l) => (
                <div key={l.id} className="d-flex justify-content-between align-items-center border-bottom py-2">
                  <div>
                    <div className="fw-semibold">{l.customer_name} <small className="text-secondary">({l.lead_code})</small></div>
                    <div className="small text-secondary">{l.division_name} · {String(l.lead_status).replace(/_/g, ' ').toUpperCase()}</div>
                  </div>
                  <Link to={`/telecaller/leads/${l.id}`} className="btn btn-sm btn-outline-primary">View</Link>
                </div>
              ))
            )}
          </div>
        </div>
        <div className="col-lg-6">
          <div className="zippy-card bg-body p-4 h-100">
            <h6 className="fw-bold mb-3">Recent Completed Calls & Callbacks</h6>
            {data.completed_calls.length === 0 ? (
              <div className="text-secondary small">No completed calls logged yet.</div>
            ) : (
              data.completed_calls.map((done) => (
                <div key={done.id} className="d-flex justify-content-between align-items-center border-bottom py-2">
                  <div>
                    <div className="fw-semibold">{done.customer_name}</div>
                    <div className="small text-secondary">Completed at {done.call_completed_at}</div>
                  </div>
                  <Link to={`/telecaller/leads/${done.lead_id}`} className="btn btn-sm btn-outline-secondary">Log</Link>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}
