import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { desert, desertAmount, inDesertRect } from './desert';
import { DesertLife, burrowCount, desertPopulation, scorpionRanges, scorpionSwings, scorpionSwingTime } from './desert-life';
import type { DesertHooks } from './desert-life';
import { planDesertSites, desertFloraCounts } from './desert-flora';
import { createCamel, createScorpion, createSuslik, createLizard, createTarantula, createBeetle } from './desert-models';
import { desertSynth } from './desert-voice';
import { desertSnakePopulation, createSnake, isVenomous, desertSnakeKinds } from './snake';
import { animalNames } from './wildlife';
import { groundHeight, inWorld, clampToWorld } from './world';
import { randomGenerator } from './models';

const field = { ground: () => 0, walkable: (x: number, z: number) => inDesertRect(x, z, 8) && desertAmount(x, z) > 0.85, spot: (random: () => number) => ({ x: 160 + random() * 120, z: -60 + random() * 120 }) };
const quiet = () => {
  const events = { sounds: [] as string[], stung: [] as string[], discovered: 0, cries: 0 };
  const hooks: DesertHooks = {
    advance: () => false, cry: () => { events.cries++; }, sound: sound => { events.sounds.push(sound); }, discover: () => { events.discovered++; }, stung: kind => { events.stung.push(kind); },
  };
  return { events, hooks };
};

describe('the desert', () => {
  it('lies in the south-east and is playable', () => {
    expect(inWorld(220, 0, 0)).toBe(true); expect(inWorld(300, 90, 4)).toBe(true); expect(inWorld(340, 0, 0)).toBe(false);
    const clamped = clampToWorld(400, 0, 1); expect(clamped.x).toBeLessThanOrEqual(desert.x1);
    for (const [x, z] of [[130, 0], [200, 60], [300, -90], [250, 100]]) expect(Number.isFinite(groundHeight(x, z))).toBe(true);
  });
  it('blends from forest (0) to open sand (1)', () => {
    expect(desertAmount(0, 0)).toBe(0); expect(desertAmount(30, 20)).toBe(0); expect(desertAmount(220, 40)).toBe(1);
    let previous = -1;
    for (let x = 70; x <= 140; x += 5) { const amount = desertAmount(x, 40); expect(amount).toBeGreaterThanOrEqual(previous); previous = amount; }
    expect(desertAmount(110, 40)).toBeGreaterThan(0.1); expect(desertAmount(110, 40)).toBeLessThan(0.9);
  });
  it('scatters its plants inside the sand', () => {
    const sites = planDesertSites(() => 0, randomGenerator(3));
    for (const kind of Object.keys(desertFloraCounts) as (keyof typeof desertFloraCounts)[]) expect(sites.filter(site => site.kind === kind).length).toBeGreaterThan(desertFloraCounts[kind] * 0.5);
    for (const site of sites) expect(inDesertRect(site.x, site.z, 0)).toBe(true);
  });
});

