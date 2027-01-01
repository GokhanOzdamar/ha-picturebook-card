/* The full-window forecast and calendar pages. Home Assistant's own cards draw what is inside them. */
import { ICON, icon } from './pages';

/* Which Home Assistant cards a page holds, or what to say when it cannot hold any. */
export function panelPlan(page, hass, config, weather, kind) {
  if (page === '@weather') {
    const state = weather && hass.states[weather];
    if (!state) return { title: 'Weather', cards: [], empty: 'No weather entity was found.' };
    const can = state.attributes.supported_features || 0, still = { tap_action: { action: 'none' }, hold_action: { action: 'none' }, double_tap_action: { action: 'none' } };
    const types = [(can & 1 && 'daily') || (can & 4 && 'twice_daily'), can & 2 && 'hourly'].filter(Boolean);
    const cards = (types.length ? types : [null]).map((type, i) => ({ type: 'weather-forecast', entity: weather, show_current: !i, show_forecast: !!type, ...(type ? { forecast_type: type } : {}), ...still }));
    return { title: 'Weather', cards };
  }
  const listed = config.calendars.length ? config.calendars.filter((id) => hass.states[id]) : Object.keys(hass.states).filter((id) => id.startsWith('calendar.') && !((hass.entities || {})[id] || {}).hidden).sort();
  if (!listed.length) return { title: 'Calendar', cards: [], empty: 'No calendar was found.' };
  return { title: 'Calendar', cards: [{ type: 'calendar', entities: listed, initial_view: kind === 'phone' ? 'listWeek' : 'dayGridMonth' }] };
}

export function makePanel(leave) {
  const el = document.createElement('div'); el.hidden = true;
  el.innerHTML = `<div class="bar"><button class="back" aria-label="Back to home">${icon(ICON.back, 28, 2.2)}</button><h2></h2></div><div class="cards"></div>`;
  el.querySelector('.back').addEventListener('click', leave);
  /* The pages are only for reading: no dialog opens from them, so nothing can be edited or deleted by a touch. */
  ['show-dialog', 'hass-more-info'].forEach((name) => el.addEventListener(name, (e) => e.stopPropagation()));
  const title = el.querySelector('h2'), box = el.querySelector('.cards');
  let made = [], turn = 0, shown = '';
  const say = (text) => { const p = document.createElement('p'); p.className = 'hint'; p.textContent = text; box.replaceChildren(p); };
  const clear = () => { turn += 1; shown = ''; made = []; box.replaceChildren(); el.hidden = true; };
  const show = (plan, hass) => {
    /* The same plan keeps its cards, so the calendar stays on the month that someone is looking at. */
    const key = JSON.stringify(plan); if (key === shown) return;
    clear(); shown = key; const mine = turn; el.hidden = false; title.textContent = plan.title;
    if (!plan.cards.length) return say(plan.empty);
    const failed = (e) => { console.error('picturebook-card', plan.title, e); if (mine === turn) say('This page could not be loaded.'); };
    if (!window.loadCardHelpers) return failed('loadCardHelpers is missing');
    window.loadCardHelpers().then((helpers) => {
      if (mine !== turn) return;
      made = plan.cards.map((config) => {
        const card = helpers.createCardElement(config); card.hass = hass();
        /* The calendar fills its box only when it is told that it is in a panel. */
        if (config.type === 'calendar') { card.layout = 'panel'; card.className = 'fill'; }
        return card;
      });
      box.replaceChildren(...made);
    }).catch(failed);
  };
  return { el, show, clear, feed: (hass) => made.forEach((card) => { card.hass = hass; }) };
}
