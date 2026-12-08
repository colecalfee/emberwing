// Handoff screenshots at 1280×720: car in daylight, first sight of the hangar, liftoff.
// Usage: node tangerine/tests/shots.mjs [--url=http://localhost:4173] [--out=tangerine/shots]
// The keyboard bot drives each beat. To save time, the test hook only moves the car to just
// before the crest and the apron; e2e.mjs covers the full drive.
import { createRequire } from 'node:module';
import { makeBot } from './bot.mjs';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const OUT = args.out || join(dirname(fileURLToPath(import.meta.url)), '..', 'shots');
mkdirSync(OUT, { recursive: true });
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => log('PAGEERROR', e.message));
const bot = await makeBot(page, log);
const snap = bot.snap;
const waitFor = async (pred, ms = 300000) => { const t = Date.now(); while (Date.now() - t < ms) { const s = await snap(); if (pred(s)) return s; await sleep(60); } throw new Error('timeout'); };

await page.goto((args.url || 'http://localhost:4173') + '/?timescale=' + (args.timescale || '0.5'));
await page.waitForFunction(() => window.__tangerine && window.__tangerine.G.state === 'title', null, { timeout: 180000 });
await sleep(2500);
await page.screenshot({ path: join(OUT, '01-car-in-daylight.png') });
log('01 done');

await page.keyboard.press('Enter');
await waitFor((s) => s.state === 'driving');
let s = await snap();
await page.evaluate((st) => window.__tangerine.place(st, 17), s.route.crest - 90);
// drive over the crest by keyboard and shoot as the hangar comes into view
const drive = bot.driveRoute({ timeoutMs: 20 * 60000 });
await waitFor((q) => q.s > q.route.crest + 40, 20 * 60000);
await page.screenshot({ path: join(OUT, '02-first-sight-of-the-hangar.png') });
log('02 done');
await drive;
await bot.parkInBox();
await page.keyboard.press('KeyE'); await sleep(1500);
await page.keyboard.press('KeyE'); await waitFor((q) => q.state === 'onfoot');
await bot.walkTo(() => page.evaluate(() => window.__tangerine.hangarDoor()), 3);
await page.screenshot({ path: join(OUT, 'hangar-threshold.png') });
await bot.walkTo(() => page.evaluate(() => window.__tangerine.planeDoor()), 1.6);
await page.keyboard.press('KeyE');
await waitFor((q) => q.state === 'takeoff');
await page.keyboard.down('KeyW');
let rotated = false;
while (true) {
  s = await snap();
  if (!rotated && /Ease back/.test(s.prompt)) { await page.keyboard.down('KeyS'); rotated = true; }
  if (s.state === 'airborne' && s.plane.alt > 3) break;
  await sleep(40);
}
await page.screenshot({ path: join(OUT, '03-liftoff.png') });
log('03 done');
await waitFor((q) => q.state === 'end');
await sleep(4000);
await page.screenshot({ path: join(OUT, 'view-back-end.png') });
log('end done');
await page.keyboard.up('KeyS'); await page.keyboard.up('KeyW');
await browser.close();
