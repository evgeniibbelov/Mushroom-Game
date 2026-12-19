import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { BeaverLife, planDam } from './beavers';
import type { BeaverField, BeaverHooks } from './beavers';
import { advanceAnimalWarning } from './wildlife';
import {
  damCrest, damLift, damSite, groundHeight, inBeaverClearing, poolRise, riverHalfWidth, riverSurface, setDamProgress, streamCenter, streamHalfWidth, streamDistance, waterSurface,
} from './world';

const field = (): BeaverField => ({
  surface: waterSurface, ground: groundHeight, center: streamCenter, edge: riverHalfWidth, damZ: damSite.z, crest: damCrest(), setProgress: setDamProgress,
});
const hooks: BeaverHooks = { advance: advanceAnimalWarning, cry: () => undefined, flee: () => undefined };
const sequence = (seed: number) => { let state = seed; return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; }; };
const far = new THREE.Vector3(0, 1.6, 0);

afterEach(() => setDamProgress(0.9));

describe('water level around the dam', () => {
  it('stands higher behind the dam than the natural river and lower below it', () => {
    setDamProgress(0.9);
    const natural = (z: number) => riverSurface(z) - damLift(z);
    for (const z of [damSite.z + 12, damSite.z + 6, damSite.z + 2]) expect(riverSurface(z)).toBeGreaterThan(natural(z) + 0.05);
    for (const z of [damSite.z - 2, damSite.z - 6]) expect(riverSurface(z)).toBeLessThan(natural(z) - 0.05);
  });
  it('rises as the dam grows and leaves the far reaches alone', () => {
    setDamProgress(0.9);
    const half = poolRise(), halfLevel = riverSurface(damSite.z + 4);
    setDamProgress(1);
    expect(poolRise()).toBeGreaterThan(half);
    expect(riverSurface(damSite.z + 4)).toBeGreaterThan(halfLevel);
    for (const z of [-60, 60, 90]) expect(damLift(z)).toBeCloseTo(0, 2);
    expect(Math.abs(damLift(damSite.z - 30))).toBeLessThan(0.03);
  });
  it('floods a wider pool behind the dam and narrows the river below it', () => {
    setDamProgress(0.9);
    const z = damSite.z + 3;
    expect(riverHalfWidth(z, -1) + riverHalfWidth(z, 1)).toBeGreaterThan(streamHalfWidth(z, -1) + streamHalfWidth(z, 1) + 1);
    const below = damSite.z - 5;
    expect(riverHalfWidth(below, -1) + riverHalfWidth(below, 1)).toBeLessThan(streamHalfWidth(below, -1) + streamHalfWidth(below, 1));
  });
  it('keeps water consistent with the ground: wet points are below the surface and the pool shore is where ground meets water', () => {
    for (const progress of [0.9, 1]) {
      setDamProgress(progress);
      for (let z = damSite.z - 14; z <= damSite.z + 14; z += 1.3) {
        for (const side of [-1, 1]) {
          const edge = riverHalfWidth(z, side), x = streamCenter(z);
          expect(waterSurface(x + side * (edge - 0.3), z)).toBeDefined();
          expect(waterSurface(x + side * (edge + 0.3), z)).toBeUndefined();
          expect(streamDistance(x + side * (edge + 1.2), z)).toBeGreaterThan(0);
        }
        expect(riverSurface(z) - groundHeight(streamCenter(z), z)).toBeGreaterThan(0.2);
      }
    }
  });
  it('clears the trees around the beavers\' work', () => {
    expect(inBeaverClearing(streamCenter(damSite.z) - 5, damSite.z + 4)).toBe(true);
    expect(inBeaverClearing(0, 26)).toBe(false);
  });
});

describe('dam plan', () => {
  const pieces = planDam(field());
  it('has enough sticks to look built, all below the crest, none under ground', () => {
    expect(pieces.length).toBeGreaterThan(150);
    for (const piece of pieces) {
      expect(piece.y + piece.radius).toBeLessThanOrEqual(damCrest() + 1e-6);
      expect(piece.y - piece.radius).toBeGreaterThan(groundHeight(piece.x, damSite.z) - 0.3);
    }
  });
  it('is deterministic', () => {
    expect(planDam(field()).map(piece => piece.x)).toEqual(pieces.map(piece => piece.x));
  });
  it('goes up row by row, so the crest is the last to close', () => {
    const last = pieces.slice(-20);
    expect(Math.min(...last.map(piece => piece.layer))).toBeGreaterThanOrEqual(Math.max(...pieces.slice(0, 40).map(piece => piece.layer)));
    expect(pieces.slice(0, 20).every(piece => piece.layer <= 1)).toBe(true);
  });
  it('is a thick, bowed mound reaching bank to bank', () => {
    const centre = streamCenter(damSite.z), xs = pieces.map(piece => piece.x - centre);
    expect(Math.min(...xs)).toBeLessThan(-3);
    expect(Math.max(...xs)).toBeGreaterThan(3);
    const zs = pieces.filter(piece => piece.layer === 0).map(piece => piece.z);
    expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThan(1.5);
    const mid = pieces.filter(piece => Math.abs(piece.x - centre) < 1 && piece.layer === 0), end = pieces.filter(piece => Math.abs(piece.x - centre) > 5.5 && piece.layer === 0);
    expect(Math.min(...mid.map(piece => piece.z))).toBeLessThan(Math.min(...end.map(piece => piece.z)) - 0.2);
  });
});

