// Copied unchanged from Emberwing / First Circuit (branch claude/emberwing-civilian-prototype-jrpr9b,
// commit 3a85b82, civilian/first-circuit/src/aircraft.js). Unarmed civilian flight model; its handbook
// figures are recalled and unverified (see the provenance tags in aircraft.js).

// Cessna 172S Skyhawk SP: data used by the First Circuit prototype.
//
// Every value carries a provenance tag. Read these before trusting a number:
//
//   HANDBOOK_RECALLED     Believed to be in the Cessna 172S Information Manual / POH,
//                         written from the author's knowledge. The handbook itself could
//                         NOT be opened in the build session (network restricted). Must be
//                         checked against the actual aircraft's POH.
//   SEARCH_CORROBORATED   Also matched by independent web-search excerpts during the build
//                         (secondary sources, not the handbook itself).
//   TEXTBOOK_ESTIMATE     Typical light-single values from flight-dynamics textbook data
//                         (not 172S-specific, not in the POH).
//   TUNED                 A model parameter adjusted so the simulation reproduces the
//                         HANDBOOK_RECALLED performance targets (see tools/calibrate.mjs).
//   PROTOTYPE             A design choice for this prototype. No real-world source.
//
// Nothing here is approved data. This is not a training device.

export const KT = 0.514444;          // m/s per knot
export const FT = 0.3048;            // m per foot
export const LB = 0.45359237;        // kg per pound
export const G0 = 9.80665;

const P = (value, provenance, note = '') => ({ value, provenance, note });

export const SOURCES = {
  HANDBOOK_RECALLED: 'Recalled from the 172S Information Manual / POH; not opened this session',
  SEARCH_CORROBORATED: 'Matched by web-search excerpts during build (secondary sources)',
  TEXTBOOK_ESTIMATE: 'Generic light-single flight-dynamics data; not 172S-specific',
  TUNED: 'Fitted so the model reproduces the handbook targets',
  PROTOTYPE: 'Prototype design choice; no real-world source',
};

// --- Handbook-style reference values (targets the model is checked against) ---
export const HANDBOOK = {
  model: P('Cessna 172S Skyhawk SP (Lycoming IO-360-L2A, 180 BHP, fixed-pitch propeller)', 'HANDBOOK_RECALLED'),
  maxWeightLb: P(2550, 'HANDBOOK_RECALLED', 'Normal category max takeoff/landing weight'),
  wingSpanFt: P(36.083, 'HANDBOOK_RECALLED', '36 ft 1 in'),
  wingAreaSqFt: P(174, 'HANDBOOK_RECALLED'),
  enginePowerHp: P(180, 'HANDBOOK_RECALLED', 'at 2700 RPM'),
  propDiameterIn: P(76, 'HANDBOOK_RECALLED'),

  vneKias: P(163, 'SEARCH_CORROBORATED'),
  vnoKias: P(129, 'SEARCH_CORROBORATED'),
  vaKias2550: P(105, 'SEARCH_CORROBORATED', '98 at 2200 lb, 90 at 1900 lb'),
  vfe10Kias: P(110, 'SEARCH_CORROBORATED', 'flaps 0–10°'),
  vfe30Kias: P(85, 'SEARCH_CORROBORATED', 'flaps 10–30°'),

  // Stall speeds, power off, wings level, 2550 lb. KCAS is what the physics uses.
  stallKcasFlaps0: P(53, 'HANDBOOK_RECALLED', '48 KIAS'),
  stallKcasFlaps10: P(51, 'HANDBOOK_RECALLED', '~42–43 KIAS; CG-dependent'),
  stallKcasFlaps30: P(48, 'HANDBOOK_RECALLED', '40 KIAS'),
  stallWarningKtAbove: P([5, 10], 'HANDBOOK_RECALLED', 'Horn sounds 5–10 kt above stall'),

  bestGlideKias2550: P(68, 'HANDBOOK_RECALLED'),
  glideRatio: P(9.1, 'HANDBOOK_RECALLED', '~1.5 NM per 1000 ft above ground, prop windmilling, zero wind'),
  vyKias: P(74, 'HANDBOOK_RECALLED', 'Best rate of climb, sea level'),
  vxKias: P(62, 'HANDBOOK_RECALLED'),
  rocSeaLevelFpm2550: P(730, 'HANDBOOK_RECALLED', 'Max rate of climb, sea level, standard day'),

  approachFlaps30Kias: P([60, 70], 'SEARCH_CORROBORATED', 'Normal landing approach, flaps 30°'),
  approachFlapsUpKias: P([65, 75], 'HANDBOOK_RECALLED'),
  shortFieldApproachKias: P(61, 'HANDBOOK_RECALLED', 'flaps 30°'),
  balkedLandingKias: P(60, 'SEARCH_CORROBORATED', 'Throttle full, flaps 20°. Excerpt did not name the model'),
  balkedLandingSteps: P([
    'Throttle — FULL',
    'Wing flaps — RETRACT TO 20°',
    'Climb speed — 60 KIAS',
    'Wing flaps — 10° (until obstacles are cleared), RETRACT (after reaching a safe altitude and 65 KIAS)',
  ], 'HANDBOOK_RECALLED'),
  maxDemonstratedCrosswindKt: P(15, 'HANDBOOK_RECALLED'),
  flapExtensionMaxDeg: P(30, 'HANDBOOK_RECALLED', 'Notches 0/10/20/30'),
};

