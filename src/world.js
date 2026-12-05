// One continuous world. You wake up in your bedroom (west end) and everything
// else lies east along one road: house -> street -> town -> city -> country ->
// the lookout over the rest of the world.
//
//   x:  -12 ........ 100 ..... 150 ... 236 ..... 296 ... 520 . 545 ...... 1040 .. 1094
//       [house+street] [road] [ town ] [road]    [ city ] [rd] [ country ] [lookout]
//
// buildWorld() returns scenery (baked), decoration spots, colliders, doors,
// gates, NPC specs and helper functions describing the terrain.
import * as THREE from 'three';
import { mat, PALETTE, GEOMETRY as G, bake, facet, buildDecoration } from './decorations.js';
import { AREAS } from './economy.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const Y = V(0, 1, 0);

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function box(parent, w, h, d, color, x, y, z, opts = {}) {
  const m = new THREE.Mesh(G.box, mat(color, opts.emissive ? 1 : 0, opts.emissive ?? 1));
  m.scale.set(w, h, d);
  m.position.set(x, y + h / 2, z);
  if (opts.rotY) m.rotation.y = opts.rotY;
  parent.add(m);
  return m;
}
const aabb = (x, z, w, d, pad = 0) => ({ minX: x - w / 2 - pad, maxX: x + w / 2 + pad, minZ: z - d / 2 - pad, maxZ: z + d / 2 + pad });
const WALL_PAD = 0.22;
/** Collider for an axis-aligned wall running from (x1,z1) to (x2,z2). */
const wallC = (x1, z1, x2, z2) => ({ minX: Math.min(x1, x2) - WALL_PAD, maxX: Math.max(x1, x2) + WALL_PAD, minZ: Math.min(z1, z2) - WALL_PAD, maxZ: Math.max(z1, z2) + WALL_PAD });

/** Triangular-prism gable roof, ridge along X. */
function gableRoof(parent, w, h, d, color, x, y, z, rotY = 0) {
  const s = new THREE.Shape();
  s.moveTo(-d / 2, 0); s.lineTo(d / 2, 0); s.lineTo(0, h); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false });
  g.translate(0, 0, -w / 2);
  g.rotateY(Math.PI / 2);
  const m = new THREE.Mesh(g, mat(color));
  m.position.set(x, y, z); m.rotation.y = rotY;
  parent.add(m);
  return m;
}

function nightWindow(parent, w, h, x, y, z, rotY = 0, lit = false) {
  const g = new THREE.Group();
  box(g, w + 0.12, h + 0.12, 0.06, PALETTE.cream, 0, -0.06, 0);
  box(g, w, h, 0.08, lit ? 0xffd58a : 0x223a63, 0, 0, 0, { emissive: lit ? 0.9 : 0.5 });
  box(g, 0.04, h, 0.1, PALETTE.cream, 0, 0, 0);
  box(g, w, 0.04, 0.1, PALETTE.cream, 0, h / 2 - 0.02, 0);
  g.position.set(x, y, z); g.rotation.y = rotY;
  parent.add(g);
  return g;
}

function doorPanel(color) {
  // hinge at local origin, panel extends along +x
  const g = new THREE.Group();
  box(g, 1.3, 2.05, 0.08, color, 0.65, 0, 0);
  const knob = new THREE.Mesh(G.ball, mat(PALETTE.gold, 1, 0.4)); knob.scale.setScalar(0.04); knob.position.set(1.1, 1, 0.07); g.add(knob);
  const knob2 = knob.clone(); knob2.position.z = -0.07; g.add(knob2);
  g.userData.noBake = true;
  return g;
}

function streetLamp(parent, x, z, y = 0) {
  box(parent, 0.15, 3.6, 0.15, 0x2b2b2b, x, y, z);
  box(parent, 0.4, 0.3, 0.4, 0xffe3a0, x, y + 3.6, z, { emissive: 1.6 });
}

function pineTree(parent, x, z, s = 1, snow = true, y = 0) {
  const g = new THREE.Group();
  const t = new THREE.Mesh(G.cyl, mat(PALETTE.wood)); t.scale.set(0.2 * s, 1 * s, 0.2 * s); t.position.y = 0.5 * s; g.add(t);
  [[1.4, 1.6, 1.4], [1.1, 1.4, 2.3], [0.7, 1.2, 3.1]].forEach(([r, h, yy]) => {
    const c = new THREE.Mesh(G.cone, mat(PALETTE.pineDark)); c.scale.set(r * s, h * s, r * s); c.position.y = yy * s; g.add(c);
    if (snow) { const sn = new THREE.Mesh(G.cone, mat(PALETTE.snow)); sn.scale.set(r * s * 0.55, h * s * 0.35, r * s * 0.55); sn.position.y = (yy + h * 0.35) * s; g.add(sn); }
  });
  g.position.set(x, y, z); parent.add(g); return g;
}

// ------------------------------------------------------------------ layout constants
const ROAD_Z = 18;
export const GATES_X = [100, 236, 520, 1040];        // gate i opens when area i+2 is complete
const TOWN = V(190, 0, ROAD_Z);
const LOOKOUT = V(1075, 26, ROAD_Z);
const HOUSE = { minX: -7, maxX: 7, minZ: -5, maxZ: 5 };
const ROOM = { minX: -11.1, maxX: -7.1, minZ: -0.7, maxZ: 4.3 };
const inRect = (r, x, z, pad = 0) => x > r.minX - pad && x < r.maxX + pad && z > r.minZ - pad && z < r.maxZ + pad;

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hills = (x, z) => Math.sin(x * 0.012) * 9 + Math.cos(z * 0.015) * 8 + Math.sin((x + z) * 0.03) * 3;

