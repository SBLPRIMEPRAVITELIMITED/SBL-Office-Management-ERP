import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiFetch, formatInr } from '../api/client.js';
import Layout from '../components/Layout.jsx';
import { MARKETING_CAMPAIGN_TARGET_LIST, MARKETING_TARGET_META } from '../config/developerTracks.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function MarketingDashboardPage() {
  const { hasAnyRole } = useAuth();
  const [searchParams] = useSearchParams();
  const [data, setData] = useState({ campaigns: [], accounts: [], divisions: [], employees: [], startup_products: [], stats: {}, ad_leads: [] });
  const [trackFilter, setTrackFilter] = useState(searchParams.get('track') || '');
  const [form, setForm] = useState({
    name: '',
    platform: 'facebook',
    business_division_id: '',
    service_track: 'web_developer',
    startup_product_id: '',
    assigned_employee_id: '',
    utm_campaign: '',
    external_campaign_id: '',
    budget: 10000,
  });
  const [leadForm, setLeadForm] = useState({
    customer_name: '',
    phone: '',
    email: '',
    campaign_id: '',
    platform: 'facebook',
    business_division_id: '',
    service_track: 'web_developer',
    startup_product_id: '',
    expected_budget_amount: '',
    requirements_summary: '',
    trigger_10min_sla: true,
  });
  const [showCampModal, setShowCampModal] = useState(false);
  const [savingCamp, setSavingCamp] = useState(false);
  const [showLeadDrawer, setShowLeadDrawer] = useState(false);
  const [savingLead, setSavingLead] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!showCampModal) return undefined;
    const onKey = (ev) => {
      if (ev.key === 'Escape') setShowCampModal(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showCampModal]);

  const load = async (activeTrack = trackFilter) => {
    try {
      const qs = activeTrack ? `?track=${encodeURIComponent(activeTrack)}` : '';
      const res = await apiFetch(`/marketing/dashboard${qs}`);
      setData(res);
      const defDivId = res.divisions?.[0]?.id ? String(res.divisions[0].id) : '';
      if (defDivId) {
        setForm((prev) => ({ ...prev, business_division_id: prev.business_division_id || defDivId }));
        setLeadForm((prev) => ({ ...prev, business_division_id: prev.business_division_id || defDivId }));
      }
    } catch (e) {
      setErr(e.message);
    }
  };

  useEffect(() => {
    load(trackFilter);
  }, [trackFilter]);

  const createCampaign = async (e) => {
    e.preventDefault();
    setSavingCamp(true);
    setMsg(''); setErr('');
    try {
      await apiFetch('/marketing/campaigns', {
        method: 'POST',
        body: {
          ...form,
          service_track: form.service_track === 'none' ? null : form.service_track,
          startup_product_id: form.service_track === 'startup_product' && form.startup_product_id ? form.startup_product_id : null,
        },
      });
      setMsg('Campaign created with Project Role auto-routing for incoming ad leads.');
      setShowCampModal(false);
      setForm({
        name: '',
        platform: 'facebook',
        business_division_id: data.divisions?.[0]?.id ? String(data.divisions[0].id) : '',
        service_track: 'web_developer',
        startup_product_id: '',
        assigned_employee_id: '',
        utm_campaign: '',
        external_campaign_id: '',
        budget: 10000,
      });
      await load(trackFilter);
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSavingCamp(false);
    }
  };

  const handleCampaignPickForLead = (campaignId) => {
    const camp = (data.campaigns || []).find((c) => String(c.id) === String(campaignId));
    setLeadForm((prev) => ({
      ...prev,
      campaign_id: campaignId,
      platform: camp?.platform || prev.platform,
      business_division_id: camp?.business_division_id ? String(camp.business_division_id) : prev.business_division_id,
      service_track: camp?.service_track || prev.service_track,
      startup_product_id: camp?.startup_product_id ? String(camp.startup_product_id) : prev.startup_product_id,
    }));
  };

  const captureAdLead = async (e) => {
    e.preventDefault();
    setSavingLead(true);
    setMsg(''); setErr('');
    try {
      const res = await apiFetch('/marketing/leads', {
        method: 'POST',
        body: {
          ...leadForm,
          service_track: leadForm.service_track === 'none' ? null : leadForm.service_track,
          startup_product_id: leadForm.service_track === 'startup_product' && leadForm.startup_product_id ? leadForm.startup_product_id : null,
        },
      });
      setMsg(res.message);
      setShowLeadDrawer(false);
      setLeadForm({
        customer_name: '',
        phone: '',
        email: '',
        campaign_id: '',
        platform: 'facebook',
        business_division_id: data.divisions?.[0]?.id ? String(data.divisions[0].id) : '',
        service_track: trackFilter || 'web_developer',
        startup_product_id: '',
        expected_budget_amount: '',
        requirements_summary: '',
        trigger_10min_sla: true,
      });
      await load(trackFilter);
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSavingLead(false);
    }
  };

  const syncAccount = async (id) => {
    setMsg(''); setErr('');
    try {
      const res = await apiFetch(`/marketing/accounts/${id}/sync`, { method: 'POST' });
      setMsg(res.message);
      await load(trackFilter);
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const s = data.stats || {};
  const roleLeadCounts = {
    web_developer: s.web_leads || 0,
    app_developer: s.app_leads || 0,
    ai_agent_developer: s.ai_agent_leads || 0,
    startup_product: s.startup_product_leads || 0,
    dsa_loan: s.dsa_loan_leads || 0,
  };

  const findDivisionIdForTrack = (trackKey, fallbackId) => {
    if (trackKey === 'dsa_loan') return '';
    if (trackKey === 'startup_product') {
      const swDiv = (data.divisions || []).find((d) => d.code === 'SOFTWARE_PRODUCTS');
      if (swDiv) return String(swDiv.id);
    }
    return fallbackId;
  };

  return (
    <Layout title="Digital Marketing & Ad Leads Dashboard">
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
        <div>
          <span className="badge bg-primary-subtle text-primary mb-1">DIGITAL MARKETING &amp; AD LEADS</span>
          <h4 className="fw-bold mb-1">Ad Campaigns, Customer Leads &amp; Auto-Routing</h4>
          <p className="text-secondary small mb-0">
            Capture Meta, Instagram, Google Ads, WhatsApp &amp; Web leads — IT/Startup leads route to Sales, while ONLY DSA campaign leads route through the Digital Marketing DSA Leads Portal into Zippy DSA Software.
          </p>
        </div>
        <div className="d-flex flex-wrap gap-2">
          {hasAnyRole(['digital_marketing_manager']) && (
            <Link to="/integrations" className="btn btn-outline-primary">
              <i className="bi bi-plug-fill me-1" /> API Integrations
            </Link>
          )}
          <Link to="/marketing/dsa-leads" className="btn btn-outline-danger fw-semibold">
            <i className="bi bi-funnel-fill me-1" /> DSA Leads Portal ({s.dsa_loan_leads || 0})
          </Link>
          <button type="button" className="btn btn-success fw-semibold" onClick={() => setShowLeadDrawer((v) => !v)}>
            <i className={`bi ${showLeadDrawer ? 'bi-x-lg' : 'bi-person-plus-fill'} me-1`} />
            {showLeadDrawer ? 'Close Lead Form' : 'Add Ad Customer Lead'}
          </button>
          <button type="button" className="btn btn-primary fw-semibold" onClick={() => setShowCampModal(true)}>
            <i className="bi bi-megaphone-fill me-1" /> Create Campaign
          </button>
        </div>
      </div>

      {/* Digital Marketing Sub-Portal Switcher (Ads vs DSA Leads Portal right after Ads) */}
      <div className="d-flex flex-wrap gap-2 mb-4 pb-2 border-bottom">
        <span className="btn btn-sm btn-primary fw-semibold disabled">
          <i className="bi bi-megaphone-fill me-1" /> Ad Campaigns &amp; All Leads
        </span>
        <Link to="/marketing/dsa-leads" className="btn btn-sm btn-outline-danger fw-semibold">
          <i className="bi bi-funnel-fill me-1" /> DSA Leads Portal (Ads / WA / Other &rarr; Zippy DSA App) · {s.dsa_synced_leads || 0}/{s.dsa_loan_leads || 0} Synced
        </Link>
      </div>

      {msg && <div className="alert alert-success py-2">{msg}</div>}
      {err && <div className="alert alert-danger py-2">{err}</div>}

      {/* Capture Ad Customer Lead Drawer */}
      {showLeadDrawer && (
        <div className="zippy-card bg-body p-4 mb-4 border border-success border-2">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <div>
              <h5 className="fw-bold text-success mb-0">
                <i className="bi bi-funnel-fill me-2" />
                Capture Ad Customer Lead &amp; Auto-Route to Sales Role
              </h5>
              <div className="small text-secondary">
                Customer details are saved under Digital Marketing Leads AND automatically appear in Sales Dashboard under the chosen Project Role.
              </div>
            </div>
            <button type="button" className="btn-close" onClick={() => setShowLeadDrawer(false)} />
          </div>
          <form onSubmit={captureAdLead} className="row g-3">
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Ad Campaign</label>
              <select
                className="form-select"
                value={leadForm.campaign_id}
                onChange={(e) => handleCampaignPickForLead(e.target.value)}
              >
                <option value="">Direct / Unassigned Campaign</option>
                {(data.campaigns || []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({String(c.platform).toUpperCase()})
                  </option>
                ))}
              </select>
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Ad Platform / Source *</label>
              <select
                className="form-select"
                value={leadForm.platform}
                onChange={(e) => setLeadForm({ ...leadForm, platform: e.target.value })}
              >
                <option value="facebook">Facebook Ads</option>
                <option value="instagram">Instagram Ads / Reels</option>
                <option value="google_ads">Google Ads</option>
                <option value="website">Company Website Form</option>
                <option value="whatsapp">WhatsApp Click-to-Chat</option>
                <option value="referral">Referral / Other</option>
              </select>
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Target Service / Portal *</label>
              <select
                className="form-select fw-semibold"
                value={leadForm.service_track}
                onChange={(e) => {
                  const nextTrack = e.target.value;
                  setLeadForm((prev) => ({
                    ...prev,
                    service_track: nextTrack,
                    business_division_id: findDivisionIdForTrack(nextTrack, prev.business_division_id),
                  }));
                }}
              >
                {MARKETING_CAMPAIGN_TARGET_LIST.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.label} ({t.key === 'startup_product' ? 'Product Buyer / Demo Lead' : t.key === 'dsa_loan' ? 'Auto-Save to Zippy DSA Leads Portal' : 'Auto-Route to Sales'})
                  </option>
                ))}
                <option value="none">General / Non-IT Lead</option>
              </select>
            </div>

            {leadForm.service_track === 'startup_product' && (
              <div className="col-md-4">
                <label className="form-label small fw-semibold">Zippy Software Product / App</label>
                <select
                  className="form-select"
                  value={leadForm.startup_product_id}
                  onChange={(e) => setLeadForm({ ...leadForm, startup_product_id: e.target.value })}
                >
                  <option value="">General Software Product Enquiry</option>
                  {(data.startup_products || []).map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      {sp.product_name} ({sp.product_code})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="col-md-4">
              <label className="form-label small fw-semibold">Customer Name *</label>
              <input
                type="text"
                className="form-control"
                placeholder="Customer Full Name"
                value={leadForm.customer_name}
                onChange={(e) => setLeadForm({ ...leadForm, customer_name: e.target.value })}
                required
              />
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">WhatsApp / Phone Number *</label>
              <input
                type="text"
                className="form-control"
                placeholder="+919876543210"
                value={leadForm.phone}
                onChange={(e) => setLeadForm({ ...leadForm, phone: e.target.value })}
                required
              />
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Customer Email</label>
              <input
                type="email"
                className="form-control"
                placeholder="customer@company.com"
                value={leadForm.email}
                onChange={(e) => setLeadForm({ ...leadForm, email: e.target.value })}
              />
            </div>

            {leadForm.service_track !== 'dsa_loan' && (
              <div className="col-md-4">
                <label className="form-label small fw-semibold">Business Division</label>
                <select
                  className="form-select"
                  value={leadForm.business_division_id}
                  onChange={(e) => setLeadForm({ ...leadForm, business_division_id: e.target.value })}
                >
                  {(data.divisions || []).map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
              </div>
            )}
            <div className="col-md-4">
              <label className="form-label small fw-semibold">
                {leadForm.service_track === 'dsa_loan' ? 'Required Loan Amount (INR)' : 'Expected Budget (INR)'}
              </label>
              <input
                type="number"
                className="form-control"
                placeholder={leadForm.service_track === 'dsa_loan' ? 'e.g. 2500000' : 'e.g. 50000'}
                value={leadForm.expected_budget_amount}
                onChange={(e) => setLeadForm({ ...leadForm, expected_budget_amount: e.target.value })}
              />
            </div>
            {leadForm.service_track === 'dsa_loan' ? (
              <div className="col-md-4 d-flex align-items-end">
                <div className="alert alert-danger py-2 px-3 mb-0 w-100 small">
                  <i className="bi bi-funnel-fill me-1" />
                  Bypasses IT Sales &amp; auto-saves directly to <strong>Zippy DSA Leads Portal</strong>.
                </div>
              </div>
            ) : (
              <div className="col-md-4 d-flex align-items-end">
                <div className="form-check mb-2">
                  <input
                    id="mktSlaCheck"
                    type="checkbox"
                    className="form-check-input"
                    checked={leadForm.trigger_10min_sla}
                    onChange={(e) => setLeadForm({ ...leadForm, trigger_10min_sla: e.target.checked })}
                  />
                  <label className="form-check-label small fw-semibold" htmlFor="mktSlaCheck">
                    Start 10-Min Calling SLA &amp; Alert Sales
                  </label>
                </div>
              </div>
            )}

            <div className="col-12">
              <label className="form-label small fw-semibold">Ad Inquiry / Customer Requirements</label>
              <textarea
                rows={2}
                className="form-control"
                placeholder="Website, mobile app, or AI automation request captured from the ad..."
                value={leadForm.requirements_summary}
                onChange={(e) => setLeadForm({ ...leadForm, requirements_summary: e.target.value })}
              />
            </div>
            <div className="col-12 d-flex justify-content-end gap-2">
              <button type="button" className="btn btn-outline-secondary" onClick={() => setShowLeadDrawer(false)}>Cancel</button>
              <button type="submit" className={`btn ${leadForm.service_track === 'dsa_loan' ? 'btn-danger' : 'btn-success'} fw-semibold`} disabled={savingLead}>
                {savingLead
                  ? 'Saving & Syncing...'
                  : leadForm.service_track === 'dsa_loan'
                    ? 'Save & Auto-Send to Zippy DSA Leads Portal'
                    : 'Save Ad Lead & Send to Sales Role'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Ad Metrics KPI Row */}
      <div className="row g-3 mb-4">
        <div className="col-6 col-lg-3"><div className="zippy-card bg-body p-3"><div className="text-secondary small">Total Ad Spend</div><div className="fs-4 fw-bold">{formatInr(s.total_spend)}</div></div></div>
        <div className="col-6 col-lg-3"><div className="zippy-card bg-body p-3"><div className="text-secondary small">Impressions / Clicks</div><div className="fs-4 fw-bold">{Number(s.total_impressions || 0).toLocaleString()} / {Number(s.total_clicks || 0).toLocaleString()}</div></div></div>
        <div className="col-6 col-lg-3"><div className="zippy-card bg-body p-3"><div className="text-secondary small">Meta + Google Leads</div><div className="fs-4 fw-bold text-primary">{s.meta_leads || 0} Meta · {s.google_leads || 0} Google</div></div></div>
        <div className="col-6 col-lg-3"><div className="zippy-card bg-body p-3"><div className="text-secondary small">WhatsApp &amp; Website Leads</div><div className="fs-4 fw-bold text-success">{s.whatsapp_leads || 0} WA · {s.website_leads || 0} Web</div></div></div>
      </div>

      {/* Role-Routed Ad Leads Filter Cards */}
      <div className="row g-3 mb-4">
        <div className="col-6 col-md-4 col-xl">
          <button
            type="button"
            onClick={() => setTrackFilter('')}
            className={`w-100 text-start zippy-card bg-body p-3 border-2 ${trackFilter === '' ? 'border-dark shadow-sm' : ''}`}
          >
            <div className="small text-secondary">All Ad Customer Leads</div>
            <div className="fs-4 fw-bold text-body">{s.total_leads || 0}</div>
            <div className="text-secondary" style={{ fontSize: '.72rem' }}>Click to view all leads</div>
          </button>
        </div>
        {MARKETING_CAMPAIGN_TARGET_LIST.map((t) => (
          <div className="col-6 col-md-4 col-xl" key={t.key}>
            <button
              type="button"
              onClick={() => setTrackFilter(trackFilter === t.key ? '' : t.key)}
              className={`w-100 text-start zippy-card bg-body p-3 border-2 ${trackFilter === t.key ? `border-${t.color} shadow-sm` : ''}`}
            >
              <div className={`small text-${t.color} fw-semibold`}>
                <i className={`bi ${t.icon} me-1`} />{t.shortLabel} Ad Leads
              </div>
              <div className={`fs-4 fw-bold text-${t.color}`}>{roleLeadCounts[t.key] || 0}</div>
              <div className="text-secondary" style={{ fontSize: '.72rem' }}>
                {t.key === 'startup_product'
                  ? 'Synced to Startup Products & Sales'
                  : t.key === 'dsa_loan'
                    ? 'Auto-saved to Zippy DSA Leads Portal'
                    : `Auto-synced to ${t.shortLabel} in Sales`}
              </div>
            </button>
          </div>
        ))}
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

      {/* Ad Customer Leads Table (Visible right inside Digital Marketing Role + Auto-Saved to Sales) */}
      <div className="zippy-card bg-body p-4 mb-4">
        <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
          <div>
            <h5 className="fw-bold mb-0">
              <i className="bi bi-people-fill text-success me-2" />
              Ad Customer Leads ({(data.ad_leads || []).length})
            </h5>
            <div className="small text-secondary">IT/Startup leads auto-route to Sales; DSA campaign leads sync directly to Zippy DSA Software Leads Portal.</div>
          </div>
          <div className="d-flex gap-2">
            <Link to="/marketing/dsa-leads" className="btn btn-sm btn-outline-danger fw-semibold">Open DSA Leads Portal</Link>
            <Link to="/leads" className="btn btn-sm btn-outline-primary">Open IT CRM Leads</Link>
          </div>
        </div>
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th>Lead</th>
                <th>Customer</th>
                <th>Ad Platform / Campaign</th>
                <th>Auto-Routed Sales Role</th>
                <th>Requirements</th>
                <th>Status</th>
                <th className="text-end">Details</th>
              </tr>
            </thead>
            <tbody>
              {(data.ad_leads || []).length === 0 ? (
                <tr><td colSpan={7} className="text-center text-secondary py-4">No ad customer leads yet. Click "Add Ad Customer Lead" or connect Meta/Google webhooks.</td></tr>
              ) : (
                (data.ad_leads || []).map((l) => {
                  const tm = l.service_track ? MARKETING_TARGET_META[l.service_track] : null;
                  return (
                    <tr key={l.id}>
                      <td className="fw-semibold">{l.lead_code}</td>
                      <td>
                        <div className="fw-semibold">{l.customer_name}</div>
                        <div className="small text-secondary">{l.phone_e164}</div>
                      </td>
                      <td className="small">
                        <span className="badge bg-light text-dark border">{l.source_name || 'Campaign'}</span>
                        <div className="text-secondary">{l.campaign_name || l.division_name || 'Direct Ad'}</div>
                      </td>
                      <td>
                        {tm ? (
                          <span className={`badge bg-${tm.color}-subtle text-${tm.color}`}>
                            <i className={`bi ${tm.icon} me-1`} />
                            {tm.label}
                          </span>
                        ) : (
                          <span className="badge bg-secondary-subtle text-secondary">General Sales</span>
                        )}
                        {l.service_track === 'dsa_loan' && (
                          <div className="mt-1">
                            <span className={`badge ${l.dsa_sync_status === 'synced' ? 'bg-success-subtle text-success' : 'bg-warning-subtle text-warning-emphasis'}`}>
                              {l.dsa_sync_status === 'synced' ? `DSA Synced${l.external_dsa_lead_code ? ` · ${l.external_dsa_lead_code}` : ''}` : 'DSA Pending Sync'}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="small text-secondary text-truncate" style={{ maxWidth: '240px' }} title={l.requirements_summary || ''}>
                        {l.requirements_summary || '-'}
                      </td>
                      <td>
                        <span className="badge bg-primary-subtle text-primary">
                          {String(l.lead_status).replace(/_/g, ' ').toUpperCase()}
                        </span>
                      </td>
                      <td className="text-end">
                        {l.service_track === 'dsa_loan' ? (
                          <Link to="/marketing/dsa-leads" className="btn btn-sm btn-outline-danger">DSA Portal</Link>
                        ) : (
                          <Link to={`/leads/${l.id}`} className="btn btn-sm btn-outline-secondary">View</Link>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Campaigns Table */}
      <div className="zippy-card bg-body p-3">
        <h5 className="fw-bold mb-3">Campaign Performance &amp; Target Project Role</h5>
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead>
              <tr><th>Campaign</th><th>Platform</th><th>Target Sales Role</th><th>Division</th><th>Assigned To</th><th>Budget / Spend</th><th>Impr / Clicks</th><th>Leads / Conv %</th><th>Status</th></tr>
            </thead>
            <tbody>
              {data.campaigns.length === 0 ? (
                <tr><td colSpan={9} className="text-center text-secondary py-4">No campaigns yet.</td></tr>
              ) : (
                data.campaigns.map((c) => {
                  const convRate = c.leads_count > 0 ? ((c.conversions_count / c.leads_count) * 100).toFixed(2) : '0.00';
                  const tm = c.service_track ? MARKETING_TARGET_META[c.service_track] : null;
                  return (
                    <tr key={c.id}>
                      <td><div className="fw-semibold">{c.name}</div><div className="small text-secondary">UTM: {c.utm_campaign || '-'}</div></td>
                      <td><span className="badge bg-info-subtle text-info">{String(c.platform).toUpperCase()}</span></td>
                      <td>
                        {tm ? (
                          <span className={`badge bg-${tm.color}-subtle text-${tm.color}`}>{tm.shortLabel}</span>
                        ) : (
                          <span className="text-secondary small">General</span>
                        )}
                      </td>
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

      {showCampModal && (
        <div
          className="zippy-react-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowCampModal(false);
          }}
        >
          <div className="zippy-react-modal-dialog modal-sm-custom card bg-body shadow-lg border-0 rounded-4 overflow-hidden">
            <form onSubmit={createCampaign}>
              <div className="d-flex justify-content-between align-items-center px-4 py-3 border-bottom">
                <h5 className="fw-bold mb-0">Create Ad Campaign</h5>
                <button type="button" className="btn-close" onClick={() => setShowCampModal(false)} aria-label="Close" />
              </div>
              <div className="p-4 row g-3">
                <div className="col-12">
                  <label className="form-label">Campaign Name *</label>
                  <input
                    className="form-control"
                    value={form.name}
                    placeholder={form.service_track === 'startup_product' ? 'e.g. Zippy Enterprises Pvt Ltd — Product Campaign' : 'Campaign Name'}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    required
                  />
                  {form.service_track === 'startup_product' && (
                    <div className="form-text">
                      Company-named ad campaigns for Startup Products route leads to Sales Executive under <strong>Zippy Enterprises Startup Ideas</strong>.
                    </div>
                  )}
                </div>
                <div className="col-md-6">
                  <label className="form-label">Platform *</label>
                  <select className="form-select" value={form.platform} onChange={(e) => setForm({ ...form, platform: e.target.value })}>
                    <option value="facebook">Facebook Ads</option>
                    <option value="instagram">Instagram Ads / Reels</option>
                    <option value="google_ads">Google Ads</option>
                    <option value="website">Company Website</option>
                    <option value="whatsapp">WhatsApp Click-to-Chat</option>
                    <option value="referral">Referral / Other</option>
                  </select>
                </div>
                <div className="col-md-6">
                  <label className="form-label">Target Service / Portal *</label>
                  <select
                    className="form-select fw-semibold"
                    value={form.service_track}
                    onChange={(e) => {
                      const nextTrack = e.target.value;
                      setForm((prev) => ({
                        ...prev,
                        service_track: nextTrack,
                        business_division_id: findDivisionIdForTrack(nextTrack, prev.business_division_id),
                      }));
                    }}
                  >
                    {MARKETING_CAMPAIGN_TARGET_LIST.map((t) => (
                      <option key={t.key} value={t.key}>{t.label}</option>
                    ))}
                    <option value="none">General / Non-IT Division</option>
                  </select>
                </div>
                {form.service_track === 'startup_product' && (
                  <div className="col-12">
                    <label className="form-label">Zippy Software Product / App</label>
                    <select
                      className="form-select"
                      value={form.startup_product_id}
                      onChange={(e) => setForm({ ...form, startup_product_id: e.target.value })}
                    >
                      <option value="">General Software Product Campaign</option>
                      {(data.startup_products || []).map((sp) => (
                        <option key={sp.id} value={sp.id}>{sp.product_name} ({sp.product_code})</option>
                      ))}
                    </select>
                  </div>
                )}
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
                <div className="col-12"><label className="form-label">External Campaign ID</label><input className="form-control" value={form.external_campaign_id} onChange={(e) => setForm({ ...form, external_campaign_id: e.target.value })} /></div>
              </div>
              <div className="d-flex justify-content-end gap-2 px-4 py-3 border-top bg-body-tertiary">
                <button type="button" className="btn btn-outline-secondary" onClick={() => setShowCampModal(false)}>Close</button>
                <button type="submit" disabled={savingCamp} className="btn btn-primary fw-semibold">
                  {savingCamp ? 'Saving...' : 'Save Campaign'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Layout>
  );
}
