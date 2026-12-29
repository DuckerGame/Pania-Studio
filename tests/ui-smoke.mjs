import assert from 'node:assert/strict';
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
  const address = server.httpServer.address();
  await page.goto(`http://127.0.0.1:${address.port}/?source=demo&view=classic`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.crew', { state: 'visible' });
  assert.equal(await page.title(), 'Pania Studio');
  assert.match(await page.locator('#hud').innerText(), /PANIA STUDIO/);
  assert.equal(await page.locator('script[src*="youtube"]').count(), 0);
  await page.keyboard.press(',');
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  console.log('UI smoke passed: branded HUD rendered; no page errors or external requests.');
} finally {
  await browser?.close();
  await new Promise((resolve, reject) => server.httpServer.close((err) => err ? reject(err) : resolve()));
}
