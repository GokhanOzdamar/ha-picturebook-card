/* Blinds, windows and robot vacuums, in a real browser. Without Playwright these tests are skipped. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serveDemo } from '../tools/serve.mjs';

let chromium; try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch (e) { /* skipped below */ }
const skip = chromium ? false : 'Playwright is not installed';
let server, browser, base;
before(async () => {
  if (skip) return;
  ({ server, base } = await serveDemo()); browser = await chromium.launch();
});
after(async () => { if (browser) await browser.close(); if (server) server.close(); });

/* The 8-room home with two robots in the kitchen. */
async function open(layout, viewport) {
  const page = await browser.newPage({ viewport }), errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}?home=8&layout=${layout}`); await page.waitForFunction(() => window.card && card.shadowRoot.querySelector('.room'));
  await page.evaluate(() => {
    for (const [id, name, state] of [['vacuum.one', 'Robo', 'docked'], ['vacuum.two', 'Mopper', 'cleaning']]) { home.put(id, state); home.register(id, { area_id: 'kitchen' }, name); }
    card.setConfig({ type: 'custom:picturebook-card', ...home.config, layout: card.config.layout }); push(); card.draw();
  });
  await page.waitForTimeout(200);
  return { page, errors };
}
const pills = (page) => page.evaluate(() => [...card.shadowRoot.querySelectorAll('.pill')].map((p) => p.title + '|' + p.textContent.trim() + (p.classList.contains('busy') ? '|busy' : '')));

for (const [layout, viewport] of [['wall', { width: 1280, height: 800 }], ['computer', { width: 800, height: 1280 }], ['phone', { width: 390, height: 844 }]]) {
  test(`on the ${layout} the tiles show what each robot does, and no curtain words`, { skip }, async () => {
    const { page, errors } = await open(layout, viewport), list = await pills(page);
    assert.deepEqual(list.sort(), ['Mopper: Cleaning|Cleaning|busy', 'Robo: Docked|']);
    assert.match(await page.evaluate(() => card.shadowRoot.querySelector('.sum').textContent), /Mopper cleaning/);
    assert.deepEqual(await page.evaluate(() => home.calls), []); assert.deepEqual(errors, []); await page.close();
  });
}
/* How much light comes in, how far the blind is up, and the classes of one room. */
const pane = (page, name) => page.evaluate((name) => { const r = [...card.shadowRoot.querySelectorAll('.room')].find((x) => x.querySelector('.name').textContent === name); return [r.style.getPropertyValue('--glow'), r.style.getPropertyValue('--blind'), r.className]; }, name);
const set = async (page, states) => { await page.evaluate((states) => { states.forEach(([id, ...s]) => home.put(id, ...s)); push(); }, states); await page.waitForTimeout(100); };

test('the light of a window follows the blind, the curtain and the real sun', { skip }, async () => {
  const { page } = await open('computer', { width: 800, height: 1280 }), blind = (p) => ['cover.dining_blind', p ? 'open' : 'closed', { current_position: p }];
  await set(page, [blind(100)]); assert.deepEqual((await pane(page, 'Dining Room')).slice(0, 2), ['1.00', '1.00']); assert.match((await pane(page, 'Dining Room'))[2], /by-day/);
  await set(page, [blind(40)]); assert.deepEqual((await pane(page, 'Dining Room')).slice(0, 2), ['0.40', '0.40']);
  await set(page, [blind(0), ['sun.sun', 'below_horizon']]);
  const [glow, up, cls] = await pane(page, 'Dining Room'); assert.deepEqual([glow, up], ['0.00', '0.00']); assert.match(cls, /by-night/);
  /* The bedroom has both: a closed curtain lets no light in, whatever the shade does. */
  assert.equal((await pane(page, 'Bedroom'))[0], '0.00');
  await set(page, [['cover.bedroom_curtain', 'open', { current_position: 100 }]]); assert.equal((await pane(page, 'Bedroom'))[0], '1.00');
  await set(page, [['cover.dining_blind', 'unavailable']]); assert.match((await pane(page, 'Dining Room'))[2], /unsure/); assert.equal((await pane(page, 'Dining Room'))[0], '0.00');
  /* A room without a cover gets no light. */
  assert.equal((await pane(page, 'Laundry'))[0], '');
  /* An offline blind may be down, also when the curtain beside it is open. */
  await set(page, [['cover.bedroom_shade', 'unavailable']]); assert.equal((await pane(page, 'Bedroom'))[0], '0.00'); await page.close();
});
test('a window without a cover is a plain window, which the YAML can take away', { skip }, async () => {
  const { page } = await open('wall', { width: 1280, height: 800 });
  const windows = () => page.evaluate(() => Object.fromEntries([...card.shadowRoot.querySelectorAll('.room')].map((r) => [r.querySelector('.name').textContent, ['.plain-sky', '.mullion', '.outside', '.spill', '.blind'].map((s) => +!!r.querySelector(s)).join('')])));
  const bare = async (rooms) => { await page.evaluate((rooms) => { delete home.entities['cover.living_room_curtain']; delete home.entities['cover.living_room_sheer']; home.states = home.states; card.setConfig({ type: 'custom:picturebook-card', ...home.config, rooms: { ...home.config.rooms, ...rooms }, layout: 'wall' }); push(); }, rooms); await page.waitForTimeout(150); return windows(); };
  let all = await bare({});
  /* Plain sky and crossbars on one, view, light and roller on the other. */
  assert.equal(all['Living Room'], '11000'); assert.equal(all['Dining Room'], '00111');
  assert.match(await page.evaluate(() => [...card.shadowRoot.querySelectorAll('.room')].find((r) => r.querySelector('.name').textContent === 'Living Room').className), /by-day/);
  await set(page, [['sun.sun', 'below_horizon']]);
  assert.match(await page.evaluate(() => [...card.shadowRoot.querySelectorAll('.room')].find((r) => r.querySelector('.name').textContent === 'Living Room').className), /by-night/);
  all = await bare({ living_room: { picture: 'living', window: false }, dining: { window: false } });
  assert.equal(all['Living Room'], '00000'); assert.equal(all['Dining Room'], '00111'); await page.close();
});
test('only a window with a curtain cover has curtains', { skip }, async () => {
  const { page } = await open('wall', { width: 1280, height: 800 });
  const cloth = await page.evaluate(() => Object.fromEntries([...card.shadowRoot.querySelectorAll('.room')].map((r) => [r.querySelector('.name').textContent, !!r.querySelector('.cloth')])));
  /* Dining, kitchen and office have only a blind. The bedroom has both, the living room only curtains. */
  assert.deepEqual(['Dining Room', 'Kitchen', 'Office', 'Bedroom', 'Living Room'].map((n) => cloth[n]), [false, false, false, true, true]);
  await page.close();
});
test('half way is sent only to a blind that can be set to a position and has a signal', { skip }, async () => {
  const { page } = await open('wall', { width: 1280, height: 800 }), half = () => page.getByRole('button', { name: 'Half' }).locator('visible=true');
  await page.evaluate(() => card.go('dining')); await page.waitForTimeout(100);
  await half().click(); await page.waitForTimeout(100);
  assert.deepEqual(await page.evaluate(() => home.calls.map((c) => [c.service, c.data.position, ...[].concat(c.target.entity_id)])), [['set_cover_position', 50, 'cover.dining_blind']]);
  /* A blind that stops a step beside the middle has arrived. */
  await set(page, [['cover.dining_blind', 'open', { current_position: 49 }]]); assert.equal(await page.evaluate(() => card.shadowRoot.querySelector('.page .box .word').textContent), '49% open');
  await set(page, [['cover.dining_blind', 'unavailable']]); await half().click(); assert.equal(await page.evaluate(() => home.calls.length), 1);
  await set(page, [['cover.dining_blind', 'open', { supported_features: 3 }]]); assert.equal(await half().count(), 0); await page.close();
});
test('a blind passing the middle is stopped there, and Half lights up from the blinds that can do it', { skip }, async () => {
  const { page } = await open('wall', { width: 1280, height: 800 }), half = () => page.getByRole('button', { name: 'Half' }).locator('visible=true');
  await page.evaluate(() => card.go('dining')); await page.waitForTimeout(100);
  await set(page, [['cover.dining_blind', 'closing', { current_position: 50 }]]); await half().click();
  assert.deepEqual(await page.evaluate(() => home.calls.map((c) => c.service)), ['set_cover_position']);
  await page.evaluate(() => { home.put('cover.dining_second', 'open', { current_position: 100, device_class: 'blind', supported_features: 3 }); home.register('cover.dining_second', { area_id: 'dining' }, 'Second'); push(); });
  await set(page, [['cover.dining_blind', 'open', { current_position: 50 }]]);
  assert.match(await half().getAttribute('class'), /\bsel\b/); await page.close();
});
test('the room page moves a blind and its curtain separately, and leaves an offline one alone', { skip }, async () => {
  const { page } = await open('wall', { width: 1280, height: 800 });
  await set(page, [['cover.bedroom_shade', 'open', { current_position: 50 }]]);
  await page.evaluate(() => card.go('bedroom')); await page.waitForTimeout(100);
  const box = page.locator('.box', { has: page.locator('.head span', { hasText: /^Blind$/ }) }).locator('visible=true');
  assert.equal(await box.locator('.word').textContent(), '50% open');
  await box.getByRole('button', { name: 'Closed' }).click();
  assert.deepEqual(await page.evaluate(() => home.calls.map((c) => [c.service, ...[].concat(c.target.entity_id)])), [['close_cover', 'cover.bedroom_shade']]);
  await set(page, [['cover.bedroom_shade', 'unavailable']]); assert.equal(await box.locator('.word').textContent(), 'No signal');
  await box.getByRole('button', { name: 'Open' }).click(); assert.equal(await page.evaluate(() => home.calls.length), 1); await page.close();
});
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
