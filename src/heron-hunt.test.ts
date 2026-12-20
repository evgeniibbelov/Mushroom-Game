import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { LakesideLife } from './lakeside';
import type { LakesideField } from './lakeside';

/** A straight shore along x = 0: land for x < 0, water for x > 0. */
function field(): LakesideField {
  const spot = (low: number, high: number) => (r: () => number) => ({ x: low + r() * (high - low), z: (r() - 0.5) * 30 });
  return {
    ground: x => Math.max(-0.6, Math.min(0.4, -x * 0.12)), waterLevel: 0, shore: x => -x, walkable: x => x < -1,
    waterSpot: spot(6, 14), shallowSpot: spot(0.5, 1.5), bankSpot: spot(-6, -3), meadowSpot: spot(-20, -12), centre: { x: 20, z: 0 },
  };
}

describe('heron hunting', () => {
  it('stalks, strikes and swallows both fish and frogs while the walker is far away', () => {
    let seed = 11; const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const life = new LakesideLife(new THREE.Group(), field(), random);
    const seen = new Set<string>(), outcomes = new Set<string>(), states = new Set<string>();
    const viewer = new THREE.Vector3(-80, 1.6, 0);
    for (let step = 0; step < 20 * 60 * 10; step++) {
      life.update(0.05, viewer);
      for (const c of life.creatures) if (c.archetype === 'wader') {
        states.add(c.state);
        if (c.prey) { seen.add(c.prey.kind); if (c.state === 'swallow') outcomes.add(c.prey.kind + '-eaten'); if (c.prey.state === 'escape') outcomes.add(c.prey.kind + '-escaped'); }
      }
    }
    expect([...seen].sort()).toEqual(['fish', 'frog']);
    expect(states.has('stalk') && states.has('freeze') && states.has('strike') && states.has('swallow')).toBe(true);
    expect(outcomes.has('fish-eaten') && outcomes.has('frog-eaten')).toBe(true);
  });
});
