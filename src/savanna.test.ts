import { describe, expect, it } from 'vitest';
import { desert, desertAmount } from './desert';
import { holeField, inSavannaRect, savanna, savannaAmount, savannaRelief, termiteField, waterholes, waterLevel } from './savanna';
import { planSavannaSites } from './savanna-flora';
import { clampToWorld, groundHeight, inWorld } from './world';

describe('savanna', () => {
  it('joins the desert on its east edge and is 300 m wide and as tall as the original map', () => {
    expect(savanna.x0).toBe(desert.x1);
    expect(savanna.x1 - savanna.x0).toBe(300);
    expect(savanna.z1).toBe(108);
    expect(savanna.z0).toBeLessThan(-300);
  });
  it('is part of the walkable world and clamps walkers back into it', () => {
    expect(inWorld(savanna.x0 + 150, 40)).toBe(true);
    expect(inWorld(savanna.x1 + 20, 40)).toBe(false);
    const edge = clampToWorld(savanna.x1 + 50, 40, 2);
    expect(edge.x).toBeLessThanOrEqual(savanna.x1 - 2);
  });
  it('has a winding, soft border: dunes in the west, pure savanna in the east, and the line is not straight', () => {
    expect(savannaAmount(desert.x1 - 80, 0)).toBe(0);
    expect(savannaAmount(savanna.x0 + 80, 0)).toBe(1);
    const crossings = [-80, -40, 0, 40, 80].map(z => { let x = desert.x1 - 80; while (savannaAmount(x, z) < 0.5) x += 0.5; return x; });
    expect(Math.max(...crossings) - Math.min(...crossings)).toBeGreaterThan(8);
    expect(desertAmount(savanna.x0 + 80, 0)).toBe(0);
  });
  it('digs each water hole below the waterline inside the shore and keeps the bank above it', () => {
    for (const hole of waterholes) {
      expect(savannaRelief(hole.x, hole.z)).toBeLessThan(waterLevel - 1);
      expect(holeField(hole.x, hole.z, hole)).toBeLessThan(0.1);
      expect(groundHeight(hole.x + hole.rx * 2.6, hole.z)).toBeGreaterThan(waterLevel);
    }
  });
  it('plants acacias, baobabs, scrub, grass and rocks on dry ground only', () => {
    const sites = planSavannaSites(() => 0);
    const count = (kind: string) => sites.filter(site => site.kind === kind).length;
    expect(count('baobab')).toBeGreaterThan(8);
    expect(count('acacia')).toBeGreaterThan(60);
    expect(count('grass')).toBeGreaterThan(20000);
    for (const site of sites) {
      expect(inSavannaRect(site.x, site.z)).toBe(true);
      for (const hole of waterholes) expect(holeField(site.x, site.z, hole)).toBeGreaterThan(1);
      if (site.kind === 'baobab') expect(Math.hypot(site.x - termiteField.x, site.z - termiteField.z)).toBeGreaterThan(termiteField.radius);
      // No crown reaches over the water: trees keep their crown radius (about 1.3 x scale for acacias, 1.2 x for baobabs) plus 3 m from the shore.
      if (site.kind === 'acacia' || site.kind === 'baobab') for (const hole of waterholes) expect((holeField(site.x, site.z, hole) - 1) * Math.min(hole.rx, hole.rz)).toBeGreaterThan(site.scale * (site.kind === 'acacia' ? 1.3 : 1.2) + 2.9);
    }
  }, 60000);
});
