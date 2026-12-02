import { getDb, withTransaction } from '../db/client.js';
import { nowSql } from '../utils/crypto.js';
import { DSA_MARKETING_TARGET, TRACK_TO_SALES_ROLE, inferLeadServiceTrack } from '../utils/trackAccess.js';
import { logLeadActivity, notifyRole } from './auditLogger.js';
import { DSA_CAMPAIGN_TRACK, pushDsaLeadToDsaApp } from './dsaLeadForwardService.js';

const TRACK_LABELS = {
  web_developer: 'Web Developer',
  app_developer: 'App Developer',
  ai_agent_developer: 'AI Agent Automation',
  startup_product: 'IT Startup Ideas & Products',
  dsa_loan: 'DSA Campaign Leads Portal',
};

function buildDsaMeta(data = {}, existingJson = null) {
  let prev = {};
  if (existingJson) {
    try {
      prev = typeof existingJson === 'object' ? existingJson : JSON.parse(existingJson);
    } catch {
      prev = {};
    }
  }
  const merged = { ...prev };
  const assignIfVal = (key, val) => {
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      merged[key] = typeof val === 'string' ? val.trim() : val;
    }
  };
  assignIfVal('loan_type', data.loan_type || data.loanType);
  assignIfVal('city_location', data.city_location || data.area || data.city);
  assignIfVal('employment_type', data.employment_type || data.employmentType);
  assignIfVal('business_or_employer_name', data.business_or_employer_name || data.businessOrEmployerName);
  assignIfVal('monthly_income', data.monthly_income ?? data.monthlyIncome);
  assignIfVal('whatsapp_number', data.whatsapp_number || data.whatsappNumber);
  assignIfVal('source_code', data.source_code);
  assignIfVal('platform', data.platform);
  assignIfVal('campaign_name', data.campaign_name || data.campaignName);
  return Object.keys(merged).length ? JSON.stringify(merged) : null;
}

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
    let source = await tx.queryOne('SELECT * FROM lead_sources WHERE code = ?', [sourceCode]);
    if (!source && sourceCode === 'referral') {
      await tx.execute(
        "INSERT INTO lead_sources (code, name, channel_type, is_active) VALUES ('referral', 'Referral / Other Campaign', 'referral', 1)"
      );
      source = await tx.queryOne('SELECT * FROM lead_sources WHERE code = ?', [sourceCode]);
    }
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

    const startupProductId = data.startup_product_id
      ? Number(data.startup_product_id)
      : campaign?.startup_product_id || null;

    const serviceTrack = inferLeadServiceTrack({
      explicitTrack: data.service_track,
      campaignTrack: campaign?.service_track,
      startupProductId,
      divisionCode: data.division_code || divRow?.code,
      modelCode: modelRow?.code,
      requirementsSummary: data.requirements_summary || campaign?.name || null,
      allowDsaTarget: true,
    });
    const isDsaLead = serviceTrack === DSA_MARKETING_TARGET;
    const targetDivisionId = isDsaLead ? null : divisionId;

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
      const nextIsDsa = isDsaLead || existing.service_track === DSA_MARKETING_TARGET;
      const mergedDsaMeta = nextIsDsa ? buildDsaMeta(data, existing.dsa_loan_meta_json) : existing.dsa_loan_meta_json;
      await tx.execute(
        `UPDATE leads SET
           business_division_id = CASE WHEN COALESCE(service_track, ?) = ? THEN NULL ELSE COALESCE(business_division_id, ?) END,
           campaign_id = COALESCE(campaign_id, ?),
           service_track = COALESCE(service_track, ?),
           startup_product_id = COALESCE(startup_product_id, ?),
           requirements_summary = COALESCE(NULLIF(requirements_summary, ''), ?),
           expected_budget_amount = COALESCE(expected_budget_amount, ?),
           dsa_loan_meta_json = COALESCE(?, dsa_loan_meta_json),
           dsa_sync_status = CASE WHEN COALESCE(service_track, ?) = ? THEN COALESCE(dsa_sync_status, 'pending') ELSE dsa_sync_status END,
           updated_at = ?
         WHERE id = ?`,
        [
          serviceTrack,
          DSA_MARKETING_TARGET,
          targetDivisionId,
          campaign?.id || null,
          serviceTrack,
          startupProductId,
          data.requirements_summary || null,
          data.expected_budget_amount || data.requested_amount || null,
          mergedDsaMeta,
          serviceTrack,
          DSA_MARKETING_TARGET,
          nowSql(),
          existing.id,
        ]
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
      return { lead: updated, created: false };
    }

    const maxRow = await tx.queryOne('SELECT COALESCE(MAX(id), 0) AS max_id FROM leads');
    const year = new Date().getUTCFullYear();
    const leadCode = `ZIP-${year}-${String(Number(maxRow.max_id) + 1).padStart(6, '0')}`;
    const now = nowSql();
    const dsaMetaJson = isDsaLead ? buildDsaMeta(data) : null;

    const insertRes = await tx.execute(
      `INSERT INTO leads
       (lead_code, customer_name, phone_raw, phone_e164, email, preferred_language,
        business_division_id, business_model_id, service_id, lead_source_id, campaign_id, service_track, startup_product_id,
        external_lead_id, gclid, requirements_summary, expected_budget_range, expected_budget_amount,
        preferred_contact_time, qualification_status, lead_status, consent_status, dsa_sync_status, dsa_loan_meta_json, enquired_at, qualified_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        leadCode,
        data.customer_name || 'WhatsApp Customer',
        data.phone,
        phoneE164,
        data.email || null,
        data.preferred_language || 'en',
        targetDivisionId,
        data.business_model_id || null,
        data.service_id || null,
        source.id,
        campaign?.id || null,
        serviceTrack,
        startupProductId,
        data.external_lead_id || null,
        data.gclid || null,
        data.requirements_summary || null,
        data.expected_budget_range || null,
        data.expected_budget_amount ?? data.requested_amount ?? null,
        data.preferred_contact_time || null,
        data.qualification_status || 'new',
        data.lead_status || 'new',
        data.consent_status || 'opted_in',
        isDsaLead ? 'pending' : null,
        dsaMetaJson,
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

    if (serviceTrack && !isDsaLead && data.lead_status !== 'project_won') {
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
    }

    const lead = await tx.queryOne('SELECT * FROM leads WHERE id = ?', [leadId]);
    return { lead, created: true };
  };

  const result = externalTx ? await runner(externalTx) : await withTransaction(runner);
  let dsaSync = null;
  if (
    !externalTx &&
    result.lead?.service_track === DSA_CAMPAIGN_TRACK &&
    (result.created || result.lead.dsa_sync_status !== 'synced')
  ) {
    dsaSync = await pushDsaLeadToDsaApp(result.lead.id, data);
    const db = await getDb();
    result.lead = (await db.queryOne('SELECT * FROM leads WHERE id = ?', [result.lead.id])) || result.lead;
  }
  return { ...result, dsa_sync: dsaSync };
}
