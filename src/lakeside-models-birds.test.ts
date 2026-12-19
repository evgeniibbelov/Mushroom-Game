import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildBirdModels } from './lakeside-models-birds';

const names = ['body', 'neck', 'head', 'jaw', 'wingL', 'wingR', 'tail', 'legL', 'legR', 'shinL', 'shinR', 'feetL', 'feetR'];
const sizes = { partridge: [0.2, 0.3], 'black-grouse': [0.38, 0.6], 'black-grouse-hen': [0.3, 0.46], osprey: [0.45, 0.62], kingfisher: [0.1, 0.18] } as const;

describe('lakeside land and air birds', () => {
  for (const [kind, build] of Object.entries(buildBirdModels)) {
    it(`${kind} has every animated part and a believable size`, () => {
      const model = build();
      for (const name of names) expect(model.group.getObjectByName(name), `${kind}.${name}`).toBeTruthy();
      const [h, l] = sizes[kind as keyof typeof sizes];
      expect(model.height).toBeGreaterThan(h * 0.9); expect(model.height).toBeLessThan(h * 1.4);
      expect(model.length).toBeGreaterThan(l * 0.85); expect(model.length).toBeLessThan(l * 1.15);
      // Standing on y = 0, facing +z, within the stated real size.
      model.group.updateMatrixWorld(true);
      const box = new THREE.Box3();
      model.group.traverse(o => { if (o instanceof THREE.Mesh && !o.parent?.name.startsWith('folded') && o.parent?.name !== 'mirror') box.expandByObject(o); });
      expect(box.min.y).toBeGreaterThan(-0.02); expect(box.min.y).toBeLessThan(0.03);
      expect(box.max.y).toBeLessThan(model.height * 1.35);
    });
    it(`${kind} spreads its wings along x and closes them when folded`, () => {
      const model = build(), left = model.group.getObjectByName('wingL')!, right = model.group.getObjectByName('wingR')!;
      const span = (wing: THREE.Object3D) => { const box = new THREE.Box3().setFromObject(wing); return [box.min.x, box.max.x]; };
      model.group.updateMatrixWorld(true);
      expect(span(left)[1]).toBeGreaterThan(model.length * 0.3); expect(span(right)[0]).toBeLessThan(-model.length * 0.3);
      left.rotation.y = 1.45; right.rotation.y = -1.45; left.userData.refresh(); right.userData.refresh();
      expect(model.group.getObjectByName('foldedL')!.visible).toBe(true);
      expect(left.getObjectByName('mirror')!.visible).toBe(false);
      left.rotation.y = 0; left.userData.refresh();
      expect(left.getObjectByName('mirror')!.visible).toBe(true);
    });
  }
});
