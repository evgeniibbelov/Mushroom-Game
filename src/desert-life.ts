import * as THREE from 'three';
import { farthest } from './spread';
import { placeLeg } from './highland-models';
import { turnPose, updateYawRate, viewerFacingOffset } from './turning';
import { SandPrints, printSpecs } from './desert-prints';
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
  /** A place on the oasis bank where an animal can stand to drink, and the way it faces; camels walk there now and then. */
  drink?(random: () => number): { x: number; z: number; face: number; trough?: boolean };
  /** The trough: where it stands (a walker who lingers near it calls a camel family to drink) and the place `along` metres from its middle where an animal stands to drink. */
  trough?: { x: number; z: number; spot(along: number): { x: number; z: number; face: number } };
  /** Height of the water surface at a point if it lies over drinkable water (the pond, the trough), else undefined. */
  water?(x: number, z: number): number | undefined;
  /** Wet or fenced-in ground a drinking animal may still step onto: the pond's shallow edge, the strip beside the trough. */
  wade?(x: number, z: number): boolean;
}
export interface DesertHooks {
  /** Advances the 3-call warning of a flighty animal; true on the frame a call should sound. */
  advance(animal: AnimalInstance, distance: number, delta: number): boolean;
  /** A flighty animal's call (counts as a disturbance when `first`). */
  cry(animal: AnimalInstance, distance: number, first: boolean): void;
  sound(sound: DesertSound, distance: number, pitch?: number, volume?: number): void;
  discover(animal: AnimalInstance): void;
  /** A camel's muzzle is in the water at (x, surface, z): `strength` is how hard it drinks, `snort` when it blows out through the water. */
  drink?(x: number, surface: number, z: number, strength: number, snort: boolean): void;
  /** A scorpion has stung the walker. */
  stung(kind: ScorpionKind | 'tarantula'): void;
}
export const desertPopulation: Record<DesertCreature, number> = {
  'bactrian-camel': 2, 'bactrian-calf': 1, dromedary: 2, 'dromedary-calf': 1,
  'scorpion-large': 4, scorpion: 5, 'scorpion-small': 4, monitor: 6, agama: 8, tarantula: 7, scarab: 6, 'darkling-beetle': 8, suslik: 16,
};
/** Ground squirrels live in colonies: a few burrows within a few metres of each other, with a sentinel on watch while the rest feed and shuttle between holes. Monitors take the lone burrows. */
export const colonyCount = 4, burrowsPerColony = 5, loneBurrows = 3;
/** Each tarantula digs its own silk-lined hole. */
export const tarantulaBurrows = desertPopulation.tarantula;
export const burrowCount = colonyCount * burrowsPerColony + loneBurrows + tarantulaBurrows;
/** Tarantula threat: it rears and sways its forelegs `warnings` times, then a walker still within `strike` is chased at `charge` m/s and bitten if caught. */
export const tarantulaThreat = { threat: 3.6, strike: 4.4, warnings: 3, warningTime: 1.5, charge: 4.6, chaseTime: 2.4 };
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
  kind: CamelKind; rig: CamelRig; leader: Camel | null; slot: { x: number; z: number }; target: { x: number; z: number } | null; /** Set while the family walks to the water: the heading to take once it arrives. */ drinkFace?: number; /** Leader: the family is on its way to the trough (it ignores the walker until it has drunk). Follower: its own place at the trough. */ thirsty?: boolean; drinkSpot?: { x: number; z: number; face: number }; crouch: number; chew: number; headYaw: number; reach: number; lower: number; call: number; dip: number; bow: number; sip: number; nextSnort: number; nextGulp: number; burstUntil: number; nextPull: number; mouth: THREE.Vector3; callAt: number; nextTalk: number; sniffUntil: number; adult: boolean; group: Camel[]; /** Smoothed turning rate and the heading last frame, so the feet shuffle when the body pivots. */ yawRate?: number; lastHeading?: number;
}
export interface Scorpion extends Base {
  kind: ScorpionKind; rig: ScorpionRig; spec: { threat: number; strike: number; volume: number }; swings: number; swingClock: number; lunge: number; stung: boolean; raise: number; calmUntil: number; legPhase: number; yawRate?: number; lastHeading?: number;
}
export interface Critter extends Base {
  rig: LizardRig | CrawlerRig | SuslikRig; /** How long to stay below once the dive into the hole is done. */ divePause?: number; /** Tarantula: how far it has reared up (0..1) and how many warnings it has given. */ raise?: number; warned?: number; clock?: number; hide: number; burrow: number; fleeTarget?: { x: number; z: number }; sentinel: number; flick: number; calls: number;
  /** Ground squirrels: their colony, the burrow they are running for, whether they dive in on arrival, whether they come up from another hole, and how they stand and call. */
  colony?: Colony; toHole?: boolean; goal?: number; hideAfter?: boolean; transit?: boolean; outings?: number; nextTurn?: number; crouch?: number; headYaw?: number; callAt?: number; pitch?: number; yawRate?: number; lastHeading?: number;
}
/** `x`, `z` are the mouth of the hole (where an animal comes out) and `y` the ground beside it; `top` is how high the mouth sits on the mound. */
export interface Burrow { x: number; z: number; y: number; top: number; mesh: THREE.Group; owner?: Critter; colony?: Colony }
export interface Colony { burrows: number[]; members: Critter[]; alarm: number; sentinel: Critter | null; centre: { x: number; z: number } }

export class DesertLife {
  readonly camels: Camel[] = [];
  readonly scorpions: Scorpion[] = [];
  readonly critters: Critter[] = [];
  readonly burrows: Burrow[] = [];
  readonly colonies: Colony[] = [];
  readonly animals: AnimalInstance[] = [];
  private readonly random: () => number;
  private readonly group = new THREE.Group();
  private elapsed = 0;

  private readonly field: DesertField;
  private readonly prints: SandPrints;
  private readonly strides = new WeakMap<object, { run: number; side: number }>();
  /** Leaves a print every stride while an animal moves within sight of the walker; a running animal digs deeper and scatters wider. */
  private leavePrints(animal: { x: number; z: number; heading: number; speed: number; kind: string }, key: string, viewer: THREE.Vector3, delta: number, scale = 1): void {
    if (animal.speed < (key === 'snake' ? 0.04 : 0.12) || Math.abs(animal.x - viewer.x) > 70 || Math.abs(animal.z - viewer.z) > 70) return;
    const spec = printSpecs[key]; if (!spec) return;
    const state = this.strides.get(animal) ?? { run: 0, side: 1 }; this.strides.set(animal, state);
    state.run += animal.speed * delta;
    const stride = spec.stride * scale;
    if (state.run < stride) return;
    state.run -= stride; state.side = -state.side;
    const hard = Math.min(1.6, 0.6 + animal.speed / 3), sx = Math.cos(animal.heading), sz = -Math.sin(animal.heading), off = spec.spread * scale * state.side * (animal.speed > 3 ? 1.3 : 1);
    this.prints.add(animal.x + sx * off - Math.sin(animal.heading) * stride * 0.25, animal.z + sz * off - Math.cos(animal.heading) * stride * 0.25, animal.heading, { ...spec, size: spec.size * scale }, hard);
    // Hoofed and fast animals kick up a second, shorter scuff beside the first when they run.
    if (animal.speed > 3 && key !== 'camel') this.prints.add(animal.x - sx * off * 0.5, animal.z - sz * off * 0.5, animal.heading, { ...spec, size: spec.size * scale * 0.7 }, hard);
  }
  /** Snakes that glide over the sand leave a faint wavering drag line. */
  trackSnakes(snakes: readonly { x: number; z: number; heading: number; speed: number; kind: string }[], viewer: THREE.Vector3, delta: number): void {
    for (const snake of snakes) this.leavePrints(snake, 'snake', viewer, delta, snake.kind === 'sand-boa' ? 0.8 : 1);
  }
  constructor(parent: THREE.Object3D, field: DesertField, random: () => number) {
    this.field = field; this.random = random; this.group.name = 'desert-life'; parent.add(this.group);
    this.prints = new SandPrints(this.group, field.ground);
    this.buildColonies();
    this.spawnCamels();
    for (const kind of ['scorpion-large', 'scorpion', 'scorpion-small'] as const) for (let index = 0; index < desertPopulation[kind]; index++) this.spawnScorpion(kind, index);
    for (const kind of ['monitor', 'agama', 'tarantula', 'scarab', 'darkling-beetle', 'suslik'] as const) for (let index = 0; index < desertPopulation[kind]; index++) this.spawnCritter(kind, index);
  }

  private instance(kind: DesertCreature, mesh: THREE.Group, x: number, z: number): AnimalInstance {
    const animal: AnimalInstance = { kind, mesh, mood: 'idle', direction: new THREE.Vector3(0, 0, 1), phase: this.random() * 6, home: new THREE.Vector3(x, 0, z) };
    mesh.userData.animalKind = kind; this.group.add(mesh); this.animals.push(animal); return animal;
  }
  /** Every free spot handed out by `pick` so far. */
  private readonly placed: { x: number; z: number }[] = [];
  private pick(near?: { x: number; z: number }, radius = 0, minimum = 0): { x: number; z: number } {
    // A free pick (no `near`) is the best of a score of candidates, the one farthest from every earlier free pick, so camels, burrows and scorpions fill the whole desert.
    if (!near) {
      const spot = farthest(() => { const candidate = this.field.spot(this.random); return this.field.walkable(candidate.x, candidate.z) ? candidate : null; }, this.placed, 24);
      if (spot) { this.placed.push(spot); return spot; }
    }
    for (let attempt = 0; attempt < 120; attempt++) {
      const spot = near ? { x: near.x + (this.random() - 0.5) * 2 * radius, z: near.z + (this.random() - 0.5) * 2 * radius } : this.field.spot(this.random);
      if (this.field.walkable(spot.x, spot.z) && (!near || Math.hypot(spot.x - near.x, spot.z - near.z) >= minimum)) return spot;
    }
    return this.field.spot(this.random);
  }

  /** Colonies of burrows (each hole at least 1.6 m from the others), then the lone burrows. */
  private buildColonies(): void {
    for (let colonyIndex = 0; colonyIndex < colonyCount; colonyIndex++) {
      const centre = this.pick(), colony: Colony = { burrows: [], members: [], alarm: 0, sentinel: null, centre }, spots: { x: number; z: number }[] = [];
      for (let n = 0; n < burrowsPerColony; n++) {
        let spot = n === 0 ? centre : this.pick(centre, 4.6, 0);
        for (let attempt = 0; attempt < 60 && spots.some(other => Math.hypot(other.x - spot.x, other.z - spot.z) < 1.6); attempt++) spot = this.pick(centre, 4.6 + attempt * 0.05, 0);
        spots.push(spot); colony.burrows.push(this.addBurrow(spot, colonyIndex * burrowsPerColony + n, colony));
      }
      this.colonies.push(colony);
    }
    for (let n = 0; n < loneBurrows; n++) this.addBurrow(this.pick(), colonyCount * burrowsPerColony + n);
    for (let n = 0; n < tarantulaBurrows; n++) this.addBurrow(this.pick(), colonyCount * burrowsPerColony + loneBurrows + n, undefined, 0.5);
  }

