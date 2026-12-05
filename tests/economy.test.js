import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/economy.js';

const toolFor = type => E.TOOLS.findIndex(t => t.id === E.TYPE_TOOL[type]);

test('new game starts with a little cheer and nothing decorated', () => {
  const s = E.newState();
  assert.equal(s.cheer, E.START_CHEER);
  assert.equal(E.frontier(s), 0);
  assert.equal(E.worldProgress(s), 0);
  assert.equal(E.cheerPerSec(s), 0);
  assert.ok(s.cheer >= E.slotCost(s, 0), 'can afford the first spot');
});

test('decorating costs cheer, needs the right tool, and earns cheer per second', () => {
  const s = E.newState();
  s.tool = toolFor('tree');
  assert.deepEqual(E.hang(s, 0, 0, 'lights'), { ok: false, why: 'tool' });
  s.tool = toolFor('lights');
  const before = s.cheer;
  const r = E.hang(s, 0, 0, 'lights');
  assert.ok(r.ok);
  assert.equal(s.cheer, before - r.cost);
  assert.ok(E.cheerPerSec(s) > 0);
  assert.equal(E.hang(s, 0, 0, 'lights').why, 'done');
  s.cheer = 0;
  assert.equal(E.hang(s, 0, 1, 'lights').why, 'cheer');
  E.tick(s, 10);
  assert.ok(s.cheer > 0);
});

test('later areas stay locked until earlier ones are fully decorated', () => {
  const s = E.newState();
  s.cheer = 1e12;
  assert.equal(E.hang(s, 1, 0).why, 'locked');
  for (let i = 0; i < E.AREAS[0].slots; i++) assert.ok(E.hang(s, 0, i).ok);
  assert.equal(E.frontier(s), 1);
  assert.ok(E.hang(s, 1, 0).ok);
});

test('greeting gives a burst of cheer that scales with income', () => {
  const s = E.newState();
  const c0 = s.cheer;
  assert.equal(E.greet(s), E.GREET_MIN);
  assert.equal(s.cheer, c0 + E.GREET_MIN);
  s.filled[2].fill(true);
  assert.equal(E.greetValue(s), E.cheerPerSec(s) * E.GREET_SECONDS);
  s.upgrades.carols = 1;
  assert.equal(E.greetValue(s), 28 * E.AREAS[2].cps * 1.5 * E.GREET_SECONDS);
});

test('vehicles are one-time purchases you can switch between', () => {
  const s = E.newState();
  s.cheer = 1e9;
  assert.equal(E.buy(s, 'bike'), false, 'bike unlocks in the neighborhood');
  s.filled[0].fill(true); s.filled[1].fill(true);
  assert.ok(E.buy(s, 'bike'));
  assert.equal(s.vehicle, 'bike');
  assert.equal(E.buy(s, 'bike'), false, 'cannot buy twice');
  for (let i = 0; i < 10; i++) E.buy(s, 'carols');
  assert.equal(s.upgrades.carols, E.upgradeMax('carols'), 'boosts have a level cap');
  assert.equal(E.nextVehicle(s), 'foot');
  assert.equal(E.nextVehicle(s), 'bike');
  assert.equal(E.ride(s, 'reindeer'), false);
  assert.ok(E.vehicleSpeed('bike') > E.vehicleSpeed('foot'));
});

test('every spot type maps to a hotbar tool', () => {
  for (const [type, tool] of Object.entries(E.TYPE_TOOL)) assert.ok(E.TOOLS.some(t => t.id === tool), type);
});

test('save round-trips and tolerates junk', () => {
  const s = E.newState();
  s.cheer = 42; s.filled[0][2] = true; s.upgrades.carols = 3; s.vehicle = 'reindeer';
  const back = E.deserialize(E.serialize(s));
  assert.equal(back.cheer, 42);
  assert.equal(back.filled[0][2], true);
  assert.equal(back.upgrades.carols, 3);
  assert.equal(back.vehicle, 'foot', 'cannot ride what you do not own');
  assert.equal(E.deserialize('not json').cheer, E.START_CHEER);
  assert.equal(E.deserialize('{"v":1}').cheer, E.START_CHEER);
});

test('game is finishable by hand in a sane amount of time', () => {
  // Bot: decorates a spot when it can afford it (one every 4s at most, to
  // stand in for walking and aiming), greets someone every 12s once out of
  // the bedroom, and buys the cheapest upgrade when it costs under 5 spots.
  const s = E.newState(0);
  const dt = 0.5;
  let t = 0, last = 0, hangAt = 0, greetAt = 0;
  const marks = [];
  while (!E.isFinished(s) && t < 12 * 3600) {
    E.tick(s, dt);
    const ai = E.frontier(s);
    if (ai >= 1 && t >= greetAt) { E.greet(s); greetAt = t + 12; }
    const opts = E.UPGRADES.filter(u => E.upgradeUnlocked(s, u.id) && !E.upgradeMaxed(s, u.id))
      .sort((a, b) => E.upgradeCost(s, a.id) - E.upgradeCost(s, b.id));
    if (opts[0] && E.upgradeCost(s, opts[0].id) < E.slotCost(s, ai) * 5) E.buy(s, opts[0].id);
    if (t >= hangAt) {
      const si = s.filled[ai].indexOf(false);
      if (si >= 0 && E.hang(s, ai, si).ok) hangAt = t + 4;
    }
    const f = E.frontier(s);
    if (f !== last) { marks.push([E.AREAS[last].id, +(t / 60).toFixed(1)]); last = f; }
    t += dt;
  }
  if (process.env.PACING) console.log('area complete at minute:', marks, 'finished at', +(t / 60).toFixed(1));
  assert.ok(E.isFinished(s), `not finished after ${Math.round(t / 60)} minutes`);
  assert.ok(t > 30 * 60, 'should not be trivially short');
  assert.ok(t < 150 * 60, 'should not drag on for hours');
});

test('fmt', () => {
  assert.equal(E.fmt(5), '5');
  assert.equal(E.fmt(2.5), '2.5');
  assert.equal(E.fmt(1234), '1.23K');
  assert.equal(E.fmt(12_345_678), '12.3M');
});
