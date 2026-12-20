import * as THREE from 'three';
import { createFish } from './fish';
import type { FishKind } from './fish';
import { createFrog, poseFrog, restPose } from './frog';

export type HeronPreyKind = 'fish' | 'frog';
const fishKinds: FishKind[] = ['perch', 'roach', 'rudd', 'crucian'];
const TAU = Math.PI * 2;
const smooth = (value: number, from: number, to: number) => { const t = Math.min(1, Math.max(0, (value - from) / (to - from))); return t * t * (3 - 2 * t); };

/**
 * What a heron or egret hunts: a small fish idling just under the surface of the shallows, or a frog sitting at the water's edge.
 * It sits where the heron put it, then is either seized (`grab`) and swallowed or, if the strike misses, bolts (`escape`).
 */
export class HeronPrey {
  readonly kind: HeronPreyKind;
  readonly group = new THREE.Group();
  /** `live` until seized, `held` in the beak, `escape` after a miss, `gone` when it is out of sight. */
  state: 'live' | 'held' | 'escape' | 'gone' = 'live';
  x: number; z: number;
  private readonly home: { x: number; z: number };
  private readonly body: THREE.Object3D;
  private readonly rest: number;
  private readonly water: number;
  private heading: number;
  private clock = 0;
  private fade = 0;
  private escapeHeading = 0;

  constructor(kind: HeronPreyKind, x: number, z: number, water: number, ground: number, seed: number) {
    this.kind = kind; this.x = x; this.z = z; this.home = { x, z }; this.water = water; this.heading = seed * TAU;
    if (kind === 'fish') {
      const fish = createFish(fishKinds[Math.floor(seed * 97) % fishKinds.length]);
      const size = new THREE.Box3().setFromObject(fish).getSize(new THREE.Vector3());
      fish.scale.multiplyScalar(0.26 / Math.max(0.01, size.z)); this.body = fish; this.rest = water - 0.06;
    } else {
      this.body = createFrog(); this.rest = Math.max(ground, water - 0.02);
      poseFrog(this.body as THREE.Group, { ...restPose, look: 0.5 });
    }
    this.group.add(this.body); this.place();
  }

  private place(): void { this.group.position.set(this.x, this.rest, this.z); this.group.rotation.set(0, this.heading, 0); }

  /** Seized: it now rides in the beak. */
  grab(): void { this.state = 'held'; }
  /** The strike missed: the prey bolts away from the heron. */
  flee(from: { x: number; z: number }): void { this.state = 'escape'; this.fade = 0; this.escapeHeading = Math.atan2(this.x - from.x, this.z - from.z); this.heading = this.escapeHeading; }

  update(delta: number): void {
    this.clock += delta;
    if (this.state === 'live') {
      if (this.kind === 'fish') {
        // Idle and drifting in a small circle, the tail beating gently.
        this.heading += Math.sin(this.clock * 0.7) * delta * 0.8;
        this.x = this.home.x + Math.sin(this.clock * 0.35) * 0.18; this.z = this.home.z + Math.cos(this.clock * 0.3) * 0.18;
        this.body.rotation.y = Math.sin(this.clock * 4) * 0.18;
      } else poseFrog(this.body as THREE.Group, { ...restPose, look: 0.5, throat: 0.5 + 0.5 * Math.sin(this.clock * 3) });
      this.place();
    } else if (this.state === 'escape') {
      this.fade += delta;
      if (this.kind === 'fish') {
        this.x += Math.sin(this.escapeHeading) * 3.2 * delta; this.z += Math.cos(this.escapeHeading) * 3.2 * delta;
        this.body.rotation.y = Math.sin(this.clock * 30) * 0.4; this.clock += delta * 2;
        this.group.position.set(this.x, this.rest - this.fade * 0.18, this.z);
        if (this.fade > 0.7) this.state = 'gone';
      } else {
        // One big hop and a plop into the water.
        const t = Math.min(1, this.fade / 0.6);
        this.x += Math.sin(this.escapeHeading) * 2.4 * delta; this.z += Math.cos(this.escapeHeading) * 2.4 * delta;
        poseFrog(this.body as THREE.Group, { ...restPose, ext: smooth(t, 0, 0.3), arm: 0.8 * smooth(t, 0, 0.3) });
        this.group.position.set(this.x, this.rest + Math.sin(t * Math.PI) * 0.35 - smooth(t, 0.85, 1) * 0.1, this.z);
        if (this.fade > 0.7) this.state = 'gone';
      }
    }
    this.group.visible = this.state !== 'gone';
  }

  /** Carried in the beak (`tip`), thrashing, then thrown back and slid down the throat (`throat`) as `progress` runs 0..1. */
  hold(tip: THREE.Vector3, throat: THREE.Vector3, progress: number, delta: number, facing: number): void {
    this.clock += delta;
    const slide = smooth(progress, 0.45, 1), thrash = (1 - slide) * Math.sin(this.clock * 24);
    this.group.position.lerpVectors(tip, throat, slide);
    this.group.scale.setScalar(1 - smooth(progress, 0.6, 1) * 0.95);
    if (this.kind === 'fish') {
      // Gripped across the middle: hangs crosswise from the beak, flipping.
      this.group.rotation.set(thrash * 0.4, facing + Math.PI / 2, 0.15);
      this.body.rotation.y = thrash * 0.6;
    } else {
      this.group.rotation.set(0.9 + thrash * 0.25, facing, 0);
      poseFrog(this.body as THREE.Group, { ...restPose, ext: 0.85 + 0.15 * thrash, arm: 0.6, spread: 0.2, crouch: 0 });
    }
    if (progress >= 1) { this.state = 'gone'; this.group.visible = false; }
  }
}
