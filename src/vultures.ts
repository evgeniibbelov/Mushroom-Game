import * as THREE from 'three';
import { createEagle, poseEagle, restPose } from './eagle-model';
import type { EagleRig } from './eagle-model';
import { savanna } from './savanna';

/** One griffon vulture circling in a thermal: a kettle of them turns slowly above the savanna on stiff, fingered wings. */
interface Soarer { rig: EagleRig; centre: THREE.Vector2; radius: number; altitude: number; direction: 1 | -1; angle: number; rate: number; phase: number; pose: ReturnType<typeof restPose> }

/** How many vultures circle, and the distance from the viewer beyond which they are hidden. */
export const vultureCount = 7, vultureRange = 330;

/** Griffon vultures soaring on thermals over the savanna (the eagle's open-wing model, recoloured and enlarged). */
export class VultureSoar {
  readonly soarers: Soarer[] = [];
  private elapsed = 0;
  private readonly group = new THREE.Group();
  private readonly ground: (x: number, z: number) => number;

  constructor(parent: THREE.Object3D, ground: (x: number, z: number) => number, random: () => number) {
    this.ground = ground;
    this.group.name = 'Soaring vultures'; parent.add(this.group);
    // Two thermals; the kettle at each one turns the same way, as real birds do.
    const thermals = [new THREE.Vector2(savanna.x0 + 105, savanna.z0 + 90), new THREE.Vector2(savanna.x0 + 215, savanna.z0 + 200)];
    for (let index = 0; index < vultureCount; index++) {
      const rig = createEagle(); recolour(rig.group); rig.group.scale.setScalar(1.35);
      const thermal = index % thermals.length;
      this.soarers.push({
        rig, centre: thermals[thermal], radius: 22 + random() * 26, altitude: 48 + random() * 28, direction: thermal ? -1 : 1, angle: random() * Math.PI * 2,
        rate: 0.07 + random() * 0.03, phase: random() * 6, pose: restPose(),
      });
      this.group.add(rig.group);
    }
  }

  update(delta: number, viewer: THREE.Vector3): void {
    this.elapsed += delta;
    const near = Math.hypot(viewer.x - (savanna.x0 + savanna.x1) / 2, viewer.z - (savanna.z0 + savanna.z1) / 2) < vultureRange + 150;
    this.group.visible = near;
    if (!near) return;
    for (const bird of this.soarers) {
      bird.angle += delta * bird.rate * bird.direction;
      const wobble = Math.sin(this.elapsed * 0.11 + bird.phase) * 4;
      const x = bird.centre.x + Math.cos(bird.angle) * (bird.radius + wobble), z = bird.centre.y + Math.sin(bird.angle) * (bird.radius + wobble);
      const y = this.ground(x, z) + bird.altitude + Math.sin(this.elapsed * 0.07 + bird.phase) * 3;
      const group = bird.rig.group;
      group.visible = Math.hypot(viewer.x - x, viewer.z - z) < vultureRange;
      group.position.set(x, y, z);
      // Heading along the circle (tangent), banked into the turn.
      group.rotation.set(0.04, Math.atan2(-Math.sin(bird.angle) * bird.direction, Math.cos(bird.angle) * bird.direction), -0.3 * bird.direction, 'YXZ');
      const pose = bird.pose;
      pose.spread = 1; pose.splay = 1.35 + Math.sin(this.elapsed * 0.4 + bird.phase) * 0.1; pose.tailFan = 0.35; pose.leg = 1; pose.grip = 0.7; pose.effort = 0; pose.flap = 0;
      pose.headPitch = 0.5 + Math.sin(this.elapsed * 0.3 + bird.phase) * 0.15; pose.headYaw = Math.sin(this.elapsed * 0.5 + bird.phase * 3) * 0.5; pose.time = this.elapsed;
      poseEagle(bird.rig, pose);
    }
  }
}

/** Gives one rig its own darker, buff-and-brown copies of the shared feather materials so the eagles are left alone. */
function recolour(root: THREE.Object3D): void {
  const copies = new Map<THREE.Material, THREE.Material>();
  root.traverse(object => {
    const mesh = object as THREE.Mesh; if (!mesh.isMesh) return;
    const swap = (material: THREE.Material) => {
      let copy = copies.get(material);
      if (!copy) {
        copy = material.clone(); const coloured = copy as THREE.MeshStandardMaterial;
        if (coloured.color) coloured.color.multiply(new THREE.Color('#b59470')).multiplyScalar(0.95);
        copies.set(material, copy);
      }
      return copy;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
  });
}
