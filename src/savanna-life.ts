import * as THREE from 'three';
import type { AnimalInstance } from './wildlife';
import { animalRules } from './wildlife';
import { isSavannaDanger } from './savanna-kinds';
import type { SavannaKind } from './savanna-kinds';
import type { Rig } from './savanna-pose';
import { poseCreature } from './savanna-pose';
import { farthest } from './spread';
import { maxTurnRate, viewerFacingOffset } from './turning';
import { SavannaScenes } from './savanna-scenes';
import type { SceneTag } from './savanna-scenes';

/**
 * The savanna's animals. Every animal belongs to a group (a herd, a pride, a troop, a flock) whose anchor drifts from one patch of grass or one
 * water hole to the next; members keep their slot round the anchor. Behaviour comes from the animal's *style*:
 *  - grazer / browser: graze with the head down, walk on, rest, drink at the water holes; giraffes browse the acacias; one animal's alarm puts
 *    the whole herd on guard, and when the walker comes closer they all run the same way (the warning rule of `advanceAnimalWarning`).
 *  - heavy (elephant, rhino, buffalo, hippo) and cat (lion, lioness, leopard, hyena): they hold their ground, roar or trumpet three times and then
 *    charge; the walker can outrun the start of the charge, but once it reaches them the walk is over.
 *  - the cheetah, jackal and baboons flee; lions rest in the shade by day; a leopard lies along an acacia limb; a cheetah scans from a termite mound.
 *  - birds (ostrich, guineafowl, secretary bird) run; flamingos and the shoebill wade at the lakes; crocodiles bask on the banks or float with only
 *    their eyes showing, and lunge at a walker who comes to the water's edge after three hissing warnings.
 */
export interface SavannaField {
  ground(x: number, z: number): number;
  /** Open dry ground where an animal may stand: inside the savanna, off the water and clear of trunks and the world's edge. */
  walkable(x: number, z: number): boolean;
  /** A random point of walkable grassland. */
  spot(random: () => number): { x: number; z: number };
  /** Index of the water hole whose water covers a point, or -1. */
  holeAt(x: number, z: number): number;
  /** Shore points of the water holes, for drinking and basking: `reach` is how far outside the waterline (m). */
  shore(random: () => number, hole: number, reach: number): { x: number; z: number; face: number };
  /** Trees that give shade or browse (acacia crowns, baobabs). */
  trees: { x: number; z: number; r: number; height: number; kind: 'acacia' | 'baobab' }[];
  /** Termite mounds with their height, for the cheetahs' look-out and the meerkats. */
  mounds: { x: number; z: number; height: number; radius?: number }[];
  waterSurface(hole: number): number;
  holes: { x: number; z: number; rx: number; rz: number }[];
}

export interface SavannaHooks {
  advance(animal: AnimalInstance, distance: number, delta: number): boolean;
  cry(animal: AnimalInstance, distance: number, first: boolean): void;
  flee(animal: AnimalInstance): void;
  /** The animal calls (lion roar, elephant trumpet, zebra bark...): `loud` is 0..1. */
  sound(kind: SavannaKind, sound: string, distance: number, loud?: number): void;
  discover(animal: AnimalInstance): void;
  /** A charging or lunging animal has reached the walker. */
  caught(kind: SavannaKind): void;
}

export type Style = 'digger' | 'grazer' | 'browser' | 'heavy' | 'cat' | 'pack' | 'troop' | 'runner' | 'flock' | 'wader' | 'croc' | 'sentry';
export type State = 'graze' | 'browse' | 'walk' | 'alert' | 'run' | 'drink' | 'rest' | 'charge' | 'roar' | 'swim' | 'bask' | 'lurk' | 'lunge' | 'perch' | 'watch' | 'feed' | 'groom' | 'groomed' | 'climb' | 'leap' | 'fly' | 'dash' | 'play';

interface Plan { style: Style; members: Partial<Record<SavannaKind, number>>; where?: 'water' | 'tree' | 'mound' | 'shore'; hole?: number }
/** Who lives where: nine hundred metres of animals would be too many, so groups are kept small and spread over the 300 m square. */
export const savannaPlans: Plan[] = [
  { style: 'browser', members: { giraffe: 5, 'giraffe-calf': 2 } },
  { style: 'grazer', members: { zebra: 8, 'zebra-foal': 3 } },
  { style: 'grazer', members: { wildebeest: 10 } },
  { style: 'grazer', members: { gazelle: 10 } },
  { style: 'grazer', members: { impala: 8 } },
  { style: 'browser', members: { kudu: 4 } },
  { style: 'grazer', members: { topi: 5 } },
  { style: 'grazer', members: { waterbuck: 4 }, where: 'water', hole: 0 },
  { style: 'grazer', members: { warthog: 2, 'warthog-piglet': 3 } },
  { style: 'grazer', members: { warthog: 2, 'warthog-piglet': 2 } },
  { style: 'heavy', members: { elephant: 3, 'elephant-calf': 1 }, where: 'water', hole: 0 },
  { style: 'heavy', members: { rhino: 2 } },
  { style: 'heavy', members: { buffalo: 7 } },
  { style: 'wader', members: { hippo: 1, 'hippo-calf': 1 }, where: 'shore', hole: 1 },
  { style: 'cat', members: { lion: 1, lioness: 3, 'lion-cub': 2 }, where: 'tree' },
  { style: 'pack', members: { hyena: 4 } },
  { style: 'cat', members: { leopard: 1 }, where: 'tree' },
  { style: 'sentry', members: { cheetah: 2 }, where: 'mound' },
  { style: 'pack', members: { jackal: 2 } },
  { style: 'troop', members: { baboon: 9, 'baboon-infant': 3 } },
  { style: 'troop', members: { vervet: 6, 'vervet-infant': 2 }, where: 'tree' },
  { style: 'runner', members: { ostrich: 1, 'ostrich-hen': 3, 'ostrich-chick': 4 } },
  { style: 'runner', members: { 'secretary-bird': 2 } },
  { style: 'digger', members: { aardvark: 1 } },
  { style: 'digger', members: { aardvark: 1 } },
  { style: 'flock', members: { 'guinea-fowl': 8 } },
  { style: 'wader', members: { flamingo: 12 }, where: 'shore', hole: 0 },
  { style: 'wader', members: { shoebill: 1 }, where: 'shore', hole: 1 },
  { style: 'wader', members: { shoebill: 1 }, where: 'shore', hole: 0 },
  { style: 'wader', members: { shoebill: 1 }, where: 'shore', hole: 0 },
  { style: 'flock', members: { vulture: 4 } },
  { style: 'croc', members: { crocodile: 3, 'crocodile-small': 2 }, where: 'shore', hole: 0 },
  { style: 'croc', members: { crocodile: 2 }, where: 'shore', hole: 1 },
  { style: 'grazer', members: { porcupine: 2 } },
];

export interface Group { id: number; style: Style; plan: Plan; members: Creature[]; x: number; z: number; tx: number; tz: number; moveAt: number; panicUntil: number; runHeading: number; mode: 'range' | 'water' | 'shade'; }
export interface Creature {
  kind: SavannaKind; animal: AnimalInstance; rig: Rig; group: Group; state: State; timer: number;
  x: number; z: number; y: number; heading: number; speed: number; phase: number; seed: number; lastHeading: number; yawRate: number;
  slot: { x: number; z: number };
  /** Head: lowering (neck pose 0..1), yaw; crouch: how far down on its belly; elevation: height above the ground (tree limb, mound); jaw open 0..1; call timer. */
  head: number; headYaw: number; crouch: number; elevation: number; wantElevation: number; jaw: number; callAt: number; fleeUntil: number; calmUntil: number; sink: number; spec: Size;
  charge?: { time: number; leap?: { t: number; fromX: number; fromZ: number } };
  tree?: { x: number; z: number; height: number; r: number };
  hole: number; stalk: number;
  /** The heading drawn: it follows `heading` at the pace the body can turn, so a snapped change becomes a visible turn with the head leading; `turnLead` is how far the head is ahead of the body. */
  shown?: number; turnLead?: number;
  /** Monkeys: the grooming partner, the mother carrying this infant, how far the body is pitched up the trunk, and the leap off a tree. */
  partner?: Creature; carrier?: Creature; pitch?: number; hop?: { t: number; dur: number; fx: number; fz: number; tx: number; tz: number; from: number; to?: number; peak?: number; next?: { x: number; z: number; height: number; r: number } };
  /** Set while a scripted scene (`savanna-scenes.ts`) drives this animal: the ordinary behaviour is suspended and the tag adds pose overrides. */
  scene?: SceneTag;
}
export interface Size { length: number; adult: boolean; young: boolean }

const TAU = Math.PI * 2;
const angleDifference = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const smooth = (value: number, from: number, to: number) => { const t = Math.min(1, Math.max(0, (value - from) / (to - from))); return t * t * (3 - 2 * t); };
const youngKinds = new Set<string>(['giraffe-calf', 'zebra-foal', 'warthog-piglet', 'elephant-calf', 'lion-cub', 'hippo-calf', 'ostrich-chick', 'crocodile-small', 'baboon-infant', 'vervet-infant']);
/** Walk, trot and gallop speeds (m/s) beyond which the pose changes gait. */
export const gaitSpeeds: Record<Style, [number, number]> = { grazer: [1.8, 5], browser: [1.8, 5], heavy: [1.6, 4.5], cat: [1.6, 5], pack: [1.6, 4.5], troop: [1.6, 4.5], runner: [2, 6], flock: [2, 5], wader: [1.5, 99], croc: [1, 99], sentry: [1.6, 5], digger: [1.6, 5] };

/** Body length in metres, from the rig: big bodies swing round slowly, small ones quickly. */
const bodyLength = (c: Creature): number => c.rig.type === 'quad' ? c.rig.rig.stand * 2.2 : c.rig.type === 'bird' ? c.rig.rig.stand * 1.5 : c.rig.type === 'croc' ? c.rig.rig.length : c.rig.type === 'aard' ? c.rig.rig.length : c.rig.rig.length;

