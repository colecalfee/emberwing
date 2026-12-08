// Air-cooled flat six, synthesised one cylinder firing at a time 
// This file is the synthesis only. flat6-worklet.js runs it on the audio thread; flat6.js runs the
// same code on the main thread where a worklet cannot be loaded (the single-file edition).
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
//  - Real engines are not perfectly periodic: every firing lands a fraction of a degree early or late
//    and the gas rushing out is turbulent. Both are modelled, because a perfectly regular pulse train
//    is exactly what makes a synthesised engine sound like a synthesiser.
//  - The pipework rings: besides the headers, the exchanger boxes and the silencer shell each have a
//    resonance, which gives the note its hollow middle and, under load, its hard metallic edge.
//  - Turbo (optional car): the turbine sits in the exhaust and smooths the pulses, so the note is
//    rounder and deeper; the compressor adds a whistle that climbs with boost, the intake a rush of
//    air, and shutting the throttle on boost lets the charge air out in a fluttering sigh.
//  - Nitrous (arcade car): a hiss as the solenoid opens, then a harder, brighter note while it flows.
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

export class Flat6Core {
  constructor(sr, seed) {
    this.sr = sr;
    this.rnd = rngFrom(seed || 1);
    this.rpm = 900; this.charge = 0; this.loadSlow = 0; this.heat = 0.3; this.bright = 0;
    this.slot = 0; this.half = 0;
    this.cut = false; this.dying = 0; this.film = 1; this.lastP = 0; this.tick = 0;
    // pulse pool
    this.pT = new Float32Array(MAXP); this.pA = new Float32Array(MAXP); this.pTa = new Float32Array(MAXP);
    this.pTb = new Float32Array(MAXP); this.pTd = new Float32Array(MAXP); this.pR = new Float32Array(MAXP);
    this.pI = new Float32Array(MAXP); this.pBank = new Uint8Array(MAXP); this.pOn = new Uint8Array(MAXP); this.pNext = 0;
    // running values per pulse, so the inner loop needs no exp() or sin(): two decaying exponentials and a sine recurrence
    this.pEa = new Float64Array(MAXP); this.pEb = new Float64Array(MAXP); this.pKa = new Float64Array(MAXP); this.pKb = new Float64Array(MAXP);
    this.pS1 = new Float64Array(MAXP); this.pS2 = new Float64Array(MAXP); this.pC = new Float64Array(MAXP);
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
    // pipework resonances and the turbulence in the gas stream
    this.f1 = new Biquad().set('bp', 410, 2.2, sr); this.f2 = new Biquad().set('bp', 860, 2.8, sr); this.f3 = new Biquad().set('bp', 2650, 3.2, sr);
    this.exNoise = new Biquad().set('bp', 1500, 0.45, sr); this.tail = new Biquad().set('hp', 2500, 0.7, sr);
    this.flowLp = 0;
    // forced induction and nitrous (silent unless asked for)
    this.spool = 0; this.spoolPh = 0; this.whineBp = new Biquad(); this.rush = new Biquad().set('bp', 1900, 0.5, sr);
    this.bov = 0; this.bovT = 9; this.bovBp = new Biquad(); this.wasLoad = 0; this.turbo = 0;
    this.nit = 0; this.purge = 0; this.nitHp = new Biquad().set('hp', 4200, 0.8, sr);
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
    // forced induction packs more air in; the turbine then rounds the pulse off. Nitrous burns harder.
    if (burn > 0) {
      A *= 1 + 0.55 * this.spool * this.turbo + 0.3 * this.nit;
      ta *= 1 + 1.6 * this.turbo; tb *= 1 + 0.5 * this.turbo;
      rasp *= (1 - 0.6 * this.turbo) * (1 + 0.6 * this.nit);
    }
    const i = this.pNext; this.pNext = (i + 1) % MAXP;
    // each firing lands a little late by a random fraction of a degree, more so at light load
    const period = 20 / Math.max(rpm, 300);
    const late = Math.max(0, 0.006 + 0.006 * this.gauss()) * (1 + 2.5 * (1 - burn)) * period;
    this.pT[i] = -late; this.pA[i] = A; this.pTa[i] = ta; this.pTb[i] = tb;
    this.pTd[i] = (240 / 360) / Math.max(rpm / 60, 5); // the exhaust valve is open ~240 crank degrees
    this.pR[i] = rasp; this.pBank[i] = bank; this.pOn[i] = 1;
    this.pI[i] = burn; // intake draw for the cylinder now filling
    const dt = 1 / this.sr;
    this.pKa[i] = Math.exp(-dt / ta); this.pKb[i] = Math.exp(-dt / tb); this.pC[i] = 2 * Math.cos(Math.PI * dt / this.pTd[i]);
    if (late === 0) this.startPulse(i, 0);
  }

