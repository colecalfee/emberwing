// The two keyboard drivers for the loose bend, as pure decisions from the car's state.
// Used by tests/capture.mjs (real browser, recorded) and tests/sim/bend.mjs (headless, for tuning).
// st: { s: snapshot, a: look-ahead point, look, beta (body slip, rad; negative = tail out in a right-hander), frame }
// returns { steer: -1..1 wanted input steer, thr, brk, hb } (pedals are keys: on or off)
export function headingErr(s, tx, tz) {
  const dx = tx - s.x, dz = tz - s.z, l = Math.hypot(dx, dz) || 1;
  return Math.atan2((dx * -s.fz + dz * s.fx) / l, (dx * s.fx + dz * s.fz) / l);
}
export function pursuit(s, err, look) {
  return Math.max(-1, Math.min(1, Math.atan2(2 * 2.3 * Math.sin(err), look) / s.maxSteer));
}
export function makeDrivers(P = (k, d) => d) {
  const mem = { acc: 0, t0: -1, phase: 'in' };
  // Feathering: a keyboard player holds a speed by pulsing W. The duty cycle follows the speed
  // error and the pulses are short, so the throttle sits part-open instead of swinging between
  // flat out and a lift.
  const duty = (d) => { mem.acc += Math.max(0, Math.min(1, d)); if (mem.acc >= 1) { mem.acc -= 1; return true; } return false; };
  const feather = (s, target) => duty(Math.min(0.9, 0.35 + (target - s.speed) * 0.35));
  const policy = {
    // PULL: for listening to the engine. From a roll on the firm playa: flat out through the gears,
    // a clean lift at speed, back on the throttle, then brake.
    pull(st) {
      const { s } = st;
      const err = headingErr(s, st.a.x, st.a.z);
      if (mem.t0 < 0) mem.t0 = st.frame;
      const t = (st.frame - mem.t0) / 60;
      if (mem.phase === 'in' && (s.speed > P('PU_V', 30) || t > 14)) { mem.phase = 'lift'; mem.t1 = st.frame; }
      const since = mem.phase === 'in' ? 0 : (st.frame - mem.t1) / 60;
      let thr = false, brk = false;
      if (mem.phase === 'in') thr = t > 0.8;
      else if (since < 2.2) thr = false;                 // lift: the overrun
      else if (since < 4.4) thr = true;                  // back on it
      else { brk = s.speed > 14; thr = false; mem.done = since > 7 || s.speed <= 14; }
      return { steer: pursuit(s, err, st.look), thr, brk, done: mem.done };
    },
    // CLEAN: on the gas down the run-in, lift and brake to bend speed, feather through on a tidy
    // line, back on the gas once the exit opens.
    clean(st) {
      const { s } = st;
      const err = headingErr(s, st.a.x, st.a.z);
      let thr = false, brk = false;
      const V = P('CL_V', 11);
      if (s.s < P('CL_LIFT', 2935)) thr = s.speed < 13 ? true : feather(s, 14.5); // brisk, short of spinning the tyres
      else if (s.s < 2972) { brk = s.speed > V + 1.5; thr = s.speed < V && feather(s, V); }
      else if (s.s < P('CL_EXIT', 3030)) thr = feather(s, V);
      else thr = s.speed < 15 ? true : feather(s, 15);
      return { steer: pursuit(s, err, st.look), thr, brk };
    },
    // SLIDE: arrive quicker, turn in and stand on the throttle so the rear tyres spin and the tail
    // steps out, then hold the angle: steer where the car is going, dab the throttle to keep the
    // tyres just over the edge, and let it gather itself up on the way out.
    slide(st) {
      const { s } = st;
      const err = headingErr(s, st.a.x, st.a.z);
      const line = pursuit(s, err, st.look);
      const b = Math.abs(st.beta);
      const IN = P('SL_IN', 2978), OUT = P('SL_OUT', 3040), V = P('SL_V', 12.5);
      let steer = line, thr = false;
      const hb = false;
      if (s.s < IN - 30) thr = s.speed < V - 1 ? true : feather(s, V);
      else if (s.s < IN) thr = true;
      else if (s.s < OUT) {
        if (mem.t0 < 0) mem.t0 = st.frame;
        const since = (st.frame - mem.t0) / 60;
        if (mem.phase === 'in') {
          // commit: a short lift to put weight on the nose, then full throttle with the wheel turned in
          steer = Math.max(line, P('SL_TURN', 0.9));
          thr = since > P('SL_LIFT', 0.3);
          if (b > P('SL_B1', 0.3) || since > P('SL_TMAX', 1.8)) { mem.phase = 'hold'; mem.t1 = st.frame; }
        } else if (mem.phase === 'hold') {
          // hold: hands light on the wheel (it follows the slide by itself), throttle in dabs to keep the angle
          steer = b > 0.14 ? 0 : line;
          thr = b < P('SL_BMAX', 0.36) ? duty(P('SL_DUTY', 0.4)) : false;
          if ((st.frame - mem.t1) / 60 > P('SL_HOLD', 1.6) && b < 0.12) mem.phase = 'out';
        } else { steer = line; thr = s.speed < 14 ? duty(0.6) : feather(s, 14); }
      } else { steer = b > 0.14 ? 0 : line; thr = b > 0.2 ? false : s.speed < 15 ? duty(0.7) : feather(s, 15); }
      return { steer: Math.max(-1, Math.min(1, steer)), thr, brk: false, hb };
    },
  };
  return { policy, mem };
}
