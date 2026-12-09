import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) {
    return <Navigate to="/home" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(email, password);
      navigate('/home');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container py-5">
      <div className="row justify-content-center align-items-center min-vh-100">
        <div className="col-md-6 col-lg-5">
          <div className="zippy-card bg-body p-4 p-md-5">
            <div className="text-center mb-4">
              <img src="/images/sbl-icon.svg" width="56" height="56" alt="SBL" className="mb-3" />
              <h4 className="fw-bold mb-1">SBL OFFICE MANAGEMENT SOFTWARE</h4>
              <p className="text-secondary small mb-0">Office Software Portal — Employees &amp; Management</p>
            </div>

            {error && <div className="alert alert-danger py-2 small">{error}</div>}

            <form onSubmit={handleSubmit}>
              <div className="mb-3">
                <label className="form-label fw-semibold">Username</label>
                <input
                  type="text"
                  className="form-control form-control-lg"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter username or email"
                  autoComplete="username"
                  required
                  autoFocus
                />
              </div>
              <div className="mb-4">
                <label className="form-label fw-semibold">Password</label>
                <div className="input-group input-group-lg">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    className="form-control"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    autoComplete="current-password"
                    required
                  />
                  <button
                    type="button"
                    className="btn btn-outline-secondary"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    <i className={`bi ${showPassword ? 'bi-eye-slash' : 'bi-eye'}`} />
                  </button>
                </div>
              </div>
              <button type="submit" disabled={busy} className="btn btn-primary btn-lg w-100 fw-semibold">
                <i className="bi bi-shield-lock me-1" /> {busy ? 'Signing In...' : 'Sign In to SBL Office Portal'}
              </button>
            </form>

            {import.meta.env.DEV && (
              <div className="mt-4 pt-3 border-top">
                <div className="small text-secondary fw-semibold mb-2">Seeded Staff Accounts (DEV):</div>
                <div className="row g-1 small text-secondary">
                  <div className="col-6"><code>ZippyEnterprises</code></div>
                  <div className="col-6"><code>marketing@zippyenterprises.in</code></div>
                  <div className="col-6"><code>telecaller@zippyenterprises.in</code></div>
                  <div className="col-6"><code>sales.exec@zippyenterprises.in</code></div>
                  <div className="col-6"><code>developer@zippyenterprises.in</code></div>
                  <div className="col-6"><code>finance@zippyenterprises.in</code></div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
