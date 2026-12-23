import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { groundHeight, clampToWorld } from './world';
import { blocksWalker } from './lake';
import type { Ladder } from './tower';

/** Eye-to-body-centre offsets: the capsule centre sits 0.9 m above the feet. */
/** Running (6.6 m/s) must clearly beat the forester's chase pace (3.8 m/s, see forester.ts). */
const runSpeed = 6.6;
const bodyLift = 0.9, climbSpeed = 1.7, ladderStandOff = 0.5;
type Climb = { ladder: Ladder; s: number; phase: 'mount-up' | 'climb' | 'mount-down'; blend: number; lock: boolean; from: THREE.Vector3 };

export class PlayerController {
  readonly camera = new THREE.PerspectiveCamera(66, innerWidth / innerHeight, 0.04, 700);
  readonly keys = new Set<string>();
  readonly touch = new THREE.Vector2();
  readonly body: RAPIER.RigidBody;
  private readonly collider: RAPIER.Collider;
  private readonly controller: RAPIER.KinematicCharacterController;
  private readonly physics: RAPIER.World;
  /** Eases the view toward a point (used so the forester is framed head to foot during a talk). */
  aimAt(target: THREE.Vector3, delta: number): void {
    const dx = target.x - this.camera.position.x, dy = target.y - this.camera.position.y, dz = target.z - this.camera.position.z;
    const yaw = Math.atan2(-dx, -dz), pitch = Math.atan2(dy, Math.hypot(dx, dz)), k = 1 - Math.exp(-delta * 4);
    this.yaw += Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)) * k;
    this.pitch += (pitch - this.pitch) * k;
    this.camera.rotation.set(this.pitch, this.yaw, 0);
  }

  private yaw = 0;
  private pitch = -0.48;
  private walkingTime = 0;
  moving = false;
  running = false;
  quiet = false;
  private verticalSpeed = 0;
  private jumpRequested = false;
  private wheelForward = 0;
  private wheelSideways = 0;
  /** 0 standing, 1 fully crouched; eased so the eye height glides down and up. */
  private crouchAmount = 0;
  get crouching(): boolean { return this.crouchAmount > 0.5; }
  /** Ladders the walker can climb; set by the world. */
  ladders: Ladder[] = [];
  private climb: Climb | null = null;
  get climbing(): boolean { return this.climb !== null; }
  /** Progress up the current ladder, 0 (foot) to 1 (platform), or -1 when not climbing. */
  get climbProgress(): number { return this.climb ? this.climb.s : -1; }

  constructor(physics: RAPIER.World) {
    this.physics = physics;
    this.body = physics.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, groundHeight(0, 26) + 0.90, 26));
    this.collider = physics.createCollider(RAPIER.ColliderDesc.capsule(0.58, 0.3), this.body);
    this.controller = physics.createCharacterController(0.015);
    this.controller.enableAutostep(0.3, 0.2, true);
    this.controller.enableSnapToGround(0.4);
    this.controller.setMaxSlopeClimbAngle(Math.PI / 4);
    this.controller.setMinSlopeSlideAngle(Math.PI / 3);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(this.pitch, this.yaw, 0);
    this.syncCamera(0);
    addEventListener('keydown', event => {
      if (event.code === 'Space' && !event.repeat && !((event.target instanceof HTMLInputElement && event.target.id !== 'key-sink') || event.target instanceof HTMLButtonElement || event.target instanceof HTMLSelectElement)) { this.requestJump(); event.preventDefault(); }
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'KeyC', 'ControlLeft', 'ControlRight', 'KeyX', 'KeyJ', 'KeyL', 'KeyI', 'KeyK'].includes(event.code) && !((event.target instanceof HTMLInputElement && event.target.id !== 'key-sink') || event.target instanceof HTMLSelectElement)) {
        this.keys.add(event.code);
        event.preventDefault();
      }
    });
    addEventListener('keyup', event => this.keys.delete(event.code));
    addEventListener('blur', () => this.clearInput());
  }

  look(horizontal: number, vertical: number): void {
    this.yaw -= horizontal * 0.0024;
    this.pitch = THREE.MathUtils.clamp(this.pitch - vertical * 0.0024, -1.38, 1.3);
    this.camera.rotation.set(this.pitch, this.yaw, 0);
  }

  requestJump(): void { this.jumpRequested = true; }

  walkWithWheel(deltaY: number, deltaMode = 0, deltaX = 0): void {
    if (!Number.isFinite(deltaY) || !Number.isFinite(deltaX)) return;
    const units = deltaMode === 1 ? 16 : deltaMode === 2 ? 120 : 1;
    // A larger wheel reserve while Shift is held, so a running walker is not starved after each short flick.
    const reserve = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 7 : 2.5;
    this.wheelForward = THREE.MathUtils.clamp(this.wheelForward - deltaY * units * 0.0045, -reserve, reserve);
    this.wheelSideways = THREE.MathUtils.clamp(this.wheelSideways + deltaX * units * 0.0045, -2.5, 2.5);
  }

  step(delta: number, enabled: boolean): void {
    const forward = Number(this.keys.has('KeyW') || this.keys.has('ArrowUp')) - Number(this.keys.has('KeyS') || this.keys.has('ArrowDown')) + this.touch.y + (Math.abs(this.wheelForward) > 0.001 ? Math.sign(this.wheelForward) : 0);
    const sideways = Number(this.keys.has('KeyD') || this.keys.has('ArrowRight')) - Number(this.keys.has('KeyA') || this.keys.has('ArrowLeft')) + this.touch.x + (Math.abs(this.wheelSideways) > 0.001 ? Math.sign(this.wheelSideways) : 0);
    if (this.rider) {
      // Rowing: the boat takes the walker's inputs and carries them; the walker only looks around, and turns as the boat turns under them.
      const spot = this.rider(enabled ? Math.max(-1, Math.min(1, forward)) : 0, enabled ? Math.max(-1, Math.min(1, sideways)) : 0, delta, this.yaw);
      this.body.setNextKinematicTranslation({ x: spot.x, y: spot.y, z: spot.z });
      if (spot.turn) { this.yaw += spot.turn; this.camera.rotation.set(this.pitch, this.yaw, 0); }
      this.wheelForward -= Math.sign(this.wheelForward) * Math.min(Math.abs(this.wheelForward), delta * 2.65);
      this.wheelSideways -= Math.sign(this.wheelSideways) * Math.min(Math.abs(this.wheelSideways), delta * 2.65);
      this.moving = false; this.running = false; this.quiet = true; this.verticalSpeed = 0;
      return;
    }
    const direction = new THREE.Vector3(sideways, 0, -forward);
    const wantsCrouch = enabled && !this.climb && !this.stepOff && (this.keys.has('ControlLeft') || this.keys.has('ControlRight') || this.keys.has('KeyX'));
    this.crouchAmount += ((wantsCrouch ? 1 : 0) - this.crouchAmount) * (1 - Math.exp(-delta * 10));
    const crouched = this.crouching;
    if (enabled) {
      const turn = Number(this.keys.has('KeyL')) - Number(this.keys.has('KeyJ')), tilt = Number(this.keys.has('KeyI')) - Number(this.keys.has('KeyK'));
      if (turn || tilt) { this.yaw -= turn * 1.9 * delta; this.pitch = THREE.MathUtils.clamp(this.pitch + tilt * 1.2 * delta, -1.38, 1.3); this.camera.rotation.set(this.pitch, this.yaw, 0); }
    }
    this.moving = enabled && direction.lengthSq() > 0.01;
    this.quiet = this.keys.has('KeyC') || crouched || !this.moving;
    this.running = this.moving && !this.keys.has('KeyC') && !crouched && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'));
    if (direction.lengthSq() > 1) direction.normalize();
    if (this.stepOff) { this.advanceStepOff(delta); return; }
    if (this.climb || (enabled && this.tryStartClimb(direction))) { this.stepClimb(delta, enabled, forward); return; }
    direction.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
    direction.multiplyScalar(enabled ? delta * (this.running ? runSpeed : this.keys.has('KeyC') ? 1.0 : crouched ? 1.4 : 2.65) : 0);
    if (enabled) {
      const consumed = delta * (this.running ? runSpeed : this.keys.has('KeyC') ? 1 : crouched ? 1.4 : 2.65);
      this.wheelForward -= Math.sign(this.wheelForward) * Math.min(Math.abs(this.wheelForward), consumed);
      this.wheelSideways -= Math.sign(this.wheelSideways) * Math.min(Math.abs(this.wheelSideways), consumed);
    }
    if (enabled && this.jumpRequested && !crouched && this.controller.computedGrounded()) this.verticalSpeed = 4.8;
    this.jumpRequested = false;
    this.verticalSpeed = Math.max(-12, this.verticalSpeed - delta * 11);
    if (this.verticalSpeed > 0) this.controller.disableSnapToGround();
    else this.controller.enableSnapToGround(0.4);
    direction.y = this.verticalSpeed * delta;
    this.controller.computeColliderMovement(this.collider, direction, undefined, undefined, candidate => candidate.handle !== this.collider.handle);
    const movement = this.controller.computedMovement();
    if (this.controller.computedGrounded() && this.verticalSpeed < 0) this.verticalSpeed = 0;
    const position = this.body.translation();
    let inside = clampToWorld(position.x + movement.x, position.z + movement.z);
    // The lake's deep water is a wall: the walker wades the shallows and slides along the edge of the deep.
    if (blocksWalker(inside.x, inside.z)) inside = !blocksWalker(inside.x, position.z) ? { x: inside.x, z: position.z } : !blocksWalker(position.x, inside.z) ? { x: position.x, z: inside.z } : { x: position.x, z: position.z };
    this.body.setNextKinematicTranslation({ x: inside.x, y: position.y + movement.y, z: inside.z });
    if (this.moving) this.walkingTime += delta;
  }

  /** Where the body hangs on a ladder at progress `s`: the ladder plane, pushed out so the walker faces the rungs. */
  private ladderBody(ladder: Ladder, s: number, out: THREE.Vector3): THREE.Vector3 {
    out.lerpVectors(ladder.foot, ladder.top, s).addScaledVector(ladder.outward, ladderStandOff);
    out.y = ladder.foot.y + (ladder.top.y - ladder.foot.y) * s + bodyLift;
    return out;
  }

  /** Walking into the foot of a ladder starts the climb up; walking out of the platform gap toward it starts the climb down. */
  private tryStartClimb(local: THREE.Vector3): boolean {
    // After leaving a ladder the walker must let go of the keys once before another climb can start.
    if (local.lengthSq() < 0.01) { this.climbBlocked = false; return false; }
    if (this.verticalSpeed > 0.5 || this.climbBlocked) return false;
    const position = this.body.translation();
    const move = local.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
    for (const ladder of this.ladders) {
      const toward = -move.dot(ladder.outward);
      const dx = position.x - ladder.foot.x, dz = position.z - ladder.foot.z;
      const along = dx * ladder.outward.x + dz * ladder.outward.z, across = Math.abs(dx * -ladder.outward.z + dz * ladder.outward.x);
      if (across < 0.55 && toward > 0.45 * move.length() && along > 0.1 && along < ladderStandOff + 0.65 && Math.abs(position.y - (ladder.foot.y + bodyLift)) < 1.1) {
        this.climb = { ladder, s: 0, phase: 'mount-up', blend: 0, lock: false, from: new THREE.Vector3(position.x, position.y, position.z) };
        return true;
      }
      const tx = position.x - ladder.landing.x, tz = position.z - ladder.landing.z;
      const out = tx * ladder.outward.x + tz * ladder.outward.z, side = Math.abs(tx * -ladder.outward.z + tz * ladder.outward.x);
      if (side < 0.5 && out > 0.1 && move.dot(ladder.outward) > 0.45 * move.length() && Math.abs(position.y - (ladder.top.y + bodyLift)) < 0.5) {
        this.climb = { ladder, s: 1, phase: 'mount-down', blend: 0, lock: true, from: new THREE.Vector3(position.x, position.y, position.z) };
        return true;
      }
    }
    return false;
  }

  private stepClimb(delta: number, enabled: boolean, forward: number): void {
    const climb = this.climb!, ladder = climb.ladder, target = new THREE.Vector3();
    this.moving = false; this.running = false; this.quiet = true; this.verticalSpeed = 0; this.jumpRequested = false;
    // Climbing, the walker faces the rungs and the tower: the view swings round to them while mounting, then the head may turn about 80° either way but never back to the open air.
    const facing = Math.atan2(ladder.outward.x, ladder.outward.z);
    const turn = Math.atan2(Math.sin(facing - this.yaw), Math.cos(facing - this.yaw));
    if (climb.phase === 'climb') this.yaw += (Math.abs(turn) > 1.4 ? turn - Math.sign(turn) * 1.4 : 0);
    else this.yaw += turn * Math.min(1, delta * 6);
    this.camera.rotation.set(this.pitch, this.yaw, 0);
    if (!enabled) return;
    if (climb.phase === 'mount-up' || climb.phase === 'mount-down') {
      climb.blend = Math.min(1, climb.blend + delta / 0.5);
      const t = climb.blend * climb.blend * (3 - 2 * climb.blend);
      if (climb.phase === 'mount-up') this.ladderBody(ladder, 0, target).y = groundHeight(target.x, target.z) + bodyLift;
      else this.ladderBody(ladder, 1, target);
      this.body.setNextKinematicTranslation({ x: climb.from.x + (target.x - climb.from.x) * t, y: climb.from.y + (target.y - climb.from.y) * t, z: climb.from.z + (target.z - climb.from.z) * t });
      if (climb.blend >= 1) { climb.phase = 'climb'; climb.blend = 0; }
      return;
    }
    let input = THREE.MathUtils.clamp(forward, -1, 1);
    // Stepping off the platform turns the walker to face the rungs: the key still held from walking toward the edge keeps them going down until it is released.
    if (climb.lock) { if (input > 0) input = -1; else climb.lock = false; }
    this.wheelForward -= Math.sign(this.wheelForward) * Math.min(Math.abs(this.wheelForward), delta * 2);
    this.wheelSideways = 0;
    const height = ladder.top.y - ladder.foot.y;
    climb.s = THREE.MathUtils.clamp(climb.s + input * climbSpeed * delta / height, 0, 1);
    this.walkingTime += Math.abs(input) * delta;
    this.ladderBody(ladder, climb.s, target);
    this.body.setNextKinematicTranslation({ x: target.x, y: target.y, z: target.z });
    if (climb.s >= 1 && input > 0) {
      // Over the edge and onto the floor: slide the body in over the platform.
      this.climb = null; this.climbBlocked = true; this.beginStepOff(ladder, target);
    } else if (climb.s <= 0 && input < 0) {
      this.climb = null; this.climbBlocked = true; this.stepOff = { from: target.clone(), to: new THREE.Vector3(target.x + ladder.outward.x * 0.45, groundHeight(target.x + ladder.outward.x * 0.45, target.z + ladder.outward.z * 0.45) + bodyLift + 0.02, target.z + ladder.outward.z * 0.45), time: 0 };
    }
  }

  private climbBlocked = false;
  private stepOff: { from: THREE.Vector3; to: THREE.Vector3; time: number } | null = null;
  private advanceStepOff(delta: number): void {
    const move = this.stepOff!; move.time = Math.min(1, move.time + delta / 0.5);
    const t = move.time * move.time * (3 - 2 * move.time);
    this.moving = false; this.quiet = true; this.verticalSpeed = 0;
    this.body.setNextKinematicTranslation({ x: move.from.x + (move.to.x - move.from.x) * t, y: move.from.y + (move.to.y - move.from.y) * t + Math.sin(t * Math.PI) * 0.12, z: move.from.z + (move.to.z - move.from.z) * t });
    if (move.time >= 1) this.stepOff = null;
  }

  private beginStepOff(ladder: Ladder, from: THREE.Vector3): void {
    this.stepOff = { from: from.clone(), to: new THREE.Vector3(ladder.landing.x, ladder.landing.y + bodyLift + 0.02, ladder.landing.z), time: 0 };
  }

  /** A small extra turn of the view (a hand's tremor); applied each frame by syncCamera, set back to zero to stop. */
  readonly sway = new THREE.Vector2();
  private swayShown = false;

  syncCamera(_delta: number): void {
    const swaying = this.sway.lengthSq() > 0;
    if (swaying || this.swayShown) { this.camera.rotation.set(this.pitch + this.sway.y, this.yaw + this.sway.x, 0); this.swayShown = swaying; }
    const position = this.body.translation();
    this.camera.position.set(position.x, position.y + 0.70 - this.crouchAmount * 0.6 + (this.moving ? Math.sin(this.walkingTime * 9) * 0.018 : 0), position.z);
    this.camera.updateMatrixWorld();
  }

  clearInput(): void {
    this.keys.clear();
    this.touch.set(0, 0);
    this.moving = false;
    this.running = false;
    this.quiet = true;
    this.crouchAmount = 0;
    this.jumpRequested = false;
    this.wheelForward = 0;
    this.wheelSideways = 0;
  }

  /** While set, the walker sits in a boat: each step calls this with the inputs and gets the body's new position. */
  rider: ((forward: number, sideways: number, delta: number, yaw: number) => { x: number; y: number; z: number; turn?: number }) | null = null;
  /** Moves the walker at once (boarding or leaving the boat). */
  teleport(x: number, y: number, z: number): void {
    this.body.setTranslation({ x, y, z }, true); this.body.setNextKinematicTranslation({ x, y, z });
    this.verticalSpeed = 0; this.syncCamera(0);
  }
  /** The view direction as a unit vector on the ground plane. */
  get viewYaw(): number { return this.yaw; }

  reset(): void {
    this.rider = null;
    this.clearInput();
    this.climb = null; this.stepOff = null; this.climbBlocked = false;
    this.verticalSpeed = 0;
    this.body.setTranslation({ x: 0, y: groundHeight(0, 26) + 0.90, z: 26 }, true);
    this.body.setNextKinematicTranslation(this.body.translation());
    this.yaw = 0;
    this.pitch = -0.48;
    this.camera.rotation.set(this.pitch, this.yaw, 0);
    this.syncCamera(0);
  }

  heading(): number {
    return ((-THREE.MathUtils.radToDeg(this.yaw) % 360) + 360) % 360;
  }
}