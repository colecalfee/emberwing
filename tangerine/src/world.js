// World definition: the authored route, the height function, surfaces and the
// hangar layout. Everything that physics, rendering and audio agree on lives here.
import { makeSimplex, mulberry32, clamp, lerp, smoothstep } from './noise.js';

const sA = makeSimplex(11);
const sB = makeSimplex(23);
const sC = makeSimplex(37);
const sD = makeSimplex(51);

// ---------------------------------------------------------------------------
// Sun: late-afternoon, west-south-west, 34° up. Hard light, long shade.
const SUN_AZ = (255 * Math.PI) / 180;
const SUN_EL = (34 * Math.PI) / 180;
export const SUN_DIR = {
  x: Math.sin(SUN_AZ) * Math.cos(SUN_EL),
  y: Math.sin(SUN_EL),
  z: -Math.cos(SUN_AZ) * Math.cos(SUN_EL),
};

export const BASIN_LEVEL = -6;

// ---------------------------------------------------------------------------
// Hangar + apron + runway layout. Door faces SW (azimuth 215°) so the sun
// (azimuth 255°) slants through it and lays a long diagonal patch on the floor.
const DOOR_AZ = (215 * Math.PI) / 180;
const D = { x: Math.sin(DOOR_AZ), z: -Math.cos(DOOR_AZ) }; // out of the door
const P = { x: -D.z, z: D.x }; // across the door (right when looking out)
const HC = { x: -860, z: 2560 };
export const HANGAR = {
  center: HC,
  dir: D,
  across: P,
  width: 30, // along P
  depth: 20, // along D
  eave: 6.6,
  ridge: 9.2,
  doorWidth: 20,
  doorHeight: 6.0,
  floorY: BASIN_LEVEL + 0.12,
  doorCenter: { x: HC.x + D.x * 10, z: HC.z + D.z * 10 },
  apronDepth: 52,
  apronHalf: 36,
  taxiHalf: 8.5,
  runwayLength: 640,
  runwayHalf: 9,
  heading: Math.atan2(-D.x, -D.z), // yaw so that local -Z points along D
};
// local coords relative to the door: u = out along D, v = across along P
export function hangarLocal(x, z) {
  const dx = x - HANGAR.doorCenter.x, dz = z - HANGAR.doorCenter.z;
  return { u: dx * D.x + dz * D.z, v: dx * P.x + dz * P.z };
}
export function hangarWorld(u, v) {
  return { x: HANGAR.doorCenter.x + D.x * u + P.x * v, z: HANGAR.doorCenter.z + D.z * u + P.z * v };
}
export function inApron(x, z, margin = 0) {
  const { u, v } = hangarLocal(x, z);
  return u > -0.5 - margin && u < HANGAR.apronDepth + margin && Math.abs(v) < HANGAR.apronHalf + margin;
}
export function inTaxiLane(x, z, margin = 0) {
  const { u, v } = hangarLocal(x, z);
  return u > -2 && u < HANGAR.apronDepth + HANGAR.runwayLength && Math.abs(v) < HANGAR.taxiHalf + margin;
}
export function inRunway(x, z, margin = 0) {
  const { u, v } = hangarLocal(x, z);
  return u >= HANGAR.apronDepth - margin && u < HANGAR.apronDepth + HANGAR.runwayLength + margin && Math.abs(v) < HANGAR.runwayHalf + margin;
}
export function inHangar(x, z, margin = 0) {
  const { u, v } = hangarLocal(x, z);
  return u < margin && u > -HANGAR.depth - margin && Math.abs(v) < HANGAR.width / 2 + margin;
}

