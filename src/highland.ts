import * as THREE from 'three';
import { mountainScale, spurStretch, zoneLevel } from './mountain';
import { createArgali, createLynx, placeLeg } from './highland-models';
import { turnPose, viewerFacingOffset } from './turning';
import { createPhotoArgali, createPhotoLynx, createPhotoSnowLeopard } from './highland-photo';
import type { Quadruped } from './highland-models';
import type { AnimalInstance } from './wildlife';
import type { TurtleHooks } from './turtle';

/**
 * The mountain's argali herd (three huge horned sheep and two lambs) and its lynxes (two adults and a kitten).
 * Argali graze the bare rock and the edge of the snow; lynxes prowl the same slopes and meadow edge, and when a lynx sights the herd it
 * hides, creeps up and charges. The herd runs the ring of the mountain for fifty seconds, then each argali makes one great leap out of sight,
 * which the lynx will not follow: it stops and watches. Both species threaten a walker, call three times and then run.
 */
export interface HighlandField {
  ground(x: number, z: number): number;
  /** Open ground where the animals may stand (the upper mountain, clear of decks, brooks, trees and the edge of the world). */
  walkable(x: number, z: number): boolean;
  centre: { x: number; z: number };
  /** Fraction of the mountain's height at a point. */
  altitude(x: number, z: number): number;
  /** Radius of the ring the herd runs round. */
  ringRadius: number;
}

export type HighlandKind = 'argali' | 'argali-lamb' | 'lynx' | 'lynx-kitten' | 'snow-leopard';
export const isHighland = (kind: string): kind is HighlandKind => kind === 'argali' || kind === 'argali-lamb' || kind === 'lynx' || kind === 'lynx-kitten' || kind === 'snow-leopard';
export const highlandPopulation = { argali: 3, 'argali-lamb': 2, lynx: 2, 'lynx-kitten': 1, 'snow-leopard': 1 };
export type { HighlandSound } from './highland-voice';

type State = 'rest' | 'graze' | 'walk' | 'threat' | 'run' | 'leap' | 'gone' | 'stalk' | 'creep' | 'chase' | 'watch' | 'follow' | 'charge';
export interface Beast {
  /** Snow leopard: 0 calm, 1 snarled at the charge, 2 snarled at the spring. */ snarled?: number;
  kind: HighlandKind; animal: AnimalInstance; rig: Quadruped;
  x: number; z: number; y: number; heading: number; speed: number; phase: number; state: State; timer: number; seed: number;
  target?: { x: number; z: number };
  crouch: number; headYaw: number; neckPitch: number; headPitch: number; jawOpen: number; earBack: number; pawRaise: number;
  /** A short hop (or the great escape leap) in progress. */
  jump?: { fromX: number; fromZ: number; toX: number; toZ: number; t: number; duration: number; height: number; escape: boolean };
  nextHopAt: number; panic?: { until: number; spin: 1 | -1; ring: number; lynx: Beast };
  goneUntil: number; fleeing: boolean; callAt: number;
  /** Seconds into a charge, and the turning rate (rad/s) that makes the feet step when the body pivots. */
  chargeT: number; lastHeading: number; yawRate: number;
  /** Place in the group of its kind: decides how far to one side it looks when it faces the walker. */
  rank: number;
  /** 0-1 how far a snow leopard has risen onto its hind legs, and whether its final leap is under way (it cannot turn back). */
  rear?: number; strike?: boolean;
}

interface Hunt { lynx: Beast; prey: Beast; phase: 'hide' | 'creep' | 'chase'; t: number; chaseT: number }

const TAU = Math.PI * 2;
const angleDifference = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const smooth = (value: number, from: number, to: number) => { const t = Math.min(1, Math.max(0, (value - from) / (to - from))); return t * t * (3 - 2 * t); };
function generator(seed: number): () => number {
  let state = (seed * 2654435761) >>> 0 || 1;
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
}

const argaliGaits = {
  walk: { stride: 0.55, duty: 0.64, lift: 0.1, offsets: [0, 0.5, 0.75, 0.25] },
  pivot: { stride: 0.25, duty: 0.6, lift: 0.08, offsets: [0, 0.5, 0.75, 0.25] },
  trot: { stride: 0.85, duty: 0.5, lift: 0.16, offsets: [0, 0.5, 0.5, 0] },
  gallop: { stride: 1.5, duty: 0.34, lift: 0.34, offsets: [0.5, 0.6, 0, 0.1] },
};
const lynxGaits = {
  walk: { stride: 0.42, duty: 0.62, lift: 0.08, offsets: [0, 0.5, 0.75, 0.25] },
  pivot: { stride: 0.2, duty: 0.6, lift: 0.07, offsets: [0, 0.5, 0.75, 0.25] },
  trot: { stride: 0.7, duty: 0.5, lift: 0.13, offsets: [0, 0.5, 0.5, 0] },
  gallop: { stride: 1.7, duty: 0.32, lift: 0.3, offsets: [0.5, 0.6, 0, 0.1] },
};

export class HighlandLife {
  readonly beasts: Beast[] = [];
  private readonly field: HighlandField;
  private readonly random: () => number;
  private readonly group = new THREE.Group();
  private elapsed = 0;
  private hunt: Hunt | null = null;
  private huntCooldown = 25;
  private herd = { x: 0, z: 0, moveAt: 0 };
  private readonly seed: number;

