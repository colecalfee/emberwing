// All sound is synthesised at runtime with WebAudio (no samples, no licences).
// Audio starts only after the first user gesture. Mute persists across replays.
import { clamp, lerp, store, mulberry32 } from './noise.js';
import { Flat6 } from './flat6.js';

const MUTE_KEY = 'tangerine.muted';

function noiseBuffer(ctx, rng, seconds = 4, color = 'pink') {
  const n = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
  for (let i = 0; i < n; i++) {
    const w = rng() * 2 - 1;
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

function crunchBuffer(ctx, rng, seconds = 2) {
  // dense random grains with fast decay: gravel under a tyre
  const n = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let i = 0;
  while (i < n) {
    const len = Math.floor(ctx.sampleRate * (0.002 + rng() * 0.01));
    const amp = rng() ** 2;
    for (let k = 0; k < len && i + k < n; k++) d[i + k] += (rng() * 2 - 1) * amp * Math.exp(-k / (len * 0.25));
    i += Math.floor(ctx.sampleRate * (0.001 + rng() * 0.006));
  }
  return buf;
}

function impulseResponse(ctx, rng, seconds = 2.2, decay = 2.6) {
  const n = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < n; i++) {
      const t = i / n;
      // early reflections off steel walls + diffuse tail
      const er = i < ctx.sampleRate * 0.08 && rng() < 0.004 ? (rng() * 2 - 1) * 0.8 : 0;
      d[i] = ((rng() * 2 - 1) * Math.pow(1 - t, decay) + er) * 0.6;
    }
  }
  return buf;
}

export class Audio {
  constructor() {
    this.ctx = null;
    this.muted = store.get(MUTE_KEY) === '1';
    this.started = false;
    this.ticks = [];
    this.t = 0;
    this.tickRate = 0;
    // one seed drives every random choice the mixer makes (noise, gravel, gusts), so two renders
    // of the same drive differ only in what is deliberately changed
    this.seed = (Math.random() * 2 ** 32) >>> 0;
    this.interior = 0;
  }

