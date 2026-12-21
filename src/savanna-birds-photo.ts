import * as THREE from 'three';
import { disposeMaterials, disposeSource } from './dispose';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { placeLeg } from './highland-models';
import type { LegRig } from './highland-models';
import type { BustardRig } from './steppe-photo';

/**
 * Skinned savanna birds and the Nile crocodile. All are static CC0 meshes (see ASSET_CREDITS.md, `public/assets/savanna/<slug>.glb`) that
 * we skin ourselves at load time, the way `steppe-photo.ts` skins the great bustard: bones are placed on the mesh and every vertex is
 * weighted to its nearest bones. A bird rig is a `BustardRig` (body, neck, head, tail, two legs with hip/knee/foot) plus the whole neck
 * chain, so `SteppeLife.poseBustard`-style code drives it unchanged.
 * Source space: +z forward, +y up; the numbers in the specs are measured on the raw meshes (about 1.9 units on the largest axis, centred).
 */
export type SavannaBird = 'ostrich' | 'ostrich-hen' | 'ostrich-chick' | 'secretary-bird' | 'guinea-fowl' | 'flamingo' | 'shoebill' | 'vulture';
export const savannaBirdKinds: readonly SavannaBird[] = ['ostrich', 'ostrich-hen', 'ostrich-chick', 'secretary-bird', 'guinea-fowl', 'flamingo', 'shoebill', 'vulture'];

/** A bird rig. `neck` is the first neck bone (what `poseBustard` pitches); `neckChain` lists all of them, base to head. */
export interface SavannaBirdRig extends BustardRig {
  neckChain: THREE.Bone[];
  /** Pitch the whole neck as one smooth curve: `pitch` (radians, + = down/forward) is shared out along the chain. Call after setting `neck.rotation.x`. */
  curveNeck: (pitch?: number) => void;
  /** Flamingo only: left and right wing pivots (hidden until it flies); rotate `rotation.z` (mirrored per side) to flap. */
  wings?: THREE.Group[];
}

/** Crocodile jaw angle (`jaw.rotation.x`, radians) that closes the mouth the scan shows open. `jaw.rotation.x = 0` is the scan's open pose. */
export const crocodileJawClosed = -0.062;

