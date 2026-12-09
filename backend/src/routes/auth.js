import { Router } from 'express';
import { getDb } from '../db/client.js';
import { authenticate, invalidateAuthCache, loadUserWithRoles } from '../middleware/auth.js';
import { logAudit } from '../services/auditLogger.js';
import { nowSql, signJwt, verifyPassword } from '../utils/crypto.js';

const router = Router();

router.post('/login', async (req, res, next) => {
  try {
    const body = req.body || {};
    const identifier = body.username ?? body.email;
    const password = body.password;
    if (!identifier || !password) {
      return res.status(422).json({ error: 'Username and password are required.' });
    }

    const db = await getDb();
    const clean = String(identifier).trim().toLowerCase();
    const row = await db.queryOne(
      'SELECT * FROM users WHERE (LOWER(email) = ? OR LOWER(username) = ?) AND is_active = 1',
      [clean, clean]
    );
    if (!row || !(await verifyPassword(String(password), row.password_hash))) {
      return res.status(401).json({ error: 'Invalid credentials or inactive employee account.' });
    }

    await db.execute('UPDATE users SET last_login_at = ? WHERE id = ?', [nowSql(), row.id]);
    invalidateAuthCache(row.id);
    const [user, notifications] = await Promise.all([
      loadUserWithRoles(row.id, { bypassCache: true }),
      db.query('SELECT * FROM notifications WHERE user_id = ? AND read_at IS NULL ORDER BY id DESC LIMIT 10', [row.id]),
    ]);
    const token = signJwt({ sub: user.id, email: user.email });

    await logAudit({ userId: user.id, action: 'auth.login', auditableType: 'User', auditableId: user.id, req });

    const isHttps = Boolean(req.secure || req.headers['x-forwarded-proto'] === 'https');
    res.cookie('zippy_token', token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isHttps,
      maxAge: 365 * 24 * 60 * 60 * 1000,
    });

    res.json({ user, token, notifications });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', authenticate, async (req, res, next) => {
  try {
    invalidateAuthCache(req.user.id);
    await logAudit({ userId: req.user.id, action: 'auth.logout', auditableType: 'User', auditableId: req.user.id, req });
    const isHttps = Boolean(req.secure || req.headers['x-forwarded-proto'] === 'https');
    res.clearCookie('zippy_token', { httpOnly: true, sameSite: 'lax', secure: isHttps });
    res.json({ status: 'ok' });
  } catch (err) {
    next(err);
  }
});

router.get('/me', authenticate, async (req, res, next) => {
  try {
    const db = await getDb();
    const notifications = await db.query(
      'SELECT * FROM notifications WHERE user_id = ? AND read_at IS NULL ORDER BY id DESC LIMIT 10',
      [req.user.id]
    );
    res.json({ user: req.user, notifications });
  } catch (err) {
    next(err);
  }
});

router.post('/theme/toggle', authenticate, async (req, res, next) => {
  try {
    const db = await getDb();
    const nextTheme = req.user.preferred_theme === 'dark' ? 'light' : 'dark';
    await db.execute('UPDATE users SET preferred_theme = ? WHERE id = ?', [nextTheme, req.user.id]);
    invalidateAuthCache(req.user.id);
    res.json({ preferred_theme: nextTheme });
  } catch (err) {
    next(err);
  }
});

router.post('/notifications/:id/read', authenticate, async (req, res, next) => {
  try {
    const db = await getDb();
    await db.execute('UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ?', [nowSql(), req.params.id, req.user.id]);
    res.json({ status: 'ok' });
  } catch (err) {
    next(err);
  }
});

router.post('/notifications/read-all', authenticate, async (req, res, next) => {
  try {
    const db = await getDb();
    await db.execute('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL', [nowSql(), req.user.id]);
    res.json({ status: 'ok' });
  } catch (err) {
    next(err);
  }
});

export default router;
