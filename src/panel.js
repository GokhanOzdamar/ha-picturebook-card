/* The full-window forecast and calendar pages. The card draws the forecast itself; Home Assistant's calendar, or a card from
   the YAML, draws the calendar. */
import { ICON, icon } from './pages';
import { makeForecast } from './weather';

/* What a page holds, or what to say when it cannot hold anything. */
export function panelPlan(page, hass, config, weather, kind) {
  if (page === '@weather') {
    if (!weather || !hass.states[weather]) return { title: 'Weather', cards: [], empty: 'No weather entity was found.' };
    return { title: 'Weather', cards: [], forecast: weather };
  }
  /* A card from the YAML is shown as it is written there, and its own settings decide what a touch can do. */
  if (config.calendarCard) return { title: 'Calendar', cards: [config.calendarCard], own: true };
  const listed = config.calendars.length ? config.calendars.filter((id) => hass.states[id]) : Object.keys(hass.states).filter((id) => id.startsWith('calendar.') && !((hass.entities || {})[id] || {}).hidden).sort();
  if (!listed.length) return { title: 'Calendar', cards: [], empty: 'No calendar was found.' };
  return { title: 'Calendar', cards: [{ type: 'calendar', entities: listed, initial_view: kind === 'phone' ? 'listWeek' : 'dayGridMonth' }] };
}

/* The Daylight calendar writes white on Home Assistant's main colour, which is hard to read, and on no colour at all when the
   theme has none. Its header gets a deep colour of the picture book, unless the YAML chooses the header itself. */
const HEADER = '.header,.header-compact{--primary-color:#2F5D58;--header-background-base:#2F5D58!important;--header-wrapped-background:#2F5D58!important;color:#FFF!important;--header-text-color:#FFF!important;--header-control-bg:rgba(255,255,255,.18)!important;--header-control-bg-hover:rgba(255,255,255,.28)!important;--header-control-border:rgba(255,255,255,.5)!important}';
const ownHeader = (c) => !/^custom:(daylight|skylight)-calendar-card$/.test(c.type) || ['header_color', 'header_text_color', 'header_background_opacity', 'header_background_transparent'].some((k) => c[k] !== undefined);

/* A card from the YAML gets a shadow root of its own, as on a dashboard. Some cards draw without one, and then the styles of
   this page and of the card would change each other. The card fills the inner box, which scrolls when the card is taller. */
function apart(card, config) {
  const host = document.createElement('div'), inner = document.createElement('div');
  host.className = 'fill'; inner.style.cssText = 'height:100%;overflow:auto';
  host.attachShadow({ mode: 'open' }).append(inner); inner.append(card);
  if (!ownHeader(config)) { const style = document.createElement('style'); style.textContent = HEADER; host.shadowRoot.append(style); }
  return host;
}

export function makePanel(leave) {
  const el = document.createElement('div'); el.hidden = true;
  el.innerHTML = `<div class="bar"><button class="back" aria-label="Back to home">${icon(ICON.back, 28, 2.2)}</button><h2></h2></div><div class="cards"></div>`;
  el.querySelector('.back').addEventListener('click', leave);
  const title = el.querySelector('h2'), box = el.querySelector('.cards');
  let made = [], turn = 0, shown = '', own = false, last, forecast = null, night = false;
  /* The built-in pages are only for reading: no dialog opens from them, so nothing can be edited or deleted by a touch. */
  ['show-dialog', 'hass-more-info'].forEach((name) => el.addEventListener(name, (e) => { if (!own) e.stopPropagation(); }));
  const say = (text) => { const p = document.createElement('p'); p.className = 'hint'; p.textContent = text; box.replaceChildren(p); };
  const clear = () => { turn += 1; shown = ''; own = false; made = []; if (forecast) { forecast.stop(); forecast = null; } box.replaceChildren(); box.classList.remove('own', 'sky-page'); el.hidden = true; };
  const show = (plan, hass) => {
    last = [plan, hass];
    /* The same plan keeps its cards, so the calendar stays on the month that someone is looking at. */
    const key = JSON.stringify(plan); if (key === shown) return;
    clear(); shown = key; own = !!plan.own; box.classList.toggle('own', own); const mine = turn; el.hidden = false; title.textContent = plan.title;
    if (plan.forecast) {
      forecast = makeForecast(); forecast.entity = plan.forecast; box.classList.add('sky-page'); box.replaceChildren(forecast.el);
      return forecast.show(hass(), plan.forecast, night);
    }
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
      box.replaceChildren(...(own ? made.map((card) => apart(card, plan.cards[0])) : made));
    }).catch(failed);
  };
  /* Home Assistant asks for a card again when the code of a custom card arrives late. Only this page is made again. */
  el.addEventListener('ll-rebuild', (e) => { e.stopPropagation(); if (el.hidden) return; clear(); show(...last); });
  return {
    el, show, clear, own: () => own,
    feed: (hass) => { made.forEach((card) => { card.hass = hass; }); if (forecast) forecast.show(hass, forecast.entity, night); },
    /* Called with each new picture: the hours move on, and the sun can set while the page is open. */
    tick: (down) => { night = down; if (forecast) forecast.refresh(night); },
  };
}
