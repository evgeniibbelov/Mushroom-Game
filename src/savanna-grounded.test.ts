import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SavannaLife } from './savanna-life';
import type { SavannaField } from './savanna-life';

const holes = [{ x: 100, z: 100, rx: 34, rz: 24 }, { x: 0, z: 200, rx: 17, rz: 12 }];
const holeAt = (x: number, z: number) => holes.findIndex(h => ((x - h.x) / h.rx) ** 2 + ((z - h.z) / h.rz) ** 2 < 1);
const gen = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const ground = (x: number, z: number) => Math.sin(x * 0.05) * 0.8 + Math.cos(z * 0.04) * 0.5;
const field: SavannaField = {
  ground, walkable: (x, z) => holeAt(x, z) < 0 && x > -200 && x < 300 && z > -200 && z < 300, spot: r => ({ x: -100 + r() * 300, z: -100 + r() * 300 }), holeAt,
  shore: (r, i, reach) => { const h = holes[i], a = r() * 6.28; return { x: h.x + Math.sin(a) * (h.rx + reach), z: h.z + Math.cos(a) * (h.rz + reach), face: 0 }; },
  trees: [{ x: 20, z: 20, r: 0.2, height: 8, kind: 'acacia' }, { x: 60, z: -40, r: 0.2, height: 8, kind: 'acacia' }], mounds: [{ x: 50, z: 50, height: 2, radius: 0.4 }, { x: 80, z: 10, height: 1.8, radius: 0.4 }],
  waterSurface: () => 0.1, holes,
};
const stub = () => { const o = () => new THREE.Group(); return { rig: { type: 'croc' as const, jawClosed: 0, rig: { root: o(), body: o(), spine: [], jaw: o(), legs: [], length: 1, eyeHeight: 1 } }, root: new THREE.Group() }; };

describe('savanna animals keep their feet on the ground', () => {
  it('only trees, leaps, flights and mothers lift an animal off the terrain', () => {
    const life = new SavannaLife(new THREE.Group(), field, gen(5), () => stub());
    const seen = new Set<string>(), streak = new Map<object, number>();
    for (const viewer of [new THREE.Vector3(30, 0, 30), new THREE.Vector3(90, 0, 90)]) for (let t = 0; t < 500; t += 0.05) {
      life.update(0.05, viewer);
      for (const c of life.creatures) {
        if (c.group.style === 'croc' || !c.animal.mesh.visible || c.scene) continue;
        const lifted = c.elevation > 0.1 || c.elevation < -0.1;
        if (!lifted) { const off = Math.abs(c.animal.mesh.position.y - ground(c.x, c.z)); streak.set(c, off > 0.1 ? (streak.get(c) ?? 0) + 1 : 0); expect(streak.get(c), `${c.kind} ${c.state} off by ${off.toFixed(2)} scene=${JSON.stringify(c.scene)} x=${c.x} z=${c.z} e=${c.elevation}`).toBeLessThan(4); continue; }
        const allowed = (c.wantElevation === 0 && c.elevation > 0 && c.elevation < 0.6) || !!c.carrier || c.state === 'leap' || c.state === 'fly' || c.state === 'climb' || (c.kind === 'leopard' && c.tree) || !!c.scene || c.state === 'swim' || c.state === 'lurk';
        if (!allowed) seen.add(`${c.kind}:${c.state}:${c.elevation.toFixed(2)}`);
      }
    }
    expect([...seen]).toEqual([]);
  }, 180000);
});