  constructor(parent: THREE.Object3D, field: HighlandField, random: () => number) {
    this.field = field; this.random = random; this.seed = Math.floor(random() * 1e6);
    this.group.name = 'Highland animals'; parent.add(this.group);
    const make = (kind: HighlandKind): void => {
      const rig = kind === 'argali' || kind === 'argali-lamb'
        ? createPhotoArgali(kind === 'argali-lamb') ?? createArgali({ lamb: kind === 'argali-lamb' })
        : kind === 'snow-leopard' ? createPhotoSnowLeopard() ?? this.scaled(createLynx({}), 1.35)
        : createPhotoLynx(kind === 'lynx-kitten') ?? createLynx({ kitten: kind === 'lynx-kitten' });
      rig.root.rotation.order = 'YXZ'; rig.root.userData.animalKind = kind; this.group.add(rig.root);
      const animal: AnimalInstance = { kind, mesh: rig.root, mood: 'idle', direction: new THREE.Vector3(0, 0, 1), phase: random() * 6, home: new THREE.Vector3() };
      this.beasts.push({ rank: this.beasts.filter(other => other.kind === kind).length, kind, animal, rig, x: 0, z: 0, y: 0, heading: 0, speed: 0, phase: random(), state: 'rest', timer: 0, seed: random() * 100, crouch: 0, headYaw: 0, neckPitch: 0, headPitch: 0, jawOpen: 0, earBack: 0, pawRaise: 0, nextHopAt: 0, goneUntil: 0, fleeing: false, callAt: -99, chargeT: 0, lastHeading: 0, yawRate: 0 });
    };
    for (const kind of Object.keys(highlandPopulation) as HighlandKind[]) for (let index = 0; index < highlandPopulation[kind]; index++) make(kind);
    this.reset();
  }

  get animals(): AnimalInstance[] { return this.beasts.map(beast => beast.animal); }
  private get argali(): Beast[] { return this.beasts.filter(beast => beast.kind === 'argali' || beast.kind === 'argali-lamb'); }
  private get lynxes(): Beast[] { return this.beasts.filter(beast => beast.kind === 'lynx'); }
  private scaled(rig: Quadruped, size: number): Quadruped { rig.root.scale.setScalar(size); return rig; }
  private isArgali(beast: Beast): boolean { return beast.kind === 'argali' || beast.kind === 'argali-lamb'; }

  /**
   * A walkable spot in the grazing band (upper meadow edge, rock and the edge of the snow), not too close to `avoid`. The first tries only
   * take level ground (a terrace shelf or a shoulder), so herds and hunters gather on the ledges; failing that, any walkable slope will do.
   */
  private spot(low: number, high: number, avoid?: { x: number; z: number; distance: number }[]): { x: number; z: number } {
    const ground = this.field.ground, level = (x: number, z: number) => Math.max(Math.abs(ground(x + 1, z) - ground(x - 1, z)), Math.abs(ground(x, z + 1) - ground(x, z - 1))) / 2 < 0.5;
    for (let attempt = 0; attempt < 2000; attempt++) {
      const angle = this.random() * TAU, reach = (4 + this.random() * 22) * mountainScale * spurStretch(angle), x = this.field.centre.x + Math.cos(angle) * reach, z = this.field.centre.z + Math.sin(angle) * reach, q = this.field.altitude(x, z);
      if (q < low || q > high || !this.field.walkable(x, z)) continue;
      if (avoid?.some(item => Math.hypot(item.x - x, item.z - z) < item.distance)) continue;
      if (attempt < 1200 && !level(x, z)) continue;
      return { x, z };
    }
    return { x: this.field.centre.x - 12 * mountainScale, z: this.field.centre.z + 4 * mountainScale };
  }

  reset(): void {
    this.hunt = null; this.huntCooldown = 30 + this.random() * 30;
    const home = this.spot(zoneLevel('meadow', 0.7), zoneLevel('snow', 0.17));
    this.herd = { x: home.x, z: home.z, moveAt: 40 + this.random() * 40 };
    const lynxHomes = [this.spot(zoneLevel('meadow', 0.2), zoneLevel('rock', 0.67), [{ ...home, distance: 24 }])];
    lynxHomes.push(this.spot(zoneLevel('meadow', 0.2), zoneLevel('rock', 0.67), [{ ...home, distance: 24 }, { ...lynxHomes[0], distance: 18 }]));
    const leopardHome = this.spot(zoneLevel('meadow', 0.6), zoneLevel('snow', 0.08), [{ ...home, distance: 26 }, ...lynxHomes.map(spot => ({ ...spot, distance: 22 }))]);
    let lynxIndex = 0, argaliIndex = 0;
    for (const beast of this.beasts) {
      const place = this.isArgali(beast) ? { x: home.x + (argaliIndex++ % 5 - 2) * 2.2 + this.random(), z: home.z + this.random() * 3 } : beast.kind === 'snow-leopard' ? leopardHome : beast.kind === 'lynx' ? lynxHomes[lynxIndex++ % 2] : { x: lynxHomes[0].x + 1.5, z: lynxHomes[0].z + 1 };
      Object.assign(beast, { x: place.x, z: place.z, heading: this.random() * TAU, speed: 0, state: 'rest', timer: 2 + this.random() * 6, target: undefined, crouch: 0, jump: undefined, panic: undefined, goneUntil: 0, fleeing: false, chargeT: 0, yawRate: 0, nextHopAt: 8 + this.random() * 10, headYaw: 0, jawOpen: 0, earBack: 0, pawRaise: 0, callAt: -99 });
      beast.y = this.field.ground(beast.x, beast.z);
      beast.animal.mood = 'idle'; beast.animal.warning = undefined; beast.animal.home.set(beast.x, beast.y, beast.z); beast.animal.mesh.visible = true;
      beast.lastHeading = beast.heading;
      this.pose(beast, 0);
    }
  }

