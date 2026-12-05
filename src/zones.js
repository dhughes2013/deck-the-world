// Procedural first-person scenes for each zone. Each builder returns:
// { group, slots[], spawn{pos,yaw}, bounds{minX,maxX,minZ,maxZ}, colliders[],
//   exit{pos,label}|null, outdoor, sky, speed, reach, eye, update?(dt,t) }
import * as THREE from 'three';
import { mat, PALETTE, GEOMETRY as G } from './decorations.js';
import { ZONES } from './economy.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// deterministic RNG so every visit to a zone looks the same
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function box(parent, w, h, d, color, x, y, z, opts = {}) {
  const m = new THREE.Mesh(G.box, opts.material ?? mat(color, opts.emissive ? 1 : 0, opts.emissive ?? 1));
  m.scale.set(w, h, d);
  m.position.set(x, y + h / 2, z);
  if (opts.rotY) m.rotation.y = opts.rotY;
  parent.add(m);
  return m;
}
const collider = (x, z, w, d, pad = 0) => ({ minX: x - w / 2 - pad, maxX: x + w / 2 + pad, minZ: z - d / 2 - pad, maxZ: z + d / 2 + pad });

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

function nightWindow(parent, w, h, x, y, z, rotY = 0) {
  const g = new THREE.Group();
  box(g, w + 0.12, h + 0.12, 0.06, PALETTE.cream, 0, -0.06, 0);
  box(g, w, h, 0.08, 0x223a63, 0, 0, 0, { emissive: 0.5 });
  box(g, 0.04, h, 0.1, PALETTE.cream, 0, 0, 0);
  box(g, w, 0.04, 0.1, PALETTE.cream, 0, h / 2 - 0.02, 0);
  g.position.set(x, y, z); g.rotation.y = rotY;
  parent.add(g);
  return g;
}

function door(parent, x, z, rotY, color = 0x5b2c1d) {
  const g = new THREE.Group();
  box(g, 0.95, 2.05, 0.08, color, 0, 0, 0);
  box(g, 1.1, 0.08, 0.12, PALETTE.cream, 0, 2.05, 0);
  const knob = new THREE.Mesh(G.ball, mat(PALETTE.gold, 1, 0.4)); knob.scale.setScalar(0.04); knob.position.set(0.35, 1, 0.07); g.add(knob);
  g.position.set(x, 0, z); g.rotation.y = rotY;
  parent.add(g);
  return g;
}

function snowGround(parent, size, color = PALETTE.snow) {
  const g = new THREE.PlaneGeometry(size, size, 1, 1); g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, mat(color)); parent.add(m); return m;
}

