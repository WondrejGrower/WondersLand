// All coordinates are relative to the defence circle. The viewport only paints them.
export const siegeField = { width: 450, height: 420, centerRadius: 16 };
const arcRadius = 42;
const spawnMargin = 20;
const referenceApproach = 190;
const nextAngle = Math.PI * (3 - Math.sqrt(5));

export const siegeAttributes = {
 strength: (rules, level = 0, ember = 0) => rules.damage * (1 + .0115 * level + ember / 100),
 agility: (rules, level = 0, quickdraw = 0) => rules.attackInterval / (1 + .006 * level + quickdraw / 100),
 magnet: (_, level = 0) => arcRadius + .35 * level,
 luck: (_, level = 0) => .007 * level,
 yield: (_, level = 0, bounty = 0) => 1 + .005 * level + bounty / 100
};

function edgeDistance(field, dx, dy, margin = 0) {
 return Math.min((field.width / 2 - margin) / Math.abs(dx),
  (field.height / 2 - margin) / Math.abs(dy));
}

function resizePoint(point, before, after, innerRadius = 0, margin = 0) {
 const distance = Math.hypot(point.x, point.y);
 if (!distance) return 1;
 const dx = point.x / distance, dy = point.y / distance;
 const ratio = (edgeDistance(after, dx, dy, margin) - innerRadius) /
  (edgeDistance(before, dx, dy, margin) - innerRadius);
 if (distance > innerRadius) {
  const radius = innerRadius + (distance - innerRadius) * ratio;
  point.x = dx * radius;
  point.y = dy * radius;
 }
 return ratio;
}

