// The car: a lifted, air-cooled, impact-bumper coupe in matte tangerine.
// Proportions are measured off reference photo ref-01-profile.jpg (see README).
// Body is a single loft: each station along the length is a cross-section
// (floor → wheelhouse → side → shoulder/fender crown → glass/hood → crown).
import * as THREE from 'three';
import { mergeGeometries, xform, monotone } from './geom.js';

// ---------------------------------------------------------------------------
// Dimensions (metres, ground-up, u = distance from the front bumper face)
export const CAR = {
  length: 3.92,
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

const PAINT = 0xd8561c; // hue from the reference; finish is matte (see README)

// Profile, in metres (u from the front bumper face, height from the ground). Every value
// is read off ref-01-profile.jpg at 2.30 m wheelbase, corrected for the photo's slight
// rear-quarter perspective (the rear wheel sits ~6% closer to the camera).
// Centre-line silhouette: bumper, front lid, raked screen, roof, and one continuous fastback
// curve rolling down into the tail. The short ducktail is a separate lip on top (buildCar).
const SIL = monotone([
  [0.0, 0.47], [0.03, 0.55], [0.08, 0.6], [0.14, 0.63], [0.25, 0.7], [0.5, 0.79], [0.8, 0.85],
  [1.1, 0.895], [1.3, 0.92], [1.42, 0.935], [1.55, 1.07], [1.68, 1.21], [1.78, 1.305], [1.86, 1.335],
  [2.0, 1.34], [2.2, 1.33], [2.4, 1.305], [2.55, 1.27], [2.66, 1.225], [2.78, 1.16], [2.92, 1.09],
  [3.05, 1.035], [3.17, 0.99], [3.3, 0.952], [3.45, 0.918], [3.58, 0.88], [3.68, 0.835],
  [3.75, 0.775], [3.8, 0.7], [3.84, 0.635], [3.875, 0.57], [3.9, 0.535], [3.92, 0.47],
]);
const crown = monotone([[0, 0.02], [0.25, 0.03], [1.33, 0.03], [1.82, 0.035], [2.6, 0.035], [3.2, 0.03], [3.7, 0.025], [3.92, 0.02]]);
const yTop = (u) => SIL(u) - crown(u);
// Shoulder line: front fender crowns, the belt (bottom of the side glass), the rear haunch
// rising a touch over the wheel and rolling down into the tail.
const yS = monotone([
  [0.0, 0.46], [0.03, 0.55], [0.1, 0.6], [0.15, 0.66], [0.2, 0.8], [0.26, 0.905], [0.36, 0.955],
  [0.6, 0.975], [0.9, 0.982], [1.15, 0.975], [1.4, 0.945], [1.6, 0.935], [2.4, 0.935],
  [2.7, 0.948], [2.95, 0.96], [3.2, 0.955], [3.42, 0.925], [3.58, 0.87], [3.7, 0.79],
  [3.79, 0.69], [3.86, 0.58], [3.9, 0.52], [3.92, 0.45],
]);
// plan widths: carried over from the previous body, remapped to the photo's overhangs
const remap = (u) => (u <= 0.81 ? (u * 0.68) / 0.81 : u <= 3.11 ? 0.68 + (u - 0.81) : 2.98 + ((u - 3.11) * 0.94) / 1.18);
const rm = (keys) => keys.map(([u, v]) => [remap(u), v]);
const wS = monotone([
  ...rm([[0.0, 0.7], [0.2, 0.665], [0.4, 0.625], [1.0, 0.62], [1.4, 0.68], [1.7, 0.745]]),
  // rear haunches: shoulders carried wide and high over the rear wheels (the 911's hips)
  [2.5, 0.75], [2.8, 0.735], [3.05, 0.725], [3.35, 0.71], [3.6, 0.69], [3.8, 0.68], [3.92, 0.7],
]);
const wOut = monotone(rm([
  [0.0, 0.772], [0.3, 0.788], [0.81, 0.806], [1.3, 0.79], [2.3, 0.79], [2.85, 0.805], [3.11, 0.836],
  [3.6, 0.83], [4.1, 0.802], [4.29, 0.79],
]));
// rocker 0.32 m off the ground between the wheels (photo), lifting under the bumpers
const floorY = monotone([[0, 0.41], [0.25, 0.39], [1.0, 0.33], [1.12, 0.32], [2.55, 0.32], [3.4, 0.37], [3.92, 0.4]]);
const xi = monotone([
  [0.0, 0.55], [0.21, 0.48], [1.33, 0.48], [1.42, 0.64], [1.82, 0.566], [2.6, 0.56], [3.05, 0.53],
  [3.41, 0.5], [3.77, 0.52], [3.92, 0.55],
]);
const dyi = monotone([[0, 0.004], [1.32, 0.006], [1.42, 0.03], [1.82, 0.04], [2.6, 0.04], [3.2, 0.03], [3.92, 0.006]]);
const ySide = monotone([[0, 0.52], [0.3, 0.6], [1.0, 0.62], [3.2, 0.62], [3.65, 0.58], [3.92, 0.5]]);

// window and panel layout (u), from the photo
const LAY = {
  screen: [1.45, 1.8], screenFrame: [1.42, 1.835],
  rearGlass: [2.64, 3.12], rearFrame: [2.61, 3.15],
  doorFront: 1.22, doorRear: 2.46, rocker: [1.1, 2.58],
  bellowsF: [0.14, 0.26], bellowsR: [3.62, 3.75],
};

function endScale(u) {
  const L = CAR.length;
  if (u < 0.1) { const t = 1 - u / 0.1; return Math.sqrt(Math.max(0, 1 - t * t)); }
  if (u > L - 0.12) { const t = 1 - (L - u) / 0.12; return Math.sqrt(Math.max(0, 1 - t * t)); }
  return 1;
}
function archY(u) {
  let best = -1;
  for (const [uc, R] of [[CAR.uFrontAxle, 0.388], [CAR.uRearAxle, 0.382]]) {
    const du = u - uc;
    if (Math.abs(du) < R) best = Math.max(best, CAR.wheelR + Math.sqrt(R * R - du * du));
  }
  return best;
}

function sectionControl(u) {
  const s = endScale(u);
  const wo = wOut(u), fy = floorY(u);
  const aY = Math.max(fy, archY(u));
  const ys = yS(u), ws = wS(u), yt = yTop(u), xI = xi(u), yI = yt - dyi(u), cr = crown(u);
  const side = Math.max(ySide(u), aY + 0.09);
  const p6y = Math.max(side + 0.12 * (ys - side) / Math.max(0.01, ys - side) * 0 + (ys - side) * 0.72 + side * 0, side + 0.03);
  const p = [
    [0, fy],
    [wo - 0.34, fy],
    [wo - 0.34, aY],
    [wo - 0.035, aY],
    [wo - 0.008, Math.max(aY + 0.03, fy + 0.06)],
    [wo, side],
    [wo + (ws - wo) * 0.5, Math.max(side + (ys - side) * 0.78, side + 0.02)],
    [ws, ys],
    [ws + (xI - ws) * 0.5, ys + (yI - ys) * 0.58],
    [xI, yI],
    [xI * 0.5, yt + cr * 0.78],
    [0, yt + cr],
  ];
  void p6y;
  for (const q of p) q[0] *= s;
  return p;
}

function cr2(p0, p1, p2, p3, t) {
  const d = (a, b) => Math.max(1e-4, Math.pow(Math.hypot(b[0] - a[0], b[1] - a[1]), 0.5));
  const t0 = 0, t1 = d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3);
  const tt = t1 + (t2 - t1) * t;
  const L = (a, b, ta, tb) => {
    const k = (tt - ta) / (tb - ta);
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  };
  const A1 = L(p0, p1, t0, t1), A2 = L(p1, p2, t1, t2), A3 = L(p2, p3, t2, t3);
  const B1 = L(A1, A2, t0, t2), B2 = L(A2, A3, t1, t3);
  return L(B1, B2, t1, t2);
}

