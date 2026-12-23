// @ts-ignore node types are not part of the browser build
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { lakeGround, lakeLevel, shoreDistance } from './lake';
import { coveAmount, coveBed, coveBlocked, coveCentre, planCove } from './crayfish-shore';
import { SiltClouds } from './silt';
import { CrayfishLife, crayfishSizes } from './crayfish';
import { loadCrayfishModel } from './crayfish-model';
import { loadCarcassModel } from './fish-carcass';
import { randomGenerator } from './models';

const ground = (x: number, z: number) => lakeGround(x, z, 0);
const plan = planCove(ground, []);
const field = {
  bed: (x: number, z: number) => coveBed(plan, ground, x, z), waterLevel: lakeLevel, shore: shoreDistance,
  blocked: (x: number, z: number, radius: number, allow?: unknown) => coveBlocked(plan, x, z, radius, allow as never),
  perches: plan.perches, dens: plan.dens, fishSpots: plan.fishSpots, centre: coveCentre,
};
/** A loader that reads the GLB straight from public/ (there is no server in a test). */
const fileLoader = { loadAsync: (url: string) => new Promise((resolve, reject) => {
  const bytes = readFileSync(new URL(`../public${url}`, import.meta.url));
  new GLTFLoader().parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '', resolve, reject);
}) } as unknown as GLTFLoader;

describe('crayfish cove', () => {
  it('lies on the north-west shore with stones, fallen trees, snags, sunning stones, dens and dead fish', () => {
    expect(coveCentre.x).toBeLessThan(-50); expect(coveCentre.z).toBeLessThan(-240);
    expect(coveAmount(coveCentre.x, coveCentre.z)).toBeGreaterThan(0.9);
    expect(plan.logs.length).toBeGreaterThanOrEqual(3);
    expect(plan.snags.length).toBeGreaterThanOrEqual(4);
    expect(plan.stones.length).toBeGreaterThan(30);
    expect(plan.pebbles.length).toBeGreaterThan(1000);
    // Every fallen tree runs from the bank out into the water.
    for (const log of plan.logs) { expect(shoreDistance(log.butt.x, log.butt.z)).toBeGreaterThan(0); expect(shoreDistance(log.tip.x, log.tip.z)).toBeLessThan(-1); }
    // Sunning stones stand in the water with their tops just out of it.
    expect(plan.perches.length).toBeGreaterThanOrEqual(5);
    for (const perch of plan.perches) {
      expect(shoreDistance(perch.x, perch.z)).toBeLessThan(0);
      expect(perch.y - lakeLevel).toBeGreaterThan(0.02); expect(perch.y - lakeLevel).toBeLessThan(0.08);
    }
    for (const den of plan.dens) expect(shoreDistance(den.x, den.z)).toBeLessThan(-0.4);
    expect(plan.fishSpots.length).toBeGreaterThanOrEqual(2);
    for (const spot of plan.fishSpots) { expect(lakeLevel - ground(spot.x, spot.z)).toBeGreaterThan(0.08); expect(field.blocked(spot.x, spot.z, 0.1)).toBe(false); }
  });

  it('stirs silt that clouds the water and settles again', () => {
    const silt = new SiltClouds(new THREE.Group(), lakeLevel, randomGenerator(3));
    silt.puff(coveCentre.x, lakeLevel - 0.3, coveCentre.z, 1);
    silt.update(0.8);
    expect(silt.uniform.value[0].w).toBeGreaterThan(0.4);
    for (let step = 0; step < 400; step++) silt.update(0.05);
    expect(silt.uniform.value.every(cloud => cloud.w === 0)).toBe(true);
  });
});

