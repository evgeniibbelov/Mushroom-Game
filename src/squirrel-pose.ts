import * as THREE from 'three';
import type { AnimalInstance } from './wildlife';

export type SquirrelActivity = 'grab' | 'dig' | 'eat';
type Pose = 'run' | 'sit' | 'climb' | 'low';

const tailShapes: Record<Pose, number[]> = {
  run: [0.32, 0.14, 0.1, 0.06, 0.02],
  sit: [0.85, 0.5, 0.45, 0.4, 0.3],
  climb: [0.45, 0.12, 0.08, 0.06, 0.05],
  low: [0.6, 0.3, 0.28, 0.2, 0.12],
};

/** Hinge angle of tail joint `index` of `count`: the pose's five-point curve resampled and shared out over every joint. */
export function tailBend(pose: Pose, index: number, count: number): number {
  const curve = tailShapes[pose], at = index / (count - 1) * (curve.length - 1), low = Math.floor(at), high = Math.min(curve.length - 1, low + 1);
  return THREE.MathUtils.lerp(curve[low], curve[high], at - low) * curve.length / count;
}

/**
 * Poses the whole squirrel: body pitch (running / sitting up / climbing head-up or head-down / crouching to dig), legs, head, jaw and
 * the tail joints, which sway and flick on their own so the tail is never frozen in one curl.
 */
export function animateSquirrel(animal: AnimalInstance, elapsed: number, moving: boolean, mouth: number): void {
  const data = animal.mesh.userData;
  if (!data.squirrelBody) return; // bare test specimens carry no rig
  const body = data.squirrelBody as THREE.Group, head = data.head as THREE.Group, tail = data.tail as THREE.Group[];
  const legs = data.legs as { pivot: THREE.Group; phase: number }[], jaw = data.jaw as THREE.Object3D | undefined, held = data.heldAcorn as THREE.Object3D | undefined;
  const squirrel = animal.squirrel, state = squirrel?.state ?? 'ground', forage = squirrel?.forage, activity = forage?.activity;
  const previous = data.poseTime as number | undefined, step = previous === undefined || elapsed < previous ? 10 : elapsed - previous;
  data.poseTime = elapsed;
  const follow = (rate: number) => 1 - Math.exp(-step * rate);
  const climbing = state === 'climbing', descending = climbing && !!squirrel?.descending;
  const pose: Pose = climbing ? 'climb' : activity === 'dig' || activity === 'grab' ? 'low' : moving ? 'run' : 'sit';
  const beat = elapsed * 12.5 + animal.phase;

  const pitchTarget = pose === 'climb' ? (descending ? 1.3 : -1.3) : pose === 'sit' ? ((data.sitPitch as number | undefined) ?? -0.98) : pose === 'low' ? 0.16 : 0;
  const smoothed = (data.smoothed ??= { pitch: pitchTarget, height: 0.1, reach: 0, tail: tail.map((_, index) => tailBend(pose, index, tail.length)), legs: legs.map(() => 0), head: 0 }) as { pitch: number; height: number; reach: number; tail: number[]; legs: number[]; head: number };
  smoothed.pitch += (pitchTarget - smoothed.pitch) * follow(10);
  const heightTarget = pose === 'sit' ? 0.083 : pose === 'climb' ? 0.1 : 0.1;
  smoothed.height += (heightTarget - smoothed.height) * follow(10);
  smoothed.reach += ((pose === 'climb' ? 0.07 : 0) - smoothed.reach) * follow(10);
  const bound = pose === 'run' ? Math.sin(beat) : 0;
  body.rotation.x = smoothed.pitch - bound * 0.13;
  body.position.set(0, smoothed.height + Math.max(0, bound) * 0.035, smoothed.reach);

  // Legs: bounding gait when running, alternating grips when climbing, tucked haunches and raised paws when sitting.
  legs.forEach((leg, index) => {
    const front = leg.pivot.userData.front as boolean;
    let target = 0;
    if (pose === 'run') target = front ? Math.sin(beat) * 0.75 - 0.1 : Math.sin(beat + 0.9) * 0.8 + 0.1;
    else if (pose === 'climb') target = (front ? -0.5 : 0.35) + Math.sin(elapsed * 9 + leg.phase * 2 + index) * 0.4 * (moving ? 1 : 0.1);
    else if (pose === 'sit') target = front ? (activity === 'eat' ? -0.85 : 0.3 + Math.sin(elapsed * 0.9 + animal.phase) * 0.04) : 0.74;
    else target = front ? (activity === 'dig' ? Math.sin(elapsed * 17 + index * 1.7) * 0.8 - 0.1 : -0.5) : 0.18;
    smoothed.legs[index] += (target - smoothed.legs[index]) * follow(pose === 'run' ? 30 : 14);
    leg.pivot.rotation.x = smoothed.legs[index];
  });

  // Head: held level whatever the body is doing, dipped to dig or nibble, with an occasional look to the side when idle.
  const headTarget = -smoothed.pitch * (pose === 'climb' ? 0.72 : 0.82) + (pose === 'low' ? 0.5 : 0) + (activity === 'eat' ? 0.42 + Math.sin(elapsed * 2.3) * 0.04 : 0);
  smoothed.head += (headTarget - smoothed.head) * follow(12);
  head.rotation.x = smoothed.head + (pose === 'sit' && !activity ? Math.sin(elapsed * 0.7 + animal.phase) * 0.06 : 0);
  head.rotation.y = pose === 'sit' && !activity && animal.mood === 'idle' ? Math.sin(elapsed * 0.45 + animal.phase * 2) * 0.4 * Math.max(0, Math.sin(elapsed * 0.23 + animal.phase)) : head.rotation.y * 0.9;
  if (jaw) jaw.rotation.x = Math.max(mouth * 0.55, activity === 'eat' ? (0.5 + 0.5 * Math.sin(elapsed * 15)) * 0.28 : 0);
  if (held) {
    held.visible = !!forage?.holding;
    held.scale.setScalar(0.85 * (activity === 'eat' ? THREE.MathUtils.lerp(1, 0.35, forage?.progress ?? 0) : 1));
  }

  // Tail: each joint follows the pose's curve and adds its own travelling wave, a slow lateral sway and a rare flick.
  const flick = Math.max(0, Math.sin(elapsed * 0.63 + animal.phase * 5)) ** 24;
  const flicking = pose === 'sit' ? 1 : 0.4;
  tail.forEach((joint, index) => {
    const reach = (index + 1) / tail.length;
    const wave = pose === 'run' ? Math.sin(beat - index * 0.9) * 0.16 : pose === 'climb' ? Math.sin(elapsed * 4.2 - index * 0.8) * 0.12 : Math.sin(elapsed * 1.3 + animal.phase - index * 0.7) * 0.1 * reach;
    const target = tailBend(pose, index, tail.length) + wave * 5 / tail.length * 1.6 + flick * flicking * 0.5 * Math.sin(elapsed * 22 - index);
    smoothed.tail[index] += (target - smoothed.tail[index]) * follow(7);
    joint.rotation.x = smoothed.tail[index];
    joint.rotation.y = Math.sin(elapsed * (pose === 'run' ? 6 : 1.7) + animal.phase * 2 - index * 0.9) * (pose === 'run' ? 0.11 : 0.1) * reach + flick * flicking * 0.35 * Math.sin(elapsed * 19 - index * 0.6);
  });
}