/** Height of the ground at (x, z). Flat until the country begins. */
export function ground(x, z) {
  if (x < 545) return 0;
  const h = hills(x, z) * smooth(545, 620, x);
  return h + (LOOKOUT.y - h) * smooth(980, 1045, x);
}

/** How far north/south you may go at a given x (the world narrows to a road between areas). */
export function zRange(x) {
  if (x < 96) return [-28, 62];
  if (x < 150) return [ROAD_Z - 9, ROAD_Z + 9];
  if (x < 236) return [-32, 104];
  if (x < 296) return [ROAD_Z - 9, ROAD_Z + 9];
  if (x < 516) return [-62, 98];
  if (x < 548) return [ROAD_Z - 9, ROAD_Z + 9];
  if (x < 1036) return [-285, 320];
  return [ROAD_Z - 20, ROAD_Z + 20];
}
export const MIN_X = -42, MAX_X = 1094;

/** Furthest east you can go while area `frontier` is the first unfinished one. */
export function maxXFor(frontier) {
  if (frontier <= 2) return GATES_X[0] - 0.8;
  if (frontier >= 6) return MAX_X;
  return GATES_X[frontier - 2] - 0.8;
}

export function areaAt(x, z) {
  if (inRect(ROOM, x, z)) return 0;
  if (inRect(HOUSE, x, z)) return 1;
  if (x < GATES_X[0]) return 2;
  if (x < GATES_X[1]) return 3;
  if (x < GATES_X[2]) return 4;
  if (x < GATES_X[3]) return 5;
  return 6;
}
export const isIndoors = (x, z) => inRect(ROOM, x, z, 0.3) || inRect(HOUSE, x, z, 0.3);

