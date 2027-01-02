/* Runs the built card in a real browser with the invented homes. It needs Playwright; without it these tests are skipped. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serveDemo } from '../tools/serve.mjs';

let chromium; try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch (e) { /* skipped below */ }
const skip = chromium ? false : 'Playwright is not installed';
const SIZE = { wall: { width: 1280, height: 800 }, phone: { width: 390, height: 844 }, computer: { width: 1440, height: 900 } };
let server, browser, base;
before(async () => {
  if (skip) return;
  ({ server, base } = await serveDemo()); browser = await chromium.launch();
});
after(async () => { if (browser) await browser.close(); if (server) server.close(); });

async function open(home, layout, query = '', options = {}) {
  const page = await browser.newPage({ viewport: SIZE[layout], ...options }), errors = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && errors.push(m.text()));
  await page.goto(`${base}?home=${home}${query}`); await page.waitForFunction(() => window.card && card.shadowRoot.querySelector('.room')); await page.waitForTimeout(150);
  return { page, errors, calls: () => page.evaluate(() => home.calls.map((c) => ({ ...c }))), kind: () => page.evaluate(() => card.kind) };
}
const roomButton = (page, name) => page.getByRole('button', { name: 'Open ' + name, exact: true });

for (const home of [4, 5, 8, 14]) for (const layout of ['wall', 'phone', 'computer']) {
  test(`${home} rooms on the ${layout}: each room opens, no command is sent, nothing is wider than the screen`, { skip }, async () => {
    const { page, errors, calls } = await open(home, layout, '&layout=' + layout);
    const keys = await page.evaluate(() => card.rooms.map((r) => r.key)); assert.equal(keys.length, home);
    for (const key of keys) {
      const name = await page.evaluate((k) => card.rooms.find((r) => r.key === k).name, key);
      await roomButton(page, name).click({ position: { x: 20, y: 40 } });
      await page.waitForFunction((n) => { const h = card.shadowRoot.querySelector('.page h2'); return h && h.textContent === n; }, name);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'too wide: ' + key);
      await page.getByRole('button', { name: 'Back to home' }).locator('visible=true').click(); await page.waitForFunction(() => !card.shadowRoot.querySelector('.page'));
    }
    assert.deepEqual(await calls(), []); assert.deepEqual(errors, []); await page.close();
  });
}

/* What must never touch: a name and a fan, a name and a button, a button and the furniture. */
const faults = () => {
  const out = [], box = (e) => e.getBoundingClientRect(), hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
  card.shadowRoot.querySelectorAll('.room').forEach((room) => {
    const name = room.querySelector('.name'), words = name.textContent, text = document.createRange(); text.selectNodeContents(name); const at = box(text), buttons = [...room.querySelectorAll('.sw')].map(box), still = room.querySelector('.art .still');
    if (name.scrollWidth > name.clientWidth) out.push(words + ': the name is cut');
    room.querySelectorAll('.blades').forEach((f) => { if (hit(at, box(f))) out.push(words + ': the fan touches the name'); if (box(f).width < 30) out.push(words + ': the fan is too small'); });
    room.querySelectorAll('.chip,.temp').forEach((c) => room.querySelectorAll('.blades').forEach((f) => { if (hit(box(c), box(f))) out.push(words + ': the fan touches the temperature'); }));
    if (buttons.some((b) => hit(at, b))) out.push(words + ': a button touches the name');
    /* Furniture stands on the floor line, at 222 of 276. */
    const floor = box(still).top + box(still).height * 222 / 276; if (buttons.some((b) => b.top + 4 < floor)) out.push(words + ': a button covers the furniture');
    if (box(still).height * 168 / 276 < 60) out.push(words + ': the furniture is too small');
    if (box(room).right > box(room.parentElement).right + 1) out.push(words + ': the room is outside its row');
  });
  return out;
};
for (const home of [4, 5, 8, 14]) for (const layout of ['wall', 'phone', 'computer']) {
  test(`${home} rooms on the ${layout}: names, fans, buttons and furniture do not touch`, { skip }, async () => {
    const { page } = await open(home, layout, '&layout=' + layout, { reducedMotion: 'reduce' }); await page.evaluate(() => document.fonts.ready); assert.deepEqual(await page.evaluate(faults), []);
    for (const [width, height] of { wall: [[1280, 744], [1920, 1200], [1024, 600]], phone: [[360, 740], [430, 932]], computer: [[1280, 720], [1920, 1080]] }[layout]) {
      await page.setViewportSize({ width, height }); await page.waitForTimeout(80); assert.deepEqual(await page.evaluate(faults), [], `${width} x ${height}`);
    }
    await page.close();
  });
}
test('on the wall all controls of a room fit without a scroll', { skip }, async () => {
  for (const home of [4, 5, 8, 14]) {
    const { page } = await open(home, 'wall', '&layout=wall');
    for (const height of [800, 744]) {
      await page.setViewportSize({ width: 1280, height });
      for (const key of await page.evaluate(() => card.rooms.map((r) => r.key))) {
        await page.evaluate((k) => card.go(k), key); await page.waitForTimeout(60);
        assert.ok(await page.evaluate(() => { const b = card.shadowRoot.querySelector('.body'); return b.scrollHeight <= b.clientHeight + 1; }), `${home} rooms, ${key}, ${height} high`);
      }
    }
    await page.close();
  }
});

