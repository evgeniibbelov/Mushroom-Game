import * as THREE from 'three';
import type { AnimalInstance } from './wildlife';
import { animalRules } from './wildlife';
import { isSavannaDanger } from './savanna-kinds';
import type { SavannaKind } from './savanna-kinds';
import type { Rig } from './savanna-pose';
import { poseCreature } from './savanna-pose';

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
  mounds: { x: number; z: number; height: number }[];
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

export type Style = 'grazer' | 'browser' | 'heavy' | 'cat' | 'pack' | 'troop' | 'runner' | 'flock' | 'wader' | 'croc' | 'sentry';
export type State = 'graze' | 'browse' | 'walk' | 'alert' | 'run' | 'drink' | 'rest' | 'charge' | 'roar' | 'swim' | 'bask' | 'lurk' | 'lunge' | 'perch' | 'watch' | 'feed';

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
  { style: 'heavy', members: { hippo: 3 }, where: 'water', hole: 1 },
  { style: 'cat', members: { lion: 1, lioness: 3, 'lion-cub': 2 }, where: 'tree' },
  { style: 'pack', members: { hyena: 4 } },
  { style: 'cat', members: { leopard: 1 }, where: 'tree' },
  { style: 'sentry', members: { cheetah: 2 }, where: 'mound' },
  { style: 'pack', members: { jackal: 2 } },
  { style: 'troop', members: { baboon: 9 } },
  { style: 'troop', members: { vervet: 6 }, where: 'tree' },
  { style: 'runner', members: { ostrich: 1, 'ostrich-hen': 3, 'ostrich-chick': 4 } },
  { style: 'runner', members: { 'secretary-bird': 2 } },
  { style: 'flock', members: { 'guinea-fowl': 8 } },
  { style: 'wader', members: { flamingo: 12 }, where: 'shore', hole: 0 },
  { style: 'wader', members: { shoebill: 1 }, where: 'shore', hole: 1 },
  { style: 'flock', members: { vulture: 4 } },
  { style: 'croc', members: { crocodile: 3, 'crocodile-small': 2 }, where: 'shore', hole: 0 },
  { style: 'croc', members: { crocodile: 2 }, where: 'shore', hole: 1 },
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
}
export interface Size { length: number; adult: boolean; young: boolean }

const TAU = Math.PI * 2;
const angleDifference = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const smooth = (value: number, from: number, to: number) => { const t = Math.min(1, Math.max(0, (value - from) / (to - from))); return t * t * (3 - 2 * t); };
const youngKinds = new Set<string>(['giraffe-calf', 'zebra-foal', 'warthog-piglet', 'elephant-calf', 'lion-cub', 'ostrich-chick', 'crocodile-small']);
/** Walk, trot and gallop speeds (m/s) beyond which the pose changes gait. */
export const gaitSpeeds: Record<Style, [number, number]> = { grazer: [1.8, 5], browser: [1.8, 5], heavy: [1.6, 4.5], cat: [1.6, 5], pack: [1.6, 4.5], troop: [1.6, 4.5], runner: [2, 6], flock: [2, 5], wader: [1.5, 99], croc: [1, 99], sentry: [1.6, 5] };

