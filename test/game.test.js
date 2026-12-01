import test from 'node:test';
import assert from 'node:assert/strict';
import { W, H, STEP, guns, config, cleanConfig, makeWorld, worldPoint, tick, bot } from '../public/game.js';

const controls = (w) => w.players.map((p) => ({ x: p.x, y: p.y, down: false, tap: false }));

test('every preset attaches to a solid sprite pixel', () => {
  for (const id of guns.keys())
    for (const preset of [0, 1, 2]) {
      const c = config(id, preset);
      assert.deepEqual(cleanConfig(c), c);
    }
});

test('fast pointer sweeps keep the whole rotated gun inside its half', () => {
  for (const id of guns.keys())
    for (const preset of [0, 1, 2]) {
      const w = makeWorld([config(id, preset), config(id, preset)]),
        inputs = controls(w);
      for (let frame = 0; frame < 140; frame++) {
        for (const i of inputs) {
          i.x = frame % 2 ? -30 : W + 60;
          i.y = frame % 3 ? H + 20 : -40;
        }
        tick(w, inputs);
        for (const p of w.players)
          for (const [x, y] of [
            [0, 0],
            [guns[id].width, 0],
            [0, guns[id].height],
            [guns[id].width, guns[id].height],
          ]) {
            const [px, py] = worldPoint(p, x, y);
            assert.ok(px >= (p.side * W) / 2 && px <= ((p.side + 1) * W) / 2 && py >= 0 && py <= H);
          }
      }
    }
});

test('pointer motion imparts angular momentum and rotation coasts after release', () => {
  const w = makeWorld([config(), config()]),
    i = controls(w);
  i[0].y += 75;
  tick(w, i);
  const angle = w.players[0].a;
  assert.ok(Math.abs(angle) > 0.001);
  tick(w, i);
  assert.notEqual(w.players[0].a, angle);
});

test('one trigger press creates the weapon pellet count and applies directional recoil', () => {
  for (const id of guns.keys()) {
    const velocities = [];
    for (const value of [0.05, 0.95]) {
      const w = makeWorld([config(id), config()]),
        i = controls(w);
      i[0].tap = true;
      tick(w, i, STEP, () => value);
      assert.equal(w.bullets.length, guns[id].pellets);
      velocities.push(w.players[0].omega);
      i[0].down = true;
      tick(w, i);
      assert.equal(w.players[0].shots, 1);
    }
    assert.notEqual(...velocities);
  }
});

test('shots from both sides hit the opposing silhouette and stop on zero HP', () => {
  for (const side of [0, 1]) {
    const w = makeWorld([config(), config()]),
      input = controls(w);
    // Align identical, mirrored barrels and neutralize angular impulse between test shots.
    for (let n = 0; n < 5; n++) {
      w.players[side].a = side ? Math.PI : 0;
      w.players[side].omega = 0;
      input[side].tap = true;
      for (let t = 0; t < 100; t++) tick(w, input);
      assert.equal(w.players[1 - side].hp, 100 - (n + 1) * 20);
    }
    assert.equal(w.winner, side);
    assert.equal(w.players[side].hp, 100);
    const snapshot = JSON.stringify(w);
    tick(w, input);
    assert.equal(JSON.stringify(w), snapshot);
  }
});

test('sniper rounds travel twice as fast as other projectiles and hit from either side', () => {
  const sniper = guns.findIndex((gun) => gun.code === 'SNIPER');
  assert.ok(sniper >= 0);
  for (const side of [0, 1]) {
    for (const id of guns.keys()) {
      const w = makeWorld([config(id), config(id)]);
      const input = controls(w);
      input[side].tap = true;
      tick(w, input, STEP, () => 0.5);
      assert.equal(w.bullets.length, guns[id].pellets);
      for (const round of w.bullets)
        assert.ok(Math.abs(Math.hypot(round.vx, round.vy) - (id === sniper ? 1750 : 875)) < 1e-8);
      if (id !== sniper) continue;
      for (let n = 0; w.bullets.length && n < 60; n++) tick(w, input);
      assert.equal(w.players[1 - side].hp, 100 - guns[id].damage);
      assert.equal(w.bullets.length, 0);
    }
  }
});

test('shots through empty space inside the sprite bounds do not cause damage', () => {
  const w = makeWorld([config(0), config(0)]),
    target = w.players[1],
    controlsNow = controls(w);
  const [x, y] = worldPoint(target, 24, 13);
  w.bullets.push({ side: 0, id: 1, x, y, vx: 1, vy: 0, damage: 99 });
  tick(w, controlsNow);
  assert.equal(target.hp, 100);
  assert.equal(w.bullets.length, 1);
});

test('the expanded battlefield accepts movement and projectiles below the lobby height', () => {
  const height = 900;
  const w = makeWorld([config(), config()], height);
  const input = controls(w);
  input[0].y = height - 60;
  input[1].y = height + 100;
  w.bullets.push({ id: 1, side: 0, x: W / 2, y: height - 30, vx: 100, vy: 0, damage: 20 });
  tick(w, input);
  assert.equal(w.players[0].y, height - 60);
  assert.ok(w.players[1].y <= height && w.players[1].y > H);
  assert.equal(w.bullets.length, 1);
});

test('all magazines deplete once per shot, then resume from the saved progress after each half-second stop', () => {
  for (const id of guns.keys()) {
    const g = guns[id];
    const w = makeWorld([config(id), config(id)]);
    const inputs = controls(w);
    const p = w.players[1],
      i = inputs[1];
    w.players[0].hp = 10000;
    i.motion = 0;
    i.down = true;
    const step = (n = 1) => {
      for (let k = 0; k < n; k++) tick(w, inputs, STEP, () => 0.61);
    };
    for (let k = 0; k < 1000 && p.ammo > 0; k++) step();
    assert.equal(p.ammo, 0);
    assert.equal(p.shots, g.magazine);
    assert.equal(w.nextId, g.magazine * g.pellets);
    step(59);
    assert.equal(p.reloadElapsed, 0);
    step(31);
    assert.ok(Math.abs(p.reloadElapsed - 0.25) < 1e-8);
    const saved = p.reloadElapsed;
    // These motion packets represent a mouse still moving at the edge while its clamped target is constant.
    for (let k = 0; k < 140; k++) {
      i.motion++;
      step();
    }
    step(59);
    assert.equal(p.reloadElapsed, saved);
    assert.equal(p.shots, g.magazine);
    i.x -= 3;
    step();
    step(60);
    assert.ok(Math.abs(p.reloadElapsed - saved) < 1e-8);
    i.down = false;
    step(Math.round((g.reloadSeconds - saved) / STEP) - 1);
    assert.equal(p.ammo, 0);
    step();
    assert.equal(p.ammo, g.magazine);
    i.down = true;
    step();
    assert.equal(p.ammo, g.magazine - 1);
    assert.equal(p.shots, g.magazine + 1);
    assert.equal(makeWorld([config(id), config(id)]).players[1].ammo, g.magazine);
  }
});

test('the training opponent stops its pointer and completes an empty reload', () => {
  const w = makeWorld([config(), config(2)]);
  const inputs = controls(w),
    p = w.players[1];
  p.ammo = 1;
  inputs[1].tap = true;
  tick(w, inputs);
  const { x, y } = inputs[1];
  for (let k = 0; k < 280; k++) {
    bot(w, inputs[1], STEP);
    tick(w, inputs);
    if (p.ammo > 0) break;
    assert.equal(inputs[1].x, x);
    assert.equal(inputs[1].y, y);
  }
  assert.equal(p.ammo, guns[2].magazine);
});
