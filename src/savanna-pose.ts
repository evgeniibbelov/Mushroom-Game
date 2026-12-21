import * as THREE from 'three';
import { placeLeg } from './highland-models';
import type { Quadruped } from './highland-models';
import type { BustardRig } from './steppe-photo';
import type { Creature, Style } from './savanna-life';
import type { SavannaKind } from './savanna-kinds';
import type { AardvarkRig } from './savanna-aardvark';
import type { SavannaBirdRig } from './savanna-birds-photo';
import { turnPose } from './turning';
import { posePorcupine } from './savanna-porcupine';
import type { PorcupineRig } from './savanna-porcupine';

/** What drives each kind of animal: a skinned four-legged rig, a two-legged bird rig or a crocodile's spine chain. */
export interface CrocRig { root: THREE.Group; body: THREE.Object3D; spine: THREE.Object3D[]; jaw: THREE.Object3D; legs: THREE.Object3D[]; length: number; eyeHeight: number }
export type Rig = { type: 'quad'; rig: Quadruped } | { type: 'bird'; rig: BustardRig } | { type: 'croc'; rig: CrocRig; jawClosed: number } | { type: 'aard'; rig: AardvarkRig } | { type: 'porc'; rig: PorcupineRig };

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
  giraffe: 'giraffe', 'giraffe-calf': 'light', elephant: 'elephant', 'elephant-calf': 'elephant', rhino: 'heavy', buffalo: 'heavy', hippo: 'heavy', 'hippo-calf': 'heavy', warthog: 'pig', 'warthog-piglet': 'pig',
  lion: 'cat', lioness: 'cat', 'lion-cub': 'cat', leopard: 'cat', cheetah: 'cat', hyena: 'dog', jackal: 'dog', baboon: 'primate', vervet: 'primate', 'baboon-infant': 'primate', 'vervet-infant': 'primate',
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
  hippo: { graze: [0.45, 0.4], tailUp: -0.1 }, 'hippo-calf': { graze: [0.45, 0.4], tailUp: -0.1 },
  buffalo: { graze: [0.75, 0.5], alert: [-0.05, -0.05], tailUp: -0.25 },
  lion: { graze: [0.35, 0.3], rest: [0.28, 0.2], alert: [-0.05, -0.05], tailUp: -0.1 }, lioness: { graze: [0.35, 0.3], rest: [0.28, 0.2], alert: [-0.05, -0.05], tailUp: -0.1 }, 'lion-cub': { graze: [0.35, 0.3], rest: [0.25, 0.2] },
  leopard: { graze: [0.3, 0.3], rest: [0.2, 0.15], tailUp: -0.1 }, cheetah: { graze: [0.3, 0.3], rest: [0.0, 0.0], tailUp: -0.1 }, hyena: { graze: [0.55, 0.35], rest: [0.3, 0.2], tailUp: -0.3 }, jackal: { graze: [0.65, 0.4], rest: [0.3, 0.2], tailUp: -0.2 },
  baboon: { graze: [0.7, 0.4], rest: [0.3, 0.2], tailUp: -0.8 }, vervet: { graze: [0.7, 0.4], rest: [0.3, 0.2], tailUp: -0.8 },
  'baboon-infant': { graze: [0.7, 0.4], rest: [0.3, 0.2], tailUp: -0.8 }, 'vervet-infant': { graze: [0.7, 0.4], rest: [0.3, 0.2], tailUp: -0.8 },
  warthog: { graze: [0.7, 0.5], tailUp: -1.0 }, 'warthog-piglet': { graze: [0.7, 0.5], tailUp: -1.0 },
};
const postureOf = (kind: SavannaKind): Posture => ({ ...standard, ...postures[kind] });

export interface PoseContext { gaits: Record<Style, [number, number]> }

/** Poses one animal for this frame: the whole-body transform (position, yaw, slope) is applied by the caller. */
export function poseCreature(c: Creature, _context: PoseContext, t: number, blend: number, delta: number, elapsed: number, waterY?: number): void {
  const holder = c.rig;
  if (holder.type === 'quad') poseQuad(c, holder.rig, t, blend, delta, elapsed);
  else if (holder.type === 'bird') poseBird(c, holder.rig, t, blend, delta, elapsed);
  else if (holder.type === 'aard') poseAardvark(c, holder.rig, t, delta, elapsed);
  else if (holder.type === 'porc') {
    const turn = turnPose({ yawRate: c.yawRate, speed: c.speed, length: 0.8 }), moving = c.speed > 0.08 || turn.pivot; if (moving) c.phase = (c.phase + (turn.pivot ? delta * turn.phaseRate : delta * Math.max(c.speed, 0.3) * 0.6 / 0.25)) % 1;
    posePorcupine(holder.rig, c.phase, moving, c.state === 'graze' ? 1 : 0, c.scene?.quills ?? 0, t, delta);
  }
  else poseCroc(c, holder, t, delta, elapsed, waterY);
}

const state = (c: Creature): string => c.state;
/**
 * Standing animals shift their weight: now and then one foot is lifted and put down again (a hoof shuffled forward, a paw lifted), never two at once.
 * Returns the lift in metres for one leg; each leg has its own slow cycle so the steps are scattered.
 */
function idleStep(c: Creature, state: string, index: number, t: number, hip: number, crouch: number): number {
  if (crouch > 0.1 || state === 'rest' || state === 'charge' || state === 'run' || state === 'roar') return 0;
  const period = state === 'alert' ? 3.2 : 9, p = ((t / period) + index * 0.27 + c.seed * 0.137) % 1;
  return p < 0.08 ? 0.09 * hip * Math.sin(Math.PI * p / 0.08) : 0;
}

