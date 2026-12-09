import { Router } from 'express';
import { getDb } from '../db/client.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { logAudit } from '../services/auditLogger.js';
import { createTenMinuteTask } from '../services/callingSlaService.js';
import {
  DSA_CAMPAIGN_TRACK,
  getDsaAppUrl,
  getDsaMarketingLeadsFeed,
  inferDsaLoanType,
  parseDsaMeta,
  pushDsaLeadToDsaApp,
  verifyDsaSyncKey,
} from '../services/dsaLeadForwardService.js';
import { syncGoogleAdsCampaigns } from '../services/integrations/googleAdsClient.js';
import { syncMetaCampaigns } from '../services/integrations/metaClient.js';
import { captureLead } from '../services/leadCaptureService.js';
import { nowSql } from '../utils/crypto.js';
import { MARKETING_VALID_TARGETS } from '../utils/trackAccess.js';

const router = Router();

const syncFeedAuth = (req, res, next) => {
  const syncKey = req.header('X-Sbl-Sync-Key') || req.header('X-Zippy-Sync-Key') || req.query.sync_key || '';
  if (syncKey && verifyDsaSyncKey(String(syncKey))) {
    return next();
  }
  return authenticate(req, res, (err) => {
    if (err) return next(err);
    return requireRole('digital_marketing_manager', 'digital_marketing_employee')(req, res, next);
  });
};

router.get('/dsa-leads/sync-feed', syncFeedAuth, async (req, res, next) => {
  try {
    const db = await getDb();
    const dsaLeads = await getDsaMarketingLeadsFeed(db, { limit: req.query.limit || 100 });
    res.json({
      ok: true,
      dsa_app_url: getDsaAppUrl(),
      dsa_leads: dsaLeads,
    });
  } catch (err) {
    next(err);
  }
});

router.use(authenticate, requireRole('digital_marketing_manager', 'digital_marketing_employee'));

const PLATFORM_SOURCE_MAP = {
  facebook: 'facebook_lead_ad',
  instagram: 'instagram_lead_ad',
  google_ads: 'google_ads',
  website: 'website_form',
  whatsapp: 'whatsapp',
  referral: 'referral',
  manual: 'manual',
};

function enrichDsaMarketingLeadRow(row) {
  const meta = parseDsaMeta(row.dsa_loan_meta_json);
  return {
    ...row,
    loan_type: meta.loan_type || inferDsaLoanType(`${row.requirements_summary || ''} ${row.campaign_name || ''}`),
    city_location: meta.city_location || meta.area || null,
    employment_type: meta.employment_type || null,
    monthly_income: meta.monthly_income || null,
    whatsapp_number: meta.whatsapp_number || row.phone_e164,
    dsa_sync_status: row.dsa_sync_status || 'pending',
  };
}

