import { birdWatch } from './bird-watch';
import * as THREE from 'three';
import { farthest } from './spread';
import { createPhotoSaiga } from './highland-photo';
import { createBurrow } from './desert-models';
import { createPhotoBustard, createPhotoSuslik } from './steppe-photo';
import { placeLeg } from './highland-models';
import { turnPose, viewerFacingOffset } from './turning';
import type { Quadruped } from './highland-models';
import type { BustardRig, SusRig } from './steppe-photo';
import type { AnimalInstance } from './wildlife';
import { animalRules } from './wildlife';
import type { TurtleHooks } from './turtle';

/**
 * The steppe's animals: a herd of saigas (five adults and two calves) that grazes the open plain, a colony of little ground squirrels that
 * sit up beside their burrows, and three great bustards that stalk the grass. They all keep to open ground away from the scrub.
 * A walker who comes close is warned three times (the saigas snort, the squirrels whistle, the bustards boom); then the herd gallops away
 * together, the squirrels dive into their burrows and the bustards run off.
 */
export interface SteppeField {
  ground(x: number, z: number): number;
  /** Open ground where an animal may stand: on the plain, clear of bushes, trees, water and the edge of the world. */
  walkable(x: number, z: number): boolean;
  /** Open ground well out on the plain where a herd may graze (a stricter test than `walkable`). */
  grazing(x: number, z: number): boolean;
  bounds: { x0: number; x1: number; z0: number; z1: number };
}

export type SteppeKind = 'saiga' | 'saiga-calf' | 'little-suslik' | 'steppe-marmot' | 'bustard';
export const isSteppeCreature = (kind: string): kind is SteppeKind => kind === 'saiga' || kind === 'saiga-calf' || kind === 'little-suslik' || kind === 'steppe-marmot' || kind === 'bustard';
export const steppePopulation = { saiga: 5, 'saiga-calf': 2, 'little-suslik': 9, 'steppe-marmot': 5, bustard: 3 };
/** The burrowers: the squirrels and the marmots dive down their holes when a walker comes close. */
const digs = (kind: SteppeKind): boolean => kind === 'little-suslik' || kind === 'steppe-marmot';
/** A marmot is a ground squirrel about this many times larger in every way. */
const marmotSize = 1.9;

type State = 'graze' | 'walk' | 'alert' | 'run' | 'sentinel' | 'forage' | 'burrow' | 'hidden' | 'peck' | 'rest' | 'dive' | 'emerge';
interface Creature {
  kind: SteppeKind; animal: AnimalInstance; state: State; timer: number;
  x: number; z: number; y: number; heading: number; speed: number; phase: number; seed: number; lastHeading: number; yawRate: number;
  quad?: Quadruped; sus?: SusRig; bird?: BustardRig;
  /** Offset from the herd's anchor (saigas) or the burrow (squirrels). */
  slot: { x: number; z: number };
  /** Place in the group of its kind: decides how far to one side it looks when it faces the walker. */
  rank: number;
  /** 0 above ground, 1 sunk right down into the hole (burrowers). */ hide: number; burrow?: number; hiddenUntil: number; callAt: number; fleeUntil: number; goal?: { x: number; z: number }; outUntil?: number; head: number; headYaw: number; watch: number; paw: number; crouch: number;
}
interface Burrow { x: number; z: number; mound: THREE.Object3D; /** Height of the mouth above the ground, and the mound's scale. */ top: number; size: number }

const TAU = Math.PI * 2;
const angleDifference = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const smooth = (value: number, from: number, to: number) => { const t = Math.min(1, Math.max(0, (value - from) / (to - from))); return t * t * (3 - 2 * t); };

const saigaGaits = {
  walk: { stride: 0.5, duty: 0.64, lift: 0.08, offsets: [0, 0.5, 0.75, 0.25] },
  trot: { stride: 0.8, duty: 0.5, lift: 0.15, offsets: [0, 0.5, 0.5, 0] },
  gallop: { stride: 1.6, duty: 0.34, lift: 0.3, offsets: [0.5, 0.6, 0, 0.1] },
};
const birdGait = { walk: { stride: 0.34, duty: 0.6, lift: 0.07 }, run: { stride: 0.8, duty: 0.4, lift: 0.14 } };

export class SteppeLife {
  readonly creatures: Creature[] = [];
  private readonly field: SteppeField;
  private readonly random: () => number;
  private readonly group = new THREE.Group();
  private readonly burrows: Burrow[] = [];
  private elapsed = 0;
  private hooks: TurtleHooks | undefined;
  private herd = { x: 0, z: 0, tx: 0, tz: 0, moveAt: 0, panicUntil: 0, runHeading: 0 };

  constructor(parent: THREE.Object3D, field: SteppeField, random: () => number) {
    this.field = field; this.random = random;
    this.group.name = 'Steppe animals'; parent.add(this.group);
    for (const kind of Object.keys(steppePopulation) as SteppeKind[]) for (let index = 0; index < steppePopulation[kind]; index++) this.make(kind, index);
    this.reset();
  }

  get animals(): AnimalInstance[] { return this.creatures.map(creature => creature.animal); }

