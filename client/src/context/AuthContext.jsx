import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  apiFetch,
  clearApiCache,
  getCachedUserSnapshot,
  getStoredToken,
  setCachedUserSnapshot,
  setStoredToken,
} from '../api/client.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [initialBootUser] = useState(() => (getStoredToken() ? getCachedUserSnapshot() : null));
  const [user, setUser] = useState(initialBootUser);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(() => !initialBootUser);

  const applyUserState = useCallback((nextUser, nextNotifs = null) => {
    setUser(nextUser);
    setCachedUserSnapshot(nextUser);
    if (nextNotifs !== null) {
      setNotifications(nextNotifs);
    }
    document.documentElement.setAttribute('data-bs-theme', nextUser?.preferred_theme || 'light');
  }, []);

  const refreshMe = useCallback(async () => {
    try {
      const data = await apiFetch('/auth/me', { noCache: true });
      applyUserState(data.user, data.notifications || []);
    } catch (err) {
      if (err?.status === 401) {
        setStoredToken(null);
        clearApiCache();
        applyUserState(null, []);
      } else if (!getCachedUserSnapshot()) {
        applyUserState(null, []);
      }
    } finally {
      setLoading(false);
    }
  }, [applyUserState]);

  useEffect(() => {
    if (initialBootUser?.preferred_theme) {
      document.documentElement.setAttribute('data-bs-theme', initialBootUser.preferred_theme);
    }
    refreshMe();
  }, [initialBootUser, refreshMe]);

  const login = useCallback(
    async (email, password) => {
      clearApiCache();
      const data = await apiFetch('/auth/login', { method: 'POST', body: { email, password } });
      if (data.token) {
        setStoredToken(data.token);
      }
      applyUserState(data.user, data.notifications || []);
      setLoading(false);
      return data.user;
    },
    [applyUserState]
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session cleanly even if server already expired it
    } finally {
      setStoredToken(null);
      clearApiCache();
      applyUserState(null, []);
    }
  }, [applyUserState]);

  const toggleTheme = useCallback(async () => {
    const res = await apiFetch('/auth/theme/toggle', { method: 'POST' });
    setUser((prev) => {
      if (!prev) return prev;
      const next = { ...prev, preferred_theme: res.preferred_theme };
      setCachedUserSnapshot(next);
      return next;
    });
    document.documentElement.setAttribute('data-bs-theme', res.preferred_theme);
  }, []);

  const markRead = useCallback(async (id) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    await apiFetch(`/auth/notifications/${id}/read`, { method: 'POST' }).catch(() => {});
  }, []);

  const markAllRead = useCallback(async () => {
    setNotifications([]);
    await apiFetch('/auth/notifications/read-all', { method: 'POST' }).catch(() => {});
  }, []);

  const hasAnyRole = useCallback(
    (slugs) => {
      if (!user) return false;
      return Boolean(user.isCeo) || (user.roles || []).some((r) => slugs.includes(r.slug));
    },
    [user]
  );

  const contextValue = useMemo(
    () => ({ user, notifications, loading, login, logout, toggleTheme, markRead, markAllRead, refreshMe, hasAnyRole }),
    [user, notifications, loading, login, logout, toggleTheme, markRead, markAllRead, refreshMe, hasAnyRole]
  );

  return <AuthContext.Provider value={contextValue}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
