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
//   node tests/capture.mjs clean  out/engine.mp4 --engines=v001,v002
//        one drive, one set of frames, the audio rendered once per engine with the same seed
//        (so the gravel, wind and everything else is sample-identical), each engine's level
//        trimmed so the clips match in integrated loudness, muxed to out/engine-<id>.mp4
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, rmSync, readdirSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const [mode = 'clean', out = 'shots/clips/clip.mp4', ...rest] = process.argv.slice(2);
const PROBE = out === '--probe' || rest.includes('--probe');
const AUDIO_ONLY = rest.includes('--audio-only');           // trace + wav, no frames
const STILLS = (rest.find((a) => a.startsWith('--stills=')) || '').slice(9).split(',').filter(Boolean).map(Number); // frames at these route metres only
const ENGINES = (rest.find((a) => a.startsWith('--engines=')) || '').slice(10).split(',').filter(Boolean);
const SEED = 20261208;
const W = 1280, H = 720;
const URL = process.env.TANGERINE_URL || 'http://localhost:4173/';

// where the pass starts and ends on the route (metres along the centreline)
const START_S = +(process.env.START_S || 2860), START_V = +(process.env.START_V || 14), PREROLL_S = 2.0, END_S = +(process.env.END_S || 3110);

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
const mem = { thr: false, tap: 0, acc: 0 };
// Feathering: a keyboard player holds a speed by pulsing W. The duty cycle follows the speed
// error and the pulses are short, so the smoothed throttle sits part-open (light load)
// instead of swinging between full load and a lift.
function feather(s, target) {
  const duty = Math.max(0, Math.min(0.9, 0.35 + (target - s.speed) * 0.35));
  mem.acc += duty;
  if (mem.acc >= 1) { mem.acc -= 1; return true; }
  return false;
}
const policy = {
  // CLEAN: on the gas down the run-in, lift and roll off to bend speed, feather through
  // on a tidy line, back on the gas once the exit opens.
  clean(st) {
    const { s } = st;
    const err = headingErr(s, st.a.x, st.a.z);
    let thr = false, brk = false;
    if (s.s < P('CL_LIFT', 2935)) thr = true;                     // on load down the run-in
    else if (s.s < 2972) { brk = s.speed > P('CL_V', 11) + 1.5; thr = s.speed < P('CL_V', 11) && feather(s, P('CL_V', 11)); }
    else if (s.s < P('CL_EXIT', 3030)) thr = feather(s, P('CL_V', 11));
    else thr = s.speed < 15 ? true : feather(s, 15);
    return { steer: pursuit(s, err, st.look), thr, brk };
  },
  // SLIDE: arrive faster on the gas, lift and flick the handbrake at turn-in, catch it with
  // opposite lock and hold the angle on the throttle, then straighten and let it hook up.
  slide(st) {
    const { s } = st;
    const err = headingErr(s, st.a.x, st.a.z);
    let steer = pursuit(s, err, st.look);
    let thr = false, brk = false, hb = false;
    const IN = P('SL_IN', 2980), TAP = P('SL_TAP', 0.55), OUT = P('SL_OUT', 3035);
    const LIFT = P('SL_LIFT', 10), COMMIT = P('SL_COMMIT', 25);
    if (s.s < IN - LIFT - COMMIT) thr = s.speed < P('SL_V', 15) - 1 ? true : feather(s, P('SL_V', 15));
    else if (s.s < IN - LIFT) thr = true;                            // on load into the braking point
    else if (s.s < IN) thr = false;                                  // lift: weight onto the nose, turn in
    else if (s.s < OUT) {
      if (mem.tap === 0) mem.tap = st.frame;
      const since = (st.frame - mem.tap) / 60;
      if (since < TAP) { hb = true; steer = Math.max(steer, P('SL_TURN', 1)); }
      else {
        steer = steer + st.beta * P('SL_K', 1.2);
        thr = Math.abs(st.beta) < P('SL_BMAX', 0.5);
      }
    } else { thr = s.speed < 15 ? true : feather(s, 15); steer = steer + st.beta * 1.5; }
    return { steer: Math.max(-1, Math.min(1, steer)), thr, brk, hb };
  },
};

// ---- run ----
await page.keyboard.press('Enter');
for (let i = 0; i < 400; i++) { const r = await step(6, false); if (r.s.state === 'driving') break; }
await page.evaluate(([s, v]) => window.__tangerine.place(s, v), [START_S, START_V]);

