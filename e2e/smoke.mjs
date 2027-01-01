// Browser smoke test on a phone-sized touch viewport (emulation, not a physical device).
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const server = await preview({ preview: { port: 4173 } });
const url = server.resolvedUrls.local[0];
const executablePath = [process.env.CHROME_PATH, '/usr/bin/google-chrome'].find(p => p && existsSync(p));
const browser = await chromium.launch({ executablePath, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const context = await browser.newContext({ viewport: { width: 800, height: 360 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await context.newPage();
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push(e.message));
await page.goto(url);
await page.waitForFunction(() => window.__aureole?.sim.state.grounded);
mkdirSync('e2e/out', { recursive: true });
const snap = () => page.evaluate(() => ({ ...window.__aureole.snapshot(), input: { ...window.__aureole.input.state } }));
const centre = async sel => { const b = await page.locator(sel).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, r: b.width / 2 }; };
const [left, right, jump, thrust, reset] = await Promise.all(['.au-left', '.au-right', '.au-jump', '.au-thrust', '.au-reset'].map(centre));
const cdp = await context.newCDPSession(page);
const points = new Map();
const touch = async (type, id, x, y) => {
  if (type === 'touchEnd') points.delete(id); else points.set(id, { id, x, y });
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [...points.values()] : [...points.values()] });
};
const wait = ms => page.waitForTimeout(ms);
const start = await snap();

await touch('touchStart', 1, left.x, left.y);
await touch('touchMove', 1, left.x + left.r * 2, left.y); // beyond the base: must stay captured
await touch('touchStart', 2, right.x, right.y);
await touch('touchMove', 2, right.x - right.r, right.y - right.r * 0.5);
await wait(500);
await touch('touchStart', 3, thrust.x, thrust.y);
await wait(400);
const multi = await snap();
await page.screenshot({ path: 'e2e/out/game.png' });
assert.ok(multi.input.moveX > 0.9, 'left stick');
assert.ok(multi.input.lookX < -0.5, 'right stick');
assert.equal(multi.facing, -1, 'look stick controls facing');
assert.ok(multi.thrusting && !multi.grounded && multi.x > start.x + 1, 'thrust while moving');

await touch('touchCancel', 0, 0, 0).catch(() => {});
await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
points.clear();
await wait(100);
const cancelled = await snap();
assert.ok(cancelled.input.moveX === 0 && !cancelled.input.thrustHeld && cancelled.input.lookMagnitude === 0, 'pointercancel releases');

await page.waitForFunction(() => window.__aureole.sim.state.grounded);
await page.touchscreen.tap(jump.x, jump.y);
await page.waitForFunction(() => window.__aureole.sim.state.vy > 3);

await touch('touchStart', 4, left.x + left.r, left.y);
await wait(100);
await page.setViewportSize({ width: 640, height: 360 });
await wait(100);
assert.equal((await snap()).input.moveX, 0, 'viewport change releases');
await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
points.clear();

await page.touchscreen.tap((await centre('.au-reset')).x, reset.y);
await wait(600);
const after = await snap();
assert.ok(Math.abs(after.x - start.x) < 0.05, 'reset');

await page.locator('#debug').tap();
await wait(200);
await page.screenshot({ path: 'e2e/out/game-debug.png' });
await page.setViewportSize({ width: 360, height: 780 });
await wait(300);
await page.screenshot({ path: 'e2e/out/game-portrait.png' });

// A package zip produced by the engine loads through the UI.
const files = ['manifest.json', 'characters/sample_player/character.json', 'characters/sample_player/textures/atlas.png', 'scenes/player_platform_test/scene.json'];
const { zipSync } = await import('fflate');
writeFileSync('e2e/out/sample.zip', zipSync(Object.fromEntries(files.map(f => [f, readFileSync(`public/assets/${f}`)]))));
await page.evaluate(() => { window.__old = window.__aureole; });
await page.locator('#load').setInputFiles('e2e/out/sample.zip');
await page.waitForFunction(() => window.__aureole !== window.__old && window.__aureole.sim.state.grounded);

assert.deepEqual(errors, []);
console.log('game smoke test passed', { frameMs: after.frameMs.toFixed(1) });
await browser.close();
await server.httpServer.close();
process.exit(0);
