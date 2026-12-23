import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { BushLayer, bushAt, bushKinds, bushSpecies, farSprig, planBush, planBushes } from './bushes';
import type { Bush, BushModel } from './bushes';
import { ForestWorld, groundHeight } from './world';
import type { AnimalInstance } from './wildlife';

beforeAll(async () => { await RAPIER.init(); });

const heights = { hazel: [0.35, 0.39, 0.25], blackthorn: [0.15, 0.22], willow: [1.7, 1.2, 1.2, 1.2] };
function random(seed = 5) { let state = seed; return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; }; }

describe('German bushes', () => {
  it('offers hazel, blackthorn and willow with German, English and Russian names', () => {
    expect(bushKinds).toEqual(['hazel', 'blackthorn', 'willow']);
    expect(bushKinds.map(kind => bushSpecies[kind].german)).toEqual(['Haselnuss', 'Schlehe', 'Salweide']);
    for (const kind of bushKinds) {
      expect(bushSpecies[kind].english.length).toBeGreaterThan(3);
      expect(bushSpecies[kind].russian).toMatch(/[А-Яа-яЁё]/);
      expect(bushSpecies[kind].asset).toMatch(/^shrub_0\d$/);
    }
  });

  it('assembles each bush from many leaning sprigs that fan outwards and stay inside its radius', () => {
    for (const kind of bushKinds) {
      const bush = planBush(kind, 10, -4, random(), heights[kind]);
      const species = bushSpecies[kind];
      expect(bush.sprigs.length).toBeGreaterThanOrEqual(species.sprigs[0]);
      expect(bush.sprigs.length).toBeLessThanOrEqual(species.sprigs[1]);
      expect(bush.radius).toBeGreaterThanOrEqual(species.radius[0]);
      expect(bush.radius).toBeLessThanOrEqual(species.radius[1]);
      expect(bush.height).toBeGreaterThan(1.2);
      for (const sprig of bush.sprigs) {
        expect(Math.hypot(sprig.base.x - 10, sprig.base.z + 4)).toBeLessThan(bush.radius * 0.31);
        const up = new THREE.Vector3(0, 1, 0).applyQuaternion(sprig.quaternion);
        expect(up.y).toBeGreaterThan(0.45);
        const outward = new THREE.Vector2(sprig.base.x - 10, sprig.base.z + 4);
        if (outward.length() > bush.radius * 0.1) expect(up.x * outward.x + up.z * outward.y).toBeGreaterThanOrEqual(-0.05);
      }
    }
  });

  it('places the requested number of every species without overlapping neighbours', () => {
    const bushes = planBushes(random(9), heights, {
      propose: (_kind, generator) => ({ x: (generator() - 0.5) * 160, z: (generator() - 0.5) * 160 }),
      accept: () => true,
    });
    for (const kind of bushKinds) expect(bushes.filter(bush => bush.kind === kind)).toHaveLength(bushSpecies[kind].count);
    for (const [index, bush] of bushes.entries()) for (const other of bushes.slice(index + 1)) {
      expect(Math.hypot(bush.x - other.x, bush.z - other.z)).toBeGreaterThan((bush.radius + other.radius) * 0.85);
    }
  });

  it('thins the sprigs of distant bushes and keeps only a sparse handful beyond the detailed range', () => {
    const bush = planBush('hazel', 0, 60, random(), heights.hazel);
    const geometry = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    const model: BushModel = { geometries: heights.hazel.map(() => geometry), heights: heights.hazel, material: new THREE.MeshBasicMaterial() };
    const empty = { geometries: [geometry], heights: [1], material: model.material };
    const layer = new BushLayer(new THREE.Scene(), [bush], { hazel: model, blackthorn: empty, willow: empty }, () => 0);
    layer.cull(new THREE.Vector3(0, 0, 50), false);
    expect(layer.instanceCount).toBe(bush.sprigs.length);
    layer.cull(new THREE.Vector3(0, 0, 0), false);
    expect(layer.instanceCount).toBeGreaterThan(0);
    expect(layer.instanceCount).toBeLessThan(bush.sprigs.length * 0.5);
    const near = layer.instanceCount;
    layer.cull(new THREE.Vector3(0, 0, -40), false);
    expect(layer.instanceCount).toBeGreaterThan(0);
    expect(layer.instanceCount).toBeLessThan(near);
    const scene = layer['scene'] as THREE.Scene;
    scene.fog = new THREE.FogExp2('#ffffff', 0.009);
    layer.cull(new THREE.Vector3(0, 0, -400), false);
    expect(layer.instanceCount).toBe(0);
    scene.fog.density = 0.0014;
    layer.cull(new THREE.Vector3(0, 0, -400), false);
    expect(layer.instanceCount).toBeGreaterThan(0);
  });

  it('makes a light far sprig from a fifth of the leaf clusters, grown about their own middles', () => {
    const clusters = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(index => new THREE.PlaneGeometry(1, 1).translate(index * 3, 0, 0));
    const merged = new THREE.BufferGeometry(), positions: number[] = [], indices: number[] = [];
    for (const cluster of clusters) { const offset = positions.length / 3; positions.push(...cluster.getAttribute('position').array); indices.push(...Array.from(cluster.index!.array, corner => corner + offset)); }
    merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); merged.setIndex(indices);
    const far = farSprig(merged, 5, 2);
    expect(far.index!.count).toBe(indices.length / 5);
    far.computeBoundingBox(); merged.computeBoundingBox();
    expect(far.boundingBox!.max.y).toBeCloseTo(1);
    expect(merged.index!.count).toBe(indices.length);
  });

  it('finds the bush that covers a point', () => {
    const bush = planBush('blackthorn', 3, 3, random(), heights.blackthorn);
    expect(bushAt([bush], 3.2, 3, 1)).toBe(bush);
    expect(bushAt([bush], 3 + bush.radius * 0.9, 3, 0.7)).toBeUndefined();
  });
});

