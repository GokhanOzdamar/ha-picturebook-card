/* The forecast page and the next events, with invented data. The browser tests need Playwright. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readConfig } from '../src/home.js';
import { upcoming } from '../src/agenda.js';
import { daysOf } from '../src/weather.js';
import { clockOf } from '../src/time.js';
import { serveDemo } from '../tools/serve.mjs';

let chromium; try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch (e) { /* skipped below */ }
const skip = chromium ? false : 'Playwright is not installed';
let server, browser, base;
before(async () => {
  if (skip) return;
  ({ server, base } = await serveDemo()); browser = await chromium.launch();
});
after(async () => { if (browser) await browser.close(); if (server) server.close(); });

const hass = { language: 'en', locale: { language: 'en', time_format: '24', time_zone: 'server' }, config: { time_zone: 'UTC' } };
const at = (text) => ({ dateTime: text + 'Z' });

test('the next events: what runs or comes, all-day first, with the day and the time', () => {
  const calendar = { color: 'blue' };
  const events = [
    { summary: 'Over', start: at('2027-05-14T08:00:00'), end: at('2027-05-14T09:00:00') },
    { summary: 'Running', start: at('2027-05-14T10:00:00'), end: at('2027-05-14T12:00:00') },
    { summary: 'Since yesterday', start: at('2027-05-13T22:00:00'), end: at('2027-05-14T13:00:00') },
    { summary: 'Yesterday only', start: { date: '2027-05-13' }, end: { date: '2027-05-14' } },
    { summary: '', start: { date: '2027-05-15' }, end: { date: '2027-05-16' } },
    { summary: 'Later', start: at('2027-05-17T07:05:00'), end: at('2027-05-17T08:00:00') },
    { summary: 'Much later', start: at('2027-05-28T07:00:00'), end: at('2027-05-28T08:00:00') },
  ];
  const got = upcoming([{ calendar, events }], hass, new Date('2027-05-14T11:00:00Z'), 9).map((e) => [e.when, e.time, e.title]);
  assert.deepEqual(got, [
    ['Today', 'Until 13:00', 'Since yesterday'], ['Today', '10:00', 'Running'], ['Tomorrow', 'All day', 'Busy'],
    ['Monday', '07:05', 'Later'], ['Fri, May 28', '07:00', 'Much later'],
  ]);
  assert.equal(upcoming([{ calendar, events }], hass, new Date('2027-05-14T11:00:00Z')).length, 3);
});

test('a forecast of day and night halves becomes one line for each day, without past days', () => {
  const clock = clockOf(hass), now = new Date('2027-05-14T11:00:00Z');
  const half = (datetime, is_daytime, temperature, precipitation_probability) => ({ datetime, is_daytime, temperature, precipitation_probability, condition: is_daytime ? 'sunny' : 'clear-night' });
  const days = daysOf([half('2027-05-13T06:00:00Z', true, 30), half('2027-05-14T06:00:00Z', true, 20, 10), half('2027-05-14T18:00:00Z', false, 8, 60)], clock, now);
  assert.deepEqual(days.map((d) => [d.key, d.condition, d.high, d.low, d.precipitation_probability]), [['2027-05-14', 'sunny', 20, 8, 60]]);
});

test('a calendar can have a colour and a name', () => {
  const read = (calendars) => readConfig({ rows: [['kitchen']], calendars }, ['blue', 'coral']);
  assert.deepEqual(read(['calendar.a', { entity: 'calendar.b', color: '#123456', name: 'Club' }, 'calendar.a']).agenda,
    [{ entity: 'calendar.a', color: 'blue', name: '' }, { entity: 'calendar.b', color: '#123456', name: 'Club' }]);
  assert.deepEqual(read([{ entity: 'calendar.a', color: 'coral' }]).calendars, ['calendar.a']);
  assert.throws(() => read([{ entity: 'calendar.a', color: 'red;x:y' }]), /Color/);
  assert.throws(() => read([{ color: 'blue' }]), /calendars/);
});

