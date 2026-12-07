// Pure game economy: no DOM, no three.js. Everything tunable lives in the
// tables at the top of this file, so balancing is a one-file job.
//
// The loop (after Leaf Blower Revolution, Bee Swarm Simulator and the Roblox
// shoveling sims): decorating is free. Every decoration you hang pays Cheer
// straight away and keeps glowing for a little Cheer every second. Cheer buys
// equipment: gear that lets you reach new kinds of spots, rides, and boosts.

export const AREAS = [
  // pay: cheer for hanging one decoration here. cps: what each one makes per second afterwards.
  { id: 'room',         name: 'Your Room',        slots: 6,  pay: 2,         cps: 0.03,   reach: 4.5, goal: 'Decorate your room to open the door' },
  { id: 'house',        name: 'Your House',       slots: 14, pay: 5,         cps: 0.06,  reach: 6,   goal: 'Decorate the house to open the front door' },
  { id: 'neighborhood', name: 'The Neighborhood', slots: 28, pay: 22,        cps: 0.25,     reach: 18,  goal: 'Decorate the street to open the road to town' },
  { id: 'town',         name: 'The Town',         slots: 48, pay: 260,       cps: 0.8,    reach: 45,  goal: 'Decorate the town to open the road to the city' },
  { id: 'city',         name: 'The City',         slots: 48, pay: 3_600,     cps: 10,   reach: 220, goal: 'Decorate the city to open the highway' },
  { id: 'country',      name: 'The Country',      slots: 40, pay: 60_000,    cps: 150, reach: 170, goal: 'Light every village to open the lookout' },
  { id: 'world',        name: 'The Whole World',  slots: 60, pay: 1_000_000, cps: 2_500, reach: 600, goal: 'Light up the rest of the world from the lookout' },
];

// The hotbar. Every spot needs one of these.
export const TOOLS = [
  { id: 'lights',   name: 'Lights',    color: '#ffd166' },
  { id: 'greenery', name: 'Greenery',  color: '#5ad1a0' },
  { id: 'tree',     name: 'Tree',      color: '#7ee081' },
  { id: 'trim',     name: 'Trimmings', color: '#ff8a80' },
  { id: 'snowman',  name: 'Snowman',   color: '#bfe3ff' },
];
export const TYPE_TOOL = {
  lights: 'lights', eaves: 'lights', shop: 'lights', tower: 'lights', village: 'lights', beacon: 'lights',
  wreath: 'greenery', garland: 'greenery', mistletoe: 'greenery',
  tree: 'tree',
  stocking: 'trim', ornament: 'trim', candle: 'trim', star: 'trim',
  snowman: 'snowman',
};

// Some spots need a piece of equipment before you can decorate them.
export const TYPE_GEAR = {
  snowman: 'shovel', eaves: 'ladder', shop: 'ladder', tower: 'picker', village: 'cannon', beacon: 'reindeer',
};

// kind 'gear': one-time, lets you decorate new kinds of spot (see TYPE_GEAR).
// kind 'vehicle': one-time, ride at `speed` m/s. The reindeer sleigh is also gear.
// kind 'mult': each level multiplies all cheer by `amount`.
// kind 'belt': each level hangs `amount` extra matching decorations nearby with every click.
export const UPGRADES = [
  { id: 'shovel',   name: 'Snow Shovel',      kind: 'gear',    base: 200,           unlock: 2, desc: 'Pile up snow for snowmen' },
  { id: 'ladder',   name: 'Ladder',           kind: 'gear',    base: 900,           unlock: 2, desc: 'Reach rooflines to string lights all the way round' },
  { id: 'carols',   name: 'Carol Singers',    kind: 'mult',    amount: 1.5, base: 30, growth: 9, max: 3, unlock: 1, desc: 'x1.5 cheer from everything' },
  { id: 'bike',     name: 'Bicycle',          kind: 'vehicle', speed: 10,  base: 150,         unlock: 2, desc: 'Get around the neighborhood faster' },
  { id: 'belt',     name: 'Decorating Belt',  kind: 'belt',    amount: 1,   base: 2_500, growth: 10, max: 3, unlock: 3, desc: 'Every click also hangs one more of the same kind nearby' },
  { id: 'sled',     name: 'Sleigh',           kind: 'vehicle', speed: 17,  base: 4_000,       unlock: 3, desc: 'A kick-sleigh that flies over the snow' },
  { id: 'cocoa',    name: 'Hot Cocoa Stand',  kind: 'mult',    amount: 2,   base: 8_000, growth: 25, max: 2, unlock: 3, desc: 'x2 cheer from everything' },
  { id: 'picker',   name: 'Cherry Picker',    kind: 'gear',    base: 350_000,     unlock: 4, desc: 'A bucket lift for lighting skyscrapers top to bottom' },
  { id: 'cannon',   name: 'Light Cannon',     kind: 'gear',    base: 1_500_000,   unlock: 5, desc: 'Fires strings of lights clear across the valley' },
  { id: 'reindeer', name: 'Reindeer Sleigh',  kind: 'vehicle', speed: 30,  base: 45_000_000,  unlock: 5, desc: 'Flies. The only way to reach the globe' },
];
export const VEHICLES = ['foot', ...UPGRADES.filter(u => u.kind === 'vehicle').map(u => u.id)];
export const WALK_SPEED = 4.2;