const SUB = 5;
function sectionPoints(u) {
  const c = sectionControl(u);
  const pts = [], ts = [];
  for (let k = 0; k <= 3; k++) { pts.push(c[k]); ts.push(k); }
  const ext = (i) => {
    if (i < 3) return [2 * c[3][0] - c[4][0], 2 * c[3][1] - c[4][1]];
    if (i > 11) return [-c[10][0], c[10][1]];
    return c[i];
  };
  for (let span = 3; span < 11; span++) {
    const sub = span >= 7 && span <= 9 ? 14 : SUB;
    for (let k = 1; k <= sub; k++) {
      const t = k / sub;
      pts.push(cr2(ext(span - 1), c[span], c[span + 1], ext(span + 2), t));
      ts.push(span + t);
    }
  }
  return { pts, ts };
}

// outer body surface queries (for seating details on the skin)
function surfX(u, y) {
  const { pts } = sectionPoints(u);
  let best = 0;
  for (let i = 3; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    if ((a[1] - y) * (b[1] - y) <= 0 && a[1] !== b[1]) {
      const k = (y - a[1]) / (b[1] - a[1]);
      best = Math.max(best, a[0] + (b[0] - a[0]) * k);
    }
  }
  return best;
}
function surfY(u, x) {
  const { pts } = sectionPoints(u);
  let best = 0;
  for (let i = 3; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    if ((a[0] - x) * (b[0] - x) <= 0 && a[0] !== b[0]) {
      const k = (x - a[0]) / (b[0] - a[0]);
      best = Math.max(best, a[1] + (b[1] - a[1]) * k);
    }
  }
  return best;
}

