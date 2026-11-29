import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api/client.js';
import Layout from '../components/Layout.jsx';

export default function IntegrationsPage() {
  const [data, setData] = useState({ integrations: [], webhook_logs: [] });
  const [form, setForm] = useState({
    provider: 'whatsapp_cloud', display_name: '', access_token: '', phone_number_id: '', ad_account_id: '',
    webhook_secret: '', verify_token: '', client_id: '', client_secret: '', refresh_token: '', developer_token: '', customer_id: '', token_expires_at: '',
  });
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = () => apiFetch('/integrations').then(setData).catch(() => {});
  useEffect(() => { load(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    setMsg(''); setErr('');
    try {
      await apiFetch('/integrations', { method: 'POST', body: form });
      setMsg('Encrypted integration saved. Run Test Live Connection to verify.');
      setForm({ provider: 'whatsapp_cloud', display_name: '', access_token: '', phone_number_id: '', ad_account_id: '', webhook_secret: '', verify_token: '', client_id: '', client_secret: '', refresh_token: '', developer_token: '', customer_id: '', token_expires_at: '' });
      await load();
    } catch (e2) { setErr(e2.message); }
  };

  const testConn = async (id) => {
    setMsg(''); setErr('');
    try {
      const res = await apiFetch(`/integrations/${id}/test`, { method: 'POST' });
      setMsg(res.message);
      await load();
    } catch (e2) {
      setErr(e2.message);
      await load();
    }
  };

  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  return (
    <Layout title="Meta, WhatsApp Cloud & Google Ads API Integrations" backTo="/marketing">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <Link to="/marketing" className="btn btn-sm btn-outline-secondary">
          <i className="bi bi-arrow-left me-1" /> Back to Digital Marketing
        </Link>
      </div>
      <div className="alert alert-info small">
        <strong>Official Integrations Only:</strong> All tokens & secrets are encrypted with AES-256-GCM at rest.
        Webhooks: <code>{origin}/api/v1/webhooks/meta</code> · <code>{origin}/api/v1/webhooks/whatsapp</code> · <code>{origin}/api/v1/public/enquiries</code>
      </div>

      {msg && <div className="alert alert-success py-2">{msg}</div>}
      {err && <div className="alert alert-danger py-2">{err}</div>}

      <div className="row g-4">
        <div className="col-lg-5">
          <div className="zippy-card bg-body p-4">
            <h5 className="fw-bold mb-3">Configure Platform Integration</h5>
            <form onSubmit={submit} className="row g-2">
              <div className="col-12">
                <select className="form-select" value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value })}>
                  <option value="whatsapp_cloud">WhatsApp Business Cloud API (Meta)</option>
                  <option value="meta_marketing">Meta Marketing API (FB & IG Ads)</option>
                  <option value="meta_lead_ads">Meta Lead Ads Webhooks (FB & IG)</option>
                  <option value="google_ads">Google Ads API (OAuth 2.0)</option>
                </select>
              </div>
              <div className="col-12"><input className="form-control" placeholder="Display Name *" value={form.display_name} onChange={(e) => setForm({ ...form, display_name: e.target.value })} required /></div>
              <div className="col-12"><input type="password" className="form-control" placeholder="Meta / WhatsApp Access Token" value={form.access_token} onChange={(e) => setForm({ ...form, access_token: e.target.value })} /></div>
              <div className="col-6"><input className="form-control" placeholder="WA Phone Number ID" value={form.phone_number_id} onChange={(e) => setForm({ ...form, phone_number_id: e.target.value })} /></div>
              <div className="col-6"><input className="form-control" placeholder="Meta Ad Account ID" value={form.ad_account_id} onChange={(e) => setForm({ ...form, ad_account_id: e.target.value })} /></div>
              <div className="col-6"><input type="password" className="form-control" placeholder="Webhook App Secret" value={form.webhook_secret} onChange={(e) => setForm({ ...form, webhook_secret: e.target.value })} /></div>
              <div className="col-6"><input className="form-control" placeholder="Webhook Verify Token" value={form.verify_token} onChange={(e) => setForm({ ...form, verify_token: e.target.value })} /></div>
              <div className="col-6"><input className="form-control" placeholder="Google Client ID" value={form.client_id} onChange={(e) => setForm({ ...form, client_id: e.target.value })} /></div>
              <div className="col-6"><input type="password" className="form-control" placeholder="Google Client Secret" value={form.client_secret} onChange={(e) => setForm({ ...form, client_secret: e.target.value })} /></div>
              <div className="col-6"><input type="password" className="form-control" placeholder="Google Refresh Token" value={form.refresh_token} onChange={(e) => setForm({ ...form, refresh_token: e.target.value })} /></div>
              <div className="col-6"><input type="password" className="form-control" placeholder="Google Developer Token" value={form.developer_token} onChange={(e) => setForm({ ...form, developer_token: e.target.value })} /></div>
              <div className="col-6"><input className="form-control" placeholder="Google Customer ID" value={form.customer_id} onChange={(e) => setForm({ ...form, customer_id: e.target.value })} /></div>
              <div className="col-6"><input type="date" className="form-control" value={form.token_expires_at} onChange={(e) => setForm({ ...form, token_expires_at: e.target.value })} /></div>
              <div className="col-12 mt-2"><button className="btn btn-primary w-100" type="submit">Save Encrypted Credentials</button></div>
            </form>
          </div>
        </div>
        <div className="col-lg-7">
          <div className="zippy-card bg-body p-4 mb-4">
            <h5 className="fw-bold mb-3">Configured API Connectors</h5>
            {data.integrations.length === 0 ? <div className="text-secondary small">No integrations configured yet.</div> : data.integrations.map((int) => (
              <div key={int.id} className="border rounded-3 p-3 mb-2 d-flex justify-content-between align-items-center gap-2">
                <div>
                  <div className="fw-bold">{int.display_name} <span className="badge bg-secondary">{int.provider}</span></div>
                  <div className="small text-secondary">Status: {int.is_active ? <span className="text-success fw-semibold">Verified Active</span> : <span className="text-warning fw-semibold">Unverified</span>}</div>
                  {int.last_error && <div className="small text-danger mt-1">Last Error: {int.last_error}</div>}
                </div>
                <button className="btn btn-sm btn-outline-primary" onClick={() => testConn(int.id)}>Test Live Connection</button>
              </div>
            ))}
          </div>
          <div className="zippy-card bg-body p-4">
            <h6 className="fw-bold mb-3">Recent Webhook Activity Logs</h6>
            <div className="table-responsive">
              <table className="table table-sm align-middle mb-0">
                <thead><tr><th>Time</th><th>Provider</th><th>Event</th><th>Sig</th><th>Status</th></tr></thead>
                <tbody>
                  {data.webhook_logs.length === 0 ? <tr><td colSpan={5} className="text-center text-secondary py-3">No webhook logs yet.</td></tr> : data.webhook_logs.map((w) => (
                    <tr key={w.id}>
                      <td className="small text-secondary">{w.received_at}</td>
                      <td className="small">{w.provider}</td>
                      <td className="small">{w.event_type}</td>
                      <td>{w.signature_valid ? <span className="badge bg-success">Valid</span> : <span className="badge bg-danger">Invalid</span>}</td>
                      <td className="small">{w.processing_status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
