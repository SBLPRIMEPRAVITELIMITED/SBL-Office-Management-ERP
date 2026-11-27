import { Router } from 'express';
import { getDb } from '../db/client.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { logAudit } from '../services/auditLogger.js';
import { syncGoogleAdsCampaigns } from '../services/integrations/googleAdsClient.js';
import { syncMetaCampaigns } from '../services/integrations/metaClient.js';

const router = Router();
router.use(authenticate, requireRole('digital_marketing_manager', 'digital_marketing_employee'));

router.get('/dashboard', async (req, res, next) => {
  try {
    const db = await getDb();
    const [campaigns, accounts, divisions, employees, sourceStats] = await Promise.all([
      db.query(
        `SELECT c.*, d.name AS division_name, u.name AS assigned_employee_name, ma.account_name
         FROM campaigns c
         LEFT JOIN business_divisions d ON d.id = c.business_division_id
         LEFT JOIN users u ON u.id = c.assigned_employee_id
         LEFT JOIN marketing_accounts ma ON ma.id = c.marketing_account_id
         ORDER BY c.id DESC`
      ),
      db.query(
        `SELECT ma.*, ai.is_active AS integration_active, ai.provider
         FROM marketing_accounts ma
         LEFT JOIN api_integrations ai ON ai.id = ma.api_integration_id`
      ),
      db.query('SELECT id, name FROM business_divisions WHERE is_active = 1 ORDER BY sort_order ASC'),
      db.query(
        `SELECT u.id, u.name FROM users u
         INNER JOIN role_user ru ON ru.user_id = u.id
         INNER JOIN roles r ON r.id = ru.role_id
         WHERE u.is_active = 1 AND r.slug IN ('digital_marketing_manager', 'digital_marketing_employee')`
      ),
      db.query(
        `SELECT ls.code, COUNT(*) AS total FROM leads l
         INNER JOIN lead_sources ls ON ls.id = l.lead_source_id
         GROUP BY ls.code`
      ),
    ]);

    const srcMap = Object.fromEntries(sourceStats.map((r) => [r.code, Number(r.total)]));
    const stats = {
      total_spend: campaigns.reduce((acc, c) => acc + Number(c.spend || 0), 0),
      total_impressions: campaigns.reduce((acc, c) => acc + Number(c.impressions || 0), 0),
      total_clicks: campaigns.reduce((acc, c) => acc + Number(c.clicks || 0), 0),
      whatsapp_leads: srcMap.whatsapp || 0,
      website_leads: srcMap.website_form || 0,
      meta_leads: (srcMap.facebook_lead_ad || 0) + (srcMap.instagram_lead_ad || 0),
      google_leads: srcMap.google_ads || 0,
    };

    res.json({ campaigns, accounts, divisions, employees, stats });
  } catch (err) {
    next(err);
  }
});

router.post('/campaigns', async (req, res, next) => {
  try {
    const db = await getDb();
    const { name, platform, business_division_id, assigned_employee_id, utm_campaign, external_campaign_id, budget } = req.body || {};
    if (!name || !platform) {
      return res.status(422).json({ error: 'Campaign name and platform are required.' });
    }

    const ins = await db.execute(
      `INSERT INTO campaigns
       (name, platform, business_division_id, assigned_employee_id, utm_campaign, external_campaign_id, budget, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'active')`,
      [name, platform, business_division_id || null, assigned_employee_id || null, utm_campaign || null, external_campaign_id || null, Number(budget || 0)]
    );

    const campaign = await db.queryOne('SELECT * FROM campaigns WHERE id = ?', [ins.insertId]);
    await logAudit({ userId: req.user.id, action: 'campaign.created', auditableType: 'Campaign', auditableId: campaign.id, newValues: req.body, req });
    res.status(201).json({ campaign });
  } catch (err) {
    next(err);
  }
});

router.post('/accounts/:id/sync', async (req, res, next) => {
  try {
    const db = await getDb();
    const account = await db.queryOne('SELECT * FROM marketing_accounts WHERE id = ?', [req.params.id]);
    if (!account) return res.status(404).json({ error: 'Marketing account not found.' });

    const integration = account.api_integration_id
      ? await db.queryOne('SELECT * FROM api_integrations WHERE id = ? AND is_active = 1', [account.api_integration_id])
      : null;

    if (!integration) {
      return res.status(422).json({
        error: `Cannot sync '${account.account_name}': no active API integration connected. Configure real OAuth credentials in API Integrations first.`,
      });
    }

    const synced = account.platform === 'meta'
      ? await syncMetaCampaigns(integration, account)
      : account.platform === 'google_ads'
        ? await syncGoogleAdsCampaigns(integration, account)
        : 0;

    res.json({ status: 'ok', synced, message: `Synced ${synced} live campaigns from ${account.account_name}.` });
  } catch (err) {
    res.status(502).json({ error: `Live API sync failed: ${err.message}` });
  }
});

export default router;
