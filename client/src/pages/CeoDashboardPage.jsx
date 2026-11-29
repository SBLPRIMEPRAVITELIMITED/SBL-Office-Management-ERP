import React, { useEffect, useRef, useState } from 'react';
import Chart from 'chart.js/auto';
import { apiFetch, formatInr } from '../api/client.js';
import Layout from '../components/Layout.jsx';

export default function CeoDashboardPage() {
  const [data, setData] = useState({ stats: {}, division_breakdown: [], recent_projects: [] });
  const channelRef = useRef(null);
  const divisionRef = useRef(null);

  useEffect(() => {
    apiFetch('/ceo/dashboard').then(setData).catch(() => {});
  }, []);

  useEffect(() => {
    if (!channelRef.current || !divisionRef.current) return;
    const s = data.stats || {};
    const c1 = new Chart(channelRef.current, {
      type: 'doughnut',
      data: {
        labels: ['WhatsApp', 'Facebook', 'Instagram', 'Google Ads', 'Website'],
        datasets: [{
          data: [s.whatsapp_leads || 0, s.facebook_leads || 0, s.instagram_leads || 0, s.google_leads || 0, s.website_leads || 0],
          backgroundColor: ['#198754', '#0d6efd', '#d63384', '#ffc107', '#6c757d'],
        }],
      },
    });
    const c2 = new Chart(divisionRef.current, {
      type: 'bar',
      data: {
        labels: (data.division_breakdown || []).map((d) => d.name),
        datasets: [{ label: 'Total Leads', data: (data.division_breakdown || []).map((d) => Number(d.leads_count || 0)), backgroundColor: '#0d6efd' }],
      },
    });
    return () => { c1.destroy(); c2.destroy(); };
  }, [data]);

  const s = data.stats || {};

  return (
    <Layout title="CEO Command Center — ZIPPY ENTERPRISES PRIVATE LIMITED">
      <div className="row g-3 mb-4">
        <div className="col-6 col-md-4 col-xl-2"><div className="zippy-card bg-body p-3"><div className="small text-secondary">Total Leads</div><div className="fs-4 fw-bold">{s.total_leads || 0}</div></div></div>
        <div className="col-6 col-md-4 col-xl-2"><div className="zippy-card bg-body p-3"><div className="small text-secondary">Today Leads</div><div className="fs-4 fw-bold text-primary">{s.today_leads || 0}</div></div></div>
        <div className="col-6 col-md-4 col-xl-2"><div className="zippy-card bg-body p-3"><div className="small text-secondary">Interested Leads</div><div className="fs-4 fw-bold text-info">{s.interested_leads || 0}</div></div></div>
        <div className="col-6 col-md-4 col-xl-2"><div className="zippy-card bg-body p-3"><div className="small text-secondary">Confirmed to Dev</div><div className="fs-4 fw-bold text-warning">{s.confirmed_to_dev ?? s.dev_discussion_requests ?? 0}</div></div></div>
        <div className="col-6 col-md-4 col-xl-2"><div className="zippy-card bg-body p-3"><div className="small text-secondary">Won / Lost</div><div className="fs-4 fw-bold"><span className="text-success">{s.projects_won || 0}</span> / <span className="text-danger">{s.projects_lost || 0}</span></div></div></div>
        <div className="col-6 col-md-4 col-xl-2"><div className="zippy-card bg-body p-3"><div className="small text-secondary">Conversion Rate</div><div className="fs-4 fw-bold">{s.conversion_rate || 0}%</div></div></div>
      </div>

      <div className="row g-3 mb-4">
        <div className="col-md-4"><div className="zippy-card bg-body p-3"><div className="small text-secondary">Expected Pipeline Revenue</div><div className="fs-3 fw-bold text-primary">{formatInr(s.expected_revenue)}</div></div></div>
        <div className="col-md-4"><div className="zippy-card bg-body p-3 border-success"><div className="small text-secondary">Confirmed Sales Revenue</div><div className="fs-3 fw-bold text-success">{formatInr(s.confirmed_revenue)}</div></div></div>
        <div className="col-md-4"><div className="zippy-card bg-body p-3"><div className="small text-secondary">Total Marketing Spend</div><div className="fs-3 fw-bold text-warning">{formatInr(s.marketing_expenses)}</div></div></div>
      </div>

      <div className="row g-4 mb-4">
        <div className="col-lg-6"><div className="zippy-card bg-body p-4 h-100"><h6 className="fw-bold mb-3">Leads by Acquisition Channel</h6><canvas ref={channelRef} height="190" /></div></div>
        <div className="col-lg-6"><div className="zippy-card bg-body p-4 h-100"><h6 className="fw-bold mb-3">Service Pipeline Breakdown</h6><canvas ref={divisionRef} height="190" /></div></div>
      </div>

      <div className="zippy-card bg-body p-4">
        <h5 className="fw-bold mb-3">Recent Confirmed Projects</h5>
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead><tr><th>Code</th><th>Project Name</th><th>Division</th><th>Customer</th><th>Team</th><th>Confirmed Value</th></tr></thead>
            <tbody>
              {data.recent_projects.length === 0 ? (
                <tr><td colSpan={6} className="text-center text-secondary py-3">No confirmed projects yet.</td></tr>
              ) : (
                data.recent_projects.map((p) => (
                  <tr key={p.id}>
                    <td className="fw-bold">{p.project_code}</td><td>{p.project_name}</td><td>{p.division_name}</td><td>{p.customer_name}</td>
                    <td className="small">{p.sales_exec_name} / {p.developer_name || '-'}</td><td className="fw-bold text-success">{formatInr(p.confirmed_amount)}</td>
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