  private make(kind: SteppeKind, index: number): void {
    const quad = kind === 'saiga' || kind === 'saiga-calf' ? createPhotoSaiga(kind === 'saiga-calf') : undefined;
    const sus = digs(kind) ? createPhotoSuslik(kind === 'little-suslik' && index % 4 === 3) : undefined;
    const bird = kind === 'bustard' ? createPhotoBustard() : undefined;
    const root = (quad?.root ?? sus?.root ?? bird?.root)!;
    if (!root) return;
    root.rotation.order = 'YXZ'; root.userData.animalKind = kind; if (kind === 'steppe-marmot') root.scale.setScalar(marmotSize); this.group.add(root);
    const animal: AnimalInstance = { kind, mesh: root, mood: 'idle', direction: new THREE.Vector3(0, 0, 1), phase: this.random() * 6, home: new THREE.Vector3() };
    this.creatures.push({ kind, animal, quad, sus, bird, state: 'graze', timer: 0, x: 0, z: 0, y: 0, heading: 0, speed: 0, phase: this.random(), seed: this.random() * 100, lastHeading: 0, yawRate: 0, slot: { x: 0, z: 0 }, rank: this.creatures.filter(other => other.kind === kind).length, hide: 0, hiddenUntil: 0, callAt: -9, fleeUntil: 0, head: 0, headYaw: 0, paw: 0, crouch: 0, watch: 0 });
  }

  /** Spots handed out since the last reset; each new one lies as far from them as a score of tries allows. */
  private readonly placed: { x: number; z: number }[] = [];
  /** A spot on the open plain, at least `distance` metres from every point in `avoid`, and the farthest of 24 such candidates from every spot placed so far. */
  private spot(test: (x: number, z: number) => boolean, avoid: { x: number; z: number; distance: number }[] = []): { x: number; z: number } {
    const { x0, x1, z0, z1 } = this.field.bounds;
    const found = farthest(() => {
      for (let attempt = 0; attempt < 400; attempt++) {
        const x = x0 + this.random() * (x1 - x0), z = z0 + this.random() * (z1 - z0);
        if (test(x, z) && !avoid.some(item => Math.hypot(item.x - x, item.z - z) < item.distance)) return { x, z };
      }
      return null;
    }, this.placed, 24);
    const spot = found ?? { x: (x0 + x1) / 2, z: (z0 + z1) / 2 };
    this.placed.push(spot);
    return spot;
  }

  reset(): void {
    this.placed.length = 0;
    const home = this.spot(this.field.grazing);
    this.herd = { x: home.x, z: home.z, tx: home.x, tz: home.z, moveAt: 30 + this.random() * 30, panicUntil: 0, runHeading: 0 };
    for (const burrow of this.burrows) this.group.remove(burrow.mound);
    this.burrows.length = 0;
    // Three colonies of three burrows, well apart from the herd and from each other.
    const colonies: { x: number; z: number }[] = [];
    for (let colony = 0; colony < 3; colony++) {
      const centre = this.spot(this.field.grazing, [{ ...home, distance: 40 }, ...colonies.map(item => ({ ...item, distance: 45 }))]);
      colonies.push(centre);
      for (let n = 0; n < 3; n++) {
        for (let attempt = 0; attempt < 60; attempt++) {
          const x = centre.x + (this.random() - 0.5) * 14, z = centre.z + (this.random() - 0.5) * 14;
          if (!this.field.walkable(x, z) || this.burrows.some(other => Math.hypot(other.x - x, other.z - z) < 3)) continue;
          this.burrows.push(this.makeBurrow(x, z)); break;
        }
      }
    }
    // Two big marmot burrows, far from the herd, the squirrels and each other.
    const colonyBurrows = this.burrows.length;
    for (let family = 0; family < 2; family++) {
      const spot = this.spot(this.field.grazing, [{ ...home, distance: 40 }, ...colonies.map(item => ({ ...item, distance: 40 })), ...this.burrows.slice(colonyBurrows).map(item => ({ x: item.x, z: item.z, distance: 70 }))]);
      this.burrows.push(this.makeBurrow(spot.x, spot.z, marmotSize * 0.8));
    }
    let saigaIndex = 0, susIndex = 0, marmotIndex = 0, birdIndex = 0;
    const birdHomes = [0, 1, 2].map(() => this.spot(this.field.grazing, [{ ...home, distance: 30 }]));
    for (const c of this.creatures) {
      let place: { x: number; z: number };
      if (c.kind === 'saiga' || c.kind === 'saiga-calf') {
        const angle = saigaIndex * 2.4, ring = 2 + (saigaIndex % 3) * 1.6; saigaIndex++;
        c.slot = { x: Math.cos(angle) * ring, z: Math.sin(angle) * ring }; place = { x: home.x + c.slot.x, z: home.z + c.slot.z };
      } else if (c.kind === 'steppe-marmot') {
        // A family of marmots shares one big burrow, the next family another.
        const index = marmotIndex++, burrow = this.burrows[colonyBurrows + (index < 3 ? 0 : 1) % Math.max(1, this.burrows.length - colonyBurrows)] ?? this.burrows[0]; c.burrow = this.burrows.indexOf(burrow);
        place = burrow ? { x: burrow.x + (this.random() - 0.5) * 4, z: burrow.z + (this.random() - 0.5) * 4 } : home;
      } else if (c.kind === 'little-suslik') {
        const burrow = this.burrows[susIndex++ % Math.max(1, colonyBurrows)]; c.burrow = this.burrows.indexOf(burrow);
        place = burrow ? { x: burrow.x + (this.random() - 0.5) * 2.5, z: burrow.z + (this.random() - 0.5) * 2.5 } : home;
      } else place = birdHomes[birdIndex++ % birdHomes.length];
      const state: State = digs(c.kind) ? (this.random() < 0.5 ? 'sentinel' : 'forage') : c.kind === 'bustard' ? 'forage' : 'graze';
      Object.assign(c, { x: place.x, z: place.z, heading: this.random() * TAU, speed: 0, state, timer: 2 + this.random() * 6, hide: 0, hiddenUntil: 0, fleeUntil: 0, callAt: -9, head: 0, headYaw: 0, paw: 0, crouch: 0, watch: 0 });
      c.y = this.field.ground(c.x, c.z); c.lastHeading = c.heading;
      c.animal.mood = 'idle'; c.animal.warning = undefined; c.animal.home.set(c.x, c.y, c.z); c.animal.mesh.visible = true;
      this.pose(c, 0);
    }
  }

