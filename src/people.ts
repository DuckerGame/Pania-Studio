import * as THREE from 'three';
import { tintShadows, toon } from './materials';

/**
 * The people of Pania Land: the game's current Human models (geometry, skin weights and paint),
 * posed by the joints of character.ts. The files are private to Pania Land and not part of this
 * repository; without them the office keeps its box people. See docs/PANIA-ASSETS.md.
 */

const BASE = '/pania-people/';

interface LookFile {
  id: string;
  sex: 'male' | 'female';
  outfit: string;
  vertices: number;
  /** how many indices belong to the painted body, and to the hair */
  body: number;
  hair: number;
  hairColor: string;
  bones: { name: string; parent: number; at: [number, number, number] }[];
}

interface Model {
  file: LookFile;
  geometry: THREE.BufferGeometry;
  paint: THREE.Texture;
  face: THREE.Texture;
}

const models = new Map<string, Model>();

const FLOATS = [['position', 3], ['normal', 3], ['uv', 2], ['uv1', 2], ['tone', 1], ['skinWeight', 4]] as const;

function readGeometry(file: LookFile, data: ArrayBuffer) {
  const g = new THREE.BufferGeometry();
  const n = file.vertices;
  let at = 0;
  for (const [name, size] of FLOATS) {
    g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(data, at, n * size), size));
    at += n * size * 4;
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(data, at, n * 4), 4));
  at += n * 4;
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(data, at, file.body + file.hair), 1));
  g.addGroup(0, file.body, 0);
  g.addGroup(file.body, file.hair, 1);
  return g;
}

async function texture(url: string) {
  const t = await new THREE.TextureLoader().loadAsync(url);
  t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = false;
  t.anisotropy = 4;
  return t;
}

/** Loads the people before the office is built. Returns false when the private files are not there. */
export async function loadPeople(wanted?: readonly string[]) {
  try {
    const res = await fetch(`${BASE}people.json`);
    // a dev server answers a missing file with the page itself
    if (!res.ok || !res.headers.get('content-type')?.includes('json')) return false;
    const { looks } = (await res.json()) as { looks: LookFile[] };
    const faces = { male: texture(`${BASE}face-male.webp`), female: texture(`${BASE}face-female.webp`) };
    await Promise.all(
      looks
        .filter((l) => !wanted || wanted.includes(l.id))
        .map(async (file) => {
          const [data, paint, face] = await Promise.all([
            fetch(`${BASE}${file.id}.bin`).then((r) => {
              if (!r.ok) throw new Error(`${file.id}: ${r.status}`);
              return r.arrayBuffer();
            }),
            texture(`${BASE}${file.id}.webp`),
            faces[file.sex],
          ]);
          models.set(file.id, { file, geometry: readGeometry(file, data), paint, face });
        }),
    );
    return models.size > 0;
  } catch (e) {
    console.warn('Pania people not readable, using the box people', e);
    models.clear();
    return false;
  }
}

export const hasPerson = (id: string | undefined): id is string => !!id && models.has(id);
export const peopleIds = () => [...models.keys()];

// the skin the models are painted with; other tones are laid over it
const PAINTED_SKIN = new THREE.Color('#ffdab4');
const paints = new Map<string, THREE.MeshToonMaterial>();

function bodyPaint(m: Model, skin: string) {
  const key = `${m.file.id} ${skin}`;
  const known = paints.get(key);
  if (known) return known;
  const mat = toon('#ffffff', { map: m.paint });
  const tint = new THREE.Color(skin);
  tint.set(tint.r / PAINTED_SKIN.r, tint.g / PAINTED_SKIN.g, tint.b / PAINTED_SKIN.b);
  mat.onBeforeCompile = (s) => {
    s.uniforms.faceMap = { value: m.face };
    s.uniforms.skinTint = { value: tint };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float tone;\nattribute vec2 uv1;\nvarying float vFace;\nvarying vec2 vFaceUv;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvFace = tone;\nvFaceUv = uv1;');
    s.fragmentShader = tintShadows(s.fragmentShader)
      .replace('#include <common>', '#include <common>\nuniform sampler2D faceMap;\nuniform vec3 skinTint;\nvarying float vFace;\nvarying vec2 vFaceUv;')
      .replace(
        '#include <map_fragment>',
        `vec3 paint = mix(texture2D(map, vMapUv).rgb, texture2D(faceMap, vFaceUv).rgb, clamp(vFace, 0.0, 1.0));
        // only the first tile of the atlas is bare skin; eyes, brows and lips are darker or whiter than it
        float bare = step(vMapUv.x, 1.0 / 3.0) * step(vMapUv.y, 0.5);
        bare *= smoothstep(0.3, 0.55, paint.g) * smoothstep(0.1, 0.25, paint.r - paint.b);
        diffuseColor.rgb *= pow(paint, vec3(0.86)) * 1.06 * mix(vec3(1.0), skinTint, bare);`,
      );
  };
  mat.customProgramCacheKey = () => 'pania-body';
  paints.set(key, mat);
  return mat;
}

