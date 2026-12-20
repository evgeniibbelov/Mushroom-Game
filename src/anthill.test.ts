import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { AntHill, planAntTrails } from './anthill';

function lcg(seed: number) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const ground = (x: number, z: number) => Math.sin(x * 0.2) * 0.1 + Math.cos(z * 0.2) * 0.1;
const site = { x: 10, y: ground(10, 5), z: 5, radius: 1.25, height: 0.85, treeAngle: Math.PI };
// A tree stands west of the mound and another 6 m east.
const blocked = (x: number, z: number) => Math.hypot(x - 8.4, z - 5) < 0.5 || Math.hypot(x - 16, z - 5) < 0.5;

describe('ant hill', () => {
  it('plans trails away from the tree and around obstacles', () => {
    const trails = planAntTrails(site, { ground, blocked }, lcg(5));
    expect(trails.length).toBeGreaterThanOrEqual(4);
    for (const trail of trails) for (const point of trail.points) { expect(blocked(point.x, point.z)).toBe(false); expect(Number.isFinite(point.y)).toBe(true); }
  });
  it('keeps hundreds of ants moving, carrying things both ways, and sleeps out of range', () => {
    const trails = planAntTrails(site, { ground, blocked }, lcg(5));
    const hill = new AntHill(new THREE.Scene(), site, trails, ground, lcg(9));
    const near = new THREE.Vector3(12, 1.6, 8);
    hill.update(0.05, near);
    expect(hill.ants.count).toBeGreaterThan(300);
    const before = Array.from(hill.ants.instanceMatrix.array.slice(0, 16 * 40));
    let seenLoads = new Set<number>();
    for (let step = 0; step < 20 * 90; step++) { hill.update(0.05, near); hill.loads.forEach((mesh, index) => { if (index && mesh.count > 0) seenLoads.add(index); }); }
    const after = Array.from(hill.ants.instanceMatrix.array.slice(0, 16 * 40));
    expect(after.some((v, i) => Math.abs(v - before[i]) > 0.05)).toBe(true);
    expect(after.every(Number.isFinite)).toBe(true);
    expect([...seenLoads].sort()).toEqual([1, 2, 3, 4, 5]);
    hill.update(0.05, new THREE.Vector3(300, 1.6, 300));
    expect(hill.ants.count).toBe(0);
  });
});