// ------------------------------------------------------------------ builders
function buildHome(stat, dyn, W) {
  // ---- bedroom, authored in its own space then rotated a quarter turn so its door opens into the living room
  const TH = Math.PI / 2, RO = V(-9.1, 0, 1.8);
  const rx = v => v.applyAxisAngle(Y, TH).add(RO);
  const room = new THREE.Group(); room.rotation.y = TH; room.position.copy(RO); stat.add(room);
  const RW = 5, RD = 4, RH = 2.6;
  box(room, RW, 0.05, RD, 0x6b4a33, 0, -0.05, 0);
  box(room, 2.4, 0.02, 1.6, 0x2f6b5a, 0.3, 0, 0.2);
  box(room, RW, 0.05, RD, 0xe8dcc5, 0, RH, 0);
  box(room, RW, RH, 0.05, 0xb9cfc4, 0, 0, -RD / 2);
  box(room, 3.15, RH, 0.05, 0xb9cfc4, -0.925, 0, RD / 2);            // door wall, left of the doorway
  box(room, 0.55, RH, 0.05, 0xb9cfc4, 2.225, 0, RD / 2);             // right of the doorway
  box(room, 1.3, RH - 2.05, 0.05, 0xb9cfc4, 1.3, 2.05, RD / 2);      // above it
  box(room, 0.05, RH, RD, 0xc7d8cf, -RW / 2, 0, 0);
  box(room, 0.05, RH, RD, 0xc7d8cf, RW / 2, 0, 0);
  nightWindow(room, 1.3, 1.1, 0.2, 1.0, -RD / 2 + 0.04);
  box(room, 1.1, 0.45, 2.0, 0x8a5a3b, 1.85, 0, -0.6);                // bed
  box(room, 1.0, 0.15, 1.9, 0xeeeeee, 1.85, 0.45, -0.6);
  box(room, 1.0, 0.12, 1.2, 0x3d6e9e, 1.85, 0.6, -0.3);
  box(room, 1.1, 0.9, 0.08, 0x8a5a3b, 1.85, 0, -1.6);
  box(room, 1.1, 0.6, 0.08, 0x8a5a3b, 1.85, 0, 0.4);
  box(room, 0.7, 0.75, 1.3, 0x9b6b43, -2.1, 0, -0.6);                // desk
  box(room, 0.5, 0.45, 0.5, 0x3a3a3a, -1.55, 0, -0.6);
  box(room, 0.3, 0.02, 0.4, 0xffffff, -2.15, 0.75, -0.9);
  box(room, 0.08, 0.5, 0.08, 0x333333, -2.25, 0.75, -0.2);
  box(room, 0.25, 0.15, 0.25, 0xffe2a0, -2.25, 1.25, -0.2, { emissive: 1.2 });
  box(room, 0.3, 1.4, 0.9, 0x9b6b43, -2.3, 0, 1.3);                  // shelf
  const lamp = new THREE.Mesh(G.ball, mat(0xfff1cc, 1, 0.8)); lamp.scale.setScalar(0.18); lamp.position.set(0, RH - 0.25, 0); room.add(lamp);

  const roomSlots = [
    { type: 'lights', a: V(-0.55, 1.68, -RD / 2 + 0.1), b: V(0.95, 1.68, -RD / 2 + 0.1), sag: 0.12 },
    { type: 'tree', pos: V(-2.05, 0.75, -1.05), scale: 0.55 },
    { type: 'stocking', pos: V(1.85, 0.6, 0.47) },
    { type: 'wreath', pos: V(-0.6, 1.6, RD / 2 - 0.1), rotY: Math.PI, scale: 1.1 },
    { type: 'garland', a: V(-RW / 2 + 0.08, 2.35, -1.8), b: V(-RW / 2 + 0.08, 2.35, 1.8), sag: 0.3 },
    { type: 'ornament', pos: V(-0.9, RH - 0.05, -1.2), scale: 0.8 },
  ];
  for (const s of roomSlots) {
    for (const k of ['pos', 'a', 'b']) if (s[k]) rx(s[k]);
    if (s.pos) s.rotY = (s.rotY ?? 0) + TH;
    W.addSlot(0, s);
  }
  const rc = (x, z, w, d) => {           // room-local AABB -> world AABB
    const p = rx(V(x - w / 2, 0, z - d / 2)), q = rx(V(x + w / 2, 0, z + d / 2));
    return { minX: Math.min(p.x, q.x) - 0.2, maxX: Math.max(p.x, q.x) + 0.2, minZ: Math.min(p.z, q.z) - 0.2, maxZ: Math.max(p.z, q.z) + 0.2 };
  };
  W.colliders.push(rc(1.85, -0.6, 1.1, 2.0), rc(-2.1, -0.6, 0.7, 1.3), rc(-2.3, 1.3, 0.3, 0.9));
  // bedroom outer walls (the wall shared with the living room is handled below)
  W.colliders.push(wallC(ROOM.minX, ROOM.minZ, ROOM.minX, ROOM.maxZ), wallC(ROOM.minX, ROOM.minZ, ROOM.maxX, ROOM.minZ), wallC(ROOM.minX, ROOM.maxZ, ROOM.maxX, ROOM.maxZ));

  // ---- living room / kitchen
  const HW = 14, HD = 10, HH = 2.8, wallCol = 0xd8c8a8, sideCol = 0xcbb994;
  box(stat, HW, 0.05, HD, 0x7a5236, 0, -0.05, 0);
  box(stat, HW, 0.05, HD, 0xe8dcc5, 0, HH, 0);
  box(stat, HW, HH, 0.05, wallCol, 0, 0, -HD / 2);
  box(stat, 7.35, HH, 0.05, wallCol, -3.325, 0, HD / 2);              // front wall, left of the door
  box(stat, 5.35, HH, 0.05, wallCol, 4.325, 0, HD / 2);               // right of the door
  box(stat, 1.3, HH - 2.05, 0.05, wallCol, 1, 2.05, HD / 2);
  box(stat, 0.05, HH, HD, sideCol, HW / 2, 0, 0);
  box(stat, 0.05, HH, 4.85, sideCol, -HW / 2, 0, -2.575);             // west wall, north of the bedroom door
  box(stat, 0.05, HH, 3.85, sideCol, -HW / 2, 0, 3.075);              // south of it
  box(stat, 0.05, HH - 2.05, 1.3, sideCol, -HW / 2, 2.05, 0.5);
  box(stat, 4, 0.02, 3, 0x8c2f2a, 1, 0, 0);                           // rug
  box(stat, 2.4, 1.3, 0.6, 0x8c6a5a, 1, 0, -HD / 2 + 0.3);            // fireplace
  box(stat, 1.2, 0.8, 0.62, 0x1a1210, 1, 0, -HD / 2 + 0.3);
  box(stat, 1.0, 0.35, 0.3, 0xff7a2a, 1, 0, -HD / 2 + 0.45, { emissive: 2 });
  box(stat, 2.8, 0.12, 0.75, 0x6b4a33, 1, 1.3, -HD / 2 + 0.35);
  box(stat, 1.6, 1.4, 0.3, 0x6b4a33, 1, 1.42, -HD / 2 + 0.15);
  box(stat, 3, 0.45, 1, 0x3b5d7a, 1, 0, 2); box(stat, 3, 0.5, 0.25, 0x3b5d7a, 1, 0.45, 2.4);   // sofa
  box(stat, 1.2, 0.4, 0.7, 0x6b4a33, 1, 0, 0.6);
  box(stat, 0.7, 0.9, 4, 0xe6e1d6, HW / 2 - 0.4, 0, -1.5);            // kitchen counter
  box(stat, 0.72, 0.05, 4.02, 0x555555, HW / 2 - 0.4, 0.9, -1.5);
  box(stat, 0.5, 0.25, 0.5, 0x8a8f96, HW / 2 - 0.4, 0.95, -2.4);      // pot
  box(stat, 0.5, 0.02, 0.5, 0xff7a2a, HW / 2 - 0.4, 0.95, -2.4, { emissive: 1.2 });
  box(stat, 1.6, 0.75, 0.9, 0x9b6b43, 4.2, 0, 2.6);                   // dining table
  nightWindow(stat, 1.4, 1.2, -HW / 2 + 0.04, 1.1, -3, Math.PI / 2);
  nightWindow(stat, 1.4, 1.2, HW / 2 - 0.04, 1.1, 2.5, -Math.PI / 2);
  nightWindow(stat, 1.4, 1.2, -2.5, 1.1, HD / 2 - 0.04, Math.PI);
  nightWindow(stat, 1.4, 1.2, 4.5, 1.1, HD / 2 - 0.04, Math.PI);

  const mz = -HD / 2 + 0.62;
  [
    { type: 'tree', pos: V(-4.6, 0, -3.6), scale: 2.2 },
    { type: 'garland', a: V(-0.35, 1.45, mz), b: V(2.35, 1.45, mz), sag: 0.2 },
    { type: 'stocking', pos: V(0.3, 1.4, mz + 0.05) },
    { type: 'stocking', pos: V(1.0, 1.4, mz + 0.05) },
    { type: 'stocking', pos: V(1.7, 1.4, mz + 0.05) },
    { type: 'wreath', pos: V(1, 2.42, HD / 2 - 0.1), rotY: Math.PI, scale: 1.1 },
    { type: 'lights', a: V(-HW / 2 + 0.1, 1.95, -3.75), b: V(-HW / 2 + 0.1, 1.95, -2.25) },
    { type: 'lights', a: V(HW / 2 - 0.1, 1.95, 1.75), b: V(HW / 2 - 0.1, 1.95, 3.25) },
    { type: 'lights', a: V(-3.25, 1.95, HD / 2 - 0.1), b: V(-1.75, 1.95, HD / 2 - 0.1) },
    { type: 'lights', a: V(3.75, 1.95, HD / 2 - 0.1), b: V(5.25, 1.95, HD / 2 - 0.1) },
    { type: 'candle', pos: V(-HW / 2 + 0.15, 0.5, -3), hit: 0.3 },
    { type: 'candle', pos: V(HW / 2 - 0.15, 0.5, 2.5), hit: 0.3 },
    { type: 'mistletoe', pos: V(-5.6, HH - 0.05, 0.5), scale: 1.2 },
    { type: 'garland', a: V(-HW / 2 + 0.1, 2.3, -0.3), b: V(-HW / 2 + 0.1, 2.3, 1.3), sag: 0.15 },
  ].forEach(s => W.addSlot(1, s));

  W.colliders.push(
    aabb(1, -HD / 2 + 0.3, 2.8, 0.8, 0.2), aabb(1, 2.1, 3, 1.2, 0.2), aabb(1, 0.6, 1.2, 0.7, 0.2),
    aabb(HW / 2 - 0.4, -1.5, 0.7, 4, 0.2), aabb(-4.6, -3.6, 1.4, 1.4, 0), aabb(4.2, 2.6, 1.6, 0.9, 0.2),
    wallC(-7, -5, 7, -5), wallC(7, -5, 7, 5), wallC(-7, 5, 0.35, 5), wallC(1.65, 5, 7, 5),
    wallC(-7, -5, -7, -0.15), wallC(-7, 1.15, -7, 5),
  );

  // ---- doors (they swing open when the area behind them is finished)
  const bedDoor = doorPanel(0x5b2c1d); bedDoor.position.set(-7.05, 0, -0.15); bedDoor.rotation.y = -Math.PI / 2; dyn.add(bedDoor);
  W.doors.push({ area: 0, mesh: bedDoor, closed: -Math.PI / 2, open: -Math.PI / 2 + 1.75, collider: wallC(-7.05, -0.15, -7.05, 1.15) });
  const frontDoor = doorPanel(0x8c2f2a); frontDoor.position.set(0.35, 0, 5.05); dyn.add(frontDoor);
  W.doors.push({ area: 1, mesh: frontDoor, closed: 0, open: -1.75, collider: wallC(0.35, 5, 1.65, 5) });

  // ---- the outside of the house
  const ext = 0xd2b48c, EH = 3.1, t = 0.2;
  box(stat, HW + 0.5, EH, t, ext, 0, 0, -HD / 2 - 0.15);
  box(stat, 7.6, EH, t, ext, -3.45, 0, HD / 2 + 0.15);
  box(stat, 5.6, EH, t, ext, 4.45, 0, HD / 2 + 0.15);
  box(stat, 1.3, EH - 2.05, t, ext, 1, 2.05, HD / 2 + 0.15);
  box(stat, t, EH, HD + 0.5, ext, HW / 2 + 0.15, 0, 0);
  box(stat, t, EH, 4.35, ext, -HW / 2 - 0.15, 0, -3.075);
  box(stat, t, EH, 0.85, ext, -HW / 2 - 0.15, 0, 4.825);
  box(stat, t, 2.9, 5.5, ext, ROOM.minX - 0.15, 0, 1.8);              // bedroom wing
  box(stat, 4.3, 2.9, t, ext, -9.15, 0, ROOM.minZ - 0.15);
  box(stat, 4.3, 2.9, t, ext, -9.15, 0, ROOM.maxZ + 0.15);
  gableRoof(stat, HW + 1.2, 2.6, HD + 1.4, 0x4a3a3a, 0, EH, 0);
  gableRoof(stat, 4.9, 1.5, 6.2, 0x4a3a3a, -9.3, 2.9, 1.8);
  box(stat, 1.2, 2.2, 1.0, 0x6b5a5a, 1, EH + 1.2, -3.6);              // chimney
  nightWindow(stat, 1.4, 1.2, -2.5, 1.1, HD / 2 + 0.27, 0, true);     // warm windows seen from the street
  nightWindow(stat, 1.4, 1.2, 4.5, 1.1, HD / 2 + 0.27, 0, true);
  nightWindow(stat, 1.4, 1.2, HW / 2 + 0.27, 1.1, 2.5, Math.PI / 2, true);
  nightWindow(stat, 1.3, 1.1, ROOM.minX - 0.27, 1.0, 1.6, -Math.PI / 2, true);
  box(stat, 1.6, 0.12, 1.2, 0x9a9a9a, 1, -0.03, 5.9);                 // doorstep
  box(stat, 1.4, 0.03, 7, 0xb8b8b8, 1, -0.02, 9.6);                   // path to the street
  // your own house comes pre-lit outside: a small reward for getting out the door
  stat.add(buildDecoration({ type: 'eaves', pos: V(0, EH + 0.02, 0), w: HW + 1.2, d: HD + 1.4 }));

  W.npcs.push(
    { kind: 'cook', a: V(5.75, 0, -2.9), b: V(5.75, 0, -0.4), faceYaw: Math.PI / 2, seed: 3 },
    { kind: 'sit', pos: V(0.3, 0.45, 1.85), yaw: Math.PI, seed: 8 },
  );
}

