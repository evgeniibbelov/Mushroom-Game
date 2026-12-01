import { describe, expect, it } from 'vitest';
import { animalRules, nextAnimalMood, isRemoteAnimal, remoteDens, advanceAnimalWarning, animalMovement, animalCallInterval, animalCallDuration, animalPopulation, isSlug, advanceIdleWander, birdIdleStance, createAnimal, birdSpecies, idleWanderRules } from './wildlife';
import type { AnimalKind, AnimalInstance } from './wildlife';
import * as THREE from 'three';

function seeded(seed: number): () => number {
  let state = seed;
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
}

describe('idle wandering', () => {
  for (const kind of Object.keys(idleWanderRules) as AnimalKind[]) {
    it(`${kind} keeps moving around its home while undisturbed`, () => {
      const mesh = new THREE.Group(), home = new THREE.Vector3(10, 0, -4);
      mesh.position.copy(home);
      const animal: AnimalInstance = { kind, mesh, mood: 'idle', direction: new THREE.Vector3(), phase: 0, home: home.clone() };
      const random = seeded(kind.length * 977), radius = idleWanderRules[kind]!.radius, modes = new Set<string>();
      let walked = 0, farthest = 0, longestStill = 0, still = 0;
      for (let step = 0; step < 3000; step++) {
        const before = mesh.position.clone();
        advanceIdleWander(animal, step * 0.1, 0.1, random, () => false);
        modes.add(animal.wander!.mode);
        const moved = mesh.position.distanceTo(before);
        walked += moved; farthest = Math.max(farthest, mesh.position.distanceTo(home));
        still = moved === 0 ? still + 0.1 : 0; longestStill = Math.max(longestStill, still);
      }
      expect(walked).toBeGreaterThan(40);
      expect(farthest).toBeLessThanOrEqual(radius + 1);
      expect(longestStill).toBeLessThan(25);
      expect(modes.has('walk')).toBe(true);
      expect(modes.has('graze')).toBe(idleWanderRules[kind]!.graze);
    });
  }
  it('stops walking when the next step is blocked and never moves without time passing', () => {
    const mesh = new THREE.Group();
    const animal: AnimalInstance = { kind: 'roe-deer', mesh, mood: 'idle', direction: new THREE.Vector3(), phase: 0, home: new THREE.Vector3() };
    const random = seeded(5);
    for (let step = 0; step < 400; step++) advanceIdleWander(animal, step * 0.1, 0.1, random, () => true);
    expect(mesh.position.length()).toBe(0);
    for (let step = 0; step < 400; step++) expect(advanceIdleWander(animal, 40, 0, random, () => false)).toBe(false);
    expect(mesh.position.length()).toBe(0);
  });
  it('perched birds shift their stance without leaving the perch', () => {
    const yaws = new Set<string>();
    for (let time = 0; time < 60; time += 0.5) {
      const stance = birdIdleStance(time, 1.3);
      yaws.add(stance.yaw.toFixed(2));
      expect(Math.abs(stance.yaw)).toBeLessThanOrEqual(0.9);
      expect(stance.hop).toBeGreaterThanOrEqual(0);
      expect(stance.hop).toBeLessThan(0.02);
    }
    expect(yaws.size).toBeGreaterThan(5);
  });
});

describe('animal models', () => {
  const kinds: AnimalKind[] = ['red-deer', 'roe-deer', 'wild-boar', 'wolf', 'bear', 'squirrel', ...(Object.keys(birdSpecies) as AnimalKind[])];
  for (const kind of kinds) {
    it(`${kind} is a grounded, finite, articulated model`, () => {
      const model = createAnimal(kind as Exclude<AnimalKind, 'rodent'>);
      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model), size = box.getSize(new THREE.Vector3());
      expect([size.x, size.y, size.z].every(Number.isFinite)).toBe(true);
      expect(box.min.y).toBeGreaterThan(-0.05);
      expect(box.min.y).toBeLessThan(0.06);
      let triangles = 0;
      model.traverse(object => { if (object instanceof THREE.Mesh) triangles += object.geometry.getIndex()!.count / 3; });
      expect(triangles).toBeGreaterThan(2500);
      expect(triangles).toBeLessThan(30000);
      const legs = model.userData.legs as unknown[], wings = model.userData.wings as unknown[] | undefined;
      if (kind in birdSpecies) { expect(wings).toHaveLength(2); expect(size.y).toBeLessThan(0.4); }
      else expect(legs).toHaveLength(4);
    });
  }
  it('keeps the size order of the large mammals realistic', () => {
    const height = (kind: AnimalKind) => new THREE.Box3().setFromObject(createAnimal(kind as Exclude<AnimalKind, 'rodent'>)).getSize(new THREE.Vector3()).y;
    expect(height('red-deer')).toBeGreaterThan(height('roe-deer') * 1.6);
    expect(height('wolf')).toBeLessThan(1.3);
    expect(height('bear')).toBeGreaterThan(height('wild-boar'));
  });
  it('wolves and bears carry a hinged jaw for roaring', () => {
    for (const kind of ['wolf', 'bear'] as const) expect(createAnimal(kind).userData.jaw).toBeInstanceOf(THREE.Group);
  });
});

