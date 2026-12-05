import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/economy.js';

test('new game starts in the room with nothing', () => {
  const s = E.newState();
  assert.equal(s.zone, 0);
  assert.equal(E.frontierZone(s), 0);
  assert.equal(E.worldProgress(s), 0);
  assert.equal(E.craftPerClick(s), 1);
});

test('hanging needs enough decorations and pays a cheer bonus', () => {
  const s = E.newState();
  assert.equal(E.hang(s, 0, 0), null);
  while (s.decorations < E.slotCost(s, 0)) E.craft(s);
  const r = E.hang(s, 0, 0);
  assert.ok(r);
  assert.equal(s.decorations, 0);
  assert.ok(s.cheer > 0);
  assert.equal(E.hang(s, 0, 0), null, 'cannot hang the same slot twice');
});

test('later zones stay locked until earlier ones are fully decorated', () => {
  const s = E.newState();
  s.decorations = 1e9;
  assert.equal(E.hang(s, 1, 0), null);
  for (let i = 0; i < E.ZONES[0].slots; i++) assert.ok(E.hang(s, 0, i));
  assert.equal(E.frontierZone(s), 1);
  assert.ok(E.hang(s, 1, 0));
});

test('upgrades cost cheer, scale up, and respect unlocks', () => {
  const s = E.newState();
  s.cheer = 1e6;
  assert.equal(E.buy(s, 'crew'), false, 'crew unlocks in the house');
  const c0 = E.upgradeCost(s, 'scissors');
  assert.ok(E.buy(s, 'scissors'));
  assert.ok(E.upgradeCost(s, 'scissors') > c0);
  assert.equal(E.craftPerClick(s), 2);
});

test('crew hangs on the frontier zone over time', () => {
  const s = E.newState();
  s.filled[0].fill(true);
  s.upgrades.crew = 1;
  s.decorations = 1e6;
  const hung = E.tick(s, E.CREW_BASE_INTERVAL * 3 + 0.1);
  assert.equal(hung.length, 3);
  assert.ok(hung.every(h => h.zi === 1));
});

test('save round-trips and tolerates junk', () => {
  const s = E.newState();
  s.decorations = 42; s.filled[0][2] = true; s.upgrades.elf = 3;
  const back = E.deserialize(E.serialize(s));
  assert.equal(back.decorations, 42);
  assert.equal(back.filled[0][2], true);
  assert.equal(back.upgrades.elf, 3);
  assert.equal(E.deserialize('not json').decorations, 0);
  assert.equal(E.deserialize('{"v":99}').decorations, 0);
});

test('game is finishable by a simple greedy bot in a sane amount of time', () => {
  // Bot: clicks 4x/sec, hangs whenever possible, buys cheapest unlocked upgrade.
  const s = E.newState(0);
  const dt = 0.25;
  let t = 0;
  const marks = [];
  let last = 0;
  while (!E.isFinished(s) && t < 12 * 3600) {
    E.craft(s);
    E.tick(s, dt);
    const zi = E.frontierZone(s);
    const si = s.filled[zi].indexOf(false);
    if (si >= 0) E.hang(s, zi, si);
    const f = E.frontierZone(s);
    if (f !== last) { marks.push([E.ZONES[last].id, +(t / 60).toFixed(1)]); last = f; }
    const opts = E.UPGRADES.filter(u => E.upgradeUnlocked(s, u.id)).sort((a, b) => E.upgradeCost(s, a.id) - E.upgradeCost(s, b.id));
    if (opts[0]) E.buy(s, opts[0].id);
    t += dt;
  }
  if (process.env.PACING) console.log('zone complete at minute:', marks);
  assert.ok(E.isFinished(s), `not finished after ${Math.round(t / 60)} minutes`);
  assert.ok(t > 20 * 60, 'should not be trivially short');
});

test('fmt', () => {
  assert.equal(E.fmt(5), '5');
  assert.equal(E.fmt(2.5), '2.5');
  assert.equal(E.fmt(1234), '1.23K');
  assert.equal(E.fmt(12_345_678), '12.3M');
});
