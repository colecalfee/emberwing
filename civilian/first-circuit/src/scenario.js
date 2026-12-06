// First Circuit scenarios: field geometry, terrain, scripted wind, approach
// monitoring and debrief. Pure logic (no rendering), shared by the browser
// build and the Node checks.

import { trimmedState, gearWorld, airData, eulerOf, vec, quat, EYE_OFFSET, attitudeQuat } from './flight-model.js';
import { KT, FT } from './aircraft.js';

// ---------- field ----------
// A small Cartersville-inspired field: one runway, 01/19, rolling north-Georgia
// Piedmont, pines and bare hardwoods, a river under the final approach. Not a
// survey of any real airport. Dimensions are prototype values.
export const RUNWAY = {
  headingDeg: 10,             // runway 01, treated as true heading in the prototype
  lengthM: 1500,              // ~4,900 ft
  widthM: 30,                 // ~100 ft
  aimPointM: 300,             // ~1,000 ft aiming-point markings
  glidepathDeg: 3,
  papiSettingsDeg: [2.5, 2.8333, 3.1667, 3.5], // outboard → inboard (2°30', 2°50', 3°10', 3°30')
};
const H = RUNWAY.headingDeg * Math.PI / 180;
export const RWY_DIR = [Math.sin(H), 0, -Math.cos(H)];
export const RWY_RIGHT = [Math.cos(H), 0, Math.sin(H)];
export const rwyPoint = (along, lat = 0, y = 0) => [RWY_DIR[0] * along + RWY_RIGHT[0] * lat, y, RWY_DIR[2] * along + RWY_RIGHT[2] * lat];
export const rwyCoords = (p) => ({ along: p[0] * RWY_DIR[0] + p[2] * RWY_DIR[2], lat: p[0] * RWY_RIGHT[0] + p[2] * RWY_RIGHT[2] });
export const PAPI_POS = rwyPoint(RUNWAY.aimPointM, -(RUNWAY.widthM / 2 + 15), 0.9);
export const WINDSOCK_POS = rwyPoint(150, -(RUNWAY.widthM / 2 + 45), 0);
export const WINDSOCK_HEIGHT = 6.5;
export const SMOKE_POS = rwyPoint(650, -620, 0); // farm burn pile west of the field, in view along the final

// ---------- terrain ----------
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// River winds roughly east-west across the final approach ~1.25 km south of the threshold.
// Returns the river centreline's along-runway coordinate for a given lateral offset.
export function riverAlong(lat) {
  return -1250 + Math.sin(lat * 0.0011) * 180 + Math.sin(lat * 0.0031 + 1.3) * 60;
}
export const RIVER_DEPTH = 12, RIVER_SIGMA = 140;
export function terrainHeight(x, z) {
  const { along, lat } = rwyCoords([x, 0, z]);
  // rolling Piedmont
  let h = Math.sin(x * 0.0021 + 0.7) * 7 + Math.cos(z * 0.0017 - 0.4) * 8
    + Math.sin((x + z) * 0.0043) * 4 + Math.sin(x * 0.0093 - z * 0.0061) * 2.2
    + Math.sin((x - z * 0.6) * 0.00065) * 16;
  // ridges away from the field
  const d = Math.hypot(x, z);
  const far = smooth(2600, 7000, d);
  h += far * (Math.pow(Math.abs(Math.sin(x * 0.0009 + Math.cos(z * 0.0007) * 1.4)), 2.2) * 95 + Math.sin(z * 0.0013) * 25);
  // a lone mountain to the north-east (Pine Mountain-like silhouette)
  const mx = x - 5200, mz = z + 6100;
  h += 230 * Math.exp(-(mx * mx + mz * mz) / (2 * 1500 * 1500));
  // keep the final approach corridor low and unobstructed
  const corridor = (1 - smooth(260, 700, Math.abs(lat))) * (1 - smooth(-5200, -4200, along)) * (1 - smooth(1800, 2600, along));
  h = h * (1 - 0.65 * corridor) - corridor * 4;
  // flatten the airport
  const inField = (1 - smooth(140, 420, Math.abs(lat))) * smooth(-700, -260, along) * (1 - smooth(1650, 2100, along));
  h *= 1 - inField;
  // river valley, carved last so the water level is predictable
  const rv = along - riverAlong(lat);
  h -= RIVER_DEPTH * Math.exp(-(rv * rv) / (2 * RIVER_SIGMA * RIVER_SIGMA));
  return h;
}
// Water surface height along the river centreline.
export function riverWaterY(lat) { const a = riverAlong(lat), p = rwyPoint(a, lat); return terrainHeight(p[0], p[2]) + 1.2; }

