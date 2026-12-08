// AudioWorklet wrapper around the flat-six synthesis in flat6-core.js.
import { Flat6Core } from './flat6-core.js';

class Flat6Processor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'rpm', defaultValue: 900, minValue: 0, maxValue: 9000, automationRate: 'k-rate' },
      { name: 'load', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'ignition', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'turbo', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'boost', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'nitro', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
    ];
  }
  constructor(opts) {
    super();
    this.core = new Flat6Core(sampleRate, opts && opts.processorOptions && opts.processorOptions.seed);
    this.ex = { turbo: 0, boost: 0, nitro: 0 };
  }
  process(inputs, outputs, params) {
    const out = outputs[0];
    const ex = this.ex;
    ex.turbo = params.turbo[0] > 0.5 ? 1 : 0; ex.boost = params.boost[0]; ex.nitro = params.nitro[0] > 0.5 ? 1 : 0;
    this.core.process(out[0], out[1] || out[0], params.rpm[0], params.load[0], params.ignition[0] > 0.5, 0, out[0].length, ex);
    return true;
  }
}

registerProcessor('flat6', Flat6Processor);
