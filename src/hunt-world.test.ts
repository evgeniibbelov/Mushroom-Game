import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { HuntDirector } from './hunt-world';
import type { AnimalInstance } from './wildlife';

function lcg(seed: number) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function animal(kind: string, x: number, z: number, mood = 'idle'): AnimalInstance {
  const mesh = new THREE.Group(); mesh.position.set(x, 0, z);
  return { kind, mesh, mood, direction: new THREE.Vector3(0, 0, 1), phase: 0, home: mesh.position.clone() } as unknown as AnimalInstance;
}

describe('hunt director', () => {
  it('stages hunts near the walker, and eaten hares come back', () => {
    const random = lcg(5);
    const hare = animal('hare', 0, -10), fox = animal('red-fox', 60, 40), wolf = animal('wolf', -90, 90, 'hidden');
    wolf.mesh.visible = false;
    const wildlife = [hare, fox, wolf, animal('hare', 30, 0), animal('hare', -30, 10), animal('hare', 20, -20), animal('hare', -25, -15), animal('hare', 5, -30)]; let now = 0;
    const director = new HuntDirector({
      wildlife, ground: () => 0, blocked: (x, z) => Math.abs(x) > 150 || Math.abs(z) > 150, hareSpot: r => ({ x: (r() - 0.5) * 200, z: (r() - 0.5) * 200 }),
      cry: () => {}, discover: () => {}, elapsed: () => now,
    }, random);
    const camera = new THREE.Vector3(0, 1.6, 26), view = new THREE.Vector3(0, 0, -1);
    const kinds = new Set<string>(); let started = 0, outcomes = new Set<string>();
    for (let step = 0; step < 20 * 60 * 120; step++) {
      now += 0.05; director.update(0.05, camera, view);
      if (director.active) { if (!kinds.has(director.active.hunt.kind + director.active.hunt.clock.toFixed(0)) && director.active.hunt.clock < 0.06) started++; kinds.add(director.active.hunt.kind); if (director.active.hunt.outcome) outcomes.add(director.active.hunt.outcome); }
    }
    expect(started).toBeGreaterThan(0); expect([...kinds].sort()).toEqual(['fox', 'wolf']); expect([...outcomes].sort()).toEqual(['caught', 'escaped']);
  });
});
