import * as THREE from 'three';
import { disposeSource } from './dispose';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { LegRig, Quadruped } from './highland-models';

/**
 * Photographic argali and lynx. The two scanned-style meshes (CC0, see ASSET_CREDITS.md) are static, single-piece models of a standing
 * animal, so we skin them ourselves: bones for the spine, neck, head, tail and the two joints of each leg are placed on the mesh and every
 * vertex is weighted to the nearest bones. The result drives the same rig interface as the procedural animals, so walking, crouching,
 * head-swaying and leaping all work on the real-looking body.
 * Source space: +z forward, +y up. The numbers in the specs below are in that space, measured from the ground under the feet.
 */
export interface Spec {
  url: string;
  /** Metres per source unit for an adult. */
  scale: number;
  /** Hip joint height and the knee height, in source units. */
  hipY: number; kneeY: number;
  /** Leg centres: [x offset, z] for the front and the hind pair. */
  front: [number, number]; hind: [number, number];
  neckBase: [number, number, number]; headJoint: [number, number, number]; headTip: [number, number, number];
  tail?: { base: [number, number, number]; tip: [number, number, number] };
  spine: { from: [number, number, number]; to: [number, number, number] };
  sigma: { spine: number; neck: number; head: number; upper: number; lower: number; tail: number };
  bend: { front: 1 | -1; hind: 1 | -1 };
  tint?: string;
  /** Lower jaw: the hinge, the lip line, where the movable chin starts, and the inside of the mouth. All in source units. */
  mouth?: {
    hinge: [number, number, number]; line: number; slope: number; from: number; to: number; bottom: number;
    cavity: { at: [number, number, number]; size: [number, number, number] };
    tongue: { at: [number, number, number]; size: [number, number, number] };
    /** The chin and lower lip, which the scan does not model as a jaw; shown while the mouth is open. */
    chin: { at: [number, number, number]; size: [number, number, number]; colour: string };
    /** Bared teeth: fang height and the z of the fang row; none for a grazer. */
    teeth?: { x: number; z: number; fang: number };
  };
  /** The scan is not square to its axes: turn it about the vertical (degrees) and slide it sideways so it faces +z and sits on x = 0. */
  yaw?: number; shiftX?: number;
  /** Vertices matching this test belong wholly to the head (horns, ears). */
  headOnly?: (x: number, y: number, z: number) => boolean;
  /** Vertices matching this test are skinned to the leg bones only (a bird's long toes, which the body's broad weight would otherwise drag about). */
  limbOnly?: (x: number, y: number, z: number) => boolean;
  /** Vertices matching this test belong wholly to the tail (a hanging tail that would otherwise be dragged along by the hind legs). */
  tailOnly?: (x: number, y: number, z: number) => boolean;
  /** Ears that can twitch: the base of the right ear (the left is its mirror), how far above the base the ear is fully free, and which vertices are ear. */
  ears?: { at: [number, number, number]; ramp: number; test: (x: number, y: number, z: number) => boolean };
  /**
   * Legs that are not straight columns (a sitting hare): the joints of the right leg, hip to toe, for the front and the hind pair; the left leg is the
   * mirror image. The first bone of a chain turns at `hip`, the second at `knee`, the third at `heel`. `haunch` is a soft ellipsoid of thigh muscle
   * (centre of the right one, radii, soft edge) whose vertices follow the hip bone of their own side.
   */
  limbs?: { front: Limb; hind: Limb; haunch?: { centre: [number, number, number]; radii: [number, number, number]; soft: number } };
}
export interface Limb { hip: [number, number, number]; knee: [number, number, number]; heel: [number, number, number]; toe: [number, number, number] }