  /** Call from a user gesture. */
  start(offlineCtx = null) {
    if (this.started) { if (!this.offline) this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC && !offlineCtx) return;
    const ctx = (this.ctx = offlineCtx || new AC());
    this.started = true;
    this.rng = mulberry32(this.seed);
    this.gustPhase = this.rng() * 100;
    const now = ctx.currentTime;

    this.master = ctx.createGain();
    this.master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.25;
    // a little headroom after the compressor, so its overshoots stay under full scale
    const trim = ctx.createGain(); trim.gain.value = 0.9;
    this.master.connect(comp).connect(trim).connect(ctx.destination);
    this.master.gain.setTargetAtTime(this.muted ? 0 : 0.75, now, 0.4);

    // reverb (hangar)
    this.verb = ctx.createConvolver();
    this.verb.buffer = impulseResponse(ctx, this.rng);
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

    this.pink = noiseBuffer(ctx, this.rng, 4, 'pink');
    this.white = noiseBuffer(ctx, this.rng, 2, 'white');
    this.brown = noiseBuffer(ctx, this.rng, 4, 'brown');
    this.crunch = crunchBuffer(ctx, this.rng, 2);

    // ---- wind / place ----
    this.windLow = this.loop(this.brown, 'lowpass', 380, 0.6, this.envBus, 0.0);
    this.windHigh = this.loop(this.pink, 'bandpass', 1400, 0.6, this.envBus, 0.0);
    this.rustle = this.loop(this.white, 'bandpass', 4200, 1.2, this.envBus, 0.0);
    this.windLow.g.gain.setTargetAtTime(0.5, now, 1.5);
    this.windHigh.g.gain.setTargetAtTime(0.06, now, 2.0);
    // wind at speed (rush)
    this.rush = this.loop(this.pink, 'bandpass', 700, 0.5, this.carBus, 0);

    this.engState = { lifted: false, liftT: 9, onT: 0, openT: 0, peakThr: 0 };

    // ---- surface under the tyres ----
    this.roll = this.loop(this.brown, 'lowpass', 260, 0.7, this.carBus, 0);
    this.hiss = this.loop(this.pink, 'bandpass', 900, 0.8, this.carBus, 0);
    this.grit = this.loop(this.crunch, 'bandpass', 2400, 0.8, this.carBus, 0);
    // gravel being ploughed sideways by a sliding tyre: a broad granular wash, no tone
    this.slide = this.loop(this.crunch, 'bandpass', 750, 0.55, this.carBus, 0);
    this.slideLow = this.loop(this.brown, 'lowpass', 220, 0.7, this.carBus, 0);
    this.stoneBus = ctx.createGain(); this.stoneBus.gain.value = 1;
    this.stoneBus.connect(this.carBus);
    this.slipEnv = 0;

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

    // ---- car engine (built last, so swapping it never changes anything above) ----
    this.engBus = ctx.createGain();
    this.engBus.gain.value = this.engineTrim ?? 1;
    this.engBus.connect(this.carBus);
    this.engine = new (this.EngineClass || Flat6)(this, this.engBus);
    this.eng = this.engine; // .out is the engine's output gain (read by the browser checks)
    this.ready = this.engine.ready;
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
  loop(buffer, ftype, freq, q, dest, gain, rng = this.rng) {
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
    src.start(0, rng() * buffer.duration);
    return { src, f, g };
  }
  /** capture mode keeps a list of what the mixer decided, for measurement */
  log(kind) { if (this.events) this.events.push([+this.ctx.currentTime.toFixed(3), kind]); }
  set(param, v, tc = 0.06) {
    param.setTargetAtTime(v, this.ctx.currentTime, tc);
  }

  setMuted(m) {
    this.muted = m;
    store.set(MUTE_KEY, m ? '1' : '0');
    if (this.ctx) this.set(this.master.gain, m ? 0 : 0.75, 0.05);
  }
  setPaused(p) {
    if (!this.ctx) return;
    if (p) this.ctx.suspend(); else this.ctx.resume();
  }

  // ---- one-shots -----------------------------------------------------------
  burst({ freq = 1000, q = 1, dur = 0.08, gain = 0.3, type = 'bandpass', dest = null, rate = 1, buffer = null, attack = 0.002, when = 0, pan = null, rng = this.rng }) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + when;
    const src = ctx.createBufferSource();
    src.buffer = buffer || this.white;
    src.playbackRate.value = rate;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let out = dest || this.sfx;
    if (pan !== null && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(out); out = p; }
    src.connect(f).connect(g).connect(out);
    src.start(t, rng() * (src.buffer.duration - dur - 0.1));
    src.stop(t + dur + 0.05);
  }
  thud(freq = 70, dur = 0.18, gain = 0.4, dest = null, when = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + when;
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
    const f = 2600 + this.rng() * 3800;
    this.burst({ freq: f, q: 8 + this.rng() * 10, dur: 0.05 + this.rng() * 0.06, gain: 0.05 + this.rng() * 0.06 });
  }
  footstep(surface, interior) {
    if (!this.ctx) return;
    if (surface === 'concrete') {
      this.burst({ freq: 1900 + this.rng() * 500, q: 1.4, dur: 0.07, gain: 0.16 });
      this.burst({ freq: 380, q: 1, dur: 0.06, gain: 0.12, type: 'lowpass' });
    } else {
      this.burst({ freq: 1100 + this.rng() * 600, q: 0.7, dur: 0.16, gain: 0.16, buffer: this.crunch, rate: 0.8 + this.rng() * 0.4 });
      this.burst({ freq: 220, q: 0.8, dur: 0.08, gain: 0.08, type: 'lowpass' });
    }
    void interior;
  }
  doorOpen() { this.burst({ freq: 900, q: 3, dur: 0.12, gain: 0.12 }); this.burst({ freq: 300, q: 2, dur: 0.2, gain: 0.1 }); }
  doorClose() { this.thud(85, 0.22, 0.45); this.burst({ freq: 2200, q: 2, dur: 0.05, gain: 0.12 }); }
  impact(strength) { this.thud(55, 0.3, clamp(strength * 0.12, 0.05, 0.6)); this.burst({ freq: 700, q: 0.8, dur: 0.12, gain: clamp(strength * 0.05, 0.02, 0.3), buffer: this.crunch }); }
  bump(strength) { this.thud(48 + this.rng() * 20, 0.16, clamp(strength * 0.18, 0.02, 0.35), this.carBus); }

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

