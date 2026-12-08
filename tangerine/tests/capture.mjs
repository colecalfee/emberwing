// Records an uncut pass through the loose bend with game audio.
// The container cannot run the game in real time, so the page is opened with ?capture:
// game time advances exactly 1/60 s per step, the keyboard driver below reads the state
// after each step and presses keys through CDP, every second frame is grabbed from the
// canvas, and every sound call is logged. The log is then played through the same Audio
// class into an OfflineAudioContext and muxed with the frames by ffmpeg.
//
//   node tests/capture.mjs clean  out/clean.mp4
//   node tests/capture.mjs slide  out/slide.mp4
//   node tests/capture.mjs slide  --probe        (no frames: prints a per-step trace)
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, rmSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const [mode = 'clean', out = 'shots/clips/clip.mp4', ...rest] = process.argv.slice(2);
const PROBE = out === '--probe' || rest.includes('--probe');
const W = 1280, H = 720;
const URL = process.env.TANGERINE_URL || 'http://localhost:4173/';

// where the pass starts and ends on the route (metres along the centreline)
const START_S = +(process.env.START_S || 2800), PREROLL_S = 2.0, END_S = +(process.env.END_S || 3160);

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await page.goto(URL + '?capture');
await page.waitForFunction(() => window.__tangerine && window.__tangerine.G.state === 'title', null, { timeout: 180000 });

const held = new Set();
const down = async (k) => { if (!held.has(k)) { held.add(k); await page.keyboard.down(k); } };
const up = async (k) => { if (held.has(k)) { held.delete(k); await page.keyboard.up(k); } };

// step n frames, return the state the driver needs (and a frame if asked)
async function step(n, shot) {
  return page.evaluate(({ n, shot, W, H }) => {
    const T = window.__tangerine;
    const img = T.capStep(n, shot, W, H);
    const s = T.snapshot(), p = T.phys;
    const look = 7 + s.speed * 0.55;
    // rear slide in m/s, the same measure the audio uses
    let slideV = 0;
    for (const w of p.wheels) if (!w.front && w.contact) slideV += 0.5 * (p.speed * Math.sin(Math.max(0, Math.min(1.2, w.latSlip) - w.props.peak * 0.8)) + Math.max(0, Math.min(2, w.longSlip) - 0.6) * 0.8);
    // body slip angle: velocity vs heading
    const vf = p.vel.x * s.fx + p.vel.z * s.fz, vr = p.vel.x * -s.fz + p.vel.z * s.fx;
    return { img, s, look, slideV, beta: Math.atan2(vr, Math.max(0.5, Math.abs(vf))), yawRate: p.angVel.y, frame: T.capMark(),
      a: T.routeAhead(s.s, look), far: T.routeAhead(s.s, 25 + s.speed * 1.6) };
  }, { n, shot, W, H });
}

function headingErr(s, tx, tz) {
  const dx = tx - s.x, dz = tz - s.z, l = Math.hypot(dx, dz) || 1;
  return Math.atan2((dx * -s.fz + dz * s.fx) / l, (dx * s.fx + dz * s.fz) / l);
}
// same pursuit as the e2e bot: work out the wheel angle, tap/hold until the game's steer matches
async function steerWant(s, want) {
  const cur = s.inputSteer;
  if (want > cur + 0.05) { await up('KeyA'); await down('KeyD'); }
  else if (want < cur - 0.05) { await up('KeyD'); await down('KeyA'); }
  else { await up('KeyA'); await up('KeyD'); }
}
function pursuit(s, err, look) {
  const sp = Math.abs(s.fwd);
  const maxSteer = Math.min(0.56 / (1 + sp / 14), (1.5 * 0.85 * 9.81 * 2.3) / Math.max(1, sp * sp) + 0.06);
  return Math.max(-1, Math.min(1, Math.atan2(2 * 2.3 * Math.sin(err), look) / maxSteer));
}
async function pedals(s, thr, brk, hb) {
  if (hb) await down('Space'); else await up('Space');
  if (thr) await down('KeyW'); else await up('KeyW');
  if (brk) await down('KeyS'); else await up('KeyS');
}

// ---- the two drivers ----
// CLEAN: brake on the run-in to bend speed, hold a tidy line, roll on the throttle on exit.
// SLIDE: arrive hot, lift at turn-in so the rear steps out, catch it with opposite lock,
//        drive it through on the throttle, then straighten and hook up.
const P = (k, d) => (process.env[k] !== undefined ? +process.env[k] : d);
const mem = { thr: false, tap: 0 };
// speed hold with hysteresis, so the throttle is held or released for a while, not chattered
function hold(s, target, band = 1.2) {
  if (mem.thr && s.speed > target + 0.3) mem.thr = false;
  else if (!mem.thr && s.speed < target - band) mem.thr = true;
  return mem.thr;
}
const policy = {
  clean(st) {
    const { s } = st;
    const err = headingErr(s, st.a.x, st.a.z);
    const target = s.s < 2900 ? 17 : s.s < 3045 ? P('CL_V', 11) : 15;
    const thr = hold(s, target);
    return { steer: pursuit(s, err, st.look), thr, brk: !thr && s.speed > target + 1.8 };
  },
  slide(st) {
    const { s } = st;
    const err = headingErr(s, st.a.x, st.a.z);
    let steer = pursuit(s, err, st.look);
    let thr = false, brk = false, hb = false;
    const IN = P('SL_IN', 2984), TAP = P('SL_TAP', 0.55), OUT = P('SL_OUT', 3035);
    if (s.s < IN) { thr = hold(s, P('SL_V', 15.5), 0.8); }
    else if (s.s < OUT) {
      // lift and flick the handbrake at turn-in, then catch it: opposite lock against the
      // body slip angle, and the throttle holds the angle while it stays under ~25 degrees
      if (mem.tap === 0) mem.tap = st.frame;
      const since = (st.frame - mem.tap) / 60;
      if (since < TAP) { hb = true; steer = Math.max(steer, P('SL_TURN', 1)); }
      else {
        steer = steer + st.beta * P('SL_K', 1.2);
        thr = Math.abs(st.beta) < P('SL_BMAX', 0.5);
      }
    } else { thr = hold(s, 15); steer = steer + st.beta * 1.5; }
    return { steer: Math.max(-1, Math.min(1, steer)), thr, brk, hb };
  },
};

