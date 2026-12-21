import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SavannaLife } from './savanna-life';
import type { SavannaField } from './savanna-life';

const holes = [{ x: 100, z: 100, rx: 34, rz: 24 }, { x: 0, z: 200, rx: 17, rz: 12 }];
const holeAt = (x: number, z: number) => holes.findIndex(h => ((x - h.x) / h.rx) ** 2 + ((z - h.z) / h.rz) ** 2 < 1);
const gen = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
// A shallow bed: the ground lies ABOVE the waterline minus the old 0.28 m float, so the old code left a swimming crocodile standing on the bed.
const waterline = 0.1;
const field: SavannaField = {
  ground: () => 0.05, walkable: (x, z) => holeAt(x, z) < 0 && x > -200 && x < 300 && z > -200 && z < 300, spot: r => ({ x: -100 + r() * 300, z: -100 + r() * 300 }), holeAt,
  shore: (r, i, reach) => { const h = holes[i], a = r() * 6.28; return { x: h.x + Math.sin(a) * (h.rx + reach), z: h.z + Math.cos(a) * (h.rz + reach), face: 0 }; },
  trees: [], mounds: [], waterSurface: () => waterline, holes,
};
const stub = () => { const o = () => new THREE.Group(); return { rig: { type: 'croc' as const, jawClosed: 0, rig: { root: o(), body: o(), spine: [o()], jaw: o(), legs: [o(), o(), o(), o()], length: 4, eyeHeight: 0.4 } }, root: new THREE.Group() }; };

describe('crocodiles in the water', () => {
  it('ride with the back at the waterline, not on the bed, and sit on the ground on the bank', () => {
    const life = new SavannaLife(new THREE.Group(), field, gen(9), kind => (kind.startsWith('crocodile') ? stub() : undefined)), viewer = new THREE.Vector3(-150, 0, -150);
    let wet = 0, dry = 0;
    for (let t = 0; t < 400; t += 0.05) {
      life.update(0.05, new THREE.Vector3(100, 0, 100).add(viewer.clone().multiplyScalar(-0.3)));
      for (const c of life.creatures) {
        const y = c.animal.mesh.position.y;
        if (c.sink > 0.98 && holeAt(c.x, c.z) >= 0) { wet++; expect(y).toBeLessThan(waterline - 0.15); expect(y).toBeGreaterThan(waterline - 0.6); }
        if (c.sink < 0.02 && holeAt(c.x, c.z) < 0) { dry++; expect(y).toBeCloseTo(0.05, 1); }
      }
    }
    expect(wet).toBeGreaterThan(0); expect(dry).toBeGreaterThan(0);
  }, 30000);
});
