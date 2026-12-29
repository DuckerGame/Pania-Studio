import * as THREE from 'three';
import { block } from './shapes';
import { toon, glow, glass } from './materials';
import { canvasTexture, pill, signFont } from './textures';
import { FX_LAYER } from './picture';
import type { NavGrid } from './nav';

/**
 * The Pania café look of the default office: honey oak, cream plaster, cobalt enamel, brass and a striped
 * awning, after the taverns and bakeries of Lumeria. Everything stands where the office had something before.
 * Nothing here draws from rand(): the seeded look of the rest of the office stays as it was.
 */
export const CAFE = {
  oak: '#d3a271',
  oakDark: '#8a5836',
  walnut: '#54331f',
  cream: '#f6ead2',
  marble: '#f3efe6',
  cobalt: '#2c62a8',
  brass: '#d9a441',
  iron: '#3b2c26',
  butter: '#f4c95d',
};

const mesh = (parent: THREE.Object3D, g: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, shadow = true) => {
  const m = new THREE.Mesh(g, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  parent.add(m);
  return m;
};
/** y is the underside, like the box() of office.ts */
const box = (p: THREE.Object3D, w: number, h: number, d: number, color: string, x: number, y: number, z: number, shadow = true) => mesh(p, block(w, h, d), toon(color), x, y + h / 2, z, shadow);
const round = (p: THREE.Object3D, r0: number, r1: number, h: number, color: string, x: number, y: number, z: number, sides = 14, shadow = true) =>
  mesh(p, new THREE.CylinderGeometry(r0, r1, h, sides * 2), toon(color), x, y + h / 2, z, shadow);
/** a soft cushion: a flattened sphere */
const cushion = (p: THREE.Object3D, w: number, h: number, d: number, color: string, x: number, y: number, z: number) => {
  const m = mesh(p, new THREE.SphereGeometry(0.5, 28, 14), toon(color), x, y + h / 2, z);
  m.scale.set(w, h, d);
  return m;
};
const seeThrough = (p: THREE.Object3D, g: THREE.BufferGeometry, x: number, y: number, z: number, color = '#e6f4ff', opacity = 0.28) => {
  const m = new THREE.Mesh(g, glass(color, opacity));
  m.position.set(x, y, z);
  m.layers.set(FX_LAYER);
  p.add(m);
  return m;
};

/** Oak panelling for the lower part of a wall, 0.8 m to a repeat. */
export function panelling(length: number) {
  const t = canvasTexture(32, 32, (g) => {
    g.fillStyle = '#a56c3f';
    g.fillRect(0, 0, 32, 32);
    g.fillStyle = '#c08650';
    g.fillRect(0, 0, 32, 3);
    g.fillStyle = '#7d4c2c';
    g.fillRect(0, 3, 32, 1);
    g.fillRect(0, 29, 32, 3);
    for (const x of [0, 16]) {
      g.fillStyle = '#7d4c2c';
      g.fillRect(x + 3, 7, 11, 1);
      g.fillRect(x + 3, 7, 1, 18);
      g.fillStyle = '#c99260';
      g.fillRect(x + 3, 24, 11, 1);
      g.fillRect(x + 13, 7, 1, 18);
      g.fillStyle = '#b0764a';
      g.fillRect(x + 5, 9, 7, 14);
    }
  });
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.set(length / 0.8, 1);
  return toon('#ffffff', { map: t });
}

/** Bentwood café chair with a round cushion; the seat is 0.44 high, like the office chair it stands in for. */
export function cafeChair(g: THREE.Object3D, seat = 0.44, cushionColor = CAFE.cobalt) {
  for (const [x, z] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.15], [0.17, 0.15]]) {
    const leg = round(g, 0.022, 0.018, seat - 0.06, CAFE.oakDark, x, 0, z, 6);
    leg.rotation.set(z * 0.35, 0, -x * 0.35);
  }
  const hoop = mesh(g, new THREE.TorusGeometry(0.17, 0.012, 8, 32), toon(CAFE.oakDark), 0, seat * 0.42, 0);
  hoop.rotation.x = Math.PI / 2;
  round(g, 0.235, 0.225, 0.045, CAFE.oak, 0, seat - 0.075, 0);
  cushion(g, 0.44, 0.09, 0.42, cushionColor, 0, seat - 0.055, 0.005);
  // a low bow back, so the people stay visible from behind
  const bow = mesh(g, new THREE.TorusGeometry(0.2, 0.024, 10, 28, Math.PI), toon(CAFE.oakDark), 0, seat + 0.1, -0.2);
  bow.rotation.x = -0.12;
  for (const x of [-0.2, 0.2]) round(g, 0.022, 0.022, 0.14, CAFE.oakDark, x, seat - 0.03, -0.195, 6);
  for (const x of [-0.09, 0, 0.09]) round(g, 0.012, 0.012, x ? 0.29 : 0.31, CAFE.oak, x, seat - 0.03, -0.205, 5);
}

