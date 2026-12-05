// What you see of your ride from the driver's seat. Everything is modelled
// facing -z (the way the camera looks at yaw 0) around the rider at the origin.
import * as THREE from 'three';
import { mat, PALETTE, GEOMETRY as G, facet } from './decorations.js';

function box(parent, w, h, d, color, x, y, z, emissive = 0) {
  const m = new THREE.Mesh(G.box, mat(color, emissive ? 1 : 0, emissive || 1));
  m.scale.set(w, h, d); m.position.set(x, y, z); parent.add(m);
  return m;
}

function bike() {
  const g = new THREE.Group();
  box(g, 0.62, 0.04, 0.04, 0x9aa0a6, 0, 1.12, -0.55);                 // handlebar
  box(g, 0.1, 0.06, 0.06, PALETTE.cranberry, -0.33, 1.12, -0.55);     // grips
  box(g, 0.1, 0.06, 0.06, PALETTE.cranberry, 0.33, 1.12, -0.55);
  box(g, 0.04, 0.5, 0.04, 0x9aa0a6, 0, 0.88, -0.6).rotation.x = -0.3; // stem
  const wheel = new THREE.Mesh(facet(new THREE.TorusGeometry(0.33, 0.035, 6, 18)), mat(0x222222));
  wheel.rotation.y = Math.PI / 2; wheel.position.set(0, 0.33, -0.98); g.add(wheel);
  box(g, 0.34, 0.24, 0.26, 0x7a4b2a, 0, 0.92, -0.86);                 // basket
  box(g, 0.08, 0.08, 0.05, 0xfff1cc, 0, 1.0, -1.0, 2.5);              // lamp
  box(g, 0.05, 0.05, 0.05, PALETTE.gold, 0.2, 1.17, -0.55, 0.8);      // bell
  return { group: g, wheel };
}

function sled() {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    box(g, 0.05, 0.05, 2.0, 0x8a8f96, s * 0.3, 0.05, -0.7);           // runners
    box(g, 0.05, 0.3, 0.05, 0x8a8f96, s * 0.3, 0.2, -1.7).rotation.x = 0.7;
    box(g, 0.05, 0.9, 0.05, 0x7a4b2a, s * 0.3, 0.55, -0.42);          // handle posts
  }
  box(g, 0.72, 0.05, 0.06, 0x7a4b2a, 0, 1.02, -0.42);                 // handle
  box(g, 0.62, 0.05, 0.5, 0x9b6b43, 0, 0.42, -1.0);                   // seat
  box(g, 0.62, 0.45, 0.05, 0x9b6b43, 0, 0.66, -0.76);                 // seat back
  box(g, 0.3, 0.22, 0.3, PALETTE.cranberry, 0, 0.56, -1.05);          // a parcel riding up front
  box(g, 0.32, 0.04, 0.06, PALETTE.gold, 0, 0.6, -1.05, 0.6);
  return { group: g };
}

function reindeer(lead) {
  const g = new THREE.Group(), fur = 0x7a5236;
  box(g, 0.42, 0.46, 1.05, fur, 0, 1.0, 0);
  box(g, 0.2, 0.5, 0.22, fur, 0, 1.35, -0.5).rotation.x = 0.5;        // neck
  box(g, 0.24, 0.24, 0.42, fur, 0, 1.6, -0.75);                       // head
  box(g, 0.1, 0.1, 0.1, lead ? 0xff2a2a : 0x2b1a12, 0, 1.56, -0.98, lead ? 4 : 0);
  for (const s of [-1, 1]) {
    box(g, 0.04, 0.34, 0.04, 0xd9c7a0, s * 0.1, 1.86, -0.66).rotation.z = -s * 0.4;
    box(g, 0.04, 0.2, 0.04, 0xd9c7a0, s * 0.2, 1.98, -0.66).rotation.z = -s * 1.1;
  }
  box(g, 0.44, 0.08, 0.1, PALETTE.cranberry, 0, 1.22, -0.36);         // collar…
  box(g, 0.07, 0.07, 0.07, PALETTE.gold, 0, 1.14, -0.42, 1.2);        // …with a bell
  const legs = [];
  for (const [x, z] of [[-0.14, -0.4], [0.14, -0.4], [-0.14, 0.4], [0.14, 0.4]]) {
    const pivot = new THREE.Group(); pivot.position.set(x, 0.8, z);
    const m = new THREE.Mesh(G.box, mat(0x5a3d28)); m.scale.set(0.1, 0.8, 0.1); m.position.y = -0.4;
    pivot.add(m); g.add(pivot); legs.push(pivot);
  }
  return { group: g, legs };
}

function reindeerSleigh() {
  const g = new THREE.Group();
  box(g, 1.5, 0.5, 0.12, PALETTE.cranberry, 0, 0.72, -1.0);           // dash
  box(g, 1.56, 0.05, 0.16, PALETTE.gold, 0, 0.99, -1.0, 0.35);
  for (const s of [-1, 1]) {
    box(g, 0.1, 0.5, 1.6, PALETTE.cranberry, s * 0.75, 0.72, -0.2);   // sides
    box(g, 0.06, 0.06, 2.6, PALETTE.gold, s * 0.7, 0.08, -0.4, 0.4);  // runners
    box(g, 0.02, 0.02, 6.2, 0x2b1a12, s * 0.35, 1.25, -4.0);          // reins
  }
  const team = [];
  [[-0.6, -3.0], [0.6, -3.0], [-0.6, -5.2], [0.6, -5.2], [0, -7.4]].forEach(([x, z], i) => {
    const r = reindeer(i === 4); r.group.position.set(x, 0, z); g.add(r.group); team.push(r);
  });
  return { group: g, team };
}

export function buildVehicles() {
  const rig = new THREE.Group();
  const v = { bike: bike(), sled: sled(), reindeer: reindeerSleigh() };
  for (const k of Object.keys(v)) { v[k].group.visible = false; rig.add(v[k].group); }
  return {
    rig,
    show(id) { for (const k of Object.keys(v)) v[k].group.visible = k === id; },
    /** t: seconds, speed01: 0 when standing still .. 1 at full speed */
    animate(id, t, speed01) {
      if (id === 'bike') v.bike.wheel.rotation.x -= speed01 * 0.5;
      if (id === 'reindeer') {
        v.reindeer.team.forEach((r, i) => {
          r.group.position.y = Math.abs(Math.sin(t * 7 + i * 1.3)) * 0.12 * speed01;
          r.legs.forEach((l, k) => { l.rotation.x = Math.sin(t * 14 + i * 1.3 + (k % 2 ? Math.PI : 0) + (k > 1 ? 1 : 0)) * 0.7 * speed01; });
        });
      }
    },
  };
}

export const EYE = { foot: 1.6, bike: 1.72, sled: 1.5, reindeer: 1.95 };
export const VEHICLE_NAME = { foot: 'On foot', bike: 'Bicycle', sled: 'Sleigh', reindeer: 'Reindeer Sleigh' };
