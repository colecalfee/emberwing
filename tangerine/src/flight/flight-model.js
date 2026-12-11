// Copied unchanged from Emberwing / First Circuit (branch claude/emberwing-civilian-prototype-jrpr9b,
// commit 3a85b82, civilian/first-circuit/src/flight-model.js). Unarmed civilian flight model; its handbook
// figures are recalled and unverified (see the provenance tags in aircraft.js).

// First Circuit flight model: a rigid-body (6-DOF) light single with linear
// stability derivatives, a simple stall, ground effect, and a fixed-pitch
// propeller. Pure functions, no rendering dependencies, testable in Node.
//
// Frames
//   World: x east, y up, z south (Three.js convention). North is -z.
//   Body (local): x right, y up, z aft. Forward is -z.
//   Angular rates use the aeronautical convention in a right-handed
//   forward/right/down frame: p roll (+ right wing down), q pitch (+ nose up),
//   r yaw (+ nose right).
//
// This is a simplified model for a design prototype. It is not validated
// against flight-test data and is not suitable for training credit.

import { MODEL, HANDBOOK, KT, LB, G0, v } from './aircraft.js';

export const FIELD_ELEVATION_M = 759 * 0.3048; // Cartersville-inspired field elevation (prototype)
const RHO0 = 1.225;

// ---------- small vector / quaternion helpers ----------
export const vec = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  scale: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
};

export const quat = {
  mul: (a, b) => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ],
  conj: (q) => [-q[0], -q[1], -q[2], q[3]],
  norm: (q) => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; },
  rotate: (q, p) => { // rotate vector p by quaternion q
    const t = quat.mul(quat.mul(q, [p[0], p[1], p[2], 0]), quat.conj(q));
    return [t[0], t[1], t[2]];
  },
  axisAngle: (axis, ang) => { const s = Math.sin(ang / 2); return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(ang / 2)]; },
};

// Attitude from heading (deg true, clockwise from north), pitch (rad, + nose up), bank (rad, + right wing down).
export function attitudeQuat(headingDeg, pitch, bank) {
  const qy = quat.axisAngle([0, 1, 0], -headingDeg * Math.PI / 180);
  const qx = quat.axisAngle([1, 0, 0], pitch);
  const qz = quat.axisAngle([0, 0, 1], -bank);
  return quat.norm(quat.mul(quat.mul(qy, qx), qz));
}

export function eulerOf(q) {
  const f = quat.rotate(q, [0, 0, -1]), r = quat.rotate(q, [1, 0, 0]), u = quat.rotate(q, [0, 1, 0]);
  const heading = (Math.atan2(f[0], -f[2]) * 180 / Math.PI + 360) % 360;
  const pitch = Math.asin(Math.max(-1, Math.min(1, f[1])));
  // bank: angle of the right wing below the horizon, sign-corrected when inverted
  const bank = Math.atan2(-r[1], u[1]);
  return { heading, pitch, bank };
}

// ---------- atmosphere ----------
export function density(yLocal) {
  const h = FIELD_ELEVATION_M + yLocal;
  const T = 288.15 - 0.0065 * h;
  return RHO0 * Math.pow(T / 288.15, 4.2559);
}

// ---------- derived aerodynamic data ----------
const M = Object.fromEntries(Object.entries(MODEL).map(([k, e]) => [k, v(e)]));
const S = M.wingAreaM2, B = M.wingSpanM, C = M.chordM;
const AR = B * B / S;
const K_INDUCED = 1 / (Math.PI * M.oswald * AR);
const NOTCHES = [0, 10, 20, 30];

function interpNotch(table, flaps) {
  const f = Math.max(0, Math.min(30, flaps));
  const i = Math.min(2, Math.floor(f / 10));
  const t = (f - NOTCHES[i]) / 10;
  return table[NOTCHES[i]] * (1 - t) + table[NOTCHES[i + 1]] * t;
}

// CLmax derived from handbook stall speeds (KCAS, 2550 lb, power off). Flaps 20 interpolated.
const W_REF = v(HANDBOOK.maxWeightLb) * LB * G0;
const clmaxFromStall = (kcas) => 2 * W_REF / (RHO0 * S * Math.pow(kcas * KT, 2));
export const CLMAX = {
  0: clmaxFromStall(v(HANDBOOK.stallKcasFlaps0)),
  10: clmaxFromStall(v(HANDBOOK.stallKcasFlaps10)),
  30: clmaxFromStall(v(HANDBOOK.stallKcasFlaps30)),
};
CLMAX[20] = (CLMAX[10] + CLMAX[30]) / 2;

