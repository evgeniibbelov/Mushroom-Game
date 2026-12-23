import * as THREE from 'three';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildSkinned } from './highland-photo';
import type { PhotoSource, Spec } from './highland-photo';
import type { LakesideModel } from './lakeside-types';

/**
 * Scanned birds (CC0, see ASSET_CREDITS.md) for the grey heron, mute swan, mallard drake and robin. Each scan has its wings folded, so it
 * is a hybrid: while the bird stands, walks or swims the scan is shown, and the procedural model (with spread wings) takes over for flight.
 * The scan's neck, head, beak, tail and legs follow the procedural parts, so the behaviour engines keep driving one skeleton.
 * Source space: +z forward, +y up, numbers measured from the ground under the feet (see `Spec` in highland-photo.ts).
 */
export type BirdPhotoKey = 'grey-heron' | 'mute-swan' | 'mallard-drake' | 'robin';

/** A bird has two legs: the hind pair is parked far behind and takes no vertices. */
const far: [number, number] = [0.1, -9];
const beak = (hinge: [number, number, number], line: number, slope: number, from: number, to: number, bottom: number, colour: string, z: number) => ({
  hinge, line, slope, from, to, bottom,
  cavity: { at: [0, line, z] as [number, number, number], size: [0.014, 0.008, 0.04] as [number, number, number] },
  tongue: { at: [0, line - 0.004, z] as [number, number, number], size: [0.008, 0.004, 0.03] as [number, number, number] },
  chin: { at: [0, line - 0.008, z] as [number, number, number], size: [0.012, 0.006, 0.04] as [number, number, number], colour },
});

const specs: Record<BirdPhotoKey, { spec: Spec; top: number; wetOnly?: boolean; url: string }> = {
  'grey-heron': {
    url: '/assets/wildlife/grey-heron.glb', top: 1.8,
    spec: {
      url: '', scale: 1, hipY: 0.65, kneeY: 0.4, front: [0.095, 0], hind: far,
      neckBase: [0, 1.2, 0.33], headJoint: [0, 1.78, 0.38], headTip: [0, 1.75, 0.68],
      tail: { base: [0, 0.8, -0.35], tip: [0, 0.65, -0.6] }, spine: { from: [0, 0.8, -0.4], to: [0, 1.0, 0.1] },
      sigma: { spine: 0.42, neck: 0.12, head: 0.1, upper: 0.05, lower: 0.035, tail: 0.1 }, bend: { front: 1, hind: 1 },
      headOnly: (_x, y, z) => y > 1.62 && z > -0.1,
      limbOnly: (_x, y) => y < 0.48,
      mouth: beak([0, 1.77, 0.4], 1.772, 0, 0.5, 0.7, 1.74, '#e0b13a', 0.55),
    },
  },
  'mute-swan': {
    url: '/assets/wildlife/white-swan.glb', top: 1.66, wetOnly: true,
    spec: {
      url: '', scale: 1, hipY: 0.3, kneeY: 0.15, front: [0.1, 0], hind: far,
      neckBase: [0, 0.6, 0.45], headJoint: [0, 1.5, 0.4], headTip: [0, 1.25, 0.8],
      tail: { base: [0, 0.4, -0.5], tip: [0, 0.4, -0.8] }, spine: { from: [0, 0.4, -0.5], to: [0, 0.5, 0.5] },
      sigma: { spine: 0.6, neck: 0.13, head: 0.12, upper: 0.001, lower: 0.001, tail: 0.1 }, bend: { front: 1, hind: 1 },
      headOnly: (_x, y, z) => z > 0.5 && y > 1.1,
      mouth: beak([0, 1.45, 0.58], 1.24, -0.95, 0.64, 0.84, 1.14, '#e8702a', 0.7),
    },
  },
  'mallard-drake': {
    url: '/assets/wildlife/mallard-duck.glb', top: 1.8,
    spec: {
      url: '', scale: 1, hipY: 0.45, kneeY: 0.25, front: [0.24, -0.03], hind: far,
      neckBase: [0, 1.1, 0.55], headJoint: [0, 1.55, 0.65], headTip: [0, 1.42, 1.0],
      tail: { base: [0, 0.65, -0.55], tip: [0, 0.6, -0.9] }, spine: { from: [0, 0.7, -0.45], to: [0, 0.7, 0.3] },
      sigma: { spine: 0.5, neck: 0.12, head: 0.15, upper: 0.06, lower: 0.05, tail: 0.1 }, bend: { front: 1, hind: 1 },
      headOnly: (_x, y, z) => y > 1.3 && z > 0.3,
      mouth: beak([0, 1.5, 0.7], 1.37, 0, 0.86, 1.05, 1.32, '#e8b72a', 0.95),
    },
  },
  robin: {
    url: '/assets/wildlife/robin.glb', top: 1.7,
    spec: {
      url: '', scale: 1, hipY: 0.55, kneeY: 0.3, front: [0.18, 0.2], hind: far,
      neckBase: [0, 1.4, 0.4], headJoint: [0, 1.6, 0.6], headTip: [0, 1.67, 0.97],
      tail: { base: [0, 0.6, -0.1], tip: [0, 0.15, -0.85] }, spine: { from: [0, 0.9, -0.2], to: [0, 1.1, 0.35] },
      sigma: { spine: 0.5, neck: 0.15, head: 0.2, upper: 0.04, lower: 0.03, tail: 0.1 }, bend: { front: 1, hind: 1 },
      headOnly: (_x, y, z) => y > 1.45 && z > 0.4,
      mouth: beak([0, 1.63, 0.7], 1.62, 0, 0.8, 0.97, 1.57, '#c7a46a', 0.85),
    },
  },
};