const specs: Record<'argali' | 'lynx' | 'snow-leopard' | 'saiga', Spec> = {
  // The saiga of the steppe (CC0 mesh from mint.gg, see ASSET_CREDITS.md): a slender antelope with short upright horns; the loader swells its nose.
  saiga: {
    url: '/assets/steppe/saiga.glb', scale: 0.47, hipY: 1.1, kneeY: 0.58,
    front: [0.12, 0.1], hind: [0.12, -0.6],
    neckBase: [0, 1.38, 0.46], headJoint: [0, 1.54, 0.6], headTip: [0, 1.31, 0.85],
    tail: { base: [0, 1.2, -0.77], tip: [0, 0.7, -0.83] },
    spine: { from: [0, 1.28, -0.6], to: [0, 1.33, 0.4] },
    sigma: { spine: 0.5, neck: 0.17, head: 0.22, upper: 0.17, lower: 0.1, tail: 0.08 },
    bend: { front: 1, hind: -1 },
    headOnly: (_x, y, z) => (y > 1.2 && z > 0.62) || (y > 1.5 && z > 0.45),
    mouth: { hinge: [0, 1.4, 0.62], line: 1.31, slope: -0.33, from: 0.7, to: 0.8, bottom: 1.2, cavity: { at: [0, 1.3, 0.78], size: [0.03, 0.014, 0.06] }, tongue: { at: [0, 1.285, 0.78], size: [0.02, 0.008, 0.05] }, chin: { at: [0, 1.27, 0.78], size: [0.035, 0.012, 0.055], colour: '#d9ccb4' } },
  },
  argali: {
    url: '/assets/highland/argali.glb', scale: 0.95, hipY: 0.62, kneeY: 0.33,
    front: [0.12, 0.12], hind: [0.12, -0.72],
    neckBase: [0, 1.05, 0.4], headJoint: [0, 1.3, 0.62], headTip: [0, 1.35, 0.9],
    spine: { from: [0, 0.85, -0.7], to: [0, 0.9, 0.35] },
    sigma: { spine: 0.5, neck: 0.2, head: 0.3, upper: 0.17, lower: 0.13, tail: 0.1 },
    bend: { front: 1, hind: -1 },
    headOnly: (_x, y, z) => y > 1.3 && z > 0.25,
    mouth: { hinge: [0, 1.39, 0.66], line: 1.396, slope: 0, from: 0.74, to: 0.82, bottom: 1.3, cavity: { at: [0, 1.375, 0.8], size: [0.035, 0.016, 0.07] }, tongue: { at: [0, 1.368, 0.8], size: [0.022, 0.008, 0.06] }, chin: { at: [0, 1.36, 0.8], size: [0.05, 0.03, 0.095], colour: '#ddd7ca' } },
  },
  lynx: {
    url: '/assets/highland/lynx.glb', scale: 0.68, hipY: 0.5, kneeY: 0.26,
    front: [0.12, 0.43], hind: [0.12, -0.43],
    neckBase: [0, 0.95, 0.5], headJoint: [0, 1.02, 0.7], headTip: [0, 1.1, 0.95],
    tail: { base: [0, 0.68, -0.6], tip: [0, 0.55, -0.95] },
    spine: { from: [0, 0.75, -0.55], to: [0, 0.85, 0.4] },
    sigma: { spine: 0.45, neck: 0.18, head: 0.25, upper: 0.15, lower: 0.12, tail: 0.1 },
    bend: { front: -1, hind: -1 },
    tint: '#e4b985',
    headOnly: (_x, y, z) => y > 1.18 && z > 0.5,
    mouth: { hinge: [0, 0.97, 0.74], line: 0.94, slope: 0.23, from: 0.8, to: 0.86, bottom: 0.84, cavity: { at: [0, 0.955, 0.86], size: [0.05, 0.022, 0.075] }, tongue: { at: [0, 0.935, 0.86], size: [0.03, 0.01, 0.065] }, chin: { at: [0, 0.91, 0.86], size: [0.055, 0.03, 0.085], colour: '#cdbfa6' }, teeth: { x: 0.04, z: 0.92, fang: 0.05 } },
  },
  'snow-leopard': {
    url: '/assets/highland/snow-leopard.glb', scale: 0.85, hipY: 0.68, kneeY: 0.36, yaw: 38, shiftX: -0.065,
    front: [0.17, 0.66], hind: [0.15, -0.2],
    neckBase: [0, 1.15, 0.55], headJoint: [0, 1.3, 0.85], headTip: [0, 1.25, 1.16],
    tail: { base: [0, 0.95, -0.5], tip: [0, 0.45, -1.15] },
    spine: { from: [0, 1.0, -0.45], to: [0, 1.08, 0.45] },
    sigma: { spine: 0.45, neck: 0.18, head: 0.25, upper: 0.16, lower: 0.12, tail: 0.1 },
    bend: { front: -1, hind: -1 },
    headOnly: (_x, y, z) => y > 1.1 && z > 0.78,
    mouth: { hinge: [0, 1.13, 1.0], line: 1.14, slope: 0.1, from: 1.0, to: 1.06, bottom: 0.99, cavity: { at: [0, 1.14, 1.06], size: [0.045, 0.02, 0.07] }, tongue: { at: [0, 1.12, 1.06], size: [0.028, 0.009, 0.06] }, chin: { at: [0, 1.07, 1.07], size: [0.05, 0.03, 0.08], colour: '#d8d2c6' }, teeth: { x: 0.04, z: 1.1, fang: 0.07 } },
  },
};

