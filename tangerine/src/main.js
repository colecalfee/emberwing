// Tangerine / The Drive In — one car, one route, one hangar, one takeoff.
import * as THREE from 'three';
import * as W from './world.js';
import { buildLandscape, SKY } from './terrain.js';
import { buildCar, CAR } from './car.js';
import { CarPhysics, CONFIGS } from './carPhysics.js';
import { buildHangar } from './hangar.js';
import { buildPlane, PLANE_DOOR, PLANE_EYE } from './plane.js';
import { PlaneSim } from './planeSim.js';
import { Input } from './input.js';
import { Audio } from './audio.js';
import { Dust, Grit, Tracks, contactShade } from './fx.js';
import { CameraRig } from './camera.js';
import { clamp, lerp, smoothstep, damp, store } from './noise.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const SHOW_FPS = params.has('fps');
// test harness only: slow the clock so a remote keyboard bot can keep up with a software renderer
const TIMESCALE = params.has('timescale') ? clamp(Number(params.get('timescale')) || 1, 0.05, 1) : 1;

// ---------------------------------------------------------------------------
// Settings (persist across replays and reloads)
const settings = {
  reduced: (store.get('tangerine.reduced') ?? (matchMedia('(prefers-reduced-motion: reduce)').matches ? '1' : '0')) === '1',
  units: store.get('tangerine.units') || 'mph',
  legend: true,
  // which car: 'na' (the standard Safari), 'turbo', or 'nitro' (arcade). Chosen on the title screen.
  config: CONFIGS[params.get('config')] ? params.get('config') : CONFIGS[store.get('tangerine.config')] ? store.get('tangerine.config') : 'na', // ?config= is for the tests
};

// ---------------------------------------------------------------------------
// Renderer, scene, light
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const maxPR = Math.min(window.devicePixelRatio || 1, 2);
let pixelRatio = Math.min(maxPR, 1.5);
renderer.setPixelRatio(pixelRatio);
renderer.setSize(innerWidth, innerHeight, false);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(SKY.haze.clone(), 0.000105);
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 20000);

