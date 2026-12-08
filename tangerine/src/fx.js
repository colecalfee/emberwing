// Dust where the tyres disturb the ground, tyre tracks, the car's contact shade.
import * as THREE from 'three';
import { radialTexture } from './geom.js';
import { SUN_DIR } from './world.js';

const MAX = 2000;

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
    this.hang = new Uint8Array(MAX); // 1 = fine haze that hangs in the air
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
        uSun: { value: new THREE.Vector3(SUN_DIR.x, SUN_DIR.y, SUN_DIR.z).normalize() },
      },
      vertexShader: `
        attribute float aSize; attribute float aAlpha; attribute vec3 aCol;
        uniform float uScale; uniform vec3 uSun; varying float vAlpha; varying vec3 vCol; varying float vDepth;
        void main(){
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vec4 mv = viewMatrix * wp;
          gl_Position = projectionMatrix * mv;
          gl_PointSize = min(aSize * uScale / max(0.5, -mv.z), 900.0);
          // fine dust scatters light forward: brighter when you look toward the sun through it
          float fwd = max(0.0, dot(normalize(wp.xyz - cameraPosition), uSun));
          float glow = pow(fwd, 5.0);
          vAlpha = aAlpha * (1.0 + 0.9 * glow); vCol = aCol * (1.0 + 0.7 * glow); vDepth = -mv.z;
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

  emit(x, y, z, vx, vy, vz, size, life, color, alpha, hang = 0) {
    const i = this.next;
    this.hang[i] = hang;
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
      const h = this.hang[i];
      const drag = Math.exp(-dt * (h ? 0.75 : 1.6));
      this.vel[i * 3] = this.vel[i * 3] * drag + this.wind.x * dt * 0.8;
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * drag + (h ? 0.1 : 0.25) * dt;
      this.vel[i * 3 + 2] = this.vel[i * 3 + 2] * drag + this.wind.z * dt * 0.8;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      if (h) {
        // haze: blooms slowly, holds, then thins away over several seconds
        this.attrSize[i] = this.size0[i] * (0.6 + 2.2 * Math.sqrt(t));
        this.attrAlpha[i] = this.alpha0[i] * Math.min(1, t * 5) * (1 - t * t);
      } else {
        this.attrSize[i] = this.size0[i] * (0.5 + 2.6 * Math.sqrt(t));
        this.attrAlpha[i] = this.alpha0[i] * Math.min(1, t * 8) * (1 - t) * (1 - t);
      }
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.aSize.needsUpdate = true;
    g.attributes.aAlpha.needsUpdate = true;
    g.attributes.aCol.needsUpdate = true;
  }
}

// Heavy grit and small stones thrown by a sliding or spinning tyre: low, fast, dark,
// on a ballistic arc that ends where it lands. Short-lived by design.
const GMAX = 900;
export class Grit {
  constructor(scene) {
    this.pos = new Float32Array(GMAX * 3);
    this.vel = new Float32Array(GMAX * 3);
    this.floor = new Float32Array(GMAX);
    this.life = new Float32Array(GMAX);
    this.age = new Float32Array(GMAX);
    this.size = new Float32Array(GMAX);
    this.alpha = new Float32Array(GMAX);
    this.col = new Float32Array(GMAX * 3);
    this.next = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aCol', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 600 } },
      vertexShader: `
        attribute float aSize; attribute float aAlpha; attribute vec3 aCol;
        uniform float uScale; varying float vAlpha; varying vec3 vCol;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(aSize * uScale / max(0.5, -mv.z), 1.5, 14.0);
          vAlpha = aAlpha; vCol = aCol;
        }`,
      fragmentShader: `
        varying float vAlpha; varying vec3 vCol;
        void main(){
          vec2 c = gl_PointCoord - 0.5;
          float r = dot(c, c);
          if (r > 0.25 || vAlpha < 0.01) discard;
          gl_FragColor = vec4(vCol, vAlpha * smoothstep(0.25, 0.12, r));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
    scene.add(this.points);
  }
  emit(x, y, z, vx, vy, vz, size, floorY, color) {
    const i = this.next;
    this.next = (this.next + 1) % GMAX;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.floor[i] = floorY; this.age[i] = 0; this.life[i] = 1.6; this.size[i] = size;
    const k = 0.11 + Math.random() * 0.12; // well below the dust: these are stones and clods, not powder
    this.col[i * 3] = color.r * k; this.col[i * 3 + 1] = color.g * k; this.col[i * 3 + 2] = color.b * k;
    this.alpha[i] = 0.95;
  }
  clear() { this.life.fill(0); this.alpha.fill(0); this.points.geometry.attributes.aAlpha.needsUpdate = true; }
  update(dt) {
    for (let i = 0; i < GMAX; i++) {
      if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
      this.age[i] += dt;
      const j = i * 3;
      const drag = Math.exp(-dt * 0.35);
      this.vel[j] *= drag; this.vel[j + 2] *= drag;
      this.vel[j + 1] -= 9.81 * dt;
      this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
      if (this.pos[j + 1] < this.floor[i] || this.age[i] > this.life[i]) { this.life[i] = 0; this.alpha[i] = 0; continue; }
      this.alpha[i] = 0.95 * Math.min(1, (this.life[i] - this.age[i]) * 6);
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.aAlpha.needsUpdate = true;
    g.attributes.aCol.needsUpdate = true;
    g.attributes.aSize.needsUpdate = true;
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
