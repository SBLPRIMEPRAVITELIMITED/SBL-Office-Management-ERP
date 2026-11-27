import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { apiFetch, formatInr } from '../api/client.js';
import Layout from '../components/Layout.jsx';

export default function SalesLeadPage() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [form, setForm] = useState({
    project_name: '', proposed_amount: '', final_amount: '', negotiation_status: 'initial',
    customer_approval_status: 'pending', final_sales_status: 'project_pending',
    advance_payment_status: 'unpaid', advance_amount: '', handover_status: 'pending_handover', notes: '',
  });
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = async () => {
    const res = await apiFetch(`/sales/leads/${id}`);
    setData(res);
    const req = res.requirement;
    const lead = res.lead;
    setForm((prev) => ({
      ...prev,
      project_name: req?.project_name || `${lead.model_name || 'Project'} - ${lead.customer_name}`,
      proposed_amount: req?.proposed_price || lead.expected_budget_amount || 0,
      final_amount: req?.proposed_price || lead.expected_budget_amount || 0,
    }));
  };

  useEffect(() => { load(); }, [id]);

  if (!data) return <Layout title="Sales Finalization"><div className="text-secondary">Loading...</div></Layout>;

  const { lead, developer_assignment: devAssign, requirement: req, quotations } = data;

  const submit = async (e) => {
    e.preventDefault();
    setMsg(''); setErr('');
    try {
      const res = await apiFetch(`/sales/leads/${id}/finalize`, { method: 'POST', body: form });
      setMsg(`Quotation ${res.quotation.quotation_number} saved (${res.quotation.final_sales_status}).`);
      await load();
    } catch (e2) { setErr(e2.message); }
  };

  return (
    <Layout title={`FINAL — Sales Finalization: ${lead.lead_code}`}>
      {msg && <div className="alert alert-success py-2">{msg}</div>}
      {err && <div className="alert alert-danger py-2">{err}</div>}

      <div className="row g-4">
        <div className="col-lg-5">
          <div className="zippy-card bg-body p-4 mb-4">
            <h4 className="fw-bold mb-1">{lead.customer_name}</h4>
            <div className="text-secondary mb-3">{lead.phone_e164} · {lead.division_name} / {lead.model_name}</div>
            {lead.developer_discussion_required ? (
              <div className="alert alert-warning py-2 small">
                <strong>Developer Discussion Status:</strong> {String(devAssign?.status || 'requested').replace(/_/g, ' ').toUpperCase()}
              </div>
            ) : null}
            {req ? (
              <>
                <h6 className="fw-bold mt-3">Developer Submitted Scope</h6>
                <p className="mb-1"><strong>Project:</strong> {req.project_name}</p>
                <p className="mb-1"><strong>Proposed Price:</strong> {formatInr(req.proposed_price)}</p>
                <p className="mb-1"><strong>Timeline:</strong> {req.delivery_timeline}</p>
                <p className="small text-secondary mb-0">{req.project_description}</p>
              </>
            ) : (
              <p className="small text-secondary mb-0"><strong>Initial Requirements:</strong> {lead.requirements_summary || 'Captured during telecalling.'}</p>
            )}
          </div>

          <div className="zippy-card bg-body p-4">
            <h6 className="fw-bold mb-3">Quotation History</h6>
            {quotations.length === 0 ? <div className="text-secondary small">No quotations yet.</div> : quotations.map((q) => (
              <div key={q.id} className="border-bottom py-2 small">
                <div className="d-flex justify-content-between">
                  <strong>{q.quotation_number}</strong>
                  <span className="badge bg-primary-subtle text-primary">{String(q.final_sales_status).replace(/_/g, ' ').toUpperCase()}</span>
                </div>
                <div>Final Amount: <strong>{formatInr(q.final_amount)}</strong> ({q.negotiation_status})</div>
              </div>
            ))}
          </div>
        </div>

        <div className="col-lg-7">
          <div className="zippy-card bg-body p-4">
            <h5 className="fw-bold mb-3">Sales Finalization & Project Handover Form</h5>
            <form onSubmit={submit} className="row g-3">
              <div className="col-12"><label className="form-label small fw-semibold">Project Title</label><input className="form-control" value={form.project_name} onChange={(e) => setForm({ ...form, project_name: e.target.value })} /></div>
              <div className="col-md-6"><label className="form-label small fw-semibold">Proposed Price (INR)</label><input type="number" className="form-control" value={form.proposed_amount} onChange={(e) => setForm({ ...form, proposed_amount: e.target.value })} /></div>
              <div className="col-md-6"><label className="form-label small fw-semibold">Final Quotation Amount (INR) *</label><input type="number" className="form-control" value={form.final_amount} onChange={(e) => setForm({ ...form, final_amount: e.target.value })} required /></div>
              <div className="col-md-4">
                <label className="form-label small fw-semibold">Negotiation Status *</label>
                <select className="form-select" value={form.negotiation_status} onChange={(e) => setForm({ ...form, negotiation_status: e.target.value })}>
                  <option value="initial">Initial</option><option value="negotiating">Negotiating</option><option value="agreed">Agreed</option><option value="rejected">Rejected</option>
                </select>
              </div>
              <div className="col-md-4">
                <label className="form-label small fw-semibold">Customer Approval *</label>
                <select className="form-select" value={form.customer_approval_status} onChange={(e) => setForm({ ...form, customer_approval_status: e.target.value })}>
                  <option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option>
                </select>
              </div>
              <div className="col-md-4">
                <label className="form-label small fw-semibold">Final Sales Status *</label>
                <select className="form-select fw-bold" value={form.final_sales_status} onChange={(e) => setForm({ ...form, final_sales_status: e.target.value })}>
                  <option value="project_pending">Project Pending</option>
                  <option value="price_negotiation">Price Negotiation</option>
                  <option value="followup_required">Follow-up Required</option>
                  <option value="project_won">Project Won (Create Project + Notify CEO)</option>
                  <option value="customer_rejected">Customer Rejected</option>
                </select>
              </div>
              <div className="col-md-4">
                <label className="form-label small fw-semibold">Advance Payment Status</label>
                <select className="form-select" value={form.advance_payment_status} onChange={(e) => setForm({ ...form, advance_payment_status: e.target.value })}>
                  <option value="unpaid">Unpaid</option><option value="partial">Partial Advance</option><option value="paid">Paid</option>
                </select>
              </div>
              <div className="col-md-4"><label className="form-label small fw-semibold">Advance Amount (INR)</label><input type="number" className="form-control" value={form.advance_amount} onChange={(e) => setForm({ ...form, advance_amount: e.target.value })} /></div>
              <div className="col-md-4">
                <label className="form-label small fw-semibold">Handover Status</label>
                <select className="form-select" value={form.handover_status} onChange={(e) => setForm({ ...form, handover_status: e.target.value })}>
                  <option value="pending_handover">Pending Handover</option><option value="handed_over">Handed Over</option><option value="in_delivery">In Delivery</option><option value="completed">Completed</option>
                </select>
              </div>
              <div className="col-12"><label className="form-label small fw-semibold">Notes</label><textarea rows={3} className="form-control" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
              <div className="col-12"><button type="submit" className="btn btn-success btn-lg w-100 fw-semibold"><i className="bi bi-check-all me-1" /> Save Quotation & Update Project Confirmation</button></div>
            </form>
          </div>
        </div>
      </div>
    </Layout>
  );
}