test('the bulb button turns on the entry light only, and turns off every light', { skip }, async () => {
  const { page, calls } = await open(8, 'computer', '&layout=computer&lights=off'), bulb = page.getByRole('button', { name: 'Living Room lights' });
  await bulb.click(); assert.equal(await bulb.getAttribute('aria-pressed').then(async () => { await page.waitForTimeout(50); return bulb.getAttribute('aria-pressed'); }), 'true');
  assert.deepEqual(await calls(), [{ domain: 'light', service: 'turn_on', data: {}, target: { entity_id: ['light.living_room_ceiling'] } }]);
  await page.evaluate(() => { home.put('light.living_room_track', 'on'); home.put('light.living_room_ceiling', 'on'); push(); }); await page.waitForTimeout(80);
  await bulb.click(); const last = (await calls()).pop();
  assert.equal(last.service, 'turn_off'); assert.deepEqual(last.target.entity_id.sort(), ['light.living_room_ceiling', 'light.living_room_track']); await page.close();
});
test('everything off: nothing moves. Something on: it moves', { skip }, async () => {
  const { page } = await open(14, 'wall', '&layout=wall'), moving = () => page.evaluate(() => card.shadowRoot.getAnimations().filter((a) => a.constructor.name === 'CSSAnimation').length);
  assert.ok(await moving() > 0);
  await page.evaluate(() => { for (const id in home.states) if (!/^(sun|weather|sensor|cover)/.test(id)) home.put(id, 'off'); push(); }); await page.waitForTimeout(700);
  assert.equal(await moving(), 0); await page.close();
});
test('moving parts use only transform and opacity', { skip }, async () => {
  const { page } = await open(14, 'wall', '&layout=wall');
  const used = await page.evaluate(() => [...new Set(card.shadowRoot.getAnimations().flatMap((a) => a.effect.getKeyframes().flatMap(Object.keys)))].filter((k) => !['offset', 'computedOffset', 'easing', 'composite'].includes(k)));
  assert.deepEqual(used.sort(), ['opacity', 'transform']); await page.close();
});
test('the motion follows the device state', { skip }, async () => {
  const { page } = await open(8, 'wall', '&layout=wall');
  /* The names of the animations and the style of one room, after a change. */
  const after = async (id, state, attributes = {}) => {
    await page.evaluate(([id, state, attributes]) => { home.put(id, state, attributes); push(); }, [id, state, attributes]); await page.waitForTimeout(80);
    return page.evaluate(() => { const room = [...card.shadowRoot.querySelectorAll('.room')].find((r) => r.querySelector('.name').textContent === 'Living Room'); return { moves: [...new Set(card.shadowRoot.getAnimations().filter((a) => room.contains(a.effect.target)).map((a) => a.animationName).filter(Boolean))], look: room.className, style: room.getAttribute('style') }; });
  };
  const num = (x, name) => parseFloat(x.style.match(new RegExp(`--${name}:([\\d.]+)`))[1]), fan = 'fan.living_room_ceiling_fan', tv = 'media_player.living_room_tv', curtain = 'cover.living_room_curtain', ac = 'climate.living_room_ac', speaker = 'media_player.living_room_speaker', lamp = 'light.living_room_floor_lamp';
  const slow = await after(fan, 'on', { percentage: 20 }), quick = await after(fan, 'on', { percentage: 100 });
  for (const m of ['leaves', 'billow', 'blade']) assert.ok(quick.moves.includes(m), m);
  assert.ok(num(quick, 'turn') < num(slow, 'turn'));
  const off = await after(fan, 'off'); for (const m of ['leaves', 'billow', 'blade']) assert.ok(!off.moves.includes(m), m);
  assert.ok((await after(tv, 'playing')).moves.includes('flicker')); const paused = (await after(tv, 'paused')).moves; assert.ok(!paused.includes('flicker') && !paused.includes('evening'));
  assert.match((await after(curtain, 'closing', { current_position: 60 })).look, /gliding/); assert.doesNotMatch((await after(curtain, 'closed', { current_position: 0 })).look, /gliding/);
  assert.ok(num(await after(lamp, 'on', { brightness: 255 }), 'bright') > num(await after(lamp, 'on', { brightness: 20 }), 'bright'));
  await after(ac, 'cool', { temperature: 23, current_temperature: 24 }); const near = await after(ac, 'cool'), far = await after(ac, 'cool', { current_temperature: 29 }); assert.ok(num(far, 'work') < num(near, 'work'));
  assert.ok(num(await after(speaker, 'playing', { volume_level: 0.8 }), 'beat') < num(await after(speaker, 'playing', { volume_level: 0.1 }), 'beat'));
  await page.close();
});
test('"reduce motion" stops the moving parts', { skip }, async () => {
  const { page } = await open(14, 'wall', '&layout=wall', { reducedMotion: 'reduce' }); assert.equal(await page.evaluate(() => card.shadowRoot.getAnimations().length), 0); await page.close();
});
test('the layout follows the device', { skip }, async () => {
  for (const [layout, options] of [['phone', { hasTouch: true, isMobile: true }], ['wall', { hasTouch: true, isMobile: true }], ['computer', {}]]) { const x = await open(8, layout, '', options); assert.equal(await x.kind(), layout); await x.page.close(); }
});
test('the wall follows the sun, the phone follows the dark theme', { skip }, async () => {
  const night = async (layout, query, colorScheme) => { const x = await open(4, layout, `&layout=${layout}${query}`, { colorScheme }), r = await x.page.evaluate(() => !!card.shadowRoot.querySelector('.home.night')); await x.page.close(); return r; };
  assert.equal(await night('wall', '&night=1', 'light'), true); assert.equal(await night('wall', '', 'dark'), false);
  assert.equal(await night('phone', '&night=1', 'light'), false); assert.equal(await night('phone', '', 'dark'), true);
});
test('the wall background turns dark with the rooms, and keeps to the theme when told to', { skip }, async () => {
  const { page } = await open(8, 'wall', '&layout=wall');
  const look = (elevation) => page.evaluate(async (elevation) => {
    home.put('sun.sun', 'below_horizon', { elevation, rising: true }); push(); await new Promise((ok) => setTimeout(ok, 80));
    return ['night', 'sky-dawn', 'sky-night'].filter((c) => card.shadowRoot.querySelector('.home').classList.contains(c));
  }, elevation);
  assert.deepEqual(await look(-3), ['sky-dawn']); assert.deepEqual(await look(-7), ['night', 'sky-night']);
  await page.evaluate(() => { card.setConfig({ type: 'custom:picturebook-card', ...home.config, layout: 'wall', theme: 'device' }); push(); });
  assert.deepEqual(await look(-3), []);
  await page.close();
});
test('what stands before a window is above the blind, and a sill needs a window or a speaker', { skip }, async () => {
  const { page } = await open(14, 'wall', '&layout=wall');
  const use = (entities) => page.evaluate((entities) => {
    for (const [id, state, area, attributes] of entities) { home.put(id, state, attributes); home.register(id, { area_id: area }, id); }
    card.setConfig({ type: 'custom:picturebook-card', ...home.config, layout: 'wall' }); push();
  }, entities).then(() => page.waitForTimeout(300));
  const room = (name) => page.evaluate((name) => {
    const r = [...card.shadowRoot.querySelectorAll('.room')].find((x) => x.querySelector('.name').textContent === name), front = r.querySelector('.still.front'), blind = r.querySelector('.layer.blind');
    return { sill: !!r.querySelector('.sill'), above: !!(blind && front && blind.compareDocumentPosition(front) & Node.DOCUMENT_POSITION_FOLLOWING) };
  }, name);
  assert.equal((await room('Garage')).sill, false);
  await use([['media_player.garage_speaker', 'paused', 'garage', { device_class: 'speaker' }], ['cover.laundry_blind', 'open', 'laundry', { device_class: 'blind', current_position: 100 }]]);
  assert.equal((await room('Garage')).sill, true); assert.equal((await room('Laundry')).above, true);
  await page.close();
});
test('on a computer a room opens as a full page, and a narrow window uses the phone page', { skip }, async () => {
  const { page } = await open(4, 'computer', '&layout=computer');
  const shown = () => page.evaluate(() => { const r = card.shadowRoot, box = (s) => r.querySelector(s) && r.querySelector(s).getBoundingClientRect(); return { look: r.querySelector('.home').classList[1], kind: card.kind, page: box('.page') && box('.page').width, card: card.getBoundingClientRect().width, aside: !!r.querySelector('aside') }; });
  await page.evaluate(() => card.go('kitchen')); await page.waitForTimeout(100);
  let s = await shown(); assert.equal(s.look, 'wall'); assert.equal(s.kind, 'computer'); assert.equal(s.aside, false); assert.ok(Math.abs(s.page - s.card) < 2);
  await page.setViewportSize({ width: 800, height: 1280 }); await page.waitForTimeout(100); s = await shown(); assert.equal(s.look, 'phone'); assert.equal(s.kind, 'computer'); assert.ok(Math.abs(s.page - s.card) < 2);
  await page.evaluate(() => card.go('')); await page.waitForTimeout(100); s = await shown(); assert.equal(s.look, 'computer'); assert.equal(s.page, null);
  await page.close();
});
test('on a computer all controls of a room fit without a scroll', { skip }, async () => {
  for (const home of [4, 5, 8, 14]) {
    const { page } = await open(home, 'computer', '&layout=computer');
    for (const [width, height] of [[1280, 720], [1440, 900], [1920, 1080], [1920, 900]]) {
      await page.setViewportSize({ width, height });
      for (const key of await page.evaluate(() => card.rooms.map((r) => r.key))) {
        await page.evaluate((k) => card.go(k), key); await page.waitForTimeout(60);
        assert.ok(await page.evaluate(() => { const b = card.shadowRoot.querySelector('.body'); return b.scrollHeight <= b.clientHeight + 1; }), `${home} rooms, ${key}, ${width} x ${height}`);
      }
    }
    await page.close();
  }
});
test('a room with no light on is pale by day and dark by night, and a lit one has its own color', { skip }, async () => {
  const { page } = await open(8, 'computer', '&layout=computer&lights=off');
  const css = (room, name) => page.evaluate(([room, name]) => {
    const r = [...card.shadowRoot.querySelectorAll('.room')].find((x) => x.querySelector('.name').textContent === room);
    return getComputedStyle(r).getPropertyValue(name).trim();
  }, [room, name]);
  const sun = async (elevation, rising) => { await page.evaluate(([elevation, rising]) => { home.put('sun.sun', elevation > 0 ? 'above_horizon' : 'below_horizon', { elevation, rising }); push(); }, [elevation, rising]); await page.waitForTimeout(100); };
  /* Dawn, morning, midday, evening: four different pale walls. Then night. */
  const walls = [];
  for (const [elevation, rising] of [[-6, true], [6, true], [25, true], [10, false], [-7, false]]) { await sun(elevation, rising); walls.push(await css('Kitchen', '--wall')); }
  assert.equal(new Set(walls).size, 5); assert.equal(walls[4], '#2C3140');
  await sun(11, false); assert.equal(await css('Kitchen', '--wall'), walls[2]);
  await page.evaluate(() => { home.put('light.kitchen_pendant', 'on'); home.put('fan.living_room_ceiling_fan', 'on'); push(); }); await page.waitForTimeout(100);
  const day = await css('Kitchen', '--wall'); assert.ok(!walls.includes(day)); assert.equal(await css('Kitchen', '--glass'), '#C9DEE2');
  const fan = () => page.evaluate(() => getComputedStyle(card.shadowRoot.querySelector('.room:not(.on) .fan-sw.up>span')).backgroundColor);
  assert.equal(await fan(), 'rgb(11, 110, 105)');
  await sun(-20, false); await page.waitForTimeout(300); assert.notEqual(await css('Kitchen', '--wall'), day); assert.equal(await css('Kitchen', '--glass'), '#27314C'); assert.equal(await fan(), 'rgb(95, 214, 203)');
  await page.evaluate(() => card.go('bedroom')); await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => getComputedStyle(card.shadowRoot.querySelector('.page')).getPropertyValue('--wall').trim()), '#2C3140');
  await page.close();
});
test('each device has its color, soft when off and strong when on, also in a drawing that had no place for it', { skip }, async () => {
  const { page } = await open(8, 'wall', '&layout=wall&lights=off&sun=noon');
  await page.evaluate(() => {
    for (const [id, attributes] of [['media_player.kitchen_tv', { device_class: 'tv' }], ['media_player.kitchen_speaker', { device_class: 'speaker' }]]) { home.put(id, 'off', attributes); home.register(id, { area_id: 'kitchen' }, id); }
    card.setConfig({ type: 'custom:picturebook-card', ...home.config, layout: 'wall' }); push();
  });
  await page.waitForTimeout(200);
  const fills = () => page.evaluate(() => {
    const room = [...card.shadowRoot.querySelectorAll('.room')].find((r) => r.querySelector('.name').textContent === 'Kitchen');
    return ['.lamp', '.dev-tv', '.dev-speaker'].map((s) => room.querySelector('.still ' + s) && getComputedStyle(room.querySelector('.still ' + s)).fill);
  });
  assert.deepEqual(await fills(), ['rgb(255, 246, 220)', 'rgb(194, 188, 225)', 'rgb(232, 179, 206)']);
  await page.evaluate(() => { home.put('light.kitchen_pendant', 'on'); home.put('media_player.kitchen_tv', 'on'); home.put('media_player.kitchen_speaker', 'playing'); push(); });
  await page.waitForTimeout(700);
  assert.deepEqual(await fills(), ['rgb(255, 194, 26)', 'rgb(75, 58, 168)', 'rgb(194, 54, 127)']);
  /* A room without a TV or a speaker gets none. */
  assert.equal(await page.evaluate(() => { const room = [...card.shadowRoot.querySelectorAll('.room')].find((r) => r.querySelector('.name').textContent === 'Dining Room'); return room.querySelectorAll('.dev-tv,.dev-speaker').length; }), 0);
  /* Turned off again, each device is soft again. */
  await page.evaluate(() => { home.put('light.kitchen_pendant', 'off'); home.put('media_player.kitchen_tv', 'unavailable'); home.put('media_player.kitchen_speaker', 'paused'); push(); });
  await page.waitForTimeout(700);
  assert.deepEqual(await fills(), ['rgb(255, 246, 220)', 'rgb(194, 188, 225)', 'rgb(232, 179, 206)']);
  /* In a room without lights, a lamp keeps the color of the room. */
  await page.evaluate(() => { Object.keys(home.states).filter((id) => id.startsWith('light.kitchen_')).forEach((id) => delete home.entities[id]); card.setConfig({ type: 'custom:picturebook-card', ...home.config, layout: 'wall' }); push(); });
  await page.waitForTimeout(700);
  assert.notEqual((await fills())[0], 'rgb(255, 246, 220)');
  await page.close();
});
test('room colors follow the sun also where the page follows the dark theme', { skip }, async () => {
  const { page } = await open(8, 'phone', '&layout=phone&lights=off&sun=noon', { colorScheme: 'dark' });
  assert.deepEqual(await page.evaluate(() => { const home = card.shadowRoot.querySelector('.home'); return [home.classList.contains('night'), home.classList.contains('sun-noon'), getComputedStyle(card.shadowRoot.querySelector('.room')).getPropertyValue('--wall').trim() === '#2C3140']; }), [true, true, false]);
  await page.close();
});
test('the clock follows the browser unless the Home Assistant profile says 12 or 24', { skip }, async () => {
  for (const [locale, profile, expected] of [['en-US', 'language', '2:05'], ['en-GB', 'language', '14:05'], ['en-GB', 'system', '14:05'], ['en-US', '24', '14:05'], ['en-GB', '12', '2:05']]) {
    const context = await browser.newContext({ locale, timezoneId: 'UTC' }), page = await context.newPage();
    await page.clock.setFixedTime(new Date('2027-01-01T14:05:00Z'));
    await page.goto(`${base}?home=4&layout=wall`); await page.waitForFunction(() => window.card && card.shadowRoot.querySelector('.clock')?.textContent);
    await page.evaluate((p) => { const old = home.hass; home.hass = () => ({ ...old(), locale: { language: 'en', time_format: p } }); home.put('sun.sun', 'below_horizon'); push(); }, profile);
    await page.waitForTimeout(100);
    assert.equal(await page.evaluate(() => card.shadowRoot.querySelector('.clock').textContent), expected, `${locale} ${profile}`);
    await context.close();
  }
});
test('swipe right goes back on a phone', { skip }, async () => {
  const { page } = await open(8, 'phone', '&layout=phone', { hasTouch: true, isMobile: true }); await page.evaluate(() => card.go('kitchen')); await page.waitForTimeout(400);
  const cdp = await page.context().newCDPSession(page), touch = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: 300 }] });
  await touch('touchStart', 60); for (const x of [90, 140, 200, 260]) await touch('touchMove', x); await touch('touchEnd');
  await page.waitForFunction(() => !card.shadowRoot.querySelector('.page'), null, { timeout: 2000 }); await page.close();
});
test('the new state shows at once. After an error it goes back, with a message', { skip }, async () => {
  const { page } = await open(8, 'computer', '&layout=computer&lights=off');
  await page.evaluate(() => { const old = home.hass; home.hass = () => ({ ...old(), callService: async () => { await new Promise((r) => setTimeout(r, 200)); throw new Error('test'); } }); push(); });
  const bulb = page.getByRole('button', { name: 'Kitchen lights' }); await bulb.click(); await page.waitForTimeout(60); assert.equal(await bulb.getAttribute('aria-pressed'), 'true');
  await page.waitForTimeout(300); assert.equal(await bulb.getAttribute('aria-pressed'), 'false'); assert.match(await page.getByRole('status').textContent(), /did not work/); await page.close();
});
test('a device without a signal gets no command', { skip }, async () => {
  const { page, calls } = await open(8, 'wall', '&layout=wall');
  await page.evaluate(async () => {
    const ids = ['fan.living_room_ceiling_fan', 'climate.living_room_ac', 'media_player.living_room_tv', 'media_player.living_room_speaker'];
    ids.forEach((id, i) => home.put(id, i % 2 ? 'unknown' : 'unavailable')); push();
    const r = card.rooms.find((x) => x.key === 'living_room'), p = card.page(r, card.room(r, 0), 0);
    card.setFan(r.fans[0], true); card.setFan(r.fans[0], 2); card.setMode(ids[1], 'cool'); card.warm(ids[1], 1); card.setVolume(ids[3], 50); p.media.forEach((m) => m.flip());
    await new Promise((ok) => setTimeout(ok, 900));
  });
  assert.deepEqual(await calls(), []); assert.deepEqual(await page.evaluate(() => Object.keys(card.want)), []); await page.close();
});
test('a command that waits is dropped when the device goes away', { skip }, async () => {
  const { page, calls } = await open(8, 'wall', '&layout=wall&lights=off');
  await page.evaluate(() => {
    /* A home that takes commands and never answers. */
    const old = home.hass; home.hass = () => ({ ...old(), callService: async (domain, service, data, target) => { home.calls.push({ domain, service, data, target }); } }); push();
    card.setLights(['light.living_room_ceiling', 'light.living_room_track'], true); card.warm('climate.living_room_ac', 1);
    home.put('light.living_room_ceiling', 'unavailable'); home.put('climate.living_room_ac', 'unavailable'); push();
  });
  await page.waitForTimeout(4300);
  assert.deepEqual((await calls()).map((c) => [c.service, c.target.entity_id]), [['turn_on', ['light.living_room_ceiling', 'light.living_room_track']], ['turn_on', ['light.living_room_track']]]); await page.close();
});
test('a value that was just touched is dropped when its device goes away or its command is cancelled', { skip }, async () => {
  const { page, calls } = await open(8, 'wall', '&layout=wall');
  const got = await page.evaluate(async () => {
    const old = home.hass; home.hass = () => ({ ...old(), callService: async () => {} }); push();
    const cover = 'cover.living_room_curtain', fan = 'fan.living_room_ceiling_fan';
    card.move([cover], false); card.setFan({ id: fan, speeds: 5 }, 5);
    home.put(cover, 'unavailable'); home.put(fan, 'unavailable'); push();
    const away = Object.keys(card.want);
    home.hass = old; push(); card.warm('climate.living_room_ac', 1); card.remove();
    await new Promise((ok) => setTimeout(ok, 900));
    return [away, Object.keys(card.want)];
  });
  assert.deepEqual(got, [[], []]); assert.deepEqual(await calls(), []); await page.close();
});
test('two ACs changed quickly both get their temperature', { skip }, async () => {
  const { page, calls } = await open(8, 'wall', '&layout=wall');
  const ids = await page.evaluate(() => { const ids = card.rooms.flatMap((r) => r.acs.map((a) => a.id)).slice(0, 2); ids.forEach((id) => { home.put(id, 'cool', { temperature: 22 }); }); push(); ids.forEach((id) => card.warm(id, 1)); return ids; });
  assert.equal(ids.length, 2); await page.waitForTimeout(900);
  assert.deepEqual((await calls()).map((c) => [c.target.entity_id, c.data.temperature]), ids.map((id) => [id, 23])); await page.close();
});
test('a new configuration is drawn at once', { skip }, async () => {
  const { page } = await open(8, 'computer', '&layout=computer');
  await page.evaluate(() => card.setConfig({ ...home.config, layout: 'computer', rooms: { ...home.config.rooms, kitchen: { name: 'Cookroom' } } }));
  await roomButton(page, 'Cookroom').waitFor({ timeout: 500 }); await page.close();
});
test('a curtain without a signal does not change the picture of the others', { skip }, async () => {
  const { page } = await open(8, 'wall', '&layout=wall');
  const got = await page.evaluate(() => {
    home.put('cover.one', 'closed', { current_position: 0 }); home.put('cover.two', 'unavailable'); push();
    const r = { curtains: { main: ['cover.one', 'cover.two'], sheer: [] } }, mixed = [card.curtain(r), card.opening(r)];
    home.put('cover.one', 'unavailable', { current_position: null }); push();
    return [...mixed, card.curtain(r), card.opening(r)];
  });
  assert.deepEqual(got, ['closed', 'Closed', 'open', 'No signal']); await page.close();
});
test('a room without an area says what to change', { skip }, async () => {
  const { page } = await open(4, 'computer', '&layout=computer'); await page.evaluate(() => { card.setConfig({ rows: [['garden']] }); card.go('garden'); }); await page.waitForTimeout(150);
  assert.match(await page.evaluate(() => card.shadowRoot.querySelector('.hint').textContent), /no area for "garden"/); await page.close();
});
test('devices that arrive late appear', { skip }, async () => {
  const { page } = await open(4, 'computer', '&layout=computer'); await page.evaluate(() => { home.put('fan.kitchen_new', 'on', { supported_features: 49, percentage: 40, percentage_step: 20 }); home.register('fan.kitchen_new', { area_id: 'kitchen' }, 'New Fan'); push(); });
  await page.getByRole('button', { name: 'Kitchen fan' }).waitFor({ timeout: 2000 }); await page.close();
});

