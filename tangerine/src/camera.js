// Camera rig: one camera, several framings, smooth blends between them.
// No roll on the horizon, no shake, no speed zoom.
import * as THREE from 'three';
import { heightAt } from './world.js';
import { clamp, lerp } from './noise.js';

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _m = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);
const _X = new THREE.Vector3(1, 0, 0), _q = new THREE.Quaternion();

function lookQuat(pos, target, up = UP, out = new THREE.Quaternion()) {
  _m.lookAt(pos, target, up);
  return out.setFromRotationMatrix(_m);
}
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export class CameraRig {
  constructor(camera) {
    this.cam = camera;
    this.mode = 'title';
    this.pos = new THREE.Vector3();
    this.quat = new THREE.Quaternion();
    this.fov = 50;
    // chase state
    this.dir = new THREE.Vector3(0, 0, -1);
    this.focus = new THREE.Vector3();
    this.focusInit = false;
    // blend
    this.blend = null;
    // inspect
    this.orbit = { yaw: -2.3, pitch: 0.18, dist: 7.5, target: new THREE.Vector3(), tTarget: new THREE.Vector3(), tDist: 7.5, preset: 1 };
    this.time = 0;
    this.reduced = false;
    this.viewBack = { pos: new THREE.Vector3(), init: false };
  }

  setMode(mode, blendSeconds = 0) {
    if (blendSeconds > 0) {
      this.blend = { from: this.pos.clone(), fromQ: this.quat.clone(), fromFov: this.fov, t: 0, dur: blendSeconds };
    } else this.blend = null;
    if (mode === 'chase' && this.mode !== 'chase' && this.mode !== 'hood') this.focusInit = false;
    if (mode === 'viewBack') this.viewBack.init = false;
    this.mode = mode;
  }

  // ---- framings: each writes target pose into (p, q) and returns fov ----
  title(ctx, p, q) {
    const c = ctx.carPos;
    // front three-quarter at standing height: lamps, glass and tyres readable, the flat behind
    const drift = this.reduced ? 0 : Math.sin(this.time * 0.05) * 0.8;
    const f = ctx.carFwd, sx = f.z, sz = -f.x; // f: nose direction, s: the car's left
    p.set(c.x + f.x * (6.4 - drift) + sx * 8.6, c.y + 0.6, c.z + f.z * (6.4 - drift) + sz * 8.6);
    p.y = Math.max(p.y, heightAt(p.x, p.z) + 1.25);
    _v.set(c.x - f.x * 1.6 - sx * 0.4, c.y + 0.35, c.z - f.z * 1.6 - sz * 0.4);
    lookQuat(p, _v, UP, q);
    return 38;
  }

  inspect(ctx, p, q, input, dt) {
    const o = this.orbit;
    const k = dt * 1.6;
    if (input.down('left')) o.yaw -= k;
    if (input.down('right')) o.yaw += k;
    if (input.down('throttle')) o.pitch = clamp(o.pitch + k * 0.6, -0.05, 1.2);
    if (input.down('brake')) o.pitch = clamp(o.pitch - k * 0.6, -0.05, 1.2);
    if (input.down('zoomIn')) o.tDist = clamp(o.tDist - dt * 4, 1.1, 14);
    if (input.down('zoomOut')) o.tDist = clamp(o.tDist + dt * 4, 1.1, 14);
    o.yaw -= input.mouse.dx * 0.006;
    o.pitch = clamp(o.pitch + input.mouse.dy * 0.004, -0.05, 1.2);
    o.tDist = clamp(o.tDist * (1 + input.mouse.wheel * 0.001), 1.1, 14);
    // presets (target expressed in car local space)
    const presets = {
      1: { local: [0, 0.0, 0], dist: 7.5 },
      2: { local: [-0.66, -0.34, -1.38], dist: 1.9 },
      3: { local: [-0.2, 0.2, 0.1], dist: 2.4 },
    };
    for (const n of [1, 2, 3]) if (input.pressed('view' + n)) {
      o.preset = n; o.tDist = presets[n].dist;
      if (n === 1) { o.yaw = -2.3; o.pitch = 0.18; }
      if (n === 2) { o.yaw = -Math.PI / 2 - 0.45; o.pitch = 0.1; }
      if (n === 3) { o.yaw = -Math.PI / 2 + 0.25; o.pitch = 0.42; }
    }
    const pr = presets[o.preset];
    _v.set(pr.local[0], pr.local[1], pr.local[2]).applyQuaternion(ctx.carQuat).add(ctx.carPos);
    o.tTarget.copy(_v);
    o.target.lerp(o.tTarget, 1 - Math.exp(-dt * 6));
    o.dist = lerp(o.dist, o.tDist, 1 - Math.exp(-dt * 6));
    const carYaw = ctx.carYaw;
    const yaw = o.yaw + carYaw;
    p.set(Math.sin(yaw) * Math.cos(o.pitch), Math.sin(o.pitch), Math.cos(yaw) * Math.cos(o.pitch)).multiplyScalar(o.dist).add(o.target);
    p.y = Math.max(p.y, heightAt(p.x, p.z) + 0.25);
    lookQuat(p, o.target, UP, q);
    return 40;
  }

  chase(ctx, p, q, dt) {
    const c = ctx.carPos;
    const fwd = _v.set(ctx.carFwd.x, 0, ctx.carFwd.z).normalize();
    const sp = ctx.speed;
    // read the car's angle: look partly along the velocity when sliding forward
    if (sp > 3 && ctx.fwdSpeed > 1) {
      _v2.set(ctx.vel.x, 0, ctx.vel.z).normalize();
      fwd.lerp(_v2, 0.4 * clamp((sp - 3) / 10, 0, 1)).normalize();
    }
    if (!this.focusInit) {
      this.dir.copy(fwd);
      this.focus.copy(c);
      this.focusInit = true;
    }
    const rate = this.reduced ? 4.2 : 3.4;
    this.dir.lerp(fwd, 1 - Math.exp(-dt * rate)).normalize();
    this.focus.x = lerp(this.focus.x, c.x, 1 - Math.exp(-dt * 24));
    this.focus.z = lerp(this.focus.z, c.z, 1 - Math.exp(-dt * 24));
    this.focus.y = lerp(this.focus.y, c.y, 1 - Math.exp(-dt * 6));
    // low enough that the roofline, ducktail and tyres read against the road; high enough to
    // see the next bend over the roof
    const dist = 6.3 + 0.8 * clamp(sp / 45, 0, 1);
    const height = 1.62;
    p.copy(this.focus).addScaledVector(this.dir, -dist);
    p.y += height;
    const g = heightAt(p.x, p.z) + 0.9;
    if (p.y < g) p.y = g;
    _v2.copy(this.focus).addScaledVector(this.dir, 5);
    _v2.y += 0.62;
    lookQuat(p, _v2, UP, q);
    return 55;
  }

  hood(ctx, p, q) {
    _v.set(0, 0.42, -0.74).applyQuaternion(ctx.carQuat).add(ctx.carPos);
    p.copy(_v);
    const up = _v2.set(0, 1, 0).applyQuaternion(ctx.carQuat).lerp(UP, 0.75).normalize();
    const t = new THREE.Vector3().copy(ctx.carFwd).multiplyScalar(20).add(p);
    t.y -= 0.6;
    lookQuat(p, t, up, q);
    return 62;
  }

  firstPerson(ctx, p, q) {
    p.copy(ctx.eye);
    const yaw = ctx.walkYaw, pitch = ctx.walkPitch;
    _v.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)).add(p);
    lookQuat(p, _v, UP, q);
    return 62;
  }

  planeChase(ctx, p, q, dt) {
    const pp = ctx.planePos, f = ctx.planeFwd;
    _v.set(f.x, 0, f.z).normalize();
    p.copy(pp).addScaledVector(_v, -14).add(_v2.set(0, 3.7, 0));
    p.y = Math.max(p.y, heightAt(p.x, p.z) + 1.5, pp.y + 2.4);
    _v2.copy(pp).addScaledVector(_v, 22);
    _v2.y = pp.y + 1.6;
    lookQuat(p, _v2, UP, q);
    void dt;
    return 52;
  }

  // the left seat: the eye rides with the airplane. With reduced motion the horizon is not rolled.
  cockpit(ctx, p, q) {
    p.copy(ctx.planeEye);
    q.copy(ctx.planeQuat);
    if (this.reduced) {
      const e = new THREE.Euler().setFromQuaternion(q, 'YXZ');
      q.setFromEuler(new THREE.Euler(e.x, e.y, 0, 'YXZ'));
    }
    // a touch of downward look so the panel's top edge and the nose sit low in the picture
    q.multiply(_q.setFromAxisAngle(_X, -0.06));
    return 62;
  }

  viewBackPose(ctx, p, q, dt) {
    // over the plane's shoulder, looking back at the road: the plane in the foreground,
    // the road from the bend to the crest (and the hangar below it) beyond
    const pp = ctx.planePos;
    const toRoad = _v.set(ctx.lookBack.x - pp.x, 0, ctx.lookBack.z - pp.z);
    const dist = toRoad.length();
    toRoad.normalize();
    const right = new THREE.Vector3(-toRoad.z, 0, toRoad.x);
    const want = new THREE.Vector3().copy(pp).addScaledVector(toRoad, -15).addScaledVector(right, 5);
    want.y = pp.y + 4.5;
    const vb = this.viewBack;
    if (!vb.init) { vb.pos.copy(want); vb.init = true; }
    vb.pos.lerp(want, 1 - Math.exp(-dt * (this.reduced ? 6 : 4)));
    p.copy(vb.pos);
    p.y = Math.max(p.y, heightAt(p.x, p.z) + 3);
    // aim at the road, lifted a little when it is near so the plane stays in the picture
    const aim = new THREE.Vector3().copy(ctx.lookBack);
    aim.y = lerp(ctx.lookBack.y, pp.y, clamp(60 / Math.max(dist, 60), 0, 0.8));
    lookQuat(p, aim, UP, q);
    return 40;
  }

  update(dt, ctx, input) {
    this.time += dt;
    const p = new THREE.Vector3(), q = new THREE.Quaternion();
    let fov = 50;
    switch (this.mode) {
      case 'title': fov = this.title(ctx, p, q); break;
      case 'inspect': fov = this.inspect(ctx, p, q, input, dt); break;
      case 'chase': fov = this.chase(ctx, p, q, dt); break;
      case 'hood': this.chase(ctx, new THREE.Vector3(), new THREE.Quaternion(), dt); fov = this.hood(ctx, p, q); break;
      case 'firstPerson': fov = this.firstPerson(ctx, p, q); break;
      case 'planeChase': fov = this.planeChase(ctx, p, q, dt); break;
      case 'viewBack': fov = this.viewBackPose(ctx, p, q, dt); break;
      case 'cockpit': fov = this.cockpit(ctx, p, q); break;
      case 'fixed': p.copy(this.pos); q.copy(this.quat); fov = this.fov; break;
    }
    if (this.blend) {
      const b = this.blend;
      b.t += dt / b.dur;
      const e = ease(Math.min(1, b.t));
      p.lerpVectors(b.from, p, e);
      q.slerpQuaternions(b.fromQ, q, e);
      fov = lerp(b.fromFov, fov, e);
      if (b.t >= 1) this.blend = null;
    }
    this.pos.copy(p);
    this.quat.copy(q);
    this.fov = fov;
    this.cam.position.copy(p);
    this.cam.quaternion.copy(q);
    if (Math.abs(this.cam.fov - fov) > 0.01) { this.cam.fov = fov; this.cam.updateProjectionMatrix(); }
  }
}