function distanceFromEnemy(point, enemy) {
 return Math.hypot(enemy.x - point.x, enemy.y - enemy.radius / 2 - point.y);
}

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
  this.field = siegeField;
  this.status = 'waiting';
  this.wave = 1;
  this.cleared = this.kills = this.goldMilli = this.totalSpawns = 0;
  this.attackTimer = this.time = this.hurt = 0;
  this.angle = this.queue.random() * Math.PI * 2;
  this.aimPoint = null;
  this.aimHeld = false;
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
  this.shots = [];
  this.impacts = [];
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
  this.attackTimer = 0;
  this.shots.length = 0;
  this.impacts.length = 0;
  this.beat = null;
  this.beatTimer = 1.65;
  this.status = this.queue.pending.length ? 'fighting' : 'waiting';
 }

 aim(x, y, held = false) {
  const { width, height } = this.field;
  this.aimPoint = {
   x: Math.max(-width / 2, Math.min(width / 2, x)),
   y: Math.max(-height / 2, Math.min(height / 2, y))
  };
  this.aimHeld = held;
  if (held) this.fireWhileAiming();
 }

 clearAim() {
  this.aimPoint = null;
  this.aimHeld = false;
 }

 resizeArena(width, height) {
  const before = this.field;
  if (width === before.width && height === before.height) return;
  const after = { width, height };
  for (const enemy of this.enemies) {
   const contact = siegeField.centerRadius + enemy.radius;
   enemy.speed *= resizePoint(enemy, before, after, contact, spawnMargin);
   enemy.previousX = enemy.x;
   enemy.previousY = enemy.y;
  }
  for (const shot of this.shots) resizePoint(shot, before, after);
  if (this.aimPoint) resizePoint(this.aimPoint, before, after);
  if (this.beat) resizePoint(this.beat, before, after, 0, spawnMargin);
  this.flashes.length = 0;
  this.impacts.length = 0;
  this.field = after;
 }

 pause() {
  if (this.status === 'paused') {
   this.status = this.resumeStatus;
  } else if (['fighting', 'waiting'].includes(this.status)) {
   this.resumeStatus = this.status;
   this.status = 'paused';
   this.clearAim();
  }
 }

 effect(id) {
  return this.rules.skills.find(skill => skill.id === id).effects[this.ranks[id] - 1] || 0;
 }

 get damage() {
  return siegeAttributes.strength(this.rules, this.levels.strength, this.effect('ember'));
 }

 get attackDelay() {
  return siegeAttributes.agility(this.rules, this.levels.agility, this.effect('quickdraw'));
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
  const dx = enemy.x / distance, dy = enemy.y / distance;
  const radius = Math.min(edgeDistance(this.field, dx, dy, 38), Math.max(58, distance * .7));
  this.beat = { x: dx * radius, y: dy * radius, until: this.rules.beatLead, target: enemy };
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
   this.strike(enemy, Math.round(this.damage * (perfect ? 2.5 : 1.6)), beat, true);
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
  const dx = Math.cos(angle), dy = Math.sin(angle);
  const distance = edgeDistance(this.field, dx, dy, spawnMargin);
  const contact = siegeField.centerRadius + kind.radius;
  const approach = (distance - contact) / (referenceApproach - contact);
  const maxHealth = Math.round(kind.health * scale);
  const enemy = {
   ...kind, health: maxHealth, maxHealth,
   x: dx * distance, y: dy * distance,
   speed: kind.speed * approach * Math.min(1.6, 1 + .045 * (this.wave - 1)),
   damage: Math.round(kind.damage * Math.sqrt(scale)),
   attackTimer: .35, frost: 0, flash: 0
  };
  this.enemies.push(enemy);
  this.latestEnemy = enemy;
  this.remaining--;
  this.totalSpawns++;
 }

 fire() {
  if (this.status !== 'fighting' || this.attackTimer > 0 || !this.aimPoint) return false;
  const { x, y } = this.aimPoint;
  this.facingLeft = x < 0;
  this.attackTimer = this.attackDelay;
  this.shots.push({ x, y, age: 0, duration: Math.min(.32, .12 + Math.hypot(x, y) / 1400) });
  return true;
 }

 inBlast(point, enemy) {
  return distanceFromEnemy(point, enemy) <= this.rules.blastRadius + enemy.radius / 2;
 }

 fireWhileAiming() {
  if (!this.aimHeld || this.attackTimer > 0) return;
  if (this.enemies.some(enemy => this.inBlast(this.aimPoint, enemy))) this.fire();
 }

 impact(point) {
  const { x, y } = point;
  this.impacts.push({ x, y, age: 0 });
  const hits = this.enemies.filter(enemy => this.inBlast(point, enemy));
  if (!hits.length) return;
  const damage = this.damage;
  for (const enemy of hits) this.strike(enemy, damage);
  const limit = this.effect('fork');
  if (limit) {
   const target = hits.reduce((closest, enemy) =>
    distanceFromEnemy(point, enemy) < distanceFromEnemy(point, closest) ? enemy : closest);
   const arcDistance = enemy => Math.hypot(enemy.x - target.x, enemy.y - target.y);
   const range = siegeAttributes.magnet(this.rules, this.levels.magnet);
   const neighbors = this.enemies.filter(enemy => !hits.includes(enemy) && arcDistance(enemy) <= range);
   neighbors.sort((a, b) => arcDistance(a) - arcDistance(b));
   for (const enemy of neighbors.slice(0, limit)) this.strike(enemy, Math.ceil(damage / 2), target);
  }
  this.collectKills();
 }

 strike(enemy, damage, from = null, beat = false) {
  enemy.health -= damage;
  enemy.flash = .12;
  const frozen = this.ranks.frost && (!from || (this.ranks.frost >= 2 && this.ranks.fork >= 2));
  if (frozen) enemy.frost = 2;
  if (from) this.flashes.push({ x: from.x, y: from.y, toX: enemy.x, toY: enemy.y - enemy.radius / 2, age: 0, beat });
 }

 collectKills() {
  this.enemies = this.enemies.filter(enemy => {
   if (enemy.health > 0) return true;
   this.kills++;
   this.lastDefeated = enemy;
   this.goldMilli += Math.round(1000 * enemy.gold * siegeAttributes.yield(this.rules, this.levels.yield, this.effect('bounty')));
   return false;
  });
 }

 clearWave() {
  this.cleared = this.wave;
  this.goldMilli += 1000 * (5 + this.wave);
  this.clearAim();
  if (this.queue.used.size >= 10000) {
   this.status = 'completed';
   return;
  }
  this.status = 'upgrade';
  this.beat = null;
  const pool = this.rules.skills.filter(skill => (this.ranks[skill.id] || 0) < skill.effects.length);
  const count = this.queue.random() < siegeAttributes.luck(this.rules, this.levels.luck) ? 4 : 3;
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
   this.clearAim();
   this.shots.length = 0;
   this.impacts.length = 0;
   this.beat = null;
   this.feedbackTimer = 0;
   return;
  }
  this.time += dt;
  this.hurt = Math.max(0, this.hurt - dt);
  if (this.flashes.length) this.flashes = this.flashes.filter(flash => (flash.age += dt) < .20);
  if (this.impacts.length) this.impacts = this.impacts.filter(impact => (impact.age += dt) < .26);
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
  if (this.shots.length) this.shots = this.shots.filter(shot => {
   shot.age += dt;
   if (shot.age < shot.duration) return true;
   this.impact(shot);
   return false;
  });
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
    this.clearAim();
    return;
   }
  }
  this.fireWhileAiming();
  if (!this.remaining && !this.enemies.length) this.clearWave();
 }
}
