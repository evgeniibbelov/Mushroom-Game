import * as THREE from 'three';
import { disposeSource } from './dispose';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { CamelKind, CamelRig } from './desert-models';
import type { LegRig } from './highland-models';

/**
 * Photographic camels. Three scanned-style CC0 meshes (see ASSET_CREDITS.md) are skinned at load time, the same way `highland-photo.ts` skins the
 * argali: bones are placed along the spine, a three-bone neck, the head, the tail and both joints of every leg, and each vertex is weighted to its
 * nearest bones. The ears, eyes, lashes, beard and humps are part of the scan, so nothing floats and nothing is a stand-in.
 * Source space: +z forward, +y up, measured from the ground under the feet (source units; `scale` gives metres per unit).
 */
type Vec = readonly [number, number, number];
interface Spec {
  url: string; scale: number; tint?: string;
  hipY: number; kneeY: number; front: [number, number]; hind: [number, number];
  spine: [Vec, Vec]; neck: [Vec, Vec, Vec]; headJoint: Vec; headTip: Vec; tail: [Vec, Vec];
  /** Vertices that belong wholly to the head, and the lip line, below which the front of the head follows the jaw. */
  headMinY: number; headMinZ: number; lipY: number; jawFromZ: number;
}

const specs: Record<'bactrian' | 'dromedary' | 'calf', Spec> = {
  bactrian: {
    url: '/assets/desert/bactrian-camel.glb', scale: 1.3, hipY: 0.8, kneeY: 0.38, front: [0.15, 0.1], hind: [0.15, -0.68],
    spine: [[0, 0.95, -0.6], [0, 1.0, 0.3]], neck: [[0, 0.95, 0.45], [0, 1.05, 0.55], [0, 1.17, 0.62]], headJoint: [0, 1.3, 0.66], headTip: [0, 1.2, 0.93],
    tail: [[0, 1.12, -0.84], [0, 0.66, -0.9]], headMinY: 1.17, headMinZ: 0.52, lipY: 1.215, jawFromZ: 0.8,
  },
  dromedary: {
    url: '/assets/desert/dromedary-camel.glb', scale: 1.15, hipY: 0.9, kneeY: 0.5, front: [0.14, 0.02], hind: [0.14, -0.66],
    spine: [[0, 1.2, -0.65], [0, 1.25, 0.35]], neck: [[0, 1.1, 0.42], [0, 1.35, 0.5], [0, 1.6, 0.6]], headJoint: [0, 1.75, 0.68], headTip: [0, 1.68, 0.95],
    tail: [[0, 1.2, -0.88], [0, 0.7, -0.92]], headMinY: 1.6, headMinZ: 0.54, lipY: 1.65, jawFromZ: 0.82,
  },
  calf: {
    url: '/assets/desert/baby-camel.glb', scale: 0.66, hipY: 0.95, kneeY: 0.55, front: [0.13, 0.0], hind: [0.13, -0.58],
    spine: [[0, 1.15, -0.6], [0, 1.2, 0.35]], neck: [[0, 1.0, 0.45], [0, 1.2, 0.55], [0, 1.45, 0.6]], headJoint: [0, 1.68, 0.66], headTip: [0, 1.62, 0.98],
    tail: [[0, 1.1, -0.8], [0, 0.65, -0.93]], headMinY: 1.52, headMinZ: 0.5, lipY: 1.66, jawFromZ: 0.85,
  },
};
type Family = keyof typeof specs;
const sources: Partial<Record<Family, { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial }>> = {};

/** Load the three meshes once. Until this resolves (or if it fails) the game uses the procedural camels. */
export async function loadDesertModels(loader: GLTFLoader): Promise<void> {
  await Promise.all((Object.keys(specs) as Family[]).map(async family => {
    const gltf = await loader.loadAsync(specs[family].url);
    let mesh: THREE.Mesh | undefined;
    gltf.scene.traverse(object => { if ((object as THREE.Mesh).isMesh && !mesh) mesh = object as THREE.Mesh; });
    if (!mesh) return;
    const material = (mesh.material as THREE.MeshStandardMaterial).clone();
    material.roughness = Math.max(0.9, material.roughness); material.metalness = 0;
    sources[family] = { geometry: mesh.geometry.clone(), material };
  }));
}
/** Drops the three camel scans; `loadDesertModels` brings them back. */
export function unloadDesertModels(): void {
  for (const family of Object.keys(sources) as Family[]) { disposeSource(sources[family]); delete sources[family]; }
}
export const desertModelsReady = (): boolean => !!sources.bactrian && !!sources.dromedary && !!sources.calf;

