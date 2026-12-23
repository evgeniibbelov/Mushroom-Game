import * as THREE from 'three';
import { maxTurnRate, turnPose, updateYawRate, viewerFacingOffset } from './turning';
import type { AnimalInstance } from './wildlife';
import { isLakeside, lakesideKinds } from './lakeside-types';
import type { LakesideKind, LakesideModel } from './lakeside-types';
import { buildWaterModels } from './lakeside-models-water';
import { buildMammalModels } from './lakeside-models-mammals';
import { createPhotoLakesideMammal } from './wildlife-photo';
import { hybridLakesideBird } from './bird-photo';
import { buildBirdModels } from './lakeside-models-birds';
import { HeronPrey } from './heron-hunt';
import type { BeakFrame, HoldPose } from './heron-hunt';
import { birdWatch } from './bird-watch';

/**
 * The lake's own animals: herons and egrets wading in the shallows, ducks, swans and a cygnet on the water, otters that swim and run along the
 * bank, partridges and black grouse in the meadow, badgers at the wood's edge, an osprey circling and plunging for fish and a kingfisher that darts
 * from its perch. Every one of them follows the game's rule for animals: it notices the walker, calls three times, and only then goes — a bird
 * takes off, a swan or an otter slips away over the water, a badger lopes into the wood.
 */
export { isLakeside } from './lakeside-types';
export type { LakesideKind } from './lakeside-types';

export interface LakesideField {
  ground(x: number, z: number): number;
  waterLevel: number;
  /** Metres from the shoreline: negative on the water, positive on land. */
  shore(x: number, z: number): number;
  /** Open dry ground a land animal may stand on (clear of trees, bushes, water and the world's edge). */
  walkable(x: number, z: number): boolean;
  /** Spots, picked at random: open water, the wading shallows, the bank, and the meadow back from the shore. */
  waterSpot(random: () => number): { x: number; z: number };
  shallowSpot(random: () => number): { x: number; z: number };
  bankSpot(random: () => number): { x: number; z: number };
  meadowSpot(random: () => number): { x: number; z: number };
  /** The lake's centre, for the osprey's circling. */
  centre: { x: number; z: number };
}
export interface LakesideHooks {
  advance(animal: AnimalInstance, distance: number, delta: number): boolean;
  cry(animal: AnimalInstance, distance: number, first: boolean): void;
  flee(animal: AnimalInstance): void;
  splash(x: number, y: number, z: number, strength: number): void;
  /** An expanding ring on the lake at x, z: as an animal steps or settles into the water, and in its wake as it wades or swims. */
  ripple?(x: number, z: number, size: number): void;
}

export const lakesidePopulation: Record<LakesideKind, number> = {
  'grey-heron': 2, 'great-egret': 2, 'mallard-drake': 2, 'mallard-duck': 2, 'mute-swan': 2, 'swan-cygnet': 1, otter: 3, badger: 2,
  partridge: 2, 'black-grouse': 1, 'black-grouse-hen': 1, osprey: 1, kingfisher: 1,
};

type Archetype = 'wader' | 'floater' | 'otter' | 'walker' | 'ground-bird' | 'osprey' | 'kingfisher';
const archetypeOf = (kind: LakesideKind): Archetype => kind === 'grey-heron' || kind === 'great-egret' ? 'wader'
  : kind === 'mallard-drake' || kind === 'mallard-duck' || kind === 'mute-swan' || kind === 'swan-cygnet' ? 'floater'
  : kind === 'otter' ? 'otter' : kind === 'badger' ? 'walker' : kind === 'osprey' ? 'osprey' : kind === 'kingfisher' ? 'kingfisher' : 'ground-bird';

/** How deep each swimmer sits (m below the waterline of its feet's level), and its cruising and fleeing speeds (m/s). */
const swimDrop: Partial<Record<LakesideKind, number>> = { 'mallard-drake': 0.16, 'mallard-duck': 0.16, 'mute-swan': 0.29, 'swan-cygnet': 0.07, otter: 0.32 };
const speeds: Record<LakesideKind, { walk: number; flee: number; fly: number; swim?: number }> = {
  'grey-heron': { walk: 0.35, flee: 0.9, fly: 9 }, 'great-egret': { walk: 0.35, flee: 0.9, fly: 9.5 },
  'mallard-drake': { walk: 0.8, flee: 4.5, fly: 15 }, 'mallard-duck': { walk: 0.8, flee: 4.5, fly: 15 },
  'mute-swan': { walk: 0.7, flee: 3.2, fly: 0 }, 'swan-cygnet': { walk: 0.6, flee: 2.6, fly: 0 },
  otter: { walk: 1.1, flee: 5.5, fly: 0, swim: 2.4 }, badger: { walk: 0.9, flee: 5.5, fly: 0 },
  partridge: { walk: 0.6, flee: 3.8, fly: 14 }, 'black-grouse': { walk: 0.6, flee: 3.6, fly: 13 }, 'black-grouse-hen': { walk: 0.6, flee: 3.6, fly: 13 },
  osprey: { walk: 0, flee: 0, fly: 11 }, kingfisher: { walk: 0, flee: 0, fly: 13 },
};

type State = 'idle' | 'wander' | 'forage' | 'strike' | 'dabble' | 'rest' | 'fly' | 'land' | 'flee' | 'dive' | 'under' | 'perch' | 'circle' | 'plunge' | 'climb' | 'groom' | 'stalk' | 'freeze' | 'swallow';
interface Flight {
  from: THREE.Vector3; to: THREE.Vector3; t: number; duration: number; peak: number; onLand: State;
  /** A heron's flight, flown by distance rather than by the clock: seconds since it began, metres flown, ground speed, the whole run, splashes made. */
  heron?: { age: number; s: number; v: number; dist: number; splashes: number; wet: boolean };
}
/** A heron's wings, legs, neck and crouch while it takes off, flies and lands (see LakesideLife.heronFly). Wing rate in beats per second. */
interface AirPose { rate: number; amp: number; raise: number; legs: number; neck: number; crouch: number; bob: number }
interface Creature {
  kind: LakesideKind; archetype: Archetype; animal: AnimalInstance; model: LakesideModel; parts: Record<string, THREE.Object3D | undefined>;
  x: number; z: number; y: number; heading: number; speed: number; state: State; timer: number; phase: number; seed: number;
  target?: { x: number; z: number }; flight?: Flight;
  fold: number; flap: number; lift: number; neck: number; head: number; headYaw: number; jaw: number; pitch: number; roll: number; tipUp: number; sink: number;
  /** A wader's body bowed forward from the hips (the legs stay upright), for the strike. Wingbeat phase (radians), and a heron's flight pose. */
  bow: number; wing: number; air?: AirPose;
  /** 0 on land, 1 swimming: blends an otter between its standing lope and the stretched, low swimming pose. */
  swim: number;
  /** A heron's quarry while it hunts, and whether its strike has already landed. */
  prey?: HeronPrey; struck?: boolean;
  /** Place among animals of its kind (how far to one side it looks when it faces the walker); smoothed turning rate and last heading (the feet shuffle while the body pivots). */
  rank: number; yawRate: number; lastHeading: number;
  mother?: Creature; mate?: Creature; callAt: number; nextCallAt: number; stride: number; perch?: { x: number; z: number; y: number }; orbit?: number; notice: number;
  /** Whether it was in the water last frame (unset before its first), and when it may next leave a ring in its wake. */
  wet?: boolean; wakeAt?: number;
}

const TAU = Math.PI * 2;
/** A flying bird's legs, as a tilt back from straight down in the world (radians): pulled up along the body, a touch below level. */
const legTrail = 1.47;
const huntStates: State[] = ['stalk', 'freeze', 'strike', 'swallow'];
const strikeLength = 0.9;
/** Seconds from lifting the prey out of the water to standing easy again with it swallowed. */
const swallowLength = 4.4;
const pulse = (u: number, at: number, width: number) => u <= at || u >= at + width ? 0 : Math.sin((u - at) / width * Math.PI);
const lerp = THREE.MathUtils.lerp;

/**
 * A heron swallowing its catch, `u` seconds in: held crosswise and struggling, it is juggled round head first with two flicks of the head; the
 * head is thrown back, beak to the sky, and the prey goes down in three gulps; the lump runs down the neck as the head comes level, and a
 * shake of the head ends it. Neck, head and jaw angles as in LakesideLife.pose, the head's sideways shake, and how the prey sits (HoldPose).
 */
export function swallowPose(u: number): { neck: number; head: number; jaw: number; yaw: number; hold: HoldPose } {
  const toss = pulse(u, 0.35, 0.24) + pulse(u, 0.85, 0.24);
  const back = smooth(u, 1.15, 1.5) * (1 - smooth(u, 2.9, 3.6));
  let gulp = 0, slide = 0;
  for (const at of [1.55, 1.95, 2.35]) { gulp = Math.max(gulp, pulse(u, at, 0.32)); slide += smooth(u, at + 0.04, at + 0.26) / 3; }
  const done = smooth(u, 2.65, 2.85);
  return {
    neck: 0.15 - 0.1 * toss - 0.45 * back + 0.12 * gulp * (1 - done),
    head: -0.1 - 0.5 * toss - 0.9 * back + 0.12 * gulp * (1 - done),
    jaw: Math.max(0.35 * toss, back * (1 - done) * (0.25 + 0.2 * gulp)),
    yaw: Math.sin((u - 3.75) * 22) * 0.28 * pulse(u, 3.75, 0.45),
    hold: {
      turn: smooth(u, 0.33, 0.55) * 0.5 + smooth(u, 0.83, 1.05) * 0.5, slide, lump: u > 2.5 ? (u - 2.5) / 1.4 : -1,
      thrash: 1 - smooth(u, 0.9, 1.3) * 0.85 - smooth(u, 1.5, 1.8) * 0.15,
    },
  };
}
const angleDifference = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const smooth = (value: number, from: number, to: number) => { const t = Math.min(1, Math.max(0, (value - from) / (to - from))); return t * t * (3 - 2 * t); };
const approach = (current: number, target: number, rate: number, delta: number) => current + (target - current) * Math.min(1, rate * delta);

