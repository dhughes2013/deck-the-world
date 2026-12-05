import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import * as E from './economy.js';
import { buildWorld, ground, zRange, maxXFor, areaAt, isIndoors, MIN_X } from './world.js';
import { buildDecoration, buildGhosts, buildHitbox, buildToolModel, DECOR_LABEL, mat, PALETTE, GEOMETRY, slotCenter } from './decorations.js';
import { People } from './npcs.js';
import { buildVehicles, EYE, VEHICLE_NAME } from './vehicles.js';
import { FPControls } from './controls.js';
import { sfx } from './audio.js';

const SAVE_KEY = 'deck-the-world-v2';   // the economy migrates v2 saves to v3 itself
const STAR_REACH = 40;
const NPC_REACH = 9;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = id => document.getElementById(id);

// ---------------------------------------------------------------- state
function load() {
  try { const raw = localStorage.getItem(SAVE_KEY); return raw ? E.deserialize(raw) : null; } catch { return null; }
}
function save() {
  state.lastTick = Date.now();
  state.pos = { x: player.pos.x, z: player.pos.z, yaw: controls.yaw };
  try { localStorage.setItem(SAVE_KEY, E.serialize(state)); } catch { /* private mode: play on without saving */ }
}
let state = load();
const hadSave = !!state;
if (!state) state = E.newState();

// ---------------------------------------------------------------- renderer
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const touch = matchMedia('(pointer: coarse)').matches;
if (touch) {
  document.body.classList.add('touch');
  document.querySelector('.howto').innerHTML = `
    <li>Drag the left side to walk, the right side to look.</li>
    <li>Pick a decoration at the bottom, aim at a <span class="dash">dashed ring</span> of the same colour, and tap. Decorating is free.</li>
    <li>Every decoration earns <strong>Cheer</strong>. Spend it in the <strong>Shop</strong> on gear, rides and boosts.</li>
    <li>Tap people to say hi, and catch shooting stars when they fly by.</li>
    <li>Finish a place and the way onward opens. It's one world: just keep walking.</li>`;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, touch ? 1.5 : 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a1430);
scene.fog = new THREE.FogExp2(0x1a2440, 0.0016);
const camera = new THREE.PerspectiveCamera(72, 1, 0.05, 3000);
scene.add(camera);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.75, 0.45, 0.82);
composer.addPass(bloom);
composer.addPass(new OutputPass());

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  composer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

const hemi = new THREE.HemisphereLight(0x9fb7e0, 0x2a2018, 0.55);
const moon = new THREE.DirectionalLight(0xbcd0ff, 0.55); moon.position.set(-30, 60, 20);
const roomLight = new THREE.PointLight(0xffb36b, 0, 9, 1.6);
const livingLight = new THREE.PointLight(0xffb36b, 0, 16, 1.6);
scene.add(hemi, moon, roomLight, livingLight);

// ---------------------------------------------------------------- sky + snow
const sky = new THREE.Group();
{
  const g = new THREE.SphereGeometry(1500, 24, 12);
  const top = new THREE.Color(0x060b1c), bot = new THREE.Color(0x34405e);
  const cols = [], p = g.attributes.position, c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { c.copy(bot).lerp(top, Math.max(0, p.getY(i) / 1500)); cols.push(c.r, c.g, c.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  sky.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })));
  const m = new THREE.Mesh(new THREE.SphereGeometry(40, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff4d6, fog: false }));
  m.position.set(-500, 700, -900); sky.add(m);
  const sp = []; for (let i = 0; i < 900; i++) { const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.9 + 0.08, Math.random() - 0.5).normalize().multiplyScalar(1400); sp.push(v.x, v.y, v.z); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  sky.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.5, sizeAttenuation: false, fog: false })));
  scene.add(sky);
}

let snow = null;
if (!reduceMotion) {
  const n = touch ? 1200 : 2500, area = 120, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * area; pos[i * 3 + 1] = Math.random() * 40; pos[i * 3 + 2] = (Math.random() - 0.5) * area; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  snow = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.12, transparent: true, opacity: 0.85, depthWrite: false }));
  snow.frustumCulled = false;
  scene.add(snow);
}

// ---------------------------------------------------------------- world
const world = buildWorld();
scene.add(world.root);
roomLight.position.copy(world.lights.room);
livingLight.position.copy(world.lights.living);

const people = new People(world.npcs, world.root, ground, reduceMotion);
const vehicles = buildVehicles();
scene.add(vehicles.rig);

// what you're holding: the selected hotbar decoration
const hand = new THREE.Group();
hand.position.set(0.3, -0.24, -0.5);
camera.add(hand);
hand.add(new THREE.PointLight(0xffd9a0, 0.4, 1.2));
const toolModels = E.TOOLS.map(t => { const m = buildToolModel(t.id); m.visible = false; hand.add(m); return m; });