export class SavannaLife {
  readonly creatures: Creature[] = [];
  readonly groups: Group[] = [];
  private readonly field: SavannaField;
  private readonly random: () => number;
  private readonly group = new THREE.Group();
  private elapsed = 0;
  /** The director of the rare staged encounters (hunts, fights, a porcupine's defence). */
  readonly scenes: SavannaScenes;
  /** Creatures farther than this from the walker are neither moved in detail nor drawn. */
  static readonly drawRange = 240;

  constructor(parent: THREE.Object3D, field: SavannaField, random: () => number, build: (kind: SavannaKind) => { rig: Rig; root: THREE.Object3D } | undefined) {
    this.field = field; this.random = random; this.group.name = 'Savanna animals'; parent.add(this.group);
    savannaPlans.forEach((plan, id) => {
      const group: Group = { id, style: plan.style, plan, members: [], x: 0, z: 0, tx: 0, tz: 0, moveAt: 0, panicUntil: 0, runHeading: 0, mode: 'range' };
      this.groups.push(group);
      let index = 0;
      for (const [kind, count] of Object.entries(plan.members) as [SavannaKind, number][]) for (let n = 0; n < count; n++) {
        const made = build(kind); if (!made) continue;
        const angle = index * 2.4 + this.random(), ring = 2 + (index % 4) * 1.7 + this.random();
        const animal: AnimalInstance = { kind, mesh: made.root as THREE.Group, mood: 'idle', direction: new THREE.Vector3(0, 0, 1), phase: this.random() * 6, home: new THREE.Vector3() };
        made.root.userData.animalKind = kind; this.group.add(made.root);
        const creature: Creature = {
          kind, animal, rig: made.rig, group, state: 'graze', timer: 1 + this.random() * 6, x: 0, z: 0, y: 0, heading: this.random() * TAU, speed: 0, phase: this.random(), seed: this.random() * 50, lastHeading: 0, yawRate: 0,
          slot: { x: Math.cos(angle) * ring, z: Math.sin(angle) * ring }, head: 0, headYaw: 0, crouch: 0, elevation: 0, wantElevation: 0, jaw: 0, callAt: -10, fleeUntil: 0, calmUntil: 0, sink: 0,
          spec: { length: 1, adult: !youngKinds.has(kind), young: youngKinds.has(kind) }, hole: plan.hole ?? -1, stalk: 0,
        };
        group.members.push(creature); this.creatures.push(creature); index++;
      }
    });
    for (const creature of this.creatures) {
      creature.animal.mesh.rotation.order = 'YXZ';
      if (creature.kind.endsWith('-infant')) creature.partner = creature.group.members.find(other => other.kind === creature.kind.replace('-infant', '') && !this.creatures.some(o => o.partner === other));
    }
    this.scenes = new SavannaScenes(this.group, field, random);
    this.reset();
  }

  get animals(): AnimalInstance[] { return this.creatures.map(creature => creature.animal); }

  /** Puts every group on a fresh patch of ground: grazers on the open grass, the shade-lovers under their tree, the water-lovers at their hole. */
  reset(): void {
    this.elapsed = 0; this.scenes?.reset();
    for (const group of this.groups) {
      const at = this.homeFor(group);
      Object.assign(group, { x: at.x, z: at.z, tx: at.x, tz: at.z, moveAt: 5 + this.random() * 40, panicUntil: 0, mode: group.plan.where === 'water' || group.style === 'wader' || group.style === 'croc' ? 'water' : group.plan.where === 'tree' ? 'shade' : 'range' });
      for (const c of group.members) this.settle(c, at);
    }
  }

  private homeFor(group: Group): { x: number; z: number; face?: number; tree?: Creature['tree']; mound?: SavannaField['mounds'][number] } {
    const plan = group.plan;
    if (plan.members.shoebill && plan.hole !== undefined) {
      // Shoebills keep their distance: of a score of shallow spots take the one farthest from the other shoebills.
      const others = this.groups.filter(other => other !== group && other.plan.members.shoebill && (other.x !== 0 || other.z !== 0)).map(other => ({ x: other.x, z: other.z }));
      let best: { x: number; z: number; face: number } | undefined, bestGap = -1;
      for (let attempt = 0; attempt < 24; attempt++) {
        const s = this.field.shore(this.random, plan.hole, -0.3 - this.random() * 0.4), gap = others.length ? Math.min(...others.map(o => Math.hypot(o.x - s.x, o.z - s.z))) : 0;
        if (gap > bestGap && this.field.holeAt(s.x, s.z) === plan.hole) { bestGap = gap; best = s; }
      }
      if (best) return best;
    }
    if ((plan.where === 'water' || plan.where === 'shore') && plan.hole !== undefined) {
      for (let attempt = 0; attempt < 60; attempt++) { const s = this.field.shore(this.random, plan.hole, group.style === 'wader' || group.style === 'croc' ? 1.5 : 7); if (group.style === 'wader' || this.field.walkable(s.x, s.z)) return s; }
    }
    if (plan.where === 'tree' && this.field.trees.length) {
      const trees = this.field.trees.filter(tree => tree.kind === 'acacia'), tree = trees[Math.floor(this.random() * trees.length)] ?? this.field.trees[0];
      return { x: tree.x, z: tree.z, tree };
    }
    if (plan.where === 'mound' && this.field.mounds.length) { const mound = this.field.mounds[Math.floor(this.random() * this.field.mounds.length)]; return { x: mound.x, z: mound.z, mound }; }
    return this.openSpot(group);
  }

  /** The patch farthest from every other group's anchor and goal among a score of random ones, so the herds spread over the whole plain. */
  private openSpot(group: Group): { x: number; z: number } {
    const others: { x: number; z: number }[] = [];
    for (const other of this.groups) if (other !== group) { others.push(other, { x: other.tx, z: other.tz }); }
    return farthest(() => this.field.spot(this.random), others, 24) ?? this.field.spot(this.random);
  }

  private settle(c: Creature, at: { x: number; z: number; face?: number; tree?: Creature['tree']; mound?: SavannaField['mounds'][number] }): void {
    const group = c.group, style = group.style;
    let x = at.x + c.slot.x, z = at.z + c.slot.z;
    if (c.kind === 'shoebill') { x = at.x; z = at.z; }
    else if (style === 'wader' || style === 'croc') {
      // These stay on the water or its bank, wherever the group's anchor is.
      const spot = this.field.shore(this.random, group.plan.hole ?? 0, style === 'croc' ? (this.random() < 0.55 ? 1.0 : -0.35 - this.random() * 0.4) : c.kind.startsWith('hippo') ? -1.2 - this.random() * 2.2 : -0.15 - this.random() * 0.25);
      x = spot.x; z = spot.z;
    } else if (!this.field.walkable(x, z)) { x = at.x; z = at.z; }
    Object.assign(c, { x, z, speed: 0, state: style === 'cat' || style === 'sentry' ? 'rest' : 'graze', timer: 2 + this.random() * 8, heading: this.random() * TAU, head: 0, headYaw: 0, crouch: 0, elevation: 0, wantElevation: 0, jaw: 0, charge: undefined, fleeUntil: 0, calmUntil: 0, sink: 0, tree: undefined, stalk: 0 });
    if (at.tree && c.kind === 'leopard') { c.tree = at.tree; const crown = at.tree.height * 0.62; c.wantElevation = crown; c.elevation = crown; c.x = at.x + 0.4; c.z = at.z; c.state = 'perch'; }
    if (at.tree && c.kind === 'vervet') { c.x = at.x + c.slot.x * 0.5; c.z = at.z + c.slot.z * 0.5; }
    // A mother's infant starts out riding on her back about half the time.
    c.carrier = undefined; c.partner = c.kind.endsWith('-infant') ? c.partner : undefined; c.pitch = 0; c.hop = undefined;
    if (c.kind.endsWith('-infant') && c.partner && c.seed % 2 < 1) { c.carrier = c.partner; c.timer = 20 + this.random() * 30; }
    if (at.mound && c.kind === 'cheetah') {
      // The mound's top is a thin spire, far too narrow to stand on: the cheetah lies on the ground in the mound's lee and watches over it.
      const away = Math.atan2(c.slot.x, c.slot.z), gap = (at.mound.radius ?? 0.4) * 2.2 + 1.0 + (c.slot.x * c.slot.x + c.slot.z * c.slot.z) ** 0.5 * 0.08;
      c.x = at.mound.x + Math.sin(away) * gap; c.z = at.mound.z + Math.cos(away) * gap; c.heading = away; c.elevation = c.wantElevation = 0; c.state = 'watch';
    }
    c.animal.mood = 'idle'; c.animal.warning = undefined; c.animal.charge = undefined; delete c.animal.mesh.userData.discovered; c.animal.mesh.visible = true;
    c.y = this.field.ground(c.x, c.z); c.lastHeading = c.heading;
    c.animal.home.set(c.x, c.y, c.z); c.animal.mesh.position.set(c.x, c.y, c.z);
  }

  // --- Movement ------------------------------------------------------------------------------------------------------

  /** Turns toward `desired` and steps if the ground ahead is open, sidestepping obstacles. Returns whether it moved. */
  private steer(c: Creature, desired: number, speed: number, delta: number, turnRate = 3, blocked = (x: number, z: number) => !this.field.walkable(x, z)): boolean {
    let chosen: number | null = null;
    for (const offset of [0, 0.4, -0.4, 0.8, -0.8, 1.4, -1.4, 2.2, -2.2]) {
      const heading = desired + offset, reach = Math.max(1.2, speed * 0.4 + c.spec.length);
      if (!blocked(c.x + Math.sin(heading) * reach, c.z + Math.cos(heading) * reach)) { chosen = heading; break; }
    }
    // An animal already standing where the blocker says no (a charge carried it out of the shallows or onto the bank) must be free to walk back out, or it freezes for good.
    if (chosen === null && blocked(c.x, c.z)) chosen = desired;
    if (chosen === null) { c.speed *= 0.8; return false; }
    const diff = angleDifference(chosen, c.heading);
    c.heading += Math.sign(diff) * Math.min(Math.abs(diff), delta * turnRate * (1 + speed * 0.12));
    const slow = Math.max(0.25, Math.cos(Math.min(Math.abs(diff), 1.3)));
    c.speed += (speed * slow - c.speed) * Math.min(1, delta * 3);
    c.x += Math.sin(c.heading) * c.speed * delta; c.z += Math.cos(c.heading) * c.speed * delta;
    return true;
  }
  // --- Monkeys: grooming, climbing and the infants ------------------------------------------------------------------