describe('woodland animal behavior', () => {
  for (const kind of ['hare', 'red-deer', 'roe-deer', 'wild-boar', 'rodent'] as const) {
    it(`${kind} calls twice and finishes the second call before running`, () => {
      const animal: AnimalInstance = { kind, mesh: new THREE.Group(), mood: 'idle', direction: new THREE.Vector3(), phase: 0, home: new THREE.Vector3() };
      expect(advanceAnimalWarning(animal, 1, 0)).toBe(true);
      expect(animal.mood).toBe('alert');
      expect(advanceAnimalWarning(animal, 1, animalCallInterval - 0.01)).toBe(false);
      expect(advanceAnimalWarning(animal, 1, 0.02)).toBe(true);
      expect(animal.mood).toBe('alert');
      expect(advanceAnimalWarning(animal, 1, animalCallDuration)).toBe(false);
      expect(animal.mood).toBe('fleeing');
      expect(advanceAnimalWarning(animal, 1, 0.1)).toBe(false);
      expect(animal.warning).toBeUndefined();
    });
  }
  it('curves the escape heading over time while still moving away', () => {
    const away = new THREE.Vector3(0, 0, 1);
    const headings = [0, 1, 2, 3].map(elapsed => animalMovement('hare', 'fleeing', away, elapsed, 0));
    expect(new Set(headings.map(motion => motion.direction.x.toFixed(2))).size).toBeGreaterThan(2);
    for (const motion of headings) {
      expect(motion.direction.dot(away)).toBeGreaterThan(0.7);
      expect(motion.speed).toBe(animalRules.hare.speed);
    }
  });
  for (const kind of Object.keys(animalRules) as AnimalKind[]) {
    if (isSlug(kind) || isRemoteAnimal(kind)) continue;
    it(`${kind} stands alert first, flees up close, and settles only at a safe distance`, () => {
      const rule = animalRules[kind];
      expect(nextAnimalMood(kind, 'idle', rule.alert + 2)).toBe('idle');
      expect(nextAnimalMood(kind, 'idle', (rule.alert + rule.flee) / 2)).toBe('alert');
      expect(nextAnimalMood(kind, 'alert', rule.flee - 0.5)).toBe('fleeing');
      expect(nextAnimalMood(kind, 'fleeing', rule.flee + 2)).toBe('fleeing');
      expect(nextAnimalMood(kind, 'fleeing', rule.safe + 1)).toBe('idle');
    });
  }
  it('a slug never flees, even if approached directly', () => {
    expect(nextAnimalMood('slug', 'idle', 0)).toBe('idle');
    expect(nextAnimalMood('slug', 'fleeing', 0.01)).toBe('idle');
    expect(nextAnimalMood('orange-slug', 'fleeing', 0.01)).toBe('idle');
    expect(animalPopulation).toMatchObject({ slug: 25, 'orange-slug': 25, hare: 8, squirrel: 10 });
  });
  for (const kind of ['wolf', 'bear'] as const) {
    it(`${kind} stays concealed remotely, reveals nearby and roars only up close`, () => {
      const rule = animalRules[kind];
      expect(nextAnimalMood(kind, 'hidden', rule.alert + 1)).toBe('hidden');
      expect(nextAnimalMood(kind, 'hidden', (rule.alert + rule.flee) / 2)).toBe('alert');
      expect(nextAnimalMood(kind, 'alert', rule.flee - 0.1)).toBe('roaring');
      expect(nextAnimalMood(kind, 'hidden', rule.flee)).toBe('alert');
      expect(nextAnimalMood(kind, 'hidden', 0)).toBe('roaring');
    });
  }
  it('places dens in opposite remote corners, far from the starting trail', () => {
    expect(remoteDens.filter(den => den.kind === 'wolf')).toHaveLength(2);
    expect(remoteDens.filter(den => den.kind === 'bear')).toHaveLength(2);
    for (const den of remoteDens) {
      expect(Math.abs(den.x)).toBeGreaterThan(90);
      expect(den.z).toBeLessThan(-60);
      expect(Math.hypot(den.x, den.z - 26)).toBeGreaterThan(125);
    }
    expect(Math.hypot(remoteDens[0].x - remoteDens[1].x, remoteDens[0].z - remoteDens[1].z)).toBeGreaterThan(180);
  });
});