// ---------- wind ----------
const fromDir = (deg, kt) => { const t = deg * Math.PI / 180; return [-Math.sin(t) * kt * KT, 0, Math.cos(t) * kt * KT]; };
const heightFactor = (h) => Math.max(0.3, Math.min(1.45, Math.pow(Math.max(h, 0.5) / 10, 1 / 7)));

export const SCENARIOS = {
  calm: {
    id: 'calm', number: 1, title: 'CALM AIR', awos: 'Wind calm · Visibility 7 · Sky clear',
    initialWindFrom: 0, initialWindKt: 0,
  },
  shift: {
    id: 'shift', number: 2, title: 'WIND CHANGE', awos: 'Wind 020 at 11 · A shift is coming through',
    initialWindFrom: 20, initialWindKt: 11,
    shiftBelowFt: 450, shiftFallbackS: 75, shiftDurationS: 7,
    afterWindFrom: 290, afterWindKt: 9, gustKt: 6, transitionSinkMs: 1.1,
  },
};

// Deterministic, smooth gust signal in 0..1
const gust = (t) => 0.5 + 0.22 * Math.sin(t * 0.83 + 0.4) + 0.17 * Math.sin(t * 2.11 + 1.9) + 0.11 * Math.sin(t * 4.7 + 0.2);

export function createWind(scenario) {
  const sc = SCENARIOS[scenario];
  const w = { sc, shiftStart: null };
  w.update = (t, agl) => {
    if (sc.id === 'shift' && w.shiftStart === null && (agl / FT <= sc.shiftBelowFt || t >= sc.shiftFallbackS)) w.shiftStart = t;
  };
  w.progress = (t) => (w.shiftStart === null ? 0 : smooth(0, sc.shiftDurationS, t - w.shiftStart));
  // wind (air-mass velocity, m/s) at a world position and time
  w.at = (pos, t, groundY = 0) => {
    const h = Math.max(0, pos[1] - groundY);
    if (sc.id === 'calm') return [0, 0, 0];
    const k = w.progress(t);
    const a = fromDir(sc.initialWindFrom, sc.initialWindKt);
    const gustAmt = k * sc.gustKt * gust(t + pos[0] * 0.004 + pos[2] * 0.003);
    const b = fromDir(sc.afterWindFrom, sc.afterWindKt + gustAmt);
    const f = heightFactor(h);
    const out = [(a[0] * (1 - k) + b[0] * k) * f, 0, (a[2] * (1 - k) + b[2] * k) * f];
    // brief sinking air while the shift passes, fading near the ground
    if (w.shiftStart !== null) {
      const dt = t - w.shiftStart;
      const pulse = Math.exp(-Math.pow((dt - sc.shiftDurationS * 0.55) / (sc.shiftDurationS * 0.35), 2));
      out[1] = -sc.transitionSinkMs * pulse * smooth(3, 40, h);
      out[1] += k * 0.35 * Math.sin(t * 3.1 + pos[0] * 0.01) * smooth(2, 30, h); // light mechanical turbulence
    }
    return out;
  };
  // surface wind for display / windsock, 10 m reference height
  w.surface = (t) => w.at([WINDSOCK_POS[0], WINDSOCK_HEIGHT + 3.5, WINDSOCK_POS[2]], t);
  return w;
}