// ---------------------------------------------------------------- room
function room() {
  const group = new THREE.Group();
  const W = 5, D = 4, H = 2.6;
  box(group, W, 0.05, D, 0x6b4a33, 0, -0.05, 0);                    // floor
  box(group, 2.4, 0.02, 1.6, 0x2f6b5a, 0.3, 0, 0.2);                  // rug
  box(group, W, 0.05, D, 0xe8dcc5, 0, H, 0);                          // ceiling
  box(group, W, H, 0.05, 0xb9cfc4, 0, 0, -D / 2);                     // walls
  box(group, W, H, 0.05, 0xb9cfc4, 0, 0, D / 2);
  box(group, 0.05, H, D, 0xc7d8cf, -W / 2, 0, 0);
  box(group, 0.05, H, D, 0xc7d8cf, W / 2, 0, 0);
  nightWindow(group, 1.3, 1.1, 0.2, 1.0, -D / 2 + 0.04);
  // bed (+x)
  box(group, 1.1, 0.45, 2.0, 0x8a5a3b, 1.85, 0, -0.6);
  box(group, 1.0, 0.15, 1.9, 0xeeeeee, 1.85, 0.45, -0.6);
  box(group, 1.0, 0.12, 1.2, 0x3d6e9e, 1.85, 0.6, -0.3);
  box(group, 1.1, 0.9, 0.08, 0x8a5a3b, 1.85, 0, -1.6);
  box(group, 1.1, 0.6, 0.08, 0x8a5a3b, 1.85, 0, 0.4);
  // desk (-x)
  box(group, 0.7, 0.75, 1.3, 0x9b6b43, -2.1, 0, -0.6);
  box(group, 0.5, 0.45, 0.5, 0x3a3a3a, -1.55, 0, -0.6);               // chair
  box(group, 0.3, 0.02, 0.4, 0xffffff, -2.15, 0.75, -0.9);            // paper
  box(group, 0.08, 0.5, 0.08, 0x333333, -2.25, 0.75, -0.2);          // lamp
  box(group, 0.25, 0.15, 0.25, 0xffe2a0, -2.25, 1.25, -0.2, { emissive: 1.2 });
  // shelf + ceiling lamp
  box(group, 0.3, 1.4, 0.9, 0x9b6b43, -2.3, 0, 1.3);
  const lamp = new THREE.Mesh(G.ball, mat(0xfff1cc, 1, 0.8)); lamp.scale.setScalar(0.18); lamp.position.set(0, H - 0.25, 0); group.add(lamp);
  door(group, 1.3, D / 2 - 0.04, Math.PI);

  const slots = [
    { type: 'lights', a: V(-0.55, 1.68, -D / 2 + 0.1), b: V(0.95, 1.68, -D / 2 + 0.1), sag: 0.12 },
    { type: 'tree', pos: V(-2.05, 0.75, -1.05), scale: 0.55 },
    { type: 'stocking', pos: V(1.85, 0.6, 0.47), rotY: 0 },
    { type: 'wreath', pos: V(1.3, 1.5, D / 2 - 0.12), rotY: Math.PI },
    { type: 'garland', a: V(-W / 2 + 0.08, 2.35, -1.8), b: V(-W / 2 + 0.08, 2.35, 1.8), sag: 0.3 },
    { type: 'ornament', pos: V(-0.9, H - 0.05, -1.2), scale: 0.8 },
  ];
  return {
    group, slots, outdoor: false, speed: 2.4, reach: 4.5, eye: 1.55,
    spawn: { pos: V(0, 0, 0.8), yaw: 0 },
    bounds: { minX: -W / 2 + 0.3, maxX: W / 2 - 0.3, minZ: -D / 2 + 0.3, maxZ: D / 2 - 0.3 },
    colliders: [collider(1.85, -0.6, 1.1, 2.0, 0.2), collider(-2.1, -0.6, 0.7, 1.3, 0.2), collider(-2.3, 1.3, 0.3, 0.9, 0.2)],
    exit: { pos: V(1.3, 0, D / 2 - 0.25), label: 'Out to the hallway' },
    light: { ambient: 0.55, warm: [0, 2.2, 0] },
  };
}

