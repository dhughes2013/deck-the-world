// Pure game economy: no DOM, no three.js. Everything tunable lives in the
// tables at the top of this file, so balancing is a one-file job.
//
// One currency: Cheer. Decorating a spot costs Cheer; every decorated spot
// makes Cheer per second. Greeting people gives a burst of Cheer.

export const AREAS = [
  { id: 'room',         name: 'Your Room',        slots: 6,  cost: 4,         cps: 0.35,    reach: 4.5, goal: 'Decorate your room to open the door' },
  { id: 'house',        name: 'Your House',       slots: 14, cost: 30,        cps: 0.5,    reach: 6,   goal: 'Decorate the house to open the front door' },
  { id: 'neighborhood', name: 'The Neighborhood', slots: 28, cost: 300,       cps: 1,      reach: 18,  goal: 'Decorate the street to open the road to town' },
  { id: 'town',         name: 'The Town',         slots: 48, cost: 4_000,     cps: 4,     reach: 45,  goal: 'Decorate the town to open the road to the city' },
  { id: 'city',         name: 'The City',         slots: 48, cost: 60_000,    cps: 24,    reach: 220, goal: 'Decorate the city to open the highway' },
  { id: 'country',      name: 'The Country',      slots: 40, cost: 1_000_000,   cps: 200,  reach: 170, goal: 'Light every village to open the lookout' },
  { id: 'world',        name: 'The Whole World',  slots: 60, cost: 16_000_000, cps: 2_700, reach: 600, goal: 'Light up the rest of the world from the lookout' },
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

// kind: 'mult' multiplies cheer/sec,
// 'vehicle' is a one-time purchase that lets you ride at `speed` m/s.
export const UPGRADES = [
  { id: 'carols',   name: 'Carol Singers',   kind: 'mult',    amount: 1.5, base: 80,        growth: 12,  unlock: 1, max: 4, desc: 'x1.5 cheer from every decoration' },
  { id: 'bike',     name: 'Bicycle',         kind: 'vehicle', speed: 10,   base: 600,       growth: 1,   unlock: 2, desc: 'Get around the neighborhood faster' },
  { id: 'sled',     name: 'Sleigh',          kind: 'vehicle', speed: 17,   base: 12_000,    growth: 1,   unlock: 3, desc: 'A kick-sleigh that flies over the snow' },
  { id: 'cocoa',    name: 'Hot Cocoa Stand', kind: 'mult',    amount: 2,   base: 20_000,    growth: 30,  unlock: 3, max: 3, desc: 'x2 cheer from every decoration' },
  { id: 'reindeer', name: 'Reindeer Sleigh', kind: 'vehicle', speed: 30,   base: 400_000,   growth: 1,   unlock: 5, desc: 'Five reindeer and a lot of bells' },
];
export const VEHICLES = ['foot', ...UPGRADES.filter(u => u.kind === 'vehicle').map(u => u.id)];
export const WALK_SPEED = 4.2;

export const START_CHEER = 12;
export const LAST_SPOT_MULT = 5;        // the last spot in an area costs this many times the first
export const GREET_SECONDS = 5;         // a greeting is worth this many seconds of your cheer/sec…
export const GREET_MIN = 3;             // …but never less than this
export const GREET_COOLDOWN = 25;       // seconds before the same person can be greeted again
export const OFFLINE_CAP_SECONDS = 2 * 3600;

export function newState(now = Date.now()) {
  return {
    v: 2,
    cheer: START_CHEER,
    totalCheer: START_CHEER,
    greetings: 0,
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

const up = id => UPGRADES.find(u => u.id === id);
export function upgradeCost(s, id) {
  const u = up(id);
  return Math.ceil(u.base * Math.pow(u.growth, s.upgrades[id]));
}
export const upgradeUnlocked = (s, id) => frontier(s) >= up(id).unlock;
export const upgradeMax = id => up(id).max ?? (up(id).kind === 'vehicle' ? 1 : Infinity);
export const upgradeMaxed = (s, id) => s.upgrades[id] >= upgradeMax(id);
export const owns = (s, vehicle) => vehicle === 'foot' || s.upgrades[vehicle] >= 1;
export const vehicleSpeed = v => (v === 'foot' ? WALK_SPEED : up(v).speed);

function prodKind(s, kind) {
  return UPGRADES.filter(u => u.kind === kind).reduce((n, u) => n * Math.pow(u.amount, s.upgrades[u.id]), 1);
}
export const cheerMult = s => prodKind(s, 'mult');

export function cheerPerSec(s) {
  let base = 0;
  AREAS.forEach((a, i) => { base += filledCount(s, i) * a.cps; });
  return base * cheerMult(s);
}

/** Cost climbs smoothly so the last spot in an area costs LAST_SPOT_MULT x the first. */
export function slotCost(s, ai) {
  const a = AREAS[ai];
  return Math.ceil(a.cost * Math.pow(LAST_SPOT_MULT, filledCount(s, ai) / (a.slots - 1)));
}

export const greetValue = s => Math.max(GREET_MIN, cheerPerSec(s) * GREET_SECONDS);

// ---- actions (mutate state, return what happened so the view can react) ----

function addCheer(s, n) { s.cheer += n; s.totalCheer += n; }

/**
 * Decorate spot `si` of area `ai` using hotbar tool `tool` on a spot of `type`.
 * Returns { ok: true, cost } or { ok: false, why: 'locked'|'done'|'tool'|'cheer' }.
 */
export function hang(s, ai, si, type) {
  if (!areaOpen(s, ai)) return { ok: false, why: 'locked' };
  if (s.filled[ai][si]) return { ok: false, why: 'done' };
  if (type && TYPE_TOOL[type] !== TOOLS[s.tool].id) return { ok: false, why: 'tool' };
  const cost = slotCost(s, ai);
  if (s.cheer < cost) return { ok: false, why: 'cheer' };
  s.cheer -= cost;
  s.filled[ai][si] = true;
  if (isFinished(s) && !s.finishedAt) s.finishedAt = Date.now();
  return { ok: true, cost };
}

export function greet(s) {
  const n = greetValue(s);
  addCheer(s, n);
  s.greetings += 1;
  return n;
}

export function buy(s, id) {
  if (!upgradeUnlocked(s, id) || upgradeMaxed(s, id)) return false;
  const cost = upgradeCost(s, id);
  if (s.cheer < cost) return false;
  s.cheer -= cost;
  s.upgrades[id] += 1;
  if (up(id).kind === 'vehicle') s.vehicle = id;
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

export function tick(s, dt) { addCheer(s, cheerPerSec(s) * dt); }

/** Apply time spent away (capped). Returns cheer earned. */
export function catchUp(s, now = Date.now()) {
  const away = Math.min(Math.max(0, (now - s.lastTick) / 1000), OFFLINE_CAP_SECONDS);
  s.lastTick = now;
  const before = s.cheer;
  if (away > 1) tick(s, away);
  return s.cheer - before;
}

// ---- persistence ----

export function serialize(s) { return JSON.stringify(s); }

export function deserialize(json) {
  const base = newState();
  let d;
  try { d = JSON.parse(json); } catch { return base; }
  if (!d || d.v !== 2) return base;
  const s = { ...base, ...d };
  s.upgrades = { ...base.upgrades, ...(d.upgrades || {}) };
  s.filled = AREAS.map((a, i) => {
    const row = Array.isArray(d.filled?.[i]) ? d.filled[i] : [];
    return Array.from({ length: a.slots }, (_, j) => !!row[j]);
  });
  if (!owns(s, s.vehicle)) s.vehicle = 'foot';
  s.tool = Math.min(Math.max(0, s.tool | 0), TOOLS.length - 1);
  return s;
}

const SUFFIX = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi'];
export function fmt(n) {
  if (!isFinite(n)) return '∞';
  if (n < 1000) return n < 10 && n % 1 ? n.toFixed(1) : Math.floor(n).toLocaleString('en-US');
  const e = Math.min(SUFFIX.length - 1, Math.floor(Math.log10(n) / 3));
  const v = n / Math.pow(1000, e);
  return (v < 100 ? v.toFixed(v < 10 ? 2 : 1) : Math.floor(v)) + SUFFIX[e];
}
