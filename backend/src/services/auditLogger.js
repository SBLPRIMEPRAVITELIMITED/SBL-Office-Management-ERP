import { getDb } from '../db/client.js';
import { nowSql } from '../utils/crypto.js';

export async function logAudit({
  userId = null,
  action,
  auditableType = null,
  auditableId = null,
  oldValues = null,
  newValues = null,
  req = null,
}, tx = null) {
  const db = tx || (await getDb());
  await db.execute(
    `INSERT INTO audit_logs
     (user_id, action, auditable_type, auditable_id, old_values_json, new_values_json, ip_address, user_agent, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      userId,
      action,
      auditableType,
      auditableId,
      oldValues ? JSON.stringify(oldValues) : null,
      newValues ? JSON.stringify(newValues) : null,
      req?.ip || null,
      req?.get?.('user-agent') || null,
      nowSql(),
    ]
  );
}

export async function logLeadActivity({
  leadId,
  actorUserId = null,
  type,
  title,
  description = null,
  metadata = null,
}, tx = null) {
  const db = tx || (await getDb());
  await db.execute(
    `INSERT INTO lead_activities
     (lead_id, actor_user_id, activity_type, title, description, metadata_json, occurred_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      leadId,
      actorUserId,
      type,
      title,
      description,
      metadata ? JSON.stringify(metadata) : null,
      nowSql(),
    ]
  );
}

export async function notifyUser({ userId, category, title, message, actionUrl = null, meta = null }, tx = null) {
  if (!userId) return;
  const db = tx || (await getDb());
  await db.execute(
    `INSERT INTO notifications (user_id, category, title, message, action_url, meta_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [userId, category, title, message, actionUrl, meta ? JSON.stringify(meta) : null, nowSql()]
  );
}

export async function notifyRole(roleSlug, payload, tx = null) {
  const db = tx || (await getDb());
  const users = await db.query(
    `SELECT u.id FROM users u
     INNER JOIN role_user ru ON ru.user_id = u.id
     INNER JOIN roles r ON r.id = ru.role_id
     WHERE u.is_active = 1 AND r.slug = ?`,
    [roleSlug]
  );
  for (const u of users) {
    await notifyUser({ ...payload, userId: u.id }, db);
  }
}