describe('beaver pair', () => {
  const make = () => new BeaverLife(new THREE.Group(), field(), sequence(9));
  it('starts with a nearly built dam that already blocks the whole river, and two beavers afloat in the pool', () => {
    const life = make();
    expect(life.beavers).toHaveLength(2);
    expect(life.progress).toBeGreaterThan(0.8);
    expect(life.progress).toBeLessThan(0.97);
    const centre = streamCenter(damSite.z);
    for (let x = centre - riverHalfWidth(damSite.z, -1); x <= centre + riverHalfWidth(damSite.z, 1); x += 0.4) {
      const covered = life.dam.pieces.some((piece, index) => life.dam.placed[index] && piece.layer <= 2 && Math.abs(piece.x - x) < piece.length / 2);
      expect(covered).toBe(true);
    }
    for (const beaver of life.beavers) {
      expect(waterSurface(beaver.x, beaver.z)).toBeDefined();
      expect(beaver.z).toBeGreaterThan(damSite.z);
      expect(beaver.animal.kind).toBe('beaver');
    }
  });
  it('fells saplings, tows sticks to the dam and finishes it, raising the pool as it goes', () => {
    const life = make(), start = life.progress, level = riverSurface(damSite.z + 4);
    let felled = false, carried = false;
    for (let elapsed = 0; elapsed < 1500 && !life.finished; elapsed += 0.05) {
      life.update(0.05, far, hooks);
      felled ||= life.saplings.some(sapling => sapling.state !== 'standing');
      carried ||= life.beavers.some(beaver => beaver.carry !== null);
    }
    expect(felled).toBe(true);
    expect(carried).toBe(true);
    expect(life.finished).toBe(true);
    expect(life.progress).toBe(1);
    expect(life.progress).toBeGreaterThan(start);
    expect(riverSurface(damSite.z + 4)).toBeGreaterThan(level);
  });
  it('never wanders onto the downstream side or loses its footing in the pool', () => {
    const life = make();
    for (let elapsed = 0; elapsed < 400; elapsed += 0.05) {
      life.update(0.05, far, hooks);
      for (const beaver of life.beavers) {
        expect(Number.isFinite(beaver.x) && Number.isFinite(beaver.z) && Number.isFinite(beaver.y)).toBe(true);
        expect(beaver.z).toBeGreaterThan(damSite.z - 1.2);
      }
    }
  });
  it('slaps its tail, dives and hides when the walker comes close, then returns', () => {
    const life = make(), calls: string[] = [];
    const watcher = new THREE.Vector3(0, 1.6, 0);
    const bold: BeaverHooks = { advance: advanceAnimalWarning, cry: animal => calls.push(animal.kind), flee: () => calls.push('flee') };
    for (let elapsed = 0; elapsed < 5; elapsed += 0.05) life.update(0.05, far, bold);
    const target = life.beavers[0];
    watcher.set(target.x - 2.5, 1.6, target.z);
    let slapped = false, dived = false, hidden = false;
    for (let elapsed = 0; elapsed < 30; elapsed += 0.05) {
      life.update(0.05, watcher, bold);
      slapped ||= target.mesh.userData.callAt !== undefined;
      dived ||= target.mode === 'dive';
      hidden ||= target.hidden && !target.mesh.visible;
    }
    expect(slapped).toBe(true);
    expect(dived).toBe(true);
    expect(hidden).toBe(true);
    expect(calls).toContain('beaver');
    expect(calls).toContain('flee');
    // The walker leaves: the beaver comes up and goes back to work.
    for (let elapsed = 0; elapsed < 40; elapsed += 0.05) life.update(0.05, far, bold);
    expect(target.mesh.visible).toBe(true);
    expect(target.hidden).toBe(false);
    expect(target.steps.length).toBeGreaterThan(0);
  });
  it('watches without panicking from a distance, and carries on working', () => {
    const life = make();
    const target = life.beavers[0];
    const watcher = new THREE.Vector3(target.x - 4.5, 1.6, target.z);
    for (let elapsed = 0; elapsed < 10; elapsed += 0.05) { life.update(0.05, watcher, hooks); watcher.set(target.x - 4.5, 1.6, target.z); }
    expect(target.animal.mood).toBe('alert');
    expect(target.hidden).toBe(false);
  });
  it('reset puts the dam, saplings and beavers back', () => {
    const life = make();
    for (let elapsed = 0; elapsed < 200; elapsed += 0.05) life.update(0.05, far, hooks);
    life.reset();
    expect(life.progress).toBeGreaterThan(0.8);
    expect(life.progress).toBeLessThan(0.97);
    expect(life.saplings.every(sapling => sapling.state === 'standing' && sapling.pieces === 4)).toBe(true);
    expect(life.beavers.every(beaver => beaver.carry === null && !beaver.hidden && beaver.mesh.visible)).toBe(true);
  });
});
