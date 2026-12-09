import { getDb } from './client.js';
import { hashPassword, verifyPassword } from '../utils/crypto.js';

const PERMISSIONS = [
  ['ceo.dashboard', 'ceo', 'View CEO Command Center'],
  ['divisions.manage', 'divisions', 'Manage Business Divisions & Models'],
  ['employees.manage', 'employees', 'Manage Employees & Roles'],
  ['integrations.manage', 'integrations', 'Manage API Integrations'],
  ['audit.view', 'audit', 'View Audit & Webhook Logs'],
  ['marketing.dashboard', 'marketing', 'View Digital Marketing Dashboard'],
  ['campaigns.manage', 'marketing', 'Manage Marketing Campaigns'],
  ['leads.view', 'leads', 'View Leads & Conversations'],
  ['leads.create', 'leads', 'Create Manual Leads'],
  ['telecaller.dashboard', 'telecaller', 'Work 10-Min Calling SLA Queue'],
  ['sales.escalations', 'sales', 'Manage Overdue SLA Escalations & Reassignments'],
  ['sales.dashboard', 'sales', 'Manage Quotations & Sales Finalization'],
  ['developer.dashboard', 'developer', 'Handle Developer Discussions & Requirements'],
  ['it_developers.manage', 'it_developers', 'Manage IT Service Projects, Submissions & Maintenance'],
  ['manager.dashboard', 'manager', 'View Manager Dashboard & Close Deals'],
  ['existing_clients.manage', 'existing_clients', 'View & Manage Existing Clients & Maintenance'],
  ['accountant.dashboard', 'accountant', 'Manage SBL Office Management Expenses, Client Revenue & Net Remaining Balance'],
  ['finance.dashboard', 'finance', 'Manage Payments & Revenue Ledger'],
  ['startup_products.manage', 'startup_products', 'Manage IT Software Startup Ideas, Product Builds & Digital Marketing Sales'],
];

const ROLES = [
  ['ceo', 'CEO / Super Admin', 'Full executive control across all departments, divisions, integrations and reports.', '/ceo', PERMISSIONS.map((p) => p[0])],
  ['digital_marketing_manager', 'Digital Marketing Manager', 'Manages Meta, Google Ads, marketing team assignments and campaign ROI.', '/marketing', ['marketing.dashboard', 'campaigns.manage', 'integrations.manage', 'leads.view', 'startup_products.manage']],
  ['digital_marketing_employee', 'Digital Marketing Employee', 'Executes assigned Facebook, Instagram and Google Ads campaigns.', '/marketing', ['marketing.dashboard', 'campaigns.manage', 'leads.view', 'startup_products.manage']],
  ['sales_manager', 'Sales Manager', 'Oversees 10-minute SLA compliance, escalations, telecallers, sales pipeline and deal closure.', '/sales', ['telecaller.dashboard', 'sales.escalations', 'sales.dashboard', 'manager.dashboard', 'existing_clients.manage', 'leads.view', 'leads.create', 'startup_products.manage']],
  ['sales_telecaller', 'Sales Telecaller', 'Handles 10-minute calling tasks, logs outcomes and triggers developer discussions.', '/telecaller', ['telecaller.dashboard', 'leads.view', 'leads.create', 'startup_products.manage']],
  ['sales_executive', 'Sales Executive', 'Prepares quotations, negotiates deals and confirms winning projects.', '/sales', ['sales.dashboard', 'leads.view', 'leads.create', 'startup_products.manage']],
  ['web_sales', 'Web Sales Executive', 'Handles Web Development sales leads, pricing, and client confirmations.', '/sales?track=web_developer', ['sales.dashboard', 'leads.view', 'leads.create']],
  ['app_sales', 'App Sales Executive', 'Handles Mobile App Development sales leads, pricing, and client confirmations.', '/sales?track=app_developer', ['sales.dashboard', 'leads.view', 'leads.create']],
  ['ai_agent_sales', 'AI Agent Sales Executive', 'Handles AI Agent Automation sales leads, pricing, and client confirmations.', '/sales?track=ai_agent_developer', ['sales.dashboard', 'leads.view', 'leads.create']],
  ['manager', 'Manager', 'Reviews developer-submitted client projects, verifies deliverables and closes deal money.', '/manager', ['manager.dashboard', 'existing_clients.manage', 'startup_products.manage']],
  ['maintenance_manager', 'Existing Clients & Maintenance', 'Manages completed client websites, mobile apps, AI agent automations, AMC renewals & support tickets.', '/existing-clients', ['existing_clients.manage']],
  ['developer', 'Developer', 'Reviews sales-confirmed clients, starts assigned projects, submits deliverables and manages maintenance.', '/it-developers', ['developer.dashboard', 'it_developers.manage', 'existing_clients.manage', 'startup_products.manage']],
  ['web_developer', 'Web Developer', 'Builds, submits and maintains client websites and web applications.', '/it-developers/web', ['it_developers.manage', 'existing_clients.manage', 'startup_products.manage']],
  ['app_developer', 'App Developer', 'Builds, submits and maintains client mobile applications (Android/iOS).', '/it-developers/app', ['it_developers.manage', 'existing_clients.manage', 'startup_products.manage']],
  ['ai_agent_developer', 'AI Agent Automation Developer', 'Builds, deploys and maintains AI agents, workflows and automations.', '/it-developers/ai-agent', ['it_developers.manage', 'existing_clients.manage', 'startup_products.manage']],
  ['accountant', 'Accountant', 'Manages SBL Office Management salaries, workers, office rent, Manager-closed client revenue by role, and net remaining profit.', '/accountant', ['accountant.dashboard', 'finance.dashboard', 'startup_products.manage']],
  ['finance_employee', 'Finance Employee', 'Tracks project advances, payments, office accounts and marketing spend reconciliation.', '/accountant', ['accountant.dashboard', 'finance.dashboard', 'manager.dashboard', 'existing_clients.manage', 'leads.view', 'startup_products.manage']],
];

