import { Router } from 'express';
import { getDb, withTransaction } from '../db/client.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { logAudit, notifyRole, notifyUser } from '../services/auditLogger.js';
import {
  VALID_SALE_PAYMENT_STATUSES,
  createStartupProductSale,
  generateStartupCode,
  recordStartupProductActivity,
  sendStartupProductToZippyDev,
} from '../services/startupProductService.js';
import { createMaintenanceLogEntry, nowSql, parseNullableNumber } from '../utils/trackAccess.js';

const router = Router();
router.use(
  authenticate,
  requireRole(
    'digital_marketing_manager',
    'digital_marketing_employee',
    'sales_manager',
    'sales_executive',
    'sales_telecaller',
    'developer',
    'web_developer',
    'app_developer',
    'ai_agent_developer',
    'manager',
    'accountant',
    'finance_employee'
  )
);

export const PRODUCT_TYPES = [
  { key: 'web_saas', label: 'Web SaaS / Cloud App', shortLabel: 'Web SaaS', icon: 'bi-cloud-check-fill', color: 'primary' },
  { key: 'company_website', label: 'Own Company Website / Portal', shortLabel: 'Company Website', icon: 'bi-globe2', color: 'danger' },
  { key: 'mobile_app', label: 'Mobile App (Android / iOS)', shortLabel: 'Mobile App', icon: 'bi-phone-fill', color: 'success' },
  { key: 'ai_agent_product', label: 'AI Agent / Automation Product', shortLabel: 'AI Product', icon: 'bi-robot', color: 'warning' },
  { key: 'desktop_software', label: 'Enterprise / Desktop Software', shortLabel: 'Enterprise SW', icon: 'bi-pc-display', color: 'info' },
  { key: 'api_tool', label: 'API / Developer Tool', shortLabel: 'API Tool', icon: 'bi-braces-asterisk', color: 'dark' },
];

export const VALID_PRODUCT_TYPES = PRODUCT_TYPES.map((t) => t.key);

export const PRODUCT_STAGES = [
  { key: 'idea', label: '1. Startup Idea', cls: 'bg-secondary-subtle text-secondary' },
  { key: 'validation', label: '2. Validation & Scope', cls: 'bg-info-subtle text-info' },
  { key: 'mvp_building', label: '3. Building App / MVP', cls: 'bg-warning-subtle text-warning' },
  { key: 'ready_to_sell', label: '4. Ready to Sell', cls: 'bg-primary-subtle text-primary' },
  { key: 'live_selling', label: '5. Live Marketing & Sales', cls: 'bg-success-subtle text-success' },
  { key: 'scaling', label: '6. Scaling & Subscriptions', cls: 'bg-success text-white' },
  { key: 'paused', label: 'Paused / Hold', cls: 'bg-danger-subtle text-danger' },
];

export const VALID_PRODUCT_STAGES = PRODUCT_STAGES.map((s) => s.key);
export const VALID_PRICING_MODELS = ['subscription', 'one_time', 'freemium', 'enterprise_license', 'internal_company'];

const PRODUCT_SELECT_SQL = `
  SELECT sp.*,
         du.name AS lead_developer_name,
         mu.name AS marketing_owner_name,
         su.name AS sales_owner_name,
         cu.name AS created_by_name,
         ip.project_code AS it_project_code,
         ip.delivery_status AS it_delivery_status,
         ip.live_url AS it_live_url,
         ip.repository_url AS it_repository_url,
         ip.internal_expense_amount,
         ip.internal_expense_notes,
         ip.manager_expense_status,
         ip.manager_checked_at,
         ip.ceo_review_status,
         ip.ceo_reviewed_at,
         ip.ceo_review_notes,
         ipdu.name AS it_assigned_developer_name,
         (SELECT COUNT(*) FROM it_maintenance_logs m WHERE m.it_project_id = ip.id AND m.status IN ('open', 'in_progress')) AS open_internal_tickets,
         (SELECT COUNT(*) FROM campaigns c WHERE c.startup_product_id = sp.id) AS campaigns_count,
         (SELECT COUNT(*) FROM leads l WHERE l.startup_product_id = sp.id) AS leads_count,
         (SELECT COUNT(*) FROM startup_product_sales s WHERE s.startup_product_id = sp.id) AS sales_count,
         COALESCE((SELECT SUM(s.sale_amount) FROM startup_product_sales s WHERE s.startup_product_id = sp.id AND s.payment_status = 'paid'), 0) AS revenue_total
  FROM startup_products sp
  LEFT JOIN users du ON du.id = sp.lead_developer_id
  LEFT JOIN users mu ON mu.id = sp.marketing_owner_id
  LEFT JOIN users su ON su.id = sp.sales_owner_id
  LEFT JOIN users cu ON cu.id = sp.created_by_user_id
  LEFT JOIN it_projects ip ON ip.id = sp.linked_it_project_id
  LEFT JOIN users ipdu ON ipdu.id = ip.assigned_developer_id
`;

