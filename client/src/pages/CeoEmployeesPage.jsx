import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api/client.js';
import Layout from '../components/Layout.jsx';

export default function CeoEmployeesPage() {
  const [data, setData] = useState({ users: [], roles: [], divisions: [] });
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', role_slug: 'sales_telecaller', department: '', designation: '', primary_division_id: '', is_available_for_calls: false, is_available_for_dev: false });
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = () => apiFetch('/ceo/employees').then(setData).catch(() => {});
  useEffect(() => { load(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    setMsg(''); setErr('');
    try {
      await apiFetch('/ceo/employees', { method: 'POST', body: form });
      setMsg('Employee account created.');
      setForm({ name: '', email: '', phone: '', password: '', role_slug: 'sales_telecaller', department: '', designation: '', primary_division_id: '', is_available_for_calls: false, is_available_for_dev: false });
      await load();
    } catch (e2) { setErr(e2.message); }
  };

  const toggle = async (id) => {
    await apiFetch(`/ceo/employees/${id}/toggle`, { method: 'POST' });
    await load();
  };

  return (
    <Layout title="CEO Admin — Employees & Role Permissions" backTo="/ceo">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <Link to="/ceo" className="btn btn-sm btn-outline-secondary">
          <i className="bi bi-arrow-left me-1" /> Back to CEO Command Center
        </Link>
      </div>
      {msg && <div className="alert alert-success py-2">{msg}</div>}
      {err && <div className="alert alert-danger py-2">{err}</div>}
      <div className="row g-4">
        <div className="col-lg-4">
          <div className="zippy-card bg-body p-4">
            <h5 className="fw-bold mb-3">Add Employee Account</h5>
            <form onSubmit={submit} className="row g-2">
              <div className="col-12"><input className="form-control" placeholder="Full Name *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></div>
              <div className="col-12"><input type="email" className="form-control" placeholder="Work Email *" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></div>
              <div className="col-12"><input className="form-control" placeholder="Phone (+91...)" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
              <div className="col-12"><input type="password" className="form-control" placeholder="Initial Password *" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required /></div>
              <div className="col-12">
                <select className="form-select" value={form.role_slug} onChange={(e) => setForm({ ...form, role_slug: e.target.value })}>
                  {data.roles.map((r) => <option key={r.id} value={r.slug}>{r.name}</option>)}
                </select>
              </div>
              <div className="col-6"><input className="form-control" placeholder="Department *" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} required /></div>
              <div className="col-6"><input className="form-control" placeholder="Designation *" value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} required /></div>
              <div className="col-6 form-check ms-2"><input className="form-check-input" type="checkbox" checked={form.is_available_for_calls} onChange={(e) => setForm({ ...form, is_available_for_calls: e.target.checked })} id="cQ" /><label className="form-check-label small" htmlFor="cQ">Telecaller Queue</label></div>
              <div className="col-5 form-check"><input className="form-check-input" type="checkbox" checked={form.is_available_for_dev} onChange={(e) => setForm({ ...form, is_available_for_dev: e.target.checked })} id="dQ" /><label className="form-check-label small" htmlFor="dQ">Dev Queue</label></div>
              <div className="col-12 mt-2"><button className="btn btn-primary w-100" type="submit">Create Employee</button></div>
            </form>
          </div>
        </div>
        <div className="col-lg-8">
          <div className="zippy-card bg-body p-4">
            <h5 className="fw-bold mb-3">Company Staff Directory</h5>
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead><tr><th>Code</th><th>Employee</th><th>Role</th><th>Department</th><th>Status</th><th /></tr></thead>
                <tbody>
                  {data.users.map((u) => (
                    <tr key={u.id}>
                      <td><code>{u.employee_code || '-'}</code></td>
                      <td><div className="fw-semibold">{u.name}</div><div className="small text-secondary">{u.username ? <span><code>{u.username}</code> · </span> : null}{u.email}</div></td>
                      <td><span className="badge bg-primary-subtle text-primary">{u.role_name}</span></td>
                      <td className="small">{u.department} · {u.designation}</td>
                      <td><span className={`badge ${u.is_active ? 'bg-success-subtle text-success' : 'bg-danger-subtle text-danger'}`}>{u.is_active ? 'Active' : 'Disabled'}</span></td>
                      <td className="text-end">
                        <button className="btn btn-sm btn-outline-secondary" onClick={() => toggle(u.id)}>{u.is_active ? 'Disable' : 'Activate'}</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
