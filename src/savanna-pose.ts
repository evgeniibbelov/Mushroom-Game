import * as THREE from 'three';
import { placeLeg } from './highland-models';
import type { Quadruped } from './highland-models';
import type { BustardRig } from './steppe-photo';
import type { Creature, Style } from './savanna-life';
import type { SavannaKind } from './savanna-kinds';

/** What drives each kind of animal: a skinned four-legged rig, a two-legged bird rig or a crocodile's spine chain. */
export interface CrocRig { root: THREE.Group; body: THREE.Object3D; spine: THREE.Object3D[]; jaw: THREE.Object3D; legs: THREE.Object3D[]; length: number; eyeHeight: number }
export type Rig = { type: 'quad'; rig: Quadruped } | { type: 'bird'; rig: BustardRig } | { type: 'croc'; rig: CrocRig; jawClosed: number };

const TAU = Math.PI * 2;
const smooth = (value: number, from: number, to: number) => { const t = Math.min(1, Math.max(0, (value - from) / (to - from))); return t * t * (3 - 2 * t); };

/**
 * Gaits in units of the hip height (stride, lift) so every body size is scaled the same way. Offsets are the phase of each leg: front left, front
 * right, hind left, hind right (walk is the four-beat lateral sequence, trot diagonal pairs, gallop a rotary gallop).
 */
interface Gait { stride: number; duty: number; lift: number; offsets: number[] }
interface Gaits { walk: Gait; trot: Gait; gallop: Gait }
const mk = (stride: number, trot: number, gallop: number, lift: number, duty = 0.64): Gaits => ({
  walk: { stride, duty, lift: 0.1 * lift, offsets: [0, 0.5, 0.75, 0.25] }, trot: { stride: trot, duty: 0.5, lift: 0.18 * lift, offsets: [0, 0.5, 0.5, 0] }, gallop: { stride: gallop, duty: 0.34, lift: 0.36 * lift, offsets: [0.5, 0.6, 0, 0.1] },
});
/** Verified on the skinned rigs: light bodies 1.0 / 1.6 / 3.2 hip heights; heavy bodies take a stride of 0.55 / 0.9 / 1.8 and a smaller lift. Giraffes, warthogs and baboons stop at a trot; elephants too. */
const gaitSets: Record<'light' | 'heavy' | 'giraffe' | 'elephant' | 'cat' | 'dog' | 'primate' | 'pig', Gaits> = {
  light: mk(1.0, 1.6, 3.2, 1), heavy: mk(0.55, 0.9, 1.8, 0.7, 0.7), giraffe: mk(1.0, 1.6, 1.6, 1), elephant: mk(0.55, 0.9, 0.9, 0.7, 0.7),
  cat: mk(1.0, 1.6, 3.2, 1), dog: mk(1.0, 1.6, 3.2, 1), primate: mk(1.0, 1.6, 1.6, 1), pig: mk(1.0, 1.6, 1.6, 1),
};
const gaitOf: Partial<Record<SavannaKind, keyof typeof gaitSets>> = {
  giraffe: 'giraffe', 'giraffe-calf': 'light', elephant: 'elephant', 'elephant-calf': 'elephant', rhino: 'heavy', buffalo: 'heavy', hippo: 'heavy', warthog: 'pig', 'warthog-piglet': 'pig',
  lion: 'cat', lioness: 'cat', 'lion-cub': 'cat', leopard: 'cat', cheetah: 'cat', hyena: 'dog', jackal: 'dog', baboon: 'primate', vervet: 'primate',
};

