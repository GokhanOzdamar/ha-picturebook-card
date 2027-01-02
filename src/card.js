import { COLORS, colorCss } from './colors';
import { readConfig, giveColors, findRooms, watched, guessPicture } from './home';
import { drawingOf, artHtml } from './drawing';
import { homeHtml, ICON, lightIcon } from './pages';
import { mount } from './template';
import { makePanel, panelPlan } from './panel';
import { makeAgenda } from './agenda';
import { skyIcon, conditionWord } from './sky';
import { sunStep } from './time';
import { STYLE, FONT, VERSION } from './assets';

const AWAY = ['unavailable', 'unknown'];
const ROBOT = { cleaning: 'Cleaning', returning: 'Returning', paused: 'Paused', docked: 'Docked', idle: 'Idle', error: 'Needs help' };
const MODES = { off: ['Off', 'Off', ICON.power], cool: ['Cool', 'Cooling', ICON.cool], heat: ['Heat', 'Heating', ICON.heat], heat_cool: ['Auto', 'Auto', ICON.auto], auto: ['Auto', 'Auto', ICON.auto], dry: ['Dry', 'Drying', ICON.dry], fan_only: ['Fan', 'Fan only', ICON.fan] };
const t = (sel, kind = 'sel', away = false) => 't' + (sel ? ' ' + kind : '') + (away ? ' gone' : '');

class PictureBookCard extends HTMLElement {
  constructor() {
    super(); this.attachShadow({ mode: 'open' });
    const style = document.createElement('style'); style.textContent = STYLE + colorCss();
    this.stage = document.createElement('div'); this.stage.className = 'stage';
    this.panel = makePanel(() => this.go('')); this.shadowRoot.append(style, this.stage, this.panel.el);
    this.agenda = makeAgenda(() => this.draw());
    this.open = ''; this.told = ''; this.want = {}; this.acTimers = {}; this.rooms = [];
    /* Escape does not close a page with a card from the YAML, where it may be meant for a form. */
    this.fit = this.fit.bind(this); this.draw = this.draw.bind(this); this.onKey = (e) => { if (e.key === 'Escape' && this.open && !this.panel.own()) this.go(''); };
    /* Back closes the page. When this page's entry is still the current one, something on top of it was closed, such as a dialog. */
    this.onBack = () => { if (this.pushed && (history.state || {}).picturebook !== this.entry) { this.pushed = false; this.go('', true); } };
    this.theme = window.matchMedia('(prefers-color-scheme: dark)'); this.touch = window.matchMedia('(hover: none) and (pointer: coarse)');
    [this.stage, this.panel.el].forEach((root) => { root.addEventListener('pointerdown', () => this.rest()); this.swipes(root); });
    /* Someone who types on a screen keyboard touches nothing in the page, but is still there. */
    ['keydown', 'input'].forEach((name) => this.panel.el.addEventListener(name, () => this.rest(), true));
  }
  setConfig(config) {
    this.config = readConfig(config, Object.keys(COLORS));
    this.colors = giveColors(this.config.rooms, (p) => drawingOf(p).color, Object.keys(COLORS));
    this.open = ''; this.built = ''; this.agenda.set(this.config.agenda); this.pages(); if (this._hass) this.find(); this.fit(); this.draw();
  }
  getCardSize() { return 12; }
  getGridOptions() { return { columns: 'full' }; }
  /* The card picker asks for a first example: the areas of this home that have a clear picture. */
  static getStubConfig(hass) {
    const areas = Object.values((hass && hass.areas) || {}).map((a) => [a.area_id, guessPicture(a.area_id) || guessPicture(a.name)]).filter((a) => a[1]).slice(0, 8);
    const rooms = Object.fromEntries(areas.filter(([id, p]) => guessPicture(id) !== p).map(([id, picture]) => [id, { picture }])), ids = areas.length ? areas.map((a) => a[0]) : ['living_room', 'kitchen', 'bedroom', 'bathroom'];
    return { rows: [ids.slice(0, Math.ceil(ids.length / 2)), ids.slice(Math.ceil(ids.length / 2))].filter((r) => r.length), ...(Object.keys(rooms).length ? { rooms } : {}) };
  }

  set hass(h) {
    const old = this._hass; this._hass = h; if (!this.config) return;
    /* A device that went away keeps no "just touched" value. */
    Object.keys(this.want).map((k) => k.replace('#', '')).filter((id) => this.away(id)).forEach((id) => this.forget(id));
    this.panel.feed(h); this.agenda.feed(h);
    const moved = !old || ['areas', 'devices', 'entities'].some((k) => old[k] !== h[k]) || this.missing !== this.count(h);
    if (moved) this.find();
    /* Entities can arrive, or become available, while the forecast or calendar page is open. */
    if (this.open.startsWith('@')) this.pages();
    if (moved || this.ids.some((id) => old.states[id] !== h.states[id])) this.draw();
  }
  get hass() { return this._hass; }
  /* Entities can arrive after the first picture, for example when Home Assistant starts. */
  count(h) { let n = 0; for (const id in h.states) n += 1; return n; }
  find() {
    const h = this._hass; this.missing = this.count(h); this.rooms = findRooms(h, this.config);
    this.weather = this.config.weather || Object.keys(h.states).find((id) => id.startsWith('weather.'));
    this.ids = [...watched(this.rooms), 'sun.sun', this.weather].filter(Boolean);
  }

