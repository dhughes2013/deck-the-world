// Townsfolk going about their evening. Each spec from world.js becomes a
// little low-poly person with one behaviour:
//   walk   follow a looping path          skate  glide round the rink
//   cook   pace the kitchen and stir      sit    on the sofa by the fire
//   idle   mind a stall                   shovel clear the drive
//   hop    kids bouncing by a snow fort
// You can greet anyone you're looking at: they wave, say something, and you
// get a burst of cheer.
import * as THREE from 'three';
import { mat, GEOMETRY as G } from './decorations.js';
import { GREET_COOLDOWN } from './economy.js';

const COATS = [0xc0392b, 0x2e6f9e, 0x3f8f5f, 0x8e5aa8, 0xd08a2e, 0x4a5568, 0xb85c7a, 0x2f8f8f];
const HATS = [0xf4efe6, 0xc0392b, 0x1f5a3f, 0xf2c14e, 0x2e6f9e];
const SKIN = [0xf1c9a5, 0xd9a57b, 0xa6744f, 0x7a5236, 0xf5d7bd];
const LINES = [
  'Merry Christmas!', 'Oh! Is it Christmas already?', 'The lights look lovely!', 'Happy holidays!',
  'Is Santa really coming?', 'Brr! Merry Christmas!', 'You did all this?', 'It finally feels festive!',
];
// A touch of self-light so people read against the night instead of going black.
const skin = c => mat(c, 1, 0.22);
const hitMat = new THREE.MeshBasicMaterial({ visible: false });

function limb(parent, w, h, d, color, x, y, z) {
  // pivot at the top of the limb so it swings like an arm or a leg
  const pivot = new THREE.Group(); pivot.position.set(x, y, z);
  const m = new THREE.Mesh(G.box, skin(color)); m.scale.set(w, h, d); m.position.y = -h / 2;
  pivot.add(m); parent.add(pivot);
  return pivot;
}

function makePerson(seed, small) {
  const pick = (arr, k) => arr[(seed * 7 + k * 13) % arr.length];
  const coat = pick(COATS, 0), g = new THREE.Group(), body = new THREE.Group();
  g.add(body);
  const torso = new THREE.Mesh(G.box, skin(coat)); torso.scale.set(0.44, 0.62, 0.27); torso.position.y = 1.08; body.add(torso);
  const scarf = new THREE.Mesh(G.box, skin(pick(HATS, 2))); scarf.scale.set(0.34, 0.09, 0.3); scarf.position.y = 1.4; body.add(scarf);
  const head = new THREE.Mesh(G.ball, skin(pick(SKIN, 1))); head.scale.setScalar(0.16); head.position.y = 1.58; body.add(head);
  const hat = new THREE.Mesh(G.cone, skin(pick(HATS, 3))); hat.scale.set(0.17, 0.22, 0.17); hat.position.y = 1.78; body.add(hat);
  const bobble = new THREE.Mesh(G.ball, skin(0xf4efe6)); bobble.scale.setScalar(0.05); bobble.position.y = 1.9; body.add(bobble);
  const parts = {
    body,
    legL: limb(g, 0.15, 0.78, 0.17, 0x2b2f3a, -0.11, 0.78, 0),
    legR: limb(g, 0.15, 0.78, 0.17, 0x2b2f3a, 0.11, 0.78, 0),
    armL: limb(body, 0.12, 0.56, 0.14, coat, -0.29, 1.36, 0),
    armR: limb(body, 0.12, 0.56, 0.14, coat, 0.29, 1.36, 0),
  };
  if (small) g.scale.setScalar(0.68);
  const hit = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2, 0.9), hitMat); hit.position.y = 1; g.add(hit);
  return { group: g, parts, hit };
}

function bubble(text) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#f4ead6'; x.beginPath(); x.roundRect(6, 6, 500, 100, 26); x.fill();
  x.beginPath(); x.moveTo(236, 104); x.lineTo(256, 126); x.lineTo(276, 104); x.fill();
  x.fillStyle = '#23160f'; x.font = '700 38px "Atkinson Hyperlegible", system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, 256, 58, 470);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, transparent: true, color: 0x9a9a9a }));
  s.scale.set(2.2, 0.55, 1); s.position.y = 2.45;
  return s;
}

function pathLength(path) {
  let total = 0; const segs = [];
  for (let i = 0; i < path.length; i++) { const l = path[i].distanceTo(path[(i + 1) % path.length]); segs.push(l); total += l; }
  return { total, segs };
}

export class People {
  constructor(specs, parent, ground, reduceMotion = false) {
    this.ground = ground;
    this.still = reduceMotion;
    this.list = specs.map((spec, i) => {
      const p = makePerson(spec.seed ?? i, spec.small);
      p.hit.userData.npc = i;
      parent.add(p.group);
      const n = { spec, ...p, greetedAt: -Infinity, wave: 0, bubble: null, bubbleT: 0, t: (spec.seed ?? i) * 1.7 };
      if (spec.kind === 'walk') { Object.assign(n, pathLength(spec.path)); n.dist = (spec.phase ?? 0) * n.total; }
      if (spec.kind === 'skate') n.angle = spec.phase ?? 0;
      if (spec.kind === 'cook') { n.u = 0; n.dir = 1; n.pause = 2; }
      if (spec.pos) p.group.position.copy(spec.pos);
      if (spec.yaw !== undefined) p.group.rotation.y = spec.yaw;
      this.#step(n, 0, 0);
      return n;
    });
    this.hitboxes = this.list.map(n => n.hit);
  }

  canGreet(i, now) { return now - this.list[i].greetedAt >= GREET_COOLDOWN; }