// face classes
const C = { paint: 0, glass: 1, trim: 2, under: 3 };
function sideGlass(u, t) {
  const f = (t - 7.15) / (8.95 - 7.15);
  if (f < -0.05 || f > 1.05) return null;
  const uF = 1.5 + 0.36 * f; // A-pillar
  const uR = 3.09 - 0.54 * Math.pow(Math.max(0, f), 0.7); // the quarter window's swept rear edge
  return { f, uF, uR };
}
function classify(u, t, y = 0) {
  if (t < 1) return C.under;
  if (t < 3) return C.under; // wheelhouse
  // rocker strip
  if (t < 4.25 && u > LAY.rocker[0] && u < LAY.rocker[1]) return C.trim;
  // bumper bellows
  // bumper bellows: bumper height only (reference: 0.43–0.6 m)
  if (u > LAY.bellowsF[0] && u < LAY.bellowsF[1] && t > 3.3 && y > 0.41 && y < 0.61) return C.trim;
  if (u > LAY.bellowsR[0] && u < LAY.bellowsR[1] && t > 3.3 && y > 0.4 && y < 0.62) return C.trim;
  // windshield
  if (u > LAY.screen[0] && u < LAY.screen[1] && t > 8.38) return C.glass;
  if (u > LAY.screenFrame[0] && u < LAY.screenFrame[1] && t > 8.1) return C.trim;
  // rear glass
  if (u > LAY.rearGlass[0] && u < LAY.rearGlass[1] && t > 9.15) return C.glass;
  if (u > LAY.rearFrame[0] && u < LAY.rearFrame[1] && t > 9.02) return C.trim;
  // side glass
  const g = sideGlass(u, t);
  if (g) {
    if (g.f > 0.06 && g.f < 0.94 && u > g.uF + 0.03 && u < g.uR - 0.03) {
      if (Math.abs(u - LAY.doorRear) < 0.016) return C.trim;
      return C.glass;
    }
    if (g.f > -0.04 && g.f < 1.03 && u > g.uF - 0.012 && u < g.uR + 0.012) return C.trim;
  }
  return C.paint;
}
function isDoor(u, t) {
  if (t < 4.25 || t > 8.97) return false;
  if (u > LAY.doorRear) return false;
  if (t > 7.1) {
    const g = sideGlass(u, t);
    const uF = g ? g.uF - 0.025 : 1.5;
    return u > Math.max(LAY.doorFront, uF);
  }
  return u > LAY.doorFront;
}

function stations() {
  const us = [];
  for (let u = 0; u < 0.12; u += 0.01) us.push(u);
  for (let u = 0.12; u < CAR.length - 0.2; u += 0.0125) us.push(u);
  for (let u = CAR.length - 0.2; u < CAR.length; u += 0.006) us.push(u);
  us.push(CAR.length);
  return us;
}

