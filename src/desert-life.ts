import * as THREE from 'three';
import { placeLeg } from './highland-models';
import { createBeetle, createBurrow, createCamel, createLizard, createScorpion, createSuslik, createTarantula, isCamel, isScorpion } from './desert-models';
import type { CamelKind, CamelRig, CrawlerRig, DesertCreature, LizardRig, ScorpionKind, ScorpionRig, SuslikRig } from './desert-models';
import type { DesertSound } from './desert-voice';
import type { AnimalInstance } from './wildlife';

/**
 * The desert's fauna and its habits.
 *  - Camels (two Bactrian and one Bactrian calf, two dromedary and one dromedary calf) are not afraid of people. They walk in family groups, graze the dry scrub,
 *    lie down to rest; when a walker comes near they turn their heads, come over, sniff, sway their necks, chew and talk to one another.
 *  - Scorpions never run. A walker who comes too near is faced, the claws go up and the tail is swung in warning three times with a dry rustle;
 *    if the walker is still within sting range after the third swing the scorpion lunges and stings, and the walk is over. Walk away and it calms down.
 *  - Ground squirrels sit up on guard beside their burrows, whistle, and dive into the hole when a walker gets too close; monitors and agamas threaten, then run;
 *    tarantulas rear up; scarabs roll their dung balls; darkling beetles stand on their heads.
 */
export interface DesertField {
  ground(x: number, z: number): number;
  /** Open desert sand where an animal may stand. */
  walkable(x: number, z: number): boolean;
  /** A random point of open desert. */
  spot(random: () => number): { x: number; z: number };
}
export interface DesertHooks {
  /** Advances the 3-call warning of a flighty animal; true on the frame a call should sound. */
  advance(animal: AnimalInstance, distance: number, delta: number): boolean;
  /** A flighty animal's call (counts as a disturbance when `first`). */
  cry(animal: AnimalInstance, distance: number, first: boolean): void;
  sound(sound: DesertSound, distance: number, pitch?: number, volume?: number): void;
  discover(animal: AnimalInstance): void;
  /** A scorpion has stung the walker. */
  stung(kind: ScorpionKind): void;
}
export const desertPopulation: Record<DesertCreature, number> = {
  'bactrian-camel': 2, 'bactrian-calf': 1, dromedary: 2, 'dromedary-calf': 1,
  'scorpion-large': 4, scorpion: 5, 'scorpion-small': 4, monitor: 3, agama: 8, tarantula: 7, scarab: 6, 'darkling-beetle': 8, suslik: 14,
};
export const burrowCount = 20;
/** Scorpion threat: the walker is faced from `threat`; after the third swing a walker inside `strike` is stung. */
export const scorpionRanges: Record<ScorpionKind, { threat: number; strike: number; volume: number }> = {
  'scorpion-large': { threat: 3.4, strike: 2.0, volume: 1 }, scorpion: { threat: 2.9, strike: 1.8, volume: 0.7 }, 'scorpion-small': { threat: 2.2, strike: 1.5, volume: 0.45 },
};
export const scorpionSwings = 3, scorpionSwingTime = 1.15;

const TAU = Math.PI * 2;
const angleDifference = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const smoothstep = (value: number, from: number, to: number) => { const t = Math.min(1, Math.max(0, (value - from) / (to - from))); return t * t * (3 - 2 * t); };
function generator(seed: number): () => number {
  let state = (seed * 2654435761) >>> 0 || 1;
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
}
const turnToward = (heading: number, target: number, rate: number, delta: number) => heading + THREE.MathUtils.clamp(angleDifference(target, heading), -rate * delta, rate * delta);

interface Base { kind: DesertCreature; animal: AnimalInstance; x: number; z: number; y: number; heading: number; speed: number; timer: number; seed: number; phase: number; state: string; home: { x: number; z: number } }
export interface Camel extends Base {
  kind: CamelKind; rig: CamelRig; leader: Camel | null; slot: { x: number; z: number }; target: { x: number; z: number } | null; crouch: number; chew: number; headYaw: number; reach: number; lower: number; call: number; callAt: number; nextTalk: number; sniffUntil: number; adult: boolean; group: Camel[];
}
export interface Scorpion extends Base {
  kind: ScorpionKind; rig: ScorpionRig; spec: { threat: number; strike: number; volume: number }; swings: number; swingClock: number; lunge: number; stung: boolean; raise: number; calmUntil: number; legPhase: number;
}
export interface Critter extends Base { rig: LizardRig | CrawlerRig | SuslikRig; hide: number; burrow: number; fleeTarget?: { x: number; z: number }; sentinel: number; flick: number; calls: number }
export interface Burrow { x: number; z: number; y: number; mesh: THREE.Group; owner?: Critter }

export class DesertLife {
  readonly camels: Camel[] = [];
  readonly scorpions: Scorpion[] = [];
  readonly critters: Critter[] = [];
  readonly burrows: Burrow[] = [];
  readonly animals: AnimalInstance[] = [];
  private readonly random: () => number;
  private readonly group = new THREE.Group();
  private elapsed = 0;

  private readonly field: DesertField;
  constructor(parent: THREE.Object3D, field: DesertField, random: () => number) {
    this.field = field; this.random = random; this.group.name = 'desert-life'; parent.add(this.group);
    for (let index = 0; index < burrowCount; index++) this.addBurrow(index);
    this.spawnCamels();
    for (const kind of ['scorpion-large', 'scorpion', 'scorpion-small'] as const) for (let index = 0; index < desertPopulation[kind]; index++) this.spawnScorpion(kind, index);
    for (const kind of ['monitor', 'agama', 'tarantula', 'scarab', 'darkling-beetle', 'suslik'] as const) for (let index = 0; index < desertPopulation[kind]; index++) this.spawnCritter(kind, index);
  }

