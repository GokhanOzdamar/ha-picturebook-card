/* Checks the files that a person or Home Assistant needs for the install. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { PICTURES } from '../src/home.js';

const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('each drawing has a file, a name in PICTURES and a line in the readme', () => {
  const files = readdirSync(new URL('../src/drawings/', import.meta.url)).map((f) => f.slice(0, -3)).sort();
  const lines = read('README.md').split('<!-- drawings -->')[1].match(/^\| `\w+`/gm).slice(1).map((l) => l.slice(3, -1)).sort();
  assert.deepEqual([...PICTURES].sort(), files); assert.deepEqual(lines, files);
});
test('hacs.json names the built file, and that file holds both licences', () => {
  const { filename } = JSON.parse(read('hacs.json')), code = read('dist/' + filename);
  assert.ok(code.includes('MIT License')); assert.ok(code.includes('The Figtree Project Authors')); assert.ok(code.includes('SIL OPEN FONT LICENSE'));
});
test('each picture in the readme is in the repo', () => {
  for (const [, f] of read('README.md').matchAll(/!\[[^\]]*\]\((?!http)([^)]+)\)/g)) assert.ok(existsSync(new URL('../' + f, import.meta.url)), f);
});
