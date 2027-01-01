/* A very small template engine. It changes only what is different, so touches and fades are never cut off.
   {{path}} puts a value in text or in an attribute. @click="path" listens. <x-if on="path"> and <x-for each="path" as="name"> repeat. */
const get = (path, c) => path.trim().split('.').reduce((a, k) => (a === null || a === undefined ? a : a[k]), c);
const fill = (raw, c) => raw.replace(/{{(.*?)}}/g, (m, p) => { const v = get(p, c); return v === undefined || v === null ? '' : v; });
const ONE = /^{{([^{}]*)}}$/;

function compile(node) {
  if (node.nodeType === 3) {
    const raw = node.data;
    if (!raw.includes('{{')) return () => ({ nodes: [document.createTextNode(raw)] });
    return () => { const n = document.createTextNode(''); return { nodes: [n], update(c) { const t = fill(raw, c); if (n.data !== t) n.data = t; } }; };
  }
  if (node.nodeType !== 1) return null;
  const tag = node.localName, kids = [...node.childNodes].map(compile).filter(Boolean);
  if (tag === 'x-if' || tag === 'x-for') {
    const path = node.getAttribute(tag === 'x-if' ? 'on' : 'each'), name = node.getAttribute('as');
    return () => {
      const end = document.createComment(''), blocks = [];
      return { nodes: [end], update(c) {
        const list = name ? get(path, c) || [] : get(path, c) ? [null] : [];
        while (blocks.length > list.length) blocks.pop().forEach((k) => k.remove());
        list.forEach((item, i) => {
          const scope = name ? { ...c, [name]: item } : c, fresh = !blocks[i];
          if (fresh) { blocks[i] = kids.map((make) => live(make())); end.before(...blocks[i].flatMap((k) => k.nodes)); }
          blocks[i].forEach((k) => k.update && k.update(scope));
        });
      }, remove() { blocks.forEach((b) => b.forEach((k) => k.remove())); end.remove(); } };
    };
  }
  const attrs = [...node.attributes], holes = attrs.filter((a) => a.value.includes('{{')), on = attrs.filter((a) => a.name[0] === '@');
  const shell = node.cloneNode(false); [...holes, ...on].forEach((a) => shell.removeAttribute(a.name));
  const still = !holes.length && !on.length && !/{{|<x-|@\w+=/.test(node.innerHTML);
  if (still) return () => ({ nodes: [node.cloneNode(true)] });
  return () => {
    const el = shell.cloneNode(false), subs = kids.map((make) => live(make())), old = {}, now = {};
    subs.forEach((k) => el.append(...k.nodes));
    on.forEach((a) => el.addEventListener(a.name.slice(1), (e) => now[a.name] && now[a.name](e)));
    return { nodes: [el], update(c) {
      for (const a of holes) {
        const one = a.value.match(ONE), v = one ? get(one[1], c) : fill(a.value, c), none = (v === false && !a.name.startsWith('aria-')) || v === undefined || v === null;
        if (old[a.name] === v) continue; old[a.name] = v;
        if (none) el.removeAttribute(a.name); else el.setAttribute(a.name, v === true && !a.name.startsWith('aria-') ? '' : v);
      }
      on.forEach((a) => { now[a.name] = get(a.value, c); });
      subs.forEach((k) => k.update && k.update(c));
    } };
  };
}
const live = (k) => { k.remove = k.remove || (() => k.nodes.forEach((n) => n.remove())); return k; };

/* Put a template in `root` and get a function that shows new values. */
export function mount(root, html) {
  const t = document.createElement('template'); t.innerHTML = html;
  const parts = [...t.content.childNodes].map(compile).filter(Boolean).map((make) => live(make()));
  root.replaceChildren(...parts.flatMap((k) => k.nodes));
  return (c) => parts.forEach((k) => k.update && k.update(c));
}
