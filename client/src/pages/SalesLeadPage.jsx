import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiFetch, formatInr } from '../api/client.js';
import Layout from '../components/Layout.jsx';
import { ALL_TRACK_META, DELIVERY_BADGE, MARKETING_SALES_TRACK_LIST, TRACK_META, inferTrackFromLead, resolveSalesTrackScope } from '../config/developerTracks.js';
import { BANK_PARTNERS, EMPLOYMENT_TYPES, LOAN_TYPES, resolveDsaAppUrl } from '../config/dsaLoans.js';
import { useAuth } from '../context/AuthContext.jsx';
import {
  MAINTENANCE_PLANS,
  MAINTENANCE_PLAN_MONTHS,
  MAINTENANCE_STATUSES,
  addMonthsToIsoDate,
  formatDateShort,
} from '../config/maintenanceHelpers.js';

export default function SalesLeadPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const salesScope = resolveSalesTrackScope(user);
  const lockedTrack = salesScope !== null && salesScope.length === 1 ? salesScope[0] : '';
  const availableTracks = lockedTrack ? [ALL_TRACK_META[lockedTrack] || TRACK_META[lockedTrack]].filter(Boolean) : MARKETING_SALES_TRACK_LIST;
  const salesBackUrl = lockedTrack ? `/sales?track=${lockedTrack}` : '/sales';
  const confirmUrl = lockedTrack ? `/sales/confirm-clients?track=${lockedTrack}` : '/sales/confirm-clients';
  const [data, setData] = useState(null);
  const [dsaConfirmResult, setDsaConfirmResult] = useState(null);
  const [form, setForm] = useState({
    business_name: '',
    project_name: '',
    proposed_amount: '',
    final_amount: '',
    negotiation_status: 'initial',
    customer_approval_status: 'pending',
    final_sales_status: 'project_pending',
    advance_payment_status: 'unpaid',
    advance_amount: '',
    handover_status: 'pending_handover',
    service_track: 'web_developer',
    assigned_developer_id: '',
    total_requirements: '',
    tech_stack: '',
    delivery_timeline: '',
    maintenance_plan: 'none',
    maintenance_status: 'inactive',
    maintenance_amount: '',
    maintenance_start_date: '',
    maintenance_renewal_date: '',
    maintenance_notes: '',
    notes: '',
    dsa_loan_type: 'home_loan',
    dsa_requested_amount: '',
    dsa_commission_pct: '1.5',
    dsa_commission_amount: '',
    dsa_bank_nbfc_partner: '',
    dsa_employment_type: 'business_owner',
    dsa_monthly_income: '',
    dsa_city_location: '',
    dsa_requirements_notes: '',
    dsa_required_docs_summary: 'PAN, Aadhaar, 6-Mo Bank Statement, ITR',
  });
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const res = await apiFetch(`/sales/leads/${id}`);
      setData(res);
      const lead = res.lead;
      const itProj = res.it_project;
      const proj = res.project;
      const latestQuote = (res.quotations || [])[0];
      const callExtra = (res.call_logs || [])
        .map((c) => c.additional_requirements)
        .filter(Boolean)
        .join('\n');
      const combinedReqs = itProj?.total_requirements
        || proj?.requirements_summary
        || [lead.requirements_summary, callExtra].filter(Boolean).join('\n\n')
        || '';
      const defaultTrack = lockedTrack
        || itProj?.service_track
        || proj?.service_track
        || lead.service_track
        || inferTrackFromLead(lead.model_code, lead.division_code);

      const reqLoanAmt = lead.expected_budget_amount ? String(lead.expected_budget_amount) : '';
      const estCommAmt = reqLoanAmt ? String(Math.round((Number(reqLoanAmt) * 1.5) / 100)) : '';

      setForm((prev) => ({
        ...prev,
        business_name: itProj?.business_name || lead.customer_name || '',
        project_name: itProj?.project_title || proj?.project_name || `${lead.model_name || 'Project'} - ${lead.customer_name}`,
        proposed_amount: latestQuote?.proposed_amount ?? lead.expected_budget_amount ?? 0,
        final_amount: proj?.confirmed_amount ?? latestQuote?.final_amount ?? lead.expected_budget_amount ?? 0,
        negotiation_status: latestQuote?.negotiation_status || (lead.lead_status === 'project_won' ? 'agreed' : 'initial'),
        customer_approval_status: latestQuote?.customer_approval_status || (lead.lead_status === 'project_won' ? 'approved' : 'pending'),
        final_sales_status: latestQuote?.final_sales_status || (lead.lead_status === 'project_won' ? 'project_won' : 'project_pending'),
        advance_payment_status: proj?.advance_payment_status || 'unpaid',
        handover_status: proj?.handover_status || 'pending_handover',
        service_track: defaultTrack,
        assigned_developer_id: itProj?.assigned_developer_id ? String(itProj.assigned_developer_id) : '',
        total_requirements: combinedReqs,
        tech_stack: itProj?.tech_stack || ALL_TRACK_META[defaultTrack]?.defaultTech || '',
        delivery_timeline: itProj?.delivery_timeline || '',
        maintenance_plan: itProj?.maintenance_plan || 'none',
        maintenance_status: itProj?.maintenance_status || 'inactive',
        maintenance_amount: itProj?.maintenance_amount ?? '',
        maintenance_start_date: formatDateShort(itProj?.maintenance_start_date) === '-' ? '' : formatDateShort(itProj?.maintenance_start_date),
        maintenance_renewal_date: formatDateShort(itProj?.maintenance_renewal_date) === '-' ? '' : formatDateShort(itProj?.maintenance_renewal_date),
        maintenance_notes: itProj?.maintenance_notes || '',
        dsa_requested_amount: prev.dsa_requested_amount || reqLoanAmt,
        dsa_commission_amount: prev.dsa_commission_amount || estCommAmt,
        dsa_requirements_notes: prev.dsa_requirements_notes || combinedReqs,
      }));
    } catch (e2) {
      setErr(e2.message);
    }
  };

  useEffect(() => { load(); }, [id]);

  if (!data) {
    return (
      <Layout title="Sales Client Conversion" backTo={salesBackUrl}>
        {err ? (
          <div className="alert alert-danger d-flex justify-content-between align-items-center">
            <span>{err}</span>
            <Link to={salesBackUrl} className="btn btn-sm btn-outline-danger">Back to Sales</Link>
          </div>
        ) : (
          <div className="text-secondary">Loading...</div>
        )}
      </Layout>
    );
  }

  const { lead, call_logs: callLogs = [], quotations = [], project, it_project: itProject, developers = [] } = data;
  const isConfirmingClient = form.final_sales_status === 'project_won';
  const isDsaTrack = form.service_track === 'dsa_loan';
  const sendToDev = isConfirmingClient && !isDsaTrack && form.service_track && form.service_track !== 'none';

  const handleTrackChange = (nextTrack) => {
    setForm((prev) => ({
      ...prev,
      service_track: nextTrack,
      tech_stack: nextTrack === 'none'
        ? ''
        : (!prev.tech_stack || Object.values(ALL_TRACK_META).some((m) => m.defaultTech === prev.tech_stack))
          ? ALL_TRACK_META[nextTrack]?.defaultTech || ''
          : prev.tech_stack,
      handover_status: nextTrack !== 'none' && prev.final_sales_status === 'project_won' ? 'handed_over' : prev.handover_status,
    }));
  };

  const handleSalesPlanChange = (nextPlan) => {
    const today = new Date().toISOString().slice(0, 10);
    const start = form.maintenance_start_date || today;
    const months = MAINTENANCE_PLAN_MONTHS[nextPlan];
    setForm((prev) => ({
      ...prev,
      maintenance_plan: nextPlan,
      maintenance_status: nextPlan === 'none' ? 'inactive' : 'active',
      maintenance_start_date: nextPlan === 'none' ? prev.maintenance_start_date : start,
      maintenance_renewal_date: nextPlan === 'none'
        ? prev.maintenance_renewal_date
        : (months ? addMonthsToIsoDate(start, months) : prev.maintenance_renewal_date),
    }));
  };

  const submit = async (e) => {
    e.preventDefault();
    setMsg('');
    setErr('');
    setDsaConfirmResult(null);
    if (isConfirmingClient && isDsaTrack) {
      if (!form.dsa_requested_amount || Number(form.dsa_requested_amount) <= 0) {
        setErr('Please enter a valid Requested Loan Amount (Entha Kavali) before confirming DSA Loan client.');
        return;
      }
      if (!form.dsa_requirements_notes.trim()) {
        setErr('Please enter Client Loan Needs & Requirements (Ememi Kavali) before confirming DSA Loan client.');
        return;
      }
      setSaving(true);
      try {
        const res = await apiFetch('/sales/dsa-loan-clients', {
          method: 'POST',
          body: {
            linked_lead_id: lead.id,
            customer_name: form.business_name.trim() || lead.customer_name,
            customer_phone: lead.phone_e164,
            customer_email: lead.email || '',
            city_location: form.dsa_city_location,
            employment_type: form.dsa_employment_type,
            business_or_employer_name: form.business_name.trim() || '',
            loan_type: form.dsa_loan_type,
            requested_amount: Number(form.dsa_requested_amount),
            monthly_income: form.dsa_monthly_income ? Number(form.dsa_monthly_income) : null,
            bank_nbfc_partner: form.dsa_bank_nbfc_partner,
            dsa_commission_pct: form.dsa_commission_pct !== '' ? Number(form.dsa_commission_pct) : null,
            dsa_commission_amount: form.dsa_commission_amount !== '' ? Number(form.dsa_commission_amount) : null,
            requirements_notes: form.dsa_requirements_notes.trim(),
            required_docs_summary: form.dsa_required_docs_summary.trim(),
          },
        });
        setDsaConfirmResult(res);
        setMsg(res.message);
        await load();
      } catch (e2) {
        setErr(e2.message);
      } finally {
        setSaving(false);
      }
      return;
    }

    if (sendToDev && !form.total_requirements.trim()) {
      setErr('Please enter Total Client Requirements before sending this project to the Developer Dashboard.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...form,
        service_track: form.service_track === 'none' ? null : form.service_track,
        assigned_developer_id: form.assigned_developer_id || null,
        handover_status: sendToDev && form.handover_status === 'pending_handover' ? 'handed_over' : form.handover_status,
      };
      const res = await apiFetch(`/sales/leads/${id}/finalize`, { method: 'POST', body: payload });
      if (res.it_project) {
        setMsg(
          `Saved ${res.project.project_code} (${res.it_project.project_code}): Requirements routed privately to ${ALL_TRACK_META[res.it_project.service_track]?.label || 'Developer'} Dashboard (price hidden), and Price + Maintenance synced straight to Manager Dashboard!`
        );
      } else {
        setMsg(`Quotation ${res.quotation.quotation_number} saved (${res.quotation.final_sales_status}).`);
      }
      await load();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSaving(false);
    }
  };

  const trackBadge = itProject?.service_track ? ALL_TRACK_META[itProject.service_track] : null;
  const devStatusBadge = itProject?.delivery_status ? DELIVERY_BADGE[itProject.delivery_status] : null;

  return (
    <Layout title={`Sales & Confirm Client: ${lead.lead_code}`} backTo={salesBackUrl}>
      <div className="d-flex justify-content-between align-items-center mb-3">
        <Link to={salesBackUrl} className="btn btn-sm btn-outline-secondary">
          <i className="bi bi-arrow-left me-1" /> Back to Sales Pipeline
        </Link>
        <Link to={confirmUrl} className="btn btn-sm btn-outline-success">
          <i className="bi bi-person-check-fill me-1" /> Open Confirm Clients
        </Link>
      </div>

      {msg && (
        <div className="alert alert-success py-2 d-flex flex-wrap justify-content-between align-items-center gap-2">
          <span>{msg}</span>
          {dsaConfirmResult && (
            <a
              href={resolveDsaAppUrl(dsaConfirmResult?.dsa_app_url)}
              target="_blank"
              rel="noreferrer"
              className="btn btn-sm btn-danger fw-semibold"
            >
              <i className="bi bi-box-arrow-up-right me-1" /> Open Separate Zippy DSA App
            </a>
          )}
        </div>
      )}
      {err && <div className="alert alert-danger py-2">{err}</div>}

      <div className="row g-4">
        <div className="col-lg-5">
          <div className="zippy-card bg-body p-4 mb-4">
            <h4 className="fw-bold mb-1">{lead.customer_name}</h4>
            <div className="text-secondary mb-3">
              {lead.phone_e164} · {lead.division_name} / {lead.model_name || '-'}
              {lead.source_name && ` · Source: ${lead.source_name}`}
              {lead.campaign_name && ` (${lead.campaign_name})`}
            </div>

            {itProject && trackBadge && (
              <div className="alert alert-success py-2 small mb-3">
                <div className="fw-bold">
                  <i className="bi bi-check-circle-fill me-1" />
                  Confirmed & Sent to {trackBadge.label}
                </div>
                <div>
                  Project Code: <strong>{itProject.project_code}</strong> ·{' '}
                  {devStatusBadge && <span className={`badge ${devStatusBadge.cls}`}>{devStatusBadge.label}</span>}
                </div>
                {itProject.assigned_dev_name && <div>Assigned Developer: {itProject.assigned_dev_name}</div>}
              </div>
            )}

            {(lead.service_track === 'startup_product' || lead.division_code === 'SOFTWARE_PRODUCTS') && (
              <div className="alert alert-info py-2 small mb-3 d-flex justify-content-between align-items-center gap-2">
                <div>
                  <strong><i className="bi bi-rocket-takeoff-fill me-1" />Zippy Startup Product / Software Buyer Lead</strong>
                  <div className="text-secondary">Record license/subscription sale &amp; link to Marketing inside Startup Ideas &amp; Products.</div>
                </div>
                <Link to="/startup-products" className="btn btn-sm btn-primary flex-shrink-0">Open Product Hub</Link>
              </div>
            )}

            {(lead.service_track === 'dsa_loan' || lead.division_code === 'DSA_LOAN') && (
              <div className="alert alert-danger py-2 small mb-3 d-flex justify-content-between align-items-center gap-2">
                <div>
                  <strong><i className="bi bi-bank2 me-1" />DSA Loan Service Lead</strong>
                  <div className="text-secondary">Select Client Success — Confirm Client &amp; enter Loan Amount, Requirements &amp; Commission to push live into Zippy DSA Software &rarr; Loan Confirm Clients.</div>
                </div>
                <a href={resolveDsaAppUrl()} target="_blank" rel="noreferrer" className="btn btn-sm btn-danger flex-shrink-0">Open Zippy DSA App</a>
              </div>
            )}

            <h6 className="fw-bold">Captured Lead Requirements</h6>
            <p className="small text-secondary mb-2" style={{ whiteSpace: 'pre-line' }}>
              {lead.requirements_summary || 'No initial requirements captured yet — collect full requirements on the form.'}
            </p>
            <div className="small">
              <strong>Expected Budget:</strong>{' '}
              {lead.expected_budget_range || (lead.expected_budget_amount ? formatInr(lead.expected_budget_amount) : '-')}
            </div>
          </div>

          <div className="zippy-card bg-body p-4 mb-4">
            <h6 className="fw-bold mb-3">Telecaller Notes & Call Logs</h6>
            {callLogs.length === 0 ? (
              <div className="text-secondary small">No telecaller logs recorded.</div>
            ) : (
              callLogs.map((c) => (
                <div key={c.id} className="border-bottom py-2 small">
                  <div className="fw-semibold">{String(c.outcome).replace(/_/g, ' ').toUpperCase()} · {c.telecaller_name}</div>
                  <div className="text-secondary">{c.notes || '-'}</div>
                  {c.additional_requirements && <div className="mt-1"><strong>Req:</strong> {c.additional_requirements}</div>}
                </div>
              ))
            )}
          </div>

          <div className="zippy-card bg-body p-4">
            <h6 className="fw-bold mb-3">Quotation History</h6>
            {quotations.length === 0 ? <div className="text-secondary small">No quotations yet.</div> : quotations.map((q) => (
              <div key={q.id} className="border-bottom py-2 small">
                <div className="d-flex justify-content-between">
                  <strong>{q.quotation_number}</strong>
                  <span className="badge bg-primary-subtle text-primary">{String(q.final_sales_status).replace(/_/g, ' ').toUpperCase()}</span>
                </div>
                <div>Final Amount: <strong>{formatInr(q.final_amount)}</strong> ({q.negotiation_status})</div>
              </div>
            ))}
          </div>
        </div>

        <div className="col-lg-7">
          <div className="zippy-card bg-body p-4">
            <h5 className="fw-bold mb-3">Client Conversion, Requirements & Confirm Clients Handover</h5>
            <form onSubmit={submit} className="row g-3">
              <div className="col-12">
                <label className="form-label small fw-semibold">Project Title *</label>
                <input className="form-control" value={form.project_name} onChange={(e) => setForm({ ...form, project_name: e.target.value })} required />
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-semibold">Proposed Price (INR)</label>
                <input type="number" className="form-control" value={form.proposed_amount} onChange={(e) => setForm({ ...form, proposed_amount: e.target.value })} />
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-semibold">Final Quotation Amount (INR) *</label>
                <input type="number" className="form-control" value={form.final_amount} onChange={(e) => setForm({ ...form, final_amount: e.target.value })} required={!isDsaTrack} />
              </div>
              <div className="col-md-4">
                <label className="form-label small fw-semibold">Negotiation Status *</label>
                <select className="form-select" value={form.negotiation_status} onChange={(e) => setForm({ ...form, negotiation_status: e.target.value })}>
                  <option value="initial">Initial</option>
                  <option value="negotiating">Negotiating</option>
                  <option value="agreed">Agreed</option>
                  <option value="rejected">Rejected</option>
                </select>
              </div>
              <div className="col-md-4">
                <label className="form-label small fw-semibold">Customer Approval *</label>
                <select className="form-select" value={form.customer_approval_status} onChange={(e) => setForm({ ...form, customer_approval_status: e.target.value })}>
                  <option value="pending">Pending</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                </select>
              </div>
              <div className="col-md-4">
                <label className="form-label small fw-semibold">Client Conversion Status *</label>
                <select
                  className="form-select fw-bold"
                  value={form.final_sales_status}
                  onChange={(e) => {
                    const nextStatus = e.target.value;
                    setForm((prev) => ({
                      ...prev,
                      final_sales_status: nextStatus,
                      negotiation_status: nextStatus === 'project_won' ? 'agreed' : prev.negotiation_status,
                      customer_approval_status: nextStatus === 'project_won' ? 'approved' : prev.customer_approval_status,
                    }));
                  }}
                >
                  <option value="project_pending">Project Pending</option>
                  <option value="price_negotiation">Price Negotiation</option>
                  <option value="followup_required">Follow-up Required</option>
                  <option value="project_won">Client Success — Confirm Client</option>
                  <option value="customer_rejected">Customer Rejected</option>
                </select>
              </div>

              {isConfirmingClient && (
                <div className="col-12">
                  <div className="p-3 rounded-4 border border-info bg-info-subtle row g-3 mx-0">
                    <div className="col-12 pb-1 border-bottom border-info-subtle">
                      <div className="d-flex flex-wrap justify-content-between align-items-center gap-1">
                        <h6 className="fw-bold text-info-emphasis mb-0">
                          <i className={`bi ${isDsaTrack ? 'bi-bank2' : 'bi-code-slash'} me-1`} />
                          {isDsaTrack
                            ? 'Option 1 — DSA Loan Sales Executive Confirmation (Push to Separate Zippy DSA App)'
                            : 'Option 1 — Developer Handoff (Requirements & Role Only · Price Private)'}
                        </h6>
                        <span className={`badge ${isDsaTrack ? 'bg-danger text-white' : 'bg-dark text-white'}`}>
                          {isDsaTrack ? 'Pushes to Loan Confirm Clients' : 'Price Hidden from Developers'}
                        </span>
                      </div>
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Business / Customer Name *</label>
                      <input
                        className="form-control"
                        value={form.business_name}
                        onChange={(e) => setForm({ ...form, business_name: e.target.value })}
                        required
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Project Role / Service Track (IT, Startup Ideas &amp; DSA) *</label>
                      <select
                        className="form-select fw-semibold"
                        value={form.service_track}
                        onChange={(e) => handleTrackChange(e.target.value)}
                        disabled={Boolean(lockedTrack)}
                      >
                        {availableTracks.map((t) => (
                          <option key={t.key} value={t.key}>{t.label}</option>
                        ))}
                        {!lockedTrack && <option value="none">No Developer Needed (Non-IT / Export)</option>}
                      </select>
                    </div>

                    {isDsaTrack ? (
                      <>
                        <div className="col-md-4">
                          <label className="form-label small fw-semibold">Loan Category / Type *</label>
                          <select
                            className="form-select fw-semibold"
                            value={form.dsa_loan_type}
                            onChange={(e) => setForm({ ...form, dsa_loan_type: e.target.value })}
                          >
                            {LOAN_TYPES.map((lt) => <option key={lt.key} value={lt.key}>{lt.label}</option>)}
                          </select>
                        </div>
                        <div className="col-md-4">
                          <label className="form-label small fw-semibold">Loan Amount Needed (Entha Kavali — INR) *</label>
                          <input
                            type="number"
                            className="form-control fw-bold"
                            placeholder="e.g. 2500000"
                            value={form.dsa_requested_amount}
                            onChange={(e) => {
                              const amt = e.target.value;
                              const pct = Number(form.dsa_commission_pct || 0);
                              const comm = amt && pct > 0 ? String(Math.round((Number(amt) * pct) / 100)) : form.dsa_commission_amount;
                              setForm({ ...form, dsa_requested_amount: amt, dsa_commission_amount: comm });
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
                            value={form.dsa_commission_pct}
                            onChange={(e) => {
                              const pct = e.target.value;
                              const amt = Number(form.dsa_requested_amount || 0);
                              const comm = amt > 0 && Number(pct || 0) > 0 ? String(Math.round((amt * Number(pct)) / 100)) : form.dsa_commission_amount;
                              setForm({ ...form, dsa_commission_pct: pct, dsa_commission_amount: comm });
                            }}
                          />
                        </div>
                        <div className="col-md-2">
                          <label className="form-label small fw-semibold">Commission (INR)</label>
                          <input
                            type="number"
                            className="form-control fw-bold text-success"
                            value={form.dsa_commission_amount}
                            onChange={(e) => setForm({ ...form, dsa_commission_amount: e.target.value })}
                          />
                        </div>
                        <div className="col-md-4">
                          <label className="form-label small fw-semibold">Preferred Bank / NBFC</label>
                          <input
                            list="salesLeadDsaBanks"
                            className="form-control"
                            placeholder="HDFC / SBI / ICICI..."
                            value={form.dsa_bank_nbfc_partner}
                            onChange={(e) => setForm({ ...form, dsa_bank_nbfc_partner: e.target.value })}
                          />
                          <datalist id="salesLeadDsaBanks">{BANK_PARTNERS.map((b) => <option key={b} value={b} />)}</datalist>
                        </div>
                        <div className="col-md-3">
                          <label className="form-label small fw-semibold">Employment Profile</label>
                          <select
                            className="form-select"
                            value={form.dsa_employment_type}
                            onChange={(e) => setForm({ ...form, dsa_employment_type: e.target.value })}
                          >
                            {EMPLOYMENT_TYPES.map((emp) => <option key={emp.key} value={emp.key}>{emp.label}</option>)}
                          </select>
                        </div>
                        <div className="col-md-2">
                          <label className="form-label small fw-semibold">Monthly Income</label>
                          <input
                            type="number"
                            className="form-control"
                            value={form.dsa_monthly_income}
                            onChange={(e) => setForm({ ...form, dsa_monthly_income: e.target.value })}
                          />
                        </div>
                        <div className="col-md-3">
                          <label className="form-label small fw-semibold">City / Location</label>
                          <input
                            className="form-control"
                            placeholder="City / Area"
                            value={form.dsa_city_location}
                            onChange={(e) => setForm({ ...form, dsa_city_location: e.target.value })}
                          />
                        </div>
                        <div className="col-12">
                          <label className="form-label small fw-semibold">What Customer Needs &amp; Requirements (Ememi Kavali / Docs) *</label>
                          <textarea
                            rows={3}
                            className="form-control"
                            placeholder="Enter client loan needs, property/collateral details, bank preferences & ready documents..."
                            value={form.dsa_requirements_notes}
                            onChange={(e) => setForm({ ...form, dsa_requirements_notes: e.target.value })}
                            required
                          />
                        </div>
                      </>
                    ) : form.service_track !== 'none' && (
                      <>
                        <div className="col-12">
                          <label className="form-label small fw-semibold">Total Client Requirements (Sent to Selected Developer Role Only) *</label>
                          <textarea
                            rows={4}
                            className="form-control"
                            placeholder="Enter complete confirmed client requirements, modules, design expectations, integrations, and deliverables..."
                            value={form.total_requirements}
                            onChange={(e) => setForm({ ...form, total_requirements: e.target.value })}
                            required
                          />
                        </div>
                        <div className="col-md-4">
                          <label className="form-label small fw-semibold">Assign Developer</label>
                          <select
                            className="form-select"
                            value={form.assigned_developer_id}
                            onChange={(e) => setForm({ ...form, assigned_developer_id: e.target.value })}
                          >
                            <option value="">Auto-Assign Track Developer</option>
                            {developers.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.name} ({d.role_name})
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="col-md-4">
                          <label className="form-label small fw-semibold">Delivery Timeline</label>
                          <input
                            className="form-control"
                            placeholder="e.g., 4 Weeks"
                            value={form.delivery_timeline}
                            onChange={(e) => setForm({ ...form, delivery_timeline: e.target.value })}
                          />
                        </div>
                        <div className="col-md-4">
                          <label className="form-label small fw-semibold">Tech Stack / Notes</label>
                          <input
                            className="form-control"
                            value={form.tech_stack}
                            onChange={(e) => setForm({ ...form, tech_stack: e.target.value })}
                          />
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Option 2: Price & Maintenance Details -> Auto-Synced directly to Manager Dashboard */}
              {!(isConfirmingClient && isDsaTrack) && (
                <div className="col-12">
                  <div className="p-3 rounded-4 border border-success bg-success-subtle row g-3 mx-0">
                  <div className="col-12 pb-1 border-bottom border-success-subtle d-flex flex-wrap justify-content-between align-items-center gap-1">
                    <h6 className="fw-bold text-success mb-0">
                      <i className="bi bi-cash-coin me-1" />
                      Option 2 — Price &amp; Maintenance Handoff (Synced Directly to Manager Dashboard)
                    </h6>
                    <span className="badge bg-success">Saved Under Selected Role for Manager</span>
                  </div>
                  <div className="col-md-4">
                    <label className="form-label small fw-semibold">Advance Payment Status</label>
                    <select className="form-select" value={form.advance_payment_status} onChange={(e) => setForm({ ...form, advance_payment_status: e.target.value })}>
                      <option value="unpaid">Unpaid</option>
                      <option value="partial">Partial Advance</option>
                      <option value="paid">Paid</option>
                    </select>
                  </div>
                  <div className="col-md-4">
                    <label className="form-label small fw-semibold">Advance Amount Collected (INR)</label>
                    <input type="number" className="form-control" value={form.advance_amount} onChange={(e) => setForm({ ...form, advance_amount: e.target.value })} />
                  </div>
                  <div className="col-md-4">
                    <label className="form-label small fw-semibold">Handover Status</label>
                    <select className="form-select" value={form.handover_status} onChange={(e) => setForm({ ...form, handover_status: e.target.value })}>
                      <option value="pending_handover">Pending Handover</option>
                      <option value="handed_over">Handed Over</option>
                      <option value="in_delivery">In Delivery</option>
                      <option value="completed">Completed</option>
                    </select>
                  </div>

                  <div className="col-md-3">
                    <label className="form-label small fw-semibold">Maintenance Plan</label>
                    <select
                      className="form-select"
                      value={form.maintenance_plan}
                      onChange={(e) => handleSalesPlanChange(e.target.value)}
                    >
                      {MAINTENANCE_PLANS.map((m) => (
                        <option key={m.value} value={m.value}>{m.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="col-md-2">
                    <label className="form-label small fw-semibold">AMC Status</label>
                    <select
                      className="form-select"
                      value={form.maintenance_status}
                      onChange={(e) => setForm({ ...form, maintenance_status: e.target.value })}
                    >
                      {MAINTENANCE_STATUSES.map((m) => (
                        <option key={m.value} value={m.value}>{m.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="col-md-2">
                    <label className="form-label small fw-semibold">AMC Fee (INR)</label>
                    <input
                      type="number"
                      className="form-control"
                      placeholder="e.g. 12000"
                      value={form.maintenance_amount}
                      onChange={(e) => setForm({ ...form, maintenance_amount: e.target.value })}
                    />
                  </div>
                  <div className="col-md-2">
                    <label className="form-label small fw-semibold">Start Date</label>
                    <input
                      type="date"
                      className="form-control"
                      value={form.maintenance_start_date}
                      onChange={(e) => setForm({ ...form, maintenance_start_date: e.target.value })}
                    />
                  </div>
                  <div className="col-md-3">
                    <label className="form-label small fw-semibold">Valid Until Date</label>
                    <input
                      type="date"
                      className="form-control"
                      value={form.maintenance_renewal_date}
                      onChange={(e) => setForm({ ...form, maintenance_renewal_date: e.target.value })}
                    />
                  </div>
                  <div className="col-12">
                    <label className="form-label small fw-semibold">Maintenance Terms / AMC Notes</label>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="Included hosting, SSL, monthly backups, updates..."
                      value={form.maintenance_notes}
                      onChange={(e) => setForm({ ...form, maintenance_notes: e.target.value })}
                    />
                  </div>
                  </div>
                </div>
              )}
              <div className="col-12">
                <label className="form-label small fw-semibold">Sales Notes</label>
                <textarea rows={2} className="form-control" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </div>
              <div className="col-12">
                <button type="submit" disabled={saving} className={`btn ${isConfirmingClient && isDsaTrack ? 'btn-danger' : 'btn-success'} btn-lg w-100 fw-semibold`}>
                  <i className="bi bi-check-all me-1" />
                  {saving
                    ? 'Saving...'
                    : isConfirmingClient && isDsaTrack
                      ? 'Confirm DSA Loan Client & Push Live to Separate Zippy DSA App'
                      : sendToDev
                        ? 'Confirm Client & Send to Developer Dashboard'
                        : 'Save Quotation & Update Status'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </Layout>
  );
}
