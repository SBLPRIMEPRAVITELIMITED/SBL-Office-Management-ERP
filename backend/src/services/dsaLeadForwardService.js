import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { getDb } from '../db/client.js';
import { nowSql } from '../utils/crypto.js';
import { logLeadActivity } from './auditLogger.js';

export const DSA_CAMPAIGN_TRACK = 'dsa_loan';

let dsaAppUrlOverride = null;
let dsaSyncFetchOverride = null;

export function setDsaAppUrlOverride(url) {
  dsaAppUrlOverride = url ? String(url).replace(/\/+$/, '') : null;
}

export function setDsaSyncFetchOverride(fn) {
  dsaSyncFetchOverride = fn || null;
}

export function getDsaAppUrl() {
  return (dsaAppUrlOverride || env.dsaAppUrl || 'https://reasoned-peachpuff-dog-80.hostingersite.com').replace(/\/+$/, '');
}

export function verifyDsaSyncKey(provided) {
  if (!provided || !env.dsaSyncKey) return false;
  const bufA = Buffer.from(String(provided).trim(), 'utf8');
  const bufB = Buffer.from(String(env.dsaSyncKey).trim(), 'utf8');
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

export function normalizeDsaSourceChannel(sourceCode, campaignPlatform) {
  const s = String(sourceCode || '').trim().toLowerCase();
  const p = String(campaignPlatform || '').trim().toLowerCase();
  if (s === 'whatsapp' || p === 'whatsapp') return 'whatsapp';
  if (s === 'facebook_lead_ad' || p === 'facebook') return 'facebook_ads';
  if (s === 'instagram_lead_ad' || p === 'instagram') return 'instagram_ads';
  if (s === 'google_ads' || p === 'google_ads') return 'google_ads';
  if (s === 'website_form' || p === 'website') return 'website';
  if (s === 'referral' || p === 'referral') return 'referral';
  if (s === 'manual' || p === 'manual') return 'manual';
  return 'api';
}

export function inferDsaLoanType(text = '') {
  const raw = String(text || '').toLowerCase();
  if (/(home loan|housing|flat|villa|house)/.test(raw)) return 'Home Loans';
  if (/(lap|loan against property|mortgage|property)/.test(raw)) return 'Loan Against Property (LAP)';
  if (/(working capital|cc|od|overdraft|cash credit)/.test(raw)) return 'Working Capital (CC / OD)';
  if (/(business|msme|udyam|commercial|machinery|equipment)/.test(raw)) return 'Business MSME Loans';
  if (/(vehicle|car loan|auto loan|truck)/.test(raw)) return 'Vehicle & Commercial Loans';
  if (/(education|student|abroad)/.test(raw)) return 'Education Loans (India / Abroad)';
  if (/(balance transfer|top-up|topup)/.test(raw)) return 'Balance Transfer + Top-Up';
  if (/(gold loan|gold)/.test(raw)) return 'Gold & Instant Top-Up';
  if (/(personal)/.test(raw)) return 'Personal Loans';
  return 'Home Loans';
}

export function parseDsaMeta(metaJson) {
  if (!metaJson) return {};
  if (typeof metaJson === 'object') return metaJson;
  try {
    return JSON.parse(metaJson);
  } catch {
    return {};
  }
}

export function formatDsaLeadPayload(lead, extra = {}) {
  const meta = { ...parseDsaMeta(lead.dsa_loan_meta_json), ...(extra || {}) };
  const area = String(meta.city_location || meta.area || '').trim() || null;
  const loanType = String(meta.loan_type || inferDsaLoanType(`${lead.requirements_summary || ''} ${lead.campaign_name || ''}`)).trim();
  const requestedAmount = Number(meta.requested_amount ?? lead.expected_budget_amount ?? 0) || 0;
  const monthlyIncome = meta.monthly_income !== undefined && meta.monthly_income !== null && meta.monthly_income !== ''
    ? Number(meta.monthly_income)
    : null;
  const sourceChannel = normalizeDsaSourceChannel(
    meta.source_code || lead.source_code,
    meta.platform || lead.campaign_platform
  );
  const campaignName = meta.campaign_name || lead.campaign_name || (sourceChannel === 'whatsapp' ? 'WhatsApp DSA Enquiry' : 'Digital Marketing DSA Campaign');
  const noteParts = [
    lead.requirements_summary || null,
    area ? `City: ${area}` : null,
    lead.expected_budget_range ? `Budget Range: ${lead.expected_budget_range}` : null,
  ].filter(Boolean);

  return {
    externalLeadRef: lead.lead_code,
    leadCode: lead.lead_code,
    customerName: lead.customer_name,
    phone: lead.phone_e164 || lead.phone_raw,
    whatsappNumber: meta.whatsapp_number || lead.phone_e164 || lead.phone_raw,
    customerEmail: lead.email || meta.email || null,
    area,
    loanType,
    requestedAmount,
    employmentType: meta.employment_type || 'Salaried',
    businessOrEmployerName: meta.business_or_employer_name || null,
    monthlyIncome: Number.isFinite(monthlyIncome) ? monthlyIncome : null,
    sourceChannel,
    campaignName,
    notes: noteParts.join(' | ') || 'Digital Marketing DSA Campaign Lead',
  };
}

/**
 * Automatically forwards ONLY DSA campaign leads (`service_track === 'dsa_loan'`)
 * captured in Digital Marketing (Ads / WhatsApp / Web / Other) straight to the
 * standalone SBL DSA Software Leads Portal. IT / Startup leads are never forwarded.
 */
export async function pushDsaLeadToDsaApp(leadId, extra = {}) {
  const db = await getDb();
  const lead = await db.queryOne(
    `SELECT l.*, ls.code AS source_code, ls.name AS source_name,
            c.name AS campaign_name, c.platform AS campaign_platform
     FROM leads l
     LEFT JOIN lead_sources ls ON ls.id = l.lead_source_id
     LEFT JOIN campaigns c ON c.id = l.campaign_id
     WHERE l.id = ?`,
    [leadId]
  );

  if (!lead || lead.service_track !== DSA_CAMPAIGN_TRACK) {
    return { pushed: false, skippedNonDsa: true };
  }

  const dsaAppUrl = getDsaAppUrl();
  if (!dsaAppUrl) {
    return { pushed: false, reason: 'DSA_APP_URL is not configured' };
  }
  if (env.nodeEnv === 'test' && !dsaAppUrlOverride && !dsaSyncFetchOverride) {
    return { pushed: false, skippedInTest: true };
  }

  const fetchImpl = dsaSyncFetchOverride || globalThis.fetch;
  if (typeof fetchImpl !== 'function') {
    return { pushed: false, reason: 'Fetch API unavailable' };
  }

  const payload = formatDsaLeadPayload(lead, extra);
  const sendPost = async (endpointPath) => {
    const res = await fetchImpl(`${dsaAppUrl}${endpointPath}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Sbl-Sync-Key': env.dsaSyncKey,
        'X-Zippy-Sync-Key': env.dsaSyncKey,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(7000),
    });
    const body = await res.json().catch(() => null);
    return { res, body };
  };

  let lastResult = null;
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      let attemptRes = await sendPost('/api/v1/sync/marketing-lead');
      if (attemptRes.res.status === 404) {
        attemptRes = await sendPost('/api/v1/leads/webhook');
      }
      if (attemptRes.res.ok) {
        const now = nowSql();
        const remoteLeadCode = attemptRes.body?.lead?.id || attemptRes.body?.id || null;
        await db.execute(
          `UPDATE leads
           SET dsa_sync_status = 'synced',
               dsa_synced_at = ?,
               external_dsa_lead_code = COALESCE(?, external_dsa_lead_code),
               dsa_sync_error = NULL,
               updated_at = ?
           WHERE id = ?`,
          [now, remoteLeadCode, now, lead.id]
        );
        await logLeadActivity({
          leadId: lead.id,
          type: 'dsa_leads_portal_synced',
          title: 'Auto-saved to SBL DSA Software -> Leads Portal',
          description: `Forwarded ${payload.sourceChannel} DSA campaign lead${remoteLeadCode ? ` as ${remoteLeadCode}` : ''}.`,
          metadata: { sourceChannel: payload.sourceChannel, remoteLeadCode },
        });
        return { pushed: true, status: attemptRes.res.status, remoteLeadCode, data: attemptRes.body };
      }
      lastResult = {
        pushed: false,
        status: attemptRes.res.status,
        reason: attemptRes.body?.error || `HTTP ${attemptRes.res.status}`,
      };
      if (attemptRes.res.status < 500) break;
    } catch (err) {
      lastResult = { pushed: false, reason: err?.message || 'Unable to reach SBL DSA Software Leads Portal' };
    }
    if (attempt === 1) {
      await new Promise((r) => setTimeout(r, 600));
    }
  }

  const now = nowSql();
  await db.execute(
    `UPDATE leads
     SET dsa_sync_status = 'failed',
         dsa_sync_error = ?,
         updated_at = ?
     WHERE id = ?`,
    [String(lastResult?.reason || 'Sync failed').slice(0, 500), now, lead.id]
  );

  return lastResult || { pushed: false, reason: 'Sync failed' };
}

export async function getDsaMarketingLeadsFeed(db, { limit = 100 } = {}) {
  const safeLimit = Math.max(1, Math.min(250, Number(limit) || 100));
  const rows = await db.query(
    `SELECT l.*, ls.code AS source_code, ls.name AS source_name,
            c.name AS campaign_name, c.platform AS campaign_platform
     FROM leads l
     LEFT JOIN lead_sources ls ON ls.id = l.lead_source_id
     LEFT JOIN campaigns c ON c.id = l.campaign_id
     WHERE l.service_track = ?
     ORDER BY l.enquired_at DESC, l.id DESC
     LIMIT ${safeLimit}`,
    [DSA_CAMPAIGN_TRACK]
  );

  return rows.map((row) => ({
    ...formatDsaLeadPayload(row),
    localLeadId: row.id,
    leadCode: row.lead_code,
    sourceName: row.source_name,
    sourceCode: row.source_code,
    dsaSyncStatus: row.dsa_sync_status || 'pending',
    dsaSyncedAt: row.dsa_synced_at || null,
    externalDsaLeadCode: row.external_dsa_lead_code || null,
    dsaSyncError: row.dsa_sync_error || null,
    createdAt: row.enquired_at || row.created_at,
  }));
}
