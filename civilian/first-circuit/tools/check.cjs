// Browser checks for the First Circuit prototype (real page, real input path).
//   node civilian/first-circuit/tools/check.cjs
// Uses the repository's existing static server read-only; does not touch Level 1.
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require('playwright');
const { startStaticServer } = require('../../../scripts/static-server.cjs');
const { createDriver, LAUNCH_ARGS } = require('./browser-pilot.cjs');

const OUT = path.resolve(__dirname, '../../../.artifacts/first-circuit');
let failures = 0;
const expect = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`); if (!ok) failures++; };

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const server = await startStaticServer({ root: path.resolve(__dirname, '../../..'), port: 0 });
  const browser = await chromium.launch({ args: LAUNCH_ARGS });
  const errors = [];
  const open = async (scn = 'calm') => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(`${server.url}/civilian/first-circuit/index.html?capture=1&scenario=${scn}`);
    await page.waitForFunction(() => window.__fc && window.__fc.ready, null, { timeout: 120000 });
    return page;
  };
  try {
    // 1. Loads to the title over the live view, without errors
    {
      const page = await open();
      await page.evaluate(() => window.__fc.frame(0));
      const title = await page.isVisible('#title');
      expect(title, 'title screen is shown at load');
      await page.screenshot({ path: `${OUT}/title.png` });
      await page.close();
    }
    // 2. Calm air, flown through press-and-drag: lands
    for (const scn of ['calm', 'shift']) {
      const page = await open(scn);
      await page.keyboard.press(scn === 'calm' ? '1' : '2');
      const drv = await createDriver(page);
      let r, frames = 0;
      do { r = await drv.step(1 / 30, false); frames++; } while (!(r.obs.debriefShown) && frames < 30 * 200);
      await drv.release();
      await page.evaluate(() => window.__fc.frame(1 / 30));
      await page.screenshot({ path: `${OUT}/debrief-${scn}.png` });
      const o = r.obs;
      if (scn === 'calm') {
        expect(o.outcome === 'landed', `calm air through real input ends in a landing (got ${o.outcome})`);
        expect(await page.isVisible('#debrief') && /LANDED/.test(await page.textContent('#dTitle')), 'debrief shows LANDED');
      } else {
        expect(o.shiftStart !== null, `wind shift happened at ${o.shiftStart?.toFixed(1)} s`);
        expect(o.outcome === 'goaround', `wind change through real input ends in a go-around (got ${o.outcome})`);
        expect(/good decision/i.test(await page.textContent('#dSub')), 'debrief credits the go-around as a good decision');
      }
      console.log('      ' + (await page.textContent('#dLines')).replace(/\s+/g, ' ').slice(0, 300));
      // R restarts the same approach
      await page.keyboard.press('r');
      const again = await page.evaluate(() => window.__fc.frame(0, false));
      expect(again.phase === 'approach' && again.mode === 'flying' && Math.abs(again.aglFt - 672) < 15, `R restarts ${scn} at the start of the approach`);
      await page.close();
    }
    // 3. Press-and-drag release neutralises input but does not level the wings
    {
      const page = await open();
      await page.keyboard.press('1');
      await page.mouse.move(700, 300); await page.mouse.down(); await page.mouse.move(700 + 120, 300);
      let o; for (let i = 0; i < 60; i++) o = await page.evaluate(() => window.__fc.frame(1 / 30, false));
      const bankHeld = o.bank * 57.3, ctlHeld = o.ctl.a;
      await page.mouse.up();
      for (let i = 0; i < 9; i++) o = await page.evaluate(() => window.__fc.frame(1 / 30, false));
      const ctlAfter = o.ctl.a;
      for (let i = 0; i < 60; i++) o = await page.evaluate(() => window.__fc.frame(1 / 30, false));
      expect(ctlHeld > 0.15 && Math.abs(ctlAfter) < 0.02, `drag deflects aileron (${ctlHeld.toFixed(2)}), release returns it to neutral (${ctlAfter.toFixed(3)})`);
      expect(bankHeld > 8 && Math.abs(o.bank * 57.3) > bankHeld * 0.6, `bank holds after release: ${bankHeld.toFixed(1)}° → ${(o.bank * 57.3).toFixed(1)}° two seconds later`);
      // small drags are subtle: a 20 px drag is a small deflection
      await page.mouse.move(700, 300); await page.mouse.down(); await page.mouse.move(700, 320);
      const small = await page.evaluate(() => window.__fc.command());
      await page.mouse.up();
      expect(small.elevator > 0 && small.elevator < 0.06, `20 px drag gives a subtle elevator input (${small.elevator.toFixed(3)} of full)`);
      await page.close();
    }
    expect(errors.length === 0, `no page or console errors${errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''}`);
  } finally {
    await browser.close();
    await server.close();
  }
  console.log(failures ? `\n${failures} browser check(s) failed.` : '\nAll browser checks passed.');
  process.exit(failures ? 1 : 0);
})();
