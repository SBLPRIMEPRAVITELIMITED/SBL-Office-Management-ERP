import { logAudit, logLeadActivity, notifyRole, notifyUser } from './auditLogger.js';
import { addMonthsIso, generateItProjectCode, nowSql, parseNullableNumber } from '../utils/trackAccess.js';

export const VALID_SALE_PAYMENT_STATUSES = ['pending', 'partial', 'paid'];
export const VALID_CLIENT_MAINTENANCE_STATUSES = ['active', 'paused', 'expired', 'inactive'];

export async function generateStartupCode(tx, tableName, prefix) {
  const row = await tx.queryOne(`SELECT COUNT(*) AS cnt FROM ${tableName}`);
  const seq = Number(row?.cnt || 0) + 1;
  const suffix = Math.random().toString(36).slice(2, 5).toUpperCase();
  return `ZIP-${prefix}-${String(seq).padStart(3, '0')}-${suffix}`;
}

export async function recordStartupProductActivity(tx, { productId, actorUserId = null, type = 'update', title, notes = null }) {
  await tx.execute(
    `INSERT INTO startup_product_activities (startup_product_id, actor_user_id, activity_type, title, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [productId, actorUserId || null, type, title, notes || null, nowSql()]
  );
}

/**
 * Links an internal Startup Idea / Own Company Website / App to Developer Portal
 * under "Zippy Enterprises Private Limited Projects" (project_scope = 'zippy_internal').
 */
export async function sendStartupProductToZippyDev(tx, { product, actorUser, assignedDeveloperId = null, notes = null, req = null }) {
  if (product.linked_it_project_id) {
    const existingProj = await tx.queryOne('SELECT * FROM it_projects WHERE id = ?', [product.linked_it_project_id]);
    if (existingProj) {
      return { itProject: existingProj, alreadyLinked: true };
    }
  }

  const now = nowSql();
  const code = await generateItProjectCode(tx, 'startup_product');
  const assignee = assignedDeveloperId ? Number(assignedDeveloperId) : product.lead_developer_id || null;
  const reqSummary = [
    `[Zippy Enterprises Private Limited — Internal ${String(product.product_type || 'web_saas').replace(/_/g, ' ').toUpperCase()}]`,
    product.tagline ? `Summary: ${product.tagline}` : null,
    product.problem_statement ? `Problem / Goal: ${product.problem_statement}` : null,
    product.core_features ? `Scope & Features:\n${product.core_features}` : null,
    notes ? `Notes: ${notes}` : null,
  ]
    .filter(Boolean)
    .join('\n\n') || product.product_name;

  const ins = await tx.execute(
    `INSERT INTO it_projects (
       project_code, linked_project_id, project_scope, startup_product_id, service_track,
       business_name, client_name, client_phone, client_email,
       project_title, total_requirements, tech_stack, delivery_timeline,
       repository_url, live_url, assigned_developer_id, delivery_status,
       confirmed_by_user_id, confirmed_at, maintenance_plan, maintenance_status,
       manager_expense_status, ceo_review_status, created_by_user_id, created_at, updated_at
     ) VALUES (?, NULL, 'zippy_internal', ?, 'startup_product', ?, ?, NULL, NULL, ?, ?, ?, ?, ?, ?, ?, 'confirmed_pending_start', ?, ?, 'annual', 'inactive', 'pending_review', 'pending_review', ?, ?, ?)`,
    [
      code,
      product.id,
      'Zippy Enterprises Private Limited',
      'Zippy Enterprises Pvt Ltd (Internal)',
      product.product_name,
      reqSummary,
      product.tech_stack || 'React.js + Node.js + MySQL',
      null,
      product.repository_url || null,
      product.landing_page_url || product.demo_url || null,
      assignee,
      actorUser.id,
      now,
      actorUser.id,
      now,
      now,
    ]
  );

  const itProject = await tx.queryOne('SELECT * FROM it_projects WHERE id = ?', [ins.insertId]);

  const nextStage = product.stage === 'idea' ? 'mvp_building' : product.stage;
  await tx.execute(
    `UPDATE startup_products SET linked_it_project_id = ?, stage = ?, updated_at = ? WHERE id = ?`,
    [itProject.id, nextStage, now, product.id]
  );

  await recordStartupProductActivity(tx, {
    productId: product.id,
    actorUserId: actorUser.id,
    type: 'sent_to_dev',
    title: `Sent to Zippy Pvt Ltd Developer Projects (${code})`,
    notes: notes || `Assigned to internal company developer build queue.`,
  });

  const notifyPayload = {
    category: 'zippy_internal_project_assigned',
    title: `Zippy Pvt Ltd Build Assigned: ${product.product_name}`,
    message: `${code} (${product.product_code}) sent from Startup Ideas Portal to Zippy Enterprises Private Limited Projects.`,
    actionUrl: '/it-developers/zippy-projects',
    meta: { startup_product_id: product.id, it_project_id: itProject.id, project_scope: 'zippy_internal' },
  };
  await notifyRole('developer', notifyPayload, tx);
  if (product.product_type === 'mobile_app') {
    await notifyRole('app_developer', notifyPayload, tx);
  } else if (product.product_type === 'ai_agent_product') {
    await notifyRole('ai_agent_developer', notifyPayload, tx);
  } else {
    await notifyRole('web_developer', notifyPayload, tx);
  }
  if (assignee && assignee !== actorUser.id) {
    await notifyUser({ userId: assignee, ...notifyPayload }, tx);
  }

  await logAudit({
    userId: actorUser.id,
    action: 'startup_product.sent_to_zippy_dev',
    auditableType: 'StartupProduct',
    auditableId: product.id,
    newValues: { it_project_id: itProject.id, project_code: code },
    req,
  });

  return { itProject, alreadyLinked: false };
}

/**
 * Shared helper for recording a Startup Product confirmed client / sale from either
 * the Startup Products Portal or Sales Dashboard ("Zippy Enterprises Startup Ideas").
 */
export async function createStartupProductSale(tx, { product, body, actorUser, req = null }) {
  const b = body || {};
  if (!b.buyer_name?.trim() || !b.buyer_phone?.trim()) {
    const err = new Error('buyer_name and buyer_phone are required.');
    err.status = 422;
    throw err;
  }
  const saleAmount = parseNullableNumber(b.sale_amount);
  if (saleAmount === null || saleAmount < 0) {
    const err = new Error('A valid non-negative sale_amount is required.');
    err.status = 422;
    throw err;
  }

  const now = nowSql();
  const saleCode = await generateStartupCode(tx, 'startup_product_sales', 'SALE');
  const paymentStatus = VALID_SALE_PAYMENT_STATUSES.includes(b.payment_status) ? b.payment_status : 'paid';
  const linkedLeadId = b.linked_lead_id ? Number(b.linked_lead_id) : null;
  let campaignId = b.campaign_id ? Number(b.campaign_id) : null;

  if (linkedLeadId && !campaignId) {
    const leadRow = await tx.queryOne('SELECT campaign_id FROM leads WHERE id = ?', [linkedLeadId]);
    campaignId = leadRow?.campaign_id || null;
  }

  const maintStatus = VALID_CLIENT_MAINTENANCE_STATUSES.includes(b.maintenance_status) ? b.maintenance_status : 'active';
  const defaultRenewal = maintStatus === 'active' ? addMonthsIso(now.slice(0, 10), 12) : null;
  const renewalDate = b.maintenance_renewal_date ? String(b.maintenance_renewal_date).slice(0, 10) : defaultRenewal;
  const siteUrl = b.customer_site_url?.trim() || product.landing_page_url || product.demo_url || null;

  const ins = await tx.execute(
    `INSERT INTO startup_product_sales (
       sale_code, startup_product_id, linked_lead_id, campaign_id,
       buyer_name, buyer_business, buyer_phone, buyer_email,
       plan_type, seats_or_units, sale_amount, payment_status,
       payment_method, reference_number, customer_site_url,
       maintenance_status, maintenance_renewal_date,
       sold_at, sold_by_user_id, notes, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
      siteUrl,
      maintStatus,
      renewalDate,
      now,
      actorUser.id,
      b.notes?.trim() || null,
      now,
    ]
  );

  if (linkedLeadId) {
    await tx.execute(
      `UPDATE leads
       SET lead_status = 'project_won',
           startup_product_id = COALESCE(startup_product_id, ?),
           service_track = 'startup_product',
           updated_at = ?
       WHERE id = ?`,
      [product.id, now, linkedLeadId]
    );
    await logLeadActivity(
      {
        leadId: linkedLeadId,
        actorUserId: actorUser.id,
        type: 'startup_product_sale',
        title: `Product Client Confirmed (${saleCode}): ${product.product_name}`,
        description: `Amount: ₹${saleAmount.toLocaleString('en-IN')} (${paymentStatus.toUpperCase()}) — Saved to Startup Confirm Clients & Product Client Maintenance`,
        metadata: { startup_product_id: product.id, sale_id: ins.insertId },
      },
      tx
    );
  }

  if (campaignId) {
    await tx.execute('UPDATE campaigns SET conversions_count = conversions_count + 1 WHERE id = ?', [campaignId]);
  }

  await recordStartupProductActivity(tx, {
    productId: product.id,
    actorUserId: actorUser.id,
    type: 'product_sale',
    title: `Product Client Confirmed (${saleCode}) — ${b.buyer_name.trim()}`,
    notes: `₹${saleAmount.toLocaleString('en-IN')} · ${b.plan_type || product.pricing_model} · ${paymentStatus.toUpperCase()}`,
  });

  if (paymentStatus === 'paid' && saleAmount > 0) {
    const revPayload = {
      category: 'startup_product_revenue',
      title: `Startup Product Sale: ${product.product_name}`,
      message: `${saleCode} confirmed for ${b.buyer_name.trim()} (₹${saleAmount.toLocaleString('en-IN')}) — synced to Accountant & Startup Clients Maintenance.`,
      actionUrl: '/accountant?tab=clients_revenue&track=startup_product',
      meta: { startup_product_id: product.id, sale_id: ins.insertId, service_track: 'startup_product', amount: saleAmount },
    };
    await notifyRole('accountant', revPayload, tx);
    await notifyRole('finance_employee', revPayload, tx);
    await notifyRole('ceo', revPayload, tx);
  }

  await notifyRole(
    'maintenance_manager',
    {
      category: 'startup_product_client_added',
      title: `New Product Client: ${b.buyer_business?.trim() || b.buyer_name.trim()}`,
      message: `${product.product_name} (${saleCode}) added to Startup Product Clients Maintenance.`,
      actionUrl: '/startup-product-maintenance',
      meta: { startup_product_id: product.id, sale_id: ins.insertId },
    },
    tx
  );

  const sale = await tx.queryOne('SELECT * FROM startup_product_sales WHERE id = ?', [ins.insertId]);
  await logAudit({
    userId: actorUser.id,
    action: 'startup_product_sale.created',
    auditableType: 'StartupProductSale',
    auditableId: sale.id,
    newValues: { sale_code: saleCode, startup_product_id: product.id, sale_amount: saleAmount, payment_status: paymentStatus },
    req,
  });

  return sale;
}
