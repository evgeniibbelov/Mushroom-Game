import { describe, expect, it } from 'vitest';
import { createSavannaQuad, savannaQuadInfo, savannaQuadKinds, savannaQuadsReady, savannaSpecs } from './savanna-photo';

describe('savanna quadrupeds', () => {
  it('lists every kind with sane real-world sizes', () => {
    expect(savannaQuadKinds.length).toBeGreaterThanOrEqual(28);
    for (const kind of savannaQuadKinds) {
      const info = savannaQuadInfo[kind];
      expect(info.shoulder, kind).toBeGreaterThan(0.15);
      expect(info.shoulder, kind).toBeLessThan(3.5);
      expect(info.headHeight, kind).toBeGreaterThanOrEqual(info.shoulder * 0.95);
      expect(info.length, kind).toBeGreaterThan(0.25);
    }
    expect(savannaQuadInfo.giraffe.headHeight).toBeCloseTo(4.7, 1);
    expect(savannaQuadInfo.elephant.shoulder).toBeCloseTo(3.1, 1);
  });
  it('has a consistent skeleton spec for every mesh', () => {
    for (const [name, spec] of Object.entries(savannaSpecs)) {
      expect(spec.url, name).toContain(`/assets/savanna/${name}.glb`);
      expect(spec.kneeY, name).toBeLessThan(spec.hipY);
      expect(spec.hipY, name).toBeLessThan(spec.back);
      expect(spec.front[1], name).toBeGreaterThan(spec.hind[1]);
      expect(spec.headTip[2], name).toBeGreaterThan(spec.neckBase[2]);
    }
  });
  it('creates nothing before the meshes are loaded', () => {
    expect(savannaQuadsReady()).toBe(false);
    expect(createSavannaQuad('lion')).toBeUndefined();
  });
});
