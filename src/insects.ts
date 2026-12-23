import * as THREE from 'three';
import { buildInsect } from './insect-models';
import type { InsectRig } from './insect-models';
import { insectSpecs } from './insects-types';
import type { InsectHabitat, InsectKind, InsectSpec } from './insects-types';
import type { AnimalInstance } from './wildlife';

export { insectSpecs, insectKinds, isInsect, insectPopulation } from './insects-types';
export type { InsectKind } from './insects-types';

export interface InsectField {
  ground(x: number, z: number): number;
  /** Height of open water at a point, or undefined on land. */
  water(x: number, z: number): number | undefined;
  /** A random point of a habitat (the water's edge, open meadow, the wooded floor), within `radius` of `near` if given. */
  spot(habitat: InsectHabitat, random: () => number, near?: { x: number; z: number }, radius?: number): { x: number; z: number } | null;
}

type State = 'rest' | 'walk' | 'fly' | 'hover' | 'jump';
type Site = 'flower' | 'stem' | 'ground';
/** A stem (with a flower head, for flower visitors) that stands in the world for good: an insect lands on it and leaves it standing when it goes. */
interface Perch { x: number; z: number; floor: number; height: number; prop: THREE.Group }
/** Where a flight ends: on one of the insect's perches, or on the ground `stem` above the floor. */
interface Flight { from: THREE.Vector3; to: THREE.Vector3; t: number; duration: number; arch: number; dart: boolean; site: Site; stem: number; perch?: Perch }
interface Insect {
  spec: InsectSpec; rig: InsectRig; animal: AnimalInstance;
  /** The stems this insect keeps coming back to, always standing; `perch` is the one it sits on now, if any. */ perches: Perch[]; perch?: Perch;
  x: number; z: number; /** Height of the body's origin (its feet) above the world. */ y: number; heading: number; pitch: number; roll: number;
  state: State; timer: number; clock: number; seed: number;
  site: Site; stem: number; flight?: Flight; target?: { x: number; z: number };
  /** 0 wings folded, 1 wings spread flat (butterflies and dragonflies at rest). */ open: number; flapping: number; stride: number; walk: number; airborne: number;
  cluster?: Insect; hoverY: number;
}

const TAU = Math.PI * 2;
const smooth = (value: number, from: number, to: number) => { const t = Math.min(1, Math.max(0, (value - from) / (to - from))); return t * t * (3 - 2 * t); };
const approach = (current: number, target: number, rate: number, delta: number) => current + (target - current) * Math.min(1, rate * delta);
const angleDifference = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

const stemGeometry = new THREE.CylinderGeometry(0.0035, 0.005, 1, 5).translate(0, 0.5, 0);
const stemMaterial = new THREE.MeshStandardMaterial({ color: '#5f7d34', roughness: 0.9 });
const petalColours = ['#e9d94a', '#f4f1ea', '#b56fc2', '#e86d9a', '#7a8ad8'];
const headMaterials = petalColours.map(color => new THREE.MeshStandardMaterial({ color, roughness: 0.8, side: THREE.DoubleSide }));
const heart = new THREE.MeshStandardMaterial({ color: '#d99a1a', roughness: 0.8 });
/** One small flower head: a ring of petals round a dark-gold heart, lying flat. */
const flowerGeometry = (() => {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) { const petal = new THREE.CircleGeometry(0.02, 8); petal.scale(0.45, 1, 1); petal.rotateX(-Math.PI / 2); petal.translate(0, 0, -0.026); petal.rotateY(i / 9 * TAU); parts.push(petal); }
  const merged = new THREE.BufferGeometry();
  let count = 0; for (const part of parts) count += part.getAttribute('position').count;
  const positions = new Float32Array(count * 3), normals = new Float32Array(count * 3), index: number[] = [];
  let offset = 0; for (const part of parts) { const p = part.getAttribute('position'), n = part.getAttribute('normal'), ids = part.getIndex()!; for (let v = 0; v < p.count; v++) { positions.set([p.getX(v), p.getY(v), p.getZ(v)], (offset + v) * 3); normals.set([n.getX(v), n.getY(v), n.getZ(v)], (offset + v) * 3); } for (let k = 0; k < ids.count; k++) index.push(ids.getX(k) + offset); offset += p.count; }
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3)); merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3)); merged.setIndex(index);
  return merged;
})();
const heartGeometry = new THREE.SphereGeometry(0.011, 8, 6).scale(1, 0.5, 1);

