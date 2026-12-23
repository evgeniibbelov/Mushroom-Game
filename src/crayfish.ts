import * as THREE from 'three';
import { createCrayfish, legPlan, poseCrayfish, restFoot, restPose } from './crayfish-model';
import type { CrayfishPose, CrayfishRig } from './crayfish-model';
import { FishCarcass } from './fish-carcass';
import type { CarcassPiece } from './fish-carcass';
import { SiltClouds } from './silt';
import type { AnimalInstance } from './wildlife';

/**
 * Noble crayfish in the stony cove on the lake's north-west shore. Ten of them, from a 7 cm youngster to an old 19 cm male with
 * heavy claws. They pick their way between the stones in the shallows on their eight walking legs, feeling ahead with their long
 * antennae, picking at the bottom and fluttering their mouthparts; they rest backed into hollows under stones and logs; and some
 * climb out on the flat stones that stand just out of the water to lie in the sun.
 *
 * A dead roach lies on the gravel. When a walker stands close and watches, the crayfish nearby find it, gather round and eat it:
 * a claw reaches, closes on the flesh, tugs a shred away and passes it to the mouthparts, the other claw already reaching, until
 * nothing is left but the skull, the spine, the ribs and the fin rays.
 *
 * Come too close and a crayfish turns to face you, rears up and raises its claws wide open. Keep coming and it flips its tail:
 * two powerful strokes shoot it backwards, away from you, each blasting a cloud of silt off the bed that clouds the water and
 * hides it until the mud settles.
 */
export interface CoveField {
  /** The bed under a crayfish: ground or stone top. */
  bed(x: number, z: number): number;
  waterLevel: number;
  /** Metres from the shoreline, negative in the water. */
  shore(x: number, z: number): number;
  /** Wood or a tall stone in the way (unless it is the stone the crayfish is climbing). */
  blocked(x: number, z: number, radius: number, allow?: unknown): boolean;
  perches: { x: number; z: number; y: number; stone: unknown }[];
  dens: { x: number; z: number; heading: number }[];
  fishSpots: { x: number; z: number; yaw: number }[];
  centre: { x: number; z: number };
}
export interface CoveHooks {
  ripple?(x: number, z: number, size: number): void;
  splash?(x: number, y: number, z: number, strength: number): void;
}

/**
 * Sizes of the ten crayfish (1 = a 15.5 cm adult): from an 11.5 cm youngster to a 29.5 cm old male. They are drawn 35% bigger than
 * life so a walker can make them out on the stony bed.
 */
export const crayfishSizes = [0.55, 0.63, 0.72, 0.8, 0.88, 0.96, 1.05, 1.14, 1.26, 1.4].map(size => size * 1.35);
/** How close a walker may come before a crayfish threatens (it rears and raises its claws), and before it flees with tail-flips (metres, for a scale-1 animal). */
export const crayfishThreat = 1.7, crayfishFlee = 0.95;

type State = 'idle' | 'walk' | 'pick' | 'den' | 'bask' | 'toFood' | 'feed' | 'threat' | 'flip' | 'cower';
interface Crayfish {
  rig: CrayfishRig; animal: AnimalInstance; size: number;
  x: number; z: number; y: number; heading: number; pitch: number; roll: number;
  speed: number; turn: number; state: State; timer: number; phase: number; gait: number;
  /** A side step round an obstacle, and the stone it last sat on (it may stand on that one). */
  detour?: { x: number; z: number; time: number }; lastStone?: unknown;
  home: { x: number; z: number }; target?: { x: number; z: number; heading?: number }; backward: boolean;
  perch?: CoveField['perches'][number]; den?: CoveField['dens'][number];
  carcass?: Carcass; slot?: number; feedClock: number; piece?: CarcassPiece;
  /** The pose, eased toward each frame's goal. */
  pose: CrayfishPose; goal: CrayfishPose;
  /** Threat: when it began and how far away the walker was then; flips: which of the two and how far through. */
  threatFrom: number; flips: number; flipT: number; flipFrom: { x: number; z: number; y: number }; flipTo: { x: number; z: number; y: number };
  calm: number; resume: State; feet: THREE.Vector3[];
}
interface Carcass { fish: FishCarcass; x: number; z: number; y: number; yaw: number; watch: number; diners: Set<Crayfish>; spot: number }

const TAU = Math.PI * 2;
const angleDifference = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const ease = (current: number, target: number, rate: number, delta: number) => current + (target - current) * (1 - Math.exp(-rate * delta));
const smooth = (t: number) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
/** Ground speed of calm walking, hurrying to food and backing away (m/s for a scale-1 crayfish). */
const pace = { walk: 0.045, food: 0.14, back: 0.06 };
/** Stride of the walking legs in body units: how far the body moves in one leg cycle. */
const stride = 0.016;
/** Tail-flip timing: one stroke, and the pause before the second. */
const flipTime = 0.46, flipGap = 0.16;

