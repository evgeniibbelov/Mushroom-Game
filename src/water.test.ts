import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { brookBabble, riverBabble, synthBabble, synthFallNoise } from './water-voice';
import { WaterSpray } from './waterfall';
import { mountainTerrain } from './world';

describe('running water', () => {
  it('synthesises finite, seamless loops with their own character', () => {
    const rate = 22050, river = synthBabble(rate, 1, 2, riverBabble), brook = synthBabble(rate, 2, 2, brookBabble), fall = synthFallNoise(rate, 3, 2);
    for (const samples of [river, brook, fall]) {
      expect(samples.length).toBeGreaterThan(rate);
      expect(samples.every(value => Number.isFinite(value) && Math.abs(value) <= 1)).toBe(true);
      // The loop seam: the last sample is close to the first, not a click.
      expect(Math.abs(samples[samples.length - 1] - samples[0])).toBeLessThan(0.5);
    }
    // A brook is brighter than a river: more of its energy sits in rapid sample-to-sample change.
    const brightness = (samples: Float32Array) => { let change = 0, level = 0; for (let index = 1; index < samples.length; index++) { change += Math.abs(samples[index] - samples[index - 1]); level += Math.abs(samples[index]); } return change / level; };
    expect(brightness(brook)).toBeGreaterThan(brightness(river));
  });

  it('gives each waterfall its own height, water, foam, spray and tone', () => {
    const falls = mountainTerrain.streams.map(brook => brook.fall);
    expect(falls.every(Boolean)).toBe(true);
    const [first, second] = falls as NonNullable<(typeof falls)[number]>[];
    expect(Math.abs((first.top - first.bottom) - (second.top - second.bottom))).toBeGreaterThan(1);
    for (const key of ['power', 'foam', 'spray', 'tone'] as const) expect(Math.abs(first[key] - second[key])).toBeGreaterThan(0.25);
    for (const fall of falls as NonNullable<(typeof falls)[number]>[]) expect(fall.top - fall.bottom).toBeGreaterThan(1.2);
  });

  it('throws droplets into the air and keeps every one finite', () => {
    const brooks = mountainTerrain.streams.filter(brook => brook.fall);
    const spray = new WaterSpray(new THREE.Group(), brooks.map(brook => ({ fall: brook.fall!, samples: brook.samples })), (() => { let state = 7; return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; }; })());
    const viewer = new THREE.Vector3(brooks[0].fall!.x, 3, brooks[0].fall!.z);
    for (let frame = 0; frame < 200; frame++) spray.update(1 / 30, viewer);
    const positions = (spray.group.children[0] as THREE.Points).geometry.getAttribute('position') as THREE.BufferAttribute;
    expect(positions.array.every(value => Number.isFinite(value))).toBe(true);
    let airborne = 0; for (let index = 0; index < positions.count; index++) if (positions.getY(index) > -900) airborne++;
    expect(airborne).toBeGreaterThan(5);
  });
});

describe('objects on slopes', () => {
  it('settles a rock so no part of its base plane floats above the hillside', async () => {
    const { settleOnGround, groundHeight } = await import('./world');
    const normal = new THREE.Vector3();
    let worst = 0, checked = 0;
    for (let angle = 0; angle < Math.PI * 2; angle += 0.37) for (let reach = 5; reach < 30; reach += 2.3) {
      const x = 94 + Math.cos(angle) * reach, z = -84 + Math.sin(angle) * reach, radius = 0.8;
      const base = settleOnGround(x, z, radius, normal), centre = groundHeight(x, z);
      expect(base).toBeLessThanOrEqual(centre + 1e-9);
      // The plane through the base, leaning with the slope, must not hang more than a hand's breadth over the ground anywhere under the footprint.
      for (let step = 0; step < 8; step++) {
        const dx = Math.cos(step * Math.PI / 4) * radius, dz = Math.sin(step * Math.PI / 4) * radius;
        const plane = base - (normal.x * dx + normal.z * dz) / normal.y;
        worst = Math.max(worst, plane - groundHeight(x + dx, z + dz)); checked++;
      }
    }
    expect(checked).toBeGreaterThan(100);
    expect(worst).toBeLessThan(0.05);
  });
});