describe('desert animals', () => {
  it('builds every model and voice', () => {
    expect(createCamel('bactrian-camel').humps).toHaveLength(2); expect(createCamel('dromedary').humps).toHaveLength(1);
    expect(createCamel('dromedary-calf').calf).toBe(true); expect(createScorpion('scorpion-large').tail).toHaveLength(5);
    for (const make of [() => createSuslik(), () => createLizard('monitor'), () => createLizard('agama'), () => createTarantula(), () => createBeetle('scarab'), () => createBeetle('darkling-beetle')]) expect(make().root.children.length).toBeGreaterThan(0);
    for (const synth of Object.values(desertSynth)) { const samples = synth(22050, 2, 2); expect(samples.length).toBe(44100); expect(Math.max(...samples.map(Math.abs))).toBeGreaterThan(0.2); }
    for (const kind of Object.keys(desertPopulation)) expect(animalNames[kind as keyof typeof animalNames].russian.length).toBeGreaterThan(2);
  });
  it('spawns the intended populations inside the desert, with burrows', () => {
    const life = new DesertLife(new THREE.Scene(), field, randomGenerator(11));
    for (const [kind, count] of Object.entries(desertPopulation)) expect(life.animals.filter(animal => animal.kind === kind), kind).toHaveLength(count);
    expect(life.burrows).toHaveLength(burrowCount);
    for (const animal of life.animals) expect(inDesertRect(animal.mesh.position.x, animal.mesh.position.z, 0), animal.kind).toBe(true);
    const camels = life.camels.map(camel => camel.kind);
    expect(camels.filter(kind => kind === 'bactrian-camel')).toHaveLength(2); expect(camels.filter(kind => kind === 'dromedary')).toHaveLength(2);
    expect(life.critters.filter(critter => critter.kind === 'suslik').every(critter => critter.burrow >= 0)).toBe(true);
  });
  it('camels stay and come closer instead of fleeing, and never disturb the forester', () => {
    const life = new DesertLife(new THREE.Scene(), field, randomGenerator(5)), { hooks, events } = quiet(), camel = life.camels[0];
    const viewer = new THREE.Vector3(camel.x + 12, 1.7, camel.z);
    for (let step = 0; step < 60 * 40; step++) life.update(1 / 60, viewer, hooks);
    expect(Math.hypot(camel.x - viewer.x, camel.z - viewer.z)).toBeLessThan(6);
    expect(events.sounds.some(sound => ['bactrian-bleat', 'dromedary-groan', 'camel-calf', 'camel-snort'].includes(sound))).toBe(true);
    expect(events.cries).toBe(0); expect(events.stung).toHaveLength(0);
  });
  for (const kind of ['scorpion-large', 'scorpion', 'scorpion-small'] as const) {
    it(`${kind} stings after three tail swings if the walker stays in range, and calms if the walker leaves`, () => {
      const range = scorpionRanges[kind];
      const stay = new DesertLife(new THREE.Scene(), field, randomGenerator(8)), { hooks, events } = quiet(), scorpion = stay.scorpions.find(item => item.kind === kind)!;
      const viewer = new THREE.Vector3(scorpion.x + range.strike - 0.3, 1.7, scorpion.z);
      let swungAt = -1;
      for (let step = 0; step < 60 * 20 && !events.stung.length; step++) { stay.update(1 / 60, viewer, hooks); if (scorpion.state === 'threat' && scorpion.swings >= 2 && swungAt < 0) swungAt = step / 60; }
      expect(events.stung).toEqual([kind]); expect(events.sounds).toContain('scorpion-rattle');
      expect(swungAt).toBeGreaterThan((scorpionSwings - 1) * scorpionSwingTime * 0.8 - 0.1);
      const leave = new DesertLife(new THREE.Scene(), field, randomGenerator(8)), second = quiet(), other = leave.scorpions.find(item => item.kind === kind)!;
      const near = new THREE.Vector3(other.x + range.threat - 0.2, 1.7, other.z);
      for (let step = 0; step < 60 * 2; step++) leave.update(1 / 60, near, second.hooks);
      expect(other.state).toBe('threat');
      const far = new THREE.Vector3(other.x + range.threat + 3, 1.7, other.z);
      for (let step = 0; step < 60 * 12; step++) leave.update(1 / 60, far, second.hooks);
      expect(second.events.stung).toHaveLength(0); expect(other.state).not.toBe('threat');
    });
  }
  it('does not sting a walker who is within threat range but outside sting range', () => {
    const life = new DesertLife(new THREE.Scene(), field, randomGenerator(8)), { hooks, events } = quiet(), scorpion = life.scorpions[0], range = scorpionRanges[scorpion.kind];
    const viewer = new THREE.Vector3(scorpion.x + (range.threat + range.strike) / 2, 1.7, scorpion.z);
    for (let step = 0; step < 60 * 15; step++) life.update(1 / 60, viewer, hooks);
    expect(events.stung).toHaveLength(0);
  });
});

describe('desert snakes', () => {
  it('adds five kinds, three of them venomous', () => {
    expect(desertSnakeKinds).toHaveLength(5);
    expect(desertSnakeKinds.filter(isVenomous).sort()).toEqual(['cobra', 'halys', 'sand-viper']);
    expect(Object.values(desertSnakePopulation).reduce((sum, count) => sum + count, 0)).toBe(13);
    for (const kind of desertSnakeKinds) for (const name of ['body', 'head', 'jaw', 'tongue']) expect(createSnake(kind).getObjectByName(name), `${kind} ${name}`).toBeDefined();
    expect(createSnake('cobra').getObjectByName('hood')).toBeDefined();
  });
});
