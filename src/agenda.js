/* The next events on the home page. One request for each calendar, never more than two at a time in the whole browser page:
   more parallel requests make Outlook calendars take about 10 seconds each. */
import { clockOf, daysApart } from './time.js';

const DAYS_AHEAD = 30, EVERY = 5 * 60000, GIVE_UP = 90000, AT_ONCE = 2;
let busy = 0; const waiting = [], flights = new Map();
async function slot(job) {
  if (busy >= AT_ONCE) await new Promise((go) => waiting.push(go)); else busy += 1;
  try { return await job(); } finally { const next = waiting.shift(); if (next) next(); else busy -= 1; }
}
/* A request keeps its place until it is answered, and a calendar is not asked again while its answer is still open.
   One that still waits for a place is dropped when nobody wants it any more. */
function ask(hass, id, path, wanted) {
  let flight = flights.get(id);
  if (flight) flight.wants.push(wanted);
  else {
    let begin; const wants = [wanted], sent = new Promise((ok) => { begin = ok; });
    const answer = slot(() => { if (!wants.some((w) => w())) return null; begin(); return hass.callApi('GET', path); }).finally(() => flights.delete(id));
    flight = { wants, sent, answer }; flights.set(id, flight);
  }
  return flight;
}
/* So long after it is sent, the home page says that the calendar does not answer. Waiting for a place does not count. */
const within = (ms, { sent, answer }) => new Promise((ok, no) => {
  let t; sent.then(() => { t = setTimeout(() => no(new Error('No answer from the calendar')), ms); });
  answer.then(ok, no).finally(() => clearTimeout(t));
});

const dayOnly = (x) => (x && x.date ? x.date : '');
const moment = (x) => (x ? Date.parse(x.dateTime || (x.date ? x.date + 'T00:00:00' : x)) : NaN);

/* The next `count` events of all calendars: what runs now and what comes, the earliest first. */
export function upcoming(lists, hass, now = new Date(), count = 3) {
  const clock = clockOf(hass), today = clock.key(now), out = [];
  for (const { calendar, events } of lists) {
    for (const e of events || []) {
      const allDay = !!dayOnly(e.start);
      const first = allDay ? dayOnly(e.start) : '', start = moment(e.start), end = moment(e.end);
      if (Number.isNaN(start)) continue;
      /* The end of an all-day event is the day after its last day. */
      if (allDay ? (dayOnly(e.end) || first) <= today && first < today : !(end > now.getTime() || start >= now.getTime())) continue;
      const startKey = allDay ? first : clock.key(new Date(start)), day = startKey < today ? today : startKey, ahead = daysApart(today, day);
      let time = 'All day';
      if (!allDay) time = startKey >= today ? clock.time(new Date(start)) : clock.key(new Date(end)) === today ? 'Until ' + clock.time(new Date(end)) : 'All day';
      out.push({
        day, sort: allDay || startKey < today ? 0 : start, time, title: String(e.summary || '').trim() || 'Busy', color: calendar.color,
        when: ahead === 0 ? 'Today' : ahead === 1 ? 'Tomorrow' : ahead < 7 ? clock.name(day, { weekday: 'long' }) : clock.name(day, { weekday: 'short', day: 'numeric', month: 'short' }),
      });
    }
  }
  return out.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.sort - b.sort || a.title.localeCompare(b.title))).slice(0, count);
}

export function makeAgenda(changed) {
  const got = new Map();
  let calendars = [], hass = null, on = false, running = false, again = false, timer = 0, round = 0;
  const name = (c) => c.name || (hass && hass.states[c.entity] && hass.states[c.entity].attributes.friendly_name) || c.entity.split('.')[1];
  async function one(c, mine) {
    const state = hass.states[c.entity], before = got.get(c.entity) || { events: [] };
    let next;
    try {
      if (!state || state.state === 'unavailable') throw new Error('The calendar is not available');
      const now = new Date(), from = new Date(now.getTime() - 60000), to = new Date(now.getTime() + DAYS_AHEAD * 86400000);
      const events = await within(GIVE_UP, ask(hass, c.entity, `calendars/${c.entity}?start=${encodeURIComponent(from.toISOString())}&end=${encodeURIComponent(to.toISOString())}`, () => on && mine === round));
      if (!events) return;
      next = { events, failed: false };
    } catch (e) {
      console.error('picturebook-card', c.entity, e); next = { events: before.events, failed: true };
    }
    if (mine !== round) return;
    got.set(c.entity, next); changed();
  }
  async function refresh() {
    if (!on || !hass || !calendars.length) return;
    if (running) { again = true; return; }
    /* Calendars that did not answer last time go last, so that they do not hold up the others. */
    const late = (c) => Number(!!(got.get(c.entity) || {}).failed);
    running = true; const mine = round, queue = [...calendars].sort((a, b) => late(a) - late(b));
    const work = async () => { while (queue.length && on && mine === round) await one(queue.shift(), mine); };
    await Promise.all(Array.from({ length: AT_ONCE }, work));
    if (mine !== round) return;
    running = false;
    if (again) { again = false; refresh(); }
  }
  /* A new round forgets the one that is on its way. */
  const reset = () => { round += 1; running = false; again = false; };
  return {
    set(list) { if (JSON.stringify(list) === JSON.stringify(calendars)) return; calendars = list; got.clear(); reset(); refresh(); },
    /* The first news, and a calendar that comes back, are worth a request at once. */
    feed(h) {
      const old = hass, gone = (x, c) => !x.states[c.entity] || x.states[c.entity].state === 'unavailable'; hass = h;
      if (!old || calendars.some((c) => gone(old, c) && !gone(h, c))) refresh();
    },
    start() { if (on) return; on = true; timer = setInterval(refresh, EVERY); refresh(); },
    stop() { on = false; clearInterval(timer); reset(); },
    refresh,
    /* What the home page shows: the events, the calendars that failed, and whether some calendar has not answered yet. */
    view(now = new Date()) {
      const lists = calendars.map((calendar) => ({ calendar, events: (got.get(calendar.entity) || {}).events }));
      const failed = calendars.filter((c) => (got.get(c.entity) || {}).failed).map(name), waitingFor = calendars.filter((c) => !got.has(c.entity)).length;
      return { events: hass ? upcoming(lists, hass, now) : [], failed, loading: waitingFor > 0, all: failed.length === calendars.length };
    },
  };
}
