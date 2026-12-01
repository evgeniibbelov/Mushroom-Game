import { afterEach, describe, expect, it, vi } from 'vitest';
import { Forester, createForesterMesh } from './forester';
import * as THREE from 'three';

function runFrames(figure: THREE.Group, seconds: number, pose: (time: number) => void): void {
  const frames = Math.round(seconds * 60);
  for (let frame = 1; frame <= frames; frame++) {
    const time = frame / 60;
    vi.spyOn(performance, 'now').mockReturnValue(1000 + time * 1000);
    pose(time); figure.updateMatrixWorld(true);
  }
}

function walk(figure: THREE.Group, time: number): void {
  for (const limb of figure.children) if (limb.name === 'leg' || limb.name === 'arm') {
    const stride = Math.sin(time * 7 + (limb.position.x < 0 ? 0 : Math.PI));
    limb.rotation.x = stride * (limb.name === 'arm' ? -0.25 : 0.34);
  }
}

describe('forester rendering', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it('has recognisable ranger details attached to the articulated rig', () => {
    const figure = createForesterMesh();
    for (const name of ['hat', 'rucksack', 'clipboard', 'badge', 'torso', 'radio', 'antenna', 'binoculars', 'pen']) expect(figure.getObjectByName(name), name).toBeDefined();
    expect(figure.getObjectByName('hat')?.parent?.name).toBe('head');
    expect(figure.getObjectByName('clipboard')?.parent?.name).toBe('elbow');
    for (const leg of figure.children.filter(child => child.name === 'leg')) expect(leg.getObjectByName('foot')?.parent?.name).toBe('knee');
  });

  it('keeps the triangle count and geometry instances modest', () => {
    const figure = createForesterMesh(), geometries = new Set<THREE.BufferGeometry>();
    let triangles = 0;
    figure.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return;
      geometries.add(object.geometry);
      triangles += (object.geometry.index?.count ?? object.geometry.attributes.position.count) / 3;
    });
    expect(triangles).toBeLessThan(20000);
    expect(geometries.size).toBeLessThan(25);
  });

  it('swings arms against legs with a bent elbow and levelled feet while walking', () => {
    const figure = createForesterMesh();
    const arm = figure.children.find(child => child.name === 'arm' && child.position.x < 0)!;
    const elbow = arm.getObjectByName('elbow')!;
    const bends: number[] = [], twists: number[] = [], feet: number[] = [];
    runFrames(figure, 1.5, time => {
      walk(figure, time);
      bends.push(elbow.rotation.x);
      twists.push(figure.getObjectByName('upper')!.rotation.y);
      feet.push(figure.getObjectByName('foot')!.rotation.x);
    });
    expect(Math.min(...bends)).toBeLessThan(-0.35); expect(Math.max(...bends)).toBeGreaterThan(-0.2);
    expect(Math.max(...twists)).toBeGreaterThan(0.05); expect(Math.min(...twists)).toBeLessThan(-0.05);
    expect(Math.max(...feet) - Math.min(...feet)).toBeGreaterThan(0.2);
  });

  it('adopts a distinct clipboard and gesture pose when standing still to question', () => {
    const figure = createForesterMesh();
    const arms = figure.children.filter(child => child.name === 'arm');
    const clipboardElbow = arms.find(a => a.position.x > 0)!.getObjectByName('elbow')!;
    const gestureElbow = arms.find(a => a.position.x < 0)!.getObjectByName('elbow')!;
    runFrames(figure, 1, time => walk(figure, time));
    const walking = { clipboard: clipboardElbow.rotation.x, gesture: gestureElbow.rotation.x };
    for (const limb of figure.children) if (limb.name === 'arm' || limb.name === 'leg') limb.rotation.x = 0;
    runFrames(figure, 2, () => undefined);
    expect(clipboardElbow.rotation.x).toBeLessThan(-1.3);
    expect(gestureElbow.rotation.x).toBeLessThan(-0.7);
    expect(gestureElbow.rotation.x).toBeLessThan(walking.gesture - 0.3);
    expect(figure.getObjectByName('upper')!.rotation.y).toBeCloseTo(0, 5);
  });

  it('breathes and moves its head while standing without touching limb swing', () => {
    const figure = createForesterMesh(), torso = figure.getObjectByName('torso')!, head = figure.getObjectByName('head')!;
    const widths = new Set<number>(), turns = new Set<number>();
    runFrames(figure, 6, () => { widths.add(torso.scale.x); turns.add(head.rotation.y); });
    expect(widths.size).toBeGreaterThan(10); expect(turns.size).toBeGreaterThan(10);
    for (const limb of figure.children) if (limb.name === 'leg') expect(limb.rotation.x).toBe(0);
  });
  it('animates the pen while questioning and the antenna while walking', () => {
    const figure = createForesterMesh(), pen = figure.getObjectByName('pen')!, antenna = figure.getObjectByName('antenna')!;
    const pens = new Set<number>(), tilts = new Set<number>();
    runFrames(figure, 3, () => pens.add(pen.rotation.z));
    runFrames(figure, 1.5, time => { walk(figure, time); tilts.add(antenna.rotation.z); });
    expect(Math.max(...pens) - Math.min(...pens)).toBeGreaterThan(0.1);
    expect(Math.max(...tilts) - Math.min(...tilts)).toBeGreaterThan(0.05);
  });
});

