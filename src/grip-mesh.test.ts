import { beforeAll, describe, expect, it } from 'vitest';
// @ts-ignore node types are not part of the browser build
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createCollider, lathes, latheOutline, planGrip, signedDistance, tightenCluster } from './stem';

beforeAll(() => {
  (globalThis as any).document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, set src(_value: string) {} }), createElement: () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: (_t, key) => key === 'createLinearGradient' || key === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}, set: () => true }) }) };
});

describe('hand mesh against every mushroom', () => {
  it('grips each stem without cutting through it', async () => {
    const { HandRig } = await import('./hand');
    const { createMushroom } = await import('./models');
    const { species } = await import('./mushrooms');
    const buffer = fs.readFileSync('public/assets/hand/hand.glb');
    const gltf = await new GLTFLoader().parseAsync(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer, '');
    const scale = 0.55;
    const rows: string[] = [];
    for (const kind of Object.keys(species) as (keyof typeof species)[]) {
      const rig = new HandRig();
      rig.useModel(gltf.scene);
      rig.group.rotation.set(0.7, 0.55, 0);
      const held = createMushroom(kind as any);
      if (species[kind].shape === 'honey') tightenCluster(held);
      const parts = lathes(held);
      if (!parts.length) { rows.push(`${String(kind).padEnd(18)} no lathe body (fallback grip)`); continue; }
      const plan = planGrip(held, rig.fingerOffsets, scale, 0.02);
      const size = rig.handSize;
      held.scale.setScalar(scale / size);
      held.position.set(0, rig.gripCenter - plan.grip * scale / size, 0);
      rig.group.add(held);
      rig.group.updateMatrixWorld(true);
      rig.setCollider(createCollider(held, rig.group));
      rig.setStem(plan.radii, plan.thumbRadius);
      rig.setGrip(0.97);
      const grip = plan.grip;
      const lathesList = parts;
      rig.group.updateMatrixWorld(true);
      let skinned!: THREE.SkinnedMesh;
      rig.group.traverse(o => { if ((o as THREE.SkinnedMesh).isSkinnedMesh && (o as THREE.SkinnedMesh).visible) skinned = o as THREE.SkinnedMesh; });
      skinned.skeleton.update();
      const groups: Record<string, number> = { index: Infinity, middle: Infinity, ring: Infinity, pinky: Infinity, thumb: Infinity, pad: Infinity };
      let worst = 0;
      const vertex = new THREE.Vector3(), local = new THREE.Vector3();
      const skinIndex = skinned.geometry.attributes.skinIndex;
      const outlines = lathesList.map(latheOutline);
      const inverses = lathesList.map(m => new THREE.Matrix4().copy(m.matrixWorld).invert());
      const unit = new THREE.Vector3().setFromMatrixScale(lathesList[0].matrixWorld).x;
      for (let i = 0; i < skinned.geometry.attributes.position.count; i++) {
        skinned.getVertexPosition(i, vertex).applyMatrix4(skinned.matrixWorld);
        const name = skinned.skeleton.bones[skinIndex.getX(i)].name.split('_')[0];
        for (const [index] of lathesList.entries()) {
          local.copy(vertex).applyMatrix4(inverses[index]);
          const sd = signedDistance(outlines[index], Math.hypot(local.x, local.z), local.y) * unit;
          if (index === 0 && name in groups && Math.abs(local.y - grip) < 0.12) groups[name] = Math.min(groups[name], sd);
          if (index === 0 && name === 'thumb' && skinned.skeleton.bones[skinIndex.getX(i)].name === 'thumb_03') groups.pad = Math.min(groups.pad, sd);
          if (sd < 0) worst = Math.min(worst, sd);
        }
      }
      const fmt = (v: number) => (v * 1000).toFixed(1).padStart(6);
      rows.push(`${String(kind).padEnd(18)} deepest ${fmt(worst)} | min gap idx ${fmt(groups.index)} mid ${fmt(groups.middle)} ring ${fmt(groups.ring)} pinky ${fmt(groups.pinky)} thumb ${fmt(groups.thumb)} pad ${fmt(groups.pad)}`);
    }
    console.log('\n' + rows.join('\n'));
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) { const deepest = Number(/deepest\s+(-?[\d.]+)/.exec(row)?.[1] ?? 0); expect(deepest, row).toBeGreaterThan(-4.5); }
  }, 120000);
});