// ---------------------------------------------------------------------------
// The route. Control points (x east, z south) with a section label per span.
// start → playa hardpack (speed) → rough wash → loose bend → climb → crest →
// descent to the apron. The hangar is hidden by the ridge until the crest.
const CONTROL = [
  [36, 3, 'start'], [0, 0, 'start'], [-120, -6, 'start'], [-250, 14, 'start'], [-380, 66, 'playa'],
  [-650, 228, 'playa'], [-950, 420, 'playa'], [-1250, 598, 'playa'], [-1490, 752, 'rough'],
  [-1630, 892, 'rough'], [-1696, 1076, 'rough'], [-1680, 1258, 'rough'], [-1604, 1416, 'run'],
  [-1520, 1494, 'run'], [-1400, 1538, 'run'], [-1270, 1560, 'loose'], [-1170, 1568, 'loose'],
  [-1134.6, 1582.6, 'loose'], [-1120, 1618, 'loose'], [-1119, 1680, 'climb'], [-1106, 1820, 'climb'],
  [-1090, 1960, 'climb'], [-1068, 2072, 'climb'], [-1050, 2180, 'descent'],
  [-1012, 2330, 'descent'], [-972, 2452, 'descent'], [-950, 2530, 'apron'], [-916, 2572, 'apron'],
  [-896, 2585, 'apron'],
];

export const SECTION = { start: 0, playa: 1, rough: 2, loose: 3, climb: 4, descent: 5, apron: 6, run: 7 };
const SECTION_NAMES = Object.keys(SECTION);
// per-section: road half width, height smoothing radius (m)
const SECTION_HALF = [4.6, 7.0, 4.4, 6.0, 4.6, 5.0, 5.0, 4.8];
const SECTION_SMOOTH = [26, 70, 9, 22, 34, 34, 20, 30];
// surface keyed by section
export const SURF = { hardpack: 0, rough: 1, loose: 2, gravel: 3, desert: 4, concrete: 5, playa: 6 };
const SECTION_SURF = [SURF.gravel, SURF.hardpack, SURF.rough, SURF.loose, SURF.gravel, SURF.gravel, SURF.gravel, SURF.gravel];

// Physical properties per surface. mu = peak grip, slide = grip kept past the
// peak, peak = slip angle of peak (rad), roll = rolling resistance coefficient,
// bump = audio/visual roughness 0..1, dust = dust emission factor.
export const SURFACE_PROPS = [
  { name: 'hardpack', mu: 0.92, slide: 0.86, peak: 0.12, roll: 0.014, drag: 0, dust: 0.75, crunch: 0.15 },
  { name: 'rough', mu: 0.84, slide: 0.8, peak: 0.14, roll: 0.03, drag: 0, dust: 0.9, crunch: 0.55 },
  { name: 'loose', mu: 0.6, slide: 0.66, peak: 0.19, roll: 0.05, drag: 380, dust: 1.4, crunch: 1.0 },
  { name: 'gravel', mu: 0.82, slide: 0.8, peak: 0.14, roll: 0.02, drag: 0, dust: 0.85, crunch: 0.6 },
  { name: 'desert', mu: 0.68, slide: 0.72, peak: 0.17, roll: 0.07, drag: 900, dust: 1.2, crunch: 0.8 },
  { name: 'concrete', mu: 1.0, slide: 0.9, peak: 0.1, roll: 0.011, drag: 0, dust: 0.08, crunch: 0 },
  { name: 'playa', mu: 0.86, slide: 0.84, peak: 0.13, roll: 0.016, drag: 0, dust: 0.8, crunch: 0.1 },
];

function catmull(p0, p1, p2, p3, t) {
  // centripetal Catmull-Rom
  const alpha = 0.5;
  const d = (a, b) => Math.pow(Math.hypot(b[0] - a[0], b[1] - a[1]), alpha) || 1e-4;
  const t0 = 0, t1 = t0 + d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3);
  const tt = lerp(t1, t2, t);
  const L = (a, b, ta, tb) => [
    ((tb - tt) / (tb - ta)) * a[0] + ((tt - ta) / (tb - ta)) * b[0],
    ((tb - tt) / (tb - ta)) * a[1] + ((tt - ta) / (tb - ta)) * b[1],
  ];
  const A1 = L(p0, p1, t0, t1), A2 = L(p1, p2, t1, t2), A3 = L(p2, p3, t2, t3);
  const B1 = L(A1, A2, t0, t2), B2 = L(A2, A3, t1, t3);
  return L(B1, B2, t1, t2);
}

