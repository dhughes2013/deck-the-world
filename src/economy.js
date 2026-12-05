// Pure game economy: no DOM, no three.js. Everything tunable lives in the
// tables at the top of this file, so balancing is a one-file job.

export const ZONES = [
  { id: 'room',         name: 'Your Room',        slots: 6,   cost: 5,         cps: 0.5,    blurb: 'It starts with one paper chain.' },
  { id: 'house',        name: 'Your House',       slots: 14,  cost: 40,        cps: 3,      blurb: 'The rest of the family forgot too.' },
  { id: 'neighborhood', name: 'The Neighborhood', slots: 28,  cost: 350,       cps: 18,     blurb: 'Seven houses. Zero wreaths.' },
  { id: 'town',         name: 'The Town',         slots: 48,  cost: 3_000,     cps: 110,    blurb: 'The square has a tree. It is bare.' },
  { id: 'city',         name: 'The City',         slots: 90,  cost: 28_000,    cps: 700,    blurb: 'A skyline with every light switched off.' },
  { id: 'country',      name: 'The Country',      slots: 150, cost: 260_000,    cps: 4_500,  blurb: 'Every valley town, every farmhouse.' },
  { id: 'world',        name: 'The Whole World',  slots: 240, cost: 2_400_000,   cps: 30_000, blurb: 'Santa is circling. Finish the job.' },
];

// kind: 'click' adds decorations per craft, 'auto' adds decorations/sec,
// 'crew' auto-hangs, 'mult' multiplies cheer, 'craftMult' multiplies all crafting.
export const UPGRADES = [
  { id: 'scissors', name: 'Sharper Scissors',  kind: 'click',     amount: 1,    base: 10,        growth: 1.5,  unlockZone: 0, desc: '+1 decoration per craft' },
  { id: 'elf',      name: 'Elf Apprentice',    kind: 'auto',      amount: 0.5,  base: 15,        growth: 1.15, unlockZone: 0, desc: 'Crafts 0.5 decorations / sec' },
  { id: 'crew',     name: 'Decorating Crew',   kind: 'crew',      amount: 1,    base: 150,       growth: 1.7,  unlockZone: 1, desc: 'Hangs decorations for you' },
  { id: 'glitter',  name: 'Glitter Factory',   kind: 'auto',      amount: 6,    base: 600,       growth: 1.15, unlockZone: 1, desc: 'Crafts 6 decorations / sec' },
  { id: 'carols',   name: 'Carol Singers',     kind: 'mult',      amount: 1.5,  base: 1_500,     growth: 3,    unlockZone: 2, desc: 'x1.5 cheer from everything' },
  { id: 'conveyor', name: 'Workshop Conveyor', kind: 'craftMult', amount: 2,    base: 8_000,     growth: 5,    unlockZone: 2, desc: 'x2 all crafting' },
  { id: 'reindeer', name: 'Reindeer Express',  kind: 'auto',      amount: 80,   base: 40_000,    growth: 1.15, unlockZone: 3, desc: 'Crafts 80 decorations / sec' },
  { id: 'northpole',name: 'North Pole Annex',  kind: 'auto',      amount: 1_200,base: 900_000,   growth: 1.15, unlockZone: 4, desc: 'Crafts 1,200 decorations / sec' },
  { id: 'aurora',   name: 'Aurora Generator',  kind: 'mult',      amount: 2,    base: 2_000_000, growth: 6,    unlockZone: 5, desc: 'x2 cheer from everything' },
];

export const SLOT_COST_GROWTH = 1.08;   // each slot in a zone costs a bit more than the last
export const HANG_BONUS_SECONDS = 8;    // hanging pays out this many seconds of the slot's cheer instantly
export const CREW_BASE_INTERVAL = 6;    // seconds between crew hangs at level 1
export const OFFLINE_CAP_SECONDS = 8 * 3600;

export function newState(now = Date.now()) {
  return {
    v: 1,
    decorations: 0,
    cheer: 0,
    totalCheer: 0,
    crafted: 0,
    zone: 0,                      // zone the player is standing in
    filled: ZONES.map(z => Array(z.slots).fill(false)),
    upgrades: Object.fromEntries(UPGRADES.map(u => [u.id, 0])),
    crewTimer: 0,
    startedAt: now,
    lastTick: now,
    finishedAt: null,
  };
}

export const filledCount = (s, zi) => s.filled[zi].reduce((n, f) => n + (f ? 1 : 0), 0);
export const zoneComplete = (s, zi) => filledCount(s, zi) === ZONES[zi].slots;

/** Highest zone the player may enter: every earlier zone must be complete. */
export function frontierZone(s) {
  for (let i = 0; i < ZONES.length; i++) if (!zoneComplete(s, i)) return i;
  return ZONES.length - 1;
}

export function worldProgress(s) {
  let f = 0, t = 0;
  ZONES.forEach((z, i) => { f += filledCount(s, i); t += z.slots; });
  return f / t;
}

