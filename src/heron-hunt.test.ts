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
  }, 30000);
});

describe('heron swallowing when the walker comes close', () => {
  it('finishes swallowing its catch before it flies off', async () => {
    const { advanceAnimalWarning } = await import('./wildlife');
    let seed = 5; const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const life = new LakesideLife(new THREE.Group(), field(), random);
    const heron = life.creatures.find(c => c.kind === 'grey-heron')!;
    const hooks = { advance: advanceAnimalWarning, cry() {}, flee() {}, splash() {} };
    const far = new THREE.Vector3(-80, 1.6, 0);
    // Wait, with the walker far off, for a fish to be caught.
    let steps = 0;
    while (!(heron.state === 'swallow' && heron.prey?.kind === 'fish') && steps++ < 20 * 60 * 20) life.update(0.05, far);
    expect(heron.state).toBe('swallow');
    // The walker now stands right beside it: the swallow runs to the end (the prey is never dropped half eaten), and only then does it fly.
    const near = new THREE.Vector3(heron.x - 3, 1.6, heron.z);
    const seen: string[] = [];
    for (let step = 0; step < 20 * 20; step++) {
      life.update(0.05, near, hooks);
      if (seen[seen.length - 1] !== heron.state) seen.push(heron.state);
      if (heron.state === 'swallow') expect(heron.prey?.state).toBe('held');
      if (heron.state === 'fly') break;
    }
    expect(seen[0]).toBe('swallow');
    expect(seen).toContain('fly');
    expect(seen.indexOf('fly')).toBeGreaterThan(seen.lastIndexOf('swallow'));
  }, 30000);
});

describe('heron take-off', () => {
  it('springs up slowly and gathers speed, rather than leaving at full speed', () => {
    let seed = 3; const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const life = new LakesideLife(new THREE.Group(), field(), random);
    const heron = life.creatures.find(c => c.kind === 'grey-heron')!;
    Object.assign(heron, { x: 1, z: 0, heading: 0, state: 'idle', timer: 99 });
    (life as unknown as { takeOff(c: unknown, spot: { x: number; z: number }, peak: number): void }).takeOff(heron, { x: 1, z: 50 }, 7);
    const far = new THREE.Vector3(-80, 1.6, 0), at = (seconds: number) => { for (let t = 0; t < seconds; t += 0.05) life.update(0.05, far); return { z: heron.z, y: heron.y, v: heron.speed }; };
    const crouch = at(0.3);
    expect(crouch.z).toBeCloseTo(0, 3);
    const early = at(0.7);
    expect(early.v).toBeLessThan(2.5);
    expect(early.y).toBeGreaterThan(0.1);
    const later = at(3);
    expect(later.v).toBeGreaterThan(7);
    expect(heron.state).toBe('fly');
  });
});