  // ---- engine and gravel one-shots ------------------------------------------
  ping(freq, dur, gain, when, dest, pan) {
    const ctx = this.ctx, t = ctx.currentTime + when;
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(freq * 0.94, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.001); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let out = dest;
    if (pan !== null && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(out); out = p; }
    o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
  }
  /** a single stone off the tyre: hard click, sometimes a ringing floorpan hit or a dull wheel-well knock */
  stone(when, se) {
    const r = this.rng();
    const amp = (0.3 + 0.7 * this.rng() ** 2) * (0.35 + 0.65 * Math.min(1, se));
    const pan = (this.rng() - 0.5) * 1.2;
    if (r < 0.62) {
      this.burst({ freq: 3200 + this.rng() * 5000, q: 4 + this.rng() * 8, dur: 0.01 + this.rng() * 0.018, gain: 0.55 * amp, attack: 0.0006, dest: this.stoneBus, when, pan });
    } else if (r < 0.9) {
      this.burst({ freq: 2400 + this.rng() * 2400, q: 3, dur: 0.016, gain: 0.42 * amp, attack: 0.0006, dest: this.stoneBus, when, pan });
      this.ping(900 + this.rng() * 1500, 0.05 + this.rng() * 0.05, 0.09 * amp, when, this.stoneBus, pan);
    } else {
      this.burst({ freq: 260 + this.rng() * 180, q: 1.2, dur: 0.07, gain: 0.32 * amp, attack: 0.001, dest: this.stoneBus, when, pan, type: 'lowpass' });
      this.burst({ freq: 1200, q: 1.5, dur: 0.02, gain: 0.12 * amp, attack: 0.0006, dest: this.stoneBus, when, pan });
    }
  }
  // ---- per-frame update ------------------------------------------------------
  /**
   * s: { dt, car: {on, rpm, load, speed, surf weights, slip, airborne}, wind, interior, plane: {on, rpm, speed}, ticking }
   */
  update(s) {
    if (!this.ctx || (this.ctx.state !== 'running' && !this.offline)) return;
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
    const es = this.engState;
    const sp = c.speed;
    const ground = c.grounded ? 1 : 0;
    // ---- engine ----
    // The voice itself lives in flat6.js. The mixer only tracks the throttle transitions
    // (lift, back on the gas) so they can be logged and measured.
    const thr = c.on ? (c.thr ?? c.load) : 0;
    if (c.on) {
      const rpm = Math.max(500, c.rpm);
      // transitions (smoothed throttle, so a shift cut is not mistaken for a lift)
      // a lift only counts after the throttle was held open (>0.6 for 0.3 s), so feathering
      // the key at part throttle stays a steady light load instead of a string of barks
      if (thr > 0.6) es.openT += dt; else if (thr < 0.4) es.openT = 0;
      if (!es.lifted && thr < 0.22 && es.peakThr > 0.55) {
        es.lifted = true; es.liftT = 0;
        this.engine.onLift(rpm);
        this.log('lift');
      } else if (es.lifted && thr > 0.5) {
        es.lifted = false;
        if (es.liftT > 0.35 && rpm > 1500) { this.engine.onTipIn(rpm, Math.min(1, es.liftT / 0.8)); this.log('tipin'); }
        es.peakThr = thr;
      }
      if (es.lifted) es.liftT += dt; else es.onT += dt;
      if (es.openT > 0.3) es.peakThr = 1;
      else if (!es.lifted && thr < 0.22) es.peakThr = 0;

      this.engine.update(c, dt, es);
    } else {
      this.engine.stop(c.stopTc ?? 0.12);
      es.lifted = false; es.peakThr = 0; es.liftT = 9;
    }

    // ---- tyres & surface ----
    const sw = c.surf || [];
    const crunch = c.crunch ?? 0;
    const rough = sw[1] || 0, concrete = sw[5] || 0, desert = sw[4] || 0;
    const spN = clamp(sp / 40, 0, 1.4);
    // rear slide: m/s of sideways scrub at the rear tyres (plus wheelspin)
    const slideV = c.slideV ?? 0;
    const slipTarget = ground * clamp(slideV / 4.5, 0, 1.3);
    // build quickly, let go quickly once the tyres hook up
    this.slipEnv += (slipTarget - this.slipEnv) * (1 - Math.exp(-dt / (slipTarget > this.slipEnv ? 0.07 : 0.16)));
    const se = this.slipEnv;
    set(this.roll.g.gain, ground * (0.25 + 0.5 * rough + 0.3 * desert) * spN * (1 - 0.6 * concrete), 0.08);
    set(this.roll.f.frequency, 160 + 300 * spN + 200 * rough, 0.1);
    set(this.hiss.g.gain, ground * (0.025 + 0.04 * (1 - crunch)) * spN, 0.08);
    set(this.hiss.f.frequency, concrete > 0.5 ? 650 : 1000 + 600 * spN, 0.1);
    // straight-line gravel stays a low hiss; it brightens and thickens with the slide
    set(this.grit.g.gain, ground * crunch * clamp(Math.max(sp, 2 * slideV) / 12, 0, 1) * (0.2 + 0.18 * se), 0.06);
    set(this.grit.f.frequency, 1500 + 700 * se, 0.08);
    set(this.grit.src.playbackRate, 0.45 + clamp(sp / 30, 0, 1.2) + 0.3 * se, 0.1);
    // how fast rubber is moving over ground: the car's own speed, or a spinning tyre's when it is barely moving
    const moving = Math.max(sp, 2 * slideV);
    const wash = se * clamp(moving / 6, 0, 1) * (0.2 + 0.8 * crunch) * (1 - concrete * 0.7);
    set(this.slide.g.gain, wash * 0.75, 0.03);
    set(this.slide.f.frequency, 600 + 500 * se, 0.06);
    set(this.slide.src.playbackRate, 0.55 + 0.35 * se, 0.08);
    set(this.slideLow.g.gain, wash * 0.5, 0.04);
    // stones off the tyre, hitting the floorpan and wheel wells
    const stoneRate = ground * crunch * (1.2 * clamp(sp / 18, 0, 1) + 110 * Math.pow(Math.min(se, 1.3), 1.5)) * clamp(moving / 4, 0, 1);
    let ks = stoneRate * dt;
    while (ks > 0) { if (this.rng() < ks) { this.stone(this.rng() * dt, se); this.log('stone'); } ks -= 1; }
    if (this.events) this.slipTrace.push([+this.ctx.currentTime.toFixed(3), +se.toFixed(3)]);
    set(this.rush.g.gain, Math.pow(clamp(sp / 50, 0, 1.4), 2) * 0.32, 0.15);
    set(this.rush.f.frequency, 500 + sp * 22, 0.2);

    // cooling ticks after the engine is switched off
    if (s.ticking > 0) {
      const rate = 3.5 * Math.exp(-s.ticking / 9);
      if (this.rng() < rate * dt) this.tick();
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
    this.engine.reset(now);
    for (const prm of [this.pl.out.gain, this.roll.g.gain, this.hiss.g.gain, this.grit.g.gain, this.slide.g.gain, this.slideLow.g.gain, this.rush.g.gain]) {
      prm.cancelScheduledValues(now);
      prm.setValueAtTime(0, now);
    }
    if (this._cleanup) for (const n of this._cleanup) { try { n.stop(); } catch { /* already stopped */ } }
    this._cleanup = null;
    this.slipEnv = 0;
    Object.assign(this.engState, { lifted: false, liftT: 9, peakThr: 0, openT: 0 });
  }
}
