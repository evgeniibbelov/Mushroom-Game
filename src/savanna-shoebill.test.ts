import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SavannaLife, savannaPlans } from './savanna-life';
import type { SavannaField } from './savanna-life';

const holes = [{ x: 100, z: 100, rx: 34, rz: 24 }, { x: 0, z: 200, rx: 17, rz: 12 }];
const holeAt = (x: number, z: number) => holes.findIndex(h => ((x - h.x) / h.rx) ** 2 + ((z - h.z) / h.rz) ** 2 < 1);
const gen = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
// A steep bank: the lake bed drops quickly, which used to tilt a wader onto its side.
const ground = (x: number, z: number) => -Math.max(0, 1.3 - Math.hypot(x - 100, z - 100) / 20) + Math.sin(x * 0.3) * 0.3;
const field: SavannaField = {
  ground, walkable: (x, z) => holeAt(x, z) < 0 && x > -200 && x < 300 && z > -200 && z < 300, spot: r => ({ x: -100 + r() * 300, z: -100 + r() * 300 }), holeAt,
  shore: (r, i, reach) => { const h = holes[i], a = r() * 6.28; return { x: h.x + Math.sin(a) * (h.rx + reach), z: h.z + Math.cos(a) * (h.rz + reach), face: 0 }; },
  trees: [], mounds: [], waterSurface: () => 0.05, holes,
};
const o = () => new THREE.Group();
const bird = () => {
  const leg = () => ({ hip: o(), lower: o(), foot: o(), a: 0.3, b: 0.3, front: false, bend: -1, origin: new THREE.Vector3(0.07, 0, 0) });
  return { rig: { type: 'bird' as const, rig: { root: new THREE.Group(), body: o(), neck: o(), neckChain: [o(), o(), o()], head: o(), tail: o(), legs: [leg(), leg()], stand: 0.7, wings: [o(), o()], headRest: new THREE.Vector3() } }, root: new THREE.Group() };
};

const hooks = {
  advance: (animal: { warning?: unknown; mood: string }, distance: number) => { if (distance < 26) { animal.warning ??= { complete: false }; if (distance < 12) animal.mood = 'fleeing'; } else { animal.warning = undefined; animal.mood = 'idle'; } return false; },
  cry: () => undefined, flee: () => undefined, sound: () => undefined, discover: () => undefined, caught: () => undefined,
} as never;
describe('shoebills', () => {
  it('plan three, far apart, with no body tilt and a flight when the walker comes close', () => {
    expect(savannaPlans.filter(plan => plan.members.shoebill).length).toBe(3);
    const life = new SavannaLife(new THREE.Group(), field, gen(4), kind => (kind === 'shoebill' ? (bird() as never) : undefined));
    const birds = life.creatures.filter(c => c.kind === 'shoebill');
    expect(birds.length).toBe(3);
    const gaps = birds.flatMap((a, i) => birds.slice(i + 1).map(b => Math.hypot(a.x - b.x, a.z - b.z)));
    expect(Math.min(...gaps)).toBeGreaterThan(8);
    const flew = new Set<number>(); let maxTilt = 0;
    const walker = new THREE.Vector3(birds[0].x + 7, 0, birds[0].z);
    for (let t = 0; t < 240; t += 0.05) {
      life.update(0.05, t < 60 ? new THREE.Vector3(-150, 0, -150) : walker, hooks);
      birds.forEach((c, i) => { if (c.state === 'fly') flew.add(i); const r = c.animal.mesh.rotation; if (c.state !== 'fly') maxTilt = Math.max(maxTilt, Math.abs(r.x), Math.abs(r.z)); expect(Number.isFinite(c.x + c.z + c.elevation)).toBe(true); });
    }
    expect(maxTilt).toBeLessThan(0.15);
    expect(flew.has(0)).toBe(true);
    expect(Math.hypot(birds[0].x - walker.x, birds[0].z - walker.z)).toBeGreaterThan(10);
  }, 30000);
});
