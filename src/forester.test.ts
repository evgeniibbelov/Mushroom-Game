import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Forester, MEETING_DISTANCE, animateForester, attachForesterModel, createForesterMesh, foresterRig, meetingSpot, relaxHands } from './forester';
import { pickVoice } from './forester-voice';

const player = (x: number, z: number, fx = 0, fz = -1) => ({ x, z, moving: true, quiet: false, fx, fz });

/** Minimal skinned-free stand-in: named bones plus idle/walk/run clips. */
function fakeAvatar(): { scene: THREE.Group; animations: THREE.AnimationClip[] } {
  const scene = new THREE.Group(), names = ['Hips', 'Spine2', 'Neck', 'Head', 'RightArm', 'RightForeArm', 'LeftArm', 'LeftForeArm'];
  let parent: THREE.Object3D = scene;
  for (const name of names) { const bone = new THREE.Bone(); bone.name = name; parent.add(bone); if (name === 'Hips' || name === 'Neck') parent = bone; }
  const face = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial()) as THREE.Mesh & { morphTargetDictionary: Record<string, number>; morphTargetInfluences: number[] };
  face.name = 'Wolf3D_Head'; face.morphTargetDictionary = { mouthOpen: 0 }; face.morphTargetInfluences = [0]; scene.add(face);
  const clip = (name: string, angle: number) => new THREE.AnimationClip(name, 1, [new THREE.QuaternionKeyframeTrack('Hips.quaternion', [0, 1], [...new THREE.Quaternion().toArray(), ...new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), angle).toArray()])]);
  return { scene, animations: [clip('idle', 0.01), clip('walk', 0.3), clip('run', 0.5)] };
}

describe('forester model rig', () => {
  it('starts as an empty root and gains a rig with speech morphs and clips', () => {
    const person = createForesterMesh();
    expect(person.children).toHaveLength(0); expect(foresterRig(person)).toBeUndefined();
    const rig = attachForesterModel(person, fakeAvatar());
    expect(foresterRig(person)).toBe(rig); expect(rig.mouth).toHaveLength(1);
    for (const name of ['head', 'rightArm', 'rightForeArm', 'spine'] as const) expect(rig.bones[name], name).toBeDefined();
  });
  it('blends idle, walk and run by speed', () => {
    const rig = attachForesterModel(createForesterMesh(), fakeAvatar()), person = rig.mixer.getRoot() as THREE.Object3D;
    const root = person.parent!;
    for (let frame = 0; frame < 60; frame++) animateForester(root, 1 / 60, 1.7, false);
    expect(rig.actions.walk.getEffectiveWeight()).toBeGreaterThan(0.9); expect(rig.actions.idle.getEffectiveWeight()).toBeLessThan(0.1);
    for (let frame = 0; frame < 60; frame++) animateForester(root, 1 / 60, 3.8, false);
    expect(rig.actions.run.getEffectiveWeight()).toBeGreaterThan(0.9);
    for (let frame = 0; frame < 90; frame++) animateForester(root, 1 / 60, 0, false);
    expect(rig.actions.idle.getEffectiveWeight()).toBeGreaterThan(0.9);
  });
  it('opens and closes the mouth only while speaking', () => {
    const person = createForesterMesh(), rig = attachForesterModel(person, fakeAvatar());
    const influences = new Set<number>();
    for (let frame = 0; frame < 240; frame++) { animateForester(person, 1 / 60, 0, true); influences.add(Math.round(rig.mouth[0].morphTargetInfluences![0] * 20)); }
    expect(Math.max(...influences)).toBeGreaterThan(3); expect(Math.min(...influences)).toBe(0);
    for (let frame = 0; frame < 60; frame++) animateForester(person, 1 / 60, 0, false);
    expect(rig.mouth[0].morphTargetInfluences![0]).toBeLessThan(0.01);
  });
  it('adds head and arm gestures only while talking', () => {
    const person = createForesterMesh(), rig = attachForesterModel(person, fakeAvatar());
    const arm = rig.bones.rightForeArm!, quiet = new Set<number>(), talking = new Set<number>();
    for (let frame = 0; frame < 240; frame++) { animateForester(person, 1 / 60, 0, false); quiet.add(Math.round(arm.quaternion.x * 1e4)); }
    for (let frame = 0; frame < 240; frame++) { animateForester(person, 1 / 60, 0, true); talking.add(Math.round(arm.quaternion.x * 1e4)); }
    expect(Math.max(...talking) - Math.min(...talking)).toBeGreaterThan(Math.max(...quiet) - Math.min(...quiet) + 50);
  });
});

