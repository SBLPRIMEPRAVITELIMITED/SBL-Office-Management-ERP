import { Router } from 'express';
import { getDb } from '../db/client.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { logAudit } from '../services/auditLogger.js';
import { testGoogleAdsConnection } from '../services/integrations/googleAdsClient.js';
import { testMetaConnection } from '../services/integrations/metaClient.js';
import { decryptJson, encryptJson, nowSql } from '../utils/crypto.js';

const router = Router();
router.use(authenticate, requireRole('digital_marketing_manager'));

router.get('/', async (req, res, next) => {
  try {
    const db = await getDb();
    const [integrations, webhookLogs] = await Promise.all([
      db.query('SELECT id, provider, display_name, token_expires_at, is_active, last_health_check_at, last_error, created_at FROM api_integrations ORDER BY id DESC'),
      db.query('SELECT * FROM webhook_logs ORDER BY id DESC LIMIT 25'),
    ]);
    res.json({ integrations, webhook_logs: webhookLogs });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const db = await getDb();
    const body = req.body || {};
    if (!body.provider || !body.display_name) {
      return res.status(422).json({ error: 'provider and display_name are required.' });
    }

    const credentials = {};
    for (const k of ['access_token', 'phone_number_id', 'waba_id', 'ad_account_id', 'client_id', 'client_secret', 'refresh_token', 'developer_token', 'customer_id']) {
      if (body[k]) credentials[k] = body[k];
    }

    const ins = await db.execute(
      `INSERT INTO api_integrations
       (provider, display_name, credentials_encrypted, webhook_secret_encrypted, verify_token_encrypted, token_expires_at, is_active, created_by_user_id)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
      [
        body.provider,
        body.display_name,
        encryptJson(credentials),
        body.webhook_secret ? encryptJson(body.webhook_secret) : null,
        body.verify_token ? encryptJson(body.verify_token) : null,
        body.token_expires_at || null,
        req.user.id,
      ]
    );

    if (['meta_marketing', 'google_ads'].includes(body.provider)) {
      const extId = body.provider === 'meta_marketing' ? body.ad_account_id : body.customer_id;
      if (extId) {
        await db.execute(
          `INSERT INTO marketing_accounts (platform, account_name, external_account_id, api_integration_id, status)
           VALUES (?, ?, ?, ?, 'active')`,
          [body.provider === 'meta_marketing' ? 'meta' : 'google_ads', body.display_name, extId, ins.insertId]
        );
      }
    }

    await logAudit({ userId: req.user.id, action: 'integration.created', auditableType: 'ApiIntegration', auditableId: ins.insertId, newValues: { provider: body.provider, display_name: body.display_name }, req });
    res.status(201).json({ integration_id: ins.insertId });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/test', async (req, res) => {
  try {
    const db = await getDb();
    const integration = await db.queryOne('SELECT * FROM api_integrations WHERE id = ?', [req.params.id]);
    if (!integration) return res.status(404).json({ error: 'Integration not found.' });

    if (['meta_marketing', 'meta_lead_ads'].includes(integration.provider)) {
      const info = await testMetaConnection(integration);
      return res.json({ status: 'ok', message: `Meta Graph API verified: ${info.name || info.id || 'Connected'}` });
    }

    if (integration.provider === 'whatsapp_cloud') {
      const creds = decryptJson(integration.credentials_encrypted);
      if (!creds.phone_number_id || !creds.access_token) {
        throw new Error('WhatsApp phone_number_id or access_token missing.');
      }
      const response = await fetch(`https://graph.facebook.com/v21.0/${creds.phone_number_id}`, {
        headers: { Authorization: `Bearer ${creds.access_token}` },
      });
      const json = await response.json();
      if (!response.ok) {
        const err = json?.error?.message || `HTTP ${response.status}`;
        await db.execute('UPDATE api_integrations SET last_health_check_at = ?, last_error = ?, is_active = 0 WHERE id = ?', [nowSql(), err, integration.id]);
        throw new Error(err);
      }
      await db.execute('UPDATE api_integrations SET last_health_check_at = ?, last_error = NULL, is_active = 1 WHERE id = ?', [nowSql(), integration.id]);
      return res.json({ status: 'ok', message: `WhatsApp Business Cloud API verified: ${json.display_phone_number || creds.phone_number_id}` });
    }

    if (integration.provider === 'google_ads') {
      await testGoogleAdsConnection(integration);
      return res.json({ status: 'ok', message: 'Google Ads API OAuth & customer connection verified.' });
    }

    return res.status(400).json({ error: 'Unsupported provider.' });
  } catch (err) {
    return res.status(502).json({ error: `Connection verification failed: ${err.message}` });
  }
});

export default router;