  // --- Movement ------------------------------------------------------------------------------------------------------

  /** Turns toward `desired` and steps forward if the ground ahead is walkable, sidestepping obstacles. Returns whether it moved. */
  private steer(beast: Beast, desired: number, speed: number, delta: number, turnRate = 3): boolean {
    let chosen: number | null = null;
    for (const offset of [0, 0.45, -0.45, 0.9, -0.9, 1.5, -1.5, 2.2, -2.2]) {
      const heading = desired + offset, reach = Math.max(1.2, speed * 0.35);
      if (this.field.walkable(beast.x + Math.sin(heading) * reach, beast.z + Math.cos(heading) * reach) && this.field.walkable(beast.x + Math.sin(heading) * reach * 0.5, beast.z + Math.cos(heading) * reach * 0.5)) { chosen = heading; break; }
    }
    if (chosen === null) { beast.speed *= 0.8; return false; }
    const diff = angleDifference(chosen, beast.heading);
    beast.heading += Math.sign(diff) * Math.min(Math.abs(diff), delta * turnRate * (1 + speed * 0.2));
    const slow = Math.max(0.3, Math.cos(Math.min(Math.abs(diff), 1.3)));
    beast.speed += (speed * slow - beast.speed) * Math.min(1, delta * 4);
    beast.x += Math.sin(beast.heading) * beast.speed * delta; beast.z += Math.cos(beast.heading) * beast.speed * delta;
    return true;
  }

  private startHop(beast: Beast, distance: number, height: number, duration: number, escape = false): void {
    const reach = distance;
    beast.jump = { fromX: beast.x, fromZ: beast.z, toX: beast.x + Math.sin(beast.heading) * reach, toZ: beast.z + Math.cos(beast.heading) * reach, t: 0, duration, height, escape };
  }

  private toward(beast: Beast, x: number, z: number): number { return Math.atan2(x - beast.x, z - beast.z); }

  /** Turns the body toward a heading at a limited rate, so it never spins faster than the feet can step. */
  private turnToward(beast: Beast, heading: number, delta: number, rate: number): void {
    const diff = angleDifference(heading, beast.heading);
    beast.heading += THREE.MathUtils.clamp(diff * Math.min(1, delta * 5), -rate * delta, rate * delta);
  }

  /** Round the mountain at the beast's own ring radius, in the beast's direction of travel. */
  private orbitHeading(beast: Beast, spin: 1 | -1, ring: number): number {
    const { centre } = this.field, dx = beast.x - centre.x, dz = beast.z - centre.z, radius = Math.hypot(dx, dz) || 1;
    const tangent = Math.atan2(-dz * spin, dx * spin) , inward = THREE.MathUtils.clamp((radius - ring) * 0.35, -0.9, 0.9);
    // Rotate the tangent toward the centre (positive error) or away from it.
    const toCentre = Math.atan2(-dx, -dz);
    return tangent + angleDifference(toCentre, tangent) * Math.abs(inward) * Math.sign(inward);
  }

  // --- Update ------------------------------------------------------------------------------------------------------

  update(delta: number, viewer: THREE.Vector3, hooks?: TurtleHooks & { sight?: (a: THREE.Vector3) => boolean; caught?: () => void }): void {
    delta = Math.min(delta, 0.05); if (delta <= 0) return;
    this.elapsed += delta;
    if (this.elapsed >= this.herd.moveAt) {
      const next = this.spot(zoneLevel('meadow', 0.7), zoneLevel('snow', 0.17)); this.herd = { x: next.x, z: next.z, moveAt: this.elapsed + 45 + this.random() * 60 };
    }
    this.huntCooldown = Math.max(0, this.huntCooldown - delta);
    for (const beast of this.beasts) {
      const distance = Math.hypot(viewer.x - beast.x, viewer.z - beast.z), animal = beast.animal;
      if (beast.state === 'gone') {
        if (this.elapsed >= beast.goneUntil) this.reappear(beast, viewer);
        continue;
      }
      // The walker: threat display, three calls, then flight.
      const hunted = !!beast.panic;
      if (!hunted && beast.state !== 'leap' && hooks) {
        const alreadyWarning = !!animal.warning, wasFleeing = animal.mood === 'fleeing', called = hooks.advance(animal, distance, delta);
        if (called) { hooks.cry(animal, distance, !alreadyWarning); beast.callAt = this.elapsed; }
        if (!wasFleeing && animal.mood === 'fleeing') hooks.flee(animal);
      }
      if (animal.warning) { if (beast.state !== 'threat' && beast.state !== 'charge') { beast.state = 'threat'; this.abortHunt(beast); } }
      else if (animal.mood === 'fleeing' && !hunted && beast.state !== 'run' && beast.state !== 'leap') { beast.state = 'run'; beast.fleeing = true; beast.timer = 0; this.abortHunt(beast); }
      this.step(beast, delta, viewer, distance);
      // A charging snow leopard that reaches the walker ends the walk.
      // The snow leopard snarls as it breaks into its charge and again as it springs.
      if (beast.kind === 'snow-leopard' && hooks) {
        const phase = beast.state === 'charge' ? (beast.strike ? 2 : 1) : 0;
        if (phase > (beast.snarled ?? 0)) hooks.cry(animal, distance, false);
        beast.snarled = phase;
      }
      if (beast.state === 'charge' && ((beast.strike && !beast.jump) || distance < 0.8)) hooks?.caught?.();
    }
    this.advanceHunt(delta, viewer);
    for (const beast of this.beasts) if (beast.state !== 'gone') this.pose(beast, delta);
  }