/** Which kind of site each group rests on. */
const siteOf = (spec: InsectSpec): Site =>
  spec.group === 'butterfly' || spec.group === 'bee' || spec.group === 'hoverfly' || spec.kind === 'rose-chafer' || spec.kind === 'spotted-longhorn' || spec.kind === 'spanish-fly' ? 'flower'
  : spec.kind === 'field-cricket' || spec.kind === 'predatory-bush-cricket' ? 'ground'
  : spec.group === 'dragonfly' || spec.group === 'damselfly' || spec.group === 'ladybird' || spec.group === 'grasshopper' ? 'stem' : 'ground';
/** How many standing stems each perching insect has to come back to. */
const perchCount = 4;
/** How far from where it starts an insect's perches stand: its usual flight. */
const perchReach = (spec: InsectSpec): number => {
  switch (spec.group) {
    case 'dragonfly': return 12;
    case 'damselfly': return 5;
    case 'butterfly': return 9;
    case 'ladybird': return 2.5;
    case 'grasshopper': return 2.5;
    default: return 6;
  }
};
const basksOpen = (kind: InsectKind) => kind === 'peacock-butterfly' || kind === 'red-admiral' || kind === 'small-tortoiseshell' || kind === 'common-blue' || kind === 'swallowtail' || kind === 'scarce-swallowtail' || kind === 'russian-marbled-white' || kind === 'six-spot-burnet';

/**
 * The insects of the meadows, the water's edge and the forest floor, always on the move. Butterflies and bees flit from flower to flower and sit;
 * dragonflies dart, hover and perch on stems by the water; ladybirds, beetles and a bug crawl, rest and now and then take off; a grasshopper leaps.
 * Each is an `AnimalInstance`, so it shows on the animal map and counts as found once the walker is near it.
 */
export class InsectLife {
  readonly creatures: Insect[] = [];
  private readonly field: InsectField;
  private readonly random: () => number;
  private readonly group = new THREE.Group();
  private elapsed = 0;

  constructor(parent: THREE.Object3D, field: InsectField, random: () => number) {
    this.field = field; this.random = random; this.group.name = 'Insects'; parent.add(this.group);
    for (const spec of insectSpecs) for (let index = 0; index < spec.count; index++) {
      const rig = buildInsect(spec); rig.group.rotation.order = 'YXZ'; rig.group.userData.animalKind = spec.kind;
      this.group.add(rig.group);
      const site = siteOf(spec), perches: Perch[] = [];
      if (site !== 'ground') for (let p = 0; p < perchCount; p++) {
        const prop = new THREE.Group(), stemMesh = new THREE.Mesh(stemGeometry, stemMaterial); stemMesh.name = 'stem'; prop.add(stemMesh);
        if (site === 'flower') { const headMesh = new THREE.Mesh(flowerGeometry, headMaterials[Math.floor(random() * headMaterials.length)]); headMesh.name = 'flower'; headMesh.add(new THREE.Mesh(heartGeometry, heart)); prop.add(headMesh); }
        prop.traverse(object => { object.castShadow = false; }); prop.visible = false; this.group.add(prop);
        perches.push({ x: 0, z: 0, floor: 0, height: 0, prop });
      }
      const animal: AnimalInstance = { kind: spec.kind, mesh: rig.group, mood: 'idle', direction: new THREE.Vector3(0, 0, 1), phase: random() * 6, home: new THREE.Vector3() } as unknown as AnimalInstance;
      const previous = this.creatures[this.creatures.length - 1];
      this.creatures.push({
        spec, rig, animal, perches, x: 0, z: 0, y: 0, heading: random() * TAU, pitch: 0, roll: 0, state: 'rest', timer: random() * 4, clock: random() * 100, seed: random() * 100,
        site, stem: 0, open: 0, flapping: 0, stride: random() * TAU, walk: 0, airborne: 0, hoverY: 0,
        cluster: spec.kind === 'firebug' && previous && previous.spec.kind === 'firebug' && index % 4 !== 0 ? previous : undefined,
      });
    }
    this.reset();
  }

  get animals(): AnimalInstance[] { return this.creatures.map(creature => creature.animal); }