function poseQuad(c: Creature, rig: Quadruped, t: number, blend: number, delta: number, elapsed: number): void {
  const kind = c.kind, set = gaitSets[gaitOf[kind] ?? 'light'], post = postureOf(kind), hip = rig.stand;
  // Turning on the spot is walking too: the feet shuffle round (`turnPose`), the neck bends into the turn and the tail swings against it.
  const turn = turnPose({ yawRate: c.yawRate, speed: c.speed, length: rig.stand * 2 });
  const moving = c.speed > 0.08 || (turn.pivot && c.state !== 'rest' && c.state !== 'groomed');
  const running = c.speed > 4.2 || c.state === 'charge', trotting = !running && c.speed > 2.0;
  const gait = running ? set.gallop : trotting ? set.trot : set.walk;
  // A planted foot must stay within reach of the hip, or it hangs in the air: the stride is capped by the leg length, and the body sinks as the legs spread (below).
  const legLength = Math.min(...rig.legs.map(leg => leg.a + leg.b)) - 0.004, lift = Math.max(gait.lift, turn.pivot ? 0.1 : 0) * hip;
  const stride = Math.min(turn.pivot ? Math.max(gait.stride * turn.stepScale, 0.45) * hip : gait.stride * hip, 1.2 * legLength);
  let neck = 0.05, pitch = 0, yaw = 0, jaw = 0, tail = 0;
  const calling = elapsed - c.callAt < 1.1;
  switch (c.state) {
    case 'graze': case 'browse': {
      [neck, pitch] = post.graze; neck += Math.sin(t * 0.8) * 0.05; yaw = Math.sin(t * 0.3) * 0.15; if (c.state === 'browse' && (kind === 'kudu')) { neck = 0.1; pitch = 0.1; }
      if (kind === 'elephant' || kind === 'elephant-calf') {
        const elephantCycle = ((t * 0.16) % 1);
        if (c.state === 'browse') {
          // Reaching up with the trunk, pulling a branch down with a few tugs, then drawing it to the mouth and chewing.
          const reach = smooth(elephantCycle, 0.0, 0.25) * (1 - smooth(elephantCycle, 0.55, 0.7)), tug = reach * Math.max(0, Math.sin(t * 4.2)) * (elephantCycle < 0.5 ? 1 : 0);
          neck = 0.15 - 0.45 * reach + tug * 0.12; pitch = 0.05 - 0.3 * reach + tug * 0.18; yaw = Math.sin(t * 0.3) * 0.1; jaw = 0.07 * (0.5 + 0.5 * Math.sin(t * 5)) * smooth(elephantCycle, 0.65, 0.75);
        } else {
          // Grass is torn up with the trunk: head low and sweeping, then up to the mouth, chewing, then down again.
          const down = 1 - smooth(elephantCycle, 0.55, 0.62) * (1 - smooth(elephantCycle, 0.85, 0.95)), sweep = Math.sin(t * 0.9) * 0.2 * down;
          neck = post.graze[0] * (0.55 + 0.45 * down) + Math.sin(t * 2.6) * 0.03 * down; pitch = post.graze[1] * (0.4 + 0.6 * down); yaw = sweep; jaw = down < 0.6 ? 0.07 * (0.5 + 0.5 * Math.sin(t * 5)) : 0;
        }
      } else if (c.state === 'browse' && kind === 'giraffe') {
        // Reaching up into the crown: the neck is raised and the jaw works side to side on a mouthful of leaves.
        neck = -0.14 + Math.sin(t * 0.5) * 0.06; pitch = -0.04; yaw = Math.sin(t * 0.37) * 0.2; jaw = 0.06 * (0.5 + 0.5 * Math.sin(t * 5));
      } else if (!c.group.members.some(other => other !== c && other.state === 'alert') && kind !== 'hippo') {
        // Every so often the head comes up from the grass, turns to look about and chews, then goes down again.
        const cycle = ((t + c.seed * 3) / (11 + c.seed % 7)) % 1, up = cycle < 0.22 ? Math.sin(Math.PI * cycle / 0.22) : 0;
        if (up > 0) { neck += (post.alert[0] - neck) * up; pitch += (post.alert[1] - pitch) * up; yaw += Math.sin(t * 1.3) * 0.5 * up; jaw = 0.06 * (0.5 + 0.5 * Math.sin(t * 6)) * up; tail += post.tailUp * 0.2 * up; }
      }
      break;
    }
    case 'groom': [neck, pitch] = post.graze; neck = 0.7 + Math.sin(t * 0.9) * 0.1; pitch = 0.4; yaw = Math.sin(t * 0.6) * 0.3; break;
    case 'groomed': [neck, pitch] = post.rest; neck = 0.3; yaw = 0.35 + Math.sin(t * 0.3) * 0.1; break;
    case 'dash': neck = 0.0; pitch = -0.05; tail = post.tailUp; break;
    case 'play': neck = 0.1; pitch = 0.0; yaw = Math.sin(t * 5) * 0.4; jaw = 0.1 * (0.5 + 0.5 * Math.sin(t * 8)); tail = post.tailUp; break;
    case 'climb': neck = -0.2 + Math.sin(t * 1.1) * 0.1; pitch = -0.1; yaw = Math.sin(t * 0.8) * 0.4; break;
    case 'leap': neck = -0.1; pitch = -0.1; tail = post.tailUp; break;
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
  yaw += (c.turnLead ?? 0) * 0.95;
  c.head += (neck - c.head) * blend; c.headYaw += (yaw - c.headYaw) * Math.min(1, delta * 8);
  rig.neck.rotation.x = c.head; rig.head.rotation.x += (pitch - rig.head.rotation.x) * blend; rig.head.rotation.y = c.headYaw; rig.neck.rotation.y = c.headYaw * 0.3;
  rig.jaw.rotation.x += (jaw - rig.jaw.rotation.x) * Math.min(1, delta * 12);
  const mouth = rig.head.userData.mouth as THREE.Object3D[] | undefined, open = rig.jaw.rotation.x > 0.08;
  if (mouth) for (const part of mouth) part.visible = open;
  const seam = rig.head.userData.seam as THREE.Material | undefined; if (seam) seam.visible = !open;
  rig.tail.rotation.x += (tail - rig.tail.rotation.x) * blend; rig.tail.rotation.y = Math.sin(t * 2.1) * (c.state === 'run' ? 0.05 : 0.15) + Math.sin(t * 11) * 0.35 * Math.pow(Math.max(0, Math.sin(t * 0.41 + 1.3)), 12);
  if (moving) c.phase = (c.phase + (turn.pivot ? delta * turn.phaseRate : delta * Math.max(c.speed, 0.4) * gait.duty / stride)) % 1;
  rig.tail.rotation.y += turn.tailSwing; rig.neck.rotation.y += turn.neckBend;
  const bound = running ? Math.abs(Math.sin(c.phase * TAU)) * 0.1 * hip : 0;
  // Resting animals settle onto their bellies: the hips drop and the legs fold under them.
  const targetCrouch = (c.state === 'groom' && !moving) ? 0.55 : c.state === 'groomed' ? 0.85 : c.state === 'rest' || c.state === 'perch' || c.state === 'watch' ? (c.crouch > 0.01 || c.group.style === 'cat' || c.group.style === 'sentry' ? Math.max(c.crouch, 0.6) : 0.0) : 0;
  const drop = (c.state === 'graze' || c.state === 'browse' ? 0.03 * hip : 0) + targetCrouch * 0.38 * hip;
  rig.body.position.y = hip + bound - drop;
  rig.body.rotation.x = c.state === 'graze' ? 0.06 : running ? Math.sin(c.phase * TAU) * 0.07 + (c.state === 'charge' ? 0.05 : 0) : 0;
  // Where each foot goes this frame; the body is then lowered until every planted foot can reach the ground.
  const targets = rig.legs.map((leg, index) => {
    let targetZ = leg.origin.z, liftNow = 0, planted = true;
    if (moving) {
      // Pivoting: the feet of the two sides travel in opposite directions (the outer ones further), so the body turns on them instead of the feet sliding.
      const u = (c.phase + gait.offsets[index]) % 1, dir = turn.pivot ? Math.sign(leg.origin.x || 1) * Math.sign(c.yawRate) * (index % 2 === (c.yawRate > 0 ? 1 : 0) ? 1 : 0.65) : 1, half = stride / 2 * Math.abs(dir), way = Math.sign(dir) || 1;
      if (u < gait.duty) targetZ = leg.origin.z + way * (half - 2 * half * (u / gait.duty));
      else { const s = (u - gait.duty) / (1 - gait.duty); targetZ = leg.origin.z + way * (-half + 2 * half * s); liftNow = lift * Math.sin(Math.PI * s); planted = liftNow < 0.004; }
    } else if (targetCrouch > 0.1) {
      // Lying down: the forelegs stretch forward, the hind legs tuck.
      targetZ = leg.origin.z + (leg.front ? 0.25 * hip : -0.05 * hip) * targetCrouch;
    }
    if (c.state === 'groom' && !moving && leg.front) {
      // The groomer parts the fur with one hand while the other is held ready: the forelegs lift and sweep in turns.
      const stroke = 0.5 + 0.5 * Math.sin(t * 3 + (index % 2) * Math.PI);
      targetZ = leg.origin.z + (0.12 + 0.2 * stroke) * hip; liftNow = (0.2 + 0.15 * stroke) * hip; planted = false;
    }
    const fidget = moving || c.state === 'groom' ? 0 : idleStep(c, state(c), index, t, hip, targetCrouch);
    return { targetZ, liftNow: liftNow + fidget, planted };
  });
  if (moving) for (const [index, target] of targets.entries()) {
    if (!target.planted) continue;
    const leg = rig.legs[index], dz = target.targetZ - leg.origin.z;
    rig.body.position.y = Math.min(rig.body.position.y, Math.sqrt(Math.max(0, legLength * legLength - dz * dz)) - leg.origin.y);
  }
  const bodyY = rig.body.position.y;
  if (!moving && c.state !== 'rest') rig.body.rotation.z += ((Math.sin(t * 0.21) * 0.012 * (c.state === 'alert' ? 2 : 1)) - rig.body.rotation.z) * blend;
  else rig.body.rotation.z += (0 - rig.body.rotation.z) * blend;
  if (c.state === 'play' && !moving) { rig.body.rotation.x = -0.35; rig.body.rotation.z = Math.sin(t * 7) * 0.4; }
  rig.legs.forEach((leg, index) => placeLeg(leg, targets[index].targetZ, targets[index].liftNow - bodyY, moving ? -0.1 * Math.cos((c.phase + gait.offsets[index]) * TAU) : 0));
  if (c.scene) poseSceneQuad(c, rig, hip, elapsed);
}

/** What a scripted scene adds on top of the ordinary pose (see `savanna-scenes.ts`): an open or shut jaw, a head held low, a kick of the hind legs, a pawing foreleg, a lame one. */
function poseSceneQuad(c: Creature, rig: Quadruped, hip: number, elapsed: number): void {
  const tag = c.scene!, bodyY = rig.body.position.y;
  if (tag.jaw !== undefined) { rig.jaw.rotation.x = tag.jaw; const mouth = rig.head.userData.mouth as THREE.Object3D[] | undefined; if (mouth) for (const part of mouth) part.visible = tag.jaw > 0.08; }
  if (tag.headLow !== undefined) { rig.neck.rotation.x = tag.headLow; rig.head.rotation.x = tag.headLow * 0.5; }
  if (tag.kick) {
    // Rear up on the forelegs and lash both hind legs back and up.
    rig.body.rotation.x = 0.32 * tag.kick;
    rig.legs.forEach(leg => { if (!leg.front) placeLeg(leg, leg.origin.z - 0.55 * hip * tag.kick!, 0.5 * hip * tag.kick! - bodyY, -0.6 * tag.kick!); });
  }
  if (tag.paw) {
    // A foreleg comes up to the muzzle and scrubs at it.
    const leg = rig.legs[0], scrub = Math.sin(elapsed * 14) * 0.5 + 0.5;
    placeLeg(leg, leg.origin.z + (0.25 + 0.1 * scrub) * hip, (0.55 + 0.1 * scrub) * hip * tag.paw - bodyY * 1, 0);
    rig.head.rotation.x += 0.2 * tag.paw; rig.head.rotation.z = Math.sin(elapsed * 14) * 0.15 * tag.paw;
  }
  if (tag.drag) {
    // A broken back: the hind legs trail behind, the rump sags to the ground and the forelegs haul.
    const low = rig.body.position.y - 0.3 * hip; rig.body.position.y = low; rig.body.rotation.x = 0.12;
    rig.legs.forEach((leg, index) => {
      if (leg.front) placeLeg(leg, leg.origin.z + 0.2 * hip * Math.sin(c.phase * TAU + index * Math.PI), Math.max(0, Math.cos(c.phase * TAU + index * Math.PI)) * 0.12 * hip - low, -0.2);
      else placeLeg(leg, leg.origin.z - 0.5 * hip, 0.04 * hip - low, -0.6);
    });
  }
  if (tag.limp) {
    const leg = rig.legs[tag.limp > 0 ? 3 : 0];
    placeLeg(leg, leg.origin.z + 0.05 * hip, 0.32 * hip - bodyY, 0.3); rig.body.position.y += Math.sin(c.phase * TAU * 2) * 0.012 * hip;
  }
}


function poseBird(c: Creature, rig: BustardRig, t: number, blend: number, delta: number, elapsed: number): void {
  if (c.kind === 'flamingo') { poseFlamingo(c, rig as SavannaBirdRig, t, blend, delta); return; }
  if (c.kind === 'shoebill') { poseShoebill(c, rig as SavannaBirdRig, t, blend, delta); return; }
  const running = c.state === 'run' || c.state === 'charge', turn = turnPose({ yawRate: c.yawRate, speed: c.speed, length: rig.stand * 1.5 }), moving = c.speed > 0.08 || (turn.pivot && c.state !== 'rest');
  const stride = (running ? 0.9 : 0.4) * rig.stand * (c.kind.startsWith('ostrich') ? 1.6 : 1) * (turn.pivot ? Math.max(0.5, turn.stepScale) : 1), duty = running ? 0.4 : 0.6, lift = (running ? 0.2 : 0.08) * rig.stand;
  let neck = 0.1, pitch = 0, yaw = Math.sin(t * 0.5) * 0.25;
  const long = c.kind.startsWith('ostrich') || c.kind === 'secretary-bird';
  if (c.state === 'alert') { neck = long ? -0.2 : -0.32; pitch = 0.2; yaw = Math.sin(t * 0.8) * 0.35; }
  else if (c.state === 'graze' || c.state === 'feed') { const dip = Math.max(0, Math.sin(t * 1.6)); neck = (long ? 1.3 : 0.8) * dip + 0.1; pitch = 0.5 * dip; }
  else if (c.state === 'watch') { neck = -0.1; yaw = c.headYaw; }
  else if (running) { neck = long ? -0.1 : 0.05; pitch = 0.2; yaw = 0; }
  else if (moving) { neck = 0.1 + Math.sin(c.phase * TAU * 2) * 0.12; }
  yaw += (c.turnLead ?? 0) * 0.9;
  c.head += (neck - c.head) * blend; c.headYaw += (yaw - c.headYaw) * Math.min(1, delta * 10);
  rig.neck.rotation.x = c.head; rig.neck.rotation.y = c.headYaw * 0.5; rig.head.rotation.x += (pitch - rig.head.rotation.x) * blend; rig.head.rotation.y = c.headYaw * 0.5;
  rig.tail.rotation.x = running ? -0.1 : Math.sin(t * 0.6) * 0.03;
  if (moving) c.phase = (c.phase + (turn.pivot ? delta * turn.phaseRate : delta * Math.max(c.speed, 0.3) * duty / stride)) % 1;
  rig.tail.rotation.y = turn.tailSwing; rig.neck.rotation.y += turn.neckBend;
  rig.body.position.y = rig.stand + (moving ? Math.abs(Math.sin(c.phase * TAU)) * (running ? 0.06 : 0.012) * rig.stand : 0);
  rig.body.rotation.x = running ? 0.2 : c.state === 'graze' || c.state === 'feed' ? 0.12 * Math.max(0, Math.sin(t * 1.6)) : 0;
  const bodyY = rig.body.position.y;
  rig.legs.forEach((leg, index) => {
    let targetZ = leg.origin.z, liftNow = 0;
    if (moving) {
      const u = (c.phase + index * 0.5) % 1, half = stride / 2, way = turn.pivot ? Math.sign(leg.origin.x || 1) * Math.sign(c.yawRate) : 1;
      if (u < duty) targetZ = leg.origin.z + way * (half - stride * (u / duty));
      else { const s = (u - duty) / (1 - duty); targetZ = leg.origin.z + way * (-half + stride * s); liftNow = lift * Math.sin(Math.PI * s); }
    }
    placeLeg(leg, targetZ, liftNow - bodyY, 0);
  });
  void elapsed;
}

/**
 * Flamingos: wading with high steps, feeding with the head upside down at the bottom and sweeping from side to side while one foot stamps, standing on one
 * leg or two, asleep on one leg with the neck folded back and the head laid on the back, and in flight with the neck stretched out, the legs trailing and the wings beating.
 */
function poseFlamingo(c: Creature, rig: SavannaBirdRig, t: number, blend: number, delta: number): void {
  const flying = c.state === 'fly', sleeping = c.state === 'rest', feeding = c.state === 'feed' || c.state === 'graze', watching = c.state === 'watch' || c.state === 'alert';
  const turn = turnPose({ yawRate: c.yawRate, speed: c.speed, length: 1.2 }), moving = (c.speed > 0.08 || (turn.pivot && !sleeping)) && !flying, stand = rig.stand, stride = 0.5 * stand * (turn.pivot ? Math.max(0.5, turn.stepScale) : 1), duty = 0.6, lift = 0.17 * stand, chain = rig.neckChain ?? [rig.neck];
  if (moving) c.phase = (c.phase + (turn.pivot ? delta * turn.phaseRate : delta * Math.max(c.speed, 0.3) * duty / stride)) % 1;
  if (flying) c.phase = (c.phase + delta * 2.6) % 1;
  // The neck: three joints plus the head.
  let n: number[] = [0.1, 0, 0], pitch = 0.1, yaw = Math.sin(t * 0.4) * 0.3, headRoll = 0;
  if (flying) { n = [1.15, -0.3, -0.2]; pitch = -0.2; yaw = 0; }
  else if (sleeping) { n = [-0.5, 1.7, 1.5]; pitch = 0.4; yaw = 2.6; headRoll = 0.3; }
  else if (feeding) {
    const dip = 0.8 + 0.2 * Math.sin(t * 0.5), raise = Math.max(0, Math.sin(t * 0.23 + c.seed)) > 0.93 ? 0.2 : 1;
    n = [1.75 * dip * raise, 0.35 * dip * raise, 0.1 * dip * raise]; pitch = 0.8; yaw = Math.sin(t * 1.9) * 0.9 * raise;
  } else if (watching) { n = [-0.2, 0.05, 0]; pitch = 0.15; yaw = Math.sin(t * 0.8) * 0.5; }
  else if (moving) { n = [0.05 + Math.sin(c.phase * TAU * 2) * 0.12, 0, 0]; }
  yaw += (c.turnLead ?? 0) * 0.9;
  const ease = Math.min(1, delta * (sleeping || flying ? 3 : 6));
  chain.forEach((bone, index) => { bone.rotation.x += ((n[index] ?? 0) - bone.rotation.x) * ease; });
  c.head = chain[0].rotation.x; c.headYaw += (yaw - c.headYaw) * Math.min(1, delta * 8);
  chain[0].rotation.y = c.headYaw * 0.3; rig.head.rotation.x += (pitch - rig.head.rotation.x) * blend; rig.head.rotation.y = c.headYaw * 0.6; rig.head.rotation.z += (headRoll - rig.head.rotation.z) * blend;
  rig.tail.rotation.x = flying ? -0.2 : Math.sin(t * 0.6) * 0.03;
  const wingBeat = rig.wings;
  if (wingBeat) wingBeat.forEach((wing, index) => { wing.visible = flying; const side = index ? 1 : -1; wing.rotation.z = side * (Math.sin(c.phase * TAU) * 0.8 + 0.1); wing.rotation.y = -side * Math.cos(c.phase * TAU) * 0.15; });
  // Body and legs.
  rig.body.position.y = stand + (moving ? Math.abs(Math.sin(c.phase * TAU)) * 0.012 * stand : 0) - (sleeping ? 0.01 * stand : 0);
  rig.body.rotation.x += (((feeding && !moving) ? 0.2 : flying ? -0.05 : 0) - rig.body.rotation.x) * blend;
  const bodyY = rig.body.position.y, legTop = Math.min(...rig.legs.map(leg => leg.a + leg.b));
  // Which leg is tucked up: the sleepers and some of the watchers stand on one, changing foot every minute or so.
  const oneLeg = !flying && !moving && (sleeping || (watching && ((t * 0.04 + c.seed * 0.3) % 1) < 0.65)), tucked = Math.floor(t / (45 + c.seed % 25) + c.seed) % 2;
  rig.legs.forEach((leg, index) => {
    if (flying) {
      // Legs trail straight out behind, a touch below the line of the body, and ride the wingbeat: the thighs bob a little and the feet, lagging, droop and swing.
      const beat = c.phase * TAU - index * 0.5;
      placeLeg(leg, leg.origin.z - (0.9 + 0.03 * Math.sin(beat - 0.6)) * legTop, leg.origin.y - (0.3 + 0.06 * Math.sin(beat - 0.9)) * legTop, 0.55 + 0.25 * Math.sin(beat - 1.4)); return;
    }
    let targetZ = leg.origin.z, liftNow = 0;
    if (moving) {
      const u = (c.phase + index * 0.5) % 1, half = stride / 2, way = turn.pivot ? Math.sign(leg.origin.x || 1) * Math.sign(c.yawRate) : 1;
      if (u < duty) targetZ = leg.origin.z + way * (half - stride * (u / duty));
      else { const s = (u - duty) / (1 - duty); targetZ = leg.origin.z + way * (-half + stride * s); liftNow = lift * Math.sin(Math.PI * s); }
    } else if (oneLeg && index === tucked) { placeLeg(leg, leg.origin.z - 0.04, 0.55 * legTop - bodyY, 0.5); return; }
    else if (feeding) {
      // Stirring the mud: one foot is lifted and stamped down again every few seconds.
      const turn = ((t / 2.6) + index * 0.5 + c.seed) % 1; if (turn < 0.2) liftNow = 0.1 * stand * Math.sin(Math.PI * turn / 0.2);
    }
    placeLeg(leg, targetZ, liftNow - bodyY, 0);
  });
}

/**
 * The shoebill: long spells of stillness with the huge bill pointing down at the water, slow high steps, bill-clattering (the head shakes quickly), preening
 * (the bill is drawn along the breast and wing), a sudden lunge at a fish, and a slow heavy flight with the neck drawn back, the legs trailing and deep wingbeats.
 * The body never rolls or pitches here: only the neck, head, legs and wings move.
 */
function poseShoebill(c: Creature, rig: SavannaBirdRig, t: number, blend: number, delta: number): void {
  const flying = c.state === 'fly', preening = c.state === 'rest', feeding = c.state === 'feed', alert = c.state === 'alert' || c.state === 'roar', stalking = c.state === 'walk';
  const turn = turnPose({ yawRate: c.yawRate, speed: c.speed, length: 1.4 }), moving = (c.speed > 0.08 || (turn.pivot && !preening)) && !flying, stand = rig.stand, running = c.speed > 1.5, stride = (running ? 0.7 : 0.35) * stand * (turn.pivot ? Math.max(0.5, turn.stepScale) : 1), duty = running ? 0.45 : 0.75, lift = (running ? 0.22 : 0.16) * stand, chain = rig.neckChain ?? [rig.neck];
  if (moving) c.phase = (c.phase + (turn.pivot ? delta * turn.phaseRate : delta * Math.max(c.speed, 0.25) * duty / stride)) % 1;
  if (flying) c.phase = (c.phase + delta * 1.25) % 1;
  let n: number[] = [0.1, 0.05, 0], pitch = 0.35, yaw = Math.sin(t * 0.12) * 0.25, headShake = 0, speed = 5;
  if (flying) { n = [0.55, -0.55, 0.45]; pitch = 0.55; yaw = 0; speed = 3; }
  else if (alert) { n = [-0.1, 0.05, 0]; pitch = 0.25; yaw = Math.sin(t * 0.7) * 0.25; }
  else if (preening) { n = [0.7, 0.55, 0.5]; pitch = 0.7; yaw = (c.seed % 2 < 1 ? 1 : -1) * (1.0 + Math.sin(t * 2.2) * 0.12); speed = 3; }
  else if (feeding) {
    // Motionless over the water, then a lunge: the head drops in a fraction of a second, stays down a moment, and comes slowly up.
    const cycle = ((t + c.seed * 4) % 28) / 28;
    if (cycle > 0.78 && cycle < 0.8) { n = [1.15, 0.55, 0.35]; pitch = 1.0; speed = 18; }
    else if (cycle >= 0.8 && cycle < 0.86) { n = [1.15, 0.55, 0.35]; pitch = 1.0; speed = 8; }
    else { n = [0.5, 0.25, 0.1]; pitch = 0.6; speed = 3; }
    yaw = Math.sin(t * 0.2) * 0.1;
  } else if (stalking) { n = [0.45, 0.2, 0.1]; pitch = 0.55; yaw = Math.sin(t * 0.4) * 0.1; speed = 3; }
  else {
    // Standing: every so often the bill is clattered (a burst of fast head shaking).
    const clatter = ((t * 0.04 + c.seed * 0.17) % 1) < 0.045; if (clatter) headShake = Math.sin(t * 28) * 0.12;
    yaw += (c.turnLead ?? 0) * 0.5;
  }
  yaw += (c.turnLead ?? 0) * 0.9;
  const ease = Math.min(1, delta * speed);
  chain.forEach((bone, index) => { bone.rotation.x += ((n[index] ?? 0) - bone.rotation.x) * ease; });
  c.head = chain[0].rotation.x; c.headYaw += (yaw - c.headYaw) * Math.min(1, delta * 4);
  chain[0].rotation.y = c.headYaw * 0.3; rig.head.rotation.x += (pitch + headShake - rig.head.rotation.x) * Math.min(1, delta * (headShake ? 30 : speed)); rig.head.rotation.y = c.headYaw * 0.6; rig.head.rotation.z = 0;
  rig.tail.rotation.x = flying ? -0.15 : 0;
  rig.wings?.forEach((wing, index) => {
    wing.visible = flying; const side = index ? 1 : -1, ph = c.phase * TAU, flap = Math.sin(ph), rise = Math.cos(ph);
    wing.rotation.z = side * (flap * 0.7 + 0.12); wing.rotation.y = -side * rise * 0.12;
    const joints = wing.userData as { elbow?: THREE.Object3D; wrist?: THREE.Object3D; primaries?: THREE.Object3D[]; secondaries?: THREE.Object3D[] };
    if (!joints.elbow || !joints.wrist) return;
    // Elbow and wrist trail the shoulder: the hand bends down on the upstroke (the wing partly folds) and straightens, tips lagging up, on the downstroke.
    joints.elbow.rotation.z = -rise * 0.22 - 0.04; joints.wrist.rotation.z = -rise * 0.55 - 0.08 - Math.max(0, rise) * 0.2; joints.wrist.rotation.x = rise * 0.12;
    // The primaries close up on the upstroke and splay wide, fingered, on the downstroke.
    const spread = 1 - 0.32 * Math.max(0, rise) + 0.12 * Math.max(0, -rise);
    joints.primaries?.forEach(feather => { feather.rotation.y = feather.userData.base * spread; feather.rotation.x = rise * 0.05 * (feather.userData.base + 0.2); });
    joints.secondaries?.forEach(feather => { feather.rotation.y = feather.userData.base * (1 - 0.1 * Math.max(0, rise)); });
  });
  rig.body.position.y = stand + (moving && !flying ? Math.abs(Math.sin(c.phase * TAU)) * 0.01 * stand : 0);
  rig.body.rotation.x = 0; rig.body.rotation.z = 0;
  const bodyY = rig.body.position.y, legTop = Math.min(...rig.legs.map(leg => leg.a + leg.b));
  // Weight shifts while standing: one foot is lifted a little and put down again, a minute apart.
  rig.legs.forEach((leg, index) => {
    if (flying) {
      // Legs trail straight out behind, a touch below the line of the body, and ride the wingbeat: the thighs bob a little and the feet, lagging, droop and swing.
      const beat = c.phase * TAU - index * 0.5;
      placeLeg(leg, leg.origin.z - (0.9 + 0.03 * Math.sin(beat - 0.6)) * legTop, leg.origin.y - (0.3 + 0.06 * Math.sin(beat - 0.9)) * legTop, 0.55 + 0.25 * Math.sin(beat - 1.4)); return;
    }
    let targetZ = leg.origin.z, liftNow = 0;
    if (moving) {
      const u = (c.phase + index * 0.5) % 1, half = stride / 2, way = turn.pivot ? Math.sign(leg.origin.x || 1) * Math.sign(c.yawRate) : 1;
      if (u < duty) targetZ = leg.origin.z + way * (half - stride * (u / duty));
      else { const s2 = (u - duty) / (1 - duty); targetZ = leg.origin.z + way * (-half + stride * s2); liftNow = lift * Math.sin(Math.PI * s2); }
    } else { const p = ((t / 40) + index * 0.5 + c.seed * 0.1) % 1; if (p < 0.06) liftNow = 0.1 * stand * Math.sin(Math.PI * p / 0.06); }
    placeLeg(leg, targetZ, liftNow - bodyY, 0);
  });
}

const bends = new WeakMap<Creature, number>();
function poseCroc(c: Creature, holder: Extract<Rig, { type: 'croc' }>, t: number, delta: number, elapsed: number, waterY?: number): void {
  const rig = holder.rig, swimming = c.state === 'swim' || c.state === 'lurk' || c.state === 'lunge' || (c.state === 'walk' && waterY !== undefined);
  const speed = c.speed;
  // Turning: the body bends into the turn like a bow (the tail trails on the outside of the arc), the tail sweeps harder and the legs paddle or step even when the croc barely advances.
  const turn = Math.abs(c.yawRate), turning = turn > 0.1, stepping = speed > 0.05 || turning;
  if (stepping) c.phase = (c.phase + delta * (0.4 + speed * 1.2 + Math.min(turn, 1.6) * 0.9)) % 1;
  const amp = (swimming ? 0.22 : 0.12) * Math.min(1, speed * 1.4 + (c.state === 'lunge' ? 1 : 0.0) + Math.min(0.8, turn * 0.7)) + (swimming ? 0.04 : 0.0), n = rig.spine.length;
  const bend = THREE.MathUtils.clamp(c.yawRate * 0.45 + (c.turnLead ?? 0) * 0.6, -1.1, 1.1);
  const bendNow = (bends.get(c) ?? 0) + (bend - (bends.get(c) ?? 0)) * Math.min(1, delta * 6);
  bends.set(c, bendNow);
  rig.spine.forEach((bone, index) => { bone.rotation.y = Math.sin(c.phase * TAU - index * 0.85) * amp * (0.3 + index / n) - bendNow * (index + 1) / (n * (n + 1) / 2) * 1.6; });
  // The jaw: open for basking (the scan's own pose), shut when swimming, wide for the lunge.
  const open = c.state === 'bask' ? c.jaw : c.state === 'lunge' ? 1 : c.animal.warning ? 0.6 + 0.4 * Math.sin(elapsed * 6) : 0;
  rig.jaw.rotation.x = holder.jawClosed * (1 - open);
  rig.legs.forEach((leg, index) => { const stroke = Math.sin(c.phase * TAU * 2 + (index % 2 ? Math.PI : 0) + (index > 1 ? Math.PI / 2 : 0)); leg.rotation.x = swimming ? 0.6 + (stepping ? stroke * 0.35 : 0) : stroke * (stepping ? 0.5 : 0); });
  void t;
}
/**
 * The aardvark: sniffing along with its snout to the ground, then at a termite mound first digging (the forelegs scrape in turns, the body rocks) and then
 * licking: the snout is pressed to the hole and the long tongue darts in and out in rapid bursts, ears swivelling back. `c.stalk` is the feeding clock.
 */
function poseAardvark(c: Creature, rig: AardvarkRig, t: number, delta: number, elapsed: number): void {
  const turn = turnPose({ yawRate: c.yawRate, speed: c.speed, length: 1.3 }), running = c.state === 'run' || c.speed > 3.2, feeding = c.state === 'feed', moving = c.speed > 0.08 || (turn.pivot && !feeding);
  if (moving) c.phase = (c.phase + (turn.pivot ? delta * turn.phaseRate : delta * Math.max(c.speed, 0.4) * 0.62 / (0.5 * (running ? 1.6 : 1)))) % 1;
  const digging = feeding && c.stalk < 5.5, licking = feeding && c.stalk >= 5.5;
  let neck = 0.3, head = 0.25, yaw = Math.sin(t * 0.5) * 0.15, tongue = 0, earBack = 0;
  if (running) { neck = 0.05; head = 0.1; yaw = 0; earBack = 1; }
  else if (c.state === 'alert') { neck = -0.15; head = -0.05; yaw = Math.sin(t * 0.9) * 0.25; earBack = -0.4; }
  else if (digging) { neck = 0.75; head = 0.55; yaw = Math.sin(t * 1.3) * 0.1; earBack = 0.6; }
  else if (licking) {
    // Snout at the hole; the tongue shoots out in bursts of quick flicks with short rests between.
    neck = 0.55; head = 0.5 + Math.sin(t * 9) * 0.03; yaw = Math.sin(t * 0.7) * 0.05; earBack = 0.9;
    const cycle = (c.stalk - 5.5) % 3.2, burst = cycle < 2.3 ? 1 : 0, flick = Math.abs(Math.sin(cycle * 11));
    tongue = burst ? 0.25 + 0.75 * flick : 0.1 + 0.05 * Math.sin(t * 3);
  } else if (moving) { neck = 0.65 + Math.sin(c.phase * TAU * 2) * 0.06; head = 0.35; yaw = Math.sin(t * 1.1) * 0.28; }
  else { neck = 0.5; head = 0.3; yaw = Math.sin(t * 0.6) * 0.3; }
  const blend = Math.min(1, delta * 7);
  c.head += (neck - c.head) * blend; c.headYaw += (yaw - c.headYaw) * Math.min(1, delta * 6);
  rig.neck.rotation.x = c.head; rig.neck.rotation.y = c.headYaw * 0.4; rig.head.rotation.x += (head - rig.head.rotation.x) * blend; rig.head.rotation.y = c.headYaw * 0.6;
  // The tongue's length in metres, up to about 0.32 m beyond the muzzle (the animal's own scale).
  const length = tongue * 0.34, current = rig.tongue.scale.z;
  rig.tongue.scale.z += (Math.max(0.001, length) - current) * Math.min(1, delta * 30); rig.tongue.visible = rig.tongue.scale.z > 0.012;
  rig.tongue.rotation.y = Math.sin(t * 7) * 0.05; rig.tongue.rotation.x = Math.sin(t * 8.3) * 0.04;
  rig.ears.forEach((ear, index) => { const side = index ? 1 : -1; ear.rotation.x += ((-0.35 + earBack * 0.8 + Math.sin(t * 1.7 + index) * 0.04) - ear.rotation.x) * blend; ear.rotation.z += ((-side * 0.45 + side * earBack * 0.15) * -1 - ear.rotation.z) * blend; });
  rig.tail.rotation.x += ((running ? 0.2 : -0.05) - rig.tail.rotation.x) * blend; rig.tail.rotation.y = Math.sin(t * 1.4) * 0.12;
  // Body: a steady plod, bobbing and rolling as it goes; at the mound it rocks forward with each dig.
  const dig = digging ? Math.sin(c.stalk * 7.5) : 0;
  rig.body.position.y = rig.stand + (moving ? Math.abs(Math.sin(c.phase * TAU * 2)) * (running ? 0.07 : 0.015) : 0) - (feeding ? 0.05 : 0);
  rig.body.rotation.x = digging ? 0.1 + Math.max(0, dig) * 0.07 : licking ? 0.06 : running ? Math.sin(c.phase * TAU * 2) * 0.06 : 0;
  rig.body.rotation.z = moving && !running ? Math.sin(c.phase * TAU) * 0.035 : 0;
  rig.legs.forEach((leg, index) => {
    const diagonal = index === 0 || index === 3 ? 0 : 0.5;
    if (digging && leg.front) {
      // The forelegs scrape in turn: reach out, rake back and down toward the body.
      const stroke = Math.sin(c.stalk * 7.5 + (leg.side > 0 ? 0 : Math.PI));
      leg.pivot.rotation.x = -0.55 + stroke * 0.65; leg.claws.rotation.x = 0.4 - stroke * 0.3;
    } else if (moving) { leg.pivot.rotation.x = Math.sin((c.phase + diagonal) * TAU) * (running ? 0.85 : 0.42) * (turn.pivot ? Math.sign(leg.side || 1) * Math.sign(c.yawRate) : 1); leg.claws.rotation.x = 0; }
    else { leg.pivot.rotation.x += (0 - leg.pivot.rotation.x) * blend; leg.claws.rotation.x = 0; }
    // Planted legs must not sink below the ground: lift the swinging foot a little.
    leg.pivot.position.y = -0.02 + (moving ? Math.max(0, Math.cos((c.phase + diagonal) * TAU)) * 0.02 : 0);
  });
  void elapsed;
}
export { smooth as poseSmooth };
