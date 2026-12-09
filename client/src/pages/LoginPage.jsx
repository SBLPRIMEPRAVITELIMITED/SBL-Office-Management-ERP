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
    <div className="zippy-login-shell">
      <div className="zippy-login-card bg-body p-4">
        <div className="text-center mb-3">
          <div className="zippy-login-brand-icon mb-2">
            <img src="/images/sbl-icon.svg" width="20" height="20" alt="SBL" />
          </div>
          <h1 className="zippy-login-title fw-semibold mb-1">SBL Office Management</h1>
          <p className="zippy-login-subtitle text-secondary mb-0">
            Employee &amp; Management Portal
          </p>
        </div>

        {error && (
          <div className="alert alert-danger py-2 px-2 mb-3 d-flex align-items-center gap-2" style={{ fontSize: '0.73rem' }}>
            <i className="bi bi-exclamation-circle-fill flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="mb-2 pb-1">
            <label htmlFor="login-username" className="form-label zippy-login-label text-secondary">
              Username
            </label>
            <div className="input-group input-group-sm">
              <span className="input-group-text bg-body-tertiary text-secondary">
                <i className="bi bi-person" />
              </span>
              <input
                id="login-username"
                type="text"
                className="form-control zippy-login-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Username or email"
                autoComplete="username"
                required
                autoFocus
              />
            </div>
          </div>

          <div className="mb-3">
            <label htmlFor="login-password" className="form-label zippy-login-label text-secondary">
              Password
            </label>
            <div className="input-group input-group-sm">
              <span className="input-group-text bg-body-tertiary text-secondary">
                <i className="bi bi-lock" />
              </span>
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                className="form-control zippy-login-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                className="btn btn-outline-secondary zippy-login-input"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                <i className={`bi ${showPassword ? 'bi-eye-slash' : 'bi-eye'}`} />
              </button>
            </div>
          </div>

          <button type="submit" disabled={busy} className="btn btn-primary btn-sm w-100 fw-semibold py-2 zippy-login-btn">
            {busy ? (
              <>
                <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true" />
                Signing In...
              </>
            ) : (
              <>
                <i className="bi bi-box-arrow-in-right me-1" /> Sign In
              </>
            )}
          </button>
        </form>

        <div className="zippy-login-footer text-center text-secondary mt-3 pt-2 border-top">
          <i className="bi bi-shield-check me-1 text-primary" />
          SBL Office Portal · Encrypted Session
        </div>

        {import.meta.env.DEV && (
          <div className="mt-3 pt-2 border-top">
            <div className="text-secondary fw-semibold mb-1" style={{ fontSize: '0.7rem' }}>
              Seeded Staff Accounts (DEV):
            </div>
            <div className="row g-1 text-secondary" style={{ fontSize: '0.7rem' }}>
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
  );
}