const FIVE = [1, 2, 3, 4, 5].map((n) => 'calendar.c' + n);
async function open({ layout = 'wall', calendars = FIVE, more = {}, setup = {} } = {}) {
  const page = await browser.newPage({ viewport: layout === 'phone' ? { width: 390, height: 844 } : { width: 1333, height: 800 } });
  await page.goto(`${base}?home=8&layout=${layout}`); await page.waitForFunction(() => window.card && card.shadowRoot.querySelector('.room'));
  await page.evaluate(([calendars, more, setup]) => {
    Object.assign(home.api, { wait: setup.wait || 0, broken: new Set(setup.broken || []) });
    calendars.forEach((c) => { const id = c.entity || c; home.put(id, 'off', { friendly_name: 'Calendar ' + id.slice(-1) }); }); push();
    card.setConfig({ type: 'custom:picturebook-card', ...home.config, layout: card.config.layout, calendars, ...more }); push(); card.draw();
  }, [calendars, more, setup]);
  await page.waitForTimeout(120);
  return page;
}
const agenda = (page) => page.evaluate(() => { const a = card.shadowRoot.querySelector('.agenda'); return a && a.textContent.replace(/\s+/g, ' ').trim(); });

test('one request for each calendar, never more than two at a time, and no command', { skip }, async () => {
  const page = await open({ setup: { wait: 60 } }); await page.waitForTimeout(400);
  const got = await page.evaluate(() => ({ most: home.api.most, paths: home.requests.map((r) => r.method + ' ' + r.path.split('?')[0]), calls: home.calls.length }));
  assert.equal(got.most, 2); assert.deepEqual(got.paths, FIVE.map((id) => 'GET calendars/' + id)); assert.equal(got.calls, 0);
  assert.match(await agenda(page), /Nothing coming up/);
  await page.close();
});

test('the events are read again after five minutes, and no more when the card is gone', { skip }, async () => {
  const page = await browser.newPage();
  await page.clock.install(); await page.goto(`${base}?home=4&extras=1&layout=computer`); await page.waitForFunction(() => window.card && home.requests.length === 3);
  await page.clock.runFor(5 * 60000 + 100); assert.equal(await page.evaluate(() => home.requests.length), 6);
  await page.evaluate(() => card.remove()); await page.clock.runFor(11 * 60000); assert.equal(await page.evaluate(() => home.requests.length), 6);
  await page.close();
});

test('three events with their calendar colour; a long title stays on one line; a failed calendar is named', { skip }, async () => {
  const three = ['calendar.household', 'calendar.school', 'calendar.clubs'];
  const page = await open({ layout: 'phone', calendars: [{ entity: three[0], color: '#102030' }, three[1], three[2]], setup: { broken: [three[2]] } });
  const got = await page.evaluate(() => {
    const rows = [...card.shadowRoot.querySelectorAll('.agenda .event')], what = rows.map((r) => r.querySelector('.what'));
    return { rows: rows.length, colour: getComputedStyle(rows[0].querySelector('i')).backgroundColor, heights: what.map((w) => w.clientHeight), long: what.some((w) => w.scrollWidth > w.clientWidth), wide: document.documentElement.scrollWidth <= innerWidth };
  });
  assert.equal(got.rows, 3); assert.equal(got.colour, 'rgb(16, 32, 48)'); assert.ok(got.heights.every((h) => h <= 24)); assert.ok(got.long && got.wide);
  assert.match(await agenda(page), /No answer from Calendar s/i);
  await page.close();
});

test('when no calendar answers the home page says so, and a tap on the list opens the calendar page', { skip }, async () => {
  const page = await open({ calendars: ['calendar.a'], setup: { broken: ['calendar.a'] } });
  assert.match(await agenda(page), /could not be loaded/); assert.doesNotMatch(await agenda(page), /Nothing/);
  await page.getByTitle('Show all events').click(); assert.equal(await page.evaluate(() => card.open), '@calendar');
  await page.close();
});

