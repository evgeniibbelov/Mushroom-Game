/**
 * How a live animal turns. A rigid body that spins on the spot with frozen limbs looks like a figurine on a turntable; a real animal leads with the head, bends neck
 * and spine into the turn, shuffles its feet in alternating steps (or paddles, if it swims) and swings the tail against the turn. Every walking pose can ask
 * `turnPose` for these numbers once per frame; the caller keeps its own rig and only applies the values.
 *
 * Sign convention: `yawRate` is d(heading)/dt in radians per second, positive when `rotation.y` grows. The returned head and neck angles use the same sign (add them
 * to the rig's `rotation.y`); the tail swing has the opposite one.
 */
export interface TurnInput {
  /** Smoothed rate of change of the heading (rad/s). */
  yawRate: number;
  /** Forward speed (m/s). */
  speed: number;
  /** Size of the animal: body length in metres, used for the stepping rate and the banking. */
  length?: number;
}

export interface TurnPose {
  /** True while the animal turns on the spot (almost no forward speed): its feet must shuffle round instead of sliding. */
  pivot: boolean;
  /** True when the legs have to move for this turn, even though the animal is not walking. */
  stepping: boolean;
  /** Gait cycles per second to use for the legs while pivoting (0 when not pivoting). Use it in place of `speed * duty / stride`. */
  phaseRate: number;
  /** 0..1: how long each pivot step is, as a fraction of the walking stride. Multiply the stride by it while pivoting. */
  stepScale: number;
  /** Radians to add to the head's yaw: the head turns ahead of the body, toward the new direction. */
  headLead: number;
  /** Radians to add to the neck's (or first neck bone's) yaw. */
  neckBend: number;
  /** Radians to add to the tail's yaw: it swings against the turn. */
  tailSwing: number;
  /** Roll of the body in radians (lean into a turn made at speed); zero when pivoting. */
  bank: number;
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** Speed (m/s) below which a turning animal counts as turning on the spot. */
export const pivotSpeed = 0.08;
/** Turn rate (rad/s) above which an animal that stands still has to move its feet. */
export const pivotThreshold = 0.14;

/** The pose of the head, neck, tail and feet for one frame of turning. */
export function turnPose({ yawRate, speed, length = 1 }: TurnInput): TurnPose {
  const rate = Math.abs(yawRate), sign = Math.sign(yawRate);
  const pivot = speed <= pivotSpeed && rate > pivotThreshold;
  // Big animals lift their feet less often; the head leads by more the faster the turn.
  const phaseRate = pivot ? clamp((0.5 + rate * 0.5) / (0.8 + length * 0.2), 0.35, 1.8) : 0;
  const lead = clamp(yawRate * 0.32, -0.8, 0.8);
  const swing = clamp(rate * 0.3, 0, 0.45) * -sign;
  return {
    pivot, stepping: pivot, phaseRate,
    stepScale: pivot ? clamp(0.3 + rate * 0.35, 0.3, 0.8) : 1,
    headLead: lead, neckBend: lead * 0.45, tailSwing: swing,
    bank: pivot ? 0 : clamp(-yawRate * speed * 0.012, -0.12, 0.12),
  };
}

/**
 * The fastest an animal of this length may turn (rad/s): the little and the quick spin round, the heavy ones swing slowly, and a gallop makes wide arcs.
 * Use it to cap `delta * rate` when steering.
 */
export function maxTurnRate(length: number, speed = 0): number {
  return clamp(3.6 / (0.6 + length * 0.9), 0.7, 6) / (1 + speed * 0.12);
}

/**
 * Steps a heading toward `wanted` at no more than `maxTurnRate`, easing in and out. Returns the new heading; the caller derives its yaw rate from the change.
 */
export function turnHeading(heading: number, wanted: number, length: number, speed: number, delta: number): number {
  const diff = Math.atan2(Math.sin(wanted - heading), Math.cos(wanted - heading));
  const limit = maxTurnRate(length, speed) * delta;
  return heading + clamp(diff * Math.min(1, delta * 5), -limit, limit);
}

/** Smooths the measured rate of change of a heading: pass the previous heading and the new one, keep the result in the creature. */
export function updateYawRate(previousRate: number, previousHeading: number, heading: number, delta: number): number {
  if (delta <= 0) return previousRate;
  const turned = Math.atan2(Math.sin(heading - previousHeading), Math.cos(heading - previousHeading));
  return previousRate + (turned / delta - previousRate) * Math.min(1, delta * 8);
}

/**
 * Where an animal looks when a group turns to face the walker: the first looks straight at them, the second a little to one side (about 12-20 degrees), the third
 * as far to the other side, then each pair a bit wider, up to about 45 degrees. The offset is fixed for an animal (its index in the group, plus a small
 * steady variation from `seed`), so it never jitters. Add it to the heading that points at the walker. Returns radians.
 */
export function viewerFacingOffset(index: number, seed = 0): number {
  if (index <= 0) return 0;
  const ring = Math.ceil(index / 2), side = index % 2 === 1 ? 1 : -1;
  const vary = (Math.abs(Math.sin(seed * 12.9898 + index * 78.233)) % 1) * 0.06 - 0.03;
  return side * Math.min(0.79, 0.21 + (ring - 1) * 0.17 + vary * (ring > 0 ? 1 : 0));
}