  private instance(kind: DesertCreature, mesh: THREE.Group, x: number, z: number): AnimalInstance {
    const animal: AnimalInstance = { kind, mesh, mood: 'idle', direction: new THREE.Vector3(0, 0, 1), phase: this.random() * 6, home: new THREE.Vector3(x, 0, z) };
    mesh.userData.animalKind = kind; this.group.add(mesh); this.animals.push(animal); return animal;
  }
  private pick(near?: { x: number; z: number }, radius = 0, minimum = 0): { x: number; z: number } {
    for (let attempt = 0; attempt < 120; attempt++) {
      const spot = near ? { x: near.x + (this.random() - 0.5) * 2 * radius, z: near.z + (this.random() - 0.5) * 2 * radius } : this.field.spot(this.random);
      if (this.field.walkable(spot.x, spot.z) && (!near || Math.hypot(spot.x - near.x, spot.z - near.z) >= minimum)) return spot;
    }
    return this.field.spot(this.random);
  }

  private addBurrow(index: number): void {
    const spot = this.pick(), mesh = createBurrow(index + 1); mesh.position.set(spot.x, this.field.ground(spot.x, spot.z), spot.z); mesh.rotation.y = this.random() * TAU; this.group.add(mesh);
    this.burrows.push({ x: spot.x, z: spot.z, y: mesh.position.y, mesh });
  }

  // --- Camels -------------------------------------------------------------------------------------------------------------

  private spawnCamels(): void {
    const families: CamelKind[][] = [['bactrian-camel', 'bactrian-camel', 'bactrian-calf'], ['dromedary', 'dromedary', 'dromedary-calf']];
    families.forEach((kinds, family) => {
      const centre = this.pick(), group: Camel[] = [];
      kinds.forEach((kind, index) => {
        const rig = createCamel(kind, family * 10 + index + 1), x = centre.x + (index - 1) * 3.4, z = centre.z + (index % 2) * 2.5, adult = !kind.endsWith('calf');
        const camel: Camel = {
          kind, animal: this.instance(kind, rig.root, x, z), rig, x, z, y: 0, heading: this.random() * TAU, speed: 0, timer: 2 + this.random() * 6, seed: this.random() * 50, phase: this.random(), state: 'stand', home: { x, z },
          leader: null, slot: { x: (index - 1) * 3.2, z: -2.2 - index }, target: null, crouch: 0, chew: 1, headYaw: 0, reach: 0, lower: 0, call: 0, callAt: -10, nextTalk: 4 + this.random() * 8, sniffUntil: 0, adult, group,
        };
        group.push(camel); this.camels.push(camel);
      });
      group.slice(1).forEach(camel => { camel.leader = group[0]; });
      group.forEach(camel => this.settleCamel(camel, centre));
    });
  }
  private settleCamel(camel: Camel, centre: { x: number; z: number }): void {
    const index = camel.group.indexOf(camel), spot = this.pick(centre, 5);
    Object.assign(camel, { x: spot.x + index * 0.01, z: spot.z, speed: 0, state: 'stand', timer: 2 + this.random() * 6, crouch: 0, target: null, heading: this.random() * TAU, headYaw: 0, reach: 0, lower: 0, call: 0 });
    camel.animal.mood = 'idle'; delete camel.animal.mesh.userData.discovered; this.poseCamel(camel, 0);
  }