  connectedCallback() {
    if (!PictureBookCard.font) { PictureBookCard.font = new FontFace('Figtree', `url(data:font/woff2;base64,${FONT})`, { weight: '300 900' }); PictureBookCard.font.load().then((f) => document.fonts.add(f)).catch(() => {}); }
    window.addEventListener('resize', this.fit); window.addEventListener('keydown', this.onKey); window.addEventListener('popstate', this.onBack); this.theme.addEventListener('change', this.draw);
    this.eye = new ResizeObserver(this.fit); this.eye.observe(this);
    this.tick = setInterval(() => { const m = new Date().getMinutes(); if (m !== this.minute) { this.minute = m; this.fit(); this.draw(); } }, 1000);
    this.fit(); this.draw(); this.agenda.start();
  }
  disconnectedCallback() {
    this.agenda.stop();
    window.removeEventListener('resize', this.fit); window.removeEventListener('keydown', this.onKey); window.removeEventListener('popstate', this.onBack); this.theme.removeEventListener('change', this.draw);
    this.letGo(); this.eye.disconnect(); clearInterval(this.tick); [this.idle, this.timer].forEach(clearTimeout); this.open = ''; this.told = ''; this.pages();
    /* A temperature that was not sent yet is not shown later. */
    Object.entries(this.acTimers).forEach(([id, timer]) => { clearTimeout(timer); delete this.want[id + '#']; }); this.acTimers = {};
  }

  /* ---- size and layout ---- */
  fit() {
    const w = this.clientWidth; if (!w || !this.config) return;
    const asked = this.config.layout, room = window.innerHeight - Math.max(0, this.getBoundingClientRect().top + window.scrollY);
    const kind = asked !== 'auto' ? asked : w < 760 ? 'phone' : this.touch.matches && w > window.innerHeight ? 'wall' : 'computer', css = this.stage.style;
    /* A computer shows an open room like the wall does. In a narrow window that would be too small, so there it looks like a phone. */
    const look = kind === 'computer' && this.open ? (w < 960 ? 'phone' : 'wall') : kind, full = this.open.startsWith('@');
    this.panel.el.style.setProperty('--h', Math.max(300, room) + 'px');
    if (look === 'wall' && !full) {
      const k = Math.min(w / 1280, Math.max(room, 300) / 680), high = Math.max(room, 300) / k;
      css.width = w / k + 'px'; css.setProperty('--h', high + 'px'); css.setProperty('--tap', Math.ceil(44 / k) + 'px'); css.transform = k === 1 ? '' : `scale(${k})`; css.transformOrigin = '0 0'; this.style.height = high * k + 'px'; this.style.overflow = 'hidden';
    } else { css.width = ''; css.transform = ''; css.setProperty('--h', Math.max(560, room) + 'px'); this.style.height = ''; this.style.overflow = ''; }
    if (kind !== this.kind || look !== this.look) { this.kind = kind; this.look = look; this.draw(); }
  }
  /* Shows or removes the forecast or calendar page, which stands in the place of the whole home. */
  pages() {
    const page = this.open.startsWith('@') ? this.open : '';
    this.stage.hidden = !!page;
    if (page && this._hass) this.panel.show(panelPlan(page, this._hass, this.config, this.weather, this.opened), () => this._hass); else this.panel.clear();
  }
  /* On a phone the rows are packed again, so that each room stays wide enough to touch. */
  rowsFor(rooms) {
    const at = (key) => rooms.findIndex((r) => r.key === key);
    if (this.kind !== 'phone') return this.config.rows.map((row) => row.map(at));
    /* Of all ways to break the list into rows, take the one where the rows are most equally full. The order stays. */
    const words = (r) => r.name.length * 9.5 + 30 + (r.temperature || r.acs.length ? 36 : 0) + (r.acs.length ? 37 : 0) + (r.speakers.length ? 25 : 0);
    const full = 480, need = (r) => Math.max(words(r), r.switches.length > 2 ? r.switches.length * 50 + 2 : 0), best = [{ cost: 0, rows: [] }];
    rooms.forEach((_, end) => {
      let sum = 0, wide = 0;
      for (let from = end; from >= 0; from -= 1) {
        sum += rooms[from].weight; wide += need(rooms[from]); if (from < end && (sum > 560 || wide > 370)) break;
        const cost = best[from].cost + Math.min(1, Math.abs(sum - full) / full) ** 2;
        if (!best[end + 1] || cost < best[end + 1].cost) best[end + 1] = { cost, rows: [...best[from].rows, rooms.slice(from, end + 1).map((r, i) => from + i)] };
      }
    });
    const { rows } = best[rooms.length];
    return rows;
  }
  build() {
    const phone = this.kind === 'phone';
    const rooms = this.rooms.map((r) => {
      const { width } = drawingOf(r.picture), has = { fan: r.fans.length, aside: phone && r.acs.length, tv: r.tvs.length, speakers: r.speakers.length, curtains: r.curtains, blinds: r.blinds.length, lights: r.lights.length, noWindow: r.noWindow }, art = artHtml(r.picture, has);
      return { ...r, width, weight: Math.round(width * r.grow), art, tileArt: phone ? art : artHtml(r.picture, { ...has, noFan: 1 }) };
    });
    const shape = phone + JSON.stringify(this.config.agenda) + rooms.map((r) => [r.key, r.weight, r.art.length, !!r.fans.length, !!r.lights.length, !!r.acs.length, !!r.speakers.length, !!r.temperature, !!r.curtains, r.blinds.length, r.vacuums.length, r.name]).join();
    if (shape === this.built) return; this.built = shape;
    const rows = this.rowsFor(rooms); this.show = mount(this.stage, homeHtml(rooms, rows, phone, { weather: !!this.config.weatherTap, date: !!this.config.dateTap })); this.stage.style.setProperty('--rows', rows.length);
  }
  draw() {
    if (this.due) return;
    this.due = requestAnimationFrame(() => { this.due = 0; if (!this._hass || !this.config || !this.kind || !this.isConnected) return; this.build(); this.show(this.view()); this.drawIcon(); });
  }
  /* The small weather drawing on its tile. */
  drawIcon() {
    const slot = this.stage.querySelector('.wxslot'); if (!slot || slot.drawn === this.icon) return;
    const [state, night] = this.icon.split(' '); slot.drawn = this.icon; slot.innerHTML = skyIcon(state, !!night, 30);
  }

