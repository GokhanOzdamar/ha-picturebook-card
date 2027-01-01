/* Header taps and the theme option, in a real browser. Without Playwright these tests are skipped. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readConfig } from '../src/home.js';
import { serveDemo } from '../tools/serve.mjs';

let chromium; try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch (e) { /* skipped below */ }
const skip = chromium ? false : 'Playwright is not installed';
let server, browser, base;
before(async () => {
  if (skip) return;
  ({ server, base } = await serveDemo()); browser = await chromium.launch();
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
/* Home Assistant's own cards are stood in for by plain elements that remember what they were given. */
const stubCards = (page) => page.evaluate(() => {
  window.made = [];
  window.loadCardHelpers = async () => ({ createCardElement: (config) => { const e = document.createElement('div'); e.textContent = config.type; e.config = config; e.style.height = '200px'; made.push(e); return e; } });
  home.put('weather.home', 'sunny', { temperature: 16, supported_features: 3 });
  home.put('calendar.alpha', 'off'); home.put('calendar.beta', 'off'); home.put('calendar.secret', 'off'); home.register('calendar.secret', { hidden: true }, 'Secret'); home.entities = { ...home.entities }; push();
});
const panel = (page) => page.evaluate(() => {
  const el = card.shadowRoot.querySelector('.panel'), box = el.getBoundingClientRect(), own = card.getBoundingClientRect();
  return { shown: !el.hidden && box.height >= 300 && Math.abs(box.width - own.width) < 2 && Math.abs(box.top - own.top) < 2, stage: card.shadowRoot.querySelector('.stage').hidden,
    cards: made.filter((c) => c.isConnected).map((c) => c.config), title: el.querySelector('h2').textContent, hint: el.querySelector('.hint') && el.querySelector('.hint').textContent, fed: made.every((c) => c.hass === undefined || !!c.hass.states) };
});
for (const layout of ['wall', 'phone', 'computer']) {
  test(`on the ${layout} "full" opens the card's own forecast page and Home Assistant's calendar, and sends no command`, { skip }, async () => {
    const page = await open(layout, { weather_tap: 'full', date_tap: 'full' }); await stubCards(page);
    await page.getByTitle('Open the forecast').locator('visible=true').first().click(); await page.waitForTimeout(100);
    let s = await panel(page); assert.ok(s.shown && s.stage); assert.equal(s.title, 'Weather'); assert.deepEqual(s.cards, []);
    assert.deepEqual(await page.evaluate(() => [...home.subscriptions].map((x) => x.message.forecast_type).sort()), ['daily', 'hourly']);
    await page.getByRole('button', { name: 'Back to home' }).locator('visible=true').click(); await page.waitForTimeout(100);
    s = await panel(page); assert.ok(!s.shown && !s.stage); assert.equal(await page.evaluate(() => home.subscriptions.size), 0);
    await page.getByTitle('Open the calendar').click(); await page.waitForTimeout(100);
    s = await panel(page); assert.ok(s.shown && s.stage && s.fed); assert.deepEqual(s.cards[0].entities, ['calendar.alpha', 'calendar.beta']);
    assert.equal(s.cards[0].initial_view, layout === 'phone' ? 'listWeek' : 'dayGridMonth');
    await page.keyboard.press('Escape'); await page.waitForTimeout(100); assert.ok(!(await panel(page)).shown);
    assert.deepEqual(await page.evaluate(() => home.calls), []); await page.close();
  });
}
test('the calendar page shows the listed calendars, opens no dialog, and says what is missing', { skip }, async () => {
  const page = await open('computer', { date_tap: 'full', calendars: ['calendar.beta'] }); await stubCards(page);
  await page.getByTitle('Open the calendar').click(); await page.waitForTimeout(100);
  assert.deepEqual((await panel(page)).cards[0].entities, ['calendar.beta']);
  const escaped = await page.evaluate(() => { const got = []; ['show-dialog', 'hass-more-info'].forEach((n) => window.addEventListener(n, () => got.push(n))); made.at(-1).dispatchEvent(new CustomEvent('show-dialog', { bubbles: true, composed: true })); made.at(-1).dispatchEvent(new CustomEvent('hass-more-info', { bubbles: true, composed: true })); return got; });
  assert.deepEqual(escaped, []);
  await page.evaluate(() => { card.go(''); window.loadCardHelpers = undefined; card.go('@calendar'); }); await page.waitForTimeout(100);
  assert.match((await panel(page)).hint, /could not be loaded/);
  await page.close();
});
test('an open page follows entities that arrive late, and keeps its cards otherwise', { skip }, async () => {
  const page = await open('computer', { weather_tap: 'full', date_tap: 'full' }); await stubCards(page);
  await page.evaluate(() => { home.put('weather.home', 'unavailable', { supported_features: 0 }); for (const id of ['calendar.alpha', 'calendar.beta', 'calendar.secret']) delete home.states[id]; push(); card.go('@calendar'); });
  await page.waitForTimeout(100); assert.match((await panel(page)).hint, /No calendar/);
  await page.evaluate(() => { home.put('calendar.alpha', 'off'); push(); }); await page.waitForTimeout(100);
  assert.deepEqual((await panel(page)).cards[0].entities, ['calendar.alpha']);
  const count = await page.evaluate(() => made.length);
  await page.evaluate(() => { home.put('calendar.alpha', 'on'); push(); }); await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => made.length), count);
  await page.evaluate(() => { card.go(''); card.go('@weather'); }); await page.waitForTimeout(100);
  assert.match(await page.evaluate(() => card.shadowRoot.querySelector('.forecast').textContent), /no signal/);
  await page.evaluate(() => { home.put('weather.home', 'sunny', { supported_features: 3 }); push(); }); await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => home.subscriptions.size), 2);
  await page.close();
});
test('a card from the YAML takes the calendar page as written, away from the styles of the page, and its settings decide', { skip }, async () => {
  const own = { type: 'custom:example-calendar', entities: ['calendar.beta'], enable_event_management: true, nested: { a: [1, null] } };
  const page = await open('wall', { date_tap: 'full', calendar_card: own }); await stubCards(page);
  await page.getByTitle('Open the calendar').click(); await page.waitForTimeout(100);
  const s = await panel(page); assert.ok(s.shown && s.stage && s.fed); assert.deepEqual(s.cards, [own]);
  const got = await page.evaluate(() => {
    const seen = [], el = made.at(-1), fire = (name, more) => el.dispatchEvent(new CustomEvent(name, { bubbles: true, composed: true, ...more }));
    ['show-dialog', 'hass-more-info', 'll-rebuild'].forEach((n) => window.addEventListener(n, () => seen.push(n)));
    fire('show-dialog'); fire('hass-more-info');
    const apart = el.getRootNode() !== card.shadowRoot, selectable = getComputedStyle(el).userSelect;
    const rested = [], rest = card.rest; card.rest = () => rested.push(1); fire('input'); fire('keydown'); card.rest = rest;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); const stayed = card.open;
    const before = made.length; fire('ll-rebuild');
    return { seen, apart, selectable, rested: rested.length, stayed, before };
  });
  await page.waitForTimeout(100);
  assert.deepEqual(got.seen, ['show-dialog', 'hass-more-info']);
  assert.ok(got.apart); assert.notEqual(got.selectable, 'none'); assert.equal(got.rested, 2); assert.equal(got.stayed, '@calendar');
  assert.equal(await page.evaluate(() => made.length), got.before + 1); assert.deepEqual((await panel(page)).cards, [own]);
  /* The forecast page stays read-only afterwards. */
  assert.deepEqual(await page.evaluate(async () => {
    card.config.weatherTap = 'full'; card.go(''); card.go('@weather'); await new Promise((ok) => setTimeout(ok, 50));
    const seen = []; window.addEventListener('show-dialog', () => seen.push(1)); made.at(-1).dispatchEvent(new CustomEvent('show-dialog', { bubbles: true, composed: true })); return seen;
  }), []);
  await page.close();
});
test('on the phone a page with a card from the YAML is swiped away from its title bar only', { skip }, async () => {
  const page = await open('phone', { date_tap: 'full', calendar_card: { type: 'custom:example-calendar' } }, { hasTouch: true }); await stubCards(page);
  await page.getByTitle('Open the calendar').click(); await page.waitForTimeout(100);
  const swipe = (from) => page.evaluate((selector) => {
    const el = selector === 'card' ? made.at(-1) : card.shadowRoot.querySelector(selector);
    const send = (type, x) => { const t = new Touch({ identifier: 1, target: el, clientX: x, clientY: 40 }); el.dispatchEvent(new TouchEvent(type, { bubbles: true, composed: true, cancelable: true, touches: type === 'touchend' ? [] : [t], changedTouches: [t] })); };
    send('touchstart', 10); send('touchmove', 100); send('touchmove', 250); send('touchend', 250); return card.open;
  }, from);
  assert.equal(await swipe('card'), '@calendar');
  /* A dialog that opens on top and closes again leaves the page; Back after that leaves it. */
  await page.evaluate(() => { history.pushState({ ...history.state, dialog: 1 }, ''); history.back(); }); await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => card.open), '@calendar');
  await page.evaluate(() => history.back()); await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => card.open), '');
  await page.getByTitle('Open the calendar').click(); await page.waitForTimeout(100);
  assert.equal(await swipe('.panel .bar'), '');
  await page.close();
});
test('turning the device does not rebuild the calendar, and a card from the YAML gets more time on the wall', { skip }, async () => {
  const page = await open('computer', { date_tap: 'full' }); await stubCards(page);
  await page.getByTitle('Open the calendar').click(); await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => { const before = made.length; card.kind = 'phone'; push(); return made.length - before; }), 0);
  await page.close();
  const waits = [];
  for (const calendar_card of [undefined, { type: 'custom:example-calendar' }]) {
    const wall = await open('wall', { date_tap: 'full', calendar_card }); await stubCards(wall);
    waits.push(await wall.evaluate(() => { const got = [], real = window.setTimeout; window.setTimeout = (f, ms) => { got.push(ms); return real(f, ms); }; card.go('@calendar'); window.setTimeout = real; return got.find((ms) => ms >= 60000); }));
    await wall.close();
  }
  assert.deepEqual(waits, [90000, 300000]);
});
test('the calendar settings are checked', () => {
  const room = { rows: [['kitchen']] };
  assert.equal(readConfig({ ...room, weather_tap: 'full', date_tap: 'full' }, []).dateTap, 'full');
  assert.deepEqual(readConfig({ ...room, calendars: 'calendar.home' }, []).calendars, ['calendar.home']);
  assert.throws(() => readConfig({ ...room, calendars: ['light.kitchen'] }, []), /calendars/);
  for (const bad of ['custom:example-calendar', {}, [{ type: 'calendar' }]]) assert.throws(() => readConfig({ ...room, calendar_card: bad }, []), /calendar_card/);
});
test('a tap target outside this Home Assistant is refused', () => {
  const room = { rows: [['kitchen']] };
  for (const bad of ['https://example.com', '//example.com', 'javascript:alert(1)']) assert.throws(() => readConfig({ ...room, date_tap: bad }, []), /date_tap/);
  assert.throws(() => readConfig({ ...room, date_tap: 'more-info' }, []), /date_tap/);
  assert.equal(readConfig({ ...room, weather_tap: '/home-flow/energy' }, []).weatherTap, '/home-flow/energy');
});