/** Oak table top with a lighter edge on turned legs, for the desks. `h` is the height of the top. */
export function cafeDesk(g: THREE.Object3D, w: number, d: number, h: number, z: number) {
  box(g, w, 0.035, d, CAFE.oak, 0, h - 0.035, z);
  box(g, w - 0.1, 0.05, d - 0.1, CAFE.oakDark, 0, h - 0.085, z);
  for (const x of [-w / 2 + 0.07, w / 2 - 0.07])
    for (const dz of [-d / 2 + 0.07, d / 2 - 0.07]) {
      round(g, 0.03, 0.022, h - 0.08, CAFE.oakDark, x, 0, z + dz, 7);
      round(g, 0.026, 0.026, 0.04, CAFE.brass, x, 0, z + dz, 7, false);
    }
}

/** Enamel dome lamp over the tables; returns the bulb's material. */
export function domeLamp(scene: THREE.Object3D, x: number, ceiling: number, z: number, color = CAFE.cobalt) {
  round(scene, 0.012, 0.012, 0.3, CAFE.iron, x, ceiling - 0.3, z, 5, false);
  round(scene, 0.035, 0.05, 0.07, CAFE.brass, x, ceiling - 0.36, z, 8, false);
  round(scene, 0.05, 0.19, 0.13, color, x, ceiling - 0.49, z, 14, false);
  const mat = glow('#fff2d8', 1);
  mesh(scene, new THREE.SphereGeometry(0.075, 14, 10), mat, x, ceiling - 0.51, z, false).receiveShadow = false;
  return mat;
}

/** Round bistro table with a marble top and cups; people walk around it. */
export function bistroTable(scene: THREE.Object3D, nav: NavGrid, x: number, z: number, chairs: number[], cloth = CAFE.cobalt) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  scene.add(g);
  round(g, 0.46, 0.46, 0.04, CAFE.marble, 0, 0.74, 0, 20);
  round(g, 0.475, 0.475, 0.025, CAFE.brass, 0, 0.73, 0, 20);
  round(g, 0.035, 0.045, 0.72, CAFE.iron, 0, 0.02, 0, 8);
  round(g, 0.1, 0.27, 0.05, CAFE.iron, 0, 0, 0, 14);
  for (const [cx, cz] of [[-0.2, 0.12], [0.2, -0.1]]) {
    round(g, 0.085, 0.07, 0.015, '#ffffff', cx, 0.78, cz, 12, false);
    round(g, 0.05, 0.035, 0.06, '#ffffff', cx, 0.795, cz, 10, false);
    round(g, 0.04, 0.04, 0.004, '#5a3220', cx, 0.853, cz, 10, false);
  }
  round(g, 0.035, 0.045, 0.1, cloth, 0.04, 0.78, 0.16, 8, false);
  cushion(g, 0.13, 0.12, 0.13, '#f2879a', 0.04, 0.87, 0.16);
  nav.rect(x - 0.42, z - 0.42, x + 0.42, z + 0.42, 0.08);
  for (const a of chairs) {
    const c = new THREE.Group();
    c.position.set(Math.sin(a) * 0.72, 0, Math.cos(a) * 0.72);
    c.rotation.y = a + Math.PI;
    c.scale.setScalar(1.15);
    cafeChair(c, 0.44, cloth);
    g.add(c);
    nav.rect(x + c.position.x - 0.2, z + c.position.z - 0.2, x + c.position.x + 0.2, z + c.position.z + 0.2, 0.05);
  }
}

