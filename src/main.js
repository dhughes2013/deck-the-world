import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import * as E from './economy.js';
import { buildZone } from './zones.js';
import { buildDecoration, buildGhost, buildHitbox, DECOR_LABEL, mat, PALETTE, GEOMETRY } from './decorations.js';
import { FPControls } from './controls.js';
import { sfx } from './audio.js';

const SAVE_KEY = 'deck-the-world-v1';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = id => document.getElementById(id);

// ---------------------------------------------------------------- state
function load() {
  try { const raw = localStorage.getItem(SAVE_KEY); return raw ? E.deserialize(raw) : null; } catch { return null; }
}
function save() {
  state.lastTick = Date.now();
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
    <li>Aim at a <span class="dash">dashed ring</span> and tap to hang a decoration. Tap <b>Craft</b> to make more.</li>
    <li>Decorations make <strong>Cheer</strong>. Spend it in the <b>Workshop</b> on elves and tools.</li>
    <li>Decorate everything in an area to open the way out.</li>`;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, touch ? 1.5 : 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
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

const hemi = new THREE.HemisphereLight(0x9fb7e0, 0x2a2018, 0.6);
const moon = new THREE.DirectionalLight(0xbcd0ff, 0.6); moon.position.set(-30, 60, 20);
const warm = new THREE.PointLight(0xffb36b, 0, 14, 1.6);
scene.add(hemi, moon, warm);

// a paper star held in your hand, bottom-right of view
const hand = new THREE.Group();
const handStar = new THREE.Mesh(GEOMETRY.star, mat(PALETTE.gold, 1, 0.6)); handStar.scale.setScalar(0.06);
hand.add(handStar);
hand.position.set(0.28, -0.24, -0.5);
camera.add(hand);
const handLight = new THREE.PointLight(0xffd9a0, 0.4, 1.2); hand.add(handLight);

// ---------------------------------------------------------------- sky + snow
function makeSky(kind) {
  const g = new THREE.SphereGeometry(1500, 24, 12);
  const top = new THREE.Color(kind === 'space' ? 0x02030a : 0x0a1430), bot = new THREE.Color(kind === 'space' ? 0x0a0f24 : 0x34405e);
  const cols = [], p = g.attributes.position, c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { c.copy(bot).lerp(top, Math.max(0, p.getY(i) / 1500)); cols.push(c.r, c.g, c.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  const sky = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  const grp = new THREE.Group(); grp.add(sky);
  if (kind === 'night') {
    const m = new THREE.Mesh(new THREE.SphereGeometry(40, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff4d6, fog: false }));
    m.position.set(-500, 600, -900); grp.add(m);
    const sp = []; for (let i = 0; i < 700; i++) { const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.9 + 0.1, Math.random() - 0.5).normalize().multiplyScalar(1400); sp.push(v.x, v.y, v.z); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    grp.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.5, sizeAttenuation: false, fog: false })));
  }
  return grp;
}

function makeSnow(area) {
  const n = touch ? 1200 : 2500, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * area; pos[i * 3 + 1] = Math.random() * 40; pos[i * 3 + 2] = (Math.random() - 0.5) * area; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.12, transparent: true, opacity: 0.85, depthWrite: false }));
  pts.userData.area = area;
  return pts;
}

// ---------------------------------------------------------------- zone loading
let zone = null;          // built zone description
let zoneRoot = null;      // THREE.Group with everything for the current zone
let slotViews = [];       // per slot: { ghost, hitbox, deco }
let hitboxes = [];
let exitView = null;
let snow = null;
const player = { pos: new THREE.Vector3(), vy: 0, bob: 0 };
const anims = [];         // pop-in animations

function labelSprite(text, sub) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 160;
  const x = c.getContext('2d');
  x.fillStyle = '#f4ead6'; x.beginPath(); x.roundRect(8, 8, 496, 144, 18); x.fill();
  x.fillStyle = '#b8322a'; x.font = '800 50px Fraunces, Georgia, serif'; x.textAlign = 'center'; x.fillText(text, 256, 74);
  x.fillStyle = '#5b4636'; x.font = '700 30px "Atkinson Hyperlegible", sans-serif'; x.fillText(sub, 256, 122);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false }));
  return s;
}

function buildExit() {
  if (!zone.exit) return null;
  const k = zone.speed / 3;                       // scale gates with the zone
  const g = new THREE.Group();
  g.position.copy(zone.exit.pos);
  if (zone.ground) g.position.y = zone.ground(g.position.x, g.position.z);
  const posts = [];
  for (const sx of [-1, 1]) { const p = new THREE.Mesh(GEOMETRY.box, mat(PALETTE.cranberry)); p.scale.set(0.12 * k, 2.4 * k, 0.12 * k); p.position.set(sx * 0.65 * k, 1.2 * k, 0); g.add(p); posts.push(p); }
  const top = new THREE.Mesh(GEOMETRY.box, mat(PALETTE.snow)); top.scale.set(1.5 * k, 0.14 * k, 0.14 * k); top.position.y = 2.4 * k; g.add(top);
  const gate = new THREE.Mesh(new THREE.PlaneGeometry(1.3 * k, 2.3 * k), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
  gate.position.y = 1.17 * k; g.add(gate);
  // face the player's spawn
  const d = zone.spawn.pos.clone().sub(g.position); g.rotation.y = Math.atan2(d.x, d.z);
  zoneRoot.add(g);
  const view = { group: g, gate, k, label: null, open: null };
  refreshExit(view);
  return view;
}

function refreshExit(view = exitView) {
  if (!view) return;
  const open = E.zoneComplete(state, state.zone);
  if (view.open === open) return;
  view.open = open;
  if (view.label) { view.group.remove(view.label); view.label.material.map.dispose(); }
  const n = E.filledCount(state, state.zone), t = E.ZONES[state.zone].slots;
  view.label = labelSprite(zone.exit.label, open ? 'Walk through to go on' : `Decorate everything first (${n}/${t})`);
  view.label.scale.set(1.6 * view.k, 0.5 * view.k, 1);
  view.label.position.y = 3.0 * view.k;
  view.group.add(view.label);
  view.gate.material.opacity = open ? 0.55 : 0;
}

function enterZone(i, { fromSave = false } = {}) {
  if (zoneRoot) {
    scene.remove(zoneRoot);
    zoneRoot.traverse(o => { if (o.geometry && !Object.values(GEOMETRY).includes(o.geometry)) o.geometry.dispose(); });
  }
  state.zone = i;
  zone = buildZone(i);
  zoneRoot = new THREE.Group();
  zoneRoot.add(zone.group);
  zoneRoot.add(makeSky(zone.sky ?? 'indoor'));
  scene.add(zoneRoot);
  scene.background = new THREE.Color(zone.outdoor ? 0x0a1430 : 0x0b1322);
  scene.fog = zone.outdoor ? new THREE.FogExp2(zone.sky === 'space' ? 0x02030a : 0x1a2440, zone.sky === 'space' ? 0.0006 : 1.4 / (zone.reach * 6)) : null;
  camera.far = zone.outdoor ? 3000 : 60; camera.updateProjectionMatrix();

  slotViews = zone.slots.map((slot, si) => {
    const parent = slot.parent ?? zoneRoot;
    if (state.filled[i][si]) { const d = buildDecoration(slot); parent.add(d); return { deco: d }; }
    const ghost = buildGhost(slot), hit = buildHitbox(slot);
    hit.userData.si = si;
    parent.add(ghost, hit);
    return { ghost, hitbox: hit };
  });
  hitboxes = slotViews.map(v => v.hitbox).filter(Boolean);
  exitView = buildExit();

  snow = null;
  if (zone.outdoor && zone.sky !== 'space' && !reduceMotion) { snow = makeSnow(Math.min(160, zone.reach * 4)); zoneRoot.add(snow); }

  if (zone.light) { warm.position.set(...zone.light.warm); warm.intensity = 0; }
  player.pos.copy(zone.spawn.pos);
  controls.setView(zone.spawn.yaw, zone.pitch ?? 0);
  placeCamera();
  updateLighting();
  if (!fromSave) save();
  renderHud(true);
  if (i === 6 && E.isFinished(state) && !state.endingSeen) setTimeout(finale, 1500);
}

function updateLighting() {
  const p = E.filledCount(state, state.zone) / E.ZONES[state.zone].slots;
  if (zone.outdoor) {
    hemi.intensity = 0.45 + p * 0.35; moon.intensity = zone.sky === 'space' ? 1.1 : 0.55;
    warm.intensity = 0;
  } else {
    hemi.intensity = 0.35 + p * 0.3; moon.intensity = 0.15;
    warm.intensity = 0.6 + p * 3.2;
  }
}

// ---------------------------------------------------------------- controls & movement
const controls = new FPControls(camera, canvas);
const raycaster = new THREE.Raycaster();
const CENTER = new THREE.Vector2(0, 0);
let aim = null;     // { si }
let running = false;

function collide(p) {
  const b = zone.bounds;
  if (zone.radius) {
    const l = Math.hypot(p.x, p.z); if (l > zone.radius) { p.x *= zone.radius / l; p.z *= zone.radius / l; }
  }
  p.x = Math.max(b.minX, Math.min(b.maxX, p.x));
  p.z = Math.max(b.minZ, Math.min(b.maxZ, p.z));
  for (const c of zone.colliders) {
    if (p.x > c.minX && p.x < c.maxX && p.z > c.minZ && p.z < c.maxZ) {
      const dl = p.x - c.minX, dr = c.maxX - p.x, dn = p.z - c.minZ, df = c.maxZ - p.z;
      const m = Math.min(dl, dr, dn, df);
      if (m === dl) p.x = c.minX; else if (m === dr) p.x = c.maxX; else if (m === dn) p.z = c.minZ; else p.z = c.maxZ;
    }
  }
}

function placeCamera() {
  const ground = zone.ground ? zone.ground(player.pos.x, player.pos.z) : 0;
  const eye = zone.eye * (zone.speed > 10 ? 1 + zone.speed / 40 : 1);   // big zones: you're "taller" so you can see over things
  camera.position.set(player.pos.x, ground + eye + Math.sin(player.bob) * 0.03, player.pos.z);
  controls.apply();
}

function move(dt) {
  const it = controls.intent();
  const speed = zone.speed * (it.sprint ? 1.8 : 1);
  const next = player.pos.clone();
  next.x += it.x * speed * dt; next.z += it.z * speed * dt;
  collide(next);
  const moving = Math.hypot(it.x, it.z) > 0.1;
  player.bob += moving && !reduceMotion ? dt * speed * 2.2 : 0;
  player.pos.copy(next);
  placeCamera();

  // exit gate
  if (exitView && exitView.open && !transitioning) {
    const d = Math.hypot(player.pos.x - exitView.group.position.x, player.pos.z - exitView.group.position.z);
    if (d < 0.9 * exitView.k) goTo(state.zone + 1);
  }
}

function updateAim() {
  raycaster.setFromCamera(CENTER, camera);
  raycaster.far = zone.reach;
  const hit = hitboxes.length ? raycaster.intersectObjects(hitboxes, false)[0] : null;
  aim = hit ? { si: hit.object.userData.si } : null;
}

// ---------------------------------------------------------------- actions
function craftAction(fromKey = false) {
  const n = E.craft(state);
  sfx.craft();
  floater(`+${E.fmt(n)}`, fromKey ? null : undefined);
  handKick = 1;
  bumpTag('tag-dec');
}

function interact() {
  if (!running) return;
  if (aim) {
    const si = aim.si, cost = E.slotCost(state, state.zone);
    if (state.decorations < cost) { sfx.deny(); flashPrompt(); return; }
    hangSlot(si, true);
  } else craftAction();
}

function hangSlot(si, byPlayer) {
  const zi = state.zone;
  const r = byPlayer ? E.hang(state, zi, si) : { bonus: 0 };
  if (!r) return;
  const v = slotViews[si], slot = zone.slots[si];
  const parent = slot.parent ?? zoneRoot;
  parent.remove(v.ghost, v.hitbox);
  v.hitbox.geometry.dispose();
  hitboxes = hitboxes.filter(h => h !== v.hitbox);
  const d = buildDecoration(slot);
  parent.add(d);
  slotViews[si] = { deco: d };
  anims.push({ obj: d, t: 0, target: d.scale.clone() });
  d.scale.setScalar(0.001);
  if (byPlayer) { sfx.hang(); if (r.bonus) floater(`+${E.fmt(r.bonus)} cheer`, 'gold'); }
  afterFill();
}

function afterFill() {
  updateLighting();
  const zi = state.zone;
  if (E.zoneComplete(state, zi)) {
    refreshExit();
    if (E.isFinished(state)) { finale(); return; }
    sfx.zone();
    toast(`${E.ZONES[zi].name} is decorated!`, true);
    toast(zone.exit ? `${zone.exit.label} is open. Look for the red gate.` : '');
  } else if (exitView) {
    exitView.open = null; refreshExit();
  }
  save();
}

let transitioning = false;
let sleigh = null;
function goTo(i) {
  if (!E.canEnter(state, i) || transitioning) return;
  transitioning = true;
  $('fade').classList.add('on');
  setTimeout(() => {
    enterZone(i);
    $('fade').classList.remove('on');
    transitioning = false;
    toast(E.ZONES[i].blurb);
  }, 480);
}

// ---------------------------------------------------------------- finale
function finale() {
  if (state.zone !== 6) { toast('The whole world is decorated! Head to the North Pole lookout (M).', true); return; }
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
  zoneRoot.add(sleigh);
  setTimeout(() => {
    const mins = Math.round((state.finishedAt - state.startedAt) / 60000);
    $('ending-text').textContent = `You decorated ${E.ZONES.reduce((n, z) => n + z.slots, 0)} places, from one paper chain in your room to the whole planet, in ${mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins} minutes`}. Everyone made it to Christmas because of you.`;
    pause(true); show('ending');
  }, 9000);
}