for (const [width, height] of [[1333, 800], [800, 1280]]) {
  test(`a computer at ${width} x ${height}: the taller header pushes no row of rooms off the screen`, { skip }, async () => {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.goto(`${base}?home=14&extras=1&layout=computer`); await page.waitForFunction(() => window.card && card.shadowRoot.querySelector('.agenda .event'));
    /* Home Assistant has a bar above the card. */
    await page.evaluate(() => { document.body.style.paddingTop = '56px'; card.fit(); }); await page.waitForTimeout(100);
    assert.ok(await page.evaluate(() => [...card.shadowRoot.querySelectorAll('.room')].every((r) => r.getBoundingClientRect().bottom <= innerHeight)));
    await page.close();
  });
}

test('a calendar that does not answer is not asked again while its request is open', { skip }, async () => {
  const page = await open({ calendars: ['calendar.a'], setup: { wait: 60000 } });
  await page.evaluate(() => { card.agenda.stop(); card.agenda.start(); card.agenda.refresh(); }); await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => home.requests.length), 1);
  await page.close();
});

test('a calendar that waits for its turn is not called silent', { skip }, async () => {
  const page = await browser.newPage();
  await page.clock.install(); await page.goto(`${base}?home=4&layout=computer`); await page.waitForFunction(() => window.card && card.shadowRoot.querySelector('.room'));
  await page.evaluate(() => {
    const calendars = ['calendar.c1', 'calendar.c2', 'calendar.c3']; home.api.wait = 1e9;
    calendars.forEach((id) => home.put(id, 'off', { friendly_name: 'Calendar ' + id.slice(-1) })); push();
    card.setConfig({ type: 'custom:picturebook-card', ...home.config, layout: 'computer', calendars }); push();
  });
  await page.clock.runFor(100000);
  assert.match(await agenda(page), /No answer from Calendar 1, Calendar 2$/); assert.equal(await page.evaluate(() => home.requests.length), 2);
  await page.close();
});

test('a short wall tablet shows the whole forecast, a phone keeps the temperature, and long labels are not cut', { skip }, async () => {
  const short = await open({ calendars: [], more: { weather_tap: 'full' } });
  await short.setViewportSize({ width: 962, height: 545 }); await short.waitForTimeout(100);
  await short.getByTitle('Open the forecast').click(); await short.waitForTimeout(150);
  assert.deepEqual(await short.evaluate(() => { const box = card.shadowRoot.querySelector('.cards'); return [box.scrollHeight - box.clientHeight, [...box.querySelectorAll('li')].filter((e) => e.scrollHeight > e.clientHeight + 1).length]; }), [0, 0]);
  await short.close();
  for (const layout of ['wall', 'phone']) {
    const page = await open({ layout, calendars: ['calendar.a'], more: { date_tap: 'full' } });
    assert.match(await page.evaluate(() => card.shadowRoot.querySelector('header .weather').textContent + (card.shadowRoot.querySelector('header .degrees') || {}).textContent), /16°/);
    assert.ok(await page.evaluate(() => {
      const row = card.shadowRoot.querySelector('.agenda'); row.insertAdjacentHTML('afterbegin', '<span class="event"><i></i><span class="when"><b>Wed, Sep 30</b><span>Until 12:00 PM</span></span><span class="what">x</span></span>');
      return [...row.querySelector('.when').children].every((e) => e.scrollWidth <= e.clientWidth);
    }), layout);
    await page.close();
  }
});

test('without calendars there is no list and no request', { skip }, async () => {
  const page = await open({ calendars: [] });
  assert.equal(await agenda(page), null); assert.equal(await page.evaluate(() => home.requests.length), 0);
  await page.close();
});