  reset(): void {
    for (const c of this.creatures) {
      const spot = (c.cluster ? this.field.spot(c.spec.habitat, this.random, c.cluster, 1.6) : null) ?? this.field.spot(c.spec.habitat, this.random) ?? { x: 12 + this.random() * 6, z: 12 + this.random() * 6 };
      c.x = spot.x; c.z = spot.z; c.flight = undefined; c.target = undefined; c.pitch = 0; c.roll = 0; c.airborne = 0; c.walk = 0; c.flapping = 0;
      this.placePerches(c);
      this.settle(c, c.perches[0], 0); c.state = 'rest'; c.timer = this.random() * 5; c.open = this.random() < 0.5 ? 1 : 0;
      c.animal.mood = 'idle'; c.animal.home.set(c.x, c.y, c.z); this.pose(c, 0);
    }
  }

  // --- Helpers -----------------------------------------------------------------------------------------------------------

  private floorAt(x: number, z: number): number { return Math.max(this.field.ground(x, z), this.field.water(x, z) ?? -Infinity); }
  private stemHeight(c: Insect): number {
    const r = this.random();
    switch (c.spec.group) {
      case 'dragonfly': case 'damselfly': return 0.35 + r * 0.75;
      case 'ladybird': return 0.1 + r * 0.45;
      case 'grasshopper': return r < 0.4 ? 0.02 : 0.15 + r * 0.4;
      default: return 0.28 + r * 0.5;
    }
  }
  /** The ground an insect's perches stand on: the water's edge for dragonflies, its own woods for a ladybird, the open meadow or steppe for the rest. */
  private perchHabitat(c: Insect): InsectHabitat {
    const group = c.spec.group;
    return group === 'dragonfly' || group === 'damselfly' ? 'water' : group === 'ladybird' ? c.spec.habitat : this.open(c);
  }
  /** Stands the insect's stems: the first where it starts, the rest round about within its usual flight. They stay put from then on. */
  private placePerches(c: Insect): void {
    const { random } = this, reach = perchReach(c.spec), habitat = this.perchHabitat(c);
    for (const [index, perch] of c.perches.entries()) {
      const spot = index === 0 ? { x: c.x, z: c.z } : this.field.spot(habitat, random, c, reach) ?? { x: c.x + (random() - 0.5) * 0.6, z: c.z + (random() - 0.5) * 0.6 };
      perch.x = spot.x; perch.z = spot.z; perch.floor = this.floorAt(spot.x, spot.z); perch.height = Math.max(0.15, this.stemHeight(c));
      perch.prop.position.set(perch.x, perch.floor, perch.z); perch.prop.rotation.y = random() * TAU;
      for (const part of perch.prop.children) { if (part.name === 'stem') part.scale.set(1, perch.height, 1); else part.position.set(0, perch.height - 0.004, 0); }
    }
  }
  /** Puts an insect at rest: on top of a perch, or else at its x, z `stem` above the floor (a grasshopper on a grass blade, a beetle on the ground). */
  private settle(c: Insect, perch: Perch | undefined, stem: number): void {
    c.perch = perch;
    if (perch) { c.x = perch.x; c.z = perch.z; c.stem = perch.height; c.y = perch.floor + perch.height + (c.site === 'flower' ? 0.012 : 0); return; }
    c.stem = stem; c.y = this.floorAt(c.x, c.z) + stem;
  }
  /** One of the insect's perches other than the one it sits on, preferring those within `reach`. */
  private otherPerch(c: Insect, reach = Infinity): Perch | undefined {
    const choices = c.perches.filter(p => p !== c.perch && Math.hypot(p.x - c.x, p.z - c.z) <= reach);
    return choices.length ? choices[Math.floor(this.random() * choices.length)] : undefined;
  }
  private walkable(c: Insect, x: number, z: number): boolean { return this.field.water(x, z) === undefined || c.spec.group === 'dragonfly' || c.spec.group === 'damselfly'; }

  // --- Behaviour ---------------------------------------------------------------------------------------------------------

