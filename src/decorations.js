// Low-poly decoration meshes, the "ghost" markers shown on empty spots,
// and bake(): merges a group's meshes by material so the big open world
// stays at a sane number of draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TOOLS, TYPE_TOOL } from './economy.js';

export const PALETTE = {
  pine: 0x1f5a3f, pineDark: 0x163d2c, cranberry: 0xc0392b, gold: 0xf2c14e,
  snow: 0xf4efe6, wood: 0x7a4b2a, cream: 0xefe3c8, silver: 0xcfd8dc,
};
const BULBS = [0xff5a4e, 0xffd166, 0x5ad1a0, 0x6fb6ff, 0xff8fd8];

const matCache = new Map();
export function mat(color, emissive = 0, intensity = 1) {
  const key = `${color}|${emissive}|${intensity}`;
  if (!matCache.has(key)) {
    // No flatShading: it derives normals per pixel, which turns into NaN on
    // sub-pixel triangles and bloom then smears that over the whole screen.
    // The faceted look comes from facet() baking face normals into geometry.
    matCache.set(key, new THREE.MeshStandardMaterial({
      color, roughness: 0.85, metalness: 0,
      emissive: emissive ? color : 0x000000, emissiveIntensity: emissive ? intensity : 0,
    }));
  }
  return matCache.get(key);
}
const glow = (c, i = 2.2) => mat(c, 1, i);

/** Give a geometry hard, per-face normals (the low-poly look) without shader tricks. */
export function facet(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  return g;
}

const G = {
  bulb: facet(new THREE.SphereGeometry(1, 5, 3)),
  cone: facet(new THREE.ConeGeometry(1, 1, 7)),
  cyl: facet(new THREE.CylinderGeometry(1, 1, 1, 7)),
  box: new THREE.BoxGeometry(1, 1, 1),
  ball: facet(new THREE.IcosahedronGeometry(1, 1)),
};

function starGeometry(r = 1) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2, rr = i % 2 ? r * 0.45 : r;
    i ? s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: r * 0.25, bevelEnabled: false });
  g.translate(0, 0, -r * 0.125);
  return facet(g);
}
G.star = starGeometry(1);

function mesh(geo, m, sx = 1, sy = sx, sz = sx) {
  const o = new THREE.Mesh(geo, m);
  o.scale.set(sx, sy, sz);
  return o;
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** String of bulbs from a to b (local space), sagging by `sag`. */
function bulbString(a, b, count, sag = 0.12, size = 0.035) {
  const g = new THREE.Group();
  const mid = a.clone().lerp(b, 0.5); mid.y -= sag;
  const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, sag ? 8 : 1, size * 0.18, 3), mat(0x14301f)));
  for (let i = 0; i < count; i++) {
    const p = curve.getPoint((i + 0.5) / count);
    const bl = mesh(G.bulb, glow(BULBS[i % BULBS.length], 2.6), size, size * 1.3, size);
    bl.position.copy(p).y -= size;
    g.add(bl);
  }
  return g;
}

/** Lights all the way round a w x d rectangle at height y (local space). */
function lightLoop(w, d, y, density, bulb, sag = 0) {
  const g = new THREE.Group();
  const c = [V(-w / 2, y, d / 2), V(w / 2, y, d / 2), V(w / 2, y, -d / 2), V(-w / 2, y, -d / 2)];
  for (let i = 0; i < 4; i++) {
    const a = c[i], b = c[(i + 1) % 4];
    g.add(bulbString(a, b, Math.max(3, Math.round(a.distanceTo(b) * density)), sag, bulb));
  }
  return g;
}

/** Warm lit windows on the +z face of a w x h wall, placed at z. */
function litWindows(g, w, h, z, floor, seed, rotY = 0) {
  const face = new THREE.Group(); face.rotation.y = rotY;
  const rows = Math.max(1, Math.floor(h / floor) - 1);
  for (let r = 0; r < rows; r++) for (let k = 0; k < 4; k++) {
    if ((r * 7 + k * 3 + seed) % 3 === 0) continue;
    const win = mesh(G.box, glow(0xffd58a, 0.6), w / 6, floor * 0.35, 0.06);
    win.position.set(-w / 2 + (w / 4) * (k + 0.5), (r + 1) * floor, z);
    face.add(win);
  }
  g.add(face);
}

