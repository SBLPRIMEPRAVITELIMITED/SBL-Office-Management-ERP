import { Router } from 'express';
import { getDb, withTransaction } from '../db/client.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { logAudit, logLeadActivity, notifyRole, notifyUser } from '../services/auditLogger.js';
import { nowSql } from '../utils/crypto.js';
import { parseNullableNumber } from '../utils/trackAccess.js';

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
export const VALID_SALE_PAYMENT_STATUSES = ['pending', 'partial', 'paid'];

async function generateCode(tx, tableName, prefix) {
  const row = await tx.queryOne(`SELECT COUNT(*) AS cnt FROM ${tableName}`);
  const seq = Number(row?.cnt || 0) + 1;
  const suffix = Math.random().toString(36).slice(2, 5).toUpperCase();
  return `ZIP-${prefix}-${String(seq).padStart(3, '0')}-${suffix}`;
}

async function recordProductActivity(tx, { productId, actorUserId = null, type = 'update', title, notes = null }) {
  await tx.execute(
    `INSERT INTO startup_product_activities (startup_product_id, actor_user_id, activity_type, title, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [productId, actorUserId || null, type, title, notes || null, nowSql()]
  );
}

const PRODUCT_SELECT_SQL = `
  SELECT sp.*,
         du.name AS lead_developer_name,
         mu.name AS marketing_owner_name,
         su.name AS sales_owner_name,
         cu.name AS created_by_name,
         (SELECT COUNT(*) FROM campaigns c WHERE c.startup_product_id = sp.id) AS campaigns_count,
         (SELECT COUNT(*) FROM leads l WHERE l.startup_product_id = sp.id) AS leads_count,
         (SELECT COUNT(*) FROM startup_product_sales s WHERE s.startup_product_id = sp.id) AS sales_count,
         COALESCE((SELECT SUM(s.sale_amount) FROM startup_product_sales s WHERE s.startup_product_id = sp.id AND s.payment_status = 'paid'), 0) AS revenue_total
  FROM startup_products sp
  LEFT JOIN users du ON du.id = sp.lead_developer_id
  LEFT JOIN users mu ON mu.id = sp.marketing_owner_id
  LEFT JOIN users su ON su.id = sp.sales_owner_id
  LEFT JOIN users cu ON cu.id = sp.created_by_user_id
`;

function buildProductStats(products, campaigns, leads, sales) {
  return {
    total: products.length,
    idea: products.filter((p) => p.stage === 'idea').length,
    validation: products.filter((p) => p.stage === 'validation').length,
    mvp_building: products.filter((p) => p.stage === 'mvp_building').length,
    ready_to_sell: products.filter((p) => p.stage === 'ready_to_sell').length,
    live_selling: products.filter((p) => p.stage === 'live_selling').length,
    scaling: products.filter((p) => p.stage === 'scaling').length,
    paused: products.filter((p) => p.stage === 'paused').length,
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

    const [allProductsRaw, productCampaigns, productLeads, recentSales, usersWithRoles] = await Promise.all([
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
                c.name AS campaign_name, u.name AS sold_by_name
         FROM startup_product_sales s
         INNER JOIN startup_products sp ON sp.id = s.startup_product_id
         LEFT JOIN campaigns c ON c.id = s.campaign_id
         LEFT JOIN users u ON u.id = s.sold_by_user_id
         ORDER BY s.sold_at DESC, s.id DESC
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
      campaigns_count: Number(p.campaigns_count || 0),
      leads_count: Number(p.leads_count || 0),
      sales_count: Number(p.sales_count || 0),
      revenue_total: Number(p.revenue_total || 0),
    }));

    const filteredProducts = allProducts.filter((p) => {
      if (stageFilter && VALID_PRODUCT_STAGES.includes(stageFilter) && p.stage !== stageFilter) return false;
      if (typeFilter && VALID_PRODUCT_TYPES.includes(typeFilter) && p.product_type !== typeFilter) return false;
      if (search) {
        const hay = [p.product_code, p.product_name, p.tagline, p.target_audience, p.tech_stack, p.core_features]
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
      stats: buildProductStats(allProducts, productCampaigns, productLeads, recentSales),
      products: filteredProducts,
      product_campaigns: productCampaigns,
      product_leads: productLeads,
      recent_sales: recentSales,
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
      const code = await generateCode(tx, 'startup_products', 'PRD');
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

      const created = await tx.queryOne(`${PRODUCT_SELECT_SQL} WHERE sp.id = ?`, [ins.insertId]);

      await recordProductActivity(tx, {
        productId: created.id,
        actorUserId: req.user.id,
        type: 'created',
        title: `Startup Product created (${code})`,
        notes: `${created.product_name} · Stage: ${stage.replace(/_/g, ' ').toUpperCase()}`,
      });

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
        await recordProductActivity(tx, {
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
        await recordProductActivity(tx, {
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

      await recordProductActivity(tx, {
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

router.post('/products/:id/sales', async (req, res, next) => {
  try {
    const productId = Number(req.params.id);
    const b = req.body || {};
    if (!b.buyer_name?.trim() || !b.buyer_phone?.trim()) {
      return res.status(422).json({ error: 'buyer_name and buyer_phone are required.' });
    }
    const saleAmount = Number(b.sale_amount);
    if (!Number.isFinite(saleAmount) || saleAmount < 0) {
      return res.status(422).json({ error: 'A valid non-negative sale_amount is required.' });
    }

    const result = await withTransaction(async (tx) => {
      const product = await tx.queryOne('SELECT * FROM startup_products WHERE id = ?', [productId]);
      if (!product) {
        const err = new Error('Startup product not found.');
        err.status = 404;
        throw err;
      }

      const now = nowSql();
      const saleCode = await generateCode(tx, 'startup_product_sales', 'SALE');
      const paymentStatus = VALID_SALE_PAYMENT_STATUSES.includes(b.payment_status) ? b.payment_status : 'paid';
      const linkedLeadId = b.linked_lead_id ? Number(b.linked_lead_id) : null;
      let campaignId = b.campaign_id ? Number(b.campaign_id) : null;

      if (linkedLeadId && !campaignId) {
        const leadRow = await tx.queryOne('SELECT campaign_id FROM leads WHERE id = ?', [linkedLeadId]);
        campaignId = leadRow?.campaign_id || null;
      }

      const ins = await tx.execute(
        `INSERT INTO startup_product_sales (
           sale_code, startup_product_id, linked_lead_id, campaign_id,
           buyer_name, buyer_business, buyer_phone, buyer_email,
           plan_type, seats_or_units, sale_amount, payment_status,
           payment_method, reference_number, sold_at, sold_by_user_id, notes, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          saleCode,
          product.id,
          linkedLeadId,
          campaignId,
          b.buyer_name.trim(),
          b.buyer_business?.trim() || null,
          b.buyer_phone.trim(),
          b.buyer_email?.trim() || null,
          b.plan_type || product.pricing_model || 'subscription',
          Math.max(1, Number(b.seats_or_units || 1)),
          saleAmount,
          paymentStatus,
          b.payment_method?.trim() || 'UPI / Razorpay',
          b.reference_number?.trim() || null,
          now,
          req.user.id,
          b.notes?.trim() || null,
          now,
        ]
      );

      if (linkedLeadId) {
        await tx.execute("UPDATE leads SET lead_status = 'project_won', updated_at = ? WHERE id = ?", [now, linkedLeadId]);
        await logLeadActivity(
          {
            leadId: linkedLeadId,
            actorUserId: req.user.id,
            type: 'startup_product_sale',
            title: `Product Sale Closed (${saleCode}): ${product.product_name}`,
            description: `Amount: ₹${saleAmount.toLocaleString('en-IN')} (${paymentStatus.toUpperCase()})`,
            metadata: { startup_product_id: product.id, sale_id: ins.insertId },
          },
          tx
        );
      }

      if (campaignId) {
        await tx.execute('UPDATE campaigns SET conversions_count = conversions_count + 1 WHERE id = ?', [campaignId]);
      }

      await recordProductActivity(tx, {
        productId: product.id,
        actorUserId: req.user.id,
        type: 'product_sale',
        title: `Sale Recorded (${saleCode}) — ${b.buyer_name.trim()}`,
        notes: `₹${saleAmount.toLocaleString('en-IN')} · ${b.plan_type || product.pricing_model} · ${paymentStatus.toUpperCase()}`,
      });

      if (paymentStatus === 'paid' && saleAmount > 0) {
        const revPayload = {
          category: 'startup_product_revenue',
          title: `Startup Product Sale: ${product.product_name}`,
          message: `${saleCode} sold to ${b.buyer_name.trim()} for ₹${saleAmount.toLocaleString('en-IN')} — synced to Accountant Revenue.`,
          actionUrl: '/accountant?tab=clients_revenue&track=startup_product',
          meta: { startup_product_id: product.id, sale_id: ins.insertId, service_track: 'startup_product', amount: saleAmount },
        };
        await notifyRole('accountant', revPayload, tx);
        await notifyRole('finance_employee', revPayload, tx);
        await notifyRole('ceo', revPayload, tx);
      }

      const sale = await tx.queryOne('SELECT * FROM startup_product_sales WHERE id = ?', [ins.insertId]);
      await logAudit({
        userId: req.user.id,
        action: 'startup_product_sale.created',
        auditableType: 'StartupProductSale',
        auditableId: sale.id,
        newValues: { sale_code: saleCode, startup_product_id: product.id, sale_amount: saleAmount, payment_status: paymentStatus },
        req,
      });

      return sale;
    });

    res.status(201).json({
      sale: result,
      message: `Product sale ${result.sale_code} recorded (₹${Number(result.sale_amount).toLocaleString('en-IN')}).`,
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

    await recordProductActivity(db, {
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
