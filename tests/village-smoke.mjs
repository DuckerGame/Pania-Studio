import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { preview } from 'vite';
import { chromium } from 'playwright';

delete process.env.PANIA_LOCAL_DATA;
delete process.env.PANIA_GITHUB;
const output = 'E:/PaniaLand/builds/studio-village';
await mkdir(output, { recursive: true });
const manifest = JSON.parse(await readFile('public/pania-current/manifest.json', 'utf8'));
for (const item of manifest.entries) {
  const copied = await readFile(`public/pania-current/${item.file}`);
  assert.equal(createHash('sha256').update(copied).digest('hex'), item.sha256);
}
const server = await preview({ preview: { port: 0, open: false }, logLevel: 'silent' });
let browser;
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1100 } });
  const errors = [], external = [], missing = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (res) => { if (res.status() >= 400 && !res.url().includes('/api/')) missing.push(res.url()); });
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (!['127.0.0.1'].includes(url.hostname) && !['blob:', 'data:'].includes(url.protocol)) { external.push(url.origin); return route.abort(); }
    return route.continue();
  });
  const { port } = server.httpServer.address();
  await page.goto(`http://127.0.0.1:${port}/?source=demo&sim=0`, { waitUntil: 'networkidle' });
  await page.waitForSelector('#scene[data-assets="ready"]', { timeout: 60000 });
  await page.waitForSelector('.resident-tag', { state: 'visible' });
  assert(Number(await page.locator('#scene').getAttribute('data-residents')) >= 8);
  assert.equal(await page.locator('#scene').getAttribute('data-character-sources'), 'production-godot-guild-2026-12-28');
  const firstFrame = await page.locator('#scene').screenshot();
  await page.waitForTimeout(350);
  const nextFrame = await page.locator('#scene').screenshot();
  assert.notEqual(createHash('sha256').update(firstFrame).digest('hex'), createHash('sha256').update(nextFrame).digest('hex'), 'Characters must animate, not be static placeholders');
  await page.screenshot({ path: `${output}/desktop.png`, fullPage: true });
  await page.locator('#pause-motion').click();
  assert.equal(await page.locator('#pause-motion').getAttribute('aria-pressed'), 'true');
  await page.locator('.resident-tag').first().click();
  await page.waitForSelector('#agent-inspector:not([hidden])');
  await page.waitForFunction(() => document.getElementById('transcript').textContent !== 'กำลังอ่านบทสนทนา…');
  assert(await page.locator('#inspector-name').innerText());
  await page.screenshot({ path: `${output}/inspector.png`, fullPage: true });
  await page.keyboard.press('Escape');
  assert(await page.locator('#agent-inspector').isHidden());
  await page.locator('#agent-search').fill('no-such-person-54321');
  await page.waitForSelector('.empty-list');
  assert.equal(await page.locator('.resident-tag').count(), 0);
  await page.locator('#agent-search').fill('');
  await page.waitForSelector('.resident-tag');
  assert.equal(await page.locator('#pause-motion').getAttribute('aria-pressed'), 'true');
  await page.locator('#zoom-in').click(); await page.locator('#zoom-out').click(); await page.locator('#reset-view').click();
  for (let i = 0; i < 5; i++) await page.locator('#zoom-in').click();
  await page.screenshot({ path: `${output}/characters.png`, fullPage: true });
  await page.locator('#reset-view').click();
  await page.locator('#source-button').click();
  await page.waitForFunction(() => document.getElementById('source-notice').textContent.includes('--live'));
  assert.equal(await page.locator('#scene-mode').innerText(), 'DEMO VILLAGE');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: `${output}/mobile.png`, fullPage: true });
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []); assert.deepEqual(external, []); assert.deepEqual(missing, []);
  console.log(`Pania village passed: ${manifest.entries.length} export hashes, production-rendered animation sheets, selection/transcript, filter, pause/zoom, disabled-live state, mobile layout, no external requests. Captures: ${output}`);
} finally {
  await browser?.close();
  await new Promise((resolve, reject) => server.httpServer.close((err) => err ? reject(err) : resolve()));
}
