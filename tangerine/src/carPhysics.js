// Rigid-body car on four raycast springs, with a slip-angle tyre model whose
// grip, slide and drag change per surface. Fixed 240 Hz step.
import * as THREE from 'three';
import { CAR } from './car.js';
import { heightAt, normalAt, surfaceAt, blendProps, SURF } from './world.js';
import { clamp, lerp, smoothstep } from './noise.js';

const G = 9.81;
const MASS = 1250;
const INERTIA = new THREE.Vector3(2100, 2350, 620); // pitch(X), yaw(Y), roll(Z)
const GEARS = [3.18, 1.83, 1.26, 0.97, 0.78];
const REVERSE = 3.1;
const FINAL = 4.9;
const IDLE = 900;
const REDLINE = 6900;
const R = CAR.wheelR;

const zA = (u) => u - CAR.uCoG;
const WHEELS = [
  { x: -CAR.trackFrontHalf, z: zA(CAR.uFrontAxle), front: true, k: 22000, c: 1700, arb: 0 },
  { x: CAR.trackFrontHalf, z: zA(CAR.uFrontAxle), front: true, k: 22000, c: 1700, arb: 0 },
  { x: -CAR.trackRearHalf, z: zA(CAR.uRearAxle), front: false, k: 30000, c: 2350, arb: 2 },
  { x: CAR.trackRearHalf, z: zA(CAR.uRearAxle), front: false, k: 30000, c: 2350, arb: 2 },
];
const MOUNT_Y = R - CAR.cgHeight + 0.12; // strut top
const STATIC_LEN = 0.12;
const MAX_LEN = 0.25;
const MIN_LEN = 0.0;

// body contact points (local) for when the car is flipped / bottoms out
const HULL = [];
for (const x of [-0.75, 0.75]) for (const z of [-1.85, 0.0, 1.7]) for (const y of [-0.34, 0.66]) HULL.push(new THREE.Vector3(x, y, z));

// Naturally aspirated 3.2-class flat six: 262 N·m at 4,800, about 200 hp at 5,900 (N·m per 1,000 rpm from 0)
const TORQUE = [110, 150, 205, 236, 254, 262, 247, 214, 150];
function torqueCurve(rpm) {
  const x = clamp(rpm / 1000, 0, 7.999), i = Math.floor(x), f = x - i;
  // 4,800 peak sits between the 4k and 5k points
  return TORQUE[i] + (TORQUE[i + 1] - TORQUE[i]) * f;
}

const N0 = (MASS * G) / 4;       // static load of an average wheel
const I_WHEEL = 1.5;             // kg·m², one tall all-terrain tyre and its rim
const I_ENGINE = 0.13;           // kg·m², crank and flywheel, felt at the wheels through the gearing
const BRAKE_T = { front: 1500, rear: 880, hand: 3200 }; // N·m per wheel at full pedal

// The three cars. 'na' is the standard one; the other two are opt-in from the title screen.
export const CONFIGS = {
  na: { id: 'na', name: 'Safari', note: 'Naturally aspirated' },
  turbo: { id: 'turbo', name: 'Safari Turbo', note: 'Turbocharged · boost builds with revs' },
  nitro: { id: 'nitro', name: 'Arcade Nitrous', note: 'Arcade mode · limited nitrous' },
};
export const NITRO = { burn: 3.6, refill: 13, wait: 1.4, gain: 0.55 }; // seconds of burn, seconds to refill, wait before refilling

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
const _f = new THREE.Vector3(), _r = new THREE.Vector3(), _n = { x: 0, y: 1, z: 0 };
const _up = new THREE.Vector3(), _fw = new THREE.Vector3(), _rt = new THREE.Vector3();
const _qi = new THREE.Quaternion(), _q = new THREE.Quaternion();
const _surfW = new Float32Array(7);