  /** A burrow of the desert's design (a heap of dug-out earth, a ragged mouth with a dark throat, crumbled clods round the lip), turned at random; the animals go in and out at the mouth. */
  private makeBurrow(x: number, z: number, size = 1): Burrow {
    const mound = createBurrow(this.burrows.length + 1), raw = mound.userData.entrance as { x: number; z: number; top: number }, turn = this.random() * TAU, scale = size;
    mound.scale.setScalar(scale); mound.position.set(x, this.field.ground(x, z), z); mound.rotation.y = turn; mound.name = size > 1 ? 'Marmot burrow' : 'Ground squirrel burrow';
    this.group.add(mound);
    // The mouth's place in the world: the mound turned about the vertical axis.
    const mx = x + raw.x * scale * Math.cos(turn) + raw.z * scale * Math.sin(turn), mz = z - raw.x * scale * Math.sin(turn) + raw.z * scale * Math.cos(turn);
    return { x: mx, z: mz, mound, top: raw.top * scale, size: scale };
  }

  // --- Movement ------------------------------------------------------------------------------------------------------

  /** Turns toward `desired` and steps if the ground ahead is open, sidestepping obstacles. Returns whether it moved. */
  private steer(c: Creature, desired: number, speed: number, delta: number, turnRate = 3): boolean {
    let chosen: number | null = null;
    for (const offset of [0, 0.45, -0.45, 0.9, -0.9, 1.5, -1.5, 2.3, -2.3]) {
      const heading = desired + offset, reach = Math.max(1, speed * 0.35);
      if (this.field.walkable(c.x + Math.sin(heading) * reach, c.z + Math.cos(heading) * reach)) { chosen = heading; break; }
    }
    if (chosen === null) { c.speed *= 0.8; return false; }
    const diff = angleDifference(chosen, c.heading);
    c.heading += Math.sign(diff) * Math.min(Math.abs(diff), delta * turnRate * (1 + speed * 0.15));
    const slow = Math.max(0.3, Math.cos(Math.min(Math.abs(diff), 1.3)));
    c.speed += (speed * slow - c.speed) * Math.min(1, delta * 4);
    c.x += Math.sin(c.heading) * c.speed * delta; c.z += Math.cos(c.heading) * c.speed * delta;
    return true;
  }
  private toward(c: Creature, x: number, z: number): number { return Math.atan2(x - c.x, z - c.z); }
  private turnToward(c: Creature, heading: number, delta: number, rate: number): void {
    const diff = angleDifference(heading, c.heading);
    c.heading += THREE.MathUtils.clamp(diff * Math.min(1, delta * 5), -rate * delta, rate * delta);
  }

  // --- Update ------------------------------------------------------------------------------------------------------