// shooting stars: catch one for a frenzy or a lucky burst of cheer
const shootingStar = (() => {
  const g = new THREE.Group(); g.visible = false; g.userData.noBake = true;
  const core = new THREE.Mesh(GEOMETRY.star, mat(0xffe27a, 1, 5)); core.scale.setScalar(0.55); g.add(core);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xfff0b0, transparent: true, opacity: 0.55, depthWrite: false }));
  halo.scale.setScalar(2.4); g.add(halo);
  const tail = new THREE.Mesh(GEOMETRY.cone, mat(0xffd27a, 1, 2)); tail.scale.set(0.18, 2.4, 0.18); tail.rotation.z = Math.PI / 2; tail.position.x = 1.4; g.add(tail);
  const hit = new THREE.Mesh(new THREE.SphereGeometry(1.4, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
  hit.userData.star = true; g.add(hit);
  scene.add(g);
  return { group: g, core, halo, hit, life: 0, next: 25 + Math.random() * 20, vel: new THREE.Vector3() };
})();

const player = { pos: new THREE.Vector3(), bob: 0, speed: 0, rigYaw: 0 };
let handKick = 0, bellT = 0;
const anims = [];                    // pop-in animations
let views = [];                      // per spot: { ghosts[], hitbox } or { deco }
let targets = [];                    // hitboxes you can currently aim at (open spots + people)
let colliders = [];
let gateLabels = [];

function labelSprite(text, sub) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 160;
  const x = c.getContext('2d');
  x.fillStyle = '#f4ead6'; x.beginPath(); x.roundRect(8, 8, 496, 144, 18); x.fill();
  x.fillStyle = '#b8322a'; x.font = '800 50px Fraunces, Georgia, serif'; x.textAlign = 'center'; x.fillText(text, 256, 74, 470);
  x.fillStyle = '#5b4636'; x.font = '700 28px "Atkinson Hyperlegible", sans-serif'; x.fillText(sub, 256, 122, 470);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, color: 0x8f8f8f }));  // dimmed so bloom leaves it readable
  s.scale.set(8, 2.5, 1);
  return s;
}

/** (Re)build every spot's view from the save. Used at boot and on New Game. */
function buildViews() {
  for (const v of views) {
    const parent = v.slot.parent ?? world.root;
    if (v.deco) parent.remove(v.deco);
    if (v.ghosts) parent.remove(...v.ghosts, v.hitbox);
  }
  anims.length = 0;
  views = world.slots.map(slot => {
    const parent = slot.parent ?? world.root;
    if (state.filled[slot.area][slot.si]) { const d = buildDecoration(slot); parent.add(d); return { slot, deco: d }; }
    const ghosts = buildGhosts(slot), hitbox = buildHitbox(slot);
    hitbox.userData.view = null;
    parent.add(...ghosts, hitbox);
    const v = { slot, ghosts, hitbox };
    hitbox.userData.view = v;
    return v;
  });
  for (const d of world.doors) { d.isOpen = E.areaComplete(state, d.area); d.mesh.rotation.y = d.isOpen ? d.open : d.closed; }
  refreshAccess();
}

/** Recompute everything that depends on which areas are open or finished. */
function refreshAccess() {
  const front = E.frontier(state);
  for (const v of views) if (v.ghosts) {
    v.gated = !!E.missingGear(state, v.slot.type);
    for (const g of v.ghosts) g.visible = v.slot.area <= front;
  }
  targets = [...views.filter(v => v.hitbox && v.slot.area <= front).map(v => v.hitbox), ...people.hitboxes];
  if (shootingStar.group.visible) targets.push(shootingStar.hit);
  colliders = [...world.colliders, ...world.doors.filter(d => !d.isOpen).map(d => d.collider)];
  for (const l of gateLabels) { l.parent.remove(l); l.material.map.dispose(); l.material.dispose(); }
  gateLabels = world.gates.map(g => {
    const open = E.areaComplete(state, g.after);
    g.barrier.visible = !open;
    const n = E.filledCount(state, g.after), t = E.AREAS[g.after].slots;
    const l = labelSprite(g.name, open ? 'This way' : `Finish ${E.AREAS[g.after].name} first (${n}/${t})`);
    l.position.set(0, 6.6, 0);
    g.group.add(l);
    return l;
  });
  const p = i => E.filledCount(state, i) / E.AREAS[i].slots;
  roomLight.intensity = 0.5 + p(0) * 2.6;
  livingLight.intensity = 0.6 + p(1) * 3.4;
  hemi.intensity = 0.5 + E.worldProgress(state) * 0.3;
}

// ---------------------------------------------------------------- controls & movement
const controls = new FPControls(camera, canvas);
const raycaster = new THREE.Raycaster();
const CENTER = new THREE.Vector2(0, 0);
let aim = null;     // { view } or { npc }
let running = false;

const riding = () => (isIndoors(player.pos.x, player.pos.z) ? 'foot' : state.vehicle);

