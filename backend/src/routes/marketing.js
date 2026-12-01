import { Router } from 'express';
import { getDb } from '../db/client.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { logAudit } from '../services/auditLogger.js';
import { createTenMinuteTask } from '../services/callingSlaService.js';
import { syncGoogleAdsCampaigns } from '../services/integrations/googleAdsClient.js';
import { syncMetaCampaigns } from '../services/integrations/metaClient.js';
import { captureLead } from '../services/leadCaptureService.js';
import { nowSql } from '../utils/crypto.js';
import { VALID_SERVICE_TRACKS } from '../utils/trackAccess.js';

const router = Router();
router.use(authenticate, requireRole('digital_marketing_manager', 'digital_marketing_employee'));

const PLATFORM_SOURCE_MAP = {
  facebook: 'facebook_lead_ad',
  instagram: 'instagram_lead_ad',
  google_ads: 'google_ads',
  website: 'website_form',
  whatsapp: 'whatsapp',
};

router.get('/dashboard', async (req, res, next) => {
  try {
    const db = await getDb();
    const trackFilter = req.query.track && VALID_SERVICE_TRACKS.includes(String(req.query.track))
      ? String(req.query.track)
      : '';

    const [campaigns, accounts, divisions, employees, sourceStats, allAdLeads, startupProducts] = await Promise.all([
      db.query(
        `SELECT c.*, d.name AS division_name, u.name AS assigned_employee_name, ma.account_name,
                sp.product_name AS startup_product_name, sp.product_code AS startup_product_code
         FROM campaigns c
         LEFT JOIN business_divisions d ON d.id = c.business_division_id
         LEFT JOIN users u ON u.id = c.assigned_employee_id
         LEFT JOIN marketing_accounts ma ON ma.id = c.marketing_account_id
         LEFT JOIN startup_products sp ON sp.id = c.startup_product_id
         ORDER BY c.id DESC`
      ),
      db.query(
        `SELECT ma.*, ai.is_active AS integration_active, ai.provider
         FROM marketing_accounts ma
         LEFT JOIN api_integrations ai ON ai.id = ma.api_integration_id`
      ),
      db.query('SELECT id, code, name FROM business_divisions WHERE is_active = 1 ORDER BY sort_order ASC'),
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
      db.query(
        `SELECT l.*, ls.code AS source_code, ls.name AS source_name,
                c.name AS campaign_name, c.platform AS campaign_platform,
                d.name AS division_name, p.project_code AS confirmed_project_code,
                sp.product_name AS startup_product_name, sp.product_code AS startup_product_code
         FROM leads l
         LEFT JOIN lead_sources ls ON ls.id = l.lead_source_id
         LEFT JOIN campaigns c ON c.id = l.campaign_id
         LEFT JOIN business_divisions d ON d.id = l.business_division_id
         LEFT JOIN projects p ON p.lead_id = l.id
         LEFT JOIN startup_products sp ON sp.id = l.startup_product_id
         ORDER BY l.enquired_at DESC, l.id DESC
         LIMIT 100`
      ),
      db.query(
        `SELECT id, product_code, product_name, product_type, stage, selling_price, monthly_price
         FROM startup_products
         WHERE stage != 'paused'
         ORDER BY id DESC`
      ),
    ]);

    const srcMap = Object.fromEntries(sourceStats.map((r) => [r.code, Number(r.total)]));
    const adLeads = trackFilter
      ? allAdLeads.filter((l) => l.service_track === trackFilter)
      : allAdLeads;

    const stats = {
      total_spend: campaigns.reduce((acc, c) => acc + Number(c.spend || 0), 0),
      total_impressions: campaigns.reduce((acc, c) => acc + Number(c.impressions || 0), 0),
      total_clicks: campaigns.reduce((acc, c) => acc + Number(c.clicks || 0), 0),
      whatsapp_leads: srcMap.whatsapp || 0,
      website_leads: srcMap.website_form || 0,
      meta_leads: (srcMap.facebook_lead_ad || 0) + (srcMap.instagram_lead_ad || 0),
      google_leads: srcMap.google_ads || 0,
      total_leads: allAdLeads.length,
      web_leads: allAdLeads.filter((l) => l.service_track === 'web_developer').length,
      app_leads: allAdLeads.filter((l) => l.service_track === 'app_developer').length,
      ai_agent_leads: allAdLeads.filter((l) => l.service_track === 'ai_agent_developer').length,
      startup_product_leads: allAdLeads.filter((l) => l.service_track === 'startup_product').length,
      dsa_loan_leads: allAdLeads.filter((l) => l.service_track === 'dsa_loan').length,
    };

    res.json({ campaigns, accounts, divisions, employees, stats, ad_leads: adLeads, startup_products: startupProducts });
  } catch (err) {
    next(err);
  }
});