// ---------------------------------------------------------------- house
function house() {
  const group = new THREE.Group();
  const W = 14, D = 10, H = 2.8;
  box(group, W, 0.05, D, 0x7a5236, 0, -0.05, 0);
  box(group, W, 0.05, D, 0xe8dcc5, 0, H, 0);
  box(group, W, H, 0.05, 0xd8c8a8, 0, 0, -D / 2);
  box(group, W, H, 0.05, 0xd8c8a8, 0, 0, D / 2);
  box(group, 0.05, H, D, 0xcbb994, -W / 2, 0, 0);
  box(group, 0.05, H, D, 0xcbb994, W / 2, 0, 0);
  box(group, 4, 0.02, 3, 0x8c2f2a, 1, 0, 0);                          // rug
  // fireplace on back wall
  box(group, 2.4, 1.3, 0.6, 0x8c6a5a, 1, 0, -D / 2 + 0.3);
  box(group, 1.2, 0.8, 0.62, 0x1a1210, 1, 0, -D / 2 + 0.3);
  box(group, 1.0, 0.35, 0.3, 0xff7a2a, 1, 0, -D / 2 + 0.45, { emissive: 2 });
  box(group, 2.8, 0.12, 0.75, 0x6b4a33, 1, 1.3, -D / 2 + 0.35);      // mantel
  box(group, 1.6, 1.4, 0.3, 0x6b4a33, 1, 1.42, -D / 2 + 0.15);       // chimney breast
  // sofa
  box(group, 3, 0.45, 1, 0x3b5d7a, 1, 0, 2); box(group, 3, 0.5, 0.25, 0x3b5d7a, 1, 0.45, 2.4);
  box(group, 1.2, 0.4, 0.7, 0x6b4a33, 1, 0, 0.6);                    // coffee table
  // staircase in the -x,-z corner
  for (let i = 0; i < 8; i++) box(group, 1.2, 0.3 * (i + 1), 0.35, 0x8a5a3b, -W / 2 + 0.7, 0, 1.5 - i * 0.35);
  box(group, 0.06, 1, 2.9, 0x5b3a22, -W / 2 + 1.35, 1.1, 0.25);      // rail
  // kitchen counter on the +x side
  box(group, 0.7, 0.9, 4, 0xe6e1d6, W / 2 - 0.4, 0, -1.5);
  box(group, 0.72, 0.05, 4.02, 0x555555, W / 2 - 0.4, 0.9, -1.5);
  nightWindow(group, 1.4, 1.2, -W / 2 + 0.04, 1.1, -3, Math.PI / 2);
  nightWindow(group, 1.4, 1.2, W / 2 - 0.04, 1.1, 2.5, -Math.PI / 2);
  nightWindow(group, 1.4, 1.2, -2.5, 1.1, D / 2 - 0.04, Math.PI);
  nightWindow(group, 1.4, 1.2, 4.5, 1.1, D / 2 - 0.04, Math.PI);
  door(group, 1, D / 2 - 0.04, Math.PI, 0x8c2f2a);

  const mz = -D / 2 + 0.62;
  const slots = [
    { type: 'tree', pos: V(-4.6, 0, -3.6), scale: 2.2 },
    { type: 'garland', a: V(-0.35, 1.45, mz), b: V(2.35, 1.45, mz), sag: 0.2 },
    { type: 'stocking', pos: V(0.3, 1.4, mz + 0.05) },
    { type: 'stocking', pos: V(1.0, 1.4, mz + 0.05) },
    { type: 'stocking', pos: V(1.7, 1.4, mz + 0.05) },
    { type: 'wreath', pos: V(1, 2.35, D / 2 - 0.1), rotY: Math.PI, scale: 1.2 },
    { type: 'lights', a: V(-W / 2 + 0.1, 1.95, -3.75), b: V(-W / 2 + 0.1, 1.95, -2.25) },
    { type: 'lights', a: V(W / 2 - 0.1, 1.95, 1.75), b: V(W / 2 - 0.1, 1.95, 3.25) },
    { type: 'lights', a: V(-3.25, 1.95, D / 2 - 0.1), b: V(-1.75, 1.95, D / 2 - 0.1) },
    { type: 'lights', a: V(3.75, 1.95, D / 2 - 0.1), b: V(5.25, 1.95, D / 2 - 0.1) },
    { type: 'candle', pos: V(-W / 2 + 0.15, 0.5, -3), hit: 0.3 },
    { type: 'candle', pos: V(W / 2 - 0.15, 0.5, 2.5), hit: 0.3 },
    { type: 'mistletoe', pos: V(1, H - 0.05, 3.9), scale: 1.2 },
    { type: 'lights', a: V(-W / 2 + 1.35, 2.15, 1.7), b: V(-W / 2 + 1.35, 2.15, -1.2), sag: 0.15 },
  ];
  return {
    group, slots, outdoor: false, speed: 3.2, reach: 6, eye: 1.6,
    spawn: { pos: V(-4.8, 0, 2.6), yaw: -Math.PI / 2 },
    bounds: { minX: -W / 2 + 0.35, maxX: W / 2 - 0.35, minZ: -D / 2 + 0.35, maxZ: D / 2 - 0.35 },
    colliders: [
      collider(1, -D / 2 + 0.3, 2.8, 0.8, 0.2), collider(1, 2.1, 3, 1.2, 0.2), collider(1, 0.6, 1.2, 0.7, 0.2),
      collider(-W / 2 + 0.7, 0.25, 1.3, 2.9, 0.2), collider(W / 2 - 0.4, -1.5, 0.7, 4, 0.2), collider(-4.6, -3.6, 1.6, 1.6, 0),
    ],
    exit: { pos: V(1, 0, D / 2 - 0.35), label: 'Out the front door' },
    light: { ambient: 0.5, warm: [1, 1, -3.5] },
  };
}

