import { miniature } from './pixels.mjs';
import { siegeField } from './siege.mjs';

const sprites = {
 mite: {
  palette: ['#14241d','#48724a','#7f9657','#bcbd76','#ffd58a'],
  rows: [
   '..1...1..', '..13.31..', '...111...', '.1122211.', '122323221',
   '123444321', '112525211', '121222121', '.11.1.11.'
  ]
 },
 thorn: {
  palette: ['#192620','#4b6636','#779055','#b0aa66','#f5cd73'],
  rows: [
   '....1....', '.1.131.1.', '.1313131.', '..13431..', '.1234321.',
   '112353211', '122525221', '.1223221.', '..12321..', '..12.21..', '.11...11.'
  ]
 },
 golem: {
  palette: ['#231e18','#5c4635','#8a7355','#b2a171','#f2bf75'],
  rows: [
   '...11111...', '..1344431..', '.123333321.', '.123535321.', '11123332111',
   '12312121321', '12322322321', '12133333121', '.112232211.', '..1223221..',
   '..121.121..', '.1121.1211.'
  ]
 },
 ancient: {
  palette: ['#271c28','#554257','#827080','#b5969c','#ffbe80'],
  rows: [
   '..1...1...1..', '..13.131.31..', '.12341414321.', '.12234343221.',
   '..122343221..', '.11253435211.', '1231234321321', '1341234321431',
   '1321234321231', '1212234322121', '.11223432211.', '..123333321..',
   '..1221.1221..', '.1121...1211.'
  ]
 }
};

const growth = ['#122820','#275a4d','#48866a','#80b78b','#e4df95'];
const ring = Math.PI * 2;
const enemyBitmaps = new Map();

export function siegeViewport(width, height) {
 const sideHud = width >= height * 1.6 && height < 350;
 const availableHeight = sideHud ? Math.max(1, height - 12) : Math.max(height - 104, height * .70);
 const scale = Math.min(width / siegeField.width, availableHeight / siegeField.height);
 return { x: width / 2, y: height / 2 + (sideHud ? 0 : 11), scale };
}

function ellipse(c, x, y, radiusX, radiusY, fill, stroke, weight = 1) {
 c.beginPath();
 c.ellipse(x, y, radiusX, radiusY, 0, 0, ring);
 if (fill) {
  c.fillStyle = fill;
  c.fill();
 }
 if (stroke) {
  c.strokeStyle = stroke;
  c.lineWidth = weight;
  c.stroke();
 }
}

function edgeStone(c, x, y, i) {
 c.fillStyle = '#111d18a8';
 c.fillRect(x - 7, y - 3, 14, 8);
 c.fillStyle = i % 4 === 0 ? '#5d6e5c' : '#354f45';
 c.fillRect(x - 6, y - 6, 12, 8);
 c.fillStyle = i % 4 === 0 ? '#9aaf83' : '#698477';
 c.fillRect(x - 4, y - 7, 8, 2);
 if (i % 4 === 0) {
  c.fillStyle = '#85d8b2';
  c.fillRect(x - 2, y - 4, 4, 2);
  c.fillRect(x, y - 2, 1, 3);
 }
}

function drawArena(c, siege) {
 ellipse(c, 0, 1, 196, 176, '#0f231fd1', '#101c18', 4);
 ellipse(c, 0, 0, 188, 168, '#33534759', '#65806a', 1);
 ellipse(c, 0, 0, 180, 160, null, '#6d977452');
 ellipse(c, 0, 0, 122, 108, null, '#9dbe8a29');
 ellipse(c, 0, 0, 72, 63, null, '#9dbe8a36');
 for (let i = 0; i < 32; i++) {
  const angle = ring * i / 32;
  edgeStone(c, Math.round(Math.cos(angle) * 190), Math.round(Math.sin(angle) * 169), i);
 }
 for (let i = 0; i < 36; i++) {
  const angle = i * 2.4, radius = 30 + i * 4.1;
  const x = Math.round(Math.cos(angle) * radius);
  const y = Math.round(Math.sin(angle) * radius * .85);
  c.fillStyle = i % 3 ? '#9ab18633' : '#bdd1a54d';
  c.fillRect(x, y, i % 3 ? 3 : 6, 1);
 }
 if (siege.hurt) ellipse(c, 0, 1, 47, 42, `rgba(202,85,54,${siege.hurt * .7})`);
}

