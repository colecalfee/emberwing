// Drives the prototype in a real browser through its real controls: the scripted
// test pilot's pitch/bank commands become press-and-drag mouse motion on the
// canvas; throttle is held on W/S; flaps are pressed on F/V.
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const SRC = path.resolve(__dirname, '../src');

async function loadModules() {
  const pilot = await import(pathToFileURL(path.join(SRC, 'test-pilot.js')).href);
  const input = await import(pathToFileURL(path.join(SRC, 'input.js')).href);
  return { ...pilot, ...input };
}

async function createDriver(page, pilotOpts = {}) {
  const { createTestPilot, commandToDrag } = await loadModules();
  const vp = page.viewportSize();
  const origin = { x: Math.round(vp.width * 0.62), y: Math.round(vp.height * 0.45) };
  const pilot = createTestPilot(pilotOpts);
  const held = new Set();
  let pressed = false;
  const hold = async (k, on) => { if (on && !held.has(k)) { await page.keyboard.down(k); held.add(k); } else if (!on && held.has(k)) { await page.keyboard.up(k); held.delete(k); } };
  return {
    pilot,
    async step(dt, render) {
      const obs = await page.evaluate(() => window.__fc.obs());
      if (obs.mode !== 'flying' || obs.phase === 'rollout' || (obs.phase === 'ended' && obs.outcome !== 'goaround')) {
        if (pressed) { await page.mouse.up(); pressed = false; }
        await hold('w', false); await hold('s', false);
        return { obs: await page.evaluate(([d, r]) => window.__fc.frame(d, r), [dt, render]), before: obs };
      }
      const c = pilot.fly(obs, dt);
      const { dx, dy } = commandToDrag(c.aileron, c.elevator);
      if (!pressed) { await page.mouse.move(origin.x, origin.y); await page.mouse.down(); pressed = true; }
      await page.mouse.move(origin.x + dx, origin.y + dy);
      const dThr = c.throttle - obs.throttle;
      await hold('w', dThr > 0.012); await hold('s', dThr < -0.012);
      if (c.flapTarget < obs.flapTarget) await page.keyboard.press('f');
      if (c.flapTarget > obs.flapTarget) await page.keyboard.press('v');
      const after = await page.evaluate(([d, r]) => window.__fc.frame(d, r), [dt, render]);
      return { obs: after, before: obs, cmd: c };
    },
    async release() { if (pressed) { await page.mouse.up(); pressed = false; } for (const k of [...held]) await hold(k, false); },
  };
}

const LAUNCH_ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
module.exports = { createDriver, LAUNCH_ARGS };
