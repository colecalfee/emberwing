// Emberwing / First Circuit: an unarmed civilian approach prototype.
import * as THREE from '../../../vendor/three.module.js';
import { createWorld } from './world.js';
import { createCockpit } from './cockpit.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { createSession, advance, observe, DT, SCENARIOS, STALL_HORN_MARGIN_RAD, eyeWorld } from './scenario.js';
import { FIELD_ELEVATION_M, EYE_OFFSET } from './flight-model.js';
import { FT } from './aircraft.js';

const params = new URLSearchParams(location.search);
const CAPTURE = params.has('capture');
const $ = (id) => document.getElementById(id);

// ---------- renderer / scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', logarithmicDepthBuffer: true, preserveDrawingBuffer: CAPTURE });
renderer.setPixelRatio(CAPTURE ? 1 : Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.domElement.id = 'view';
document.body.prepend(renderer.domElement);

const world = createWorld({ renderer });
const scene = world.scene;
const aircraft = new THREE.Group(); scene.add(aircraft);
const cockpit = createCockpit(); aircraft.add(cockpit.group);
const camera = new THREE.PerspectiveCamera(46, innerWidth / innerHeight, 0.05, 60000);
const head = new THREE.Group(); head.position.set(...EYE_OFFSET); head.rotation.x = 0;
aircraft.add(head); head.add(camera);
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

const audio = createAudio();

// ---------- state ----------
let scenario = params.get('scenario') === 'shift' || params.get('scenario') === '2' ? 'shift' : 'calm';
let S = null, mode = 'title', acc = 0, lastObs = null, debriefShown = false, toastT = 0, shake = 0;

const input = createInput(renderer.domElement, {
  indicator: $('yoke'),
  onFlap: (d) => { if (!S || mode !== 'flying') return; const n = [0, 10, 20, 30]; const i = n.indexOf(S.state.flapTarget); S.state.flapTarget = n[Math.max(0, Math.min(3, (i < 0 ? 0 : i) + d))]; },
  onKey: (k) => {
    audio.start();
    if (k === '1') begin('calm'); else if (k === '2') begin('shift');
    else if (k === 'r' && S) begin(scenario);
    else if (k === 'Enter' && mode === 'title') begin(scenario);
    else if (k === 'Escape') toTitle();
    else if ((k === 'p' || k === ' ') && (mode === 'flying' || mode === 'paused')) setMode(mode === 'flying' ? 'paused' : 'flying');
    else if (k === 'm') audio.setMuted(!audio.muted);
  },
});
renderer.domElement.addEventListener('pointerdown', () => audio.start());
document.querySelectorAll('[data-scenario]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); audio.start(); begin(b.dataset.scenario); }));
$('again').addEventListener('click', () => begin(scenario));
$('menu').addEventListener('click', () => toTitle());

function setMode(m) { mode = m; document.body.dataset.mode = m; }
function load(scn) {
  scenario = scn; S = createSession(scn); acc = 0; debriefShown = false; toastT = 0; shake = 0;
  lastObs = observe(S.state, S.wind);
  world.reset(S.wind);
  input.reset();
  $('status').textContent = `FIRST CIRCUIT  ·  ${SCENARIOS[scn].number}  ${SCENARIOS[scn].title}`;
  $('awos').textContent = SCENARIOS[scn].awos;
  $('debrief').hidden = true; $('toast').hidden = true;
  syncVisuals(0);
}
function begin(scn) { load(scn); setMode('flying'); }
function toTitle() { load(scenario); setMode('title'); }

// ---------- simulation ----------
function simStep() {
  const c = input.command(DT);
  const s = S.state;
  if (S.phase === 'approach' || S.phase === 'goaround' || (S.phase === 'ended' && S.outcome === 'goaround')) {
    s.throttle = Math.max(0, Math.min(1, s.throttle + c.throttleDelta));
    s.trim = Math.max(-0.6, Math.min(0.6, s.trim + c.trimDelta));
  }
  const before = S.phase;
  lastObs = advance(S, c);
  if (before !== 'rollout' && S.phase === 'rollout') { audio.thump(Math.min(1.5, 0.4 + S.touchdown.sink / 500)); shake = 0.6; }
  if (before !== 'ended' && S.phase === 'ended' && S.outcome === 'accident') { audio.thump(2); shake = 1.2; }
  if (S.events.length && S.events[S.events.length - 1].type === 'goaround' && !S.events[S.events.length - 1].shown) {
    S.events[S.events.length - 1].shown = true; toast('GO-AROUND');
  }
}
function toast(text) { const t = $('toast'); t.textContent = text; t.hidden = false; toastT = 2.8; }

// ---------- visuals ----------
const panelState = { force: true };
function syncVisuals(frameDt) {
  const s = S.state, o = lastObs;
  aircraft.position.set(...s.pos);
  aircraft.quaternion.set(...s.q);
  // small, physical camera motion: stall buffet, turbulence, wheel contact
  const buffet = o.stallMargin < 0.04 && S.phase !== 'rollout' ? Math.min(1, (0.04 - o.stallMargin) / 0.06) : 0;
  shake = Math.max(0, shake - frameDt * 1.6);
  const amp = 0.0025 * buffet + 0.004 * shake;
  head.rotation.z = Math.sin(s.t * 31) * amp; head.rotation.x = Math.sin(s.t * 27 + 1) * amp;
  aircraft.updateMatrixWorld(true);

  const turnRate = s.w[2] * Math.cos(o.bank) + s.w[1] * Math.sin(o.bank);
  Object.assign(panelState, {
    cas: o.cas, pitch: o.pitch, bank: o.bank, altFt: (FIELD_ELEVATION_M + s.pos[1] - 1.0) / FT, heading: o.heading,
    vsFpm: o.vsFpm, rpm: o.rpm, flaps: s.flaps, flapTarget: s.flapTarget, throttle: s.throttle, trim: s.trim,
    turnRate, slip: -o.beta * 4,
  });
  cockpit.update(panelState); panelState.force = false;

  const eye = eyeWorld(s);
  world.update({ t: s.t, dt: frameDt, eye, wind: S.wind, camera, viewportH: renderer.domElement.height });
  renderer.render(scene, camera);

  const horn = S.phase === 'approach' || S.phase === 'goaround' || (S.phase === 'ended' && S.outcome === 'goaround')
    ? (o.stallMargin < STALL_HORN_MARGIN_RAD ? Math.min(1, (STALL_HORN_MARGIN_RAD - o.stallMargin) / 0.02 + 0.5) : 0) : 0;
  audio.update({ rpm: o.rpm, power: s.power, tas: o.tas, horn: mode === 'flying' ? horn : 0, active: mode !== 'title' });

  if (toastT > 0) { toastT -= frameDt; if (toastT <= 0) $('toast').hidden = true; }
  if (S.phase === 'ended' && !debriefShown && s.t - S.endedT > (S.outcome === 'goaround' ? 0.6 : 1.4)) showDebrief();
}

function showDebrief() {
  debriefShown = true;
  const d = S.debrief;
  $('dTitle').textContent = d.title; $('dSub').textContent = d.subtitle;
  const ul = $('dLines'); ul.innerHTML = '';
  d.lines.forEach((l) => { const li = document.createElement('li'); li.textContent = l; ul.appendChild(li); });
  $('debrief').hidden = false; $('debrief').dataset.outcome = S.outcome;
}

// Adaptive resolution: if frames are slow (e.g. a Retina display on an integrated GPU),
// step the render resolution down toward 1x. Never changes the simulation.
const quality = { ratio: renderer.getPixelRatio(), sum: 0, n: 0, cooldown: 120 };
function adaptQuality(dt) {
  if (CAPTURE || quality.ratio <= 1) return;
  if (quality.cooldown > 0) { quality.cooldown--; return; }
  quality.sum += dt; quality.n++;
  if (quality.n >= 90) {
    const avg = quality.sum / quality.n; quality.sum = 0; quality.n = 0;
    if (avg > 0.022) { quality.ratio = Math.max(1, quality.ratio - 0.25); renderer.setPixelRatio(quality.ratio); renderer.setSize(innerWidth, innerHeight); quality.cooldown = 60; }
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  adaptQuality(dt);
  if (mode === 'flying') { acc += dt; let n = 0; while (acc >= DT && n < 24) { simStep(); acc -= DT; n++; } }
  syncVisuals(mode === 'flying' ? dt : 0);
  requestAnimationFrame(frame);
}

load(scenario);
setMode('title');
if (!CAPTURE) requestAnimationFrame(frame);

// ---------- hooks for automated checks and the review capture (inert in normal play) ----------
window.__fc = {
  ready: true,
  begin: (scn) => begin(scn),
  title: () => toTitle(),
  // advance simulated time by `seconds` in fixed steps, then render one frame
  frame: (seconds, render = true) => {
    const n = Math.round(seconds / DT);
    for (let i = 0; i < n; i++) if (mode === 'flying') simStep();
    if (render) syncVisuals(seconds);
    return window.__fc.obs();
  },
  obs: () => ({ ...lastObs, phase: S.phase, outcome: S.outcome, mode, shiftStart: S.wind.shiftStart, ctl: { ...S.state.ctl }, trim: S.state.trim, debrief: S.debrief || null, debriefShown, drag: input.drag.active }),
  command: () => input.command(0),
  world: () => world.debug(),
};
