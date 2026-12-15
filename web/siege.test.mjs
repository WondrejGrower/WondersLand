import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Game, Queue } from './core.mjs';
import { Siege, siegeField, transactionEnemy } from './siege.mjs';
import { siegeViewport } from './siege-art.mjs';
import { FixedSimulation, STEP } from './timing.mjs';

const config = JSON.parse(readFileSync(new URL('../src/balance.json', import.meta.url)));
const rules = config.siege;
const tx = (n, value = '50000') => ({ txid: n.toString(16).padStart(64, '0'), value });
const rows = Array.from({ length: 28 }, (_, i) => tx(i + 1));
const tickUntil = (game, condition, input = () => {}) => {
 for (let i = 0; i < 7200 && !condition(); i++) {
  input(game.siege);
  game.tick(STEP);
 }
 assert.ok(condition(), 'expected siege state reached within one minute');
};
function fireAtFirstEnemy(siege) {
 const enemy = siege.enemies[0];
 if (!enemy || siege.attackTimer) return;
 siege.aim(enemy.x, enemy.y - enemy.radius / 2);
 siege.fire();
}
function character(save = () => {}) {
 const game = new Game(config, undefined, save);
 game.create('Test Bug', { class: 'gardener' });
 return game;
}

test('one distinct real transaction per enemy, including the first large transaction', () => {
 const game = character();
 const first = tx(1, '100000000000');
 game.receive([first, first]);
 game.startSiege(7);
 tickUntil(game, () => game.siege.totalSpawns === 1);
 const enemy = game.siege.enemies[0];
 assert.equal(enemy.txid, first.txid);
 assert.equal(enemy.sats, first.value);
 assert.equal(enemy.id, 'ancient');
 assert.equal(enemy.maxHealth, 145);
 assert.equal(transactionEnemy(tx(2, '420000000'), rules).id, 'golem');
 assert.equal(transactionEnemy(tx(2, '420000000'), rules).variant, true);
 tickUntil(game, () => game.siege.status === 'waiting', fireAtFirstEnemy);
 const time = game.siege.time;
 game.receive([first, { ...tx(2), value: 'bad' }]);
 game.tick(.2);
 assert.equal(game.siege.time, time);
 game.receive([tx(2)]);
 tickUntil(game, () => game.siege.totalSpawns === 2);
 assert.deepEqual([...game.q.used], [first.txid, tx(2).txid]);
});

test('a siege pays once, preserves runner records and stages camp unlocks', () => {
 let saved;
 const game = character(p => { saved = structuredClone(p); });
 game.receive(rows);
 game.startSiege(12);
 tickUntil(game, () => game.siege.status === 'upgrade', fireAtFirstEnemy);
 const wave = game.siege;
 assert.equal(wave.cleared, 1);
 assert.equal(wave.kills, rules.firstWaveSize);
 assert.equal(wave.offers.length, 3);
 assert.equal(saved.coins, wave.gold);
 assert.equal(saved.siege.runs, 0);
 const skill = wave.offers[0].id;
 assert.equal(wave.choose(skill), true);
 assert.equal(wave.choose(skill), false);
 game.saveSiege();
 assert.deepEqual(saved.siege.skills, [skill]);
 assert.equal(saved.coins, wave.gold);
 game.settle();
 game.settle();
 game.camp();
 assert.equal(saved.siege.runs, 1);
 assert.equal(saved.runs, 0);
 assert.equal(saved.bestDistance, 0);
 assert.deepEqual(saved.announcements, ['training']);
 assert.ok(config.workshop.every(({ id }) => saved.unlocked.includes(id)));
 const restored = new Game(config, saved);
 assert.equal(restored.p.coins, wave.gold);
 assert.equal(restored.p.siege.bestWave, 1);
 assert.doesNotThrow(() => new Game(config, { ...saved, siege: undefined }));
 assert.throws(() => new Game(config, { ...saved, siege: { ...saved.siege, skills: ['unknown'] } }), /Invalid progress/);
 game.dismiss();
 game.startSiege(13);
 tickUntil(game, () => game.siege.totalSpawns === 1);
 game.camp();
 assert.deepEqual(saved.announcements, ['wardrobe']);
});