export const START_CHEER = 0;
export const AREA_BONUS = 10;           // finishing an area pays this many decorations' worth
export const GREET_SECONDS = 8;         // a greeting is worth this many seconds of your cheer/sec…
export const GREET_MIN = 3;             // …but never less than this
export const GREET_COOLDOWN = 25;       // seconds before the same person can be greeted again
export const OFFLINE_CAP_SECONDS = 2 * 3600;

// Shooting stars (Cookie Clicker's golden cookies): catch one for a lucky burst or a frenzy.
export const STAR_EVERY = [50, 110];    // seconds between stars, random in this range
export const STAR_LIFETIME = 14;        // seconds a star hangs around before fading
export const FRENZY = { mult: 7, seconds: 30 };
export const LUCKY_SECONDS = 90;        // a lucky star is worth this many seconds of cheer/sec…
export const LUCKY_HANGS = 15;          // …or this many decorations in your newest area, whichever is more

// Merit badges (Cookie Clicker's milk): each one adds BADGE_BONUS to all cheer.
export const BADGE_BONUS = 0.04;
const doneArea = i => s => areaComplete(s, i);
export const BADGES = [
  { id: 'first',  name: 'First Light',       desc: 'Hang your first decoration', test: s => s.hung >= 1 },
  ...AREAS.map((a, i) => ({ id: `area-${a.id}`, name: ['Cosy Corner', 'Home for the Holidays', 'Street Smart', 'Town Crier', 'City Lights', 'Country Mile', 'Whole Wide World'][i], desc: `Decorate all of ${a.name.replace(/^The /, 'the ')}`, test: doneArea(i) })),
  { id: 'hang50',  name: 'Busy Hands',       desc: 'Hang 50 decorations',  test: s => s.hung >= 50 },
  { id: 'hang150', name: 'Tinsel Tornado',   desc: 'Hang 150 decorations', test: s => s.hung >= 150 },
  { id: 'greet1',  name: 'Season\'s Greetings', desc: 'Wish someone a merry Christmas', test: s => s.greetings >= 1 },
  { id: 'greet25', name: 'Friendly Face',    desc: 'Greet 25 people',      test: s => s.greetings >= 25 },
  { id: 'star1',   name: 'Make a Wish',      desc: 'Catch a shooting star', test: s => s.stars >= 1 },
  { id: 'star10',  name: 'Stargazer',        desc: 'Catch 10 shooting stars', test: s => s.stars >= 10 },
  { id: 'rides',   name: 'Over the River',   desc: 'Own every ride',       test: s => VEHICLES.every(v => owns(s, v)) },
  { id: 'boosts',  name: 'Peak Cheer',       desc: 'Max out every boost',  test: s => UPGRADES.filter(u => u.max).every(u => s.upgrades[u.id] >= u.max) },
  { id: 'million', name: 'Millionaire',      desc: 'Earn a million cheer in one Christmas', test: s => s.totalCheer >= 1e6 },
  { id: 'billion', name: 'Jolly Billionaire', desc: 'Earn a billion cheer in one Christmas', test: s => s.totalCheer >= 1e9 },
];

// Next Christmas (prestige): start over with Christmas Spirit, a permanent cheer bonus.
export const SPIRIT_BONUS = 0.5;        // each point of Spirit is +50% cheer
export const spiritFor = totalCheer => Math.floor(Math.cbrt(totalCheer / 1e8));

export function newState(now = Date.now(), spirit = 0, christmas = 1) {
  return {
    v: 3,
    cheer: START_CHEER,
    totalCheer: START_CHEER,
    hung: 0,
    greetings: 0,
    stars: 0,
    badges: [],
    spirit,
    christmas,
    buff: 0,                      // seconds of frenzy left
    filled: AREAS.map(a => Array(a.slots).fill(false)),
    upgrades: Object.fromEntries(UPGRADES.map(u => [u.id, 0])),
    vehicle: 'foot',
    tool: 0,
    pos: null,                    // { x, z, yaw } saved by the view
    startedAt: now,
    lastTick: now,
    finishedAt: null,
    endingSeen: false,
  };
}