const smooth01 = (x: number, a: number, b: number): number => { const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------------------------------------------------------------------------
// Mesh surgery (all on plain geometries, no GPU)

interface Raw { position: Float32Array; normal: Float32Array; uv: Float32Array; index: Uint32Array }

function readRaw(geometry: THREE.BufferGeometry): Raw {
  const position = geometry.getAttribute('position'), normal = geometry.getAttribute('normal'), uv = geometry.getAttribute('uv'), count = position.count;
  const raw: Raw = { position: new Float32Array(count * 3), normal: new Float32Array(count * 3), uv: new Float32Array(count * 2), index: new Uint32Array(0) };
  for (let i = 0; i < count; i++) {
    raw.position[i * 3] = position.getX(i); raw.position[i * 3 + 1] = position.getY(i); raw.position[i * 3 + 2] = position.getZ(i);
    if (normal) { raw.normal[i * 3] = normal.getX(i); raw.normal[i * 3 + 1] = normal.getY(i); raw.normal[i * 3 + 2] = normal.getZ(i); }
    if (uv) { raw.uv[i * 2] = uv.getX(i); raw.uv[i * 2 + 1] = uv.getY(i); }
  }
  const index = geometry.getIndex();
  if (index) { raw.index = new Uint32Array(index.count); for (let i = 0; i < index.count; i++) raw.index[i] = index.getX(i); }
  else { raw.index = new Uint32Array(count); for (let i = 0; i < count; i++) raw.index[i] = i; }
  return raw;
}
function writeRaw(raw: Raw): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(raw.position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(raw.normal, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(raw.uv, 2));
  geometry.setIndex(new THREE.BufferAttribute(raw.index, 1));
  return geometry;
}

/** Connected pieces of the triangles whose centroid is below `cut`: root vertex key per piece with its mean x and lowest y. */
function lowPieces(raw: Raw, cut: number): { triangles: number[]; roots: Int32Array; pieces: Map<number, { x: number; n: number; minY: number }> } {
  const count = raw.position.length / 3, key = new Map<string, number>(), id = new Int32Array(count);
  const parent: number[] = [];
  const find = (a: number): number => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
  for (let i = 0; i < count; i++) {
    const k = `${Math.round(raw.position[i * 3] * 4000)},${Math.round(raw.position[i * 3 + 1] * 4000)},${Math.round(raw.position[i * 3 + 2] * 4000)}`;
    let v = key.get(k); if (v === undefined) { v = parent.length; parent.push(v); key.set(k, v); }
    id[i] = v;
  }
  const triangles: number[] = [];
  for (let t = 0; t < raw.index.length; t += 3) {
    const a = raw.index[t], b = raw.index[t + 1], c = raw.index[t + 2];
    if ((raw.position[a * 3 + 1] + raw.position[b * 3 + 1] + raw.position[c * 3 + 1]) / 3 >= cut) continue;
    triangles.push(t);
    const ra = find(id[a]); parent[find(id[b])] = ra; parent[find(id[c])] = ra;
  }
  const roots = new Int32Array(count).fill(-1), pieces = new Map<number, { x: number; n: number; minY: number }>();
  for (const t of triangles) for (let s = 0; s < 3; s++) {
    const v = raw.index[t + s], r = find(id[v]); roots[v] = r;
    const piece = pieces.get(r) ?? { x: 0, n: 0, minY: Infinity }; piece.x += raw.position[v * 3]; piece.n++; piece.minY = Math.min(piece.minY, raw.position[v * 3 + 1]); pieces.set(r, piece);
  }
  return { triangles, roots, pieces };
}

/**
 * The scan is caught mid-step (secretary bird) or on one leg (flamingo): drop the lifted leg below `cut` and put a mirror image of the
 * planted one in its place so both legs stand straight. `raised` is the side (+1 / -1 in x) of the lifted leg; `copyCut` is where the planted
 * leg is copied from (a little higher than `cut` so the copy overlaps the feathers). A piece counts as a leg when it reaches `depth` below the cut.
 */
export function replaceRaisedLeg(geometry: THREE.BufferGeometry, options: { cut: number; copyCut: number; raised: 1 | -1; depth: number }): THREE.BufferGeometry {
  const raw = readRaw(geometry), { cut, copyCut, raised, depth } = options;
  const lifted = lowPieces(raw, cut), drop = new Set<number>();
  const liftedRoots = new Set<number>();
  for (const [root, piece] of lifted.pieces) if (piece.minY < cut - depth && Math.sign(piece.x / piece.n) === raised) liftedRoots.add(root);
  for (const t of lifted.triangles) if (liftedRoots.has(lifted.roots[raw.index[t]])) drop.add(t);
  const planted = lowPieces(raw, copyCut), plantedRoots = new Set<number>();
  for (const [root, piece] of planted.pieces) if (piece.minY < copyCut - depth && Math.sign(piece.x / piece.n) === -raised) plantedRoots.add(root);
  const copyTriangles = planted.triangles.filter(t => plantedRoots.has(planted.roots[raw.index[t]]));
  if (!liftedRoots.size || !copyTriangles.length) return geometry;

  const count = raw.position.length / 3, map = new Map<number, number>(), add: number[] = [];
  for (const t of copyTriangles) for (let s = 0; s < 3; s++) { const v = raw.index[t + s]; if (!map.has(v)) { map.set(v, count + add.length); add.push(v); } }
  const total = count + add.length, out: Raw = { position: new Float32Array(total * 3), normal: new Float32Array(total * 3), uv: new Float32Array(total * 2), index: new Uint32Array(0) };
  out.position.set(raw.position); out.normal.set(raw.normal); out.uv.set(raw.uv);
  add.forEach((v, i) => {
    const n = count + i;
    out.position[n * 3] = -raw.position[v * 3]; out.position[n * 3 + 1] = raw.position[v * 3 + 1]; out.position[n * 3 + 2] = raw.position[v * 3 + 2];
    out.normal[n * 3] = -raw.normal[v * 3]; out.normal[n * 3 + 1] = raw.normal[v * 3 + 1]; out.normal[n * 3 + 2] = raw.normal[v * 3 + 2];
    out.uv[n * 2] = raw.uv[v * 2]; out.uv[n * 2 + 1] = raw.uv[v * 2 + 1];
  });
  const index: number[] = [];
  for (let t = 0; t < raw.index.length; t += 3) if (!drop.has(t)) index.push(raw.index[t], raw.index[t + 1], raw.index[t + 2]);
  for (const t of copyTriangles) index.push(map.get(raw.index[t])!, map.get(raw.index[t + 2])!, map.get(raw.index[t + 1])!);
  out.index = Uint32Array.from(index);
  return writeRaw(out);
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Skinning

function segmentDistance(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, scratch: THREE.Vector3): number {
  scratch.copy(b).sub(a);
  const length = scratch.lengthSq(), t = length > 1e-12 ? THREE.MathUtils.clamp(p.clone().sub(a).dot(scratch) / length, 0, 1) : 0;
  return scratch.multiplyScalar(t).add(a).distanceTo(p);
}

/** A bone's influence: full inside `core` of the segment a-b, falling off with `sigma` beyond it. `side` (-1 / +1) keeps a leg off the other half of the body. */
interface Capsule { bone: number; a: THREE.Vector3; b: THREE.Vector3; core: number; sigma: number; side?: number }

/** Computes the 4 strongest weights per vertex; `pinned` returns a bone to own a vertex outright (raw-space test). */
function weigh(position: Float32Array, capsules: Capsule[], fallback: number, pinned?: (x: number, y: number, z: number, index: number) => number | undefined): { index: Uint16Array; weight: Float32Array } {
  const count = position.length / 3, indices = new Uint16Array(count * 4), weights = new Float32Array(count * 4);
  const point = new THREE.Vector3(), scratch = new THREE.Vector3(), scored: { bone: number; weight: number }[] = [];
  for (let i = 0; i < count; i++) {
    point.set(position[i * 3], position[i * 3 + 1], position[i * 3 + 2]);
    const own = pinned?.(point.x, point.y, point.z, i);
    if (own !== undefined) { indices[i * 4] = own; weights[i * 4] = 1; continue; }
    scored.length = 0;
    let nearest = fallback, nearestScore = Infinity;
    for (const capsule of capsules) {
      const distance = segmentDistance(point, capsule.a, capsule.b, scratch), excess = Math.max(0, distance - capsule.core) / capsule.sigma;
      let weight = Math.exp(-excess * excess);
      if (capsule.side) weight *= smooth01(point.x * capsule.side, -0.2 * capsule.sigma, 0.2 * capsule.sigma);
      if (excess < nearestScore) { nearestScore = excess; nearest = capsule.bone; }
      const found = scored.find(entry => entry.bone === capsule.bone);
      if (found) found.weight = Math.max(found.weight, weight); else scored.push({ bone: capsule.bone, weight });
    }
    scored.sort((p, q) => q.weight - p.weight);
    const top = scored.slice(0, 4); let total = 0; for (const entry of top) total += entry.weight;
    if (total < 1e-4) { indices[i * 4] = nearest; weights[i * 4] = 1; continue; }
    top.forEach((entry, slot) => { indices[i * 4 + slot] = entry.bone; weights[i * 4 + slot] = entry.weight / total; });
  }
  return { index: indices, weight: weights };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Birds

type P2 = readonly [number, number];
interface BirdSpec {
  slug: string;
  /** Raw-space y of the soles and of the top of the head; the mesh is scaled so that span is the bird's real height. */
  floor: number; top: number;
  /** Raw z of the leg column: the model's origin is moved here. */
  zc: number;
  /** Raw y of the body pivot (pitched for running and pecking). */
  pivotY: number;
  /** Raw [z, y] joints of the neck, base first; the last is where the head turns. */
  neck: P2[];
  headTip: P2; headRadius: number;
  tail: { base: P2; tip: P2; core: number; sigma: number };
  spine: { from: P2; to: P2; core: number; sigma: number };
  /** Raw leg: x offset of each leg, its z, hip and knee (the visible heel joint) heights and where the toes end. */
  leg: { x: number; z: number; hipY: number; kneeY: number; toeZ: number; core: number; sigma: number };
  neckCore: number; neckSigma: number;
  /** Vertices that belong to the head outright. */
  headTest: (y: number, z: number) => boolean;
  prepare?: (geometry: THREE.BufferGeometry) => THREE.BufferGeometry;
}

/** Bends a region about `pivot` (raw [z, y]) by up to `angle`, radians, increasing smoothly with `weight` (0..1 per vertex). */
function bendRegion(geometry: THREE.BufferGeometry, pivot: P2, angle: number, weight: (x: number, y: number, z: number) => number): void {
  const position = geometry.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i), w = weight(x, y, z);
    if (w <= 0) continue;
    const a = angle * w, c = Math.cos(a), s = Math.sin(a), dz = z - pivot[0], dy = y - pivot[1];
    position.setXYZ(i, x, pivot[1] + dy * c + dz * s, pivot[0] + dz * c - dy * s);
  }
  position.needsUpdate = true;
}

const specs: Record<'ostrich' | 'secretary-bird' | 'guinea-fowl' | 'flamingo' | 'shoebill' | 'vulture', BirdSpec> = {
  ostrich: {
    slug: 'ostrich', floor: -0.946, top: 0.952, zc: -0.04, pivotY: 0.05,
    neck: [[0.52, 0.27], [0.44, 0.5], [0.43, 0.68], [0.47, 0.8]],
    headTip: [0.75, 0.81], headRadius: 0.09,
    tail: { base: [-0.35, 0.12], tip: [-0.78, -0.15], core: 0.05, sigma: 0.14 },
    spine: { from: [-0.4, 0.05], to: [0.4, 0.0], core: 0.3, sigma: 0.1 },
    leg: { x: 0.135, z: -0.04, hipY: -0.12, kneeY: -0.42, toeZ: 0.24, core: 0.05, sigma: 0.05 },
    neckCore: 0.03, neckSigma: 0.05,
    headTest: (y, z) => y > 0.78 && z > 0.45,
  },
  'secretary-bird': {
    slug: 'secretary-bird', floor: -0.941, top: 0.952, zc: 0.01, pivotY: 0.15,
    neck: [[0.42, 0.42], [0.46, 0.58], [0.47, 0.7], [0.47, 0.78]],
    headTip: [0.67, 0.76], headRadius: 0.12,
    tail: { base: [-0.45, 0.12], tip: [-0.82, -0.3], core: 0.04, sigma: 0.12 },
    spine: { from: [-0.45, 0.15], to: [0.4, 0.2], core: 0.2, sigma: 0.1 },
    leg: { x: 0.13, z: 0.01, hipY: 0.0, kneeY: -0.38, toeZ: 0.23, core: 0.04, sigma: 0.05 },
    neckCore: 0.06, neckSigma: 0.06,
    // The crest of black quills streams behind the head.
    headTest: (y, z) => (y > 0.7 && z > 0.3) || (y > 0.52 && z < 0.36 && z > -0.3),
    prepare: g => replaceRaisedLeg(g, { cut: -0.385, copyCut: -0.34, raised: 1, depth: 0.25 }),
  },
  'guinea-fowl': {
    slug: 'guinea-fowl', floor: -0.944, top: 0.946, zc: -0.02, pivotY: -0.05,
    neck: [[0.6, 0.27], [0.6, 0.42], [0.6, 0.55]],
    headTip: [0.92, 0.67], headRadius: 0.14,
    tail: { base: [-0.6, -0.1], tip: [-0.95, -0.5], core: 0.1, sigma: 0.12 },
    spine: { from: [-0.5, -0.15], to: [0.4, -0.05], core: 0.42, sigma: 0.1 },
    leg: { x: 0.12, z: -0.02, hipY: -0.45, kneeY: -0.77, toeZ: 0.3, core: 0.04, sigma: 0.04 },
    neckCore: 0.06, neckSigma: 0.06,
    headTest: (y, z) => y > 0.5 && z > 0.45,
  },
  flamingo: {
    slug: 'pink-flamingo', floor: -0.947, top: 0.951, zc: -0.085, pivotY: 0.08,
    neck: [[0.42, 0.25], [0.38, 0.48], [0.28, 0.7], [0.27, 0.86]],
    headTip: [0.49, 0.64], headRadius: 0.07,
    tail: { base: [-0.4, 0.05], tip: [-0.58, -0.1], core: 0.03, sigma: 0.1 },
    spine: { from: [-0.35, 0.1], to: [0.3, 0.15], core: 0.2, sigma: 0.08 },
    leg: { x: 0.073, z: -0.085, hipY: -0.08, kneeY: -0.43, toeZ: 0.12, core: 0.025, sigma: 0.03 },
    neckCore: 0.03, neckSigma: 0.04,
    headTest: (y, z) => y > 0.6 && z > 0.33,
    prepare: g => replaceRaisedLeg(g, { cut: -0.15, copyCut: -0.1, raised: -1, depth: 0.25 }),
  },
  shoebill: {
    slug: 'shoebill-stork', floor: -0.957, top: 0.942, zc: -0.035, pivotY: 0.12,
    neck: [[0.38, 0.28], [0.38, 0.45], [0.37, 0.6], [0.4, 0.72]],
    headTip: [0.66, 0.48], headRadius: 0.16,
    tail: { base: [-0.5, -0.05], tip: [-0.85, -0.3], core: 0.05, sigma: 0.12 },
    spine: { from: [-0.45, 0.0], to: [0.35, 0.15], core: 0.25, sigma: 0.1 },
    leg: { x: 0.115, z: -0.035, hipY: -0.05, kneeY: -0.4, toeZ: 0.27, core: 0.04, sigma: 0.045 },
    neckCore: 0.1, neckSigma: 0.07,
    headTest: (y, z) => y > 0.62 || (z > 0.5 && y > 0.4),
  },
  vulture: {
    slug: 'griffon-vulture', floor: -0.7, top: 0.928, zc: -0.08, pivotY: -0.05,
    neck: [[0.52, 0.55], [0.66, 0.52], [0.76, 0.48]],
    headTip: [0.94, 0.25], headRadius: 0.12,
    tail: { base: [-0.5, -0.45], tip: [-0.95, -0.6], core: 0.05, sigma: 0.1 },
    spine: { from: [-0.5, -0.3], to: [0.4, 0.45], core: 0.3, sigma: 0.1 },
    leg: { x: 0.15, z: -0.08, hipY: -0.2, kneeY: -0.5, toeZ: 0.25, core: 0.05, sigma: 0.05 },
    neckCore: 0.08, neckSigma: 0.07,
    headTest: (y, z) => z > 0.72 && y < 0.62 && y > 0.18,
  },
};
type SpecKey = keyof typeof specs;

interface KindSetup { spec: SpecKey; height: number; hen?: boolean; chick?: boolean; label: string }
const kinds: Record<SavannaBird, KindSetup> = {
  ostrich: { spec: 'ostrich', height: 2.3, label: 'Ostrich' },
  'ostrich-hen': { spec: 'ostrich', height: 2.0, hen: true, label: 'Ostrich hen' },
  'ostrich-chick': { spec: 'ostrich', height: 0.45, chick: true, label: 'Ostrich chick' },
  'secretary-bird': { spec: 'secretary-bird', height: 1.3, label: 'Secretary bird' },
  'guinea-fowl': { spec: 'guinea-fowl', height: 0.5, label: 'Helmeted guinea fowl' },
  flamingo: { spec: 'flamingo', height: 1.3, label: 'Flamingo' },
  shoebill: { spec: 'shoebill', height: 1.4, label: 'Shoebill' },
  vulture: { spec: 'vulture', height: 1.0, label: 'Griffon vulture' },
};

const metresPerUnit = (spec: BirdSpec, height: number): number => height / (spec.top - spec.floor);
/** Standing height of the head top and the hip joint above the ground, metres. */
export const savannaBirdInfo: Record<SavannaBird, { height: number; /** hip joint to ground, metres */ legLength: number }> = Object.fromEntries(
  savannaBirdKinds.map(kind => { const s = specs[kinds[kind].spec], k = metresPerUnit(s, kinds[kind].height); return [kind, { height: kinds[kind].height, legLength: (s.leg.hipY - s.floor) * k }]; })) as Record<SavannaBird, { height: number; legLength: number }>;

/**
 * Gait for `poseBustard`-style code (`phase += dt * speed * duty / stride`; foot target z = origin.z +- stride / 2, lifted by `lift * sin`).
 * `stride` is how far the foot travels backwards relative to the body during stance, in metres. The body stands `sag` (5 %) of a leg length
 * lower than the straight-leg stand so the knees have slack; with these strides the stance foot hovers at most 2.5 % of a leg length above the
 * ground when walking and 13.5 % at the extremes of a run (when the bird is largely airborne anyway). Verified in `savanna-birds-photo.test.ts`.
 */
export interface BirdGait { stride: number; duty: number; lift: number }
export const savannaBirdGait: Record<SavannaBird, { walk: BirdGait; run: BirdGait }> = Object.fromEntries(savannaBirdKinds.map(kind => {
  const leg = savannaBirdInfo[kind].legLength, ostrich = kind.startsWith('ostrich');
  return [kind, { walk: { stride: 0.7 * leg, duty: 0.62, lift: 0.12 * leg }, run: { stride: 1.3 * leg, duty: ostrich ? 0.35 : 0.4, lift: 0.35 * leg } }];
})) as Record<SavannaBird, { walk: BirdGait; run: BirdGait }>;

interface Source { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial }
const sources: Partial<Record<SpecKey | 'crocodile', Source>> = {};
const materials: Partial<Record<SavannaBird, THREE.MeshStandardMaterial>> = {};
const skinned = new Map<string, THREE.BufferGeometry>();

/** Recolours the ostrich's black-and-white plumage to a hen's grey-brown (or a chick's buff down), keeping the pink skin. */
function recolour(source: Source, kind: 'hen' | 'chick'): THREE.MeshStandardMaterial {
  const material = source.material.clone(), map = source.material.map, image = map?.image as CanvasImageSource & { width: number; height: number } | undefined;
  if (!map || !image || typeof document === 'undefined') { material.color.set(kind === 'hen' ? '#9a8c7c' : '#b89c78'); return material; }
  const canvas = document.createElement('canvas'); canvas.width = image.width; canvas.height = image.height;
  const context = canvas.getContext('2d')!; context.drawImage(image, 0, 0);
  const data = context.getImageData(0, 0, canvas.width, canvas.height), pixels = data.data;
  const dark = kind === 'hen' ? [92, 82, 70] : [96, 76, 52], light = kind === 'hen' ? [196, 186, 170] : [206, 184, 146];
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2], max = Math.max(r, g, b), min = Math.min(r, g, b);
    const skin = r - g > 18 && (max - min) / Math.max(1, max) > 0.12;   // pink neck and legs stay
    const l = (0.3 * r + 0.59 * g + 0.11 * b) / 255, t = THREE.MathUtils.clamp(0.1 + (l - 0.04) * 1.05, 0, 1);
    for (let c = 0; c < 3; c++) {
      const feather = dark[c] + (light[c] - dark[c]) * t, base = pixels[i + c];
      pixels[i + c] = skin ? (kind === 'chick' ? base * 0.8 + feather * 0.2 : base) : feather;
    }
  }
  context.putImageData(data, 0, 0);
  const texture = new THREE.CanvasTexture(canvas); texture.flipY = map.flipY; texture.colorSpace = map.colorSpace; texture.wrapS = map.wrapS; texture.wrapT = map.wrapT; texture.anisotropy = map.anisotropy;
  material.map = texture; material.needsUpdate = true;
  return material;
}