/** How high above the bank the kingfisher's perch is: the top of the stake it sits on. */
const perchHeight = 1.15;
let stakeMaterial: THREE.MeshStandardMaterial | undefined;
/** A weathered stake driven into the bank, with a stub of side twig; its origin is the top, where the kingfisher's feet grip. */
function buildStake(): THREE.Group {
  stakeMaterial ??= new THREE.MeshStandardMaterial({ color: '#6e6151', roughness: 0.95 });
  const group = new THREE.Group(), depth = 0.2, length = perchHeight + depth;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.035, length, 7), stakeMaterial);
  pole.position.y = -length / 2;
  const twig = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.012, 0.22, 5), stakeMaterial);
  twig.position.set(0.06, -0.42, 0); twig.rotation.z = -0.95;
  for (const mesh of [pole, twig]) { mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh); }
  return group;
}

/** The reach of a heron's strike: how close to its quarry it creeps before it freezes, and how far the neck darts. Tuned against the model in lakeside.test.ts. */
const herons = { reach: 0.55, scanReach: 0.42, scanDart: { neck: 1.15, head: -0.75, bow: 1.1 }, procDart: { neck: 1.55, head: -0.1, bow: 0.55 } };
/** Where the scanned heron holds its prey: installed on the model by attachBirdPhoto (bird-photo.ts). */
interface ScanBeak { shown(): boolean; head: THREE.Object3D; neck: THREE.Object3D; bite: THREE.Vector3; gape: THREE.Vector3; gullet: THREE.Vector3[] }
/** The same on the procedural heron and egret (lakeside-models-water.ts): grip and gape in head space, the S of the gullet in neck space, top first. */
const proceduralBeak = {
  bite: new THREE.Vector3(0, -0.006, 0.15), gape: new THREE.Vector3(0, -0.006, 0.05),
  gullet: [[0, 0.27, 0.07], [0, 0.22, 0.032], [0, 0.17, 0.058], [0, 0.11, 0.084], [0, 0.05, 0.066], [0, 0, 0.02]].map(([x, y, z]) => new THREE.Vector3(x, y, z)),
};

export class LakesideLife {
  readonly creatures: Creature[] = [];
  private readonly field: LakesideField;
  private readonly random: () => number;
  private readonly group = new THREE.Group();
  private elapsed = 0;
  private posts: { x: number; z: number; y: number }[] = [];
  /** The kingfisher's perches made visible: weathered stakes on the bank, their tops where its feet grip. */
  private readonly stakes = new THREE.Group();
  /** Hunts begun so far: they alternate between fish and frogs so both are seen. */
  private hunts = 0;

  constructor(parent: THREE.Object3D, field: LakesideField, random: () => number) {
    this.field = field; this.random = random;
    this.group.name = 'Lakeside animals'; parent.add(this.group);
    this.stakes.name = 'Kingfisher perches'; parent.add(this.stakes);
    const builders: Record<string, () => LakesideModel> = { ...buildWaterModels, ...buildMammalModels, ...buildBirdModels };
    let swan: Creature | undefined, drake: Creature | undefined;
    for (const kind of lakesideKinds) for (let index = 0; index < lakesidePopulation[kind]; index++) {
      const model = (kind === 'otter' || kind === 'badger' ? createPhotoLakesideMammal(kind) : undefined) ?? builders[kind]();
      hybridLakesideBird(kind, model);
      model.group.rotation.order = 'YXZ'; model.group.userData.animalKind = kind; this.group.add(model.group);
      const parts: Record<string, THREE.Object3D | undefined> = {};
      model.group.traverse(object => { if (object.name && parts[object.name] === undefined) parts[object.name] = object; });
      const animal: AnimalInstance = { kind, mesh: model.group, mood: 'idle', direction: new THREE.Vector3(0, 0, 1), phase: random() * 6, home: new THREE.Vector3() };
      const creature: Creature = {
        kind, rank: index, yawRate: 0, lastHeading: 0, archetype: archetypeOf(kind), animal, model, parts, x: 0, z: 0, y: 0, heading: random() * TAU, speed: 0, state: 'idle', timer: 0, phase: random() * TAU, seed: random() * 100,
        fold: 1, flap: 0, lift: 0, neck: 0, head: 0, headYaw: 0, jaw: 0, pitch: 0, roll: 0, tipUp: 0, sink: 0, swim: 0, bow: 0, wing: random() * TAU, callAt: -99, nextCallAt: 6 + random() * 25, stride: 0, notice: 0,
      };
      if (kind === 'mute-swan' && !swan) swan = creature;
      if (kind === 'mute-swan' && swan && creature !== swan) creature.mate = swan;
      if (kind === 'swan-cygnet') creature.mother = swan;
      if (kind === 'mallard-drake') drake = drake ?? creature;
      this.creatures.push(creature);
    }
    for (const creature of this.creatures) if (creature.kind === 'mallard-duck') creature.mate = this.creatures.find(other => other.kind === 'mallard-drake' && !this.creatures.some(item => item.mate === other));
    for (const creature of this.creatures) if (creature.mate && creature.mate.mate === undefined) creature.mate.mate = creature;
    this.reset();
  }

  get animals(): AnimalInstance[] { return this.creatures.map(creature => creature.animal); }

  reset(): void {
    const { field, random } = this;
    this.posts = [];
    for (let attempt = 0; attempt < 12; attempt++) { const spot = field.bankSpot(random); this.posts.push({ ...spot, y: field.ground(spot.x, spot.z) }); }
    this.placeStakes();
    let swanSpot = field.waterSpot(random);
    for (const c of this.creatures) {
      this.dropPrey(c);
      let spot: { x: number; z: number };
      switch (c.archetype) {
        case 'wader': spot = field.shallowSpot(random); break;
        case 'floater': spot = c.mother ? { x: swanSpot.x + 1.2, z: swanSpot.z + 0.8 } : c.kind === 'mute-swan' ? swanSpot : field.waterSpot(random); break;
        case 'otter': spot = random() < 0.5 ? field.waterSpot(random) : field.bankSpot(random); break;
        case 'walker': case 'ground-bird': spot = field.meadowSpot(random); break;
        case 'osprey': spot = field.waterSpot(random); break;
        default: spot = this.posts[Math.floor(random() * this.posts.length)] ?? field.bankSpot(random);
      }
      if (c.kind === 'mute-swan' && c.mate === undefined) swanSpot = spot;
      if (c.kind === 'mute-swan' && c.mate && c.mate.x !== 0) spot = { x: c.mate.x + 2.4, z: c.mate.z + 1.4 };
      Object.assign(c, { x: spot.x, z: spot.z, heading: random() * TAU, speed: 0, state: 'idle' as State, timer: 1 + random() * 6, target: undefined, flight: undefined, fold: 1, flap: 0, lift: 0, neck: 0, head: 0, headYaw: 0, jaw: 0, pitch: 0, roll: 0, tipUp: 0, sink: 0, swim: 0, bow: 0, air: undefined });
      if (c.archetype === 'kingfisher') { const post = this.posts[0]; c.perch = { x: post.x, z: post.z, y: post.y + perchHeight }; c.x = post.x; c.z = post.z; c.state = 'perch'; }
      if (c.archetype === 'osprey') { c.state = 'circle'; c.orbit = random() * TAU; c.fold = 0; }
      c.y = this.groundOf(c);
      c.animal.mood = 'idle'; c.animal.warning = undefined; c.animal.mesh.visible = true; c.animal.home.set(c.x, c.y, c.z);
      this.pose(c, 0);
    }
  }

  /** Stands a stake under every perch, its top at the height the kingfisher sits (perchHeight above the ground), so the bird never hangs in the air. */
  private placeStakes(): void {
    const { random } = this;
    while (this.stakes.children.length < this.posts.length) this.stakes.add(buildStake());
    this.posts.forEach((post, index) => {
      const stake = this.stakes.children[index];
      // The stake hangs from its top, so leaning it keeps the top under the bird's feet and only swings the buried foot.
      stake.position.set(post.x, post.y + perchHeight, post.z);
      stake.rotation.set((random() - 0.5) * 0.14, random() * TAU, (random() - 0.5) * 0.14);
      stake.visible = true;
    });
    for (let index = this.posts.length; index < this.stakes.children.length; index++) this.stakes.children[index].visible = false;
  }

  // --- Helpers ------------------------------------------------------------------------------------------------------