function stepMove(p, dx, dz, maxX) {
  let nx = Math.max(MIN_X, Math.min(maxX, p.x + dx));
  let [lo, hi] = zRange(nx);
  if (p.z < lo - 0.01 || p.z > hi + 0.01) { nx = p.x; [lo, hi] = zRange(nx); }   // the world narrows to a road here
  let nz = Math.max(lo, Math.min(hi, p.z + dz));
  for (const c of colliders) {
    if (nx > c.minX && nx < c.maxX && nz > c.minZ && nz < c.maxZ) {
      const dl = nx - c.minX, dr = c.maxX - nx, dn = nz - c.minZ, df = c.maxZ - nz;
      const m = Math.min(dl, dr, dn, df);
      if (m === dl) nx = c.minX; else if (m === dr) nx = c.maxX; else if (m === dn) nz = c.minZ; else nz = c.maxZ;
    }
  }
  p.x = nx; p.z = nz;
}

function placeCamera() {
  const v = riding();
  camera.position.set(player.pos.x, ground(player.pos.x, player.pos.z) + EYE[v] + (v === 'foot' ? Math.sin(player.bob) * 0.03 : 0), player.pos.z);
  controls.apply();
}

function move(dt) {
  const it = controls.intent(), v = riding();
  const speed = E.vehicleSpeed(v) * (v === 'foot' && it.sprint ? 1.7 : 1);
  const dx = it.x * speed * dt, dz = it.z * speed * dt;
  const dist = Math.hypot(dx, dz), maxX = maxXFor(E.frontier(state));
  const steps = Math.max(1, Math.ceil(dist / 0.18));
  const before = player.pos.clone();
  for (let i = 0; i < steps; i++) stepMove(player.pos, dx / steps, dz / steps, maxX);
  const moved = before.distanceTo(player.pos);
  player.speed = dt > 0 ? moved / dt : 0;
  if (v === 'foot' && !reduceMotion) player.bob += moved * 2.2;
  placeCamera();
}

function updateAim() {
  raycaster.setFromCamera(CENTER, camera);
  raycaster.far = 700;
  aim = null;
  for (const hit of raycaster.intersectObjects(targets, false)) {
    const u = hit.object.userData;
    if (u.star) { if (hit.distance <= STAR_REACH) { aim = { star: true }; break; } continue; }
    if (u.npc !== undefined) { if (hit.distance <= NPC_REACH) { aim = { npc: u.npc }; break; } continue; }
    if (hit.distance <= E.AREAS[u.view.slot.area].reach) { aim = { view: u.view }; break; }
  }
}

// ---------------------------------------------------------------- actions
function selectTool(i, quiet = false) {
  state.tool = (i + E.TOOLS.length) % E.TOOLS.length;
  toolModels.forEach((m, k) => { m.visible = k === state.tool; });
  document.querySelectorAll('.tool').forEach((b, k) => { b.classList.toggle('on', k === state.tool); b.setAttribute('aria-pressed', k === state.tool); });
  handKick = 1;
  if (!quiet) sfx.pick();
}

function interact() {
  if (!running || !aim) return;
  if (aim.star) { catchStar(); return; }
  if (aim.npc !== undefined) {
    const now = performance.now() / 1000;
    if (!people.canGreet(aim.npc, now)) return;
    people.greet(aim.npc, now, player.pos);
    const n = E.greet(state);
    sfx.greet(); floater(`+${E.fmt(n)}`); bumpTag('tag-cheer');
    badges();
    return;
  }
  const { slot } = aim.view;
  const r = E.hang(state, slot.area, slot.si, slot.type);
  if (!r.ok) {
    sfx.deny(); flashPrompt();
    if (r.why === 'tool') {
      const want = E.TOOLS.findIndex(t => t.id === E.TYPE_TOOL[slot.type]);
      const b = document.querySelectorAll('.tool')[want]; b.classList.remove('want'); void b.offsetWidth; b.classList.add('want');
    } else if (r.why === 'gear') {
      const u = E.upgrade(r.gear), cost = E.upgradeCost(state, r.gear);
      const boost = E.UPGRADES.find(b => (b.kind === 'mult' || b.kind === 'belt') && E.upgradeUnlocked(state, b.id) && !E.upgradeMaxed(state, b.id) && state.cheer >= E.upgradeCost(state, b.id));
      if (!E.upgradeUnlocked(state, r.gear)) nag(`You'll need the ${u.name} for this. It comes to the shop at ${E.AREAS[u.unlock].name}.`);
      else if (state.cheer >= cost) nag(`You need the ${u.name} for this. It's ${E.fmt(cost)} cheer in the shop (${touch ? 'Shop button' : 'E'}).`);
      else if (boost) nag(`Short on cheer for the ${u.name}? ${boost.name} in the shop (${boost.desc.toLowerCase()}) will get you there faster.`);
      else nag(`The ${u.name} is ${E.fmt(cost)} cheer. Decorate everything else, say hi to people and catch shooting stars to get there.`);
    }
    return;
  }
  let gain = r.gain + r.bonus, done = r.areaDone;
  decorate(aim.view);
  // the Decorating Belt hangs more of the same kind on the nearest open spots
  const extras = E.beltExtras(state);
  if (extras) {
    const here = slotCenterWorld(slot), tool = E.TYPE_TOOL[slot.type], reach = E.AREAS[slot.area].reach * 1.5;
    const near = views
      .filter(v => v.hitbox && v.slot.area === slot.area && E.TYPE_TOOL[v.slot.type] === tool && !v.gated)
      .map(v => ({ v, d: slotCenterWorld(v.slot).distanceTo(here) }))
      .filter(o => o.d <= reach).sort((x, y) => x.d - y.d).slice(0, extras);
    near.forEach(({ v }, k) => {
      const r2 = E.hang(state, v.slot.area, v.slot.si, v.slot.type, false);
      if (!r2.ok) return;
      gain += r2.gain + r2.bonus; done = done || r2.areaDone;
      setTimeout(() => decorate(v), 140 * (k + 1));
    });
  }
  floater(`+${E.fmt(gain)}`);
  sfx.hang(); handKick = 1; bumpTag('tag-cheer');
  if (done) afterFill(slot.area); else { refreshAccess(); save(); }
  badges();
}

