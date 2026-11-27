import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { apiFetch, formatInr } from '../api/client.js';
import Layout from '../components/Layout.jsx';

export default function TelecallerLeadPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [form, setForm] = useState({
    outcome: 'interested',
    is_project_interested: '1',
    is_price_acceptable: '1',
    expected_budget: '',
    developer_discussion_required: '0',
    additional_requirements: '',
    notes: '',
    callback_at: '',
  });
  const [recordingFile, setRecordingFile] = useState(null);

  const load = async () => {
    const res = await apiFetch(`/telecaller/leads/${id}`);
    setData(res);
    setForm((prev) => ({
      ...prev,
      expected_budget: res.lead?.expected_budget_amount || '',
      developer_discussion_required: res.lead?.requires_developer_option ? '1' : '0',
    }));
  };

  useEffect(() => { load(); }, [id]);

  if (!data) return <Layout title="Call Workspace"><div className="text-secondary">Loading customer call details...</div></Layout>;

  const { lead, whatsapp_messages: waMsgs, active_task: activeTask, click_to_call_uri: telUri } = data;

  const startTimer = async () => {
    setErr('');
    try {
      await apiFetch(`/telecaller/tasks/${activeTask.id}/start`, { method: 'POST' });
      setMsg('Call timer started.');
      await load();
    } catch (e) {
      setErr(e.message);
    }
  };

  const completeCall = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => {
        if (v !== '' && v !== null) fd.append(k, v);
      });
      if (recordingFile) fd.append('recording_file', recordingFile);
      await apiFetch(`/telecaller/tasks/${activeTask.id}/complete`, { method: 'POST', body: fd });
      navigate('/telecaller');
    } catch (e2) {
      setErr(e2.message);
    }
  };

  return (
    <Layout title={`Telecaller Call Workspace: ${lead.lead_code}`}>
      {msg && <div className="alert alert-success py-2">{msg}</div>}
      {err && <div className="alert alert-danger py-2">{err}</div>}

      <div className="row g-4">
        <div className="col-lg-5">
          <div className="zippy-card bg-body p-4 mb-4">
            <div className="d-flex justify-content-between align-items-start mb-3">
              <div>
                <h4 className="fw-bold mb-1">{lead.customer_name}</h4>
                <div className="text-primary fw-semibold fs-5">{lead.phone_e164}</div>
              </div>
              <a href={telUri} className="btn btn-success"><i className="bi bi-telephone-fill me-1" /> Click-to-Call</a>
            </div>

            {activeTask && !activeTask.call_started_at ? (
              <button onClick={startTimer} className="btn btn-warning w-100 fw-semibold mb-3">
                <i className="bi bi-play-circle-fill me-1" /> Start Call Timer (Due: {activeTask.due_at})
              </button>
            ) : activeTask ? (
              <div className="alert alert-info py-2 small mb-3">
                Call timer started: {activeTask.call_started_at} · SLA Deadline: {activeTask.due_at}
              </div>
            ) : null}

            <dl className="row small mb-0">
              <dt className="col-5 text-secondary">Business Model</dt><dd className="col-7 fw-semibold">{lead.division_name || '-'}</dd>
              <dt className="col-5 text-secondary">Selected Project</dt><dd className="col-7 fw-semibold">{lead.model_name || '-'}</dd>
              <dt className="col-5 text-secondary">Expected Budget</dt><dd className="col-7">{lead.expected_budget_range || (lead.expected_budget_amount ? formatInr(lead.expected_budget_amount) : '-')}</dd>
              <dt className="col-5 text-secondary">Campaign Source</dt><dd className="col-7">{lead.source_name} ({lead.campaign_name || 'Direct'})</dd>
              <dt className="col-5 text-secondary">Enquiry Time</dt><dd className="col-7">{lead.enquired_at}</dd>
              <dt className="col-5 text-secondary">Requirements</dt><dd className="col-7">{lead.requirements_summary || 'Ask customer on call'}</dd>
            </dl>
          </div>

          <div className="zippy-card bg-body p-4">
            <h6 className="fw-bold mb-3"><i className="bi bi-whatsapp text-success me-1" /> WhatsApp Conversation</h6>
            {waMsgs.length === 0 ? (
              <div className="text-secondary small">No WhatsApp messages recorded.</div>
            ) : (
              waMsgs.map((m) => (
                <div key={m.id} className={`p-2 rounded-3 mb-2 small ${m.direction === 'inbound' ? 'bg-body-tertiary' : 'bg-primary-subtle'}`}>
                  <div className="fw-semibold">{m.direction === 'inbound' ? lead.customer_name : 'Zippy Bot'}</div>
                  <div style={{ whiteSpace: 'pre-line' }}>{m.body_text}</div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="col-lg-7">
          <div className="zippy-card bg-body p-4">
            <h5 className="fw-bold mb-3">Call Outcome & Qualification Form</h5>
            {activeTask ? (
              <form onSubmit={completeCall} className="row g-3">
                <div className="col-md-6">
                  <label className="form-label fw-semibold">Call Outcome *</label>
                  <select className="form-select" value={form.outcome} onChange={(e) => setForm({ ...form, outcome: e.target.value })}>
                    <option value="interested">1. Interested</option>
                    <option value="highly_interested">2. Highly Interested</option>
                    <option value="need_more_info">3. Need More Information</option>
                    <option value="callback_required">4. Callback Required</option>
                    <option value="not_interested">5. Not Interested</option>
                    <option value="no_answer">6. No Answer</option>
                    <option value="invalid_number">7. Invalid Number</option>
                    <option value="do_not_contact">8. Do Not Contact</option>
                  </select>
                </div>
                <div className="col-md-6">
                  <label className="form-label fw-semibold">Customer Expected Budget (INR)</label>
                  <input type="number" className="form-control" value={form.expected_budget} onChange={(e) => setForm({ ...form, expected_budget: e.target.value })} />
                </div>
                <div className="col-md-6">
                  <label className="form-label fw-semibold">Interested in Selected Project?</label>
                  <select className="form-select" value={form.is_project_interested} onChange={(e) => setForm({ ...form, is_project_interested: e.target.value })}>
                    <option value="1">Yes</option>
                    <option value="0">No</option>
                  </select>
                </div>
                <div className="col-md-6">
                  <label className="form-label fw-semibold">Proposed Price Acceptable?</label>
                  <select className="form-select" value={form.is_price_acceptable} onChange={(e) => setForm({ ...form, is_price_acceptable: e.target.value })}>
                    <option value="1">Yes</option>
                    <option value="0">Needs Negotiation / Custom Quote</option>
                  </select>
                </div>
                <div className="col-12">
                  <div className="p-3 rounded-3 border border-warning bg-warning-subtle">
                    <label className="form-label fw-bold text-dark mb-1">Does the customer want to discuss with our Developer? *</label>
                    <select className="form-select fw-semibold" value={form.developer_discussion_required} onChange={(e) => setForm({ ...form, developer_discussion_required: e.target.value })}>
                      <option value="0">NO — Handle directly via Sales Executive</option>
                      <option value="1">YES — Escalate to Developer Dashboard Now</option>
                    </select>
                  </div>
                </div>
                <div className="col-12">
                  <label className="form-label fw-semibold">Additional Requirements Mentioned</label>
                  <textarea rows={3} className="form-control" value={form.additional_requirements} onChange={(e) => setForm({ ...form, additional_requirements: e.target.value })} />
                </div>
                <div className="col-12">
                  <label className="form-label fw-semibold">Telecaller Notes</label>
                  <textarea rows={2} className="form-control" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
                </div>
                <div className="col-md-6">
                  <label className="form-label">Callback Time (Optional)</label>
                  <input type="datetime-local" className="form-control" value={form.callback_at} onChange={(e) => setForm({ ...form, callback_at: e.target.value })} />
                </div>
                <div className="col-md-6">
                  <label className="form-label">Manual Call Recording (Optional)</label>
                  <input type="file" className="form-control" onChange={(e) => setRecordingFile(e.target.files?.[0] || null)} />
                </div>
                <div className="col-12">
                  <button type="submit" className="btn btn-primary btn-lg w-100 fw-semibold">
                    <i className="bi bi-check2-circle me-1" /> Save Call Outcome & Trigger Workflow
                  </button>
                </div>
              </form>
            ) : (
              <div className="alert alert-secondary">No calling task found for this lead.</div>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}
