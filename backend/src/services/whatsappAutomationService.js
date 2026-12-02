import { getDb } from '../db/client.js';
import { addHoursSql, nowSql } from '../utils/crypto.js';
import { logLeadActivity } from './auditLogger.js';
import { createTenMinuteTask } from './callingSlaService.js';
import { sendWhatsAppButtons, sendWhatsAppList, sendWhatsAppText } from './integrations/whatsappCloudClient.js';
import { captureLead, normalizePhone } from './leadCaptureService.js';
import { DSA_MARKETING_TARGET, inferLeadServiceTrack } from '../utils/trackAccess.js';

const DICT = {
  en: {
    welcome_division: "Welcome to Zippy Enterprises Private Limited!\n\nThank you for contacting us.\nWhich business service are you interested in?",
    ask_project: 'Which project or service category are you interested in?',
    ask_requirements: 'Please briefly explain your project requirements.',
    ask_budget: 'What is your approximate project budget?',
    ask_sales_discuss: 'Would you like to discuss this project with our sales team? (Reply with your preferred time or choose below)',
    btn_select_service: 'Select Service',
    btn_select_project: 'Select Project',
    btn_select_budget: 'Select Budget',
    btn_yes_now: 'Yes, Call Me Now',
    btn_schedule: 'Preferred Time',
    final_10min_reply: "Thank you for your interest in Zippy Enterprises Private Limited.\n\nYour enquiry has been successfully registered.\n\nOur Sales Team will contact you within 10 minutes to discuss your project requirements and pricing.\n\nThank you!",
    dsa_loan_reply: "Thank you for contacting Zippy Enterprises Private Limited!\n\nYour loan enquiry has been registered and forwarded directly to our DSA Loan Team. Our loan executive will contact you shortly.",
    already_registered: 'Your enquiry is already registered! Our team will reach out shortly.',
  },
  te: {
    welcome_division: "జిప్పీ ఎంటర్‌ప్రైజెస్ ప్రైవేట్ లిమిటెడ్‌కు స్వాగతం!\n\nమమ్మల్ని సంప్రదించినందుకు ధన్యవాదాలు.\nమీకు ఏ బిజినెస్ సర్వీస్ కావాలి?",
    ask_project: 'మీకు ఏ ప్రాజెక్ట్ మోడల్ / సర్వీస్ కావాలి?',
    ask_requirements: 'దయచేసి మీ ప్రాజెక్ట్ అవసరాలను సంక్షిప్తంగా వివరించండి.',
    ask_budget: 'మీ అంచనా ప్రాజెక్ట్ బడ్జెట్ ఎంత?',
    ask_sales_discuss: 'మా సేల్స్ టీమ్‌తో మీ ప్రాజెక్ట్ గురించి మాట్లాడాలనుకుంటున్నారా?',
    btn_select_service: 'సర్వీస్ ఎంచుకోండి',
    btn_select_project: 'ప్రాజెక్ట్ ఎంచుకోండి',
    btn_select_budget: 'బడ్జెట్ ఎంచుకోండి',
    btn_yes_now: 'అవును, ఇప్పుడే కాల్ చేయండి',
    btn_schedule: 'సమయం సూచించండి',
    final_10min_reply: "జిప్పీ ఎంటర్‌ప్రైజెస్ ప్రైవేట్ లిమిటెడ్ పట్ల మీ ఆసక్తికి ధన్యవాదాలు.\n\nమీ ఎంక్వైరీ విజయవంతంగా నమోదు చేయబడింది.\n\nమీ ప్రాజెక్ట్ అవసరాలు మరియు ధర గురించి మాట్లాడటానికి మా సేల్స్ టీమ్ 10 నిమిషాల్లో మిమ్మల్ని సంప్రదిస్తుంది.\n\nధన్యవాదాలు!",
    dsa_loan_reply: "జిప్పీ ఎంటర్‌ప్రైజెస్‌కు స్వాగతం!\n\nమీ లోన్ ఎంక్వైరీ నేరుగా మా DSA లోన్ టీమ్‌కు పంపబడింది. మా లోన్ ఎగ్జిక్యూటివ్ త్వరలో మిమ్మల్ని సంప్రదిస్తారు.",
    already_registered: 'మీ ఎంక్వైరీ ఇప్పటికే నమోదైంది! మా సేల్స్ టీమ్ త్వరలో సంప్రదిస్తుంది.',
  },
  hi: {
    welcome_division: "ज़िप्पी एंटरप्राइजेज प्राइवेट लिमिटेड में आपका स्वागत है!\n\nसंपर्क करने के लिए धन्यवाद।\nआप किस बिजनेस सेवा में रुचि रखते हैं?",
    ask_project: 'आप किस प्रोजेक्ट मॉडल या सेवा में रुचि रखते हैं?',
    ask_requirements: 'कृपया अपनी प्रोजेक्ट आवश्यकताओं के बारे में संक्षेप में बताएं।',
    ask_budget: 'आपका अनुमानित प्रोजेक्ट बजट क्या है?',
    ask_sales_discuss: 'क्या आप हमारी सेल्स टीम से इस प्रोजेक्ट पर बात करना चाहेंगे?',
    btn_select_service: 'सेवा चुनें',
    btn_select_project: 'प्रोजेक्ट चुनें',
    btn_select_budget: 'बजट चुनें',
    btn_yes_now: 'हाँ, अभी कॉल करें',
    btn_schedule: 'समय बताएं',
    final_10min_reply: "ज़िप्पी एंटरप्राइजेज प्राइवेट लिमिटेड में रुचि दिखाने के लिए धन्यवाद।\n\nआपकी पूछताछ सफलतापूर्वक दर्ज कर ली गई है।\n\nहमारी सेल्स टीम प्रोजेक्ट आवश्यकताओं और मूल्य पर चर्चा करने के लिए 10 मिनट के भीतर आपसे संपर्क करेगी।\n\nधन्यवाद!",
    dsa_loan_reply: "ज़िप्पी एंटरप्राइजेज में संपर्क करने के लिए धन्यवाद!\n\nआपकी लोन पूछताछ सीधे हमारी DSA लोन टीम को भेज दी गई है। हमारे लोन अधिकारी शीघ्र ही आपसे संपर्क करेंगे।",
    already_registered: 'आपकी पूछताछ पहले से दर्ज है! हमारी टीम शीघ्र ही संपर्क करेगी।',
  },
};

