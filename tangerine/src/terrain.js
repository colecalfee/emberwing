// Landscape rendering: terrain tiles, the road ribbon, sky, horizon, scatter.
import * as THREE from 'three';
import {
  heightAt, meshHeightAt, normalAt, route, queryRoute, halfWidthAt, sectionWeightsAt, playaWeight,
  ridgeWeight, basinWeight, SUN_DIR, SURF, SECTION, sectionAt, HANGAR, hangarLocal, inApron, inRunway,
  inHangar, roughRockAt, STATIONS, routePoint,
} from './world.js';
import { makeSimplex, mulberry32, clamp, lerp, smoothstep } from './noise.js';
import { mergeGeometries } from './geom.js';

const nA = makeSimplex(301), nB = makeSimplex(302), nC = makeSimplex(303);

// ---------------------------------------------------------------------------
// Detail texture: R grain, G playa crack network, B pebble speckle (tileable)
function makeDetailTexture() {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const img = g.createImageData(S, S);
  const rnd = mulberry32(77);
  // tileable cosine noise
  const waves = [];
  for (let k = 0; k < 28; k++) {
    const f = 1 + Math.floor(rnd() * (k < 8 ? 6 : 28));
    const a = rnd() * Math.PI * 2;
    waves.push({ fx: Math.round(Math.cos(a) * f), fy: Math.round(Math.sin(a) * f), ph: rnd() * 6.28, amp: 1 / Math.sqrt(f) });
  }
  // voronoi cells for cracks
  const cells = [];
  for (let k = 0; k < 34; k++) cells.push([rnd() * S, rnd() * S]);
  const peb = new Float32Array(S * S);
  for (let k = 0; k < 2600; k++) {
    const px = Math.floor(rnd() * S), py = Math.floor(rnd() * S), r = 1 + rnd() * 1.6, v = 0.4 + rnd() * 0.6;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const d = Math.hypot(dx, dy);
      if (d > r) continue;
      const i = ((py + dy + S) % S) * S + ((px + dx + S) % S);
      peb[i] = Math.max(peb[i], v * (1 - d / (r + 0.5)));
    }
  }
  let amax = 0;
  for (const w of waves) amax += w.amp;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      let n = 0;
      for (const w of waves) n += w.amp * Math.cos(((w.fx * x + w.fy * y) / S) * Math.PI * 2 + w.ph);
      n = n / amax * 0.5 + 0.5;
      const hf = rnd();
      const grain = clamp(n * 0.75 + hf * 0.25, 0, 1);
      // F2-F1 voronoi edge distance with wrap
      let f1 = 1e9, f2 = 1e9;
      for (const [cx, cy] of cells) {
        let dx = Math.abs(x - cx), dy = Math.abs(y - cy);
        dx = Math.min(dx, S - dx); dy = Math.min(dy, S - dy);
        const d = Math.hypot(dx, dy);
        if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
      }
      const edge = f2 - f1;
      const crack = clamp(edge / (2.2 + 1.5 * n), 0, 1);
      const i = (y * S + x) * 4;
      img.data[i] = grain * 255;
      img.data[i + 1] = crack * 255;
      img.data[i + 2] = peb[y * S + x] * 255;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  t.colorSpace = THREE.NoColorSpace;
  t.generateMipmaps = true;
  return t;
}

