// Headless physics harness: the game's own world and car physics in Node, no browser, no renderer.
// It exists so the handling can be measured and the route driven in seconds instead of half an hour.
// Run scripts with: node --import ./tests/sim/three-loader.mjs tests/sim/<script>.mjs
globalThis.window ??= { addEventListener() {} };
globalThis.document ??= { addEventListener() {}, getElementById() { return null; }, hidden: false };
const THREE = await import('three');
export const W = await import('../../src/world.js');
const { CarPhysics } = await import(process.env.PHYS || '../../src/carPhysics.js'); // PHYS: another build of the physics, for before/after numbers
const { Input } = await import('../../src/input.js');
const { CAR } = await import('../../src/car.js');
export { THREE, CAR };

const KEYS = { W: 'KeyW', S: 'KeyS', A: 'KeyA', D: 'KeyD', Space: 'Space', Shift: 'ShiftLeft' };

/** A car on the route with a keyboard: sim.keys is the set of held keys, sim.step(dt) advances a frame. */
export function makeSim({ s = W.STATIONS.carStart, speed = 0, config = 'na', engineOn = true } = {}) {
  const phys = new CarPhysics();
  phys.config = config;
  const input = new Input({ addEventListener() {} });
  const keys = new Set();
  input.down = (a) => ({ throttle: keys.has('W'), brake: keys.has('S'), left: keys.has('A'), right: keys.has('D'), handbrake: keys.has('Space'), boost: keys.has('Shift') })[a] || false;
  const sim = { phys, input, keys, t: 0, W };
  sim.place = (s, v = 0) => {
    const rp = W.routePoint(s);
    phys.reset(new THREE.Vector3(rp.x, 0, rp.z), Math.atan2(-rp.tx, -rp.tz));
    phys.engineOn = engineOn; phys.gear = v > 24 ? 3 : v > 9.5 ? 2 : 1;
    phys.vel.set(rp.tx * v, 0, rp.tz * v);
    for (const w of phys.wheels) w.spinVel = v / CAR.wheelR;
    for (let i = 0; i < 240; i++) phys.step(1 / 240, { throttle: 0, brake: 0, steer: 0, handbrake: 0 }, null);
    phys.vel.set(rp.tx * v, phys.vel.y, rp.tz * v);
  };
  sim.step = (dt = 1 / 60) => {
    input.update(dt);
    const inp = { throttle: keys.has('W') ? 1 : 0, brake: keys.has('S') ? 1 : 0, steer: input.steer, handbrake: keys.has('Space') ? 1 : 0, boost: keys.has('Shift') ? 1 : 0 };
    const n = Math.round(dt * 240);
    for (let i = 0; i < n; i++) phys.step(1 / 240, inp, null);
    sim.t += dt;
  };
  const fw = new THREE.Vector3(), rt = new THREE.Vector3();
  sim.snap = () => {
    fw.set(0, 0, -1).applyQuaternion(phys.quat); rt.set(1, 0, 0).applyQuaternion(phys.quat);
    const q = W.queryRoute(phys.pos.x, phys.pos.z);
    const vf = phys.vel.dot(fw), vr = phys.vel.dot(rt);
    return { x: phys.pos.x, z: phys.pos.z, fx: fw.x, fz: fw.z, s: q.s, d: q.d, dist: q.dist, speed: phys.speed, fwd: phys.fwdSpeed, gear: phys.gear, rpm: phys.rpm,
      inputSteer: input.steer, maxSteer: phys.maxSteer ?? Math.min(0.56 / (1 + Math.abs(phys.fwdSpeed) / 14), (1.5 * 0.85 * 9.81 * 2.3) / Math.max(1, phys.fwdSpeed ** 2) + 0.06), upright: phys.upright, beta: Math.atan2(vr, Math.max(0.5, Math.abs(vf))), yawRate: phys.angVel.y,
      throttle: phys.throttle, route: W.STATIONS };
  };
  sim.routeAhead = (s, ahead) => { const p = W.routePoint(s + ahead); return { x: p.x, z: p.z, sec: W.sectionName(s + ahead) }; };
  sim.set = (...held) => { keys.clear(); for (const k of held) if (k) keys.add(k); };
  sim.place(s, speed);
  return sim;
}

export function headingErr(s, tx, tz) {
  const dx = tx - s.x, dz = tz - s.z, l = Math.hypot(dx, dz) || 1;
  return Math.atan2((dx * -s.fz + dz * s.fx) / l, (dx * s.fx + dz * s.fz) / l);
}

/** The e2e keyboard bot's route driver (tests/bot.mjs), stepping the sim instead of a browser. */
export const BOT_SPEED = { start: 20, playa: 37, rough: 16, run: 22, loose: 11.5, climb: 19, descent: 18, apron: 9 };
export function botStep(sim, SPEED = BOT_SPEED) {
  const s = sim.snap(), look = 7 + s.speed * 0.55;
  const a = sim.routeAhead(s.s, look), far = sim.routeAhead(s.s, 25 + s.speed * 1.6);
  const err = headingErr(s, a.x, a.z);
  const delta = Math.atan2(2 * 2.3 * Math.sin(err), look);
  const want = Math.max(-1, Math.min(1, delta / s.maxSteer));
  const k = sim.keys;
  k.delete('A'); k.delete('D');
  if (want > s.inputSteer + 0.05) k.add('D'); else if (want < s.inputSteer - 0.05) k.add('A');
  let target = Math.min(SPEED[a.sec] ?? 15, SPEED[far.sec] ?? 15);
  const turn = Math.abs(headingErr(s, far.x, far.z));
  target = Math.max(8, Math.min(target, 40 - turn * 50));
  k.delete('W'); k.delete('S');
  if (s.speed < target - 0.8) k.add('W'); else if (s.speed > target + 2.5) k.add('S');
  return s;
}
