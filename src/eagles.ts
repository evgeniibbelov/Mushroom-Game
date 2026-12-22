import * as THREE from 'three';
import { createEagle, createFrog, createNest, poseEagle, poseFrog, restPose } from './eagle-model';
import type { EaglePose, EagleRig, FrogRig, Nest } from './eagle-model';
import type { EagleSound } from './eagle-voice';
import { createSnake, shapeBody, snakeRadius, snakeRings } from './snake';
import type { SnakeKind } from './snake';

/**
 * Two golden eagles quarter the forest on broad, soaring circles. Every few minutes each one picks out a rat, frog or snake in
 * the open, circles it, stoops from the sky, seizes it in its talons and carries it, shrieking and thrashing, to the big eyrie in a
 * tall tree, where four eaglets beg for it.
 */
export type PreyKind = 'rat' | 'frog' | 'snake' | 'fish';
/** The land quarry; fish are taken only from a big lake. */
export type LandPrey = 'rat' | 'frog' | 'snake';
export const preyKinds: LandPrey[] = ['rat', 'frog', 'snake'];
export type EagleState = 'soar' | 'scout' | 'stoop' | 'grab' | 'carry' | 'approach' | 'land' | 'feed' | 'takeoff';

/** Seconds into the walk when each eagle first hunts, and the pause between later hunts (each eagle hunts only every few minutes). */
export const huntTiming = { first: [[40, 60], [105, 135]] as [number, number][], between: [150, 270] as [number, number] };
/** Eagle scale: real golden eagles span about 2.2 m, a little under this. */
export const eagleScale = 1.05;
export const eagleCount = 2;

export interface EagleField {
  ground(x: number, z: number): number;
  /** Half-width of the playable square. */
  limit: number;
  /** True inside the playable world, `margin` metres from its edge. */
  inside?: (x: number, z: number, margin: number) => boolean;
  /** Free radius (metres, capped around 8) of open ground around a point: below zero means unusable (water, trunk). */
  clearance(x: number, z: number): number;
  /** A fresh rat model (group, head toward +z, feet on y = 0, optionally `userData.jaw`). */
  makeRat(site?: { x: number; z: number }): THREE.Group;
  /** An eagle has just seized a land quarry at a spot (the desert takes a real ground squirrel off its feeding ground there). */
  seized?(kind: PreyKind, x: number, z: number): void;
  /** How plentiful each land quarry is at a spot (0 = none there): frogs by water, snakes and rodents on dry ground, no frogs in the desert. */
  preyWeights?(x: number, z: number): Record<LandPrey, number>;
  /** A big lake the eagles may fish: surface height (undefined on land), the water's depth, a fish model of about a metre long scale-free, and its splash and ripples. */
  lake?: EagleLake;
  /** Eyrie: trunk position and radius, nest height above the ground and which way the nest sits from the trunk (radians, 0 = +x). */
  nest: { trunk: THREE.Vector3; trunkRadius: number; height: number; side: number };
}

export interface EagleLake {
  /** Height of the lake surface at a point, or undefined away from the lake. */
  level(x: number, z: number): number | undefined;
  depth(x: number, z: number): number;
  /** Distance to the shoreline, negative on the water. */
  shore(x: number, z: number): number;
  /** A fish model, head toward +z, of any size (it is rescaled to a size an eagle can lift). */
  makeFish(): { mesh: THREE.Object3D; kind: string };
  ripple?(x: number, z: number, size: number): void;
  splash?(x: number, y: number, z: number, strength: number): void;
}

export interface Prey {
  kind: PreyKind;
  group: THREE.Group;
  state: 'ground' | 'held' | 'nest' | 'gone';
  x: number; z: number; heading: number; speed: number; clock: number; seed: number;
  /** Seconds left of the current spell of moving / waiting; frogs: hop progress. */
  move: number; wait: number; hop: number; hopFrom: { x: number; z: number }; hopTo: { x: number; z: number };
  appear: number; fleeing: boolean; vigor: number; heldFor: number; screamAt: number; wave: number;
  size: { height: number; length: number };
  frog?: FrogRig;
  rat?: { jaw?: THREE.Object3D; body: THREE.Object3D };
  snake?: { mesh: THREE.Group; body: THREE.Mesh; head: THREE.Object3D; jaw: THREE.Object3D; tongue: THREE.Object3D; spine: Float32Array; length: number; kind: SnakeKind; k: number };
  site: { x: number; z: number };
  velocity: THREE.Vector2;
  /** A fish: its model, the next time it stirs the surface. */
  fish?: { body: THREE.Object3D; ripple: number };
}

export interface Eagle {
  index: number;
  rig: EagleRig;
  state: EagleState;
  timer: number;
  position: THREE.Vector3;
  yaw: number; pitch: number; roll: number; speed: number;
  direction: 1 | -1;
  orbit: { center: THREE.Vector2; radius: number; altitude: number };
  nextHuntAt: number; nextCryAt: number; nextFlapAt: number; flapLeft: number; scoutFor: number;
  prey?: Prey;
  pose: EaglePose;
  flapPhase: number; flapRate: number;
  perch: number; upright: number;
  from: THREE.Vector3; fromYaw: number;
  carried: number; screamAt: number; feedBeat: number; dived: boolean; lastTurn: number;
}

/** Seconds the adult spends feeding: four tear-and-offer rounds, one per eaglet, and the share of the prey each round uses up. */
const feedRound = 3.2, feedDuration = 12.9, feedShare = 0.22;
const tmpTarget = new THREE.Vector3(), tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
const clamp = THREE.MathUtils.clamp;
const smoothstep = (t: number) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const angleDifference = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const between = (random: () => number, [low, high]: [number, number]) => low + random() * (high - low);

export class EagleLife {
  readonly eagles: Eagle[] = [];
  readonly nest: Nest;
  readonly nestOrigin = new THREE.Vector3();
  readonly prey: Prey[] = [];
  /** Which way the walker is looking (horizontal), used to hunt where it can be watched. */
  facing = new THREE.Vector3(0, 0, -1);
  /** Nest and chicks are drawn only this close (the tree models around them are culled by distance). */
  nestRange = 62;
  onSound?: (sound: EagleSound, distance: number, gain?: number) => void;
  elapsed = 0;
  private readonly field: EagleField;
  private readonly random: () => number;
  private readonly parent: THREE.Object3D;
  private lastPrey: PreyKind | undefined;
  private nextPeepAt = 6;
  private beg = 0;
  private begTarget = 0;
  private readonly chickBeg: number[] = [];
  /** Per eaglet: seconds left of the idle cheeping it is doing, and when it will next start. */
  private readonly chickCall: number[] = [];
  private readonly chickNextCall: number[] = [];
  private readonly chickCallLength: number[] = [];
  private readonly nestFloor = new THREE.Vector3();
  /** Yaw the feeding adult stands at; by default facing the trunk, until a lookout is set with `faceLookout`. */
  private feedYaw: number;
  /** A torn-off strip of prey carried from the adult's beak to a chick's mouth. */
  private readonly morsel = new THREE.Group();
  private readonly morselSkin: THREE.Mesh;
  /** Seconds left of each eaglet's swallow, and the round it was last fed in (so it gulps once). */
  private readonly gulp: number[] = [];
  private fedRound = -1;