export class CrayfishLife {
  readonly group = new THREE.Group();
  readonly silt: SiltClouds;
  readonly crayfish: Crayfish[] = [];
  readonly carcasses: Carcass[] = [];
  private readonly field: CoveField;
  private readonly random: () => number;
  private elapsed = 0;
  private readonly crumbs: { mesh: THREE.Mesh; velocity: THREE.Vector3; age: number; floor: number }[] = [];
  private crumbIndex = 0;

  constructor(parent: THREE.Object3D, field: CoveField, random: () => number) {
    this.field = field; this.random = random;
    this.group.name = 'Crayfish'; parent.add(this.group);
    this.silt = new SiltClouds(parent, field.waterLevel, random);
    const tints = ['#ffffff', '#f2f6e8', '#fff0e2', '#eef2f2', '#fbe9dc'];
    crayfishSizes.forEach((size, index) => {
      // Big old males carry claws out of proportion to their bodies.
      const claws = 0.95 + Math.max(0, size - 0.7) * 0.45 + (index % 3 === 0 ? 0.06 : 0);
      const rig = createCrayfish(size, new THREE.Color(tints[index % tints.length]), claws);
      if (!rig) return;
      rig.root.userData.animalKind = 'crayfish';
      this.group.add(rig.root);
      const animal: AnimalInstance = { kind: 'crayfish', mesh: rig.root, mood: 'idle', direction: new THREE.Vector3(0, 0, 1), phase: random() * 6, home: new THREE.Vector3() };
      this.crayfish.push({
        rig, animal, size, x: 0, z: 0, y: 0, heading: 0, pitch: 0, roll: 0, speed: 0, turn: 0, state: 'idle', timer: 0, phase: random() * TAU, gait: random(),
        home: { x: 0, z: 0 }, backward: false, feedClock: 0, pose: restPose(), goal: restPose(), threatFrom: 0, flips: 0, flipT: 0,
        flipFrom: { x: 0, z: 0, y: 0 }, flipTo: { x: 0, z: 0, y: 0 }, calm: 0, resume: 'idle', feet: rig.legs.map(leg => restFoot(leg)),
      });
    });
    field.fishSpots.slice(0, 2).forEach((spot, index) => {
      const fish = new FishCarcass();
      if (!fish.ready) return;
      this.group.add(fish.group);
      this.carcasses.push({ fish, x: spot.x, z: spot.z, y: 0, yaw: spot.yaw, watch: 0, diners: new Set(), spot: index });
    });
    // Shreds of flesh that drift off while they eat.
    const crumbMaterial = new THREE.MeshStandardMaterial({ color: '#d9ab9c', roughness: 0.6 }), crumbShape = new THREE.IcosahedronGeometry(0.0025, 0);
    for (let index = 0; index < 24; index++) { const mesh = new THREE.Mesh(crumbShape, crumbMaterial); mesh.visible = false; this.group.add(mesh); this.crumbs.push({ mesh, velocity: new THREE.Vector3(), age: 9, floor: 0 }); }
    this.reset();
  }

  get animals(): AnimalInstance[] { return this.crayfish.map(item => item.animal); }

  reset(): void {
    const { field, random } = this;
    this.silt.clear();
    for (const carcass of this.carcasses) {
      carcass.fish.restore(); carcass.watch = 0; carcass.diners.clear();
      carcass.y = field.bed(carcass.x, carcass.z);
      carcass.fish.group.position.set(carcass.x, carcass.y, carcass.z); carcass.fish.group.rotation.y = carcass.yaw;
    }
    // Homes: most crayfish live near one of the dead fish's spots, so some are always close enough to find it; a few elsewhere.
    const centres = [...this.carcasses.map(carcass => ({ x: carcass.x, z: carcass.z })), ...field.dens.map(den => ({ x: den.x, z: den.z }))];
    const perches = [...field.perches].sort(() => random() - 0.5);
    this.crayfish.forEach((c, index) => {
      const centre = index < 8 && this.carcasses.length ? this.carcasses[index % this.carcasses.length] : centres[Math.floor(random() * centres.length)] ?? field.centre;
      c.home = { x: centre.x, z: centre.z };
      let spot = this.waterSpot(c.home, 2.6) ?? { x: centre.x, z: centre.z };
      c.state = 'idle'; c.timer = 1 + random() * 6; c.perch = undefined; c.den = undefined; c.carcass = undefined; c.slot = undefined; c.target = undefined;
      // Three start out sunning themselves on the stones.
      if (index % 3 === 1 && perches.length) { c.perch = perches.pop(); spot = { x: c.perch!.x, z: c.perch!.z }; c.state = 'bask'; c.timer = 20 + random() * 60; }
      c.lastStone = c.perch?.stone; c.detour = undefined;
      c.x = spot.x; c.z = spot.z; c.heading = random() * TAU; c.y = field.bed(c.x, c.z); c.speed = 0; c.turn = 0;
      c.pose = restPose(); c.goal = restPose(); c.flips = 0; c.calm = 0;
      c.animal.mood = 'idle'; c.animal.home.set(c.home.x, field.waterLevel, c.home.z);
      c.feet = c.rig.legs.map(leg => restFoot(leg));
      this.place(c, 0);
    });
  }