  update(delta: number, viewer: THREE.Vector3, hooks?: { discover(animal: AnimalInstance): void }): void {
    delta = Math.min(delta, 0.05); if (delta <= 0) return;
    this.elapsed += delta;
    for (const c of this.creatures) {
      const distance = Math.hypot(viewer.x - c.x, viewer.z - c.z);
      const near = distance < 90; c.rig.group.visible = distance < 70;
      // The perches stand whether or not the insect is on them; they show as far off as the insect does.
      for (const perch of c.perches) perch.prop.visible = c.rig.group.visible;
      if (!near) continue;
      c.clock += delta; c.timer -= delta;
      this.think(c, delta);
      if (c.rig.group.visible) this.pose(c, delta);
      if (hooks && distance < 2.6 && c.rig.group.visible) hooks.discover(c.animal);
      c.animal.home.set(c.x, c.y, c.z);
    }
  }

  private think(c: Insect, delta: number): void {
    const { random } = this, group = c.spec.group;
    switch (c.state) {
      case 'rest': {
        c.flapping = approach(c.flapping, group === 'bee' && c.site === 'flower' ? 0.6 : 0, 5, delta);
        c.walk = approach(c.walk, 0, 6, delta);
        // Resting insects turn a little now and then, as if looking about.
        if (Math.sin(c.clock * 0.9 + c.seed) > 0.97) c.heading += (random() - 0.5) * delta * 8;
        if (c.timer <= 0) this.next(c);
        break;
      }
      case 'walk': {
        const target = c.target; if (!target) { c.state = 'rest'; c.timer = 2; break; }
        const dx = target.x - c.x, dz = target.z - c.z, gap = Math.hypot(dx, dz);
        const speed = c.spec.group === 'beetle' ? 0.07 : c.spec.group === 'bug' ? 0.06 : 0.05;
        c.heading += angleDifference(Math.atan2(dx, dz), c.heading) * Math.min(1, delta * 4);
        const x = c.x + Math.sin(c.heading) * speed * delta, z = c.z + Math.cos(c.heading) * speed * delta;
        if (this.walkable(c, x, z)) { c.x = x; c.z = z; c.walk = approach(c.walk, 1, 6, delta); c.stride += delta * speed * 140; } else { c.state = 'rest'; c.timer = 1.5; break; }
        c.y = this.floorAt(c.x, c.z);
        if (gap < 0.04 || c.timer <= 0) { c.state = 'rest'; c.timer = 1 + random() * 4; }
        break;
      }
      case 'jump': case 'fly': {
        const f = c.flight; if (!f) { c.state = 'rest'; break; }
        f.t += delta / f.duration; const k = Math.min(1, f.t);
        const flap = group === 'grasshopper' && c.state === 'jump';
        const s = f.dart ? k : k * k * (3 - 2 * k) * 0.35 + k * 0.65;
        c.x = THREE.MathUtils.lerp(f.from.x, f.to.x, s); c.z = THREE.MathUtils.lerp(f.from.z, f.to.z, s);
        const bob = group === 'butterfly' ? Math.sin(c.clock * 7.3) * 0.1 + Math.sin(c.clock * 3.1) * 0.12 : group === 'bee' || group === 'hoverfly' ? Math.sin(c.clock * 5) * 0.04 : 0;
        c.y = THREE.MathUtils.lerp(f.from.y, f.to.y, smooth(k, 0.05, 0.95)) + Math.sin(Math.PI * k) * f.arch + bob * Math.sin(Math.PI * k);
        // Butterflies wander from side to side as they go.
        if (group === 'butterfly') { const side = Math.sin(c.clock * 2.6 + c.seed) * 0.5 * Math.sin(Math.PI * k), px = Math.cos(c.heading), pz = -Math.sin(c.heading); c.x += px * side * delta * 4; c.z += pz * side * delta * 4; }
        const want = Math.atan2(f.to.x - f.from.x, f.to.z - f.from.z); c.heading += angleDifference(want, c.heading) * Math.min(1, delta * 6);
        c.airborne = approach(c.airborne, 1, 8, delta); c.flapping = approach(c.flapping, 1, 10, delta);
        c.pitch = approach(c.pitch, flap ? (k < 0.5 ? 0.7 : -0.5) * 0.8 : (f.to.y - f.from.y) / Math.max(1, f.duration * c.spec.flight.speed) * 0.5, 6, delta);
        if (k >= 1) this.land(c, f);
        break;
      }
      case 'hover': {
        c.flapping = approach(c.flapping, 1, 10, delta); c.airborne = approach(c.airborne, 1, 8, delta);
        c.y = approach(c.y, c.hoverY + Math.sin(c.clock * 2.3 + c.seed) * 0.03, 3, delta);
        c.x += Math.sin(c.clock * 1.7 + c.seed) * delta * 0.06; c.z += Math.cos(c.clock * 1.3 + c.seed) * delta * 0.06;
        c.pitch = approach(c.pitch, group === 'dragonfly' ? 0.2 : 0.35, 4, delta);
        if (c.timer <= 0) { this.fly(c, group === 'dragonfly' || group === 'damselfly' ? 'water' : c.spec.habitat); }
        break;
      }
    }
    if (c.state === 'rest' || c.state === 'walk') { c.airborne = approach(c.airborne, 0, 8, delta); c.pitch = approach(c.pitch, 0, 6, delta); }
  }

