import crypto from 'node:crypto';
import { Router } from 'express';
import { env } from '../config/env.js';
import { getDb } from '../db/client.js';
import { createTenMinuteTask } from '../services/callingSlaService.js';
import { fetchMetaLeadGenDetails, verifyMetaWebhookSignature } from '../services/integrations/metaClient.js';
import { captureLead } from '../services/leadCaptureService.js';
import { handleInboundWhatsAppMessage } from '../services/whatsappAutomationService.js';
import { decryptJson, nowSql } from '../utils/crypto.js';

const router = Router();

function safeCompare(a, b) {
  if (!a || !b) return false;
  const bufA = Buffer.from(String(a), 'utf8');
  const bufB = Buffer.from(String(b), 'utf8');
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

async function handleVerify(req, res, provider, fallbackToken) {
  const db = await getDb();
  const integration = await db.queryOne('SELECT verify_token_encrypted FROM api_integrations WHERE provider = ? ORDER BY id DESC LIMIT 1', [provider]);
  const expected = integration?.verify_token_encrypted ? decryptJson(integration.verify_token_encrypted, false) : fallbackToken;

  if (req.query['hub.mode'] === 'subscribe' && expected && safeCompare(expected, req.query['hub.verify_token'])) {
    return res.status(200).send(String(req.query['hub.challenge'] || ''));
  }
  return res.status(403).json({ error: 'Webhook verification failed' });
}

router.get('/webhooks/meta', (req, res, next) => handleVerify(req, res, 'meta_lead_ads', env.meta.verifyToken).catch(next));
router.get('/webhooks/whatsapp', (req, res, next) => handleVerify(req, res, 'whatsapp_cloud', env.whatsapp.verifyToken).catch(next));

router.post('/webhooks/meta', async (req, res, next) => {
  try {
    const db = await getDb();
    const integration = await db.queryOne("SELECT * FROM api_integrations WHERE provider = 'meta_lead_ads' AND is_active = 1 ORDER BY id DESC LIMIT 1");
    const secret = integration?.webhook_secret_encrypted ? decryptJson(integration.webhook_secret_encrypted, false) : env.meta.appSecret;
    const sig = req.header('X-Hub-Signature-256');
    const rawBody = req.rawBody || JSON.stringify(req.body || {});

    if (!verifyMetaWebhookSignature(rawBody, sig, secret)) {
      await db.execute(
        `INSERT INTO webhook_logs (provider, event_type, signature_valid, http_status, payload_json, processing_status, error_message, received_at)
         VALUES ('meta_lead_ads', 'leadgen', 0, 401, ?, 'failed', 'Invalid X-Hub-Signature-256 header.', ?)`,
        [JSON.stringify(req.body || {}), nowSql()]
      );
      return res.status(401).json({ error: 'Invalid webhook signature' });
    }

    let processed = 0;
    for (const entry of req.body?.entry || []) {
      for (const change of entry.changes || []) {
        if (change.field !== 'leadgen' || !change.value?.leadgen_id) continue;
        const leadgenId = change.value.leadgen_id;
        const logRes = await db.execute(
          `INSERT INTO webhook_logs (provider, event_type, idempotency_key, signature_valid, http_status, payload_json, processing_status, received_at)
           VALUES ('meta_lead_ads', 'leadgen', ?, 1, 200, ?, 'received', ?)`,
          [leadgenId, JSON.stringify(change), nowSql()]
        );

        try {
          if (!integration) throw new Error('No active Meta Lead Ads integration configured.');
          const details = await fetchMetaLeadGenDetails(integration, leadgenId);
          const fields = Object.fromEntries((details.field_data || []).map((f) => [f.name, f.values?.[0] || null]));
          const sourceCode = details.platform === 'ig' ? 'instagram_lead_ad' : 'facebook_lead_ad';

          const capRes = await captureLead({
            customer_name: fields.full_name || fields.first_name || 'Meta Ad Lead',
            phone: fields.phone_number || '',
            email: fields.email || null,
            source_code: sourceCode,
            external_lead_id: leadgenId,
            external_campaign_id: details.campaign_id || null,
            city_location: fields.city || null,
            loan_type: fields.loan_type || null,
            requested_amount: fields.loan_amount || null,
            requirements_summary: fields.loan_type ? `Meta Lead Ad: ${fields.loan_type}` : null,
          });
          if (capRes?.lead?.service_track !== 'dsa_loan') {
            await createTenMinuteTask(capRes.lead);
          }
          await db.execute("UPDATE webhook_logs SET processing_status = 'processed' WHERE id = ?", [logRes.insertId]);
          processed += 1;
        } catch (err) {
          await db.execute("UPDATE webhook_logs SET processing_status = 'failed', error_message = ? WHERE id = ?", [err.message, logRes.insertId]);
        }
      }
    }

    res.json({ status: 'ok', processed });
  } catch (err) {
    next(err);
  }
});

router.post('/webhooks/whatsapp', async (req, res, next) => {
  try {
    const db = await getDb();
    const integration = await db.queryOne("SELECT * FROM api_integrations WHERE provider = 'whatsapp_cloud' ORDER BY id DESC LIMIT 1");
    const secret = integration?.webhook_secret_encrypted ? decryptJson(integration.webhook_secret_encrypted, false) : env.whatsapp.appSecret;
    const sig = req.header('X-Hub-Signature-256');
    const rawBody = req.rawBody || JSON.stringify(req.body || {});

    if (!verifyMetaWebhookSignature(rawBody, sig, secret)) {
      await db.execute(
        `INSERT INTO webhook_logs (provider, event_type, signature_valid, http_status, payload_json, processing_status, error_message, received_at)
         VALUES ('whatsapp_cloud', 'messages', 0, 401, ?, 'failed', 'Invalid X-Hub-Signature-256 header.', ?)`,
        [JSON.stringify(req.body || {}), nowSql()]
      );
      return res.status(401).json({ error: 'Invalid webhook signature' });
    }

    let processed = 0;
    for (const entry of req.body?.entry || []) {
      for (const change of entry.changes || []) {
        const value = change.value || {};
        const contactsMap = Object.fromEntries((value.contacts || []).map((c) => [c.wa_id, c]));

        for (const msg of value.messages || []) {
          const wamid = msg.id || null;
          const from = msg.from || '';
          const profileName = contactsMap[from]?.profile?.name || 'WhatsApp Customer';
          const interactiveId = msg.interactive?.list_reply?.id || msg.interactive?.button_reply?.id || null;
          const text = msg.text?.body || msg.interactive?.list_reply?.title || msg.interactive?.button_reply?.title || '';

          const logRes = await db.execute(
            `INSERT INTO webhook_logs (provider, event_type, idempotency_key, signature_valid, http_status, payload_json, processing_status, received_at)
             VALUES ('whatsapp_cloud', 'message', ?, 1, 200, ?, 'received', ?)`,
            [wamid, JSON.stringify(msg), nowSql()]
          );

          try {
            const result = await handleInboundWhatsAppMessage({
              from,
              wamid,
              text,
              interactive_id: interactiveId,
              profile_name: profileName,
              referral_source_id: msg.referral?.source_id || null,
              referral_campaign: msg.referral?.headline || null,
            });
            const nextStatus = result.status === 'duplicate_ignored' ? 'duplicate_ignored' : 'processed';
            await db.execute('UPDATE webhook_logs SET processing_status = ? WHERE id = ?', [nextStatus, logRes.insertId]);
            processed += 1;
          } catch (err) {
            await db.execute("UPDATE webhook_logs SET processing_status = 'failed', error_message = ? WHERE id = ?", [err.message, logRes.insertId]);
          }
        }
      }
    }

    res.json({ status: 'ok', processed });
  } catch (err) {
    next(err);
  }
});

router.post('/public/enquiries', async (req, res, next) => {
  try {
    const apiKeyHeader = req.header('X-Sbl-Api-Key') || req.header('X-Zippy-Api-Key');
    if (env.zippyPublicApiKey && !safeCompare(env.zippyPublicApiKey, apiKeyHeader)) {
      return res.status(401).json({ error: 'Unauthorized API key' });
    }

    const body = req.body || {};
    if (!body.customer_name || !body.phone || !body.consent_granted) {
      return res.status(422).json({ error: 'customer_name, phone, and consent_granted are required.' });
    }

    const sourceCode = body.source_code || (body.gclid ? 'google_ads' : 'website_form');
    const result = await captureLead({
      ...body,
      source_code: sourceCode,
      qualification_status: 'qualified',
      qualified_at: nowSql(),
      lead_status: 'new',
      consent_status: 'opted_in',
      source_reference: req.get('referer') || 'Website Enquiry API',
      ip_address: req.ip,
    });

    if (result.lead?.service_track === 'dsa_loan') {
      return res.status(result.created ? 201 : 200).json({
        status: 'registered',
        lead_code: result.lead.lead_code,
        duplicate_merged: !result.created,
        service_track: 'dsa_loan',
        dsa_sync: result.dsa_sync || null,
        message: 'Your loan enquiry has been registered and forwarded directly to our DSA Loan Team.',
      });
    }

    const task = await createTenMinuteTask(result.lead);
    res.status(result.created ? 201 : 200).json({
      status: 'registered',
      lead_code: result.lead.lead_code,
      duplicate_merged: !result.created,
      calling_due_at: task.due_at,
      message: 'Your enquiry has been registered. Our Sales Team will contact you within 10 minutes.',
    });
  } catch (err) {
    next(err);
  }
});

export default router;
