import { describe, expect, it } from 'vitest';
import { mountainTerrain, trailRibbonRows } from './world';

const across = [-1.22, -1, -0.78, 0.78, 1, 1.22];
type Point = { x: number; z: number };
const cross = (u: Point, v: Point, w: Point) => (v.x - u.x) * (w.z - u.z) - (v.z - u.z) * (w.x - u.x);

describe('mountain trail ribbons', () => {
  it('never fold over on a bend: every triangle stays face up', () => {
    for (const route of mountainTerrain.trails) {
      const rows = trailRibbonRows(route.samples, route.closed, route.halfWidth, across);
      const folded: string[] = [];
      for (let index = 0; index < rows.length - 1; index++) for (let lane = 0; lane < across.length - 1; lane++) {
        const a = rows[index].verge, b = rows[index + 1].verge;
        if (cross(a[lane], b[lane], a[lane + 1]) < -1e-4 || cross(a[lane + 1], b[lane], b[lane + 1]) < -1e-4) folded.push(`${rows[index].centre.x.toFixed(1)},${rows[index].centre.z.toFixed(1)}`);
      }
      expect(folded, route.name).toEqual([]);
    }
  });

  it('keep their full width almost everywhere', () => {
    for (const route of mountainTerrain.trails) {
      const rows = trailRibbonRows(route.samples, route.closed, route.halfWidth, across);
      const narrow = rows.filter(({ centre, verge }) => Math.hypot(verge[0].x - centre.x, verge[0].z - centre.z) + Math.hypot(verge[across.length - 1].x - centre.x, verge[across.length - 1].z - centre.z) < route.halfWidth * 2 * 1.22 * 0.85);
      expect(narrow.length, route.name).toBeLessThanOrEqual(Math.max(2, rows.length * 0.01));
    }
  });

  it('start and end square to the trail, not turned towards its other end', () => {
    for (const route of mountainTerrain.trails.filter(item => !item.closed)) {
      const rows = trailRibbonRows(route.samples, route.closed, route.halfWidth, across);
      for (const [row, next] of [[rows[0], rows[1]], [rows[rows.length - 1], rows[rows.length - 2]]]) {
        const heading = { x: next.centre.x - row.centre.x, z: next.centre.z - row.centre.z }, span = { x: row.verge[across.length - 1].x - row.verge[0].x, z: row.verge[across.length - 1].z - row.verge[0].z };
        const cosine = (heading.x * span.x + heading.z * span.z) / Math.hypot(heading.x, heading.z) / Math.hypot(span.x, span.z);
        expect(Math.abs(cosine), route.name).toBeLessThan(0.35);
      }
    }
  });
});
