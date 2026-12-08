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

function torqueCurve(rpm) {
  const x = (rpm - 4700) / 4300;
  return clamp(262 * (1 - x * x * 0.85), 120, 262);
}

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
    for (const w of this.wheels) { w.len = w.lenPrev = STATIC_LEN; w.spin = 0; w.spinVel = 0; w.slip = 0; w.contact = true; }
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
    this.throttle = lerp(this.throttle, thr, 1 - Math.exp(-dt * (thr > this.throttle ? 9 : 14)));
    this.brake = brk;
    this.handbrake = inp.handbrake || 0;

    const ratio = this.gear > 0 ? GEARS[this.gear - 1] : -REVERSE;
    const rear = (this.wheels[2].spinVel + this.wheels[3].spinVel) * 0.5; // rad/s
    let rpmWheel = Math.abs(rear * ratio * FINAL) * 60 / (2 * Math.PI);
    const launch = this.engineOn ? lerp(IDLE, 3400, this.throttle) : 0;
    let rpmT = Math.max(rpmWheel, this.gear === 1 || this.gear === -1 ? launch : IDLE);
    if (!this.engineOn) rpmT = 0;
    this.rpm = lerp(this.rpm, Math.min(rpmT, REDLINE + 150), 1 - Math.exp(-dt * 18));

    // automatic gearbox (decisions use road speed, not wheel spin, so lock-ups don't hunt)
    if (this.shiftTimer > 0) this.shiftTimer -= dt;
    if (this.engineOn && this.gear > 0 && this.shiftTimer <= 0) {
      const road = Math.abs(fwdSpeed) / R * FINAL * 60 / (2 * Math.PI);
      const rpmRoad = road * GEARS[this.gear - 1];
      const upAt = this.throttle > 0.15 ? lerp(4300, 6500, clamp(this.throttle, 0, 1)) : 6600;
      if (rpmRoad > upAt && this.gear < GEARS.length) { this.gear++; this.shiftTimer = 0.24; this.shifted = 1; }
      else if (this.gear > 1) {
        const lower = road * GEARS[this.gear - 2];
        const downAt = this.brake > 0.2 ? 3300 : 2300;
        if (rpmRoad < downAt && lower < 5600) { this.gear--; this.shiftTimer = 0.18; this.shifted = -1; }
      }
    }
    const cut = this.shiftTimer > 0 ? 0.15 : 1;
    const limiter = this.rpm > REDLINE ? 0 : 1;
    let driveForce = 0;
    if (this.engineOn) {
      const tq = torqueCurve(this.rpm) * this.throttle * cut * limiter;
      driveForce = (tq * ratio * FINAL * 0.86) / R;
      // engine braking on lift
      const eb = (1 - this.throttle) * 38 * Math.abs(ratio) * FINAL / R;
      driveForce -= eb * clamp(fwdSpeed / 2, -1, 1) * (this.gear > 0 ? 1 : 0);
      this.load = clamp(this.throttle * cut, 0, 1);
    } else this.load = 0;

    // ---- steering ----
    const sp = Math.max(0, Math.abs(fwdSpeed));
    // full lock shrinks with speed, and past ~12 m/s it is held near what the tyres can carry,
    // so a committed key press turns hard without spinning the car
    const maxSteer = Math.min(0.56 / (1 + sp / 14), (1.5 * 0.85 * G * 2.3) / Math.max(1, sp * sp) + 0.06);
    // stabiliser: point the fronts along the travel direction when the tail steps out
    let assist = 0;
    if (sp > 4) {
      const vR = this.vel.dot(_rt), vF = Math.max(1, this.vel.dot(_fw));
      const beta = Math.atan2(vR, vF);
      if (Math.abs(beta) > 0.06) assist = clamp((beta - Math.sign(beta) * 0.06) * 0.55, -0.3, 0.3);
    }
    const target = inp.steer * maxSteer + assist;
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
        const N = fs;
        const muN = pr.mu * N;
        // lateral
        const alpha = Math.atan2(vLat, Math.max(Math.abs(vLong), 3));
        const ax = Math.abs(alpha) / pr.peak;
        let curve = ax < 1 ? ax * (2 - ax) : 1 - (1 - pr.slide) * smoothstep(1, 3.2, ax);
        let latGrip = 1;
        if (!w.front && this.handbrake > 0.5) latGrip = 0.45;
        let Fy = -Math.sign(alpha) * curve * muN * latGrip;
        // longitudinal
        let Fx = 0;
        if (!w.front) Fx += driveForce * 0.5;
        const brakeMax = this.brake * (w.front ? 4300 : 2600);
        let Fb = -clamp(vLong * 5000, -brakeMax, brakeMax);
        if (!w.front && this.handbrake > 0.5) Fb = -clamp(vLong * 5000, -muN, muN);
        Fx += Fb;
        Fx -= pr.roll * N * Math.tanh(vLong / 0.6);
        Fx -= pr.drag * (N / 3200) * clamp(vLong / 6, -1, 1);
        if (!this.engineOn || this.gear === 0) {
          // parked: hold the car still when nearly stopped
          if (Math.abs(vLong) < 1.5 && inp.throttle < 0.05) Fx += -clamp(vLong * 4000, -muN * 0.8, muN * 0.8);
        }
        // friction circle
        const demand = Math.hypot(Fx, Fy);
        const lim = muN * 1.05;
        w.slip = Math.max(0, ax - 1) / 2;
        let spinX = 0;
        if (demand > lim && demand > 0) {
          const s = lim / demand;
          if (!w.front && Math.abs(Fx) > lim * 0.7 && driveForce * Math.sign(Fx) > 0) spinX = Math.min(3, (demand - lim) / Math.max(lim, 200));
          Fx *= s; Fy *= s;
        }
        w.longSlip = spinX;
        w.latSlip = Math.abs(alpha);
        // apply tyre force slightly above the contact (roll-centre approximation)
        _f.set(fx * Fx + rx * Fy, fy * Fx + ry * Fy, fz * Fx + rz * Fy);
        F.add(_f);
        _r.copy(w.cp).addScaledVector(_up, 0.28).sub(this.pos);
        T.add(_v2.crossVectors(_r, _f));
        // wheel spin (visual + rpm)
        const roll = vLong / R;
        const extra = !w.front && this.engineOn ? spinX * 18 * Math.sign(driveForce || 1) : 0;
        const locked = (this.handbrake > 0.5 && !w.front) || (this.brake > 0.95 && Math.abs(vLong) > 6 && pr.mu < 0.7);
        const target = locked ? 0 : roll + extra;
        w.spinVel = lerp(w.spinVel, target, 1 - Math.exp(-dt * 30));
      } else {
        w.contact = false;
        w.len = Math.min(MAX_LEN, w.len + dt * 1.6);
        w.load = 0;
        w.compVel = 0;
        w.slip = 0; w.longSlip = 0;
        // free wheel: driven wheels rev with throttle
        if (!w.front && this.engineOn) w.spinVel = lerp(w.spinVel, w.spinVel + this.throttle * 40 * dt * Math.sign(ratio), 0.5);
        w.spinVel *= 1 - dt * 0.3;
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

export { GEARS, IDLE, REDLINE, MASS };
