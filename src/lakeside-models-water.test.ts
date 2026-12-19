import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildWaterModels } from './lakeside-models-water';

const kinds = Object.keys(buildWaterModels) as (keyof typeof buildWaterModels)[];
const size: Record<string, [number, number, number, number]> = {
  'grey-heron': [0.8, 1.1, 0.7, 1.2], 'great-egret': [0.8, 1.1, 0.7, 1.2], 'mallard-drake': [0.3, 0.5, 0.45, 0.7],
  'mallard-duck': [0.3, 0.5, 0.45, 0.7], 'mute-swan': [0.95, 1.35, 1.2, 1.7], 'swan-cygnet': [0.22, 0.38, 0.3, 0.55],
};

describe('water bird models', () => {
  for (const kind of kinds) it(`${kind} has the contract parts and a sane size`, () => {
    const model = buildWaterModels[kind]();
    for (const name of ['body', 'neck', 'head', 'jaw', 'wingL', 'wingR', 'tail', 'legL', 'legR', 'shinL', 'shinR', 'feetL', 'feetR']) {
      expect(model.group.getObjectByName(name), `${kind}.${name}`).toBeTruthy();
    }
    const [hMin, hMax, lMin, lMax] = size[kind];
    expect(model.height).toBeGreaterThan(hMin); expect(model.height).toBeLessThan(hMax);
    expect(model.length).toBeGreaterThan(lMin); expect(model.length).toBeLessThan(lMax);
    // wings are built open: the left one reaches towards +x, the right one towards -x
    const wl = new THREE.Box3().setFromObject(model.group.getObjectByName('wingL')!), wr = new THREE.Box3().setFromObject(model.group.getObjectByName('wingR')!);
    expect(wl.max.x).toBeGreaterThan(0.1); expect(wr.min.x).toBeLessThan(-0.1);
    // standing on y = 0
    expect(new THREE.Box3().setFromObject(model.group).min.y).toBeGreaterThan(-0.02);
  });
});
