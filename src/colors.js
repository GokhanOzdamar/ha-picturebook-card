/* A room color has six parts: wall, dark, light, main, pop, floor. They are the day colors with a light on. */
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
const mix = (a, b, t) => hex(rgb(a).map((v, i) => v + t * (rgb(b)[i] - v)));
const scale = (a, k) => hex(rgb(a).map((v) => v * k));
const vars = (list) => ['wall', 'dark', 'light', 'main', 'pop', 'floor'].map((name, i) => `--${name}:${list[i]}`).join(';');

/* Night, light on: a little darker. Day, no light on: paler, but never beige. */
export const colorCss = () => Object.entries(COLORS).map(([name, on]) => {
  const night = on.map((c, i) => scale(c, [0.872, 1, 0.942, 0.872, 0.872, 0.872][i]));
  const wall = mix(on[0], '#FBF6EB', 0.55);
  const pale = on.map((c, i) => (i ? mix(c, wall, [0, 0.42, 0.26, 0.42, 0.42, 0.45][i]) : wall));
  return `.day .k-${name}{--room:${on[0]};--deep:${on[1]};${vars(pale)};--leaf:${mix('#3F7A55', wall, 0.35)}}
.day .k-${name}.on{${vars(on)}}
.night .k-${name}{--room:${night[0]};--deep:${on[1]}}
.night .k-${name}.on{${vars(night)}}`;
}).join('\n');