  private groundOf(c: Creature): number {
    const ground = this.field.ground(c.x, c.z);
    if (c.archetype === 'osprey') return this.field.waterLevel + 26;
    if (c.archetype === 'kingfisher' && c.perch && c.state === 'perch') return c.perch.y;
    if (c.archetype === 'floater' || (c.archetype === 'otter' && this.field.shore(c.x, c.z) < 0.2)) return Math.max(ground, this.field.waterLevel) - (swimDrop[c.kind] ?? 0);
    return ground;
  }
  private inWater(c: Creature): boolean { return this.field.shore(c.x, c.z) < -0.4; }
  private distanceTo(c: Creature, viewer: THREE.Vector3): number { return Math.hypot(viewer.x - c.x, viewer.z - c.z); }

  /** Turns toward a heading and walks, swims or wades; returns true if it moved. A land animal never steps onto ground it may not cross. */
  private steer(c: Creature, desired: number, speed: number, delta: number, turnRate = 2.6): boolean {
    const wet = c.archetype === 'floater' || (c.archetype === 'otter' && this.inWater(c));
    let chosen: number | null = null;
    for (const offset of [0, 0.5, -0.5, 1, -1, 1.7, -1.7, 2.5, -2.5]) {
      const heading = desired + offset, reach = Math.max(0.9, speed * 0.6), x = c.x + Math.sin(heading) * reach, z = c.z + Math.sin(heading + 1.5708) * 0 + Math.cos(heading) * reach;
      if (this.canStand(c, x, z, wet)) { chosen = heading; break; }
    }
    if (chosen === null) { c.speed *= 0.8; return false; }
    const diff = angleDifference(chosen, c.heading);
    c.heading += Math.sign(diff) * Math.min(Math.abs(diff), turnRate * delta);
    c.speed = approach(c.speed, speed * Math.max(0.3, 1 - Math.abs(diff) * 0.45), 4, delta);
    c.x += Math.sin(c.heading) * c.speed * delta; c.z += Math.cos(c.heading) * c.speed * delta;
    return c.speed > 0.03;
  }

  private canStand(c: Creature, x: number, z: number, wet: boolean): boolean {
    const shore = this.field.shore(x, z);
    switch (c.archetype) {
      case 'floater': return shore < -0.6;
      case 'wader': return shore < 3 && shore > -2.2 && (shore > 0 ? this.field.walkable(x, z) : true);
      case 'otter': return wet ? (shore < 1.5 || this.field.walkable(x, z)) : (shore > -0.8 && this.field.walkable(x, z)) || (shore < 0.3 && shore > -3);
      default: return this.field.walkable(x, z) && shore > 1;
    }
  }

  private flee(c: Creature, viewer: THREE.Vector3): void {
    const { field, random } = this;
    const candidate = (): { x: number; z: number } => {
      for (let attempt = 0; attempt < 30; attempt++) {
        const spot = c.archetype === 'wader' ? (random() < 0.5 ? field.shallowSpot(random) : field.bankSpot(random)) : c.archetype === 'floater' || c.archetype === 'otter' ? field.waterSpot(random) : c.archetype === 'kingfisher' ? this.posts[Math.floor(random() * this.posts.length)] : field.meadowSpot(random);
        if (Math.hypot(spot.x - viewer.x, spot.z - viewer.z) > (speeds[c.kind].fly > 0 ? 38 : 28)) return spot;
      }
      return { x: c.x + Math.sin(c.heading) * 40, z: c.z + Math.cos(c.heading) * 40 };
    };
    const spot = candidate();
    if (c.archetype === 'floater' && c.kind !== 'mallard-drake' && c.kind !== 'mallard-duck' || c.archetype === 'walker') { c.target = spot; c.state = 'flee'; return; }
    if (c.archetype === 'otter') {
      // An otter does not sink out of sight: it turns away and swims off along the surface (one on the bank first slides into the water).
      // The spot it makes for lies away from the walker, so it never swims back past them.
      let best: { x: number; z: number } | undefined, bestScore = -Infinity;
      const awayX = c.x - viewer.x, awayZ = c.z - viewer.z;
      for (let attempt = 0; attempt < 40; attempt++) {
        const spot = field.waterSpot(random), far = Math.hypot(spot.x - viewer.x, spot.z - viewer.z), run = Math.hypot(spot.x - c.x, spot.z - c.z);
        const away = run > 0.1 ? ((spot.x - c.x) * awayX + (spot.z - c.z) * awayZ) / (run * Math.max(0.1, Math.hypot(awayX, awayZ))) : -1;
        const score = Math.min(far, 45) + away * 25 - Math.max(0, run - 50) * 0.5;
        if (score > bestScore) { bestScore = score; best = spot; }
      }
      c.target = best ?? spot; c.state = 'flee'; c.timer = 0; return;
    }
    this.takeOff(c, spot, c.archetype === 'ground-bird' ? 2.5 : c.archetype === 'kingfisher' ? 1.2 : 7);
  }

  private takeOff(c: Creature, spot: { x: number; z: number }, peak: number): void {
    const dist = Math.hypot(spot.x - c.x, spot.z - c.z), speed = speeds[c.kind].fly || 10;
    // A wader comes down on its feet on the bottom of the shallows, a duck on the surface.
    const toWater = c.archetype === 'floater';
    const endY = toWater ? this.field.waterLevel - (swimDrop[c.kind] ?? 0) : this.field.ground(spot.x, spot.z) + (c.archetype === 'kingfisher' && c.perch ? perchHeight : 0);
    c.flight = { from: new THREE.Vector3(c.x, c.y, c.z), to: new THREE.Vector3(spot.x, endY, spot.z), t: 0, duration: Math.max(2, dist / speed), peak, onLand: c.archetype === 'kingfisher' ? 'perch' : 'idle' };
    c.state = 'fly'; c.timer = 0;
    if (c.archetype === 'wader') {
      // A heron turns towards its way out while it crouches, rather than snapping round.
      c.flight.heron = { age: 0, s: 0, v: 0, dist, splashes: 0, wet: this.field.shore(c.x, c.z) < -0.1 };
      return;
    }
    c.heading = Math.atan2(spot.x - c.x, spot.z - c.z);
    if (c.archetype === 'kingfisher') c.perch = { x: spot.x, z: spot.z, y: endY };
  }

  // --- Behaviour ----------------------------------------------------------------------------------------------------

  update(delta: number, viewer: THREE.Vector3, hooks?: LakesideHooks): void {
    delta = Math.min(delta, 0.05);
    if (delta <= 0) return;
    this.elapsed += delta;
    for (const c of this.creatures) {
      const distance = this.distanceTo(c, viewer), { animal } = c;
      if (distance > 190 && c.state !== 'circle') { animal.mesh.visible = false; continue; }
      if (c.state !== 'under') animal.mesh.visible = true;
      const alreadyFleeing = animal.mood === 'fleeing';
      if (hooks && c.state !== 'under') {
        if (hooks.advance(animal, c.archetype === 'osprey' ? 1e6 : distance, delta)) {
          c.callAt = this.elapsed; animal.mesh.userData.callAt = this.elapsed; hooks.cry(animal, distance, !!animal.warning && animal.warning.calls <= 1);
        }
        if (!alreadyFleeing && animal.mood === 'fleeing') hooks.flee(animal);
      }
      // A heron with prey in its beak finishes swallowing before it heeds the walker: it does not freeze mid-gulp, nor fly off with the catch.
      const eating = c.state === 'strike' || c.state === 'swallow';
      // Hissing, croaking, quacking: the animal holds still, faces the walker and calls.
      if (animal.warning && c.state !== 'fly' && !eating) {
        c.speed = approach(c.speed, 0, 6, delta);
        const wanted = Math.atan2(viewer.x - c.x, viewer.z - c.z) + viewerFacingOffset(c.rank, c.seed);
        c.heading += Math.sign(angleDifference(wanted, c.heading)) * Math.min(Math.abs(angleDifference(wanted, c.heading)), Math.min(3, maxTurnRate(c.archetype === 'walker' || c.archetype === 'otter' ? 0.8 : 0.5)) * delta);
        c.notice = approach(c.notice, 1, 6, delta);
        this.pose(c, delta); continue;
      }
      c.notice = approach(c.notice, animal.mood === 'alert' ? 0.6 : 0, 3, delta);
      if (animal.mood === 'fleeing' && !eating && c.state !== 'fly' && c.state !== 'flee' && c.state !== 'dive' && c.state !== 'under' && c.state !== 'land' && c.archetype !== 'osprey') this.flee(c, viewer);
      this.think(c, delta, viewer, distance, hooks);
      this.stir(c, hooks);
      // A creature that has noticed the walker and is standing still turns to look at them.
      if (animal.mood === 'alert' && c.speed < 0.3 && !['fly', 'flee', 'dive', 'plunge', 'climb', 'circle', 'under', 'land', 'strike', 'stalk', 'freeze', 'swallow'].includes(c.state)) {
        const wanted = Math.atan2(viewer.x - c.x, viewer.z - c.z) + viewerFacingOffset(c.rank, c.seed), limit = maxTurnRate(c.archetype === 'walker' || c.archetype === 'otter' ? 0.8 : 0.5) * delta;
        c.heading += THREE.MathUtils.clamp(angleDifference(wanted, c.heading) * Math.min(1, delta * 2.5), -limit, limit);
      }
      this.pose(c, delta);
    }
  }

