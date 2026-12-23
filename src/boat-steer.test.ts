import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { Boat as BoatType } from './boat';
import { Rod, lakeFish } from './fishing';
import { lake, lakeLevel } from './lake';

let Boat: typeof BoatType;
beforeAll(async () => {
  // The boat paints its planks on a canvas: a stand-in that draws nothing is enough here.
  (globalThis as any).document ??= { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, set src(_value: string) {} }), createElement: () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: (_t, key) => key === 'createLinearGradient' || key === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}, set: () => true }) }) };
  ({ Boat } = await import('./boat'));
});

describe('rowing and the line', () => {
  it('rows along its own heading and turns with A and D, whichever way the walker looks', () => {
    const boat = new Boat(), heading = boat.heading, x = boat.x, z = boat.z;
    let turned = 0;
    for (let index = 0; index < 60; index++) turned += boat.update(1 / 30, { forward: 0, turn: 1 });
    expect(turned).toBeLessThan(-0.2); expect(boat.heading).toBeCloseTo(heading + turned, 6);
    const before = boat.heading;
    for (let index = 0; index < 30; index++) boat.update(1 / 30, { forward: 0, turn: 0 });
    for (let index = 0; index < 90; index++) boat.update(1 / 30, { forward: 1, turn: 0 });
    const moved = Math.atan2(-(boat.x - x), -(boat.z - z));
    expect(Math.hypot(boat.x - x, boat.z - z)).toBeGreaterThan(1);
    expect(Math.abs(Math.atan2(Math.sin(moved - before), Math.cos(moved - before)))).toBeLessThan(0.35);
  });
  it('lays a line to the water astern over the gunwale instead of through the hull', () => {
    const boat = new Boat(); boat.update(0, null); boat.group.updateMatrixWorld();
    const tip = boat.group.localToWorld(new THREE.Vector3(0.3, 1.6, -0.9)), astern = boat.group.localToWorld(new THREE.Vector3(0, 0, 4.2)); astern.y = lakeLevel;
    const rest = boat.lineRest(tip, astern, 0.1)!;
    expect(rest).not.toBeNull();
    const local = boat.group.worldToLocal(rest.clone());
    expect(local.z).toBeGreaterThan(2); expect(local.y).toBeGreaterThan(0.4);
    // Straight out over the bow from high up, the line clears the hull.
    const ahead = boat.group.localToWorld(new THREE.Vector3(0, 0, -12)); ahead.y = lakeLevel;
    expect(boat.lineRest(boat.group.localToWorld(new THREE.Vector3(0, 2.4, -2)), ahead, 0.05)).toBeNull();
    // A float the boat has run over is pushed out to the side.
    const float = { x: boat.x, z: boat.z }; boat.keepClear(float);
    expect(Math.hypot(float.x - boat.x, float.z - boat.z)).toBeGreaterThan(0.9);
  });
  it('draws the lure back to where the boat is now, and tows it when the boat rows away', () => {
    const rod = new Rod({ ripple: () => {}, splash: () => {}, random: () => 0.99, available: () => false });
    rod.take(); rod.select('spinning');
    const haunt = lakeFish[0].haunts[0], from = { x: lake.x + haunt.dx, y: lakeLevel + 1.3, z: lake.z + haunt.dz + 8 };
    expect(rod.cast(from, { x: 0, y: -0.06, z: -0.998 })).toBe(true);
    for (let index = 0; index < 30; index++) rod.update(1 / 30);
    expect(rod.state).toBe('waiting');
    // The boat moves 6 metres east: the lure now heads for the boat, not the spot of the cast.
    rod.anchor.x = from.x + 6;
    for (let index = 0; index < 60; index++) rod.update(1 / 30);
    expect(rod.bobber.x).toBeGreaterThan(from.x + 0.3);
    expect(Math.hypot(rod.bobber.x - rod.anchor.x, rod.bobber.z - rod.anchor.z)).toBeLessThanOrEqual(rod.lineLength + 1e-6);
  });
});