  private updateCamel(camel: Camel, delta: number, viewer: THREE.Vector3, hooks: DesertHooks): void {
    const dx = viewer.x - camel.x, dz = viewer.z - camel.z, distance = Math.hypot(dx, dz), toViewer = Math.atan2(dx, dz);
    const lead = camel.leader ?? camel, curious = distance < 32 || (lead !== camel && Math.hypot(viewer.x - lead.x, viewer.z - lead.z) < 32);
    const mates = camel.group;
    if (distance < 18) hooks.discover(camel.animal);
    camel.timer -= delta;
    const resting = camel.state === 'rest', wanted = { x: camel.x, z: camel.z }; let desiredSpeed = 0, face = camel.heading, lookAtViewer = false;
    if (!lead.target && lead === camel && !curious && camel.state !== 'rest' && camel.timer <= 0) {
      // Leader picks a destination, a grazing spot or a rest.
      const roll = this.random();
      if (roll < 0.22) { camel.state = 'rest'; camel.timer = 14 + this.random() * 20; }
      else if (roll < 0.5) { camel.state = 'graze'; camel.timer = 6 + this.random() * 8; }
      else { camel.target = this.pick({ x: camel.x, z: camel.z }, 28, 8); camel.state = 'walk'; }
    }
    if (curious) {
      // Not afraid: they come over to look at the walker, stopping a few metres away to sway, chew and talk.
      const slotAngle = toViewer + Math.PI + (mates.indexOf(camel) - 1) * 0.55, hold = camel.adult ? 3.6 : 2.7;
      const stand = { x: viewer.x + Math.sin(slotAngle) * hold, z: viewer.z + Math.cos(slotAngle) * hold };
      const gap = Math.hypot(stand.x - camel.x, stand.z - camel.z);
      if (distance > hold + 0.6) { wanted.x = stand.x; wanted.z = stand.z; desiredSpeed = Math.min(1.7, 0.5 + gap * 0.18); face = Math.atan2(stand.x - camel.x, stand.z - camel.z); camel.state = 'approach'; }
      else if (distance < 2.3) { desiredSpeed = 0.5; face = toViewer + Math.PI; camel.state = 'back'; lookAtViewer = true; wanted.x = camel.x - dx; wanted.z = camel.z - dz; }
      else { camel.state = 'attend'; lookAtViewer = true; face = toViewer; camel.crouch = 0; }
      if (camel.state === 'approach' && gap < 1) camel.state = 'attend';
    } else if (camel.state === 'approach' || camel.state === 'attend' || camel.state === 'back') { camel.state = 'stand'; camel.timer = 1 + this.random() * 3; camel.target = null; }
    if (!curious) {
      if (lead === camel) {
        if (camel.state === 'walk' && camel.target) {
          const gap = Math.hypot(camel.target.x - camel.x, camel.target.z - camel.z);
          if (gap < 1.5) { camel.target = null; camel.state = 'stand'; camel.timer = 4 + this.random() * 8; }
          else { wanted.x = camel.target.x; wanted.z = camel.target.z; desiredSpeed = 1.15; face = Math.atan2(wanted.x - camel.x, wanted.z - camel.z); }
        }
      } else {
        // Followers stay at their place in the family; they rest and graze when the leader does.
        const sin = Math.sin(lead.heading), cos = Math.cos(lead.heading), px = lead.x + cos * camel.slot.x + sin * camel.slot.z, pz = lead.z - sin * camel.slot.x + cos * camel.slot.z, gap = Math.hypot(px - camel.x, pz - camel.z);
        if (lead.state === 'rest') { camel.state = 'rest'; }
        else if (gap > (camel.adult ? 2.2 : 1.4) || lead.state === 'walk') { if (camel.state === 'rest') camel.state = 'stand'; wanted.x = px; wanted.z = pz; desiredSpeed = Math.min(camel.adult ? 1.6 : 2.0, 0.4 + gap * 0.5); face = Math.atan2(px - camel.x, pz - camel.z); if (gap <= (camel.adult ? 1.4 : 0.8) && lead.state !== 'walk') desiredSpeed = 0; }
        else { if (camel.state === 'rest' || camel.state === 'walk') camel.state = lead.state === 'graze' ? 'graze' : 'stand'; face = lead.heading; }
      }
    }
    // Moving and turning: they step off when pointing roughly the right way, otherwise they pivot in place.
    const wantsRest = camel.state === 'rest' && !curious;
    camel.crouch += ((wantsRest ? 1 : 0) - camel.crouch) * Math.min(1, delta * (wantsRest ? 0.5 : 1.2));
    if (camel.crouch > 0.15) desiredSpeed = 0;
    const turnError = Math.abs(angleDifference(face, camel.heading));
    camel.heading = turnToward(camel.heading, face, camel.state === 'attend' ? 0.6 : 0.9, delta);
    const goal = desiredSpeed * (turnError > 0.9 ? 0 : 1 - smoothstep(turnError, 0.3, 0.9) * 0.6);
    camel.speed += (goal - camel.speed) * Math.min(1, delta * 1.5);
    if (camel.speed > 0.02) {
      const nx = camel.x + Math.sin(camel.heading) * camel.speed * delta, nz = camel.z + Math.cos(camel.heading) * camel.speed * delta;
      if (this.field.walkable(nx, nz)) { camel.x = nx; camel.z = nz; } else { camel.speed = 0; if (lead === camel) { camel.target = null; camel.state = 'stand'; camel.timer = 2; } }
    }
    // Talk: families call and answer; a camel that has just been spoken to replies.
    const standing = camel.speed < 0.3;
    if (curious && standing && this.elapsed >= camel.nextTalk && camel.state !== 'back') {
      const speaker = camel.callAt < 0 || this.elapsed - camel.callAt > 3;
      if (speaker) {
        camel.callAt = this.elapsed; camel.nextTalk = this.elapsed + 6 + this.random() * 9;
        const sound: DesertSound = camel.kind === 'dromedary' ? 'dromedary-groan' : camel.kind === 'dromedary-calf' || camel.kind === 'bactrian-calf' ? 'camel-calf' : camel.kind === 'bactrian-camel' ? 'bactrian-bleat' : 'camel-snort';
        hooks.sound(sound, distance, 1, 1);
        // Someone from the family answers a moment later.
        const reply = mates.filter(other => other !== camel).sort(() => this.random() - 0.5)[0];
        if (reply) reply.nextTalk = Math.min(reply.nextTalk, this.elapsed + 1.6 + this.random());
      }
    } else if (!curious && this.elapsed >= camel.nextTalk && standing && distance < 70) {
      camel.callAt = this.elapsed; camel.nextTalk = this.elapsed + 14 + this.random() * 22;
      hooks.sound(camel.kind.startsWith('dromedary') ? (camel.adult ? 'dromedary-groan' : 'camel-calf') : (camel.adult ? 'bactrian-bleat' : 'camel-calf'), distance, 1, 0.8);
    }
    // Sniffing: a camel that is close stretches its neck toward the walker, now and then.
    if (curious && camel.state === 'attend' && distance < 5 && this.elapsed >= camel.sniffUntil + 7 + camel.seed % 6) { camel.sniffUntil = this.elapsed + 2.6; hooks.sound('camel-snort', distance, camel.adult ? 1 : 1.3, 0.7); }
    // Head parameters.
    const sniffing = this.elapsed < camel.sniffUntil, calling = this.elapsed - camel.callAt < 1.6 && camel.callAt > 0;
    const targetYaw = lookAtViewer || (curious && distance < 32) ? THREE.MathUtils.clamp(angleDifference(toViewer, camel.heading), -1.1, 1.1) : Math.sin(this.elapsed * 0.25 + camel.seed) * 0.25;
    camel.headYaw += (targetYaw - camel.headYaw) * Math.min(1, delta * 2.2);
    camel.reach += ((sniffing ? 1 : calling ? 0.7 : 0) - camel.reach) * Math.min(1, delta * 2.4);
    const grazing = camel.state === 'graze' && camel.speed < 0.1 && !curious && camel.crouch < 0.1;
    camel.lower += ((grazing ? 1 : 0) - camel.lower) * Math.min(1, delta * 1.2);
    camel.call += ((calling ? 1 : 0) - camel.call) * Math.min(1, delta * 5);
    camel.chew = grazing || camel.state === 'attend' || camel.state === 'stand' || camel.state === 'rest' ? 1 : 0.4;
    this.poseCamel(camel, delta);
  }

