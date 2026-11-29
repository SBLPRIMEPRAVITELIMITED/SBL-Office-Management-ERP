import { Router } from 'express';
import { getDb, withTransaction } from '../db/client.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { logAudit } from '../services/auditLogger.js';
import { hashPassword } from '../utils/crypto.js';

const router = Router();
router.use(authenticate, requireRole('ceo'));

function slugify(text) {
  return String(text || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

router.get('/dashboard', async (req, res, next) => {
  try {
    const db = await getDb();
    const todayPrefix = new Date().toISOString().slice(0, 10);

    const [
      totalLeadsRow,
      todayLeadsRow,
      sourceRows,
      interestedRow,
      devRow,
      wonRow,
      lostRow,
      expectedRevRow,
      confirmedRevRow,
      spendRow,
      divisionBreakdown,
      recentProjects,
    ] = await Promise.all([
      db.queryOne('SELECT COUNT(*) AS cnt FROM leads'),
      db.queryOne('SELECT COUNT(*) AS cnt FROM leads WHERE enquired_at LIKE ?', [`${todayPrefix}%`]),
      db.query('SELECT ls.code, COUNT(*) AS total FROM leads l INNER JOIN lead_sources ls ON ls.id = l.lead_source_id GROUP BY ls.code'),
      db.queryOne("SELECT COUNT(*) AS cnt FROM leads WHERE lead_status IN ('interested','highly_interested','developer_discussion_requested','proposal_sent','negotiation','project_won')"),
      db.queryOne('SELECT COUNT(*) AS cnt FROM it_projects'),
      db.queryOne('SELECT COUNT(*) AS cnt FROM projects'),
      db.queryOne("SELECT COUNT(*) AS cnt FROM leads WHERE lead_status = 'project_lost'"),
      db.queryOne("SELECT COALESCE(SUM(expected_budget_amount), 0) AS total FROM leads WHERE lead_status NOT IN ('not_interested','do_not_contact','project_lost')"),
      db.queryOne('SELECT COALESCE(SUM(confirmed_amount), 0) AS total FROM projects'),
      db.queryOne('SELECT COALESCE(SUM(spend), 0) AS total FROM campaigns'),
      db.query(
        `SELECT bd.id, bd.name, COUNT(l.id) AS leads_count, COALESCE(SUM(l.expected_budget_amount), 0) AS expected_sum
         FROM business_divisions bd
         LEFT JOIN leads l ON l.business_division_id = bd.id
         GROUP BY bd.id, bd.name ORDER BY bd.sort_order ASC`
      ),
      db.query(
        `SELECT p.*, l.customer_name, d.name AS division_name, su.name AS sales_exec_name, du.name AS developer_name
         FROM projects p
         LEFT JOIN leads l ON l.id = p.lead_id
         LEFT JOIN business_divisions d ON d.id = p.business_division_id
         LEFT JOIN users su ON su.id = p.sales_executive_id
         LEFT JOIN users du ON du.id = p.developer_id
         ORDER BY p.confirmed_at DESC LIMIT 8`
      ),
    ]);

    const src = Object.fromEntries(sourceRows.map((r) => [r.code, Number(r.total)]));
    const totalLeads = Number(totalLeadsRow.cnt);
    const won = Number(wonRow.cnt);

    res.json({
      stats: {
        total_leads: totalLeads,
        today_leads: Number(todayLeadsRow.cnt),
        whatsapp_leads: src.whatsapp || 0,
        facebook_leads: src.facebook_lead_ad || 0,
        instagram_leads: src.instagram_lead_ad || 0,
        google_leads: src.google_ads || 0,
        website_leads: src.website_form || 0,
        interested_leads: Number(interestedRow.cnt),
        confirmed_to_dev: Number(devRow.cnt),
        dev_discussion_requests: Number(devRow.cnt),
        projects_won: won,
        projects_lost: Number(lostRow.cnt),
        expected_revenue: Number(expectedRevRow.total),
        confirmed_revenue: Number(confirmedRevRow.total),
        marketing_expenses: Number(spendRow.total),
        conversion_rate: totalLeads > 0 ? Number(((won / totalLeads) * 100).toFixed(2)) : 0,
      },
      division_breakdown: divisionBreakdown,
      recent_projects: recentProjects,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/divisions', async (req, res, next) => {
  try {
    const db = await getDb();
    const divisions = await db.query('SELECT * FROM business_divisions ORDER BY sort_order ASC');
    const models = await db.query('SELECT * FROM business_models ORDER BY sort_order ASC');
    const grouped = divisions.map((d) => ({
      ...d,
      models: models.filter((m) => Number(m.business_division_id) === Number(d.id)),
    }));
    res.json({ divisions: grouped });
  } catch (err) {
    next(err);
  }
});

router.post('/divisions', async (req, res, next) => {
  try {
    const db = await getDb();
    const { name, code, description, default_sla_minutes, requires_developer_option, budget_ranges_text } = req.body || {};
    if (!name || !code) return res.status(422).json({ error: 'Name and code are required.' });

    const normCode = String(code).toUpperCase().replace(/[^A-Z0-9]+/g, '_');
    const ranges = String(budget_ranges_text || '')
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);

    const ins = await db.execute(
      `INSERT INTO business_divisions
       (code, name, slug, description, requires_developer_option, default_sla_minutes, budget_ranges_json, i18n_labels_json, sort_order, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 99, 1)`,
      [
        normCode,
        name,
        slugify(name),
        description || null,
        requires_developer_option ? 1 : 0,
        Number(default_sla_minutes || 10),
        JSON.stringify(ranges.length ? ranges : ['₹25,000 - ₹1,00,000', '₹1,00,000+']),
        JSON.stringify({ en: name, te: name, hi: name }),
      ]
    );
    const division = await db.queryOne('SELECT * FROM business_divisions WHERE id = ?', [ins.insertId]);
    await logAudit({ userId: req.user.id, action: 'division.created', auditableType: 'BusinessDivision', auditableId: division.id, newValues: division, req });
    res.status(201).json({ division });
  } catch (err) {
    next(err);
  }
});

router.post('/divisions/:id/toggle', async (req, res, next) => {
  try {
    const db = await getDb();
    const div = await db.queryOne('SELECT * FROM business_divisions WHERE id = ?', [req.params.id]);
    if (!div) return res.status(404).json({ error: 'Division not found.' });
    const nextVal = div.is_active ? 0 : 1;
    await db.execute('UPDATE business_divisions SET is_active = ? WHERE id = ?', [nextVal, div.id]);
    await logAudit({ userId: req.user.id, action: 'division.toggled', auditableType: 'BusinessDivision', auditableId: div.id, oldValues: { is_active: div.is_active }, newValues: { is_active: nextVal }, req });
    res.json({ is_active: Boolean(nextVal) });
  } catch (err) {
    next(err);
  }
});

router.put('/divisions/:id', async (req, res, next) => {
  try {
    const db = await getDb();
    const div = await db.queryOne('SELECT * FROM business_divisions WHERE id = ?', [req.params.id]);
    if (!div) return res.status(404).json({ error: 'Division not found.' });

    const { name, description, default_sla_minutes, requires_developer_option, budget_ranges_text } = req.body || {};
    const ranges = typeof budget_ranges_text === 'string'
      ? budget_ranges_text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
      : null;

    await db.execute(
      `UPDATE business_divisions SET
         name = COALESCE(?, name),
         description = COALESCE(?, description),
         default_sla_minutes = COALESCE(?, default_sla_minutes),
         requires_developer_option = ?,
         budget_ranges_json = COALESCE(?, budget_ranges_json)
       WHERE id = ?`,
      [
        name || null,
        description ?? null,
        default_sla_minutes ? Number(default_sla_minutes) : null,
        requires_developer_option === undefined ? div.requires_developer_option : (requires_developer_option ? 1 : 0),
        ranges && ranges.length ? JSON.stringify(ranges) : null,
        div.id,
      ]
    );
    const updated = await db.queryOne('SELECT * FROM business_divisions WHERE id = ?', [div.id]);
    await logAudit({ userId: req.user.id, action: 'division.updated', auditableType: 'BusinessDivision', auditableId: div.id, oldValues: div, newValues: updated, req });
    res.json({ division: updated });
  } catch (err) {
    next(err);
  }
});

router.post('/business-models/:id/toggle', async (req, res, next) => {
  try {
    const db = await getDb();
    const model = await db.queryOne('SELECT * FROM business_models WHERE id = ?', [req.params.id]);
    if (!model) return res.status(404).json({ error: 'Model not found.' });
    const nextVal = model.is_active ? 0 : 1;
    await db.execute('UPDATE business_models SET is_active = ? WHERE id = ?', [nextVal, model.id]);
    await logAudit({ userId: req.user.id, action: 'business_model.toggled', auditableType: 'BusinessModel', auditableId: model.id, newValues: { is_active: nextVal }, req });
    res.json({ is_active: Boolean(nextVal) });
  } catch (err) {
    next(err);
  }
});

router.post('/business-models', async (req, res, next) => {
  try {
    const db = await getDb();
    const { business_division_id, name, description } = req.body || {};
    if (!business_division_id || !name) return res.status(422).json({ error: 'business_division_id and name are required.' });
    const ins = await db.execute(
      `INSERT INTO business_models (business_division_id, code, name, slug, description, i18n_labels_json, sort_order, is_active)
       VALUES (?, ?, ?, ?, ?, ?, 99, 1)`,
      [business_division_id, slugify(name).toUpperCase().replace(/-/g, '_'), name, slugify(name), description || null, JSON.stringify({ en: name, te: name, hi: name })]
    );
    const model = await db.queryOne('SELECT * FROM business_models WHERE id = ?', [ins.insertId]);
    await logAudit({ userId: req.user.id, action: 'business_model.created', auditableType: 'BusinessModel', auditableId: model.id, newValues: model, req });
    res.status(201).json({ model });
  } catch (err) {
    next(err);
  }
});

router.get('/employees', async (req, res, next) => {
  try {
    const db = await getDb();
    const [users, roles, divisions] = await Promise.all([
      db.query(
        `SELECT u.id, u.name, u.email, u.phone, u.is_active, e.employee_code, e.department, e.designation,
                r.slug AS role_slug, r.name AS role_name
         FROM users u
         LEFT JOIN employees e ON e.user_id = u.id
         LEFT JOIN role_user ru ON ru.user_id = u.id
         LEFT JOIN roles r ON r.id = ru.role_id
         ORDER BY u.id ASC`
      ),
      db.query('SELECT * FROM roles ORDER BY id ASC'),
      db.query('SELECT id, name FROM business_divisions WHERE is_active = 1 ORDER BY sort_order ASC'),
    ]);
    res.json({ users, roles, divisions });
  } catch (err) {
    next(err);
  }
});

router.post('/employees', async (req, res, next) => {
  try {
    const { name, email, phone, password, role_slug, department, designation, primary_division_id, is_available_for_calls, is_available_for_dev } = req.body || {};
    if (!name || !email || !password || !role_slug || !department || !designation) {
      return res.status(422).json({ error: 'All required employee fields must be provided.' });
    }
    const passwordHash = await hashPassword(password);
    const userId = await withTransaction(async (tx) => {
      const role = await tx.queryOne('SELECT id FROM roles WHERE slug = ?', [role_slug]);
      if (!role) throw new Error('Invalid role slug');

      const uRes = await tx.execute(
        'INSERT INTO users (name, email, phone, password_hash, is_active) VALUES (?, ?, ?, ?, 1)',
        [name, email, phone || null, passwordHash]
      );
      await tx.execute('INSERT INTO role_user (role_id, user_id) VALUES (?, ?)', [role.id, uRes.insertId]);
      await tx.execute(
        `INSERT INTO employees (user_id, employee_code, department, designation, primary_division_id, is_available_for_calls, is_available_for_dev)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [uRes.insertId, `ZIP-EMP-${String(uRes.insertId).padStart(3, '0')}`, department, designation, primary_division_id || null, is_available_for_calls ? 1 : 0, is_available_for_dev ? 1 : 0]
      );
      return uRes.insertId;
    });

    await logAudit({ userId: req.user.id, action: 'employee.created', auditableType: 'User', auditableId: userId, newValues: { email, role_slug }, req });
    res.status(201).json({ user_id: userId });
  } catch (err) {
    next(err);
  }
});

router.post('/employees/:id/toggle', async (req, res, next) => {
  try {
    const db = await getDb();
    const target = await db.queryOne('SELECT * FROM users WHERE id = ?', [req.params.id]);
    if (!target) return res.status(404).json({ error: 'Employee not found.' });
    const nextVal = target.is_active ? 0 : 1;
    await db.execute('UPDATE users SET is_active = ? WHERE id = ?', [nextVal, target.id]);
    await logAudit({ userId: req.user.id, action: 'employee.toggled', auditableType: 'User', auditableId: target.id, newValues: { is_active: nextVal }, req });
    res.json({ is_active: Boolean(nextVal) });
  } catch (err) {
    next(err);
  }
});

router.put('/divisions/:id', async (req, res, next) => {
  try {
    const db = await getDb();
    const div = await db.queryOne('SELECT * FROM business_divisions WHERE id = ?', [req.params.id]);
    if (!div) return res.status(404).json({ error: 'Division not found.' });

    const { name, description, default_sla_minutes, requires_developer_option, budget_ranges_text } = req.body || {};
    const ranges = typeof budget_ranges_text === 'string'
      ? budget_ranges_text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
      : null;

    await db.execute(
      `UPDATE business_divisions SET
         name = COALESCE(?, name),
         description = COALESCE(?, description),
         default_sla_minutes = COALESCE(?, default_sla_minutes),
         requires_developer_option = ?,
         budget_ranges_json = COALESCE(?, budget_ranges_json)
       WHERE id = ?`,
      [
        name || null,
        description ?? null,
        default_sla_minutes ? Number(default_sla_minutes) : null,
        requires_developer_option === undefined ? div.requires_developer_option : (requires_developer_option ? 1 : 0),
        ranges && ranges.length ? JSON.stringify(ranges) : null,
        div.id,
      ]
    );
    const updated = await db.queryOne('SELECT * FROM business_divisions WHERE id = ?', [div.id]);
    await logAudit({ userId: req.user.id, action: 'division.updated', auditableType: 'BusinessDivision', auditableId: div.id, oldValues: div, newValues: updated, req });
    res.json({ division: updated });
  } catch (err) {
    next(err);
  }
});

router.post('/business-models/:id/toggle', async (req, res, next) => {
  try {
    const db = await getDb();
    const model = await db.queryOne('SELECT * FROM business_models WHERE id = ?', [req.params.id]);
    if (!model) return res.status(404).json({ error: 'Model not found.' });
    const nextVal = model.is_active ? 0 : 1;
    await db.execute('UPDATE business_models SET is_active = ? WHERE id = ?', [nextVal, model.id]);
    await logAudit({ userId: req.user.id, action: 'business_model.toggled', auditableType: 'BusinessModel', auditableId: model.id, newValues: { is_active: nextVal }, req });
    res.json({ is_active: Boolean(nextVal) });
  } catch (err) {
    next(err);
  }
});

router.get('/audit-logs', async (req, res, next) => {
  try {
    const db = await getDb();
    const logs = await db.query(
      `SELECT al.*, u.name AS user_name FROM audit_logs al
       LEFT JOIN users u ON u.id = al.user_id
       ORDER BY al.id DESC LIMIT 100`
    );
    res.json({ logs });
  } catch (err) {
    next(err);
  }
});

export default router;
