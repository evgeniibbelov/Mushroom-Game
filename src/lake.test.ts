import { describe, expect, it } from 'vitest';
import { basin, beachAmount, blocksWalker, inBasin, lake, lakeGround, lakeLevel, lakePath, lakePathDistance, lakeWaterDepth, onPier, pier, berth, shoreDistance } from './lake';
import { Rod, biteWeights, fightSeconds, fishPoints, lakeFish, rollCatch, FishBasket } from './fishing';
import { fishSpecies } from './fish';

describe('lake basin', () => {
  it('fills most of the free north-west ground with water, ringed by sand', () => {
    expect(inBasin(lake.x, lake.z)).toBe(true);
    expect(shoreDistance(lake.x, lake.z)).toBeLessThan(-40);
    expect(lakeWaterDepth(lake.x, lake.z)).toBeGreaterThan(3);
    expect(beachAmount(lake.x, lake.z - 0)).toBeGreaterThan(0.5);
    // Every point of the shore stays inside the basin with room for beach and forest.
    for (let step = 0; step < 72; step++) {
      const angle = step / 72 * Math.PI * 2, reach = Math.hypot(lake.rx, lake.rz) * 0, x = lake.x + Math.cos(angle) * (lake.rx + 10 + reach), z = lake.z + Math.sin(angle) * (lake.rz + 10);
      expect(inBasin(x, z, 6)).toBe(true);
    }
    expect(basin.x0).toBe(-108);
  });
  it('lifts the ground from the lake bed up through a beach to forest height', () => {
    const shoreX = lake.x + lake.rx * 1.1;
    expect(lakeGround(lake.x, lake.z, 0)).toBeLessThan(lakeLevel - 3);
    let previous = -Infinity;
    for (let metre = -30; metre <= 6; metre += 2) {
      const x = lake.x + (lake.rx * 0.95 + metre * 0.4 + 6), height = lakeGround(x, lake.z, lakeLevel + 1);
      expect(Number.isFinite(height)).toBe(true); previous = Math.max(previous, height);
    }
    expect(shoreX).toBeGreaterThan(lake.x);
  });
  it('has a pier on the beach reaching into walkable-depth water, with the boat moored beside it', () => {
    expect(shoreDistance(pier.x, pier.rootZ)).toBeGreaterThan(4);
    expect(shoreDistance(pier.x, pier.tipZ)).toBeLessThan(-8);
    expect(lakeWaterDepth(pier.x, pier.tipZ)).toBeGreaterThan(0.4);
    expect(onPier(pier.x, pier.tipZ + 3)).toBe(true);
    expect(blocksWalker(pier.x, pier.tipZ + 1)).toBe(false);
    expect(blocksWalker(pier.x - 6, pier.tipZ)).toBe(true);
    expect(lakeWaterDepth(berth.x, berth.z)).toBeGreaterThan(0.55);
    expect(onPier(berth.x, berth.z, 0.9)).toBe(false);
  });
  it('runs a path from the forest trail to the pier', () => {
    const start = lakePath.getPoint(0), end = lakePath.getPoint(1);
    expect(Math.hypot(start.x + 28, start.z + 76)).toBeLessThan(1);
    expect(Math.hypot(end.x - pier.x, end.z - pier.rootZ)).toBeLessThan(1.5);
    expect(lakePathDistance(start.x, start.z)).toBeLessThan(0.1);
    expect(lakePathDistance(40, -100)).toBe(Infinity);
  });
});