// ---------------------------------------------------------------- HUD
const hudEls = { dec: $('dec'), decRate: $('dec-rate'), cheer: $('cheer'), cheerRate: $('cheer-rate'), zoneName: $('zone-name'), zoneCount: $('zone-count'), worldFill: $('world-fill'), worldPct: $('world-pct'), prompt: $('prompt'), cross: $('crosshair') };
let lastHud = 0;
function renderHud(force = false) {
  const now = performance.now();
  if (!force && now - lastHud < 100) return;
  lastHud = now;
  hudEls.dec.textContent = E.fmt(state.decorations);
  const ar = E.autoCraftPerSec(state);
  hudEls.decRate.textContent = ar ? `+${E.fmt(ar)}/s from elves` : `+${E.fmt(E.craftPerClick(state))} per craft`;
  hudEls.cheer.textContent = E.fmt(state.cheer);
  hudEls.cheerRate.textContent = `+${E.fmt(E.cheerPerSec(state))}/s`;
  hudEls.zoneName.textContent = E.ZONES[state.zone].name;
  hudEls.zoneCount.textContent = `${E.filledCount(state, state.zone)}/${E.ZONES[state.zone].slots}`;
  const wp = E.worldProgress(state) * 100;
  hudEls.worldFill.style.width = `${wp}%`;
  $('world-bar').setAttribute('aria-valuenow', wp.toFixed(1));
  hudEls.worldPct.textContent = `${wp < 10 ? wp.toFixed(1) : Math.floor(wp)}%`;

  if (aim) {
    const cost = E.slotCost(state, state.zone), slot = zone.slots[aim.si];
    const short = state.decorations < cost;
    hudEls.prompt.innerHTML = `Hang ${DECOR_LABEL[slot.type]} · <span class="cost">${E.fmt(cost)} decorations</span>`;
    hudEls.prompt.classList.toggle('short', short);
    hudEls.prompt.classList.add('show');
    hudEls.cross.classList.add('on');
  } else {
    hudEls.prompt.classList.remove('show');
    hudEls.cross.classList.remove('on');
  }
  if (!$('workshop').hidden) renderShop(false);
}

