import { beforeAll, describe, expect, it } from 'vitest';

// The hand builds canvas textures; a no-op context is enough for geometry maths.
beforeAll(() => {
  (globalThis as any).document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, set src(_value: string) {} }), createElement: () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: (_t, key) => key === 'createLinearGradient' || key === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}, set: () => true }) }) };
});

describe('hand grip', () => {
  it('closes every finger onto the stem for thin, thick and tapered stems', async () => {
    const { HandRig } = await import('./hand');
    const rig = new HandRig();
    for (const radii of [[0.009, 0.009, 0.009, 0.009], [0.0127, 0.0127, 0.0127, 0.0127], [0.025, 0.025, 0.025, 0.025], [0.044, 0.044, 0.044, 0.044], [0.033, 0.03, 0.026, 0.022]]) {
      rig.setStem(radii);
      for (const gap of rig.tipGaps(radii)) {
        expect(gap).toBeLessThan(0.0015);
        expect(gap).toBeGreaterThan(-0.004);
      }
    }
  });
});
