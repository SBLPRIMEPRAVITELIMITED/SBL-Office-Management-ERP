import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch, formatInr } from '../api/client.js';
import Layout from '../components/Layout.jsx';

export default function LeadsHubPage() {
  const [data, setData] = useState({ pipeline: {}, recent_leads: [] });

  useEffect(() => {
    apiFetch('/leads-sales/overview').then(setData).catch(() => {});
  }, []);

  const p = data.pipeline || {};

  return (
    <Layout title="Leads & Sales Management — Automation Pipeline">
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
        <div>
          <h3 className="fw-bold mb-1">End-to-End Business Automation Workflow</h3>
          <p className="text-secondary mb-0">Centralized pipeline from Digital Marketing click to Developer Discussion & Project Confirmation.</p>
        </div>
        <Link to="/leads" className="btn btn-primary">
          <i className="bi bi-plus-circle me-1" /> Open All Leads / Add Lead
        </Link>
      </div>

      <div className="row g-3 mb-4">
        <div className="col-md-6 col-xl-3">
          <div className="zippy-card bg-body p-3 h-100">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <span className="badge bg-primary">STEP 01</span>
              <i className="bi bi-megaphone text-primary fs-4" />
            </div>
            <h6 className="fw-bold">Digital Marketing</h6>
            <div className="small text-secondary mb-2">FB Ads, IG Reels, Google Ads, Websites</div>
            <div className="fs-4 fw-bold">{p.step1_campaigns || 0} <span className="fs-6 fw-normal text-secondary">Active Campaigns</span></div>
          </div>
        </div>
        <div className="col-md-6 col-xl-3">
          <div className="zippy-card bg-body p-3 h-100">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <span className="badge bg-info text-dark">STEP 02</span>
              <i className="bi bi-inbox text-info fs-4" />
            </div>
            <h6 className="fw-bold">Customer Enquiry Capture</h6>
            <div className="small text-secondary mb-2">WhatsApp, Web Forms, Meta Lead Ads</div>
            <div className="fs-4 fw-bold">{p.step2_leads || 0} <span className="fs-6 fw-normal text-secondary">Total CRM Leads</span></div>
          </div>
        </div>
        <div className="col-md-6 col-xl-3">
          <div className="zippy-card bg-body p-3 h-100">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <span className="badge bg-success">STEP 03</span>
              <i className="bi bi-whatsapp text-success fs-4" />
            </div>
            <h6 className="fw-bold">WhatsApp AI Automation</h6>
            <div className="small text-secondary mb-2">Division &rarr; Project &rarr; Req &rarr; Budget</div>
            <div className="fs-4 fw-bold">{p.step3_whatsapp_qualified || 0} <span className="fs-6 fw-normal text-secondary">Qualified</span></div>
          </div>
        </div>
        <div className="col-md-6 col-xl-3">
          <div className="zippy-card bg-body p-3 h-100">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <span className="badge bg-warning text-dark">STEP 04</span>
              <i className="bi bi-stopwatch text-warning fs-4" />
            </div>
            <h6 className="fw-bold">10-Minute Sales Calling</h6>
            <div className="small text-secondary mb-2">Telecaller auto-task + SLA escalation</div>
            <div className="fs-4 fw-bold">
              {p.step4_calling_pending || 0}{' '}
              {(p.step4_calling_overdue || 0) > 0 && <span className="badge bg-danger fs-6">{p.step4_calling_overdue} Overdue</span>}
            </div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="zippy-card bg-body p-3 h-100">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <span className="badge bg-secondary">STEP 05</span>
              <i className="bi bi-briefcase text-primary fs-4" />
            </div>
            <h6 className="fw-bold">Sales Executive Dashboard</h6>
            <div className="small text-secondary mb-2">Interest, Price, Requirements & Dev Status</div>
            <div className="fs-4 fw-bold">{p.step5_sales_interested || 0} <span className="fs-6 fw-normal text-secondary">Active Pipeline</span></div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="zippy-card bg-body p-3 h-100">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <span className="badge bg-dark">STEP 06</span>
              <i className="bi bi-code-slash text-primary fs-4" />
            </div>
            <h6 className="fw-bold">Developer Dashboard</h6>
            <div className="small text-secondary mb-2">Requirements &rarr; Discussion &rarr; Proposal</div>
            <div className="fs-4 fw-bold">{p.step6_dev_requests || 0} <span className="fs-6 fw-normal text-secondary">Open Discussions</span></div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="zippy-card bg-body p-3 h-100 border-success">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <span className="badge bg-success">FINAL</span>
              <i className="bi bi-trophy text-success fs-4" />
            </div>
            <h6 className="fw-bold">Project Confirmation & Handover</h6>
            <div className="small text-secondary mb-2">Customer Confirmed &rarr; Project Won</div>
            <div className="fs-4 fw-bold text-success">{p.final_projects_won || 0} <span className="fs-6 fw-normal text-secondary">Won Projects</span></div>
          </div>
        </div>
      </div>

      <div className="zippy-card bg-body p-4">
        <div className="d-flex justify-content-between align-items-center mb-3">
          <h5 className="fw-bold mb-0">Recent Centralized CRM Leads</h5>
          <Link to="/leads" className="btn btn-sm btn-outline-primary">View All Leads</Link>
        </div>
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead>
              <tr>
                <th>Lead ID</th><th>Customer</th><th>Division / Model</th><th>Source</th><th>Budget</th><th>Status</th><th>Dev Discussion</th><th />
              </tr>
            </thead>
            <tbody>
              {data.recent_leads.length === 0 ? (
                <tr><td colSpan={8} className="text-center text-secondary py-4">No enquiries captured yet.</td></tr>
              ) : (
                data.recent_leads.map((lead) => (
                  <tr key={lead.id}>
                    <td className="fw-semibold">{lead.lead_code}</td>
                    <td>
                      <div className="fw-semibold">{lead.customer_name}</div>
                      <div className="small text-secondary">{lead.phone_e164}</div>
                    </td>
                    <td>
                      <div>{lead.division_name || 'Pending'}</div>
                      <div className="small text-secondary">{lead.model_name || '-'}</div>
                    </td>
                    <td><span className="badge bg-light text-dark border">{lead.source_name}</span></td>
                    <td>{lead.expected_budget_range || (lead.expected_budget_amount ? formatInr(lead.expected_budget_amount) : '-')}</td>
                    <td><span className="badge bg-primary-subtle text-primary">{String(lead.lead_status).replace(/_/g, ' ').toUpperCase()}</span></td>
                    <td>{lead.developer_discussion_required ? <span className="badge bg-warning text-dark">YES - Dev Requested</span> : <span className="text-secondary small">No</span>}</td>
                    <td className="text-end"><Link to={`/leads/${lead.id}`} className="btn btn-sm btn-outline-secondary">Details</Link></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </Layout>
  );
}