  /** Set a pulse's running values for its first sample, t0 seconds after its true start (less than one sample). */
  startPulse(i, t0) {
    const w = Math.PI / this.pTd[i];
    this.pEa[i] = Math.exp(-t0 / this.pTa[i]); this.pEb[i] = Math.exp(-t0 / this.pTb[i]);
    this.pS1[i] = Math.sin(w * t0); this.pS2[i] = Math.sin(w * (t0 - 1 / this.sr));
  }

  /** Render one block. rpmT, loadT and on are held for the block (128 samples in the worklet). */
  /** ex (optional): { turbo: 0|1, boost: 0..1, nitro: 0|1 } for the two optional cars. */
  process(L, R, rpmT, loadT, on, from = 0, to = L.length, ex = null) {
    const sr = this.sr, dt = 1 / sr;
    this.loadT = loadT;
    const turboT = ex && ex.turbo ? 1 : 0, boostT = ex ? ex.boost || 0 : 0, nitT = ex && ex.nitro ? 1 : 0;
    this.turbo = turboT;
    const nBlk = to - from;
    // boost as heard: the physics supplies it, a short lag keeps it smooth between blocks
    this.spool += (boostT * turboT - this.spool) * (1 - Math.exp(-(nBlk / sr) / 0.03));
    // shutting the throttle on boost: the charge air leaves through the bypass valve
    if (turboT && this.wasLoad > 0.5 && loadT < 0.2 && this.spool > 0.25 && this.bovT > 0.5) { this.bov = this.spool; this.bovT = 0; }
    this.wasLoad += (loadT - this.wasLoad) * 0.5;
    if (nitT && this.nit < 0.5 && this.purge < 0.05) this.purge = 1;
    const kNit = 1 - Math.exp(-(nBlk / sr) / 0.05);
    this.nit += (nitT - this.nit) * kNit;
    const duller = 1 - 0.42 * turboT;
    if (turboT) { this.whineBp.set('bp', 2400 + 7200 * Math.pow(this.spool, 0.8), 9, sr); this.bovBp.set('bp', 3400 - 1900 * Math.min(1, this.bovT / 0.35), 1.1, sr); }
    // block-rate filter updates
    const n0 = this.rpm / 7000;
    this.muffLp.set('lp', (1250 + 3600 * this.bright + 1300 * n0) * duller, 0.6, sr);
    this.muffLp2.set('lp', (4800 + 5200 * this.bright) * duller, 0.7, sr);
    const fire0 = this.rpm / 20;
    this.inRes.set('bp', 300 + 0.55 * fire0, 2.6, sr);
    this.inNoise.set('bp', 520 + 2.2 * fire0, 0.9, sr);
    const fanHz = (this.rpm / 60) * 1.68, bpf = fanHz * 11; // 11 blades, driven at 1.68 times crank speed
    this.fanNoise.set('bp', bpf, 1.6, sr);
    this.fanLow.set('bp', bpf * 0.45, 0.6, sr);
    for (let s = from; s < to; s++) {
      // smoothing
      this.rpm += (rpmT - this.rpm) * (1 - Math.exp(-dt / 0.012));
      const rpm = on ? this.rpm : 0;
      const lt = on ? this.loadT : 0;
      this.charge += (lt - this.charge) * (dt / (lt > this.charge ? 0.035 : 0.06));
      this.loadSlow += (lt - this.loadSlow) * (dt / 0.14);
      this.heat += (this.charge * (0.4 + 0.6 * rpm / 7000) + 0.25 - this.heat) * (dt / 2.5);
      this.bright += (Math.min(1.2, this.charge * (0.45 + 0.55 * rpm / 7000) * (1 + 0.25 * this.nit)) - this.bright) * (dt / 0.05);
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
        if (t < 0) { const t1 = t + dt; this.pT[i] = t1; if (t1 >= 0) this.startPulse(i, t1); continue; }
        const A = this.pA[i];
        const ea = this.pEa[i], eb = this.pEb[i];
        const blow = A * (1 - ea) * eb;
        this.pEa[i] = ea * this.pKa[i]; this.pEb[i] = eb * this.pKb[i];
        const td = this.pTd[i];
        let push = 0, draw = 0;
        if (t < td) {
          const sn = this.pS1[i], nx = this.pC[i] * sn - this.pS2[i];
          this.pS2[i] = sn; this.pS1[i] = nx;
          push = 0.16 * A * sn * sn; draw = this.pI[i] * sn;
        }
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
      // one bank reaches the silencer a little weaker than the other (a turbo's collector evens them out):
      // that leaves the half orders in, the growl under a flat six's note
      let ex = ya + (0.64 + 0.32 * this.turbo) * ybd;
      // turbulence: the gas stream hisses as it leaves, in step with the pulses
      const flow = xa + xb;
      this.flowLp += (flow - this.flowLp) * 0.02;
      const w1 = this.noise();
      ex += 0.4 * this.raspBp.run(w1 * env) * (0.5 + n) + (0.22 + 0.3 * this.bright) * (1 - 0.5 * this.turbo) * this.exNoise.run(w1 * (0.35 * this.flowLp + 0.65 * flow));
      ex = this.muffLp2.run(this.muffLp.run(ex));
      // the pipework's own resonances: body, the hollow middle, and the metallic edge that comes with load
      const br = this.bright, edge = 1 - 0.55 * this.turbo;
      ex += 0.45 * this.body.run(ex) + (0.55 + 0.25 * br) * this.f1.run(ex) + (0.3 + 0.95 * br) * edge * this.f2.run(ex)
        + 0.5 * br * edge * this.tin.run(ex) + 0.7 * br * (0.35 + n) * edge * this.f3.run(ex);
      ex += 0.05 * br * (0.3 + n) * this.tail.run(w1 * this.flowLp);
      ex *= 1.12;

      // intake: plenum moan on load, a gasp when the throttle opens, a thin whistle when shut
      const gasp = Math.max(0, lt - this.loadSlow);
      const inLvl = Math.pow(this.charge, 1.5) * (0.25 + 0.9 * n);
      let ink = 0.9 * this.inRes.run(intake * inLvl) + this.inNoise.run(this.noise()) * (0.14 * inLvl * (0.4 + intake) + 0.5 * gasp * (0.4 + n));
      if (this.cut) ink += 0.012 * n * this.whistle.run(this.noise());

      // valve train: 12 small closing clicks per cycle, the same at any load
      let tk = 0;
      if (this.tick) { tk = (0.6 + 0.8 * this.rnd()); this.tick = 0; }
      const mech = (0.2 + 0.4 * n) * (this.tickA.run(tk) * 1.6 + this.tickB.run(tk * 0.8)) + (0.006 + 0.016 * n) * this.chatter.run(this.noise());

      // cooling fan: blade tone and air rush, rising with revs
      this.fanPh += TAU * bpf * dt; if (this.fanPh > TAU) this.fanPh -= TAU;
      const fl = Math.min(1.4, fanHz / 170); const fl2 = fl * fl;
      const fs1 = Math.sin(this.fanPh), fc1 = Math.cos(this.fanPh); // sin 2x = 2 sin x cos x, sin 3x = sin x (3 - 4 sin² x)
      const fan = 0.026 * fl2 * fs1 * (1 + 0.8 * fc1 + 0.15 * (3 - 4 * fs1 * fs1)) + fl2 * (0.07 * this.fanNoise.run(this.noise()) + 0.04 * this.fanLow.run(this.noise()));

      // the single tailpipe sits to the left of centre from behind
      let c = ink + mech + fan;
      if (this.turbo) {
        // compressor whistle (a narrow band of noise plus its tone, climbing with boost), the rush of charge air, the bypass sigh
        const sp = this.spool;
        this.spoolPh += TAU * (2400 + 7200 * Math.pow(sp, 0.8)) * dt; if (this.spoolPh > TAU) this.spoolPh -= TAU;
        const w2 = this.noise();
        c += Math.pow(sp, 1.4) * (0.022 * Math.sin(this.spoolPh) + 0.5 * this.whineBp.run(w2)) * (0.5 + 0.5 * n) + 0.11 * sp * this.charge * this.rush.run(w2);
        if (this.bovT < 0.6) {
          const e = Math.exp(-this.bovT / 0.16), flutter = 0.55 + 0.45 * Math.sin(TAU * (26 - 14 * this.bovT) * this.bovT);
          c += 0.55 * this.bov * e * flutter * this.bovBp.run(w2);
          this.bovT += dt;
        }
      }
      if (this.nit > 0.01 || this.purge > 0.01) {
        c += (0.05 * this.nit + 0.3 * this.purge) * this.nitHp.run(this.noise());
        this.purge *= 1 - dt / 0.12;
      }
      let l = 1.0 * ex + c, r = 0.8 * ex + c;
      l = Math.tanh(l * 0.9) / 0.9; r = Math.tanh(r * 0.9) / 0.9;
      L[s] = l; if (R !== L) R[s] = r;
    }
  }
}