  /** Rings on the water: one the moment an animal comes down into it (feet, belly or breast), then a small one every so often while it moves through it. */
  private stir(c: Creature, hooks?: LakesideHooks): void {
    const { field } = this, wet = c.state !== 'under' && field.shore(c.x, c.z) < 0 && c.y < field.waterLevel + 0.1;
    const size = c.kind === 'mute-swan' ? 1 : c.archetype === 'wader' || c.archetype === 'otter' ? 0.7 : c.kind === 'swan-cygnet' ? 0.5 : 0.6;
    if (wet && c.wet === false) { hooks?.ripple?.(c.x, c.z, size); c.wakeAt = this.elapsed + 0.4; }
    else if (wet && c.speed > 0.12 && this.elapsed >= (c.wakeAt ?? 0)) {
      hooks?.ripple?.(c.x - Math.sin(c.heading) * 0.2, c.z - Math.cos(c.heading) * 0.2, size * 0.45);
      c.wakeAt = this.elapsed + (c.archetype === 'wader' ? 0.9 : 0.55);
    }
    c.wet = wet;
  }

  private think(c: Creature, delta: number, viewer: THREE.Vector3, distance: number, hooks?: LakesideHooks): void {
    const { random, field } = this;
    c.timer -= delta; c.phase += delta;
    // Ambient calls now and then.
    if (hooks && this.elapsed > c.nextCallAt && c.state !== 'fly' && c.state !== 'under' && distance < 60 && c.kind !== 'otter') {
      c.nextCallAt = this.elapsed + 18 + random() * 40; c.callAt = this.elapsed; c.animal.mesh.userData.callAt = this.elapsed; hooks.cry(c.animal, distance, false);
    }
    if (c.prey && !huntStates.includes(c.state)) this.dropPrey(c);
    if (c.state === 'fly') { this.fly(c, delta, hooks); return; }
    switch (c.archetype) {
      case 'wader': this.wader(c, delta, hooks); break;
      case 'floater': this.floater(c, delta, viewer); break;
      case 'otter': this.otter(c, delta, hooks); break;
      case 'walker': this.walker(c, delta); break;
      case 'ground-bird': this.groundBird(c, delta); break;
      case 'osprey': this.osprey(c, delta, hooks); break;
      case 'kingfisher': this.kingfisher(c, delta, hooks); break;
    }
    c.y = this.groundOf(c);
  }

  private wander(c: Creature, delta: number, spotter: () => { x: number; z: number }, speed: number): boolean {
    if (!c.target || Math.hypot(c.target.x - c.x, c.target.z - c.z) < 1.2) return false;
    return this.steer(c, Math.atan2(c.target.x - c.x, c.target.z - c.z), speed, delta);
  }

  private dropPrey(c: Creature): void {
    if (!c.prey) return;
    this.group.remove(c.prey.group); c.prey = undefined; c.struck = false;
  }

  /** Looks for a fish in the shallows ahead, or a frog at the water's edge, and starts stalking it. */
  private startHunt(c: Creature): boolean {
    const { field, random } = this, kind = this.hunts % 2 === 0 ? 'fish' : 'frog';
    for (let attempt = 0; attempt < 40; attempt++) {
      const angle = c.heading + (random() - 0.5) * 1.8, reach = 2.4 + random() * 2.2;
      const x = c.x + Math.sin(angle) * reach, z = c.z + Math.cos(angle) * reach, shore = field.shore(x, z);
      const fits = kind === 'fish' ? shore < -0.5 && shore > -2.0 : shore > -0.2 && shore < 0.8;
      if (!fits || !this.canStand(c, x, z, false)) continue;
      this.hunts++;
      c.prey = new HeronPrey(kind, x, z, field.waterLevel, field.ground(x, z), random()); c.struck = false;
      this.group.add(c.prey.group); c.state = 'stalk'; c.timer = 18;
      return true;
    }
    return false;
  }

  private faceTowards(c: Creature, x: number, z: number, delta: number): void {
    const diff = angleDifference(Math.atan2(x - c.x, z - c.z), c.heading);
    c.heading += Math.sign(diff) * Math.min(Math.abs(diff), 3 * delta);
  }

  private wader(c: Creature, delta: number, hooks?: LakesideHooks): void {
    const { random, field } = this;
    const hunting = huntStates.includes(c.state), prey = c.prey;
    c.pitch = approach(c.pitch, c.state === 'strike' ? 0.08 : c.state === 'freeze' ? 0.05 : 0, 6, delta);
    switch (c.state) {
      case 'idle': case 'groom':
        c.speed = approach(c.speed, 0, 5, delta);
        if (c.timer <= 0) {
          const roll = random();
          if (roll < 0.3) { c.state = 'wander'; c.timer = 6 + random() * 10; c.target = { x: c.x + (random() - 0.5) * 8, z: c.z + (random() - 0.5) * 8 }; if (!this.canStand(c, c.target.x, c.target.z, false)) c.target = field.shallowSpot(random); }
          else if (roll < 0.85 && this.startHunt(c)) { /* stalking */ }
          else { c.state = 'idle'; c.timer = 3 + random() * 6; }
        }
        break;
      case 'wander':
        if (!this.wander(c, delta, () => c.target!, speeds[c.kind].walk) || c.timer <= 0) { c.state = 'idle'; c.timer = 2 + random() * 5; }
        break;
      case 'stalk': {
        if (!prey || prey.state !== 'live' || c.timer <= 0) { this.dropPrey(c); c.state = 'idle'; c.timer = 3; break; }
        const gap = Math.hypot(prey.x - c.x, prey.z - c.z);
        if (gap > (c.animal.mesh.userData.scanBeak ? herons.scanReach : herons.reach)) {
          // Slow, deliberate steps toward the quarry, the neck drawn in.
          if (!this.steer(c, Math.atan2(prey.x - c.x, prey.z - c.z), speeds[c.kind].walk * 0.55, delta, 3)) c.timer -= delta * 2;
        } else { c.speed = approach(c.speed, 0, 6, delta); c.state = 'freeze'; c.timer = 1.4 + random() * 1.6; }
        break;
      }
      case 'freeze':
        // Motionless, eyes on the prey; then the strike.
        c.speed = approach(c.speed, 0, 6, delta);
        if (!prey || prey.state !== 'live') { this.dropPrey(c); c.state = 'idle'; c.timer = 3; break; }
        this.faceTowards(c, prey.x, prey.z, delta);
        if (c.timer <= 0) { c.state = 'strike'; c.timer = strikeLength; c.struck = false; }
        break;
      case 'strike': {
        c.speed = approach(c.speed, 0, 8, delta);
        if (!prey) { c.state = 'idle'; c.timer = 3; break; }
        if (prey.state === 'live') this.faceTowards(c, prey.x, prey.z, delta * 2);
        if (!c.struck && c.timer <= strikeLength * 0.5) {
          c.struck = true;
          if (prey.kind === 'fish') hooks?.splash(prey.x, field.waterLevel, prey.z, 0.3);
          if (random() < 0.8) prey.grab(); else prey.flee(c);
        }
        // Drawing the catch up out of the water, drops fall from it.
        if (c.struck && prey.state === 'held' && c.timer + delta > strikeLength * 0.25 && c.timer <= strikeLength * 0.25 && prey.kind === 'fish') hooks?.splash(prey.x, field.waterLevel, prey.z, 0.12);
        if (c.timer <= 0) {
          if (prey.state === 'held') { c.state = 'swallow'; c.timer = swallowLength; } else { c.state = 'idle'; c.timer = 2 + random() * 3; if (prey.state === 'gone') this.dropPrey(c); }
        }
        break;
      }
      case 'swallow':
        c.speed = approach(c.speed, 0, 8, delta);
        if (c.timer <= 0) { this.dropPrey(c); c.state = 'idle'; c.timer = 4 + random() * 6; }
        break;
      case 'flee': c.state = 'idle'; break;
    }
    void hunting;
    // A missed prey that has bolted out of sight is forgotten once the heron has straightened up.
    if (c.prey && c.prey.state === 'gone' && c.state === 'idle') this.dropPrey(c);
  }

