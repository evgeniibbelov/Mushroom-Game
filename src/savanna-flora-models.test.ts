import { describe, expect, it } from 'vitest';
import { createAcaciaGeometry, createBaobabGeometry, createScrubGeometry } from './savanna-flora-models';
import { planSavannaSites, treeSpecs } from './savanna-flora';

const box = (geometry: ReturnType<typeof createAcaciaGeometry>) => { geometry.computeBoundingBox(); return geometry.boundingBox!; };

describe('procedural savanna plants', () => {
  it('stand on the ground and are about as tall as their spec says', () => {
    const acacia = box(createAcaciaGeometry()), baobab = box(createBaobabGeometry()), scrub = box(createScrubGeometry());
    expect(acacia.min.y).toBeGreaterThan(-0.1); expect(acacia.max.y).toBeGreaterThan(treeSpecs.acacia.height * 0.8); expect(acacia.max.y).toBeLessThan(treeSpecs.acacia.height * 1.25);
    expect(baobab.max.y).toBeGreaterThan(treeSpecs.baobab.height * 0.7); expect(baobab.max.y).toBeLessThan(treeSpecs.baobab.height * 1.25);
    expect(baobab.max.x - baobab.min.x).toBeGreaterThan(0.7);
    expect(scrub.min.y).toBeGreaterThan(-0.1); expect(scrub.max.y).toBeGreaterThan(0.6);
  });
  it('adds a dense low grass beside the tall grass', () => {
    const sites = planSavannaSites(() => 0);
    expect(sites.filter(site => site.kind === 'grassLow').length).toBeGreaterThan(20000);
    const tall = sites.filter(site => site.kind === 'grass'), low = sites.filter(site => site.kind === 'grassLow');
    expect(Math.max(...low.map(site => site.scale))).toBeLessThan(Math.min(...tall.map(site => site.scale)));
  });
});