async function loadMesh(loader: GLTFLoader, slug: string): Promise<Source | undefined> {
  try {
    const gltf = await loader.loadAsync(`/assets/savanna/${slug}.glb`);
    let mesh: THREE.Mesh | undefined;
    gltf.scene.traverse(object => { if ((object as THREE.Mesh).isMesh && !mesh) mesh = object as THREE.Mesh; });
    if (!mesh) return undefined;
    const material = (mesh.material as THREE.MeshStandardMaterial).clone();
    material.roughness = Math.max(0.85, material.roughness); material.metalness = 0;
    return { geometry: mesh.geometry.clone(), material };
  } catch { return undefined; }
}

export async function loadSavannaBirdModels(loader: GLTFLoader): Promise<void> {
  const keys = Object.keys(specs) as SpecKey[];
  await Promise.all([
    ...keys.map(async key => {
      const source = await loadMesh(loader, specs[key].slug);
      if (!source) return;
      const prepare = specs[key].prepare;
      sources[key] = prepare ? { geometry: prepare(source.geometry), material: source.material } : source;
    }),
    loadMesh(loader, 'crocodile').then(source => { if (source) sources.crocodile = { geometry: prepareCrocodile(source.geometry), material: source.material }; }),
  ]);
  const ostrich = sources.ostrich;
  if (ostrich) { materials['ostrich-hen'] = recolour(ostrich, 'hen'); materials['ostrich-chick'] = recolour(ostrich, 'chick'); }
  skinned.clear();
}
/** Test hook: use `geometry` (raw space, any shape) in place of every scan, so rigs can be built without a GPU or the .glb files. */
export function installSavannaMeshes(geometry: THREE.BufferGeometry): void {
  const material = new THREE.MeshStandardMaterial();
  for (const key of Object.keys(specs) as SpecKey[]) sources[key] = { geometry: geometry.clone(), material };
  sources.crocodile = { geometry: geometry.clone(), material };
  skinned.clear();
}
/** Drops every loaded scan and the geometry skinned from it; `loadSavannaBirdModels` brings them back. */
export function unloadSavannaBirdModels(): void {
  for (const key of Object.keys(sources) as (SpecKey | 'crocodile')[]) { disposeSource(sources[key]); delete sources[key]; }
  for (const geometry of skinned.values()) geometry.dispose();
  skinned.clear();
  for (const key of Object.keys(materials)) { disposeMaterials(materials[key as keyof typeof materials] as THREE.Material); delete materials[key as keyof typeof materials]; }
}
export const savannaBirdsReady = (): boolean => (Object.keys(specs) as SpecKey[]).every(key => !!sources[key]) && !!sources.crocodile;

