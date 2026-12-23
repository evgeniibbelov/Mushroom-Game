import * as THREE from 'three';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildSkinned } from './highland-photo';
import type { PhotoSource, Spec } from './highland-photo';
import type { Quadruped } from './highland-models';
import type { LakesideModel } from './lakeside-types';
import type { HareRig } from './hare-hop';

/**
 * Scanned-style meshes (CC0, see ASSET_CREDITS.md) for the woodland mammals. Each is one continuous, static, textured body, so it is
 * skinned at load time by `buildSkinned` (the same routine as the argali and lynx) and then driven by the ordinary animal animator
 * in `wildlife.ts`: the hip bones are the leg pivots, the neck bone is the "head" that bows to graze. Source space: +z forward, +y up,
 * numbers measured from the ground under the feet; see `Spec` in highland-photo.ts.
 */
export type PhotoKey = 'elk-bull' | 'elk-cow' | 'elk-calf' | 'red-deer' | 'roe-deer' | 'wild-boar' | 'wolf' | 'bear' | 'fox' | 'otter' | 'badger' | 'hare';

const common = { bend: { front: 1, hind: -1 } as const };

export const lakesideSpecs = {
  otter: {
    url: '/assets/wildlife/river-otter.glb', scale: 0.5, hipY: 0.25, kneeY: 0.12, front: [0.2, 0.55], hind: [0.2, -0.05],
    neckBase: [0, 0.65, 0.35], headJoint: [0, 0.85, 0.58], headTip: [0, 0.88, 0.97],
    tail: { base: [0, 0.3, -0.4], tip: [0, 0.1, -0.9] }, spine: { from: [0, 0.45, -0.35], to: [0, 0.55, 0.35] },
    sigma: { spine: 0.4, neck: 0.2, head: 0.22, upper: 0.14, lower: 0.07, tail: 0.1 }, ...common,
    headOnly: (_x: number, y: number, z: number) => z > 0.62 && y > 0.7,
  },
  badger: {
    url: '/assets/wildlife/european-badger.glb', scale: 0.45, hipY: 0.3, kneeY: 0.15, front: [0.17, 0.45], hind: [0.2, -0.42],
    neckBase: [0, 0.65, 0.4], headJoint: [0, 0.62, 0.65], headTip: [0, 0.48, 0.97],
    tail: { base: [0, 0.45, -0.72], tip: [0, 0.2, -0.93] }, spine: { from: [0, 0.65, -0.6], to: [0, 0.7, 0.3] },
    sigma: { spine: 0.5, neck: 0.22, head: 0.25, upper: 0.16, lower: 0.08, tail: 0.08 }, ...common,
    headOnly: (_x: number, y: number, z: number) => z > 0.65 && y > 0.35,
  },
} satisfies Partial<Record<PhotoKey, Spec>>;

