import { describe, expect, it } from 'vitest';
import { binocularsMaxZoom, binocularsMinZoom, binocularsSensitivity, binocularsSpot, magnifiedFov } from './binoculars';

describe('binoculars', () => {
  it('narrow the field of view in proportion to the magnification', () => {
    expect(magnifiedFov(60, 1)).toBeCloseTo(60, 5);
    expect(magnifiedFov(60, 8)).toBeLessThan(9);
    expect(magnifiedFov(60, binocularsMaxZoom)).toBeLessThan(magnifiedFov(60, binocularsMinZoom));
  });
  it('slow the look-around speed as the magnification grows', () => {
    expect(binocularsSensitivity(16)).toBeLessThan(binocularsSensitivity(4));
  });
  it('lie on the rail wall that faces the target, never on the ladder side', () => {
    const toward = (x: number, z: number) => binocularsSpot(1.15, 1.02, { x, z });
    expect(toward(10, 0).x).toBeGreaterThan(1);
    expect(toward(-10, 0).x).toBeLessThan(-1);
    expect(toward(0, -10).z).toBeLessThan(-1);
    // Straight towards the ladder side: a side wall is used instead.
    expect(Math.abs(toward(0, 10).z) < 1.12 && (Math.abs(toward(0, 10).x) > 1 || toward(0, 10).z < -1)).toBe(true);
  });
});
