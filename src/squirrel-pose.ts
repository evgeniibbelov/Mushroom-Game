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
/** Running pose of the scanned squirrel, whose short forelegs and body height differ from the procedural one (set by `dressPhotoSquirrel`). */
export interface ScanRun { height: number; pitch: number; lift: number; rock: number; front: number; frontSwing: number; armReach: number; climbReach: number; climbFront: number; climbFrontSwing: number; climbHind: number; climbHindSwing: number; climbPitch: number; digPitch: number; digHeight: number; digFront: number; digSwing: number; hind: number; hindSwing: number }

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

  const scanRun = data.scanRun as ScanRun | undefined;
  const pitchTarget = pose === 'climb' ? (descending ? 1.3 - Math.PI : -1.3) * (scanRun ? scanRun.climbPitch : 1) : pose === 'sit' ? ((data.sitPitch as number | undefined) ?? -0.98) : pose === 'low' ? (scanRun?.digPitch ?? 0.16) : pose === 'run' && scanRun ? scanRun.pitch : 0;
  const smoothed = (data.smoothed ??= { pitch: pitchTarget, height: 0.1, reach: 0, tail: tail.map((_, index) => tailBend(pose, index, tail.length)), legs: legs.map(() => 0), head: 0, turn: 0 }) as { pitch: number; height: number; reach: number; tail: number[]; legs: number[]; head: number; turn: number };
  smoothed.pitch += (pitchTarget - smoothed.pitch) * follow(10);
  // Head-first down a trunk the belly must still face the bark: the body turns half a circle about its own axis, so the pitch stays the same as going up.
  smoothed.turn += ((descending ? Math.PI : 0) - smoothed.turn) * follow(12);
  const heightTarget = pose === 'low' && scanRun ? scanRun.digHeight : pose === 'run' && scanRun ? scanRun.height : pose === 'sit' ? 0.083 : pose === 'climb' ? 0.1 : 0.1;
  smoothed.height += (heightTarget - smoothed.height) * follow(10);
  smoothed.reach += ((pose === 'climb' ? (scanRun?.climbReach ?? 0.07) : 0) - smoothed.reach) * follow(10);
  // A squirrel sitting up turns round in little hops of its hind feet, not as a statue on a turntable.
  const yaw = animal.mesh.rotation.y, seen = data.yawSeen as number | undefined, spin = seen === undefined || step <= 1e-4 || step > 0.5 ? 0 : Math.atan2(Math.sin(yaw - seen), Math.cos(yaw - seen)) / step;
  data.yawSeen = yaw; data.hopping = (((data.hopping as number | undefined) ?? 0) * (1 - follow(8))) + Math.min(1, Math.abs(spin) / 2) * follow(8);
  const hopping = pose === 'sit' && !activity ? data.hopping as number : 0, hop = Math.abs(Math.sin(elapsed * 13)) * hopping;
  const bound = pose === 'run' ? Math.sin(beat) : 0;
  body.rotation.y = smoothed.turn;
  body.rotation.x = smoothed.pitch - bound * (scanRun && pose === 'run' ? scanRun.rock : 0.13);
  const surge = pose === 'climb' && moving && scanRun ? Math.sin(elapsed * 11 + 0.8) * 0.012 : 0;
  body.position.set(0, smoothed.height + surge + Math.max(0, bound) * (scanRun && pose === 'run' ? scanRun.lift : 0.035) + hop * 0.014, smoothed.reach);

  // Legs: bounding gait when running, alternating grips when climbing, tucked haunches and raised paws when sitting.
  legs.forEach((leg, index) => {
    const front = leg.pivot.userData.front as boolean;
    let target = 0;
    if (pose === 'run' && scanRun) target = front ? scanRun.front + Math.sin(beat) * scanRun.frontSwing : scanRun.hind + Math.sin(beat + 0.9) * scanRun.hindSwing;
    else if (pose === 'run') target = front ? Math.sin(beat) * 0.75 - 0.1 : Math.sin(beat + 0.9) * 0.8 + 0.1;
    else if (pose === 'climb' && scanRun) target = (front ? scanRun.climbFront + (descending ? 0.3 : 0) : scanRun.climbHind) + Math.sin(elapsed * 11 + (front ? 0 : 1.6) + (index % 2) * Math.PI) * (front ? scanRun.climbFrontSwing : scanRun.climbHindSwing) * (moving ? 1 : 0.1);
    else if (pose === 'climb') target = (front ? -0.5 : 0.35) + Math.sin(elapsed * 9 + leg.phase * 2 + index) * 0.4 * (moving ? 1 : 0.1);
    else if (pose === 'sit') target = front ? (activity === 'eat' ? -0.85 : 0.3 + Math.sin(elapsed * 0.9 + animal.phase) * 0.04 - hop * 0.3) : 0.74 + hop * 0.25;
    else if (pose === 'low' && scanRun) target = front ? scanRun.digFront + (activity === 'dig' ? Math.sin(elapsed * 17 + index * Math.PI) * scanRun.digSwing : 0) : scanRun.hind;
    else target = front ? (activity === 'dig' ? Math.sin(elapsed * 17 + index * 1.7) * 0.8 - 0.1 : -0.5) : 0.18;
    smoothed.legs[index] += (target - smoothed.legs[index]) * follow(pose === 'run' ? 30 : 14);
    leg.pivot.rotation.x = smoothed.legs[index];
    // The scan's forearms are short; reaching for the ground while running stretches them along their length.
    if (scanRun && front) leg.pivot.scale.z += ((pose === 'run' || pose === 'climb' || pose === 'low' ? scanRun.armReach : 1) - leg.pivot.scale.z) * follow(14);
  });

  // Head: held level whatever the body is doing, dipped to dig or nibble, with an occasional look to the side when idle.
  const headTarget = -smoothed.pitch * (pose === 'climb' ? 0.4 : 0.82) + (pose === 'low' ? 0.5 : 0) + (activity === 'eat' ? 0.42 + Math.sin(elapsed * 2.3) * 0.04 : 0);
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
