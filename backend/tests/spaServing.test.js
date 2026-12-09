import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';

process.env.NODE_ENV = 'test';
process.env.DB_CONNECTION = 'sqlite';

const { createApp } = await import('../src/app.js');
const { CLIENT_DIST_DIR, CLIENT_INDEX_HTML } = await import('../src/config/paths.js');

async function startTestServer(app) {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  return { server, baseUrl };
}

describe('Frontend SPA serving and deployment fallback', () => {
  const servers = [];
  const tempDirs = [];

  after(async () => {
    for (const s of servers) {
      await new Promise((resolve) => s.close(resolve));
    }
    for (const dir of tempDirs) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('serves built SPA index.html for /, /home, /login, and /goal regardless of process.cwd()', async () => {
    assert.equal(fs.existsSync(CLIENT_INDEX_HTML), true, `Expected ${CLIENT_INDEX_HTML} to exist`);

    const prevCwd = process.cwd();
    process.chdir(os.tmpdir());
    try {
      const app = createApp();
      const { server, baseUrl } = await startTestServer(app);
      servers.push(server);

      for (const route of ['/', '/home', '/login', '/goal']) {
        const res = await fetch(`${baseUrl}${route}`);
        const body = await res.text();
        assert.equal(res.status, 200, `Expected 200 on ${route}, got ${res.status}`);
        assert.match(body, /<div id="root"><\/div>/, `Expected SPA HTML on ${route}`);
      }

      const indexHtml = fs.readFileSync(CLIENT_INDEX_HTML, 'utf8');
      const assetMatch = indexHtml.match(/src="(\/assets\/[^"]+)"/);
      assert.ok(assetMatch, 'Expected built entry script in client/dist/index.html');
      const entryAsset = await fetch(`${baseUrl}${assetMatch[1]}`);
      assert.equal(entryAsset.status, 200);
      assert.match(entryAsset.headers.get('content-type') || '', /javascript/);

      const manifestRes = await fetch(`${baseUrl}/manifest.webmanifest`);
      assert.equal(manifestRes.status, 200);

      const iconRes = await fetch(`${baseUrl}/images/sbl-icon.svg`);
      assert.equal(iconRes.status, 200);

      const missingAsset = await fetch(`${baseUrl}/assets/does-not-exist.js`);
      assert.equal(missingAsset.status, 404);

      const missingApiRoot = await fetch(`${baseUrl}/api`);
      assert.equal(missingApiRoot.status, 404);
      assert.deepEqual(await missingApiRoot.json(), { error: 'API endpoint not found.' });

      const missingApiSub = await fetch(`${baseUrl}/api/v1/does-not-exist`);
      assert.equal(missingApiSub.status, 404);
      assert.deepEqual(await missingApiSub.json(), { error: 'API endpoint not found.' });
    } finally {
      process.chdir(prevCwd);
    }
  });

  it('returns clear 503 diagnostic when client/dist is missing and recovers automatically once built', async () => {
    const tempDist = fs.mkdtempSync(path.join(os.tmpdir(), 'sbl-dist-test-'));
    tempDirs.push(tempDist);

    let buildState = { building: true, error: null };
    const app = createApp({ clientDist: tempDist, getFrontendBuildState: () => buildState });
    const { server, baseUrl } = await startTestServer(app);
    servers.push(server);

    const buildingRes = await fetch(`${baseUrl}/goal`);
    const buildingBody = await buildingRes.text();
    assert.equal(buildingRes.status, 503);
    assert.equal(buildingRes.headers.get('retry-after'), '5');
    assert.match(buildingBody, /Preparing Frontend Build/);
    assert.doesNotMatch(buildingBody, /Cannot GET/);

    buildState = { building: false, error: 'Missing vite binary' };
    const errorRes = await fetch(`${baseUrl}/`);
    const errorBody = await errorRes.text();
    assert.equal(errorRes.status, 503);
    assert.match(errorBody, /Frontend Build Not Found/);
    assert.match(errorBody, /Missing vite binary/);

    // Simulate build finishing into tempDist and verify automatic recovery without server restart
    fs.writeFileSync(path.join(tempDist, 'index.html'), '<!doctype html><html><body><div id="root">ok</div></body></html>');
    const recoveredRes = await fetch(`${baseUrl}/goal`);
    const recoveredBody = await recoveredRes.text();
    assert.equal(recoveredRes.status, 200);
    assert.match(recoveredBody, /<div id="root">ok<\/div>/);
    assert.equal(path.resolve(CLIENT_DIST_DIR).endsWith(path.join('client', 'dist')), true);
  });
});
