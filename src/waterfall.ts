import * as THREE from 'three';
import type { BrookFall, BrookSample } from './mountain';

/**
 * Spray over each cascade: droplets thrown up where the water lands, and a soft mist drifting off the plunge pool.
 * Every fall has its own amount (`spray`, `power`) so a big fall throws a curtain of spray and a small one only a few drops.
 */
interface Drop { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; floor: number }
interface Emitter { fall: BrookFall; samples: BrookSample[]; drops: Drop[]; mist: Drop[]; half: number }

function roundTexture(): THREE.Texture | undefined {
  if (typeof document === 'undefined') return undefined;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 64;
  const context = canvas.getContext('2d'); if (!context) return undefined;
  const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255,255,255,1)'); gradient.addColorStop(0.5, 'rgba(255,255,255,0.55)'); gradient.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = gradient; context.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export class WaterSpray {
  readonly group = new THREE.Group();
  private readonly emitters: Emitter[] = [];
  private readonly dropPoints: THREE.Points;
  private readonly mistPoints: THREE.Points;
  private readonly random: () => number;

  constructor(parent: THREE.Object3D, falls: { fall: BrookFall; samples: BrookSample[] }[], random: () => number) {
    this.random = random;
    this.group.name = 'Waterfall spray'; parent.add(this.group);
    let dropCount = 0, mistCount = 0;
    for (const { fall, samples } of falls) {
      const drops = Math.round(14 + 150 * fall.spray ** 1.3), mist = Math.round(4 + 34 * fall.spray * fall.power);
      const dead = (): Drop => ({ x: 0, y: -1000, z: 0, vx: 0, vy: 0, vz: 0, life: -random() * 1.5, floor: 0 });
      this.emitters.push({ fall, samples, drops: Array.from({ length: drops }, dead), mist: Array.from({ length: mist }, dead), half: 0.3 + 0.55 * fall.power });
      dropCount += drops; mistCount += mist;
    }
    const map = roundTexture();
    const make = (count: number, size: number, opacity: number): THREE.Points => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3).fill(-1000), 3));
      geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
      const points = new THREE.Points(geometry, new THREE.PointsMaterial({ map, size, vertexColors: true, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
      points.frustumCulled = false; this.group.add(points);
      return points;
    };
    this.dropPoints = make(dropCount, 0.085, 0.95);
    this.mistPoints = make(mistCount, 0.9, 0.2);
  }

  private spawn(emitter: Emitter, drop: Drop, mist: boolean): void {
    const { fall, samples } = emitter, random = this.random;
    // Drops start along the cascade, mostly toward the foot where the water lands; mist rises from the plunge pool.
    const t = mist ? 1 : 1 - random() ** 1.8, index = Math.round(fall.from + (fall.to - fall.from) * t), sample = samples[Math.min(samples.length - 1, index)];
    const before = samples[Math.max(0, index - 1)], after = samples[Math.min(samples.length - 1, index + 1)];
    const tx = after.x - before.x, tz = after.z - before.z, length = Math.hypot(tx, tz) || 1, nx = -tz / length, nz = tx / length;
    const lateral = (random() * 2 - 1) * emitter.half, angle = random() * Math.PI * 2;
    drop.x = sample.x + nx * lateral; drop.z = sample.z + nz * lateral; drop.y = sample.surface + 0.05;
    drop.floor = fall.bottom - 0.05;
    if (mist) {
      drop.vx = Math.cos(angle) * 0.25; drop.vz = Math.sin(angle) * 0.25; drop.vy = 0.35 + random() * 0.45; drop.life = 1.6 + random() * 2.2;
    } else {
      const punch = (0.9 + random() * (1.4 + (fall.top - fall.bottom) * 0.5)) * (0.55 + fall.spray * 0.7), outward = (0.2 + random() * 0.9) * (0.5 + fall.spray);
      drop.vx = Math.cos(angle) * outward + tx / length * 0.3; drop.vz = Math.sin(angle) * outward + tz / length * 0.3; drop.vy = punch; drop.life = 0.5 + random() * 0.9;
    }
  }

  update(delta: number, viewer: THREE.Vector3): void {
    delta = Math.min(delta, 0.05);
    let any = false;
    for (const emitter of this.emitters) {
      const gap = Math.hypot(emitter.fall.x - viewer.x, emitter.fall.z - viewer.z);
      if (gap > 80) continue;
      any = true;
      for (const drop of emitter.drops) this.step(emitter, drop, delta, false);
      for (const drop of emitter.mist) this.step(emitter, drop, delta, true);
    }
    if (any) this.write();
  }

  private step(emitter: Emitter, drop: Drop, delta: number, mist: boolean): void {
    if (drop.life <= 0) {
      // Between lives a drop waits a short, random time, which keeps the spray irregular.
      if (this.random() < delta * (mist ? 1.2 : 5)) this.spawn(emitter, drop, mist); else drop.y = -1000;
      return;
    }
    drop.life -= delta;
    if (!mist) { drop.vy -= 9.8 * delta; if (drop.vy < 0 && drop.y < drop.floor + 0.1) { drop.life = 0; drop.y = -1000; return; } }
    else { drop.vx *= 1 - delta * 0.4; drop.vz *= 1 - delta * 0.4; }
    drop.x += drop.vx * delta; drop.y += drop.vy * delta; drop.z += drop.vz * delta;
    if (drop.life <= 0) drop.y = -1000;
  }

  private write(): void {
    for (const [points, key] of [[this.dropPoints, 'drops'], [this.mistPoints, 'mist']] as const) {
      const position = points.geometry.getAttribute('position') as THREE.BufferAttribute, color = points.geometry.getAttribute('color') as THREE.BufferAttribute;
      let slot = 0;
      for (const emitter of this.emitters) for (const drop of emitter[key]) {
        position.setXYZ(slot, drop.x, drop.y, drop.z);
        // Fade out with the last of the life (additive blending, so darker means fainter).
        const fade = drop.y < -900 ? 0 : key === 'mist' ? Math.min(1, drop.life * 0.7) : Math.min(1, drop.life * 3);
        color.setXYZ(slot, fade, fade, fade); slot++;
      }
      position.needsUpdate = true; color.needsUpdate = true;
    }
  }
}
