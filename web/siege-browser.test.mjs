import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { fresh } from './core.mjs';
import { server } from './serve.mjs';

const host = server();
await new Promise(resolve => host.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + host.address().port;
const browser = await chromium.launch({
 executablePath: process.env.WL_CHROMIUM || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : chromium.executablePath()),
 headless: true, args: ['--no-sandbox']
});
const rows = Array.from({ length: 20 }, (_, i) => ({ txid: (i + 1).toString(16).padStart(64, '0'), value: '50000' }));
const profile = { ...fresh(), character: { name: 'Test Bug', class: 'gardener', hair: '#5e3936', skin: '#dfaf87' } };
const app = readFileSync(new URL('./app.mjs', import.meta.url), 'utf8');

function screenPoint(page, target) {
 return page.evaluate(async target => {
  const { siegeViewport } = await import('/siege-art.mjs');
  const siege = siegeFixture.game.siege;
  const enemy = siege.enemies[0];
  const point = target === 'rune' ? siege.beat : target === 'enemy' && enemy ?
   { x: enemy.x, y: enemy.y - enemy.radius / 2 } : { x: 0, y: 0 };
  const box = document.querySelector('#scene').getBoundingClientRect();
  const view = siegeViewport(box.width, box.height);
  return { x: box.x + view.x + point.x * view.scale, y: box.y + view.y + point.y * view.scale };
 }, target);
}