  /** At the end of a rest: crawl on, fly to a new place, hover, or leap, as the species does. */
  private next(c: Insect): void {
    const { random } = this, group = c.spec.group, canFly = c.spec.flight.speed > 0;
    switch (group) {
      case 'butterfly': this.fly(c, this.open(c)); break;
      case 'bee': this.fly(c, this.open(c)); break;
      case 'hoverfly': if (random() < 0.6) this.hoverHere(c, 1.5 + random() * 2.5); else this.fly(c, this.open(c)); break;
      case 'dragonfly': case 'damselfly': if (random() < (group === 'dragonfly' ? 0.45 : 0.15)) this.hoverHere(c, 1 + random() * 2); else this.fly(c, 'water'); break;
      case 'ladybird': if (random() < 0.7) this.fly(c, c.spec.habitat); else { c.timer = 3 + random() * 6; } break;
      case 'grasshopper': if (random() < 0.8 || !canFly) this.leap(c); else this.fly(c, this.open(c)); break;
      case 'bug': this.crawl(c); break;
      default:
        // Beetles: mostly crawl; flower visitors and the larger fliers sometimes take off.
        if (c.site === 'flower') this.fly(c, this.open(c));
        else if (canFly && random() < 0.18) this.fly(c, c.spec.habitat);
        else this.crawl(c);
    }
  }

  /** The open ground an insect flits over: the steppe's own species stay on the steppe, the rest on the meadows. */
  private open(c: Insect): InsectHabitat { return c.spec.habitat === 'steppe' ? 'steppe' : 'meadow'; }

  private crawl(c: Insect): void {
    const { random } = this, near = this.field.spot(c.spec.habitat, random, c, 1.4);
    if (!near || !this.walkable(c, near.x, near.z)) { c.timer = 2 + random() * 3; return; }
    c.target = near; c.state = 'walk'; c.timer = 25; c.perch = undefined;
    c.y = this.floorAt(c.x, c.z);
  }

  private hoverHere(c: Insect, seconds: number): void {
    const { random } = this;
    c.perch = undefined; c.state = 'hover'; c.timer = seconds; c.hoverY = this.floorAt(c.x, c.z) + 0.5 + random() * 0.8;
  }

  private leap(c: Insect): void {
    // Half the time onto one of its own stems near by, else into the grass, a blade's height above the ground.
    const { random } = this, perch = random() < 0.5 ? this.otherPerch(c, 3.5) : undefined;
    const spot = perch ?? this.field.spot(this.open(c), random, c, 2.8);
    if (!spot || (!perch && !this.walkable(c, spot.x, spot.z))) { c.timer = 2; return; }
    const stem = perch ? perch.height : c.site === 'ground' ? 0 : 0.02, floor = perch ? perch.floor : this.floorAt(spot.x, spot.z);
    c.flight = { from: new THREE.Vector3(c.x, c.y, c.z), to: new THREE.Vector3(spot.x, floor + stem, spot.z), t: 0, duration: 0.55, arch: 0.45 + random() * 0.4, dart: true, site: 'stem', stem, perch };
    c.perch = undefined; c.state = 'jump'; c.heading = Math.atan2(spot.x - c.x, spot.z - c.z);
  }

