// All coordinates are relative to the defence circle. The viewport only paints them.
export const siegeField = { width: 450, height: 420, centerRadius: 16 };
const arcRadius = 42;
const spawnRadii = { x: 207, y: 189 };
const nextAngle = Math.PI * (3 - Math.sqrt(5));

export function transactionEnemy(row, rules) {
 const sats = BigInt(row.value);
 const kind = rules.enemies.findLast(spec => sats >= BigInt(spec.minSats));
 return { ...kind, sats: row.value, txid: row.txid, variant: row.value.startsWith('420') };
}

export class Siege {
 constructor(rules, queue, seed, workshop) {
  this.rules = rules;
  this.queue = queue;
  this.queue.begin(seed);
  this.levels = workshop;
  this.status = 'waiting';
  this.wave = 1;
  this.cleared = this.kills = this.goldMilli = this.totalSpawns = 0;
  this.attackTimer = this.time = this.hurt = 0;
  this.angle = this.queue.random() * Math.PI * 2;
  this.aimAngle = null;
  this.beatTimer = 1.65;
  this.combo = this.bestCombo = this.timedHits = 0;
  this.beat = null;
  this.beatFeedback = '';
  this.feedbackTimer = 0;
  this.health = this.maxHealth = rules.health;
  this.ranks = {};
  this.offers = [];
  this.enemies = [];
  this.flashes = [];
  this.savedGold = this.savedKills = this.savedWave = 0;
  this.drops = [];
  this.nextLoot = rules.firstLootKill;
  this.beginWave();
 }

 beginWave() {
  this.remaining = Math.min(this.rules.maxWaveSize, this.rules.firstWaveSize + (this.wave - 1) * this.rules.waveGrowth);
  this.groupSize = Math.min(5, 3 + Math.floor((this.wave - 1) / 2));
  this.groupRemaining = this.groupSize;
  this.spawnTimer = this.wave === 1 ? .35 : .8;
  this.beat = null;
  this.beatTimer = 1.65;
  this.status = this.queue.pending.length ? 'fighting' : 'waiting';
 }

 aim(x, y) {
  this.aimAngle = Math.hypot(x, y) > .5 ? Math.atan2(y, x) : null;
 }

 pause() {
  if (this.status === 'paused') {
   this.status = this.resumeStatus;
  } else if (['fighting', 'waiting'].includes(this.status)) {
   this.resumeStatus = this.status;
   this.status = 'paused';
   this.aimAngle = null;
  }
 }

 effect(id) {
  return this.rules.skills.find(skill => skill.id === id).effects[this.ranks[id] - 1] || 0;
 }

 get damage() {
  return Math.round(this.rules.damage * (1 + .0115 * (this.levels.strength || 0) + this.effect('ember') / 100));
 }

 get gold() {
  return Math.floor(this.goldMilli / 1000);
 }

 markBeat(dt) {
  this.feedbackTimer = Math.max(0, this.feedbackTimer - dt);
  if (this.beat) {
   this.beat.until -= dt;
   if (this.beat.until < -this.rules.beatWindow) {
    this.combo = 0;
    this.finishBeat('miss');
   }
   return;
  }
  this.beatTimer -= dt;
  if (this.beatTimer > 0 || !this.enemies.length) return;
  const enemy = this.enemies.reduce((strongest, candidate) => candidate.health > strongest.health ? candidate : strongest);
  const distance = Math.hypot(enemy.x, enemy.y);
  const radius = Math.max(58, distance * .7);
  this.beat = { x: enemy.x / distance * radius, y: enemy.y / distance * radius, until: this.rules.beatLead, target: enemy };
 }

 finishBeat(result) {
  this.beat = null;
  this.beatTimer = this.rules.beatInterval;
  this.beatFeedback = result;
  this.feedbackTimer = 1.15;
 }

