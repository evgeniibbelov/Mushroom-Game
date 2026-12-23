import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { InsectLife } from './insects';
import type { InsectField } from './insects';
import { insectPopulation, insectSpecs } from './insects-types';

function lcg(seed: number) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
/** A river along x = 0 (water for |x| < 2), meadow for x > 10, wood for x < -10. */
const field: InsectField = {
  ground: (x, z) => Math.sin(x * 0.1) * 0.3 + Math.cos(z * 0.1) * 0.2, water: x => Math.abs(x) < 2 ? 0.1 : undefined,
  spot(habitat, random, near, radius) {
    for (let attempt = 0; attempt < 30; attempt++) {
      const x = near ? near.x + (random() - 0.5) * 2 * (radius ?? 10) : (random() - 0.5) * 100, z = near ? near.z + (random() - 0.5) * 2 * (radius ?? 10) : (random() - 0.5) * 100;
      const ok = habitat === 'water' ? Math.abs(x) > 2 && Math.abs(x) < 6 : habitat === 'meadow' || habitat === 'steppe' ? x > 10 : x < -10;
      if (ok) return { x, z };
    }
    return null;
  },
};

describe('insects', () => {
  it('populate their habitats and keep moving', () => {
    const life = new InsectLife(new THREE.Group(), field, lcg(3));
    expect(life.creatures.length).toBe(insectPopulation);
    const states = new Map<string, Set<string>>(), start = life.creatures.map(c => [c.x, c.z]);
    const viewer = new THREE.Vector3(30, 1.6, 0);
    for (let step = 0; step < 20 * 60 * 3; step++) {
      life.update(0.05, new THREE.Vector3(viewer.x, 1.6, viewer.z));
      if (step % 5 === 0) for (const c of life.creatures) { const set = states.get(c.spec.group) ?? states.set(c.spec.group, new Set()).get(c.spec.group)!; set.add(c.state); }
    }
    for (const c of life.creatures) { expect(Number.isFinite(c.x + c.y + c.z), c.spec.kind).toBe(true); }
    // Everything of each flying group has both rested and flown; walkers have walked.
    for (const group of ['butterfly', 'dragonfly', 'damselfly', 'bee']) { const set = states.get(group)!; expect(set.has('rest') && set.has('fly'), group).toBe(true); }
    expect(states.get('dragonfly')!.has('hover')).toBe(true);
    expect(states.get('beetle')!.has('walk')).toBe(true); expect(states.get('grasshopper')!.has('jump')).toBe(true); expect(states.get('bug')!.has('walk')).toBe(true);
    // Dragonflies stay by the water, butterflies in the meadow.
    for (const c of life.creatures) {
      if (c.spec.group === 'dragonfly' || c.spec.group === 'damselfly') expect(Math.abs(c.x), c.spec.kind).toBeLessThan(40);
      if (c.spec.habitat === 'meadow' || c.spec.habitat === 'steppe') expect(c.x, c.spec.kind).toBeGreaterThan(-5);
    }
    const moved = life.creatures.filter((c, i) => Math.hypot(c.x - start[i][0], c.z - start[i][1]) > 0.5).length;
    expect(moved).toBeGreaterThan(life.creatures.length * 0.7);
    expect(insectSpecs.length).toBeGreaterThanOrEqual(20);
  });

  it('leave their perch standing when they take off', () => {
    const life = new InsectLife(new THREE.Group(), field, lcg(5));
    const dragonfly = life.creatures.find(c => c.spec.group === 'dragonfly')!, viewer = new THREE.Vector3(dragonfly.x, 1.6, dragonfly.z);
    const stands = dragonfly.perches.map(p => [p.x, p.z, p.height]);
    life.update(0.05, viewer);
    const first = dragonfly.perch!; expect(first).toBeDefined(); expect(first.prop.visible).toBe(true);
    let left = false;
    for (let step = 0; step < 20 * 60 && !left; step++) { life.update(0.05, viewer); left = dragonfly.state === 'fly' || dragonfly.state === 'hover'; }
    expect(left).toBe(true);
    // Airborne now, yet every one of its stems still stands where it stood, the one it left among them.
    expect(dragonfly.perch).toBeUndefined();
    for (const [index, perch] of dragonfly.perches.entries()) { expect(perch.prop.visible).toBe(true); expect([perch.x, perch.z, perch.height]).toEqual(stands[index]); }
    expect(first.prop.visible).toBe(true);
  });
});
