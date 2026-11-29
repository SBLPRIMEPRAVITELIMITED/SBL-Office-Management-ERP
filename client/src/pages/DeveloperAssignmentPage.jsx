import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiFetch, formatInr } from '../api/client.js';
import Layout from '../components/Layout.jsx';

export default function DeveloperAssignmentPage() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [statusVal, setStatusVal] = useState('');
  const [discForm, setDiscForm] = useState({ discussion_channel: 'phone', summary: '', technical_notes: '' });
  const [reqForm, setReqForm] = useState({
    customer_name: '', customer_phone: '', business_division_name: '', project_name: '',
    project_description: '', required_features: '', technology_preferences: '',
    expected_budget: '', delivery_timeline: '', proposed_price: '', developer_notes: '',
  });
  const [docFile, setDocFile] = useState(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = async () => {
    const res = await apiFetch(`/developer/assignments/${id}`);
    setData(res);
    setStatusVal(res.assignment.status);
    const req = res.requirement;
    const lead = res.lead;
    let features = '';
    if (req?.required_features_json) {
      try { features = JSON.parse(req.required_features_json).join('\n'); } catch { features = ''; }
    }
    setReqForm({
      customer_name: req?.customer_name || lead.customer_name || '',
      customer_phone: req?.customer_phone || lead.phone_e164 || '',
      business_division_name: req?.business_division_name || lead.division_name || '',
      project_name: req?.project_name || `${lead.model_name || 'Project'} - ${lead.customer_name}`,
      project_description: req?.project_description || lead.requirements_summary || '',
      required_features: features,
      technology_preferences: req?.technology_preferences || '',
      expected_budget: req?.expected_budget || lead.expected_budget_amount || '',
      delivery_timeline: req?.delivery_timeline || '',
      proposed_price: req?.proposed_price || '',
      developer_notes: req?.developer_notes || '',
    });
  };

  useEffect(() => { load(); }, [id]);

  if (!data) return <Layout title="Developer Workspace"><div className="text-secondary">Loading...</div></Layout>;

  const { assignment, lead, whatsapp_messages: waMsgs, call_logs: calls, discussions, statuses } = data;

  const updateStatus = async (e) => {
    e.preventDefault();
    setMsg(''); setErr('');
    try {
      await apiFetch(`/developer/assignments/${id}/status`, { method: 'POST', body: { status: statusVal } });
      setMsg('Developer discussion status updated.');
      await load();
    } catch (e2) { setErr(e2.message); }
  };

  const addDisc = async (e) => {
    e.preventDefault();
    setMsg(''); setErr('');
    try {
      await apiFetch(`/developer/assignments/${id}/discussions`, { method: 'POST', body: discForm });
      setDiscForm({ discussion_channel: 'phone', summary: '', technical_notes: '' });
      setMsg('Discussion entry logged.');
      await load();
    } catch (e2) { setErr(e2.message); }
  };

  const submitReq = async (e) => {
    e.preventDefault();
    setMsg(''); setErr('');
    try {
      const fd = new FormData();
      Object.entries(reqForm).forEach(([k, v]) => fd.append(k, v));
      if (docFile) fd.append('proposal_document', docFile);
      await apiFetch(`/developer/assignments/${id}/requirements`, { method: 'POST', body: fd });
      setMsg('Project requirements and proposal submitted to Sales Team.');
      await load();
    } catch (e2) { setErr(e2.message); }
  };

  return (
    <Layout title={`Developer Workspace: ${lead.lead_code}`} backTo="/it-developers">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <Link to="/it-developers" className="btn btn-sm btn-outline-secondary">
          <i className="bi bi-arrow-left me-1" /> Back to Developers Hub
        </Link>
      </div>
      {msg && <div className="alert alert-success py-2">{msg}</div>}
      {err && <div className="alert alert-danger py-2">{err}</div>}

      <div className="row g-4">
        <div className="col-lg-5">
          <div className="zippy-card bg-body p-4 mb-4">
            <div className="d-flex justify-content-between align-items-start mb-3">
              <div><h4 className="fw-bold mb-1">{lead.customer_name}</h4><div className="text-primary fw-semibold">{lead.phone_e164}</div></div>
              <span className="badge bg-warning text-dark">Dev Discussion Requested</span>
            </div>
            <form onSubmit={updateStatus} className="d-flex gap-2 mb-3">
              <select className="form-select form-select-sm" value={statusVal} onChange={(e) => setStatusVal(e.target.value)}>
                {Object.entries(statuses).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
              <button className="btn btn-sm btn-dark" type="submit">Update Status</button>
            </form>
            <dl className="row small mb-0">
              <dt className="col-5 text-secondary">Business Model</dt><dd className="col-7 fw-semibold">{lead.division_name}</dd>
              <dt className="col-5 text-secondary">Project Category</dt><dd className="col-7 fw-semibold">{lead.model_name || '-'}</dd>
              <dt className="col-5 text-secondary">Expected Budget</dt><dd className="col-7">{lead.expected_budget_range || (lead.expected_budget_amount ? formatInr(lead.expected_budget_amount) : '-')}</dd>
              <dt className="col-5 text-secondary">Customer Req.</dt><dd className="col-7">{lead.requirements_summary || '-'}</dd>
            </dl>
          </div>

          <div className="zippy-card bg-body p-4 mb-4">
            <h6 className="fw-bold mb-2">Telecaller Notes & Call Logs</h6>
            {calls.length === 0 ? <div className="text-secondary small">No call logs.</div> : calls.map((c) => (
              <div key={c.id} className="border-bottom py-2 small">
                <div className="fw-semibold">{String(c.outcome).replace(/_/g, ' ').toUpperCase()} · By {c.telecaller_name}</div>
                <div className="text-secondary">{c.notes || '-'}</div>
                {c.additional_requirements && <div className="mt-1"><strong>Extra Req:</strong> {c.additional_requirements}</div>}
              </div>
            ))}
          </div>

          <div className="zippy-card bg-body p-4">
            <h6 className="fw-bold mb-2"><i className="bi bi-whatsapp text-success me-1" /> WhatsApp Transcript</h6>
            {waMsgs.length === 0 ? <div className="text-secondary small">No WhatsApp messages.</div> : waMsgs.map((m) => (
              <div key={m.id} className={`p-2 rounded-3 mb-2 small ${m.direction === 'inbound' ? 'bg-body-tertiary' : 'bg-primary-subtle'}`}>
                <strong>{m.direction === 'inbound' ? lead.customer_name : 'Zippy Bot'}:</strong>{' '}
                <span style={{ whiteSpace: 'pre-line' }}>{m.body_text}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="col-lg-7">
          <div className="zippy-card bg-body p-4 mb-4">
            <h5 className="fw-bold mb-3">Log Customer Technical Discussion</h5>
            <form onSubmit={addDisc} className="row g-2 mb-3">
              <div className="col-md-4">
                <select className="form-select" value={discForm.discussion_channel} onChange={(e) => setDiscForm({ ...discForm, discussion_channel: e.target.value })}>
                  <option value="phone">Phone Call</option><option value="video">Video Meet</option><option value="whatsapp">WhatsApp</option><option value="in_person">In Person</option>
                </select>
              </div>
              <div className="col-md-8"><input className="form-control" placeholder="Discussion summary..." value={discForm.summary} onChange={(e) => setDiscForm({ ...discForm, summary: e.target.value })} required /></div>
              <div className="col-12"><textarea rows={2} className="form-control" placeholder="Technical architecture & scope notes..." value={discForm.technical_notes} onChange={(e) => setDiscForm({ ...discForm, technical_notes: e.target.value })} /></div>
              <div className="col-12"><button type="submit" className="btn btn-outline-primary btn-sm">Add Discussion Record</button></div>
            </form>
            {discussions.map((d) => (
              <div key={d.id} className="border-top pt-2 mt-2 small">
                <div className="d-flex justify-content-between"><strong>{String(d.discussion_channel).toUpperCase()} · {d.developer_name}</strong><span className="text-secondary">{d.discussed_at}</span></div>
                <div>{d.summary}</div>
                {d.technical_notes && <div className="text-secondary">{d.technical_notes}</div>}
              </div>
            ))}
          </div>

          <div className="zippy-card bg-body p-4">
            <h5 className="fw-bold mb-3">Project Requirements & Proposal Submission</h5>
            <form onSubmit={submitReq} className="row g-3">
              <div className="col-md-6"><label className="form-label small fw-semibold">Customer Name *</label><input className="form-control" value={reqForm.customer_name} onChange={(e) => setReqForm({ ...reqForm, customer_name: e.target.value })} required /></div>
              <div className="col-md-6"><label className="form-label small fw-semibold">Customer Phone *</label><input className="form-control" value={reqForm.customer_phone} onChange={(e) => setReqForm({ ...reqForm, customer_phone: e.target.value })} required /></div>
              <div className="col-md-6"><label className="form-label small fw-semibold">Business Division *</label><input className="form-control" value={reqForm.business_division_name} onChange={(e) => setReqForm({ ...reqForm, business_division_name: e.target.value })} required /></div>
              <div className="col-md-6"><label className="form-label small fw-semibold">Project Name *</label><input className="form-control" value={reqForm.project_name} onChange={(e) => setReqForm({ ...reqForm, project_name: e.target.value })} required /></div>
              <div className="col-12"><label className="form-label small fw-semibold">Project Description *</label><textarea rows={3} className="form-control" value={reqForm.project_description} onChange={(e) => setReqForm({ ...reqForm, project_description: e.target.value })} required /></div>
              <div className="col-12"><label className="form-label small fw-semibold">Required Features (one per line)</label><textarea rows={3} className="form-control" value={reqForm.required_features} onChange={(e) => setReqForm({ ...reqForm, required_features: e.target.value })} /></div>
              <div className="col-md-6"><label className="form-label small fw-semibold">Technology Preferences</label><input className="form-control" value={reqForm.technology_preferences} onChange={(e) => setReqForm({ ...reqForm, technology_preferences: e.target.value })} placeholder="React.js, Node.js, MySQL" /></div>
              <div className="col-md-3"><label className="form-label small fw-semibold">Expected Budget</label><input type="number" className="form-control" value={reqForm.expected_budget} onChange={(e) => setReqForm({ ...reqForm, expected_budget: e.target.value })} /></div>
              <div className="col-md-3"><label className="form-label small fw-semibold">Timeline</label><input className="form-control" value={reqForm.delivery_timeline} onChange={(e) => setReqForm({ ...reqForm, delivery_timeline: e.target.value })} placeholder="4 Weeks" /></div>
              <div className="col-md-6"><label className="form-label small fw-semibold">Proposed Price (INR) *</label><input type="number" className="form-control" value={reqForm.proposed_price} onChange={(e) => setReqForm({ ...reqForm, proposed_price: e.target.value })} required /></div>
              <div className="col-md-6"><label className="form-label small fw-semibold">Proposal Document (PDF/DOCX)</label><input type="file" className="form-control" onChange={(e) => setDocFile(e.target.files?.[0] || null)} /></div>
              <div className="col-12"><label className="form-label small fw-semibold">Developer Notes</label><textarea rows={2} className="form-control" value={reqForm.developer_notes} onChange={(e) => setReqForm({ ...reqForm, developer_notes: e.target.value })} /></div>
              <div className="col-12"><button type="submit" className="btn btn-success btn-lg w-100 fw-semibold"><i className="bi bi-send-check-fill me-1" /> Submit Requirements & Proposal to Sales Team</button></div>
            </form>
          </div>
        </div>
      </div>
    </Layout>
  );
}
