/* A temporary server for the browser tests and the pictures. Only this computer can reach it, and it gives only the demo files. */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const FILES = new Map(['demo/index.html', 'demo/fake-ha.js', 'demo/homes.js', 'dist/ha-picturebook-card.js'].map((f) => ['/' + f, new URL('../' + f, import.meta.url)]));

export async function serveDemo() {
  const server = createServer(async (q, r) => {
    const path = q.url.split('?')[0], file = FILES.get(path);
    if (!file) { r.writeHead(404); r.end(); return; }
    try { const d = await readFile(file); r.writeHead(200, { 'content-type': path.endsWith('.js') ? 'text/javascript' : 'text/html' }); r.end(d); } catch (e) { console.error(e); r.writeHead(500); r.end(); }
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  return { server, base: `http://127.0.0.1:${server.address().port}/demo/index.html` };
}
