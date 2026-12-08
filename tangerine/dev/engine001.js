// The engine sound as it shipped in Sound & Slide 001, kept only so the comparison clip can be
// rendered against the revised engine with everything else identical. The game does not load it.
// Ported unchanged from src/audio.js at that version; its randomness uses Math.random so it never
// shifts the gravel's own random stream.
import { clamp } from '../src/noise.js';

export class Engine001 {
  constructor(a, dest) {
    this.a = a;
    this.dest = dest; // one-shots went straight to the car bus, not through the engine gain
    const ctx = a.ctx;
    const R = Math.random;
    const e = this;
    e.out = ctx.createGain(); e.out.gain.value = 0;
    e.filter = ctx.createBiquadFilter(); e.filter.type = 'lowpass'; e.filter.frequency.value = 800; e.filter.Q.value = 0.9;
    e.shaper = ctx.createWaveShaper();
    e.shaper.curve = a.softClip(2.2);
    e.pre = ctx.createGain(); e.pre.gain.value = 0.6;
    e.pre.connect(e.shaper).connect(e.filter).connect(e.out).connect(dest);
    e.o1 = a.osc('sawtooth', 50, e.pre, 0.5);
    e.o2 = a.osc('square', 25, e.pre, 0.16);
    e.o3 = a.osc('sine', 16, e.out, 0.5);
    e.o4 = a.osc('triangle', 100, e.pre, 0.12);
    e.fan = a.osc('sine', 600, e.out, 0.0);
    e.intake = a.loop(a.pink, 'bandpass', 300, 1.2, e.out, 0, R);
    e.mech = a.loop(a.white, 'bandpass', 3200, 2, e.out, 0, R);
    e.wob = a.osc('sine', 12, null, 1);
    e.wobGain = ctx.createGain(); e.wobGain.gain.value = 0;
    e.wob.o.connect(e.wobGain).connect(e.pre.gain);
    e.loadIn = ctx.createGain(); e.loadIn.gain.value = 1;
    e.o1.g.connect(e.loadIn); e.o2.g.connect(e.loadIn);
    e.loadShaper = ctx.createWaveShaper(); e.loadShaper.curve = a.softClip(6);
    e.honk = ctx.createBiquadFilter(); e.honk.type = 'bandpass'; e.honk.frequency.value = 400; e.honk.Q.value = 2.4;
    e.honkLp = ctx.createBiquadFilter(); e.honkLp.type = 'lowpass'; e.honkLp.frequency.value = 2400;
    e.loadGain = ctx.createGain(); e.loadGain.gain.value = 0;
    e.loadIn.connect(e.loadShaper).connect(e.honk).connect(e.honkLp).connect(e.loadGain).connect(e.out);
    e.barkGain = ctx.createGain(); e.barkGain.gain.value = 0;
    e.honkLp.connect(e.barkGain).connect(e.out);
    e.roar = a.loop(a.pink, 'bandpass', 900, 1.6, e.out, 0, R);
    e.overIn = ctx.createGain(); e.overIn.gain.value = 1;
    e.o2.g.connect(e.overIn);
    e.overNoise = a.loop(a.brown, 'lowpass', 500, 0.7, e.overIn, 0.9, R);
    e.overLp = ctx.createBiquadFilter(); e.overLp.type = 'lowpass'; e.overLp.frequency.value = 420; e.overLp.Q.value = 3;
    e.overGain = ctx.createGain(); e.overGain.gain.value = 0;
    e.overAm = ctx.createGain(); e.overAm.gain.value = 1;
    e.overIn.connect(e.overLp).connect(e.overAm).connect(e.overGain).connect(e.out);
    e.overWob = ctx.createGain(); e.overWob.gain.value = 0;
    e.wob.o.connect(e.overWob).connect(e.overAm.gain);
    this.thrPrevLoad = 0;
    this.ready = Promise.resolve();
  }

