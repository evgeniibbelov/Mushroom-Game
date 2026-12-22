import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import type { GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createAcornGeometry, createAcornMaterial } from './acorns';
import type { AnimalInstance } from './wildlife';

/**
 * The red squirrel as a rigged model with authored clips (built by `scripts/blender/squirrel/build.py` from the same CC0 seated scan,
 * with an eight-bone tail that takes its own shape in every clip):
 *   sit, alert, eat — sitting up: at rest / alarmed, with sharp tail flicks / nibbling with the paws at the mouth;
 *   low, dig        — crouched, nose to the ground / scratching for a cached nut, tail arched over the back;
 *   hop, run        — unhurried foraging bounds / the full half-bound, the tail streaming in a travelling wave;
 *   climb           — bounding up the bark, belly to the wood, tail laid down the trunk (a head-first descent is the same clip turned round);
 *   leap            — stretched out in the air, for the jump onto a trunk.
 * Clips play in place; a gait's rate follows the squirrel's real speed. The head turn (`look`), ears and jaw are driven here and by
 * `animateEars`, on top of the clips.
 */
export const SQUIRREL_RIG_URL = '/assets/wildlife/squirrel-rigged.glb';

/** Size of the rigged squirrel against the scan's natural size (the older scan was drawn at 1.8). */
export const riggedSquirrelScale = 2.4;
/** How far the climb clip keeps the origin off the bark (m, before scaling). */
const climbGap = 0.122;
/** The rigged squirrel's distance from the bark while climbing (m). */
export const riggedSquirrelBarkGap = climbGap * riggedSquirrelScale;

const clipNames = ['sit', 'alert', 'eat', 'low', 'dig', 'hop', 'run', 'climb', 'leap'] as const;
type SquirrelClip = typeof clipNames[number];
/** Ground covered by one cycle of each gait as authored (m, before scaling). */
const stride: Partial<Record<SquirrelClip, number>> = { hop: 0.198, run: 0.5, climb: 0.255 };

let source: GLTF | undefined;
export const squirrelRigLoaded = (): boolean => !!source;

/** Load the model once; if it fails, squirrels keep the older scan (`squirrel-photo.ts`). */
export async function loadSquirrelRig(loader: GLTFLoader): Promise<void> {
  try {
    const gltf = await loader.loadAsync(SQUIRREL_RIG_URL);
    if (!clipNames.every(name => gltf.animations.some(clip => clip.name === name))) return;
    gltf.scene.traverse(object => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      const material = mesh.material as THREE.MeshStandardMaterial;
      material.roughness = Math.max(0.85, material.roughness); material.metalness = 0;
    });
    source = gltf;
  } catch { /* keep the older squirrel */ }
}

export interface SquirrelMixer {
  mixer: THREE.AnimationMixer;
  actions: Record<SquirrelClip, THREE.AnimationAction>;
  /** Turns the whole model about the bark's normal: half a turn for a head-first descent. */
  turn: THREE.Group;
  look: THREE.Object3D;
  jaw: THREE.Object3D;
  jawRest: THREE.Quaternion;
  held: THREE.Object3D;
  clock?: number;
  last?: THREE.Vector3;
  speed: number;
}

/** Put the rigged squirrel into an animal group; false while the model is not loaded. */
export function dressRiggedSquirrel(animal: THREE.Group): boolean {
  if (!source) return false;
  const model = cloneSkinned(source.scene) as THREE.Object3D;
  model.name = 'Red squirrel';
  model.traverse(object => {
    const mesh = object as THREE.SkinnedMesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
  });
  // The turn for a head-first descent is about the origin, which the climb clip keeps in the middle of the climbing body.
  const turn = new THREE.Group();
  turn.add(model); animal.add(turn);
  const mixer = new THREE.AnimationMixer(model);
  const actions = Object.fromEntries(clipNames.map(name => {
    const action = mixer.clipAction(source!.animations.find(clip => clip.name === name)!);
    action.play(); action.setEffectiveWeight(name === 'sit' ? 1 : 0);
    action.time = Math.random() * action.getClip().duration;
    return [name, action];
  })) as Record<SquirrelClip, THREE.AnimationAction>;
  const look = model.getObjectByName('look')!, jaw = model.getObjectByName('jaw')!, head = model.getObjectByName('head')!;
  // A held acorn sits across the incisors.
  model.updateMatrixWorld(true);
  const held = new THREE.Mesh(createAcornGeometry(), createAcornMaterial());
  held.rotation.z = Math.PI / 2; held.position.copy(head.worldToLocal(model.localToWorld(new THREE.Vector3(0, 0.106, 0.114))));
  held.scale.setScalar(0.85 / riggedSquirrelScale * 1.8); held.visible = false; head.add(held);
  look.userData.ears = ['ear_L', 'ear_R'].map((name, index) => {
    const ear = model.getObjectByName(name)!;
    ear.userData.rest = ear.rotation.clone();
    return { pivot: ear, side: index ? 1 : -1, gain: 0.8 };
  });
  animal.scale.setScalar(riggedSquirrelScale);
  animal.userData.head = look; animal.userData.legs = [];
  animal.userData.squirrelMixer = { mixer, actions, turn, look, jaw, jawRest: jaw.quaternion.clone(), held, speed: 0 } satisfies SquirrelMixer;
  return true;
}

