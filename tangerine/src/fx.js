// Dust where the tyres disturb the ground, tyre tracks, the car's contact shade.
import * as THREE from 'three';
import { radialTexture } from './geom.js';
import { SUN_DIR } from './world.js';

const MAX = 1400;

export class Dust {
  constructor(scene) {
    this.pos = new Float32Array(MAX * 3);
    this.vel = new Float32Array(MAX * 3);
    this.age = new Float32Array(MAX);
    this.life = new Float32Array(MAX);
    this.size0 = new Float32Array(MAX);
    this.attrSize = new Float32Array(MAX);
    this.attrAlpha = new Float32Array(MAX);
    this.attrCol = new Float32Array(MAX * 3);
    this.alpha0 = new Float32Array(MAX);
    this.next = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.attrSize, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.attrAlpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aCol', new THREE.BufferAttribute(this.attrCol, 3).setUsage(THREE.DynamicDrawUsage));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        tex: { value: radialTexture(64, null, null, [[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,255,255,0.55)'], [1, 'rgba(255,255,255,0)']]) },
        uScale: { value: 600 },
        uFogColor: { value: new THREE.Color() },
        uFogDensity: { value: 0.0001 },
        uSun: { value: new THREE.Vector3(SUN_DIR.x, SUN_DIR.y, SUN_DIR.z) },
      },
      vertexShader: `
        attribute float aSize; attribute float aAlpha; attribute vec3 aCol;
        uniform float uScale; varying float vAlpha; varying vec3 vCol; varying float vDepth;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = min(aSize * uScale / max(0.5, -mv.z), 900.0);
          vAlpha = aAlpha; vCol = aCol; vDepth = -mv.z;
        }`,
      fragmentShader: `
        uniform sampler2D tex; uniform vec3 uFogColor; uniform float uFogDensity;
        varying float vAlpha; varying vec3 vCol; varying float vDepth;
        void main(){
          vec4 t = texture2D(tex, gl_PointCoord);
          float a = t.a * vAlpha;
          if (a < 0.004) discard;
          float f = 1.0 - exp(-uFogDensity * uFogDensity * vDepth * vDepth);
          gl_FragColor = vec4(mix(vCol, uFogColor, f), a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      toneMapped: true,
    });
    this.mat = mat;
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);
    this.wind = new THREE.Vector3(0.9, 0, -0.3); // gentle drift
  }

  emit(x, y, z, vx, vy, vz, size, life, color, alpha) {
    const i = this.next;
    this.next = (this.next + 1) % MAX;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.age[i] = 0; this.life[i] = life; this.size0[i] = size;
    this.attrCol[i * 3] = color.r; this.attrCol[i * 3 + 1] = color.g; this.attrCol[i * 3 + 2] = color.b;
    this.alpha0[i] = alpha;
  }

  clear() {
    this.age.fill(0); this.life.fill(0); this.attrAlpha.fill(0);
    this.points.geometry.attributes.aAlpha.needsUpdate = true;
  }

  update(dt) {
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) { this.attrAlpha[i] = 0; continue; }
      const a = (this.age[i] += dt);
      const t = a / this.life[i];
      if (t >= 1) { this.life[i] = 0; this.attrAlpha[i] = 0; continue; }
      const drag = Math.exp(-dt * 1.6);
      this.vel[i * 3] = this.vel[i * 3] * drag + this.wind.x * dt * 0.8;
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * drag + 0.25 * dt;
      this.vel[i * 3 + 2] = this.vel[i * 3 + 2] * drag + this.wind.z * dt * 0.8;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.attrSize[i] = this.size0[i] * (0.5 + 2.6 * Math.sqrt(t));
      this.attrAlpha[i] = this.alpha0[i] * Math.min(1, t * 8) * (1 - t) * (1 - t);
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.aSize.needsUpdate = true;
    g.attributes.aAlpha.needsUpdate = true;
    g.attributes.aCol.needsUpdate = true;
  }
}

// Ring-buffer tyre tracks for the four wheels
export class Tracks {
  constructor(scene, segments = 420) {
    this.N = segments;
    this.wheels = [];
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <color_pars_vertex>', 'attribute vec4 aRGBA; varying vec4 vRGBA;').replace('#include <color_vertex>', 'vRGBA = aRGBA;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <color_pars_fragment>', 'varying vec4 vRGBA;').replace('#include <color_fragment>', 'diffuseColor *= vRGBA;');
    };
    for (let w = 0; w < 4; w++) {
      const pos = new Float32Array(this.N * 4 * 3);
      const col = new Float32Array(this.N * 4 * 4);
      const idx = [];
      for (let i = 0; i < this.N; i++) { const a = i * 4; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('aRGBA', new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage));
      g.setIndex(idx);
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
      const m = new THREE.Mesh(g, mat);
      m.frustumCulled = false;
      m.renderOrder = 2;
      scene.add(m);
      this.wheels.push({ mesh: m, pos, col, head: 0, last: null, lastA: 0 });
    }
  }
  clear() {
    for (const w of this.wheels) {
      w.pos.fill(0); w.col.fill(0); w.head = 0; w.last = null;
      w.mesh.geometry.attributes.position.needsUpdate = true; w.mesh.geometry.attributes.aRGBA.needsUpdate = true;
    }
  }
  /** add a point for wheel i at contact p with side vector r (unit), strength 0..1 */
  add(i, p, r, nrm, strength, color) {
    const w = this.wheels[i];
    if (strength <= 0.02) { w.last = null; return; }
    const hw = 0.12, off = 0.03;
    const L = [p.x - r.x * hw + nrm.x * off, p.y - r.y * hw + nrm.y * off, p.z - r.z * hw + nrm.z * off];
    const R = [p.x + r.x * hw + nrm.x * off, p.y + r.y * hw + nrm.y * off, p.z + r.z * hw + nrm.z * off];
    if (!w.last) { w.last = { x: p.x, z: p.z, L, R, a: strength }; return; }
    const dx = p.x - w.last.x, dz = p.z - w.last.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < 0.36) return;
    if (d2 > 9) { w.last = { x: p.x, z: p.z, L, R, a: strength }; return; }
    const k = w.head;
    const verts = [w.last.L, w.last.R, L, R];
    const alphas = [w.last.a, w.last.a, strength, strength];
    for (let v = 0; v < 4; v++) {
      w.pos[(k * 4 + v) * 3] = verts[v][0]; w.pos[(k * 4 + v) * 3 + 1] = verts[v][1]; w.pos[(k * 4 + v) * 3 + 2] = verts[v][2];
      w.col[(k * 4 + v) * 4] = color.r; w.col[(k * 4 + v) * 4 + 1] = color.g; w.col[(k * 4 + v) * 4 + 2] = color.b; w.col[(k * 4 + v) * 4 + 3] = alphas[v];
    }
    w.head = (k + 1) % this.N;
    w.last = { x: p.x, z: p.z, L, R, a: strength };
    const g = w.mesh.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.aRGBA.needsUpdate = true;
  }
}

export function contactShade() {
  const tex = radialTexture(128, null, null, [[0, 'rgba(0,0,0,0.85)'], [0.55, 'rgba(0,0,0,0.45)'], [1, 'rgba(0,0,0,0)']]);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 5.4), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -10, opacity: 0.6 }));
  m.renderOrder = 3;
  return m;
}
