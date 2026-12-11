// Short Approach: drive the route headless at the e2e bot's pace and at a keener pace; report time to the apron.
import { makeSim, botStep, BOT_SPEED, W } from './harness.mjs';
const out = {};
for (const [name, k] of [['bot pace', 1], ['keener, +25%', 1.25], ['gentle, -20%', 0.8]]) {
  const SPEED = Object.fromEntries(Object.entries(BOT_SPEED).map(([sec, v]) => [sec, sec === 'apron' ? v : v * k]));
  const sim = makeSim({}); let t = 0, maxD = 0, maxV = 0, wide = 0, maxBeta = 0, tCrest = null, tApron = null;
  while (t < 300) {
    const s = botStep(sim, SPEED);
    sim.step(); t += 1 / 60;
    maxD = Math.max(maxD, Math.abs(s.d)); maxV = Math.max(maxV, s.speed); if (s.speed > 6) maxBeta = Math.max(maxBeta, Math.abs(s.beta));
    if (Math.abs(s.d) > W.halfWidthAt(s.s) + 1) wide += 1 / 60;
    if (tCrest == null && s.s > W.STATIONS.crest) tCrest = t;
    if (tApron == null && s.s > W.STATIONS.apron) tApron = t;
    if (s.dist > 25 || s.upright < 0.4) break;
    if (s.s > W.STATIONS.end - 30) break;
  }
  out[name] = { 'to the crest s': +tCrest?.toFixed(1), 'onto the apron s': +tApron?.toFixed(1), 'to the end s': +t.toFixed(1), 'max speed': +maxV.toFixed(1), 'max lateral m': +maxD.toFixed(2), 'off road s': +wide.toFixed(1), 'max slip deg': +(maxBeta * 57.3).toFixed(1) };
}
console.log(JSON.stringify({ route: W.route.length, stations: W.STATIONS, ...out }, null, 1));
