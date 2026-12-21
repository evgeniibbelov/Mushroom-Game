import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BerryBasket, BerryField, berriesPerPick, buildBerryGeometry, berryKinds, berryPickPoints, berrySpecies, buildPlantTemplate } from './berries';
import { MushroomCollection } from './mushrooms';
import { bog, bogOffset, hummocks, poolField, pools } from './bog';

function random(seed = 3) { let state = seed; return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; }; }
const field = () => { const result = new BerryField(() => 0, () => true, kind => kind === 'cloudberry' ? [{ x: 1, z: 2 }, { x: 4, z: 2 }] : undefined); result.scatter(random()); return result; };

describe('berry plants', () => {
  it('offers seventeen edible and two poisonous kinds with Russian names', () => {
    expect(berryKinds.filter(kind => berrySpecies[kind].edible).map(kind => berrySpecies[kind].russian)).toEqual(['Черника', 'Брусника', 'Малина', 'Земляника', 'Костяника', 'Морошка', 'Голубика', 'Клюква', 'Каперсы', 'Опунция', 'Дереза (годжи)', 'Тсама (дикий арбуз)', 'Карисса (нум-нум)', 'Зизифус (саванная ююба)', 'Вишня степная', 'Шиповник', 'Терн']);
    expect(berryKinds.filter(kind => !berrySpecies[kind].edible).map(kind => berrySpecies[kind].russian)).toEqual(['Вороний глаз', 'Волчье лыко']);
  });

  it('builds a plant mesh with berry slots for every kind', () => {
    for (const kind of berryKinds) {
      const template = buildPlantTemplate(kind);
      expect(template.leaves.getAttribute('position').count).toBeGreaterThan(30);
      expect(template.slots.length).toBeGreaterThanOrEqual(berrySpecies[kind].berries[0]);
    }
  });

  it('plants every kind in patches', () => {
    const berries = field();
    for (const kind of berryKinds.filter(kind => berrySpecies[kind].habitats[0] !== 'bog')) expect(berries.plants.filter(plant => plant.kind === kind).length).toBeGreaterThan(8);
    expect(berries.remaining).toBeGreaterThan(300);
    expect(berries.plants.some(plant => plant.kind === 'cloudberry')).toBe(true);
  });

  it('aims at a plant in front of the finder and not behind it', () => {
    const berries = field(), plant = berries.plants[0], species = berrySpecies[plant.kind];
    const target = new THREE.Vector3(plant.x, species.centre * plant.scale, plant.z);
    const origin = target.clone().add(new THREE.Vector3(1.5, 0, 0)), direction = target.clone().sub(origin).normalize();
    expect(berries.aim(origin, direction)).not.toBeNull();
    expect(berries.aim(origin, direction.clone().negate())).toBeNull();
  });

  it('takes at most a handful per pick and empties the plant over time', () => {
    const berries = field(), plant = berries.plants[0], before = berries.remaining, total = plant.slots.length;
    const first = berries.pick(plant, new THREE.Vector3())!;
    expect(first.count).toBe(Math.min(berriesPerPick, total));
    expect(berries.remaining).toBe(before - first.count);
    for (let index = 0; index < 10; index++) berries.pick(plant, new THREE.Vector3());
    expect(berries.pick(plant, new THREE.Vector3())).toBeNull();
    expect(plant.slots.every(slot => slot.picked)).toBe(true);
  });

  it('scores edible picks up and poisonous picks down', () => {
    const berries = field();
    const bane = berries.plants.find(plant => plant.kind === 'baneberry')!, blue = berries.plants.find(plant => plant.kind === 'blueberry')!;
    expect(berries.pick(blue, new THREE.Vector3())!.points).toBe(berryPickPoints.edible);
    expect(berries.pick(bane, new THREE.Vector3())!.points).toBe(berryPickPoints.poisonous);
  });
});

describe('wild fruit of the open biomes', () => {
  it('has three edible kinds each in the desert, the savanna and the steppe', () => {
    for (const zone of ['desert', 'savanna', 'steppe']) expect(berryKinds.filter(kind => berrySpecies[kind].habitats[0] === zone && berrySpecies[kind].edible)).toHaveLength(3);
  });
  it('plants them only at the zone spots the world gives', () => {
    const spots = { x: 500, z: -100 };
    const result = new BerryField(() => 0, (x, z, kind) => kind !== 'tsamma' || x > 400, () => undefined, { patches: {}, spot: () => spots, zones: { tsamma: { patches: 5, spot: random => ({ x: 420 + random() * 100, z: random() * 100 }) } } });
    result.scatter(random());
    const melons = result.plants.filter(plant => plant.kind === 'tsamma');
    expect(melons.length).toBeGreaterThan(5);
    expect(melons.every(plant => plant.x > 400)).toBe(true);
  });
});

describe('berry fruit models', () => {
  it('builds a coloured fruit mesh for every kind', () => {
    for (const kind of berryKinds) {
      const geometry = buildBerryGeometry(kind);
      expect(geometry.getAttribute('position').count).toBeGreaterThan(100);
      expect(geometry.getAttribute('color')).toBeDefined();
      geometry.computeBoundingBox();
      expect(geometry.boundingBox!.max.y - geometry.boundingBox!.min.y).toBeLessThan(3.6);
    }
  });
});

describe('bog', () => {
  it('has hummocks high enough for cloudberries, clear of the pools', () => {
    expect(hummocks.filter(hummock => hummock.height > 0.3).length).toBeGreaterThan(8);
    for (const hummock of hummocks) expect(poolField(hummock.x, hummock.z)).toBeGreaterThan(1.2);
  });
  it('raises the ground on a hummock and sinks it in a pool', () => {
    const top = hummocks[0], pool = pools[0];
    expect(bogOffset(top.x, top.z, 0, 0)).toBeGreaterThan(bogOffset(top.x + top.radius * 3, top.z, 0, 0) + 0.1);
    expect(bogOffset(pool.x, pool.z, 0, 0)).toBeLessThan(-0.2);
    expect(bogOffset(bog.x + 80, bog.z, 0.3, 0)).toBe(0);
  });
});

describe('berry basket', () => {
  it('keeps its own totals and resets', () => {
    const basket = new BerryBasket();
    basket.add({ kind: 'blueberry', count: 4, grams: 4, edible: true, points: 2 });
    basket.add({ kind: 'blueberry', count: 2, grams: 2, edible: true, points: 2 });
    basket.add({ kind: 'daphne', count: 3, grams: 1.5, edible: false, points: -10 });
    expect(basket.count).toBe(9);
    expect(basket.grams).toBe(8);
    expect(basket.summary.map(entry => entry.kind)).toEqual(['blueberry', 'daphne']);
    basket.reset();
    expect(basket.count).toBe(0);
  });

  it('a poisonous pick that sinks the score ends the walk', () => {
    const collection = new MushroomCollection([]);
    expect(collection.award(2)).toBe(true);
    collection.award(berryPickPoints.poisonous);
    expect(collection.gameOver).toBe(true);
    expect(collection.award(2)).toBe(false);
  });
});
