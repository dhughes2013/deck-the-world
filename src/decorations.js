// Low-poly decoration meshes + the "ghost" marker shown on empty slots.
import * as THREE from 'three';

export const PALETTE = {
  pine: 0x1f5a3f, pineDark: 0x163d2c, cranberry: 0xc0392b, gold: 0xf2c14e,
  snow: 0xf4efe6, wood: 0x7a4b2a, cream: 0xefe3c8, silver: 0xcfd8dc,
};
const BULBS = [0xff5a4e, 0xffd166, 0x5ad1a0, 0x6fb6ff, 0xff8fd8];

const matCache = new Map();
export function mat(color, emissive = 0, intensity = 1) {
  const key = `${color}|${emissive}|${intensity}`;
  if (!matCache.has(key)) {
    matCache.set(key, new THREE.MeshStandardMaterial({
      color, flatShading: true, roughness: 0.85, metalness: 0,
      emissive: emissive ? color : 0x000000, emissiveIntensity: emissive ? intensity : 0,
    }));
  }
  return matCache.get(key);
}
const glow = (c, i = 2.2) => mat(c, 1, i);

const G = {
  bulb: new THREE.SphereGeometry(1, 6, 4),
  cone: new THREE.ConeGeometry(1, 1, 7),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 7),
  box: new THREE.BoxGeometry(1, 1, 1),
  ball: new THREE.IcosahedronGeometry(1, 1),
};

function starGeometry(r = 1) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2, rr = i % 2 ? r * 0.45 : r;
    i ? s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: r * 0.25, bevelEnabled: false });
  g.translate(0, 0, -r * 0.125);
  return g;
}
G.star = starGeometry(1);

function mesh(geo, m, sx = 1, sy = sx, sz = sx) {
  const o = new THREE.Mesh(geo, m);
  o.scale.set(sx, sy, sz);
  return o;
}

/** String of bulbs from a to b (local space), sagging by `sag`. */
function bulbString(a, b, count, sag = 0.12, size = 0.035) {
  const g = new THREE.Group();
  const mid = a.clone().lerp(b, 0.5); mid.y -= sag;
  const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 12, size * 0.18, 3), mat(0x14301f)));
  for (let i = 0; i < count; i++) {
    const p = curve.getPoint((i + 0.5) / count);
    const bl = mesh(G.bulb, glow(BULBS[i % BULBS.length], 2.6), size, size * 1.3, size);
    bl.position.copy(p).y -= size;
    g.add(bl);
  }
  return g;
}