  /** Picks a new resting place within reach (another of its perches, for those that sit on stems) and sets off for it. */
  private fly(c: Insect, habitat: InsectHabitat): void {
    const { random } = this, spec = c.spec, group = spec.group;
    const reach = group === 'dragonfly' ? 6 + random() * 10 : group === 'damselfly' ? 2 + random() * 5 : group === 'ladybird' ? 1 + random() * 3 : group === 'butterfly' ? 3 + random() * 9 : group === 'beetle' ? 3 + random() * 6 : 3 + random() * 7;
    const perch = c.site === 'ground' ? undefined : this.otherPerch(c, reach) ?? this.otherPerch(c);
    let spot = perch ?? this.field.spot(habitat, random, c, reach);
    if (!spot) spot = this.field.spot(habitat, random);
    if (!spot) { c.timer = 3; return; }
    const stem = perch ? perch.height : 0;
    const floor = perch ? perch.floor : this.floorAt(spot.x, spot.z);
    const here = new THREE.Vector3(c.x, c.y, c.z), there = new THREE.Vector3(spot.x, floor + stem, spot.z);
    const distance = Math.hypot(there.x - here.x, there.z - here.z), dart = group === 'dragonfly' || group === 'damselfly' || group === 'bee' || group === 'hoverfly';
    const arch = group === 'butterfly' ? 0.5 + random() * 1.0 : group === 'dragonfly' ? 0.4 + random() * 0.9 : group === 'damselfly' ? 0.2 + random() * 0.4 : group === 'beetle' ? 0.5 + random() * 0.8 : 0.2 + random() * 0.5;
    c.flight = { from: here, to: there, t: 0, duration: Math.max(0.7, distance / spec.flight.speed), arch, dart, site: c.site, stem, perch };
    c.perch = undefined; c.state = 'fly'; c.heading = Math.atan2(there.x - here.x, there.z - here.z);
    // A flight begins with a lift from the perch.
    c.y = Math.max(c.y, floor) + 0.0;
  }

  private land(c: Insect, f: Flight): void {
    const { random } = this, group = c.spec.group;
    c.x = f.to.x; c.z = f.to.z; c.flight = undefined; c.pitch = 0;
    this.settle(c, f.perch, f.stem);
    c.state = 'rest';
    c.timer = group === 'butterfly' ? 2.5 + random() * 7 : group === 'bee' ? 2 + random() * 4 : group === 'dragonfly' || group === 'damselfly' ? 3 + random() * 8 : group === 'ladybird' ? 4 + random() * 9 : group === 'hoverfly' ? 1 + random() * 2 : group === 'grasshopper' ? 2 + random() * 6 : 2 + random() * 5;
    c.open = group === 'butterfly' ? (basksOpen(c.spec.kind) ? 1 : 0) : c.open;
  }

  // --- Posing ------------------------------------------------------------------------------------------------------------

