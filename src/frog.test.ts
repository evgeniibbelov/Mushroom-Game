import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FrogLife, createFrog, createFrogStones, frogAlertDistance, frogFleeDistance, frogPopulation, frogSafeDistance, planFrogPerches, planRiverStones, poseFrog, restPose, sacLevel } from './frog';
import type { FrogHooks } from './frog';
import { frogCallLength, synthFrogCall } from './frog-voice';
import { planPondProps } from './turtle';
import { animalCallDuration, animalNames, animalRules } from './wildlife';
import type { WaterField } from './fish';
import { groundHeight, pond, pondField, streamCenter, streamDistance, streamHalfWidth, waterSurface } from './world';
import { randomGenerator } from './models';

const field: WaterField = {
  surface: waterSurface, ground: groundHeight, pond,
  river: z => ({ x: streamCenter(z), half: streamHalfWidth(z) }), riverZ: [-95, 100],
};
const props = planPondProps(field);
const stones = planRiverStones(field, Array.from({ length: 16 }, (_, index) => -76 + index * 10.5));
const dry = (x: number, z: number) => streamDistance(x, z) > 0.95 && pondField(x, z) > 1.03;
const spot = (habitat: 'pond' | 'river', random: () => number) => {
  for (;;) {
    if (habitat === 'pond') {
      const x = pond.x + (random() * 2 - 1) * pond.rx * 1.55, z = pond.z + (random() * 2 - 1) * pond.rz * 1.55, edge = pondField(x, z);
      if (edge > 1.08 && edge < 1.45 && dry(x, z)) return { x, z };
    } else {
      const z = -60 + random() * 100, side = random() < 0.5 ? -1 : 1, x = streamCenter(z) + side * (streamHalfWidth(z, side) + 0.3 + random() * 3.8);
      if (streamDistance(x, z) > 1 && streamDistance(x, z) < 4.5) return { x, z };
    }
  }
};
const make = (seed = 3) => new FrogLife(new THREE.Scene(), field, randomGenerator(seed), props, { stones, walkable: (x, z) => Math.abs(x) < 100 && Math.abs(z) < 100, spot });
const hooks = () => {
  const calls: { distance: number; loud: boolean }[] = [], fled: unknown[] = [];
  const result: FrogHooks = { cry: (_animal, distance, loud) => calls.push({ distance, loud }), flee: animal => fled.push(animal) };
  return { calls, fled, result };
};
const far = new THREE.Vector3(500, 1.7, 500);
const run = (life: FrogLife, seconds: number, viewer: THREE.Vector3, hook?: FrogHooks) => { for (let t = 0; t < seconds; t += 0.05) life.update(0.05, viewer, hook); };
/** The nearest frog sitting in the grass. */
const grassFrog = (life: FrogLife) => life.frogs.find(frog => frog.state === 'sit')!;