const framesDir = path.join(path.dirname(out), `frames-${mode}`);
if (!PROBE && !AUDIO_ONLY && !STILLS.length) { rmSync(framesDir, { recursive: true, force: true }); mkdirSync(framesDir, { recursive: true }); }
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
  const shot = (!PROBE && !AUDIO_ONLY && !STILLS.length && clip0 >= 0) || (STILLS.length && STILLS[0] <= st.s.s);
  st = await step(2, shot);
  if (shot && STILLS.length && process.env.HAZE) console.log(st.s.s.toFixed(0), JSON.stringify(await page.evaluate(() => {
    const { dust, camera } = window.__tangerine.fx; const out = { n: 0, front: 0, a: 0, size: 0, dist: 0, h: 0 };
    const f = new camera.position.constructor(); camera.getWorldDirection(f);
    for (let i = 0; i < dust.hang.length; i++) if (dust.hang[i] && dust.life[i] > 0) {
      out.n++; out.a += dust.attrAlpha[i]; out.size += dust.attrSize[i];
      const dx = dust.pos[i * 3] - camera.position.x, dy = dust.pos[i * 3 + 1] - camera.position.y, dz = dust.pos[i * 3 + 2] - camera.position.z;
      out.dist += Math.hypot(dx, dy, dz); out.h += dust.pos[i * 3 + 1] - camera.position.y + 1.6; if (dx * f.x + dy * f.y + dz * f.z > 0.5) out.front++;
    }
    for (const k of ['a', 'size', 'dist', 'h']) out[k] = +(out[k] / Math.max(1, out.n)).toFixed(2);
    return out;
  })));
  if (shot && STILLS.length) { writeFileSync(out.replace(/\.mp4$/, `.still-${STILLS.shift()}.jpg`), Buffer.from(st.img.split(',')[1], 'base64')); }
  else if (shot) { writeFileSync(path.join(framesDir, String(nShot++).padStart(5, '0') + '.jpg'), Buffer.from(st.img.split(',')[1], 'base64')); }
  if (AUDIO_ONLY && clip0 >= 0) nShot += 1;
  if (st.s.s > 2866 && st.s.s < 3120) { maxBeta = Math.max(maxBeta, Math.abs(st.beta)); maxSlide = Math.max(maxSlide, st.slideV); maxD = Math.max(maxD, Math.abs(st.s.d)); }
  const line = `t=${((st.frame - pre0) / 60).toFixed(2)} s=${st.s.s.toFixed(1)} d=${st.s.d.toFixed(2)} v=${st.s.speed.toFixed(1)} g=${st.s.gear} rpm=${Math.round(st.s.rpm)} load=${st.s.load.toFixed(2)} thr=${st.s.throttle.toFixed(2)} st=${st.s.inputSteer.toFixed(2)} beta=${(st.beta * 57.3).toFixed(0)} slide=${st.slideV.toFixed(2)} keys=${[...held].join('')}`;
  trace.push(line);
  if (PROBE && k % 6 === 0) console.log(line);
  if (st.s.s > END_S || st.s.upright < 0.5) break;
}
await up('KeyW'); await up('KeyS'); await up('KeyA'); await up('KeyD'); await up('Space');
const clip1 = st.frame;
console.log(JSON.stringify({ mode, frames: clip1 - clip0, seconds: ((clip1 - clip0) / 60).toFixed(2), maxBetaDeg: +(maxBeta * 57.3).toFixed(1), maxSlide: +maxSlide.toFixed(2), maxD: +maxD.toFixed(2), upright: st.s.upright > 0.5 }));
if (PROBE || STILLS.length || (STILLS.length === 0 && rest.some((a) => a.startsWith('--stills=')))) { await browser.close(); process.exit(0); }

