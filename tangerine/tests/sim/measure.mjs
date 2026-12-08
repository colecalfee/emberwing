// Handling numbers from the headless harness: launch, braking, cornering grip, and a full keyboard drive of the route.
import { makeSim, botStep, BOT_SPEED, W } from './harness.mjs';
const arg = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const config = arg.config || 'na';
const out = {};

// 1. launch from the start line, key held: time to speed, and how much the rears spin
{
  const sim = makeSim({ config }); sim.set('W', config === 'nitro' ? 'Shift' : null);
  const marks = [10, 20, 26.8, 30]; const times = {}; let maxSpin = 0, t = 0;
  while (t < 30 && marks.some((m) => !(m in times))) {
    sim.step(); t += 1 / 60;
    if (config === 'nitro') { if (sim.phys.nitro > 0.99) sim.keys.add('Shift'); if (sim.phys.nitro <= 0) sim.keys.delete('Shift'); }
    maxSpin = Math.max(maxSpin, sim.phys.wheels[2].slipV);
    for (const m of marks) if (!(m in times) && sim.phys.speed >= m) times[m] = +t.toFixed(2);
  }
  out.launch = { 'to 10 m/s': times[10], 'to 20 m/s': times[20], 'to 60 mph': times[26.8], 'to 30 m/s': times[30], 'peak wheelspin m/s': +maxSpin.toFixed(1) };
}
// 2. braking from 25 m/s on the playa and from 15 m/s on the loose section, key held
for (const [name, s0, v0] of [['playa 25 m/s', 900, 25], ['loose 15 m/s', 2900, 15]]) {
  const sim = makeSim({ s: s0, speed: v0, config }); sim.set('S');
  const p0 = sim.phys.pos.clone(); let t = 0, minRel = 1, yaw0 = sim.snap();
  while (sim.phys.speed > 0.5 && t < 20) { sim.step(); t += 1 / 60; if (sim.phys.fwdSpeed > 5) minRel = Math.min(minRel, sim.phys.wheels[0].spinVel * 0.34 / sim.phys.fwdSpeed); if (sim.phys.gear < 0) break; }
  const d = sim.phys.pos.distanceTo(p0);
  out['brake ' + name] = { metres: +d.toFixed(1), seconds: +t.toFixed(2), 'mean g': +((v0 * v0) / (2 * d) / 9.81).toFixed(2), 'front wheel slowest above 5 m/s (1 = rolling, 0 = locked)': +minRel.toFixed(2) };
}
// 3. full route: the e2e keyboard bot at its own pace, then a keener driver 25% quicker everywhere
for (const [name, k] of [['route', 1], ['route, 25% quicker', 1.25]]) {
  const SPEED = Object.fromEntries(Object.entries(BOT_SPEED).map(([sec, v]) => [sec, sec === 'apron' ? v : v * k]));
  const sim = makeSim({ config }); let t = 0, maxD = 0, maxV = 0, maxBeta = 0, wide = 0, nitroUses = 0, peakBoost = 0, was = false;
  while (t < 600) {
    const s = botStep(sim, SPEED);
    // arcade nitrous: use it on the open playa whenever the bottle is full
    if (config === 'nitro') { if (W.sectionName(s.s) === 'playa' && sim.phys.nitro > 0.98) sim.keys.add('Shift'); else if (sim.phys.nitro <= 0 || W.sectionName(s.s) !== 'playa') sim.keys.delete('Shift'); if (sim.phys.nitroOn && !was) nitroUses++; was = sim.phys.nitroOn; }
    sim.step(); t += 1 / 60;
    peakBoost = Math.max(peakBoost, sim.phys.boost);
    maxD = Math.max(maxD, Math.abs(s.d)); maxV = Math.max(maxV, s.speed); if (s.speed > 6) maxBeta = Math.max(maxBeta, Math.abs(s.beta));
    if (Math.abs(s.d) > W.halfWidthAt(s.s) + 1) wide += 1 / 60;
    if (s.dist > 25 || s.upright < 0.4) break;
    if (s.s > W.STATIONS.end - 30) break;
  }
  const s = sim.snap();
  out[name] = { finished: s.s > W.STATIONS.end - 31, 'time s': +t.toFixed(1), 'max speed': +maxV.toFixed(1), 'max lateral m': +maxD.toFixed(2), 'seconds off the road': +wide.toFixed(1), 'max body slip deg': +(maxBeta * 57.3).toFixed(1), 'reached s': +s.s.toFixed(0) };
  if (config === 'turbo') out[name]['peak boost'] = +peakBoost.toFixed(2);
  if (config === 'nitro') out[name]['nitrous burns'] = nitroUses;
}
console.log(JSON.stringify(out, null, 1));
