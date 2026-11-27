import { getDb } from '../../db/client.js';
import { decryptJson, nowSql } from '../../utils/crypto.js';

const GRAPH_BASE = 'https://graph.facebook.com/v21.0';

let outboundFetchOverride = null;
export function setWhatsAppFetchOverride(fn) {
  outboundFetchOverride = fn;
}

export async function dispatchWhatsAppMessage({
  conversation,
  lead,
  messageType,
  bodyText,
  payload,
  templateName = null,
}) {
  const db = await getDb();
  if (['opted_out', 'do_not_contact'].includes(lead.consent_status)) {
    throw new Error('Outbound WhatsApp message blocked: customer has opted out / DNC.');
  }

  const windowOpen = conversation.service_window_expires_at && new Date(`${conversation.service_window_expires_at.replace(' ', 'T')}Z`) > new Date();
  if (messageType !== 'template' && !windowOpen) {
    throw new Error('24-hour customer service window expired. An approved WhatsApp template is required.');
  }

  const integration = await db.queryOne(
    "SELECT * FROM api_integrations WHERE provider = 'whatsapp_cloud' AND is_active = 1 ORDER BY id DESC LIMIT 1"
  );

  const recordFailed = async (errMsg) => {
    const res = await db.execute(
      `INSERT INTO whatsapp_messages
       (whatsapp_conversation_id, lead_id, direction, message_type, template_name, body_text, payload_json, delivery_status, error_message, sent_at)
       VALUES (?, ?, 'outbound', ?, ?, ?, ?, 'failed', ?, ?)`,
      [conversation.id, lead.id, messageType, templateName, bodyText, JSON.stringify(payload), errMsg, nowSql()]
    );
    return { id: res.insertId, delivery_status: 'failed', error_message: errMsg };
  };

  if (!integration) {
    return recordFailed('WhatsApp Business Cloud API integration is not configured or active.');
  }

  const creds = decryptJson(integration.credentials_encrypted);
  if (!creds.phone_number_id || !creds.access_token) {
    return recordFailed('Missing phone_number_id or access_token in WhatsApp Cloud API credentials.');
  }

  const fetchImpl = outboundFetchOverride || fetch;
  const res = await fetchImpl(`${GRAPH_BASE}/${creds.phone_number_id}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${creds.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const body = await res.json();

  if (!res.ok) {
    const err = body?.error?.message || `HTTP ${res.status}`;
    await db.execute('UPDATE api_integrations SET last_error = ?, last_health_check_at = ? WHERE id = ?', [err, nowSql(), integration.id]);
    return recordFailed(err);
  }

  const wamid = body?.messages?.[0]?.id || null;
  const insertRes = await db.execute(
    `INSERT INTO whatsapp_messages
     (whatsapp_conversation_id, lead_id, direction, wamid, message_type, template_name, body_text, payload_json, delivery_status, sent_at)
     VALUES (?, ?, 'outbound', ?, ?, ?, ?, ?, 'sent', ?)`,
    [conversation.id, lead.id, wamid, messageType, templateName, bodyText, JSON.stringify(payload), nowSql()]
  );

  return { id: insertRes.insertId, wamid, delivery_status: 'sent' };
}

export async function sendWhatsAppTemplate(conversation, lead, templateName, languageCode = 'en', components = []) {
  return dispatchWhatsAppMessage({
    conversation,
    lead,
    messageType: 'template',
    templateName,
    bodyText: `[Template: ${templateName}]`,
    payload: {
      messaging_product: 'whatsapp',
      to: lead.phone_e164.replace(/^\+/, ''),
      type: 'template',
      template: {
        name: templateName,
        language: { code: languageCode },
        components,
      },
    },
  });
}

export async function sendWhatsAppText(conversation, lead, text) {
  return dispatchWhatsAppMessage({
    conversation,
    lead,
    messageType: 'text',
    bodyText: text,
    payload: {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: lead.phone_e164.replace(/^\+/, ''),
      type: 'text',
      text: { preview_url: false, body: text },
    },
  });
}

export async function sendWhatsAppButtons(conversation, lead, bodyText, buttons) {
  const formatted = buttons.slice(0, 3).map((b) => ({
    type: 'reply',
    reply: { id: String(b.id), title: String(b.title).slice(0, 20) },
  }));
  return dispatchWhatsAppMessage({
    conversation,
    lead,
    messageType: 'interactive_button',
    bodyText,
    payload: {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: lead.phone_e164.replace(/^\+/, ''),
      type: 'interactive',
      interactive: { type: 'button', body: { text: bodyText }, action: { buttons: formatted } },
    },
  });
}

export async function sendWhatsAppList(conversation, lead, bodyText, buttonLabel, sectionTitle, rows) {
  const formatted = rows.slice(0, 10).map((r) => ({
    id: String(r.id),
    title: String(r.title).slice(0, 24),
    description: r.description ? String(r.description).slice(0, 72) : '',
  }));
  return dispatchWhatsAppMessage({
    conversation,
    lead,
    messageType: 'interactive_list',
    bodyText,
    payload: {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: lead.phone_e164.replace(/^\+/, ''),
      type: 'interactive',
      interactive: {
        type: 'list',
        body: { text: bodyText },
        action: {
          button: String(buttonLabel).slice(0, 20),
          sections: [{ title: String(sectionTitle).slice(0, 24), rows: formatted }],
        },
      },
    },
  });
}