  update(delta: number, viewer: THREE.Vector3, hooks?: TurtleHooks): void {
    delta = Math.min(delta, 0.05); if (delta <= 0) return;
    this.elapsed += delta; this.hooks = hooks;
    // The herd's anchor drifts to a new patch of grass every minute or so, at a walk.
    if (this.elapsed >= this.herd.moveAt && this.elapsed > this.herd.panicUntil) {
      const next = this.spot(this.field.grazing, [{ x: viewer.x, z: viewer.z, distance: 30 }]);
      this.herd.tx = next.x; this.herd.tz = next.z; this.herd.moveAt = this.elapsed + 50 + this.random() * 60;
    }
    const gap = Math.hypot(this.herd.tx - this.herd.x, this.herd.tz - this.herd.z);
    if (gap > 1) {
      const step = Math.min(gap, 1.1 * delta), angle = Math.atan2(this.herd.tx - this.herd.x, this.herd.tz - this.herd.z);
      const nx = this.herd.x + Math.sin(angle) * step, nz = this.herd.z + Math.cos(angle) * step;
      if (this.field.walkable(nx, nz)) { this.herd.x = nx; this.herd.z = nz; } else { this.herd.tx = this.herd.x; this.herd.tz = this.herd.z; }
    }
    for (const c of this.creatures) {
      const distance = Math.hypot(viewer.x - c.x, viewer.z - c.z);
      // Far from the walker an animal only needs its place on the ground, not its legs.
      if (distance > 190 && c.state !== 'run') { c.animal.home.set(c.x, c.y, c.z); c.animal.mesh.position.set(c.x, c.y, c.z); continue; }
      if (c.state === 'hidden') { if (this.elapsed >= c.hiddenUntil) this.emerge(c, viewer); continue; }
      // Going down nose first, or coming up out of the hole: the animal sinks or rises through the mouth, never blinks in or out.
      if (c.state === 'dive') {
        c.speed = 0; c.hide = Math.min(1, c.hide + delta * 2.6);
        if (c.hide >= 0.99) { c.state = 'hidden'; c.hiddenUntil = this.elapsed + 20 + this.random() * 30; c.animal.mesh.visible = false; }
        else this.pose(c, delta);
        continue;
      }
      if (c.state === 'emerge') {
        c.speed = 0; c.hide = Math.max(0, c.hide - delta * 2.2);
        if (c.hide <= 0) Object.assign(c, { state: 'sentinel', timer: 5 + this.random() * 4, hide: 0 });
        this.pose(c, delta);
        continue;
      }
      const animal = c.animal;
      if (hooks) {
        const alreadyWarning = !!animal.warning, wasFleeing = animal.mood === 'fleeing', called = hooks.advance(animal, distance, delta);
        if (called) { hooks.cry(animal, distance, !alreadyWarning); c.callAt = this.elapsed; }
        if (!wasFleeing && animal.mood === 'fleeing') hooks.flee(animal);
      }
      if (animal.warning && c.state !== 'run') { if (c.state !== 'alert') { c.state = 'alert'; c.timer = 0; } this.alarmHerd(c, viewer, false); }
      else if (animal.mood === 'fleeing' && c.state !== 'run') this.startRun(c, viewer);
      this.step(c, delta, viewer, distance);
    }
    // Saigas and bustards keep a body's width apart.
    const bodies = this.creatures.filter(c => c.state !== 'hidden' && (c.quad || c.bird) && Math.hypot(viewer.x - c.x, viewer.z - c.z) < 210);
    for (let a = 0; a < bodies.length; a++) for (let b = a + 1; b < bodies.length; b++) {
      const first = bodies[a], second = bodies[b], dx = second.x - first.x, dz = second.z - first.z; if (Math.abs(dx) > 2.4 || Math.abs(dz) > 2.4) continue;
      const gap = Math.hypot(dx, dz), need = (first.quad ? 0.55 : 0.4) + (second.quad ? 0.55 : 0.4); if (gap >= need) continue;
      const nx = gap > 0.001 ? dx / gap : Math.sin(first.seed), nz = gap > 0.001 ? dz / gap : Math.cos(first.seed), push = Math.min(need - gap, 2 * delta) / 2;
      if (this.field.walkable(first.x - nx * push, first.z - nz * push)) { first.x -= nx * push; first.z -= nz * push; }
      if (this.field.walkable(second.x + nx * push, second.z + nz * push)) { second.x += nx * push; second.z += nz * push; }
    }
    for (const c of this.creatures) if (c.state !== 'hidden' && Math.hypot(viewer.x - c.x, viewer.z - c.z) < 210) this.pose(c, delta);
  }

  /** One saiga's alarm puts the rest of the herd on its guard, and its flight starts them all. */
  private alarmHerd(c: Creature, viewer: THREE.Vector3, run: boolean): void {
    if (c.kind !== 'saiga' && c.kind !== 'saiga-calf') return;
    for (const other of this.creatures) {
      if (other === c || (other.kind !== 'saiga' && other.kind !== 'saiga-calf') || other.state === 'run') continue;
      if (run) this.startRun(other, viewer);
      else if (other.state !== 'alert') { other.state = 'alert'; other.timer = 0; }
    }
  }

  private startRun(c: Creature, viewer: THREE.Vector3): void {
    c.state = 'run'; c.fleeUntil = this.elapsed + 9 + this.random() * 4; c.timer = 0;
    if (digs(c.kind)) { const burrow = this.burrows[c.burrow ?? 0]; c.slot = burrow ? { x: burrow.x, z: burrow.z } : { x: c.x, z: c.z }; }
    else if (c.kind === 'bustard') c.heading = this.toward(c, c.x + (c.x - viewer.x), c.z + (c.z - viewer.z));
    else {
      c.heading = this.toward(c, c.x + (c.x - viewer.x), c.z + (c.z - viewer.z));
      this.herd.panicUntil = this.elapsed + 14; this.herd.runHeading = c.heading;
      this.alarmHerd(c, viewer, true);
    }
  }