describe('animals resting in bushes', () => {
  function restingHare(world: ForestWorld, bush: Bush): AnimalInstance {
    const mesh = new THREE.Group(); mesh.position.set(bush.x, groundHeight(bush.x, bush.z), bush.z);
    const hare: AnimalInstance = { kind: 'hare', mesh, mood: 'idle', direction: new THREE.Vector3(1, 0, 0), phase: 0, home: mesh.position.clone(), resting: bush };
    world.wildlife.push(hare); return hare;
  }

  it('lie low while undisturbed and stand up and bolt when the player comes close', () => {
    const world = new ForestWorld(), bush = planBush('blackthorn', 0, 40, random(), heights.blackthorn);
    world.bushes.push(bush);
    const hare = restingHare(world, bush);
    for (let frame = 0; frame < 60; frame++) world.update(1 / 60, new THREE.Vector3(0, 1.7, 80));
    expect(hare.mesh.scale.y).toBeLessThan(0.8); expect(hare.resting).toBe(bush);
    const camera = new THREE.Vector3(0, 1.7, 36);
    let bolted = false;
    for (let frame = 0; frame < 600 && !bolted; frame++) { world.update(1 / 60, camera); bolted = hare.mood === 'fleeing'; }
    for (let frame = 0; frame < 60; frame++) world.update(1 / 60, camera);
    expect(bolted).toBe(true); expect(hare.resting).toBeUndefined();
    expect(hare.mesh.scale.y).toBeGreaterThan(0.95); expect(world.discoveries.individuals.has(hare)).toBe(true);
    world.physics.free();
  });

  it('settle down again when they run into a bush and feel safe', () => {
    const world = new ForestWorld(), bush = planBush('hazel', 0, 48, random(), heights.hazel);
    world.bushes.push(bush);
    const hare = restingHare(world, bush); hare.resting = undefined;
    hare.mood = 'fleeing'; hare.mesh.position.set(bush.x, groundHeight(bush.x, bush.z), bush.z);
    world.update(1 / 60, new THREE.Vector3(0, 1.7, 48 + 40));
    expect(hare.mood).toBe('idle'); expect(hare.resting).toBe(bush);
    world.physics.free();
  });

  it('start new walks hidden in different bushes without sharing one bush', () => {
    const world = new ForestWorld(), generator = random(3);
    for (let index = 0; index < 12; index++) world.bushes.push(planBush(bushKinds[index % 3], -60 + index * 10, 60, generator, heights[bushKinds[index % 3]]));
    for (let index = 0; index < 6; index++) { const hare = restingHare(world, world.bushes[0]); hare.resting = undefined; }
    world.resetWildlife();
    const first = world.wildlife.filter(animal => animal.resting).map(animal => animal.resting);
    expect(first.length).toBeGreaterThan(0); expect(new Set(first).size).toBe(first.length);
    for (const animal of world.wildlife.filter(item => item.resting)) expect(Math.hypot(animal.mesh.position.x - animal.resting!.x, animal.mesh.position.z - animal.resting!.z)).toBeLessThan(animal.resting!.radius * 0.2);
    world.resetWildlife();
    expect(world.wildlife.filter(animal => animal.resting).length).toBeGreaterThan(0);
    world.physics.free();
  });
});
