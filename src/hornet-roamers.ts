import * as THREE from 'three';
import type { LabelSpot } from './labels';
import { buildHornet, poseHornet, type HornetModel } from './hornet-model';

/**
 * The nest's foragers. Each lives in the nest, walks out of the mouth, takes off and flies to a place somewhere in the wood, the lake basin or the foothills
 * of the mountain, hangs there a while (over a flower, at the water's edge, in a glade), and either goes on to another place or comes back, lands on the
 * lip of the mouth and walks in. Many of their stops are chosen near the walker, so one meets hornets wherever one goes, and when the walker is close to the nest
 * the traffic through the door is brisk.
 */

export interface RoamerNest {
  /** World positions: the lip of the mouth, a point inside, and the direction (unit, horizontal) the mouth faces. */
  rim: THREE.Vector3; inner: THREE.Vector3; outward: THREE.Vector3;
}
export interface RoamerWorld {
  /** Height of the ground or the water below a point. */
  surface(x: number, z: number): number;
  /** Whether hornets go there at all (not desert, savanna, steppe, bare rock or snow). */
  valid(x: number, z: number): boolean;
  /** Regions they visit: centre and radius. */
  regions: { x: number; z: number; r: number; weight: number }[];
}

type State = 'inside' | 'walkOut' | 'stand' | 'cruise' | 'hover' | 'land' | 'walkIn';
interface Roamer {
  model: HornetModel; state: State; t: number; timer: number; seed: number; trips: number; tour: number;
  velocity: THREE.Vector3; target: THREE.Vector3; heading: number; spot: LabelSpot; away: number;
}

export class HornetRoamers {
  readonly labelSpots: LabelSpot[] = [];
  private readonly roamers: Roamer[] = [];
  private readonly nest: RoamerNest;
  private readonly world: RoamerWorld;
  private readonly random: () => number;
  private readonly group = new THREE.Group();
  private readonly tmp = new THREE.Vector3(); private readonly tmpB = new THREE.Vector3();
  private elapsed = 0;

  constructor(scene: THREE.Scene, nest: RoamerNest, world: RoamerWorld, random: () => number, count: number, text: LabelSpot['text']) {
    this.nest = nest; this.world = world; this.random = random;
    this.group.name = 'hornet foragers'; scene.add(this.group);
    for (let index = 0; index < count; index++) {
      const model = buildHornet(true); model.group.scale.setScalar(1); model.group.visible = false; this.group.add(model.group);
      const spot: LabelSpot = { x: 0, y: -100, z: 0, kind: 'plant', reach: 70, bias: 3, parts: [{ y0: -0.12, y1: 0.12, r: 0.2 }], text };
      this.labelSpots.push(spot);
      const roamer: Roamer = { model, state: 'inside', t: 0, timer: 2 + index * 5 + random() * 8, seed: random() * 100, trips: 0, tour: 0, velocity: new THREE.Vector3(), target: new THREE.Vector3(), heading: 0, spot, away: 0 };
      this.roamers.push(roamer);
      // Half are already out on the wing at the start, spread over the regions, so the wood is not empty when the walker arrives.
      if (index % 2 === 1) { this.place(roamer); roamer.state = 'cruise'; roamer.tour = 2 + Math.floor(random() * 3); this.pick(roamer, new THREE.Vector3(1e9, 0, 1e9)); }
    }
  }

  /** Puts a roamer at a random point of a random region. */
  private place(r: Roamer): void {
    const region = this.region(), p = r.model.group.position;
    for (let attempt = 0; attempt < 12; attempt++) {
      const angle = this.random() * Math.PI * 2, reach = Math.sqrt(this.random()) * region.r, x = region.x + Math.cos(angle) * reach, z = region.z + Math.sin(angle) * reach;
      if (this.world.valid(x, z)) { p.set(x, this.world.surface(x, z) + 1.5 + this.random() * 2, z); return; }
    }
    p.copy(this.nest.rim).y += 2;
  }
  private region(): RoamerWorld['regions'][number] {
    const total = this.world.regions.reduce((sum, region) => sum + region.weight, 0); let roll = this.random() * total;
    for (const region of this.world.regions) { roll -= region.weight; if (roll <= 0) return region; }
    return this.world.regions[0];
  }