const DIVISIONS = [
  {
    code: 'IT_SERVICES',
    name: 'IT Services',
    slug: 'it-services',
    description: 'Custom web, mobile app, and AI agent automation services.',
    requires_developer_option: 1,
    default_sla_minutes: 10,
    sort_order: 1,
    budget_ranges: ['₹25,000 - ₹50,000', '₹50,000 - ₹1,50,000', '₹1,50,000 - ₹5,00,000', '₹5,00,000+'],
    i18n: { en: 'IT Services', te: 'ఐటీ సర్వీసెస్ (IT Services)', hi: 'आईटी सेवाएँ (IT Services)' },
    models: [
      ['WEB_DEV', 'Web Development Services', 'web-development-services', { en: 'Website Development', te: 'వెబ్‌సైట్ డెవలప్‌మెంట్', hi: 'वेबसाइट डेवलपमेंट' }],
      ['APP_DEV', 'App Development Services', 'app-development-services', { en: 'App Development', te: 'యాప్ డెవలప్‌మెంట్', hi: 'ऐप डेवलपमेंट' }],
      ['AI_AGENT', 'AI Agent Automation Services', 'ai-agent-automation-services', { en: 'AI Agent Automation', te: 'ఏఐ ఏజెంట్ ఆటోమేషన్', hi: 'एआई एजेंट ऑटोमेशन' }],
    ],
  },
  {
    code: 'INNOVATION_HUB',
    name: 'SBL Innovation Hub',
    slug: 'sbl-innovation-hub',
    description: 'Software startup ideas, founders, investors, and startup development.',
    requires_developer_option: 1,
    default_sla_minutes: 10,
    sort_order: 2,
    budget_ranges: ['₹1,00,000 - ₹3,00,000', '₹3,00,000 - ₹10,00,000', '₹10,00,000+ / Equity Partnership'],
    i18n: { en: 'SBL Innovation Hub', te: 'SBL ఇన్నోవేషన్ హబ్', hi: 'SBL इनोवेशन हब' },
    models: [
      ['STARTUP_IDEAS', 'Software Startup Ideas', 'software-startup-ideas', { en: 'Software Startup Ideas', te: 'సాఫ్ట్‌వేర్ స్టార్టప్ ఐడియాస్', hi: 'सॉफ्टवेयर स्टार्टअप आइडियाज' }],
      ['FOUNDERS', 'Founders', 'founders', { en: 'Founders', te: 'ఫౌండర్స్', hi: 'फाउंडर्स' }],
      ['INVESTORS', 'Investors', 'investors', { en: 'Investors', te: 'ఇన్వెస్టర్స్', hi: 'इन्वेस्टर्स' }],
      ['STARTUP_DEV', 'Startup Development Opportunities', 'startup-development-opportunities', { en: 'Startup Development', te: 'స్టార్టప్ డెవలప్‌మెంట్', hi: 'स्टार्टअप डेवलपमेंट' }],
    ],
  },
  {
    code: 'RICE_EXPORTER',
    name: 'SBL Rice Exporter',
    slug: 'sbl-rice-exporter',
    description: 'Raw rice, boiled rice, wholesale and international export enquiries.',
    requires_developer_option: 0,
    default_sla_minutes: 10,
    sort_order: 3,
    budget_ranges: ['₹1,00,000 - ₹5,00,000', '₹5,00,000 - ₹20,00,000', '₹20,00,000+ / Container Export'],
    i18n: { en: 'SBL Rice Exporter', te: 'SBL రైస్ ఎక్స్‌పోర్టర్', hi: 'SBL राइस एक्सपोर्टर' },
    models: [
      ['RAW_RICE', 'Raw Rice', 'raw-rice', { en: 'Raw Rice', te: 'రా రైస్ (ముడి బియ్యం)', hi: 'कच्चा चावल (Raw Rice)' }],
      ['BOILED_RICE', 'Boiled Rice', 'boiled-rice', { en: 'Boiled Rice', te: 'బాయిల్డ్ రైస్', hi: 'उबला चावल (Boiled Rice)' }],
      ['WHOLESALE_RICE', 'Wholesale Enquiries', 'wholesale-enquiries', { en: 'Wholesale Enquiries', te: 'హోల్‌సేల్ ఎంక్వైరీస్', hi: 'थोक पूछताछ' }],
      ['EXPORT_RICE', 'Export Enquiries', 'export-enquiries', { en: 'Export Enquiries', te: 'ఎక్స్‌పోర్ట్ ఎంక్వైరీస్', hi: 'निर्यात पूछताछ' }],
    ],
  },
  {
    code: 'SOFTWARE_PRODUCTS',
    name: 'Software Products',
    slug: 'software-products',
    description: 'Ready-to-deploy proprietary enterprise software products by SBL Office Management Software.',
    requires_developer_option: 1,
    default_sla_minutes: 10,
    sort_order: 4,
    budget_ranges: ['₹15,000 - ₹45,000', '₹45,000 - ₹1,20,000', '₹1,20,000+ (Enterprise)'],
    i18n: { en: 'Software Products', te: 'సాఫ్ట్‌వేర్ ప్రొడక్ట్స్', hi: 'सॉफ्टवेयर प्रोडक्ट्स' },
    models: [
      ['LOAN_CONNECTOR', 'Loan Connector', 'loan-connector', { en: 'Loan Connector', te: 'లోన్ కనెక్టర్', hi: 'लोन कनेक्टर' }],
      ['DSA_LOAN_SW', 'DSA Loan Management Software', 'dsa-loan-management-software', { en: 'DSA Loan Software', te: 'డీఎస్‌ఏ లోన్ సాఫ్ట్‌వేర్', hi: 'डीएसए लोन सॉफ्टवेयर' }],
      ['RICE_MILL_SW', 'Rice Mill Management Software', 'rice-mill-management-software', { en: 'Rice Mill Software', te: 'రైస్ మిల్ సాఫ్ట్‌వేర్', hi: 'राइस मिल सॉफ्टवेयर' }],
      ['CONSTRUCTION_SW', 'Construction Management Software', 'construction-management-software', { en: 'Construction Software', te: 'కన్‌స్ట్రక్షన్ సాఫ్ట్‌వేర్', hi: 'कंस्ट्रक्शन सॉफ्टवेयर' }],
    ],
  },
];

