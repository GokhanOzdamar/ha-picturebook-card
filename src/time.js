/* Days and hours as the Home Assistant profile says: its language, its 12 or 24 hours and, when it asks for that, the server's time zone. */
export function clockOf(hass) {
  const lang = (hass && hass.language) || 'en', locale = (hass && hass.locale) || {};
  const zone = locale.time_zone === 'server' && hass.config ? hass.config.time_zone : undefined;
  const twelve = locale.time_format === '12' || (locale.time_format !== '24' && /^h1[12]$/.test(new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hourCycle));
  const make = (language, o) => { try { return new Intl.DateTimeFormat(language, { timeZone: zone, ...o }); } catch (e) { return new Intl.DateTimeFormat('en', o); } };
  const day = make('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }), short = make('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const time = make(lang, { hour: 'numeric', minute: '2-digit', hourCycle: twelve ? 'h12' : 'h23' }), hour = make(lang, { hour: 'numeric', ...(twelve ? {} : { minute: '2-digit' }), hourCycle: twelve ? 'h12' : 'h23' });
  return {
    /* "2027-05-14": the day that a moment belongs to. */
    key: (d) => day.format(d),
    time: (d) => time.format(d),
    hour: (d) => hour.format(d),
    minutes: (d) => { const [h, m] = short.format(d).split(':').map(Number); return h * 60 + m; },
    /* A day key is shown as it is, in no time zone. */
    name: (key, o) => make(lang, { ...o, timeZone: 'UTC' }).format(new Date(key + 'T12:00:00Z')),
  };
}

/* How many days from one day key to another. */
export const daysApart = (from, to) => Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86400000);

/* The step of the day, from the height of the sun in degrees. Without a sun, the theme decides. */
export function sunStep(sun, dark) {
  if (!sun || sun.state === 'unavailable' || sun.state === 'unknown') return dark ? 'night' : 'noon';
  const { elevation: up, rising } = sun.attributes || {};
  if (typeof up !== 'number') return sun.state === 'below_horizon' ? 'night' : 'noon';
  if (up < -6) return 'night';
  if (rising) return up < 6 ? 'dawn' : up < 25 ? 'morning' : 'noon';
  return up <= 10 ? 'evening' : 'noon';
}
