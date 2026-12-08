// Slide behaviour on the loose section, from the headless harness. Three keyboard manoeuvres, each
// reported as body slip angle (degrees) over time: is the slide progressive, and does it come back?
import { makeSim } from './harness.mjs';
const arg = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const row = (sim, t) => { const s = sim.snap(), p = sim.phys; return `${t.toFixed(1)}s v=${s.speed.toFixed(1)} slip=${(s.beta * 57.3).toFixed(0)}° yaw=${(s.yawRate * 57.3).toFixed(0)}°/s rpm=${Math.round(s.rpm)} g${s.gear} spin=${p.wheels[2].slipV.toFixed(1)}/${p.wheels[3].slipV.toFixed(1)} δ=${(p.steer * 57.3).toFixed(0)}° d=${s.d.toFixed(1)}`; };
function run(name, s0, v0, script, T = 7) {
  const sim = makeSim({ s: s0, speed: v0, config: arg.config || 'na' });
  console.log(`\n== ${name}`);
  let peak = 0, tPeak = 0, settled = null;
  for (let t = 0; t < T; t += 1 / 60) {
    script(sim, t, sim.snap());
    sim.step();
    const b = Math.abs(sim.snap().beta) * 57.3;
    if (b > peak) { peak = b; tPeak = t; settled = null; }
    if (settled === null && t > tPeak + 0.2 && b < 4) settled = t;
    if (!arg.quiet && Math.round(t * 60) % 30 === 0) console.log(row(sim, t));
  }
  console.log(`  peak slip ${peak.toFixed(0)}° at ${tPeak.toFixed(1)} s; back under 4° at ${settled === null ? 'never' : settled.toFixed(1) + ' s'}; final speed ${sim.snap().speed.toFixed(1)}, gear ${sim.snap().gear}, off line ${sim.snap().d.toFixed(1)} m`);
}
// The catching driver: opposite lock while the slide is still growing or large, hands off as it comes back.
const catchKey = (s) => { const b = s.beta, growing = b * s.yawRate > 0; // right-hand slide: beta < 0 with yaw < 0
  if (Math.abs(b) < 0.07) return null;
  if (Math.abs(b) > 0.3 || growing) return b < 0 ? 'A' : 'D';
  return null; };
// A: power oversteer in the bend. Turn in, floor it, lift when the tail is well out, hands off.
for (const v of [10, 13.5]) for (const lift of [2.0, 2.6]) run(`power from ${v} m/s: hold right, floor it from 1.0 s, release everything at ${lift} s`, 2960, v, (sim, t) => sim.set(t < lift ? 'D' : null, t > 1 && t < lift ? 'W' : null));
// B: the same, driven through: opposite lock as needed, throttle held in dabs
for (const v of [10, 13.5]) run(`power from ${v} m/s: hold right, floor it 1–2.2 s, then catch it and keep dabbing the throttle`, 2960, v, (sim, t, s) => sim.set(t < 2.2 ? 'D' : catchKey(s), (t > 1 && t < 2.2) || (t >= 2.2 && Math.floor(t * 6) % 2 === 0) ? 'W' : null));
// C: lift-off. Arrive quick, turn in and lift.
run('lift: 17 m/s, turn in off the throttle, release at 2.5 s', 2955, 17, (sim, t) => sim.set(t > 0.3 && t < 2.5 ? 'D' : null, t < 0.3 ? 'W' : null), 6);
// D: handbrake flick, then catch it and drive out
run('handbrake: flick 0.5 s at turn-in, then catch and drive out on dabs of throttle', 2955, 15, (sim, t, s) => {
  if (t < 0.6) return sim.set('W');
  if (t < 1.1) return sim.set('D', 'Space');
  sim.set(catchKey(s), Math.floor(t * 6) % 2 === 0 ? 'W' : null);
}, 7);
run('handbrake: the same, throttle held flat instead', 2955, 15, (sim, t, s) => {
  if (t < 0.6) return sim.set('W');
  if (t < 1.1) return sim.set('D', 'Space');
  sim.set(catchKey(s), 'W');
}, 7);
// E: brake and turn together: does it still steer under braking?
run('trail brake: 20 m/s, brake and turn together for 1.5 s', 2930, 20, (sim, t) => sim.set(t < 1.5 ? 'S' : null, t > 0.2 && t < 2.5 ? 'D' : null), 5);
