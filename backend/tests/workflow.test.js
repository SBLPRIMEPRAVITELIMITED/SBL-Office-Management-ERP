import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { after, beforeEach, describe, it } from 'node:test';

process.env.NODE_ENV = 'test';
process.env.DB_CONNECTION = 'sqlite';
process.env.JWT_SECRET = 'zippy-test-jwt-secret';
process.env.APP_ENCRYPTION_KEY = 'zippy-test-encryption-key-32-chars';
process.env.ZIPPY_PUBLIC_API_KEY = 'test-zippy-key';

const { createApp } = await import('../src/app.js');
const { getDb, resetTestDatabase } = await import('../src/db/client.js');
const { initializeDatabase } = await import('../src/db/migrate.js');
const { processOverdueCallingTasks } = await import('../src/services/callingSlaService.js');
const { setDsaAppUrlOverride, setDsaSyncFetchOverride } = await import('../src/services/dsaLeadForwardService.js');
const { setWhatsAppFetchOverride } = await import('../src/services/integrations/whatsappCloudClient.js');
const { encryptJson, nowSql } = await import('../src/utils/crypto.js');

let server;
let baseUrl;

async function req(path, { method = 'GET', body = null, headers = {}, cookie = '' } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body !== null && typeof body !== 'string' ? { 'Content-Type': 'application/json' } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
      ...headers,
    },
    body: body === null ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });

  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  const setCookie = res.headers.get('set-cookie');
  return { status: res.status, json, setCookie };
}

async function loginAs(email, password = 'Zippy@2026!') {
  const res = await req('/api/v1/auth/login', {
    method: 'POST',
    body: { email, password },
  });
  assert.equal(res.status, 200);
  return `zippy_token=${res.json.token}`;
}

