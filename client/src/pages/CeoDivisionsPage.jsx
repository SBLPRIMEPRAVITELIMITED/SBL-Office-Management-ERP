import React, { useEffect, useState } from 'react';
import { apiFetch } from '../api/client.js';
import Layout from '../components/Layout.jsx';

export default function CeoDivisionsPage() {
  const [divisions, setDivisions] = useState([]);
  const [divForm, setDivForm] = useState({ name: '', code: '', default_sla_minutes: 10, budget_ranges_text: '', requires_developer_option: true });
  const [modForm, setModForm] = useState({ business_division_id: '', name: '' });
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = async () => {
    const res = await apiFetch('/ceo/divisions');
    setDivisions(res.divisions || []);
    if (!modForm.business_division_id && res.divisions?.length) {
      setModForm((p) => ({ ...p, business_division_id: String(res.divisions[0].id) }));
    }
  };
  useEffect(() => { load(); }, []);

  const createDivision = async (e) => {
    e.preventDefault();
    setMsg(''); setErr('');
    try {
      await apiFetch('/ceo/divisions', { method: 'POST', body: divForm });
      setMsg('Business division created.');
      setDivForm({ name: '', code: '', default_sla_minutes: 10, budget_ranges_text: '', requires_developer_option: true });
      await load();
    } catch (e2) { setErr(e2.message); }
  };

  const createModel = async (e) => {
    e.preventDefault();
    setMsg(''); setErr('');
    try {
      await apiFetch('/ceo/business-models', { method: 'POST', body: modForm });
      setMsg('Project category / model added.');
      setModForm((p) => ({ ...p, name: '' }));
      await load();
    } catch (e2) { setErr(e2.message); }
  };

  const toggle = async (id) => {
    await apiFetch(`/ceo/divisions/${id}/toggle`, { method: 'POST' });
    await load();
  };

  const toggleModel = async (id) => {
    await apiFetch(`/ceo/business-models/${id}/toggle`, { method: 'POST' });
    await load();
  };

  const editDivisionSla = async (div) => {
    const nextName = window.prompt('Division Name:', div.name);
    if (!nextName) return;
    const nextSla = window.prompt('Default Calling SLA (minutes):', String(div.default_sla_minutes));
    if (!nextSla) return;
    await apiFetch(`/ceo/divisions/${div.id}`, {
      method: 'PUT',
      body: { name: nextName, default_sla_minutes: Number(nextSla) },
    });
    setMsg(`Updated ${nextName}.`);
    await load();
  };

  return (
    <Layout title="CEO Admin — Configurable Business Divisions & Models">
      {msg && <div className="alert alert-success py-2">{msg}</div>}
      {err && <div className="alert alert-danger py-2">{err}</div>}
      <div className="row g-4">
        <div className="col-lg-4">
          <div className="zippy-card bg-body p-4 mb-4">
            <h5 className="fw-bold mb-3">Add New Business Division</h5>
            <form onSubmit={createDivision} className="row g-2">
              <div className="col-12"><label className="form-label small fw-semibold">Division Name *</label><input className="form-control" value={divForm.name} onChange={(e) => setDivForm({ ...divForm, name: e.target.value })} required /></div>
              <div className="col-6"><label className="form-label small fw-semibold">Code *</label><input className="form-control" value={divForm.code} onChange={(e) => setDivForm({ ...divForm, code: e.target.value })} placeholder="REAL_ESTATE" required /></div>
              <div className="col-6"><label className="form-label small fw-semibold">SLA (Min)</label><input type="number" className="form-control" value={divForm.default_sla_minutes} onChange={(e) => setDivForm({ ...divForm, default_sla_minutes: e.target.value })} /></div>
              <div className="col-12"><label className="form-label small fw-semibold">Budget Tiers (per line)</label><textarea rows={3} className="form-control" value={divForm.budget_ranges_text} onChange={(e) => setDivForm({ ...divForm, budget_ranges_text: e.target.value })} /></div>
              <div className="col-12 form-check ms-2"><input className="form-check-input" type="checkbox" checked={divForm.requires_developer_option} onChange={(e) => setDivForm({ ...divForm, requires_developer_option: e.target.checked })} id="reqDev" /><label className="form-check-label small" htmlFor="reqDev">Enable Developer Discussion Workflow</label></div>
              <div className="col-12 mt-2"><button className="btn btn-primary w-100" type="submit">Create Division</button></div>
            </form>
          </div>
          <div className="zippy-card bg-body p-4">
            <h5 className="fw-bold mb-3">Add Project Category / Model</h5>
            <form onSubmit={createModel} className="row g-2">
              <div className="col-12">
                <select className="form-select" value={modForm.business_division_id} onChange={(e) => setModForm({ ...modForm, business_division_id: e.target.value })}>
                  {divisions.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
              <div className="col-12"><input className="form-control" placeholder="Model / Product Name *" value={modForm.name} onChange={(e) => setModForm({ ...modForm, name: e.target.value })} required /></div>
              <div className="col-12"><button className="btn btn-dark w-100" type="submit">Add Model / Product</button></div>
            </form>
          </div>
        </div>
        <div className="col-lg-8">
          {divisions.map((d) => (
            <div key={d.id} className="zippy-card bg-body p-4 mb-3">
              <div className="d-flex justify-content-between align-items-center mb-2">
                <div>
                  <h5 className="fw-bold mb-0">{d.name} <code className="small">{d.code}</code></h5>
                  <div className="small text-secondary">SLA: {d.default_sla_minutes} min · Dev Option: {d.requires_developer_option ? 'Enabled' : 'Optional'}</div>
                </div>
                <div className="d-flex gap-2">
                  <button className="btn btn-sm btn-outline-primary" onClick={() => editDivisionSla(d)}>Edit</button>
                  <button className={`btn btn-sm ${d.is_active ? 'btn-outline-danger' : 'btn-outline-success'}`} onClick={() => toggle(d.id)}>
                    {d.is_active ? 'Disable' : 'Enable'}
                  </button>
                </div>
              </div>
              <div className="d-flex flex-wrap gap-2 mt-2">
                {(d.models || []).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => toggleModel(m.id)}
                    title="Click to enable/disable"
                    className={`btn btn-sm ${m.is_active ? 'btn-outline-primary' : 'btn-outline-secondary text-decoration-line-through'}`}
                  >
                    {m.name}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </Layout>
  );
}
