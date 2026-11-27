import { getDb, withTransaction } from '../db/client.js';
import { nowSql } from '../utils/crypto.js';
import { logLeadActivity, notifyUser } from './auditLogger.js';

export const DEVELOPER_STATUSES = {
  new_discussion_request: 'New Discussion Request',
  assigned: 'Assigned',
  contacting_customer: 'Contacting Customer',
  requirement_collection: 'Requirement Collection',
  requirements_completed: 'Requirements Completed',
  proposal_preparation: 'Proposal Preparation',
  proposal_sent: 'Proposal Sent',
  customer_confirmation_pending: 'Customer Confirmation Pending',
  project_won: 'Project Won',
  project_lost: 'Project Lost',
};

export async function requestDeveloperDiscussion(lead, triggeredBy = null, tx = null) {
  const runner = async (db) => {
    const existing = await db.queryOne(
      'SELECT * FROM developer_assignments WHERE lead_id = ? ORDER BY id DESC LIMIT 1',
      [lead.id]
    );
    if (existing) return existing;

    const dev = await db.queryOne(
      `SELECT u.id, u.name,
         (SELECT COUNT(*) FROM developer_assignments da
          WHERE da.developer_id = u.id AND da.status NOT IN ('project_won', 'project_lost')) AS active_cnt
       FROM users u
       INNER JOIN role_user ru ON ru.user_id = u.id
       INNER JOIN roles r ON r.id = ru.role_id
       LEFT JOIN employees e ON e.user_id = u.id
       WHERE u.is_active = 1 AND r.slug = 'developer'
       ORDER BY COALESCE(e.is_available_for_dev, 0) DESC, active_cnt ASC, u.id ASC
       LIMIT 1`
    );

    const status = dev ? 'assigned' : 'new_discussion_request';
    const now = nowSql();

    const insertRes = await db.execute(
      `INSERT INTO developer_assignments
       (lead_id, developer_id, assigned_by_user_id, status, priority, assigned_at, created_at)
       VALUES (?, ?, ?, ?, 1, ?, ?)`,
      [lead.id, dev?.id || null, triggeredBy?.id || null, status, dev ? now : null, now]
    );
    const assignmentId = insertRes.insertId;

    await db.execute(
      `UPDATE leads SET developer_discussion_required = 1, assigned_developer_id = ?,
       lead_status = 'developer_discussion_requested', updated_at = ? WHERE id = ?`,
      [dev?.id || null, now, lead.id]
    );

    if (dev) {
      await db.execute(
        `INSERT INTO lead_assignments (lead_id, assigned_to_user_id, assigned_by_user_id, role_context, status, notes, assigned_at)
         VALUES (?, ?, ?, 'developer', 'active', 'Customer requested developer discussion.', ?)`,
        [lead.id, dev.id, triggeredBy?.id || null, now]
      );

      const div = lead.business_division_id
        ? await db.queryOne('SELECT name FROM business_divisions WHERE id = ?', [lead.business_division_id])
        : null;

      await notifyUser(
        {
          userId: dev.id,
          category: 'developer_discussion',
          title: `Developer Discussion Requested: ${lead.customer_name}`,
          message: `${lead.lead_code} (${div?.name || 'General'}) requested technical discussion.`,
          actionUrl: `/developer/assignments/${assignmentId}`,
          meta: { lead_id: lead.id, developer_assignment_id: assignmentId },
        },
        db
      );
    }

    await logLeadActivity(
      {
        leadId: lead.id,
        actorUserId: triggeredBy?.id || null,
        type: 'developer_discussion_requested',
        title: 'Developer discussion requested',
        description: dev ? `Assigned to developer ${dev.name}.` : 'Queued in Developer Dashboard.',
        metadata: { developer_assignment_id: assignmentId },
      },
      db
    );

    return db.queryOne('SELECT * FROM developer_assignments WHERE id = ?', [assignmentId]);
  };

  return tx ? runner(tx) : withTransaction(runner);
}

export async function updateDeveloperStatus(assignmentId, status, actor) {
  if (!DEVELOPER_STATUSES[status]) {
    throw new Error(`Invalid developer status: ${status}`);
  }
  const db = await getDb();
  const assignment = await db.queryOne('SELECT * FROM developer_assignments WHERE id = ?', [assignmentId]);
  if (!assignment) throw new Error('Developer assignment not found.');

  const completedAt = ['requirements_completed', 'project_won', 'project_lost'].includes(status)
    ? nowSql()
    : assignment.completed_at;

  await db.execute(
    'UPDATE developer_assignments SET status = ?, completed_at = ? WHERE id = ?',
    [status, completedAt, assignment.id]
  );

  if (status === 'proposal_sent') {
    await db.execute("UPDATE leads SET lead_status = 'proposal_sent', updated_at = ? WHERE id = ?", [nowSql(), assignment.lead_id]);
  }

  await logLeadActivity({
    leadId: assignment.lead_id,
    actorUserId: actor.id,
    type: 'developer_status_changed',
    title: `Developer status updated: ${DEVELOPER_STATUSES[status]}`,
    description: `Changed from ${assignment.status} to ${status} by ${actor.name}.`,
    metadata: { developer_assignment_id: assignment.id },
  });

  return db.queryOne('SELECT * FROM developer_assignments WHERE id = ?', [assignment.id]);
}