function enemyBitmap(enemy) {
 const key = enemy.id + ':' + Number(enemy.variant) + ':' + Number(enemy.flash > 0);
 const cached = enemyBitmaps.get(key);
 if (cached) return cached;
 const sprite = sprites[enemy.id];
 const colors = enemy.variant ? growth : sprite.palette;
 const bitmap = document.createElement('canvas');
 bitmap.width = sprite.rows[0].length;
 bitmap.height = sprite.rows.length;
 const c = bitmap.getContext('2d');
 for (let row = 0; row < sprite.rows.length; row++) {
  for (let col = 0; col < sprite.rows[row].length; col++) {
   const pixel = sprite.rows[row][col];
   if (pixel === '.') continue;
   c.fillStyle = enemy.flash && pixel !== '1' ? '#fff1be' : colors[Number(pixel) - 1];
   c.fillRect(col, row, 1, 1);
  }
 }
 enemyBitmaps.set(key, bitmap);
 return bitmap;
}

function drawEnemy(c, enemy, time, alpha) {
 const bitmap = enemyBitmap(enemy);
 const width = enemy.radius * 2;
 const x = (enemy.previousX ?? enemy.x) + (enemy.x - (enemy.previousX ?? enemy.x)) * alpha;
 const y = (enemy.previousY ?? enemy.y) + (enemy.y - (enemy.previousY ?? enemy.y)) * alpha;
 const bob = Math.sin(time * enemy.speed / 3 + enemy.maxHealth) * 1.4;
 const height = bitmap.height * width / bitmap.width;
 const left = Math.round(x - enemy.radius), top = Math.round(y - height * .8 + bob);
 ellipse(c, x, y + 3, enemy.radius * .95, enemy.radius * .32, '#0b1714ac');
 if (enemy.frost) ellipse(c, x, y + 2, enemy.radius + 3, enemy.radius * .45, '#79e2fd35', '#8ee2eea0');
 c.drawImage(bitmap, left, top, width, Math.round(height));
 if (enemy.health < enemy.maxHealth || enemy.id === 'ancient') {
  const bar = enemy.radius * 1.65;
  c.fillStyle = '#0a1512';
  c.fillRect(x - bar / 2 - 1, top - 7, bar + 2, 4);
  c.fillStyle = enemy.id === 'ancient' ? '#efb269' : '#df866c';
  c.fillRect(x - bar / 2, top - 6, bar * enemy.health / enemy.maxHealth, 2);
 }
}

function drawAim(c, siege) {
 if (!siege.aimPoint) return;
 const { x, y } = siege.aimPoint, radius = siege.rules.blastRadius;
 const ready = siege.attackTimer === 0;
 ellipse(c, x, y, radius, radius, '#d6a75716', '#0a1714c4', 3.5);
 ellipse(c, x, y, radius, radius, null, ready ? '#f5cb80' : '#c8b6857a', 1.4);
 c.strokeStyle = '#ffdb91';
 c.lineWidth = 1.5;
 c.beginPath();
 c.moveTo(x - 6, y);c.lineTo(x + 6, y);
 c.moveTo(x, y - 6);c.lineTo(x, y + 6);
 c.stroke();
 if (ready) return;
 c.beginPath();
 c.arc(x, y, radius + 3, -Math.PI / 2, -Math.PI / 2 + ring * (1 - siege.attackTimer / siege.attackDelay));
 c.stroke();
}