function cottage(stat, W, x, z, facing, color, r) {
  // facing: +1 => door faces +z, -1 => door faces -z
  const g = new THREE.Group();
  const w = 7 + r() * 2, d = 6, h = 3.2 + r() * 0.8;
  box(g, w, h, d, color, 0, 0, 0);
  gableRoof(g, w + 0.6, 2.2, d + 0.8, 0x4a3a3a, 0, h, 0);
  box(g, 0.95, 2.05, 0.08, 0x5b2c1d, -1.2, 0, d / 2 + 0.03);
  nightWindow(g, 1.2, 1.0, 1.6, 1.2, d / 2 + 0.02);
  nightWindow(g, 1.2, 1.0, 0, 1.2, -d / 2 - 0.02, Math.PI);
  box(g, 1.2, 1.6, 0.4, 0x6b5a5a, w / 2 - 1.2, h + 0.6, -0.5);
  g.position.set(x, 0, z);
  g.rotation.y = facing > 0 ? 0 : Math.PI;
  stat.add(g);
  const rotY = g.rotation.y;
  const toWorld = v => v.applyAxisAngle(Y, rotY).add(g.position);
  const f = d / 2 + 0.12;
  W.addSlot(2, { type: 'eaves', pos: V(x, h + 0.02, z), rotY, w: w + 0.7, d: d + 0.9 });
  W.addSlot(2, { type: 'wreath', pos: toWorld(V(-1.2, 1.45, f)), rotY, scale: 1.4 });
  W.addSlot(2, { type: 'candle', pos: toWorld(V(1.6, 0.65, f + 0.04)), rotY, scale: 1.6, hit: 0.5 });
  W.addSlot(2, r() > 0.5
    ? { type: 'snowman', pos: toWorld(V(2.8, 0, d / 2 + 2.4)), rotY, scale: 1 }
    : { type: 'tree', pos: toWorld(V(2.8, 0, d / 2 + 2.4)), scale: 2.6 });
  W.colliders.push(aabb(x, z, w, d, 0.4));
}

