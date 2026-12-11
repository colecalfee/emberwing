// Short Approach: the plane headless. A scripted keyboard pilot rolls out of the hangar, lifts off,
// climbs, banks left and right, eases the throttle back, and the times and numbers are printed.
import { W } from './harness.mjs';
const { PlaneSim } = await import('../../src/planeSim.js');
const H = W.HANGAR;
const groundY = (x, z) => { const w = W.hangarWorld(-z, x); if (W.inHangar(w.x, w.z, 0.5)) return 0; return W.heightAt(w.x, w.z) - H.floorY; };
const bounds = (x, z) => (z > -1 ? [Math.max(-4.2, Math.min(4.2, x)), Math.min(z, H.depth - 4)] : [x, z]);
const sim = new PlaneSim(groundY, bounds);
sim.reset(0, 7.2 - 0.35 * 0, 0);
const keys = {};
const dt = 1 / 60; let t = 0;
const log = []; let tAir = null, liftU = null, maxBank = 0, minMargin = 9, peakAgl = 0;
const mark = (k) => log.push(`${t.toFixed(1)}s ${k} kt=${sim.kt.toFixed(0)} agl=${sim.agl.toFixed(1)} pitch=${(sim.e.pitch * 57.3).toFixed(1)} bank=${(sim.e.bank * 57.3).toFixed(1)} hdg=${sim.e.heading.toFixed(0)} vs=${sim.climb.toFixed(1)} lever=${sim.lever.toFixed(2)} u=${(-sim.pos[2]).toFixed(0)} v=${sim.pos[0].toFixed(1)}`);
let phase = 'roll';
while (t < 70) {
  for (const k in keys) keys[k] = false;
  keys.thrUp = sim.lever < 1 && t < 40;
  if (phase === 'roll') { keys.rudR = sim.pos[0] < -0.4; keys.rudL = sim.pos[0] > 0.4; if (sim.kt > 50) keys.pull = true; if (sim.airborne) { phase = 'climb'; tAir = t; liftU = -sim.pos[2]; mark('airborne'); } }
  else if (phase === 'climb') { if (t - tAir > 6) { phase = 'left'; mark('climbing'); } }
  else if (phase === 'left') { keys.left = (sim.e.bank * 57.3) > -25; if (t - tAir > 14) { phase = 'right'; mark('left bank'); } }
  else if (phase === 'right') { keys.right = (sim.e.bank * 57.3) < 25; if (t - tAir > 24) { phase = 'level'; mark('right bank'); } }
  else if (phase === 'level') { if (t - tAir > 30) { phase = 'pushover'; mark('hands off'); } }
  else if (phase === 'pushover') { keys.push = t - tAir < 32; keys.thrDown = t > 40 && sim.lever > 0.6; if (t - tAir > 40) { phase = 'end'; mark('after push and throttle back'); } }
  sim.update(dt, keys, true); t += dt;
  if (sim.airborne) { maxBank = Math.max(maxBank, Math.abs(sim.e.bank)); minMargin = Math.min(minMargin, sim.stallMargin); peakAgl = Math.max(peakAgl, sim.agl); }
  if (Math.abs(t % 5) < dt) mark(phase);
}
mark('end');
console.log(log.join('\n'));
console.log(JSON.stringify({ 'first airborne s (from brake release)': tAir && +tAir.toFixed(1), 'runway used m': liftU && +(liftU - 0).toFixed(0), 'max bank deg': +(maxBank * 57.3).toFixed(0), 'min stall margin deg': +(minMargin * 57.3).toFixed(1), 'peak agl m': +peakAgl.toFixed(0), touchdowns: sim.touchdowns }, null, 1));