describe('Zippy Enterprises React + Node.js + MySQL Automation', () => {
  beforeEach(async () => {
    await resetTestDatabase();
    await initializeDatabase();
    if (!server) {
      const app = createApp();
      server = http.createServer(app);
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      baseUrl = `http://127.0.0.1:${server.address().port}`;
    }
  });

  after(async () => {
    setWhatsAppFetchOverride(null);
    await resetTestDatabase();
    if (server) {
      await new Promise((resolve) => server.close(resolve));
      server = null;
    }
  });

  it('enforces RBAC across roles and isolates Leads & Sales from Developers Dashboard', async () => {
    const telCookie = await loginAs('telecaller@zippyenterprises.in');
    const home = await req('/api/v1/home/summary', { cookie: telCookie });
    assert.equal(home.status, 200);

    const blocked = await req('/api/v1/ceo/dashboard', { cookie: telCookie });
    assert.equal(blocked.status, 403);

    // Developer roles cannot access Leads & Sales Management or Manager endpoints
    const webCookie = await loginAs('web.dev@zippyenterprises.in');
    assert.equal((await req('/api/v1/leads', { cookie: webCookie })).status, 403);
    assert.equal((await req('/api/v1/leads-sales/overview', { cookie: webCookie })).status, 403);
    assert.equal((await req('/api/v1/sales/confirm-clients', { cookie: webCookie })).status, 403);
    assert.equal((await req('/api/v1/manager/dashboard', { cookie: webCookie })).status, 403);
    assert.equal((await req('/api/v1/it-developers/dashboard', { cookie: webCookie })).status, 200);

    // Sales Manager uses Confirm Clients & Manager Dashboard, not Developers workspace
    const salesMgrCookie = await loginAs('sales.manager@zippyenterprises.in');
    assert.equal((await req('/api/v1/sales/confirm-clients', { cookie: salesMgrCookie })).status, 200);
    assert.equal((await req('/api/v1/manager/dashboard', { cookie: salesMgrCookie })).status, 200);
    assert.equal((await req('/api/v1/it-developers/dashboard', { cookie: salesMgrCookie })).status, 403);
    assert.equal((await req('/api/v1/developer/assignments', { cookie: salesMgrCookie })).status, 403);

    // Dedicated Manager role only accesses Manager Dashboard (separate from Leads & Sales and Developers)
    const managerCookie = await loginAs('manager@zippyenterprises.in');
    assert.equal((await req('/api/v1/manager/dashboard', { cookie: managerCookie })).status, 200);
    assert.equal((await req('/api/v1/home/summary', { cookie: managerCookie })).status, 200);
    assert.equal((await req('/api/v1/leads', { cookie: managerCookie })).status, 403);
    assert.equal((await req('/api/v1/sales/confirm-clients', { cookie: managerCookie })).status, 403);
    assert.equal((await req('/api/v1/it-developers/dashboard', { cookie: managerCookie })).status, 403);
    assert.equal((await req('/api/v1/ceo/dashboard', { cookie: managerCookie })).status, 403);

    const ceoCookie = await loginAs('zippyenterprises26@gmail.com', 'M.zippy@909');
    const endpoints = [
      '/api/v1/home/summary',
      '/api/v1/leads-sales/overview',
      '/api/v1/leads',
      '/api/v1/marketing/dashboard',
      '/api/v1/telecaller/dashboard',
      '/api/v1/sales/dashboard',
      '/api/v1/sales/confirm-clients',
      '/api/v1/sales/projects',
      '/api/v1/manager/dashboard',
      '/api/v1/it-developers/dashboard',
      '/api/v1/finance/dashboard',
      '/api/v1/integrations',
      '/api/v1/ceo/dashboard',
      '/api/v1/ceo/divisions',
      '/api/v1/ceo/employees',
      '/api/v1/ceo/audit-logs',
    ];
    for (const ep of endpoints) {
      const r = await req(ep, { cookie: ceoCookie });
      assert.equal(r.status, 200, `Expected 200 on ${ep}, got ${r.status}`);
    }

    const divsRes = await req('/api/v1/ceo/divisions', { cookie: ceoCookie });
    const firstDiv = divsRes.json.divisions[0];
    const upd = await req(`/api/v1/ceo/divisions/${firstDiv.id}`, {
      method: 'PUT',
      cookie: ceoCookie,
      body: { name: 'IT Services & AI', default_sla_minutes: 8 },
    });
    assert.equal(upd.status, 200);
    assert.equal(upd.json.division.default_sla_minutes, 8);
  });

  it('deduplicates public enquiries and creates 10-minute SLA task', async () => {
    const db = await getDb();
    const div = await db.queryOne("SELECT id FROM business_divisions WHERE code = 'IT_SERVICES'");
    await db.execute(
      "INSERT INTO campaigns (platform, name, utm_campaign, budget, status) VALUES ('google_ads', 'Google IT', 'google_it_nov', 25000, 'active')"
    );

    const unauthorized = await req('/api/v1/public/enquiries', { method: 'POST', body: {} });
    assert.equal(unauthorized.status, 401);

    const payload = {
      customer_name: 'Ramesh Babu',
      phone: '9876543210',
      email: 'ramesh@example.com',
      preferred_language: 'te',
      business_division_id: div.id,
      utm_campaign: 'google_it_nov',
      gclid: 'GCLID_123',
      requirements_summary: 'Need ecommerce app',
      expected_budget_amount: 120000,
      consent_granted: true,
    };

    const first = await req('/api/v1/public/enquiries', {
      method: 'POST',
      headers: { 'X-Zippy-Api-Key': 'test-zippy-key' },
      body: payload,
    });
    assert.equal(first.status, 201);
    assert.equal(first.json.duplicate_merged, false);

    const second = await req('/api/v1/public/enquiries', {
      method: 'POST',
      headers: { 'X-Zippy-Api-Key': 'test-zippy-key' },
      body: { ...payload, phone: '+91 98765-43210' },
    });
    assert.equal(second.status, 200);
    assert.equal(second.json.duplicate_merged, true);
    assert.equal(second.json.lead_code, first.json.lead_code);
  });

  it('runs complete WhatsApp -> 10m Telecaller -> Sales Confirm Client -> Developer Dashboard Start Project -> CEO Alert flow', async () => {
    let outSeq = 0;
    setWhatsAppFetchOverride(async () => {
      outSeq += 1;
      return {
        ok: true,
        status: 200,
        json: async () => ({ messaging_product: 'whatsapp', messages: [{ id: `wamid.out.${outSeq}` }] }),
      };
    });

    const db = await getDb();
    await db.execute(
      `INSERT INTO api_integrations (provider, display_name, credentials_encrypted, webhook_secret_encrypted, verify_token_encrypted, is_active)
       VALUES ('whatsapp_cloud', 'Zippy Official WA', ?, ?, ?, 1)`,
      [
        encryptJson({ phone_number_id: '123456789', access_token: 'wa-test-token' }),
        encryptJson('zippy-meta-app-secret'),
        encryptJson('zippy-verify-token'),
      ]
    );

    const verify = await req('/api/v1/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=zippy-verify-token&hub.challenge=CHALLENGE_OK');
    assert.equal(verify.status, 200);
    assert.equal(verify.json, 'CHALLENGE_OK');

    const badSig = await req('/api/v1/webhooks/whatsapp', {
      method: 'POST',
      headers: { 'X-Hub-Signature-256': 'sha256=invalid' },
      body: { entry: [] },
    });
    assert.equal(badSig.status, 401);

    const div = await db.queryOne("SELECT id FROM business_divisions WHERE code = 'IT_SERVICES'");
    const model = await db.queryOne('SELECT id FROM business_models WHERE business_division_id = ? LIMIT 1', [div.id]);

    const sendWa = async (wamid, text, interactiveId = null) => {
      const msg = { from: '919123456789', id: wamid, timestamp: String(Date.now()), type: interactiveId ? 'interactive' : 'text' };
      if (interactiveId) msg.interactive = { type: 'list_reply', list_reply: { id: interactiveId, title: text } };
      else msg.text = { body: text };

      const raw = JSON.stringify({
        entry: [{ changes: [{ value: { contacts: [{ wa_id: '919123456789', profile: { name: 'Srinivas Rao' } }], messages: [msg] } }] }],
      });
      const sig = `sha256=${crypto.createHmac('sha256', 'zippy-meta-app-secret').update(raw).digest('hex')}`;
      const res = await req('/api/v1/webhooks/whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Hub-Signature-256': sig },
        body: raw,
      });
      assert.equal(res.status, 200);
    };

    await sendWa('wamid.1', 'Hi I saw your Instagram reel');
    await sendWa('wamid.2', 'IT Services', `div_${div.id}`);
    await sendWa('wamid.3', 'Web Development', `model_${model.id}`);
    await sendWa('wamid.4', 'Need an enterprise B2B portal');
    await sendWa('wamid.5', '₹1,50,000 - ₹5,00,000', 'budget_2');
    await sendWa('wamid.6', 'Yes, Call Me Now', 'sales_yes');

    const lead = await db.queryOne('SELECT * FROM leads ORDER BY id DESC LIMIT 1');
    assert.equal(lead.qualification_status, 'qualified');
    assert.equal(lead.lead_status, 'calling_pending');

    const tenMinMsg = await db.queryOne("SELECT * FROM whatsapp_messages WHERE lead_id = ? AND body_text LIKE '%within 10 minutes%'", [lead.id]);
    assert.ok(tenMinMsg);

    const task = await db.queryOne('SELECT * FROM calling_tasks WHERE lead_id = ?', [lead.id]);
    assert.equal(task.status, 'pending');

    const telCookie = await loginAs('telecaller@zippyenterprises.in');
    await req(`/api/v1/telecaller/tasks/${task.id}/start`, { method: 'POST', cookie: telCookie });
    const complete = await req(`/api/v1/telecaller/tasks/${task.id}/complete`, {
      method: 'POST',
      cookie: telCookie,
      body: {
        outcome: 'highly_interested',
        is_project_interested: 1,
        is_price_acceptable: 1,
        expected_budget: 250000,
        developer_discussion_required: 1,
        additional_requirements: 'Wants React + Node + PWA',
        notes: 'Customer wants to speak with developer.',
      },
    });
    assert.equal(complete.status, 200);

    const updatedLead = await db.queryOne('SELECT * FROM leads WHERE id = ?', [lead.id]);
    assert.equal(updatedLead.developer_discussion_required, 0);
    assert.equal(updatedLead.lead_status, 'highly_interested');
    assert.ok(updatedLead.requirements_summary.includes('Wants React + Node + PWA'));

    // Telecaller does NOT escalate directly to developer_assignments anymore
    const devAssign = await db.queryOne('SELECT * FROM developer_assignments WHERE lead_id = ?', [lead.id]);
    assert.equal(devAssign, null);

    // Sales Executive converts client, captures requirements, and sends directly to Web Developer via Confirm Clients
    const salesCookie = await loginAs('sales.exec@zippyenterprises.in');
    const fin = await req(`/api/v1/sales/leads/${lead.id}/finalize`, {
      method: 'POST',
      cookie: salesCookie,
      body: {
        business_name: 'Srinivas B2B Enterprises',
        project_name: 'Srinivas B2B Enterprise Portal',
        proposed_amount: 240000,
        final_amount: 230000,
        negotiation_status: 'agreed',
        customer_approval_status: 'approved',
        final_sales_status: 'project_won',
        service_track: 'web_developer',
        total_requirements: 'Auth & RBAC, WhatsApp Bot Integration, Admin Dashboard, PWA',
        delivery_timeline: '6 Weeks',
        maintenance_plan: 'monthly',
        advance_payment_status: 'partial',
        handover_status: 'handed_over',
        advance_amount: 75000,
      },
    });
    assert.equal(fin.status, 200);
    assert.ok(fin.json.it_project);
    assert.equal(fin.json.it_project.service_track, 'web_developer');
    assert.equal(fin.json.it_project.delivery_status, 'confirmed_pending_start');

    const project = await db.queryOne('SELECT * FROM projects WHERE lead_id = ?', [lead.id]);
    assert.ok(project);
    assert.equal(Number(project.confirmed_amount), 230000);
    assert.equal(project.service_track, 'web_developer');

    // Web Developer sees the confirmed client on their main Confirmed Clients dashboard and clicks Start Project
    const webCookie = await loginAs('web.dev@zippyenterprises.in');
    const webMe = await req('/api/v1/auth/me', { cookie: webCookie });
    assert.ok(webMe.json.notifications.some((n) => n.category === 'confirmed_client'));

    const webDash = await req('/api/v1/it-developers/dashboard?track=web_developer', { cookie: webCookie });
    assert.equal(webDash.status, 200);
    assert.equal(webDash.json.stats.confirmed_pending_start, 1);
    assert.equal(webDash.json.projects.length, 1);
    assert.equal(webDash.json.projects[0].business_name, 'Srinivas B2B Enterprises');
    assert.equal(webDash.json.projects[0].delivery_status, 'confirmed_pending_start');

    const started = await req(`/api/v1/it-developers/projects/${webDash.json.projects[0].id}/start`, {
      method: 'POST',
      cookie: webCookie,
    });
    assert.equal(started.status, 200);
    assert.equal(started.json.project.delivery_status, 'in_development');
    assert.ok(started.json.project.started_at);

    const updatedSalesProj = await db.queryOne('SELECT * FROM projects WHERE id = ?', [project.id]);
    assert.equal(updatedSalesProj.handover_status, 'in_delivery');

    // Developer submits completed project via top Submit Client Project endpoint -> auto-appears in Manager Dashboard
    const itProjectId = webDash.json.projects[0].id;
    const submittedRes = await req('/api/v1/it-developers/submit-project', {
      method: 'POST',
      cookie: webCookie,
      body: {
        it_project_id: itProjectId,
        title: 'Srinivas B2B Enterprise Portal — Production v1.0',
        deliverable_type: 'deployment',
        artifact_url: 'https://srinivas-b2b.example.com',
        repository_url: 'https://github.com/zippytechsystems/srinivas-b2b',
        notes: 'Completed with AI agents and QA verified.',
      },
    });
    assert.equal(submittedRes.status, 201);
    assert.equal(submittedRes.json.project.delivery_status, 'submitted_delivered');

    // Manager automatically sees the submitted client project with remaining deal balance (230000 - 75000 = 155000)
    const mgrCookie = await loginAs('sales.manager@zippyenterprises.in');
    const mgrMe = await req('/api/v1/auth/me', { cookie: mgrCookie });
    assert.ok(mgrMe.json.notifications.some((n) => n.category === 'project_submitted_for_closure'));

    const mgrDash = await req('/api/v1/manager/dashboard', { cookie: mgrCookie });
    assert.equal(mgrDash.status, 200);
    assert.equal(mgrDash.json.stats.submitted_pending_close, 1);
    assert.equal(mgrDash.json.submitted_projects.length, 1);
    assert.equal(mgrDash.json.submitted_projects[0].business_name, 'Srinivas B2B Enterprises');
    assert.equal(mgrDash.json.submitted_projects[0].balance_amount, 155000);

    // Manager records balance payment and closes the deal money
    const closedDeal = await req(`/api/v1/manager/projects/${itProjectId}/close-deal`, {
      method: 'POST',
      cookie: mgrCookie,
      body: {
        payment_amount: 155000,
        payment_method: 'UPI / NEFT',
        reference_number: 'UTR-FINAL-9901',
        notes: 'Final balance settled with client.',
        mark_fully_closed: true,
      },
    });
    assert.equal(closedDeal.status, 200);
    assert.equal(closedDeal.json.advance_payment_status, 'paid');
    assert.equal(closedDeal.json.total_paid, 230000);
    assert.equal(closedDeal.json.it_project.delivery_status, 'maintenance_active');

    const mgrDashAfter = await req('/api/v1/manager/dashboard', { cookie: mgrCookie });
    assert.equal(mgrDashAfter.json.stats.submitted_pending_close, 0);
    assert.equal(mgrDashAfter.json.stats.closed_deals_count, 1);

    const ceoCookie = await loginAs('zippyenterprises26@gmail.com', 'M.zippy@909');
    const meCeo = await req('/api/v1/auth/me', { cookie: ceoCookie });
    assert.ok(meCeo.json.notifications.some((n) => n.category === 'project_won'));
    assert.ok(meCeo.json.notifications.some((n) => n.category === 'deal_closed'));
  });

  it('supports direct Confirm Clients creation and Send-to-Developer handover across all 3 developer tracks', async () => {
    const salesCookie = await loginAs('sales.exec@zippyenterprises.in');

    // Direct confirmation for App Developer
    const appConfirm = await req('/api/v1/sales/confirm-clients', {
      method: 'POST',
      cookie: salesCookie,
      body: {
        business_name: 'FastKart Logistics',
        client_name: 'Kiran Kumar',
        client_phone: '+919900112233',
        project_title: 'Fleet & Driver Mobile App',
        total_requirements: 'Driver GPS tracking, POD photo upload, push alerts',
        confirmed_amount: 180000,
        advance_payment_status: 'partial',
        advance_amount: 50000,
        service_track: 'app_developer',
        delivery_timeline: '5 Weeks',
        maintenance_plan: 'quarterly',
      },
    });
    assert.equal(appConfirm.status, 201);
    assert.equal(appConfirm.json.it_project.service_track, 'app_developer');
    assert.equal(appConfirm.json.it_project.delivery_status, 'confirmed_pending_start');

    // Confirm without developer first, then send to AI Agent Developer
    const pendingConfirm = await req('/api/v1/sales/confirm-clients', {
      method: 'POST',
      cookie: salesCookie,
      body: {
        business_name: 'MedCare Clinics',
        client_name: 'Dr. Kavitha',
        client_phone: '+919900445566',
        project_title: 'Patient AI Support Bot',
        total_requirements: 'WhatsApp AI appointment scheduler in English & Telugu',
        confirmed_amount: 95000,
        service_track: null,
      },
    });
    assert.equal(pendingConfirm.status, 201);
    assert.equal(pendingConfirm.json.it_project, null);

    const sendAi = await req(`/api/v1/sales/projects/${pendingConfirm.json.project.id}/send-to-developer`, {
      method: 'POST',
      cookie: salesCookie,
      body: {
        service_track: 'ai_agent_developer',
        business_name: 'MedCare Clinics',
        total_requirements: 'WhatsApp AI appointment scheduler + CRM webhook sync',
        maintenance_plan: 'monthly',
      },
    });
    assert.equal(sendAi.status, 200);
    assert.equal(sendAi.json.it_project.service_track, 'ai_agent_developer');

    const appCookie = await loginAs('app.dev@zippyenterprises.in');
    const appDash = await req('/api/v1/it-developers/dashboard?track=app_developer', { cookie: appCookie });
    assert.equal(appDash.status, 200);
    assert.equal(appDash.json.projects.length, 1);
    assert.equal(appDash.json.projects[0].business_name, 'FastKart Logistics');

    const aiCookie = await loginAs('ai.dev@zippyenterprises.in');
    const aiDash = await req('/api/v1/it-developers/dashboard?track=ai_agent_developer', { cookie: aiCookie });
    assert.equal(aiDash.status, 200);
    assert.equal(aiDash.json.projects.length, 1);
    assert.equal(aiDash.json.projects[0].business_name, 'MedCare Clinics');
  });

  it('escalates overdue 10-minute calling tasks to Sales Manager', async () => {
    const db = await getDb();
    const past = new Date(Date.now() - 15 * 60_000).toISOString().slice(0, 19).replace('T', ' ');
    const duePast = new Date(Date.now() - 5 * 60_000).toISOString().slice(0, 19).replace('T', ' ');

    const lRes = await db.execute(
      `INSERT INTO leads (lead_code, customer_name, phone_raw, phone_e164, lead_source_id, lead_status, qualified_at, enquired_at)
       VALUES ('ZIP-2026-999999', 'Overdue Test', '9988776655', '+919988776655', 1, 'calling_pending', ?, ?)`,
      [past, past]
    );
    await db.execute(
      `INSERT INTO calling_tasks (lead_id, qualified_at, due_at, status, is_overdue) VALUES (?, ?, ?, 'pending', 0)`,
      [lRes.insertId, past, duePast]
    );

    const escalated = await processOverdueCallingTasks();
    assert.equal(escalated, 1);

    const mgr = await db.queryOne("SELECT id FROM users WHERE email = 'sales.manager@zippyenterprises.in'");
    const notif = await db.queryOne("SELECT * FROM notifications WHERE user_id = ? AND category = 'sla_escalation'", [mgr.id]);
    assert.ok(notif);
  });

  it('manages IT Service Developers (Web, App, AI Agent) intake, deliverables & maintenance', async () => {
    const webCookie = await loginAs('web.dev@zippyenterprises.in');
    const appCookie = await loginAs('app.dev@zippyenterprises.in');
    const aiCookie = await loginAs('ai.dev@zippyenterprises.in');

    // Web developer cannot access CEO command center
    const blockedCeo = await req('/api/v1/ceo/dashboard', { cookie: webCookie });
    assert.equal(blockedCeo.status, 403);

    // Web Developer enters new client website project with business name & total requirements
    const webProj = await req('/api/v1/it-developers/projects', {
      method: 'POST',
      cookie: webCookie,
      body: {
        service_track: 'web_developer',
        business_name: 'Sri Sai Textiles Pvt Ltd',
        client_name: 'Ramesh Babu',
        client_phone: '+919876500001',
        project_title: 'B2B E-Commerce Portal & Inventory Admin',
        total_requirements: 'Multi-vendor catalog, GST billing, Razorpay integration, WhatsApp order alerts',
        tech_stack: 'React.js + Node.js + MySQL 8',
        delivery_status: 'in_development',
        maintenance_plan: 'monthly',
      },
    });
    assert.equal(webProj.status, 201);
    assert.equal(webProj.json.project.service_track, 'web_developer');
    assert.equal(webProj.json.project.maintenance_status, 'active');

    // App Developer enters mobile app project
    const appProj = await req('/api/v1/it-developers/projects', {
      method: 'POST',
      cookie: appCookie,
      body: {
        service_track: 'app_developer',
        business_name: 'FreshKart Grocery Delivery',
        client_name: 'Anitha Reddy',
        project_title: 'Customer & Rider Mobile App (Android + iOS)',
        total_requirements: 'Live GPS rider tracking, UPI checkout, push notifications',
        tech_stack: 'Flutter + Node.js API',
        maintenance_plan: 'quarterly',
      },
    });
    assert.equal(appProj.status, 201);

    // AI Agent Automation Developer enters AI automation project
    const aiProj = await req('/api/v1/it-developers/projects', {
      method: 'POST',
      cookie: aiCookie,
      body: {
        service_track: 'ai_agent_developer',
        business_name: 'Apollo Diagnostics Franchise',
        client_name: 'Dr. Vikram',
        project_title: 'Multilingual WhatsApp AI Appointment & Report Agent',
        total_requirements: '24/7 Telugu/English/Hindi AI booking bot + CRM webhook sync',
        tech_stack: 'Gemini AI + WhatsApp Cloud API + Node.js',
        maintenance_plan: 'annual',
      },
    });
    assert.equal(aiProj.status, 201);

    const projectId = webProj.json.project.id;

    // Submit deliverable and transition to submitted_delivered
    const deliv = await req(`/api/v1/it-developers/projects/${projectId}/deliverables`, {
      method: 'POST',
      cookie: webCookie,
      body: {
        title: 'Production Deployment v1.0',
        deliverable_type: 'deployment',
        artifact_url: 'https://srisaitextiles.example.com',
        notes: 'Deployed and SSL verified',
        mark_submitted: true,
      },
    });
    assert.equal(deliv.status, 201);
    assert.equal(deliv.json.project.delivery_status, 'submitted_delivered');
    assert.ok(deliv.json.project.submitted_at);

    // Log maintenance service ticket and resolve it
    const ticket = await req(`/api/v1/it-developers/projects/${projectId}/maintenance`, {
      method: 'POST',
      cookie: webCookie,
      body: {
        ticket_type: 'feature_update',
        priority: 'high',
        title: 'Add bulk CSV price importer',
        description: 'Client requested CSV upload for 5000 SKUs',
      },
    });
    assert.equal(ticket.status, 201);
    assert.equal(ticket.json.log.status, 'open');

    const resolved = await req(`/api/v1/it-developers/maintenance/${ticket.json.log.id}`, {
      method: 'PUT',
      cookie: webCookie,
      body: {
        status: 'resolved',
        resolution_notes: 'Shipped streaming CSV importer with validation.',
      },
    });
    assert.equal(resolved.status, 200);
    assert.equal(resolved.json.log.status, 'resolved');
    assert.ok(resolved.json.log.resolved_at);

    // Home summary reflects all 3 IT Service Developer tracks
    const summary = await req('/api/v1/home/summary', { cookie: webCookie });
    assert.equal(summary.status, 200);
    assert.equal(summary.json.summary.it_developers.web, 1);
    assert.equal(summary.json.summary.it_developers.app, 1);
    assert.equal(summary.json.summary.it_developers.ai_agent, 1);
    assert.equal(summary.json.summary.it_developers.open_maintenance, 0);

    // Strict track isolation: Web Developer only sees Web Dev projects and gets 403 on other tracks
    const dashWebScoped = await req('/api/v1/it-developers/dashboard', { cookie: webCookie });
    assert.equal(dashWebScoped.status, 200);
    assert.equal(dashWebScoped.json.projects.length, 1);
    assert.equal(dashWebScoped.json.projects[0].business_name, 'Sri Sai Textiles Pvt Ltd');
    assert.ok(dashWebScoped.json.developers.length >= 3);

    assert.equal((await req('/api/v1/it-developers/dashboard?track=app_developer', { cookie: webCookie })).status, 403);
    assert.equal((await req(`/api/v1/it-developers/projects/${appProj.json.project.id}`, { cookie: webCookie })).status, 403);

    // Lead Developer / CEO can view all 3 developer tracks together
    const leadDevCookie = await loginAs('developer@zippyenterprises.in');
    const dashAll = await req('/api/v1/it-developers/dashboard', { cookie: leadDevCookie });
    assert.equal(dashAll.status, 200);
    assert.equal(dashAll.json.projects.length, 3);

    const dashWeb = await req('/api/v1/it-developers/dashboard?track=web_developer', { cookie: webCookie });
    assert.equal(dashWeb.status, 200);
    assert.equal(dashWeb.json.projects.length, 1);
    assert.equal(dashWeb.json.projects[0].business_name, 'Sri Sai Textiles Pvt Ltd');

    // Auto-split requirements into trackable milestones and complete first milestone
    const splitRes = await req(`/api/v1/it-developers/projects/${projectId}/milestones`, {
      method: 'POST',
      cookie: webCookie,
      body: { split_from_requirements: true },
    });
    assert.equal(splitRes.status, 201);
    assert.equal(splitRes.json.milestones.length, 4);

    const msDone = await req(`/api/v1/it-developers/milestones/${splitRes.json.milestones[0].id}`, {
      method: 'PUT',
      cookie: webCookie,
      body: { status: 'done' },
    });
    assert.equal(msDone.status, 200);
    assert.equal(msDone.json.milestone.status, 'done');

    // Save hosting / domain technical environment record
    const envRes = await req(`/api/v1/it-developers/projects/${projectId}/environments`, {
      method: 'POST',
      cookie: webCookie,
      body: {
        env_type: 'hosting_server',
        label: 'Production Cloud VPS',
        provider_name: 'Hostinger',
        endpoint_url: 'https://srisaitextiles.example.com',
        renewal_date: '2027-03-31',
      },
    });
    assert.equal(envRes.status, 201);

    const detail = await req(`/api/v1/it-developers/projects/${projectId}`, { cookie: webCookie });
    assert.equal(detail.status, 200);
    assert.equal(detail.json.milestones.length, 4);
    assert.equal(detail.json.environments.length, 1);
  });

  it('tracks completed Websites, Apps, and AI Agents in Existing Clients & Maintenance Dashboard with search, renewals & RBAC', async () => {
    const maintCookie = await loginAs('maintenance@zippyenterprises.in');
    assert.equal((await req('/api/v1/leads', { cookie: maintCookie })).status, 403);
    assert.equal((await req('/api/v1/sales/dashboard', { cookie: maintCookie })).status, 403);
    assert.equal((await req('/api/v1/manager/dashboard', { cookie: maintCookie })).status, 403);
    assert.equal((await req('/api/v1/it-developers/dashboard', { cookie: maintCookie })).status, 403);
    assert.equal((await req('/api/v1/ceo/dashboard', { cookie: maintCookie })).status, 403);

    const today = new Date();
    const pastDate = new Date(today.getTime() - 10 * 86400000).toISOString().slice(0, 10);
    const soonDate = new Date(today.getTime() + 10 * 86400000).toISOString().slice(0, 10);
    const futureDate = new Date(today.getTime() + 180 * 86400000).toISOString().slice(0, 10);

    const webClient = await req('/api/v1/existing-clients/projects', {
      method: 'POST',
      cookie: maintCookie,
      body: {
        service_track: 'web_developer',
        business_name: 'Kaveri Sweets & Bakery',
        client_name: 'Anitha Reddy',
        client_phone: '+919848011223',
        project_title: 'Kaveri Online Ordering Website',
        live_url: 'https://kaverisweets.example.com',
        maintenance_plan: 'annual',
        maintenance_status: 'active',
        maintenance_amount: 18000,
        maintenance_start_date: '2026-01-01',
        maintenance_renewal_date: futureDate,
      },
    });
    assert.equal(webClient.status, 201);
    assert.equal(webClient.json.project.maintenance_expiry_state, 'active');

    const appClient = await req('/api/v1/existing-clients/projects', {
      method: 'POST',
      cookie: maintCookie,
      body: {
        service_track: 'app_developer',
        business_name: 'MedExpress Diagnostics',
        client_name: 'Suresh Babu',
        project_title: 'MedExpress Android & iOS App',
        maintenance_plan: 'quarterly',
        maintenance_status: 'active',
        maintenance_amount: 24000,
        maintenance_start_date: '2026-02-01',
        maintenance_renewal_date: soonDate,
      },
    });
    assert.equal(appClient.status, 201);
    assert.equal(appClient.json.project.maintenance_expiry_state, 'expiring_soon');

    const aiClient = await req('/api/v1/existing-clients/projects', {
      method: 'POST',
      cookie: maintCookie,
      body: {
        service_track: 'ai_agent_developer',
        business_name: 'Pulse Dental Clinics',
        client_name: 'Dr. Kavya Rao',
        project_title: 'WhatsApp Appointment AI Agent',
        maintenance_plan: 'monthly',
        maintenance_status: 'active',
        maintenance_amount: 9500,
        maintenance_start_date: '2025-11-01',
        maintenance_renewal_date: pastDate,
      },
    });
    assert.equal(aiClient.status, 201);
    assert.equal(aiClient.json.project.maintenance_expiry_state, 'expired');

    const dashAll = await req('/api/v1/existing-clients/dashboard', { cookie: maintCookie });
    assert.equal(dashAll.status, 200);
    assert.equal(dashAll.json.can_see_all_tracks, true);
    assert.ok(dashAll.json.stats.websites >= 1);
    assert.ok(dashAll.json.stats.apps >= 1);
    assert.ok(dashAll.json.stats.ai_agents >= 1);
    assert.ok(dashAll.json.stats.expiring_soon >= 1);
    assert.ok(dashAll.json.stats.expired >= 1);

    // Search by client name & filter by category track
    const searchRes = await req('/api/v1/existing-clients/dashboard?search=Anitha', { cookie: maintCookie });
    assert.equal(searchRes.status, 200);
    assert.equal(searchRes.json.projects.length, 1);
    assert.equal(searchRes.json.projects[0].client_name, 'Anitha Reddy');

    const aiFilter = await req('/api/v1/existing-clients/dashboard?track=ai_agent_developer', { cookie: maintCookie });
    assert.equal(aiFilter.status, 200);
    assert.ok(aiFilter.json.projects.every((p) => p.service_track === 'ai_agent_developer'));

    // Manage Details: renew expired AI Agent client and log maintenance ticket
    const renewed = await req(`/api/v1/existing-clients/projects/${aiClient.json.project.id}`, {
      method: 'PUT',
      cookie: maintCookie,
      body: {
        maintenance_status: 'active',
        maintenance_amount: 12000,
        maintenance_renewal_date: futureDate,
        maintenance_notes: 'Renewed monthly AI prompt monitoring + Meta webhook SLA',
      },
    });
    assert.equal(renewed.status, 200);
    assert.equal(renewed.json.project.maintenance_expiry_state, 'active');
    assert.equal(Number(renewed.json.project.maintenance_amount), 12000);

    const ticket = await req(`/api/v1/existing-clients/projects/${webClient.json.project.id}/maintenance`, {
      method: 'POST',
      cookie: maintCookie,
      body: { ticket_type: 'ssl_domain', priority: 'high', title: 'Renew SSL certificate' },
    });
    assert.equal(ticket.status, 201);
    const resolved = await req(`/api/v1/existing-clients/maintenance/${ticket.json.log.id}`, {
      method: 'PUT',
      cookie: maintCookie,
      body: { status: 'resolved' },
    });
    assert.equal(resolved.status, 200);
    assert.equal(resolved.json.log.status, 'resolved');

    // Track isolation for single-track web developer on Existing Clients
    const webCookie = await loginAs('web.dev@zippyenterprises.in');
    const webExisting = await req('/api/v1/existing-clients/dashboard', { cookie: webCookie });
    assert.equal(webExisting.status, 200);
    assert.equal(webExisting.json.can_see_all_tracks, false);
    assert.ok(webExisting.json.projects.every((p) => p.service_track === 'web_developer'));
    assert.equal((await req('/api/v1/existing-clients/dashboard?track=app_developer', { cookie: webCookie })).status, 403);
    assert.equal((await req(`/api/v1/existing-clients/projects/${appClient.json.project.id}`, { cookie: webCookie })).status, 403);

    // Home summary includes existing_clients rollup
    const homeRes = await req('/api/v1/home/summary', { cookie: maintCookie });
    assert.equal(homeRes.status, 200);
    assert.ok(homeRes.json.summary.existing_clients.total >= 3);
    assert.ok(homeRes.json.summary.existing_clients.websites >= 1);
    assert.ok(homeRes.json.summary.existing_clients.apps >= 1);
    assert.ok(homeRes.json.summary.existing_clients.ai_agents >= 1);

    // Manager closes a standalone Sales deal WITH Maintenance AMC -> auto-appears in Existing Clients & Maintenance AND Projects
    const salesMgrCookie = await loginAs('sales.manager@zippyenterprises.in');
    const divRow = await (await import('../src/db/client.js')).getDb().then((d) =>
      d.queryOne("SELECT id FROM business_divisions WHERE is_active = 1 ORDER BY sort_order ASC LIMIT 1")
    );
    const { captureLead } = await import('../src/services/leadCaptureService.js');
    const { finalizeSalesLead } = await import('../src/services/salesFinalizationService.js');
    const dbInst = await (await import('../src/db/client.js')).getDb();
    const { lead: autoLead } = await captureLead(
      {
        customer_name: 'Narmada Agro Foods',
        phone: '+919701234567',
        email: 'ops@narmadaagro.example.com',
        business_division_id: divRow.id,
        source_code: 'manual',
        requirements_summary: 'B2B dealer portal + AMC support',
        lead_status: 'negotiation',
      },
      dbInst
    );
    const finalized = await finalizeSalesLead(
      autoLead.id,
      await dbInst.queryOne('SELECT * FROM users WHERE email = ?', ['sales.manager@zippyenterprises.in']),
      {
        project_name: 'Narmada Dealer Web Portal',
        final_amount: 85000,
        final_sales_status: 'project_won',
        advance_payment_status: 'partial',
        advance_amount: 35000,
      }
    );

    const managerCookie = await loginAs('manager@zippyenterprises.in');
    const closedFromMgr = await req(`/api/v1/manager/sales-projects/${finalized.project.id}/close-deal`, {
      method: 'POST',
      cookie: managerCookie,
      body: {
        payment_amount: 50000,
        payment_type: 'final',
        payment_method: 'UPI / NEFT',
        reference_number: 'UTR-AUTO-SYNC-01',
        mark_fully_closed: true,
        service_track: 'web_developer',
        maintenance_plan: 'annual',
        maintenance_status: 'active',
        maintenance_amount: 15000,
        maintenance_start_date: today.toISOString().slice(0, 10),
        maintenance_renewal_date: futureDate,
      },
    });
    assert.equal(closedFromMgr.status, 200);
    assert.equal(closedFromMgr.json.advance_payment_status, 'paid');
    assert.ok(closedFromMgr.json.existing_client_url);
    assert.equal(closedFromMgr.json.it_project.delivery_status, 'maintenance_active');
    assert.equal(Number(closedFromMgr.json.it_project.maintenance_amount), 15000);

    // Automatically appears in Existing Clients & Maintenance
    const syncedMaint = await req('/api/v1/existing-clients/dashboard?search=Narmada', { cookie: maintCookie });
    assert.equal(syncedMaint.status, 200);
    assert.equal(syncedMaint.json.projects.length, 1);
    assert.equal(syncedMaint.json.projects[0].client_name, 'Narmada Agro Foods');
    assert.equal(Number(syncedMaint.json.projects[0].maintenance_amount), 15000);
    assert.equal(syncedMaint.json.projects[0].maintenance_expiry_state, 'active');

    // Automatically updates Projects (/sales/confirm-clients) with PAID + AMC ACTIVE
    const salesProjectsAfter = await req('/api/v1/sales/confirm-clients', { cookie: salesMgrCookie });
    assert.equal(salesProjectsAfter.status, 200);
    const narmadaProject = salesProjectsAfter.json.projects.find((p) => p.project_name === 'Narmada Dealer Web Portal');
    assert.ok(narmadaProject);
    assert.equal(narmadaProject.advance_payment_status, 'paid');
    assert.equal(narmadaProject.it_delivery_status, 'maintenance_active');
    assert.equal(narmadaProject.it_maintenance_status, 'active');

    // Maintenance Manager received auto-sync alert
    const maintMe = await req('/api/v1/auth/me', { cookie: maintCookie });
    assert.ok(maintMe.json.notifications.some((n) => n.category === 'existing_client_synced'));
  });

  it('splits Sales confirmation into requirements-only Developer view (zero price leak) and Price+Maintenance role view for Manager', async () => {
    const salesExecCookie = await loginAs('sales.exec@zippyenterprises.in');
    const appCookie = await loginAs('app.dev@zippyenterprises.in');
    const managerCookie = await loginAs('manager@zippyenterprises.in');

    const startDate = new Date().toISOString().slice(0, 10);
    const renewalDate = new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10);

    // 1. Sales confirms App client with Requirements, Deal Price (180000), Advance (50000), and Maintenance (22000 Annual)
    const confirmed = await req('/api/v1/sales/confirm-clients', {
      method: 'POST',
      cookie: salesExecCookie,
      body: {
        business_name: 'Swathi Pharma Fleet',
        client_name: 'Swathi Nair',
        client_phone: '+919866554433',
        project_title: 'Fleet Delivery Rider App',
        total_requirements: 'Live GPS delivery tracking, OTP verification, route manifest',
        confirmed_amount: 180000,
        advance_payment_status: 'partial',
        advance_amount: 50000,
        service_track: 'app_developer',
        maintenance_plan: 'annual',
        maintenance_status: 'active',
        maintenance_amount: 22000,
        maintenance_start_date: startDate,
        maintenance_renewal_date: renewalDate,
        maintenance_notes: 'Play Store & App Store compliance + server monitoring',
      },
    });
    assert.equal(confirmed.status, 201);
    const itId = confirmed.json.it_project.id;

    // 2. Developer Dashboard receives requirements automatically under app_developer ONLY, with ZERO pricing exposed
    const appDash = await req('/api/v1/it-developers/dashboard', { cookie: appCookie });
    assert.equal(appDash.status, 200);
    const appRow = appDash.json.projects.find((p) => p.id === itId);
    assert.ok(appRow);
    assert.equal(appRow.total_requirements, 'Live GPS delivery tracking, OTP verification, route manifest');
    assert.equal(appRow.confirmed_amount, null);
    assert.equal(appRow.resolved_confirmed_amount, null);
    assert.equal(appRow.paid_amount, null);
    assert.equal(appRow.maintenance_amount, null);
    assert.equal(appRow.sales_payment_status, null);

    const appDetail = await req(`/api/v1/it-developers/projects/${itId}`, { cookie: appCookie });
    assert.equal(appDetail.status, 200);
    assert.equal(appDetail.json.project.confirmed_amount, null);
    assert.equal(appDetail.json.project.maintenance_amount, null);

    // Developers viewing Existing Clients also must not see pricing
    const devMaintView = await req('/api/v1/existing-clients/dashboard', { cookie: appCookie });
    assert.equal(devMaintView.status, 200);
    assert.equal(devMaintView.json.can_view_pricing, false);
    assert.equal(devMaintView.json.stats.total_maintenance_value, null);
    assert.ok(devMaintView.json.projects.every((p) => p.maintenance_amount === null && p.confirmed_amount === null));

    // 3. Manager Dashboard IMMEDIATELY displays Price & Maintenance entered by Sales saved under App Developer role
    const mgrNotifRes = await req('/api/v1/auth/me', { cookie: managerCookie });
    assert.ok(mgrNotifRes.json.notifications.some((n) => n.category === 'sales_project_for_manager'));

    const mgrAppQueue = await req('/api/v1/manager/dashboard?track=app_developer', { cookie: managerCookie });
    assert.equal(mgrAppQueue.status, 200);
    assert.ok(mgrAppQueue.json.stats.role_counts.app_developer >= 1);
    const mgrQueuedProj = mgrAppQueue.json.active_dev_projects.find((p) => p.id === itId);
    assert.ok(mgrQueuedProj);
    assert.equal(Number(mgrQueuedProj.deal_amount), 180000);
    assert.equal(Number(mgrQueuedProj.paid_amount), 50000);
    assert.equal(Number(mgrQueuedProj.balance_amount), 130000);
    assert.equal(mgrQueuedProj.maintenance_plan, 'annual');
    assert.equal(Number(mgrQueuedProj.maintenance_amount), 22000);

    // 4. Developer completes & clicks Submit Client Project (returns null pricing) -> Manager closes deal -> auto in Apps Existing Clients
    const devSubmit = await req('/api/v1/it-developers/submit-project', {
      method: 'POST',
      cookie: appCookie,
      body: {
        it_project_id: itId,
        title: 'Swathi Rider App v1.0 APK & iOS',
        artifact_url: 'https://play.google.com/store/apps/details?id=com.swathi.rider',
      },
    });
    assert.equal(devSubmit.status, 201);
    assert.equal(devSubmit.json.project.confirmed_amount, null);
    assert.equal(devSubmit.json.project.maintenance_amount, null);

    const mgrClose = await req(`/api/v1/manager/projects/${itId}/close-deal`, {
      method: 'POST',
      cookie: managerCookie,
      body: {
        payment_amount: 130000,
        payment_method: 'Bank Transfer',
        mark_fully_closed: true,
      },
    });
    assert.equal(mgrClose.status, 200);
    assert.equal(mgrClose.json.total_paid, 180000);
    assert.equal(mgrClose.json.advance_payment_status, 'paid');

    const maintCookie = await loginAs('maintenance@zippyenterprises.in');
    const appsMaint = await req('/api/v1/existing-clients/dashboard?track=app_developer&search=Swathi', { cookie: maintCookie });
    assert.equal(appsMaint.status, 200);
    assert.equal(appsMaint.json.can_view_pricing, true);
    assert.equal(appsMaint.json.projects.length, 1);
    assert.equal(Number(appsMaint.json.projects[0].maintenance_amount), 22000);
    assert.equal(appsMaint.json.projects[0].maintenance_expiry_state, 'active');
  });

  it('captures Ad Leads in Digital Marketing and auto-routes them into Sales Dashboard under matching Project Role', async () => {
    const mktCookie = await loginAs('marketing.manager@zippyenterprises.in');
    const salesExecCookie = await loginAs('sales.exec@zippyenterprises.in');

    // Create AI Agent Automation campaign in Digital Marketing
    const aiCamp = await req('/api/v1/marketing/campaigns', {
      method: 'POST',
      cookie: mktCookie,
      body: {
        name: 'Instagram AI Bot Automation Campaign',
        platform: 'instagram',
        service_track: 'ai_agent_developer',
        utm_campaign: 'ig_ai_bot_nov',
        budget: 25000,
      },
    });
    assert.equal(aiCamp.status, 201);
    assert.equal(aiCamp.json.campaign.service_track, 'ai_agent_developer');

    // Capture an Instagram ad customer lead tied to that campaign (inherits ai_agent_developer automatically)
    const adLead1 = await req('/api/v1/marketing/leads', {
      method: 'POST',
      cookie: mktCookie,
      body: {
        customer_name: 'Deepak Varma',
        phone: '+919949001122',
        campaign_id: aiCamp.json.campaign.id,
        requirements_summary: 'Saw your IG ad, need WhatsApp AI agent bot for clinic bookings',
        expected_budget_amount: 60000,
      },
    });
    assert.equal(adLead1.status, 201);
    assert.equal(adLead1.json.service_track, 'ai_agent_developer');

    // Capture a direct Google Ads Website lead
    const adLead2 = await req('/api/v1/marketing/leads', {
      method: 'POST',
      cookie: mktCookie,
      body: {
        customer_name: 'Lakshmi Builders',
        phone: '+919949003344',
        platform: 'google_ads',
        service_track: 'web_developer',
        requirements_summary: 'Corporate real estate website with property listings',
        expected_budget_amount: 45000,
      },
    });
    assert.equal(adLead2.status, 201);
    assert.equal(adLead2.json.service_track, 'web_developer');

    // Digital Marketing Dashboard itself shows Ad Leads and role counts
    const mktDash = await req('/api/v1/marketing/dashboard', { cookie: mktCookie });
    assert.equal(mktDash.status, 200);
    assert.ok(mktDash.json.ad_leads.some((l) => l.customer_name === 'Deepak Varma' && l.service_track === 'ai_agent_developer'));
    assert.ok(mktDash.json.ad_leads.some((l) => l.customer_name === 'Lakshmi Builders' && l.service_track === 'web_developer'));
    assert.ok(mktDash.json.stats.ai_agent_leads >= 1);
    assert.ok(mktDash.json.stats.web_leads >= 1);

    // Sales Dashboard AUTOMATICALLY displays both leads saved under their exact Project Role
    const salesAi = await req('/api/v1/sales/dashboard?track=ai_agent_developer', { cookie: salesExecCookie });
    assert.equal(salesAi.status, 200);
    assert.ok(salesAi.json.pipeline_leads.some((l) => l.customer_name === 'Deepak Varma' && l.resolved_service_track === 'ai_agent_developer'));
    assert.ok(salesAi.json.role_counts.ai_agent_developer >= 1);
    assert.ok(salesAi.json.role_counts.web_developer >= 1);

    const salesWeb = await req('/api/v1/sales/dashboard?track=web_developer', { cookie: salesExecCookie });
    assert.equal(salesWeb.status, 200);
    assert.ok(salesWeb.json.pipeline_leads.some((l) => l.customer_name === 'Lakshmi Builders' && l.resolved_service_track === 'web_developer'));

    // Sales Executive received ad_lead_routed_to_sales notification
    const salesMe = await req('/api/v1/auth/me', { cookie: salesExecCookie });
    assert.ok(salesMe.json.notifications.some((n) => n.category === 'ad_lead_routed_to_sales'));

    // Sales opening lead detail has project role pre-selected automatically
    const leadDetail = await req(`/api/v1/sales/leads/${adLead1.json.lead.id}`, { cookie: salesExecCookie });
    assert.equal(leadDetail.status, 200);
    assert.equal(leadDetail.json.lead.service_track, 'ai_agent_developer');

    // Home summary exposes separate marketing and sales metrics
    const homeRes = await req('/api/v1/home/summary', { cookie: salesExecCookie });
    assert.equal(homeRes.status, 200);
    assert.ok(homeRes.json.summary.marketing.ai_agent_leads >= 1);
    assert.ok(homeRes.json.summary.sales.web_leads >= 1);
  });

  it('auto-saves Manager deal closure into Accountant Clients Revenue by role, tracks Zippy Office expenses, calculates Net Balance & isolates RBAC', async () => {
    const acctCookie = await loginAs('accountant@zippyenterprises.in');
    const managerCookie = await loginAs('manager@zippyenterprises.in');
    const salesExecCookie = await loginAs('sales.exec@zippyenterprises.in');
    const webCookie = await loginAs('web.dev@zippyenterprises.in');
    const mktCookie = await loginAs('marketing.manager@zippyenterprises.in');

    // Only Accountant / Finance / CEO can access Accountant Dashboard & Office Expenses
    assert.equal((await req('/api/v1/accountant/dashboard', { cookie: acctCookie })).status, 200);
    assert.equal((await req('/api/v1/accountant/dashboard', { cookie: managerCookie })).status, 403);
    assert.equal((await req('/api/v1/accountant/dashboard', { cookie: salesExecCookie })).status, 403);
    assert.equal((await req('/api/v1/accountant/dashboard', { cookie: webCookie })).status, 403);
    assert.equal((await req('/api/v1/accountant/dashboard', { cookie: mktCookie })).status, 403);
    assert.equal((await req('/api/v1/leads', { cookie: acctCookie })).status, 403);
    assert.equal((await req('/api/v1/manager/dashboard', { cookie: acctCookie })).status, 403);
    assert.equal((await req('/api/v1/it-developers/dashboard', { cookie: acctCookie })).status, 403);

    // Sales confirms client under web_developer -> Manager closes ₹120,000 deal
    const confirmed = await req('/api/v1/sales/confirm-clients', {
      method: 'POST',
      cookie: salesExecCookie,
      body: {
        business_name: 'Deccan Logistics Group',
        client_name: 'Praveen Kumar',
        client_phone: '+919911223344',
        project_title: 'Fleet Logistics Web Portal',
        total_requirements: 'Shipment portal with tracking & GST invoices',
        confirmed_amount: 120000,
        advance_payment_status: 'partial',
        advance_amount: 30000,
        service_track: 'web_developer',
        maintenance_plan: 'annual',
        maintenance_amount: 18000,
      },
    });
    assert.equal(confirmed.status, 201);
    const itId = confirmed.json.it_project.id;

    const closed = await req(`/api/v1/manager/projects/${itId}/close-deal`, {
      method: 'POST',
      cookie: managerCookie,
      body: {
        payment_amount: 90000,
        payment_type: 'final',
        payment_method: 'UPI / NEFT',
        reference_number: 'UTR-ACCT-7788',
        mark_fully_closed: true,
      },
    });
    assert.equal(closed.status, 200);
    assert.equal(closed.json.total_paid, 120000);

    // Accountant AUTOMATICALLY sees Clients Revenue stored under Web Developer role + notification
    const acctMe = await req('/api/v1/auth/me', { cookie: acctCookie });
    assert.ok(acctMe.json.notifications.some((n) => n.category === 'client_revenue_synced'));

    const revWeb = await req('/api/v1/accountant/dashboard?track=web_developer', { cookie: acctCookie });
    assert.equal(revWeb.status, 200);
    assert.ok(revWeb.json.clients_revenue.deals.some((d) => d.business_name === 'Deccan Logistics Group' && d.total_paid_amount === 120000));
    assert.ok(revWeb.json.clients_revenue.role_revenue.web_developer >= 120000);

    // Option 1 (Zippy Office): Salaries (Digital Marketing + Developer), Workers, Office Rent & Custom Expense
    const expensesToAdd = [
      { expense_group: 'salary', category_label: 'Monthly Salary', department_role: 'Digital Marketing', recipient_name: 'Marketing Specialist', amount: 25000, expense_month: '2026-11' },
      { expense_group: 'salary', category_label: 'Monthly Salary', department_role: 'Web Developer', recipient_name: 'Web Developer Lead', amount: 45000, expense_month: '2026-11' },
      { expense_group: 'worker', category_label: 'Office Workers Wages', department_role: 'Office / Workers', recipient_name: 'Ramesh (Office Boy)', amount: 8000, expense_month: '2026-11' },
      { expense_group: 'office_rent', category_label: 'Office Rent & Electricity', department_role: 'Office / Workers', recipient_name: 'Hitech Tower Rent', amount: 20000, expense_month: '2026-11' },
      { expense_group: 'custom', category_label: 'Cloud Servers & API Credits', department_role: 'Other', recipient_name: 'AWS & OpenAI', amount: 7000, expense_month: '2026-11' },
    ];
    for (const exp of expensesToAdd) {
      const r = await req('/api/v1/accountant/expenses', { method: 'POST', cookie: acctCookie, body: exp });
      assert.equal(r.status, 201);
    }

    // Option 3: Total Expenses minus Clients Revenue = Net Remaining Balance
    const acctAfter = await req('/api/v1/accountant/dashboard', { cookie: acctCookie });
    assert.equal(acctAfter.status, 200);
    assert.equal(acctAfter.json.office_expenses.totals.digital_marketing_salaries, 25000);
    assert.equal(acctAfter.json.office_expenses.totals.developer_salaries, 45000);
    assert.equal(acctAfter.json.office_expenses.totals.workers, 8000);
    assert.equal(acctAfter.json.office_expenses.totals.office_rent, 20000);
    assert.equal(acctAfter.json.office_expenses.totals.custom, 7000);
    assert.equal(acctAfter.json.office_expenses.totals.total, 105000);
    assert.equal(
      acctAfter.json.summary.net_remaining_balance,
      acctAfter.json.summary.total_client_revenue - 105000
    );
    assert.ok(acctAfter.json.summary.net_remaining_balance > 0);
  });

  it('exposes systematic A-to-Z CEO pipeline metrics and stage lists: Today/Total Leads, Interested Leads, Confirmed Clients, Developers Pending, Manager Pending Money & Maintenance', async () => {
    const ceoCookie = await loginAs('zippyenterprises26@gmail.com', 'M.zippy@909');
    const mktCookie = await loginAs('marketing.manager@zippyenterprises.in');
    const telCookie = await loginAs('telecaller@zippyenterprises.in');
    const salesExecCookie = await loginAs('sales.exec@zippyenterprises.in');
    const webCookie = await loginAs('web.dev@zippyenterprises.in');
    const appCookie = await loginAs('app.dev@zippyenterprises.in');
    const aiCookie = await loginAs('ai.dev@zippyenterprises.in');
    const mgrCookie = await loginAs('manager@zippyenterprises.in');

    const before = await req('/api/v1/ceo/dashboard', { cookie: ceoCookie });
    assert.equal(before.status, 200);
    const beforeStats = before.json.stats;

    // 1. Capture Today Lead from Digital Marketing -> Telecaller marks it Highly Interested
    const mktLeadRes = await req('/api/v1/marketing/leads', {
      method: 'POST',
      cookie: mktCookie,
      body: {
        customer_name: 'Ganga Infra Developers',
        phone: '+919440112299',
        email: 'ceo@gangainfra.example.com',
        service_track: 'web_developer',
        source_code: 'facebook_lead_ad',
        requirements_summary: 'Real estate CRM + project showcase portal',
        expected_budget_amount: 140000,
        trigger_10min_sla: true,
      },
    });
    assert.equal(mktLeadRes.status, 201);
    const db = await getDb();
    const task = await db.queryOne('SELECT * FROM calling_tasks WHERE lead_id = ?', [mktLeadRes.json.lead.id]);
    assert.ok(task);
    await req(`/api/v1/telecaller/tasks/${task.id}/start`, { method: 'POST', cookie: telCookie });
    const telDone = await req(`/api/v1/telecaller/tasks/${task.id}/complete`, {
      method: 'POST',
      cookie: telCookie,
      body: {
        outcome: 'highly_interested',
        is_project_interested: 1,
        is_price_acceptable: 1,
        expected_budget: 140000,
        notes: 'Ready for proposal',
      },
    });
    assert.equal(telDone.status, 200);

    // 2. Confirmed Web Client that stays in Developers Pending (₹100k deal, ₹30k advance => ₹70k balance)
    const megha = await req('/api/v1/sales/confirm-clients', {
      method: 'POST',
      cookie: salesExecCookie,
      body: {
        business_name: 'Megha FinTech Labs',
        client_name: 'Karthik Varma',
        client_phone: '+919440112201',
        project_title: 'NBFC Loan Origination Web Platform',
        total_requirements: 'KYC upload, CIBIL webhook, admin underwriting console',
        confirmed_amount: 100000,
        advance_payment_status: 'partial',
        advance_amount: 30000,
        service_track: 'web_developer',
        maintenance_plan: 'annual',
        maintenance_amount: 15000,
      },
    });
    assert.equal(megha.status, 201);

    // 3. Confirmed App Client completed & submitted by App Dev -> ready for Manager money closure (₹160k - ₹40k = ₹120k due)
    const kaveri = await req('/api/v1/sales/confirm-clients', {
      method: 'POST',
      cookie: salesExecCookie,
      body: {
        business_name: 'Kaveri HealthTech',
        client_name: 'Dr. Ananya Rao',
        client_phone: '+919440112202',
        project_title: 'Doctor Video Teleconsultation App',
        total_requirements: 'Android + iOS consultation, e-prescription PDF, Razorpay',
        confirmed_amount: 160000,
        advance_payment_status: 'partial',
        advance_amount: 40000,
        service_track: 'app_developer',
        maintenance_plan: 'annual',
        maintenance_amount: 20000,
      },
    });
    assert.equal(kaveri.status, 201);
    const kaveriItId = kaveri.json.it_project.id;
    assert.equal((await req(`/api/v1/it-developers/projects/${kaveriItId}/start`, { method: 'POST', cookie: appCookie })).status, 200);
    const kaveriSubmit = await req('/api/v1/it-developers/submit-project', {
      method: 'POST',
      cookie: appCookie,
      body: {
        it_project_id: kaveriItId,
        title: 'Kaveri Teleconsultation App v1.0',
        deliverable_type: 'apk_ipa',
        artifact_url: 'https://kaverihealth.example.com/app',
        notes: 'Submitted to Manager for final client payment',
      },
    });
    assert.equal(kaveriSubmit.status, 201);

    // 4. Confirmed AI Agent Client submitted & fully closed by Manager -> Delivered & Maintenance Active
    const godavari = await req('/api/v1/sales/confirm-clients', {
      method: 'POST',
      cookie: salesExecCookie,
      body: {
        business_name: 'Godavari AI Retail',
        client_name: 'Ramesh Babu',
        client_phone: '+919440112203',
        project_title: '24/7 WhatsApp Inventory & Order AI Agent',
        total_requirements: 'Catalog sync, multilingual voice-to-order AI agent',
        confirmed_amount: 200000,
        advance_payment_status: 'partial',
        advance_amount: 50000,
        service_track: 'ai_agent_developer',
        maintenance_plan: 'annual',
        maintenance_amount: 24000,
      },
    });
    assert.equal(godavari.status, 201);
    const godavariItId = godavari.json.it_project.id;
    assert.equal((await req('/api/v1/it-developers/submit-project', {
      method: 'POST',
      cookie: aiCookie,
      body: {
        it_project_id: godavariItId,
        title: 'Godavari AI Agent Live Production',
        deliverable_type: 'ai_agent_endpoint',
        artifact_url: 'https://ai.godavariretail.example.com',
      },
    })).status, 201);

    const godavariClosed = await req(`/api/v1/manager/projects/${godavariItId}/close-deal`, {
      method: 'POST',
      cookie: mgrCookie,
      body: {
        payment_amount: 150000,
        payment_type: 'final',
        payment_method: 'NEFT',
        reference_number: 'UTR-CEO-E2E-99',
        mark_fully_closed: true,
        maintenance_plan: 'annual',
        maintenance_status: 'active',
        maintenance_amount: 24000,
      },
    });
    assert.equal(godavariClosed.status, 200);

    // 5. Verify CEO Command Center aggregates every pipeline stage & exact lists systematically
    const after = await req('/api/v1/ceo/dashboard', { cookie: ceoCookie });
    assert.equal(after.status, 200);
    const s = after.json.stats;

    assert.equal(s.total_leads, beforeStats.total_leads + 4);
    assert.equal(s.today_leads, beforeStats.today_leads + 4);
    assert.equal(s.interested_leads, beforeStats.interested_leads + 1);
    assert.equal(s.confirmed_clients, beforeStats.confirmed_clients + 3);
    assert.equal(s.developers_pending_projects, beforeStats.developers_pending_projects + 1);
    assert.equal(s.developers_pending_web, beforeStats.developers_pending_web + 1);
    assert.equal(s.manager_pending_deals_count, beforeStats.manager_pending_deals_count + 2);
    assert.equal(s.manager_pending_ready_to_close, beforeStats.manager_pending_ready_to_close + 1);
    assert.equal(s.manager_pending_balance_amount, beforeStats.manager_pending_balance_amount + 70000 + 120000);
    assert.equal(s.completed_and_maintenance_count, beforeStats.completed_and_maintenance_count + 2);
    assert.equal(s.collected_revenue, beforeStats.collected_revenue + 30000 + 40000 + 200000);
    assert.equal(s.net_remaining_balance, s.collected_revenue - s.office_expenses);

    assert.ok(after.json.interested_leads_list.some((l) => l.customer_name === 'Ganga Infra Developers' && l.lead_status === 'highly_interested'));
    assert.ok(after.json.confirmed_clients_list.some((p) => p.business_name === 'Megha FinTech Labs'));
    assert.ok(after.json.confirmed_clients_list.some((p) => p.business_name === 'Kaveri HealthTech'));
    assert.ok(after.json.confirmed_clients_list.some((p) => p.business_name === 'Godavari AI Retail'));
    assert.ok(after.json.developers_pending_list.some((p) => p.business_name === 'Megha FinTech Labs' && p.service_track === 'web_developer'));
    assert.ok(!after.json.developers_pending_list.some((p) => p.business_name === 'Kaveri HealthTech'));
    assert.ok(after.json.manager_pending_deals_list.some((d) => d.business_name === 'Kaveri HealthTech' && Number(d.balance_amount) === 120000));
    assert.ok(after.json.manager_pending_deals_list.some((d) => d.business_name === 'Megha FinTech Labs' && Number(d.balance_amount) === 70000));
    assert.ok(!after.json.manager_pending_deals_list.some((d) => d.business_name === 'Godavari AI Retail'));
    assert.ok(after.json.completed_maintenance_list.some((m) => m.business_name === 'Kaveri HealthTech' && m.delivery_status === 'submitted_delivered'));
    assert.ok(after.json.completed_maintenance_list.some((m) => m.business_name === 'Godavari AI Retail' && m.service_track === 'ai_agent_developer'));
  });

  it('strictly isolates Web Sales, App Sales & AI Agent Sales so each role sees and confirms ONLY its own project track', async () => {
    const mktCookie = await loginAs('marketing.manager@zippyenterprises.in');
    const webSalesCookie = await loginAs('web.sales@zippyenterprises.in');
    const appSalesCookie = await loginAs('app.sales@zippyenterprises.in');
    const aiSalesCookie = await loginAs('ai.sales@zippyenterprises.in');

    // Capture 3 Ad Leads across the 3 project tracks from Digital Marketing
    const webLeadRes = await req('/api/v1/marketing/leads', {
      method: 'POST',
      cookie: mktCookie,
      body: {
        customer_name: 'Kaveri B2B Ecommerce',
        phone: '+919550111221',
        service_track: 'web_developer',
        source_code: 'facebook_lead_ad',
        requirements_summary: 'B2B wholesale ecommerce portal',
        expected_budget_amount: 110000,
      },
    });
    assert.equal(webLeadRes.status, 201);
    const webLeadId = webLeadRes.json.lead.id;

    const appLeadRes = await req('/api/v1/marketing/leads', {
      method: 'POST',
      cookie: mktCookie,
      body: {
        customer_name: 'Vijaya Ride App',
        phone: '+919550111222',
        service_track: 'app_developer',
        source_code: 'instagram_lead_ad',
        requirements_summary: 'Android & iOS cab booking mobile app',
        expected_budget_amount: 190000,
      },
    });
    assert.equal(appLeadRes.status, 201);
    const appLeadId = appLeadRes.json.lead.id;

    const aiLeadRes = await req('/api/v1/marketing/leads', {
      method: 'POST',
      cookie: mktCookie,
      body: {
        customer_name: 'Pragathi Support AI Bot',
        phone: '+919550111223',
        service_track: 'ai_agent_developer',
        source_code: 'google_ads',
        requirements_summary: 'WhatsApp customer service AI agent workflow',
        expected_budget_amount: 95000,
      },
    });
    assert.equal(aiLeadRes.status, 201);
    const aiLeadId = aiLeadRes.json.lead.id;

    // Notifications go strictly to the matching Sales track role
    const webMe = await req('/api/v1/auth/me', { cookie: webSalesCookie });
    assert.ok(webMe.json.notifications.some((n) => n.category === 'ad_lead_routed_to_sales' && n.message.includes(webLeadRes.json.lead.lead_code)));
    assert.ok(!webMe.json.notifications.some((n) => n.message.includes(appLeadRes.json.lead.lead_code) || n.message.includes(aiLeadRes.json.lead.lead_code)));

    // Web Sales sees ONLY web_developer leads and gets 403 on app_developer / ai_agent_developer
    const webDash = await req('/api/v1/sales/dashboard', { cookie: webSalesCookie });
    assert.equal(webDash.status, 200);
    assert.equal(webDash.json.can_see_all_tracks, false);
    assert.deepEqual(webDash.json.allowed_tracks, ['web_developer']);
    assert.equal(webDash.json.role_counts.app_developer, 0);
    assert.equal(webDash.json.role_counts.ai_agent_developer, 0);
    assert.ok(webDash.json.pipeline_leads.every((l) => l.resolved_service_track === 'web_developer'));
    assert.ok(webDash.json.pipeline_leads.some((l) => l.id === webLeadId));

    assert.equal((await req('/api/v1/sales/dashboard?track=app_developer', { cookie: webSalesCookie })).status, 403);
    assert.equal((await req('/api/v1/sales/dashboard?track=ai_agent_developer', { cookie: webSalesCookie })).status, 403);
    assert.equal((await req(`/api/v1/sales/leads/${appLeadId}`, { cookie: webSalesCookie })).status, 403);
    assert.equal((await req(`/api/v1/sales/leads/${aiLeadId}`, { cookie: webSalesCookie })).status, 403);
    assert.equal((await req(`/api/v1/leads/${appLeadId}`, { cookie: webSalesCookie })).status, 403);
    assert.equal((await req(`/api/v1/sales/leads/${webLeadId}`, { cookie: webSalesCookie })).status, 200);

    // App Sales sees ONLY app_developer leads & AI Sales sees ONLY ai_agent_developer leads
    const appDash = await req('/api/v1/sales/dashboard', { cookie: appSalesCookie });
    assert.equal(appDash.status, 200);
    assert.ok(appDash.json.pipeline_leads.every((l) => l.resolved_service_track === 'app_developer'));
    assert.ok(appDash.json.pipeline_leads.some((l) => l.id === appLeadId));
    assert.equal((await req(`/api/v1/sales/leads/${webLeadId}`, { cookie: appSalesCookie })).status, 403);

    const aiDash = await req('/api/v1/sales/dashboard', { cookie: aiSalesCookie });
    assert.equal(aiDash.status, 200);
    assert.ok(aiDash.json.pipeline_leads.every((l) => l.resolved_service_track === 'ai_agent_developer'));
    assert.ok(aiDash.json.pipeline_leads.some((l) => l.id === aiLeadId));
    assert.equal((await req(`/api/v1/sales/leads/${appLeadId}`, { cookie: aiSalesCookie })).status, 403);

    // Home summary isolates sales track counts for single-track Sales users
    const webHome = await req('/api/v1/home/summary', { cookie: webSalesCookie });
    assert.equal(webHome.status, 200);
    assert.equal(webHome.json.summary.sales.app_leads, 0);
    assert.equal(webHome.json.summary.sales.ai_agent_leads, 0);
    assert.equal(webHome.json.summary.sales.pipeline_leads, webHome.json.summary.sales.web_leads);

    // Confirm Clients / Finalize blocks cross-track writes and permits own-track confirms
    const badConfirm = await req('/api/v1/sales/confirm-clients', {
      method: 'POST',
      cookie: webSalesCookie,
      body: {
        business_name: 'Cross Track Attempt',
        client_name: 'Test',
        client_phone: '+919550111299',
        project_title: 'Wrong Track App',
        total_requirements: 'Blocked mobile app creation',
        confirmed_amount: 100000,
        service_track: 'app_developer',
      },
    });
    assert.equal(badConfirm.status, 403);

    const badFinalize = await req(`/api/v1/sales/leads/${webLeadId}/finalize`, {
      method: 'POST',
      cookie: webSalesCookie,
      body: {
        business_name: 'Kaveri B2B Ecommerce',
        project_name: 'Cross Track Switch',
        proposed_amount: 110000,
        final_amount: 110000,
        negotiation_status: 'agreed',
        customer_approval_status: 'approved',
        final_sales_status: 'project_won',
        service_track: 'ai_agent_developer',
        total_requirements: 'Should be blocked',
      },
    });
    assert.equal(badFinalize.status, 403);

    const okFinalize = await req(`/api/v1/sales/leads/${webLeadId}/finalize`, {
      method: 'POST',
      cookie: webSalesCookie,
      body: {
        business_name: 'Kaveri B2B Ecommerce',
        project_name: 'Kaveri Wholesale Portal',
        proposed_amount: 110000,
        final_amount: 110000,
        negotiation_status: 'agreed',
        customer_approval_status: 'approved',
        final_sales_status: 'project_won',
        service_track: 'web_developer',
        total_requirements: 'Catalog, GST billing & Razorpay checkout',
        advance_payment_status: 'partial',
        advance_amount: 40000,
      },
    });
    assert.equal(okFinalize.status, 200);
    assert.equal(okFinalize.json.it_project.service_track, 'web_developer');
  });

  it('supports IT Software Startup Ideas & Business Products from idea -> build -> Digital Marketing campaign -> buyer lead -> sale -> Accountant sync', async () => {
    const mktCookie = await loginAs('marketing.manager@zippyenterprises.in');
    const salesMgrCookie = await loginAs('sales.manager@zippyenterprises.in');
    const webDevCookie = await loginAs('web.dev@zippyenterprises.in');
    const acctCookie = await loginAs('accountant@zippyenterprises.in');
    const maintCookie = await loginAs('maintenance@zippyenterprises.in');

    // RBAC check
    assert.equal((await req('/api/v1/startup-products/dashboard', { cookie: mktCookie })).status, 200);
    assert.equal((await req('/api/v1/startup-products/dashboard', { cookie: webDevCookie })).status, 200);
    assert.equal((await req('/api/v1/startup-products/dashboard', { cookie: maintCookie })).status, 403);

    // 1. Developer/Team logs an IT Startup Idea & moves it through MVP Building -> Ready to Sell
    const createProd = await req('/api/v1/startup-products/products', {
      method: 'POST',
      cookie: webDevCookie,
      body: {
        product_name: 'Zippy Smart Clinic SaaS',
        tagline: 'AI appointment & billing software for clinics',
        product_type: 'web_saas',
        stage: 'idea',
        target_audience: 'Multi-specialty clinics',
        tech_stack: 'React + Node.js + MySQL',
        pricing_model: 'subscription',
        selling_price: 25000,
        monthly_price: 2500,
      },
    });
    assert.equal(createProd.status, 201);
    const prodId = createProd.json.product.id;

    const buildPatch = await req(`/api/v1/startup-products/products/${prodId}`, {
      method: 'PATCH',
      cookie: webDevCookie,
      body: { stage: 'mvp_building', activity_note: 'Core patient & billing modules built' },
    });
    assert.equal(buildPatch.status, 200);
    assert.equal(buildPatch.json.product.stage, 'mvp_building');

    // 2. Launch Digital Marketing Campaign directly from Startup Product -> auto-moves to live_selling
    const campRes = await req(`/api/v1/startup-products/products/${prodId}/launch-campaign`, {
      method: 'POST',
      cookie: mktCookie,
      body: {
        name: 'Smart Clinic SaaS FB Launch',
        platform: 'facebook',
        budget: 20000,
      },
    });
    assert.equal(campRes.status, 201);
    assert.equal(campRes.json.campaign.service_track, 'startup_product');
    assert.equal(campRes.json.campaign.startup_product_id, prodId);

    // 3. Digital Marketing captures Buyer Ad Lead for that product -> appears in Sales + Startup Products
    const buyerLeadRes = await req('/api/v1/marketing/leads', {
      method: 'POST',
      cookie: mktCookie,
      body: {
        customer_name: 'Sunrise Dental Care',
        phone: '+919848011223',
        email: 'admin@sunrisedental.example.com',
        campaign_id: campRes.json.campaign.id,
        service_track: 'startup_product',
        startup_product_id: prodId,
        expected_budget_amount: 45000,
        requirements_summary: 'Need annual license + 5 doctor seats for Zippy Smart Clinic SaaS',
        trigger_10min_sla: true,
      },
    });
    assert.equal(buyerLeadRes.status, 201);
    assert.equal(buyerLeadRes.json.service_track, 'startup_product');
    const buyerLeadId = buyerLeadRes.json.lead.id;

    const salesSp = await req('/api/v1/sales/dashboard?track=startup_product', { cookie: salesMgrCookie });
    assert.equal(salesSp.status, 200);
    assert.ok(salesSp.json.role_counts.startup_product >= 1);
    assert.ok(salesSp.json.pipeline_leads.some((l) => l.customer_name === 'Sunrise Dental Care'));

    // 4. Record Product Sale -> syncs revenue to Accountant & Home Summary
    const saleRes = await req(`/api/v1/startup-products/products/${prodId}/sales`, {
      method: 'POST',
      cookie: salesMgrCookie,
      body: {
        linked_lead_id: buyerLeadId,
        buyer_name: 'Dr. Kiran Kumar',
        buyer_business: 'Sunrise Dental Care',
        buyer_phone: '+919848011223',
        plan_type: 'annual',
        seats_or_units: 5,
        sale_amount: 45000,
        payment_status: 'paid',
        payment_method: 'UPI / Razorpay',
      },
    });
    assert.equal(saleRes.status, 201);
    assert.equal(Number(saleRes.json.sale.sale_amount), 45000);

    const acctSp = await req('/api/v1/accountant/dashboard?track=startup_product', { cookie: acctCookie });
    assert.equal(acctSp.status, 200);
    assert.ok(acctSp.json.clients_revenue.role_revenue.startup_product >= 45000);
    assert.ok(acctSp.json.clients_revenue.deals.some((d) => d.client_display_name === 'Sunrise Dental Care' && d.total_paid_amount === 45000));

    const homeRes = await req('/api/v1/home/summary', { cookie: mktCookie });
    assert.equal(homeRes.status, 200);
    assert.ok(homeRes.json.summary.startup_products.total >= 1);
    assert.ok(homeRes.json.summary.startup_products.selling >= 1);
    assert.ok(homeRes.json.summary.startup_products.revenue >= 45000);
    assert.ok(homeRes.json.summary.startup_products.product_leads >= 1);
  });

  it('runs full Startup Product operations flow from Digital Marketing Ads -> Telecaller 10m SLA -> Sales Confirm -> Developer Build -> Manager Deal Close -> Existing Clients Maintenance -> Accountant & CEO', async () => {
    const ceoCookie = await loginAs('zippyenterprises26@gmail.com', 'M.zippy@909');
    const mktCookie = await loginAs('marketing.manager@zippyenterprises.in');
    const telCookie = await loginAs('telecaller@zippyenterprises.in');
    const salesExecCookie = await loginAs('sales.exec@zippyenterprises.in');
    const devCookie = await loginAs('developer@zippyenterprises.in');
    const webDevCookie = await loginAs('web.dev@zippyenterprises.in');
    const mgrCookie = await loginAs('sales.manager@zippyenterprises.in');
    const maintCookie = await loginAs('maintenance@zippyenterprises.in');
    const acctCookie = await loginAs('accountant@zippyenterprises.in');

    // 1. Create Startup Product & Own Company Website, and launch Digital Marketing campaign
    const ownSiteRes = await req('/api/v1/startup-products/products', {
      method: 'POST',
      cookie: ceoCookie,
      body: {
        product_name: 'Zippy Tech Official Website',
        product_type: 'company_website',
        stage: 'live_selling',
        pricing_model: 'internal_company',
        landing_page_url: 'https://zippytech.in',
      },
    });
    assert.equal(ownSiteRes.status, 201);
    assert.equal(ownSiteRes.json.product.product_type, 'company_website');
    assert.equal(ownSiteRes.json.product.pricing_model, 'internal_company');

    const prodRes = await req('/api/v1/startup-products/products', {
      method: 'POST',
      cookie: mktCookie,
      body: {
        product_name: 'Zippy Agro ERP Suite',
        product_type: 'web_saas',
        stage: 'live_selling',
        pricing_model: 'subscription',
        selling_price: 90000,
        monthly_price: 4500,
      },
    });
    assert.equal(prodRes.status, 201);
    const prodId = prodRes.json.product.id;

    const campRes = await req(`/api/v1/startup-products/products/${prodId}/launch-campaign`, {
      method: 'POST',
      cookie: mktCookie,
      body: {
        name: 'YouTube Agro ERP Product Ads',
        platform: 'google',
        budget: 18000,
      },
    });
    assert.equal(campRes.status, 201);
    assert.equal(campRes.json.campaign.service_track, 'startup_product');

    // 2. Capture Ad Lead -> auto-creates Telecaller 10-min SLA task
    const leadRes = await req('/api/v1/marketing/leads', {
      method: 'POST',
      cookie: mktCookie,
      body: {
        customer_name: 'Kisan Agro Mills Pvt Ltd',
        phone: '+919849099887',
        campaign_id: campRes.json.campaign.id,
        requirements_summary: 'Need multi-branch billing + GST module in Zippy Agro ERP',
        expected_budget_amount: 95000,
      },
    });
    assert.equal(leadRes.status, 201);
    assert.equal(leadRes.json.service_track, 'startup_product');
    const leadId = leadRes.json.lead.id;

    const telDash = await req('/api/v1/telecaller/dashboard', { cookie: telCookie });
    assert.equal(telDash.status, 200);
    const task = (telDash.json.due_within_10min || []).find((t) => t.lead_id === leadId);
    assert.ok(task, 'Expected 10-min calling task for startup_product ad lead');

    // 3. Telecaller completes 10-Min SLA call
    const startCall = await req(`/api/v1/telecaller/tasks/${task.id}/start`, { method: 'POST', cookie: telCookie });
    assert.equal(startCall.status, 200);
    const completeCall = await req(`/api/v1/telecaller/tasks/${task.id}/complete`, {
      method: 'POST',
      cookie: telCookie,
      body: {
        outcome: 'highly_interested',
        is_project_interested: 1,
        is_price_acceptable: 1,
        expected_budget: 90000,
        additional_requirements: 'Cloud backup + Annual AMC requested',
        notes: 'Client ready to buy Startup Product deployment',
      },
    });
    assert.equal(completeCall.status, 200);

    // 4. Sales confirms client under startup_product track -> sends to Developer Dashboard
    const salesSp = await req('/api/v1/sales/dashboard?track=startup_product', { cookie: salesExecCookie });
    assert.equal(salesSp.status, 200);
    assert.ok(salesSp.json.pipeline_leads.some((l) => l.id === leadId));

    const finRes = await req(`/api/v1/sales/leads/${leadId}/finalize`, {
      method: 'POST',
      cookie: salesExecCookie,
      body: {
        business_name: 'Kisan Agro Mills Pvt Ltd',
        project_name: 'Zippy Agro ERP Deployment',
        proposed_amount: 95000,
        final_amount: 90000,
        negotiation_status: 'agreed',
        customer_approval_status: 'approved',
        final_sales_status: 'project_won',
        service_track: 'startup_product',
        total_requirements: 'Multi-branch billing + GST + Cloud AMC',
        delivery_timeline: '3 Weeks',
        maintenance_plan: 'annual',
        maintenance_status: 'active',
        maintenance_amount: 12000,
        advance_payment_status: 'partial',
        handover_status: 'handed_over',
        advance_amount: 30000,
      },
    });
    assert.equal(finRes.status, 200);
    assert.ok(finRes.json.it_project);
    assert.equal(finRes.json.it_project.service_track, 'startup_product');
    assert.equal(finRes.json.it_project.delivery_status, 'confirmed_pending_start');
    const itProjectId = finRes.json.it_project.id;

    // 5. Single-track Web Dev stays isolated (403); Lead Developer sees, starts & submits Startup Product project
    assert.equal((await req('/api/v1/it-developers/dashboard?track=startup_product', { cookie: webDevCookie })).status, 403);
    const devSp = await req('/api/v1/it-developers/dashboard?track=startup_product', { cookie: devCookie });
    assert.equal(devSp.status, 200);
    assert.ok(devSp.json.stats.startup_product >= 1);
    assert.ok(devSp.json.projects.some((p) => p.id === itProjectId));

    const devStart = await req(`/api/v1/it-developers/projects/${itProjectId}/start`, { method: 'POST', cookie: devCookie });
    assert.equal(devStart.status, 200);

    const devSubmit = await req('/api/v1/it-developers/submit-project', {
      method: 'POST',
      cookie: devCookie,
      body: {
        it_project_id: itProjectId,
        title: 'Zippy Agro ERP Live Production',
        deliverable_type: 'deployment',
        artifact_url: 'https://kisan-agro.zippy.in',
        notes: 'Deployed and verified',
      },
    });
    assert.equal(devSubmit.status, 201);
    assert.equal(devSubmit.json.project.delivery_status, 'submitted_delivered');

    // 6. Manager sees submitted Startup Product deal & closes remaining ₹60,000 balance w/ AMC
    const mgrSp = await req('/api/v1/manager/dashboard?track=startup_product', { cookie: mgrCookie });
    assert.equal(mgrSp.status, 200);
    assert.ok(mgrSp.json.stats.role_counts.startup_product >= 1);
    assert.ok(mgrSp.json.submitted_projects.some((p) => p.id === itProjectId && p.balance_amount === 60000));

    const closeRes = await req(`/api/v1/manager/projects/${itProjectId}/close-deal`, {
      method: 'POST',
      cookie: mgrCookie,
      body: {
        payment_amount: 60000,
        payment_method: 'UPI / NEFT',
        reference_number: 'UTR-AGRO-2026',
        maintenance_plan: 'annual',
        maintenance_amount: 12000,
        maintenance_status: 'active',
        mark_fully_closed: true,
      },
    });
    assert.equal(closeRes.status, 200);
    assert.equal(closeRes.json.advance_payment_status, 'paid');
    assert.equal(closeRes.json.total_paid, 90000);
    assert.equal(closeRes.json.it_project.delivery_status, 'maintenance_active');

    // 7. Existing Clients & Maintenance Dashboard lists Startup Product client under Active AMC
    const maintSp = await req('/api/v1/existing-clients/dashboard?track=startup_product', { cookie: maintCookie });
    assert.equal(maintSp.status, 200);
    assert.ok(maintSp.json.stats.startup_products >= 1);
    assert.ok(maintSp.json.projects.some((p) => p.id === itProjectId && p.maintenance_status === 'active'));

    // 8. Accountant & Home & CEO dashboards reflect Startup Product revenue and counts
    const acctSp = await req('/api/v1/accountant/dashboard?track=startup_product', { cookie: acctCookie });
    assert.equal(acctSp.status, 200);
    assert.ok(acctSp.json.clients_revenue.role_revenue.startup_product >= 90000);

    const homeSp = await req('/api/v1/home/summary', { cookie: ceoCookie });
    assert.equal(homeSp.status, 200);
    assert.ok(homeSp.json.summary.it_developers.startup_product >= 1);
    assert.ok(homeSp.json.summary.existing_clients.startup_products >= 1);

    const ceoSp = await req('/api/v1/ceo/dashboard', { cookie: ceoCookie });
    assert.equal(ceoSp.status, 200);
    assert.equal(typeof ceoSp.json.stats.developers_pending_startup, 'number');
  });

  it('runs Flow A: Own Company Startup Idea/Website -> Zippy Pvt Ltd Dev Projects -> Manager Expense Check -> CEO Startup Review -> Maintenance Checking -> Developer Own Maintenance', async () => {
    const ceoCookie = await loginAs('zippyenterprises26@gmail.com', 'M.zippy@909');
    const webDevCookie = await loginAs('web.dev@zippyenterprises.in');
    const devCookie = await loginAs('developer@zippyenterprises.in');
    const mgrCookie = await loginAs('sales.manager@zippyenterprises.in');
    const maintCookie = await loginAs('maintenance@zippyenterprises.in');

    // 1. Add Own Company Website / Startup Idea & send directly to Zippy Enterprises Private Limited Projects
    const createRes = await req('/api/v1/startup-products/products', {
      method: 'POST',
      cookie: ceoCookie,
      body: {
        product_name: 'Zippy AI Automation Agency Site',
        tagline: 'Own company official automation platform',
        product_type: 'company_website',
        stage: 'idea',
        pricing_model: 'internal_company',
        tech_stack: 'React + Node.js + Gemini API',
        landing_page_url: 'https://automation.zippytech.in',
        send_to_dev: true,
      },
    });
    assert.equal(createRes.status, 201);
    const prodId = createRes.json.product.id;
    const itProjectId = createRes.json.product.linked_it_project_id;
    assert.ok(itProjectId, 'linked_it_project_id should be created when send_to_dev=true');

    // 2. Verify Zippy internal project appears in /zippy-projects for ALL devs, NOT in custom client list
    const webZippy = await req('/api/v1/it-developers/zippy-projects', { cookie: webDevCookie });
    assert.equal(webZippy.status, 200);
    assert.ok(webZippy.json.projects.some((p) => p.id === itProjectId && p.project_scope === 'zippy_internal'));

    const leadZippy = await req('/api/v1/it-developers/zippy-projects', { cookie: devCookie });
    assert.equal(leadZippy.status, 200);
    assert.ok(leadZippy.json.projects.some((p) => p.id === itProjectId));

    const customDevDash = await req('/api/v1/it-developers/dashboard', { cookie: devCookie });
    assert.equal(customDevDash.status, 200);
    assert.ok(!customDevDash.json.projects.some((p) => p.id === itProjectId));

    // 3. Developer starts & submits internal project with build expense -> routes to Manager expense check
    const startRes = await req(`/api/v1/it-developers/projects/${itProjectId}/start`, { method: 'POST', cookie: webDevCookie });
    assert.equal(startRes.status, 200);

    const submitRes = await req('/api/v1/it-developers/submit-project', {
      method: 'POST',
      cookie: webDevCookie,
      body: {
        it_project_id: itProjectId,
        title: 'Zippy Automation Site Live Deploy',
        deliverable_type: 'deployment',
        artifact_url: 'https://automation.zippytech.in',
        internal_expense_amount: 14500,
        internal_expense_notes: 'Domain, cloud VPS & UI template costs',
      },
    });
    assert.equal(submitRes.status, 201);
    assert.equal(submitRes.json.project.delivery_status, 'submitted_delivered');
    assert.equal(submitRes.json.project.manager_expense_status, 'pending_review');

    // 4. Manager checks internal build expense cleanly separately from custom client deals
    const mgrDash = await req('/api/v1/manager/dashboard', { cookie: mgrCookie });
    assert.equal(mgrDash.status, 200);
    assert.ok(!mgrDash.json.submitted_projects.some((p) => p.id === itProjectId));
    assert.ok(mgrDash.json.zippy_internal_projects.some((p) => p.id === itProjectId));

    const expRes = await req(`/api/v1/manager/internal-projects/${itProjectId}/check-expense`, {
      method: 'POST',
      cookie: mgrCookie,
      body: {
        internal_expense_amount: 15800,
        internal_expense_notes: 'Verified VPS + SSL + dev hours cost',
        record_office_expense: true,
        payment_method: 'Company Bank',
      },
    });
    assert.equal(expRes.status, 200);
    assert.equal(expRes.json.project.manager_expense_status, 'checked');
    assert.equal(Number(expRes.json.project.internal_expense_amount), 15800);

    // 5. CEO Startup section reviews expense & approves -> activates Startup Maintenance Checking & Own Co. Maintenance
    const ceoDash = await req('/api/v1/ceo/dashboard', { cookie: ceoCookie });
    assert.equal(ceoDash.status, 200);
    assert.ok(!ceoDash.json.confirmed_clients_list.some((p) => p.it_project_id === itProjectId));
    assert.ok(!ceoDash.json.developers_pending_list.some((p) => p.id === itProjectId));
    assert.ok(!ceoDash.json.completed_maintenance_list.some((p) => p.id === itProjectId));
    assert.ok(ceoDash.json.startup_overview.internal_projects.some((p) => p.id === itProjectId));

    const approveRes = await req(`/api/v1/ceo/startup-projects/${itProjectId}/approve`, {
      method: 'POST',
      cookie: ceoCookie,
      body: { ceo_review_notes: 'Approved after expense check — monitor uptime' },
    });
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.json.project.ceo_review_status, 'approved');
    assert.equal(approveRes.json.project.delivery_status, 'maintenance_active');

    // 6. Startup Portal Maintenance Checking logs an internal site check -> lands in Developer Own-Company Maintenance
    const spDash = await req('/api/v1/startup-products/dashboard', { cookie: devCookie });
    assert.equal(spDash.status, 200);
    const updatedProd = spDash.json.products.find((p) => p.id === prodId);
    assert.ok(updatedProd);
    assert.equal(updatedProd.ceo_review_status, 'approved');
    assert.equal(Number(updatedProd.maintenance_check_enabled), 1);

    const checkRes = await req(`/api/v1/startup-products/products/${prodId}/internal-maintenance`, {
      method: 'POST',
      cookie: devCookie,
      body: {
        ticket_type: 'security',
        priority: 'high',
        title: 'Verify SSL auto-renewal & webhook monitoring',
        description: 'Monthly Zippy internal site check after CEO launch',
      },
    });
    assert.equal(checkRes.status, 201);
    const logId = checkRes.json.log.id;

    const existingDash = await req('/api/v1/existing-clients/dashboard', { cookie: maintCookie });
    assert.equal(existingDash.status, 200);
    assert.ok(!existingDash.json.projects.some((p) => p.id === itProjectId));
    assert.ok(existingDash.json.internal_zippy_projects.some((p) => p.id === itProjectId));
    assert.ok(existingDash.json.internal_zippy_tickets.some((t) => t.id === logId));

    const resolveInt = await req(`/api/v1/existing-clients/maintenance/${logId}`, {
      method: 'PUT',
      cookie: devCookie,
      body: { status: 'resolved', resolution_notes: 'SSL cron and webhook monitor active' },
    });
    assert.equal(resolveInt.status, 200);
    assert.equal(resolveInt.json.log.status, 'resolved');
  });

  it('runs Flow B: Company Ad Campaigns -> Sales Zippy Startup Ideas -> Confirm Product Client -> Product Confirm Clients + Separate Startup Product Clients Maintenance', async () => {
    const mktCookie = await loginAs('marketing.manager@zippyenterprises.in');
    const telCookie = await loginAs('telecaller@zippyenterprises.in');
    const salesExecCookie = await loginAs('sales.exec@zippyenterprises.in');
    const maintCookie = await loginAs('maintenance@zippyenterprises.in');
    const webDevCookie = await loginAs('web.dev@zippyenterprises.in');
    const acctCookie = await loginAs('accountant@zippyenterprises.in');

    // 1. Create product + company-named Digital Marketing ad campaign + capture ad lead
    const prodRes = await req('/api/v1/startup-products/products', {
      method: 'POST',
      cookie: mktCookie,
      body: {
        product_name: 'Zippy GST Cloud POS',
        product_type: 'web_saas',
        stage: 'ready_to_sell',
        pricing_model: 'subscription',
        selling_price: 36000,
        monthly_price: 3500,
        send_to_dev: false,
      },
    });
    assert.equal(prodRes.status, 201);
    const prodId = prodRes.json.product.id;

    const campRes = await req(`/api/v1/startup-products/products/${prodId}/launch-campaign`, {
      method: 'POST',
      cookie: mktCookie,
      body: {
        name: 'Zippy Enterprises Pvt Ltd — GST POS Ad',
        platform: 'google_ads',
        budget: 25000,
      },
    });
    assert.equal(campRes.status, 201);

    const leadRes = await req('/api/v1/marketing/leads', {
      method: 'POST',
      cookie: mktCookie,
      body: {
        customer_name: 'Vikram Supermart',
        phone: '+919900112244',
        email: 'vikram@supermart.example.com',
        campaign_id: campRes.json.campaign.id,
        service_track: 'startup_product',
        startup_product_id: prodId,
        expected_budget_amount: 36000,
        requirements_summary: 'Need Zippy GST Cloud POS setup on custom subdomain',
        trigger_10min_sla: true,
      },
    });
    assert.equal(leadRes.status, 201);
    const leadId = leadRes.json.lead.id;

    await req(`/api/v1/telecaller/leads/${leadId}/call`, {
      method: 'POST',
      cookie: telCookie,
      body: { outcome: 'interested', notes: 'Buyer interested in live demo & annual plan' },
    });

    // 2. Sales Executive sees "Zippy Enterprises Startup Ideas" option & confirms buyer directly in Sales Dashboard
    const salesDash = await req('/api/v1/sales/dashboard?track=startup_product', { cookie: salesExecCookie });
    assert.equal(salesDash.status, 200);
    assert.ok(salesDash.json.startup_products.some((p) => p.id === prodId));
    assert.ok(salesDash.json.pipeline_leads.some((l) => l.id === leadId));

    const confirmRes = await req('/api/v1/sales/startup-product-clients', {
      method: 'POST',
      cookie: salesExecCookie,
      body: {
        startup_product_id: prodId,
        linked_lead_id: leadId,
        buyer_name: 'Vikram Reddy',
        buyer_business: 'Vikram Supermart Pvt Ltd',
        buyer_phone: '+919900112244',
        buyer_email: 'vikram@supermart.example.com',
        customer_site_url: 'https://pos.vikramsupermart.in',
        plan_type: 'annual',
        seats_or_units: 3,
        sale_amount: 36000,
        payment_status: 'paid',
        payment_method: 'UPI / NEFT',
        reference_number: 'UTR-POS-9911',
      },
    });
    assert.equal(confirmRes.status, 201);
    const saleId = confirmRes.json.sale.id;

    // 3. Buyer details saved inside Startup Portal "Product Confirm Clients" + Revenue in Accountant
    const spDash = await req('/api/v1/startup-products/dashboard', { cookie: salesExecCookie });
    assert.equal(spDash.status, 200);
    assert.ok(spDash.json.confirmed_clients.some((c) => c.id === saleId && c.customer_site_url === 'https://pos.vikramsupermart.in'));

    const acctRes = await req('/api/v1/accountant/dashboard?track=startup_product', { cookie: acctCookie });
    assert.equal(acctRes.status, 200);
    assert.ok(acctRes.json.clients_revenue.deals.some((d) => d.client_display_name === 'Vikram Supermart Pvt Ltd' && d.total_paid_amount === 36000));

    // 4. Verify separate Startup Product Clients Maintenance Portal (accessible to maintenance_manager while Startup Portal remains 403)
    assert.equal((await req('/api/v1/startup-products/dashboard', { cookie: maintCookie })).status, 403);

    const spMaintDash = await req('/api/v1/startup-client-maintenance/dashboard', { cookie: maintCookie });
    assert.equal(spMaintDash.status, 200);
    assert.ok(spMaintDash.json.clients.some((c) => c.id === saleId && c.buyer_business === 'Vikram Supermart Pvt Ltd'));

    // Ensure custom-client Existing Clients portal does NOT mix Startup Product buyers
    const existingCustom = await req('/api/v1/existing-clients/dashboard', { cookie: maintCookie });
    assert.equal(existingCustom.status, 200);
    assert.ok(!existingCustom.json.projects.some((p) => p.business_name === 'Vikram Supermart Pvt Ltd'));

    // 5. Log customer site bug in Startup Product Clients Maintenance -> Developer resolves directly
    const ticketRes = await req(`/api/v1/startup-client-maintenance/clients/${saleId}/tickets`, {
      method: 'POST',
      cookie: maintCookie,
      body: {
        issue_type: 'site_issue',
        priority: 'high',
        title: 'POS GST invoice PDF export timeout',
        description: 'Customer reported 504 on large invoice batch',
      },
    });
    assert.equal(ticketRes.status, 201);
    const ticketId = ticketRes.json.ticket.id;

    const devFixRes = await req(`/api/v1/startup-client-maintenance/tickets/${ticketId}`, {
      method: 'PATCH',
      cookie: webDevCookie,
      body: {
        status: 'resolved',
        resolution_notes: 'Optimized PDF worker and verified on customer subdomain',
      },
    });
    assert.equal(devFixRes.status, 200);
    assert.equal(devFixRes.json.ticket.status, 'resolved');

    const homeRes = await req('/api/v1/home/summary', { cookie: maintCookie });
    assert.equal(homeRes.status, 200);
    assert.ok(homeRes.json.summary.startup_client_maintenance.total_customers >= 1);
  });

  it('routes ONLY Digital Marketing DSA campaign leads (Ads / WhatsApp / Referral) directly to Zippy DSA Leads Portal while deleting all internal DSA modules', async () => {
    const mktCookie = await loginAs('marketing.manager@zippyenterprises.in');
    const telCookie = await loginAs('telecaller@zippyenterprises.in');
    const salesExecCookie = await loginAs('sales.exec@zippyenterprises.in');
    const devCookie = await loginAs('developer@zippyenterprises.in');
    const acctCookie = await loginAs('accountant@zippyenterprises.in');
    const ceoCookie = await loginAs('zippyenterprises26@gmail.com', 'M.zippy@909');

    // Internal DSA modules / routes / roles are completely removed
    assert.equal((await req('/api/v1/dsa-loans/confirmed', { cookie: ceoCookie })).status, 404);
    assert.equal((await req('/api/v1/sales/dsa-loan-clients', { method: 'POST', cookie: salesExecCookie, body: {} })).status, 404);

    // Capture live HTTP pushes sent to Zippy DSA Software -> Leads Portal
    const pushedLeads = [];
    setDsaAppUrlOverride('http://separate-zippy-dsa.local');
    setDsaSyncFetchOverride(async (url, init) => {
      pushedLeads.push({ url, headers: init.headers, body: JSON.parse(init.body) });
      return new Response(JSON.stringify({ ok: true, id: `LD-2026-00${pushedLeads.length}` }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    // 1. Digital Marketing launches DSA Loan Ad Campaign (Digital Marketing Only)
    const campRes = await req('/api/v1/marketing/campaigns', {
      method: 'POST',
      cookie: mktCookie,
      body: {
        name: 'Zippy DSA Home & Business Loan FB Campaign',
        platform: 'facebook',
        service_track: 'dsa_loan',
        budget: 25000,
      },
    });
    assert.equal(campRes.status, 201);
    assert.equal(campRes.json.campaign.service_track, 'dsa_loan');

    // 2. Capture Facebook Ad DSA Lead -> auto-pushes directly to Zippy DSA Software Leads Portal
    const fbDsaRes = await req('/api/v1/marketing/dsa-leads', {
      method: 'POST',
      cookie: mktCookie,
      body: {
        customer_name: 'Ramesh Housing Buyer',
        phone: '+919988776655',
        email: 'ramesh@housing.example.com',
        city_location: 'Hyderabad',
        campaign_id: campRes.json.campaign.id,
        platform: 'facebook',
        loan_type: 'Home Loans',
        requested_amount: 4500000,
        requirements_summary: 'Need Home Loan ₹45 Lakhs for Madhapur flat',
      },
    });
    assert.equal(fbDsaRes.status, 201);
    assert.equal(fbDsaRes.json.dsa_sync.pushed, true);
    assert.equal(fbDsaRes.json.lead.dsa_sync_status, 'synced');
    assert.equal(pushedLeads.length, 1);
    assert.equal(pushedLeads[0].url, 'http://separate-zippy-dsa.local/api/v1/sync/marketing-lead');
    assert.equal(pushedLeads[0].body.sourceChannel, 'facebook_ads');
    assert.equal(pushedLeads[0].body.loanType, 'Home Loans');
    assert.equal(pushedLeads[0].body.requestedAmount, 4500000);

    // 3. WhatsApp inbound DSA loan enquiry -> bypasses IT bot/Sales/10m SLA & pushes straight to Zippy DSA Leads Portal
    const db = await getDb();
    await db.execute(
      `INSERT INTO api_integrations (provider, display_name, credentials_encrypted, webhook_secret_encrypted, verify_token_encrypted, is_active)
       VALUES ('whatsapp_cloud', 'Zippy Official WA', ?, ?, ?, 1)`,
      [
        encryptJson({ phone_number_id: '123456789', access_token: 'wa-test-token' }),
        encryptJson('zippy-meta-wa-secret'),
        encryptJson('zippy-wa-verify'),
      ]
    );
    const waReplies = [];
    setWhatsAppFetchOverride(async (_url, init) => {
      waReplies.push(JSON.parse(init.body));
      return {
        ok: true,
        status: 200,
        json: async () => ({ messaging_product: 'whatsapp', messages: [{ id: `wamid.dsa.${waReplies.length}` }] }),
      };
    });
    const waPayloadRaw = JSON.stringify({
      entry: [
        {
          changes: [
            {
              value: {
                contacts: [{ wa_id: '919777666555', profile: { name: 'Sita Business Loan' } }],
                messages: [
                  {
                    from: '919777666555',
                    id: 'wamid.dsa.in.1',
                    timestamp: String(Date.now()),
                    type: 'text',
                    text: { body: 'Hi I need a Business Loan of 20 lakhs for my shop' },
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    const waSig = `sha256=${crypto.createHmac('sha256', 'zippy-meta-wa-secret').update(waPayloadRaw).digest('hex')}`;
    const waHookRes = await req('/api/v1/webhooks/whatsapp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Hub-Signature-256': waSig },
      body: waPayloadRaw,
    });
    assert.equal(waHookRes.status, 200);
    assert.equal(pushedLeads.length, 2);
    assert.equal(pushedLeads[1].body.sourceChannel, 'whatsapp');
    assert.equal(pushedLeads[1].body.customerName, 'Sita Business Loan');
    assert.ok(waReplies.length >= 1);

    // 4. Referral / Other DSA Lead captured in Digital Marketing Leads Portal -> also pushes straight to Zippy DSA Leads Portal
    const otherDsaRes = await req('/api/v1/marketing/dsa-leads', {
      method: 'POST',
      cookie: mktCookie,
      body: {
        customer_name: 'Kiran LAP Enquiry',
        phone: '+919666554433',
        platform: 'referral',
        loan_type: 'Loan Against Property (LAP)',
        requested_amount: 6000000,
        requirements_summary: 'Partner referral for commercial LAP',
      },
    });
    assert.equal(otherDsaRes.status, 201);
    assert.equal(pushedLeads.length, 3);
    assert.equal(pushedLeads[2].body.sourceChannel, 'referral');

    // 5. IT / Startup Ad Lead goes to Sales normally and NEVER pushes to Zippy DSA Software
    const itLeadRes = await req('/api/v1/marketing/leads', {
      method: 'POST',
      cookie: mktCookie,
      body: {
        customer_name: 'Anil Web Client',
        phone: '+919555443322',
        service_track: 'web_developer',
        expected_budget_amount: 95000,
        requirements_summary: 'Corporate ecommerce website needed',
      },
    });
    assert.equal(itLeadRes.status, 201);
    assert.equal(itLeadRes.json.service_track, 'web_developer');
    assert.equal(pushedLeads.length, 3); // Unchanged — IT leads never touch Zippy DSA

    // 6. Sales, Telecaller, CRM Leads, CEO, Accountant & Developers NEVER see DSA leads or DSA metrics
    const salesDash = await req('/api/v1/sales/dashboard', { cookie: salesExecCookie });
    assert.equal(salesDash.status, 200);
    assert.equal(salesDash.json.role_counts.dsa_loan, undefined);
    assert.ok(!salesDash.json.pipeline_leads.some((l) => l.service_track === 'dsa_loan'));
    assert.ok(salesDash.json.pipeline_leads.some((l) => l.customer_name === 'Anil Web Client'));

    const telDash = await req('/api/v1/telecaller/dashboard', { cookie: telCookie });
    assert.equal(telDash.status, 200);
    assert.ok(!telDash.json.due_within_10min.some((t) => t.customer_name === 'Ramesh Housing Buyer' || t.customer_name === 'Sita Business Loan'));

    const crmLeads = await req('/api/v1/leads', { cookie: salesExecCookie });
    assert.equal(crmLeads.status, 200);
    assert.ok(!crmLeads.json.leads.some((l) => l.service_track === 'dsa_loan'));

    const ceoDash = await req('/api/v1/ceo/dashboard', { cookie: ceoCookie });
    assert.equal(ceoDash.status, 200);
    assert.equal(ceoDash.json.dsa_loan_overview, undefined);

    const acctDash = await req('/api/v1/accountant/dashboard', { cookie: acctCookie });
    assert.equal(acctDash.status, 200);
    assert.equal(acctDash.json.clients_revenue.role_revenue.dsa_loan, undefined);

    const devDash = await req('/api/v1/it-developers/dashboard', { cookie: devCookie });
    assert.equal(devDash.status, 200);
    assert.ok(!devDash.json.projects.some((p) => p.client_name === 'Ramesh Housing Buyer'));

    // 7. Marketing DSA Leads Portal & sync-feed expose ONLY the 3 DSA leads cleanly
    const portalRes = await req('/api/v1/marketing/dsa-leads', { cookie: mktCookie });
    assert.equal(portalRes.status, 200);
    assert.equal(portalRes.json.dsa_leads.length, 3);
    assert.equal(portalRes.json.stats.synced_count, 3);
    assert.equal(portalRes.json.stats.whatsapp_leads, 1);

    const syncFeedRes = await req('/api/v1/marketing/dsa-leads/sync-feed', {
      headers: { 'X-Zippy-Sync-Key': 'zippy-test-encryption-key-32-chars' },
    });
    assert.equal(syncFeedRes.status, 200);
    assert.equal(syncFeedRes.json.dsa_leads.length, 3);
    assert.ok(!syncFeedRes.json.dsa_leads.some((l) => l.customerName === 'Anil Web Client'));

    const homeMktRes = await req('/api/v1/home/summary', { cookie: mktCookie });
    assert.equal(homeMktRes.status, 200);
    assert.equal(homeMktRes.json.summary.dsa_loans, undefined);
    assert.equal(homeMktRes.json.summary.marketing.dsa_loan_leads, 3);
    assert.equal(homeMktRes.json.summary.marketing.dsa_synced_leads, 3);

    setDsaAppUrlOverride(null);
    setDsaSyncFetchOverride(null);
    setWhatsAppFetchOverride(null);
  });
});
