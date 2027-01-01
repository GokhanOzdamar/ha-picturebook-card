/* A pretend Home Assistant. It gives the card the same data as a real one, and it answers a command after a short time. */
import { HOMES } from './homes.js';

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_');

export function fakeHome(size, { night = false } = {}) {
  const home = HOMES[size], states = {}, entities = {}, devices = {}, areas = {}, calls = [];
  const put = (id, state, attributes = {}) => { states[id] = { entity_id: id, state, attributes: { ...(states[id] || { attributes: {} }).attributes, ...attributes } }; };
  const register = (id, entry, name) => { entities[id] = { entity_id: id, ...entry }; names[id] = name; };
  const names = {};
  for (const [area_id, [name, list]] of Object.entries(home.areas)) {
    areas[area_id] = { area_id, name, aliases: [], temperature_entity_id: null };
    list.forEach(([domain, label, state, attributes], i) => {
      const id = `${domain}.${area_id}_${slug(label)}`, device_id = `${area_id}_${i}`;
      put(id, state, { ...attributes, friendly_name: `${name} ${label}` });
      /* Three ways to be in a room: by the entity, by its device, or by the parent of a child device. */
      if (i % 3 === 0) { devices[device_id] = { id: device_id, area_id: null }; register(id, { area_id, device_id }, label); }
      if (i % 3 === 1) { devices[device_id] = { id: device_id, area_id }; register(id, { area_id: null, device_id }, label); }
      if (i % 3 === 2) { devices[device_id + 'p'] = { id: device_id + 'p', area_id }; devices[device_id] = { id: device_id, area_id: null, parent_device_id: device_id + 'p' }; register(id, { area_id: null, device_id }, label); }
    });
  }
  put('sun.sun', night ? 'below_horizon' : 'above_horizon'); put('weather.home', night ? 'clear-night' : 'sunny', { temperature: 16 });
  const listeners = [], later = (ms, f) => setTimeout(() => { f(); listeners.forEach((l) => l()); }, ms);
  const answer = (domain, service, data, id) => {
    const on = service === 'turn_on';
    if (domain === 'light') return [300, () => put(id, on ? 'on' : 'off')];
    if (domain === 'fan') return [500, () => (service === 'set_percentage' ? put(id, 'on', { percentage: data.percentage }) : put(id, on ? 'on' : 'off', { percentage: on ? 40 : 0 }))];
    if (domain === 'climate') return [1500, () => (service === 'set_hvac_mode' ? put(id, data.hvac_mode) : put(id, states[id].state, { temperature: data.temperature }))];
    if (domain === 'cover') return [2500, () => put(id, service === 'open_cover' ? 'open' : 'closed', { current_position: service === 'open_cover' ? 100 : 0 })];
    if (service === 'volume_set') return [300, () => put(id, states[id].state, { volume_level: data.volume_level })];
    return [500, () => put(id, { turn_on: 'on', turn_off: 'off', media_play: 'playing', media_pause: 'paused' }[service])];
  };
  return {
    config: home.config, title: home.title, calls, put, states, entities, devices, areas, register,
    onChange: (f) => listeners.push(f),
    hass: () => ({
      states: { ...states }, entities, devices, areas, language: 'en', locale: { language: 'en', time_format: '12' },
      formatEntityName: (s) => names[s.entity_id] || s.attributes.friendly_name || '',
      callService: async (domain, service, data, target) => { calls.push({ domain, service, data, target }); for (const id of [].concat(target.entity_id)) { const [ms, f] = answer(domain, service, data, id); later(ms, f); } },
    }),
  };
}
