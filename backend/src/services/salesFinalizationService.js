import { withTransaction } from '../db/client.js';
import { addDaysSql, nowSql } from '../utils/crypto.js';
import { logLeadActivity, notifyRole } from './auditLogger.js';

export async function finalizeSalesLead(leadId, salesExec, data) {
  return withTransaction(async (tx) => {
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

    if (finalStatus === 'project_won') {
      await tx.execute(
        "UPDATE leads SET lead_status = 'project_won', assigned_sales_exec_id = ?, updated_at = ? WHERE id = ?",
        [salesExec.id, now, lead.id]
      );
      await tx.execute("UPDATE developer_assignments SET status = 'project_won' WHERE lead_id = ?", [lead.id]);
      if (lead.campaign_id) {
        await tx.execute('UPDATE campaigns SET conversions_count = conversions_count + 1 WHERE id = ?', [lead.campaign_id]);
      }

      const reqRow = await tx.queryOne('SELECT project_name FROM project_requirements WHERE lead_id = ? ORDER BY id DESC LIMIT 1', [lead.id]);
      const modelRow = lead.business_model_id
        ? await tx.queryOne('SELECT name FROM business_models WHERE id = ?', [lead.business_model_id])
        : null;
      const projectName = data.project_name || reqRow?.project_name || `${modelRow?.name || 'Zippy Project'} - ${lead.customer_name}`;

      let project = await tx.queryOne('SELECT * FROM projects WHERE lead_id = ?', [lead.id]);
      if (project) {
        await tx.execute(
          `UPDATE projects SET quotation_id = ?, project_name = ?, confirmed_amount = ?,
           advance_payment_status = ?, handover_status = ?, handed_over_at = ?, notes = ? WHERE id = ?`,
          [
            qRes.insertId,
            projectName,
            finalAmount,
            data.advance_payment_status || 'unpaid',
            data.handover_status || 'pending_handover',
            data.handover_status === 'handed_over' ? now : project.handed_over_at,
            data.notes || null,
            project.id,
          ]
        );
      } else {
        const maxP = await tx.queryOne('SELECT COALESCE(MAX(id), 0) AS max_id FROM projects');
        const projectCode = `PRJ-${year}-${String(Number(maxP.max_id) + 1).padStart(4, '0')}`;
        const pRes = await tx.execute(
          `INSERT INTO projects
           (project_code, lead_id, business_division_id, quotation_id, sales_executive_id, developer_id,
            project_name, confirmed_amount, advance_payment_status, handover_status, confirmed_at, handed_over_at, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            projectCode,
            lead.id,
            lead.business_division_id,
            qRes.insertId,
            salesExec.id,
            lead.assigned_developer_id || null,
            projectName,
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

      await notifyRole(
        'ceo',
        {
          category: 'project_won',
          title: `New Project Won: ${project.project_name}`,
          message: `${project.project_code} confirmed for ₹${finalAmount.toLocaleString('en-IN')} by ${salesExec.name}.`,
          actionUrl: '/ceo',
          meta: { project_id: project.id },
        },
        tx
      );

      await logLeadActivity(
        {
          leadId: lead.id,
          actorUserId: salesExec.id,
          type: 'project_won',
          title: `Project Won: ${project.project_code}`,
          description: `Confirmed at ₹${finalAmount.toLocaleString('en-IN')} by ${salesExec.name}.`,
          metadata: { project_id: project.id, quotation_id: qRes.insertId },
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

    return tx.queryOne('SELECT * FROM quotations WHERE id = ?', [qRes.insertId]);
  });
}
