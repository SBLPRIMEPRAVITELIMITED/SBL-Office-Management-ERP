import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch, formatInr } from '../api/client.js';
import Layout from '../components/Layout.jsx';

const DSA_LOAN_TYPE_OPTIONS = [
  'Home Loans',
  'Business MSME Loans',
  'Personal Loans',
  'Loan Against Property (LAP)',
  'Working Capital (CC / OD)',
  'Vehicle & Commercial Loans',
  'Balance Transfer + Top-Up',
  'Education Loans (India / Abroad)',
  'Gold & Instant Top-Up',
];

const SOURCE_OPTIONS = [
  { key: 'facebook', sourceCode: 'facebook_lead_ad', label: 'Facebook Lead Ads', badge: 'bg-primary-subtle text-primary', icon: 'bi-facebook' },
  { key: 'instagram', sourceCode: 'instagram_lead_ad', label: 'Instagram Ads / Reels', badge: 'bg-danger-subtle text-danger', icon: 'bi-instagram' },
  { key: 'google_ads', sourceCode: 'google_ads', label: 'Google Ads', badge: 'bg-warning-subtle text-warning-emphasis', icon: 'bi-google' },
  { key: 'whatsapp', sourceCode: 'whatsapp', label: 'WhatsApp Enquiry / Ad', badge: 'bg-success-subtle text-success', icon: 'bi-whatsapp' },
  { key: 'website', sourceCode: 'website_form', label: 'Company Website Form', badge: 'bg-info-subtle text-info-emphasis', icon: 'bi-globe2' },
  { key: 'referral', sourceCode: 'referral', label: 'Referral / Partner', badge: 'bg-secondary-subtle text-body', icon: 'bi-people-fill' },
  { key: 'manual', sourceCode: 'manual', label: 'Direct / Other Lead', badge: 'bg-dark-subtle text-body', icon: 'bi-person-plus-fill' },
];

function getSourceMeta(sourceCode) {
  return SOURCE_OPTIONS.find((s) => s.sourceCode === sourceCode) || {
    label: sourceCode || 'Campaign Lead',
    badge: 'bg-secondary-subtle text-body',
    icon: 'bi-funnel-fill',
  };
}

