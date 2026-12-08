// The engine voice as it was at commit f660a8d (before Automotive Refinement 002), kept only so the
// comparison clips can be rendered. The game does not load this file.
// Air-cooled flat six, synthesised one cylinder firing at a time (AudioWorklet).
//
// What it models, and why it changes with load at the same revs:
//  - Six firings per two crank turns, firing order 1-6-2-4-3-5, so the two banks take turns.
//    Each firing is an exhaust pressure pulse: a sharp blowdown and a slower push-out.
//    How hard and how sharp that pulse is depends on how much air the cylinder had (the load),
//    not on the revs. Light load: soft, round, uneven pulses. Full load: hard, sharp, even ones.
//  - Each bank's pulses ring through their own header pipe (slightly different lengths, so the
//    banks don't sound the same and a half-order rasp sits under the main note), then through
//    a heat exchanger and one rear silencer: a dull, hollow, low-passed note, brighter with load.
//  - Gas rush noise rides each blowdown, only when there is real pressure behind it.
//  - Intake: the plenum moans on load and gasps when the throttle opens.
//  - Off the throttle above ~1350 rpm the injection cuts fuel (as a stock Motronic car does):
//    no combustion, just soft pumping pulses, so the exhaust falls away and the valve train
//    and the cooling fan, which don't care about load, are left exposed. A few weak burns as the
//    fuel dies off and a few lean ones as it comes back are the only transition sounds.
//  - No pops, bangs or crackle are added.
// Everything random comes from a seeded generator, so a render is repeatable.

const TAU = Math.PI * 2;

function rngFrom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// RBJ biquad, coefficients updated in place
class Biquad {
  constructor() { this.b0 = 1; this.b1 = 0; this.b2 = 0; this.a1 = 0; this.a2 = 0; this.x1 = 0; this.x2 = 0; this.y1 = 0; this.y2 = 0; }
  set(type, f, q, sr) {
    const w = TAU * Math.min(f, sr * 0.45) / sr, cs = Math.cos(w), al = Math.sin(w) / (2 * q);
    let b0, b1, b2;
    const a0 = 1 + al;
    if (type === 'lp') { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; }
    else if (type === 'hp') { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; }
    else { b0 = al; b1 = 0; b2 = -al; } // band-pass, 0 dB peak
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = (-2 * cs) / a0; this.a2 = (1 - al) / a0;
    return this;
  }
  run(x) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
    return y;
  }
}

// one header pipe: a delay with a damped, inverting reflection from its open end
class Pipe {
  constructor(sr, ms) { this.sr = sr; this.base = ms / 1000 * sr; this.buf = new Float32Array(1024); this.w = 0; this.lp = 0; this.hp1 = 0; this.hpx = 0; }
  run(x, heat, g) {
    // hot gas carries sound faster, so a loaded engine's pipes ring a little higher
    const d = this.base * (1 - 0.14 * heat);
    let r = this.w - d; if (r < 0) r += 1024;
    const i = r | 0, fr = r - i;
    const a = this.buf[i & 1023], b = this.buf[(i + 1) & 1023];
    const back = a + (b - a) * fr;
    this.lp += (back - this.lp) * 0.42; // losses rise with frequency
    // DC block on the way in: exhaust pressure is all positive
    const xi = x - this.hpx + 0.996 * this.hp1; this.hpx = x; this.hp1 = xi;
    const y = xi - g * this.lp;
    this.buf[this.w] = y; this.w = (this.w + 1) & 1023;
    return y;
  }
}

const MAXP = 16;
// firing order 1-6-2-4-3-5; cylinders 1-3 on one bank, 4-6 on the other
const ORDER = [1, 6, 2, 4, 3, 5];
// small fixed differences between cylinders (real engines are never perfectly matched)
const CYL_TRIM = [0, 1.0, 0.97, 1.03, 0.98, 1.02, 0.96];

