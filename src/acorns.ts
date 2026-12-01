import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const acornCount = 100;
export type AcornState = 'ground' | 'carried' | 'buried' | 'eaten';
export interface Acorn {
  index: number;
  state: AcornState;
  position: THREE.Vector3;
  yaw: number;
  /** Squirrel (any object) that has claimed this acorn, so two squirrels never chase the same one. */
  claimedBy?: object;
  /** Time at which an eaten acorn is replaced by a fresh one under another tree. */
  respawnAt?: number;
}

/** Nut with its scaly cap, built along +y and about 4 cm long; vertex colours separate nut, cap and tip. */
export function createAcornGeometry(): THREE.BufferGeometry {
  const paint = (geometry: THREE.BufferGeometry, hex: string, shade: (y: number) => number = () => 1) => {
    const position = geometry.getAttribute('position'), base = new THREE.Color(hex), values = new Float32Array(position.count * 3);
    for (let index = 0; index < position.count; index++) { const tone = shade(position.getY(index)); values.set([base.r * tone, base.g * tone, base.b * tone], index * 3); }
    geometry.setAttribute('color', new THREE.BufferAttribute(values, 3));
    return geometry;
  };
  const nutProfile = [[0, 0], [0.004, 0.003], [0.0105, 0.012], [0.0135, 0.026], [0.0135, 0.04], [0.0115, 0.052], [0.006, 0.058], [0, 0.0595]].map(([x, y]) => new THREE.Vector2(x, y));
  const nut = paint(new THREE.LatheGeometry(nutProfile, 14), '#a06a33', y => 0.78 + 0.32 * THREE.MathUtils.smoothstep(y, 0.0, 0.035));
  nut.translate(0, -0.0595 / 2, 0);
  const capProfile = [[0.0145, 0.0], [0.0165, 0.006], [0.0155, 0.015], [0.0125, 0.021], [0.006, 0.0245], [0, 0.0255]].map(([x, y]) => new THREE.Vector2(x, y));
  const cap = paint(new THREE.LatheGeometry(capProfile, 14), '#6d4a26', y => 0.8 + 0.4 * Math.abs(Math.sin(y * 540)));
  cap.scale(1, 0.9, 1).translate(0, 0.009, 0);
  const stem = paint(new THREE.CylinderGeometry(0.0022, 0.003, 0.009, 5), '#4a3419').translate(0, 0.0345, 0);
  const merged = mergeGeometries([nut, cap, stem])!;
  merged.scale(1.35, 1.35, 1.35).translate(0, 0.0595 * 1.35 / 2, 0);
  merged.computeVertexNormals();
  return merged;
}

export function createAcornMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });
}

/** Loose heap of fallen leaves a squirrel scrapes over a buried acorn. */
function createLeafHeapGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  let seed = 7;
  const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let index = 0; index < 18; index++) {
    const leaf = new THREE.CircleGeometry(0.035 + random() * 0.03, 6).scale(1, 1.5, 1);
    leaf.rotateX(-Math.PI / 2 + (random() - 0.5) * 0.7); leaf.rotateY(random() * Math.PI * 2);
    const angle = random() * Math.PI * 2, radius = Math.sqrt(random()) * 0.12;
    leaf.translate(Math.cos(angle) * radius, 0.004 + (1 - radius / 0.12) * 0.03 + random() * 0.01, Math.sin(angle) * radius);
    const tint = new THREE.Color().setHSL(0.07 + random() * 0.04, 0.45, 0.09 + random() * 0.09), values = new Float32Array(leaf.getAttribute('position').count * 3);
    for (let vertex = 0; vertex < values.length; vertex += 3) values.set([tint.r, tint.g, tint.b], vertex);
    leaf.setAttribute('color', new THREE.BufferAttribute(values, 3));
    parts.push(leaf);
  }
  return mergeGeometries(parts)!;
}

const hidden = new THREE.Matrix4().makeScale(0, 0, 0);

/** The acorns lying about the forest floor, hidden in leaf heaps or in transit; squirrels move them between these states. */
export class AcornField {
  readonly acorns: Acorn[] = [];
  readonly mesh: THREE.InstancedMesh;
  readonly heaps: THREE.InstancedMesh;
  private readonly transform = new THREE.Object3D();
  private dirty = true;

  private readonly trees: THREE.Vector3[];
  private readonly ground: (x: number, z: number) => number;
  private readonly allowed: (x: number, z: number) => boolean;

