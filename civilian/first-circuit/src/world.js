// First Circuit world: a Cartersville-inspired field at dawn in north-Georgia
// Piedmont. Scale and weather are carried by the scene (sky, haze, terrain,
// trees, river, smoke, mist, windsocks, PAPI) rather than by HUD.

import * as THREE from '../../../vendor/three.module.js';
import {
  terrainHeight, RUNWAY, RWY_DIR, RWY_RIGHT, rwyPoint, rwyCoords, riverAlong, riverWaterY,
  PAPI_POS, WINDSOCK_POS, WINDSOCK_HEIGHT, SMOKE_POS, papi,
} from './scenario.js';

// ---------- sun & palette ----------
const SUN_AZ = 117 * Math.PI / 180, SUN_EL = 3.2 * Math.PI / 180; // December sunrise, east-south-east
export const SUN_DIR = new THREE.Vector3(Math.sin(SUN_AZ) * Math.cos(SUN_EL), Math.sin(SUN_EL), -Math.cos(SUN_AZ) * Math.cos(SUN_EL)).normalize();
const FOG_COLOR = new THREE.Color(0x9c95a6);
const FOG_SUN = new THREE.Color(0xf0b47e);

// ---------- global fog: sun-tinted and thinner with height ----------
const glv = (v) => `vec3(${v.x.toFixed(4)}, ${v.y.toFixed(4)}, ${v.z.toFixed(4)})`;
const lin = (c) => { const k = c.clone(); return `vec3(${k.r.toFixed(4)}, ${k.g.toFixed(4)}, ${k.b.toFixed(4)})`; };
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth;\n varying vec3 vFogWorld;\n#endif';
THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG
 vFogDepth = - mvPosition.z;
 vec4 fogWp = vec4( transformed, 1.0 );
 #ifdef USE_INSTANCING
  fogWp = instanceMatrix * fogWp;
 #endif
 vFogWorld = ( modelMatrix * fogWp ).xyz;
#endif`;
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
 uniform vec3 fogColor;
 varying float vFogDepth;
 varying vec3 vFogWorld;
 uniform float fogDensity;
 const vec3 FOG_SUN_DIR = ${glv(SUN_DIR)};
 const vec3 FOG_SUN_COLOR = ${lin(FOG_SUN)};
#endif`;
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
 vec3 fogRay = vFogWorld - cameraPosition;
 float fogDist = length( fogRay );
 vec3 fogDir = fogRay / max( fogDist, 0.001 );
 float fogH = max( 0.0, ( vFogWorld.y + cameraPosition.y ) * 0.5 + 15.0 );
 float fogDens = fogDensity * ( 0.62 + 0.75 * exp( - fogH / 220.0 ) );
 float fogFactor = 1.0 - exp( - fogDens * fogDens * fogDist * fogDist );
 float fogSun = pow( max( dot( fogDir, FOG_SUN_DIR ), 0.0 ), 4.0 );
 vec3 fogC = mix( fogColor, FOG_SUN_COLOR, fogSun * 0.8 );
 gl_FragColor.rgb = mix( gl_FragColor.rgb, fogC, fogFactor );
#endif`;

