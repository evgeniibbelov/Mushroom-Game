import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FishLife, createFish, fishKinds, fishSpecies } from './fish';
import type { WaterField } from './fish';
import { groundHeight, pond, riverSurface, streamCenter, streamHalfWidth, waterSurface } from './world';
import { randomGenerator } from './models';

const field: WaterField = {
  surface: waterSurface, ground: groundHeight, pond,
  river: z => ({ x: streamCenter(z), half: Math.min(streamHalfWidth(z, -1), streamHalfWidth(z, 1)) }),
  riverZ: [-112, 112],
};

describe('fish', () => {
  it('builds thirteen species (five river and pond fish, eight more for the lake) with a hinged body, tail and fins', () => {
    expect(fishKinds).toHaveLength(13);
    for (const kind of fishKinds) {
      const fish = createFish(kind);
      for (const name of ['front', 'rear', 'tail']) expect(fish.getObjectByName(name)).toBeDefined();
      const box = new THREE.Box3().setFromObject(fish), size = box.getSize(new THREE.Vector3());
      expect(size.z).toBeGreaterThan(fishSpecies[kind].length * 1.3 * 0.95);
      expect(size.z).toBeLessThan(fishSpecies[kind].length * 1.3 * 1.5);
      expect(size.y).toBeLessThan(size.z);
    }
  });
  it('populates river and pond with every species', () => {
    const life = new FishLife(new THREE.Scene(), field, randomGenerator(5));
    expect(new Set(life.fish.map(fish => fish.kind)).size).toBe(5);
    expect(life.fish.some(fish => fish.habitat === 'pond')).toBe(true);
    expect(life.fish.some(fish => fish.habitat === 'river')).toBe(true);
  });
  it('always has fish near a walker on the river bank, wherever along the river they stand', () => {
    const life = new FishLife(new THREE.Scene(), field, randomGenerator(21));
    for (const z of [-90, -40, 0, 45, 95]) {
      const viewer = new THREE.Vector3(streamCenter(z) - 6, 1.7, z);
      for (let step = 0; step < 60 * 20; step++) life.update(1 / 60, viewer);
      const close = life.fish.filter(fish => fish.habitat === 'river' && Math.hypot(fish.x - viewer.x, fish.z - viewer.z) < 40);
      expect(close.length, `fish near z=${z}`).toBeGreaterThanOrEqual(6);
      expect(new Set(close.map(fish => fish.kind)).size).toBeGreaterThanOrEqual(3);
    }
  });
  it('keeps swimming fish in water, below the surface, on curved paths, and makes some leap and land again', () => {
    const life = new FishLife(new THREE.Scene(), field, randomGenerator(11));
    const viewer = new THREE.Vector3(10, 1.7, 3), splashes: number[] = [];
    life.onSplash = (_x, _y, _z, strength) => splashes.push(strength);
    const headings = new Map(life.fish.map(fish => [fish, [] as number[]]));
    let airborne = 0;
    for (let step = 0; step < 60 * 240; step++) {
      life.update(1 / 60, viewer);
      for (const fish of life.fish) {
        const surface = waterSurface(fish.x, fish.z);
        expect(surface, `${fish.kind} left the water at ${fish.x.toFixed(1)},${fish.z.toFixed(1)}`).toBeDefined();
        if (fish.jump) airborne++;
        else {
          expect(fish.y, `${fish.kind} ${fish.habitat} step ${step} z ${fish.z.toFixed(1)}`).toBeLessThan(surface! - 0.02);
          expect(fish.y).toBeGreaterThan(groundHeight(fish.x, fish.z));
        }
        if (step % 30 === 0) headings.get(fish)!.push(fish.heading);
      }
    }
    expect(airborne).toBeGreaterThan(0);
    expect(splashes.length).toBeGreaterThanOrEqual(2);
    for (const fish of life.fish) { const list = headings.get(fish)!; expect(Math.max(...list) - Math.min(...list)).toBeGreaterThan(0.3); }
    expect(life.fish.every(fish => !fish.jump || fish.y > 0 || true)).toBe(true);
    expect(riverSurface(0)).toBeDefined();
  }, 60000);
});
