import { getDb, withTransaction } from '../db/client.js';
import { addHoursSql, addMinutesSql, nowSql } from '../utils/crypto.js';
import { logLeadActivity, notifyUser } from './auditLogger.js';
import { requestDeveloperDiscussion } from './developerWorkflowService.js';

export async function createTenMinuteTask(lead) {
  return withTransaction(async (tx) => {
    const existing = await tx.queryOne(
      "SELECT * FROM calling_tasks WHERE lead_id = ? AND status IN ('pending', 'in_progress', 'overdue') LIMIT 1",
      [lead.id]
    );
    if (existing) return existing;

    const div = lead.business_division_id
      ? await tx.queryOne('SELECT name, default_sla_minutes FROM business_divisions WHERE id = ?', [lead.business_division_id])
      : null;
    const slaMinutes = Number(div?.default_sla_minutes || 10);

    const telecaller = await tx.queryOne(
      `SELECT u.id, u.name,
         (SELECT COUNT(*) FROM calling_tasks ct
          WHERE ct.assigned_telecaller_id = u.id AND ct.status IN ('pending', 'in_progress', 'overdue')) AS active_cnt
       FROM users u
       INNER JOIN role_user ru ON ru.user_id = u.id
       INNER JOIN roles r ON r.id = ru.role_id
       LEFT JOIN employees e ON e.user_id = u.id
       WHERE u.is_active = 1 AND r.slug = 'sales_telecaller'
       ORDER BY COALESCE(e.is_available_for_calls, 0) DESC, active_cnt ASC, u.id ASC
       LIMIT 1`
    );

    const qualifiedDate = lead.qualified_at ? new Date(`${lead.qualified_at.replace(' ', 'T')}Z`) : new Date();
    const qualifiedAtSql = nowSql(qualifiedDate);
    const dueAtSql = addMinutesSql(slaMinutes, qualifiedDate);
    const now = nowSql();

    const res = await tx.execute(
      `INSERT INTO calling_tasks
       (lead_id, assigned_telecaller_id, qualified_at, due_at, status, is_overdue, priority, created_at)
       VALUES (?, ?, ?, ?, 'pending', 0, 1, ?)`,
      [lead.id, telecaller?.id || null, qualifiedAtSql, dueAtSql, now]
    );

    await tx.execute(
      "UPDATE leads SET assigned_telecaller_id = ?, lead_status = 'calling_pending', updated_at = ? WHERE id = ?",
      [telecaller?.id || null, now, lead.id]
    );

    if (telecaller) {
      await tx.execute(
        `INSERT INTO lead_assignments (lead_id, assigned_to_user_id, role_context, status, notes, assigned_at)
         VALUES (?, ?, 'telecaller', 'active', ?, ?)`,
        [lead.id, telecaller.id, `Auto-assigned for ${slaMinutes}-minute SLA call.`, now]
      );

      await notifyUser(
        {
          userId: telecaller.id,
          category: 'calling_sla',
          title: `10-Min Call Task: ${lead.customer_name}`,
          message: `${lead.lead_code} (${div?.name || 'General'}) must be called within ${slaMinutes} minutes.`,
          actionUrl: `/telecaller/leads/${lead.id}`,
          meta: { lead_id: lead.id, calling_task_id: res.insertId },
        },
        tx
      );
    }

    await logLeadActivity(
      {
        leadId: lead.id,
        type: 'calling_task_created',
        title: `10-minute calling SLA created (Due ${dueAtSql} UTC)`,
        description: telecaller ? `Assigned to ${telecaller.name}.` : 'Awaiting telecaller assignment.',
      },
      tx
    );

    return tx.queryOne('SELECT * FROM calling_tasks WHERE id = ?', [res.insertId]);
  });
}

