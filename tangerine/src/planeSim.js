// Short Approach: the civilian plane under your hands, from the hangar floor into the air.
//
// In the air it is First Circuit's six-degree-of-freedom light-single model (src/flight/, copied
// unchanged). This file adds what that model never needed: a ground under the wheels (rolling,
// nosewheel steering, the nosewheel's weight, wheel friction) so the same model covers the
// rollout and the liftoff, plus keyboard shaping and a little wings-level help in the air.
//
// Frame: the hangar's local frame. x across the door (right when looking out), y up from the
// hangar floor, z = -u (into the hangar); the runway runs along -z. The flight model's own
// convention (x right, y up, forward -z, heading clockwise from -z) is used unchanged in it.
import { step, createState, attitudeQuat, eulerOf, quat, vec, thrust } from './flight/flight-model.js';
import { MODEL, KT, G0, v } from './flight/aircraft.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
// centre of gravity relative to the mesh origin (main-gear contact point), mesh frame
export const CG_FROM_ORIGIN = [0, 1.25, -0.35];
// gear contact points relative to the centre of gravity, body frame (match the plane mesh)
const GEAR = [[-1.24, -1.25, 0.35], [1.24, -1.25, 0.35], [0, -1.25, -1.27]];
const S_WING = v(MODEL.wingAreaM2);
const TRIM = 0.05; // hands-off: a gentle climb at about 65–70 kt at full throttle, flaps 10
const SUB = 1 / 120;

export class PlaneSim {
  /** groundY(x, z): ground height in this frame. bounds(x, z) → [x, z] keeps the wheels off walls. */
  constructor(groundY, bounds = null) {
    this.groundY = groundY;
    this.bounds = bounds;
    this.reset(0, 0);
  }

  reset(x, z, headingDeg = 0) {
    const q = attitudeQuat(headingDeg, 0, 0);
    const gy = this.groundY(x, z);
    this.s = createState({ pos: [x, gy + 1.25, z], vel: [0, 0, 0], q, throttle: 0, power: 0, flaps: 10, flapTarget: 10, trim: TRIM, ctl: { e: 0, a: 0, r: 0 } });
    this.lever = 0;
    this.cmd = { e: 0, a: 0, r: 0 };
    this.onGround = true;
    this.noseDown = true;
    this.airborne = false;
    this.airT = 0;
    this.offGroundT = 0;
    this.touchdowns = 0;
    this.maxSink = 0;
    this.acc = 0;
    this.e = eulerOf(q);
  }

  get pos() { return this.s.pos; }
  get q() { return this.s.q; }
  get speed() { return Math.hypot(this.s.vel[0], this.s.vel[1], this.s.vel[2]); }
  get kt() { return (this.s.last ? this.s.last.cas : this.speed) / KT; }
  get agl() { return this.s.pos[1] - 1.25 - this.groundY(this.s.pos[0], this.s.pos[2]); }
  get rpm() { return this.s.last ? this.s.last.rpm : 0; }
  get power() { return this.s.power; }
  get stall() { return this.s.last ? this.s.last.stall : 0; }
  get stallMargin() { return this.s.last ? this.s.last.stallMargin : 1; }
  get climb() { return this.s.vel[1]; }

  /**
   * keys: { thrUp, thrDown, pull, push, left, right, rudL, rudR, brake } (booleans). engineOn: the engine runs.
   */
  update(dt, keys, engineOn = true) {
    // throttle is a lever: W pushes it up, S pulls it back, and it stays where you leave it
    this.lever = clamp(this.lever + ((keys.thrUp ? 0.75 : 0) - (keys.thrDown ? 0.9 : 0)) * dt, 0, 1);
    this.s.throttle = engineOn ? this.lever : 0;
    // stick: keys move it at a hand's pace; let go and it returns to centre (the airplane is not levelled)
    const ramp = (cur, target, up, back) => cur + clamp(target - cur, -(target === 0 ? back : up) * dt, (target === 0 ? back : up) * dt);
    const eT = (keys.pull ? 0.45 : 0) - (keys.push ? 0.4 : 0);
    const aT = (keys.right ? 0.5 : 0) - (keys.left ? 0.5 : 0);
    const rT = (keys.rudR ? 1 : 0) - (keys.rudL ? 1 : 0);
    this.cmd.e = ramp(this.cmd.e, eT, 1.3, 2.6);
    this.cmd.a = ramp(this.cmd.a, aT, 2.0, 3.0);
    this.cmd.r = ramp(this.cmd.r, rT, 3.0, 4.0);
    this.keys = keys;
    this.acc += dt;
    let n = 0;
    while (this.acc >= SUB && n < 30) { this.sub(SUB); this.acc -= SUB; n++; }
    if (n >= 30) this.acc = 0;
    this.e = eulerOf(this.s.q);
  }