export class CarPhysics {
  constructor() {
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.quat = new THREE.Quaternion();
    this.angVel = new THREE.Vector3();
    this.force = new THREE.Vector3();
    this.torque = new THREE.Vector3();
    this.wheels = WHEELS.map((w) => ({
      ...w,
      len: STATIC_LEN,
      lenPrev: STATIC_LEN,
      contact: false,
      load: 0,
      brakeRel: 1,
      gripLoad: N0,
      slipV: 0, // tyre surface speed minus ground speed, m/s (+ spinning, - locking)
      scrubLat: 0, scrubLong: 0,
      scrub: 0, // sliding speed of the contact patch over the ground, m/s
      spin: 0,
      spinVel: 0,
      slip: 0, // 0..1+ how far past peak grip
      latSlip: 0,
      longSlip: 0,
      compVel: 0,
      surf: new Float32Array(7),
      props: { mu: 0.9, slide: 0.85, peak: 0.12, roll: 0.015, drag: 0, dust: 0.5, crunch: 0 },
      cp: new THREE.Vector3(), // contact point (world)
      vLong: 0,
      vLat: 0,
      steer: 0,
    }));
    this.reset(new THREE.Vector3(0, 0, 0), 0);
  }

  reset(pos, yaw) {
    this.pos.copy(pos);
    this.vel.set(0, 0, 0);
    this.angVel.set(0, 0, 0);
    this.quat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    // settle at ground height
    const h = heightAt(pos.x, pos.z);
    this.pos.y = h + CAR.cgHeight + 0.02;
    for (const w of this.wheels) { w.len = w.lenPrev = STATIC_LEN; w.spin = 0; w.spinVel = 0; w.slip = 0; w.slipV = 0; w.scrub = 0; w.scrubLat = 0; w.scrubLong = 0; w.brakeRel = 1; w.gripLoad = N0; w.contact = true; }
    this.gear = 1;
    this.rpm = IDLE;
    this.engineOn = false;
    this.throttle = 0;
    this.brake = 0;
    this.handbrake = 0;
    this.steer = 0; // wheel angle (rad)
    this.shiftTimer = 0;
    this.reverseTimer = 0;
    this.speed = 0;
    this.fwdSpeed = 0;
    this.airborne = 0;
    this.load = 0; // engine load 0..1 for audio
    this.wheelspin = 0;
    this.limitT = 0;
    this.boost = 0;        // turbo: 0..1 of full boost
    this.nitroOn = false;
    this.nitroSpent = false;
    this.nitroWait = 0;
    if (this.nitro === undefined) this.nitro = 1; // tank 0..1
    if (!this.config) this.config = 'na';
    this.maxSteer = 0.56;
    this.bumpEvents = 0;
    this.hullHit = 0;
    this.lastImpact = 0;
    this.upright = 1;
  }

