import test from 'node:test';
import assert from 'node:assert/strict';
import { fieldView, drawProjectile } from '../public/arena.js';
import { W } from '../public/game.js';

test('both landscape and portrait peers can see and target all four world corners', () => {
  for (const [width, height] of [
    [1440, 900],
    [630, 800],
    [920, 300],
  ]) {
    const worldHeight = 700;
    const { scale, left, top } = fieldView(width, height, worldHeight);
    for (const [x, y] of [
      [0, 0],
      [W, 0],
      [0, worldHeight],
      [W, worldHeight],
    ]) {
      const sx = left + x * scale,
        sy = top + y * scale;
      assert.ok(sx >= -1e-9 && sx <= width + 1e-9 && sy >= -1e-9 && sy <= height + 1e-9);
      assert.ok(Math.abs((sx - left) / scale - x) < 1e-9);
      assert.ok(Math.abs((sy - top) / scale - y) < 1e-9);
    }
  }
});

test('incoming shots have a distinct palette and larger silhouette from either seat', () => {
  function trace(shooter, viewer) {
    const shapes = [];
    const ctx = {
      save() {},
      restore() {},
      translate() {},
      rotate() {},
      fillRect(x, y, w, h) {
        shapes.push([this.fillStyle, x, y, w, h]);
      },
    };
    drawProjectile(ctx, { x: 0, y: 0, vx: shooter ? -1 : 1, vy: 0, side: shooter }, viewer);
    return shapes;
  }
  const own = trace(0, 0),
    enemy = trace(1, 0);
  assert.deepEqual(own, trace(1, 1));
  assert.deepEqual(enemy, trace(0, 1));
  assert.ok(enemy.every(([color]) => !own.some(([other]) => color === other)));
  assert.ok(Math.max(...enemy.map((s) => s[4])) >= 2 * Math.max(...own.map((s) => s[4])));
  assert.ok(Math.min(...enemy.map((s) => s[1])) < 2 * Math.min(...own.map((s) => s[1])));
});
