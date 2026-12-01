import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiFetch, formatInr, getCachedApi, scrollToTopIfNeeded } from '../api/client.js';
import Layout from '../components/Layout.jsx';
import { ALL_TRACK_META, DELIVERY_BADGE, MARKETING_SALES_TRACK_LIST, TRACK_META, resolveSalesTrackScope } from '../config/developerTracks.js';
import { BANK_PARTNERS, EMPLOYMENT_TYPES, LOAN_TYPES, resolveDsaAppUrl } from '../config/dsaLoans.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function SalesDashboardPage() {
  const { user, hasAnyRole } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const salesScope = resolveSalesTrackScope(user);
  const lockedTrack = salesScope !== null && salesScope.length === 1 ? salesScope[0] : '';
  const initialTrack = searchParams.get('track') || lockedTrack;

  const [data, setData] = useState({
    can_see_all_tracks: salesScope === null,
    allowed_tracks: salesScope || MARKETING_SALES_TRACK_LIST.map((t) => t.key),
    pipeline_leads: [],
    role_counts: { all: 0, web_developer: 0, app_developer: 0, ai_agent_developer: 0, startup_product: 0, dsa_loan: 0, unassigned: 0 },
    overdue_escalations: [],
    projects: [],
    startup_products: [],
    startup_confirmed_clients: [],
    dsa_loan_cases: [],
    dsa_staff: [],
  });
  const [trackFilter, setTrackFilter] = useState(initialTrack);
  const [confirmProdOpen, setConfirmProdOpen] = useState(false);
  const [confirmDsaOpen, setConfirmDsaOpen] = useState(false);
  const [savingDsaClient, setSavingDsaClient] = useState(false);
  const [dsaClientForm, setDsaClientForm] = useState({
    linked_lead_id: '',
    customer_name: '',
    customer_phone: '',
    customer_email: '',
    city_location: '',
    employment_type: 'business_owner',
    business_or_employer_name: '',
    loan_type: 'home_loan',
    requested_amount: '',
    monthly_income: '',
    cibil_score: '',
    bank_nbfc_partner: '',
    dsa_commission_pct: '1.5',
    dsa_commission_amount: '',
    requirements_notes: '',
    required_docs_summary: '',
    assigned_handler_id: '',
  });
  const [prodClientForm, setProdClientForm] = useState({
    linked_lead_id: '',
    startup_product_id: '',
    buyer_name: '',
    buyer_business: '',
    buyer_phone: '',
    buyer_email: '',
    plan_type: 'subscription',
    seats_or_units: '1',
    sale_amount: '',
    payment_status: 'paid',
    payment_method: 'UPI / Razorpay',
    reference_number: '',
    customer_site_url: '',
    notes: '',
  });
  const [savingProdClient, setSavingProdClient] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadSalesDashboard = () => {
    const effective = trackFilter || lockedTrack;
    const qs = effective ? `?track=${encodeURIComponent(effective)}` : '';
    const path = `/sales/dashboard${qs}`;
    const cached = getCachedApi(path);
    if (cached) setData(cached);
    setErr('');
    return apiFetch(path)
      .then(setData)
      .catch((e) => setErr(e.message));
  };

  useEffect(() => {
    const paramTrack = searchParams.get('track') || lockedTrack;
    if (paramTrack !== trackFilter) setTrackFilter(paramTrack);
  }, [searchParams, lockedTrack]);

  useEffect(() => {
    loadSalesDashboard();
  }, [trackFilter, lockedTrack]);

  const openConfirmProductClient = (lead = null) => {
    const products = data.startup_products || [];
    const matched = (lead?.startup_product_id && products.find((p) => p.id === lead.startup_product_id)) || products[0] || null;
    setConfirmProdOpen(true);
    setProdClientForm({
      linked_lead_id: lead?.id ? String(lead.id) : '',
      startup_product_id: matched ? String(matched.id) : '',
      buyer_name: lead?.customer_name || '',
      buyer_business: '',
      buyer_phone: lead?.phone_e164 || '',
      buyer_email: lead?.email || '',
      plan_type: matched?.pricing_model === 'internal_company' ? 'one_time' : (matched?.pricing_model || 'subscription'),
      seats_or_units: '1',
      sale_amount: matched?.selling_price ?? matched?.monthly_price ?? lead?.expected_budget_amount ?? '',
      payment_status: 'paid',
      payment_method: 'UPI / Razorpay',
      reference_number: '',
      customer_site_url: matched?.landing_page_url || matched?.demo_url || '',
      notes: lead?.requirements_summary || '',
    });
    scrollToTopIfNeeded();
  };

  const handleConfirmProductClient = async (e) => {
    e.preventDefault();
    setSavingProdClient(true);
    setMsg('');
    setErr('');
    try {
      const res = await apiFetch('/sales/startup-product-clients', {
        method: 'POST',
        body: prodClientForm,
      });
      setMsg(res.message);
      setConfirmProdOpen(false);
      await loadSalesDashboard();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSavingProdClient(false);
    }
  };

  const selectTrack = (nextTrack) => {
    setTrackFilter(nextTrack);
    const nextParams = new URLSearchParams(searchParams);
    if (nextTrack) nextParams.set('track', nextTrack);
    else nextParams.delete('track');
    setSearchParams(nextParams, { replace: true });
  };

  const canAccessDsa = salesScope === null || salesScope.includes('dsa_loan');

  const openConfirmDsaClient = (lead = null) => {
    const reqAmt = lead?.expected_budget_amount ? String(lead.expected_budget_amount) : '';
    const commAmt = reqAmt ? String(Math.round((Number(reqAmt) * 1.5) / 100)) : '';
    setConfirmProdOpen(false);
    setConfirmDsaOpen(true);
    setDsaClientForm({
      linked_lead_id: lead?.id ? String(lead.id) : '',
      customer_name: lead?.customer_name || '',
      customer_phone: lead?.phone_e164 || '',
      customer_email: lead?.email || '',
      city_location: '',
      employment_type: 'business_owner',
      business_or_employer_name: '',
      loan_type: 'home_loan',
      requested_amount: reqAmt,
      monthly_income: '',
      cibil_score: '',
      bank_nbfc_partner: '',
      dsa_commission_pct: '1.5',
      dsa_commission_amount: commAmt,
      requirements_notes: lead?.requirements_summary || '',
      required_docs_summary: 'PAN, Aadhaar, 6-Mo Bank Statement, ITR',
      assigned_handler_id: '',
    });
    scrollToTopIfNeeded();
  };

  const handleConfirmDsaClient = async (e) => {
    e.preventDefault();
    setSavingDsaClient(true);
    setMsg('');
    setErr('');
    try {
      const res = await apiFetch('/sales/dsa-loan-clients', {
        method: 'POST',
        body: dsaClientForm,
      });
      setMsg(res.message);
      setConfirmDsaOpen(false);
      await loadSalesDashboard();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSavingDsaClient(false);
    }
  };

  const rc = data.role_counts || {};
  const canSeeAll = data.can_see_all_tracks !== false && !lockedTrack;
  const lockedMeta = lockedTrack ? (ALL_TRACK_META[lockedTrack] || TRACK_META[lockedTrack]) : null;
  const confirmClientsUrl = lockedTrack ? `/sales/confirm-clients?track=${lockedTrack}` : '/sales/confirm-clients';

  return (
    <Layout
      title={
        lockedMeta
          ? `${lockedMeta.shortLabel} Sales Dashboard — Your Role Leads Only`
          : 'Sales Role Dashboard — Ad Leads by Project Role & Conversion'
      }
    >
      {msg && (
        <div className="alert alert-success py-2 d-flex flex-wrap justify-content-between align-items-center gap-2">
          <span>{msg}</span>
          <div className="d-flex gap-2">
            <Link to="/startup-products?tab=confirm_clients" className="btn btn-sm btn-outline-success">
              View in Product Confirm Clients
            </Link>
            <Link to="/startup-product-maintenance" className="btn btn-sm btn-outline-danger">
              Startup Product Clients Maint.
            </Link>
            {canAccessDsa && (
              <a
                href={resolveDsaAppUrl(data?.dsa_app_url)}
                target="_blank"
                rel="noreferrer"
                className="btn btn-sm btn-danger fw-semibold"
              >
                <i className="bi bi-box-arrow-up-right me-1" /> Open Separate Zippy DSA App
              </a>
            )}
          </div>
        </div>
      )}
      {err && <div className="alert alert-danger py-2">{err}</div>}

      {/* Direct Confirm DSA Loan Client Drawer -> Auto-pushes to Separate Zippy DSA Software App -> Loan Confirm Clients */}
      {confirmDsaOpen && (
        <div className="zippy-card bg-body p-4 mb-4 border border-2 border-danger">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <div>
              <h5 className="fw-bold text-danger mb-0">
                <i className="bi bi-bank2 me-2" />
                Confirm DSA Loan Client &rarr; Send Live to Separate Zippy DSA Software App
              </h5>
              <div className="small text-secondary">
                Enter client loan amount needed (Entha Kavali), loan needs/requirements (Ememi Kavali) &amp; our commission (Commission Entha) — pushes automatically to <strong>Zippy DSA Software &rarr; Loan Confirm Clients</strong> for application forms, KYC docs &amp; disbursement.
              </div>
            </div>
            <button type="button" className="btn-close" onClick={() => setConfirmDsaOpen(false)} />
          </div>
          <form onSubmit={handleConfirmDsaClient} className="row g-3">
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Customer Name *</label>
              <input className="form-control" value={dsaClientForm.customer_name} onChange={(e) => setDsaClientForm({ ...dsaClientForm, customer_name: e.target.value })} required />
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Customer Phone *</label>
              <input className="form-control" value={dsaClientForm.customer_phone} onChange={(e) => setDsaClientForm({ ...dsaClientForm, customer_phone: e.target.value })} required />
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Loan Category / Type *</label>
              <select className="form-select fw-semibold" value={dsaClientForm.loan_type} onChange={(e) => setDsaClientForm({ ...dsaClientForm, loan_type: e.target.value })}>
                {LOAN_TYPES.map((lt) => <option key={lt.key} value={lt.key}>{lt.label}</option>)}
              </select>
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Loan Amount Needed (Entha Kavali — INR) *</label>
              <input
                type="number"
                className="form-control fw-bold"
                placeholder="e.g. 2500000"
                value={dsaClientForm.requested_amount}
                onChange={(e) => {
                  const amt = e.target.value;
                  const pct = Number(dsaClientForm.dsa_commission_pct || 0);
                  const comm = amt && pct > 0 ? String(Math.round((Number(amt) * pct) / 100)) : dsaClientForm.dsa_commission_amount;
                  setDsaClientForm({ ...dsaClientForm, requested_amount: amt, dsa_commission_amount: comm });
                }}
                required
              />
            </div>
            <div className="col-md-2">
              <label className="form-label small fw-semibold">Commission (%)</label>
              <input
                type="number"
                step="0.01"
                className="form-control"
                value={dsaClientForm.dsa_commission_pct}
                onChange={(e) => {
                  const pct = e.target.value;
                  const amt = Number(dsaClientForm.requested_amount || 0);
                  const comm = amt > 0 && Number(pct || 0) > 0 ? String(Math.round((amt * Number(pct)) / 100)) : dsaClientForm.dsa_commission_amount;
                  setDsaClientForm({ ...dsaClientForm, dsa_commission_pct: pct, dsa_commission_amount: comm });
                }}
              />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Our Commission (INR)</label>
              <input
                type="number"
                className="form-control fw-bold text-success"
                value={dsaClientForm.dsa_commission_amount}
                onChange={(e) => setDsaClientForm({ ...dsaClientForm, dsa_commission_amount: e.target.value })}
              />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Preferred Bank / NBFC</label>
              <input
                list="salesDsaBanks"
                className="form-control"
                placeholder="HDFC / SBI / ICICI..."
                value={dsaClientForm.bank_nbfc_partner}
                onChange={(e) => setDsaClientForm({ ...dsaClientForm, bank_nbfc_partner: e.target.value })}
              />
              <datalist id="salesDsaBanks">{BANK_PARTNERS.map((b) => <option key={b} value={b} />)}</datalist>
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Employment Profile</label>
              <select className="form-select" value={dsaClientForm.employment_type} onChange={(e) => setDsaClientForm({ ...dsaClientForm, employment_type: e.target.value })}>
                {EMPLOYMENT_TYPES.map((emp) => <option key={emp.key} value={emp.key}>{emp.label}</option>)}
              </select>
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Monthly Income (INR)</label>
              <input type="number" className="form-control" value={dsaClientForm.monthly_income} onChange={(e) => setDsaClientForm({ ...dsaClientForm, monthly_income: e.target.value })} />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">City / Location</label>
              <input className="form-control" placeholder="City / Area" value={dsaClientForm.city_location} onChange={(e) => setDsaClientForm({ ...dsaClientForm, city_location: e.target.value })} />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Assign DSA Executive</label>
              <select className="form-select" value={dsaClientForm.assigned_handler_id} onChange={(e) => setDsaClientForm({ ...dsaClientForm, assigned_handler_id: e.target.value })}>
                <option value="">Auto / DSA Loan Team</option>
                {(data.dsa_staff || []).map((st) => <option key={st.id} value={st.id}>{st.name}</option>)}
              </select>
            </div>
            <div className="col-12">
              <label className="form-label small fw-semibold">What Customer Needs &amp; Requirements (Ememi Kavali / Docs) *</label>
              <textarea
                rows={2}
                className="form-control"
                placeholder="Loan purpose, collateral/property details, ready KYC docs, timeline..."
                value={dsaClientForm.requirements_notes}
                onChange={(e) => setDsaClientForm({ ...dsaClientForm, requirements_notes: e.target.value })}
                required
              />
            </div>
            <div className="col-12 d-flex justify-content-end gap-2">
              <button type="button" className="btn btn-outline-secondary" onClick={() => setConfirmDsaOpen(false)}>Cancel</button>
              <button type="submit" disabled={savingDsaClient} className="btn btn-danger fw-semibold">
                {savingDsaClient ? 'Pushing to Separate Zippy DSA App...' : 'Confirm & Send Live to Zippy DSA App'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Direct Confirm Startup Product Client Drawer right inside Sales Dashboard */}
      {confirmProdOpen && (
        <div className="zippy-card bg-body p-4 mb-4 border border-2 border-danger">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <div>
              <h5 className="fw-bold text-danger mb-0">
                <i className="bi bi-rocket-takeoff-fill me-2" />
                Confirm Startup Product Client — Zippy Enterprises Startup Ideas
              </h5>
              <div className="small text-secondary">
                Enter buyer details and price after calling — saves into Startup Ideas Portal &rarr; <strong>Product Confirm Clients</strong> and the separate <strong>Startup Product Clients Maintenance</strong> portal.
              </div>
            </div>
            <button type="button" className="btn-close" onClick={() => setConfirmProdOpen(false)} />
          </div>
          <form onSubmit={handleConfirmProductClient} className="row g-3">
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Select Zippy Product / Site / App *</label>
              <select
                className="form-select fw-semibold"
                value={prodClientForm.startup_product_id}
                onChange={(e) => {
                  const p = (data.startup_products || []).find((x) => String(x.id) === e.target.value);
                  setProdClientForm((prev) => ({
                    ...prev,
                    startup_product_id: e.target.value,
                    sale_amount: p?.selling_price ?? p?.monthly_price ?? prev.sale_amount,
                    customer_site_url: p?.landing_page_url || p?.demo_url || prev.customer_site_url,
                  }));
                }}
                required
              >
                <option value="">-- Choose Product --</option>
                {(data.startup_products || []).map((p) => (
                  <option key={p.id} value={p.id}>{p.product_name} ({p.product_code})</option>
                ))}
              </select>
              {(data.startup_products || []).length === 0 && (
                <div className="form-text text-warning-emphasis">
                  No startup products yet — create one in <Link to="/startup-products">Startup Ideas Portal</Link> first.
                </div>
              )}
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Client / Buyer Name *</label>
              <input
                className="form-control"
                value={prodClientForm.buyer_name}
                onChange={(e) => setProdClientForm({ ...prodClientForm, buyer_name: e.target.value })}
                required
              />
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Client Business / Company</label>
              <input
                className="form-control"
                placeholder="e.g. Sri Sai Enterprises"
                value={prodClientForm.buyer_business}
                onChange={(e) => setProdClientForm({ ...prodClientForm, buyer_business: e.target.value })}
              />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Client Phone *</label>
              <input
                className="form-control"
                value={prodClientForm.buyer_phone}
                onChange={(e) => setProdClientForm({ ...prodClientForm, buyer_phone: e.target.value })}
                required
              />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Client Email</label>
              <input
                type="email"
                className="form-control"
                value={prodClientForm.buyer_email}
                onChange={(e) => setProdClientForm({ ...prodClientForm, buyer_email: e.target.value })}
              />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Confirmed Price (INR) *</label>
              <input
                type="number"
                className="form-control fw-bold"
                value={prodClientForm.sale_amount}
                onChange={(e) => setProdClientForm({ ...prodClientForm, sale_amount: e.target.value })}
                required
              />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Plan Type</label>
              <select
                className="form-select"
                value={prodClientForm.plan_type}
                onChange={(e) => setProdClientForm({ ...prodClientForm, plan_type: e.target.value })}
              >
                <option value="subscription">Monthly / Annual Subscription</option>
                <option value="one_time">One-Time Software License</option>
                <option value="enterprise_license">Enterprise Custom License</option>
                <option value="freemium">Starter + Upgrade</option>
              </select>
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Payment Status</label>
              <select
                className="form-select"
                value={prodClientForm.payment_status}
                onChange={(e) => setProdClientForm({ ...prodClientForm, payment_status: e.target.value })}
              >
                <option value="paid">Paid (Syncs Accountant)</option>
                <option value="partial">Partial Advance</option>
                <option value="pending">Pending Invoice</option>
              </select>
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Customer Live Site / Portal URL</label>
              <input
                className="form-control"
                placeholder="https://customer-app.zippy.in"
                value={prodClientForm.customer_site_url}
                onChange={(e) => setProdClientForm({ ...prodClientForm, customer_site_url: e.target.value })}
              />
            </div>
            <div className="col-md-5">
              <label className="form-label small fw-semibold">Sales Confirmation Notes</label>
              <input
                className="form-control"
                placeholder="Notes for Onboarding & Support..."
                value={prodClientForm.notes}
                onChange={(e) => setProdClientForm({ ...prodClientForm, notes: e.target.value })}
              />
            </div>
            <div className="col-12 d-flex justify-content-end gap-2">
              <button type="button" className="btn btn-outline-secondary" onClick={() => setConfirmProdOpen(false)}>Cancel</button>
              <button type="submit" disabled={savingProdClient} className="btn btn-danger fw-semibold">
                {savingProdClient ? 'Confirming...' : 'Confirm & Save to Startup Portal Clients'}
              </button>
            </div>
          </form>
        </div>
      )}

      {data.overdue_escalations.length > 0 && (
        <div className="alert alert-danger d-flex justify-content-between align-items-center">
          <div><strong><i className="bi bi-bell-fill me-1" /> {data.overdue_escalations.length} Escalated Overdue Calling Task(s)</strong> require attention.</div>
          {hasAnyRole(['sales_manager', 'sales_telecaller']) && (
            <Link to="/telecaller" className="btn btn-sm btn-danger">View Telecaller Queue</Link>
          )}
        </div>
      )}

      {/* Role-Based Ad Lead Cards */}
      {canSeeAll ? (
        <div className="row g-3 mb-4">
          <div className="col-6 col-md-4 col-xl">
            <button
              type="button"
              onClick={() => selectTrack('')}
              className={`w-100 text-start zippy-card bg-body p-3 border-2 ${trackFilter === '' ? 'border-dark shadow-sm' : ''}`}
            >
              <div className="d-flex justify-content-between align-items-center mb-1">
                <span className="badge bg-dark-subtle text-dark">ALL SALES LEADS</span>
                {trackFilter === '' && <i className="bi bi-check-circle-fill text-dark" />}
              </div>
              <div className="fs-4 fw-bold text-body">{rc.all || 0}</div>
              <div className="text-secondary" style={{ fontSize: '.74rem' }}>All Incoming &amp; Active Leads</div>
            </button>
          </div>
          {MARKETING_SALES_TRACK_LIST.map((t) => {
            const isSelected = trackFilter === t.key;
            const isStartup = t.key === 'startup_product';
            const isDsa = t.key === 'dsa_loan';
            return (
              <div className="col-6 col-md-4 col-xl" key={t.key}>
                <button
                  type="button"
                  onClick={() => selectTrack(t.key)}
                  className={`w-100 text-start zippy-card bg-body p-3 border-2 ${isSelected ? `border-${t.color} shadow-sm` : ''}`}
                >
                  <div className="d-flex justify-content-between align-items-center mb-1">
                    <span className={`badge bg-${t.color}-subtle text-${t.color}`}>
                      <i className={`bi ${t.icon} me-1`} />
                      {isStartup ? 'Zippy Startup Ideas' : isDsa ? 'DSA Loan Service' : t.shortLabel}
                    </span>
                    {isSelected && <i className={`bi bi-check-circle-fill text-${t.color}`} />}
                  </div>
                  <div className={`fs-4 fw-bold text-${t.color}`}>{rc[t.key] || 0}</div>
                  <div className="text-secondary text-truncate" style={{ fontSize: '.74rem' }}>
                    {isStartup ? 'Zippy Enterprises Startup Ideas' : isDsa ? 'Loan Leads -> Zippy DSA App' : `Ad Leads for ${t.shortLabel}`}
                  </div>
                </button>
              </div>
            );
          })}
        </div>
      ) : lockedMeta ? (
        <div className={`zippy-card bg-body p-3 mb-4 border-${lockedMeta.color} border-2`}>
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
            <div className="d-flex align-items-center gap-3">
              <div className={`rounded-3 bg-${lockedMeta.color} text-white d-flex align-items-center justify-content-center`} style={{ width: '44px', height: '44px' }}>
                <i className={`bi ${lockedMeta.icon} fs-5`} />
              </div>
              <div>
                <span className={`badge bg-${lockedMeta.color}-subtle text-${lockedMeta.color} mb-1`}>
                  ROLE-SCOPED WORKSPACE · {lockedMeta.shortLabel.toUpperCase()} ONLY
                </span>
                <h5 className="fw-bold mb-0">{lockedMeta.shortLabel} Ad Leads &amp; Client Confirmations</h5>
              </div>
            </div>
            <div className="text-end">
              <div className={`fs-3 fw-bold text-${lockedMeta.color}`}>{rc[lockedMeta.key] || 0}</div>
              <div className="small text-secondary">{lockedMeta.shortLabel} Leads</div>
            </div>
          </div>
        </div>
      ) : null}

      <div className="zippy-card bg-body p-4">
        <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
          <div>
            <h5 className="fw-bold mb-0">
              {lockedMeta
                ? `${lockedMeta.shortLabel} Sales Pipeline (Auto-Saved Leads & Confirm Clients)`
                : trackFilter === 'startup_product'
                  ? 'Zippy Enterprises Startup Ideas — Product Buyer Leads & Direct Confirmation'
                  : trackFilter === 'dsa_loan'
                    ? 'DSA Loan Service — Ad Leads & Loan Confirm Clients Handoff'
                    : 'Sales Pipeline (Auto-Saved Digital Marketing Leads, Pricing & Confirm Clients)'}
            </h5>
            <div className="small text-secondary">
              {lockedMeta
                ? `Showing only ${lockedMeta.shortLabel} customer leads assigned to your Sales role.`
                : trackFilter === 'startup_product'
                  ? 'Call product leads from Digital Marketing company ads, enter buyer details & price via Confirm Product Client, and save straight to Startup Ideas Portal.'
                  : trackFilter === 'dsa_loan'
                    ? 'Call DSA Loan ad leads, confirm loan amount needed, client needs & commission, and push automatically into Separate Zippy DSA Software App -> Loan Confirm Clients.'
                    : 'Customer leads from Digital Marketing ads enter here automatically under their target Project Role so Sales can close price, requirements & maintenance.'}
            </div>
          </div>
          <div className="d-flex flex-wrap gap-2">
            {canAccessDsa && (
              <>
                <button
                  type="button"
                  onClick={() => openConfirmDsaClient(null)}
                  className="btn btn-sm btn-danger fw-semibold"
                >
                  <i className="bi bi-bank2 me-1" /> Confirm DSA Loan Client ({(data.dsa_loan_cases || []).length})
                </button>
                <a
                  href={resolveDsaAppUrl(data?.dsa_app_url)}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-sm btn-outline-danger fw-semibold"
                >
                  <i className="bi bi-box-arrow-up-right me-1" /> Open Separate Zippy DSA App
                </a>
              </>
            )}
            {canSeeAll && (
              <button
                type="button"
                onClick={() => openConfirmProductClient(null)}
                className="btn btn-sm btn-outline-primary fw-semibold"
              >
                <i className="bi bi-rocket-takeoff-fill me-1" /> Confirm Product Client ({(data.startup_confirmed_clients || []).length})
              </button>
            )}
            <Link to={confirmClientsUrl} className="btn btn-sm btn-success fw-semibold">
              <i className="bi bi-person-check-fill me-1" /> Confirm Clients ({data.projects.length})
            </Link>
          </div>
        </div>
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead>
              <tr>
                <th>Lead &amp; Ad Source</th>
                <th>Customer</th>
                <th>Project Role</th>
                <th>Division / Model</th>
                <th>Expected / Quote Price</th>
                <th>Confirm Clients Status</th>
                <th>Lead Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.pipeline_leads.length === 0 ? (
                <tr><td colSpan={8} className="text-center text-secondary py-4">No leads match the selected project role yet.</td></tr>
              ) : (
                data.pipeline_leads.map((l) => {
                  const tm = l.confirmed_service_track ? ALL_TRACK_META[l.confirmed_service_track] : null;
                  const roleMeta = l.resolved_service_track ? ALL_TRACK_META[l.resolved_service_track] : null;
                  const dbadge = l.it_delivery_status ? DELIVERY_BADGE[l.it_delivery_status] : null;
                  return (
                    <tr key={l.id}>
                      <td>
                        <div className="fw-semibold">{l.lead_code}</div>
                        <span className="badge bg-light text-dark border" style={{ fontSize: '.7rem' }}>
                          {l.source_name || 'Direct'}
                        </span>
                        {l.campaign_name && (
                          <div className="text-secondary" style={{ fontSize: '.72rem' }}>{l.campaign_name}</div>
                        )}
                      </td>
                      <td>
                        <div className="fw-semibold">{l.customer_name}</div>
                        <div className="small text-secondary">{l.phone_e164}</div>
                      </td>
                      <td>
                        {roleMeta ? (
                          <span className={`badge bg-${roleMeta.color}-subtle text-${roleMeta.color}`}>
                            <i className={`bi ${roleMeta.icon} me-1`} />
                            {roleMeta.shortLabel}
                          </span>
                        ) : (
                          <span className="badge bg-secondary-subtle text-secondary">General</span>
                        )}
                      </td>
                      <td>
                        <div>{l.division_name || '-'}</div>
                        <div className="small text-secondary">{l.model_name || '-'}</div>
                      </td>
                      <td>
                        <div>Exp: {l.expected_budget_amount ? formatInr(l.expected_budget_amount) : (l.expected_budget_range || '-')}</div>
                        {l.latest_quote_amount && <div className="small text-success fw-semibold">Quoted: {formatInr(l.latest_quote_amount)}</div>}
                      </td>
                      <td>
                        {l.it_project_code && tm ? (
                          <div>
                            <span className={`badge bg-${tm.color}-subtle text-${tm.color} me-1`}>{tm.shortLabel}</span>
                            {dbadge && <span className={`badge ${dbadge.cls}`}>{dbadge.label}</span>}
                            <div className="small text-secondary">{l.it_project_code}</div>
                          </div>
                        ) : l.confirmed_project_code ? (
                          <span className="badge bg-success-subtle text-success">Confirmed · {l.confirmed_project_code}</span>
                        ) : (
                          <span className="badge bg-secondary-subtle text-secondary">Pending Client Confirmation</span>
                        )}
                      </td>
                      <td><span className="badge bg-primary-subtle text-primary">{String(l.lead_status).replace(/_/g, ' ').toUpperCase()}</span></td>
                      <td className="text-end">
                        <div className="d-inline-flex gap-1">
                          {l.resolved_service_track === 'startup_product' && (
                            <button
                              type="button"
                              onClick={() => openConfirmProductClient(l)}
                              className="btn btn-sm btn-outline-primary fw-semibold"
                            >
                              Confirm Product Client
                            </button>
                          )}
                          {l.resolved_service_track === 'dsa_loan' && (
                            <button
                              type="button"
                              onClick={() => openConfirmDsaClient(l)}
                              className="btn btn-sm btn-danger fw-semibold"
                            >
                              Confirm DSA Loan
                            </button>
                          )}
                          <Link to={`/sales/leads/${l.id}`} className="btn btn-sm btn-success">
                            {l.lead_status === 'project_won' ? 'View / Update' : (l.resolved_service_track === 'startup_product' || l.resolved_service_track === 'dsa_loan' ? 'Call / Lead' : 'Requirements & Confirm')}
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </Layout>
  );
}
