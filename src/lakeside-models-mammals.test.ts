import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildMammalModels } from './lakeside-models-mammals';

describe.each(['otter', 'badger'] as const)('lakeside %s model', kind => {
  const model = buildMammalModels[kind]();
  const names = new Set<string>();
  model.group.traverse(object => { if (object.name) names.add(object.name); });
  it('has every named part of the contract', () => {
    for (const name of ['body', 'head', 'jaw', 'tail', 'legFL', 'legFR', 'legBL', 'legBR']) expect(names.has(name), name).toBe(true);
  });
  it('stands on y = 0 at real-world size', () => {
    const box = new THREE.Box3().setFromObject(model.group), size = box.getSize(new THREE.Vector3());
    expect(box.min.y).toBeGreaterThan(-0.02);
    expect(box.min.y).toBeLessThan(0.02);
    expect(size.y).toBeGreaterThan(0.22);
    expect(size.y).toBeLessThan(0.5);
    expect(size.z).toBeGreaterThan(0.7);
    expect(size.z).toBeLessThan(1.3);
    expect(model.height).toBeCloseTo(size.y, 1);
  });
  it('faces +z: the nose lies ahead of the hips', () => {
    expect(model.group.getObjectByName('head')!.getWorldPosition(new THREE.Vector3()).z).toBeGreaterThan(model.group.getObjectByName('legBL')!.getWorldPosition(new THREE.Vector3()).z);
  });
});
