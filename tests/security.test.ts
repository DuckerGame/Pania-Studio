import assert from 'node:assert/strict';
import { test } from 'node:test';
import { request } from 'node:http';
import { createServer, preview } from 'vite';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtempSync } from 'node:fs';
import { githubHref, labelColor } from '../src/safe-links.ts';

// An empty temporary home prevents live-mode status tests from opening real T3 data.
process.env.T3_HOME = mkdtempSync(join(tmpdir(), 'pania-security-'));

function get(port: number, path: string, headers: Record<string, string> = {}, method = 'GET') {
  return new Promise<{ status: number; body: string; headers: Record<string, unknown> }>((resolve, reject) => {
    const req = request({ hostname: '127.0.0.1', port, path, method, headers }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (s) => { body += s; });
      res.on('end', () => resolve({ status: res.statusCode!, body, headers: res.headers }));
    });
    req.on('error', reject);
    req.end();
  });
}

for (const mode of ['dev', 'preview'] as const) {
  test(`${mode}: private API protection precedes all handlers`, async () => {
    delete process.env.PANIA_LOCAL_DATA;
    delete process.env.PANIA_GITHUB;
    const server = mode === 'dev'
      ? await createServer({ server: { port: 0, open: false }, logLevel: 'silent' })
      : await preview({ preview: { port: 0, open: false }, logLevel: 'silent' });
    if (mode === 'dev') await (server as Awaited<ReturnType<typeof createServer>>).listen();
    const httpServer = server.httpServer!;
    const address = httpServer.address();
    assert(address && typeof address !== 'string');
    const port = address.port;
    try {
      const page = await get(port, '/');
      assert.equal(page.status, 200);
      assert.match(page.body, /Pania Studio/);
      assert.equal(page.headers['x-frame-options'], 'DENY');
      for (const path of ['/api/t3/status', '/api/t3/threads', '/api/t3/thread?id=test', '/api/t3/costs', '/api/board']) {
        assert.equal((await get(port, path, { Host: `attacker.invalid:${port}` })).status, 403);
        assert.equal((await get(port, path, { Origin: 'https://attacker.invalid' })).status, 403);
        assert.equal((await get(port, path, { Origin: `http://localhost:${port + 1}` })).status, 403);
        assert.equal((await get(port, path, { Origin: 'null' })).status, 403);
        assert.equal((await get(port, path, { 'Sec-Fetch-Site': 'cross-site' })).status, 403);
        assert.equal((await get(port, path, { 'Sec-Fetch-Site': 'same-site' })).status, 403);
        assert.equal((await get(port, path, {}, 'POST')).status, 405);
        assert.equal((await get(port, path, {}, 'OPTIONS')).status, 405);
      }
      const disabled = await get(port, '/api/t3/status');
      assert.equal(disabled.status, 503);
      assert.equal(JSON.parse(disabled.body).reason, 'local-data-disabled');
      assert.equal(disabled.headers['access-control-allow-origin'], undefined);
      assert.equal((await get(port, '/api/t3/costs')).status, 503);
      assert.equal((await get(port, '/API/T3/status')).status, 503);
      assert.equal((await get(port, '/api/T3/costs')).status, 503);
      assert.equal((await get(port, '/API/T3/status', {}, 'POST')).status, 405);
      assert.equal((await get(port, `http://127.0.0.1:${port}/api/t3/costs`)).status, 400);
      assert.equal((await get(port, '//127.0.0.1/api/t3/costs')).status, 400);
      assert.deepEqual(JSON.parse((await get(port, '/api/board')).body), { configured: false, projects: [] });
      assert.equal((await get(port, '/api/t3/focus', {}, 'POST')).status, 403);
      assert.equal((await get(port, '/api/t3/focus', { Origin: 'https://attacker.invalid' }, 'POST')).status, 403);
      assert.equal((await get(port, '/api/t3/focus', { Origin: `http://127.0.0.1:${port}` }, 'POST')).status, 503);
      process.env.PANIA_LOCAL_DATA = '1';
      const live = await get(port, '/api/t3/status');
      assert.equal(live.status, 503);
      assert.equal(JSON.parse(live.body).reason, 'db-missing');
      assert.equal((await get(port, '/api/t3/status', { Host: `attacker.invalid:${port}` })).status, 403);
      assert.equal((await get(port, '/api/t3/status', { Origin: 'https://attacker.invalid' })).status, 403);
      assert.equal(JSON.parse((await get(port, '/API/T3/status')).body).reason, 'db-missing');
      assert.equal((await get(port, '/API/T3/status', {}, 'POST')).status, 405);
      assert.equal((await get(port, `http://127.0.0.1:${port}/api/t3/costs`)).status, 400);
      assert.equal((await get(port, '/api/t3/thread?id=' + 'x'.repeat(257))).status, 400);
      assert.equal((await get(port, '/api/t3/costs?tz=invalid-zone')).status, 400);
      delete process.env.PANIA_LOCAL_DATA;
    } finally {
      if (mode === 'dev') await (server as Awaited<ReturnType<typeof createServer>>).close();
      else await new Promise<void>((resolve, reject) => httpServer.close((err) => err ? reject(err) : resolve()));
    }
  });
}

test('network exposure override fails closed', async () => {
  await assert.rejects(createServer({ server: { host: '0.0.0.0' }, logLevel: 'silent' }), /requires host/);
  await assert.rejects(preview({ preview: { cors: true }, logLevel: 'silent' }), /requires host/);
});

test('untrusted board links and colours cannot inject markup or script URLs', () => {
  for (const url of ['javascript:alert(1)', 'https://evil.invalid', 'https://github.com.evil.invalid/a', 'https://user@github.com/a', 'not a URL']) {
    assert.equal(githubHref(url), '#');
  }
  assert.equal(githubHref('https://github.com/DuckerGame/Pania-Studio'), 'https://github.com/DuckerGame/Pania-Studio');
  assert.equal(labelColor('abc123'), 'abc123');
  assert.equal(labelColor('" onmouseover="alert(1)'), '888888');
});
