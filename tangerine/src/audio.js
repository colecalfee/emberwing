// All sound is synthesised at runtime with WebAudio (no samples, no licences).
// Audio starts only after the first user gesture. Mute persists across replays.
import { clamp, lerp } from './noise.js';

const MUTE_KEY = 'tangerine.muted';

function noiseBuffer(ctx, seconds = 4, color = 'pink') {
  const n = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
  for (let i = 0; i < n; i++) {
    const w = Math.random() * 2 - 1;
    if (color === 'white') d[i] = w * 0.5;
    else if (color === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
    else {
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
    }
  }
  // crossfade the loop seam
  const fade = Math.floor(ctx.sampleRate * 0.05);
  for (let i = 0; i < fade; i++) { const t = i / fade; d[i] = d[i] * t + d[n - fade + i] * (1 - t); }
  return buf;
}

function crunchBuffer(ctx, seconds = 2) {
  // dense random grains with fast decay: gravel under a tyre
  const n = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let i = 0;
  while (i < n) {
    const len = Math.floor(ctx.sampleRate * (0.002 + Math.random() * 0.01));
    const amp = Math.random() ** 2;
    for (let k = 0; k < len && i + k < n; k++) d[i + k] += (Math.random() * 2 - 1) * amp * Math.exp(-k / (len * 0.25));
    i += Math.floor(ctx.sampleRate * (0.001 + Math.random() * 0.006));
  }
  return buf;
}

function impulseResponse(ctx, seconds = 2.2, decay = 2.6) {
  const n = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < n; i++) {
      const t = i / n;
      // early reflections off steel walls + diffuse tail
      const er = i < ctx.sampleRate * 0.08 && Math.random() < 0.004 ? (Math.random() * 2 - 1) * 0.8 : 0;
      d[i] = ((Math.random() * 2 - 1) * Math.pow(1 - t, decay) + er) * 0.6;
    }
  }
  return buf;
}