export const STALL_HORN_MARGIN_RAD = 5.0 * Math.PI / 180; // horn this far below stall AOA (tuned so it sounds 5–10 kt above stall at 1 g)

// ---------- start state ----------
export const START = { alongM: -3400, casKt: 65, flaps: 30 };
export function startState(scenario) {
  const wind = createWind(scenario);
  const distToAim = -START.alongM + RUNWAY.aimPointM;
  const y = Math.tan(RUNWAY.glidepathDeg * Math.PI / 180) * distToAim - EYE_OFFSET[1] + 0.8;
  const pos = rwyPoint(START.alongM, 0, y);
  const wv = wind.at(pos, 0, terrainHeight(pos[0], pos[2]));
  const headwind = -vec.dot(wv, RWY_DIR);
  // air-relative path angle that gives a 3° path over the ground
  const tasGuess = START.casKt * KT * 1.01;
  const gs = tasGuess - headwind;
  const gammaAir = -Math.atan(Math.tan(RUNWAY.glidepathDeg * Math.PI / 180) * gs / tasGuess) * 180 / Math.PI;
  const s = trimmedState({ pos, trackDeg: RUNWAY.headingDeg, casKt: START.casKt, gammaDeg: gammaAir, flaps: START.flaps, wind: wv });
  return { state: s, wind };
}

// ---------- observations ----------
export function eyeWorld(state) { return vec.add(state.pos, quat.rotate(state.q, EYE_OFFSET)); }

export function papi(eye) {
  const dx = eye[0] - PAPI_POS[0], dz = eye[2] - PAPI_POS[2];
  const ang = Math.atan2(eye[1] - PAPI_POS[1], Math.hypot(dx, dz)) * 180 / Math.PI;
  // white fraction per unit with a narrow (~3 arc-minute) transition, outboard first
  return RUNWAY.papiSettingsDeg.map((s) => smooth(s - 0.025, s + 0.025, ang));
}

export function observe(state, wind) {
  const ground = terrainHeight(state.pos[0], state.pos[2]);
  const gear = gearWorld(state);
  const gearAgl = Math.min(gear.left[1], gear.right[1], gear.nose[1]) - ground;
  const air = airData(state, wind.at(state.pos, state.t, ground));
  const eye = eyeWorld(state);
  const { along, lat } = rwyCoords(state.pos);
  const distAim = RUNWAY.aimPointM - along;
  const gpDev = Math.atan2(eye[1], Math.max(1, distAim)) * 180 / Math.PI - RUNWAY.glidepathDeg;
  const e = eulerOf(state.q);
  const track = (Math.atan2(state.vel[0], -state.vel[2]) * 180 / Math.PI + 360) % 360;
  return {
    t: state.t, ground, gearAgl, aglFt: gearAgl / FT, cas: air.cas / KT, tas: air.tas, alpha: air.alpha, beta: air.beta,
    vsFpm: state.vel[1] / FT * 60, along, lat, latRate: vec.dot(state.vel, RWY_RIGHT), gs: vec.dot(state.vel, RWY_DIR),
    distAim, gpDev, heading: e.heading, pitch: e.pitch, bank: e.bank, track,
    p: state.w[0], q: state.w[1], r: state.w[2], throttle: state.throttle, power: state.power, flaps: state.flaps, flapTarget: state.flapTarget,
    papi: papi(eye), stallMargin: state.last ? state.last.stallMargin : 1, rpm: state.last ? state.last.rpm : 0,
  };
}

const angDiff = (a, b) => ((a - b + 540) % 360) - 180;
const fmt = (n, d = 0) => (d < 0 ? String(Math.round(n / 10 ** -d) * 10 ** -d) : Number(n).toFixed(d));
const papiWords = (p) => { const white = p.filter((x) => x > 0.5).length; return ['four red — low', 'three red — slightly low', 'two white, two red — on path', 'three white — slightly high', 'four white — high'][white]; };