  /**
   * Monkeys are only ever off the ground on a trunk (climbing), in a leap, or on their mother's back. Anything else (a tree that was cleared, an interrupted climb,
   * a stale elevation) drops them to the ground at once, so nothing hangs in the air.
   */
  private groundUnsupported(c: Creature, delta: number): void {
    if (c.elevation < 0.02 && c.wantElevation < 0.02) return;
    const onTrunk = c.state === 'climb' && this.field.trees.some(tree => Math.hypot(tree.x - c.x, tree.z - c.z) < tree.r + 0.9);
    const supported = !!c.carrier || (c.state === 'leap' && !!c.hop) || onTrunk;
    if (supported) return;
    if (c.state === 'climb') c.state = 'graze';
    c.wantElevation = 0; c.hop = undefined;
    c.elevation = Math.max(0, c.elevation - 7 * delta);
  }

  /** An infant clings to its mother's back, lying along it and facing the way she faces. */
  private rideAlong(c: Creature): void {
    const mother = c.carrier!, shoulder = mother.kind === 'baboon' ? 0.6 : 0.4, calm = mother.state !== 'groom' && mother.state !== 'groomed' && mother.state !== 'climb' && mother.state !== 'leap';
    if (c.timer <= 0 || !calm || mother.scene) {
      c.carrier = undefined; c.wantElevation = 0; c.elevation = Math.min(c.elevation, shoulder * 0.8); c.timer = 25 + this.random() * 35; c.crouch = 0;
      c.x = mother.x + Math.sin(mother.heading + 1.6) * 0.4; c.z = mother.z + Math.cos(mother.heading + 1.6) * 0.4; this.settleState(c, 'graze', 6); return;
    }
    const facing = mother.shown ?? mother.heading;
    c.x = mother.x - Math.sin(facing) * 0.02; c.z = mother.z - Math.cos(facing) * 0.02; c.heading = facing; c.shown = facing; c.speed = 0; c.state = 'rest'; c.crouch = 0.9;
    c.elevation = c.wantElevation = mother.elevation + shoulder * 0.78;
  }

  /** Grooming between two monkeys, and a vervet's climb up an acacia trunk and leap back down. Returns true when it has taken over the monkey's turn. */
  private stepMonkey(c: Creature, delta: number, viewer: THREE.Vector3, distance: number): boolean {
    void viewer; void distance;
    const group = c.group, infant = c.kind.endsWith('-infant');
    if (c.partner && !infant && c.state !== 'groom' && c.state !== 'groomed' && c.state !== 'play') c.partner = undefined;
    if (c.state === 'groomed') {
      c.speed *= 0.8; c.x += Math.sin(c.heading) * c.speed * delta; c.z += Math.cos(c.heading) * c.speed * delta;
      const p = c.partner; if (!p || p.partner !== c || p.state !== 'groom' || c.timer <= 0) this.endGroom(c);
      return true;
    }
    if (c.state === 'groom') {
      const p = c.partner; if (!p || p.partner !== c || p.state !== 'groomed' || c.timer <= 0) { this.endGroom(c); return true; }
      // Sit down beside the partner, facing her flank, and pick through the fur.
      const side = (p.shown ?? p.heading) + Math.PI / 2, gap = c.kind === 'baboon' ? 0.5 : 0.36, gx = p.x + Math.sin(side) * gap, gz = p.z + Math.cos(side) * gap;
      if (Math.hypot(gx - c.x, gz - c.z) > 0.2) this.steer(c, this.toward(c, gx, gz), 0.9, delta, 3, () => false);
      else { c.speed *= 0.6; this.face(c, this.toward(c, p.x, p.z), delta, 2); }
      return true;
    }
    if (c.state === 'leap' && c.hop) {
      const h = c.hop; h.t += delta; const u = Math.min(1, h.t / h.dur);
      c.x = h.fx + (h.tx - h.fx) * u; c.z = h.fz + (h.tz - h.fz) * u; const to = h.to ?? 0, line = h.from + (to - h.from) * u;
      // A ballistic arc: the straight line from take-off to landing plus a parabola that peaks half way.
      c.elevation = c.wantElevation = Math.max(0, line + 4 * u * (1 - u) * (h.peak ?? 0.35)); c.speed = 2.5;
      if (u >= 1) {
        c.hop = undefined; c.speed = 0.5;
        if (h.next) { c.tree = h.next; c.state = 'climb'; c.stalk = 0; c.timer = 40; c.elevation = c.wantElevation = to; }
        else { c.elevation = c.wantElevation = 0; c.crouch = 0.6; const dash = this.random() < 0.5; this.settleState(c, dash ? 'dash' : 'graze', 1.5 + this.random() * 4); if (dash) c.heading += (this.random() - 0.5) * 2; }
      }
      return true;
    }
    if (c.state === 'climb' && c.tree) {
      const tree = c.tree, away = Math.atan2(c.x - tree.x, c.z - tree.z), stand = tree.r + 0.12, px = tree.x + Math.sin(away) * stand, pz = tree.z + Math.cos(away) * stand;
      const top = Math.min(tree.height * 0.3, 2.6);
      if (c.elevation < 0.08 && Math.hypot(px - c.x, pz - c.z) > 0.35) {
        this.steer(c, this.toward(c, px, pz), 1.8, delta, 3, () => false); c.wantElevation = 0;
        if (c.timer < 0 || Math.hypot(c.x - tree.x, c.z - tree.z) > 35) this.settleState(c, 'graze', 6);
        return true;
      }
      // Clinging to the trunk head up: the feet step up it, the body rises, then it stays a while looking round and jumps.
      c.x = px; c.z = pz; c.heading = away + Math.PI; c.shown = c.heading;
      if (c.elevation < top - 0.2) { c.wantElevation = top; c.speed = 0.7; c.stalk = 0; }
      else { c.speed = 0; c.stalk += delta; c.headYaw += Math.sin(this.elapsed + c.seed) * 0.02; if (c.stalk > 4 + c.seed % 5) this.beginLeap(c, tree, away); }
      return true;
    }
    if (c.kind === 'vervet' && c.state === 'graze' && c.timer <= 0 && this.random() < 0.4 && c.elevation < 0.05) {
      const tree = this.nearestTree(c, 24);
      if (tree) { c.tree = { x: tree.x, z: tree.z, height: tree.height, r: tree.r }; c.state = 'climb'; c.timer = 40; c.stalk = 0; c.hole = 1 + Math.floor(this.random() * 3); return true; }
    }
    if (c.state === 'dash') {
      // A burst of running and bounding across the grass, with a swerve now and then, ending in a skid and a look round.
      this.steer(c, c.heading + Math.sin(this.elapsed * 2 + c.seed) * 0.6, 4.8, delta, 4);
      if (c.timer <= 0) this.settleState(c, 'graze', 2 + this.random() * 5);
      return true;
    }
    if (c.state === 'play') {
      // Chase: the chaser runs at the other, who dodges; they swap when the chaser catches up, and tumble together for a moment.
      const p = c.partner; if (!p || p.partner !== c || p.state !== 'play' || c.timer <= 0) { this.endGroom(c); return true; }
      const gap = Math.hypot(p.x - c.x, p.z - c.z), chasing = (c.seed < p.seed) === (Math.floor(this.elapsed / 5) % 2 === 0);
      if (gap < 0.9) { c.speed *= 0.5; this.face(c, this.toward(c, p.x, p.z), delta, 4); return true; }
      if (chasing) this.steer(c, this.toward(c, p.x, p.z), 4.6, delta, 5, () => false);
      else this.steer(c, this.toward(c, p.x + (c.x - p.x) * 3, p.z + (c.z - p.z) * 3) + Math.sin(this.elapsed * 3 + c.seed) * 0.9, 4.2, delta, 5);
      return true;
    }
    if ((c.state === 'graze' || c.state === 'rest') && c.timer <= 0 && !infant && !c.partner && this.random() < 0.35) {
      const mate = group.members.find(o => o !== c && !o.scene && !o.carrier && !o.partner && o.kind === c.kind && (o.state === 'graze' || o.state === 'rest') && Math.hypot(o.x - c.x, o.z - c.z) < 10 && o.elevation < 0.05);
      if (mate) { c.state = 'play'; mate.state = 'play'; c.timer = mate.timer = 10 + this.random() * 12; c.partner = mate; mate.partner = c; return true; }
    }
    if ((c.state === 'graze' || c.state === 'rest') && c.timer <= 0 && !infant && !c.partner && this.random() < 0.3) { c.state = 'dash'; c.timer = 1.5 + this.random() * 2.5; c.heading += (this.random() - 0.5) * 3; return true; }
    if ((c.state === 'graze' || c.state === 'rest') && c.timer <= 0 && !c.partner && !infant && this.random() < 0.3) {
      const mate = group.members.find(o => o !== c && !o.scene && !o.carrier && !o.partner && o.kind === c.kind && (o.state === 'graze' || o.state === 'rest') && Math.hypot(o.x - c.x, o.z - c.z) < 9 && o.elevation < 0.05);
      if (mate) {
        const duration = 16 + this.random() * 18;
        c.state = 'groom'; mate.state = 'groomed'; c.timer = mate.timer = duration; c.partner = mate; mate.partner = c; mate.speed = 0; c.crouch = 0; mate.crouch = 0.8;
        return true;
      }
    }
    if (infant) return this.stepInfant(c, delta);
    return false;
  }
  private endGroom(c: Creature): void {
    const p = c.partner; c.partner = undefined;
    if (c.state === 'groom' || c.state === 'groomed') this.settleState(c, 'graze', 3 + this.random() * 6);
    if (p && p.partner === c) { p.partner = undefined; if (p.state === 'groom' || p.state === 'groomed') this.settleState(p, 'graze', 3 + this.random() * 6); }
  }
  private beginLeap(c: Creature, tree: NonNullable<Creature['tree']>, away: number): void {
    if (c.hole > 0) {
      // Often the jump goes to the next acacia: take off toward its trunk and land clinging to it.
      let best: SavannaField['trees'][number] | undefined, bestGap = Infinity;
      for (const other of this.field.trees) {
        if (other.kind !== 'acacia' || (other.x === tree.x && other.z === tree.z)) continue;
        const gap = Math.hypot(other.x - tree.x, other.z - tree.z); if (gap > 4 && gap < 15 && gap + this.random() * 5 < bestGap) { bestGap = gap + this.random() * 5; best = other; }
      }
      if (best) {
        c.hole--;
        const heading = Math.atan2(best.x - c.x, best.z - c.z), stand = best.r + 0.12, tx = best.x - Math.sin(heading) * stand, tz = best.z - Math.cos(heading) * stand, gap = Math.hypot(tx - c.x, tz - c.z), top = Math.min(best.height * 0.3, 2.6);
        c.heading = heading; c.shown = heading; c.state = 'leap';
        c.hop = { t: 0, dur: 0.5 + gap * 0.09, fx: c.x, fz: c.z, tx, tz, from: c.elevation, to: top, peak: 0.8 + gap * 0.12, next: { x: best.x, z: best.z, height: best.height, r: best.r } };
        return;
      }
    }
    for (let attempt = 0; attempt < 8; attempt++) {
      const angle = away + (this.random() - 0.5) * 2.4, reach = 2.2 + this.random() * 2, tx = tree.x + Math.sin(angle) * reach, tz = tree.z + Math.cos(angle) * reach;
      if (attempt < 7 && !this.field.walkable(tx, tz)) continue;
      c.heading = angle; c.shown = angle; c.state = 'leap'; c.hop = { t: 0, dur: 0.8, fx: c.x, fz: c.z, tx, tz, from: c.elevation }; return;
    }
  }
  /** A free infant stays within a few metres of its mother, nibbles and plays, and now and then scrambles back up onto her back. */
  private stepInfant(c: Creature, delta: number): boolean {
    const mother = c.partner; if (!mother) return false;
    const gap = Math.hypot(mother.x - c.x, mother.z - c.z);
    if (c.stalk === 1) {
      this.steer(c, this.toward(c, mother.x, mother.z), 2.2, delta, 4, () => false);
      if (gap < 0.8 && mother.state !== 'run' && mother.state !== 'alert') { c.carrier = mother; c.stalk = 0; c.timer = 30 + this.random() * 40; }
      else if (c.timer < -12) c.stalk = 0;
      return true;
    }
    if (c.state === 'graze' || c.state === 'walk') {
      if (gap > 3.5) { this.steer(c, this.toward(c, mother.x, mother.z), 1.8, delta, 3.5, () => false); if (c.state === 'graze') c.state = 'walk'; }
      else if (c.timer <= 0) {
        if (this.random() < 0.4 && !mother.scene) { c.stalk = 1; c.timer = 0; return true; }
        c.state = c.state === 'walk' ? 'graze' : 'walk'; c.timer = 4 + this.random() * 6; c.heading += (this.random() - 0.5) * 2.4;
      } else if (c.state === 'walk') this.steer(c, c.heading + Math.sin(this.elapsed + c.seed) * 0.7, 1.1, delta, 2.5);
      else { c.speed *= 0.85; this.steer(c, c.heading, 0.3, delta, 1); }
      return true;
    }
    return false;
  }

