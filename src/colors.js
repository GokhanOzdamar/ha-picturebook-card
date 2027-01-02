/* A room color has six parts: wall, dark, light, main, pop, floor. */
export const COLORS = {
  teal: ['#7DB0A6', '#2F5D58', '#EAF4EC', '#E39A4C', '#C95F4B', '#619388'],
  plum: ['#C4A0CE', '#5E3A69', '#F7ECF9', '#8C5A9B', '#F0C27A', '#A983B4'],
  yellow: ['#F4C64F', '#8A5A1C', '#FFF6DC', '#DE6B48', '#4C93A8', '#DDA932'],
  olive: ['#B4BC62', '#565E1F', '#F6F5DA', '#7D852F', '#D9673F', '#979F48'],
  green: ['#8FC4A2', '#36654B', '#EFF7EE', '#C9683F', '#E2A84B', '#73A987'],
  coral: ['#E89C90', '#6E2F38', '#FCE9E4', '#B4566A', '#F3C668', '#D08376'],
  indigo: ['#A5AEDD', '#49528A', '#EFF0FC', '#6671B8', '#E9A66B', '#8891C6'],
  blue: ['#86B8D6', '#2F5F7E', '#EFF7FB', '#E08A4B', '#C44F3E', '#6B9EBE'],
  orange: ['#F2AE49', '#8B4A17', '#FFF1D3', '#C4552D', '#C4552D', '#D8922E'],
  aqua: ['#93CDD6', '#2C6470', '#F1FAFA', '#D9705F', '#F3C24E', '#76B4BE'],
  pink: ['#EE93BC', '#7A3258', '#FDEBF2', '#5B8FC7', '#F5C451', '#D477A0'],
  terracotta: ['#D5805F', '#61291F', '#FCEDE4', '#3F8480', '#F0C671', '#B9674A'],
  lime: ['#BFD97F', '#4F6B1E', '#F5FAE0', '#6E9440', '#E8875A', '#A3BF62'],
  violet: ['#C3B1EA', '#54408A', '#F3EEFC', '#8067C4', '#F2B45E', '#A793D3'],
};

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hex = (list) => '#' + list.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const scale = (a, k) => hex(rgb(a).map((v) => v * k));
const vars = (list) => ['wall', 'dark', 'light', 'main', 'pop', 'floor'].map((name, i) => `--${name}:${list[i]}`).join(';');
const mix = (a, b, t) => hex(rgb(a).map((v, i) => v + t * (rgb(b)[i] - v)));

/* The same hue with more color and a little more light. */
const vivid = (c) => {
  const [r, g, b] = rgb(c).map((v) => v / 255), max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
  if (!d) return c;
  const h = max === r ? (g - b) / d + 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  const s = Math.min(1, (d / (1 - Math.abs(2 * l - 1))) * 1.45), light = Math.min(0.94, l * 1.05), a = s * Math.min(light, 1 - light);
  return hex([0, 8, 4].map((n) => { const k = (n + h * 2) % 12; return 255 * (light - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); }));
};

/* No light on, sun up: each step of the day moves the room color toward a tint. The wall moves most, the details less, so that the drawing reads. */
const PALE = { dawn: ['#F6D9D3', 0.68], morning: ['#FFF6EE', 0.58], noon: ['#FFFFFF', 0.48], evening: ['#A98A93', 0.55] };
const STEP = [1, 0.8, 0.9, 0.75, 0.75, 0.9];

/* Light on: brighter, and a little darker at night. No light on at night: the dark colors in style.css. */
export const colorCss = () => Object.entries(COLORS).map(([name, base]) => {
  const on = base.map((c, i) => (i === 1 ? c : vivid(c)));
  const night = on.map((c, i) => scale(c, [0.872, 1, 0.942, 0.872, 0.872, 0.872][i]));
  const pale = Object.entries(PALE).map(([step, [tint, t]]) => `.sun-${step} .k-${name}:not(.on){${vars(base.map((c, i) => mix(c, tint, t * STEP[i])))};--fold:${mix(base[5], tint, t * 0.9)};--leaf:${mix('#3F7A55', tint, t * 0.7)}}`);
  return [`.k-${name}{--room:${on[0]};--deep:${base[1]}}`, `.k-${name}.on{${vars(on)}}`, `.sun-night .k-${name}{--room:${night[0]}}`, `.sun-night .k-${name}.on{${vars(night)}}`, ...pale].join('\n');
}).join('\n');