  /** Chooses where a roamer goes next: near the walker, to a region, or home when it has been out long enough. */
  private pick(r: Roamer, viewer: THREE.Vector3): void {
    const target = r.target;
    r.trips++;
    if (r.trips > r.tour) { target.copy(this.nest.rim); target.addScaledVector(this.nest.outward, 0.25); target.y += 0.2; r.trips = 0; r.state = 'cruise'; r.timer = -1; return; }
    r.timer = 0;
    for (let attempt = 0; attempt < 10; attempt++) {
      let x: number, z: number;
      const roll = this.random();
      if (roll < 0.4 && Math.abs(viewer.x) < 1e8) { const angle = this.random() * Math.PI * 2, reach = 8 + this.random() * 32; x = viewer.x + Math.cos(angle) * reach; z = viewer.z + Math.sin(angle) * reach; }
      else if (roll < 0.55) { const angle = this.random() * Math.PI * 2, reach = 3 + this.random() * 18; x = this.nest.rim.x + Math.cos(angle) * reach; z = this.nest.rim.z + Math.sin(angle) * reach; }
      else { const region = this.region(), angle = this.random() * Math.PI * 2, reach = Math.sqrt(this.random()) * region.r; x = region.x + Math.cos(angle) * reach; z = region.z + Math.sin(angle) * reach; }
      if (!this.world.valid(x, z)) continue;
      target.set(x, this.world.surface(x, z) + 0.7 + this.random() * 2.2, z); return;
    }
    target.copy(this.nest.rim).y += 2.5;
  }

