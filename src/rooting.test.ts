import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { advanceRooting, digPose } from './rooting';
import { AcornField } from './acorns';
import { advanceAnimalWarning, animalCallInterval, animalWarningCalls } from './wildlife';
import type { AnimalInstance } from './wildlife';

function seeded(seed: number): () => number { let s = seed; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const boar = (): AnimalInstance => ({ kind: 'wild-boar', mesh: new THREE.Group(), mood: 'idle', direction: new THREE.Vector3(), phase: 0, home: new THREE.Vector3() });

describe('boar digging', () => {
  it('digs up a nearby acorn and eats it', () => {
    const field = new AcornField([new THREE.Vector3(0, 0, 0)], () => 0, () => true, 1);
    field.acorns[0].position.set(5, 0, 2);
    const animal = boar(), random = seeded(5);
    let dug = false;
    for (let step = 0; step < 60 * 20 * 10 && field.acorns[0].state !== 'eaten'; step++) {
      advanceRooting(animal, { field, elapsed: step / 10, delta: 0.1, random, calm: true, blocked: () => false });
      if (animal.rooting?.task === 'root') dug = true;
    }
    expect(dug).toBe(true);
    expect(field.acorns[0].state).toBe('eaten');
    expect(field.acorns[0].claimedBy).toBeUndefined();
  });

  it('gives up when disturbed and frees the acorn', () => {
    const field = new AcornField([new THREE.Vector3(0, 0, 0)], () => 0, () => true, 1);
    field.acorns[0].position.set(5, 0, 2);
    const animal = boar(), random = seeded(5);
    for (let step = 0; step < 6000 && animal.rooting?.task !== 'seek'; step++) advanceRooting(animal, { field, elapsed: step / 10, delta: 0.1, random, calm: true, blocked: () => false });
    expect(animal.rooting?.task).toBe('seek');
    advanceRooting(animal, { field, elapsed: 700, delta: 0.1, random, calm: false, blocked: () => false });
    expect(animal.rooting?.task).toBe('idle');
    expect(field.acorns[0].claimedBy).toBeUndefined();
  });

  it('cries three times and stamps the ground three times before running', () => {
    const animal = boar(), keys = new Set<string>(); let cries = 0, elapsed = 0;
    for (let step = 0; step < 400 && animal.mood !== 'fleeing'; step++) {
      if (advanceAnimalWarning(animal, 5, 0.05)) cries++;
      elapsed += 0.05;
      const pose = digPose(animal, elapsed, animalCallInterval);
      if (pose && pose.stroke > 0.9) keys.add(pose.key);
    }
    expect(cries).toBe(animalWarningCalls);
    expect(keys.size).toBe(3);
    expect(animal.mood).toBe('fleeing');
  });
});
