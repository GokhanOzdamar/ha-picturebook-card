/* A pretend Home Assistant. It gives the card the same data as a real one, and it answers a command after a short time. */
import { HOMES } from './homes.js';

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_');

/* Invented calendars. A day is counted from today: [day, hour, minute, title], and no hour means all day. */
export const CALENDARS = [{ entity: 'calendar.household', color: 'blue' }, { entity: 'calendar.school', color: 'green' }, { entity: 'calendar.clubs', color: 'coral' }];
const EVENTS = {
  'calendar.household': [[0, null, 0, 'Recycling collection'], [3, 12, 0, 'Lunch in the garden']],
  'calendar.school': [[1, 8, 30, 'School trip to the science museum, bring a packed lunch and a raincoat']],
  'calendar.clubs': [[0, 23, 30, 'Stargazing evening'], [2, 17, 0, 'Swimming lesson']],
};
const two = (n) => String(n).padStart(2, '0');
const dayText = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const inDays = (now, days, hour = 0, minute = 0) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour, minute);
const eventsOf = (id, now) => (EVENTS[id] || []).map(([days, hour, minute, summary]) => (hour === null
  ? { summary, start: { date: dayText(inDays(now, days)) }, end: { date: dayText(inDays(now, days + 1)) } }
  : { summary, start: { dateTime: inDays(now, days, hour, minute).toISOString() }, end: { dateTime: inDays(now, days, hour, minute + 45).toISOString() } }));

/* An invented forecast: hours from the start of this hour, and days from today. */
export function fakeForecast(type, now = new Date()) {
  if (type === 'hourly') {
    const start = new Date(now); start.setMinutes(0, 0, 0);
    return ['partlycloudy', 'sunny', 'sunny', 'cloudy', 'rainy', 'pouring', 'lightning-rainy', 'cloudy', 'fog', 'sunny'].map((condition, i) => ({ datetime: new Date(start.getTime() + i * 3600000).toISOString(), condition, temperature: 16 + [0, 1, 2, 2, 1, -1, -2, -3, -3, -4][i], precipitation_probability: [0, 0, 5, 20, 60, 90, 80, 30, 10, 0][i] }));
  }
  return [['partlycloudy', 18, 9, 5], ['rainy', 14, 8, 80], ['lightning-rainy', 13, 7, 90], ['cloudy', 15, 6, 30], ['sunny', 19, 8, 0], ['snowy', 4, -3, 70], ['windy', 12, 5, 15]]
    .map(([condition, temperature, templow, precipitation_probability], i) => ({ datetime: inDays(now, i, 12).toISOString(), condition, temperature, templow, precipitation_probability }));
}

export function fakeHome(size, { night = false } = {}) {
  const home = HOMES[size], states = {}, entities = {}, devices = {}, areas = {}, calls = [], requests = [], subscriptions = new Set();
  /* Tests set `wait` to make a calendar slow, and `broken` to make it fail. */
  const api = { wait: 0, broken: new Set(), running: 0, most: 0 };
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
  put('sun.sun', night ? 'below_horizon' : 'above_horizon'); put('weather.home', night ? 'clear-night' : 'sunny', { temperature: 16, apparent_temperature: 14, humidity: 62, wind_speed: 11, wind_speed_unit: 'km/h', precipitation_unit: 'mm', supported_features: 3 });
  const connection = {
    subscribeMessage: async (callback, message) => {
      const one = { callback, message }; subscriptions.add(one);
      setTimeout(() => { if (subscriptions.has(one)) callback({ type: message.forecast_type, forecast: fakeForecast(message.forecast_type) }); }, 20);
      return async () => { subscriptions.delete(one); };
    },
  };
  const callApi = async (method, path) => {
    requests.push({ method, path }); const id = path.split('?')[0].split('/')[1];
    api.running += 1; api.most = Math.max(api.most, api.running);
    await new Promise((ok) => setTimeout(ok, api.wait)); api.running -= 1;
    if (api.broken.has(id)) throw new Error('The invented calendar does not answer');
    return eventsOf(id, new Date());
  };
  const listeners = [], later = (ms, f) => setTimeout(() => { f(); listeners.forEach((l) => l()); }, ms);
  const answer = (domain, service, data, id) => {
    const on = service === 'turn_on';
    if (domain === 'light') return [300, () => put(id, on ? 'on' : 'off')];
    if (domain === 'fan') return [500, () => (service === 'set_percentage' ? put(id, 'on', { percentage: data.percentage }) : put(id, on ? 'on' : 'off', { percentage: on ? 40 : 0 }))];
    if (domain === 'climate') return [1500, () => (service === 'set_hvac_mode' ? put(id, data.hvac_mode) : put(id, states[id].state, { temperature: data.temperature }))];
    if (domain === 'cover') { const to = service === 'set_cover_position' ? data.position : service === 'open_cover' ? 100 : 0; return [6000, () => put(id, to ? 'open' : 'closed', { current_position: to })]; }
    if (service === 'volume_set') return [300, () => put(id, states[id].state, { volume_level: data.volume_level })];
    return [500, () => put(id, { turn_on: 'on', turn_off: 'off', media_play: 'playing', media_pause: 'paused', start: 'cleaning', pause: 'paused', return_to_base: 'returning' }[service] || states[id].state)];
  };
  return {
    config: home.config, title: home.title, calls, requests, subscriptions, api, put, states, entities, devices, areas, register,
    onChange: (f) => listeners.push(f),
    hass: () => ({
      states: { ...states }, entities, devices, areas, language: 'en', locale: { language: 'en', time_format: '12' }, connection, callApi,
      formatEntityName: (s) => names[s.entity_id] || s.attributes.friendly_name || '',
      callService: async (domain, service, data, target) => { calls.push({ domain, service, data, target }); for (const id of [].concat((target || {}).entity_id || [])) { const [ms, f] = answer(domain, service, data, id); later(ms, f); } },
    }),
  };
}