  private emerge(c: Creature, viewer: THREE.Vector3): void {
    const burrow = this.burrows[c.burrow ?? 0];
    c.x = burrow ? burrow.x : c.x; c.z = burrow ? burrow.z : c.z;
    if (Math.hypot(viewer.x - c.x, viewer.z - c.z) < 14) { c.hiddenUntil = this.elapsed + 6; return; }
    Object.assign(c, { state: 'emerge', timer: 0, speed: 0, fleeUntil: 0, hide: 1 });
    c.animal.mood = 'idle'; c.animal.warning = undefined; c.animal.mesh.visible = true; c.y = this.field.ground(c.x, c.z);
  }

  private settle(c: Creature, state: State, timer: number): void {
    c.state = state; c.timer = timer; c.animal.mood = 'idle'; c.animal.warning = undefined;
  }

  private step(c: Creature, delta: number, viewer: THREE.Vector3, distance: number): void {
    c.timer -= delta;
    const toViewer = this.toward(c, viewer.x, viewer.z) + viewerFacingOffset(c.rank, c.seed), rule = animalRules[c.kind];
    if (c.kind === 'saiga' || c.kind === 'saiga-calf') {
      switch (c.state) {
        case 'alert': {
          c.speed *= 0.8; this.turnToward(c, toViewer, delta, 2.2);
          if (!c.animal.warning && c.animal.mood !== 'fleeing' && distance > rule.alert) this.settle(c, 'graze', 4 + this.random() * 6);
          return;
        }
        case 'run': {
          // The whole herd gallops the same way, the young keeping to the herd's heels; each swerves round obstacles on its own.
          const away = this.herd.panicUntil > this.elapsed ? this.herd.runHeading + Math.sin(this.elapsed * 0.5 + c.seed) * 0.35 : this.toward(c, c.x - (viewer.x - c.x), c.z - (viewer.z - c.z));
          this.steer(c, away, c.kind === 'saiga' ? 9.2 : 8, delta, 4);
          if (distance > rule.safe || this.elapsed > c.fleeUntil) {
            this.herd.x = c.x - c.slot.x; this.herd.z = c.z - c.slot.z; this.herd.tx = this.herd.x; this.herd.tz = this.herd.z; this.herd.moveAt = this.elapsed + 30;
            this.settle(c, 'alert', 5 + this.random() * 3); c.speed *= 0.5;
          }
          return;
        }
        default: {
          const slotX = this.herd.x + c.slot.x, slotZ = this.herd.z + c.slot.z, off = Math.hypot(slotX - c.x, slotZ - c.z);
          if (c.state === 'walk') {
            this.steer(c, this.toward(c, slotX, slotZ), 1.2 + Math.min(2.2, off * 0.25), delta, 2.2);
            if (off < 1.5) this.settle(c, 'graze', 4 + this.random() * 8);
          } else {
            c.speed *= 0.85; c.x += Math.sin(c.heading) * c.speed * delta; c.z += Math.cos(c.heading) * c.speed * delta;
            if (off > 6 || (c.timer <= 0 && off > 3)) { c.state = 'walk'; c.timer = 4; }
            else if (c.timer <= 0) { c.state = c.state === 'graze' ? 'rest' : 'graze'; c.timer = 4 + this.random() * 9; c.heading += (this.random() - 0.5) * 1.6; }
          }
          return;
        }
      }
    }
    if (digs(c.kind)) {
      switch (c.state) {
        case 'alert': {
          c.speed *= 0.7; this.turnToward(c, toViewer, delta, 4);
          if (!c.animal.warning && c.animal.mood !== 'fleeing' && distance > rule.alert) this.settle(c, 'sentinel', 3);
          return;
        }
        case 'run': {
          // Down on all fours and straight home, a little slower when the hole is only a few steps off, so the dash is seen.
          const burrow = this.burrows[c.burrow ?? 0], tx = burrow?.x ?? c.slot.x, tz = burrow?.z ?? c.slot.z, gap = Math.hypot(tx - c.x, tz - c.z), size = c.kind === 'steppe-marmot' ? marmotSize : 1;
          this.steer(c, this.toward(c, tx, tz), Math.min(5.4 * (size > 1 ? 0.85 : 1), Math.max(2.8, gap * 1.8)), delta, 8);
          if (gap < 0.3 * size) {
            c.x = tx; c.z = tz; c.speed = 0; c.state = 'dive'; c.hide = 0; c.animal.mood = 'idle'; c.animal.warning = undefined; c.callAt = this.elapsed;
            // A last whistle as it goes down.
            this.hooks?.cry(c.animal, distance, false);
          }
          return;
        }
        case 'sentinel': {
          // Up on the hind legs, looking about: still for several seconds, then a short dart, a nibble, or home for a rest.
          c.speed *= 0.7;
          if (c.timer > 0) return;
          if (!c.outUntil) c.outUntil = this.elapsed + 40 + this.random() * 50;
          const burrow = this.burrows[c.burrow ?? 0], home = burrow ?? { x: c.x, z: c.z }, away = Math.hypot(home.x - c.x, home.z - c.z), size = c.kind === 'steppe-marmot' ? marmotSize : 1;
          if (this.elapsed > c.outUntil) { c.outUntil = 0; this.startRun(c, viewer); c.animal.mood = 'idle'; c.fleeUntil = this.elapsed + 20; return; }
          if (this.random() < 0.6) {
            const wanted = away > 7 * size ? this.toward(c, home.x, home.z) : c.heading + (this.random() - 0.5) * 3.2, len = (1.5 + this.random() * 3.5) * size;
            c.goal = { x: c.x + Math.sin(wanted) * len, z: c.z + Math.cos(wanted) * len };
            if (!this.field.walkable(c.goal.x, c.goal.z)) { c.timer = 1.5; return; }
            c.state = 'walk'; c.timer = 4;
          } else { c.state = 'forage'; c.timer = 3 + this.random() * 4; }
          return;
        }
        case 'walk': {
          // A quick dart to a new spot, then it stops and looks round.
          const goal = c.goal ?? { x: c.x, z: c.z }, gap = Math.hypot(goal.x - c.x, goal.z - c.z);
          this.steer(c, this.toward(c, goal.x, goal.z), 3.4, delta, 8);
          if (gap < 0.25 || c.timer <= 0) { c.speed *= 0.3; c.state = 'sentinel'; c.timer = 3 + this.random() * 5; }
          return;
        }
        default: {
          // 'forage': stands in place nibbling, then lifts its head to look.
          c.speed *= 0.6;
          if (c.timer <= 0) { c.state = 'sentinel'; c.timer = 3 + this.random() * 5; }
          return;
        }
      }
    }
    // Bustard.
    switch (c.state) {
      case 'alert': {
        c.speed *= 0.8; this.turnToward(c, toViewer, delta, 1.6);
        if (!c.animal.warning && c.animal.mood !== 'fleeing' && distance > rule.alert) this.settle(c, 'forage', 5);
        return;
      }
      case 'run': {
        this.steer(c, c.heading + Math.sin(this.elapsed * 0.6 + c.seed) * 0.25, 6.2, delta, 3);
        if (distance > rule.safe || this.elapsed > c.fleeUntil) { this.settle(c, 'alert', 6); c.speed *= 0.4; }
        return;
      }
      default: {
        const walking = c.state === 'forage' ? Math.sin(this.elapsed * 0.45 + c.seed) > -0.25 : c.state === 'walk';
        if (walking) this.steer(c, c.heading + Math.sin(this.elapsed * 0.3 + c.seed * 2) * 0.4, 0.9, delta, 1.4); else c.speed *= 0.8;
        if (c.timer <= 0) { c.state = c.state === 'forage' ? 'peck' : 'forage'; c.timer = 3 + this.random() * 8; }
      }
    }
  }

