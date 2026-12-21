import { describe, expect, it } from 'vitest';
import { makeRandom, planNest, sampleTunnel } from './termite-interior';

const bounds = (y: number): [number, number] => { const w = 0.26 * (1 - 0.85 * y * y); return [0.3 - w, 0.3 + w]; };

describe('termite nest layout', () => {
  const nest = planNest(makeRandom(5), 0.6, bounds);
  it('has every kind of room and many passages', () => {
    for (const kind of ['royal', 'nursery', 'fungus', 'storage', 'cellar']) expect(nest.chambers.some(c => c.kind === kind)).toBe(true);
    expect(nest.tunnels.length).toBeGreaterThan(20);
    for (const kind of ['chimney', 'vent', 'forage', 'gallery']) expect(nest.tunnels.some(t => t.kind === kind)).toBe(true);
  });
  it('is not mirror-symmetric and keeps passages inside the wall', () => {
    for (const tunnel of nest.tunnels) for (const [x, y] of tunnel.points) { const [l, h] = bounds(y); expect(x).toBeGreaterThanOrEqual(l - 0.02); expect(x).toBeLessThanOrEqual(h + 0.02); }
    const left = nest.chambers.filter(c => c.x < 0.3).length, right = nest.chambers.filter(c => c.x >= 0.3).length;
    expect(left + right).toBe(nest.chambers.length);
    const other = planNest(makeRandom(6), 0.6, bounds);
    expect(other.tunnels.length === nest.tunnels.length && other.chambers.every((c, i) => c.x === nest.chambers[i]?.x)).toBe(false);
  });
  it('samples along a passage', () => {
    const t = nest.tunnels[0], out = { x: 0, y: 0, dx: 0, dy: 0 }; sampleTunnel(t, t.length / 2, out);
    expect(Math.hypot(out.dx, out.dy)).toBeCloseTo(1, 3);
  });
});