/** Low upholstered armchair in place of a beanbag: same footprint, same seat. */
export function armchair(g: THREE.Object3D, color: string) {
  for (const x of [-0.36, 0.36]) for (const z of [-0.34, 0.34]) round(g, 0.03, 0.022, 0.1, CAFE.oakDark, x, 0, z, 6);
  box(g, 0.86, 0.16, 0.82, color, 0, 0.09, 0);
  cushion(g, 0.66, 0.2, 0.74, color, 0, 0.19, 0.05);
  const back = box(g, 0.8, 0.4, 0.16, color, 0, 0.24, -0.34);
  back.rotation.x = -0.14;
  const roll = mesh(g, new THREE.CylinderGeometry(0.09, 0.09, 0.82, 20), toon(color), 0, 0.64, -0.39);
  roll.rotation.z = Math.PI / 2;
  for (const x of [-0.39, 0.39]) {
    box(g, 0.12, 0.24, 0.72, color, x, 0.2, 0.02);
    const arm = mesh(g, new THREE.CylinderGeometry(0.075, 0.075, 0.74, 18), toon(color), x, 0.45, 0.02);
    arm.rotation.x = Math.PI / 2;
  }
}

/** Yellow and white awning over the coffee bar. */
export function awning(scene: THREE.Object3D, x0: number, x1: number, z: number, y: number) {
  const w = x1 - x0, n = Math.round(w / 0.3), s = w / n;
  for (let i = 0; i < n; i++) {
    const color = i % 2 ? '#fff8ea' : CAFE.butter;
    const x = x0 + (i + 0.5) * s;
    const sheet = box(scene, s, 0.03, 0.86, color, x, y, z + 0.36, false);
    sheet.rotation.x = 0.42;
    // scalloped edge
    const flap = mesh(scene, new THREE.CylinderGeometry(s / 2, s / 2, 0.025, 22), toon(color), x, y - 0.21, z + 0.755, false);
    flap.rotation.x = Math.PI / 2;
    box(scene, s, 0.1, 0.025, color, x, y - 0.21, z + 0.755, false);
  }
  const rod = mesh(scene, new THREE.CylinderGeometry(0.02, 0.02, w, 6), toon(CAFE.brass), (x0 + x1) / 2, y + 0.2, z + 0.02, false);
  rod.rotation.z = Math.PI / 2;
}

/** The front of the bar, a marble top, and what stands on it besides the machines. x runs along the wall. */
export function coffeeBar(scene: THREE.Object3D, x0: number, x1: number, z0: number) {
  const cx = (x0 + x1) / 2, w = x1 - x0;
  box(scene, w, 0.86, 0.7, CAFE.cobalt, cx, 0, z0 + 0.4);
  box(scene, w + 0.02, 0.1, 0.72, CAFE.walnut, cx, 0, z0 + 0.4);
  box(scene, w + 0.1, 0.06, 0.8, CAFE.marble, cx, 0.86, z0 + 0.42);
  box(scene, w + 0.06, 0.03, 0.78, CAFE.brass, cx, 0.83, z0 + 0.42);
  const n = 5;
  for (let i = 0; i < n; i++) {
    const x = x0 + ((i + 0.5) * w) / n;
    box(scene, w / n - 0.12, 0.56, 0.02, '#3f78c0', x, 0.2, z0 + 0.755, false);
    box(scene, w / n - 0.24, 0.44, 0.02, CAFE.cobalt, x, 0.26, z0 + 0.765, false);
  }
}

