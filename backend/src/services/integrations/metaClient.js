import crypto from 'node:crypto';
import { getDb } from '../../db/client.js';
import { decryptJson, nowSql } from '../../utils/crypto.js';

const GRAPH_BASE = 'https://graph.facebook.com/v21.0';

export function verifyMetaWebhookSignature(rawBody, signatureHeader, appSecret) {
  if (!signatureHeader || !appSecret || !signatureHeader.startsWith('sha256=')) {
    return false;
  }
  const expected = `sha256=${crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex')}`;
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signatureHeader, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function testMetaConnection(integration, fetchImpl = fetch) {
  const db = await getDb();
  const creds = decryptJson(integration.credentials_encrypted);
  const token = creds.access_token;
  if (!token) {
    throw new Error('Meta integration is missing an OAuth/System User access_token.');
  }

  const res = await fetchImpl(`${GRAPH_BASE}/me?fields=id,name`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await res.json();

  if (!res.ok) {
    const err = body?.error?.message || `HTTP ${res.status}`;
    await db.execute(
      'UPDATE api_integrations SET last_health_check_at = ?, last_error = ?, is_active = 0 WHERE id = ?',
      [nowSql(), err, integration.id]
    );
    throw new Error(`Meta Graph API error: ${err}`);
  }

  await db.execute(
    'UPDATE api_integrations SET last_health_check_at = ?, last_error = NULL, is_active = 1 WHERE id = ?',
    [nowSql(), integration.id]
  );
  return body;
}

export async function fetchMetaLeadGenDetails(integration, leadgenId, fetchImpl = fetch) {
  const creds = decryptJson(integration.credentials_encrypted);
  const token = creds.access_token;
  if (!token) {
    throw new Error('Meta Lead Ads integration has no access_token configured.');
  }

  const url = `${GRAPH_BASE}/${encodeURIComponent(leadgenId)}?fields=id,created_time,field_data,ad_id,ad_name,adset_id,campaign_id,campaign_name,form_id,platform`;
  const res = await fetchImpl(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await res.json();
  if (!res.ok) {
    throw new Error(`Failed fetching Meta Leadgen ${leadgenId}: ${body?.error?.message || res.status}`);
  }
  return body;
}

export async function syncMetaCampaigns(integration, account, fetchImpl = fetch) {
  const db = await getDb();
  const creds = decryptJson(integration.credentials_encrypted);
  const token = creds.access_token;
  if (!token || !account.external_account_id) {
    throw new Error('Meta access_token or Ad Account ID is missing.');
  }

  const adAccountId = account.external_account_id.startsWith('act_')
    ? account.external_account_id
    : `act_${account.external_account_id}`;

  const fields = 'id,name,status,daily_budget,insights.date_preset(last_30d){spend,impressions,clicks}';
  const res = await fetchImpl(
    `${GRAPH_BASE}/${encodeURIComponent(adAccountId)}/campaigns?fields=${encodeURIComponent(fields)}&limit=50`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  const body = await res.json();
  if (!res.ok) {
    const err = body?.error?.message || `HTTP ${res.status}`;
    await db.execute(
      'UPDATE api_integrations SET last_health_check_at = ?, last_error = ? WHERE id = ?',
      [nowSql(), err, integration.id]
    );
    throw new Error(`Meta Marketing API sync failed: ${err}`);
  }

  let synced = 0;
  for (const item of body.data || []) {
    const insights = item.insights?.data?.[0] || {};
    const platform = String(item.name || '').toLowerCase().includes('insta') ? 'instagram' : 'facebook';
    const existing = await db.queryOne('SELECT id FROM campaigns WHERE external_campaign_id = ?', [item.id]);
    const budget = item.daily_budget ? Number(item.daily_budget) / 100 : 0;

    if (existing) {
      await db.execute(
        `UPDATE campaigns SET marketing_account_id = ?, platform = ?, name = ?, status = ?, budget = ?,
         spend = ?, impressions = ?, clicks = ?, last_synced_at = ? WHERE id = ?`,
        [
          account.id,
          platform,
          item.name,
          String(item.status || 'active').toLowerCase(),
          budget,
          Number(insights.spend || 0),
          Number(insights.impressions || 0),
          Number(insights.clicks || 0),
          nowSql(),
          existing.id,
        ]
      );
    } else {
      await db.execute(
        `INSERT INTO campaigns
         (marketing_account_id, platform, external_campaign_id, name, status, budget, spend, impressions, clicks, last_synced_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          account.id,
          platform,
          item.id,
          item.name,
          String(item.status || 'active').toLowerCase(),
          budget,
          Number(insights.spend || 0),
          Number(insights.impressions || 0),
          Number(insights.clicks || 0),
          nowSql(),
        ]
      );
    }
    synced += 1;
  }

  await db.execute(
    'UPDATE api_integrations SET last_health_check_at = ?, last_error = NULL WHERE id = ?',
    [nowSql(), integration.id]
  );
  return synced;
}