  private abortHunt(beast: Beast): void {
    if (this.hunt && (this.hunt.lynx === beast)) { this.hunt = null; this.huntCooldown = 40; if (beast.state !== 'threat') beast.state = 'rest'; }
  }

  private reappear(beast: Beast, viewer: THREE.Vector3): void {
    const spot = this.spot(0.52, 0.8, [{ x: viewer.x, z: viewer.z, distance: 22 }, ...this.lynxes.map(lynx => ({ x: lynx.x, z: lynx.z, distance: 20 }))]);
    Object.assign(beast, { x: spot.x, z: spot.z, state: 'rest', timer: 3 + this.random() * 5, speed: 0, panic: undefined, jump: undefined, fleeing: false });
    beast.y = this.field.ground(beast.x, beast.z); beast.animal.mood = 'idle'; beast.animal.mesh.visible = true; beast.animal.warning = undefined;
    this.herd = { x: spot.x, z: spot.z, moveAt: this.elapsed + 50 };
  }

  private step(beast: Beast, delta: number, viewer: THREE.Vector3, distance: number): void {
    const argali = this.isArgali(beast), animal = beast.animal;
    if (beast.jump) { this.advanceJump(beast, delta); return; }
    beast.timer -= delta;
    if (beast.panic) { this.stepArgali(beast, delta, viewer, distance); return; }
    switch (beast.state) {
      case 'threat': {
        // Face the walker and hold the ground; the warning in `update` ends in flight.
        beast.speed *= 0.8; this.turnToward(beast, this.toward(beast, viewer.x, viewer.z) + viewerFacingOffset(beast.rank, beast.seed), delta, 2.6);
        // After the third hiss a snow leopard springs at the walker.
        if (beast.kind === 'snow-leopard' && animal.warning?.complete) { beast.state = 'charge'; beast.chargeT = 0; beast.strike = false; return; }
        if (!animal.warning && animal.mood !== 'fleeing') beast.state = 'rest';
        return;
      }
      case 'charge': {
        beast.chargeT += delta;
        const want = this.toward(beast, viewer.x, viewer.z);
        this.steer(beast, want, 3 + 5.2 * Math.min(1, beast.chargeT / 2.5), delta, 6);
        // The last few metres are a bound, jaws wide.
        if (!beast.jump && distance < 3.2 && distance > 0.8 && beast.chargeT > 0.3) { beast.heading = want; beast.strike = true; this.startHop(beast, Math.max(distance - 0.3, 0.5), 0.9, 0.5); }
        // A walker who gets clear is let go: the animal stops and the warnings start over.
        if (!beast.strike && (distance > 20 || beast.chargeT > 5)) { animal.warning = undefined; animal.mood = 'idle'; beast.state = 'rest'; beast.timer = 8 + this.random() * 6; beast.chargeT = 0; beast.strike = false; }
        return;
      }
      case 'run': {
        // Away from the walker, uphill when it can, bounding over the rocks, until well out of reach.
        const away = Math.atan2(beast.x - viewer.x, beast.z - viewer.z), toRing = this.orbitHeading(beast, Math.sin(beast.seed) > 0 ? 1 : -1, this.field.ringRadius);
        const blend = argali ? away + angleDifference(toRing, away) * 0.25 : away;
        this.steer(beast, blend, argali ? 6.4 : 7.6, delta, 4);
        if (this.elapsedHop(beast)) { this.startHop(beast, argali ? 3.2 : 3.8, 0.8, 0.6); beast.nextHopAt = this.elapsed + 2.5 + this.random() * 3; }
        if (distance > (argali ? 32 : 30) && beast.timer < -2) { beast.state = 'rest'; beast.fleeing = false; animal.mood = 'idle'; beast.timer = 5 + this.random() * 6; }
        return;
      }
      case 'leap': return;
      default:
    }
    if (argali) this.stepArgali(beast, delta, viewer, distance); else this.stepLynx(beast, delta, viewer, distance);
  }

