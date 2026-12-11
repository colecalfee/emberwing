// Checks the single-file edition (dist/index.html) in Chromium under the review page's exact
// Content-Security-Policy: it loads, Enter starts, the engine voice is running and making sound,
// nothing was fetched, and nothing was refused by the policy.
// Usage: node tests/edition.mjs      (builds nothing; run node build-edition.mjs first)
import { createRequire } from 'node:module';
import { statSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serveEdition, CSP } from './serve-edition.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = dirname(fileURLToPath(import.meta.url));
const SHOTS = join(here, '..', 'shots', 'edition');
mkdirSync(SHOTS, { recursive: true });
const port = 4190 + Math.floor(Math.random() * 200);
const srv = await serveEdition(port);
const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(ok ? 'PASS' : 'FAIL', name, detail); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const size = statSync(process.env.EDITION_FILE || join(here, '..', 'dist', 'short-approach', 'index.html')).size;
check('edition: one file under 4 MB', size < 4 * 1024 * 1024, `${(size / 1024).toFixed(0)} kB`);

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await (await browser.newContext({ viewport: { width: 640, height: 360 } })).newPage();
const errors = [], warnings = [], requests = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); if (m.type() === 'warning') warnings.push(m.text()); });
page.on('request', (r) => requests.push(r.url()));
const snap = () => page.evaluate(() => window.__tangerine.snapshot());
try {
  const resp = await page.goto(`http://127.0.0.1:${port}/?timescale=0.3`);
  check('policy: served with the review sandbox header', resp.headers()['content-security-policy'] === CSP);
  await page.waitForFunction(() => window.__tangerine && window.__tangerine.G.state === 'title', null, { timeout: 120000 });
  check('loads to the title with no errors', errors.length === 0, errors.join(' | '));
  check('sandbox is real: localStorage is refused, and the game carried on', await page.evaluate(() => { try { localStorage.getItem('x'); return false; } catch { return true; } }));
  await page.screenshot({ path: join(SHOTS, 'title.png') });
  await page.keyboard.press('Enter');
  const t0 = Date.now();
  while ((await snap()).state !== 'driving' && Date.now() - t0 < 60000) await sleep(100);
  let s = await snap();
  check('Enter starts the engine and hands over the car', s.state === 'driving' && s.engineOn);
  check('engine voice runs on the main thread (no worklet here)', s.engineVoice === 'main-thread', s.engineVoice);
  // listen to the engine's own output with an analyser while idling, then while pulling
  await page.evaluate(() => {
    const a = window.__tangerine.audio, an = a.ctx.createAnalyser(); an.fftSize = 2048; a.eng.out.connect(an);
    window.__rms = () => { const d = new Float32Array(2048); an.getFloatTimeDomainData(d); let q = 0; for (const v of d) q += v * v; return Math.sqrt(q / d.length); };
  });
  await sleep(1500);
  const idle = await page.evaluate(() => window.__rms());
  await page.keyboard.down('KeyW');
  let pull = 0, peakSpeed = 0;
  for (let i = 0; i < 40; i++) { await sleep(250); pull = Math.max(pull, await page.evaluate(() => window.__rms())); peakSpeed = Math.max(peakSpeed, (await snap()).speed); }
  await page.keyboard.up('KeyW');
  check('engine is audible at idle', idle > 0.003, `rms ${idle.toFixed(4)}`);
  check('engine is louder under throttle', pull > idle * 1.5, `rms ${pull.toFixed(4)}`);
  check('the car drives', peakSpeed > 3, `${peakSpeed.toFixed(1)} m/s`);
  await page.screenshot({ path: join(SHOTS, 'driving.png') });
  s = await snap();
  check('audio context running, master open', s.audioState === 'running' && s.masterGain > 0.3, `master ${s.masterGain}`);
  check('no "engine sound unavailable" warning', !warnings.some((w) => /engine sound unavailable/.test(w)), warnings.join(' | '));
  check('nothing refused by the policy, no page errors', errors.length === 0, errors.join(' | '));
  const extra = requests.filter((u) => !u.startsWith(`http://127.0.0.1:${port}/?`) && !u.startsWith('data:') && !u.startsWith('blob:'));
  check('no request other than the page itself', extra.length === 0, extra.join(' '));

  // ---- the two optional cars, chosen with T on the title screen ----
  const startWith = async (presses) => {
    await page.goto(`http://127.0.0.1:${port}/?timescale=0.3`);
    await page.waitForFunction(() => window.__tangerine && window.__tangerine.G.state === 'title', null, { timeout: 120000 });
    for (let i = 0; i < presses; i++) { await page.keyboard.press('KeyT'); await sleep(150); }
    const label = await page.evaluate(() => document.getElementById('carName').textContent + ' / ' + document.getElementById('carNote').textContent);
    await page.keyboard.press('Enter');
    const t = Date.now();
    while ((await snap()).state !== 'driving' && Date.now() - t < 60000) await sleep(100);
    return label;
  };
  const gameWait = async (seconds) => { const t = await page.evaluate(() => window.__tangerine.G.time); while ((await page.evaluate(() => window.__tangerine.G.time)) - t < seconds) await sleep(40); };
  check('standard car: no boost, no nitrous, no gauge', s.config === 'na' && s.boost === 0 && !s.nitroOn && await page.evaluate(() => document.getElementById('aux').classList.contains('hide')), `config=${s.config}`);

  let label = await startWith(1);
  await page.keyboard.down('KeyW');
  let peakBoost = 0, early = null;
  for (let i = 0; i < 60; i++) { await gameWait(0.15); s = await snap(); if (early === null && i === 3) early = s.boost; peakBoost = Math.max(peakBoost, s.boost); if (peakBoost > 0.9) break; }
  check('turbo: selectable, labelled, boost builds progressively under throttle', s.config === 'turbo' && /Turbo/.test(label) && early < 0.45 && peakBoost > 0.8, `"${label}" boost early ${early?.toFixed(2)} peak ${peakBoost.toFixed(2)}`);
  check('turbo: boost gauge shown, engine voice running', s.engineVoice === 'main-thread' && await page.evaluate(() => !document.getElementById('aux').classList.contains('hide') && /boost/i.test(document.getElementById('auxLabel').textContent)));
  await page.keyboard.up('KeyW'); await gameWait(0.8);
  check('turbo: boost is dumped when the throttle shuts', (await snap()).boost < 0.2, `boost ${(await snap()).boost.toFixed(2)}`);
  await page.screenshot({ path: join(SHOTS, 'turbo.png') });

  label = await startWith(2);
  s = await snap();
  check('nitrous: selectable and clearly labelled as arcade', s.config === 'nitro' && /arcade/i.test(label) && await page.evaluate(() => /arcade/i.test(document.getElementById('auxLabel').textContent)), `"${label}"`);
  await page.keyboard.down('KeyW'); await gameWait(1.2);
  check('nitrous: nothing happens without the key', !(await snap()).nitroOn && (await snap()).nitro === 1);
  await page.keyboard.down('ShiftLeft'); await gameWait(1.0);
  s = await snap();
  check('nitrous: Shift with the throttle starts a burn and the bottle drains', s.nitroOn && s.nitro < 0.9, `on=${s.nitroOn} bottle=${s.nitro.toFixed(2)}`);
  await page.screenshot({ path: join(SHOTS, 'nitrous.png') });
  await gameWait(3.4);
  s = await snap();
  check('nitrous: the burn is limited (bottle empty, burn over, key still held)', !s.nitroOn && s.nitro < 0.05, `on=${s.nitroOn} bottle=${s.nitro.toFixed(2)}`);
  await page.keyboard.up('ShiftLeft'); await gameWait(4.5);
  s = await snap();
  check('nitrous: the bottle recovers after a pause', s.nitro > 0.1 && s.nitro < 0.6, `bottle=${s.nitro.toFixed(2)} after 4.5 s`);
  await page.keyboard.up('KeyW');
  check('optional cars: no page errors, nothing refused', errors.length === 0, errors.join(' | '));
} catch (e) { check('run completed', false, e.message); }
await browser.close(); srv.close();
const bad = results.filter((r) => !r).length;
console.log(`\n${results.length - bad}/${results.length} edition checks passed`);
process.exit(bad ? 1 : 0);