function drawShots(c, siege) {
 for (const { x, y, age, duration } of siege.shots) {
  const progress = age / duration;
  const lift = Math.sin(Math.PI * progress) * 18;
  const px = x * progress, py = y * progress - (1 - progress) * 12 - lift;
  ellipse(c, px, py, 5, 5, '#d08b4080');
  c.fillStyle = '#ffe3a2';
  c.fillRect(Math.round(px) - 2, Math.round(py) - 2, 5, 5);
 }
 for (const { x, y, age } of siege.impacts) {
  const progress = age / .26;
  const radius = siege.rules.blastRadius;
  c.globalAlpha = 1 - progress;
  ellipse(c, x, y, radius * (.42 + .58 * progress), radius * (.42 + .58 * progress), '#f9c2784a', '#f7cb81', 1.8);
  for (let i = 0; i < 7; i++) {
   const angle = ring * i / 7 + .25, travel = radius * (.32 + .75 * progress);
   c.fillStyle = i % 2 ? '#f5b761' : '#ffebbd';
   c.fillRect(Math.round(x + Math.cos(angle) * travel), Math.round(y + Math.sin(angle) * travel), 2, 2);
  }
 }
 c.globalAlpha = 1;
}

function drawBeat(c, siege) {
 if (!siege.beat) return;
 const { x, y, until } = siege.beat;
 const aligned = Math.abs(until) <= siege.rules.beatWindow;
 const radius = 15 + Math.max(0, until) * 22;
 const color = aligned ? '#ffe3a2' : '#addec9';
 ellipse(c, x, y, 16, 16, '#10231ddd', color, 1.6);
 ellipse(c, x, y, radius, radius, null, color, aligned ? 2 : 1);
 c.fillStyle = color;
 c.fillRect(Math.round(x) - 3, Math.round(y) - 1, 7, 3);
 c.fillRect(Math.round(x) - 1, Math.round(y) - 3, 3, 7);
}

export function drawSiege(c, siege, profile, view, pixelRatio, alpha) {
 c.reset();
 c.setTransform(view.scale * pixelRatio, 0, 0, view.scale * pixelRatio, view.x * pixelRatio, view.y * pixelRatio);
 c.imageSmoothingEnabled = false;
 drawArena(c, siege);
 drawAim(c, siege);
 const enemies = [...siege.enemies].sort((a, b) => a.y - b.y);
 for (const enemy of enemies) if (enemy.y < 0) drawEnemy(c, enemy, siege.time, alpha);
 ellipse(c, 0, 5, 26, 13, '#11231c', '#5a8171', 1.4);
 ellipse(c, 0, 0, 24, 11, '#33493c', '#cac08d', 1.5);
 ellipse(c, 0, 0, 19, 7, '#45645a', '#79c4a4');
 miniature(c, 0, 2, 28, profile.character, Math.floor(siege.time * 2),
  profile.hands, profile.boots, 'idle', profile.equipment, siege.facingLeft);
 for (const enemy of enemies) if (enemy.y >= 0) drawEnemy(c, enemy, siege.time, alpha);
 drawShots(c, siege);
 for (const flash of siege.flashes) {
  c.globalAlpha = 1 - flash.age / .20;
  c.strokeStyle = flash.beat ? '#ffe0a6' : '#a3eaf3';
  c.lineWidth = flash.beat ? 4 : 1.5;
  c.beginPath();
  c.moveTo(flash.x, flash.y);
  c.lineTo((flash.x + flash.toX) / 2 + 4, (flash.y + flash.toY) / 2 - 3);
  c.lineTo(flash.toX, flash.toY);
  c.stroke();
  c.fillStyle = c.strokeStyle;
  c.fillRect(Math.round(flash.toX) - 2, Math.round(flash.toY) - 2, 5, 5);
 }
 c.globalAlpha = 1;
 drawBeat(c, siege);
}
