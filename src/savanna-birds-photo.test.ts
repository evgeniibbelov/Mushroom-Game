import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { placeLeg } from './highland-models';
import { createCrocodile, createSavannaBird, crocodileJawClosed, installSavannaMeshes, replaceRaisedLeg, savannaBirdGait, savannaBirdInfo, savannaBirdKinds } from './savanna-birds-photo';

/** A box of vertices spread over the whole raw-space range the scans occupy, so every weighting branch runs. */
function stand(): THREE.BufferGeometry {
  const geometry = new THREE.BoxGeometry(1.2, 2, 2, 6, 10, 10);
  return geometry;
}

describe('savanna birds', () => {
  it('has no rigs until the scans are installed', () => {
    expect(createSavannaBird('ostrich')).toBeUndefined();
    expect(createCrocodile('crocodile')).toBeUndefined();
  });

  it('knows real sizes', () => {
    expect(savannaBirdInfo.ostrich.height).toBe(2.3);
    expect(savannaBirdInfo['ostrich-hen'].height).toBe(2);
    expect(savannaBirdInfo['ostrich-chick'].height).toBe(0.45);
    expect(savannaBirdInfo['secretary-bird'].height).toBe(1.3);
    for (const kind of savannaBirdKinds) expect(savannaBirdInfo[kind].legLength).toBeGreaterThan(0.1);
    expect(savannaBirdInfo.ostrich.legLength).toBeGreaterThan(0.9);
  });

  it('builds rigs that can be driven like the bustard', () => {
    installSavannaMeshes(stand());
    for (const kind of savannaBirdKinds) {
      const rig = createSavannaBird(kind)!;
      expect(rig, kind).toBeDefined();
      expect(rig.legs).toHaveLength(2);
      expect(rig.neckChain.length).toBeGreaterThanOrEqual(2);
      expect(rig.neck).toBe(rig.neckChain[0]);
      const info = savannaBirdInfo[kind], leg = rig.legs[0];
      expect(leg.a + leg.b).toBeCloseTo(info.legLength, 1);
      expect(leg.bend).toBe(-1);
      expect(rig.stand).toBeLessThan(info.height);
      const skin = (rig.root.children.find(c => (c as THREE.SkinnedMesh).isSkinnedMesh) as THREE.SkinnedMesh).geometry;
      const index = skin.getAttribute('skinIndex'), weight = skin.getAttribute('skinWeight'), bones = rig.root.getObjectsByProperty('isBone', true).length;
      for (let i = 0; i < index.count; i += 7) {
        let sum = 0; for (let c = 0; c < 4; c++) { sum += weight.getComponent(i, c); expect(index.getComponent(i, c)).toBeLessThan(bones); }
        expect(sum).toBeCloseTo(1, 4);
      }
    }
  });

  it('keeps the stance foot near the ground at the tabulated gaits', () => {
    installSavannaMeshes(stand());
    for (const kind of savannaBirdKinds) {
      const rig = createSavannaBird(kind)!, leg = savannaBirdInfo[kind].legLength;
      for (const [name, gait, tolerance] of [['walk', savannaBirdGait[kind].walk, 0.03], ['run', savannaBirdGait[kind].run, 0.15]] as const) {
        let worst = 0, highest = 0;
        for (let step = 0; step < 100; step++) {
          const u = step / 100, swing = u >= gait.duty, s = (u - gait.duty) / (1 - gait.duty), half = gait.stride / 2;
          const targetZ = swing ? -half + gait.stride * s : half - gait.stride * (u / gait.duty), lift = swing ? gait.lift * Math.sin(Math.PI * s) : 0;
          rig.body.position.y = rig.stand; placeLeg(rig.legs[0], rig.legs[0].origin.z + targetZ, lift - rig.stand, 0);
          rig.root.updateMatrixWorld(true);
          const y = rig.legs[0].foot.getWorldPosition(new THREE.Vector3()).y;
          if (!swing) worst = Math.max(worst, y / leg); else highest = Math.max(highest, y / leg);
        }
        expect(worst, `${kind} ${name} stance hover`).toBeLessThan(tolerance);
        expect(highest, `${kind} ${name} swing lift`).toBeGreaterThan(gait.lift / leg * 0.6);
      }
    }
  });

  it('builds a crocodile whose jaw and spine can be driven', () => {
    installSavannaMeshes(stand());
    const adult = createCrocodile('crocodile')!, young = createCrocodile('crocodile-small')!;
    expect(adult.length).toBe(4.2); expect(young.length).toBe(1.6);
    expect(adult.spine).toHaveLength(6); expect(adult.legs).toHaveLength(4);
    expect(adult.eyeHeight).toBeGreaterThan(0.3); expect(young.eyeHeight).toBeLessThan(adult.eyeHeight);
    expect(crocodileJawClosed).toBeLessThan(0); expect(crocodileJawClosed).toBeGreaterThan(-0.2);
    adult.jaw.rotation.x = crocodileJawClosed; adult.spine.forEach((bone, i) => { bone.rotation.y = 0.1 * i; });
    adult.root.updateMatrixWorld(true);
    expect(adult.jaw.parent).toBe(adult.spine[0]);
  });
});

describe('replaceRaisedLeg', () => {
  /** Two straight tubes below a body ring: one at x = -0.1 (planted) and one at x = +0.1 stretched forward in z (lifted). */
  function legs(): THREE.BufferGeometry {
    const positions: number[] = [], index: number[] = [];
    const tube = (x: number, zOf: (y: number) => number): void => {
      const rings = 6, base = positions.length / 3;
      for (let r = 0; r <= rings; r++) { const y = -0.2 - r * 0.15; for (const [dx, dz] of [[-0.02, -0.02], [0.02, -0.02], [0.02, 0.02], [-0.02, 0.02]]) positions.push(x + dx, y, zOf(y) + dz); }
      for (let r = 0; r < rings; r++) for (let c = 0; c < 4; c++) { const a = base + r * 4 + c, b = base + r * 4 + (c + 1) % 4; index.push(a, b, a + 4, b, b + 4, a + 4); }
    };
    tube(-0.1, () => 0); tube(0.1, y => (-0.2 - y) * 0.8);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(positions.map(() => 0), 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(positions.length / 3 * 2).fill(0), 2));
    geometry.setIndex(index);
    return geometry;
  }

  it('swaps the lifted leg for a mirror of the planted one', () => {
    const result = replaceRaisedLeg(legs(), { cut: -0.3, copyCut: -0.25, raised: 1, depth: 0.2 });
    const position = result.getAttribute('position');
    let maxZ = 0; for (let i = 0; i < position.count; i++) if (position.getX(i) > 0 && position.getY(i) < -0.4) maxZ = Math.max(maxZ, Math.abs(position.getZ(i)));
    const used = new Set<number>(); const index = result.getIndex()!; for (let i = 0; i < index.count; i++) used.add(index.getX(i));
    for (const v of used) if (position.getX(v) > 0 && position.getY(v) < -0.4) expect(Math.abs(position.getZ(v))).toBeLessThan(0.05);
    expect(maxZ).toBeGreaterThan(0);   // the old vertices are still in the buffer, just unused
    expect([...used].some(v => position.getX(v) > 0.05 && position.getY(v) < -0.8)).toBe(true);
  });
});