function buildNeighborhood(stat, W) {
  const r = rng(7);
  const colors = [0xb35a3c, 0x5f7f99, 0xd9c7a0, 0x7f9a6e, 0xa36b8f, 0xc98f4a, 0x8a9aa6];
  [[24, 6, 1], [42, 6, 1], [60, 6, 1], [78, 6, 1], [-8, 30, -1], [16, 30, -1], [40, 30, -1]]
    .forEach(([x, z, f], i) => cottage(stat, W, x, z, f, colors[i], r));
  for (let x = -30; x <= 90; x += 16) { streetLamp(stat, x, ROAD_Z - 4.6); streetLamp(stat, x + 8, ROAD_Z + 4.6); }
  box(stat, 140, 0.05, 2, 0xb8b8b8, 35, -0.03, ROAD_Z - 5.4);         // sidewalks
  box(stat, 140, 0.05, 2, 0xb8b8b8, 35, -0.03, ROAD_Z + 5.4);
  // snow fort where the kids play
  box(stat, 3, 0.9, 0.6, PALETTE.snow, 66, 0, 31); box(stat, 0.6, 0.9, 2, PALETTE.snow, 64.5, 0, 32);
  W.colliders.push(aabb(66, 31, 3, 0.6, 0.2));
  for (let i = 0; i < 70; i++) {
    const x = -70 + r() * 180, z = r() > 0.5 ? -34 - r() * 40 : 68 + r() * 40;
    pineTree(stat, x, z, 0.9 + r() * 1.3);
  }
  for (let i = 0; i < 25; i++) pineTree(stat, -48 - r() * 30, -30 + r() * 95, 1 + r() * 1.4);   // closes off the west end

  const loop = [V(-26, 0, ROAD_Z - 5.4), V(94, 0, ROAD_Z - 5.4), V(94, 0, ROAD_Z + 5.4), V(-26, 0, ROAD_Z + 5.4)];
  W.npcs.push(
    { kind: 'walk', path: loop, speed: 1.3, phase: 0.05, seed: 11 },
    { kind: 'walk', path: loop, speed: 1.1, phase: 0.4, seed: 12 },
    { kind: 'walk', path: [...loop].reverse(), speed: 1.4, phase: 0.2, seed: 13 },
    { kind: 'walk', path: [...loop].reverse(), speed: 1.2, phase: 0.7, seed: 14 },
    { kind: 'shovel', pos: V(51, 0, 11.4), yaw: 0.6, seed: 15 },
    { kind: 'hop', pos: V(66.5, 0, 33), yaw: Math.PI, seed: 16, small: true },
    { kind: 'hop', pos: V(68.2, 0, 29.4), yaw: -1.2, seed: 17, small: true },
  );
}

function buildRoadsAndForest(stat) {
  const r = rng(55);
  // The one road, house to country. Laid in short slabs: a single 600 m
  // triangle pair loses depth precision and speckles through nearby walls.
  for (let x = -46; x < 550; x += 20) box(stat, 20, 0.05, 8, 0x3a3f47, x + 10, -0.03, ROAD_Z);
  for (let x = -40; x < 545; x += 6) box(stat, 2.2, 0.03, 0.18, 0xe8e2d0, x, 0.005, ROAD_Z);
  // forest hugging the road between areas
  for (const [x0, x1] of [[100, 152], [234, 298], [516, 560]]) {
    for (let x = x0; x < x1; x += 3.2) for (const side of [-1, 1]) for (let k = 0; k < 4; k++) {
      pineTree(stat, x + r() * 2.5, ROAD_Z + side * (11 + k * 6 + r() * 4), 1.2 + r() * 1.6);
    }
  }
}