// --- Model configuration (what the simulation actually flies) ---
export const MODEL = {
  massLb: P(2400, 'PROTOTYPE', 'Two people, partial fuel. Under max gross'),
  wingSpanM: P(36.083 * FT, 'HANDBOOK_RECALLED'),
  wingAreaM2: P(174 * FT * FT, 'HANDBOOK_RECALLED'),
  chordM: P(1.49, 'TEXTBOOK_ESTIMATE', 'Mean aerodynamic chord ~4.9 ft'),
  inertiaKgM2: P({ ixx: 1285, iyy: 1825, izz: 2667 }, 'TEXTBOOK_ESTIMATE', 'Widely published C172 estimates (948/1346/1967 slug·ft²)'),

  // Lift
  clAlpha: P(4.6, 'TEXTBOOK_ESTIMATE', 'per rad, 3-D wing, AR ≈ 7.5'),
  cl0: P(0.25, 'TUNED', 'Body-axis α = 0, flaps up (includes wing incidence)'),
  flapCl0: P({ 0: 0, 10: 0.2, 20: 0.36, 30: 0.48 }, 'TUNED', 'Lift increment by flap setting'),
  // CLmax is derived from HANDBOOK stall speeds in flight-model.js (not entered by hand).
  clQ: P(3.9, 'TEXTBOOK_ESTIMATE'),

  // Drag
  cd0: P(0.031, 'TUNED', 'Fixed gear, struts. Fit to glide ratio and climb'),
  oswald: P(0.75, 'TEXTBOOK_ESTIMATE'),
  flapCd0: P({ 0: 0, 10: 0.009, 20: 0.032, 30: 0.06 }, 'TUNED', 'Big drag step at 20–30° is characteristic; magnitude not verified'),

  // Pitch
  cm0: P(0.03, 'TUNED', 'Sets the trim range'),
  cmAlpha: P(-0.89, 'TEXTBOOK_ESTIMATE'),
  cmQ: P(-12.4, 'TEXTBOOK_ESTIMATE'),
  cmAlphaDot: P(-5.2, 'TEXTBOOK_ESTIMATE'),
  cmDe: P(1.28, 'TEXTBOOK_ESTIMATE', 'per rad of elevator; positive = pull = nose up'),
  flapCm: P({ 0: 0, 10: 0.012, 20: 0.022, 30: 0.03 }, 'PROTOTYPE', 'Qualitative nose-up with flap extension. Magnitude invented'),
  powerCm: P(0.08, 'PROTOTYPE', 'Nose-up with power, per thrust coefficient. Magnitude invented'),

  // Lateral / directional
  cyBeta: P(-0.31, 'TEXTBOOK_ESTIMATE'),
  cyDr: P(0, 'PROTOTYPE', 'Rudder side force neglected (textbook ~0.19/rad). Keeps auto-coordinated hands-off flight from drifting'),
  clBeta: P(-0.089, 'TEXTBOOK_ESTIMATE'),
  clP: P(-0.47, 'TEXTBOOK_ESTIMATE'),
  clR: P(0.096, 'TEXTBOOK_ESTIMATE'),
  clDa: P(0.178, 'TEXTBOOK_ESTIMATE', 'per rad of aileron; positive = roll right'),
  cnBeta: P(0.065, 'TEXTBOOK_ESTIMATE'),
  cnP: P(-0.03, 'TEXTBOOK_ESTIMATE'),
  cnR: P(-0.099, 'TEXTBOOK_ESTIMATE'),
  cnDa: P(-0.053, 'TEXTBOOK_ESTIMATE', 'Adverse yaw'),
  cnDr: P(0.0657, 'TEXTBOOK_ESTIMATE', 'per rad of rudder; positive = nose right'),
  powerCn: P(-0.012, 'PROTOTYPE', 'Left-turning tendency with power, per thrust coefficient'),

  // Control travel (rad). Real limits live in the maintenance manual, not the POH.
  elevatorUpRad: P(25 * Math.PI / 180, 'TEXTBOOK_ESTIMATE'),
  elevatorDownRad: P(20 * Math.PI / 180, 'TEXTBOOK_ESTIMATE'),
  aileronRad: P(17 * Math.PI / 180, 'TEXTBOOK_ESTIMATE'),
  rudderRad: P(16 * Math.PI / 180, 'TEXTBOOK_ESTIMATE'),

  // Propulsion
  powerW: P(180 * 745.7, 'HANDBOOK_RECALLED', '180 BHP'),
  propEtaMax: P(0.645, 'TUNED', 'Peak propeller efficiency'),
  propEtaSpeedMs: P(17, 'TUNED', 'Efficiency build-up speed constant'),
  staticThrustN: P(2700, 'TEXTBOOK_ESTIMATE', '~600 lbf'),
  idleDragCd: P(0.022, 'TUNED', 'Idle / windmilling propeller drag coefficient, fit to 9:1 glide'),
  engineLagS: P(0.6, 'PROTOTYPE'),
  rpmIdle: P(700, 'PROTOTYPE'),
  rpmMaxStatic: P(2350, 'PROTOTYPE', 'Fixed-pitch prop static RPM; RPM model is cosmetic'),

  flapRateDegS: P(3.5, 'PROTOTYPE', 'Electric flap travel rate. Not verified'),
  flapNotches: P([0, 10, 20, 30], 'HANDBOOK_RECALLED'),

  // Geometry relative to centre of gravity, in body axes (x right, y up, z aft), metres.
  eye: P([-0.30, 0.62, -0.25], 'PROTOTYPE', 'Left seat, average pilot'),
  mainGear: P([[-1.2, -1.25, 0.35], [1.2, -1.25, 0.35]], 'PROTOTYPE', '~7 ft 11 in main track'),
  noseGear: P([0, -1.25, -1.55], 'PROTOTYPE'),
  wingAboveCgM: P(1.15, 'PROTOTYPE', 'High wing; used for ground effect height'),
};

export const v = (entry) => entry.value;