/** How each animal holds its neck when grazing or drinking (radians of neck, head pitch), and when alert; the long-necked and the heavy-headed differ. */
interface Posture { graze: [number, number]; alert: [number, number]; rest: [number, number]; drink: [number, number]; tailUp: number }
const standard: Posture = { graze: [1.0, 0.5], alert: [-0.15, -0.06], rest: [0.2, 0.1], drink: [1.15, 0.5], tailUp: -0.5 };
const postures: Partial<Record<SavannaKind, Partial<Posture>>> = {
  giraffe: { graze: [0.12, 0.15], alert: [-0.18, -0.05], rest: [0.0, 0.0], drink: [1.6, 0.4], tailUp: -0.3 },
  'giraffe-calf': { graze: [0.55, 0.35], drink: [0.7, 0.6] },
  elephant: { graze: [0.55, 0.45], alert: [-0.25, -0.1], drink: [0.7, 0.4], tailUp: -0.2 },
  'elephant-calf': { graze: [0.6, 0.45], tailUp: -0.2 },
  rhino: { graze: [0.7, 0.5], alert: [-0.1, -0.05], tailUp: -0.3 },
  hippo: { graze: [0.45, 0.4], tailUp: -0.1 },
  buffalo: { graze: [0.75, 0.5], alert: [-0.05, -0.05], tailUp: -0.25 },
  lion: { graze: [0.35, 0.3], rest: [0.28, 0.2], alert: [-0.05, -0.05], tailUp: -0.1 }, lioness: { graze: [0.35, 0.3], rest: [0.28, 0.2], alert: [-0.05, -0.05], tailUp: -0.1 }, 'lion-cub': { graze: [0.35, 0.3], rest: [0.25, 0.2] },
  leopard: { graze: [0.3, 0.3], rest: [0.2, 0.15], tailUp: -0.1 }, cheetah: { graze: [0.3, 0.3], rest: [0.0, 0.0], tailUp: -0.1 }, hyena: { graze: [0.55, 0.35], rest: [0.3, 0.2], tailUp: -0.3 }, jackal: { graze: [0.65, 0.4], rest: [0.3, 0.2], tailUp: -0.2 },
  baboon: { graze: [0.7, 0.4], rest: [0.3, 0.2], tailUp: -0.8 }, vervet: { graze: [0.7, 0.4], rest: [0.3, 0.2], tailUp: -0.8 },
  warthog: { graze: [0.7, 0.5], tailUp: -1.0 }, 'warthog-piglet': { graze: [0.7, 0.5], tailUp: -1.0 },
};
const postureOf = (kind: SavannaKind): Posture => ({ ...standard, ...postures[kind] });

export interface PoseContext { gaits: Record<Style, [number, number]> }

/** Poses one animal for this frame: the whole-body transform (position, yaw, slope) is applied by the caller. */
export function poseCreature(c: Creature, _context: PoseContext, t: number, blend: number, delta: number, elapsed: number, waterY?: number): void {
  const holder = c.rig;
  if (holder.type === 'quad') poseQuad(c, holder.rig, t, blend, delta, elapsed);
  else if (holder.type === 'bird') poseBird(c, holder.rig, t, blend, delta, elapsed);
  else poseCroc(c, holder, t, delta, elapsed, waterY);
}