/** Skin weights for one kind in metres, ground at y = 0, origin on the leg column. Shared by every instance of the kind. */
function skinGeometry(kind: SavannaBird, source: Source, spec: BirdSpec, k: number, bones: THREE.Bone[], capsules: Capsule[], head: number, body: number): THREE.BufferGeometry {
  const cached = skinned.get(kind); if (cached) return cached;
  const base = source.geometry, raw = readRaw(base), count = raw.position.length / 3;
  if (spec.slug === 'griffon-vulture') liftVulture(raw);
  const metres = new Float32Array(raw.position.length), normals = raw.normal;
  for (let i = 0; i < count; i++) { metres[i * 3] = raw.position[i * 3] * k; metres[i * 3 + 1] = (raw.position[i * 3 + 1] - spec.floor) * k; metres[i * 3 + 2] = (raw.position[i * 3 + 2] - spec.zc) * k; }
  const { index, weight } = weigh(metres, capsules, body, (x, y, z) => spec.headTest(y / k + spec.floor, z / k + spec.zc) ? head : undefined);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(metres, 3)); geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3)); geometry.setAttribute('uv', new THREE.BufferAttribute(raw.uv, 2));
  geometry.setIndex(new THREE.BufferAttribute(raw.index, 1));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(index, 4)); geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4));
  geometry.computeBoundingSphere(); geometry.computeBoundingBox();
  void bones;
  skinned.set(kind, geometry);
  return geometry;
}

