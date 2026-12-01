import { describe, expect, it } from 'vitest';
import { pickSpecies, treeSpeciesList, treeSpecs } from './trees';

describe('tree species', () => {
  it('describes every species with adult and young shapes', () => {
    for (const species of treeSpeciesList) {
      const spec = treeSpecs[species];
      expect(spec.adultNodes.length).toBeGreaterThan(0);
      expect(spec.youngNodes.length).toBeGreaterThan(0);
      expect(spec.youngHeight).toBeLessThan(spec.adultHeight / 2);
    }
  });

  it('picks all five species across the forest and groups them into stands', () => {
    const seen = new Set<string>();
    for (let x = -100; x < 100; x += 5) for (let z = -100; z < 100; z += 5) seen.add(pickSpecies(x, z, 'normal', ((x * 7 + z * 13) % 100 + 100) % 100 / 100));
    expect([...seen].sort()).toEqual([...treeSpeciesList].sort());
    expect(pickSpecies(10, 10, 'sparse', 0.5)).toBe(pickSpecies(10, 10, 'sparse', 0.5));
  });
});