  private stepArgali(beast: Beast, delta: number, viewer: THREE.Vector3, distance: number): void {
    if (beast.panic) {
      const { lynx, spin, ring, until } = beast.panic;
      const gap = Math.hypot(lynx.x - beast.x, lynx.z - beast.z);
      // The run sweeps wide of the walker: close in, the lane bends away from them.
      let lane = this.orbitHeading(beast, spin, ring);
      if (distance < 17) lane += angleDifference(Math.atan2(beast.x - viewer.x, beast.z - viewer.z), lane) * smooth(17 - distance, 0, 9);
      this.steer(beast, lane, beast.kind === 'argali' ? 7.2 : 6.9, delta, 4);
      beast.animal.mood = 'fleeing';
      if (this.elapsed >= until) {
        // The great leap: out over the edge of the ring and away, downhill and out of the lynx's sight.
        beast.heading = Math.atan2(beast.x - this.field.centre.x, beast.z - this.field.centre.z);
        beast.panic = undefined; beast.state = 'leap'; this.startHop(beast, 9, 3.4, 1.15, true);
        if (this.hunt && this.hunt.prey === beast) this.finishHunt(lynx);
      } else if (this.elapsed >= beast.nextHopAt && gap > 3) { this.startHop(beast, 3.4, 0.9, 0.6); beast.nextHopAt = this.elapsed + 3 + this.random() * 4; }
      return;
    }
    // Grazing: wander near the herd, head down at grass among the rocks, pawing at the snow now and then.
    const home = this.herd, toHome = Math.hypot(home.x - beast.x, home.z - beast.z);
    if (beast.state === 'rest' || beast.state === 'graze') {
      beast.speed *= 0.85;
      if (beast.timer <= 0) {
        if (this.random() < 0.55) { beast.state = 'walk'; const angle = this.random() * TAU, reach = 2 + this.random() * 6; beast.target = { x: home.x + Math.cos(angle) * reach, z: home.z + Math.sin(angle) * reach }; beast.timer = 12; }
        else { beast.state = this.random() < 0.8 ? 'graze' : 'rest'; beast.timer = 5 + this.random() * 9; }
      }
    } else if (beast.state === 'walk') {
      const target = beast.target ?? home;
      const reached = Math.hypot(target.x - beast.x, target.z - beast.z) < 0.9;
      this.steer(beast, this.toward(beast, target.x, target.z), toHome > 12 ? 2.4 : 1.1, delta, 2.2);
      if (this.elapsedHop(beast) && beast.speed > 0.9) { this.startHop(beast, 1.9, 0.55, 0.5); beast.nextHopAt = this.elapsed + 7 + this.random() * 12; }
      if (reached || beast.timer <= 0) { beast.state = 'graze'; beast.timer = 6 + this.random() * 9; }
    }
    void viewer; void distance;
  }

  private elapsedHop(beast: Beast): boolean { return this.elapsed >= beast.nextHopAt; }

  private stepLynx(beast: Beast, delta: number, viewer: THREE.Vector3, distance: number): void {
    if (beast.kind === 'lynx-kitten') {
      const mother = this.lynxes[0], gap = Math.hypot(mother.x - beast.x, mother.z - beast.z);
      if (gap > 3.2) this.steer(beast, this.toward(beast, mother.x, mother.z), gap > 8 ? 4.6 : 1.5, delta, 4);
      else { beast.speed *= 0.85; if (this.elapsed >= beast.nextHopAt) { beast.heading += (this.random() - 0.5) * 2; this.startHop(beast, 0.9, 0.3, 0.4); beast.nextHopAt = this.elapsed + 5 + this.random() * 9; } }
      return;
    }
    const hunt = this.hunt && this.hunt.lynx === beast ? this.hunt : null;
    if (hunt) { this.stepHunt(beast, hunt, delta); return; }
    if (beast.state === 'watch') {
      beast.speed *= 0.85;
      if (beast.timer <= 0) { beast.state = 'rest'; beast.timer = 4 + this.random() * 6; }
      return;
    }
    if (beast.state === 'rest') {
      beast.speed *= 0.85;
      if (beast.timer <= 0) { const spot = this.spot(zoneLevel('meadow', 0.1), zoneLevel('snow', 0.25)); beast.target = spot; beast.state = 'walk'; beast.timer = 40; }
    } else if (beast.state === 'walk') {
      const target = beast.target!;
      this.steer(beast, this.toward(beast, target.x, target.z), 1.3, delta, 2.5);
      if (this.elapsedHop(beast) && beast.speed > 0.8) { this.startHop(beast, 2.3, 0.7, 0.55); beast.nextHopAt = this.elapsed + 9 + this.random() * 12; }
      if (Math.hypot(target.x - beast.x, target.z - beast.z) < 1.2 || beast.timer <= 0) { beast.state = 'rest'; beast.timer = 5 + this.random() * 9; }
    }
    // A lynx that sights grazing argali nearby begins to hunt, unless a walker is close.
    if (beast.kind === 'lynx' && !this.hunt && this.huntCooldown <= 0 && distance > 20 && (beast.state === 'rest' || beast.state === 'walk')) {
      const prey = this.argali.filter(item => item.state !== 'gone' && !item.panic && item.state !== 'run' && item.state !== 'threat' && Math.hypot(item.x - beast.x, item.z - beast.z) < 30)
        .sort((a, b) => Math.hypot(a.x - beast.x, a.z - beast.z) - Math.hypot(b.x - beast.x, b.z - beast.z))[0];
      if (prey) { this.hunt = { lynx: beast, prey, phase: 'hide', t: 0, chaseT: 0 }; beast.state = 'stalk'; beast.timer = 3; }
    }
  }