/** The vulture scan hangs its head at the breast and trails its tail below the feet; this tips the head and neck up and lifts the tail so the bird can walk and look about. Raw space. */
function liftVulture(raw: Raw): void {
  const head: P2 = [0.52, 0.55];
  for (let i = 0; i < raw.position.length / 3; i++) {
    const y = raw.position[i * 3 + 1], z = raw.position[i * 3 + 2];
    const w = smooth01(z, 0.46, 0.72) * smooth01(y, 0.08, 0.22) * (1 - smooth01(y, 0.64, 0.78));
    if (w > 0) {
      const a = 0.7 * w, c = Math.cos(a), s = Math.sin(a), dz = z - head[0], dy = y - head[1];
      raw.position[i * 3 + 1] = head[1] + dy * c + dz * s; raw.position[i * 3 + 2] = head[0] + dz * c - dy * s;
    }
    // The long tail would trail through the ground: flatten it above the soles.
    if (y < -0.5 && z < -0.3) { const t = 1 - smooth01(z, -0.45, -0.3); raw.position[i * 3 + 1] = y + (-0.5 + (y + 0.5) * 0.32 - y) * t; }
  }
}

/** Fraction of the leg length by which the body sinks below the straight-leg stand, so the knees can flex when the stride is long. */
const sag = 0.05;

export function createSavannaBird(kind: SavannaBird): SavannaBirdRig | undefined {
  const setup = kinds[kind], spec = specs[setup.spec], source = sources[setup.spec];
  if (!source) return undefined;
  const k = metresPerUnit(spec, setup.height);
  const v = (z: number, y: number, x = 0) => new THREE.Vector3(x * k, (y - spec.floor) * k, (z - spec.zc) * k);
  const pivot = v(spec.zc, spec.pivotY);
  const root = new THREE.Group(), body = new THREE.Bone(), tail = new THREE.Bone(), head = new THREE.Bone();
  body.position.copy(pivot); root.add(body);
  const bones: THREE.Bone[] = [body];
  // Neck chain: every joint is placed relative to the one before.
  const neckChain: THREE.Bone[] = []; let parent: THREE.Bone = body, parentAt = pivot.clone();
  for (const joint of spec.neck.slice(0, -1)) {
    const bone = new THREE.Bone(), at = v(joint[0], joint[1]); bone.position.copy(at).sub(parentAt); parent.add(bone); parent = bone; parentAt = at; neckChain.push(bone); bones.push(bone);
  }
  const headAt = v(spec.neck[spec.neck.length - 1][0], spec.neck[spec.neck.length - 1][1]);
  head.position.copy(headAt).sub(parentAt); parent.add(head); bones.push(head);
  const tailAt = v(spec.tail.base[0], spec.tail.base[1]); tail.position.copy(tailAt).sub(pivot); body.add(tail); bones.push(tail);

  const capsules: Capsule[] = [
    { bone: 0, a: v(spec.spine.from[0], spec.spine.from[1]), b: v(spec.spine.to[0], spec.spine.to[1]), core: spec.spine.core * k, sigma: spec.spine.sigma * k },
    { bone: bones.indexOf(tail), a: tailAt, b: v(spec.tail.tip[0], spec.tail.tip[1]), core: spec.tail.core * k, sigma: spec.tail.sigma * k },
    { bone: bones.indexOf(head), a: headAt, b: v(spec.headTip[0], spec.headTip[1]), core: spec.headRadius * k, sigma: 0.05 * k },
  ];
  spec.neck.slice(0, -1).forEach((joint, i) => {
    const next = spec.neck[i + 1];
    capsules.push({ bone: bones.indexOf(neckChain[i]), a: v(joint[0], joint[1]), b: v(next[0], next[1]), core: spec.neckCore * k, sigma: spec.neckSigma * k });
  });

  const legs: LegRig[] = [];
  const leg = spec.leg, upper = (leg.hipY - leg.kneeY) * k, lower = (leg.kneeY - spec.floor) * k;
  for (const side of [-1, 1]) {
    const hip = new THREE.Bone(), lowerBone = new THREE.Bone(), foot = new THREE.Bone();
    hip.position.set(side * leg.x * k, (leg.hipY - spec.pivotY) * k, 0); body.add(hip);
    lowerBone.position.y = -upper; hip.add(lowerBone);
    foot.position.y = -lower; lowerBone.add(foot);
    bones.push(hip, lowerBone, foot);
    const x = side * leg.x;
    capsules.push({ bone: bones.indexOf(hip), a: v(leg.z, leg.hipY, x), b: v(leg.z, leg.kneeY, x), core: leg.core * k, sigma: leg.sigma * k, side });
    capsules.push({ bone: bones.indexOf(lowerBone), a: v(leg.z, leg.kneeY, x), b: v(leg.z, spec.floor + 0.09, x), core: leg.core * k, sigma: leg.sigma * k, side });
    capsules.push({ bone: bones.indexOf(foot), a: v(leg.z, spec.floor + 0.05, x), b: v(leg.toeZ, spec.floor + 0.01, x), core: 0.02 * k, sigma: leg.sigma * 1.3 * k, side });
    legs.push({ hip, lower: lowerBone, foot, a: upper, b: lower + 0.002, front: false, bend: -1, origin: hip.position.clone() });
  }
  root.updateMatrixWorld(true);
  const geometry = skinGeometry(kind, source, spec, k, bones, capsules, bones.indexOf(head), 0);
  const material = materials[kind] ?? source.material;
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
  root.add(mesh); mesh.bind(new THREE.Skeleton(bones));
  root.name = setup.label;
  const hipHeight = (leg.hipY - spec.floor) * k, stand = (spec.pivotY - spec.floor) * k - sag * hipHeight;
  body.position.y = stand;
  for (const l of legs) placeLeg(l, l.origin.z, -stand, 0);
  const rig: SavannaBirdRig = {
    root, body, neck: neckChain[0], head, tail, legs, stand, headRest: headAt.clone().sub(pivot), neckChain,
    curveNeck: (pitch = rig.neck.rotation.x) => { neckChain.forEach((bone, i) => { bone.rotation.x = pitch * (i === 0 ? 1 : 0.7); }); },
  };
  if (kind === 'flamingo') rig.wings = addFlamingoWings(body, k);
  if (kind === 'shoebill') rig.wings = addShoebillWings(body, [0.14, 0.16, 0.02]);
  return rig;
}

