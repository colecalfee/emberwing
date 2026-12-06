// A scripted test pilot used ONLY by automated checks and the review capture.
// It is not part of play. It flies through the same controls a person uses:
// pitch/bank commands (which the capture converts into press-and-drag motion),
// throttle, and flap notches. Its go-around rule is a simple stand-in for a
// stabilised-approach decision, chosen for the prototype, not instructor-approved.

import { FT } from './aircraft.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const TAN3 = Math.tan(3 * Math.PI / 180);

export function createTestPilot({ targetKt = 65, goAroundRule = true, forceGoAroundFt = null } = {}) {
  const p = { mode: 'approach', vsI: 0, spdI: 0, decisionAgl: null, decisionT: null, thrBase: null };
  p.fly = (obs, dt) => {
    if (p.thrBase === null) p.thrBase = obs.throttle;
    const vs = obs.vsFpm * FT / 60;
    const cmd = { elevator: 0, aileron: 0, throttle: obs.throttle, flapTarget: obs.flapTarget };

    // decide
    if (p.mode === 'approach' && obs.gearAgl > 1) {
      const unstable = obs.aglFt < 480 && obs.along < -60 && (obs.cas < targetKt - 6.5 || obs.gpDev < -0.6 || Math.abs(obs.lat) > 35);
      const forced = forceGoAroundFt !== null && obs.aglFt <= forceGoAroundFt;
      if ((goAroundRule && unstable) || forced) { p.mode = 'goaround'; p.decisionAgl = obs.aglFt; p.decisionT = obs.t; }
    }

    // lateral: hold the extended centreline
    const vDes = clamp(-0.07 * obs.lat, -4, 4);
    const bankDes = clamp(0.07 * (vDes - obs.latRate), -0.22, 0.22);
    cmd.aileron = clamp(2.4 * (bankDes - obs.bank) - 0.55 * obs.p, -0.6, 0.6);

    if (p.mode === 'approach') {
      const hErr = Math.max(1, obs.distAim) * Math.tan(obs.gpDev * Math.PI / 180);
      let vsDes = clamp(-Math.max(0, obs.gs) * TAN3 - 0.1 * hErr, -4.5, 1.5);
      let spdTarget = targetKt;
      if (obs.gearAgl < 8) { // flare
        vsDes = -Math.max(0.3, 0.17 * obs.gearAgl);
        spdTarget = 0;
      }
      p.vsI = clamp(p.vsI + (vsDes - vs) * dt, -6, 6);
      cmd.elevator = clamp(0.09 * (vsDes - vs) + 0.035 * p.vsI - 0.45 * obs.q, -0.9, 0.9);
      if (spdTarget > 0) {
        p.spdI = clamp(p.spdI + (spdTarget - obs.cas) * dt, -40, 40);
        cmd.throttle = clamp(p.thrBase + 0.035 * (spdTarget - obs.cas) + 0.006 * p.spdI, 0.05, 0.8);
      } else cmd.throttle = 0;
    } else {
      // balked landing flow: full power, flaps 20, ~60 kt climb, then flaps 10
      cmd.throttle = 1;
      if (obs.t - p.decisionT > 0.8 && obs.flapTarget > 20) cmd.flapTarget = 20;
      if (obs.cas > 62 && obs.aglFt > p.decisionAgl + 150 && obs.flapTarget > 10) cmd.flapTarget = 10;
      const pitchDes = clamp((5 + 0.7 * (obs.cas - 60)) * Math.PI / 180, 0, 0.17);
      cmd.elevator = clamp(1.6 * (pitchDes - obs.pitch) - 0.5 * obs.q, -0.8, 0.8);
    }
    return cmd;
  };
  return p;
}
