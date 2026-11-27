import { getDb } from '../../db/client.js';
import { decryptJson, nowSql } from '../../utils/crypto.js';

const ADS_API_BASE = 'https://googleads.googleapis.com/v18';

export async function refreshGoogleAccessToken(integration, fetchImpl = fetch) {
  const db = await getDb();
  const creds = decryptJson(integration.credentials_encrypted);
  for (const key of ['client_id', 'client_secret', 'refresh_token']) {
    if (!creds[key]) {
      throw new Error(`Google Ads OAuth credential '${key}' is missing.`);
    }
  }

  const form = new URLSearchParams({
    client_id: creds.client_id,
    client_secret: creds.client_secret,
    refresh_token: creds.refresh_token,
    grant_type: 'refresh_token',
  });

  const res = await fetchImpl('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });
  const body = await res.json();

  if (!res.ok || !body.access_token) {
    const err = body?.error_description || body?.error || `HTTP ${res.status}`;
    await db.execute(
      'UPDATE api_integrations SET last_health_check_at = ?, last_error = ? WHERE id = ?',
      [nowSql(), err, integration.id]
    );
    throw new Error(`Google OAuth token refresh failed: ${err}`);
  }

  return { accessToken: body.access_token, creds };
}

export async function testGoogleAdsConnection(integration, fetchImpl = fetch) {
  const db = await getDb();
  const { accessToken, creds } = await refreshGoogleAccessToken(integration, fetchImpl);
  if (!creds.developer_token || !creds.customer_id) {
    throw new Error('Google Ads developer_token or customer_id is missing.');
  }

  const customerId = String(creds.customer_id).replace(/\D+/g, '');
  const res = await fetchImpl(`${ADS_API_BASE}/customers/${customerId}/googleAds:search`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'developer-token': creds.developer_token,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query: 'SELECT customer.id, customer.descriptive_name FROM customer LIMIT 1' }),
  });
  const body = await res.json();
  if (!res.ok) {
    const err = body?.error?.message || `HTTP ${res.status}`;
    await db.execute(
      'UPDATE api_integrations SET last_health_check_at = ?, last_error = ?, is_active = 0 WHERE id = ?',
      [nowSql(), err, integration.id]
    );
    throw new Error(`Google Ads API error: ${err}`);
  }

  await db.execute(
    'UPDATE api_integrations SET last_health_check_at = ?, last_error = NULL, is_active = 1 WHERE id = ?',
    [nowSql(), integration.id]
  );
  return body;
}

export async function syncGoogleAdsCampaigns(integration, account, fetchImpl = fetch) {
  const db = await getDb();
  const { accessToken, creds } = await refreshGoogleAccessToken(integration, fetchImpl);
  const customerId = String(account.external_account_id || creds.customer_id || '').replace(/\D+/g, '');
  if (!customerId || !creds.developer_token) {
    throw new Error('Google Ads customer_id or developer_token is missing.');
  }

  const res = await fetchImpl(`${ADS_API_BASE}/customers/${customerId}/googleAds:search`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'developer-token': creds.developer_token,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      query: 'SELECT campaign.id, campaign.name, campaign.status, metrics.impressions, metrics.clicks, metrics.cost_micros, metrics.conversions FROM campaign WHERE segments.date DURING LAST_30_DAYS',
    }),
  });
  const body = await res.json();
  if (!res.ok) {
    const err = body?.error?.message || `HTTP ${res.status}`;
    await db.execute('UPDATE api_integrations SET last_error = ?, last_health_check_at = ? WHERE id = ?', [err, nowSql(), integration.id]);
    throw new Error(`Google Ads campaign sync failed: ${err}`);
  }

  let synced = 0;
  for (const row of body.results || []) {
    const c = row.campaign || {};
    const m = row.metrics || {};
    if (!c.id) continue;
    const spend = m.costMicros ? Number(m.costMicros) / 1_000_000 : 0;
    const existing = await db.queryOne('SELECT id FROM campaigns WHERE external_campaign_id = ?', [String(c.id)]);
    if (existing) {
      await db.execute(
        `UPDATE campaigns SET marketing_account_id = ?, platform = 'google_ads', name = ?, status = ?,
         impressions = ?, clicks = ?, spend = ?, conversions_count = ?, last_synced_at = ? WHERE id = ?`,
        [account.id, c.name || `Google Campaign ${c.id}`, String(c.status || 'active').toLowerCase(), Number(m.impressions || 0), Number(m.clicks || 0), spend, Math.round(Number(m.conversions || 0)), nowSql(), existing.id]
      );
    } else {
      await db.execute(
        `INSERT INTO campaigns
         (marketing_account_id, platform, external_campaign_id, name, status, impressions, clicks, spend, conversions_count, last_synced_at)
         VALUES (?, 'google_ads', ?, ?, ?, ?, ?, ?, ?, ?)`,
        [account.id, String(c.id), c.name || `Google Campaign ${c.id}`, String(c.status || 'active').toLowerCase(), Number(m.impressions || 0), Number(m.clicks || 0), spend, Math.round(Number(m.conversions || 0)), nowSql()]
      );
    }
    synced += 1;
  }

  await db.execute('UPDATE api_integrations SET last_error = NULL, last_health_check_at = ? WHERE id = ?', [nowSql(), integration.id]);
  return synced;
}
