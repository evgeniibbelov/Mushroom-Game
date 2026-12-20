import { describe, expect, it } from 'vitest';
import { HareHunt } from './hunt';
import type { HunterKind } from './hunt';

function lcg(seed: number) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function run(kind: HunterKind, seed: number) {
  const random = lcg(seed), hunt = new HareHunt(kind, { x: -30, z: 0 }, { x: 0, z: 0 }, random);
  const env = { blocked: (x: number, z: number) => Math.abs(x) > 80 || Math.abs(z) > 80, random, walker: { x: 0, z: -300 } };
  const phases = new Set<string>(), poses = new Set<string>(); let leaps = 0, maxAir = 0, turnMax = 0, last = hunt.hare.heading;
  for (let t = 0; t < 400 && !hunt.finished; t += 0.02) {
    hunt.update(0.02, env); phases.add(hunt.phase); poses.add(hunt.hare.pose);
    if (hunt.hare.pose === 'leap' && hunt.hare.air > 0.01) { maxAir = Math.max(maxAir, hunt.hare.air); }
    if (hunt.phase === 'chase') { turnMax = Math.max(turnMax, Math.abs(Math.atan2(Math.sin(hunt.hare.heading - last), Math.cos(hunt.hare.heading - last)))); }
    last = hunt.hare.heading; if (hunt.events.includes('bolt') || hunt.events.includes('pounce')) leaps++;
  }
  return { hunt, phases, poses, maxAir, turnMax };
}

describe('hare hunts', () => {
  for (const kind of ['fox', 'wolf'] as const) it(`${kind} hunts end, sometimes with a kill and sometimes with an escape`, () => {
    let caught = 0, escaped = 0, ate = 0;
    for (let seed = 1; seed <= 120; seed++) {
      const { hunt, phases } = run(kind, seed * 17 + 3);
      expect(hunt.finished, `seed ${seed} did not finish`).toBe(true);
      if (hunt.outcome === 'caught') { caught++; if (phases.has('eat')) ate++; } else if (hunt.outcome === 'escaped') escaped++;
    }
    expect(caught).toBeGreaterThan(120 * 0.2); expect(escaped).toBeGreaterThan(120 * 0.2); expect(ate).toBe(caught);
  });
  it('the hare dodges with sharp turns and leaps', () => {
    const { turnMax, maxAir, poses } = run('fox', 5);
    expect(poses.has('run')).toBe(true); expect(maxAir).toBeGreaterThan(0.3); expect(turnMax).toBeGreaterThan(0.3);
  });
  it('a walker close by sends the hunter away', () => {
    const random = lcg(3), hunt = new HareHunt('fox', { x: -10, z: 0 }, { x: 0, z: 0 }, random);
    for (let t = 0; t < 60 && !hunt.finished; t += 0.02) hunt.update(0.02, { blocked: () => false, random, walker: { x: -5, z: 0 } });
    expect(hunt.finished).toBe(true);
  });
});