  private floater(c: Creature, delta: number, viewer: THREE.Vector3): void {
    const { random, field } = this;
    const swan = c.kind === 'mute-swan', cygnet = c.kind === 'swan-cygnet', duck = !swan && !cygnet;
    const follow = c.mother ?? c.mate;
    switch (c.state) {
      case 'idle': case 'wander': case 'dabble': case 'rest': {
        if (cygnet && c.mother) {
          // The cygnet paddles close behind its mother.
          const behind = { x: c.mother.x - Math.sin(c.mother.heading) * 1.1, z: c.mother.z - Math.cos(c.mother.heading) * 1.1 };
          const gap = Math.hypot(behind.x - c.x, behind.z - c.z);
          if (gap > 0.35) this.steer(c, Math.atan2(behind.x - c.x, behind.z - c.z), Math.min(speeds[c.kind].walk * (1 + gap), 1.6), delta, 4); else c.speed = approach(c.speed, 0, 4, delta);
          break;
        }
        if (c.state === 'dabble') {
          c.speed = approach(c.speed, 0, 4, delta); c.tipUp = approach(c.tipUp, Math.sin(Math.min(1, (1 - c.timer / 3)) * Math.PI) , 5, delta);
          if (c.timer <= 0) { c.state = 'wander'; c.timer = 6 + random() * 10; }
          break;
        }
        c.tipUp = approach(c.tipUp, 0, 4, delta);
        if (c.timer <= 0 || !c.target) {
          const keep = follow && Math.hypot(follow.x - c.x, follow.z - c.z) > 6 ? { x: follow.x + (random() - 0.5) * 3, z: follow.z + (random() - 0.5) * 3 } : undefined;
          if (duck && random() < 0.25 && !keep) { c.state = 'dabble'; c.timer = 3; break; }
          c.target = keep ?? { x: c.x + (random() - 0.5) * 30, z: c.z + (random() - 0.5) * 30 };
          if (field.shore(c.target.x, c.target.z) > -2) c.target = field.waterSpot(random);
          c.state = 'wander'; c.timer = 10 + random() * 14;
        }
        if (!this.steer(c, Math.atan2(c.target.x - c.x, c.target.z - c.z), speeds[c.kind].walk, delta, swan ? 1.3 : 2) || Math.hypot(c.target.x - c.x, c.target.z - c.z) < 1.5) { c.speed = approach(c.speed, 0, 3, delta); if (Math.hypot(c.target.x - c.x, c.target.z - c.z) < 1.5) c.timer = Math.min(c.timer, 0.1 + random() * 4); }
        break;
      }
      case 'flee':
        if (c.target && this.steer(c, Math.atan2(c.target.x - c.x, c.target.z - c.z), speeds[c.kind].flee, delta, 2.4) && Math.hypot(c.target.x - c.x, c.target.z - c.z) > 2) break;
        c.state = 'idle'; c.timer = 4 + random() * 6; c.target = undefined;
        break;
    }
    if (cygnet && c.mother && c.mother.state === 'flee') { c.state = 'flee'; c.target = c.mother.target; }
    void viewer;
  }

  private otter(c: Creature, delta: number, hooks?: LakesideHooks): void {
    const { random, field } = this;
    const wet = this.inWater(c);
    switch (c.state) {
      case 'idle': case 'wander':
        if (c.timer <= 0 || !c.target) {
          c.target = random() < 0.65 ? field.waterSpot(random) : field.bankSpot(random);
          if (Math.hypot(c.target.x - c.x, c.target.z - c.z) > 45) c.target = { x: c.x + (c.target.x - c.x) * 0.4, z: c.z + (c.target.z - c.z) * 0.4 };
          c.state = 'wander'; c.timer = 10 + random() * 10;
          if (wet && random() < 0.15) { c.state = 'dive'; c.timer = 0; }
        }
        if (c.state === 'wander') {
          const reached = Math.hypot(c.target!.x - c.x, c.target!.z - c.z) < 1.4;
          if (reached || !this.steer(c, Math.atan2(c.target!.x - c.x, c.target!.z - c.z), (wet ? 1.2 : speeds.otter.walk * 1.8), delta, 3.2)) { c.state = 'idle'; c.timer = 1 + random() * 5; c.speed = approach(c.speed, 0, 3, delta); }
        } else c.speed = approach(c.speed, 0, 3, delta);
        break;
      case 'dive':
        // Down it goes: a splash, then out of sight for a while, surfacing elsewhere.
        if (c.timer === 0 && c.sink === 0) { hooks?.splash(c.x, field.waterLevel, c.z, 0.4); c.timer = 0.01; }
        c.sink = approach(c.sink, 1, 3, delta);
        c.speed = approach(c.speed, 1.2, 3, delta); c.x += Math.sin(c.heading) * c.speed * delta; c.z += Math.cos(c.heading) * c.speed * delta;
        if (c.sink > 0.97) { c.state = 'under'; c.timer = 5 + random() * 8; c.animal.mesh.visible = false; }
        break;
      case 'under': {
        c.animal.mesh.visible = false;
        const goal = c.target ?? field.waterSpot(random);
        const diff = Math.atan2(goal.x - c.x, goal.z - c.z);
        c.heading = diff; c.x += Math.sin(diff) * 3 * delta; c.z += Math.cos(diff) * 3 * delta;
        if (field.shore(c.x, c.z) > -0.5) { c.x -= Math.sin(diff) * 3 * delta; c.z -= Math.cos(diff) * 3 * delta; }
        if (c.timer <= 0) { c.state = 'wander'; c.animal.mesh.visible = true; c.sink = 0.9; hooks?.splash(c.x, field.waterLevel, c.z, 0.25); c.timer = 12; c.target = field.waterSpot(random); c.animal.mood = 'idle'; }
        break;
      }
      case 'flee':
        // Bounding to the water on land, then swimming away fast along the surface; once there it settles and carries on as before.
        if (c.target && Math.hypot(c.target.x - c.x, c.target.z - c.z) > 2 && this.steer(c, Math.atan2(c.target.x - c.x, c.target.z - c.z), wet ? speeds.otter.swim ?? 2.4 : speeds.otter.flee, delta, wet ? 2.2 : 5)) break;
        c.state = 'idle'; c.timer = 3 + random() * 5; c.target = undefined;
        break;
    }
    if (c.state !== 'dive' && c.state !== 'under') c.sink = approach(c.sink, 0, 2, delta);
  }

  private walker(c: Creature, delta: number): void {
    const { random, field } = this;
    switch (c.state) {
      case 'idle': case 'forage': case 'wander':
        if (c.timer <= 0) {
          const roll = random();
          if (roll < 0.5) { c.state = 'wander'; c.timer = 8 + random() * 10; c.target = field.meadowSpot(random); if (Math.hypot(c.target.x - c.x, c.target.z - c.z) > 30) c.target = { x: c.x + (c.target.x - c.x) * 0.3, z: c.z + (c.target.z - c.z) * 0.3 }; }
          else { c.state = 'forage'; c.timer = 5 + random() * 8; }
        }
        if (c.state === 'wander' && c.target) { if (Math.hypot(c.target.x - c.x, c.target.z - c.z) < 1.4 || !this.steer(c, Math.atan2(c.target.x - c.x, c.target.z - c.z), speeds.badger.walk, delta)) { c.state = 'idle'; c.timer = 2; } }
        else c.speed = approach(c.speed, 0, 4, delta);
        break;
      case 'flee':
        if (c.target && Math.hypot(c.target.x - c.x, c.target.z - c.z) > 2 && this.steer(c, Math.atan2(c.target.x - c.x, c.target.z - c.z), speeds.badger.flee, delta, 4)) break;
        c.state = 'idle'; c.timer = 4;
        break;
    }
  }

  private groundBird(c: Creature, delta: number): void {
    const { random, field } = this;
    switch (c.state) {
      case 'idle': case 'forage': case 'wander':
        if (c.timer <= 0) {
          const roll = random();
          if (roll < 0.4) { c.state = 'wander'; c.timer = 6 + random() * 8; c.target = { x: c.x + (random() - 0.5) * 10, z: c.z + (random() - 0.5) * 10 }; if (!this.canStand(c, c.target.x, c.target.z, false)) c.target = field.meadowSpot(random); }
          else { c.state = 'forage'; c.timer = 3 + random() * 6; }
        }
        if (c.state === 'wander' && c.target) { if (Math.hypot(c.target.x - c.x, c.target.z - c.z) < 0.8 || !this.steer(c, Math.atan2(c.target.x - c.x, c.target.z - c.z), speeds[c.kind].walk, delta, 3)) { c.state = 'idle'; c.timer = 1.5; } }
        else c.speed = approach(c.speed, 0, 5, delta);
        break;
      case 'flee': c.state = 'idle'; break;
    }
  }

  private osprey(c: Creature, delta: number, hooks?: LakesideHooks): void {
    const { field, random } = this;
    const centre = field.centre;
    switch (c.state) {
      case 'circle': {
        c.orbit = (c.orbit ?? 0) + delta * 0.1; const radius = 34 + Math.sin(c.orbit * 1.7) * 9;
        const nx = centre.x + Math.cos(c.orbit) * radius * 0.7 + Math.sin(c.orbit * 0.6) * 6, nz = centre.z + Math.sin(c.orbit) * radius * 1.35;
        c.heading = Math.atan2(nx - c.x, nz - c.z); c.x = nx; c.z = nz; c.fold = 0; c.roll = approach(c.roll, 0.28, 1, delta);
        c.flap = Math.max(0, Math.sin(c.phase * 0.5)) * 0.15; c.lift = field.waterLevel + 26 + Math.sin(c.orbit * 2.3) * 4;
        if (c.timer <= 0) { c.state = 'plunge'; c.timer = 0; c.target = field.waterSpot(random); c.flight = { from: new THREE.Vector3(c.x, c.lift, c.z), to: new THREE.Vector3(c.target.x, field.waterLevel + 0.1, c.target.z), t: 0, duration: 5.5, peak: 0, onLand: 'climb' }; }
        break;
      }
      case 'plunge': {
        const f = c.flight!; f.t += delta / f.duration;
        const k = Math.min(1, f.t); c.x = THREE.MathUtils.lerp(f.from.x, f.to.x, k); c.z = THREE.MathUtils.lerp(f.from.z, f.to.z, k); c.lift = THREE.MathUtils.lerp(f.from.y, f.to.y, k * k);
        c.heading = Math.atan2(f.to.x - f.from.x, f.to.z - f.from.z); c.fold = smooth(k, 0.55, 0.9) * 0.8; c.pitch = approach(c.pitch, smooth(k, 0.5, 0.85) * 1.1, 4, delta); c.roll = approach(c.roll, 0, 2, delta);
        if (k >= 1) { hooks?.splash(c.x, field.waterLevel, c.z, 0.9); c.state = 'climb'; c.timer = 3; c.flight = undefined; }
        break;
      }
      case 'climb':
        c.fold = approach(c.fold, 0, 3, delta); c.pitch = approach(c.pitch, -0.35, 2, delta); c.flap = 1;
        c.heading += delta * 0.7; c.x += Math.sin(c.heading) * 7 * delta; c.z += Math.cos(c.heading) * 7 * delta; c.lift += delta * 5.5;
        if (c.lift > field.waterLevel + 24 || c.timer <= 0 && c.lift > field.waterLevel + 18) { c.state = 'circle'; c.timer = 40 + random() * 50; c.pitch = 0; c.orbit = Math.atan2(c.z - centre.z, c.x - centre.x); }
        break;
    }
    c.y = c.lift || field.waterLevel + 26;
    if (c.timer <= 0 && c.state === 'idle') { c.state = 'circle'; c.timer = 25 + random() * 20; }
    if (c.state === 'circle' && c.timer <= -1000) c.timer = 30;
  }

