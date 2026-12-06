// Records an uncut cockpit capture of the prototype.
//   node civilian/first-circuit/tools/capture.cjs [scenario] [startSeconds] [durationSeconds] [width] [height]
// Defaults: wind change, t = 52–82 s, 1920×1080, 30 fps.
//
// How it is made (stated in the README alongside the video):
// - The browser runs the real prototype page. A scripted test pilot flies through the
//   real controls: press-and-drag mouse motion on the canvas, W/S held for throttle,
//   F/V pressed for flaps. No state is set directly.
// - The simulation runs continuously from the start of the approach. Every frame inside
//   the capture window is rendered and kept: nothing is cut, re-timed or composited.
// - This build container has no GPU, so frames are rendered offline in software at a
//   fixed 1/30 s simulation step and encoded at 30 fps. Playback speed equals sim speed.
// - No audio is recorded.
const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const { startStaticServer } = require('../../../scripts/static-server.cjs');
const { createDriver, LAUNCH_ARGS } = require('./browser-pilot.cjs');

const [scn = 'shift', start = '52', dur = '30', W = '1920', H = '1080'] = process.argv.slice(2);
const T0 = Number(start), T1 = T0 + Number(dur), FPS = 30;
const OUTDIR = path.resolve(__dirname, '../review');
const name = `first-circuit-${scn === 'shift' ? 'wind-change' : 'calm-air'}-${dur}s`;

(async () => {
  fs.mkdirSync(OUTDIR, { recursive: true });
  const server = await startStaticServer({ root: path.resolve(__dirname, '../../..'), port: 0 });
  const browser = await chromium.launch({ args: LAUNCH_ARGS });
  const page = await browser.newPage({ viewport: { width: Number(W), height: Number(H) } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${server.url}/civilian/first-circuit/index.html?capture=1&scenario=${scn}`);
  await page.waitForFunction(() => window.__fc && window.__fc.ready, null, { timeout: 120000 });
  await page.keyboard.press(scn === 'shift' ? '2' : '1');
  const drv = await createDriver(page);

  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '19', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(OUTDIR, `${name}.mp4`)]);
  ff.stderr.on('data', (d) => process.stderr.write(d));
  const telemetry = [];
  let t = 0, frames = 0;
  const started = Date.now();
  while (t < T1 - 1e-6) {
    const inWindow = t + 1 / FPS > T0 + 1e-6;
    const r = await drv.step(1 / FPS, inWindow);
    t += 1 / FPS;
    if (!inWindow) continue;
    const jpg = await page.screenshot({ type: 'jpeg', quality: 92 });
    if (!ff.stdin.write(jpg)) await new Promise((res) => ff.stdin.once('drain', res));
    frames++;
    const o = r.obs;
    if (frames % FPS === 1) {
      telemetry.push({ t: +t.toFixed(2), phase: o.phase, aglFt: +o.aglFt.toFixed(0), kcas: +o.cas.toFixed(1), vsFpm: +o.vsFpm.toFixed(0), throttle: +o.throttle.toFixed(2), flaps: +o.flaps.toFixed(0), bankDeg: +(o.bank * 57.3).toFixed(1), papiWhite: o.papi.filter((x) => x > 0.5).length, windShiftStartedAt: o.shiftStart, drag: o.drag });
      const eta = ((Date.now() - started) / frames) * ((T1 - T0) * FPS - frames) / 60000;
      console.log(`frame ${frames}/${(T1 - T0) * FPS}  t=${t.toFixed(1)}s  ${o.phase}  ${o.aglFt.toFixed(0)} ft  ${o.cas.toFixed(1)} kt  (~${eta.toFixed(0)} min left)`);
    }
    if (frames % (FPS * 5) === 1) await page.screenshot({ path: path.join(OUTDIR, `${name}-still-${String(Math.round(t)).padStart(3, '0')}s.jpg`), type: 'jpeg', quality: 88 });
  }
  ff.stdin.end();
  await new Promise((res) => ff.on('close', res));
  fs.writeFileSync(path.join(OUTDIR, `${name}.json`), JSON.stringify({
    scenario: scn, window: [T0, T1], fps: FPS, frames, size: [Number(W), Number(H)],
    method: 'Real page and input path; scripted test pilot; offline software rendering at fixed 1/30 s steps; every frame in the window kept; no audio.',
    errors, telemetry,
  }, null, 2));
  await browser.close(); await server.close();
  console.log(`wrote ${name}.mp4 (${frames} frames) with ${errors.length} page errors`);
})();