const smooth01 = (x: number, a: number, b: number): number => { const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function segmentDistance(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, scratch: THREE.Vector3): number {
  scratch.copy(b).sub(a);
  const length = scratch.lengthSq(), t = length > 1e-9 ? THREE.MathUtils.clamp(p.clone().sub(a).dot(scratch) / length, 0, 1) : 0;
  return scratch.multiplyScalar(t).add(a).distanceTo(p);
}

/** Build one skinned camel. Returns undefined until the meshes have loaded. */
export function createPhotoCamel(kind: CamelKind): CamelRig | undefined {
  const bactrian = kind.startsWith('bactrian'), calf = kind.endsWith('calf');
  const family: Family = calf ? 'calf' : bactrian ? 'bactrian' : 'dromedary', source = sources[family], spec = specs[family];
  if (!source) return undefined;
  const k = spec.scale, v = (p: Vec) => new THREE.Vector3(p[0] * k, p[1] * k, p[2] * k);
  const root = new THREE.Group(); root.name = bactrian ? (calf ? 'Bactrian calf' : 'Bactrian camel') : (calf ? 'Dromedary calf' : 'Dromedary');
  const hipY = spec.hipY * k;
  const body = new THREE.Bone(); body.position.set(0, hipY, 0); root.add(body);
  const [n0, n1, n2] = spec.neck.map(v), headJoint = v(spec.headJoint), headTip = v(spec.headTip);
  const neck = new THREE.Bone(); neck.position.copy(n0).sub(new THREE.Vector3(0, hipY, 0)); body.add(neck);
  const segA = new THREE.Bone(), segB = new THREE.Bone(), segC = new THREE.Bone(), head = new THREE.Bone(), jaw = new THREE.Bone(), tail = new THREE.Bone();
  neck.add(segA); segB.position.copy(n1).sub(n0); segA.add(segB); segC.position.copy(n2).sub(n1); segB.add(segC);
  head.position.copy(headJoint).sub(n2); segC.add(head);
  const hinge = new THREE.Vector3(0, headJoint.y - 0.1 * k, headJoint.z - 0.04 * k); jaw.position.copy(hinge).sub(headJoint); head.add(jaw);
  const tailBase = v(spec.tail[0]); tail.position.set(0, tailBase.y - hipY, tailBase.z); body.add(tail);
  // The scan carries its own ears; these groups only keep the rig's ear slots filled.
  const ears = [new THREE.Group(), new THREE.Group()]; ears.forEach(ear => head.add(ear));
  const bones: THREE.Bone[] = [body, neck, segA, segB, segC, head, jaw, tail];
  const capsules: { bone: THREE.Bone; a: THREE.Vector3; b: THREE.Vector3; sigma: number }[] = [
    { bone: body, a: v(spec.spine[0]), b: v(spec.spine[1]), sigma: 0.5 * k },
    { bone: segA, a: n0, b: n1, sigma: 0.13 * k }, { bone: segB, a: n1, b: n2, sigma: 0.13 * k }, { bone: segC, a: n2, b: headJoint, sigma: 0.13 * k },
    { bone: head, a: headJoint, b: headTip, sigma: 0.17 * k },
    { bone: tail, a: tailBase, b: v(spec.tail[1]), sigma: 0.07 * k },
  ];
  const legs: LegRig[] = [], upper = (spec.hipY - spec.kneeY) * k, lower = spec.kneeY * k;
  for (const [front, side] of [[true, 1], [true, -1], [false, 1], [false, -1]] as const) {
    const [offset, z] = front ? spec.front : spec.hind;
    const hip = new THREE.Bone(), lowerBone = new THREE.Bone(), foot = new THREE.Bone(), x = side * offset * k;
    hip.position.set(x, 0, z * k); body.add(hip); lowerBone.position.y = -upper; hip.add(lowerBone); foot.position.y = -lower; lowerBone.add(foot);
    bones.push(hip, lowerBone, foot);
    capsules.push({ bone: hip, a: new THREE.Vector3(x, hipY, z * k), b: new THREE.Vector3(x, spec.kneeY * k, z * k), sigma: 0.15 * k });
    capsules.push({ bone: lowerBone, a: new THREE.Vector3(x, spec.kneeY * k, z * k), b: new THREE.Vector3(x, 0, z * k), sigma: 0.09 * k });
    legs.push({ hip, lower: lowerBone, foot, a: upper, b: lower + 0.01, front, bend: front ? 1 : -1, origin: hip.position.clone() });
  }
  root.updateMatrixWorld(true);

  // Geometry: ground at y = 0, metres.
  const geometry = source.geometry.clone(), position = geometry.getAttribute('position') as THREE.BufferAttribute;
  let minY = Infinity; for (let i = 0; i < position.count; i++) minY = Math.min(minY, position.getY(i));
  for (let i = 0; i < position.count; i++) position.setXYZ(i, position.getX(i) * k, (position.getY(i) - minY) * k, position.getZ(i) * k);
  geometry.computeBoundingSphere(); geometry.computeBoundingBox();

  const indices = new Uint16Array(position.count * 4), weights = new Float32Array(position.count * 4);
  const point = new THREE.Vector3(), scratch = new THREE.Vector3(), scored: { index: number; weight: number }[] = [];
  const headIndex = bones.indexOf(head), jawIndex = bones.indexOf(jaw), bodyIndex = bones.indexOf(body);
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i);
    const sy = point.y / k, sz = point.z / k, sx = point.x / k;
    // The chin: below the lip line at the front of the head, softly blended so the lips do not tear.
    const jawShare = Math.abs(sx) < 0.12 && sy > spec.lipY - 0.1 && sy < spec.lipY + 0.01 ? smooth01(sz, spec.jawFromZ - 0.06, spec.jawFromZ + 0.04) * (1 - smooth01(sy, spec.lipY - 0.02, spec.lipY + 0.01)) : 0;
    if (jawShare > 0.001) { indices[i * 4] = jawIndex; weights[i * 4] = jawShare; indices[i * 4 + 1] = headIndex; weights[i * 4 + 1] = 1 - jawShare; continue; }
    // The head proper is rigid; a soft band around its back edge hands over to the neck bones so the skin stretches instead of tearing.
    const headShare = smooth01(sy, spec.headMinY - 0.08, spec.headMinY + 0.05) * smooth01(sz, spec.headMinZ - 0.12, spec.headMinZ + 0.03);
    if (headShare > 0.999) { indices[i * 4] = headIndex; weights[i * 4] = 1; continue; }
    scored.length = 0;
    for (const capsule of capsules) {
      if (capsule.bone === head && headShare > 0) continue;
      const distance = segmentDistance(point, capsule.a, capsule.b, scratch) / capsule.sigma;
      scored.push({ index: bones.indexOf(capsule.bone), weight: Math.exp(-distance * distance) });
    }
    scored.sort((p, q) => q.weight - p.weight);
    const top = scored.slice(0, 3); let total = 0; for (const entry of top) total += entry.weight;
    if (headShare > 0) { indices[i * 4 + 3] = headIndex; weights[i * 4 + 3] = headShare; }
    if (total < 1e-6) { indices[i * 4] = bodyIndex; weights[i * 4] = 1 - headShare; continue; }
    top.forEach((entry, slot) => { indices[i * 4 + slot] = entry.index; weights[i * 4 + slot] = entry.weight / total * (1 - headShare); });
  }
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(indices, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));

  const material = source.material.clone();
  // A Bactrian calf is the same small mesh in the darker, woollier brown of its kind.
  if (bactrian && calf) material.color.multiply(new THREE.Color('#b9966f'));
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; root.add(mesh);
  mesh.bind(new THREE.Skeleton(bones));
  return {
    root, body, neck, head, jaw, ears, tail, legs, stand: hipY, headRest: new THREE.Vector3(0, headJoint.y - hipY, headJoint.z), horns: [],
    segments: [segA, segB, segC], eyelids: [], humps: [], bactrian, calf, neckRest: [0, 0, 0], headRestAngle: 0,
    // The scan's neck is shorter than the procedural S-curve, so every bend is scaled to keep the head from folding into the chest.
    neckGain: bactrian ? 0.5 : 0.6, photo: true,
  };
}
