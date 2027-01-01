/* Checks the files that a person or Home Assistant needs for the install. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { get } from 'node:http';
import { PICTURES } from '../src/home.js';
import { serveDemo } from '../tools/serve.mjs';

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
test('the temporary server is local and gives only the demo files', async () => {
  const { server, base } = await serveDemo();
  /* A raw request: fetch would remove the ".." before it leaves. */
  const status = (path) => new Promise((ok, no) => get({ host: '127.0.0.1', port: server.address().port, path }, (r) => { r.resume(); ok(r.statusCode); }).on('error', no));
  try {
    assert.equal(server.address().address, '127.0.0.1');
    assert.equal((await fetch(base + '?home=4')).status, 200);
    for (const path of ['/package.json', '/demo/../package.json', '/demo/%2e%2e%2fpackage.json', '/../package.json']) assert.equal(await status(path), 404, path);
  } finally { server.close(); }
});
test('each picture in the readme is in the repo', () => {
  for (const [, f] of read('README.md').matchAll(/!\[[^\]]*\]\((?!http)([^)]+)\)/g)) assert.ok(existsSync(new URL('../' + f, import.meta.url)), f);
});