function flashPrompt() {
  const p = hudEls.prompt; p.animate?.([{ transform: 'translateX(-50%)' }, { transform: 'translateX(calc(-50% - 6px))' }, { transform: 'translateX(calc(-50% + 6px))' }, { transform: 'translateX(-50%)' }], { duration: 220 });
}

function bumpTag(id) {
  const el = $(id); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
}

function toast(text, big = false) {
  if (!text) return;
  const el = document.createElement('div'); el.className = `toast${big ? ' big' : ''}`; el.textContent = text;
  $('toasts').prepend(el);
  while ($('toasts').children.length > 4) $('toasts').lastChild.remove();
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, big ? 4500 : 3200);
}

function floater(text, kind) {
  const el = document.createElement('div'); el.className = 'floater'; el.textContent = text;
  el.style.left = `${innerWidth / 2 + (Math.random() * 40 - 20)}px`;
  el.style.top = `${innerHeight / 2 - 40 - (kind === 'gold' ? 30 : 0)}px`;
  if (kind !== 'gold') el.style.color = 'var(--snow)';
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 950);
}

// workshop
let shopSig = '';
function renderShop(force = true) {
  $('shop-cheer').textContent = E.fmt(state.cheer);
  const rows = E.UPGRADES.map(u => {
    const unlocked = E.upgradeUnlocked(state, u.id), cost = E.upgradeCost(state, u.id);
    return { u, unlocked, cost, can: unlocked && state.cheer >= cost };
  });
  const sig = rows.map(r => `${r.u.id}${state.upgrades[r.u.id]}${r.unlocked}${r.can}`).join();
  if (!force && sig === shopSig) return;
  shopSig = sig;
  const list = $('shop-list');
  list.innerHTML = '';
  for (const { u, unlocked, cost, can } of rows) {
    const li = document.createElement('li'); li.className = `item${unlocked ? '' : ' locked'}`;
    const lvl = state.upgrades[u.id];
    li.innerHTML = `<h3>${unlocked ? u.name : '???'}${lvl ? `<span class="lvl">×${lvl}</span>` : ''}</h3>
      <p>${unlocked ? u.desc : `Unlocks in ${E.ZONES[u.unlockZone].name}`}</p>`;
    const b = document.createElement('button');
    b.textContent = unlocked ? `${E.fmt(cost)} cheer` : 'Locked';
    b.disabled = !can;
    b.addEventListener('click', () => {
      if (E.buy(state, u.id)) { sfx.buy(); save(); renderShop(); renderHud(true); } else sfx.deny();
    });
    li.appendChild(b);
    list.appendChild(li);
  }
}

