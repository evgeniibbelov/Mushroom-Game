import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { advanceHedgehog, createHedgehog, hedgehogRules, poseHedgehog, puffStrength } from './hedgehog';
import type { HedgehogRig } from './hedgehog';
import { synthHedgehogHuff } from './hedgehog-voice';
import { createAnimal } from './wildlife';
import type { AnimalInstance } from './wildlife';

function hedgehog(kind: 'hedgehog' | 'hedgehog-juvenile' = 'hedgehog'): AnimalInstance {
  const mesh = createAnimal(kind);
  return { kind, mesh, mood: 'idle', direction: new THREE.Vector3(0, 0, 1), phase: 0, home: new THREE.Vector3() };
}

/** Runs the behaviour with the walker at a fixed distance east of the hedgehog; returns the cries heard. */
function run(animal: AnimalInstance, seconds: number, distance: number, clock: { t: number }, blocked = () => false): number {
  let cries = 0, seed = 5;
  const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const camera = new THREE.Vector3(animal.mesh.position.x + distance, 1.6, animal.mesh.position.z);
  for (let step = 0; step < seconds * 20; step++) {
    clock.t += 0.05;
    const result = advanceHedgehog(animal, { elapsed: clock.t, delta: 0.05, camera, random, blocked });
    if (result.cry) cries++;
    poseHedgehog(animal.mesh, clock.t, animal.hedgehog!, result.moving);
  }
  return cries;
}

describe('hedgehog model', () => {
  it('has a banded spine coat, a head, four legs and a smaller juvenile', () => {
    for (const juvenile of [false, true]) {
      const mesh = createHedgehog(juvenile), rig = mesh.userData.hedgehog as HedgehogRig;
      expect(rig.legs).toHaveLength(4);
      expect(rig.coat.mesh.count).toBe(juvenile ? 640 : 1000);
      expect(rig.model.scale.x).toBe(juvenile ? 0.44 : 0.78);
    }
  });

  it('rolls the spines into a ball around the body', () => {
    const mesh = createHedgehog(false), rig = mesh.userData.hedgehog as HedgehogRig;
    const behavior = { mode: 'ball' as const, until: 0, target: new THREE.Vector3(), curl: 1, bristle: 1, quiet: 0, calm: 0, cryAt: -99, lastCryAt: -99, lookYaw: 0 };
    poseHedgehog(mesh, 1, behavior, false);
    const matrix = new THREE.Matrix4(), spot = new THREE.Vector3(), centre = new THREE.Vector3(0, 0.08, 0);
    for (let index = 0; index < rig.coat.mesh.count; index += 37) {
      rig.coat.mesh.getMatrixAt(index, matrix); spot.setFromMatrixPosition(matrix);
      expect(spot.distanceTo(centre)).toBeGreaterThan(0.05); expect(spot.distanceTo(centre)).toBeLessThan(0.1);
      expect(spot.y).toBeGreaterThan(-0.001);
    }
    expect(rig.head.visible).toBe(false);
    for (const leg of rig.legs) expect(leg.visible).toBe(false);
  });
});