function poseQuad(c: Creature, rig: Quadruped, t: number, blend: number, delta: number, elapsed: number): void {
  const kind = c.kind, set = gaitSets[gaitOf[kind] ?? 'light'], post = postureOf(kind), hip = rig.stand;
  const moving = c.speed > 0.08 || (Math.abs(c.yawRate) > 0.35 && c.speed <= 0.08 && c.state !== 'rest');
  const running = c.speed > 4.2 || c.state === 'charge', trotting = !running && c.speed > 2.0;
  const gait = running ? set.gallop : trotting ? set.trot : set.walk;
  const stride = gait.stride * hip, lift = gait.lift * hip;
  let neck = 0.05, pitch = 0, yaw = 0, jaw = 0, tail = 0;
  const calling = elapsed - c.callAt < 1.1;
  switch (c.state) {
    case 'graze': case 'browse': [neck, pitch] = post.graze; neck += Math.sin(t * 0.8) * 0.05; yaw = Math.sin(t * 0.3) * 0.15; if (c.state === 'browse' && (kind === 'kudu')) { neck = 0.1; pitch = 0.1; } break;
    case 'drink': [neck, pitch] = post.drink; yaw = Math.sin(t * 0.2) * 0.05; break;
    case 'rest': [neck, pitch] = post.rest; yaw = Math.sin(t * 0.45) * 0.3; break;
    case 'perch': case 'watch': [neck, pitch] = post.rest; yaw = c.headYaw; neck -= 0.05; break;
    case 'alert': [neck, pitch] = post.alert; yaw = Math.sin(t * 0.9) * 0.2; tail = post.tailUp * 0.3; break;
    case 'roar': [neck, pitch] = post.alert; neck += 0.12; yaw = Math.sin(t * 1.3) * 0.12; jaw = 0.55 * (0.5 + 0.5 * Math.sin(elapsed * 9)); tail = post.tailUp; break;
    case 'charge': neck = 0.1; pitch = 0.18; jaw = 0.5; tail = post.tailUp; break;
    case 'run': neck = -0.05; pitch = -0.1 + Math.sin(t * 9) * 0.03; tail = post.tailUp; break;
    default: yaw = Math.sin(t * 0.35) * 0.2; if (moving) neck = 0.08 + Math.sin(c.phase * TAU * 2) * 0.04;
  }
  if (c.state === 'alert' && calling) jaw = 0.3 * Math.sin((elapsed - c.callAt) / 1.1 * Math.PI);
  if (c.state === 'perch' || c.state === 'watch') yaw = c.headYaw;
  c.head += (neck - c.head) * blend; c.headYaw += (yaw - c.headYaw) * Math.min(1, delta * 8);
  rig.neck.rotation.x = c.head; rig.head.rotation.x += (pitch - rig.head.rotation.x) * blend; rig.head.rotation.y = c.headYaw; rig.neck.rotation.y = c.headYaw * 0.3;
  rig.jaw.rotation.x += (jaw - rig.jaw.rotation.x) * Math.min(1, delta * 12);
  const mouth = rig.head.userData.mouth as THREE.Object3D[] | undefined, open = rig.jaw.rotation.x > 0.08;
  if (mouth) for (const part of mouth) part.visible = open;
  const seam = rig.head.userData.seam as THREE.Material | undefined; if (seam) seam.visible = !open;
  rig.tail.rotation.x += (tail - rig.tail.rotation.x) * blend; rig.tail.rotation.y = Math.sin(t * 2.1) * (c.state === 'run' ? 0.05 : 0.15);
  if (moving) c.phase = (c.phase + delta * Math.max(c.speed, 0.4) * gait.duty / stride) % 1;
  const bound = running ? Math.abs(Math.sin(c.phase * TAU)) * 0.1 * hip : 0;
  // Resting animals settle onto their bellies: the hips drop and the legs fold under them.
  const targetCrouch = c.state === 'rest' || c.state === 'perch' || c.state === 'watch' ? (c.crouch > 0.01 || c.group.style === 'cat' || c.group.style === 'sentry' ? Math.max(c.crouch, 0.6) : 0.0) : 0;
  const drop = (c.state === 'graze' || c.state === 'browse' ? 0.03 * hip : 0) + targetCrouch * 0.38 * hip;
  rig.body.position.y = hip + bound - drop;
  rig.body.rotation.x = c.state === 'graze' ? 0.06 : running ? Math.sin(c.phase * TAU) * 0.07 + (c.state === 'charge' ? 0.05 : 0) : 0;
  const bodyY = rig.body.position.y;
  rig.legs.forEach((leg, index) => {
    let targetZ = leg.origin.z, liftNow = 0;
    if (moving) {
      const u = (c.phase + gait.offsets[index]) % 1, half = stride / 2;
      if (u < gait.duty) targetZ = leg.origin.z + half - stride * (u / gait.duty);
      else { const s = (u - gait.duty) / (1 - gait.duty); targetZ = leg.origin.z - half + stride * s; liftNow = lift * Math.sin(Math.PI * s); }
    } else if (targetCrouch > 0.1) {
      // Lying down: the forelegs stretch forward, the hind legs tuck.
      targetZ = leg.origin.z + (leg.front ? 0.25 * hip : -0.05 * hip) * targetCrouch;
    }
    placeLeg(leg, targetZ, liftNow - bodyY, moving ? -0.1 * Math.cos((c.phase + gait.offsets[index]) * TAU) : 0);
  });
}