// ------------------------------------------------- outdoor helpers
function cottage(parent, x, z, facing, color, r) {
  // facing: +1 => door faces +z, -1 => door faces -z
  const g = new THREE.Group();
  const w = 7 + r() * 2, d = 6, h = 3.2 + r() * 0.8;
  box(g, w, h, d, color, 0, 0, 0);
  gableRoof(g, w + 0.6, 2.2, d + 0.8, 0x4a3a3a, 0, h, 0);
  box(g, w + 0.6, 0.15, d + 0.8, PALETTE.snow, 0, h + 2.0, 0, { material: mat(PALETTE.snow) }).scale.set(w + 0.6, 0.15, 0.6);
  door(g, -1.2, d / 2 + 0.03, 0);
  nightWindow(g, 1.2, 1.0, 1.6, 1.2, d / 2 + 0.02);
  box(g, 1.2, 1.6, 0.4, 0x6b5a5a, w / 2 - 1.2, h + 0.6, -0.5);       // chimney
  g.position.set(x, 0, z);
  g.rotation.y = facing > 0 ? 0 : Math.PI;
  parent.add(g);
  const toWorld = v => v.clone().applyAxisAngle(V(0, 1, 0), g.rotation.y).add(g.position);
  const f = d / 2 + 0.12;
  const slots = [
    { type: 'lights', a: toWorld(V(-w / 2 - 0.3, h + 0.02, d / 2 + 0.42)), b: toWorld(V(w / 2 + 0.3, h + 0.02, d / 2 + 0.42)), density: 3, sag: 0.2, bulb: 0.07 },
    { type: 'wreath', pos: toWorld(V(-1.2, 1.45, f)), rotY: g.rotation.y, scale: 1.4 },
    { type: 'candle', pos: toWorld(V(1.6, 0.65, f + 0.04)), rotY: g.rotation.y, scale: 1.6, hit: 0.5 },
    r() > 0.5
      ? { type: 'snowman', pos: toWorld(V(2.8, 0, d / 2 + 3)), scale: 1 }
      : { type: 'tree', pos: toWorld(V(2.8, 0, d / 2 + 3)), scale: 2.6 },
  ];
  return { slots, collider: collider(x, z, (w + 0.6), d + 0.8, 0.3) };
}

function streetLamp(parent, x, z) {
  box(parent, 0.15, 3.6, 0.15, 0x2b2b2b, x, 0, z);
  box(parent, 0.4, 0.3, 0.4, 0xffe3a0, x, 3.6, z, { emissive: 1.6 });
}

function pineTree(parent, x, z, s = 1, snow = true) {
  const g = new THREE.Group();
  const t = new THREE.Mesh(G.cyl, mat(PALETTE.wood)); t.scale.set(0.2 * s, 1 * s, 0.2 * s); t.position.y = 0.5 * s; g.add(t);
  [[1.4, 1.6, 1.4], [1.1, 1.4, 2.3], [0.7, 1.2, 3.1]].forEach(([r, h, y]) => {
    const c = new THREE.Mesh(G.cone, mat(PALETTE.pineDark)); c.scale.set(r * s, h * s, r * s); c.position.y = y * s; g.add(c);
    if (snow) { const sn = new THREE.Mesh(G.cone, mat(PALETTE.snow)); sn.scale.set(r * s * 0.55, h * s * 0.35, r * s * 0.55); sn.position.y = (y + h * 0.35) * s; g.add(sn); }
  });
  g.position.set(x, 0, z); parent.add(g); return g;
}

// ---------------------------------------------------------- neighborhood
function neighborhood() {
  const group = new THREE.Group();
  const r = rng(7);
  snowGround(group, 220);
  box(group, 110, 0.02, 8, 0x3a3f47, 5, 0, 0);                      // road
  for (let x = -45; x < 55; x += 6) box(group, 2.2, 0.03, 0.18, 0xe8e2d0, x, 0, 0);
  box(group, 110, 0.06, 2, 0xb8b8b8, 5, 0, -5); box(group, 110, 0.06, 2, 0xb8b8b8, 5, 0, 5);
  const colors = [0xb35a3c, 0x5f7f99, 0xd9c7a0, 0x7f9a6e, 0xa36b8f, 0xc98f4a, 0x8a9aa6];
  const slots = [], colliders = [];
  // your own house (already decorated, as a reward) behind spawn
  const mine = cottage(group, -38, -13, 1, 0xd2b48c, rng(1));
  mine.slots.forEach(s => { const g = buildStatic(s); if (g) group.add(g); });
  colliders.push(mine.collider);
  const spots = [[-22, -13, 1], [-6, -13, 1], [10, -13, 1], [26, -13, 1], [-14, 13, -1], [2, 13, -1], [18, 13, -1]];
  spots.forEach(([x, z, f], i) => { const c = cottage(group, x, z, f, colors[i], r); slots.push(...c.slots); colliders.push(c.collider); });
  for (let x = -40; x <= 45; x += 16) { streetLamp(group, x, -4.4); streetLamp(group, x + 8, 4.4); }
  for (let i = 0; i < 40; i++) {
    const x = -60 + r() * 130, z = (r() > 0.5 ? 1 : -1) * (22 + r() * 30);
    pineTree(group, x, z, 0.8 + r() * 1.2);
  }
  // signpost toward town
  box(group, 0.2, 2.4, 0.2, PALETTE.wood, 46, 0, -3.5);
  return {
    group, slots, outdoor: true, speed: 6, reach: 14, eye: 1.65,
    spawn: { pos: V(-38, 0, -4), yaw: -Math.PI / 2 },
    bounds: { minX: -48, maxX: 50, minZ: -24, maxZ: 24 },
    colliders,
    exit: { pos: V(48, 0, 0), label: 'Road into town' },
    sky: 'night',
  };
}

