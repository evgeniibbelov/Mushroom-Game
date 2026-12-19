import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { SnakeKind } from './snake';
import { SnakeLife, createSnake, shapeBody, hissDistance, snakeCallInterval, snakeKinds, snakePopulation } from './snake';
import { planPondProps } from './turtle';
import type { TurtleHooks } from './turtle';
import { advanceAnimalWarning, animalCallInterval, animalNames, animalRules } from './wildlife';
import { synthSnakeHiss } from './turtle-voice';
import type { WaterField } from './fish';
import { groundHeight, pond, streamCenter, streamDistance, streamHalfWidth, waterSurface } from './world';
import { randomGenerator } from './models';

const field: WaterField = {
  surface: waterSurface, ground: groundHeight, pond,
  river: z => ({ x: streamCenter(z), half: streamHalfWidth(z) }), riverZ: [-95, 100],
};
const props = planPondProps(field);
const make = (seed: number, counts: Partial<Record<SnakeKind, number>> = snakePopulation) => new SnakeLife(new THREE.Scene(), field, randomGenerator(seed), props, {
  counts, walkable: (x, z) => streamDistance(x, z) > 2.5 && Math.abs(x) < 100 && Math.abs(z) < 100, spot: random => ({ x: 20 + random() * 30, z: -40 + random() * 30 }),
});