  /** Inputs: throttle 0..1 (W), brake 0..1 (S), steer -1..1, handbrake 0..1 */
  step(dt, inp, colliders) {
    const q = this.quat;
    _up.set(0, 1, 0).applyQuaternion(q);
    _fw.set(0, 0, -1).applyQuaternion(q);
    _rt.set(1, 0, 0).applyQuaternion(q);
    this.upright = _up.y;

    const fwdSpeed = this.vel.dot(_fw);
    this.fwdSpeed = fwdSpeed;
    this.speed = this.vel.length();

    // ---- drivetrain & pedal logic ----
    let thr = 0, brk = 0;
    if (!this.engineOn) {
      brk = Math.max(inp.brake, 0.0);
      thr = 0;
    } else if (this.gear > 0) {
      thr = inp.throttle;
      brk = inp.brake;
      if (inp.brake > 0.5 && inp.throttle < 0.1 && fwdSpeed < 0.8) {
        this.reverseTimer += dt;
        if (this.reverseTimer > 0.28) { this.gear = -1; this.reverseTimer = 0; }
      } else this.reverseTimer = 0;
    } else {
      // reverse: S drives backwards, W brakes
      thr = inp.brake;
      brk = inp.throttle;
      if (inp.throttle > 0.5 && fwdSpeed > -0.8) {
        this.reverseTimer += dt;
        if (this.reverseTimer > 0.12) { this.gear = 1; this.reverseTimer = 0; }
      } else this.reverseTimer = 0;
    }
    if (inp.brake > 0.1 && inp.throttle > 0.1 && this.gear > 0) brk = inp.brake; // left-foot style

    // throttle smoothing (feeds audio and drive)
    // the throttle key is a foot too: quick to half, then squeezed to the floor over a third of a second,
    // so a tap is a part-throttle dab and only a held key is flat out
    if (thr > this.throttle) this.throttle = Math.min(thr, this.throttle + dt * (this.throttle < 0.5 ? 6 : 1.9));
    else this.throttle = lerp(this.throttle, thr, 1 - Math.exp(-dt * 14));
    // the brake key is a foot, not a switch: it takes a moment to press and less to release
    this.brake = brk > this.brake ? Math.min(brk, this.brake + dt * 5.5) : Math.max(brk, this.brake - dt * 12);
    this.handbrake = inp.handbrake || 0;

    const ratio = this.gear > 0 ? GEARS[this.gear - 1] : -REVERSE;
    const gearing = ratio * FINAL;
    const rear = (this.wheels[2].spinVel + this.wheels[3].spinVel) * 0.5; // rad/s
    const rpmWheel = Math.abs(rear * gearing) * 60 / (2 * Math.PI);
    const launch = this.engineOn ? lerp(IDLE, 3400, this.throttle) : 0;
    let rpmT = Math.max(rpmWheel, this.gear === 1 || this.gear === -1 ? launch : IDLE);
    if (!this.engineOn) rpmT = 0;
    this.rpm = lerp(this.rpm, Math.min(rpmT, REDLINE + 250), 1 - Math.exp(-dt * 18));

    // automatic gearbox (decisions use road speed, not wheel spin, so lock-ups don't hunt)
    if (this.shiftTimer > 0) this.shiftTimer -= dt;
    if (this.engineOn && this.gear > 0 && this.shiftTimer <= 0) {
      const road = Math.abs(fwdSpeed) / R * FINAL * 60 / (2 * Math.PI);
      const rpmRoad = road * GEARS[this.gear - 1];
      const upAt = this.throttle > 0.15 ? lerp(4300, 6500, clamp(this.throttle, 0, 1)) : 6600;
      if (rpmRoad > upAt && this.gear < GEARS.length) { this.gear++; this.shiftTimer = 0.24; this.shifted = 1; }
      else if (this.gear > 1) {
        const lower = road * GEARS[this.gear - 2];
        // down a gear when the revs fall, or on kickdown; first is only taken at low speed off the
        // throttle, so lifting in a slide never drops the engine onto the rear wheels at high revs
        const downAt = this.gear === 2 ? (this.brake > 0.2 ? 2100 : 1500) : (this.brake > 0.2 ? 3300 : 2300);
        const kick = this.gear > 2 && this.throttle > 0.85 && rpmRoad < 3000 && lower < 5000;
        if ((rpmRoad < downAt || kick) && lower < 5600) { this.gear--; this.shiftTimer = 0.18; this.shifted = -1; }
      }
    }
    const cut = this.shiftTimer > 0 ? 0.15 : 1;
    // rev limiter: the ignition cuts for a moment, the revs fall, it fires again
    if (this.rpm > REDLINE) this.limitT = 0.06;
    if (this.limitT > 0) this.limitT -= dt;
    const limiter = this.limitT > 0 ? 0 : 1;

    // ---- performance configurations (the standard car takes none of these branches) ----
    let gain = 1;
    if (this.config === 'turbo') {
      // boost needs exhaust energy: revs and an open throttle. It builds slowly low down, quickly
      // once the engine is on song, and is dumped when the throttle shuts.
      const want = this.engineOn ? Math.pow(this.throttle * cut, 1.4) * smoothstep(2300, 4300, this.rpm) : 0;
      const tau = want > this.boost ? lerp(1.5, 0.5, clamp((this.rpm - 2500) / 3500, 0, 1)) : 0.22;
      this.boost += (want - this.boost) * (1 - Math.exp(-dt / tau));
      gain = 0.88 + 0.62 * this.boost; // a little soft off boost (lower compression), about 390 N·m on full boost
    } else this.boost = 0;
    if (this.config === 'nitro') {
      const asking = !!inp.boost && this.engineOn && this.gear > 0 && this.throttle > 0.5;
      // one press, one burn: when the bottle runs dry the key has to be let go and pressed again
      if (!inp.boost) this.nitroSpent = false;
      if (this.nitroOn && this.nitro <= 0) { this.nitroOn = false; this.nitroSpent = true; }
      else if (this.nitroOn && !asking) this.nitroOn = false;
      else if (!this.nitroOn && asking && this.nitro > 0.12 && !this.nitroSpent) this.nitroOn = true;
      if (this.nitroOn) { this.nitro = Math.max(0, this.nitro - dt / NITRO.burn); this.nitroWait = NITRO.wait; }
      else if (this.nitroWait > 0) this.nitroWait -= dt;
      else this.nitro = Math.min(1, this.nitro + dt / NITRO.refill);
      if (this.nitroOn) gain = 1 + NITRO.gain;
    } else this.nitroOn = false;

    // torque at the rear axle (N·m, signed by gear), and the engine's drag on a closed throttle
    let driveT = 0, engBrakeT = 0;
    if (this.engineOn) {
      driveT = torqueCurve(this.rpm) * gain * this.throttle * cut * limiter * gearing * 0.86;
      engBrakeT = (1 - this.throttle) * (14 + 42 * this.rpm / 7000) * Math.abs(gearing) * clamp((rpmWheel - IDLE) / 500, 0, 1);
      this.load = clamp(this.throttle * cut * limiter, 0, 1);
    } else this.load = 0;
    const iDrive = I_ENGINE * gearing * gearing; // engine inertia as the rear wheels feel it

    // ---- steering ----
    const sp = Math.max(0, Math.abs(fwdSpeed));
    // Lock shrinks with speed, as a driver's hands do. Past walking pace the fronts are also held
    // inside a window around the direction the front axle is actually travelling, a little wider
    // than the slip angle where the surface gives its best grip: holding a key asks for all the
    // front grip there is and no more, and letting go lets the wheels follow the slide (caster).
    const lock = 0.56 / (1 + sp / 16);
    const wyL = this.angVel.dot(_up);
    const vLatF = this.vel.dot(_rt) + wyL * zA(CAR.uFrontAxle);
    const thetaF = Math.atan2(vLatF, Math.max(fwdSpeed, 3));
    const peakF = (this.wheels[0].props.peak + this.wheels[1].props.peak) * 0.5;
    const win = 1.3 * peakF + 0.02;
    const wSp = smoothstep(4, 9, sp) * (this.gear > 0 ? 1 : 0);
    const FULL = 0.6; // the rack's full lock, reachable when the wheels are following a slide
    let lo = lerp(-lock, Math.max(-FULL, thetaF - win), wSp), hi = lerp(lock, Math.min(FULL, thetaF + win), wSp);
    if (lo > hi) lo = hi = clamp(thetaF, -FULL, FULL);
    // In a slide the wheels swing toward the direction of travel and a little past it, as a driver's
    // hands let them (only the part of the angle beyond ordinary cornering counts). The keys add to
    // that: steer with the slide to hold it, against it to catch it, let go and it gathers itself up.
    const DB = 0.09;
    const follow = wSp * 1.25 * thetaF * smoothstep(DB, 2 * DB, Math.abs(thetaF));
    const target = clamp(inp.steer * lock + follow, lo, hi);
    this.maxSteer = lock;
    this.steer = lerp(this.steer, target, 1 - Math.exp(-dt * 22));

    // ---- forces ----
    const F = this.force.set(0, -MASS * G, 0);
    const T = this.torque.set(0, 0, 0);
    let contacts = 0;
    const comp = [0, 0, 0, 0];

    for (let i = 0; i < 4; i++) {
      const w = this.wheels[i];
      // mount point in world
      const mount = _v.set(w.x, MOUNT_Y, w.z).applyQuaternion(q).add(this.pos);
      // ray down along -up to the ground
      const dx = -_up.x, dy = -_up.y, dz = -_up.z;
      let t = 0;
      if (dy < -0.2) {
        t = (mount.y - heightAt(mount.x, mount.z)) / -dy;
        for (let it = 0; it < 2; it++) {
          const px = mount.x + dx * t, pz = mount.z + dz * t;
          // tyre envelopment: average height around the contact patch
          const hc = heightAt(px, pz);
          const hf = heightAt(px + _fw.x * 0.17, pz + _fw.z * 0.17);
          const hb = heightAt(px - _fw.x * 0.17, pz - _fw.z * 0.17);
          const h = Math.max(hc, (hc * 2 + hf + hb) * 0.25);
          t = (mount.y - h) / -dy;
        }
      } else t = 99;
      const len = t - R;
      w.lenPrev = w.len;
      if (len < MAX_LEN) {
        w.contact = true;
        w.len = Math.max(len, MIN_LEN - 0.08);
        const cpx = mount.x + dx * t, cpz = mount.z + dz * t;
        normalAt(cpx, cpz, _n);
        w.cp.set(cpx, mount.y + dy * t, cpz);
        // spring + damper
        const lv = (w.len - w.lenPrev) / dt;
        w.compVel = -lv;
        const lfree = STATIC_LEN + (w.front ? 0.2 : 0.3) * MASS * G / w.k / 1;
        let fs = w.k * (lfree - w.len);
        const damp = lv < 0 ? w.c : w.c * 1.6;
        fs -= damp * lv;
        if (w.len < MIN_LEN) { fs += 180000 * (MIN_LEN - w.len); if (lv < -1.2) this.bumpEvents += -lv; }
        comp[i] = MAX_LEN - w.len;
        fs = Math.max(0, fs);
        w.load = fs;
        contacts++;
        // surface
        surfaceAt(cpx, cpz, w.surf);
        blendProps(w.surf, w.props);
        const pr = w.props;
        // apply spring along the strut axis at the mount
        _f.copy(_up).multiplyScalar(fs);
        F.add(_f);
        _r.copy(mount).sub(this.pos);
        T.add(_v2.crossVectors(_r, _f));
        // tyre frame on the ground plane
        const st = w.front ? this.steer : 0;
        w.steer = st;
        const cs = Math.cos(st), sn = Math.sin(st);
        const hx = _fw.x * cs + _rt.x * sn, hy = _fw.y * cs + _rt.y * sn, hz = _fw.z * cs + _rt.z * sn;
        const dn = hx * _n.x + hy * _n.y + hz * _n.z;
        let fx = hx - _n.x * dn, fy = hy - _n.y * dn, fz = hz - _n.z * dn;
        const fl = Math.hypot(fx, fy, fz) || 1;
        fx /= fl; fy /= fl; fz /= fl;
        // right = f × n
        const rx = fy * _n.z - fz * _n.y, ry = fz * _n.x - fx * _n.z, rz = fx * _n.y - fy * _n.x;
        // contact point velocity
        _r.copy(w.cp).sub(this.pos);
        _v3.crossVectors(this.angVel, _r).add(this.vel);
        const vLong = _v3.x * fx + _v3.y * fy + _v3.z * fz;
        const vLat = _v3.x * rx + _v3.y * ry + _v3.z * rz;
        w.vLong = vLong; w.vLat = vLat;
        // the carcass takes a few centimetres of rolling to follow a change in load
        w.gripLoad += (fs - w.gripLoad) * (1 - Math.exp(-dt / 0.03));
        const N = w.gripLoad;
        // a tyre's grip does not quite keep up with its load, so weight transfer costs grip overall
        const muN = pr.mu * clamp(1 - 0.09 * (N / N0 - 1), 0.82, 1.08) * N;
        // Combined slip. Sideways and lengthways slip are each measured against the slip where this
        // surface gives its best grip, and share one curve: grip builds to the peak, then eases off
        // (a little on hardpack, more on loose ground). A tyre that is spinning or locked has
        // little left for cornering; easing off the pedal gives it back.
        const kP = 0.6 * pr.peak + 0.04;
        const vk = Math.max(Math.abs(vLong), 1.5);
        const sy = vLat / Math.max(Math.abs(vLong), 3) / pr.peak;
        // past the peak the grip eases off gradually (loose ground gives way progressively, it does not snap)
        const fall = (rho) => smoothstep(1, 5, rho);
        const grip = (rho) => (rho < 1 ? rho * (2 - rho) : 1 - (1 - pr.slide) * 0.4 * fall(rho));
        // a spinning or locked tyre on a loose surface digs in: it keeps most of its drive and braking
        const gripX = (rho) => (rho < 1 ? rho * (2 - rho) : 1 - (1 - pr.slide) * 0.25 * fall(rho));
        // ...and it still has an edge to lean on, so wheelspin can take at most part of the cornering grip
        const SXCAP = 1.2;
        const fxAt = (om) => { const sx = (om * R - vLong) / vk / kP, rho = Math.hypot(sx, sy); return rho < 1e-6 ? 0 : muN * gripX(rho) * sx / rho; };
        // wheel torques
        const other = this.wheels[i ^ 1];
        let Td = 0, Tb = this.brake * (w.front ? BRAKE_T.front : BRAKE_T.rear), inertia = I_WHEEL;
        if (!w.front) {
          // limited-slip differential: the faster rear wheel hands torque to the slower one
          const lockMax = 70 + 0.4 * Math.abs(driveT) * 0.5;
          Td = driveT * 0.5 + clamp(60 * (other.spinVel - w.spinVel), -lockMax, lockMax);
          Tb += engBrakeT * 0.5;
          inertia += iDrive * 0.5;
        }
        // a foot eases off a locking wheel (the handbrake does not)
        const locking = this.brake > 0.05 && Math.abs(vLong) > 2.5 && Math.abs(w.spinVel * R) < Math.abs(vLong) * (1 - 2.3 * kP);
        w.brakeRel += ((locking ? 0.25 : 1) - w.brakeRel) * (1 - Math.exp(-dt / 0.035));
        Tb *= w.brakeRel;
        if (!w.front && this.handbrake > 0.5) Tb = BRAKE_T.hand;
        if (!this.engineOn && inp.throttle < 0.05 && this.speed < 1.5) Tb = BRAKE_T.hand; // parked
        // wheel speed, solved implicitly against the tyre's own reaction so it stays stable
        const om0 = w.spinVel;
        const Fx0 = fxAt(om0);
        const dF = Math.max(0, (fxAt(om0 + 0.05) - Fx0) / 0.05);
        let om = om0 + dt * (Td - Fx0 * R) / (inertia + dt * R * dF);
        const dB = Tb * dt / inertia;
        if (Math.abs(om) <= dB) om = 0; else om -= Math.sign(om) * dB;
        w.spinVel = om;
        // tyre force at the new wheel speed
        const sx = (om * R - vLong) / vk / kP, rho = Math.hypot(sx, sy);
        let Fx = rho < 1e-6 ? 0 : muN * gripX(rho) * sx / rho;
        const sxc = clamp(sx, -SXCAP, SXCAP), rhoY = Math.hypot(sxc, sy);
        const Fy = rhoY < 1e-6 ? 0 : -muN * grip(rhoY) * sy / rhoY;
        Fx -= pr.roll * N * Math.tanh(vLong / 0.6);
        Fx -= pr.drag * (N / 3200) * clamp(vLong / 6, -1, 1);
        w.slip = Math.max(0, rho - 1) / 2;
        w.slipV = om * R - vLong;
        w.longSlip = clamp((Math.abs(w.slipV) - kP * vk) / 3, 0, 3);
        w.latSlip = Math.abs(Math.atan2(vLat, Math.max(Math.abs(vLong), 3)));
        // how fast the patch is actually sliding over the ground (drives dust, gravel and tyre sound)
        w.scrubLong = Math.sign(w.slipV) * Math.max(0, Math.abs(w.slipV) - kP * vk);
        w.scrubLat = Math.max(0, Math.abs(vLat) - pr.peak * Math.max(Math.abs(vLong), 3));
        w.scrub = Math.hypot(w.scrubLong, w.scrubLat);
        // apply tyre force slightly above the contact (roll-centre approximation)
        _f.set(fx * Fx + rx * Fy, fy * Fx + ry * Fy, fz * Fx + rz * Fy);
        F.add(_f);
        _r.copy(w.cp).addScaledVector(_up, 0.28).sub(this.pos);
        T.add(_v2.crossVectors(_r, _f));
      } else {
        w.contact = false;
        w.len = Math.min(MAX_LEN, w.len + dt * 1.6);
        w.load = 0;
        w.compVel = 0;
        w.slip = 0; w.longSlip = 0;
        w.slipV = 0; w.scrub = 0; w.scrubLat = 0; w.scrubLong = 0; w.gripLoad *= 1 - Math.min(1, dt / 0.03);
        // a wheel in the air: the engine spins the driven ones up, the brakes stop any of them
        let om = w.spinVel;
        if (!w.front) om += dt * (driveT * 0.5 - Math.sign(om) * engBrakeT * 0.5) / (I_WHEEL + iDrive * 0.5);
        const Tb = (!w.front && this.handbrake > 0.5) ? BRAKE_T.hand : this.brake * (w.front ? BRAKE_T.front : BRAKE_T.rear);
        const dB = Tb * dt / I_WHEEL;
        if (Math.abs(om) <= dB) om = 0; else om -= Math.sign(om) * dB;
        w.spinVel = om * (1 - dt * 0.3);
      }
      w.spin += w.spinVel * dt;
    }
    // anti-roll bars
    for (const [a, b, kArb] of [[0, 1, 14000], [2, 3, 7000]]) {
      const wa = this.wheels[a], wb = this.wheels[b];
      if (!wa.contact || !wb.contact) continue;
      const d = (comp[a] - comp[b]) * kArb;
      for (const [w, sgn] of [[wa, -1], [wb, 1]]) {
        _f.copy(_up).multiplyScalar(-sgn * d);
        const mount = _v.set(w.x, MOUNT_Y, w.z).applyQuaternion(q).add(this.pos);
        _r.copy(mount).sub(this.pos);
        F.add(_f);
        T.add(_v2.crossVectors(_r, _f));
      }
    }

    this.airborne = contacts === 0 ? this.airborne + dt : 0;
    this.wheelspin = (this.wheels[2].longSlip + this.wheels[3].longSlip) * 0.5;

    // aero drag
    const sp2 = this.speed;
    F.addScaledVector(this.vel, -0.48 * sp2);

    // hull contacts (flipped / grounding)
    this.hullHit = 0;
    for (let k = 0; k < HULL.length; k++) {
      const p = _v.copy(HULL[k]).applyQuaternion(q).add(this.pos);
      const h = heightAt(p.x, p.z);
      const pen = h - p.y;
      if (pen > 0) {
        _r.copy(p).sub(this.pos);
        _v3.crossVectors(this.angVel, _r).add(this.vel);
        const vn = _v3.y;
        const fn = Math.max(0, 120000 * pen - 7000 * vn);
        _f.set(-_v3.x * 900, fn, -_v3.z * 900);
        const fh = Math.hypot(_f.x, _f.z), lim = fn * 0.6;
        if (fh > lim) { _f.x *= lim / fh; _f.z *= lim / fh; }
        F.add(_f);
        T.add(_v2.crossVectors(_r, _f));
        this.hullHit += pen;
      }
    }

    // integrate
    this.vel.addScaledVector(F, dt / MASS);
    _qi.copy(q).invert();
    const tl = _v.copy(T).applyQuaternion(_qi);
    const wl = _v2.copy(this.angVel).applyQuaternion(_qi);
    // gyroscopic term omitted (small); angular damping for stability
    wl.x += (tl.x / INERTIA.x) * dt;
    wl.y += (tl.y / INERTIA.y) * dt;
    wl.z += (tl.z / INERTIA.z) * dt;
    wl.multiplyScalar(1 - dt * 0.15);
    this.angVel.copy(wl).applyQuaternion(q);

    // static colliders (rocks, walls, plane)
    if (colliders) this.collide(colliders, dt);

    this.pos.addScaledVector(this.vel, dt);
    const w = this.angVel;
    _q.set(w.x * dt * 0.5, w.y * dt * 0.5, w.z * dt * 0.5, 0).multiply(q);
    q.x += _q.x; q.y += _q.y; q.z += _q.z; q.w += _q.w;
    q.normalize();
  }