// helper: pre-built decoration for "already done" scenery
import { buildDecoration } from './decorations.js';
function buildStatic(slot) { return buildDecoration(slot); }

// ------------------------------------------------------------------ town
function town() {
  const group = new THREE.Group();
  const r = rng(21);
  snowGround(group, 400);
  box(group, 64, 0.04, 64, 0x8f8a82, 0, 0, 0);                       // plaza paving
  box(group, 140, 0.03, 8, 0x3a3f47, 0, 0, 40);                      // ring road
  const slots = [], colliders = [];
  // big bare tree in the middle (one slot, huge)
  slots.push({ type: 'tree', pos: V(0, 0, 0), scale: 11, hit: 5, marker: 3 });
  pineTree(group, 0, 0, 2.6, false);
  colliders.push(collider(0, 0, 6, 6));
  // shops around the square: 4 sides x 4 buildings
  const cols = [0x9c4a3a, 0x4f6f8f, 0xc7a66b, 0x6f8f6a, 0x8e6a9e, 0xb07a4a, 0x7a8a99, 0xa65d5d];
  for (let side = 0; side < 4; side++) {
    for (let k = 0; k < 4; k++) {
      const along = -21 + k * 14, w = 11, h = 7 + r() * 6, d = 8;
      const rot = side * Math.PI / 2;
      const local = V(along, 0, -34);
      const p = local.clone().applyAxisAngle(V(0, 1, 0), rot);
      const g = new THREE.Group(); g.position.copy(p); g.rotation.y = rot; group.add(g);
      box(g, w, h, d, cols[(side * 4 + k) % cols.length], 0, 0, 0);
      box(g, w + 0.4, 0.5, d + 0.4, PALETTE.snow, 0, h, 0);
      for (let fl = 1; fl * 3.2 < h - 1; fl++) for (let c = 0; c < 3; c++) box(g, 1.4, 1.4, 0.1, 0x1c2a40, -3.5 + c * 3.5, fl * 3.2 - 1.4, d / 2 + 0.02);
      box(g, 3, 2.4, 0.1, 0x2b1a12, -3, 0, d / 2 + 0.02);
      const n = V(0, 0, 1).applyAxisAngle(V(0, 1, 0), rot);
      const front = p.clone().add(n.clone().multiplyScalar(d / 2 + 0.05));
      slots.push({ type: 'facade', pos: front, rotY: rot, w: w - 0.4, h: h - 0.2, density: 1.4, bulb: 0.09, floor: 3.2, seed: k + side });
      slots.push({ type: 'wreath', pos: front.clone().add(V(0, 3, 0)).add(V(-3, 0, 0).applyAxisAngle(V(0, 1, 0), rot)), rotY: rot, scale: 2.4 });
      const c = V(along, 0, -34).applyAxisAngle(V(0, 1, 0), rot);
      const ww = side % 2 ? d : w, dd = side % 2 ? w : d;
      colliders.push(collider(c.x, c.z, ww, dd, 0.5));
    }
  }
  // lampposts around the plaza, each gets a wreath
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, x = Math.cos(a) * 14, z = Math.sin(a) * 14;
    streetLamp(group, x, z);
    slots.push({ type: 'wreath', pos: V(x, 2.4, z), rotY: -a + Math.PI / 2, scale: 1.8, hit: 0.7 });
  }
  // clock tower + church + gazebo get stars
  box(group, 5, 22, 5, 0x8b8178, 46, 0, -46); slots.push({ type: 'star', pos: V(46, 24.5, -46), scale: 3 });
  box(group, 10, 9, 16, 0xb3a693, -48, 0, 46); box(group, 3, 18, 3, 0xb3a693, -48, 0, 36); slots.push({ type: 'star', pos: V(-48, 20.5, 36), scale: 2.6 });
  box(group, 0.4, 3, 0.4, 0xeeeeee, 0, 0, -18);
  slots.push({ type: 'star', pos: V(0, 4.2, -18), scale: 1.6 });
  for (let i = 0; i < 50; i++) { const a = r() * Math.PI * 2, d = 75 + r() * 60; pineTree(group, Math.cos(a) * d, Math.sin(a) * d, 1.4 + r()); }
  return {
    group, slots, outdoor: true, speed: 9, reach: 40, eye: 1.7,
    spawn: { pos: V(0, 0, 26), yaw: 0 },
    bounds: { minX: -60, maxX: 60, minZ: -60, maxZ: 60 },
    colliders,
    exit: { pos: V(0, 0, 55), label: 'Train to the city' },
    sky: 'night',
  };
}

