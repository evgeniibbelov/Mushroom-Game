import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SavannaLife } from './savanna-life';
import type { Creature, SavannaField } from './savanna-life';

const holes = [{ x: 100, z: 100, rx: 34, rz: 24 }, { x: 0, z: 200, rx: 17, rz: 12 }];
const holeAt = (x: number, z: number) => holes.findIndex(h => ((x - h.x) / h.rx) ** 2 + ((z - h.z) / h.rz) ** 2 < 1);
const gen = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const trees: SavannaField['trees'] = [{ x: 20, z: 20, r: 0.2, height: 8, kind: 'acacia' }, { x: 28, z: 24, r: 0.2, height: 7, kind: 'acacia' }, { x: 60, z: -40, r: 0.2, height: 8, kind: 'acacia' }];
const field: SavannaField = {
  ground: () => 0, walkable: (x, z) => holeAt(x, z) < 0 && x > -200 && x < 300 && z > -200 && z < 300,
  spot: r => ({ x: -100 + r() * 300, z: -100 + r() * 300 }), holeAt,
  shore: (r, i, reach) => { const h = holes[i], a = r() * 6.28; return { x: h.x + Math.sin(a) * (h.rx + reach), z: h.z + Math.cos(a) * (h.rz + reach), face: 0 }; },
  trees, mounds: [{ x: 50, z: 50, height: 2, radius: 0.4 }], waterSurface: () => 0.1, holes,
};
const stub = () => { const o = () => new THREE.Group(); return { rig: { type: 'croc' as const, jawClosed: 0, rig: { root: o(), body: o(), spine: [], jaw: o(), legs: [], length: 1, eyeHeight: 1 } }, root: new THREE.Group() }; };
const monkeys = (life: SavannaLife) => life.creatures.filter(c => c.kind === 'baboon' || c.kind === 'vervet' || c.kind.endsWith('-infant'));
const supported = (c: Creature) => (c.wantElevation === 0 && c.elevation < 0.6) /* a short drop off a mother's back */ || !!c.carrier || c.state === 'leap' || (c.state === 'climb' && trees.some(t => Math.hypot(t.x - c.x, t.z - c.z) < t.r + 1.2));

describe('monkeys stay on the ground unless they are on a tree', () => {
  it('drops a stale elevation to the ground', () => {
    const life = new SavannaLife(new THREE.Group(), field, gen(3), () => stub()), viewer = new THREE.Vector3(0, 0, 0);
    for (const c of monkeys(life)) { c.elevation = c.wantElevation = 6; c.carrier = undefined; c.state = 'graze'; }
    for (let t = 0; t < 3; t += 0.05) life.update(0.05, viewer);
    for (const c of monkeys(life)) if (!c.carrier) expect(c.elevation).toBeLessThan(0.05);
  });
  it('is never off the ground without support during a long run', () => {
    const life = new SavannaLife(new THREE.Group(), field, gen(11), () => stub()), viewer = new THREE.Vector3(0, 0, 0);
    let climbed = 0;
    for (let t = 0; t < 600; t += 0.05) {
      life.update(0.05, viewer);
      for (const c of monkeys(life)) { if (c.state === 'climb' || c.state === 'leap') climbed++; if (c.elevation > 0.3) expect(supported(c), `${c.kind} ${c.state} e=${c.elevation} we=${c.wantElevation} hop=${!!c.hop} t=${t}`).toBe(true); if (c.carrier) expect(c.carrier.elevation).toBeLessThan(3.2); }
    }
    expect(climbed).toBeGreaterThan(0);
  }, 120000);
});
