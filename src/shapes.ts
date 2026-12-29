import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { isPaint, toon, toonBothSides } from './materials';

const blocks = new Map<string, THREE.BufferGeometry>();

/** A box with softly rounded edges, shared between everything of the same size. Slabs and very thin things stay plain. */
export function block(w: number, h: number, d: number): THREE.BufferGeometry {
  const key = `${w} ${h} ${d}`;
  let g = blocks.get(key);
  if (!g) {
    const thin = Math.min(w, h, d), long = Math.max(w, h, d);
    g = thin < 0.035 || long > 6 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, thin > 0.12 ? 2 : 1, Math.min(0.045, thin * 0.32));
    blocks.set(key, g);
  }
  return g;
}

/** A leaf that grows from the origin along +y, bends over towards +z and is folded along its middle. */
function leafGeometry(length: number, width: number, bend: number) {
  const N = 6, pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, a = t * bend;
    const y = bend ? (Math.sin(a) / bend) * length : t * length, z = bend ? ((1 - Math.cos(a)) / bend) * length : 0;
    const half = Math.sin(Math.PI * Math.pow(t, 0.75)) * width * 0.5 + (i < N ? width * 0.04 : 0);
    pos.push(-half, y + half * 0.25 * Math.sin(a), z - half * 0.3, 0, y, z, half, y + half * 0.25 * Math.sin(a), z - half * 0.3);
    if (i < N) {
      const k = i * 3;
      idx.push(k, k + 1, k + 3, k + 1, k + 4, k + 3, k + 1, k + 2, k + 4, k + 2, k + 5, k + 4);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const leaves = new Map<string, THREE.BufferGeometry>();

export function leaf(length: number, width: number, bend: number, color: string) {
  const key = `${length} ${width} ${bend}`;
  if (!leaves.has(key)) leaves.set(key, leafGeometry(length, width, bend));
  const m = new THREE.Mesh(leaves.get(key)!, toonBothSides(color));
  m.castShadow = m.receiveShadow = true;
  return m;
}

const clumps = new Map<number, THREE.BufferGeometry>();

/** A lumpy ball of foliage. */
export function bush(r: number, color: string, kind = 0) {
  if (!clumps.has(kind)) {
    const g = new THREE.SphereGeometry(1, 26, 18);
    const p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).normalize();
      const n = Math.sin(v.x * 5 + kind * 2.1) * Math.sin(v.y * 5.3 + kind) * Math.sin(v.z * 4.7 + kind * 1.3);
      v.multiplyScalar(1 + 0.2 * n + 0.05 * Math.sin(v.x * 13 + v.y * 11 + kind) * Math.sin(v.z * 12));
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    clumps.set(kind, g);
  }
  const m = new THREE.Mesh(clumps.get(kind)!, toon(color));
  m.scale.setScalar(r);
  m.castShadow = m.receiveShadow = true;
  return m;
}

const welded = [THREE.FrontSide, THREE.DoubleSide].map((side) => {
  const m = toon('#ffffff', { fresh: true });
  m.vertexColors = true;
  m.side = side;
  return m;
});

/** One mesh out of many, each in its own colour if the material shows vertex colours. */
export function fuse(list: THREE.Mesh[], material: THREE.Material) {
  const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  const count = list.reduce((n, m) => n + m.geometry.attributes.position.count, 0);
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), col = new Float32Array(count * 3);
  const idx: number[] = [];
  let at = 0;
  for (const m of list) {
    const { position, normal } = m.geometry.attributes, color = (m.material as THREE.MeshToonMaterial).color;
    m.updateMatrix();
    nm.getNormalMatrix(m.matrix);
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(m.matrix).toArray(pos, (at + i) * 3);
      v.fromBufferAttribute(normal, i).applyMatrix3(nm).normalize().toArray(nor, (at + i) * 3);
      color.toArray(col, (at + i) * 3);
    }
    const index = m.geometry.index;
    const n = index ? index.count : position.count;
    for (let i = 0; i < n; i++) idx.push(at + (index ? index.getX(i) : i));
    at += position.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  const whole = new THREE.Mesh(g, material);
  whole.castShadow = list[0].castShadow;
  whole.receiveShadow = list[0].receiveShadow;
  return whole;
}

/**
 * Fuses the plain painted meshes directly inside `parent` into one or two, so a chair is one draw call instead of
 * fourteen. Call it when the piece is finished: hidden, named, textured and glowing parts are left alone, everything
 * else must not move on its own afterwards.
 */
export function weld(parent: THREE.Object3D) {
  const lots = new Map<string, THREE.Mesh[]>();
  for (const o of parent.children) {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as THREE.Mesh & { isInstancedMesh?: boolean }).isInstancedMesh || !m.visible || m.name || m.children.length || m.layers.mask !== 1 || m.renderOrder) continue;
    if (Array.isArray(m.material) || !isPaint(m.material) || !m.geometry.attributes.normal) continue;
    const key = `${+m.castShadow}${+m.receiveShadow}${m.material.side}`;
    lots.set(key, [...(lots.get(key) ?? []), m]);
  }
  for (const list of lots.values()) {
    if (list.length < 2) continue;
    parent.remove(...list);
    parent.add(fuse(list, welded[(list[0].material as THREE.Material).side === THREE.DoubleSide ? 1 : 0]));
  }
}

const CUP = new THREE.LatheGeometry([[0, 0.004], [0.036, 0], [0.043, 0.008], [0.046, 0.1], [0.049, 0.106], [0.045, 0.109], [0.041, 0.1], [0.04, 0.085], [0, 0.085]].map(([x, y]) => new THREE.Vector2(x, y)), 20);
const HANDLE = new THREE.TorusGeometry(0.027, 0.008, 6, 14);
const COFFEE = new THREE.CircleGeometry(0.041, 18).rotateX(-Math.PI / 2);

/** A mug of coffee standing on the origin, handle towards +x. */
export function mug(color: string) {
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, c: string, x: number, y: number) => {
    const m = new THREE.Mesh(geo, toon(c));
    m.position.set(x, y, 0);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  };
  add(CUP, color, 0, 0);
  add(HANDLE, color, 0.052, 0.056);
  add(COFFEE, '#6b4226', 0, 0.093);
  weld(g);
  return g;
}