function buildTown(stat, W) {
  const r = rng(21);
  const g = new THREE.Group(); g.position.copy(TOWN); stat.add(g);
  const o = v => v.add(TOWN);
  box(g, 66, 0.05, 66, 0x8f8a82, 0, -0.035, 0);                       // plaza paving
  W.addSlot(3, { type: 'tree', pos: o(V(0, 0, 0)), scale: 11, hit: 5, marker: 3 });
  pineTree(g, 0, 0, 2.6, false);
  W.colliders.push(aabb(TOWN.x, TOWN.z, 4, 4));
  const cols = [0x9c4a3a, 0x4f6f8f, 0xc7a66b, 0x6f8f6a, 0x8e6a9e, 0xb07a4a, 0x7a8a99, 0xa65d5d];
  for (let side = 0; side < 4; side++) {
    [-23, -11.5, 11.5, 23].forEach((along, k) => {                    // gap in the middle of each side for the roads
      const w = 10, h = 7 + r() * 6, d = 8, rot = side * Math.PI / 2;
      const p = V(along, 0, -34).applyAxisAngle(Y, rot);
      const b = new THREE.Group(); b.position.copy(p); b.rotation.y = rot; g.add(b);
      box(b, w, h, d, cols[(side * 4 + k) % cols.length], 0, 0, 0);
      box(b, w + 0.4, 0.5, d + 0.4, PALETTE.snow, 0, h, 0);
      for (let fl = 1; fl * 3.2 < h - 1; fl++) for (let c = 0; c < 3; c++) box(b, 1.4, 1.4, 0.1, 0x1c2a40, -3.2 + c * 3.2, fl * 3.2 - 1.4, d / 2 + 0.02);
      box(b, 2.6, 2.4, 0.1, 0x2b1a12, -3, 0, d / 2 + 0.02);
      const wp = o(p.clone());
      W.addSlot(3, { type: 'shop', pos: wp, rotY: rot, w, h, d, seed: k + side });
      W.addSlot(3, { type: 'wreath', pos: wp.clone().add(V(-3, 3.1, d / 2 + 0.3).applyAxisAngle(Y, rot)), rotY: rot, scale: 2.4 });
      W.colliders.push(side % 2 ? aabb(wp.x, wp.z, d, w, 0.5) : aabb(wp.x, wp.z, w, d, 0.5));
    });
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.26, x = Math.cos(a) * 14, z = Math.sin(a) * 14;
    streetLamp(g, x, z);
    W.addSlot(3, { type: 'wreath', pos: o(V(x, 2.4, z)), rotY: -a + Math.PI / 2, scale: 1.8, hit: 0.7 });
    W.colliders.push(aabb(TOWN.x + x, TOWN.z + z, 0.2, 0.2, 0.15));
  }
  box(g, 5, 22, 5, 0x8b8178, 40, 0, -42); W.addSlot(3, { type: 'star', pos: o(V(40, 24.5, -42)), scale: 3 });       // clock tower
  box(g, 1.6, 1.6, 0.1, 0xffe9b0, 40, 17, -39.45, { emissive: 0.8 });
  box(g, 10, 9, 16, 0xb3a693, -34, 0, 50); box(g, 3, 18, 3, 0xb3a693, -34, 0, 40);                                // church
  W.addSlot(3, { type: 'star', pos: o(V(-34, 20.5, 40)), scale: 2.6 });
  box(g, 0.4, 3, 0.4, 0xeeeeee, 0, 0, -20); W.addSlot(3, { type: 'star', pos: o(V(0, 4.2, -20)), scale: 1.6 });     // star pole
  W.colliders.push(aabb(TOWN.x + 40, TOWN.z - 42, 5, 5, 0.4), aabb(TOWN.x - 34, TOWN.z + 50, 10, 16, 0.4), aabb(TOWN.x - 34, TOWN.z + 40, 3, 3, 0.4));

  // cocoa stall on the plaza
  box(g, 3, 1, 1.2, 0x7a4b2a, -18, 0, 20); box(g, 3.4, 0.15, 1.8, PALETTE.cranberry, -18, 2.3, 20);
  box(g, 0.1, 2.3, 0.1, 0x7a4b2a, -19.4, 0, 20.6); box(g, 0.1, 2.3, 0.1, 0x7a4b2a, -16.6, 0, 20.6);
  W.colliders.push(aabb(TOWN.x - 18, TOWN.z + 20, 3, 1.2, 0.3));

  // ice rink south of the square
  const RINK = V(0, 0, 66);
  const ice = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.06, 28), mat(0xbfe3ff, 1, 0.12));
  ice.scale.set(16, 1, 11); ice.position.set(RINK.x, 0, RINK.z); g.add(ice);
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    box(g, 3.7, 0.5, 0.3, PALETTE.snow, Math.cos(a) * 16.6, 0, RINK.z + Math.sin(a) * 11.6, { rotY: -a + Math.PI / 2 });
  }
  box(g, 5, 2.6, 3, 0x7a4b2a, -22, 0, 62); gableRoof(g, 5.6, 1.4, 3.8, 0x4a3a3a, -22, 2.6, 62);   // skate hut
  W.colliders.push(aabb(TOWN.x - 22, TOWN.z + 62, 5, 3, 0.4));
  streetLamp(g, -15, 78); streetLamp(g, 15, 78); streetLamp(g, -15, 54); streetLamp(g, 15, 54);

  const ring = (rad, n = 12) => Array.from({ length: n }, (_, i) => o(V(Math.cos(i / n * 6.283) * rad, 0, Math.sin(i / n * 6.283) * rad)));
  const rinkW = o(RINK.clone());
  W.npcs.push(
    { kind: 'walk', path: ring(21), speed: 1.2, phase: 0.0, seed: 21 },
    { kind: 'walk', path: ring(24), speed: 1.4, phase: 0.3, seed: 22 },
    { kind: 'walk', path: ring(26).reverse(), speed: 1.1, phase: 0.55, seed: 23 },
    { kind: 'walk', path: ring(19).reverse(), speed: 1.3, phase: 0.8, seed: 24 },
    { kind: 'walk', path: [o(V(-30, 0, 4)), o(V(30, 0, 4)), o(V(30, 0, -4)), o(V(-30, 0, -4))], speed: 1.3, phase: 0.1, seed: 25 },
    { kind: 'walk', path: [o(V(5, 0, 30)), o(V(5, 0, 48)), o(V(-5, 0, 48)), o(V(-5, 0, 30))], speed: 1.2, phase: 0.5, seed: 26 },
    { kind: 'idle', pos: o(V(-18, 0, 21.3)), yaw: Math.PI, seed: 27 },                                   // cocoa seller
    { kind: 'skate', center: rinkW, rx: 12, rz: 7.5, speed: 0.55, phase: 0, seed: 31 },
    { kind: 'skate', center: rinkW, rx: 9, rz: 5.5, speed: -0.7, phase: 2, seed: 32 },
    { kind: 'skate', center: rinkW, rx: 13, rz: 8.5, speed: 0.45, phase: 4, seed: 33, small: true },
    { kind: 'skate', center: rinkW, rx: 5, rz: 3.5, speed: 0.9, phase: 1, seed: 34, spin: true },
    { kind: 'skate', center: rinkW, rx: 10.5, rz: 6.5, speed: -0.5, phase: 5, seed: 35 },
  );
}