// ------------------------------------------------------------------ city
function city() {
  const group = new THREE.Group();
  const r = rng(99);
  snowGround(group, 900, 0xd9dde3);
  const slots = [], colliders = [];
  const cols = [0x3c4a5c, 0x5a5f6e, 0x2f3b48, 0x6b6f7a, 0x46505e, 0x7c7468];
  const spacing = 34;
  let i = 0;
  for (let gx = -2; gx <= 3; gx++) for (let gz = -2; gz <= 2; gz++) {
    const x = gx * spacing - spacing / 2, z = gz * spacing;
    const w = 14 + r() * 6, d = 14 + r() * 6, h = 30 + r() * 70;
    box(group, w, h, d, cols[i % cols.length], x, 0, z);
    for (let fl = 4; fl < h - 2; fl += 4) {
      box(group, w + 0.1, 0.25, d + 0.1, 0x222a33, x, fl, z);
    }
    // three slots per tower: front lights, back lights, rooftop star
    slots.push({ type: 'facade', pos: V(x, 0, z + d / 2 + 0.06), rotY: 0, w: w - 0.6, h: h - 0.4, density: 0.7, bulb: 0.35, floor: 4, seed: i });
    slots.push({ type: 'facade', pos: V(x, 0, z - d / 2 - 0.06), rotY: Math.PI, w: w - 0.6, h: h - 0.4, density: 0.7, bulb: 0.35, floor: 4, seed: i + 3 });
    slots.push({ type: 'star', pos: V(x, h + 3, z), scale: 4, hit: 4 });
    colliders.push(collider(x, z, w, d, 0.6));
    i++;
  }
  // roads
  for (let gx = -2; gx <= 4; gx++) box(group, 9, 0.03, 220, 0x30343a, gx * spacing - spacing, 0, 0);
  for (let gz = -2; gz <= 3; gz++) box(group, 240, 0.03, 9, 0x30343a, 0, 0, gz * spacing - spacing / 2);
  return {
    group, slots, outdoor: true, speed: 16, reach: 160, eye: 1.7,
    spawn: { pos: V(-spacing * 2, 0, 92), yaw: 0 },
    bounds: { minX: -110, maxX: 130, minZ: -100, maxZ: 100 },
    colliders,
    exit: { pos: V(122, 0, spacing / 2 - spacing / 2), label: 'Highway to the countryside' },
    sky: 'night',
  };
}