  private kingfisher(c: Creature, delta: number, hooks?: LakesideHooks): void {
    const { random, field } = this;
    const perch = c.perch!;
    switch (c.state) {
      case 'perch':
        c.x = perch.x; c.z = perch.z; c.y = perch.y; c.speed = 0;
        if (c.timer <= 0) {
          // A fish below: dive from the post, hit the water, return with a flick.
          const angle = random() * TAU, reach = 2.5 + random() * 2.5;
          let tx = perch.x + Math.sin(angle) * reach, tz = perch.z + Math.cos(angle) * reach;
          for (let attempt = 0; attempt < 20 && field.shore(tx, tz) > -0.5; attempt++) { const a = random() * TAU; tx = perch.x + Math.sin(a) * (2 + random() * 6); tz = perch.z + Math.cos(a) * (2 + random() * 6); }
          c.target = { x: tx, z: tz }; c.state = 'dive'; c.timer = 0; c.flight = { from: new THREE.Vector3(perch.x, perch.y, perch.z), to: new THREE.Vector3(tx, field.waterLevel, tz), t: 0, duration: 0.9, peak: 0, onLand: 'perch' };
          c.heading = Math.atan2(tx - perch.x, tz - perch.z);
        }
        break;
      case 'dive': {
        const f = c.flight!; f.t += delta / f.duration; const k = Math.min(1, f.t);
        c.x = THREE.MathUtils.lerp(f.from.x, f.to.x, k); c.z = THREE.MathUtils.lerp(f.from.z, f.to.z, k); c.y = THREE.MathUtils.lerp(f.from.y, f.to.y, k * k * (3 - 2 * k) * 0.5 + k * 0.5);
        c.fold = 0.75; c.pitch = approach(c.pitch, 0.9, 6, delta);
        if (k >= 1) { hooks?.splash(c.x, field.waterLevel, c.z, 0.2); c.state = 'climb'; c.flight = { from: new THREE.Vector3(c.x, field.waterLevel, c.z), to: new THREE.Vector3(perch.x, perch.y, perch.z), t: 0, duration: 1.1, peak: 0.8, onLand: 'perch' }; c.pitch = -0.4; }
        break;
      }
      case 'climb': {
        const f = c.flight!; f.t += delta / f.duration; const k = Math.min(1, f.t);
        c.x = THREE.MathUtils.lerp(f.from.x, f.to.x, k); c.z = THREE.MathUtils.lerp(f.from.z, f.to.z, k); c.y = THREE.MathUtils.lerp(f.from.y, f.to.y, k) + Math.sin(k * Math.PI) * f.peak;
        c.heading = Math.atan2(f.to.x - f.from.x, f.to.z - f.from.z); c.fold = 0; c.flap = 1; c.pitch = approach(c.pitch, -0.2, 6, delta);
        if (k >= 1) { c.state = 'perch'; c.timer = 9 + random() * 16; c.flight = undefined; c.pitch = 0; c.flap = 0; }
        break;
      }
    }
    if (c.state === 'perch') c.fold = approach(c.fold, 1, 8, delta);
  }

  /**
   * A heron's flight. It crouches, springs up with its legs and beats hard, deep strokes, body tipped up and legs dangling, the neck out;
   * it gathers speed slowly, climbing steeply at first, while the strokes settle to a slow cruise, the legs swing back to trail and the neck
   * folds into the S at its shoulders. Coming in it glides down, then brakes: body up, legs forward, a few fast strokes, and drops on its feet.
   */
  private heronFly(c: Creature, f: Flight, delta: number, hooks?: LakesideHooks): void {
    const h = f.heron!, { field } = this, crouch = 0.42;
    h.age += delta;
    const goal = Math.atan2(f.to.x - f.from.x, f.to.z - f.from.z), turn = angleDifference(goal, c.heading);
    c.heading += Math.sign(turn) * Math.min(Math.abs(turn), (h.age < crouch ? 5 : 3) * delta);
    const cruise = speeds[c.kind].fly, remaining = h.dist - h.s, brake = Math.min(15, h.dist * 0.35);
    let wanted = h.age < crouch ? 0 : cruise * (0.18 + 0.82 * smooth(h.age, crouch, crouch + 3));
    if (remaining < brake) wanted = Math.min(wanted, 1.2 + (cruise - 1.2) * smooth(remaining, 0.3, brake));
    h.v = approach(h.v, wanted, 3, delta); h.s = Math.min(h.dist, h.s + h.v * delta);
    const k = h.dist > 0 ? h.s / h.dist : 1;
    c.x = lerp(f.from.x, f.to.x, k); c.z = lerp(f.from.z, f.to.z, k);
    // Height: a spring off the legs, then a climb steepest at the start (ease-out over distance), and a long glide down to the landing.
    const climbLen = Math.min(18, h.dist * 0.4), descLen = Math.min(28, h.dist * 0.5), up = 1 - (1 - Math.min(1, h.s / climbLen)) ** 2;
    const down = 1 - smooth(h.s, h.dist - descLen, h.dist), spring = 0.3 * smooth(h.age, crouch, crouch + 0.4);
    const dip = h.age < crouch ? 0.09 * smooth(h.age, 0, 0.3) : 0;
    c.y = lerp(f.from.y, f.to.y, smooth(k, 0.2, 1)) + (f.peak * up + spring) * down - dip;
    c.speed = h.v; c.flap = 1;
    // Feet leaving the water: a splash at the spring, and drops as they trail clear.
    if (h.wet && h.splashes === 0 && h.age >= crouch) { h.splashes = 1; hooks?.splash(f.from.x, field.waterLevel, f.from.z, 0.35); }
    if (h.wet && h.splashes === 1 && h.age >= crouch + 0.3) { h.splashes = 2; hooks?.splash(c.x, field.waterLevel, c.z, 0.15); }
    // The pose.
    const launch = 1 - smooth(h.age, crouch + 0.6, crouch + 3), landing = smooth(remaining, 5, 1.2), crouching = h.age < crouch ? smooth(h.age, 0, 0.25) : 1 - smooth(h.age, crouch, crouch + 0.15);
    const glide = smooth(h.s, h.dist - descLen, h.dist - descLen + 3) * (1 - smooth(remaining, 4, 6));
    // The legs dangle only for the spring and the first strokes, then swing back to trail straight out behind, level with the body.
    const tuck = smooth(h.age, crouch + 0.2, crouch + 1.3), trail = legTrail - c.pitch;
    if (h.age < crouch) c.wing = Math.PI / 2; // wings raised as it crouches: the first stroke is a downstroke
    c.fold = approach(c.fold, 0, h.age < crouch ? 7 : 10, delta);
    c.air = {
      rate: lerp(lerp(2.3, 3.3, launch), 3.4, landing) * (h.age < crouch ? 0 : 1),
      amp: h.age < crouch ? 0 : lerp(lerp(0.62, 0.95, Math.max(launch, landing)), 0.06, glide),
      raise: h.age < crouch ? 0.85 * smooth(h.age, 0.1, crouch) : glide * -0.12,
      legs: lerp(lerp(0.25, trail, tuck), -0.4 * smooth(remaining, 0.15, 1.6), landing), neck: lerp(lerp(-0.5, 0.65, launch), 0.2, landing), crouch: crouching,
      bob: 0.045 * Math.max(launch, landing),
    };
    c.pitch = approach(c.pitch, h.age < crouch ? 0.18 * crouching : lerp(lerp(-0.06, -0.32, launch), -0.45 + 0.25 * (1 - smooth(remaining, 0.2, 1.5)), landing), h.age < crouch ? 6 : 3, delta);
    if (h.s >= h.dist) {
      c.state = 'idle'; c.timer = 4 + this.random() * 8; c.flight = undefined; c.air = undefined; c.flap = 0; c.pitch = 0; c.speed = 0; c.fold = 0.9; c.target = undefined;
      if (field.shore(c.x, c.z) < -0.1) hooks?.splash(c.x, field.waterLevel, c.z, 0.3);
    }
  }