export const filledCount = (s, ai) => s.filled[ai].reduce((n, f) => n + (f ? 1 : 0), 0);
export const areaComplete = (s, ai) => filledCount(s, ai) === AREAS[ai].slots;

/** The first area that isn't finished. Everything up to it is open. */
export function frontier(s) {
  for (let i = 0; i < AREAS.length; i++) if (!areaComplete(s, i)) return i;
  return AREAS.length - 1;
}
export const areaOpen = (s, ai) => ai >= 0 && ai < AREAS.length && ai <= frontier(s);

export function worldProgress(s) {
  let f = 0, t = 0;
  AREAS.forEach((a, i) => { f += filledCount(s, i); t += a.slots; });
  return f / t;
}
export const isFinished = s => AREAS.every((_, i) => areaComplete(s, i));

export const upgrade = id => UPGRADES.find(u => u.id === id);
export function upgradeCost(s, id) {
  const u = upgrade(id);
  return Math.ceil(u.base * Math.pow(u.growth ?? 1, s.upgrades[id]));
}
export const upgradeUnlocked = (s, id) => frontier(s) >= upgrade(id).unlock;
export const upgradeMax = id => upgrade(id).max ?? 1;
export const upgradeMaxed = (s, id) => s.upgrades[id] >= upgradeMax(id);
export const owns = (s, id) => id === 'foot' || s.upgrades[id] >= 1;
export const vehicleSpeed = v => (v === 'foot' ? WALK_SPEED : upgrade(v).speed);

/** The gear a spot type needs that you don't have yet, or null. */
export const missingGear = (s, type) => (TYPE_GEAR[type] && !owns(s, TYPE_GEAR[type]) ? TYPE_GEAR[type] : null);

/** How many extra matching decorations each click hangs. */
export const beltExtras = s => s.upgrades.belt * upgrade('belt').amount;

/** Everything that scales cheer: boosts, badges, Christmas Spirit and a running frenzy. */
export function cheerMult(s) {
  let m = 1;
  for (const u of UPGRADES) if (u.kind === 'mult') m *= Math.pow(u.amount, s.upgrades[u.id]);
  m *= 1 + s.badges.length * BADGE_BONUS;
  m *= 1 + s.spirit * SPIRIT_BONUS;
  if (s.buff > 0) m *= FRENZY.mult;
  return m;
}

export function cheerPerSec(s) {
  let base = 0;
  AREAS.forEach((a, i) => { base += filledCount(s, i) * a.cps; });
  return base * cheerMult(s);
}

/** What hanging one decoration in area `ai` pays right now. */
export const hangValue = (s, ai) => AREAS[ai].pay * cheerMult(s);
export const greetValue = s => Math.max(GREET_MIN * cheerMult(s), cheerPerSec(s) * GREET_SECONDS);

// ---- actions (mutate state, return what happened so the view can react) ----

function addCheer(s, n) { s.cheer += n; s.totalCheer += n; }

/**
 * Decorate spot `si` of area `ai` (a spot of `type`) with the selected hotbar tool.
 * Free. Returns { ok: true, gain, areaDone, bonus } or
 * { ok: false, why: 'locked'|'done'|'tool'|'gear', gear? }.
 * Pass checkTool = false for the extra spots a Decorating Belt fills.
 */
export function hang(s, ai, si, type, checkTool = true) {
  if (!areaOpen(s, ai)) return { ok: false, why: 'locked' };
  if (s.filled[ai][si]) return { ok: false, why: 'done' };
  if (checkTool && type && TYPE_TOOL[type] !== TOOLS[s.tool].id) return { ok: false, why: 'tool' };
  const gear = type ? missingGear(s, type) : null;
  if (gear) return { ok: false, why: 'gear', gear };
  s.filled[ai][si] = true;
  s.hung += 1;
  let gain = hangValue(s, ai), bonus = 0;
  const areaDone = areaComplete(s, ai);
  if (areaDone) bonus = AREAS[ai].pay * AREA_BONUS * cheerMult(s);
  addCheer(s, gain + bonus);
  if (isFinished(s) && !s.finishedAt) s.finishedAt = Date.now();
  return { ok: true, gain, bonus, areaDone };
}

export function greet(s) {
  const n = greetValue(s);
  addCheer(s, n);
  s.greetings += 1;
  return n;
}

