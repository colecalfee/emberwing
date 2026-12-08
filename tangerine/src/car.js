// The car: a lifted, air-cooled, impact-bumper 911 coupe in matte tangerine.
//
// Side view (stance, roofline, glass outline, arches, ducktail, bumpers, bellows, flaps, bars) is
// measured off reference/ref-01-profile.jpg at 2.30 m wheelbase. What that photo cannot show
// (plan view, front face, rear panel, cabin) follows a stock 1974-89 G-body.
//
// The shell is one loft. Each rib is a half cross-section through six feature points
//   P1 floor edge · P2 sill · P3 waist (widest) · P4 shoulder (fender crown / belt / haunch)
//   P5 inner line (hood valley / A-pillar / roof rail / lid edge) · P6 centre line
// joined by cubic Béziers whose end directions are keyed along the car, so one description gives
// proud front fenders with a sunk lid, a belt crease under the glass, the roof arc, and haunches
// that stand wider than the cabin. Glass, black trim, shut lines and the door are not separate
// meshes: they are painted into a mask atlas (side and plan projections) that the body shader
// reads, so their outlines stay crisp whatever the mesh density.
import * as THREE from 'three';
import { mergeGeometries, xform, monotone } from './geom.js';

// ---------------------------------------------------------------------------
// Dimensions (metres, ground-up). u runs rearward; the axle stations are fixed by the physics.
export const CAR = {
  length: 4.06, // bumper face to bumper face (u = uNose … uTail)
  uNose: -0.1,
  uTail: 3.96,
  uFrontAxle: 0.68,
  uRearAxle: 2.98,
  uCoG: 2.06, // 40/60 front/rear weight
  wheelR: 0.34,
  tireW: 0.245,
  cgHeight: 0.68, // CoG above ground at static ride height
  trackFrontHalf: 0.67, // tyre shoulders sit just inside the arch lips
  trackRearHalf: 0.705,
};
CAR.wheelbase = CAR.uRearAxle - CAR.uFrontAxle;

const PAINT = 0xd24b12; // hue sampled from the reference; the finish is matte (see paintMaterial)
const CLAY = 0x9c9c98;
const TRIM = 0x121212;
const D2R = Math.PI / 180;
const S0 = -0.02, S1 = 3.875; // loft extent; the bumpers cover both ends
const zOf = (u) => u - CAR.uCoG; // body-local z (nose is -Z)
const mix = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// wheel arches: centre on the axle at hub height, cut clean through the shell by the shader
const ARCH = [
  { u: CAR.uFrontAxle, R: 0.4, xin: 0.5, flare: 0.01 },
  { u: CAR.uRearAxle, R: 0.408, xin: 0.535, flare: 0.016 },
];

// ---------------------------------------------------------------------------
// Feature lines, keyed along the car
const F = {
  // floor / sill
  fy: monotone([[-0.02, 0.45], [0.03, 0.41], [0.12, 0.365], [0.25, 0.335], [0.9, 0.322], [2.7, 0.322], [3.35, 0.335], [3.6, 0.36], [3.8, 0.41], [3.875, 0.45]]),
  xSill: monotone([[-0.02, 0.47], [0.05, 0.61], [0.15, 0.7], [0.3, 0.752], [0.68, 0.775], [1.1, 0.752], [1.3, 0.745], [2.4, 0.745], [2.7, 0.775], [2.98, 0.8], [3.35, 0.8], [3.6, 0.78], [3.75, 0.72], [3.875, 0.6]]),
  // waist: the widest point of the section. Fenders stand proud of the doors, the rear most of all.
  wMax: monotone([[-0.02, 0.52], [0.05, 0.655], [0.1, 0.705], [0.15, 0.728], [0.3, 0.776], [0.5, 0.798], [0.68, 0.806], [0.9, 0.8], [1.1, 0.782], [1.3, 0.768], [2.3, 0.768], [2.55, 0.79], [2.75, 0.83], [2.98, 0.848], [3.25, 0.84], [3.45, 0.822], [3.6, 0.8], [3.71, 0.775], [3.8, 0.735], [3.875, 0.66]]),
  yW: monotone([[-0.02, 0.53], [0.3, 0.6], [0.5, 0.75], [0.68, 0.79], [0.86, 0.75], [1.1, 0.66], [2.5, 0.66], [2.75, 0.75], [2.98, 0.8], [3.2, 0.76], [3.4, 0.69], [3.6, 0.64], [3.71, 0.62], [3.8, 0.58], [3.875, 0.53]]),
  // shoulder P4: fender crown rising off the lamp, belt under the glass, haunch, tail
  yS: monotone([[-0.02, 0.6], [0.04, 0.612], [0.07, 0.635], [0.1, 0.73], [0.13, 0.83], [0.15, 0.868], [0.18, 0.892], [0.25, 0.917], [0.4, 0.94], [0.7, 0.962], [1.0, 0.974], [1.2, 0.975], [1.35, 0.97], [1.6, 0.967], [2.3, 0.972], [2.6, 0.985], [2.94, 0.995], [3.1, 0.985], [3.3, 0.955], [3.45, 0.915], [3.57, 0.87], [3.66, 0.81], [3.71, 0.765], [3.75, 0.715], [3.79, 0.665], [3.82, 0.63], [3.84, 0.612], [3.875, 0.604]]),
  xS: monotone([[-0.02, 0.48], [0.05, 0.575], [0.12, 0.595], [0.2, 0.602], [0.6, 0.62], [1.0, 0.64], [1.2, 0.665], [1.35, 0.7], [1.6, 0.712], [2.3, 0.705], [2.6, 0.675], [2.94, 0.645], [3.1, 0.645], [3.3, 0.66], [3.45, 0.685], [3.57, 0.712], [3.66, 0.735], [3.71, 0.745], [3.75, 0.735], [3.8, 0.7], [3.875, 0.62]]),
  // inner line P5: hood valley, A-pillar, roof rail, rear-glass edge, lid edge, ducktail end
  y1: monotone([[-0.02, 0.6], [0.04, 0.65], [0.08, 0.7], [0.12, 0.745], [0.16, 0.775], [0.25, 0.8], [0.5, 0.865], [0.8, 0.925], [1.0, 0.955], [1.2, 0.972], [1.3, 0.982], [1.36, 1.0], [1.42, 1.045], [1.5, 1.115], [1.6, 1.205], [1.7, 1.292], [1.76, 1.335], [1.82, 1.355], [1.9, 1.362], [2.1, 1.362], [2.3, 1.35], [2.45, 1.322], [2.6, 1.262], [2.75, 1.202], [2.9, 1.138], [3.05, 1.074], [3.17, 1.032], [3.3, 0.997], [3.42, 0.955], [3.52, 0.915], [3.6, 0.876], [3.68, 0.824], [3.74, 0.775], [3.77, 0.742], [3.8, 0.718], [3.816, 0.7], [3.828, 0.64], [3.836, 0.612], [3.875, 0.604]]),
  x1: monotone([[-0.02, 0.4], [0.05, 0.455], [0.2, 0.48], [0.6, 0.485], [1.0, 0.5], [1.2, 0.555], [1.3, 0.605], [1.36, 0.628], [1.45, 0.622], [1.6, 0.578], [1.76, 0.536], [1.9, 0.526], [2.3, 0.522], [2.6, 0.5], [2.9, 0.49], [3.17, 0.495], [3.4, 0.54], [3.57, 0.565], [3.71, 0.585], [3.8, 0.59], [3.875, 0.5]]),
  // centre line, against true u: lid, cowl, screen, the roof arc falling in one sweep to the
  // lid, the hollow ahead of the ducktail and the lip itself, then the tail panel
  y0: monotone([[-0.02, 0.605], [0.0, 0.655], [0.03, 0.69], [0.1, 0.745], [0.25, 0.812], [0.5, 0.885], [0.8, 0.94], [1.05, 0.978], [1.23, 0.997], [1.25, 1.012], [1.34, 1.1], [1.49, 1.228], [1.62, 1.328], [1.69, 1.375], [1.76, 1.397], [1.88, 1.408], [2.0, 1.41], [2.2, 1.403], [2.4, 1.378], [2.5, 1.355], [2.6, 1.312], [2.7, 1.276], [2.8, 1.238], [2.9, 1.195], [3.0, 1.152], [3.1, 1.115], [3.17, 1.088], [3.3, 1.036], [3.42, 0.99], [3.52, 0.95], [3.6, 0.912], [3.68, 0.858], [3.74, 0.8], [3.78, 0.752], [3.812, 0.722], [3.826, 0.7], [3.836, 0.64], [3.842, 0.612], [3.875, 0.605]]),
  // the ribs bow forward on the centre line through the screen, so the cowl and the roof's
  // leading edge curve in plan while the A-pillars sweep back
  d0: monotone([[0.9, 0], [1.25, -0.11], [1.8, -0.11], [2.2, 0]]),
  // end directions (degrees; 90 = straight up, 180 = level, heading inboard)
  a4in: monotone([[0, 180], [1.15, 180], [1.4, 152], [2.5, 152], [2.75, 165], [2.95, 172], [3.3, 170], [3.45, 165], [3.6, 160], [3.72, 150], [3.8, 140], [3.875, 150]]),
  a4out: monotone([[0, 180], [1.15, 180], [1.34, 150], [3.12, 150], [3.3, 160], [3.45, 165], [3.6, 160], [3.72, 150], [3.8, 150], [3.875, 170]]),
  a5in: monotone([[0, 180], [1.2, 180], [1.34, 160], [3.12, 152], [3.3, 165], [3.45, 172], [3.6, 170], [3.72, 165], [3.8, 160], [3.875, 178]]),
  a5out: monotone([[0, 180], [1.2, 180], [1.34, 165], [3.12, 158], [3.3, 168], [3.45, 175], [3.875, 178]]),
  h3: monotone([[0, 0.42], [1.15, 0.42], [1.4, 0.4], [2.5, 0.4], [2.8, 0.42], [3.875, 0.42]]),
  h4i: monotone([[0, 0.4], [1.15, 0.4], [1.4, 0.24], [2.5, 0.24], [2.9, 0.36], [3.875, 0.36]]),
};
const glassness = (s) => sstep(1.34, 1.5, s) * (1 - sstep(2.95, 3.12, s));
function bez(p0, a0, h0, p1, a1, h1, t) {
  const c = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  const q0x = p0[0] + Math.cos(a0) * h0 * c, q0y = p0[1] + Math.sin(a0) * h0 * c;
  const q1x = p1[0] - Math.cos(a1) * h1 * c, q1y = p1[1] - Math.sin(a1) * h1 * c;
  const m = 1 - t, a = m * m * m, b = 3 * m * m * t, d = 3 * m * t * t, e = t * t * t;
  return [a * p0[0] + b * q0x + d * q1x + e * p1[0], a * p0[1] + b * q0y + d * q1y + e * p1[1]];
}