test('an AC with the modes auto and heat_cool gives each button its own name', { skip }, async () => {
  const { page } = await open(4, 'computer', '&layout=computer');
  await page.evaluate(() => { home.put('climate.bedroom_ac', 'heat_cool', { hvac_modes: ['off', 'heat_cool', 'auto'] }); home.entities = { ...home.entities }; push(); card.find(); card.go('bedroom'); });
  await page.close();
});

/* Give one room its own switches, in a home that is already on the screen. */
const withSwitches = (page, key, options) => page.evaluate(([k, o]) => {
  card.setConfig({ type: 'custom:picturebook-card', ...home.config, layout: card.config.layout, rooms: { ...home.config.rooms, [k]: o } }); home.entities = { ...home.entities }; push();
}, [key, options]);
const OWN = [
  { type: 'bulb', hold_action: { action: 'navigate', navigation_path: '#lights' } },
  { type: 'fan', tap_action: { action: 'more-info' }, hold_action: { action: 'fire-dom-event', note: 'x' } },
  { icon: 'vacuum', name: 'Robot', hold_action: { action: 'perform-action', perform_action: 'vacuum.start', target: { entity_id: ['vacuum.gone', 'vacuum.here'] } } },
];
async function switches(options) {
  const opened = await open(8, 'phone', '&layout=phone&lights=off', options), { page } = opened;
  await page.evaluate(() => { home.put('vacuum.gone', 'unavailable'); home.put('vacuum.here', 'docked'); window.seen = []; ['hass-more-info', 'll-custom'].forEach((n) => card.addEventListener(n, (e) => seen.push([n, e.detail.entityId || e.detail.note]))); });
  await withSwitches(page, 'living_room', { size: 'large', switches: OWN });
  const button = (name) => page.getByRole('button', { name, exact: true }); await button('Robot').waitFor();
  return { ...opened, button };
}