const sunDir = new THREE.Vector3(W.SUN_DIR.x, W.SUN_DIR.y, W.SUN_DIR.z).normalize();
const sun = new THREE.DirectionalLight(0xfff0de, 3.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.00035;
sun.shadow.normalBias = 0.035;
sun.shadow.radius = 1.6;
const SH = sun.shadow.camera;
SH.near = 1; SH.far = 900;
scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(0xbcd2ee, 0x9c7a56, 0.85);
scene.add(hemi);

function buildEnvironment() {
  const s = new THREE.Scene();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { uSun: { value: sunDir }, uZ: { value: SKY.zenith }, uH: { value: SKY.horizon } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 uSun; uniform vec3 uZ; uniform vec3 uH; varying vec3 vD;
      void main(){ vec3 d = normalize(vD); float h = d.y;
        vec3 sky = mix(uH, uZ, pow(max(h,0.0), 0.5));
        vec3 ground = vec3(0.42, 0.32, 0.22) * 0.9;
        vec3 c = h > 0.0 ? sky : mix(uH * 0.8, ground, clamp(-h * 5.0, 0.0, 1.0));
        float s = max(dot(d, normalize(uSun)), 0.0);
        c += vec3(1.0, 0.9, 0.78) * (pow(s, 400.0) * 60.0 + pow(s, 12.0) * 0.6);
        gl_FragColor = vec4(c, 1.0); }`,
  });
  s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 48, 24), mat));
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(s, 0.0);
  pm.dispose();
  return rt.texture;
}
scene.environment = buildEnvironment();
scene.environmentIntensity = 0.55;

// ---------------------------------------------------------------------------
// HUD
const hud = {
  title: $('title'), legend: $('legend'), prompt: $('prompt'), toast: $('toast'), speedo: $('speedo'),
  spd: document.querySelector('#speedo .spd'), unit: document.querySelector('#speedo .unit'), gear: document.querySelector('#speedo .gear'),
  status: $('status'), pause: $('pause'), end: $('end'), endTime: $('endTime'), fade: $('fadeLayer'), inspect: $('inspectHelp'),
};
const show = (el, on) => el.classList.toggle('hide', !on);
let promptHTML = '';
function setPrompt(html) {
  if (html === promptHTML) return;
  promptHTML = html;
  if (html) hud.prompt.innerHTML = html;
  show(hud.prompt, !!html);
}
let toastTimer = 0;
function toast(text, seconds = 2.2) { hud.toast.textContent = text; show(hud.toast, true); toastTimer = seconds; }
function refreshStatus(fpsText = '') {
  const parts = [];
  if (audio.muted) parts.push('Sound off <kbd>M</kbd>');
  if (settings.reduced) parts.push('Reduced motion');
  if (fpsText) parts.push(fpsText);
  hud.status.innerHTML = parts.join('<br>');
  $('optSound').textContent = audio.muted ? 'Off' : 'On';
  $('optMotion').textContent = settings.reduced ? 'On' : 'Off';
  $('optUnits').textContent = settings.units;
  const cfg = CONFIGS[settings.config];
  $('carName').textContent = cfg.name; $('carNote').textContent = cfg.note;
  $('optCar').textContent = cfg.name;
  const nitro = settings.config === 'nitro';
  for (const id of ['legendBoost', 'pauseBoostL', 'pauseBoostK']) $(id).classList.toggle('hide', !nitro);
  $('aux').classList.toggle('hide', settings.config === 'na');
  $('auxLabel').textContent = nitro ? 'Nitrous · arcade' : 'Boost';
}
const CONFIG_ORDER = ['na', 'turbo', 'nitro'];
function cycleConfig() {
  settings.config = CONFIG_ORDER[(CONFIG_ORDER.indexOf(settings.config) + 1) % CONFIG_ORDER.length];
  store.set('tangerine.config', settings.config);
  applyConfig();
  toast(`${CONFIGS[settings.config].name} · ${CONFIGS[settings.config].note}`, 2.6);
}
function applyConfig() {
  if (phys) { phys.config = settings.config; phys.boost = 0; phys.nitro = 1; phys.nitroOn = false; }
  refreshStatus();
}
const K = (k) => `<kbd>${k}</kbd>`;

// ---------------------------------------------------------------------------
// World
const input = new Input();
// ?capture: a test-only mode that steps the game frame by frame and logs every sound call,
// so a pass can be recorded uncut on a machine that cannot run it in real time.
// The log is then played through the same Audio class into an OfflineAudioContext.
const CAPTURE = params.has('capture');
const audioLog = [];
let capFrame = 0;
function makeRecorder(real) {
  return new Proxy(real, {
    get(t, k) {
      const v = t[k];
      if (typeof v !== 'function' || k === 'constructor') return v;
      return (...args) => { audioLog.push([capFrame, k, JSON.parse(JSON.stringify(args))]); if (k === 'setMuted') t.muted = args[0]; };
    },
  });
}
const audio = CAPTURE ? makeRecorder(new Audio()) : new Audio();
const rig = new CameraRig(camera);
rig.reduced = settings.reduced;

let land, car, phys, hangar, plane, planeSim, dust, grit, tracks, shade;
const colliderPlane = [];

const G = {
  state: 'loading',
  stateT: 0,
  time: 0,
  camView: 'chase',
  paused: false,
  driveTime: 0,
  timing: false,
  ticking: 0,
  door: 0,
  doorTarget: 0,
  doorClosed: true,
  walker: { x: 0, z: 0, y: 0, yaw: 0, pitch: -0.06, step: 0, bob: 0 },
  plane: null,
  lastSafeS: W.STATIONS.carStart,
  offT: 0, flipT: 0, stuckT: 0,
  recoverT: -1,
  interior: 0,
  legendT: 0,
  starterAt: 0,
  events: [],
  transitions: [],
  replays: 0,
  bumpCooldown: 0,
  startedAudioAt: -1,
  seenHangar: false,
  planeView: 'cockpit',
  runT: 0, // seconds since Enter started the car (stops counting at the first liftoff)
  airborneAt: -1, // runT at the first liftoff
  parkedAt: -1, // runT when the engine was switched off on the apron
  flightT: 0,
  lookBackSeen: false,
};

function startPose() {
  const s = W.STATIONS.carStart;
  const p = W.routePoint(s);
  return { pos: new THREE.Vector3(p.x, 0, p.z), yaw: Math.atan2(-p.tx, -p.tz) };
}

const PLANE_HOME_U = -7.2;
// The plane's frame is the hangar's own (see planeSim.js): x across the door, y up from the floor, z = -u.
function planeGroundY(x, z) {
  const w = W.hangarWorld(-z, x);
  if (W.inHangar(w.x, w.z, 0.5)) return 0;
  return W.heightAt(w.x, w.z) - W.HANGAR.floorY;
}
function planeBounds(x, z) {
  // inside the hangar the wheels stay where the wings clear the door posts and walls
  if (z > -1) return [clamp(x, -4.2, 4.2), Math.min(z, W.HANGAR.depth - 4)];
  return [x, z];
}
function resetPlaneState() {
  planeSim.reset(0, -PLANE_HOME_U - 0.35, 0);
  G.plane = { u: PLANE_HOME_U, v: 0, alt: 0, speed: 0, kt: 0, agl: 0, pitch: 0, bank: 0, heading: 0, climb: 0, throttle: 0, lever: 0, rpm: 0, on: false, airborne: false, airT: 0, liftU: 0, touchdowns: 0 };
  applyPlanePose();
  plane.setProp(0, 0);
  plane.setCockpit(false);
}
function applyPlanePose() {
  const mp = planeSim.meshPose();
  plane.root.position.set(mp.pos[0], mp.pos[1], mp.pos[2]);
  plane.root.quaternion.set(mp.q[0], mp.q[1], mp.q[2], mp.q[3]);
  plane.body.rotation.set(0, 0, 0);
  const P = G.plane;
  P.u = -mp.pos[2]; P.v = mp.pos[0]; P.alt = mp.pos[1];
  P.speed = planeSim.speed; P.kt = planeSim.kt; P.agl = planeSim.agl; P.climb = planeSim.climb;
  P.pitch = planeSim.e.pitch; P.bank = planeSim.e.bank; P.heading = planeSim.e.heading;
  P.lever = planeSim.lever; P.throttle = planeSim.power; P.touchdowns = planeSim.touchdowns;
}

async function init() {
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 30)));
  land = buildLandscape(scene);
  car = buildCar();
  scene.add(car.group);
  phys = new CarPhysics();
  hangar = buildHangar(scene, land.colliders);
  plane = buildPlane();
  planeSim = new PlaneSim(planeGroundY, planeBounds);
  hangar.root.add(plane.root);
  dust = new Dust(scene);
  grit = new Grit(scene);
  tracks = new Tracks(scene);
  shade = contactShade();
  scene.add(shade);

  // plane colliders (static while parked)
  const pc = (lx, lz, hx, hz) => {
    const w = W.hangarWorld(-lz, lx);
    land.colliders.addBox(w.x, w.z, W.HANGAR.across.x, W.HANGAR.across.z, hx, hz);
    colliderPlane.push(land.colliders.list[land.colliders.list.length - 1]);
  };
  const z0 = -PLANE_HOME_U;
  pc(0, z0 + 1.6, 0.62, 3.9); // fuselage
  pc(-1.24, z0, 0.2, 0.45); pc(1.24, z0, 0.2, 0.45); // main gear
  pc(0, z0 - 1.62, 0.2, 0.4); // nose gear

  resetWorld();
  // settle the parked car before the first frame is shown
  for (let i = 0; i < 480; i++) phys.step(1 / 240, { throttle: 0, brake: 0, steer: 0, handbrake: 0 }, land.colliders);
  updateCarVisual(0);
  rig.update(0.016, camCtx(), input);
  renderer.compile(scene, camera);
  $('loading').classList.add('done');
  setTimeout(() => $('loading').remove(), 900);
  G.state = 'title';
  refreshStatus();
  requestAnimationFrame(loop);
}

function resetWorld() {
  const sp = startPose();
  phys.reset(sp.pos, sp.yaw);
  phys.engineOn = false;
  applyConfig();
  car.setDoor(0);
  car.setBrake(false);
  G.door = 0; G.doorTarget = 0; G.doorClosed = true;
  G.driveTime = 0; G.timing = false; G.ticking = 0;
  G.lastSafeS = W.STATIONS.carStart;
  G.offT = G.flipT = G.stuckT = 0;
  G.recoverT = -1;
  G.legendT = 0;
  G.events.length = 0;
  G.seenHangar = false;
  G.camView = 'chase';
  G.planeView = 'cockpit';
  G.runT = 0; G.airborneAt = -1; G.parkedAt = -1; G.flightT = 0; G.lookBackSeen = false;
  resetPlaneState();
  dust.clear();
  grit.clear();
  tracks.clear();
  audio.reset();
  show(hud.end, false);
  show(hud.speedo, false);
  show(hud.legend, false);
  show(hud.inspect, false);
  show(hud.toast, false);
  show(hud.title, true);
  setPrompt('');
  hud.fade.style.opacity = 0;
  G.state = 'title';
  G.stateT = 0;
  rig.setMode('title');
  rig.focusInit = false;
}

function setState(s) {
  G.state = s;
  G.stateT = 0;
  G.transitions.push(s);
}

// ---------------------------------------------------------------------------
// Transitions

function startEngine() {
  if (!(G.state === 'title' || G.state === 'inspect')) return;
  audio.start();
  const fresh = G.startedAudioAt < 0 || G.time - G.startedAudioAt < 0.3;
  if (G.startedAudioAt < 0) G.startedAudioAt = G.time;
  setState('starting');
  G.starterAt = fresh ? 0.75 : 0.25; // let the place be heard before the motor
  G.starterPlayed = false;
  show(hud.title, false);
  show(hud.inspect, false);
  cameraTo('chase', 1.5);
}

function cameraTo(mode, seconds) {
  if (settings.reduced && seconds > 0) {
    // reduced motion: a short dip instead of a sweeping move
    hud.fade.style.transition = 'opacity 0.18s ease';
    hud.fade.style.opacity = 1;
    G.events.push({ at: G.time + 0.2, fn: () => { rig.setMode(mode, 0); hud.fade.style.opacity = 0; } });
  } else rig.setMode(mode, seconds);
}

function canPark() {
  const p = phys.pos;
  if (!W.inApron(p.x, p.z)) return { ok: false, apron: false };
  // check the car's footprint corners against the taxi lane
  const q = phys.quat;
  const pts = [[-0.85, -2.2], [0.85, -2.2], [-0.85, 2.1], [0.85, 2.1]];
  for (const [x, z] of pts) {
    const v = new THREE.Vector3(x, 0, z).applyQuaternion(q).add(p);
    if (W.inTaxiLane(v.x, v.z)) return { ok: false, apron: true, taxi: true };
    if (!W.inApron(v.x, v.z)) return { ok: false, apron: true, edge: true };
  }
  if (phys.speed > 0.8) return { ok: false, apron: true, moving: true };
  return { ok: true, apron: true };
}

function switchOff() {
  if (G.state !== 'driving') return;
  phys.engineOn = false;
  G.timing = false;
  G.ticking = 0.001;
  if (G.parkedAt < 0) G.parkedAt = G.runT;
  setState('parked');
  show(hud.legend, false); // the car's keys are done with
  setPrompt('');
}

function stepOut() {
  if (G.state !== 'parked') return;
  setState('exiting');
  G.doorTarget = 1.08;
  audio.doorOpen();
  // first-person start pose: just outside the driver's door, facing the hangar door
  const local = new THREE.Vector3(-1.55, 0, 0.15).applyQuaternion(phys.quat).add(phys.pos);
  const w = G.walker;
  w.x = local.x; w.z = local.z;
  w.y = W.heightAt(w.x, w.z) + 1.64;
  const d = W.HANGAR.doorCenter;
  w.yaw = Math.atan2(-(d.x - w.x), -(d.z - w.z));
  w.pitch = -0.04;
  w.step = 0;
  cameraTo('firstPerson', 1.6);
  G.events.push({ at: G.time + 1.25, fn: () => { if (G.state === 'exiting') setState('onfoot'); } });
  G.events.push({ at: G.time + 1.9, fn: () => { G.doorTarget = 0; } });
  setPrompt('');
}

function board() {
  if (G.state !== 'onfoot') return;
  setState('boarding');
  audio.doorOpen();
  // straight from the hangar shade into the left seat: no menu, no card
  G.planeView = 'cockpit';
  G.events.push({ at: G.time + 0.55, fn: () => plane.setCockpit(true) });
  G.events.push({ at: G.time + 0.8, fn: () => audio.doorClose() });
  G.events.push({ at: G.time + 1.4, fn: () => { audio.starter(0.9); } });
  G.events.push({ at: G.time + 2.25, fn: () => { G.plane.on = true; } });
  G.events.push({ at: G.time + 2.6, fn: () => { if (G.state === 'boarding') setState('takeoff'); } });
  cameraTo('cockpit', 1.1);
  setPrompt('');
}

function liftoff() {
  setState('airborne');
  G.plane.airborne = true;
  G.plane.liftU = G.plane.u;
  if (G.airborneAt < 0) G.airborneAt = G.runT;
  toast('Airborne', 2.5);
  setPrompt('');
}

function setPlaneView(v) {
  G.planeView = v;
  plane.setCockpit(v === 'cockpit');
  if (v === 'lookBack') G.lookBackSeen = true;
  rig.setMode(v === 'cockpit' ? 'cockpit' : v === 'chase' ? 'planeChase' : 'viewBack', 0);
}
const PLANE_VIEWS = ['cockpit', 'chase', 'lookBack'];

function endCard() {
  if (G.state !== 'airborne') return;
  setState('end');
  const t = G.driveTime;
  const m = Math.floor(t / 60), s = Math.floor(t % 60);
  hud.endTime.textContent = `Drive  ${m}:${String(s).padStart(2, '0')}`;
  show(hud.end, true);
  show(hud.speedo, false);
}

function replay() {
  if (G.state === 'loading' || G.state === 'title') return;
  G.replays++;
  resetWorld();
  rig.update(0.001, camCtx(), input); // start the move from the opening frame, not the sky
  startEngine();
}

function recover() {
  if (G.state !== 'driving' || G.recoverT >= 0) return;
  G.recoverT = 0;
  hud.fade.style.transition = 'opacity 0.16s ease';
  hud.fade.style.opacity = 1;
}
function doRecover() {
  const p = phys.pos;
  const q = W.queryRoute(p.x, p.z);
  let s = q.hit && q.dist < 120 ? q.s : G.lastSafeS;
  s = clamp(s, W.STATIONS.carStart, W.STATIONS.end - 8);
  const rp = W.routePoint(s);
  const on = phys.engineOn;
  phys.reset(new THREE.Vector3(rp.x, 0, rp.z), Math.atan2(-rp.tx, -rp.tz));
  phys.engineOn = on;
  phys.rpm = 1000;
  rig.focusInit = false;
  G.offT = G.flipT = G.stuckT = 0;
  for (const w of tracks.wheels) w.last = null;
  hud.fade.style.opacity = 0;
}

// ---------------------------------------------------------------------------
// Per-frame helpers

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3();
const carFwd = new THREE.Vector3(), carUp = new THREE.Vector3();
const planeWorld = new THREE.Vector3(), planeFwd = new THREE.Vector3();
const lookBack = new THREE.Vector3();

const _eye = new THREE.Vector3(), _pq = new THREE.Quaternion(), _hq = new THREE.Quaternion();
const lookBackRoad = (() => { const a = W.routePoint(W.STATIONS.looseStart + 40), b = W.routePoint(W.STATIONS.crest); return new THREE.Vector3((a.x + b.x) / 2, 0, (a.z + b.z) / 2); })();
function camCtx() {
  carFwd.set(0, 0, -1).applyQuaternion(phys.quat);
  plane.root.getWorldPosition(planeWorld);
  plane.root.getWorldDirection(planeFwd).negate(); // nose is -Z
  // looking back: the road from the bend to the crest, and the hangar below it
  lookBack.copy(lookBackRoad);
  lookBack.y = W.heightAt(lookBack.x, lookBack.z) + 6;
  // left-seat eye and the plane's attitude, in world space
  _eye.copy(PLANE_EYE);
  plane.root.localToWorld(_eye);
  plane.root.getWorldQuaternion(_pq);
  const e = new THREE.Euler().setFromQuaternion(phys.quat, 'YXZ');
  return {
    carPos: phys.pos, carQuat: phys.quat, carFwd, carYaw: e.y, vel: phys.vel, speed: phys.speed, fwdSpeed: phys.fwdSpeed,
    eye: new THREE.Vector3(G.walker.x, G.walker.y + (settings.reduced ? 0 : Math.sin(G.walker.bob) * 0.022), G.walker.z),
    walkYaw: G.walker.yaw, walkPitch: G.walker.pitch,
    planePos: planeWorld, planeFwd, lookBack, planeEye: _eye, planeQuat: _pq,
  };
}
void _hq;

function updateCarVisual(dt) {
  car.group.position.copy(phys.pos);
  car.group.quaternion.copy(phys.quat);
  for (let i = 0; i < 4; i++) {
    const w = phys.wheels[i], vw = car.wheels[i];
    vw.root.position.y = vw.baseY + 0.12 - w.len;
    vw.root.rotation.y = -w.steer;
    vw.spin.rotation.x = -w.spin;
  }
  car.setBrake(phys.engineOn && phys.brake > 0.1 && phys.gear > 0);
  // door
  G.door = damp(G.door, G.doorTarget, G.doorTarget > G.door ? 5 : 7, dt);
  car.setDoor(G.door);
  if (G.doorTarget === 0 && G.door < 0.03 && !G.doorClosed) { G.doorClosed = true; G.door = 0; car.setDoor(0); audio.doorClose(); }
  if (G.door > 0.1) G.doorClosed = false;
  // contact shade
  const h = W.heightAt(phys.pos.x, phys.pos.z);
  const n = W.normalAt(phys.pos.x, phys.pos.z, { x: 0, y: 1, z: 0 });
  shade.position.set(phys.pos.x, h + 0.02, phys.pos.z);
  const yaw = Math.atan2(-carFwd.x, -carFwd.z);
  shade.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(n.x, n.y, n.z));
  shade.rotateZ(-yaw);
  const above = phys.pos.y - CAR.cgHeight - h;
  shade.material.opacity = clamp(0.62 - above * 0.8, 0, 0.62);
}

const DUST_COL = [
  new THREE.Color(0xc9b89c), new THREE.Color(0xae9a80), new THREE.Color(0xd9c4a0), new THREE.Color(0xbba68a),
  new THREE.Color(0xc0a582), new THREE.Color(0xb8b2a8), new THREE.Color(0xddd1bd),
];
const _dc = new THREE.Color();
const TRACK_COL = new THREE.Color(0.16, 0.12, 0.09);
function updateCarFx(dt) {
  const sp = phys.speed;
  _v.set(1, 0, 0).applyQuaternion(phys.quat);
  for (let i = 0; i < 4; i++) {
    const w = phys.wheels[i];
    if (!w.contact) { tracks.add(i, w.cp, _v, carUp, 0, TRACK_COL); continue; }
    const pr = w.props;
    _dc.setRGB(0, 0, 0);
    for (let k = 0; k < 7; k++) if (w.surf[k] > 0) { _dc.r += DUST_COL[k].r * w.surf[k]; _dc.g += DUST_COL[k].g * w.surf[k]; _dc.b += DUST_COL[k].b * w.surf[k]; }
    _dc.multiplyScalar(1.9);
    // dust follows what the tyre is doing to the ground: a little from rolling, a lot from
    // scrubbing sideways, spinning or locking, and it leaves in the direction the tread throws it
    const slip = Math.max(0, w.latSlip - pr.peak * 0.6) * 4 + w.longSlip * 2;
    const rate = pr.dust * (Math.pow(Math.max(0, sp - 2), 1.1) * 0.55 + slip * 26) * (w.front ? 0.5 : 1);
    let n = Number.isFinite(rate) ? Math.min(rate * dt, 4) : 0; // bounded: at most a few grains per wheel per frame
    const fling = -clamp(w.slipV, -6, 12) * 0.28; // spinning throws it back, a locked wheel pushes it ahead
    while (n > 0) {
      if (Math.random() < n) {
        const back = 0.25;
        dust.emit(
          w.cp.x + (Math.random() - 0.5) * 0.4 - carFwd.x * back, w.cp.y + 0.15, w.cp.z + (Math.random() - 0.5) * 0.4 - carFwd.z * back,
          phys.vel.x * 0.25 + carFwd.x * fling + (Math.random() - 0.5) * 1.6, 0.4 + Math.random() * 1.1 + Math.abs(fling) * 0.12, phys.vel.z * 0.25 + carFwd.z * fling + (Math.random() - 0.5) * 1.6,
          0.5 + Math.random() * 0.5 + sp * 0.01, 1.6 + Math.random() * 2.2 + pr.dust, _dc, clamp(0.16 + slip * 0.1, 0, 0.32),
        );
      }
      n -= 1;
    }
    if (pr.crunch > 0.25 && (!w.front || w.slipV < -1.5)) throwGravel(w, pr, dt);
    // tyre tracks
    const sw = w.surf;
    const strength = clamp(0.06 * sw[0] + 0.12 * sw[1] + 0.42 * sw[2] + 0.16 * sw[3] + 0.4 * sw[4] + 0.2 * sw[6] + slip * 0.25, 0, 0.5) * (1 - sw[5]);
    carUp.set(0, 1, 0).applyQuaternion(phys.quat);
    tracks.add(i, w.cp, _v, carUp, strength, TRACK_COL);
    // suspension thumps
    if (w.compVel > 1.1 && G.bumpCooldown <= 0) { audio.bump(w.compVel); G.bumpCooldown = 0.09; }
  }
  if (phys.lastImpact > 1.5) { audio.impact(phys.lastImpact); }
  phys.lastImpact = 0;
}

// A rear tyre that is sliding or spinning on loose ground throws heavy grit low and fast,
// and leaves fine dust behind that hangs in the light for several seconds.
const _pv = new THREE.Vector3(), _rel = new THREE.Vector3(), _hz = new THREE.Color();
function throwGravel(w, pr, dt) {
  // sideways scrub and wheelspin (or lock-up) of this tyre, in m/s of rubber sliding over the ground
  const scrub = w.scrubLat, spinV = w.scrubLong, spin = Math.abs(spinV);
  const slideV = scrub + 0.5 * spin;
  if (slideV < 0.35) return;
  // ground velocity of the contact patch
  _rel.subVectors(w.cp, phys.pos);
  _pv.crossVectors(phys.angVel, _rel).add(phys.vel);
  const lat = _pv.dot(_v); // car-right component
  const side = Math.sign(lat) || 1;
  const k = Math.min(1.5, slideV / 3) * Math.min(1, pr.crunch) * (w.front ? 0.5 : 1);
  let n = Math.min(60 * k * dt, 6);
  while (n > 0) {
    if (Math.random() < n) {
      const out = (1.2 + Math.random() * 3.2) * Math.min(1, scrub / 2);
      // stones leave at a share of the tread's own slip speed: a spinning tyre roosts them back, a locked one shoves them ahead
      const back = Math.sign(spinV) * (0.25 + Math.random() * 0.4) * Math.min(spin, 14);
      const big = Math.random() < 0.12;
      grit.emit(
        w.cp.x + _v.x * side * 0.14 + (Math.random() - 0.5) * 0.2, w.cp.y + 0.06, w.cp.z + _v.z * side * 0.14 + (Math.random() - 0.5) * 0.2,
        _pv.x * 0.55 + _v.x * side * out - carFwd.x * back + (Math.random() - 0.5) * 1.4,
        0.5 + Math.random() * (big ? 1.2 : 2.4) + Math.min(2.5, spin * 0.18),
        _pv.z * 0.55 + _v.z * side * out - carFwd.z * back + (Math.random() - 0.5) * 1.4,
        big ? 0.12 + Math.random() * 0.06 : 0.045 + Math.random() * 0.045, w.cp.y - 0.03, _dc,
      );
    }
    n -= 1;
  }
  // fine haze: few, faint, long-lived; it is what you see hanging after the car has straightened
  _hz.copy(_dc).multiplyScalar(1.22);
  // A sideways slide leaves its haze in the car's wake for a moment. Wheelspin throws it straight
  // back instead, so it trails behind the car rather than travelling with it.
  const spinShare = spin / (scrub + spin + 1e-6);
  let h = Math.min(pr.dust * 16 * Math.min(1.2, (scrub + 0.35 * spin) / 2.5) * dt, 2);
  while (h > 0) {
    if (Math.random() < h) {
      const wake = (0.55 + Math.random() * 0.4) * (1 - 0.75 * spinShare);
      const back = spinShare * Math.sign(spinV) * (0.8 + Math.random() * 1.4);
      dust.emit(
        w.cp.x + (Math.random() - 0.5) * 0.8, w.cp.y + 0.25 + Math.random() * 0.3, w.cp.z + (Math.random() - 0.5) * 0.8,
        _pv.x * wake + _v.x * side * (0.8 + Math.random() * 1.6) * (1 - spinShare) - carFwd.x * back + (Math.random() - 0.5) * 0.8, 0.35 + Math.random() * 0.6,
        _pv.z * wake + _v.z * side * (0.8 + Math.random() * 1.6) * (1 - spinShare) - carFwd.z * back + (Math.random() - 0.5) * 0.8,
        1.8 + Math.random() * 1.4, 6 + Math.random() * 3.5, _hz, 0.26 + Math.random() * 0.12, 1,
      );
    }
    h -= 1;
  }
}

function updateWalker(dt) {
  const w = G.walker;
  const turn = (input.down('right') ? 1 : 0) - (input.down('left') ? 1 : 0);
  w.yaw -= turn * 1.85 * dt;
  w.yaw -= input.mouse.dx * 0.0042;
  w.pitch = clamp(w.pitch - input.mouse.dy * 0.003, -0.7, 0.55);
  const fwd = (input.down('throttle') ? 1 : 0) - (input.down('brake') ? 1 : 0);
  const speed = input.down('run') ? 3.5 : 1.85;
  let nx = w.x - Math.sin(w.yaw) * fwd * speed * dt;
  let nz = w.z - Math.cos(w.yaw) * fwd * speed * dt;
  [nx, nz] = collideWalker(nx, nz);
  const moved = Math.hypot(nx - w.x, nz - w.z);
  w.x = nx; w.z = nz;
  w.y = damp(w.y, W.heightAt(w.x, w.z) + 1.64, 14, dt);
  w.step += moved;
  if (moved > 0) w.bob += moved * (Math.PI / 0.74);
  if (w.step > 0.74) {
    w.step = 0;
    const concrete = W.inApron(w.x, w.z) || W.inHangar(w.x, w.z) || W.inRunway(w.x, w.z);
    audio.footstep(concrete ? 'concrete' : 'dirt', G.interior);
  }
}

function collideWalker(x, z) {
  const R = 0.32;
  for (let it = 0; it < 2; it++) {
    for (const c of land.colliders.near(x, z)) {
      if (c.type === 'circle') {
        const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), pen = R + c.r - d;
        if (pen > 0 && d > 1e-6) { x += (dx / d) * pen; z += (dz / d) * pen; }
      } else {
        [x, z] = pushOutBox(x, z, R, c.x, c.z, c.ux, c.uz, c.hu, c.hv);
      }
    }
    // the parked car
    const f = carFwd;
    [x, z] = pushOutBox(x, z, R, phys.pos.x, phys.pos.z, -f.z, f.x, 0.86, 2.2);
  }
  return [x, z];
}
function pushOutBox(x, z, R, cx, cz, ux, uz, hu, hv) {
  const vx = -uz, vz = ux;
  const dx = x - cx, dz = z - cz;
  const lu = dx * ux + dz * uz, lv = dx * vx + dz * vz;
  const cu = clamp(lu, -hu, hu), cv = clamp(lv, -hv, hv);
  let eu = lu - cu, ev = lv - cv, d = Math.hypot(eu, ev);
  if (d >= R) return [x, z];
  if (d < 1e-6) {
    const pu = hu - Math.abs(lu), pv = hv - Math.abs(lv);
    if (pu < pv) { eu = Math.sign(lu) || 1; ev = 0; d = -pu; } else { ev = Math.sign(lv) || 1; eu = 0; d = -pv; }
    const len = Math.hypot(eu, ev);
    eu /= len; ev /= len;
    const push = R - d;
    return [x + (eu * ux + ev * vx) * push, z + (eu * uz + ev * vz) * push];
  }
  const push = R - d;
  eu /= d; ev /= d;
  return [x + (eu * ux + ev * vx) * push, z + (eu * uz + ev * vz) * push];
}

function planeDoorWorld() {
  const p = new THREE.Vector3(PLANE_DOOR.x, 1, PLANE_DOOR.z);
  return plane.root.localToWorld(p);
}

function planeKeys() {
  const h = (c) => input.held.has(c);
  const flying = G.state === 'takeoff' || G.state === 'airborne';
  if (!flying) return {};
  return {
    thrUp: h('KeyW'), thrDown: h('KeyS'),
    pull: h('ArrowDown'), push: h('ArrowUp'),
    left: h('ArrowLeft'), right: h('ArrowRight'),
    rudL: h('KeyA'), rudR: h('KeyD'),
    brake: h('Space'),
  };
}

function updatePlane(dt) {
  const P = G.plane;
  if (G.state === 'takeoff' || G.state === 'airborne') {
    planeSim.update(dt, planeKeys(), P.on);
    if (!P.airborne && planeSim.airborne) liftoff();
    if (P.airborne) { P.airT += dt; G.flightT += dt; }
  }
  // the prop: the model's rpm once running, a slow wind-up from the starter before that
  const target = P.on ? Math.max(planeSim.rpm, 650) : 0;
  P.rpm = damp(P.rpm, target, P.on ? 3 : 1.5, dt);
  applyPlanePose();
  plane.setProp(P.rpm, dt);
}

// ---------------------------------------------------------------------------
// Main update

const _surfAvg = new Float32Array(7);
let physAcc = 0;
const STEP = 1 / 240;

function update(dt) {
  G.time += dt;
  G.stateT += dt;
  G.bumpCooldown -= dt;
  for (let i = G.events.length - 1; i >= 0; i--) {
    if (G.time >= G.events[i].at) { const e = G.events[i]; G.events.splice(i, 1); e.fn(); }
  }
  input.update(dt);

  // global toggles
  if (input.pressed('mute')) { audio.setMuted(!audio.muted); refreshStatus(); }
  if (input.pressed('motion')) toggleReduced();
  if (input.pressed('units')) { settings.units = settings.units === 'mph' ? 'km/h' : 'mph'; store.set('tangerine.units', settings.units); refreshStatus(); }
  if (input.pressed('pause')) { if (G.state === 'inspect') exitInspect(); else { setPaused(true); return; } }

  const st = G.state;
  // ---- state input ----
  if (st === 'title') {
    if (input.pressed('confirm')) startEngine();
    else if (input.pressed('inspect')) { setState('inspect'); rig.setMode('inspect', settings.reduced ? 0 : 1.2); show(hud.title, false); show(hud.inspect, true); audio.start(); if (G.startedAudioAt < 0) G.startedAudioAt = G.time; }
    else if (input.pressed('config')) cycleConfig();
    else if (input.pressed('throttle')) toast('Press Enter to start the engine', 2);
  } else if (st === 'inspect') {
    if (input.pressed('confirm')) startEngine();
    else if (input.pressed('config')) cycleConfig();
    else if (input.pressed('inspect')) exitInspect();
  } else if (st === 'starting') {
    if (!G.starterPlayed && G.stateT >= G.starterAt) { G.starterPlayed = true; audio.starter(0.95); }
    if (G.stateT >= G.starterAt + 0.95) {
      phys.engineOn = true;
      phys.gear = 1;
      phys.rpm = 2300;
      setState('driving');
      G.timing = true;
      G.legendT = 0;
      if (settings.legend) show(hud.legend, true);
      show(hud.speedo, true);
    }
  } else if (st === 'driving') {
    if (input.pressed('camera')) { G.camView = G.camView === 'chase' ? 'hood' : 'chase'; rig.setMode(G.camView, 0); }
    if (input.pressed('recover')) recover();
    if (input.pressed('help')) { settings.legend = !settings.legend; show(hud.legend, settings.legend); G.legendT = settings.legend ? -999 : 0; }
    const park = canPark();
    if (input.pressed('interact') && park.ok) switchOff();
  } else if (st === 'parked') {
    if (input.pressed('interact')) stepOut();
    else if (input.pressed('confirm')) { phys.engineOn = true; phys.rpm = 1800; G.ticking = 0; setState('driving'); G.timing = true; }
  } else if (st === 'onfoot') {
    if (input.pressed('interact') && planeDoorWorld().distanceTo(_v.set(G.walker.x, G.walker.y - 0.64, G.walker.z)) < 2.7) board();
  } else if (st === 'takeoff' || st === 'airborne') {
    if (input.pressed('camera')) setPlaneView(PLANE_VIEWS[(PLANE_VIEWS.indexOf(G.planeView) + 1) % PLANE_VIEWS.length]);
    if (st === 'airborne' && input.pressed('confirm')) replay();
  } else if (st === 'end') {
    if (input.pressed('confirm')) { replay(); }
  }

  // ---- car simulation ----
  const driving = G.state === 'driving' && G.recoverT < 0;
  const inp = {
    throttle: driving && input.down('throttle') ? 1 : 0,
    brake: driving && input.down('brake') ? 1 : 0,
    steer: driving ? input.steer : 0,
    handbrake: driving && input.down('handbrake') ? 1 : 0,
    boost: driving && input.down('boost') ? 1 : 0,
  };
  physAcc += dt;
  let steps = 0;
  while (physAcc >= STEP && steps < 40) { phys.step(STEP, inp, land.colliders); physAcc -= STEP; steps++; }
  if (steps >= 40) physAcc = 0;
  if (phys.shifted) phys.shifted = 0;
  updateCarVisual(dt);
  if (G.state === 'driving' || G.state === 'parked' || G.state === 'starting') updateCarFx(dt);
  dust.update(dt);
  grit.update(dt);

  if (G.timing) G.driveTime += dt;
  if (G.state !== 'title' && G.state !== 'inspect' && G.airborneAt < 0) G.runT += dt;
  if (G.ticking > 0) G.ticking += dt;

  // recovery fade
  if (G.recoverT >= 0) {
    G.recoverT += dt;
    if (G.recoverT > 0.2 && G.recoverT - dt <= 0.2) doRecover();
    if (G.recoverT > 0.5) G.recoverT = -1;
  }

  // driving bookkeeping: safe point, off-course and recovery prompt
  let prompt = '';
  if (G.state === 'driving') {
    const p = phys.pos;
    const q = W.queryRoute(p.x, p.z);
    const hw = q.hit ? W.halfWidthAt(q.s) : 0;
    const nearHangar = W.basinWeight(p.x, p.z) > 0.6;
    if (q.hit && q.dist < hw && phys.upright > 0.85 && phys.speed > 1) G.lastSafeS = q.s;
    if ((!q.hit || q.dist > hw + 16) && !nearHangar) G.offT += dt; else G.offT = 0;
    if (phys.upright < 0.35) G.flipT += dt; else G.flipT = 0;
    if (phys.speed < 0.7 && input.down('throttle')) G.stuckT += dt; else G.stuckT = Math.max(0, G.stuckT - dt);
    const park = canPark();
    if (park.ok) prompt = `${K('E')} Switch off the engine`;
    else if (park.apron && park.taxi && phys.speed < 4) prompt = 'Park clear of the yellow taxi lane';
    else if (G.offT > 3 || G.flipT > 1.2 || G.stuckT > 2.5) prompt = `${K('R')} Recover to the road`;
    G.legendT += dt;
    if (settings.legend && G.legendT > 12 && phys.speed > 8) { show(hud.legend, false); G.legendT = -9999; }
    // hangar first sight (for tests / notes; nothing is shown)
    if (!G.seenHangar && q.hit && q.s > W.STATIONS.crest) G.seenHangar = true;
  } else if (G.state === 'parked') {
    if (G.stateT > 0.7) prompt = `${K('E')} Step out`;
  } else if (G.state === 'onfoot') {
    updateWalker(dt);
    const near = planeDoorWorld().distanceTo(_v.set(G.walker.x, G.walker.y - 0.64, G.walker.z)) < 2.7;
    if (near) prompt = `${K('E')} Board the plane`;
    else if (G.stateT < 6) prompt = `${K('W')}${K('A')}${K('S')}${K('D')} Walk &nbsp; ${K('Shift')} Jog`;
  } else if (G.state === 'takeoff') {
    const P = G.plane;
    if (P.lever < 0.9 && P.kt < 20) prompt = `Hold ${K('W')} Throttle up`;
    else if (P.kt < 48) prompt = `${K('A')}${K('D')} Steer &nbsp; ${K('C')} View`;
    else prompt = `Hold ${K('↓')} Ease back`;
  } else if (G.state === 'airborne') {
    if (G.stateT > 2.5 && G.stateT < 11) prompt = `${K('↑')}${K('↓')} Pitch &nbsp; ${K('←')}${K('→')} Bank &nbsp; ${K('W')}${K('S')} Throttle`;
    else if (G.stateT >= 11 && !G.lookBackSeen && G.stateT < 26) prompt = `${K('C')} Look back at the road`;
    else if (G.stateT >= 26 && G.flightT > 26) prompt = `${K('Enter')} Drive it again`;
  }
  if (G.state === 'takeoff' || G.state === 'airborne' || G.state === 'boarding' || G.state === 'end' || G.state === 'onfoot') updatePlane(dt);
  setPrompt(prompt);

  // ---- camera ----
  rig.update(dt, camCtx(), input);

  // ---- light & interior ----
  const L = W.hangarLocal(camera.position.x, camera.position.z);
  const inside = L.u < 0.5 && L.u > -W.HANGAR.depth - 1 && Math.abs(L.v) < W.HANGAR.width / 2 + 0.5 && camera.position.y < W.HANGAR.floorY + W.HANGAR.ridge;
  const target = inside ? smoothstep(0.5, -5, L.u) : 0;
  G.interior = damp(G.interior, target, 2.2, dt);
  const ii = G.interior;
  renderer.toneMappingExposure = lerp(1.0, 1.85, ii);
  hemi.intensity = lerp(0.85, 0.18, ii);
  scene.environmentIntensity = lerp(0.55, 0.09, ii);
  hangar.bounce.intensity = ii * 40;
  land.sky.material.uniforms.uExposure.value = 1;
  hangar.update(G.time, 2.2);

  // shadow camera follows what matters, snapped to texels to avoid shimmer
  let focus, extent = 42;
  if (G.state === 'onfoot' || G.state === 'exiting' || G.state === 'boarding' || (G.state === 'takeoff' && G.plane.u < 30)) {
    focus = _v2.set(W.HANGAR.doorCenter.x + W.HANGAR.dir.x * -4, W.HANGAR.floorY, W.HANGAR.doorCenter.z + W.HANGAR.dir.z * -4);
    if (G.state === 'onfoot' || G.state === 'exiting') { const wx = G.walker.x, wz = G.walker.z; focus.set((focus.x + wx) / 2, focus.y, (focus.z + wz) / 2); }
    extent = 46;
  } else if (G.state === 'takeoff' || G.state === 'airborne' || G.state === 'end') {
    focus = _v2.copy(planeWorld); focus.y = Math.min(focus.y, W.HANGAR.floorY + 30);
  } else {
    focus = _v2.copy(phys.pos).addScaledVector(carFwd, G.state === 'driving' ? 10 : 0);
  }
  placeShadow(focus, extent);

  // ---- HUD ----
  if (G.state === 'driving' || G.state === 'parked' || G.state === 'starting') {
    const k = settings.units === 'mph' ? 2.23694 : 3.6;
    hud.spd.textContent = String(Math.round(Math.abs(phys.fwdSpeed) * k));
    hud.unit.textContent = settings.units;
    hud.gear.textContent = !phys.engineOn ? '–' : phys.gear < 0 ? 'R' : String(phys.gear);
    if (settings.config !== 'na') {
      const v = settings.config === 'turbo' ? phys.boost : phys.nitro;
      $('auxFill').style.width = `${Math.round(clamp(v, 0, 1) * 100)}%`;
      $('aux').classList.toggle('live', settings.config === 'turbo' ? phys.boost > 0.5 : phys.nitroOn);
    }
  } else if (G.state === 'takeoff' || G.state === 'airborne') {
    show(hud.speedo, true);
    hud.spd.textContent = String(Math.round(G.plane.kt));
    hud.unit.textContent = 'kt';
    hud.gear.textContent = G.plane.airborne ? `${Math.round(Math.max(0, G.plane.agl) * 3.281 / 10) * 10} ft` : '';
  } else if (G.state === 'exiting' || G.state === 'onfoot' || G.state === 'boarding') show(hud.speedo, false);
  if (toastTimer > 0) { toastTimer -= dt; if (toastTimer <= 0) show(hud.toast, false); }

  // ---- audio ----
  feedAudio(dt);
}

function feedAudio(dt) {
  _surfAvg.fill(0);
  let crunch = 0, slip = 0, grounded = 0, slideV = 0;
  for (const w of phys.wheels) {
    if (!w.contact) continue;
    // rubber sliding over the ground (m/s): sideways scrub past the grip peak, plus wheelspin or lock-up
    slideV += (w.front ? 0.2 : 0.5) * (w.scrubLat + 0.45 * Math.abs(w.scrubLong));
    grounded++;
    for (let k = 0; k < 7; k++) _surfAvg[k] += w.surf[k] * 0.25;
    crunch += w.props.crunch * 0.25;
    slip = Math.max(slip, Math.max(0, w.latSlip - w.props.peak) * 3 + w.longSlip);
  }
  const P = G.plane;
  const planeRolling = P && !P.airborne && P.speed > 0.5;
  const car = {
    on: phys.engineOn,
    rpm: phys.rpm,
    load: phys.load,
    thr: phys.throttle,
    slideV: planeRolling ? 0 : slideV,
    speed: planeRolling ? P.speed : (G.state === 'airborne' || G.state === 'end' ? P.speed * (G.planeView === 'cockpit' ? 0.75 : 1) : phys.speed),
    surf: planeRolling ? [0, 0, 0, 0, 0, 1, 0] : _surfAvg,
    crunch: planeRolling ? 0 : crunch,
    slip: planeRolling ? 0 : slip,
    grounded: planeRolling ? true : (G.state === 'airborne' ? false : grounded > 0),
    shiftDip: phys.shiftTimer > 0,
    config: phys.config, boost: phys.boost, nitro: phys.nitroOn ? 1 : 0, limiter: phys.limitT > 0,
    stopTc: 0.18,
  };
  // distance attenuation for the car once you walk away from it
  let envDuck = 1;
  if (G.state === 'onfoot' || G.state === 'boarding' || G.state === 'exiting') { car.speed = 0; }
  if (G.plane.on) envDuck = 0.8;
  audio.update({
    dt, car, interior: G.interior, ticking: G.ticking,
    envDuck,
    plane: { on: G.plane.on, rpm: G.plane.rpm, distance: 1 },
  });
}

const _sx = new THREE.Vector3(), _sy = new THREE.Vector3();
function placeShadow(focus, extent) {
  SH.left = -extent; SH.right = extent; SH.top = extent; SH.bottom = -extent;
  SH.updateProjectionMatrix();
  // light-space basis
  _sx.crossVectors(new THREE.Vector3(0, 1, 0), sunDir).normalize();
  _sy.crossVectors(sunDir, _sx).normalize();
  const texel = (extent * 2) / sun.shadow.mapSize.x;
  const a = Math.round(focus.dot(_sx) / texel) * texel;
  const b = Math.round(focus.dot(_sy) / texel) * texel;
  const c = focus.dot(sunDir);
  const f = new THREE.Vector3().addScaledVector(_sx, a).addScaledVector(_sy, b).addScaledVector(sunDir, c);
  sun.target.position.copy(f);
  sun.position.copy(f).addScaledVector(sunDir, 420);
  sun.target.updateMatrixWorld();
}

function exitInspect() {
  setState('title');
  rig.setMode('title', settings.reduced ? 0 : 1.2);
  show(hud.title, true);
  show(hud.inspect, false);
}

function toggleReduced() {
  settings.reduced = !settings.reduced;
  rig.reduced = settings.reduced;
  store.set('tangerine.reduced', settings.reduced ? '1' : '0');
  refreshStatus();
}

function setPaused(p) {
  if (G.paused === p) return;
  if (G.state === 'loading') return;
  G.paused = p;
  input.clear();
  show(hud.pause, p);
  $('optCarKey').style.visibility = G.state === 'title' || G.state === 'inspect' ? 'visible' : 'hidden';
  audio.setPaused(p);
  refreshStatus();
}

input.onFocusLost = () => setPaused(true);
input.onFirstGesture = () => { audio.start(); if (G.startedAudioAt < 0) G.startedAudioAt = G.time; };
$('pause').addEventListener('pointerdown', (e) => { e.stopPropagation(); });

function pausedInput() {
  if (input.pressed('recover') && G.state !== 'title' && G.state !== 'inspect') { setPaused(false); replay(); }
  else if (input.pressed('confirm') || input.pressed('pause') || input.pressed('click')) setPaused(false);
  else {
    if (input.pressed('mute')) { audio.setMuted(!audio.muted); refreshStatus(); }
    if (input.pressed('motion')) toggleReduced();
    if (input.pressed('units')) { settings.units = settings.units === 'mph' ? 'km/h' : 'mph'; store.set('tangerine.units', settings.units); refreshStatus(); }
    if (input.pressed('config') && (G.state === 'title' || G.state === 'inspect')) cycleConfig();
  }
}

// ---------------------------------------------------------------------------
// Loop with adaptive resolution

let last = performance.now();
let ema = 16.7, slowT = 0, fastT = 0, fpsT = 0, fpsFrames = 0, fpsText = '';
function loop(now) {
  if (CAPTURE) return; // frames are stepped by __tangerine.capStep
  requestAnimationFrame(loop);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.1) dt = 0.1;
  if (dt <= 0) dt = 0.001;
  const frameMs = dt * 1000;
  dt *= TIMESCALE;
  if (G.paused) { pausedInput(); input.endFrame(); renderer.render(scene, camera); return; }
  update(dt);
  input.endFrame();
  renderer.render(scene, camera);
  // adaptive pixel ratio for steady pacing
  ema = lerp(ema, frameMs, 0.05);
  if (ema > 21) { slowT += dt; fastT = 0; } else if (ema < 14) { fastT += dt; slowT = 0; } else { slowT = 0; fastT = 0; }
  if (slowT > 1.5 && pixelRatio > 0.75) { pixelRatio = Math.max(0.75, pixelRatio - 0.15); renderer.setPixelRatio(pixelRatio); renderer.setSize(innerWidth, innerHeight, false); slowT = 0; }
  if (fastT > 5 && pixelRatio < maxPR) { pixelRatio = Math.min(maxPR, pixelRatio + 0.1); renderer.setPixelRatio(pixelRatio); renderer.setSize(innerWidth, innerHeight, false); fastT = 0; }
  if (SHOW_FPS) {
    fpsFrames++; fpsT += frameMs / 1000;
    if (fpsT > 0.5) { fpsText = `${Math.round(fpsFrames / fpsT)} fps · ${pixelRatio.toFixed(2)}x`; fpsFrames = 0; fpsT = 0; refreshStatus(fpsText); }
  }
}

window.addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight, false);
});
canvas.focus();
// embedded in another page, the game only hears keys once it has been clicked
{
  const hint = $('focusHint');
  const sync = () => hint && hint.classList.toggle('hide', document.hasFocus());
  window.addEventListener('focus', sync); window.addEventListener('blur', sync);
  sync();
}

// Hooks used by the automated browser checks (read-only state + helpers)
window.__tangerine = {
  G, settings,
  // capture mode: advance n frames of 1/60 s each; optionally render and return a JPEG of the last one
  capStep(n = 1, shot = false, w = 0, h = 0) {
    for (let i = 0; i < n; i++) {
      update(1 / 60);
      input.endFrame();
      capFrame++;
    }
    if (!shot) return null;
    if (w && (canvas.width !== w || canvas.height !== h)) { renderer.setPixelRatio(1); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
    renderer.render(scene, camera);
    return canvas.toDataURL('image/jpeg', 0.92);
  },
  capMark() { return capFrame; },
  // render the logged sound calls from frame f0 on into a WAV (base64), 48 kHz stereo
  // opts: { engine: 'v001' (Sound & Slide 001, the engine in the build that was played) or 'v002' (f660a8d), for comparison; engineTrim; seed }
  async capAudio(f0, f1, opts = {}) {
    const fps = 60, sr = 48000;
    const len = Math.ceil(((f1 - f0) / fps + 0.5) * sr);
    const ctx = new OfflineAudioContext(2, len, sr);
    const a = new Audio();
    a.offline = true; a.muted = false;
    a.events = []; a.slipTrace = [];
    if (opts.seed != null) a.seed = opts.seed >>> 0;
    if (opts.engineTrim != null) a.engineTrim = opts.engineTrim;
    if (opts.engine === 'v001') a.EngineClass = (await import('../dev/engine001.js')).Engine001;
    if (opts.engine === 'v002') a.engineWorkletUrl = new URL('../dev/flat6-worklet-002.js', import.meta.url);
    a.start(ctx);
    await a.ready;
    // replay everything before f0 instantly (state such as engine on, tickers) is rebuilt by the per-frame updates
    const byFrame = new Map();
    for (const [f, k, args] of audioLog) {
      if (k === 'start' || k === 'setPaused' || k === 'setMuted') continue;
      if (f < f0 || f >= f1) continue;
      if (!byFrame.has(f)) byFrame.set(f, []);
      byFrame.get(f).push([k, args]);
    }
    const apply = (list) => { for (const [k, args] of list) a[k](...args); };
    for (const [f, list] of byFrame) {
      const t = (f - f0) / fps;
      if (t <= 0) { apply(list); continue; }
      ctx.suspend(t).then(() => { apply(list); ctx.resume(); });
    }
    const buf = await ctx.startRendering();
    // 16-bit PCM WAV
    const n = buf.length, ch = 2, bytes = 44 + n * ch * 2;
    const dv = new DataView(new ArrayBuffer(bytes));
    const wr = (o, str) => { for (let i = 0; i < str.length; i++) dv.setUint8(o + i, str.charCodeAt(i)); };
    wr(0, 'RIFF'); dv.setUint32(4, bytes - 8, true); wr(8, 'WAVE'); wr(12, 'fmt '); dv.setUint32(16, 16, true);
    dv.setUint16(20, 1, true); dv.setUint16(22, ch, true); dv.setUint32(24, sr, true); dv.setUint32(28, sr * ch * 2, true);
    dv.setUint16(32, ch * 2, true); dv.setUint16(34, 16, true); wr(36, 'data'); dv.setUint32(40, n * ch * 2, true);
    const L = buf.getChannelData(0), R = buf.getChannelData(1);
    let o = 44, peak = 0;
    for (let i = 0; i < n; i++) {
      const l = Math.max(-1, Math.min(1, L[i])), r = Math.max(-1, Math.min(1, R[i]));
      peak = Math.max(peak, Math.abs(l), Math.abs(r));
      dv.setInt16(o, l * 32767, true); dv.setInt16(o + 2, r * 32767, true); o += 4;
    }
    const u8 = new Uint8Array(dv.buffer);
    let bin = '';
    for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return { wav: btoa(bin), peak, calls: audioLog.length, events: a.events, slipTrace: a.slipTrace.filter((_, i) => i % 3 === 0) };
  },
  get phys() { return phys; },
  get audio() { return audio; },
  get fx() { return { dust, grit, camera }; },
  get pixelRatio() { return pixelRatio; },
  snapshot() {
    const q = W.queryRoute(phys.pos.x, phys.pos.z);
    return {
      state: G.state, paused: G.paused, speed: phys.speed, fwd: phys.fwdSpeed, gear: phys.gear, engineOn: phys.engineOn,
      rpm: phys.rpm, load: phys.load, maxSteer: phys.maxSteer, config: phys.config, boost: phys.boost, nitro: phys.nitro, nitroOn: phys.nitroOn,
      throttle: phys.throttle, steer: phys.steer, inputSteer: input.steer, heldKeys: [...input.held],
      x: phys.pos.x, y: phys.pos.y, z: phys.pos.z, fx: carFwd.x, fz: carFwd.z, s: q.s, d: q.d, dist: q.dist, hit: q.hit, upright: phys.upright,
      plane: { ...G.plane }, walker: { ...G.walker }, transitions: [...G.transitions], replays: G.replays,
      muted: audio.muted, reduced: settings.reduced, interior: G.interior, prompt: promptHTML.replace(/<[^>]+>/g, ''),
      driveTime: G.driveTime, seenHangar: G.seenHangar, runT: G.runT, parkedAt: G.parkedAt, airborneAt: G.airborneAt, flightT: G.flightT,
      planeView: G.planeView, camMode: rig.mode, lookBackSeen: G.lookBackSeen, cockpitVisible: plane.cockpit.visible,
      hudVisible: ['title', 'legend', 'prompt', 'toast', 'speedo', 'pause', 'end', 'inspect'].filter((k) => !hud[k].classList.contains('hide')),
      masterGain: audio.master ? audio.master.gain.value : null,
      engineGain: audio.eng ? audio.eng.out.gain.value : null,
      engineVoice: audio.eng ? audio.eng.mode || 'n/a' : 'none', engineUnderruns: audio.eng ? audio.eng.underruns ?? 0 : 0,
      planeGain: audio.pl ? audio.pl.out.gain.value : null,
      audioState: audio.ctx ? audio.ctx.state : 'none',
      route: { crest: W.STATIONS.crest, apron: W.STATIONS.apron, end: W.STATIONS.end },
    };
  },
  routeAhead(s, ahead) { const p = W.routePoint(s + ahead); return { x: p.x, z: p.z, tx: p.tx, tz: p.tz, hw: W.halfWidthAt(s + ahead), sec: W.sectionName(s + ahead) }; },
  apronTarget() { const w = W.hangarWorld(18, 17.5); return { x: w.x, z: w.z }; },
  planeDoor() { const p = planeDoorWorld(); return { x: p.x, z: p.z }; },
  hangarDoor() { return { ...W.HANGAR.doorCenter }; },
  groundAt(x, z) { return W.heightAt(x, z); },
  // test-only: place the car on the route (used for screenshots / quick checks, never in play)
  collidersNear(x, z) { return land.colliders.near(x, z).map((c) => ({ ...c })); },
  place(s, speed = 0) {
    const rp = W.routePoint(s);
    const on = phys.engineOn;
    phys.reset(new THREE.Vector3(rp.x, 0, rp.z), Math.atan2(-rp.tx, -rp.tz));
    phys.engineOn = on; phys.gear = on ? 2 : 1;
    phys.vel.set(rp.tx * speed, 0, rp.tz * speed);
    for (const w of phys.wheels) w.spinVel = speed / CAR.wheelR;
    rig.focusInit = false;
    G.lastSafeS = s;
  },
};

init().catch((e) => {
  const el = $('err');
  el.style.display = 'block';
  el.textContent = String(e && e.stack ? e.stack : e);
});