function buildCity(stat, W) {
  const r = rng(99);
  const cols = [0x3c4a5c, 0x5a5f6e, 0x2f3b48, 0x6b6f7a, 0x46505e, 0x7c7468];
  let i = 0;
  for (let gx = 0; gx < 6; gx++) for (const dz of [-51, -17, 17, 51]) {
    const x = 320 + gx * 34, z = ROAD_Z + dz;
    const w = 14 + r() * 5, d = 14 + r() * 5, h = 30 + r() * 60;
    box(stat, w, h, d, cols[i % cols.length], x, 0, z);
    for (let fl = 6; fl < h - 2; fl += 6) box(stat, w + 0.12, 0.3, d + 0.12, 0x222a33, x, fl, z);
    W.addSlot(4, { type: 'tower', pos: V(x, 0, z), w, h, d, seed: i });
    W.addSlot(4, { type: 'star', pos: V(x, h + 3, z), scale: 4, hit: 4, marker: 3 });
    W.colliders.push(aabb(x, z, w, d, 0.6));
    i++;
  }
  for (let k = 0; k < 7; k++) box(stat, 8, 0.05, 160, 0x30343a, 303 + k * 34, -0.032, ROAD_Z);      // cross streets
  for (const dz of [-34, 34]) box(stat, 216, 0.05, 8, 0x30343a, 405, -0.032, ROAD_Z + dz);
  for (let x = 304; x < 512; x += 17) { streetLamp(stat, x, ROAD_Z - 5.2); streetLamp(stat, x + 8, ROAD_Z + 5.2); }
  const loop = [V(300, 0, ROAD_Z - 5.6), V(512, 0, ROAD_Z - 5.6), V(512, 0, ROAD_Z + 5.6), V(300, 0, ROAD_Z + 5.6)];
  const block = [V(338, 0, ROAD_Z + 6), V(338, 0, ROAD_Z + 30), V(370, 0, ROAD_Z + 30), V(370, 0, ROAD_Z + 6)];
  for (let k = 0; k < 6; k++) W.npcs.push({ kind: 'walk', path: k % 2 ? [...loop].reverse() : loop, speed: 1.3 + (k % 3) * 0.15, phase: k / 6, seed: 40 + k });
  W.npcs.push({ kind: 'walk', path: block, speed: 1.3, phase: 0.2, seed: 47 }, { kind: 'walk', path: [...block].reverse(), speed: 1.2, phase: 0.6, seed: 48 });
}

function buildCountry(stat, dyn, W) {
  const r = rng(314);
  // smooth-shaded on purpose: flat shading on thousands of distant, edge-on
  // triangles yields zero-length derivative normals (NaN) that bloom smears everywhere
  const geo = new THREE.PlaneGeometry(640, 720, 64, 72); geo.rotateX(-Math.PI / 2); geo.translate(860, 0, ROAD_Z);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, ground(pos.getX(i), pos.getZ(i)));
  geo.computeVertexNormals();
  const terrain = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: PALETTE.snow, roughness: 0.9 }));
  terrain.userData.noBake = true;
  dyn.add(terrain);

  const N = AREAS[5].slots, spots = [];
  const houses = new THREE.InstancedMesh(G.box, mat(0x4a4038), N * 5);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
  let guard = 0;
  while (spots.length < N && guard++ < 5000) {
    const x = 590 + r() * 400, z = -250 + r() * 540;
    if (Math.abs(z - ROAD_Z) < 14 && x < 640) continue;
    if (spots.some(s => Math.hypot(s.x - x, s.z - z) < 48)) continue;
    spots.push({ x, z, size: 2.6 + r() * 1.8 });
  }
  spots.forEach((s, i) => {
    const y = ground(s.x, s.z);
    for (let k = 0; k < 5; k++) {
      const ka = k * 1.26 + i, kr = s.size * 1.6;
      m4.compose(V(s.x + Math.cos(ka) * kr, y + s.size * 0.3, s.z + Math.sin(ka) * kr), q, V(s.size * 0.6, s.size * 0.6, s.size * 0.6));
      houses.setMatrixAt(i * 5 + k, m4);
    }
    W.addSlot(5, { type: 'village', pos: V(s.x, y, s.z), size: s.size, seed: i, hit: s.size * 3, marker: s.size * 2 });
    W.colliders.push(aabb(s.x, s.z, s.size * 3.4, s.size * 3.4));
    if (i < 6) W.npcs.push({ kind: 'walk', path: [0, 1, 2, 3, 4, 5].map(k => V(s.x + Math.cos(k) * s.size * 4, 0, s.z + Math.sin(k) * s.size * 4)), speed: 1.2, phase: i / 6, seed: 60 + i });
  });
  dyn.add(houses);
  for (let i = 0; i < 170; i++) {
    const x = 560 + r() * 500, z = -300 + r() * 640;
    if (Math.abs(z - ROAD_Z) < 10 && x < 620) continue;
    if (x > 1030 && Math.abs(z - ROAD_Z) < 30) continue;
    if (spots.some(s => Math.hypot(s.x - x, s.z - z) < s.size * 4)) continue;
    pineTree(stat, x, z, 2 + r() * 2, true, ground(x, z));
  }
}