test('buying the first training levels permanently improves the next siege', () => {
 const game = character();
 game.receive(rows);
 game.startSiege(7);
 tickUntil(game, () => game.siege.totalSpawns === 1);
 game.camp();
 assert.ok(game.has('training'));
 game.p.coins = 100;
 assert.ok(game.buy('strength'));
 assert.ok(game.buy('agility'));
 assert.equal(game.p.coins, 0);

 const restored = new Game(config, structuredClone(game.p));
 restored.receive(rows);
 restored.startSiege(7);
 tickUntil(restored, () => restored.siege.totalSpawns === 1);
 const siege = restored.siege;
 const enemy = siege.enemies[0];
 enemy.health = 100;
 fireAtFirstEnemy(siege);
 tickUntil(restored, () => enemy.health < 100);
 assert.ok(100 - enemy.health > rules.damage);
 assert.ok(siege.attackDelay < rules.attackInterval);
 assert.deepEqual(restored.p.workshop,{strength:1,agility:1});
});

test('a live enemy can defeat the shrine and remains traceable on the result', () => {
 const game = character();
 const row = tx(1, '100000000000');
 game.receive([row]);
 game.startSiege(7);
 tickUntil(game, () => game.siege.totalSpawns === 1);
 const enemy = game.siege.enemies[0];
 game.siege.aim(-enemy.x, -enemy.y);
 tickUntil(game, () => game.siege.status === 'over');
 assert.equal(game.siege.health, 0);
 assert.equal(game.siege.lastAttacker.txid, row.txid);
 assert.equal(game.siege.lastAttacker.sats, row.value);
 game.camp();
 assert.equal(game.p.siege.runs, 1);
 assert.equal(game.p.coins, 0);
 assert.deepEqual(game.p.announcements, ['training']);
});

test('the arena uses the viewport edges and rotation preserves approach time', () => {
 const q = new Queue();
 q.receive(rows);
 const siege = new Siege(rules, q, 7, {});
 siege.resizeArena(280, 620);
 siege.spawn(tx(101, '100000000'));
 const enemy = siege.enemies[0];
 const eta = () => (Math.hypot(enemy.x, enemy.y) - siegeField.centerRadius - enemy.radius) / enemy.speed;
 const before = eta();
 assert.ok(Math.abs(enemy.x) >= 119 || Math.abs(enemy.y) >= 289);
 siege.aim(enemy.x, enemy.y);
 assert.ok(siege.fire());
 siege.resizeArena(620, 280);
 assert.ok(Math.abs(enemy.x) <= 291 && Math.abs(enemy.y) <= 121);
 assert.ok(Math.abs(eta() - before) < 1e-10);
 assert.equal(siege.shots.length, 1, 'a pending cast survives rotation');
 assert.equal(enemy.previousX, enemy.x);
 assert.equal(enemy.previousY, enemy.y);
 const radius = siegeField.centerRadius + enemy.radius;
 const distance = Math.hypot(enemy.x, enemy.y);
 enemy.x *= radius / distance;
 enemy.y *= radius / distance;
 siege.resizeArena(280, 620);
 assert.ok(Math.abs(Math.hypot(enemy.x, enemy.y) - radius) < 1e-10,'rotation does not move an attacking enemy away');
});

test('the full-width arena leaves room for the system insets and combat HUD', () => {
 const view = siegeViewport(844,390,{left:44,right:30,top:8,bottom:21});
 const halfWidth = view.fieldWidth * view.scale / 2;
 const halfHeight = view.fieldHeight * view.scale / 2;
 assert.equal(view.x - halfWidth,52);
 assert.equal(view.x + halfWidth,806);
 assert.equal(view.y - halfHeight,68);
 assert.equal(view.y + halfHeight,334);
 assert.ok(view.scale>1,'mobile landscape targets are drawn larger than their logical sprite size');
});

test('aiming alone does no damage and a manual shot lands once in the chosen circle', () => {
 const q = new Queue();
 q.receive(rows);
 const siege = new Siege(rules, q, 7, {});
 siege.spawnTimer = Infinity;
 for (let i = 0; i < 3; i++) siege.spawn(tx(i + 101, '100000000'));
 const [other, first, second] = siege.enemies;
 Object.assign(other, { x: 70, y: 0 });
 Object.assign(first, { x: -110, y: 0 });
 Object.assign(second, { x: -110, y: 19 });
 siege.aim(-100, 4);
 for (let i = 0; i < 40; i++) siege.step(STEP);
 assert.deepEqual(siege.enemies.map(enemy => enemy.health), [65, 65, 65]);
 assert.equal(siege.shots.length, 0);
 assert.ok(siege.fire());
 assert.equal(siege.fire(), false, 'cooldown prevents a second shot');
 siege.aim(70, 0);
 assert.equal(first.health, 65, 'damage only occurs when the shot lands');
 for (let i = 0; i < 100; i++) siege.step(STEP);
 assert.equal(other.health, 65, 'changing aim cannot steer a shot after release');
 assert.equal(first.health, 65-rules.damage);
 assert.equal(second.health, 65-rules.damage);
 assert.equal(siege.shots.length, 0);
 assert.equal(siege.attackTimer, 0);
});