const LEAD_SOURCES = [
  ['whatsapp', 'WhatsApp Business', 'messaging'],
  ['facebook_lead_ad', 'Facebook Lead Ads', 'meta_ads'],
  ['instagram_lead_ad', 'Instagram Lead Ads / Reels', 'meta_ads'],
  ['google_ads', 'Google Ads Landing Page', 'google_ads'],
  ['website_form', 'Company Website Enquiry', 'website'],
  ['referral', 'Referral / Other Campaign', 'referral'],
  ['manual', 'Manual CRM Entry', 'internal'],
];

const STAFF = [
  ['SBL CEO', 'zippyenterprises26@gmail.com', '+919000000001', 'ceo', 'ZIP-EMP-001', 'Executive', 'Chief Executive Officer', 0, 0, 'M.zippy@909'],
  ['Marketing Manager', 'marketing.manager@zippyenterprises.in', '+919000000002', 'digital_marketing_manager', 'ZIP-EMP-002', 'Digital Marketing', 'Digital Marketing Manager', 0, 0, 'Zippy@2026!'],
  ['Marketing Specialist', 'marketing@zippyenterprises.in', '+919000000003', 'digital_marketing_employee', 'ZIP-EMP-003', 'Digital Marketing', 'Performance Marketer', 0, 0, 'Zippy@2026!'],
  ['Sales Manager', 'sales.manager@zippyenterprises.in', '+919000000004', 'sales_manager', 'ZIP-EMP-004', 'Sales', 'Sales Operations Manager', 1, 0, 'Zippy@2026!'],
  ['Telecaller Team Member', 'telecaller@zippyenterprises.in', '+919000000005', 'sales_telecaller', 'ZIP-EMP-005', 'Sales Calling', 'Sales Telecaller', 1, 0, 'Zippy@2026!'],
  ['Sales Executive', 'sales.exec@zippyenterprises.in', '+919000000006', 'sales_executive', 'ZIP-EMP-006', 'Sales', 'Senior Sales Executive', 0, 0, 'Zippy@2026!'],
  ['Web Sales Lead', 'web.sales@zippyenterprises.in', '+919000000015', 'web_sales', 'ZIP-EMP-015', 'Sales - Web', 'Web Development Sales Executive', 0, 0, 'Zippy@2026!'],
  ['App Sales Lead', 'app.sales@zippyenterprises.in', '+919000000016', 'app_sales', 'ZIP-EMP-016', 'Sales - Mobile Apps', 'App Development Sales Executive', 0, 0, 'Zippy@2026!'],
  ['AI Agent Sales Lead', 'ai.sales@zippyenterprises.in', '+919000000017', 'ai_agent_sales', 'ZIP-EMP-017', 'Sales - AI Automation', 'AI Agent Automation Sales Executive', 0, 0, 'Zippy@2026!'],
  ['Lead Software Developer', 'developer@zippyenterprises.in', '+919000000007', 'developer', 'ZIP-EMP-007', 'Engineering', 'Senior Solution Developer', 0, 1, 'Zippy@2026!'],
  ['Web Developer Lead', 'web.dev@zippyenterprises.in', '+919000000009', 'web_developer', 'ZIP-EMP-009', 'IT Services - Web', 'Web Developer', 0, 1, 'Zippy@2026!'],
  ['App Developer Lead', 'app.dev@zippyenterprises.in', '+919000000010', 'app_developer', 'ZIP-EMP-010', 'IT Services - Mobile Apps', 'Mobile App Developer', 0, 1, 'Zippy@2026!'],
  ['AI Agent Developer Lead', 'ai.dev@zippyenterprises.in', '+919000000011', 'ai_agent_developer', 'ZIP-EMP-011', 'IT Services - AI Automation', 'AI Agent Automation Developer', 0, 1, 'Zippy@2026!'],
  ['Operations Manager', 'manager@zippyenterprises.in', '+919000000012', 'manager', 'ZIP-EMP-012', 'Management', 'Project & Deal Manager', 0, 0, 'Zippy@2026!'],
  ['Maintenance Manager', 'maintenance@zippyenterprises.in', '+919000000013', 'maintenance_manager', 'ZIP-EMP-013', 'Support & Maintenance', 'Existing Clients Maintenance Lead', 0, 0, 'Zippy@2026!'],
  ['Company Accountant', 'accountant@zippyenterprises.in', '+919000000014', 'accountant', 'ZIP-EMP-014', 'Accounts & Finance', 'Company Accountant', 0, 0, 'Zippy@2026!'],
  ['Finance Officer', 'finance@zippyenterprises.in', '+919000000008', 'finance_employee', 'ZIP-EMP-008', 'Finance', 'Accounts & Finance Executive', 0, 0, 'Zippy@2026!'],
];