function buildProductStats(products, campaigns, leads, sales, internalLogs = []) {
  return {
    total: products.length,
    idea: products.filter((p) => p.stage === 'idea').length,
    validation: products.filter((p) => p.stage === 'validation').length,
    mvp_building: products.filter((p) => p.stage === 'mvp_building').length,
    ready_to_sell: products.filter((p) => p.stage === 'ready_to_sell').length,
    live_selling: products.filter((p) => p.stage === 'live_selling').length,
    scaling: products.filter((p) => p.stage === 'scaling').length,
    paused: products.filter((p) => p.stage === 'paused').length,
    sent_to_dev: products.filter((p) => Boolean(p.linked_it_project_id)).length,
    manager_expense_checked: products.filter((p) => p.manager_expense_status === 'checked').length,
    ceo_approved: products.filter((p) => p.ceo_review_status === 'approved').length,
    maintenance_check_active: products.filter((p) => Boolean(p.maintenance_check_enabled) || p.ceo_review_status === 'approved').length,
    total_internal_expense: products.reduce((sum, p) => sum + Number(p.internal_expense_amount || 0), 0),
    open_internal_tickets: internalLogs.filter((l) => ['open', 'in_progress'].includes(l.status)).length,
    confirmed_clients_count: sales.length,
    total_campaigns: campaigns.length,
    total_product_leads: leads.length,
    total_sales_count: sales.length,
    total_revenue: sales
      .filter((s) => s.payment_status === 'paid')
      .reduce((sum, s) => sum + Number(s.sale_amount || 0), 0),
  };
}