try {
 for (const viewport of [{ width: 1366, height: 768 }, { width: 320, height: 710 }, { width: 844, height: 390 }]) {
  const mobile = viewport.width < 1000;
  const page = await browser.newPage({
   viewport,
   isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(p => localStorage.setItem('wl-v2:wl-progress', JSON.stringify(p)), profile);
  await page.route('**/api/mempool', route => route.fulfill({ json: rows }));
  await page.route('**/app.mjs', route => route.fulfill({
   contentType: 'text/javascript', body: app + '\nwindow.siegeFixture={get game(){return game;}};'
  }));
  const button = action => page.locator('#menu [data-action="'+action+'"]').first();
  await page.goto(origin + (mobile ? '/?lang=cs' : '/'));
  await page.waitForFunction(() => document.body.dataset.ready === 'true');
  assert.match(await page.locator('#camp-gate').textContent(), mobile ? /Bránit svatyni/ : /Defend the shrine/);
  await page.locator('#camp-gate').click();
  await page.waitForFunction(() => siegeFixture.game.siege?.totalSpawns > 0);
  await page.waitForFunction(() => document.querySelector('#sheet').hidden);
  const stage = await page.locator('#scene').boundingBox();
  assert.equal(stage.x,0);
  assert.equal(stage.y,0);
  assert.equal(stage.width,viewport.width);
  assert.equal(stage.height,viewport.height);
  assert.equal(await page.locator('header').isVisible(),false);
  assert.equal(await page.locator('footer').isVisible(),false);
  assert.equal(await page.locator('#touch-controls').isVisible(), false);
  assert.equal(await page.locator('#siege-hud').isVisible(), true);
  assert.match(await page.locator('#siege-wave').textContent(), mobile ? /^Vlna 1$/ : /^Wave 1$/);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), viewport.width);
  if (!mobile) {
   await page.keyboard.press('ArrowLeft');
   assert.deepEqual(await page.evaluate(() => siegeFixture.game.siege.aimPoint), { x: -18, y: 0 });
  }
  await page.locator('#siege-pause').click();
  const pausedTime = await page.evaluate(() => siegeFixture.game.siege.time);
  await page.waitForTimeout(140);
  assert.equal(await page.evaluate(() => siegeFixture.game.siege.time), pausedTime);
  await button('pause').click();
  const target = await screenPoint(page, 'center');
  const cdp = mobile ? await page.context().newCDPSession(page) : null;
  const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  if (mobile) {
   await touch('touchStart', [{ ...target, id: 1 }]);
  } else {
   const enemy = await screenPoint(page, 'enemy');
   await page.mouse.move(enemy.x, enemy.y);
   assert.equal(await page.evaluate(() => siegeFixture.game.siege.attackTimer),0,'hovering an enemy cannot fire');
   await page.mouse.move(target.x, target.y);
   await page.mouse.down();
  }
  const aim = await page.evaluate(() => siegeFixture.game.siege.aimPoint);
  assert.ok(Math.hypot(aim.x, aim.y) < 2);
  await page.waitForFunction(() => siegeFixture.game.siege.beat?.until <= .13 && siegeFixture.game.siege.beat.until > -.03);
  assert.deepEqual(await page.evaluate(() => {
   const s = siegeFixture.game.siege;
   return [s.shots.length, s.kills, s.attackTimer];
  }), [0,0,0], 'holding the aim over empty ground cannot fire');
  const rune = mobile ? await screenPoint(page, 'rune') : null;
  if (mobile) {
   await touch('touchStart', [{ ...target,id:1 },{ ...rune,id:2 }]);
  } else {
   await page.keyboard.press('Space');
  }
  await page.waitForFunction(() => siegeFixture.game.siege.timedHits === 1);
  assert.deepEqual(await page.evaluate(() => siegeFixture.game.siege.aimPoint), aim, 'rune input cannot move the aiming circle');
  assert.equal(await page.evaluate(() => siegeFixture.game.siege.attackTimer),0);
  if (mobile) {
   const enemy = await screenPoint(page, 'enemy');
   await touch('touchMove', [{ ...enemy,id:1 },{ ...rune,id:2 }]);
   await page.waitForFunction(() => siegeFixture.game.siege.attackTimer > 0&&siegeFixture.game.siege.aimHeld);
   await touch('touchEnd', []);
   assert.equal(await page.evaluate(() => siegeFixture.game.siege.aimHeld),false);
   const center = await screenPoint(page, 'center');
   await page.waitForFunction(() => !siegeFixture.game.siege.attackTimer);
   await touch('touchStart', [{ ...center,id:1 }]);
   await touch('touchCancel', []);
   assert.equal(await page.evaluate(() => siegeFixture.game.siege.attackTimer),0,'cancelled touch cannot fire');
  } else {
   const enemy = await screenPoint(page, 'enemy');
   await page.mouse.move(enemy.x,enemy.y);
   await page.waitForFunction(() => siegeFixture.game.siege.attackTimer > 0&&siegeFixture.game.siege.aimHeld);
   await page.mouse.move(target.x,target.y);
   await page.waitForFunction(() => !siegeFixture.game.siege.attackTimer);
   await page.mouse.up();
   assert.deepEqual(await page.evaluate(() => {
    const s = siegeFixture.game.siege;
    return [s.aimHeld,s.attackTimer];
   }),[false,0],'releasing after held aim cannot add a shot');
   await page.mouse.click(target.x,target.y);
   await page.waitForFunction(() => siegeFixture.game.siege.attackTimer > 0);
   await page.waitForFunction(() => !siegeFixture.game.siege.attackTimer);
   await page.keyboard.press('Enter');
   await page.waitForFunction(() => siegeFixture.game.siege.attackTimer > 0);
  }
  for (let attempt = 0; attempt < 160; attempt++) {
   const { ready, active } = await page.evaluate(() => {
    const s = siegeFixture.game.siege;
    return { ready: !s.attackTimer && s.enemies.length > 0, active: s.status === 'fighting' };
   });
   if (!active) break;
   if (ready) {
    const point = await screenPoint(page, 'enemy');
    if (mobile) await page.touchscreen.tap(point.x,point.y);
    else await page.mouse.click(point.x,point.y);
   }
   await page.waitForTimeout(70);
  }
  await page.waitForSelector('[data-action=siege-upgrade]');
  assert.equal(await page.locator('[data-action=siege-upgrade]').count(), 3);
  const selectedSkill = await button('siege-upgrade').getAttribute('data-arg');
  await button('siege-upgrade').click();
  await page.waitForFunction(() => siegeFixture.game.siege.wave === 2);
  if(mobile&&viewport.height>viewport.width){
   await page.setViewportSize({width:viewport.height,height:viewport.width});
   await page.waitForFunction(() => siegeFixture.game.siege.field.width>siegeFixture.game.siege.field.height);
   const rotated=await page.locator('#scene').boundingBox();
   assert.equal(rotated.width,viewport.height);
   assert.equal(rotated.height,viewport.width);
   assert.equal(await page.evaluate(()=>siegeFixture.game.siege.wave),2);
  }
  await page.keyboard.press('Escape');
  await button('camp').click();
  await page.waitForSelector('[data-action=dismiss]');
  assert.equal(await page.locator('header').isVisible(),true);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('wl-v2:wl-progress')));
  assert.equal(saved.siege.bestWave, 1);
  assert.equal(saved.siege.runs, 1);
  assert.deepEqual(saved.siege.skills, [selectedSkill]);
  assert.ok(saved.coins > 0);
  assert.equal(saved.runs, 0);
  await button('dismiss').click();
  await page.locator('#header-toggle').click();
  await page.locator('#forest-run').click();
  await page.waitForSelector('[data-action=skill]');
  assert.equal(await page.evaluate(() => siegeFixture.game.phase), 'select');
  assert.equal(await page.locator('#error').isVisible(), false);
  assert.deepEqual(errors, []);
  await page.close();
  console.log((mobile ? 'Czech held aim '+viewport.width+'×'+viewport.height : 'Desktop mouse and keyboard') + ': target attack, independent rune, rewards and side run passed.');
 }
} finally {
 await browser.close();
 await new Promise(resolve => host.close(resolve));
}