  private finishHunt(lynx: Beast): void {
    // The argali is gone over the edge: the lynx will not make that leap, and stands watching.
    lynx.state = 'watch'; lynx.timer = 9; lynx.speed *= 0.5; lynx.target = undefined;
    this.hunt = null; this.huntCooldown = 80 + this.random() * 70;
  }

  private stepHunt(beast: Beast, hunt: Hunt, delta: number): void {
    const prey = hunt.prey;
    if (prey.state === 'gone' || prey.state === 'threat' || prey.state === 'run') { this.hunt = null; this.huntCooldown = 30; beast.state = 'rest'; beast.timer = 3; return; }
    const gap = Math.hypot(prey.x - beast.x, prey.z - beast.z);
    hunt.t += delta;
    if (hunt.phase === 'hide') {
      beast.state = 'stalk'; beast.speed *= 0.8; this.turnToward(beast, this.toward(beast, prey.x, prey.z), delta, 1.6);
      if (hunt.t > 3.2) { hunt.phase = 'creep'; hunt.t = 0; beast.state = 'creep'; }
    } else if (hunt.phase === 'creep') {
      this.steer(beast, this.toward(beast, prey.x, prey.z), 0.5, delta, 2);
      if (gap < 8.5 || hunt.t > 40) { hunt.phase = 'chase'; hunt.t = 0; beast.state = 'chase'; this.startPanic(beast, prey); }
      if (gap > 40) { this.hunt = null; this.huntCooldown = 30; beast.state = 'rest'; beast.timer = 4; }
    } else {
      hunt.chaseT += delta;
      // A burst of speed closes the gap early on; after that the argali holds its lead.
      const speed = hunt.chaseT < 5 ? 8.2 : 6.7;
      this.steer(beast, this.toward(beast, prey.x, prey.z), speed, delta, 4);
      beast.animal.mood = 'idle';
      if (this.elapsedHop(beast) && gap > 4) { this.startHop(beast, 3.5, 0.8, 0.55); beast.nextHopAt = this.elapsed + 3.5 + this.random() * 3; }
      if (hunt.chaseT > 75) this.finishHunt(beast);
    }
  }

  /** The whole herd bolts round the ring, each in its own lane, for fifty seconds. */
  private startPanic(lynx: Beast, prey: Beast): void {
    const spin: 1 | -1 = Math.sin(Math.atan2(prey.z - this.field.centre.z, prey.x - this.field.centre.x) - Math.atan2(lynx.z - this.field.centre.z, lynx.x - this.field.centre.x)) > 0 ? 1 : -1;
    let lane = 0;
    for (const item of this.argali) {
      if (item.state === 'gone' || item.state === 'leap') continue;
      item.panic = { until: this.elapsed + 50 + lane * 0.5, spin, ring: this.field.ringRadius - 1 + (lane++ % 3) * 1.4, lynx };
      item.state = 'run'; item.fleeing = true; item.animal.mood = 'fleeing'; item.animal.warning = undefined; item.nextHopAt = this.elapsed + 1 + this.random() * 2;
    }
  }

  private advanceJump(beast: Beast, delta: number): void {
    const jump = beast.jump!;
    jump.t = Math.min(1, jump.t + delta / jump.duration);
    const t = jump.t;
    beast.x = jump.fromX + (jump.toX - jump.fromX) * t; beast.z = jump.fromZ + (jump.toZ - jump.fromZ) * t;
    const ground = this.field.ground(beast.x, beast.z);
    beast.y = Math.max(ground, THREE.MathUtils.lerp(this.field.ground(jump.fromX, jump.fromZ), ground, t) + 4 * jump.height * t * (1 - t));
    beast.speed = Math.hypot(jump.toX - jump.fromX, jump.toZ - jump.fromZ) / jump.duration;
    if (t >= 1) {
      beast.jump = undefined;
      if (jump.escape) {
        // Gone beyond the ridge: out of sight until the herd drifts back.
        beast.state = 'gone'; beast.goneUntil = this.elapsed + 28 + this.random() * 20; beast.animal.mesh.visible = false; beast.animal.mood = 'idle'; beast.fleeing = false;
      } else if (!this.field.walkable(beast.x, beast.z)) { beast.x = jump.fromX; beast.z = jump.fromZ; }
    }
  }

  private advanceHuntFlag(): void { /* reserved */ }

  private advanceHunt(delta: number, viewer: THREE.Vector3): void {
    void delta;
    const hunt = this.hunt;
    // A walker who draws near spoils the stalk.
    if (hunt && Math.hypot(viewer.x - hunt.lynx.x, viewer.z - hunt.lynx.z) < 12 && hunt.phase !== 'chase') { hunt.lynx.state = 'rest'; hunt.lynx.timer = 3; this.hunt = null; this.huntCooldown = 40; }
    this.advanceHuntFlag();
  }

  // --- Pose ------------------------------------------------------------------------------------------------------

