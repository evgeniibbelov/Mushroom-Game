import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { groundHeight, worldLimit } from './world';

export class PlayerController {
  readonly camera = new THREE.PerspectiveCamera(66, innerWidth / innerHeight, 0.025, 160);
  readonly keys = new Set<string>();
  readonly touch = new THREE.Vector2();
  readonly body: RAPIER.RigidBody;
  private readonly collider: RAPIER.Collider;
  private readonly controller: RAPIER.KinematicCharacterController;
  private readonly physics: RAPIER.World;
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
      if (event.code === 'Space' && !event.repeat && !(event.target instanceof HTMLInputElement || event.target instanceof HTMLButtonElement || event.target instanceof HTMLSelectElement)) { this.requestJump(); event.preventDefault(); }
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'KeyC'].includes(event.code) && !(event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement)) {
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
    this.wheelForward = THREE.MathUtils.clamp(this.wheelForward - deltaY * units * 0.0045, -2.5, 2.5);
    this.wheelSideways = THREE.MathUtils.clamp(this.wheelSideways + deltaX * units * 0.0045, -2.5, 2.5);
  }

  step(delta: number, enabled: boolean): void {
    const forward = Number(this.keys.has('KeyW') || this.keys.has('ArrowUp')) - Number(this.keys.has('KeyS') || this.keys.has('ArrowDown')) + this.touch.y + (Math.abs(this.wheelForward) > 0.001 ? Math.sign(this.wheelForward) : 0);
    const sideways = Number(this.keys.has('KeyD') || this.keys.has('ArrowRight')) - Number(this.keys.has('KeyA') || this.keys.has('ArrowLeft')) + this.touch.x + (Math.abs(this.wheelSideways) > 0.001 ? Math.sign(this.wheelSideways) : 0);
    const direction = new THREE.Vector3(sideways, 0, -forward);
    this.moving = enabled && direction.lengthSq() > 0.01;
    this.quiet = this.keys.has('KeyC') || !this.moving;
    this.running = this.moving && !this.keys.has('KeyC') && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'));
    if (direction.lengthSq() > 1) direction.normalize();
    direction.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
    direction.multiplyScalar(enabled ? delta * (this.running ? 5.5 : this.keys.has('KeyC') ? 1.0 : 2.65) : 0);
    if (enabled) {
      const consumed = delta * (this.running ? 5.5 : this.keys.has('KeyC') ? 1 : 2.65);
      this.wheelForward -= Math.sign(this.wheelForward) * Math.min(Math.abs(this.wheelForward), consumed);
      this.wheelSideways -= Math.sign(this.wheelSideways) * Math.min(Math.abs(this.wheelSideways), consumed);
    }
    if (enabled && this.jumpRequested && this.controller.computedGrounded()) this.verticalSpeed = 4.8;
    this.jumpRequested = false;
    this.verticalSpeed = Math.max(-12, this.verticalSpeed - delta * 11);
    if (this.verticalSpeed > 0) this.controller.disableSnapToGround();
    else this.controller.enableSnapToGround(0.4);
    direction.y = this.verticalSpeed * delta;
    this.controller.computeColliderMovement(this.collider, direction, undefined, undefined, candidate => candidate.handle !== this.collider.handle);
    const movement = this.controller.computedMovement();
    if (this.controller.computedGrounded() && this.verticalSpeed < 0) this.verticalSpeed = 0;
    const position = this.body.translation();
    this.body.setNextKinematicTranslation({
      x: THREE.MathUtils.clamp(position.x + movement.x, -worldLimit, worldLimit),
      y: position.y + movement.y,
      z: THREE.MathUtils.clamp(position.z + movement.z, -worldLimit, worldLimit),
    });
    if (this.moving) this.walkingTime += delta;
  }

  syncCamera(_delta: number): void {
    const position = this.body.translation();
    this.camera.position.set(position.x, position.y + 0.70 + (this.moving ? Math.sin(this.walkingTime * 9) * 0.018 : 0), position.z);
    this.camera.updateMatrixWorld();
  }

  clearInput(): void {
    this.keys.clear();
    this.touch.set(0, 0);
    this.moving = false;
    this.running = false;
    this.quiet = true;
    this.jumpRequested = false;
    this.wheelForward = 0;
    this.wheelSideways = 0;
  }

  reset(): void {
    this.clearInput();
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