const _c = new THREE.Vector3();
function slotCenterWorld(slot) {
  const p = (slot.parent ?? world.root);
  return p.localToWorld(_c.copy(slotCenter(slot))).clone();
}

let nagAt = 0;
function nag(text) {
  const now = performance.now();
  if (now - nagAt < 2500) return;
  nagAt = now; toast(text);
}

function badges() {
  for (const b of E.checkBadges(state)) toast(`Badge: ${b.name} (+${Math.round(E.BADGE_BONUS * 100)}% cheer)`);
}

function catchStar() {
  const r = E.catchStar(state);
  shootingStar.group.visible = false; refreshAccess();
  sfx.star();
  if (r.kind === 'frenzy') toast(`Christmas frenzy! Everything makes ${r.mult}x cheer for ${r.seconds} seconds.`, true);
  else { toast(`Wish granted: +${E.fmt(r.amount)} cheer`, true); floater(`+${E.fmt(r.amount)}`); }
  bumpTag('tag-cheer');
  badges();
}

function spawnStar() {
  const s = shootingStar, g = s.group;
  const yaw = controls.yaw + (Math.random() - 0.5) * 1.2;
  const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
  const indoors = isIndoors(player.pos.x, player.pos.z);
  const d = indoors ? 2.2 : 9 + Math.random() * 10;
  g.position.copy(camera.position).addScaledVector(fwd, d);
  g.position.y = camera.position.y + (indoors ? 0.5 : 3 + Math.random() * 4);
  const side = new THREE.Vector3(fwd.z, 0, -fwd.x).multiplyScalar(Math.random() < 0.5 ? -1 : 1);
  s.vel.copy(side).multiplyScalar(indoors ? 0.12 : 0.9);
  g.lookAt(g.position.clone().sub(s.vel)); g.rotateY(Math.PI / 2);
  s.life = E.STAR_LIFETIME;
  g.visible = true; refreshAccess();
  sfx.sleighBells();
}

function decorate(view) {
  if (!view.hitbox) return;
  const { slot } = view, parent = slot.parent ?? world.root;
  parent.remove(...view.ghosts, view.hitbox);
  view.hitbox.geometry.dispose();
  view.ghosts = null; view.hitbox = null;
  const d = buildDecoration(slot);
  parent.add(d);
  view.deco = d;
  anims.push({ obj: d, t: 0, target: d.scale.clone() });
  d.scale.setScalar(0.001);
}

function afterFill(area) {
  if (E.areaComplete(state, area)) {
    for (const d of world.doors) if (d.area === area && !d.isOpen) { d.isOpen = true; sfx.door(); }
    if (E.isFinished(state)) { refreshAccess(); save(); finale(); return; }
    sfx.area();
    toast(`${E.AREAS[area].name} is decorated! Bonus: +${E.fmt(E.AREAS[area].pay * E.AREA_BONUS * E.cheerMult(state))} cheer`, true);
    toast(['Your bedroom door swings open.', 'The front door is unlocked. Head outside!', 'The road to town is open.', 'The road to the city is open.', 'The highway to the country is open.', 'The lookout is open. Go and see the world.'][area]);
    const unlocked = E.UPGRADES.filter(u => u.unlock === area + 1).map(u => u.name);
    if (unlocked.length) toast(`New in the shop: ${unlocked.join(', ')}`);
    const need = [...new Set(world.slots.filter(sl => sl.area === area + 1).map(sl => E.missingGear(state, sl.type)).filter(Boolean))];
    if (need.length) toast(`Up ahead you'll need: ${need.map(g => E.upgrade(g).name).join(' and ')}`);
  }
  refreshAccess();
  save();
}

function cycleVehicle() {
  if (E.VEHICLES.filter(v => E.owns(state, v)).length < 2) return;
  const v = E.nextVehicle(state);
  toast(v === 'foot' ? 'Walking' : `Riding the ${VEHICLE_NAME[v].toLowerCase()}`);
  if (v === 'bike') sfx.bikeBell(); else if (v !== 'foot') sfx.sleighBells();
  save();
}

