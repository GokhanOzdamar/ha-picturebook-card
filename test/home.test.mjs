import test from 'node:test';
import assert from 'node:assert/strict';
import { readConfig, findRooms, giveColors, guessPicture, PICTURES } from '../src/home.js';
import { COLORS } from '../src/colors.js';
import { sunStep } from '../src/time.js';
import { HOMES } from '../demo/homes.js';
import { fakeHome } from '../demo/fake-ha.js';

const names = Object.keys(COLORS), read = (c) => readConfig(c, names);
const rooms = (size, change) => { const h = fakeHome(size); if (change) change(h); return Object.fromEntries(findRooms(h.hass(), read(h.config)).map((r) => [r.key, r])); };

test('the step of the day comes from the height of the sun, and from the theme without one', () => {
  const at = (elevation, rising) => sunStep({ state: elevation > 0 ? 'above_horizon' : 'below_horizon', attributes: { elevation, rising } }, false);
  assert.deepEqual([-6.1, -6, 5.9, 6, 24.9, 25].map((e) => at(e, true)), ['night', 'dawn', 'dawn', 'morning', 'morning', 'noon']);
  assert.deepEqual([10.1, 10, -6, -6.1].map((e) => at(e, false)), ['noon', 'evening', 'evening', 'night']);
  for (const sun of [undefined, { state: 'unavailable', attributes: {} }, { state: 'unknown', attributes: {} }]) assert.deepEqual([sunStep(sun, true), sunStep(sun, false)], ['night', 'noon']);
  assert.equal(sunStep({ state: 'below_horizon', attributes: {} }, false), 'night');
});

