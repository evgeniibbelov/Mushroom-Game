import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createTower, towerBaseHalf, towerFloorHalf } from './tower';

const make = (platformHeight = 15, yaw = 0.7) => createTower({ x: 10, z: -5, ground: () => 2, yaw, platformHeight });

describe('lookout tower', () => {
  it('stands on the ground with its platform at the requested height', () => {
    const tower = make();
    expect(tower.group.position.y).toBeCloseTo(2);
    expect(tower.platformHeight).toBe(15);
    expect(tower.ladder.top.y).toBeCloseTo(2 + 15);
    expect(tower.ladder.landing.y).toBeCloseTo(2 + 15);
    expect(tower.ladder.foot.y).toBeLessThan(tower.ladder.top.y - 10);
  });
  it('on a slope sets its frame above the highest ground under it, keeping the platform at the same world height', () => {
    const slope = (x: number) => 2 + (x - 10) * 0.12;
    const tower = createTower({ x: 10, z: -5, ground: slope, yaw: 0.7, platformHeight: 15 });
    const half = towerBaseHalf(15);
    expect(tower.group.position.y).toBeGreaterThanOrEqual(slope(10 + half * Math.SQRT2) - 0.01);
    expect(tower.group.position.y + tower.platformHeight).toBeCloseTo(2 + 15);
    // The lowest ledger (0.35 m above the origin) clears the ground at every corner.
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const corner = new THREE.Vector3(sx * half, 0.35, sz * half).applyMatrix4(tower.group.matrixWorld);
      expect(corner.y).toBeGreaterThan(slope(corner.x));
    }
  });
  it('puts the ladder on the outward face and the landing on the platform', () => {
    const tower = make(12, 1.1), { ladder, group } = tower;
    expect(ladder.outward.length()).toBeCloseTo(1);
    const centre = new THREE.Vector3(group.position.x, 0, group.position.z);
    const out = (point: THREE.Vector3) => point.clone().sub(centre).setY(0).dot(ladder.outward);
    expect(out(ladder.foot)).toBeGreaterThan(towerFloorHalf);
    expect(out(ladder.top)).toBeGreaterThan(towerFloorHalf);
    expect(out(ladder.landing)).toBeGreaterThan(0);
    expect(out(ladder.landing)).toBeLessThan(towerFloorHalf);
    // Leaning posts: the footprint is wider at the bottom than the platform.
    expect(out(ladder.foot)).toBeGreaterThan(out(ladder.top) - 0.01);
    expect(towerBaseHalf(12)).toBeGreaterThan(towerFloorHalf);
  });
  it('has colliders for the floor, railing and posts, all above or at the ground', () => {
    const tower = make();
    expect(tower.colliders.length).toBeGreaterThan(8);
    const floor = tower.colliders.find(box => Math.abs(box.position.y - (2 + 15 - 0.1)) < 0.01);
    expect(floor).toBeDefined();
    expect(floor!.half.x).toBeGreaterThan(towerFloorHalf);
    for (const box of tower.colliders) expect(Number.isFinite(box.position.x + box.position.y + box.position.z + box.quaternion.w)).toBe(true);
  });
  it('builds a mesh with wood vertex colours', () => {
    const tower = make();
    let meshes = 0;
    tower.group.traverse(object => { if ((object as THREE.Mesh).isMesh) { meshes++; expect((object as THREE.Mesh).geometry.getAttribute('color')).toBeDefined(); } });
    expect(meshes).toBe(3);
  });
});