  private poseCamel(camel: Camel, delta: number): void {
    const { rig } = camel, t = this.elapsed + camel.seed, moving = camel.speed > 0.12, fast = camel.speed > 1.35;
    const stride = (fast ? 1.3 : 0.9) * (camel.adult ? 1 : 0.62), duty = fast ? 0.55 : 0.68, lift = (fast ? 0.17 : 0.12) * (camel.adult ? 1 : 0.7);
    const offsets = fast ? [0, 0.5, 0, 0.5] : [0.25, 0.75, 0, 0.5];
    if (moving) camel.phase = (camel.phase + delta * camel.speed / stride) % 1;
    camel.y = this.field.ground(camel.x, camel.z);
    const bodyY = rig.stand - camel.crouch * (rig.stand - 0.55) + (moving ? Math.abs(Math.sin(camel.phase * TAU * 2)) * 0.015 : 0);
    rig.body.position.y = bodyY;
    rig.body.rotation.z = moving ? Math.sin(camel.phase * TAU) * (fast ? 0.045 : 0.02) : 0;
    rig.legs.forEach((leg, index) => {
      let targetZ = leg.origin.z, liftY = 0;
      if (moving && camel.crouch < 0.2) {
        const u = (camel.phase + offsets[index]) % 1, half = stride / 2;
        if (u < duty) targetZ = leg.origin.z + half - stride * (u / duty);
        else { const s = (u - duty) / (1 - duty); targetZ = leg.origin.z - half + stride * s; liftY = lift * Math.sin(Math.PI * s); }
      } else if (camel.crouch > 0.05) targetZ = leg.origin.z + (leg.front ? 0.5 : 0.35) * camel.crouch;
      placeLeg(leg, targetZ, liftY - bodyY, moving ? -0.1 * Math.cos((camel.phase + offsets[index]) * TAU) : 0);
    });
    // Neck: rest S-curve, with head bob while walking, grazing, reaching and calling.
    const rest = rig.neckRest, g = rig.neckGain, [a, b, c] = rig.segments, swing = moving ? Math.sin(camel.phase * TAU * 2) : 0, curiosity = camel.state === 'attend' ? 1.6 : 1;
    a.rotation.x = rest[0] + g * (0.5 * camel.lower + 0.38 * camel.reach - 0.08 * camel.call) + swing * 0.03;
    b.rotation.x = rest[1] + g * (0.98 * camel.lower + 0.5 * camel.reach - 0.2 * camel.call) + swing * 0.06;
    c.rotation.x = rest[2] + g * (0.5 * camel.lower - 0.1 * camel.reach + 0.55 * camel.call) + swing * 0.07;
    a.rotation.z = Math.sin(t * 0.8) * 0.05 * curiosity; b.rotation.z = Math.sin(t * 1.15 + 1) * 0.08 * curiosity; c.rotation.z = Math.sin(t * 1.6 + 2) * 0.06 * curiosity;
    a.rotation.y = camel.headYaw * 0.4; b.rotation.y = camel.headYaw * 0.3; rig.head.rotation.y = camel.headYaw * 0.3;
    rig.head.rotation.x = rig.headRestAngle - 0.35 * g * camel.call + (camel.reach * 0.15 * g) + 0.05 * Math.sin(t * 1.9) * (camel.state === 'attend' ? 1 : 0.3);
    // Jaw: slow side-to-side chewing, wide open when calling.
    const chewing = camel.chew * (0.5 + 0.5 * Math.sin(t * 0.4));
    rig.jaw.rotation.x = 0.03 + chewing * Math.max(0, Math.sin(t * 6.5)) * 0.07 + camel.call * (rig.photo ? 0.25 : 0.5); rig.jaw.rotation.y = chewing * Math.sin(t * 3.25) * 0.09;
    // Blink, ears and tail.
    const blink = Math.sin(t * 0.7) > 0.985 ? 0.3 : 1;
    rig.eyelids.forEach(lid => { lid.scale.y = 1; lid.position.y = (lid.position.y > 0 ? 0.098 : 0.098) - (1 - blink) * 0.03; });
    if (!rig.photo) rig.ears.forEach((ear, index) => { ear.rotation.z = (index ? -1 : 1) * (0.05 + 0.1 * Math.sin(t * 1.3 + index)) + camel.call * 0.1; });
    rig.tail.rotation.x = 0.1 + Math.sin(t * 1.9) * 0.04 + (moving ? 0.1 : 0); rig.tail.rotation.z = Math.sin(t * 2.7) * (Math.sin(t * 0.3) > 0.8 ? 0.7 : 0.12);
    rig.humps.forEach((hump, index) => { if (rig.bactrian) hump.rotation.z = Math.sin(t * 0.5 + index) * 0.02 + (index ? 0.08 : -0.08) * (1 - camel.crouch); });
    // Stand on the slope and face the heading.
    const ahead = this.field.ground(camel.x + Math.sin(camel.heading) * 1, camel.z + Math.cos(camel.heading) * 1), behind = this.field.ground(camel.x - Math.sin(camel.heading), camel.z - Math.cos(camel.heading));
    rig.root.position.set(camel.x, camel.y, camel.z); rig.root.rotation.set(-Math.atan2(ahead - behind, 2) * 0.8, camel.heading, 0, 'YXZ');
    camel.animal.home.set(camel.x, camel.y, camel.z);
    camel.animal.mesh.userData.mood = camel.state;
  }

  // --- Scorpions ----------------------------------------------------------------------------------------------------------

  private spawnScorpion(kind: ScorpionKind, index: number): void {
    const rig = createScorpion(kind), spot = this.pick();
    const scorpion: Scorpion = {
      kind, animal: this.instance(kind, rig.root, spot.x, spot.z), rig, x: spot.x, z: spot.z, y: 0, heading: this.random() * TAU, speed: 0, timer: 2 + this.random() * 8, seed: this.random() * 50 + index, phase: 0, state: 'rest', home: { ...spot },
      spec: scorpionRanges[kind], swings: 0, swingClock: 0, lunge: 0, stung: false, raise: 0, calmUntil: 0, legPhase: 0,
    };
    this.scorpions.push(scorpion); this.poseScorpion(scorpion, 0);
  }