export default function MarketingDsaLeadsPage() {
  const [data, setData] = useState({ dsa_leads: [], campaigns: [], sources: [], stats: {} });
  const [channelFilter, setChannelFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [showAddLead, setShowAddLead] = useState(false);
  const [showCampModal, setShowCampModal] = useState(false);
  const [savingLead, setSavingLead] = useState(false);
  const [savingCamp, setSavingCamp] = useState(false);
  const [syncingId, setSyncingId] = useState(null);
  const [syncingAll, setSyncingAll] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const [leadForm, setLeadForm] = useState({
    customer_name: '',
    phone: '',
    email: '',
    city_location: '',
    campaign_id: '',
    platform: 'facebook',
    loan_type: 'Home Loans',
    requested_amount: '',
    employment_type: 'Salaried',
    monthly_income: '',
    requirements_summary: '',
  });

  const [campForm, setCampForm] = useState({
    name: '',
    platform: 'facebook',
    utm_campaign: '',
    external_campaign_id: '',
    budget: 15000,
  });

  const load = async () => {
    try {
      const res = await apiFetch('/marketing/dsa-leads');
      setData(res);
    } catch (e) {
      setErr(e.message);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filteredLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data.dsa_leads || []).filter((l) => {
      if (channelFilter === 'ads' && !['facebook_lead_ad', 'instagram_lead_ad', 'google_ads'].includes(l.source_code)) return false;
      if (channelFilter === 'whatsapp' && l.source_code !== 'whatsapp') return false;
      if (channelFilter === 'website' && l.source_code !== 'website_form') return false;
      if (channelFilter === 'other' && !['referral', 'manual'].includes(l.source_code)) return false;
      if (channelFilter === 'pending' && l.dsa_sync_status === 'synced') return false;
      if (q) {
        const hay = [
          l.lead_code,
          l.customer_name,
          l.phone_e164,
          l.loan_type,
          l.city_location,
          l.campaign_name,
          l.external_dsa_lead_code,
          l.requirements_summary,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.dsa_leads, channelFilter, search]);

  const handleSaveLead = async (e) => {
    e.preventDefault();
    setSavingLead(true);
    setMsg('');
    setErr('');
    try {
      const res = await apiFetch('/marketing/dsa-leads', {
        method: 'POST',
        body: leadForm,
      });
      setMsg(res.message);
      setShowAddLead(false);
      setLeadForm({
        customer_name: '',
        phone: '',
        email: '',
        city_location: '',
        campaign_id: '',
        platform: 'facebook',
        loan_type: 'Home Loans',
        requested_amount: '',
        employment_type: 'Salaried',
        monthly_income: '',
        requirements_summary: '',
      });
      await load();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSavingLead(false);
    }
  };

  const handleCreateCampaign = async (e) => {
    e.preventDefault();
    setSavingCamp(true);
    setMsg('');
    setErr('');
    try {
      await apiFetch('/marketing/campaigns', {
        method: 'POST',
        body: {
          ...campForm,
          service_track: 'dsa_loan',
        },
      });
      setMsg('DSA Ad Campaign created — all leads captured under this campaign auto-forward straight to Zippy DSA Software Leads Portal.');
      setShowCampModal(false);
      setCampForm({ name: '', platform: 'facebook', utm_campaign: '', external_campaign_id: '', budget: 15000 });
      await load();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSavingCamp(false);
    }
  };

  const handleRetrySync = async (leadId) => {
    setSyncingId(leadId);
    setMsg('');
    setErr('');
    try {
      const res = await apiFetch(`/marketing/dsa-leads/${leadId}/retry-sync`, { method: 'POST' });
      setMsg(res.message);
      await load();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSyncingId(null);
    }
  };

  const handleSyncAll = async () => {
    setSyncingAll(true);
    setMsg('');
    setErr('');
    try {
      const res = await apiFetch('/marketing/dsa-leads/sync-all', { method: 'POST' });
      setMsg(res.message);
      await load();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSyncingAll(false);
    }
  };

  const s = data.stats || {};

  return (
    <Layout title="Digital Marketing — DSA Leads Portal" backTo="/marketing">
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
        <div>
          <span className="badge bg-danger-subtle text-danger mb-1">DIGITAL MARKETING · DSA CAMPAIGN LEADS PORTAL</span>
          <h4 className="fw-bold mb-1">Ads, WhatsApp &amp; Other DSA Leads &rarr; Direct Zippy DSA Software Leads Portal</h4>
          <p className="text-secondary small mb-0">
            Strictly Digital Marketing only — captures DSA campaign leads from Facebook, Instagram, Google Ads, WhatsApp &amp; Other channels and saves ONLY DSA leads straight into Zippy DSA Software Leads Portal automatically.
          </p>
        </div>
        <div className="d-flex flex-wrap gap-2">
          <Link to="/marketing" className="btn btn-outline-secondary">
            <i className="bi bi-arrow-left me-1" /> Ad Campaigns
          </Link>
          <button type="button" className="btn btn-outline-primary" onClick={handleSyncAll} disabled={syncingAll}>
            <i className="bi bi-arrow-repeat me-1" /> {syncingAll ? 'Syncing...' : `Sync Pending (${s.pending_count || 0})`}
          </button>
          <button type="button" className="btn btn-outline-danger fw-semibold" onClick={() => setShowCampModal(true)}>
            <i className="bi bi-megaphone-fill me-1" /> New DSA Ad Campaign
          </button>
          <button type="button" className="btn btn-danger fw-semibold" onClick={() => setShowAddLead((v) => !v)}>
            <i className={`bi ${showAddLead ? 'bi-x-lg' : 'bi-plus-circle-fill'} me-1`} />
            {showAddLead ? 'Close Form' : 'Capture DSA Lead'}
          </button>
        </div>
      </div>

      {/* Sub-navigation bar linking Marketing Ads & DSA Leads Portal */}
      <div className="d-flex flex-wrap gap-2 mb-4 pb-2 border-bottom">
        <Link to="/marketing" className="btn btn-sm btn-outline-primary">
          <i className="bi bi-megaphone-fill me-1" /> Ad Campaigns &amp; IT/Startup Leads
        </Link>
        <span className="btn btn-sm btn-danger fw-semibold disabled">
          <i className="bi bi-funnel-fill me-1" /> DSA Leads Portal ({s.total || 0})
        </span>
      </div>

      {msg && <div className="alert alert-success py-2">{msg}</div>}
      {err && <div className="alert alert-danger py-2">{err}</div>}

      {/* Capture DSA Campaign Lead Drawer */}
      {showAddLead && (
        <div className="zippy-card bg-body p-4 mb-4 border border-danger border-2">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <div>
              <h5 className="fw-bold text-danger mb-0">
                <i className="bi bi-send-check-fill me-2" />
                Capture DSA Campaign Lead (Ads / WhatsApp / Other) &rarr; Zippy DSA Leads Portal
              </h5>
              <div className="small text-secondary">
                Saved directly to Digital Marketing DSA Leads Portal and auto-forwarded to Zippy DSA Software Leads Portal for DSA staff. Zero IT/Sales overlap.
              </div>
            </div>
            <button type="button" className="btn-close" onClick={() => setShowAddLead(false)} />
          </div>

          <form onSubmit={handleSaveLead} className="row g-3">
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Lead Channel / Source *</label>
              <select
                className="form-select fw-semibold"
                value={leadForm.platform}
                onChange={(e) => setLeadForm({ ...leadForm, platform: e.target.value })}
              >
                {SOURCE_OPTIONS.map((opt) => (
                  <option key={opt.key} value={opt.key}>{opt.label}</option>
                ))}
              </select>
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">DSA Ad Campaign</label>
              <select
                className="form-select"
                value={leadForm.campaign_id}
                onChange={(e) => {
                  const camp = (data.campaigns || []).find((c) => String(c.id) === e.target.value);
                  setLeadForm((prev) => ({
                    ...prev,
                    campaign_id: e.target.value,
                    platform: camp?.platform || prev.platform,
                  }));
                }}
              >
                <option value="">Direct / Unassigned DSA Campaign</option>
                {(data.campaigns || []).map((c) => (
                  <option key={c.id} value={c.id}>{c.name} ({String(c.platform).toUpperCase()})</option>
                ))}
              </select>
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Loan Category *</label>
              <select
                className="form-select"
                value={leadForm.loan_type}
                onChange={(e) => setLeadForm({ ...leadForm, loan_type: e.target.value })}
              >
                {DSA_LOAN_TYPE_OPTIONS.map((lt) => (
                  <option key={lt} value={lt}>{lt}</option>
                ))}
              </select>
            </div>

            <div className="col-md-4">
              <label className="form-label small fw-semibold">Customer Name *</label>
              <input
                className="form-control"
                placeholder="Customer Full Name"
                value={leadForm.customer_name}
                onChange={(e) => setLeadForm({ ...leadForm, customer_name: e.target.value })}
                required
              />
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">WhatsApp / Phone *</label>
              <input
                className="form-control"
                placeholder="+919876543210"
                value={leadForm.phone}
                onChange={(e) => setLeadForm({ ...leadForm, phone: e.target.value })}
                required
              />
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Required Loan Amount (INR)</label>
              <input
                type="number"
                className="form-control"
                placeholder="e.g. 2500000"
                value={leadForm.requested_amount}
                onChange={(e) => setLeadForm({ ...leadForm, requested_amount: e.target.value })}
              />
            </div>

            <div className="col-md-4">
              <label className="form-label small fw-semibold">City / Location</label>
              <input
                className="form-control"
                placeholder="e.g. Hyderabad"
                value={leadForm.city_location}
                onChange={(e) => setLeadForm({ ...leadForm, city_location: e.target.value })}
              />
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Customer Email</label>
              <input
                type="email"
                className="form-control"
                placeholder="customer@example.com"
                value={leadForm.email}
                onChange={(e) => setLeadForm({ ...leadForm, email: e.target.value })}
              />
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Employment Type</label>
              <select
                className="form-select"
                value={leadForm.employment_type}
                onChange={(e) => setLeadForm({ ...leadForm, employment_type: e.target.value })}
              >
                <option value="Salaried">Salaried</option>
                <option value="Self-Employed Business">Self-Employed Business</option>
                <option value="Self-Employed Professional">Self-Employed Professional</option>
                <option value="NRI / Other">NRI / Other</option>
              </select>
            </div>

            <div className="col-12">
              <label className="form-label small fw-semibold">Campaign Enquiry / Loan Requirements</label>
              <textarea
                rows={2}
                className="form-control"
                placeholder="Ad inquiry details, preferred bank, property/salary notes..."
                value={leadForm.requirements_summary}
                onChange={(e) => setLeadForm({ ...leadForm, requirements_summary: e.target.value })}
              />
            </div>

            <div className="col-12 d-flex justify-content-end gap-2">
              <button type="button" className="btn btn-outline-secondary" onClick={() => setShowAddLead(false)}>Cancel</button>
              <button type="submit" disabled={savingLead} className="btn btn-danger fw-semibold">
                {savingLead ? 'Saving & Sending...' : 'Save & Auto-Send to Zippy DSA Leads Portal'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Channel Filter KPI Cards */}
      <div className="row g-3 mb-4">
        <div className="col-6 col-md-4 col-xl">
          <button
            type="button"
            onClick={() => setChannelFilter('all')}
            className={`w-100 text-start zippy-card bg-body p-3 border-2 ${channelFilter === 'all' ? 'border-dark shadow-sm' : ''}`}
          >
            <div className="small text-secondary fw-semibold">All DSA Campaign Leads</div>
            <div className="fs-4 fw-bold text-body">{s.total || 0}</div>
            <div className="text-secondary" style={{ fontSize: '.72rem' }}>{s.active_dsa_campaigns || 0} active campaigns</div>
          </button>
        </div>
        <div className="col-6 col-md-4 col-xl">
          <button
            type="button"
            onClick={() => setChannelFilter(channelFilter === 'ads' ? 'all' : 'ads')}
            className={`w-100 text-start zippy-card bg-body p-3 border-2 ${channelFilter === 'ads' ? 'border-primary shadow-sm' : ''}`}
          >
            <div className="small text-primary fw-semibold"><i className="bi bi-megaphone-fill me-1" />Meta &amp; Google Ads</div>
            <div className="fs-4 fw-bold text-primary">{s.ads_leads || 0}</div>
            <div className="text-secondary" style={{ fontSize: '.72rem' }}>FB {s.facebook_leads || 0} · IG {s.instagram_leads || 0} · G {s.google_leads || 0}</div>
          </button>
        </div>
        <div className="col-6 col-md-4 col-xl">
          <button
            type="button"
            onClick={() => setChannelFilter(channelFilter === 'whatsapp' ? 'all' : 'whatsapp')}
            className={`w-100 text-start zippy-card bg-body p-3 border-2 ${channelFilter === 'whatsapp' ? 'border-success shadow-sm' : ''}`}
          >
            <div className="small text-success fw-semibold"><i className="bi bi-whatsapp me-1" />WhatsApp Leads</div>
            <div className="fs-4 fw-bold text-success">{s.whatsapp_leads || 0}</div>
            <div className="text-secondary" style={{ fontSize: '.72rem' }}>WA Bot &amp; Click-to-WA Ads</div>
          </button>
        </div>
        <div className="col-6 col-md-4 col-xl">
          <button
            type="button"
            onClick={() => setChannelFilter(channelFilter === 'other' ? 'all' : 'other')}
            className={`w-100 text-start zippy-card bg-body p-3 border-2 ${channelFilter === 'other' ? 'border-info shadow-sm' : ''}`}
          >
            <div className="small text-info fw-semibold"><i className="bi bi-globe2 me-1" />Web &amp; Other Leads</div>
            <div className="fs-4 fw-bold text-info">{(s.website_leads || 0) + (s.other_leads || 0)}</div>
            <div className="text-secondary" style={{ fontSize: '.72rem' }}>Web {s.website_leads || 0} · Other/Ref {s.other_leads || 0}</div>
          </button>
        </div>
        <div className="col-6 col-md-4 col-xl">
          <button
            type="button"
            onClick={() => setChannelFilter(channelFilter === 'pending' ? 'all' : 'pending')}
            className={`w-100 text-start zippy-card bg-body p-3 border-2 ${channelFilter === 'pending' ? 'border-danger shadow-sm' : ''}`}
          >
            <div className="small text-danger fw-semibold"><i className="bi bi-cloud-check-fill me-1" />Zippy DSA Synced</div>
            <div className="fs-4 fw-bold text-success">{s.synced_count || 0}</div>
            <div className="text-secondary" style={{ fontSize: '.72rem' }}>{s.pending_count || 0} pending retry</div>
          </button>
        </div>
      </div>

      {/* Leads Table */}
      <div className="zippy-card bg-body p-4">
        <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
          <div>
            <h5 className="fw-bold mb-0">
              DSA Campaign Leads Forwarded to Zippy DSA Software ({filteredLeads.length})
            </h5>
            <div className="small text-secondary">
              Automatic backend sync pushes ONLY DSA leads straight into Zippy DSA Software Leads Portal for DSA employees.
            </div>
          </div>
          <div className="d-flex gap-2 align-items-center">
            <input
              type="search"
              className="form-control form-control-sm"
              style={{ minWidth: '220px' }}
              placeholder="Search name, phone, loan type..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th>Lead</th>
                <th>Customer</th>
                <th>Channel / Ad Campaign</th>
                <th>Loan Requirement</th>
                <th>Zippy DSA Leads Portal Sync</th>
                <th className="text-end">Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredLeads.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center text-secondary py-4">
                    No DSA campaign leads match this filter yet. Capture a DSA lead or run your Meta / WhatsApp / Google Ads DSA campaigns.
                  </td>
                </tr>
              ) : (
                filteredLeads.map((l) => {
                  const sm = getSourceMeta(l.source_code);
                  const isSynced = l.dsa_sync_status === 'synced';
                  return (
                    <tr key={l.id}>
                      <td>
                        <div className="fw-semibold">{l.lead_code}</div>
                        <div className="small text-secondary">{String(l.enquired_at || '').slice(0, 16)}</div>
                      </td>
                      <td>
                        <div className="fw-semibold">{l.customer_name}</div>
                        <div className="small text-secondary">{l.phone_e164}{l.city_location ? ` · ${l.city_location}` : ''}</div>
                      </td>
                      <td className="small">
                        <span className={`badge ${sm.badge}`}>
                          <i className={`bi ${sm.icon} me-1`} />{sm.label}
                        </span>
                        <div className="text-secondary mt-1">{l.campaign_name || 'Direct Marketing DSA'}</div>
                      </td>
                      <td className="small">
                        <div className="fw-semibold">{l.loan_type}</div>
                        <div className="text-secondary">
                          {l.expected_budget_amount ? formatInr(l.expected_budget_amount) : '-'}
                        </div>
                      </td>
                      <td className="small">
                        {isSynced ? (
                          <div>
                            <span className="badge bg-success-subtle text-success">
                              <i className="bi bi-check-circle-fill me-1" />
                              Saved in Zippy DSA Leads Portal
                            </span>
                            {l.external_dsa_lead_code && (
                              <div className="text-secondary mt-1">DSA Lead: <strong>{l.external_dsa_lead_code}</strong></div>
                            )}
                          </div>
                        ) : (
                          <div>
                            <span className="badge bg-warning-subtle text-warning-emphasis">
                              <i className="bi bi-clock-history me-1" />
                              {l.dsa_sync_status === 'failed' ? 'Sync Retry Needed' : 'Pending Sync'}
                            </span>
                            {l.dsa_sync_error && (
                              <div className="text-danger mt-1" style={{ fontSize: '.72rem' }}>{l.dsa_sync_error}</div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="text-end">
                        <button
                          type="button"
                          className={`btn btn-sm ${isSynced ? 'btn-outline-secondary' : 'btn-danger fw-semibold'}`}
                          onClick={() => handleRetrySync(l.id)}
                          disabled={syncingId === l.id}
                        >
                          {syncingId === l.id ? 'Syncing...' : isSynced ? 'Re-Sync' : 'Push to DSA Portal'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create DSA Ad Campaign Modal */}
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
            <form onSubmit={handleCreateCampaign}>
              <div className="d-flex justify-content-between align-items-center px-4 py-3 border-bottom">
                <h5 className="fw-bold mb-0">New DSA Ad Campaign</h5>
                <button type="button" className="btn-close" onClick={() => setShowCampModal(false)} aria-label="Close" />
              </div>
              <div className="p-4 row g-3">
                <div className="col-12">
                  <label className="form-label">Campaign Name *</label>
                  <input
                    className="form-control"
                    placeholder="e.g. Hyderabad Home Loan Lead Ad"
                    value={campForm.name}
                    onChange={(e) => setCampForm({ ...campForm, name: e.target.value })}
                    required
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label">Platform *</label>
                  <select className="form-select" value={campForm.platform} onChange={(e) => setCampForm({ ...campForm, platform: e.target.value })}>
                    <option value="facebook">Facebook Ads</option>
                    <option value="instagram">Instagram Ads / Reels</option>
                    <option value="google_ads">Google Ads</option>
                    <option value="whatsapp">WhatsApp Click-to-Chat</option>
                    <option value="website">Company Website</option>
                    <option value="referral">Referral / Other</option>
                  </select>
                </div>
                <div className="col-md-6">
                  <label className="form-label">Budget (INR)</label>
                  <input type="number" className="form-control" value={campForm.budget} onChange={(e) => setCampForm({ ...campForm, budget: e.target.value })} />
                </div>
                <div className="col-md-6">
                  <label className="form-label">UTM Campaign</label>
                  <input className="form-control" value={campForm.utm_campaign} onChange={(e) => setCampForm({ ...campForm, utm_campaign: e.target.value })} />
                </div>
                <div className="col-md-6">
                  <label className="form-label">External Campaign ID</label>
                  <input className="form-control" value={campForm.external_campaign_id} onChange={(e) => setCampForm({ ...campForm, external_campaign_id: e.target.value })} />
                </div>
                <div className="col-12 small text-secondary">
                  All leads arriving under this campaign automatically bypass Zippy IT Sales and save directly inside Zippy DSA Software Leads Portal.
                </div>
              </div>
              <div className="d-flex justify-content-end gap-2 px-4 py-3 border-top bg-body-tertiary">
                <button type="button" className="btn btn-outline-secondary" onClick={() => setShowCampModal(false)}>Close</button>
                <button type="submit" disabled={savingCamp} className="btn btn-danger fw-semibold">
                  {savingCamp ? 'Creating...' : 'Create DSA Campaign'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Layout>
  );
}