export function stallAlpha(flaps) {
  return (interpNotch(CLMAX, flaps) - M.cl0 - interpNotch(M.flapCl0, flaps)) / M.clAlpha;
}

// ---------- propulsion ----------
export function thrust(power, tas, rho) {
  const sigma = rho / RHO0;
  const eta = M.propEtaMax * (1 - Math.exp(-tas / M.propEtaSpeedMs));
  const full = Math.min(M.staticThrustN * sigma, (eta * M.powerW * sigma) / Math.max(tas, 1));
  const idle = -M.idleDragCd * 0.5 * rho * tas * tas * S;
  return power * full + (1 - power) * idle;
}

export function rpmFor(power, tas) {
  const kt = tas / KT;
  const idle = M.rpmIdle + 5.5 * kt;
  const run = M.rpmMaxStatic + 3.0 * kt;
  return idle + (run - idle) * Math.pow(power, 0.8);
}

// ---------- aerodynamic coefficients ----------
export function aeroCoefficients({ alpha, beta, flaps, pHat = 0, qHat = 0, rHat = 0, alphaDotHat = 0, de = 0, da = 0, dr = 0, tc = 0, agl = 1e3 }) {
  const cl0 = M.cl0 + interpNotch(M.flapCl0, flaps);
  const clmax = interpNotch(CLMAX, flaps);
  const aStall = (clmax - cl0) / M.clAlpha;

  // ground effect: induced drag reduction and slight lift increase, high wing
  const h = Math.max(0.3, agl + M.wingAboveCgM);
  const x = 16 * h / B, phi = (x * x) / (1 + x * x);
  const geLift = 1 + 0.06 * (1 - phi);

  let cl, stall = 0;
  const lin = cl0 + M.clAlpha * alpha;
  if (alpha <= aStall - 0.035) cl = lin;
  else if (alpha <= aStall) { // rounded knee in the last ~2 degrees
    const t = (alpha - (aStall - 0.035)) / 0.035;
    cl = (cl0 + M.clAlpha * (aStall - 0.035)) + (clmax - (cl0 + M.clAlpha * (aStall - 0.035))) * (t * (2 - t));
  } else {
    const over = alpha - aStall;
    stall = Math.min(1, over / 0.12);
    cl = Math.max(clmax * 0.72, clmax - 1.6 * over);
  }
  cl = Math.max(-0.9, cl) * geLift + M.clQ * qHat;

  const cd = M.cd0 + interpNotch(M.flapCd0, flaps) + K_INDUCED * phi * cl * cl
    + (alpha > aStall ? 0.9 * Math.pow(alpha - aStall, 2) : 0) + 0.12 * beta * beta;
  const cy = M.cyBeta * beta + M.cyDr * dr;
  const cRoll = M.clBeta * beta + M.clP * pHat + M.clR * rHat + M.clDa * da - 0.012 * stall;
  const cm = M.cm0 + interpNotch(M.flapCm, flaps) + M.cmAlpha * alpha + M.cmQ * qHat
    + M.cmAlphaDot * alphaDotHat + M.cmDe * de + M.powerCm * tc - 0.07 * stall;
  const cn = M.cnBeta * beta + M.cnP * pHat + M.cnR * rHat + M.cnDa * da + M.cnDr * dr + M.powerCn * tc;
  return { cl, cd, cy, cRoll, cm, cn, stall, aStall, clmax };
}

// ---------- air data ----------
export function airData(state, wind) {
  const va = vec.sub(state.vel, wind);
  const vb = quat.rotate(quat.conj(state.q), va);
  const tas = Math.max(0.01, vec.len(vb));
  const u = -vb[2], side = vb[0], up = vb[1];
  const alpha = Math.atan2(-up, u);
  const beta = Math.asin(Math.max(-1, Math.min(1, side / tas)));
  const rho = density(state.pos[1]);
  const cas = tas * Math.sqrt(rho / RHO0);
  return { vb, tas, cas, alpha, beta, rho };
}