/** Feature points and directions of the rib at s. */
function ribFrame(s) {
  const fy = F.fy(s), xs = F.xSill(s);
  const P1 = [xs - 0.05, fy], P2 = [xs, fy + 0.06], P3 = [F.wMax(s), F.yW(s)];
  const P4 = [F.xS(s), F.yS(s)], P5 = [F.x1(s), F.y1(s)];
  const d0 = F.d0(s), P6 = [0, F.y0(s + d0)];
  const g = glassness(s);
  const chord = Math.atan2(P5[1] - P4[1], P5[0] - P4[0]) / D2R;
  const a4o = mix(F.a4out(s), chord - 4, g) * D2R;
  const a5i = mix(F.a5in(s), chord + 16, g) * D2R;
  const a5o = mix(F.a5out(s), 162, g) * D2R;
  // keep the top segment's first handle below the centre line: no raised roof or lid edges
  let h5o = 0.22;
  const c56 = Math.hypot(P5[0], P6[1] - P5[1]), rise = Math.sin(a5o) * c56;
  if (rise > 1e-6) h5o = Math.min(h5o, (Math.max(0, P6[1] - P5[1]) * 0.7) / rise);
  return { s, P1, P2, P3, P4, P5, P6, d0, a4i: F.a4in(s) * D2R, a4o, a5i, a5o, h3: F.h3(s), h4i: F.h4i(s), h5o };
}

// samples per segment; the strips are [floor → shoulder], [shoulder → inner line], [inner → centre]
const N12 = 3, N23 = 4, N34 = 8, N45 = 8, N56 = 11;
const STRIPS = [2 + N12 + N23 + N34, N45 + 1, N56 + 1];
const UP = Math.PI / 2;

/** Points of the rib at s: three strips of [u, x, y]. */
function ribPoints(s) {
  const f = ribFrame(s);
  const A = [[s, 0, f.P1[1]], [s, f.P1[0], f.P1[1]]];
  for (let k = 1; k <= N12; k++) { const p = bez(f.P1, 0, 0.5, f.P2, UP, 0.5, k / N12); A.push([s, p[0], p[1]]); }
  for (let k = 1; k <= N23; k++) { const p = bez(f.P2, UP, 0.35, f.P3, UP, 0.35, k / N23); A.push([s, p[0], p[1]]); }
  for (let k = 1; k <= N34; k++) { const p = bez(f.P3, UP, f.h3, f.P4, f.a4i, f.h4i, k / N34); A.push([s, p[0], p[1]]); }
  const B = [];
  for (let k = 0; k <= N45; k++) { const p = bez(f.P4, f.a4o, 0.33, f.P5, f.a5i, 0.3, k / N45); B.push([s, p[0], p[1]]); }
  const T = [];
  for (let k = 0; k <= N56; k++) T.push(topPoint(f, k / N56));
  return [A, B, T];
}
function topPoint(f, t) {
  const p = bez(f.P5, f.a5o, f.h5o, f.P6, Math.PI, 0.42, t);
  return [f.s + f.d0 * (1 - (1 - t) * (1 - t)), p[0], p[1]];
}
/** Body half-width at (u, height) on the outer skin below the shoulder. */
function surfX(u, y) {
  const [A] = ribPoints(u);
  let best = 0;
  for (let i = 1; i < A.length - 1; i++) {
    const a = A[i], b = A[i + 1];
    if ((a[2] - y) * (b[2] - y) <= 0 && a[2] !== b[2]) best = Math.max(best, a[1] + ((b[1] - a[1]) * (y - a[2])) / (b[2] - a[2]));
  }
  return best;
}

function stations() {
  const us = new Set();
  const run = (a, b, d) => { const n = Math.max(1, Math.round((b - a) / d)); for (let i = 0; i <= n; i++) us.add(Math.round((a + ((b - a) * i) / n) * 1e4) / 1e4); };
  run(S0, 0.2, 0.008); run(0.2, 1.1, 0.035); run(1.1, 1.9, 0.022); run(1.9, 2.5, 0.05); run(2.5, 3.5, 0.035);
  run(3.5, 3.8, 0.014); run(3.8, 3.844, 0.004); run(3.844, S1, 0.016);
  for (const s of [1.34, 1.36]) us.add(s);
  return [...us].sort((a, b) => a - b);
}

// ---------------------------------------------------------------------------
// Mask atlas: side projection (u, y) on top, plan projection (u, |x|) below.
// R = black trim and shut lines, G = glass, B = the left door.
const MK = { W: 2048, H: 1024, K: 480, u0: -0.15, yTop: 1.46, planRow: 592 };
const sideUV = (u, y) => [((u - MK.u0) * MK.K) / MK.W, 1 - ((MK.yTop - y) * MK.K) / MK.H];
const planUV = (u, x) => [((u - MK.u0) * MK.K) / MK.W, 1 - (MK.planRow + x * MK.K) / MK.H];