router.get('/dashboard', async (req, res, next) => {
  try {
    const db = await getDb();
    const stageFilter = req.query.stage ? String(req.query.stage) : '';
    const typeFilter = req.query.product_type ? String(req.query.product_type) : '';
    const search = req.query.search ? String(req.query.search).trim().toLowerCase() : '';

    const [allProductsRaw, productCampaigns, productLeads, recentSales, internalLogs, usersWithRoles] = await Promise.all([
      db.query(`${PRODUCT_SELECT_SQL} ORDER BY sp.updated_at DESC, sp.id DESC`),
      db.query(
        `SELECT c.*, sp.product_name, sp.product_code, u.name AS assigned_employee_name
         FROM campaigns c
         LEFT JOIN startup_products sp ON sp.id = c.startup_product_id
         LEFT JOIN users u ON u.id = c.assigned_employee_id
         WHERE c.startup_product_id IS NOT NULL OR c.service_track = 'startup_product'
         ORDER BY c.id DESC`
      ),
      db.query(
        `SELECT l.*, sp.product_name, sp.product_code, c.name AS campaign_name, ls.name AS source_name,
                (SELECT s.sale_code FROM startup_product_sales s WHERE s.linked_lead_id = l.id ORDER BY s.id DESC LIMIT 1) AS sale_code
         FROM leads l
         LEFT JOIN startup_products sp ON sp.id = l.startup_product_id
         LEFT JOIN campaigns c ON c.id = l.campaign_id
         LEFT JOIN lead_sources ls ON ls.id = l.lead_source_id
         LEFT JOIN business_divisions d ON d.id = l.business_division_id
         WHERE l.startup_product_id IS NOT NULL
            OR l.service_track = 'startup_product'
            OR d.code = 'SOFTWARE_PRODUCTS'
         ORDER BY l.id DESC
         LIMIT 100`
      ),
      db.query(
        `SELECT s.*, sp.product_name, sp.product_code, sp.product_type,
                c.name AS campaign_name, u.name AS sold_by_name,
                (SELECT COUNT(*) FROM startup_product_client_tickets t WHERE t.sale_id = s.id AND t.status IN ('open', 'in_progress')) AS open_tickets_count
         FROM startup_product_sales s
         INNER JOIN startup_products sp ON sp.id = s.startup_product_id
         LEFT JOIN campaigns c ON c.id = s.campaign_id
         LEFT JOIN users u ON u.id = s.sold_by_user_id
         ORDER BY s.sold_at DESC, s.id DESC
         LIMIT 200`
      ),
      db.query(
        `SELECT m.*, ip.project_code AS it_project_code, ip.project_title, ip.startup_product_id,
                sp.product_code, sp.product_name, sp.product_type, u.name AS developer_name
         FROM it_maintenance_logs m
         INNER JOIN it_projects ip ON ip.id = m.it_project_id
         LEFT JOIN startup_products sp ON sp.id = ip.startup_product_id
         LEFT JOIN users u ON u.id = m.developer_id
         WHERE ip.project_scope = 'zippy_internal'
         ORDER BY CASE WHEN m.status IN ('open', 'in_progress') THEN 0 ELSE 1 END ASC, m.logged_at DESC
         LIMIT 100`
      ),
      db.query(
        `SELECT DISTINCT u.id, u.name, u.email, r.slug AS role_slug, r.name AS role_name
         FROM users u
         INNER JOIN role_user ru ON ru.user_id = u.id
         INNER JOIN roles r ON r.id = ru.role_id
         WHERE u.is_active = 1
         ORDER BY u.name ASC`
      ),
    ]);

    const allProducts = allProductsRaw.map((p) => ({
      ...p,
      internal_expense_amount: p.internal_expense_amount !== null && p.internal_expense_amount !== undefined ? Number(p.internal_expense_amount) : null,
      open_internal_tickets: Number(p.open_internal_tickets || 0),
      campaigns_count: Number(p.campaigns_count || 0),
      leads_count: Number(p.leads_count || 0),
      sales_count: Number(p.sales_count || 0),
      revenue_total: Number(p.revenue_total || 0),
    }));

    const filteredProducts = allProducts.filter((p) => {
      if (stageFilter && VALID_PRODUCT_STAGES.includes(stageFilter) && p.stage !== stageFilter) return false;
      if (typeFilter && VALID_PRODUCT_TYPES.includes(typeFilter) && p.product_type !== typeFilter) return false;
      if (search) {
        const hay = [p.product_code, p.product_name, p.tagline, p.target_audience, p.tech_stack, p.core_features, p.it_project_code]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    const teamMembers = {
      developers: usersWithRoles.filter((u) => ['developer', 'web_developer', 'app_developer', 'ai_agent_developer', 'ceo'].includes(u.role_slug)),
      marketers: usersWithRoles.filter((u) => ['digital_marketing_manager', 'digital_marketing_employee', 'ceo'].includes(u.role_slug)),
      sales: usersWithRoles.filter((u) => ['sales_manager', 'sales_executive', 'sales_telecaller', 'ceo'].includes(u.role_slug)),
    };

    res.json({
      stats: buildProductStats(allProducts, productCampaigns, productLeads, recentSales, internalLogs),
      products: filteredProducts,
      product_campaigns: productCampaigns,
      product_leads: productLeads,
      recent_sales: recentSales,
      confirmed_clients: recentSales,
      internal_maintenance_logs: internalLogs,
      team_members: teamMembers,
      product_types: PRODUCT_TYPES,
      product_stages: PRODUCT_STAGES,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/products', async (req, res, next) => {
  try {
    const b = req.body || {};
    if (!b.product_name?.trim()) {
      return res.status(422).json({ error: 'product_name is required.' });
    }
    if (b.product_type && !VALID_PRODUCT_TYPES.includes(b.product_type)) {
      return res.status(400).json({ error: 'Invalid product_type value.' });
    }
    if (b.stage && !VALID_PRODUCT_STAGES.includes(b.stage)) {
      return res.status(400).json({ error: 'Invalid stage value.' });
    }
    if (b.pricing_model && !VALID_PRICING_MODELS.includes(b.pricing_model)) {
      return res.status(400).json({ error: 'Invalid pricing_model value.' });
    }

    const product = await withTransaction(async (tx) => {
      const now = nowSql();
      const code = await generateStartupCode(tx, 'startup_products', 'PRD');
      const stage = b.stage || 'idea';
      const productType = b.product_type || 'web_saas';
      const pricingModel = b.pricing_model || 'subscription';
      const launchedAt = ['ready_to_sell', 'live_selling', 'scaling'].includes(stage) ? now : null;

      const ins = await tx.execute(
        `INSERT INTO startup_products (
           product_code, product_name, tagline, product_type, stage,
           target_audience, problem_statement, core_features, tech_stack,
           pricing_model, selling_price, monthly_price,
           demo_url, landing_page_url, repository_url, play_store_url,
           lead_developer_id, marketing_owner_id, sales_owner_id,
           launched_at, created_by_user_id, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          code,
          b.product_name.trim(),
          b.tagline?.trim() || null,
          productType,
          stage,
          b.target_audience?.trim() || null,
          b.problem_statement?.trim() || null,
          b.core_features?.trim() || null,
          b.tech_stack?.trim() || null,
          pricingModel,
          parseNullableNumber(b.selling_price),
          parseNullableNumber(b.monthly_price),
          b.demo_url?.trim() || null,
          b.landing_page_url?.trim() || null,
          b.repository_url?.trim() || null,
          b.play_store_url?.trim() || null,
          b.lead_developer_id ? Number(b.lead_developer_id) : null,
          b.marketing_owner_id ? Number(b.marketing_owner_id) : null,
          b.sales_owner_id ? Number(b.sales_owner_id) : null,
          launchedAt,
          req.user.id,
          now,
          now,
        ]
      );

      let created = await tx.queryOne(`${PRODUCT_SELECT_SQL} WHERE sp.id = ?`, [ins.insertId]);

      await recordStartupProductActivity(tx, {
        productId: created.id,
        actorUserId: req.user.id,
        type: 'created',
        title: `Startup Product created (${code})`,
        notes: `${created.product_name} · Stage: ${stage.replace(/_/g, ' ').toUpperCase()}`,
      });

      if (b.send_to_dev === true || b.send_to_dev === 1) {
        await sendStartupProductToZippyDev(tx, {
          product: created,
          actorUser: req.user,
          assignedDeveloperId: created.lead_developer_id,
          req,
        });
        created = await tx.queryOne(`${PRODUCT_SELECT_SQL} WHERE sp.id = ?`, [ins.insertId]);
      }

      if (created.lead_developer_id && created.lead_developer_id !== req.user.id) {
        await notifyUser(
          {
            userId: created.lead_developer_id,
            category: 'startup_product_assigned',
            title: `New Internal Startup Product Assigned: ${created.product_name}`,
            message: `${code} (${productType.replace(/_/g, ' ')}) assigned for build in Startup Ideas & Products.`,
            actionUrl: '/startup-products',
            meta: { startup_product_id: created.id },
          },
          tx
        );
      }

      if (['ready_to_sell', 'live_selling'].includes(stage)) {
        await notifyRole(
          'digital_marketing_manager',
          {
            category: 'startup_product_ready_for_marketing',
            title: `Product Ready for Digital Marketing: ${created.product_name}`,
            message: `${code} is ready to promote & sell via Digital Marketing campaigns.`,
            actionUrl: '/marketing',
            meta: { startup_product_id: created.id },
          },
          tx
        );
      }

      await logAudit({
        userId: req.user.id,
        action: 'startup_product.created',
        auditableType: 'StartupProduct',
        auditableId: created.id,
        newValues: { product_code: code, product_name: created.product_name, stage },
        req,
      });

      return created;
    });

    res.status(201).json({
      product,
      message: `Startup Product ${product.product_code} (${product.product_name}) created.`,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/products/:id', async (req, res, next) => {
  try {
    const db = await getDb();
    const product = await db.queryOne(`${PRODUCT_SELECT_SQL} WHERE sp.id = ?`, [req.params.id]);
    if (!product) return res.status(404).json({ error: 'Startup product not found.' });

    const [campaigns, leads, sales, activities] = await Promise.all([
      db.query(
        `SELECT c.*, u.name AS assigned_employee_name
         FROM campaigns c
         LEFT JOIN users u ON u.id = c.assigned_employee_id
         WHERE c.startup_product_id = ?
         ORDER BY c.id DESC`,
        [product.id]
      ),
      db.query(
        `SELECT l.*, ls.name AS source_name, c.name AS campaign_name
         FROM leads l
         LEFT JOIN lead_sources ls ON ls.id = l.lead_source_id
         LEFT JOIN campaigns c ON c.id = l.campaign_id
         WHERE l.startup_product_id = ?
         ORDER BY l.id DESC`,
        [product.id]
      ),
      db.query(
        `SELECT s.*, u.name AS sold_by_name, c.name AS campaign_name
         FROM startup_product_sales s
         LEFT JOIN users u ON u.id = s.sold_by_user_id
         LEFT JOIN campaigns c ON c.id = s.campaign_id
         WHERE s.startup_product_id = ?
         ORDER BY s.sold_at DESC, s.id DESC`,
        [product.id]
      ),
      db.query(
        `SELECT a.*, u.name AS actor_name
         FROM startup_product_activities a
         LEFT JOIN users u ON u.id = a.actor_user_id
         WHERE a.startup_product_id = ?
         ORDER BY a.created_at DESC, a.id DESC`,
        [product.id]
      ),
    ]);

    res.json({ product, campaigns, leads, sales, activities });
  } catch (err) {
    next(err);
  }
});

router.patch('/products/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const b = req.body || {};

    const updated = await withTransaction(async (tx) => {
      const existing = await tx.queryOne('SELECT * FROM startup_products WHERE id = ?', [id]);
      if (!existing) {
        const err = new Error('Startup product not found.');
        err.status = 404;
        throw err;
      }

      if (b.product_type && !VALID_PRODUCT_TYPES.includes(b.product_type)) {
        const err = new Error('Invalid product_type value.');
        err.status = 400;
        throw err;
      }
      if (b.stage && !VALID_PRODUCT_STAGES.includes(b.stage)) {
        const err = new Error('Invalid stage value.');
        err.status = 400;
        throw err;
      }
      if (b.pricing_model && !VALID_PRICING_MODELS.includes(b.pricing_model)) {
        const err = new Error('Invalid pricing_model value.');
        err.status = 400;
        throw err;
      }

      const now = nowSql();
      const nextStage = b.stage || existing.stage;
      const launchedAt =
        ['ready_to_sell', 'live_selling', 'scaling'].includes(nextStage) && !existing.launched_at
          ? now
          : existing.launched_at;

      await tx.execute(
        `UPDATE startup_products
         SET product_name = ?,
             tagline = ?,
             product_type = ?,
             stage = ?,
             target_audience = ?,
             problem_statement = ?,
             core_features = ?,
             tech_stack = ?,
             pricing_model = ?,
             selling_price = ?,
             monthly_price = ?,
             demo_url = ?,
             landing_page_url = ?,
             repository_url = ?,
             play_store_url = ?,
             lead_developer_id = ?,
             marketing_owner_id = ?,
             sales_owner_id = ?,
             launched_at = ?,
             updated_at = ?
         WHERE id = ?`,
        [
          b.product_name?.trim() || existing.product_name,
          b.tagline !== undefined ? (b.tagline?.trim() || null) : existing.tagline,
          b.product_type || existing.product_type,
          nextStage,
          b.target_audience !== undefined ? (b.target_audience?.trim() || null) : existing.target_audience,
          b.problem_statement !== undefined ? (b.problem_statement?.trim() || null) : existing.problem_statement,
          b.core_features !== undefined ? (b.core_features?.trim() || null) : existing.core_features,
          b.tech_stack !== undefined ? (b.tech_stack?.trim() || null) : existing.tech_stack,
          b.pricing_model || existing.pricing_model,
          b.selling_price !== undefined ? parseNullableNumber(b.selling_price) : existing.selling_price,
          b.monthly_price !== undefined ? parseNullableNumber(b.monthly_price) : existing.monthly_price,
          b.demo_url !== undefined ? (b.demo_url?.trim() || null) : existing.demo_url,
          b.landing_page_url !== undefined ? (b.landing_page_url?.trim() || null) : existing.landing_page_url,
          b.repository_url !== undefined ? (b.repository_url?.trim() || null) : existing.repository_url,
          b.play_store_url !== undefined ? (b.play_store_url?.trim() || null) : existing.play_store_url,
          b.lead_developer_id !== undefined ? (b.lead_developer_id ? Number(b.lead_developer_id) : null) : existing.lead_developer_id,
          b.marketing_owner_id !== undefined ? (b.marketing_owner_id ? Number(b.marketing_owner_id) : null) : existing.marketing_owner_id,
          b.sales_owner_id !== undefined ? (b.sales_owner_id ? Number(b.sales_owner_id) : null) : existing.sales_owner_id,
          launchedAt,
          now,
          id,
        ]
      );

      if (nextStage !== existing.stage) {
        await recordStartupProductActivity(tx, {
          productId: id,
          actorUserId: req.user.id,
          type: 'stage_change',
          title: `Stage updated: ${existing.stage.replace(/_/g, ' ')} -> ${nextStage.replace(/_/g, ' ')}`,
          notes: b.activity_note || null,
        });

        if (['ready_to_sell', 'live_selling'].includes(nextStage)) {
          const readyPayload = {
            category: 'startup_product_ready_for_marketing',
            title: `Product Ready to Sell: ${b.product_name?.trim() || existing.product_name}`,
            message: `${existing.product_code} moved to ${nextStage.replace(/_/g, ' ').toUpperCase()} — launch ad campaigns & close buyer leads.`,
            actionUrl: '/startup-products',
            meta: { startup_product_id: id, stage: nextStage },
          };
          await notifyRole('digital_marketing_manager', readyPayload, tx);
          await notifyRole('sales_manager', readyPayload, tx);
        }
      } else if (b.activity_note) {
        await recordStartupProductActivity(tx, {
          productId: id,
          actorUserId: req.user.id,
          type: 'update',
          title: 'Product details updated',
          notes: b.activity_note,
        });
      }

      await logAudit({
        userId: req.user.id,
        action: 'startup_product.updated',
        auditableType: 'StartupProduct',
        auditableId: id,
        oldValues: { stage: existing.stage },
        newValues: { stage: nextStage },
        req,
      });

      return tx.queryOne(`${PRODUCT_SELECT_SQL} WHERE sp.id = ?`, [id]);
    });

    res.json({
      product: updated,
      message: `Updated ${updated.product_code} (${updated.stage.replace(/_/g, ' ').toUpperCase()}).`,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/products/:id/launch-campaign', async (req, res, next) => {
  try {
    const productId = Number(req.params.id);
    const b = req.body || {};

    const result = await withTransaction(async (tx) => {
      const product = await tx.queryOne('SELECT * FROM startup_products WHERE id = ?', [productId]);
      if (!product) {
        const err = new Error('Startup product not found.');
        err.status = 404;
        throw err;
      }

      const swDiv = await tx.queryOne("SELECT id FROM business_divisions WHERE code = 'SOFTWARE_PRODUCTS' LIMIT 1")
        || await tx.queryOne("SELECT id FROM business_divisions WHERE code = 'INNOVATION_HUB' LIMIT 1");

      const campaignName = b.name?.trim() || `${product.product_name} — ${String(b.platform || 'facebook').toUpperCase()} Launch`;
      const platform = b.platform || 'facebook';
      const utm = b.utm_campaign?.trim() || `${product.product_code.toLowerCase()}-${platform}`;

      const ins = await tx.execute(
        `INSERT INTO campaigns
         (name, platform, business_division_id, assigned_employee_id, service_track, startup_product_id, utm_campaign, budget, status)
         VALUES (?, ?, ?, ?, 'startup_product', ?, ?, ?, 'active')`,
        [
          campaignName,
          platform,
          swDiv?.id || null,
          b.assigned_employee_id ? Number(b.assigned_employee_id) : product.marketing_owner_id || null,
          product.id,
          utm,
          Number(b.budget || 10000),
        ]
      );

      if (['idea', 'validation', 'mvp_building', 'ready_to_sell'].includes(product.stage)) {
        await tx.execute(
          `UPDATE startup_products SET stage = 'live_selling', launched_at = COALESCE(launched_at, ?), updated_at = ? WHERE id = ?`,
          [nowSql(), nowSql(), product.id]
        );
      }

      const campaign = await tx.queryOne('SELECT * FROM campaigns WHERE id = ?', [ins.insertId]);

      await recordStartupProductActivity(tx, {
        productId: product.id,
        actorUserId: req.user.id,
        type: 'marketing_campaign',
        title: `Digital Marketing Campaign launched (${platform.toUpperCase()})`,
        notes: `${campaign.name} · Budget ₹${Number(campaign.budget || 0).toLocaleString('en-IN')}`,
      });

      await notifyRole(
        'digital_marketing_manager',
        {
          category: 'startup_product_campaign_launched',
          title: `Product Campaign Live: ${product.product_name}`,
          message: `${campaign.name} (${platform.toUpperCase()}) created under Digital Marketing.`,
          actionUrl: '/marketing?track=startup_product',
          meta: { startup_product_id: product.id, campaign_id: campaign.id },
        },
        tx
      );

      return campaign;
    });

    res.status(201).json({
      campaign: result,
      message: `Digital Marketing campaign "${result.name}" launched and linked to product.`,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/products/:id/send-to-dev', async (req, res, next) => {
  try {
    const productId = Number(req.params.id);
    const b = req.body || {};

    const result = await withTransaction(async (tx) => {
      const product = await tx.queryOne('SELECT * FROM startup_products WHERE id = ?', [productId]);
      if (!product) {
        const err = new Error('Startup product not found.');
        err.status = 404;
        throw err;
      }

      const out = await sendStartupProductToZippyDev(tx, {
        product,
        actorUser: req.user,
        assignedDeveloperId: b.assigned_developer_id || product.lead_developer_id,
        notes: b.notes || null,
        req,
      });

      const updatedProduct = await tx.queryOne(`${PRODUCT_SELECT_SQL} WHERE sp.id = ?`, [productId]);
      return { ...out, product: updatedProduct };
    });

    res.status(result.alreadyLinked ? 200 : 201).json({
      it_project: result.itProject,
      product: result.product,
      message: result.alreadyLinked
        ? `Already linked to Zippy Enterprises Pvt Ltd Developer Project ${result.itProject.project_code}.`
        : `Sent "${result.product.product_name}" directly to Developer Portal under Zippy Enterprises Private Limited Projects (${result.itProject.project_code}).`,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/products/:id/internal-maintenance', async (req, res, next) => {
  try {
    const productId = Number(req.params.id);
    const b = req.body || {};
    if (!b.title?.trim()) {
      return res.status(422).json({ error: 'Maintenance check or issue title is required.' });
    }

    const result = await withTransaction(async (tx) => {
      const product = await tx.queryOne('SELECT * FROM startup_products WHERE id = ?', [productId]);
      if (!product) {
        const err = new Error('Startup product not found.');
        err.status = 404;
        throw err;
      }

      let linkedOut = await sendStartupProductToZippyDev(tx, {
        product,
        actorUser: req.user,
        assignedDeveloperId: b.developer_id || product.lead_developer_id,
        notes: 'Activated via Startup Product Maintenance Checking',
        req,
      });
      const itProjId = linkedOut.itProject.id;
      const now = nowSql();

      await tx.execute(
        `UPDATE it_projects
         SET delivery_status = 'maintenance_active',
             maintenance_status = 'active',
             maintenance_plan = CASE WHEN maintenance_plan = 'none' THEN 'annual' ELSE maintenance_plan END,
             ceo_review_status = COALESCE(ceo_review_status, 'approved'),
             updated_at = ?
         WHERE id = ?`,
        [now, itProjId]
      );

      await tx.execute(
        `UPDATE startup_products SET maintenance_check_enabled = 1, updated_at = ? WHERE id = ?`,
        [now, product.id]
      );

      const freshItProj = await tx.queryOne('SELECT * FROM it_projects WHERE id = ?', [itProjId]);
      const log = await createMaintenanceLogEntry(tx, freshItProj, req.user, {
        title: b.title.trim(),
        description: b.description?.trim() || null,
        ticket_type: b.ticket_type || 'general_maintenance',
        priority: b.priority || 'medium',
        developer_id: b.developer_id || freshItProj.assigned_developer_id || null,
      });

      await recordStartupProductActivity(tx, {
        productId: product.id,
        actorUserId: req.user.id,
        type: 'internal_maintenance_check',
        title: `Maintenance Check Logged: ${b.title.trim()}`,
        notes: b.description?.trim() || `Sent to Developer Maintenance (${freshItProj.project_code})`,
      });

      const alert = {
        category: 'zippy_internal_maintenance',
        title: `Zippy Maintenance Check: ${product.product_name}`,
        message: `${freshItProj.project_code} — ${b.title.trim()} (ready in Developer Maintenance)`,
        actionUrl: '/existing-clients?tab=zippy_internal',
        meta: { startup_product_id: product.id, it_project_id: freshItProj.id, log_id: log.id },
      };
      await notifyRole('developer', alert, tx);
      if (freshItProj.assigned_developer_id && freshItProj.assigned_developer_id !== req.user.id) {
        await notifyUser({ userId: freshItProj.assigned_developer_id, ...alert }, tx);
      }

      const updatedProduct = await tx.queryOne(`${PRODUCT_SELECT_SQL} WHERE sp.id = ?`, [product.id]);
      return { log, it_project: freshItProj, product: updatedProduct };
    });

    res.status(201).json({
      ...result,
      message: `Maintenance check logged for ${result.product.product_name} (${result.it_project.project_code}) and sent to Developer Maintenance.`,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/products/:id/sales', async (req, res, next) => {
  try {
    const productId = Number(req.params.id);

    const result = await withTransaction(async (tx) => {
      const product = await tx.queryOne('SELECT * FROM startup_products WHERE id = ?', [productId]);
      if (!product) {
        const err = new Error('Startup product not found.');
        err.status = 404;
        throw err;
      }

      return createStartupProductSale(tx, {
        product,
        body: req.body,
        actorUser: req.user,
        req,
      });
    });

    res.status(201).json({
      sale: result,
      message: `Product client ${result.sale_code} confirmed (₹${Number(result.sale_amount).toLocaleString('en-IN')}).`,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/products/:id/activities', async (req, res, next) => {
  try {
    const db = await getDb();
    const id = Number(req.params.id);
    const product = await db.queryOne('SELECT id FROM startup_products WHERE id = ?', [id]);
    if (!product) return res.status(404).json({ error: 'Startup product not found.' });

    const title = req.body?.title?.trim() || 'Product Milestone / Update';
    const notes = req.body?.notes?.trim() || null;
    if (!notes && !req.body?.title?.trim()) {
      return res.status(422).json({ error: 'Title or notes required.' });
    }

    await recordStartupProductActivity(db, {
      productId: id,
      actorUserId: req.user.id,
      type: req.body?.activity_type || 'milestone',
      title,
      notes,
    });
    await db.execute('UPDATE startup_products SET updated_at = ? WHERE id = ?', [nowSql(), id]);

    const activities = await db.query(
      `SELECT a.*, u.name AS actor_name
       FROM startup_product_activities a
       LEFT JOIN users u ON u.id = a.actor_user_id
       WHERE a.startup_product_id = ?
       ORDER BY a.created_at DESC, a.id DESC`,
      [id]
    );
    res.status(201).json({ activities });
  } catch (err) {
    next(err);
  }
});

export default router;
