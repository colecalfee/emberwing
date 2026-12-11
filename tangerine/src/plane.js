// A generic civilian high-wing, tricycle-gear four-seater (no specific type).
// Local frame: nose toward -Z, origin at the main-gear contact point.
import * as THREE from 'three';
import { mergeGeometries } from './geom.js';
import { monotone } from './geom.js';

const CREAM = new THREE.Color(0xebe4d4);
const TEAL = new THREE.Color(0x1f4c5c);
const ORANGE = new THREE.Color(0xd8561c);

const fw = monotone([[-2.25, 0.36], [-1.9, 0.48], [-1.2, 0.56], [-0.6, 0.6], [0.4, 0.6], [1.2, 0.54], [2.2, 0.4], [3.6, 0.24], [5.0, 0.12], [5.9, 0.05]]);
const fb = monotone([[-2.25, 0.92], [-1.9, 0.8], [-1.2, 0.72], [-0.6, 0.68], [0.4, 0.7], [1.2, 0.78], [2.2, 0.98], [3.6, 1.22], [5.0, 1.42], [5.9, 1.5]]);
const ft = monotone([[-2.25, 1.42], [-1.9, 1.55], [-1.2, 1.64], [-0.9, 1.66], [-0.45, 2.02], [0.4, 2.1], [1.1, 2.06], [2.2, 1.86], [3.6, 1.72], [5.0, 1.66], [5.9, 1.6]]);

function fuselage() {
  const zs = [];
  for (let z = -2.25; z <= 5.9 + 1e-6; z += 0.08) zs.push(z);
  const M = 40;
  const pos = [], idx = [];
  for (const z of zs) {
    const w = fw(z), b = fb(z), t = ft(z), cy = (b + t) / 2, hh = (t - b) / 2;
    for (let j = 0; j < M; j++) {
      const a = (j / M) * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a);
      const n = 2.6;
      const x = Math.sign(c) * Math.pow(Math.abs(c), 2 / n) * w;
      const y = cy + Math.sign(s) * Math.pow(Math.abs(s), 2 / n) * hh;
      pos.push(x, y, z);
    }
  }
  for (let i = 0; i < zs.length - 1; i++) for (let j = 0; j < M; j++) {
    const a = i * M + j, b = i * M + ((j + 1) % M), c = (i + 1) * M + j, d = (i + 1) * M + ((j + 1) % M);
    idx.push(a, c, b, b, c, d);
  }
  // caps
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // split by face class into body (vertex-coloured) and glass
  const ng = g.toNonIndexed();
  const p = ng.attributes.position;
  const cols = new Float32Array(p.count * 3);
  const glassIdx = [], bodyIdx = [];
  for (let f = 0; f < p.count / 3; f++) {
    let x = 0, y = 0, z = 0;
    for (let k = 0; k < 3; k++) { x += p.getX(f * 3 + k); y += p.getY(f * 3 + k); z += p.getZ(f * 3 + k); }
    x /= 3; y /= 3; z /= 3;
    const ax = Math.abs(x);
    let glass = false;
    if (z > -0.9 && z < -0.43 && y > 1.68) glass = true; // windshield
    if (z > -0.32 && z < 1.25 && y > 1.5 && y < 1.97 && ax > 0.35 && !(z > 0.42 && z < 0.5)) glass = true; // side windows
    let c = CREAM;
    if (y > 1.06 && y < 1.2 && z > -2.2) c = TEAL;
    else if (y >= 1.2 && y < 1.235 && z > -2.2) c = ORANGE;
    if (z > 4.5 && y > 1.55 && y < 1.62) c = TEAL;
    for (let k = 0; k < 3; k++) { cols[(f * 3 + k) * 3] = c.r; cols[(f * 3 + k) * 3 + 1] = c.g; cols[(f * 3 + k) * 3 + 2] = c.b; }
    (glass ? glassIdx : bodyIdx).push(f * 3, f * 3 + 1, f * 3 + 2);
  }
  ng.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  const body = ng.clone(); body.setIndex(bodyIdx);
  const glass = ng.clone(); glass.setIndex(glassIdx);
  return { body, glass };
}