/** Two folded-away wings for a flying flamingo: pink coverts shading to black flight feathers, each a thin blade out from the shoulder. */
function addFlamingoWings(body: THREE.Bone, k: number, look: { semi: number; chord: number; inner: string; outer: string; shoulder: [number, number, number] } = { semi: 0.42, chord: 0.16, inner: '#e88c9c', outer: '#2a2326', shoulder: [0.1, 0.1, 0.02] }): THREE.Group[] {
  const geometry = new THREE.SphereGeometry(1, 14, 8).scale(look.semi, 0.014, look.chord);
  const position = geometry.getAttribute('position'), colours = new Float32Array(position.count * 3), pink = new THREE.Color(look.inner), black = new THREE.Color(look.outer), mix = new THREE.Color();
  for (let i = 0; i < position.count; i++) { const reach = THREE.MathUtils.clamp((Math.abs(position.getX(i)) - look.semi * 0.25) / (look.semi * 0.75), 0, 1), trail = THREE.MathUtils.clamp(-position.getZ(i) / look.chord, 0, 1); mix.copy(pink).lerp(black, Math.max(smooth01(reach, 0.45, 1), trail * 0.8)); colours[i * 3] = mix.r; colours[i * 3 + 1] = mix.g; colours[i * 3 + 2] = mix.b; }
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  void k;
  return [-1, 1].map(side => {
    const pivot = new THREE.Group(), blade = new THREE.Mesh(geometry, material);
    blade.position.x = side * look.semi; blade.castShadow = true; pivot.add(blade); pivot.position.set(side * look.shoulder[0], look.shoulder[1], look.shoulder[2]); pivot.visible = false; body.add(pivot);
    return pivot;
  });
}


/** One flight feather: a quill along +x with a vane that is broader behind (-z) than in front, a rounded tip, a little droop and a darker tip. */
function featherGeometry(length: number, width: number, base: THREE.Color, tip: THREE.Color): THREE.BufferGeometry {
  const nu = 7, nv = 2, positions: number[] = [], colours: number[] = [], index: number[] = [], mix = new THREE.Color();
  for (let i = 0; i <= nu; i++) {
    const u = i / nu, round = u < 0.72 ? 1 : Math.sqrt(Math.max(0, 1 - ((u - 0.72) / 0.28) ** 2)) * 0.92 + 0.08, root = 0.45 + 0.55 * smooth01(u, 0, 0.2), half = width * round * root;
    for (let j = 0; j <= nv; j++) {
      const v = j / nv, z = half * (0.2 - v * 1.0);
      positions.push(u * length, -0.07 * length * u * u + (j === 1 ? 0.004 : 0), z);
      mix.copy(base).lerp(tip, smooth01(u, 0.55, 1) * 0.8).multiplyScalar(j === 1 ? 0.9 : 1); colours.push(mix.r, mix.g, mix.b);
    }
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + 1, c = a + nv + 1, d = c + 1; index.push(a, b, c, b, d, c); }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3)); geometry.setIndex(index); geometry.computeVertexNormals();
  return geometry;
}

/**
 * Two real wings for a flying shoebill: an arm (shoulder, elbow, wrist, each its own joint) carrying rows of coverts, 14 secondaries along the forearm and ten separated, fanned primaries
 * at the wrist, whose tips splay like fingers. Each wing pivot carries `userData.elbow`, `wrist` and `primaries` for the pose to flex.
 */
function addShoebillWings(body: THREE.Bone, shoulder: [number, number, number]): THREE.Group[] {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide });
  let seed = 7; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const feather = (parent: THREE.Object3D, x: number, y: number, angle: number, length: number, width: number, base: string, tip: string): THREE.Mesh => {
    const jitter = 0.92 + rand() * 0.16, mesh = new THREE.Mesh(featherGeometry(length, width, new THREE.Color(base).multiplyScalar(jitter), new THREE.Color(tip).multiplyScalar(jitter)), material);
    mesh.position.set(x, y, 0); mesh.rotation.y = angle; mesh.castShadow = true; mesh.userData.base = angle; parent.add(mesh); return mesh;
  };
  const upper = 0.2, fore = 0.34;
  return [-1, 1].map(side => {
    const pivot = new THREE.Group(), mirror = new THREE.Group(), elbow = new THREE.Group(), wrist = new THREE.Group(), primaries: THREE.Mesh[] = [], secondaries: THREE.Mesh[] = [];
    mirror.scale.x = side; elbow.position.x = upper; wrist.position.x = fore;
    pivot.add(mirror); mirror.add(elbow); elbow.add(wrist);
    // Leading edge: the arm's skin and the small coverts over the bones.
    feather(mirror, 0, -0.002, -0.02, upper + 0.05, 0.12, '#77848f', '#6c7983');
    feather(elbow, 0, -0.002, -0.02, fore + 0.05, 0.12, '#77848f', '#6c7983');
    // Tertials and secondaries: trailing edge from the body out to the wrist, angled slightly outward toward the wrist.
    for (let i = 0; i < 14; i++) {
      const t = i / 13, along = -upper + 0.04 + t * (upper + fore - 0.02), angle = 1.52 - t * 0.3, length = 0.46 - t * 0.04 + (i < 3 ? -0.03 * (3 - i) : 0);
      const holder = along < 0 ? mirror : elbow, x = along < 0 ? upper + along : along;
      secondaries.push(feather(holder, x, -0.006 - i * 0.0004, angle, length, 0.075, '#5c6974', '#323c45'));
    }
    // Two rows of coverts hide the quill bases.
    for (let row = 0; row < 2; row++) for (let i = 0; i < 9; i++) {
      const t = i / 8, along = -upper + 0.05 + t * (upper + fore - 0.05), angle = 1.45 - t * 0.35 + row * 0.05, holder = along < 0 ? mirror : elbow, x = along < 0 ? upper + along : along;
      feather(holder, x, 0.002 + row * 0.003, angle, 0.24 - row * 0.07, 0.07, row ? '#8794a0' : '#7a8893', row ? '#7a8893' : '#5c6974');
    }
    // Ten primaries fan out from the wrist, the longest in the middle; the outer ones point almost straight on.
    for (let i = 0; i < 10; i++) {
      const t = i / 9, angle = -0.06 + t * 0.95, length = 0.5 + 0.2 * Math.sin(Math.min(1, t * 1.25 + 0.15) * Math.PI * 0.8) + (i === 0 ? -0.04 : 0);
      primaries.push(feather(wrist, 0.01, -0.004 - i * 0.0005, angle, length, 0.058, '#2f3a43', '#161c21'));
    }
    // Primary coverts over their bases.
    for (let i = 0; i < 8; i++) { const t = i / 7; feather(wrist, 0.0, 0.004, -0.02 + t * 0.9, 0.22, 0.05, '#6a7782', '#4a5762'); }
    pivot.position.set(side * shoulder[0], shoulder[1], shoulder[2]); pivot.visible = false; body.add(pivot);
    pivot.userData = { elbow, wrist, primaries, secondaries };
    return pivot;
  });
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Crocodile