  /** The closest acacia within `range` metres, for browsing giraffes. */
  private nearestTree(c: Creature, range: number): SavannaField['trees'][number] | undefined {
    let best: SavannaField['trees'][number] | undefined, bestGap = range;
    for (const tree of this.field.trees) { if (tree.kind !== 'acacia') continue; const gap = Math.hypot(tree.x - c.x, tree.z - c.z); if (gap < bestGap) { bestGap = gap; best = tree; } }
    return best;
  }
  private toward(c: Creature, x: number, z: number): number { return Math.atan2(x - c.x, z - c.z); }
  private face(c: Creature, heading: number, delta: number, rate: number): void {
    const diff = angleDifference(heading, c.heading); c.heading += THREE.MathUtils.clamp(diff * Math.min(1, delta * 5), -rate * delta, rate * delta);
  }
  private settleState(c: Creature, state: State, timer: number): void { c.state = state; c.timer = timer; c.animal.mood = 'idle'; c.animal.warning = undefined; c.charge = undefined; c.animal.charge = undefined; }

  // --- Update ------------------------------------------------------------------------------------------------------

  update(delta: number, viewer: THREE.Vector3, hooks?: SavannaHooks): void {
    delta = Math.min(delta, 0.05); if (delta <= 0) return;
    this.elapsed += delta;
    for (const group of this.groups) this.driftGroup(group, delta, viewer);
    for (const c of this.creatures) {
      const distance = Math.hypot(viewer.x - c.x, viewer.z - c.z), animal = c.animal;
      const near = distance < SavannaLife.drawRange;
      animal.mesh.visible = near;
      if (!near && c.state !== 'run' && c.state !== 'charge') { animal.home.set(c.x, c.y, c.z); animal.mesh.position.set(c.x, c.y, c.z); continue; }
      if (c.scene) continue;
      if (hooks) {
        // A charge in progress is not interrupted by the ordinary warning rule; a calmed animal ignores the walker for a while.
        const calm = this.elapsed < c.calmUntil;
        const already = !!animal.warning, wasFleeing = animal.mood === 'fleeing', called = calm ? false : hooks.advance(animal, distance, delta);
        if (calm && animal.mood !== 'fleeing') animal.mood = 'idle';
        if (called) { hooks.cry(animal, distance, !already); c.callAt = this.elapsed; hooks.sound(c.kind, isSavannaDanger(c.kind) ? 'roar' : 'alarm', distance, isSavannaDanger(c.kind) ? 1 : 0.8); }
        if (!wasFleeing && animal.mood === 'fleeing') hooks.flee(animal);
        if (animal.warning?.complete && c.state !== 'charge' && c.state !== 'lunge' && this.elapsed >= c.calmUntil) this.beginCharge(c);
        else if (animal.warning && !animal.warning.complete && c.state !== 'alert' && c.state !== 'roar' && c.state !== 'charge') { c.state = isSavannaDanger(c.kind) ? 'roar' : 'alert'; c.timer = 0; this.alarm(c, false); }
        else if (animal.mood === 'fleeing' && c.state !== 'run' && c.state !== 'swim' && !isSavannaDanger(c.kind)) this.startRun(c, viewer);
      }
      this.step(c, delta, viewer, distance, hooks);
    }
    this.separate(delta);
    for (const c of this.creatures) if (c.animal.mesh.visible) this.pose(c, delta);
    this.scenes.update(delta, viewer, this, hooks);
  }

