import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/economy.js';

const toolFor = type => E.TOOLS.findIndex(t => t.id === E.TYPE_TOOL[type]);

// What kinds of spot each area has (mirrors src/world.js).
const SPOTS = [
  { lights: 1, tree: 1, stocking: 1, wreath: 1, garland: 1, ornament: 1 },
  { tree: 1, garland: 2, stocking: 3, wreath: 1, lights: 4, candle: 2, mistletoe: 1 },
  { eaves: 7, wreath: 7, candle: 7, snowman: 4, tree: 3 },
  { tree: 1, shop: 16, wreath: 28, star: 3 },
  { tower: 24, star: 24 },
  { village: 40 },
  { beacon: 60 },
].map(o => Object.entries(o).flatMap(([t, n]) => Array(n).fill(t)));

const finishArea = (s, ai) => SPOTS[ai].forEach((t, si) => E.hang(s, ai, si, t, false));

test('spot fixture matches the area sizes', () => {
  SPOTS.forEach((list, i) => assert.equal(list.length, E.AREAS[i].slots, E.AREAS[i].id));
});

test('decorating is free and pays cheer straight away', () => {
  const s = E.newState();
  assert.equal(s.cheer, 0);
  s.tool = toolFor('tree');
  assert.deepEqual(E.hang(s, 0, 0, 'lights'), { ok: false, why: 'tool' });
  s.tool = toolFor('lights');
  const r = E.hang(s, 0, 0, 'lights');
  assert.ok(r.ok);
  assert.equal(r.gain, E.AREAS[0].pay);
  assert.equal(s.cheer, E.AREAS[0].pay);
  assert.equal(s.hung, 1);
  assert.equal(E.hang(s, 0, 0, 'lights').why, 'done');
  s.cheer = 0;
  assert.ok(E.hang(s, 0, 1, 'tree', false).ok, 'no cheer needed');
  assert.ok(E.cheerPerSec(s) > 0, 'decorations keep glowing');
});

test('finishing an area pays a bonus and opens the next one', () => {
  const s = E.newState();
  assert.equal(E.hang(s, 1, 0).why, 'locked');
  let last;
  SPOTS[0].forEach((t, si) => { last = E.hang(s, 0, si, t, false); });
  assert.ok(last.areaDone);
  assert.equal(last.bonus, E.AREAS[0].pay * E.AREA_BONUS);
  assert.equal(E.frontier(s), 1);
  assert.ok(E.hang(s, 1, 0, 'tree', false).ok);
});

test('some spots need gear you buy with cheer', () => {
  const s = E.newState();
  finishArea(s, 0); finishArea(s, 1);
  const r = E.hang(s, 2, 0, 'eaves', false);
  assert.deepEqual(r, { ok: false, why: 'gear', gear: 'ladder' });
  s.cheer = E.upgradeCost(s, 'ladder') - 1;
  assert.equal(E.buy(s, 'ladder'), false);
  s.cheer += 1;
  assert.ok(E.buy(s, 'ladder'));
  assert.equal(s.cheer, 0);
  assert.ok(E.hang(s, 2, 0, 'eaves', false).ok);
  assert.equal(E.buy(s, 'ladder'), false, 'gear is a one-time buy');
  for (const t of Object.keys(E.TYPE_GEAR)) assert.ok(E.UPGRADES.some(u => u.id === E.TYPE_GEAR[t]), t);
});

test('boosts multiply everything, cap out, and the belt adds extra hangs', () => {
  const s = E.newState();
  s.upgrades.shovel = s.upgrades.ladder = 1;
  finishArea(s, 0); finishArea(s, 1); finishArea(s, 2);
  assert.equal(E.frontier(s), 3);
  s.cheer = 1e12;
  const pay = E.hangValue(s, 3);
  assert.ok(E.buy(s, 'carols'));
  assert.equal(E.hangValue(s, 3), pay * 1.5);
  for (let i = 0; i < 10; i++) E.buy(s, 'carols');
  assert.equal(s.upgrades.carols, E.upgradeMax('carols'));
  assert.equal(E.beltExtras(s), 0);
  E.buy(s, 'belt');
  assert.equal(E.beltExtras(s), 1);
});

test('badges add a little cheer each', () => {
  const s = E.newState();
  const m = E.cheerMult(s);
  E.hang(s, 0, 0, 'lights', false);
  const got = E.checkBadges(s);
  assert.deepEqual(got.map(b => b.id), ['first']);
  assert.equal(E.cheerMult(s), m * (1 + E.BADGE_BONUS));
  assert.deepEqual(E.checkBadges(s), [], 'only awarded once');
});

test('shooting stars give a frenzy or a lucky burst', () => {
  const s = E.newState();
  finishArea(s, 0);
  const m = E.cheerMult(s);
  assert.equal(E.catchStar(s, 0.1).kind, 'frenzy');
  assert.equal(E.cheerMult(s), m * E.FRENZY.mult);
  E.tick(s, E.FRENZY.seconds + 5);
  assert.equal(s.buff, 0);
  assert.equal(E.cheerMult(s), m);
  const c = s.cheer, r = E.catchStar(s, 0.9);
  assert.equal(r.kind, 'lucky');
  assert.ok(r.amount > 0);
  assert.equal(s.cheer, c + r.amount);
  assert.equal(s.stars, 2);
});

test('greeting gives a burst of cheer that scales with income', () => {
  const s = E.newState();
  assert.equal(E.greet(s), E.GREET_MIN);
  s.filled[2].fill(true);
  assert.equal(E.greetValue(s), E.cheerPerSec(s) * E.GREET_SECONDS);
});