// ---------- deterministic noise ----------
function hash2(i, j) { let h = (i * 374761393 + j * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
function vnoise(x, z) {
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j;
  const u = fx * fx * (3 - 2 * fx), w = fz * fz * (3 - 2 * fz);
  const a = hash2(i, j), b = hash2(i + 1, j), c = hash2(i, j + 1), d = hash2(i + 1, j + 1);
  return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w;
}
const fbm = (x, z) => vnoise(x, z) * 0.55 + vnoise(x * 2.1 + 7, z * 2.1 - 3) * 0.3 + vnoise(x * 4.3 - 2, z * 4.3 + 9) * 0.15;
let seed = 1;
const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

// ---------- land cover ----------
// Types: 0 grass(airport) 1 pasture 2 winter wheat 3 red clay 4 stubble 5 pine 6 hardwood 7 hedgerow 8 road 9 riverbank
const LC = [0x8a8b5c, 0x7a764a, 0x56702f, 0x8e4f35, 0x9b8a5e, 0x243421, 0x403e44, 0x37392c, 0x5b5852, 0x33402f].map((h) => new THREE.Color(h));
const ROT = -22 * Math.PI / 180, CR = Math.cos(ROT), SR = Math.sin(ROT);
const ROADS = [ // polylines in world x/z
  [[2600, 6000], [2350, 2000], [2150, -1500], [2050, -6000]],                 // highway east of the field
  [[-6000, 900], [-2500, 700], [-600, 600], [2350, 1100], [6000, 1500]],      // county road north of the field
  [[-900, -6000], [-1150, -2500], [-1000, -400], [-600, 600]],                // road west of the final
];
function segDist(px, pz, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t);
}
function roadDist(x, z) { let d = 1e9; for (const r of ROADS) for (let i = 0; i < r.length - 1; i++) d = Math.min(d, segDist(x, z, r[i], r[i + 1])); return d; }

export function landcover(x, z) {
  const { along, lat } = rwyCoords([x, 0, z]);
  if (Math.abs(lat) < 240 && along > -320 && along < 1820) return 0;
  if (Math.abs(lat) < 230 + (-320 - along) * 0.12 && along <= -320 && along > -1150) return along > -380 ? 0 : 1; // approach clearing: open pasture
  const rd = along - riverAlong(lat);
  if (Math.abs(rd) < 85) return 9;
  if (roadDist(x, z) < 6) return 8;
  const rx = x * CR - z * SR, rz = x * SR + z * CR;
  const cw = 250, ch = 340, ci = Math.floor(rx / cw), cj = Math.floor(rz / ch);
  const fx = rx - ci * cw, fz = rz - cj * ch;
  const h = hash2(ci, cj), h2 = hash2(ci + 911, cj - 37);
  const nearField = Math.hypot(x - 130, z + 740) < 1500;
  const isField = h < (nearField ? 0.72 : 0.5);
  if (isField) {
    const inset = 7 + h2 * 8;
    if (fx < inset || fz < inset || fx > cw - inset || fz > ch - inset) return h2 > 0.35 ? 7 : 1;
    return [1, 1, 2, 3, 4, 1, 2][Math.floor(h2 * 7)];
  }
  return fbm(x * 0.004, z * 0.004) > 0.5 ? 6 : 5;
}
function landColor(type, x, z, out) {
  out.copy(LC[type]);
  const n = fbm(x * 0.02, z * 0.02);
  if (type === 3) out.multiplyScalar(0.86 + 0.22 * (0.5 + 0.5 * Math.sin((x * CR - z * SR) * 0.9)) * n);
  else if (type === 0) out.multiplyScalar(0.9 + 0.12 * ((Math.floor(along_(x, z) / 18) & 1)) + 0.1 * n);
  else out.multiplyScalar(0.82 + 0.36 * n);
  return out;
}
const along_ = (x, z) => x * RWY_DIR[0] + z * RWY_DIR[2];

// ---------- textures ----------
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function noiseTexture(size, scale, contrast = 1, mean = 0.5) {
  return canvasTex(size, size, (g, w, h) => {
    const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      // tileable value noise
      const n = tileNoise(x / w, y / h, scale);
      const v = Math.max(0, Math.min(255, mean * 255 + (n - 0.5) * 255 * contrast));
      const i = (y * w + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }, false);
}
function tileNoise(u, v, s) {
  let sum = 0, amp = 0.55, f = s;
  for (let o = 0; o < 4; o++) {
    const x = u * f, y = v * f, i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
    const m = (a) => ((a % f) + f) % f;
    const a = hash2(m(i), m(j) + o * 101), b = hash2(m(i + 1), m(j) + o * 101), c = hash2(m(i), m(j + 1) + o * 101), d = hash2(m(i + 1), m(j + 1) + o * 101);
    const uu = fx * fx * (3 - 2 * fx), vv = fy * fy * (3 - 2 * fy);
    sum += amp * (a + (b - a) * uu + (c - a) * vv + (a - b - c + d) * uu * vv);
    f *= 2; amp *= 0.5;
  }
  return sum / 0.9375;
}

export function createWorld({ renderer }) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(FOG_COLOR, 0.000085);
  scene.background = FOG_COLOR.clone();

  // ---------- sky ----------
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sunDir: { value: SUN_DIR }, time: { value: 0 } },
    vertexShader: '#include <common>\n#include <logdepthbuf_pars_vertex>\nvarying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p;\n#include <logdepthbuf_vertex>\n}',
    fragmentShader: `
      #include <logdepthbuf_pars_fragment>
      uniform vec3 sunDir; uniform float time; varying vec3 vDir;
      float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
      float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
      float fbm(vec2 p){ float s=0.0, a=0.5; for(int i=0;i<5;i++){ s+=a*vn(p); p*=2.03; a*=0.5; } return s; }
      void main(){
        vec3 d = normalize(vDir); float h = d.y;
        vec2 dz = normalize(d.xz + 1e-5), sz = normalize(sunDir.xz);
        float s = dot(dz, sz);                       // -1 away from sun .. 1 toward
        float toward = pow(s*0.5+0.5, 2.4);
        vec3 zenith = vec3(0.028, 0.052, 0.14);
        vec3 upper = vec3(0.10, 0.15, 0.31);
        vec3 horizSun = vec3(1.05, 0.56, 0.26);
        vec3 horizAnti = vec3(0.44, 0.36, 0.46);   // Belt of Venus side
        vec3 shadowBand = vec3(0.26, 0.29, 0.40);  // Earth's shadow
        vec3 horiz = mix(horizAnti, horizSun, toward);
        float anti = pow(max(-s,0.0), 1.5);
        horiz = mix(horiz, shadowBand, anti * (1.0 - smoothstep(0.0, 0.045, h)) * 0.85);
        horiz += vec3(0.20, 0.08, 0.10) * anti * exp(-pow((h-0.085)/0.05, 2.0)) * 0.9;
        vec3 c = mix(horiz, upper, smoothstep(0.0, 0.32, h));
        c = mix(c, zenith, smoothstep(0.25, 0.95, h));
        // sun glow and disc
        float sd = max(dot(d, normalize(sunDir)), 0.0);
        c += vec3(1.0, 0.62, 0.32) * (pow(sd, 6.0) * 0.32 + pow(sd, 60.0) * 0.55);
        c += vec3(1.2, 0.95, 0.7) * smoothstep(0.99955, 0.99985, sd) * 6.0;
        // thin high cloud, lit from below by the low sun
        if (h > 0.0) {
          vec2 uv = d.xz / (h + 0.09) * 1.3 + vec2(time*0.0015, 0.0);
          float n = fbm(uv * vec2(1.0, 3.5) + vec2(4.0, 1.0));
          float cl = smoothstep(0.58, 0.82, n) * smoothstep(0.03, 0.16, h) * (1.0 - smoothstep(0.45, 0.85, h));
          vec3 lit = mix(vec3(0.62, 0.42, 0.52), vec3(1.25, 0.70, 0.42), toward);
          c = mix(c, lit, cl * 0.55);
        }
        // below the horizon: haze matches the fog colour
        vec3 fogc = ${lin(FOG_COLOR)};
        c = mix(c, mix(fogc, ${lin(FOG_SUN)}, pow(toward, 2.0) * 0.6), 1.0 - smoothstep(-0.02, 0.012, h));
        gl_FragColor = vec4(c, 1.0);
        #include <logdepthbuf_fragment>
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(50000, 48, 24), skyMat);
  sky.frustumCulled = false; sky.renderOrder = -10;
  scene.add(sky);

  // environment lighting from the sky
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const envSky = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), skyMat);
  envScene.add(envSky);
  const envRT = pmrem.fromScene(envScene, 0, 0.1, 1000);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.55;

  const hemi = new THREE.HemisphereLight(0x8a93b8, 0x3a2c26, 0.55);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffb27a, 3.1);
  sun.position.copy(SUN_DIR).multiplyScalar(5000);
  scene.add(sun);

  // ---------- terrain ----------
  const TER_R = 22000, SEG = 340;
  const tgeo = new THREE.PlaneGeometry(2, 2, SEG, SEG); tgeo.rotateX(-Math.PI / 2);
  const tp = tgeo.attributes.position, tcol = new Float32Array(tp.count * 3), tmp = new THREE.Color();
  const CX = 130, CZ = -740; // field centre
  const warp = (u) => Math.sign(u) * (0.16 * Math.abs(u) + 0.84 * Math.pow(Math.abs(u), 3)) * TER_R;
  for (let i = 0; i < tp.count; i++) {
    const x = warp(tp.getX(i)) + CX, z = warp(tp.getZ(i)) + CZ;
    const y = terrainHeight(x, z);
    tp.setXYZ(i, x, y, z);
    landColor(landcover(x, z), x, z, tmp);
    tcol[i * 3] = tmp.r; tcol[i * 3 + 1] = tmp.g; tcol[i * 3 + 2] = tmp.b;
  }
  tgeo.setAttribute('color', new THREE.BufferAttribute(tcol, 3));
  tgeo.computeVertexNormals();

  // high-resolution land-cover texture around the field
  const LC_SIZE = 9000, LC_RES = 2048;
  const lcTex = canvasTex(LC_RES, LC_RES, (g, w, h) => {
    const img = g.createImageData(w, h), c = new THREE.Color();
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
      const x = CX + (px / w - 0.5) * LC_SIZE, z = CZ + (py / h - 0.5) * LC_SIZE;
      landColor(landcover(x, z), x, z, c);
      c.convertLinearToSRGB();
      const k = (py * w + px) * 4;
      img.data[k] = c.r * 255; img.data[k + 1] = c.g * 255; img.data[k + 2] = c.b * 255; img.data[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  });
  lcTex.generateMipmaps = true;
  const detailTex = noiseTexture(256, 8, 1.1); detailTex.wrapS = detailTex.wrapT = THREE.RepeatWrapping;
  const terrainMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0 });
  terrainMat.onBeforeCompile = (sh) => {
    sh.uniforms.lcMap = { value: lcTex }; sh.uniforms.detailMap = { value: detailTex };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D lcMap; uniform sampler2D detailMap;`)
      .replace('#include <color_fragment>', `
        vec2 lcUv = (vFogWorld.xz - vec2(${CX.toFixed(1)}, ${CZ.toFixed(1)})) / ${LC_SIZE.toFixed(1)} + 0.5;
        float lcIn = smoothstep(0.0, 0.06, lcUv.x) * smoothstep(1.0, 0.94, lcUv.x) * smoothstep(0.0, 0.06, lcUv.y) * smoothstep(1.0, 0.94, lcUv.y);
        vec3 lcCol = texture2D(lcMap, clamp(lcUv, 0.0, 1.0)).rgb;
        diffuseColor.rgb = mix(vColor, lcCol, lcIn);
        float det = texture2D(detailMap, vFogWorld.xz / 31.0).r * 0.55 + texture2D(detailMap, vFogWorld.xz / 233.0).r * 0.45;
        diffuseColor.rgb *= 0.74 + 0.5 * det;`);
  };
  const terrain = new THREE.Mesh(tgeo, terrainMat);
  scene.add(terrain);

  // distant Appalachian foothills: a ring with a noisy crest, mostly to the north
  {
    const N = 360, geo = new THREE.BufferGeometry(), pos = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const a = i / N * Math.PI * 2, north = Math.max(0, Math.cos(a)) ** 1.4; // a=0 → north
      const r = 30000 + Math.sin(a * 7) * 2500;
      const crest = 60 + north * (420 + fbm(i * 0.09, 3) * 520) + fbm(i * 0.35, 9) * 90;
      const x = CX + Math.sin(a) * r, z = CZ - Math.cos(a) * r;
      pos.push(x, -60, z, x, crest, z);
      if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const ridges = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: 0x3d4157, side: THREE.DoubleSide }));
    scene.add(ridges);
  }

  // ---------- river ----------
  {
    const geo = new THREE.BufferGeometry(), pos = [], idx = [];
    const steps = 260, L = 7000, W = 230;
    for (let i = 0; i <= steps; i++) {
      const lat = -L + (2 * L * i) / steps;
      const a = riverAlong(lat), y = riverWaterY(lat);
      const p1 = rwyPoint(a - W / 2, lat, y), p2 = rwyPoint(a + W / 2, lat, y);
      pos.push(...p1, ...p2);
      if (i < steps) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const water = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x1d262d, roughness: 0.06, metalness: 0.0, envMapIntensity: 1.6 }));
    scene.add(water);
  }

  // ---------- trees ----------
  seed = 7;
  const treeSpots = { pine: [], hard: [] };
  const TREE_R = 3400, STEP = 17;
  for (let x = CX - TREE_R; x < CX + TREE_R; x += STEP) for (let z = CZ - TREE_R - 1400; z < CZ + TREE_R; z += STEP) {
    const jx = x + (rand() - 0.5) * STEP * 0.9, jz = z + (rand() - 0.5) * STEP * 0.9;
    const t = landcover(jx, jz), r = rand();
    if (t === 5 && r < 0.85) treeSpots.pine.push([jx, jz]);
    else if (t === 6 && r < 0.8) (rand() < 0.3 ? treeSpots.pine : treeSpots.hard).push([jx, jz]);
    else if (t === 7 && r < 0.55) (rand() < 0.5 ? treeSpots.pine : treeSpots.hard).push([jx, jz]);
    else if (t === 9 && r < 0.25) treeSpots.hard.push([jx, jz]);
  }
  const m4 = new THREE.Matrix4(), qI = new THREE.Quaternion(), v3 = new THREE.Vector3(), sc3 = new THREE.Vector3();
  function plant(spots, geo, mat, sizeFn, colorFn) {
    const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
    const col = new THREE.Color();
    spots.forEach(([x, z], i) => {
      const s = sizeFn();
      v3.set(x, terrainHeight(x, z) - 0.5, z);
      qI.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * 6.28);
      sc3.set(s[0], s[1], s[2]);
      m4.compose(v3, qI, sc3); mesh.setMatrixAt(i, m4);
      mesh.setColorAt(i, colorFn(col));
    });
    mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    scene.add(mesh); return mesh;
  }
  // pines: trunk + two stacked cones; hardwoods (bare in December): trunk + see-through crown
  // kept light: ~79k trees, so a few dozen triangles each
  const pineGeo = mergeGeometries([
    new THREE.CylinderGeometry(0.035, 0.05, 0.3, 4, 1, true).translate(0, 0.15, 0),
    new THREE.ConeGeometry(1, 0.62, 6, 1, true).translate(0, 0.52, 0),
    new THREE.ConeGeometry(0.72, 0.5, 6, 1, true).translate(0, 0.76, 0),
  ]);
  const trunkGeo = new THREE.CylinderGeometry(0.05, 0.08, 0.6, 4, 1, true).translate(0, 0.3, 0);
  const crownGeo = new THREE.IcosahedronGeometry(1, 0).scale(1, 0.85, 1).translate(0, 1.15, 0);
  const pineBase = new THREE.Color(0x1d2c1e), hardBase = new THREE.Color(0x3f3d47), trunkCol = new THREE.Color(0x2c2522);
  const pineMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const pineSeed = (seed = 11, seed);
  plant(treeSpots.pine, pineGeo, pineMat, () => { const h = 15 + rand() * 12; const r = h * (0.16 + rand() * 0.06); return [r, h, r]; },
    (c) => c.copy(pineBase).multiplyScalar(0.75 + rand() * 0.5).offsetHSL((rand() - 0.5) * 0.03, 0, 0));
  seed = 23;
  const hardSizes = treeSpots.hard.map(() => { const h = 13 + rand() * 9; return [h * (0.33 + rand() * 0.12), h * 0.5, h * (0.33 + rand() * 0.12)]; });
  const hardRot = treeSpots.hard.map(() => rand() * 6.28);
  function plantFixed(geo, mat, colorFn) {
    const mesh = new THREE.InstancedMesh(geo, mat, treeSpots.hard.length), col = new THREE.Color();
    treeSpots.hard.forEach(([x, z], i) => {
      v3.set(x, terrainHeight(x, z) - 0.5, z); qI.setFromAxisAngle(new THREE.Vector3(0, 1, 0), hardRot[i]);
      const s = hardSizes[i]; sc3.set(s[0], s[1], s[2]); m4.compose(v3, qI, sc3); mesh.setMatrixAt(i, m4); mesh.setColorAt(i, colorFn(col, i));
    });
    mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; scene.add(mesh); return mesh;
  }
  plantFixed(trunkGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), (c) => c.copy(trunkCol));
  plantFixed(crownGeo, new THREE.MeshLambertMaterial({ color: 0xffffff, alphaHash: true, opacity: 0.72 }),
    (c, i) => c.copy(hardBase).multiplyScalar(0.72 + hash2(i, 9) * 0.5).offsetHSL((hash2(i, 4) - 0.5) * 0.04, -0.04, 0));
  void pineSeed;

  // ---------- airport surfaces ----------
  const airport = new THREE.Group();
  airport.rotation.y = -RUNWAY.headingDeg * Math.PI / 180; // local -z = runway direction
  scene.add(airport);
  const asphaltTex = noiseTexture(256, 16, 0.45, 0.84); asphaltTex.wrapS = asphaltTex.wrapT = THREE.RepeatWrapping;
  const asphalt = (color, rx, ry) => { const t = asphaltTex.clone(); t.repeat.set(rx, ry); t.needsUpdate = true; return new THREE.MeshStandardMaterial({ color, roughness: 0.9, map: t }); };
  // local coords: x = lateral (right), z = -along
  function slab(w, l, x, along0, along1, mat, y = 0.02) {
    const g = new THREE.PlaneGeometry(w, l); g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, mat); m.position.set(x, y, -(along0 + along1) / 2); airport.add(m); return m;
  }
  slab(RUNWAY.widthM, RUNWAY.lengthM + 60, 0, -30, RUNWAY.lengthM + 30, asphalt(0x6c6c6e, 3, 120), 0.03);
  slab(11, RUNWAY.lengthM - 60, -120, 30, RUNWAY.lengthM - 30, asphalt(0x504e4b, 1, 90), 0.025);
  for (const a of [40, 520, 1000, RUNWAY.lengthM - 40]) { const g = new THREE.PlaneGeometry(105, 11); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, asphalt(0x504e4b, 8, 1)); m.position.set(-67, 0.024, -a); airport.add(m); }
  slab(110, 190, -235, 600, 790, asphalt(0x55534f, 9, 15), 0.024); // apron

  // markings (FAA-style, simplified)
  const paint = new THREE.MeshStandardMaterial({ color: 0xd8d6cf, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const markGeos = [];
  const rect = (cx, along, w, l) => { const g = new THREE.PlaneGeometry(w, l); g.rotateX(-Math.PI / 2); g.translate(cx, 0.06, -along); markGeos.push(g); };
  const halfW = RUNWAY.widthM / 2;
  function endMarkings(dirSign, start, number) {
    const A = (d) => start + dirSign * d;
    for (let i = 0; i < 4; i++) { const off = 3 + i * 3.4; rect(-off, A(6 + 22.5), 1.8, 45); rect(off, A(6 + 22.5), 1.8, 45); }
    digits(number, A(66 + 9), dirSign);
    rect(-9, A(RUNWAY.aimPointM + 22.5), 9, 45); rect(9, A(RUNWAY.aimPointM + 22.5), 9, 45);
    for (const tz of [150, 450]) for (const o of [5.5, 8]) { rect(-o, A(tz + 11), 1.8, 22); rect(o, A(tz + 11), 1.8, 22); }
  }
  // seven-segment-ish digits, 18 m tall, read from the approach end
  function digits(str, alongCentre, dirSign) {
    const glyph = { 1: ['r'], 9: ['t', 'tl', 'tr', 'm', 'r', 'b'] };
    const n = str.length, cw = 7.2;
    [...str].forEach((ch, k) => {
      const cx0 = (k - (n - 1) / 2) * (cw + 3) * dirSign;
      for (const seg of glyph[ch]) {
        const s = dirSign;
        const seg2 = { t: [0, 8.1, 6, 1.8], m: [0, 0, 6, 1.8], b: [0, -8.1, 6, 1.8], tl: [-2.7, 4.2, 1.8, 9], tr: [2.7, 4.2, 1.8, 9], r: [2.7, 0, 1.8, 18] }[seg];
        const cx = ch === '1' ? cx0 : cx0 + seg2[0] * s;
        rect(cx, alongCentre + seg2[1] * s, seg2[2], seg2[3]);
      }
    });
  }
  endMarkings(1, 0, '1');
  endMarkings(-1, RUNWAY.lengthM, '19');
  for (let a = 105; a < RUNWAY.lengthM - 105; a += 61) rect(0, a + 18, 0.9, 36);
  rect(-halfW + 0.6, RUNWAY.lengthM / 2, 0.9, RUNWAY.lengthM); rect(halfW - 0.6, RUNWAY.lengthM / 2, 0.9, RUNWAY.lengthM);
  {
    const merged = mergeGeometries(markGeos);
    airport.add(new THREE.Mesh(merged, paint));
  }

  // buildings: hangars, FBO, T-hangars, a beacon tower
  const metal = new THREE.MeshStandardMaterial({ color: 0xb8b8b2, roughness: 0.5, metalness: 0.3 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x585a5c, roughness: 0.6, metalness: 0.2 });
  const brick = new THREE.MeshStandardMaterial({ color: 0x8a5a48, roughness: 0.9 });
  const box = (w, h, d, x, along, mat, rotY = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, h / 2, -along); m.rotation.y = rotY; airport.add(m); return m; };
  box(34, 9, 30, -310, 640, metal); box(34, 9, 30, -310, 690, darkMetal); box(26, 5, 16, -300, 760, brick);
  for (let i = 0; i < 3; i++) box(14, 4.2, 70, -360 - i * 22, 920, i % 2 ? metal : darkMetal);
  const tower = box(1.4, 16, 1.4, -282, 790, darkMetal);
  box(7, 9, 7, -270, 840, new THREE.MeshStandardMaterial({ color: 0xc9c6bd, roughness: 0.7 })); // fuel
  // parked aircraft for scale (simple silhouettes)
  const white = new THREE.MeshStandardMaterial({ color: 0xe8e6e0, roughness: 0.5 });
  for (let i = 0; i < 5; i++) {
    const g = new THREE.Group();
    const fus = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.3, 7.8), white); fus.position.y = 1.4; g.add(fus);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(11, 0.15, 1.5), white); wing.position.set(0, 2.2, -0.6); g.add(wing);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 1), white); tail.position.set(0, 1.5, 3.4); g.add(tail);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.6, 1.2), white); fin.position.set(0, 2.3, 3.5); g.add(fin);
    g.position.set(-205 + (i % 3) * 14, 0, -(640 + i * 24)); g.rotation.y = Math.PI / 2 + (i % 2) * 0.2;
    airport.add(g);
  }

  // farmsteads scattered in the fields
  seed = 31;
  const houseMat = new THREE.MeshStandardMaterial({ color: 0xd9d4c8, roughness: 0.8 });
  const barnMat = new THREE.MeshStandardMaterial({ color: 0x6e3328, roughness: 0.85 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x3c3b3d, roughness: 0.7, metalness: 0.2 });
  for (let i = 0; i < 70; i++) {
    const x = CX + (rand() - 0.5) * 9000, z = CZ + (rand() - 0.5) * 9000;
    const t = landcover(x, z);
    if (t < 1 || t > 4) continue;
    const g = new THREE.Group(), barn = rand() < 0.45;
    const w = barn ? 12 + rand() * 8 : 9 + rand() * 5, d = barn ? 20 + rand() * 10 : 12 + rand() * 4, h = barn ? 6 + rand() * 3 : 4;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), barn ? barnMat : houseMat); body.position.y = h / 2; g.add(body);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, w * 0.62, h * 0.5, 4, 1), roofMat); roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, d / w); roof.position.y = h + h * 0.25; g.add(roof);
    g.position.set(x, terrainHeight(x, z), z); g.rotation.y = ROT + (rand() < 0.5 ? 0 : Math.PI / 2);
    scene.add(g);
  }
  // the farm with the burn pile left of the final
  {
    const g = new THREE.Group();
    const house = new THREE.Mesh(new THREE.BoxGeometry(10, 4.5, 14), houseMat); house.position.set(-40, 2.25, 20); g.add(house);
    const barn = new THREE.Mesh(new THREE.BoxGeometry(14, 7, 24), barnMat); barn.position.set(-60, 3.5, -10); g.add(barn);
    const pile = new THREE.Mesh(new THREE.ConeGeometry(5, 2.6, 9), new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 1, emissive: 0x401204, emissiveIntensity: 0.6 }));
    pile.position.y = 1.2; g.add(pile);
    g.position.set(SMOKE_POS[0], terrainHeight(SMOKE_POS[0], SMOKE_POS[2]), SMOKE_POS[2]);
    scene.add(g);
  }

  // ---------- lights ----------
  const lightPos = [], lightCol = [], lightSize = [];
  const addLight = (p, hex, size) => { const c = new THREE.Color(hex); lightPos.push(...p); lightCol.push(c.r, c.g, c.b); lightSize.push(size); return lightSize.length - 1; };
  for (let a = 0; a <= RUNWAY.lengthM; a += 60) for (const s of [-1, 1]) addLight(rwyPoint(a, s * (halfW + 1.5), 0.4), 0xfff1d8, 1.3);
  for (let l = -halfW - 3; l <= halfW + 3; l += 3) addLight(rwyPoint(-1.5, l, 0.35), 0x5cff8a, 0.9);
  for (let l = -halfW - 3; l <= halfW + 3; l += 3) addLight(rwyPoint(RUNWAY.lengthM + 1.5, l, 0.35), 0xff3a2a, 0.9);
  for (let a = 30; a < RUNWAY.lengthM; a += 60) addLight(rwyPoint(a, -120 + 7.5, 0.35), 0x3a7bff, 0.55);
  const papiIdx = [];
  for (let i = 0; i < 4; i++) papiIdx.push(addLight(rwyPoint(RUNWAY.aimPointM, -(halfW + 15) - (3 - i) * 9, 0.9), 0xff2a1a, 2.4));
  const beaconIdx = addLight(rwyPoint(790, -282, 16.6), 0xffffff, 3.0);
  addLight(rwyPoint(150, -(halfW + 45) + 0.3, WINDSOCK_HEIGHT + 0.9), 0xffe2b0, 0.8); // lit wind cone
  addLight(rwyPoint(RUNWAY.lengthM - 200, halfW + 40 + 0.3, WINDSOCK_HEIGHT + 0.9), 0xffe2b0, 0.8);
  const reilIdx = [addLight(rwyPoint(-3, -(halfW + 12), 1.2), 0xffffff, 3.2), addLight(rwyPoint(-3, halfW + 12, 1.2), 0xffffff, 3.2)];
  // highway headlights / tail lights, animated
  const carCount = 14, carIdx = [];
  for (let i = 0; i < carCount; i++) carIdx.push(addLight([0, -1000, 0], i % 2 ? 0xffe6c0 : 0xff4030, 1.2));
  const lgeo = new THREE.BufferGeometry();
  lgeo.setAttribute('position', new THREE.Float32BufferAttribute(lightPos, 3));
  lgeo.setAttribute('color', new THREE.Float32BufferAttribute(lightCol, 3));
  lgeo.setAttribute('size', new THREE.Float32BufferAttribute(lightSize, 1));
  const lightMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { pxScale: { value: 600 } },
    vertexShader: `#include <common>
      #include <logdepthbuf_pars_vertex>
      attribute float size; attribute vec3 color; varying vec3 vC; varying float vFade; uniform float pxScale;
      void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); float d = -mv.z; gl_Position = projectionMatrix * mv;
        #include <logdepthbuf_vertex>
        gl_PointSize = clamp(size * pxScale / d, 2.6, 26.0); vC = color; vFade = exp(-d / 14000.0) * clamp(size * pxScale / d / 2.6, 0.7, 1.0); }`,
    fragmentShader: `#include <logdepthbuf_pars_fragment>
      varying vec3 vC; varying float vFade; void main(){
        #include <logdepthbuf_fragment>
        vec2 p = gl_PointCoord - 0.5; float r2 = dot(p,p)*4.0; float a = exp(-r2*5.0) + 0.25*exp(-r2*1.2); if (a < 0.01) discard; gl_FragColor = vec4(vC * a * vFade * 2.2, 1.0); }`,
  });
  const lights = new THREE.Points(lgeo, lightMat); lights.frustumCulled = false; scene.add(lights);
  const roadCar = ROADS[0];

  // ---------- windsocks + segmented circle ----------
  const sockOrange = new THREE.MeshStandardMaterial({ color: 0xff6a1e, roughness: 0.8, side: THREE.DoubleSide, emissive: 0x2a0c00 });
  const sockWhite = new THREE.MeshStandardMaterial({ color: 0xf2efe8, roughness: 0.8, side: THREE.DoubleSide });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x9a9a96, roughness: 0.5, metalness: 0.5 });
  function makeSock(pos, circle) {
    const root = new THREE.Group(); root.position.set(pos[0], terrainHeight(pos[0], pos[2]), pos[2]);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, WINDSOCK_HEIGHT, 8), poleMat); pole.position.y = WINDSOCK_HEIGHT / 2; root.add(pole);
    const pivot = new THREE.Group(); pivot.position.y = WINDSOCK_HEIGHT; root.add(pivot);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.035, 6, 20), poleMat); pivot.add(ring);
    const segs = []; let parent = pivot;
    const n = 5, segL = 3.66 / n;
    for (let i = 0; i < n; i++) {
      const r0 = 0.46 - i * 0.05, r1 = 0.46 - (i + 1) * 0.05;
      const g = new THREE.CylinderGeometry(r1, r0, segL, 14, 1, true); g.rotateX(Math.PI / 2); g.translate(0, 0, segL / 2);
      const seg = new THREE.Group(); seg.add(new THREE.Mesh(g, i % 2 ? sockWhite : sockOrange));
      if (i > 0) seg.position.z = segL;
      parent.add(seg); segs.push(seg); parent = seg;
    }
    if (circle) {
      for (let k = 0; k < 16; k++) {
        const a = k / 16 * Math.PI * 2; const m = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.5, 0.9), sockWhite);
        m.position.set(Math.cos(a) * 15, 0.25, Math.sin(a) * 15); m.rotation.y = -a + Math.PI / 2; root.add(m);
      }
    }
    scene.add(root);
    return { root, pivot, segs, seed: pos[0] };
  }
  const socks = [makeSock(WINDSOCK_POS, true), makeSock(rwyPoint(RUNWAY.lengthM - 200, halfW + 40, 0), false)];
  function updateSock(sk, wind, t) {
    const sp = Math.hypot(wind[0], wind[2]) / 0.514444;
    const e = Math.min(1, sp / 15);
    sk.pivot.rotation.y = Math.atan2(wind[0], wind[2]) + Math.sin(t * 2.3 + sk.seed) * 0.08 * e * (1 - e * 0.4);
    const droop = (1 - Math.pow(e, 0.65)) * 1.38; // radians below horizontal at the root
    sk.segs.forEach((s, i) => {
      const flutter = Math.sin(t * (6 + i * 1.7) + i + sk.seed) * 0.05 * e;
      s.rotation.x = (i === 0 ? droop : droop * 0.12 * (1 + (1 - e))) + flutter;
      s.rotation.y = Math.sin(t * 3.1 + i * 0.9 + sk.seed) * 0.06 * e;
    });
  }

  // ---------- smoke plume ----------
  const SMOKE_N = 320;
  const sGeo = new THREE.BufferGeometry();
  const sPos = new Float32Array(SMOKE_N * 3), sSize = new Float32Array(SMOKE_N), sAlpha = new Float32Array(SMOKE_N), sSeed = new Float32Array(SMOKE_N);
  for (let i = 0; i < SMOKE_N; i++) sSeed[i] = hash2(i, 77);
  sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  sGeo.setAttribute('size', new THREE.BufferAttribute(sSize, 1));
  sGeo.setAttribute('alpha', new THREE.BufferAttribute(sAlpha, 1));
  sGeo.setAttribute('seed', new THREE.BufferAttribute(sSeed, 1));
  const smokeMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { pxScale: { value: 600 }, sunDir: { value: SUN_DIR } }]),
    vertexShader: `#include <common>
      #include <logdepthbuf_pars_vertex>
      attribute float size; attribute float alpha; attribute float seed; varying float vA; varying float vSeed; uniform float pxScale;
      #include <fog_pars_vertex>
      void main(){ vec3 transformed = position; vec4 mvPosition = modelViewMatrix * vec4(transformed,1.0); gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
        gl_PointSize = clamp(size * pxScale / -mvPosition.z, 0.0, 400.0); vA = alpha; vSeed = seed;
        #include <fog_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <logdepthbuf_pars_fragment>
      varying float vA; varying float vSeed; uniform vec3 sunDir;
      #include <fog_pars_fragment>
      void main(){
        #include <logdepthbuf_fragment>
        vec2 p = gl_PointCoord - 0.5; float r = length(p) * 2.0; if (r > 1.0) discard;
        float n = 0.75 + 0.25 * sin((p.x + vSeed) * 13.0) * sin((p.y - vSeed) * 11.0);
        float a = (1.0 - smoothstep(0.25, 1.0, r)) * vA * n;
        vec3 lit = mix(vec3(0.36, 0.36, 0.40), vec3(0.74, 0.64, 0.58), clamp(0.45 - p.x * 0.8 - p.y * 0.4, 0.0, 1.0));
        gl_FragColor = vec4(lit, a);
        #include <fog_fragment>
      }`,
  });
  const smoke = new THREE.Points(sGeo, smokeMat); smoke.frustumCulled = false; scene.add(smoke);
  const SMOKE_LIFE = 55, SMOKE_RATE = SMOKE_N / SMOKE_LIFE;
  const particles = Array.from({ length: SMOKE_N }, () => ({ born: -1, p: [0, 0, 0] }));
  const smokeBase = [SMOKE_POS[0], terrainHeight(SMOKE_POS[0], SMOKE_POS[2]) + 2, SMOKE_POS[2]];
  let smokeT = 0, emitted = 0;

  function warmSmoke(windFn) { // pre-run the plume so it already exists at the start
    smokeT = -SMOKE_LIFE; emitted = 0; particles.forEach((p) => { p.born = -1; });
    for (let t = -SMOKE_LIFE + 0.25; t <= 0; t += 0.25) stepSmoke((pp) => windFn(pp, 0), 0.25, t);
    smokeT = 0;
  }
  function stepSmoke(windFn, dt, simT) {
    smokeT = simT;
    const want = Math.floor((simT + SMOKE_LIFE) * SMOKE_RATE);
    while (emitted < want) { const k = emitted % SMOKE_N; const pr = particles[k]; pr.born = simT; pr.p = [smokeBase[0] + (sSeed[k] - 0.5) * 3, smokeBase[1], smokeBase[2] + (hash2(k, 5) - 0.5) * 3]; emitted++; }
    particles.forEach((pr, i) => {
      if (pr.born < -1e8 || pr.born === -1) { sAlpha[i] = 0; return; }
      const age = simT - pr.born;
      if (age > SMOKE_LIFE) { sAlpha[i] = 0; return; }
      const w = windFn(pr.p, simT);
      const h = pr.p[1] - smokeBase[1];
      let rise = 3.4 * Math.exp(-age / 20) + 0.6;
      if (h > 150) rise *= 0.1; // dawn inversion caps the plume and spreads it
      const wander = 0.6 + 0.6 * Math.sin(age * 0.37 + sSeed[i] * 20);
      const spread = h > 140 ? 1.6 : 0.5; // at the inversion the plume flattens into a thin layer
      const ang = sSeed[i] * 6.283 + hash2(i, 13) * 0.6;
      pr.p[0] += (w[0] + (Math.sin(age * 0.5 + sSeed[i] * 30) * 0.5 * wander + (h > 140 ? Math.cos(ang) * spread : 0))) * dt;
      pr.p[1] += (rise + w[1]) * dt;
      pr.p[2] += (w[2] + (Math.cos(age * 0.43 + sSeed[i] * 17) * 0.5 * wander + (h > 140 ? Math.sin(ang) * spread : 0))) * dt;
      sPos[i * 3] = pr.p[0]; sPos[i * 3 + 1] = pr.p[1]; sPos[i * 3 + 2] = pr.p[2];
      sSize[i] = 4 + age * 1.1;
      sAlpha[i] = 0.42 * Math.min(1, age / 3) * Math.pow(1 - age / SMOKE_LIFE, 1.6) * (h > 140 ? 0.65 : 1);
    });
    sGeo.attributes.position.needsUpdate = true; sGeo.attributes.size.needsUpdate = true; sGeo.attributes.alpha.needsUpdate = true;
  }

  // ---------- ground mist in low ground ----------
  const mistNoise = noiseTexture(256, 4, 1.6); mistNoise.wrapS = mistNoise.wrapT = THREE.RepeatWrapping; mistNoise.repeat.set(2, 2);
  const mistAlpha = canvasTex(128, 128, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2); gr.addColorStop(0, '#fff'); gr.addColorStop(0.55, '#888'); gr.addColorStop(1, '#000'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, false);
  const mistMats = [0.16, 0.22, 0.3].map((o) => {
    const m = new THREE.MeshBasicMaterial({ color: 0xe2d8d6, map: mistNoise, alphaMap: mistAlpha, transparent: true, opacity: o, depthWrite: false });
    m.userData.base = o; return m;
  });
  seed = 99;
  const mists = [];
  for (let i = 0; i < 26; i++) {
    const lat = (rand() - 0.5) * 6000, a = riverAlong(lat) + (rand() - 0.5) * 260;
    const p = rwyPoint(a, lat, 0);
    const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, mistMats[i % 3]);
    m.scale.set(350 + rand() * 450, 1, 180 + rand() * 240);
    m.position.set(p[0], terrainHeight(p[0], p[2]) + 5 + rand() * 9, p[2]); m.rotation.y = rand() * Math.PI;
    m.renderOrder = 2; scene.add(m); mists.push(m);
  }
  for (let i = 0; i < 8; i++) { // thin haze strands over the low fields east and west of the field
    const p = rwyPoint(-600 + rand() * 2600, (rand() < 0.5 ? -1 : 1) * (500 + rand() * 1500), 0);
    const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, mistMats[0]); m.scale.set(500 + rand() * 500, 1, 120 + rand() * 120);
    m.position.set(p[0], terrainHeight(p[0], p[2]) + 7, p[2]); m.rotation.y = rand() * Math.PI; scene.add(m); mists.push(m);
  }

  // ---------- per-frame update ----------
  const papiRed = new THREE.Color(0xff2a1a), papiWhite = new THREE.Color(0xfff4e6), pc = new THREE.Color();
  const colAttr = lgeo.attributes.color, posAttr = lgeo.attributes.position, sizeAttr = lgeo.attributes.size;
  function update({ t, dt, eye, wind, camera, viewportH }) {
    const pxScale = viewportH / (2 * Math.tan(camera.fov * Math.PI / 360));
    lightMat.uniforms.pxScale.value = pxScale; smokeMat.uniforms.pxScale.value = pxScale;
    skyMat.uniforms.time.value = t;
    sky.position.copy(camera.position);

    // PAPI as seen from the pilot's eye
    const p = papi(eye);
    p.forEach((wf, i) => { pc.copy(papiRed).lerp(papiWhite, wf); colAttr.setXYZ(papiIdx[i], pc.r, pc.g, pc.b); });
    // rotating beacon: alternating white / green
    const ph = (t / 2.2) % 1, flash = Math.exp(-Math.pow(((ph * 2) % 1 - 0.5) / 0.07, 2));
    pc.set(ph < 0.5 ? 0xfff8ee : 0x40ff80).multiplyScalar(flash * 1.4);
    colAttr.setXYZ(beaconIdx, pc.r, pc.g, pc.b); sizeAttr.setX(beaconIdx, 1 + flash * 4);
    // runway end identifier lights: synchronized white strobes, about two flashes a second
    const rp = (t * 2) % 1, rf = rp < 0.06 ? 1 : 0;
    reilIdx.forEach((k) => { colAttr.setXYZ(k, rf * 2.2, rf * 2.2, rf * 2.4); sizeAttr.setX(k, 2 + rf * 5); });
    // traffic on the highway
    for (let i = 0; i < carCount; i++) {
      const dir = i % 2 ? 1 : -1, speed = 27;
      let u = ((t * speed / 9000) * dir + hash2(i, 3)) % 1; if (u < 0) u += 1;
      const segs = roadCar.length - 1, f = u * segs, k = Math.min(segs - 1, Math.floor(f)), fr = f - k;
      const x = roadCar[k][0] + (roadCar[k + 1][0] - roadCar[k][0]) * fr + dir * 3, z = roadCar[k][1] + (roadCar[k + 1][1] - roadCar[k][1]) * fr;
      posAttr.setXYZ(carIdx[i], x, terrainHeight(x, z) + 1, z);
    }
    colAttr.needsUpdate = true; posAttr.needsUpdate = true; sizeAttr.needsUpdate = true;

    // windsocks
    socks.forEach((sk) => updateSock(sk, wind.at([sk.root.position.x, sk.root.position.y + WINDSOCK_HEIGHT, sk.root.position.z], t, sk.root.position.y), t));
    // smoke
    // advance the plume in small steps so it looks the same at any frame rate
    const windFn = (pp, tt) => wind.at(pp, tt, smokeBase[1] - 2);
    if (t < smokeT) warmSmoke(windFn);
    while (smokeT < t - 1e-6) { const h = Math.min(0.25, t - smokeT); stepSmoke(windFn, h, smokeT + h); }
    // mist drifts with the surface wind; it thins when the wind picks up
    const sw = wind.surface(t), sp = Math.hypot(sw[0], sw[2]);
    mistNoise.offset.x += (sw[0] / 420) * dt; mistNoise.offset.y += (sw[2] / 420) * dt;
    mistMats.forEach((m) => { m.opacity = m.userData.base * (1 - Math.min(0.55, sp / 12)); });
  }

  function reset(wind) { warmSmoke((pp) => wind.at(pp, 0, smokeBase[1] - 2)); mistNoise.offset.set(0, 0); }

  const debug = () => { let n = 0, maxA = 0, maxY = -1e9; for (let i = 0; i < SMOKE_N; i++) { if (sAlpha[i] > 0.01) n++; maxA = Math.max(maxA, sAlpha[i]); maxY = Math.max(maxY, sPos[i * 3 + 1]); } return { live: n, maxA, maxY, smokeT, emitted, base: smokeBase, p0: [sPos[0], sPos[1], sPos[2]] }; };
  return { scene, update, reset, sun, debug };
}

// minimal geometry merge (positions, normals, uvs) to avoid extra imports
function mergeGeometries(geos) {
  let count = 0; geos.forEach((g) => { count += g.index ? g.index.count : g.attributes.position.count; });
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), uv = new Float32Array(count * 2);
  let o = 0;
  for (const g0 of geos) {
    const g = g0.index ? g0.toNonIndexed() : g0;
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); uv.set(g.attributes.uv.array, o * 2);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}