  private fly(c: Creature, delta: number, hooks?: LakesideHooks): void {
    const f = c.flight; if (!f) { c.state = 'idle'; return; }
    if (f.heron) { this.heronFly(c, f, delta, hooks); return; }
    f.t += delta / f.duration; const k = Math.min(1, f.t);
    c.x = THREE.MathUtils.lerp(f.from.x, f.to.x, k); c.z = THREE.MathUtils.lerp(f.from.z, f.to.z, k);
    const climb = smooth(k, 0, 0.3) * (1 - smooth(k, 0.7, 1));
    c.y = THREE.MathUtils.lerp(f.from.y, f.to.y, smooth(k, 0.1, 0.95)) + climb * f.peak;
    c.heading = approach(c.heading, Math.atan2(f.to.x - f.from.x, f.to.z - f.from.z), 6, delta);
    c.flap = 1; c.fold = approach(c.fold, 0, 8, delta); c.pitch = approach(c.pitch, k < 0.3 ? -0.35 : k > 0.75 ? -0.3 : 0.05, 3, delta); c.speed = speeds[c.kind].fly;
    if (k >= 1) {
      c.state = f.onLand === 'perch' ? 'perch' : 'idle'; c.timer = 4 + this.random() * 8; c.flight = undefined; c.flap = 0; c.pitch = 0; c.speed = 0;
      if (this.field.shore(c.x, c.z) < -0.3 && (c.archetype === 'floater')) hooks?.splash(c.x, this.field.waterLevel, c.z, 0.5);
      if (c.state === 'idle') c.fold = 0.9;
      c.target = undefined;
    }
  }

  /** Keeps the quarry living in the water, or in the beak and going down the gullet once it is seized. */
  private posePrey(c: Creature, delta: number): void {
    const prey = c.prey!;
    prey.group.visible = c.animal.mesh.visible && prey.state !== 'gone';
    const frame = prey.state === 'held' ? this.beakFrame(c) : undefined;
    if (frame) prey.hold(frame, c.state === 'swallow' ? swallowPose(swallowLength - c.timer).hold : { turn: 0, slide: 0, thrash: 1, lump: -1 }, delta);
    else prey.update(delta);
  }

  /** The heron's beak and gullet this frame: on the scanned model while it is the one shown, otherwise on the procedural one. */
  private beakFrame(c: Creature): BeakFrame | undefined {
    const mesh = c.animal.mesh, scan = mesh.userData.scanBeak as ScanBeak | undefined;
    mesh.updateMatrixWorld(true);
    const useScan = scan?.shown();
    const head = useScan ? scan!.head : c.parts.head, neck = useScan ? scan!.neck : c.parts.neck;
    if (!head || !neck) return undefined;
    const local = useScan ? scan! : proceduralBeak;
    const bite = head.localToWorld(local.bite.clone()), gape = head.localToWorld(local.gape.clone());
    const axis = bite.clone().sub(gape).normalize();
    const side = new THREE.Vector3(1, 0, 0).transformDirection(head.matrixWorld);
    return { bite, gape, axis, side, gullet: local.gullet.map(point => neck.localToWorld(point.clone())) };
  }

  // --- Posing -------------------------------------------------------------------------------------------------------

  /**
   * Leg swing (from the body, radians back) of a bird in the air other than a heron: tucked back along the belly a moment after take-off,
   * lowered forward for the touchdown at the end of a flight, and an osprey's thrown forward, talons first, as it hits the water.
   */
  private flightLegs(c: Creature, pitch: number): number {
    const trail = legTrail - pitch, f = c.flight, k = f ? Math.min(1, f.t) : 1;
    if (c.state === 'plunge') return lerp(trail, -1.5, smooth(k, 0.7, 0.92));
    if (c.state === 'fly' && f) return lerp(lerp(0.3, trail, smooth(k * f.duration, 0.05, 0.5)), -0.2, smooth(k, 0.8, 0.97));
    return trail;
  }

