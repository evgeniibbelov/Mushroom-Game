import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { EagleLife, eagleCount, huntTiming, preyKinds } from './eagles';
import type { EagleField, EagleState } from './eagles';
import { createEagle, createFrog, createNest, poseEagle, poseFrog, restPose } from './eagle-model';
import { eagleSounds, synthEagleSound } from './eagle-voice';
import { randomGenerator } from './models';

const field: EagleField = {
  ground: () => 0, limit: 100, clearance: () => 6,
  makeRat: () => { const rat = new THREE.Group(); rat.add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.15, 0.5), new THREE.MeshBasicMaterial()).translateY(0.075)); return rat; },
  nest: { trunk: new THREE.Vector3(30, 0, -20), trunkRadius: 0.3, height: 14, side: 0.6 },
};
const make = (seed = 3) => new EagleLife(new THREE.Scene(), field, randomGenerator(seed));
const viewer = new THREE.Vector3(0, 1.7, 26);

/** Steps the simulation until `done`, recording every state each eagle passes through. */
function run(life: EagleLife, seconds: number, done?: () => boolean): Map<number, EagleState[]> {
  const seen = new Map<number, EagleState[]>(life.eagles.map(eagle => [eagle.index, [eagle.state]]));
  for (let t = 0; t < seconds; t += 1 / 30) {
    life.update(1 / 30, viewer);
    for (const eagle of life.eagles) { const list = seen.get(eagle.index)!; if (list[list.length - 1] !== eagle.state) list.push(eagle.state); }
    if (done?.()) break;
  }
  return seen;
}