describe('hedgehog behaviour', () => {
  it('forages when nobody is near: it walks, sniffs and roots in the leaves', () => {
    const animal = hedgehog(), clock = { t: 0 }, modes = new Set<string>(); let moved = 0;
    const camera = new THREE.Vector3(80, 1.6, 0); let seed = 9;
    const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let step = 0; step < 20 * 200; step++) {
      clock.t += 0.05;
      const result = advanceHedgehog(animal, { elapsed: clock.t, delta: 0.05, camera, random, blocked: () => false });
      if (result.moving) moved++;
      modes.add(animal.hedgehog!.mode);
    }
    expect(moved).toBeGreaterThan(300);
    expect(modes.has('walk') && modes.has('sniff') && modes.has('dig')).toBe(true);
    expect(modes.has('huff') || modes.has('ball')).toBe(false);
  });

  it('snorts without moving when the walker comes within huffing range', () => {
    const animal = hedgehog(), clock = { t: 0 };
    run(animal, 3, 40, clock);
    const cries = run(animal, 12, hedgehogRules.huff - 1, clock), where = animal.mesh.position.clone();
    expect(animal.hedgehog!.mode).toBe('huff');
    expect(cries).toBeGreaterThanOrEqual(4);
    run(animal, 3, hedgehogRules.huff - 1, clock);
    expect(animal.mesh.position.distanceTo(where)).toBeLessThan(0.001);
    expect(animal.hedgehog!.curl).toBe(0);
    expect(animal.hedgehog!.bristle).toBeGreaterThan(0.4);
    // It turned to face the walker (east, +x).
    expect(Math.sin(animal.mesh.rotation.y)).toBeGreaterThan(0.95);
  });

  it('rolls into a bristling ball closer than a metre and stays still until the walker has gone', () => {
    const animal = hedgehog(), clock = { t: 0 };
    run(animal, 2, 5, clock);
    run(animal, 2, 0.8, clock);
    const behavior = animal.hedgehog!, where = animal.mesh.position.clone();
    expect(behavior.mode).toBe('ball'); expect(behavior.curl).toBe(1); expect(behavior.bristle).toBe(1);
    // The walker backs off to 4 m and lingers: still a ball, never moves.
    run(animal, 120, 4, clock);
    expect(behavior.mode).toBe('ball'); expect(animal.mesh.position.distanceTo(where)).toBe(0);
    // Hovering just outside huffing range is not "gone" either.
    run(animal, 30, hedgehogRules.huff + 0.5, clock);
    expect(behavior.mode).toBe('ball');
    // Once the walker is well away it opens slowly, then goes back to foraging.
    run(animal, hedgehogRules.quiet + 0.5, 30, clock);
    expect(behavior.mode).toBe('unroll');
    expect(behavior.curl).toBeGreaterThan(0.6); expect(behavior.curl).toBeLessThan(1);
    run(animal, 6, 30, clock);
    expect(behavior.curl).toBe(0);
    expect(['rest', 'walk', 'sniff', 'dig']).toContain(behavior.mode);
  });

  it('curls up at once when the walker rushes in, and again if they return while it opens', () => {
    const animal = hedgehog(), clock = { t: 0 };
    run(animal, 2, 40, clock);
    run(animal, 0.4, 0.5, clock);
    expect(animal.hedgehog!.mode).toBe('ball');
    run(animal, hedgehogRules.quiet + 1, 30, clock);
    expect(animal.hedgehog!.mode).toBe('unroll');
    run(animal, 0.5, 0.6, clock);
    expect(animal.hedgehog!.mode).toBe('ball');
  });

  it('juveniles behave the same way', () => {
    const animal = hedgehog('hedgehog-juvenile'), clock = { t: 0 };
    run(animal, 2, 5, clock); expect(animal.hedgehog!.mode).toBe('huff');
    run(animal, 2, 0.7, clock); expect(animal.hedgehog!.mode).toBe('ball');
  });

  it('never walks into blocked ground', () => {
    const animal = hedgehog(), clock = { t: 0 };
    animal.home.set(0, 0, 0);
    run(animal, 120, 60, clock, () => true);
    expect(animal.mesh.position.length()).toBeLessThan(0.001);
  });
});

describe('hedgehog voice', () => {
  it('is a run of sharp puffs matching the animation, not silence or clipping', () => {
    for (const seed of [1, 2, 3, 4]) {
      const samples = synthHedgehogHuff(44100, seed, 2);
      expect(samples.length).toBe(88200);
      let peak = 0; for (const value of samples) { expect(Number.isFinite(value)).toBe(true); peak = Math.max(peak, Math.abs(value)); }
      expect(peak).toBeGreaterThan(0.7); expect(peak).toBeLessThanOrEqual(0.86);
      const energy = (from: number, to: number) => { let sum = 0; for (let i = Math.floor(from * 44100); i < Math.floor(to * 44100); i++) sum += samples[i] ** 2; return sum / ((to - from) * 44100); };
      expect(energy(0.06, 0.2)).toBeGreaterThan(energy(0.25, 0.34) * 2);
      expect(energy(1.6, 2)).toBeLessThan(energy(0.05, 0.25) * 0.05);
    }
  });

  it('puff strength peaks at each puff and fades between', () => {
    expect(puffStrength(10, 10.05)).toBe(0);
    expect(puffStrength(10.06, 10)).toBeGreaterThan(0.8);
    expect(puffStrength(10.3, 10)).toBeLessThan(0.1);
    expect(puffStrength(13, 10)).toBe(0);
  });
});