test('held touch aim fires only when a target overlaps and stops on release', () => {
 const q = new Queue();
 q.receive(rows);
 const siege = new Siege(rules, q, 7, {});
 siege.spawnTimer = Infinity;
 siege.spawn(tx(101, '100000000000'));
 const enemy = siege.enemies[0];
 Object.assign(enemy, { x: 125, y: 0, speed: 36 });
 siege.aim(70, -9, true);
 assert.equal(siege.shots.length, 0);
 for (let i = 0; i < 60; i++) siege.step(STEP);
 assert.equal(siege.shots.length, 1, 'an enemy can enter stationary held aim');
 for (let i = 0; i < 73; i++) siege.step(STEP);
 assert.equal(enemy.health, 145 - siege.damage);
 assert.equal(siege.shots.length, 1, 'held aim fires again when ready');
 siege.clearAim();
 for (let i = 0; i < 150; i++) siege.step(STEP);
 assert.equal(enemy.health, 145 - 2 * siege.damage);
 assert.equal(siege.shots.length, 0);
 assert.equal(siege.aimHeld, false);
 siege.aim(enemy.x, enemy.y - enemy.radius / 2, true);
 assert.equal(siege.shots.length, 1, 'moving held aim onto an enemy fires immediately');
 siege.pause();
 assert.equal(siege.aimHeld, false);
});

test('rune timing freezes on pause and its input is independent of the shot aim', () => {
 const q = new Queue();
 q.receive(rows);
 const siege = new Siege(rules, q, 7, {});
 siege.spawn(tx(101, '100000000'));
 siege.spawn(tx(102, '100000000'));
 Object.assign(siege.enemies[0], { x: 70, y: 0 });
 Object.assign(siege.enemies[1], { x: -110, y: 0 });
 siege.beatTimer = 0;
 siege.markBeat(STEP);
 assert.ok(siege.beat);
 const until = siege.beat.until;
 siege.pause();
 siege.step(.2);
 assert.equal(siege.beat.until, until);
 assert.equal(siege.hitBeat(), false);
 siege.pause();
 assert.equal(siege.hitBeat({ x: 0, y: 0 }), false);
 assert.equal(siege.hitBeat(), true);
 assert.equal(siege.beatFeedback, 'early');
 assert.equal(siege.combo, 0);
 siege.beatTimer = 0;
 siege.markBeat(STEP);
 siege.beat.until = 0;
 siege.health = 90;
 siege.aim(-80, -40);
 const { x, y } = siege.beat;
 assert.equal(siege.hitBeat({ x, y }), true);
 assert.equal(siege.beatFeedback, 'perfect');
 assert.equal(siege.timedHits, 1);
 assert.equal(siege.health, 95);
 assert.deepEqual(siege.aimPoint,{x:-80,y:-40});
 assert.equal(siege.shots.length,0);
 siege.beatTimer = 0;
 siege.markBeat(STEP);
 siege.beat.until = -rules.beatWindow;
 siege.markBeat(STEP);
 assert.equal(siege.beatFeedback, 'miss');
 assert.equal(siege.combo, 0);
});

test('at rank II the forked lightning and hoarfrost combo spreads chill', () => {
 const q = new Queue();
 const siege = new Siege(rules, q, 10, {});
 siege.ranks = { fork: 2, frost: 1 };
 siege.spawn(tx(21, '100000000'));
 siege.spawn(tx(22, '100000000'));
 Object.assign(siege.enemies[0], { x: 90, y: 0 });
 Object.assign(siege.enemies[1], { x: 90, y: 40 });
 siege.impact({x:90,y:-6.5});
 assert.equal(siege.enemies[0].frost, 2);
 assert.equal(siege.enemies[1].frost, 0);
 siege.ranks.frost++;
 siege.impact({x:90,y:-6.5});
 assert.equal(siege.enemies[1].frost, 2);
});

test('siege simulation has identical results at 60 and 144 render steps', () => {
 function simulate(fps) {
  const game = character();
  game.receive(rows);
  game.startSiege(2);
  const clock = new FixedSimulation();
  for (let second = 0; second < 5; second++) {
   fireAtFirstEnemy(game.siege);
   for (let frame = 0; frame < fps; frame++) clock.advance(game, 1 / fps);
  }
  return { time: game.siege.time, health: game.siege.health, kills: game.siege.kills,
   enemies: game.siege.enemies.map(enemy => [enemy.x, enemy.y, enemy.health]), used: [...game.q.used] };
 }
 assert.deepEqual(simulate(60), simulate(144));
});