function poseBird(c: Creature, rig: BustardRig, t: number, blend: number, delta: number, elapsed: number): void {
  const running = c.state === 'run' || c.state === 'charge', moving = c.speed > 0.08;
  const stride = (running ? 0.9 : 0.4) * rig.stand * (c.kind.startsWith('ostrich') ? 1.6 : 1), duty = running ? 0.4 : 0.6, lift = (running ? 0.2 : 0.08) * rig.stand;
  let neck = 0.1, pitch = 0, yaw = Math.sin(t * 0.5) * 0.25;
  const long = c.kind.startsWith('ostrich') || c.kind === 'flamingo' || c.kind === 'secretary-bird' || c.kind === 'shoebill';
  if (c.state === 'alert') { neck = long ? -0.2 : -0.32; pitch = 0.2; yaw = Math.sin(t * 0.8) * 0.35; }
  else if (c.state === 'graze' || c.state === 'feed') { const dip = c.kind === 'flamingo' ? 0.5 + 0.5 * Math.sin(t * 0.9) : Math.max(0, Math.sin(t * 1.6)); neck = (long ? 1.3 : 0.8) * dip + 0.1; pitch = 0.5 * dip; if (c.kind === 'shoebill') { neck = 0.55; pitch = 0.4; } }
  else if (c.state === 'watch') { neck = -0.1; yaw = c.headYaw; }
  else if (running) { neck = long ? -0.1 : 0.05; pitch = 0.2; yaw = 0; }
  else if (moving) { neck = 0.1 + Math.sin(c.phase * TAU * 2) * 0.12; }
  c.head += (neck - c.head) * blend; c.headYaw += (yaw - c.headYaw) * Math.min(1, delta * 10);
  rig.neck.rotation.x = c.head; rig.neck.rotation.y = c.headYaw * 0.5; rig.head.rotation.x += (pitch - rig.head.rotation.x) * blend; rig.head.rotation.y = c.headYaw * 0.5;
  rig.tail.rotation.x = running ? -0.1 : Math.sin(t * 0.6) * 0.03;
  if (moving) c.phase = (c.phase + delta * Math.max(c.speed, 0.3) * duty / stride) % 1;
  rig.body.position.y = rig.stand + (moving ? Math.abs(Math.sin(c.phase * TAU)) * (running ? 0.06 : 0.012) * rig.stand : 0);
  rig.body.rotation.x = running ? 0.2 : c.state === 'graze' || c.state === 'feed' ? 0.12 * Math.max(0, Math.sin(t * 1.6)) : 0;
  const bodyY = rig.body.position.y;
  rig.legs.forEach((leg, index) => {
    let targetZ = leg.origin.z, liftNow = 0;
    if (moving) {
      const u = (c.phase + index * 0.5) % 1, half = stride / 2;
      if (u < duty) targetZ = leg.origin.z + half - stride * (u / duty);
      else { const s = (u - duty) / (1 - duty); targetZ = leg.origin.z - half + stride * s; liftNow = lift * Math.sin(Math.PI * s); }
    }
    placeLeg(leg, targetZ, liftNow - bodyY, 0);
  });
  void elapsed;
}

function poseCroc(c: Creature, holder: Extract<Rig, { type: 'croc' }>, t: number, delta: number, elapsed: number, waterY?: number): void {
  const rig = holder.rig, swimming = c.state === 'swim' || c.state === 'lurk' || c.state === 'lunge' || (c.state === 'walk' && waterY !== undefined);
  const speed = c.speed;
  if (speed > 0.05) c.phase = (c.phase + delta * (0.4 + speed * 1.2)) % 1;
  const amp = (swimming ? 0.22 : 0.12) * Math.min(1, speed * 1.4 + (c.state === 'lunge' ? 1 : 0.0)), n = rig.spine.length;
  rig.spine.forEach((bone, index) => { bone.rotation.y = Math.sin(c.phase * TAU - index * 0.85) * amp * (0.3 + index / n); });
  // The jaw: open for basking (the scan's own pose), shut when swimming, wide for the lunge.
  const open = c.state === 'bask' ? c.jaw : c.state === 'lunge' ? 1 : c.animal.warning ? 0.6 + 0.4 * Math.sin(elapsed * 6) : 0;
  rig.jaw.rotation.x = holder.jawClosed * (1 - open);
  rig.legs.forEach((leg, index) => { leg.rotation.x = swimming ? 0.6 : Math.sin(c.phase * TAU * 2 + (index % 2 ? Math.PI : 0)) * (speed > 0.05 ? 0.5 : 0); });
  void t;
}
export { smooth as poseSmooth };
