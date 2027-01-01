/* The forecast page, drawn by the card: the weather now, the next hours and seven days. The forecasts come from Home Assistant's
   forecast subscription. Nothing on the page can be touched. */
import { skyArt, skyIcon, skyColors, conditionWord } from './sky.js';
import { clockOf, daysApart } from './time.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const known = (v) => typeof v === 'number' && Number.isFinite(v);
const degrees = (v) => (known(v) ? Math.round(v) + '°' : '–');
const DROP = '<svg class="drop" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c3 4.5 6 7.5 6 11a6 6 0 0 1-12 0c0-3.5 3-6.5 6-11z"/></svg>';
const HILLS = '<svg class="land" viewBox="0 0 800 150" preserveAspectRatio="none" aria-hidden="true"><path class="far" d="M0 70q180-62 380-14t420-36v130H0z"/><path class="near" d="M0 118q220-46 430-10t370-22v64H0z"/></svg>';

/* The chance of rain, or the amount when the service gives no chance. */
function wet(x, unit) {
  if (known(x.precipitation_probability)) return { text: Math.round(x.precipitation_probability) + '%', dry: x.precipitation_probability < 10, label: 'Chance of rain' };
  if (known(x.precipitation)) return { text: +x.precipitation.toFixed(1) + ' ' + (unit || 'mm'), dry: !x.precipitation, label: 'Rain' };
  return { text: '–', dry: true, label: 'Rain' };
}

const most = (list) => (list.length ? Math.max(...list) : undefined);
const least = (list) => (list.length ? Math.min(...list) : undefined);
/* One entry for each day, from a daily forecast or from one with a day half and a night half. */
export function daysOf(forecast, clock, now) {
  const today = clock.key(now), days = new Map();
  for (const x of forecast || []) {
    const when = new Date(x.datetime); if (Number.isNaN(when.getTime())) continue;
    const key = clock.key(when); if (key < today) continue;
    if (!days.has(key)) days.set(key, []);
    days.get(key).push(x);
  }
  return [...days].sort(([a], [b]) => (a < b ? -1 : 1)).slice(0, 7).map(([key, parts]) => {
    const light = parts.filter((p) => p.is_daytime !== false), main = light[0] || parts[0];
    const highs = light.map((p) => p.temperature).filter(known), lows = parts.flatMap((p) => [p.templow, p.is_daytime === false ? p.temperature : undefined]).filter(known);
    const chance = most(parts.map((p) => p.precipitation_probability).filter(known)), amounts = parts.map((p) => p.precipitation).filter(known);
    return { key, condition: main.condition, high: most(highs), low: least(lows), precipitation_probability: chance, precipitation: amounts.length ? amounts.reduce((a, b) => a + b, 0) : undefined };
  });
}
export const hoursOf = (forecast, now) => (forecast || []).filter((x) => Date.parse(x.datetime) + 3600000 > now.getTime()).slice(0, 8);

/* Whether the sun is down at that hour: as the forecast says, else from today's sunrise and sunset. */
function dark(x, clock, sun) {
  if (x.condition === 'clear-night' || x.is_daytime === false) return true;
  if (x.is_daytime === true) return false;
  const at = (value, usual) => (value ? clock.minutes(new Date(value)) : usual), m = clock.minutes(new Date(x.datetime));
  return m < at(sun && sun.attributes.next_rising, 360) || m >= at(sun && sun.attributes.next_setting, 1140);
}

function hoursHtml(list, clock, sun, unit) {
  return list.map((x) => {
    const when = new Date(x.datetime), night = dark(x, clock, sun), rain = wet(x, unit);
    return `<li><span class="when">${esc(clock.hour(when))}</span>${skyIcon(x.condition, night, 52)}<span class="sr">${esc(conditionWord(x.condition, night))}</span><b>${degrees(x.temperature)}</b><small class="rain${rain.dry ? ' dry' : ''}" title="${rain.label}">${DROP}${esc(rain.text)}</small></li>`;
  }).join('');
}

function daysHtml(list, clock, now, unit) {
  const today = clock.key(now), all = list.flatMap((d) => [d.low, d.high]).filter(known), low = Math.min(...all), span = Math.max(1, Math.max(...all) - low);
  return list.map((d) => {
    const ahead = daysApart(today, d.key), name = ahead === 0 ? 'Today' : clock.name(d.key, { weekday: 'short' }), rain = wet(d, unit);
    const from = known(d.low) ? d.low : d.high, to = known(d.high) ? d.high : d.low;
    const range = known(from) ? `<i style="left:${Math.round((from - low) / span * 100)}%;right:${Math.round(100 - (to - low) / span * 100)}%"></i>` : '';
    return `<li class="${ahead === 0 ? 'today' : ''}"><span class="when">${esc(name)}</span>${skyIcon(d.condition, false, 56)}<span class="sr">${esc(conditionWord(d.condition, false))}</span><small class="rain${rain.dry ? ' dry' : ''}" title="${rain.label}">${DROP}${esc(rain.text)}</small><span class="lo" title="Low">${degrees(d.low)}</span><span class="range" aria-hidden="true">${range}</span><b class="hi" title="High">${degrees(d.high)}</b></li>`;
  }).join('');
}