// outlines measured off the reference (u, height)
const LAY = {
  doorGlass: [[1.615, 0.992], [1.66, 1.1], [1.722, 1.275], [1.74, 1.292], [1.9, 1.306], [2.1, 1.303], [2.25, 1.288], [2.385, 1.268], [2.395, 1.255], [2.36, 1.1], [2.335, 0.992], [2.0, 0.989]],
  quarterGlass: [[2.39, 0.996], [2.42, 1.12], [2.452, 1.252], [2.47, 1.26], [2.6, 1.226], [2.72, 1.176], [2.82, 1.12], [2.9, 1.068], [2.936, 1.035], [2.93, 1.012], [2.88, 1.006], [2.6, 1.0]],
  door: [[1.19, 0.415], [1.17, 0.5], [1.168, 0.84], [1.19, 0.905], [1.27, 0.938], [1.5, 0.946], [1.58, 0.962], [1.64, 1.1], [1.7, 1.275], [1.725, 1.315], [1.9, 1.33], [2.1, 1.327], [2.3, 1.305], [2.412, 1.285], [2.375, 1.1], [2.352, 0.962], [2.34, 0.8], [2.3, 0.62], [2.24, 0.5], [2.17, 0.435], [2.08, 0.415]],
  rocker: [1.09, 2.62, 0.385, 0.412],
  screen: [1.385, 1.745, 0.085], // rib range and the pillar margin in t
  rearGlass: [2.61, 3.15, 0.1],
  lid: [0.035, 1.27, 0.06],
  engineLid: [3.215, 3.765, 0.07],
  grille: [3.27, 3.46, 0.36],
};

function drawMask() {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = MK.W; cv.height = MK.H;
  const c = cv.getContext('2d');
  c.fillStyle = '#000'; c.fillRect(0, 0, MK.W, MK.H);
  c.globalCompositeOperation = 'lighter';
  c.lineJoin = 'round'; c.lineCap = 'round';
  const R = '#ff0000', G = '#00ff00', B = '#0000ff';
  const sp = ([u, y]) => [(u - MK.u0) * MK.K, (MK.yTop - y) * MK.K];
  const pp = ([u, x]) => [(u - MK.u0) * MK.K, MK.planRow + x * MK.K];
  // closed Catmull-Rom through points given in metres
  const smooth = (pts, map, tension = 0.5) => {
    const P = pts.map(map), n = P.length;
    c.beginPath(); c.moveTo(P[0][0], P[0][1]);
    for (let i = 0; i < n; i++) {
      const p0 = P[(i + n - 1) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
      const k = tension / 3;
      c.bezierCurveTo(p1[0] + (p2[0] - p0[0]) * k, p1[1] + (p2[1] - p0[1]) * k, p2[0] - (p3[0] - p1[0]) * k, p2[1] - (p3[1] - p1[1]) * k, p2[0], p2[1]);
    }
    c.closePath();
  };
  const poly = (pts, map) => { const P = pts.map(map); c.beginPath(); P.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); };
  const fill = (col) => { c.fillStyle = col; c.fill(); };
  const stroke = (col, w) => { c.strokeStyle = col; c.lineWidth = w * MK.K; c.stroke(); };

  // --- side projection -----------------------------------------------------
  c.save(); c.beginPath(); c.rect(0, 0, MK.W, 576); c.clip();
  smooth(LAY.door, sp, 0.6); fill(B);
  smooth(LAY.door, sp, 0.6); stroke(R, 0.006);
  for (const g of [LAY.doorGlass, LAY.quarterGlass]) {
    smooth(g, sp, 0.55); fill(R); stroke(R, 0.034); // frame
    smooth(g, sp, 0.55); fill(G);
  }
  { const [a, b, y0, y1] = LAY.rocker; c.beginPath(); c.rect(...sp([a, y1]), (b - a) * MK.K, (y1 - y0) * MK.K); fill(R); }
  // seam above the rear bumper line, fuel filler flap on the left front wing (drawn both sides)
  c.beginPath(); c.moveTo(...sp([3.34, 0.602])); c.lineTo(...sp([3.62, 0.606])); stroke(R, 0.005);
  c.beginPath(); c.ellipse(...sp([0.99, 0.927]), 0.085 * MK.K, 0.028 * MK.K, -0.03, 0, Math.PI * 2); stroke(R, 0.0045);
  c.restore();

  // --- plan projection -----------------------------------------------------
  c.save(); c.beginPath(); c.rect(0, 578, MK.W, MK.H - 578); c.clip();
  const frames = new Map();
  const fr = (s) => { if (!frames.has(s)) frames.set(s, ribFrame(s)); return frames.get(s); };
  const tp = (s, t) => { const p = topPoint(fr(s), t); return [p[0], p[1]]; };
  // a patch of the top strip: ribs sa…sb, from t0 to the centre line (and a little past it)
  const patch = (sa, sb, t0, round = 0) => {
    const pts = [];
    const n = 16;
    for (let i = 0; i <= n; i++) pts.push(tp(sa + round * (1 - i / n) ** 2.5, mix(t0, 1, i / n)));
    pts.push([pts[pts.length - 1][0], -0.03]);
    const top = [];
    for (let i = 0; i <= n; i++) top.push(tp(sb, mix(t0, 1, i / n)));
    pts.push([top[n][0], -0.03]);
    for (let i = n; i >= 0; i--) pts.push(top[i]);
    for (let i = 1; i < n; i++) pts.push(tp(mix(sb, sa + round, i / n), t0));
    return pts;
  };
  for (const [sa, sb, t0] of [LAY.screen, LAY.rearGlass]) {
    const r = 0.03; // corner radius: inset the patch, then grow it back with a round stroke
    poly(patch(sa + r, sb - r, t0 + 0.05), pp); fill(R); stroke(R, 2 * r + 0.03);
    poly(patch(sa + r, sb - r, t0 + 0.05), pp); fill(G); stroke(G, 2 * r);
  }
  poly(patch(LAY.lid[0], LAY.lid[1], LAY.lid[2], 0.13), pp); stroke(R, 0.006);
  poly(patch(LAY.engineLid[0], LAY.engineLid[1], LAY.engineLid[2]), pp); stroke(R, 0.006);
  { // engine grille: black field with fine slats
    const [a, b, w] = LAY.grille;
    c.beginPath(); c.rect(...pp([a, -0.03]), (b - a) * MK.K, (w + 0.03) * MK.K); fill('#d00000');
  }
  c.restore();

  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

// ---------------------------------------------------------------------------
// Shell

function buildShell() {
  const us = stations();
  const ribs = us.map((s) => ribPoints(s));
  const nS = us.length;
  const strips = [];
  let total = 0;
  for (let k = 0; k < 3; k++) { strips.push({ n: STRIPS[k], off: total }); total += STRIPS[k] * nS; }
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), muv = new Float32Array(total * 2);
  const P = (k, i, j) => ribs[i][k][j];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  // normals of the smooth skin: along the car (central), around the rib (second-order one-sided
  // at strip ends, so a strip seam is only a crease where the keyed directions differ)
  for (let k = 0; k < 3; k++) {
    const n = STRIPS[k];
    for (let i = 0; i < nS; i++) {
      for (let j = 0; j < n; j++) {
        const o = strips[k].off + i * n + j;
        const ds = sub(P(k, Math.min(nS - 1, i + 1), j), P(k, Math.max(0, i - 1), j));
        let dt;
        if (j === 0) { const a = P(k, i, 0), b = P(k, i, 1), c = P(k, i, 2); dt = [-3 * a[0] + 4 * b[0] - c[0], -3 * a[1] + 4 * b[1] - c[1], -3 * a[2] + 4 * b[2] - c[2]]; }
        else if (j === n - 1) { const a = P(k, i, j), b = P(k, i, j - 1), c = P(k, i, j - 2); dt = [3 * a[0] - 4 * b[0] + c[0], 3 * a[1] - 4 * b[1] + c[1], 3 * a[2] - 4 * b[2] + c[2]]; }
        else dt = sub(P(k, i, j + 1), P(k, i, j - 1));
        if (k === 0 && j <= 1) dt = [0, 1, 0]; // flat floor
        // [u, x, y] → normal = ds × dt, then into (x, y, z)
        const nu = ds[1] * dt[2] - ds[2] * dt[1], nx = ds[2] * dt[0] - ds[0] * dt[2], ny = ds[0] * dt[1] - ds[1] * dt[0];
        const l = Math.hypot(nu, nx, ny) || 1;
        nor[o * 3] = nx / l; nor[o * 3 + 1] = ny / l; nor[o * 3 + 2] = nu / l;
      }
    }
  }
  // orientation: the waist normal must point outboard
  {
    const o = strips[0].off + Math.floor(nS / 2) * STRIPS[0] + 2 + N12 + N23;
    if (nor[o * 3] < 0) for (let i = 0; i < nor.length; i++) nor[i] = -nor[i];
  }
  // arch-lip flare, then write out
  for (let k = 0; k < 3; k++) {
    const n = STRIPS[k];
    for (let i = 0; i < nS; i++) {
      for (let j = 0; j < n; j++) {
        const p = P(k, i, j), o = strips[k].off + i * n + j;
        if (k === 0 && p[1] > 0.4) {
          for (const a of ARCH) {
            const r = Math.hypot(p[0] - a.u, p[2] - CAR.wheelR);
            const w = r <= a.R ? 1 : Math.exp(-(((r - a.R) / 0.055) ** 2));
            p[1] += a.flare * w * sstep(0.4, 0.6, p[1]);
          }
        }
        pos[o * 3] = p[1]; pos[o * 3 + 1] = p[2]; pos[o * 3 + 2] = zOf(p[0]);
        const uv = k === 2 ? planUV(p[0], p[1]) : sideUV(p[0], p[2]);
        muv[o * 2] = uv[0]; muv[o * 2 + 1] = uv[1];
      }
    }
  }
  // quads, tagged for the passes that need them
  const quads = [];
  for (let k = 0; k < 3; k++) {
    const n = STRIPS[k];
    for (let i = 0; i < nS - 1; i++) {
      for (let j = 0; j < n - 1; j++) {
        const a = strips[k].off + i * n + j, b = a + n, c = b + 1, d = a + 1;
        const pa = P(k, i, j), pb = P(k, i + 1, j), pc = P(k, i + 1, j + 1), pd = P(k, i, j + 1);
        // drop quads wholly inside a wheel opening (the shader trims the rest to the circle)
        let hole = false;
        for (const ar of ARCH) {
          if ([pa, pb, pc, pd].every((p) => p[1] > ar.xin + 0.01 && Math.hypot(p[0] - ar.u, p[2] - CAR.wheelR) < ar.R - 0.002)) hole = true;
        }
        if (hole) continue;
        const um = (pa[0] + pc[0]) / 2, ym = (pa[2] + pc[2]) / 2;
        const door = k < 2 && !(k === 0 && j === 0) && um > 1.13 && um < 2.45 && ym > 0.37;
        const glass = (k === 1 && um > 1.55 && um < 2.98) || (k === 2 && ((um > 1.1 && um < 1.82) || (um > 2.55 && um < 3.2)));
        quads.push({ a, b, c, d, door, glass });
      }
    }
  }
  // winding: front faces outward on the right half
  {
    const q = quads[Math.floor(quads.length / 3)];
    const v = (o) => new THREE.Vector3(pos[o * 3], pos[o * 3 + 1], pos[o * 3 + 2]);
    const fn = new THREE.Vector3().subVectors(v(q.d), v(q.a)).cross(new THREE.Vector3().subVectors(v(q.b), v(q.a)));
    const vn = new THREE.Vector3(nor[q.a * 3], nor[q.a * 3 + 1], nor[q.a * 3 + 2]);
    buildShell.flip = fn.dot(vn) < 0;
  }
  const half = (sgn) => {
    const p = pos.slice(), nn = nor.slice();
    if (sgn < 0) for (let i = 0; i < p.length; i += 3) { p[i] = -p[i]; nn[i] = -nn[i]; }
    const attrs = { position: new THREE.BufferAttribute(p, 3), normal: new THREE.BufferAttribute(nn, 3), muv: new THREE.BufferAttribute(muv, 2) };
    const geo = (pred) => {
      const idx = [];
      const ccw = (sgn > 0) !== buildShell.flip;
      for (const q of quads) {
        if (!pred(q)) continue;
        if (ccw) idx.push(q.a, q.d, q.b, q.b, q.d, q.c); else idx.push(q.a, q.b, q.d, q.b, q.c, q.d);
      }
      const g = new THREE.BufferGeometry();
      for (const k in attrs) g.setAttribute(k, attrs[k]);
      g.setIndex(idx);
      return g;
    };
    return { all: geo(() => true), glass: geo((q) => q.glass), door: geo((q) => q.door), doorGlass: geo((q) => q.door && q.glass) };
  };
  // end caps (behind the bumpers)
  const caps = [];
  for (const [i, dir] of [[0, -1], [nS - 1, 1]]) {
    const ring = [...ribs[i][0], ...ribs[i][1], ...ribs[i][2]];
    const v = [], yc = 0.52;
    for (const sgn of [1, -1]) {
      for (let j = 0; j < ring.length - 1; j++) {
        const a = ring[j], b = ring[j + 1];
        const tri = [[0, yc, zOf(us[i])], [sgn * a[1], a[2], zOf(a[0])], [sgn * b[1], b[2], zOf(b[0])]];
        if ((sgn * dir > 0)) tri.reverse();
        for (const t of tri) v.push(...t);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3));
    g.computeVertexNormals();
    caps.push(g);
  }
  return { right: half(1), left: half(-1), caps, us, ribs };
}