  /** Half the width an animal needs (horns, tusks and haunches included), so two bodies never pass through each other. */
  private bodyRadius(c: Creature): number {
    const rig = c.rig;
    if (rig.type === 'quad') return Math.max(0.35, rig.rig.stand * 0.62) + (c.kind === 'buffalo' ? 0.45 : c.kind === 'kudu' || c.kind === 'topi' || c.kind === 'waterbuck' || c.kind === 'wildebeest' || c.kind === 'impala' || c.kind === 'rhino' ? 0.2 : 0) + (c.kind === 'giraffe' ? 0.1 : 0);
    if (rig.type === 'bird') return 0.4;
    if (rig.type === 'aard') return 0.6;
    return 0;
  }
  /** Pushes overlapping neighbours apart a little each frame, so herds, packs and flocks stand shoulder to shoulder but never inside one another. Monkeys that groom or carry young keep their closeness. */
  private separate(delta: number): void {
    const near = this.creatures.filter(c => c.animal.mesh.visible && c.elevation < 0.3 && !c.carrier && c.rig.type !== 'croc' && c.group.style !== 'cat' && c.group.style !== 'troop' && c.group.style !== 'sentry' && c.state !== 'groom' && c.state !== 'groomed');
    const radii = near.map(c => this.bodyRadius(c)), cells = new Map<number, number[]>(), cell = (x: number, z: number) => Math.floor(x / 4) * 65537 + Math.floor(z / 4);
    near.forEach((c, index) => { const key = cell(c.x, c.z); const list = cells.get(key); if (list) list.push(index); else cells.set(key, [index]); });
    for (let a = 0; a < near.length; a++) {
      const first = near[a];
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const b of cells.get(cell(first.x + dx * 4, first.z + dz * 4)) ?? []) {
        if (b <= a) continue;
        const second = near[b], ox = second.x - first.x, oz = second.z - first.z, gap = Math.hypot(ox, oz), need = radii[a] + radii[b];
        if (gap >= need) continue;
        const nx = gap > 0.001 ? ox / gap : Math.sin(first.seed), nz = gap > 0.001 ? oz / gap : Math.cos(first.seed), push = Math.min(need - gap, 2.2 * delta);
        // The lighter animal gives way more than the heavier one.
        const wa = radii[b] / (radii[a] + radii[b]), wb = 1 - wa;
        const ax = first.x - nx * push * wa, az = first.z - nz * push * wa, bx = second.x + nx * push * wb, bz = second.z + nz * push * wb;
        if (this.field.walkable(ax, az)) { first.x = ax; first.z = az; }
        if (this.field.walkable(bx, bz)) { second.x = bx; second.z = bz; }
      }
    }
  }

  /** Moves a group's anchor to a new patch now and then: grass for grazers, water in the heat of the day, another tree's shade for the cats. */
  private driftGroup(group: Group, delta: number, viewer: THREE.Vector3): void {
    if (this.elapsed >= group.moveAt && this.elapsed > group.panicUntil && group.style !== 'croc' && group.style !== 'wader' && group.style !== 'digger') {
      const plan = group.plan, wantsWater = plan.where === 'water' || (group.style !== 'cat' && group.style !== 'pack' && group.style !== 'sentry' && group.style !== 'runner' && this.random() < 0.18 && this.field.holes.length);
      let next: { x: number; z: number };
      if (wantsWater) {
        const hole = plan.hole ?? Math.floor(this.random() * this.field.holes.length), s = this.field.shore(this.random, hole, 7 + this.random() * 4);
        next = this.field.walkable(s.x, s.z) ? s : this.openSpot(group); group.mode = 'water';
      } else if (plan.where === 'tree' && this.field.trees.length) {
        const trees = this.field.trees.filter(tree => tree.kind === 'acacia'), tree = trees[Math.floor(this.random() * trees.length)]; next = { x: tree.x + 2, z: tree.z + 2 }; group.mode = 'shade';
      } else if (group.plan.members.giraffe && this.field.trees.length) {
        // Giraffes go from one acacia to the next to browse its crown.
        const trees = this.field.trees.filter(tree => tree.kind === 'acacia'), tree = trees[Math.floor(this.random() * trees.length)]; next = { x: tree.x + 3.5, z: tree.z }; group.mode = 'range';
      } else { next = this.openSpot(group); group.mode = 'range'; }
      if (Math.hypot(next.x - viewer.x, next.z - viewer.z) > 22) { group.tx = next.x; group.tz = next.z; }
      group.moveAt = this.elapsed + (group.style === 'cat' || group.style === 'sentry' ? 70 + this.random() * 120 : 40 + this.random() * 70);
    }
    const gap = Math.hypot(group.tx - group.x, group.tz - group.z);
    if (gap > 1 && group.style !== 'croc' && group.style !== 'wader' && group.style !== 'sentry' && group.style !== 'digger') {
      const step = Math.min(gap, (group.style === 'heavy' ? 0.9 : group.style === 'troop' ? 0.8 : 1.1) * delta), angle = Math.atan2(group.tx - group.x, group.tz - group.z);
      const nx = group.x + Math.sin(angle) * step, nz = group.z + Math.cos(angle) * step;
      if (this.field.walkable(nx, nz)) { group.x = nx; group.z = nz; } else { group.tx = group.x; group.tz = group.z; }
    }
  }

  private alarm(c: Creature, run: boolean): void {
    const group = c.group;
    if (group.style === 'cat' || group.style === 'croc' || group.style === 'wader' || group.style === 'sentry') return;
    for (const other of group.members) {
      if (other === c || other.state === 'run' || other.state === 'charge' || other.state === 'roar') continue;
      if (run) { if (!isSavannaDanger(other.kind)) this.startRun(other, null); } else if (other.state !== 'alert') { other.state = 'alert'; other.timer = 0; }
    }
  }

  private startRun(c: Creature, viewer: THREE.Vector3 | null): void {
    if (c.kind === 'shoebill') { if (c.state !== 'fly' && this.elapsed >= c.calmUntil) this.flyAway(c, viewer); return; }
    if (c.kind === 'flamingo') { if (c.state !== 'fly' && this.elapsed >= c.calmUntil && c.group.members.every(m => m.state !== 'fly')) this.moveFlock(c.group, true); return; }
    c.state = 'run'; c.fleeUntil = this.elapsed + 9 + this.random() * 5; c.timer = 0; c.crouch = 0;
    const group = c.group;
    if (viewer) { c.heading = this.toward(c, c.x + (c.x - viewer.x), c.z + (c.z - viewer.z)); group.runHeading = c.heading; }
    group.panicUntil = this.elapsed + 12;
    if (c.tree) { c.wantElevation = 0; }
    this.alarm(c, true);
  }

  private beginCharge(c: Creature): void {
    c.state = 'charge'; c.charge = { time: 0 }; c.timer = 0;
  }

  // --- Behaviour ---------------------------------------------------------------------------------------------------------

  private step(c: Creature, delta: number, viewer: THREE.Vector3, distance: number, hooks?: SavannaHooks): void {
    c.timer -= delta;
    // A group looking at the walker does not look identically: member 0 looks straight, the next a little to one side, the next to the other, and so on (steady per animal).
    const toViewer = this.toward(c, viewer.x, viewer.z) + viewerFacingOffset(Math.max(0, c.group.members.indexOf(c)), c.seed), rule = animalRules[c.kind], style = c.group.style, group = c.group;
    c.elevation += (c.wantElevation - c.elevation) * Math.min(1, delta * 2.2);
    if (c.kind === 'baboon' || c.kind === 'vervet' || c.kind.endsWith('-infant')) this.groundUnsupported(c, delta);
    if (c.carrier) { this.rideAlong(c); return; }
    if ((c.kind === 'flamingo' || c.kind === 'shoebill') && c.hop) c.state = 'fly';
    if (c.kind === 'shoebill' && c.state === 'alert') { c.stalk += delta; if (c.stalk > 4 && this.elapsed >= c.calmUntil) { c.stalk = 0; this.flyAway(c, viewer); return; } } else if (c.kind === 'shoebill' && c.state !== 'fly') c.stalk = 0;
    if (c.kind === 'vervet' && c.state !== 'climb' && c.state !== 'leap') c.wantElevation = 0;
    if (c.state === 'charge') { this.stepCharge(c, delta, viewer, distance, hooks); return; }
    if (style === 'croc') { this.stepCroc(c, delta, viewer, distance, hooks); return; }
    switch (c.state) {
      case 'roar':
      case 'alert': {
        // A calmed hippo on the bank (its charge fell short) stops glaring at the walker and heads back to the water.
        if (c.state === 'alert' && style === 'wader' && c.kind.startsWith('hippo') && this.elapsed < c.calmUntil && !c.animal.warning && this.field.holeAt(c.x, c.z) !== (group.plan.hole ?? 0)) { c.state = 'walk'; c.timer = 40; return; }
        c.speed *= 0.8; this.face(c, toViewer, delta, 2.2); c.head += (-0.2 - c.head) * Math.min(1, delta * 4);
        if (!c.animal.warning && c.animal.mood !== 'fleeing' && distance > rule.alert) this.settleState(c, style === 'cat' && c.kind !== 'hyena' ? 'rest' : 'graze', 4 + this.random() * 6);
        else if (!c.animal.warning && c.animal.mood === 'idle' && c.state === 'roar') this.settleState(c, 'alert', 3);
        return;
      }
      case 'run': {
        // The whole herd gallops the same way; each swerves round obstacles on its own.
        const sway = Math.sin(this.elapsed * 0.5 + c.seed) * 0.3;
        const away = group.panicUntil > this.elapsed ? group.runHeading + sway : this.toward(c, c.x - (viewer.x - c.x), c.z - (viewer.z - c.z));
        this.steer(c, away, rule.speed * (c.spec.young ? 0.9 : 1), delta, 4);
        if (distance > rule.safe || this.elapsed > c.fleeUntil) { group.x = c.x - c.slot.x; group.z = c.z - c.slot.z; group.tx = group.x; group.tz = group.z; group.moveAt = this.elapsed + 25; this.settleState(c, 'alert', 5 + this.random() * 3); c.speed *= 0.5; }
        return;
      }
      default: break;
    }
    if (style === 'troop' && this.stepMonkey(c, delta, viewer, distance)) return;
    if (style === 'digger') { this.stepDigger(c, delta, viewer, distance, hooks); return; }
    if (style === 'cat') { this.stepCat(c, delta, viewer, distance); return; }
    if (style === 'sentry') { this.stepSentry(c, delta, viewer, distance); return; }
    if (style === 'wader') { this.stepWader(c, delta, viewer, distance); return; }
    // Herds, packs, troops, flocks: keep to the slot beside the group's anchor.
    const slotX = group.x + c.slot.x, slotZ = group.z + c.slot.z, off = Math.hypot(slotX - c.x, slotZ - c.z);
    const atWater = group.mode === 'water' && off < 8 && Math.hypot(group.x - group.tx, group.z - group.tz) < 2;
    if (c.state === 'walk') {
      this.steer(c, this.toward(c, slotX, slotZ), (style === 'troop' ? 1.3 : style === 'heavy' ? 1.2 : 1.4) + Math.min(2.4, off * 0.25), delta, 2.2);
      if (off < 1.6) this.settleState(c, atWater ? 'drink' : style === 'browser' ? 'browse' : 'graze', 5 + this.random() * 9);
    } else {
      if (c.state === 'graze' || c.state === 'browse') {
        // Grazers never stand rooted: they crop a few mouthfuls, take a step or two and crop on, drifting slowly across the grass.
        const elephant = c.kind === 'elephant' || c.kind === 'elephant-calf';
        const tree = c.state === 'browse' && (c.kind === 'giraffe' || elephant) ? this.nearestTree(c, elephant ? 14 : 16) : undefined;
        if (tree && elephant) {
          // An elephant walks up to the acacia, stops a trunk's length from it and pulls at the branches.
          const gap = Math.hypot(tree.x - c.x, tree.z - c.z) - tree.r;
          if (gap > 3.2) this.steer(c, this.toward(c, tree.x, tree.z), 0.7, delta, 1.2);
          else { this.face(c, this.toward(c, tree.x, tree.z), delta, 0.5); c.speed *= 0.7; }
        }
        else if (tree) { this.face(c, this.toward(c, tree.x, tree.z), delta, 0.7); c.speed *= 0.8; }
        else if (style === 'heavy') {
          // Heavy bodies stand still while they feed, then take a few real steps in a gentle arc: they never shuffle on the spot.
          const on = Math.sin(this.elapsed * 0.17 + c.seed * 2) > 0.1;
          if (on) this.steer(c, c.heading + Math.sin(this.elapsed * 0.11 + c.seed) * 0.35, 0.5, delta, 0.5);
          else { c.speed *= 0.85; c.x += Math.sin(c.heading) * c.speed * delta; c.z += Math.cos(c.heading) * c.speed * delta; }
        }
        else {
          const creep = (c.seed % 3 < 1.4 ? 0.5 : 0.3) * (Math.sin(this.elapsed * 0.35 + c.seed * 2) > -0.2 ? 1 : 0);
          this.steer(c, c.heading + Math.sin(this.elapsed * 0.23 + c.seed) * 0.5, creep, delta, 1.0);
        }
      } else { c.speed *= 0.85; c.x += Math.sin(c.heading) * c.speed * delta; c.z += Math.cos(c.heading) * c.speed * delta; }
      if (off > 7 || (c.timer <= 0 && off > 3.2)) { c.state = 'walk'; c.timer = 4; }
      else if (c.timer <= 0) {
        const roll = this.random();
        const elephant = c.kind === 'elephant' || c.kind === 'elephant-calf', browsing = style === 'browser' || (elephant && !!this.nearestTree(c, 14) && this.random() < 0.5);
        c.state = atWater ? (roll < 0.6 ? 'drink' : 'rest') : roll < 0.7 ? (browsing ? 'browse' : 'graze') : roll < 0.85 ? 'rest' : 'walk';
        c.timer = 5 + this.random() * 11; c.heading += (this.random() - 0.5) * (style === 'heavy' ? 0.4 : 1.6);
        if (elephant && c.state === 'browse') c.timer = 12 + this.random() * 14;
        if (c.state === 'walk') { c.timer = 3; c.slot = { x: c.slot.x + (this.random() - 0.5) * 3, z: c.slot.z + (this.random() - 0.5) * 3 }; }
      }
    }
    // Occasional calls: contact calls of a herd on the move, never louder than a quiet murmur.
    if (hooks && distance < 90 && this.elapsed > c.callAt + 14 + c.seed % 17 && (c.state === 'graze' || c.state === 'rest') && this.random() < delta * 0.05) { c.callAt = this.elapsed; hooks.sound(c.kind, 'call', distance, 0.45); }
    if (hooks && distance < 24) hooks.discover(c.animal);
  }

  /**
   * An aardvark wanders with its nose down, then goes to a termite mound, digs at its foot with the forelegs and licks the termites out of the opening with its
   * long tongue (the pose does the digging and the tongue; `c.stalk` is the feeding clock and `c.hole` the mound it works).
   */
  private stepDigger(c: Creature, delta: number, viewer: THREE.Vector3, distance: number, hooks?: SavannaHooks): void {
    const mounds = this.field.mounds, mound = mounds[c.hole];
    const near = (x: number, z: number) => !!mound && Math.hypot(x - mound.x, z - mound.z) < (mound.radius ?? 1.2) + 2.6;
    // Mounds are fenced for the walker, not for an anteater going to its dinner.
    const blocked = (x: number, z: number) => this.field.holeAt(x, z) >= 0 || (!this.field.walkable(x, z) && !near(x, z));
    const pickMound = () => {
      if (!mounds.length) return -1;
      let best = -1, bestScore = Infinity;
      for (let index = 0; index < mounds.length; index++) { const m = mounds[index], gap = Math.hypot(m.x - c.x, m.z - c.z); const score = gap + this.random() * 40 + (index === c.hole ? 60 : 0); if (score < bestScore) { bestScore = score; best = index; } }
      return best;
    };
    if (c.state === 'walk' && mound) {
      const radius = mound.radius ?? 1.2, away = Math.atan2(c.x - mound.x, c.z - mound.z), stand = radius * 0.8 + 0.85;
      const gx = mound.x + Math.sin(away) * stand, gz = mound.z + Math.cos(away) * stand;
      this.steer(c, this.toward(c, gx, gz), 1.15, delta, 2.2, blocked);
      if (Math.hypot(gx - c.x, gz - c.z) < 0.45) { c.state = 'feed'; c.stalk = 0; c.timer = 22 + this.random() * 16; c.speed = 0; }
      else if (c.timer <= 0) this.settleState(c, 'graze', 6);
    } else if (c.state === 'feed') {
      c.speed *= 0.6;
      if (mound) this.face(c, this.toward(c, mound.x, mound.z), delta, 1.2);
      c.stalk += delta;
      if (c.timer <= 0) { if (this.random() < 0.35) { c.hole = pickMound(); c.state = c.hole >= 0 ? 'walk' : 'graze'; c.timer = 40; } else this.settleState(c, 'graze', 10 + this.random() * 12); }
    } else {
      // Sniffing about: a slow zigzag with the nose to the ground, until it fancies a mound.
      c.speed *= 0.92;
      if (c.timer <= 0) {
        const next = pickMound();
        if (next >= 0 && this.random() < 0.8) { c.hole = next; c.state = 'walk'; c.timer = 60; }
        else { c.timer = 8 + this.random() * 8; c.heading += (this.random() - 0.5) * 1.6; c.state = 'graze'; }
      } else if (c.state === 'graze') { this.steer(c, c.heading + Math.sin(this.elapsed * 0.7 + c.seed) * 0.5, 0.55, delta, 1.5); }
    }
    if (hooks && distance < 24) hooks.discover(c.animal);
    void viewer;
  }

  private stepCat(c: Creature, delta: number, viewer: THREE.Vector3, distance: number): void {
    const group = c.group, rule = animalRules[c.kind];
    // A leopard stays on its limb; lions lie in the shade of the group's tree; a hyena clan potters about.
    if (c.state === 'perch') { c.speed *= 0.8; if (c.timer <= 0) { c.timer = 8 + this.random() * 10; c.headYaw = (this.random() - 0.5) * 1.4; } return; }
    const slotX = group.x + c.slot.x, slotZ = group.z + c.slot.z, off = Math.hypot(slotX - c.x, slotZ - c.z);
    const active = c.kind === 'hyena' || c.kind === 'lion-cub';
    if (c.state === 'walk') {
      this.steer(c, this.toward(c, slotX, slotZ), 1.5 + Math.min(1.8, off * 0.2), delta, 2.2);
      if (off < 1.6) this.settleState(c, active ? 'graze' : 'rest', 8 + this.random() * 16);
    } else {
      c.speed *= 0.8;
      if (off > 6 || (c.timer <= 0 && off > 3.5)) { c.state = 'walk'; c.timer = 4; }
      else if (c.timer <= 0) { c.state = active && this.random() < 0.5 ? 'walk' : c.state === 'rest' && !active ? 'graze' : 'rest'; c.timer = 10 + this.random() * 22; c.heading += (this.random() - 0.5) * 1.8; if (c.state === 'walk') { c.timer = 3; c.slot = { x: (this.random() - 0.5) * 8, z: (this.random() - 0.5) * 8 }; } }
    }
    c.crouch += ((c.state === 'rest' ? 1 : 0) - c.crouch) * Math.min(1, delta * 0.9);
    void rule; void distance; void viewer;
  }

  private stepSentry(c: Creature, delta: number, viewer: THREE.Vector3, distance: number): void {
    // A cheetah sits on a termite mound and watches; it keeps its eyes on the walker and slips away at a trot if they come close.
    c.speed *= 0.8; c.headYaw += (THREE.MathUtils.clamp(angleDifference(this.toward(c, viewer.x, viewer.z) + viewerFacingOffset(Math.max(0, c.group.members.indexOf(c)), c.seed), c.heading), -1.2, 1.2) * (distance < 70 ? 1 : 0) - c.headYaw) * Math.min(1, delta * 2);
    c.crouch += ((c.state === 'watch' ? 0.35 : 0) - c.crouch) * Math.min(1, delta * 0.8);
    if (c.timer <= 0) { c.timer = 6 + this.random() * 10; c.heading += (this.random() - 0.5) * 0.9; }
  }

  private stepWader(c: Creature, delta: number, viewer: THREE.Vector3, distance: number): void {
    if (c.kind === 'flamingo') { this.stepFlamingo(c, delta, viewer, distance); return; }
    if (c.kind === 'shoebill') { this.stepShoebill(c, delta, viewer, distance); return; }
    const group = c.group, hole = group.plan.hole ?? 0, rule = animalRules[c.kind];
    const shallow = (x: number, z: number) => this.field.holeAt(x, z) === hole && this.depthOk(x, z, hole);
    // A hippo that charged out of the lake and lost the walker turns round slowly and plods back to the water and its calf; it never stands about on the bank.
    const onBank = !shallow(c.x, c.z);
    if (onBank && c.state !== 'walk' && c.state !== 'alert' && c.state !== 'roar') { c.state = 'walk'; c.timer = 40; }
    if (onBank && c.state === 'alert' && !c.animal.warning && c.animal.mood !== 'fleeing') { c.state = 'walk'; c.timer = 40; }
    if (c.state === 'walk') {
      this.steer(c, this.toward(c, group.x + c.slot.x, group.z + c.slot.z), onBank ? 1.6 : 0.9, delta, 2, (x, z) => !shallow(x, z));
      if (!onBank && (Math.hypot(group.x + c.slot.x - c.x, group.z + c.slot.z - c.z) < 1.8 || c.timer <= 0)) this.settleState(c, 'feed', 6 + this.random() * 10);
      else if (onBank && c.timer <= 0) c.timer = 40;
    } else {
      c.speed *= 0.8;
      if (c.timer <= 0) {
        // Drift a few metres through the shallows to a new feeding spot.
        const spot = this.field.shore(this.random, hole, c.kind.startsWith('hippo') ? -1.2 - this.random() * 2.2 : -0.1 - this.random() * 0.3); group.x = spot.x - c.slot.x * 0.2; group.z = spot.z - c.slot.z * 0.2; c.state = 'walk'; c.timer = 9;
      }
    }
    void viewer; void distance; void rule;
  }
  /**
   * A flamingo flock moves as one: the leader decides when the flock wades or flies to another part of the lake; between moves each bird feeds (head upside
   * down, sweeping, stamping), stands on one leg or two, or sleeps with its neck folded back. Standing birds turn to face the walker or stand side-on to them.
   */
  private stepFlamingo(c: Creature, delta: number, viewer: THREE.Vector3, distance: number): void {
    const group = c.group, hole = group.plan.hole ?? 0, shallow = (x: number, z: number) => this.field.holeAt(x, z) === hole && this.depthOk(x, z, hole);
    if (this.stepWaderFlight(c, delta)) return;
    if (c === group.members[0] && this.elapsed >= group.moveAt && this.elapsed > group.panicUntil && group.members.every(m => m.state !== 'fly')) this.moveFlock(group, this.random() < 0.4);
    const toViewer = this.toward(c, viewer.x, viewer.z), side = Math.sin(c.seed * 7.3) * 1.6;
    if (c.state === 'walk') {
      this.steer(c, this.toward(c, group.x + c.slot.x, group.z + c.slot.z), 0.9, delta, 2, (x, z) => !shallow(x, z));
      if (Math.hypot(group.x + c.slot.x - c.x, group.z + c.slot.z - c.z) < 1.5 || c.timer <= 0) this.settleState(c, 'watch', 4 + this.random() * 8);
      return;
    }
    // Wake up if the walker comes close; otherwise follow the day's rhythm.
    if (c.state === 'rest' && distance < 14) { this.settleState(c, 'watch', 4); return; }
    if (distance < 150 && c.state !== 'rest') this.face(c, toViewer + side, delta, 0.6);
    if (c.state === 'feed' || c.state === 'graze') {
      // Wading along slowly with the beak in the mud.
      const creep = Math.sin(this.elapsed * 0.31 + c.seed) > -0.3 ? 0.28 : 0;
      this.steer(c, c.heading, creep, delta, 0.8, (x, z) => !shallow(x, z));
    } else c.speed *= 0.8;
    if (c.timer <= 0) {
      const roll = this.random(), others = group.members.filter(m => m !== c && m.state === 'rest').length;
      if (roll < 0.45) this.settleState(c, 'feed', 10 + this.random() * 25);
      else if (roll < 0.75 || others > group.members.length * 0.4) this.settleState(c, 'watch', 6 + this.random() * 14);
      else this.settleState(c, 'rest', 25 + this.random() * 45);
    }
  }

  /** A wader's flight: a run along the water to get airborne, the climb, the glide and the landing. Returns true while it is in the air (or running up). */
  private stepWaderFlight(c: Creature, delta: number): boolean {
    if (c.state !== 'fly' || !c.hop) return false;
    const h = c.hop; h.t += delta;
    if (h.t < 0) {
      // The run-up: a shoebill takes a few quick steps toward its landing before it leaves the ground; a flamingo just starts to beat its wings.
      c.heading = Math.atan2(h.tx - h.fx, h.tz - h.fz);
      if (c.kind === 'shoebill') { c.speed = 2.4; c.x += Math.sin(c.heading) * c.speed * delta; c.z += Math.cos(c.heading) * c.speed * delta; h.fx = c.x; h.fz = c.z; } else c.speed = 0;
      return true;
    }
    const u = Math.min(1, h.t / h.dur), eased = u * u * (3 - 2 * u), peak = Math.min(5, 1.2 + h.dur * 0.6);
    c.x = h.fx + (h.tx - h.fx) * eased; c.z = h.fz + (h.tz - h.fz) * eased; c.elevation = c.wantElevation = Math.sin(Math.PI * Math.min(1, u * 1.05)) ** 0.7 * peak;
    c.heading = Math.atan2(h.tx - h.fx, h.tz - h.fz); c.speed = 1;
    if (u >= 1) { c.hop = undefined; c.elevation = c.wantElevation = 0; c.speed = 0; c.calmUntil = this.elapsed + 25; this.settleState(c, 'watch', 3 + this.random() * 6); }
    return true;
  }

  /**
   * A shoebill: it stands motionless for minutes at a time, takes slow deliberate steps through the shallows, clatters its bill, preens, and now and then
   * lunges head and bill down at a fish. Near the walker it watches, then flies a short heavy flight to the far side of the lake (`flyAway`).
   */
  private stepShoebill(c: Creature, delta: number, viewer: THREE.Vector3, distance: number): void {
    const group = c.group, hole = group.plan.hole ?? 0, shallow = (x: number, z: number) => this.field.holeAt(x, z) === hole && this.depthOk(x, z, hole);
    if (this.stepWaderFlight(c, delta)) return;
    const toViewer = this.toward(c, viewer.x, viewer.z);
    if (c.state === 'walk') {
      // Deliberate steps: a very slow walk toward a new fishing spot, stopping to look at the water.
      this.steer(c, this.toward(c, c.slot.x, c.slot.z), 0.35, delta, 1.2, (x, z) => !shallow(x, z));
      if (Math.hypot(c.slot.x - c.x, c.slot.z - c.z) < 1.2 || c.timer <= 0) this.settleState(c, 'feed', 20 + this.random() * 30);
      return;
    }
    c.speed *= 0.8;
    if (distance < 140 && c.state !== 'rest') this.face(c, toViewer + Math.sin(c.seed * 5.1) * 1.3, delta, 0.25);
    if (c.timer > 0) return;
    const roll = this.random();
    if (roll < 0.35) this.settleState(c, 'watch', 40 + this.random() * 80);
    else if (roll < 0.65) this.settleState(c, 'feed', 25 + this.random() * 40);
    else if (roll < 0.8) this.settleState(c, 'rest', 10 + this.random() * 12);
    else {
      for (let attempt = 0; attempt < 20; attempt++) {
        const s = this.field.shore(this.random, hole, -0.2 - this.random() * 1.2);
        if (shallow(s.x, s.z) && Math.hypot(s.x - c.x, s.z - c.z) < 14 && Math.hypot(s.x - c.x, s.z - c.z) > 3) { c.slot = { x: s.x, z: s.z }; this.settleState(c, 'walk', 40); return; }
      }
      this.settleState(c, 'watch', 30);
    }
  }

  /** Sends a shoebill to the far side of its lake: the shallow spot, at least 15 m from here, farthest from the walker. */
  private flyAway(c: Creature, viewer: THREE.Vector3 | null): void {
    const hole = c.group.plan.hole ?? 0;
    let best: { x: number; z: number } | undefined, bestGap = -1;
    for (let attempt = 0; attempt < 50; attempt++) {
      const s = this.field.shore(this.random, hole, -0.3 - this.random() * 1.5);
      if (this.field.holeAt(s.x, s.z) !== hole || !this.depthOk(s.x, s.z, hole) || Math.hypot(s.x - c.x, s.z - c.z) < 15) continue;
      const gap = viewer ? Math.hypot(s.x - viewer.x, s.z - viewer.z) : Math.hypot(s.x - c.x, s.z - c.z);
      if (gap > bestGap) { bestGap = gap; best = s; }
    }
    if (!best) return;
    const near = viewer ? Math.hypot(viewer.x - c.x, viewer.z - c.z) < 9 : false, gap = Math.hypot(best.x - c.x, best.z - c.z);
    c.state = 'fly'; c.timer = 0; c.hop = { t: near ? -1.0 : -0.4, dur: Math.max(3.5, gap / 5), fx: c.x, fz: c.z, tx: best.x, tz: best.z, from: 0 };
    c.heading = Math.atan2(best.x - c.x, best.z - c.z); c.animal.warning = undefined; c.animal.mood = 'idle';
  }

  /** Sends a flock to another part of its lake: on foot through the shallows, or all together on the wing. */
  moveFlock(group: Group, fly: boolean): void {
    const hole = group.plan.hole ?? 0, shallow = (x: number, z: number) => this.field.holeAt(x, z) === hole && this.depthOk(x, z, hole);
    let target: { x: number; z: number } | undefined;
    for (let attempt = 0; attempt < 40 && !target; attempt++) {
      const s = this.field.shore(this.random, hole, -(0.6 + this.random() * 3));
      if (shallow(s.x, s.z) && Math.hypot(s.x - group.x, s.z - group.z) > 14) target = s;
    }
    group.moveAt = this.elapsed + 60 + this.random() * 90;
    if (!target) return;
    group.x = target.x; group.z = target.z; group.tx = target.x; group.tz = target.z;
    group.members.forEach((m, index) => {
      if (m.scene) return;
      let dest = { x: target!.x + m.slot.x * 0.6, z: target!.z + m.slot.z * 0.6 };
      for (let attempt = 0; attempt < 10 && !shallow(dest.x, dest.z); attempt++) dest = { x: target!.x + (this.random() - 0.5) * 8, z: target!.z + (this.random() - 0.5) * 8 };
      if (fly && shallow(dest.x, dest.z)) {
        const gap = Math.hypot(dest.x - m.x, dest.z - m.z);
        m.state = 'fly'; m.timer = 0; m.hop = { t: -index * 0.12 - this.random() * 0.4, dur: Math.max(3, gap / 7), fx: m.x, fz: m.z, tx: dest.x, tz: dest.z, from: 0 }; m.partner = undefined;
        m.heading = Math.atan2(dest.x - m.x, dest.z - m.z);
      } else { m.state = 'walk'; m.timer = 40; }
    });
  }

  private depthOk(x: number, z: number, hole: number): boolean { const surface = this.field.waterSurface(hole); return surface - this.field.ground(x, z) < 0.7; }

  private stepCharge(c: Creature, delta: number, viewer: THREE.Vector3, distance: number, hooks?: SavannaHooks): void {
    const charge = c.charge ??= { time: 0 }, rule = animalRules[c.kind];
    charge.time += delta; c.animal.mood = 'roaring';
    const toViewer = this.toward(c, viewer.x, viewer.z);
    this.face(c, toViewer, delta, 6);
    if (!charge.leap && (distance > 22 || charge.time > 6)) { c.calmUntil = this.elapsed + 25; this.settleState(c, 'alert', 5); c.speed *= 0.5; return; }
    if (charge.leap) {
      charge.leap.t += delta; c.speed = 0;
      if (charge.leap.t > 0.45) { hooks?.caught(c.kind); charge.leap = undefined; this.settleState(c, 'alert', 6); }
      return;
    }
    const top = Math.min(rule.speed, c.kind === 'elephant' ? 7 : rule.speed);
    c.speed += (top * Math.min(1, 0.35 + charge.time / 2.5) - c.speed) * Math.min(1, delta * 3);
    c.x += Math.sin(c.heading) * c.speed * delta; c.z += Math.cos(c.heading) * c.speed * delta;
    if (distance < (c.kind === 'elephant' || c.kind === 'rhino' || c.kind === 'hippo' || c.kind === 'buffalo' ? 3.2 : 3.0)) { charge.leap = { t: 0, fromX: c.x, fromZ: c.z }; hooks?.sound(c.kind, 'roar', distance, 1); }
  }

  private stepCroc(c: Creature, delta: number, viewer: THREE.Vector3, distance: number, hooks?: SavannaHooks): void {
    const group = c.group, hole = group.plan.hole ?? 0, rule = animalRules[c.kind];
    const wet = this.field.holeAt(c.x, c.z) === hole;
    // How close the walker is to the water's edge decides everything: crocodiles pay no attention to anyone far from the shore.
    const walkerWet = this.field.holeAt(viewer.x, viewer.z) >= 0;
    const lurk = c.state === 'lurk' || c.state === 'swim';
    if (c.state === 'lunge') {
      const charge = c.charge ??= { time: 0 }; charge.time += delta; c.speed = 0;
      this.face(c, this.toward(c, viewer.x, viewer.z), delta, 5);
      c.jaw = Math.min(1, charge.time * 5);
      if (charge.time > 0.7) { if (distance < rule.flee + 1.5 && (walkerWet || distance < 6)) hooks?.caught(c.kind); c.calmUntil = this.elapsed + 30; this.settleState(c, wet ? 'swim' : 'bask', 8); }
      return;
    }
    if (c.animal.warning?.complete && this.elapsed >= c.calmUntil) {
      if (distance < rule.flee + 4) { c.state = 'lunge'; c.charge = { time: 0 }; hooks?.sound(c.kind, 'roar', distance, 1); return; }
      c.calmUntil = this.elapsed + 20; this.settleState(c, wet ? 'swim' : 'bask', 6); return;
    }
    if (c.animal.warning) { const want = this.toward(c, viewer.x, viewer.z); this.face(c, want, delta, 1.5); c.speed = Math.abs(angleDifference(want, c.heading)) > 0.4 ? Math.max(c.speed * 0.9, 0.3) : c.speed * 0.7; c.x += Math.sin(c.heading) * c.speed * delta * (c.state === 'bask' ? 0 : 1); c.z += Math.cos(c.heading) * c.speed * delta * (c.state === 'bask' ? 0 : 1); c.jaw = Math.min(1, c.jaw + delta * 3); return; }
    // An alerted crocodile that is not provoked further slides off the bank into the water.
    if (c.state === 'bask') {
      c.speed *= 0.8; c.jaw += ((c.seed % 7 < 4 ? 1 : 0.3) - c.jaw) * Math.min(1, delta * 0.8);
      if (distance < rule.alert * 0.7 && this.elapsed > c.calmUntil) { c.state = 'swim'; c.timer = 18 + this.random() * 12; }
      else if (c.timer <= 0) { c.timer = 20 + this.random() * 30; c.state = wet ? 'swim' : 'bask'; }
      return;
    }
    if (lurk || c.state === 'graze' || c.state === 'walk') {
      // Swimming: cruise slowly over the water, floating low; sometimes come out to bask again.
      c.jaw += (0 - c.jaw) * Math.min(1, delta * 2);
      const target = this.toward(c, group.x + c.slot.x, group.z + c.slot.z), inWater = (x: number, z: number) => this.field.holeAt(x, z) !== hole;
      if (c.timer <= 0) {
        const s = this.field.shore(this.random, hole, this.random() < 0.4 ? 0.9 : -1.5 - this.random() * 4); c.slot = { x: s.x - group.x, z: s.z - group.z }; c.timer = 12 + this.random() * 20;
        if (this.random() < 0.3) { c.state = 'walk'; c.slot = { x: s.x - group.x, z: s.z - group.z }; }
      }
      // A crocodile that lost the walker on land (still in 'swim') crawls back to the water: `inWater` blocks every land step, so without this it would stand there paddling.
      const onLand = !wet;
      if (onLand && c.state !== 'walk' && this.field.holeAt(group.x + c.slot.x, group.z + c.slot.z) !== hole) {
        const s = this.field.shore(this.random, hole, -1.5 - this.random() * 4); c.slot = { x: s.x - group.x, z: s.z - group.z };
      }
      this.steer(c, this.toward(c, group.x + c.slot.x, group.z + c.slot.z), c.state === 'walk' || onLand ? 0.8 : 0.5, delta, 1.2, c.state === 'walk' || onLand ? () => false : inWater);
      if (c.state === 'walk' && Math.hypot(group.x + c.slot.x - c.x, group.z + c.slot.z - c.z) < 1.5) this.settleState(c, 'bask', 25 + this.random() * 30);
    }
  }

  // --- Pose --------------------------------------------------------------------------------------------------------

  private pose(c: Creature, delta: number): void {
    // The body turns at a finite rate (the big and heavy slower), the head leads it, and the feet step to follow.
    const wanted = angleDifference(c.heading, c.shown ?? c.heading), rate = c.state === 'run' || c.state === 'charge' || c.state === 'leap' ? 5 : maxTurnRate(bodyLength(c), c.speed);
    const top = delta > 0 ? rate * delta : Math.PI, shown = (c.shown ?? c.heading) + THREE.MathUtils.clamp(wanted, -top, top);
    c.turnLead = THREE.MathUtils.clamp(angleDifference(c.heading, shown), -0.9, 0.9); c.shown = shown;
    const turned = angleDifference(shown, c.lastHeading); c.lastHeading = shown;
    c.yawRate += ((delta > 0 ? turned / delta : 0) - c.yawRate) * Math.min(1, delta * 8);
    const t = this.elapsed + c.seed, blend = Math.min(1, delta * 7);
    const hole = this.field.holeAt(c.x, c.z), wet = hole >= 0;
    const waterY = wet ? this.field.waterSurface(hole) : undefined;
    let ground = this.field.ground(c.x, c.z);
    // Wading animals stand on the bed; crocodiles float on the surface.
    if (c.group.style === 'croc') {
      // In the water a crocodile floats with its back at the waterline: the body hangs about 0.7 eye-heights below the surface (only the eyes, nostrils and back show),
      // even where the bed is higher; on the bank it lies on the ground. `sink` eases between the two so crossing the margin is smooth.
      const eye = c.rig.type === 'croc' ? c.rig.rig.eyeHeight : 0.3, level = this.field.waterSurface(c.group.plan.hole ?? 0) - 0.7 * eye;
      c.sink += ((wet ? 1 : 0) - c.sink) * Math.min(1, delta * 2.5);
      ground = ground + (level - ground) * c.sink;
    }
    // A hippo in deep water floats instead of standing on the bed: the back rides just awash, so the nostrils, eyes and ears stay in the air for breathing.
    // The mouth may open only above the surface: a yawn or roar first lifts the front of the body clear (`sink` is the lift here), then the jaw drops.
    const hippoH = c.kind === 'hippo' ? 1.45 : c.kind === 'hippo-calf' ? 0.72 : 0, floating = hippoH > 0 && wet && c.rig.type === 'quad';
    const bed = ground; if (floating) ground = Math.max(ground, waterY! - hippoH * (0.8 - 0.42 * c.sink));
    c.y = ground;
    poseCreature(c, this.rigContext(), t, blend, delta, this.elapsed, c.group.style === 'croc' ? waterY : undefined);
    if (floating && c.rig.type === 'quad') {
      const rig = c.rig.rig, gape = rig.jaw.rotation.x, submerged = waterY! - bed > hippoH * 0.45;
      c.sink += ((gape > 0.12 && submerged ? 1 : 0) - c.sink) * Math.min(1, delta * 2.2);
      const allowed = THREE.MathUtils.smoothstep(c.sink, 0.7, 0.95);
      if (submerged) { rig.jaw.rotation.x = gape * allowed; if (!c.scene) { rig.neck.rotation.x = Math.min(rig.neck.rotation.x, 0.08); rig.head.rotation.x = Math.min(rig.head.rotation.x, 0.05); } }
      const mouth = rig.head.userData.mouth as THREE.Object3D[] | undefined; if (mouth) for (const part of mouth) part.visible = rig.jaw.rotation.x > 0.08;
    } else if (hippoH > 0) c.sink += (0 - c.sink) * Math.min(1, delta * 2.5);
    const root = c.animal.mesh;
    root.position.set(c.x, c.y + c.elevation, c.z); root.rotation.y = c.shown ?? c.heading;
    const facing = c.shown ?? c.heading, reach = Math.max(0.5, c.spec.length * 0.5), ahead = this.field.ground(c.x + Math.sin(facing) * reach, c.z + Math.cos(facing) * reach), behind = this.field.ground(c.x - Math.sin(facing) * reach, c.z - Math.cos(facing) * reach);
    const climbing = c.state === 'climb' && c.elevation > 0.15;
    c.pitch = (c.pitch ?? 0) + ((climbing ? -1.3 : c.state === 'fly' ? -0.12 : 0) - (c.pitch ?? 0)) * Math.min(1, delta * 5);
    // The slope never tips a body far: bank and lake-bed gradients are steep, and a bird or a hippo must not lean over.
    const slopeLimit = c.rig.type === 'bird' ? 0.12 : 0.4;
    root.rotation.x = Math.abs(c.pitch) > 0.02 ? c.pitch : c.elevation > 0.2 ? 0 : THREE.MathUtils.clamp(-Math.atan2(ahead - behind, reach * 2) * 0.8, -slopeLimit, slopeLimit);
    root.rotation.z = 0;
    root.userData.mood = c.animal.mood; c.animal.home.set(c.x, c.y, c.z);
  }
  private rigContext() { return { gaits: gaitSpeeds }; }
}
