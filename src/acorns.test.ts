import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { AcornField, acornCount } from './acorns';
import { abandonForage, advanceForage } from './squirrel-forage';
import { randomGenerator } from './models';
import type { AnimalInstance } from './wildlife';

const trees = Array.from({ length: 30 }, (_, index) => new THREE.Vector3((index % 6) * 9 - 22, 0, Math.floor(index / 6) * 9 - 18));
const flat = () => 0;
const makeField = () => { const field = new AcornField(trees, flat, () => true); field.scatter(randomGenerator(5)); field.update(0, randomGenerator(6)); return field; };
function squirrel(x = 0, z = 0): AnimalInstance {
  const mesh = new THREE.Group(); mesh.position.set(x, 0, z);
  return { kind: 'squirrel', mesh, mood: 'idle', direction: new THREE.Vector3(), phase: 0, home: mesh.position.clone(), squirrel: { state: 'ground', trunk: new THREE.Vector3(), perch: new THREE.Vector3(), calls: 0, nextCallAt: 0 } };
}
const context = (field: AcornField, elapsed: number, random: () => number, calm = true) => ({ field, elapsed, delta: 1 / 30, random, blocked: () => false, calm });

describe('acorns', () => {
  it('lies one hundred on the ground, each clear of and close to a tree', () => {
    const field = makeField();
    expect(field.acorns).toHaveLength(acornCount); expect(acornCount).toBe(100);
    for (const acorn of field.acorns) {
      expect(acorn.state).toBe('ground');
      const nearest = Math.min(...trees.map(tree => Math.hypot(tree.x - acorn.position.x, tree.z - acorn.position.z)));
      expect(nearest).toBeGreaterThanOrEqual(1.29); expect(nearest).toBeLessThanOrEqual(4.31);
    }
    expect(field.mesh.count).toBe(100);
  });

  it('shows ground acorns, hides carried ones and raises a leaf heap over buried ones', () => {
    const field = makeField(), [first, second] = field.acorns, matrix = new THREE.Matrix4();
    const shown = (mesh: THREE.InstancedMesh, index: number) => { mesh.getMatrixAt(index, matrix); return matrix.elements[0] !== 0; };
    field.pickUp(first); field.bury(second, second.position); field.update(1, randomGenerator(1));
    expect(shown(field.mesh, first.index)).toBe(false); expect(shown(field.mesh, second.index)).toBe(false); expect(shown(field.mesh, field.acorns[5].index)).toBe(true);
    expect(shown(field.heaps, second.index)).toBe(true); expect(shown(field.heaps, first.index)).toBe(false);
  });

  it('puts eaten acorns back under another tree after a while', () => {
    const field = makeField(), acorn = field.acorns[0];
    field.eat(acorn, 10, 50); field.update(30, randomGenerator(2)); expect(acorn.state).toBe('eaten');
    field.update(61, randomGenerator(2)); expect(acorn.state).toBe('ground');
  });

  it('lets an undisturbed squirrel collect acorns, eating some and hiding others under leaf heaps', () => {
    const field = makeField(), random = randomGenerator(77), animal = squirrel(trees[7].x + 2, trees[7].z + 2);
    let elapsed = 0, moved = false, held = false;
    for (let step = 0; step < 30 * 900; step++) {
      elapsed += 1 / 30;
      const result = advanceForage(animal, context(field, elapsed, random));
      moved ||= result === true; held ||= !!animal.squirrel!.forage?.holding;
      field.update(elapsed, random);
    }
    expect(moved).toBe(true); expect(held).toBe(true);
    expect(field.count('buried')).toBeGreaterThan(0);
    expect(field.acorns.filter(acorn => acorn.respawnAt !== undefined || acorn.state === 'ground' || acorn.state === 'buried' || acorn.state === 'carried')).toHaveLength(100);
  });

  it('drops a carried acorn where the squirrel stands when the walker disturbs it', () => {
    const field = makeField(), random = randomGenerator(3), animal = squirrel(trees[0].x + 1.5, trees[0].z);
    let elapsed = 0;
    for (let step = 0; step < 30 * 120 && !animal.squirrel!.forage?.holding; step++) { elapsed += 1 / 30; advanceForage(animal, context(field, elapsed, random)); }
    const forage = animal.squirrel!.forage!, acorn = forage.acorn!;
    expect(forage.holding).toBe(true); expect(acorn.state).toBe('carried');
    animal.mesh.position.set(5, 0, 5);
    expect(advanceForage(animal, context(field, elapsed, random, false))).toBeUndefined();
    expect(forage.holding).toBe(false); expect(forage.task).toBe('idle'); expect(acorn.state).toBe('ground');
    expect(acorn.position.distanceTo(animal.mesh.position)).toBeLessThan(0.01);
    abandonForage(animal, { field, elapsed, random });
  });

  it('never lets two squirrels chase the same acorn', () => {
    const field = makeField(), first = squirrel(), second = squirrel();
    const target = field.nearest(first.mesh.position, 100, 'ground')!;
    expect(field.claim(target, first)).toBe(true); expect(field.claim(target, second)).toBe(false);
    expect(field.nearest(first.mesh.position, 100, 'ground')).not.toBe(target);
  });
});