/** Build both halves of the body loft. Returns meshes grouped by class + the left door. */
function buildBody(mats) {
  const us = stations();
  const secs = us.map((u) => sectionPoints(u));
  const M = secs[0].pts.length;
  const out = { paint: [], glass: [], trim: [], under: [], door: { paint: [], glass: [], trim: [] } };
  const zOf = (u) => u - CAR.uCoG; // local z (forward is -Z)
  const doorPivot = new THREE.Vector3(-wOut(LAY.doorFront) + 0.005, 0, zOf(LAY.doorFront));

  for (const sgn of [1, -1]) {
    const pos = new Float32Array(us.length * M * 3);
    for (let i = 0; i < us.length; i++) {
      for (let j = 0; j < M; j++) {
        const p = secs[i].pts[j];
        const o = (i * M + j) * 3;
        pos[o] = sgn * p[0]; pos[o + 1] = p[1]; pos[o + 2] = zOf(us[i]);
      }
    }
    const all = [];
    const cls = [];
    for (let i = 0; i < us.length - 1; i++) {
      for (let j = 0; j < M - 1; j++) {
        const a = i * M + j, b = (i + 1) * M + j, c = (i + 1) * M + j + 1, d = i * M + j + 1;
        // winding: right side (sgn=1) outward normal
        if (sgn > 0) all.push(a, d, b, b, d, c); else all.push(a, b, d, b, c, d);
        const um = (us[i] + us[i + 1]) / 2, tm = (secs[i].ts[j] + secs[i].ts[j + 1]) / 2;
        const ym = (secs[i].pts[j][1] + secs[i].pts[j + 1][1] + secs[i + 1].pts[j][1] + secs[i + 1].pts[j + 1][1]) / 4;
        let k = classify(um, tm, ym);
        const door = sgn < 0 && isDoor(um, tm);
        cls.push(door ? 10 + k : k);
      }
    }
    const tmp = new THREE.BufferGeometry();
    tmp.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    tmp.setIndex(all);
    tmp.computeVertexNormals();
    const nor = tmp.attributes.normal.array;
    const posAttr = new THREE.BufferAttribute(pos, 3);
    const norAttr = new THREE.BufferAttribute(nor, 3);
    const buckets = { 0: [], 1: [], 2: [], 3: [], 10: [], 11: [], 12: [] };
    for (let q = 0; q < cls.length; q++) {
      const k = cls[q];
      const tri = all.slice(q * 6, q * 6 + 6);
      (buckets[k] || buckets[0]).push(...tri);
    }
    const mk = (idx) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', posAttr);
      g.setAttribute('normal', norAttr);
      g.setIndex(idx);
      return g;
    };
    out.paint.push(mk(buckets[0]));
    out.glass.push(mk(buckets[1]));
    out.trim.push(mk(buckets[2]));
    out.under.push(mk(buckets[3]));
    if (sgn < 0) {
      // door: copy vertices relative to the hinge pivot
      for (const [k, key] of [[10, 'paint'], [11, 'glass'], [12, 'trim']]) {
        const idx = buckets[k];
        const p2 = new Float32Array(idx.length * 3), n2 = new Float32Array(idx.length * 3);
        for (let v = 0; v < idx.length; v++) {
          const s = idx[v] * 3;
          p2[v * 3] = pos[s] - doorPivot.x; p2[v * 3 + 1] = pos[s + 1]; p2[v * 3 + 2] = pos[s + 2] - doorPivot.z;
          n2[v * 3] = nor[s]; n2[v * 3 + 1] = nor[s + 1]; n2[v * 3 + 2] = nor[s + 2];
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(p2, 3));
        g.setAttribute('normal', new THREE.BufferAttribute(n2, 3));
        out.door[key].push(g);
      }
    }
  }
  return { out, doorPivot };
}

// ---------------------------------------------------------------------------
// Wheels: tall-sidewall all-terrain tyre + black five-spoke rim

