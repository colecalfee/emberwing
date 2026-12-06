// Left-seat cockpit of a high-wing trainer: glareshield, a sliver of white cowl,
// the wet compass, and a dim six-pack panel drawn live. Instrument markings use
// the handbook-recalled 172S airspeed limits (see aircraft.js).

import * as THREE from '../../../vendor/three.module.js';
import { HANDBOOK, MODEL, v } from './aircraft.js';
import { FIELD_ELEVATION_M } from './flight-model.js';

const E = v(MODEL.eye); // eye position relative to CG (body axes)

export function createCockpit() {
  const g = new THREE.Group();
  // interior surfaces are in the shade of the wing and roof: unlit, near-black silhouettes
  const matte = new THREE.MeshBasicMaterial({ color: 0x0f1012 });
  const trim = new THREE.MeshBasicMaterial({ color: 0x18191c });
  const cowlPaint = new THREE.MeshStandardMaterial({ color: 0xbdbab3, roughness: 0.5, metalness: 0.05 });
  [matte, trim, cowlPaint].forEach((m) => { m.fog = false; });

  const ex = E[0], ey = E[1], ez = E[2];
  // Geometry is laid out from the pilot's eye: dy below eye level, dz forward (negative).
  // Glareshield top ~9-13° below eye level, cowl nose just visible over it.
  cowlPaint.envMapIntensity = 0.5;
  const PW = 1.24, PH = 0.36, PX0 = -0.62; // panel spans the cabin width (CG-relative x)
  const canvas = document.createElement('canvas'); canvas.width = 2048; canvas.height = Math.round(2048 * PH / PW);
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const panelMat = new THREE.MeshBasicMaterial({ map: tex, fog: false, toneMapped: true, color: 0xcfcac0 });
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), panelMat);
  const panelTopY = ey - 0.18, panelZ = ez - 0.67;
  panel.position.set(PX0 + PW / 2, panelTopY - PH / 2, panelZ);
  panel.rotation.x = -0.1;
  g.add(panel);

  const gs = new THREE.Mesh(new THREE.BoxGeometry(PW + 0.04, 0.03, 0.20), matte);
  gs.position.set(PX0 + PW / 2, ey - 0.17 - 0.015, ez - 0.66 - 0.10); g.add(gs);
  const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, PW + 0.04, 10), trim);
  lip.rotation.z = Math.PI / 2; lip.position.set(PX0 + PW / 2, ey - 0.176, ez - 0.655); g.add(lip);
  const lower = new THREE.Mesh(new THREE.BoxGeometry(PW + 0.3, 0.6, 0.05), matte); lower.position.set(PX0 + PW / 2, panelTopY - PH - 0.3, panelZ + 0.03); g.add(lower);
  const wallL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.7, 1.4), matte); wallL.position.set(PX0 - 0.02, ey - 0.52, ez - 0.25); g.add(wallL);
  const sill = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 1.3), trim); sill.position.set(PX0 - 0.01, ey - 0.18, ez - 0.25); g.add(sill);

  // cowl: lofted half-ellipse from the windshield base to the spinner
  {
    const nT = 18, nA = 24, pos = [], idx = [];
    for (let i = 0; i <= nT; i++) {
      const t = i / nT, w = 0.5 - 0.2 * t * t, h = 0.21 - 0.08 * t, cy = ey - 0.45 - 0.08 * t, z = ez - 0.86 - 1.64 * t;
      for (let j = 0; j <= nA; j++) { const a = Math.PI * j / nA; pos.push(Math.cos(a) * w, cy + Math.sin(a) * h, z); }
    }
    for (let i = 0; i < nT; i++) for (let j = 0; j < nA; j++) { const k = i * (nA + 1) + j; idx.push(k, k + nA + 1, k + 1, k + 1, k + nA + 1, k + nA + 2); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo, cowlPaint));
    const spinner = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 10), cowlPaint);
    spinner.scale.set(1, 1, 1.5); spinner.position.set(0, ey - 0.53, ez - 2.6); g.add(spinner);
  }

  // windshield posts (thin, slanted) and the wet compass at the top of the windshield
  const strut = (a, b, r, mat) => {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), mid = A.clone().add(B).multiplyScalar(0.5);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, A.distanceTo(B), 8), mat);
    m.position.copy(mid); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()); g.add(m); return m;
  };
  strut([PX0 + 0.03, ey - 0.17, ez - 0.86], [PX0 + 0.01, ey + 0.42, ez - 0.36], 0.019, matte);
  strut([-PX0 - 0.03, ey - 0.17, ez - 0.86], [-PX0 - 0.01, ey + 0.42, ez - 0.36], 0.019, matte);
  const compass = new THREE.Group();
  const cbody = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.06, 0.07), matte); compass.add(cbody);
  const cardCanvas = document.createElement('canvas'); cardCanvas.width = 256; cardCanvas.height = 64;
  const cardCtx = cardCanvas.getContext('2d');
  const cardTex = new THREE.CanvasTexture(cardCanvas); cardTex.colorSpace = THREE.SRGBColorSpace;
  const card = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.022), new THREE.MeshBasicMaterial({ map: cardTex, fog: false, color: 0xbdb8ae }));
  card.position.z = 0.0355; compass.add(card);
  const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.08, 0.02), matte); stalk.position.y = 0.07; compass.add(stalk);
  compass.position.set(0.08, ey + 0.15, ez - 0.66); compass.scale.setScalar(0.48); g.add(compass);

  // ---------- instruments ----------
  const px = (xm) => (xm - PX0) / PW * canvas.width;
  const py = (ym) => (panelTopY - ym) / PH * canvas.height;
  const R = 0.04 / PW * canvas.width; // instrument radius
  const col = { face: '#0d0e10', ink: '#dedbd0', dim: '#8d8b84', white: '#e9e6dc', green: '#3f9a5a', yellow: '#d4b13c', red: '#d2412f', panel: '#1b1c1f' };
  const top = py(ey - 0.226), bot = py(ey - 0.34);
  const cx = [px(ex - 0.10), px(ex), px(ex + 0.10)];

  function bezel(x, y) {
    ctx.fillStyle = '#060607'; ctx.beginPath(); ctx.arc(x, y, R * 1.12, 0, 7); ctx.fill();
    ctx.fillStyle = col.face; ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.fill();
  }
  function ticks(x, y, a0, a1, n, len, w, color) {
    ctx.strokeStyle = color; ctx.lineWidth = w;
    for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * R * 0.92, y + Math.sin(a) * R * 0.92); ctx.lineTo(x + Math.cos(a) * R * (0.92 - len), y + Math.sin(a) * R * (0.92 - len)); ctx.stroke(); }
  }
  function needle(x, y, a, len, w, color = col.white) {
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * R * 0.12, y - Math.sin(a) * R * 0.12); ctx.lineTo(x + Math.cos(a) * R * len, y + Math.sin(a) * R * len); ctx.stroke();
    ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(x, y, R * 0.07, 0, 7); ctx.fill();
  }
  function label(x, y, text, size = 0.13, color = col.dim) { ctx.fillStyle = color; ctx.font = `500 ${Math.round(R * size * 2)}px ui-monospace, Menlo, monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y); }
  function arc(x, y, r0, a0, a1, w, color) { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'butt'; ctx.beginPath(); ctx.arc(x, y, r0, a0, a1); ctx.stroke(); }

  // airspeed: 0..160 kt over ~320°
  const asiA = (kt) => -Math.PI / 2 + Math.max(0, Math.min(170, kt)) / 170 * Math.PI * 1.82;
  function drawASI(x, y, kt) {
    bezel(x, y);
    const vso = 40, vfe = v(HANDBOOK.vfe30Kias), vs1 = 48, vno = v(HANDBOOK.vnoKias), vne = v(HANDBOOK.vneKias);
    arc(x, y, R * 0.83, asiA(vso), asiA(vfe), R * 0.07, col.white);
    arc(x, y, R * 0.9, asiA(vs1), asiA(vno), R * 0.07, col.green);
    arc(x, y, R * 0.9, asiA(vno), asiA(vne), R * 0.07, col.yellow);
    ticks(x, y, asiA(vne) - 0.005, asiA(vne) + 0.005, 1, 0.2, R * 0.05, col.red);
    for (let k = 40; k <= 160; k += 10) { ticks(x, y, asiA(k), asiA(k), 0, k % 20 ? 0.1 : 0.17, R * 0.025, col.ink); if (k % 20 === 0) label(x + Math.cos(asiA(k)) * R * 0.6, y + Math.sin(asiA(k)) * R * 0.6, String(k), 0.13, col.ink); }
    label(x, y + R * 0.32, 'KNOTS', 0.08); label(x, y - R * 0.3, 'AIRSPEED', 0.07);
    needle(x, y, asiA(kt), 0.85, R * 0.06);
  }
  function drawALT(x, y, ftMsl) {
    bezel(x, y);
    for (let k = 0; k < 50; k++) { const a = -Math.PI / 2 + k / 50 * Math.PI * 2; ticks(x, y, a, a, 0, k % 5 ? 0.08 : 0.16, R * 0.025, col.ink); }
    for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k / 10 * Math.PI * 2; label(x + Math.cos(a) * R * 0.62, y + Math.sin(a) * R * 0.62, String(k), 0.15, col.ink); }
    label(x, y + R * 0.3, 'ALT', 0.08);
    needle(x, y, -Math.PI / 2 + (ftMsl / 10000) * Math.PI * 2, 0.45, R * 0.09);
    needle(x, y, -Math.PI / 2 + ((ftMsl % 1000) / 1000) * Math.PI * 2, 0.86, R * 0.05);
  }
  function drawVSI(x, y, fpm) {
    bezel(x, y);
    const a = (f) => Math.PI + Math.max(-2000, Math.min(2000, f)) / 2000 * Math.PI * 0.86;
    for (let f = -2000; f <= 2000; f += 500) { ticks(x, y, a(f), a(f), 0, 0.15, R * 0.025, col.ink); if (f % 1000 === 0) label(x + Math.cos(a(f)) * R * 0.6, y + Math.sin(a(f)) * R * 0.6, String(Math.abs(f / 100)), 0.13, col.ink); }
    label(x + R * 0.2, y - R * 0.3, 'UP', 0.07); label(x + R * 0.2, y + R * 0.3, 'DN', 0.07);
    needle(x, y, a(fpm), 0.85, R * 0.06);
  }
  function drawAI(x, y, pitch, bank) {
    ctx.save(); bezel(x, y); ctx.beginPath(); ctx.arc(x, y, R * 0.98, 0, 7); ctx.clip();
    ctx.translate(x, y); ctx.rotate(-bank);
    const off = pitch * 180 / Math.PI * R * 0.045;
    ctx.fillStyle = '#2b4a6e'; ctx.fillRect(-R * 2, -R * 2 + off, R * 4, R * 2);
    ctx.fillStyle = '#5a3e28'; ctx.fillRect(-R * 2, off, R * 4, R * 2);
    ctx.strokeStyle = col.white; ctx.lineWidth = R * 0.03; ctx.beginPath(); ctx.moveTo(-R, off); ctx.lineTo(R, off); ctx.stroke();
    for (const p of [-10, -5, 5, 10]) { const yy = off - p * R * 0.045; const w = Math.abs(p) === 10 ? R * 0.32 : R * 0.16; ctx.lineWidth = R * 0.02; ctx.beginPath(); ctx.moveTo(-w, yy); ctx.lineTo(w, yy); ctx.stroke(); }
    ctx.restore();
    ctx.strokeStyle = '#e6a64a'; ctx.lineWidth = R * 0.06; ctx.beginPath(); ctx.moveTo(x - R * 0.5, y); ctx.lineTo(x - R * 0.15, y); ctx.lineTo(x - R * 0.08, y + R * 0.08); ctx.moveTo(x + R * 0.5, y); ctx.lineTo(x + R * 0.15, y); ctx.lineTo(x + R * 0.08, y + R * 0.08); ctx.stroke();
    ctx.save(); ctx.translate(x, y); ctx.rotate(-bank); ctx.fillStyle = col.white; ctx.beginPath(); ctx.moveTo(0, -R * 0.9); ctx.lineTo(-R * 0.06, -R * 0.78); ctx.lineTo(R * 0.06, -R * 0.78); ctx.fill(); ctx.restore();
  }
  function drawTC(x, y, turnRate, slip) {
    bezel(x, y);
    label(x, y - R * 0.45, 'L          R', 0.11, col.ink);
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.max(-0.5, Math.min(0.5, turnRate / 0.0524 * 0.26)));
    ctx.strokeStyle = col.white; ctx.lineWidth = R * 0.05; ctx.beginPath(); ctx.moveTo(-R * 0.7, 0); ctx.lineTo(R * 0.7, 0); ctx.stroke(); ctx.restore();
    ctx.strokeStyle = col.dim; ctx.lineWidth = R * 0.02; ctx.strokeRect(x - R * 0.45, y + R * 0.38, R * 0.9, R * 0.2);
    ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(x + Math.max(-0.4, Math.min(0.4, slip)) * R, y + R * 0.48, R * 0.08, 0, 7); ctx.fill();
    ctx.strokeStyle = col.ink; ctx.beginPath(); ctx.arc(x + Math.max(-0.4, Math.min(0.4, slip)) * R, y + R * 0.48, R * 0.08, 0, 7); ctx.stroke();
    label(x, y + R * 0.22, 'TURN COORD', 0.065);
  }
  function drawHI(x, y, hdg) {
    bezel(x, y);
    ctx.save(); ctx.translate(x, y); ctx.rotate(-hdg * Math.PI / 180);
    for (let k = 0; k < 72; k++) { const a = k / 72 * Math.PI * 2 - Math.PI / 2; const l = k % 2 ? 0.08 : 0.15; ctx.strokeStyle = col.ink; ctx.lineWidth = R * 0.02; ctx.beginPath(); ctx.moveTo(Math.cos(a) * R * 0.9, Math.sin(a) * R * 0.9); ctx.lineTo(Math.cos(a) * R * (0.9 - l), Math.sin(a) * R * (0.9 - l)); ctx.stroke(); }
    const names = ['N', '3', '6', 'E', '12', '15', 'S', '21', '24', 'W', '30', '33'];
    names.forEach((nm, k) => { const a = k / 12 * Math.PI * 2; ctx.save(); ctx.rotate(a); label(0, -R * 0.6, nm, 0.12, col.ink); ctx.restore(); });
    ctx.restore();
    ctx.fillStyle = '#e6a64a'; ctx.beginPath(); ctx.moveTo(x, y - R * 0.95); ctx.lineTo(x - R * 0.06, y - R * 0.8); ctx.lineTo(x + R * 0.06, y - R * 0.8); ctx.fill();
    ctx.strokeStyle = '#e6a64a'; ctx.lineWidth = R * 0.04; ctx.beginPath(); ctx.moveTo(x, y - R * 0.5); ctx.lineTo(x, y + R * 0.5); ctx.moveTo(x - R * 0.3, y); ctx.lineTo(x + R * 0.3, y); ctx.stroke();
  }
  function drawTach(x, y, rpm) {
    bezel(x, y);
    const a = (r) => Math.PI * 0.8 + Math.max(0, Math.min(3500, r)) / 3500 * Math.PI * 1.4;
    arc(x, y, R * 0.88, a(2100), a(2700), R * 0.07, col.green);
    ticks(x, y, a(2700), a(2700), 0, 0.22, R * 0.05, col.red);
    for (let r = 0; r <= 3500; r += 500) { ticks(x, y, a(r), a(r), 0, 0.14, R * 0.025, col.ink); label(x + Math.cos(a(r)) * R * 0.6, y + Math.sin(a(r)) * R * 0.6, String(r / 100), 0.12, col.ink); }
    label(x, y + R * 0.35, 'RPM', 0.08);
    needle(x, y, a(rpm), 0.85, R * 0.06);
  }
  function drawFlapsThrottle(x, y, flaps, flapTarget, throttle, trimPos) {
    // flap indicator
    ctx.fillStyle = '#0c0d0f'; ctx.fillRect(x - R * 0.35, y - R * 0.9, R * 0.7, R * 1.8);
    label(x, y - R * 1.05, 'FLAPS', 0.1);
    [0, 10, 20, 30].forEach((f) => { const yy = y - R * 0.75 + f / 30 * R * 1.5; label(x - R * 0.55, yy, String(f), 0.1, col.dim); ctx.fillStyle = '#444'; ctx.fillRect(x - R * 0.2, yy - 1, R * 0.4, 2); });
    const yy = y - R * 0.75 + flaps / 30 * R * 1.5;
    ctx.fillStyle = col.white; ctx.fillRect(x - R * 0.28, yy - R * 0.05, R * 0.56, R * 0.1);
    const yt = y - R * 0.75 + flapTarget / 30 * R * 1.5;
    ctx.strokeStyle = '#e6a64a'; ctx.lineWidth = 3; ctx.strokeRect(x - R * 0.32, yt - R * 0.07, R * 0.64, R * 0.14);
    // throttle travel
    const tx = x + R * 1.3;
    ctx.fillStyle = '#0c0d0f'; ctx.fillRect(tx - R * 0.12, y - R * 0.9, R * 0.24, R * 1.8);
    label(tx, y - R * 1.05, 'THR', 0.1);
    const ty = y + R * 0.85 - throttle * R * 1.7;
    ctx.fillStyle = '#1d1d20'; ctx.beginPath(); ctx.arc(tx, ty, R * 0.2, 0, 7); ctx.fill(); ctx.strokeStyle = col.ink; ctx.lineWidth = 2; ctx.stroke();
    // trim
    const rx = tx + R * 0.9;
    ctx.fillStyle = '#0c0d0f'; ctx.fillRect(rx - R * 0.08, y - R * 0.6, R * 0.16, R * 1.2);
    label(rx, y - R * 0.78, 'TRIM', 0.08);
    const ry = y - Math.max(-1, Math.min(1, trimPos)) * R * 0.55;
    ctx.fillStyle = col.ink; ctx.fillRect(rx - R * 0.14, ry - 2, R * 0.28, 4);
  }

  function drawPanel(st) {
    ctx.fillStyle = col.panel; ctx.fillRect(0, 0, canvas.width, canvas.height);
    // panel grain
    ctx.fillStyle = '#16171a'; ctx.fillRect(0, canvas.height * 0.72, canvas.width, canvas.height * 0.28);
    drawASI(cx[0], top, st.cas); drawAI(cx[1], top, st.pitch, st.bank); drawALT(cx[2], top, st.altFt);
    drawTC(cx[0], bot, st.turnRate, st.slip); drawHI(cx[1], bot, st.heading); drawVSI(cx[2], bot, st.vsFpm);
    drawTach(px(ex + 0.215), top, st.rpm);
    drawFlapsThrottle(px(ex + 0.33), top, st.flaps, st.flapTarget, st.throttle, st.trim);
    // radio stack (dark)
    ctx.fillStyle = '#141518'; ctx.fillRect(px(0.2), py(ey - 0.18), px(0.5) - px(0.2), py(ey - 0.36) - py(ey - 0.18));
    ctx.fillStyle = '#3c6e4a'; ctx.font = `500 ${Math.round(R * 0.22)}px ui-monospace, Menlo, monospace`; ctx.textAlign = 'left';
    ctx.globalAlpha = 0.5; ctx.fillText('COM 122.80  CTAF', px(0.22), py(ey - 0.205)); ctx.globalAlpha = 1;
    // stall warning lamp-free: the horn is audible; show nothing else
    tex.needsUpdate = true;
  }

  function drawCompass(hdg) {
    cardCtx.fillStyle = '#e6e1d4'; cardCtx.fillRect(0, 0, 256, 64);
    cardCtx.fillStyle = '#111'; cardCtx.font = '600 22px ui-monospace, Menlo, monospace'; cardCtx.textAlign = 'center';
    for (let d = -60; d <= 60; d += 5) {
      const h = Math.round(hdg / 5) * 5 + d; const x = 128 + (h - hdg) * 3.2;
      const hh = ((h % 360) + 360) % 360;
      cardCtx.fillRect(x - 1, 0, 2, hh % 10 ? 10 : 16);
      if (hh % 30 === 0) cardCtx.fillText({ 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[hh] || String(hh / 10), x, 46);
    }
    cardCtx.fillStyle = '#c33'; cardCtx.fillRect(127, 0, 2, 64);
    cardTex.needsUpdate = true;
  }

  let frame = 0;
  function update(st) {
    if (frame++ % 2 === 0 || st.force) { drawPanel(st); drawCompass(st.heading); }
  }
  return { group: g, update, fieldElevationFt: FIELD_ELEVATION_M / 0.3048 };
}