function buildLookout(stat, dyn, W) {
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(24, 27, 3, 36), mat(PALETTE.snow)); disc.position.set(LOOKOUT.x, LOOKOUT.y - 1.45, LOOKOUT.z); stat.add(disc);
  for (let i = 0; i < 14; i++) {
    const a = -1.3 + (i / 13) * 2.6;                                  // railing on the far (east) side
    box(stat, 0.3, 1.1, 0.3, PALETTE.cranberry, LOOKOUT.x + Math.cos(a) * 19.5, LOOKOUT.y, LOOKOUT.z + Math.sin(a) * 19.5);
  }
  box(stat, 0.5, 1.5, 0.5, 0x555555, LOOKOUT.x + 14, LOOKOUT.y, LOOKOUT.z - 5);                   // telescope
  box(stat, 2.2, 0.5, 0.5, 0xb8860b, LOOKOUT.x + 14.6, LOOKOUT.y + 1.5, LOOKOUT.z - 5);

  // the rest of the world, hanging in the sky beyond the edge, slowly turning
  const globe = new THREE.Group(); globe.position.set(1235, 115, ROAD_Z); globe.rotation.z = 0.35; globe.userData.noBake = true; dyn.add(globe);
  const R = 55;
  const sg = facet(new THREE.IcosahedronGeometry(R, 5));
  const colors = [], p = sg.attributes.position, c = new THREE.Color();
  const land = v => Math.sin(v.x * 0.07) * Math.cos(v.z * 0.06) + Math.sin(v.y * 0.08 + v.x * 0.03) * 0.8;
  for (let i = 0; i < p.count; i++) {
    const v = V(p.getX(i), p.getY(i), p.getZ(i));
    c.set(Math.abs(v.y) > R * 0.82 ? 0xf4f6f8 : land(v) > 0.15 ? 0x3f6b45 : 0x1d3f6e); colors.push(c.r, c.g, c.b);
  }
  sg.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  globe.add(new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })));
  const N = AREAS[6].slots, golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < N; i++) {
    const y = 0.9 - (i / (N - 1)) * 1.8, rad = Math.sqrt(1 - y * y), th = golden * i;
    const n = V(Math.cos(th) * rad, y, Math.sin(th) * rad);
    W.addSlot(6, { type: 'beacon', pos: n.clone().multiplyScalar(R + 0.4), quat: new THREE.Quaternion().setFromUnitVectors(Y, n), size: 4, seed: i, hit: 5.5, marker: 6, parent: globe });
  }
  W.globe = globe;
}

function buildGates(dyn, W) {
  const names = [AREAS[3].name, AREAS[4].name, AREAS[5].name, 'The Lookout'];
  GATES_X.forEach((x, i) => {
    const y = ground(x, ROAD_Z);
    const g = new THREE.Group(); g.position.set(x, y, ROAD_Z); g.userData.noBake = true; dyn.add(g);
    for (const s of [-1, 1]) {
      box(g, 0.5, 5.2, 0.5, PALETTE.cranberry, 0, 0, s * 6);
      box(g, 0.6, 0.4, 0.6, PALETTE.snow, 0, 5.2, s * 6);
      box(g, 1.2, 1.6, 26, PALETTE.pineDark, 0, 0, s * 20);            // hedge closing off the rest of the gap
    }
    box(g, 0.4, 0.5, 12.5, PALETTE.snow, 0, 4.6, 0);
    const barrier = new THREE.Group();
    for (let k = 0; k < 12; k++) box(barrier, 0.25, 0.35, 1, k % 2 ? PALETTE.snow : PALETTE.cranberry, 0, 1.0, -5.5 + k);
    g.add(barrier);
    W.gates.push({ after: i + 2, x, y, name: names[i], group: g, barrier });
  });
}

// ------------------------------------------------------------------ entry point
export function buildWorld() {
  const root = new THREE.Group(), stat = new THREE.Group(), dyn = new THREE.Group();
  root.add(stat, dyn);
  const W = {
    root, slots: [], colliders: [], doors: [], gates: [], npcs: [], globe: null,
    spawn: { pos: V(-8.5, 0, 1.8), yaw: Math.PI / 2 },
    lights: { room: V(-9.1, 2.2, 1.8), living: V(0, 2.3, 0.5) },
    addSlot(area, slot) { slot.area = area; slot.si = this.slots.filter(s => s.area === area).length; this.slots.push(slot); },
  };

  // flat snow from the house to the edge of the country (the country has its own terrain)
  const flat = new THREE.PlaneGeometry(820, 520); flat.rotateX(-Math.PI / 2);
  const snow = new THREE.Mesh(flat, mat(PALETTE.snow)); snow.position.set(140, -0.06, ROAD_Z); stat.add(snow);

  buildHome(stat, dyn, W);
  buildNeighborhood(stat, W);
  buildRoadsAndForest(stat);
  buildTown(stat, W);
  buildCity(stat, W);
  buildCountry(stat, dyn, W);
  buildLookout(stat, dyn, W);
  buildGates(dyn, W);
  bake(stat);

  AREAS.forEach((a, i) => {
    const n = W.slots.filter(s => s.area === i).length;
    if (n !== a.slots) throw new Error(`area ${a.id}: world has ${n} spots, economy expects ${a.slots}`);
  });
  return W;
}