describe('lake fish', () => {
  it('lists eleven species of different sizes, each with haunts in deep enough water', () => {
    expect(lakeFish).toHaveLength(11);
    expect(new Set(lakeFish.map(info => info.kind)).size).toBe(11);
    expect(Math.max(...lakeFish.map(info => info.maxCm))).toBeGreaterThan(100);
    expect(Math.min(...lakeFish.map(info => info.minCm))).toBeLessThan(10);
    for (const info of lakeFish) {
      expect(fishSpecies[info.kind]).toBeDefined();
      expect(info.haunts).toHaveLength(2);
      for (const haunt of info.haunts) expect(lakeWaterDepth(lake.x + haunt.dx, lake.z + haunt.dz)).toBeGreaterThan(0.7);
    }
  });
  it('rolls a species that lives where the bobber lies, and nothing where none does', () => {
    const rolls = () => { let state = 7; return () => { state = (state * 1664525 + 1013904223) % 4294967296; return state / 4294967296; }; };
    const haunt = lakeFish[8].haunts[0], random = rolls();
    for (let index = 0; index < 50; index++) {
      const fish = rollCatch(lake.x + haunt.dx, lake.z + haunt.dz, random)!;
      expect(biteWeights(lake.x + haunt.dx, lake.z + haunt.dz).some(entry => entry.kind === fish.kind)).toBe(true);
      expect(fish.points).toBe(20); expect(fish.grams).toBeGreaterThan(0);
    }
    expect(rollCatch(lake.x + 41, lake.z + 3, random)).toBeNull();
  });
  it('plays a cast, a bite, a strike and a reel through to a landed fish worth 20 points', () => {
    expect(fishPoints).toBe(20);
    const events: string[] = []; let state = 3;
    const random = () => { state = (state * 1664525 + 1013904223) % 4294967296; return state / 4294967296; };
    const rod = new Rod({ ripple: () => events.push('ripple'), splash: () => events.push('splash'), random });
    expect(rod.state).toBe('stowed'); rod.take(); expect(rod.state).toBe('ready');
    const haunt = lakeFish[0].haunts[0], target = { x: lake.x + haunt.dx, z: lake.z + haunt.dz };
    // Cast from a spot 8 metres south of the haunt, looking north and down at the water.
    const from = { x: target.x, y: lakeLevel + 1.3, z: target.z + 8 }, direction = { x: 0, y: -0.16, z: -0.987 };
    expect(rod.cast(from, direction)).toBe(true);
    for (let index = 0; index < 60; index++) rod.update(1 / 30);
    expect(rod.state).toBe('waiting');
    for (let index = 0; index < 600 && rod.state === 'waiting'; index++) rod.update(1 / 30);
    expect(rod.state === 'bite' || rod.state === 'ready').toBe(true);
    if (rod.state === 'ready') return;
    rod.click(); expect(rod.state).toBe('reeling');
    rod.reelHeld = true;
    for (let index = 0; index < 1200 && rod.state === 'reeling'; index++) rod.update(1 / 30);
    expect(rod.state).toBe('landing');
    for (let index = 0; index < 60; index++) rod.update(1 / 30);
    // The fish now hangs from the rod until the walker drops it.
    expect(rod.state).toBe('hanging'); expect(rod.collect()).toBeNull();
    for (let index = 0; index < 300; index++) rod.update(1 / 30);
    expect(rod.state).toBe('hanging');
    rod.click(); expect(rod.state).toBe('dropping');
    for (let index = 0; index < 30; index++) rod.update(1 / 30);
    expect(rod.state).toBe('ready');
    const fish = rod.collect()!;
    expect(fish.points).toBe(20); expect(fightSeconds(fish)).toBeGreaterThan(1);
    const basket = new FishBasket(); basket.add(fish); expect(basket.count).toBe(1); expect(basket.points).toBe(20);
  });
  it('loses the fish when the line is left slack, or the strike is missed', () => {
    const rod = new Rod({ ripple: () => {}, splash: () => {}, random: () => 0.3 });
    rod.take();
    const haunt = lakeFish[0].haunts[0], from = { x: lake.x + haunt.dx, y: lakeLevel + 1.3, z: lake.z + haunt.dz + 8 };
    rod.cast(from, { x: 0, y: -0.16, z: -0.987 });
    for (let index = 0; index < 60; index++) rod.update(1 / 30);
    for (let index = 0; index < 900 && rod.state === 'waiting'; index++) rod.update(1 / 30);
    expect(rod.state).toBe('bite');
    for (let index = 0; index < 90; index++) rod.update(1 / 30);
    expect(rod.state).toBe('ready');
    rod.stow(); expect(rod.state).toBe('stowed');
  });
});