describe('snakes', () => {
  it('builds all three kinds with body, head, jaw and tongue', () => {
    for (const kind of snakeKinds) {
      const snake = createSnake(kind);
      for (const name of ['body', 'head', 'jaw', 'tongue']) expect(snake.getObjectByName(name), `${kind} ${name}`).toBeDefined();
      expect(animalNames[kind].english.length).toBeGreaterThan(0);
      expect(animalRules[kind].flee).toBe(hissDistance);
    }
    expect(animalNames.adder.english).toContain('venomous');
  });
  it('keeps the population: 2 grass snakes, 5 smooth snakes, 3 adders', () => {
    const life = make(5);
    for (const kind of snakeKinds) expect(life.snakes.filter(snake => snake.kind === kind)).toHaveLength(snakePopulation[kind]);
    expect(snakePopulation).toMatchObject({ 'grass-snake': 2, 'smooth-snake': 5, adder: 3 });
  });
  it('swims constantly, crawls out onto the bank, rests, and swims again', () => {
    const life = make(7, { 'grass-snake': 2, 'smooth-snake': 0, adder: 0 }), viewer = new THREE.Vector3(60, 1.7, 90);
    expect(life.banks.length).toBeGreaterThan(3);
    const seen = new Set<string>();
    for (let step = 0; step < 60 * 700; step++) {
      life.update(1 / 60, viewer);
      for (const snake of life.snakes) {
        seen.add(snake.state);
        if (snake.state === 'swim') {
          expect(waterSurface(snake.x, snake.z), 'snake left the pond').toBeDefined();
          expect(snake.speed).toBeGreaterThan(0.15);
        }
        if (snake.state === 'rest') expect(waterSurface(snake.x, snake.z)).toBeUndefined();
      }
    }
    for (const state of ['swim', 'toBank', 'crawlOut', 'rest', 'crawlIn']) expect(seen.has(state), state).toBe(true);
    for (const snake of life.snakes) for (const value of snake.spine) expect(Number.isFinite(value)).toBe(true);
  }, 120000);
  it('never wriggles its body while the head is not moving, and never stays wedged', () => {
    const life = make(23, { 'grass-snake': 2, 'smooth-snake': 5, adder: 3 }), viewer = new THREE.Vector3(60, 1.7, 90);
    let worstStuck = 0;
    for (let step = 0; step < 60 * 400; step++) {
      const before = life.snakes.map(snake => ({ x: snake.x, z: snake.z, wave: snake.wave }));
      life.update(1 / 60, viewer);
      life.snakes.forEach((snake, index) => {
        if (Math.hypot(snake.x - before[index].x, snake.z - before[index].z) < 1e-9) expect(snake.wave).toBe(before[index].wave);
        worstStuck = Math.max(worstStuck, snake.stuck);
      });
    }
    expect(worstStuck).toBeLessThan(4);
  }, 120000);
  it('hisses three times at 3 m on the bank, then crawls back to the water and swims off', () => {
    expect(snakeCallInterval).toBe(animalCallInterval);
    const life = make(7, { 'grass-snake': 2, 'smooth-snake': 0, adder: 0 }), calls: number[] = [];
    const resting = life.snakes.find(snake => snake.state === 'rest')!;
    const hooks: TurtleHooks = { advance: advanceAnimalWarning, cry: (animal, _d, first) => { if (animal === resting.animal) calls.push(first ? 1 : 0); }, flee: animal => { if (animal === resting.animal) calls.push(-1); } };
    const walker = new THREE.Vector3(resting.x + 2.9, 1.7, resting.z);
    for (let step = 0; step < 60 * 6; step++) { life.update(1 / 60, new THREE.Vector3(resting.x + 2.9, 1.7, resting.z), hooks); if (calls.length) break; }
    expect(calls).toEqual([1]);
    const at = { x: resting.x, z: resting.z };
    for (let step = 0; step < 60 * 40 && resting.state !== 'swim'; step++) life.update(1 / 60, walker, hooks);
    expect(calls.filter(call => call >= 0)).toHaveLength(3);
    expect(calls).toContain(-1);
    expect(resting.state).toBe('swim');
    expect(Math.hypot(at.x - resting.x, at.z - resting.z)).toBeGreaterThan(0.3);
    expect(waterSurface(resting.x, resting.z)).toBeDefined();
  });
  it('does not hiss when approached at 4 m', () => {
    const life = make(7, { 'grass-snake': 2, 'smooth-snake': 0, adder: 0 }), resting = life.snakes.find(snake => snake.state === 'rest')!, calls: number[] = [];
    const hooks: TurtleHooks = { advance: advanceAnimalWarning, cry: () => calls.push(1), flee: () => calls.push(-1) };
    for (let step = 0; step < 60 * 5; step++) life.update(1 / 60, new THREE.Vector3(resting.x + 4, 1.7, resting.z), hooks);
    expect(calls).toHaveLength(0);
    expect(resting.state).toBe('rest');
  });
  it('forest snakes wander, rear up and hiss three times with tongue out, then flee fast', () => {
    const life = make(11, { 'grass-snake': 0, 'smooth-snake': 5, adder: 3 });
    for (const kind of ['smooth-snake', 'adder'] as const) {
      const snake = life.snakes.find(item => item.kind === kind)!, calls: number[] = [];
      const hooks: TurtleHooks = { advance: advanceAnimalWarning, cry: (animal, _d, first) => { if (animal === snake.animal) calls.push(first ? 1 : 0); }, flee: animal => { if (animal === snake.animal) calls.push(-1); } };
      const far = new THREE.Vector3(snake.x, 1.7, snake.z + 200);
      const wandered = new Set<string>();
      for (let step = 0; step < 60 * 400; step++) { life.update(1 / 60, far, hooks); wandered.add(snake.state); }
      expect(wandered.has('wander'), `${kind} wanders`).toBe(true);
      const walker = new THREE.Vector3(snake.x + 2.5, 1.7, snake.z);
      let raised = 0, tongue = false, topSpeed = 0;
      for (let step = 0; step < 60 * 40; step++) {
        life.update(1 / 60, walker, hooks);
        if (snake.animal.warning) { raised = Math.max(raised, snake.raise); tongue ||= snake.tongue.visible; }
        topSpeed = Math.max(topSpeed, snake.speed);
        if (kind === 'adder' && snake.state === 'strike') { calls.pop(); break; }
        if (snake.state === 'flee' && Math.hypot(snake.x - walker.x, snake.z - walker.z) > 10) break;
      }
      expect(calls.filter(call => call >= 0), kind).toHaveLength(3);
      expect(raised).toBeGreaterThan(0.9); expect(tongue).toBe(true);
      if (kind === 'adder') continue;
      expect(topSpeed).toBeGreaterThan(0.5);
      expect(Math.hypot(snake.x - walker.x, snake.z - walker.z)).toBeGreaterThan(10);
    }
  }, 120000);
  it('an adder that is still approached after hissing shows its fangs and bites; backing off makes it flee', () => {
    for (const backOff of [false, true]) {
      const life = make(13, { 'grass-snake': 0, 'smooth-snake': 0, adder: 1 }), snake = life.snakes[0], bites: string[] = [];
      life.onBite = kind => bites.push(kind);
      const hooks: TurtleHooks = { advance: advanceAnimalWarning, cry: () => {}, flee: () => {} };
      const walker = new THREE.Vector3(snake.x + 2.5, 1.7, snake.z);
      let fangs = false, struck = false;
      for (let step = 0; step < 60 * 20 && !bites.length; step++) {
        life.update(1 / 60, walker, hooks);
        if (snake.state === 'strike') {
          struck = true; fangs ||= snake.head.getObjectByName('fangs')!.visible;
          if (backOff) { walker.x = snake.x + 6; }
        }
        if (backOff && struck && snake.state === 'flee') break;
      }
      expect(struck).toBe(true); expect(fangs).toBe(true);
      if (backOff) { expect(bites).toHaveLength(0); expect(snake.state).toBe('flee'); } else expect(bites).toEqual(['adder']);
    }
  });
  it('harmless snakes never bite', () => {
    const life = make(17, { 'grass-snake': 2, 'smooth-snake': 5, adder: 0 }), bites: string[] = [];
    life.onBite = kind => bites.push(kind);
    const hooks: TurtleHooks = { advance: advanceAnimalWarning, cry: () => {}, flee: () => {} };
    for (const snake of life.snakes) for (let step = 0; step < 60 * 15; step++) life.update(1 / 60, new THREE.Vector3(snake.x + 2.5, 1.7, snake.z), hooks);
    expect(bites).toHaveLength(0);
  });
  it('keeps the body bounds current as it bends so the crosshair can find it', () => {
    const body = createSnake('adder', 0.7).userData.snakeBody as THREE.Mesh;
    const rings = body.geometry.getAttribute('position').count / 12, spine = new Float32Array(rings * 3);
    for (let ring = 0; ring < rings; ring++) spine[ring * 3] = 5 + ring * 0.02;
    shapeBody(body.geometry, spine, 'adder');
    expect(body.geometry.boundingSphere!.center.x).toBeGreaterThan(4);
  });
  it('synthesises hisses', () => {
    for (const deep of [0, 1, 2]) {
      const call = synthSnakeHiss(44100, 1, 2, deep);
      expect(call.length).toBe(88200); expect(call.every(Number.isFinite)).toBe(true);
      expect(call.reduce((top, value) => Math.max(top, Math.abs(value)), 0)).toBeGreaterThan(0.3);
    }
  });
});
