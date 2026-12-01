import { Router } from 'express';
import { getDb, withTransaction } from '../db/client.js';
import { authenticate, invalidateAuthCache, requireRole } from '../middleware/auth.js';
import { logAudit, notifyRole } from '../services/auditLogger.js';
import { hashPassword } from '../utils/crypto.js';
import { getDsaAppUrl } from '../services/dsaLoanService.js';
import { enrichMaintenanceComputedFields, nowSql } from '../utils/trackAccess.js';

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
      interestedLeadsList,
      allItProjects,
      allSalesProjects,
      lostRow,
      expectedRevRow,
      spendRow,
      collectedPaymentsRow,
      officeExpensesRow,
      divisionBreakdown,
      startupProductsAll,
      startupSalesRow,
      startupConfirmedClients,
      dsaLoanCasesAll,
    ] = await Promise.all([
      db.queryOne('SELECT COUNT(*) AS cnt FROM leads'),
      db.queryOne('SELECT COUNT(*) AS cnt FROM leads WHERE enquired_at LIKE ?', [`${todayPrefix}%`]),
      db.query('SELECT ls.code, COUNT(*) AS total FROM leads l INNER JOIN lead_sources ls ON ls.id = l.lead_source_id GROUP BY ls.code'),
      db.query(
        `SELECT l.*, d.name AS division_name, m.name AS model_name,
                ls.name AS source_name, c.name AS campaign_name,
                tu.name AS telecaller_name, su.name AS sales_exec_name,
                COALESCE(p.service_track, ip.service_track, l.service_track) AS resolved_service_track
         FROM leads l
         LEFT JOIN business_divisions d ON d.id = l.business_division_id
         LEFT JOIN business_models m ON m.id = l.business_model_id
         LEFT JOIN lead_sources ls ON ls.id = l.lead_source_id
         LEFT JOIN campaigns c ON c.id = l.campaign_id
         LEFT JOIN users tu ON tu.id = l.assigned_telecaller_id
         LEFT JOIN users su ON su.id = l.assigned_sales_exec_id
         LEFT JOIN projects p ON p.lead_id = l.id
         LEFT JOIN it_projects ip ON ip.linked_project_id = p.id
         WHERE l.lead_status IN ('interested','highly_interested','callback_required','developer_discussion_requested','developer_assigned','proposal_sent','negotiation')
         ORDER BY l.updated_at DESC, l.id DESC
         LIMIT 50`
      ),
      db.query(
        `SELECT ip.*,
                du.name AS developer_name,
                sp.id AS sales_project_id,
                sp.project_code AS sales_project_code,
                COALESCE(sp.confirmed_amount, ip.confirmed_amount, 0) AS deal_amount,
                COALESCE(sp.advance_payment_status, 'unpaid') AS payment_status,
                COALESCE(cu.name, su.name, c.name) AS sales_owner_name,
                bd.name AS division_name,
                COALESCE((SELECT SUM(pay.amount) FROM payments pay WHERE pay.project_id = sp.id AND pay.status = 'verified'), 0) AS paid_amount,
                (SELECT COUNT(*) FROM it_project_milestones ms WHERE ms.it_project_id = ip.id AND ms.status = 'done') AS milestones_done,
                (SELECT COUNT(*) FROM it_project_milestones ms WHERE ms.it_project_id = ip.id) AS milestones_total
         FROM it_projects ip
         LEFT JOIN users du ON du.id = ip.assigned_developer_id
         LEFT JOIN projects sp ON sp.id = ip.linked_project_id
         LEFT JOIN business_divisions bd ON bd.id = sp.business_division_id
         LEFT JOIN users cu ON cu.id = ip.confirmed_by_user_id
         LEFT JOIN users su ON su.id = sp.sales_executive_id
         LEFT JOIN users c ON c.id = ip.created_by_user_id
         ORDER BY ip.updated_at DESC, ip.id DESC`
      ),
      db.query(
        `SELECT p.*,
                l.customer_name, l.phone_e164,
                d.name AS division_name,
                su.name AS sales_exec_name,
                du.name AS developer_name,
                ip.id AS it_project_id,
                ip.project_code AS it_project_code,
                ip.business_name AS it_business_name,
                COALESCE(ip.service_track, p.service_track) AS resolved_service_track,
                ip.delivery_status AS it_delivery_status,
                ip.maintenance_plan AS it_maintenance_plan,
                ip.maintenance_status AS it_maintenance_status,
                idu.name AS assigned_dev_name,
                COALESCE((SELECT SUM(pay.amount) FROM payments pay WHERE pay.project_id = p.id AND pay.status = 'verified'), 0) AS paid_amount
         FROM projects p
         LEFT JOIN leads l ON l.id = p.lead_id
         LEFT JOIN business_divisions d ON d.id = p.business_division_id
         LEFT JOIN users su ON su.id = p.sales_executive_id
         LEFT JOIN users du ON du.id = p.developer_id
         LEFT JOIN it_projects ip ON ip.linked_project_id = p.id
         LEFT JOIN users idu ON idu.id = ip.assigned_developer_id
         ORDER BY p.confirmed_at DESC, p.id DESC`
      ),
      db.queryOne("SELECT COUNT(*) AS cnt FROM leads WHERE lead_status = 'project_lost'"),
      db.queryOne("SELECT COALESCE(SUM(expected_budget_amount), 0) AS total FROM leads WHERE lead_status NOT IN ('not_interested','do_not_contact','project_lost')"),
      db.queryOne('SELECT COALESCE(SUM(spend), 0) AS total FROM campaigns'),
      db.queryOne("SELECT COALESCE(SUM(amount), 0) AS total FROM payments WHERE status = 'verified'"),
      db.queryOne('SELECT COALESCE(SUM(amount), 0) AS total FROM office_expenses'),
      db.query(
        `SELECT bd.id, bd.name, COUNT(l.id) AS leads_count, COALESCE(SUM(l.expected_budget_amount), 0) AS expected_sum
         FROM business_divisions bd
         LEFT JOIN leads l ON l.business_division_id = bd.id
         GROUP BY bd.id, bd.name ORDER BY bd.sort_order ASC`
      ),
      db.query(
        `SELECT sp.*, ip.project_code AS it_project_code, ip.delivery_status AS it_delivery_status,
                ip.internal_expense_amount, ip.manager_expense_status, ip.ceo_review_status, ip.ceo_reviewed_at,
                du.name AS lead_developer_name,
                (SELECT COUNT(*) FROM startup_product_sales s WHERE s.startup_product_id = sp.id) AS sales_count,
                COALESCE((SELECT SUM(s.sale_amount) FROM startup_product_sales s WHERE s.startup_product_id = sp.id AND s.payment_status = 'paid'), 0) AS revenue_total
         FROM startup_products sp
         LEFT JOIN it_projects ip ON ip.id = sp.linked_it_project_id
         LEFT JOIN users du ON du.id = sp.lead_developer_id
         ORDER BY sp.updated_at DESC, sp.id DESC`
      ),
      db.queryOne("SELECT COALESCE(SUM(sale_amount), 0) AS total FROM startup_product_sales WHERE payment_status = 'paid'"),
      db.query(
        `SELECT s.*, sp.product_code, sp.product_name, sp.product_type, u.name AS sold_by_name
         FROM startup_product_sales s
         INNER JOIN startup_products sp ON sp.id = s.startup_product_id
         LEFT JOIN users u ON u.id = s.sold_by_user_id
         ORDER BY s.sold_at DESC, s.id DESC
         LIMIT 100`
      ),
      db.query(
        `SELECT d.*, cu.name AS confirmed_by_name, hu.name AS assigned_handler_name
         FROM dsa_loan_cases d
         LEFT JOIN users cu ON cu.id = d.confirmed_by_user_id
         LEFT JOIN users hu ON hu.id = d.assigned_handler_id
         ORDER BY d.updated_at DESC, d.id DESC
         LIMIT 150`
      ),
    ]);

    const src = Object.fromEntries(sourceRows.map((r) => [r.code, Number(r.total)]));
    const totalLeads = Number(totalLeadsRow.cnt);

    // Split custom client IT projects from Zippy Enterprises Private Limited internal startup builds
    const customItProjects = allItProjects.filter((r) => r.project_scope !== 'zippy_internal');
    const zippyInternalProjects = allItProjects
      .filter((r) => r.project_scope === 'zippy_internal')
      .map((r) => ({
        ...r,
        internal_expense_amount: r.internal_expense_amount !== null && r.internal_expense_amount !== undefined ? Number(r.internal_expense_amount) : 0,
      }));

    // Enrich IT projects
    const enrichedIt = customItProjects.map((r) => {
      const dealAmt = Number(r.deal_amount || 0);
      const paidAmt = Number(r.paid_amount || 0);
      return enrichMaintenanceComputedFields({
        ...r,
        deal_amount: dealAmt,
        paid_amount: paidAmt,
        balance_amount: Math.max(0, dealAmt - paidAmt),
      });
    });

    // Enrich Sales projects
    const enrichedSales = allSalesProjects.map((p) => {
      const dealAmt = Number(p.confirmed_amount || 0);
      const paidAmt = Number(p.paid_amount || 0);
      return {
        ...p,
        business_name: p.it_business_name || p.customer_name || p.project_name,
        confirmed_amount: dealAmt,
        paid_amount: paidAmt,
        balance_amount: Math.max(0, dealAmt - paidAmt),
      };
    });

    // Include unlinked IT projects in confirmed_clients_list so nothing created directly in Dev/Existing disappears
    const unlinkedItConfirmed = enrichedIt
      .filter((ip) => !ip.linked_project_id)
      .map((ip) => ({
        id: `it_${ip.id}`,
        project_code: ip.project_code,
        project_name: ip.project_title,
        business_name: ip.business_name || ip.client_name,
        customer_name: ip.business_name || ip.client_name,
        phone_e164: ip.client_phone,
        division_name: ip.division_name || 'IT Services',
        sales_exec_name: ip.sales_owner_name || 'Direct Entry',
        developer_name: ip.developer_name,
        assigned_dev_name: ip.developer_name,
        it_project_id: ip.id,
        it_project_code: ip.project_code,
        resolved_service_track: ip.service_track,
        it_delivery_status: ip.delivery_status,
        confirmed_amount: ip.deal_amount,
        paid_amount: ip.paid_amount,
        balance_amount: ip.balance_amount,
        advance_payment_status: ip.payment_status,
        confirmed_at: ip.confirmed_at || ip.created_at,
      }));

    const confirmedClientsList = [...enrichedSales, ...unlinkedItConfirmed];

    const developersPendingList = enrichedIt.filter((p) =>
      ['confirmed_pending_start', 'intake', 'in_development', 'testing_qa', 'client_review', 'on_hold'].includes(p.delivery_status)
    );

    const completedMaintenanceList = enrichedIt.filter((p) =>
      ['submitted_delivered', 'maintenance_active', 'completed'].includes(p.delivery_status) || Boolean(p.submitted_at)
    );

    // Manager Pending Money Deals: all confirmed deals whose payment isn't closed yet
    const managerPendingFromIt = enrichedIt
      .filter((p) => p.payment_status !== 'paid')
      .map((p) => ({
        kind: 'it',
        id: p.id,
        project_code: p.sales_project_code || p.project_code,
        it_project_code: p.project_code,
        business_name: p.business_name || p.client_name,
        customer_name: p.business_name || p.client_name,
        project_name: p.project_title,
        service_track: p.service_track,
        delivery_status: p.delivery_status,
        submitted_for_closure: ['submitted_delivered', 'maintenance_active', 'completed'].includes(p.delivery_status) || Boolean(p.submitted_at),
        deal_amount: p.deal_amount,
        paid_amount: p.paid_amount,
        balance_amount: p.balance_amount,
        payment_status: p.payment_status,
        sales_owner_name: p.sales_owner_name,
      }));

    const managerPendingFromNonIt = enrichedSales
      .filter((p) => !p.it_project_id && p.advance_payment_status !== 'paid')
      .map((p) => ({
        kind: 'non_it',
        id: p.id,
        project_code: p.project_code,
        it_project_code: null,
        business_name: p.business_name || p.customer_name || p.project_name,
        customer_name: p.customer_name || p.project_name,
        project_name: p.project_name,
        service_track: p.service_track || null,
        delivery_status: p.handover_status,
        submitted_for_closure: true,
        deal_amount: p.confirmed_amount,
        paid_amount: p.paid_amount,
        balance_amount: p.balance_amount,
        payment_status: p.advance_payment_status,
        sales_owner_name: p.sales_exec_name,
      }));

    const managerPendingDealsList = [...managerPendingFromIt, ...managerPendingFromNonIt].sort((a, b) => {
      if (a.submitted_for_closure !== b.submitted_for_closure) return a.submitted_for_closure ? -1 : 1;
      return b.balance_amount - a.balance_amount;
    });

    const wonCount = confirmedClientsList.length;
    const startupProductRevenue = Number(startupSalesRow?.total || 0);
    const dsaLoanConfirmedList = (dsaLoanCasesAll || []).filter((d) => Boolean(d.confirmed_by_sales));
    const dsaCommissionRevenue = dsaLoanConfirmedList
      .filter((d) => d.commission_status === 'received')
      .reduce((sum, d) => sum + Number(d.net_commission_amount ?? d.dsa_commission_amount ?? 0), 0);
    const totalConfirmedRevenue = confirmedClientsList.reduce((sum, p) => sum + Number(p.confirmed_amount || 0), 0);
    const totalCollectedRevenue = Number(collectedPaymentsRow?.total || 0) + startupProductRevenue + dsaCommissionRevenue;
    const totalOfficeExpenses = Number(officeExpensesRow?.total || 0);
    const managerPendingBalance = managerPendingDealsList.reduce((sum, d) => sum + Number(d.balance_amount || 0), 0);

    const dsaLoanOverviewStats = {
      confirmed_clients: dsaLoanConfirmedList.length,
      sanctioned: dsaLoanConfirmedList.filter((d) => d.case_status === 'sanctioned').length,
      disbursed: dsaLoanConfirmedList.filter((d) => ['disbursed', 'closed'].includes(d.case_status)).length,
      requested_volume: dsaLoanConfirmedList.reduce((sum, d) => sum + Number(d.requested_amount || 0), 0),
      disbursed_volume: dsaLoanConfirmedList.reduce((sum, d) => sum + Number(d.disbursed_amount || 0), 0),
      expected_commission: dsaLoanConfirmedList.reduce((sum, d) => sum + Number(d.net_commission_amount ?? d.dsa_commission_amount ?? 0), 0),
      received_commission: dsaCommissionRevenue,
    };

    const startupOverviewStats = {
      total_products: startupProductsAll.length,
      own_websites: startupProductsAll.filter((p) => p.product_type === 'company_website').length,
      awaiting_ceo_check: zippyInternalProjects.filter((p) => p.manager_expense_status === 'checked' && p.ceo_review_status !== 'approved').length,
      in_dev_or_manager: zippyInternalProjects.filter((p) => p.ceo_review_status !== 'approved').length,
      ceo_approved: zippyInternalProjects.filter((p) => p.ceo_review_status === 'approved').length,
      total_internal_expense: zippyInternalProjects.reduce((sum, p) => sum + Number(p.internal_expense_amount || 0), 0),
      confirmed_clients_count: (startupConfirmedClients || []).length,
      startup_sales_revenue: startupProductRevenue,
    };

    res.json({
      stats: {
        total_leads: totalLeads,
        today_leads: Number(todayLeadsRow.cnt),
        whatsapp_leads: src.whatsapp || 0,
        facebook_leads: src.facebook_lead_ad || 0,
        instagram_leads: src.instagram_lead_ad || 0,
        google_leads: src.google_ads || 0,
        website_leads: src.website_form || 0,
        interested_leads: interestedLeadsList.length,
        confirmed_clients: confirmedClientsList.length,
        confirmed_to_dev: enrichedIt.length,
        dev_discussion_requests: enrichedIt.length,
        developers_pending_projects: developersPendingList.length,
        developers_pending_web: developersPendingList.filter((p) => p.service_track === 'web_developer').length,
        developers_pending_app: developersPendingList.filter((p) => p.service_track === 'app_developer').length,
        developers_pending_ai: developersPendingList.filter((p) => p.service_track === 'ai_agent_developer').length,
        developers_pending_startup: developersPendingList.filter((p) => p.service_track === 'startup_product').length,
        manager_pending_deals_count: managerPendingDealsList.length,
        manager_pending_ready_to_close: managerPendingDealsList.filter((d) => d.submitted_for_closure).length,
        manager_pending_balance_amount: managerPendingBalance,
        completed_and_maintenance_count: completedMaintenanceList.length,
        startup_products_total: startupProductsAll.length,
        startup_products_selling: startupProductsAll.filter((p) => ['ready_to_sell', 'live_selling', 'scaling'].includes(p.stage)).length,
        startup_product_revenue: startupProductRevenue,
        startup_awaiting_ceo_check: startupOverviewStats.awaiting_ceo_check,
        startup_confirmed_clients_count: startupOverviewStats.confirmed_clients_count,
        dsa_loan_confirmed: dsaLoanOverviewStats.confirmed_clients,
        dsa_loan_disbursed: dsaLoanOverviewStats.disbursed,
        dsa_loan_commission_received: dsaCommissionRevenue,
        projects_won: wonCount,
        projects_lost: Number(lostRow.cnt),
        expected_revenue: Number(expectedRevRow.total),
        confirmed_revenue: totalConfirmedRevenue,
        collected_revenue: totalCollectedRevenue,
        office_expenses: totalOfficeExpenses,
        net_remaining_balance: totalCollectedRevenue - totalOfficeExpenses,
        marketing_expenses: Number(spendRow.total),
        conversion_rate: totalLeads > 0 ? Number(((wonCount / totalLeads) * 100).toFixed(2)) : 0,
      },
      division_breakdown: divisionBreakdown,
      recent_projects: confirmedClientsList.slice(0, 8),
      interested_leads_list: interestedLeadsList,
      confirmed_clients_list: confirmedClientsList,
      developers_pending_list: developersPendingList,
      manager_pending_deals_list: managerPendingDealsList,
      completed_maintenance_list: completedMaintenanceList,
      startup_overview: {
        stats: startupOverviewStats,
        products: startupProductsAll,
        internal_projects: zippyInternalProjects,
        confirmed_clients: startupConfirmedClients || [],
      },
      dsa_app_url: getDsaAppUrl(),
      dsa_loan_overview: {
        stats: dsaLoanOverviewStats,
        cases: dsaLoanConfirmedList,
      },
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
    invalidateAuthCache(target.id);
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

router.post('/startup-projects/:id/approve', async (req, res, next) => {
  try {
    const body = req.body || {};
    const result = await withTransaction(async (tx) => {
      const itProject = await tx.queryOne(
        "SELECT * FROM it_projects WHERE id = ? AND project_scope = 'zippy_internal'",
        [req.params.id]
      );
      if (!itProject) {
        const err = new Error('Zippy Enterprises internal startup project not found.');
        err.status = 404;
        throw err;
      }

      const now = nowSql();
      await tx.execute(
        `UPDATE it_projects
         SET ceo_review_status = 'approved',
             ceo_reviewed_at = ?,
             ceo_reviewed_by_user_id = ?,
             ceo_review_notes = ?,
             delivery_status = 'maintenance_active',
             maintenance_status = 'active',
             maintenance_plan = CASE WHEN maintenance_plan = 'none' THEN 'annual' ELSE maintenance_plan END,
             updated_at = ?
         WHERE id = ?`,
        [
          now,
          req.user.id,
          body.ceo_review_notes?.trim() || 'Approved by CEO — Maintenance Checking Active',
          now,
          itProject.id,
        ]
      );

      if (itProject.startup_product_id) {
        const sp = await tx.queryOne('SELECT * FROM startup_products WHERE id = ?', [itProject.startup_product_id]);
        if (sp) {
          const nextStage = ['idea', 'validation', 'mvp_building'].includes(sp.stage) ? 'ready_to_sell' : sp.stage;
          await tx.execute(
            `UPDATE startup_products
             SET stage = ?,
                 maintenance_check_enabled = 1,
                 launched_at = COALESCE(launched_at, ?),
                 updated_at = ?
             WHERE id = ?`,
            [nextStage, now, now, sp.id]
          );
          await tx.execute(
            `INSERT INTO startup_product_activities (startup_product_id, actor_user_id, activity_type, title, notes, created_at)
             VALUES (?, ?, 'ceo_approved', ?, ?, ?)`,
            [
              sp.id,
              req.user.id,
              `CEO Approved Build & Enabled Startup Maintenance Checking (${itProject.project_code})`,
              body.ceo_review_notes?.trim() || `Expense checked: ₹${Number(itProject.internal_expense_amount || 0).toLocaleString('en-IN')}`,
              now,
            ]
          );
        }
      }

      await notifyRole(
        'developer',
        {
          category: 'zippy_startup_ceo_approved',
          title: `CEO Approved Startup Project: ${itProject.project_title}`,
          message: `${itProject.project_code} approved by CEO — active for Startup Maintenance Checking & Developer Maintenance.`,
          actionUrl: '/existing-clients?tab=zippy_internal',
          meta: { it_project_id: itProject.id, startup_product_id: itProject.startup_product_id },
        },
        tx
      );
      await notifyRole(
        'digital_marketing_manager',
        {
          category: 'startup_product_ready_for_marketing',
          title: `Company Startup Product Approved by CEO: ${itProject.project_title}`,
          message: `Ready to launch Digital Marketing campaigns & capture buyer leads.`,
          actionUrl: '/marketing?track=startup_product',
          meta: { it_project_id: itProject.id, startup_product_id: itProject.startup_product_id },
        },
        tx
      );

      await logAudit({
        userId: req.user.id,
        action: 'ceo.startup_project_approved',
        auditableType: 'ItProject',
        auditableId: itProject.id,
        newValues: { project_code: itProject.project_code, ceo_review_status: 'approved' },
        req,
      });

      return tx.queryOne('SELECT * FROM it_projects WHERE id = ?', [itProject.id]);
    });

    res.json({
      project: result,
      message: `CEO approved ${result.project_code} — Maintenance Checking enabled & synced to Developer Maintenance.`,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