  /** They turn to you, wave and say something. Returns what they said. */
  greet(i, now, playerPos) {
    const n = this.list[i];
    n.greetedAt = now; n.wave = 1.8;
    const k = n.spec.kind;
    if (k !== 'sit' && k !== 'skate') n.group.rotation.y = Math.atan2(playerPos.x - n.group.position.x, playerPos.z - n.group.position.z);
    const line = LINES[(i + Math.floor(now)) % LINES.length];
    if (n.bubble) { n.group.remove(n.bubble); n.bubble.material.map.dispose(); n.bubble.material.dispose(); }
    n.bubble = bubble(line); n.bubbleT = 2.8;
    if (n.spec.small) n.bubble.scale.multiplyScalar(1 / 0.68);
    n.group.add(n.bubble);
    return line;
  }

  update(dt, t, playerPos) {
    for (const n of this.list) {
      // people far away don't need animating
      const far = Math.abs(n.group.position.x - playerPos.x) > 220;
      if (!far) this.#step(n, dt, t);
      if (n.bubble) {
        n.bubbleT -= dt;
        n.bubble.material.opacity = Math.min(1, n.bubbleT * 2);
        if (n.bubbleT <= 0) { n.group.remove(n.bubble); n.bubble.material.map.dispose(); n.bubble.material.dispose(); n.bubble = null; }
      }
    }
  }

  #step(n, dt, t) {
    const { spec, group: g, parts: P } = n, k = spec.kind;
    n.t += dt;
    const waving = n.wave > 0;
    if (waving) n.wave -= dt;
    const swing = this.still ? 0 : 1;
    let legs = 0, armL = 0, armR = 0, lean = 0, lift = 0;

    if (k === 'walk') {
      if (!waving) n.dist = (n.dist + spec.speed * dt) % n.total;
      let d = n.dist, i = 0;
      while (d > n.segs[i]) { d -= n.segs[i]; i = (i + 1) % spec.path.length; }
      const a = spec.path[i], b = spec.path[(i + 1) % spec.path.length], u = d / n.segs[i];
      g.position.set(a.x + (b.x - a.x) * u, 0, a.z + (b.z - a.z) * u);
      if (!waving) g.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
      legs = waving ? 0 : Math.sin(n.t * spec.speed * 5) * 0.55 * swing;
      armL = legs; armR = -legs;
    } else if (k === 'skate') {
      const spinning = spec.spin && (n.t % 9) > 7.4;
      if (!spinning) n.angle += spec.speed * dt * (waving ? 0.35 : 1);
      const c = Math.cos(n.angle), s = Math.sin(n.angle);
      g.position.set(spec.center.x + c * spec.rx, 0.05, spec.center.z + s * spec.rz);
      const dir = Math.sign(spec.speed);
      g.rotation.y = spinning ? n.t * 9 : Math.atan2(-s * spec.rx * dir, c * spec.rz * dir);
      const glide = Math.sin(n.t * 2.2) * swing;
      legs = glide * 0.45; lean = 0.18; armL = -0.5 - glide * 0.2; armR = -0.5 + glide * 0.2;
      if (spinning) { armL = armR = 0; lean = 0; P.armL.rotation.z = -2.4; }
    } else if (k === 'cook') {
      if (n.pause > 0) {
        n.pause -= dt;
        g.rotation.y = spec.faceYaw;
        armR = -1.1 + Math.sin(n.t * 6) * 0.25 * swing;          // stirring the pot
        armL = -0.5;
      } else {
        n.u += n.dir * dt * 0.45;
        if (n.u >= 1 || n.u <= 0) { n.u = Math.min(1, Math.max(0, n.u)); n.dir *= -1; n.pause = 3.5; }
        g.rotation.y = Math.atan2(0, (spec.b.z - spec.a.z) * n.dir);
        legs = Math.sin(n.t * 6) * 0.45 * swing; armL = legs; armR = -legs;
      }
      g.position.lerpVectors(spec.a, spec.b, n.u);
    } else if (k === 'sit') {
      P.legL.rotation.x = P.legR.rotation.x = -1.45;
      g.position.y = spec.pos.y - 0.78 * g.scale.y;
      armL = -0.3; armR = -0.3;
      P.body.rotation.x = Math.sin(n.t * 0.8) * 0.02 * swing;
    } else if (k === 'shovel') {
      const s = Math.sin(n.t * 2.4) * swing;
      armL = armR = -0.9 - s * 0.5; lean = 0.25 + s * 0.15;
    } else if (k === 'hop') {
      lift = Math.abs(Math.sin(n.t * 4.2)) * 0.28 * swing;
      armL = armR = -2.4 * (lift > 0.1 ? 1 : 0.4);
    } else {                                                     // idle
      armL = Math.sin(n.t * 0.9) * 0.08 * swing; armR = -0.35;
      P.body.rotation.y = Math.sin(n.t * 0.5) * 0.15 * swing;
    }

    if (k !== 'sit') {
      P.legL.rotation.x = legs; P.legR.rotation.x = -legs;
      if (k !== 'skate') g.position.y = this.ground(g.position.x, g.position.z) + lift;
      P.body.rotation.x = lean;
    }
    P.armL.rotation.x = armL; P.armR.rotation.x = armR;
    if (!(k === 'skate' && spec.spin && (n.t % 9) > 7.4)) P.armL.rotation.z = 0;
    // the wave: right arm up, hand wagging
    P.armR.rotation.z = waving ? 2.6 + Math.sin(n.t * 12) * 0.35 : 0;
    if (waving) P.armR.rotation.x = 0;
  }
}