export async function addDeveloperDiscussion(assignmentId, developer, data) {
  const db = await getDb();
  const assignment = await db.queryOne('SELECT * FROM developer_assignments WHERE id = ?', [assignmentId]);
  if (!assignment) throw new Error('Developer assignment not found.');

  const now = nowSql();
  const res = await db.execute(
    `INSERT INTO developer_discussions
     (developer_assignment_id, lead_id, developer_id, discussion_channel, summary, technical_notes, discussed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [assignment.id, assignment.lead_id, developer.id, data.discussion_channel || 'phone', data.summary, data.technical_notes || null, now]
  );

  await logLeadActivity({
    leadId: assignment.lead_id,
    actorUserId: developer.id,
    type: 'developer_discussion_logged',
    title: 'Developer discussion note added',
    description: data.summary,
    metadata: { discussion_id: res.insertId },
  });

  return db.queryOne('SELECT * FROM developer_discussions WHERE id = ?', [res.insertId]);
}

export async function submitRequirementsAndProposal(assignmentId, developer, data, uploadedFile = null) {
  return withTransaction(async (tx) => {
    const assignment = await tx.queryOne('SELECT * FROM developer_assignments WHERE id = ?', [assignmentId]);
    if (!assignment) throw new Error('Developer assignment not found.');

    const lead = await tx.queryOne('SELECT * FROM leads WHERE id = ?', [assignment.lead_id]);
    const div = lead.business_division_id
      ? await tx.queryOne('SELECT name FROM business_divisions WHERE id = ?', [lead.business_division_id])
      : null;

    const existingReq = await tx.queryOne('SELECT * FROM project_requirements WHERE developer_assignment_id = ?', [assignment.id]);
    const docPath = uploadedFile ? uploadedFile.filename : existingReq?.proposal_document_path || null;

    let features = data.required_features || [];
    if (typeof features === 'string') {
      features = features.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    }

    const now = nowSql();
    let reqId = existingReq?.id;
    if (existingReq) {
      await tx.execute(
        `UPDATE project_requirements SET
           customer_name = ?, customer_phone = ?, business_division_name = ?, project_name = ?,
           project_description = ?, required_features_json = ?, technology_preferences = ?,
           expected_budget = ?, delivery_timeline = ?, additional_requirements = ?,
           developer_notes = ?, proposed_price = ?, proposal_document_path = ?, submitted_to_sales_at = ?
         WHERE id = ?`,
        [
          data.customer_name || lead.customer_name,
          data.customer_phone || lead.phone_e164,
          data.business_division_name || div?.name || 'General',
          data.project_name,
          data.project_description,
          JSON.stringify(features),
          data.technology_preferences || null,
          data.expected_budget || lead.expected_budget_amount || null,
          data.delivery_timeline || null,
          data.additional_requirements || null,
          data.developer_notes || null,
          data.proposed_price || null,
          docPath,
          now,
          existingReq.id,
        ]
      );
    } else {
      const ins = await tx.execute(
        `INSERT INTO project_requirements
         (developer_assignment_id, lead_id, developer_id, customer_name, customer_phone, business_division_name,
          project_name, project_description, required_features_json, technology_preferences, expected_budget,
          delivery_timeline, additional_requirements, developer_notes, proposed_price, proposal_document_path, submitted_to_sales_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          assignment.id,
          lead.id,
          developer.id,
          data.customer_name || lead.customer_name,
          data.customer_phone || lead.phone_e164,
          data.business_division_name || div?.name || 'General',
          data.project_name,
          data.project_description,
          JSON.stringify(features),
          data.technology_preferences || null,
          data.expected_budget || lead.expected_budget_amount || null,
          data.delivery_timeline || null,
          data.additional_requirements || null,
          data.developer_notes || null,
          data.proposed_price || null,
          docPath,
          now,
        ]
      );
      reqId = ins.insertId;
    }

    if (data.proposed_price) {
      const maxVer = await tx.queryOne('SELECT COALESCE(MAX(version), 0) AS max_ver FROM project_proposals WHERE project_requirement_id = ?', [reqId]);
      const nextVer = Number(maxVer.max_ver) + 1;
      await tx.execute(
        `INSERT INTO project_proposals
         (project_requirement_id, lead_id, created_by_user_id, version, title, scope_summary, proposed_amount, currency, document_path, status, sent_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'INR', ?, 'submitted', ?)`,
        [reqId, lead.id, developer.id, nextVer, `${data.project_name} - Technical Proposal v${nextVer}`, data.project_description, Number(data.proposed_price), docPath, now]
      );
    }

    const nextAssignStatus = data.proposed_price ? 'proposal_sent' : 'requirements_completed';
    await tx.execute('UPDATE developer_assignments SET status = ?, completed_at = ? WHERE id = ?', [nextAssignStatus, now, assignment.id]);
    await tx.execute("UPDATE leads SET lead_status = 'proposal_sent', updated_at = ? WHERE id = ?", [now, lead.id]);

    if (lead.assigned_sales_exec_id) {
      await notifyUser(
        {
          userId: lead.assigned_sales_exec_id,
          category: 'requirements_submitted',
          title: `Developer Submitted Scope: ${data.project_name}`,
          message: `Proposed price: ₹${Number(data.proposed_price || 0).toLocaleString('en-IN')}. Ready for final customer negotiation.`,
          actionUrl: `/sales/leads/${lead.id}`,
          meta: { lead_id: lead.id, project_requirement_id: reqId },
        },
        tx
      );
    }

    await logLeadActivity(
      {
        leadId: lead.id,
        actorUserId: developer.id,
        type: 'requirements_submitted',
        title: `Requirements & proposal submitted: ${data.project_name}`,
        description: `Proposed Price: ₹${Number(data.proposed_price || 0).toLocaleString('en-IN')}. Timeline: ${data.delivery_timeline || 'TBD'}`,
        metadata: { project_requirement_id: reqId },
      },
      tx
    );

    return tx.queryOne('SELECT * FROM project_requirements WHERE id = ?', [reqId]);
  });
}