describe('crayfish', () => {
  beforeAll(async () => { await loadCrayfishModel(fileLoader); await loadCarcassModel(fileLoader); });
  const make = (seed: number) => new CrayfishLife(new THREE.Group(), field, randomGenerator(seed));
  const look = new THREE.Vector3(0, -0.5, -1).normalize();

  it('are ten, from small to large, and stay in the water or on their sunning stones', () => {
    const life = make(5);
    expect(life.crayfish.length).toBe(crayfishSizes.length);
    expect(life.crayfish.map(c => c.rig.length)).toEqual([...life.crayfish.map(c => c.rig.length)].sort((a, b) => a - b));
    const viewer = new THREE.Vector3(coveCentre.x + 30, 0, coveCentre.z), random = randomGenerator(9);
    for (let step = 0; step < 3000; step++) {
      // A walker who wanders about the cove now and then.
      if (step % 300 === 0) viewer.set(coveCentre.x + (random() - 0.5) * 12, lakeLevel + 1.6, coveCentre.z + (random() - 0.5) * 12);
      life.update(1 / 20, viewer, look);
      for (const c of life.crayfish) {
        expect(Number.isFinite(c.x) && Number.isFinite(c.z) && Number.isFinite(c.y)).toBe(true);
        const onStone = plan.perches.some(perch => Math.hypot(perch.x - c.x, perch.z - c.z) < 0.6);
        expect(shoreDistance(c.x, c.z) < -0.2 || onStone).toBe(true);
        expect(c.y).toBeLessThan(lakeLevel + (onStone ? 0.1 : 0.01));
      }
    }
  }, 60000);

  it('threaten a walker who comes close, then flee backwards with two tail-flips that stir up silt', () => {
    const life = make(11);
    const c = life.crayfish.find(item => item.state !== 'bask')!;
    c.state = 'idle'; c.timer = 99;
    // Approach from the bank side, step by step.
    const from = new THREE.Vector2(c.x - coveCentre.x, c.z - coveCentre.z).normalize();
    const viewer = new THREE.Vector3(c.x + from.x * 3, lakeLevel + 1.6, c.z + from.y * 3);
    let threatened = false, flips = 0, clouded = 0;
    const state = () => c.state as string;
    for (let step = 0; step < 400; step++) {
      const distance = Math.hypot(viewer.x - c.x, viewer.z - c.z);
      if (state() !== 'flip' && state() !== 'cower' && distance > 0.5) { viewer.x -= from.x * 0.01; viewer.z -= from.y * 0.01; }
      life.update(1 / 30, viewer, look);
      if (state() === 'threat') { threatened = true; expect(c.pose.threat).toBeGreaterThanOrEqual(0); }
      flips = Math.max(flips, c.flips);
      clouded = Math.max(clouded, life.silt.uniform.value[0].w);
      if (state() === 'cower') break;
    }
    expect(threatened).toBe(true);
    expect(flips).toBe(2);
    expect(clouded).toBeGreaterThan(0.3);
    expect(Math.hypot(viewer.x - c.x, viewer.z - c.z)).toBeGreaterThan(1);
  });

  it('find a dead fish while a walker watches, and strip it to the bones', () => {
    const life = make(17);
    const fish = life.carcasses[0];
    expect(fish.fish.flesh).toBe(1);
    // Standing 3 m off on the bank side, looking at the fish.
    const away = new THREE.Vector2(fish.x - coveCentre.x, fish.z - coveCentre.z);
    if (away.lengthSq() < 0.01) away.set(1, 0);
    away.normalize();
    const viewer = new THREE.Vector3(fish.x - away.x * 3, lakeLevel + 1.6, fish.z - away.y * 3);
    const gaze = new THREE.Vector3(fish.x - viewer.x, fish.y - viewer.y, fish.z - viewer.z).normalize();
    let fed = false;
    for (let step = 0; step < 20 * 240 && !fish.fish.eaten; step++) {
      life.update(1 / 20, viewer, gaze);
      fed ||= life.crayfish.some(c => c.state === 'feed');
    }
    expect(fed).toBe(true);
    expect(fish.fish.flesh).toBeLessThan(0.03);
    // Only the skeleton is left; the crayfish wander off.
    expect(fish.fish.pieces.every(piece => !piece.node.visible)).toBe(true);
    for (let step = 0; step < 100; step++) life.update(1 / 20, viewer, gaze);
    expect(life.crayfish.some(c => c.state === 'feed')).toBe(false);
  }, 60000);
});