  // --- Places ----------------------------------------------------------------------------------------------------

  /** A spot in the water (2-60 cm deep, off the wood and tall stones) within `radius` of a point. */
  private waterSpot(around: { x: number; z: number }, radius: number): { x: number; z: number } | undefined {
    for (let attempt = 0; attempt < 30; attempt++) {
      const angle = this.random() * TAU, reach = Math.sqrt(this.random()) * radius, x = around.x + Math.cos(angle) * reach, z = around.z + Math.sin(angle) * reach;
      if (this.wet(x, z) && !this.field.blocked(x, z, 0.06)) return { x, z };
    }
    return undefined;
  }
  /** Water a crayfish may walk in: at least a few centimetres deep and no deeper than about 70 cm. */
  private wet(x: number, z: number): boolean {
    const shore = this.field.shore(x, z), depth = this.field.waterLevel - this.field.bed(x, z);
    return shore < -0.3 && shore > -11 && depth > 0.025;
  }

  // --- The frame ---------------------------------------------------------------------------------------------------

  update(delta: number, viewer: THREE.Vector3, look: THREE.Vector3, hooks: CoveHooks = {}): void {
    const far = Math.hypot(viewer.x - this.field.centre.x, viewer.z - this.field.centre.z) > 70;
    this.group.visible = !far; this.silt.points.visible = !far;
    if (far || delta <= 0) return;
    delta = Math.min(delta, 0.05);
    this.elapsed += delta;
    this.watchCarcasses(delta, viewer, look);
    for (const c of this.crayfish) {
      const distance = Math.hypot(viewer.x - c.x, viewer.z - c.z);
      // Only the nearby ones are worth animating in full; distant ones still live, more coarsely.
      this.think(c, delta, distance, viewer, hooks);
      this.place(c, delta);
    }
    this.separate();
    this.silt.update(delta);
    this.updateCrumbs(delta);
  }

  /** A walker standing near a dead fish and looking at it lets the crayfish nearby find it. */
  private watchCarcasses(delta: number, viewer: THREE.Vector3, look: THREE.Vector3): void {
    // Only the fish nearest the walker is the one being watched.
    const nearest = this.carcasses.reduce<Carcass | undefined>((best, item) => !best || Math.hypot(item.x - viewer.x, item.z - viewer.z) < Math.hypot(best.x - viewer.x, best.z - viewer.z) ? item : best, undefined);
    for (const carcass of this.carcasses) {
      const dx = carcass.x - viewer.x, dz = carcass.z - viewer.z, distance = Math.hypot(dx, dz);
      const toward = new THREE.Vector3(dx, carcass.y - viewer.y, dz).normalize(), looking = toward.dot(look) > 0.82;
      const watching = carcass === nearest && !carcass.fish.eaten && distance < 10 && distance > 1.2 && (looking || distance < 4.5);
      carcass.watch = watching ? carcass.watch + delta : Math.max(0, carcass.watch - delta * 0.5);
      if (carcass.watch > 1.5 && carcass.diners.size < 4) this.summon(carcass);
      // A stripped skeleton lies there until nobody is about; then the lake brings another dead fish.
      if (carcass.fish.bare !== undefined) {
        carcass.fish.bare += distance > 30 ? delta : 0;
        if (carcass.fish.bare > 50) { carcass.fish.restore(); carcass.watch = 0; }
      }
      // The meal stops if the walker wanders off: the crayfish lose interest and go about their business.
      if (distance > 32 && carcass.diners.size) for (const c of [...carcass.diners]) this.leaveFood(c);
    }
  }

  private summon(carcass: Carcass): void {
    const candidates = this.crayfish.filter(c => !c.carcass && (c.state === 'idle' || c.state === 'walk' || c.state === 'pick' || c.state === 'den' || c.state === 'bask'))
      .map(c => ({ c, d: Math.hypot(c.x - carcass.x, c.z - carcass.z) })).filter(item => item.d < 7).sort((a, b) => a.d - b.d);
    for (const { c } of candidates) {
      if (carcass.diners.size >= 4) break;
      const slot = [0, 1, 2, 3].find(index => ![...carcass.diners].some(other => other.slot === index));
      if (slot === undefined) break;
      c.carcass = carcass; c.slot = slot; carcass.diners.add(c);
      if (c.perch) c.lastStone = c.perch.stone;
      c.perch = undefined; c.den = undefined;
      this.setState(c, 'toFood', 0);
    }
  }

  private leaveFood(c: Crayfish): void {
    c.carcass?.diners.delete(c); c.carcass = undefined; c.slot = undefined; c.piece = undefined;
    if (c.state === 'feed' || c.state === 'toFood') this.setState(c, 'walk', 0);
  }