describe('eagles', () => {
  it('builds two eagles over a nest with four eaglets', () => {
    const life = make();
    expect(life.eagles).toHaveLength(eagleCount);
    expect(eagleCount).toBe(2);
    expect(life.nest.eaglets).toHaveLength(4);
    expect(life.nestOrigin.y).toBeCloseTo(14);
    expect(life.nest.radius).toBeGreaterThan(1);
  });
  it('flies at a height where it can be seen overhead and circles without falling or leaving', () => {
    const life = make();
    life.eagles.forEach(eagle => { eagle.nextHuntAt = Infinity; });
    let low = Infinity, high = -Infinity, far = 0;
    for (let t = 0; t < 120; t += 1 / 30) {
      life.update(1 / 30, viewer);
      for (const eagle of life.eagles) { low = Math.min(low, eagle.position.y); high = Math.max(high, eagle.position.y); far = Math.max(far, Math.hypot(eagle.position.x - viewer.x, eagle.position.z - viewer.z)); }
    }
    expect(low).toBeGreaterThan(20); expect(high).toBeLessThan(55); expect(far).toBeLessThan(70);
    expect(life.eagles.every(eagle => eagle.state === 'soar')).toBe(true);
  });
  it('hunts only every few minutes, each eagle on its own schedule', () => {
    expect(huntTiming.between[0]).toBeGreaterThanOrEqual(120);
    const life = make(), starts: number[][] = life.eagles.map(() => []);
    const was = life.eagles.map(() => 'soar' as EagleState);
    for (let t = 0; t < 900; t += 1 / 30) {
      life.update(1 / 30, viewer);
      life.eagles.forEach((eagle, index) => { if (was[index] === 'soar' && eagle.state === 'scout') starts[index].push(life.elapsed); was[index] = eagle.state; });
    }
    for (const list of starts) {
      expect(list.length).toBeGreaterThanOrEqual(2);
      for (let index = 1; index < list.length; index++) expect(list[index] - list[index - 1]).toBeGreaterThan(huntTiming.between[0]);
    }
    expect(starts[0][0]).not.toBeCloseTo(starts[1][0], 0);
  });
  it('spots prey, circles, stoops, grabs, carries it to the nest, feeds the chicks and flies off again', () => {
    const life = make(), eagle = life.eagles[0];
    life.eagles[1].nextHuntAt = Infinity;
    const sounds: string[] = []; life.onSound = sound => sounds.push(sound);
    const seen = run(life, 200, () => eagle.state === 'soar' && eagle.timer > 1 && life.elapsed > 100);
    expect(seen.get(0)).toEqual(['soar', 'scout', 'stoop', 'grab', 'carry', 'approach', 'land', 'feed', 'takeoff', 'soar']);
    // Caught prey screams, an eagle cries, the chicks answer.
    expect(sounds).toContain('eagle-cry'); expect(sounds).toContain('dive'); expect(sounds).toContain('eaglet-peep');
    expect(sounds.some(sound => sound === 'rat-squeal' || sound === 'frog-scream' || sound === 'snake-hiss')).toBe(true);
    expect(life.prey).toHaveLength(0);
    expect(eagle.prey).toBeUndefined();
  });
  it('takes each kind of prey in turn: rat, frog and snake, never the same twice running', () => {
    const life = make(11), eagle = life.eagles[0], kinds: string[] = [];
    life.eagles[1].nextHuntAt = Infinity;
    let was: EagleState = 'soar';
    for (let t = 0; t < 1500 && kinds.length < 6; t += 1 / 30) {
      life.update(1 / 30, viewer);
      if (was === 'soar' && eagle.state === 'scout') kinds.push(eagle.prey!.kind);
      was = eagle.state;
    }
    expect(kinds.length).toBe(6);
    expect(new Set(kinds)).toEqual(new Set(preyKinds));
    kinds.forEach((kind, index) => { if (index) expect(kind).not.toBe(kinds[index - 1]); });
  });
  it('weights the quarry by place: no frogs in dry desert sand, mostly frogs by water', () => {
    const desert = new EagleLife(new THREE.Scene(), { ...field, preyWeights: () => ({ rat: 1, frog: 0, snake: 1 }) }, randomGenerator(4));
    desert.eagles[1].nextHuntAt = Infinity;
    const kinds: string[] = []; let was: EagleState = 'soar';
    for (let t = 0; t < 1500 && kinds.length < 6; t += 1 / 30) {
      desert.update(1 / 30, viewer);
      if (was === 'soar' && desert.eagles[0].state === 'scout') kinds.push(desert.eagles[0].prey!.kind);
      was = desert.eagles[0].state;
    }
    expect(kinds.length).toBe(6);
    expect(kinds).not.toContain('frog');
    const wet = new EagleLife(new THREE.Scene(), { ...field, preyWeights: () => ({ rat: 0, frog: 1, snake: 0 }) }, randomGenerator(4));
    wet.eagles[1].nextHuntAt = Infinity;
    for (let t = 0; t < 400 && wet.eagles[0].state !== 'scout'; t += 1 / 30) wet.update(1 / 30, viewer);
    expect(wet.eagles[0].prey!.kind).toBe('frog');
  });
  it('fishes a big lake: dives onto a fish in deep water, splashes, carries it to the nest and feeds the chicks', () => {
    const splashes: number[][] = [];
    const lakeField: EagleField = {
      ...field, ground: (x, z) => z > 20 ? -5 : 0,
      lake: {
        level: (x, z) => z > 20 ? -1.8 : undefined, depth: (x, z) => z > 20 ? 4 : 0, shore: (x, z) => 20 - z,
        makeFish: () => ({ mesh: new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 1)), kind: 'bream' }),
        splash: (x, y, z, strength) => splashes.push([x, y, z, strength]),
      },
    };
    const life = new EagleLife(new THREE.Scene(), lakeField, randomGenerator(6)), eagle = life.eagles[0];
    life.eagles[1].nextHuntAt = Infinity;
    life.facing.set(0, 0, 1);
    const water = new THREE.Vector3(0, 1.7, 40);
    let sawFish = false, fed = false;
    for (let t = 0; t < 3000 && !fed; t += 1 / 30) {
      life.update(1 / 30, water);
      if (eagle.prey?.kind === 'fish') { sawFish = true; if (eagle.state === 'scout') expect(eagle.prey.z).toBeGreaterThan(20); }
      if (eagle.state === 'feed' && eagle.prey?.kind === 'fish') fed = true;
      // Never sinks below the water.
      expect(eagle.position.y).toBeGreaterThan(-1.8);
    }
    expect(sawFish).toBe(true);
    expect(fed).toBe(true);
    expect(splashes.length).toBeGreaterThan(0);
    expect(splashes[0][1]).toBeCloseTo(-1.8, 1);
    expect(eagle.prey!.kind).toBe('fish');
  });
  it('does not fish when the walker is far from the lake', () => {
    const lakeField: EagleField = { ...field, lake: { level: () => -1.8, depth: () => 4, shore: () => 300, makeFish: () => ({ mesh: new THREE.Group(), kind: 'bream' }) } };
    const life = new EagleLife(new THREE.Scene(), lakeField, randomGenerator(2));
    for (let attempt = 0; attempt < 30; attempt++) expect(life.pickWaterSite(viewer)).toBeUndefined();
  });
  it('dives from above onto the prey, which stays within reach, and the talons close on it', () => {
    const life = make(5), eagle = life.eagles[0];
    life.eagles[1].nextHuntAt = Infinity;
    let steepest = 0, startHeight = 0;
    for (let t = 0; t < 120 && eagle.state !== 'carry'; t += 1 / 30) {
      life.update(1 / 30, viewer);
      if (eagle.state === 'stoop') { steepest = Math.max(steepest, -eagle.pitch); startHeight ||= eagle.position.y; }
      if (eagle.state === 'grab') expect(eagle.prey!.state).toBe('held');
    }
    expect(eagle.state).toBe('carry');
    expect(startHeight).toBeGreaterThan(8);
    expect(steepest).toBeGreaterThan(0.5);
    expect(eagle.position.y).toBeLessThan(startHeight);
    expect(eagle.rig.carry.children).toContain(eagle.prey!.group);
  });
  it('lands on the nest with the prey lying under its feet while the eaglets beg', () => {
    const life = make(8), eagle = life.eagles[0];
    life.eagles[1].nextHuntAt = Infinity;
    for (let t = 0; t < 200 && eagle.state !== 'feed'; t += 1 / 30) life.update(1 / 30, viewer);
    expect(eagle.state).toBe('feed');
    const perch = life.nest.perch.clone().applyMatrix4(life.nest.group.matrixWorld);
    expect(Math.hypot(eagle.position.x - perch.x, eagle.position.z - perch.z)).toBeLessThan(0.05);
    expect(eagle.position.y - perch.y).toBeGreaterThan(0.2);
    expect(eagle.prey!.state).toBe('nest');
    expect(life.nest.group.children).toContain(eagle.prey!.group);
    viewer.set(life.nestOrigin.x + 8, life.nestOrigin.y - 6, life.nestOrigin.z + 8);
    for (let step = 0; step < 90; step++) life.update(1 / 30, viewer);
    const open = life.nest.eaglets.filter(chick => chick.jaw.rotation.x > 0.1);
    viewer.set(0, 1.7, 26);
    expect(open.length).toBeGreaterThan(1);
  });
  it('resets to calm circling with no prey left behind', () => {
    const life = make(), eagle = life.eagles[0];
    run(life, 120, () => eagle.state === 'carry');
    expect(life.prey.length).toBeGreaterThan(0);
    life.reset(viewer);
    expect(life.prey).toHaveLength(0);
    expect(life.eagles.every(each => each.state === 'soar' && !each.prey)).toBe(true);
  });
  it('picks hunting ground only where there is clear space, and gives up quietly when there is none', () => {
    const life = make();
    const site = life.pickSite(viewer)!;
    expect(Math.hypot(site.x - viewer.x, site.z - viewer.z)).toBeGreaterThan(13);
    expect(Math.hypot(site.x - viewer.x, site.z - viewer.z)).toBeLessThan(35);
    const crowded = new EagleLife(new THREE.Scene(), { ...field, clearance: () => 0.5 }, randomGenerator(2));
    expect(crowded.pickSite(viewer)).toBeUndefined();
    crowded.eagles.forEach(eagle => { eagle.nextHuntAt = 0; });
    run(crowded, 30);
    expect(crowded.eagles.every(eagle => eagle.state === 'soar')).toBe(true);
  });
});

