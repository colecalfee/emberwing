// Keyboard bot: drives the whole sequence through real (CDP) key events.
// Shared by tests/e2e.mjs. Reads state from window.__tangerine.snapshot().
export async function makeBot(page, log = console.log) {
  const held = new Set();
  const down = async (k) => { if (!held.has(k)) { held.add(k); await page.keyboard.down(k); } };
  const up = async (k) => { if (held.has(k)) { held.delete(k); await page.keyboard.up(k); } };
  const releaseAll = async () => { for (const k of [...held]) await up(k); };
  const snap = () => page.evaluate(() => window.__tangerine.snapshot());
  const ev = (fn, arg) => page.evaluate(fn, arg);

  function headingErr(s, tx, tz) {
    const dx = tx - s.x, dz = tz - s.z;
    const l = Math.hypot(dx, dz) || 1;
    const rx = -s.fz, rz = s.fx; // right of the car
    const cross = (dx * rx + dz * rz) / l;
    const dot = (dx * s.fx + dz * s.fz) / l;
    return Math.atan2(cross, dot);
  }
  async function steerTo(err, dead = 0.035) {
    if (err > dead) { await up('KeyA'); await down('KeyD'); }
    else if (err < -dead) { await up('KeyD'); await down('KeyA'); }
    else { await up('KeyA'); await up('KeyD'); }
  }
  // pure pursuit: wheel angle for the look-ahead point, then tap/hold keys until the
  // game's steering value matches it (taps trim, holds commit, as a player would)
  async function steerPursuit(s, err, look) {
    const sp = Math.abs(s.fwd);
    const maxSteer = Math.min(0.56 / (1 + sp / 14), (1.5 * 0.85 * 9.81 * 2.3) / Math.max(1, sp * sp) + 0.06);
    const delta = Math.atan2(2 * 2.3 * Math.sin(err), look);
    const want = Math.max(-1, Math.min(1, delta / maxSteer));
    const cur = s.inputSteer;
    if (want > cur + 0.05) { await up('KeyA'); await down('KeyD'); }
    else if (want < cur - 0.05) { await up('KeyD'); await down('KeyA'); }
    else if (Math.abs(want) < 0.08) { await up('KeyA'); await up('KeyD'); }
    else { await up('KeyA'); await up('KeyD'); }
  }
  async function speedTo(s, target) {
    if (s.speed < target - 0.8) { await up('KeyS'); await down('KeyW'); }
    else if (s.speed > target + 2.5) { await up('KeyW'); await down('KeyS'); }
    else { await up('KeyW'); await up('KeyS'); }
  }
  const SPEED = { start: 20, playa: 37, rough: 16, run: 22, loose: 11.5, climb: 19, descent: 18, apron: 9 };

  async function driveRoute({ timeoutMs = 30 * 60 * 1000, stats } = {}) {
    const t0 = Date.now();
    let lastLog = 0;
    while (Date.now() - t0 < timeoutMs) {
      // one round-trip per control step: state plus two look-ahead points
      const { s, a, far, look } = await ev(() => {
        const T = window.__tangerine, s = T.snapshot(), look = 7 + s.speed * 0.55;
        return { s, look, a: T.routeAhead(s.s, look), far: T.routeAhead(s.s, 25 + s.speed * 1.6) };
      });
      if (s.state !== 'driving') { await new Promise((r) => setTimeout(r, 50)); continue; }
      if (stats) { stats.maxSpeed = Math.max(stats.maxSpeed || 0, s.speed); stats.maxD = Math.max(stats.maxD || 0, Math.abs(s.d)); if (s.upright < 0.5) stats.flips = (stats.flips || 0) + 1; }
      if (s.s > s.route.end - 30) break;
      const err = headingErr(s, a.x, a.z);
      await steerPursuit(s, err, look);
      let target = Math.min(SPEED[a.sec] ?? 15, SPEED[far.sec] ?? 15);
      const turn = Math.abs(headingErr(s, far.x, far.z));
      target = Math.min(target, 40 - turn * 50);
      await speedTo(s, Math.max(8, target));
      if (process.env.BOTDEBUG && s.s > +process.env.BOTDEBUG) log(`dbg s=${s.s.toFixed(1)} d=${s.d.toFixed(2)} v=${s.speed.toFixed(1)} fwd=${s.fwd.toFixed(1)} g=${s.gear} tgt=${target.toFixed(1)} turn=${turn.toFixed(2)} err=${err.toFixed(2)} a.sec=${a.sec} far.sec=${far.sec} held=${[...held]} thr=${s.throttle.toFixed(2)} st=${s.inputSteer.toFixed(2)}`);
      if (s.dist > 25 || s.upright < 0.4) { log('bot: recovering at s=' + s.s.toFixed(0)); await releaseAll(); await page.keyboard.press('KeyR'); await new Promise((r) => setTimeout(r, 1500)); }
      if (Date.now() - lastLog > 8000) { lastLog = Date.now(); log(`drive s=${s.s.toFixed(0)}/${s.route.end} spd=${s.speed.toFixed(1)} gear=${s.gear} d=${s.d.toFixed(1)} t=${s.driveTime.toFixed(0)}s`); }
    }
    await releaseAll();
  }

  async function parkInBox() {
    const t0 = Date.now();
    const box = await ev(() => window.__tangerine.apronTarget());
    while (Date.now() - t0 < 5 * 60 * 1000) {
      const s = await snap();
      const dx = box.x - s.x, dz = box.z - s.z, dist = Math.hypot(dx, dz);
      if (dist < 2.2) {
        await up('KeyW'); await steerTo(0); await down('KeyS');
        if (s.speed < 0.3) { await up('KeyS'); break; }
      } else {
        await steerTo(headingErr(s, box.x, box.z), 0.05);
        await speedTo(s, Math.min(8, 1.5 + dist * 0.35));
      }
      await new Promise((r) => setTimeout(r, 30));
    }
    await releaseAll();
    // let the car come to a full rest
    for (let i = 0; i < 60; i++) { const s = await snap(); if (s.speed < 0.2) break; await new Promise((r) => setTimeout(r, 100)); }
  }

  async function walkTo(getTarget, stopDist = 2.0) {
    const t0 = Date.now();
    while (Date.now() - t0 < 6 * 60 * 1000) {
      const s = await snap();
      const t = await getTarget();
      const w = s.walker;
      const dx = t.x - w.x, dz = t.z - w.z, dist = Math.hypot(dx, dz);
      if (dist < stopDist) break;
      const fx = -Math.sin(w.yaw), fz = -Math.cos(w.yaw);
      const rx = -fz, rz = fx;
      const err = Math.atan2((dx * rx + dz * rz) / dist, (dx * fx + dz * fz) / dist);
      await steerTo(err, 0.12);
      if (Math.abs(err) < 0.7) await down('KeyW'); else await up('KeyW');
      if (dist > 6) await down('ShiftLeft'); else await up('ShiftLeft');
      await new Promise((r) => setTimeout(r, 30));
    }
    await releaseAll();
  }

  return { snap, down, up, releaseAll, driveRoute, parkInBox, walkTo, held };
}