export async function startCallTask(taskId, actor) {
  const db = await getDb();
  const task = await db.queryOne('SELECT * FROM calling_tasks WHERE id = ?', [taskId]);
  if (!task) throw new Error('Calling task not found.');

  if (!task.call_started_at) {
    await db.execute("UPDATE calling_tasks SET call_started_at = ?, status = 'in_progress' WHERE id = ?", [nowSql(), task.id]);
    await logLeadActivity({
      leadId: task.lead_id,
      actorUserId: actor.id,
      type: 'call_started',
      title: 'Sales call initiated',
      description: `Started by ${actor.name}.`,
      metadata: { calling_task_id: task.id },
    });
  }

  return db.queryOne('SELECT * FROM calling_tasks WHERE id = ?', [task.id]);
}

export async function completeCallTask(taskId, actor, data) {
  return withTransaction(async (tx) => {
    const task = await tx.queryOne('SELECT * FROM calling_tasks WHERE id = ?', [taskId]);
    if (!task) throw new Error('Calling task not found.');

    const lead = await tx.queryOne('SELECT * FROM leads WHERE id = ?', [task.lead_id]);
    const startedAt = task.call_started_at || nowSql();
    const endedAt = nowSql();
    const startMs = new Date(`${startedAt.replace(' ', 'T')}Z`).getTime();
    const endMs = new Date(`${endedAt.replace(' ', 'T')}Z`).getTime();
    const duration = Math.max(1, Math.round((endMs - startMs) / 1000));
    const devRequired = Boolean(Number(data.developer_discussion_required) || data.developer_discussion_required === true);

    await tx.execute(
      "UPDATE calling_tasks SET call_started_at = ?, call_completed_at = ?, status = 'completed' WHERE id = ?",
      [startedAt, endedAt, task.id]
    );

    const logRes = await tx.execute(
      `INSERT INTO call_logs
       (calling_task_id, lead_id, telecaller_id, outcome, is_project_interested, is_price_acceptable,
        expected_budget, developer_discussion_required, additional_requirements, notes, recording_path, started_at, ended_at, duration_seconds)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        task.id,
        lead.id,
        actor.id,
        data.outcome,
        data.is_project_interested ?? null,
        data.is_price_acceptable ?? null,
        data.expected_budget || null,
        devRequired ? 1 : 0,
        data.additional_requirements || null,
        data.notes || null,
        data.recording_path || null,
        startedAt,
        endedAt,
        duration,
      ]
    );

    let nextLeadStatus = data.outcome;
    let consentStatus = lead.consent_status;

    if (data.outcome === 'do_not_contact') {
      nextLeadStatus = 'do_not_contact';
      consentStatus = 'do_not_contact';
      await tx.execute(
        `INSERT INTO customer_consents (lead_id, phone_e164, channel, consent_type, status, source_reference, recorded_at)
         VALUES (?, ?, 'calling', 'calling', 'dnc', ?, ?)`,
        [lead.id, lead.phone_e164, `Telecaller marked DNC (${actor.name})`, endedAt]
      );
    } else if (data.outcome === 'not_interested' || data.outcome === 'invalid_number') {
      nextLeadStatus = 'not_interested';
    } else if (['callback_required', 'need_more_info', 'no_answer'].includes(data.outcome)) {
      nextLeadStatus = 'callback_required';
      await tx.execute(
        `INSERT INTO sales_followups (lead_id, user_id, followup_type, scheduled_at, status, notes)
         VALUES (?, ?, 'call', ?, 'pending', ?)`,
        [lead.id, actor.id, data.callback_at || addHoursSql(2), data.notes || `Follow-up from call outcome: ${data.outcome}`]
      );
    }

    let salesExecId = lead.assigned_sales_exec_id;
    if (['interested', 'highly_interested'].includes(data.outcome) && !salesExecId) {
      const exec = await tx.queryOne(
        `SELECT u.id FROM users u
         INNER JOIN role_user ru ON ru.user_id = u.id
         INNER JOIN roles r ON r.id = ru.role_id
         WHERE u.is_active = 1 AND r.slug = 'sales_executive'
         ORDER BY u.id ASC LIMIT 1`
      );
      if (exec) {
        salesExecId = exec.id;
        await notifyUser(
          {
            userId: exec.id,
            category: 'sales_lead_ready',
            title: `Interested Lead: ${lead.customer_name}`,
            message: `${lead.lead_code} marked ${data.outcome} by ${actor.name}. Developer discussion: ${devRequired ? 'YES' : 'NO'}.`,
            actionUrl: `/sales/leads/${lead.id}`,
            meta: { lead_id: lead.id },
          },
          tx
        );
      }
    }

    await tx.execute(
      `UPDATE leads SET
         expected_budget_amount = COALESCE(?, expected_budget_amount),
         developer_discussion_required = ?,
         lead_status = ?,
         consent_status = ?,
         assigned_sales_exec_id = ?,
         updated_at = ?
       WHERE id = ?`,
      [data.expected_budget || null, devRequired ? 1 : 0, nextLeadStatus, consentStatus, salesExecId, endedAt, lead.id]
    );

    await logLeadActivity(
      {
        leadId: lead.id,
        actorUserId: actor.id,
        type: 'call_completed',
        title: `Call completed: ${data.outcome}`,
        description: `${data.notes || ''}${devRequired ? ' [Developer Discussion Requested]' : ''}`.trim(),
        metadata: { call_log_id: logRes.insertId, developer_discussion_required: devRequired },
      },
      tx
    );

    if (devRequired) {
      const updatedLead = await tx.queryOne('SELECT * FROM leads WHERE id = ?', [lead.id]);
      await requestDeveloperDiscussion(updatedLead, actor, tx);
    }

    return tx.queryOne('SELECT * FROM call_logs WHERE id = ?', [logRes.insertId]);
  });
}

export async function processOverdueCallingTasks() {
  const db = await getDb();
  const overdueTasks = await db.query(
    `SELECT ct.*, l.lead_code, l.customer_name
     FROM calling_tasks ct
     INNER JOIN leads l ON l.id = ct.lead_id
     WHERE ct.status = 'pending' AND ct.is_overdue = 0 AND ct.due_at < ?`,
    [nowSql()]
  );

  if (overdueTasks.length === 0) return 0;

  const manager = await db.queryOne(
    `SELECT u.id, u.name FROM users u
     INNER JOIN role_user ru ON ru.user_id = u.id
     INNER JOIN roles r ON r.id = ru.role_id
     WHERE u.is_active = 1 AND r.slug = 'sales_manager'
     ORDER BY u.id ASC LIMIT 1`
  );

  const now = nowSql();
  for (const task of overdueTasks) {
    await db.execute(
      "UPDATE calling_tasks SET is_overdue = 1, status = 'overdue', escalated_to_manager_id = ?, escalated_at = ? WHERE id = ?",
      [manager?.id || null, now, task.id]
    );
    await db.execute("UPDATE leads SET lead_status = 'calling_overdue', updated_at = ? WHERE id = ?", [now, task.lead_id]);

    if (manager) {
      await notifyUser(
        {
          userId: manager.id,
          category: 'sla_escalation',
          title: `OVERDUE 10-Min SLA Escalation: ${task.lead_code}`,
          message: `${task.customer_name} missed the 10-minute calling window (due ${task.due_at}).`,
          actionUrl: '/sales',
          meta: { lead_id: task.lead_id, calling_task_id: task.id },
        },
        db
      );
    }

    await logLeadActivity(
      {
        leadId: task.lead_id,
        type: 'sla_overdue_escalated',
        title: '10-minute SLA missed & escalated',
        description: manager ? `Escalated to Sales Manager ${manager.name}.` : 'Marked overdue.',
        metadata: { calling_task_id: task.id },
      },
      db
    );
  }

  return overdueTasks.length;
}
