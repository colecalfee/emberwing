// Short Approach acceptance: one cold run from load to free flight, driven by real key events in
// Chromium. Drive the short route by keyboard, park on the apron, switch off, step out, walk in,
// board, throttle up, take off, fly by hand (pitch, bank, throttle), look back at the road, then
// restart (Enter in the air, and R from the pause panel), mute, and reduced motion.
// Usage:
//   node tests/short-approach.mjs                       the single file under the delivery page's exact policy
//   node tests/short-approach.mjs --url=http://localhost:4173   the dev server (node serve.mjs)
// Times reported are game time (the test slows the clock to ?timescale=0.3 for the software renderer).
import { createRequire } from 'node:module';
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeBot } from './bot.mjs';
import { serveEdition, CSP } from './serve-edition.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = dirname(fileURLToPath(import.meta.url));
const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const SHOTS = join(here, '..', 'shots', 'short-approach');
mkdirSync(SHOTS, { recursive: true });
const TS = args.timescale || '0.3';
let srv = null, base = args.url;
if (!base) { const port = 4400 + Math.floor(Math.random() * 300); srv = await serveEdition(port); base = `http://127.0.0.1:${port}`; }
const URL = `${base}/?timescale=${TS}`;

const results = [];
const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0).padStart(4)}s]`, ...a);
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); log(ok ? 'PASS' : 'FAIL', name, detail); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = {};

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const context = await browser.newContext({ viewport: { width: Number(args.w || 640), height: Number(args.h || 360) } });
const page = await context.newPage();
const errors = [], warnings = [], requests = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); if (m.type() === 'warning') warnings.push(m.text()); });
page.on('request', (r) => requests.push(r.url()));
const bot = await makeBot(page, log);
const snap = bot.snap;
const gt = () => page.evaluate(() => window.__tangerine.G.time);
const gameWait = async (sec) => { const s0 = await gt(); while ((await gt()) - s0 < sec) await sleep(30); };
const waitFor = async (pred, sec = 60, what = 'condition') => { const s0 = await gt(); for (;;) { const s = await snap(); if (pred(s)) return s; if ((await gt()) - s0 > sec) throw new Error('timeout: ' + what + ` (state=${s.state})`); await sleep(40); } };
const shot = (name) => page.screenshot({ path: join(SHOTS, name) });
// where a world point lands in the current picture (NDC), for "is the road in view"
const inView = (p) => page.evaluate((p) => { const c = window.__tangerine.fx.camera; c.updateMatrixWorld(); const v = c.position.clone().set(p.x, p.y, p.z).project(c); return { x: v.x, y: v.y, z: v.z }; }, p);
const camRoll = () => page.evaluate(() => { const c = window.__tangerine.fx.camera; const up = c.up.clone().set(0, 1, 0).applyQuaternion(c.quaternion); const right = c.up.clone().set(1, 0, 0).applyQuaternion(c.quaternion); return Math.atan2(right.y, up.y) * 57.3; });

try {
  // ---- cold load ----
  const resp = await page.goto(URL);
  if (!args.url) check('policy: page served with the delivery header, exactly', resp.headers()['content-security-policy'] === CSP);
  const loadStart = Date.now();
  await page.waitForFunction(() => window.__tangerine && window.__tangerine.G.state === 'title', null, { timeout: 180000 });
  report.coldLoadWallSeconds = +((Date.now() - loadStart) / 1000).toFixed(1);
  let s = await snap();
  check('cold load: title, no errors', s.state === 'title' && errors.length === 0, errors.join(' | '));
  if (!args.url) check('policy is real: storage refused, game carried on', await page.evaluate(() => { try { localStorage.getItem('x'); return false; } catch { return true; } }));
  await shot('01-title.png');

  // ---- drive ----
  await page.keyboard.press('Enter');
  s = await waitFor((q) => q.state === 'driving', 30, 'driving');
  await gameWait(0.6);
  s = await snap();
  check('engine: voice running and audible after Enter', (s.engineGain ?? 0) > 0.01 && s.audioState === 'running', `voice=${s.engineVoice} gain=${s.engineGain?.toFixed(3)}`);
  report.engineVoice = s.engineVoice;
  let crestShot = false;
  const stats = {};
  const watcher = (async () => {
    while (!crestShot) {
      const q = await snap();
      if (q.state === 'driving' && q.s > q.route.crest + 18) { await shot('02-crest-hangar-in-view.png'); crestShot = true; report.crestAtRunT = +q.runT.toFixed(1); }
      await sleep(40);
    }
  })();
  await bot.driveRoute({ stats });
  crestShot = true; await watcher;
  s = await snap();
  check('drive: the short route by keyboard, to the apron', s.s > s.route.end - 40, `runT ${s.runT.toFixed(1)} s, max ${stats.maxSpeed?.toFixed(1)} m/s, max ${stats.maxD?.toFixed(1)} m off centre, route ${s.route.end} m`);
  check('drive: the hangar is first seen past the crest', s.seenHangar);
  await bot.parkInBox();
  s = await snap();
  check('park: the apron offers the switch-off (no checkpoint)', /Switch off/.test(s.prompt), `prompt="${s.prompt}"`);
  await page.keyboard.press('KeyE');
  await gameWait(0.3);
  s = await snap();
  check('park: E switches off', s.state === 'parked' && !s.engineOn);
  report.driveTimeSeconds = +s.driveTime.toFixed(1);
  report.parkedAtRunT = +s.parkedAt.toFixed(1);
  await shot('03-parked-on-the-apron.png');
  await gameWait(1.4);
  s = await snap();
  check('park: the engine goes quiet', (s.engineGain ?? 0) < 0.02, `engine gain ${s.engineGain}`);

  // ---- walk in and board ----
  await page.keyboard.press('KeyE');
  await waitFor((q) => q.state === 'onfoot', 20, 'onfoot');
  const walk0 = await gt();
  await bot.walkTo(() => page.evaluate(() => window.__tangerine.hangarDoor()), 3);
  await shot('04-walking-into-the-shade.png');
  await bot.walkTo(() => page.evaluate(() => window.__tangerine.planeDoor()), 1.6);
  s = await snap();
  report.walkSeconds = +((await gt()) - walk0).toFixed(1);
  check('board: inside the hangar shade, one prompt at the plane door', /Board/.test(s.prompt) && s.interior > 0.8, `prompt="${s.prompt}" interior=${s.interior.toFixed(2)} walk ${report.walkSeconds} s`);
  await page.keyboard.press('KeyE');
  s = await waitFor((q) => q.state === 'takeoff', 20, 'takeoff');
  const menus = s.hudVisible.filter((k) => ['title', 'pause', 'end', 'inspect'].includes(k));
  check('board: straight into the cockpit, no interstitial or menu', s.camMode === 'cockpit' && s.cockpitVisible && menus.length === 0 && s.transitions.includes('boarding'), `cam=${s.camMode} menus=${menus}`);
  check('board: starter ran, prop turning', s.plane.on && s.plane.rpm > 300, `rpm=${s.plane.rpm.toFixed(0)}`);
  await shot('05-cockpit-in-the-hangar.png');

  // ---- takeoff ----
  const centre = async (q) => { if (q.plane.v < -0.6) { await bot.up('KeyA'); await bot.down('KeyD'); } else if (q.plane.v > 0.6) { await bot.up('KeyD'); await bot.down('KeyA'); } else { await bot.up('KeyA'); await bot.up('KeyD'); } };
  await bot.down('KeyW');
  let rotated = false, rollShot = false;
  s = await waitFor((q) => q.plane.lever > 0.98, 10, 'full throttle');
  await bot.up('KeyW');
  check('takeoff: W pushes the throttle up and it stays', s.plane.lever > 0.98);
  for (;;) {
    s = await snap();
    await centre(s);
    if (!rollShot && s.plane.kt > 35) { await shot('06-rollout.png'); rollShot = true; }
    if (!rotated && /Ease back/.test(s.prompt)) { await bot.down('ArrowDown'); rotated = true; log('rotating at', s.plane.kt.toFixed(0), 'kt'); }
    if (s.state === 'airborne') break;
    if (s.plane.u > 600) throw new Error('ran out of runway');
    await sleep(30);
  }
  await bot.up('KeyA'); await bot.up('KeyD');
  check('takeoff: rotation by the player lifts it off', rotated && s.plane.airborne, `liftoff at ${s.plane.kt.toFixed(0)} kt, ${(s.plane.liftU - (-7.2)).toFixed(0)} m from the hangar mark`);
  report.firstAirborneAtRunT = +s.airborneAt.toFixed(1);
  report.liftoffKt = +s.plane.kt.toFixed(0);
  await gameWait(1.2);
  await bot.up('ArrowDown');
  await shot('07-airborne.png');

  // ---- free flight: a hands-off climb first, then pitch, bank, throttle ----
  s = await waitFor((q) => q.plane.agl > 30, 60, 'a 30 m climb');
  check('flight: hands off at full throttle, it climbs away without touching again', s.plane.touchdowns === 0, `${(s.plane.agl * 3.281).toFixed(0)} ft after ${s.flightT.toFixed(0)} s, ${s.plane.kt.toFixed(0)} kt`);
  report.climb100ftSecondsAfterLiftoff = +s.flightT.toFixed(1);
  s = await snap();
  const p0 = s.plane.pitch;
  await bot.down('ArrowUp'); await gameWait(1.0); s = await snap(); await bot.up('ArrowUp');
  const pDown = s.plane.pitch;
  await gameWait(1.5);
  s = await snap(); const p1 = s.plane.pitch;
  await bot.down('ArrowDown'); await gameWait(1.0); s = await snap(); await bot.up('ArrowDown');
  const pUp = s.plane.pitch;
  check('flight: ↑ lowers the nose, ↓ raises it', pDown < p0 - 0.03 && pUp > p1 + 0.03, `pitch ${(p0 * 57.3).toFixed(1)}° → ${(pDown * 57.3).toFixed(1)}° with ↑; ${(p1 * 57.3).toFixed(1)}° → ${(pUp * 57.3).toFixed(1)}° with ↓`);
  await gameWait(1.5);
  await bot.down('ArrowLeft');
  s = await waitFor((q) => q.plane.bank < -0.3, 6, 'left bank');
  await bot.up('ArrowLeft');
  const leftBank = s.plane.bank;
  // reduced motion: the cockpit horizon stays level while banked
  const rollFull = await camRoll();
  await page.keyboard.press('KeyN'); await gameWait(0.2);
  const rollReduced = await camRoll();
  await page.keyboard.press('KeyN');
  check('reduced motion: the cockpit does not roll the horizon', Math.abs(rollFull) > 10 && Math.abs(rollReduced) < 1.5, `camera roll ${rollFull.toFixed(1)}° normally, ${rollReduced.toFixed(1)}° with reduced motion, bank ${(leftBank * 57.3).toFixed(0)}°`);
  await bot.down('ArrowRight');
  s = await waitFor((q) => q.plane.bank > 0.3, 8, 'right bank');
  await bot.up('ArrowRight');
  check('flight: ← banks left, → banks right', leftBank < -0.3 && s.plane.bank > 0.3, `${(leftBank * 57.3).toFixed(0)}° then ${(s.plane.bank * 57.3).toFixed(0)}°`);
  await gameWait(4);
  s = await snap();
  check('flight: let go, the wings come back toward level', Math.abs(s.plane.bank) < 0.15, `bank ${(s.plane.bank * 57.3).toFixed(1)}°`);
  const rpmHi = s.plane.rpm;
  await bot.down('KeyS'); await gameWait(0.7); await bot.up('KeyS');
  await gameWait(1.2);
  s = await snap();
  const leverLo = s.plane.lever, rpmLo = s.plane.rpm;
  await bot.down('KeyW'); await gameWait(1.2); await bot.up('KeyW');
  s = await snap();
  check('flight: S eases the throttle back, W brings it up again', leverLo < 0.5 && rpmLo < rpmHi - 150 && s.plane.lever > 0.95, `lever → ${leverLo.toFixed(2)} (rpm ${rpmHi.toFixed(0)} → ${rpmLo.toFixed(0)}) → ${s.plane.lever.toFixed(2)}`);
  await gameWait(5);
  s = await snap();
  check('flight: after the manoeuvres, still climbing clear of the ground', s.plane.agl > 30 && s.plane.touchdowns === 0, `${(s.plane.agl * 3.281).toFixed(0)} ft above the ground, ${s.plane.kt.toFixed(0)} kt, after ${s.flightT.toFixed(0)} s airborne`);
  report.flightCheckAgl_ft = +(s.plane.agl * 3.281).toFixed(0);
  await shot('08-free-flight-cockpit.png');

  // ---- look back ----
  await page.keyboard.press('KeyC'); await gameWait(0.4);
  s = await snap();
  check('view: C gives the chase view', s.camMode === 'planeChase' && !s.cockpitVisible);
  await shot('09-chase.png');
  await page.keyboard.press('KeyC'); await gameWait(2.0);
  s = await snap();
  const road = await page.evaluate(() => { const T = window.__tangerine; const a = T.routeAhead(T.snapshot().route.crest, -70), b = T.routeAhead(T.snapshot().route.crest, 0); return [a, b]; });
  const roadNdc = [];
  for (const r of road) roadNdc.push(await inView({ x: r.x, y: await page.evaluate((r) => window.__tangerine.groundAt(r.x, r.z), r), z: r.z }));
  const visible = roadNdc.some((v) => Math.abs(v.x) < 1 && Math.abs(v.y) < 1.2 && v.z < 1);
  check('view: C again looks back at the road from the air', s.camMode === 'viewBack' && visible, roadNdc.map((v) => `(${v.x.toFixed(2)}, ${v.y.toFixed(2)})`).join(' '));
  await shot('10-looking-back-at-the-road.png');
  await page.keyboard.press('KeyC'); await gameWait(0.3);
  check('view: C returns to the cockpit', (await snap()).camMode === 'cockpit');
  s = await snap();
  report.airborneFlownSeconds = +s.flightT.toFixed(0);

  // ---- mute ----
  s = await snap();
  const planeGainOn = s.planeGain;
  await page.keyboard.press('KeyM'); await gameWait(0.4);
  s = await snap();
  check('mute: M silences everything', s.muted && s.masterGain < 0.02, `master ${s.masterGain?.toFixed(3)}, plane was ${planeGainOn?.toFixed(3)}`);
  await page.keyboard.press('KeyM'); await gameWait(0.4);
  s = await snap();
  check('mute: M again brings it back', !s.muted && s.masterGain > 0.2 && (s.planeGain ?? 0) > 0.05, `master ${s.masterGain?.toFixed(3)} plane ${s.planeGain?.toFixed(3)}`);

  // ---- restart from the air ----
  const wall = Date.now(); const g0 = await gt();
  await page.keyboard.press('Enter');
  s = await waitFor((q) => q.state === 'starting' || q.state === 'driving', 2, 'restart');
  const restartGame = (await gt()) - g0, restartWall = Date.now() - wall;
  const leftovers = s.hudVisible.filter((k) => ['end', 'toast', 'prompt', 'pause', 'inspect', 'title'].includes(k));
  check('restart: Enter in the air puts you back in the car at once, clean', Math.abs(s.s - 36) < 2 && s.plane.u === -7.2 && !s.plane.on && !s.plane.airborne && leftovers.length === 0 && s.driveTime < 0.5 && s.camMode !== 'cockpit' && !s.cockpitVisible,
    `${(restartGame * 1000).toFixed(0)} ms game time, ${restartWall} ms wall incl. test round trip; s=${s.s.toFixed(1)} leftovers=${leftovers}`);
  report.restartGameMs = +(restartGame * 1000).toFixed(0);
  await waitFor((q) => q.state === 'driving', 20, 'driving');
  await gameWait(0.5);
  await page.keyboard.press('Escape'); await gameWait(0); await sleep(200);
  s = await snap();
  const pausedOk = s.paused && s.hudVisible.includes('pause');
  await page.keyboard.press('KeyR'); await sleep(300);
  s = await snap();
  check('restart: R from the pause panel restarts too', pausedOk && !s.paused && (s.state === 'starting' || s.state === 'driving') && Math.abs(s.s - 36) < 2, `state=${s.state}`);

  // ---- second run, quick: route end to flight, to check every handoff again ----
  await waitFor((q) => q.state === 'driving', 20, 'driving');
  await page.evaluate(() => window.__tangerine.place(window.__tangerine.snapshot().route.end - 70, 10));
  await bot.driveRoute({});
  await bot.parkInBox();
  await page.keyboard.press('KeyE'); await gameWait(0.8);
  await page.keyboard.press('KeyE'); await waitFor((q) => q.state === 'onfoot', 20, 'onfoot');
  await bot.walkTo(() => page.evaluate(() => window.__tangerine.hangarDoor()), 3);
  await bot.walkTo(() => page.evaluate(() => window.__tangerine.planeDoor()), 1.6);
  await page.keyboard.press('KeyE'); await waitFor((q) => q.state === 'takeoff', 20, 'takeoff');
  await bot.down('KeyW'); await waitFor((q) => q.plane.lever > 0.98, 10, 'throttle'); await bot.up('KeyW');
  let rot2 = false;
  for (;;) { s = await snap(); await centre(s); if (!rot2 && /Ease back/.test(s.prompt)) { await bot.down('ArrowDown'); rot2 = true; } if (s.state === 'airborne' || s.plane.u > 600) break; await sleep(30); }
  await bot.releaseAll();
  s = await snap();
  check('second run: park, walk, board and lift off again', s.state === 'airborne', `liftoff at ${s.plane.kt.toFixed(0)} kt`);
} catch (e) {
  check('no exception', false, e.stack);
  await shot('failure.png').catch(() => {});
}
const enginWarn = warnings.filter((w) => /engine sound/i.test(w));
check('sound: no "engine sound unavailable" warning', enginWarn.length === 0, enginWarn.join(' | '));
if (!args.url) {
  const fetched = requests.filter((u) => !u.startsWith(base) && !u.startsWith('data:') && !u.startsWith('blob:'));
  check('policy: nothing fetched from anywhere else', fetched.length === 0, fetched.slice(0, 3).join(' '));
  const refused = [...errors, ...warnings].filter((m) => /Content Security Policy|Refused to/i.test(m));
  check('policy: nothing refused by the policy', refused.length === 0, refused.slice(0, 3).join(' | '));
  report.fileBytes = statSync(process.env.EDITION_FILE || join(here, '..', 'dist', 'short-approach', 'index.html')).size;
}
check('no page errors', errors.length === 0, errors.slice(0, 5).join(' | '));
report.browser = `Chromium ${browser.version()} (Playwright, headless, SwiftShader software WebGL), timescale ${TS}`;
const pass = results.filter((r) => r.ok).length;
log(`\n${pass}/${results.length} checks passed`);
log('report', JSON.stringify(report, null, 1));
writeFileSync(join(SHOTS, 'report.json'), JSON.stringify({ pass, total: results.length, results, report }, null, 1));
await browser.close();
if (srv) srv.close();
process.exit(pass === results.length ? 0 : 1);
