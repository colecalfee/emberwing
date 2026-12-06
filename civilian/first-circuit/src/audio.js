// Quiet procedural sound: engine and propeller tied to RPM, airflow tied to
// airspeed, a reed-style stall warning tied to angle of attack, and wheel contact.
export function createAudio() {
  let ctx = null, nodes = null, muted = false;
  function start() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC();
    const master = ctx.createGain(); master.gain.value = 0.0; master.connect(ctx.destination);
    master.gain.setTargetAtTime(0.9, ctx.currentTime, 0.8);
    const noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = noiseBuf.getChannelData(0);
    let b = 0; for (let i = 0; i < d.length; i++) { b = 0.985 * b + 0.015 * (Math.random() * 2 - 1); d[i] = b * 6 + (Math.random() * 2 - 1) * 0.08; }
    const noise = () => { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.start(); return s; };
    // engine: firing-frequency saw + sub, through a low-pass that opens with power
    const eng = ctx.createOscillator(); eng.type = 'sawtooth';
    const sub = ctx.createOscillator(); sub.type = 'triangle';
    const engLp = ctx.createBiquadFilter(); engLp.type = 'lowpass'; engLp.Q.value = 0.7;
    const engGain = ctx.createGain(); engGain.gain.value = 0;
    eng.connect(engLp); sub.connect(engLp); engLp.connect(engGain); engGain.connect(master);
    const rumble = noise(); const rumLp = ctx.createBiquadFilter(); rumLp.type = 'lowpass'; rumLp.frequency.value = 180;
    const rumGain = ctx.createGain(); rumGain.gain.value = 0; rumble.connect(rumLp).connect(rumGain).connect(master);
    eng.start(); sub.start();
    // airflow
    const air = noise(); const airBp = ctx.createBiquadFilter(); airBp.type = 'bandpass'; airBp.Q.value = 0.5; airBp.frequency.value = 700;
    const airGain = ctx.createGain(); airGain.gain.value = 0; air.connect(airBp).connect(airGain).connect(master);
    // stall warning: two detuned tones with a tremble
    const h1 = ctx.createOscillator(), h2 = ctx.createOscillator(); h1.frequency.value = 1580; h2.frequency.value = 1640; h1.type = h2.type = 'triangle';
    const trem = ctx.createOscillator(); trem.frequency.value = 9; const tremGain = ctx.createGain(); tremGain.gain.value = 0.3;
    const hornGain = ctx.createGain(); hornGain.gain.value = 0;
    const hornAmp = ctx.createGain(); hornAmp.gain.value = 0.7;
    trem.connect(tremGain).connect(hornAmp.gain);
    h1.connect(hornAmp); h2.connect(hornAmp); hornAmp.connect(hornGain).connect(master);
    h1.start(); h2.start(); trem.start();
    nodes = { master, eng, sub, engLp, engGain, rumGain, airBp, airGain, hornGain };
  }
  function update({ rpm = 0, power = 0, tas = 0, horn = 0, active = true }) {
    if (!ctx || !nodes) return;
    const t = ctx.currentTime, n = nodes;
    const fire = rpm / 60 * 2; // four-cylinder firing frequency
    n.eng.frequency.setTargetAtTime(Math.max(20, fire), t, 0.08);
    n.sub.frequency.setTargetAtTime(Math.max(10, fire / 2), t, 0.08);
    n.engLp.frequency.setTargetAtTime(220 + power * 900, t, 0.15);
    const on = active && !muted ? 1 : 0;
    n.engGain.gain.setTargetAtTime(on * (0.05 + power * 0.07), t, 0.12);
    n.rumGain.gain.setTargetAtTime(on * (0.05 + power * 0.08), t, 0.12);
    const a = Math.min(1, tas / 45);
    n.airGain.gain.setTargetAtTime(on * a * a * 0.11, t, 0.2);
    n.airBp.frequency.setTargetAtTime(400 + tas * 18, t, 0.2);
    n.hornGain.gain.setTargetAtTime(on * horn * 0.05, t, 0.04);
  }
  function thump(strength = 1) {
    if (!ctx || muted) return;
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.18);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.25 * strength, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(g).connect(nodes.master); o.start(t); o.stop(t + 0.35);
  }
  function setMuted(m) { muted = m; }
  return { start, update, thump, setMuted, get muted() { return muted; } };
}
