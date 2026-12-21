import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { paintSavanna } from './world';
import { holeField, savannaAmount, shoreMetres, waterholes } from './savanna';

/** Vertex colour of the ground at the shore and out from it, along the line from a water hole's centre. */
function sample(index: number, metres: number): THREE.Color {
  const hole = waterholes[index];
  for (let angle = 0; angle < 6.28; angle += 0.05) for (let r = 0; r < 200; r += 0.25) {
    const x = hole.x + Math.cos(angle) * r, z = hole.z + Math.sin(angle) * r;
    if (shoreMetres(x, z) >= metres) { const c = new THREE.Color('#a7b88c'); paintSavanna(c, x, z); return c; }
  }
  throw new Error('no point');
}
describe('savanna lake clay', () => {
  it('is reddish-brown clay at and beyond the shore, never pale sand', () => {
    for (let index = 0; index < waterholes.length; index++) for (const metres of [-2, 0, 3, 8, 15]) {
      const hsl = { h: 0, s: 0, l: 0 }; sample(index, metres).getHSL(hsl);
      expect(hsl.l).toBeLessThan(0.6);
      if (metres <= 8) expect(hsl.h).toBeLessThan(0.1);
    }
    expect(holeField(waterholes[0].x, waterholes[0].z, waterholes[0])).toBeLessThan(1);
    expect(savannaAmount(waterholes[0].x, waterholes[0].z)).toBeGreaterThan(0.9);
  });
});