for (const [layout, width, height] of [['wall', 1333, 800], ['computer', 800, 1280], ['phone', 390, 844]]) {
  test(`the forecast page on the ${layout} at ${width} x ${height}: drawn, complete, nothing to scroll or cut`, { skip }, async () => {
    const page = await open({ layout, more: { weather_tap: 'full', date_tap: 'full' } });
    await page.setViewportSize({ width, height });
    for (const b of await page.getByTitle(/^Open the|^Show all/).locator('visible=true').all()) { const size = await b.boundingBox(); assert.ok(size.height >= 44, `${await b.getAttribute('title')} is ${size.height} high`); }
    await page.getByTitle('Open the forecast').click(); await page.waitForTimeout(150);
    const got = await page.evaluate(() => {
      const box = card.shadowRoot.querySelector('.cards'), shown = (s) => [...box.querySelectorAll(s)].filter((e) => e.getClientRects().length);
      return {
        scroll: box.scrollHeight - box.clientHeight, cut: shown('li,.now .words').filter((e) => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1).length,
        hours: shown('.hours li').length, days: shown('.days li').length, first: shown('.days li')[0].textContent, drawings: box.querySelectorAll('svg.wx').length, stock: box.querySelectorAll('ha-card').length,
      };
    });
    assert.equal(got.scroll, 0); assert.equal(got.cut, 0); assert.equal(got.days, 7); assert.equal(got.hours, layout === 'phone' ? 6 : 8); assert.equal(got.stock, 0); assert.ok(got.drawings > 14);
    assert.match(got.first, /Today.*5%.*9°.*18°/);
    await page.close();
  });
}

test('the Daylight header gets a readable colour, unless the YAML chooses the header', { skip }, async () => {
  const header = async (settings) => {
    const page = await browser.newPage();
    await page.goto(`${base}?home=4&layout=computer`); await page.waitForFunction(() => window.card && card.shadowRoot.querySelector('.room'));
    await page.evaluate((settings) => {
      /* A stand-in that writes its header as Daylight does. */
      window.loadCardHelpers = async () => ({ createCardElement: () => { const e = document.createElement('div'); e.innerHTML = '<div class="header" style="--header-text-color: #000000; --header-background-base: var(--primary-color); color: var(--header-text-color)">Family</div>'; return e; } });
      card.setConfig({ type: 'custom:picturebook-card', ...home.config, date_tap: 'full', calendar_card: settings }); push(); card.go('@calendar');
    }, settings);
    await page.waitForTimeout(100);
    const got = await page.evaluate(() => { const h = card.shadowRoot.querySelector('.cards .fill').shadowRoot.querySelector('.header'), s = getComputedStyle(h); return [s.color, s.getPropertyValue('--header-background-base').trim()]; });
    await page.close(); return got;
  };
  assert.deepEqual(await header({ type: 'custom:daylight-calendar-card' }), ['rgb(255, 255, 255)', '#2F5D58']);
  assert.equal((await header({ type: 'custom:daylight-calendar-card', header_color: '#ffee00' }))[0], 'rgb(0, 0, 0)');
  assert.equal((await header({ type: 'custom:example-calendar' }))[0], 'rgb(0, 0, 0)');
});

test('the forecast page takes new forecasts, ignores late ones, and says when there is none', { skip }, async () => {
  const page = await open({ calendars: [], more: { weather_tap: 'full' } });
  await page.getByTitle('Open the forecast').click(); await page.waitForTimeout(100);
  const got = await page.evaluate(() => {
    const words = () => card.shadowRoot.querySelector('.forecast').textContent, subs = [...home.subscriptions], daily = subs.find((s) => s.message.forecast_type === 'daily');
    daily.callback({ type: 'daily', forecast: [{ datetime: new Date().toISOString(), condition: 'rainy', temperature: 31, precipitation: 2.4 }] });
    const fresh = words(); daily.callback({ type: 'daily', forecast: null }); const none = words();
    card.go(''); daily.callback({ type: 'daily', forecast: [] });
    return { fresh, none, left: home.subscriptions.size, after: card.shadowRoot.querySelector('.forecast') };
  });
  assert.match(got.fresh, /2\.4 mm.*–.*31°/); assert.match(got.none, /No forecast/); assert.equal(got.left, 0); assert.equal(got.after, null);
  await page.close();
});
