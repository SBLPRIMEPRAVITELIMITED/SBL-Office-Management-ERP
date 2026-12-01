import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch, formatInr, getCachedApi, scrollToTopIfNeeded } from '../api/client.js';
import Layout from '../components/Layout.jsx';
import { PRODUCT_TYPE_MAP } from '../config/startupProducts.js';
import { useAuth } from '../context/AuthContext.jsx';

const ISSUE_TYPES = [
  { key: 'site_issue', label: 'Site / App Issue' },
  { key: 'downtime_alert', label: 'Downtime / Server Down' },
  { key: 'bug_fix', label: 'Bug Fix' },
  { key: 'feature_tweak', label: 'Feature / UI Update' },
  { key: 'renewal_support', label: 'Renewal / License Support' },
  { key: 'general', label: 'General Support' },
];

const PRIORITY_BADGE = {
  low: 'bg-secondary-subtle text-secondary',
  medium: 'bg-info-subtle text-info',
  high: 'bg-warning text-dark',
  critical: 'bg-danger',
};

const TICKET_STATUS_BADGE = {
  open: 'bg-danger-subtle text-danger border border-danger-subtle',
  in_progress: 'bg-warning-subtle text-warning border border-warning-subtle',
  resolved: 'bg-success-subtle text-success border border-success-subtle',
  closed: 'bg-dark text-white',
};

const MAINT_STATUS_BADGE = {
  active: 'bg-success-subtle text-success',
  paused: 'bg-warning-subtle text-warning',
  expired: 'bg-danger-subtle text-danger',
  inactive: 'bg-secondary-subtle text-secondary',
};