describe('forester hands', () => {
  it('curls the fingers and folds the thumb in on both hands, mirrored', () => {
    const root = new THREE.Group();
    for (const side of ['Left', 'Right']) for (const finger of ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb']) for (const joint of [1, 2, 3]) { const bone = new THREE.Bone(); bone.name = `${side}Hand${finger}${joint}`; root.add(bone); }
    relaxHands(root);
    const angle = (name: string) => new THREE.Euler().setFromQuaternion(root.getObjectByName(name)!.quaternion);
    expect(angle('LeftHandIndex2').z).toBeGreaterThan(0.2); expect(angle('RightHandIndex2').z).toBeCloseTo(-angle('LeftHandIndex2').z, 5);
    expect(angle('LeftHandThumb1').y).toBeGreaterThan(0.3); expect(angle('RightHandThumb1').y).toBeCloseTo(-angle('LeftHandThumb1').y, 5);
  });
});

describe('forester voice choice', () => {
  const voice = (name: string, lang: string, localService = true) => ({ name, lang, localService }) as SpeechSynthesisVoice;
  it('prefers natural English voices and skips novelty or non-English ones', () => {
    const picked = pickVoice([voice('Zarvox', 'en-US'), voice('Anna', 'de-DE'), voice('Samantha', 'en-US'), voice('Microsoft Ryan Online (Natural) - English (United Kingdom)', 'en-GB', false), voice('Daniel', 'en-GB')]);
    expect(picked?.name).toContain('Natural');
    expect(pickVoice([voice('Anna', 'de-DE')])).toBeUndefined();
  });
});

describe('forester meeting position', () => {
  it('stands directly in front of the person at conversation distance', () => {
    expect(meetingSpot(player(10, 20, 0, -1))).toEqual({ x: 10, z: 20 - MEETING_DISTANCE });
    const east = meetingSpot(player(0, 0, 1, 0)); expect(east.x).toBeCloseTo(MEETING_DISTANCE); expect(east.z).toBeCloseTo(0);
  });
  it('walks round a person he reaches from behind and ends in front of them', () => {
    for (const [fx, fz] of [[0, -1], [1, 0], [-0.6, 0.8]]) {
      const forester = new Forester(); forester.mode = 'approaching';
      const me = player(5, 5, fx, fz);
      forester.position = { x: me.x - fx * 12, z: me.z - fz * 12 };
      let steps = 0;
      while (forester.mode === 'approaching' && steps++ < 3000) forester.update(1 / 30, me, true);
      expect(forester.mode).toBe('questioning');
      const front = meetingSpot(me);
      expect(forester.position.x).toBeCloseTo(front.x, 1); expect(forester.position.z).toBeCloseTo(front.z, 1);
      expect((forester.position.x - me.x) * fx + (forester.position.z - me.z) * fz).toBeGreaterThan(1.5);
    }
  });
  it('never cuts through the person while rounding them', () => {
    const forester = new Forester(); forester.mode = 'approaching'; const me = player(0, 0, 0, -1);
    forester.position = { x: 0, z: 9 }; let closest = Infinity, steps = 0;
    while (forester.mode === 'approaching' && steps++ < 3000) { forester.update(1 / 30, me, true); closest = Math.min(closest, Math.hypot(forester.position.x, forester.position.z)); }
    expect(closest).toBeGreaterThan(1.5);
  });
  it('re-aims at the new front when the person turns during the approach', () => {
    const forester = new Forester(); forester.mode = 'approaching';
    forester.position = { x: 0, z: -10 };
    forester.update(1 / 30, player(0, 0, 0, -1), true);
    forester.update(1 / 30, player(0, 0, 0, 1), true);
    expect(Math.abs(forester.destination.x)).toBeCloseTo(3, 0); expect(forester.destination.z).toBeCloseTo(1.2, 0);
  });
});

describe('forester dialogue', () => {
  const meet = (forester: Forester, weight = 500, disturbances = 0) => {
    if (forester.mode === 'leaving') { // let him walk off and come back on a later patrol
      const far = { x: 0, z: 0, moving: false, quiet: true };
      forester.update(200, far, false); forester.update(200, far, false);
    }
    forester.mode = 'questioning'; return forester.inspect(weight, disturbances)!;
  };
  it('greets, introduces himself, explains the rules and only then gives his statement on the first meeting', () => {
    const report = meet(new Forester());
    expect(report.firstMeeting).toBe(true);
    expect(report.dialogue.map(line => line.kind)).toEqual(['greeting', 'introduction', 'rules', 'statement']);
    expect(report.dialogue[1].text).toMatch(/forester/i); expect(report.dialogue[1].text).toMatch(/duty/i);
    expect(report.dialogue[2].text).toMatch(/two kilograms/i);
  });
  it('only greets and gives the statement on later meetings', () => {
    const forester = new Forester(); meet(forester); forester.release();
    const second = meet(forester);
    expect(second.firstMeeting).toBe(false);
    expect(second.dialogue.map(line => line.kind)).toEqual(['greeting', 'statement']);
    forester.release(); expect(meet(forester).dialogue.map(line => line.kind)).toEqual(['greeting', 'statement']);
  });
  it('treats a new walk as a first meeting again', () => {
    const forester = new Forester(); meet(forester); forester.reset();
    expect(meet(forester).firstMeeting).toBe(true);
  });
  it('keeps the statement after the introduction and carries both offences', () => {
    const report = meet(new Forester(), 2500, 3);
    const statements = report.dialogue.filter(line => line.kind === 'statement');
    expect(statements).toHaveLength(2); expect(report.dialogue.at(-1)?.kind).toBe('statement');
    expect(statements[0].text).toMatch(/warning/i);
  });
});

describe('forester inspections', () => {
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
    forester.position = { x: 30, z: -1.9 };
    forester.update(0, { x: 30, z: 0, moving: false, quiet: true }, true);
    expect(forester.mode).toBe('questioning');
    forester.reset(); expect(forester.mode).toBe('absent'); expect(forester.totalFines).toBe(0);
  });
});