export const isFinished = s => ZONES.every((_, i) => zoneComplete(s, i));

export function upgradeCost(s, id) {
  const u = UPGRADES.find(x => x.id === id);
  return Math.ceil(u.base * Math.pow(u.growth, s.upgrades[id]));
}

export const upgradeUnlocked = (s, id) => frontierZone(s) >= UPGRADES.find(x => x.id === id).unlockZone;

function sumKind(s, kind) {
  return UPGRADES.filter(u => u.kind === kind).reduce((n, u) => n + u.amount * s.upgrades[u.id], 0);
}
function prodKind(s, kind) {
  return UPGRADES.filter(u => u.kind === kind).reduce((n, u) => n * Math.pow(u.amount, s.upgrades[u.id]), 1);
}

export const craftPerClick = s => (1 + sumKind(s, 'click')) * prodKind(s, 'craftMult');
export const autoCraftPerSec = s => sumKind(s, 'auto') * prodKind(s, 'craftMult');
export const cheerMult = s => prodKind(s, 'mult');

export function cheerPerSec(s) {
  let base = 0;
  ZONES.forEach((z, i) => { base += filledCount(s, i) * z.cps; });
  return base * cheerMult(s);
}

export function slotCost(s, zi) {
  return Math.ceil(ZONES[zi].cost * Math.pow(SLOT_COST_GROWTH, filledCount(s, zi)));
}

export function crewInterval(s) {
  const lvl = s.upgrades.crew;
  return lvl ? CREW_BASE_INTERVAL / lvl : Infinity;
}

// ---- actions (mutate state, return what happened so the view can react) ----

export function craft(s) {
  const n = craftPerClick(s);
  s.decorations += n;
  s.crafted += n;
  return n;
}

export function canEnter(s, zi) {
  return zi >= 0 && zi < ZONES.length && zi <= frontierZone(s);
}

/** Hang a decoration on slot `si` of zone `zi`. Returns null or {cost, bonus}. */
export function hang(s, zi, si) {
  if (!canEnter(s, zi) || s.filled[zi][si]) return null;
  const cost = slotCost(s, zi);
  if (s.decorations < cost) return null;
  s.decorations -= cost;
  s.filled[zi][si] = true;
  const bonus = ZONES[zi].cps * cheerMult(s) * HANG_BONUS_SECONDS;
  addCheer(s, bonus);
  if (isFinished(s) && !s.finishedAt) s.finishedAt = Date.now();
  return { cost, bonus };
}

export function buy(s, id) {
  if (!upgradeUnlocked(s, id)) return false;
  const cost = upgradeCost(s, id);
  if (s.cheer < cost) return false;
  s.cheer -= cost;
  s.upgrades[id] += 1;
  return true;
}

function addCheer(s, n) { s.cheer += n; s.totalCheer += n; }

/**
 * Advance the simulation by dt seconds. The crew always works the frontier
 * zone, so progress keeps moving even while you admire earlier zones.
 * Returns the list of slots the crew hung: [{zi, si}].
 */
export function tick(s, dt) {
  const auto = autoCraftPerSec(s) * dt;
  s.decorations += auto;
  s.crafted += auto;
  addCheer(s, cheerPerSec(s) * dt);

  const hung = [];
  const interval = crewInterval(s);
  if (interval !== Infinity && !isFinished(s)) {
    s.crewTimer += dt;
    let guard = 1000;
    while (s.crewTimer >= interval && guard-- > 0) {
      const zi = frontierZone(s);
      const si = s.filled[zi].indexOf(false);
      if (si < 0 || s.decorations < slotCost(s, zi)) { s.crewTimer = Math.min(s.crewTimer, interval); break; }
      s.crewTimer -= interval;
      if (hang(s, zi, si)) hung.push({ zi, si });
    }
  }
  return hung;
}

/** Apply time spent away (capped). Returns seconds applied. */
export function catchUp(s, now = Date.now()) {
  const away = Math.min(Math.max(0, (now - s.lastTick) / 1000), OFFLINE_CAP_SECONDS);
  s.lastTick = now;
  if (away > 1) tick(s, away);
  return away;
}

// ---- persistence ----

export function serialize(s) { return JSON.stringify(s); }

export function deserialize(json) {
  const base = newState();
  let d;
  try { d = JSON.parse(json); } catch { return base; }
  if (!d || d.v !== 1) return base;
  const s = { ...base, ...d };
  s.upgrades = { ...base.upgrades, ...(d.upgrades || {}) };
  s.filled = ZONES.map((z, i) => {
    const row = Array.isArray(d.filled?.[i]) ? d.filled[i] : [];
    return Array.from({ length: z.slots }, (_, j) => !!row[j]);
  });
  s.zone = Math.min(Math.max(0, s.zone | 0), frontierZone(s));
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