  /** Where a diner sits at the fish: two on each flank, facing it, claws' reach from it. */
  private slotPlace(c: Crayfish): { x: number; z: number; heading: number; along: number } {
    const carcass = c.carcass!, slot = c.slot ?? 0, side = slot % 2 === 0 ? 1 : -1, along = slot < 2 ? 0.025 : -0.03;
    const ax = Math.sin(carcass.yaw), az = Math.cos(carcass.yaw), px = az * side, pz = -ax * side;
    const off = 0.028 + c.rig.length * 0.62;
    const x = carcass.x + ax * along + px * off, z = carcass.z + az * along + pz * off;
    return { x, z, heading: Math.atan2(-px, -pz), along };
  }

  private setState(c: Crayfish, state: State, timer: number): void {
    c.state = state; c.timer = timer; c.target = undefined; c.backward = false; c.detour = undefined;
    c.animal.mood = state === 'threat' ? 'alert' : state === 'flip' || state === 'cower' ? 'fleeing' : 'idle';
  }

  // --- Behaviour ---------------------------------------------------------------------------------------------------

  private think(c: Crayfish, delta: number, distance: number, viewer: THREE.Vector3, hooks: CoveHooks): void {
    const { random } = this, goal = c.goal, size = c.size;
    Object.assign(goal, restPose());
    goal.sweep = Math.sin(this.elapsed * 0.7 + c.phase) * 0.25;
    c.timer -= delta;
    const bold = 0.8 + 0.22 * size, threat = crayfishThreat * bold * (c.state === 'feed' ? 0.85 : 1), flee = crayfishFlee * (0.85 + 0.18 * size);
    const toViewer = Math.atan2(viewer.x - c.x, viewer.z - c.z);

    if (c.state !== 'flip' && c.state !== 'cower') {
      const approached = c.state === 'threat' && c.threatFrom - distance > 0.35;
      if (distance < flee || approached) { this.startFlips(c, viewer, hooks); }
      else if (distance < threat && c.state !== 'threat') {
        c.resume = c.state === 'feed' || c.state === 'toFood' ? c.state : c.state === 'bask' ? 'bask' : 'idle';
        this.setState(c, 'threat', 0); c.threatFrom = distance; c.calm = 0;
      }
    }

    switch (c.state) {
      case 'threat': {
        // Face the walker, rear up on the walking legs, raise the claws high and wide, open them; snap now and then.
        c.speed = ease(c.speed, 0, 8, delta);
        this.turnToward(c, toViewer, 2.8, delta);
        goal.threat = 1; goal.lift = 0.007; goal.pitch = 0.32; goal.point = 1; goal.lift2 = 0.4; goal.fan = 0.7; goal.curl = 0.05;
        const snap = Math.sin(this.elapsed * 2.3 + c.phase) > 0.85;
        goal.open = [snap ? 0.15 : 0.95, Math.sin(this.elapsed * 2.3 + c.phase + 1.3) > 0.85 ? 0.15 : 0.95];
        c.threatFrom = Math.max(c.threatFrom, distance);
        c.calm = distance > threat + 0.5 ? c.calm + delta : 0;
        if (c.calm > 1.6) this.setState(c, c.resume === 'feed' && c.carcass ? 'toFood' : c.resume === 'bask' && c.perch ? 'bask' : 'idle', 2 + random() * 3);
        break;
      }
      case 'flip': this.flip(c, delta, hooks); return;
      case 'cower': {
        // Low and still, claws half raised toward the danger; then it backs off under cover.
        c.speed = ease(c.speed, 0, 6, delta);
        goal.threat = distance < threat * 1.6 ? 0.45 : 0; goal.lift = -0.002; goal.open = [0.4, 0.4]; goal.point = 0.6;
        if (c.timer <= 0) {
          if (distance < flee) { this.startFlips(c, viewer, hooks); break; }
          const den = this.nearestDen(c, viewer);
          c.den = den; this.setState(c, 'walk', 0);
          if (den) { c.target = { x: den.x, z: den.z, heading: den.heading }; }
        }
        break;
      }
      case 'toFood': {
        if (!c.carcass || c.carcass.fish.eaten) { this.leaveFood(c); break; }
        const place = this.slotPlace(c);
        if (this.walkTo(c, place, pace.food * Math.sqrt(size), delta, 0.02)) {
          this.turnToward(c, place.heading, 2, delta);
          if (Math.abs(angleDifference(c.heading, place.heading)) < 0.25) this.setState(c, 'feed', 0);
        }
        goal.sweep *= 0.5; goal.point = 0.4; goal.chew = 0.3;
        break;
      }
      case 'feed': this.feed(c, delta); break;
      case 'bask': {
        const perch = c.perch;
        if (!perch) { this.setState(c, 'idle', 2); break; }
        const on = Math.hypot(perch.x - c.x, perch.z - c.z) < 0.08;
        if (!on) { this.walkTo(c, perch, pace.walk * Math.sqrt(size), delta, 0.05, perch.stone); break; }
        // Lying out in the sun: claws resting forward on the stone, tail stretched, only the antennae and mouthparts moving.
        c.speed = ease(c.speed, 0, 5, delta);
        goal.lift = -0.003; goal.curl = 0.02; goal.fan = 0.45; goal.sweep *= 0.4; goal.chew = 0.1;
        if (c.timer <= 0) { c.lastStone = perch.stone; c.perch = undefined; this.setState(c, 'walk', 0); c.target = this.waterSpot(c.home, 2.5); }
        break;
      }
      case 'den': {
        c.speed = ease(c.speed, 0, 6, delta);
        if (c.den) this.turnToward(c, c.den.heading, 1.5, delta);
        goal.lift = -0.003; goal.reach = [0.15, 0.15]; goal.sweep *= 0.6;
        if (c.timer <= 0) { c.den = undefined; this.setState(c, 'idle', 1); }
        break;
      }
      case 'pick': {
        // Picking at the bottom: the little pincers of the first walking legs and now one claw work the gravel; the mouthparts flutter.
        c.speed = ease(c.speed, 0, 6, delta);
        goal.chew = 0.8; goal.lift = -0.001; goal.pitch = -0.05;
        const pick = Math.max(0, Math.sin(this.elapsed * 1.7 + c.phase));
        goal.reach = [pick * 0.5, 0]; goal.open = [0.2 + pick * 0.4, 0.1];
        if (c.timer <= 0) this.setState(c, 'idle', 0.5 + random() * 2);
        break;
      }
      case 'walk': {
        const target = c.target ?? (c.target = this.waterSpot(c.home, 2.8));
        if (!target) { this.setState(c, 'idle', 1); break; }
        if (this.walkTo(c, target, (c.backward ? pace.back : pace.walk) * Math.sqrt(size), delta, 0.04)) {
          if (c.den && Math.hypot(c.den.x - target.x, c.den.z - target.z) < 0.01) { this.setState(c, 'den', 15 + random() * 30); break; }
          this.setState(c, random() < 0.5 ? 'pick' : 'idle', 1.5 + random() * 4);
        }
        goal.sweep = Math.sin(this.elapsed * 1.6 + c.phase) * 0.35;
        break;
      }
      default: {
        c.speed = ease(c.speed, 0, 5, delta);
        if (c.timer > 0) break;
        const roll = random(), freePerch = this.field.perches.filter(perch => !this.crayfish.some(other => other.perch === perch));
        if (roll < 0.18 && freePerch.length && this.crayfish.filter(other => other.perch).length < 4) {
          c.perch = freePerch.sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z))[0];
          this.setState(c, 'bask', 40 + random() * 80);
        } else if (roll < 0.3) {
          const den = this.nearestDen(c);
          if (den) { c.den = den; this.setState(c, 'walk', 0); c.target = { x: den.x, z: den.z, heading: den.heading }; c.backward = false; }
        } else if (roll < 0.75) { this.setState(c, 'walk', 0); }
        else this.setState(c, 'pick', 3 + random() * 6);
      }
    }
  }

  /** Walk toward a point; true when there. Turns first if the point is behind (a crayfish does not crab sideways for long). */
  private walkTo(c: Crayfish, target: { x: number; z: number }, speed: number, delta: number, close: number, allow?: unknown): boolean {
    const dx = target.x - c.x, dz = target.z - c.z, distance = Math.hypot(dx, dz);
    if (distance < close) { c.speed = ease(c.speed, 0, 8, delta); c.detour = undefined; return true; }
    // Round an obstacle: a side step first, then on toward the goal.
    if (c.detour) {
      c.detour.time -= delta;
      if (c.detour.time <= 0 || Math.hypot(c.detour.x - c.x, c.detour.z - c.z) < 0.04) c.detour = undefined;
    }
    const aim = c.detour ?? target, bearing = Math.atan2(aim.x - c.x, aim.z - c.z), off = angleDifference(bearing, c.heading);
    this.turnToward(c, bearing, 1.8, delta);
    const want = speed * Math.max(0, Math.cos(off)) * Math.min(1, Math.hypot(aim.x - c.x, aim.z - c.z) / 0.08);
    c.speed = ease(c.speed, want, 4, delta);
    const step = c.speed * delta, nx = c.x + Math.sin(c.heading) * step, nz = c.z + Math.cos(c.heading) * step;
    // Climbing a stone it means to sit on, or coming down off one, it may stand out of the water; the stone it stands on never blocks it.
    const stone = allow ?? c.lastStone, onPerch = allow !== undefined || !this.wet(c.x, c.z);
    // Wedged against wood already (jostled there by the others): any step frees it.
    const wedged = this.field.blocked(c.x, c.z, c.rig.length * 0.2, stone);
    if ((this.wet(nx, nz) || onPerch) && (wedged || !this.field.blocked(nx, nz, c.rig.length * 0.2, stone))) { c.x = nx; c.z = nz; return false; }
    c.speed = 0;
    // Still turning toward its side step: wait until it faces it.
    if (c.detour) { if (Math.abs(off) < 0.3) c.detour = undefined; return false; }
    // Blocked: pick the open side and step round.
    const radius = c.rig.length * 0.2;
    for (const turn of this.random() < 0.5 ? [1.3, -1.3, 2.4, -2.4] : [-1.3, 1.3, -2.4, 2.4]) {
      const heading = c.heading + turn, reach = 0.25 + this.random() * 0.25, x = c.x + Math.sin(heading) * reach, z = c.z + Math.cos(heading) * reach;
      if ((this.wet(x, z) || onPerch) && !this.field.blocked(x, z, radius, stone)) { c.detour = { x, z, time: 6 }; return false; }
    }
    if (c.state === 'walk') this.setState(c, 'idle', 0.5);
    return false;
  }

  private turnToward(c: Crayfish, bearing: number, rate: number, delta: number): void {
    const off = angleDifference(bearing, c.heading), step = Math.sign(off) * Math.min(Math.abs(off), rate * delta);
    c.heading += step; c.turn = step / delta;
  }

  private nearestDen(c: Crayfish, away?: THREE.Vector3): CoveField['dens'][number] | undefined {
    let best: CoveField['dens'][number] | undefined, score = Infinity;
    for (const den of this.field.dens) {
      if (this.crayfish.some(other => other !== c && other.den === den)) continue;
      const d = Math.hypot(den.x - c.x, den.z - c.z), danger = away ? Math.max(0, 3 - Math.hypot(den.x - away.x, den.z - away.z)) * 3 : 0;
      if (d + danger < score && d < 6) { score = d + danger; best = den; }
    }
    return best;
  }

  // --- Eating ------------------------------------------------------------------------------------------------------

  private feed(c: Crayfish, delta: number): void {
    const carcass = c.carcass, goal = c.goal;
    if (!carcass || carcass.fish.eaten) { this.leaveFood(c); this.setState(c, 'walk', 0); c.target = this.waterSpot(c.home, 2); return; }
    const place = this.slotPlace(c);
    c.speed = ease(c.speed, 0, 8, delta);
    this.turnToward(c, place.heading, 1.5, delta);
    // Each claw runs a cycle (reach, grip, tug, to the mouth); the two claws are half a cycle apart, so a shred comes away every second or so.
    const period = 1.9 - 0.3 * Math.min(1, c.size), before = c.feedClock;
    c.feedClock += delta / period;
    goal.chew = 0.75; goal.point = 0.3; goal.sweep *= 0.3; goal.lift = 0.001; goal.fan = 0.35;
    let lean = 0;
    for (const claw of [0, 1] as const) {
      const u = (c.feedClock + claw * 0.5) % 1, prior = (before + claw * 0.5) % 1;
      const reach = u < 0.3 ? smooth(u / 0.3) : u < 0.45 ? 1 : u < 0.62 ? 1 - 0.5 * smooth((u - 0.45) / 0.17) : u < 0.85 ? 0.5 * (1 - smooth((u - 0.62) / 0.23)) : 0;
      const mouth = u < 0.6 ? 0 : u < 0.8 ? smooth((u - 0.6) / 0.2) : 1 - smooth((u - 0.8) / 0.2);
      const open = u < 0.3 ? 0.2 + 0.7 * smooth(u / 0.3) : u < 0.38 ? 0.9 * (1 - smooth((u - 0.3) / 0.08)) : 0.05;
      goal.reach[claw] = reach; goal.toMouth[claw] = mouth; goal.open[claw] = open;
      goal.clawYaw = 0;
      if (u >= 0.45 && u < 0.62) lean = Math.max(lean, Math.sin((u - 0.45) / 0.17 * Math.PI));
      // The tug: a shred tears away.
      if (prior < 0.52 && u >= 0.52) {
        c.piece = carcass.fish.pieceFor(place.along + (claw ? 0.01 : -0.01));
        if (c.piece) {
          carcass.fish.bite(c.piece, 0.06 + 0.07 * c.size);
          this.crumb(carcass, c);
          if (this.random() < 0.12) this.silt.puff(carcass.x, carcass.y, carcass.z, 0.06);
        }
      }
    }
    goal.pitch = -0.04 - lean * 0.06;
  }

  private crumb(carcass: Carcass, c: Crayfish): void {
    const crumb = this.crumbs[this.crumbIndex]; this.crumbIndex = (this.crumbIndex + 1) % this.crumbs.length;
    const toward = 0.03 + this.random() * 0.03;
    crumb.mesh.position.set(carcass.x + (c.x - carcass.x) * toward / 0.1, carcass.y + 0.02, carcass.z + (c.z - carcass.z) * toward / 0.1);
    crumb.velocity.set((this.random() - 0.5) * 0.05, 0.03 + this.random() * 0.04, (this.random() - 0.5) * 0.05);
    crumb.age = 0; crumb.floor = carcass.y; crumb.mesh.visible = true; crumb.mesh.scale.setScalar(0.6 + this.random() * 0.8);
  }
  private updateCrumbs(delta: number): void {
    for (const crumb of this.crumbs) {
      if (!crumb.mesh.visible) continue;
      crumb.age += delta;
      crumb.velocity.multiplyScalar(Math.exp(-delta * 3)); crumb.velocity.y -= delta * 0.04;
      crumb.mesh.position.addScaledVector(crumb.velocity, delta);
      crumb.mesh.position.y = Math.max(crumb.floor + 0.002, crumb.mesh.position.y);
      crumb.mesh.rotation.x += delta * 2;
      if (crumb.age > 5) crumb.mesh.visible = false;
    }
  }

  // --- Escape ------------------------------------------------------------------------------------------------------

  private startFlips(c: Crayfish, viewer: THREE.Vector3, hooks: CoveHooks): void {
    if (c.carcass) { c.carcass.diners.delete(c); c.carcass = undefined; c.slot = undefined; }
    if (c.perch) c.lastStone = c.perch.stone;
    c.perch = undefined; c.den = undefined;
    // It flips away from the danger: tail first, so it turns its head toward the walker if it can in the instant before.
    c.heading = Math.atan2(viewer.x - c.x, viewer.z - c.z) + (this.random() - 0.5) * 0.4;
    this.setState(c, 'flip', 0); c.flips = 0; this.beginStroke(c, hooks);
  }

  private beginStroke(c: Crayfish, hooks: CoveHooks): void {
    const { random } = this, length = (0.42 + 0.3 * random()) * (0.65 + 0.45 * c.size);
    c.flipT = 0; c.flipFrom = { x: c.x, z: c.z, y: c.y };
    // Backward, with a little swerve; shortened where it would run into the bank, wood or a tall stone.
    const heading = c.heading + (random() - 0.5) * 0.35;
    let reach = length;
    for (let step = 1; step <= 8; step++) {
      const t = step / 8, x = c.x - Math.sin(heading) * length * t, z = c.z - Math.cos(heading) * length * t;
      if (!this.wet(x, z) || this.field.blocked(x, z, 0.03)) { reach = length * (step - 1) / 8; break; }
    }
    const x = c.x - Math.sin(heading) * reach, z = c.z - Math.cos(heading) * reach;
    c.flipTo = { x, z, y: this.field.bed(x, z) };
    c.heading = heading;
    // The blast of the tail throws the mud forward, toward where the crayfish was facing (the walker).
    const bed = this.field.bed(c.x, c.z);
    this.silt.puff(c.x, bed, c.z, 0.55 + 0.45 * c.size, c.heading, 0.35);
    if (c.y > this.field.waterLevel - 0.01) { hooks.splash?.(c.x, this.field.waterLevel, c.z, 0.15 * c.size); hooks.ripple?.(c.x, c.z, 0.5); }
    else hooks.ripple?.(c.x, c.z, 0.25);
  }

  private flip(c: Crayfish, delta: number, hooks: CoveHooks): void {
    const goal = c.goal;
    c.flipT += delta;
    const t = c.flipT / flipTime;
    // 0-0.12 cock (tail straightens, fan spreads), 0.12-0.35 the power stroke (abdomen snaps under), then a glide while it re-extends.
    const stroke = t < 0.12 ? 0 : t < 0.35 ? smooth((t - 0.12) / 0.23) : 1;
    const travel = 1 - (1 - Math.min(1, Math.max(0, (t - 0.12) / 0.75))) ** 2.6;
    goal.curl = t < 0.12 ? 0.12 : t < 0.35 ? -0.62 * stroke : -0.62 * (1 - smooth((t - 0.35) / 0.65)) - 0.04;
    goal.fan = 1; goal.reach = [0.6, 0.6]; goal.open = [0.1, 0.1]; goal.threat = 0; goal.point = 0; goal.lift = 0; goal.lift2 = -0.2;
    goal.clawYaw = 0;
    // Legs swept forward out of the way while it shoots backward.
    c.x = c.flipFrom.x + (c.flipTo.x - c.flipFrom.x) * travel;
    c.z = c.flipFrom.z + (c.flipTo.z - c.flipFrom.z) * travel;
    const ground = this.field.bed(c.x, c.z), arc = Math.sin(Math.PI * Math.min(1, travel)) * (0.03 + 0.02 * c.size);
    c.y = Math.max(ground, Math.min(this.field.waterLevel - 0.01, c.flipFrom.y + (c.flipTo.y - c.flipFrom.y) * travel + arc));
    c.speed = 0; c.turn = 0;
    // The pose eases fast here: a tail-flip is over in a blink.
    this.easePose(c, delta, 40);
    if (t >= 1 + flipGap / flipTime) {
      c.flips++;
      if (c.flips < 2) this.beginStroke(c, hooks);
      else this.setState(c, 'cower', 2.5 + this.random() * 3);
    }
  }

  // --- Placing and posing ------------------------------------------------------------------------------------------

  private separate(): void {
    for (let i = 0; i < this.crayfish.length; i++) for (let j = i + 1; j < this.crayfish.length; j++) {
      const a = this.crayfish[i], b = this.crayfish[j];
      if (a.state === 'flip' || b.state === 'flip') continue;
      const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), min = (a.rig.length + b.rig.length) * 0.42;
      if (d > 1e-4 && d < min) { const push = (min - d) / 2 / d; a.x -= dx * push; a.z -= dz * push; b.x += dx * push; b.z += dz * push; }
    }
  }

  private easePose(c: Crayfish, delta: number, rate: number): void {
    const pose = c.pose, goal = c.goal;
    for (const key of ['lift', 'pitch', 'threat', 'clawYaw', 'curl', 'fan', 'sweep', 'lift2', 'point', 'chew'] as const) pose[key] = ease(pose[key], goal[key], rate, delta);
    for (const key of ['reach', 'toMouth', 'open'] as const) for (const index of [0, 1]) pose[key][index] = ease(pose[key][index], goal[key][index], rate * 1.4, delta);
  }

  private place(c: Crayfish, delta: number): void {
    const { field } = this, rig = c.rig, scale = c.size;
    if (c.state !== 'flip') {
      this.easePose(c, delta, c.state === 'threat' ? 9 : 5);
      c.y = field.bed(c.x, c.z);
    }
    // Follow the bed: pitch and roll from heights in front, behind and to either side.
    const reach = 0.05 * scale, sin = Math.sin(c.heading), cos = Math.cos(c.heading);
    const front = field.bed(c.x + sin * reach, c.z + cos * reach), back = field.bed(c.x - sin * reach, c.z - cos * reach);
    const left = field.bed(c.x + cos * reach, c.z - sin * reach), right = field.bed(c.x - cos * reach, c.z + sin * reach);
    const pitch = c.state === 'flip' ? 0.15 : Math.max(-0.8, Math.min(0.8, Math.atan2(front - back, 2 * reach)));
    const roll = Math.max(-0.6, Math.min(0.6, Math.atan2(left - right, 2 * reach)));
    c.pitch = ease(c.pitch, pitch, 10, Math.max(delta, 0.016)); c.roll = ease(c.roll, roll, 10, Math.max(delta, 0.016));
    // Sit at the higher of centre and the averaged footprint so it never sinks into a hump.
    const footprint = Math.max(c.y, (front + back) / 2 * 0.5 + c.y * 0.5);
    rig.root.position.set(c.x, c.state === 'flip' ? c.y : footprint, c.z);
    rig.root.rotation.set(-c.pitch, c.heading, c.roll);
    // The gait: legs step in a wave, each foot planted while the body passes over it, then lifted and swung forward.
    const turning = Math.abs(c.turn) * 0.03, moving = Math.abs(c.speed) / scale + turning;
    c.gait += moving * delta / stride;
    const walking = Math.min(1, moving / 0.01);
    rig.legs.forEach((leg, index) => {
      const rest = restFoot(leg, c.feet[index]);
      if (c.state === 'flip') {
        // Swept forward and folded up during the escape.
        rest.z += 0.012; rest.x *= 0.75; rest.y = 0.012;
        return;
      }
      if (walking > 0.01) {
        const phase = (c.gait + (leg.pair % 2) * 0.5 + (leg.side > 0 ? 0.5 : 0) + leg.pair * 0.08) % 1, duty = 0.68;
        // Each foot's ground slips back under the body as it moves forward (plus round the body when it turns).
        const turn = c.turn * 0.03 / Math.max(0.001, moving * scale) * walking;
        let dirX = -turn * rest.z, dirZ = 1 + turn * rest.x;
        const n = Math.hypot(dirX, dirZ) || 1; dirX /= n; dirZ /= n;
        const swing = phase >= duty, s = swing ? (phase - duty) / (1 - duty) : phase / duty;
        const offset = (swing ? -0.5 + s : 0.5 - s) * stride * walking * (c.backward ? -1 : 1);
        rest.x += dirX * offset; rest.z += dirZ * offset;
        rest.y = swing ? Math.sin(s * Math.PI) * 0.006 * walking : 0;
      }
      // While picking or eating, the little pincers of the first legs work at the bottom in front of the mouth.
      if (leg.pair === 0 && (c.state === 'pick' || c.state === 'feed')) {
        const work = Math.max(0, Math.sin(this.elapsed * 3.1 + (leg.side > 0 ? 0 : Math.PI) + c.phase));
        rest.x *= 1 - 0.45 * work; rest.z += 0.012 * work; rest.y = 0.004 * work;
      }
    });
    c.pose.feet = c.feet;
    poseCrayfish(rig, c.pose, this.elapsed + c.phase);
    c.animal.mesh.updateMatrixWorld();
    void legPlan;
  }
}