function buildRoute() {
  const pts = CONTROL.map((c) => [c[0], c[1]]);
  const ext0 = [2 * pts[0][0] - pts[1][0], 2 * pts[0][1] - pts[1][1]];
  const n = pts.length;
  const extN = [2 * pts[n - 1][0] - pts[n - 2][0], 2 * pts[n - 1][1] - pts[n - 2][1]];
  const all = [ext0, ...pts, extN];
  const dense = [];
  for (let i = 0; i < n - 1; i++) {
    const steps = 60;
    for (let k = 0; k < steps; k++) {
      const p = catmull(all[i], all[i + 1], all[i + 2], all[i + 3], k / steps);
      dense.push([p[0], p[1], i]);
    }
  }
  dense.push([pts[n - 1][0], pts[n - 1][1], n - 2]);
  // arc-length resample at 1 m
  const cum = [0];
  for (let i = 1; i < dense.length; i++) cum.push(cum[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
  const length = cum[cum.length - 1];
  const N = Math.floor(length) + 1;
  const x = new Float64Array(N), z = new Float64Array(N), tx = new Float64Array(N), tz = new Float64Array(N);
  const sec = new Uint8Array(N);
  let j = 0;
  for (let i = 0; i < N; i++) {
    const s = Math.min(i, length);
    while (j < cum.length - 2 && cum[j + 1] < s) j++;
    const f = (s - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]);
    x[i] = lerp(dense[j][0], dense[j + 1][0], f);
    z[i] = lerp(dense[j][1], dense[j + 1][1], f);
    sec[i] = SECTION[CONTROL[dense[j][2]][2]];
  }
  for (let i = 0; i < N; i++) {
    const a = Math.max(0, i - 1), b = Math.min(N - 1, i + 1);
    const dx = x[b] - x[a], dz = z[b] - z[a];
    const l = Math.hypot(dx, dz) || 1;
    tx[i] = dx / l; tz[i] = dz / l;
  }
  return { N, length: N - 1, x, z, tx, tz, sec };
}

export const route = buildRoute();

// spatial hash over route samples
const CELL = 32;
const grid = new Map();
for (let i = 0; i < route.N; i++) {
  const key = Math.floor(route.x[i] / CELL) * 100003 + Math.floor(route.z[i] / CELL);
  let arr = grid.get(key);
  if (!arr) grid.set(key, (arr = []));
  arr.push(i);
}

const _q = { s: 0, d: 0, dist: 1e9, i: 0, hit: false };
/** Nearest point on the route centerline within ~CELL m. Returns shared object. */
export function queryRoute(x, z, out = _q) {
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
  let best = -1, bd = 1e18;
  for (let a = -1; a <= 1; a++) {
    for (let b = -1; b <= 1; b++) {
      const arr = grid.get((cx + a) * 100003 + (cz + b));
      if (!arr) continue;
      for (let k = 0; k < arr.length; k++) {
        const i = arr[k];
        const dx = x - route.x[i], dz = z - route.z[i];
        const dd = dx * dx + dz * dz;
        if (dd < bd) { bd = dd; best = i; }
      }
    }
  }
  if (best < 0) { out.hit = false; out.dist = 1e9; out.s = 0; out.d = 0; out.i = 0; return out; }
  // refine on adjacent segments
  let bs = best, bdist = Math.sqrt(bd), bdl = 0;
  for (let k = -1; k <= 0; k++) {
    const i0 = best + k, i1 = i0 + 1;
    if (i0 < 0 || i1 >= route.N) continue;
    const ax = route.x[i0], az = route.z[i0];
    const ex = route.x[i1] - ax, ez = route.z[i1] - az;
    const len2 = ex * ex + ez * ez;
    let t = ((x - ax) * ex + (z - az) * ez) / len2;
    t = clamp(t, 0, 1);
    const px = ax + ex * t, pz = az + ez * t;
    const dd = Math.hypot(x - px, z - pz);
    if (dd <= bdist + 1e-9) { bdist = dd; bs = i0 + t; }
  }
  const i = Math.min(route.N - 1, Math.floor(bs));
  // signed lateral: + to the right of travel direction
  const rx = -route.tz[i], rz = route.tx[i];
  const fi = bs - i, i2 = Math.min(route.N - 1, i + 1);
  const cxp = lerp(route.x[i], route.x[i2], fi), czp = lerp(route.z[i], route.z[i2], fi);
  bdl = (x - cxp) * rx + (z - czp) * rz;
  out.hit = true; out.s = bs; out.i = i; out.dist = bdist; out.d = bdl;
  return out;
}

export function sectionAt(s) {
  return route.sec[clamp(Math.round(s), 0, route.N - 1)];
}
export function sectionName(s) { return SECTION_NAMES[sectionAt(s)]; }

// smoothly varying per-s attributes (half width), blended across section changes
const halfW = new Float32Array(route.N);
{
  const raw = new Float32Array(route.N);
  for (let i = 0; i < route.N; i++) raw[i] = SECTION_HALF[route.sec[i]];
  for (let i = 0; i < route.N; i++) {
    let acc = 0, c = 0;
    for (let k = -30; k <= 30; k++) { const j = clamp(i + k, 0, route.N - 1); acc += raw[j]; c++; }
    halfW[i] = acc / c;
  }
}
export function halfWidthAt(s) { return halfW[clamp(Math.round(s), 0, route.N - 1)]; }

// section blend weights (for surfaces), ±18 m crossfade
const SURF_BLEND = 18;
export function sectionWeightsAt(s, out) {
  out.fill(0);
  const i = clamp(Math.round(s), 0, route.N - 1);
  const a = clamp(i - SURF_BLEND, 0, route.N - 1), b = clamp(i + SURF_BLEND, 0, route.N - 1);
  // sample 7 points to estimate weights
  let tot = 0;
  for (let k = 0; k <= 6; k++) {
    const j = Math.round(lerp(a, b, k / 6));
    const w = 1 - Math.abs(k - 3) / 4;
    out[SECTION_SURF[route.sec[j]]] += w;
    tot += w;
  }
  for (let k = 0; k < out.length; k++) out[k] /= tot;
  return out;
}

// ---------------------------------------------------------------------------
// Base terrain (before the road is carved in)

const PLAYA = { x: -930, z: 410, a: 980, b: 430, ang: Math.atan2(598 - 66, -1250 + 380) };
const BUTTES = [
  [-2700, 260, 240, 78], [640, 1480, 300, 54], [-260, -980, 260, 46], [-2350, 2950, 360, 96],
  [420, 3400, 420, 64], [-3100, 1500, 280, 120], [1500, -300, 380, 70], [-1900, -1500, 320, 85],
];
const RIDGE_Z = 2186;
const runwayEnd = hangarWorld(HANGAR.apronDepth + HANGAR.runwayLength + 40, 0);
const basinStart = { x: HC.x - D.x * 30, z: HC.z - D.z * 30 };

function playaWeight(x, z) {
  const dx = x - PLAYA.x, dz = z - PLAYA.z;
  const c = Math.cos(PLAYA.ang), s = Math.sin(PLAYA.ang);
  const u = dx * c + dz * s, v = -dx * s + dz * c;
  const r = Math.sqrt((u / PLAYA.a) ** 2 + (v / PLAYA.b) ** 2) + 0.06 * sD(x / 160, z / 160);
  return 1 - smoothstep(0.82, 1.12, r);
}
export { playaWeight };

function segDist(x, z, a, b) {
  const ex = b.x - a.x, ez = b.z - a.z;
  const t = clamp(((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez), 0, 1);
  return Math.hypot(x - (a.x + ex * t), z - (a.z + ez * t));
}

export function basinWeight(x, z) {
  const d = segDist(x, z, basinStart, runwayEnd);
  return 1 - smoothstep(70, 260, d);
}

export function ridgeWeight(x, z) {
  const zr = RIDGE_Z + 40 * sB(x / 900, 3.1) ;
  const dz = (z - zr) / 150;
  const taper = smoothstep(-2700, -2000, x) * (1 - smoothstep(0, 600, x));
  return Math.exp(-dz * dz) * taper;
}

export function baseHeight(x, z) {
  let h = 2.5 + 7 * sA(x / 760, z / 760) + 3 * sB(x / 240, z / 240) + 0.9 * sC(x / 70, z / 70);
  // playa: dead flat lakebed
  const pw = playaWeight(x, z);
  h = lerp(h, 0.2 + 0.08 * sC(x / 300, z / 300), pw);
  // ridge that hides the basin; a saddle where the road crosses
  const rw = ridgeWeight(x, z);
  if (rw > 1e-4) {
    const saddle = Math.exp(-(((x + 1060) / 190) ** 2));
    const ridgeH = 40 - 16 * saddle + 9 * sC(x / 120, z / 120) * (1 - saddle * 0.8);
    h += rw * ridgeH;
  }
  // buttes on the horizon
  for (let k = 0; k < BUTTES.length; k++) {
    const b = BUTTES[k];
    const dist = Math.hypot(x - b[0], z - b[1]);
    if (dist < b[2] + 160) {
      const edge = b[2] * (1 + 0.12 * sA(x / 90 + k, z / 90));
      const w = 1 - smoothstep(edge - 10, edge + 110, dist);
      const cap = 1 - smoothstep(edge - 60, edge + 10, dist);
      h += b[3] * (0.25 * w * w + 0.75 * Math.pow(cap, 0.6)) ;
    }
  }
  // the basin around the hangar and runway
  const bw = basinWeight(x, z);
  if (bw > 0) h = lerp(h, BASIN_LEVEL - 0.3 + 0.25 * sC(x / 200, z / 200), bw);
  return h;
}

// Road height profile: base terrain sampled on the centerline, smoothed with
// a per-section window, plus authored rollers on the rough section.
const roadH = new Float32Array(route.N);
{
  const raw = new Float32Array(route.N);
  for (let i = 0; i < route.N; i++) raw[i] = baseHeight(route.x[i], route.z[i]);
  const prefix = new Float64Array(route.N + 1);
  for (let pass = 0; pass < 2; pass++) {
    const src = pass === 0 ? raw : roadH.slice();
    for (let i = 0; i < route.N; i++) prefix[i + 1] = prefix[i] + src[i];
    for (let i = 0; i < route.N; i++) {
      const r = Math.round(lerp(SECTION_SMOOTH[route.sec[i]], 30, 0));
      const a = clamp(i - r, 0, route.N - 1), b = clamp(i + r, 0, route.N - 1);
      roadH[i] = (prefix[b + 1] - prefix[a]) / (b - a + 1);
    }
  }
  // rollers + dips in the rough wash
  for (let i = 0; i < route.N; i++) {
    const sec = route.sec[i];
    let w = 0;
    for (let k = -25; k <= 25; k += 5) if (route.sec[clamp(i + k, 0, route.N - 1)] === SECTION.rough) w += 1 / 11;
    if (w > 0) roadH[i] += w * (0.55 * Math.sin(i / 7.5) + 0.35 * Math.sin(i / 3.9 + 1.3) - 0.3 * Math.sin(i / 17 + 0.4));
    void sec;
  }
}
export function roadHeightAt(s) {
  const i = clamp(Math.floor(s), 0, route.N - 2);
  return lerp(roadH[i], roadH[i + 1], clamp(s - i, 0, 1));
}

// rough-section rocks/holes: hashed bumps in (s, d) space
function hash2(i, j) {
  let h = (i * 374761393 + j * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function roughBumps(s, d) {
  const cs = 3.2, cd = 2.2;
  const i0 = Math.floor(s / cs), j0 = Math.floor(d / cd);
  let h = 0;
  for (let a = -1; a <= 1; a++) {
    for (let b = -1; b <= 1; b++) {
      const i = i0 + a, j = j0 + b;
      const r1 = hash2(i, j), r2 = hash2(i + 71, j - 13), r3 = hash2(i - 5, j + 97);
      if (r1 < 0.45) continue;
      const bs = (i + r2) * cs, bd = (j + r3) * cd;
      const sig = 0.55 + 0.5 * r2;
      const amp = (r3 > 0.42 ? 1 : -0.8) * (0.05 + 0.1 * r1);
      const ds = s - bs, dd = d - bd;
      h += amp * Math.exp(-(ds * ds + dd * dd) / (sig * sig));
    }
  }
  return h;
}
export function roughRockAt(i, j) {
  // exposed for scatter: returns bump params for cell
  const cs = 3.2, cd = 2.2;
  const r1 = hash2(i, j), r2 = hash2(i + 71, j - 13), r3 = hash2(i - 5, j + 97);
  if (r1 < 0.45 || r3 <= 0.42) return null;
  return { s: (i + r2) * cs, d: (j + r3) * cd, size: 0.55 + 0.5 * r2, amp: 0.05 + 0.1 * r1 };
}

const _w = new Float32Array(7);
const _rq = { s: 0, d: 0, dist: 1e9, i: 0, hit: false };

/** Final terrain height (m). detail=false omits road-top features (for the coarse mesh). */
export function heightAt(x, z, detail = true) {
  let h = baseHeight(x, z);
  const q = queryRoute(x, z, _rq);
  if (q.hit) {
    const hw = halfWidthAt(q.s);
    const ad = Math.abs(q.d);
    if (ad < hw + 26) {
      const rh = roadHeightAt(q.s);
      // corridor levels to the road (cuts and fills)
      const wc = 1 - smoothstep(hw + 1.5, hw + 24, ad);
      h = lerp(h, rh - 0.05, wc * wc * (3 - 2 * wc));
      const sec = sectionAt(q.s);
      sectionWeightsAt(q.s, _w);
      // road top
      const wr = detail ? 1 - smoothstep(hw - 0.5, hw + 1.2, ad) : 0;
      if (wr > 0) {
        let top = rh - 0.07 * (ad / hw) ** 2; // crown
        // wheel tracks
        const rutDepth = 0.012 + 0.05 * _w[SURF.loose] + 0.02 * _w[SURF.rough];
        const t1 = Math.exp(-(((ad - 0.78) / 0.32) ** 2));
        top -= rutDepth * t1;
        if (_w[SURF.rough] > 0) {
          top += _w[SURF.rough] * (roughBumps(q.s, q.d) + 0.012 * Math.sin(q.s * 5.4));
        }
        if (_w[SURF.loose] > 0) top += _w[SURF.loose] * 0.05 * sC(q.s / 3, q.d / 2);
        h = lerp(h, top, wr);
      }
      // graded windrow berms along the edges (legible road edge)
      const bermH = sec === SECTION.playa ? 0.32 : sec === SECTION.loose ? 0.55 : 0.45;
      const bc = hw + 1.9;
      const bermW = sec === SECTION.loose ? 1.6 : 1.15;
      const bt = (ad - bc) / bermW;
      if (detail && bt > -2.5 && bt < 2.5) h += bermH * Math.exp(-bt * bt) * (0.75 + 0.25 * sC(q.s / 9, q.d));
    }
  }
  // off-road scrub roughness (fades in away from the road and playa)
  const off = q.hit ? smoothstep(halfWidthAt(q.s) + 3, halfWidthAt(q.s) + 9, Math.abs(q.d)) : 1;
  if (off > 0) {
    const pw = playaWeight(x, z);
    h += off * (1 - pw) * (0.07 * sB(x / 2.6, z / 2.6) + 0.16 * sA(x / 8, z / 8));
  }
  // apron + runway slabs
  const L = hangarLocal(x, z);
  const av = Math.abs(L.v);
  const ea = Math.min(L.u + HANGAR.depth + 1, HANGAR.apronDepth + 1 - L.u, HANGAR.apronHalf + 1 - av);
  const er = L.u > HANGAR.apronDepth - 2 ? Math.min(HANGAR.apronDepth + HANGAR.runwayLength + 1 - L.u, HANGAR.runwayHalf + 1 - av) : -1;
  const inside = Math.max(ea, er);
  if (inside > 0) h = lerp(h, HANGAR.floorY, smoothstep(0, 1.2, inside));
  return h;
}

export function normalAt(x, z, out) {
  const e = 0.35;
  const hx = heightAt(x + e, z) - heightAt(x - e, z);
  const hz = heightAt(x, z + e) - heightAt(x, z - e);
  let nx = -hx, ny = 2 * e, nz = -hz;
  const l = Math.hypot(nx, ny, nz);
  out.x = nx / l; out.y = ny / l; out.z = nz / l;
  return out;
}

// ---------------------------------------------------------------------------
// Surfaces

const _sq = { s: 0, d: 0, dist: 1e9, i: 0, hit: false };
/** Surface weights at a point (Float32Array of length 7, indexed by SURF). */
export function surfaceAt(x, z, out) {
  out.fill(0);
  if (inApron(x, z) || inRunway(x, z) || inHangar(x, z)) { out[SURF.concrete] = 1; return out; }
  const q = queryRoute(x, z, _sq);
  let roadW = 0;
  if (q.hit) {
    const hw = halfWidthAt(q.s);
    roadW = 1 - smoothstep(hw + 0.3, hw + 2.2, Math.abs(q.d));
  }
  if (roadW > 0) {
    sectionWeightsAt(q.s, _w);
    for (let k = 0; k < 7; k++) out[k] += _w[k] * roadW;
  }
  const rest = 1 - roadW;
  if (rest > 0) {
    const pw = playaWeight(x, z);
    out[SURF.playa] += rest * pw;
    out[SURF.desert] += rest * (1 - pw);
  }
  return out;
}

export function blendProps(w, out) {
  out.mu = 0; out.slide = 0; out.peak = 0; out.roll = 0; out.drag = 0; out.dust = 0; out.crunch = 0;
  for (let k = 0; k < 7; k++) {
    const wk = w[k];
    if (wk <= 0) continue;
    const p = SURFACE_PROPS[k];
    out.mu += p.mu * wk; out.slide += p.slide * wk; out.peak += p.peak * wk; out.roll += p.roll * wk;
    out.drag += p.drag * wk; out.dust += p.dust * wk; out.crunch += p.crunch * wk;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Key route stations
function findS(pred) { for (let i = 0; i < route.N; i++) if (pred(i)) return i; return route.N - 1; }
export const STATIONS = {
  carStart: 36,
  playaStart: findS((i) => route.sec[i] === SECTION.playa),
  roughStart: findS((i) => route.sec[i] === SECTION.rough),
  looseStart: findS((i) => route.sec[i] === SECTION.loose),
  climbStart: findS((i) => route.sec[i] === SECTION.climb),
  crest: findS((i) => route.sec[i] === SECTION.descent),
  apron: findS((i) => route.sec[i] === SECTION.apron),
  end: route.N - 1,
};

export function routePoint(s) {
  const i = clamp(Math.floor(s), 0, route.N - 2);
  const f = clamp(s - i, 0, 1);
  return {
    x: lerp(route.x[i], route.x[i + 1], f),
    z: lerp(route.z[i], route.z[i + 1], f),
    tx: route.tx[i], tz: route.tz[i],
  };
}

export const rng = mulberry32(2024);

/** Height used for the coarse terrain mesh: smooth under the road ribbon and slabs, and dropped
 *  slightly so the exact-height ribbon/slab meshes always sit on top. */
const _mq = { s: 0, d: 0, dist: 1e9, i: 0, hit: false };
export function meshHeightAt(x, z) {
  let h = heightAt(x, z, false);
  let lower = 0;
  const q = queryRoute(x, z, _mq);
  if (q.hit) {
    const hw = halfWidthAt(q.s);
    lower = 1 - smoothstep(hw + 3.2, hw + 5.6, Math.abs(q.d));
  }
  const L = hangarLocal(x, z);
  const av = Math.abs(L.v);
  const ea = Math.min(L.u + HANGAR.depth + 1, HANGAR.apronDepth + 1 - L.u, HANGAR.apronHalf + 1 - av);
  const er = L.u > HANGAR.apronDepth - 2 ? Math.min(HANGAR.apronDepth + HANGAR.runwayLength + 1 - L.u, HANGAR.runwayHalf + 1 - av) : -9;
  const inside = Math.max(ea, er);
  lower = Math.max(lower, smoothstep(-1.5, 0.5, inside));
  return h - 0.32 * lower;
}
