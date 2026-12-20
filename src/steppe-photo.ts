import * as THREE from 'three';
import { shared } from './shared-geometry';
import { disposeSource } from './dispose';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { LegRig } from './highland-models';

/**
 * Photographic ground squirrel and great bustard of the steppe. Both are static CC0 meshes (see ASSET_CREDITS.md) that we skin ourselves,
 * the same way `highland-photo.ts` skins the argali: bones are placed on the mesh and every vertex is weighted to its nearest bones.
 *   - the squirrel is a sitting prairie-dog mesh with a shortened tail, so it can stand sentinel, drop forward and scurry;
 *   - the bustard is a pheasant mesh recoloured offline (grey head and neck, sandy back, pale belly; `scripts/` notes in ASSET_CREDITS.md)
 *     with its tail shortened and lowered and its crest flattened.
 * Source space: +z forward, +y up; the numbers below are metres-per-unit-free measurements from the ground under the feet.
 */
const smooth01 = (x: number, a: number, b: number): number => { const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
type Vec = readonly [number, number, number];
interface Source { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial }
const sources: { suslik?: Source; bustard?: Source } = {};

async function load(loader: GLTFLoader, url: string, tint?: string): Promise<Source | undefined> {
  const gltf = await loader.loadAsync(url);
  let mesh: THREE.Mesh | undefined;
  gltf.scene.traverse(object => { if ((object as THREE.Mesh).isMesh && !mesh) mesh = object as THREE.Mesh; });
  if (!mesh) return undefined;
  const material = (mesh.material as THREE.MeshStandardMaterial).clone();
  if (tint) material.color.multiply(new THREE.Color(tint));
  material.roughness = Math.max(0.88, material.roughness); material.metalness = 0;
  return { geometry: mesh.geometry.clone(), material };
}

/** The squirrel's tail is much shorter than the prairie dog's: pull everything behind the rump in to half length. */
function shortenTail(geometry: THREE.BufferGeometry): void {
  const position = geometry.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < position.count; i++) {
    const z = position.getZ(i);
    if (z < -0.2) position.setZ(i, -0.2 + (z + 0.2) * 0.5);
  }
  position.needsUpdate = true;
}

export async function loadSteppeModels(loader: GLTFLoader): Promise<void> {
  const [suslik, bustard] = await Promise.all([load(loader, '/assets/steppe/prairie-dog.glb', '#f1e6cf'), load(loader, '/assets/steppe/bustard.glb')]);
  if (suslik) { shortenTail(suslik.geometry); sources.suslik = suslik; }
  if (bustard) sources.bustard = bustard;
}
/** Drops both scans; `loadSteppeModels` brings them back. */
export function unloadSteppeModels(): void {
  disposeSource(sources.suslik); disposeSource(sources.bustard);
  delete sources.suslik; delete sources.bustard;
}
export const steppeModelsReady = (): boolean => !!sources.suslik && !!sources.bustard;

function segmentDistance(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, scratch: THREE.Vector3): number {
  scratch.copy(b).sub(a);
  const length = scratch.lengthSq(), t = length > 1e-9 ? THREE.MathUtils.clamp(p.clone().sub(a).dot(scratch) / length, 0, 1) : 0;
  return scratch.multiplyScalar(t).add(a).distanceTo(p);
}