function buildTire() {
  const prof = [
    [0.198, -0.1], [0.24, -0.115], [0.3, -0.121], [0.345, -0.116], [0.362, -0.104], [0.369, -0.075],
    [0.371, -0.03], [0.371, 0.03], [0.369, 0.075], [0.362, 0.104], [0.345, 0.116], [0.3, 0.121],
    [0.24, 0.115], [0.198, 0.1],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const body = new THREE.LatheGeometry(prof, 44);
  body.rotateZ(Math.PI / 2); // axis → X
  const blocks = [];
  const N = 22;
  for (let k = 0; k < N; k++) {
    for (const side of [-1, 1]) {
      const a = (k / N) * Math.PI * 2 + (side > 0 ? Math.PI / N : 0);
      // centre tread blocks
      const b = new THREE.BoxGeometry(0.085, 0.024, 0.078);
      xform(b, side * 0.048, 0.371 + 0.008, 0, 0, side * 0.12, 0);
      b.rotateX(a);
      blocks.push(b);
      // shoulder lugs wrapping onto the sidewall
      const s = new THREE.BoxGeometry(0.05, 0.03, 0.07);
      xform(s, side * 0.104, 0.356, 0, 0, 0, side * -0.55);
      s.rotateX(a + Math.PI / N * 0.5);
      blocks.push(s);
    }
  }
  // modelled at 0.391 m over the tread; scaled radially to the photo's ~0.69 m tyre (width kept)
  return mergeGeometries([body, ...blocks]).scale(1, 0.882, 0.882); // tread top 0.345 m
}

function buildRimFace() {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, 0.19, 0, Math.PI * 2, false);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + Math.PI / 5;
    const hole = new THREE.Path();
    const ro = 0.158, ri = 0.078, wo = 0.40, wi = 0.2;
    hole.moveTo(Math.cos(a - wo) * ro, Math.sin(a - wo) * ro);
    hole.absarc(0, 0, ro, a - wo, a + wo, false);
    hole.lineTo(Math.cos(a + wi) * ri, Math.sin(a + wi) * ri);
    hole.absarc(0, 0, ri, a + wi, a - wi, true);
    hole.closePath();
    shape.holes.push(hole);
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.006, bevelSegments: 2, curveSegments: 18 });
  g.rotateY(Math.PI / 2); // face → +X
  return g;
}

function buildWheel(mats, outward) {
  const root = new THREE.Group();
  const spin = new THREE.Group();
  root.add(spin);
  const tire = new THREE.Mesh(TIRE_GEO, mats.tire);
  tire.castShadow = true;
  spin.add(tire);
  const face = new THREE.Mesh(RIM_GEO, mats.rim);
  face.position.x = outward * 0.035;
  face.scale.x = outward;
  face.castShadow = true;
  spin.add(face);
  const barrel = new THREE.Mesh(BARREL_GEO, mats.rimDark);
  spin.add(barrel);
  const hub = new THREE.Mesh(HUB_GEO, mats.rim);
  hub.position.x = outward * 0.07;
  spin.add(hub);
  const back = new THREE.Mesh(DISC_GEO, mats.under);
  back.position.x = -outward * 0.02;
  root.add(back);
  return { root, spin };
}
let TIRE_GEO, RIM_GEO, BARREL_GEO, HUB_GEO, DISC_GEO;

// ---------------------------------------------------------------------------

function paintMaterial() {
  const m = new THREE.MeshPhysicalMaterial({
    color: PAINT,
    // matte, not chalk: a broad soft lobe so a curved fender carries one highlight, and less
    // environment fill so the shade side of each panel actually goes dark
    roughness: 0.46,
    metalness: 0,
    clearcoat: 0.22,
    clearcoatRoughness: 0.5,
    specularIntensity: 0.55,
    sheen: 0.25,
    sheenRoughness: 0.8,
    sheenColor: new THREE.Color(0xffc49a),
    envMapIntensity: 0.75,
    side: THREE.DoubleSide,
  });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <color_fragment>',
      '#include <color_fragment>\n if (!gl_FrontFacing) diffuseColor.rgb = vec3(0.025);',
    );
  };
  return m;
}

