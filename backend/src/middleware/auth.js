import { env } from '../config/env.js';
import { getDb } from '../db/client.js';
import { verifyJwt } from '../utils/crypto.js';

const AUTH_CACHE_TTL_MS = 8000;
const authUserCache = new Map();

export function invalidateAuthCache(userId = null) {
  if (userId === null || userId === undefined) {
    authUserCache.clear();
    return;
  }
  authUserCache.delete(Number(userId));
}

export async function loadUserWithRoles(userId, { bypassCache = false } = {}) {
  const uid = Number(userId);
  const useCache = !bypassCache && env.nodeEnv !== 'test';
  if (useCache) {
    const hit = authUserCache.get(uid);
    if (hit && hit.expiresAt > Date.now()) {
      return hit.value;
    }
  }

  const db = await getDb();
  const [user, roles, employee] = await Promise.all([
    db.queryOne(
      'SELECT id, name, username, email, phone, is_active, preferred_theme, last_login_at FROM users WHERE id = ?',
      [uid]
    ),
    db.query(
      `SELECT r.id, r.slug, r.name, r.dashboard_route
       FROM roles r
       INNER JOIN role_user ru ON ru.role_id = r.id
       WHERE ru.user_id = ?`,
      [uid]
    ),
    db.queryOne('SELECT * FROM employees WHERE user_id = ?', [uid]),
  ]);

  if (!user || !user.is_active) {
    authUserCache.delete(uid);
    return null;
  }

  const hydrated = {
    ...user,
    is_active: Boolean(user.is_active),
    roles,
    primaryRole: roles[0] || null,
    employee,
    isCeo: roles.some((r) => r.slug === 'ceo'),
    hasAnyRole: (slugs) => roles.some((r) => r.slug === 'ceo' || slugs.includes(r.slug)),
  };

  if (useCache) {
    authUserCache.set(uid, { expiresAt: Date.now() + AUTH_CACHE_TTL_MS, value: hydrated });
  }
  return hydrated;
}

export async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    const token = req.cookies?.zippy_token || bearer;
    if (!token) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    const decoded = verifyJwt(token);
    const user = await loadUserWithRoles(decoded.sub);
    if (!user) {
      return res.status(401).json({ error: 'Invalid or inactive employee account.' });
    }
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: 'Session expired or invalid token.' });
  }
}

export function requireRole(...allowedSlugs) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (req.user.isCeo || req.user.hasAnyRole(allowedSlugs)) {
      return next();
    }
    return res.status(403).json({ error: 'You are not authorized to access this department module.' });
  };
}
