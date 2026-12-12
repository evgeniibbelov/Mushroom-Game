import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { advanceBrowse, browseReach } from './browsing';
import type { MushroomHost } from './browsing';
import type { AnimalInstance, AnimalKind } from './wildlife';
import { grazedByDeer } from './mushrooms';
import type { MushroomKind } from './mushrooms';

function seeded(seed: number): () => number { let s = seed; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

describe('mushroom nibbling by deer and elk', () => {
  it('only boletes and fly agarics are on the menu', () => {
    for (const kind of ['porcini', 'bay-bolete', 'birch-bolete', 'fly-agaric'] as MushroomKind[]) expect(grazedByDeer(kind)).toBe(true);
    for (const kind of ['chanterelle', 'death-cap', 'devils-bolete', 'morel'] as MushroomKind[]) expect(grazedByDeer(kind)).toBe(false);
  });
  for (const kind of ['red-deer', 'roe-deer', 'elk', 'elk-calf', 'wild-boar'] as AnimalKind[]) {
    it(`a calm ${kind} walks to a nearby mushroom, faces it and eats the cap in bites`, () => {
      const site = new THREE.Vector3(6, 0, 3), bites: number[] = []; let present = true;
      const host: MushroomHost = { sites: () => present ? [{ id: 4, position: site.clone() }] : [], site: id => present && id === 4 ? site.clone() : undefined, bite: (_id, amount) => { bites.push(amount); } };
      const animal: AnimalInstance = { kind, mesh: new THREE.Group(), mood: 'idle', direction: new THREE.Vector3(), phase: 0, home: new THREE.Vector3() };
      const claims = new Map<number, AnimalInstance>(), random = seeded(11);
      let walked = 0, ate = false;
      for (let step = 0; step < 60 * 90; step++) {
        const before = animal.mesh.position.clone();
        advanceBrowse(animal, { host, claims, elapsed: step / 10, delta: 0.1, random, calm: true, blocked: () => false });
        walked += animal.mesh.position.distanceTo(before);
        if (animal.browse?.task === 'eat') { ate = true; expect(animal.wander?.mode).toBe('graze'); }
        if (bites.length > 0 && animal.browse?.task === 'idle') break;
      }
      expect(ate).toBe(true);
      expect(walked).toBeGreaterThan(3);
      expect(bites.length).toBeGreaterThanOrEqual(1);
      expect(bites.length).toBeLessThanOrEqual(3);
      const total = bites.reduce((sum, amount) => sum + amount, 0);
      expect(total).toBeGreaterThan(0.25); expect(total).toBeLessThanOrEqual(1.0001);
      expect(Math.hypot(animal.mesh.position.x - site.x, animal.mesh.position.z - site.z)).toBeCloseTo(browseReach[kind]!, 0);
      expect(claims.size).toBe(0);
      present = false;
    });
  }
  it('a disturbed animal drops the mushroom it was after and frees it for others', () => {
    const site = new THREE.Vector3(8, 0, 0), host: MushroomHost = { sites: () => [{ id: 1, position: site.clone() }], site: () => site.clone(), bite: () => {} };
    const animal: AnimalInstance = { kind: 'elk', mesh: new THREE.Group(), mood: 'idle', direction: new THREE.Vector3(), phase: 0, home: new THREE.Vector3() };
    const claims = new Map<number, AnimalInstance>(), random = () => 0.1;
    advanceBrowse(animal, { host, claims, elapsed: 100, delta: 0.1, random, calm: true, blocked: () => false });
    advanceBrowse(animal, { host, claims, elapsed: 120, delta: 0.1, random, calm: true, blocked: () => false });
    expect(claims.get(1)).toBe(animal); expect(animal.browse?.task).toBe('seek');
    advanceBrowse(animal, { host, claims, elapsed: 120.1, delta: 0.1, random, calm: false, blocked: () => false });
    expect(claims.size).toBe(0); expect(animal.browse?.task).toBe('idle');
  });
});

describe('bitten mushroom models', () => {
  it('shows a bite, then only the stem once the whole cap is gone, and recovers when reset', async () => {
    (globalThis as any).document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, set src(_value: string) {} }), createElement: () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: (_t, key) => key === 'createLinearGradient' || key === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}, set: () => true }) }) };
    const { createMushroom, biteMushroom } = await import('./models');
    for (const kind of ['porcini', 'fly-agaric'] as MushroomKind[]) {
      const mushroom = createMushroom(kind), cap = mushroom.children[1] as THREE.Mesh;
      const triangles = () => (cap.geometry.index ? cap.geometry.index.count : cap.geometry.getAttribute('position').count) / 3;
      const whole = triangles();
      biteMushroom(mushroom, 0.4, 3);
      expect(cap.visible).toBe(true); expect(triangles()).toBeLessThan(whole * 0.75); expect(triangles()).toBeGreaterThan(whole * 0.4);
      expect(cap.geometry.groups.length).toBeGreaterThan(0);
      biteMushroom(mushroom, 1);
      expect(cap.visible).toBe(false); expect(mushroom.children[0].visible).toBe(true);
      biteMushroom(mushroom, 0);
      expect(cap.visible).toBe(true); expect(triangles()).toBe(whole);
    }
  });
});