export async function runSeeders() {
  const db = await getDb();

  // Permissions
  for (const [slug, module, name] of PERMISSIONS) {
    const existing = await db.queryOne('SELECT id FROM permissions WHERE slug = ?', [slug]);
    if (!existing) {
      await db.execute('INSERT INTO permissions (slug, module, name) VALUES (?, ?, ?)', [slug, module, name]);
    }
  }
  const permRows = await db.query('SELECT id, slug FROM permissions');
  const permMap = Object.fromEntries(permRows.map((r) => [r.slug, r.id]));

  // Roles
  for (const [slug, name, description, dashboardRoute, permSlugs] of ROLES) {
    let role = await db.queryOne('SELECT id, dashboard_route FROM roles WHERE slug = ?', [slug]);
    if (!role) {
      const res = await db.execute(
        'INSERT INTO roles (slug, name, description, dashboard_route) VALUES (?, ?, ?, ?)',
        [slug, name, description, dashboardRoute]
      );
      role = { id: res.insertId, dashboard_route: dashboardRoute };
    } else if (slug === 'developer' && role.dashboard_route !== dashboardRoute) {
      await db.execute(
        'UPDATE roles SET description = ?, dashboard_route = ? WHERE id = ?',
        [description, dashboardRoute, role.id]
      );
    }
    for (const pSlug of permSlugs) {
      const pId = permMap[pSlug];
      if (!pId) continue;
      const mapped = await db.queryOne('SELECT id FROM permission_role WHERE permission_id = ? AND role_id = ?', [pId, role.id]);
      if (!mapped) {
        await db.execute('INSERT INTO permission_role (permission_id, role_id) VALUES (?, ?)', [pId, role.id]);
      }
    }
    if (slug === 'developer' && permMap['leads.view']) {
      await db.execute('DELETE FROM permission_role WHERE permission_id = ? AND role_id = ?', [permMap['leads.view'], role.id]);
    }
  }

  // Business Divisions & Models
  for (const div of DIVISIONS) {
    let divRow = await db.queryOne('SELECT id FROM business_divisions WHERE code = ?', [div.code]);
    if (!divRow) {
      const res = await db.execute(
        `INSERT INTO business_divisions
        (code, name, slug, description, requires_developer_option, default_sla_minutes, budget_ranges_json, i18n_labels_json, sort_order, is_active)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [
          div.code,
          div.name,
          div.slug,
          div.description,
          div.requires_developer_option,
          div.default_sla_minutes,
          JSON.stringify(div.budget_ranges),
          JSON.stringify(div.i18n),
          div.sort_order,
        ]
      );
      divRow = { id: res.insertId };
    }

    let mIdx = 0;
    for (const [mCode, mName, mSlug, mI18n] of div.models) {
      mIdx += 1;
      let modelRow = await db.queryOne(
        'SELECT id FROM business_models WHERE business_division_id = ? AND slug = ?',
        [divRow.id, mSlug]
      );
      if (!modelRow) {
        const res = await db.execute(
          `INSERT INTO business_models
          (business_division_id, code, name, slug, i18n_labels_json, sort_order, is_active)
          VALUES (?, ?, ?, ?, ?, ?, 1)`,
          [divRow.id, mCode, mName, mSlug, JSON.stringify(mI18n), mIdx]
        );
        modelRow = { id: res.insertId };
      }

      const svcSlug = `${mSlug}-standard`;
      const existingSvc = await db.queryOne(
        'SELECT id FROM services WHERE business_division_id = ? AND slug = ?',
        [divRow.id, svcSlug]
      );
      if (!existingSvc) {
        await db.execute(
          `INSERT INTO services
          (business_division_id, business_model_id, name, slug, currency, i18n_labels_json, is_active)
          VALUES (?, ?, ?, ?, 'INR', ?, 1)`,
          [divRow.id, modelRow.id, `${mName} - Standard Package`, svcSlug, JSON.stringify(mI18n)]
        );
      }
    }
  }

  // Retire legacy internal DSA_LOAN division cleanly (all DSA leads route straight to standalone SBL DSA Software)
  await db.execute("UPDATE business_divisions SET is_active = 0 WHERE code = 'DSA_LOAN'");

  // Refresh legacy Zippy brand labels on existing databases without breaking user logins or IDs
  await db.execute("UPDATE users SET name = 'SBL CEO' WHERE name = 'Zippy CEO'");
  await db.execute("UPDATE permissions SET name = ? WHERE slug = 'accountant.dashboard'", [
    'Manage SBL Office Management Expenses, Client Revenue & Net Remaining Balance',
  ]);
  await db.execute("UPDATE roles SET description = ? WHERE slug = 'accountant'", [
    'Manages SBL Office Management salaries, workers, office rent, Manager-closed client revenue by role, and net remaining profit.',
  ]);
  await db.execute(
    "UPDATE business_divisions SET name = ?, i18n_labels_json = ? WHERE code = 'INNOVATION_HUB' AND name = 'Zippy Innovation Hub'",
    ['SBL Innovation Hub', JSON.stringify({ en: 'SBL Innovation Hub', te: 'SBL ఇన్నోవేషన్ హబ్', hi: 'SBL इनोवेशन हब' })]
  );
  await db.execute(
    "UPDATE business_divisions SET name = ?, i18n_labels_json = ? WHERE code = 'RICE_EXPORTER' AND name = 'Zippy Rice Exporter'",
    ['SBL Rice Exporter', JSON.stringify({ en: 'SBL Rice Exporter', te: 'SBL రైస్ ఎక్స్‌పోర్టర్', hi: 'SBL राइस एक्सपोर्टर' })]
  );
  await db.execute(
    "UPDATE business_divisions SET description = ? WHERE code = 'SOFTWARE_PRODUCTS' AND (description LIKE '%by Zippy.%' OR description LIKE '%SBL Management Office%')",
    ['Ready-to-deploy proprietary enterprise software products by SBL Office Management Software.']
  );

  // Lead Sources
  for (const [code, name, channelType] of LEAD_SOURCES) {
    const exists = await db.queryOne('SELECT id FROM lead_sources WHERE code = ?', [code]);
    if (!exists) {
      await db.execute(
        'INSERT INTO lead_sources (code, name, channel_type, is_active) VALUES (?, ?, ?, 1)',
        [code, name, channelType]
      );
    }
  }

  // Seeded Staff Accounts (only created if missing; zero hardcoded customer records)
  const itDiv = await db.queryOne('SELECT id FROM business_divisions WHERE code = ?', ['IT_SERVICES']);

  // Migrate legacy seeded CEO account to username ZippyEnterprises with configured password
  const ceoRoleRow = await db.queryOne("SELECT id FROM roles WHERE slug = 'ceo'");
  const legacyCeo = await db.queryOne('SELECT id FROM users WHERE email = ?', ['ceo@zippyenterprises.in']);
  const newCeoExists = await db.queryOne('SELECT id FROM users WHERE email = ?', ['zippyenterprises26@gmail.com']);
  if (legacyCeo && !newCeoExists) {
    const ceoHash = await hashPassword('M.zippy@909');
    await db.execute(
      'UPDATE users SET email = ?, username = ?, password_hash = ?, is_active = 1 WHERE id = ?',
      ['zippyenterprises26@gmail.com', 'ZippyEnterprises', ceoHash, legacyCeo.id]
    );
  }

  let existingCeoUser = await db.queryOne(
    'SELECT id, username, password_hash FROM users WHERE LOWER(username) = ? OR email = ?',
    ['zippyenterprises', 'zippyenterprises26@gmail.com']
  );
  if (!existingCeoUser && ceoRoleRow) {
    existingCeoUser = await db.queryOne(
      `SELECT u.id, u.username, u.password_hash
       FROM users u
       INNER JOIN role_user ru ON ru.user_id = u.id
       WHERE ru.role_id = ?
       ORDER BY u.id ASC
       LIMIT 1`,
      [ceoRoleRow.id]
    );
  }
  if (existingCeoUser) {
    const hasExpectedUsername = existingCeoUser.username === 'ZippyEnterprises';
    const hasExpectedPassword = await verifyPassword('M.zippy@909', existingCeoUser.password_hash);
    if (!hasExpectedUsername || !hasExpectedPassword) {
      const ceoHash = hasExpectedPassword ? existingCeoUser.password_hash : await hashPassword('M.zippy@909');
      await db.execute(
        'UPDATE users SET username = ?, password_hash = ?, is_active = 1 WHERE id = ?',
        ['ZippyEnterprises', ceoHash, existingCeoUser.id]
      );
    }
  }

  for (const [name, email, phone, roleSlug, code, dept, designation, calls, dev, plainPassword] of STAFF) {
    const staffUsername = roleSlug === 'ceo' ? 'ZippyEnterprises' : null;
    let user = await db.queryOne(
      staffUsername
        ? 'SELECT id, username FROM users WHERE email = ? OR LOWER(username) = ?'
        : 'SELECT id, username FROM users WHERE email = ?',
      staffUsername ? [email, staffUsername.toLowerCase()] : [email]
    );
    if (!user) {
      const pwHash = await hashPassword(plainPassword);
      const res = await db.execute(
        'INSERT INTO users (name, username, email, phone, password_hash, is_active, preferred_theme) VALUES (?, ?, ?, ?, ?, 1, ?)',
        [name, staffUsername, email, phone, pwHash, 'light']
      );
      user = { id: res.insertId };
    } else if (staffUsername && user.username !== staffUsername) {
      await db.execute('UPDATE users SET username = ? WHERE id = ?', [staffUsername, user.id]);
    }

    const role = await db.queryOne('SELECT id FROM roles WHERE slug = ?', [roleSlug]);
    if (role) {
      const ru = await db.queryOne('SELECT id FROM role_user WHERE role_id = ? AND user_id = ?', [role.id, user.id]);
      if (!ru) {
        await db.execute('INSERT INTO role_user (role_id, user_id) VALUES (?, ?)', [role.id, user.id]);
      }
    }

    const emp = await db.queryOne('SELECT id FROM employees WHERE user_id = ?', [user.id]);
    if (!emp) {
      await db.execute(
        `INSERT INTO employees
        (user_id, employee_code, department, designation, primary_division_id, is_available_for_calls, is_available_for_dev, shift_start, shift_end, max_active_leads)
        VALUES (?, ?, ?, ?, ?, ?, ?, '09:00:00', '21:00:00', 25)`,
        [user.id, code, dept, designation, itDiv?.id || null, calls, dev]
      );
    }
  }
}
