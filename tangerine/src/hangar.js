// The hangar: one steel room with its door open to the afternoon sun, the
// apron, the runway strip, a windsock. Local frame: x across the door,
// -z out through the door, origin at the door centre on the floor.
import * as THREE from 'three';
import { HANGAR, hangarWorld } from './world.js';
import { mulberry32 } from './noise.js';
import { mergeGeometries } from './geom.js';

function corrugationNormalMap() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 4;
  const g = c.getContext('2d');
  const img = g.createImageData(64, 4);
  for (let x = 0; x < 64; x++) {
    const a = (x / 64) * Math.PI * 2 * 4;
    const nx = Math.cos(a) * 0.55;
    const nz = Math.sqrt(1 - nx * nx);
    for (let y = 0; y < 4; y++) {
      const i = (y * 64 + x) * 4;
      img.data[i] = (nx * 0.5 + 0.5) * 255; img.data[i + 1] = 128; img.data[i + 2] = nz * 255; img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

function weatheredTexture(base, w = 256, h = 256, seed = 1, streaks = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);
  const r = mulberry32(seed);
  for (let k = 0; k < 900; k++) {
    g.fillStyle = `rgba(${r() < 0.5 ? '60,45,30' : '255,250,240'},${r() * 0.05})`;
    const s = 2 + r() * 20;
    g.fillRect(r() * w, r() * h, s, s);
  }
  if (streaks) for (let k = 0; k < 80; k++) {
    g.fillStyle = `rgba(90,60,35,${0.03 + r() * 0.06})`;
    const x = r() * w;
    g.fillRect(x, r() * h * 0.3, 1 + r() * 3, h * (0.3 + r() * 0.7));
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function apronTexture() {
  const W = 1024, H = 1024; // maps u ∈ [-20, 52] (72 m) × v ∈ [-36, 36] (72 m)
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const r = mulberry32(5);
  g.fillStyle = '#bdb6aa';
  g.fillRect(0, 0, W, H);
  for (let k = 0; k < 2500; k++) {
    g.fillStyle = `rgba(${r() < 0.6 ? '90,80,70' : '240,236,228'},${r() * 0.06})`;
    const s = 2 + r() * 30;
    g.beginPath(); g.arc(r() * W, r() * H, s, 0, 6.28); g.fill();
  }
  const px = (u) => ((u + 20) / 72) * W; // u → x pixel (u is "out")
  const py = (v) => ((v + 36) / 72) * H;
  // slab joints every 6 m
  g.strokeStyle = 'rgba(70,62,55,0.45)';
  g.lineWidth = 1.4;
  for (let u = -18; u <= 52; u += 6) { g.beginPath(); g.moveTo(px(u), 0); g.lineTo(px(u), H); g.stroke(); }
  for (let v = -36; v <= 36; v += 6) { g.beginPath(); g.moveTo(0, py(v)); g.lineTo(W, py(v)); g.stroke(); }
  // oil stains inside the hangar
  for (let k = 0; k < 14; k++) {
    g.fillStyle = `rgba(40,32,26,${0.08 + r() * 0.12})`;
    g.beginPath(); g.ellipse(px(-4 - r() * 14), py((r() - 0.5) * 12), 6 + r() * 20, 4 + r() * 14, r(), 0, 6.28); g.fill();
  }
  // taxi centreline (yellow) from inside out to the runway
  g.strokeStyle = 'rgba(214,170,40,0.85)';
  g.lineWidth = 5;
  g.beginPath(); g.moveTo(px(-12), py(0)); g.lineTo(px(52), py(0)); g.stroke();
  // taxi lane edges (dashed)
  g.setLineDash([18, 14]);
  g.lineWidth = 3;
  for (const v of [-HANGAR.taxiHalf, HANGAR.taxiHalf]) { g.beginPath(); g.moveTo(px(1), py(v)); g.lineTo(px(52), py(v)); g.stroke(); }
  g.setLineDash([]);
  // parking box for the car, off the taxi lane on the road side
  g.strokeStyle = 'rgba(245,242,235,0.9)';
  g.lineWidth = 4;
  g.strokeRect(px(12), py(14), px(24) - px(12), py(21) - py(14));
  // hangar threshold line
  g.strokeStyle = 'rgba(214,170,40,0.7)';
  g.lineWidth = 6;
  g.beginPath(); g.moveTo(px(0.3), py(-10)); g.lineTo(px(0.3), py(10)); g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function runwayTexture() {
  const W = 256, H = 4096; // v across (18 m) × u along (640 m)
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const r = mulberry32(8);
  g.fillStyle = '#5d5953';
  g.fillRect(0, 0, W, H);
  for (let k = 0; k < 7000; k++) {
    g.fillStyle = `rgba(${r() < 0.5 ? '35,32,30' : '150,140,128'},${r() * 0.08})`;
    const s = 1 + r() * 9;
    g.fillRect(r() * W, r() * H, s, s * (1 + r() * 3));
  }
  // patched cracks
  g.strokeStyle = 'rgba(25,23,22,0.5)';
  for (let k = 0; k < 70; k++) {
    g.lineWidth = 1 + r();
    g.beginPath();
    let x = r() * W, y = r() * H;
    g.moveTo(x, y);
    for (let i = 0; i < 6; i++) { x += (r() - 0.5) * 40; y += (r() - 0.2) * 40; g.lineTo(x, y); }
    g.stroke();
  }
  const py = (u) => (u / 640) * H;
  const px = (v) => ((v + 9) / 18) * W;
  g.fillStyle = 'rgba(232,228,218,0.62)';
  // threshold bars
  for (let k = -3; k <= 3; k++) if (k !== 0) g.fillRect(px(k * 2.2) - 6, py(6), 12, py(24) - py(6));
  // runway number
  g.save();
  g.translate(px(0), py(36));
  g.scale(1, 2.2);
  g.font = 'bold 74px Helvetica, Arial, sans-serif';
  g.textAlign = 'center';
  g.fillText('22', 0, 10);
  g.restore();
  // centreline dashes
  for (let u = 70; u < 620; u += 30) g.fillRect(px(0) - 2.5, py(u), 5, py(u + 15) - py(u));
  // edge lines
  g.fillRect(px(-8.4), 0, 3, H);
  g.fillRect(px(8.4) - 3, 0, 3, H);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function buildHangar(scene, colliders) {
  const root = new THREE.Group();
  root.name = 'hangar';
  root.position.set(HANGAR.doorCenter.x, HANGAR.floorY, HANGAR.doorCenter.z);
  root.rotation.y = HANGAR.heading;
  scene.add(root);
  root.updateMatrixWorld();

  const W = HANGAR.width / 2, DEP = HANGAR.depth, EAVE = HANGAR.eave, RIDGE = HANGAR.ridge;
  const DW = HANGAR.doorWidth / 2, DH = HANGAR.doorHeight;

  const corr = corrugationNormalMap();
  const wallTex = weatheredTexture('#a3a49e', 256, 256, 3);
  const mkWall = () => {
    const n = corr.clone(); n.needsUpdate = true; n.repeat.set(6, 1);
    const m = wallTex.clone(); m.needsUpdate = true; m.repeat.set(1, 1);
    return new THREE.MeshStandardMaterial({ color: 0xc9cac4, map: m, normalMap: n, normalScale: new THREE.Vector2(0.9, 0.9), metalness: 0.45, roughness: 0.58, side: THREE.DoubleSide });
  };
  const steel = new THREE.MeshStandardMaterial({ color: 0x3c4146, roughness: 0.7, metalness: 0.3 });

  const add = (mesh, cast = true) => { mesh.castShadow = cast; mesh.receiveShadow = true; root.add(mesh); return mesh; };

  // walls built from shapes in their own planes
  const gable = (holes) => {
    const s = new THREE.Shape();
    s.moveTo(-W, 0); s.lineTo(W, 0); s.lineTo(W, EAVE); s.lineTo(0, RIDGE); s.lineTo(-W, EAVE); s.closePath();
    for (const h of holes) s.holes.push(h);
    return s;
  };
  // back wall
  {
    const g = new THREE.ShapeGeometry(gable([]));
    remapUV(g, 0.25);
    const m = add(new THREE.Mesh(g, mkWall(1, 1)));
    m.position.z = DEP;
  }
  // front wall with the door opening
  {
    const hole = new THREE.Path();
    hole.moveTo(-DW, 0); hole.lineTo(-DW, DH); hole.lineTo(DW, DH); hole.lineTo(DW, 0); hole.closePath();
    const s = new THREE.Shape();
    s.moveTo(-W, 0); s.lineTo(-DW, 0); s.lineTo(-DW, DH); s.lineTo(DW, DH); s.lineTo(DW, 0); s.lineTo(W, 0);
    s.lineTo(W, EAVE); s.lineTo(0, RIDGE); s.lineTo(-W, EAVE); s.closePath();
    const g = new THREE.ShapeGeometry(s);
    remapUV(g, 0.25);
    add(new THREE.Mesh(g, mkWall(1, 1)));
  }
  // side walls
  for (const sx of [-1, 1]) {
    const g = new THREE.PlaneGeometry(DEP, EAVE);
    remapUV(g, 0.25);
    const m = add(new THREE.Mesh(g, mkWall(1, 1)));
    m.rotation.y = Math.PI / 2;
    m.position.set(sx * W, EAVE / 2, DEP / 2);
  }
  // roof: two slopes; the sun-side slope has skylight gaps
  const roofMat = mkWall(1, 1);
  const slopeLen = Math.hypot(W, RIDGE - EAVE);
  const slopeAng = Math.atan2(RIDGE - EAVE, W);
  const roofPanel = (sx, z0, z1) => {
    const g = new THREE.PlaneGeometry(slopeLen + 0.6, z1 - z0);
    remapUV(g, 0.25);
    const m = new THREE.Mesh(g, roofMat);
    m.rotation.order = 'YXZ';
    m.rotation.x = -Math.PI / 2;
    m.rotation.y = sx > 0 ? -slopeAng : slopeAng;
    m.position.set(sx * W / 2, (EAVE + RIDGE) / 2 + 0.05, (z0 + z1) / 2);
    add(m);
  };
  roofPanel(-1, -0.6, DEP + 0.6);
  // skylights on the +x slope (the sun side)
  const sky = [[4, 6.2], [10.4, 12.6]];
  let zc = -0.6;
  for (const [a, b] of sky) { roofPanel(1, zc, a); zc = b; }
  roofPanel(1, zc, DEP + 0.6);
  // skylight strips: only the lower part of the slope is glazed; the upper part closed
  for (const [a, b] of sky) {
    const upper = new THREE.Mesh(new THREE.PlaneGeometry(slopeLen * 0.45, b - a), roofMat);
    upper.rotation.order = 'YXZ'; upper.rotation.x = -Math.PI / 2; upper.rotation.y = -slopeAng;
    upper.position.set(W * 0.22, RIDGE - (RIDGE - EAVE) * 0.22 + 0.05, (a + b) / 2);
    add(upper);
    const lower = new THREE.Mesh(new THREE.PlaneGeometry(slopeLen * 0.2, b - a), roofMat);
    lower.rotation.order = 'YXZ'; lower.rotation.x = -Math.PI / 2; lower.rotation.y = -slopeAng;
    lower.position.set(W * 0.9, EAVE + (RIDGE - EAVE) * 0.1 + 0.05, (a + b) / 2);
    add(lower);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(slopeLen * 0.36, b - a), new THREE.MeshBasicMaterial({ color: 0xdfe8ea, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }));
    glass.rotation.order = 'YXZ'; glass.rotation.x = -Math.PI / 2; glass.rotation.y = -slopeAng;
    glass.position.set(W * 0.6, EAVE + (RIDGE - EAVE) * 0.4 + 0.06, (a + b) / 2);
    glass.castShadow = false;
    root.add(glass);
  }
  // portal frames (columns + rafters) and purlins
  for (let z = 0.15; z <= DEP; z += 5) {
    for (const sx of [-1, 1]) {
      if (z < 0.5 && false) continue;
      const col = add(new THREE.Mesh(new THREE.BoxGeometry(0.3, EAVE, 0.22), steel));
      col.position.set(sx * (W - 0.18), EAVE / 2, Math.min(z, DEP - 0.15));
      const raf = add(new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.42, 0.16), steel));
      raf.rotation.z = sx > 0 ? -slopeAng : slopeAng;
      raf.position.set(sx * W / 2, (EAVE + RIDGE) / 2 - 0.35, Math.min(z, DEP - 0.15));
    }
  }
  // door header beam
  {
    const b = add(new THREE.Mesh(new THREE.BoxGeometry(DW * 2 + 0.6, 0.5, 0.35), steel));
    b.position.set(0, DH + 0.25, 0.1);
  }
  // door leaves slid open behind the front wall segments
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 2; k++) {
      const leaf = add(new THREE.Mesh(new THREE.PlaneGeometry(5, DH), mkWall(1, 1)));
      leaf.position.set(sx * (W - 2.6), DH / 2, 0.45 + k * 0.35);
    }
  }
  // floor (darker oil-stained concrete is in the apron slab texture) — props
  const propMat = new THREE.MeshStandardMaterial({ color: 0x6a5a48, roughness: 0.85 });
  const red = new THREE.MeshStandardMaterial({ color: 0x8e2a20, roughness: 0.5, metalness: 0.2 });
  const blue = new THREE.MeshStandardMaterial({ color: 0x2c4a6a, roughness: 0.55, metalness: 0.3 });
  const drumG = new THREE.CylinderGeometry(0.29, 0.29, 0.88, 18);
  const props = [];
  // workbench along the back wall
  {
    const top = add(new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.08, 0.8), propMat));
    top.position.set(-6, 0.92, DEP - 0.6);
    for (const dx of [-2, 2]) for (const dz of [-0.35, 0.35]) {
      const leg = add(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.9, 0.07), steel));
      leg.position.set(-6 + dx, 0.45, DEP - 0.6 + dz);
    }
    const board = add(new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.2, 0.04), propMat));
    board.position.set(-6, 1.9, DEP - 0.08);
    props.push([-6, DEP - 0.6, 2.2, 0.5]);
    const chest = add(new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.1, 0.5), red));
    chest.position.set(-2.6, 0.55, DEP - 0.5);
    props.push([-2.6, DEP - 0.5, 0.5, 0.3]);
  }
  // drums
  for (const [x, z, m] of [[11.6, 16.5, blue], [12.3, 17.1, blue], [11.9, 17.9, red], [12.6, 18.6, blue]]) {
    const d = add(new THREE.Mesh(drumG, m));
    d.position.set(x, 0.44, z);
  }
  props.push([12.1, 17.6, 1.0, 1.4]);
  // shelving on the left wall
  {
    for (let k = 0; k < 3; k++) {
      const sh = add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 3.4), steel));
      sh.position.set(-W + 0.5, 0.5 + k * 0.7, 9);
      for (let b = 0; b < 4; b++) {
        const bx = add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3 + (b % 2) * 0.12, 0.5), propMat));
        bx.position.set(-W + 0.5, 0.7 + k * 0.7, 7.6 + b * 0.85);
      }
    }
    props.push([-W + 0.5, 9, 0.3, 1.8]);
  }
  // wheel chocks + a tow bar near the plane, small honest details
  {
    const ladder = new THREE.Group();
    for (const dx of [-0.25, 0.25]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 3.2, 0.05), steel);
      rail.position.set(dx, 1.6, 0); ladder.add(rail);
    }
    for (let k = 0; k < 9; k++) { const rung = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.03, 0.03), steel); rung.position.set(0, 0.3 + k * 0.33, 0); ladder.add(rung); }
    ladder.position.set(W - 0.5, 0, 6);
    ladder.rotation.z = 0.12;
    ladder.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
    root.add(ladder);
  }

  // colliders: walls (local boxes → world). local x → across (P), local z → -dir
  const box = (lx, lz, halfX, halfZ) => {
    const w = hangarWorld(-lz, lx);
    colliders.addBox(w.x, w.z, HANGAR.across.x, HANGAR.across.z, halfX, halfZ);
  };
  box(0, DEP + 0.15, W + 0.3, 0.25); // back wall
  box(-W - 0.15, DEP / 2, 0.25, DEP / 2 + 0.3); // side walls
  box(W + 0.15, DEP / 2, 0.25, DEP / 2 + 0.3);
  box(-(W + DW) / 2, 0, (W - DW) / 2, 0.3); // front wall segments
  box((W + DW) / 2, 0, (W - DW) / 2, 0.3);
  for (const [x, z, hx, hz] of props) box(x, z, hx, hz);

  // ---- apron + hangar floor slab, runway strip ----
  const slabRoot = new THREE.Group();
  scene.add(slabRoot);
  {
    const tex = apronTexture();
    const g = new THREE.BoxGeometry(72, 0.6, 72);
    // top face UVs: map u (out) to x pixel, v (across) to y
    const m = new THREE.Mesh(g, [
      new THREE.MeshLambertMaterial({ color: 0x9f988c }),
      new THREE.MeshLambertMaterial({ color: 0x9f988c }),
      new THREE.MeshLambertMaterial({ map: tex }),
      new THREE.MeshLambertMaterial({ color: 0x9f988c }),
      new THREE.MeshLambertMaterial({ color: 0x9f988c }),
      new THREE.MeshLambertMaterial({ color: 0x9f988c }),
    ]);
    // box local: x ↔ across (v), z ↔ out (-u). We want texture x ← u (out), y ← v.
    const uv = g.attributes.uv;
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      if (Math.abs(pos.getY(i) - 0.3) < 1e-4) {
        const lx = pos.getX(i), lz = pos.getZ(i); // lx: v, lz: -u (relative to slab centre)
        const u = -lz + 16, v = lx; // slab centre at u=16
        uv.setXY(i, (u + 20) / 72, 1 - (v + 36) / 72);
      }
    }
    m.position.set(0, -0.3, -16); // centre at u = 16 → local z = -16
    m.receiveShadow = true;
    root.add(m);
  }
  {
    const tex = runwayTexture();
    const L = HANGAR.runwayLength, Wd = HANGAR.runwayHalf * 2;
    const g = new THREE.BoxGeometry(Wd, 0.6, L);
    const uv = g.attributes.uv, pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      if (Math.abs(pos.getY(i) - 0.3) < 1e-4) {
        const lx = pos.getX(i), lz = pos.getZ(i);
        const u = -lz + L / 2; // 0 at the apron end
        uv.setXY(i, (lx + Wd / 2) / Wd, 1 - u / L);
      }
    }
    const m = new THREE.Mesh(g, [
      new THREE.MeshLambertMaterial({ color: 0x55514b }), new THREE.MeshLambertMaterial({ color: 0x55514b }),
      new THREE.MeshLambertMaterial({ map: tex }),
      new THREE.MeshLambertMaterial({ color: 0x55514b }), new THREE.MeshLambertMaterial({ color: 0x55514b }), new THREE.MeshLambertMaterial({ color: 0x55514b }),
    ]);
    m.position.set(0, -0.3 - 0.035, -(HANGAR.apronDepth + L / 2));
    m.receiveShadow = true;
    root.add(m);
    // half-buried white tyres as edge markers
    const tyreG = new THREE.TorusGeometry(0.42, 0.16, 8, 16);
    const tyreM = new THREE.MeshLambertMaterial({ color: 0xe9e5dc });
    const list = [];
    for (let u = HANGAR.apronDepth + 10; u < HANGAR.apronDepth + L; u += 50) for (const sx of [-1, 1]) list.push([sx * (HANGAR.runwayHalf + 1.5), -u]);
    const im = new THREE.InstancedMesh(tyreG, tyreM, list.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2 + 0.0));
    list.forEach(([x, z], i) => { m4.compose(new THREE.Vector3(x, 0.05, z), q, new THREE.Vector3(1, 1, 1)); im.setMatrixAt(i, m4); });
    im.castShadow = true;
    root.add(im);
  }

  // ---- windsock ----
  const sock = new THREE.Group();
  {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 6.5, 8), steel);
    pole.position.y = 3.25;
    pole.castShadow = true;
    sock.add(pole);
    const pivot = new THREE.Group();
    pivot.position.y = 6.3;
    sock.add(pivot);
    const cone = new THREE.CylinderGeometry(0.32, 0.14, 2.4, 14, 5, true);
    cone.rotateZ(Math.PI / 2);
    cone.translate(1.2, 0, 0);
    const colors = [];
    const p = cone.attributes.position;
    const o = new THREE.Color(0xe0601c), w = new THREE.Color(0xf2efe8);
    for (let i = 0; i < p.count; i++) { const band = Math.floor(p.getX(i) / 0.48 + 0.001); const c = band % 2 === 0 ? o : w; colors.push(c.r, c.g, c.b); }
    cone.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const cm = new THREE.Mesh(cone, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    cm.castShadow = true;
    pivot.add(cm);
    sock.userData.pivot = pivot;
    sock.position.set(-30, 0, -40);
    root.add(sock);
    const w2 = hangarWorld(40, -30);
    colliders.add({ type: 'circle', x: w2.x, z: w2.z, r: 0.15, top: HANGAR.floorY + 6.5 });
  }

  // warm bounce light from the sun patch on the floor, used while inside
  const bounce = new THREE.PointLight(0xffd2a0, 0, 26, 1.6);
  bounce.position.set(4, 1.2, 5);
  root.add(bounce);

  root.traverse((o) => { if (o.isMesh && o.castShadow === undefined) o.castShadow = true; });
  void mergeGeometries;

  return {
    root,
    bounce,
    sock,
    update(t, windDir) {
      const pv = sock.userData.pivot;
      pv.rotation.y = windDir + 0.15 * Math.sin(t * 0.7) + 0.05 * Math.sin(t * 2.3);
      pv.rotation.z = -0.12 - 0.05 * Math.sin(t * 1.3);
    },
  };
}

function remapUV(g, scale) {
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) * scale, p.getY(i) * scale);
  uv.needsUpdate = true;
}