  collide(colliders, dt) {
    const q = this.quat;
    for (const cz of [-1.3, 0.0, 1.15]) {
      const c = _v.set(0, 0, cz).applyQuaternion(q).add(this.pos);
      const rad = 0.84;
      for (const col of colliders.near(c.x, c.z)) {
        let nx = 0, nz = 0, pen = 0;
        if (col.type === 'circle') {
          if (c.y - col.top > 0.4) continue;
          const dx = c.x - col.x, dz = c.z - col.z;
          const d = Math.hypot(dx, dz);
          pen = rad + col.r - d;
          if (pen <= 0) continue;
          nx = dx / (d || 1); nz = dz / (d || 1);
        } else {
          // oriented box: col.x,col.z centre, col.ax/az axis, col.hx/hz half extents
          const dx = c.x - col.x, dz = c.z - col.z;
          const lu = dx * col.ux + dz * col.uz, lv = dx * col.vx + dz * col.vz;
          const cu = clamp(lu, -col.hu, col.hu), cv = clamp(lv, -col.hv, col.hv);
          let ex = lu - cu, ev = lv - cv;
          let d = Math.hypot(ex, ev);
          if (d < 1e-6) {
            // centre inside the box: push out along the shallowest axis
            const pu = col.hu - Math.abs(lu), pv = col.hv - Math.abs(lv);
            if (pu < pv) { ex = Math.sign(lu) || 1; ev = 0; pen = pu + rad; } else { ev = Math.sign(lv) || 1; ex = 0; pen = pv + rad; }
            d = 1;
          } else pen = rad - d;
          if (pen <= 0) continue;
          const lx = ex / d, lz = ev / d;
          nx = lx * col.ux + lz * col.vx;
          nz = lx * col.uz + lz * col.vz;
        }
        // positional correction
        this.pos.x += nx * pen * 0.9;
        this.pos.z += nz * pen * 0.9;
        // velocity response at the contact
        _r.set(c.x - nx * rad - this.pos.x, 0, c.z - nz * rad - this.pos.z);
        _v3.crossVectors(this.angVel, _r).add(this.vel);
        const vn = _v3.x * nx + _v3.z * nz;
        if (vn < 0) {
          const j = -(1.25) * vn * MASS * 0.55;
          this.vel.x += (nx * j) / MASS;
          this.vel.z += (nz * j) / MASS;
          // tangential friction
          const tx = -nz, tz = nx;
          const vt = _v3.x * tx + _v3.z * tz;
          this.vel.x -= tx * vt * 0.25;
          this.vel.z -= tz * vt * 0.25;
          // yaw kick from off-centre hits
          const torqueY = (_r.z * nx - _r.x * nz) * j;
          this.angVel.y += (torqueY / INERTIA.y) * 0.6;
          this.lastImpact = Math.max(this.lastImpact, -vn);
        }
      }
    }
    void dt;
  }
}

export { GEARS, IDLE, REDLINE, MASS, FINAL, torqueCurve };