export default function StartupProductClientsMaintenancePage() {
  const { hasAnyRole } = useAuth();
  const [data, setData] = useState({ stats: {}, clients: [], tickets: [], products: [], developers: [] });
  const [loading, setLoading] = useState(true);
  const hasLoadedRef = useRef(false);
  const [productFilter, setProductFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [onlyOpenIssues, setOnlyOpenIssues] = useState(false);
  const [search, setSearch] = useState('');

  const [ticketTarget, setTicketTarget] = useState(null);
  const [ticketForm, setTicketForm] = useState({
    issue_type: 'site_issue',
    priority: 'medium',
    title: '',
    description: '',
    site_url: '',
    assigned_developer_id: '',
  });

  const [editClientTarget, setEditClientTarget] = useState(null);
  const [editClientForm, setEditClientForm] = useState({
    customer_site_url: '',
    maintenance_status: 'active',
    maintenance_renewal_date: '',
    notes: '',
  });

  const [resolvingTicket, setResolvingTicket] = useState(null);
  const [resolveForm, setResolveForm] = useState({ status: 'resolved', resolution_notes: '' });

  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = async (pFilter = productFilter, sFilter = statusFilter, openOnly = onlyOpenIssues, q = search) => {
    const qs = new URLSearchParams();
    if (pFilter) qs.set('product_id', pFilter);
    if (sFilter) qs.set('maintenance_status', sFilter);
    if (openOnly) qs.set('only_open_issues', '1');
    if (q?.trim()) qs.set('search', q.trim());
    const path = `/startup-client-maintenance/dashboard${qs.toString() ? `?${qs}` : ''}`;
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
    load();
  }, [productFilter, statusFilter, onlyOpenIssues]);

  const openReportIssue = (client) => {
    setTicketTarget(client);
    setTicketForm({
      issue_type: 'site_issue',
      priority: 'medium',
      title: '',
      description: '',
      site_url: client.customer_site_url || client.product_default_url || '',
      assigned_developer_id: '',
    });
    scrollToTopIfNeeded();
  };

  const handleReportIssue = async (e) => {
    e.preventDefault();
    if (!ticketTarget) return;
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      const res = await apiFetch(`/startup-client-maintenance/clients/${ticketTarget.id}/tickets`, {
        method: 'POST',
        body: {
          ...ticketForm,
          assigned_developer_id: ticketForm.assigned_developer_id || null,
        },
      });
      setMsg(res.message);
      setTicketTarget(null);
      await load();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSaving(false);
    }
  };

  const openEditClient = (client) => {
    setEditClientTarget(client);
    setEditClientForm({
      customer_site_url: client.customer_site_url || '',
      maintenance_status: client.maintenance_status || 'active',
      maintenance_renewal_date: client.maintenance_renewal_date ? String(client.maintenance_renewal_date).slice(0, 10) : '',
      notes: client.notes || '',
    });
    scrollToTopIfNeeded();
  };

  const handleUpdateClient = async (e) => {
    e.preventDefault();
    if (!editClientTarget) return;
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      const res = await apiFetch(`/startup-client-maintenance/clients/${editClientTarget.id}`, {
        method: 'PATCH',
        body: editClientForm,
      });
      setMsg(res.message);
      setEditClientTarget(null);
      await load();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateTicketStatus = async (ticketId, status, resolutionNotes = '') => {
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      const res = await apiFetch(`/startup-client-maintenance/tickets/${ticketId}`, {
        method: 'PATCH',
        body: { status, resolution_notes: resolutionNotes || undefined },
      });
      setMsg(res.message);
      setResolvingTicket(null);
      await load();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSaving(false);
    }
  };

  const s = data.stats || {};
  const canOpenStartupPortal = hasAnyRole([
    'digital_marketing_manager',
    'digital_marketing_employee',
    'sales_manager',
    'sales_executive',
    'developer',
    'manager',
  ]);

  return (
    <Layout title="Startup Product Clients Maintenance — Separate Product Customer Support">
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
        <div>
          <span className="badge bg-danger-subtle text-danger mb-1">
            <i className="bi bi-life-preserver me-1" />
            SEPARATE PORTAL · STARTUP PRODUCT CUSTOMERS SUPPORT
          </span>
          <h3 className="fw-bold mb-1">Startup Product Clients Maintenance</h3>
          <p className="text-secondary small mb-0">
            Dedicated maintenance portal (separate from custom client agency maintenance) displaying all confirmed Zippy Startup Product buyers — handle any site or product issue directly here.
          </p>
        </div>
        <div className="d-flex flex-wrap gap-2">
          {canOpenStartupPortal && (
            <Link to="/startup-products?tab=confirm_clients" className="btn btn-sm btn-outline-primary">
              <i className="bi bi-rocket-takeoff me-1" /> Product Confirm Clients
            </Link>
          )}
          <Link to="/existing-clients" className="btn btn-sm btn-outline-secondary">
            <i className="bi bi-shield-check me-1" /> Custom Clients Maintenance
          </Link>
        </div>
      </div>

      {msg && <div className="alert alert-success py-2">{msg}</div>}
      {err && <div className="alert alert-danger py-2">{err}</div>}

      {/* Report Issue Drawer */}
      {ticketTarget && (
        <div className="zippy-card bg-body p-4 mb-4 border border-2 border-danger">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <div>
              <h5 className="fw-bold text-danger mb-0">
                <i className="bi bi-bug-fill me-2" />
                Report Site / Product Problem — {ticketTarget.buyer_business || ticketTarget.buyer_name}
              </h5>
              <div className="small text-secondary">
                Product: <strong>{ticketTarget.product_name}</strong> ({ticketTarget.sale_code}) · {ticketTarget.buyer_phone}
              </div>
            </div>
            <button type="button" className="btn-close" onClick={() => setTicketTarget(null)} />
          </div>
          <form onSubmit={handleReportIssue} className="row g-3">
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Problem Type</label>
              <select
                className="form-select"
                value={ticketForm.issue_type}
                onChange={(e) => setTicketForm({ ...ticketForm, issue_type: e.target.value })}
              >
                {ISSUE_TYPES.map((it) => <option key={it.key} value={it.key}>{it.label}</option>)}
              </select>
            </div>
            <div className="col-md-2">
              <label className="form-label small fw-semibold">Priority</label>
              <select
                className="form-select"
                value={ticketForm.priority}
                onChange={(e) => setTicketForm({ ...ticketForm, priority: e.target.value })}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Assign Developer</label>
              <select
                className="form-select"
                value={ticketForm.assigned_developer_id}
                onChange={(e) => setTicketForm({ ...ticketForm, assigned_developer_id: e.target.value })}
              >
                <option value="">Auto / Product Team</option>
                {(data.developers || []).map((d) => <option key={d.id} value={d.id}>{d.name} ({d.role_name})</option>)}
              </select>
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Customer Site / App URL</label>
              <input
                type="text"
                className="form-control"
                placeholder="https://client-site.com"
                value={ticketForm.site_url}
                onChange={(e) => setTicketForm({ ...ticketForm, site_url: e.target.value })}
              />
            </div>
            <div className="col-md-5">
              <label className="form-label small fw-semibold">Issue Title *</label>
              <input
                type="text"
                className="form-control"
                placeholder="e.g. Login page SSL / payment webhook error"
                value={ticketForm.title}
                onChange={(e) => setTicketForm({ ...ticketForm, title: e.target.value })}
                required
              />
            </div>
            <div className="col-md-7">
              <label className="form-label small fw-semibold">Problem Description</label>
              <input
                type="text"
                className="form-control"
                placeholder="Exact steps, customer message or error screenshot link..."
                value={ticketForm.description}
                onChange={(e) => setTicketForm({ ...ticketForm, description: e.target.value })}
              />
            </div>
            <div className="col-12 d-flex justify-content-end gap-2">
              <button type="button" className="btn btn-outline-secondary" onClick={() => setTicketTarget(null)}>Cancel</button>
              <button type="submit" disabled={saving} className="btn btn-danger fw-semibold">
                {saving ? 'Logging Issue...' : 'Submit Product Client Issue'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Client Support Details */}
      {editClientTarget && (
        <div className="zippy-card bg-body p-4 mb-4 border border-2 border-primary">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <h5 className="fw-bold text-primary mb-0">
              Update Product Customer Support — {editClientTarget.buyer_business || editClientTarget.buyer_name}
            </h5>
            <button type="button" className="btn-close" onClick={() => setEditClientTarget(null)} />
          </div>
          <form onSubmit={handleUpdateClient} className="row g-3">
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Customer Live Site / Portal URL</label>
              <input
                type="text"
                className="form-control"
                value={editClientForm.customer_site_url}
                onChange={(e) => setEditClientForm({ ...editClientForm, customer_site_url: e.target.value })}
                placeholder="https://..."
              />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Support Status</label>
              <select
                className="form-select"
                value={editClientForm.maintenance_status}
                onChange={(e) => setEditClientForm({ ...editClientForm, maintenance_status: e.target.value })}
              >
                <option value="active">Active Support</option>
                <option value="paused">Paused</option>
                <option value="expired">Expired</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
            <div className="col-md-2">
              <label className="form-label small fw-semibold">Valid Until</label>
              <input
                type="date"
                className="form-control"
                value={editClientForm.maintenance_renewal_date}
                onChange={(e) => setEditClientForm({ ...editClientForm, maintenance_renewal_date: e.target.value })}
              />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Support Notes</label>
              <input
                type="text"
                className="form-control"
                value={editClientForm.notes}
                onChange={(e) => setEditClientForm({ ...editClientForm, notes: e.target.value })}
              />
            </div>
            <div className="col-12 d-flex justify-content-end gap-2">
              <button type="button" className="btn btn-outline-secondary" onClick={() => setEditClientTarget(null)}>Cancel</button>
              <button type="submit" disabled={saving} className="btn btn-primary fw-semibold">Save Changes</button>
            </div>
          </form>
        </div>
      )}

      {/* Resolve Ticket Drawer */}
      {resolvingTicket && (
        <div className="zippy-card bg-body p-4 mb-4 border border-2 border-success">
          <div className="d-flex justify-content-between align-items-center mb-2">
            <h6 className="fw-bold text-success mb-0">
              Resolve Issue {resolvingTicket.ticket_code} — {resolvingTicket.title}
            </h6>
            <button type="button" className="btn-close" onClick={() => setResolvingTicket(null)} />
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleUpdateTicketStatus(resolvingTicket.id, resolveForm.status, resolveForm.resolution_notes);
            }}
            className="row g-2 align-items-end"
          >
            <div className="col-md-3">
              <label className="form-label small fw-semibold">New Status</label>
              <select
                className="form-select form-select-sm"
                value={resolveForm.status}
                onChange={(e) => setResolveForm({ ...resolveForm, status: e.target.value })}
              >
                <option value="in_progress">In Progress</option>
                <option value="resolved">Resolved</option>
                <option value="closed">Closed</option>
              </select>
            </div>
            <div className="col-md-7">
              <label className="form-label small fw-semibold">Resolution / Fix Notes</label>
              <input
                type="text"
                className="form-control form-control-sm"
                placeholder="Describe fix applied for the customer site..."
                value={resolveForm.resolution_notes}
                onChange={(e) => setResolveForm({ ...resolveForm, resolution_notes: e.target.value })}
                required
              />
            </div>
            <div className="col-md-2">
              <button type="submit" disabled={saving} className="btn btn-sm btn-success w-100 fw-semibold">Save Fix</button>
            </div>
          </form>
        </div>
      )}

      {/* KPI Cards */}
      <div className="row g-3 mb-4">
        <div className="col-6 col-lg-3">
          <div className="zippy-card bg-body p-3">
            <div className="small text-secondary">Total Product Customers</div>
            <div className="fs-3 fw-bold text-primary">{s.total_customers || 0}</div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="zippy-card bg-body p-3">
            <div className="small text-secondary">Active Product Support</div>
            <div className="fs-3 fw-bold text-success">{s.active_support || 0}</div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="zippy-card bg-body p-3">
            <div className="small text-secondary">Open Site / Product Issues</div>
            <div className="fs-3 fw-bold text-danger">{s.open_tickets || 0}</div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="zippy-card bg-body p-3">
            <div className="small text-secondary">Issues Fixed</div>
            <div className="fs-3 fw-bold text-dark">{s.resolved_tickets || 0}</div>
          </div>
        </div>
      </div>

      {/* Confirmed Product Customers Table */}
      <div className="zippy-card bg-body p-4 mb-4">
        <div className="row g-2 align-items-center mb-3">
          <div className="col-md-4">
            <h5 className="fw-bold mb-0">
              <i className="bi bi-people-fill text-primary me-2" />
              All Startup Product Customers ({(data.clients || []).length})
            </h5>
          </div>
          <div className="col-md-8 d-flex flex-wrap justify-content-md-end gap-2">
            <select
              className="form-select form-select-sm"
              style={{ width: 'auto' }}
              value={productFilter}
              onChange={(e) => setProductFilter(e.target.value)}
            >
              <option value="">All Products</option>
              {(data.products || []).map((pr) => (
                <option key={pr.id} value={pr.id}>{pr.product_name}</option>
              ))}
            </select>
            <select
              className="form-select form-select-sm"
              style={{ width: 'auto' }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">All Support Statuses</option>
              <option value="active">Active</option>
              <option value="paused">Paused</option>
              <option value="expired">Expired</option>
            </select>
            <button
              type="button"
              onClick={() => setOnlyOpenIssues((v) => !v)}
              className={`btn btn-sm ${onlyOpenIssues ? 'btn-danger' : 'btn-outline-danger'}`}
            >
              Open Issues Only
            </button>
            <form
              className="d-flex gap-1"
              onSubmit={(e) => {
                e.preventDefault();
                load(productFilter, statusFilter, onlyOpenIssues, search);
              }}
            >
              <input
                type="text"
                className="form-control form-control-sm"
                placeholder="Search customer, site, phone..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <button type="submit" className="btn btn-sm btn-dark">Search</button>
            </form>
          </div>
        </div>

        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th>Customer &amp; Contact</th>
                <th>Product &amp; Plan</th>
                <th>Customer Site / App URL</th>
                <th>Support Validity</th>
                <th>Issues</th>
                <th className="text-end">Direct Maintenance</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="text-center text-secondary py-4">Loading Startup Product customers...</td></tr>
              ) : (data.clients || []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center text-secondary py-4">
                    No Startup Product customers confirmed yet. When Sales confirms a Startup Product buyer in Sales Dashboard, they appear automatically here.
                  </td>
                </tr>
              ) : (
                data.clients.map((c) => {
                  const pt = PRODUCT_TYPE_MAP[c.product_type] || PRODUCT_TYPE_MAP.web_saas;
                  const siteUrl = c.customer_site_url || c.product_default_url;
                  return (
                    <tr key={c.id} className={c.open_tickets_count > 0 ? 'table-danger bg-opacity-10' : ''}>
                      <td>
                        <div className="fw-bold">{c.buyer_business || c.buyer_name}</div>
                        <div className="small text-secondary">{c.buyer_name} · {c.buyer_phone}</div>
                        <div className="text-secondary" style={{ fontSize: '.74rem' }}>
                          {c.sale_code}{c.sold_by_name ? ` · Sales: ${c.sold_by_name}` : ''}
                        </div>
                      </td>
                      <td className="small">
                        <div className="fw-semibold">{c.product_name}</div>
                        <span className={`badge bg-${pt.color}-subtle text-${pt.color} me-1`}>{pt.shortLabel}</span>
                        <span className="text-success fw-semibold">{formatInr(c.sale_amount)}</span>
                        <span className="text-secondary"> · {c.seats_or_units}x</span>
                      </td>
                      <td className="small">
                        {siteUrl ? (
                          <a href={siteUrl} target="_blank" rel="noreferrer" className="text-decoration-none">
                            <i className="bi bi-box-arrow-up-right me-1" />{siteUrl}
                          </a>
                        ) : (
                          <span className="text-secondary">No URL set</span>
                        )}
                      </td>
                      <td className="small">
                        <span className={`badge ${MAINT_STATUS_BADGE[c.maintenance_status] || MAINT_STATUS_BADGE.active}`}>
                          {String(c.maintenance_status || 'active').toUpperCase()}
                        </span>
                        {c.maintenance_renewal_date && (
                          <div className="text-secondary mt-1">Till {String(c.maintenance_renewal_date).slice(0, 10)}</div>
                        )}
                      </td>
                      <td className="small">
                        {c.open_tickets_count > 0 ? (
                          <span className="badge bg-danger">{c.open_tickets_count} Open</span>
                        ) : (
                          <span className="badge bg-success-subtle text-success">Healthy</span>
                        )}
                        {c.total_tickets_count > 0 && (
                          <div className="text-secondary" style={{ fontSize: '.72rem' }}>{c.total_tickets_count} total logs</div>
                        )}
                      </td>
                      <td className="text-end">
                        <div className="d-inline-flex gap-1">
                          <button type="button" className="btn btn-sm btn-outline-danger fw-semibold" onClick={() => openReportIssue(c)}>
                            <i className="bi bi-exclamation-triangle me-1" />Site Problem
                          </button>
                          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => openEditClient(c)}>
                            Edit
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

      {/* Product Client Issues / Tickets Queue */}
      <div className="zippy-card bg-body p-4">
        <h5 className="fw-bold mb-3">
          <i className="bi bi-wrench-adjustable-circle-fill text-danger me-2" />
          Customer Site &amp; Product Problem Tickets ({(data.tickets || []).length})
        </h5>
        {(data.tickets || []).length === 0 ? (
          <div className="text-secondary small">No customer issues reported yet.</div>
        ) : (
          <div className="table-responsive">
            <table className="table table-sm table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Ticket</th>
                  <th>Customer &amp; Product</th>
                  <th>Issue Description</th>
                  <th>Priority</th>
                  <th>Status</th>
                  <th>Assigned Dev</th>
                  <th className="text-end">Action</th>
                </tr>
              </thead>
              <tbody>
                {data.tickets.map((t) => (
                  <tr key={t.id}>
                    <td className="small">
                      <div className="fw-bold">{t.ticket_code}</div>
                      <div className="text-secondary">{String(t.created_at || '').slice(0, 10)}</div>
                    </td>
                    <td className="small">
                      <div className="fw-semibold">{t.buyer_business || t.buyer_name}</div>
                      <div className="text-secondary">{t.product_name}</div>
                    </td>
                    <td className="small" style={{ maxWidth: '300px' }}>
                      <div className="fw-semibold">{t.title}</div>
                      {t.description && <div className="text-secondary">{t.description}</div>}
                      {t.resolution_notes && <div className="text-success">Fix: {t.resolution_notes}</div>}
                    </td>
                    <td>
                      <span className={`badge ${PRIORITY_BADGE[t.priority] || PRIORITY_BADGE.medium}`}>
                        {String(t.priority).toUpperCase()}
                      </span>
                    </td>
                    <td>
                      <span className={`badge ${TICKET_STATUS_BADGE[t.status] || TICKET_STATUS_BADGE.open}`}>
                        {String(t.status).replace(/_/g, ' ').toUpperCase()}
                      </span>
                    </td>
                    <td className="small">{t.assigned_developer_name || 'Product Dev Queue'}</td>
                    <td className="text-end">
                      {['open', 'in_progress'].includes(t.status) && (
                        <div className="d-inline-flex gap-1">
                          {t.status === 'open' && (
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-warning"
                              onClick={() => handleUpdateTicketStatus(t.id, 'in_progress')}
                            >
                              Start Fix
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-sm btn-success"
                            onClick={() => {
                              setResolvingTicket(t);
                              setResolveForm({ status: 'resolved', resolution_notes: t.resolution_notes || '' });
                              scrollToTopIfNeeded();
                            }}
                          >
                            Resolve
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Layout>
  );
}