// ---------------------------------------------------------------------------
// Materials

/** The shell's material: paint (or glass) cut by the mask atlas and the wheel openings. */
function shellMaterial(base, shared, { glassPass = false, doorMode = 0 } = {}) {
  const m = base.clone();
  m.defines = { ...(m.defines || {}), SHELL_GLASS: glassPass ? 1 : 0 };
  const doorU = { value: doorMode };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uMask = shared.mask;
    sh.uniforms.uTrim = shared.trim;
    sh.uniforms.uTrimRough = shared.trimRough;
    sh.uniforms.uDoorMode = doorU;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 muv;\nvarying vec2 vMuv;\nvarying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMuv = muv; vObj = position;');
    const arch = ARCH.map((a) => `{ vec2 q = vec2(vObj.z - (${zOf(a.u).toFixed(4)}), vObj.y - ${CAR.wheelR.toFixed(4)}); if (abs(vObj.x) > ${a.xin.toFixed(4)} && dot(q, q) < ${(a.R * a.R).toFixed(5)}) discard; }`).join('\n');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uMask;\nuniform vec3 uTrim;\nuniform float uTrimRough;\nuniform float uDoorMode;\nvarying vec2 vMuv;\nvarying vec3 vObj;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 mk = texture2D(uMask, vMuv).rgb;
        // the fuel filler flap is on the left wing only
        if ((vObj.x > 0.6 || (abs(vObj.x) < 0.6 && vMuv.y > 0.45)) && vObj.y > 0.86 && vObj.y < 0.99 && vObj.z > ${zOf(0.86).toFixed(3)} && vObj.z < ${zOf(1.12).toFixed(3)}) mk.r = 0.0;
        ${arch}
        #if SHELL_GLASS == 1
          if (mk.g <= 0.5) discard;
        #else
          if (mk.g > 0.5) discard;
          diffuseColor.rgb = mix(diffuseColor.rgb, uTrim, mk.r);
          if (!gl_FrontFacing) diffuseColor.rgb = vec3(0.02);
        #endif
        float dm = vObj.x < 0.0 ? mk.b : 0.0;
        if (uDoorMode > 0.5 && uDoorMode < 1.5 && dm > 0.5) discard;
        if (uDoorMode > 1.5 && dm <= 0.5) discard;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        #if SHELL_GLASS == 0
          roughnessFactor = mix(roughnessFactor, uTrimRough, mk.r);
        #endif`);
  };
  m.customProgramCacheKey = () => 'shell' + (glassPass ? 'G' : 'P');
  return m;
}

function paintMaterial() {
  // matte, not chalk and not plastic: a broad soft lobe so each curved panel carries one long
  // highlight, a faint satin coat on top, and a warm sheen at grazing angles
  return new THREE.MeshPhysicalMaterial({
    color: PAINT,
    roughness: 0.5,
    metalness: 0,
    clearcoat: 0.2,
    clearcoatRoughness: 0.55,
    specularIntensity: 0.5,
    sheen: 0.3,
    sheenRoughness: 0.75,
    sheenColor: new THREE.Color(0xffc49a),
    envMapIntensity: 0.75,
    side: THREE.DoubleSide,
  });
}

// ---------------------------------------------------------------------------
// Small geometry helpers

