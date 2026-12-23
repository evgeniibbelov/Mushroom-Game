import * as THREE from 'three';
import { createFish } from './fish';
import type { FishKind } from './fish';
import { createFrog, poseFrog, restPose } from './frog';

export type HeronPreyKind = 'fish' | 'frog';
const fishKinds: FishKind[] = ['perch', 'roach', 'rudd', 'crucian'];
const TAU = Math.PI * 2;
const smooth = (value: number, from: number, to: number) => { const t = Math.min(1, Math.max(0, (value - from) / (to - from))); return t * t * (3 - 2 * t); };

/** Where the heron's beak and gullet are this frame, in world space (the lakeside group has no transform of its own). */
export interface BeakFrame {
  /** The grip: a little back from the tip of the beak. */
  bite: THREE.Vector3;
  /** The corner of the mouth, where swallowed prey disappears. */
  gape: THREE.Vector3;
  /** Unit vector along the beak, from the gape towards the tip. */
  axis: THREE.Vector3;
  /** Unit vector across the head (to the bird's left). */
  side: THREE.Vector3;
  /** The gullet from the throat (first point) down to the base of the neck, nudged to the front of the neck where a swallowed lump shows. */
  gullet: THREE.Vector3[];
}

/** How the prey sits in the beak: `turn` 0 crosswise .. 1 lengthwise head first; `slide` 0 at the tip .. 1 gone down; `thrash` 0..1; `lump` where the lump is down the gullet (0 throat .. 1 base, outside that range none). */
export interface HoldPose { turn: number; slide: number; thrash: number; lump: number }

/**
 * What a heron or egret hunts: a small fish idling just under the surface of the shallows, or a frog sitting at the water's edge.
 * It sits where the heron put it, then is either seized (`grab`) and swallowed or, if the strike misses, bolts (`escape`).
 * `group` stays at the origin: `holder` carries the animal, and `lump` is the bulge that slides down the heron's neck once it is swallowed.
 */
export class HeronPrey {
  readonly kind: HeronPreyKind;
  readonly group = new THREE.Group();
  readonly holder = new THREE.Group();
  readonly lump: THREE.Mesh;
  /** `live` until seized, `held` in the beak, `escape` after a miss, `gone` when it is out of sight. */
  state: 'live' | 'held' | 'escape' | 'gone' = 'live';
  x: number; z: number;
  /** Nose-to-tail length (m). */
  readonly length: number;
  private readonly home: { x: number; z: number };
  private readonly body: THREE.Object3D;
  private readonly rest: number;
  private heading: number;
  private clock = 0;
  private fade = 0;
  private escapeHeading = 0;