const sources: Partial<Record<BirdPhotoKey, PhotoSource>> = {};

export async function loadBirdModels(loader: GLTFLoader): Promise<void> {
  await Promise.all((Object.keys(specs) as BirdPhotoKey[]).map(async key => {
    try {
      const gltf = await loader.loadAsync(specs[key].url);
      let mesh: THREE.Mesh | undefined;
      gltf.scene.traverse(object => { if ((object as THREE.Mesh).isMesh && !mesh) mesh = object as THREE.Mesh; });
      if (!mesh) return;
      const material = (mesh.material as THREE.MeshStandardMaterial).clone();
      material.roughness = Math.max(0.8, material.roughness); material.metalness = 0;
      sources[key] = { geometry: mesh.geometry.clone(), material };
    } catch { /* keep the procedural bird */ }
  }));
}

export const hasBirdPhoto = (kind: string): kind is BirdPhotoKey => kind in specs && !!sources[kind as BirdPhotoKey];

/**
 * Adds the scanned bird beside a procedural model and installs `group.userData.hybrid(flying, wet)`, which the engine calls every frame after
 * it has posed the procedural parts: it picks which of the two is visible and copies the pose across.
 */
export function attachBirdPhoto(key: BirdPhotoKey, group: THREE.Object3D, height: number, given: { head?: THREE.Object3D; jaw?: THREE.Object3D } = {}): boolean {
  const source = sources[key], entry = specs[key];
  if (!source) return false;
  const k = height / entry.top, rig = buildSkinned(entry.spec, source, k, { cacheKey: `bird-${key}` });
  if (!rig) return false;
  const procedural = [...group.children];
  group.add(rig.root); rig.root.visible = false;
  const part = (name: string) => group.getObjectByName(name);
  const procBody = part('body'), procNeck = part('neck'), procHead = given.head ?? part('head'), procJaw = given.jaw ?? part('jaw'), procTail = part('tail');
  const procLegs = [part('legL'), part('legR')], procShins = [part('shinL'), part('shinR')];
  const restY = procBody?.position.y ?? 0, bodyRest = rig.body.position.y;
  const [legL, , legR] = [rig.legs[0], undefined, rig.legs[1]];
  const mouth = rig.head.userData.mouth as THREE.Object3D[] | undefined, seam = rig.head.userData.seam as THREE.Material | undefined;
  // Where a heron holds and swallows its prey on the scan: the grip near the beak tip and the gape (head bone space), and the gullet down the
  // front of the neck (neck bone space). See BeakFrame in heron-hunt.ts.
  const spec = entry.spec, scaled = (p: readonly number[]) => new THREE.Vector3(p[0] * k, p[1] * k, p[2] * k);
  const joint = scaled(spec.headJoint), hinge = scaled(spec.mouth?.hinge ?? spec.headJoint), tip = scaled(spec.headTip);
  const front = spec.sigma.neck * 0.16 * k;
  group.userData.scanBeak = {
    shown: () => rig.root.visible, head: rig.head, neck: rig.neck,
    bite: hinge.clone().lerp(tip, 0.78).sub(joint), gape: hinge.clone().lerp(tip, 0.12).sub(joint),
    gullet: [rig.head.position.clone().add(new THREE.Vector3(0, -0.03 * k, front * 0.7)), new THREE.Vector3(0, 0, front * 3.2)],
  };
  group.userData.hybrid = (flying: boolean, wet: boolean): void => {
    const scan = !flying && (!entry.wetOnly || wet);
    rig.root.visible = scan;
    for (const child of procedural) child.visible = !scan;
    if (!scan) return;
    if (procBody) { rig.body.rotation.copy(procBody.rotation); rig.body.position.y = bodyRest + (procBody.position.y - restY); }
    // The scan's legs hang from its body bone (the procedural ones from the root), so a body bowed forward must not tilt them.
    const bow = procBody?.rotation.x ?? 0;
    if (procNeck) rig.neck.rotation.copy(procNeck.rotation);
    if (procHead) rig.head.rotation.copy(procHead.rotation);
    if (procJaw) rig.jaw.rotation.x = procJaw.rotation.x * 0.5;
    if (procTail) rig.tail.rotation.x = procTail.rotation.x;
    for (const [index, leg] of [legL, legR].entries()) {
      leg.hip.rotation.x = (procLegs[index]?.rotation.x ?? 0) - bow;
      leg.lower.rotation.x = procShins[index]?.rotation.x ?? 0;
    }
    const open = rig.jaw.rotation.x > 0.06;
    if (mouth) for (const piece of mouth) piece.visible = false;
    if (seam) seam.visible = !open;
  };
  group.userData.hybrid(false, false);
  return true;
}

/** The lakeside engine wraps its birds with this; returns false when the scan is not loaded and the bird stays procedural. */
export function hybridLakesideBird(kind: string, model: LakesideModel): boolean {
  return hasBirdPhoto(kind === 'mallard-drake' || kind === 'mute-swan' || kind === 'grey-heron' ? kind : '') && attachBirdPhoto(kind as BirdPhotoKey, model.group, model.height);
}