  private pose(c: Insect, delta: number): void {
    const { rig, spec } = c, group = spec.group, t = c.clock, airborne = c.airborne, flapping = c.flapping, mesh = rig.group;
    const flies = c.state === 'fly' || c.state === 'hover' || (c.state === 'jump' && group !== 'grasshopper');
    // `c.y` is the height of the model's feet (or perch) all the time; in flight it simply rises on top of the arc.
    mesh.position.set(c.x, Math.max(c.y, this.floorAt(c.x, c.z)), c.z);
    mesh.rotation.set(-c.pitch, c.heading, c.roll + (flies && group === 'butterfly' ? Math.sin(t * 5.1) * 0.25 : 0));
    c.animal.direction.set(Math.sin(c.heading), 0, Math.cos(c.heading));

    // Wings.
    const rate = group === 'butterfly' ? 10 : group === 'dragonfly' ? 16 : group === 'damselfly' ? 14 : group === 'bee' ? 22 : group === 'hoverfly' ? 24 : 20;
    const flap = Math.sin(t * rate * TAU * 0.5);
    if (group === 'butterfly') {
      // Beats come in bursts with glides between; at rest the wings are held shut or slowly opened to bask.
      const burst = 0.55 + 0.45 * Math.sin(t * 3.4 + c.seed), beat = flies ? flap * burst : 0;
      const target = flies ? 0 : c.open > 0.5 ? 0.78 + Math.sin(t * 0.5 + c.seed) * 0.22 : 0.02 + Math.max(0, Math.sin(t * 0.8 + c.seed * 3) - 0.92) * 6;
      for (const wing of rig.wings) {
        const roll = flies ? 0.35 + beat * 0.95 : THREE.MathUtils.lerp(wing.folded.roll, wing.open.roll, Math.min(1, target));
        wing.pivot.rotation.set(0, wing.side * (flies ? wing.open.yaw : THREE.MathUtils.lerp(wing.folded.yaw, wing.open.yaw, target)), wing.side * roll);
      }
    } else if (group === 'dragonfly' || group === 'damselfly') {
      const damsel = group === 'damselfly', beat = flapping > 0.5 ? flap : 0;
      for (const wing of rig.wings) {
        const phase = wing.pair ? Math.PI : 0, local = Math.sin(t * rate * TAU * 0.5 + phase);
        const fold = damsel && c.state === 'rest' ? 1 : 0;
        const open = flapping > 0.5 ? { roll: local * 0.5 * (damsel ? 1.2 : 1), yaw: wing.open.yaw + local * 0.12 } : wing.open;
        wing.pivot.rotation.set(0, wing.side * THREE.MathUtils.lerp(open.yaw, wing.folded.yaw, fold), wing.side * THREE.MathUtils.lerp(open.roll, wing.folded.roll, fold));
        void beat;
      }
      if (rig.abdomen) rig.abdomen.rotation.x = c.state === 'rest' ? -0.28 + Math.sin(t * 0.7) * 0.03 : c.state === 'hover' ? 0.05 : Math.sin(t * 6) * 0.02;
    } else if (group === 'bee' || group === 'hoverfly') {
      const buzz = flapping > 0.4 ? flap : 0;
      for (const wing of rig.wings) wing.pivot.rotation.set(0, wing.side * (wing.open.yaw + buzz * 0.4), wing.side * (wing.open.roll + buzz * 0.7));
      if (rig.abdomen) rig.abdomen.rotation.x = flapping > 0.4 ? Math.sin(t * 9) * 0.04 - 0.08 : 0;
    } else if (rig.flightWings.length) {
      // Beetles, ladybirds and the cricket lift the wing cases and beat their flight wings while flying.
      const open = flies || (c.state === 'jump' && group !== 'grasshopper') ? 1 : 0;
      for (const wing of rig.flightWings) { wing.pivot.visible = open > 0.5; const swing = Math.sin(t * 38) * 0.9; wing.pivot.rotation.set(0, wing.side * (0.35 + wing.open.yaw), wing.side * (0.25 + swing)); }
      for (const part of rig.elytra) { if (group === 'grasshopper') continue; part.pivot.rotation.z = part.side * approach(Math.abs(part.pivot.rotation.z), open ? 1.05 : 0.0, 14, delta); }
    }

    // Legs: a tripod gait while walking, a small shuffle at rest, tucked away in flight.
    for (const leg of rig.legs) {
      if (leg.hind && rig.jumpLegs.length) {
        const crouch = c.state === 'jump' ? (c.flight ? (c.flight.t < 0.25 ? -0.7 : 0.9) : 0) : 0.0;
        leg.hip.rotation.x = approach(leg.hip.rotation.x, flies ? 0.8 : crouch, 14, delta); continue;
      }
      const tripod = (leg.index + (leg.side > 0 ? 0 : 1)) % 2, stride = c.stride + tripod * Math.PI;
      const swing = Math.sin(stride) * 0.5 * c.walk, rise = Math.max(0, Math.cos(stride)) * 0.45 * c.walk;
      const tuck = flies ? (group === 'butterfly' || group === 'dragonfly' || group === 'damselfly' ? 0.9 : 0.5) : 0;
      leg.hip.rotation.y = approach(leg.hip.rotation.y, swing * leg.side * (leg.index === 1 ? 0.5 : 1), 20, delta);
      leg.hip.rotation.x = approach(leg.hip.rotation.x, tuck - rise, 12, delta);
    }
    for (const [index, antenna] of rig.antennae.entries()) antenna.rotation.x = -0.5 + Math.sin(t * (flies ? 9 : 2.2) + index * 1.7 + c.seed) * (flies ? 0.05 : 0.14) - (flies ? 0.25 : 0);
    for (const [index, jaw] of rig.mandibles.entries()) jaw.rotation.y = (index ? -1 : 1) * (0.12 + Math.max(0, Math.sin(t * 0.6 + c.seed)) * 0.1);
    if (group === 'ladybird' && c.state === 'rest') c.stride += delta * 2.5 * Math.max(0, Math.sin(t * 0.7 + c.seed));
  }
}