writeFileSync(out.replace(/\.mp4$/, '.trace.txt'), trace.join('\n') + '\n');
writeFileSync(out.replace(/\.mp4$/, '.meta.json'), JSON.stringify({ mode, startS: START_S, preroll: (clip0 - pre0) / 60, frames30: nShot, url: URL + '?capture', viewport: [W, H] }, null, 1));
const trim = ((clip0 + 2 - pre0) / 60).toFixed(4); // frame k shows game time clip0 + 2(k+1)
const clipSecs = String(nShot / 30);
const ff = (args) => execFileSync('/usr/bin/ffmpeg', ['-y', '-loglevel', 'error', ...args]);
// integrated loudness (EBU R128) of a WAV, from ffmpeg's ebur128 filter
const lufsOf = (wav) => {
  const r = spawnSync('/usr/bin/ffmpeg', ['-hide_banner', '-nostats', '-i', wav, '-af', 'ebur128=framelog=quiet', '-f', 'null', '-'], { encoding: 'utf8' });
  const m = /I:\s+(-?[\d.]+) LUFS/.exec(r.stderr); return m ? +m[1] : NaN;
};
// audio from the start of the preroll (so the ambience has settled), trimmed to the clip
async function renderAudio(base, opts) {
  const res = await page.evaluate(([a, b, o]) => window.__tangerine.capAudio(a, b, o), [pre0, clip1, opts]);
  const wavPath = base + '.wav';
  writeFileSync(wavPath, Buffer.from(res.wav, 'base64'));
  ff(['-ss', trim, '-i', wavPath, '-t', clipSecs, base + '.clip.wav']);
  return { ...res, wavPath, clipWav: base + '.clip.wav' };
}
const mux = (wavPath, mp4) => ff(['-framerate', '30', '-i', path.join(framesDir, '%05d.jpg'),
  '-ss', trim, '-i', wavPath, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'medium',
  '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', mp4]);

if (ENGINES.length) {
  const base = out.replace(/\.mp4$/, '');
  // 1) the same mix with each engine silenced: everything else must come out sample-identical
  const silent = [];
  for (const id of ENGINES) silent.push(await renderAudio(`${base}-${id}-noengine`, { engine: id, engineTrim: 0, seed: SEED }));
  const pcm = silent.map((r) => Buffer.from(r.wav, 'base64'));
  let diff = 0; for (let i = 44; i < Math.min(pcm[0].length, pcm[1].length); i += 2) diff = Math.max(diff, Math.abs(pcm[0].readInt16LE(i) - pcm[1].readInt16LE(i)));
  // 2) each engine, trimmed to the first one's integrated loudness
  const report = { seed: SEED, trimSeconds: +trim, clipSeconds: +clipSecs, gravelOnlyMaxSampleDiff: diff, engines: {} };
  let target = null;
  for (const id of ENGINES) {
    let t = 1, r, L;
    for (let it = 0; it < 6; it++) {
      r = await renderAudio(`${base}-${id}`, { engine: id, engineTrim: t, seed: SEED });
      L = lufsOf(r.clipWav);
      if (target === null) { target = L; break; }
      if (Math.abs(L - target) <= 0.2) break;
      t *= Math.pow(10, (target - L) / 20);
    }
    report.engines[id] = { engineTrim: +t.toFixed(4), lufs: L, peak: +r.peak.toFixed(3), events: r.events.filter((e) => e[1] !== 'stone').map((e) => [+(e[0] - +trim).toFixed(2), e[1]]), stones: r.events.filter((e) => e[1] === 'stone').length };
    writeFileSync(`${base}-${id}.events.json`, JSON.stringify({ trim: +trim, events: r.events, slipEnv: r.slipTrace }));
  }
  await browser.close();
  for (const id of ENGINES) mux(`${base}-${id}.wav`, `${base}-${id}.mp4`);
  writeFileSync(`${base}.compare.json`, JSON.stringify(report, null, 1));
  console.log(JSON.stringify(report, null, 1));
  process.exit(0);
}

const { wav, peak, calls, events, slipTrace } = await page.evaluate(([a, b]) => window.__tangerine.capAudio(a, b), [pre0, clip1]);
const wavPath = out.replace(/\.mp4$/, '.wav');
writeFileSync(wavPath, Buffer.from(wav, 'base64'));
writeFileSync(out.replace(/\.mp4$/, '.events.json'), JSON.stringify({ trim: (clip0 + 2 - pre0) / 60, events, slipEnv: slipTrace }));
console.log(`audio: peak ${peak.toFixed(3)}, ${calls} logged calls`);
await browser.close();
if (!AUDIO_ONLY) mux(wavPath, out);
ff(['-ss', trim, '-i', wavPath, '-t', clipSecs, wavPath.replace(/\.wav$/, '.clip.wav')]);
console.log('wrote', AUDIO_ONLY ? wavPath : out, nShot, 'frames');
