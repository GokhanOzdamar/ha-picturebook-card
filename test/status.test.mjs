/* Curtain positions and robot vacuums, in a real browser. Without Playwright these tests are skipped. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

let chromium; try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch (e) { /* skipped below */ }
const skip = chromium ? false : 'Playwright is not installed';
let server, browser, base;
before(async () => {
  if (skip) return;
  server = createServer(async (q, r) => { const f = q.url.split('?')[0]; try { const d = await readFile(new URL('..' + f, import.meta.url)); r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : 'text/html' }); r.end(d); } catch (e) { r.writeHead(404); r.end(); } });
  await new Promise((ok) => server.listen(0, ok)); base = `http://localhost:${server.address().port}/demo/index.html`; browser = await chromium.launch();
});
after(async () => { if (browser) await browser.close(); if (server) server.close(); });

/* The 8-room home with two robots in the kitchen and a half-open blind in the dining room. */
async function open(layout, viewport) {
  const page = await browser.newPage({ viewport }), errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}?home=8&layout=${layout}`); await page.waitForFunction(() => window.card && card.shadowRoot.querySelector('.room'));
  await page.evaluate(() => {
    for (const [id, name, state] of [['vacuum.one', 'Robo', 'docked'], ['vacuum.two', 'Mopper', 'cleaning']]) { home.put(id, state); home.register(id, { area_id: 'kitchen' }, name); }
    home.put('cover.dining_blind', 'open', { current_position: 40 }); card.setConfig({ type: 'custom:picturebook-card', ...home.config, layout: card.config.layout }); push(); card.draw();
  });
  await page.waitForTimeout(200);
  return { page, errors };
}
const pills = (page) => page.evaluate(() => [...card.shadowRoot.querySelectorAll('.pill')].map((p) => p.title + '|' + p.textContent.trim() + (p.classList.contains('busy') ? '|busy' : '')));

for (const [layout, viewport] of [['wall', { width: 1280, height: 800 }], ['computer', { width: 800, height: 1280 }], ['phone', { width: 390, height: 844 }]]) {
  test(`on the ${layout} the tiles show curtain positions and what each robot does`, { skip }, async () => {
    const { page, errors } = await open(layout, viewport), list = await pills(page);
    assert.ok(list.includes('Curtains|40% open'), list.join()); assert.ok(list.includes('Curtains|Closed'), list.join()); assert.ok(list.includes('Curtains|Open'), list.join());
    assert.ok(list.includes('Robo: Docked|')); assert.ok(list.includes('Mopper: Cleaning|Cleaning|busy'));
    assert.match(await page.evaluate(() => card.shadowRoot.querySelector('.sum').textContent), /Mopper cleaning/);
    assert.deepEqual(await page.evaluate(() => home.calls), []); assert.deepEqual(errors, []); await page.close();
  });
}
test('a label never lies under a button of its room', { skip }, async () => {
  for (const [layout, width, height] of [['wall', 1280, 744], ['wall', 1024, 600], ['computer', 800, 1280], ['phone', 360, 740]]) {
    const { page } = await open(layout, { width, height });
    assert.deepEqual(await page.evaluate(() => [...card.shadowRoot.querySelectorAll('.room')].flatMap((room) => {
      const labels = room.querySelector('.status'); if (!labels) return [];
      const a = labels.getBoundingClientRect();
      return [...room.querySelectorAll('.sw')].map((s) => s.getBoundingClientRect()).filter((b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1).map(() => room.querySelector('.name').textContent);
    })), [], `${layout} ${width}`);
    await page.close();
  }
});
test('the room page starts, pauses and docks a robot', { skip }, async () => {
  const { page } = await open('wall', { width: 1280, height: 800 });
  await page.evaluate(() => card.go('kitchen')); await page.waitForTimeout(100);
  await page.getByRole('button', { name: 'Robo: start cleaning' }).click();
  await page.getByRole('button', { name: 'Mopper: pause' }).click();
  await page.getByRole('button', { name: 'Send to the dock' }).first().click();
  assert.deepEqual(await page.evaluate(() => home.calls.map((c) => [c.domain, c.service, [].concat(c.target.entity_id)[0]])), [['vacuum', 'start', 'vacuum.one'], ['vacuum', 'pause', 'vacuum.two'], ['vacuum', 'return_to_base', 'vacuum.one']]);
  await page.close();
});
  test('an offline robot is not started, and a returning one is not announced as cleaning', { skip }, async () => {
    const { page } = await open('wall', { width: 1280, height: 800 });
    await page.evaluate(() => { home.put('vacuum.one', 'unavailable'); home.put('vacuum.two', 'returning'); push(); }); await page.waitForTimeout(150);
    assert.doesNotMatch(await page.evaluate(() => card.shadowRoot.querySelector('.sum').textContent), /cleaning/);
    await page.evaluate(() => card.go('kitchen')); await page.waitForTimeout(100);
    await page.getByRole('button', { name: 'Robo: start cleaning' }).click(); await page.waitForTimeout(80);
    assert.deepEqual(await page.evaluate(() => home.calls), []); await page.close();
  });