// ---- run ----
await page.keyboard.press('Enter');
for (let i = 0; i < 400; i++) { const r = await step(6, false); if (r.s.state === 'driving') break; }
await page.evaluate((s) => window.__tangerine.place(s, 19), START_S);

const framesDir = path.join(path.dirname(out), `frames-${mode}`);
if (!PROBE) { rmSync(framesDir, { recursive: true, force: true }); mkdirSync(framesDir, { recursive: true }); }
const pre0 = await page.evaluate(() => window.__tangerine.capMark());
let clip0 = -1, nShot = 0, maxBeta = 0, maxSlide = 0, maxD = 0;
const trace = [];
let st = await step(1, false);
for (let k = 0; k < 60 * 60; k++) {
  const elapsed = (st.frame - pre0) / 60;
  if (clip0 < 0 && elapsed >= PREROLL_S) clip0 = st.frame;
  const c = policy[mode](st);
  await steerWant(st.s, c.steer);
  await pedals(st.s, c.thr, c.brk, c.hb);
  const shot = !PROBE && clip0 >= 0;
  st = await step(2, shot);
  if (shot) { writeFileSync(path.join(framesDir, String(nShot++).padStart(5, '0') + '.jpg'), Buffer.from(st.img.split(',')[1], 'base64')); }
  if (st.s.s > 2866 && st.s.s < 3120) { maxBeta = Math.max(maxBeta, Math.abs(st.beta)); maxSlide = Math.max(maxSlide, st.slideV); maxD = Math.max(maxD, Math.abs(st.s.d)); }
  const line = `t=${((st.frame - pre0) / 60).toFixed(2)} s=${st.s.s.toFixed(1)} d=${st.s.d.toFixed(2)} v=${st.s.speed.toFixed(1)} g=${st.s.gear} thr=${st.s.throttle.toFixed(2)} st=${st.s.inputSteer.toFixed(2)} beta=${(st.beta * 57.3).toFixed(0)} slide=${st.slideV.toFixed(2)} keys=${[...held].join('')}`;
  trace.push(line);
  if (PROBE && k % 6 === 0) console.log(line);
  if (st.s.s > END_S || st.s.upright < 0.5) break;
}
await up('KeyW'); await up('KeyS'); await up('KeyA'); await up('KeyD'); await up('Space');
const clip1 = st.frame;
console.log(JSON.stringify({ mode, frames: clip1 - clip0, seconds: ((clip1 - clip0) / 60).toFixed(2), maxBetaDeg: +(maxBeta * 57.3).toFixed(1), maxSlide: +maxSlide.toFixed(2), maxD: +maxD.toFixed(2), upright: st.s.upright > 0.5 }));
if (PROBE) { await browser.close(); process.exit(0); }

writeFileSync(out.replace(/\.mp4$/, '.trace.txt'), trace.join('\n') + '\n');
writeFileSync(out.replace(/\.mp4$/, '.meta.json'), JSON.stringify({ mode, startS: START_S, preroll: (clip0 - pre0) / 60, frames30: nShot, url: URL + '?capture', viewport: [W, H] }, null, 1));
// audio from the start of the preroll (so the ambience has settled), trimmed to the clip
const { wav, peak, calls } = await page.evaluate(([a, b]) => window.__tangerine.capAudio(a, b), [pre0, clip1]);
const wavPath = out.replace(/\.mp4$/, '.wav');
writeFileSync(wavPath, Buffer.from(wav, 'base64'));
console.log(`audio: peak ${peak.toFixed(3)}, ${calls} logged calls`);
await browser.close();
const trim = ((clip0 + 2 - pre0) / 60).toFixed(4); // frame k shows game time clip0 + 2(k+1)
execFileSync('/usr/bin/ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', path.join(framesDir, '%05d.jpg'),
  '-ss', trim, '-i', wavPath, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'medium',
  '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', out]);
execFileSync('/usr/bin/ffmpeg', ['-y', '-loglevel', 'error', '-ss', trim, '-i', wavPath, '-t', String(nShot / 30), wavPath.replace(/\.wav$/, '.clip.wav')]);
console.log('wrote', out, nShot, 'frames', readdirSync(framesDir).length);