describe('eagle models', () => {
  it('has the parts of a golden eagle: two wings with primaries, tail, hooked beak and feet', () => {
    const rig = createEagle();
    expect(rig.wings).toHaveLength(2);
    for (const wing of rig.wings) { expect(wing.primaries.length).toBeGreaterThanOrEqual(7); expect(wing.secondaries.length).toBeGreaterThanOrEqual(10); }
    expect(rig.tailFeathers).toHaveLength(12);
    expect(rig.legs).toHaveLength(2);
    const box = new THREE.Box3().setFromObject(rig.group), size = box.getSize(new THREE.Vector3());
    expect(size.x).toBeGreaterThan(1.9); expect(size.x).toBeLessThan(2.6);
  });
  it('spreads its wings wide in the soar and folds them back in the stoop', () => {
    const rig = createEagle(), span = () => { rig.group.updateMatrixWorld(true); return new THREE.Box3().setFromObject(rig.group).getSize(new THREE.Vector3()).x; };
    poseEagle(rig, { ...restPose(), spread: 1 }); const open = span();
    poseEagle(rig, { ...restPose(), spread: 0.05, splay: 0.4 }); const folded = span();
    expect(folded).toBeLessThan(open * 0.5);
  });
  it('beats its wings: tips move up and down through the stroke', () => {
    const rig = createEagle(), tip = () => { rig.group.updateMatrixWorld(true); return new THREE.Box3().setFromObject(rig.wings[0].root).max.y; };
    poseEagle(rig, { ...restPose(), flap: 1, effort: 1 }); const up = tip();
    poseEagle(rig, { ...restPose(), flap: -1, effort: 1 }); const down = tip();
    expect(up - down).toBeGreaterThan(0.4);
  });
  it('makes a big nest of sticks with four downy eaglets sitting inside it', () => {
    const nest = createNest(new THREE.Vector3(-1.2, 0, 0), 0.3);
    const box = new THREE.Box3().setFromObject(nest.group), size = box.getSize(new THREE.Vector3());
    expect(size.x).toBeGreaterThan(2.2);
    expect(nest.eaglets).toHaveLength(4);
    for (const chick of nest.eaglets) expect(Math.hypot(chick.home.x, chick.home.z)).toBeLessThan(nest.radius * 0.7);
  });
  it('builds a frog that can sit, leap and thrash', () => {
    const frog = createFrog();
    poseFrog(frog, { crouch: 1, extend: 0, kick: 0, mouth: 0, breath: 1, time: 1 });
    const sitting = new THREE.Box3().setFromObject(frog.group).getSize(new THREE.Vector3());
    poseFrog(frog, { crouch: 0, extend: 1, kick: 0, mouth: 0, breath: 0, time: 1 });
    const leaping = new THREE.Box3().setFromObject(frog.group).getSize(new THREE.Vector3());
    expect(leaping.z).toBeGreaterThan(sitting.z);
    poseFrog(frog, { crouch: 0, extend: 0.7, kick: 1, mouth: 1, breath: 1, time: 2 });
    expect(frog.jaw.rotation.x).toBeGreaterThan(0.3);
  });
});

describe('eagle voices', () => {
  it('synthesises every sound as audible, bounded samples', () => {
    for (const sound of eagleSounds) {
      const samples = synthEagleSound(sound, 22050, 1);
      let peak = 0; for (const value of samples) peak = Math.max(peak, Math.abs(value));
      expect(samples.length, sound).toBeGreaterThan(22050 * 0.8);
      expect(peak, sound).toBeGreaterThan(0.3); expect(peak, sound).toBeLessThanOrEqual(1);
      expect(samples.every(Number.isFinite), sound).toBe(true);
    }
  });
});