function airfoil(chord, thick) {
  const s = new THREE.Shape();
  const N = 18;
  const pts = [];
  for (let i = 0; i <= N; i++) {
    const x = 1 - Math.cos((i / N) * Math.PI / 2 * 2) * 0.5 - 0.5;
    const t = 5 * thick * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
    pts.push([x, t]);
  }
  s.moveTo(pts[N][0] * chord, 0);
  for (let i = N; i >= 0; i--) s.lineTo(pts[i][0] * chord, pts[i][1] * chord + 0.02 * chord * Math.sin(pts[i][0] * Math.PI));
  for (let i = 1; i <= N; i++) s.lineTo(pts[i][0] * chord, -pts[i][1] * chord * 0.55);
  return s;
}

function wingGeo(span, chord, thick) {
  const g = new THREE.ExtrudeGeometry(airfoil(chord, thick), { depth: span, bevelEnabled: false, curveSegments: 4 });
  // shape x = chord (LE at 0) → local +z (back); extrusion → x
  g.rotateY(-Math.PI / 2);
  // now chord runs along -? normalise: after rotateY(-90°), shape x → +z, extrusion z → -x
  g.translate(span / 2, 0, 0);
  return g;
}

export function buildPlane() {
  const root = new THREE.Group();
  root.name = 'plane';
  const body = new THREE.Group(); // pitches about the main gear
  root.add(body);
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.05, envMapIntensity: 0.9 });
  const cream = new THREE.MeshStandardMaterial({ color: CREAM, roughness: 0.42, metalness: 0.05 });
  const glassM = new THREE.MeshPhysicalMaterial({ color: 0x111a20, roughness: 0.05, transparent: true, opacity: 0.78, envMapIntensity: 1.4 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1b1d1f, roughness: 0.6, metalness: 0.3 });
  const tyre = new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.9 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x9a9fa4, roughness: 0.35, metalness: 0.9 });
  const teal = new THREE.MeshStandardMaterial({ color: TEAL, roughness: 0.45 });

  const f = fuselage();
  const fm = new THREE.Mesh(f.body, paint); fm.castShadow = true; fm.receiveShadow = true; body.add(fm);
  const glass = new THREE.Mesh(f.glass, glassM);
  body.add(glass);
  // cabin interior silhouette
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.7, 1.9), new THREE.MeshStandardMaterial({ color: 0x0d0d0d, roughness: 1 }));
  cab.position.set(0, 1.25, 0.35); body.add(cab);

  // wing: high, on the cabin roof, slight dihedral
  for (const sx of [-1, 1]) {
    const w = new THREE.Mesh(wingGeo(5.4, 1.52, 0.14), cream);
    w.position.set(sx * 2.75, 2.1, -0.95);
    w.rotation.z = sx * 0.028;
    w.castShadow = true; w.receiveShadow = true;
    body.add(w);
    // wing tip stripe
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 1.48), teal);
    tip.position.set(sx * 5.47, 2.18 + 0.15, -0.2);
    body.add(tip);
    // strut
    const a = new THREE.Vector3(sx * 0.55, 0.92, -0.15), b = new THREE.Vector3(sx * 2.65, 2.12, -0.32);
    const len = a.distanceTo(b);
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, len, 8), cream);
    st.scale.set(1, 1, 2.2);
    st.position.copy(a).add(b).multiplyScalar(0.5);
    st.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    st.castShadow = true;
    body.add(st);
    // main gear leg + wheel + fairing
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.05, 0.12), metal);
    leg.position.set(sx * 0.82, 0.5, 0.0);
    leg.rotation.z = sx * -0.42;
    body.add(leg);
    const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.15, 18).rotateZ(Math.PI / 2), tyre);
    wh.position.set(sx * 1.24, 0.3, 0.0);
    wh.castShadow = true;
    body.add(wh);
    const pant = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 10), cream);
    pant.scale.set(0.3, 0.5, 1.0);
    pant.position.set(sx * 1.24, 0.36, 0.05);
    pant.castShadow = true;
    body.add(pant);
  }
  // nose gear
  {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.6, 8), metal);
    strut.position.set(0, 0.55, -1.62);
    body.add(strut);
    const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.13, 16).rotateZ(Math.PI / 2), tyre);
    wh.position.set(0, 0.25, -1.62);
    wh.castShadow = true;
    body.add(wh);
    const pant = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 8), cream);
    pant.scale.set(0.28, 0.48, 0.9);
    pant.position.set(0, 0.3, -1.58);
    body.add(pant);
  }
  // tailplane + fin
  {
    const hs = new THREE.Mesh(wingGeo(3.5, 0.95, 0.1), cream);
    hs.position.set(0, 1.55, 4.85);
    hs.castShadow = true;
    body.add(hs);
    const finS = new THREE.Shape();
    finS.moveTo(0, 0); finS.lineTo(1.45, 0); finS.lineTo(1.5, 1.2); finS.lineTo(0.95, 1.22); finS.closePath();
    const fin = new THREE.Mesh(new THREE.ExtrudeGeometry(finS, { depth: 0.07, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 }), cream);
    fin.rotation.y = -Math.PI / 2;
    fin.position.set(0.035, 1.66, 4.35);
    fin.castShadow = true;
    body.add(fin);
    const finStripe = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.62), teal);
    finStripe.position.set(0, 2.62, 5.57);
    body.add(finStripe);
  }
  // spinner + propeller
  const prop = new THREE.Group();
  prop.position.set(0, 1.18, -2.3);
  body.add(prop);
  {
    const sp = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.42, 18), cream);
    sp.rotation.x = -Math.PI / 2;
    sp.position.z = -0.12;
    prop.add(sp);
    const blades = new THREE.Group();
    for (const sy of [-1, 1]) {
      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.92, 0.025), dark);
      bl.position.y = sy * 0.5;
      bl.rotation.y = sy * 0.32;
      bl.castShadow = true;
      blades.add(bl);
      const tipc = new THREE.Mesh(new THREE.BoxGeometry(0.121, 0.08, 0.027), new THREE.MeshStandardMaterial({ color: 0xe0c040 }));
      tipc.position.y = sy * 0.92;
      tipc.rotation.y = sy * 0.32;
      blades.add(tipc);
    }
    prop.add(blades);
    prop.userData.blades = blades;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.98, 40), new THREE.MeshBasicMaterial({ color: 0x222222, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    disc.position.z = 0.01;
    prop.add(disc);
    prop.userData.disc = disc;
  }
  // exhaust stub
  const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.2, 8), metal);
  ex.rotation.x = Math.PI / 2;
  ex.position.set(0.25, 0.84, -1.6);
  body.add(ex);

  // Short Approach: the cockpit, seen only from the left seat. A panel, a glareshield, the
  // two yokes and a few round instruments; the fuselage is drawn from inside as well.
  const cockpit = new THREE.Group();
  cockpit.visible = false;
  {
    const panelM = new THREE.MeshStandardMaterial({ color: 0x24272a, roughness: 0.85 });
    const shieldM = new THREE.MeshStandardMaterial({ color: 0x101214, roughness: 1 });
    const faceM = new THREE.MeshStandardMaterial({ color: 0x0c0d0e, roughness: 0.5 });
    const ringM = new THREE.MeshStandardMaterial({ color: 0xb9bcbf, roughness: 0.4, metalness: 0.6 });
    const needleM = new THREE.MeshBasicMaterial({ color: 0xf2efe6 });
    const panel = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.44, 0.06), panelM);
    panel.position.set(0, 1.3, -0.86); panel.rotation.x = -0.12; cockpit.add(panel);
    const shield = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.05, 0.26), shieldM);
    shield.position.set(0, 1.54, -0.84); cockpit.add(shield);
    for (let k = 0; k < 6; k++) {
      const g = new THREE.Group();
      g.position.set(-0.46 + (k % 3) * 0.15, 1.39 - Math.floor(k / 3) * 0.15, -0.82);
      g.rotation.x = -0.12;
      const face = new THREE.Mesh(new THREE.CircleGeometry(0.058, 20), faceM); face.position.z = 0.032; g.add(face);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.008, 6, 24), ringM); ring.position.z = 0.034; g.add(ring);
      const needle = new THREE.Mesh(new THREE.PlaneGeometry(0.006, 0.048), needleM); needle.position.set(0, 0, 0.036); needle.geometry.translate(0, 0.022, 0);
      needle.rotation.z = -0.6 + k * 0.7; g.add(needle);
      cockpit.add(g);
    }
    for (const sx of [-0.28, 0.28]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.22, 8), dark);
      col.rotation.x = Math.PI / 2; col.position.set(sx, 1.3, -0.72); cockpit.add(col);
      const yoke = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.016, 6, 18, Math.PI), dark);
      yoke.rotation.z = Math.PI; yoke.position.set(sx, 1.34, -0.61); cockpit.add(yoke);
    }
    const floor = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.04, 1.6), shieldM);
    floor.position.set(0, 0.95, 0.1); cockpit.add(floor);
    // the cabin frame: windscreen posts, centre post, roof, door frames and sills
    const frameM = new THREE.MeshStandardMaterial({ color: 0x3a3631, roughness: 0.9 });
    const bar = (w, h, d, x, y, z, rx = 0, rz = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), frameM); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); cockpit.add(m); };
    for (const sx of [-1, 1]) {
      bar(0.06, 0.62, 0.06, sx * 0.55, 1.86, -0.7, 0.55, sx * 0.08); // windscreen post
      bar(0.06, 0.5, 0.06, sx * 0.62, 1.78, 0.45); // door post
      bar(0.06, 0.06, 1.2, sx * 0.6, 2.05, -0.12); // roof rail
      bar(0.05, 0.42, 1.25, sx * 0.62, 1.3, -0.12); // door panel below the window
    }
    bar(0.03, 0.5, 0.04, 0, 1.84, -0.72, 0.55); // centre strip
    bar(1.24, 0.04, 1.3, 0, 2.08, -0.1); // headliner
    bar(1.22, 0.08, 0.1, 0, 2.04, -0.62); // header above the windscreen
  }
  body.add(cockpit);

  root.traverse((o) => { if (o.isMesh) o.receiveShadow = true; });
  void mergeGeometries;
  return {
    root,
    body,
    prop,
    cockpit,
    /** From the left seat: draw the cabin from inside, clear the glass, show the panel. */
    setCockpit(on) {
      cockpit.visible = on;
      cab.visible = !on;
      fm.visible = !on; // the outer skin is not drawn from inside; the cabin frame stands in for it
      glass.visible = !on;
      prop.userData.cockpit = on;
    },
    setProp(rpm, dt) {
      const blades = prop.userData.blades;
      blades.rotation.z += (rpm / 60) * Math.PI * 2 * dt;
      const blur = Math.min(1, Math.max(0, (rpm - 500) / 900));
      prop.userData.disc.material.opacity = blur * 0.32;
      prop.userData.disc.visible = !prop.userData.cockpit; // from the seat the blur would read as a grey dome
      blades.visible = blur < 0.85;
    },
  };
}

// Door position for boarding (left side, local)
// Left-seat eye point, mesh frame (Short Approach)
export const PLANE_EYE = new THREE.Vector3(-0.27, 1.74, -0.12);
export const PLANE_DOOR = new THREE.Vector3(-0.9, 0, 0.2);
// Takeoff numbers (fictional, tuned for feel)
export const PLANE = { vRotate: 25, vLift: 27.5, maxThrust: 2.7 };