const BUILD = {
  tree() {
    const g = new THREE.Group();
    const trunk = mesh(G.cyl, mat(PALETTE.wood), 0.08, 0.15, 0.08); trunk.position.y = 0.075; g.add(trunk);
    [[0.42, 0.45, 0.33], [0.33, 0.38, 0.58], [0.22, 0.32, 0.8]].forEach(([r, hh, y]) => {
      const c = mesh(G.cone, mat(PALETTE.pine), r, hh, r); c.position.y = y; g.add(c);
    });
    for (let i = 0; i < 14; i++) {
      const y = 0.25 + (i / 14) * 0.6, r = 0.4 * (1 - (y - 0.15) / 0.9) + 0.03, a = i * 2.4;
      const b = mesh(G.bulb, glow(BULBS[i % BULBS.length], 2.4), 0.035);
      b.position.set(Math.cos(a) * r, y, Math.sin(a) * r); g.add(b);
    }
    const star = mesh(G.star, glow(PALETTE.gold, 3), 0.09); star.position.y = 1.02; g.add(star);
    return g;
  },
  lights(slot) {
    const len = slot.a.distanceTo(slot.b);
    return bulbString(slot.a, slot.b, Math.max(4, Math.round(len * (slot.density ?? 6))), slot.sag ?? len * 0.06, slot.bulb ?? 0.035);
  },
  garland(slot) {
    const g = new THREE.Group();
    const len = slot.a.distanceTo(slot.b);
    const mid = slot.a.clone().lerp(slot.b, 0.5); mid.y -= slot.sag ?? len * 0.12;
    const curve = new THREE.QuadraticBezierCurve3(slot.a, mid, slot.b);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, slot.thick ?? 0.05, 5), mat(PALETTE.pine)));
    const n = Math.max(3, Math.round(len * 3));
    for (let i = 0; i < n; i++) {
      const b = mesh(G.ball, i % 2 ? glow(PALETTE.gold, 1.6) : mat(PALETTE.cranberry), (slot.thick ?? 0.05) * 0.9);
      b.position.copy(curve.getPoint((i + 0.5) / n)); b.position.y -= (slot.thick ?? 0.05) * 1.2; g.add(b);
    }
    return g;
  },
  wreath() {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.07, 5, 12), mat(PALETTE.pine)));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const b = mesh(G.ball, i % 2 ? glow(PALETTE.gold, 1.5) : mat(PALETTE.cranberry), 0.03);
      b.position.set(Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0.06); g.add(b);
    }
    const bow = mesh(G.box, mat(PALETTE.cranberry), 0.14, 0.07, 0.04); bow.position.set(0, -0.2, 0.07); g.add(bow);
    return g;
  },
  stocking() {
    const g = new THREE.Group();
    const leg = mesh(G.box, mat(PALETTE.cranberry), 0.14, 0.3, 0.06); leg.position.y = -0.18; g.add(leg);
    const foot = mesh(G.box, mat(PALETTE.cranberry), 0.22, 0.1, 0.06); foot.position.set(0.04, -0.33, 0); g.add(foot);
    const cuff = mesh(G.box, mat(PALETTE.snow), 0.17, 0.08, 0.08); cuff.position.y = -0.01; g.add(cuff);
    return g;
  },
  ornament() {
    const g = new THREE.Group();
    const str = mesh(G.cyl, mat(PALETTE.silver), 0.005, 0.25, 0.005); str.position.y = -0.12; g.add(str);
    const b = mesh(G.ball, glow(PALETTE.cranberry, 0.6), 0.12); b.position.y = -0.34; g.add(b);
    const cap = mesh(G.cyl, glow(PALETTE.gold, 1.2), 0.03, 0.04, 0.03); cap.position.y = -0.23; g.add(cap);
    return g;
  },
  mistletoe() {
    const g = BUILD.ornament();
    g.children[1].material = mat(PALETTE.pine);
    for (let i = 0; i < 3; i++) {
      const b = mesh(G.ball, mat(PALETTE.snow, 1, 0.6), 0.03); b.position.set(Math.cos(i * 2) * 0.08, -0.42, Math.sin(i * 2) * 0.08); g.add(b);
    }
    return g;
  },
  candle() {
    const g = new THREE.Group();
    const c = mesh(G.cyl, mat(PALETTE.cream), 0.035, 0.22, 0.035); c.position.y = 0.11; g.add(c);
    const f = mesh(G.cone, glow(0xffb347, 4), 0.025, 0.07, 0.025); f.position.y = 0.26; g.add(f);
    g.add(mesh(G.cyl, glow(PALETTE.gold, 0.5), 0.07, 0.02, 0.07));
    return g;
  },
  star() {
    const g = new THREE.Group();
    g.add(mesh(G.star, glow(PALETTE.gold, 3.2), 0.5));
    return g;
  },
  snowman() {
    const g = new THREE.Group();
    [[0.45, 0.4], [0.32, 1.0], [0.22, 1.45]].forEach(([r, y]) => { const b = mesh(G.ball, mat(PALETTE.snow), r); b.position.y = y; g.add(b); });
    const hat = mesh(G.cyl, mat(0x222222), 0.17, 0.22, 0.17); hat.position.y = 1.72; g.add(hat);
    const nose = mesh(G.cone, mat(0xff8c1a), 0.04, 0.2, 0.04); nose.rotation.x = Math.PI / 2; nose.position.set(0, 1.45, 0.25); g.add(nose);
    const scarf = mesh(G.cyl, mat(PALETTE.cranberry), 0.27, 0.07, 0.27); scarf.position.y = 1.25; g.add(scarf);
    return g;
  },
  /** Lights all the way round a house at eave height. slot: pos (eave centre), w, d. */
  eaves(slot) {
    return lightLoop(slot.w, slot.d, 0, slot.density ?? 3, slot.bulb ?? 0.07, 0.15);
  },
  /** Shop: lights round the roofline and the ground floor, lit windows on the front. slot: pos (ground centre), w, h, d. */
  shop(slot) {
    const g = new THREE.Group();
    g.add(lightLoop(slot.w + 0.2, slot.d + 0.2, slot.h, 1.4, 0.09));
    g.add(lightLoop(slot.w + 0.2, slot.d + 0.2, 3, 1.4, 0.09));
    for (const sx of [-1, 1]) g.add(bulbString(V(sx * slot.w / 2, 3, slot.d / 2 + 0.1), V(sx * slot.w / 2, slot.h, slot.d / 2 + 0.1), Math.round(slot.h), 0, 0.09));
    litWindows(g, slot.w, slot.h, slot.d / 2 + 0.06, 3.2, slot.seed ?? 0);
    return g;
  },
  /** Tower: light bands all the way round, strings up every corner, lit windows on all four sides. */
  tower(slot) {
    const g = new THREE.Group();
    const { w, h, d } = slot, b = 0.32;
    for (const y of [4, h * 0.5, h]) g.add(lightLoop(w + 0.3, d + 0.3, y, 0.55, b));
    for (const [sx, sz] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) {
      g.add(bulbString(V(sx * (w / 2 + 0.15), 4, sz * (d / 2 + 0.15)), V(sx * (w / 2 + 0.15), h, sz * (d / 2 + 0.15)), Math.round(h * 0.35), 0, b));
    }
    const floor = Math.max(6, h / 7);     // keep the window count sane on tall towers
    litWindows(g, w, h, d / 2 + 0.06, floor, slot.seed ?? 0, 0);
    litWindows(g, w, h, d / 2 + 0.06, floor, (slot.seed ?? 0) + 1, Math.PI);
    litWindows(g, d, h, w / 2 + 0.06, floor, (slot.seed ?? 0) + 2, Math.PI / 2);
    litWindows(g, d, h, w / 2 + 0.06, floor, (slot.seed ?? 0) + 3, -Math.PI / 2);
    return g;
  },
  village(slot) {
    // a little lit-up village seen from far away: warm glow, a tree, a star
    const g = new THREE.Group();
    const s = slot.size ?? 4;
    const t = BUILD.tree(slot); t.scale.setScalar(s * 1.6); g.add(t);
    for (let i = 0; i < 5; i++) {
      const a = i * 1.26 + (slot.seed ?? 0), r = s * 1.6;
      const w = mesh(G.box, glow(0xffc46b, 1.8), s * 0.35, s * 0.25, s * 0.35);
      w.position.set(Math.cos(a) * r, s * 0.35, Math.sin(a) * r); g.add(w);
    }
    g.add(lightLoop(s * 4.4, s * 4.4, s * 0.75, 0.9 / s * 2, s * 0.09));
    return g;
  },
  beacon(slot) {
    // a city on the globe: bright core + little spike of light
    const g = new THREE.Group();
    const s = slot.size ?? 1;
    g.add(mesh(G.ball, glow(BULBS[(slot.seed ?? 0) % BULBS.length], 3), 0.5 * s));
    const spike = mesh(G.cone, glow(PALETTE.gold, 2.5), 0.25 * s, 1.6 * s, 0.25 * s); spike.position.y = 0.8 * s; g.add(spike);
    return g;
  },
};