router.post('/campaigns', async (req, res, next) => {
  try {
    const db = await getDb();
    const {
      name,
      platform,
      business_division_id,
      assigned_employee_id,
      service_track,
      startup_product_id,
      utm_campaign,
      external_campaign_id,
      budget,
    } = req.body || {};
    if (!name || !platform) {
      return res.status(422).json({ error: 'Campaign name and platform are required.' });
    }

    const safeTrack = service_track && VALID_SERVICE_TRACKS.includes(service_track) ? service_track : null;

    const ins = await db.execute(
      `INSERT INTO campaigns
       (name, platform, business_division_id, assigned_employee_id, service_track, startup_product_id, utm_campaign, external_campaign_id, budget, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
      [
        name,
        platform,
        business_division_id || null,
        assigned_employee_id || null,
        safeTrack,
        startup_product_id ? Number(startup_product_id) : null,
        utm_campaign || null,
        external_campaign_id || null,
        Number(budget || 0),
      ]
    );

    const campaign = await db.queryOne('SELECT * FROM campaigns WHERE id = ?', [ins.insertId]);
    await logAudit({ userId: req.user.id, action: 'campaign.created', auditableType: 'Campaign', auditableId: campaign.id, newValues: req.body, req });
    res.status(201).json({ campaign });
  } catch (err) {
    next(err);
  }
});

router.post('/leads', async (req, res, next) => {
  try {
    const db = await getDb();
    const b = req.body || {};
    if (!b.customer_name?.trim() || !b.phone?.trim()) {
      return res.status(422).json({ error: 'customer_name and phone are required.' });
    }

    const campaign = b.campaign_id
      ? await db.queryOne('SELECT * FROM campaigns WHERE id = ?', [Number(b.campaign_id)])
      : null;

    let divisionId = b.business_division_id ? Number(b.business_division_id) : campaign?.business_division_id || null;
    if (!divisionId && (b.service_track === 'startup_product' || b.startup_product_id || campaign?.service_track === 'startup_product')) {
      const swDiv = await db.queryOne("SELECT id FROM business_divisions WHERE code = 'SOFTWARE_PRODUCTS' AND is_active = 1 LIMIT 1");
      divisionId = swDiv?.id || null;
    }
    if (!divisionId && (b.service_track === 'dsa_loan' || campaign?.service_track === 'dsa_loan')) {
      const dsaDiv = await db.queryOne("SELECT id FROM business_divisions WHERE code = 'DSA_LOAN' AND is_active = 1 LIMIT 1");
      divisionId = dsaDiv?.id || null;
    }
    if (!divisionId) {
      const defDiv = await db.queryOne("SELECT id FROM business_divisions WHERE code = 'IT_SERVICES' AND is_active = 1 LIMIT 1")
        || await db.queryOne('SELECT id FROM business_divisions WHERE is_active = 1 ORDER BY sort_order ASC LIMIT 1');
      divisionId = defDiv?.id || null;
    }

    const sourceCode = b.source_code
      || PLATFORM_SOURCE_MAP[campaign?.platform]
      || PLATFORM_SOURCE_MAP[b.platform]
      || 'facebook_lead_ad';

    const triggerSla = b.trigger_10min_sla !== false;
    const result = await captureLead({
      customer_name: b.customer_name.trim(),
      phone: b.phone.trim(),
      email: b.email || null,
      business_division_id: divisionId,
      campaign_id: campaign?.id || null,
      startup_product_id: b.startup_product_id ? Number(b.startup_product_id) : campaign?.startup_product_id || null,
      service_track: b.service_track || campaign?.service_track || null,
      source_code: sourceCode,
      requirements_summary: b.requirements_summary || null,
      expected_budget_amount: b.expected_budget_amount ? Number(b.expected_budget_amount) : null,
      qualification_status: triggerSla ? 'qualified' : 'new',
      qualified_at: triggerSla ? nowSql() : null,
      ip_address: req.ip,
    });

    if (triggerSla) {
      await createTenMinuteTask(result.lead);
    }

    const freshLead = await db.queryOne('SELECT * FROM leads WHERE id = ?', [result.lead.id]);
    res.status(result.created ? 201 : 200).json({
      lead: freshLead,
      created: result.created,
      service_track: freshLead.service_track,
      message: `Ad Lead ${freshLead.lead_code} saved in Digital Marketing & auto-routed to Sales Dashboard${freshLead.service_track ? ` (${freshLead.service_track})` : ''}.`,
    });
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