  private updateScorpion(scorpion: Scorpion, delta: number, viewer: THREE.Vector3, hooks: DesertHooks): void {
    const dx = viewer.x - scorpion.x, dz = viewer.z - scorpion.z, distance = Math.hypot(dx, dz), toViewer = Math.atan2(dx, dz), { spec } = scorpion;
    if (scorpion.state === 'stung') { this.poseScorpion(scorpion, delta); return; }
    if (distance < 8) hooks.discover(scorpion.animal);
    if (scorpion.state === 'lunge') {
      scorpion.lunge += delta; scorpion.heading = turnToward(scorpion.heading, toViewer, 8, delta);
      const step = Math.min(distance - 0.25, 5.2 * delta); if (step > 0) { scorpion.x += Math.sin(scorpion.heading) * step; scorpion.z += Math.cos(scorpion.heading) * step; }
      if (distance < 0.55) { scorpion.state = 'stung'; scorpion.stung = true; hooks.stung(scorpion.kind); }
      else if (scorpion.lunge > 0.55) { scorpion.state = 'threat'; scorpion.swings = 0; scorpion.swingClock = 0; scorpion.lunge = 0; scorpion.calmUntil = this.elapsed + 1; }
    } else if (distance < spec.threat && scorpion.state !== 'calm') {
      if (scorpion.state !== 'threat') { scorpion.state = 'threat'; scorpion.swings = 0; scorpion.swingClock = 0; hooks.discover(scorpion.animal); hooks.sound('scorpion-rattle', distance, scorpion.rig.scale > 1.5 ? 0.85 : scorpion.rig.scale > 0.9 ? 1 : 1.35, spec.volume); }
      scorpion.heading = turnToward(scorpion.heading, toViewer, 4, delta); scorpion.speed = 0;
      scorpion.swingClock += delta;
      if (scorpion.swingClock >= scorpionSwingTime) {
        scorpion.swingClock -= scorpionSwingTime; scorpion.swings++;
        if (scorpion.swings >= scorpionSwings && distance < spec.strike) { scorpion.state = 'lunge'; scorpion.lunge = 0; }
        else { hooks.sound('scorpion-rattle', distance, scorpion.rig.scale > 1.5 ? 0.85 : scorpion.rig.scale > 0.9 ? 1 : 1.35, spec.volume); scorpion.swings = Math.min(scorpion.swings, scorpionSwings); }
      }
    } else if (scorpion.state === 'threat') {
      // The walker backed off: it holds the pose a moment, then calms down.
      if (distance > spec.threat + 1) { scorpion.state = 'calm'; scorpion.timer = 2.5; scorpion.swings = 0; }
    } else if (scorpion.state === 'calm') {
      scorpion.timer -= delta; if (scorpion.timer <= 0) { scorpion.state = 'rest'; scorpion.timer = 2 + this.random() * 6; }
    } else {
      // Slow, jerky wandering with long stops; sometimes a scorpion sits perfectly still.
      scorpion.timer -= delta;
      if (scorpion.timer <= 0) {
        if (scorpion.state === 'rest') { scorpion.state = 'wander'; scorpion.timer = 1.5 + this.random() * 4; scorpion.heading += (this.random() - 0.5) * 2.2; scorpion.speed = 0.06 + this.random() * 0.1 * scorpion.rig.scale; }
        else { scorpion.state = 'rest'; scorpion.timer = 3 + this.random() * 12; scorpion.speed = 0; }
      }
      if (scorpion.state === 'wander') {
        const nx = scorpion.x + Math.sin(scorpion.heading) * scorpion.speed * delta, nz = scorpion.z + Math.cos(scorpion.heading) * scorpion.speed * delta;
        if (this.field.walkable(nx, nz) && Math.hypot(nx - scorpion.home.x, nz - scorpion.home.z) < 14) { scorpion.x = nx; scorpion.z = nz; } else { scorpion.heading += 2; }
      }
    }
    if (scorpion.state === 'threat') scorpion.animal.mood = 'alert'; else scorpion.animal.mood = 'idle';
    this.poseScorpion(scorpion, delta);
  }

  private poseScorpion(scorpion: Scorpion, delta: number): void {
    const { rig } = scorpion, t = this.elapsed + scorpion.seed, threat = scorpion.state === 'threat', lunge = scorpion.state === 'lunge' || scorpion.state === 'stung';
    scorpion.raise += ((threat || lunge ? 1 : 0) - scorpion.raise) * Math.min(1, delta * 6);
    const moving = scorpion.state === 'wander' || lunge;
    if (moving) scorpion.legPhase += delta * (lunge ? 24 : 8);
    // Tail: relaxed curl; in threat it rises higher and sweeps side to side (one sweep = one swing); in a lunge it whips forward.
    const swingAngle = threat ? Math.sin(scorpion.swingClock / scorpionSwingTime * TAU) : 0, whip = lunge ? Math.min(1, scorpion.lunge * 5) : 0;
    rig.tail.forEach((segment, index) => {
      const curl = -0.34 - 0.1 * scorpion.raise * (index ? 1 : 0.2) + 0.28 * whip * (index + 1) / 5 + Math.sin(t * 1.3 + index) * 0.015 * (1 - scorpion.raise);
      segment.rotation.x = curl; segment.rotation.y = swingAngle * (0.55 - index * 0.06) * scorpion.raise + (lunge ? 0 : Math.sin(t * 0.7 + index) * 0.02);
    });
    // Claws: forward and low when calm; raised and spread when threatened; thrust out in the lunge.
    rig.claws.forEach((arm, index) => {
      const side = index ? 1 : -1;
      arm.rotation.y = side * (0.55 + 0.45 * scorpion.raise + (threat ? Math.sin(t * 9 + index) * 0.08 : 0)); arm.rotation.x = -0.45 * scorpion.raise - 0.3 * whip;
    });
    rig.clawTips.forEach((finger, index) => { finger.rotation.y = (index ? 1 : -1) * (0.15 + 0.3 * scorpion.raise * (0.6 + 0.4 * Math.sin(t * 4))); });
    rig.legs.forEach((leg, index) => { leg.rotation.x = moving ? Math.sin(scorpion.legPhase + (index % 2 ? Math.PI : 0) + Math.floor(index / 2) * 1.5) * 0.35 : 0; leg.rotation.z = 0; });
    rig.body.rotation.x = -0.12 * scorpion.raise; rig.body.position.y = 0.011 * rig.scale + 0.006 * scorpion.raise * rig.scale;
    scorpion.y = this.field.ground(scorpion.x, scorpion.z);
    rig.root.position.set(scorpion.x, scorpion.y, scorpion.z); rig.root.rotation.y = scorpion.heading;
    scorpion.animal.home.set(scorpion.x, scorpion.y, scorpion.z);
  }