describe('frogs', () => {
  it('builds a jointed frog: body, four legs with hips and knees, two eyes and two vocal sacs', () => {
    const frog = createFrog();
    expect(frog.userData.hind).toHaveLength(2); expect(frog.userData.arms).toHaveLength(2); expect(frog.userData.sacs).toHaveLength(2);
    const box = new THREE.Box3().setFromObject(frog), size = box.getSize(new THREE.Vector3());
    expect(size.z).toBeGreaterThan(0.08); expect(size.z).toBeLessThan(0.3); expect(box.min.y).toBeGreaterThan(-0.02); expect(box.min.y).toBeLessThan(0.02);
  });
  it('inflates the vocal sacs only while calling, and stretches the hind legs for a leap', () => {
    const frog = createFrog(); poseFrog(frog, restPose);
    expect(frog.userData.sacs.every((sac: THREE.Mesh) => !sac.visible)).toBe(true);
    poseFrog(frog, { ...restPose, sac: 1 });
    expect(frog.userData.sacs.every((sac: THREE.Mesh) => sac.visible && sac.scale.x > 0.007)).toBe(true);
    const reach = () => { frog.updateMatrixWorld(true); return new THREE.Box3().setFromObject(frog).getSize(new THREE.Vector3()).z; };
    poseFrog(frog, restPose); const folded = reach();
    poseFrog(frog, { ...restPose, ext: 1, arm: 1 });
    expect(reach()).toBeGreaterThan(folded * 1.15);
    expect(sacLevel(-1)).toBe(0); expect(sacLevel(frogCallLength + 0.1)).toBe(0); expect(sacLevel(0.6)).toBeGreaterThan(0.5);
  });
  it('mirrors the left and right legs', () => {
    const frog = createFrog(); poseFrog(frog, restPose); frog.updateMatrixWorld(true);
    const [left, right] = (frog.userData.hind as { end: THREE.Object3D }[]).map(leg => leg.end.getWorldPosition(new THREE.Vector3()));
    expect(left.x).toBeCloseTo(-right.x, 4); expect(left.y).toBeCloseTo(right.y, 4); expect(left.z).toBeCloseTo(right.z, 4);
  });
  it('keeps the distance rules in step with the animal table', () => {
    expect(animalRules.frog).toMatchObject({ alert: frogAlertDistance, flee: frogFleeDistance, safe: frogSafeDistance });
    expect(animalNames.frog.russian).toMatch(/лягушка/); expect(animalNames.frog.english).toMatch(/frog/i);
  });
  it('twenty frogs: sitting in grass within a few metres of the water, some already out on logs and stones', () => {
    const life = make();
    expect(life.frogs).toHaveLength(frogPopulation); expect(life.animals).toHaveLength(20);
    const resting = life.frogs.filter(frog => frog.state === 'rest'), sitting = life.frogs.filter(frog => frog.state === 'sit');
    expect(resting.length).toBeGreaterThanOrEqual(3); expect(sitting.length).toBeGreaterThanOrEqual(12);
    for (const frog of sitting) {
      expect(waterSurface(frog.x, frog.z)).toBeUndefined();
      expect(streamDistance(frog.x, frog.z)).toBeGreaterThan(0.9); expect(streamDistance(frog.x, frog.z)).toBeLessThan(6.5);
      expect(frog.y).toBeCloseTo(groundHeight(frog.x, frog.z), 5);
    }
    for (const frog of resting) expect(frog.y).toBeCloseTo(frog.perch!.y, 5);
    expect(new Set(resting.map(frog => frog.perch)).size).toBe(resting.length);
    expect(life.frogs.filter(frog => frog.habitat === 'pond').length).toBeGreaterThan(5); expect(life.frogs.filter(frog => frog.habitat === 'river').length).toBeGreaterThan(5);
  });
  it('perches stand above the water with open water at their entry', () => {
    const perches = planFrogPerches(field, props, stones);
    expect(perches.length).toBeGreaterThanOrEqual(24);
    expect(perches.some(perch => perch.name.startsWith('frog-log'))).toBe(true); expect(perches.some(perch => perch.name.startsWith('frog-stone'))).toBe(true); expect(perches.some(perch => perch.name.startsWith('frog-river'))).toBe(true);
    for (const perch of perches) {
      const surface = waterSurface(perch.entry.x, perch.entry.z);
      expect(surface, perch.name).toBeDefined();
      expect(surface! - groundHeight(perch.entry.x, perch.entry.z), perch.name).toBeGreaterThan(0.15);
      expect(perch.y, perch.name).toBeGreaterThan(surface! + 0.03);
      expect(perch.y, perch.name).toBeLessThan(surface! + 0.6);
    }
    expect(createFrogStones(stones).children).toHaveLength(stones.length);
  });
  it('croaks now and then by itself, quietly', () => {
    const life = make(), spy = hooks();
    run(life, 60, far, spy.result);
    expect(spy.calls.length).toBeGreaterThan(8); expect(spy.calls.every(call => !call.loud)).toBe(true); expect(spy.fled).toHaveLength(0);
  });
  it('croaks loudly and looks at a walker who comes close, then settles when they leave', () => {
    const life = make(), spy = hooks(), frog = grassFrog(life);
    const walker = new THREE.Vector3(frog.x + 5, 1.7, frog.z);
    run(life, 0.6, walker, spy.result);
    expect(frog.animal.mood).toBe('alert'); expect(spy.calls.some(call => call.loud)).toBe(true);
    run(life, 2, walker, spy.result);
    // Each frog looks a little to one side of the walker (a fixed offset of up to about 45 degrees), not all at exactly the same spot.
    expect(Math.abs(Math.atan2(Math.sin(frog.heading - Math.atan2(5, 0)), Math.cos(frog.heading - Math.atan2(5, 0))))).toBeLessThan(0.85);
    expect(spy.fled).toHaveLength(0); expect(frog.state === 'sit' || frog.state === 'rest').toBe(true);
    expect(sacLevel(0.5)).toBeGreaterThan(0.3);
    run(life, 3, new THREE.Vector3(frog.x + 30, 1.7, frog.z), spy.result);
    expect(frog.animal.mood).toBe('idle');
  });
  it('stays put at 1.2 m and takes off at under a metre', () => {
    const life = make(), spy = hooks(), frog = grassFrog(life), at = { x: frog.x, z: frog.z };
    run(life, 1, new THREE.Vector3(at.x + 1.2, 1.7, at.z), spy.result);
    expect(frog.state).toBe('sit'); expect(spy.fled).toHaveLength(0);
    run(life, 0.1, new THREE.Vector3(at.x + 0.9, 1.7, at.z), spy.result);
    expect(spy.fled).toEqual([frog.animal]); expect(frog.animal.mood).toBe('fleeing'); expect(['hop', 'jump']).toContain(frog.state);
  });
  it('hops to the water, plunges in, swims to a log or stone, sits there and croaks', () => {
    const life = make(11), spy = hooks(), frog = grassFrog(life), splashes: number[] = [], ripples: number[] = [];
    life.splash = (_x, _y, _z, strength) => splashes.push(strength); life.disturb = (_x, _z, size) => ripples.push(size);
    const walker = new THREE.Vector3(frog.x + 0.5, 1.7, frog.z), start = { x: frog.x, z: frog.z };
    const states = new Set<string>(); let hops = 0, previous = frog.state;
    for (let t = 0; t < 120 && frog.state !== 'rest'; t += 0.05) {
      life.update(0.05, t < 0.1 ? walker : far, spy.result);
      if (frog.state === 'jump' && previous !== 'jump') hops++;
      previous = frog.state; states.add(frog.state);
      if (frog.state === 'swim') expect(waterSurface(frog.x, frog.z)).toBeDefined();
    }
    expect(states).toEqual(new Set(['hop', 'jump', 'swim', 'rest', ...(states.has('sit') ? ['sit'] : [])]));
    expect(hops).toBeGreaterThanOrEqual(3); expect(splashes.length).toBeGreaterThanOrEqual(1); expect(ripples.length).toBeGreaterThan(2);
    expect(frog.state).toBe('rest'); expect(frog.perch).toBeDefined(); expect(frog.perch!.owner).toBe(frog);
    expect(Math.hypot(frog.x - start.x, frog.z - start.z)).toBeGreaterThan(1);
    expect(frog.y).toBeCloseTo(frog.perch!.y, 5);
    expect(frog.animal.mood).toBe('idle');
    const before = spy.calls.length; run(life, 25, far, spy.result);
    expect(spy.calls.length).toBeGreaterThan(before);
  });
  it('rings the water on every landing in it (not on a log or stone), the first one into the shallows included', () => {
    const life = make(11), frog = grassFrog(life);
    let rings = 0; life.disturb = () => rings++;
    const walker = new THREE.Vector3(frog.x + 0.5, 1.7, frog.z);
    let wetLandings = 0, previous = frog.state;
    for (let t = 0; t < 60 && frog.state !== 'rest'; t += 0.05) {
      const before = rings;
      life.update(0.05, t < 0.1 ? walker : far);
      const surface = waterSurface(frog.x, frog.z);
      if (previous === 'jump' && frog.state !== 'jump' && !frog.perch && surface !== undefined && surface - groundHeight(frog.x, frog.z) > 0.005) {
        wetLandings++; expect(rings).toBeGreaterThan(before);
      }
      previous = frog.state;
    }
    expect(wetLandings).toBeGreaterThanOrEqual(1);
  });
  it('a frog on a log dives in when the walker comes within a metre', () => {
    const life = make(5), spy = hooks(), frog = life.frogs.find(item => item.state === 'rest')!, perch = frog.perch!;
    run(life, 0.2, new THREE.Vector3(perch.x + 0.8, 1.7, perch.z), spy.result);
    expect(spy.fled).toHaveLength(1); expect(perch.owner).toBeUndefined();
    run(life, 1, far, spy.result);
    expect(['jump', 'swim']).toContain(frog.state);
  });
  it('after a rest a frog leaves its perch and ends up on a different stretch of grass or another perch, never the same spot', () => {
    const life = make(7), spy = hooks(), frog = life.frogs.find(item => item.state === 'rest')!, first = frog.perch!, home = { ...frog.home };
    let moved = false;
    for (let t = 0; t < 600 && !moved; t += 0.05) { life.update(0.05, far, spy.result); moved = (frog.state === 'sit' && Math.hypot(frog.x - home.x, frog.z - home.z) > 4) || (frog.state === 'rest' && frog.perch !== first); }
    expect(moved).toBe(true);
    if (frog.state === 'sit') expect(waterSurface(frog.x, frog.z)).toBeUndefined();
  });
  it('a startled frog does not go back to where it sat', () => {
    const life = make(13), frog = grassFrog(life), start = { x: frog.x, z: frog.z };
    life.update(0.05, new THREE.Vector3(frog.x + 0.5, 1.7, frog.z));
    for (let t = 0; t < 120; t += 0.05) life.update(0.05, far);
    let away = 0;
    for (let t = 0; t < 300; t += 0.05) { life.update(0.05, far); if (Math.hypot(frog.x - start.x, frog.z - start.z) > 3) away++; }
    // A frog may swim off and wander back along the shore now and then; it must still spend most of the time away from its old seat.
    expect(away).toBeGreaterThan(3000);
  });
  it('sitting frogs keep fidgeting: they shift or turn every few seconds', () => {
    const life = make(17), frog = grassFrog(life);
    frog.alerted = false;
    let changes = 0, heading = frog.heading, x = frog.x, z = frog.z;
    for (let t = 0; t < 60 && frog.state !== 'swim'; t += 0.05) {
      life.update(0.05, far);
      if ((frog.state as string) === 'swim') break;
      if (Math.abs(frog.heading - heading) > 0.3 || Math.hypot(frog.x - x, frog.z - z) > 0.15) { changes++; heading = frog.heading; x = frog.x; z = frog.z; }
    }
    expect(changes).toBeGreaterThanOrEqual(5);
  });
  it('keeps every frog on dry ground or in water, never inside the terrain, through a long chaotic run', () => {
    const life = make(21), walker = new THREE.Vector3(pond.x + 12, 1.7, pond.z + 6);
    for (let t = 0; t < 240; t += 0.05) {
      walker.x = pond.x + Math.cos(t * 0.07) * 15; walker.z = pond.z + Math.sin(t * 0.07) * 12;
      life.update(0.05, walker);
      for (const frog of life.frogs) {
        expect(Number.isFinite(frog.x + frog.y + frog.z)).toBe(true);
        if (frog.state === 'sit') expect(frog.y).toBeCloseTo(groundHeight(frog.x, frog.z), 4);
        if (frog.state === 'swim') expect(frog.y).toBeCloseTo((waterSurface(frog.x, frog.z) ?? 0) - 0.02, 1);
      }
    }
  });
  it('reset puts everything back', () => {
    const life = make(9); run(life, 30, new THREE.Vector3(pond.x, 1.7, pond.z + 14)); life.reset();
    expect(life.frogs.filter(frog => frog.state === 'rest').length).toBeGreaterThanOrEqual(3);
    expect(life.frogs.every(frog => frog.animal.mood === 'idle')).toBe(true);
  });
  it('synthesises croaks inside the clip length', () => {
    for (const seed of [1, 2, 3, 4]) {
      const samples = synthFrogCall(44100, seed, animalCallDuration);
      expect(samples.length).toBe(Math.floor(44100 * animalCallDuration));
      let peak = 0, energy = 0, late = 0; samples.forEach((value, index) => { peak = Math.max(peak, Math.abs(value)); energy += value * value; if (index > 44100 * (frogCallLength + 0.15)) late += value * value; });
      expect(peak).toBeGreaterThan(0.5); expect(peak).toBeLessThanOrEqual(0.86); expect(energy).toBeGreaterThan(5); expect(late).toBeLessThan(energy * 0.02);
    }
    expect(frogCallLength).toBeLessThan(animalCallDuration);
  });
});
