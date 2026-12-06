// Headless flight checks for the First Circuit model and scenarios (no browser).
//   node civilian/first-circuit/tools/sim-check.mjs
import { createSession, advance, observe, DT } from '../src/scenario.js';
import { createTestPilot } from '../src/test-pilot.js';
import { createState, step, attitudeQuat, eulerOf } from '../src/flight-model.js';
import { KT } from '../src/aircraft.js';

let failures = 0;
const expect = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`); if (!ok) failures++; };

function fly(scenario, pilotOpts = {}, maxS = 240) {
  const S = createSession(scenario);
  const pilot = createTestPilot(pilotOpts);
  let obs = observe(S.state, S.wind), trace = [];
  while (S.phase !== 'ended' && S.state.t < maxS) {
    const c = pilot.fly(obs, DT);
    S.state.throttle = c.throttle; S.state.flapTarget = c.flapTarget;
    obs = advance(S, { elevator: c.elevator, aileron: c.aileron, rudder: 0, rudderManual: false });
    if (Math.round(S.state.t * 120) % 240 === 0) trace.push(`${obs.t.toFixed(0)}s agl ${obs.aglFt.toFixed(0)} cas ${obs.cas.toFixed(1)} gp ${obs.gpDev.toFixed(2)} lat ${obs.lat.toFixed(1)} vs ${obs.vsFpm.toFixed(0)} thr ${obs.throttle.toFixed(2)} pitch ${(obs.pitch*57.3).toFixed(1)} bank ${(obs.bank*57.3).toFixed(1)}`);
  }
  return { S, trace };
}

// 1. Calm air: scripted pilot should land on the runway without going around
{
  const { S, trace } = fly('calm');
  if (process.env.TRACE) console.log(trace.join('\n'));
  expect(S.outcome === 'landed', `calm approach ends in a landing (got ${S.outcome})`);
  if (S.touchdown) console.log('      touchdown', JSON.stringify(Object.fromEntries(Object.entries(S.touchdown).map(([k, v]) => [k, typeof v === 'number' ? +v.toFixed(1) : v]))));
  console.log('      debrief:', S.debrief.title, '|', S.debrief.lines.join(' / '));
}
// 2. Calm air is repeatable: two runs produce identical touchdown
{
  const a = fly('calm').S.touchdown, b = fly('calm').S.touchdown;
  expect(a && b && a.along === b.along && a.sink === b.sink, 'calm approach is deterministic');
}
// 3. Wind change: the shift happens, the scripted pilot goes around, and it is credited
{
  const { S, trace } = fly('shift');
  if (process.env.TRACE) console.log(trace.join('\n'));
  expect(S.wind.shiftStart !== null, `wind shift triggered (at ${S.wind.shiftStart?.toFixed(1)} s)`);
  expect(S.outcome === 'goaround', `wind-change approach ends in a go-around (got ${S.outcome})`);
  expect(/good decision/i.test(S.debrief.subtitle), 'go-around debrief calls it a good decision');
  console.log('      debrief:', S.debrief.title, '|', S.debrief.subtitle, '|', S.debrief.lines.join(' / '));
}
// 4. Wind change without going around: shows what happens if the pilot presses on
{
  const { S } = fly('shift', { goAroundRule: false });
  console.log(`INFO  pressing on in the wind change: outcome ${S.outcome}; ${S.debrief.title} | ${S.debrief.lines.join(' / ')}`);
}
// 5. A go-around in calm air is also credited as a good decision
{
  const { S } = fly('calm', { forceGoAroundFt: 200 });
  expect(S.outcome === 'goaround' && /good decision/i.test(S.debrief.subtitle), 'voluntary go-around in calm air is credited');
}
// 6. Releasing the controls neutralises the input but does not level the airplane
{
  const S = createSession('calm');
  const s = S.state; s.pos[1] = 600;
  let obs = observe(s, S.wind);
  for (let i = 0; i < 240; i++) obs = advance(S, { elevator: 0, aileron: 0.35, rudder: 0, rudderManual: false });
  const bankHeld = obs.bank * 57.3;
  for (let i = 0; i < 30; i++) obs = advance(S, { elevator: 0, aileron: 0, rudder: 0, rudderManual: false });
  const ctlAfter = s.ctl.a;
  for (let i = 0; i < 360; i++) obs = advance(S, { elevator: 0, aileron: 0, rudder: 0, rudderManual: false });
  const bankLater = obs.bank * 57.3;
  expect(Math.abs(ctlAfter) < 0.02, `aileron returns to neutral within 0.25 s of release (${ctlAfter.toFixed(3)})`);
  expect(bankHeld > 10 && Math.abs(bankLater) > 0.6 * bankHeld, `bank is not auto-levelled: ${bankHeld.toFixed(1)}° at release, ${bankLater.toFixed(1)}° 3 s later`);
}
// 7. Hands-off stability from trim: no divergence in 40 s
{
  const S = createSession('calm');
  S.state.pos[1] = 900;
  let obs, maxBank = 0, minCas = 1e9, maxCas = 0;
  for (let i = 0; i < 40 * 120; i++) { obs = advance(S, { elevator: 0, aileron: 0, rudder: 0, rudderManual: false }); maxBank = Math.max(maxBank, Math.abs(obs.bank)); minCas = Math.min(minCas, obs.cas); maxCas = Math.max(maxCas, obs.cas); }
  expect(maxBank * 57.3 < 3 && minCas > 58 && maxCas < 72, `hands-off from trim stays steady (bank ≤ ${(maxBank * 57.3).toFixed(1)}°, ${minCas.toFixed(1)}–${maxCas.toFixed(1)} kt)`);
}
console.log(failures ? `\n${failures} check(s) failed.` : '\nAll flight checks passed.');
process.exit(failures ? 1 : 0);