interface Capsule { bone: THREE.Bone; a: THREE.Vector3; b: THREE.Vector3; sigma: number }
/** Binds `source` (feet on y = 0 after the shift, scaled by `k`) to `bones`; `wholly` pins a vertex to one bone outright. */
function skin(source: Source, k: number, bones: THREE.Bone[], capsules: Capsule[], fallback: THREE.Bone, wholly: (x: number, y: number, z: number) => THREE.Bone | undefined, edit?: (position: THREE.BufferAttribute) => void): THREE.SkinnedMesh {
  // Every animal made from one scan at one size wears the same skinned geometry (each call site binds its own scan with one `wholly` rule).
  const geometry = shared(source.geometry, `skin@${k}`, () => {
    const geometry = source.geometry.clone(), position = geometry.getAttribute('position') as THREE.BufferAttribute;
    let minY = Infinity; for (let i = 0; i < position.count; i++) minY = Math.min(minY, position.getY(i));
    for (let i = 0; i < position.count; i++) position.setXYZ(i, position.getX(i) * k, (position.getY(i) - minY) * k, position.getZ(i) * k);
    edit?.(position);
    geometry.computeBoundingSphere(); geometry.computeBoundingBox();
    const indices = new Uint16Array(position.count * 4), weights = new Float32Array(position.count * 4);
    const point = new THREE.Vector3(), scratch = new THREE.Vector3(), scored: { index: number; weight: number }[] = [];
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i);
      const pinned = wholly(point.x / k, point.y / k, point.z / k);
      if (pinned) { indices[i * 4] = bones.indexOf(pinned); weights[i * 4] = 1; continue; }
      scored.length = 0;
      for (const capsule of capsules) {
        const distance = segmentDistance(point, capsule.a, capsule.b, scratch) / capsule.sigma;
        scored.push({ index: bones.indexOf(capsule.bone), weight: Math.exp(-distance * distance) });
      }
      scored.sort((p, q) => q.weight - p.weight);
      const top = scored.slice(0, 4); let total = 0; for (const entry of top) total += entry.weight;
      if (total < 1e-6) { indices[i * 4] = bones.indexOf(fallback); weights[i * 4] = 1; continue; }
      top.forEach((entry, slot) => { indices[i * 4 + slot] = entry.index; weights[i * 4 + slot] = entry.weight / total; });
    }
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(indices, 4));
    geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
    return geometry;
  });
  const mesh = new THREE.SkinnedMesh(geometry, source.material);
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
  return mesh;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Ground squirrel

export interface SusRig {
  root: THREE.Group;
  /** Pivot at the hips: pitching it drops the sitting animal forward onto all fours. */
  body: THREE.Bone; head: THREE.Bone; tail: THREE.Bone;
  arms: THREE.Bone[]; feet: THREE.Bone[];
  /** Height of the hip pivot above the ground when sitting. */
  stand: number;
}