export const DECOR_LABEL = {
  tree: 'a Christmas tree', lights: 'string lights', garland: 'a garland', wreath: 'a wreath', stocking: 'a stocking',
  ornament: 'a bauble', mistletoe: 'mistletoe', candle: 'a window candle', star: 'a star', snowman: 'a snowman',
  eaves: 'lights round the house', shop: 'lights round the shop', tower: 'lights round the tower',
  village: 'village lights', beacon: 'city lights',
};

const SPAN = t => t === 'lights' || t === 'garland';
const BLOCK = t => t === 'eaves' || t === 'shop' || t === 'tower';

/** Build the finished decoration for a spot, positioned in the world, baked to a few draw calls. */
export function buildDecoration(slot) {
  const g = BUILD[slot.type](slot);
  if (!SPAN(slot.type)) {
    g.position.copy(slot.pos);
    if (slot.rotY) g.rotation.y = slot.rotY;
    if (slot.quat) g.quaternion.copy(slot.quat);
    if (slot.scale && slot.type !== 'village') g.scale.setScalar(slot.scale);
    return bake(g);
  }
  // spans are authored in world space: re-centre so the pop-in scales from the middle
  const c = slot.a.clone().lerp(slot.b, 0.5);
  const wrap = new THREE.Group();
  g.position.copy(c).negate();
  wrap.add(g);
  wrap.position.copy(c);
  return bake(wrap);
}