// ---------- session: monitors one approach, decides outcome, writes debrief ----------
export function createSession(scenario) {
  const { state, wind } = startState(scenario);
  const S = {
    scenario, state, wind, phase: 'approach', // approach | goaround | rollout | ended
    outcome: null, events: [], decision: null, touchdown: null,
    below500: { minCas: 1e9, maxCas: 0, minGp: 1e9, maxGp: -1e9, maxLat: 0, entered: false },
    ga: { confirmT: null, minCas: 1e9, flaps20T: null, maxAgl: 0, climbT: 0 },
    stallBelow300: false, rollout: null, endedT: null,
  };

  S.update = (obs, dt = 1 / 120) => {
    if (S.phase === 'ended') return;
    wind.update(obs.t, obs.gearAgl);
    if (obs.stallMargin < 0 && obs.aglFt < 300) S.stallBelow300 = true;

    if (S.phase === 'approach') {
      if (obs.aglFt < 500 && obs.along < 0) {
        const b = S.below500; b.entered = true;
        b.minCas = Math.min(b.minCas, obs.cas); b.maxCas = Math.max(b.maxCas, obs.cas);
        b.minGp = Math.min(b.minGp, obs.gpDev); b.maxGp = Math.max(b.maxGp, obs.gpDev);
        b.maxLat = Math.max(b.maxLat, Math.abs(obs.lat));
      }
      // the decision: throttle advanced toward full while still airborne on approach
      if (!S.decision && obs.throttle >= 0.85 && obs.gearAgl > 0.3) {
        S.decision = { t: obs.t, aglFt: obs.aglFt, cas: obs.cas, gpDev: obs.gpDev, lat: obs.lat, papi: obs.papi, distM: -obs.along, flaps: obs.flaps };
      }
      if (S.decision && obs.throttle < 0.6) { S.decision = null; S.ga.minCas = 1e9; S.ga.flaps20T = null; } // pulled back: not a go-around
      if (S.decision) {
        S.ga.minCas = Math.min(S.ga.minCas, obs.cas);
        if (S.ga.flaps20T === null && obs.flapTarget <= 20) S.ga.flaps20T = obs.t;
        S.ga.climbT = obs.vsFpm > 100 ? S.ga.climbT + dt : 0;
        if (S.ga.climbT > 1.2 || obs.aglFt > S.decision.aglFt + 60) {
          S.phase = 'goaround'; S.ga.confirmT = obs.t;
          S.events.push({ t: obs.t, type: 'goaround' });
        }
      }
    }
    if (S.phase === 'goaround') {
      S.ga.minCas = Math.min(S.ga.minCas, obs.cas);
      S.ga.maxAgl = Math.max(S.ga.maxAgl, obs.aglFt);
      if (S.ga.flaps20T === null && obs.flapTarget <= 20) S.ga.flaps20T = obs.t;
      const done = obs.t - S.ga.confirmT > 16 || obs.aglFt > Math.max(S.decision.aglFt + 300, 750);
      if (done && obs.vsFpm > 0) S.finish('goaround', obs);
    }
  };

  // called by the integrator each step before physics, for ground contact
  S.contact = (obs) => {
    if (S.phase === 'rollout' || S.phase === 'ended') return false;
    if (obs.gearAgl > 0) return false;
    const gear = gearWorld(S.state);
    const ground = obs.ground;
    const noseFirst = gear.nose[1] - ground <= Math.min(gear.left[1], gear.right[1]) - ground + 0.02 && obs.pitch < 0;
    const onRunway = Math.abs(obs.lat) <= RUNWAY.widthM / 2 + 1 && obs.along >= -5 && obs.along <= RUNWAY.lengthM;
    const crab = angDiff(obs.heading, obs.track);
    const sink = -obs.vsFpm;
    const td = { t: obs.t, sink, cas: obs.cas, along: obs.along, lat: obs.lat, bank: obs.bank * 180 / Math.PI, crab, noseFirst, onRunway, pitch: obs.pitch * 180 / Math.PI };
    S.touchdown = td;
    let severity = 'landed';
    if (!onRunway || sink > 950 || Math.abs(td.bank) > 11 || (noseFirst && sink > 450)) severity = 'accident';
    else if (sink > 500 || Math.abs(crab) > 7 || noseFirst || Math.abs(td.bank) > 6) severity = 'firm';
    td.severity = severity;
    if (severity === 'accident') { S.finish('accident', obs); return true; }
    S.phase = 'rollout';
    S.rollout = { startT: obs.t, pitch0: obs.pitch, heading0: obs.heading, speed: Math.max(0, obs.gs) };
    return true;
  };

  S.finish = (kind, obs) => {
    S.phase = 'ended'; S.endedT = obs.t; S.outcome = kind;
    S.debrief = writeDebrief(S);
  };
  return S;
}

