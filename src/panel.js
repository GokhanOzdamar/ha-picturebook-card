/* The full-window forecast and calendar pages. Home Assistant's own cards, or a card from the YAML, draw what is inside them. */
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
  /* A card from the YAML is shown as it is written there, and its own settings decide what a touch can do. */
  if (config.calendarCard) return { title: 'Calendar', cards: [config.calendarCard], own: true };
  const listed = config.calendars.length ? config.calendars.filter((id) => hass.states[id]) : Object.keys(hass.states).filter((id) => id.startsWith('calendar.') && !((hass.entities || {})[id] || {}).hidden).sort();
  if (!listed.length) return { title: 'Calendar', cards: [], empty: 'No calendar was found.' };
  return { title: 'Calendar', cards: [{ type: 'calendar', entities: listed, initial_view: kind === 'phone' ? 'listWeek' : 'dayGridMonth' }] };
}

/* A card from the YAML gets a shadow root of its own, as on a dashboard. Some cards draw without one, and then the styles of
   this page and of the card would change each other. The card fills the inner box, which scrolls when the card is taller. */
function apart(card) {
  const host = document.createElement('div'), inner = document.createElement('div');
  host.className = 'fill'; inner.style.cssText = 'height:100%;overflow:auto';
  host.attachShadow({ mode: 'open' }).append(inner); inner.append(card);
  return host;
}

export function makePanel(leave) {
  const el = document.createElement('div'); el.hidden = true;
  el.innerHTML = `<div class="bar"><button class="back" aria-label="Back to home">${icon(ICON.back, 28, 2.2)}</button><h2></h2></div><div class="cards"></div>`;
  el.querySelector('.back').addEventListener('click', leave);
  const title = el.querySelector('h2'), box = el.querySelector('.cards');
  let made = [], turn = 0, shown = '', own = false, last;
  /* The built-in pages are only for reading: no dialog opens from them, so nothing can be edited or deleted by a touch. */
  ['show-dialog', 'hass-more-info'].forEach((name) => el.addEventListener(name, (e) => { if (!own) e.stopPropagation(); }));
  const say = (text) => { const p = document.createElement('p'); p.className = 'hint'; p.textContent = text; box.replaceChildren(p); };
  const clear = () => { turn += 1; shown = ''; own = false; made = []; box.replaceChildren(); box.classList.remove('own'); el.hidden = true; };
  const show = (plan, hass) => {
    last = [plan, hass];
    /* The same plan keeps its cards, so the calendar stays on the month that someone is looking at. */
    const key = JSON.stringify(plan); if (key === shown) return;
    clear(); shown = key; own = !!plan.own; box.classList.toggle('own', own); const mine = turn; el.hidden = false; title.textContent = plan.title;
    if (!plan.cards.length) return say(plan.empty);
    const failed = (e) => { console.error('picturebook-card', plan.title, e); if (mine === turn) say('This page could not be loaded.'); };
    if (!window.loadCardHelpers) return failed('loadCardHelpers is missing');
    window.loadCardHelpers().then((helpers) => {
      if (mine !== turn) return;
      /* Each card gets its own copy of the settings, because a card may change what it is given. */
      made = JSON.parse(key).cards.map((config) => {
        const card = helpers.createCardElement(config); card.hass = hass();
        /* A calendar fills its box only when it is told that it is in a panel. */
        if (own || config.type === 'calendar') { card.layout = 'panel'; card.className = 'fill'; }
        return card;
      });
      box.replaceChildren(...(own ? made.map(apart) : made));
    }).catch(failed);
  };
  /* Home Assistant asks for a card again when the code of a custom card arrives late. Only this page is made again. */
  el.addEventListener('ll-rebuild', (e) => { e.stopPropagation(); if (el.hidden) return; clear(); show(...last); });
  return { el, show, clear, own: () => own, feed: (hass) => made.forEach((card) => { card.hass = hass; }) };
}