  constructor(parent: THREE.Object3D, field: EagleField, random: () => number) {
    this.field = field; this.random = random; this.parent = parent;
    const { trunk, trunkRadius, height, side } = field.nest;
    const outward = new THREE.Vector3(Math.cos(side), 0, Math.sin(side));
    this.nestFloor.copy(trunk).addScaledVector(outward, trunkRadius + 0.95); this.nestFloor.y = field.ground(trunk.x, trunk.z) + height;
    this.nest = createNest();
    this.nest.group.position.copy(this.nestFloor);
    // The adult feeds standing on the outer rim, seen against the sky from the trail; the eaglets crowd round it on the nest floor.
    this.nest.perch.set(Math.cos(side) * 0.92, 0.36, Math.sin(side) * 0.92);
    this.nest.eaglets.forEach((chick, index) => {
      const angle = side + Math.PI / 4 + index * Math.PI / 2 + (index % 2 ? 0.12 : -0.1), radius = 0.5 + (index % 2) * 0.12;
      chick.home.set(Math.cos(angle) * radius, 0.02, Math.sin(angle) * radius); chick.group.position.copy(chick.home);
      chick.group.rotation.y = Math.atan2(this.nest.perch.x - chick.home.x, this.nest.perch.z - chick.home.z);
    });
    this.nestOrigin.copy(this.nestFloor);
    this.feedYaw = Math.atan2(-outward.x, -outward.z);
    const flesh = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshStandardMaterial({ color: '#a63d38', roughness: 0.55 }));
    flesh.scale.set(0.022, 0.014, 0.04);
    this.morselSkin = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshStandardMaterial({ color: '#6f8a3c', roughness: 0.6 }));
    this.morselSkin.scale.set(0.016, 0.008, 0.03); this.morselSkin.position.set(0, 0.011, -0.004);
    this.morsel.add(flesh, this.morselSkin); this.morsel.visible = false; this.nest.group.add(this.morsel);
    this.nest.eaglets.forEach(() => this.gulp.push(0));
    parent.add(this.nest.group); this.nest.group.updateMatrixWorld(true);
    for (let index = 0; index < eagleCount; index++) {
      const rig = createEagle(); rig.group.scale.setScalar(eagleScale); parent.add(rig.group);
      const eagle: Eagle = {
        index, rig, state: 'soar', timer: 0, position: new THREE.Vector3(), yaw: 0, pitch: 0, roll: 0, speed: 10, direction: index % 2 ? -1 : 1,
        orbit: { center: new THREE.Vector2(), radius: 24 + index * 7, altitude: 30 + index * 6 }, nextHuntAt: 0, nextCryAt: 8 + index * 14 + random() * 10, nextFlapAt: 6 + random() * 10, flapLeft: 0, scoutFor: 10,
        pose: restPose(), flapPhase: random() * 6, flapRate: 2, perch: 0, upright: 0, from: new THREE.Vector3(), fromYaw: 0, carried: 0, screamAt: 0, feedBeat: 0, dived: false, lastTurn: 0,
      };
      this.eagles.push(eagle);
    }
    this.nest.eaglets.forEach(() => { this.chickBeg.push(0); this.chickCall.push(0); this.chickCallLength.push(1); this.chickNextCall.push(1 + this.random() * 5); });
    this.reset(new THREE.Vector3(0, 1.7, 26));
  }

  /** Back to calm circling above the walker, with fresh hunt timers. */
  reset(viewer: THREE.Vector3 = new THREE.Vector3(0, 1.7, 26)): void {
    for (const prey of this.prey.splice(0)) { prey.group.removeFromParent(); }
    this.nextPeepAt = this.elapsed + 6; this.beg = this.begTarget = 0;
    for (const eagle of this.eagles) {
      eagle.state = 'soar'; eagle.timer = 0; eagle.prey = undefined; eagle.roll = 0; eagle.pitch = 0; eagle.perch = 0; eagle.upright = 0;
      const angle = eagle.index * Math.PI + 0.7;
      eagle.orbit.center.set(viewer.x + Math.cos(angle) * 16, viewer.z + Math.sin(angle) * 16);
      eagle.position.set(eagle.orbit.center.x + Math.cos(angle) * eagle.orbit.radius, this.field.ground(viewer.x, viewer.z) + eagle.orbit.altitude, eagle.orbit.center.y + Math.sin(angle) * eagle.orbit.radius);
      eagle.yaw = Math.atan2(-Math.sin(angle) * eagle.direction, Math.cos(angle) * eagle.direction); eagle.speed = 10.5;
      eagle.nextHuntAt = this.elapsed + between(this.random, huntTiming.first[eagle.index] ?? huntTiming.between);
      eagle.pose = restPose(); eagle.dived = false;
      this.place(eagle);
    }
  }

  get activeHunts(): number { return this.eagles.filter(eagle => eagle.prey).length; }

  update(delta: number, viewer: THREE.Vector3): void {
    this.elapsed += delta;
    const nearNest = viewer.distanceTo(this.nestOrigin) < this.nestRange;
    this.nest.group.visible = nearNest;
    if (delta > 0) for (const eagle of this.eagles) this.advance(eagle, delta, viewer);
    for (const prey of this.prey) this.animatePrey(prey, delta);
    this.prey.splice(0, this.prey.length, ...this.prey.filter(prey => { if (prey.state === 'gone') { prey.group.removeFromParent(); return false; } return true; }));
    for (const eagle of this.eagles) { this.animateEagle(eagle, delta); this.place(eagle); }
    if (nearNest) this.animateEaglets(delta, viewer);
    else this.nestChatter(viewer);
  }

  // --- Flight ---------------------------------------------------------------------------------------------------------------

  private place(eagle: Eagle): void {
    eagle.rig.group.position.copy(eagle.position);
    eagle.rig.group.rotation.set(-eagle.pitch, eagle.yaw, eagle.roll, 'YXZ');
  }

  /** Height of the ground, or of the lake's surface where there is water: the eagles skim over a lake instead of sinking into it. */
  private ground(x: number, z: number): number {
    const floor = this.field.ground(x, z), water = this.field.lake?.level(x, z);
    return water !== undefined && water > floor ? water : floor;
  }

  /** Pursues `target` at `speed` with limited turn and pitch rates, banking into turns. */
  private steer(eagle: Eagle, target: THREE.Vector3, speed: number, delta: number, turn = 1, dive = 0.5, climb = 0.45, pitchRate = 0.7): void {
    const dx = target.x - eagle.position.x, dz = target.z - eagle.position.z, dy = target.y - eagle.position.y, flat = Math.hypot(dx, dz);
    const wanted = flat > 0.05 ? Math.atan2(dx, dz) : eagle.yaw;
    const rate = clamp(angleDifference(wanted, eagle.yaw) * 2.6, -turn, turn);
    eagle.yaw += rate * delta;
    const wantedPitch = clamp(Math.atan2(dy, Math.max(flat, 0.6)), -dive, climb);
    eagle.pitch += clamp((wantedPitch - eagle.pitch) * 2.6, -pitchRate, pitchRate) * delta;
    eagle.speed += (speed - eagle.speed) * Math.min(1, delta * 1.6);
    const horizontal = Math.cos(eagle.pitch) * eagle.speed * delta;
    eagle.position.x += Math.sin(eagle.yaw) * horizontal; eagle.position.z += Math.cos(eagle.yaw) * horizontal; eagle.position.y += Math.sin(eagle.pitch) * eagle.speed * delta;
    eagle.lastTurn += (rate - eagle.lastTurn) * Math.min(1, delta * 3);
    eagle.roll += (-clamp(eagle.lastTurn * 0.85, -0.75, 0.75) - eagle.roll) * Math.min(1, delta * 2.4);
  }

  private orbitTarget(eagle: Eagle, out: THREE.Vector3, altitude: number): THREE.Vector3 {
    const { center, radius } = eagle.orbit, angle = Math.atan2(eagle.position.z - center.y, eagle.position.x - center.x) + eagle.direction * 0.45;
    return out.set(center.x + Math.cos(angle) * radius, altitude, center.y + Math.sin(angle) * radius);
  }

  /** Turns the feeding adult to show a three-quarter profile (never its back) to a lookout at `point`, so the chicks and the prey are seen. */
  faceLookout(point: THREE.Vector3): void {
    const toward = Math.atan2(point.x - this.nestOrigin.x, point.z - this.nestOrigin.z), inward = this.outward().negate();
    const candidates = [toward + Math.PI / 2 - 0.35, toward - Math.PI / 2 + 0.35];
    // Of the two profiles, take the one whose beak points toward the middle of the nest, where the chicks sit.
    this.feedYaw = candidates.reduce((best, yaw) => Math.sin(yaw) * inward.x + Math.cos(yaw) * inward.z > Math.sin(best) * inward.x + Math.cos(best) * inward.z ? yaw : best);
  }

  /** Outward from the trunk, the side of the nest an arriving bird approaches from. */
  private outward(): THREE.Vector3 { const { side } = this.field.nest; return new THREE.Vector3(Math.cos(side), 0, Math.sin(side)); }
  private perchPoint(out = new THREE.Vector3()): THREE.Vector3 { return out.copy(this.nest.perch).applyMatrix4(this.nest.group.matrixWorld); }

  private sound(sound: EagleSound, at: THREE.Vector3, viewer: THREE.Vector3, gain = 1): void { this.onSound?.(sound, at.distanceTo(viewer), gain); }
  private advance(eagle: Eagle, delta: number, viewer: THREE.Vector3): void {
    eagle.timer += delta;
    const { position } = eagle;
    switch (eagle.state) {
      case 'soar': {
        // The circle drifts after the walker so the birds keep passing overhead, at a leisurely pace.
        const swing = this.elapsed * 0.045 + eagle.index * Math.PI, wantX = viewer.x + Math.cos(swing) * 14, wantZ = viewer.z + Math.sin(swing) * 14;
        const lag = new THREE.Vector2(wantX - eagle.orbit.center.x, wantZ - eagle.orbit.center.y), gap = lag.length();
        if (gap > 0.01) { lag.multiplyScalar(Math.min(gap, 5 * delta) / gap); eagle.orbit.center.add(lag); }
        const altitude = this.ground(eagle.orbit.center.x, eagle.orbit.center.y) + eagle.orbit.altitude + Math.sin(this.elapsed * 0.17 + eagle.index * 2) * 3.5;
        // A few slow wingbeats now and then to keep height; otherwise the wings stay still.
        if (eagle.flapLeft > 0) eagle.flapLeft -= delta; else if (this.elapsed > eagle.nextFlapAt) { eagle.flapLeft = 2 + this.random() * 2.5; eagle.nextFlapAt = this.elapsed + 16 + this.random() * 22; }
        this.steer(eagle, this.orbitTarget(eagle, tmpTarget, altitude), 10.5, delta, 0.95, 0.3, 0.22, 0.4);
        if (this.elapsed > eagle.nextCryAt) { this.sound('eagle-cry', position, viewer, 0.9); eagle.nextCryAt = this.elapsed + 40 + this.random() * 50; }
        if (this.elapsed >= eagle.nextHuntAt && !eagle.prey) this.beginHunt(eagle, viewer);
        break;
      }
      case 'scout': {
        const prey = eagle.prey!;
        // Circle lower and lower above the quarry; give a cry to let everyone know.
        eagle.orbit.center.set(prey.x, prey.z);
        const progress = smoothstep(eagle.timer / eagle.scoutFor), altitude = this.ground(prey.x, prey.z) + THREE.MathUtils.lerp(30, 17, progress);
        eagle.orbit.radius += (15 - eagle.orbit.radius) * Math.min(1, delta * 0.35);
        this.steer(eagle, this.orbitTarget(eagle, tmpTarget, altitude), 11, delta, 1.25, 0.4, 0.3, 0.5);
        if (eagle.timer > eagle.scoutFor && Math.hypot(position.x - prey.x, position.z - prey.z) > 8 && position.y - this.ground(prey.x, prey.z) > 8) { eagle.state = 'stoop'; eagle.timer = 0; eagle.from.copy(position); eagle.dived = false; }
        break;
      }
      case 'stoop': {
        const prey = eagle.prey!, chest = tmpTarget.set(prey.x, this.ground(prey.x, prey.z) + prey.size.height * 0.5 + 0.28, prey.z);
        const distance = position.distanceTo(chest), total = Math.max(1, eagle.from.distanceTo(chest)), progress = 1 - distance / total;
        // Aim ahead of a moving victim.
        const lead = distance / Math.max(eagle.speed, 8);
        chest.x += prey.velocity.x * lead; chest.z += prey.velocity.y * lead;
        if (progress > 0.18 && !eagle.dived) { eagle.dived = true; this.sound('dive', position, viewer, 1); }
        prey.fleeing = distance < 13;
        const speed = THREE.MathUtils.lerp(13, 27, smoothstep(progress * 1.3)) * (distance < 7 ? 0.82 : 1);
        this.steer(eagle, chest, speed, delta, 2.8, 1.25, 0.6, 2.2);
        const low = position.y - this.ground(prey.x, prey.z) < 0.55;
        if (distance < 0.6 || low || eagle.timer > 9) this.seize(eagle, viewer);
        break;
      }
      case 'grab': {
        // Pull out of the dive with the victim in the talons, beating hard to climb away.
        const away = tmpTarget.set(position.x + Math.sin(eagle.yaw) * 20, position.y + 9, position.z + Math.cos(eagle.yaw) * 20);
        this.steer(eagle, away, 8.5, delta, 1.2, 0.3, 0.6, 1.8);
        if (eagle.timer > 1.1) { eagle.state = 'carry'; eagle.timer = 0; }
        break;
      }
      case 'carry': {
        eagle.carried += delta;
        const outward = this.outward(), nestTop = this.nestFloor.y;
        const entry = tmpTarget.copy(this.nestFloor).addScaledVector(outward, 20), far = Math.hypot(position.x - entry.x, position.z - entry.z) > 38;
        // Far away: climb well above the treetops first; near the nest: come down to the entry point beside it.
        entry.y = far ? Math.max(nestTop + 11, this.ground(position.x, position.z) + 20) : nestTop + 6;
        this.steer(eagle, entry, 11.5, delta, 1.3, 0.35, 0.5, 0.9);
        if (Math.hypot(position.x - entry.x, position.z - entry.z) < 7 && !far) { eagle.state = 'approach'; eagle.timer = 0; this.begTarget = 1; }
        break;
      }
      case 'approach': {
        const target = this.perchPoint(tmpTarget); target.y += 0.55;
        const distance = position.distanceTo(target);
        this.steer(eagle, target, clamp(distance * 0.55 + 2.2, 3, 8.5), delta, 1.7, 0.5, 0.5, 1);
        if (distance < 2.3 || eagle.timer > 14) { eagle.state = 'land'; eagle.timer = 0; eagle.from.copy(position); eagle.fromYaw = eagle.yaw; }
        break;
      }
      case 'land': {
        const k = smoothstep(eagle.timer / 1.5), perch = this.perchPoint(tmpTarget); perch.y += 0.36;
        position.lerpVectors(eagle.from, perch, k);
        const face = this.feedYaw;
        eagle.yaw = eagle.fromYaw + angleDifference(face, eagle.fromYaw) * k;
        eagle.pitch += (0.5 - eagle.pitch) * Math.min(1, delta * 3) * (1 - k); eagle.roll += (0 - eagle.roll) * Math.min(1, delta * 4);
        eagle.speed = 3 * (1 - k); eagle.perch = k;
        if (eagle.timer > 1.5) { eagle.state = 'feed'; eagle.timer = 0; eagle.pitch = 0; eagle.feedBeat = 0; this.layPrey(eagle); this.sound('eagle-cry', position, viewer, 0.8); }
        break;
      }
      case 'feed': {
        const prey = eagle.prey;
        eagle.perch = 1; eagle.pitch = 0; eagle.roll = 0; eagle.speed = 0;
        this.perchPoint(position); position.y += 0.36;
        eagle.feedBeat += delta;
        // The adult tears morsels (head down, tugging) and holds them up to the chicks in turn.
        if (prey) {
          // Each tearing spell takes a strip off the prey (it tugs and jerks as the beak pulls), so it dwindles with every chick fed.
          const { beat, cycle } = this.feedPlan(eagle), tearing = cycle < 0.5 ? Math.sin(eagle.feedBeat * 5) * (1 - cycle * 2) : 0;
          prey.vigor = 0; prey.appear = Math.max(0, 1 - feedShare * (beat + smoothstep(cycle / 0.5)));
          const base = prey.group.userData.nestBase as THREE.Vector3 | undefined;
          if (base) prey.group.position.set(base.x + Math.sin(this.feedYaw) * tearing * 0.025, base.y, base.z + Math.cos(this.feedYaw) * tearing * 0.025);
          prey.group.rotation.y = 0.7 + tearing * 0.08;
        }
        if (eagle.timer > feedDuration) { eagle.state = 'takeoff'; eagle.timer = 0; eagle.from.copy(position); this.begTarget = 0; if (prey) prey.state = 'gone'; eagle.prey = undefined; }
        break;
      }
      case 'takeoff': {
        const outward = this.outward(), out = tmpTarget.copy(this.nestFloor).addScaledVector(outward, 45); out.y = this.nestFloor.y + 14;
        if (eagle.timer < 0.35) { position.y += delta * 2.4; eagle.perch = Math.max(0, eagle.perch - delta * 4); eagle.speed = 2; eagle.yaw += angleDifference(Math.atan2(outward.x, outward.z), eagle.yaw) * Math.min(1, delta * 3); }
        else { eagle.perch = 0; this.steer(eagle, out, 8.5, delta, 1.1, 0.2, 0.55, 0.8); }
        if (eagle.timer > 5.5) {
          eagle.state = 'soar'; eagle.timer = 0;
          eagle.orbit.center.set(viewer.x, viewer.z); eagle.orbit.radius = 24 + eagle.index * 7; eagle.nextHuntAt = this.elapsed + between(this.random, huntTiming.between);
          eagle.carried = 0;
        }
        break;
      }
    }
    // Never through the ground, whatever the dive.
    if (eagle.state !== 'land' && eagle.state !== 'feed') position.y = Math.max(position.y, this.ground(position.x, position.z) + 0.5);
    this.shriek(eagle, viewer);
  }

  /** A seized animal keeps shrieking while it is carried, less often as it tires. */
  private shriek(eagle: Eagle, viewer: THREE.Vector3): void {
    const prey = eagle.prey;
    if (!prey || prey.state !== 'held' || prey.vigor < 0.2) return;
    const gap = (prey.kind === 'rat' ? 0.8 : prey.kind === 'frog' ? 1.15 : 1.4) + (1 - prey.vigor) * 1.6;
    if (this.elapsed - prey.screamAt > gap) this.scream(prey, eagle.position, viewer);
  }

  // --- Hunting --------------------------------------------------------------------------------------------------------------

  /** The best bare patch of ground 14-34 m from the walker, preferably ahead of them and not far from the nest. */
  pickSite(viewer: THREE.Vector3): { x: number; z: number } | undefined {
    const facing = Math.atan2(this.facing.x, this.facing.z), nearNest = viewer.distanceTo(this.nestOrigin) < 120;
    let best: { x: number; z: number } | undefined, bestScore = -Infinity;
    for (let attempt = 0; attempt < 140; attempt++) {
      const angle = attempt % 4 === 3 ? this.random() * Math.PI * 2 : facing + (this.random() - 0.5) * 2.2, distance = 14 + this.random() * 20;
      const x = viewer.x + Math.sin(angle) * distance, z = viewer.z + Math.cos(angle) * distance;
      if (this.field.inside ? !this.field.inside(x, z, 8) : (Math.abs(x) > this.field.limit - 8 || Math.abs(z) > this.field.limit - 8)) continue;
      const clear = this.field.clearance(x, z);
      if (clear < 2.2) continue;
      const score = Math.min(clear, 7) * 1.2 - Math.abs(distance - 22) * 0.1 + this.random() * 1.5 - (nearNest ? Math.hypot(x - this.nestOrigin.x, z - this.nestOrigin.z) * 0.035 : 0);
      if (score > bestScore) { bestScore = score; best = { x, z }; }
    }
    return best;
  }

  /** The land quarry that fits the place: weighted by what lives there, and not the same as last time when there is a choice. */
  private pickLandPrey(site: { x: number; z: number }): LandPrey {
    const weights = this.field.preyWeights?.(site.x, site.z) ?? { rat: 1, frog: 1, snake: 1 };
    let options = preyKinds.filter(kind => weights[kind] > 0 && kind !== this.lastPrey);
    if (!options.length) options = preyKinds.filter(kind => weights[kind] > 0);
    if (!options.length) options = preyKinds;
    const total = options.reduce((sum, kind) => sum + Math.max(weights[kind], 0.01), 0);
    let pick = this.random() * total;
    for (const kind of options) { pick -= Math.max(weights[kind], 0.01); if (pick <= 0) return kind; }
    return options[options.length - 1];
  }

  /** Open deep water 14-46 m from the walker, preferably ahead, when the walker is near enough to the lake to watch; and only now and then. */
  pickWaterSite(viewer: THREE.Vector3): { x: number; z: number } | undefined {
    const lake = this.field.lake; if (!lake) return undefined;
    const shore = lake.shore(viewer.x, viewer.z);
    if (shore > 64 || this.random() > (shore < 30 ? 0.8 : 0.5)) return undefined;
    const facing = Math.atan2(this.facing.x, this.facing.z);
    let best: { x: number; z: number } | undefined, bestScore = -Infinity;
    for (let attempt = 0; attempt < 120; attempt++) {
      const angle = attempt % 3 === 2 ? this.random() * Math.PI * 2 : facing + (this.random() - 0.5) * 2.4, distance = 14 + this.random() * 32;
      const x = viewer.x + Math.sin(angle) * distance, z = viewer.z + Math.cos(angle) * distance;
      if (this.field.inside && !this.field.inside(x, z, 4)) continue;
      // Deep enough all round that the fish has room to dart, clear of the shore, the pier and the boat.
      let deep = lake.depth(x, z) > 1.6 && lake.shore(x, z) < -7;
      for (let side = 0; deep && side < 4; side++) deep = lake.depth(x + Math.cos(side * 1.571) * 4, z + Math.sin(side * 1.571) * 4) > 1.1;
      if (!deep) continue;
      const score = -Math.abs(distance - 24) * 0.1 + this.random() * 1.5 - Math.abs(Math.atan2(Math.sin(angle - facing), Math.cos(angle - facing))) * 0.5;
      if (score > bestScore) { bestScore = score; best = { x, z }; }
    }
    return best;
  }

  private beginHunt(eagle: Eagle, viewer: THREE.Vector3): void {
    // Beside a big lake an eagle often fishes instead: a fish near the surface, seized from the water.
    const water = this.field.lake ? this.pickWaterSite(viewer) : undefined;
    const site = water ?? this.pickSite(viewer);
    if (!site) { eagle.nextHuntAt = this.elapsed + 6; return; }
    const kind = water ? 'fish' : this.pickLandPrey(site);
    if (!water) this.lastPrey = kind as LandPrey;
    const prey = this.spawnPrey(kind, site);
    eagle.prey = prey; eagle.state = 'scout'; eagle.timer = 0; eagle.scoutFor = 9 + this.random() * 4; eagle.orbit.radius = Math.max(eagle.orbit.radius, 22);
    this.sound('eagle-cry', eagle.position, viewer, 1);
  }

  private seize(eagle: Eagle, viewer: THREE.Vector3): void {
    const prey = eagle.prey!;
    eagle.state = 'grab'; eagle.timer = 0; eagle.carried = 0;
    // The strike takes the speed out of the dive: the bird flares and levels off at once.
    eagle.speed = Math.min(eagle.speed, 7.5); eagle.pitch = Math.max(eagle.pitch, -0.15);
    // The victim is caught where it stands: it moves from the ground into the closing talons.
    this.place(eagle); eagle.rig.group.updateMatrixWorld(true); prey.group.updateMatrixWorld(true);
    eagle.rig.carry.attach(prey.group);
    this.field.seized?.(prey.kind, prey.x, prey.z);
    prey.state = 'held'; prey.heldFor = 0; prey.fleeing = false; prey.vigor = 1; prey.screamAt = 0; prey.speed = 0;
    if (prey.kind === 'fish') {
      const level = this.ground(prey.x, prey.z), lake = this.field.lake;
      lake?.splash?.(eagle.position.x, level, eagle.position.z, 1.1); lake?.ripple?.(eagle.position.x, eagle.position.z, 1.6);
    }
    this.scream(prey, eagle.position, viewer);
  }

  private layPrey(eagle: Eagle): void {
    const prey = eagle.prey; if (!prey) return;
    this.nest.group.attach(prey.group);
    prey.state = 'nest'; prey.vigor = 0;
    prey.group.position.set(this.nest.perch.x * 0.85 + Math.sin(this.feedYaw) * 0.3, this.nest.perch.y - 0.06, this.nest.perch.z * 0.85 + Math.cos(this.feedYaw) * 0.3); prey.group.rotation.set(0, 0.7, 0); prey.group.scale.setScalar(1);
    prey.group.userData.nestBase = prey.group.position.clone();
    const skin = prey.kind === 'frog' ? '#6f8a3c' : prey.kind === 'rat' ? '#7a6a5a' : prey.kind === 'fish' ? '#9aa38c' : '#6d7a43';
    if (prey.fish) { prey.group.rotation.set(0, 0.7, Math.PI / 2); prey.fish.body.rotation.set(0, 0, 0); prey.group.position.y += 0.03; }
    (this.morselSkin.material as THREE.MeshStandardMaterial).color.set(skin); this.morsel.userData.snake = prey.kind === 'snake';
    if (prey.snake) this.poseSnake(prey, 0, 'nest');
    if (prey.frog) poseFrog(prey.frog, { crouch: 0.4, extend: 0.5, kick: 0, mouth: 0, breath: 0, time: this.elapsed });
  }

  private scream(prey: Prey, at: THREE.Vector3, viewer: THREE.Vector3): void {
    if (prey.kind === 'fish') { prey.screamAt = this.elapsed; return; }
    const sound: EagleSound = prey.kind === 'rat' ? 'rat-squeal' : prey.kind === 'frog' ? 'frog-scream' : 'snake-hiss';
    this.sound(sound, at, viewer, 1);
    prey.screamAt = this.elapsed;
  }

  // --- Prey -----------------------------------------------------------------------------------------------------------------

  private spawnPrey(kind: PreyKind, site: { x: number; z: number }): Prey {
    const group = new THREE.Group(); group.name = `Prey ${kind}`;
    const prey: Prey = {
      kind, group, state: 'ground', x: site.x, z: site.z, heading: this.random() * Math.PI * 2, speed: 0, clock: this.random() * 10, seed: this.random() * 100,
      move: 1 + this.random() * 2, wait: 0.5 + this.random(), hop: 1, hopFrom: { ...site }, hopTo: { ...site }, appear: 0, fleeing: false, vigor: 1, heldFor: 0, screamAt: 0, wave: this.random() * 6,
      size: { height: 0.1, length: 0.25 }, site: { ...site }, velocity: new THREE.Vector2(),
    };
    if (kind === 'rat') {
      const rat = this.field.makeRat(site); group.add(rat);
      const box = new THREE.Box3().setFromObject(rat);
      prey.size = { height: box.max.y - box.min.y, length: box.max.z - box.min.z };
      prey.rat = { jaw: rat.userData.jaw as THREE.Object3D | undefined, body: rat };
    } else if (kind === 'frog') {
      const rig = createFrog(); rig.group.scale.setScalar(1.6); group.add(rig.group); prey.frog = rig; prey.size = { height: 0.1, length: 0.2 };
    } else if (kind === 'fish') {
      const { mesh } = this.field.lake!.makeFish(), box = new THREE.Box3().setFromObject(mesh), size = box.getSize(new THREE.Vector3());
      // Whatever the species, a fish an eagle can carry: about half a metre.
      const length = 0.42 + this.random() * 0.14, scale = length / Math.max(size.z, size.x, 0.01);
      mesh.scale.multiplyScalar(scale); mesh.position.y = 0;
      group.add(mesh); prey.fish = { body: mesh, ripple: 0 }; prey.size = { height: 0.1, length };
    } else {
      const snakeKind: SnakeKind = (['grass-snake', 'smooth-snake', 'adder'] as const)[Math.floor(this.random() * 3)], length = 0.62 + this.random() * 0.2;
      const mesh = createSnake(snakeKind, length); group.add(mesh);
      prey.snake = { mesh, body: mesh.userData.snakeBody as THREE.Mesh, head: mesh.getObjectByName('head')!, jaw: mesh.getObjectByName('jaw')!, tongue: mesh.getObjectByName('tongue')!, spine: new Float32Array(snakeRings * 3), length, kind: snakeKind, k: Math.PI * 2 / (0.42 * length / 0.9) };
      prey.size = { height: 0.04, length };
      this.poseSnake(prey, 0, 'ground');
    }
    group.position.set(prey.x, this.ground(prey.x, prey.z) - (kind === 'fish' ? 0.07 : 0), prey.z); group.rotation.y = prey.heading; group.scale.setScalar(0.01);
    this.parent.add(group); this.prey.push(prey);
    return prey;
  }

  private animatePrey(prey: Prey, delta: number): void {
    prey.clock += delta;
    if (prey.state === 'ground') this.walkPrey(prey, delta);
    else if (prey.state === 'held') this.holdPrey(prey, delta);
    else if (prey.state === 'nest') {
      prey.group.scale.setScalar(Math.max(0.001, prey.appear));
      if (prey.snake) this.poseSnake(prey, delta, 'nest');
    }
  }

  private walkPrey(prey: Prey, delta: number): void {
    prey.appear = Math.min(1, prey.appear + delta / 1.2);
    const before = { x: prey.x, z: prey.z };
    const toSite = Math.hypot(prey.site.x - prey.x, prey.site.z - prey.z);
    const run = prey.fleeing;
    if (prey.kind === 'frog') {
      // Sit, breathe, hop; hop faster once the shadow falls.
      const rig = prey.frog!;
      if (prey.hop >= 1) {
        prey.wait -= delta;
        if (prey.wait <= 0 || run) {
          const toward = toSite > 3.5 ? Math.atan2(prey.site.x - prey.x, prey.site.z - prey.z) : prey.heading + (this.random() - 0.5) * 1.6;
          const away = run ? prey.heading : toward;
          const field = this.field, distance = run ? 0.5 : 0.25 + this.random() * 0.25;
          let heading = away;
          for (let attempt = 0; attempt < 6 && field.clearance(prey.x + Math.sin(heading) * distance, prey.z + Math.cos(heading) * distance) < 0.7; attempt++) heading += 0.9;
          prey.heading = heading; prey.hop = 0; prey.hopFrom = { x: prey.x, z: prey.z }; prey.hopTo = { x: prey.x + Math.sin(heading) * distance, z: prey.z + Math.cos(heading) * distance };
          prey.wait = run ? 0.1 : 0.9 + this.random() * 2.2;
        }
      } else {
        prey.hop = Math.min(1, prey.hop + delta / (run ? 0.3 : 0.4));
        prey.x = THREE.MathUtils.lerp(prey.hopFrom.x, prey.hopTo.x, prey.hop); prey.z = THREE.MathUtils.lerp(prey.hopFrom.z, prey.hopTo.z, prey.hop);
      }
      const arc = prey.hop < 1 ? Math.sin(prey.hop * Math.PI) * (run ? 0.3 : 0.2) : 0;
      const extend = prey.hop < 1 ? smoothstep(Math.sin(prey.hop * Math.PI) * 1.4) : 0;
      poseFrog(rig, { crouch: 1, extend, kick: 0, mouth: 0, breath: prey.hop >= 1 ? 1 : 0, time: prey.clock });
      prey.group.position.set(prey.x, this.ground(prey.x, prey.z) + arc, prey.z);
    } else if (prey.kind === 'rat') {
      // Scurry in short runs with sniffing pauses; bolt when the eagle falls.
      if (prey.wait > 0 && !run) { prey.wait -= delta; prey.speed *= Math.max(0, 1 - delta * 8); if (prey.wait <= 0) prey.move = 1 + this.random() * 2; }
      else {
        prey.speed += ((run ? 3.6 : 1.5) - prey.speed) * Math.min(1, delta * 6);
        if (!run) { prey.move -= delta; if (prey.move <= 0) prey.wait = 0.8 + this.random() * 1.8; }
        const turn = toSite > 4 ? angleDifference(Math.atan2(prey.site.x - prey.x, prey.site.z - prey.z), prey.heading) * 2 : Math.sin(prey.clock * 0.9 + prey.seed) * 0.8;
        prey.heading += clamp(turn, -3, 3) * delta;
        const ahead = prey.speed * 0.5 + 0.3;
        if (this.field.clearance(prey.x + Math.sin(prey.heading) * ahead, prey.z + Math.cos(prey.heading) * ahead) < 0.6) prey.heading += 2.4 * delta + 0.05;
        prey.x += Math.sin(prey.heading) * prey.speed * delta; prey.z += Math.cos(prey.heading) * prey.speed * delta;
      }
      const running = clamp(prey.speed / 1.5, 0, 1), body = prey.rat!.body;
      body.position.y = Math.abs(Math.sin(prey.clock * 17)) * 0.022 * running; body.rotation.x = Math.sin(prey.clock * 17) * 0.06 * running;
      if (prey.rat!.jaw) prey.rat!.jaw.rotation.x = prey.wait > 0 ? (0.1 + 0.1 * Math.sin(prey.clock * 20)) : 0;
      body.rotation.y = Math.sin(prey.clock * 9) * 0.05 * running;
      prey.group.position.set(prey.x, this.ground(prey.x, prey.z), prey.z);
    } else if (prey.kind === 'fish') {
      this.swimPrey(prey, delta, run, toSite);
    } else {
      // Snake: unhurried slither with a flicking tongue; speeds up in alarm.
      prey.speed += ((run ? 0.9 : 0.4) - prey.speed) * Math.min(1, delta * 2);
      const turn = toSite > 4 ? angleDifference(Math.atan2(prey.site.x - prey.x, prey.site.z - prey.z), prey.heading) * 1.4 : Math.sin(prey.clock * 0.35 + prey.seed) * 0.5;
      prey.heading += clamp(turn, -1.5, 1.5) * delta;
      const ahead = 0.8;
      if (this.field.clearance(prey.x + Math.sin(prey.heading) * ahead, prey.z + Math.cos(prey.heading) * ahead) < 0.5) prey.heading += 1.8 * delta;
      prey.x += Math.sin(prey.heading) * prey.speed * delta; prey.z += Math.cos(prey.heading) * prey.speed * delta;
      prey.wave += delta * (4.5 + prey.speed * 5);
      prey.group.position.set(prey.x, this.ground(prey.x, prey.z), prey.z);
      this.poseSnake(prey, delta, 'ground');
    }
    prey.velocity.set((prey.x - before.x) / Math.max(delta, 1e-4), (prey.z - before.z) / Math.max(delta, 1e-4));
    if (prey.kind !== 'frog') prey.group.rotation.y = prey.heading; else prey.group.rotation.y = prey.heading;
    prey.group.scale.setScalar(Math.max(0.01, smoothstep(prey.appear)));
  }

  /** A fish idles just under the surface, the back and fin showing, drifting and turning; it bolts when the eagle's shadow falls. */
  private swimPrey(prey: Prey, delta: number, run: boolean, toSite: number): void {
    const lake = this.field.lake!, fish = prey.fish!;
    prey.speed += ((run ? 2.8 : 0.32) - prey.speed) * Math.min(1, delta * 3);
    const turn = toSite > 5 && !run ? angleDifference(Math.atan2(prey.site.x - prey.x, prey.site.z - prey.z), prey.heading) * 1.2 : Math.sin(prey.clock * 0.6 + prey.seed) * 0.7;
    prey.heading += clamp(turn, -2, 2) * delta;
    // Turn away from shallows and the shore.
    const ahead = 1.2 + prey.speed;
    if (lake.depth(prey.x + Math.sin(prey.heading) * ahead, prey.z + Math.cos(prey.heading) * ahead) < 1) prey.heading += 3 * delta;
    prey.x += Math.sin(prey.heading) * prey.speed * delta; prey.z += Math.cos(prey.heading) * prey.speed * delta;
    const wag = Math.sin(prey.clock * (5 + prey.speed * 6)) * (0.1 + prey.speed * 0.1);
    fish.body.rotation.y = wag; fish.body.rotation.z = Math.sin(prey.clock * 1.3) * 0.04;
    prey.group.position.set(prey.x, this.ground(prey.x, prey.z) - 0.07 + Math.sin(prey.clock * 1.7) * 0.012, prey.z);
    fish.ripple -= delta;
    if (fish.ripple <= 0) { lake.ripple?.(prey.x, prey.z, run ? 0.9 : 0.35); fish.ripple = run ? 0.18 : 1.1 + this.random() * 0.8; }
  }

  /** Ring positions for a snake: crawling along the ground, hanging from the eagle's feet, or lying in the nest. */
  private poseSnake(prey: Prey, delta: number, mode: 'ground' | 'held' | 'nest'): void {
    const snake = prey.snake!, { spine, length, kind } = snake, step = length / (snakeRings - 1);
    const sin = Math.sin(prey.heading), cos = Math.cos(prey.heading), gy = prey.group.position.y;
    const struggle = prey.vigor, t = prey.clock;
    for (let ring = 0; ring < snakeRings; ring++) {
      const distance = ring * step, s = ring / (snakeRings - 1), radius = snakeRadius(s, kind), base = ring * 3;
      if (mode === 'ground') {
        const lateral = (0.035 + 0.025 * Math.min(1, prey.speed / 0.4)) * (0.25 + 0.75 * smoothstep(s / 0.35)) * Math.sin(snake.k * distance - prey.wave);
        const z = -distance, x = lateral;
        const wx = prey.x + x * cos + z * sin, wz = prey.z - x * sin + z * cos;
        spine[base] = x; spine[base + 1] = this.ground(wx, wz) - gy + radius * 0.9; spine[base + 2] = z;
      } else if (mode === 'held') {
        // Gripped round the middle: both ends dangle and lash about.
        const offset = distance - length * 0.46, hang = Math.abs(offset);
        const thrash = struggle * (0.5 + 0.5 * Math.sin(t * 6 + prey.seed));
        spine[base] = Math.sin(snake.k * distance * 0.9 + t * 17) * 0.07 * (0.4 + thrash) * hang / length * 3;
        spine[base + 1] = -hang * (0.78 - thrash * 0.12) + radius;
        spine[base + 2] = Math.sign(-offset || 1) * hang * 0.4 + Math.sin(t * 9 + ring * 0.4) * 0.05 * thrash * hang / length * 3;
      } else {
        const wave = Math.sin(snake.k * distance * 1.4) * 0.05, z = -distance * 0.9;
        spine[base] = wave; spine[base + 1] = radius * 0.9; spine[base + 2] = z + length * 0.45;
      }
    }
    shapeBody(snake.body.geometry, spine, kind);
    snake.head.position.set(spine[0], spine[1], spine[2]);
    tmpA.set(spine[0] - spine[3], spine[1] - spine[4], spine[2] - spine[5]);
    if (tmpA.lengthSq() > 1e-8) snake.head.quaternion.setFromUnitVectors(tmpB.set(0, 0, 1), tmpA.normalize());
    const held = mode === 'held', screaming = held && prey.vigor > 0.15 && this.elapsed - prey.screamAt < 0.6;
    snake.jaw.rotation.x = held ? (screaming ? 0.75 : 0.2) + Math.sin(t * 20) * 0.1 * struggle : 0;
    const fangs = snake.head.getObjectByName('fangs'); if (fangs) fangs.visible = screaming;
    snake.tongue.visible = held ? false : Math.sin(prey.clock * 1.7 + prey.seed) > 0.75 && delta > 0;
    if (snake.tongue.visible) snake.tongue.scale.z = 0.4 + 0.6 * Math.abs(Math.sin(prey.clock * 14));
  }

  private holdPrey(prey: Prey, delta: number): void {
    prey.heldFor += delta;
    const t = prey.clock, vigor = prey.vigor = Math.max(0.3, 1 - prey.heldFor / 70), blend = Math.min(1, delta * 9);
    const eagleScaleInverse = 1 / eagleScale;
    prey.group.scale.setScalar(THREE.MathUtils.lerp(prey.group.scale.x, eagleScaleInverse, blend));
    const jerk = Math.sin(t * 19) * 0.5 + Math.sin(t * 11.3 + 1) * 0.5, twist = Math.sin(t * 7.7 + prey.seed);
    if (prey.kind === 'rat') {
      const rat = prey.rat!;
      const target = tmpA.set(Math.sin(t * 15) * 0.012 * vigor, -prey.size.height * 0.55 * eagleScaleInverse, 0);
      prey.group.position.lerp(target, blend);
      prey.group.rotation.set(0.12 + jerk * 0.5 * vigor, prey.group.rotation.y + (0 - prey.group.rotation.y) * blend, twist * 0.55 * vigor + Math.sin(t * 26) * 0.1 * vigor);
      if (rat.jaw) rat.jaw.rotation.x = (0.45 + 0.35 * Math.sin(t * 24)) * (vigor > 0.2 ? 1 : 0.3);
      rat.body.rotation.y = Math.sin(t * 21) * 0.2 * vigor;
    } else if (prey.kind === 'frog') {
      prey.group.position.lerp(tmpA.set(0, -0.07, 0.01), blend);
      prey.group.rotation.set(0.5 + jerk * 0.3 * vigor, prey.group.rotation.y + (0 - prey.group.rotation.y) * blend, twist * 0.3 * vigor);
      poseFrog(prey.frog!, { crouch: 0.2, extend: 0.75, kick: vigor, mouth: 0.55 + 0.45 * Math.sin(t * 8), breath: 1, time: t });
    } else if (prey.kind === 'fish') {
      // Gripped across the middle, the head forward: it arches and flaps, the tail lashing from side to side.
      prey.group.position.lerp(tmpA.set(0, -0.06, 0.02), blend);
      prey.group.rotation.set(0.1 + jerk * 0.12 * vigor, prey.group.rotation.y + (0 - prey.group.rotation.y) * blend, twist * 0.45 * vigor);
      prey.fish!.body.rotation.y = Math.sin(t * 22) * 0.45 * vigor; prey.fish!.body.rotation.z = Math.sin(t * 15 + 1) * 0.25 * vigor;
    } else {
      prey.group.position.lerp(tmpA.set(0, -0.02, 0.0), blend);
      prey.group.rotation.set(0, prey.group.rotation.y + (0 - prey.group.rotation.y) * blend, 0);
      this.poseSnake(prey, delta, 'held');
    }
  }

  // --- Pose -----------------------------------------------------------------------------------------------------------------

  private animateEagle(eagle: Eagle, delta: number): void {
    const pose = eagle.pose, target = restPose(), state = eagle.state, t = this.elapsed;
    let rate = 2.0, effort = 0, flapping = false;
    target.headPitch = 0.5 + Math.sin(t * 0.3 + eagle.index) * 0.18; target.headYaw = Math.sin(t * 0.5 + eagle.index * 3) * 0.5;
    switch (state) {
      case 'soar':
        target.spread = 1; target.splay = 1.15 + Math.sin(t * 0.4 + eagle.index) * 0.1; target.tailFan = 0.3 + Math.abs(eagle.roll) * 0.5; target.leg = 1.0; target.grip = 0.7;
        if (eagle.flapLeft > 0) { effort = 0.8; rate = 1.7; flapping = true; target.tailFan = 0.4; }
        break;
      case 'scout':
        target.spread = 1; target.splay = 1.3; target.tailFan = 0.5 + Math.abs(eagle.roll) * 0.4; target.leg = 0.6; target.grip = 0.2; target.headPitch = 0.75; target.headYaw = 0.1;
        break;
      case 'stoop': {
        const prey = eagle.prey!, distance = eagle.position.distanceTo(tmpA.set(prey.x, this.ground(prey.x, prey.z), prey.z));
        const flare = smoothstep((12 - distance) / 6), tucked = 1 - flare;
        // Wings drawn back and the legs folded for speed, then thrown open, tail fanned and talons stabbed forward as it strikes.
        target.spread = 0.06 + flare * 0.94; target.splay = 0.4 + flare * 1.1; target.tailFan = 0.08 + flare * 0.92; target.tailPitch = flare * 0.55; target.leg = 0.9 - flare * 1.95 - 0.0 * tucked; target.grip = 0.05;
        target.headPitch = 0.1; target.headYaw = 0; if (flare > 0.5) { effort = 0.25; rate = 3.5; flapping = true; }
        break;
      }
      case 'grab':
        target.spread = 1; target.splay = 1.35; target.tailFan = 1; target.tailPitch = 0.4; target.leg = -0.45; target.grip = 1; target.headPitch = 0.55; effort = 1; rate = 3.1; flapping = true; target.beak = 0.2;
        break;
      case 'carry':
        target.spread = 1; target.splay = 1.2; target.tailFan = 0.5; target.leg = -0.3; target.grip = 1; target.headPitch = 0.35 + Math.sin(t * 0.8) * 0.1; effort = 0.95; rate = 2.35; flapping = true;
        break;
      case 'approach':
        target.spread = 1; target.splay = 1.5; target.tailFan = 1; target.tailPitch = 0.45; target.leg = -0.5; target.grip = 1; target.headPitch = 0.25; effort = 0.6; rate = 3; flapping = true;
        break;
      case 'land':
        target.spread = 1; target.splay = 1.5; target.tailFan = 1; target.tailPitch = 0.7; target.leg = -0.55; target.grip = 0.5; effort = 1; rate = 3.4; flapping = true; target.headPitch = 0.3;
        break;
      case 'feed': {
        target.spread = 0; target.splay = 0.2; target.tailFan = 0.15; target.tailPitch = 0; target.leg = 0.5; target.grip = 0.9;
        const { cycle, chick } = this.feedPlan(eagle), offer = smoothstep((cycle - 0.55) / 0.12) * smoothstep((0.95 - cycle) / 0.1);
        // Tearing: head down with tugs; offering: head lifted toward the chicks, beak open.
        target.headPitch = THREE.MathUtils.lerp(0.95 + Math.abs(Math.sin(eagle.feedBeat * 5)) * 0.25 * (cycle < 0.5 ? 1 : 0), 0.3, offer);
        target.headYaw = offer * this.chickBearing(chick); target.beak = offer * 0.7 + (cycle < 0.5 ? Math.max(0, Math.sin(eagle.feedBeat * 5)) * 0.25 : 0);
        break;
      }
      case 'takeoff':
        target.spread = 1; target.splay = 1.4; target.tailFan = 0.8; target.leg = 0.3 + smoothstep(eagle.timer / 1.5) * 0.7; target.grip = 0.4; effort = 1; rate = 3; flapping = true; target.headPitch = 0.2;
        break;
    }
    // Fluent transitions: every pose parameter eases toward its target.
    const ease = (from: number, to: number, speed: number) => from + (to - from) * Math.min(1, delta * speed);
    pose.spread = ease(pose.spread, target.spread, state === 'stoop' ? 7 : 3.5); pose.splay = ease(pose.splay, target.splay, 4); pose.tailFan = ease(pose.tailFan, target.tailFan, 3);
    pose.tailPitch = ease(pose.tailPitch, target.tailPitch, 4); pose.leg = ease(pose.leg, target.leg, state === 'stoop' ? 6 : 3); pose.grip = ease(pose.grip, target.grip, 7);
    pose.headPitch = ease(pose.headPitch, target.headPitch, 5); pose.headYaw = ease(pose.headYaw, target.headYaw, 3); pose.beak = ease(pose.beak, target.beak, 9);
    pose.effort = ease(pose.effort, effort, flapping ? 4 : 2.5);
    eagle.flapRate = ease(eagle.flapRate, rate, 3);
    eagle.flapPhase += delta * eagle.flapRate * Math.PI * 2 * (pose.effort > 0.03 ? 1 : 0.2);
    pose.flap = Math.sin(eagle.flapPhase) * (state === 'feed' ? 0 : 1); pose.time = t;
    eagle.upright = ease(eagle.upright, eagle.perch, 6);
    // Perched: the body rears up, the legs stand it straight.
    poseEagle(eagle.rig, { ...pose, leg: pose.leg * (1 - eagle.upright) + 0.45 * eagle.upright });
    eagle.rig.body.rotation.x = -eagle.upright * 0.45;
    eagle.rig.body.position.y = 0;
  }

  // --- Nest -----------------------------------------------------------------------------------------------------------------

  /** Which tear-and-offer round the feeding adult is in, how far through it, and which eaglet gets this round's morsel. */
  private feedPlan(eagle: Eagle): { beat: number; cycle: number; chick: number } {
    const beat = Math.floor(eagle.feedBeat / feedRound);
    return { beat, cycle: (eagle.feedBeat % feedRound) / feedRound, chick: beat % this.nest.eaglets.length };
  }

  /** Direction of an eaglet from the adult's beak, relative to the way the adult faces. */
  private chickBearing(index: number): number {
    const home = this.nest.eaglets[index].home, perch = this.nest.perch;
    return clamp(angleDifference(Math.atan2(home.x - perch.x, home.z - perch.z), this.feedYaw), -1.3, 1.3);
  }

  /** Carries the morsel torn from the prey to the chosen eaglet, which reaches up, takes it and gulps it down. */
  private animateMorsel(delta: number): void {
    const feeder = this.eagles.find(eagle => eagle.state === 'feed');
    for (let index = 0; index < this.gulp.length; index++) this.gulp[index] = Math.max(0, this.gulp[index] - delta);
    if (!feeder || !feeder.prey) { this.morsel.visible = false; this.fedRound = -1; return; }
    const { beat, cycle, chick } = this.feedPlan(feeder), eaglet = this.nest.eaglets[chick];
    this.nest.group.updateMatrixWorld(true); feeder.rig.group.updateMatrixWorld(true);
    const beak = this.nest.group.worldToLocal(feeder.rig.head.localToWorld(tmpA.set(0, -0.045, 0.105)));
    const mouth = this.nest.group.worldToLocal(eaglet.head.localToWorld(tmpB.set(0, -0.025, 0.09)));
    const grown = smoothstep((cycle - 0.4) / 0.08);
    let scale = 0;
    if (cycle >= 0.4 && cycle < 0.78) { this.morsel.position.copy(beak); scale = grown; }
    else if (cycle >= 0.78 && cycle < 0.9) { const k = smoothstep((cycle - 0.78) / 0.12); this.morsel.position.lerpVectors(beak, mouth, k); this.morsel.position.y += Math.sin(k * Math.PI) * 0.03; scale = 1; }
    else if (cycle >= 0.9 && cycle < 0.97) { this.morsel.position.copy(mouth); scale = 1 - smoothstep((cycle - 0.9) / 0.07); }
    if (cycle >= 0.9 && this.fedRound !== beat) { this.fedRound = beat; this.gulp[chick] = 0.9; }
    this.morsel.visible = scale > 0.02; this.morsel.scale.setScalar(Math.max(0.001, scale));
    this.morsel.rotation.set(0, this.feedYaw, 0);
    if (this.morsel.userData.snake) this.morsel.scale.z *= 1.8;
  }

  private animateEaglets(delta: number, viewer: THREE.Vector3): void {
    this.beg += (this.begTarget - this.beg) * Math.min(1, delta * 2.5);
    const feeding = this.eagles.some(eagle => eagle.state === 'feed' || eagle.state === 'land');
    const t = this.elapsed;
    this.nest.eaglets.forEach((chick, index) => {
      const phase = chick.seed * 1.7, calm = 1 - this.beg;
      // Idle: dozing and bobbing, an occasional look around; begging: neck stretched up, beak gaping, wings quivering.
      const want = this.beg * (0.75 + 0.25 * Math.sin(t * 1.3 + phase));
      this.chickBeg[index] += (want - this.chickBeg[index]) * Math.min(1, delta * 6);
      const b = this.chickBeg[index];
      // Idle cheeping: every few seconds a chick lifts its head, opens its beak in a run of little calls, quivers its wings and peeps.
      if (this.chickCall[index] > 0) this.chickCall[index] -= delta;
      else if (t >= this.chickNextCall[index] && this.beg < 0.3) {
        this.chickCallLength[index] = this.chickCall[index] = 0.8 + this.random() * 1.1; this.chickNextCall[index] = t + 2.5 + this.random() * 6;
        this.onSound?.('eaglet-peep', viewer.distanceTo(this.nestOrigin), 0.45 + this.random() * 0.25);
      }
      const call = this.chickCall[index] > 0 ? Math.sin(Math.PI * (1 - this.chickCall[index] / this.chickCallLength[index])) ** 0.5 : 0;
      const pulse = call * Math.max(0, Math.sin(t * 15 + phase)), fidget = calm * (0.5 + 0.5 * Math.sin(t * 0.23 + phase * 5));
      chick.head.rotation.set(
        -b * (0.85 + 0.2 * Math.sin(t * 7 + phase)) + calm * (0.25 + Math.sin(t * 0.6 + phase) * 0.12 - call * 0.65) + fidget * Math.sin(t * 1.9 + phase) * 0.08,
        calm * Math.sin(t * 0.35 + phase * 2) * 0.6 + b * Math.sin(t * 3.1 + phase) * 0.25 + call * Math.sin(t * 2.3 + phase) * 0.3, 0,
      );
      chick.head.position.y = 0.22 + b * 0.07 + call * 0.04; chick.head.position.z = 0.12 + b * 0.04 + call * 0.02;
      // The chick being fed stretches up to the beak with its mouth wide, then gulps the morsel down.
      const feeder = this.eagles.find(eagle => eagle.state === 'feed' && eagle.prey), plan = feeder ? this.feedPlan(feeder) : undefined;
      const reach = plan && plan.chick === index ? smoothstep((plan.cycle - 0.55) / 0.12) * smoothstep((0.93 - plan.cycle) / 0.05) : 0, swallow = this.gulp[index] > 0 ? Math.sin((1 - this.gulp[index] / 0.9) * Math.PI) : 0;
      chick.head.rotation.x += -reach * 0.6 + swallow * (0.55 + 0.2 * Math.sin(t * 22));
      chick.head.position.y += reach * 0.05; chick.head.position.z += reach * 0.03;
      chick.jaw.rotation.x = b * (0.65 + 0.35 * Math.sin(t * 13 + phase)) + pulse * 0.55 + calm * Math.max(0, Math.sin(t * 0.9 + phase * 3) - 0.92) * 4;
      chick.jaw.rotation.x = Math.max(chick.jaw.rotation.x, reach * 0.9) * (1 - swallow * 0.8);
      const mouth = chick.head.userData.mouth as THREE.Object3D | undefined; if (mouth) mouth.visible = chick.jaw.rotation.x > 0.12;
      chick.wings.forEach((wing, side) => { wing.rotation.z = (side ? -1 : 1) * (b * (0.35 + 0.35 * Math.sin(t * 22 + phase + side)) + call * (0.12 + 0.1 * Math.sin(t * 19 + phase + side)) + fidget * Math.max(0, Math.sin(t * 0.5 + phase * 2 + side)) * 0.1); });
      chick.group.position.y = chick.home.y + b * 0.025 * Math.abs(Math.sin(t * 9 + phase)) + call * 0.01 * Math.abs(Math.sin(t * 15 + phase));
      // Breathing and shuffling in place even when nothing is happening.
      chick.group.scale.y = chick.size * (1 + b * 0.12 + 0.014 * Math.sin(t * 2.4 + phase) + call * 0.05);
      chick.group.rotation.z = fidget * Math.sin(t * 0.7 + phase * 3) * 0.04;
    });
    if (feeding) this.begTarget = 1;
    this.animateMorsel(delta);
    this.nestChatter(viewer, delta);
  }

  /** Eaglets call now and then, and plaintively in a chorus while an adult feeds them; heard from afar even when the nest itself is not drawn. */
  private nestChatter(viewer: THREE.Vector3, delta = 0): void {
    const distance = viewer.distanceTo(this.nestOrigin), feeding = this.eagles.some(eagle => eagle.state === 'feed' || eagle.state === 'land' || eagle.state === 'approach');
    if (this.elapsed < this.nextPeepAt || (!feeding && this.nest.group.visible)) return;   // near the nest the chicks peep on their own, one by one
    this.nextPeepAt = this.elapsed + (feeding ? 1.1 + this.random() * 0.8 : 9 + this.random() * 14);
    if (distance < 75) this.onSound?.('eaglet-peep', distance, feeding ? 1 : 0.6);
  }
}