  private addBurrow(spot: { x: number; z: number }, index: number, colony?: Colony, scale = 1): number {
    const mesh = createBurrow(index + 1), ground = this.field.ground(spot.x, spot.z), turn = this.random() * TAU, raw = mesh.userData.entrance as { x: number; z: number; top: number }, entrance = { x: raw.x * scale, z: raw.z * scale, top: raw.top * scale };
    mesh.scale.setScalar(scale);
    // Lay the mound on the slope: tilted to the ground's plane and sunk in a little (more on a steep face), so it grows out of the dune instead of hanging off it.
    const reach = 0.5 * scale, gx = (this.field.ground(spot.x + reach, spot.z) - this.field.ground(spot.x - reach, spot.z)) / (2 * reach), gz = (this.field.ground(spot.x, spot.z + reach) - this.field.ground(spot.x, spot.z - reach)) / (2 * reach);
    const steep = Math.hypot(gx, gz), sink = (0.025 + 0.05 * Math.min(1, steep * 1.5)) * scale;
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-gx, 1, -gz).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn));
    mesh.position.set(spot.x, ground - sink, spot.z); this.group.add(mesh);
    entrance.top = Math.max(0, entrance.top - sink);
    // The mouth's place in the world: the burrow turned about the vertical axis.
    const x = spot.x + entrance.x * Math.cos(turn) + entrance.z * Math.sin(turn), z = spot.z - entrance.x * Math.sin(turn) + entrance.z * Math.cos(turn);
    this.burrows.push({ x, z, y: ground, top: entrance.top, mesh, colony });
    return this.burrows.length - 1;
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
          leader: null, slot: { x: (index - 1) * 3.2, z: -2.2 - index }, target: null, crouch: 0, chew: 1, headYaw: 0, reach: 0, lower: 0, call: 0, dip: 0, bow: 0, sip: 0, nextSnort: 0, nextGulp: 0, burstUntil: 0, nextPull: 0, mouth: new THREE.Vector3(), callAt: -10, nextTalk: 4 + this.random() * 8, sniffUntil: 0, adult, group,
        };
        group.push(camel); this.camels.push(camel);
      });
      group.slice(1).forEach(camel => { camel.leader = group[0]; });
      group.forEach(camel => this.settleCamel(camel, centre));
    });
  }
  private settleCamel(camel: Camel, centre: { x: number; z: number }): void {
    const index = camel.group.indexOf(camel), spot = this.pick(centre, 5);
    Object.assign(camel, { x: spot.x + index * 0.01, z: spot.z, speed: 0, state: 'stand', timer: 2 + this.random() * 6, crouch: 0, target: null, heading: this.random() * TAU, headYaw: 0, reach: 0, lower: 0, call: 0, dip: 0, bow: 0, sip: 0, nextSnort: 0, nextGulp: 0, burstUntil: 0, nextPull: 0 });
    camel.animal.mood = 'idle'; delete camel.animal.mesh.userData.discovered; this.poseCamel(camel, 0);
  }

  /** Seconds the walker has stood near the trough, and when each family last drank (the one that drank longest ago comes next). */
  private visit = 0; private lastDrink = new Map<Camel[], number>(); private cooldown = 0;
  /** A walker who lingers by the trough sees a camel family come in from the desert to drink there, adults and calf side by side. */
  private callToTrough(delta: number, viewer: THREE.Vector3): void {
    const trough = this.field.trough; if (!trough) return;
    this.cooldown -= delta;
    this.visit = Math.hypot(viewer.x - trough.x, viewer.z - trough.z) < 14 ? this.visit + delta : Math.max(0, this.visit - delta * 2);
    if (this.visit < 5 || this.cooldown > 0 || this.camels.some(camel => camel.thirsty)) return;
    const leaders = this.camels.filter(camel => !camel.leader).sort((a, b) => (this.lastDrink.get(a.group) ?? -1e9) - (this.lastDrink.get(b.group) ?? -1e9) || Math.hypot(a.x - trough.x, a.z - trough.z) - Math.hypot(b.x - trough.x, b.z - trough.z));
    const lead = leaders[0]; if (!lead) return;
    // From far off, or with the pond or trees in the way, the family is first brought to the desert edge round the oasis (out of the walker's sight) on a clear line to the trough,
    // so the walk in takes seconds, not minutes.
    const spot = trough.spot(0), clear = (x: number, z: number) => { const length = Math.hypot(spot.x - x, spot.z - z); for (let along = 0; along < length - 3; along += 1) if (!this.field.walkable(x + (spot.x - x) * along / length, z + (spot.z - z) * along / length)) return false; return true; };
    if (Math.hypot(lead.x - trough.x, lead.z - trough.z) > 36 || !clear(lead.x, lead.z)) {
      const start = this.random() * TAU; let placed = false;
      for (const radius of [32, 26, 20]) {
        for (let step = 0; step < 36 && !placed; step++) {
          const angle = start + step * TAU / 36, x = trough.x + Math.sin(angle) * radius, z = trough.z + Math.cos(angle) * radius;
          if (Math.hypot(x - viewer.x, z - viewer.z) > 18 && this.field.walkable(x, z) && clear(x, z)) { placed = true; lead.group.forEach(camel => { const index = camel.group.indexOf(camel), place = index === 0 ? { x, z } : this.pick({ x, z }, 2 + index); camel.x = place.x; camel.z = place.z; camel.speed = 0; camel.state = 'stand'; camel.target = null; }); }
        }
        if (placed) break;
      }
      if (!placed) { this.cooldown = 15; return; }
    }
    lead.target = { x: spot.x, z: spot.z }; lead.drinkFace = spot.face; lead.state = 'walk'; lead.thirsty = true; lead.timer = 60;
    this.lastDrink.set(lead.group, this.elapsed); this.visit = 0; this.cooldown = 45;
  }

  private updateCamel(camel: Camel, delta: number, viewer: THREE.Vector3, hooks: DesertHooks): void {
    const dx = viewer.x - camel.x, dz = viewer.z - camel.z, distance = Math.hypot(dx, dz), toViewer = Math.atan2(dx, dz);
    const lead = camel.leader ?? camel, curious = !lead.thirsty && (distance < 32 || (lead !== camel && Math.hypot(viewer.x - lead.x, viewer.z - lead.z) < 32));
    const mates = camel.group;
    if (distance < 18) hooks.discover(camel.animal);
    camel.timer -= delta;
    const resting = camel.state === 'rest', wanted = { x: camel.x, z: camel.z }; let desiredSpeed = 0, face = camel.heading, lookAtViewer = false;
    if (!lead.target && lead === camel && !curious && camel.state !== 'rest' && camel.timer <= 0) {
      camel.drinkFace = undefined; camel.thirsty = false; mates.forEach(mate => { mate.drinkSpot = undefined; });
      // Leader picks a destination, a grazing spot or a rest.
      const roll = this.random();
      if (roll < 0.22) { camel.state = 'rest'; camel.timer = 14 + this.random() * 20; }
      else if (roll < 0.5) { camel.state = 'graze'; camel.timer = 6 + this.random() * 8; }
      else if (this.field.drink && roll > 0.82) { const spot = this.field.drink(this.random); camel.target = { x: spot.x, z: spot.z }; camel.drinkFace = spot.face; camel.state = 'walk'; camel.thirsty = !!spot.trough; }
      else { camel.target = this.pick({ x: camel.x, z: camel.z }, 28, 8); camel.state = 'walk'; }
    }
    if (curious) {
      // Not afraid: they come over to look at the walker, stopping a few metres away to sway, chew and talk.
      const slotAngle = toViewer + Math.PI + (mates.indexOf(camel) - 1) * 0.55, hold = camel.adult ? 3.6 : 2.7;
      const stand = { x: viewer.x + Math.sin(slotAngle) * hold, z: viewer.z + Math.cos(slotAngle) * hold };
      const gap = Math.hypot(stand.x - camel.x, stand.z - camel.z);
      if (distance > hold + 0.6) { wanted.x = stand.x; wanted.z = stand.z; desiredSpeed = Math.min(1.7, 0.5 + gap * 0.18); face = Math.atan2(stand.x - camel.x, stand.z - camel.z); camel.state = 'approach'; }
      else if (distance < 2.3) { desiredSpeed = 0.5; face = toViewer + Math.PI; camel.state = 'back'; lookAtViewer = true; wanted.x = camel.x - dx; wanted.z = camel.z - dz; }
      else { camel.state = 'attend'; lookAtViewer = true; face = toViewer + viewerFacingOffset(Math.max(0, camel.group.indexOf(camel)), camel.seed); camel.crouch = 0; }
      if (camel.state === 'approach' && gap < 1) camel.state = 'attend';
    } else if (camel.state === 'approach' || camel.state === 'attend' || camel.state === 'back') { camel.state = 'stand'; camel.timer = 1 + this.random() * 3; camel.target = null; }
    if (!curious) {
      if (lead === camel) {
        if (camel.state === 'walk' && camel.target) {
          const gap = Math.hypot(camel.target.x - camel.x, camel.target.z - camel.z);
          // At the water's edge: face it and step forward until the muzzle is over the water, then drink.
          if (gap < 0.7 && camel.drinkFace !== undefined) { camel.target = null; camel.state = 'drinkIn'; camel.timer = 10; }
          else if (gap < 1.5 && camel.drinkFace === undefined) { camel.target = null; camel.state = 'stand'; camel.timer = 4 + this.random() * 8; }
          else { wanted.x = camel.target.x; wanted.z = camel.target.z; desiredSpeed = camel.thirsty ? 1.5 : 1.15; face = Math.atan2(wanted.x - camel.x, wanted.z - camel.z); }
        } else if (camel.state === 'drinkIn' || camel.state === 'drink') { desiredSpeed = this.drinkRoutine(camel, delta, distance, hooks); face = camel.drinkFace ?? camel.heading; }
      } else if (lead.thirsty && (lead.state === 'drinkIn' || lead.state === 'drink' || camel.drinkSpot)) {
        // At the trough each one takes its own place along the log: the calf at one end, the second adult at the other.
        if (!camel.drinkSpot) { const index = mates.indexOf(camel); camel.drinkSpot = this.field.trough!.spot(index === 1 ? -0.9 : 0.85); camel.drinkFace = camel.drinkSpot.face; }
        if (camel.state === 'drinkIn' || camel.state === 'drink') { desiredSpeed = this.drinkRoutine(camel, delta, distance, hooks); face = camel.drinkFace ?? camel.heading; }
        else if (Math.hypot(camel.drinkSpot.x - camel.x, camel.drinkSpot.z - camel.z) < 0.7) { camel.state = 'drinkIn'; camel.timer = 10; camel.nextGulp = 0; }
        else { wanted.x = camel.drinkSpot.x; wanted.z = camel.drinkSpot.z; desiredSpeed = camel.adult ? 1.5 : 1.8; face = Math.atan2(wanted.x - camel.x, wanted.z - camel.z); camel.state = 'walk'; }
      } else if (lead.state === 'drinkIn' || lead.state === 'drink') {
        // The family drinks together, side by side along the water.
        if (camel.state !== 'drinkIn' && camel.state !== 'drink') { camel.state = 'drinkIn'; camel.timer = 11 + this.random() * 2; camel.drinkFace = lead.drinkFace; camel.nextGulp = 0; }
        desiredSpeed = this.drinkRoutine(camel, delta, distance, hooks); face = camel.drinkFace ?? camel.heading;
      } else {
        // Followers stay at their place in the family; they rest and graze when the leader does.
        const sin = Math.sin(lead.heading), cos = Math.cos(lead.heading), px = lead.x + cos * camel.slot.x + sin * camel.slot.z, pz = lead.z - sin * camel.slot.x + cos * camel.slot.z, gap = Math.hypot(px - camel.x, pz - camel.z);
        if (lead.state === 'rest') { camel.state = 'rest'; }
        else if (gap > (camel.adult ? 2.2 : 1.4) || lead.state === 'walk') { if (camel.state === 'rest' || camel.state === 'drink' || camel.state === 'drinkIn') camel.state = 'stand'; wanted.x = px; wanted.z = pz; desiredSpeed = Math.min(camel.adult ? 1.6 : 2.0, 0.4 + gap * 0.5); face = Math.atan2(px - camel.x, pz - camel.z); if (gap <= (camel.adult ? 1.4 : 0.8) && lead.state !== 'walk') desiredSpeed = 0; }
        else { if (camel.state === 'rest' || camel.state === 'walk' || camel.state === 'drink' || camel.state === 'drinkIn') camel.state = lead.state === 'graze' ? 'graze' : 'stand'; face = lead.heading; }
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
      if (this.field.walkable(nx, nz) || ((camel.state === 'drinkIn' || camel.state === 'drink' || camel.drinkFace !== undefined) && this.field.wade?.(nx, nz))) { camel.x = nx; camel.z = nz; } else { camel.speed = 0; if (lead === camel) { camel.target = null; camel.drinkFace = undefined; camel.thirsty = false; camel.state = 'stand'; camel.timer = 2; } }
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
    const drinking = (camel.state === 'drink' || camel.state === 'drinkIn') && !curious && camel.crouch < 0.1;
    // Drinking: the neck is lowered further and further until the muzzle reaches the water (feedback from where the muzzle really is), with a small dip at each pull.
    const sipping = drinking && camel.state === 'drink' ? 0.05 * Math.sin(camel.sip * TAU / 1.1) : 0;
    camel.lower += ((grazing ? 1 : drinking ? Math.max(0.2, (camel.state === 'drink' ? 0.9 : 0.5) + Math.min(camel.dip, 0.6) + sipping) : 0) - camel.lower) * Math.min(1, delta * (drinking ? 2.2 : 1.2));
    camel.bow += ((drinking && camel.state === 'drink' ? THREE.MathUtils.clamp((camel.dip - 0.6) / 1.0, 0, 1) : 0) - camel.bow) * Math.min(1, delta * 1.5);
    camel.call += ((calling ? 1 : 0) - camel.call) * Math.min(1, delta * 5);
    camel.chew = grazing || camel.state === 'attend' || camel.state === 'stand' || camel.state === 'rest' ? 1 : 0.4;
    this.poseCamel(camel, delta);
    if (drinking) {
      camel.rig.root.updateMatrixWorld(true); camel.mouth.set(0, -0.04, camel.adult ? 0.3 : 0.2); camel.rig.head.localToWorld(camel.mouth);
      const surface = this.field.water?.(camel.mouth.x, camel.mouth.z);
      if (camel.state === 'drink' && surface !== undefined) camel.dip = THREE.MathUtils.clamp(camel.dip + (camel.mouth.y - (surface + 0.02)) * delta * 2.4, -0.85, 1.6);
    } else camel.dip *= Math.max(0, 1 - delta * 1.5);
  }

  /**
   * One frame of a camel at the water. It creeps forward until the muzzle is over the water, lowers its neck, and then drinks in long pulls: a gulping sound and a spray of
   * drops at the lips with each, now and then a snort that blows the water up. Returns the speed it wants to walk at.
   */
  private drinkRoutine(camel: Camel, delta: number, distance: number, hooks: DesertHooks): number {
    const surface = this.field.water?.(camel.mouth.x, camel.mouth.z), over = surface !== undefined;
    if (camel.state === 'drinkIn') {
      if (over) { camel.state = 'drink'; camel.timer = camel.leader ? camel.timer + 4 : 11 + this.random() * 10; camel.sip = 0; camel.nextGulp = this.elapsed + 1.2; camel.nextSnort = this.elapsed + 4 + this.random() * 4; }
      else if (camel.timer <= 0) { camel.state = 'drink'; camel.timer = camel.leader ? 6 : 8; camel.nextGulp = Infinity; camel.nextSnort = Infinity; }
      return camel.timer > 0 ? (camel.leader ? 0.6 : 0.4) : 0;
    }
    camel.sip += delta;
    const reached = over && camel.mouth.y < surface + 0.18;
    if (reached && hooks.drink) {
      if (this.elapsed >= camel.nextGulp) {
        // A burst of pulls: the gulping sound runs for about a second and a half, with drops at the lips on every pull.
        camel.nextGulp = this.elapsed + 3.2 + this.random() * 1.6; camel.burstUntil = this.elapsed + 1.5; camel.nextPull = this.elapsed;
        hooks.sound('camel-drink', distance, camel.adult ? 1 : 1.25, 0.85);
      }
      if (this.elapsed < camel.burstUntil && this.elapsed >= camel.nextPull) { camel.nextPull = this.elapsed + 0.2 + this.random() * 0.14; hooks.drink(camel.mouth.x, surface, camel.mouth.z, 0.3 + this.random() * 0.3, false); }
      if (this.elapsed >= camel.nextSnort) {
        camel.nextSnort = this.elapsed + 5 + this.random() * 6;
        hooks.sound('camel-snort', distance, camel.adult ? 0.9 : 1.2, 0.55);
        hooks.drink(camel.mouth.x, surface, camel.mouth.z, 1.2, true);
      }
    }
    // Still too high above the water with the neck fully down: step a little further in.
    // (Lowering the neck pulls the muzzle back, so it may come off the water: step forward again then too.)
    return (!over && Number.isFinite(camel.nextGulp)) || (over && !reached && camel.dip > 1.4) ? 0.22 : 0;
  }

  private poseCamel(camel: Camel, delta: number): void {
    const { rig } = camel, t = this.elapsed + camel.seed, fast = camel.speed > 1.35;
    camel.yawRate = updateYawRate(camel.yawRate ?? 0, camel.lastHeading ?? camel.heading, camel.heading, delta); camel.lastHeading = camel.heading;
    const turn = turnPose({ yawRate: camel.yawRate, speed: camel.speed, length: camel.adult ? 2.4 : 1.5 }), pivoting = turn.pivot && camel.speed <= 0.12 && camel.crouch < 0.2, moving = camel.speed > 0.12 || pivoting;
    const stride = (fast ? 1.3 : 0.9) * (camel.adult ? 1 : 0.62) * (pivoting ? turn.stepScale : 1), duty = fast ? 0.55 : 0.68, lift = (fast ? 0.17 : 0.12) * (camel.adult ? 1 : 0.7);
    const offsets = fast ? [0, 0.5, 0, 0.5] : [0.25, 0.75, 0, 0.5];
    if (moving) camel.phase = (camel.phase + delta * (pivoting ? turn.phaseRate : camel.speed / stride)) % 1;
    camel.y = this.field.ground(camel.x, camel.z);
    const bodyY = rig.stand - camel.bow * 0.34 - camel.crouch * (rig.stand - 0.55) + (moving ? Math.abs(Math.sin(camel.phase * TAU * 2)) * 0.015 : 0);
    rig.body.position.y = bodyY;
    rig.body.rotation.z = moving ? Math.sin(camel.phase * TAU) * (fast ? 0.045 : 0.02) : 0;
    rig.legs.forEach((leg, index) => {
      let targetZ = leg.origin.z, liftY = 0;
      if (moving && camel.crouch < 0.2) {
        const u = (camel.phase + offsets[index]) % 1, half = stride / 2;
        if (u < duty) targetZ = leg.origin.z + half - stride * (u / duty);
        else { const s = (u - duty) / (1 - duty); targetZ = leg.origin.z - half + stride * s; liftY = lift * Math.sin(Math.PI * s); }
      } else if (camel.crouch > 0.05) targetZ = leg.origin.z + (leg.front ? 0.5 : 0.35) * camel.crouch;
      if (camel.bow > 0.01 && !moving) targetZ += (leg.front ? 0.42 : 0.08) * camel.bow;
      placeLeg(leg, targetZ, liftY - bodyY, moving ? -0.1 * Math.cos((camel.phase + offsets[index]) * TAU) : 0);
    });
    // Neck: rest S-curve, with head bob while walking, grazing, reaching and calling.
    const rest = rig.neckRest, g = rig.neckGain, [a, b, c] = rig.segments, swing = moving ? Math.sin(camel.phase * TAU * 2) : 0, curiosity = camel.state === 'attend' ? 1.6 : 1;
    a.rotation.x = rest[0] + g * (0.5 * camel.lower + 0.38 * camel.reach - 0.08 * camel.call) + swing * 0.03;
    b.rotation.x = rest[1] + g * (0.98 * camel.lower + 0.5 * camel.reach - 0.2 * camel.call) + swing * 0.06;
    c.rotation.x = rest[2] + g * (0.5 * camel.lower - 0.1 * camel.reach + 0.55 * camel.call) + swing * 0.07;
    a.rotation.z = Math.sin(t * 0.8) * 0.05 * curiosity; b.rotation.z = Math.sin(t * 1.15 + 1) * 0.08 * curiosity; c.rotation.z = Math.sin(t * 1.6 + 2) * 0.06 * curiosity;
    a.rotation.y = camel.headYaw * 0.4 + turn.neckBend; b.rotation.y = camel.headYaw * 0.3 + turn.neckBend * 0.6; rig.head.rotation.y = camel.headYaw * 0.3 + turn.headLead * 0.6;
    rig.head.rotation.x = rig.headRestAngle - 0.35 * g * camel.call + (camel.reach * 0.15 * g) + 0.05 * Math.sin(t * 1.9) * (camel.state === 'attend' ? 1 : 0.3);
    // Jaw: slow side-to-side chewing, wide open when calling.
    const chewing = camel.chew * (0.5 + 0.5 * Math.sin(t * 0.4));
    rig.jaw.rotation.x = 0.03 + chewing * Math.max(0, Math.sin(t * 6.5)) * 0.07 + camel.call * (rig.photo ? 0.25 : 0.5); rig.jaw.rotation.y = chewing * Math.sin(t * 3.25) * 0.09;
    // Blink, ears and tail.
    const blink = Math.sin(t * 0.7) > 0.985 ? 0.3 : 1;
    rig.eyelids.forEach(lid => { lid.scale.y = 1; lid.position.y = (lid.position.y > 0 ? 0.098 : 0.098) - (1 - blink) * 0.03; });
    if (!rig.photo) rig.ears.forEach((ear, index) => { ear.rotation.z = (index ? -1 : 1) * (0.05 + 0.1 * Math.sin(t * 1.3 + index)) + camel.call * 0.1; });
    rig.tail.rotation.x = 0.1 + Math.sin(t * 1.9) * 0.04 + (moving ? 0.1 : 0); rig.tail.rotation.z = Math.sin(t * 2.7) * (Math.sin(t * 0.3) > 0.8 ? 0.7 : 0.12); rig.tail.rotation.y = turn.tailSwing;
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
    scorpion.yawRate = updateYawRate(scorpion.yawRate ?? 0, scorpion.lastHeading ?? scorpion.heading, scorpion.heading, delta); scorpion.lastHeading = scorpion.heading;
    // Turning on the spot (to face the walker) the feet shuffle round instead of the body spinning on frozen legs.
    const pivoting = turnPose({ yawRate: scorpion.yawRate, speed: scorpion.speed, length: 0.2 }).pivot && scorpion.state !== 'rest';
    const moving = scorpion.state === 'wander' || lunge || pivoting;
    if (moving) scorpion.legPhase += delta * (lunge ? 24 : pivoting && scorpion.state !== 'wander' ? 6 : 8);
    // Tail: relaxed curl; in threat it rises higher and sweeps side to side (one sweep = one swing); in a lunge it whips forward.
    const swingAngle = threat ? Math.sin(scorpion.swingClock / scorpionSwingTime * TAU) : 0, whip = lunge ? Math.min(1, scorpion.lunge * 5) : 0;
    rig.tail.forEach((segment, index) => {
      if (rig.photo) {
        // The scan's tail already arches over the back; the bones only move away from that pose. Swings go sideways (about the fore-aft axis low down, the vertical one up top).
        segment.rotation.x = 0.1 * scorpion.raise * (index ? 1 : 0.2) + 0.28 * whip * (index + 1) / 5 + Math.sin(t * 1.3 + index) * 0.015 * (1 - scorpion.raise);
        const sweep = swingAngle * (0.5 - index * 0.06) * scorpion.raise + (lunge ? 0 : Math.sin(t * 0.7 + index) * 0.02);
        segment.rotation.z = index < 3 ? sweep : 0; segment.rotation.y = index < 3 ? 0 : sweep;
        return;
      }
      const curl = -0.34 - 0.1 * scorpion.raise * (index ? 1 : 0.2) + 0.28 * whip * (index + 1) / 5 + Math.sin(t * 1.3 + index) * 0.015 * (1 - scorpion.raise);
      segment.rotation.x = curl; segment.rotation.y = swingAngle * (0.55 - index * 0.06) * scorpion.raise + (lunge ? 0 : Math.sin(t * 0.7 + index) * 0.02);
    });
    // Claws: forward and low when calm; raised and spread when threatened; thrust out in the lunge.
    rig.claws.forEach((arm, index) => {
      const side = index ? 1 : -1;
      if (rig.photo) { arm.rotation.y = side * (0.45 * scorpion.raise + (threat ? Math.sin(t * 9 + index) * 0.08 : 0)); arm.rotation.x = -0.45 * scorpion.raise - 0.3 * whip; return; }
      arm.rotation.y = side * (0.55 + 0.45 * scorpion.raise + (threat ? Math.sin(t * 9 + index) * 0.08 : 0)); arm.rotation.x = -0.45 * scorpion.raise - 0.3 * whip;
    });
    rig.clawTips.forEach((finger, index) => { finger.rotation.y = (index ? 1 : -1) * (0.15 + 0.3 * scorpion.raise * (0.6 + 0.4 * Math.sin(t * 4))); });
    rig.legs.forEach((leg, index) => { leg.rotation.x = moving ? Math.sin(scorpion.legPhase + (index % 2 ? Math.PI : 0) + Math.floor(index / 2) * 1.5) * 0.35 : 0; leg.rotation.z = 0; });
    rig.body.rotation.x = -0.12 * scorpion.raise; rig.body.position.y = (rig.photo ? 0 : 0.011 * rig.scale) + 0.006 * scorpion.raise * rig.scale;
    // The scan's legs are part of its body, so a walking scorpion rocks a little instead.
    if (rig.photo) rig.body.rotation.z = moving ? Math.sin(scorpion.legPhase * 0.5) * 0.03 : 0;
    scorpion.y = this.field.ground(scorpion.x, scorpion.z);
    rig.root.position.set(scorpion.x, scorpion.y, scorpion.z); rig.root.rotation.y = scorpion.heading;
    scorpion.animal.home.set(scorpion.x, scorpion.y, scorpion.z);
  }

  // --- Squirrels, lizards, spiders and beetles -----------------------------------------------------------------------------

  private spawnCritter(kind: Exclude<DesertCreature, CamelKind | ScorpionKind>, index: number): void {
    const rig = kind === 'monitor' || kind === 'agama' ? createLizard(kind, index + 1) : kind === 'tarantula' ? createTarantula() : kind === 'suslik' ? createSuslik(index + 1) : createBeetle(kind);
    // Monitors of every age: old giants (about 1.4 m), grown lizards and the small ones the scan shows.
    if (kind === 'monitor') rig.root.scale.setScalar([1.5, 1.3, 1, 1.4, 1.15, 0.8][index % 6]);
    const colony = kind === 'suslik' ? this.colonies[index % colonyCount] : undefined;
    const burrow = kind === 'suslik' ? colony!.burrows[Math.floor(index / colonyCount) % colony!.burrows.length] : kind === 'monitor' ? colonyCount * burrowsPerColony + index % loneBurrows : kind === 'tarantula' ? colonyCount * burrowsPerColony + loneBurrows + index % tarantulaBurrows : -1, home = burrow >= 0 ? this.burrows[burrow % this.burrows.length] : this.pick();
    const spot = burrow >= 0 ? { x: home.x + (kind === 'tarantula' ? 0.3 : 0.5), z: home.z } : { x: home.x, z: home.z };
    if (kind === 'tarantula') rig.root.scale.setScalar(1.3);
    const critter: Critter = {
      kind, animal: this.instance(kind, rig.root, spot.x, spot.z), rig, x: spot.x, z: spot.z, y: 0, heading: this.random() * TAU, speed: 0, timer: 1 + this.random() * 8, seed: this.random() * 50, phase: this.random(), state: 'idle', home: { x: spot.x, z: spot.z },
      hide: 0, burrow: burrow >= 0 ? burrow % this.burrows.length : -1, sentinel: 0, flick: 0, calls: 0, colony, crouch: 0, headYaw: 0, callAt: -10, pitch: 0.88 + this.random() * 0.3,
    };
    if (critter.burrow >= 0 && !colony) this.burrows[critter.burrow].owner = critter;
    if (colony) colony.members.push(critter);
    this.critters.push(critter); this.poseCritter(critter, 0);
  }

  private ranges(kind: DesertCreature): { alert: number; flee: number; run: number } {
    return ({ suslik: { alert: 10, flee: 6, run: 5.2 }, monitor: { alert: 14, flee: 7, run: 4.2 }, agama: { alert: 7, flee: 3.5, run: 3.4 }, tarantula: { alert: 4, flee: 1.6, run: 1.1 } } as Record<string, { alert: number; flee: number; run: number }>)[kind] ?? { alert: 0, flee: 0, run: 0 };
  }

  private updateCritter(c: Critter, delta: number, viewer: THREE.Vector3, hooks: DesertHooks): void {
    if (c.kind === 'suslik' && c.colony) { this.updateSuslik(c, delta, viewer, hooks); return; }
    if (c.kind === 'tarantula') { this.updateTarantula(c, delta, viewer, hooks); return; }
    const dx = viewer.x - c.x, dz = viewer.z - c.z, distance = Math.hypot(dx, dz), away = Math.atan2(-dx, -dz), toViewer = Math.atan2(dx, dz);
    const flighty = c.kind === 'suslik' || c.kind === 'monitor' || c.kind === 'agama', range = this.ranges(c.kind), burrow = c.burrow >= 0 ? this.burrows[c.burrow] : null;
    c.timer -= delta;
    if (flighty) {
      if (c.state === 'dive' || c.state === 'hidden' || c.state === 'peek' || c.state === 'emerge') { this.updateHoleDweller(c, delta, distance, toViewer, range); this.poseCritter(c, delta); return; }
      const wasWarning = !!c.animal.warning, call = hooks.advance(c.animal, distance, delta);
      if (call) { c.calls++; if (c.kind === 'suslik') hooks.sound('suslik-whistle', distance, 1, 1); else if (c.kind === 'monitor') hooks.sound('monitor-hiss', distance, 1, 0.9); hooks.cry(c.animal, distance, c.calls === 1); hooks.discover(c.animal); }
      if (!c.animal.warning && !wasWarning && c.animal.mood === 'idle') c.calls = 0;
      if (c.animal.mood === 'fleeing') {
        // Run for the burrow (monitors never vanish underground: they bolt across the sand straight away from the walker).
        if (c.state !== 'flee') { c.state = 'flee'; // Two ways to run, chosen at random: a monitor either bolts across the sand away from the walker, or (if its hole is near and not on the walker's side) runs for the hole and goes in.
          const hx = burrow ? burrow.x - c.x : 0, hz = burrow ? burrow.z - c.z : 0, hl = Math.hypot(hx, hz);
          c.toHole = !!burrow && (c.kind !== 'monitor' || (this.random() < 0.5 && hl < 16 && (hx * -dx + hz * -dz) > 0.3 * hl * Math.max(distance, 0.01)));
          c.fleeTarget = c.toHole && burrow ? { x: burrow.x, z: burrow.z } : undefined; hooks.discover(c.animal); }
        const target = c.fleeTarget, heading = this.clearHeading(c.x, c.z, target ? Math.atan2(target.x - c.x, target.z - c.z) : away, 0.7 + c.speed * 0.25);
        c.heading = turnToward(c.heading, heading, 7, delta); c.speed += (range.run - c.speed) * Math.min(1, delta * 6);
        c.x += Math.sin(c.heading) * c.speed * delta; c.z += Math.cos(c.heading) * c.speed * delta;
        if (!this.field.walkable(c.x, c.z)) { c.x -= Math.sin(c.heading) * c.speed * delta; c.z -= Math.cos(c.heading) * c.speed * delta; c.heading += 1.5; }
        if (target && Math.hypot(target.x - c.x, target.z - c.z) < 0.35) { c.state = 'dive'; c.x = target.x; c.z = target.z; c.speed = 0; c.hide = 0; }
      } else if (c.animal.mood === 'alert') {
        c.state = 'alert'; c.speed = 0; c.heading = turnToward(c.heading, toViewer, 3, delta); c.sentinel = 1;
      } else {
        if (c.state === 'alert' || c.state === 'flee') { c.state = 'idle'; c.timer = 1 + this.random() * 3; }
        this.idleCritter(c, delta, distance);
      }
    } else this.idleBug(c, delta, distance, toViewer, hooks);
    this.poseCritter(c, delta);
  }


  /** A monitor at its hole: goes in slowly, waits below, and while the walker is in sight puts its head out to look about, then ducks back; it comes out only once the walker is gone. */
  private updateHoleDweller(c: Critter, delta: number, distance: number, toViewer: number, range: { alert: number; flee: number; run: number }): void {
    const t = this.elapsed + c.seed, move = (target: number, rate: number) => { c.hide += Math.sign(target - c.hide) * Math.min(Math.abs(target - c.hide), delta * rate); };
    c.speed = 0; const sight = range.alert + 6;
    if (c.state === 'dive') { move(1, 0.7); if (c.hide > 0.98) { c.hide = 1; c.state = 'hidden'; c.timer = 3 + this.random() * 4; } }
    else if (c.state === 'hidden') {
      move(1, 2.5);
      if (c.timer <= 0) {
        if (distance > sight) { c.state = 'emerge'; c.animal.mood = 'idle'; c.animal.warning = undefined; }
        else if (distance > 2.5) { c.state = 'peek'; c.timer = 3 + this.random() * 3; }
        else c.timer = 2;
      }
    } else if (c.state === 'peek') {
      move(0.55, 1.5); c.heading = turnToward(c.heading, toViewer + Math.sin(t * 0.9) * 0.9, 1.6, delta);
      if (distance < 2.5 || c.timer <= 0) { c.state = 'hidden'; c.timer = distance < 2.5 ? 5 : 3 + this.random() * 5; }
    } else {
      move(0, 0.8); c.animal.mood = 'idle';
      if (c.hide < 0.02) { c.hide = 0; c.state = 'idle'; c.timer = 1 + this.random() * 3; }
    }
  }

  /** An eagle has taken a ground squirrel near (x, z): the nearest one feeding in the open is gone for a few minutes and the colony bolts for its holes. */
  seizeSuslik(x: number, z: number, radius = 14): boolean {
    let best: Critter | undefined, bestGap = radius;
    for (const c of this.critters) {
      if (c.kind !== 'suslik' || !c.colony || c.state === 'hidden' || c.state === 'dive' || c.state === 'taken' || c.state === 'peek' || c.state === 'emerge') continue;
      const gap = Math.hypot(c.x - x, c.z - z); if (gap < bestGap) { bestGap = gap; best = c; }
    }
    if (!best) return false;
    best.state = 'taken'; best.timer = 150 + this.random() * 120; best.speed = 0; best.animal.mesh.visible = false; best.animal.mood = 'idle'; best.animal.warning = undefined;
    if (best.colony!.sentinel === best) best.colony!.sentinel = null;
    best.colony!.alarm = Math.max(best.colony!.alarm, 12);
    return true;
  }

  // --- Tarantulas ----------------------------------------------------------------------------------------------------------

  /**
   * A wolf spider lives at its own hole: it sits in the mouth, makes short runs after prey with long stops, and goes down to rest.
   * A walker who comes close is faced; it rears on its hind legs and sways its forelegs three times, and if he has not gone it rushes him and bites.
   */
  private updateTarantula(c: Critter, delta: number, viewer: THREE.Vector3, hooks: DesertHooks): void {
    const dx = viewer.x - c.x, dz = viewer.z - c.z, distance = Math.hypot(dx, dz), toViewer = Math.atan2(dx, dz), spec = tarantulaThreat, hole = this.burrows[c.burrow];
    c.timer -= delta; c.raise ??= 0; c.warned ??= 0; c.clock ??= 0;
    if (c.state === 'bitten') { c.speed = 0; this.poseCritter(c, delta); return; }
    if (distance < 9) hooks.discover(c.animal);
    const inHole = c.state === 'dive' || c.state === 'hidden' || c.state === 'peek' || c.state === 'emerge' || c.state === 'gone';
    const threatened = distance < spec.threat && !inHole && c.state !== 'flee';
    if (inHole) this.updateTarantulaHole(c, delta, distance, toViewer, viewer, hole);
    else if (c.state === 'flee') {
      // Bolting across the sand away from the walker, leaving a trail of prints; once well out of sight it is gone.
      c.clock += delta; c.raise += (0 - c.raise) * Math.min(1, delta * 8);
      c.heading = turnToward(c.heading, this.clearHeading(c.x, c.z, Math.atan2(-dx, -dz), 0.8), 6, delta); c.speed += (2.6 - c.speed) * Math.min(1, delta * 6);
      const nx = c.x + Math.sin(c.heading) * c.speed * delta, nz = c.z + Math.cos(c.heading) * c.speed * delta;
      if (this.field.walkable(nx, nz)) { c.x = nx; c.z = nz; } else c.heading += 1.5;
      if ((distance > 14 && c.clock > 2) || c.clock > 60) { c.state = 'gone'; c.hide = 1; c.speed = 0; c.timer = 25 + this.random() * 30; }
    } else if (c.state === 'charge') {
      c.clock += delta; c.heading = turnToward(c.heading, toViewer, 9, delta); c.speed = spec.charge; c.raise += (0 - c.raise) * Math.min(1, delta * 8);
      const step = Math.min(Math.max(0, distance - 0.2), c.speed * delta); c.x += Math.sin(c.heading) * step; c.z += Math.cos(c.heading) * step;
      if (distance < 0.55) { c.state = 'bitten'; c.speed = 0; hooks.sound('monitor-hiss', distance, 1.6, 0.8); hooks.stung('tarantula'); }
      else if (c.clock > spec.chaseTime) { this.retreatTarantula(c, hole, dx, dz, distance); c.speed = 0; c.warned = 0; c.animal.mood = 'idle'; }
    } else if (threatened && c.state !== 'home') {
      if (c.state !== 'threat') { c.state = 'threat'; c.warned = 0; c.clock = 0; hooks.sound('monitor-hiss', distance, 1.7, 0.6); }
      c.speed = 0; c.heading = turnToward(c.heading, toViewer, 4, delta); c.animal.mood = 'alert';
      c.raise += (1 - c.raise) * Math.min(1, delta * 5); c.clock += delta;
      if (c.clock >= spec.warningTime) {
        c.clock -= spec.warningTime; c.warned++;
        if (c.warned >= spec.warnings && distance < spec.strike) { c.state = 'charge'; c.clock = 0; }
        else { hooks.sound('monitor-hiss', distance, 1.7, 0.5); c.warned = Math.min(c.warned, spec.warnings); }
      }
    } else if (c.state === 'threat') {
      // The walker backed off: it holds the pose a moment, then lowers itself and retreats to its hole.
      c.raise += (0 - c.raise) * Math.min(1, delta * 3);
      if (distance > spec.threat + 1.2) { this.retreatTarantula(c, hole, dx, dz, distance); c.warned = 0; c.animal.mood = 'idle'; }
    } else if (c.state === 'home') {
      c.raise += (0 - c.raise) * Math.min(1, delta * 6);
      // It runs to its hole and walks in, head first.
      if (this.walkTo(c, hole.x, hole.z, 1.8, 8, delta)) { c.state = 'dive'; c.hide = 0; c.speed = 0; }
    } else {
      c.raise += (0 - c.raise) * Math.min(1, delta * 4); c.hide = 0;
      if (c.timer <= 0) {
        const roll = this.random(), far = Math.hypot(c.x - hole.x, c.z - hole.z);
        if (far > 6 || roll < 0.14) { c.state = 'home'; }
        else if (roll < 0.52) { c.state = 'idle'; c.speed = 0; c.timer = 3 + this.random() * 12; }
        else { c.state = 'wander'; c.timer = 0.5 + this.random() * 1.6; c.heading += (this.random() - 0.5) * 2.4; c.speed = 0.5 + this.random() * 0.5; }
      }
      if (c.state === 'wander') {
        c.speed += (0.7 - c.speed) * Math.min(1, delta * 3); const nx = c.x + Math.sin(c.heading) * c.speed * delta, nz = c.z + Math.cos(c.heading) * c.speed * delta;
        if (this.field.walkable(nx, nz)) { c.x = nx; c.z = nz; } else c.heading += 2;
        if (c.timer <= 0) { c.state = 'idle'; c.speed = 0; c.timer = 2 + this.random() * 7; }
      }
    }
    this.poseCritter(c, delta);
  }

  /** A walker has backed off or the charge is over: the spider either runs for its hole (if it is near and not on the walker's side) or bolts across the sand. */
  private retreatTarantula(c: Critter, hole: Burrow, dx: number, dz: number, distance: number): void {
    const hx = hole.x - c.x, hz = hole.z - c.z, hl = Math.hypot(hx, hz);
    const toHole = hl < 1.5 || (hl < 10 && (hx * -dx + hz * -dz) > 0.2 * hl * Math.max(distance, 0.01) && this.random() < 0.6);
    c.state = toHole ? 'home' : 'flee'; c.clock = 0;
  }

  /** In the hole: goes in on foot, waits below, then looks out of the mouth while the walker is about (and lets him come close); it comes out only when he is gone. A fled spider is out of sight until it is far away. */
  private updateTarantulaHole(c: Critter, delta: number, distance: number, toViewer: number, viewer: THREE.Vector3, hole: Burrow): void {
    const t = this.elapsed + c.seed, move = (target: number, rate: number) => { c.hide += Math.sign(target - c.hide) * Math.min(Math.abs(target - c.hide), delta * rate); };
    c.speed = 0; c.raise = 0; c.animal.mood = 'idle';
    if (c.state === 'gone') {
      c.hide = 1;
      if (c.timer <= 0 && distance > 14 && Math.hypot(hole.x - viewer.x, hole.z - viewer.z) > 14) { c.x = hole.x; c.z = hole.z; c.state = 'hidden'; c.timer = 2 + this.random() * 4; }
    } else if (c.state === 'dive') { move(1, 0.9); if (c.hide > 0.98) { c.hide = 1; c.state = 'hidden'; c.timer = 4 + this.random() * 8; } }
    else if (c.state === 'hidden') {
      move(1, 2);
      if (c.timer <= 0) {
        if (distance > 12) { c.state = 'emerge'; }
        else if (distance > 0.7) { c.state = 'peek'; c.timer = 6 + this.random() * 8; }
        else c.timer = 2;
      }
    } else if (c.state === 'peek') {
      move(0.5, 1.2); c.heading = turnToward(c.heading, toViewer + Math.sin(t * 0.7) * 0.5, 1.6, delta);
      if (distance < 0.7 || c.timer <= 0) { c.state = 'hidden'; c.timer = distance < 0.7 ? 6 : 4 + this.random() * 6; }
    } else {
      move(0, 0.8);
      if (c.hide < 0.02) { c.hide = 0; c.state = 'idle'; c.timer = 2 + this.random() * 4; }
    }
    this.poseCritter(c, delta);
  }

  // --- Ground squirrel colonies ----------------------------------------------------------------------------------------------

  /** The colony's burrow nearest to a point, favouring holes away from the walker. */
  private nearestHole(colony: Colony, x: number, z: number, viewer?: THREE.Vector3, except = -1): number {
    let best = colony.burrows[0], bestScore = Infinity;
    for (const index of colony.burrows) {
      if (index === except) continue;
      const hole = this.burrows[index], score = Math.hypot(hole.x - x, hole.z - z) + (viewer ? Math.max(0, 8 - Math.hypot(hole.x - viewer.x, hole.z - viewer.z)) * 0.5 : 0);
      if (score < bestScore) { bestScore = score; best = index; }
    }
    return best;
  }
  private dashTo(c: Critter, goal: number, hide: boolean, transit = false): void {
    c.state = 'dash'; c.goal = goal; c.hideAfter = hide; c.transit = transit;
  }
  /** Moves toward a point; true on arrival. */
  /** The heading nearest to the wanted one along which the next step and the one after are open ground, so a running animal goes round a bush or a stone. */
  private clearHeading(x: number, z: number, wanted: number, reach = 0.9): number {
    for (const offset of [0, 0.5, -0.5, 1.0, -1.0, 1.6, -1.6, 2.3, -2.3]) {
      const heading = wanted + offset;
      if (this.field.walkable(x + Math.sin(heading) * reach, z + Math.cos(heading) * reach) && this.field.walkable(x + Math.sin(heading) * reach * 0.5, z + Math.cos(heading) * reach * 0.5)) return heading;
    }
    return wanted;
  }
  private walkTo(c: Critter, x: number, z: number, speed: number, turn: number, delta: number): boolean {
    const gap = Math.hypot(x - c.x, z - c.z);
    if (gap < 0.25) { c.speed = 0; return true; }
    c.heading = turnToward(c.heading, this.clearHeading(c.x, c.z, Math.atan2(x - c.x, z - c.z), Math.min(1.2, 0.5 + c.speed * 0.25)), turn, delta); c.speed += (speed - c.speed) * Math.min(1, delta * 7);
    const step = Math.min(gap, c.speed * delta), nx = c.x + Math.sin(c.heading) * step, nz = c.z + Math.cos(c.heading) * step;
    if (this.field.walkable(nx, nz)) { c.x = nx; c.z = nz; }
    return false;
  }
  private whistle(c: Critter, distance: number, volume: number, hooks: DesertHooks): void {
    c.callAt = this.elapsed; hooks.sound('suslik-whistle', distance, c.pitch ?? 1, volume);
  }

  private updateSuslik(c: Critter, delta: number, viewer: THREE.Vector3, hooks: DesertHooks): void {
    const colony = c.colony!, range = this.ranges('suslik'), dx = viewer.x - c.x, dz = viewer.z - c.z, distance = Math.hypot(dx, dz), toViewer = Math.atan2(dx, dz);
    c.timer -= delta;
    if (c.state === 'taken') {
      // Carried off by an eagle; the colony fills the place again later with a squirrel coming up at its hole.
      c.animal.mesh.visible = false; c.animal.home.set(c.x, c.y, c.z);
      if (c.timer <= 0) { const home = this.burrows[c.burrow]; c.x = home.x; c.z = home.z; c.hide = 1; c.state = 'hidden'; c.timer = 3; c.animal.mesh.visible = true; }
      return;
    }
    const hole = this.burrows[c.burrow];
    // How far the animal has sunk into its hole.
    const depth = c.state === 'hidden' || c.state === 'dive' ? 1 : c.state === 'peek' ? 0.42 : 0, rate = c.state === 'emerge' ? 2.4 : c.state === 'dive' ? 2.6 : 4.5;
    c.hide += Math.sign(depth - c.hide) * Math.min(Math.abs(depth - c.hide), delta * rate);

    if (c.state === 'hidden' || c.state === 'peek' || c.state === 'emerge' || c.state === 'dive') {
      c.speed = 0;
      if (c.state === 'dive') { if (c.hide > 0.98) { c.state = 'hidden'; c.timer = c.divePause ?? 4; } this.poseCritter(c, delta); return; }
      if (c.state === 'hidden') {
        if (c.transit && c.timer <= 0 && c.hide > 0.98) {
          // Squirrels run from hole to hole underground: it comes up at another mouth of the colony.
          const next = this.nearestHole(colony, c.x + (this.random() - 0.5) * 8, c.z + (this.random() - 0.5) * 8, viewer, c.burrow);
          c.burrow = next; c.x = this.burrows[next].x; c.z = this.burrows[next].z; c.transit = false; c.state = 'emerge'; c.heading = this.random() * TAU;
        } else if (!c.transit && c.timer <= 0 && colony.alarm <= 0 && distance > range.alert + 4) { c.state = 'peek'; c.timer = 1.5 + this.random() * 2.5; c.animal.mood = 'idle'; c.animal.warning = undefined; }
      } else if (c.state === 'peek') {
        c.heading = turnToward(c.heading, toViewer, 4, delta);
        if (colony.alarm > 0 && this.elapsed - (c.callAt ?? -10) > 2.2 + (c.seed % 1) * 1.5) { this.whistle(c, distance, 0.65, hooks); hooks.discover(c.animal); }
        if (distance < range.flee * 0.8) { c.state = 'hidden'; c.timer = 3 + this.random() * 4; }
        else if (c.timer <= 0) { if (colony.alarm <= 0 && distance > range.alert + 2) c.state = 'emerge'; else { c.state = 'hidden'; c.timer = 3 + this.random() * 5; } }
      } else if (c.hide < 0.03) { c.state = 'idle'; c.timer = 1 + this.random() * 3; c.hide = 0; }
      this.poseCritter(c, delta); return;
    }

    // The walker: the usual three warning whistles, then flight.
    const wasWarning = !!c.animal.warning, call = hooks.advance(c.animal, distance, delta);
    if (call) { c.calls++; this.whistle(c, distance, 1, hooks); hooks.cry(c.animal, distance, c.calls === 1); hooks.discover(c.animal); }
    if (!c.animal.warning && !wasWarning && c.animal.mood === 'idle') c.calls = 0;
    if (distance < range.alert + 2) colony.alarm = Math.max(colony.alarm, 7);

    if (c.animal.mood === 'fleeing') {
      if (c.state !== 'dash' || !c.hideAfter) { this.dashTo(c, this.nearestHole(colony, c.x, c.z, viewer), true); hooks.discover(c.animal); }
    } else if (c.state === 'dash') {
      // keep running (below)
    } else if (c.animal.mood === 'alert') {
      c.state = 'alert'; c.speed = 0; c.heading = turnToward(c.heading, toViewer, 3, delta);
      if (colony.sentinel === c) colony.sentinel = null;
    } else if (colony.alarm > 0 && c.state !== 'sentinel') {
      // A colony-mate has sounded the alarm: squirrels near the walker go to ground, farther ones stand up and watch.
      if (distance < 18) this.dashTo(c, this.nearestHole(colony, c.x, c.z, viewer), true);
      else { c.state = 'watch'; c.speed = 0; c.heading = turnToward(c.heading, toViewer, 3, delta); }
    } else {
      if (c.state === 'alert' || c.state === 'watch') { c.state = 'idle'; c.timer = 1 + this.random() * 3; }
      this.calmSuslik(c, delta, viewer, hooks, distance, toViewer);
    }

    if (c.state === 'dash') {
      const goal = this.burrows[c.goal ?? c.burrow], run = c.hideAfter || colony.alarm > 0, arrived = this.walkTo(c, goal.x, goal.z, run ? 4.8 : 2.8, run ? 9 : 6, delta);
      if (arrived) {
        c.burrow = c.goal ?? c.burrow; c.x = goal.x; c.z = goal.z; c.speed = 0;
        if (c.hideAfter || c.transit) { c.state = 'dive'; c.divePause = c.transit ? 6 + this.random() * 8 : 10 + this.random() * 25; c.hide = 0; }
        else { c.state = 'look'; c.timer = 3 + this.random() * 4; c.outings = (c.outings ?? 0) + 1; }
      }
    }
    void hole;
    this.poseCritter(c, delta);
  }

  /** A squirrel at ease: sits by its hole, nibbles, runs to another hole, takes its turn on watch. */
  private calmSuslik(c: Critter, delta: number, viewer: THREE.Vector3, _hooks: DesertHooks, distance: number, toViewer: number): void {
    const colony = c.colony!;
    if (c.state === 'sentinel') {
      const post = this.burrows[c.burrow];
      if (!this.walkTo(c, post.x, post.z, 1.9, 5, delta)) return;
      // On the mound: stands tall, and watches the walker once he is within sight, otherwise sweeps the horizon.
      c.heading = distance < 40 ? turnToward(c.heading, toViewer, 1.2, delta) : c.heading + Math.sin(this.elapsed * 0.3 + c.seed) * delta * 0.4;
      if (c.timer <= 0 || colony.sentinel !== c) { c.state = 'idle'; c.timer = 1 + this.random() * 3; if (colony.sentinel === c) colony.sentinel = null; }
      return;
    }
    if (c.state === 'forage') {
      // A quick dart to a new spot.
      const goal = c.fleeTarget;
      if (!goal || this.walkTo(c, goal.x, goal.z, 3.2, 9, delta) || c.timer <= 0) { c.speed = 0; c.state = 'look'; c.timer = 3 + this.random() * 5; c.outings = (c.outings ?? 0) + 1; }
      return;
    }
    if (c.state === 'look') {
      // Stops dead, stands up and looks about; sometimes turns right round.
      c.speed = 0;
      if (this.elapsed > (c.nextTurn ?? 0)) { c.heading += (this.random() - 0.5) * 2.4; c.nextTurn = this.elapsed + 1.2 + this.random() * 2; }
      if (c.timer <= 0) { c.state = 'idle'; c.timer = 0; }
      return;
    }
    if (c.state === 'nibble') { c.speed = 0; if (c.timer <= 0) { c.state = 'look'; c.timer = 2 + this.random() * 3; } return; }
    c.speed = 0; c.hide = Math.max(0, c.hide - delta * 4);
    if (c.timer > 0) return;
    // After three or four outings it goes below to rest for a good while.
    if ((c.outings ?? 0) >= 3 + Math.floor(c.seed % 2)) { c.outings = 0; this.dashTo(c, this.nearestHole(colony, c.x, c.z, undefined), true); return; }
    const roll = this.random();
    if (roll < 0.55) {
      // Dart to a spot on the sparse scrub a few metres away, in a fresh direction.
      const hole = this.burrows[colony.burrows[Math.floor(this.random() * colony.burrows.length)]], spot = this.pick({ x: hole.x, z: hole.z }, 4, 1.2);
      c.fleeTarget = spot; c.state = 'forage'; c.timer = 5;
    } else if (roll < 0.75) { c.state = 'nibble'; c.timer = 3 + this.random() * 5; }
    else if (roll < 0.87) this.dashTo(c, this.nearestHole(colony, c.x + (this.random() - 0.5) * 9, c.z + (this.random() - 0.5) * 9, undefined, c.burrow), false);
    else { c.state = 'look'; c.timer = 3 + this.random() * 4; }
    void viewer;
  }

  /** One member of each colony is always on watch, taking the post in turn. */
  private assignSentinels(delta: number): void {
    for (const colony of this.colonies) {
      colony.alarm = Math.max(0, colony.alarm - delta);
      const on = colony.sentinel;
      if (on && (on.state === 'sentinel' || on.state === 'alert' || on.state === 'watch')) continue;
      colony.sentinel = null;
      const free = colony.members.filter(member => member.state === 'idle' || member.state === 'forage' || member.state === 'nibble');
      if (!free.length) continue;
      const next = free[Math.floor(this.random() * free.length)];
      next.state = 'sentinel'; next.timer = 22 + this.random() * 26; next.burrow = this.nearestHole(colony, next.x, next.z); colony.sentinel = next;
    }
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
    const suslik = c.kind === 'suslik' && !!c.colony;
    const t = this.elapsed + c.seed;
    c.yawRate = updateYawRate(c.yawRate ?? 0, c.lastHeading ?? c.heading, c.heading, delta); c.lastHeading = c.heading;
    const turning = turnPose({ yawRate: c.yawRate, speed: c.speed, length: 0.3 }).pivot && c.state !== 'hidden' && c.state !== 'dive' && c.state !== 'peek' && c.state !== 'emerge' && !(suslik && c.state === 'sentinel');
    const moving = ((c.state === 'wander' || c.state === 'flee' || c.state === 'dash' || c.state === 'forage' || c.state === 'sentinel') && c.speed > 0.03) || turning;
    if (moving) c.phase = (c.phase + delta * Math.max(0.6, c.speed * (c.kind === 'tarantula' || c.kind === 'scarab' || c.kind === 'darkling-beetle' ? 12 : 2.4))) % 1000;
    c.y = this.field.ground(c.x, c.z);
    const root = c.animal.mesh, hidden = c.state === 'hidden' || c.state === 'gone';
    root.visible = suslik ? c.hide < 0.99 : !hidden || c.hide < 1;
    let sink = 0;
    if (suslik) {
      // Up out of the hole: the animal rises through the mouth, which sits on the mound; near a hole it stands on the heap.
      const hole = this.burrows[c.burrow], gap = Math.hypot(hole.x - c.x, hole.z - c.z);
      c.y += hole.top * 0.85 * Math.max(0, 1 - gap / 0.5); sink = c.hide * 0.36;
    } else {
      if (c.kind === 'tarantula') { const hole = this.burrows[c.burrow], gap = Math.hypot(hole.x - c.x, hole.z - c.z); c.y += hole.top * 0.85 * Math.max(0, 1 - gap / 0.3); }
      if (c.state === 'flee' && c.burrow >= 0 && c.kind !== 'tarantula') { const burrow = this.burrows[c.burrow], gap = Math.hypot(burrow.x - c.x, burrow.z - c.z); sink = gap < 0.6 ? (1 - gap / 0.6) * 0.25 : 0; }
    }
    // Diving, the squirrel drops onto its forelegs and goes in nose first; coming up, its head leads and the body follows.
    let pitch = 0, slide = 0;
    if (c.kind === 'tarantula' && (c.state === 'dive' || c.state === 'hidden' || c.state === 'peek' || c.state === 'emerge')) {
      // Walks into the mouth head first, sinking; looking out, the front half is up in the mouth and the abdomen stays below.
      root.rotation.order = 'YXZ'; sink = c.hide * 0.17; slide = c.hide * 0.05; pitch = (c.state === 'dive' ? 0.3 : -0.3) * c.hide;
    } else if (!suslik && (c.state === 'dive' || c.state === 'hidden' || c.state === 'peek' || c.state === 'emerge')) {
      // Into the hole: the lizard sinks and slides forward into the mouth, nose down; looking out, its head comes up and the hindquarters stay below.
      const size = root.scale.x; root.rotation.order = 'YXZ'; sink = c.hide * 0.3 * size; slide = c.hide * 0.25 * size; pitch = (c.state === 'dive' ? 0.5 : -0.4) * c.hide;
    }
    if (suslik) {
      root.rotation.order = 'YXZ';
      if (c.state === 'dive') { pitch = 1.0 * Math.min(1, c.hide * 2.2); slide = 0.14 * c.hide; }
      else if (c.state === 'emerge' || c.state === 'peek') pitch = -0.55 * c.hide;
    }
    root.position.set(c.x + Math.sin(c.heading) * slide, c.y - sink, c.z + Math.cos(c.heading) * slide); root.rotation.y = c.heading; root.rotation.x = pitch;
    if (c.kind === 'monitor' || c.kind === 'agama') this.poseLizard(c, c.rig as LizardRig, t, moving);
    else if (c.kind === 'suslik') this.poseSuslik(c, c.rig as SuslikRig, t, moving, delta);
    else this.poseBug(c, c.rig as CrawlerRig, t, moving);
    c.animal.home.set(c.x, c.y, c.z);
  }

  private poseLizard(c: Critter, rig: LizardRig, t: number, moving: boolean): void {
    const monitor = c.kind === 'monitor', alert = c.state === 'alert' || c.state === 'flee', run = c.state === 'flee';
    rig.legs.forEach((leg, index) => {
      const diagonal = (index === 0 || index === 3) ? 0 : Math.PI, swing = Math.sin(c.phase * TAU * (run ? 2 : 1) + diagonal);
      if (rig.photo) { leg.hip.rotation.x = moving ? swing * (run ? 0.6 : 0.42) : 0; leg.hip.rotation.z = moving ? Math.max(0, -swing) * 0.12 * leg.side : 0; return; }
      leg.hip.rotation.y = moving ? swing * 0.55 * (leg.front ? 1 : -1) * (leg.side === 1 ? 1 : -1) * (leg.side === 1 ? 1 : -1) : 0;
      leg.hip.rotation.z = moving ? Math.max(0, -swing) * 0.5 * leg.side : 0;
    });
    // Body undulates, tail trails (and waves while the animal watches).
    rig.body.rotation.y = moving ? Math.sin(c.phase * TAU * (run ? 2 : 1)) * 0.1 : 0;
    rig.tail.forEach((link, index) => { link.rotation.y = Math.sin(c.phase * TAU * (run ? 2 : 1) - index * 0.7) * (moving ? 0.18 : 0.04 + (alert ? 0.1 : 0)) + Math.sin(t * 0.6 + index) * 0.02; });
    // Alert: rises on the forelegs and holds the head high, gaping and hissing.
    const lift = alert && !run ? 1 : 0;
    rig.body.rotation.x += ((-0.28 * lift - rig.body.rotation.x)) * 0.2; rig.neck.rotation.x = (rig.photo ? 0 : monitor ? -0.25 : -0.1) - 0.25 * lift + Math.sin(t * 0.9) * 0.03;
    rig.neck.rotation.y = c.state === 'peek' ? Math.sin(t * 1.3) * 0.5 : alert ? 0 : Math.sin(t * 0.5) * 0.25;
    rig.jaw.rotation.x = c.animal.warning && (c.animal.warning.elapsed % 2.35) < 1.5 ? 0.4 : 0.02;
    // Tongue: the monitor tastes the air constantly.
    const flicking = monitor ? (Math.sin(t * 1.7) > -0.2 || alert) : false; rig.tongue.visible = flicking && Math.sin(t * 16) > -0.3; rig.tongue.scale.z = 0.6 + 0.4 * Math.abs(Math.sin(t * 12));
    // Agamas bob their bodies in a push-up display when they stop.
    if (!rig.photo && !monitor && !moving && !alert) rig.body.position.y = 0.045 + Math.max(0, Math.sin(t * 2.2)) * 0.004 * (Math.sin(t * 0.3) > 0.6 ? 1 : 0);
  }

  private poseSuslik(c: Critter, rig: SuslikRig, t: number, moving: boolean, delta: number): void {
    if (rig.photo) { this.poseScannedSuslik(c, rig, t, moving, delta); return; }
    const upright = c.state === 'sentinel' || c.state === 'look' || c.state === 'alert' ? 1 : 0, bound = moving ? Math.abs(Math.sin(c.phase * TAU * 2)) : 0;
    rig.body.rotation.x += ((-1.2 * upright + (moving ? Math.sin(c.phase * TAU * 2) * 0.12 : 0)) - rig.body.rotation.x) * 0.25;
    rig.body.position.y = (rig.stand ?? 0.075) + upright * 0.045 + bound * 0.03;
    rig.head.rotation.x = 0.5 * upright + (c.state === 'idle' ? Math.max(0, Math.sin(t * 0.8)) * 0.4 : 0);
    rig.head.rotation.y = c.state === 'sentinel' ? Math.sin(t * 0.7) * 0.7 : 0;
    rig.arms.forEach((arm, index) => { arm.rotation.x = upright ? -0.5 + Math.sin(t * 5 + index) * 0.06 : moving ? Math.sin(c.phase * TAU * 2 + index) * 0.8 : 0; });
    rig.feet.forEach((foot, index) => { foot.rotation.x = upright ? 0.0 : moving ? Math.sin(c.phase * TAU * 2 + Math.PI + index * 0.4) * 0.9 : 0; });
    rig.tail.rotation.x = 0.2 + (c.animal.warning ? Math.sin(t * 9) * 0.25 : 0);
    rig.jaw.rotation.x = c.animal.warning && (c.animal.warning.elapsed % 2.35) < 0.5 ? 0.45 : 0;
  }

  /**
   * The scanned squirrel at rest, in whatever way suits its moment: sitting hunched, rising onto its hind legs to look about and settling again,
   * or lying low like a loaf. It breathes, glances about in quick starts, sniffs, grooms its face with both paws and flicks its tail, each on its own clock
   * so a colony never moves in step. On watch it stands tall; nibbling it bends over its paws; running it stretches out.
   */
  private poseScannedSuslik(c: Critter, rig: SuslikRig, t: number, moving: boolean, delta: number): void {
    const running = (c.state === 'dash' && c.speed > 3) || c.state === 'dive', alert = c.state === 'sentinel' || c.state === 'look' || c.state === 'alert' || c.state === 'watch' || c.state === 'peek' || c.state === 'emerge';
    const sitting = c.state === 'idle' || c.state === 'hidden', stand = rig.stand ?? 0.09, calling = this.elapsed - (c.callAt ?? -10) < 0.55;
    const personal = c.seed % 1, tone = 0.15 + (c.seed * 7 % 1) * 0.2;   // how deep this one sits
    // Each squirrel at ease runs its own slow cycle of rising, sitting and resting low.
    const length = 16 + (c.seed % 9), cycle = ((this.elapsed + c.seed * 3.7) % length) / length;
    const rising = sitting && c.state === 'idle' ? THREE.MathUtils.smoothstep(cycle, 0.02, 0.1) * (1 - THREE.MathUtils.smoothstep(cycle, 0.3, 0.38)) : 0;
    const loaf = sitting && c.state === 'idle' ? THREE.MathUtils.smoothstep(cycle, 0.74, 0.8) * (1 - THREE.MathUtils.smoothstep(cycle, 0.95, 1)) : 0;
    const upright = alert || rising > 0.5;
    const sitTarget = 0.25 + tone * 0.3 + loaf * 0.28;
    const target = alert ? (c.state === 'sentinel' && !moving ? -0.08 : 0) : sitting ? THREE.MathUtils.lerp(sitTarget, -0.06, rising) : running ? 1.12 : c.state === 'nibble' ? 0.92 : 1.0;
    // Rising to full height is a quick pull up; settling back is slower.
    const rate = target < (c.crouch ?? 0) ? 4.2 : 3.2;
    c.crouch = (c.crouch ?? 0) + (target - (c.crouch ?? 0)) * Math.min(1, delta * rate);
    const crouch = c.crouch, bend = Math.min(1, Math.max(0, crouch));
    const standing = upright && !moving ? 1 - Math.min(1, Math.max(0, crouch + 0.1) / 0.35) : 0;
    const hop = moving ? Math.abs(Math.sin(c.phase * TAU)) * (running ? 0.05 : 0.018) : 0;
    // Breathing: the flanks and shoulders rise and fall; faster after a run or when alarmed.
    const breath = Math.sin(t * (running || c.state === 'alert' ? 7 : 2.8)) * (moving ? 0.004 : 0.011);
    rig.body.position.y = stand * (1 - 0.28 * bend) + hop + breath * 0.5;
    rig.body.rotation.x = crouch + (running ? Math.sin(c.phase * TAU) * 0.08 : 0) + breath * 0.8;
    rig.body.rotation.z = standing * (Math.sin(t * 0.45 + personal * 6) * 0.035 + Math.sin(t * 1.3) * 0.008) + (loaf ? 0 : (personal - 0.5) * 0.05 * (1 - bend));
    // Glances: the head holds a heading for a moment and then jumps to another, like a prey animal checking all round.
    const period = alert ? 1.7 : 2.6, step = Math.floor((t + personal * 5) / period), roll = Math.sin(step * 12.9898 + c.seed * 78.233), glance = THREE.MathUtils.smoothstep((t + personal * 5) / period - step, 0, 0.14);
    const previous = Math.sin((step - 1) * 12.9898 + c.seed * 78.233), amplitude = c.state === 'peek' ? 0.7 : alert ? 0.55 : 0.8 - loaf * 0.6;
    const look = c.state === 'sentinel' ? Math.sin(t * 0.7) * 0.45 + Math.sin(t * 2.3) * 0.08 : THREE.MathUtils.lerp(previous, roll, glance) * amplitude;
    c.headYaw = (c.headYaw ?? 0) + (look - (c.headYaw ?? 0)) * Math.min(1, delta * 9);
    rig.head.rotation.y = c.state === 'alert' ? c.headYaw * 0.25 : c.headYaw;
    // Sniffing in bursts, a nod of the head now and then.
    const sniff = Math.max(0, Math.sin(t * 0.55 + personal * 9) - 0.55) * 2.2, groom = !moving && !running && (sitting || c.state === 'sentinel') ? Math.max(0, Math.sin(t * 0.33 + personal * 11) - 0.8) * 5 : 0;
    const pitch = alert ? (calling ? -0.3 : c.state === 'alert' ? -0.12 : 0.02) : -0.55 * bend + (c.state === 'nibble' ? 0.25 + Math.sin(t * 6) * 0.08 : 0);
    rig.head.rotation.x = pitch + sniff * Math.sin(t * 11) * 0.07 + groom * (0.28 + Math.sin(t * 13) * 0.05) + Math.sin(t * 0.8) * 0.02;
    rig.tail.rotation.x = alert ? (calling ? -0.35 : -0.05) : 0.5 * bend - (running ? 0.4 : 0);
    const flick = Math.max(0, Math.sin(t * 0.7 + personal * 5) - 0.93) * 14;
    rig.tail.rotation.z = calling ? Math.sin(t * 22) * 0.12 : Math.sin(t * 0.6 + personal) * 0.06 + flick * Math.sin(t * 25) * 0.15;
    rig.arms.forEach((arm, index) => {
      const side = index ? 1 : -1;
      let hold = alert ? -0.35 : c.state === 'nibble' ? -1.0 + Math.sin(t * 6 + index) * 0.15 : moving ? Math.sin((c.phase + index * 0.5) * TAU) * 0.7 - 0.5 : -0.3 - rising * 0.15;
      // Grooming: both paws come up to the face and rub it, the head dipping to meet them.
      hold = THREE.MathUtils.lerp(hold, -1.55 + Math.sin(t * 15 + index * 1.7) * 0.2, Math.min(1, groom));
      // Standing, the forepaws are held against the chest and fidget a little.
      if (standing > 0.2 && groom < 0.1) hold += Math.sin(t * 1.9 + index * 2.4 + personal * 4) * 0.05 * standing;
      arm.rotation.x += (hold - arm.rotation.x) * Math.min(1, delta * 12); arm.rotation.z = side * (0.05 + groom * 0.18);
    });
    rig.feet.forEach((foot, index) => { foot.rotation.x = moving ? Math.sin((c.phase + index * 0.5) * TAU) * 0.8 : (standing ? 0.12 : 0) + Math.sin(t * 0.4 + index) * 0.01; });
  }

  private poseBug(c: Critter, rig: CrawlerRig, t: number, moving: boolean): void {
    const tarantula = c.kind === 'tarantula', alert = c.state === 'alert' || c.state === 'flee', raise = tarantula ? c.raise ?? 0 : 0;
    rig.legs.forEach((leg, index) => {
      const wave = Math.sin(c.phase * TAU + (index % 2 ? Math.PI : 0) + Math.floor(index / 2) * 1.2), side = index < 4 ? 1 : -1;
      leg.rotation.x = moving ? wave * (c.state === 'charge' ? 0.5 : 0.3) : 0; leg.rotation.z = moving ? Math.max(0, wave) * 0.25 : 0;
      // A threatened tarantula rears on its hind legs and sways the raised forelegs, the front pair wide and high, the second pair half as high.
      if (tarantula && raise > 0.02 && (index % 4) < 2) {
        const front = index % 4 === 0, sway = Math.sin(t * 6.5 + (index < 4 ? 0 : Math.PI) + (front ? 0 : 1.1));
        leg.rotation.x = (front ? -1.25 : -0.8) * raise + sway * 0.35 * raise; leg.rotation.z = side * (0.35 + 0.35 * sway) * raise;
      }
    });
    if (c.state === 'headstand') { rig.body.rotation.x = (rig.photo ? 0.8 : -0.9) + Math.sin(t * 3) * 0.04; rig.body.position.y = rig.photo ? 0 : 0.02; }
    else { rig.body.rotation.x += (0 - rig.body.rotation.x) * 0.2; if (tarantula) { rig.body.rotation.x = -0.75 * raise - (alert ? 0.35 : 0); rig.body.position.y = (rig.photo ? 0 : 0.025) + 0.02 * raise; if (raise > 0.02) rig.body.rotation.z = Math.sin(t * 3.2) * 0.06 * raise; } }
    // The scan's legs are part of its body, so a walking bug sways from side to side instead.
    if (rig.photo) rig.body.rotation.z = moving ? Math.sin(c.phase * TAU * 2) * (tarantula ? 0.025 : 0.05) : 0;
    if (c.kind === 'scarab' && rig.extra[0]) rig.extra[0].rotation.x = moving ? c.phase * 8 : rig.extra[0].rotation.x;
  }

  // --- Frame --------------------------------------------------------------------------------------------------------------

  update(delta: number, viewer: THREE.Vector3, hooks: DesertHooks): void {
    delta = Math.min(delta, 0.05); if (delta <= 0) return;
    this.elapsed += delta;
    // Far animals update at a lower rate (they are out of sight or tiny).
    this.prints.update(delta);
    this.callToTrough(delta, viewer);
    for (const camel of this.camels) { this.updateCamel(camel, delta, viewer, hooks); this.leavePrints(camel, 'camel', viewer, delta, camel.adult ? 1 : 0.6); }
    for (const scorpion of this.scorpions) if (scorpion.state === 'threat' || scorpion.state === 'lunge' || Math.abs(scorpion.x - viewer.x) < 40 && Math.abs(scorpion.z - viewer.z) < 40) { this.updateScorpion(scorpion, delta, viewer, hooks); this.leavePrints(scorpion, 'scorpion', viewer, delta, scorpion.rig.scale); }
    this.assignSentinels(delta);
    for (const critter of this.critters) if (Math.abs(critter.x - viewer.x) < 60 && Math.abs(critter.z - viewer.z) < 60) { this.updateCritter(critter, delta, viewer, hooks); this.leavePrints(critter, critter.kind === 'scarab' || critter.kind === 'darkling-beetle' ? 'beetle' : critter.kind, viewer, delta, critter.kind === 'monitor' ? critter.animal.mesh.scale.x : 1); }
  }

  reset(): void {
    this.prints.clear();
    this.elapsed = 0;
    for (const colony of this.colonies) { colony.alarm = 0; colony.sentinel = null; }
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