  update(delta: number, viewer: THREE.Vector3): void {
    delta = Math.min(delta, 0.05); this.elapsed += delta;
    const nearNest = Math.hypot(viewer.x - this.nest.rim.x, viewer.z - this.nest.rim.z) < 30;
    for (const r of this.roamers) {
      const group = r.model.group, p = group.position;
      switch (r.state) {
        case 'inside':
          group.visible = false; r.timer -= delta;
          if (r.timer <= 0) { r.state = 'walkOut'; r.t = 0; r.tour = 1 + Math.floor(this.random() * 4); }
          break;
        case 'walkOut': case 'walkIn': {
          // On foot through the mouth: the dark inside to the lip of the mouth, or the other way, at a steady crawl.
          r.t += delta / 1.8; const t = Math.min(1, r.t), s = r.state === 'walkOut' ? t : 1 - t;
          p.lerpVectors(this.nest.inner, this.nest.rim, s); p.y += Math.abs(Math.sin(this.elapsed * 14 + r.seed)) * 0.004;
          this.face(r, r.state === 'walkOut' ? this.nest.outward : this.tmp.copy(this.nest.outward).negate(), 0);
          poseHornet(r.model, this.elapsed, r.seed, false); group.visible = true;
          if (t >= 1) { if (r.state === 'walkOut') { r.state = 'stand'; r.t = 0; r.timer = 0.6 + this.random() * 1.2; } else { r.state = 'inside'; group.visible = false; r.timer = (nearNest ? 6 : 25) + this.random() * (nearNest ? 12 : 50); } }
          break;
        }
        case 'stand': {
          // Stands on the lip rubbing its antennae and cleaning its wings, then lifts off.
          r.timer -= delta; p.copy(this.nest.rim); this.face(r, this.nest.outward, 0);
          poseHornet(r.model, this.elapsed, r.seed, r.timer < 0.25); r.model.head.rotation.x = Math.sin(this.elapsed * 7 + r.seed) * 0.15;
          if (r.timer <= 0) { r.state = 'cruise'; r.velocity.copy(this.nest.outward).multiplyScalar(1.5).setY(1.5); this.pick(r, viewer); }
          break;
        }
        case 'cruise': {
          const toTarget = this.tmp.copy(r.target).sub(p), distance = toTarget.length(), homing = r.timer < 0;
          if (distance < (homing ? 0.5 : 1.4)) {
            if (homing) { r.state = 'land'; r.t = 0; r.timer = 0; }
            else { r.state = 'hover'; r.t = 0; r.timer = 1.5 + this.random() * 5; }
            break;
          }
          const speed = (homing ? 6.5 : 5 + Math.sin(r.seed) * 0.8) * Math.min(1, 0.4 + distance * 0.25);
          toTarget.divideScalar(distance).multiplyScalar(speed);
          toTarget.x += Math.sin(this.elapsed * 2.1 + r.seed) * 1.1; toTarget.y += Math.sin(this.elapsed * 3.3 + r.seed * 2) * 0.8; toTarget.z += Math.cos(this.elapsed * 1.9 + r.seed) * 1.1;
          r.velocity.lerp(toTarget, Math.min(1, delta * 2.6));
          p.addScaledVector(r.velocity, delta);
          const floor = this.world.surface(p.x, p.z) + 0.5; if (p.y < floor) { p.y += (floor - p.y) * Math.min(1, delta * 6); r.velocity.y = Math.max(r.velocity.y, 0.5); }
          this.face(r, this.tmpB.copy(r.velocity), 1); poseHornet(r.model, this.elapsed, r.seed, true);
          break;
        }
        case 'hover': {
          // Hangs over a flower or the water, drifting in short darts, nose to the ground, then moves on.
          r.timer -= delta; r.t += delta;
          this.tmp.set(Math.sin(r.t * 1.7 + r.seed) * 0.35 + Math.sin(r.t * 5.3) * 0.05, Math.sin(r.t * 2.3 + r.seed) * 0.12, Math.cos(r.t * 1.3 + r.seed * 2) * 0.35).add(r.target);
          p.lerp(this.tmp, Math.min(1, delta * 3)); r.velocity.multiplyScalar(0.9);
          this.tmpB.set(Math.sin(r.t * 0.8 + r.seed), -0.35, Math.cos(r.t * 0.8 + r.seed)); this.face(r, this.tmpB, 0.9);
          poseHornet(r.model, this.elapsed, r.seed, true); r.model.head.rotation.x = 0.3;
          if (r.timer <= 0) { r.state = 'cruise'; this.pick(r, viewer); }
          break;
        }
        case 'land': {
          // Settles onto the lip of the mouth, wings folding, and walks in.
          r.t += delta / 0.8; const t = Math.min(1, r.t);
          p.lerp(this.nest.rim, Math.min(1, delta * 6)); this.face(r, this.tmp.copy(this.nest.outward).negate(), 0);
          poseHornet(r.model, this.elapsed, r.seed, t < 0.7);
          if (t >= 1 || p.distanceTo(this.nest.rim) < 0.02) { r.state = 'walkIn'; r.t = 0; }
          break;
        }
      }
      // Drawn only where the walker could see it.
      const flying = r.state === 'cruise' || r.state === 'hover' || r.state === 'land';
      if (flying || r.state === 'stand') group.visible = Math.hypot(p.x - viewer.x, p.z - viewer.z) < 90;
      if (group.visible) { r.spot.x = p.x; r.spot.y = p.y; r.spot.z = p.z; } else r.spot.y = -100;
    }
  }

  private face(r: Roamer, dir: THREE.Vector3, pitchScale: number): void {
    const dx = dir.x, dz = dir.z, flat = Math.hypot(dx, dz);
    if (flat > 1e-4) r.heading = Math.atan2(dx, dz);
    r.model.group.rotation.set(-Math.atan2(dir.y, flat) * 0.6 * pitchScale, r.heading, 0, 'YXZ');
  }

  dispose(): void { this.group.removeFromParent(); }
}
