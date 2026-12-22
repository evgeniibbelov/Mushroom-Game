import * as THREE from 'three';
import { shared } from './shared-geometry';
import { disposeSource } from './dispose';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { CrawlerRig, LizardRig, ScorpionKind, ScorpionRig, SuslikRig } from './desert-models';
import { createPhotoSuslik } from './steppe-photo';

/**
 * Photographic desert animals. Scanned-style CC0 meshes (see ASSET_CREDITS.md, shrunk by `scripts/build-desert-fauna.mjs`) are skinned at load time
 * the same way as the woodland animals (`highland-photo.ts`): bones are placed on the mesh and every vertex is weighted to its nearest bones.
 *   - the grey monitor (a Nile-monitor mesh recoloured sand-grey) and the toad-headed agama (a horned-lizard mesh) get a spine, neck, head, jaw,
 *     a nine-link tail and four legs;
 *   - the scorpion gets a five-segment tail and two claws; the tarantula and the beetles are rigid (they are a few centimetres long), and the scarab
 *     pushes a dung ball;
 *   - the ground squirrel is the steppe's prairie-dog mesh, so the two deserts' squirrels look alike.
 * Positions below are in source units (the mesh's own space: +z forward, +y up); the ground is the lowest vertex.
 */
type Vec = readonly [number, number, number];
interface Source { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial }
const names = { monitor: 'grey-monitor', agama: 'toad-agama', scorpion: 'scorpion', tarantula: 'tarantula', beetle: 'beetle' } as const;
type Key = keyof typeof names;
const sources: Partial<Record<Key, Source>> = {};

export async function loadDesertCritters(loader: GLTFLoader): Promise<void> {
  await Promise.all((Object.keys(names) as Key[]).map(async key => {
    const gltf = await loader.loadAsync(`/assets/desert/${names[key]}.glb`);
    let mesh: THREE.Mesh | undefined;
    gltf.scene.traverse(object => { if ((object as THREE.Mesh).isMesh && !mesh) mesh = object as THREE.Mesh; });
    if (!mesh) return;
    const material = (mesh.material as THREE.MeshStandardMaterial).clone(); material.roughness = key === 'beetle' ? 0.45 : 0.92; material.metalness = 0;
    sources[key] = { geometry: mesh.geometry.clone(), material };
  }));
}
/** Drops the critter scans; `loadDesertCritters` brings them back. */
export function unloadDesertCritters(): void {
  for (const key of Object.keys(sources) as Key[]) { disposeSource(sources[key]); delete sources[key]; }
}
export const desertCrittersReady = (): boolean => (Object.keys(names) as Key[]).every(key => sources[key]);