  sub(dt) {
    const s = this.s, keys = this.keys || {};
    const e = eulerOf(s.q);
    let aileron = this.cmd.a;
    // in the air, with no roll key held, a light hand brings the wings back toward level
    if (!this.onGround && !keys.left && !keys.right) aileron += clamp(-e.bank * 0.9 - s.w[0] * 0.25, -0.25, 0.25);
    // pitch: a held key is softened as the wing nears the stall, and with the pitch keys let go
    // a light hand holds about 70 kt and damps the climb-and-dive swing (keyboard keys are on/off)
    let elevator = this.cmd.e;
    if (!this.onGround && s.last) {
      if (elevator > 0) elevator *= clamp(s.last.stallMargin / 0.07, 0.15, 1);
      if (!keys.pull && !keys.push) {
        // near the ground it holds a slower, steeper climb so it never sinks back onto the wheels
        const low = clamp(1 - this.agl / 25, 0, 1);
        const want = 70 - 10 * low;
        elevator += clamp(0.012 * (this.kt - want) - 0.025 * s.vel[1] * (1 - low) + 0.04 * low * Math.max(0, 1.5 - s.vel[1]), -0.15, 0.15);
      }
    }
    const steering = (keys.right || keys.rudR ? 1 : 0) - (keys.left || keys.rudL ? 1 : 0);
    const manualRudder = this.onGround || keys.rudL || keys.rudR;
    const gy0 = this.groundY(s.pos[0], s.pos[2]);
    step(s, { elevator, aileron: this.onGround ? 0 : aileron, rudder: this.onGround ? this.cmd.r * 0.6 + steering * 0.4 : this.cmd.r, rudderManual: manualRudder }, [0, 0, 0], dt, Math.max(0, s.pos[1] - gy0));
    // First Circuit's propeller makes no thrust standing still (its efficiency starts at zero
    // airspeed: it was only ever flown in the air). On the ground roll the prop's static pull is
    // made up here, fading out by about 30 kt where the model's own curve takes over.
    if (s.last) {
      const full = Math.min(v(MODEL.staticThrustN), (v(MODEL.propEtaMax) * v(MODEL.powerW)) / Math.max(s.last.tas, 1));
      const extra = Math.max(0, s.power * full - thrust(s.power, s.last.tas, s.last.rho));
      const f = quat.rotate(s.q, [0, 0, -1]);
      s.vel = vec.add(s.vel, vec.scale(f, (extra / s.massKg) * dt));
    }
    this.ground(dt, steering, keys.brake);
    if (this.onGround) { this.offGroundT = 0; if (this.airborne) this.airT += dt; }
    else {
      this.offGroundT += dt;
      if (!this.airborne && this.offGroundT > 0.3 && this.agl > 0.6) this.airborne = true;
      if (this.airborne) this.airT += dt;
    }
  }

  ground(dt, steering, brake) {
    const s = this.s;
    const contact = (q) => GEAR.map((g) => {
      const p = vec.add(s.pos, quat.rotate(q, g));
      return this.groundY(p[0], p[2]) - p[1];
    });
    let pen = contact(s.q);
    const touching = Math.max(pen[0], pen[1], pen[2]) > -0.03;
    if (!touching) { this.onGround = false; this.noseDown = false; return; }
    if (!this.onGround && this.airborne) { this.touchdowns++; this.maxSink = Math.max(this.maxSink, -s.vel[1]); } // only after a real liftoff
    this.onGround = true;
    const e = eulerOf(s.q);
    // wings level on the wheels, pitch between nosewheel-on-the-ground and the tail touching
    let pitch = e.pitch, bank = e.bank * Math.exp(-dt * 14);
    const lift = s.last ? s.last.cl * 0.5 * s.last.rho * s.last.tas * s.last.tas * S_WING : 0;
    const unload = clamp(1 - lift / (s.massKg * G0), 0, 1);
    s.w[0] *= Math.exp(-dt * 12);
    if (pitch > 0) s.w[1] -= unload * 1.6 * dt; // the nosewheel's share of the weight brings the nose back down
    if (pitch <= 0) { pitch = 0; s.w[1] = Math.max(0, s.w[1]); }
    if (pitch > 0.2) { pitch = 0.2; s.w[1] = Math.min(0, s.w[1]); }
    this.noseDown = pitch < 0.015;
    const fwdH = [Math.sin(e.heading * Math.PI / 180), 0, -Math.cos(e.heading * Math.PI / 180)];
    const rightH = [-fwdH[2], 0, fwdH[0]];
    let vf = s.vel[0] * fwdH[0] + s.vel[2] * fwdH[2];
    let vs = s.vel[0] * rightH[0] + s.vel[2] * rightH[2];
    // nosewheel steering while the nose is down; the rudder alone once it is up
    let heading = e.heading;
    if (this.noseDown) {
      const rate = steering * 0.5 * clamp(Math.abs(vf) / 3, 0, 1) / (1 + Math.abs(vf) / 18);
      heading += (rate * 180 / Math.PI) * dt;
      s.w[2] = rate;
    } else {
      // nose up, mains rolling: the tyres resist yawing; the rudder still steers
      s.w[2] *= Math.exp(-dt * 3);
      heading = e.heading;
    }
    s.q = attitudeQuat(heading, pitch, bank);
    // wheels: sideways grip, rolling resistance, brakes
    vs *= Math.exp(-dt * 9);
    const decel = (0.02 + (brake ? 0.45 : 0)) * G0 * dt;
    vf = Math.sign(vf) * Math.max(0, Math.abs(vf) - decel);
    const hd = heading * Math.PI / 180;
    const f2 = [Math.sin(hd), 0, -Math.cos(hd)], r2 = [-f2[2], 0, f2[0]];
    s.vel[0] = f2[0] * vf + r2[0] * vs;
    s.vel[2] = f2[2] * vf + r2[2] * vs;
    // hold the wheels on the ground
    pen = contact(s.q);
    const up = Math.max(pen[0], pen[1], pen[2]);
    if (up > 0) { s.pos[1] += up; if (s.vel[1] < 0) s.vel[1] = 0; }
    if (this.bounds) { const [bx, bz] = this.bounds(s.pos[0], s.pos[2]); s.pos[0] = bx; s.pos[2] = bz; }
  }

  /** Mesh pose: origin (main-gear contact point) position and quaternion [x, y, z, w]. */
  meshPose() {
    const off = quat.rotate(this.s.q, CG_FROM_ORIGIN);
    return { pos: vec.sub(this.s.pos, off), q: this.s.q };
  }
  /** A point given in the mesh frame, in this frame. */
  meshToFrame(p) {
    const mp = this.meshPose();
    return vec.add(mp.pos, quat.rotate(mp.q, p));
  }
}