export interface CrocodileRig {
  root: THREE.Group;
  body: THREE.Bone | THREE.Object3D;
  /** Spine bones, head first: yaw them (rotation.y) in a travelling wave to swim or sway the body. */
  spine: THREE.Object3D[];
  jaw: THREE.Object3D;
  /** Front left, front right, hind left, hind right: swing about x. */
  legs: THREE.Object3D[];
  length: number;
  /** y of the eyes above the belly line when floating. */
  eyeHeight: number;
}

/** Raw-space measurements of the crocodile scan (y before the squash). */
const crocFloor = -0.307, crocSquash = 0.68;
/** Lower jaw hinge: far behind the mouth so that a small turn lifts the whole jaw almost evenly (the scan's mouth is open by a near-parallel gap of about 0.14). */
const crocHinge: P2 = [-0.6, 0.0];
/** Front limbs: shoulder and foot; hind limbs: hip and foot (raw x, y, z; mirrored in x). */
const crocLegs = [
  { shoulder: [0.27, -0.05, 0.4], foot: [0.55, -0.29, 0.55], parent: 1 },
  { shoulder: [0.27, -0.03, -0.33], foot: [0.45, -0.29, -0.38], parent: 3 },
] as const;

/** Extent of the prepared crocodile in raw z (the tail is straightened, so it is longer than the scan). */
let crocExtent = { min: -0.95, max: 0.955 };

/** Spine joints, head first: raw z. The tail joints follow the prepared tail's length. */
const crocSpine = (): number[] => {
  const tail = crocExtent.min + 0.4;
  return [0.5, 0.2, -0.1, -0.4, -0.4 + tail * 0.42, -0.4 + tail * 0.78];
};

/** Traces the tail's centre line in the xz plane by marching through the vertices, starting at (0, -0.42) heading backwards. */
function traceTail(raw: Raw): THREE.Vector2[] {
  const count = raw.position.length / 3, path = [new THREE.Vector2(0, -0.42)], dir = new THREE.Vector2(0, -1), step = 0.04;
  for (let n = 0; n < 80; n++) {
    const at = path[path.length - 1], ahead = at.clone().addScaledVector(dir, step);
    let sx = 0, sz = 0, c = 0;
    for (let i = 0; i < count; i++) {
      const x = raw.position[i * 3], z = raw.position[i * 3 + 2];
      if (Math.hypot(x - ahead.x, z - ahead.y) < 0.06) { sx += x; sz += z; c++; }
    }
    if (c < 6) break;
    const next = new THREE.Vector2(sx / c, sz / c), move = next.clone().sub(at);
    if (move.dot(dir) < 0.01) break;
    dir.multiplyScalar(0.5).addScaledVector(move.normalize(), 0.5).normalize();
    path.push(at.clone().addScaledVector(dir, step));
  }
  return path;
}

/** The scan's tail is a bent, open tube: unroll it onto the body's axis and pinch its end shut. Raw space. */
function prepareCrocodile(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const raw = readRaw(geometry), count = raw.position.length / 3;
  // The lower canines would pierce the upper jaw's side when the mouth closes: shorten the lower teeth.
  for (let i = 0; i < count; i++) {
    const y = raw.position[i * 3 + 1], z = raw.position[i * 3 + 2];
    if (z > 0.6 && y > 0.03 && y < 0.125) raw.position[i * 3 + 1] = 0.03 + (y - 0.03) * 0.55;
  }
  const path = traceTail(raw), lengths = [0]; for (let i = 1; i < path.length; i++) lengths.push(lengths[i - 1] + path[i].distanceTo(path[i - 1]));
  const out = Float32Array.from(raw.position);
  const start = path[0], total = lengths[lengths.length - 1], tipDir = path[path.length - 1].clone().sub(path[path.length - 2]).normalize();
  let zMin = Infinity;
  const slice = new Map<number, { y: number; n: number }>();
  for (let i = 0; i < count; i++) {
    const x = raw.position[i * 3], z = raw.position[i * 3 + 2];
    if (z > -0.4) continue;
    // Nearest segment of the centre line.
    let best = Infinity, arc = 0, lateral = 0;
    for (let j = 0; j < path.length - 1; j++) {
      const a = path[j], b = path[j + 1], d = b.clone().sub(a), len = d.length(); d.divideScalar(len);
      const px = x - a.x, pz = z - a.y, t = THREE.MathUtils.clamp(px * d.x + pz * d.y, j === path.length - 2 ? -1 : 0, j === path.length - 2 ? 1 : len), nx = px - d.x * t, nz = pz - d.y * t;
      const dist = Math.hypot(nx, nz);
      if (dist < best) { best = dist; arc = lengths[j] + t; lateral = nx * -d.y + nz * d.x; }
    }
    const w = (1 - smooth01(Math.abs(lateral), 0.1, 0.2)) * smooth01(-z, 0.4, 0.46);
    if (w <= 0) continue;
    const nx = lateral, nz = start.y - arc;
    out[i * 3] = x + (nx - x) * w; out[i * 3 + 2] = z + (nz - z) * w;
    zMin = Math.min(zMin, out[i * 3 + 2]);
    if (w > 0.99) { const key = Math.round(out[i * 3 + 2] / 0.02), entry = slice.get(key) ?? { y: 0, n: 0 }; entry.y += raw.position[i * 3 + 1]; entry.n++; slice.set(key, entry); }
  }
  void total; void tipDir;
  raw.position = out;
  // Pinch the open end shut.
  const tipStart = zMin + 0.2;
  for (let i = 0; i < count; i++) {
    const z = raw.position[i * 3 + 2]; if (z > tipStart) continue;
    const entry = slice.get(Math.round(z / 0.02)) ?? slice.get(Math.round(z / 0.02) + 1) ?? slice.get(Math.round(z / 0.02) - 1), cy = entry ? entry.y / entry.n : 0.06;
    const f = 1 - 0.94 * smooth01(tipStart - z, 0, 0.2);
    raw.position[i * 3] *= f; raw.position[i * 3 + 1] = cy + (raw.position[i * 3 + 1] - cy) * f;
  }
  crocExtent = { min: zMin, max: 0.955 };
  return writeRaw(raw);
}