export function buildCar() {
  TIRE_GEO = TIRE_GEO || buildTire();
  RIM_GEO = RIM_GEO || buildRimFace().scale(1, 1.07, 1.07);
  BARREL_GEO = BARREL_GEO || new THREE.CylinderGeometry(0.205, 0.205, 0.2, 28, 1, true).rotateZ(Math.PI / 2);
  HUB_GEO = HUB_GEO || new THREE.CylinderGeometry(0.055, 0.06, 0.03, 18).rotateZ(Math.PI / 2);
  DISC_GEO = DISC_GEO || new THREE.CircleGeometry(0.2, 24).rotateY(Math.PI / 2);

  const mats = {
    paint: paintMaterial(),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x0c1114, roughness: 0.06, metalness: 0.0, transparent: true, opacity: 0.62, envMapIntensity: 1.3, side: THREE.DoubleSide, depthWrite: false }),
    trim: new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.72, metalness: 0, side: THREE.DoubleSide }),
    under: new THREE.MeshStandardMaterial({ color: 0x0b0b0b, roughness: 0.95, side: THREE.DoubleSide }),
    tire: new THREE.MeshStandardMaterial({ color: 0x1b1b1a, roughness: 0.93, metalness: 0 }),
    rim: new THREE.MeshStandardMaterial({ color: 0x18181a, roughness: 0.55, metalness: 0.35 }),
    rimDark: new THREE.MeshStandardMaterial({ color: 0x0e0e0e, roughness: 0.8, side: THREE.DoubleSide }),
    lens: new THREE.MeshPhysicalMaterial({ color: 0xdfe6ea, roughness: 0.05, transmission: 0, metalness: 0.1, envMapIntensity: 1.5 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xbfc4c8, roughness: 0.22, metalness: 1.0 }),
    tail: new THREE.MeshStandardMaterial({ color: 0x8a0c0c, roughness: 0.35, emissive: 0xff1a0a, emissiveIntensity: 0.0 }),
    amber: new THREE.MeshStandardMaterial({ color: 0xd9720f, roughness: 0.35, emissive: 0x000000 }),
    interior: new THREE.MeshStandardMaterial({ color: 0x1a1816, roughness: 0.85 }),
    seat: new THREE.MeshStandardMaterial({ color: 0x24201c, roughness: 0.8 }),
    gauge: new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.3, emissive: 0x0, metalness: 0 }),
  };

  const car = new THREE.Group();
  car.name = 'car';
  const body = new THREE.Group();
  body.position.y = -CAR.cgHeight; // car origin = CoG
  car.add(body);

  const { out, doorPivot } = buildBody(mats);
  const addAll = (arr, mat, parent = body, cast = true) => {
    for (const g of arr) {
      if (!g.index || g.index.count === 0) continue;
      const m = new THREE.Mesh(g, mat);
      m.castShadow = cast;
      m.receiveShadow = true;
      parent.add(m);
    }
  };
  addAll(out.paint, mats.paint);
  addAll(out.glass, mats.glass, body, false);
  addAll(out.trim, mats.trim);
  addAll(out.under, mats.under);

  // door on a hinge (left / driver side)
  const doorHinge = new THREE.Group();
  doorHinge.position.copy(doorPivot);
  body.add(doorHinge);
  const doorGeo = (arr) => arr.filter((g) => g.attributes.position.count > 0);
  for (const g of doorGeo(out.door.paint)) { const m = new THREE.Mesh(g, mats.paint); m.castShadow = true; doorHinge.add(m); }
  for (const g of doorGeo(out.door.glass)) doorHinge.add(new THREE.Mesh(g, mats.glass));
  for (const g of doorGeo(out.door.trim)) { const m = new THREE.Mesh(g, mats.trim); doorHinge.add(m); }

  const z = (u) => u - CAR.uCoG;
  const trimParts = [];
  const paintParts = [];
  const chromeParts = [];

  // headlamps: round, upright, at the front of the fenders
  for (const sx of [-1, 1]) {
    const lamp = new THREE.Group();
    lamp.position.set(sx * 0.6, 0.715, z(0.165));
    lamp.rotation.x = -0.08;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.094, 0.011, 10, 36), mats.chrome);
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.2, 28, 6, 0, Math.PI * 2, 0, 0.48), mats.lens);
    lens.rotation.x = -Math.PI / 2;
    lens.position.z = 0.17;
    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.106, 0.112, 0.14, 32, 1, true), mats.paint);
    bucket.rotation.x = Math.PI / 2;
    bucket.position.z = 0.06;
    lamp.add(ring, lens, bucket);
    body.add(lamp);
    // front indicators in the bumper
    const ind = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.02), mats.amber);
    ind.position.set(sx * 0.5, 0.5, z(0.012));
    body.add(ind);
    // side marker / rear corner lamp (amber, visible in the reference)
    const rm = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.05, 0.12), mats.amber);
    rm.position.set(sx * (surfX(3.8, 0.6) + 0.004), 0.6, z(3.8));
    body.add(rm);
  }

  // tail-light band across the rear panel (red, dark centre reflector)
  {
    const band = new THREE.Group();
    band.position.set(0, 0.665, z(3.812));
    band.rotation.x = 0.42;
    const outerL = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 0.02), mats.tail);
    outerL.position.x = -0.5;
    const outerR = outerL.clone(); outerR.position.x = 0.5;
    const centre = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.085, 0.018), new THREE.MeshStandardMaterial({ color: 0x5a0909, roughness: 0.3 }));
    const amberL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.022), mats.amber);
    amberL.position.x = -0.63;
    const amberR = amberL.clone(); amberR.position.x = 0.63;
    band.add(outerL, outerR, centre, amberL, amberR);
    body.add(band);
  }

  // short ducktail (reference: rear deck): a separate kicked lip on the engine lid. Profile in
  // (u, height): rises off the lid, flat top to a sharp trailing edge at u 3.73, undercut below.
  {
    const P = [[3.2, SIL(3.2) - 0.012], [3.36, 0.968], [3.55, 0.99], [3.71, 1.002], [3.735, 0.995],
      [3.728, 0.955], [3.66, 0.905], [3.55, SIL(3.55) - 0.02], [3.4, SIL(3.4) - 0.02]];
    const sh = new THREE.Shape();
    P.forEach(([u, y], i) => (i ? sh.lineTo(z(u), y) : sh.moveTo(z(u), y)));
    sh.closePath();
    const W = 1.04, N = 16;
    const g = new THREE.ExtrudeGeometry(sh, { depth: W - 0.06, steps: N, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.01, bevelSegments: 3, curveSegments: 4 });
    g.translate(0, 0, -(W - 0.06) / 2);
    g.rotateY(-Math.PI / 2); // shape x (= z) along the car, extrusion across it
    // the ends roll down into the deck and the tip pulls forward, so the lip sweeps into the fenders
    const pa = g.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const x = Math.abs(pa.getX(i)), t = THREE.MathUtils.smoothstep(x, 0.3, W / 2);
      const u = pa.getZ(i) + CAR.uCoG, deck = SIL(Math.min(u, 3.72)) - 0.02;
      pa.setY(i, pa.getY(i) + (deck - pa.getY(i)) * t * 0.9);
      pa.setZ(i, pa.getZ(i) - t * t * 0.12 * THREE.MathUtils.smoothstep(u, 3.4, 3.74));
    }
    g.computeVertexNormals();
    const duck = new THREE.Mesh(g, mats.paint);
    duck.castShadow = true;
    body.add(duck);
  }

  // black slatted grille set into the lid just ahead of the ducktail (reference: rear deck)
  {
    const u0 = 3.08, u1 = 3.2;
    const y0 = SIL(u0), y1 = SIL(u1);
    const len = Math.hypot(u1 - u0, y1 - y0);
    const grille = new THREE.Group();
    grille.position.set(0, (y0 + y1) / 2 + 0.004, z((u0 + u1) / 2));
    grille.rotation.x = Math.atan2(y1 - y0, u1 - u0);
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.008, len), mats.under);
    grille.add(base);
    for (let k = 0; k < 7; k++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.01, 0.008), mats.trim);
      slat.position.set(0, 0.006, -len / 2 + (k + 0.5) * (len / 7));
      grille.add(slat);
    }
    body.add(grille);
  }

  // mirror (driver side), door handles, fuel filler
  {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.1, 8), mats.trim);
    const mx = surfX(1.57, 0.96);
    stalk.position.set(-(mx + 0.03), 0.985, z(1.57));
    stalk.rotation.z = 0.9;
    body.add(stalk);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 10), mats.paint);
    head.scale.set(0.7, 0.62, 1.05);
    head.position.set(-(mx + 0.085), 1.03, z(1.58));
    head.castShadow = true;
    body.add(head);
    const glassM = new THREE.Mesh(new THREE.CircleGeometry(0.05, 16), mats.glass);
    glassM.position.set(-(mx + 0.085), 1.03, z(1.58) + 0.06);
    body.add(glassM);
    for (const sx of [-1, 1]) {
      const h = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.025, 0.13), mats.trim);
      h.position.set(sx * (surfX(2.25, 0.86) + 0.008), 0.86, z(2.25));
      if (sx < 0) { h.position.sub(doorPivot); doorHinge.add(h); } else body.add(h);
    }
    const filler = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.008, 20), mats.paint);
    filler.position.set(-0.69, surfY(1.06, 0.69) + 0.003, z(1.06));
    filler.rotation.z = 0.25;
    body.add(filler);
  }

  // mud flaps behind each wheel (reference shows four)
  for (const sx of [-1, 1]) {
    for (const [ua, wo, fy, fh] of [[1.24, wOut(1.24), 0.235, 0.17], [3.43, wOut(3.43), 0.27, 0.23]]) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(0.24, fh, 0.012), mats.trim);
      f.rotation.y = sx * 0.3;
      f.position.set(sx * (wo - 0.15), fy, z(ua));
      f.castShadow = true;
      body.add(f);
      f.userData.flap = true;
    }
  }

  // low tubular nudge bars front and rear (reference: both ends)
  for (const [u0, dir, by] of [[-0.06, -1, 0.56], [3.97, 1, 0.5]]) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.2, 10), mats.trim);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, by, z(u0));
    bar.castShadow = true;
    body.add(bar);
    for (const sx of [-1, 1]) {
      const up = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.2, 8), mats.trim);
      up.rotation.x = Math.PI / 2;
      up.position.set(sx * 0.42, by, z(u0) - dir * 0.08);
      body.add(up);
    }
  }

  // exhaust (left rear, under the bumper)
  {
    const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.18, 12, 1, true), mats.chrome);
    ex.rotation.x = Math.PI / 2;
    ex.position.set(-0.42, 0.4, z(3.87));
    body.add(ex);
  }

  // interior: dash, gauges, wheel, seats
  {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.16, 0.36), mats.interior);
    dash.position.set(0, 0.87, z(1.56));
    body.add(dash);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.07, 0.16), mats.interior);
    hood.position.set(-0.37, 0.965, z(1.65));
    body.add(hood);
    for (let k = 0; k < 5; k++) {
      const gge = new THREE.Mesh(new THREE.CylinderGeometry(k === 2 ? 0.055 : 0.045, k === 2 ? 0.055 : 0.045, 0.02, 20), mats.gauge);
      gge.rotation.x = Math.PI / 2 - 0.25;
      gge.position.set(-0.37 + (k - 2) * 0.115, 0.915, z(1.72));
      body.add(gge);
    }
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.016, 8, 28), mats.interior);
    wheel.position.set(-0.37, 0.87, z(1.88));
    wheel.rotation.x = -0.35;
    body.add(wheel);
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.3, 8), mats.interior);
    column.rotation.x = Math.PI / 2 - 0.35;
    column.position.set(-0.37, 0.84, z(1.75));
    body.add(column);
    for (const sx of [-1, 1]) {
      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.12, 0.5), mats.seat);
      cushion.position.set(sx * 0.37, 0.47, z(2.24));
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.62, 0.12), mats.seat);
      back.position.set(sx * 0.37, 0.79, z(2.52));
      back.rotation.x = -0.22;
      const bolster = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.16, 0.1), mats.seat);
      bolster.position.set(sx * 0.37, 1.14, z(2.61));
      bolster.rotation.x = -0.22;
      body.add(cushion, back, bolster);
    }
    const tunnel = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 1.2), mats.interior);
    tunnel.position.set(0, 0.42, z(2.1));
    const floor = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.04, 1.9), mats.interior);
    floor.position.set(0, 0.35, z(2.1));
    const rear = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.3, 0.5), mats.interior);
    rear.position.set(0, 0.6, z(2.85));
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.02), mats.interior);
    mirror.position.set(0, 1.235, z(1.86));
    body.add(tunnel, floor, rear, mirror);
  }
  void trimParts; void paintParts; void chromeParts;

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
    w.root.position.set(d.side * track, CAR.wheelR - CAR.cgHeight, z(d.u));
    car.add(w.root);
    wheels.push({ ...w, baseY: CAR.wheelR - CAR.cgHeight, side: d.side, front: d.front });
  }

  car.traverse((o) => { if (o.isMesh) o.receiveShadow = true; });

  return {
    group: car,
    body,
    wheels,
    doorHinge,
    mats,
    setBrake(on) { mats.tail.emissiveIntensity = on ? 1.6 : 0.0; },
    setDoor(angle) { doorHinge.rotation.y = -angle; },
  };
}
