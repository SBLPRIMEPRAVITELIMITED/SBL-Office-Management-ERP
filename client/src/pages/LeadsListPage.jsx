import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api/client.js';
import Layout from '../components/Layout.jsx';
import { ALL_TRACK_META, MARKETING_SALES_TRACK_LIST } from '../config/developerTracks.js';

export default function LeadsListPage() {
  const [data, setData] = useState({ leads: [], divisions: [], models: [], sources: [], campaigns: [] });
  const [filters, setFilters] = useState({ q: '', division_id: '', source_id: '', status: '', track: '' });
  const [form, setForm] = useState({
    customer_name: '',
    phone: '',
    email: '',
    preferred_language: 'en',
    business_division_id: '',
    business_model_id: '',
    service_track: 'web_developer',
    source_code: 'manual',
    campaign_id: '',
    expected_budget_amount: '',
    requirements_summary: '',
    trigger_10min_sla: true,
  });
  const [showLeadModal, setShowLeadModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!showLeadModal) return undefined;
    const onKey = (ev) => {
      if (ev.key === 'Escape') setShowLeadModal(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showLeadModal]);

  const load = async (f = filters) => {
    const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
    const res = await apiFetch(`/leads${qs ? `?${qs}` : ''}`);
    setData(res);
    if (!form.business_division_id && res.divisions?.length) {
      setForm((prev) => ({ ...prev, business_division_id: String(res.divisions[0].id) }));
    }
  };

  useEffect(() => { load(); }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMsg(''); setErr('');
    try {
      const res = await apiFetch('/leads', {
        method: 'POST',
        body: {
          ...form,
          service_track: form.service_track === 'none' ? null : form.service_track,
        },
      });
      setMsg(res.message);
      setShowLeadModal(false);
      setForm((prev) => ({ ...prev, customer_name: '', phone: '', email: '', requirements_summary: '' }));
      await load();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Layout title="Centralized CRM Leads">
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
        <h4 className="fw-bold mb-0">Centralized Company Leads</h4>
        <button type="button" className="btn btn-primary fw-semibold" onClick={() => setShowLeadModal(true)}>
          <i className="bi bi-person-plus-fill me-1" /> Manual CRM Lead Entry
        </button>
      </div>

      {msg && <div className="alert alert-success py-2">{msg}</div>}
      {err && <div className="alert alert-danger py-2">{err}</div>}

      <div className="zippy-card bg-body p-3 mb-4">
        <div className="row g-2 align-items-end">
          <div className="col-md-3">
            <label className="form-label small fw-semibold">Search</label>
            <input className="form-control" value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })} placeholder="Lead ID, Name, Phone" />
          </div>
          <div className="col-md-3">
            <label className="form-label small fw-semibold">Business Division</label>
            <select className="form-select" value={filters.division_id} onChange={(e) => setFilters({ ...filters, division_id: e.target.value })}>
              <option value="">All Divisions</option>
              {data.divisions.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div className="col-md-2">
            <label className="form-label small fw-semibold">Source</label>
            <select className="form-select" value={filters.source_id} onChange={(e) => setFilters({ ...filters, source_id: e.target.value })}>
              <option value="">All Sources</option>
              {data.sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div className="col-md-2">
            <label className="form-label small fw-semibold">Status</label>
            <select className="form-select" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
              <option value="">All Statuses</option>
              {['new', 'whatsapp_qualified', 'calling_pending', 'calling_overdue', 'interested', 'highly_interested', 'callback_required', 'developer_discussion_requested', 'proposal_sent', 'negotiation', 'project_won', 'project_lost', 'not_interested', 'do_not_contact'].map((st) => (
                <option key={st} value={st}>{st.replace(/_/g, ' ').toUpperCase()}</option>
              ))}
            </select>
          </div>
          <div className="col-md-2 d-flex gap-2">
            <button className="btn btn-dark w-100" onClick={() => load(filters)}>Filter</button>
            <button className="btn btn-outline-secondary" onClick={() => { const empty = { q: '', division_id: '', source_id: '', status: '', track: '' }; setFilters(empty); load(empty); }}>Reset</button>
          </div>
        </div>
      </div>

      <div className="zippy-card bg-body p-3">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead>
              <tr><th>Lead ID</th><th>Customer</th><th>Target Sales Role</th><th>Division &amp; Model</th><th>Source / Campaign</th><th>Status</th><th>Assigned Team</th><th /></tr>
            </thead>
            <tbody>
              {data.leads.length === 0 ? (
                <tr><td colSpan={8} className="text-center text-secondary py-4">No matching leads found.</td></tr>
              ) : (
                data.leads.map((l) => {
                  const tm = (l.resolved_service_track || l.service_track) ? ALL_TRACK_META[l.resolved_service_track || l.service_track] : null;
                  return (
                  <tr key={l.id}>
                    <td className="fw-semibold">{l.lead_code}</td>
                    <td>
                      <div className="fw-semibold">{l.customer_name}</div>
                      <div className="small text-secondary">{l.phone_e164} · {String(l.preferred_language || 'en').toUpperCase()}</div>
                    </td>
                    <td>
                      {tm ? (
                        <span className={`badge bg-${tm.color}-subtle text-${tm.color}`}>{tm.shortLabel}</span>
                      ) : (
                        <span className="text-secondary small">General</span>
                      )}
                    </td>
                    <td>
                      <div>{l.division_name || 'Unassigned'}</div>
                      <div className="small text-secondary">{l.model_name || '-'}</div>
                    </td>
                    <td>
                      <span className="badge bg-light text-dark border">{l.source_name}</span>
                      <div className="small text-secondary">{l.campaign_name || 'Direct'}</div>
                    </td>
                    <td>
                      <span className="badge bg-primary-subtle text-primary">{String(l.lead_status).replace(/_/g, ' ').toUpperCase()}</span>
                      {l.it_project_code ? (
                        <div className="mt-1"><span className="badge bg-success-subtle text-success">Confirmed · {l.it_project_code}</span></div>
                      ) : l.confirmed_project_code ? (
                        <div className="mt-1"><span className="badge bg-success-subtle text-success">Confirmed · {l.confirmed_project_code}</span></div>
                      ) : null}
                    </td>
                    <td className="small">
                      <div>Tel: {l.telecaller_name || '-'}</div>
                      <div>Sales: {l.sales_exec_name || '-'}</div>
                    </td>
                    <td className="text-end"><Link to={`/leads/${l.id}`} className="btn btn-sm btn-outline-primary">Timeline</Link></td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showLeadModal && (
        <div
          className="zippy-react-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowLeadModal(false);
          }}
        >
          <div className="zippy-react-modal-dialog card bg-body shadow-lg border-0 rounded-4 overflow-hidden">
            <form onSubmit={handleCreate}>
              <div className="d-flex justify-content-between align-items-center px-4 py-3 border-bottom">
                <h5 className="fw-bold mb-0">Manual CRM Enquiry Entry</h5>
                <button type="button" className="btn-close" onClick={() => setShowLeadModal(false)} aria-label="Close" />
              </div>
              <div className="p-4 row g-3">
                <div className="col-md-6">
                  <label className="form-label">Customer Name *</label>
                  <input className="form-control" value={form.customer_name} onChange={(e) => setForm({ ...form, customer_name: e.target.value })} required />
                </div>
                <div className="col-md-6">
                  <label className="form-label">WhatsApp / Phone Number *</label>
                  <input className="form-control" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+919876543210" required />
                </div>
                <div className="col-md-6">
                  <label className="form-label">Email</label>
                  <input type="email" className="form-control" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                </div>
                <div className="col-md-6">
                  <label className="form-label">Language</label>
                  <select className="form-select" value={form.preferred_language} onChange={(e) => setForm({ ...form, preferred_language: e.target.value })}>
                    <option value="en">English</option>
                    <option value="te">Telugu</option>
                    <option value="hi">Hindi</option>
                  </select>
                </div>
                <div className="col-md-6">
                  <label className="form-label">Business Division *</label>
                  <select className="form-select" value={form.business_division_id} onChange={(e) => setForm({ ...form, business_division_id: e.target.value })} required>
                    {data.divisions.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>
                <div className="col-md-4">
                  <label className="form-label">Project Category / Model</label>
                  <select className="form-select" value={form.business_model_id} onChange={(e) => setForm({ ...form, business_model_id: e.target.value })}>
                    <option value="">Select Category</option>
                    {data.models.filter((m) => String(m.business_division_id) === String(form.business_division_id)).map((m) => (
                      <option key={m.id} value={m.id}>{m.name}</option>
                    ))}
                  </select>
                </div>
                <div className="col-md-4">
                  <label className="form-label fw-semibold">Target Sales Project Role</label>
                  <select className="form-select" value={form.service_track} onChange={(e) => setForm({ ...form, service_track: e.target.value })}>
                    {MARKETING_SALES_TRACK_LIST.map((t) => (
                      <option key={t.key} value={t.key}>{t.label}</option>
                    ))}
                    <option value="none">General / Non-IT</option>
                  </select>
                </div>
                <div className="col-md-4">
                  <label className="form-label">Source / Channel</label>
                  <select className="form-select" value={form.source_code} onChange={(e) => setForm({ ...form, source_code: e.target.value })}>
                    <option value="manual">Manual CRM</option>
                    <option value="facebook_lead_ad">Facebook Lead Ad</option>
                    <option value="instagram_lead_ad">Instagram Lead Ad</option>
                    <option value="google_ads">Google Ads</option>
                    <option value="website_form">Website Form</option>
                    <option value="whatsapp">WhatsApp</option>
                  </select>
                </div>
                <div className="col-md-6">
                  <label className="form-label">Expected Budget (INR)</label>
                  <input type="number" className="form-control" value={form.expected_budget_amount} onChange={(e) => setForm({ ...form, expected_budget_amount: e.target.value })} />
                </div>
                <div className="col-md-6 d-flex align-items-end">
                  <div className="form-check mb-2">
                    <input className="form-check-input" type="checkbox" checked={form.trigger_10min_sla} onChange={(e) => setForm({ ...form, trigger_10min_sla: e.target.checked })} id="slaCheck" />
                    <label className="form-check-label fw-semibold" htmlFor="slaCheck">Trigger 10-Min Calling SLA Now</label>
                  </div>
                </div>
                <div className="col-12">
                  <label className="form-label">Requirements</label>
                  <textarea rows={3} className="form-control" value={form.requirements_summary} onChange={(e) => setForm({ ...form, requirements_summary: e.target.value })} />
                </div>
              </div>
              <div className="d-flex justify-content-end gap-2 px-4 py-3 border-top bg-body-tertiary">
                <button type="button" className="btn btn-outline-secondary" onClick={() => setShowLeadModal(false)}>Close</button>
                <button type="submit" disabled={saving} className="btn btn-primary fw-semibold">
                  {saving ? 'Saving Lead...' : 'Save Lead'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Layout>
  );
}