/** Espresso machine in enamel and brass, as big as the one of the office. */
export function espressoMachine(g: THREE.Object3D) {
  box(g, 0.64, 0.12, 0.48, CAFE.iron, 0, 0, 0);
  box(g, 0.6, 0.2, 0.24, CAFE.cream, 0, 0.12, -0.1);
  box(g, 0.64, 0.36, 0.44, CAFE.cream, 0, 0.32, 0);
  box(g, 0.66, 0.05, 0.46, CAFE.brass, 0, 0.32, 0);
  box(g, 0.66, 0.05, 0.46, CAFE.brass, 0, 0.66, 0);
  for (const x of [-0.18, 0.18]) {
    round(g, 0.05, 0.05, 0.07, '#8a8a90', x, 0.25, 0.14, 8);
    box(g, 0.03, 0.025, 0.16, CAFE.walnut, x, 0.26, 0.24, false);
  }
  for (const x of [-0.2, -0.07, 0.06, 0.19]) round(g, 0.045, 0.035, 0.07, '#ffffff', x, 0.71, 0.08, 8, false);
  const dome = mesh(g, new THREE.SphereGeometry(0.12, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), toon(CAFE.brass), 0, 0.71, -0.1);
  dome.scale.y = 1.2;
  mesh(g, new THREE.SphereGeometry(0.03, 10, 8), toon(CAFE.brass), 0, 0.87, -0.1);
}

/** Cake under a glass dome. */
export function cakeStand(scene: THREE.Object3D, x: number, y: number, z: number) {
  round(scene, 0.05, 0.08, 0.08, '#ffffff', x, y, z, 10);
  round(scene, 0.2, 0.18, 0.025, '#ffffff', x, y + 0.08, z, 16);
  round(scene, 0.14, 0.14, 0.05, '#f0c98a', x, y + 0.105, z, 14, false);
  round(scene, 0.14, 0.14, 0.03, '#fff4e4', x, y + 0.155, z, 14, false);
  round(scene, 0.14, 0.14, 0.05, '#f2879a', x, y + 0.185, z, 14, false);
  for (let i = 0; i < 5; i++) mesh(scene, new THREE.SphereGeometry(0.026, 10, 8), toon('#c9323f'), x + Math.cos(i * 1.257) * 0.09, y + 0.25, z + Math.sin(i * 1.257) * 0.09, false);
  seeThrough(scene, new THREE.SphereGeometry(0.19, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), x, y + 0.11, z);
}

/** Folding blackboard with today's menu. */
export function menuBoard(scene: THREE.Object3D, nav: NavGrid, x: number, z: number, rot: number) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rot;
  scene.add(g);
  const chalk = canvasTexture(24, 34, (c, w, h) => {
    c.fillStyle = '#26332e';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#ffe9b0';
    c.font = signFont(7.4);
    c.textAlign = 'center';
    c.fillText('CAFE', w / 2, 8, w - 3);
    ['#f6f1e4', '#f6b6c0', '#bfe3c6', '#f6f1e4', '#f6b6c0'].forEach((col, i) => {
      c.fillStyle = col;
      pill(c, 2, 12 + i * 3, 9 + ((i * 5) % 4), 0.9);
      pill(c, 18, 12 + i * 3, 4, 0.9);
    });
    c.fillStyle = '#ffffff';
    pill(c, 8, 28, 7, 4.4, 1.6);
    c.strokeStyle = '#ffffff';
    c.lineWidth = 0.8;
    c.beginPath();
    c.arc(15, 29.9, 1.4, -Math.PI / 2, Math.PI / 2);
    c.stroke();
  });
  for (const side of [1, -1]) {
    const leaf = new THREE.Group();
    leaf.position.set(0, 0, side * 0.17);
    leaf.rotation.x = -side * 0.2;
    box(leaf, 0.56, 0.86, 0.04, CAFE.oakDark, 0, 0, 0);
    if (side > 0) mesh(leaf, new THREE.PlaneGeometry(0.46, 0.68), toon('#ffffff', { map: chalk }), 0, 0.47, 0.022, false);
    g.add(leaf);
  }
  nav.rect(x - 0.25, z - 0.25, x + 0.25, z + 0.25, 0.05);
}