/** Small model of a hotbar tool, held in your hand. */
export function buildToolModel(toolId) {
  const g = new THREE.Group();
  let m;
  if (toolId === 'lights') m = bulbString(V(-0.07, 0.03, 0), V(0.07, 0.03, 0), 4, 0.05, 0.011);
  else if (toolId === 'greenery') { m = BUILD.wreath(); m.scale.setScalar(0.3); }
  else if (toolId === 'tree') { m = BUILD.tree(); m.scale.setScalar(0.15); m.position.y = -0.08; }
  else if (toolId === 'snowman') { m = BUILD.snowman(); m.scale.setScalar(0.085); m.position.y = -0.08; }
  else { m = mesh(G.star, glow(PALETTE.gold, 0.6), 0.06); }
  g.add(m);
  return bake(g);
}

// ---- bake: merge meshes by material ----

const _inv = new THREE.Matrix4(), _m = new THREE.Matrix4();
/**
 * Replace every plain Mesh under `root` with one merged mesh per material.
 * Sprites, points, instanced meshes and anything flagged userData.noBake
 * (or living under such a node) are kept as they are.
 */
export function bake(root) {
  root.updateMatrixWorld(true);
  _inv.copy(root.matrixWorld).invert();
  const byMat = new Map(), gone = [];
  const visit = o => {
    if (o.userData.noBake) return;
    if (o.isMesh && !o.isInstancedMesh && !Array.isArray(o.material)) {
      // Keep geometry indexed: triangles that share an edge then share its
      // vertices exactly, which keeps big flat walls watertight after merging.
      const geo = o.geometry.clone();
      for (const name of Object.keys(geo.attributes)) if (name !== 'position' && name !== 'normal') geo.deleteAttribute(name);
      if (!geo.index) geo.setIndex([...Array(geo.attributes.position.count).keys()]);
      geo.applyMatrix4(_m.multiplyMatrices(_inv, o.matrixWorld));
      if (!byMat.has(o.material)) byMat.set(o.material, []);
      byMat.get(o.material).push(geo);
      gone.push(o);
    }
    for (const c of o.children) visit(c);
  };
  for (const c of root.children) visit(c);
  for (const o of gone) {
    // keep any non-baked children (rare) attached to the root
    for (const c of [...o.children]) if (c.userData.noBake || !c.isMesh) root.attach(c);
    o.parent.remove(o);
  }
  for (const [material, geos] of byMat) {
    const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
    if (geos.length > 1) geos.forEach(g => g.dispose());
    const m = new THREE.Mesh(merged, material);
    m.userData.baked = true;
    root.add(m);
  }
  return root;
}

// ---- ghost markers + hitboxes ----