function groundMaterial(detailTex, opts = {}) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, ...opts });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.tDetail = { value: detailTex };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aMix;\nvarying vec2 vMix;\nvarying vec3 vWPos;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvMix = aMix;\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D tDetail;\nvarying vec2 vMix;\nvarying vec3 vWPos;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 wuv = vWPos.xz;
        vec4 d1 = texture2D(tDetail, wuv * 0.31);
        vec4 d2 = texture2D(tDetail, wuv * 0.043 + 0.37);
        vec4 d3 = texture2D(tDetail, wuv * 0.006 + 0.11);
        float grain = d1.r * 0.45 + d2.r * 0.35 + d3.r * 0.2;
        diffuseColor.rgb *= 0.7 + 0.6 * grain;
        float crackA = texture2D(tDetail, wuv * 0.11).g;
        float crack = smoothstep(0.05, 0.35, crackA);
        diffuseColor.rgb *= mix(1.0, 0.7 + 0.3 * crack, vMix.x);
        float peb = max(d1.b, texture2D(tDetail, wuv * 0.7 + 0.5).b * 0.8);
        diffuseColor.rgb *= 1.0 - peb * 0.5 * vMix.y;
        `,
      );
  };
  return m;
}

// ---------------------------------------------------------------------------
// Colours (sRGB → linear via THREE.Color)
const COL = {
  desert: new THREE.Color(0xb59673),
  desertRed: new THREE.Color(0xa77a58),
  desertLight: new THREE.Color(0xc9ae88),
  playa: new THREE.Color(0xd8ccb8),
  rock: new THREE.Color(0x8e6a52),
  basin: new THREE.Color(0xc3a988),
  hardpack: new THREE.Color(0xc8b79d),
  rough: new THREE.Color(0x9f8a72),
  loose: new THREE.Color(0xdcc39c),
  gravel: new THREE.Color(0xb39d80),
  concrete: new THREE.Color(0xb9b2a6),
};
const _c = new THREE.Color(), _c2 = new THREE.Color();
const _n = { x: 0, y: 1, z: 0 };

function terrainColor(x, z, slopeY, out) {
  const pw = playaWeight(x, z);
  const n1 = nA(x / 260, z / 260), n2 = nB(x / 55, z / 55), n3 = nC(x / 900, z / 900);
  out.copy(COL.desert);
  out.lerp(COL.desertRed, clamp(0.5 + 0.6 * n1 + 0.3 * n3, 0, 1) * 0.7);
  out.lerp(COL.desertLight, clamp(0.5 + 0.7 * n2, 0, 1) * 0.35);
  const rw = ridgeWeight(x, z);
  const steep = 1 - smoothstep(0.82, 0.97, slopeY);
  out.lerp(COL.rock, clamp(steep * 0.9 + rw * 0.25, 0, 0.85));
  out.lerp(COL.basin, basinWeight(x, z) * 0.5);
  out.lerp(COL.playa, pw);
  // a touch of warmth variation at large scale
  out.multiplyScalar(0.94 + 0.1 * n3);
  return out;
}

// ---------------------------------------------------------------------------

export function buildLandscape(scene) {
  const detail = makeDetailTexture();
  const terrainMat = groundMaterial(detail);
  const ribbonMat = groundMaterial(detail, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });

  const group = new THREE.Group();
  group.name = 'landscape';
  scene.add(group);

  // ---- terrain tiles ----
  const TILE = 300;
  const X0 = -4000, X1 = 2300, Z0 = -1900, Z1 = 4600;
  // distance helper to route/runway (coarse)
  const keyPts = [];
  for (let i = 0; i < route.N; i += 25) keyPts.push([route.x[i], route.z[i]]);
  for (let u = 0; u < HANGAR.apronDepth + HANGAR.runwayLength; u += 40) {
    const L = HANGAR.doorCenter, D = HANGAR.dir;
    keyPts.push([L.x + D.x * u, L.z + D.z * u]);
  }
  const distToKey = (x, z) => {
    let b = 1e9;
    for (const p of keyPts) b = Math.min(b, Math.hypot(x - p[0], z - p[1]));
    return b;
  };
  const tiles = [];
  for (let tx = X0; tx < X1; tx += TILE) {
    for (let tz = Z0; tz < Z1; tz += TILE) {
      const cx = tx + TILE / 2, cz = tz + TILE / 2;
      const d = distToKey(cx, cz) - TILE * 0.71;
      const seg = d < 260 ? 72 : d < 800 ? 26 : 10;
      tiles.push(buildTile(tx, tz, TILE, seg, terrainMat));
    }
  }
  for (const t of tiles) group.add(t);

  // ---- horizon ground ring ----
  {
    const cx = -850, cz = 1300;
    const rings = [3600, 5000, 8000, 14000];
    const segs = 96;
    const pos = [], col = [], idx = [], mix = [];
    for (let r = 0; r < rings.length; r++) {
      for (let k = 0; k <= segs; k++) {
        const a = (k / segs) * Math.PI * 2;
        const x = cx + Math.cos(a) * rings[r], z = cz + Math.sin(a) * rings[r];
        const y = r === 0 ? -6 : -2 + 6 * nA(x / 3000, z / 3000);
        pos.push(x, y, z);
        terrainColor(x, z, 1, _c);
        col.push(_c.r, _c.g, _c.b);
        mix.push(0, 0.3);
      }
    }
    for (let r = 0; r < rings.length - 1; r++) for (let k = 0; k < segs; k++) {
      const a = r * (segs + 1) + k, b = a + segs + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('aMix', new THREE.Float32BufferAttribute(mix, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, terrainMat);
    group.add(m);
  }

  // ---- distant mountains ----
  group.add(buildMountains());

  // ---- road ribbon ----
  for (const chunk of buildRibbon(ribbonMat)) group.add(chunk);

  // ---- sky ----
  const sky = buildSky();
  scene.add(sky);

  // ---- scatter ----
  const colliders = new Colliders();
  const scatter = buildScatter(colliders);
  group.add(scatter);

  return { group, sky, colliders, detail, terrainMat };
}

function buildTile(x0, z0, size, seg, mat) {
  const n = seg + 1;
  const step = size / seg;
  // sample heights with a 1-cell border for normals
  const W = n + 2;
  const hs = new Float32Array(W * W);
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    hs[j * W + i] = meshHeightAt(x0 + (i - 1) * step, z0 + (j - 1) * step);
  }
  const vcount = n * n + 4 * n;
  const pos = new Float32Array(vcount * 3), nor = new Float32Array(vcount * 3), col = new Float32Array(vcount * 3), mix = new Float32Array(vcount * 2);
  let v = 0;
  const put = (x, y, z, nx, ny, nz) => {
    pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z;
    nor[v * 3] = nx; nor[v * 3 + 1] = ny; nor[v * 3 + 2] = nz;
    terrainColor(x, z, ny, _c);
    col[v * 3] = _c.r; col[v * 3 + 1] = _c.g; col[v * 3 + 2] = _c.b;
    const pw = playaWeight(x, z);
    mix[v * 2] = pw;
    mix[v * 2 + 1] = (1 - pw) * (0.55 + 0.45 * ridgeWeight(x, z));
    return v++;
  };
  const normals = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const hx = hs[(j + 1) * W + i + 2] - hs[(j + 1) * W + i];
    const hz = hs[(j + 2) * W + i + 1] - hs[j * W + i + 1];
    let nx = -hx, ny = 2 * step, nz = -hz;
    const l = Math.hypot(nx, ny, nz);
    nx /= l; ny /= l; nz /= l;
    normals.push([nx, ny, nz]);
    put(x0 + i * step, hs[(j + 1) * W + i + 1], z0 + j * step, nx, ny, nz);
  }
  const idx = [];
  for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) {
    const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  // skirts
  const skirt = (ids) => {
    const base = v;
    for (const id of ids) {
      const nn = normals[id];
      put(pos[id * 3], pos[id * 3 + 1] - 6, pos[id * 3 + 2], nn[0], nn[1], nn[2]);
    }
    for (let k = 0; k < ids.length - 1; k++) {
      const a = ids[k], b = ids[k + 1], c = base + k, d = base + k + 1;
      idx.push(a, b, c, b, d, c, a, c, b, b, c, d); // both windings: cheap, avoids caring about side
    }
  };
  const top = [], bottom = [], left = [], right = [];
  for (let i = 0; i < n; i++) { top.push(i); bottom.push((n - 1) * n + i); left.push(i * n); right.push(i * n + n - 1); }
  skirt(top); skirt(bottom); skirt(left); skirt(right);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aMix', new THREE.BufferAttribute(mix, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, mat);
  m.receiveShadow = true;
  m.matrixAutoUpdate = false;
  return m;
}

const _w = new Float32Array(7);
function buildRibbon(mat) {
  const chunks = [];
  const ds = 0.6;
  const total = route.length;
  const CH = 150;
  const lat = [-1, -0.82, -0.66, -0.5, -0.36, -0.22, -0.1, 0, 0.1, 0.22, 0.36, 0.5, 0.66, 0.82, 1];
  for (let s0 = 0; s0 < total; s0 += CH) {
    const s1 = Math.min(total, s0 + CH);
    const rows = [];
    for (let s = s0; s <= s1 + 1e-6; s += ds) rows.push(Math.min(s, total));
    const cols = [];
    // columns: road part uses lat * hw, plus shoulder/berm columns out to hw+6
    const pos = [], nor = [], col = [], mix = [], idx = [];
    let nc = 0;
    for (let r = 0; r < rows.length; r++) {
      const s = rows[r];
      const p = routePoint(s);
      const rx = -p.tz, rz = p.tx;
      const hw = halfWidthAt(s);
      sectionWeightsAt(s, _w);
      const ds_ = [];
      for (const l of lat) ds_.push(l * hw);
      const outer = [hw + 0.9, hw + 1.6, hw + 2.2, hw + 2.9, hw + 3.9, hw + 6];
      const offs = [...outer.map((o) => -o).reverse(), ...ds_, ...outer];
      nc = offs.length;
      for (let k = 0; k < offs.length; k++) {
        const d = offs[k];
        const x = p.x + rx * d, z = p.z + rz * d;
        const edge = k === 0 || k === offs.length - 1;
        if (inApron(x, z, 1) || inHangar(x, z, 1)) {
          // let the apron slab take over
          pos.push(x, heightAt(x, z) - 0.25, z);
        } else pos.push(x, heightAt(x, z) + (edge ? 0.0 : 0.03), z);
        normalAt(x, z, _n);
        nor.push(_n.x, _n.y, _n.z);
        // colour: road surface blend → terrain at the outer edge
        const ad = Math.abs(d);
        _c.setRGB(0, 0, 0);
        _c.r += COL.hardpack.r * _w[SURF.hardpack] + COL.rough.r * _w[SURF.rough] + COL.loose.r * _w[SURF.loose] + COL.gravel.r * _w[SURF.gravel];
        _c.g += COL.hardpack.g * _w[SURF.hardpack] + COL.rough.g * _w[SURF.rough] + COL.loose.g * _w[SURF.loose] + COL.gravel.g * _w[SURF.gravel];
        _c.b += COL.hardpack.b * _w[SURF.hardpack] + COL.rough.b * _w[SURF.rough] + COL.loose.b * _w[SURF.loose] + COL.gravel.b * _w[SURF.gravel];
        // wheel tracks: compacted and darker; crown loose gravel lighter
        const track = Math.exp(-(((ad - 0.78) / 0.35) ** 2));
        _c.multiplyScalar(1 - 0.1 * track + 0.05 * Math.exp(-((ad / 0.3) ** 2)));
        // graded spoil on the berms: looser, lighter
        const berm = smoothstep(hw - 0.3, hw + 1.2, ad) * (1 - smoothstep(hw + 2.6, hw + 5.5, ad));
        _c.lerp(COL.loose, berm * 0.35);
        terrainColor(x, z, _n.y, _c2);
        const toTerrain = smoothstep(hw + 1.6, hw + 6, ad);
        _c.lerp(_c2, toTerrain);
        col.push(_c.r, _c.g, _c.b);
        const pw = playaWeight(x, z);
        mix.push(pw * lerp(0.25, 1, toTerrain), lerp(0.25 + 0.6 * _w[SURF.rough] + 0.3 * _w[SURF.gravel], (1 - pw) * 0.6, toTerrain));
      }
    }
    for (let r = 0; r < rows.length - 1; r++) for (let k = 0; k < nc - 1; k++) {
      const a = r * nc + k, b = a + 1, c = a + nc, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('aMix', new THREE.Float32BufferAttribute(mix, 2));
    g.setIndex(idx);
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    chunks.push(m);
  }
  return chunks;
}

function buildMountains() {
  const cx = -850, cz = 1300;
  const segs = 220;
  const pos = [], col = [], idx = [];
  const far = new THREE.Color(0x9aa6b4), near = new THREE.Color(0x9c8a7c), snowless = new THREE.Color(0x8a7f78);
  const rows = 4;
  for (let k = 0; k <= segs; k++) {
    const a = (k / segs) * Math.PI * 2;
    const ridge = 0.5 + 0.5 * nA(Math.cos(a) * 2.2, Math.sin(a) * 2.2);
    const peaks = Math.pow(Math.abs(nB(Math.cos(a) * 7, Math.sin(a) * 7)), 0.8);
    const h = 180 + 620 * ridge * ridge + 260 * peaks * ridge;
    const r0 = 9000 + 1600 * nC(Math.cos(a) * 3, Math.sin(a) * 3);
    for (let r = 0; r < rows; r++) {
      const t = r / (rows - 1);
      const rr = r0 + t * 2200;
      const y = r === 0 ? -40 : r === rows - 1 ? h * 0.55 : h * (r === 1 ? 0.62 : 1.0);
      pos.push(cx + Math.cos(a) * rr, y, cz + Math.sin(a) * rr);
      _c.copy(near).lerp(far, t * 0.6 + 0.2).lerp(snowless, 0.15 * ridge);
      col.push(_c.r, _c.g, _c.b);
    }
  }
  for (let k = 0; k < segs; k++) for (let r = 0; r < rows - 1; r++) {
    const a = k * rows + r, b = (k + 1) * rows + r;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  m.matrixAutoUpdate = false;
  return m;
}

export const SKY = {
  zenith: new THREE.Color(0x4a78b0),
  horizon: new THREE.Color(0xd3dad9),
  haze: new THREE.Color(0xc9cfcc),
};

function buildSky() {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uSun: { value: new THREE.Vector3(SUN_DIR.x, SUN_DIR.y, SUN_DIR.z) },
      uZenith: { value: SKY.zenith },
      uHorizon: { value: SKY.horizon },
      uExposure: { value: 1 },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }`,
    fragmentShader: `
      uniform vec3 uSun; uniform vec3 uZenith; uniform vec3 uHorizon; uniform float uExposure;
      varying vec3 vDir;
      #include <common>
      void main(){
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0);
        vec3 col = mix(uHorizon, uZenith, pow(h, 0.48));
        // warm lift near the horizon on the sun side
        float s = max(dot(d, normalize(uSun)), 0.0);
        col += vec3(1.0, 0.82, 0.6) * pow(s, 6.0) * 0.22 * (1.0 - h);
        col += vec3(1.0, 0.9, 0.75) * pow(s, 60.0) * 0.6;
        col += vec3(1.0, 0.96, 0.9) * smoothstep(0.99955, 0.99975, s) * 40.0;
        if (d.y < 0.0) col = mix(uHorizon, uHorizon * 0.92, clamp(-d.y * 6.0, 0.0, 1.0));
        gl_FragColor = vec4(col * uExposure, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: true,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), mat);
  m.scale.setScalar(16000);
  m.frustumCulled = false;
  m.renderOrder = -10;
  m.name = 'sky';
  return m;
}

// ---------------------------------------------------------------------------
// Static colliders (2D) with a coarse grid
export class Colliders {
  constructor() { this.cell = 24; this.map = new Map(); this.list = []; }
  _key(i, j) { return i * 100003 + j; }
  add(c) {
    this.list.push(c);
    const r = c.type === 'circle' ? c.r : Math.hypot(c.hu, c.hv);
    const i0 = Math.floor((c.x - r) / this.cell), i1 = Math.floor((c.x + r) / this.cell);
    const j0 = Math.floor((c.z - r) / this.cell), j1 = Math.floor((c.z + r) / this.cell);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const k = this._key(i, j);
      let a = this.map.get(k);
      if (!a) this.map.set(k, (a = []));
      a.push(c);
    }
  }
  addBox(x, z, ux, uz, hu, hv, top = 99) {
    this.add({ type: 'box', x, z, ux, uz, vx: -uz, vz: ux, hu, hv, top });
  }
  near(x, z) {
    const i = Math.floor(x / this.cell), j = Math.floor(z / this.cell);
    const out = this._tmp || (this._tmp = []);
    out.length = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const arr = this.map.get(this._key(i + a, j + b));
      if (arr) for (const c of arr) if (!out.includes(c)) out.push(c);
    }
    return out;
  }
}

// ---------------------------------------------------------------------------
// Scatter: rocks, scrub, telegraph poles, route-edge boulders

function rockGeometry(seed, detail = 2) {
  // indexed icosphere (shared vertices → smooth shading), displaced by noise
  const src = new THREE.IcosahedronGeometry(1, detail);
  const p0 = src.attributes.position;
  const map = new Map(), verts = [], idx = [];
  for (let i = 0; i < p0.count; i++) {
    const key = `${p0.getX(i).toFixed(4)},${p0.getY(i).toFixed(4)},${p0.getZ(i).toFixed(4)}`;
    let k = map.get(key);
    if (k === undefined) { k = verts.length / 3; map.set(key, k); verts.push(p0.getX(i), p0.getY(i), p0.getZ(i)); }
    idx.push(k);
  }
  const s = makeSimplex(seed);
  for (let i = 0; i < verts.length; i += 3) {
    const x = verts[i], y = verts[i + 1], z = verts[i + 2];
    let k = 1 + 0.3 * s(x * 1.1 + 3, y * 1.1 + z * 0.7) + 0.12 * s(x * 2.7, z * 2.7 + y) + 0.05 * s(x * 6, y * 6 + z * 3);
    // flattened facets: desert rocks are fractured, not round
    const facet = Math.max(Math.abs(x), Math.abs(y) * 1.2, Math.abs(z));
    k *= 0.82 + 0.18 * facet;
    verts[i] = x * k; verts[i + 1] = Math.max(y * k * 0.7, -0.45); verts[i + 2] = z * k;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // subtle vertex colour: darker varnish on top, dustier underneath
  const col = [];
  for (let i = 0; i < verts.length; i += 3) {
    const t = clamp(verts[i + 1] * 0.8 + 0.5, 0, 1);
    const n = 0.5 + 0.5 * s(verts[i] * 4, verts[i + 2] * 4);
    col.push(lerp(1.08, 0.82, t) * (0.9 + 0.2 * n), lerp(1.04, 0.8, t) * (0.9 + 0.2 * n), lerp(0.98, 0.78, t) * (0.9 + 0.2 * n));
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

// Instances grouped into 400 m cells so camera and shadow frustum culling work.
function addChunked(group, matrices, geo, mat, cast) {
  const cells = new Map();
  const p = new THREE.Vector3();
  for (const m of matrices) {
    p.setFromMatrixPosition(m);
    const key = Math.floor(p.x / 400) + ',' + Math.floor(p.z / 400);
    let a = cells.get(key);
    if (!a) cells.set(key, (a = []));
    a.push(m);
  }
  for (const list of cells.values()) {
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((m, i) => im.setMatrixAt(i, m));
    im.castShadow = cast;
    im.receiveShadow = true;
    im.computeBoundingSphere();
    group.add(im);
  }
}

function buildScatter(colliders) {
  const group = new THREE.Group();
  group.name = 'scatter';
  const rnd = mulberry32(99);
  const rockMat = new THREE.MeshLambertMaterial({ color: 0x8c7462, vertexColors: true });
  const rockMatDark = new THREE.MeshLambertMaterial({ color: 0x6c5a4d, vertexColors: true });
  const bushMat = new THREE.MeshLambertMaterial({ color: 0x5d5e3c });
  const bushMat2 = new THREE.MeshLambertMaterial({ color: 0x77724a });
  const rockGeos = [rockGeometry(5), rockGeometry(9), rockGeometry(13)];
  const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3(), eu = new THREE.Euler();

  const rocks = [[], [], []];
  const addRock = (x, z, size, collide, flat = 0.75) => {
    const h = heightAt(x, z);
    const v = Math.floor(rnd() * 3);
    eu.set(rnd() * 0.4, rnd() * 6.28, rnd() * 0.4);
    qq.setFromEuler(eu);
    sc.set(size * (0.8 + rnd() * 0.5), size * flat * (0.7 + rnd() * 0.5), size * (0.8 + rnd() * 0.5));
    ps.set(x, h - size * 0.18, z);
    m4.compose(ps, qq, sc);
    rocks[v].push(m4.clone());
    if (collide && size > 0.55) colliders.add({ type: 'circle', x, z, r: size * 0.85, top: h + size * flat });
  };
  const okSpot = (x, z, margin) => {
    const q = queryRoute(x, z);
    if (q.hit && Math.abs(q.d) < halfWidthAt(q.s) + margin) return false;
    if (inApron(x, z, 6) || inRunway(x, z, 8) || inHangar(x, z, 8)) return false;
    return true;
  };

  // along the route: rocks + scrub density by section
  for (let s = 0; s < route.length; s += 2) {
    const sec = sectionAt(s);
    const p = routePoint(s);
    const rx = -p.tz, rz = p.tx;
    const hw = halfWidthAt(s);
    const dens = sec === SECTION.playa ? 0.04 : sec === SECTION.rough ? 0.9 : sec === SECTION.loose ? 0.7 : 0.5;
    if (rnd() < dens) {
      const side = rnd() < 0.5 ? -1 : 1;
      const d = side * (hw + 4.5 + Math.pow(rnd(), 1.6) * 40);
      const x = p.x + rx * d + (rnd() - 0.5) * 3, z = p.z + rz * d + (rnd() - 0.5) * 3;
      if (okSpot(x, z, 4)) addRock(x, z, 0.25 + Math.pow(rnd(), 3) * 1.6, true);
    }
  }
  // visible stones on the rough section road surface (match the physical bumps)
  {
    const cs = 3.2, cd = 2.2;
    for (let i = Math.floor(STATIONS.roughStart / cs) - 4; i < STATIONS.looseStart / cs + 4; i++) {
      for (let j = -3; j <= 3; j++) {
        const b = roughRockAt(i, j);
        if (!b) continue;
        if (Math.abs(b.d) > halfWidthAt(b.s) - 0.3) continue;
        const p = routePoint(b.s);
        const x = p.x - p.tz * b.d, z = p.z + p.tx * b.d;
        const h = heightAt(x, z);
        eu.set(rnd(), rnd() * 6.28, rnd());
        qq.setFromEuler(eu);
        const s = b.size * 0.5;
        sc.set(s, b.amp * 2.2, s * 0.8);
        ps.set(x, h - b.amp * 0.9, z);
        m4.compose(ps, qq, sc);
        rocks[(i + j) & 1].push(m4.clone());
      }
    }
  }
  // boulders lining the outside of the loose bend (placed where the road curves) and the crest cut
  for (let s = STATIONS.looseStart; s < STATIONS.climbStart + 30; s += 5) {
    const p = routePoint(s);
    const q1 = routePoint(s + 8);
    const turn = p.tx * q1.tz - p.tz * q1.tx; // >0 turning right
    if (Math.abs(turn) < 0.04) continue;
    const outside = turn > 0 ? -1 : 1;
    const hw = halfWidthAt(s);
    const d = outside * (hw + 5.5 + rnd() * 2.5);
    const x = p.x - p.tz * d, z = p.z + p.tx * d;
    if (okSpot(x, z, 4.5)) addRock(x, z, 0.8 + rnd() * 1.0, true, 0.8);
  }
  for (let s = STATIONS.crest - 120; s < STATIONS.crest + 60; s += 9) {
    for (const side of [-1, 1]) {
      const p = routePoint(s);
      const hw = halfWidthAt(s);
      const d = side * (hw + 9 + rnd() * 10);
      const x = p.x - p.tz * d, z = p.z + p.tx * d;
      if (okSpot(x, z, 6)) addRock(x, z, 0.8 + rnd() * 1.6, true, 0.85);
    }
  }
  // the start: a small outcrop behind the parked car
  const st0 = routePoint(0);
  for (let k = 0; k < 14; k++) {
    const a = rnd() * 6.28, r = rnd() * 14;
    // Short Approach: placed behind the new start (003 used fixed coordinates at its own start)
    const lx = Math.cos(a) * r * 1.4, lz = -18 + Math.sin(a) * r * 0.5;
    const x = st0.x - st0.tz * lx + st0.tx * lz, z = st0.z + st0.tx * lx + st0.tz * lz;
    addRock(x, z, 0.6 + rnd() * 2.4, true, 0.9);
  }
  // general scatter over the landscape
  for (let k = 0; k < 2600; k++) {
    const x = -2600 + rnd() * 3400, z = -900 + rnd() * 4400;
    if (playaWeight(x, z) > 0.3) continue;
    if (!okSpot(x, z, 6)) continue;
    addRock(x, z, 0.3 + Math.pow(rnd(), 4) * 2.4, Math.hypot(x + 850, z - 1300) < 2600);
  }
  rocks.forEach((list, v) => addChunked(group, list, rockGeos[v], v === 2 ? rockMatDark : rockMat, true));

  // scrub
  const bushGeo = (() => {
    const parts = [];
    for (let k = 0; k < 5; k++) {
      const g = new THREE.IcosahedronGeometry(0.5, 0);
      g.scale(1, 0.75, 1);
      g.translate(Math.cos(k * 1.9) * 0.35, 0.25 + (k % 2) * 0.12, Math.sin(k * 1.9) * 0.35);
      parts.push(g);
    }
    return mergeGeometries(parts);
  })();
  const bushes = [[], []];
  for (let k = 0; k < 5200; k++) {
    let x, z;
    if (k < 3600) {
      const s = rnd() * route.length;
      const p = routePoint(s);
      const d = (rnd() < 0.5 ? -1 : 1) * (halfWidthAt(s) + 5 + Math.pow(rnd(), 1.4) * 140);
      x = p.x - p.tz * d; z = p.z + p.tx * d;
    } else {
      x = HANGAR.center.x + (rnd() - 0.5) * 900; z = HANGAR.center.z + (rnd() - 0.5) * 900;
    }
    if (playaWeight(x, z) > 0.15) continue;
    if (!okSpot(x, z, 4.5)) continue;
    const h = heightAt(x, z);
    const s = 0.35 + rnd() * 0.9;
    eu.set(0, rnd() * 6.28, 0);
    qq.setFromEuler(eu);
    sc.set(s, s * (0.7 + rnd() * 0.5), s);
    ps.set(x, h - 0.05, z);
    m4.compose(ps, qq, sc);
    bushes[k & 1].push(m4.clone());
  }
  bushes.forEach((list, v) => addChunked(group, list, bushGeo, v ? bushMat2 : bushMat, true));

  // telegraph poles along the playa road (scale + a line to read the route)
  {
    const poleMat = new THREE.MeshLambertMaterial({ color: 0x5b4636 });
    const poleGeo = mergeGeometries([
      new THREE.CylinderGeometry(0.11, 0.15, 7.5, 6).translate(0, 3.75, 0),
      new THREE.BoxGeometry(1.8, 0.12, 0.12).translate(0, 7.0, 0),
    ]);
    const tops = [];
    const mats = [];
    for (let s = 60; s < Math.min(STATIONS.roughStart + 160, STATIONS.crest - 20); s += 58) { // Short Approach: stop at the crest
      const p = routePoint(s);
      const d = -(halfWidthAt(s) + 11);
      const x = p.x - p.tz * d, z = p.z + p.tx * d;
      const h = heightAt(x, z);
      const lean = (rnd() - 0.5) * 0.05;
      eu.set(lean, Math.atan2(p.tx, p.tz), (rnd() - 0.5) * 0.04);
      qq.setFromEuler(eu);
      ps.set(x, h - 0.3, z);
      sc.set(1, 1, 1);
      m4.compose(ps, qq, sc);
      mats.push(m4.clone());
      const rxv = Math.cos(Math.atan2(p.tx, p.tz)), rzv = -Math.sin(Math.atan2(p.tx, p.tz));
      tops.push([[x - rxv * 0.8, h + 6.75, z - rzv * 0.8], [x + rxv * 0.8, h + 6.75, z + rzv * 0.8]]);
      colliders.add({ type: 'circle', x, z, r: 0.2, top: h + 7.5 });
    }
    const im = new THREE.InstancedMesh(poleGeo, poleMat, mats.length);
    mats.forEach((m, i) => im.setMatrixAt(i, m));
    im.castShadow = true;
    im.computeBoundingSphere();
    group.add(im);
    // sagging wires
    const pts = [];
    for (let k = 0; k < tops.length - 1; k++) {
      for (let w = 0; w < 2; w++) {
        const a = tops[k][w], b = tops[k + 1][w];
        const N = 8;
        for (let i = 0; i < N; i++) {
          const t0 = i / N, t1 = (i + 1) / N;
          const sag = (t) => -1.1 * 4 * t * (1 - t);
          pts.push(lerp(a[0], b[0], t0), lerp(a[1], b[1], t0) + sag(t0), lerp(a[2], b[2], t0));
          pts.push(lerp(a[0], b[0], t1), lerp(a[1], b[1], t1) + sag(t1), lerp(a[2], b[2], t1));
        }
      }
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x2a2622, transparent: true, opacity: 0.7 }));
    group.add(lines);
  }

  return group;
}