test('each invented home has its number of rooms, and each room finds its area', () => {
  for (const size of Object.keys(HOMES)) { const r = Object.values(rooms(size)); assert.equal(r.length, +size); assert.ok(r.every((x) => x.area && x.lights.length)); }
});
test('a room finds each kind of device, by entity, by device and by parent device', () => {
  const r = rooms(8).living_room;
  assert.deepEqual([r.lights.length, r.fans.length, r.acs.length, r.tvs.length, r.speakers.length], [5, 1, 1, 1, 1]);
  assert.deepEqual(r.curtains, { main: ['cover.living_room_curtain'], sheer: ['cover.living_room_sheer'] });
  assert.equal(r.temperature, 'sensor.living_room_temperature');
});
test('an entity area wins over the device area', () => {
  const r = rooms(4, (h) => { h.entities['light.kitchen_counter_strip'].area_id = 'bathroom'; });
  assert.equal(r.kitchen.lights.length, 1); assert.equal(r.bathroom.lights.length, 3);
});
test('a room can say that it has no window, with true or false only', () => {
  const h = fakeHome(8), of = (window) => read({ ...h.config, rooms: { ...h.config.rooms, dining: { window } } }).rooms.find((r) => r.key === 'dining');
  assert.equal(of(false).noWindow, true); assert.equal(of(true).noWindow, false); assert.throws(() => of('no'), /"window" for room "dining"/);
});
test('a garage door is never a curtain', () => { const r = rooms(14).garage; assert.equal(r.curtains, null); assert.deepEqual(r.blinds, []); });
test('a blind, shade or shutter is a roller blind, and a curtain stays a curtain', () => {
  const r = rooms(8, (h) => { h.put('cover.laundry_screen', 'open', { device_class: 'shutter' }); h.register('cover.laundry_screen', { area_id: 'laundry' }, 'Screen'); });
  assert.deepEqual(r.bedroom.curtains, { main: ['cover.bedroom_curtain'], sheer: [] }); assert.deepEqual(r.bedroom.blinds, ['cover.bedroom_shade']);
  assert.deepEqual(r.laundry.blinds, ['cover.laundry_screen']); assert.equal(r.laundry.curtains, null); assert.equal(r.dining.curtains, null);
});
test('hidden, settings and copied entities stay out', () => {
  const r = rooms(4, (h) => {
    h.entities['light.kitchen_pendant'].hidden = true; h.entities['light.bathroom_mirror'].entity_category = 'config';
    h.put('light.bedroom_all', 'off', { entity_id: ['light.bedroom_ceiling', 'light.bedroom_left_lamp'] }); h.register('light.bedroom_all', { area_id: 'bedroom' }, 'All');
  });
  assert.equal(r.kitchen.lights.length, 1); assert.equal(r.bathroom.lights.length, 1); assert.equal(r.bedroom.lights.length, 3);
});
test('the entry light comes from the YAML, or from the name', () => {
  assert.deepEqual(rooms(8).bedroom.entry, ['light.bedroom_ceiling']);
  const h = fakeHome(8), c = { ...h.config, rooms: { ...h.config.rooms, bedroom: { entry: ['light.bedroom_left_lamp', 'light.bedroom_right_lamp'] } } };
  assert.equal(findRooms(h.hass(), read(c)).find((r) => r.key === 'bedroom').entry.length, 2);
});
test('the area name is not repeated, also with an old Home Assistant', () => {
  const h = fakeHome(4), hass = h.hass(); delete hass.formatEntityName;
  assert.deepEqual(findRooms(hass, read(h.config))[1].lights.map((l) => l.name), ['Counter Strip', 'Pendant']);
});
test('pictures are guessed from the room name', () => {
  const want = { guest_bathroom: 'bathroom', kids_bedroom: 'kids', office: 'study', balcony: 'garden', master_bedroom: 'bedroom', lounge: 'living', attic: 'storage', sunroom: undefined,
    den: 'living', family_room: 'living', great_room: 'living', rumpus_room: 'kids', playroom: 'kids', backyard: 'garden', back_yard: 'garden', courtyard: 'garden', alfresco: 'garden', deck: 'garden', mudroom: 'hall', hallway: 'hall', upstairs_hallway: 'hall', landing: 'stairs', staircase: 'stairs',
    utility_room: 'laundry', powder_room: 'bathroom', ensuite: 'bathroom', master_bath: 'bathroom', cloakroom: 'bathroom', downstairs_loo: 'bathroom', walk_in_closet: 'storage', master_closet: 'storage', garden_shed: 'storage', basement: 'storage', basement_bedroom: 'bedroom', loft_bedroom: 'bedroom',
    box_room: 'storage', home_gym: 'gym', spare_room: 'guest', primary_suite: 'bedroom', home_theater: 'living', home_theatre: 'living', driveway: 'garage', meditation_room: 'prayer' };
  for (const [k, v] of Object.entries(want)) assert.equal(guessPicture(k), v, k);
  for (const p of PICTURES.filter((x) => x !== 'plain')) assert.equal(guessPicture(p), p);
});
test('a room that matches no drawing gets the plain drawing', () => assert.equal(read({ rows: [['sunroom']] }).rooms[0].picture, 'plain'));
test('the brief example works', () => {
  const c = read({ rows: [['living_room', 'dining', 'kitchen'], ['bedroom', 'office', 'bathroom']], rooms: { living_room: { picture: 'living', size: 'large' }, office: { picture: 'study', color: 'teal' } } });
  assert.deepEqual(c.rooms.map((r) => r.picture), ['living', 'dining', 'kitchen', 'bedroom', 'study', 'bathroom']);
});
test('a mistake in the YAML gives a clear message', () => {
  const bad = (c, m) => assert.throws(() => read(c), m);
  bad({}, /List your rooms/); bad({ rows: [['kitchen', 'kitchen']] }, /two times/);
  bad({ rows: [['hall']], rooms: { hall: { color: 'beige' } } }, /beige/); bad({ rows: [['hall']], rooms: { hall: { picture: 'pool' } } }, /pool/); bad({ rows: [['hall']], rooms: { kitchen: {} } }, /not in "rows"/);
});
test('fourteen rooms get fourteen colors', () => {
  const c = read(HOMES[14].config), usual = { living: 'teal', bathroom: 'blue', bedroom: 'indigo' };
  assert.equal(new Set(giveColors(c.rooms, (p) => usual[p] || 'green', names)).size, 14);
});
test('a room takes as many switches as its size allows', () => {
  const of = (size, n) => read({ rows: [['hall']], rooms: { hall: { size, switches: Array(n).fill('bulb') } } }).rooms[0].switches.length;
  for (const [size, most] of [['small', 2], ['medium', 3], ['large', 4], [undefined, 3]]) { assert.equal(of(size, most), most); assert.throws(() => of(size, most + 1), /at most/); }
});
test('a mistake in a switch is refused, so that it cannot send a command nobody asked for', () => {
  const bad = (one, m) => assert.throws(() => read({ rows: [['hall']], rooms: { hall: { switches: [one] } } }), m), run = (more) => ({ icon: 'play', tap_action: { action: 'perform-action', perform_action: 'vacuum.start', ...more } });
  bad({ type: 'bulb', tap_action: { action: 'toggle', confirmation: true } }, /"confirmation" is not supported/);
  bad({ type: 'bulb', hold_action: { action: 'fire-dom-event', confirmation: true } }, /"confirmation" is not supported/);
  bad({ type: 'bulb', hold_action: { action: 'call-service' } }, /needs "action"/);
  bad({ type: 'bulb', hold_action: { action: 'navigate', navigation_path: '//example.com' } }, /navigation_path/);
  bad(run({ target: { area_id: 'hall' } }), /"target" takes "entity_id" only/);
  bad(run({ data: { entity_id: 'vacuum.one' } }), /under "target"/);
  bad({ icon: 'play', tap_action: { action: 'toggle' } }, /needs "entity"/);
  bad({ icon: 'rocket', entity: 'light.hall' }, /rocket/);
  bad({ icon: 'play' }, /does nothing/);
  bad({ type: 'door' }, /door/);
});
test('the bulb and the fan show only when the room has something for them', () => {
  const h = fakeHome(8), found = findRooms(h.hass(), read({ ...h.config, rooms: { ...h.config.rooms, dining: { switches: ['fan', 'bulb', { icon: 'play', entity: 'script.supper' }] } } }));
  assert.deepEqual(found.find((r) => r.key === 'dining').switches.map((s) => s.type || s.entity), ['bulb', 'script.supper']);
});
test('a bulb or a fan with an entity of its own shows also in a room without lights or fans', () => {
  const h = fakeHome(8), of = (fan) => findRooms(h.hass(), read({ ...h.config, rooms: { ...h.config.rooms, laundry: { switches: [fan] } } })).find((r) => r.key === 'laundry').switches.length;
  assert.equal(of({ type: 'fan', entity: 'switch.extractor' }), 1);
  assert.equal(of({ type: 'fan', tap_action: { action: 'toggle', entity: 'switch.extractor' } }), 1);
  assert.equal(of('fan'), 0);
});
