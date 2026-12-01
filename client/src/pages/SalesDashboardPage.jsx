import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiFetch, formatInr } from '../api/client.js';
import Layout from '../components/Layout.jsx';
import { ALL_TRACK_META, DELIVERY_BADGE, SERVICE_TRACK_LIST, TRACK_LIST, TRACK_META, resolveSalesTrackScope } from '../config/developerTracks.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function SalesDashboardPage() {
  const { user, hasAnyRole } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const salesScope = resolveSalesTrackScope(user);
  const lockedTrack = salesScope !== null && salesScope.length === 1 ? salesScope[0] : '';
  const initialTrack = searchParams.get('track') || lockedTrack;

  const [data, setData] = useState({
    can_see_all_tracks: salesScope === null,
    allowed_tracks: salesScope || SERVICE_TRACK_LIST.map((t) => t.key),
    pipeline_leads: [],
    role_counts: { all: 0, web_developer: 0, app_developer: 0, ai_agent_developer: 0, startup_product: 0, unassigned: 0 },
    overdue_escalations: [],
    projects: [],
  });
  const [trackFilter, setTrackFilter] = useState(initialTrack);
  const [err, setErr] = useState('');

  useEffect(() => {
    const paramTrack = searchParams.get('track') || lockedTrack;
    if (paramTrack !== trackFilter) setTrackFilter(paramTrack);
  }, [searchParams, lockedTrack]);

  useEffect(() => {
    const effective = trackFilter || lockedTrack;
    const qs = effective ? `?track=${encodeURIComponent(effective)}` : '';
    setErr('');
    apiFetch(`/sales/dashboard${qs}`)
      .then(setData)
      .catch((e) => setErr(e.message));
  }, [trackFilter, lockedTrack]);

  const selectTrack = (nextTrack) => {
    setTrackFilter(nextTrack);
    const nextParams = new URLSearchParams(searchParams);
    if (nextTrack) nextParams.set('track', nextTrack);
    else nextParams.delete('track');
    setSearchParams(nextParams, { replace: true });
  };

  const rc = data.role_counts || {};
  const canSeeAll = data.can_see_all_tracks !== false && !lockedTrack;
  const lockedMeta = lockedTrack ? TRACK_META[lockedTrack] : null;
  const confirmClientsUrl = lockedTrack ? `/sales/confirm-clients?track=${lockedTrack}` : '/sales/confirm-clients';

  return (
    <Layout
      title={
        lockedMeta
          ? `${lockedMeta.shortLabel} Sales Dashboard — Your Role Leads Only`
          : 'Sales Role Dashboard — Ad Leads by Project Role & Conversion'
      }
    >
      {err && <div className="alert alert-danger py-2">{err}</div>}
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
          {SERVICE_TRACK_LIST.map((t) => {
            const isSelected = trackFilter === t.key;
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
                      {t.shortLabel}
                    </span>
                    {isSelected && <i className={`bi bi-check-circle-fill text-${t.color}`} />}
                  </div>
                  <div className={`fs-4 fw-bold text-${t.color}`}>{rc[t.key] || 0}</div>
                  <div className="text-secondary text-truncate" style={{ fontSize: '.74rem' }}>
                    {t.key === 'startup_product' ? 'Product Buyer Leads' : `Ad Leads for ${t.shortLabel}`}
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
                : 'Sales Pipeline (Auto-Saved Digital Marketing Leads, Pricing & Confirm Clients)'}
            </h5>
            <div className="small text-secondary">
              {lockedMeta
                ? `Showing only ${lockedMeta.shortLabel} customer leads assigned to your Sales role — pricing & requirements handoff.`
                : 'Customer leads from Digital Marketing ads enter here automatically under their target Project Role so Sales can close price, requirements & maintenance.'}
            </div>
          </div>
          <Link to={confirmClientsUrl} className="btn btn-sm btn-success fw-semibold">
            <i className="bi bi-person-check-fill me-1" /> Confirm Clients ({data.projects.length})
          </Link>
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
                            <Link to="/startup-products" className="btn btn-sm btn-outline-primary">
                              Product Hub
                            </Link>
                          )}
                          <Link to={`/sales/leads/${l.id}`} className="btn btn-sm btn-success">
                            {l.lead_status === 'project_won' ? 'View / Update' : 'Requirements & Confirm'}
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