function renderMap() {
  const list = $('map-list'); list.innerHTML = '';
  const frontier = E.frontierZone(state);
  E.ZONES.forEach((z, i) => {
    const li = document.createElement('li');
    const done = E.zoneComplete(state, i), open = i <= frontier;
    li.className = `item${open ? '' : ' locked'}${done ? ' done' : ''}`;
    li.innerHTML = `<h3>${open ? z.name : '???'}</h3><p>${open ? `${E.filledCount(state, i)}/${z.slots} decorated` : 'Finish the last place first'}</p>`;
    const b = document.createElement('button');
    b.textContent = i === state.zone ? 'You are here' : open ? 'Go' : 'Locked';
    b.disabled = !open || i === state.zone;
    b.addEventListener('click', () => { hide('map'); resume(); goTo(i); });
    li.appendChild(b); list.appendChild(li);
  });
}

// ---------------------------------------------------------------- sheets / pause
const sheets = ['title', 'pause', 'workshop', 'map', 'ending'];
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
controls.onLockChange = locked => {
  if (!locked && running && !touch) pause();
};
controls.onClick = interact;
controls.onTap = () => { if (running) interact(); };
controls.onJoy = (on, x, y, dx, dy) => {
  const j = $('joy'); j.style.display = on ? 'block' : 'none';
  if (on) { j.style.left = `${x}px`; j.style.top = `${y}px`; j.firstElementChild.style.transform = `translate(${dx}px, ${dy}px)`; }
};

