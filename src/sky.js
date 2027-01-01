/* The weather drawings: one picture for each condition of Home Assistant, by day and by night. Every picture is 100 by 100,
   so the same drawing is the large one on the forecast page and the small one beside an hour or a day. */
const RAIN = ['rainy', 'pouring', 'lightning-rainy', 'snowy-rainy'];

export const CONDITIONS = {
  'clear-night': 'Clear', cloudy: 'Cloudy', exceptional: 'Warning', fog: 'Fog', hail: 'Hail', lightning: 'Thunder', 'lightning-rainy': 'Thunderstorm', partlycloudy: 'Partly cloudy',
  pouring: 'Heavy rain', rainy: 'Rain', snowy: 'Snow', 'snowy-rainy': 'Sleet', sunny: 'Sunny', windy: 'Wind', 'windy-variant': 'Wind',
};
export const conditionWord = (condition, night) => (night && (condition === 'sunny' || condition === 'clear-night') ? 'Clear' : CONDITIONS[condition] || '');

const sun = (x, y, r) => `<g class="wx-sun"><g class="wx-rays" style="transform-origin:${x}px ${y}px">${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<path d="M${x} ${y - r - 5}v-${Math.round(r * 0.45)}" transform="rotate(${a} ${x} ${y})"/>`).join('')}</g><circle cx="${x}" cy="${y}" r="${r}"/></g>`;
/* A crescent that fits a circle of radius `r`. */
const moon = (x, y, r) => `<path class="wx-moon" transform="translate(${x} ${y}) scale(${r / 31})" d="M7-30A31 31 0 1 0 30 7 26 26 0 0 1 7-30z"/>`;
const stars = '<g class="wx-stars"><circle cx="17" cy="22" r="2"/><circle cx="84" cy="34" r="1.6"/><circle cx="74" cy="12" r="2.2"/></g>';
/* A cloud: `x` and `y` are its lower left corner. */
const cloud = (x, y, k, cls) => `<g transform="translate(${x} ${y}) scale(${k})"><path class="${cls}" d="M12 0C4 0 0-5 0-11c0-7 6-11 13-10 1-10 10-17 20-17 11 0 19 7 21 16 8-1 15 4 15 11S63 0 56 0z"/></g>`;
const drops = (list, cls = 'wx-drop') => list.map(([x, y], i) => `<path class="${cls} wx-fall" style="animation-delay:-${(i * 0.37).toFixed(2)}s" d="M${x} ${y}l-4 9"/>`).join('');
const flakes = (list) => list.map(([x, y], i) => `<path class="wx-flake wx-drift" style="animation-delay:-${(i * 0.9).toFixed(1)}s" d="M${x - 5} ${y}h10M${x - 2.5} ${y - 4.3}l5 8.6M${x + 2.5} ${y - 4.3}l-5 8.6"/>`).join('');
const pellets = (list) => list.map(([x, y], i) => `<circle class="wx-ice wx-fall" style="animation-delay:-${(i * 0.31).toFixed(2)}s" cx="${x}" cy="${y}" r="4"/>`).join('');
const bolt = '<path class="wx-bolt" d="M53 59L38 80h10l-6 18 22-26H53l8-13z"/>';
const mist = '<g class="wx-mist"><path d="M14 66h58"/><path d="M26 78h62"/><path d="M12 90h52"/></g>';
const wind = '<g class="wx-wind"><path d="M10 66h52a8 8 0 1 0-8-8"/><path d="M18 78h62a9 9 0 1 1-9 9"/><path d="M8 90h34"/></g>';

export function skyArt(condition, night) {
  const light = night ? moon(50, 46, 28) + stars : sun(50, 50, 22), behind = night ? moon(64, 32, 19) : sun(66, 32, 15);
  const grey = RAIN.includes(condition) || condition === 'lightning' || condition === 'hail';
  const over = (cls) => `<g class="wx-sway">${cloud(14, 60, 1, cls)}</g>`;
  const two = (cls) => `<g class="wx-sway slow">${cloud(44, 42, 0.62, 'wx-cloud rear')}</g>${over(cls)}`;
  const parts = {
    sunny: () => (night ? light : sun(50, 50, 24)),
    'clear-night': () => moon(50, 48, 29) + stars,
    partlycloudy: () => behind + (night ? stars : '') + `<g class="wx-sway">${cloud(10, 76, 1.04, 'wx-cloud')}</g>`,
    cloudy: () => `<g class="wx-sway slow">${cloud(38, 52, 0.75, 'wx-cloud rear')}</g><g class="wx-sway">${cloud(8, 76, 1.04, 'wx-cloud')}</g>`,
    fog: () => (night ? moon(52, 28, 17) : sun(52, 28, 15)) + mist,
    rainy: () => two('wx-cloud dull') + drops([[36, 68], [54, 72], [72, 68], [45, 84], [63, 86]]),
    pouring: () => two('wx-cloud heavy') + drops([[28, 67], [41, 70], [54, 67], [67, 70], [80, 67], [34, 84], [48, 86], [61, 84], [74, 86]]),
    snowy: () => two('wx-cloud') + flakes([[32, 72], [53, 78], [73, 72], [42, 91], [64, 92]]),
    'snowy-rainy': () => two('wx-cloud dull') + drops([[38, 68], [70, 68], [52, 84]]) + flakes([[53, 72], [34, 90], [72, 90]]),
    hail: () => two('wx-cloud dull') + pellets([[34, 72], [52, 76], [70, 72], [42, 90], [62, 91]]),
    lightning: () => two('wx-cloud heavy') + bolt,
    'lightning-rainy': () => two('wx-cloud heavy') + bolt + drops([[30, 68], [74, 68], [24, 84], [72, 86]]),
    windy: () => (night ? moon(68, 24, 17) : sun(70, 26, 14)) + `<g class="wx-sway">${cloud(8, 48, 0.72, 'wx-cloud')}</g>` + wind,
    'windy-variant': () => `<g class="wx-sway">${cloud(26, 50, 0.9, 'wx-cloud dull')}</g>` + wind,
    exceptional: () => '<path class="wx-warn" d="M50 14l40 70H10z"/><path class="wx-mark" d="M50 40v20M50 71v1"/>',
  };
  const draw = parts[condition] || (() => over(grey ? 'wx-cloud dull' : 'wx-cloud'));
  return draw();
}

export const skyIcon = (condition, night, size, cls = '') => `<svg class="wx ${cls}" width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true">${skyArt(condition, night)}</svg>`;

/* The colour of the sky behind the large drawing, and whether the words on it are dark or light. */
const SKIES = {
  sunny: ['#A9D0F0', '#27314C'], 'clear-night': ['#27314C', '#27314C'], partlycloudy: ['#B9D6EA', '#2D3752'], cloudy: ['#C3CDD4', '#343C50'], fog: ['#D3D0C8', '#3B404C'],
  rainy: ['#A9BCCB', '#2B3448'], pouring: ['#95A9BC', '#242C40'], lightning: ['#A6A3C4', '#2B2947'], 'lightning-rainy': ['#9B9CBD', '#282842'], hail: ['#AFC0CC', '#2C3650'],
  snowy: ['#CFDDE8', '#38445E'], 'snowy-rainy': ['#BECDD9', '#323D55'], windy: ['#B4D7DC', '#2A3D4C'], 'windy-variant': ['#B8CBD1', '#2E3C4C'], exceptional: ['#E8C7A0', '#473446'],
};
export const skyColors = (condition, night) => { const [day, dark] = SKIES[condition] || SKIES.cloudy, deep = night || condition === 'clear-night'; return { bg: deep ? dark : day, ink: deep ? '#F3EEE6' : '#22150C' }; };
