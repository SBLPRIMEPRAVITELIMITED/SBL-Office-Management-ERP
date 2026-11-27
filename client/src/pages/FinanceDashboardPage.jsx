import React, { useEffect, useState } from 'react';
import { apiFetch, formatInr } from '../api/client.js';
import Layout from '../components/Layout.jsx';

export default function FinanceDashboardPage() {
  const [data, setData] = useState({ projects: [], payments: [], totals: {} });
  const [form, setForm] = useState({ project_id: '', payment_type: 'advance', amount: '', payment_method: 'UPI / NEFT', reference_number: '' });
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = async () => {
    const res = await apiFetch('/finance/dashboard');
    setData(res);
    if (!form.project_id && res.projects?.length) {
      setForm((p) => ({ ...p, project_id: String(res.projects[0].id) }));
    }
  };
  useEffect(() => { load(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    setMsg(''); setErr('');
    try {
      await apiFetch('/finance/payments', { method: 'POST', body: form });
      setMsg('Payment recorded.');
      setForm((p) => ({ ...p, amount: '', reference_number: '' }));
      await load();
    } catch (e2) { setErr(e2.message); }
  };

  const t = data.totals || {};

  return (
    <Layout title="Finance & Payments Ledger">
      {msg && <div className="alert alert-success py-2">{msg}</div>}
      {err && <div className="alert alert-danger py-2">{err}</div>}
      <div className="row g-3 mb-4">
        <div className="col-md-3"><div className="zippy-card bg-body p-3"><div className="small text-secondary">Confirmed Revenue</div><div className="fs-4 fw-bold text-success">{formatInr(t.confirmed_revenue)}</div></div></div>
        <div className="col-md-3"><div className="zippy-card bg-body p-3"><div className="small text-secondary">Received Payments</div><div className="fs-4 fw-bold text-primary">{formatInr(t.received_payments)}</div></div></div>
        <div className="col-md-3"><div className="zippy-card bg-body p-3"><div className="small text-secondary">Pending Receivables</div><div className="fs-4 fw-bold text-warning">{formatInr(t.pending_receivables)}</div></div></div>
        <div className="col-md-3"><div className="zippy-card bg-body p-3"><div className="small text-secondary">Marketing Ad Spend</div><div className="fs-4 fw-bold text-danger">{formatInr(t.marketing_spend)}</div></div></div>
      </div>

      <div className="row g-4">
        <div className="col-lg-4">
          <div className="zippy-card bg-body p-4">
            <h5 className="fw-bold mb-3">Record Project Payment</h5>
            <form onSubmit={submit} className="row g-2">
              <div className="col-12">
                <select className="form-select" value={form.project_id} onChange={(e) => setForm({ ...form, project_id: e.target.value })} required>
                  <option value="">Select Project</option>
                  {data.projects.map((p) => <option key={p.id} value={p.id}>{p.project_code} — {p.project_name}</option>)}
                </select>
              </div>
              <div className="col-6">
                <select className="form-select" value={form.payment_type} onChange={(e) => setForm({ ...form, payment_type: e.target.value })}>
                  <option value="advance">Advance</option><option value="milestone">Milestone</option><option value="final">Final</option>
                </select>
              </div>
              <div className="col-6"><input type="number" className="form-control" placeholder="Amount *" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required /></div>
              <div className="col-6"><input className="form-control" value={form.payment_method} onChange={(e) => setForm({ ...form, payment_method: e.target.value })} required /></div>
              <div className="col-6"><input className="form-control" placeholder="Ref #" value={form.reference_number} onChange={(e) => setForm({ ...form, reference_number: e.target.value })} /></div>
              <div className="col-12 mt-2"><button className="btn btn-success w-100" type="submit">Record Payment</button></div>
            </form>
          </div>
        </div>
        <div className="col-lg-8">
          <div className="zippy-card bg-body p-4">
            <h5 className="fw-bold mb-3">Recent Payment Transactions</h5>
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead><tr><th>Date</th><th>Project</th><th>Type</th><th>Amount</th><th>Method / Ref</th></tr></thead>
                <tbody>
                  {data.payments.length === 0 ? (
                    <tr><td colSpan={5} className="text-center text-secondary py-3">No payments recorded yet.</td></tr>
                  ) : (
                    data.payments.map((p) => (
                      <tr key={p.id}>
                        <td className="small text-secondary">{p.paid_at}</td>
                        <td>{p.project_code}</td>
                        <td><span className="badge bg-info-subtle text-info">{String(p.payment_type).toUpperCase()}</span></td>
                        <td className="fw-bold text-success">{formatInr(p.amount)}</td>
                        <td className="small">{p.payment_method} · {p.reference_number || '-'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