class Flat6Processor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'rpm', defaultValue: 900, minValue: 0, maxValue: 9000, automationRate: 'k-rate' },
      { name: 'load', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'ignition', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
    ];
  }

  constructor(opts) {
    super();
    const sr = sampleRate;
    this.sr = sr;
    this.rnd = rngFrom((opts && opts.processorOptions && opts.processorOptions.seed) || 1);
    this.rpm = 900; this.charge = 0; this.loadSlow = 0; this.heat = 0.3; this.bright = 0;
    this.slot = 0; this.half = 0;
    this.cut = false; this.dying = 0; this.film = 1; this.lastP = 0; this.tick = 0;
    // pulse pool
    this.pT = new Float32Array(MAXP); this.pA = new Float32Array(MAXP); this.pTa = new Float32Array(MAXP);
    this.pTb = new Float32Array(MAXP); this.pTd = new Float32Array(MAXP); this.pR = new Float32Array(MAXP);
    this.pI = new Float32Array(MAXP); this.pBank = new Uint8Array(MAXP); this.pOn = new Uint8Array(MAXP); this.pNext = 0;
    this.pipeA = new Pipe(sr, 2.6); this.pipeB = new Pipe(sr, 3.1);
    // the two banks reach the silencer by paths of different length
    this.bankDelay = new Float32Array(256); this.bdW = 0; this.bdN = Math.round(0.00055 * sr);
    this.muffLp = new Biquad(); this.muffLp2 = new Biquad(); this.body = new Biquad().set('bp', 112, 1.3, sr);
    this.tin = new Biquad().set('bp', 1750, 4.5, sr);
    this.raspBp = new Biquad().set('bp', 2300, 0.8, sr);
    this.inRes = new Biquad(); this.inNoise = new Biquad(); this.whistle = new Biquad().set('bp', 2900, 14, sr);
    this.tickA = new Biquad().set('bp', 3600, 9, sr); this.tickB = new Biquad().set('bp', 6400, 11, sr);
    this.chatter = new Biquad().set('hp', 3200, 0.7, sr);
    this.fanPh = 0; this.fanNoise = new Biquad(); this.fanLow = new Biquad();
    this.exLp = 0; this.outHp = 0; this.outHpx = 0;
    this.k = 0;
  }

  noise() { return this.rnd() * 2 - 1; }
  gauss() { return (this.rnd() + this.rnd() + this.rnd() - 1.5) * 1.414; }

  fire(slot, rpm) {
    const cyl = ORDER[slot % 6];
    const bank = cyl <= 3 ? 0 : 1;
    const n = rpm / 7000;
    // fuel cut on the overrun, with a little hysteresis
    const load = this.loadT;
    if (!this.cut && load < 0.05 && rpm > 1350) { this.cut = true; this.dying = 3; }
    else if (this.cut && (load > 0.08 || rpm < 1150)) { this.cut = false; this.film = 0.35; }
    let A, ta, tb, rasp, burn;
    if (this.cut && this.dying <= 0) {
      // no fuel: the cylinder only pumps air
      A = 0.2 + 0.16 * n; ta = 0.0007; tb = 0.0018 * (1 - 0.35 * n); rasp = 0; burn = 0;
    } else {
      // idle air keeps a closed-throttle engine running below the cut speed
      const idleAir = 0.17 * Math.min(1, Math.max(0, (1700 - rpm) / 700));
      let p = Math.max(idleAir, this.charge);
      if (this.cut) { p = this.lastP * (this.dying / 4); this.dying--; } // the last few burns as the fuel dies off
      else { this.lastP = p; }
      p *= this.film; // lean first firings while the port wall film builds back up
      this.film = Math.min(1, this.film + 0.22);
      const cv = 0.025 + 0.13 * (1 - p) * (1 - p); // light load burns less evenly
      // more air through per second at higher revs: louder pulses
      A = Math.pow(p, 0.85) * (0.45 + 0.75 * n) * CYL_TRIM[cyl] * Math.max(0.2, 1 + cv * this.gauss());
      ta = 0.00045 - 0.00034 * p;
      tb = (0.0022 - 0.0013 * p) * (1 - 0.25 * n);
      rasp = Math.pow(p, 1.4);
      burn = p;
    }
    const i = this.pNext; this.pNext = (i + 1) % MAXP;
    this.pT[i] = 0; this.pA[i] = A; this.pTa[i] = ta; this.pTb[i] = tb;
    this.pTd[i] = (240 / 360) / Math.max(rpm / 60, 5); // the exhaust valve is open ~240 crank degrees
    this.pR[i] = rasp; this.pBank[i] = bank; this.pOn[i] = 1;
    this.pI[i] = burn; // intake draw for the cylinder now filling
  }

  process(inputs, outputs, params) {
    const out = outputs[0];
    const L = out[0], R = out[1] || out[0];
    const sr = this.sr, dt = 1 / sr;
    const rpmT = params.rpm[0], on = params.ignition[0] > 0.5;
    this.loadT = params.load[0];
    const N = L.length;
    // block-rate filter updates
    const n0 = this.rpm / 7000;
    this.muffLp.set('lp', 900 + 2800 * this.bright + 900 * n0, 0.6, sr);
    this.muffLp2.set('lp', 3800 + 3000 * this.bright, 0.7, sr);
    const fire0 = this.rpm / 20;
    this.inRes.set('bp', 300 + 0.55 * fire0, 2.6, sr);
    this.inNoise.set('bp', 520 + 2.2 * fire0, 0.9, sr);
    const fanHz = (this.rpm / 60) * 1.6, bpf = fanHz * 11;
    this.fanNoise.set('bp', bpf, 1.6, sr);
    this.fanLow.set('bp', bpf * 0.45, 0.6, sr);
    for (let s = 0; s < N; s++) {
      // smoothing
      this.rpm += (rpmT - this.rpm) * (1 - Math.exp(-dt / 0.012));
      const rpm = on ? this.rpm : 0;
      const lt = on ? this.loadT : 0;
      this.charge += (lt - this.charge) * (dt / (lt > this.charge ? 0.035 : 0.06));
      this.loadSlow += (lt - this.loadSlow) * (dt / 0.14);
      this.heat += (this.charge * (0.4 + 0.6 * rpm / 7000) + 0.25 - this.heat) * (dt / 2.5);
      this.bright += (this.charge * (0.45 + 0.55 * rpm / 7000) - this.bright) * (dt / 0.05);
      const n = rpm / 7000;

      // crank: 3 firings per crank turn
      if (rpm > 50) {
        this.slot += (rpm / 60) * 3 * dt;
        if (this.slot >= 1) { this.slot -= 1; this.k = (this.k + 1) % 6; this.fire(this.k, rpm); this.tick = 1; }
        else if (this.slot >= 0.5 && this.half === 0) { this.half = 1; this.tick = 1; }
        if (this.slot < 0.5) this.half = 0;
      }

      // sum the active pulses per bank
      let xa = 0, xb = 0, env = 0, intake = 0;
      for (let i = 0; i < MAXP; i++) {
        if (!this.pOn[i]) continue;
        const t = this.pT[i];
        const A = this.pA[i];
        const blow = A * (1 - Math.exp(-t / this.pTa[i])) * Math.exp(-t / this.pTb[i]);
        const td = this.pTd[i];
        let push = 0, draw = 0;
        if (t < td) { const sn = Math.sin(Math.PI * t / td); push = 0.16 * A * sn * sn; draw = this.pI[i] * sn; }
        const v = blow + push;
        if (this.pBank[i] === 0) xa += v; else xb += v;
        env += blow * this.pR[i];
        intake += draw;
        this.pT[i] = t + dt;
        if (t > td && t > 8 * this.pTb[i]) this.pOn[i] = 0;
      }

      // header pipes, then heat exchangers and one silencer
      const g = 0.32 + 0.14 * this.heat;
      const ya = this.pipeA.run(xa, this.heat, g);
      const yb = this.pipeB.run(xb, this.heat, g);
      this.bankDelay[this.bdW] = yb; const ybd = this.bankDelay[(this.bdW - this.bdN + 256) & 255]; this.bdW = (this.bdW + 1) & 255;
      let ex = ya + 0.88 * ybd;
      ex += 0.4 * this.raspBp.run(this.noise() * env) * (0.5 + n);
      ex = this.muffLp2.run(this.muffLp.run(ex));
      ex += 0.45 * this.body.run(ex) + 0.35 * this.bright * this.tin.run(ex);
      ex *= 1.5;

      // intake: plenum moan on load, a gasp when the throttle opens, a thin whistle when shut
      const gasp = Math.max(0, lt - this.loadSlow);
      const inLvl = Math.pow(this.charge, 1.5) * (0.25 + 0.9 * n);
      let ink = 0.9 * this.inRes.run(intake * inLvl) + this.inNoise.run(this.noise()) * (0.14 * inLvl * (0.4 + intake) + 0.5 * gasp * (0.4 + n));
      if (this.cut) ink += 0.012 * n * this.whistle.run(this.noise());

      // valve train: 12 small closing clicks per cycle, the same at any load
      let tk = 0;
      if (this.tick) { tk = (0.6 + 0.8 * this.rnd()); this.tick = 0; }
      const mech = (0.16 + 0.34 * n) * (this.tickA.run(tk) * 1.6 + this.tickB.run(tk * 0.8)) + 0.012 * n * this.chatter.run(this.noise());

      // cooling fan: blade tone and air rush, rising with revs
      this.fanPh += TAU * bpf * dt; if (this.fanPh > TAU) this.fanPh -= TAU;
      const fl = Math.min(1.4, fanHz / 170); const fl2 = fl * fl;
      const fan = 0.012 * fl2 * (Math.sin(this.fanPh) + 0.35 * Math.sin(2 * this.fanPh)) + fl2 * (0.05 * this.fanNoise.run(this.noise()) + 0.035 * this.fanLow.run(this.noise()));

      // the single tailpipe sits to the left of centre from behind
      const c = ink + mech + fan;
      let l = 1.0 * ex + c, r = 0.8 * ex + c;
      l = Math.tanh(l * 0.9) / 0.9; r = Math.tanh(r * 0.9) / 0.9;
      L[s] = l; if (R !== L) R[s] = r;
    }
    return true;
  }
}

registerProcessor('flat6', Flat6Processor);
