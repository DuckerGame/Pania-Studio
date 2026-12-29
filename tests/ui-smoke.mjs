import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { preview } from 'vite';
import { chromium } from 'playwright';

delete process.env.PANIA_LOCAL_DATA;
delete process.env.PANIA_GITHUB;
const server = await preview({ preview: { port: 0, open: false }, logLevel: 'silent' });
let browser;
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage();
  const errors = [];
  const external = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.hostname !== '127.0.0.1') {
      external.push(url.origin);
      return route.abort();
    }
    return route.continue();
  });
  const url = `http://127.0.0.1:${server.httpServer.address().port}/?source=demo`;
  // the private models are optional: a clone without them must still open, with the box people
  const people = existsSync(new URL('../public/pania-people/people.json', import.meta.url));
  const loaded = [];
  const warnings = [];
  page.on('response', (r) => r.ok() && r.url().endsWith('.bin') && loaded.push(r.url()));
  page.on('console', (m) => m.type() === 'warning' && /Pania people/.test(m.text()) && warnings.push(m.text()));

  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForSelector('.crew', { state: 'visible' });
  assert.equal(await page.title(), 'Pania Studio');
  assert.match(await page.locator('#hud').innerText(), /PANIA STUDIO/);
  assert.equal(await page.locator('script[src*="youtube"]').count(), 0);
  assert.equal(loaded.length > 0, people, 'the people of Pania Land are on stage');
  assert.deepEqual(warnings, []);

  // everybody goes by the short form of a position
  await page.waitForSelector('.plate strong', { state: 'attached' });
  const names = await page.locator('.tag:not(.s-pet) .plate strong').allInnerTexts();
  assert.ok(names.includes('TL'));
  assert.ok(names.length > 5 && names.every((n) => /^(Asst\. )?[A-Z]{2,4}( \d+)?$/.test(n)), names.join(', '));
  assert.equal(new Set(names).size, names.length, 'positions tell people apart');

  // the usage panel stands where the DJ booth was; the radio still answers to its keys
  assert.equal(await page.locator('.deck').count(), 0);
  assert.deepEqual(await page.locator('.usage h4 b').allInnerTexts(), ['Codex', 'Claude', 'Cursor']);
  assert.equal(await page.locator('.upool').count(), 6);
  assert.match(await page.locator('.upool .top b').first().innerText(), /^\d+% left$/);
  await page.click('.usage [data-used="1"]');
  assert.match(await page.locator('.upool .top b').first().innerText(), /^\d+% used$/);
  await page.click('.usage [data-used="0"]');
  await page.keyboard.press('n');
  await page.waitForFunction(() => document.querySelector('.toast').textContent.startsWith('♪'));
  await page.keyboard.press('m');

  await page.keyboard.press(',');
  await page.waitForSelector('#settings', { state: 'visible' });
  await page.keyboard.press('Escape');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.plate strong', { state: 'attached' });

  // live limits: every provider on its own, no invented reset times, no address on screen
  const now = Date.now();
  const pool = (id, label, left, more = {}) => ({ id, label, left, resetAt: 0, trend: 'flat', ...more });
  const account = (name) => ({ name, left: 0.5, resetAt: now + 3600_000, minutes: 300 });
  const wire = {
    status: { ok: true },
    threads: { ok: true, fetchedAt: new Date(now).toISOString(), environmentId: '', webBase: '', teams: [], threads: [], boss: null, totals: { runs: 0, tokens: 0, cost: 0, queued: 0, running: 0, waiting: 0 } },
    usage: {
      ok: true,
      groups: [
        { id: 'claude', provider: 'claude', label: 'Claude', checkedAt: '', badge: 2, pools: [pool('c', 'Session', 0.05, { resetAt: now + 3600_000, minutes: 300 })] },
        { id: 'antigravity', provider: 'gemini', label: 'Antigravity', checkedAt: '', pools: [pool('a', 'Weekly', 1)] },
        { id: 'grok', provider: 'cursor', label: 'Grok', checkedAt: '', pools: [pool('g', 'Weekly', 0.5, { accounts: [account('someone@example.com'), account('Second')] })] },
      ],
      missing: [{ id: 'opencode', label: 'OpenCode', reason: 'needs-access' }, { id: 'pi', label: 'Pi', reason: 'no-data' }],
    },
  };
  const live = (r) => {
    const body = wire[new URL(r.request().url()).pathname.split('/').pop()];
    return body ? r.fulfill({ json: body }) : r.fulfill({ status: 404, json: { ok: false } });
  };
  await page.route('**/api/t3/**', live);
  await page.setViewportSize({ width: 1400, height: 880 });
  await page.goto(url.replace('demo', 't3'), { waitUntil: 'networkidle' });
  await page.waitForSelector('.usage h4');
  const usage = await page.locator('.usage').innerText();
  assert.deepEqual(await page.locator('.usage h4 b').allInnerTexts(), ['Claude', 'Antigravity', 'Grok']);
  assert.equal(await page.locator('.ubar.out').count(), 1);
  assert.equal(await page.locator('.usage section').nth(1).locator('.sub').count(), 0);
  assert.match(usage, /OpenCode: Allow usage access/);
  assert.doesNotMatch(usage, /@|1970|NaN|\bPi\b|demo/);
  if (process.env.SMOKE_SHOT) await page.screenshot({ path: process.env.SMOKE_SHOT });
  await page.unroute('**/api/t3/**', live);
  await page.goto(url, { waitUntil: 'networkidle' });

  // missing and broken model files
  for (const answer of [(r) => r.fulfill({ status: 404, body: '' }), (r) => r.fulfill({ contentType: 'application/json', body: '{"looks":[{"id":"x","sex":"male"}]}' })]) {
    await page.route('**/pania-people/people.json', answer);
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.plate strong', { state: 'attached' });
    await page.unroute('**/pania-people/people.json', answer);
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  console.log('UI smoke passed: office, people, positions, AI usage (demo and live), phone size and missing models; no page errors or external requests.');
} finally {
  await browser?.close();
  await new Promise((resolve, reject) => server.httpServer.close((err) => err ? reject(err) : resolve()));
}