  onLift(rpm) {
    const a = this.a, ctx = a.ctx, t = ctx.currentTime;
    const n = clamp(rpm / 6000, 0.3, 1.1);
    const src = ctx.createBufferSource(); src.buffer = a.pink;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.4;
    f.frequency.setValueAtTime(900 * n + 300, t); f.frequency.exponentialRampToValueAtTime(220, t + 0.35);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.16 * n, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    src.connect(f).connect(g).connect(this.dest); src.start(t, Math.random() * 2); src.stop(t + 0.45);
  }
  onTipIn(rpm, depth) {
    const a = this.a, t = a.ctx.currentTime;
    const n = clamp(rpm / 6000, 0.3, 1.1);
    const bg = this.barkGain.gain;
    bg.cancelScheduledValues(t); bg.setValueAtTime(0, t);
    bg.linearRampToValueAtTime((0.45 + 0.35 * n) * (0.6 + 0.4 * depth), t + 0.025);
    bg.setTargetAtTime(0, t + 0.06, 0.09);
    a.burst({ freq: 380 + 260 * n, q: 1.3, dur: 0.24, gain: 0.2 * (0.6 + 0.4 * depth), attack: 0.012, buffer: a.pink, dest: this.dest, rng: Math.random });
    a.thud(46, 0.13, 0.16 * depth, this.dest);
    a.burst({ freq: 160, q: 1, dur: 0.06, gain: 0.08 * depth, type: 'lowpass', dest: this.dest, rng: Math.random });
  }
  crackle(when, rpm) {
    const a = this.a, big = Math.random() < 0.25;
    a.burst({ freq: big ? 180 + Math.random() * 120 : 500 + Math.random() * 700, q: big ? 0.9 : 1.6, dur: big ? 0.06 : 0.018 + Math.random() * 0.02,
      gain: (big ? 0.2 : 0.09) * (0.5 + Math.random() * 0.5) * clamp(rpm / 4500, 0.4, 1.2), attack: 0.0008, type: big ? 'lowpass' : 'bandpass', dest: this.dest, when, pan: (Math.random() - 0.5) * 0.3, rng: Math.random });
  }

  update(c, dt, es) {
    const a = this.a, e = this, set = (p, v, tc) => a.set(p, v, tc);
    const rpm = Math.max(500, c.rpm);
    const fire = (rpm / 60) * 3;
    const n = rpm / 7000;
    set(e.o1.o.frequency, fire, 0.02);
    set(e.o2.o.frequency, fire * 0.5, 0.02);
    set(e.o3.o.frequency, fire / 3, 0.02);
    set(e.o4.o.frequency, fire * 2, 0.02);
    set(e.wob.o.frequency, rpm / 60 / 2, 0.02);
    set(e.fan.o.frequency, (rpm / 60) * 1.8 * 11, 0.05);
    set(e.fan.g.gain, 0.006 + 0.012 * n, 0.1);
    const load = c.load;
    const dip = c.shiftDip ? 0.6 : 1;
    set(e.filter.frequency, 240 + 650 * n + 1300 * load * (0.4 + n), load > this.thrPrevLoad ? 0.03 : 0.12);
    set(e.pre.gain, 0.32 + 0.75 * load, 0.04);
    set(e.out.gain, (0.16 + 0.2 * load + 0.12 * n) * dip, 0.05);
    set(e.mech.g.gain, 0.01 + 0.035 * n + 0.02 * (1 - load) * n, 0.1);
    set(e.o2.g.gain, 0.14 + 0.08 * (1 - load), 0.1);
    set(e.wobGain.gain, 0.05 + 0.1 * (1 - load), 0.1);
    set(e.loadGain.gain, load * (0.35 + 0.6 * n) * dip, load > 0.4 ? 0.035 : 0.09);
    set(e.honk.frequency, 230 + fire * 1.15, 0.03);
    set(e.honkLp.frequency, 900 + 1500 * n, 0.05);
    set(e.roar.g.gain, load * (0.03 + 0.16 * n * n), 0.05);
    set(e.roar.f.frequency, 500 + fire * 2.2, 0.05);
    set(e.intake.g.gain, 0.04 + 0.2 * load * n, 0.05);
    set(e.intake.f.frequency, fire * 2.5, 0.05);
    const over = (1 - load) * clamp((rpm - 1100) / 2600, 0, 1);
    const fresh = es.lifted ? 0.55 + 0.45 * Math.exp(-es.liftT / 1.4) : 0.55;
    set(e.overGain.gain, over * fresh * 0.6, es.lifted ? 0.05 : 0.04);
    set(e.overLp.frequency, 160 + fire * 0.9, 0.05);
    set(e.overWob.gain, over * 0.7, 0.08);
    this.thrPrevLoad = load;
    if (es.lifted && rpm > 2400) {
      const rate = (7 * Math.exp(-es.liftT / 0.5) + 0.8 * clamp((rpm - 3000) / 2500, 0, 1)) * clamp((rpm - 2400) / 1800, 0, 1);
      let k = rate * dt;
      while (k > 0) { if (Math.random() < k) { this.crackle(Math.random() * dt, rpm); a.log('crackle'); } k -= 1; }
    }
  }
  stop(tc) {
    const set = (p, v, t) => this.a.set(p, v, t);
    set(this.out.gain, 0, tc);
    set(this.loadGain.gain, 0, 0.1); set(this.overGain.gain, 0, 0.1); set(this.roar.g.gain, 0, 0.1);
  }
  reset(now) {
    for (const prm of [this.out.gain, this.loadGain.gain, this.overGain.gain, this.barkGain.gain, this.roar.g.gain]) { prm.cancelScheduledValues(now); prm.setValueAtTime(0, now); }
  }
}