export function writeDebrief(S) {
  const b = S.below500, lines = [];
  if (S.outcome === 'goaround') {
    const d = S.decision;
    lines.push(`Power up at ${fmt(d.aglFt)} ft, ${fmt(Math.max(0, d.distM) / 1852, 2)} nm from the threshold.`);
    const notes = [];
    if (d.cas < 60) notes.push(`airspeed ${fmt(d.cas)} kt, below the 65 kt target`);
    else if (d.cas > 72) notes.push(`airspeed ${fmt(d.cas)} kt, fast`);
    notes.push(`PAPI ${papiWords(d.papi)}`);
    if (Math.abs(d.lat) > 15) notes.push(`${fmt(Math.abs(d.lat))} m ${d.lat > 0 ? 'right' : 'left'} of centreline`);
    lines.push('At that moment: ' + notes.join('; ') + '.');
    lines.push(`Lowest speed in the climb: ${fmt(S.ga.minCas)} kt. ` + (S.ga.flaps20T !== null ? `Flaps 20 selected ${fmt(S.ga.flaps20T - d.t, 1)} s after power.` : 'Flaps stayed at 30. The handbook flow retracts to 20 right after full power.'));
    if (S.wind.shiftStart !== null && d.t > S.wind.shiftStart) lines.push('The wind had shifted from a headwind to a gusty crosswind from the left.');
    return { title: 'GO-AROUND', subtitle: 'A good decision. You can always go around.', lines };
  }
  if (S.outcome === 'accident') {
    const td = S.touchdown;
    if (!td) lines.push('The airplane met the ground before the runway.');
    else {
      if (!td.onRunway) lines.push(`Touchdown off the runway surface (${fmt(td.along)} m from the threshold, ${fmt(Math.abs(td.lat))} m ${td.lat > 0 ? 'right' : 'left'} of centreline).`);
      if (td.sink > 950) lines.push(`Descent rate at contact about ${fmt(td.sink, -1)} fpm.`);
      if (Math.abs(td.bank) > 11) lines.push(`Bank at contact ${fmt(Math.abs(td.bank))}°.`);
      if (td.noseFirst) lines.push('Nosewheel contacted first.');
    }
    if (S.stallBelow300) lines.push('The wing stalled below 300 ft.');
    lines.push('A go-around was available until the wheels touched.');
    return { title: 'FLIGHT ENDED', subtitle: 'The approach did not end on the runway safely.', lines };
  }
  // landed or firm
  const td = S.touchdown;
  lines.push(`Touchdown ${fmt(td.along)} m past the threshold (aim point ${RUNWAY.aimPointM} m), ${fmt(Math.abs(td.lat), 1)} m ${td.lat >= 0 ? 'right' : 'left'} of centreline.`);
  lines.push(`Descent at contact ${fmt(Math.max(0, td.sink), -1)} fpm, airspeed ${fmt(td.cas)} kt, pitch ${fmt(td.pitch, 1)}°.`);
  if (Math.abs(td.crab) > 3) lines.push(`Nose ${fmt(Math.abs(td.crab))}° ${td.crab > 0 ? 'right' : 'left'} of the track at contact: side load on the gear. A wing-low slip aligns the nose.`);
  if (td.noseFirst) lines.push('Nosewheel touched first or with the mains.');
  if (b.entered) lines.push(`Below 500 ft: airspeed ${fmt(b.minCas)}–${fmt(b.maxCas)} kt; glidepath ${b.minGp >= 0 ? '+' : ''}${fmt(b.minGp, 1)}° to ${b.maxGp >= 0 ? '+' : ''}${fmt(b.maxGp, 1)}°.`);
  if (S.stallBelow300) lines.push('The stall warning margin was used up below 300 ft.');
  return td.severity === 'firm'
    ? { title: 'LANDED FIRMLY', subtitle: 'Worth talking through with an instructor.', lines }
    : { title: 'LANDED', subtitle: 'Fly it again, or try the wind change.', lines };
}