function crocodileWeights(position: Float32Array, k: number, crocSpineZ: number[]): { index: Uint16Array; weight: Float32Array } {
  // Bone order: 0 body, 1..6 spine, 7 jaw, 8 front-left, 9 front-right, 10 hind-left, 11 hind-right.
  const count = position.length / 3, index = new Uint16Array(count * 4), weight = new Float32Array(count * 4), scratch = new THREE.Vector3(), point = new THREE.Vector3();
  const sq = crocSquash;
  const legBones: { bone: number; a: THREE.Vector3; b: THREE.Vector3; side: number }[] = [];
  crocLegs.forEach((leg, group) => [-1, 1].forEach((side, s) => legBones.push({
    bone: 8 + group * 2 + s, side,
    a: new THREE.Vector3(side * leg.shoulder[0], (leg.shoulder[1] - crocFloor) * sq, leg.shoulder[2]).multiplyScalar(k),
    b: new THREE.Vector3(side * leg.foot[0], (leg.foot[1] - crocFloor) * sq, leg.foot[2]).multiplyScalar(k),
  })));
  for (let i = 0; i < count; i++) {
    const x = position[i * 3] / k, y = position[i * 3 + 1] / (k * sq) + crocFloor, z = position[i * 3 + 2] / k;
    point.set(position[i * 3], position[i * 3 + 1], position[i * 3 + 2]);
    // Spine: linear blend between the two joints either side of the vertex.
    const infl: { bone: number; w: number }[] = [];
    let spineA = 1, spineB = 1, t = 0;
    if (z >= crocSpineZ[0]) { spineA = 1; spineB = 1; }
    else if (z <= crocSpineZ[5]) { spineA = 6; spineB = 6; }
    else for (let j = 0; j < 5; j++) if (z <= crocSpineZ[j] && z >= crocSpineZ[j + 1]) { spineA = j + 1; spineB = j + 2; t = (crocSpineZ[j] - z) / (crocSpineZ[j] - crocSpineZ[j + 1]); break; }
    // Limbs take over near their own axis.
    let legW = 0, legBone = -1;
    for (const leg of legBones) {
      const d = segmentDistance(point, leg.a, leg.b, scratch), ex = Math.max(0, d - 0.08 * k) / (0.08 * k);
      const w = Math.exp(-ex * ex) * smooth01(x * leg.side, 0.1, 0.2);
      if (w > legW) { legW = w; legBone = leg.bone; }
    }
    // Lower jaw.
    const yTop = z >= 0.64 ? 0.12 : 0.12 * smooth01(z, 0.4, 0.64);
    const across = 1 - smooth01(Math.abs(x), 0.22, 0.3);
    const wz = smooth01(z, 0.4, 0.64), wy = z >= 0.64 ? (y < 0.12 ? 1 : 0) : 1 - smooth01(y, yTop - 0.03, yTop + 0.05);
    const jaw = wz * wy * across * (1 - legW);
    const rest = 1 - jaw;
    if (jaw > 0.001) infl.push({ bone: 7, w: jaw });
    if (legW > 0.001) infl.push({ bone: legBone, w: legW * rest });
    const body = rest * (1 - legW);
    infl.push({ bone: spineA, w: body * (1 - t) }); if (spineB !== spineA && t > 0) infl.push({ bone: spineB, w: body * t });
    infl.sort((p, q) => q.w - p.w);
    let total = 0; const top = infl.slice(0, 4); for (const e of top) total += e.w;
    top.forEach((e, slot) => { index[i * 4 + slot] = e.bone; weight[i * 4 + slot] = e.w / total; });
  }
  return { index, weight };
}

export function createCrocodile(kind: 'crocodile' | 'crocodile-small'): CrocodileRig | undefined {
  const source = sources.crocodile; if (!source) return undefined;
  const length = kind === 'crocodile' ? 4.2 : 1.6, k = length / (crocExtent.max - crocExtent.min), sq = crocSquash, spineZ = crocSpine();
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x * k, (y - crocFloor) * sq * k, z * k);
  const root = new THREE.Group(), body = new THREE.Bone(), bones: THREE.Bone[] = [body];
  const bodyAt = v(0, -0.02, 0); body.position.copy(bodyAt); root.add(body);
  const spine: THREE.Bone[] = []; let parent: THREE.Bone = body, parentAt = bodyAt.clone(); const at: THREE.Vector3[] = [];
  spineZ.forEach(z => {
    const bone = new THREE.Bone(), here = v(0, -0.02, z); bone.position.copy(here).sub(parentAt); parent.add(bone); parent = bone; parentAt = here; spine.push(bone); bones.push(bone); at.push(here);
  });
  const jaw = new THREE.Bone(), hinge = v(0, crocHinge[1], crocHinge[0]); jaw.position.copy(hinge).sub(at[0]); spine[0].add(jaw); bones.push(jaw);
  const legs: THREE.Bone[] = [];
  crocLegs.forEach(leg => [-1, 1].forEach(side => {
    const bone = new THREE.Bone(), here = v(side * leg.shoulder[0], leg.shoulder[1], leg.shoulder[2]);
    bone.position.copy(here).sub(at[leg.parent]); spine[leg.parent].add(bone); bones.push(bone); legs.push(bone);
  }));
  root.updateMatrixWorld(true);
  const cacheKey = kind, cached = skinned.get(cacheKey);
  let geometry = cached;
  if (!geometry) {
    const raw = readRaw(source.geometry), count = raw.position.length / 3, metres = new Float32Array(raw.position.length);
    for (let i = 0; i < count; i++) { metres[i * 3] = raw.position[i * 3] * k; metres[i * 3 + 1] = (raw.position[i * 3 + 1] - crocFloor) * sq * k; metres[i * 3 + 2] = raw.position[i * 3 + 2] * k; }
    const { index, weight } = crocodileWeights(metres, k, spineZ);
    geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(metres, 3)); geometry.setAttribute('normal', new THREE.BufferAttribute(raw.normal, 3)); geometry.setAttribute('uv', new THREE.BufferAttribute(raw.uv, 2));
    geometry.setIndex(new THREE.BufferAttribute(raw.index, 1));
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(index, 4)); geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4));
    geometry.computeBoundingSphere(); geometry.computeBoundingBox();
    skinned.set(cacheKey, geometry);
  }
  const material = source.material.clone(); material.side = THREE.DoubleSide;
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
  root.add(mesh); mesh.bind(new THREE.Skeleton(bones));
  root.name = kind === 'crocodile' ? 'Nile crocodile' : 'Young Nile crocodile';
  return { root, body, spine, jaw, legs, length, eyeHeight: (0.285 + 0.277) * sq * k };
}
