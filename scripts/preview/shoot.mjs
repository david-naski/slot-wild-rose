// Screenshots of one feature run: node scripts/preview/shoot.mjs <url> <w> <h> base|power|freespins|buypower
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(process.env.PLAYWRIGHT_DIR || import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('playwright-core'); }
const { chromium } = pw;
const [,, url = 'http://localhost:5199/?engine=http://localhost:5199', w = '1600', h = '900', script = 'base'] = process.argv;
const tag = `${script}-${+w > +h ? 'L' : 'P'}`;
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
fs.mkdirSync('./.preview/shots', { recursive: true });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message} ${(e.stack || '').split('\n').slice(1, 4).join(' | ')}`));
let n = 0;
const shot = async (name) => { await page.screenshot({ path: `./.preview/shots/${tag}-${String(++n).padStart(2, '0')}-${name}.png` }); };
const state = () => page.evaluate(() => window.__game?.fsm.activeKey);
const waitState = async (key, ms = 60000) => { const t = Date.now(); while (Date.now() - t < ms) { if ((await state()) === key) return true; await page.waitForTimeout(150); } return false; };
const emit = (ev, arg) => page.evaluate(([ev, arg]) => window.__game.ctx.ui.emit(ev, arg), [ev, arg]);
await page.goto(url);
await page.waitForTimeout(2500);
await shot('intro');
for (let i = 0; i < 40 && !(await page.evaluate(() => !!window.__game)); i++) { await page.mouse.click(+w / 2, +h / 2); await page.waitForTimeout(500); }
await waitState('idle', 20000);
await page.waitForTimeout(800);
await shot('idle');
const base = async (mode) => {
  await emit(mode.startsWith('buy') ? 'buySelected' : 'cheatSelected', mode);
  await waitState('expand', 20000); await page.waitForTimeout(400); await shot('landed');
  await page.waitForTimeout(1300); await shot('expanding');
  await waitState('win', 20000); await page.waitForTimeout(700); await shot('lines');
  await page.waitForTimeout(1800); await shot('celebration');
  await waitState('idle', 60000); await page.waitForTimeout(1200); await shot('loop');
};
const free = async (mode, isBuy) => {
  await emit(isBuy ? 'buySelected' : 'cheatSelected', mode);
  await waitState('freeSpinsIntro', 30000); await page.waitForTimeout(1200); await shot('fs-intro');
  await page.mouse.click(+w / 2, +h / 2);
  await waitState('freeSpinsPlay', 10000);
  for (let i = 0; i < 12; i++) { await page.waitForTimeout(3000); if ((await state()) !== 'freeSpinsPlay') break; await shot(`fs-play`); }
  await waitState('freeSpinsOutro', 120000); await page.waitForTimeout(3600); await shot('fs-outro');
  await page.mouse.click(+w / 2, +h / 2);
  await waitState('idle', 10000); await page.waitForTimeout(800); await shot('back');
};
const runs = { base: () => base('BASE_5_EXP_WILD'), power: () => base('buy:POWER_SPIN'), freespins: () => free('FS', false), buypower: () => free('buy:FS_POWER', true) };
await runs[script]();
console.log(tag, 'final state', await state());
console.log(logs.slice(0, 30).join('\n') || 'no errors');
await browser.close();