const specs: Record<PhotoKey, Spec> = {
  ...lakesideSpecs,
  // A seated scan: the legs are folded, so the joints are given one by one (see `Spec.limbs`) and `hare-hop.ts` unfolds them into a bound.
  hare: {
    url: '/assets/wildlife/european-brown-hare.glb', scale: 0.36, hipY: 0.5, kneeY: 0.25, front: [0.08, 0.35], hind: [0.2, -0.2],
    neckBase: [0, 1.0, 0.25], headJoint: [0, 1.15, 0.35], headTip: [0, 1.15, 0.7],
    spine: { from: [0, 0.55, -0.5], to: [0, 0.8, 0.25] },
    sigma: { spine: 0.45, neck: 0.2, head: 0.25, upper: 0.2, lower: 0.07, tail: 0.1 }, ...common,
    limbs: {
      front: { hip: [0.1, 0.62, 0.15], knee: [0.1, 0.5, 0.3], heel: [0.1, 0.08, 0.53], toe: [0.1, 0.02, 0.6] },
      hind: { hip: [0.2, 0.55, -0.3], knee: [0.2, 0.45, 0.08], heel: [0.2, 0.08, -0.18], toe: [0.2, 0.03, 0.38] },
      haunch: { centre: [0.2, 0.42, -0.25], radii: [0.17, 0.3, 0.36], soft: 0.35 },
    },
    headOnly: (_x, y, z) => (y > 1.28 && z > 0.05) || (z > 0.35 && y > 1.0),
    ears: { at: [0.05, 1.38, 0.2], ramp: 0.25, test: (_x, y) => y > 1.38 },
  },
  'elk-bull': {
    url: '/assets/wildlife/bull-moose.glb', scale: 1.4, hipY: 0.72, kneeY: 0.42, front: [0.13, 0.15], hind: [0.13, -0.6],
    neckBase: [0, 1.05, 0.3], headJoint: [0, 1.3, 0.55], headTip: [0, 1.22, 0.9],
    tail: { base: [0, 1.1, -0.8], tip: [0, 0.92, -0.82] }, spine: { from: [0, 0.95, -0.7], to: [0, 1.1, 0.25] },
    sigma: { spine: 0.5, neck: 0.22, head: 0.3, upper: 0.18, lower: 0.1, tail: 0.07 }, ...common,
    headOnly: (_x, y, z) => (y > 1.17 && z > 0.55) || y > 1.42,
  },
  'elk-cow': {
    url: '/assets/wildlife/cow-moose.glb', scale: 1.2, hipY: 0.85, kneeY: 0.5, front: [0.13, 0.15], hind: [0.13, -0.62],
    neckBase: [0, 1.15, 0.15], headJoint: [0, 1.55, 0.55], headTip: [0, 1.48, 1.0],
    tail: { base: [0, 1.28, -0.78], tip: [0, 1.05, -0.88] }, spine: { from: [0, 1.1, -0.7], to: [0, 1.15, 0.2] },
    sigma: { spine: 0.5, neck: 0.22, head: 0.3, upper: 0.18, lower: 0.1, tail: 0.07 }, ...common,
    headOnly: (_x, y, z) => y > 1.38 && z > 0.55,
    ears: { at: [0.1, 1.56, 0.6], ramp: 0.15, test: (x, y, z) => y > 1.56 && Math.abs(x) > 0.04 && z > 0.35 && z < 0.8 },
  },
  'elk-calf': {
    url: '/assets/wildlife/moose-calf.glb', scale: 0.65, hipY: 0.85, kneeY: 0.5, front: [0.15, 0.2], hind: [0.15, -0.55],
    neckBase: [0, 1.0, 0.2], headJoint: [0, 1.5, 0.6], headTip: [0, 1.35, 1.0],
    tail: { base: [0, 1.25, -0.78], tip: [0, 1.1, -0.88] }, spine: { from: [0, 1.05, -0.6], to: [0, 1.2, 0.3] },
    sigma: { spine: 0.5, neck: 0.2, head: 0.28, upper: 0.17, lower: 0.1, tail: 0.07 }, ...common,
    headOnly: (_x, y, z) => (y > 1.3 && z > 0.55) || y > 1.58,
    ears: { at: [0.12, 1.55, 0.55], ramp: 0.2, test: (x, y) => y > 1.55 && Math.abs(x) > 0.08 },
  },
  'red-deer': {
    url: '/assets/wildlife/red-deer-hind.glb', scale: 0.88, hipY: 0.75, kneeY: 0.45, front: [0.12, 0.22], hind: [0.12, -0.6],
    neckBase: [0, 0.98, 0.12], headJoint: [0, 1.62, 0.55], headTip: [0, 1.6, 0.9],
    tail: { base: [0, 1.2, -0.72], tip: [0, 0.95, -0.8] }, spine: { from: [0, 1.0, -0.6], to: [0, 1.12, -0.05] },
    sigma: { spine: 0.38, neck: 0.3, head: 0.24, upper: 0.16, lower: 0.09, tail: 0.07 }, ...common,
    headOnly: (_x, y, z) => (y > 1.45 && z > 0.45) || y > 1.7,
    ears: { at: [0.06, 1.68, 0.55], ramp: 0.15, test: (x, y) => y > 1.68 && Math.abs(x) > 0.03 },
  },
  'roe-deer': {
    url: '/assets/wildlife/roe-deer.glb', scale: 0.52, hipY: 0.7, kneeY: 0.42, front: [0.1, 0.22], hind: [0.1, -0.6],
    neckBase: [0, 0.88, 0.15], headJoint: [0, 1.48, 0.5], headTip: [0, 1.43, 0.9],
    tail: { base: [0, 1.12, -0.6], tip: [0, 1.1, -0.78] }, spine: { from: [0, 0.95, -0.55], to: [0, 1.03, -0.05] },
    sigma: { spine: 0.38, neck: 0.26, head: 0.22, upper: 0.15, lower: 0.08, tail: 0.07 }, ...common,
    headOnly: (_x, y, z) => (y > 1.35 && z > 0.42) || y > 1.65,
    ears: { at: [0.07, 1.58, 0.5], ramp: 0.15, test: (x, y) => y > 1.58 && Math.abs(x) > 0.05 },
  },
  'wild-boar': {
    url: '/assets/wildlife/wild-boar.glb', scale: 0.75, hipY: 0.5, kneeY: 0.25, front: [0.15, 0.2], hind: [0.15, -0.5],
    neckBase: [0, 0.95, 0.2], headJoint: [0, 0.95, 0.55], headTip: [0, 0.6, 1.0],
    tail: { base: [0, 0.85, -0.85], tip: [0, 0.5, -0.93] }, spine: { from: [0, 0.85, -0.7], to: [0, 0.95, 0.3] },
    sigma: { spine: 0.5, neck: 0.25, head: 0.3, upper: 0.2, lower: 0.1, tail: 0.05 }, ...common,
    headOnly: (_x, y, z) => (z > 0.47 && y > 0.95) || z > 0.6,
    ears: { at: [0.14, 1.0, 0.5], ramp: 0.2, test: (x, y, z) => Math.abs(x) > 0.13 && y > 1.0 && z > 0.4 && z < 0.65 },
  },
  wolf: {
    url: '/assets/wildlife/wolf.glb', scale: 0.8, hipY: 0.5, kneeY: 0.27, front: [0.12, 0.45], hind: [0.12, -0.3],
    neckBase: [0, 0.88, 0.4], headJoint: [0, 1.02, 0.72], headTip: [0, 0.98, 1.0],
    tail: { base: [0, 0.72, -0.55], tip: [0, 0.42, -0.85] }, spine: { from: [0, 0.75, -0.4], to: [0, 0.85, 0.4] },
    sigma: { spine: 0.35, neck: 0.2, head: 0.2, upper: 0.14, lower: 0.09, tail: 0.14 }, ...common,
    headOnly: (_x, y, z) => (z > 0.68 && y > 0.85) || (z > 0.62 && y > 1.05),
    mouth: { hinge: [0, 0.98, 0.78], line: 1.0, slope: -0.3, from: 0.83, to: 0.95, bottom: 0.91, cavity: { at: [0, 0.965, 0.86], size: [0.038, 0.026, 0.06] }, tongue: { at: [0, 0.95, 0.9], size: [0.026, 0.012, 0.06] }, chin: { at: [0, 0.93, 0.9], size: [0.036, 0.016, 0.065], colour: '#d9d5ca' }, teeth: { x: 0.03, z: 0.93, fang: 0.05 } },
  },
  bear: {
    url: '/assets/wildlife/walking-brown-bear.glb', scale: 0.9, hipY: 0.6, kneeY: 0.3, front: [0.22, 0.2], hind: [0.22, -0.58],
    neckBase: [0, 1.0, 0.4], headJoint: [0, 1.0, 0.68], headTip: [0, 0.85, 1.0],
    spine: { from: [0, 0.85, -0.5], to: [0, 1.05, 0.3] },
    sigma: { spine: 0.5, neck: 0.25, head: 0.28, upper: 0.22, lower: 0.12, tail: 0.1 }, ...common,
    headOnly: (_x, y, z) => z > 0.68 && y > 0.6,
    mouth: { hinge: [0, 0.8, 0.68], line: 0.775, slope: 0, from: 0.78, to: 0.95, bottom: 0.68, cavity: { at: [0, 0.76, 0.83], size: [0.05, 0.03, 0.07] }, tongue: { at: [0, 0.745, 0.85], size: [0.035, 0.014, 0.07] }, chin: { at: [0, 0.725, 0.85], size: [0.06, 0.022, 0.08], colour: '#4a3a2e' }, teeth: { x: 0.04, z: 0.9, fang: 0.05 } },
  },
  fox: {
    url: '/assets/wildlife/red-fox.glb', scale: 0.52, hipY: 0.55, kneeY: 0.28, front: [0.12, 0.4], hind: [0.12, -0.36],
    neckBase: [0, 0.92, 0.42], headJoint: [0, 1.08, 0.62], headTip: [0, 1.05, 1.0],
    tail: { base: [0, 0.72, -0.5], tip: [0, 0.32, -0.9] }, spine: { from: [0, 0.85, -0.5], to: [0, 0.85, 0.4] },
    sigma: { spine: 0.35, neck: 0.18, head: 0.18, upper: 0.12, lower: 0.08, tail: 0.2 }, ...common,
    headOnly: (_x, y, z) => (y > 0.9 && z > 0.62) || (y > 1.2 && z > 0.5),
    mouth: { hinge: [0, 1.04, 0.68], line: 1.045, slope: -0.12, from: 0.76, to: 0.92, bottom: 0.97, cavity: { at: [0, 1.03, 0.87], size: [0.034, 0.024, 0.06] }, tongue: { at: [0, 1.015, 0.87], size: [0.022, 0.01, 0.05] }, chin: { at: [0, 0.995, 0.87], size: [0.03, 0.014, 0.055], colour: '#f1ebe0' }, teeth: { x: 0.025, z: 0.9, fang: 0.04 } },
  },
};