// ---------- state ----------
export function createState(overrides = {}) {
  return {
    t: 0,
    pos: [0, 300, 0],
    vel: [0, 0, -33],
    q: [0, 0, 0, 1],
    w: [0, 0, 0],             // p, q, r (rad/s)
    massKg: M.massLb * LB,
    throttle: 0.4,            // lever position 0..1
    power: 0.4,               // engine response 0..1
    flaps: 30, flapTarget: 30,
    trim: 0,                  // elevator trim offset, same units as elevator command
    ctl: { e: 0, a: 0, r: 0 },
    alphaPrev: null, alphaDot: 0,
    last: null,
    ...overrides,
  };
}

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// One integration step. cmd: { elevator, aileron, rudder, rudderManual }
// elevator + = pull (nose up); aileron + = roll right; rudder + = nose right. All in -1..1.
export function step(state, cmd, wind, dt, agl = 1e3) {
  const s = state;
  // flight controls follow the pilot's hand with a short lag (cable stretch, hand dynamics)
  const k = 1 - Math.exp(-dt / 0.07);
  const air0 = airData(s, wind);
  let rudderCmd = cmd.rudder || 0;
  if (!cmd.rudderManual) { // prototype auto-coordination: nulls sideslip in flight
    const betaRate = s.last ? (air0.beta - s.last.beta) / dt : 0;
    // feedforward for the yaw a pilot's feet would cancel: power (left-turning tendency) and adverse aileron yaw
    const qb0 = 0.5 * air0.rho * air0.tas * air0.tas;
    const tc0 = (s.last ? s.last.thrust : 0) / Math.max(qb0 * S, 50);
    const ff = -(M.powerCn * tc0 + M.cnDa * s.ctl.a * M.aileronRad) / (M.cnDr * M.rudderRad);
    rudderCmd = clamp(ff + 7.5 * air0.beta + 0.9 * betaRate, -1, 1);
  }
  s.ctl.e += (clamp(cmd.elevator + s.trim, -1, 1) - s.ctl.e) * k;
  s.ctl.a += (clamp(cmd.aileron, -1, 1) - s.ctl.a) * k;
  s.ctl.r += (rudderCmd - s.ctl.r) * k;

  // engine and flaps
  s.power += (s.throttle - s.power) * (1 - Math.exp(-dt / M.engineLagS));
  const df = s.flapTarget - s.flaps;
  s.flaps += Math.sign(df) * Math.min(Math.abs(df), M.flapRateDegS * dt);

  const air = air0;
  const { tas, alpha, beta, rho } = air;
  if (s.alphaPrev === null) s.alphaPrev = alpha;
  const aDotRaw = (alpha - s.alphaPrev) / dt;
  s.alphaDot += (aDotRaw - s.alphaDot) * (1 - Math.exp(-dt / 0.05));
  s.alphaPrev = alpha;

  const qbar = 0.5 * rho * tas * tas;
  const T = thrust(s.power, tas, rho);
  const tc = T / Math.max(qbar * S, 50);
  const [p, q, r] = s.w;
  const de = s.ctl.e * (s.ctl.e >= 0 ? M.elevatorUpRad : M.elevatorDownRad);
  const da = s.ctl.a * M.aileronRad;
  const dr = s.ctl.r * M.rudderRad;
  const co = aeroCoefficients({
    alpha, beta, flaps: s.flaps,
    pHat: p * B / (2 * tas), qHat: q * C / (2 * tas), rHat: r * B / (2 * tas),
    alphaDotHat: s.alphaDot * C / (2 * tas), de, da, dr, tc, agl,
  });

  // body-frame forces (local x right, y up, z aft)
  const vhat = vec.scale(air.vb, 1 / tas);
  const liftDir = vec.norm(vec.cross([1, 0, 0], vhat));
  const F = vec.add(
    vec.add(vec.scale(liftDir, co.cl * qbar * S), vec.scale(vhat, -co.cd * qbar * S)),
    vec.add([co.cy * qbar * S, 0, 0], [0, 0, -T]),
  );
  const Fw = quat.rotate(s.q, F);
  const acc = [Fw[0] / s.massKg, Fw[1] / s.massKg - G0, Fw[2] / s.massKg];

  // moments, forward/right/down frame
  const { ixx, iyy, izz } = M.inertiaKgM2;
  const L = qbar * S * B * co.cRoll, Mm = qbar * S * C * co.cm, N = qbar * S * B * co.cn;
  const pd = (L - (izz - iyy) * q * r) / ixx;
  const qd = (Mm - (ixx - izz) * p * r) / iyy;
  const rd = (N - (iyy - ixx) * p * q) / izz;

  // semi-implicit Euler
  s.vel = vec.add(s.vel, vec.scale(acc, dt));
  s.pos = vec.add(s.pos, vec.scale(s.vel, dt));
  s.w = [p + pd * dt, q + qd * dt, r + rd * dt];
  const wl = [s.w[1], -s.w[2], -s.w[0]]; // body angular velocity in local axes
  const dq = quat.mul(s.q, [wl[0], wl[1], wl[2], 0]);
  s.q = quat.norm([s.q[0] + 0.5 * dq[0] * dt, s.q[1] + 0.5 * dq[1] * dt, s.q[2] + 0.5 * dq[2] * dt, s.q[3] + 0.5 * dq[3] * dt]);
  s.t += dt;

  const stallMargin = co.aStall - alpha;
  s.last = {
    tas, cas: air.cas, alpha, beta, rho, thrust: T, cl: co.cl, cd: co.cd, stall: co.stall,
    stallMargin, aStall: co.aStall, loadFactor: vec.dot(quat.rotate(s.q, [0, 1, 0]), vec.add(acc, [0, G0, 0])) / G0,
    rpm: rpmFor(s.power, tas),
  };
  return s;
}

