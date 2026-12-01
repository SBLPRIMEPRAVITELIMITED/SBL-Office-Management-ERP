import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiFetch, formatInr } from '../api/client.js';
import Layout from '../components/Layout.jsx';
import {
  PRICING_MODELS,
  PRODUCT_STAGES,
  PRODUCT_STAGE_MAP,
  PRODUCT_TYPES,
  PRODUCT_TYPE_MAP,
  SALE_PAYMENT_STATUSES,
} from '../config/startupProducts.js';
import { useAuth } from '../context/AuthContext.jsx';

const EMPTY_PRODUCT_FORM = {
  id: null,
  product_name: '',
  tagline: '',
  product_type: 'web_saas',
  stage: 'idea',
  target_audience: '',
  problem_statement: '',
  core_features: '',
  tech_stack: '',
  pricing_model: 'subscription',
  selling_price: '',
  monthly_price: '',
  demo_url: '',
  landing_page_url: '',
  repository_url: '',
  play_store_url: '',
  lead_developer_id: '',
  marketing_owner_id: '',
  sales_owner_id: '',
  activity_note: '',
};

const EMPTY_CAMPAIGN_FORM = {
  product_id: '',
  product_name: '',
  name: '',
  platform: 'facebook',
  assigned_employee_id: '',
  budget: '15000',
  utm_campaign: '',
};

const EMPTY_SALE_FORM = {
  product_id: '',
  product_name: '',
  linked_lead_id: '',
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
  notes: '',
};

