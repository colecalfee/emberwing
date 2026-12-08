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
  start(offlineCtx = null) {
    if (this.started) { if (!this.offline) this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC && !offlineCtx) return;
    const ctx = (this.ctx = offlineCtx || new AC());
    this.started = true;
    const now = ctx.currentTime;

    this.master = ctx.createGain();
    this.master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.25;
    this.master.connect(comp).connect(ctx.destination);
    this.master.gain.setTargetAtTime(this.muted ? 0 : 0.75, now, 0.4);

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
    // the flat six's uneven beat: a slow wobble at crank rate on the main voice
    e.wob = this.osc('sine', 12, null, 1);
    e.wobGain = ctx.createGain(); e.wobGain.gain.value = 0;
    e.wob.o.connect(e.wobGain).connect(e.pre.gain);

    // ON LOAD: the same voices driven hard into a resonant intake honk
    e.loadIn = ctx.createGain(); e.loadIn.gain.value = 1;
    e.o1.g.connect(e.loadIn); e.o2.g.connect(e.loadIn);
    e.loadShaper = ctx.createWaveShaper(); e.loadShaper.curve = this.softClip(6);
    e.honk = ctx.createBiquadFilter(); e.honk.type = 'bandpass'; e.honk.frequency.value = 400; e.honk.Q.value = 2.4;
    e.honkLp = ctx.createBiquadFilter(); e.honkLp.type = 'lowpass'; e.honkLp.frequency.value = 2400;
    e.loadGain = ctx.createGain(); e.loadGain.gain.value = 0;
    e.loadIn.connect(e.loadShaper).connect(e.honk).connect(e.honkLp).connect(e.loadGain).connect(e.out);
    // tip-in bark rides the same honk with its own envelope
    e.barkGain = ctx.createGain(); e.barkGain.gain.value = 0;
    e.honkLp.connect(e.barkGain).connect(e.out);
    e.roar = this.loop(this.pink, 'bandpass', 900, 1.6, e.out, 0); // induction roar, only under load

    // ON LIFT: a low, loose exhaust burble (half-order voice + breath, wobbling at crank rate)
    e.overIn = ctx.createGain(); e.overIn.gain.value = 1;
    e.o2.g.connect(e.overIn);
    e.overNoise = this.loop(this.brown, 'lowpass', 500, 0.7, e.overIn, 0.9);
    e.overLp = ctx.createBiquadFilter(); e.overLp.type = 'lowpass'; e.overLp.frequency.value = 420; e.overLp.Q.value = 3;
    e.overGain = ctx.createGain(); e.overGain.gain.value = 0;
    e.overAm = ctx.createGain(); e.overAm.gain.value = 1;
    e.overIn.connect(e.overLp).connect(e.overAm).connect(e.overGain).connect(e.out);
    e.overWob = ctx.createGain(); e.overWob.gain.value = 0;
    e.wob.o.connect(e.overWob).connect(e.overAm.gain);
    this.engState = { lifted: false, liftT: 9, onT: 0, openT: 0, peakThr: 0, crackleT: 0, thrPrevLoad: 0 };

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
  /** capture mode keeps a list of what the mixer decided, for measurement */
  log(kind) { if (this.events) this.events.push([+this.ctx.currentTime.toFixed(3), kind]); }
  set(param, v, tc = 0.06) {
    param.setTargetAtTime(v, this.ctx.currentTime, tc);
  }

  setMuted(m) {
    this.muted = m;
    localStorage.setItem(MUTE_KEY, m ? '1' : '0');
    if (this.ctx) this.set(this.master.gain, m ? 0 : 0.75, 0.05);
  }
  setPaused(p) {
    if (!this.ctx) return;
    if (p) this.ctx.suspend(); else this.ctx.resume();
  }

  // ---- one-shots -----------------------------------------------------------
  burst({ freq = 1000, q = 1, dur = 0.08, gain = 0.3, type = 'bandpass', dest = null, rate = 1, buffer = null, attack = 0.002, when = 0, pan = null }) {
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
    src.start(t, Math.random() * (src.buffer.duration - dur - 0.1));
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
    const r = Math.random();
    const amp = (0.3 + 0.7 * Math.random() ** 2) * (0.35 + 0.65 * Math.min(1, se));
    const pan = (Math.random() - 0.5) * 1.2;
    if (r < 0.62) {
      this.burst({ freq: 3200 + Math.random() * 5000, q: 4 + Math.random() * 8, dur: 0.01 + Math.random() * 0.018, gain: 0.55 * amp, attack: 0.0006, dest: this.stoneBus, when, pan });
    } else if (r < 0.9) {
      this.burst({ freq: 2400 + Math.random() * 2400, q: 3, dur: 0.016, gain: 0.42 * amp, attack: 0.0006, dest: this.stoneBus, when, pan });
      this.ping(900 + Math.random() * 1500, 0.05 + Math.random() * 0.05, 0.09 * amp, when, this.stoneBus, pan);
    } else {
      this.burst({ freq: 260 + Math.random() * 180, q: 1.2, dur: 0.07, gain: 0.32 * amp, attack: 0.001, dest: this.stoneBus, when, pan, type: 'lowpass' });
      this.burst({ freq: 1200, q: 1.5, dur: 0.02, gain: 0.12 * amp, attack: 0.0006, dest: this.stoneBus, when, pan });
    }
  }
  /** overrun: one pop/crackle out of the exhaust */
  crackle(when, rpm) {
    const big = Math.random() < 0.25;
    this.burst({ freq: big ? 180 + Math.random() * 120 : 500 + Math.random() * 700, q: big ? 0.9 : 1.6, dur: big ? 0.06 : 0.018 + Math.random() * 0.02,
      gain: (big ? 0.2 : 0.09) * (0.5 + Math.random() * 0.5) * clamp(rpm / 4500, 0.4, 1.2), attack: 0.0008, type: big ? 'lowpass' : 'bandpass', dest: this.carBus, when, pan: (Math.random() - 0.5) * 0.3 });
  }
  /** the throttle closes: the intake exhales and the honk drops away */
  liftBreath(rpm) {
    const ctx = this.ctx, t = ctx.currentTime;
    const n = clamp(rpm / 6000, 0.3, 1.1);
    const src = ctx.createBufferSource(); src.buffer = this.pink;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.4;
    f.frequency.setValueAtTime(900 * n + 300, t); f.frequency.exponentialRampToValueAtTime(220, t + 0.35);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.16 * n, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    src.connect(f).connect(g).connect(this.carBus); src.start(t, Math.random() * 2); src.stop(t + 0.45);
  }
  /** back on the gas: bark through the honk, an intake gulp and a driveline clunk */
  tipIn(rpm, depth) {
    const ctx = this.ctx, t = ctx.currentTime, e = this.eng;
    const n = clamp(rpm / 6000, 0.3, 1.1);
    const bg = e.barkGain.gain;
    bg.cancelScheduledValues(t); bg.setValueAtTime(0, t);
    bg.linearRampToValueAtTime((0.45 + 0.35 * n) * (0.6 + 0.4 * depth), t + 0.025);
    bg.setTargetAtTime(0, t + 0.06, 0.09);
    this.burst({ freq: 380 + 260 * n, q: 1.3, dur: 0.24, gain: 0.2 * (0.6 + 0.4 * depth), attack: 0.012, buffer: this.pink, dest: this.carBus });
    this.thud(46, 0.13, 0.16 * depth, this.carBus);
    this.burst({ freq: 160, q: 1, dur: 0.06, gain: 0.08 * depth, type: 'lowpass', dest: this.carBus });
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
    const e = this.eng;
    const es = this.engState;
    const sp = c.speed;
    const ground = c.grounded ? 1 : 0;
    // ---- engine: three distinct states ----
    // ON LOAD  - throttle held: intake honk and induction roar open up, the voice hardens.
    // ON LIFT  - throttle released: honk collapses, a low wobbling burble and crackle on the overrun.
    // TIP-IN   - back on the gas after a lift: a short bark through the honk and a driveline clunk.
    const thr = c.on ? (c.thr ?? c.load) : 0;
    if (c.on) {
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

      // transitions (smoothed throttle, so a shift cut is not mistaken for a lift)
      // a lift only counts after the throttle was held open (>0.6 for 0.3 s), so feathering
      // the key at part throttle stays a steady light load instead of a string of barks
      if (thr > 0.6) es.openT += dt; else if (thr < 0.4) es.openT = 0;
      if (!es.lifted && thr < 0.22 && es.peakThr > 0.55) {
        es.lifted = true; es.liftT = 0; es.crackleT = 0;
        this.liftBreath(rpm);
        this.log('lift');
      } else if (es.lifted && thr > 0.5) {
        es.lifted = false;
        if (es.liftT > 0.35 && rpm > 1500) { this.tipIn(rpm, Math.min(1, es.liftT / 0.8)); this.log('tipin'); }
        es.peakThr = thr;
      }
      if (es.lifted) es.liftT += dt; else es.onT += dt;
      if (es.openT > 0.3) es.peakThr = 1;
      else if (!es.lifted && thr < 0.22) es.peakThr = 0;

      const load = c.load; // throttle x shift cut
      const dip = c.shiftDip ? 0.6 : 1;
      // base voice
      set(e.filter.frequency, 240 + 650 * n + 1300 * load * (0.4 + n), load > es.thrPrevLoad ? 0.03 : 0.12);
      set(e.pre.gain, 0.32 + 0.75 * load, 0.04);
      set(e.out.gain, (0.16 + 0.2 * load + 0.12 * n) * dip, 0.05);
      set(e.mech.g.gain, 0.01 + 0.035 * n + 0.02 * (1 - load) * n, 0.1);
      set(e.o2.g.gain, 0.14 + 0.08 * (1 - load), 0.1);
      set(e.wobGain.gain, 0.05 + 0.1 * (1 - load), 0.1);
      // load layer
      set(e.loadGain.gain, load * (0.35 + 0.6 * n) * dip, load > 0.4 ? 0.035 : 0.09);
      set(e.honk.frequency, 230 + fire * 1.15, 0.03);
      set(e.honkLp.frequency, 900 + 1500 * n, 0.05);
      set(e.roar.g.gain, load * (0.03 + 0.16 * n * n), 0.05);
      set(e.roar.f.frequency, 500 + fire * 2.2, 0.05);
      set(e.intake.g.gain, 0.04 + 0.2 * load * n, 0.05);
      set(e.intake.f.frequency, fire * 2.5, 0.05);
      // lift layer: strongest just after the lift, settling as revs fall
      const over = (1 - load) * clamp((rpm - 1100) / 2600, 0, 1);
      const fresh = es.lifted ? 0.55 + 0.45 * Math.exp(-es.liftT / 1.4) : 0.55;
      set(e.overGain.gain, over * fresh * 0.6, es.lifted ? 0.05 : 0.04);
      set(e.overLp.frequency, 160 + fire * 0.9, 0.05);
      set(e.overWob.gain, over * 0.7, 0.08);
      es.thrPrevLoad = load;

      // overrun crackle: dense right after a lift from high revs, thinning out
      if (es.lifted && rpm > 2400) {
        es.crackleT += dt;
        const rate = (7 * Math.exp(-es.liftT / 0.5) + 0.8 * clamp((rpm - 3000) / 2500, 0, 1)) * clamp((rpm - 2400) / 1800, 0, 1);
        let k = rate * dt;
        while (k > 0) { if (Math.random() < k) { this.crackle(Math.random() * dt, rpm); this.log('crackle'); } k -= 1; }
      }
    } else {
      set(e.out.gain, 0, c.stopTc ?? 0.12);
      set(e.loadGain.gain, 0, 0.1); set(e.overGain.gain, 0, 0.1); set(e.roar.g.gain, 0, 0.1);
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
    set(this.grit.g.gain, ground * crunch * clamp(sp / 12, 0, 1) * (0.2 + 0.18 * se), 0.06);
    set(this.grit.f.frequency, 1500 + 700 * se, 0.08);
    set(this.grit.src.playbackRate, 0.45 + clamp(sp / 30, 0, 1.2) + 0.3 * se, 0.1);
    const wash = se * clamp(sp / 6, 0, 1) * (0.2 + 0.8 * crunch) * (1 - concrete * 0.7);
    set(this.slide.g.gain, wash * 0.75, 0.03);
    set(this.slide.f.frequency, 600 + 500 * se, 0.06);
    set(this.slide.src.playbackRate, 0.55 + 0.35 * se, 0.08);
    set(this.slideLow.g.gain, wash * 0.5, 0.04);
    // stones off the tyre, hitting the floorpan and wheel wells
    const stoneRate = ground * crunch * (1.2 * clamp(sp / 18, 0, 1) + 110 * Math.pow(Math.min(se, 1.3), 1.5)) * clamp(sp / 4, 0, 1);
    let ks = stoneRate * dt;
    while (ks > 0) { if (Math.random() < ks) { this.stone(Math.random() * dt, se); this.log('stone'); } ks -= 1; }
    if (this.events) this.slipTrace.push([+this.ctx.currentTime.toFixed(3), +se.toFixed(3)]);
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
    for (const prm of [this.eng.out.gain, this.pl.out.gain, this.roll.g.gain, this.hiss.g.gain, this.grit.g.gain, this.slide.g.gain, this.slideLow.g.gain, this.rush.g.gain, this.eng.loadGain.gain, this.eng.overGain.gain, this.eng.barkGain.gain, this.eng.roar.g.gain]) {
      prm.cancelScheduledValues(now);
      prm.setValueAtTime(0, now);
    }
    if (this._cleanup) for (const n of this._cleanup) { try { n.stop(); } catch { /* already stopped */ } }
    this._cleanup = null;
    this.slipEnv = 0;
    Object.assign(this.engState, { lifted: false, liftT: 9, peakThr: 0, openT: 0 });
  }
}