let ghostTex;
function ghostTexture() {
  if (ghostTex) return ghostTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  x.strokeStyle = '#fff'; x.lineWidth = 9; x.setLineDash([14, 11]);
  x.beginPath(); x.arc(64, 64, 52, 0, Math.PI * 2); x.stroke();
  x.setLineDash([]); x.lineWidth = 7; x.beginPath();
  x.moveTo(64, 44); x.lineTo(64, 84); x.moveTo(44, 64); x.lineTo(84, 64); x.stroke();
  ghostTex = new THREE.CanvasTexture(c);
  ghostTex.colorSpace = THREE.SRGBColorSpace;
  return ghostTex;
}

/** Where the main marker / hitbox sits for a spot. */
export function slotCenter(slot) {
  if (SPAN(slot.type)) return slot.a.clone().lerp(slot.b, 0.5);
  const c = slot.pos.clone();
  const s = slot.scale ?? 1;
  if (slot.type === 'tree') c.y += 0.5 * s;
  if (slot.type === 'snowman') c.y += 0.9 * s;
  if (slot.type === 'shop' || slot.type === 'tower') c.y += slot.h / 2;
  if (slot.type === 'ornament' || slot.type === 'mistletoe') c.y -= 0.3 * s;
  return c;
}

function slotRadius(slot) {
  if (SPAN(slot.type)) return Math.max(0.35, slot.a.distanceTo(slot.b) / 2);
  if (slot.hit) return slot.hit;
  return 0.35 * (slot.scale ?? 1) * (slot.type === 'tree' || slot.type === 'snowman' ? 1.8 : 1);
}

/** One marker for most spots; one per wall for wrap-around lights so you can see it from any side. */
export function buildGhosts(slot) {
  const color = new THREE.Color(TOOLS.find(t => t.id === TYPE_TOOL[slot.type]).color);
  const make = (pos, size) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: ghostTexture(), color, transparent: true, opacity: 0.7, depthWrite: false }));
    sprite.scale.setScalar(size);
    sprite.userData.baseSize = size;
    sprite.position.copy(pos);
    return sprite;
  };
  if (BLOCK(slot.type)) {
    const y = slot.type === 'eaves' ? 0 : slot.type === 'shop' ? slot.h * 0.6 : Math.min(slot.h * 0.3, 14);
    const size = slot.marker ?? (slot.type === 'eaves' ? 0.9 : slot.type === 'shop' ? 1.6 : 4);
    const out = slot.type === 'eaves' ? 0.15 : 0.6;
    return [[0, slot.d / 2 + out], [0, -slot.d / 2 - out], [slot.w / 2 + out, 0], [-slot.w / 2 - out, 0]].map(([x, z]) =>
      make(V(x, y, z).applyAxisAngle(V(0, 1, 0), slot.rotY ?? 0).add(slot.pos), size));
  }
  return [make(slotCenter(slot), slot.marker ?? Math.min(1.2, Math.max(0.28, slotRadius(slot) * 0.8)))];
}

const hitMat = new THREE.MeshBasicMaterial({ visible: false });
export function buildHitbox(slot) {
  let m;
  if (SPAN(slot.type)) {
    // thin box along the string, so long strings don't swallow nearby targets
    const len = slot.a.distanceTo(slot.b), t = slot.hit ?? Math.max(0.35, (slot.bulb ?? 0.035) * 6);
    m = new THREE.Mesh(new THREE.BoxGeometry(t, t * 1.4, len + t), hitMat);
    m.position.copy(slotCenter(slot)).y -= (slot.sag ?? 0) * 0.5;
    m.lookAt(slot.b.clone().setY(m.position.y));
  } else if (slot.type === 'eaves') {
    m = new THREE.Mesh(new THREE.BoxGeometry(slot.w + 0.7, 0.9, slot.d + 0.7), hitMat);
    m.position.copy(slot.pos);
    m.rotation.y = slot.rotY ?? 0;
  } else if (slot.type === 'shop' || slot.type === 'tower') {
    m = new THREE.Mesh(new THREE.BoxGeometry(slot.w + 0.6, slot.h, slot.d + 0.6), hitMat);
    m.position.copy(slotCenter(slot));
    m.rotation.y = slot.rotY ?? 0;
  } else {
    m = new THREE.Mesh(new THREE.SphereGeometry(slotRadius(slot), 8, 6), hitMat);
    m.position.copy(slotCenter(slot));
  }
  return m;
}

export { G as GEOMETRY, starGeometry };
