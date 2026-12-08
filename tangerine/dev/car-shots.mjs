// Car review renders (shots/car-review/002-*.png): turntable stills in paint and clay, the real
// chase camera, and the frames the comparison sheets are built from (dev/car-compose.py).
// Usage: node serve.mjs 4177 &  then  node dev/car-shots.mjs [--url=http://localhost:4177]
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
let require = createRequire(import.meta.url);
try { require.resolve('playwright'); } catch { require = createRequire(join(here, '..', '..') + '/'); }
const { chromium } = require('playwright');
const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const URL = args.url || 'http://localhost:4177';
const OUT = join(here, '..', 'shots', 'car-review');
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];

async function still(name, qs, w = 1200, h = 700) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  await page.goto(`${URL}/dev/car.html?w=${w}&h=${h}&${qs}`);
  await page.waitForFunction(() => window.done, null, { timeout: 180000 });
  await page.screenshot({ path: join(OUT, name) });
  const info = await page.evaluate(() => ({ tris: window.tris, hubs: [window.proj(-0.7925, 0.34, 0.68 - 2.06), window.proj(-0.8275, 0.34, 2.98 - 2.06)] }));
  await page.close();
  console.log(name, 'triangles', info.tris);
  return info;
}
for (const clay of ['', '-clay']) {
  const c = clay ? '&clay=1' : '';
  await still(`002-side${clay}.png`, 'view=ref' + c);
  await still(`002-front-34${clay}.png`, 'view=front34' + c);
  await still(`002-rear-34${clay}.png`, 'view=rear34' + c);
}
// frames for the comparison sheets: the photo's camera at high resolution, old framings for before/after
const ref = await still('_ref-camera.png', 'view=ref', 1800, 900);
writeFileSync(join(OUT, '_ref-camera.json'), JSON.stringify(ref.hubs));
await still('_after-side.png', 'view=profile&fov=7.2', 900, 330);
await still('_after-rear-34.png', 'view=rq&cam=-6,2.0,6.5,0,0.62,0.1&fov=15', 600, 330);

// the real game, chase camera
for (const clay of ['', '-clay']) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => errors.push(`game${clay}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`game${clay} console: ${m.text().slice(0, 200)}`); });
  await page.goto(`${URL}/?timescale=0.3${clay ? '&clay=1' : ''}`);
  await page.waitForFunction(() => window.__tangerine && window.__tangerine.G.state === 'title', null, { timeout: 180000 });
  await sleep(2000);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__tangerine.G.state === 'driving', null, { timeout: 180000 });
  for (const [suffix, station, speed] of [['', 2990, 12], ['-straight', 1200, 20]]) {
    await page.evaluate(([a, b]) => window.__tangerine.place(a, b), [station, speed]);
    await page.keyboard.down('KeyW');
    await sleep(5000);
    await page.screenshot({ path: join(OUT, `002-driving-camera${suffix}${clay}.png`) });
    await page.keyboard.up('KeyW');
    console.log(`002-driving-camera${suffix}${clay}.png`);
  }
  await page.close();
}
await browser.close();
console.log(errors.length ? 'ERRORS\n' + errors.join('\n') : 'no page errors');
