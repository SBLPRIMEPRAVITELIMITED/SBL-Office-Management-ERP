import React, { createContext, useContext, useEffect, useState } from 'react';
import { apiFetch, setStoredToken } from '../api/client.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);

  const refreshMe = async () => {
    try {
      const data = await apiFetch('/auth/me');
      setUser(data.user);
      setNotifications(data.notifications || []);
      document.documentElement.setAttribute('data-bs-theme', data.user?.preferred_theme || 'light');
    } catch (err) {
      if (err?.status === 401) {
        setStoredToken(null);
      }
      setUser(null);
      setNotifications([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshMe();
  }, []);

  const login = async (email, password) => {
    const data = await apiFetch('/auth/login', { method: 'POST', body: { email, password } });
    if (data.token) {
      setStoredToken(data.token);
    }
    setUser(data.user);
    document.documentElement.setAttribute('data-bs-theme', data.user?.preferred_theme || 'light');
    await refreshMe();
    return data.user;
  };

  const logout = async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } finally {
      setStoredToken(null);
      setUser(null);
      setNotifications([]);
    }
  };

  const toggleTheme = async () => {
    const res = await apiFetch('/auth/theme/toggle', { method: 'POST' });
    setUser((prev) => (prev ? { ...prev, preferred_theme: res.preferred_theme } : prev));
    document.documentElement.setAttribute('data-bs-theme', res.preferred_theme);
  };

  const markRead = async (id) => {
    await apiFetch(`/auth/notifications/${id}/read`, { method: 'POST' });
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  };

  const hasAnyRole = (slugs) => {
    if (!user) return false;
    return user.isCeo || (user.roles || []).some((r) => slugs.includes(r.slug));
  };

  return (
    <AuthContext.Provider
      value={{ user, notifications, loading, login, logout, toggleTheme, markRead, refreshMe, hasAnyRole }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
