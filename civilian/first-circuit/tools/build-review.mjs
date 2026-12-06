// Builds one self-contained review file: review/first-circuit-review.html
// Everything is inlined (Three.js from vendor/, the prototype modules, styles), so the
// file opens by double-click with no server and no network. No third-party tools: each
// ES module is embedded as text and linked to its dependencies through blob: URLs at load.
//   node civilian/first-circuit/tools/build-review.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const repo = path.resolve(root, '../..');
const read = (p) => readFileSync(p, 'utf8');

// dependency order: each module may only import modules listed before it
const mods = [
  ['three-core', path.join(repo, 'vendor/three.core.js')],
  ['three', path.join(repo, 'vendor/three.module.js')],
  ['aircraft', path.join(root, 'src/aircraft.js')],
  ['flight-model', path.join(root, 'src/flight-model.js')],
  ['scenario', path.join(root, 'src/scenario.js')],
  ['input', path.join(root, 'src/input.js')],
  ['audio', path.join(root, 'src/audio.js')],
  ['world', path.join(root, 'src/world.js')],
  ['cockpit', path.join(root, 'src/cockpit.js')],
  ['main', path.join(root, 'src/main.js')],
];
const known = new Set(mods.map(([n]) => n));
const spec = (s) => {
  if (s === './three.core.js') return 'three-core';
  if (s.endsWith('/vendor/three.module.js')) return 'three';
  const m = s.match(/^\.\/([\w-]+)\.js$/);
  if (m && known.has(m[1])) return m[1];
  throw new Error(`unhandled import specifier ${s}`);
};
const seen = [];
const sources = mods.map(([name, file]) => {
  const src = read(file).replace(/(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])([^'"]+)\2/g, (all, kw, q, s) => {
    if (!/^\.{1,2}\//.test(s)) return all;
    const dep = spec(s);
    if (!seen.includes(dep)) throw new Error(`${name} imports ${dep} before it is defined`);
    return `${kw}${q}__FC_MODULE_${dep}__${q}`;
  });
  seen.push(name);
  return [name, src];
});

const loader = `
const SOURCES = ${JSON.stringify(Object.fromEntries(sources)).replace(/</g, '\\u003c').replace(/>/g, '\\u003e')};
const ORDER = ${JSON.stringify(sources.map(([n]) => n))};
const urls = {};
for (const name of ORDER) {
  const code = SOURCES[name].replace(/__FC_MODULE_([\\w-]+)__/g, (_, dep) => urls[dep]);
  urls[name] = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
}
import(urls.main).catch((error) => { document.getElementById('loadError').hidden = false; console.error(error); });
`;
const css = read(path.join(root, 'style.css'));
let html = read(path.join(root, 'index.html'));
html = html.replace('<link rel="stylesheet" href="style.css">', () => `<style>\n${css}\n</style>`); // function form: no $-pattern expansion
html = html.replace(/<script type="module">[\s\S]*?<\/script>/, () => `<script type="module">${loader}</script>`);
html = html.replace('<title>Emberwing — First Circuit (review prototype)</title>', '<title>Emberwing — First Circuit (review build)</title>');
const license = read(path.join(repo, 'vendor/THREE-LICENSE.txt'));
html = html.replace('</body>', () => `<!-- Includes three.js r180 (MIT License):\n${license.replace(/--/g, '- -')}\n-->\n</body>`);
mkdirSync(path.join(root, 'review'), { recursive: true });
writeFileSync(path.join(root, 'review/first-circuit-review.html'), html);
console.log(`review/first-circuit-review.html  ${(html.length / 1024 / 1024).toFixed(2)} MB`);
