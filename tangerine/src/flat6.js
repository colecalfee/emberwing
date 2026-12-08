// Main-thread side of the flat-six engine voice. The sound itself is made in flat6-core.js.
//
// Two ways to run it, same synthesis either way:
//  - 'worklet': on the audio thread (flat6-worklet.js). Used whenever the page may load a worklet module.
//  - 'main-thread': a ScriptProcessorNode calling the same code. Used when the worklet cannot load,
//    which is always the case in the single-file edition (its sandbox forbids loading any module file).
import { clamp } from './noise.js';
import { Flat6Core } from './flat6-core.js';

/* global __EDITION__ */
const SINGLE_FILE = typeof __EDITION__ !== 'undefined' && __EDITION__;
const BLOCK = 128; // the worklet's block size; the main-thread path updates its controls at the same rate

export class Flat6 {
  constructor(a, dest) {
    this.a = a;
    const ctx = a.ctx;
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(dest);
    this.node = null;
    this.mode = 'none';
    this.level = 1.2; // calibrated: on the clean pass through the loose bend this voice is as loud (EBU R128) as the engine it replaced
    // its own seed, derived without drawing from the mixer's stream (which the gravel uses)
    const seed = (this.seed = ((a.seed ^ 0x9e3779b9) >>> 0) || 1);
    this.tg = { rpm: 900, load: 0, ign: 0, loadTc: 0.01, turbo: 0, boost: 0, nitro: 0 };
    const tryWorklet = !SINGLE_FILE && ctx.audioWorklet && !a.forceMainThreadEngine;
    this.ready = (tryWorklet ? ctx.audioWorklet.addModule(a.engineWorkletUrl || new URL('./flat6-worklet.js', import.meta.url)) : Promise.reject(new Error('no worklet here')))
      .then(() => {
        this.node = new AudioWorkletNode(ctx, 'flat6', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2], processorOptions: { seed } });
        this.node.connect(this.out);
        const P = this.node.parameters;
        this.p = { rpm: P.get('rpm'), load: P.get('load'), ignition: P.get('ignition'), turbo: P.get('turbo'), boost: P.get('boost'), nitro: P.get('nitro') };
        this.mode = 'worklet';
      })
      .catch(() => this.startMainThread())
      .catch((err) => { console.warn('engine sound unavailable:', err && err.message); });
  }

  /** The same synthesis, pulled by a ScriptProcessorNode. */
  startMainThread() {
    const ctx = this.a.ctx;
    if (!ctx.createScriptProcessor) throw new Error('no AudioWorklet and no ScriptProcessorNode');
    const core = (this.core = new Flat6Core(ctx.sampleRate, this.seed));
    const tg = this.tg;
    // smoothed controls, as the worklet's AudioParams would deliver them
    let rpm = 900, load = 0;
    const kR = 1 - Math.exp(-(BLOCK / ctx.sampleRate) / 0.012);
    this.underruns = 0; this.blocks = 0;
    let lastT = -1;
    const node = (this.node = ctx.createScriptProcessor(1024, 0, 2));
    node.onaudioprocess = (e) => {
      const ob = e.outputBuffer, L = ob.getChannelData(0), R = ob.getChannelData(1), N = L.length;
      // a late callback shows as a gap in playbackTime (counted, for diagnosis only)
      if (lastT >= 0 && e.playbackTime - lastT > (N / ctx.sampleRate) * 1.5) this.underruns++;
      lastT = e.playbackTime; this.blocks++;
      const kL = 1 - Math.exp(-(BLOCK / ctx.sampleRate) / tg.loadTc);
      for (let i = 0; i < N; i += BLOCK) {
        rpm += (tg.rpm - rpm) * kR;
        load += (tg.load - load) * kL;
        core.process(L, R, rpm, load, tg.ign > 0.5, i, Math.min(N, i + BLOCK), tg);
      }
    };
    node.connect(this.out);
    this.mode = 'main-thread';
  }

  // the voice reacts to load directly, so the throttle transitions need no extra one-shots
  onLift() {}
  onTipIn() {}

  update(c) {
    const a = this.a, tg = this.tg;
    a.set(this.out.gain, this.level, 0.05);
    tg.ign = 1; tg.rpm = Math.max(500, c.rpm); tg.load = clamp(c.load, 0, 1); tg.loadTc = 0.01;
    tg.turbo = c.config === 'turbo' ? 1 : 0; tg.boost = clamp(c.boost || 0, 0, 1); tg.nitro = c.nitro ? 1 : 0;
    if (!this.p) return;
    const t = a.ctx.currentTime;
    this.p.ignition.setValueAtTime(1, t);
    this.p.rpm.setTargetAtTime(tg.rpm, t, 0.012);
    this.p.load.setTargetAtTime(tg.load, t, 0.01);
    if (this.p.turbo) { this.p.turbo.setValueAtTime(tg.turbo, t); this.p.boost.setTargetAtTime(tg.boost, t, 0.02); this.p.nitro.setValueAtTime(tg.nitro, t); }
  }
  stop(tc) {
    this.a.set(this.out.gain, 0, tc);
    this.tg.load = 0; this.tg.loadTc = 0.05; this.tg.boost = 0; this.tg.nitro = 0;
    if (this.p) { const t = this.a.ctx.currentTime; this.p.load.setTargetAtTime(0, t, 0.05); if (this.p.boost) { this.p.boost.setTargetAtTime(0, t, 0.05); this.p.nitro.setValueAtTime(0, t); } }
  }
  reset(now) {
    this.out.gain.cancelScheduledValues(now);
    this.out.gain.setValueAtTime(0, now);
    this.tg.ign = 0; this.tg.load = 0; this.tg.boost = 0; this.tg.nitro = 0;
    if (this.p) { this.p.ignition.setValueAtTime(0, now); this.p.load.setValueAtTime(0, now); }
  }
}
