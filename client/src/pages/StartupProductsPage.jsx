import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiFetch, formatInr, getCachedApi, scrollToTopIfNeeded } from '../api/client.js';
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
  send_to_dev: true,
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
  const [activeTab, setActiveTab] = useState(searchParams.get('tab') || 'products');
  const [stageFilter, setStageFilter] = useState(searchParams.get('stage') || '');
  const [typeFilter, setTypeFilter] = useState(searchParams.get('product_type') || '');
  const [search, setSearch] = useState('');

  const [data, setData] = useState({
    stats: {},
    products: [],
    product_campaigns: [],
    product_leads: [],
    recent_sales: [],
    confirmed_clients: [],
    internal_maintenance_logs: [],
    team_members: { developers: [], marketers: [], sales: [] },
  });
  const [loading, setLoading] = useState(true);
  const hasLoadedRef = useRef(false);
  const [showProductForm, setShowProductForm] = useState(false);
  const [productForm, setProductForm] = useState(EMPTY_PRODUCT_FORM);
  const [campaignTarget, setCampaignTarget] = useState(null);
  const [campaignForm, setCampaignForm] = useState(EMPTY_CAMPAIGN_FORM);
  const [saleTarget, setSaleTarget] = useState(null);
  const [saleForm, setSaleForm] = useState(EMPTY_SALE_FORM);
  const [maintTarget, setMaintTarget] = useState(null);
  const [maintForm, setMaintForm] = useState({
    ticket_type: 'general_maintenance',
    priority: 'medium',
    title: '',
    description: '',
    developer_id: '',
  });

  const [detailData, setDetailData] = useState(null);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    const pStage = searchParams.get('stage') || '';
    const pType = searchParams.get('product_type') || '';
    const pTab = searchParams.get('tab') || 'products';
    if (pStage !== stageFilter) setStageFilter(pStage);
    if (pType !== typeFilter) setTypeFilter(pType);
    if (pTab !== activeTab) setActiveTab(pTab);
  }, [searchParams]);

  const selectTab = (nextTab) => {
    setActiveTab(nextTab);
    const next = new URLSearchParams(searchParams);
    if (nextTab && nextTab !== 'products') next.set('tab', nextTab);
    else next.delete('tab');
    setSearchParams(next, { replace: true });
  };

  const load = async (nextStage = stageFilter, nextType = typeFilter, nextSearch = search) => {
    const qs = new URLSearchParams();
    if (nextStage) qs.set('stage', nextStage);
    if (nextType) qs.set('product_type', nextType);
    if (nextSearch.trim()) qs.set('search', nextSearch.trim());
    const path = `/startup-products/dashboard${qs.toString() ? `?${qs.toString()}` : ''}`;
    const cached = getCachedApi(path);
    if (cached) {
      setData(cached);
      hasLoadedRef.current = true;
      setLoading(false);
    } else if (!hasLoadedRef.current) {
      setLoading(true);
    }
    try {
      const res = await apiFetch(path);
      hasLoadedRef.current = true;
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
    if (activeTab && activeTab !== 'products') next.set('tab', activeTab);
    if (nextStage) next.set('stage', nextStage);
    if (nextType) next.set('product_type', nextType);
    setSearchParams(next, { replace: true });
  };

  const openNewProductForm = () => {
    setErr('');
    setMsg('');
    setCampaignTarget(null);
    setSaleTarget(null);
    setMaintTarget(null);
    setProductForm({ ...EMPTY_PRODUCT_FORM, stage: stageFilter || 'idea', product_type: typeFilter || 'web_saas', send_to_dev: true });
    setShowProductForm(true);
    scrollToTopIfNeeded();
  };

  const openEditProductForm = (p) => {
    setErr('');
    setMsg('');
    setCampaignTarget(null);
    setSaleTarget(null);
    setMaintTarget(null);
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
      send_to_dev: false,
      activity_note: '',
    });
    setShowProductForm(true);
    scrollToTopIfNeeded();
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

  const handleSendToDev = async (p) => {
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      const res = await apiFetch(`/startup-products/products/${p.id}/send-to-dev`, {
        method: 'POST',
        body: { assigned_developer_id: p.lead_developer_id || null },
      });
      setMsg(res.message);
      await load(stageFilter, typeFilter, search);
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSaving(false);
    }
  };

  const openMaintenanceCheckDrawer = (p) => {
    setErr('');
    setMsg('');
    setShowProductForm(false);
    setCampaignTarget(null);
    setSaleTarget(null);
    setMaintTarget(p);
    setMaintForm({
      ticket_type: 'general_maintenance',
      priority: 'medium',
      title: `Routine Maintenance Check — ${p.product_name}`,
      description: '',
      developer_id: p.lead_developer_id ? String(p.lead_developer_id) : '',
    });
    scrollToTopIfNeeded();
  };

  const handleLogInternalMaintenance = async (e) => {
    e.preventDefault();
    if (!maintTarget) return;
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      const res = await apiFetch(`/startup-products/products/${maintTarget.id}/internal-maintenance`, {
        method: 'POST',
        body: maintForm,
      });
      setMsg(res.message);
      setMaintTarget(null);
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
    setMaintTarget(null);
    setCampaignTarget(p);
    setCampaignForm({
      product_id: p.id,
      product_name: p.product_name,
      name: `Zippy Enterprises Pvt Ltd — ${p.product_name}`,
      platform: 'facebook',
      assigned_employee_id: p.marketing_owner_id ? String(p.marketing_owner_id) : '',
      budget: '15000',
      utm_campaign: `${String(p.product_code || 'zippy').toLowerCase()}-launch`,
    });
    scrollToTopIfNeeded();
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
    scrollToTopIfNeeded();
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

      {/* Two-Flow Zippy Enterprises Operations Map */}
      <div className="zippy-card bg-body p-3 mb-4">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
          <span className="small fw-bold text-uppercase text-secondary">
            <i className="bi bi-diagram-3-fill me-1 text-primary" />
            Zippy Enterprises Private Limited — Own Company Builds &amp; Product Sales Flow
          </span>
          <span className="badge bg-danger-subtle text-danger">Own Company + Commercial Track Live</span>
        </div>

        <div className="d-flex flex-wrap align-items-center gap-2 small mb-2">
          <span className="badge bg-dark text-white">Flow A (Own Builds)</span>
          {[
            { step: '1. Idea/Site', label: 'Add in Portal', onClick: openNewProductForm, cls: 'btn-outline-dark' },
            { step: '2. Dev Build', label: 'Zippy Pvt Ltd Projects', to: '/it-developers/zippy-projects', ok: hasAnyRole(['developer', 'web_developer', 'app_developer', 'ai_agent_developer']), cls: 'btn-outline-danger' },
            { step: '3. Expense', label: 'Manager Check', to: '/manager?tab=zippy_internal', ok: hasAnyRole(['manager']), cls: 'btn-outline-warning' },
            { step: '4. Approve', label: 'CEO Startup Review', to: '/ceo?stage=startup', ok: hasAnyRole(['ceo']), cls: 'btn-outline-primary' },
            { step: '5. Own Check', label: 'Maint. Checking', onClick: () => selectTab('maintenance_checking'), cls: 'btn-outline-info' },
            { step: '6. Dev Maint.', label: 'Own Co. Maintenance', to: '/existing-clients?tab=zippy_internal', ok: hasAnyRole(['developer', 'web_developer', 'app_developer', 'ai_agent_developer', 'manager', 'maintenance_manager']), cls: 'btn-outline-success' },
          ].map((item, idx) => (
            <React.Fragment key={item.step}>
              {idx > 0 && <i className="bi bi-arrow-right text-secondary" />}
              {item.onClick ? (
                <button type="button" onClick={item.onClick} className={`btn btn-sm ${item.cls} fw-semibold`}>
                  {item.step}: {item.label}
                </button>
              ) : item.ok ? (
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

        <div className="d-flex flex-wrap align-items-center gap-2 small pt-2 border-top">
          <span className="badge bg-primary text-white">Flow B (Ad Sales &amp; Buyers)</span>
          {[
            { step: '1. Ads', label: 'Company Campaigns', to: '/marketing?track=startup_product', ok: canOpenMarketing, cls: 'btn-outline-primary' },
            { step: '2. Call Leads', label: 'Sales: Zippy Startup Ideas', to: '/sales?track=startup_product', ok: hasAnyRole(['sales_executive', 'sales_manager']), cls: 'btn-outline-success' },
            { step: '3. Saved Here', label: 'Product Confirm Clients', onClick: () => selectTab('confirm_clients'), cls: 'btn-outline-success' },
            { step: '4. Customer Support', label: 'Startup Product Clients Maint.', to: '/startup-product-maintenance', ok: hasAnyRole(['maintenance_manager', 'manager', 'sales_manager', 'sales_executive', 'developer', 'web_developer', 'app_developer', 'ai_agent_developer']), cls: 'btn-outline-dark' },
          ].map((item, idx) => (
            <React.Fragment key={item.step}>
              {idx > 0 && <i className="bi bi-arrow-right text-secondary" />}
              {item.onClick ? (
                <button type="button" onClick={item.onClick} className={`btn btn-sm ${item.cls} fw-semibold`}>
                  {item.step}: {item.label}
                </button>
              ) : item.ok ? (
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

      {/* Portal Section Tabs */}
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
        <div className="btn-group flex-wrap" role="group">
          <button
            type="button"
            className={`btn btn-sm fw-semibold ${activeTab === 'products' ? 'btn-dark' : 'btn-outline-secondary'}`}
            onClick={() => selectTab('products')}
          >
            <i className="bi bi-rocket-takeoff me-1" />
            Own Company Sites, Apps &amp; Ideas ({s.total || 0})
          </button>
          <button
            type="button"
            className={`btn btn-sm fw-semibold ${activeTab === 'maintenance_checking' ? 'btn-info text-dark' : 'btn-outline-info'}`}
            onClick={() => selectTab('maintenance_checking')}
          >
            <i className="bi bi-shield-check me-1" />
            Startup Product Maintenance Checking ({s.maintenance_check_active || 0} active · {s.open_internal_tickets || 0} open)
          </button>
          <button
            type="button"
            className={`btn btn-sm fw-semibold ${activeTab === 'confirm_clients' ? 'btn-success' : 'btn-outline-success'}`}
            onClick={() => selectTab('confirm_clients')}
          >
            <i className="bi bi-person-check-fill me-1" />
            Product Confirm Clients ({(data.confirmed_clients || []).length})
          </button>
        </div>

        {hasAnyRole(['maintenance_manager', 'manager', 'sales_manager', 'sales_executive', 'developer', 'web_developer', 'app_developer', 'ai_agent_developer']) && (
          <Link to="/startup-product-maintenance" className="btn btn-sm btn-outline-danger fw-semibold">
            <i className="bi bi-tools me-1" /> Open Startup Product Clients Maintenance Portal
          </Link>
        )}
      </div>

      {msg && <div className="alert alert-success py-2">{msg}</div>}
      {err && <div className="alert alert-danger py-2">{err}</div>}

      {/* Internal Company Maintenance Check Drawer (Own Websites, Apps & AI Automations) */}
      {maintTarget && (
        <div className="zippy-card bg-body p-4 mb-4 border border-2 border-info">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <div>
              <h5 className="fw-bold text-info-emphasis mb-0">
                <i className="bi bi-wrench-adjustable-circle-fill me-2 text-info" />
                Startup Product Maintenance Check — {maintTarget.product_name}
              </h5>
              <div className="small text-secondary">
                Raises an internal maintenance task directly to Developers under <strong>Own Company Maintenance</strong> for any website, app, or AI automation issue.
              </div>
            </div>
            <button type="button" className="btn-close" onClick={() => setMaintTarget(null)} />
          </div>

          <form onSubmit={handleLogInternalMaintenance} className="row g-3">
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Check / Issue Type</label>
              <select
                className="form-select"
                value={maintForm.ticket_type}
                onChange={(e) => setMaintForm({ ...maintForm, ticket_type: e.target.value })}
              >
                <option value="general_maintenance">Routine Website / App Check</option>
                <option value="bug_fix">Bug / Error Fix</option>
                <option value="feature_update">Feature / UI Update</option>
                <option value="performance">Speed / Server Optimization</option>
                <option value="security">SSL / Security / Backup</option>
                <option value="seo_update">SEO / Content Update</option>
              </select>
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Priority</label>
              <select
                className="form-select"
                value={maintForm.priority}
                onChange={(e) => setMaintForm({ ...maintForm, priority: e.target.value })}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>
            <div className="col-md-5">
              <label className="form-label small fw-semibold">Assign Developer</label>
              <select
                className="form-select"
                value={maintForm.developer_id}
                onChange={(e) => setMaintForm({ ...maintForm, developer_id: e.target.value })}
              >
                <option value="">Auto / Project Lead Developer</option>
                {(team.developers || []).map((u) => (
                  <option key={u.id} value={u.id}>{u.name} ({u.role_name})</option>
                ))}
              </select>
            </div>
            <div className="col-12">
              <label className="form-label small fw-semibold">Maintenance Issue / Inspection Title *</label>
              <input
                type="text"
                className="form-control"
                value={maintForm.title}
                onChange={(e) => setMaintForm({ ...maintForm, title: e.target.value })}
                placeholder="e.g. Check payment webhook / homepage banner speed"
                required
              />
            </div>
            <div className="col-12">
              <label className="form-label small fw-semibold">Details / Steps Observed</label>
              <textarea
                rows={2}
                className="form-control"
                value={maintForm.description}
                onChange={(e) => setMaintForm({ ...maintForm, description: e.target.value })}
                placeholder="Describe what needs checking or fixing by Developer Maintenance..."
              />
            </div>
            <div className="col-12 d-flex justify-content-end gap-2">
              <button type="button" className="btn btn-outline-secondary" onClick={() => setMaintTarget(null)}>Cancel</button>
              <button type="submit" disabled={saving} className="btn btn-info fw-semibold">
                {saving ? 'Sending to Developer Maintenance...' : 'Send Check / Issue to Developer Maintenance'}
              </button>
            </div>
          </form>
        </div>
      )}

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

            {!productForm.id && (
              <div className="col-12">
                <div className="form-check form-switch p-3 rounded-3 bg-danger-subtle border border-danger-subtle">
                  <input
                    className="form-check-input ms-0 me-2"
                    type="checkbox"
                    id="sendToZippyDevCheck"
                    checked={Boolean(productForm.send_to_dev)}
                    onChange={(e) => setProductForm({ ...productForm, send_to_dev: e.target.checked })}
                  />
                  <label className="form-check-label small fw-semibold text-danger-emphasis" htmlFor="sendToZippyDevCheck">
                    Send directly to <strong>Zippy Enterprises Private Limited Projects</strong> (Developer Portal &rarr; Manager Expense Check &rarr; CEO Startup Review &rarr; Maintenance Checking)
                  </label>
                </div>
              </div>
            )}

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

      {activeTab === 'products' && (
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
                <th>Product / Own Site</th>
                <th>Type &amp; Tech</th>
                <th>Stage &amp; Zippy Build Pipeline</th>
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
                    No startup ideas or products yet. Click <strong>Add Startup Idea / Product</strong> to create your first Zippy website, app, or software product.
                  </td>
                </tr>
              ) : (
                (data.products || []).map((p) => {
                  const pt = PRODUCT_TYPE_MAP[p.product_type] || PRODUCT_TYPE_MAP.web_saas;
                  const st = PRODUCT_STAGE_MAP[p.stage] || PRODUCT_STAGE_MAP.idea;
                  const canMaintCheck = Boolean(p.maintenance_check_enabled || p.ceo_review_status === 'approved' || p.linked_it_project_id);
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
                        <div className="d-flex flex-wrap gap-1 mt-1">
                          {p.it_project_code ? (
                            <span className="badge bg-danger-subtle text-danger">
                              Zippy Dev: {p.it_project_code} ({String(p.it_delivery_status || '').replace(/_/g, ' ')})
                            </span>
                          ) : (
                            <span className="badge bg-secondary-subtle text-secondary">Not in Dev Queue</span>
                          )}
                          {p.manager_expense_status === 'checked' && (
                            <span className="badge bg-warning-subtle text-warning-emphasis">
                              Mgr Expense: {formatInr(p.internal_expense_amount || 0)}
                            </span>
                          )}
                          {p.ceo_review_status === 'approved' && (
                            <span className="badge bg-info-subtle text-info-emphasis">
                              CEO Approved · Maint. Check Ready
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="small">
                        {p.pricing_model === 'internal_company' ? (
                          <span className="badge bg-dark-subtle text-dark">Own Company Internal</span>
                        ) : (
                          <>
                            {p.selling_price != null && <div>One-Time: <strong>{formatInr(p.selling_price)}</strong></div>}
                            {p.monthly_price != null && <div className="text-primary">Monthly: <strong>{formatInr(p.monthly_price)}/mo</strong></div>}
                            {p.selling_price == null && p.monthly_price == null && <span className="text-secondary">Pricing TBD</span>}
                          </>
                        )}
                      </td>
                      <td className="small">
                        <div><strong>{p.campaigns_count}</strong> Ad Campaigns · <strong>{p.leads_count}</strong> Leads</div>
                        <div className="text-secondary">{p.sales_count} Confirmed Clients</div>
                      </td>
                      <td className="fw-bold text-success">{formatInr(p.revenue_total)}</td>
                      <td className="text-end">
                        <div className="d-inline-flex flex-wrap justify-content-end gap-1">
                          {!p.linked_it_project_id && (
                            <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => handleSendToDev(p)}>
                              <i className="bi bi-code-slash me-1" />Send to Zippy Dev
                            </button>
                          )}
                          {canMaintCheck && (
                            <button type="button" className="btn btn-sm btn-outline-info" onClick={() => openMaintenanceCheckDrawer(p)}>
                              <i className="bi bi-shield-check me-1" />Maint. Check
                            </button>
                          )}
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
      )}

      {activeTab === 'maintenance_checking' && (
        <div className="d-flex flex-column gap-4 mb-4">
          <div className="zippy-card bg-body p-4">
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
              <div>
                <h5 className="fw-bold mb-1">
                  <i className="bi bi-shield-check text-info me-2" />
                  Startup Product Maintenance Checking — Own Company Websites, Apps &amp; AI Automations
                </h5>
                <p className="text-secondary small mb-0">
                  After CEO Startup Review approves a build and its Manager-checked expense, check any own website, app, or AI automation here and raise tasks directly into Developer Maintenance.
                </p>
              </div>
              {hasAnyRole(['developer', 'web_developer', 'app_developer', 'ai_agent_developer', 'manager', 'maintenance_manager']) && (
                <Link to="/existing-clients?tab=zippy_internal" className="btn btn-sm btn-outline-dark fw-semibold">
                  <i className="bi bi-wrench-adjustable me-1" /> View Developer Own-Company Maintenance Queue
                </Link>
              )}
            </div>

            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Own Website / App / AI Product</th>
                    <th>Zippy Dev Build &amp; Live URL</th>
                    <th>Manager Expense &amp; CEO Approval</th>
                    <th>Maint. Status</th>
                    <th className="text-end">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.products || []).filter((p) => p.linked_it_project_id || p.product_type === 'company_website' || p.ceo_review_status === 'approved' || p.maintenance_check_enabled).length === 0 ? (
                    <tr>
                      <td colSpan={5} className="text-center text-secondary py-4">
                        No own company websites, apps, or startup builds linked yet. Send any idea to Zippy Enterprises Private Limited Projects first.
                      </td>
                    </tr>
                  ) : (
                    (data.products || [])
                      .filter((p) => p.linked_it_project_id || p.product_type === 'company_website' || p.ceo_review_status === 'approved' || p.maintenance_check_enabled)
                      .map((p) => {
                        const pt = PRODUCT_TYPE_MAP[p.product_type] || PRODUCT_TYPE_MAP.web_saas;
                        const liveLink = p.it_live_url || p.landing_page_url || p.demo_url;
                        return (
                          <tr key={p.id}>
                            <td>
                              <div className="fw-bold">{p.product_name}</div>
                              <div className="small text-secondary">
                                {p.product_code} · <span className={`text-${pt.color}`}>{pt.shortLabel}</span>
                              </div>
                            </td>
                            <td className="small">
                              <div>
                                {p.it_project_code ? (
                                  <span className="badge bg-danger-subtle text-danger me-1">{p.it_project_code}</span>
                                ) : (
                                  <span className="badge bg-secondary-subtle text-secondary me-1">Not sent to Dev</span>
                                )}
                                {p.it_assigned_developer_name && <span className="text-secondary">Dev: {p.it_assigned_developer_name}</span>}
                              </div>
                              {liveLink && (
                                <a href={liveLink} target="_blank" rel="noreferrer" className="text-decoration-none d-inline-block mt-1">
                                  {liveLink}
                                </a>
                              )}
                            </td>
                            <td className="small">
                              <div>
                                Expense:{' '}
                                {p.manager_expense_status === 'checked' ? (
                                  <span className="badge bg-warning-subtle text-warning-emphasis">
                                    Manager Checked ({formatInr(p.internal_expense_amount || 0)})
                                  </span>
                                ) : (
                                  <span className="badge bg-secondary-subtle text-secondary">
                                    {p.internal_expense_amount != null ? `${formatInr(p.internal_expense_amount)} (Pending Mgr)` : 'Pending Manager Check'}
                                  </span>
                                )}
                              </div>
                              <div className="mt-1">
                                CEO:{' '}
                                {p.ceo_review_status === 'approved' ? (
                                  <span className="badge bg-success-subtle text-success">CEO Approved</span>
                                ) : (
                                  <span className="badge bg-secondary-subtle text-secondary">{p.ceo_review_status || 'Pending CEO'}</span>
                                )}
                              </div>
                            </td>
                            <td className="small">
                              {p.maintenance_check_enabled || p.ceo_review_status === 'approved' ? (
                                <span className="badge bg-info text-dark">Checking Enabled</span>
                              ) : (
                                <span className="badge bg-light text-dark border">Awaiting CEO Approval</span>
                              )}
                              <div className="text-secondary mt-1">{p.open_internal_tickets || 0} open check(s)</div>
                            </td>
                            <td className="text-end">
                              <div className="d-inline-flex flex-wrap justify-content-end gap-1">
                                {!p.linked_it_project_id && (
                                  <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => handleSendToDev(p)}>
                                    Send to Zippy Dev
                                  </button>
                                )}
                                {p.linked_it_project_id && (
                                  <button type="button" className="btn btn-sm btn-info fw-semibold" onClick={() => openMaintenanceCheckDrawer(p)}>
                                    <i className="bi bi-wrench me-1" />Check / Send Issue to Dev
                                  </button>
                                )}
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

          <div className="zippy-card bg-body p-4">
            <h6 className="fw-bold mb-3">
              <i className="bi bi-list-check text-primary me-2" />
              Internal Company Maintenance Tickets Raised to Developers ({(data.internal_maintenance_logs || []).length})
            </h6>
            {(data.internal_maintenance_logs || []).length === 0 ? (
              <div className="text-secondary small">No internal maintenance checks raised yet. Use "Check / Send Issue to Dev" on any build above.</div>
            ) : (
              <div className="table-responsive">
                <table className="table table-sm table-hover align-middle mb-0">
                  <thead className="table-light">
                    <tr>
                      <th>Ticket</th>
                      <th>Own Site / App</th>
                      <th>Issue &amp; Priority</th>
                      <th>Developer</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.internal_maintenance_logs.map((m) => (
                      <tr key={m.id}>
                        <td className="small">
                          <div className="fw-semibold">{m.ticket_code}</div>
                          <div className="text-secondary">{String(m.logged_at || '').slice(0, 10)}</div>
                        </td>
                        <td className="small">
                          <div className="fw-semibold">{m.product_name || m.project_title}</div>
                          <div className="text-secondary">{m.it_project_code}</div>
                        </td>
                        <td className="small">
                          <div className="fw-semibold">{m.title}</div>
                          <span className="badge bg-secondary-subtle text-secondary me-1">{String(m.ticket_type).replace(/_/g, ' ')}</span>
                          <span className="badge bg-warning-subtle text-warning-emphasis">{m.priority}</span>
                        </td>
                        <td className="small">{m.developer_name || 'Dev Queue'}</td>
                        <td>
                          <span className={`badge ${['resolved', 'closed'].includes(m.status) ? 'bg-success' : m.status === 'in_progress' ? 'bg-primary' : 'bg-warning text-dark'}`}>
                            {String(m.status).replace(/_/g, ' ').toUpperCase()}
                          </span>
                          {m.resolution_notes && <div className="small text-secondary mt-1">{m.resolution_notes}</div>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'confirm_clients' && (
        <div className="zippy-card bg-body p-4 mb-4">
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
            <div>
              <h5 className="fw-bold mb-1">
                <i className="bi bi-person-check-fill text-success me-2" />
                Product Confirm Clients ({(data.confirmed_clients || []).length})
              </h5>
              <p className="text-secondary small mb-0">
                Customers confirmed via Sales Executive Dashboard (<strong>Zippy Enterprises Startup Ideas</strong>) and direct Startup Product sales.
                Customer support &amp; site bugs are managed separately inside <strong>Startup Product Clients Maintenance</strong>.
              </p>
            </div>
            {hasAnyRole(['maintenance_manager', 'manager', 'sales_manager', 'sales_executive', 'developer', 'web_developer', 'app_developer', 'ai_agent_developer']) && (
              <Link to="/startup-product-maintenance" className="btn btn-sm btn-danger fw-semibold">
                <i className="bi bi-tools me-1" /> Go to Startup Product Clients Maintenance
              </Link>
            )}
          </div>

          {(data.confirmed_clients || []).length === 0 ? (
            <div className="text-secondary small py-3">
              No product confirmed clients saved yet. Sales executives can call ad leads under "Zippy Enterprises Startup Ideas" and click "Confirm Product Client" in Sales Dashboard.
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Sale Code</th>
                    <th>Confirmed Customer</th>
                    <th>Product &amp; Source Ad</th>
                    <th>Live Site / Deploy URL</th>
                    <th>Plan &amp; Price</th>
                    <th>Sold By</th>
                    <th>Client Support Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.confirmed_clients.map((sc) => (
                    <tr key={sc.id}>
                      <td className="small">
                        <div className="fw-bold">{sc.sale_code}</div>
                        <div className="text-secondary">{String(sc.sold_at || '').slice(0, 10)}</div>
                      </td>
                      <td className="small">
                        <div className="fw-semibold">{sc.buyer_business || sc.buyer_name}</div>
                        <div className="text-secondary">{sc.buyer_name}{sc.buyer_phone ? ` · ${sc.buyer_phone}` : ''}</div>
                        {sc.buyer_email && <div className="text-secondary">{sc.buyer_email}</div>}
                      </td>
                      <td className="small">
                        <div className="fw-semibold">{sc.product_name}</div>
                        <div className="text-secondary">{sc.product_code}{sc.campaign_name ? ` · ${sc.campaign_name}` : ''}</div>
                      </td>
                      <td className="small">
                        {sc.customer_site_url ? (
                          <a href={sc.customer_site_url} target="_blank" rel="noreferrer">{sc.customer_site_url}</a>
                        ) : (
                          <span className="text-secondary">Pending URL</span>
                        )}
                      </td>
                      <td className="small">
                        <div className="fw-bold text-success">{formatInr(sc.sale_amount)}</div>
                        <div className="text-secondary">{String(sc.plan_type).replace(/_/g, ' ')} ({sc.seats_or_units}) · {String(sc.payment_status).toUpperCase()}</div>
                      </td>
                      <td className="small">{sc.sold_by_name || 'Sales Team'}</td>
                      <td className="small">
                        <span className={`badge ${sc.maintenance_status === 'active' ? 'bg-success-subtle text-success' : 'bg-secondary-subtle text-secondary'} me-1`}>
                          {String(sc.maintenance_status || 'active').toUpperCase()}
                        </span>
                        {Number(sc.open_tickets_count || 0) > 0 && (
                          <span className="badge bg-warning text-dark">{sc.open_tickets_count} Open Issue</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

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
      {activeTab === 'products' && (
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
      )}
    </Layout>
  );
}
