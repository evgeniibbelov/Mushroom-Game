/**
 * How a bird behaves while it watches the walker and does not (yet) fly off: it sways the head from side to side, cocks it, nods with short jerks,
 * shifts its weight from foot to foot and makes the odd small hop. Every bird engine (lake, forest perches, steppe) asks `birdWatch` once per frame
 * and applies the numbers to its own rig; `attention` (0..1) fades the whole thing in and out.
 */
export interface WatchPose {
  /** Radians to add to the head's yaw: slow sweeps left and right. */
  yaw: number;
  /** Radians to add to the head's roll: the head cocked to one side. */
  tilt: number;
  /** Radians to add to the head's pitch: quick nods. */
  nod: number;
  /** 0..1 lift of the left and right foot while the bird shifts its weight; at most one foot is up at a time. */
  stepL: number; stepR: number;
  /** Roll of the body (radians): the weight goes onto the standing foot. */
  sway: number;
  /** Small hop in metres, for a bird that stands on a perch and cannot lift a foot visibly. */
  hop: number;
  /** Radians to add to the body's yaw: the little turn that goes with a hop. */
  shuffle: number;
}

const hash = (value: number): number => { const s = Math.sin(value * 12.9898) * 43758.5453; return s - Math.floor(s); };
const bell = (u: number): number => u > 0 && u < 1 ? Math.sin(u * Math.PI) : 0;

export function birdWatch(elapsed: number, phase: number, attention: number): WatchPose {
  const a = Math.max(0, Math.min(1, attention));
  if (a <= 0.001) return { yaw: 0, tilt: 0, nod: 0, stepL: 0, stepR: 0, sway: 0, hop: 0, shuffle: 0 };
  // Head sweeps: two slow waves, never in step with another bird (phase).
  const yaw = (Math.sin(elapsed * 0.85 + phase * 3.1) * 0.3 + Math.sin(elapsed * 0.37 + phase * 1.7) * 0.2) * a;
  // Cocking the head: held for a while on one side, then swung over to the other.
  const tilt = Math.tanh(Math.sin(elapsed * 0.45 + phase * 2.3) * 2.2) * 0.28 * a;
  // Nods: a quick double dip every couple of seconds.
  const nodCycle = (elapsed * 0.42 + phase * 0.37) % 1, nod = (bell(nodCycle / 0.18) + 0.6 * bell((nodCycle - 0.22) / 0.14)) * 0.2 * a;
  // Weight shifting: every 3.5 s or so one foot lifts and sets down, then (usually) the other.
  const period = 3.6 + (phase % 1) * 1.6, cycle = elapsed / period + phase * 0.31, index = Math.floor(cycle), u = cycle - index;
  const leftFirst = hash(index + phase) < 0.5, first = bell(u / 0.16), second = hash(index * 3.1 + phase) < 0.7 ? bell((u - 0.2) / 0.16) : 0;
  const stepL = (leftFirst ? first : second) * a, stepR = (leftFirst ? second : first) * a;
  const sway = (stepR - stepL) * 0.07;
  // The hop of a bird on a perch lands on the same beat as the first step.
  const hop = hash(index * 7.3 + phase) < 0.55 ? first * 0.022 * a : 0;
  const shuffle = hop > 0 ? Math.sign(Math.sin(index * 5.7 + phase)) * 0.22 * first * a : 0;
  return { yaw, tilt, nod, stepL, stepR, sway, hop, shuffle };
}