  // --- Pose --------------------------------------------------------------------------------------------------------

  private pose(c: Creature, delta: number): void {
    const turned = angleDifference(c.heading, c.lastHeading); c.lastHeading = c.heading;
    c.yawRate += ((delta > 0 ? turned / delta : 0) - c.yawRate) * Math.min(1, delta * 8);
    const t = this.elapsed + c.seed, blend = Math.min(1, delta * 7);
    if (c.quad) this.poseSaiga(c, c.quad, t, blend, delta);
    else if (c.sus) this.poseSuslik(c, c.sus, t, blend, delta);
    else if (c.bird) this.poseBustard(c, c.bird, t, blend, delta);
    // Place on the ground and follow its slope.
    c.y = this.field.ground(c.x, c.z);
    const root = c.animal.mesh;
    // A burrower sinks into its hole head first and rises head first; the sink is measured at the animal's own size.
    const size = c.kind === 'steppe-marmot' ? marmotSize : 1, sink = c.hide * 0.36 * size, tilt = c.state === 'dive' ? Math.min(1, c.hide * 2.2) : c.state === 'emerge' ? -0.55 * c.hide : 0, slide = c.state === 'dive' ? 0.14 * size * c.hide : 0;
    // Near its hole a burrower stands on the heap, at the height of the mouth.
    if (digs(c.kind)) { const hole = this.burrows[c.burrow ?? 0]; if (hole) c.y += hole.top * 0.85 * Math.max(0, 1 - Math.hypot(hole.x - c.x, hole.z - c.z) / (0.5 * hole.size)); }
    root.position.set(c.x + Math.sin(c.heading) * slide, c.y - sink, c.z + Math.cos(c.heading) * slide); root.rotation.y = c.heading;
    const reach = digs(c.kind) ? 0.2 * (c.kind === 'steppe-marmot' ? marmotSize : 1) : 0.7, ahead = this.field.ground(c.x + Math.sin(c.heading) * reach, c.z + Math.cos(c.heading) * reach), behind = this.field.ground(c.x - Math.sin(c.heading) * reach, c.z - Math.cos(c.heading) * reach);
    root.rotation.x = -Math.atan2(ahead - behind, reach * 2) * 0.8 + tilt;
    c.animal.mesh.userData.mood = c.animal.mood; c.animal.home.set(c.x, c.y, c.z);
  }