function nowHtml(state, night) {
  const a = state.attributes, condition = state.state, { bg, ink } = skyColors(condition, night);
  const extra = [
    known(a.apparent_temperature) && 'Feels like ' + degrees(a.apparent_temperature),
    known(a.humidity) && `Humidity ${Math.round(a.humidity)}%`,
    known(a.wind_speed) && `Wind ${Math.round(a.wind_speed)} ${a.wind_speed_unit || ''}`.trim(),
  ].filter(Boolean);
  return `<section class="now${night || condition === 'clear-night' ? ' dusk' : ''}" style="--bg:${bg};--on:${ink}">${HILLS}
    <svg class="wx live" viewBox="0 0 100 100" aria-hidden="true">${skyArt(condition, night)}</svg>
    <div class="words"><b class="deg">${degrees(a.temperature)}</b><span class="cond">${esc(conditionWord(condition, night) || condition)}</span>${extra.length ? `<span class="facts">${extra.map((x) => `<span>${esc(x)}</span>`).join('')}</span>` : ''}</div></section>`;
}

export function makeForecast() {
  const el = document.createElement('div'); el.className = 'forecast';
  let turn = 0, subscribed = '', link = null, unsubscribe = [], got = {}, last = null, html = '';
  const stop = () => {
    turn += 1; subscribed = ''; link = null; got = {};
    /* Home Assistant may already have dropped the subscription, for example after a reconnect. */
    unsubscribe.splice(0).forEach((off) => Promise.resolve(off()).catch(() => {}));
  };
  const render = () => {
    if (!last) return;
    const { hass, entity, night, types } = last, state = hass.states[entity], clock = clockOf(hass), now = new Date();
    const unit = state.attributes.precipitation_unit;
    const part = (type, cls, title, make) => {
      const data = got[type];
      const body = data === 'failed' ? '<p class="hint">The forecast could not be loaded.</p>' : !data ? '<p class="hint">Getting the forecast…</p>' : make(data) || '<p class="hint">No forecast for now.</p>';
      return `<section class="${cls}" aria-label="${title}"><h3>${title}</h3>${body}</section>`;
    };
    const hours = types.hourly ? part('hourly', 'hours', 'Next hours', (d) => { const list = hoursOf(d, now); return list.length ? `<ol>${hoursHtml(list, clock, hass.states['sun.sun'], unit)}</ol>` : ''; }) : '';
    const days = types.daily ? part(types.daily, 'days', 'The next days', (d) => { const list = daysOf(d, clock, now); return list.length ? `<ol style="--days:${list.length}">${daysHtml(list, clock, now, unit)}</ol>` : ''; }) : '';
    const next = nowHtml(state, night) + hours + days + (!hours && !days ? '<p class="hint">This weather service gives no forecast.</p>' : '');
    /* The same words keep the same elements, so the drawing does not start again. */
    if (next !== html) { html = next; el.innerHTML = next; }
    el.className = `forecast${hours ? '' : ' no-hours'}${days ? '' : ' no-days'}`;
  };
  const show = (hass, entity, night) => {
    const state = hass.states[entity];
    if (!state || state.state === 'unavailable') { stop(); last = null; html = ''; el.className = 'forecast gone'; el.innerHTML = '<p class="hint">The weather gives no signal.</p>'; return; }
    const can = state.attributes.supported_features || 0, types = { daily: (can & 1 && 'daily') || (can & 4 && 'twice_daily') || '', hourly: can & 2 ? 'hourly' : '' };
    last = { hass, entity, night, types };
    const want = [entity, types.daily, types.hourly].join();
    if (want !== subscribed || link !== hass.connection) {
      stop(); subscribed = want; link = hass.connection;
      const mine = turn;
      [types.daily, types.hourly].filter(Boolean).forEach((type) => {
        const failed = (e) => { if (mine !== turn) return; console.error('picturebook-card forecast', type, e); got[type] = 'failed'; render(); };
        try {
          hass.connection.subscribeMessage((message) => { if (mine !== turn) return; got[type] = message.forecast || []; render(); }, { type: 'weather/subscribe_forecast', forecast_type: type, entity_id: entity })
            .then((off) => { if (mine === turn) unsubscribe.push(off); else Promise.resolve(off()).catch(() => {}); }, failed);
        } catch (e) { failed(e); }
      });
    }
    render();
  };
  return { el, show, stop: () => { stop(); last = null; html = ''; el.replaceChildren(); }, refresh: (night) => { if (last) show(last.hass, last.entity, night); } };
}
