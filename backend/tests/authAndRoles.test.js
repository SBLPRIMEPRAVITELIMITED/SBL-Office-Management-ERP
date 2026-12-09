import assert from 'node:assert/strict';
import http from 'node:http';
import { after, beforeEach, describe, it } from 'node:test';

process.env.NODE_ENV = 'test';
process.env.DB_CONNECTION = 'sqlite';
process.env.JWT_SECRET = 'zippy-test-jwt-secret';
process.env.APP_ENCRYPTION_KEY = 'zippy-test-encryption-key-32-chars';

const { createApp } = await import('../src/app.js');
const { getDb, resetTestDatabase } = await import('../src/db/client.js');
const { initializeDatabase } = await import('../src/db/migrate.js');
const { hashPassword } = await import('../src/utils/crypto.js');

let server;
let baseUrl;

async function req(path, { method = 'GET', body = null, cookie = '' } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body !== null ? { 'Content-Type': 'application/json' } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: body !== null ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, json };
}

describe('Company login (ZippyEnterprises) and dashboard roles visibility', () => {
  beforeEach(async () => {
    await resetTestDatabase();
    await initializeDatabase();
    if (!server) {
      server = http.createServer(createApp());
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      baseUrl = `http://127.0.0.1:${server.address().port}`;
    }
  });

  after(async () => {
    await resetTestDatabase();
    if (server) {
      await new Promise((resolve) => server.close(resolve));
      server = null;
    }
  });

  it('authenticates company login with username ZippyEnterprises and password M.zippy@909 and exposes all 17 roles on dashboard', async () => {
    // LoginPage sends { email: inputValue, password }
    const loginRes = await req('/api/v1/auth/login', {
      method: 'POST',
      body: { email: 'ZippyEnterprises', password: 'M.zippy@909' },
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.json.user.username, 'ZippyEnterprises');
    assert.equal(loginRes.json.user.isCeo, true);
    assert.ok(loginRes.json.token);

    // Also supports explicit { username } field and case-insensitive username
    const altLogin = await req('/api/v1/auth/login', {
      method: 'POST',
      body: { username: 'zippyenterprises', password: 'M.zippy@909' },
    });
    assert.equal(altLogin.status, 200);

    const ceoCookie = `zippy_token=${loginRes.json.token}`;
    const homeRes = await req('/api/v1/home/summary', { cookie: ceoCookie });
    assert.equal(homeRes.status, 200);
    assert.ok(Array.isArray(homeRes.json.roles));
    assert.equal(homeRes.json.roles.length, 17);

    const slugs = homeRes.json.roles.map((r) => r.slug);
    for (const expected of [
      'ceo',
      'digital_marketing_manager',
      'digital_marketing_employee',
      'sales_manager',
      'sales_telecaller',
      'sales_executive',
      'web_sales',
      'app_sales',
      'ai_agent_sales',
      'manager',
      'maintenance_manager',
      'developer',
      'web_developer',
      'app_developer',
      'ai_agent_developer',
      'accountant',
      'finance_employee',
    ]) {
      assert.ok(slugs.includes(expected), `Expected role ${expected} to be returned`);
    }

    const empRes = await req('/api/v1/ceo/employees', { cookie: ceoCookie });
    assert.equal(empRes.status, 200);
    const ceoRow = empRes.json.users.find((u) => u.role_slug === 'ceo');
    assert.equal(ceoRow?.username, 'ZippyEnterprises');

    // Non-CEO employees only see their own assigned role(s) on home summary
    const telLogin = await req('/api/v1/auth/login', {
      method: 'POST',
      body: { email: 'telecaller@zippyenterprises.in', password: 'Zippy@2026!' },
    });
    assert.equal(telLogin.status, 200);
    const telHome = await req('/api/v1/home/summary', {
      cookie: `zippy_token=${telLogin.json.token}`,
    });
    assert.equal(telHome.status, 200);
    assert.equal(telHome.json.roles.length, 1);
    assert.equal(telHome.json.roles[0].slug, 'sales_telecaller');
  });

  it('migrates an existing pre-seeded CEO record lacking username to ZippyEnterprises / M.zippy@909', async () => {
    const db = await getDb();
    const oldHash = await hashPassword('OldPassword@123');
    await db.execute(
      'UPDATE users SET username = NULL, password_hash = ? WHERE email = ?',
      [oldHash, 'zippyenterprises26@gmail.com']
    );

    await initializeDatabase();

    const migratedLogin = await req('/api/v1/auth/login', {
      method: 'POST',
      body: { username: 'ZippyEnterprises', password: 'M.zippy@909' },
    });
    assert.equal(migratedLogin.status, 200);
    assert.equal(migratedLogin.json.user.isCeo, true);
  });
});
