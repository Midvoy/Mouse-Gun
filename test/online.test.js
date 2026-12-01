import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { webcrypto } from 'node:crypto';
import { OnlineRoom, normalizeCode, createCode } from '../public/online-room.js';
import { makeWorld, config, validSnapshot } from '../public/game.js';
if (!globalThis.crypto) Object.defineProperty(globalThis, 'crypto', {value: webcrypto});

test('room codes round-trip when copied or typed, and reject incomplete codes', () => {
  for (let i = 0; i < 64; i++) {
    const code = createCode();
    assert.equal(code.length, 8);
    assert.equal(normalizeCode(code.toLowerCase().slice(0,4) + '-' + code.slice(4)), code);
  }
  for (const bad of ['', 'ABC123', 'OO11PPPP', 'HJ2345678', '<ABCDEF>']) assert.equal(normalizeCode(bad), '');
});

test('guest only accepts gameplay after admission and releases its connection on leave', () => {
  const calls = [];
  const handlers = {connected: () => calls.push('connected'), error: s => calls.push(s), message: m => calls.push(m.type)};
  const room = new OnlineRoom(false, handlers, 'K8MF3R7P');
  const c = Object.assign(new EventEmitter(), {close() {}, open: true});
  room.bind(c);
  c.emit('open');
  c.emit('data', '{"type":"kit"}');
  assert.deepEqual(calls, []);
  c.emit('data', 'accepted');
  c.emit('data', '{}');
  c.emit('data', 'bad json');
  c.emit('data', '{"type":"kit"}');
  assert.deepEqual(calls, ['connected', 'kit']);
  c.emit('close');
  assert.equal(room.connected, false);
  assert.equal(room.connection, null);
  room.close();
});

test('incomplete network snapshots cannot enter the renderer', () => {
  const w = makeWorld([config(), config(3)]);
  assert.equal(validSnapshot(w), true);
  assert.equal(validSnapshot({...w, players: []}), false);
  assert.equal(validSnapshot({...w, bullets: [null]}), false);
  w.players[1].gun = 10;
  assert.equal(validSnapshot(w), false);
});