function hairPaint(color: string) {
  const known = paints.get(color);
  if (known) return known;
  const mat = toon(color, { emissive: '#000000' });
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float tone;\nvarying float vTone;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvTone = tone;');
    s.fragmentShader = tintShadows(s.fragmentShader)
      .replace('#include <common>', '#include <common>\nvarying float vTone;')
      .replace('#include <map_fragment>', 'diffuseColor.rgb *= mix(0.78, 1.08, smoothstep(0.35, 1.05, vTone));');
  };
  mat.customProgramCacheKey = () => 'pania-hair';
  paints.set(color, mat);
  return mat;
}

/** The joints of character.ts that a figure follows. `arms[0]` and `legs[0]` are the ones at -x. */
export interface Joints {
  hips: THREE.Object3D;
  torso: THREE.Object3D;
  head: THREE.Object3D;
  arms: [THREE.Object3D, THREE.Object3D];
  legs: [{ thigh: THREE.Object3D; shin: THREE.Object3D }, { thigh: THREE.Object3D; shin: THREE.Object3D }];
  /** where the arm of the joints ends */
  armLength: number;
  /** the height of the shoulder above the hips */
  shoulder: number;
  hipHeight: number;
}

/** how tall a figure's head joint sits, in the units of character.ts */
const HEAD_AT = 0.985;
const X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);
const DOWN = [new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI / 2)];
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), qa = new THREE.Quaternion(), qh = new THREE.Quaternion();
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
const IDENTITY = new THREE.Quaternion();
const clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep;

/** The joints have straight arms; people bend theirs when they reach forward or up to their face. */
function elbow(x: number, z: number) {
  const forward = clamp(-x, 0, Math.PI);
  const reach = smooth(forward, 0.15, 1.1) * 0.75 + smooth(forward, 1.7, 2.45) * 0.95 - smooth(forward, 2.6, 2.95) * 1.5;
  return 0.16 + Math.max(0, reach) * (1 - smooth(Math.abs(z), 1.2, 2.2));
}

/** Hanging arms of the joints lean into the body; clothes need them a little outside. */
function hang(arm: THREE.Object3D, s: 0 | 1, out: THREE.Quaternion) {
  const loose = (1 - smooth(Math.abs(arm.rotation.x), 0.3, 1)) * (1 - smooth(Math.abs(arm.rotation.z), 0.3, 0.9));
  return out.setFromAxisAngle(Z, (s ? 1 : -1) * 0.3 * loose).multiply(arm.quaternion);
}

const HATS = new Set(['town_boy']);

function headset(color: string) {
  const g = new THREE.Group();
  const mat = toon(color);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.016, 6, 18, Math.PI), mat);
  band.position.y = 0.14;
  g.add(band);
  for (const x of [-0.2, 0.2]) {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.055, 12), mat);
    cup.rotation.z = Math.PI / 2;
    cup.position.set(x, 0.14, 0);
    g.add(cup);
  }
  g.traverse((o) => (o.castShadow = true));
  return g;
}

export class Figure extends THREE.Group {
  /** carried by the chest / by each hand (-x, +x); same axes and origin as the joints they stand in for */
  readonly chest = new THREE.Group();
  readonly hands: [THREE.Group, THREE.Group] = [new THREE.Group(), new THREE.Group()];
  readonly skull = new THREE.Group();
  private bones: Record<string, THREE.Bone> = {};
  private rest: Record<string, THREE.Vector3> = {};
  private k: number;
  private hit: THREE.Mesh;