/** A ground squirrel about 25 cm tall when sitting up. */
export function createPhotoSuslik(young = false): SusRig | undefined {
  const source = sources.suslik; if (!source) return undefined;
  const k = young ? 0.1 : 0.15, v = (p: Vec) => new THREE.Vector3(p[0] * k, p[1] * k, p[2] * k);
  const hip: Vec = [0, 0.6, 0.25], neckAt: Vec = [0, 1.3, 0.62], shoulder: Vec = [0, 1.02, 0.6], ankle: Vec = [0, 0.1, 0.5], tailAt: Vec = [0, 0.62, -0.15];
  const root = new THREE.Group(), body = new THREE.Bone(), head = new THREE.Bone(), tail = new THREE.Bone();
  body.position.copy(v(hip)); root.add(body);
  head.position.copy(v(neckAt)).sub(v(hip)); body.add(head);
  tail.position.copy(v(tailAt)).sub(v(hip)); body.add(tail);
  const arms = [-1, 1].map(side => { const arm = new THREE.Bone(); arm.position.copy(v([side * 0.13, shoulder[1], shoulder[2]])).sub(v(hip)); body.add(arm); return arm; });
  const feet = [-1, 1].map(side => { const foot = new THREE.Bone(); foot.position.copy(v([side * 0.3, ankle[1], ankle[2]])).sub(v(hip)); body.add(foot); return foot; });
  const bones = [body, head, tail, ...arms, ...feet];
  const capsules: Capsule[] = [
    { bone: body, a: v([0, 0.5, 0.25]), b: v([0, 1.2, 0.35]), sigma: 0.55 * k },
    { bone: head, a: v([0, 1.45, 0.62]), b: v([0, 1.58, 0.85]), sigma: 0.24 * k },
    { bone: tail, a: v([0, 0.62, -0.15]), b: v([0, 0.52, -0.45]), sigma: 0.14 * k },
    ...[-1, 1].map((side, index) => ({ bone: arms[index], a: v([side * 0.13, 1.0, 0.62]), b: v([side * 0.13, 0.9, 0.9]), sigma: 0.1 * k })),
    ...[-1, 1].map((side, index) => ({ bone: feet[index], a: v([side * 0.3, 0.14, 0.45]), b: v([side * 0.3, 0.02, 0.68]), sigma: 0.1 * k })),
  ];
  root.updateMatrixWorld(true);
  const mesh = skin(source, k, bones, capsules, body, (x, y, z) => (y > 1.38 && z > 0.42 ? head : undefined));
  root.add(mesh); mesh.bind(new THREE.Skeleton(bones));
  root.name = young ? 'Ground squirrel pup' : 'Ground squirrel';
  return { root, body, head, tail, arms, feet, stand: hip[1] * k };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Great bustard

export interface BustardRig {
  root: THREE.Group;
  body: THREE.Bone; neck: THREE.Bone; head: THREE.Bone; tail: THREE.Bone;
  /** Left and right leg; `front` is false for both and `bend` is -1 (the hock points back). */
  legs: LegRig[];
  /** Height of the body pivot above the ground when standing. */
  stand: number;
  headRest: THREE.Vector3;
}

/** A great bustard standing about 0.8 m tall. */
export function createPhotoBustard(): BustardRig | undefined {
  const source = sources.bustard; if (!source) return undefined;
  const k = 0.62, v = (p: Vec) => new THREE.Vector3(p[0] * k, p[1] * k, p[2] * k);
  const bodyAt: Vec = [0, 0.84, 0.1], neckAt: Vec = [0, 1.28, 0.67], headAt: Vec = [0, 1.55, 0.8], beakAt: Vec = [0, 1.55, 0.95], tailAt: Vec = [0, 1.12, -0.42];
  const hipY = 0.5, kneeY = 0.24, legX = 0.17, legZ = 0.22;
  const root = new THREE.Group(), body = new THREE.Bone(), neck = new THREE.Bone(), head = new THREE.Bone(), tail = new THREE.Bone();
  body.position.copy(v(bodyAt)); root.add(body);
  neck.position.copy(v(neckAt)).sub(v(bodyAt)); body.add(neck);
  head.position.copy(v(headAt)).sub(v(neckAt)); neck.add(head);
  tail.position.copy(v(tailAt)).sub(v(bodyAt)); body.add(tail);
  const bones: THREE.Bone[] = [body, neck, head, tail];
  const capsules: Capsule[] = [
    { bone: body, a: v([0, 0.8, -0.35]), b: v([0, 0.9, 0.55]), sigma: 0.55 * k },
    { bone: neck, a: v(neckAt), b: v(headAt), sigma: 0.17 * k },
    { bone: head, a: v(headAt), b: v(beakAt), sigma: 0.14 * k },
    { bone: tail, a: v(tailAt), b: v([0, 1.2, -0.75]), sigma: 0.14 * k },
  ];
  const legs: LegRig[] = [];
  const upper = (hipY - kneeY) * k, lower = kneeY * k;
  for (const side of [-1, 1]) {
    const hip = new THREE.Bone(), lowerBone = new THREE.Bone(), foot = new THREE.Bone();
    hip.position.set(side * legX * k, (hipY - bodyAt[1]) * k, (legZ - bodyAt[2]) * k); body.add(hip);
    lowerBone.position.y = -upper; hip.add(lowerBone);
    foot.position.y = -lower; lowerBone.add(foot);
    bones.push(hip, lowerBone, foot);
    const x = side * legX;
    capsules.push({ bone: hip, a: v([x, hipY, legZ]), b: v([x, kneeY, legZ]), sigma: 0.1 * k });
    capsules.push({ bone: lowerBone, a: v([x, kneeY, legZ]), b: v([x, 0, legZ]), sigma: 0.08 * k });
    legs.push({ hip, lower: lowerBone, foot, a: upper, b: lower + 0.01, front: false, bend: -1, origin: hip.position.clone() });
  }
  root.updateMatrixWorld(true);
  // Anything low enough to be a toe or the shank belongs to the legs outright; the head and beak to the head.
  const mesh = skin(source, k, bones, capsules, body, (_x, y, z) => (y > 1.42 && z > 0.72 ? head : undefined));
  root.add(mesh); mesh.bind(new THREE.Skeleton(bones));
  root.name = 'Great bustard';
  return { root, body, neck, head, tail, legs, stand: bodyAt[1] * k, headRest: v(headAt).sub(v(bodyAt)) };
}

export { smooth01 as steppeSmooth };