/** Catch a shooting star. `roll` in [0,1): under 0.5 is a frenzy, otherwise a lucky burst. */
export function catchStar(s, roll = Math.random()) {
  s.stars += 1;
  if (roll < 0.5) { s.buff = FRENZY.seconds; return { kind: 'frenzy', mult: FRENZY.mult, seconds: FRENZY.seconds }; }
  const n = Math.max(cheerPerSec(s) * LUCKY_SECONDS, hangValue(s, frontier(s)) * LUCKY_HANGS);
  addCheer(s, n);
  return { kind: 'lucky', amount: n };
}

export function buy(s, id) {
  if (!upgradeUnlocked(s, id) || upgradeMaxed(s, id)) return false;
  const cost = upgradeCost(s, id);
  if (s.cheer < cost) return false;
  s.cheer -= cost;
  s.upgrades[id] += 1;
  if (upgrade(id).kind === 'vehicle') s.vehicle = id;
  return true;
}

export function ride(s, vehicle) {
  if (!owns(s, vehicle)) return false;
  s.vehicle = vehicle;
  return true;
}

/** Cycle to the next vehicle you own (foot -> bike -> sleigh -> ...). */
export function nextVehicle(s) {
  const owned = VEHICLES.filter(v => owns(s, v));
  s.vehicle = owned[(owned.indexOf(s.vehicle) + 1) % owned.length];
  return s.vehicle;
}

/** Award any badges now earned. Returns the new ones. */
export function checkBadges(s) {
  const got = BADGES.filter(b => !s.badges.includes(b.id) && b.test(s));
  for (const b of got) s.badges.push(b.id);
  return got;
}

export function tick(s, dt) {
  // a frenzy only runs while you're playing, so split the step at its end
  if (s.buff > 0) {
    const a = Math.min(dt, s.buff);
    addCheer(s, cheerPerSec(s) * a);
    s.buff = Math.max(0, s.buff - a);
    dt -= a;
  }
  if (dt > 0) addCheer(s, cheerPerSec(s) * dt);
}

/** Apply time spent away (capped). Returns cheer earned. */
export function catchUp(s, now = Date.now()) {
  const away = Math.min(Math.max(0, (now - s.lastTick) / 1000), OFFLINE_CAP_SECONDS);
  s.lastTick = now;
  s.buff = 0;
  const before = s.cheer;
  if (away > 1) tick(s, away);
  return s.cheer - before;
}

/** Spirit you'd carry into next Christmas if you started it now. */
export const spiritGain = s => Math.max(1, spiritFor(s.totalCheer));

/** Start next Christmas: the world resets, your Christmas Spirit grows. */
export function nextChristmas(s, now = Date.now()) {
  return newState(now, s.spirit + spiritGain(s), s.christmas + 1);
}

// ---- persistence ----

export function serialize(s) { return JSON.stringify(s); }

export function deserialize(json) {
  const base = newState();
  let d;
  try { d = JSON.parse(json); } catch { return base; }
  if (!d || typeof d !== 'object') return base;
  if (d.v === 2) {
    // last version charged cheer per spot; keep where they got to and what they bought
    d = { ...d, v: 3, cheer: Math.max(0, d.cheer || 0), hung: 0, stars: 0, badges: [] };
    d.hung = (d.filled || []).flat().filter(Boolean).length;
  }
  if (d.v !== 3) return base;
  const s = { ...base, ...d };
  s.upgrades = { ...base.upgrades, ...(d.upgrades || {}) };
  s.filled = AREAS.map((a, i) => {
    const row = Array.isArray(d.filled?.[i]) ? d.filled[i] : [];
    return Array.from({ length: a.slots }, (_, j) => !!row[j]);
  });
  s.badges = Array.isArray(d.badges) ? d.badges.filter(id => BADGES.some(b => b.id === id)) : [];
  for (const k of ['cheer', 'totalCheer', 'hung', 'greetings', 'stars', 'spirit', 'buff']) if (!isFinite(s[k]) || s[k] < 0) s[k] = 0;
  s.christmas = Math.max(1, s.christmas | 0);
  for (const u of UPGRADES) s.upgrades[u.id] = Math.min(upgradeMax(u.id), Math.max(0, s.upgrades[u.id] | 0));
  if (!owns(s, s.vehicle)) s.vehicle = 'foot';
  s.tool = Math.min(Math.max(0, s.tool | 0), TOOLS.length - 1);
  return s;
}

const SUFFIX = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc'];
export function fmt(n) {
  if (!isFinite(n)) return '∞';
  if (n < 1000) return n < 10 && n % 1 ? n.toFixed(1) : Math.floor(n).toLocaleString('en-US');
  const e = Math.min(SUFFIX.length - 1, Math.floor(Math.log10(n) / 3));
  const v = n / Math.pow(1000, e);
  return (v < 100 ? v.toFixed(v < 10 ? 2 : 1) : Math.floor(v)) + SUFFIX[e];
}