/** How far the neck bows while feeding. The neck pivots at the chest, so most animals need no sinking of the neck base. */
const photoGraze: Partial<Record<PhotoKey, { neck: number; skull: number; drop: number; reach: number; max?: number }>> = {
  'elk-bull': { neck: 0, skull: 0, drop: 0.3, reach: 0.25 }, 'elk-cow': { neck: 0, skull: 0, drop: 0.3, reach: 0.25 }, 'elk-calf': { neck: 0, skull: 0, drop: 0.05, reach: 0.05 },
  'red-deer': { neck: 0, skull: 0, drop: 0, reach: 0 }, 'roe-deer': { neck: 0, skull: 0, drop: 0, reach: 0 }, hare: { neck: 0, skull: 0, drop: 0.05, reach: 0.03, max: 1.1 }, 'wild-boar': { neck: 0, skull: 0, drop: 0.2, reach: 0.06, max: 1.1 }, fox: { neck: 0, skull: 0, drop: 0.18, reach: 0.05, max: 0.85 },
};


const sources: Partial<Record<PhotoKey, PhotoSource>> = {};

/** Load every mesh once (except those in `skip`). A mesh that fails to load leaves its animal on the procedural model. */
export async function loadWildlifeModels(loader: GLTFLoader, skip: PhotoKey[] = []): Promise<void> {
  await Promise.all((Object.keys(specs) as PhotoKey[]).filter(key => !skip.includes(key)).map(async key => {
    try {
      const gltf = await loader.loadAsync(specs[key].url);
      let mesh: THREE.Mesh | undefined;
      gltf.scene.traverse(object => { if ((object as THREE.Mesh).isMesh && !mesh) mesh = object as THREE.Mesh; });
      if (!mesh) return;
      const material = (mesh.material as THREE.MeshStandardMaterial).clone();
      material.roughness = Math.max(0.85, material.roughness); material.metalness = 0;
      sources[key] = { geometry: mesh.geometry.clone(), material };
    } catch { /* keep the procedural animal */ }
  }));
}