// ---------------------------------------------------------------- finale
let sleigh = null;
function finale() {
  if (sleigh) return;
  state.endingSeen = true;
  sfx.jingle();
  toast('Every corner of the world is lit. Listen…', true);
  sleigh = new THREE.Group();
  const body = new THREE.Mesh(GEOMETRY.box, mat(PALETTE.cranberry, 1, 0.5)); body.scale.set(3, 1.4, 1.6); sleigh.add(body);
  const sack = new THREE.Mesh(GEOMETRY.ball, mat(0x7a4b2a)); sack.scale.setScalar(0.9); sack.position.set(-0.6, 1.1, 0); sleigh.add(sack);
  for (let i = 0; i < 9; i++) {
    const r = new THREE.Mesh(GEOMETRY.box, mat(0x6b4a33)); r.scale.set(1.4, 0.8, 0.5);
    r.position.set(4 + Math.floor(i / 2) * 2.2, 0.4, i === 8 ? 0 : (i % 2 ? 0.7 : -0.7)); sleigh.add(r);
    if (i === 8) { const n = new THREE.Mesh(GEOMETRY.ball, mat(0xff2a2a, 1, 4)); n.scale.setScalar(0.2); n.position.set(r.position.x + 0.8, 0.7, 0); sleigh.add(n); }
  }
  sleigh.userData.t = 0;
  sleigh.userData.from = camera.position.clone();
  scene.add(sleigh);
  setTimeout(() => {
    const mins = Math.round((state.finishedAt - state.startedAt) / 60000);
    const total = E.AREAS.reduce((n, a) => n + a.slots, 0);
    $('ending-text').textContent = `You hung ${total} decorations with your own two hands, from one string of lights in your room to the whole planet, and wished ${state.greetings} people a merry Christmas along the way. It took ${mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins} minutes`}. Everyone made it to Christmas because of you.`;
    $('btn-again').textContent = `Start next Christmas (+${E.spiritGain(state)} Spirit)`;
    $('ending-spirit').textContent = `Next Christmas the world forgets again, but you don't. You'll start over in your room with ${state.spirit + E.spiritGain(state)} Christmas Spirit: +${Math.round((state.spirit + E.spiritGain(state)) * E.SPIRIT_BONUS * 100)}% cheer from everything.`;
    pause(true); show('ending');
  }, 9000);
}

// ---------------------------------------------------------------- HUD
const hud = { cheer: $('cheer'), rate: $('cheer-rate'), zoneName: $('zone-name'), zoneCount: $('zone-count'), fill: $('world-fill'), pct: $('world-pct'), goal: $('goal'), prompt: $('prompt'), cross: $('crosshair'), ride: $('tag-ride'), rideName: $('ride-name') };

$('hotbar').append(...E.TOOLS.map((t, i) => {
  const b = document.createElement('button');
  b.className = 'tool'; b.style.setProperty('--tool', t.color);
  b.innerHTML = `<kbd>${i + 1}</kbd><i></i><span>${t.name}</span>`;
  b.addEventListener('click', () => selectTool(i));
  return b;
}));

let lastHud = 0;
function renderHud(force = false) {
  const now = performance.now();
  if (!force && now - lastHud < 100) return;
  lastHud = now;
  hud.cheer.textContent = E.fmt(state.cheer);
  hud.rate.textContent = `+${E.fmt(E.cheerPerSec(state))}/s${state.buff > 0 ? ` · ${E.FRENZY.mult}x for ${Math.ceil(state.buff)}s` : ''}`;
  $('tag-cheer').classList.toggle('frenzy', state.buff > 0);
  const here = areaAt(player.pos.x, player.pos.z), front = E.frontier(state);
  hud.zoneName.textContent = E.AREAS[here].name;
  hud.zoneCount.textContent = `${E.filledCount(state, here)}/${E.AREAS[here].slots}`;
  const wp = E.worldProgress(state) * 100;
  hud.fill.style.width = `${wp}%`;
  $('world-bar').setAttribute('aria-valuenow', wp.toFixed(1));
  hud.pct.textContent = `${wp < 10 ? wp.toFixed(1) : Math.floor(wp)}%`;
  hud.goal.textContent = E.isFinished(state) ? '' : `${E.AREAS[front].goal} (${E.filledCount(state, front)}/${E.AREAS[front].slots})`;

  const hasRide = E.VEHICLES.some(v => v !== 'foot' && E.owns(state, v));
  hud.ride.hidden = !hasRide; $('key-ride').hidden = !hasRide; $('btn-ride').hidden = !hasRide;
  hud.rideName.textContent = VEHICLE_NAME[riding()];

  let text = '', short = false;
  if (aim?.star) {
    text = `Catch the shooting star!`;
  } else if (aim?.npc !== undefined) {
    text = people.canGreet(aim.npc, now / 1000) ? `Say merry Christmas · <span class="cost">+${E.fmt(E.greetValue(state))} cheer</span>` : '';
  } else if (aim) {
    const { slot } = aim.view, gear = E.missingGear(state, slot.type);
    const need = E.TYPE_TOOL[slot.type], idx = E.TOOLS.findIndex(t => t.id === need);
    if (gear) {
      const u = E.upgrade(gear);
      text = `Needs the <span class="cost">${u.name}</span> · ${E.upgradeUnlocked(state, gear) ? `${E.fmt(E.upgradeCost(state, gear))} cheer in the shop` : 'coming to the shop soon'}`; short = true;
    } else if (E.TOOLS[state.tool].id !== need) { text = `Needs <span class="cost">${E.TOOLS[idx].name}</span>${touch ? '' : ` <kbd>${idx + 1}</kbd>`}`; short = true; }
    else { text = `Put up ${DECOR_LABEL[slot.type]} · <span class="cost">+${E.fmt(E.hangValue(state, slot.area))} cheer</span>`; }
  }
  if (text) { hud.prompt.innerHTML = text; hud.prompt.classList.toggle('short', short); }
  hud.prompt.classList.toggle('show', !!text);
  hud.cross.classList.toggle('on', !!text);
  if (!$('shop').hidden) renderShop(false);
}

function flashPrompt() {
  hud.prompt.animate?.([{ transform: 'translateX(-50%)' }, { transform: 'translateX(calc(-50% - 6px))' }, { transform: 'translateX(calc(-50% + 6px))' }, { transform: 'translateX(-50%)' }], { duration: 220 });
}
function bumpTag(id) { const el = $(id); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }

function toast(text, big = false) {
  if (!text) return;
  const el = document.createElement('div'); el.className = `toast${big ? ' big' : ''}`; el.textContent = text;
  $('toasts').prepend(el);
  while ($('toasts').children.length > 4) $('toasts').lastChild.remove();
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, big ? 4500 : 3800);
}

function floater(text) {
  const el = document.createElement('div'); el.className = 'floater'; el.textContent = text;
  el.style.left = `${innerWidth / 2 + (Math.random() * 40 - 20)}px`;
  el.style.top = `${innerHeight / 2 - 60}px`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 950);
}

// shop
let shopSig = '';
const SHOP_GROUPS = [
  { title: 'Gear', note: 'Lets you decorate new kinds of spot', ids: ['shovel', 'ladder', 'picker', 'cannon', 'reindeer'] },
  { title: 'Rides', note: 'Get around faster', ids: ['bike', 'sled'] },
  { title: 'Boosts', note: 'More cheer from everything you do', ids: ['carols', 'belt', 'cocoa'] },
];
function renderShop(force = true) {
  $('shop-cheer').textContent = E.fmt(state.cheer);
  $('shop-spirit').textContent = state.spirit ? `Christmas ${state.christmas} · Christmas Spirit ${state.spirit} (+${Math.round(state.spirit * E.SPIRIT_BONUS * 100)}% cheer)` : '';
  const front = E.frontier(state);
  const needed = new Set(world.slots.filter(sl => sl.area === front && !state.filled[sl.area][sl.si]).map(sl => E.missingGear(state, sl.type)).filter(Boolean));
  const rows = E.UPGRADES.map(u => {
    const unlocked = E.upgradeUnlocked(state, u.id), maxed = E.upgradeMaxed(state, u.id), cost = E.upgradeCost(state, u.id);
    return { u, unlocked, maxed, cost, can: unlocked && !maxed && state.cheer >= cost };
  });
  const sig = rows.map(r => `${r.u.id}${state.upgrades[r.u.id]}${r.unlocked}${r.can}`).join() + state.vehicle + state.badges.length + [...needed];
  if (!force && sig === shopSig) return;
  shopSig = sig;
  const list = $('shop-list');
  list.innerHTML = '';
  for (const grp of SHOP_GROUPS) {
    const h = document.createElement('li'); h.className = 'shop-h'; h.innerHTML = `${grp.title} <small>${grp.note}</small>`;
    list.appendChild(h);
    for (const { u, unlocked, maxed, cost, can } of rows.filter(r => grp.ids.includes(r.u.id))) {
      const li = document.createElement('li');
      li.className = `item${unlocked ? '' : ' locked'}${needed.has(u.id) && !maxed ? ' need' : ''}`;
      const lvl = state.upgrades[u.id], max = E.upgradeMax(u.id);
      li.innerHTML = `<h3>${unlocked ? u.name : '???'}${max > 1 && lvl ? `<span class="lvl">${lvl}/${max}</span>` : ''}${needed.has(u.id) && !maxed ? '<span class="tagline">Needed here</span>' : ''}</h3>
        <p>${unlocked ? u.desc : `Unlocks when you reach ${E.AREAS[u.unlock].name}`}</p>`;
      const b = document.createElement('button');
      const isRide = u.kind === 'vehicle', owned = isRide && maxed;
      b.textContent = !unlocked ? 'Locked' : owned ? (state.vehicle === u.id ? 'Riding' : 'Ride') : maxed ? (u.kind === 'gear' ? 'Owned' : 'Maxed') : `${E.fmt(cost)} cheer`;
      b.disabled = owned ? state.vehicle === u.id : !can;
      b.addEventListener('click', () => {
        if (owned) { E.ride(state, u.id); sfx.pick(); }
        else if (E.buy(state, u.id)) {
          sfx.buy();
          if (isRide) toast(`You got the ${u.name.toLowerCase()}! ${touch ? 'Tap Ride' : 'Press V'} to hop on and off.`, true);
          else if (u.kind === 'gear') toast(`Got the ${u.name}. ${u.desc}.`, true);
          refreshAccess(); badges();
        } else { sfx.deny(); return; }
        save(); renderShop(); renderHud(true);
      });
      li.appendChild(b); list.appendChild(li);
    }
  }
  const h = document.createElement('li'); h.className = 'shop-h';
  h.innerHTML = `Badges <small>${state.badges.length}/${E.BADGES.length} · each +${Math.round(E.BADGE_BONUS * 100)}% cheer</small>`;
  list.appendChild(h);
  const grid = document.createElement('li'); grid.className = 'badges';
  grid.innerHTML = E.BADGES.map(b => `<span class="badge${state.badges.includes(b.id) ? ' got' : ''}" title="${b.desc}"><b>${b.name}</b><small>${b.desc}</small></span>`).join('');
  list.appendChild(grid);
}

// ---------------------------------------------------------------- sheets / pause
const sheets = ['title', 'pause', 'shop', 'ending'];
const show = id => { $(id).hidden = false; };
const hide = id => { $(id).hidden = true; };
const anySheet = () => sheets.some(id => !$(id).hidden);

function pause(silent = false) {
  running = false; controls.enabled = false;
  controls.unlock();
  if (!silent && !anySheet()) show('pause');
}
function resume() {
  sheets.forEach(hide);
  running = true; controls.enabled = true;
  sfx.unlock();
  controls.lock();
}
controls.onLockChange = locked => { if (!locked && running && !touch) pause(); };
controls.onClick = interact;
controls.onTap = () => { if (running) { updateAim(); interact(); } };
controls.onJoy = (on, x, y, dx, dy) => {
  const j = $('joy'); j.style.display = on ? 'block' : 'none';
  if (on) { j.style.left = `${x}px`; j.style.top = `${y}px`; j.firstElementChild.style.transform = `translate(${dx}px, ${dy}px)`; }
};

function openShop() {
  if (!running) return;
  running = false; controls.enabled = false; controls.unlock();
  sheets.forEach(hide);
  renderShop(); show('shop');
}

addEventListener('keydown', e => {
  if (!$('title').hidden || !$('ending').hidden) return;
  if (e.code === 'KeyE' || e.code === 'Tab') { e.preventDefault(); $('shop').hidden ? openShop() : resume(); }
  else if (e.code === 'KeyN') toggleMute();
  else if (e.code === 'Escape' && !$('shop').hidden) resume();
  else if (!running) return;
  else if (/^Digit[1-5]$/.test(e.code)) selectTool(+e.code.slice(5) - 1);
  else if (e.code === 'KeyV') cycleVehicle();
  else if (e.code === 'KeyQ') selectTool(state.tool - 1);
  else if (e.code === 'KeyR') selectTool(state.tool + 1);
});
addEventListener('wheel', e => { if (running) selectTool(state.tool + Math.sign(e.deltaY)); }, { passive: true });
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', resume));
$('shop').addEventListener('click', e => { if (e.target.id === 'shop') resume(); });
$('btn-resume').addEventListener('click', resume);
$('btn-shop').addEventListener('click', openShop);
$('btn-ride').addEventListener('click', cycleVehicle);

function toggleMute() {
  sfx.muted = !sfx.muted;
  $('btn-mute').textContent = `Sound: ${sfx.muted ? 'off' : 'on'}`;
  try { localStorage.setItem(SAVE_KEY + '-muted', sfx.muted ? '1' : ''); } catch {}
}
$('btn-mute').addEventListener('click', toggleMute);
try { if (localStorage.getItem(SAVE_KEY + '-muted')) { sfx.muted = true; $('btn-mute').textContent = 'Sound: off'; } } catch {}

function spawn(fromSave) {
  const p = fromSave && state.pos && isFinite(state.pos.x) && isFinite(state.pos.z) ? state.pos : null;
  if (p) { player.pos.set(Math.min(p.x, maxXFor(E.frontier(state))), 0, p.z); controls.setView(p.yaw ?? 0, 0); }
  else { player.pos.copy(world.spawn.pos); controls.setView(world.spawn.yaw, 0); }
  player.rigYaw = controls.yaw;
  placeCamera();
}

function newGame(next = false) {
  state = next ? E.nextChristmas(state) : E.newState();
  if (sleigh) { scene.remove(sleigh); sleigh = null; }
  buildViews(); spawn(false); selectTool(0, true); save();
  $('hud').hidden = false; resume();
}
$('btn-start').addEventListener('click', () => { $('hud').hidden = false; resume(); });
$('btn-new').addEventListener('click', () => { if (confirm('Start over from your room? Your current progress will be lost.')) newGame(); });
$('btn-again').addEventListener('click', () => newGame(true));
$('btn-roam').addEventListener('click', resume);

// ---------------------------------------------------------------- boot
buildViews();
spawn(hadSave);
selectTool(state.tool, true);
if (hadSave) {
  $('btn-start').textContent = `Continue in ${E.AREAS[areaAt(player.pos.x, player.pos.z)].name.replace(/^(Your|The) /, m => m.toLowerCase())}`;
  $('btn-new').hidden = false;
  const earned = E.catchUp(state);
  if (earned >= 1) setTimeout(() => toast(`While you were away, your decorations made ${E.fmt(earned)} cheer.`), 400);
}
setInterval(save, 5000);
addEventListener('visibilitychange', () => { if (document.hidden) save(); });
addEventListener('pagehide', save);

// ---------------------------------------------------------------- loop
const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(clock.getDelta(), 0.1);
  const t = clock.elapsedTime;

  E.tick(state, dt);                      // cheer keeps coming even while paused
  state.lastTick = Date.now();

  if (running) { move(dt); updateAim(); } else { player.speed = 0; controls.apply(); }
  people.update(dt, t, player.pos);
  if (world.globe) world.globe.rotation.y += dt * 0.05;

  // doors ease open
  for (const d of world.doors) {
    const goal = d.isOpen ? d.open : d.closed;
    d.mesh.rotation.y += (goal - d.mesh.rotation.y) * Math.min(1, dt * 3);
  }

  // markers pulse; the one you're aiming at grows
  const front = E.frontier(state);
  for (let i = 0; i < views.length; i++) {
    const v = views[i]; if (!v.ghosts || v.slot.area > front) continue;
    const on = aim && aim.view === v;
    const pulse = reduceMotion ? 1 : 1 + Math.sin(t * 3 + i) * 0.08;
    for (const g of v.ghosts) { g.scale.setScalar(g.userData.baseSize * pulse * (on ? 1.35 : 1)); g.material.opacity = on ? 1 : v.gated ? 0.22 : 0.6; }
  }
  for (let i = anims.length - 1; i >= 0; i--) {
    const a = anims[i]; a.t += dt * 3.2;
    const k = a.t >= 1 ? 1 : 1 + 1.7 * Math.pow(a.t - 1, 3) + 0.7 * Math.pow(a.t - 1, 2); // easeOutBack
    a.obj.scale.copy(a.target).multiplyScalar(Math.max(0.001, k));
    if (a.t >= 1) anims.splice(i, 1);
  }

  // your ride
  const v = riding(), speed01 = Math.min(1, player.speed / E.vehicleSpeed(v));
  vehicles.show(v);
  let dy = controls.yaw - player.rigYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  player.rigYaw += dy * Math.min(1, dt * (v === 'reindeer' ? 4 : 8));
  vehicles.rig.position.set(player.pos.x, ground(player.pos.x, player.pos.z), player.pos.z);
  vehicles.rig.rotation.y = player.rigYaw;
  vehicles.animate(v, t, reduceMotion ? 0 : speed01);
  if (v === 'reindeer' && speed01 > 0.3) { bellT -= dt; if (bellT <= 0) { sfx.sleighBells(); bellT = 0.45; } }

  // what's in your hand
  hand.visible = v === 'foot';
  handKick = Math.max(0, handKick - dt * 5);
  hand.position.y = -0.24 + (reduceMotion ? 0 : Math.sin(player.bob) * 0.008) + handKick * 0.05;
  hand.rotation.z = handKick * 0.6;

  sky.position.copy(camera.position);
  if (snow) {
    const indoors = isIndoors(player.pos.x, player.pos.z);
    snow.visible = !indoors;
    if (!indoors) {
      const p = snow.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        let y = p.getY(i) - dt * 2.2; if (y < 0) y += 40;
        p.setY(i, y); p.setX(i, p.getX(i) + Math.sin(t + i) * dt * 0.3);
      }
      p.needsUpdate = true;
      snow.position.set(player.pos.x, camera.position.y - 12, player.pos.z);
    }
  }

  // shooting stars only come while you're playing
  {
    const st = shootingStar;
    if (st.group.visible) {
      st.life -= dt;
      st.group.position.addScaledVector(st.vel, dt);
      const fade = Math.min(1, st.life / 2);
      st.halo.material.opacity = 0.55 * fade * (reduceMotion ? 1 : 0.8 + Math.sin(t * 9) * 0.2);
      if (!reduceMotion) st.core.rotation.x += dt * 2;
      if (st.life <= 0) { st.group.visible = false; refreshAccess(); }
    } else if (running && !E.isFinished(state)) {
      st.next -= dt;
      if (st.next <= 0) { spawnStar(); st.next = E.STAR_EVERY[0] + Math.random() * (E.STAR_EVERY[1] - E.STAR_EVERY[0]); }
    }
  }

  if (sleigh) {
    sleigh.userData.t += dt;
    const s = sleigh.userData.t, o = sleigh.userData.from;
    sleigh.position.set(o.x - 140 + s * 26, o.y + 45 + Math.sin(s * 1.2) * 4, o.z - 60 + Math.sin(s * 0.3) * 20);
  }

  renderHud();
  composer.render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// small hook for automated checks
window.__game = { get state() { return state; }, E, interact, spawnStar, shootingStar, get aim() { return aim; }, camera, player, controls, bloom, scene, world, people, renderer, refreshAccess, buildViews, placeCamera };