 hitBeat(point) {
  const beat = this.beat;
  if (this.status !== 'fighting' || !beat) return false;
  if (point && Math.hypot(point.x - beat.x, point.y - beat.y) > 24) return false;
  if (beat.until > this.rules.beatWindow) {
   this.finishBeat('early');
   this.combo = 0;
   return true;
  }
  const perfect = Math.abs(beat.until) <= this.rules.perfectWindow;
  const enemy = this.enemies.includes(beat.target) ? beat.target : this.enemies[0];
  if (enemy) {
   this.strike(enemy, Math.round(this.damage * (perfect ? 2.5 : 1.6)), beat, true, true);
   this.collectKills();
  }
  this.health = Math.min(this.maxHealth, this.health + (perfect ? 5 : 2));
  this.timedHits++;
  this.combo++;
  this.bestCombo = Math.max(this.combo, this.bestCombo);
  this.finishBeat(perfect ? 'perfect' : 'good');
  return true;
 }

 choose(id) {
  if (this.status !== 'upgrade') return false;
  const offer = this.offers.find(skill => skill.id === id);
  if (!offer) return false;
  if (id !== 'supplies') this.ranks[id] = offer.rank;
  this.maxHealth = this.rules.health + this.effect('bark');
  this.health = Math.min(this.maxHealth, this.health + this.rules.recovery + (id === 'bark' ? 12 : 0));
  this.offers = [];
  this.wave++;
  this.beginWave();
  return true;
 }

 spawn(row) {
  const kind = transactionEnemy(row, this.rules);
  const scale = 1 + .16 * (this.wave - 1);
  const angle = this.angle + this.totalSpawns * nextAngle;
  const maxHealth = Math.round(kind.health * scale);
  const enemy = {
   ...kind, health: maxHealth, maxHealth,
   x: Math.cos(angle) * spawnRadii.x, y: Math.sin(angle) * spawnRadii.y,
   speed: kind.speed * Math.min(1.6, 1 + .045 * (this.wave - 1)),
   damage: Math.round(kind.damage * Math.sqrt(scale)),
   attackTimer: .35, frost: 0, flash: 0
  };
  this.enemies.push(enemy);
  this.latestEnemy = enemy;
  this.remaining--;
  this.totalSpawns++;
 }

 shoot() {
  let target = null, best = Infinity;
  const ax = Math.cos(this.aimAngle), ay = Math.sin(this.aimAngle);
  for (const enemy of this.enemies) {
   const distance = Math.hypot(enemy.x, enemy.y);
   const alignment = (enemy.x * ax + enemy.y * ay) / distance;
   if (this.aimAngle !== null && alignment < .74) continue;
   const priority = distance * (this.aimAngle !== null ? 2 - alignment : 1);
   if (priority < best) {
    target = enemy;
    best = priority;
   }
  }
  if (!target) return false;
  this.facingLeft = target.x < 0;
  const damage = this.damage;
  const haste = .006 * (this.levels.agility || 0) + this.effect('quickdraw') / 100;
  this.attackTimer = this.rules.attackInterval / (1 + haste);
  this.strike(target, damage, { x: 0, y: -11 }, false);
  const limit = this.effect('fork');
  if (!limit) return true;
  const range = arcRadius + .35 * (this.levels.magnet || 0);
  const neighbors = this.enemies.filter(enemy => enemy !== target && Math.hypot(enemy.x - target.x, enemy.y - target.y) <= range);
  neighbors.sort((a, b) => Math.hypot(a.x - target.x, a.y - target.y) - Math.hypot(b.x - target.x, b.y - target.y));
  for (const enemy of neighbors.slice(0, limit)) this.strike(enemy, Math.ceil(damage / 2), target, true);
  return true;
 }

