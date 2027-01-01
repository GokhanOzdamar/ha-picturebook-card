/* Header taps and the theme option, in a real browser. Without Playwright these tests are skipped. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { readConfig } from '../src/home.js';

let chromium; try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch (e) { /* skipped below */ }
const skip = chromium ? false : 'Playwright is not installed';
let server, browser, base;
before(async () => {
  if (skip) return;
  server = createServer(async (q, r) => { const f = q.url.split('?')[0]; try { const d = await readFile(new URL('..' + f, import.meta.url)); r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : 'text/html' }); r.end(d); } catch (e) { r.writeHead(404); r.end(); } });
  await new Promise((ok) => server.listen(0, ok)); base = `http://localhost:${server.address().port}/demo/index.html`; browser = await chromium.launch();
});
after(async () => { if (browser) await browser.close(); if (server) server.close(); });

async function open(layout, extra, options = {}) {
  const page = await browser.newPage({ viewport: layout === 'phone' ? { width: 390, height: 844 } : { width: 1280, height: 800 }, ...options });
  await page.goto(`${base}?home=8&layout=${layout}`); await page.waitForFunction(() => window.card && card.shadowRoot.querySelector('.room'));
  await page.evaluate((more) => {
    card.setConfig({ type: 'custom:picturebook-card', ...home.config, layout: card.config.layout, ...more }); push(); card.draw();
    window.seen = []; window.addEventListener('hass-more-info', (e) => seen.push('more-info ' + e.detail.entityId));
    window.addEventListener('location-changed', () => seen.push(location.pathname + location.hash));
  }, extra);
  await page.waitForTimeout(150);
  return page;
}

for (const layout of ['wall', 'phone', 'computer']) {
  test(`on the ${layout} a tap on the weather and on the date opens what the YAML says`, { skip }, async () => {
    const page = await open(layout, { weather_tap: 'more-info', date_tap: '#calendar' });
    await page.getByTitle('Open the forecast').locator('visible=true').first().click();
    await page.getByTitle('Open the calendar').click();
    assert.deepEqual(await page.evaluate(() => seen), ['more-info weather.home', '/demo/index.html#calendar']);
    for (const b of await page.getByTitle(/^Open the/).locator('visible=true').all()) { const s = await b.boundingBox(); assert.ok(s.height >= 30, 'too small to touch'); }
    assert.deepEqual(await page.evaluate(() => home.calls), []); await page.close();
  });
}
test('without the taps the header has no buttons', { skip }, async () => {
  const page = await open('computer', {});
  assert.equal(await page.getByTitle(/^Open the/).count(), 0); await page.close();
});
test('theme "device" keeps the wall light or dark like the device, not like the sun', { skip }, async () => {
  const night = async (theme, colorScheme) => {
    const page = await open('wall', { theme }, { colorScheme });
    const dark = await page.evaluate(() => card.shadowRoot.querySelector('.home').classList.contains('night')); await page.close(); return dark;
  };
  assert.equal(await night('auto', 'dark'), false); assert.equal(await night('device', 'dark'), true); assert.equal(await night('device', 'light'), false);
});
test('a tap target outside this Home Assistant is refused', () => {
  const room = { rows: [['kitchen']] };
  for (const bad of ['https://example.com', '//example.com', 'javascript:alert(1)']) assert.throws(() => readConfig({ ...room, date_tap: bad }, []), /date_tap/);
  assert.throws(() => readConfig({ ...room, date_tap: 'more-info' }, []), /date_tap/);
  assert.equal(readConfig({ ...room, weather_tap: '/home-flow/energy' }, []).weatherTap, '/home-flow/energy');
});