test('vehicles are one-time purchases you can switch between', () => {
  const s = E.newState();
  s.cheer = 1e12;
  assert.equal(E.buy(s, 'bike'), false, 'bike unlocks in the neighborhood');
  finishArea(s, 0); finishArea(s, 1);
  assert.ok(E.buy(s, 'bike'));
  assert.equal(s.vehicle, 'bike');
  assert.equal(E.buy(s, 'bike'), false, 'cannot buy twice');
  assert.equal(E.nextVehicle(s), 'foot');
  assert.equal(E.nextVehicle(s), 'bike');
  assert.equal(E.ride(s, 'reindeer'), false);
  assert.ok(E.vehicleSpeed('bike') > E.vehicleSpeed('foot'));
});

test('next Christmas resets the world and keeps growing Christmas Spirit', () => {
  const s = E.newState();
  s.totalCheer = 8e9;
  finishArea(s, 0);
  const n = E.nextChristmas(s);
  assert.equal(n.christmas, 2);
  assert.equal(n.spirit, E.spiritFor(8e9 + s.totalCheer - 8e9));
  assert.equal(E.filledCount(n, 0), 0);
  assert.ok(E.cheerMult(n) > E.cheerMult(E.newState()));
  assert.equal(E.nextChristmas(E.newState()).spirit, 1, 'always at least one');
});

test('every spot type maps to a hotbar tool', () => {
  for (const [type, tool] of Object.entries(E.TYPE_TOOL)) assert.ok(E.TOOLS.some(t => t.id === tool), type);
});

test('save round-trips, upgrades old saves and tolerates junk', () => {
  const s = E.newState();
  s.cheer = 42; s.filled[0][2] = true; s.upgrades.carols = 3; s.vehicle = 'reindeer'; s.badges = ['first', 'nope'];
  const back = E.deserialize(E.serialize(s));
  assert.equal(back.cheer, 42);
  assert.equal(back.filled[0][2], true);
  assert.equal(back.upgrades.carols, 3);
  assert.deepEqual(back.badges, ['first']);
  assert.equal(back.vehicle, 'foot', 'cannot ride what you do not own');
  const old = E.deserialize(JSON.stringify({ v: 2, cheer: 50, filled: [[true, true]], upgrades: { carols: 1, bike: 1 }, vehicle: 'bike' }));
  assert.equal(old.v, 3);
  assert.equal(old.hung, 2);
  assert.equal(old.vehicle, 'bike');
  assert.equal(E.deserialize('not json').cheer, E.START_CHEER);
  assert.equal(E.deserialize('{"v":1}').cheer, E.START_CHEER);
});

test('the game plays through by hand without waiting around', () => {
  // Bot: takes a few seconds per decoration for walking and aiming (less on a
  // ride), greets someone every 30 s, buys gear when it needs it and boosts
  // whenever it has cheer left over. Counts any time it has nothing to do.
  const T = [6, 7, 9, 8, 10, 15, 3];
  const s = E.newState(0);
  let t = 0, wait = 0, greetAt = 30; const waits = {};
  const marks = [];
  while (!E.isFinished(s) && t < 3 * 3600) {
    const ai = E.frontier(s);
    const left = SPOTS[ai].map((ty, si) => [ty, si]).filter(([, si]) => !s.filled[ai][si]);
    for (const g of new Set(left.map(([ty]) => E.missingGear(s, ty)).filter(Boolean))) E.buy(s, g);
    const reserve = [...new Set(left.map(([ty]) => E.missingGear(s, ty)).filter(Boolean))].reduce((n, g) => n + E.upgradeCost(s, g), 0);
    for (const u of E.UPGRADES) if (u.kind !== 'gear' && u.id !== 'reindeer' && E.upgradeUnlocked(s, u.id) && s.cheer - reserve >= E.upgradeCost(s, u.id)) E.buy(s, u.id);
    if (ai >= 1 && t >= greetAt) { E.greet(s); greetAt = t + 30; }
    const open = left.filter(([ty]) => !E.missingGear(s, ty));
    if (!open.length) { if (process.env.PACING) waits[E.AREAS[ai].id] = (waits[E.AREAS[ai].id] || 0) + 1; E.tick(s, 1); t += 1; wait += 1; continue; }
    const tool = E.TYPE_TOOL[open[0][0]];
    for (const [ty, si] of open.filter(([ty]) => E.TYPE_TOOL[ty] === tool).slice(0, 1 + E.beltExtras(s))) {
      if (E.hang(s, ai, si, ty, false).areaDone) marks.push([E.AREAS[ai].id, +(t / 60).toFixed(1)]);
    }
    E.checkBadges(s);
    const v = E.VEHICLES.filter(x => E.owns(s, x)).at(-1);
    const dt = ai >= 2 ? T[ai] * (0.6 + 0.4 * Math.sqrt(E.WALK_SPEED / E.vehicleSpeed(v))) : T[ai];
    E.tick(s, dt); t += dt;
  }
  if (process.env.PACING) console.log('area complete at minute:', marks, `finished at ${(t / 60).toFixed(1)}, waited ${(wait / 60).toFixed(1)} min, spirit for next Christmas ${E.spiritGain(s)}`, waits);
  assert.ok(E.isFinished(s), `not finished after ${Math.round(t / 60)} minutes`);
  assert.ok(wait < t * 0.05, `waited ${Math.round(wait)} s of ${Math.round(t)} s`);
  assert.ok(t > 8 * 60, 'should not be trivially short');
});

test('fmt', () => {
  assert.equal(E.fmt(5), '5');
  assert.equal(E.fmt(2.5), '2.5');
  assert.equal(E.fmt(1234), '1.23K');
  assert.equal(E.fmt(12_345_678), '12.3M');
});