describe('forester inspections', () => {
  it('uses human-scale proportions and connected hip, knee, shoulder and elbow joints', () => {
    const figure = createForesterMesh(), size = new THREE.Box3().setFromObject(figure).getSize(new THREE.Vector3());
    expect(size.y).toBeGreaterThan(1.7); expect(size.y).toBeLessThan(1.95);
    expect(size.x).toBeLessThan(0.7);
    expect(figure.getObjectByName('head')).toBeDefined();
    const legs = figure.children.filter(child => child.name === 'leg');
    const arms = figure.children.filter(child => child.name === 'arm');
    expect(legs).toHaveLength(2); expect(arms).toHaveLength(2);
    for (const leg of legs) expect(leg.getObjectByName('knee')).toBeDefined();
    for (const arm of arms) expect(arm.getObjectByName('elbow')).toBeDefined();
  });
  it('warns separately first, fines subsequent weight and new disturbance offences', () => {
    const forester = new Forester();
    forester.mode = 'questioning';
    expect(forester.inspect(2100, 1)).toMatchObject({ fine: 0, totalFines: 0 });
    expect(forester.inspect(2100, 1)).toBeNull();
    forester.release();
    forester.update(200, { x: 0, z: 0, moving: false, quiet: true }, false);
    forester.update(200, { x: 0, z: 0, moving: false, quiet: true }, false);
    forester.mode = 'questioning';
    expect(forester.inspect(2100, 2)).toMatchObject({ fine: 2000, totalFines: 2000 });
  });
  it('does not punish exactly 2 kg or an already checked disturbance', () => {
    const forester = new Forester(); forester.mode = 'questioning';
    expect(forester.inspect(2000, 0)?.fine).toBe(0);
    expect(forester.warnings.weight).toBe(false);
  });
  it('can notice movement within 50m but not a quiet stationary player at that distance', () => {
    const forester = new Forester(); forester.mode = 'patrolling'; forester.position = { x: 0, z: 0 };
    forester.update(0, { x: 30, z: 0, moving: false, quiet: true }, true);
    expect(forester.mode).toBe('patrolling');
    forester.update(0, { x: 30, z: 0, moving: true, quiet: false }, true);
    expect(forester.mode).toBe('approaching');
    forester.position = { x: 29, z: 0 };
    forester.update(0, { x: 30, z: 0, moving: false, quiet: true }, true);
    expect(forester.mode).toBe('questioning');
    forester.reset(); expect(forester.mode).toBe('absent'); expect(forester.totalFines).toBe(0);
  });
});