import * as THREE from 'three';
import { createPhotoSaiga } from './highland-photo';
import { createPhotoBustard, createPhotoSuslik } from './steppe-photo';
import { placeLeg } from './highland-models';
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

export type SteppeKind = 'saiga' | 'saiga-calf' | 'little-suslik' | 'bustard';
export const isSteppeCreature = (kind: string): kind is SteppeKind => kind === 'saiga' || kind === 'saiga-calf' || kind === 'little-suslik' || kind === 'bustard';
export const steppePopulation = { saiga: 5, 'saiga-calf': 2, 'little-suslik': 9, bustard: 3 };

type State = 'graze' | 'walk' | 'alert' | 'run' | 'sentinel' | 'forage' | 'burrow' | 'hidden' | 'peck' | 'rest';
interface Creature {
  kind: SteppeKind; animal: AnimalInstance; state: State; timer: number;
  x: number; z: number; y: number; heading: number; speed: number; phase: number; seed: number; lastHeading: number; yawRate: number;
  quad?: Quadruped; sus?: SusRig; bird?: BustardRig;
  /** Offset from the herd's anchor (saigas) or the burrow (squirrels). */
  slot: { x: number; z: number };
  burrow?: number; hiddenUntil: number; callAt: number; fleeUntil: number; head: number; headYaw: number; paw: number; crouch: number;
}
interface Burrow { x: number; z: number; mound: THREE.Object3D }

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
    const sus = kind === 'little-suslik' ? createPhotoSuslik(index % 4 === 3) : undefined;
    const bird = kind === 'bustard' ? createPhotoBustard() : undefined;
    const root = (quad?.root ?? sus?.root ?? bird?.root)!;
    if (!root) return;
    root.rotation.order = 'YXZ'; root.userData.animalKind = kind; this.group.add(root);
    const animal: AnimalInstance = { kind, mesh: root, mood: 'idle', direction: new THREE.Vector3(0, 0, 1), phase: this.random() * 6, home: new THREE.Vector3() };
    this.creatures.push({ kind, animal, quad, sus, bird, state: 'graze', timer: 0, x: 0, z: 0, y: 0, heading: 0, speed: 0, phase: this.random(), seed: this.random() * 100, lastHeading: 0, yawRate: 0, slot: { x: 0, z: 0 }, hiddenUntil: 0, callAt: -9, fleeUntil: 0, head: 0, headYaw: 0, paw: 0, crouch: 0 });
  }

  /** A random spot on the open plain, at least `apart` metres from every point in `avoid`. */
  private spot(test: (x: number, z: number) => boolean, avoid: { x: number; z: number; distance: number }[] = []): { x: number; z: number } {
    const { x0, x1, z0, z1 } = this.field.bounds;
    for (let attempt = 0; attempt < 4000; attempt++) {
      const x = x0 + this.random() * (x1 - x0), z = z0 + this.random() * (z1 - z0);
      if (!test(x, z) || avoid.some(item => Math.hypot(item.x - x, item.z - z) < item.distance)) continue;
      return { x, z };
    }
    return { x: (x0 + x1) / 2, z: (z0 + z1) / 2 };
  }

  reset(): void {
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
    let saigaIndex = 0, susIndex = 0, birdIndex = 0;
    const birdHomes = [0, 1, 2].map(() => this.spot(this.field.grazing, [{ ...home, distance: 30 }]));
    for (const c of this.creatures) {
      let place: { x: number; z: number };
      if (c.kind === 'saiga' || c.kind === 'saiga-calf') {
        const angle = saigaIndex * 2.4, ring = 2 + (saigaIndex % 3) * 1.6; saigaIndex++;
        c.slot = { x: Math.cos(angle) * ring, z: Math.sin(angle) * ring }; place = { x: home.x + c.slot.x, z: home.z + c.slot.z };
      } else if (c.kind === 'little-suslik') {
        const burrow = this.burrows[susIndex++ % Math.max(1, this.burrows.length)]; c.burrow = this.burrows.indexOf(burrow);
        place = burrow ? { x: burrow.x + (this.random() - 0.5) * 2.5, z: burrow.z + (this.random() - 0.5) * 2.5 } : home;
      } else place = birdHomes[birdIndex++ % birdHomes.length];
      const state: State = c.kind === 'little-suslik' ? (this.random() < 0.5 ? 'sentinel' : 'forage') : c.kind === 'bustard' ? 'forage' : 'graze';
      Object.assign(c, { x: place.x, z: place.z, heading: this.random() * TAU, speed: 0, state, timer: 2 + this.random() * 6, hiddenUntil: 0, fleeUntil: 0, callAt: -9, head: 0, headYaw: 0, paw: 0, crouch: 0 });
      c.y = this.field.ground(c.x, c.z); c.lastHeading = c.heading;
      c.animal.mood = 'idle'; c.animal.warning = undefined; c.animal.home.set(c.x, c.y, c.z); c.animal.mesh.visible = true;
      this.pose(c, 0);
    }
  }

  private makeBurrow(x: number, z: number): Burrow {
    const mound = new THREE.Group(), earth = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 8), new THREE.MeshStandardMaterial({ color: '#8d7650', roughness: 1 }));
    earth.scale.set(1, 0.32, 1);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.1, 12), new THREE.MeshBasicMaterial({ color: '#150f08' }));
    hole.rotation.x = -Math.PI / 2; hole.position.set(0.05, 0.1, 0.06);
    mound.add(earth, hole); mound.position.set(x, this.field.ground(x, z) - 0.02, z); mound.name = 'Ground squirrel burrow';
    earth.receiveShadow = true; this.group.add(mound);
    return { x, z, mound };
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
    this.elapsed += delta;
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
      if (distance > 190 && c.state !== 'run') { c.animal.home.set(c.x, c.y, c.z); continue; }
      if (c.state === 'hidden') { if (this.elapsed >= c.hiddenUntil) this.emerge(c, viewer); continue; }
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
    if (c.kind === 'little-suslik') { const burrow = this.burrows[c.burrow ?? 0]; c.slot = burrow ? { x: burrow.x, z: burrow.z } : { x: c.x, z: c.z }; }
    else if (c.kind === 'bustard') c.heading = this.toward(c, c.x + (c.x - viewer.x), c.z + (c.z - viewer.z));
    else {
      c.heading = this.toward(c, c.x + (c.x - viewer.x), c.z + (c.z - viewer.z));
      this.herd.panicUntil = this.elapsed + 14; this.herd.runHeading = c.heading;
      this.alarmHerd(c, viewer, true);
    }
  }

  private emerge(c: Creature, viewer: THREE.Vector3): void {
    const burrow = this.burrows[c.burrow ?? 0];
    c.x = burrow ? burrow.x + 0.35 : c.x; c.z = burrow ? burrow.z + 0.2 : c.z;
    if (Math.hypot(viewer.x - c.x, viewer.z - c.z) < 14) { c.hiddenUntil = this.elapsed + 6; return; }
    Object.assign(c, { state: 'sentinel', timer: 5 + this.random() * 4, speed: 0, fleeUntil: 0 });
    c.animal.mood = 'idle'; c.animal.warning = undefined; c.animal.mesh.visible = true; c.y = this.field.ground(c.x, c.z);
  }

  private settle(c: Creature, state: State, timer: number): void {
    c.state = state; c.timer = timer; c.animal.mood = 'idle'; c.animal.warning = undefined;
  }

  private step(c: Creature, delta: number, viewer: THREE.Vector3, distance: number): void {
    c.timer -= delta;
    const toViewer = this.toward(c, viewer.x, viewer.z), rule = animalRules[c.kind];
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
    if (c.kind === 'little-suslik') {
      switch (c.state) {
        case 'alert': {
          c.speed *= 0.7; this.turnToward(c, toViewer, delta, 4);
          if (!c.animal.warning && c.animal.mood !== 'fleeing' && distance > rule.alert) this.settle(c, 'sentinel', 3);
          return;
        }
        case 'run': {
          const burrow = this.burrows[c.burrow ?? 0], tx = burrow?.x ?? c.slot.x, tz = burrow?.z ?? c.slot.z;
          this.steer(c, this.toward(c, tx, tz), 5.4, delta, 8);
          if (Math.hypot(tx - c.x, tz - c.z) < 0.7) { c.state = 'hidden'; c.hiddenUntil = this.elapsed + 14 + this.random() * 18; c.animal.mesh.visible = false; c.animal.mood = 'idle'; c.animal.warning = undefined; c.speed = 0; }
          return;
        }
        case 'sentinel': {
          c.speed *= 0.8;
          if (c.timer <= 0) { c.state = 'forage'; c.timer = 5 + this.random() * 9; c.heading = this.random() * TAU; }
          return;
        }
        default: {
          // Short scurries between nibbles, never far from the burrow.
          const burrow = this.burrows[c.burrow ?? 0], home = burrow ?? { x: c.x, z: c.z }, away = Math.hypot(home.x - c.x, home.z - c.z);
          const walking = Math.sin(this.elapsed * 0.9 + c.seed) > 0.2;
          if (walking) this.steer(c, away > 7 ? this.toward(c, home.x, home.z) : c.heading + Math.sin(this.elapsed * 0.7 + c.seed) * 0.5, 1.4, delta, 3); else c.speed *= 0.7;
          if (c.timer <= 0) { c.state = 'sentinel'; c.timer = 4 + this.random() * 8; }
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
    root.position.set(c.x, c.y, c.z); root.rotation.y = c.heading;
    const reach = c.kind === 'little-suslik' ? 0.2 : 0.7, ahead = this.field.ground(c.x + Math.sin(c.heading) * reach, c.z + Math.cos(c.heading) * reach), behind = this.field.ground(c.x - Math.sin(c.heading) * reach, c.z - Math.cos(c.heading) * reach);
    root.rotation.x = -Math.atan2(ahead - behind, reach * 2) * 0.8;
    c.animal.mesh.userData.mood = c.animal.mood; c.animal.home.set(c.x, c.y, c.z);
  }

  private poseSaiga(c: Creature, rig: Quadruped, t: number, blend: number, delta: number): void {
    const moving = c.speed > 0.08 || (Math.abs(c.yawRate) > 0.3 && c.speed <= 0.08);
    const gait = c.speed > 5 ? saigaGaits.gallop : c.speed > 2.1 ? saigaGaits.trot : saigaGaits.walk;
    let neck = 0.05, pitch = 0, yaw = 0, jaw = 0, ears = 0;
    const calling = this.elapsed - c.callAt < 0.8;
    if (c.state === 'graze') { neck = 1.0 + Math.sin(t * 0.8) * 0.05; pitch = 0.5; yaw = Math.sin(t * 0.3) * 0.15; }
    else if (c.state === 'alert') { neck = -0.12; pitch = -0.06; yaw = Math.sin(t * 0.9) * 0.2; ears = 0.6; jaw = calling ? 0.35 * Math.sin((this.elapsed - c.callAt) / 0.8 * Math.PI) : 0; }
    else if (c.state === 'run') { neck = -0.08; pitch = -0.1 + Math.sin(t * 9) * 0.03; ears = 0.3; }
    else if (c.state === 'rest') { neck = 0.1; yaw = Math.sin(t * 0.45) * 0.3; }
    c.head += (neck - c.head) * blend; c.headYaw += (yaw - c.headYaw) * Math.min(1, delta * 10);
    rig.neck.rotation.x = c.head; rig.head.rotation.x += (pitch - rig.head.rotation.x) * blend; rig.head.rotation.y = c.headYaw; rig.neck.rotation.y = c.headYaw * 0.3;
    rig.jaw.rotation.x += (jaw - rig.jaw.rotation.x) * Math.min(1, delta * 12);
    const mouth = rig.head.userData.mouth as THREE.Object3D[] | undefined, open = rig.jaw.rotation.x > 0.08;
    if (mouth) for (const part of mouth) part.visible = open;
    const seam = rig.head.userData.seam as THREE.Material | undefined; if (seam) seam.visible = !open;
    rig.tail.rotation.x = c.state === 'alert' || c.state === 'run' ? -0.55 : 0; rig.tail.rotation.y = Math.sin(t * 2.1) * 0.15;
    if (moving) c.phase = (c.phase + delta * c.speed * gait.duty / gait.stride) % 1;
    const bound = c.speed > 5 ? Math.abs(Math.sin(c.phase * TAU)) * 0.1 : 0;
    rig.body.position.y = rig.stand + bound - (c.state === 'graze' ? 0.03 : 0);
    rig.body.rotation.x = c.state === 'graze' ? 0.08 : c.speed > 5 ? Math.sin(c.phase * TAU) * 0.07 : 0;
    const bodyY = rig.body.position.y;
    rig.legs.forEach((leg, index) => {
      let targetZ = leg.origin.z, lift = 0;
      if (moving) {
        const u = (c.phase + gait.offsets[index]) % 1, half = gait.stride / 2;
        if (u < gait.duty) targetZ = leg.origin.z + half - gait.stride * (u / gait.duty);
        else { const s = (u - gait.duty) / (1 - gait.duty); targetZ = leg.origin.z - half + gait.stride * s; lift = gait.lift * Math.sin(Math.PI * s); }
      }
      placeLeg(leg, targetZ, lift - bodyY, moving ? -0.1 * Math.cos((c.phase + gait.offsets[index]) * TAU) : 0);
    });
  }

  private poseSuslik(c: Creature, rig: SusRig, t: number, blend: number, delta: number): void {
    const moving = c.speed > 0.08, running = c.state === 'run';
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
    c.headYaw += (look - c.headYaw) * Math.min(1, delta * 10);
    rig.head.rotation.y = c.headYaw;
    rig.head.rotation.x = upright ? (c.state === 'alert' ? -0.12 : 0) : -0.55 * smooth(c.crouch, 0, 1) + (c.state === 'forage' && !moving ? 0.25 + Math.sin(t * 6) * 0.08 : 0);
    const calling = this.elapsed - c.callAt < 0.5;
    rig.tail.rotation.x = upright ? (calling ? -0.35 : -0.05) : 0.5 * smooth(c.crouch, 0, 1) - (running ? 0.4 : 0);
    rig.tail.rotation.z = calling ? Math.sin(t * 22) * 0.12 : 0;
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
    const running = c.state === 'run', moving = c.speed > 0.08, gait = running ? birdGait.run : birdGait.walk;
    let neck = 0.1, pitch = 0, yaw = Math.sin(t * 0.5) * 0.25;
    if (c.state === 'alert') { neck = -0.32; pitch = 0.2; yaw = Math.sin(t * 0.8) * 0.35; }
    else if (c.state === 'peck') { const dip = Math.max(0, Math.sin(t * 1.6)); neck = 0.8 * dip + 0.1; pitch = 0.5 * dip; }
    else if (running) { neck = 0.05; pitch = 0.3; yaw = 0; }
    else if (moving) { neck = 0.1 + Math.sin(c.phase * TAU * 2) * 0.12; }
    c.head += (neck - c.head) * blend; c.headYaw += (yaw - c.headYaw) * Math.min(1, delta * 10);
    rig.neck.rotation.x = c.head; rig.neck.rotation.y = c.headYaw * 0.5; rig.head.rotation.x += (pitch - rig.head.rotation.x) * blend; rig.head.rotation.y = c.headYaw * 0.5;
    rig.tail.rotation.x = running ? -0.1 : Math.sin(t * 0.6) * 0.03;
    if (moving) c.phase = (c.phase + delta * c.speed * gait.duty / gait.stride) % 1;
    rig.body.position.y = rig.stand + (moving ? Math.abs(Math.sin(c.phase * TAU)) * (running ? 0.05 : 0.012) : 0);
    rig.body.rotation.x = running ? 0.28 : c.state === 'peck' ? 0.18 * Math.max(0, Math.sin(t * 1.6)) : c.state === 'alert' ? -0.1 : 0;
    const bodyY = rig.body.position.y;
    rig.legs.forEach((leg, index) => {
      let targetZ = leg.origin.z, lift = 0;
      if (moving) {
        const u = (c.phase + index * 0.5) % 1, half = gait.stride / 2;
        if (u < gait.duty) targetZ = leg.origin.z + half - gait.stride * (u / gait.duty);
        else { const s = (u - gait.duty) / (1 - gait.duty); targetZ = leg.origin.z - half + gait.stride * s; lift = gait.lift * Math.sin(Math.PI * s); }
      }
      placeLeg(leg, targetZ, lift - bodyY, 0);
    });
  }
}
