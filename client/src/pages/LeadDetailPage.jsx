import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiFetch, formatInr } from '../api/client.js';
import Layout from '../components/Layout.jsx';
import { ALL_TRACK_META, DELIVERY_BADGE } from '../config/developerTracks.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function LeadDetailPage() {
  const { id } = useParams();
  const { hasAnyRole } = useAuth();
  const [data, setData] = useState(null);

  useEffect(() => {
    apiFetch(`/leads/${id}`).then(setData).catch(() => {});
  }, [id]);

  if (!data) return <Layout title="Lead Details"><div className="text-secondary">Loading lead timeline...</div></Layout>;

  const { lead, activities, whatsapp_messages: waMsgs, project } = data;
  const tm = project?.it_service_track ? ALL_TRACK_META[project.it_service_track] : null;
  const dbadge = project?.it_delivery_status ? DELIVERY_BADGE[project.it_delivery_status] : null;

  const leadsBackPath = hasAnyRole(['digital_marketing_manager', 'digital_marketing_employee']) ? '/leads' : '/sales';

  return (
    <Layout title={`Lead Details: ${lead.lead_code}`} backTo={leadsBackPath}>
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
        <div>
          <h3 className="fw-bold mb-1">{lead.customer_name} <span className="badge bg-primary">{lead.lead_code}</span></h3>
          <div className="text-secondary">
            {lead.phone_e164} · {lead.email || 'No email'} · Division: <strong>{lead.division_name || 'Pending'}</strong>
            {lead.model_name ? <> · Model: <strong>{lead.model_name}</strong></> : null}
          </div>
        </div>
        <div className="d-flex flex-wrap gap-2">
          <Link to={leadsBackPath} className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center">
            <i className="bi bi-arrow-left me-1" /> Back to Leads
          </Link>
          {hasAnyRole(['sales_manager', 'sales_telecaller']) && <Link to={`/telecaller/leads/${lead.id}`} className="btn btn-outline-warning">Telecaller View</Link>}
          {hasAnyRole(['sales_manager', 'sales_executive']) && <Link to={`/sales/leads/${lead.id}`} className="btn btn-outline-success">Sales &amp; Confirm Client</Link>}
        </div>
      </div>

      <div className="row g-4">
        <div className="col-lg-5">
          <div className="zippy-card bg-body p-4 mb-4">
            <h5 className="fw-bold mb-3">Lead Summary & Attribution</h5>
            <dl className="row mb-0 small">
              <dt className="col-5 text-secondary">Status</dt>
              <dd className="col-7"><span className="badge bg-primary-subtle text-primary">{String(lead.lead_status).replace(/_/g, ' ').toUpperCase()}</span></dd>
              <dt className="col-5 text-secondary">Source / Campaign</dt>
              <dd className="col-7">{lead.source_name} / {lead.campaign_name || 'Direct'}</dd>
              <dt className="col-5 text-secondary">Expected Budget</dt>
              <dd className="col-7">{lead.expected_budget_range || (lead.expected_budget_amount ? formatInr(lead.expected_budget_amount) : '-')}</dd>
              <dt className="col-5 text-secondary">Client Confirmation</dt>
              <dd className="col-7">
                {project ? (
                  <span className="badge bg-success-subtle text-success">
                    Confirmed ({project.project_code}){tm ? ` → ${tm.shortLabel}` : ''}
                  </span>
                ) : (
                  <span className="text-secondary">In Pipeline</span>
                )}
              </dd>
              <dt className="col-5 text-secondary">Consent</dt>
              <dd className="col-7"><span className="badge bg-success-subtle text-success">{String(lead.consent_status).toUpperCase()}</span></dd>
              <dt className="col-5 text-secondary">Requirements</dt>
              <dd className="col-7" style={{ whiteSpace: 'pre-line' }}>{lead.requirements_summary || 'Pending capture'}</dd>
            </dl>
          </div>

          <div className="zippy-card bg-body p-4">
            <h5 className="fw-bold mb-3">WhatsApp Conversation History</h5>
            {waMsgs.length === 0 ? (
              <div className="text-secondary small">No WhatsApp messages recorded.</div>
            ) : (
              waMsgs.map((m) => (
                <div key={m.id} className={`p-2 rounded-3 mb-2 small ${m.direction === 'inbound' ? 'bg-body-tertiary' : 'bg-primary-subtle'}`}>
                  <div className="d-flex justify-content-between text-secondary mb-1">
                    <strong>{m.direction === 'inbound' ? lead.customer_name : 'Zippy WhatsApp Bot'}</strong>
                    <span>{m.sent_at} ({m.delivery_status})</span>
                  </div>
                  <div style={{ whiteSpace: 'pre-line' }}>{m.body_text}</div>
                  {m.error_message && <div className="text-danger mt-1">{m.error_message}</div>}
                </div>
              ))
            )}
          </div>
        </div>

        <div className="col-lg-7">
          <div className="zippy-card bg-body p-4 mb-4">
            <h5 className="fw-bold mb-3">Complete Chronological Activity History</h5>
            <div className="list-group list-group-flush">
              {activities.map((a) => (
                <div key={a.id} className="list-group-item px-0">
                  <div className="d-flex justify-content-between">
                    <strong>{a.title}</strong>
                    <small className="text-secondary">{a.occurred_at}</small>
                  </div>
                  {a.description && <div className="small text-secondary mt-1">{a.description}</div>}
                  {a.actor_name && <div className="small text-primary mt-1">By {a.actor_name}</div>}
                </div>
              ))}
            </div>
          </div>

          {project && (
            <div className="zippy-card bg-body p-4 border-success">
              <h5 className="fw-bold mb-3">Confirmed Client & Developer Handover</h5>
              <p className="mb-1"><strong>Sales Project Code:</strong> {project.project_code} · <strong>Value:</strong> {formatInr(project.confirmed_amount)}</p>
              {project.it_project_code && (
                <p className="mb-1">
                  <strong>Developer Project:</strong> {project.it_project_code}
                  {tm && <> · <span className={`badge bg-${tm.color}-subtle text-${tm.color}`}>{tm.label}</span></>}
                  {dbadge && <> · <span className={`badge ${dbadge.cls}`}>{dbadge.label}</span></>}
                </p>
              )}
              {project.assigned_dev_name && <p className="mb-1"><strong>Assigned Developer:</strong> {project.assigned_dev_name}</p>}
              <p className="mb-0 text-secondary small">{project.requirements_summary || lead.requirements_summary || '-'}</p>
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
