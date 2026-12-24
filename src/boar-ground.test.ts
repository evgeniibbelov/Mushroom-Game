import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { ForestWorld, groundHeight } from './world';
import { mountain } from './mountain';
import type { AnimalInstance } from './wildlife';

beforeAll(async () => { await RAPIER.init(); });

const steepness = (x: number, z: number) => Math.max(Math.abs(groundHeight(x + 0.5, z) - groundHeight(x - 0.5, z)), Math.abs(groundHeight(x, z + 0.5) - groundHeight(x, z - 0.5)));

describe('boars keep to level ground', () => {
  it('starts every boar where the sow and her piglets stand level', () => {
    const world = new ForestWorld() as unknown as { animalLocation: (kind: string, random: () => number) => { x: number; z: number }; physics: { free(): void } };
    let seed = 7; const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let index = 0; index < 40; index++) {
      const { x, z } = world.animalLocation('wild-boar', random);
      for (const [dx, dz] of [[0, 0], [1.1, 0], [-1.1, 0], [0, 1.1], [0, -1.1]]) expect(steepness(x + dx, z + dz)).toBeLessThanOrEqual(0.2);
    }
    world.physics.free();
  });

  it('never lets a wandering boar climb onto a bank that would bury its legs', () => {
    // A level spot at the foot of the mountain, with steeper ground close by.
    let start: THREE.Vector3 | undefined;
    for (let reach = 110; reach < 220 && !start; reach += 0.5) for (let angle = 0; angle < Math.PI * 2 && !start; angle += 0.1) {
      const x = mountain.x + Math.cos(angle) * reach, z = mountain.z + Math.sin(angle) * reach;
      if (steepness(x, z) < 0.1 && [2, 3, 4].some(d => steepness(x + Math.cos(angle) * -d, z + Math.sin(angle) * -d) > 0.35)) start = new THREE.Vector3(x, groundHeight(x, z), z);
    }
    expect(start).toBeDefined();
    const world = new ForestWorld(), mesh = new THREE.Group(); mesh.position.copy(start!);
    const boar: AnimalInstance = { kind: 'wild-boar', mesh, mood: 'idle', direction: new THREE.Vector3(1, 0, 0), phase: 0, home: start!.clone() };
    world.wildlife.push(boar);
    const camera = new THREE.Vector3(start!.x + 60, 1.7, start!.z + 60);
    let worst = 0, roamed = 0;
    for (let frame = 0; frame < 3600; frame++) { world.update(1 / 20, camera); worst = Math.max(worst, steepness(mesh.position.x, mesh.position.z)); roamed = Math.max(roamed, mesh.position.distanceTo(start!)); }
    expect(roamed).toBeGreaterThan(2);
    expect(worst).toBeLessThanOrEqual(0.2);
    world.physics.free();
  });
});
