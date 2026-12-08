// Renders the engine voice alone, offline, straight from the synthesis code (no browser).
//   node tests/sim/engine-render.mjs steady <rpm> <load> <seconds> out.f32   [--turbo=0..1] [--nitro=1]
//   node tests/sim/engine-render.mjs sweep  <rpm0> <rpm1> <load> <seconds> out.f32
// Output: raw 32-bit float stereo at 48 kHz (interleaved). CORE=<path> picks another build of the synthesis.
import { writeFileSync } from 'node:fs';
const { Flat6Core } = await import(process.env.CORE || '../../src/flat6-core.js');
const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const opt = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('=')));
const [mode] = args;
const sr = 48000;
const core = new Flat6Core(sr, 12345);
let secs, ctl;
if (mode === 'steady') { const rpm = +args[1], load = +args[2]; secs = +args[3]; ctl = () => [rpm, load]; }
else { const r0 = +args[1], r1 = +args[2], load = +args[3]; secs = +args[4]; ctl = (t) => [r0 + (r1 - r0) * Math.min(1, t / (secs - 0.5)), load]; }
const out = args[args.length - 1];
const N = Math.floor(secs * sr), L = new Float32Array(N), R = new Float32Array(N);
const ex = { turbo: opt.turbo !== undefined ? 1 : 0, boost: +(opt.turbo || 0), nitro: +(opt.nitro || 0) };
// settle for a second first
const tmpL = new Float32Array(128), tmpR = new Float32Array(128);
const [rs, ls] = ctl(0);
for (let i = 0; i < sr / 128; i++) core.process(tmpL, tmpR, rs, ls, true, 0, 128, ex);
for (let i = 0; i < N; i += 128) { const [rpm, load] = ctl(i / sr); core.process(L, R, rpm, load, true, i, Math.min(N, i + 128), ex); }
const inter = new Float32Array(N * 2);
for (let i = 0; i < N; i++) { inter[2 * i] = L[i]; inter[2 * i + 1] = R[i]; }
writeFileSync(out, Buffer.from(inter.buffer));