const smooth01 = (x: number, a: number, b: number): number => { const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lerp3 = (a: Vec, b: Vec, t: number): Vec => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
function segmentDistance(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, scratch: THREE.Vector3): number {
  scratch.copy(b).sub(a);
  const length = scratch.lengthSq(), t = length > 1e-9 ? THREE.MathUtils.clamp(p.clone().sub(a).dot(scratch) / length, 0, 1) : 0;
  return scratch.multiplyScalar(t).add(a).distanceTo(p);
}

interface Capsule { bone: THREE.Bone; a: Vec; b: Vec; sigma: number }
interface Frame { k: number; minY: number; v: (p: Vec) => THREE.Vector3 }
const frameOf = (source: Source, k: number): Frame => {
  const position = source.geometry.getAttribute('position'); let minY = Infinity;
  for (let i = 0; i < position.count; i++) minY = Math.min(minY, position.getY(i));
  return { k, minY, v: p => new THREE.Vector3(p[0] * k, (p[1] - minY) * k, p[2] * k) };
};
const bone = (parent: THREE.Object3D, frame: Frame, at: Vec, from: Vec | null): THREE.Bone => {
  const result = new THREE.Bone(); result.position.copy(frame.v(at)); if (from) result.position.sub(frame.v(from)); parent.add(result); return result;
};

/** Skins a copy of the source mesh to `bones`: `pinned` ties a vertex outright to one bone, `fallback` takes any vertex no capsule reaches. */
function skin(source: Source, frame: Frame, bones: THREE.Bone[], capsules: Capsule[], fallback: THREE.Bone, pinned: (x: number, y: number, z: number) => THREE.Bone | { bone: THREE.Bone; other: THREE.Bone; share: number } | undefined, stretch: Vec = [1, 1, 1]): THREE.SkinnedMesh {
  const { k, minY } = frame;
  // Every animal made from one scan at one size wears the same skinned geometry.
  const geometry = shared(source.geometry, `skin@${k}`, () => {
    const geometry = source.geometry.clone(), position = geometry.getAttribute('position') as THREE.BufferAttribute;
    const world = capsules.map(capsule => ({ index: bones.indexOf(capsule.bone), a: frame.v(capsule.a), b: frame.v(capsule.b), sigma: capsule.sigma * k }));
    const indices = new Uint16Array(position.count * 4), weights = new Float32Array(position.count * 4), point = new THREE.Vector3(), scratch = new THREE.Vector3(), scored: { index: number; weight: number }[] = [];
    const raw: [number, number, number][] = []; for (let i = 0; i < position.count; i++) raw.push([position.getX(i), position.getY(i), position.getZ(i)]);
    for (let i = 0; i < position.count; i++) position.setXYZ(i, raw[i][0] * k * stretch[0], (raw[i][1] - minY) * k * stretch[1], raw[i][2] * k * stretch[2]);
    for (let i = 0; i < position.count; i++) {
      const [x, y, z] = raw[i], pin = pinned(x, y, z);
      if (pin) {
        if ('bone' in pin) { indices[i * 4] = bones.indexOf(pin.bone); weights[i * 4] = pin.share; indices[i * 4 + 1] = bones.indexOf(pin.other); weights[i * 4 + 1] = 1 - pin.share; }
        else { indices[i * 4] = bones.indexOf(pin); weights[i * 4] = 1; }
        continue;
      }
      point.set(x * k, (y - minY) * k, z * k); scored.length = 0;
      for (const capsule of world) { const distance = segmentDistance(point, capsule.a, capsule.b, scratch) / capsule.sigma; scored.push({ index: capsule.index, weight: Math.exp(-distance * distance) }); }
      scored.sort((p, q) => q.weight - p.weight);
      const top = scored.slice(0, 4); let total = 0; for (const entry of top) total += entry.weight;
      if (total < 1e-6) { indices[i * 4] = bones.indexOf(fallback); weights[i * 4] = 1; continue; }
      top.forEach((entry, slot) => { indices[i * 4 + slot] = entry.index; weights[i * 4 + slot] = entry.weight / total; });
    }
    position.needsUpdate = true; geometry.computeBoundingSphere(); geometry.computeBoundingBox();
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(indices, 4)); geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
    return geometry;
  });
  const mesh = new THREE.SkinnedMesh(geometry, source.material);
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
  return mesh;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Lizards
// ---------------------------------------------------------------------------------------------------------------------------------

interface LizardSpec {
  key: 'monitor' | 'agama'; k: number; body: Vec; spine: [Vec, Vec]; neck: Vec; head: Vec; tip: Vec; tail: [Vec, Vec];
  front: { hip: Vec; foot: Vec }; hind: { hip: Vec; foot: Vec };
  /** The lip line: y at the nose and at the jaw hinge, from z `jaw[0]` to `jaw[1]`; none when the jaw does not open. */
  jaw?: { from: number; to: number; noseY: number; hingeY: number; bottom: number }; tongueAt?: Vec; sigma: { spine: number; neck: number; head: number; leg: number };
}
const lizards: Record<'monitor' | 'agama', LizardSpec> = {
  monitor: {
    key: 'monitor', k: 0.48, body: [0, -0.15, 0.0], spine: [[0, -0.12, -0.2], [0, -0.05, 0.5]], neck: [0, 0.05, 0.5], head: [0, 0.37, 0.76], tip: [0, 0.38, 1.0], tail: [[0, -0.08, -0.22], [0, -0.2, -0.98]],
    front: { hip: [0.3, -0.1, 0.5], foot: [0.36, -0.52, 0.52] }, hind: { hip: [0.32, -0.12, 0.02], foot: [0.38, -0.52, 0.0] },
    jaw: { from: 0.8, to: 1.0, noseY: 0.375, hingeY: 0.33, bottom: 0.2 }, tongueAt: [0, 0.335, 0.93], sigma: { spine: 0.36, neck: 0.14, head: 0.16, leg: 0.13 },
  },
  agama: {
    key: 'agama', k: 0.1, body: [0, -0.1, -0.1], spine: [[0, -0.05, -0.3], [0, 0, 0.5]], neck: [0, 0.05, 0.5], head: [0, 0.14, 0.72], tip: [0, 0.12, 0.95], tail: [[0, -0.1, -0.35], [0, -0.2, -0.97]],
    front: { hip: [0.4, -0.2, 0.48], foot: [0.45, -0.58, 0.55] }, hind: { hip: [0.42, -0.2, -0.1], foot: [0.47, -0.58, -0.22] },
    sigma: { spine: 0.6, neck: 0.2, head: 0.2, leg: 0.15 },
  },
};

export function createPhotoLizard(kind: 'monitor' | 'agama'): LizardRig | undefined {
  const spec = lizards[kind], source = sources[spec.key]; if (!source) return undefined;
  const frame = frameOf(source, spec.k), { v } = frame, root = new THREE.Group(); root.name = kind === 'monitor' ? 'Desert monitor' : 'Steppe agama';
  const body = bone(root, frame, spec.body, null), neck = bone(body, frame, spec.neck, spec.body), head = bone(neck, frame, spec.head, spec.neck), jaw = bone(head, frame, spec.jaw ? [0, spec.jaw.hingeY, spec.jaw.from - 0.02] : spec.head, spec.head);
  const bones: THREE.Bone[] = [body, neck, head, jaw], tail: THREE.Bone[] = [];
  const capsules: Capsule[] = [
    { bone: body, a: spec.spine[0], b: spec.spine[1], sigma: spec.sigma.spine }, { bone: neck, a: spec.neck, b: spec.head, sigma: spec.sigma.neck }, { bone: head, a: spec.head, b: spec.tip, sigma: spec.sigma.head },
  ];
  // Nine tail links, each a child of the one before, thinning towards the tip.
  let parentBone: THREE.Bone = body, parentAt: Vec = spec.body;
  for (let index = 0; index < 9; index++) {
    const at = lerp3(spec.tail[0], spec.tail[1], index / 9), next = lerp3(spec.tail[0], spec.tail[1], (index + 1) / 9), link = bone(parentBone, frame, at, parentAt);
    tail.push(link); bones.push(link); capsules.push({ bone: link, a: at, b: next, sigma: Math.max(0.05, 0.16 - index * 0.012) * (kind === 'agama' ? 1.4 : 1) }); parentBone = link; parentAt = at;
  }
  const legs: LizardRig['legs'] = [];
  for (const [front, side] of [[true, 1], [true, -1], [false, 1], [false, -1]] as const) {
    const leg = front ? spec.front : spec.hind, hipAt: Vec = [side * leg.hip[0], leg.hip[1], leg.hip[2]], footAt: Vec = [side * leg.foot[0], leg.foot[1], leg.foot[2]];
    const hip = bone(body, frame, hipAt, spec.body), lower = new THREE.Bone(); hip.add(lower); bones.push(hip); legs.push({ hip, lower, front, side });
    capsules.push({ bone: hip, a: hipAt, b: footAt, sigma: spec.sigma.leg });
  }
  root.updateMatrixWorld(true);
  const jawSpec = spec.jaw;
  const mesh = skin(source, frame, bones, capsules, body, (x, y, z) => {
    // The chin: below the lip line at the front of the head, blended so the lips do not tear.
    if (jawSpec && Math.abs(x) < 0.16 && z > jawSpec.from - 0.05) {
      const lipY = jawSpec.hingeY + (jawSpec.noseY - jawSpec.hingeY) * THREE.MathUtils.clamp((z - jawSpec.from) / (jawSpec.to - jawSpec.from), 0, 1);
      if (y < lipY + 0.005 && y > jawSpec.bottom) { const share = smooth01(z, jawSpec.from - 0.05, jawSpec.from + 0.06) * (1 - smooth01(y, lipY - 0.03, lipY + 0.005)); if (share > 0.01) return { bone: jaw, other: head, share }; }
    }
    // The head proper is rigid.
    if (z > spec.head[2] + 0.06 && y > spec.head[1] - 0.17) return head;
    return undefined;
  });
  root.add(mesh); mesh.bind(new THREE.Skeleton(bones));
  // The monitor's forked tongue is a separate piece (the scan's own, always-out tongue was cut away), flicked by the game.
  const tongue = new THREE.Group(); head.add(tongue); tongue.visible = false;
  if (spec.tongueAt) {
    tongue.position.copy(v(spec.tongueAt)).sub(v(spec.head));
    const material = new THREE.MeshStandardMaterial({ color: '#8a4a5a', roughness: 0.5 }), k = spec.k;
    const rod = (length: number, from: number, to: number, z = 0, yaw = 0): void => {
      const part = new THREE.Mesh(new THREE.CylinderGeometry(to, from, length, 5, 1).rotateX(Math.PI / 2).translate(0, 0, length / 2), material); part.position.z = z; part.rotation.y = yaw; tongue.add(part);
    };
    rod(0.2 * k, 0.012 * k, 0.009 * k); for (const side of [-1, 1]) rod(0.09 * k, 0.007 * k, 0.003 * k, 0.2 * k, side * 0.35);
  }
  return { root, body, neck, head, jaw, tongue, tail, legs, length: kind === 'monitor' ? 1.1 : 0.28, photo: true };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Scorpion
// ---------------------------------------------------------------------------------------------------------------------------------

const scorpionScale: Record<ScorpionKind, number> = { 'scorpion-large': 1.2, scorpion: 0.9, 'scorpion-small': 0.55 };
/** Tail joints from the body to the sting, in source units (the side view of the scan). */
const tailJoints: Vec[] = [[0, -0.1, -0.5], [0, 0.08, -0.72], [0, 0.3, -0.78], [0, 0.52, -0.72], [0, 0.72, -0.5], [0, 0.82, -0.12], [0, 0.62, 0.22]];

export function createPhotoScorpion(kind: ScorpionKind): ScorpionRig | undefined {
  const source = sources.scorpion; if (!source) return undefined;
  const scale = scorpionScale[kind], frame = frameOf(source, 0.073 * scale), root = new THREE.Group(); root.name = kind;
  const centre: Vec = [0, -0.6, 0], body = bone(root, frame, centre, null), bones: THREE.Bone[] = [body];
  const capsules: Capsule[] = [{ bone: body, a: [0, -0.4, -0.4], b: [0, -0.4, 0.45], sigma: 0.3 }];
  const tail: THREE.Bone[] = []; let parentBone: THREE.Bone = body, parentAt: Vec = centre;
  for (let index = 0; index < 5; index++) {
    const segment = bone(parentBone, frame, tailJoints[index], parentAt); tail.push(segment); bones.push(segment); parentBone = segment; parentAt = tailJoints[index];
    capsules.push({ bone: segment, a: tailJoints[index], b: tailJoints[index + 1], sigma: 0.15 });
    if (index === 4) capsules.push({ bone: segment, a: tailJoints[5], b: tailJoints[6], sigma: 0.15 });
  }
  const sting = new THREE.Object3D(); sting.position.copy(frame.v(tailJoints[6])).sub(frame.v(tailJoints[4])); parentBone.add(sting);
  const claws = [-1, 1].map(side => { const arm = bone(body, frame, [side * 0.25, -0.45, 0.4], centre); bones.push(arm); capsules.push({ bone: arm, a: [side * 0.25, -0.45, 0.4], b: [side * 0.65, -0.5, 0.75], sigma: 0.22 }); return arm; });
  root.updateMatrixWorld(true);
  const mesh = skin(source, frame, bones, capsules, body, (x, y, z) => {
    if (Math.abs(x) > 0.36 && z > 0.28) return claws[x < 0 ? 0 : 1];
    if (Math.abs(x) > 0.28 && z < 0.28 && y < -0.28) return body;
    return undefined;
  });
  root.add(mesh); mesh.bind(new THREE.Skeleton(bones));
  const legs = Array.from({ length: 8 }, () => new THREE.Group()), clawTips = [new THREE.Group(), new THREE.Group()];
  return { root, body, tail, claws, clawTips, legs, sting, length: 0.11 * scale, scale, photo: true };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Tarantula and beetles: rigid
// ---------------------------------------------------------------------------------------------------------------------------------

function rigid(source: Source, k: number, stretch: Vec = [1, 1, 1], tint?: string, roughness?: number): { root: THREE.Group; body: THREE.Group; mesh: THREE.Mesh; minY: number } {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  // Beetles of one kind share their geometry and their material: nothing about either belongs to one animal.
  const { geometry, material, minY } = shared(source.geometry, `rigid@${k}@${stretch.join(',')}@${tint ?? ''}@${roughness ?? ''}`, () => {
    const geometry = source.geometry.clone(), position = geometry.getAttribute('position') as THREE.BufferAttribute; let minY = Infinity;
    for (let i = 0; i < position.count; i++) minY = Math.min(minY, position.getY(i));
    for (let i = 0; i < position.count; i++) position.setXYZ(i, position.getX(i) * k * stretch[0], (position.getY(i) - minY) * k * stretch[1], position.getZ(i) * k * stretch[2]);
    position.needsUpdate = true; geometry.computeBoundingSphere(); geometry.computeBoundingBox();
    const material = source.material.clone(); if (tint) material.color.multiply(new THREE.Color(tint)); if (roughness !== undefined) material.roughness = roughness;
    return { geometry, material, minY };
  });
  const mesh = new THREE.Mesh(geometry, material); mesh.castShadow = true; mesh.receiveShadow = true; body.add(mesh);
  return { root, body, mesh, minY };
}

export function createPhotoTarantula(): CrawlerRig | undefined {
  const source = sources.tarantula; if (!source) return undefined;
  const { root } = rigid(source, 0.07); root.name = 'Tarantula';
  return { root, body: root.children[0] as THREE.Group, legs: [], extra: [], photo: true };
}

export function createPhotoBeetle(kind: 'scarab' | 'darkling-beetle'): CrawlerRig | undefined {
  const source = sources.beetle; if (!source) return undefined;
  const scarab = kind === 'scarab', k = scarab ? 0.016 : 0.013;
  // The darkling beetle is matt and a little longer and flatter than the glossy scarab.
  const { root, body } = scarab ? rigid(source, k) : rigid(source, k, [0.85, 0.8, 1.2], '#8a7a6a', 0.7);
  root.name = scarab ? 'Scarab beetle' : 'Darkling beetle';
  const extra: THREE.Object3D[] = [];
  if (scarab) {
    // A ball of dung, rolled backward.
    const ball = new THREE.Group(), lump = new THREE.Mesh(new THREE.IcosahedronGeometry(0.0085, 2), new THREE.MeshStandardMaterial({ color: '#4f3b28', roughness: 1, flatShading: true }));
    ball.position.set(0, 0.0085, -0.034); lump.castShadow = true; ball.add(lump); body.add(ball); extra.push(ball);
  }
  return { root, body, legs: [], extra, photo: true };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Ground squirrel: the steppe's prairie-dog mesh behind the desert's rig interface
// ---------------------------------------------------------------------------------------------------------------------------------

export function createPhotoDesertSuslik(): SuslikRig | undefined {
  const rig = createPhotoSuslik(false); if (!rig) return undefined;
  rig.root.name = 'Ground squirrel';
  return { root: rig.root, body: rig.body, head: rig.head, tail: rig.tail, arms: rig.arms, feet: rig.feet, jaw: new THREE.Group(), stand: rig.stand, photo: true };
}
