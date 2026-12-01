import { withTransaction } from '../db/client.js';
import { addDaysSql, nowSql } from '../utils/crypto.js';
import {
  MAINTENANCE_PLAN_MONTHS,
  VALID_MAINTENANCE_PLANS,
  VALID_MAINTENANCE_STATUSES,
  VALID_TRACKS,
  addMonthsIso,
  normalizeDateStr,
  parseNullableNumber,
} from '../utils/trackAccess.js';
import { logLeadActivity, notifyRole, notifyUser } from './auditLogger.js';
import { captureLead } from './leadCaptureService.js';

export const VALID_IT_TRACKS = VALID_TRACKS;

export const TRACK_LABELS = {
  web_developer: 'Web Developer',
  app_developer: 'App Developer',
  ai_agent_developer: 'AI Agent Automation Developer',
  startup_product: 'IT Startup Ideas & Products',
};

const TRACK_PREFIX = {
  web_developer: 'WEB',
  app_developer: 'APP',
  ai_agent_developer: 'AI',
  startup_product: 'PRD',
};

const TRACK_DEFAULT_TECH = {
  web_developer: 'React.js + Node.js + MySQL 8',
  app_developer: 'Flutter / React Native + REST API',
  ai_agent_developer: 'Gemini / LLM Agents + Node.js / Python + Webhooks',
  startup_product: 'React.js + Node.js + MySQL / SaaS Product Stack',
};

export async function listTrackDevelopers(db) {
  return db.query(
    `SELECT DISTINCT u.id, u.name, u.email, r.slug AS role_slug, r.name AS role_name
     FROM users u
     INNER JOIN role_user ru ON ru.user_id = u.id
     INNER JOIN roles r ON r.id = ru.role_id
     WHERE u.is_active = 1 AND r.slug IN ('web_developer', 'app_developer', 'ai_agent_developer', 'developer')
     ORDER BY u.name ASC`
  );
}

async function generateItProjectCode(tx, track) {
  const prefix = TRACK_PREFIX[track] || 'DEV';
  const row = await tx.queryOne('SELECT COUNT(*) AS cnt FROM it_projects WHERE service_track = ?', [track]);
  const seq = Number(row?.cnt || 0) + 1;
  const suffix = Math.random().toString(36).slice(2, 5).toUpperCase();
  return `ZIP-${prefix}-${String(seq).padStart(3, '0')}-${suffix}`;
}

async function resolveTrackRecipients(tx, serviceTrack, explicitDeveloperId) {
  const trackUsers = await tx.query(
    `SELECT DISTINCT u.id, u.name
     FROM users u
     INNER JOIN role_user ru ON ru.user_id = u.id
     INNER JOIN roles r ON r.id = ru.role_id
     WHERE u.is_active = 1 AND r.slug = ?
     ORDER BY u.id ASC`,
    [serviceTrack]
  );

  let assigneeId = explicitDeveloperId ? Number(explicitDeveloperId) : null;
  if (!assigneeId && trackUsers.length > 0) {
    assigneeId = trackUsers[0].id;
  }
  if (!assigneeId) {
    const fallback = await tx.queryOne(
      `SELECT u.id FROM users u
       INNER JOIN role_user ru ON ru.user_id = u.id
       INNER JOIN roles r ON r.id = ru.role_id
       WHERE u.is_active = 1 AND r.slug = 'developer'
       ORDER BY u.id ASC LIMIT 1`
    );
    assigneeId = fallback?.id || null;
  }

  const notifyIds = new Set(trackUsers.map((u) => u.id));
  if (assigneeId) notifyIds.add(assigneeId);
  return { assigneeId, notifyIds: Array.from(notifyIds) };
}