  // --- Squirrels, lizards, spiders and beetles -----------------------------------------------------------------------------

  private spawnCritter(kind: Exclude<DesertCreature, CamelKind | ScorpionKind>, index: number): void {
    const rig = kind === 'monitor' || kind === 'agama' ? createLizard(kind, index + 1) : kind === 'tarantula' ? createTarantula() : kind === 'suslik' ? createSuslik(index + 1) : createBeetle(kind);
    const burrow = kind === 'suslik' ? index : kind === 'monitor' ? burrowCount - 1 - index : -1, home = burrow >= 0 ? this.burrows[burrow % this.burrows.length] : this.pick();
    const spot = burrow >= 0 ? { x: home.x + 0.5, z: home.z } : { x: home.x, z: home.z };
    const critter: Critter = {
      kind, animal: this.instance(kind, rig.root, spot.x, spot.z), rig, x: spot.x, z: spot.z, y: 0, heading: this.random() * TAU, speed: 0, timer: 1 + this.random() * 8, seed: this.random() * 50, phase: this.random(), state: 'idle', home: { x: spot.x, z: spot.z },
      hide: 0, burrow: burrow >= 0 ? burrow % this.burrows.length : -1, sentinel: 0, flick: 0, calls: 0,
    };
    if (critter.burrow >= 0) this.burrows[critter.burrow].owner = critter;
    this.critters.push(critter); this.poseCritter(critter, 0);
  }

  private ranges(kind: DesertCreature): { alert: number; flee: number; run: number } {
    return ({ suslik: { alert: 10, flee: 6, run: 5.2 }, monitor: { alert: 14, flee: 7, run: 4.2 }, agama: { alert: 7, flee: 3.5, run: 3.4 }, tarantula: { alert: 4, flee: 1.6, run: 1.1 } } as Record<string, { alert: number; flee: number; run: number }>)[kind] ?? { alert: 0, flee: 0, run: 0 };
  }

  private updateCritter(c: Critter, delta: number, viewer: THREE.Vector3, hooks: DesertHooks): void {
    const dx = viewer.x - c.x, dz = viewer.z - c.z, distance = Math.hypot(dx, dz), away = Math.atan2(-dx, -dz), toViewer = Math.atan2(dx, dz);
    const flighty = c.kind === 'suslik' || c.kind === 'monitor' || c.kind === 'agama' || c.kind === 'tarantula', range = this.ranges(c.kind), burrow = c.burrow >= 0 ? this.burrows[c.burrow] : null;
    c.timer -= delta;
    if (flighty) {
      if (c.state === 'hidden') {
        // Underground until the walker has gone.
        c.hide = Math.min(1, c.hide + delta * 4); c.speed = 0;
        if (distance > range.alert + 6 && c.timer <= 0) { c.state = 'emerge'; c.timer = 1; c.animal.mood = 'idle'; c.animal.warning = undefined; }
        this.poseCritter(c, delta); return;
      }
      const wasWarning = !!c.animal.warning, call = hooks.advance(c.animal, distance, delta);
      if (call) { c.calls++; if (c.kind === 'suslik') hooks.sound('suslik-whistle', distance, 1, 1); else if (c.kind === 'monitor') hooks.sound('monitor-hiss', distance, 1, 0.9); hooks.cry(c.animal, distance, c.calls === 1); hooks.discover(c.animal); }
      if (!c.animal.warning && !wasWarning && c.animal.mood === 'idle') c.calls = 0;
      if (c.animal.mood === 'fleeing') {
        // Run for the burrow (or straight away from the walker).
        if (c.state !== 'flee') { c.state = 'flee'; c.fleeTarget = burrow ? { x: burrow.x, z: burrow.z } : undefined; hooks.discover(c.animal); }
        const target = c.fleeTarget, heading = target ? Math.atan2(target.x - c.x, target.z - c.z) : away;
        c.heading = turnToward(c.heading, heading, 7, delta); c.speed += (range.run - c.speed) * Math.min(1, delta * 6);
        c.x += Math.sin(c.heading) * c.speed * delta; c.z += Math.cos(c.heading) * c.speed * delta;
        if (!this.field.walkable(c.x, c.z)) { c.x -= Math.sin(c.heading) * c.speed * delta; c.z -= Math.cos(c.heading) * c.speed * delta; c.heading += 1.5; }
        if (target && Math.hypot(target.x - c.x, target.z - c.z) < 0.35) { c.state = 'hidden'; c.timer = 6 + this.random() * 6; c.speed = 0; c.hide = 0; }
      } else if (c.animal.mood === 'alert') {
        c.state = 'alert'; c.speed = 0; c.heading = turnToward(c.heading, toViewer, 3, delta); c.sentinel = 1;
      } else {
        if (c.state === 'alert' || c.state === 'flee') { c.state = 'idle'; c.timer = 1 + this.random() * 3; }
        this.idleCritter(c, delta, distance);
      }
    } else this.idleBug(c, delta, distance, toViewer, hooks);
    this.poseCritter(c, delta);
  }