export class SavannaLife {
  readonly creatures: Creature[] = [];
  readonly groups: Group[] = [];
  private readonly field: SavannaField;
  private readonly random: () => number;
  private readonly group = new THREE.Group();
  private elapsed = 0;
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
    this.reset();
  }

  get animals(): AnimalInstance[] { return this.creatures.map(creature => creature.animal); }

  /** Puts every group on a fresh patch of ground: grazers on the open grass, the shade-lovers under their tree, the water-lovers at their hole. */
  reset(): void {
    this.elapsed = 0;
    for (const group of this.groups) {
      const at = this.homeFor(group);
      Object.assign(group, { x: at.x, z: at.z, tx: at.x, tz: at.z, moveAt: 5 + this.random() * 40, panicUntil: 0, mode: group.plan.where === 'water' || group.style === 'wader' || group.style === 'croc' ? 'water' : group.plan.where === 'tree' ? 'shade' : 'range' });
      for (const c of group.members) this.settle(c, at);
    }
  }

  private homeFor(group: Group): { x: number; z: number; face?: number; tree?: Creature['tree']; mound?: SavannaField['mounds'][number] } {
    const plan = group.plan;
    if ((plan.where === 'water' || plan.where === 'shore') && plan.hole !== undefined) {
      for (let attempt = 0; attempt < 60; attempt++) { const s = this.field.shore(this.random, plan.hole, group.style === 'wader' || group.style === 'croc' ? 1.5 : 7); if (group.style === 'wader' || this.field.walkable(s.x, s.z)) return s; }
    }
    if (plan.where === 'tree' && this.field.trees.length) {
      const trees = this.field.trees.filter(tree => tree.kind === 'acacia'), tree = trees[Math.floor(this.random() * trees.length)] ?? this.field.trees[0];
      return { x: tree.x, z: tree.z, tree };
    }
    if (plan.where === 'mound' && this.field.mounds.length) { const mound = this.field.mounds[Math.floor(this.random() * this.field.mounds.length)]; return { x: mound.x, z: mound.z, mound }; }
    return this.field.spot(this.random);
  }

  private settle(c: Creature, at: { x: number; z: number; face?: number; tree?: Creature['tree']; mound?: SavannaField['mounds'][number] }): void {
    const group = c.group, style = group.style;
    let x = at.x + c.slot.x, z = at.z + c.slot.z;
    if (style === 'wader' || style === 'croc') {
      // These stay on the water or its bank, wherever the group's anchor is.
      const spot = this.field.shore(this.random, group.plan.hole ?? 0, style === 'croc' ? (this.random() < 0.55 ? 1.0 : -0.35 - this.random() * 0.4) : -0.15 - this.random() * 0.25);
      x = spot.x; z = spot.z;
    } else if (!this.field.walkable(x, z)) { x = at.x; z = at.z; }
    Object.assign(c, { x, z, speed: 0, state: style === 'cat' || style === 'sentry' ? 'rest' : 'graze', timer: 2 + this.random() * 8, heading: this.random() * TAU, head: 0, headYaw: 0, crouch: 0, elevation: 0, wantElevation: 0, jaw: 0, charge: undefined, fleeUntil: 0, calmUntil: 0, sink: 0, tree: undefined, stalk: 0 });
    if (at.tree && (c.kind === 'leopard' || c.kind === 'vervet')) { c.tree = at.tree; const crown = at.tree.height * 0.62; c.wantElevation = crown; c.elevation = crown; c.x = at.x + (c.kind === 'vervet' ? c.slot.x * 0.5 : 0.4); c.z = at.z + (c.kind === 'vervet' ? c.slot.z * 0.5 : 0); c.state = c.kind === 'leopard' ? 'perch' : 'graze'; }
    if (at.mound && c.kind === 'cheetah') { c.x = at.mound.x + c.slot.x * 0.15; c.z = at.mound.z + c.slot.z * 0.15; c.elevation = c.wantElevation = at.mound.height * 0.82; c.state = 'watch'; }
    c.animal.mood = 'idle'; c.animal.warning = undefined; c.animal.charge = undefined; delete c.animal.mesh.userData.discovered; c.animal.mesh.visible = true;
    c.y = this.field.ground(c.x, c.z); c.lastHeading = c.heading;
    c.animal.home.set(c.x, c.y, c.z);
  }

  // --- Movement ------------------------------------------------------------------------------------------------------

  /** Turns toward `desired` and steps if the ground ahead is open, sidestepping obstacles. Returns whether it moved. */
  private steer(c: Creature, desired: number, speed: number, delta: number, turnRate = 3, blocked = (x: number, z: number) => !this.field.walkable(x, z)): boolean {
    let chosen: number | null = null;
    for (const offset of [0, 0.4, -0.4, 0.8, -0.8, 1.4, -1.4, 2.2, -2.2]) {
      const heading = desired + offset, reach = Math.max(1.2, speed * 0.4 + c.spec.length);
      if (!blocked(c.x + Math.sin(heading) * reach, c.z + Math.cos(heading) * reach)) { chosen = heading; break; }
    }
    if (chosen === null) { c.speed *= 0.8; return false; }
    const diff = angleDifference(chosen, c.heading);
    c.heading += Math.sign(diff) * Math.min(Math.abs(diff), delta * turnRate * (1 + speed * 0.12));
    const slow = Math.max(0.25, Math.cos(Math.min(Math.abs(diff), 1.3)));
    c.speed += (speed * slow - c.speed) * Math.min(1, delta * 3);
    c.x += Math.sin(c.heading) * c.speed * delta; c.z += Math.cos(c.heading) * c.speed * delta;
    return true;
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
      if (!near && c.state !== 'run' && c.state !== 'charge') { animal.home.set(c.x, c.y, c.z); continue; }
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
    for (const c of this.creatures) if (c.animal.mesh.visible) this.pose(c, delta);
  }

  /** Moves a group's anchor to a new patch now and then: grass for grazers, water in the heat of the day, another tree's shade for the cats. */
  private driftGroup(group: Group, delta: number, viewer: THREE.Vector3): void {
    if (this.elapsed >= group.moveAt && this.elapsed > group.panicUntil && group.style !== 'croc' && group.style !== 'wader') {
      const plan = group.plan, wantsWater = plan.where === 'water' || (group.style !== 'cat' && group.style !== 'pack' && group.style !== 'sentry' && group.style !== 'runner' && this.random() < 0.18 && this.field.holes.length);
      let next: { x: number; z: number };
      if (wantsWater) {
        const hole = plan.hole ?? Math.floor(this.random() * this.field.holes.length), s = this.field.shore(this.random, hole, 7 + this.random() * 4);
        next = this.field.walkable(s.x, s.z) ? s : this.field.spot(this.random); group.mode = 'water';
      } else if (plan.where === 'tree' && this.field.trees.length) {
        const trees = this.field.trees.filter(tree => tree.kind === 'acacia'), tree = trees[Math.floor(this.random() * trees.length)]; next = { x: tree.x + 2, z: tree.z + 2 }; group.mode = 'shade';
      } else { next = this.field.spot(this.random); group.mode = 'range'; }
      if (Math.hypot(next.x - viewer.x, next.z - viewer.z) > 22) { group.tx = next.x; group.tz = next.z; }
      group.moveAt = this.elapsed + (group.style === 'cat' || group.style === 'sentry' ? 70 + this.random() * 120 : 40 + this.random() * 70);
    }
    const gap = Math.hypot(group.tx - group.x, group.tz - group.z);
    if (gap > 1 && group.style !== 'croc' && group.style !== 'wader' && group.style !== 'sentry') {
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
    const toViewer = this.toward(c, viewer.x, viewer.z), rule = animalRules[c.kind], style = c.group.style, group = c.group;
    c.elevation += (c.wantElevation - c.elevation) * Math.min(1, delta * 2.2);
    if (c.state === 'charge') { this.stepCharge(c, delta, viewer, distance, hooks); return; }
    if (style === 'croc') { this.stepCroc(c, delta, viewer, distance, hooks); return; }
    switch (c.state) {
      case 'roar':
      case 'alert': {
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
      c.speed *= 0.85; c.x += Math.sin(c.heading) * c.speed * delta; c.z += Math.cos(c.heading) * c.speed * delta;
      if (off > 7 || (c.timer <= 0 && off > 3.2)) { c.state = 'walk'; c.timer = 4; }
      else if (c.timer <= 0) {
        const roll = this.random();
        c.state = atWater ? (roll < 0.6 ? 'drink' : 'rest') : roll < 0.7 ? (style === 'browser' ? 'browse' : 'graze') : roll < 0.85 ? 'rest' : 'walk';
        c.timer = 5 + this.random() * 11; c.heading += (this.random() - 0.5) * 1.6;
        if (c.state === 'walk') { c.timer = 3; c.slot = { x: c.slot.x + (this.random() - 0.5) * 3, z: c.slot.z + (this.random() - 0.5) * 3 }; }
      }
    }
    // Occasional calls: contact calls of a herd on the move, never louder than a quiet murmur.
    if (hooks && distance < 90 && this.elapsed > c.callAt + 14 + c.seed % 17 && (c.state === 'graze' || c.state === 'rest') && this.random() < delta * 0.05) { c.callAt = this.elapsed; hooks.sound(c.kind, 'call', distance, 0.45); }
    if (hooks && distance < 24) hooks.discover(c.animal);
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
    c.speed *= 0.8; c.headYaw += (THREE.MathUtils.clamp(angleDifference(this.toward(c, viewer.x, viewer.z), c.heading), -1.2, 1.2) * (distance < 70 ? 1 : 0) - c.headYaw) * Math.min(1, delta * 2);
    c.crouch += ((c.state === 'watch' ? 0.35 : 0) - c.crouch) * Math.min(1, delta * 0.8);
    if (c.timer <= 0) { c.timer = 6 + this.random() * 10; c.heading += (this.random() - 0.5) * 0.9; }
  }

  private stepWader(c: Creature, delta: number, viewer: THREE.Vector3, distance: number): void {
    const group = c.group, hole = group.plan.hole ?? 0, rule = animalRules[c.kind];
    const shallow = (x: number, z: number) => this.field.holeAt(x, z) === hole && this.depthOk(x, z, hole);
    if (c.state === 'walk') {
      this.steer(c, this.toward(c, group.x + c.slot.x, group.z + c.slot.z), 0.9, delta, 2, (x, z) => !shallow(x, z));
      if (Math.hypot(group.x + c.slot.x - c.x, group.z + c.slot.z - c.z) < 1.8 || c.timer <= 0) this.settleState(c, 'feed', 6 + this.random() * 10);
    } else {
      c.speed *= 0.8;
      if (c.kind === 'shoebill') { if (c.timer <= 0) { c.timer = 8 + this.random() * 12; c.state = c.state === 'feed' ? 'watch' : 'feed'; c.headYaw = (this.random() - 0.5) * 1.4; } }
      else if (c.timer <= 0) {
        // Drift a few metres through the shallows to a new feeding spot.
        const spot = this.field.shore(this.random, hole, -0.1 - this.random() * 0.3); group.x = spot.x - c.slot.x * 0.2; group.z = spot.z - c.slot.z * 0.2; c.state = 'walk'; c.timer = 9;
      }
    }
    void viewer; void distance; void rule;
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
    if (distance < (c.kind === 'elephant' || c.kind === 'rhino' || c.kind === 'hippo' || c.kind === 'buffalo' ? 3.2 : 3.0)) charge.leap = { t: 0, fromX: c.x, fromZ: c.z };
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
      if (distance < rule.flee + 4) { c.state = 'lunge'; c.charge = { time: 0 }; return; }
      c.calmUntil = this.elapsed + 20; this.settleState(c, wet ? 'swim' : 'bask', 6); return;
    }
    if (c.animal.warning) { this.face(c, this.toward(c, viewer.x, viewer.z), delta, 1.5); c.speed *= 0.7; c.jaw = Math.min(1, c.jaw + delta * 3); return; }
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
      this.steer(c, target, c.state === 'walk' ? 0.8 : 0.5, delta, 1.2, c.state === 'walk' ? () => false : inWater);
      if (c.state === 'walk' && Math.hypot(group.x + c.slot.x - c.x, group.z + c.slot.z - c.z) < 1.5) this.settleState(c, 'bask', 25 + this.random() * 30);
    }
  }

  // --- Pose --------------------------------------------------------------------------------------------------------

  private pose(c: Creature, delta: number): void {
    const turned = angleDifference(c.heading, c.lastHeading); c.lastHeading = c.heading;
    c.yawRate += ((delta > 0 ? turned / delta : 0) - c.yawRate) * Math.min(1, delta * 8);
    const t = this.elapsed + c.seed, blend = Math.min(1, delta * 7);
    const hole = this.field.holeAt(c.x, c.z), wet = hole >= 0;
    const waterY = wet ? this.field.waterSurface(hole) : undefined;
    let ground = this.field.ground(c.x, c.z);
    // Wading animals stand on the bed; crocodiles float on the surface.
    if (c.group.style === 'croc' && waterY !== undefined) ground = Math.max(ground, waterY - 0.28);
    c.y = ground;
    poseCreature(c, this.rigContext(), t, blend, delta, this.elapsed, c.group.style === 'croc' ? waterY : undefined);
    const root = c.animal.mesh;
    root.position.set(c.x, c.y + c.elevation, c.z); root.rotation.y = c.heading;
    const reach = Math.max(0.5, c.spec.length * 0.5), ahead = this.field.ground(c.x + Math.sin(c.heading) * reach, c.z + Math.cos(c.heading) * reach), behind = this.field.ground(c.x - Math.sin(c.heading) * reach, c.z - Math.cos(c.heading) * reach);
    root.rotation.x = c.elevation > 0.2 ? 0 : -Math.atan2(ahead - behind, reach * 2) * 0.8;
    root.userData.mood = c.animal.mood; c.animal.home.set(c.x, c.y, c.z);
  }
  private rigContext() { return { gaits: gaitSpeeds }; }
}