  private pose(c: Creature, delta: number): void {
    const { parts, animal, kind } = c, mesh = animal.mesh, t = this.elapsed + c.seed;
    c.yawRate = updateYawRate(c.yawRate, c.lastHeading, c.heading, delta); c.lastHeading = c.heading;
    const moving = c.speed > 0.05, flying = c.state === 'fly' || c.state === 'plunge' || c.state === 'circle' || (c.state === 'climb' && c.archetype !== 'otter') || (c.archetype === 'kingfisher' && c.state === 'dive');
    const turn = turnPose({ yawRate: c.yawRate, speed: c.speed, length: c.archetype === 'walker' ? 0.8 : 0.5 });
    // Turning on the spot, a land animal shuffles its feet round instead of spinning on frozen legs.
    const pivoting = turn.pivot && !flying && c.archetype !== 'floater' && !(c.archetype === 'otter' && this.inWater(c)), pivotAmp = pivoting ? turn.stepScale * 0.6 : 0;
    if (pivoting) c.stride += delta * turn.phaseRate;
    c.stride += delta * c.speed * (c.archetype === 'wader' ? 2.4 : c.archetype === 'ground-bird' ? 5 : c.archetype === 'otter' ? 4.5 : 3.2);
    let y = c.archetype === 'osprey' ? c.y : c.y;
    let pitch = c.pitch, roll = c.roll;
    const wet = c.archetype === 'floater' || (c.archetype === 'otter' && this.inWater(c));
    if (wet && !flying) y += Math.sin(t * 1.3) * 0.012;
    if (c.archetype === 'otter') {
      // Swimming: stretched out flat and low, only the head and a strip of back above the surface; on land: a bounding hump-backed lope.
      c.swim = approach(c.swim, wet ? 1 : 0, 3, delta);
      y -= c.sink * 0.35;
      if (!wet && moving) { pitch += Math.sin(c.stride * 3) * 0.08; y += Math.abs(Math.sin(c.stride * 1.5)) * 0.04; }
      // Head carried a touch higher than the tail; diving, the nose goes down first (positive pitch tips the nose down), and surfacing it comes up first.
      pitch += c.swim * (-0.1 + Math.sin(t * 2) * 0.025) + c.sink * (c.state === 'dive' ? 0.9 : -0.45);
      if (c.swim > 0.01) roll += Math.sin(c.stride * 1.6) * 0.04 * c.swim;
      // Long and slim in the water: the body bone stretched, flattened and narrowed (the photo rig scales the whole skin with it).
      if (parts.body) parts.body.scale.set(1 - 0.05 * c.swim, 1 - 0.12 * c.swim, 1 + 0.15 * c.swim);
    }
    if (c.archetype === 'floater' && c.tipUp > 0) { pitch = c.tipUp * 1.15; y -= c.tipUp * 0.05; }
    if (c.archetype === 'osprey' || flying) roll += Math.sin(t * 0.9) * (c.air ? 0.015 : 0.04);
    // A heron in the air: its body heaves up on each downstroke, and it sinks as it crouches to spring.
    if (c.air) y += -Math.cos(c.wing) * c.air.bob;
    // Watching the walker, a bird sways and cocks its head, nods, shifts from foot to foot and hops a little.
    const hunting = c.state === 'stalk' || c.state === 'freeze' || c.state === 'strike' || c.state === 'swallow' || c.state === 'dive' || c.state === 'under';
    const isBirdKind = c.archetype === 'wader' || c.archetype === 'floater' || c.archetype === 'ground-bird' || c.archetype === 'kingfisher';
    const watch = birdWatch(t, c.seed, isBirdKind && !flying && !hunting && c.speed < 0.3 ? Math.min(1, c.notice * 1.4) : 0);
    if (watch.sway) roll += watch.sway * (wet ? 0.4 : 1);
    if (!wet && !flying && (c.archetype === 'ground-bird' || c.archetype === 'kingfisher')) y += watch.hop;
    mesh.position.set(c.x, y, c.z);
    mesh.rotation.set(pitch, c.heading + (c.archetype === 'ground-bird' ? watch.shuffle : 0), roll);
    animal.direction.set(Math.sin(c.heading), 0, Math.cos(c.heading));

    // Wings: open and flapping in flight, folded back along the body otherwise.
    const folded = flying ? c.fold : 1;
    const flapRate = c.archetype === 'kingfisher' ? 28 : c.archetype === 'floater' ? 9 : c.archetype === 'osprey' ? 5 : c.archetype === 'wader' ? 4 : 14;
    // The beat runs on its own phase, so a heron can quicken or slow its strokes without a jump.
    c.wing += delta * (c.air ? c.air.rate * TAU : flapRate);
    const beat = c.air ? Math.sin(c.wing) * c.air.amp + c.air.raise : flying && c.flap > 0.5 ? Math.sin(c.wing) : c.archetype === 'osprey' ? Math.sin(t * 0.8) * 0.06 : 0;
    const amp = c.air ? 1 : c.archetype === 'wader' ? 0.55 : c.archetype === 'osprey' ? 0.5 : 0.7;
    // On the upstroke the wing is half-flexed at the wrist, and spread full on the downstroke.
    const flex = c.air ? 1 - 0.2 * Math.max(0, Math.cos(c.wing)) * Math.min(1, c.air.amp * 1.5) : 1;
    for (const [name, side] of [['wingL', 1], ['wingR', -1]] as const) {
      const wing = parts[name]; if (!wing) continue;
      wing.rotation.set(0, side * 1.45 * (flying ? c.fold : 1), side * beat * amp + (flying ? 0 : 0));
      wing.scale.set((1 - 0.5 * folded) * flex, 1, 1 - 0.55 * folded);
    }
    // Legs: stepping on the ground, trailing in flight.
    if (parts.legL || parts.legR) {
      const bird = c.archetype !== 'otter' && c.archetype !== 'walker';
      if (bird) {
        const swing = flying ? 0 : Math.sin(c.stride * TAU) * (c.archetype === 'wader' ? 0.45 : 0.6) * Math.max(Math.min(1, c.speed * 2 + 0.01), pivotAmp) * (wet ? 0.3 : 1);
        // In the air a heron's legs dangle as it rises, then swing back to trail; crouching to spring, they fold at the heel.
        const airLegs = c.air ? c.air.legs + c.air.crouch * 0.55 : flying ? this.flightLegs(c, pitch) : undefined, crouchShin = c.air ? -c.air.crouch * 1.1 : 0;
        for (const [name, side] of [['legL', 1], ['legR', -1]] as const) { const leg = parts[name]; if (leg) leg.rotation.x = airLegs ?? swing * side; }
        if (parts.shinL || parts.shinR) { const bend = flying ? -crouchShin : Math.max(0, Math.sin(c.stride * TAU)) * 0.4 * Math.max(Math.min(1, c.speed * 2), pivotAmp); if (parts.shinL) parts.shinL.rotation.x = -bend; if (parts.shinR) parts.shinR.rotation.x = flying ? crouchShin : -Math.max(0, -Math.sin(c.stride * TAU)) * 0.4 * Math.max(Math.min(1, c.speed * 2), pivotAmp); }
        if (!wet && !flying && (watch.stepL || watch.stepR)) {
          // Weight shifting: one foot comes up and forward, the shin folds, and the foot goes down again.
          if (parts.legL) parts.legL.rotation.x += watch.stepL * 0.45; if (parts.legR) parts.legR.rotation.x += watch.stepR * 0.45;
          if (parts.shinL) parts.shinL.rotation.x -= watch.stepL * 0.7; if (parts.shinR) parts.shinR.rotation.x -= watch.stepR * 0.7;
        }
        // Legs trailing, the toes point back in line with them instead of hanging down off the ankle.
        const toes = flying && airLegs !== undefined ? smooth(airLegs + pitch, 0.4, legTrail) * 1.35 : 0;
        if (parts.feetL) parts.feetL.rotation.x = wet && !flying ? Math.sin(t * 3) * 0.3 : toes;
        if (parts.feetR) parts.feetR.rotation.x = toes;
      }
    }
    if (parts.legFL) {
      const amplitude = Math.max(Math.min(1, c.speed / 1.5), pivotAmp) * (c.speed > 2.5 ? 0.9 : 0.55), swing = Math.sin(c.stride * TAU);
      const set = (part: THREE.Object3D | undefined, value: number) => { if (part) part.rotation.x = value; };
      if (c.archetype === 'otter') {
        // Swimming, the forepaws are tucked back against the chest and the hind feet trail behind, kicking in turn; faster the faster it swims.
        const sw = c.swim, kick = Math.sin(t * (4 + Math.min(c.speed, 3) * 1.5)) * (0.22 + Math.min(1, c.speed / 2) * 0.25), paw = kick * 0.15;
        const blend = (land: number, water: number) => land + (water - land) * sw;
        set(parts.legFL, blend(swing * amplitude, 1.5 + paw)); set(parts.legFR, blend(-swing * amplitude, 1.5 - paw));
        set(parts.legBL, blend(-swing * amplitude, 1.5 - kick)); set(parts.legBR, blend(swing * amplitude, 1.5 + kick));
        for (const name of ['legFL', 'legFR'] as const) parts[name]?.scale.setScalar(1 - 0.45 * sw);
        for (const name of ['legBL', 'legBR'] as const) parts[name]?.scale.setScalar(1 - 0.15 * sw);
      } else if (wet) { const paddle = Math.sin(t * 6) * 0.5; set(parts.legFL, paddle); set(parts.legBR, paddle); set(parts.legFR, -paddle); set(parts.legBL, -paddle); }
      else { set(parts.legFL, swing * amplitude); set(parts.legBR, swing * amplitude); set(parts.legFR, -swing * amplitude); set(parts.legBL, -swing * amplitude); }
    }
    // Neck, head and beak.
    const alert = c.notice, calling = this.elapsed - c.callAt < 0.9 ? Math.sin(Math.min(1, (this.elapsed - c.callAt) / 0.9) * Math.PI) : 0;
    let neck = 0, head = 0, yaw = Math.sin(t * 0.6) * 0.18 * (1 - alert);
    let bow = 0, jaw = 0, snap = false;
    if (c.archetype === 'wader') {
      neck = alert * -0.32;
      if (c.state === 'stalk') neck = 0.35 + Math.sin(t * 1.5) * 0.04;
      else if (c.state === 'freeze') { neck = 0.75 + Math.sin(t * 2.2) * 0.03; bow = 0.15; }
      head = -neck * 0.4;
      if (c.state === 'strike') {
        // The dart: body bowed from the hips and neck shot out, the open beak into the water; held a moment; then drawn up, with the catch
        // lifted clear and the head brought level to deal with it, or empty, back to watching.
        const k = 1 - c.timer / strikeLength, reach = smooth(k, 0, 0.26) * (1 - smooth(k, 0.52, 0.95)), held = k > 0.5 && c.prey?.state === 'held';
        // The scan's neck is a straight bone standing upright, the procedural one an S: each has its own reach.
        const dart = mesh.userData.scanBeak ? herons.scanDart : herons.procDart;
        neck = lerp(held ? 0.15 : 0.75, dart.neck, reach); head = lerp(held ? -0.1 : -0.3, dart.head, reach); bow = lerp(held ? 0 : 0.15, dart.bow, reach);
        jaw = smooth(k, 0.12, 0.25) * (1 - smooth(k, 0.42, 0.5)) * 0.4; snap = true;
      } else if (c.state === 'swallow') {
        const sw = swallowPose(swallowLength - c.timer);
        neck = sw.neck; head = sw.head; jaw = sw.jaw; yaw = sw.yaw; snap = true;
      }
      if (c.state === 'flee' || flying) { neck = flying ? (c.air?.neck ?? -0.45) : 0; head = flying ? -neck * 0.55 : head; }
    } else if (c.archetype === 'floater') {
      neck = alert * -0.25 + (c.tipUp > 0 ? c.tipUp * 0.9 : 0) + Math.sin(t * 0.8) * 0.04; head = -neck * 0.3;
      if (c.kind === 'mute-swan' && alert > 0.5) { neck = -0.45; head = 0.3; }
    } else if (c.archetype === 'ground-bird') {
      const peck = c.state === 'forage' ? Math.max(0, Math.sin(t * 2.6 + c.seed)) ** 3 : 0; neck = peck * 0.9 + alert * -0.2; head = peck * 0.5;
    } else if (c.archetype === 'walker' || c.archetype === 'otter') {
      const sniff = c.state === 'forage' ? 0.35 + Math.sin(t * 5) * 0.06 : 0; head = sniff + alert * 0.05;
      if (c.archetype === 'otter') {
        // Swimming, the neck reaches forward and down and the head is held level, chin in the water; watching the walker it lifts a little.
        neck = c.swim * (0.55 - alert * 0.2) + c.sink * 0.3; head += c.swim * (-0.6 + alert * 0.15);
      }
    }
    if (!flying && !snap) { yaw += watch.yaw; neck += watch.nod * 0.5; head += watch.nod; }
    yaw += flying || snap ? 0 : turn.headLead;
    // A strike and the gulps of a swallow are quick: the neck follows them far faster than an idle glance.
    const rate = snap ? 22 : 8;
    c.neck = approach(c.neck, neck, rate, delta); c.head = approach(c.head, head, rate, delta); c.headYaw = approach(c.headYaw, yaw, snap ? 18 : 4, delta);
    c.bow = approach(c.bow, bow, snap ? 16 : 5, delta);
    if (c.archetype === 'wader' && parts.body) parts.body.rotation.x = c.bow;
    if (parts.neck) parts.neck.rotation.x = c.neck;
    if (parts.head) { parts.head.rotation.x = c.head; parts.head.rotation.y = c.headYaw; parts.head.rotation.z = approach(parts.head.rotation.z, flying ? 0 : watch.tilt, 6, delta); }
    if (parts.jaw) {
      // Watching the walker, a bird opens its beak now and then, as if about to call.
      const gape = alert > 0.3 && !flying ? Math.max(0, Math.sin(t * 1.9)) ** 5 * 0.35 : 0;
      parts.jaw.rotation.x = snap ? jaw : Math.max(calling * (c.archetype === 'walker' ? 0.7 : 0.55), gape);
    }
    if (parts.tail && !flying) parts.tail.rotation.y = turn.tailSwing;
    if (parts.tail) parts.tail.rotation.x = c.archetype === 'otter' ? Math.sin(t * (3 + c.swim * 2)) * (0.1 + c.swim * 0.08) : c.archetype === 'floater' ? (c.tipUp > 0 ? 0.3 : Math.sin(t * 5) * (calling ? 0.2 : 0.02)) : Math.sin(t * 1.5) * 0.05 + (flying ? 0.2 : 0);
    if (parts.body && c.archetype === 'walker' && moving) parts.body.rotation.z = Math.sin(c.stride * TAU) * 0.04;
    (mesh.userData.hybrid as ((flying: boolean, wet: boolean) => void) | undefined)?.(flying, wet);
    if (c.prey) this.posePrey(c, delta);
  }
}
