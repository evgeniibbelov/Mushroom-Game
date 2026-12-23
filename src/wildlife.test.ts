import { warningDigStart, warningDigLength } from './rooting';
import { describe, expect, it } from 'vitest';
import { animalRules, nextAnimalMood, isRemoteAnimal, remoteDens, advanceAnimalWarning, animalMovement, animalCallInterval, animalCallDuration, animalPopulation, isSlug, isFearless, advanceIdleWander, animateAnimal, birdIdleStance, createAnimal, birdSpecies, idleWanderRules, isFox } from './wildlife';
import type { AnimalKind, AnimalInstance } from './wildlife';
import { lakesideKinds } from './lakeside-types';
import * as THREE from 'three';
import { isSavannaDanger, savannaVoiceProxy } from './savanna-kinds';
import { animalRecordings } from './sound';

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
      // Roaming animals (foxes) drift their home along, so only the fixed-home kinds stay within the radius.
      if (idleWanderRules[kind]!.roam) expect(farthest).toBeGreaterThan(radius); else expect(farthest).toBeLessThanOrEqual(radius + 1);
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

describe('voices', () => {
  // Piglets squeal with the boar recording, played higher.
  const synthesised = [...Object.keys(savannaVoiceProxy), 'tortoise', 'pond-turtle', 'beaver', 'frog', 'grass-snake', 'smooth-snake', 'adder', 'boar-piglet', 'hedgehog', 'hedgehog-juvenile', 'argali', 'argali-lamb', 'lynx', 'lynx-kitten', 'snow-leopard', 'whip-snake', 'sand-boa', 'cobra', 'sand-viper', 'halys', 'monitor', 'agama', 'tarantula', 'suslik', ...lakesideKinds];
  for (const kind of Object.keys(animalRules) as AnimalKind[]) {
    // Crayfish are silent: they threaten with their claws instead.
    if (isSlug(kind) || isFearless(kind) || kind === 'osprey' || kind === 'crayfish') continue;
    it(`${kind} has a voice and gives exactly three warning calls`, () => {
      expect(kind in animalRecordings || synthesised.includes(kind)).toBe(true);
      const animal: AnimalInstance = { kind, mesh: new THREE.Group(), mood: 'idle', direction: new THREE.Vector3(), phase: 0, home: new THREE.Vector3() };
      let calls = 0;
      for (let step = 0; step < 400; step++) if (advanceAnimalWarning(animal, 0.5, 0.05)) calls++;
      expect(calls).toBe(3);
    });
  }
  it('snow-leopard hisses three times and then charges instead of fleeing', () => {
    const animal: AnimalInstance = { kind: 'snow-leopard', mesh: new THREE.Group(), mood: 'idle', direction: new THREE.Vector3(), phase: 0, home: new THREE.Vector3() };
    let calls = 0;
    for (let step = 0; step < 400; step++) if (advanceAnimalWarning(animal, 0.5, 0.05)) calls++;
    expect(calls).toBe(3);
    expect(animal.warning?.complete).toBe(true);
    expect(animal.mood).not.toBe('fleeing');
  });
});

describe('grazing pose', () => {
  for (const kind of ['hare', 'red-deer', 'roe-deer', 'elk', 'elk-calf', 'wild-boar', 'red-fox', 'dark-fox'] as const) {
    it(`${kind} lowers its muzzle to the grass while feeding`, () => {
      const mesh = createAnimal(kind), animal: AnimalInstance = { kind, mesh, mood: 'idle', direction: new THREE.Vector3(), phase: 0, home: new THREE.Vector3(), wander: { mode: 'graze', until: 99, target: new THREE.Vector3(), stills: 0 } };
      const low = () => { mesh.updateMatrixWorld(true); return new THREE.Box3().setFromObject(mesh.userData.head as THREE.Object3D).min.y; };
      animal.wander!.mode = 'rest'; animateAnimal(animal, 0, false);
      const standing = low();
      animal.wander!.mode = 'graze';
      for (let t = 0.1; t < 6; t += 0.1) animateAnimal(animal, t, false);
      expect(low()).toBeLessThan(0.12);
      expect(low()).toBeLessThan(standing - 0.1);
    });
  }
});