function t(lang, key) {
  return DICT[lang]?.[key] || DICT.en[key];
}

function parseJson(val, fallback) {
  if (!val) return fallback;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(val);
  } catch {
    return fallback;
  }
}

function detectLanguage(text, interactiveId) {
  const lower = String(text || '').toLowerCase();
  if (interactiveId === 'lang_te' || lower.includes('telugu') || /[\u0C00-\u0C7F]/.test(text)) return 'te';
  if (interactiveId === 'lang_hi' || lower.includes('hindi') || /[\u0900-\u097F]/.test(text)) return 'hi';
  return null;
}

export async function handleInboundWhatsAppMessage(incoming) {
  const db = await getDb();
  const fromPhone = normalizePhone(incoming.from);
  const wamid = incoming.wamid || null;
  const text = String(incoming.text || '').trim();
  const interactiveId = incoming.interactive_id || null;
  const profileName = incoming.profile_name || 'WhatsApp Customer';

  if (wamid) {
    const dup = await db.queryOne('SELECT id FROM whatsapp_messages WHERE wamid = ?', [wamid]);
    if (dup) return { status: 'duplicate_ignored' };
  }

  const isDirectDsaText =
    /(home loan|personal loan|business loan|loan against property|\blap\b|mortgage loan|dsa loan|vehicle loan|car loan|education loan|balance transfer|mudra loan|gold loan|msme loan|need loan|loan required|loan enquiry|లోన్|రుణం|लोन)/i.test(
      text
    ) && !/(software|connector|app|website|saas|crm|portal|development)/i.test(text);

  let matchedRefCampaign = null;
  if (incoming.referral_campaign) {
    matchedRefCampaign = await db.queryOne(
      'SELECT id, service_track FROM campaigns WHERE utm_campaign = ? OR name = ? OR external_campaign_id = ? LIMIT 1',
      [incoming.referral_campaign, incoming.referral_campaign, incoming.referral_campaign]
    );
  }

  const captured = await captureLead({
    customer_name: profileName,
    phone: fromPhone,
    source_code: 'whatsapp',
    campaign_id: matchedRefCampaign?.id || null,
    utm_campaign: incoming.referral_campaign || null,
    service_track: matchedRefCampaign?.service_track === DSA_MARKETING_TARGET || isDirectDsaText ? DSA_MARKETING_TARGET : null,
    requirements_summary: !interactiveId && isDirectDsaText ? text : null,
    source_reference: incoming.referral_source_id || 'WhatsApp Inbound',
  });
  let lead = captured.lead;

  let conv = await db.queryOne(
    'SELECT * FROM whatsapp_conversations WHERE lead_id = ? AND wa_phone_number = ?',
    [lead.id, fromPhone]
  );

  const now = nowSql();
  const windowExp = addHoursSql(24);

  if (!conv) {
    const cRes = await db.execute(
      `INSERT INTO whatsapp_conversations
       (lead_id, wa_phone_number, wa_profile_name, language, bot_state, last_customer_message_at, service_window_expires_at, status)
       VALUES (?, ?, ?, ?, 'welcome', ?, ?, 'active')`,
      [lead.id, fromPhone, profileName, lead.preferred_language || 'en', now, windowExp]
    );
    conv = await db.queryOne('SELECT * FROM whatsapp_conversations WHERE id = ?', [cRes.insertId]);
  } else {
    await db.execute(
      'UPDATE whatsapp_conversations SET wa_profile_name = ?, last_customer_message_at = ?, service_window_expires_at = ? WHERE id = ?',
      [profileName, now, windowExp, conv.id]
    );
    conv = await db.queryOne('SELECT * FROM whatsapp_conversations WHERE id = ?', [conv.id]);
  }

  await db.execute(
    `INSERT INTO whatsapp_messages
     (whatsapp_conversation_id, lead_id, direction, wamid, message_type, body_text, payload_json, delivery_status, sent_at)
     VALUES (?, ?, 'inbound', ?, ?, ?, ?, 'delivered', ?)`,
    [conv.id, lead.id, wamid, interactiveId ? 'interactive_reply' : 'text', text || String(interactiveId), JSON.stringify(incoming), now]
  );

  if (['STOP', 'UNSUBSCRIBE', 'OPT OUT'].includes(text.toUpperCase())) {
    await db.execute("UPDATE leads SET consent_status = 'opted_out', lead_status = 'do_not_contact', updated_at = ? WHERE id = ?", [now, lead.id]);
    await db.execute(
      `INSERT INTO customer_consents (lead_id, phone_e164, channel, consent_type, status, source_reference, recorded_at)
       VALUES (?, ?, 'whatsapp', 'whatsapp', 'revoked', 'Customer replied STOP', ?)`,
      [lead.id, lead.phone_e164, now]
    );
    return { status: 'opted_out', lead_id: lead.id };
  }

  if (lead.service_track === DSA_MARKETING_TARGET) {
    const langForDsa = detectLanguage(text, interactiveId) || conv.language || 'en';
    const wasAlreadyCompleted = conv.bot_state === 'completed';
    if (!wasAlreadyCompleted) {
      await db.execute(
        `UPDATE leads SET qualification_status = 'qualified', lead_status = 'whatsapp_qualified', qualified_at = COALESCE(qualified_at, ?), updated_at = ? WHERE id = ?`,
        [now, now, lead.id]
      );
      await db.execute("UPDATE whatsapp_conversations SET bot_state = 'completed', status = 'completed' WHERE id = ?", [conv.id]);
      await sendWhatsAppText(conv, lead, t(langForDsa, 'dsa_loan_reply'));
    } else {
      await sendWhatsAppText(conv, lead, t(langForDsa, 'already_registered'));
    }
    return { status: 'processed', lead_id: lead.id, bot_state: 'completed', service_track: DSA_MARKETING_TARGET, dsa_sync: captured.dsa_sync };
  }

  const detectedLang = detectLanguage(text, interactiveId);
  const lang = detectedLang || conv.language || 'en';
  if (detectedLang && detectedLang !== conv.language) {
    await db.execute('UPDATE whatsapp_conversations SET language = ? WHERE id = ?', [lang, conv.id]);
    await db.execute('UPDATE leads SET preferred_language = ? WHERE id = ?', [lang, lead.id]);
  }

  const choice = interactiveId || text;
  const divisions = await db.query('SELECT * FROM business_divisions WHERE is_active = 1 ORDER BY sort_order ASC');

  const sendDivisions = async () => {
    const rows = divisions.map((d, idx) => {
      const i18n = parseJson(d.i18n_labels_json, {});
      return {
        id: `div_${d.id}`,
        title: `${idx + 1}. ${i18n[lang] || d.name}`,
        description: String(d.description || '').slice(0, 70),
      };
    });
    await sendWhatsAppList(conv, lead, t(lang, 'welcome_division'), t(lang, 'btn_select_service'), 'Zippy Divisions', rows);
  };

  const sendModels = async (division) => {
    const models = await db.query(
      'SELECT * FROM business_models WHERE business_division_id = ? AND is_active = 1 ORDER BY sort_order ASC',
      [division.id]
    );
    const divI18n = parseJson(division.i18n_labels_json, {});
    const rows = models.map((m, idx) => {
      const mI18n = parseJson(m.i18n_labels_json, {});
      return {
        id: `model_${m.id}`,
        title: `${idx + 1}. ${mI18n[lang] || m.name}`,
        description: divI18n[lang] || division.name,
      };
    });
    await sendWhatsAppList(conv, lead, t(lang, 'ask_project'), t(lang, 'btn_select_project'), division.name.slice(0, 24), rows);
  };

  let nextState = conv.bot_state;

  if (conv.bot_state === 'welcome') {
    await sendDivisions();
    nextState = 'awaiting_division';
    await db.execute('UPDATE whatsapp_conversations SET bot_state = ? WHERE id = ?', [nextState, conv.id]);
    await db.execute("UPDATE leads SET qualification_status = 'bot_in_progress' WHERE id = ?", [lead.id]);
  } else if (conv.bot_state === 'awaiting_division') {
    let division = null;
    const divMatch = String(choice).match(/^div_(\d+)$/);
    if (divMatch) division = divisions.find((d) => Number(d.id) === Number(divMatch[1]));
    else if (/^\d+$/.test(choice)) division = divisions[Number(choice) - 1];
    else division = divisions.find((d) => d.name.toLowerCase().includes(String(choice).toLowerCase()));

    if (!division) {
      await sendDivisions();
    } else {
      await db.execute('UPDATE leads SET business_division_id = ?, updated_at = ? WHERE id = ?', [division.id, now, lead.id]);
      await sendModels(division);
      nextState = 'awaiting_model';
      await db.execute('UPDATE whatsapp_conversations SET bot_state = ? WHERE id = ?', [nextState, conv.id]);
    }
  } else if (conv.bot_state === 'awaiting_model') {
    const division = divisions.find((d) => Number(d.id) === Number(lead.business_division_id));
    const models = division
      ? await db.query('SELECT * FROM business_models WHERE business_division_id = ? AND is_active = 1 ORDER BY sort_order ASC', [division.id])
      : [];
    let model = null;
    const mMatch = String(choice).match(/^model_(\d+)$/);
    if (mMatch) model = models.find((m) => Number(m.id) === Number(mMatch[1]));
    else if (/^\d+$/.test(choice)) model = models[Number(choice) - 1];
    else model = models.find((m) => m.name.toLowerCase().includes(String(choice).toLowerCase()));

    if (!model) {
      if (division) await sendModels(division);
    } else {
      const modelTrack = inferLeadServiceTrack({ modelCode: model.code });
      await db.execute(
        'UPDATE leads SET business_model_id = ?, service_track = COALESCE(service_track, ?), updated_at = ? WHERE id = ?',
        [model.id, modelTrack, now, lead.id]
      );
      await sendWhatsAppText(conv, lead, t(lang, 'ask_requirements'));
      nextState = 'awaiting_requirements';
      await db.execute('UPDATE whatsapp_conversations SET bot_state = ? WHERE id = ?', [nextState, conv.id]);
    }
  } else if (conv.bot_state === 'awaiting_requirements') {
    if (!text) {
      await sendWhatsAppText(conv, lead, t(lang, 'ask_requirements'));
    } else {
      await db.execute('UPDATE leads SET requirements_summary = ?, updated_at = ? WHERE id = ?', [text, now, lead.id]);
      const division = divisions.find((d) => Number(d.id) === Number(lead.business_division_id));
      const ranges = parseJson(division?.budget_ranges_json, ['₹25,000 - ₹50,000', '₹50,000 - ₹1,50,000', '₹1,50,000 - ₹5,00,000', '₹5,00,000+']);
      const rows = ranges.map((r, i) => ({ id: `budget_${i}`, title: r, description: 'Approximate budget' }));
      rows.push({ id: 'budget_custom', title: 'Custom Budget', description: 'Reply with your own budget amount' });
      await sendWhatsAppList(conv, lead, t(lang, 'ask_budget'), t(lang, 'btn_select_budget'), 'Project Budget', rows);
      nextState = 'awaiting_budget';
      await db.execute('UPDATE whatsapp_conversations SET bot_state = ? WHERE id = ?', [nextState, conv.id]);
    }
  } else if (conv.bot_state === 'awaiting_budget') {
    const division = divisions.find((d) => Number(d.id) === Number(lead.business_division_id));
    const ranges = parseJson(division?.budget_ranges_json, []);
    const bMatch = String(choice).match(/^budget_(\d+)$/);
    const budgetText = bMatch && ranges[Number(bMatch[1])] ? ranges[Number(bMatch[1])] : choice;
    const numMatch = String(budgetText).replace(/,/g, '').match(/(\d+(?:\.\d+)?)/);
    const budgetAmt = numMatch ? Number(numMatch[1]) : null;

    await db.execute(
      'UPDATE leads SET expected_budget_range = ?, expected_budget_amount = ?, updated_at = ? WHERE id = ?',
      [budgetText, budgetAmt, now, lead.id]
    );
    await sendWhatsAppButtons(conv, lead, t(lang, 'ask_sales_discuss'), [
      { id: 'sales_yes', title: t(lang, 'btn_yes_now') },
      { id: 'sales_later', title: t(lang, 'btn_schedule') },
    ]);
    nextState = 'awaiting_sales_confirm';
    await db.execute('UPDATE whatsapp_conversations SET bot_state = ? WHERE id = ?', [nextState, conv.id]);
  } else if (conv.bot_state === 'awaiting_sales_confirm') {
    const prefTime = interactiveId === 'sales_yes' ? 'Immediate (Within 10 minutes)' : (text || 'As soon as possible');
    await db.execute(
      `UPDATE leads SET
         preferred_contact_time = ?, qualification_status = 'qualified',
         lead_status = 'whatsapp_qualified', qualified_at = ?, updated_at = ?
       WHERE id = ?`,
      [prefTime, now, now, lead.id]
    );
    nextState = 'completed';
    await db.execute("UPDATE whatsapp_conversations SET bot_state = 'completed', status = 'completed' WHERE id = ?", [conv.id]);

    lead = await db.queryOne('SELECT * FROM leads WHERE id = ?', [lead.id]);
    await sendWhatsAppText(conv, lead, t(lang, 'final_10min_reply'));

    const divRow = lead.business_division_id ? await db.queryOne('SELECT name FROM business_divisions WHERE id = ?', [lead.business_division_id]) : null;
    const modRow = lead.business_model_id ? await db.queryOne('SELECT name FROM business_models WHERE id = ?', [lead.business_model_id]) : null;

    await logLeadActivity({
      leadId: lead.id,
      type: 'whatsapp_qualified',
      title: 'WhatsApp AI qualification completed',
      description: `Selected ${divRow?.name || '-'} / ${modRow?.name || '-'}. Budget: ${lead.expected_budget_range || '-'}.`,
    });

    await createTenMinuteTask(lead);
  } else if (conv.bot_state === 'completed') {
    await sendWhatsAppText(conv, lead, t(lang, 'already_registered'));
  }

  return { status: 'processed', lead_id: lead.id, bot_state: nextState };
}