export interface PhotoWildlife {
  rig: Quadruped;
  /** Hind-foot z in metres, the pivot a rearing animal pitches about. */
  hindZ: number;
  /** Hip height in metres: a fox pitches up about its hip joints, so the hind paws stay planted under them. */
  hipY: number;
  key: PhotoKey;
  pose?: { neck: number; skull: number; drop: number; reach: number };
  /** Where the muzzle lands while feeding: forward of the body centre, and its height above the ground. */
  muzzle: { reach: number; height: number };
  /** Whether the animal has a hinged jaw. */
  jaw: boolean;
}

interface Choice { key: PhotoKey; size: number; tint?: string; name: string; rears?: boolean }

/** Which mesh, size and tint stand for an animal kind. */
function choose(kind: string, cow: boolean): Choice | undefined {
  switch (kind) {
    case 'elk': return cow ? { key: 'elk-cow', size: 1.2, name: 'Elk cow' } : { key: 'elk-bull', size: 1.4, name: 'Elk' };
    case 'elk-calf': return { key: 'elk-calf', size: 0.65, name: 'Elk calf' };
    case 'red-deer': return { key: 'red-deer', size: 0.88, name: 'Red deer' };
    case 'roe-deer': return { key: 'roe-deer', size: 0.52, name: 'Roe deer' };
    case 'wild-boar': return { key: 'wild-boar', size: 0.75, name: 'Wild boar' };
    case 'boar-piglet': return { key: 'wild-boar', size: 0.33, name: 'Wild boar piglet' };
    case 'hare': return { key: 'hare', size: 0.36, name: 'European hare' };
    case 'wolf': return { key: 'wolf', size: 0.8, name: 'Grey wolf', rears: true };
    case 'bear': return { key: 'bear', size: 0.9, name: 'Brown bear', rears: true };
    case 'red-fox': return { key: 'fox', size: 0.42, name: 'Red fox', rears: true };
    case 'dark-fox': return { key: 'fox', size: 0.42, tint: '#4a3b34', name: 'Dark brown fox', rears: true };
    default: return undefined;
  }
}

