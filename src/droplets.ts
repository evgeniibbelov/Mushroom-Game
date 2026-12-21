import * as THREE from 'three';

/** Flying drops of water: thrown up where an animal drinks or blows into the water, they fly in an arc and vanish when they fall back to the surface. */
export class Droplets {
  private readonly mesh: THREE.InstancedMesh;
  private readonly position: THREE.Vector3[];
  private readonly velocity: THREE.Vector3[];
  private readonly floor: number[];
  private readonly size: number[];
  private readonly life: number[];
  private cursor = 0;
  private readonly matrix = new THREE.Matrix4();

  private readonly capacity: number;
  constructor(scene: THREE.Object3D, capacity = 160) {
    this.capacity = capacity;
    this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: '#e4f3f2', transparent: true, opacity: 0.8, depthWrite: false }), capacity);
    this.mesh.frustumCulled = false; this.mesh.name = 'Water drops'; this.mesh.count = capacity;
    this.position = Array.from({ length: capacity }, () => new THREE.Vector3()); this.velocity = Array.from({ length: capacity }, () => new THREE.Vector3());
    this.floor = new Array(capacity).fill(0); this.size = new Array(capacity).fill(0); this.life = new Array(capacity).fill(0);
    for (let index = 0; index < capacity; index++) this.hide(index);
    scene.add(this.mesh);
  }

  private hide(index: number): void { this.matrix.makeScale(0, 0, 0); this.mesh.setMatrixAt(index, this.matrix); this.mesh.instanceMatrix.needsUpdate = true; }

  /** Throws `count` drops from a point just above the water at `surface`: `force` sets how fast and high, `spread` how wide, `heading` leans the spray forward. */
  emit(x: number, y: number, z: number, surface: number, count: number, force: number, spread = 1, heading?: number): void {
    for (let n = 0; n < count; n++) {
      const index = this.cursor; this.cursor = (this.cursor + 1) % this.capacity;
      const angle = heading === undefined ? Math.random() * Math.PI * 2 : heading + (Math.random() - 0.5) * 2.2, sideways = (0.25 + Math.random() * 0.75) * force * spread;
      this.position[index].set(x + (Math.random() - 0.5) * 0.05, y, z + (Math.random() - 0.5) * 0.05);
      this.velocity[index].set(Math.sin(angle) * sideways * 0.6, force * (0.8 + Math.random() * 0.9), Math.cos(angle) * sideways * 0.6);
      this.floor[index] = surface; this.size[index] = 0.008 + Math.random() * 0.012; this.life[index] = 2;
    }
  }

  update(delta: number): void {
    let changed = false;
    for (let index = 0; index < this.capacity; index++) {
      if (this.life[index] <= 0) continue;
      const at = this.position[index], speed = this.velocity[index]; speed.y -= 9.8 * delta; at.addScaledVector(speed, delta); this.life[index] -= delta;
      if (at.y < this.floor[index] || this.life[index] <= 0) { this.life[index] = 0; this.hide(index); continue; }
      this.matrix.makeScale(this.size[index], this.size[index] * 1.3, this.size[index]).setPosition(at); this.mesh.setMatrixAt(index, this.matrix); changed = true;
    }
    if (changed) this.mesh.instanceMatrix.needsUpdate = true;
  }
}
