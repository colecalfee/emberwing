#!/usr/bin/env node
// Builds the single-file edition. Short Approach: writes tangerine/dist/short-approach/index.html
// (dist/index.html is the retained Drive In 003 edition, built from bbdecd2; this script no longer
// writes it). --out=<path relative to tangerine/> writes elsewhere.
// One self-contained page: three.js and every module bundled into one inline <script type="module">,
// no importmap, no external file, no network. It is made to run under a strict sandbox
// (script-src 'unsafe-inline'; connect-src 'none'; worker-src 'none'), where no worklet module can be
// loaded, so the bundle sets __EDITION__ and the engine voice runs on the main thread (see src/flat6.js).
// Usage: npm install (once, in tangerine/), then: node build-edition.mjs
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const root = dirname(fileURLToPath(import.meta.url));
const LIMIT = 4 * 1024 * 1024;
const OUT = (process.argv.find((a) => a.startsWith('--out=')) || '--out=dist/short-approach/index.html').slice(6);

const out = await build({
  entryPoints: [join(root, 'src/main.js')],
  bundle: true, format: 'esm', minify: true, write: false, target: 'es2022',
  alias: { three: join(root, 'vendor/three.module.js') },
  define: { __EDITION__: 'true' },
  legalComments: 'none',
});
let js = out.outputFiles[0].text;
// keep the HTML parser from ending the script early
js = js.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');

let rev = process.env.REV || 'unknown';
if (!process.env.REV) try { rev = execSync('git rev-parse --short HEAD', { cwd: root }).toString().trim(); } catch { /* not a checkout */ }
if (!process.env.REV) try { if (execSync('git status --porcelain -- src index.html vendor', { cwd: root }).toString().trim()) rev += '+'; } catch { /* ignore */ }

let html = readFileSync(join(root, 'index.html'), 'utf8');
const must = (re, what) => { if (!re.test(html)) throw new Error('index.html: expected ' + what); };
must(/<script type="importmap">[^<]*<\/script>\n?/, 'the importmap');
must(/<script type="module" src="\.\/src\/main\.js"><\/script>/, 'the module script tag');
html = html.replace(/<script type="importmap">[^<]*<\/script>\n?/, '');
html = html.replace(/<script type="module" src="\.\/src\/main\.js"><\/script>/, () =>
  `<!-- three.js r180, MIT, (c) 2010-2025 three.js authors. Built from source ${rev}. -->\n<script type="module">\n${js}</script>`);
html = html.replace('<head>', `<head>\n<meta name="tangerine:source" content="${rev}">`);

if (/\ssrc=["']|<link\s|@import|url\(\s*["']?(?!data:)/i.test(html.replace(js, ''))) throw new Error('the page still references an external file');
const bytes = Buffer.byteLength(html);
if (bytes > LIMIT) throw new Error(`edition is ${bytes} bytes, over the 4 MB limit`);
mkdirSync(dirname(join(root, OUT)), { recursive: true });
writeFileSync(join(root, OUT), html);
console.log(`${OUT}  ${(bytes / 1024).toFixed(0)} kB  (source ${rev})`);
