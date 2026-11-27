import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch, formatInr } from '../api/client.js';
import Layout from '../components/Layout.jsx';
import { useAuth } from '../context/AuthContext.jsx';

export default function MarketingDashboardPage() {
  const { hasAnyRole } = useAuth();
  const [data, setData] = useState({ campaigns: [], accounts: [], divisions: [], employees: [], stats: {} });
  const [form, setForm] = useState({ name: '', platform: 'facebook', business_division_id: '', assigned_employee_id: '', utm_campaign: '', external_campaign_id: '', budget: 10000 });
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = () => apiFetch('/marketing/dashboard').then(setData).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);

  const createCampaign = async (e) => {
    e.preventDefault();
    setMsg(''); setErr('');
    try {
      await apiFetch('/marketing/campaigns', { method: 'POST', body: form });
      setMsg('Campaign created.');
      setForm({ name: '', platform: 'facebook', business_division_id: '', assigned_employee_id: '', utm_campaign: '', external_campaign_id: '', budget: 10000 });
      await load();
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const syncAccount = async (id) => {
    setMsg(''); setErr('');
    try {
      const res = await apiFetch(`/marketing/accounts/${id}/sync`, { method: 'POST' });
      setMsg(res.message);
      await load();
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const s = data.stats || {};

  return (
    <Layout title="STEP 01 — Digital Marketing Dashboard">
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
        <div>
          <h4 className="fw-bold mb-1">Campaigns & Multi-Channel Lead Attribution</h4>
          <p className="text-secondary mb-0">Facebook Ads, Instagram Reels, Google Ads & Company Website Performance.</p>
        </div>
        <div className="d-flex gap-2">
          {hasAnyRole(['digital_marketing_manager']) && (
            <Link to="/integrations" className="btn btn-outline-primary"><i className="bi bi-plug-fill me-1" /> Connect Meta / Google APIs</Link>
          )}
          <button className="btn btn-primary" data-bs-toggle="modal" data-bs-target="#newCampModal">
            <i className="bi bi-plus-lg me-1" /> Create Campaign
          </button>
        </div>
      </div>

      {msg && <div className="alert alert-success py-2">{msg}</div>}
      {err && <div className="alert alert-danger py-2">{err}</div>}

      <div className="row g-3 mb-4">
        <div className="col-6 col-lg-3"><div className="zippy-card bg-body p-3"><div className="text-secondary small">Total Ad Spend</div><div className="fs-4 fw-bold">{formatInr(s.total_spend)}</div></div></div>
        <div className="col-6 col-lg-3"><div className="zippy-card bg-body p-3"><div className="text-secondary small">Impressions / Clicks</div><div className="fs-4 fw-bold">{Number(s.total_impressions || 0).toLocaleString()} / {Number(s.total_clicks || 0).toLocaleString()}</div></div></div>
        <div className="col-6 col-lg-3"><div className="zippy-card bg-body p-3"><div className="text-secondary small">Meta + Google Leads</div><div className="fs-4 fw-bold text-primary">{s.meta_leads || 0} Meta · {s.google_leads || 0} Google</div></div></div>
        <div className="col-6 col-lg-3"><div className="zippy-card bg-body p-3"><div className="text-secondary small">WhatsApp & Website Leads</div><div className="fs-4 fw-bold text-success">{s.whatsapp_leads || 0} WA · {s.website_leads || 0} Web</div></div></div>
      </div>

      {data.accounts.length > 0 && (
        <div className="zippy-card bg-body p-3 mb-4">
          <h6 className="fw-bold mb-3">Connected Ad Accounts (Official API Sync)</h6>
          <div className="d-flex flex-wrap gap-2">
            {data.accounts.map((acc) => (
              <div key={acc.id} className="d-inline-flex align-items-center gap-2 border rounded-3 px-3 py-2">
                <div>
                  <div className="fw-semibold small">{acc.account_name}</div>
                  <div className="text-secondary" style={{ fontSize: '.75rem' }}>{String(acc.platform).toUpperCase()} · ID: {acc.external_account_id}</div>
                </div>
                <button className="btn btn-sm btn-outline-primary" onClick={() => syncAccount(acc.id)}>Sync Live Metrics</button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="zippy-card bg-body p-3">
        <h5 className="fw-bold mb-3">Campaign Performance & Employee Assignment</h5>
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead>
              <tr><th>Campaign</th><th>Platform</th><th>Division</th><th>Assigned To</th><th>Budget / Spend</th><th>Impr / Clicks</th><th>Leads / Conv %</th><th>Status</th></tr>
            </thead>
            <tbody>
              {data.campaigns.length === 0 ? (
                <tr><td colSpan={8} className="text-center text-secondary py-4">No campaigns yet.</td></tr>
              ) : (
                data.campaigns.map((c) => {
                  const convRate = c.leads_count > 0 ? ((c.conversions_count / c.leads_count) * 100).toFixed(2) : '0.00';
                  return (
                    <tr key={c.id}>
                      <td><div className="fw-semibold">{c.name}</div><div className="small text-secondary">UTM: {c.utm_campaign || '-'}</div></td>
                      <td><span className="badge bg-info-subtle text-info">{String(c.platform).toUpperCase()}</span></td>
                      <td>{c.division_name || 'All'}</td>
                      <td>{c.assigned_employee_name || 'Unassigned'}</td>
                      <td>{formatInr(c.budget)} / <strong>{formatInr(c.spend)}</strong></td>
                      <td>{c.impressions} / {c.clicks}</td>
                      <td><strong>{c.leads_count}</strong> ({convRate}%)</td>
                      <td><span className="badge bg-success-subtle text-success">{String(c.status).toUpperCase()}</span></td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="modal fade" id="newCampModal" tabIndex="-1">
        <div className="modal-dialog">
          <form onSubmit={createCampaign} className="modal-content">
            <div className="modal-header"><h5 className="modal-title fw-bold">Create Campaign</h5><button type="button" className="btn-close" data-bs-dismiss="modal" /></div>
            <div className="modal-body row g-3">
              <div className="col-12"><label className="form-label">Campaign Name *</label><input className="form-control" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></div>
              <div className="col-md-6">
                <label className="form-label">Platform *</label>
                <select className="form-select" value={form.platform} onChange={(e) => setForm({ ...form, platform: e.target.value })}>
                  <option value="facebook">Facebook Ads</option>
                  <option value="instagram">Instagram Ads / Reels</option>
                  <option value="google_ads">Google Ads</option>
                  <option value="website">Company Website</option>
                  <option value="whatsapp">WhatsApp Click-to-Chat</option>
                </select>
              </div>
              <div className="col-md-6">
                <label className="form-label">Target Division</label>
                <select className="form-select" value={form.business_division_id} onChange={(e) => setForm({ ...form, business_division_id: e.target.value })}>
                  <option value="">All Divisions</option>
                  {data.divisions.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
              <div className="col-md-6">
                <label className="form-label">Assign Employee</label>
                <select className="form-select" value={form.assigned_employee_id} onChange={(e) => setForm({ ...form, assigned_employee_id: e.target.value })}>
                  <option value="">Unassigned</option>
                  {data.employees.map((em) => <option key={em.id} value={em.id}>{em.name}</option>)}
                </select>
              </div>
              <div className="col-md-6"><label className="form-label">Budget (INR)</label><input type="number" className="form-control" value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} /></div>
              <div className="col-md-6"><label className="form-label">UTM Campaign</label><input className="form-control" value={form.utm_campaign} onChange={(e) => setForm({ ...form, utm_campaign: e.target.value })} /></div>
              <div className="col-md-6"><label className="form-label">External Campaign ID</label><input className="form-control" value={form.external_campaign_id} onChange={(e) => setForm({ ...form, external_campaign_id: e.target.value })} /></div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-outline-secondary" data-bs-dismiss="modal">Close</button>
              <button type="submit" className="btn btn-primary" data-bs-dismiss="modal">Save Campaign</button>
            </div>
          </form>
        </div>
      </div>
    </Layout>
  );
}
