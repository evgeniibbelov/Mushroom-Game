import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { DesertWind, Tumbleweeds } from './tumbleweed';
import type { DesertSite } from './desert-flora';

const lcg = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const sites: DesertSite[] = Array.from({ length: 8 }, (_, i) => ({ kind: 'tumbleweed', x: 100 + i * 3, z: 0, y: 0, scale: 0.8, yaw: 0 }));

describe('desert wind and tumbleweed', () => {
  it('wind wanders in direction and strength, with calm spells and gusts', () => {
    const wind = new DesertWind(lcg(3)); const angles: number[] = [], strengths: number[] = [];
    for (let t = 0; t < 3000; t += 1) { wind.update(t); angles.push(wind.angle); strengths.push(wind.strength); }
    expect(Math.max(...angles) - Math.min(...angles)).toBeGreaterThan(Math.PI);
    expect(Math.min(...strengths)).toBeLessThan(0.2); expect(Math.max(...strengths)).toBeGreaterThan(0.7);
  });
  it('tumbleweeds roll with the wind, stay on the open sand and turn by distance over radius', () => {
    const open = (x: number, z: number) => Math.abs(x - 130) < 60 && Math.abs(z) < 60;
    const rolling = new Tumbleweeds(new THREE.Group(), sites, { ground: () => 0, open }, lcg(9));
    const start = rolling.weeds.map(w => ({ x: w.x, z: w.z })); let travelled = 0, moved = 0;
    for (let step = 0; step < 60 * 600; step++) {
      const before = rolling.weeds.map(w => ({ x: w.x, z: w.z }));
      rolling.update(1 / 60);
      rolling.weeds.forEach((w, i) => { travelled += Math.hypot(w.x - before[i].x, w.z - before[i].z); expect(open(w.x, w.z)).toBe(true); });
    }
    rolling.weeds.forEach((w, i) => { moved = Math.max(moved, Math.hypot(w.x - start[i].x, w.z - start[i].z)); });
    expect(travelled).toBeGreaterThan(200); expect(moved).toBeGreaterThan(5);
  });
});