function openPanel(id) {
  if (!running && id !== 'map') return;
  running = false; controls.enabled = false; controls.unlock();
  sheets.forEach(hide);
  if (id === 'workshop') renderShop(); else renderMap();
  show(id);
}

addEventListener('keydown', e => {
  if ($('title').hidden === false || !$('ending').hidden) return;
  if (e.code === 'KeyE' || e.code === 'Tab') { e.preventDefault(); $('workshop').hidden ? openPanel('workshop') : resume(); }
  else if (e.code === 'KeyM') { $('map').hidden ? openPanel('map') : resume(); }
  else if (e.code === 'KeyF' && running) craftAction(true);
  else if (e.code === 'KeyN') toggleMute();
  else if (e.code === 'Escape' && (!$('workshop').hidden || !$('map').hidden)) resume();
});
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', resume));
$('workshop').addEventListener('click', e => { if (e.target.id === 'workshop') resume(); });
$('map').addEventListener('click', e => { if (e.target.id === 'map') resume(); });
$('btn-resume').addEventListener('click', resume);
$('btn-craft').addEventListener('touchstart', e => { e.preventDefault(); if (running) craftAction(); }, { passive: false });
$('btn-craft').addEventListener('click', () => { if (running) craftAction(); });
$('btn-shop').addEventListener('click', () => openPanel('workshop'));
$('btn-map').addEventListener('click', () => openPanel('map'));

function toggleMute() {
  sfx.muted = !sfx.muted;
  $('btn-mute').textContent = `Sound: ${sfx.muted ? 'off' : 'on'}`;
  try { localStorage.setItem(SAVE_KEY + '-muted', sfx.muted ? '1' : ''); } catch {}
}
$('btn-mute').addEventListener('click', toggleMute);
try { if (localStorage.getItem(SAVE_KEY + '-muted')) { sfx.muted = true; $('btn-mute').textContent = 'Sound: off'; } } catch {}