function gridGeometry(P, nI, nJ) {
  const pos = new Float32Array(nI * nJ * 3);
  for (let k = 0; k < nI * nJ; k++) { pos[k * 3] = P[k][0]; pos[k * 3 + 1] = P[k][1]; pos[k * 3 + 2] = P[k][2]; }
  const idx = [];
  for (let i = 0; i < nI - 1; i++) for (let j = 0; j < nJ - 1; j++) { const a = i * nJ + j, b = a + nJ; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Plan path of an impact bumper: gently bowed face, round corners, returns along the flanks. */
function bumperPath(uFace, f, xSide, uEnd, bow = 0.03, r = 0.17) {
  let xs = xSide - r, Rb = 0, a0 = 0;
  for (let k = 0; k < 4; k++) { Rb = (xs * xs + bow * bow) / (2 * bow); a0 = Math.asin(xs / Rb); xs = xSide - r * (1 - Math.sin(a0)); }
  const half = [];
  const nF = 7, nA = 7;
  for (let i = 0; i <= nF; i++) { const a = (a0 * i) / nF; half.push({ w: Rb * (1 - Math.cos(a)), x: Rb * Math.sin(a), nw: -Math.cos(a), nx: Math.sin(a), part: 'face' }); }
  const cw = bow + r * Math.cos(a0), cx = xs - r * Math.sin(a0);
  for (let i = 1; i <= nA; i++) { const a = a0 + ((Math.PI / 2 - a0) * i) / nA; half.push({ w: cw - r * Math.cos(a), x: cx + r * Math.sin(a), nw: -Math.cos(a), nx: Math.sin(a), part: 'arc', a }); }
  half.push({ w: Math.abs(uEnd - uFace), x: xSide, nw: 0, nx: 1, part: 'side' });
  const map = (p, sx) => ({ u: uFace + f * p.w, x: sx * p.x, nu: f * p.nw, nx: sx * p.nx, part: p.part, a: p.a, ax: p.x });
  return [...half.slice(1).reverse().map((p) => map(p, -1)), ...half.map((p) => map(p, 1))];
}
/** Sweep a profile [[n, y], …] (n = offset along the path normal) along a plan path. */
function sweep(path, profile, taper = false) {
  const P = [];
  path.forEach((q, i) => {
    const t = i / (path.length - 1);
    const k = taper ? sstep(0, 0.12, t) * sstep(1, 0.88, t) : 1;
    for (const [n, y] of profile) { const nn = n > 0 ? n * k : n; P.push([q.x + q.nx * nn, y, zOf(q.u + q.nu * nn)]); }
  });
  return gridGeometry(P, path.length, profile.length);
}

/** Accordion bellows between a bumper end and the body (photo: black, both ends, both sides). */
function bellows(u0, u1, x0, x1, y0, y1, sx) {
  const P = [], ribs = 7, n = ribs * 6;
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = mix(u0, u1, t), xb = Math.max(mix(x0, x1, t), Math.max(surfX(u, 0.45), surfX(u, 0.52), surfX(u, 0.6)) + 0.011);
    const xo = xb - 0.0035 * (1 + Math.cos(Math.PI * 2 * ribs * t));
    const col = [[xb - 0.08, y1], [xb - 0.007, y1], [xo, y1 - 0.004], [xo, y0 + 0.004], [xb - 0.007, y0], [xb - 0.08, y0]];
    const put = (k) => { for (const [x, y] of col) P.push([sx * mix(xb - 0.08, x, k), y, zOf(u)]); };
    if (i === 0) put(0); // closed ends
    put(1);
    if (i === n) put(0);
  }
  return gridGeometry(P, n + 3, 6);
}

// ---------------------------------------------------------------------------
// Wheels: tall all-terrain tyre with a blocky tread, black five-spoke forged-alloy style rim

function buildTire() {
  const prof = [
    [0.205, -0.105], [0.225, -0.118], [0.27, -0.126], [0.31, -0.124], [0.334, -0.114], [0.343, -0.095], [0.345, -0.05],
    [0.345, 0.05], [0.343, 0.095], [0.334, 0.114], [0.31, 0.124], [0.27, 0.126], [0.225, 0.118], [0.205, 0.105],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const body = new THREE.LatheGeometry(prof, 36);
  body.rotateZ(Math.PI / 2); // axis → X
  const blocks = [];
  const N = 18;
  for (let k = 0; k < N; k++) {
    for (const side of [-1, 1]) {
      const a = (k / N) * Math.PI * 2 + (side > 0 ? Math.PI / N : 0);
      // centre blocks, staggered left/right and skewed
      const b = new THREE.BoxGeometry(0.078, 0.018, 0.074);
      xform(b, side * 0.044, 0.345, 0, 0, side * 0.2, 0);
      b.rotateX(a);
      blocks.push(b);
      // shoulder lugs wrapping down onto the sidewall
      const s = new THREE.BoxGeometry(0.05, 0.03, 0.066);
      xform(s, side * 0.106, 0.332, 0, 0, 0, side * -0.62);
      s.rotateX(a + (Math.PI / N) * 0.5);
      blocks.push(s);
    }
  }
  return mergeGeometries([body, ...blocks]); // tread top 0.354 m (a touch over the 0.34 rolling radius)
}

function buildRim() {
  // barrel + deep outer lip (lathe, axis → X, +X outboard)
  const prof = [[0.2, -0.1], [0.186, -0.085], [0.186, 0.03], [0.176, 0.046], [0.188, 0.07], [0.2, 0.094], [0.211, 0.104], [0.214, 0.112], [0.207, 0.116]]
    .map(([r, x]) => new THREE.Vector2(r, x));
  const barrel = new THREE.LatheGeometry(prof, 30);
  barrel.rotateZ(-Math.PI / 2);
  // spoke face: five broad flat spokes, windows wider toward the rim
  const shape = new THREE.Shape();
  shape.absarc(0, 0, 0.18, 0, Math.PI * 2, false);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + Math.PI / 5;
    const hole = new THREE.Path();
    const ro = 0.162, ri = 0.088, wo = 0.4, wi = 0.14;
    hole.moveTo(Math.cos(a - wo) * ro, Math.sin(a - wo) * ro);
    hole.absarc(0, 0, ro, a - wo, a + wo, false);
    hole.lineTo(Math.cos(a + wi) * ri, Math.sin(a + wi) * ri);
    hole.absarc(0, 0, ri, a + wi, a - wi, true);
    hole.closePath();
    shape.holes.push(hole);
  }
  const face = new THREE.ExtrudeGeometry(shape, { depth: 0.016, bevelEnabled: false, curveSegments: 5 });
  // dish the face: the hub stands a little proud of the spoke ends
  const pa = face.attributes.position;
  for (let i = 0; i < pa.count; i++) { const r = Math.hypot(pa.getX(i), pa.getY(i)); pa.setZ(i, pa.getZ(i) + 0.03 + 0.022 * (1 - sstep(0.04, 0.17, r))); }
  face.rotateY(Math.PI / 2); // +Z → +X
  face.computeVertexNormals();
  const parts = [barrel, face, xform(new THREE.CylinderGeometry(0.036, 0.042, 0.03, 14), 0.078, 0, 0, 0, 0, -Math.PI / 2)];
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    parts.push(xform(new THREE.CylinderGeometry(0.01, 0.011, 0.018, 6), 0.074, Math.cos(a) * 0.062, Math.sin(a) * 0.062, 0, 0, -Math.PI / 2));
  }
  return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
}

function buildWheel(mats, outward) {
  const root = new THREE.Group();
  const spin = new THREE.Group();
  root.add(spin);
  const tire = new THREE.Mesh(TIRE_GEO, mats.tire);
  tire.castShadow = true;
  spin.add(tire);
  const rim = new THREE.Mesh(RIM_GEO, mats.rim);
  rim.scale.x = outward;
  rim.castShadow = true;
  spin.add(rim);
  const back = new THREE.Mesh(DISC_GEO, mats.under);
  back.position.x = outward * 0.01;
  root.add(back);
  return { root, spin };
}
let TIRE_GEO, RIM_GEO, DISC_GEO;

// ---------------------------------------------------------------------------