const BUILD = {
  tree(slot) {
    const g = new THREE.Group();
    const h = 1;
    const trunk = mesh(G.cyl, mat(PALETTE.wood), 0.08, 0.15, 0.08); trunk.position.y = 0.075; g.add(trunk);
    [[0.42, 0.45, 0.33], [0.33, 0.38, 0.58], [0.22, 0.32, 0.8]].forEach(([r, hh, y]) => {
      const c = mesh(G.cone, mat(PALETTE.pine), r, hh, r); c.position.y = y; g.add(c);
    });
    for (let i = 0; i < 14; i++) {
      const y = 0.25 + (i / 14) * 0.6, r = 0.4 * (1 - (y - 0.15) / 0.9) + 0.03, a = i * 2.4;
      const b = mesh(G.bulb, glow(BULBS[i % BULBS.length], 2.4), 0.035);
      b.position.set(Math.cos(a) * r, y, Math.sin(a) * r); g.add(b);
    }
    const star = mesh(G.star, glow(PALETTE.gold, 3), 0.09); star.position.y = h + 0.02; g.add(star);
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
    const base = mesh(G.cyl, glow(PALETTE.gold, 0.5), 0.07, 0.02, 0.07); g.add(base);
    return g;
  },
  star() {
    const g = new THREE.Group();
    const s = mesh(G.star, glow(PALETTE.gold, 3.2), 0.5); g.add(s);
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
  /** Rectangle outline of lights on a building face (w x h, in local XY). */
  facade(slot) {
    const g = new THREE.Group();
    const w = slot.w, h = slot.h, z = 0.05, b = slot.bulb ?? 0.12;
    const c = [new THREE.Vector3(-w / 2, 0, z), new THREE.Vector3(w / 2, 0, z), new THREE.Vector3(w / 2, h, z), new THREE.Vector3(-w / 2, h, z)];
    for (let i = 0; i < 4; i++) {
      const a = c[i], e = c[(i + 1) % 4];
      g.add(bulbString(a, e, Math.max(4, Math.round(a.distanceTo(e) * (slot.density ?? 1.2))), 0, b));
    }
    // a few lit windows so the building feels awake
    const rows = Math.max(1, Math.floor(h / (slot.floor ?? 3.5)) - 1);
    for (let r = 0; r < rows; r++) for (let k = 0; k < 4; k++) {
      if ((r * 7 + k * 3 + (slot.seed ?? 0)) % 3 === 0) continue;
      const win = mesh(G.box, glow(0xffd58a, 1.4), w / 6, (slot.floor ?? 3.5) * 0.35, 0.05);
      win.position.set(-w / 2 + (w / 4) * (k + 0.5), (r + 1) * (slot.floor ?? 3.5), z);
      g.add(win);
    }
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
    return g;
  },
  beacon(slot) {
    // a city on the globe: bright core + little spike of light
    const g = new THREE.Group();
    const s = slot.size ?? 1;
    const core = mesh(G.ball, glow(BULBS[(slot.seed ?? 0) % BULBS.length], 3), 0.5 * s); g.add(core);
    const spike = mesh(G.cone, glow(PALETTE.gold, 2.5), 0.25 * s, 1.6 * s, 0.25 * s); spike.position.y = 0.8 * s; g.add(spike);
    return g;
  },
};

export const DECOR_LABEL = {
  tree: 'Christmas tree', lights: 'string lights', garland: 'garland', wreath: 'wreath', stocking: 'stocking',
  ornament: 'bauble', mistletoe: 'mistletoe', candle: 'window candle', star: 'star', snowman: 'snowman',
  facade: 'building lights', village: 'village lights', beacon: 'city lights',
};

/** Build the finished decoration for a slot, positioned in the zone. */
export function buildDecoration(slot) {
  const g = BUILD[slot.type](slot);
  const isSpan = slot.type === 'lights' || slot.type === 'garland';
  if (!isSpan) {
    g.position.copy(slot.pos);
    if (slot.rotY) g.rotation.y = slot.rotY;
    if (slot.quat) g.quaternion.copy(slot.quat);
    if (slot.scale && slot.type !== 'village') g.scale.setScalar(slot.scale);
  }
  return g;
}

// ---- ghost markers ----

let ghostTex;
function ghostTexture() {
  if (ghostTex) return ghostTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  x.strokeStyle = '#fff'; x.lineWidth = 7; x.setLineDash([14, 11]);
  x.beginPath(); x.arc(64, 64, 52, 0, Math.PI * 2); x.stroke();
  x.setLineDash([]); x.lineWidth = 6; x.beginPath();
  x.moveTo(64, 44); x.lineTo(64, 84); x.moveTo(44, 64); x.lineTo(84, 64); x.stroke();
  ghostTex = new THREE.CanvasTexture(c);
  ghostTex.colorSpace = THREE.SRGBColorSpace;
  return ghostTex;
}

/** Where the marker / hitbox sits for a slot. */
export function slotCenter(slot) {
  if (slot.type === 'lights' || slot.type === 'garland') return slot.a.clone().lerp(slot.b, 0.5);
  const c = slot.pos.clone();
  const s = slot.scale ?? 1;
  if (slot.type === 'tree') c.y += 0.5 * s;
  if (slot.type === 'snowman') c.y += 0.9 * s;
  if (slot.type === 'facade') c.y += slot.h / 2;
  if (slot.type === 'ornament' || slot.type === 'mistletoe') c.y -= 0.3 * s;
  return c;
}

export function slotRadius(slot) {
  if (slot.type === 'lights' || slot.type === 'garland') return Math.max(0.35, slot.a.distanceTo(slot.b) / 2);
  if (slot.type === 'facade') return Math.max(slot.w, slot.h) / 2;
  if (slot.hit) return slot.hit;
  return 0.35 * (slot.scale ?? 1) * (slot.type === 'tree' || slot.type === 'snowman' ? 1.8 : 1);
}

export function buildGhost(slot) {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: ghostTexture(), color: 0xf2c14e, transparent: true, opacity: 0.7, depthWrite: false,
  }));
  const size = slot.marker ?? Math.min(1.2, Math.max(0.28, slotRadius(slot) * 0.8));
  sprite.scale.setScalar(size);
  sprite.userData.baseSize = size;
  sprite.position.copy(slotCenter(slot));
  return sprite;
}

const hitMat = new THREE.MeshBasicMaterial({ visible: false });
export function buildHitbox(slot) {
  let m;
  if (slot.type === 'lights' || slot.type === 'garland') {
    // thin box along the string, so long strings don't swallow nearby targets
    const len = slot.a.distanceTo(slot.b), t = slot.hit ?? Math.max(0.35, (slot.bulb ?? 0.035) * 6);
    m = new THREE.Mesh(new THREE.BoxGeometry(t, t * 1.4, len + t), hitMat);
    m.position.copy(slotCenter(slot)).y -= (slot.sag ?? 0) * 0.5;
    m.lookAt(slot.b.clone().setY(m.position.y));
  } else if (slot.type === 'facade') {
    m = new THREE.Mesh(new THREE.BoxGeometry(slot.w, slot.h, 1), hitMat);
    m.position.copy(slotCenter(slot));
    m.rotation.y = slot.rotY ?? 0;
  } else {
    m = new THREE.Mesh(new THREE.SphereGeometry(slotRadius(slot), 8, 6), hitMat);
    m.position.copy(slotCenter(slot));
  }
  return m;
}

export { G as GEOMETRY, starGeometry };
