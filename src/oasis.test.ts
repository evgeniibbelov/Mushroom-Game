import { describe, expect, it } from 'vitest';
import { desert, desertAmount } from './desert';
import { drinkingSpot, oasis, oasisColliders, oasisCounts, oasisDepth, oasisDrop, oasisField, oasisFlat, oasisPoint, planOasis, trough, troughDistance, well } from './oasis';

const random = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

describe('the oasis', () => {
  it('lies on open sand well away from the forest, the savanna and the mountain', () => {
    for (let angle = 0; angle < 6.3; angle += 0.4) for (const reach of [20, 35]) {
      const x = oasis.x + Math.cos(angle) * reach, z = oasis.z + Math.sin(angle) * reach;
      expect(desertAmount(x, z)).toBeGreaterThan(0.95);
    }
    expect(oasis.x - oasis.rx).toBeGreaterThan(desert.x0 + 60); expect(oasis.x + oasis.rx).toBeLessThan(desert.x1 - 40);
  });
  it('digs a pond whose water stands at the shore and levels the dunes round it', () => {
    expect(oasisField(oasis.x, oasis.z)).toBeLessThan(0.1);
    expect(oasisDepth(oasis.x, oasis.z)).toBeGreaterThan(oasisDrop + 0.6);
    expect(oasisDepth(oasis.x + 60, oasis.z)).toBe(0);
    expect(oasisFlat(oasis.x, oasis.z)).toBe(1); expect(oasisFlat(oasis.x + 60, oasis.z)).toBe(0);
    const shore = oasisPoint(0.3, 1); expect(oasisField(shore.x, shore.z)).toBeCloseTo(1, 1);
  });
  it('keeps the well, trough and trees dry and apart', () => {
    for (const thing of [well, trough]) expect(oasisField(thing.x, thing.z)).toBeGreaterThan(1.3);
    expect(Math.hypot(well.x - trough.x, well.z - trough.z)).toBeGreaterThan(2);
    const sites = planOasis(() => 0, random(3));
    for (const kind of Object.keys(oasisCounts) as (keyof typeof oasisCounts)[]) expect(sites.filter(site => site.kind === kind).length).toBeGreaterThanOrEqual(Math.floor(oasisCounts[kind] * 0.6));
    for (const site of sites) if (site.kind !== 'reed') expect(oasisField(site.x, site.z)).toBeGreaterThan(1.05);
    const solid = oasisColliders(sites);
    for (const item of solid) expect(oasisField(item.x, item.z)).toBeGreaterThan(1.05);
  });
  it('leaves a bank where animals can reach the water', () => {
    const sites = planOasis(() => 0, random(5)), solid = oasisColliders(sites), next = random(9);
    for (let index = 0; index < 40; index++) {
      const spot = drinkingSpot(next);
      // A spot beside the trough stands clear of it, a body's length from the log; the rest lie on the pond's own bank.
      if (spot.trough) { expect(troughDistance(spot.x, spot.z)).toBeGreaterThan(1.3); expect(troughDistance(spot.x, spot.z)).toBeLessThan(2); continue; }
      expect(oasisField(spot.x, spot.z)).toBeGreaterThan(1.04); expect(oasisField(spot.x, spot.z)).toBeLessThan(1.5);
      expect(solid.some(item => Math.hypot(spot.x - item.x, spot.z - item.z) < item.r + 0.5)).toBe(false);
      expect(sites.some(site => site.kind === 'reed' && Math.hypot(site.x - spot.x, site.z - spot.z) < 1)).toBe(false);
    }
  });
});