 strike(enemy, damage, from, arc, beat = false) {
  enemy.health -= damage;
  enemy.flash = .12;
  const frozen = this.ranks.frost && (!arc || (this.ranks.frost >= 2 && this.ranks.fork >= 2));
  if (frozen) enemy.frost = 2;
  this.flashes.push({ x: from.x, y: from.y, toX: enemy.x, toY: enemy.y - enemy.radius / 2, age: 0, arc, frozen, beat });
 }

 collectKills() {
  this.enemies = this.enemies.filter(enemy => {
   if (enemy.health > 0) return true;
   this.kills++;
   this.lastDefeated = enemy;
   this.goldMilli += Math.round(1000 * enemy.gold * (1 + .005 * (this.levels.yield || 0) + this.effect('bounty') / 100));
   return false;
  });
 }

 clearWave() {
  this.cleared = this.wave;
  this.goldMilli += 1000 * (5 + this.wave);
  if (this.queue.used.size >= 10000) {
   this.status = 'completed';
   return;
  }
  this.status = 'upgrade';
  this.aimAngle = null;
  this.beat = null;
  const pool = this.rules.skills.filter(skill => (this.ranks[skill.id] || 0) < skill.effects.length);
  const count = this.queue.random() < .007 * (this.levels.luck || 0) ? 4 : 3;
  this.offers = [];
  while (pool.length && this.offers.length < count) {
   const [skill] = pool.splice(Math.floor(this.queue.random() * pool.length), 1);
   this.offers.push({ ...skill, rank: (this.ranks[skill.id] || 0) + 1 });
  }
  if (!this.offers.length) this.offers.push({ id: 'supplies', name: 'Catch your breath', description: 'Recover health and continue.' });
 }

 step(dt) {
  if (this.status === 'waiting' && this.queue.pending.length) this.status = 'fighting';
  if (this.status !== 'fighting') return;
  if (this.remaining && !this.enemies.length && !this.queue.pending.length) {
   this.status = this.queue.used.size >= 10000 ? 'completed' : 'waiting';
   this.aimAngle = null;
   this.beat = null;
   this.feedbackTimer = 0;
   return;
  }
  this.time += dt;
  this.hurt = Math.max(0, this.hurt - dt);
  if (this.flashes.length) this.flashes = this.flashes.filter(flash => (flash.age += dt) < .20);
  this.spawnTimer -= dt;
  if (this.remaining && this.spawnTimer <= 0) {
   const row = this.queue.take();
   if (row) {
    this.spawn(row);
    this.groupRemaining--;
    if (this.groupRemaining) this.spawnTimer = .20;
    else {
     this.groupRemaining = this.groupSize;
     this.spawnTimer = Math.max(.95, 1.85 - (this.wave - 1) * .09);
    }
   }
  }
  this.attackTimer = Math.max(0, this.attackTimer - dt);
  if (!this.attackTimer && this.enemies.length && this.shoot()) this.collectKills();
  this.markBeat(dt);
  for (const enemy of this.enemies) {
   enemy.previousX = enemy.x;
   enemy.previousY = enemy.y;
   enemy.flash = Math.max(0, enemy.flash - dt);
   enemy.frost = Math.max(0, enemy.frost - dt);
   const distance = Math.hypot(enemy.x, enemy.y);
   const contact = siegeField.centerRadius + enemy.radius;
   if (distance > contact + .001) {
    const speed = enemy.speed * (enemy.frost ? 1 - this.effect('frost') / 100 : 1);
    const movement = Math.min(distance - contact, speed * dt) / distance;
    enemy.x -= enemy.x * movement;
    enemy.y -= enemy.y * movement;
    continue;
   }
   enemy.attackTimer -= dt;
   if (enemy.attackTimer > 0) continue;
   enemy.attackTimer = 1.15;
   this.health = Math.max(0, this.health - enemy.damage);
   this.hurt = .26;
   this.lastAttacker = enemy;
   if (!this.health) {
    this.status = 'over';
    return;
   }
  }
  if (!this.remaining && !this.enemies.length) this.clearWave();
 }
}