// World positions of the wheel contact points.
export function gearWorld(state) {
  return {
    left: vec.add(state.pos, quat.rotate(state.q, M.mainGear[0])),
    right: vec.add(state.pos, quat.rotate(state.q, M.mainGear[1])),
    nose: vec.add(state.pos, quat.rotate(state.q, M.noseGear)),
  };
}

export const EYE_OFFSET = M.eye;
export const GEAR_DROP = -M.mainGear[0][1];

// ---------- steady-state trim ----------
// Wings-level, coordinated, steady flight at a given CAS and air-relative flight-path angle.
export function solveTrim({ casKt, gammaDeg, flaps, massKg = M.massLb * LB, y = 300 }) {
  const rho = density(y);
  const tas = casKt * KT * Math.sqrt(RHO0 / rho);
  const W = massKg * G0;
  const gam = gammaDeg * Math.PI / 180;
  const qbar = 0.5 * rho * tas * tas;
  const residual = (alpha) => {
    const co = aeroCoefficients({ alpha, beta: 0, flaps });
    const L = co.cl * qbar * S, D = co.cd * qbar * S;
    const T = (D + W * Math.sin(gam)) / Math.cos(alpha);
    return { r: L + T * Math.sin(alpha) - W * Math.cos(gam), T, co };
  };
  let lo = -0.12, hi = stallAlpha(flaps) - 1e-4;
  if (residual(hi).r < 0) return { ok: false, reason: 'below stall speed' };
  for (let i = 0; i < 80; i++) { const mid = (lo + hi) / 2; if (residual(mid).r > 0) hi = mid; else lo = mid; }
  const alpha = (lo + hi) / 2;
  const { T } = residual(alpha);
  const full = thrust(1, tas, rho), idle = thrust(0, tas, rho);
  const power = (T - idle) / (full - idle);
  const tc = T / (qbar * S);
  const rest = aeroCoefficients({ alpha, beta: 0, flaps, tc }).cm;
  const deRad = -rest / M.cmDe;
  const elevator = deRad >= 0 ? deRad / M.elevatorUpRad : deRad / M.elevatorDownRad;
  return { ok: power >= 0 && power <= 1, alpha, power, elevator, tas, thrust: T, rho };
}

// Build a trimmed state on a given track (deg) with air-relative path angle.
export function trimmedState({ pos, trackDeg, casKt, gammaDeg, flaps, wind = [0, 0, 0] }) {
  const t = solveTrim({ casKt, gammaDeg, flaps, y: pos[1] });
  if (!t.ok && !(t.power > 1 || t.power < 0)) throw new Error('trim failed: ' + t.reason);
  // heading that yields the desired ground track with the given wind (wind correction angle)
  const trk = trackDeg * Math.PI / 180;
  const along = [Math.sin(trk), 0, -Math.cos(trk)], right = [Math.cos(trk), 0, Math.sin(trk)];
  const horizTas = t.tas * Math.cos(gammaDeg * Math.PI / 180);
  const wCross = vec.dot(wind, right);
  const wca = Math.asin(clamp(-wCross / horizTas, -0.9, 0.9));
  const headingDeg = trackDeg + wca * 180 / Math.PI;
  const pitch = gammaDeg * Math.PI / 180 + t.alpha;
  const q = attitudeQuat(headingDeg, pitch, 0);
  const vAirBody = [0, -t.tas * Math.sin(t.alpha), -t.tas * Math.cos(t.alpha)];
  const vel = vec.add(quat.rotate(q, vAirBody), wind);
  const power = clamp(t.power, 0, 1);
  return createState({ pos: [...pos], vel, q, throttle: power, power, flaps, flapTarget: flaps, trim: t.elevator, ctl: { e: t.elevator, a: 0, r: 0 } });
}
