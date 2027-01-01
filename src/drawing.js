/* From one drawing to HTML. The still part is one SVG. Each moving part is its own HTML layer,
   so a slow wall panel animates only transform and opacity. CSS classes on the room do the rest. */
import { DRAWINGS } from './drawings';

const H = 276, FLOOR = 222, BLADES = 42;
export const drawingOf = (picture) => DRAWINGS[picture];

const box = (x, y, w, h, rx, cls) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" class="${cls}"/>`;
const folds = (x, y, w, h, n, cls) => Array.from({ length: n }, (_, i) => box((x + w * (i + 1) / (n + 1)).toFixed(1), y, 2.5, h, 0, cls)).join('');

const glass = ([x, y, w, h], curtains) => {
  const X = x + 4, Y = y + 4, W = w - 8, K = h - 8, R = X + W;
  return box(x, y, w, h, 6, 'light') + box(X, Y, W, K, 3, 'glass') + (!curtains ? '' : `
    <g class="at-open"><path d="M${X} ${Y}h16q-2 ${K / 2} -10 ${K}h-6zM${R} ${Y}h-16q2 ${K / 2} 10 ${K}h6z" class="cloth"/></g>
    <g class="at-sheer">${box(X, Y, W, K, 0, 'net')}${folds(X, Y, W, K, 5, 'cloth')}</g>
    <g class="at-closed">${box(X, Y, W, K, 0, 'cloth')}${folds(X, Y, W, K, 4, 'fold')}</g>`);
};

/* A small view with a sun and two hills. The TV fades between a day view and an evening view. */
const view = ([x, y, w, h], [sky, sun, far, near], left) => {
  const X = x + 3, Y = y + 3, W = w - 6, K = h - 6, q = W / 4, hill = (top, drop, fill) => `<path d="M${X} ${Y + K * top}q${q} ${-K * 0.32} ${2 * q} ${-K * 0.04}t${2 * q} ${-K * drop}V${Y + K - 3}q0 3-3 3H${X + 3}q-3 0-3-3z" fill="${fill}"/>`;
  return `<rect x="${X}" y="${Y}" width="${W}" height="${K}" rx="3" fill="${sky}"/><circle cx="${X + W * (left ? 0.3 : 0.74)}" cy="${Y + K * 0.34}" r="${K * 0.15}" fill="${sun}"/>${hill(0.72, 0.1, far)}${hill(0.9, 0.02, near)}`;
};
const DAY = ['#A9D0F0', '#FFF6D6', '#6E9BC8', '#4C7AA8'], EVENING = ['#F5BE8B', '#FFF1CF', '#C9705F', '#8A4A62'];

const layer = (W, [x, y, w, h], cls, inner, style = '') => `<span class="layer ${cls}" style="left:${x / W * 100}%;top:${y / H * 100}%;width:${w / W * 100}%;height:${h / H * 100}%;${style}"><svg viewBox="${x} ${y} ${w} ${h}">${inner}</svg></span>`;

/* On the wall and the computer the fan of a room hangs between the name and the temperature, so it never covers them. */
export const FAN = `<span class="hang" aria-hidden="true"><span class="hung"><svg viewBox="0 0 84 18"><g class="fan"><path d="M42 -300V6" class="line"/>${box(33, 4, 18, 9, 4, 'dark')}<ellipse cx="42" cy="9" rx="42" ry="6" class="dark blur"/></g></svg><span class="layer blades"><svg viewBox="0 0 84 18"><path d="M34 9l-30-4v6zM50 9l30-4v6z" class="dark"/></svg></span></span></span>`;

/* `has` says what the room has: { fan, tv, curtains, lights }. Other parts stay out of the picture. */
export function artHtml(picture, has) {
  const d = drawingOf(picture), W = d.width, layers = []; let glows = 0;
  const parts = {
    fan: ([x]) => {
      if (!has.fan) return '';
      if (has.aside) x -= 22; /* room for the AC sign */
      layers.push(layer(W, [x - BLADES, 24, BLADES * 2, 18], 'blades', `<path d="M${x - 8} 33l-30-4v6zM${x + 8} 33l30-4v6z" class="dark"/>`));
      return `<g class="fan"><path d="M${x} -900V30" class="line"/>${box(x - 9, 28, 18, 9, 4, 'dark')}<ellipse cx="${x}" cy="33" rx="${BLADES}" ry="6" class="dark blur"/></g>`;
    },
    window: (n) => glass(n, has.curtains),
    screen: (n) => {
      const [x, y, w, h] = n, r = Math.min(5, h / 7);
      if (has.tv) layers.push(layer(W, n, 'evening', view(n, EVENING, true)));
      return (has.tv ? `<ellipse cx="${x + w / 2}" cy="${y + h / 2}" rx="${w * 0.78}" ry="${h * 0.95}" class="shine"/>` : '') + box(x, y, w, h, r, 'dark') + (has.tv ? `<g class="show">${view(n, DAY)}</g>` : '');
    },
    tv: (n) => (has.tv ? parts.screen(n) : ''),
    glow: (n, raw) => {
      if (!has.lights) return '';
      const i = glows++, path = raw[0] === 'M', small = !path && n[2] < 20, shape = path ? `<path d="${raw}"/>` : `<circle cx="${n[0]}" cy="${n[1]}" r="${n[2]}"/>`;
      layers.push(layer(W, path ? [0, 0, W, H] : [n[0] - n[2], n[1] - n[2], n[2] * 2, n[2] * 2], 'breath', shape, `--p:${small ? 2.8 : 6}s;--d:${-(i * 1.4 + W % 5).toFixed(1)}s`));
      return shape.replace('/>', ' class="glow"/>');
    },
  };
  const art = d.art.replace(/\[\[(\w+) ([^\]]*)\]\]/g, (m, name, raw) => parts[name](raw.trim().split(/\s+/).map(Number), raw.trim()));
  const side = (html, tag, move) => (d.repeat ? [-1, 1].map((n) => `<${tag} ${move(n)}>${html}</${tag}>`).join('') : '');
  const moving = layers.join('');
  return `<div class="art" style="--r:${W / H};--w:${W}" aria-hidden="true"><svg class="still" viewBox="0 0 ${W} ${H}">${box(-3000, FLOOR, 6000 + W, 900, 0, 'floor')}${side(art, 'g', (n) => `transform="translate(${n * W} 0)"`)}${art}</svg>${side(moving, 'span', (n) => `class="copy" style="left:${n * 100}%"`)}${moving}</div>`;
}