type Kind = keyof typeof specs;
const sources: Partial<Record<Kind, PhotoSource>> = {};

/** Load both meshes once. Until this resolves, the game falls back to the procedural animals. */
export async function loadHighlandModels(loader: GLTFLoader): Promise<void> {
  await Promise.all((Object.keys(specs) as Kind[]).map(async kind => {
    const gltf = await loader.loadAsync(specs[kind].url);
    let mesh: THREE.Mesh | undefined;
    gltf.scene.traverse(object => { if ((object as THREE.Mesh).isMesh && !mesh) mesh = object as THREE.Mesh; });
    if (!mesh) return;
    const source = mesh.material as THREE.MeshStandardMaterial;
    const material = source.clone();
    if (specs[kind].tint) material.color.multiply(new THREE.Color(specs[kind].tint));
    material.roughness = Math.max(0.85, material.roughness); material.metalness = 0;
    const geometry = mesh.geometry.clone(), spec = specs[kind];
    if (kind === 'saiga') swellSaigaNose(geometry);
    if (spec.yaw) geometry.rotateY(-spec.yaw * Math.PI / 180);
    if (spec.shiftX) geometry.translate(spec.shiftX, 0, 0);
    sources[kind] = { geometry, material };
  }));
}
/** The saiga's swollen, drooping nose: the muzzle is thickened about its own axis and hangs a little lower over the lip. Source units, y measured from the mesh's own origin. */
function swellSaigaNose(geometry: THREE.BufferGeometry): void {
  const position = geometry.getAttribute('position') as THREE.BufferAttribute, axisY = 0.373;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    if (z < 0.66 || Math.abs(y - axisY) > 0.13) continue;
    const w = smooth01(z, 0.66, 0.8) * (1 - smooth01(Math.abs(y - axisY), 0.07, 0.13)), grow = 1 + 0.55 * w;
    position.setXYZ(i, x * grow, axisY + (y - axisY) * (1 + 0.4 * w) - 0.022 * w, z + 0.012 * w);
  }
  position.needsUpdate = true;
}
/** Drops the three scans and every skinned geometry cached from them; `loadHighlandModels` brings the scans back. */
export function unloadHighlandModels(): void {
  for (const kind of Object.keys(sources) as Kind[]) { disposeSource(sources[kind]); delete sources[kind]; }
  skinCache.clear();
}
export const highlandModelsReady = (): boolean => !!sources.argali && !!sources.lynx && !!sources['snow-leopard'];