function startGame() {
  $('hud').hidden = false;
  resume();
}
$('btn-start').addEventListener('click', startGame);
$('btn-new').addEventListener('click', () => {
  if (!confirm('Start over from your room? Your current progress will be lost.')) return;
  state = E.newState(); save(); enterZone(0); startGame();
});
$('btn-again').addEventListener('click', () => { state = E.newState(); save(); enterZone(0); $('hud').hidden = false; resume(); });
$('btn-roam').addEventListener('click', () => { resume(); });

if (hadSave) {
  $('btn-start').textContent = `Continue in ${E.ZONES[state.zone].name.replace(/^Your /, 'your ')}`;
  $('btn-new').hidden = false;
  const before = state.decorations;
  const away = E.catchUp(state);
  if (away > 60 && state.decorations - before >= 1) setTimeout(() => toast(`While you were away, your elves made ${E.fmt(state.decorations - before)} decorations.`), 400);
}

// autosave
setInterval(save, 5000);
addEventListener('visibilitychange', () => { if (document.hidden) save(); });
addEventListener('pagehide', save);

// ---------------------------------------------------------------- loop
let handKick = 0;
const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(clock.getDelta(), 0.1);
  const t = clock.elapsedTime;

  // economy runs whether or not you're paused (it's an idle game)
  const hung = E.tick(state, dt);
  state.lastTick = Date.now();
  for (const h of hung) {
    if (h.zi === state.zone) { hangSlot(h.si, false); sfx.crew(); }
    else if (E.zoneComplete(state, h.zi)) { toast(`Your crew finished ${E.ZONES[h.zi].name}!`, true); if (E.isFinished(state)) finale(); }
  }

  if (running) { move(dt); updateAim(); } else controls.apply();
  zone.update?.(dt, t);

  // ghost markers pulse; the targeted one grows
  for (let i = 0; i < slotViews.length; i++) {
    const g = slotViews[i].ghost; if (!g) continue;
    const base = g.userData.baseSize, on = aim && aim.si === i;
    const pulse = reduceMotion ? 1 : 1 + Math.sin(t * 3 + i) * 0.08;
    g.scale.setScalar(base * pulse * (on ? 1.35 : 1));
    g.material.opacity = on ? 1 : 0.6;
  }
  for (let i = anims.length - 1; i >= 0; i--) {
    const a = anims[i]; a.t += dt * 3.2;
    const k = a.t >= 1 ? 1 : 1 + 1.7 * Math.pow(a.t - 1, 3) + 0.7 * Math.pow(a.t - 1, 2); // easeOutBack
    a.obj.scale.copy(a.target).multiplyScalar(Math.max(0.001, k));
    if (a.t >= 1) anims.splice(i, 1);
  }
  if (exitView?.open && !reduceMotion) exitView.gate.material.opacity = 0.4 + Math.sin(t * 2.5) * 0.15;

  // hand
  handKick = Math.max(0, handKick - dt * 5);
  hand.position.y = -0.24 + (reduceMotion ? 0 : Math.sin(player.bob) * 0.008) + handKick * 0.05;
  handStar.rotation.z = t * (reduceMotion ? 0 : 0.6) + handKick * 2;

  if (snow) {
    const p = snow.geometry.attributes.position, a = snow.userData.area;
    for (let i = 0; i < p.count; i++) {
      let y = p.getY(i) - dt * 2.2; if (y < 0) y += 40;
      p.setY(i, y); p.setX(i, p.getX(i) + Math.sin(t + i) * dt * 0.3);
    }
    p.needsUpdate = true;
    snow.position.set(player.pos.x, 0, player.pos.z);
  }

  if (sleigh) {
    sleigh.userData.t += dt;
    const s = sleigh.userData.t;
    sleigh.position.set(-140 + s * 26, 70 + Math.sin(s * 1.2) * 4, -60 + Math.sin(s * 0.3) * 20);
    sleigh.rotation.y = -0.1;
  }

  renderHud();
  composer.render();
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- boot
try {
  enterZone(state.zone, { fromSave: true });
} catch (err) {
  console.error(err);
}
requestAnimationFrame(frame);

// tiny debug hook for automated checks
window.__game = { get state() { return state; }, E, goTo, enterZone, interact, get aim() { return aim; }, camera, player, controls, bloom, scene };