export default function StartupProductsPage() {
  const { hasAnyRole } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [stageFilter, setStageFilter] = useState(searchParams.get('stage') || '');
  const [typeFilter, setTypeFilter] = useState(searchParams.get('product_type') || '');
  const [search, setSearch] = useState('');

  const [data, setData] = useState({
    stats: {},
    products: [],
    product_campaigns: [],
    product_leads: [],
    recent_sales: [],
    team_members: { developers: [], marketers: [], sales: [] },
  });
  const [loading, setLoading] = useState(true);
  const [showProductForm, setShowProductForm] = useState(false);
  const [productForm, setProductForm] = useState(EMPTY_PRODUCT_FORM);
  const [campaignTarget, setCampaignTarget] = useState(null);
  const [campaignForm, setCampaignForm] = useState(EMPTY_CAMPAIGN_FORM);
  const [saleTarget, setSaleTarget] = useState(null);
  const [saleForm, setSaleForm] = useState(EMPTY_SALE_FORM);

  const [detailData, setDetailData] = useState(null);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    const pStage = searchParams.get('stage') || '';
    const pType = searchParams.get('product_type') || '';
    if (pStage !== stageFilter) setStageFilter(pStage);
    if (pType !== typeFilter) setTypeFilter(pType);
  }, [searchParams]);

  const load = async (nextStage = stageFilter, nextType = typeFilter, nextSearch = search) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (nextStage) qs.set('stage', nextStage);
      if (nextType) qs.set('product_type', nextType);
      if (nextSearch.trim()) qs.set('search', nextSearch.trim());
      const res = await apiFetch(`/startup-products/dashboard${qs.toString() ? `?${qs.toString()}` : ''}`);
      setData(res);
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(stageFilter, typeFilter, search);
  }, [stageFilter, typeFilter]);

  const updateFilterParams = (nextStage, nextType) => {
    setStageFilter(nextStage);
    setTypeFilter(nextType);
    const next = new URLSearchParams();
    if (nextStage) next.set('stage', nextStage);
    if (nextType) next.set('product_type', nextType);
    setSearchParams(next, { replace: true });
  };

  const openNewProductForm = () => {
    setErr('');
    setMsg('');
    setCampaignTarget(null);
    setSaleTarget(null);
    setProductForm({ ...EMPTY_PRODUCT_FORM, stage: stageFilter || 'idea', product_type: typeFilter || 'web_saas' });
    setShowProductForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openEditProductForm = (p) => {
    setErr('');
    setMsg('');
    setCampaignTarget(null);
    setSaleTarget(null);
    setProductForm({
      id: p.id,
      product_name: p.product_name || '',
      tagline: p.tagline || '',
      product_type: p.product_type || 'web_saas',
      stage: p.stage || 'idea',
      target_audience: p.target_audience || '',
      problem_statement: p.problem_statement || '',
      core_features: p.core_features || '',
      tech_stack: p.tech_stack || '',
      pricing_model: p.pricing_model || 'subscription',
      selling_price: p.selling_price ?? '',
      monthly_price: p.monthly_price ?? '',
      demo_url: p.demo_url || '',
      landing_page_url: p.landing_page_url || '',
      repository_url: p.repository_url || '',
      play_store_url: p.play_store_url || '',
      lead_developer_id: p.lead_developer_id ? String(p.lead_developer_id) : '',
      marketing_owner_id: p.marketing_owner_id ? String(p.marketing_owner_id) : '',
      sales_owner_id: p.sales_owner_id ? String(p.sales_owner_id) : '',
      activity_note: '',
    });
    setShowProductForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      const payload = { ...productForm };
      delete payload.id;
      const res = productForm.id
        ? await apiFetch(`/startup-products/products/${productForm.id}`, { method: 'PATCH', body: payload })
        : await apiFetch('/startup-products/products', { method: 'POST', body: payload });
      setMsg(res.message);
      setShowProductForm(false);
      await load(stageFilter, typeFilter, search);
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSaving(false);
    }
  };

  const openLaunchCampaign = (p) => {
    setErr('');
    setMsg('');
    setShowProductForm(false);
    setSaleTarget(null);
    setCampaignTarget(p);
    setCampaignForm({
      product_id: p.id,
      product_name: p.product_name,
      name: `${p.product_name} — Product Launch Ads`,
      platform: 'facebook',
      assigned_employee_id: p.marketing_owner_id ? String(p.marketing_owner_id) : '',
      budget: '15000',
      utm_campaign: `${String(p.product_code || 'zippy').toLowerCase()}-launch`,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLaunchCampaign = async (e) => {
    e.preventDefault();
    if (!campaignTarget) return;
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      const res = await apiFetch(`/startup-products/products/${campaignTarget.id}/launch-campaign`, {
        method: 'POST',
        body: campaignForm,
      });
      setMsg(res.message);
      setCampaignTarget(null);
      await load(stageFilter, typeFilter, search);
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSaving(false);
    }
  };

  const openRecordSale = (p, lead = null) => {
    setErr('');
    setMsg('');
    setShowProductForm(false);
    setCampaignTarget(null);
    setSaleTarget(p);
    const defaultPrice = p.selling_price || p.monthly_price || lead?.expected_budget_amount || '';
    setSaleForm({
      product_id: p.id,
      product_name: p.product_name,
      linked_lead_id: lead ? String(lead.id) : '',
      buyer_name: lead?.customer_name || '',
      buyer_business: '',
      buyer_phone: lead?.phone_e164 || '',
      buyer_email: lead?.email || '',
      plan_type: p.pricing_model || 'subscription',
      seats_or_units: '1',
      sale_amount: defaultPrice ? String(defaultPrice) : '',
      payment_status: 'paid',
      payment_method: 'UPI / Razorpay',
      reference_number: '',
      notes: '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRecordSale = async (e) => {
    e.preventDefault();
    if (!saleTarget) return;
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      const res = await apiFetch(`/startup-products/products/${saleTarget.id}/sales`, {
        method: 'POST',
        body: saleForm,
      });
      setMsg(res.message);
      setSaleTarget(null);
      await load(stageFilter, typeFilter, search);
      if (detailData?.product?.id === saleTarget.id) {
        const refreshed = await apiFetch(`/startup-products/products/${saleTarget.id}`);
        setDetailData(refreshed);
      }
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSaving(false);
    }
  };

  const openDetails = async (p) => {
    setErr('');
    try {
      const res = await apiFetch(`/startup-products/products/${p.id}`);
      setDetailData(res);
      setNoteTitle('');
      setNoteBody('');
    } catch (e) {
      setErr(e.message);
    }
  };

  const handleAddActivity = async (e) => {
    e.preventDefault();
    if (!detailData?.product) return;
    try {
      const res = await apiFetch(`/startup-products/products/${detailData.product.id}/activities`, {
        method: 'POST',
        body: { title: noteTitle.trim() || 'Milestone / Build Update', notes: noteBody.trim() },
      });
      setDetailData((prev) => ({ ...prev, activities: res.activities || [] }));
      setNoteTitle('');
      setNoteBody('');
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const s = data.stats || {};
  const team = data.team_members || { developers: [], marketers: [], sales: [] };
  const sellingCount = (s.ready_to_sell || 0) + (s.live_selling || 0) + (s.scaling || 0);
  const canOpenMarketing = hasAnyRole(['digital_marketing_manager', 'digital_marketing_employee']);

  return (
    <Layout title="Zippy Own Company Websites, Startup Ideas & Products">
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
        <div>
          <span className="badge mb-1 text-white" style={{ backgroundColor: '#6f42c1' }}>
            <i className="bi bi-rocket-takeoff-fill me-1" />
            OWN COMPANY WEBSITES, APPS &amp; STARTUP IDEAS
          </span>
          <h4 className="fw-bold mb-1">Manage Own Company Websites, Apps &amp; Sell Startup Products</h4>
          <p className="text-secondary small mb-0">
            Track our own company websites &amp; portals, build Zippy startup ideas &amp; applications, launch Digital Marketing campaigns, and manage sales &amp; maintenance.
          </p>
        </div>
        <div className="d-flex flex-wrap gap-2">
          {canOpenMarketing && (
            <Link to="/marketing?track=startup_product" className="btn btn-outline-primary">
              <i className="bi bi-megaphone-fill me-1" /> Marketing Ads Hub
            </Link>
          )}
          {(stageFilter || typeFilter || search) && (
            <button
              type="button"
              className="btn btn-outline-secondary"
              onClick={() => {
                setSearch('');
                updateFilterParams('', '');
                load('', '', '');
              }}
            >
              Reset Filters
            </button>
          )}
          <button type="button" className="btn btn-primary fw-semibold" onClick={openNewProductForm}>
            <i className="bi bi-plus-circle-fill me-1" /> Add Startup Idea / Product
          </button>
        </div>
      </div>

      {/* 6-Step Operations Flow Strip */}
      <div className="zippy-card bg-body p-3 mb-4">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
          <span className="small fw-bold text-uppercase text-secondary">
            <i className="bi bi-diagram-3-fill me-1 text-primary" />
            End-to-End Operations Flow (Marketing Ads &rarr; Existing Clients Maintenance)
          </span>
          <span className="badge bg-danger-subtle text-danger">Startup Product Track Live</span>
        </div>
        <div className="d-flex flex-wrap align-items-center gap-2 small">
          {[
            { step: '1. Ads', label: 'Marketing Ads', to: '/marketing?track=startup_product', ok: canOpenMarketing, cls: 'btn-outline-primary' },
            { step: '2. SLA', label: '10m Telecaller', to: '/telecaller', ok: hasAnyRole(['sales_telecaller', 'sales_manager']), cls: 'btn-outline-warning' },
            { step: '3. Sales', label: 'Sales & Confirm', to: '/sales/confirm-clients', ok: hasAnyRole(['sales_executive', 'sales_manager']), cls: 'btn-outline-success' },
            { step: '4. Build', label: 'Developers', to: '/it-developers/startup-products', ok: hasAnyRole(['developer']), cls: 'btn-outline-info' },
            { step: '5. Close', label: 'Manager Deals', to: '/manager?track=startup_product', ok: hasAnyRole(['manager']), cls: 'btn-outline-success' },
            { step: '6. AMC', label: 'Clients & Maint.', to: '/existing-clients?track=startup_product', ok: hasAnyRole(['developer', 'manager', 'maintenance_manager']), cls: 'btn-outline-dark' },
            { step: 'Rev', label: 'Accountant', to: '/accountant', ok: hasAnyRole(['accountant', 'finance_employee']), cls: 'btn-outline-secondary' },
          ].map((item, idx) => (
            <React.Fragment key={item.step}>
              {idx > 0 && <i className="bi bi-arrow-right text-secondary" />}
              {item.ok ? (
                <Link to={item.to} className={`btn btn-sm ${item.cls} fw-semibold`}>
                  {item.step}: {item.label}
                </Link>
              ) : (
                <span className="badge bg-body-tertiary text-body border px-2 py-2">
                  {item.step}: {item.label}
                </span>
              )}
            </React.Fragment>
          ))}
        </div>
      </div>

      {msg && <div className="alert alert-success py-2">{msg}</div>}
      {err && <div className="alert alert-danger py-2">{err}</div>}

      {/* Create / Edit Startup Idea & Product Form */}
      {showProductForm && (
        <div className="zippy-card bg-body p-4 mb-4 border border-2" style={{ borderColor: '#6f42c1' }}>
          <div className="d-flex justify-content-between align-items-center mb-3">
            <h5 className="fw-bold mb-0">
              <i className="bi bi-rocket-takeoff-fill me-2" style={{ color: '#6f42c1' }} />
              {productForm.id ? 'Update Startup Product / App' : 'New IT Software Startup Idea / Business Product'}
            </h5>
            <button type="button" className="btn-close" onClick={() => setShowProductForm(false)} />
          </div>

          <form onSubmit={handleSaveProduct} className="row g-3">
            <div className="col-md-5">
              <label className="form-label small fw-semibold">Product / Application Name *</label>
              <input
                type="text"
                className="form-control fw-semibold"
                placeholder="e.g. Zippy Rice Mill ERP, Zippy AI Receptionist"
                value={productForm.product_name}
                onChange={(e) => setProductForm({ ...productForm, product_name: e.target.value })}
                required
              />
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Product Type *</label>
              <select
                className="form-select"
                value={productForm.product_type}
                onChange={(e) => setProductForm({ ...productForm, product_type: e.target.value })}
              >
                {PRODUCT_TYPES.map((pt) => (
                  <option key={pt.key} value={pt.key}>{pt.label}</option>
                ))}
              </select>
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Creation &amp; Selling Stage *</label>
              <select
                className="form-select fw-semibold"
                value={productForm.stage}
                onChange={(e) => setProductForm({ ...productForm, stage: e.target.value })}
              >
                {PRODUCT_STAGES.map((st) => (
                  <option key={st.key} value={st.key}>{st.label}</option>
                ))}
              </select>
            </div>

            <div className="col-md-6">
              <label className="form-label small fw-semibold">One-Line Pitch / Tagline</label>
              <input
                type="text"
                className="form-control"
                placeholder="What problem does this software solve for customers?"
                value={productForm.tagline}
                onChange={(e) => setProductForm({ ...productForm, tagline: e.target.value })}
              />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Target Audience / Market</label>
              <input
                type="text"
                className="form-control"
                placeholder="e.g. Clinics, Rice Mills, MSMEs"
                value={productForm.target_audience}
                onChange={(e) => setProductForm({ ...productForm, target_audience: e.target.value })}
              />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Tech Stack</label>
              <input
                type="text"
                className="form-control"
                placeholder="React, Node.js, Flutter, AI..."
                value={productForm.tech_stack}
                onChange={(e) => setProductForm({ ...productForm, tech_stack: e.target.value })}
              />
            </div>

            <div className="col-md-6">
              <label className="form-label small fw-semibold">Startup Idea / Problem Statement</label>
              <textarea
                rows={2}
                className="form-control"
                placeholder="Why are we building this product and what pain point does it eliminate?"
                value={productForm.problem_statement}
                onChange={(e) => setProductForm({ ...productForm, problem_statement: e.target.value })}
              />
            </div>
            <div className="col-md-6">
              <label className="form-label small fw-semibold">Core Features &amp; Selling Points</label>
              <textarea
                rows={2}
                className="form-control"
                placeholder="Key modules, automation features, integrations..."
                value={productForm.core_features}
                onChange={(e) => setProductForm({ ...productForm, core_features: e.target.value })}
              />
            </div>

            <div className="col-md-4">
              <label className="form-label small fw-semibold">Pricing Model</label>
              <select
                className="form-select"
                value={productForm.pricing_model}
                onChange={(e) => setProductForm({ ...productForm, pricing_model: e.target.value })}
              >
                {PRICING_MODELS.map((pm) => (
                  <option key={pm.key} value={pm.key}>{pm.label}</option>
                ))}
              </select>
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">One-Time / Setup Price (INR)</label>
              <input
                type="number"
                className="form-control"
                placeholder="e.g. 25000"
                value={productForm.selling_price}
                onChange={(e) => setProductForm({ ...productForm, selling_price: e.target.value })}
              />
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Monthly Subscription (INR / mo)</label>
              <input
                type="number"
                className="form-control"
                placeholder="e.g. 1999"
                value={productForm.monthly_price}
                onChange={(e) => setProductForm({ ...productForm, monthly_price: e.target.value })}
              />
            </div>

            <div className="col-md-3">
              <label className="form-label small fw-semibold">Live Demo / App URL</label>
              <input
                type="text"
                className="form-control"
                placeholder="https://app.zippy..."
                value={productForm.demo_url}
                onChange={(e) => setProductForm({ ...productForm, demo_url: e.target.value })}
              />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Ad Landing Page URL</label>
              <input
                type="text"
                className="form-control"
                placeholder="https://zippy..."
                value={productForm.landing_page_url}
                onChange={(e) => setProductForm({ ...productForm, landing_page_url: e.target.value })}
              />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">GitHub / Repo URL</label>
              <input
                type="text"
                className="form-control"
                placeholder="https://github.com/..."
                value={productForm.repository_url}
                onChange={(e) => setProductForm({ ...productForm, repository_url: e.target.value })}
              />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Play Store / App Store Link</label>
              <input
                type="text"
                className="form-control"
                placeholder="https://play.google.com/..."
                value={productForm.play_store_url}
                onChange={(e) => setProductForm({ ...productForm, play_store_url: e.target.value })}
              />
            </div>

            <div className="col-md-4">
              <label className="form-label small fw-semibold">Lead Builder / Developer</label>
              <select
                className="form-select"
                value={productForm.lead_developer_id}
                onChange={(e) => setProductForm({ ...productForm, lead_developer_id: e.target.value })}
              >
                <option value="">Unassigned</option>
                {(team.developers || []).map((u) => <option key={u.id} value={u.id}>{u.name} ({u.role_name})</option>)}
              </select>
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Digital Marketing Owner</label>
              <select
                className="form-select"
                value={productForm.marketing_owner_id}
                onChange={(e) => setProductForm({ ...productForm, marketing_owner_id: e.target.value })}
              >
                <option value="">Unassigned</option>
                {(team.marketers || []).map((u) => <option key={u.id} value={u.id}>{u.name} ({u.role_name})</option>)}
              </select>
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Sales Closer Owner</label>
              <select
                className="form-select"
                value={productForm.sales_owner_id}
                onChange={(e) => setProductForm({ ...productForm, sales_owner_id: e.target.value })}
              >
                <option value="">Unassigned</option>
                {(team.sales || []).map((u) => <option key={u.id} value={u.id}>{u.name} ({u.role_name})</option>)}
              </select>
            </div>

            {productForm.id && (
              <div className="col-12">
                <label className="form-label small fw-semibold">Milestone / Stage Update Note</label>
                <input
                  type="text"
                  className="form-control"
                  value={productForm.activity_note}
                  onChange={(e) => setProductForm({ ...productForm, activity_note: e.target.value })}
                  placeholder="Optional note recorded in product timeline..."
                />
              </div>
            )}

            <div className="col-12 d-flex justify-content-end gap-2">
              <button type="button" className="btn btn-outline-secondary" onClick={() => setShowProductForm(false)}>Cancel</button>
              <button type="submit" disabled={saving} className="btn btn-primary fw-semibold">
                {saving ? 'Saving...' : productForm.id ? 'Update Product' : 'Save Startup Idea / Product'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Launch Digital Marketing Campaign Drawer */}
      {campaignTarget && (
        <div className="zippy-card bg-body p-4 mb-4 border border-2 border-primary">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <div>
              <h5 className="fw-bold text-primary mb-0">
                <i className="bi bi-megaphone-fill me-2" />
                Launch Digital Marketing Ad Campaign for {campaignTarget.product_name}
              </h5>
              <div className="small text-secondary">
                Automatically saves inside Digital Marketing under Startup Products &amp; moves product stage to Live Marketing &amp; Sales.
              </div>
            </div>
            <button type="button" className="btn-close" onClick={() => setCampaignTarget(null)} />
          </div>

          <form onSubmit={handleLaunchCampaign} className="row g-3">
            <div className="col-md-5">
              <label className="form-label small fw-semibold">Campaign Name *</label>
              <input
                className="form-control"
                value={campaignForm.name}
                onChange={(e) => setCampaignForm({ ...campaignForm, name: e.target.value })}
                required
              />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Ad Platform *</label>
              <select
                className="form-select"
                value={campaignForm.platform}
                onChange={(e) => setCampaignForm({ ...campaignForm, platform: e.target.value })}
              >
                <option value="facebook">Facebook Ads</option>
                <option value="instagram">Instagram Reels / Ads</option>
                <option value="google_ads">Google Ads</option>
                <option value="website">Product Landing Page</option>
                <option value="whatsapp">WhatsApp Click-to-Chat</option>
              </select>
            </div>
            <div className="col-md-2">
              <label className="form-label small fw-semibold">Ad Budget (INR)</label>
              <input
                type="number"
                className="form-control"
                value={campaignForm.budget}
                onChange={(e) => setCampaignForm({ ...campaignForm, budget: e.target.value })}
              />
            </div>
            <div className="col-md-2">
              <label className="form-label small fw-semibold">Marketing Owner</label>
              <select
                className="form-select"
                value={campaignForm.assigned_employee_id}
                onChange={(e) => setCampaignForm({ ...campaignForm, assigned_employee_id: e.target.value })}
              >
                <option value="">Auto / Unassigned</option>
                {(team.marketers || []).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </div>
            <div className="col-12 d-flex justify-content-end gap-2">
              <button type="button" className="btn btn-outline-secondary" onClick={() => setCampaignTarget(null)}>Cancel</button>
              <button type="submit" disabled={saving} className="btn btn-primary fw-semibold">
                {saving ? 'Launching...' : 'Launch Campaign in Digital Marketing'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Record Product Sale / Subscription Drawer */}
      {saleTarget && (
        <div className="zippy-card bg-body p-4 mb-4 border border-2 border-success">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <div>
              <h5 className="fw-bold text-success mb-0">
                <i className="bi bi-cart-check-fill me-2" />
                Record Product Sale / Subscription — {saleTarget.product_name}
              </h5>
              <div className="small text-secondary">
                Paid product sales automatically sync into Accountant Clients Revenue under Startup Products.
              </div>
            </div>
            <button type="button" className="btn-close" onClick={() => setSaleTarget(null)} />
          </div>

          <form onSubmit={handleRecordSale} className="row g-3">
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Buyer Name *</label>
              <input
                className="form-control"
                value={saleForm.buyer_name}
                onChange={(e) => setSaleForm({ ...saleForm, buyer_name: e.target.value })}
                required
              />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Buyer Business / Company</label>
              <input
                className="form-control"
                value={saleForm.buyer_business}
                onChange={(e) => setSaleForm({ ...saleForm, buyer_business: e.target.value })}
              />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Buyer Phone *</label>
              <input
                className="form-control"
                value={saleForm.buyer_phone}
                onChange={(e) => setSaleForm({ ...saleForm, buyer_phone: e.target.value })}
                required
              />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Buyer Email</label>
              <input
                type="email"
                className="form-control"
                value={saleForm.buyer_email}
                onChange={(e) => setSaleForm({ ...saleForm, buyer_email: e.target.value })}
              />
            </div>

            <div className="col-md-3">
              <label className="form-label small fw-semibold">Plan Type</label>
              <select
                className="form-select"
                value={saleForm.plan_type}
                onChange={(e) => setSaleForm({ ...saleForm, plan_type: e.target.value })}
              >
                <option value="subscription">Monthly Subscription</option>
                <option value="annual">Annual Subscription</option>
                <option value="one_time">One-Time License</option>
                <option value="enterprise_license">Enterprise License</option>
              </select>
            </div>
            <div className="col-md-2">
              <label className="form-label small fw-semibold">Seats / Units</label>
              <input
                type="number"
                min="1"
                className="form-control"
                value={saleForm.seats_or_units}
                onChange={(e) => setSaleForm({ ...saleForm, seats_or_units: e.target.value })}
              />
            </div>
            <div className="col-md-2">
              <label className="form-label small fw-semibold">Sale Amount (INR) *</label>
              <input
                type="number"
                className="form-control fw-bold text-success"
                value={saleForm.sale_amount}
                onChange={(e) => setSaleForm({ ...saleForm, sale_amount: e.target.value })}
                required
              />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Payment Status</label>
              <select
                className="form-select"
                value={saleForm.payment_status}
                onChange={(e) => setSaleForm({ ...saleForm, payment_status: e.target.value })}
              >
                {SALE_PAYMENT_STATUSES.map((ps) => <option key={ps.key} value={ps.key}>{ps.label}</option>)}
              </select>
            </div>
            <div className="col-md-2">
              <label className="form-label small fw-semibold">Payment Method</label>
              <input
                className="form-control"
                value={saleForm.payment_method}
                onChange={(e) => setSaleForm({ ...saleForm, payment_method: e.target.value })}
              />
            </div>
            <div className="col-12 d-flex justify-content-end gap-2">
              <button type="button" className="btn btn-outline-secondary" onClick={() => setSaleTarget(null)}>Cancel</button>
              <button type="submit" disabled={saving} className="btn btn-success fw-semibold">
                {saving ? 'Recording...' : 'Save Product Sale'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* KPI Strip */}
      <div className="row g-3 mb-4">
        <div className="col-6 col-lg-3">
          <div className="zippy-card bg-body p-3 h-100">
            <div className="small text-secondary">Startup Ideas &amp; Apps</div>
            <div className="fs-3 fw-bold">{s.total || 0}</div>
            <div className="small text-secondary">Building MVP: <strong>{s.mvp_building || 0}</strong></div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="zippy-card bg-body p-3 h-100">
            <div className="small text-secondary">Ready &amp; Live Selling</div>
            <div className="fs-3 fw-bold text-primary">{sellingCount}</div>
            <div className="small text-secondary">Ad Campaigns: <strong>{s.total_campaigns || 0}</strong></div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="zippy-card bg-body p-3 h-100">
            <div className="small text-secondary">Marketing Buyer Leads</div>
            <div className="fs-3 fw-bold text-info">{s.total_product_leads || 0}</div>
            <div className="small text-secondary">Licenses Sold: <strong>{s.total_sales_count || 0}</strong></div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="zippy-card bg-body p-3 h-100">
            <div className="small text-secondary">Product Sales Revenue</div>
            <div className="fs-3 fw-bold text-success">{formatInr(s.total_revenue)}</div>
            <div className="small text-secondary">Synced to Accountant</div>
          </div>
        </div>
      </div>

      {/* Stage Filter Strip + Search */}
      <div className="zippy-card bg-body p-3 mb-4">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div className="d-flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => updateFilterParams('', typeFilter)}
              className={`btn btn-sm ${stageFilter === '' ? 'btn-dark fw-semibold' : 'btn-outline-secondary'}`}
            >
              All ({s.total || 0})
            </button>
            {PRODUCT_STAGES.map((st) => (
              <button
                key={st.key}
                type="button"
                onClick={() => updateFilterParams(stageFilter === st.key ? '' : st.key, typeFilter)}
                className={`btn btn-sm ${stageFilter === st.key ? 'btn-primary fw-semibold' : 'btn-outline-secondary'}`}
              >
                {st.label} ({s[st.key] || 0})
              </button>
            ))}
          </div>
          <form
            className="d-flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              load(stageFilter, typeFilter, search);
            }}
          >
            <select
              className="form-select form-select-sm"
              style={{ width: 'auto' }}
              value={typeFilter}
              onChange={(e) => updateFilterParams(stageFilter, e.target.value)}
            >
              <option value="">All App Types</option>
              {PRODUCT_TYPES.map((pt) => <option key={pt.key} value={pt.key}>{pt.shortLabel}</option>)}
            </select>
            <input
              type="text"
              className="form-control form-control-sm"
              placeholder="Search idea, app, tech..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <button type="submit" className="btn btn-sm btn-dark">Search</button>
          </form>
        </div>

        {/* Startup Products Table */}
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th>Product / App</th>
                <th>Type &amp; Tech</th>
                <th>Stage</th>
                <th>Pricing</th>
                <th>Marketing &amp; Sales</th>
                <th>Revenue</th>
                <th className="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="text-center text-secondary py-4">Loading startup ideas &amp; products...</td></tr>
              ) : (data.products || []).length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center text-secondary py-4">
                    No startup ideas or products yet. Click <strong>Add Startup Idea / Product</strong> to create your first Zippy software product.
                  </td>
                </tr>
              ) : (
                (data.products || []).map((p) => {
                  const pt = PRODUCT_TYPE_MAP[p.product_type] || PRODUCT_TYPE_MAP.web_saas;
                  const st = PRODUCT_STAGE_MAP[p.stage] || PRODUCT_STAGE_MAP.idea;
                  return (
                    <tr key={p.id}>
                      <td>
                        <div className="fw-bold">{p.product_name}</div>
                        <div className="small text-secondary">{p.product_code}{p.target_audience ? ` · ${p.target_audience}` : ''}</div>
                        {p.tagline && <div className="small text-muted text-truncate" style={{ maxWidth: '260px' }}>{p.tagline}</div>}
                      </td>
                      <td className="small">
                        <span className={`badge bg-${pt.color}-subtle text-${pt.color}`}>
                          <i className={`bi ${pt.icon} me-1`} />{pt.shortLabel}
                        </span>
                        {p.tech_stack && <div className="text-secondary mt-1">{p.tech_stack}</div>}
                      </td>
                      <td>
                        <span className={`badge ${st.cls}`}>{st.label}</span>
                        {p.lead_developer_name && <div className="small text-secondary mt-1">Dev: {p.lead_developer_name}</div>}
                      </td>
                      <td className="small">
                        {p.selling_price != null && <div>One-Time: <strong>{formatInr(p.selling_price)}</strong></div>}
                        {p.monthly_price != null && <div className="text-primary">Monthly: <strong>{formatInr(p.monthly_price)}/mo</strong></div>}
                        {p.selling_price == null && p.monthly_price == null && <span className="text-secondary">Pricing TBD</span>}
                      </td>
                      <td className="small">
                        <div><strong>{p.campaigns_count}</strong> Ad Campaigns · <strong>{p.leads_count}</strong> Leads</div>
                        <div className="text-secondary">{p.sales_count} Sales Closed</div>
                      </td>
                      <td className="fw-bold text-success">{formatInr(p.revenue_total)}</td>
                      <td className="text-end">
                        <div className="d-inline-flex flex-wrap justify-content-end gap-1">
                          <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => openLaunchCampaign(p)}>
                            <i className="bi bi-megaphone me-1" />Market
                          </button>
                          <button type="button" className="btn btn-sm btn-outline-success" onClick={() => openRecordSale(p)}>
                            <i className="bi bi-cart-plus me-1" />Sell
                          </button>
                          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => openEditProductForm(p)}>
                            Edit
                          </button>
                          <button type="button" className="btn btn-sm btn-outline-dark" onClick={() => openDetails(p)}>
                            Details
                          </button>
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

      {/* Product Detail & Timeline Panel */}
      {detailData?.product && (
        <div className="zippy-card bg-body p-4 mb-4 border border-2 border-primary">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <div>
              <h5 className="fw-bold mb-0">{detailData.product.product_code} — {detailData.product.product_name}</h5>
              <div className="small text-secondary">
                {detailData.product.tagline || detailData.product.problem_statement || 'Internal Zippy Software Product'}
              </div>
            </div>
            <button type="button" className="btn-close" onClick={() => setDetailData(null)} />
          </div>

          <div className="row g-4">
            <div className="col-lg-5">
              <form onSubmit={handleAddActivity} className="border rounded-3 p-3 bg-body-tertiary mb-3">
                <h6 className="fw-bold mb-2">Log Build / Marketing Milestone</h6>
                <input
                  type="text"
                  className="form-control form-control-sm mb-2"
                  placeholder="Milestone title (e.g. MVP deployed, Video ad creative ready)"
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                />
                <textarea
                  rows={2}
                  className="form-control form-control-sm mb-2"
                  placeholder="Details..."
                  value={noteBody}
                  onChange={(e) => setNoteBody(e.target.value)}
                  required
                />
                <button type="submit" className="btn btn-sm btn-primary fw-semibold">Save Milestone</button>
              </form>

              <div className="small">
                {detailData.product.demo_url && (
                  <div><strong>Demo:</strong> <a href={detailData.product.demo_url} target="_blank" rel="noreferrer">{detailData.product.demo_url}</a></div>
                )}
                {detailData.product.landing_page_url && (
                  <div><strong>Landing Page:</strong> <a href={detailData.product.landing_page_url} target="_blank" rel="noreferrer">{detailData.product.landing_page_url}</a></div>
                )}
                {detailData.product.repository_url && (
                  <div><strong>Repository:</strong> <a href={detailData.product.repository_url} target="_blank" rel="noreferrer">{detailData.product.repository_url}</a></div>
                )}
              </div>
            </div>

            <div className="col-lg-7">
              <h6 className="fw-bold mb-2">Timeline &amp; Activity ({(detailData.activities || []).length})</h6>
              {(detailData.activities || []).length === 0 ? (
                <div className="text-secondary small">No timeline updates yet.</div>
              ) : (
                <div className="d-flex flex-column gap-2" style={{ maxHeight: '260px', overflowY: 'auto' }}>
                  {detailData.activities.map((a) => (
                    <div key={a.id} className="border rounded-3 p-2 small">
                      <div className="d-flex justify-content-between">
                        <strong>{a.title}</strong>
                        <span className="text-secondary">{String(a.created_at || '').slice(0, 16)}</span>
                      </div>
                      {a.notes && <div className="text-secondary mt-1">{a.notes}</div>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Buyer Leads from Digital Marketing & Recent Sales */}
      <div className="row g-4">
        <div className="col-lg-6">
          <div className="zippy-card bg-body p-4 h-100">
            <h5 className="fw-bold mb-3">
              <i className="bi bi-people-fill text-primary me-2" />
              Buyer &amp; Demo Leads ({(data.product_leads || []).length})
            </h5>
            {(data.product_leads || []).length === 0 ? (
              <div className="text-secondary small">No product buyer leads captured yet from Digital Marketing.</div>
            ) : (
              <div className="table-responsive">
                <table className="table table-sm table-hover align-middle mb-0">
                  <thead className="table-light">
                    <tr><th>Customer</th><th>Product / Source</th><th>Status</th><th className="text-end">Action</th></tr>
                  </thead>
                  <tbody>
                    {data.product_leads.map((l) => {
                      const matchedProd = (data.products || []).find((p) => p.id === l.startup_product_id) || (data.products || [])[0];
                      return (
                        <tr key={l.id}>
                          <td className="small">
                            <div className="fw-semibold">{l.customer_name}</div>
                            <div className="text-secondary">{l.phone_e164}</div>
                          </td>
                          <td className="small">
                            <div>{l.product_name || l.campaign_name || 'Software Product'}</div>
                            <div className="text-secondary">{l.source_name || 'Ad'}</div>
                          </td>
                          <td>
                            {l.sale_code ? (
                              <span className="badge bg-success-subtle text-success">Sold · {l.sale_code}</span>
                            ) : (
                              <span className="badge bg-primary-subtle text-primary">{String(l.lead_status).replace(/_/g, ' ').toUpperCase()}</span>
                            )}
                          </td>
                          <td className="text-end">
                            {!l.sale_code && matchedProd && (
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-success"
                                onClick={() => openRecordSale(matchedProd, l)}
                              >
                                Close Sale
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <div className="col-lg-6">
          <div className="zippy-card bg-body p-4 h-100">
            <h5 className="fw-bold mb-3">
              <i className="bi bi-cash-coin text-success me-2" />
              Recent Product Sales &amp; Subscriptions ({(data.recent_sales || []).length})
            </h5>
            {(data.recent_sales || []).length === 0 ? (
              <div className="text-secondary small">No product sales recorded yet. Click "Sell" on any ready product above.</div>
            ) : (
              <div className="table-responsive">
                <table className="table table-sm table-hover align-middle mb-0">
                  <thead className="table-light">
                    <tr><th>Buyer &amp; Product</th><th>Plan</th><th>Amount</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    {data.recent_sales.map((sale) => (
                      <tr key={sale.id}>
                        <td className="small">
                          <div className="fw-semibold">{sale.buyer_business || sale.buyer_name}</div>
                          <div className="text-secondary">{sale.product_name} · {sale.sale_code}</div>
                        </td>
                        <td className="small">{String(sale.plan_type).replace(/_/g, ' ')} ({sale.seats_or_units})</td>
                        <td className="fw-bold text-success">{formatInr(sale.sale_amount)}</td>
                        <td>
                          <span className={`badge ${sale.payment_status === 'paid' ? 'bg-success' : 'bg-warning text-dark'}`}>
                            {String(sale.payment_status).toUpperCase()}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}