/** A skinned scan for this kind, or undefined while the meshes are missing (the caller then builds the procedural animal). */
export function createPhotoWildlife(kind: string, cow = false): PhotoWildlife | undefined {
  const choice = choose(kind, cow);
  if (!choice) return undefined;
  const source = sources[choice.key];
  if (!source) return undefined;
  const spec = specs[choice.key];
  const material = choice.tint ? source.material.clone() : source.material;
  if (choice.tint) material.color.multiply(new THREE.Color(choice.tint));
  const rig = buildSkinned(spec, { geometry: source.geometry, material }, choice.size, { cacheKey: choice.key });
  if (!rig) return undefined;
  rig.root.name = choice.name;
  const base = photoGraze[choice.key], neck = rig.neck, home = neck.position.clone(), tip = new THREE.Vector3(0, (spec.headTip[1] - spec.headJoint[1]) * choice.size, (spec.headTip[2] - spec.headJoint[2]) * choice.size);
  const muzzleAt = (bow: number): THREE.Vector3 => {
    neck.rotation.x = 0.05 + bow; neck.position.set(home.x, home.y - (base?.drop ?? 0), home.z + (base?.reach ?? 0));
    rig.root.updateMatrixWorld(true);
    return rig.head.localToWorld(tip.clone());
  };
  // Bow the neck just far enough for the muzzle to meet the ground (or as far as a neck can go).
  let low = 0, high = base?.max ?? 1.65;
  if (muzzleAt(high).y > 0.07) low = high; else for (let step = 0; step < 14; step++) { const mid = (low + high) / 2; if (muzzleAt(mid).y > 0.07) low = mid; else high = mid; }
  const pose = base && { ...base, neck: low }, muzzle = muzzleAt(low);
  neck.rotation.x = 0; neck.position.copy(home); rig.root.updateMatrixWorld(true);
  return { rig, key: choice.key, pose, muzzle: { reach: muzzle.z, height: muzzle.y }, hindZ: spec.hind[1] * choice.size, hipY: spec.hipY * choice.size, jaw: !!spec.mouth };
}