  private poseSaiga(c: Creature, rig: Quadruped, t: number, blend: number, delta: number): void {
    const turn = turnPose({ yawRate: c.yawRate, speed: c.speed, length: c.kind === 'saiga' ? 1.4 : 0.9 }), moving = c.speed > 0.08 || turn.pivot;
    const gait = c.speed > 5 ? saigaGaits.gallop : c.speed > 2.1 ? saigaGaits.trot : saigaGaits.walk;
    let neck = 0.05, pitch = 0, yaw = 0, jaw = 0, ears = 0;
    const calling = this.elapsed - c.callAt < 0.8;
    if (c.state === 'graze') { neck = 1.0 + Math.sin(t * 0.8) * 0.05; pitch = 0.5; yaw = Math.sin(t * 0.3) * 0.15; }
    else if (c.state === 'alert') { neck = -0.12; pitch = -0.06; yaw = Math.sin(t * 0.9) * 0.2; ears = 0.6; jaw = calling ? 0.35 * Math.sin((this.elapsed - c.callAt) / 0.8 * Math.PI) : 0; }
    else if (c.state === 'run') { neck = -0.08; pitch = -0.1 + Math.sin(t * 9) * 0.03; ears = 0.3; }
    else if (c.state === 'rest') { neck = 0.1; yaw = Math.sin(t * 0.45) * 0.3; }
    yaw += turn.headLead;
    c.head += (neck - c.head) * blend; c.headYaw += (yaw - c.headYaw) * Math.min(1, delta * 10);
    rig.neck.rotation.x = c.head; rig.head.rotation.x += (pitch - rig.head.rotation.x) * blend; rig.head.rotation.y = c.headYaw; rig.neck.rotation.y = c.headYaw * 0.3 + turn.neckBend;
    rig.jaw.rotation.x += (jaw - rig.jaw.rotation.x) * Math.min(1, delta * 12);
    const mouth = rig.head.userData.mouth as THREE.Object3D[] | undefined, open = rig.jaw.rotation.x > 0.08;
    if (mouth) for (const part of mouth) part.visible = open;
    const seam = rig.head.userData.seam as THREE.Material | undefined; if (seam) seam.visible = !open;
    rig.tail.rotation.x = c.state === 'alert' || c.state === 'run' ? -0.55 : 0; rig.tail.rotation.y = Math.sin(t * 2.1) * 0.15 + turn.tailSwing;
    if (moving) c.phase = (c.phase + delta * (turn.pivot ? turn.phaseRate : c.speed * gait.duty / gait.stride)) % 1;
    const stride = gait.stride * turn.stepScale;
    const bound = c.speed > 5 ? Math.abs(Math.sin(c.phase * TAU)) * 0.1 : 0;
    rig.body.position.y = rig.stand + bound - (c.state === 'graze' ? 0.03 : 0);
    rig.body.rotation.x = c.state === 'graze' ? 0.08 : c.speed > 5 ? Math.sin(c.phase * TAU) * 0.07 : 0;
    const bodyY = rig.body.position.y;
    rig.legs.forEach((leg, index) => {
      let targetZ = leg.origin.z, lift = 0;
      if (moving) {
        const u = (c.phase + gait.offsets[index]) % 1, half = stride / 2;
        if (u < gait.duty) targetZ = leg.origin.z + half - stride * (u / gait.duty);
        else { const s = (u - gait.duty) / (1 - gait.duty); targetZ = leg.origin.z - half + stride * s; lift = gait.lift * Math.sin(Math.PI * s); }
      }
      placeLeg(leg, targetZ, lift - bodyY, moving ? -0.1 * Math.cos((c.phase + gait.offsets[index]) * TAU) : 0);
    });
  }

