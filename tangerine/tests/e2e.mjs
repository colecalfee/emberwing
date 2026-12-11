// End-to-end check in a real Chromium session, driven by real key events.
// Usage: node tangerine/tests/e2e.mjs [--phases=all|quick] [--url=http://localhost:4173]
// Needs the server running (node tangerine/serve.mjs) and Playwright installed.
import { createRequire } from 'node:module';
import { makeBot } from './bot.mjs';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright'); // resolves a repo-level or global install

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const URL = (args.url || 'http://localhost:4173') + '/?timescale=' + (args.timescale || '0.3');
const PHASES = args.phases || 'all';
const SHOTS = args.shots || join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', 'e2e');
mkdirSync(SHOTS, { recursive: true });

const results = [];
const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0).padStart(4)}s]`, ...a);
function check(name, ok, detail = '') { results.push({ name, ok: !!ok, detail }); log(ok ? 'PASS' : 'FAIL', name, detail); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});
const context = await browser.newContext({ viewport: { width: Number(args.w || 480), height: Number(args.h || 270) } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const bot = await makeBot(page, log);
const snap = bot.snap;
const waitState = async (st, ms = 60000) => {
  const t = Date.now();
  while (Date.now() - t < ms) { const s = await snap(); if (s.state === st) return s; await sleep(60); }
  throw new Error('timeout waiting for state ' + st);
};
// wait for an amount of *game* time
const gameWait = async (seconds) => {
  const start = await page.evaluate(() => window.__tangerine.G.time);
  while ((await page.evaluate(() => window.__tangerine.G.time)) - start < seconds) await sleep(40);
};

try {
  // ---- A. launch ----
  await page.goto(URL);
  await page.waitForFunction(() => window.__tangerine && window.__tangerine.G.state === 'title', null, { timeout: 120000 });
  let s = await snap();
  check('launch: title shown, no page errors', s.state === 'title' && s.hudVisible.includes('title') && errors.length === 0, errors.join(' | '));
  check('launch: no audio before first interaction', s.audioState === 'none');
  check('launch: the standard car is the default (no turbo, no nitrous)', s.config === 'na' && s.boost === 0 && !s.nitroOn, `config=${s.config}`);
  await sleep(800);
  await page.screenshot({ path: join(SHOTS, '01-car-in-daylight.png') });

  // ---- B. inspect ----
  await page.keyboard.press('KeyI');
  await sleep(300);
  s = await snap();
  check('inspect: opens with I', s.state === 'inspect' && s.hudVisible.includes('inspect'));
  check('audio: starts on first key and only ambience (engine silent)', s.audioState === 'running' && (s.engineGain ?? 0) < 0.01, `ctx=${s.audioState} eng=${s.engineGain}`);
  await page.keyboard.down('ArrowLeft'); await gameWait(0.6); await page.keyboard.up('ArrowLeft');
  await page.keyboard.press('Digit2'); await gameWait(1.2);
  await page.screenshot({ path: join(SHOTS, 'inspect-tyre.png') });
  await page.keyboard.press('Digit3'); await gameWait(1.2);
  await page.screenshot({ path: join(SHOTS, 'inspect-cabin.png') });
  await page.keyboard.press('Digit1'); await gameWait(0.6);
  await page.keyboard.press('KeyI');
  await sleep(200);
  check('inspect: I returns to the opening', (await snap()).state === 'title');

  // ---- C. start ----
  const startWall = Date.now();
  const startGame = await page.evaluate(() => window.__tangerine.G.time);
  await page.keyboard.press('Enter');
  await waitState('driving', 30000);
  const startDelay = (await page.evaluate(() => window.__tangerine.G.time)) - startGame;
  check('start: one key (Enter) to driving', true, `driving after ${startDelay.toFixed(2)} s of game time`);
  void startWall;

  // ---- D. throttle, brake, reverse ----
  await page.keyboard.down('KeyW'); await gameWait(3.0); await page.keyboard.up('KeyW');
  s = await snap();
  const vMax = s.speed;
  check('drive: throttle accelerates', vMax > 8, `speed ${vMax.toFixed(1)} m/s after 3 s`);
  await page.keyboard.down('KeyS');
  let tStop = 0;
  const tb = await page.evaluate(() => window.__tangerine.G.time);
  while (true) { s = await snap(); if (s.speed < 0.3 && !tStop) tStop = (await page.evaluate(() => window.__tangerine.G.time)) - tb; if (s.gear === -1 && s.fwd < -0.8) break; await sleep(50); if ((await page.evaluate(() => window.__tangerine.G.time)) - tb > 12) break; }
  check('drive: braking stops the car', tStop > 0, `from ${vMax.toFixed(1)} m/s to rest in ${tStop.toFixed(2)} s`);
  check('drive: holding brake at rest engages reverse and backs up', s.gear === -1 && s.fwd < -0.8, `gear=${s.gear} fwd=${s.fwd.toFixed(2)}`);
  await page.keyboard.up('KeyS');
  await page.keyboard.down('KeyW'); await gameWait(1.0);
  s = await snap();
  await page.keyboard.up('KeyW');
  check('drive: W from reverse brakes then selects first gear', s.gear === 1, `gear=${s.gear}`);
  await page.keyboard.down('KeyS'); await gameWait(1.5); await page.keyboard.up('KeyS');

  // ---- E. parking cannot trigger on the course ----
  await gameWait(0.5);
  await page.keyboard.press('KeyE');
  await gameWait(0.4);
  s = await snap();
  check('park: E on the course does nothing', s.state === 'driving' && !s.transitions.includes('parked') && !/Switch off/.test(s.prompt), `state=${s.state} prompt="${s.prompt}"`);

  // ---- F. off course and recover ----
  // turn off the road, then drive straight away from it (holding full lock and full throttle for
  // long now spins the rear wheels and the car circles instead of leaving)
  await page.keyboard.down('KeyW'); await page.keyboard.down('KeyA');
  await gameWait(1.8);
  await page.keyboard.up('KeyA'); await gameWait(5.5); await page.keyboard.up('KeyW');
  s = await snap();
  const offDist = s.dist;
  await page.keyboard.press('KeyR');
  await gameWait(0.8);
  s = await snap();
  check('recover: R returns the car to the road at rest', offDist > 8 && s.dist < 1 && s.speed < 0.5 && s.upright > 0.95, `was ${offDist.toFixed(1)} m off; now ${s.dist.toFixed(2)} m, speed ${s.speed.toFixed(2)}`);

  // ---- G. focus loss with keys held ----
  await page.keyboard.down('KeyW'); await page.keyboard.down('KeyD');
  await gameWait(1.0);
  const other = await context.newPage();
  await other.goto('about:blank');
  await other.bringToFront();
  await sleep(500);
  let hidden = await page.evaluate(() => document.hidden);
  if (!hidden) { await page.evaluate(() => window.dispatchEvent(new Event('blur'))); }
  await sleep(300);
  s = await snap();
  check('focus: losing focus pauses and clears held input', s.paused && s.heldKeys.length === 0 && s.hudVisible.includes('pause'), `hiddenEvent=${hidden} paused=${s.paused} held=${s.heldKeys}`);
  const vPaused = s.speed;
  await page.bringToFront();
  await other.close();
  await sleep(300);
  // W and D are still physically down in the driver; resume and confirm nothing moves
  await page.keyboard.press('Enter');
  await gameWait(1.5);
  s = await snap();
  check('focus: on return, still-held keys do not accelerate or steer', !s.paused && s.throttle < 0.02 && Math.abs(s.inputSteer) < 0.01 && s.speed <= vPaused + 0.05, `throttle=${s.throttle.toFixed(3)} steer=${s.inputSteer.toFixed(3)} speed ${vPaused.toFixed(2)} → ${s.speed.toFixed(2)} m/s (coasting)`);
  await page.keyboard.up('KeyW'); await page.keyboard.up('KeyD');

  // ---- mute and reduced motion ----
  await page.keyboard.press('KeyM');
  await gameWait(0.4);
  s = await snap();
  check('mute: M silences the master bus', s.muted && s.masterGain < 0.02, `gain=${s.masterGain}`);
  await page.keyboard.press('KeyN');
  await sleep(100);
  check('reduced motion: N toggles it', (await snap()).reduced === true);

  if (PHASES === 'quick') throw new Error('__quick_done__');

  // ---- H. the whole run by keyboard ----
  log('full drive from the start of the route (keyboard bot)…');
  await page.keyboard.press('KeyN'); // back to full motion for the drive screenshots
  await page.evaluate(() => window.__tangerine.place(36, 0));
  const stats = {};
  // crest screenshot helper runs alongside
  let crestShot = false;
  const watcher = (async () => {
    while (!crestShot) {
      const q = await snap();
      if (q.state !== 'driving') { await sleep(100); continue; }
      if (q.s > q.route.crest + 22) { await page.screenshot({ path: join(SHOTS, '02-first-sight-of-the-hangar.png') }); crestShot = true; log('crest screenshot at s=' + q.s.toFixed(0)); }
      await sleep(40);
    }
  })();
  await bot.driveRoute({ stats });
  crestShot = true; await watcher;
  s = await snap();
  check('run: drove the authored route to the basin', s.s > s.route.end - 40, `driveTime ${s.driveTime.toFixed(0)} s (game), max ${stats.maxSpeed?.toFixed(1)} m/s, max lateral ${stats.maxD?.toFixed(1)} m`);
  check('run: hangar first counted as seen only past the crest', s.seenHangar);
  await bot.parkInBox();
  s = await snap();
  check('arrive: parked on the apron offers the switch-off prompt', /Switch off/.test(s.prompt), `prompt="${s.prompt}"`);
  await page.keyboard.press('KeyE');
  await gameWait(0.3);
  s = await snap();
  check('arrive: E switches the engine off (once)', s.state === 'parked' && !s.engineOn && s.transitions.filter((x) => x === 'parked').length === 1);
  await gameWait(1.2);
  check('arrive: engine sound fades after switch-off', (await snap()).engineGain < 0.02);
  await page.keyboard.press('KeyE');
  await waitState('onfoot', 20000);
  check('arrive: E steps out into first person', true);
  await bot.walkTo(() => page.evaluate(() => window.__tangerine.hangarDoor()), 3);
  await gameWait(0.6);
  s = await snap();
  check('board: at the hangar door, interior light/sound not yet engaged', s.interior < 0.5, `interior=${s.interior.toFixed(2)}`);
  await page.screenshot({ path: join(SHOTS, 'hangar-threshold.png') });
  await bot.walkTo(() => page.evaluate(() => window.__tangerine.planeDoor()), 1.6);
  s = await snap();
  check('board: inside, interior light/sound engaged and prompt at the plane door', /Board/.test(s.prompt) && s.interior > 0.8, `prompt="${s.prompt}" interior=${s.interior.toFixed(2)}`);
  await page.keyboard.press('KeyE');
  await waitState('takeoff', 30000);
  s = await snap();
  check('board: E boards; straight into the cockpit', s.camMode === 'cockpit' && s.cockpitVisible, `cam=${s.camMode}`);
  // Short Approach: W is the throttle lever (it stays up), ↓ is the stick (pull), A/D steer on the ground
  const takeOff = async () => {
    await page.keyboard.down('KeyW');
    let rotated = false, liftShot = false;
    const tt = Date.now();
    while (Date.now() - tt < 6 * 60 * 1000) {
      s = await snap();
      if (s.plane.lever > 0.98) await page.keyboard.up('KeyW');
      if (!rotated && /Ease back/.test(s.prompt)) { await page.keyboard.down('ArrowDown'); rotated = true; log('rotating at', s.plane.kt.toFixed(0), 'kt'); }
      if (s.state === 'airborne' && !liftShot && s.plane.agl > 2.5) { await page.screenshot({ path: join(SHOTS, '03-liftoff.png') }); liftShot = true; }
      if (s.state === 'airborne' && s.plane.agl > 4) break;
      await sleep(50);
    }
    await page.keyboard.up('ArrowDown'); await page.keyboard.up('KeyW');
    return rotated;
  };
  const rotated = await takeOff();
  check('takeoff: player rotation lifts the plane off', s.transitions.includes('airborne') && rotated, `lift at u=${s.plane.liftU.toFixed(0)} m`);
  await gameWait(4.0);
  s = await snap();
  check('flight: free flight continues; no ending card', s.state === 'airborne' && !s.hudVisible.includes('end') && s.plane.agl > 4, `agl ${s.plane.agl.toFixed(0)} m`);
  await page.keyboard.press('KeyC'); await page.keyboard.press('KeyC');
  await gameWait(2.0);
  await page.screenshot({ path: join(SHOTS, 'view-back-end.png') });
  s = await snap();
  check('flight: C twice looks back', s.camMode === 'viewBack');
  const tr = s.transitions;
  const once = ['parked', 'exiting', 'onfoot', 'boarding', 'takeoff', 'airborne'].every((k) => tr.filter((x) => x === k).length === 1);
  check('state: each handoff happened exactly once', once, tr.join(' → '));

  // ---- I/J. replays ----
  for (let r = 1; r <= 2; r++) {
    await page.keyboard.press('Enter');
    await sleep(150);
    s = await snap();
    const leftovers = s.hudVisible.filter((k) => ['end', 'toast', 'prompt', 'pause', 'inspect'].includes(k));
    check(`replay ${r}: Enter restarts at the car with clean UI and state`, (s.state === 'starting' || s.state === 'driving') && leftovers.length === 0 && s.plane.u === -7.2 && !s.plane.on && Math.abs(s.plane.agl) < 0.05 && Math.abs(s.s - 36) < 2 && s.driveTime < 1,
      `state=${s.state} leftovers=${leftovers} plane.u=${s.plane.u} s=${s.s.toFixed(1)}`);
    check(`replay ${r}: plane and engine audio silent, mute kept`, (s.planeGain ?? 0) < 0.02 && s.muted && s.masterGain < 0.02, `plane=${s.planeGain} master=${s.masterGain}`);
    await waitState('driving', 20000);
    // shortcut for the replays only: test hook places the car near the end of the route
    await page.evaluate(() => window.__tangerine.place(window.__tangerine.snapshot().route.end - 70, 10));
    await bot.driveRoute({});
    await bot.parkInBox();
    await page.keyboard.press('KeyE'); await gameWait(1.0);
    await page.keyboard.press('KeyE'); await waitState('onfoot', 20000);
    await bot.walkTo(() => page.evaluate(() => window.__tangerine.hangarDoor()), 3);
    await bot.walkTo(() => page.evaluate(() => window.__tangerine.planeDoor()), 1.6);
    await page.keyboard.press('KeyE'); await waitState('takeoff', 30000);
    await takeOff();
    s = await snap();
    const tr2 = s.transitions;
    check(`replay ${r}: full handoff sequence again, each once`, s.state === 'airborne' && ['parked', 'onfoot', 'takeoff', 'airborne'].every((k) => tr2.filter((x) => x === k).length === r + 1), `replays=${s.replays}`);
  }
} catch (e) {
  if (e.message !== '__quick_done__') { check('no exception', false, e.stack); await page.screenshot({ path: join(SHOTS, 'failure.png') }).catch(() => {}); }
}
check('no page errors during the session', errors.length === 0, errors.slice(0, 5).join(' | '));
const pass = results.filter((r) => r.ok).length;
log(`\n${pass}/${results.length} checks passed`);
await browser.close();
process.exit(pass === results.length ? 0 : 1);