export class Audio {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem(MUTE_KEY) === '1';
    this.started = false;
    this.ticks = [];
    this.t = 0;
    this.tickRate = 0;
    this.gustPhase = Math.random() * 100;
    this.interior = 0;
  }

  /** Call from a user gesture. */
  start() {
    if (this.started) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.started = true;
    const now = ctx.currentTime;

    this.master = ctx.createGain();
    this.master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.25;
    this.master.connect(comp).connect(ctx.destination);
    this.master.gain.setTargetAtTime(this.muted ? 0 : 0.9, now, 0.4);

    // reverb (hangar)
    this.verb = ctx.createConvolver();
    this.verb.buffer = impulseResponse(ctx);
    this.verbGain = ctx.createGain();
    this.verbGain.gain.value = 0;
    this.verb.connect(this.verbGain).connect(this.master);

    // buses
    this.envBus = ctx.createGain();
    this.envFilter = ctx.createBiquadFilter();
    this.envFilter.type = 'lowpass';
    this.envFilter.frequency.value = 9000;
    this.envBus.connect(this.envFilter).connect(this.master);
    this.carBus = ctx.createGain();
    this.carBus.gain.value = 1;
    this.carBus.connect(this.master);
    this.carBus.connect(this.sendVerb(0.25));
    this.sfx = ctx.createGain();
    this.sfx.connect(this.master);
    this.sfxVerb = this.sendVerb(1);
    this.sfx.connect(this.sfxVerb);

    this.pink = noiseBuffer(ctx, 4, 'pink');
    this.white = noiseBuffer(ctx, 2, 'white');
    this.brown = noiseBuffer(ctx, 4, 'brown');
    this.crunch = crunchBuffer(ctx, 2);

    // ---- wind / place ----
    this.windLow = this.loop(this.brown, 'lowpass', 380, 0.6, this.envBus, 0.0);
    this.windHigh = this.loop(this.pink, 'bandpass', 1400, 0.6, this.envBus, 0.0);
    this.rustle = this.loop(this.white, 'bandpass', 4200, 1.2, this.envBus, 0.0);
    this.windLow.g.gain.setTargetAtTime(0.5, now, 1.5);
    this.windHigh.g.gain.setTargetAtTime(0.06, now, 2.0);
    // wind at speed (rush)
    this.rush = this.loop(this.pink, 'bandpass', 700, 0.5, this.carBus, 0);

    // ---- engine: flat six ----
    this.eng = {};
    const e = this.eng;
    e.out = ctx.createGain(); e.out.gain.value = 0;
    e.filter = ctx.createBiquadFilter(); e.filter.type = 'lowpass'; e.filter.frequency.value = 800; e.filter.Q.value = 0.9;
    e.shaper = ctx.createWaveShaper();
    e.shaper.curve = this.softClip(2.2);
    e.pre = ctx.createGain(); e.pre.gain.value = 0.6;
    e.pre.connect(e.shaper).connect(e.filter).connect(e.out).connect(this.carBus);
    e.o1 = this.osc('sawtooth', 50, e.pre, 0.5);
    e.o2 = this.osc('square', 25, e.pre, 0.16);
    e.o3 = this.osc('sine', 16, e.out, 0.5); // crank weight, bypasses the filter
    e.o4 = this.osc('triangle', 100, e.pre, 0.12);
    e.fan = this.osc('sine', 600, e.out, 0.0);
    e.intake = this.loop(this.pink, 'bandpass', 300, 1.2, e.out, 0);
    e.mech = this.loop(this.white, 'bandpass', 3200, 2, e.out, 0);

    // ---- surface under the tyres ----
    this.roll = this.loop(this.brown, 'lowpass', 260, 0.7, this.carBus, 0);
    this.hiss = this.loop(this.pink, 'bandpass', 900, 0.8, this.carBus, 0);
    this.grit = this.loop(this.crunch, 'bandpass', 2400, 0.8, this.carBus, 0);
    this.slide = this.loop(this.pink, 'bandpass', 1500, 1.3, this.carBus, 0);

    // ---- plane engine ----
    this.pl = {};
    const p = this.pl;
    p.out = ctx.createGain(); p.out.gain.value = 0;
    p.filter = ctx.createBiquadFilter(); p.filter.type = 'lowpass'; p.filter.frequency.value = 900;
    p.pre = ctx.createGain(); p.pre.gain.value = 0.7;
    p.shaper = ctx.createWaveShaper(); p.shaper.curve = this.softClip(3);
    p.pre.connect(p.shaper).connect(p.filter).connect(p.out);
    p.out.connect(this.master);
    p.out.connect(this.sendVerb(0.5));
    p.o1 = this.osc('sawtooth', 40, p.pre, 0.5);
    p.o2 = this.osc('square', 20, p.pre, 0.2);
    p.whoosh = this.loop(this.pink, 'bandpass', 500, 0.7, p.out, 0);
    p.lfo = this.osc('sine', 40, null, 1);
    p.lfoGain = ctx.createGain(); p.lfoGain.gain.value = 0;
    p.lfo.o.connect(p.lfoGain).connect(p.whoosh.g.gain);
  }

  sendVerb(amount) {
    const g = this.ctx.createGain();
    g.gain.value = amount;
    g.connect(this.verb);
    return g;
  }
  softClip(k) {
    const n = 1024, c = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(k * x) / Math.tanh(k); }
    return c;
  }
  osc(type, freq, dest, gain) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    o.connect(g);
    if (dest) g.connect(dest);
    o.start();
    return { o, g };
  }
  loop(buffer, ftype, freq, q, dest, gain) {
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.loopStart = 0;
    src.playbackRate.value = 1;
    const f = this.ctx.createBiquadFilter();
    f.type = ftype; f.frequency.value = freq; f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(f).connect(g).connect(dest);
    src.start(0, Math.random() * buffer.duration);
    return { src, f, g };
  }
  set(param, v, tc = 0.06) {
    param.setTargetAtTime(v, this.ctx.currentTime, tc);
  }

  setMuted(m) {
    this.muted = m;
    localStorage.setItem(MUTE_KEY, m ? '1' : '0');
    if (this.ctx) this.set(this.master.gain, m ? 0 : 0.9, 0.05);
  }
  setPaused(p) {
    if (!this.ctx) return;
    if (p) this.ctx.suspend(); else this.ctx.resume();
  }

  // ---- one-shots -----------------------------------------------------------
  burst({ freq = 1000, q = 1, dur = 0.08, gain = 0.3, type = 'bandpass', dest = null, rate = 1, buffer = null, attack = 0.002 }) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = buffer || this.white;
    src.playbackRate.value = rate;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(dest || this.sfx);
    src.start(t, Math.random());
    src.stop(t + dur + 0.05);
  }
  thud(freq = 70, dur = 0.18, gain = 0.4, dest = null) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq * 1.6, t);
    o.frequency.exponentialRampToValueAtTime(freq, t + dur * 0.5);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest || this.sfx);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  tick() {
    // cooling metal: a short bright click with a faint ring
    const f = 2600 + Math.random() * 3800;
    this.burst({ freq: f, q: 8 + Math.random() * 10, dur: 0.05 + Math.random() * 0.06, gain: 0.05 + Math.random() * 0.06 });
  }
  footstep(surface, interior) {
    if (!this.ctx) return;
    if (surface === 'concrete') {
      this.burst({ freq: 1900 + Math.random() * 500, q: 1.4, dur: 0.07, gain: 0.16 });
      this.burst({ freq: 380, q: 1, dur: 0.06, gain: 0.12, type: 'lowpass' });
    } else {
      this.burst({ freq: 1100 + Math.random() * 600, q: 0.7, dur: 0.16, gain: 0.16, buffer: this.crunch, rate: 0.8 + Math.random() * 0.4 });
      this.burst({ freq: 220, q: 0.8, dur: 0.08, gain: 0.08, type: 'lowpass' });
    }
    void interior;
  }
  doorOpen() { this.burst({ freq: 900, q: 3, dur: 0.12, gain: 0.12 }); this.burst({ freq: 300, q: 2, dur: 0.2, gain: 0.1 }); }
  doorClose() { this.thud(85, 0.22, 0.45); this.burst({ freq: 2200, q: 2, dur: 0.05, gain: 0.12 }); }
  impact(strength) { this.thud(55, 0.3, clamp(strength * 0.12, 0.05, 0.6)); this.burst({ freq: 700, q: 0.8, dur: 0.12, gain: clamp(strength * 0.05, 0.02, 0.3), buffer: this.crunch }); }
  bump(strength) { this.thud(48 + Math.random() * 20, 0.16, clamp(strength * 0.18, 0.02, 0.35), this.carBus); }

  starter(duration = 1.0) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 160;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 11;
    const lg = ctx.createGain(); lg.gain.value = 0.5;
    const g = ctx.createGain(); g.gain.value = 0;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    lfo.connect(lg).connect(g.gain);
    o.connect(f).connect(g).connect(this.carBus);
    g.gain.setValueAtTime(0.0, t);
    g.gain.linearRampToValueAtTime(0.18, t + 0.05);
    g.gain.setValueAtTime(0.18, t + duration - 0.1);
    g.gain.linearRampToValueAtTime(0, t + duration);
    o.start(t); lfo.start(t); o.stop(t + duration + 0.05); lfo.stop(t + duration + 0.05);
    this._cleanup = [o, lfo];
  }

  // ---- per-frame update ------------------------------------------------------
  /**
   * s: { dt, car: {on, rpm, load, speed, surf weights, slip, airborne}, wind, interior, plane: {on, rpm, speed}, ticking }
   */
  update(s) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const dt = s.dt;
    this.t += dt;
    const set = (p, v, tc) => this.set(p, v, tc);
    // gusts
    this.gustPhase += dt;
    const g = 0.5 + 0.3 * Math.sin(this.gustPhase * 0.23) + 0.2 * Math.sin(this.gustPhase * 0.71 + 1.3) + 0.12 * Math.sin(this.gustPhase * 1.9);
    const interior = s.interior;
    this.interior = interior;
    const envLevel = lerp(1, 0.35, interior) * (s.envDuck ?? 1);
    set(this.windLow.g.gain, (0.32 + 0.4 * g) * envLevel, 0.4);
    set(this.windLow.f.frequency, 260 + 260 * g, 0.4);
    set(this.windHigh.g.gain, (0.02 + 0.07 * g * g) * envLevel, 0.4);
    set(this.windHigh.f.frequency, 900 + 900 * g, 0.5);
    set(this.rustle.g.gain, (0.006 + 0.02 * Math.max(0, g - 0.55)) * envLevel * (1 - interior), 0.3);
    set(this.envFilter.frequency, lerp(9000, 900, interior), 0.25);
    set(this.verbGain.gain, lerp(0.0, 0.55, interior), 0.25);

    const c = s.car;
    const e = this.eng;
    // engine
    if (c.on) {
      const rpm = Math.max(500, c.rpm);
      const fire = (rpm / 60) * 3;
      set(e.o1.o.frequency, fire, 0.02);
      set(e.o2.o.frequency, fire * 0.5, 0.02);
      set(e.o3.o.frequency, fire / 3, 0.02);
      set(e.o4.o.frequency, fire * 2, 0.02);
      set(e.fan.o.frequency, (rpm / 60) * 1.8 * 11, 0.05);
      set(e.fan.g.gain, 0.006 + 0.012 * (rpm / 7000), 0.1);
      const load = c.load;
      const n = rpm / 7000;
      set(e.filter.frequency, 260 + 900 * n + 2300 * load * (0.4 + n), 0.04);
      set(e.pre.gain, 0.35 + 0.9 * load, 0.04);
      set(e.out.gain, (0.16 + 0.26 * load + 0.12 * n) * (c.shiftDip ? 0.6 : 1), 0.05);
      set(e.intake.g.gain, 0.05 + 0.25 * load * n, 0.05);
      set(e.intake.f.frequency, fire * 2.5, 0.05);
      set(e.mech.g.gain, 0.01 + 0.04 * n, 0.1);
      set(e.o2.g.gain, 0.16 + 0.12 * (1 - load), 0.1); // burble on the overrun
    } else {
      set(e.out.gain, 0, c.stopTc ?? 0.12);
    }
    // overrun pops
    if (c.on && c.load < 0.05 && c.rpm > 3800 && Math.random() < dt * 3) {
      this.burst({ freq: 260 + Math.random() * 200, q: 1.2, dur: 0.05, gain: 0.12, dest: this.carBus });
    }
    // tyres & surface
    const sp = c.speed;
    const sw = c.surf || [];
    const crunch = c.crunch ?? 0;
    const rough = sw[1] || 0, concrete = sw[5] || 0, desert = sw[4] || 0;
    const ground = c.grounded ? 1 : 0;
    const spN = clamp(sp / 40, 0, 1.4);
    set(this.roll.g.gain, ground * (0.25 + 0.5 * rough + 0.3 * desert) * spN * (1 - 0.6 * concrete), 0.08);
    set(this.roll.f.frequency, 160 + 300 * spN + 200 * rough, 0.1);
    set(this.hiss.g.gain, ground * (0.03 + 0.05 * (1 - crunch)) * spN, 0.08);
    set(this.hiss.f.frequency, concrete > 0.5 ? 650 : 1000 + 600 * spN, 0.1);
    set(this.grit.g.gain, ground * crunch * clamp(sp / 12, 0, 1) * 0.55, 0.06);
    set(this.grit.src.playbackRate, 0.5 + clamp(sp / 25, 0, 1.6), 0.1);
    set(this.slide.g.gain, ground * clamp(c.slip * 1.6, 0, 1) * clamp(sp / 8, 0, 1) * (0.25 + 0.5 * crunch) * (1 - concrete * 0.5), 0.05);
    set(this.rush.g.gain, Math.pow(clamp(sp / 50, 0, 1.4), 2) * 0.32, 0.15);
    set(this.rush.f.frequency, 500 + sp * 22, 0.2);

    // cooling ticks after the engine is switched off
    if (s.ticking > 0) {
      const rate = 3.5 * Math.exp(-s.ticking / 9);
      if (Math.random() < rate * dt) this.tick();
    }

    // plane
    const p = this.pl;
    const pl = s.plane;
    if (pl && pl.on) {
      const rpm = pl.rpm;
      const fire = (rpm / 60) * 2;
      set(p.o1.o.frequency, fire, 0.05);
      set(p.o2.o.frequency, fire * 0.5, 0.05);
      set(p.lfo.o.frequency, fire, 0.05);
      set(p.filter.frequency, 400 + rpm * 0.6, 0.1);
      set(p.out.gain, (0.15 + 0.35 * (rpm / 2700)) * (pl.distance ?? 1), 0.15);
      set(p.whoosh.g.gain, 0.04 + 0.12 * (rpm / 2700), 0.1);
      set(p.lfoGain.gain, 0.05 * (rpm / 2700), 0.1);
      set(p.whoosh.f.frequency, 300 + rpm * 0.25, 0.1);
    } else if (p) {
      set(p.out.gain, 0, 0.3);
    }
  }

  /** Silence transient layers for a replay (keeps the graph alive). */
  reset() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const prm of [this.eng.out.gain, this.pl.out.gain, this.roll.g.gain, this.hiss.g.gain, this.grit.g.gain, this.slide.g.gain, this.rush.g.gain]) {
      prm.cancelScheduledValues(now);
      prm.setValueAtTime(0, now);
    }
    if (this._cleanup) for (const n of this._cleanup) { try { n.stop(); } catch { /* already stopped */ } }
    this._cleanup = null;
  }
}