const smooth01 = (x: number, a: number, b: number): number => { const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function segmentDistance(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, scratch: THREE.Vector3): number {
  scratch.copy(b).sub(a);
  const length = scratch.lengthSq(), t = length > 1e-9 ? THREE.MathUtils.clamp(p.clone().sub(a).dot(scratch) / length, 0, 1) : 0;
  return scratch.multiplyScalar(t).add(a).distanceTo(p);
}

/** Build one skinned animal at `size` metres per source unit. */
function build(kind: Kind, size: number, options: { smallHorns?: boolean } = {}): Quadruped | undefined {
  const source = sources[kind];
  if (!source) return undefined;
  return buildSkinned(specs[kind], source, size, { ...options, cacheKey: kind }, kind === 'argali');
}

export interface PhotoSource { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial }
const skinCache = new Map<string, THREE.BufferGeometry>();

/** Skin one static scan (see `Spec`) and return the rig. Skin weights are computed once per `cacheKey` and shared by every instance. */
export function buildSkinned(spec: Spec, source: PhotoSource, size: number, options: { smallHorns?: boolean; cacheKey?: string } = {}, argali = false): Quadruped | undefined {
  const k = size, v = (p: readonly number[]) => new THREE.Vector3(p[0] * k, p[1] * k, p[2] * k);
  const root = new THREE.Group(), body = new THREE.Bone(), neck = new THREE.Bone(), head = new THREE.Bone(), jaw = new THREE.Bone(), tail = new THREE.Bone();
  const hipY = spec.hipY * k;
  body.position.set(0, hipY, 0); root.add(body);
  const neckBase = v(spec.neckBase), headJoint = v(spec.headJoint), headTip = v(spec.headTip);
  neck.position.set(0, neckBase.y - hipY, neckBase.z); body.add(neck);
  head.position.copy(headJoint).sub(neckBase); neck.add(head);
  const hinge = v((spec.mouth?.hinge) ?? spec.headJoint); jaw.position.copy(hinge).sub(headJoint); head.add(jaw);
  const ears = [new THREE.Group(), new THREE.Group()]; ears.forEach((ear, index) => { ear.position.set((index ? 1 : -1) * 0.07 * k, 0.1 * k, 0); head.add(ear); });
  const tailBase = spec.tail ? v(spec.tail.base) : new THREE.Vector3(0, hipY, -0.6 * k);
  tail.position.set(0, tailBase.y - hipY, tailBase.z); body.add(tail);

  const bones: THREE.Bone[] = [body, neck, head, jaw, tail];
  const capsules: { bone: THREE.Bone; a: THREE.Vector3; b: THREE.Vector3; sigma: number }[] = [
    { bone: body, a: v(spec.spine.from), b: v(spec.spine.to), sigma: spec.sigma.spine * k },
    { bone: neck, a: neckBase, b: headJoint, sigma: spec.sigma.neck * k },
    { bone: head, a: headJoint, b: headTip, sigma: spec.sigma.head * k },
  ];
  if (spec.tail) capsules.push({ bone: tail, a: v(spec.tail.base), b: v(spec.tail.tip), sigma: spec.sigma.tail * k });

  const legs: LegRig[] = [];
  const upper = (spec.hipY - spec.kneeY) * k, lower = spec.kneeY * k;
  const haunchBones: Record<number, THREE.Bone> = {};
  for (const [front, side] of [[true, 1], [true, -1], [false, 1], [false, -1]] as const) {
    const [offset, z] = front ? spec.front : spec.hind;
    const hip = new THREE.Bone(), lowerBone = new THREE.Bone(), foot = new THREE.Bone();
    const limb = spec.limbs?.[front ? 'front' : 'hind'];
    if (limb) {
      // A folded leg: joints placed from the spec, every bone at identity rotation so the scan is the bind pose.
      const at = (p: readonly number[]) => new THREE.Vector3(side * p[0] * k, p[1] * k, p[2] * k);
      const [h, kn, he, to] = [at(limb.hip), at(limb.knee), at(limb.heel), at(limb.toe)];
      hip.position.copy(h).sub(new THREE.Vector3(0, hipY, 0)); body.add(hip);
      lowerBone.position.copy(kn).sub(h); hip.add(lowerBone);
      foot.position.copy(he).sub(kn); lowerBone.add(foot);
      bones.push(hip, lowerBone, foot);
      capsules.push({ bone: hip, a: h, b: kn, sigma: spec.sigma.upper * k });
      capsules.push({ bone: lowerBone, a: kn, b: he, sigma: spec.sigma.lower * k });
      capsules.push({ bone: foot, a: he, b: to, sigma: spec.sigma.lower * k });
      if (!front) haunchBones[side] = hip;
      legs.push({ hip, lower: lowerBone, foot, a: kn.distanceTo(h), b: he.distanceTo(kn), front, bend: front ? spec.bend.front : spec.bend.hind, origin: hip.position.clone() });
      continue;
    }
    hip.position.set(side * offset * k, 0, z * k); body.add(hip);
    lowerBone.position.y = -upper; hip.add(lowerBone);
    foot.position.y = -lower; lowerBone.add(foot);
    bones.push(hip, lowerBone, foot);
    const x = side * offset * k;
    capsules.push({ bone: hip, a: new THREE.Vector3(x, hipY, z * k), b: new THREE.Vector3(x, spec.kneeY * k, z * k), sigma: spec.sigma.upper * k });
    capsules.push({ bone: lowerBone, a: new THREE.Vector3(x, spec.kneeY * k, z * k), b: new THREE.Vector3(x, 0, z * k), sigma: spec.sigma.lower * k });
    legs.push({ hip, lower: lowerBone, foot, a: upper, b: lower + 0.01, front, bend: front ? spec.bend.front : spec.bend.hind, origin: hip.position.clone() });
  }
  // Ear bones (left, right) hang off the head; ear vertices follow them more the further they are from the ear base.
  const earBones: THREE.Bone[] = [];
  if (spec.ears) for (const side of [-1, 1]) {
    const ear = new THREE.Bone(); ear.position.set(side * spec.ears.at[0] * k, spec.ears.at[1] * k, spec.ears.at[2] * k).sub(headJoint.clone().multiply(new THREE.Vector3(0, 1, 1))).sub(new THREE.Vector3(0, 0, 0));
    ear.position.x = side * spec.ears.at[0] * k; head.add(ear); bones.push(ear); earBones.push(ear);
  }
  root.updateMatrixWorld(true);

  // Geometry: ground at y = 0, metres. Skin weights depend only on the spec and size, so instances share one geometry.
  const cacheKey = options.cacheKey && `${options.cacheKey}@${size}${options.smallHorns ? 's' : ''}`;
  const cached = cacheKey ? skinCache.get(cacheKey) : undefined;
  const geometry = cached ?? source.geometry.clone();
  const position = geometry.getAttribute('position') as THREE.BufferAttribute;
  const jawVertex = new Float32Array(cached ? 0 : position.count);
  if (!cached) {
  let minY = Infinity; for (let i = 0; i < position.count; i++) minY = Math.min(minY, position.getY(i));
  for (let i = 0; i < position.count; i++) position.setXYZ(i, position.getX(i) * k, (position.getY(i) - minY) * k, position.getZ(i) * k);
  if (options.smallHorns && argali) {
    // A lamb has only small horn buds: pull the horn spiral in towards the head.
    const centre = v([0, 1.38, 0.5]);
    for (let i = 0; i < position.count; i++) {
      const sx = position.getX(i) / k, sy = position.getY(i) / k, sz = position.getZ(i) / k;
      if ((specs.argali.headOnly!(sx, sy, sz) && (Math.abs(sx) > 0.2 || sy > 1.52)) || (Math.abs(sx) > 0.31 && sz > 0.1)) {
        const p = new THREE.Vector3(position.getX(i), position.getY(i), position.getZ(i)); p.sub(centre).multiplyScalar(0.06).add(centre);
        position.setXYZ(i, p.x, p.y, p.z);
      }
    }
  }
  geometry.computeBoundingSphere(); geometry.computeBoundingBox();

  const indices = new Uint16Array(position.count * 4), weights = new Float32Array(position.count * 4);
  const point = new THREE.Vector3(), scratch = new THREE.Vector3(), scored: { index: number; weight: number }[] = [];
  const headIndex = bones.indexOf(head), jawIndex = bones.indexOf(jaw), bodyIndex = bones.indexOf(body);
  const legBones = new Set(legs.flatMap(leg => [leg.hip, leg.lower, leg.foot]));
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i);
    // The chin: below the lip line and in front of the cheek, it follows the jaw bone.
    const m = spec.mouth, lineAt = m ? m.line + m.slope * (point.z / k - 0.8) : 0;
    const jawShare = m && Math.abs(point.x / k) < 0.1 && point.z / k >= m.from && point.y / k < lineAt && point.y / k > m.bottom ? 1 : 0;
    jawVertex[i] = jawShare;
    if (jawShare > 0.001) {
      indices[i * 4] = jawIndex; weights[i * 4] = jawShare; indices[i * 4 + 1] = headIndex; weights[i * 4 + 1] = 1 - jawShare; continue;
    }
    if (spec.ears && spec.ears.test(point.x / k, point.y / k, point.z / k)) {
      const free = smooth01(point.y / k, spec.ears.at[1], spec.ears.at[1] + spec.ears.ramp), bone = bones.indexOf(earBones[point.x < 0 ? 0 : 1]);
      indices[i * 4] = bone; weights[i * 4] = free; indices[i * 4 + 1] = headIndex; weights[i * 4 + 1] = 1 - free; continue;
    }
    if (spec.headOnly?.(point.x / k, point.y / k, point.z / k)) {
      indices[i * 4] = headIndex; weights[i * 4] = 1; continue;
    }
    if (spec.tailOnly?.(point.x / k, point.y / k, point.z / k)) {
      indices[i * 4] = bones.indexOf(tail); weights[i * 4] = 1; continue;
    }
    if (spec.limbOnly?.(point.x / k, point.y / k, point.z / k)) {
      // Wholly the nearest leg bone: far from every capsule (a long toe), the Gaussian weights would round to nothing.
      let best = bodyIndex, nearest = Infinity;
      for (const capsule of capsules) {
        if (!legBones.has(capsule.bone)) continue;
        const distance = segmentDistance(point, capsule.a, capsule.b, scratch);
        if (distance < nearest) { nearest = distance; best = bones.indexOf(capsule.bone); }
      }
      indices[i * 4] = best; weights[i * 4] = 1; continue;
    }
    scored.length = 0;
    for (const capsule of capsules) {
      const distance = segmentDistance(point, capsule.a, capsule.b, scratch) / capsule.sigma;
      scored.push({ index: bones.indexOf(capsule.bone), weight: Math.exp(-distance * distance) });
    }
    scored.sort((p, q) => q.weight - p.weight);
    const top = scored.slice(0, 4); let total = 0; for (const entry of top) total += entry.weight;
    if (total < 1e-6) { indices[i * 4] = bodyIndex; weights[i * 4] = 1; continue; }
    top.forEach((entry, slot) => { indices[i * 4 + slot] = entry.index; weights[i * 4 + slot] = entry.weight / total; });
    const haunch = spec.limbs?.haunch;
    if (haunch) {
      // Thigh muscle: inside the ellipsoid a vertex follows its side's hip bone, fading into the ordinary weights at the soft edge.
      const side = point.x < 0 ? -1 : 1, bone = haunchBones[side], c = haunch.centre;
      const e = Math.hypot((point.x / k - side * c[0]) / haunch.radii[0], (point.y / k - c[1]) / haunch.radii[1], (point.z / k - c[2]) / haunch.radii[2]);
      const share = 1 - smooth01(e, 1, 1 + haunch.soft);
      if (share > 0.001) {
        const bi = bones.indexOf(bone);
        for (let slot = 0; slot < 4; slot++) weights[i * 4 + slot] *= 1 - share;
        let slot = 0; while (slot < 4 && indices[i * 4 + slot] !== bi && weights[i * 4 + slot] > 0) slot++;
        if (slot === 4) slot = 3;
        if (indices[i * 4 + slot] !== bi) { indices[i * 4 + slot] = bi; weights[i * 4 + slot] = 0; }
        weights[i * 4 + slot] += share;
        const sum = weights[i * 4] + weights[i * 4 + 1] + weights[i * 4 + 2] + weights[i * 4 + 3];
        for (let n = 0; n < 4; n++) weights[i * 4 + n] /= sum;
      }
    }
  }
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(indices, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
  // Triangles that straddle the lip line would stretch like a curtain across the open mouth; they go in a second group that is
  // hidden while the jaw is open, leaving the inside of the mouth visible through the gap.
  const index = geometry.getIndex()!, normal: number[] = [], seam: number[] = [];
  for (let t = 0; t < index.count; t += 3) {
    const a = index.getX(t), b = index.getX(t + 1), c = index.getX(t + 2);
    ((jawVertex[a] + jawVertex[b] + jawVertex[c]) % 3 === 0 ? normal : seam).push(a, b, c);
  }
  geometry.setIndex([...normal, ...seam]); geometry.clearGroups(); geometry.addGroup(0, normal.length, 0); geometry.addGroup(normal.length, seam.length, 1);
  if (cacheKey) skinCache.set(cacheKey, geometry);
  }

  // Inside of the mouth and, for the lynx, bared teeth. They are hidden until the jaw is open (see HighlandLife).
  const parts: THREE.Object3D[] = [], m = spec.mouth, local = (p: readonly number[]) => v(p).sub(headJoint), jawLocal = (p: readonly number[]) => v(p).sub(hinge);
  const addPart = (parent: THREE.Object3D, mesh: THREE.Mesh): void => { mesh.visible = false; mesh.castShadow = false; parent.add(mesh); parts.push(mesh); };
  const ellipsoid = (at: THREE.Vector3, size: readonly number[], colour: string): THREE.Mesh => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshStandardMaterial({ color: colour, roughness: 0.55 }));
    mesh.position.copy(at); mesh.scale.set(size[0] * k, size[1] * k, size[2] * k); return mesh;
  };
  if (m) {
  addPart(head, ellipsoid(local(m.cavity.at), m.cavity.size, '#4a1519'));
  addPart(jaw, ellipsoid(jawLocal(m.chin.at), m.chin.size, m.chin.colour));
  addPart(jaw, ellipsoid(jawLocal(m.tongue.at), m.tongue.size, '#b4545c'));
  }
  if (m?.teeth) {
    const ivory = new THREE.MeshStandardMaterial({ color: '#f3ecd6', roughness: 0.35 });
    const tooth = (parent: THREE.Object3D, at: THREE.Vector3, length: number, radius: number, down: boolean): void => {
      const geometry = new THREE.ConeGeometry(radius * k, length * k, 8); geometry.translate(0, (down ? -1 : 1) * length * k / 2, 0); if (down) geometry.rotateX(Math.PI);
      const mesh = new THREE.Mesh(geometry, ivory); mesh.position.copy(at); addPart(parent, mesh);
    };
    const { x, z, fang } = m.teeth, lineY = (at: number): number => m.line + m.slope * (at - 0.8);
    for (const side of [-1, 1]) {
      // Long curved canines, shorter cheek teeth behind them and a row of small incisors in front.
      tooth(head, local([side * x, lineY(z) - 0.002, z]), fang, 0.011, true);
      tooth(jaw, jawLocal([side * x * 0.8, lineY(z - 0.01) - 0.004, z - 0.01]), fang * 0.85, 0.01, false);
      for (const step of [1, 2, 3]) {
        tooth(head, local([side * x * 1.05, lineY(z - step * 0.028) - 0.002, z - step * 0.028]), fang * 0.5, 0.0075, true);
        tooth(jaw, jawLocal([side * x * 0.95, lineY(z - step * 0.028) - 0.004, z - step * 0.028]), fang * 0.42, 0.007, false);
      }
      for (const offset of [0.3, 0.65]) {
        tooth(head, local([side * x * offset * 0.6, lineY(z + 0.02) - 0.002, z + 0.02]), fang * 0.25, 0.005, true);
        tooth(jaw, jawLocal([side * x * offset * 0.6, lineY(z + 0.015) - 0.004, z + 0.015]), fang * 0.22, 0.005, false);
      }
    }
  }
  head.userData.mouth = parts;

  const seamMaterial = source.material.clone();
  head.userData.seam = seamMaterial;

  const mesh = new THREE.SkinnedMesh(geometry, [source.material, seamMaterial]);
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
  root.add(mesh);
  mesh.bind(new THREE.Skeleton(bones));
  return { root, body, neck, head, jaw, ears: spec.ears ? earBones : ears, tail, legs, stand: hipY, headRest: new THREE.Vector3(0, headJoint.y - hipY, headJoint.z), horns: [] };
}

export function createPhotoArgali(lamb: boolean): Quadruped | undefined {
  const rig = build('argali', lamb ? 0.45 : 0.85, { smallHorns: lamb });
  if (rig) rig.root.name = lamb ? 'Argali lamb' : 'Argali';
  return rig;
}
export function createPhotoLynx(kitten: boolean): Quadruped | undefined {
  const rig = build('lynx', kitten ? 0.38 : 0.65);
  if (rig) rig.root.name = kitten ? 'Lynx kitten' : 'Lynx';
  return rig;
}
export function createPhotoSaiga(calf: boolean): Quadruped | undefined {
  const rig = build('saiga', calf ? 0.28 : 0.47);
  if (rig) { rig.root.name = calf ? 'Saiga calf' : 'Saiga'; rig.root.scale.z = calf ? 1.3 : 1.4; }
  return rig;
}
export function createPhotoSnowLeopard(): Quadruped | undefined {
  const rig = build('snow-leopard', 0.62);
  if (rig) rig.root.name = 'Snow leopard';
  return rig;
}