// --------------------------------------------------------------- country
function country() {
  const group = new THREE.Group();
  const r = rng(314);
  const S = 900;
  const geo = new THREE.PlaneGeometry(S, S, 90, 90); geo.rotateX(-Math.PI / 2);
  const height = (x, z) => Math.sin(x * 0.012) * 9 + Math.cos(z * 0.015) * 8 + Math.sin((x + z) * 0.03) * 3;
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, height(pos.getX(i), pos.getZ(i)));
  geo.computeVertexNormals();
  // smooth-shaded on purpose: flat shading on thousands of distant, edge-on
  // triangles yields zero-length derivative normals (NaN) that bloom smears everywhere
  group.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: PALETTE.snow, roughness: 0.9 })));
  const slots = [];
  // dark village clusters (instanced), the slot lights them up
  const houses = new THREE.InstancedMesh(G.box, mat(0x4a4038), 150 * 5);
  const m4 = new THREE.Matrix4();
  let hi = 0;
  for (let i = 0; i < 150; i++) {
    const a = r() * Math.PI * 2, d = 40 + Math.sqrt(r()) * 380;
    const x = Math.cos(a) * d, z = Math.sin(a) * d, y = height(x, z);
    const size = 2.5 + r() * 2;
    for (let k = 0; k < 5; k++) {
      const ka = k * 1.26 + i, kr = size * 1.6;
      m4.compose(V(x + Math.cos(ka) * kr, y + size * 0.3, z + Math.sin(ka) * kr), new THREE.Quaternion(), V(size * 0.6, size * 0.6, size * 0.6));
      houses.setMatrixAt(hi++, m4);
    }
    slots.push({ type: 'village', pos: V(x, y, z), size, seed: i, hit: size * 3, marker: size * 2.4 });
  }
  group.add(houses);
  for (let i = 0; i < 160; i++) { const x = (r() - 0.5) * 800, z = (r() - 0.5) * 800; if (Math.hypot(x, z) < 40) continue; pineTree(group, x, z, 2 + r() * 2).position.y = height(x, z); }
  return {
    group, slots, outdoor: true, speed: 40, reach: 700, eye: 2,
    spawn: { pos: V(0, 0, 0), yaw: 0 },
    ground: height,
    bounds: { minX: -430, maxX: 430, minZ: -430, maxZ: 430 },
    colliders: [],
    exit: { pos: V(0, 0, -420), label: 'Sleigh to the North Pole lookout' },
    sky: 'night',
  };
}

// ----------------------------------------------------------------- world
function world() {
  const group = new THREE.Group();
  const r = rng(2025);
  // snowy observation platform at the North Pole
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(30, 32, 2, 40), mat(PALETTE.snow)); disc.position.y = -1; group.add(disc);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; box(group, 0.3, 1.1, 0.3, 0xc0392b, Math.cos(a) * 28.5, 0, Math.sin(a) * 28.5); }
  // the globe, slowly turning
  const globe = new THREE.Group(); globe.position.set(0, 42, -95); globe.rotation.z = 0.35; group.add(globe);
  const R = 34;
  const sg = new THREE.IcosahedronGeometry(R, 5);
  const colors = [];
  const land = (v) => Math.sin(v.x * 0.11) * Math.cos(v.z * 0.09) + Math.sin(v.y * 0.13 + v.x * 0.05) * 0.8;
  const p = sg.attributes.position, c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const v = V(p.getX(i), p.getY(i), p.getZ(i));
    const isLand = land(v) > 0.15, polar = Math.abs(v.y) > R * 0.82;
    c.set(polar ? 0xf4f6f8 : isLand ? 0x3f6b45 : 0x1d3f6e); colors.push(c.r, c.g, c.b);
  }
  sg.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  globe.add(new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 })));
  const slots = [];
  const N = ZONES[6].slots, golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 2 * 0.9 - 0.05, rad = Math.sqrt(1 - y * y), th = golden * i;
    const n = V(Math.cos(th) * rad, y, Math.sin(th) * rad);
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), n);
    slots.push({ type: 'beacon', pos: n.clone().multiplyScalar(R + 0.2), quat: q, size: 1.2, seed: i, hit: 2.4, marker: 2.2, parent: globe });
  }
  // stars
  const sp = []; for (let i = 0; i < 1500; i++) { const v = V(r() - 0.5, r() * 0.8 + 0.05, r() - 0.5).normalize().multiplyScalar(600 + r() * 200); sp.push(v.x, v.y, v.z); }
  const sgeo = new THREE.BufferGeometry(); sgeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  group.add(new THREE.Points(sgeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false })));
  return {
    group, slots, outdoor: true, speed: 8, reach: 260, eye: 1.7,
    spawn: { pos: V(0, 0, 18), yaw: 0 }, pitch: 0.35,
    bounds: { minX: -27, maxX: 27, minZ: -27, maxZ: 27 }, radius: 27,
    colliders: [], exit: null, sky: 'space', globe,
    update(dt) { globe.rotation.y += dt * 0.06; },
  };
}

const BUILDERS = [room, house, neighborhood, town, city, country, world];

export function buildZone(i) {
  const z = BUILDERS[i]();
  if (z.slots.length !== ZONES[i].slots) throw new Error(`zone ${ZONES[i].id}: ${z.slots.length} slots, economy expects ${ZONES[i].slots}`);
  return z;
}
