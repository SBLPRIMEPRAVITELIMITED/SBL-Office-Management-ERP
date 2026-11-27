import { getDb } from '../db/client.js';
import { verifyJwt } from '../utils/crypto.js';

export async function loadUserWithRoles(userId) {
  const db = await getDb();
  const user = await db.queryOne(
    'SELECT id, name, email, phone, is_active, preferred_theme, last_login_at FROM users WHERE id = ?',
    [userId]
  );
  if (!user || !user.is_active) return null;

  const roles = await db.query(
    `SELECT r.id, r.slug, r.name, r.dashboard_route
     FROM roles r
     INNER JOIN role_user ru ON ru.role_id = r.id
     WHERE ru.user_id = ?`,
    [user.id]
  );

  const employee = await db.queryOne(
    'SELECT * FROM employees WHERE user_id = ?',
    [user.id]
  );

  return {
    ...user,
    is_active: Boolean(user.is_active),
    roles,
    primaryRole: roles[0] || null,
    employee,
    isCeo: roles.some((r) => r.slug === 'ceo'),
    hasAnyRole: (slugs) => roles.some((r) => r.slug === 'ceo' || slugs.includes(r.slug)),
  };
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