export async function syncConfirmedClientToDeveloper(
  tx,
  {
    linkedProjectId = null,
    leadId = null,
    serviceTrack,
    businessName,
    clientName,
    clientPhone = null,
    clientEmail = null,
    projectTitle,
    totalRequirements,
    techStack = null,
    deliveryTimeline = null,
    assignedDeveloperId = null,
    maintenancePlan = 'none',
    maintenanceStatus = null,
    maintenanceAmount = null,
    maintenanceStartDate = null,
    maintenanceRenewalDate = null,
    maintenanceNotes = null,
    confirmedAmount = null,
    salesUser,
  }
) {
  if (!VALID_IT_TRACKS.includes(serviceTrack)) {
    return null;
  }

  const cleanBusiness = String(businessName || clientName || 'Confirmed Client').trim();
  const cleanClient = String(clientName || businessName || 'Client').trim();
  const cleanTitle = String(projectTitle || `${cleanBusiness} Project`).trim();
  const cleanReqs = String(totalRequirements || cleanTitle).trim();
  const safePlan = VALID_MAINTENANCE_PLANS.includes(maintenancePlan) ? maintenancePlan : 'none';
  const maintStatus = VALID_MAINTENANCE_STATUSES.includes(maintenanceStatus)
    ? maintenanceStatus
    : safePlan === 'none'
      ? 'inactive'
      : 'active';
  const resolvedTech = techStack?.trim() || TRACK_DEFAULT_TECH[serviceTrack] || null;
  const now = nowSql();
  const todayIso = now.slice(0, 10);
  const safeMaintAmount = parseNullableNumber(maintenanceAmount);
  const startDate = normalizeDateStr(maintenanceStartDate) || (maintStatus === 'active' ? todayIso : null);
  const renewalDate =
    normalizeDateStr(maintenanceRenewalDate)
    || (maintStatus === 'active' && MAINTENANCE_PLAN_MONTHS[safePlan]
      ? addMonthsIso(startDate || todayIso, MAINTENANCE_PLAN_MONTHS[safePlan])
      : null);

  const { assigneeId, notifyIds } = await resolveTrackRecipients(tx, serviceTrack, assignedDeveloperId);

  let existing = linkedProjectId
    ? await tx.queryOne('SELECT * FROM it_projects WHERE linked_project_id = ?', [linkedProjectId])
    : null;

  let itProject;
  if (existing) {
    await tx.execute(
      `UPDATE it_projects
       SET service_track = ?, business_name = ?, client_name = ?, client_phone = ?, client_email = ?,
           project_title = ?, total_requirements = ?, tech_stack = ?, delivery_timeline = ?,
           assigned_developer_id = COALESCE(?, assigned_developer_id),
           confirmed_amount = COALESCE(?, confirmed_amount),
           confirmed_by_user_id = COALESCE(confirmed_by_user_id, ?),
           confirmed_at = COALESCE(confirmed_at, ?),
           maintenance_plan = ?, maintenance_status = ?,
           maintenance_amount = COALESCE(?, maintenance_amount),
           maintenance_start_date = COALESCE(?, maintenance_start_date),
           maintenance_renewal_date = COALESCE(?, maintenance_renewal_date),
           maintenance_notes = COALESCE(?, maintenance_notes),
           updated_at = ?
       WHERE id = ?`,
      [
        serviceTrack,
        cleanBusiness,
        cleanClient,
        clientPhone || existing.client_phone,
        clientEmail || existing.client_email,
        cleanTitle,
        cleanReqs,
        resolvedTech,
        deliveryTimeline || existing.delivery_timeline,
        assigneeId,
        confirmedAmount !== null && confirmedAmount !== undefined ? Number(confirmedAmount) : null,
        salesUser.id,
        now,
        safePlan,
        maintStatus,
        safeMaintAmount,
        startDate,
        renewalDate,
        maintenanceNotes || null,
        now,
        existing.id,
      ]
    );
    itProject = await tx.queryOne('SELECT * FROM it_projects WHERE id = ?', [existing.id]);
  } else {
    const code = await generateItProjectCode(tx, serviceTrack);
    const ins = await tx.execute(
      `INSERT INTO it_projects (
         project_code, linked_project_id, service_track, business_name, client_name, client_phone, client_email,
         project_title, total_requirements, tech_stack, delivery_timeline, assigned_developer_id,
         delivery_status, confirmed_amount, confirmed_by_user_id, confirmed_at,
         maintenance_plan, maintenance_status, maintenance_amount, maintenance_start_date, maintenance_renewal_date, maintenance_notes,
         created_by_user_id, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed_pending_start', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        code,
        linkedProjectId || null,
        serviceTrack,
        cleanBusiness,
        cleanClient,
        clientPhone || null,
        clientEmail || null,
        cleanTitle,
        cleanReqs,
        resolvedTech,
        deliveryTimeline || null,
        assigneeId,
        confirmedAmount !== null && confirmedAmount !== undefined ? Number(confirmedAmount) : null,
        salesUser.id,
        now,
        safePlan,
        maintStatus,
        safeMaintAmount,
        startDate,
        renewalDate,
        maintenanceNotes || null,
        salesUser.id,
        now,
        now,
      ]
    );
    itProject = await tx.queryOne('SELECT * FROM it_projects WHERE id = ?', [ins.insertId]);
  }

  if (linkedProjectId) {
    await tx.execute(
      `UPDATE projects
       SET service_track = ?, developer_id = COALESCE(?, developer_id), requirements_summary = ?
       WHERE id = ?`,
      [serviceTrack, assigneeId, cleanReqs, linkedProjectId]
    );
  }

  for (const uid of notifyIds) {
    await notifyUser(
      {
        userId: uid,
        category: 'confirmed_client',
        title: `New Confirmed Client (${TRACK_LABELS[serviceTrack]}): ${cleanBusiness}`,
        message: `${cleanTitle} (${itProject.project_code}) confirmed by ${salesUser.name}. Review requirements and click Start Project.`,
        actionUrl: `/it-developers/projects/${itProject.id}`,
        meta: { it_project_id: itProject.id, service_track: serviceTrack, linked_project_id: linkedProjectId },
      },
      tx
    );
  }

  // Immediately push commercial price & maintenance details to Manager Dashboard under the exact project role
  const priceLabel = confirmedAmount !== null && confirmedAmount !== undefined
    ? `₹${Number(confirmedAmount).toLocaleString('en-IN')}`
    : 'Amount TBD';
  const amcLabel = safePlan !== 'none'
    ? ` · AMC: ${safePlan.toUpperCase()}${safeMaintAmount ? ` (₹${safeMaintAmount.toLocaleString('en-IN')})` : ''}`
    : '';
  await notifyRole(
    'manager',
    {
      category: 'sales_project_for_manager',
      title: `Sales Price & Maintenance (${TRACK_LABELS[serviceTrack]}): ${cleanBusiness}`,
      message: `${cleanTitle} (${itProject.project_code}) confirmed at ${priceLabel}${amcLabel} by ${salesUser.name}. Tracked on Manager Dashboard.`,
      actionUrl: `/manager?track=${serviceTrack}`,
      meta: { it_project_id: itProject.id, service_track: serviceTrack, linked_project_id: linkedProjectId },
    },
    tx
  );

  await tx.execute(
    `INSERT INTO audit_logs (user_id, action, auditable_type, auditable_id, new_values_json)
     VALUES (?, 'it_project.confirmed_from_sales', 'it_project', ?, ?)`,
    [
      salesUser.id,
      itProject.id,
      JSON.stringify({
        project_code: itProject.project_code,
        service_track: serviceTrack,
        business_name: cleanBusiness,
        linked_project_id: linkedProjectId,
      }),
    ]
  );

  if (leadId) {
    await logLeadActivity(
      {
        leadId,
        actorUserId: salesUser.id,
        type: 'client_confirmed_to_developer',
        title: `Confirmed client sent to ${TRACK_LABELS[serviceTrack]}`,
        description: `${itProject.project_code}: ${cleanTitle}`,
        metadata: { it_project_id: itProject.id, service_track: serviceTrack },
      },
      tx
    );
  }

  return itProject;
}

export async function finalizeSalesLead(leadId, salesExec, data, externalTx = null) {
  const runner = async (tx) => {
    const lead = await tx.queryOne('SELECT * FROM leads WHERE id = ?', [leadId]);
    if (!lead) throw new Error('Lead not found.');

    const proposal = await tx.queryOne('SELECT * FROM project_proposals WHERE lead_id = ? ORDER BY version DESC LIMIT 1', [lead.id]);
    const proposedAmount = Number(data.proposed_amount ?? proposal?.proposed_amount ?? lead.expected_budget_amount ?? 0);
    const finalAmount = Number(data.final_amount);
    const discount = Math.max(0, proposedAmount - finalAmount);

    const maxQ = await tx.queryOne('SELECT COALESCE(MAX(id), 0) AS max_id FROM quotations');
    const year = new Date().getUTCFullYear();
    const quoteNumber = `QT-${year}-${String(Number(maxQ.max_id) + 1).padStart(5, '0')}`;

    const qRes = await tx.execute(
      `INSERT INTO quotations
       (quotation_number, lead_id, project_proposal_id, sales_executive_id, proposed_amount, final_amount,
        discount_amount, negotiation_status, customer_approval_status, final_sales_status, notes, valid_until)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        quoteNumber,
        lead.id,
        proposal?.id || null,
        salesExec.id,
        proposedAmount,
        finalAmount,
        discount,
        data.negotiation_status || 'initial',
        data.customer_approval_status || 'pending',
        data.final_sales_status,
        data.notes || null,
        data.valid_until || addDaysSql(15).slice(0, 10),
      ]
    );

    const finalStatus = data.final_sales_status;
    const now = nowSql();
    let project = null;
    let itProject = null;

    if (finalStatus === 'project_won') {
      const requestedTrack = VALID_IT_TRACKS.includes(data.service_track) ? data.service_track : null;
      const totalReqs = String(
        data.total_requirements || data.requirements_summary || lead.requirements_summary || data.notes || ''
      ).trim();

      if (totalReqs) {
        await tx.execute('UPDATE leads SET requirements_summary = ? WHERE id = ?', [totalReqs, lead.id]);
      }

      await tx.execute(
        "UPDATE leads SET lead_status = 'project_won', assigned_sales_exec_id = ?, updated_at = ? WHERE id = ?",
        [salesExec.id, now, lead.id]
      );
      await tx.execute("UPDATE developer_assignments SET status = 'project_won' WHERE lead_id = ?", [lead.id]);
      if (lead.campaign_id) {
        await tx.execute('UPDATE campaigns SET conversions_count = conversions_count + 1 WHERE id = ?', [lead.campaign_id]);
      }

      let divisionId = lead.business_division_id;
      if (!divisionId) {
        const defaultDiv = await tx.queryOne('SELECT id FROM business_divisions WHERE is_active = 1 ORDER BY sort_order ASC LIMIT 1');
        divisionId = defaultDiv?.id;
      }

      const reqRow = await tx.queryOne('SELECT project_name FROM project_requirements WHERE lead_id = ? ORDER BY id DESC LIMIT 1', [lead.id]);
      const modelRow = lead.business_model_id
        ? await tx.queryOne('SELECT name FROM business_models WHERE id = ?', [lead.business_model_id])
        : null;
      const projectName = data.project_name || data.project_title || reqRow?.project_name || `${modelRow?.name || 'Zippy Project'} - ${lead.customer_name}`;

      project = await tx.queryOne('SELECT * FROM projects WHERE lead_id = ?', [lead.id]);
      if (project) {
        await tx.execute(
          `UPDATE projects SET quotation_id = ?, project_name = ?, confirmed_amount = ?,
           service_track = COALESCE(?, service_track),
           requirements_summary = COALESCE(NULLIF(?, ''), requirements_summary),
           advance_payment_status = ?, handover_status = ?, handed_over_at = ?, notes = ? WHERE id = ?`,
          [
            qRes.insertId,
            projectName,
            finalAmount,
            requestedTrack,
            totalReqs,
            data.advance_payment_status || 'unpaid',
            data.handover_status || 'pending_handover',
            data.handover_status === 'handed_over' ? now : project.handed_over_at,
            data.notes || null,
            project.id,
          ]
        );
        project = await tx.queryOne('SELECT * FROM projects WHERE id = ?', [project.id]);
      } else {
        const maxP = await tx.queryOne('SELECT COALESCE(MAX(id), 0) AS max_id FROM projects');
        const projectCode = `PRJ-${year}-${String(Number(maxP.max_id) + 1).padStart(4, '0')}`;
        const pRes = await tx.execute(
          `INSERT INTO projects
           (project_code, lead_id, business_division_id, quotation_id, sales_executive_id, developer_id,
            service_track, project_name, requirements_summary, confirmed_amount, advance_payment_status, handover_status, confirmed_at, handed_over_at, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            projectCode,
            lead.id,
            divisionId,
            qRes.insertId,
            salesExec.id,
            data.assigned_developer_id ? Number(data.assigned_developer_id) : (lead.assigned_developer_id || null),
            requestedTrack,
            projectName,
            totalReqs || projectName,
            finalAmount,
            data.advance_payment_status || 'unpaid',
            data.handover_status || 'pending_handover',
            now,
            data.handover_status === 'handed_over' ? now : null,
            data.notes || null,
          ]
        );
        project = await tx.queryOne('SELECT * FROM projects WHERE id = ?', [pRes.insertId]);
      }

      if (Number(data.advance_amount || 0) > 0) {
        await tx.execute(
          `INSERT INTO payments
           (project_id, lead_id, recorded_by_user_id, payment_type, amount, currency, payment_method, reference_number, status, paid_at)
           VALUES (?, ?, ?, 'advance', ?, 'INR', ?, ?, 'verified', ?)`,
          [project.id, lead.id, salesExec.id, Number(data.advance_amount), data.payment_method || 'bank_transfer', data.payment_reference || null, now]
        );
      }

      if (requestedTrack) {
        itProject = await syncConfirmedClientToDeveloper(tx, {
          linkedProjectId: project.id,
          leadId: lead.id,
          serviceTrack: requestedTrack,
          businessName: data.business_name || lead.customer_name,
          clientName: data.client_name || lead.customer_name,
          clientPhone: data.client_phone || lead.phone_e164,
          clientEmail: data.client_email || lead.email,
          projectTitle: projectName,
          totalRequirements: totalReqs || projectName,
          techStack: data.tech_stack || null,
          deliveryTimeline: data.delivery_timeline || null,
          assignedDeveloperId: data.assigned_developer_id || null,
          maintenancePlan: data.maintenance_plan || 'none',
          maintenanceStatus: data.maintenance_status || null,
          maintenanceAmount: data.maintenance_amount ?? null,
          maintenanceStartDate: data.maintenance_start_date || null,
          maintenanceRenewalDate: data.maintenance_renewal_date || null,
          maintenanceNotes: data.maintenance_notes || null,
          confirmedAmount: finalAmount,
          salesUser: salesExec,
        });
        project = await tx.queryOne('SELECT * FROM projects WHERE id = ?', [project.id]);
      }

      await notifyRole(
        'ceo',
        {
          category: 'project_won',
          title: `Confirmed Client: ${project.project_name}`,
          message: `${project.project_code} confirmed for ₹${finalAmount.toLocaleString('en-IN')} by ${salesExec.name}${requestedTrack ? ` → ${TRACK_LABELS[requestedTrack]}` : ''}.`,
          actionUrl: '/ceo',
          meta: { project_id: project.id, it_project_id: itProject?.id || null },
        },
        tx
      );

      await logLeadActivity(
        {
          leadId: lead.id,
          actorUserId: salesExec.id,
          type: 'project_won',
          title: `Client Confirmed: ${project.project_code}`,
          description: `Confirmed at ₹${finalAmount.toLocaleString('en-IN')} by ${salesExec.name}.`,
          metadata: { project_id: project.id, quotation_id: qRes.insertId, it_project_id: itProject?.id || null },
        },
        tx
      );
    } else {
      const statusMap = {
        project_pending: 'proposal_sent',
        price_negotiation: 'negotiation',
        customer_rejected: 'project_lost',
        followup_required: 'negotiation',
      };
      const mapped = statusMap[finalStatus] || 'negotiation';
      await tx.execute(
        'UPDATE leads SET lead_status = ?, assigned_sales_exec_id = ?, updated_at = ? WHERE id = ?',
        [mapped, salesExec.id, now, lead.id]
      );
      if (finalStatus === 'customer_rejected') {
        await tx.execute("UPDATE developer_assignments SET status = 'project_lost' WHERE lead_id = ?", [lead.id]);
      }

      await logLeadActivity(
        {
          leadId: lead.id,
          actorUserId: salesExec.id,
          type: 'quotation_updated',
          title: `Sales status updated: ${finalStatus}`,
          description: `Quotation ${quoteNumber} for ₹${finalAmount.toLocaleString('en-IN')}`,
          metadata: { quotation_id: qRes.insertId },
        },
        tx
      );
    }

    const quotation = await tx.queryOne('SELECT * FROM quotations WHERE id = ?', [qRes.insertId]);
    return { quotation, project, it_project: itProject };
  };

  return externalTx ? runner(externalTx) : withTransaction(runner);
}

export async function sendProjectToDeveloper(projectId, salesUser, data) {
  if (!VALID_IT_TRACKS.includes(data.service_track)) {
    const err = new Error('service_track must be web_developer, app_developer, ai_agent_developer, or startup_product.');
    err.status = 422;
    throw err;
  }

  return withTransaction(async (tx) => {
    const project = await tx.queryOne(
      `SELECT p.*, l.customer_name, l.phone_e164, l.email, l.requirements_summary AS lead_requirements
       FROM projects p
       LEFT JOIN leads l ON l.id = p.lead_id
       WHERE p.id = ?`,
      [projectId]
    );
    if (!project) {
      const err = new Error('Confirmed project not found.');
      err.status = 404;
      throw err;
    }

    const totalRequirements = String(
      data.total_requirements || project.requirements_summary || project.lead_requirements || project.project_name || ''
    ).trim();

    if (!totalRequirements) {
      const err = new Error('Client requirements are required before sending to Developer Dashboard.');
      err.status = 422;
      throw err;
    }

    const itProject = await syncConfirmedClientToDeveloper(tx, {
      linkedProjectId: project.id,
      leadId: project.lead_id,
      serviceTrack: data.service_track,
      businessName: data.business_name || project.customer_name,
      clientName: data.client_name || project.customer_name,
      clientPhone: data.client_phone || project.phone_e164,
      clientEmail: data.client_email || project.email,
      projectTitle: data.project_title || project.project_name,
      totalRequirements,
      techStack: data.tech_stack || null,
      deliveryTimeline: data.delivery_timeline || null,
      assignedDeveloperId: data.assigned_developer_id || null,
      maintenancePlan: data.maintenance_plan || 'none',
      maintenanceStatus: data.maintenance_status || null,
      maintenanceAmount: data.maintenance_amount ?? null,
      maintenanceStartDate: data.maintenance_start_date || null,
      maintenanceRenewalDate: data.maintenance_renewal_date || null,
      maintenanceNotes: data.maintenance_notes || null,
      confirmedAmount: project.confirmed_amount,
      salesUser,
    });

    const updatedProject = await tx.queryOne('SELECT * FROM projects WHERE id = ?', [project.id]);
    return { project: updatedProject, it_project: itProject };
  });
}

export async function confirmDirectClient(salesUser, data) {
  const clientName = String(data.client_name || data.customer_name || '').trim();
  const businessName = String(data.business_name || clientName).trim();
  const phone = String(data.client_phone || data.phone || '').trim();
  const projectTitle = String(data.project_title || data.project_name || '').trim();
  const totalRequirements = String(data.total_requirements || '').trim();
  const confirmedAmount = Number(data.confirmed_amount ?? data.final_amount ?? 0);

  if (!clientName || !phone || !projectTitle || !totalRequirements) {
    const err = new Error('client_name, client_phone, project_title, and total_requirements are required.');
    err.status = 422;
    throw err;
  }

  return withTransaction(async (tx) => {
    let divisionId = data.business_division_id ? Number(data.business_division_id) : null;
    if (!divisionId) {
      const div = await tx.queryOne("SELECT id FROM business_divisions WHERE code = 'IT_SERVICES' AND is_active = 1 LIMIT 1")
        || await tx.queryOne('SELECT id FROM business_divisions WHERE is_active = 1 ORDER BY sort_order ASC LIMIT 1');
      divisionId = div?.id || null;
    }

    const { lead } = await captureLead(
      {
        customer_name: clientName,
        phone,
        email: data.client_email || data.email || null,
        business_division_id: divisionId,
        service_track: data.service_track && VALID_IT_TRACKS.includes(data.service_track) ? data.service_track : null,
        source_code: 'manual',
        requirements_summary: totalRequirements,
        expected_budget_amount: confirmedAmount,
        qualification_status: 'qualified',
        qualified_at: nowSql(),
        lead_status: 'project_won',
      },
      tx
    );

    const finalized = await finalizeSalesLead(
      lead.id,
      salesUser,
      {
        project_name: projectTitle,
        business_name: businessName,
        client_name: clientName,
        client_phone: lead.phone_e164,
        client_email: data.client_email || data.email || null,
        proposed_amount: confirmedAmount,
        final_amount: confirmedAmount,
        negotiation_status: 'agreed',
        customer_approval_status: 'approved',
        final_sales_status: 'project_won',
        advance_payment_status: data.advance_payment_status || 'unpaid',
        advance_amount: data.advance_amount || 0,
        handover_status: data.service_track && VALID_IT_TRACKS.includes(data.service_track) ? 'handed_over' : 'pending_handover',
        service_track: data.service_track || null,
        total_requirements: totalRequirements,
        tech_stack: data.tech_stack || null,
        delivery_timeline: data.delivery_timeline || null,
        assigned_developer_id: data.assigned_developer_id || null,
        maintenance_plan: data.maintenance_plan || 'none',
        maintenance_status: data.maintenance_status || null,
        maintenance_amount: data.maintenance_amount ?? null,
        maintenance_start_date: data.maintenance_start_date || null,
        maintenance_renewal_date: data.maintenance_renewal_date || null,
        maintenance_notes: data.maintenance_notes || null,
        notes: data.notes || null,
      },
      tx
    );

    return { lead, ...finalized };
  });
}