  constructor(kind: HeronPreyKind, x: number, z: number, water: number, ground: number, seed: number, neckColour = '#e2dfd8') {
    this.kind = kind; this.x = x; this.z = z; this.home = { x, z }; this.heading = seed * TAU;
    if (kind === 'fish') {
      const fish = createFish(fishKinds[Math.floor(seed * 97) % fishKinds.length]);
      const size = new THREE.Box3().setFromObject(fish).getSize(new THREE.Vector3());
      fish.scale.multiplyScalar(0.24 / Math.max(0.01, size.z)); this.body = fish; this.rest = water - 0.06; this.length = 0.24;
    } else {
      this.body = createFrog(); this.rest = Math.max(ground, water - 0.02);
      poseFrog(this.body as THREE.Group, { ...restPose, look: 0.5 });
      this.length = Math.max(0.05, new THREE.Box3().setFromObject(this.body).getSize(new THREE.Vector3()).z);
    }
    this.holder.add(this.body); this.group.add(this.holder);
    this.lump = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshStandardMaterial({ color: neckColour, roughness: 0.95 }));
    this.lump.visible = false; this.lump.castShadow = true; this.group.add(this.lump);
    this.place();
  }

  private place(): void { this.holder.position.set(this.x, this.rest, this.z); this.holder.rotation.set(0, this.heading, 0); }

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
        this.holder.position.set(this.x, this.rest - this.fade * 0.18, this.z);
        if (this.fade > 0.7) this.state = 'gone';
      } else {
        // One big hop and a plop into the water.
        const t = Math.min(1, this.fade / 0.6);
        this.x += Math.sin(this.escapeHeading) * 2.4 * delta; this.z += Math.cos(this.escapeHeading) * 2.4 * delta;
        poseFrog(this.body as THREE.Group, { ...restPose, ext: smooth(t, 0, 0.3), arm: 0.8 * smooth(t, 0, 0.3) });
        this.holder.position.set(this.x, this.rest + Math.sin(t * Math.PI) * 0.35 - smooth(t, 0.85, 1) * 0.1, this.z);
        if (this.fade > 0.7) this.state = 'gone';
      }
    }
    this.holder.visible = this.state !== 'gone';
  }

  private readonly basis = new THREE.Matrix4();
  private readonly across = new THREE.Quaternion();
  private readonly along = new THREE.Quaternion();
  private readonly twist = new THREE.Quaternion();
  private readonly up = new THREE.Vector3();
  private readonly ahead = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly tail = new THREE.Vector3();

  /**
   * In the beak. Gripped across the middle it struggles; tossed, it comes round to lie along the beak head first, its tail out past the tip;
   * then it is gulped down in jerks, shrinking into the gape, and a lump runs down the gullet.
   */
  hold(beak: BeakFrame, pose: HoldPose, delta: number): void {
    this.clock += delta;
    const { axis, side } = beak, L = this.length, wriggle = pose.thrash * Math.sin(this.clock * 24);
    // Two orientations of the body (local +z is its nose, +y its back): crosswise in the beak, and lengthwise with the nose into the mouth.
    this.up.crossVectors(axis, side).normalize();
    this.right.crossVectors(this.up, side);
    this.basis.makeBasis(this.right, this.up, side); this.across.setFromRotationMatrix(this.basis);
    this.ahead.copy(axis).negate(); this.right.crossVectors(this.up, this.ahead);
    this.basis.makeBasis(this.right, this.up, this.ahead); this.along.setFromRotationMatrix(this.basis);
    const turn = THREE.MathUtils.clamp(pose.turn, 0, 1), slide = THREE.MathUtils.clamp(pose.slide, 0, 1);
    this.holder.quaternion.slerpQuaternions(this.across, this.along, turn);
    // Thrashing: it twists about the beak and flips its tail.
    this.twist.setFromAxisAngle(axis, wriggle * 0.45); this.holder.quaternion.premultiply(this.twist);
    // Lengthwise its tail sticks out past the tip; as it is swallowed the tail end slides back to the gape and the body shrinks into the mouth.
    const scale = 1 - smooth(slide, 0, 1) * 0.92;
    this.tail.copy(beak.bite).addScaledVector(axis, L * 0.85 * turn).lerp(beak.gape, slide);
    this.holder.position.copy(this.tail).addScaledVector(axis, -L * scale * 0.5 * turn);
    this.holder.scale.setScalar(scale);
    this.holder.visible = slide < 0.98;
    if (this.kind === 'fish') this.body.rotation.y = wriggle * 0.6 + (1 - pose.thrash) * Math.sin(this.clock * 9) * 0.08 * (1 - slide);
    else poseFrog(this.body as THREE.Group, { ...restPose, ext: 0.85 + 0.15 * wriggle, arm: 0.6 + 0.3 * wriggle, spread: 0.2, crouch: 0 });
    this.placeLump(beak.gullet, pose.lump);
  }

  /** The swallowed lump, `at` 0..1 down the gullet; it swells in at the throat and fades into the chest at the bottom. */
  private placeLump(gullet: THREE.Vector3[], at: number): void {
    this.lump.visible = at > 0 && at < 1 && gullet.length > 1;
    if (!this.lump.visible) return;
    let total = 0; for (let i = 1; i < gullet.length; i++) total += gullet[i].distanceTo(gullet[i - 1]);
    let left = at * total, i = 1;
    while (i < gullet.length - 1 && left > gullet[i].distanceTo(gullet[i - 1])) { left -= gullet[i].distanceTo(gullet[i - 1]); i++; }
    const a = gullet[i - 1], b = gullet[i], span = Math.max(1e-6, a.distanceTo(b));
    this.lump.position.lerpVectors(a, b, Math.min(1, left / span));
    const r = (this.kind === 'fish' ? 0.015 : 0.014) * smooth(at, 0, 0.12) * (1 - smooth(at, 0.8, 1) * 0.8);
    this.lump.scale.set(r, r * 1.5, r);
    this.ahead.subVectors(b, a).normalize(); this.lump.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, this.ahead);
  }
}