  constructor(trees: THREE.Vector3[], ground: (x: number, z: number) => number, allowed: (x: number, z: number) => boolean, count = acornCount) {
    this.trees = trees; this.ground = ground; this.allowed = allowed;
    this.mesh = new THREE.InstancedMesh(createAcornGeometry(), createAcornMaterial(), count);
    this.mesh.castShadow = true; this.mesh.frustumCulled = false; this.mesh.name = 'acorns';
    this.heaps = new THREE.InstancedMesh(createLeafHeapGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }), count);
    this.heaps.receiveShadow = true; this.heaps.frustumCulled = false; this.heaps.name = 'acorn-leaf-heaps';
    for (let index = 0; index < count; index++) {
      this.acorns.push({ index, state: 'ground', position: new THREE.Vector3(), yaw: 0 });
      this.mesh.setColorAt(index, new THREE.Color().setHSL(0.09, 0.2 + (index * 0.37 % 1) * 0.3, 0.8 + (index * 0.61 % 1) * 0.3));
      this.heaps.setColorAt(index, new THREE.Color().setScalar(0.8 + (index * 0.43 % 1) * 0.4));
    }
  }

  /** Scatters every acorn beneath a random tree, as if shed from its crown. */
  scatter(random: () => number): void {
    for (const acorn of this.acorns) this.drop(acorn, random);
  }

  /** Puts `acorn` on the ground under a random tree. */
  drop(acorn: Acorn, random: () => number): void {
    for (let attempt = 0; attempt < 40; attempt++) {
      const tree = this.trees[Math.floor(random() * this.trees.length)];
      const angle = random() * Math.PI * 2, distance = 1.3 + random() * 3;
      const x = tree.x + Math.cos(angle) * distance, z = tree.z + Math.sin(angle) * distance;
      if (!this.allowed(x, z)) continue;
      this.place(acorn, x, z, random);
      return;
    }
    const tree = this.trees[0]; this.place(acorn, tree.x + 1.2, tree.z, random);
  }

  private place(acorn: Acorn, x: number, z: number, random: () => number): void {
    acorn.position.set(x, this.ground(x, z), z);
    acorn.state = 'ground'; acorn.claimedBy = undefined; acorn.respawnAt = undefined; acorn.yaw = random() * Math.PI * 2;
    this.dirty = true;
  }

  /** Closest unclaimed acorn within `range` in one of the given states. */
  nearest(from: THREE.Vector3, range: number, state: AcornState): Acorn | undefined {
    let best: Acorn | undefined, bestDistance = range * range;
    for (const acorn of this.acorns) {
      if (acorn.state !== state || acorn.claimedBy) continue;
      const dx = acorn.position.x - from.x, dz = acorn.position.z - from.z, distance = dx * dx + dz * dz;
      if (distance < bestDistance) { best = acorn; bestDistance = distance; }
    }
    return best;
  }

  claim(acorn: Acorn, by: object): boolean {
    if (acorn.claimedBy && acorn.claimedBy !== by) return false;
    acorn.claimedBy = by; return true;
  }

  release(acorn: Acorn): void { acorn.claimedBy = undefined; }

  pickUp(acorn: Acorn): void { acorn.state = 'carried'; this.dirty = true; }

  /** Puts a carried acorn back on the ground where the squirrel stands. */
  putDown(acorn: Acorn, at: THREE.Vector3, random: () => number): void {
    acorn.position.set(at.x, this.ground(at.x, at.z), at.z); acorn.state = 'ground'; acorn.claimedBy = undefined; acorn.yaw = random() * Math.PI * 2; this.dirty = true;
  }

  bury(acorn: Acorn, at: THREE.Vector3): void {
    acorn.position.set(at.x, this.ground(at.x, at.z), at.z); acorn.state = 'buried'; acorn.claimedBy = undefined; this.dirty = true;
  }

  eat(acorn: Acorn, now: number, delay: number): void {
    acorn.state = 'eaten'; acorn.claimedBy = undefined; acorn.respawnAt = now + delay; this.dirty = true;
  }

  /** Replaces eaten acorns with fresh ones and refreshes the instance matrices after any change. */
  update(now: number, random: () => number): void {
    for (const acorn of this.acorns) if (acorn.state === 'eaten' && acorn.respawnAt !== undefined && now >= acorn.respawnAt) this.drop(acorn, random);
    if (!this.dirty) return;
    this.dirty = false;
    const object = this.transform;
    for (const acorn of this.acorns) {
      if (acorn.state === 'ground') {
        object.position.copy(acorn.position); object.position.y += 0.004;
        object.rotation.set(0, acorn.yaw, 0); object.rotateZ(Math.PI / 2 + Math.sin(acorn.index * 12.9) * 0.25);
        object.rotateX(0); object.position.y += 0.014; object.scale.setScalar(1); object.updateMatrix();
        this.mesh.setMatrixAt(acorn.index, object.matrix);
      } else this.mesh.setMatrixAt(acorn.index, hidden);
      if (acorn.state === 'buried') {
        object.position.copy(acorn.position); object.rotation.set(0, acorn.index * 2.4, 0); object.scale.set(1, 1, 1); object.updateMatrix();
        this.heaps.setMatrixAt(acorn.index, object.matrix);
      } else this.heaps.setMatrixAt(acorn.index, hidden);
    }
    this.mesh.instanceMatrix.needsUpdate = true; this.heaps.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    if (this.heaps.instanceColor) this.heaps.instanceColor.needsUpdate = true;
  }

  count(state: AcornState): number { return this.acorns.filter(acorn => acorn.state === state).length; }
}