export function buildCar() {
  TIRE_GEO = TIRE_GEO || buildTire();
  RIM_GEO = RIM_GEO || buildRim();
  DISC_GEO = DISC_GEO || new THREE.CircleGeometry(0.186, 20).rotateY(Math.PI / 2);

  const shared = { mask: { value: drawMask() }, trim: { value: new THREE.Color(TRIM) }, trimRough: { value: 0.7 } };
  const mats = {
    paint: paintMaterial(),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x0c1114, roughness: 0.06, metalness: 0.0, transparent: true, opacity: 0.62, envMapIntensity: 1.3, side: THREE.DoubleSide, depthWrite: false }),
    trim: new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.72, metalness: 0, side: THREE.DoubleSide }),
    under: new THREE.MeshStandardMaterial({ color: 0x0b0b0b, roughness: 0.95, side: THREE.DoubleSide }),
    tire: new THREE.MeshStandardMaterial({ color: 0x1b1b1a, roughness: 0.93, metalness: 0 }),
    rim: new THREE.MeshStandardMaterial({ color: 0x19191b, roughness: 0.5, metalness: 0.4, side: THREE.DoubleSide }),
    lens: new THREE.MeshPhysicalMaterial({ color: 0xdfe6ea, roughness: 0.05, transmission: 0, metalness: 0.1, envMapIntensity: 1.5 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xbfc4c8, roughness: 0.22, metalness: 1.0 }),
    tail: new THREE.MeshStandardMaterial({ color: 0x8a0c0c, roughness: 0.35, emissive: 0xff1a0a, emissiveIntensity: 0.0, side: THREE.DoubleSide }),
    reflector: new THREE.MeshStandardMaterial({ color: 0x5a0909, roughness: 0.3, side: THREE.DoubleSide }),
    amber: new THREE.MeshStandardMaterial({ color: 0xd9720f, roughness: 0.35, emissive: 0x000000, side: THREE.DoubleSide }),
    interior: new THREE.MeshStandardMaterial({ color: 0x1a1816, roughness: 0.85 }),
    seat: new THREE.MeshStandardMaterial({ color: 0x24201c, roughness: 0.8 }),
    gauge: new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.3, emissive: 0x0, metalness: 0 }),
  };
  // shell passes: body (door cut out on the left), the door itself, and glass for each
  mats.shell = shellMaterial(mats.paint, shared);
  mats.shellL = shellMaterial(mats.paint, shared, { doorMode: 1 });
  mats.shellDoor = shellMaterial(mats.paint, shared, { doorMode: 2 });
  mats.shellGlass = shellMaterial(mats.glass, shared, { glassPass: true });
  mats.shellGlassL = shellMaterial(mats.glass, shared, { glassPass: true, doorMode: 1 });
  mats.shellGlassDoor = shellMaterial(mats.glass, shared, { glassPass: true, doorMode: 2 });
  const shellPaint = [mats.shell, mats.shellL, mats.shellDoor], shellGlass = [mats.shellGlass, mats.shellGlassL, mats.shellGlassDoor];

  const car = new THREE.Group();
  car.name = 'car';
  const body = new THREE.Group();
  body.position.y = -CAR.cgHeight; // car origin = CoG
  car.add(body);

  const shell = buildShell();
  const add = (geo, mat, parent = body, cast = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast;
    parent.add(m);
    return m;
  };
  add(shell.right.all, mats.shell);
  add(shell.left.all, mats.shellL);
  add(shell.right.glass, mats.shellGlass, body, false).renderOrder = 2;
  add(shell.left.glass, mats.shellGlassL, body, false).renderOrder = 2;
  for (const g of shell.caps) add(g, mats.under);

  // door on a hinge (left / driver side): the same skin, kept only where the mask says "door"
  const doorPivot = new THREE.Vector3(-surfX(LAY.door[1][0], 0.7) + 0.012, 0, zOf(LAY.door[1][0]));
  const doorHinge = new THREE.Group();
  doorHinge.position.copy(doorPivot);
  body.add(doorHinge);
  const onDoor = (m) => { m.position.sub(doorPivot); doorHinge.add(m); return m; };
  onDoor(add(shell.left.door, mats.shellDoor));
  onDoor(add(shell.left.doorGlass, mats.shellGlassDoor, body, false)).renderOrder = 2;

  // probes: find the skin from outside, to seat parts on it (right half; mirror for the left)
  const ray = new THREE.Raycaster();
  const probe = new THREE.Mesh(shell.right.all, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const cast = (o, d) => {
    ray.set(new THREE.Vector3(...o), new THREE.Vector3(...d).normalize());
    const h = ray.intersectObject(probe)[0];
    if (!h) return null;
    const n = h.face.normal.clone();
    if (n.dot(ray.ray.direction) > 0) n.negate();
    return { p: h.point, n };
  };
  const topAt = (u, x) => cast([Math.abs(x), 3, zOf(u)], [0, -1, 0]); // from above
  const sideAt = (u, y) => cast([3, y, zOf(u)], [-1, 0, 0]); // from the right

  // ---- bumpers: body-colour beams with a black rub strip, seal and bellows ----------------
  const beam = [[-0.11, 0.602], [-0.022, 0.602], [-0.006, 0.595], [0, 0.578], [0, 0.452], [-0.006, 0.434], [-0.024, 0.424], [-0.11, 0.424]];
  const strip = [[-0.002, 0.54], [0.007, 0.535], [0.007, 0.499], [-0.002, 0.494]];
  const seal = [[-0.115, 0.622], [-0.04, 0.622], [-0.03, 0.6]];
  const XF = 0.752, XR = 0.815; // bumper flank half-widths
  const pathF = bumperPath(CAR.uNose, 1, XF, 0.112, 0.035, 0.15);
  const pathR = bumperPath(CAR.uTail, -1, XR, 3.738);
  add(sweep(pathF, beam), mats.paint);
  add(sweep(pathR, beam), mats.paint);
  add(sweep(pathF, seal), mats.trim);
  add(sweep(pathR, seal), mats.trim);
  add(sweep(pathF.filter((q) => q.part === 'face' && Math.abs(q.x) < 0.47), strip, true), mats.trim);
  add(sweep(pathR.filter((q) => q.part === 'face'), strip, true), mats.trim);
  for (const sx of [-1, 1]) {
    // front indicators set into the bumper ends, wrapping the corner
    const lens = [[-0.002, 0.55], [0.006, 0.545], [0.006, 0.489], [-0.002, 0.484]];
    add(sweep(pathF.filter((q) => q.x * sx > 0.44 && (q.part === 'face' || (q.part === 'arc' && q.a < 1.25))), lens, true), mats.amber);
    // bellows
    add(bellows(0.105, 0.255, XF - 0.003, surfX(0.255, 0.5) + 0.005, 0.432, 0.598, sx), mats.trim);
    add(bellows(3.745, 3.605, XR - 0.003, surfX(3.605, 0.5) + 0.005, 0.432, 0.598, sx), mats.trim);
  }

  // ---- headlamps: round and upright at the tips of the fenders -----------------------------
  const LAMP = { x: 0.6, y: 0.752, u: 0.108, tilt: 16 * D2R, r: 0.1 };
  for (const sx of [-1, 1]) {
    const lamp = new THREE.Group();
    lamp.position.set(sx * LAMP.x, LAMP.y, zOf(LAMP.u));
    lamp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, Math.sin(LAMP.tilt), -Math.cos(LAMP.tilt)));
    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(LAMP.r + 0.01, LAMP.r + 0.016, 0.1, 28, 1, true).rotateX(Math.PI / 2), mats.paint);
    bucket.position.z = -0.05;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(LAMP.r, 0.011, 7, 28), mats.trim);
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 4, 0, Math.PI * 2, 0, 0.325).rotateX(Math.PI / 2), mats.lens);
    lens.position.z = -0.3 + 0.012;
    const inner = new THREE.Mesh(new THREE.TorusGeometry(LAMP.r - 0.016, 0.006, 5, 24), mats.chrome);
    inner.position.z = 0.004;
    lamp.add(bucket, ring, lens, inner);
    bucket.castShadow = true;
    body.add(lamp);
  }

  // ---- tail: lamp units wrapping the corners, joined by a reflector band -------------------
  {
    const zc = zOf(3.4), rows = [[0.622, 0.001], [0.63, 0.008], [0.672, 0.011], [0.714, 0.008], [0.722, 0.001]];
    const cols = [];
    for (let a = 0; a <= 80; a += a < 40 ? 5 : 2.5) {
      const d = [Math.sin(a * D2R), 0, Math.cos(a * D2R)];
      const col = rows.map(([y, off]) => {
        const h = cast([d[0] * 2, y, zc + d[2] * 2], [-d[0], 0, -d[2]]);
        const o = a === 80 ? 0.001 : off; // the outer end tucks back into the wing
        return h ? [h.p.x + h.n.x * o, y, h.p.z + h.n.z * o] : null;
      });
      if (col.every(Boolean)) cols.push({ a, col });
    }
    const band = (a0, a1, sx) => {
      const sel = cols.filter((c) => c.a >= a0 && c.a <= a1);
      const P = [];
      for (const c of sel) for (const q of c.col) P.push([sx * q[0], q[1], q[2]]);
      return gridGeometry(P, sel.length, rows.length);
    };
    for (const sx of [-1, 1]) {
      add(band(0, 45, sx), mats.reflector);
      add(band(45, 57.5, sx), mats.tail);
      add(band(57.5, 80, sx), mats.amber);
    }
  }

  // ---- ducktail: a blade rising out of the engine lid, its ends rolling down onto the haunches
  // (reference: tip, undercut and the notch where its ends meet the fenders)
  {
    const xe = 0.745, nC = 30, top = [], edge = [], under = [];
    const nT = 9, nU = 5;
    for (let c = 0; c <= nC; c++) {
      const x = mix(-xe, xe, c / nC), ax = Math.abs(x), e = sstep(0.6, xe, ax);
      const yBody = (u) => { const h = topAt(u, Math.min(ax, 0.8)); return h ? h.p.y : 0.8; };
      const uT = mix(3.712 - 0.1 * ax * ax, 3.6, e * e);
      const yT = mix(1.058 - 0.07 * ax * ax, yBody(uT) + 0.003, e);
      const uS = mix(3.43, uT - 0.11, e), yS = yBody(uS) - 0.004;
      const slope = Math.atan2(yBody(uS + 0.02) - yBody(uS - 0.02), 0.04);
      const S = [uS, yS], T = [uT, yT];
      for (let k = 0; k <= nT; k++) { const p = bez(S, slope + 0.1, 0.45, T, mix(0.5, slope + 0.1, e), 0.3, k / nT); top.push([x, p[1], zOf(p[0])]); }
      const Tb = [uT + 0.002, yT - 0.013 * (1 - e) - 0.002];
      edge.push([x, T[1], zOf(T[0])], [x, Tb[1], zOf(Tb[0])]);
      const uU = uT - 0.012 - 0.11 * (1 - e), U = [uU, yBody(uU) - 0.012];
      for (let k = 0; k <= nU; k++) { const t = k / nU; under.push([x, mix(Tb[1], U[1], t) - 0.012 * Math.sin(Math.PI * t) * (1 - e), zOf(mix(Tb[0], U[0], t))]); }
    }
    add(gridGeometry(top, nC + 1, nT + 1), mats.paint);
    add(gridGeometry(edge, nC + 1, 2), mats.paint);
    add(gridGeometry(under, nC + 1, nU + 1), mats.paint);
  }

  // ---- wheel arches: lip return and a dark liner behind each wheel ---------------------------
  for (const a of ARCH) {
    const liner = [], lip = [];
    let nT = 0, nL = 0, lastX = 0.76;
    for (let th = -6; th <= 186; th += 6) {
      const c = Math.cos(th * D2R), s = Math.sin(th * D2R);
      const u = a.u + a.R * c, y = CAR.wheelR + a.R * s;
      const onSkin = y > F.fy(u) + 0.012;
      const xe = onSkin ? surfX(u, y) + a.flare : lastX;
      lastX = xe;
      const at = (x, r) => [x, CAR.wheelR + r * s, zOf(a.u + r * c)];
      liner.push(at(a.xin, 0.04), at(a.xin, a.R + 0.012), at(xe - 0.035, a.R + 0.012), at(xe - 0.035, a.R + 0.002));
      nT++;
      if (onSkin) { lip.push(at(xe - 0.035, a.R + 0.002), at(xe + 0.003, a.R + 0.002)); nL++; }
    }
    for (const sx of [-1, 1]) {
      const m = (P) => P.map((p) => [sx * p[0], p[1], p[2]]);
      add(gridGeometry(m(liner), nT, 4), mats.under, body, false);
      add(gridGeometry(m(lip), nL, 2), mats.paint, body, false);
    }
  }

  // ---- front lid: raised louvred vent panel (reference) ---------------------------------------
  {
    const u0 = 0.27, u1 = 0.57, hw = 0.2, nI = 16, nJ = 10, P = [];
    for (let i = 0; i <= nI; i++) {
      for (let j = 0; j <= nJ; j++) {
        const u = mix(u0, u1, i / nI), x = mix(-hw, hw, j / nJ);
        const h = topAt(u, x);
        const edge = sstep(0, 0.1, i / nI) * sstep(1, 0.94, i / nI) * sstep(0, 0.12, j / nJ) * sstep(1, 0.88, j / nJ);
        const saw = ((i / nI) * 4) % 1; // four louvres, each ramping up to a rear-facing slot
        P.push([x, (h ? h.p.y : 0.85) - 0.004 + edge * (0.018 + 0.02 * saw), zOf(u)]);
      }
    }
    add(gridGeometry(P, nI + 1, nJ + 1), mats.paint);
    for (let k = 1; k <= 4; k++) {
      const u = mix(u0, u1, k / 4) - 0.012, h = topAt(u, 0);
      if (!h) continue;
      const slot = new THREE.BoxGeometry(hw * 1.5, 0.012, 0.006);
      add(xform(slot, 0, h.p.y + 0.02, zOf(u), -0.5), mats.under, body, false);
    }
  }

  // ---- engine-lid grille slats (the black field is in the mask) --------------------------------
  {
    const [g0, g1, hw] = LAY.grille;
    for (let k = 0; k < 9; k++) {
      const u = mix(g0 + 0.012, g1 - 0.012, k / 8), h = topAt(u, 0.1);
      if (!h) continue;
      const slat = new THREE.BoxGeometry(hw * 2 - 0.03, 0.006, 0.01);
      add(xform(slat, 0, h.p.y + 0.004, zOf(u), -Math.atan2(h.n.z, h.n.y) + 0.5), mats.trim, body, false);
    }
  }

  // ---- mirror, door handles, wipers -------------------------------------------------------------
  {
    const mx = surfX(1.56, 0.955);
    const head = new THREE.SphereGeometry(1, 14, 10);
    const hp = head.attributes.position;
    for (let i = 0; i < hp.count; i++) { // flag mirror: flat glass face behind, tapering to the front
      let z = hp.getZ(i); const k = z < 0 ? 1 + 0.5 * z : 1; z = z < 0 ? z * 1.5 : Math.min(z, 0.35);
      hp.setXYZ(i, hp.getX(i) * k, hp.getY(i) * k, z);
    }
    head.scale(0.04, 0.066, 0.085);
    head.computeVertexNormals();
    const mirror = add(head, mats.paint);
    mirror.position.set(-(mx + 0.058), 1.035, zOf(1.545));
    mirror.rotation.y = 0.12;
    onDoor(mirror);
    const glassM = add(new THREE.CircleGeometry(1, 16).scale(0.03, 0.052, 1), mats.glass, body, false);
    glassM.position.set(-(mx + 0.062), 1.035, zOf(1.545) + 0.0315);
    glassM.rotation.y = 0.12;
    onDoor(glassM);
    const stalk = add(new THREE.BoxGeometry(0.07, 0.03, 0.05), mats.paint);
    stalk.position.set(-(mx + 0.012), 1.0, zOf(1.55));
    stalk.rotation.z = -0.5;
    onDoor(stalk);
    for (const sx of [-1, 1]) {
      const hx = surfX(2.22, 0.842);
      const bar = new THREE.CylinderGeometry(0.01, 0.01, 0.17, 8).rotateX(Math.PI / 2);
      const h = add(mergeGeometries([xform(bar, 0.016, 0, 0), new THREE.BoxGeometry(0.03, 0.03, 0.035).translate(0.004, 0, 0.085), new THREE.BoxGeometry(0.03, 0.026, 0.03).translate(0.004, 0, -0.085)]), mats.trim);
      h.position.set(sx * hx, 0.842, zOf(2.22));
      h.scale.x = sx;
      if (sx < 0) onDoor(h);
    }
    // wipers, parked across the base of the screen
    for (const [xa, xb] of [[-0.42, 0.02], [0.02, 0.44]]) {
      const pa = topAt(1.3 + 0.1 * (Math.abs(xa) / 0.6) ** 2, xa), pb = topAt(1.335 + 0.1 * (Math.abs(xb) / 0.6) ** 2, xb);
      if (!pa || !pb) continue;
      const A = new THREE.Vector3(xa, pa.p.y + 0.014, pa.p.z), B = new THREE.Vector3(xb, pb.p.y + 0.016, pb.p.z);
      const blade = add(new THREE.BoxGeometry(0.012, 0.012, 1), mats.trim, body, false);
      blade.position.copy(A).lerp(B, 0.5);
      blade.scale.z = A.distanceTo(B);
      blade.lookAt(B.clone().add(body.position));
    }
  }

  // ---- mud flaps behind each wheel (reference shows four) -----------------------------------------
  for (const sx of [-1, 1]) {
    for (const [u, yTop, len, w, xo] of [[1.2, 0.345, 0.15, 0.24, 0.79], [3.425, 0.405, 0.22, 0.25, 0.83]]) {
      const f = add(new THREE.BoxGeometry(w, len, 0.012), mats.trim);
      f.position.set(sx * (xo - w / 2), yTop - len / 2, zOf(u + 0.012));
      f.rotation.x = -0.1;
    }
  }

  // ---- low tube bars, front and rear (reference) --------------------------------------------------
  for (const [uBar, yBar, uMount, yMount, dir] of [[CAR.uNose - 0.045, 0.545, 0.03, 0.665, -1], [CAR.uTail + 0.045, 0.565, 3.845, 0.665, 1]]) {
    const pts = [];
    const hw = 0.47, mw = 0.5;
    const leg = (sx) => [
      [sx * mw, yMount, uMount], [sx * mw, mix(yMount, yBar, 0.45), mix(uMount, uBar, 0.55)], [sx * (hw + 0.01), yBar + 0.012, uBar - dir * 0.03],
      [sx * (hw - 0.05), yBar, uBar],
    ];
    pts.push(...leg(-1), [0, yBar, uBar], ...leg(1).reverse());
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, u]) => new THREE.Vector3(x, y, zOf(u))), false, 'centripetal', 0.5);
    add(new THREE.TubeGeometry(curve, 40, 0.021, 7, false), mats.trim);
  }

  // ---- exhaust (left rear, under the bumper) --------------------------------------------------------
  {
    const ex = add(new THREE.CylinderGeometry(0.033, 0.033, 0.16, 12, 1, true).rotateX(Math.PI / 2), mats.rim);
    ex.position.set(-0.44, 0.39, zOf(3.87));
  }

  // ---- interior: dash, gauges, wheel, seats ----------------------------------------------------------
  {
    const box = (w, h, d, mat, x, y, u, rx = 0) => { const m = add(new THREE.BoxGeometry(w, h, d), mat, body, false); m.position.set(x, y, zOf(u)); m.rotation.x = rx; return m; };
    box(1.3, 0.16, 0.34, mats.interior, 0, 0.9, 1.5);
    box(0.62, 0.07, 0.16, mats.interior, -0.36, 0.995, 1.6);
    for (let k = 0; k < 5; k++) {
      const r = k === 2 ? 0.055 : 0.045;
      const g = add(new THREE.CylinderGeometry(r, r, 0.02, 18), mats.gauge, body, false);
      g.rotation.x = Math.PI / 2 - 0.25;
      g.position.set(-0.36 + (k - 2) * 0.115, 0.945, zOf(1.675));
    }
    const wheel = add(new THREE.TorusGeometry(0.19, 0.016, 8, 26), mats.interior, body, false);
    wheel.position.set(-0.36, 0.9, zOf(1.84));
    wheel.rotation.x = -0.35;
    const column = add(new THREE.CylinderGeometry(0.025, 0.03, 0.3, 8), mats.interior, body, false);
    column.rotation.x = Math.PI / 2 - 0.35;
    column.position.set(-0.36, 0.87, zOf(1.71));
    for (const sx of [-1, 1]) {
      box(0.48, 0.12, 0.5, mats.seat, sx * 0.36, 0.5, 2.2);
      box(0.48, 0.62, 0.12, mats.seat, sx * 0.36, 0.82, 2.48, -0.22);
      box(0.36, 0.16, 0.1, mats.seat, sx * 0.36, 1.17, 2.57, -0.22);
    }
    box(0.2, 0.14, 1.2, mats.interior, 0, 0.45, 2.1);
    box(1.44, 0.04, 1.9, mats.interior, 0, 0.38, 2.1);
    box(1.2, 0.3, 0.5, mats.interior, 0, 0.62, 2.82);
    box(0.2, 0.05, 0.02, mats.interior, 0, 1.27, 1.78);
  }

  // wheels
  const wheels = [];
  const defs = [
    { u: CAR.uFrontAxle, side: -1, front: true },
    { u: CAR.uFrontAxle, side: 1, front: true },
    { u: CAR.uRearAxle, side: -1, front: false },
    { u: CAR.uRearAxle, side: 1, front: false },
  ];
  for (const d of defs) {
    const w = buildWheel(mats, d.side);
    const track = d.front ? CAR.trackFrontHalf : CAR.trackRearHalf;
    w.root.position.set(d.side * track, CAR.wheelR - CAR.cgHeight, zOf(d.u));
    car.add(w.root);
    wheels.push({ ...w, baseY: CAR.wheelR - CAR.cgHeight, side: d.side, front: d.front });
  }

  car.traverse((o) => { if (o.isMesh) o.receiveShadow = true; });

  // clay: one light grey for every surface (glass a shade darker so the openings still read),
  // to judge the form without colour cues
  let clayMat = null;
  const original = new Map();
  function setClay(on) {
    if (on) {
      clayMat = clayMat || new THREE.MeshStandardMaterial({ color: CLAY, roughness: 0.75, metalness: 0, side: THREE.DoubleSide });
      car.traverse((o) => {
        if (!o.isMesh) return;
        if (!original.has(o)) original.set(o, o.material);
        if (!shellPaint.includes(o.material) && !shellGlass.includes(o.material)) o.material = clayMat;
      });
    } else {
      for (const [o, m] of original) o.material = m;
    }
    for (const m of shellPaint) {
      m.color.set(on ? CLAY : PAINT); m.roughness = on ? 0.75 : mats.paint.roughness; m.clearcoat = on ? 0 : mats.paint.clearcoat; m.sheen = on ? 0 : mats.paint.sheen;
    }
    for (const m of shellGlass) {
      m.color.set(on ? CLAY : mats.glass.color.getHex()); if (on) m.color.multiplyScalar(0.72);
      m.transparent = !on; m.opacity = on ? 1 : mats.glass.opacity; m.depthWrite = on;
      m.roughness = on ? 0.6 : mats.glass.roughness; m.envMapIntensity = on ? 1 : mats.glass.envMapIntensity; m.needsUpdate = true;
    }
    shared.trim.value.set(on ? CLAY : TRIM);
    if (on) shared.trim.value.multiplyScalar(0.8);
    shared.trimRough.value = on ? 0.75 : 0.7;
  }
  if (typeof location !== 'undefined' && /[?&]clay=1/.test(location.search)) setClay(true);

  return {
    group: car,
    body,
    wheels,
    doorHinge,
    mats,
    setClay,
    setBrake(on) { mats.tail.emissiveIntensity = on ? 1.6 : 0.0; },
    setDoor(angle) { doorHinge.rotation.y = -angle; },
  };
}