  constructor(id: string, private joints: Joints, look: { skin: string; hair: string; headphones?: string }) {
    super();
    const m = models.get(id)!;
    const list = m.file.bones.map((b) => {
      const bone = new THREE.Bone();
      bone.name = b.name;
      this.bones[b.name] = bone;
      this.rest[b.name] = new THREE.Vector3(...b.at);
      return bone;
    });
    const rig = new THREE.Group();
    m.file.bones.forEach((b, i) => {
      if (b.parent < 0) rig.add(list[i]);
      else list[b.parent].add(list[i]);
      list[i].position.copy(this.rest[b.name]);
      if (b.parent >= 0) list[i].position.sub(this.rest[m.file.bones[b.parent].name]);
    });
    this.k = HEAD_AT / this.rest.head.y;
    rig.scale.setScalar(this.k);

    const mesh = new THREE.SkinnedMesh(m.geometry, [bodyPaint(m, look.skin), hairPaint(look.hair)]);
    mesh.bind(new THREE.Skeleton(list, list.map((b) => new THREE.Matrix4().makeTranslation(v1.copy(this.rest[b.name]).negate()))), new THREE.Matrix4());
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    // clicks test the plain box below instead of thousands of moving triangles
    mesh.raycast = () => {};
    rig.add(mesh);
    this.hit = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.34, 0.42));
    this.hit.visible = false;
    if (look.headphones && !HATS.has(m.file.outfit)) this.skull.add(headset(look.headphones));
    this.add(rig, this.chest, this.hands[0], this.hands[1], this.skull, this.hit);
  }

  /** Poses are written to the joints, and some code nudges the head afterwards: read them as late as possible. */
  override updateMatrixWorld(force?: boolean) {
    this.follow();
    super.updateMatrixWorld(force);
  }

  private follow() {
    const { joints: j, bones: b, rest, k } = this;
    // seated: the thighs lie flat and the hips come down to the chair
    const seated = clamp(-(j.legs[0].thigh.rotation.x + j.legs[1].thigh.rotation.x) / Math.PI, 0, 1);
    const sit = smooth(seated, 0.75, 1);
    const stand = rest.hips.y * k;
    const hipY = THREE.MathUtils.lerp(stand + (j.hips.position.y - j.hipHeight), j.hips.position.y - 0.005, sit);
    b.hips.position.y = hipY / k - rest.root.y;

    const turn = j.torso.quaternion;
    q1.slerpQuaternions(IDENTITY, turn, 0.5);
    b.spine.quaternion.copy(q1);
    b.chest.quaternion.copy(q1).invert().multiply(turn);
    b.head.quaternion.copy(j.head.quaternion);

    for (const s of [0, 1] as const) {
      const side = s ? '.l' : '.r';
      const leg = j.legs[s];
      b[`upperleg${side}`].quaternion.copy(leg.thigh.quaternion);
      b[`lowerleg${side}`].quaternion.copy(leg.shin.quaternion);
      if (sit > 0) {
        // knees a little lower than the seat, so the feet get to the floor
        b[`upperleg${side}`].quaternion.multiply(q2.setFromAxisAngle(X, 0.2 * sit));
        b[`lowerleg${side}`].quaternion.multiply(q2.setFromAxisAngle(X, -0.2 * sit));
      }
      const arm = j.arms[s];
      const bend = elbow(arm.rotation.x, arm.rotation.z) / 2;
      hang(arm, s, qh);
      // the upper arm goes back by as much as the forearm comes forward: the hand stays on the line of the joint
      qa.copy(qh).multiply(q2.setFromAxisAngle(X, bend)).multiply(DOWN[s]);
      b[`upperarm${side}`].quaternion.copy(qa);
      q3.copy(qh).multiply(q2.setFromAxisAngle(X, -bend)).multiply(DOWN[s]);
      b[`lowerarm${side}`].quaternion.copy(qa.invert().multiply(q3));
    }

    // what is carried: put the empty joints where the figure really has its chest, hands and head
    v1.copy(rest.spine).sub(rest.hips).multiplyScalar(k);
    v2.copy(rest.chest).sub(rest.spine).multiplyScalar(k).applyQuaternion(q1);
    const chestAt = v1.add(v2);
    chestAt.y += hipY;
    const shoulderY = (rest['upperarm.l'].y - rest.chest.y) * k;
    this.chest.quaternion.copy(turn);
    this.chest.position.set(0, shoulderY - j.shoulder, 0).applyQuaternion(turn).add(chestAt);
    this.skull.quaternion.copy(turn).multiply(j.head.quaternion);
    this.skull.position.copy(rest.head).sub(rest.chest).multiplyScalar(k).applyQuaternion(turn).add(chestAt);
    for (const s of [0, 1] as const) {
      const side = s ? '.l' : '.r';
      const arm = j.arms[s];
      const bend = elbow(arm.rotation.x, arm.rotation.z) / 2;
      const upper = Math.abs(rest[`lowerarm${side}`].x - rest[`upperarm${side}`].x) * k;
      const lower = Math.abs(rest[`handslot${side}`].x - rest[`lowerarm${side}`].x) * k;
      const hand = this.hands[s];
      hand.quaternion.copy(turn).multiply(hang(arm, s, qh));
      hand.position.copy(rest[`upperarm${side}`]).sub(rest.chest).multiplyScalar(k).applyQuaternion(turn).add(chestAt);
      hand.position.add(v2.set(0, j.armLength - (upper + lower) * Math.cos(bend), (upper - lower) * -Math.sin(bend)).applyQuaternion(hand.quaternion));
    }
    this.hit.position.y = hipY - stand + 0.67;
  }
}