  private idleCritter(c: Critter, delta: number, _distance: number): void {
    const home = c.burrow >= 0 ? { x: this.burrows[c.burrow].x, z: this.burrows[c.burrow].z } : c.home, tarantula = c.kind === 'tarantula';
    c.hide = Math.max(0, c.hide - delta * 4);
    if (c.state === 'emerge') { c.speed = 0; if (c.timer <= 0) { c.state = 'idle'; c.timer = 2 + this.random() * 4; } return; }
    if (c.timer <= 0) {
      const roll = this.random();
      if (c.kind === 'suslik' && roll < 0.35) { c.state = 'sentinel'; c.timer = 4 + this.random() * 6; c.speed = 0; }
      else if (roll < 0.62) { c.state = 'idle'; c.timer = 2 + this.random() * (tarantula ? 14 : 6); c.speed = 0; }
      else { c.state = 'wander'; c.timer = 1 + this.random() * 3; c.heading = this.random() * TAU; c.speed = c.kind === 'monitor' ? 0.5 : c.kind === 'agama' ? 0.9 : c.kind === 'suslik' ? 0.7 : 0.3; if (Math.hypot(c.x - home.x, c.z - home.z) > 8) c.heading = Math.atan2(home.x - c.x, home.z - c.z); }
    }
    if (c.state === 'wander') {
      const nx = c.x + Math.sin(c.heading) * c.speed * delta, nz = c.z + Math.cos(c.heading) * c.speed * delta;
      if (this.field.walkable(nx, nz)) { c.x = nx; c.z = nz; } else c.heading += 2;
    }
  }

  private idleBug(c: Critter, delta: number, distance: number, toViewer: number, hooks: DesertHooks): void {
    if (distance < 3.5) hooks.discover(c.animal);
    if (c.kind === 'darkling-beetle' && distance < 2.6) { c.state = 'headstand'; c.speed = 0; c.heading = turnToward(c.heading, toViewer + Math.PI, 3, delta); return; }
    if (c.state === 'headstand' && distance >= 2.6) { c.state = 'idle'; c.timer = 1; }
    if (c.timer <= 0) {
      if (c.state === 'wander') { c.state = 'idle'; c.timer = 1 + this.random() * 5; c.speed = 0; }
      else { c.state = 'wander'; c.timer = 2 + this.random() * 6; c.heading += (this.random() - 0.5) * 2.4; c.speed = c.kind === 'scarab' ? 0.07 : 0.14; }
    }
    if (c.state === 'wander') {
      // A scarab walks backward, pushing its dung ball ahead of it.
      const direction = c.kind === 'scarab' ? c.heading + Math.PI : c.heading, nx = c.x + Math.sin(direction) * c.speed * delta, nz = c.z + Math.cos(direction) * c.speed * delta;
      if (this.field.walkable(nx, nz)) { c.x = nx; c.z = nz; } else c.heading += 2;
    }
  }

  private poseCritter(c: Critter, delta: number): void {
    const t = this.elapsed + c.seed, moving = (c.state === 'wander' || c.state === 'flee') && c.speed > 0.03;
    if (moving) c.phase = (c.phase + delta * Math.max(0.6, c.speed * (c.kind === 'tarantula' || c.kind === 'scarab' || c.kind === 'darkling-beetle' ? 12 : 2.4))) % 1000;
    c.y = this.field.ground(c.x, c.z);
    const root = c.animal.mesh, hidden = c.state === 'hidden';
    root.visible = !hidden || c.hide < 1;
    let sink = 0;
    if (c.state === 'flee' && c.burrow >= 0) { const burrow = this.burrows[c.burrow], gap = Math.hypot(burrow.x - c.x, burrow.z - c.z); sink = gap < 0.6 ? (1 - gap / 0.6) * 0.25 : 0; }
    if (hidden) sink = 0.3;
    root.position.set(c.x, c.y - sink, c.z); root.rotation.y = c.heading;
    if (c.kind === 'monitor' || c.kind === 'agama') this.poseLizard(c, c.rig as LizardRig, t, moving);
    else if (c.kind === 'suslik') this.poseSuslik(c, c.rig as SuslikRig, t, moving);
    else this.poseBug(c, c.rig as CrawlerRig, t, moving);
    c.animal.home.set(c.x, c.y, c.z);
  }

  private poseLizard(c: Critter, rig: LizardRig, t: number, moving: boolean): void {
    const monitor = c.kind === 'monitor', alert = c.state === 'alert' || c.state === 'flee', run = c.state === 'flee';
    rig.legs.forEach((leg, index) => {
      const diagonal = (index === 0 || index === 3) ? 0 : Math.PI, swing = Math.sin(c.phase * TAU * (run ? 2 : 1) + diagonal);
      leg.hip.rotation.y = moving ? swing * 0.55 * (leg.front ? 1 : -1) * (leg.side === 1 ? 1 : -1) * (leg.side === 1 ? 1 : -1) : 0;
      leg.hip.rotation.z = moving ? Math.max(0, -swing) * 0.5 * leg.side : 0;
    });
    // Body undulates, tail trails (and waves while the animal watches).
    rig.body.rotation.y = moving ? Math.sin(c.phase * TAU * (run ? 2 : 1)) * 0.1 : 0;
    rig.tail.forEach((link, index) => { link.rotation.y = Math.sin(c.phase * TAU * (run ? 2 : 1) - index * 0.7) * (moving ? 0.18 : 0.04 + (alert ? 0.1 : 0)) + Math.sin(t * 0.6 + index) * 0.02; });
    // Alert: rises on the forelegs and holds the head high, gaping and hissing.
    const lift = alert && !run ? 1 : 0;
    rig.body.rotation.x += ((-0.28 * lift - rig.body.rotation.x)) * 0.2; rig.neck.rotation.x = (monitor ? -0.25 : -0.1) - 0.25 * lift + Math.sin(t * 0.9) * 0.03;
    rig.neck.rotation.y = alert ? 0 : Math.sin(t * 0.5) * 0.25;
    rig.jaw.rotation.x = c.animal.warning && (c.animal.warning.elapsed % 2.35) < 1.5 ? 0.4 : 0.02;
    // Tongue: the monitor tastes the air constantly.
    const flicking = monitor ? (Math.sin(t * 1.7) > -0.2 || alert) : false; rig.tongue.visible = flicking && Math.sin(t * 16) > -0.3; rig.tongue.scale.z = 0.6 + 0.4 * Math.abs(Math.sin(t * 12));
    // Agamas bob their bodies in a push-up display when they stop.
    if (!monitor && !moving && !alert) rig.body.position.y = 0.045 + Math.max(0, Math.sin(t * 2.2)) * 0.004 * (Math.sin(t * 0.3) > 0.6 ? 1 : 0);
  }

