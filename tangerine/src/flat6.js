// Main-thread side of the flat-six engine voice. The sound itself is made in flat6-worklet.js.
import { clamp } from './noise.js';

export class Flat6 {
  constructor(a, dest) {
    this.a = a;
    const ctx = a.ctx;
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(dest);
    this.node = null;
    this.level = 1.115; // calibrated: the comparison clips match in integrated loudness (EBU R128) at this level
    // its own seed, derived without drawing from the mixer's stream (which the gravel uses)
    const seed = ((a.seed ^ 0x9e3779b9) >>> 0) || 1;
    this.ready = (ctx.audioWorklet ? ctx.audioWorklet.addModule(new URL('./flat6-worklet.js', import.meta.url)) : Promise.reject(new Error('no AudioWorklet')))
      .then(() => {
        this.node = new AudioWorkletNode(ctx, 'flat6', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2], processorOptions: { seed } });
        this.node.connect(this.out);
        this.p = { rpm: this.node.parameters.get('rpm'), load: this.node.parameters.get('load'), ignition: this.node.parameters.get('ignition') };
      })
      .catch((err) => { console.warn('engine sound unavailable:', err && err.message); });
  }

  // the voice reacts to load directly, so the throttle transitions need no extra one-shots
  onLift() {}
  onTipIn() {}

  update(c) {
    const a = this.a;
    a.set(this.out.gain, this.level, 0.05);
    if (!this.p) return;
    const t = a.ctx.currentTime;
    this.p.ignition.setValueAtTime(1, t);
    this.p.rpm.setTargetAtTime(Math.max(500, c.rpm), t, 0.012);
    this.p.load.setTargetAtTime(clamp(c.load, 0, 1), t, 0.01);
  }
  stop(tc) {
    this.a.set(this.out.gain, 0, tc);
    if (this.p) this.p.load.setTargetAtTime(0, this.a.ctx.currentTime, 0.05);
  }
  reset(now) {
    this.out.gain.cancelScheduledValues(now);
    this.out.gain.setValueAtTime(0, now);
    if (this.p) { this.p.ignition.setValueAtTime(0, now); this.p.load.setValueAtTime(0, now); }
  }
}