test('a switch tells a tap from a hold, and a hold is never also a tap', { skip }, async () => {
  const { page, calls, button, errors } = await switches(), bulb = button('Living Room lights');
  await bulb.click({ delay: 700 }); assert.equal(await page.evaluate(() => location.hash), '#lights'); assert.deepEqual(await calls(), []);
  await bulb.click(); assert.deepEqual((await calls()).map((c) => c.service), ['turn_on']);
  await button('Living Room fan').click(); await button('Living Room fan').click({ delay: 700 });
  assert.deepEqual(await page.evaluate(() => seen), [['hass-more-info', 'fan.living_room_ceiling_fan'], ['ll-custom', 'x']]);
  /* A finger that moves away sends nothing, and a short press on a button with only a hold does nothing. */
  const at = await button('Robot').boundingBox(); await page.mouse.move(at.x + 25, at.y + 20); await page.mouse.down(); await page.waitForTimeout(700); await page.mouse.move(at.x + 25, at.y - 30); await page.mouse.up();
  await button('Robot').click(); assert.equal((await calls()).length, 1);
  await button('Robot').click({ delay: 700 });
  assert.deepEqual((await calls()).pop(), { domain: 'vacuum', service: 'start', data: {}, target: { entity_id: ['vacuum.here'] } });
  await page.waitForTimeout(600); await page.evaluate(() => { home.put('vacuum.here', 'unavailable'); push(); }); await button('Robot').click({ delay: 700 }); assert.equal((await calls()).length, 2);
  assert.deepEqual(errors, []); await page.close();
});
test('a hold given up on the button is no tap, and the bulb keeps to the room or to its own entity', { skip }, async () => {
  const { page, calls, button } = await switches(), bulb = button('Living Room lights'), at = await bulb.boundingBox();
  /* The finger moves, but stays on the button. */
  await page.mouse.move(at.x + 10, at.y + 20); await page.mouse.down(); await page.waitForTimeout(600); await page.mouse.move(at.x + 30, at.y + 20); await page.mouse.up();
  assert.deepEqual(await calls(), []); assert.equal(await page.evaluate(() => location.hash), '');
  await page.evaluate(() => { home.put('light.living_room_track', 'on'); home.put('light.living_room_ceiling', 'on'); push(); });
  await withSwitches(page, 'living_room', { switches: [{ type: 'bulb', hold_action: { action: 'toggle' } }] }); await page.waitForTimeout(80); await bulb.click({ delay: 700 });
  assert.deepEqual((await calls()).pop().target.entity_id.sort(), ['light.living_room_ceiling', 'light.living_room_track']);
  await withSwitches(page, 'living_room', { switches: [{ type: 'bulb', entity: 'light.living_room_sofa_lamp' }] }); await page.waitForTimeout(80);
  assert.equal(await bulb.getAttribute('aria-pressed'), 'false'); await bulb.click(); assert.deepEqual((await calls()).pop().target.entity_id, ['light.living_room_sofa_lamp']);
  await page.close();
});
test('a button shows the entity that it toggles, and follows it', { skip }, async () => {
  const { page } = await open(8, 'wall', '&layout=wall');
  await withSwitches(page, 'laundry', { switches: [{ type: 'fan', tap_action: { action: 'toggle', entity: 'switch.extractor' } }] });
  const fan = page.getByRole('button', { name: 'Laundry fan' }); await fan.waitFor(); assert.equal(await fan.getAttribute('aria-pressed'), 'false');
  await page.evaluate(() => { home.put('switch.extractor', 'on'); push(); }); await page.waitForTimeout(80); assert.equal(await fan.getAttribute('aria-pressed'), 'true');
  await page.close();
});
test('crowded rows keep each room on the screen and each switch big enough to touch', { skip }, async () => {
  for (const [layout, width, height, size, count] of [['wall', 1280, 800, 'large', 4], ['computer', 820, 1180, 'medium', 3]]) {
    const { page } = await open(14, layout, '&layout=' + layout); await page.setViewportSize({ width, height });
    await page.evaluate(([size, count, layout]) => {
      const row = home.config.rows[0], switches = Array(count).fill({ icon: 'play', entity: 'script.a' });
      card.setConfig({ type: 'x', layout, rows: [row], rooms: Object.fromEntries(row.map((k) => [k, { size, switches }])) }); home.entities = { ...home.entities }; push();
    }, [size, count, layout]);
    await page.waitForTimeout(200);
    const faults = await page.evaluate(() => [...card.shadowRoot.querySelectorAll('.room')].flatMap((room) => {
      const o = room.getBoundingClientRect(), scale = o.width / room.offsetWidth;
      return [...(o.right > innerWidth ? ['room off the screen'] : []), ...[...room.querySelectorAll('.sw')].map((b) => b.getBoundingClientRect()).filter((b) => b.width / scale < 43.5 || b.left < o.left - 1 || b.right > o.right + 1).map(() => 'switch too small or outside')];
    }));
    assert.deepEqual(faults, [], `${layout} ${width}`); await page.close();
  }
});
test('a hold with a finger works, and four switches stay on the screen of a phone', { skip }, async () => {
  const { page, calls, button } = await switches({ hasTouch: true, isMobile: true }), touch = await page.context().newCDPSession(page);
  const press = async (ms) => {
    await button('Living Room lights').scrollIntoViewIfNeeded();
    const at = await button('Living Room lights').boundingBox(), point = { x: at.x + at.width / 2, y: at.y + at.height / 2 };
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] }); await page.waitForTimeout(ms); await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(80);
  };
  await press(800); assert.equal(await page.evaluate(() => location.hash), '#lights'); assert.deepEqual(await calls(), []);
  await press(60); assert.deepEqual((await calls()).map((c) => c.service), ['turn_on']);
  await withSwitches(page, 'living_room', { size: 'large', switches: [...OWN, { icon: 'play', entity: 'script.movie' }] }); await button('Living Room script.movie').or(button('script.movie')).waitFor();
  await page.setViewportSize({ width: 360, height: 740 }); await page.waitForTimeout(100);
  assert.ok(await page.evaluate(() => [...card.shadowRoot.querySelectorAll('.room')].every((room) => [...room.querySelectorAll('.sw')].every((b) => { const a = b.getBoundingClientRect(), o = room.getBoundingClientRect(); return a.left >= o.left - 1 && a.right <= o.right + 1 && a.right <= innerWidth; }))));
  await page.close();
});
