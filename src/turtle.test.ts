import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { TurtleLife, callDuration, callInterval, createTortoise, createTurtle, headNod, planPondProps } from './turtle';
import type { TurtleHooks } from './turtle';
import { advanceAnimalWarning, animalCallDuration, animalCallInterval } from './wildlife';
import { synthTortoiseCall, synthTurtleCall } from './turtle-voice';
import type { WaterField } from './fish';
import { groundHeight, pond, streamCenter, streamHalfWidth, waterSurface } from './world';
import { randomGenerator } from './models';

const field: WaterField = {
  surface: waterSurface, ground: groundHeight, pond,
  river: z => ({ x: streamCenter(z), half: streamHalfWidth(z) }), riverZ: [-95, 100],
};

describe('turtles', () => {
  it('builds a turtle with shell, head, four legs and tail', () => {
    const turtle = createTurtle();
    for (const name of ['body', 'head', 'tail', 'legFL', 'legFR', 'legBL', 'legBR']) expect(turtle.getObjectByName(name)).toBeDefined();
  });
  it('places the log and stone in deep pond water, with perches above the surface', () => {
    const props = planPondProps(field), level = waterSurface(pond.x, pond.z)!;
    expect(props.logs).toHaveLength(3); expect(props.stones.length).toBeGreaterThanOrEqual(4); expect(props.perches.length).toBeGreaterThanOrEqual(10);
    for (const perch of props.perches) {
      expect(perch.y).toBeGreaterThan(level + 0.05);
      expect(waterSurface(perch.entry.x, perch.entry.z)).toBeDefined();
      expect(waterSurface(perch.x, perch.z)).toBeDefined();
    }
  });
  it('keeps basking turtles clear of the log branches', () => {
    const props = planPondProps(field);
    for (const perch of props.perches.filter(item => item.name.startsWith('log'))) {
      const body = new THREE.Vector3(perch.x, perch.y + 0.05, perch.z);
      for (const branch of props.logs.flatMap(log => log.branches)) for (let step = 0; step <= 40; step++) {
        const point = branch.curve.getPointAt(step / 40);
        expect(point.distanceTo(body), `${perch.name} near branch`).toBeGreaterThan(0.45);
      }
    }
  });
  it('swims slowly, climbs onto the wood and stone, rests, then swims again', () => {
    const life = new TurtleLife(new THREE.Scene(), field, randomGenerator(3)), viewer = new THREE.Vector3(60, 1.7, 90);
    expect(life.turtles).toHaveLength(7);
    const seen = new Set<string>(), basked = new Set<string>(), perchNames = new Set<string>();
    let maxSpeed = 0, rested = 0;
    for (let step = 0; step < 60 * 900; step++) {
      life.update(1 / 60, viewer);
      for (const turtle of life.turtles) {
        seen.add(turtle.state);
        if (turtle.state === 'bask') { basked.add(turtle.perch!.name.split('-')[0]); perchNames.add(turtle.perch!.name); expect(turtle.y).toBeGreaterThan(waterSurface(turtle.x, turtle.z)! + 0.03); }
        if (turtle.state === 'swim' || turtle.state === 'approach') {
          maxSpeed = Math.max(maxSpeed, turtle.speed);
          expect(waterSurface(turtle.x, turtle.z), 'turtle left the pond').toBeDefined();
          expect(turtle.y).toBeLessThan(waterSurface(turtle.x, turtle.z)!);
        }
      }
      rested = life.turtles.filter(turtle => turtle.state === 'bask').length || rested;
    }
    for (const state of ['swim', 'approach', 'climb', 'bask', 'slide']) expect(seen.has(state), state).toBe(true);
    expect(basked.has('log') && basked.has('stone')).toBe(true);
    expect(maxSpeed).toBeLessThan(0.3);
    expect(rested).toBeGreaterThan(0);
    expect(life.turtles.every(turtle => turtle.state !== 'swim' || !turtle.perch)).toBe(true);
  }, 120000);
  it('actually travels across the pond, at the surface and below it, instead of turning on the spot', () => {
    const life = new TurtleLife(new THREE.Scene(), field, randomGenerator(8)), viewer = new THREE.Vector3(60, 1.7, 90);
    const swimmer = life.turtles.find(turtle => turtle.state === 'swim')!, seen: number[] = [];
    let travelled = 0, previous = { x: swimmer.x, z: swimmer.z };
    for (let step = 0; step < 60 * 240; step++) {
      life.update(1 / 60, viewer);
      if (swimmer.state !== 'swim') { previous = { x: swimmer.x, z: swimmer.z }; continue; }
      travelled += Math.hypot(swimmer.x - previous.x, swimmer.z - previous.z); previous = { x: swimmer.x, z: swimmer.z };
      seen.push(waterSurface(swimmer.x, swimmer.z)! - swimmer.y);
    }
    expect(travelled).toBeGreaterThan(4);
    expect(Math.max(...seen) - Math.min(...seen)).toBeGreaterThan(0.05);
  });
  it('keeps its call timing in step with wildlife', () => {
    expect(callInterval).toBe(animalCallInterval); expect(callDuration).toBe(animalCallDuration);
  });
  it('calls three times, nodding a different way each time, then slips into the water', () => {
    const life = new TurtleLife(new THREE.Scene(), field, randomGenerator(3)), calls: number[] = [];
    const basking = life.turtles.find(turtle => turtle.state === 'bask')!;
    const hooks: TurtleHooks = { advance: advanceAnimalWarning, cry: (animal, _distance, first) => { if (animal === basking.animal) calls.push(first ? 1 : 0); }, flee: animal => { if (animal === basking.animal) calls.push(-1); } };
    const walker = new THREE.Vector3(basking.x + 1.5, 1.7, basking.z);
    const nods: number[] = [];
    for (let step = 0; step < 60 * 14; step++) {
      life.update(1 / 60, walker, hooks);
      if (basking.state === 'slide' || basking.state === 'swim') break;
    }
    expect(calls.filter(call => call >= 0)).toHaveLength(3);
    expect(calls).toContain(-1);
    expect(['slide', 'swim']).toContain(basking.state);
    for (const index of [0, 1, 2]) nods.push(Math.max(...Array.from({ length: 200 }, (_, step) => Math.abs(headNod(0, index, step / 100).pitch))) * 10 + Math.max(...Array.from({ length: 200 }, (_, step) => Math.abs(headNod(0, index, step / 100).yaw))));
    expect(new Set(nods.map(value => value.toFixed(2))).size).toBe(3);
  });
  it('builds a tortoise and synthesises both voices', () => {
    const tortoise = createTortoise();
    expect((tortoise.userData.legs as unknown[]).length).toBe(4);
    expect(tortoise.userData.tortoiseHead).toBeDefined();
    for (const call of [synthTortoiseCall(44100, 1), synthTurtleCall(44100, 1)]) {
      expect(call.length).toBe(88200);
      expect(call.reduce((top, value) => Math.max(top, value), 0)).toBeGreaterThan(0.3);
      expect(call.every(Number.isFinite)).toBe(true);
    }
  });
});
