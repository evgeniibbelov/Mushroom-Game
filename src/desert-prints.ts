import * as THREE from 'three';

/**
 * Tracks in the sand. Every walking, running or bounding animal leaves prints that stay sharp for a while, then crumble: the rims slump so the print
 * widens and softens, and its shadow fills with sand until it is gone. One instanced mesh of soft-edged ovals holds them all in a ring buffer.
 */
export interface PrintSpec { stride: number; size: number; spread: number; life: number; /** Long and narrow (a hoof or a drag) rather than round. */ length: number }

export const printSpecs: Record<string, PrintSpec> = {
  camel: { stride: 1.25, size: 0.14, spread: 0.24, life: 260, length: 1.25 },
  monitor: { stride: 0.34, size: 0.035, spread: 0.1, life: 150, length: 1.6 },
  agama: { stride: 0.12, size: 0.011, spread: 0.035, life: 110, length: 1.4 },
  suslik: { stride: 0.3, size: 0.022, spread: 0.06, life: 140, length: 1.3 },
  scorpion: { stride: 0.06, size: 0.005, spread: 0.02, life: 90, length: 1 },
  tarantula: { stride: 0.09, size: 0.009, spread: 0.03, life: 100, length: 1 },
  snake: { stride: 0.16, size: 0.011, spread: 0.03, life: 120, length: 5 },
  beetle: { stride: 0.035, size: 0.0045, spread: 0.012, life: 80, length: 1 },
};

const sandColour = new THREE.Color('#cdb68a'), freshColour = new THREE.Color('#8a7248');

export class SandPrints {
  readonly mesh: THREE.InstancedMesh;
  private readonly capacity: number;
  private readonly born: Float32Array; private readonly life: Float32Array; private readonly base: Float32Array;
  private readonly spots: THREE.Matrix4[];
  private readonly sizes: Float32Array;
  private next = 0; private clock = 0; private refresh = 0;
  private readonly matrix = new THREE.Matrix4(); private readonly colour = new THREE.Color();

  private readonly ground: (x: number, z: number) => number;
  constructor(parent: THREE.Object3D, ground: (x: number, z: number) => number, capacity = 2400) {
    this.capacity = capacity; this.ground = ground;
    const geometry = new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2);
    const alpha = typeof document === 'undefined' ? null : (() => { const canvas = document.createElement('canvas'); canvas.width = canvas.height = 64; const context = canvas.getContext('2d')!; const gradient = context.createRadialGradient(32, 32, 4, 32, 32, 31); gradient.addColorStop(0, '#fff'); gradient.addColorStop(0.62, '#ddd'); gradient.addColorStop(1, '#000'); context.fillStyle = gradient; context.fillRect(0, 0, 64, 64); const texture = new THREE.CanvasTexture(canvas); return texture; })();
    const material = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, alphaMap: alpha, transparent: !!alpha, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity); this.mesh.name = 'sand-prints'; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.count = 0;
    this.mesh.setColorAt(0, sandColour); parent.add(this.mesh);
    this.born = new Float32Array(capacity).fill(-1e9); this.life = new Float32Array(capacity); this.base = new Float32Array(capacity * 4); this.sizes = new Float32Array(capacity);
    this.spots = Array.from({ length: capacity }, () => new THREE.Matrix4());
  }

  clear(): void { this.born.fill(-1e9); this.mesh.count = 0; this.next = 0; }

  /** One print at (x, z), long axis along `heading`; `hard` (a run) digs it deeper and throws it wider. */
  add(x: number, z: number, heading: number, spec: PrintSpec, hard = 1): void {
    const slot = this.next; this.next = (this.next + 1) % this.capacity; this.mesh.count = Math.max(this.mesh.count, slot + 1);
    const y = this.ground(x, z), gx = this.ground(x + 0.2, z) - this.ground(x - 0.2, z), gz = this.ground(x, z + 0.2) - this.ground(x, z - 0.2);
    const normal = new THREE.Vector3(-gx / 0.4, 1, -gz / 0.4).normalize(), tilt = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal), yaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), heading);
    const size = spec.size * (0.9 + hard * 0.2);
    this.matrix.compose(new THREE.Vector3(x, y + 0.006, z), tilt.multiply(yaw), new THREE.Vector3(size, 1, size * spec.length));
    this.spots[slot].copy(this.matrix); this.mesh.setMatrixAt(slot, this.matrix);
    this.born[slot] = this.clock; this.life[slot] = spec.life * (0.8 + 0.4 * Math.min(1.5, hard)); this.sizes[slot] = size;
    this.mesh.setColorAt(slot, this.colour.copy(freshColour).lerp(sandColour, 0.1 - Math.min(0.1, hard * 0.06))); this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  /** Ages the prints: a few times a second they fade toward the sand's colour and widen as their rims slump. */
  update(delta: number): void {
    this.clock += delta; this.refresh -= delta; if (this.refresh > 0) return; this.refresh = 0.4;
    const scale = new THREE.Vector3(), position = new THREE.Vector3(), rotation = new THREE.Quaternion();
    for (let slot = 0; slot < this.mesh.count; slot++) {
      const age = (this.clock - this.born[slot]) / this.life[slot];
      if (age >= 1 || this.born[slot] < -1e8) { if (this.born[slot] > -1e8) { this.matrix.makeScale(0, 0, 0); this.mesh.setMatrixAt(slot, this.matrix); this.born[slot] = -1e9; } continue; }
      const fade = Math.max(0, age) ** 1.3;
      this.spots[slot].decompose(position, rotation, scale); const widen = 1 + 0.5 * fade;
      this.matrix.compose(position, rotation, scale.clone().multiply(new THREE.Vector3(widen, 1, widen)));
      this.mesh.setMatrixAt(slot, this.matrix);
      this.mesh.setColorAt(slot, this.colour.copy(freshColour).lerp(sandColour, 0.1 + 0.9 * fade));
    }
    this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