const jawTurn = new THREE.Quaternion(), xAxis = new THREE.Vector3(1, 0, 0);

/** Advance the clips for this frame from the squirrel's state (`animal.squirrel`); `mouth` opens the jaw for a call. */
export function animateRiggedSquirrel(animal: AnimalInstance, rig: SquirrelMixer, elapsed: number, moving: boolean, mouth: number): void {
  const delta = rig.clock === undefined ? 0 : THREE.MathUtils.clamp(elapsed - rig.clock, 0, 0.1);
  rig.clock = elapsed;
  const position = animal.mesh.position;
  if (rig.last && delta > 0) {
    const measured = rig.last.distanceTo(position) / delta;
    if (measured < 30) rig.speed = THREE.MathUtils.lerp(rig.speed, measured, 1 - Math.exp(-delta * 8));
  }
  (rig.last ??= new THREE.Vector3()).copy(position);

  const squirrel = animal.squirrel, state = squirrel?.state ?? 'ground', activity = squirrel?.forage?.activity;
  const leaping = !!animal.mesh.userData.squirrelLeap;
  const clip: SquirrelClip = leaping ? 'leap'
    : state === 'climbing' ? 'climb'
    : state === 'running' ? 'run'
    : state === 'branch' ? (moving ? 'hop' : 'alert')
    : state === 'perched' ? 'alert'
    : activity === 'eat' ? 'eat' : activity === 'dig' ? 'dig' : activity === 'grab' ? 'low'
    : moving ? (rig.speed > 1.6 ? 'run' : 'hop')
    : animal.mood === 'alert' || animal.mood === 'fleeing' ? 'alert' : 'sit';
  const blend = 1 - Math.exp(-delta * (clip === 'leap' || clip === 'climb' ? 12 : 9));
  for (const name of clipNames) {
    const action = rig.actions[name], weight = action.getEffectiveWeight(), target = name === clip ? 1 : 0;
    // A gait or a leap starts from its beginning, not from wherever its clock was left.
    if (target && weight < 0.05 && (name === 'leap' || stride[name])) action.time = 0;
    action.setEffectiveWeight(THREE.MathUtils.lerp(weight, target, blend));
    const length = stride[name];
    if (length) action.timeScale = THREE.MathUtils.clamp(rig.speed / (length * riggedSquirrelScale / action.getClip().duration), 0.6, 2.2);
  }
  // Head-first down a trunk: the same climb, turned half round about the bark's normal so the belly stays on the wood.
  const descending = (state === 'climbing' || leaping) && !!squirrel?.descending;
  rig.turn.rotation.z += ((descending ? Math.PI : 0) - rig.turn.rotation.z) * (1 - Math.exp(-delta * 10));
  rig.mixer.update(delta);

  // Head: an idle squirrel sitting up glances about in short turns of the head.
  const glance = clip === 'sit' && animal.mood === 'idle' ? Math.sin(elapsed * 0.45 + animal.phase * 2) * 0.45 * Math.max(0, Math.sin(elapsed * 0.23 + animal.phase)) : 0;
  rig.look.rotation.set(0, THREE.MathUtils.lerp(rig.look.rotation.y, glance, 1 - Math.exp(-delta * 6)), 0);
  const chew = activity === 'eat' ? (0.5 + 0.5 * Math.sin(elapsed * 15)) * 0.28 : 0;
  rig.jaw.quaternion.copy(rig.jawRest).multiply(jawTurn.setFromAxisAngle(xAxis, Math.max(mouth * 0.55, chew)));
  const forage = squirrel?.forage;
  rig.held.visible = !!forage?.holding;
  rig.held.scale.setScalar(0.85 / riggedSquirrelScale * 1.8 * (activity === 'eat' ? THREE.MathUtils.lerp(1, 0.35, forage?.progress ?? 0) : 1));
}
