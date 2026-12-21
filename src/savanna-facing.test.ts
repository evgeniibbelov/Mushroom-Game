import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SavannaLife } from './savanna-life';
import type { SavannaField } from './savanna-life';
import { viewerFacingOffset } from './turning';

const gen = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const field: SavannaField = {
  ground: () => 0, walkable: () => true, spot: r => ({ x: r() * 100, z: r() * 100 }), holeAt: () => -1,
  shore: () => ({ x: 0, z: 0, face: 0 }), trees: [], mounds: [], waterSurface: () => 0, holes: [],
};
const o = () => new THREE.Group();
const stub = () => ({ rig: { type: 'croc' as const, jawClosed: 0, rig: { root: o(), body: o(), spine: [o()], jaw: o(), legs: [o()], length: 2, eyeHeight: 0.3 } }, root: new THREE.Group() });
const hooks = {
  advance: (animal: { warning?: unknown }, distance: number) => { if (distance < 60) animal.warning ??= { complete: false }; return false; },
  cry: () => undefined, flee: () => undefined, sound: () => undefined, discover: () => undefined, caught: () => undefined,
} as never;

describe('a group looking at the walker', () => {
  it('offsets are steady, distinct and within about 45 degrees', () => {
    const offsets = [0, 1, 2, 3, 4].map(i => viewerFacingOffset(i, 7));
    expect(new Set(offsets.map(v => v.toFixed(3))).size).toBe(5);
    offsets.forEach(v => expect(Math.abs(v)).toBeLessThanOrEqual(0.8));
    expect(offsets[0]).toBe(0);
  });
  it('five alert animals do not all face the same way', () => {
    const life = new SavannaLife(new THREE.Group(), field, gen(2), kind => (kind === 'zebra' || kind === 'zebra-foal' ? (stub() as never) : undefined));
    const group = life.groups.find(g => g.plan.members.zebra)!, members = group.members.slice(0, 5);
    const walker = new THREE.Vector3(group.x + 30, 0, group.z);
    members.forEach((c, i) => { c.x = group.x + i; c.z = group.z; });
    for (let t = 0; t < 10; t += 0.05) life.update(0.05, walker, hooks);
    const offsets = members.map(c => Math.atan2(Math.sin(c.heading - Math.atan2(walker.x - c.x, walker.z - c.z)), Math.cos(c.heading - Math.atan2(walker.x - c.x, walker.z - c.z))));
    expect(members.every(c => c.state === 'alert')).toBe(true);
    expect(new Set(offsets.map(v => v.toFixed(2))).size).toBe(5);
    offsets.forEach(v => expect(Math.abs(v)).toBeLessThan(0.85));
  });
});