describe('animal models', () => {
  const kinds: AnimalKind[] = ['red-deer', 'roe-deer', 'elk', 'elk-calf', 'wild-boar', 'wolf', 'red-fox', 'dark-fox', 'bear', 'squirrel', ...(Object.keys(birdSpecies) as AnimalKind[])];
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
      if (kind in birdSpecies) { expect(wings).toHaveLength(2); expect(size.y).toBeLessThan(0.7); }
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
    it(`${kind} calls three times and finishes the third call before running`, () => {
      const animal: AnimalInstance = { kind, mesh: new THREE.Group(), mood: 'idle', direction: new THREE.Vector3(), phase: 0, home: new THREE.Vector3() };
      expect(advanceAnimalWarning(animal, 1, 0)).toBe(true);
      expect(animal.mood).toBe('alert');
      expect(advanceAnimalWarning(animal, 1, animalCallInterval - 0.01)).toBe(false);
      expect(advanceAnimalWarning(animal, 1, 0.02)).toBe(true);
      expect(animal.mood).toBe('alert');
      expect(advanceAnimalWarning(animal, 1, animalCallInterval - 0.02)).toBe(false);
      expect(advanceAnimalWarning(animal, 1, 0.02)).toBe(true);
      expect(animal.mood).toBe('alert');
      // A boar spends the end of its third call stamping the ground.
      expect(advanceAnimalWarning(animal, 1, kind === 'wild-boar' ? warningDigStart + warningDigLength : animalCallDuration)).toBe(false);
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
    if (isSlug(kind) || isFearless(kind) || isRemoteAnimal(kind) || isFox(kind) || kind === 'snow-leopard' || kind === 'osprey' || isSavannaDanger(kind)) continue;
    it(`${kind} stands alert first, flees up close, and settles only at a safe distance`, () => {
      const rule = animalRules[kind];
      expect(nextAnimalMood(kind, 'idle', rule.alert + 2)).toBe('idle');
      expect(nextAnimalMood(kind, 'idle', (rule.alert + rule.flee) / 2)).toBe('alert');
      expect(nextAnimalMood(kind, 'alert', rule.flee - 0.5)).toBe('fleeing');
      expect(nextAnimalMood(kind, 'fleeing', rule.flee + 2)).toBe('fleeing');
      expect(nextAnimalMood(kind, 'fleeing', rule.safe + 1)).toBe('idle');
    });
  }
  for (const kind of ['red-fox', 'dark-fox'] as const) {
    it(`${kind} ignores the walker until reached, calls three times, then runs`, () => {
      const rule = animalRules[kind];
      expect(nextAnimalMood(kind, 'idle', rule.flee + 0.5)).toBe('idle');
      expect(nextAnimalMood(kind, 'idle', rule.flee - 0.5)).toBe('fleeing');
      const animal: AnimalInstance = { kind, mesh: new THREE.Group(), mood: 'idle', direction: new THREE.Vector3(), phase: 0, home: new THREE.Vector3() };
      expect(advanceAnimalWarning(animal, rule.flee + 1, 1)).toBe(false);
      expect(animal.mood).toBe('idle');
      expect(advanceAnimalWarning(animal, 1, 0)).toBe(true);
      expect(animal.mood).toBe('alert');
      expect(advanceAnimalWarning(animal, 1, animalCallInterval)).toBe(true);
      expect(advanceAnimalWarning(animal, 1, animalCallInterval)).toBe(true);
      expect(animal.mood).toBe('alert');
      expect(advanceAnimalWarning(animal, 1, animalCallDuration)).toBe(false);
      expect(animal.mood).toBe('fleeing');
    });
  }
  it('has five yellow-brown and three brown-black foxes', () => {
    expect(animalPopulation['red-fox']).toBe(5); expect(animalPopulation['dark-fox']).toBe(3);
  });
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
  it('spreads three wolf and three bear dens along the far edge, away from the starting trail', () => {
    expect(remoteDens.filter(den => den.kind === 'wolf')).toHaveLength(3);
    expect(remoteDens.filter(den => den.kind === 'bear')).toHaveLength(3);
    for (const den of remoteDens) {
      expect(Math.max(Math.abs(den.x), Math.abs(den.z))).toBeGreaterThan(90);
      expect(Math.hypot(den.x, den.z - 26)).toBeGreaterThan(125);
    }
    for (const [index, den] of remoteDens.entries()) for (const other of remoteDens.slice(index + 1)) expect(Math.hypot(den.x - other.x, den.z - other.z)).toBeGreaterThan(40);
  });
});