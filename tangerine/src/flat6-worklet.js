// AudioWorklet wrapper around the flat-six synthesis in flat6-core.js.
import { Flat6Core } from './flat6-core.js';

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
    this.core = new Flat6Core(sampleRate, opts && opts.processorOptions && opts.processorOptions.seed);
  }
  process(inputs, outputs, params) {
    const out = outputs[0];
    this.core.process(out[0], out[1] || out[0], params.rpm[0], params.load[0], params.ignition[0] > 0.5);
    return true;
  }
}

registerProcessor('flat6', Flat6Processor);
