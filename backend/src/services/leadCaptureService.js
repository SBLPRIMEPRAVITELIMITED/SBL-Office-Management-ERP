import { withTransaction } from '../db/client.js';
import { nowSql } from '../utils/crypto.js';
import { DSA_LOAN_TRACK, TRACK_TO_SALES_ROLE, inferLeadServiceTrack } from '../utils/trackAccess.js';
import { logLeadActivity, notifyRole } from './auditLogger.js';
import { createOrSyncDsaLoanCase, inferLoanType } from './dsaLoanService.js';

const TRACK_LABELS = {
  web_developer: 'Web Developer',
  app_developer: 'App Developer',
  ai_agent_developer: 'AI Agent Automation',
  dsa_loan: 'DSA Loan Services',
};

export function normalizePhone(rawPhone) {
  const trimmed = String(rawPhone || '').trim();
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D+/g, '');
  if (!digits) return trimmed;
  if (hasPlus) return `+${digits}`;
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  return `+${digits}`;
}

export async function captureLead(data, externalTx = null) {
  const runner = async (tx) => {
    const phoneE164 = normalizePhone(data.phone);
    const sourceCode = data.source_code || 'website_form';
    const source = await tx.queryOne('SELECT * FROM lead_sources WHERE code = ?', [sourceCode]);
    if (!source) {
      throw new Error(`Invalid lead source code: ${sourceCode}`);
    }

    let divisionId = data.business_division_id || null;
    if (!divisionId && data.division_code) {
      const div = await tx.queryOne('SELECT id FROM business_divisions WHERE code = ?', [data.division_code]);
      divisionId = div?.id || null;
    }

    let campaign = null;
    if (data.campaign_id) {
      campaign = await tx.queryOne('SELECT * FROM campaigns WHERE id = ?', [data.campaign_id]);
    } else if (data.utm_campaign) {
      campaign = await tx.queryOne('SELECT * FROM campaigns WHERE utm_campaign = ?', [data.utm_campaign]);
    } else if (data.external_campaign_id) {
      campaign = await tx.queryOne('SELECT * FROM campaigns WHERE external_campaign_id = ?', [data.external_campaign_id]);
    }

    if (!divisionId && campaign?.business_division_id) {
      divisionId = campaign.business_division_id;
    }

    const divRow = divisionId
      ? await tx.queryOne('SELECT code FROM business_divisions WHERE id = ?', [divisionId])
      : null;

    const modelRow = data.business_model_id
      ? await tx.queryOne('SELECT code FROM business_models WHERE id = ?', [data.business_model_id])
      : null;

    const serviceTrack = inferLeadServiceTrack({
      explicitTrack: data.service_track,
      campaignTrack: campaign?.service_track,
      divisionCode: data.division_code || divRow?.code,
      modelCode: modelRow?.code,
      requirementsSummary: data.requirements_summary || campaign?.name || null,
    });

    // 1. Deduplicate by exact external_lead_id
    if (data.external_lead_id) {
      const byExt = await tx.queryOne('SELECT * FROM leads WHERE external_lead_id = ?', [data.external_lead_id]);
      if (byExt) {
        await logLeadActivity(
          {
            leadId: byExt.id,
            type: 'duplicate_enquiry_merged',
            title: 'Duplicate external enquiry matched',
            description: `Matched existing lead via external ID ${data.external_lead_id} from ${source.name}.`,
          },
          tx
        );
        return { lead: byExt, created: false };
      }
    }

    // 2. Deduplicate active open leads on normalized phone + division
    const existing = divisionId
      ? await tx.queryOne(
          `SELECT * FROM leads
           WHERE phone_e164 = ?
             AND lead_status NOT IN ('project_won', 'project_lost', 'not_interested', 'do_not_contact')
             AND (business_division_id = ? OR business_division_id IS NULL)
           ORDER BY id DESC LIMIT 1`,
          [phoneE164, divisionId]
        )
      : await tx.queryOne(
          `SELECT * FROM leads
           WHERE phone_e164 = ?
             AND lead_status NOT IN ('project_won', 'project_lost', 'not_interested', 'do_not_contact')
           ORDER BY id DESC LIMIT 1`,
          [phoneE164]
        );

    if (existing) {
      await tx.execute(
        `UPDATE leads SET
           business_division_id = COALESCE(business_division_id, ?),
           campaign_id = COALESCE(campaign_id, ?),
           service_track = COALESCE(service_track, ?),
           requirements_summary = COALESCE(NULLIF(requirements_summary, ''), ?),
           updated_at = ?
         WHERE id = ?`,
        [divisionId, campaign?.id || null, serviceTrack, data.requirements_summary || null, nowSql(), existing.id]
      );

      await logLeadActivity(
        {
          leadId: existing.id,
          type: 'repeat_enquiry',
          title: 'Repeat customer enquiry linked',
          description: `New enquiry from ${source.name} merged into active lead ${existing.lead_code}.`,
          metadata: { source: sourceCode, campaign_id: campaign?.id || null },
        },
        tx
      );
      const updated = await tx.queryOne('SELECT * FROM leads WHERE id = ?', [existing.id]);
      if ((updated?.service_track === DSA_LOAN_TRACK || serviceTrack === DSA_LOAN_TRACK) && updated) {
        await createOrSyncDsaLoanCase(
          tx,
          {
            linked_lead_id: updated.id,
            customer_name: updated.customer_name,
            customer_phone: updated.phone_e164 || updated.phone_raw,
            customer_email: updated.email,
            loan_type: data.loan_type || inferLoanType(data.requirements_summary || updated.requirements_summary),
            requested_amount: data.expected_budget_amount ?? updated.expected_budget_amount ?? 0,
            bank_nbfc_partner: data.bank_nbfc_partner || null,
            source_channel: sourceCode,
            requirements_notes: data.requirements_summary || updated.requirements_summary,
          },
          null
        );
      }
      return { lead: updated, created: false };
    }

    const maxRow = await tx.queryOne('SELECT COALESCE(MAX(id), 0) AS max_id FROM leads');
    const year = new Date().getUTCFullYear();
    const leadCode = `ZIP-${year}-${String(Number(maxRow.max_id) + 1).padStart(6, '0')}`;
    const now = nowSql();

    const insertRes = await tx.execute(
      `INSERT INTO leads
       (lead_code, customer_name, phone_raw, phone_e164, email, preferred_language,
        business_division_id, business_model_id, service_id, lead_source_id, campaign_id, service_track,
        external_lead_id, gclid, requirements_summary, expected_budget_range, expected_budget_amount,
        preferred_contact_time, qualification_status, lead_status, consent_status, enquired_at, qualified_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        leadCode,
        data.customer_name || 'WhatsApp Customer',
        data.phone,
        phoneE164,
        data.email || null,
        data.preferred_language || 'en',
        divisionId,
        data.business_model_id || null,
        data.service_id || null,
        source.id,
        campaign?.id || null,
        serviceTrack,
        data.external_lead_id || null,
        data.gclid || null,
        data.requirements_summary || null,
        data.expected_budget_range || null,
        data.expected_budget_amount || null,
        data.preferred_contact_time || null,
        data.qualification_status || 'new',
        data.lead_status || 'new',
        data.consent_status || 'opted_in',
        now,
        data.qualified_at || null,
        now,
        now,
      ]
    );

    const leadId = insertRes.insertId;

    await tx.execute(
      `INSERT INTO customer_consents
       (lead_id, phone_e164, channel, consent_type, status, source_reference, recorded_at, ip_address)
       VALUES (?, ?, ?, 'marketing', ?, ?, ?, ?)`,
      [
        leadId,
        phoneE164,
        source.channel_type,
        data.consent_status === 'opted_out' ? 'revoked' : 'granted',
        data.source_reference || source.name,
        now,
        data.ip_address || null,
      ]
    );

    if (campaign) {
      await tx.execute('UPDATE campaigns SET leads_count = leads_count + 1 WHERE id = ?', [campaign.id]);
    }

    await logLeadActivity(
      {
        leadId,
        type: 'lead_created',
        title: `Lead captured via ${source.name}${serviceTrack ? ` (${TRACK_LABELS[serviceTrack]})` : ''}`,
        description: campaign ? `Attributed to campaign: ${campaign.name}` : null,
        metadata: { source_code: sourceCode, service_track: serviceTrack },
      },
      tx
    );

    if (serviceTrack && data.lead_status !== 'project_won') {
      const routePayload = {
        category: 'ad_lead_routed_to_sales',
        title: `New ${TRACK_LABELS[serviceTrack]} Lead (${source.name})`,
        message: `${data.customer_name || phoneE164} (${leadCode}) routed to Sales Dashboard under ${TRACK_LABELS[serviceTrack]}.`,
        actionUrl: `/sales?track=${serviceTrack}`,
        meta: { lead_id: leadId, service_track: serviceTrack, campaign_id: campaign?.id || null },
      };
      await notifyRole('sales_executive', routePayload, tx);
      await notifyRole('sales_manager', routePayload, tx);
      if (TRACK_TO_SALES_ROLE[serviceTrack]) {
        await notifyRole(TRACK_TO_SALES_ROLE[serviceTrack], routePayload, tx);
      }
      if (serviceTrack === DSA_LOAN_TRACK) {
        await notifyRole(
          'dsa_loan_officer',
          {
            ...routePayload,
            actionUrl: '/dsa-loans',
          },
          tx
        );
      }
    }

    const lead = await tx.queryOne('SELECT * FROM leads WHERE id = ?', [leadId]);
    if (serviceTrack === DSA_LOAN_TRACK && lead) {
      await createOrSyncDsaLoanCase(
        tx,
        {
          linked_lead_id: lead.id,
          customer_name: lead.customer_name,
          customer_phone: lead.phone_e164 || lead.phone_raw,
          customer_email: lead.email,
          loan_type: data.loan_type || inferLoanType(lead.requirements_summary),
          requested_amount: data.expected_budget_amount ?? lead.expected_budget_amount ?? 0,
          bank_nbfc_partner: data.bank_nbfc_partner || null,
          source_channel: sourceCode,
          requirements_notes: lead.requirements_summary,
        },
        null
      );
    }
    return { lead, created: true };
  };
  return externalTx ? runner(externalTx) : withTransaction(runner);
}
