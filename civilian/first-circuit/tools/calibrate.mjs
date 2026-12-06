// Compares the flight model's steady-state performance with the handbook reference
// values in src/aircraft.js. Run:  node civilian/first-circuit/tools/calibrate.mjs
// Exit code 1 if any check falls outside its tolerance.
//
// IMPORTANT: the "target" column is only as good as the provenance of each value.
// Most targets are HANDBOOK_RECALLED (not checked against a physical POH this session).

import { solveTrim, stallAlpha, CLMAX, FIELD_ELEVATION_M, rpmFor } from '../src/flight-model.js';
import { HANDBOOK, MODEL, KT, LB, v } from '../src/aircraft.js';
import { STALL_HORN_MARGIN_RAD } from '../src/scenario.js';

const SL = -FIELD_ELEVATION_M;             // local y at sea level
const M2550 = 2550 * LB, MSIM = v(MODEL.massLb) * LB;
const deg = (r) => r * 180 / Math.PI;

function gammaForPower(target, casKt, flaps, massKg, y) {
  let lo = -20, hi = 25;
  const p = (g) => solveTrim({ casKt, gammaDeg: g, flaps, massKg, y });
  if (!p(lo).alpha) return null;
  for (let i = 0; i < 70; i++) {
    const mid = (lo + hi) / 2, t = p(mid);
    if (t.power === undefined) { hi = mid; continue; }
    if (t.power > target) hi = mid; else lo = mid;
  }
  const g = (lo + hi) / 2;
  return { gamma: g, trim: p(g) };
}

function minTrimSpeed(flaps, massKg, y) {
  let lo = 20, hi = 90;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    const t = solveTrim({ casKt: mid, gammaDeg: -4, flaps, massKg, y });
    if (t.reason === 'below stall speed') lo = mid; else hi = mid;
  }
  return hi;
}

const rows = [];
const check = (name, model, target, tol, provenance, unit = '') => {
  const ok = Array.isArray(target) ? model >= target[0] - tol && model <= target[1] + tol : Math.abs(model - target) <= tol;
  rows.push({ name, model: `${model.toFixed(1)}${unit}`, target: `${Array.isArray(target) ? target.join('–') : target}${unit}`, tol: `±${tol}`, provenance, ok });
};

// 1. Stall speeds (1 g, wings level, 2550 lb, sea level)
for (const [f, key] of [[0, 'stallKcasFlaps0'], [10, 'stallKcasFlaps10'], [30, 'stallKcasFlaps30']]) {
  check(`Stall speed, flaps ${f}° (KCAS)`, minTrimSpeed(f, M2550, SL), v(HANDBOOK[key]), 1.5, HANDBOOK[key].provenance);
}

// 2. Best glide (idle power, flaps up, 2550 lb, sea level)
let best = { ratio: 0 };
for (let kt = 55; kt <= 90; kt += 0.5) {
  const g = gammaForPower(0, kt, 0, M2550, SL);
  if (!g) continue;
  const ratio = 1 / Math.tan(-g.gamma * Math.PI / 180);
  if (ratio > best.ratio) best = { ratio, kt };
}
check('Best glide speed (KCAS)', best.kt, v(HANDBOOK.bestGlideKias2550), 5, HANDBOOK.bestGlideKias2550.provenance);
check('Glide ratio (idle)', best.ratio, v(HANDBOOK.glideRatio), 0.8, HANDBOOK.glideRatio.provenance);

// 3. Best rate of climb (full power, flaps up, 2550 lb, sea level)
let vy = { roc: -1e9 };
for (let kt = 55; kt <= 95; kt += 0.5) {
  const g = gammaForPower(1, kt, 0, M2550, SL);
  if (!g) continue;
  const roc = g.trim.tas * Math.sin(g.gamma * Math.PI / 180) / 0.3048 * 60;
  if (roc > vy.roc) vy = { roc, kt };
}
check('Vy (KCAS)', vy.kt, v(HANDBOOK.vyKias), 6, HANDBOOK.vyKias.provenance);
check('Max rate of climb (fpm)', vy.roc, v(HANDBOOK.rocSeaLevelFpm2550), 60, HANDBOOK.rocSeaLevelFpm2550.provenance);

// 4. Full-throttle level speed (information only; the POH quotes speeds at altitude/RPM)
let vmax = 0;
for (let kt = 80; kt <= 150; kt += 0.5) { const t = solveTrim({ casKt: kt, gammaDeg: 0, flaps: 0, massKg: M2550, y: SL }); if (t.power <= 1) vmax = kt; }

// 5. Approach used by the prototype: 65 KCAS, flaps 30, 3° path, 2400 lb, field elevation
const app = solveTrim({ casKt: 65, gammaDeg: -3, flaps: 30, massKg: MSIM, y: 200 });

// 6. Balked landing climb (full power): flaps 20 and flaps 30 at 60 KCAS, 2400 lb
const balk20 = gammaForPower(1, 60, 20, MSIM, 0);
const balk30 = gammaForPower(1, 60, 30, MSIM, 0);
const roc = (g) => g.trim.tas * Math.sin(g.gamma * Math.PI / 180) / 0.3048 * 60;

// 7. Stall warning margin at 1 g (2550 lb): CAS at which the horn starts vs stall CAS
const hornSpeed = (flaps) => {
  const target = stallAlpha(flaps) - STALL_HORN_MARGIN_RAD;
  let lo = 30, hi = 100;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; const t = solveTrim({ casKt: mid, gammaDeg: -3, flaps, massKg: M2550, y: SL }); if (!t.alpha || t.alpha > target) lo = mid; else hi = mid; }
  return hi;
};
for (const f of [0, 30]) {
  const margin = hornSpeed(f) - minTrimSpeed(f, M2550, SL);
  check(`Stall horn margin, flaps ${f}° (kt)`, margin, v(HANDBOOK.stallWarningKtAbove), 0.5, HANDBOOK.stallWarningKtAbove.provenance);
}

console.log('\nFirst Circuit — Cessna 172S model vs handbook reference values\n');
console.table(rows.map(r => ({ check: r.name, model: r.model, target: r.target, tolerance: r.tol, 'target source': r.provenance, pass: r.ok ? 'yes' : 'NO' })));
console.log('Derived CLmax by flap setting:', Object.fromEntries(Object.entries(CLMAX).map(([k, x]) => [k, +x.toFixed(2)])));
console.log('Stall body-axis AOA (deg):', [0, 10, 20, 30].map(f => `${f}°: ${deg(stallAlpha(f)).toFixed(1)}`).join('  '));
console.log(`Full-throttle level speed, sea level, 2550 lb: ~${vmax.toFixed(0)} KCAS (information only)`);
console.log(`Prototype approach (65 KCAS, flaps 30, 3°, 2400 lb): power ${(app.power * 100).toFixed(0)}% lever, ~${rpmFor(app.power, app.tas).toFixed(0)} RPM (cosmetic), AOA ${deg(app.alpha).toFixed(1)}°, pitch ${(deg(app.alpha) - 3).toFixed(1)}°, elevator trim ${app.elevator.toFixed(2)}`);
console.log(`Balked-landing climb at 60 KCAS full power, 2400 lb: flaps 20 ≈ ${roc(balk20).toFixed(0)} fpm, flaps 30 ≈ ${roc(balk30).toFixed(0)} fpm (no handbook figure available to compare)`);
const failed = rows.filter(r => !r.ok);
console.log(failed.length ? `\n${failed.length} check(s) outside tolerance.` : '\nAll checks within tolerance of the reference values (which themselves still need POH verification).');
process.exit(failed.length ? 1 : 0);
