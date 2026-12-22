import * as THREE from 'three';

/**
 * The bounding gait of a hare, played on the skinned scan (see `hare` in wildlife-photo.ts). One cycle is one bound:
 *   gather   — the hind feet come down beside and ahead of the forefeet and the body sinks over them;
 *   push-off — both hind legs drive straight, thigh, shin and foot unfolding one after another, and the forebody lifts;
 *   flight   — the body is stretched, forelegs reach ahead, hind legs trail behind, and then they fold and swing forward again;
 *   landing  — the forelegs reach the ground first, the back arches, and the hind legs pass between them to gather once more.
 * Joint angles are rotations about the x axis of each bone, in radians, relative to the sitting scan (zero = sitting).
 */
export interface HareRig {
  body: THREE.Object3D; tail: THREE.Object3D;
  /** Front left, front right, hind left, hind right: shoulder or hip, elbow or knee, wrist or heel. */
  legs: { hip: THREE.Object3D; lower: THREE.Object3D; foot: THREE.Object3D; front: boolean }[];
  /** Rest position of the body bone. */
  restY: number;
  /** How far the neck should lift to keep the head up while the body stretches level (set by `poseHare`, added to the head pitch by `animateAnimal`). */
  neckLift?: number;
}

/** Seconds in one bound at a gait of 1 (a flat-out run is about 2.1). */
const boundSeconds = 0.34;

type Key = [u: number, pitch: number, drop: number, fh: number, fk: number, fw: number, hh: number, hk: number, hw: number, neck: number];
// u, body pitch (negative = nose up), body drop (m), foreleg shoulder/elbow/wrist, hind hip/knee/heel, neck.
const keys: Key[] = [
  [0.00,  0.10, -0.02, -0.50,  0.25,  0.20,  0.10,  0.25, -0.10,  0.05],
  [0.14,  0.00, -0.04,  0.15,  0.10,  0.15, -0.20,  0.35, -0.15, -0.02],
  [0.30,  0.35, -0.02, -0.40,  0.00,  0.10,  0.60, -0.45,  0.50, -0.08],
  [0.42,  0.70,  0.00, -1.15,  0.10,  0.10,  1.05, -0.70,  0.85, -0.12],
  [0.58,  0.85,  0.00, -1.30,  0.15,  0.15,  1.10, -0.70,  0.95, -0.02],
  [0.76,  0.50,  0.00, -1.00,  0.20,  0.20,  0.55, -0.20,  0.50,  0.05],
  [0.90,  0.20,  0.00, -0.70,  0.10,  0.10,  0.05,  0.30, -0.10,  0.08],
  [1.00,  0.10, -0.02, -0.50,  0.25,  0.20,  0.10,  0.25, -0.10,  0.05],
];

const ease = (t: number): number => t * t * (3 - 2 * t);
function sample(u: number, channel: number): number {
  for (let i = 1; i < keys.length; i++) {
    if (u <= keys[i][0]) { const a = keys[i - 1], b = keys[i]; return a[channel] + (b[channel] - a[channel]) * ease((u - a[0]) / (b[0] - a[0])); }
  }
  return keys[keys.length - 1][channel];
}

/**
 * Seconds since the hare began its current run of bounds. Every run starts at the gather (u = 0), so a hare that sets off crouches and pushes
 * off from its seat instead of jumping into the middle of a bound. Safe to call more than once a frame with the same arguments.
 */
export function hareTime(data: Record<string, unknown>, elapsed: number, moving: boolean): number {
  const run = (data.hareRun ??= { moving: false, start: elapsed }) as { moving: boolean; start: number };
  if (moving && !run.moving) run.start = elapsed;
  run.moving = moving;
  return elapsed - run.start;
}

/** Where in the bound the hare is, and how far it is off the ground (m); `time` comes from `hareTime`. */
export function hareBound(time: number, gait: number): { u: number; lift: number } {
  const rate = Math.max(0.35, gait) / boundSeconds, raw = time * rate;
  const u = raw - Math.floor(raw);
  // Airborne from the end of the push-off until the forefeet touch down.
  const air = u < 0.26 ? 0 : (u - 0.26) / 0.74, height = 0.12 * Math.min(1, Math.sqrt(Math.max(0.35, gait)) * 0.85);
  return { u, lift: u < 0.26 ? 0 : Math.sin(Math.PI * air) ** 0.8 * height };
}

/** Pose the hare for bound position `u` (0..1); `amount` blends from sitting (0) to the full bound (1). */
export function poseHare(rig: HareRig, u: number, amount: number): void {
  const v = (channel: number, shift = 0): number => sample((u + shift + 1) % 1, channel) * amount;
  rig.body.rotation.x = v(1); rig.body.position.y = rig.restY + v(2);
  rig.tail.rotation.x = -v(1) * 0.6;
  rig.neckLift = -v(1) * 0.75;
  rig.legs.forEach((leg, index) => {
    // The two sides of a bound are almost, not quite, in step.
    const shift = index % 2 ? 0.03 : 0;
    if (leg.front) { leg.hip.rotation.x = v(3, shift); leg.lower.rotation.x = v(4, shift); leg.foot.rotation.x = v(5, shift); }
    else {
      leg.hip.rotation.x = v(6, shift); leg.lower.rotation.x = v(7, shift); leg.foot.rotation.x = v(8, shift);
      // The scanned shin and foot are thin and flat: as the leg unfolds they thicken, so the stretched leg keeps a muscular look instead of a blade.
      const stretch = THREE.MathUtils.clamp(leg.hip.rotation.x / 1.3, 0, 1), girth = 1 + 0.9 * stretch;
      leg.lower.scale.set(girth, 1, girth); leg.foot.scale.set(1 / girth, 1 + 0.7 * stretch, 1 / girth);
    }
  });
}
