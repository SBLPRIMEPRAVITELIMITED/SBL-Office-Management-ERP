import { Router } from 'express';
import { getDb } from '../db/client.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { logAudit, notifyRole, notifyUser } from '../services/auditLogger.js';
import {
  VALID_CLIENT_MAINTENANCE_STATUSES,
  generateStartupCode,
  recordStartupProductActivity,
} from '../services/startupProductService.js';
import { listItDevelopers, nowSql } from '../utils/trackAccess.js';

const router = Router();
router.use(
  authenticate,
  requireRole(
    'maintenance_manager',
    'manager',
    'sales_manager',
    'sales_executive',
    'developer',
    'web_developer',
    'app_developer',
    'ai_agent_developer'
  )
);

const VALID_ISSUE_TYPES = ['site_issue', 'bug_fix', 'downtime_alert', 'feature_tweak', 'renewal_support', 'general'];
const VALID_TICKET_PRIORITIES = ['low', 'medium', 'high', 'critical'];
const VALID_TICKET_STATUSES = ['open', 'in_progress', 'resolved', 'closed'];

router.get('/dashboard', async (req, res, next) => {
  try {
    const db = await getDb();
    const productIdFilter = req.query.product_id ? Number(req.query.product_id) : null;
    const statusFilter = req.query.maintenance_status ? String(req.query.maintenance_status) : '';
    const search = req.query.search ? String(req.query.search).trim().toLowerCase() : '';
    const onlyOpenIssues = req.query.only_open_issues === '1' || req.query.only_open_issues === 'true';

    const [clientsRaw, ticketsRaw, products, developers] = await Promise.all([
      db.query(
        `SELECT s.*,
                sp.product_code, sp.product_name, sp.product_type, sp.landing_page_url AS product_default_url,
                u.name AS sold_by_name,
                c.name AS campaign_name,
                l.lead_code,
                (SELECT COUNT(*) FROM startup_product_client_tickets t WHERE t.sale_id = s.id AND t.status IN ('open', 'in_progress')) AS open_tickets_count,
                (SELECT COUNT(*) FROM startup_product_client_tickets t WHERE t.sale_id = s.id) AS total_tickets_count
         FROM startup_product_sales s
         INNER JOIN startup_products sp ON sp.id = s.startup_product_id
         LEFT JOIN users u ON u.id = s.sold_by_user_id
         LEFT JOIN campaigns c ON c.id = s.campaign_id
         LEFT JOIN leads l ON l.id = s.linked_lead_id
         ORDER BY s.sold_at DESC, s.id DESC`
      ),
      db.query(
        `SELECT t.*,
                s.sale_code, s.buyer_name, s.buyer_business, s.buyer_phone, s.buyer_email, s.customer_site_url,
                sp.product_code, sp.product_name, sp.product_type,
                du.name AS assigned_developer_name,
                ru.name AS reported_by_name
         FROM startup_product_client_tickets t
         INNER JOIN startup_product_sales s ON s.id = t.sale_id
         INNER JOIN startup_products sp ON sp.id = t.startup_product_id
         LEFT JOIN users du ON du.id = t.assigned_developer_id
         LEFT JOIN users ru ON ru.id = t.reported_by_user_id
         ORDER BY CASE WHEN t.status IN ('open', 'in_progress') THEN 0 ELSE 1 END ASC, t.updated_at DESC, t.id DESC`
      ),
      db.query('SELECT id, product_code, product_name, product_type, stage FROM startup_products ORDER BY id DESC'),
      listItDevelopers(db),
    ]);

    const clientsAll = clientsRaw.map((c) => ({
      ...c,
      sale_amount: Number(c.sale_amount || 0),
      open_tickets_count: Number(c.open_tickets_count || 0),
      total_tickets_count: Number(c.total_tickets_count || 0),
      maintenance_status: c.maintenance_status || 'active',
    }));

    const filteredClients = clientsAll.filter((c) => {
      if (productIdFilter && Number(c.startup_product_id) !== productIdFilter) return false;
      if (statusFilter && VALID_CLIENT_MAINTENANCE_STATUSES.includes(statusFilter) && c.maintenance_status !== statusFilter) {
        return false;
      }
      if (onlyOpenIssues && c.open_tickets_count === 0) return false;
      if (search) {
        const hay = [
          c.sale_code,
          c.buyer_name,
          c.buyer_business,
          c.buyer_phone,
          c.buyer_email,
          c.product_name,
          c.customer_site_url,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    const filteredTickets = productIdFilter
      ? ticketsRaw.filter((t) => Number(t.startup_product_id) === productIdFilter)
      : ticketsRaw;

    const stats = {
      total_customers: clientsAll.length,
      active_support: clientsAll.filter((c) => c.maintenance_status === 'active').length,
      paused_or_expired: clientsAll.filter((c) => ['paused', 'expired', 'inactive'].includes(c.maintenance_status)).length,
      open_tickets: ticketsRaw.filter((t) => ['open', 'in_progress'].includes(t.status)).length,
      resolved_tickets: ticketsRaw.filter((t) => ['resolved', 'closed'].includes(t.status)).length,
      customers_with_issues: clientsAll.filter((c) => c.open_tickets_count > 0).length,
    };

    res.json({
      stats,
      clients: filteredClients,
      tickets: filteredTickets,
      products,
      developers,
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/clients/:saleId', async (req, res, next) => {
  try {
    const db = await getDb();
    const saleId = Number(req.params.saleId);
    const existing = await db.queryOne('SELECT * FROM startup_product_sales WHERE id = ?', [saleId]);
    if (!existing) return res.status(404).json({ error: 'Confirmed product client not found.' });

    const b = req.body || {};
    const nextMaintStatus =
      b.maintenance_status && VALID_CLIENT_MAINTENANCE_STATUSES.includes(b.maintenance_status)
        ? b.maintenance_status
        : existing.maintenance_status || 'active';

    await db.execute(
      `UPDATE startup_product_sales
       SET customer_site_url = ?, maintenance_status = ?, maintenance_renewal_date = ?, notes = ?
       WHERE id = ?`,
      [
        b.customer_site_url !== undefined ? (b.customer_site_url?.trim() || null) : existing.customer_site_url,
        nextMaintStatus,
        b.maintenance_renewal_date !== undefined
          ? (b.maintenance_renewal_date ? String(b.maintenance_renewal_date).slice(0, 10) : null)
          : existing.maintenance_renewal_date,
        b.notes !== undefined ? (b.notes?.trim() || null) : existing.notes,
        saleId,
      ]
    );

    const updated = await db.queryOne('SELECT * FROM startup_product_sales WHERE id = ?', [saleId]);
    res.json({ client: updated, message: `Updated support settings for ${updated.buyer_business || updated.buyer_name}.` });
  } catch (err) {
    next(err);
  }
});

router.post('/clients/:saleId/tickets', async (req, res, next) => {
  try {
    const db = await getDb();
    const saleId = Number(req.params.saleId);
    const sale = await db.queryOne(
      `SELECT s.*, sp.product_name, sp.lead_developer_id
       FROM startup_product_sales s
       INNER JOIN startup_products sp ON sp.id = s.startup_product_id
       WHERE s.id = ?`,
      [saleId]
    );
    if (!sale) return res.status(404).json({ error: 'Product customer not found.' });

    const b = req.body || {};
    if (!b.title?.trim()) {
      return res.status(422).json({ error: 'Issue title is required.' });
    }

    const issueType = VALID_ISSUE_TYPES.includes(b.issue_type) ? b.issue_type : 'site_issue';
    const priority = VALID_TICKET_PRIORITIES.includes(b.priority) ? b.priority : 'medium';
    const assignee = b.assigned_developer_id ? Number(b.assigned_developer_id) : sale.lead_developer_id || null;
    const now = nowSql();
    const ticketCode = await generateStartupCode(db, 'startup_product_client_tickets', 'PTK');

    const ins = await db.execute(
      `INSERT INTO startup_product_client_tickets (
         ticket_code, sale_id, startup_product_id, issue_type, priority,
         title, description, site_url, status, assigned_developer_id,
         reported_by_user_id, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?, ?, ?)`,
      [
        ticketCode,
        sale.id,
        sale.startup_product_id,
        issueType,
        priority,
        b.title.trim(),
        b.description?.trim() || null,
        b.site_url?.trim() || sale.customer_site_url || null,
        assignee,
        req.user.id,
        now,
        now,
      ]
    );

    const ticket = await db.queryOne('SELECT * FROM startup_product_client_tickets WHERE id = ?', [ins.insertId]);

    await recordStartupProductActivity(db, {
      productId: sale.startup_product_id,
      actorUserId: req.user.id,
      type: 'client_issue_ticket',
      title: `Customer Issue (${ticketCode}): ${b.title.trim()}`,
      notes: `${sale.buyer_business || sale.buyer_name} · Priority: ${priority.toUpperCase()}`,
    });

    const notifyPayload = {
      category: 'startup_client_issue',
      title: `Product Client Issue (${ticketCode}): ${sale.buyer_business || sale.buyer_name}`,
      message: `${sale.product_name} — ${b.title.trim()}`,
      actionUrl: '/startup-product-maintenance',
      meta: { ticket_id: ticket.id, sale_id: sale.id, startup_product_id: sale.startup_product_id },
    };
    await notifyRole('developer', notifyPayload, db);
    await notifyRole('maintenance_manager', notifyPayload, db);
    if (assignee && assignee !== req.user.id) {
      await notifyUser({ userId: assignee, ...notifyPayload }, db);
    }

    await logAudit({
      userId: req.user.id,
      action: 'startup_product_client_ticket.created',
      auditableType: 'StartupProductClientTicket',
      auditableId: ticket.id,
      newValues: { ticket_code: ticketCode, sale_id: sale.id, title: ticket.title },
      req,
    });

    res.status(201).json({
      ticket,
      message: `Created client maintenance ticket ${ticketCode} for ${sale.buyer_business || sale.buyer_name}.`,
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/tickets/:ticketId', async (req, res, next) => {
  try {
    const db = await getDb();
    const ticketId = Number(req.params.ticketId);
    const existing = await db.queryOne('SELECT * FROM startup_product_client_tickets WHERE id = ?', [ticketId]);
    if (!existing) return res.status(404).json({ error: 'Ticket not found.' });

    const b = req.body || {};
    const nextStatus = b.status && VALID_TICKET_STATUSES.includes(b.status) ? b.status : existing.status;
    const nextPriority = b.priority && VALID_TICKET_PRIORITIES.includes(b.priority) ? b.priority : existing.priority;
    const now = nowSql();
    const resolvedAt = ['resolved', 'closed'].includes(nextStatus) ? existing.resolved_at || now : null;

    await db.execute(
      `UPDATE startup_product_client_tickets
       SET status = ?, priority = ?, assigned_developer_id = ?, resolution_notes = ?, updated_at = ?, resolved_at = ?
       WHERE id = ?`,
      [
        nextStatus,
        nextPriority,
        b.assigned_developer_id !== undefined ? (b.assigned_developer_id ? Number(b.assigned_developer_id) : null) : existing.assigned_developer_id,
        b.resolution_notes !== undefined ? (b.resolution_notes?.trim() || null) : existing.resolution_notes,
        now,
        resolvedAt,
        ticketId,
      ]
    );

    const updated = await db.queryOne('SELECT * FROM startup_product_client_tickets WHERE id = ?', [ticketId]);
    res.json({ ticket: updated, message: `Ticket ${updated.ticket_code} updated (${nextStatus.replace(/_/g, ' ').toUpperCase()}).` });
  } catch (err) {
    next(err);
  }
});

export default router;