// Kinematic ground roll after a survivable touchdown (the ground roll is not physically modelled).
export function stepRollout(S, dt) {
  const s = S.state, r = S.rollout;
  r.speed = Math.max(0, r.speed - 2.1 * dt);
  const k = Math.min(1, (s.t - r.startT) / 2.2);
  const pitch = r.pitch0 * (1 - k) + (-0.5 * Math.PI / 180) * k;
  const heading = r.heading0 + angDiff(RUNWAY.headingDeg, r.heading0) * Math.min(1, (s.t - r.startT) / 3);
  const yawR = heading * Math.PI / 180;
  const fwd = [Math.sin(yawR), 0, -Math.cos(yawR)];
  s.vel = vec.scale(fwd, r.speed);
  s.pos = vec.add(s.pos, vec.scale(s.vel, dt));
  s.q = rollQuat(heading, pitch);
  const drop = 1.25 + 0.05;
  s.pos[1] = terrainHeight(s.pos[0], s.pos[2]) + drop;
  s.w = [0, 0, 0];
  s.t += dt;
  s.throttle = Math.min(s.throttle, 0); s.power += (0 - s.power) * (1 - Math.exp(-dt / 0.6));
  if (s.last) { s.last.tas = r.speed; s.last.cas = r.speed; s.last.stallMargin = 1; s.last.rpm = 700; }
  if (r.speed <= 0.05 && s.t - r.startT > 2) S.finish(S.touchdown.severity === 'firm' ? 'firm' : 'landed', { t: s.t });
}
const rollQuat = (h, p) => attitudeQuat(h, p, 0);

// ---------- one fixed simulation step, shared by the browser and the Node checks ----------
// cmd: { elevator, aileron, rudder, rudderManual }. Throttle lever, flap target and trim are
// set on S.state by the caller before stepping.
import { step as physicsStep } from './flight-model.js';
export const DT = 1 / 120;
export function advance(S, cmd, dt = DT) {
  if (S.phase === 'ended') {
    // after a go-around the airplane keeps flying under the pilot's hands; otherwise it is at rest
    if (S.outcome === 'goaround' && !S.grounded) {
      const s = S.state, ground = terrainHeight(s.pos[0], s.pos[2]);
      physicsStep(s, cmd, S.wind.at(s.pos, s.t, ground), dt);
      const o = observe(s, S.wind); if (o.gearAgl <= 0) S.grounded = true; return o;
    }
    S.state.t += dt; return observe(S.state, S.wind);
  }
  if (S.phase === 'rollout') { stepRollout(S, dt); return observe(S.state, S.wind); }
  const s = S.state;
  const ground = terrainHeight(s.pos[0], s.pos[2]);
  const gear = gearWorld(s);
  const agl = Math.min(gear.left[1], gear.right[1], gear.nose[1]) - ground + 1.25;
  physicsStep(s, cmd, S.wind.at(s.pos, s.t, ground), dt, agl);
  const obs = observe(s, S.wind);
  if (obs.gearAgl <= 0) S.contact(obs);
  S.update(obs, dt);
  return obs;
}
