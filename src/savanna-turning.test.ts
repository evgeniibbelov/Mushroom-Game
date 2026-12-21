import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { poseCreature } from './savanna-pose';
import type { Creature } from './savanna-life';
import type { Rig } from './savanna-pose';
import { savannaQuadKinds } from './savanna-photo';
import { savannaBirdKinds } from './savanna-kinds';

const o = () => new THREE.Group();
const leg = (x: number, front: boolean, stand: number) => ({ hip: o(), lower: o(), foot: o(), a: stand * 0.55, b: stand * 0.55, front, bend: 1, origin: new THREE.Vector3(x, 0, front ? 0.3 : -0.3) });
const quad = (stand: number): Rig => ({ type: 'quad', rig: { root: o(), body: o(), neck: o(), head: Object.assign(o(), { userData: {} }), jaw: o(), ears: [], tail: o(), legs: [leg(-0.15, true, stand), leg(0.15, true, stand), leg(-0.15, false, stand), leg(0.15, false, stand)], stand, headRest: new THREE.Vector3(), horns: [] } as never });
const birdLeg = (x: number, stand: number) => ({ hip: o(), lower: o(), foot: o(), a: stand * 0.5, b: stand * 0.5, front: false, bend: -1, origin: new THREE.Vector3(x, 0, 0) });
const bird = (stand: number): Rig => ({ type: 'bird', rig: { root: o(), body: o(), neck: o(), neckChain: [o(), o(), o()], head: o(), tail: o(), legs: [birdLeg(-0.07, stand), birdLeg(0.07, stand)], stand, wings: [o(), o()], headRest: new THREE.Vector3() } as never });
const aard = (): Rig => ({ type: 'aard', rig: { root: o(), body: o(), neck: o(), head: o(), snout: o(), tongue: new THREE.Mesh(), ears: [o(), o()], tail: o(), legs: [-1, 1, -1, 1].map((side, i) => ({ pivot: o(), front: i < 2, side, claws: o() })), stand: 0.5, length: 1.2, reach: 0.5 } as never });
const porc = (): Rig => ({ type: 'porc', rig: { root: o(), body: o(), neck: o(), head: o(), tail: o(), quills: o(), rattle: o(), legs: [0, 1, 2, 3].map(i => ({ pivot: o(), front: i < 2 })), stand: 0.25, length: 0.8 } as never });
const croc = (): Rig => ({ type: 'croc', jawClosed: 0, rig: { root: o(), body: o(), spine: [o(), o(), o(), o(), o(), o()], jaw: o(), legs: [o(), o(), o(), o()], length: 4, eyeHeight: 0.3 } });

/** Everything that holds a foot or a limb: its rotations are sampled to see whether the feet move during a turn on the spot. */
const limbs = (rig: Rig): THREE.Object3D[] => {
  if (rig.type === 'quad') return rig.rig.legs.flatMap(l => [l.hip, l.lower, l.foot]);
  if (rig.type === 'bird') return rig.rig.legs.flatMap(l => [l.hip, l.lower, l.foot]);
  if (rig.type === 'aard') return rig.rig.legs.map(l => l.pivot);
  if (rig.type === 'porc') return rig.rig.legs.map(l => l.pivot);
  return rig.rig.legs;
};
const creature = (kind: string, rig: Rig): Creature => ({ kind, state: 'graze', seed: 2, phase: 0, speed: 0, head: 0, headYaw: 0, yawRate: 1.2, turnLead: 0.3, crouch: 0, callAt: -10, jaw: 0, stalk: 0, group: { style: 'grazer', members: [] }, rig, animal: { warning: undefined }, spec: { length: 1 } } as unknown as Creature);

describe('turning on the spot moves the feet', () => {
  const cases: [string, Rig][] = [
    ...savannaQuadKinds.map(kind => [kind, quad(kind.includes('elephant') || kind === 'hippo' ? 1.2 : 0.7)] as [string, Rig]),
    ...savannaBirdKinds.map(kind => [kind, bird(0.8)] as [string, Rig]),
    ['aardvark', aard()], ['porcupine', porc()], ['crocodile', croc()],
  ];
  for (const [kind, rig] of cases) {
    it(`${kind}: legs swing and alternate while the body pivots`, () => {
      const c = creature(kind, rig), parts = limbs(rig), travel = parts.map(() => ({ min: Infinity, max: -Infinity }));
      c.state = rig.type === 'croc' ? 'swim' : 'graze';
      for (let t = 0; t < 4; t += 0.05) {
        poseCreature(c, { gaits: {} as never }, t, 0.3, 0.05, t, undefined);
        parts.forEach((p, i) => { travel[i].min = Math.min(travel[i].min, p.rotation.x); travel[i].max = Math.max(travel[i].max, p.rotation.x); });
      }
      const swings = travel.map(range => range.max - range.min);
      expect(Math.max(...swings), `${kind} frozen feet`).toBeGreaterThan(0.15);
      expect(swings.filter(s => s > 0.05).length, `${kind} only one limb moves`).toBeGreaterThanOrEqual(2);
    });
  }
});