  private pose(beast: Beast, delta: number): void {
    const { rig, animal } = beast, argali = this.isArgali(beast), gaits = argali ? argaliGaits : lynxGaits;
    const flying = !!beast.jump;
    // A body that turns on the spot shuffles its feet round instead of sliding, as an animal does.
    const turned = angleDifference(beast.heading, beast.lastHeading); beast.lastHeading = beast.heading;
    beast.yawRate += ((delta > 0 ? turned / delta : 0) - beast.yawRate) * Math.min(1, delta * 8);
    const turn = turnPose({ yawRate: beast.yawRate, speed: beast.speed, length: argali ? 1.3 : 1 }), pivot = !flying && turn.pivot && Math.abs(beast.yawRate) > 0.25;
    const moving = (beast.speed > 0.08 && !beast.jump) || pivot;
    const gait = pivot ? gaits.pivot : beast.speed > 4.2 ? gaits.gallop : beast.speed > 1.7 ? gaits.trot : gaits.walk;
    const kind = beast.state;
    // Targets for the body attitude.
    const threat = kind === 'threat', hiding = kind === 'stalk', creeping = kind === 'creep';
    const lowTarget = hiding ? 0.78 : creeping ? 0.62 : threat && !argali ? 0.5 : kind === 'charge' ? 0.12 : 0;
    beast.crouch += (lowTarget - beast.crouch) * Math.min(1, delta * (hiding ? 2.2 : 5));
    const t = this.elapsed + beast.seed;
    let neck = argali ? 0.1 : 0.05, headPitch = 0, headYaw = 0, jaw = 0, ears = 0, paw = 0;
    const calling = this.elapsed - beast.callAt < 0.9;
    if (argali) {
      if (kind === 'graze') { neck = 1.05 + Math.sin(t * 0.8) * 0.05; headPitch = 0.55; if (Math.sin(t * 0.37) > 0.6) paw = 1; }
      else if (threat) {
        // Lowered head swinging side to side, horns forward, a bleat on each call.
        neck = 0.45 + (calling ? -0.5 : 0); headPitch = 0.3; headYaw = Math.sin(t * 3.4) * 0.6; jaw = calling ? 0.3 * Math.sin((this.elapsed - beast.callAt) / 0.9 * Math.PI) : 0;
      } else if (kind === 'run' || beast.panic) { neck = -0.15; headPitch = -0.1 + Math.sin(t * 9) * 0.04; }
      else { neck = 0.1; headPitch = 0; headYaw = Math.sin(t * 0.5) * 0.2; }
      ears = threat ? 0.5 : 0;
    } else {
      if (kind === 'charge') { neck = -0.05; headPitch = 0.05; jaw = 0.75; ears = 1; }
      else if (threat) { neck = 0.35 + (beast.kind === 'snow-leopard' ? 0.9 : 0); headPitch = 0.15; headYaw = Math.sin(t * 2.2) * 0.12; jaw = (beast.kind === 'snow-leopard' ? 0.95 : 0.55) + (calling ? 0.2 : 0); ears = 1; paw = beast.kind === 'snow-leopard' ? 0 : 1; }
      else if (hiding || creeping) { neck = 0.45; headPitch = 0.1; headYaw = Math.sin(t * 0.7) * 0.05; ears = 0.1; }
      else if (kind === 'chase') { neck = 0.1; headPitch = 0; ears = 0.55; }
      else if (kind === 'watch') { neck = -0.18; headPitch = -0.08; headYaw = Math.sin(t * 0.4) * 0.15; }
      else if (kind === 'rest') { neck = 0; headYaw = Math.sin(t * 0.45) * 0.35; }
    }
    if (!flying) headYaw += turn.headLead;
    const blend = Math.min(1, delta * 7);
    beast.neckPitch += (neck - beast.neckPitch) * blend; beast.headPitch += (headPitch - beast.headPitch) * blend; beast.headYaw += (headYaw - beast.headYaw) * Math.min(1, delta * 10);
    beast.jawOpen += (jaw - beast.jawOpen) * Math.min(1, delta * 12); beast.earBack += (ears - beast.earBack) * blend; beast.pawRaise += (paw - beast.pawRaise) * Math.min(1, delta * 6);
    rig.neck.rotation.x = beast.neckPitch; rig.head.rotation.x = beast.headPitch; rig.head.rotation.y = beast.headYaw; rig.neck.rotation.y = beast.headYaw * 0.3 + (flying ? 0 : turn.neckBend);
    rig.jaw.rotation.x = beast.jawOpen * (beast.kind === 'snow-leopard' ? 0.6 : 1);
    const mouthParts = rig.head.userData.mouth as THREE.Object3D[] | undefined;
    if (mouthParts) for (const part of mouthParts) part.visible = beast.jawOpen > 0.08;
    const seam = rig.head.userData.seam as THREE.Material | undefined;
    if (seam) seam.visible = beast.jawOpen <= 0.08;
    rig.ears.forEach((ear, index) => { const side = index ? 1 : -1; ear.rotation.x = -beast.earBack * 0.9 + Math.sin(t * 1.3 + index) * 0.03; ear.rotation.z = side * (-0.2 - beast.earBack * 0.5); });
    rig.tail.rotation.y = (threat && !argali ? Math.sin(t * 7) * 0.5 : Math.sin(t * 1.4) * 0.12) + (flying ? 0 : turn.tailSwing);

    // Body height and attitude, then each foot by inverse kinematics.
    const bound = flying ? 0 : beast.speed > 4.2 ? Math.abs(Math.sin(beast.phase * TAU)) * (argali ? 0.12 : 0.1) : 0;
    rig.body.position.y = rig.stand - beast.crouch * (rig.stand - (argali ? 0.55 : 0.2)) + bound - (kind === 'graze' ? 0.05 : 0);
    rig.body.rotation.x = kind === 'graze' ? 0.1 : creeping || hiding ? 0.04 : beast.speed > 4.2 ? Math.sin(beast.phase * TAU) * 0.08 : 0;
    if (moving) beast.phase = (beast.phase + delta * (pivot ? Math.min(1.8, 0.5 + Math.abs(beast.yawRate) * 0.5) : beast.speed * gait.duty / gait.stride)) % 1;
    // A snow leopard under threat rises onto its hind legs, straightened and stretched, forepaws up, and holds that for the warning.
    const rising = beast.kind === 'snow-leopard' && kind === 'threat' && !!animal.warning && !animal.warning.complete ? 1 : 0;
    beast.rear = (beast.rear ?? 0) + (rising - (beast.rear ?? 0)) * Math.min(1, delta * 5);
    const rear = beast.rear, tilt = 1.35 * rear, legLength = 0.54;
    if (rear > 0.001) {
      rig.body.position.y = THREE.MathUtils.lerp(rig.body.position.y, legLength + 0.05 * Math.cos(tilt) + 0.28 * Math.sin(tilt), rear);
      rig.body.position.z = rear * (-0.28 - 0.05 * Math.sin(tilt) + 0.28 * Math.cos(tilt));
      rig.body.rotation.x = -tilt;
    } else rig.body.position.z = 0;
    const bodyY = rig.body.position.y;
    rig.legs.forEach((leg, index) => {
      let targetZ = leg.origin.z, lift = 0;
      if (flying) {
        // Airborne: forelegs reach out, hind legs trail, all folded.
        const rise = beast.jump!.t < 0.5;
        targetZ = leg.origin.z + (leg.front ? (rise ? 0.25 : 0.35) : (rise ? -0.3 : -0.05)); lift = 0.38 + (leg.front ? 0.04 : 0.1);
      } else if (moving) {
        const u = (beast.phase + gait.offsets[index]) % 1, half = gait.stride / 2;
        if (u < gait.duty) { targetZ = leg.origin.z + half - gait.stride * (u / gait.duty); }
        else { const s = (u - gait.duty) / (1 - gait.duty); targetZ = leg.origin.z - half + gait.stride * s; lift = gait.lift * Math.sin(Math.PI * s); }
      } else if (beast.crouch > 0.05) {
        // Crouched, the forelegs fold forward and the hind feet sit under the haunch.
        targetZ = leg.origin.z + (leg.front ? 0.12 : 0.02) * beast.crouch;
      }
      let footY = lift - bodyY;
      let footZ = targetZ;
      if (leg.front && beast.pawRaise > 0.02 && ((argali && index === 0) || (!argali && index === 1))) {
        // Raised foreleg: a lynx's swipe at the walker, an argali's scrape at the snow.
        const swing = Math.sin(t * (argali ? 3 : 8));
        footZ = leg.origin.z + (argali ? 0.15 + swing * 0.18 : 0.3 + swing * 0.12) * beast.pawRaise;
        footY = (argali ? 0.08 + Math.max(0, swing) * 0.22 : 0.34 + swing * 0.1) * beast.pawRaise - bodyY + (1 - beast.pawRaise) * lift;
      }
      if (rear > 0.001) {
        // Hind legs plumb and straight below the hips; forelegs reach forward and up, in the world rather than the pitched body's frame.
        const wy = leg.front ? -0.12 : -legLength, wz = leg.front ? 0.34 : 0.02;
        const localY = leg.origin.y + wy * Math.cos(tilt) - wz * Math.sin(tilt), localZ = leg.origin.z + wy * Math.sin(tilt) + wz * Math.cos(tilt);
        footZ = THREE.MathUtils.lerp(footZ, localZ, rear); footY = THREE.MathUtils.lerp(footY, localY, rear);
      }
      placeLeg(leg, footZ, footY, moving ? -0.1 * Math.cos((beast.phase + gait.offsets[index]) * TAU) : 0);
    });

    // Place and orient on the slope.
    if (!beast.jump) beast.y = this.field.ground(beast.x, beast.z);
    rig.root.position.set(beast.x, beast.y, beast.z);
    rig.root.rotation.y = beast.heading;
    const ahead = this.field.ground(beast.x + Math.sin(beast.heading) * 0.7, beast.z + Math.cos(beast.heading) * 0.7), behind = this.field.ground(beast.x - Math.sin(beast.heading) * 0.7, beast.z - Math.cos(beast.heading) * 0.7);
    const slope = Math.atan2(ahead - behind, 1.4) * 0.8;
    rig.root.rotation.x = flying ? -(beast.jump!.t - 0.5) * 0.9 : -slope;
    animal.mesh.userData.mood = animal.mood;
    animal.home.set(beast.x, beast.y, beast.z);
  }
}