router.get('/dashboard', async (req, res, next) => {
  try {
    const db = await getDb();
    const trackFilter = req.query.track && MARKETING_VALID_TARGETS.includes(String(req.query.track))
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
      dsa_loan_leads: allAdLeads.filter((l) => l.service_track === DSA_CAMPAIGN_TRACK).length,
      dsa_synced_leads: allAdLeads.filter((l) => l.service_track === DSA_CAMPAIGN_TRACK && l.dsa_sync_status === 'synced').length,
    };

    res.json({ campaigns, accounts, divisions, employees, stats, ad_leads: adLeads, startup_products: startupProducts, dsa_app_url: getDsaAppUrl() });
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

    const safeTrack = service_track && MARKETING_VALID_TARGETS.includes(service_track) ? service_track : null;

    const ins = await db.execute(
      `INSERT INTO campaigns
       (name, platform, business_division_id, assigned_employee_id, service_track, startup_product_id, utm_campaign, external_campaign_id, budget, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
      [
        name,
        platform,
        safeTrack === DSA_CAMPAIGN_TRACK ? null : (business_division_id || null),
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

    const targetTrack = b.service_track || campaign?.service_track || null;
    const isDsaLead = targetTrack === DSA_CAMPAIGN_TRACK;

    let divisionId = isDsaLead ? null : (b.business_division_id ? Number(b.business_division_id) : campaign?.business_division_id || null);
    if (!isDsaLead && !divisionId && (targetTrack === 'startup_product' || b.startup_product_id || campaign?.service_track === 'startup_product')) {
      const swDiv = await db.queryOne("SELECT id FROM business_divisions WHERE code = 'SOFTWARE_PRODUCTS' AND is_active = 1 LIMIT 1");
      divisionId = swDiv?.id || null;
    }
    if (!isDsaLead && !divisionId) {
      const defDiv = await db.queryOne("SELECT id FROM business_divisions WHERE code = 'IT_SERVICES' AND is_active = 1 LIMIT 1")
        || await db.queryOne('SELECT id FROM business_divisions WHERE is_active = 1 ORDER BY sort_order ASC LIMIT 1');
      divisionId = defDiv?.id || null;
    }

    const sourceCode = b.source_code
      || PLATFORM_SOURCE_MAP[campaign?.platform]
      || PLATFORM_SOURCE_MAP[b.platform]
      || 'facebook_lead_ad';

    const triggerSla = !isDsaLead && b.trigger_10min_sla !== false;
    const result = await captureLead({
      customer_name: b.customer_name.trim(),
      phone: b.phone.trim(),
      whatsapp_number: b.whatsapp_number || b.phone.trim(),
      email: b.email || null,
      business_division_id: divisionId,
      campaign_id: campaign?.id || null,
      startup_product_id: !isDsaLead && b.startup_product_id ? Number(b.startup_product_id) : campaign?.startup_product_id || null,
      service_track: targetTrack,
      source_code: sourceCode,
      platform: b.platform || campaign?.platform || null,
      loan_type: b.loan_type || null,
      city_location: b.city_location || b.area || null,
      employment_type: b.employment_type || null,
      monthly_income: b.monthly_income || null,
      requirements_summary: b.requirements_summary || null,
      expected_budget_amount: b.expected_budget_amount ?? b.requested_amount ? Number(b.expected_budget_amount ?? b.requested_amount) : null,
      qualification_status: isDsaLead || triggerSla ? 'qualified' : 'new',
      qualified_at: isDsaLead || triggerSla ? nowSql() : null,
      ip_address: req.ip,
    });

    if (triggerSla && result.lead?.service_track !== DSA_CAMPAIGN_TRACK) {
      await createTenMinuteTask(result.lead);
    }

    const freshLead = await db.queryOne('SELECT * FROM leads WHERE id = ?', [result.lead.id]);
    const isFreshDsa = freshLead?.service_track === DSA_CAMPAIGN_TRACK;
    res.status(result.created ? 201 : 200).json({
      lead: freshLead,
      created: result.created,
      service_track: freshLead.service_track,
      dsa_sync: result.dsa_sync || null,
      message: isFreshDsa
        ? (result.dsa_sync?.pushed
            ? `DSA Lead ${freshLead.lead_code} saved in Digital Marketing DSA Leads Portal & auto-saved directly to SBL DSA Software Leads Portal.`
            : `DSA Lead ${freshLead.lead_code} saved in Digital Marketing DSA Leads Portal (queued for SBL DSA Software Leads Portal sync).`)
        : `Ad Lead ${freshLead.lead_code} saved in Digital Marketing & auto-routed to Sales Dashboard${freshLead.service_track ? ` (${freshLead.service_track})` : ''}.`,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/dsa-leads', async (req, res, next) => {
  try {
    const db = await getDb();
    const [rows, dsaCampaigns, sources] = await Promise.all([
      db.query(
        `SELECT l.*, ls.code AS source_code, ls.name AS source_name,
                c.name AS campaign_name, c.platform AS campaign_platform
         FROM leads l
         LEFT JOIN lead_sources ls ON ls.id = l.lead_source_id
         LEFT JOIN campaigns c ON c.id = l.campaign_id
         WHERE l.service_track = ?
         ORDER BY l.enquired_at DESC, l.id DESC
         LIMIT 200`,
        [DSA_CAMPAIGN_TRACK]
      ),
      db.query(
        `SELECT c.*, u.name AS assigned_employee_name
         FROM campaigns c
         LEFT JOIN users u ON u.id = c.assigned_employee_id
         WHERE c.service_track = ?
         ORDER BY c.id DESC`,
        [DSA_CAMPAIGN_TRACK]
      ),
      db.query('SELECT id, code, name, channel_type FROM lead_sources WHERE is_active = 1 ORDER BY id ASC'),
    ]);

    const enriched = rows.map(enrichDsaMarketingLeadRow);
    const stats = {
      total: enriched.length,
      facebook_leads: enriched.filter((l) => l.source_code === 'facebook_lead_ad').length,
      instagram_leads: enriched.filter((l) => l.source_code === 'instagram_lead_ad').length,
      google_leads: enriched.filter((l) => l.source_code === 'google_ads').length,
      ads_leads: enriched.filter((l) => ['facebook_lead_ad', 'instagram_lead_ad', 'google_ads'].includes(l.source_code)).length,
      whatsapp_leads: enriched.filter((l) => l.source_code === 'whatsapp').length,
      website_leads: enriched.filter((l) => l.source_code === 'website_form').length,
      other_leads: enriched.filter((l) => ['referral', 'manual'].includes(l.source_code) || !l.source_code).length,
      synced_count: enriched.filter((l) => l.dsa_sync_status === 'synced').length,
      pending_count: enriched.filter((l) => l.dsa_sync_status !== 'synced').length,
      active_dsa_campaigns: dsaCampaigns.filter((c) => c.status === 'active').length,
    };

    res.json({
      dsa_leads: enriched,
      campaigns: dsaCampaigns,
      sources,
      stats,
      dsa_app_url: getDsaAppUrl(),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/dsa-leads', async (req, res, next) => {
  try {
    const db = await getDb();
    const b = req.body || {};
    if (!b.customer_name?.trim() || !b.phone?.trim()) {
      return res.status(422).json({ error: 'customer_name and phone are required.' });
    }

    const campaign = b.campaign_id
      ? await db.queryOne('SELECT * FROM campaigns WHERE id = ?', [Number(b.campaign_id)])
      : null;

    const sourceCode = b.source_code
      || PLATFORM_SOURCE_MAP[b.platform]
      || PLATFORM_SOURCE_MAP[campaign?.platform]
      || 'facebook_lead_ad';

    const requestedAmt = b.requested_amount ?? b.expected_budget_amount;
    const result = await captureLead({
      customer_name: b.customer_name.trim(),
      phone: b.phone.trim(),
      whatsapp_number: b.whatsapp_number || b.phone.trim(),
      email: b.email || null,
      business_division_id: null,
      campaign_id: campaign?.id || null,
      campaign_name: campaign?.name || b.campaign_name || null,
      platform: b.platform || campaign?.platform || null,
      service_track: DSA_CAMPAIGN_TRACK,
      source_code: sourceCode,
      loan_type: b.loan_type || null,
      city_location: b.city_location || b.area || null,
      employment_type: b.employment_type || null,
      monthly_income: b.monthly_income || null,
      requested_amount: requestedAmt ? Number(requestedAmt) : null,
      expected_budget_amount: requestedAmt ? Number(requestedAmt) : null,
      requirements_summary: b.requirements_summary || b.notes || null,
      qualification_status: 'qualified',
      qualified_at: nowSql(),
      ip_address: req.ip,
    });

    const freshLead = await db.queryOne(
      `SELECT l.*, ls.code AS source_code, ls.name AS source_name,
              c.name AS campaign_name, c.platform AS campaign_platform
       FROM leads l
       LEFT JOIN lead_sources ls ON ls.id = l.lead_source_id
       LEFT JOIN campaigns c ON c.id = l.campaign_id
       WHERE l.id = ?`,
      [result.lead.id]
    );

    res.status(result.created ? 201 : 200).json({
      ok: true,
      lead: enrichDsaMarketingLeadRow(freshLead),
      created: result.created,
      dsa_sync: result.dsa_sync || null,
      message: result.dsa_sync?.pushed
        ? `DSA Campaign Lead ${freshLead.lead_code} saved in Digital Marketing & auto-saved in SBL DSA Software Leads Portal.`
        : `DSA Campaign Lead ${freshLead.lead_code} saved in Digital Marketing Leads Portal (sync pending: ${result.dsa_sync?.reason || 'will retry'}).`,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/dsa-leads/:id/retry-sync', async (req, res, next) => {
  try {
    const db = await getDb();
    const lead = await db.queryOne('SELECT id, lead_code, service_track FROM leads WHERE id = ?', [req.params.id]);
    if (!lead || lead.service_track !== DSA_CAMPAIGN_TRACK) {
      return res.status(404).json({ error: 'DSA campaign lead not found.' });
    }
    const dsaSync = await pushDsaLeadToDsaApp(lead.id);
    const updated = await db.queryOne(
      `SELECT l.*, ls.code AS source_code, ls.name AS source_name,
              c.name AS campaign_name, c.platform AS campaign_platform
       FROM leads l
       LEFT JOIN lead_sources ls ON ls.id = l.lead_source_id
       LEFT JOIN campaigns c ON c.id = l.campaign_id
       WHERE l.id = ?`,
      [lead.id]
    );
    res.json({
      ok: Boolean(dsaSync.pushed),
      lead: enrichDsaMarketingLeadRow(updated),
      dsa_sync: dsaSync,
      message: dsaSync.pushed
        ? `Lead ${lead.lead_code} synced directly to SBL DSA Software Leads Portal.`
        : `Sync failed for ${lead.lead_code}: ${dsaSync.reason || 'Remote unavailable'}`,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/dsa-leads/sync-all', async (req, res, next) => {
  try {
    const db = await getDb();
    const pending = await db.query(
      `SELECT id FROM leads WHERE service_track = ? AND COALESCE(dsa_sync_status, '') != 'synced' ORDER BY id ASC LIMIT 50`,
      [DSA_CAMPAIGN_TRACK]
    );
    let pushed = 0;
    let failed = 0;
    for (const row of pending) {
      const r = await pushDsaLeadToDsaApp(row.id);
      if (r.pushed) pushed += 1;
      else failed += 1;
    }
    res.json({
      ok: true,
      attempted: pending.length,
      pushed,
      failed,
      message: `Synced ${pushed} pending DSA campaign lead(s) to SBL DSA Software Leads Portal.${failed > 0 ? ` ${failed} failed.` : ''}`,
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