  /* ---- moving between pages ---- */
  go(open, back) {
    if (open === this.open) return;
    if (this.kind === 'phone') {
      if (open) { try { this.entry = ((history.state || {}).picturebook || 0) + 1; history.pushState({ ...(history.state || {}), picturebook: this.entry }, ''); this.pushed = true; } catch (e) { this.pushed = false; } } else if (this.pushed && !back) { this.pushed = false; history.back(); }
    }
    if (this.kind !== 'wall') {
      if (open) this.was = window.scrollY;
      const y = open ? 0 : this.was || 0; requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, y)));
    }
    /* Someone may have added an event on the calendar page. */
    if (this.open === '@calendar') this.agenda.refresh();
    /* The calendar keeps the view it opened with, also when the device is turned. */
    this.open = open; this.opened = this.kind; this.pages(); this.rest(); this.fit(); this.draw();
  }
  /* A tap on the weather or the date: a full page here, Home Assistant's own dialog, a pop-up or another view. */
  launch(target, page) {
    if (target === 'full') { this.go(page); return; }
    if (target === 'more-info') { if (this.weather) this.dispatchEvent(new CustomEvent('hass-more-info', { bubbles: true, composed: true, detail: { entityId: this.weather } })); return; }
    history.pushState(null, '', target.startsWith('#') ? location.pathname + location.search + target : target);
    window.dispatchEvent(new CustomEvent('location-changed', { detail: { replace: false } }));
  }
  /* The wall goes back to the whole home when nobody touches it. A card from the YAML can have a form, which gets more time. */
  rest() { clearTimeout(this.idle); if (this.kind === 'wall' && this.open) this.idle = setTimeout(() => this.go(''), this.panel.own() ? 300000 : 90000); }
  swipes(root) {
    let p = null; const on = (name, f) => root.addEventListener(name, f, { passive: false }), page = () => (root === this.stage ? root.querySelector('.page') : root);
    on('touchstart', (e) => {
      p = null; if (this.kind !== 'phone' || !this.open || e.touches.length > 1) return; e.stopPropagation();
      /* A forecast scrolls sideways, so on its page the swipe starts at the left edge or on the title bar. A card from the YAML
         has swipes and dialogs of its own, so there it starts on the title bar only. */
      if (root !== this.stage && !e.composedPath().includes(root.querySelector('.bar')) && (this.panel.own() || e.touches[0].clientX - root.getBoundingClientRect().left > 32)) return;
      p = { x: e.touches[0].clientX, y: e.touches[0].clientY, at: Date.now() };
    });
    on('touchmove', (e) => {
      if (!p) return; const x = e.touches[0].clientX - p.x, y = Math.abs(e.touches[0].clientY - p.y);
      if (!p.on) { if (y > 10 && y > x) { p = null; return; } if (x > 12 && x > y * 1.5) p.on = true; else return; }
      if (e.cancelable) e.preventDefault(); e.stopPropagation(); p.far = Math.max(0, x); page().style.transform = `translateX(${p.far}px)`;
    });
    const end = (ok) => { if (!p || !p.on) { p = null; return; } const gone = ok && (p.far > 110 || (p.far > 40 && p.far / (Date.now() - p.at) > 0.5)); p = null; if (gone) this.go(''); if (page() && (!gone || root !== this.stage)) page().style.transform = ''; };
    on('touchend', () => end(true)); on('touchcancel', () => end(false));
  }

  /* ---- what Home Assistant says, with a short-lived "just touched" value on top ---- */
  val(id) { const s = this._hass.states[id]; return s ? s.state : 'unavailable'; }
  att(id, name) { const s = this._hass.states[id]; return s ? s.attributes[name] : undefined; }
  away(id) { return AWAY.includes(this.val(id)); }
  live(ids) { return ids.filter((id) => !this.away(id)); }
  forget(id) { delete this.want[id]; delete this.want[id + '#']; }
  hope(key, v, ms) { clearTimeout((this.want[key] || {}).t); this.want[key] = { v, until: Date.now() + ms, t: setTimeout(this.draw, ms + 50) }; this.draw(); return this.want[key]; }
  see(key, real) { const w = this.want[key]; if (w) { if (Date.now() < w.until && real !== w.v) return w.v; clearTimeout(w.t); delete this.want[key]; } return real; }
  isOn(id) { return this.see(id, this.val(id) === 'on'); }
  tvOn(id) { return this.see(id, !['off', 'standby', ...AWAY].includes(this.val(id))); }
  position(id) { const p = this.att(id, 'current_position'), real = p !== undefined && p !== null ? p : this.val(id) === 'closed' ? 0 : 100, w = this.want[id]; return this.see(id, w && Math.abs(real - w.v) <= 2 ? w.v : real); }
  async call(domain, service, id, data = {}) {
    /* The last check before a command: an entity can go away while a command waits. */
    const ids = this.live([].concat(id)); if (!ids.length) return;
    try { await this._hass.callService(domain, service, data, { entity_id: Array.isArray(id) ? ids : id }); } catch (e) {
      console.error('picturebook-card', domain, service, ids, e); ids.forEach((x) => this.forget(x)); this.tell('That did not work. Please try again.');
    }
  }
  tell(told) { clearTimeout(this.timer); this.told = told; this.timer = setTimeout(() => { this.told = ''; this.draw(); }, 4000); this.draw(); }

  /* ---- commands ---- */
  /* No fade time here: some dimmers handle it badly. */
  setLights(ids, on) {
    ids = this.live(ids); if (!ids.length) return;
    const mine = ids.map((id) => [id, this.hope(id, on, 10000)]); this.call('light', on ? 'turn_on' : 'turn_off', ids);
    /* Dimmers can miss a command: look again and repeat it one time. */
    setTimeout(() => { const late = mine.filter(([id, w]) => this.want[id] === w && this.val(id) !== (on ? 'on' : 'off')).map((x) => x[0]); if (late.length) this.call('light', on ? 'turn_on' : 'turn_off', late); }, 4000);
  }
  setFan(f, step) {
    if (this.away(f.id)) return;
    this.hope(f.id, step !== 0, 8000); if (f.speeds && typeof step === 'number') this.hope(f.id + '#', step, 8000);
    if (step === 0) this.call('fan', 'turn_off', f.id); else if (step === true) this.call('fan', 'turn_on', f.id); else this.call('fan', 'set_percentage', f.id, { percentage: Math.round(step / f.speeds * 100) });
  }
  speed(f) { return this.see(f.id + '#', this.val(f.id) === 'on' ? Math.ceil((this.att(f.id, 'percentage') || 0) / 100 * f.speeds - 0.01) : 0); }
  move(ids, open) { ids.filter((id) => !this.away(id) && this.position(id) !== (open ? 100 : 0)).forEach((id) => { this.hope(id, open ? 100 : 0, 45000); this.call('cover', open ? 'open_cover' : 'close_cover', id); }); }
  /* Only a cover that can be set to a position goes half way. */
  canSet(id) { return !!((this.att(id, 'supported_features') || 0) & 4); }
  /* A blind that only passes the middle is still told to stop there. */
  halve(ids) { ids.filter((id) => !this.away(id) && this.canSet(id) && (this.position(id) !== 50 || ['opening', 'closing'].includes(this.val(id)))).forEach((id) => { this.hope(id, 50, 45000); this.call('cover', 'set_cover_position', id, { position: 50 }); }); }
  setMode(id, mode) { if (this.away(id)) return; this.hope(id, mode, 20000); this.call('climate', 'set_hvac_mode', id, { hvac_mode: mode }); }
  warm(id, by) {
    if (this.away(id)) return;
    const now = this.see(id + '#', this.att(id, 'temperature')); if (now === undefined || now === null) return;
    const to = Math.min(this.att(id, 'max_temp') ?? 35, Math.max(this.att(id, 'min_temp') ?? 7, Math.round((now + by * (this.att(id, 'target_temp_step') || 1)) * 10) / 10));
    this.hope(id + '#', to, 20000); clearTimeout(this.acTimers[id]); this.acTimers[id] = setTimeout(() => { delete this.acTimers[id]; this.call('climate', 'set_temperature', id, { temperature: to }); }, 700);
  }
  setVolume(id, v) { if (this.away(id)) return; v = Math.min(100, Math.max(0, v)); this.hope(id + '#', v, 4000); this.call('media_player', 'volume_set', id, { volume_level: v / 100 }); }

  /* ---- everything the pages need ---- */
  climate(id) {
    const mode = this.see(id, this.val(id)), action = this.want[id] ? '' : this.att(id, 'hvac_action');
    const runs = action ? { heating: 'heat', preheating: 'heat', cooling: 'cool' }[action] : mode;
    return { mode, heat: mode === 'heat' || (mode !== 'cool' && runs === 'heat'), cool: mode === 'cool' || (mode !== 'heat' && runs === 'cool'), moving: runs === 'heat' ? ' heating' : runs === 'cool' ? ' cooling' : '' };
  }
  curtain(r) { const c = r.curtains; if (!c) return 'open'; const low = (ids) => { const on = this.live(ids); return on.length > 0 && on.reduce((a, id) => a + this.position(id), 0) / on.length < 50; }; return low(c.main) ? 'closed' : low(c.sheer) ? 'sheer' : 'open'; }
  moving(ids) { return ids.some((id) => this.want[id] || ['opening', 'closing'].includes(this.val(id))); }
  gliding(r) { const c = r.curtains; return !!c && this.moving([...c.main, ...c.sheer]); }
  /* How the window looks: how far the blind is up, and what moves. */
  window(r) {
    const c = r.curtains, all = [...(c ? [...c.main, ...c.sheer] : []), ...r.blinds], sky = ` by-${this.dark ? 'night' : 'day'}`; if (!all.length) return { cls: sky, vars: '' };
    /* An offline blind may be down, so a window with only offline blinds shows no view. */
    const live = this.live(r.blinds), up = live.length ? live.reduce((a, id) => a + this.position(id), 0) / live.length / 100 : 1, known = r.blinds.length ? live.length > 0 : this.live(all).length > 0;
    return { cls: `${sky}${known ? '' : ' unsure'}${this.moving(r.blinds) ? ' rolling' : ''}`, vars: `;--blind:${up.toFixed(2)}` };
  }
  /* How fast and how strong things move: fan speed, light brightness, AC work and speaker volume. */
  pace(r, lit, fans) {
    const fast = fans[0] && fans[0].speeds ? this.speed(fans[0]) / fans[0].speeds * 5 : 3, near = (v, low, high) => Math.min(high, Math.max(low, v));
    const levels = lit.map((l) => this.att(l.id, 'brightness')).filter((b) => b > 0), level = levels.length ? levels.reduce((a, b) => a + b, 0) / levels.length / 255 : 0.7;
    const ac = r.acs.find((a) => this.climate(a.id).moving), gap = ac ? Math.abs(this.see(ac.id + '#', this.att(ac.id, 'temperature')) - this.att(ac.id, 'current_temperature')) : 0;
    const loud = r.speakers.find((s) => this.see(s.id, this.val(s.id)) === 'playing'), volume = loud ? this.att(loud.id, 'volume_level') || 0 : 0;
    return `--turn:${(1.35 - 0.18 * (fast || 3)).toFixed(2)}s;--bright:${(0.5 + 0.7 * level).toFixed(2)};--work:${near(3.4 - 0.4 * (gap || 0), 1.6, 3.4).toFixed(1)}s;--beat:${near(4 - 2.4 * volume, 1.8, 4).toFixed(1)}s`;
  }
  /* How far the main curtains, or the blinds, are open, in words. */
  opening(r, ids = r.curtains.main) {
    const live = this.live(ids); if (!live.length) return 'No signal';
    const p = Math.round(live.reduce((a, id) => a + this.position(id), 0) / live.length);
    return p >= 100 ? 'Open' : p <= 0 ? 'Closed' : p + '% open';
  }
  robot(v) { const state = this.see(v.id, this.val(v.id)); return { state, busy: state === 'cleaning' || state === 'returning', word: AWAY.includes(state) ? 'No signal' : ROBOT[state] || state }; }
  setRobot(v, service, next) { if (this.away(v.id)) return; this.hope(v.id, next, 10000); this.call('vacuum', service, v.id); }
  pills(r) {
    return r.vacuums.map((v) => {
      const s = this.robot(v);
      return { cls: 'pill' + (s.busy ? ' busy' : s.state === 'error' ? ' bad' : this.away(v.id) ? ' gone' : ''), icon: ICON.vacuum, word: s.busy || s.state === 'paused' || s.state === 'error' ? s.word : '', title: `${v.name}: ${s.word}` };
    });
  }
  room(r, i) {
    const lit = r.lights.filter((l) => this.isOn(l.id)), on = lit.length > 0, fans = r.fans.filter((f) => this.isOn(f.id)), ac = r.acs.map((a) => this.climate(a.id)).find((a) => a.heat || a.cool) || {};
    const warm = r.temperature ? parseFloat(this.val(r.temperature)) : r.acs.length ? parseFloat(this.att(r.acs[0].id, 'current_temperature')) : NaN, tvs = r.tvs.filter((x) => this.tvOn(x.id)), pane = this.window(r);
    const music = r.speakers.some((s) => this.see(s.id, this.val(s.id)) === 'playing');
    return {
      name: r.name, label: 'Open ' + r.name, on, lit, heat: !!ac.heat, cool: !!ac.cool, temp: Number.isFinite(warm) ? Math.round(warm) + '°' : '', music,
      cls: `room k-${this.colors[i]} c-${this.curtain(r)}${on ? ' on' : ''}${fans.length ? ' fan-on' : ''}${tvs.length ? ' tv-on' : ''}${tvs.length && tvs.every((x) => ['paused', 'idle'].includes(this.val(x.id))) ? ' tv-still' : ''}${music ? ' playing' : ''}${this.gliding(r) ? ' gliding' : ''}${ac.moving || ''}${pane.cls}`,
      pace: this.pace(r, lit, fans) + pane.vars, pills: this.pills(r), enter: () => this.go(r.key),
      bulb: () => this.flipLights(r, lit), sw: r.switches.map((s) => this.button(r, s, lit, fans)),
    };
  }
  flipLights(r, lit) { if (lit.length) this.setLights(lit.map((l) => l.id), false); else this.setLights(r.entry, true); }
  flipFans(r, fans) { if (fans.length) fans.forEach((f) => this.setFan(f, 0)); else r.fans.forEach((f) => this.setFan(f, true)); }

  /* ---- the switches of a room, with what a tap and a hold do ---- */
  button(r, s, lit, fans) {
    let { tap, entity } = s, up, label = s.name, own;
    if (s.type === 'bulb') { up = lit.length > 0; label = label || r.name + ' lights'; own = () => this.flipLights(r, lit); }
    else if (s.type === 'fan') { up = fans.length > 0; label = label || r.name + ' fan'; own = () => this.flipFans(r, fans); }
    else {
      label = label || (entity && this.att(entity, 'friendly_name')) || entity || `${r.name} ${s.icon.replace('mdi:', '')}`;
      if (!tap && entity) tap = { action: 'more-info' };
    }
    /* A button shows its own entity, or the one that it toggles. On the bulb and the fan only a tap changes what they show. */
    const toggled = (a) => a && a.action === 'toggle' && a.entity, shown = entity || toggled(tap) || (!own && toggled(s.hold));
    if (shown) up = this.active(shown);
    if (entity) { if (own) own = () => this.toggle(s.entity); }
    else if (s.type === 'bulb') entity = (lit[0] || {}).id || r.entry[0];
    else if (s.type === 'fan') entity = (fans[0] || r.fans[0] || {}).id;
    /* On the bulb and the fan, "toggle" does what the button always does, to all of the room. */
    const run = (a) => (a.action === 'none' ? null : own && a.action === 'toggle' && !a.entity ? own : () => this.act(a, entity));
    const click = tap ? run(tap) : own, hold = s.hold ? run(s.hold) : null;
    const icon = s.icon || s.type, mdi = icon.startsWith('mdi:');
    return {
      label, path: mdi ? '' : ICON[icon], mdi: mdi ? icon : '', pressed: (tap ? tap.action === 'toggle' : own) ? up : undefined,
      cls: `sw${s.type === 'fan' ? ' fan-sw' : ''}${up ? ' up' : ''}${shown && this.val(shown) === 'unavailable' ? ' gone' : ''}`,
      /* A keyboard cannot hold, so on a button without a tap it does what a hold does. */
      click: (e) => { if (e.detail && this.held === e.currentTarget) return; const go = click || (!e.detail && hold); if (go) go(); },
      down: (e) => this.press(e, hold), move: (e) => this.slide(e), up: (e) => this.release(e), cancel: (e) => this.drop(e), menu: (e) => { if (hold) e.preventDefault(); },
    };
  }
  active(id) {
    if (/^(light|fan)\./.test(id)) return this.isOn(id);
    return ['on', 'open', 'opening', 'cleaning', 'returning', 'playing', 'unlocked', 'heat', 'cool', 'heat_cool', 'auto', 'dry', 'fan_only'].includes(this.val(id));
  }
  press(e, hold) {
    /* A second finger does not disturb the first. */
    if (!e.isPrimary) return;
    this.letGo(); this.held = null; if (!hold || e.button) return;
    const el = e.currentTarget, p = { el, hold, id: e.pointerId, x: e.clientX, y: e.clientY };
    p.timer = setTimeout(() => { p.long = true; el.setAttribute('data-held', ''); }, 500); this.pressing = p;
  }
  /* A finger that moves away wants to scroll, or has changed its mind. Then it is no tap either. */
  slide(e) { const p = this.pressing; if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10) this.drop(e); }
  drop(e) { const p = this.pressing; if (p && e.pointerId === p.id) { this.letGo(); this.held = p.el; } }
  letGo() { const p = this.pressing; if (!p) return; this.pressing = null; clearTimeout(p.timer); p.el.removeAttribute('data-held'); }
  /* The hold runs when the finger lifts, and the click that may follow is not also a tap. */
  release(e) { const p = this.pressing; if (!p || e.pointerId !== p.id) return; this.letGo(); if (p.long) { this.held = p.el; p.hold(); } }
  act(a, entity) {
    const id = a.entity || entity, fire = (name, detail) => this.dispatchEvent(new CustomEvent(name, { bubbles: true, composed: true, detail }));
    if (a.action === 'more-info') { if (id) fire('hass-more-info', { entityId: id }); }
    else if (a.action === 'navigate') this.launch(a.navigation_path);
    else if (a.action === 'toggle') this.toggle(id);
    else if (a.action === 'perform-action') this.perform(a);
    else if (a.action === 'fire-dom-event') fire('ll-custom', a);
  }
  toggle(id) {
    if (this.away(id)) return;
    if (id.startsWith('light.')) this.setLights([id], !this.isOn(id));
    else if (id.startsWith('fan.')) this.setFan({ id }, this.isOn(id) ? 0 : true);
    else this.call('homeassistant', 'toggle', id);
  }
  /* An action from the YAML. A button or a scene that was never used is "unknown", and must still work. */
  async perform(a) {
    const [domain, service] = a.perform_action.split('.'), asked = [].concat((a.target || {}).entity_id || []), ids = asked.filter((id) => this.val(id) !== 'unavailable');
    if (asked.length && !ids.length) return;
    try { await this._hass.callService(domain, service, a.data || {}, asked.length ? { entity_id: ids } : undefined); } catch (e) {
      console.error('picturebook-card', a.perform_action, ids, e); this.tell('That did not work. Please try again.');
    }
  }
  page(r, v, i) {
    const word = (id, text) => (this.away(id) ? 'No signal' : text), c = r.curtains, at = this.curtain(r);
    const part = c && this.live(c.main).some((id) => { const p = this.position(id); return p > 5 && p < 95; }), none = c && c.main.every((id) => this.away(id));
    const boxes = r.acs.length + r.fans.length + (c ? 1 : 0) + (r.blinds.length ? 1 : 0) + r.vacuums.length + r.tvs.length + r.speakers.length;
    const down = this.live(r.blinds), every = (test, ids = down) => ids.length > 0 && ids.every((id) => test(this.position(id))), shut = every((p) => p <= 0), up = every((p) => p >= 100), half = every((p) => p >= 48 && p <= 52, down.filter((id) => this.canSet(id)));
    const volume = (m) => this.see(m.id + '#', Math.round((this.att(m.id, 'volume_level') || 0) * 100));
    return {
      ...v, cls: `page ${v.cls}${boxes > 4 || r.lights.length > 7 ? ' many' : ''}`, cols: boxes > 4 ? Math.ceil(boxes / 2) : Math.max(boxes, 2), ['is' + i]: true, hasLights: r.lights.length > 0, noLights: !r.lights.length, more: boxes > 0,
      hint: !r.area ? `Home Assistant has no area for "${r.key}". Add "area:" to this room in the card's YAML.` : r.lights.length || boxes ? '' : `No lights, fans, AC, curtains, blinds, TV or speakers are in the area "${r.name}".`,
      vacs: r.vacuums.map((a) => {
        const s = this.robot(a), on = s.state === 'cleaning';
        return { name: a.name, word: s.word, cls: t(on, 'lit') + ' round big', icon: on ? ICON.pause : ICON.play, label: `${a.name}: ${on ? 'pause' : 'start cleaning'}`, flip: () => this.setRobot(a, on ? 'pause' : 'start', on ? 'paused' : 'cleaning'), dock: () => this.setRobot(a, 'return_to_base', 'returning') };
      }),
      allCls: 'all ' + (v.on ? 'turn-off' : 'turn-on'), allText: v.on ? 'Turn all off' : 'Turn on', count: v.on ? `${v.lit.length} of ${r.lights.length} on` : r.entry.map((id) => (r.lights.find((l) => l.id === id) || { name: 'Entry light' }).name).join(' + '),
      lights: r.lights.map((l) => { const on = this.isOn(l.id); return { name: l.name, on, icon: lightIcon(l.name), cls: t(on, 'lit', this.away(l.id)), flip: () => this.setLights([l.id], !on) }; }),
      acs: r.acs.map((a) => {
        const s = this.climate(a.id), to = this.see(a.id + '#', this.att(a.id, 'temperature')), low = this.att(a.id, 'target_temp_low'), high = this.att(a.id, 'target_temp_high'), one = to !== undefined && to !== null, two = !one && low !== undefined && low !== null, m = MODES[s.mode];
        return { name: a.name, cls: 'box' + (s.heat ? ' hot' : s.cool ? ' cold' : ''), word: word(a.id, (s.heat || s.cool) && !s.moving ? 'Ready' : m ? m[1] : s.mode), set: one ? to + '°' : two ? `${low}–${high}°` : '–', setCls: (two ? 'wide' : '') + (s.mode === 'off' ? ' dim' : ''), fixed: !one, less: () => this.warm(a.id, -1), more: () => this.warm(a.id, 1),
          modes: Object.keys(MODES).filter((k) => a.modes.includes(k)).slice(0, 4).map((k) => ({ name: k === 'heat_cool' && a.modes.includes('auto') ? 'Both' : MODES[k][0], icon: MODES[k][2], on: s.mode === k, cls: t(s.mode === k), go: () => this.setMode(a.id, k) })) };
      }),
      fans: r.fans.map((f) => {
        const on = this.isOn(f.id), n = f.speeds ? this.speed(f) : 0;
        return { name: f.name, on, word: word(f.id, on ? (n ? 'Speed ' + n : 'On') : 'Off'), cls: t(on, 'lit') + ' round big fan-round', flip: () => this.setFan(f, on ? 0 : true), bars: f.speeds > 1 && Array.from({ length: f.speeds }, (_, k) => ({ h: 100 - (f.speeds - 1 - k) * 14 + '%', label: `${f.name} speed ${k + 1}`, cls: 'speed' + (on && k < n ? ' lit' : ''), go: () => this.setFan(f, k + 1) })) };
      }),
      curtains: c && { word: none ? 'No signal' : this.gliding(r) ? 'Moving' : part ? this.opening(r) : { open: 'Open', sheer: 'Sheer', closed: 'Closed' }[at], hasSheer: c.sheer.length > 0, c0: t(!none && at === 'open'), c1: t(!none && at === 'sheer'), c2: t(!none && at === 'closed'),
        open: () => this.move([...c.main, ...c.sheer], true), half: () => { this.move(c.main, true); this.move(c.sheer, false); }, close: () => this.move(c.main, false) },
      blinds: r.blinds.length > 0 && { name: r.blinds.length > 1 ? 'Blinds' : 'Blind', word: !down.length ? 'No signal' : this.moving(r.blinds) ? 'Moving' : this.opening(r, r.blinds), c0: t(up), c1: t(half), c2: t(shut), hasHalf: r.blinds.some((id) => this.canSet(id)), open: () => this.move(r.blinds, true), half: () => this.halve(r.blinds), close: () => this.move(r.blinds, false) },
      media: [...r.tvs, ...r.speakers].map((m) => {
        const on = m.tv ? this.tvOn(m.id) : this.see(m.id, this.val(m.id)) === 'playing', v2 = volume(m);
        return { name: m.name, on, word: word(m.id, m.tv ? (on ? 'On' : 'Off') : on ? 'Playing' : this.val(m.id) === 'off' ? 'Off' : 'Paused'), label: `${m.name}: ${m.tv ? (on ? 'turn off' : 'turn on') : on ? 'pause' : 'play'}`, icon: m.tv ? ICON.power : on ? ICON.pause : ICON.play, iconCls: 'icon' + (m.tv ? '' : ' solid'), cls: t(on, 'lit') + ' round big',
          flip: () => { if (this.away(m.id)) return; this.hope(m.id, m.tv ? !on : on ? 'paused' : 'playing', m.tv ? 12000 : 5000); this.call('media_player', m.tv ? (on ? 'turn_off' : 'turn_on') : on ? 'media_pause' : 'media_play', m.id); },
          volume: m.volume && (on || !m.tv) && v2 + '%', softer: () => this.setVolume(m.id, v2 - 5), louder: () => this.setVolume(m.id, v2 + 5) };
      }),
    };
  }
  view() {
    const now = new Date(), h = this._hass, moon = this.val('sun.sun') === 'below_horizon', sun = !!h.states['sun.sun'];
    /* The wall follows the sun, in the same steps as the room colors. The phone and the computer follow the light or dark theme of the device. */
    const follows = this.kind === 'wall' && sun && this.config.theme !== 'device', step = sunStep(h.states['sun.sun'], this.theme.matches);
    const night = follows ? step === 'night' : this.theme.matches, lang = h.language || 'en', clock = (h.locale || {}).time_format;
    const text = (o) => { try { return new Intl.DateTimeFormat(lang, o).formatToParts(now); } catch (e) { return new Intl.DateTimeFormat('en', o).formatToParts(now); } };
    const out = { night, sunUp: sun ? !moon : !night, moonUp: sun ? moon : night, leave: () => this.go(''), told: this.told, openWeather: () => this.launch(this.config.weatherTap, '@weather'), openDate: () => this.launch(this.config.dateTap, '@calendar'), openAgenda: () => this.launch(this.config.dateTap || 'full', '@calendar') };
    this.panel.el.className = `panel ${night ? 'night' : 'day'}`; this.panel.tick(sun ? moon : night);
    /* 12 or 24 hours: the Home Assistant profile when it says so, else the browser. */
    const twelve = clock === '12' || (clock !== '24' && /^h1[12]$/.test(new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hourCycle));
    out.clock = text({ hour: 'numeric', minute: '2-digit', hourCycle: twelve ? 'h12' : 'h23' }).filter((p) => p.type === 'hour' || p.type === 'minute').map((p) => p.value).join(':');
    out.date = text({ weekday: 'long', day: 'numeric', month: 'long' }).map((p) => p.value).join('');
    const w = this.weather, deg = w ? this.att(w, 'temperature') : undefined, state = w ? this.val(w) : '', down = sun ? moon : night;
    out.degrees = deg === undefined || deg === null ? '' : Math.round(deg) + '°'; out.sky = conditionWord(state, down) || 'Forecast';
    /* The wall, and a phone with the short header, have no large temperature, so the words carry it. */
    const short = this.kind === 'wall' || (this.kind === 'phone' && !!(this.config.dateTap || this.config.agenda.length));
    out.weather = [short ? out.degrees : '', conditionWord(state, down)].filter(Boolean).join(short ? ', ' : '');
    this.icon = `${state}${down ? ' night' : ''}`;
    if (this.config.agenda.length) {
      const a = this.agenda.view(now), some = a.events.length > 0;
      out.agenda = {
        events: a.events.map((e) => ({ ...e, color: COLORS[e.color] ? COLORS[e.color][0] : e.color })),
        note: some ? '' : a.loading ? 'Looking at the calendars…' : a.all ? '' : 'Nothing coming up',
        warn: a.failed.length ? (a.all ? 'The calendar could not be loaded' : `No answer from ${a.failed.join(', ')}`) : '',
      };
    }
    /* The view outside a window follows the real sun, also where the page follows the theme. */
    this.dark = sun ? moon : night;
    this.rooms.forEach((r, i) => { out['r' + i] = this.room(r, i); });
    const lit = this.rooms.filter((r, i) => out['r' + i].on).map((r) => r.name);
    out.sum = !lit.length ? 'All lights are off' : lit.length > (this.kind === 'phone' ? 2 : 3) ? `Lights on in ${lit.length} rooms` : 'Lights on in ' + lit.join(', ').replace(/, ([^,]*)$/, ' and $1');
    const busy = this.rooms.flatMap((r) => r.vacuums).filter((v) => this.robot(v).state === 'cleaning');
    if (busy.length) out.sum += ` · ${busy.map((v) => v.name).join(' and ')} cleaning`;
    const at = this.rooms.findIndex((r) => r.key === this.open);
    if (at >= 0) out.o = this.page(this.rooms[at], out['r' + at], at);
    out.full = at >= 0;
    const rich = this.config.weatherTap || this.config.dateTap || this.config.agenda.length;
    out.cls = `home ${this.look} ${night ? 'night' : 'day'} sun-${step}${follows ? ` sky-${step}` : ''}${out.full ? ' away' : ''}${rich ? ' rich' : ''}${out.agenda ? ' has-agenda' : ''}`;
    return out;
  }
}

if (!customElements.get('picturebook-card')) customElements.define('picturebook-card', PictureBookCard);
window.customCards = window.customCards || [];
window.customCards.push({ type: 'picturebook-card', name: 'Picturebook Card', description: 'Your home as a picture book. Pick a drawing for each room.' });
console.info(`Picturebook Card ${VERSION}`);
