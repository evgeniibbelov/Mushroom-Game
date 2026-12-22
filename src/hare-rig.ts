import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import type { GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/**
 * The European hare as a rigged model with authored animation clips (built by `scripts/blender/hare/build.py` from the same CC0
 * seated scan, so it looks exactly as before). The clips play in place and are blended here by what the hare is doing:
 *   sit   — seated at rest, breathing;          alert — sitting up, forelegs straight, head high;
 *   graze — tipped forward, muzzle at the grass; hop   — the slow gait: forefeet in turn, then both hind feet swung up together;
 *   run   — the gallop: forefeet land in turn, the back flexes, the hind feet land ahead of them, push off, long stretched flight.
 * The playback rate of a gait follows the hare's real ground speed, so the feet do not slide. The head (`look` bone, zero = as the clip
 * has it) and the ears are still turned by `animateAnimal` and `animateEars`, on top of the clips.
 */
export const HARE_RIG_URL = '/assets/wildlife/hare-rigged.glb';

const clipNames = ['sit', 'alert', 'graze', 'hop', 'run'] as const;
type HareClip = typeof clipNames[number];

/** Ground covered by one cycle of each gait as it was authored (m). */
const stride = { hop: 0.25, run: 1.92 };
/** Where in the gallop the hare is airborne and stretched out (fraction of the cycle), held through a long leap. */
const flightPhase = 0.72;
/** Where a gallop starts from a standstill: the push-off of the hind legs. */
const pushOffPhase = 0.36;

let source: GLTF | undefined;

/** Whether the rigged hare is ready (the older hare scan then need not be loaded at all). */
export const hareRigLoaded = (): boolean => !!source;

/** Load the model once; if it fails, hares fall back to the older scan (`wildlife-photo.ts`). */
export async function loadHareRig(loader: GLTFLoader): Promise<void> {
  try {
    const gltf = await loader.loadAsync(HARE_RIG_URL);
    if (!clipNames.every(name => gltf.animations.some(clip => clip.name === name))) return;
    gltf.scene.traverse(object => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      const material = mesh.material as THREE.MeshStandardMaterial;
      material.roughness = Math.max(0.85, material.roughness); material.metalness = 0;
    });
    source = gltf;
  } catch { /* keep the older hare */ }
}

export interface HareMixer {
  mixer: THREE.AnimationMixer;
  actions: Record<HareClip, THREE.AnimationAction>;
  /** Seconds of `elapsed` at the last update, and the position then (to measure the ground speed). */
  clock?: number;
  last?: THREE.Vector3;
  speed: number;
  /** How far the ears are laid back (0..1), read by `animateEars`. */
  earsBack: number;
}

/** Put the rigged hare into an animal group; false while the model is not loaded. */
export function dressRiggedHare(animal: THREE.Group): boolean {
  if (!source) return false;
  const model = cloneSkinned(source.scene) as THREE.Object3D;
  model.name = 'European hare';
  model.traverse(object => {
    const mesh = object as THREE.SkinnedMesh;
    if (!mesh.isMesh) return;
    // The stretched gallop reaches well outside the seated bind pose's bounds.
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
  });
  animal.add(model);
  const mixer = new THREE.AnimationMixer(model);
  const actions = Object.fromEntries(clipNames.map(name => {
    const action = mixer.clipAction(source!.animations.find(clip => clip.name === name)!);
    action.play(); action.setEffectiveWeight(name === 'sit' ? 1 : 0);
    // Hares sitting side by side do not breathe in step.
    action.time = Math.random() * action.getClip().duration;
    return [name, action];
  })) as Record<HareClip, THREE.AnimationAction>;
  const look = model.getObjectByName('look')!;
  animal.userData.head = look;
  look.userData.ears = ['ear_L', 'ear_R'].map((name, index) => {
    const ear = model.getObjectByName(name)!;
    ear.userData.rest = ear.rotation.clone();
    return { pivot: ear, side: index ? 1 : -1, gain: 1 };
  });
  // The graze clip itself brings the muzzle to the grass, so the generic head bow adds nothing.
  animal.userData.grazePose = { neck: 0, skull: 0, drop: 0, reach: 0 };
  animal.userData.legs = [];
  animal.userData.hareMixer = { mixer, actions, speed: 0, earsBack: 0 } satisfies HareMixer;
  return true;
}

export interface HareState {
  /** Moving under its own power (any gait). */
  moving: boolean;
  /** The world's gait factor: 1 or more for a flat-out run, less for walking. */
  gait: number;
  mood: string;
  /** 0..1, how far the head is down feeding (`grazeBlend` of `animateAnimal`). */
  graze: number;
  /** Mid-air in a long leap (hunts). */
  leaping: boolean;
}

/** Advance the clips for this frame; call before the head and ears are turned. */
export function animateRiggedHare(group: THREE.Object3D, rig: HareMixer, elapsed: number, state: HareState): void {
  const delta = rig.clock === undefined ? 0 : THREE.MathUtils.clamp(elapsed - rig.clock, 0, 0.1);
  rig.clock = elapsed;
  const position = group.position;
  if (rig.last && delta > 0) {
    const measured = Math.hypot(position.x - rig.last.x, position.z - rig.last.z) / delta;
    // A teleport (respawn, hunt release) is not a sprint.
    if (measured < 30) rig.speed = THREE.MathUtils.lerp(rig.speed, measured, 1 - Math.exp(-delta * 8));
  }
  (rig.last ??= new THREE.Vector3()).copy(position);

  const { actions } = rig, fast = state.moving && (state.gait >= 1 || rig.speed > 2.2 || state.leaping);
  const still = state.moving ? 0 : 1, alert = state.mood === 'alert' ? 1 : 0, graze = still * (1 - alert) * state.graze;
  const target: Record<HareClip, number> = {
    run: fast ? 1 : 0,
    hop: state.moving && !fast ? 1 : 0,
    alert: still * alert,
    graze,
    sit: still * (1 - alert) * (1 - state.graze),
  };
  // A gallop from a standstill begins with the hind legs pushing off, not in mid-stride.
  const run = actions.run, runDuration = run.getClip().duration;
  if (target.run > 0 && run.getEffectiveWeight() < 0.05) run.time = pushOffPhase * runDuration;
  const blend = 1 - Math.exp(-delta * 9);
  for (const name of clipNames) actions[name].setEffectiveWeight(THREE.MathUtils.lerp(actions[name].getEffectiveWeight(), target[name], blend));

  run.timeScale = THREE.MathUtils.clamp(rig.speed / (stride.run / runDuration), 0.7, 2.2);
  actions.hop.timeScale = THREE.MathUtils.clamp(rig.speed / (stride.hop / actions.hop.getClip().duration), 0.7, 2);
  if (state.leaping) { run.timeScale = 0; run.time = flightPhase * runDuration; }
  // Laid flat in a gallop, a little back in the slow gait, and kept up (not drooping onto the grass) while the head is down feeding.
  rig.earsBack = THREE.MathUtils.lerp(rig.earsBack, fast ? 1 : state.moving ? 0.25 : graze * 0.55, blend);
  rig.mixer.update(delta);
}
