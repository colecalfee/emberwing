// The loose bend, driven headless by the same two keyboard drivers the clips are recorded with.
//   node --import ./tests/sim/three-loader.mjs tests/sim/bend.mjs slide [--trace=1] [--config=turbo]
import { makeSim } from './harness.mjs';
import { makeDrivers } from '../drivers.mjs';
const mode = process.argv[2] || 'clean';
const arg = Object.fromEntries(process.argv.slice(3).map((a) => a.replace(/^--/, '').split('=')));
const { policy } = makeDrivers((k, d) => (process.env[k] !== undefined ? +process.env[k] : d));
const PULL = mode === 'pull';
const sim = makeSim({ s: +(process.env.START_S || (PULL ? 520 : 2860)), speed: +(process.env.START_V || (PULL ? 4 : 14)), config: arg.config || 'na' });
let over = 0, frame = 0, maxB = 0, maxD = 0, slideT = 0, maxSpin = 0, tIn = -1, minV = 99;
const rows = [];
for (let k = 0; k < 60 * 40; k++) {
  const s = sim.snap(), look = 7 + s.speed * 0.55;
  const st = { s, look, a: sim.routeAhead(s.s, look), beta: s.beta, frame };
  const c = policy[mode](st);
  sim.keys.delete('A'); sim.keys.delete('D');
  if (c.steer > s.inputSteer + 0.05) sim.keys.add('D'); else if (c.steer < s.inputSteer - 0.05) sim.keys.add('A');
  for (const [key, on] of [['W', c.thr], ['S', c.brk], ['Space', c.hb]]) { if (on) sim.keys.add(key); else sim.keys.delete(key); }
  sim.step(); sim.step(); frame += 2;
  const n = sim.snap(), p = sim.phys;
  if (n.s > 2866 && n.s < 3120) { maxB = Math.max(maxB, Math.abs(n.beta)); maxD = Math.max(maxD, Math.abs(n.d)); if (Math.abs(n.beta) > 0.21) slideT += 1 / 30; if (n.s > 2975) over = Math.max(over, n.beta); maxSpin = Math.max(maxSpin, p.wheels[2].slipV); if (n.s > 2975 && n.s < 3040) minV = Math.min(minV, n.speed); }
  rows.push(`t=${(frame / 60).toFixed(2)} s=${n.s.toFixed(1)} d=${n.d.toFixed(2)} v=${n.speed.toFixed(1)} g=${n.gear} rpm=${Math.round(n.rpm)} thr=${p.throttle.toFixed(2)} st=${n.inputSteer.toFixed(2)} δ=${(p.steer * 57.3).toFixed(0)} beta=${(n.beta * 57.3).toFixed(0)} spin=${p.wheels[2].slipV.toFixed(1)} keys=${[...sim.keys].join('')}`);
  if (n.s > +(process.env.END_S || (PULL ? 1400 : 3110)) || n.upright < 0.5 || c.done) break;
}
if (arg.trace) console.log(rows.filter((_, i) => i % +(arg.trace) === 0).join('\n'));
console.log(JSON.stringify({ mode, seconds: +(frame / 60).toFixed(1), maxBetaDeg: +(maxB * 57.3).toFixed(1), secondsOver12deg: +slideT.toFixed(1), overshootDeg: +(over * 57.3).toFixed(1), maxOffLine: +maxD.toFixed(2), minSpeedInBend: +minV.toFixed(1), maxWheelspin: +maxSpin.toFixed(1), finished: sim.snap().s > 3100 }));