  private poseSuslik(c: Creature, rig: SusRig, t: number, blend: number, delta: number): void {
    const turn = turnPose({ yawRate: c.yawRate, speed: c.speed, length: 0.25 }), moving = c.speed > 0.08 || (turn.pivot && c.state !== 'sentinel') || c.state === 'dive', running = c.state === 'run' || c.state === 'dive' || (c.state === 'walk' && c.speed > 0.5);
    // Sitting up (pitch 0) when on watch; dropped forward onto all fours to nibble and scurry.
    const upright = c.state === 'sentinel' || c.state === 'alert';
    const pitchTarget = upright ? 0 : running ? 1.12 : c.state === 'forage' && !moving ? 0.9 : 1.0;
    c.crouch += (pitchTarget - c.crouch) * Math.min(1, delta * (upright ? 6 : 9));
    if (moving) c.phase = (c.phase + delta * (running ? 5.5 : 2.6)) % 1;
    const hop = moving ? Math.abs(Math.sin(c.phase * TAU)) * (running ? 0.05 : 0.018) : 0;
    rig.body.position.y = rig.stand * (1 - 0.28 * smooth(c.crouch, 0, 1)) + hop;
    rig.body.rotation.x = c.crouch + (running ? Math.sin(c.phase * TAU) * 0.08 : 0);
    // On watch the head swings slowly side to side; foraging it dips to the grass.
    const look = upright ? Math.sin(t * 0.7) * 0.45 + Math.sin(t * 2.3) * 0.08 : Math.sin(t * 0.9) * 0.15;
    c.headYaw += (look + turn.headLead - c.headYaw) * Math.min(1, delta * 10);
    rig.head.rotation.y = c.headYaw;
    rig.head.rotation.x = upright ? (c.state === 'alert' ? -0.12 : 0) : -0.55 * smooth(c.crouch, 0, 1) + (c.state === 'forage' && !moving ? 0.25 + Math.sin(t * 6) * 0.08 : 0);
    const calling = this.elapsed - c.callAt < 0.5;
    rig.tail.rotation.x = upright ? (calling ? -0.35 : -0.05) : 0.5 * smooth(c.crouch, 0, 1) - (running ? 0.4 : 0);
    rig.tail.rotation.z = (calling ? Math.sin(t * 22) * 0.12 : 0) + turn.tailSwing * 0.5;
    rig.arms.forEach((arm, index) => {
      // Forepaws held to the chest when sitting; a nibbling squirrel lifts them to its mouth; running, they reach and tuck in step.
      const side = index ? 1 : -1;
      const hold = upright ? -0.35 : c.state === 'forage' && !moving ? -1.0 + Math.sin(t * 6 + index) * 0.15 : Math.sin((c.phase + index * 0.5) * TAU) * 0.7 - 0.5;
      arm.rotation.x += (hold - arm.rotation.x) * Math.min(1, delta * 12); arm.rotation.z = side * 0.05;
    });
    rig.feet.forEach((foot, index) => { foot.rotation.x = moving ? Math.sin((c.phase + index * 0.5) * TAU) * 0.8 : 0; });
    if (blend < 0) return;
  }

  private poseBustard(c: Creature, rig: BustardRig, t: number, blend: number, delta: number): void {
    const running = c.state === 'run', turn = turnPose({ yawRate: c.yawRate, speed: c.speed, length: 0.9 }), moving = c.speed > 0.08 || turn.pivot, gait = running ? birdGait.run : birdGait.walk;
    let neck = 0.1, pitch = 0, yaw = Math.sin(t * 0.5) * 0.25;
    if (c.state === 'alert') { neck = -0.32; pitch = 0.2; yaw = Math.sin(t * 0.8) * 0.35; }
    else if (c.state === 'peck') { const dip = Math.max(0, Math.sin(t * 1.6)); neck = 0.8 * dip + 0.1; pitch = 0.5 * dip; }
    else if (running) { neck = 0.05; pitch = 0.3; yaw = 0; }
    else if (moving) { neck = 0.1 + Math.sin(c.phase * TAU * 2) * 0.12; }
    yaw += turn.headLead * 1.4;
    // On alert it sways and cocks its head, nods and shifts from foot to foot.
    c.watch += ((c.state === 'alert' && !moving ? 1 : 0) - c.watch) * Math.min(1, delta * 3);
    const watch = birdWatch(this.elapsed + c.seed, c.seed, c.watch);
    yaw += watch.yaw * 1.4; pitch += watch.nod * 0.6; neck += watch.nod * 0.5;
    c.head += (neck - c.head) * blend; c.headYaw += (yaw - c.headYaw) * Math.min(1, delta * 10);
    rig.neck.rotation.x = c.head; rig.neck.rotation.y = c.headYaw * 0.5; rig.head.rotation.x += (pitch - rig.head.rotation.x) * blend; rig.head.rotation.y = c.headYaw * 0.5; rig.head.rotation.z = watch.tilt;
    rig.body.rotation.z = watch.sway;
    rig.tail.rotation.x = running ? -0.1 : Math.sin(t * 0.6) * 0.03; rig.tail.rotation.y = turn.tailSwing;
    if (moving) c.phase = (c.phase + delta * (turn.pivot ? turn.phaseRate : c.speed * gait.duty / gait.stride)) % 1;
    const stride = gait.stride * turn.stepScale;
    rig.body.position.y = rig.stand + (moving ? Math.abs(Math.sin(c.phase * TAU)) * (running ? 0.05 : 0.012) : 0);
    rig.body.rotation.x = running ? 0.28 : c.state === 'peck' ? 0.18 * Math.max(0, Math.sin(t * 1.6)) : c.state === 'alert' ? -0.1 : 0;
    const bodyY = rig.body.position.y;
    rig.legs.forEach((leg, index) => {
      let targetZ = leg.origin.z, lift = 0;
      if (moving) {
        const u = (c.phase + index * 0.5) % 1, half = stride / 2;
        if (u < gait.duty) targetZ = leg.origin.z + half - stride * (u / gait.duty);
        else { const s = (u - gait.duty) / (1 - gait.duty); targetZ = leg.origin.z - half + stride * s; lift = gait.lift * Math.sin(Math.PI * s); }
      }
      if (!moving) lift += (index % 2 ? watch.stepR : watch.stepL) * 0.09;
      placeLeg(leg, targetZ, lift - bodyY, 0);
    });
  }
}
