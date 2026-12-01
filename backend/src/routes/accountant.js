import { Router } from 'express';
import { getDb } from '../db/client.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { DSA_LOAN_TRACK, STARTUP_PRODUCT_TRACK, VALID_SERVICE_TRACKS, normalizeDateStr } from '../utils/trackAccess.js';

const router = Router();
router.use(authenticate, requireRole('accountant', 'finance_employee'));

const VALID_EXPENSE_GROUPS = ['salary', 'worker', 'office_rent', 'custom'];

router.get('/dashboard', async (req, res, next) => {
  try {
    const db = await getDb();
    const trackFilter = req.query.track ? String(req.query.track) : '';
    const expenseGroupFilter = req.query.expense_group ? String(req.query.expense_group) : '';
    const monthFilter = req.query.month ? String(req.query.month).trim() : '';

    const [closedDealsRaw, paymentsRaw, expensesRaw, staffUsers, productSalesRaw, dsaCommissionsRaw] = await Promise.all([
      db.query(
        `SELECT p.id, p.project_code, p.lead_id, p.project_name, p.confirmed_amount,
                p.advance_payment_status, p.handover_status, p.confirmed_at, p.handed_over_at,
                COALESCE(ip.service_track, p.service_track) AS resolved_service_track,
                ip.id AS it_project_id, ip.project_code AS it_project_code,
                ip.business_name, ip.client_name, ip.client_phone, ip.delivery_status,
                ip.maintenance_plan, ip.maintenance_status, ip.maintenance_amount,
                ip.maintenance_start_date, ip.maintenance_renewal_date,
                l.customer_name, d.name AS division_name,
                su.name AS sales_exec_name,
                COALESCE((SELECT SUM(pay.amount) FROM payments pay WHERE pay.project_id = p.id AND pay.status = 'verified'), 0) AS total_paid_amount,
                (SELECT MAX(pay.paid_at) FROM payments pay WHERE pay.project_id = p.id AND pay.status = 'verified') AS last_paid_at,
                (SELECT pay.payment_method FROM payments pay WHERE pay.project_id = p.id AND pay.status = 'verified' ORDER BY pay.paid_at DESC, pay.id DESC LIMIT 1) AS last_payment_method,
                (SELECT u2.name FROM payments pay LEFT JOIN users u2 ON u2.id = pay.recorded_by_user_id WHERE pay.project_id = p.id AND pay.status = 'verified' ORDER BY pay.paid_at DESC, pay.id DESC LIMIT 1) AS closed_by_name
         FROM projects p
         LEFT JOIN it_projects ip ON ip.linked_project_id = p.id
         LEFT JOIN leads l ON l.id = p.lead_id
         LEFT JOIN business_divisions d ON d.id = p.business_division_id
         LEFT JOIN users su ON su.id = p.sales_executive_id
         WHERE p.advance_payment_status = 'paid'
            OR EXISTS (SELECT 1 FROM payments pay WHERE pay.project_id = p.id AND pay.status = 'verified')
         ORDER BY p.handed_over_at DESC, p.confirmed_at DESC, p.id DESC`
      ),
      db.query(
        `SELECT pay.*, p.project_code, p.project_name,
                COALESCE(ip.service_track, p.service_track) AS resolved_service_track,
                COALESCE(ip.business_name, l.customer_name, p.project_name) AS client_display_name,
                u.name AS recorded_by_name
         FROM payments pay
         INNER JOIN projects p ON p.id = pay.project_id
         LEFT JOIN it_projects ip ON ip.linked_project_id = p.id
         LEFT JOIN leads l ON l.id = pay.lead_id
         LEFT JOIN users u ON u.id = pay.recorded_by_user_id
         WHERE pay.status = 'verified'
         ORDER BY pay.paid_at DESC, pay.id DESC`
      ),
      db.query(
        `SELECT oe.*,
                ru.name AS recipient_user_name,
                cu.name AS recorded_by_name
         FROM office_expenses oe
         LEFT JOIN users ru ON ru.id = oe.recipient_user_id
         LEFT JOIN users cu ON cu.id = oe.recorded_by_user_id
         ORDER BY oe.expense_date DESC, oe.id DESC`
      ),
      db.query(
        `SELECT u.id, u.name, u.email, e.designation, e.department,
                (SELECT r.name FROM role_user ru INNER JOIN roles r ON r.id = ru.role_id WHERE ru.user_id = u.id ORDER BY r.id ASC LIMIT 1) AS role_name,
                (SELECT r.slug FROM role_user ru INNER JOIN roles r ON r.id = ru.role_id WHERE ru.user_id = u.id ORDER BY r.id ASC LIMIT 1) AS role_slug
         FROM users u
         LEFT JOIN employees e ON e.user_id = u.id
         WHERE u.is_active = 1
         ORDER BY u.name ASC`
      ),
      db.query(
        `SELECT s.*, sp.product_name, sp.product_code, u.name AS sold_by_name
         FROM startup_product_sales s
         INNER JOIN startup_products sp ON sp.id = s.startup_product_id
         LEFT JOIN users u ON u.id = s.sold_by_user_id
         WHERE s.payment_status = 'paid' AND COALESCE(s.sale_amount, 0) > 0
         ORDER BY s.sold_at DESC, s.id DESC`
      ),
      db.query(
        `SELECT d.*, cu.name AS confirmed_by_name, hu.name AS handler_name
         FROM dsa_loan_cases d
         LEFT JOIN users cu ON cu.id = d.confirmed_by_user_id
         LEFT JOIN users hu ON hu.id = d.assigned_handler_id
         WHERE d.commission_status = 'received'
           AND COALESCE(d.net_commission_amount, d.dsa_commission_amount, 0) > 0
         ORDER BY d.commission_received_at DESC, d.id DESC`
      ),
    ]);

    const productDealItems = productSalesRaw.map((s) => {
      const amt = Number(s.sale_amount || 0);
      return {
        id: `prd_sale_${s.id}`,
        project_code: s.sale_code,
        project_name: `${s.product_name} (${String(s.plan_type || 'subscription').replace(/_/g, ' ').toUpperCase()})`,
        confirmed_amount: amt,
        total_paid_amount: amt,
        balance_amount: 0,
        advance_payment_status: 'paid',
        confirmed_at: s.sold_at,
        handed_over_at: s.sold_at,
        last_paid_at: s.sold_at,
        resolved_service_track: STARTUP_PRODUCT_TRACK,
        it_project_code: s.product_code,
        business_name: s.buyer_business || s.buyer_name,
        client_name: s.buyer_name,
        client_display_name: s.buyer_business || s.buyer_name,
        closed_by_name: s.sold_by_name || 'Zippy Sales',
        sales_exec_name: s.sold_by_name || 'Zippy Sales',
        maintenance_plan: 'none',
        maintenance_status: 'inactive',
        maintenance_amount: null,
      };
    });

    const productPaymentItems = productSalesRaw.map((s) => ({
      id: `prd_pay_${s.id}`,
      project_code: s.sale_code,
      project_name: `${s.product_name} (${s.product_code})`,
      resolved_service_track: STARTUP_PRODUCT_TRACK,
      client_display_name: s.buyer_business || s.buyer_name,
      payment_type: 'product_sale',
      amount: Number(s.sale_amount || 0),
      payment_method: s.payment_method || 'UPI / Razorpay',
      reference_number: s.reference_number || s.sale_code,
      paid_at: s.sold_at,
      recorded_by_name: s.sold_by_name || 'Zippy Sales',
    }));

    const dsaDealItems = dsaCommissionsRaw.map((d) => {
      const amt = Number(d.net_commission_amount ?? d.dsa_commission_amount ?? 0);
      const paidDate = d.commission_received_at || d.disbursed_at || d.updated_at || d.created_at;
      return {
        id: `dsa_deal_${d.id}`,
        project_code: d.case_code,
        project_name: `${String(d.loan_type || 'loan').replace(/_/g, ' ').toUpperCase()} Commission (${d.bank_nbfc_partner || 'Bank'})`,
        confirmed_amount: amt,
        total_paid_amount: amt,
        balance_amount: 0,
        advance_payment_status: 'paid',
        confirmed_at: d.confirmed_at || d.created_at,
        handed_over_at: d.disbursed_at || paidDate,
        last_paid_at: paidDate,
        resolved_service_track: DSA_LOAN_TRACK,
        it_project_code: d.lan_account_no || d.case_code,
        business_name: d.business_or_employer_name || d.customer_name,
        client_name: d.customer_name,
        client_display_name: d.customer_name,
        closed_by_name: d.handler_name || d.confirmed_by_name || 'Zippy DSA Team',
        sales_exec_name: d.confirmed_by_name || 'Zippy Sales',
        maintenance_plan: 'none',
        maintenance_status: 'inactive',
        maintenance_amount: null,
      };
    });

    const dsaPaymentItems = dsaCommissionsRaw.map((d) => {
      const amt = Number(d.net_commission_amount ?? d.dsa_commission_amount ?? 0);
      return {
        id: `dsa_pay_${d.id}`,
        project_code: d.case_code,
        project_name: `${String(d.loan_type || 'loan').replace(/_/g, ' ').toUpperCase()} (${d.bank_nbfc_partner || 'DSA Payout'})`,
        resolved_service_track: DSA_LOAN_TRACK,
        client_display_name: d.customer_name,
        payment_type: 'dsa_commission',
        amount: amt,
        payment_method: d.commission_payment_method || 'Bank Payout / NEFT',
        reference_number: d.commission_utr || d.case_code,
        paid_at: d.commission_received_at || d.updated_at,
        recorded_by_name: d.handler_name || d.confirmed_by_name || 'Zippy DSA Team',
      };
    });

    const allPayments = [...paymentsRaw, ...productPaymentItems, ...dsaPaymentItems].sort((a, b) =>
      String(b.paid_at || '').localeCompare(String(a.paid_at || ''))
    );

    const normalizedDeals = [
      ...closedDealsRaw.map((d) => ({
        ...d,
        confirmed_amount: Number(d.confirmed_amount || 0),
        total_paid_amount: Number(d.total_paid_amount || 0),
        balance_amount: Math.max(0, Number(d.confirmed_amount || 0) - Number(d.total_paid_amount || 0)),
        maintenance_amount: d.maintenance_amount !== null && d.maintenance_amount !== undefined ? Number(d.maintenance_amount) : null,
        client_display_name: d.business_name || d.client_name || d.customer_name || d.project_name,
      })),
      ...productDealItems,
      ...dsaDealItems,
    ].sort((a, b) =>
      String(b.last_paid_at || b.handed_over_at || b.confirmed_at || '').localeCompare(
        String(a.last_paid_at || a.handed_over_at || a.confirmed_at || '')
      )
    );

    const roleRevenueBreakdown = {
      all: normalizedDeals.reduce((sum, d) => sum + d.total_paid_amount, 0),
      web_developer: normalizedDeals
        .filter((d) => d.resolved_service_track === 'web_developer')
        .reduce((sum, d) => sum + d.total_paid_amount, 0),
      app_developer: normalizedDeals
        .filter((d) => d.resolved_service_track === 'app_developer')
        .reduce((sum, d) => sum + d.total_paid_amount, 0),
      ai_agent_developer: normalizedDeals
        .filter((d) => d.resolved_service_track === 'ai_agent_developer')
        .reduce((sum, d) => sum + d.total_paid_amount, 0),
      startup_product: normalizedDeals
        .filter((d) => d.resolved_service_track === STARTUP_PRODUCT_TRACK)
        .reduce((sum, d) => sum + d.total_paid_amount, 0),
      dsa_loan: normalizedDeals
        .filter((d) => d.resolved_service_track === DSA_LOAN_TRACK)
        .reduce((sum, d) => sum + d.total_paid_amount, 0),
      general: normalizedDeals
        .filter((d) => !VALID_SERVICE_TRACKS.includes(d.resolved_service_track))
        .reduce((sum, d) => sum + d.total_paid_amount, 0),
    };

    const roleDealCounts = {
      all: normalizedDeals.length,
      web_developer: normalizedDeals.filter((d) => d.resolved_service_track === 'web_developer').length,
      app_developer: normalizedDeals.filter((d) => d.resolved_service_track === 'app_developer').length,
      ai_agent_developer: normalizedDeals.filter((d) => d.resolved_service_track === 'ai_agent_developer').length,
      startup_product: normalizedDeals.filter((d) => d.resolved_service_track === STARTUP_PRODUCT_TRACK).length,
      dsa_loan: normalizedDeals.filter((d) => d.resolved_service_track === DSA_LOAN_TRACK).length,
      general: normalizedDeals.filter((d) => !VALID_SERVICE_TRACKS.includes(d.resolved_service_track)).length,
    };

    const filteredDeals = VALID_SERVICE_TRACKS.includes(trackFilter)
      ? normalizedDeals.filter((d) => d.resolved_service_track === trackFilter)
      : trackFilter === 'general'
        ? normalizedDeals.filter((d) => !VALID_SERVICE_TRACKS.includes(d.resolved_service_track))
        : normalizedDeals;

    const filteredPayments = VALID_SERVICE_TRACKS.includes(trackFilter)
      ? allPayments.filter((pay) => pay.resolved_service_track === trackFilter)
      : trackFilter === 'general'
        ? allPayments.filter((pay) => !VALID_SERVICE_TRACKS.includes(pay.resolved_service_track))
        : allPayments;

    const normalizedExpenses = expensesRaw.map((e) => ({
      ...e,
      amount: Number(e.amount || 0),
      expense_date: normalizeDateStr(e.expense_date) || String(e.expense_date || '').slice(0, 10),
    }));

    const filteredExpenses = normalizedExpenses.filter((e) => {
      if (expenseGroupFilter && VALID_EXPENSE_GROUPS.includes(expenseGroupFilter) && e.expense_group !== expenseGroupFilter) {
        return false;
      }
      if (monthFilter && e.expense_month !== monthFilter) {
        return false;
      }
      return true;
    });

    const salariesTotal = normalizedExpenses
      .filter((e) => e.expense_group === 'salary')
      .reduce((sum, e) => sum + e.amount, 0);
    const workersTotal = normalizedExpenses
      .filter((e) => e.expense_group === 'worker')
      .reduce((sum, e) => sum + e.amount, 0);
    const officeRentTotal = normalizedExpenses
      .filter((e) => e.expense_group === 'office_rent')
      .reduce((sum, e) => sum + e.amount, 0);
    const customExpensesTotal = normalizedExpenses
      .filter((e) => e.expense_group === 'custom')
      .reduce((sum, e) => sum + e.amount, 0);
    const totalOfficeExpenses = salariesTotal + workersTotal + officeRentTotal + customExpensesTotal;

    const totalClientRevenue = allPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const startupProductRevenue = productPaymentItems.reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const dsaCommissionRevenue = dsaPaymentItems.reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const maintenanceCollected = allPayments
      .filter((p) => p.payment_type === 'maintenance')
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const netRemainingBalance = totalClientRevenue - totalOfficeExpenses;

    // Department salary breakdown (Digital Marketing, Developers, Others)
    const isDigitalMarketingDept = (dept) => String(dept || '').toLowerCase().includes('marketing');
    const isDeveloperDept = (dept) => /(dev|web|app|ai agent|automation|engineer)/.test(String(dept || '').toLowerCase());

    const digitalMarketingSalaries = normalizedExpenses
      .filter((e) => e.expense_group === 'salary' && isDigitalMarketingDept(e.department_role))
      .reduce((sum, e) => sum + e.amount, 0);
    const developerSalaries = normalizedExpenses
      .filter((e) => e.expense_group === 'salary' && isDeveloperDept(e.department_role))
      .reduce((sum, e) => sum + e.amount, 0);
    const otherStaffSalaries = Math.max(0, salariesTotal - digitalMarketingSalaries - developerSalaries);

    // Monthly P&L rollup (Revenue vs Office Expenses vs Remaining)
    const monthMap = new Map();
    const ensureMonthBucket = (ym) => {
      if (!monthMap.has(ym)) {
        monthMap.set(ym, { month: ym, revenue: 0, expenses: 0, remaining: 0 });
      }
      return monthMap.get(ym);
    };
    for (const pay of allPayments) {
      const ym = String(pay.paid_at || '').slice(0, 7);
      if (ym.length === 7) ensureMonthBucket(ym).revenue += Number(pay.amount || 0);
    }
    for (const exp of normalizedExpenses) {
      const ym = exp.expense_month || String(exp.expense_date || '').slice(0, 7);
      if (ym.length === 7) ensureMonthBucket(ym).expenses += exp.amount;
    }
    const monthlyBreakdown = Array.from(monthMap.values())
      .map((b) => ({ ...b, remaining: b.revenue - b.expenses }))
      .sort((a, b) => b.month.localeCompare(a.month));

    res.json({
      clients_revenue: {
        deals: filteredDeals,
        payments: filteredPayments,
        role_revenue: roleRevenueBreakdown,
        role_counts: roleDealCounts,
      },
      office_expenses: {
        items: filteredExpenses,
        totals: {
          salaries: salariesTotal,
          digital_marketing_salaries: digitalMarketingSalaries,
          developer_salaries: developerSalaries,
          other_staff_salaries: otherStaffSalaries,
          workers: workersTotal,
          office_rent: officeRentTotal,
          custom: customExpensesTotal,
          total: totalOfficeExpenses,
        },
      },
      summary: {
        total_client_revenue: totalClientRevenue,
        startup_product_revenue: startupProductRevenue,
        dsa_commission_revenue: dsaCommissionRevenue,
        maintenance_collected: maintenanceCollected,
        total_office_expenses: totalOfficeExpenses,
        net_remaining_balance: netRemainingBalance,
        profit_margin_pct: totalClientRevenue > 0
          ? Number(((netRemainingBalance / totalClientRevenue) * 100).toFixed(1))
          : 0,
        closed_deals_count: normalizedDeals.filter((d) => d.advance_payment_status === 'paid').length,
        monthly_breakdown: monthlyBreakdown,
      },
      staff_users: staffUsers,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/expenses', async (req, res, next) => {
  try {
    const db = await getDb();
    const b = req.body || {};
    const expenseGroup = VALID_EXPENSE_GROUPS.includes(b.expense_group) ? b.expense_group : null;
    if (!expenseGroup) {
      return res.status(400).json({ error: 'expense_group must be salary, worker, office_rent, or custom.' });
    }

    const amount = Number(b.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: 'A positive expense amount is required.' });
    }

    let recipientUserId = b.recipient_user_id ? Number(b.recipient_user_id) : null;
    let recipientName = b.recipient_name?.trim() || null;
    let departmentRole = b.department_role?.trim() || null;

    if (recipientUserId) {
      const userRow = await db.queryOne(
        `SELECT u.id, u.name, e.department, e.designation,
                (SELECT r.name FROM role_user ru INNER JOIN roles r ON r.id = ru.role_id WHERE ru.user_id = u.id ORDER BY r.id ASC LIMIT 1) AS role_name
         FROM users u
         LEFT JOIN employees e ON e.user_id = u.id
         WHERE u.id = ?`,
        [recipientUserId]
      );
      if (userRow) {
        if (!recipientName) recipientName = userRow.name;
        if (!departmentRole) departmentRole = userRow.role_name || userRow.department || userRow.designation || null;
      } else {
        recipientUserId = null;
      }
    }

    const defaultCategoryLabels = {
      salary: 'Staff Salary',
      worker: 'Worker Wages',
      office_rent: 'Office Rent & Utilities',
      custom: 'Office Expense',
    };
    const categoryLabel = String(b.category_label || defaultCategoryLabels[expenseGroup]).trim();
    if (!categoryLabel) {
      return res.status(400).json({ error: 'Expense category / label is required.' });
    }

    const today = new Date().toISOString().slice(0, 10);
    const expenseDate = normalizeDateStr(b.expense_date) || today;
    const expenseMonth = b.expense_month?.trim() || expenseDate.slice(0, 7);

    const ins = await db.execute(
      `INSERT INTO office_expenses
       (expense_group, category_label, department_role, recipient_user_id, recipient_name,
        expense_month, amount, expense_date, payment_method, reference_number, notes, recorded_by_user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        expenseGroup,
        categoryLabel,
        departmentRole,
        recipientUserId,
        recipientName,
        expenseMonth,
        amount,
        expenseDate,
        b.payment_method?.trim() || 'Bank Transfer',
        b.reference_number?.trim() || null,
        b.notes?.trim() || null,
        req.user.id,
      ]
    );

    const created = await db.queryOne(
      `SELECT oe.*, ru.name AS recipient_user_name, cu.name AS recorded_by_name
       FROM office_expenses oe
       LEFT JOIN users ru ON ru.id = oe.recipient_user_id
       LEFT JOIN users cu ON cu.id = oe.recorded_by_user_id
       WHERE oe.id = ?`,
      [ins.insertId]
    );

    await db.execute(
      `INSERT INTO audit_logs (user_id, action, auditable_type, auditable_id, new_values_json)
       VALUES (?, 'accountant.expense_added', 'office_expense', ?, ?)`,
      [
        req.user.id,
        created.id,
        JSON.stringify({ expense_group: expenseGroup, category_label: categoryLabel, amount, recipient_name: recipientName }),
      ]
    );

    res.status(201).json({ expense: created });
  } catch (err) {
    next(err);
  }
});

router.delete('/expenses/:id', async (req, res, next) => {
  try {
    const db = await getDb();
    const existing = await db.queryOne('SELECT * FROM office_expenses WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Expense entry not found.' });

    await db.execute('DELETE FROM office_expenses WHERE id = ?', [existing.id]);
    await db.execute(
      `INSERT INTO audit_logs (user_id, action, auditable_type, auditable_id, old_values_json)
       VALUES (?, 'accountant.expense_deleted', 'office_expense', ?, ?)`,
      [req.user.id, existing.id, JSON.stringify({ category_label: existing.category_label, amount: existing.amount })]
    );
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