/** Wire a skinned scan into an animal group so `animateAnimal` drives it like any procedural animal. */
export function dressPhotoAnimal(animal: THREE.Group, photo: PhotoWildlife, kind: string): void {
  const { rig } = photo, rears = choose(kind, false)?.rears, key = (k: string) => choose(k, false)?.key;
  if (rears) {
    // A calling wolf, bear or fox pitches up about its hind paws.
    // Wolves and bears pitch about the hind paws (and stretch the legs); a fox pitches about its hip joints so the hind legs stay straight under the body and the paws on the ground.
    const lift = key(kind) === 'fox' ? photo.hipY : 0;
    const pivot = new THREE.Group(); pivot.position.set(0, lift, photo.hindZ); animal.add(pivot);
    rig.root.position.set(0, -lift, -photo.hindZ); pivot.add(rig.root);
    animal.userData.rear = pivot;
  } else animal.add(rig.root);
  const legs = rig.legs.map((leg, index) => {
    leg.hip.userData.boundPhase = leg.front ? 0 : 2.4;
    // Diagonal pairs swing together: front right with hind left.
    const side = index % 2 === 0 ? 1 : -1, phase = leg.front ? (side < 0 ? 0 : Math.PI) : (side < 0 ? Math.PI : 0);
    return { pivot: leg.hip as unknown as THREE.Group, lower: leg.lower, phase };
  });
  animal.userData.grazePose = photo.pose; animal.userData.muzzle = photo.muzzle;
  animal.userData.sway = rig.body; animal.userData.tailBone = rig.tail; animal.userData.legs = kind === 'hare' ? [] : legs;
  // A hare bounds with its own gait (hare-hop.ts), not the generic stride.
  if (kind === 'hare') animal.userData.hareRig = { body: rig.body, tail: rig.tail, restY: rig.body.position.y, legs: rig.legs.map(leg => ({ hip: leg.hip, lower: leg.lower, foot: leg.foot, front: leg.front })) } satisfies HareRig;
  animal.userData.head = rig.neck; animal.userData.photo = true;
  if (photo.jaw) animal.userData.jaw = rig.jaw;
  // Ears that twitch (see animateEars): the ear bones, left then right.
  if (rig.ears.length && (rig.ears[0] as THREE.Object3D).type === 'Bone') {
    rig.neck.userData.ears = rig.ears.map((ear, index) => { ear.userData.rest = new THREE.Euler(); return { pivot: ear, side: index ? 1 : -1, gain: 1 }; });
  }
  rig.neck.userData.mouth = rig.head.userData.mouth; rig.neck.userData.seam = rig.head.userData.seam;
}

/** A scanned otter or badger in the contract of `lakeside-types.ts`: parts are found by name (`body`, `head`, `tail`, `legFL`...). */
export function createPhotoLakesideMammal(kind: 'otter' | 'badger'): LakesideModel | undefined {
  const source = sources[kind], spec = lakesideSpecs[kind];
  if (!source) return undefined;
  const size = spec.scale, rig = buildSkinned(spec, source, size, { cacheKey: kind });
  if (!rig) return undefined;
  rig.root.name = kind === 'otter' ? 'Eurasian otter' : 'European badger';
  rig.body.name = 'body'; rig.body.userData.restY = spec.hipY * size; rig.neck.name = 'neck'; rig.head.name = 'head'; rig.tail.name = 'tail';
  const [fr, fl, br, bl] = rig.legs;
  fr.hip.name = 'legFR'; fl.hip.name = 'legFL'; br.hip.name = 'legBR'; bl.hip.name = 'legBL';
  rig.legs.forEach(leg => { leg.hip.userData.restPosition = leg.hip.position.clone(); });
  return { group: rig.root, height: spec.headTip[1] * size + 0.1, length: 1.9 * size };
}