  private poseSuslik(c: Critter, rig: SuslikRig, t: number, moving: boolean): void {
    const upright = c.state === 'sentinel' || c.state === 'alert' ? 1 : 0, bound = moving ? Math.abs(Math.sin(c.phase * TAU * 2)) : 0;
    rig.body.rotation.x += ((-1.2 * upright + (moving ? Math.sin(c.phase * TAU * 2) * 0.12 : 0)) - rig.body.rotation.x) * 0.25;
    rig.body.position.y = 0.075 + upright * 0.045 + bound * 0.03;
    rig.head.rotation.x = 0.5 * upright + (c.state === 'idle' ? Math.max(0, Math.sin(t * 0.8)) * 0.4 : 0);
    rig.head.rotation.y = c.state === 'sentinel' ? Math.sin(t * 0.7) * 0.7 : 0;
    rig.arms.forEach((arm, index) => { arm.rotation.x = upright ? -0.5 + Math.sin(t * 5 + index) * 0.06 : moving ? Math.sin(c.phase * TAU * 2 + index) * 0.8 : 0; });
    rig.feet.forEach((foot, index) => { foot.rotation.x = upright ? 0.0 : moving ? Math.sin(c.phase * TAU * 2 + Math.PI + index * 0.4) * 0.9 : 0; });
    rig.tail.rotation.x = 0.2 + (c.animal.warning ? Math.sin(t * 9) * 0.25 : 0);
    rig.jaw.rotation.x = c.animal.warning && (c.animal.warning.elapsed % 2.35) < 0.5 ? 0.45 : 0;
  }

  private poseBug(c: Critter, rig: CrawlerRig, t: number, moving: boolean): void {
    const tarantula = c.kind === 'tarantula', alert = c.state === 'alert' || c.state === 'flee';
    rig.legs.forEach((leg, index) => {
      const wave = Math.sin(c.phase * TAU + (index % 2 ? Math.PI : 0) + Math.floor(index / 2) * 1.2);
      leg.rotation.x = moving ? wave * 0.3 : 0; leg.rotation.z = moving ? Math.max(0, wave) * 0.25 : 0;
      // A threatened tarantula lifts its front legs.
      if (tarantula && alert && (index % 4) < 1) { leg.rotation.x = -0.9; leg.rotation.z = (index < 4 ? 1 : -1) * 0.4; }
    });
    if (c.state === 'headstand') { rig.body.rotation.x = -0.9 + Math.sin(t * 3) * 0.04; rig.body.position.y = 0.02; }
    else { rig.body.rotation.x += (0 - rig.body.rotation.x) * 0.2; if (tarantula) rig.body.rotation.x = alert ? -0.35 : 0; }
    if (c.kind === 'scarab' && rig.extra[0]) rig.extra[0].rotation.x = moving ? c.phase * 8 : rig.extra[0].rotation.x;
  }

  // --- Frame --------------------------------------------------------------------------------------------------------------

  update(delta: number, viewer: THREE.Vector3, hooks: DesertHooks): void {
    delta = Math.min(delta, 0.05); if (delta <= 0) return;
    this.elapsed += delta;
    // Far animals update at a lower rate (they are out of sight or tiny).
    for (const camel of this.camels) this.updateCamel(camel, delta, viewer, hooks);
    for (const scorpion of this.scorpions) if (scorpion.state === 'threat' || scorpion.state === 'lunge' || Math.abs(scorpion.x - viewer.x) < 40 && Math.abs(scorpion.z - viewer.z) < 40) this.updateScorpion(scorpion, delta, viewer, hooks);
    for (const critter of this.critters) if (Math.abs(critter.x - viewer.x) < 60 && Math.abs(critter.z - viewer.z) < 60) this.updateCritter(critter, delta, viewer, hooks);
  }

  reset(): void {
    this.elapsed = 0;
    for (const camel of this.camels) { const centre = camel.group[0].home; this.settleCamel(camel, centre); }
    for (const scorpion of this.scorpions) {
      const spot = this.pick(); Object.assign(scorpion, { x: spot.x, z: spot.z, home: { ...spot }, state: 'rest', swings: 0, swingClock: 0, lunge: 0, stung: false, raise: 0, timer: 2 + this.random() * 8, speed: 0 });
      scorpion.animal.mood = 'idle'; delete scorpion.animal.mesh.userData.discovered; this.poseScorpion(scorpion, 0);
    }
    for (const critter of this.critters) {
      const home = critter.burrow >= 0 ? this.burrows[critter.burrow] : this.pick();
      Object.assign(critter, { x: home.x + (critter.burrow >= 0 ? 0.5 : 0), z: home.z, home: { x: home.x, z: home.z }, state: 'idle', hide: 0, timer: 1 + this.random() * 6, speed: 0, calls: 0 });
      critter.animal.mood = 'idle'; critter.animal.warning = undefined; delete critter.animal.mesh.userData.discovered; critter.animal.mesh.visible = true; this.poseCritter(critter, 0);
    }
  }
}

export { isCamel, isScorpion };
export const desertSeed = (base: number) => generator(base);
