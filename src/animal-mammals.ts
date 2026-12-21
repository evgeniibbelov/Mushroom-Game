import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { blend, blob, color, earLoft, foot, furMaterial, hoof, jawPivot as hinge, limb, loft, smooth, solid, st, tube } from './animal-models';
import type { Rig, Tint } from './animal-models';
import { createAcornGeometry, createAcornMaterial } from './acorns';

interface MouthSpec { x: number; upperZ: number; upperY: number; lowerZ: number; lowerY: number; fang: number; roof: [number, number, number, number]; tongue: [number, number, number, number] }
/** Teeth, mouth roof and tongue; hidden while the jaw is closed (`animateAnimal` toggles `userData.mouth`). */
function mouth(rig: Rig, skull: THREE.Group, spec: MouthSpec): void {
  const jaw = rig.head.userData.jaw as THREE.Group, ivory = solid('#efe7d0', 0.4), parts: THREE.Object3D[] = [];
  const cone = (parent: THREE.Object3D, x: number, y: number, z: number, length: number, radius: number, dir: number) =>
    parts.push(rig.add(parent, loft([st(x, y, z, radius), st(x, y + dir * length, z + length * 0.12, radius * 0.08)], { radial: 6, steps: 1, capEnd: 0.4 }), ivory));
  for (const side of [-1, 1]) {
    cone(skull, side * spec.x, spec.upperY, spec.upperZ, spec.fang, spec.fang * 0.22, -1);
    cone(jaw, side * spec.x * 0.9, spec.lowerY, spec.lowerZ, spec.fang * 0.9, spec.fang * 0.2, 1);
    for (const step of [1, 2, 3]) {
      cone(skull, side * spec.x * 1.05, spec.upperY, spec.upperZ - step * spec.fang * 0.55, spec.fang * 0.4, spec.fang * 0.12, -1);
      cone(jaw, side * spec.x * 0.95, spec.lowerY, spec.lowerZ - step * spec.fang * 0.55, spec.fang * 0.35, spec.fang * 0.11, 1);
    }
    for (const offset of [-0.35, 0, 0.35]) {
      cone(skull, side * spec.x * (0.45 + offset * 0.3) + offset * 0, spec.upperY, spec.upperZ + spec.fang * 0.9, spec.fang * 0.3, spec.fang * 0.1, -1);
      cone(jaw, side * spec.x * (0.4 + offset * 0.3), spec.lowerY, spec.lowerZ + spec.fang * 0.9, spec.fang * 0.28, spec.fang * 0.1, 1);
    }
  }
  const [roofY, roofZ, roofX, roofLength] = spec.roof, [tongueY, tongueZ, tongueX, tongueLength] = spec.tongue;
  parts.push(rig.ellipsoid(skull, [0, roofY, roofZ], [roofX, roofX * 0.2, roofLength], solid('#5a1f22', 0.5)));
  parts.push(rig.ellipsoid(jaw, [0, tongueY, tongueZ], [tongueX, tongueX * 0.4, tongueLength], solid('#b4545c', 0.5)));
  for (const part of parts) part.visible = false;
  rig.head.userData.mouth = parts;
}

export function buildWolf(rig: Rig): void {
  const { head } = rig;
  // `pivot` sits at the hind paws so the wolf can rear up on its back legs to howl.
  const pivot = new THREE.Group(); pivot.position.set(0, 0, -0.3); rig.animal.add(pivot);
  const animal = new THREE.Group(); animal.position.set(0, 0, 0.3); pivot.add(animal); animal.add(head);
  rig.animal.userData.rear = pivot;
  rig = { ...rig, animal };
  const coat = furMaterial({ key: 'wolf', seed: 5, length: 34, count: 4600, contrast: 0.34, bump: 1.4, angle: 0.5 });
  const saddle = color('#4b453c'), flank = color('#8c8373'), pale = color('#cdc5b2'), tan = color('#98876a');
  const torso: Tint = (t, n, out) => {
    blend(out, saddle, smooth(n.y, 0.2, 0.9) * smooth(t, 0.05, 0.3) * smooth(t, 0.95, 0.7) * 0.85);
    blend(out, flank, smooth(n.y, 0.5, 0) * 0.5);
  };
  rig.add(animal, loft([st(0, 0.62, 0.42, 0.11, 0.19), st(0, 0.65, 0.24, 0.15, 0.26), st(0, 0.68, 0.02, 0.125, 0.2), st(0, 0.7, -0.16, 0.1, 0.15), st(0, 0.7, -0.32, 0.088, 0.125), st(0, 0.69, -0.42, 0.05, 0.075)], { radial: 16, steps: 6, capStart: 1, capEnd: 0.9, color: '#6d665a', belly: '#cbc3b0', tint: torso }), coat);
  head.position.set(0, 0.72, 0.36); head.scale.setScalar(1.2);
  const ruff: Tint = (t, n, out) => { blend(out, saddle, smooth(n.y, 0.3, 1) * 0.55); blend(out, pale, smooth(-n.y, 0.2, 0.8) * 0.5); };
  rig.add(head, loft([st(0, -0.1, -0.3, 0.16, 0.22), st(0, -0.02, -0.08, 0.155, 0.2), st(0, 0.07, 0.12, 0.125, 0.165), st(0, 0.11, 0.3, 0.105, 0.13)], { radial: 14, steps: 6, color: '#6d665a', belly: '#cbc3b0', tint: ruff }), coat);
  const skull = new THREE.Group(); skull.position.set(0, 0.11, 0.3); skull.rotation.x = 0.22; head.add(skull);
  const face: Tint = (t, n, out) => {
    blend(out, pale, smooth(t, 0.45, 0.8) * 0.75 * smooth(n.y, 0.7, -0.2) + smooth(t, 0.2, 0.4) * smooth(Math.abs(n.x), 0.4, 0.9) * 0.55);
    blend(out, saddle, smooth(t, 0.5, 0.8) * smooth(n.y, 0.6, 0.95) * 0.7);
  };
  rig.add(skull, loft([st(0, 0, -0.1, 0.105, 0.105), st(0, 0.005, 0, 0.128, 0.118), st(0, -0.01, 0.1, 0.09, 0.088), st(0, -0.028, 0.21, 0.066, 0.066), st(0, -0.034, 0.29, 0.06, 0.056)], { radial: 14, steps: 6, capStart: 0.9, capEnd: 0.5, color: '#6d665a', belly: '#c9c0ad', tint: face }), coat);
  rig.ellipsoid(skull, [0, -0.026, 0.318], [0.034, 0.024, 0.028], solid('#141110', 0.3));
  hinge(rig, skull, 0, -0.05, 0.02, [st(0, 0, 0.02, 0.035, 0.024), st(0, -0.005, 0.13, 0.042, 0.026), st(0, -0.015, 0.24, 0.03, 0.02)], coat, '#c4bba7');
  mouth(rig, skull, { x: 0.032, upperZ: 0.235, upperY: -0.075, lowerZ: 0.2, lowerY: 0.012, fang: 0.05, roof: [-0.078, 0.15, 0.04, 0.08], tongue: [0.008, 0.12, 0.024, 0.085] });
  for (const side of [-1, 1]) {
    rig.eye(skull, side * 0.082, 0.038, 0.085, 0.0115, '#c58a2c');
    const earTint: Tint = (t, n, out) => { blend(out, color('#2b2621'), smooth(t, 0.65, 1) * 0.6 + smooth(n.z, 0.2, 0.9) * 0.5); };
    earLoft(rig, skull, [side * 0.07, 0.07, -0.04], side, [st(side * 0.075, 0.08, -0.04, 0.062, 0.022), st(side * 0.088, 0.16, -0.05, 0.05, 0.018), st(side * 0.098, 0.235, -0.06, 0.008, 0.006)], { radial: 10, steps: 5, color: '#6d665a', tint: earTint }, coat);
  }
  const legTint: Tint = (t, n, out) => { blend(out, tan, 0.5); blend(out, color('#3d362d'), smooth(n.z, 0.4, 0.95) * smooth(t, 0.2, 0.7) * 0.6); };
  for (const side of [-1, 1]) {
    const front = limb(rig, side * 0.1, 0.58, 0.26, [[0, 0, 0, 0.095], [0, -0.16, -0.02, 0.07], [0, -0.34, 0, 0.048], [0, -0.48, 0, 0.038], [0, -0.545, 0.03, 0.035]], side < 0 ? 0 : Math.PI, coat, { color: '#7a705e', tint: legTint });
    foot(rig, front, 0, -0.555, 0.06, 0.2, 0.05, 0.032, solid('#6f6454', 0.85), '#7a705e', 4);
    front.userData.boundPhase = 0;
    const hind = limb(rig, side * 0.11, 0.58, -0.3, [[0, 0, 0, 0.088], [0, -0.17, 0.07, 0.07], [0, -0.34, 0.02, 0.05], [0, -0.42, -0.07, 0.044], [0, -0.54, -0.04, 0.036], [0, -0.553, 0, 0.034]], side < 0 ? Math.PI : 0, coat, { color: '#7a705e', tint: legTint });
    foot(rig, hind, 0, -0.555, 0.03, 0.2, 0.05, 0.032, solid('#6f6454', 0.85), '#7a705e', 4);
    hind.userData.boundPhase = 2.4;
  }
  const tailTint: Tint = (t, n, out) => { blend(out, saddle, smooth(n.y, 0.2, 0.9) * 0.5); blend(out, color('#2a2622'), smooth(t, 0.78, 1) * 0.9); blend(out, pale, smooth(-n.y, 0.4, 0.9) * 0.4); };
  rig.add(animal, loft([st(0, 0.69, -0.4, 0.05), st(0, 0.64, -0.55, 0.08), st(0, 0.5, -0.72, 0.1), st(0, 0.34, -0.83, 0.088), st(0, 0.22, -0.87, 0.04)], { radial: 12, steps: 5, capEnd: 0.6, color: '#6d665a', belly: '#9a9282', tint: tailTint }), coat);
}

interface FoxPalette { key: string; seed: number; back: string; flank: string; belly: string; saddle: string; socks: string; tail: string; tailTip: string; ear: string; eye: string }
const foxPalettes: Record<'red' | 'dark', FoxPalette> = {
  red: { key: 'fox-red', seed: 41, back: '#b6702c', flank: '#d29a4e', belly: '#f1e9d8', saddle: '#9b5a25', socks: '#241c16', tail: '#b36a2b', tailTip: '#f5f0e4', ear: '#a86428', eye: '#d9a22f' },
  dark: { key: 'fox-dark', seed: 43, back: '#4a372b', flank: '#614a38', belly: '#8d7c68', saddle: '#1f1813', socks: '#151110', tail: '#3b2d23', tailTip: '#cfc7b5', ear: '#3d2d22', eye: '#c98e28' },
};

/** Red fox with a slim body, pointed muzzle, upright ears, dark socks and a long brush; `dark` is the brown-black colour morph. */
export function buildFox(rig: Rig, dark: boolean): void {
  const { head } = rig;
  // `pivot` sits at the hind hip joints so the body pitches up around them when the fox rears to call: the hind legs stay straight beneath it and the paws on the ground.
  const pivot = new THREE.Group(); pivot.position.set(0, 0.3, -0.15); rig.animal.add(pivot);
  const animal = new THREE.Group(); animal.position.set(0, -0.3, 0.15); pivot.add(animal); animal.add(head);
  rig.animal.userData.rear = pivot;
  rig = { ...rig, animal };
  const palette = foxPalettes[dark ? 'dark' : 'red'];
  const coat = furMaterial({ key: palette.key, seed: palette.seed, length: 26, count: 5200, contrast: 0.3, bump: 1.2, angle: 0.45 });
  const back = color(palette.back), flank = color(palette.flank), belly = color(palette.belly), saddle = color(palette.saddle), socks = color(palette.socks);
  const torso: Tint = (t, n, out) => {
    blend(out, flank, smooth(n.y, 0.55, -0.05) * 0.65);
    blend(out, saddle, smooth(n.y, 0.35, 0.95) * smooth(t, 0.12, 0.35) * smooth(t, 1, 0.6) * (dark ? 0.85 : 0.5));
    blend(out, belly, smooth(t, 0.4, 0) * smooth(n.y, 0.35, -0.3) * 0.95);
    blend(out, belly, smooth(-n.y, 0.35, 0.9) * 0.6);
  };
  rig.add(animal, loft([st(0, 0.34, 0.25, 0.07, 0.1), st(0, 0.355, 0.11, 0.085, 0.115), st(0, 0.36, -0.05, 0.078, 0.108), st(0, 0.365, -0.2, 0.07, 0.1)], { radial: 16, steps: 6, capStart: 1, capEnd: 0.9, color: back, belly: palette.belly, tint: torso }), coat);
  head.position.set(0, 0.4, 0.22); head.scale.setScalar(1.18);
  const neck: Tint = (t, n, out) => { blend(out, flank, 0.4); blend(out, belly, smooth(-n.y, 0.1, 0.8) * 0.8); };
  rig.add(head, loft([st(0, -0.01, -0.09, 0.07, 0.085), st(0, 0.025, 0.0, 0.06, 0.075), st(0, 0.045, 0.07, 0.052, 0.062)], { radial: 14, steps: 6, capStart: 0.9, color: back, belly: palette.belly, tint: neck }), coat);
  const skull = new THREE.Group(); skull.position.set(0, 0.05, 0.07); skull.rotation.x = 0.2; head.add(skull);
  const face: Tint = (t, n, out) => {
    blend(out, flank, smooth(t, 0.2, 0.5) * 0.45);
    blend(out, belly, smooth(Math.abs(n.x), 0.45, 0.95) * smooth(t, 0.12, 0.3) * smooth(t, 0.85, 0.5) * 1);
    blend(out, socks, smooth(t, 0.78, 0.95) * smooth(n.y, 0.3, 0.9) * 0.55);
    blend(out, socks, smooth(t, 0.94, 1) * 0.85);
  };
  rig.add(skull, loft([st(0, 0, -0.06, 0.05, 0.052), st(0, 0.002, 0, 0.058, 0.058), st(0, -0.008, 0.06, 0.04, 0.042), st(0, -0.018, 0.12, 0.026, 0.028), st(0, -0.022, 0.17, 0.02, 0.021)], { radial: 14, steps: 6, capStart: 0.9, capEnd: 0.5, color: back, belly: palette.belly, tint: face }), coat);
  rig.ellipsoid(skull, [0, -0.019, 0.186], [0.015, 0.012, 0.013], solid('#0e0b0a', 0.3));
  hinge(rig, skull, 0, -0.03, 0, [st(0, -0.01, 0.02, 0.03, 0.017), st(0, -0.014, 0.08, 0.026, 0.014), st(0, -0.016, 0.14, 0.015, 0.01)], coat, palette.belly);
  const earTint: Tint = (t, n, out) => {
    blend(out, socks, smooth(-n.z, 0.05, 0.7) * 0.95 * smooth(t, 0.12, 0.35));
    blend(out, back, smooth(t, 0.3, 0.05) * 0.85);
    blend(out, color('#e9dcc4'), smooth(n.z, 0.2, 0.85) * smooth(t, 0.1, 0.4) * smooth(t, 0.85, 0.55) * 0.75);
    blend(out, socks, smooth(t, 0.8, 1) * 0.9);
  };
  for (const side of [-1, 1]) {
    rig.eye(skull, side * 0.037, 0.02, 0.05, 0.01, palette.eye);
    earLoft(rig, skull, [side * 0.032, 0.03, -0.035], side, [st(side * 0.032, 0.03, -0.035, 0.046, 0.026), st(side * 0.04, 0.075, -0.042, 0.042, 0.015), st(side * 0.05, 0.125, -0.046, 0.032, 0.01), st(side * 0.058, 0.18, -0.05, 0.003, 0.003)], { radial: 10, steps: 6, color: palette.ear, tint: earTint }, coat);
    // A tuft of head fur around the root so the ear grows out of the skull instead of sitting on it.
    blob(rig, skull, [side * 0.034, 0.045, -0.032], [0.036, 0.024, 0.032], coat, palette.back);
  }
  const shrink = (chain: [number, number, number, number][]) => chain.map(([x, y, z, r]) => [x, y * 0.84, z, r] as [number, number, number, number]);
  const legTint: Tint = (t, n, out) => { blend(out, flank, 0.3); blend(out, socks, smooth(t, 0.3, 0.55) * 0.97); };
  const pawMaterial = solid('#1d1713', 0.85);
  for (const side of [-1, 1]) {
    const front = limb(rig, side * 0.052, 0.3, 0.15, shrink([[0, 0, 0, 0.04], [0, -0.09, -0.01, 0.03], [0, -0.19, 0, 0.02], [0, -0.27, 0.005, 0.015], [0, -0.325, 0.02, 0.014]]), side < 0 ? 0 : Math.PI, coat, { color: palette.flank, tint: legTint });
    foot(rig, front, 0, -0.2875, 0.025, 0.07, 0.017, 0.014, pawMaterial, palette.socks, 4);
    front.userData.boundPhase = 0;
    const hind = limb(rig, side * 0.055, 0.3, -0.16, shrink([[0, 0, 0, 0.055], [0, -0.09, 0.05, 0.04], [0, -0.19, 0.02, 0.026], [0, -0.24, -0.04, 0.02], [0, -0.32, -0.02, 0.015], [0, -0.337, 0.0, 0.014]]), side < 0 ? Math.PI : 0, coat, { color: palette.flank, tint: legTint });
    foot(rig, hind, 0, -0.2875, 0.015, 0.07, 0.017, 0.014, pawMaterial, palette.socks, 4);
    hind.userData.boundPhase = 2.4;
  }
  const tailTint: Tint = (t, n, out) => {
    blend(out, saddle, smooth(n.y, 0.3, 0.9) * 0.35 * smooth(t, 0.1, 0.4));
    blend(out, belly, smooth(-n.y, 0.4, 0.95) * 0.3);
    blend(out, color(palette.tailTip), smooth(t, 0.8, 0.9));
  };
  rig.add(animal, loft([st(0, 0.365, -0.22, 0.03), st(0, 0.345, -0.34, 0.056), st(0, 0.3, -0.5, 0.082, 0.076), st(0, 0.24, -0.66, 0.076), st(0, 0.17, -0.78, 0.045)], { radial: 12, steps: 6, capEnd: 0.9, color: palette.tail, belly: palette.tail, tint: tailTint }), coat);
}

export function buildBear(rig: Rig): void {
  const { head } = rig;
  // `pivot` sits at the hind paws so the bear can rear up on its back legs to roar.
  const pivot = new THREE.Group(); pivot.position.set(0, 0, -0.56); rig.animal.add(pivot);
  const animal = new THREE.Group(); animal.position.set(0, 0, 0.56); pivot.add(animal); animal.add(head);
  rig.animal.userData.rear = pivot;
  rig = { ...rig, animal };
  const coat = furMaterial({ key: 'bear', seed: 9, length: 38, count: 4200, contrast: 0.38, bump: 1.6, angle: 0.55 });
  const brown = '#5a432f', hump = color('#7a5e42'), dark = color('#352819');
  const torso: Tint = (t, n, out) => {
    blend(out, hump, smooth(n.y, 0.3, 1) * smooth(t, 0.05, 0.2) * smooth(t, 0.55, 0.3) * 0.8);
    blend(out, dark, smooth(t, 0.55, 1) * 0.25);
  };
  rig.add(animal, loft([st(0, 0.78, 0.62, 0.2, 0.28), st(0, 0.93, 0.36, 0.3, 0.43), st(0, 0.82, -0.02, 0.3, 0.39), st(0, 0.76, -0.4, 0.26, 0.31), st(0, 0.72, -0.72, 0.2, 0.23), st(0, 0.68, -0.9, 0.09, 0.1)], { radial: 18, steps: 6, capStart: 1, capEnd: 0.9, color: brown, belly: '#44352a', tint: torso }), coat);
  head.position.set(0, 0.9, 0.56); head.scale.setScalar(1.22);
  const neckTint: Tint = (t, n, out) => { blend(out, hump, smooth(n.y, 0.2, 1) * 0.5); };
  rig.add(head, loft([st(0, 0, -0.1, 0.25, 0.3), st(0, 0.02, 0.12, 0.215, 0.26), st(0, 0, 0.28, 0.18, 0.21)], { radial: 14, steps: 6, color: brown, belly: '#44352a', tint: neckTint }), coat);
  const skull = new THREE.Group(); skull.position.set(0, 0, 0.28); skull.rotation.x = 0.3; head.add(skull);
  const face: Tint = (t, n, out) => { blend(out, color('#7b6045'), smooth(t, 0.55, 0.85) * smooth(n.y, 0.6, -0.4) * 0.8); };
  rig.add(skull, loft([st(0, 0, -0.12, 0.18, 0.2), st(0, 0.01, 0, 0.215, 0.225), st(0, -0.01, 0.12, 0.17, 0.16), st(0, -0.045, 0.23, 0.125, 0.105), st(0, -0.055, 0.3, 0.11, 0.092)], { radial: 16, steps: 6, capStart: 0.9, capEnd: 0.5, color: brown, belly: '#5e4733', tint: face }), coat);
  rig.ellipsoid(skull, [0, -0.05, 0.325], [0.082, 0.052, 0.042], solid('#17120f', 0.3));
  hinge(rig, skull, 0, -0.1, 0.03, [st(0, 0, 0.03, 0.07, 0.035), st(0, -0.01, 0.16, 0.078, 0.038), st(0, -0.03, 0.27, 0.058, 0.03)], coat, '#4e3b2a');
  mouth(rig, skull, { x: 0.05, upperZ: 0.25, upperY: -0.125, lowerZ: 0.23, lowerY: 0.024, fang: 0.07, roof: [-0.128, 0.2, 0.06, 0.1], tongue: [0.018, 0.16, 0.04, 0.1] });
  for (const side of [-1, 1]) {
    rig.eye(skull, side * 0.105, 0.06, 0.12, 0.02);
    blob(rig, skull, [side * 0.15, 0.19, -0.08], [0.066, 0.074, 0.036], coat, '#3a2c1f');
  }
  const legTint: Tint = (t, n, out) => blend(out, dark, 0.55);
  for (const side of [-1, 1]) {
    const front = limb(rig, side * 0.27, 0.62, 0.38, [[0, 0, 0, 0.17], [0, -0.2, 0, 0.125], [0, -0.4, 0.0, 0.09], [0, -0.52, 0.01, 0.085]], side < 0 ? 0 : Math.PI, coat, { color: '#3f3022', tint: legTint });
    foot(rig, front, 0, -0.575, 0.07, 0.3, 0.085, 0.048, solid('#2a1f17', 0.85), '#2f241a', 5);
    front.userData.boundPhase = 0;
    const hind = limb(rig, side * 0.27, 0.62, -0.56, [[0, 0, 0, 0.155], [0, -0.18, 0.05, 0.125], [0, -0.38, 0.0, 0.095], [0, -0.52, -0.03, 0.088]], side < 0 ? Math.PI : 0, coat, { color: '#3f3022', tint: legTint });
    foot(rig, hind, 0, -0.575, 0.04, 0.34, 0.088, 0.048, solid('#2a1f17', 0.85), '#2f241a', 5);
    hind.userData.boundPhase = 2.4;
  }
  blob(rig, animal, [0, 0.7, -0.93], [0.05, 0.05, 0.045], coat, '#35281b');
}

/** Mane of curved, tapering bristles that lie back along the spine, darker toward their tips. */
function boarMane(count: number, ridge: [number, number][], scale: number): THREE.BufferGeometry {
  const blades: THREE.BufferGeometry[] = [], root = new THREE.Color('#4a3c2f'), tip = new THREE.Color('#15110e'), tint = new THREE.Color();
  for (let index = 0; index < count; index++) {
    const along = index / (count - 1) * (ridge.length - 1), i = Math.min(ridge.length - 2, Math.floor(along)), f = along - i;
    const z = THREE.MathUtils.lerp(ridge[i][0], ridge[i + 1][0], f), y = THREE.MathUtils.lerp(ridge[i][1], ridge[i + 1][1], f);
    const taper = 1 - 0.35 * index / count, height = (0.1 + 0.06 * Math.sin(index * 1.7) ** 2) * taper * scale, lean = 0.9 + 0.25 * Math.sin(index * 2.9);
    const blade = new THREE.CylinderGeometry(0.0016 * scale, 0.0075 * scale, height, 4, 3); blade.translate(0, height / 2, 0);
    const position = blade.getAttribute('position'), paint: number[] = [];
    for (let vertex = 0; vertex < position.count; vertex++) {
      // Bend the blade backward more toward its tip, so it arcs rather than pokes.
      const level = position.getY(vertex) / height;
      position.setXYZ(vertex, position.getX(vertex), position.getY(vertex) * Math.cos(lean * level * 0.6), position.getZ(vertex) - Math.sin(lean * level * 0.6) * height * level * 0.8);
      tint.copy(root).lerp(tip, level); paint.push(tint.r, tint.g, tint.b);
    }
    blade.setAttribute('color', new THREE.Float32BufferAttribute(paint, 3));
    blade.rotateZ(Math.sin(index * 2.3) * 0.28); blade.rotateY(Math.sin(index * 4.1) * 0.35);
    blade.translate(Math.sin(index * 5.1) * 0.03 * scale, y - 0.035 * scale, z);
    blades.push(blade);
  }
  return mergeGeometries(blades)!;
}

/** Wild boar. `young` builds a striped piglet (frischling): rounder, big-headed, short-snouted, no tusks or mane. */
export function buildBoar(rig: Rig, young = false): void {
  const { animal, head } = rig;
  // A piglet's body rides lower, on proportionally shorter legs.
  const lower = young ? 0.17 : 0, Y = (value: number) => value - lower;
  const coat = furMaterial({ key: young ? 'piglet' : 'boar', seed: young ? 31 : 13, length: young ? 22 : 40, count: young ? 3600 : 6000, contrast: young ? 0.3 : 0.5, bump: young ? 1.1 : 1.9, angle: 0.7 });
  const back = young ? '#3f2b1b' : '#5a4a3a', belly = young ? '#6a4c32' : '#7b6a55', dark = color('#352c24'), light = color('#8b7a63'), cream = color('#e0cca0'), brown = color('#5a3d28');
  const torso: Tint = young
    ? (t, n, out) => {
      // Longitudinal cream stripes on a brown coat, fading out on the belly and neck.
      const band = Math.sin(Math.atan2(n.y, n.x) * 6 + 0.3), stripe = smooth(band, 0.55, 0.8) * smooth(n.y, -0.8, -0.35) * smooth(t, 0.08, 0.22) * (1 - smooth(t, 0.85, 0.97));
      blend(out, cream, stripe * 0.95); blend(out, color('#d8c8a4'), smooth(-n.y, 0.7, 0.98) * 0.7);
    }
    : (t, n, out) => {
      blend(out, dark, smooth(n.y, 0.35, 1) * 0.6); blend(out, light, smooth(-n.y, 0.1, 0.8) * 0.3);
      // Grizzled: pale-tipped guard hairs scattered over the saddle.
      blend(out, light, smooth(Math.sin(t * 90 + n.x * 17) * Math.sin(n.y * 23 + t * 41), 0.5, 1) * 0.22);
    };
  // Heavy forequarters with a high shoulder, tapering to a lower, narrower rump.
  rig.add(animal, loft([st(0, Y(0.7), 0.54, 0.2, 0.27), st(0, Y(0.8), 0.36, 0.28, 0.35), st(0, Y(0.76), 0.08, 0.26, 0.3), st(0, Y(0.71), -0.22, 0.2, 0.24), st(0, Y(0.67), -0.46, 0.155, 0.18), st(0, Y(0.62), -0.62, 0.08, 0.1)], { radial: young ? 48 : 20, steps: 6, capStart: 0.9, capEnd: 0.9, color: back, belly, tint: torso }), coat);
  const snout = young ? 0.78 : 1;
  head.position.set(0, Y(0.88), 0.5);
  // The neck is thick and runs straight into the shoulders.
  rig.add(head, loft([st(0, 0.02, -0.3, 0.25, 0.32), st(0, 0, -0.06, 0.22, 0.28), st(0, -0.03, 0.16, 0.18, 0.22), st(0, -0.06, 0.3, 0.14, 0.17)], { radial: 16, steps: 6, color: back, belly, tint: torso }), coat);
  const skull = new THREE.Group(); skull.position.set(0, -0.05, 0.28); skull.rotation.x = young ? 0.2 : 0.34; head.add(skull);
  skull.scale.set(young ? 1.2 : 1, young ? 1.2 : 1, young ? 1.2 : 1);
  const face: Tint = (t, n, out) => {
    blend(out, light, smooth(t, 0.35, 0.75) * smooth(Math.abs(n.x), 0.35, 0.95) * 0.55);
    blend(out, color('#a89576'), smooth(t, 0.55, 0.85) * smooth(-n.y, 0.1, 0.8) * 0.45); // pale muzzle cheeks
    blend(out, color('#463a30'), smooth(t, 0.88, 1) * 0.8);
    if (young) blend(out, cream, smooth(Math.abs(n.x), 0.7, 0.95) * smooth(0.55, t, 0.15) * 0.5);
  };
  // Wedge-shaped head: broad at the cheeks, long and narrowing to a flat snout disc.
  rig.add(skull, loft([st(0, 0.03, -0.17, 0.15, 0.17), st(0, 0.01, 0, 0.15, 0.165), st(0, -0.02, 0.15 * snout, 0.115, 0.13), st(0, -0.045, 0.3 * snout, 0.082, 0.092), st(0, -0.06, 0.42 * snout, 0.072, 0.078), st(0, -0.065, 0.5 * snout, 0.07, 0.074)], { radial: 16, steps: 7, capStart: 0.9, capEnd: 0.3, color: back, belly: '#5d5042', tint: face }), coat);
  const tip = 0.52 * snout;
  rig.add(skull, new THREE.CylinderGeometry(0.078, 0.082, 0.05, 18).rotateX(Math.PI / 2).translate(0, -0.065, tip), solid('#3a2c27', 0.3));
  for (const side of [-1, 1]) rig.ellipsoid(skull, [side * 0.03, -0.062, tip + 0.027], [0.016, 0.014, 0.01], solid('#0c0807', 0.3));
  hinge(rig, skull, 0, -0.105, -0.02, [st(0, -0.015, 0.1 * snout, 0.058, 0.032), st(0, -0.02, 0.25 * snout, 0.05, 0.028), st(0, -0.03, 0.4 * snout, 0.036, 0.022)], coat, '#5d5042', 0.45);
  for (const side of [-1, 1]) {
    rig.eye(skull, side * 0.118, 0.04, 0.02, young ? 0.017 : 0.012, '#34240f');
    const earTint: Tint = (t, n, out) => { blend(out, dark, smooth(t, 0.45, 1) * 0.75); };
    const ear = young ? 1 : 1;
    earLoft(rig, skull, [side * 0.09, 0.1, -0.1], side, [st(side * 0.09, 0.1, -0.1, 0.06 * ear, 0.017), st(side * 0.125, 0.2 * ear, -0.13, 0.05 * ear, 0.014), st(side * 0.16, 0.3 * ear, -0.17, 0.006, 0.004)], { radial: 10, steps: 5, color: back, tint: earTint }, coat);
    if (!young) tube(rig, skull, [[side * 0.07, -0.075, 0.27], [side * 0.1, -0.025, 0.34], [side * 0.098, 0.05, 0.36]], [0.016, 0.012, 0.002], solid('#d9cfb8', 0.55));
  }
  const thick = young ? 0.8 : 1, leg = 1 - lower / 0.54, legTop = 0.54 - lower, limbTint: Tint = (t, n, out) => blend(out, dark, 0.4);
  for (const side of [-1, 1]) {
    const front = limb(rig, side * 0.2, legTop, 0.36, [[0, 0, 0, 0.105 * thick], [0, -0.18 * leg, 0, 0.07 * thick], [0, -0.36 * leg, 0, 0.042], [0, -0.49 * leg, 0.01, 0.036]], side < 0 ? 0 : Math.PI, coat, { color: '#463a2f', tint: limbTint });
    hoof(rig, front, 0, -0.495 * leg, 0.01, 0.037, solid('#1c1714', 0.4));
    const hind = limb(rig, side * 0.2, legTop, -0.42, [[0, 0, 0, 0.1 * thick], [0, -0.19 * leg, 0.05, 0.07 * thick], [0, -0.37 * leg, 0.0, 0.046], [0, -0.49 * leg, 0, 0.038]], side < 0 ? Math.PI : 0, coat, { color: '#463a2f', tint: limbTint });
    hoof(rig, hind, 0, -0.495 * leg, 0, 0.038, solid('#1c1714', 0.4));
  }
  if (!young) rig.add(animal, boarMane(90, [[0.72, 1.03], [0.52, 1.1], [0.36, 1.17], [0.12, 1.1], [-0.2, 1.0], [-0.48, 0.93], [-0.64, 0.86]], 1), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }));
  else rig.add(animal, boarMane(26, [[0.5, Y(0.98)], [0.3, Y(1.06)], [0.0, Y(1.03)], [-0.4, Y(0.92)]], 0.35), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }));
  tube(rig, animal, [[0, Y(0.68), -0.66], [0.01, Y(0.58), -0.8], [0.02, Y(0.46), -0.86]], [0.03, 0.02, 0.014], coat);
  rig.ellipsoid(animal, [0.02, Y(0.43), -0.865], [0.024, 0.045, 0.024], solid('#2a211b', 0.8));
}

/**
 * Red squirrel in a horizontal pose: one continuous torso lofted from rump to shoulders, a head that grows out of it, limbs rooted
 * inside the body, and a tail made of five hinged segments so it can sway, stream or curl (`animateSquirrel`).
 * Everything except the ground contact hangs off `body`, which pitches as one piece between running, sitting and climbing.
 */
/** European hare: arched back, deep haunches with long folded hind legs, slim forelegs, big dark eyes and long black-tipped ears. */
export function buildHare(rig: Rig): void {
  const { animal, head } = rig;
  const coat = furMaterial({ key: 'hare', seed: 53, length: 24, count: 5200, contrast: 0.28, bump: 1.1, angle: 0.4 });
  const back = '#9a7a54', belly = '#eee6d5', flank = color('#b9966a'), rust = color('#a96a3b'), dark = color('#4b3826'), white = color(belly), black = color('#17130f');
  const torso: Tint = (t, n, out) => {
    blend(out, flank, smooth(n.y, 0.55, -0.05) * 0.6);
    blend(out, dark, smooth(n.y, 0.65, 1) * smooth(t, 0.15, 0.4) * 0.45);
    blend(out, rust, smooth(t, 0.4, 0.15) * smooth(n.y, 0.1, 0.8) * 0.5);
    blend(out, white, smooth(t, 0.55, 0) * smooth(n.y, -0.1, -0.7) * 0.4);
    blend(out, white, smooth(t, 0.78, 1) * smooth(-n.y, 0.1, 0.7) * 0.5);
  };
  rig.add(animal, loft([st(0, 0.26, 0.3, 0.05, 0.085), st(0, 0.28, 0.2, 0.075, 0.115), st(0, 0.3, 0.02, 0.085, 0.125), st(0, 0.33, -0.14, 0.098, 0.135), st(0, 0.31, -0.28, 0.092, 0.118)], { radial: 16, steps: 6, capStart: 1, capEnd: 0.9, color: back, belly, tint: torso }), coat);
  head.position.set(0, 0.35, 0.26);
  const neck: Tint = (t, n, out) => { blend(out, rust, 0.45); blend(out, white, smooth(-n.y, 0.2, 0.8) * 0.6); };
  rig.add(head, loft([st(0, 0, -0.1, 0.06, 0.075), st(0, 0.03, 0.0, 0.05, 0.062), st(0, 0.05, 0.05, 0.045, 0.055)], { radial: 14, steps: 6, color: back, belly, tint: neck }), coat);
  const skull = new THREE.Group(); skull.position.set(0, 0.055, 0.05); skull.rotation.x = 0.25; head.add(skull);
  const face: Tint = (t, n, out) => {
    blend(out, flank, smooth(t, 0.3, 0.7) * 0.5);
    blend(out, white, smooth(-n.y, 0.2, 0.8) * smooth(t, 0.5, 0.9) * 0.9);
    blend(out, dark, smooth(t, 0.2, 0.55) * smooth(n.y, 0.7, 1) * 0.4);
  };
  rig.add(skull, loft([st(0, 0, -0.05, 0.045, 0.05), st(0, 0, 0.02, 0.052, 0.058), st(0, -0.01, 0.08, 0.038, 0.044), st(0, -0.02, 0.13, 0.025, 0.031), st(0, -0.026, 0.165, 0.015, 0.021)], { radial: 14, steps: 6, capStart: 0.9, capEnd: 0.5, color: back, belly, tint: face }), coat);
  rig.ellipsoid(skull, [0, -0.024, 0.172], [0.011, 0.008, 0.008], solid('#7a4c46', 0.4));
  hinge(rig, skull, 0, -0.035, 0.0, [st(0, -0.008, 0.02, 0.025, 0.013), st(0, -0.01, 0.07, 0.019, 0.011), st(0, -0.011, 0.12, 0.01, 0.008)], coat, belly, 0.5);
  const earTint: Tint = (t, n, out) => {
    blend(out, color('#d9c3a5'), smooth(n.z, 0.2, 0.8) * smooth(t, 0.1, 0.4) * smooth(t, 0.8, 0.5) * 0.7);
    blend(out, black, smooth(t, 0.78, 0.92) * 0.95);
  };
  for (const side of [-1, 1]) {
    rig.eye(skull, side * 0.044, 0.022, 0.03, 0.0135, '#8a5a22');
    const ear = earLoft(rig, skull, [side * 0.026, 0.05, -0.03], side, [st(side * 0.026, 0.05, -0.03, 0.02, 0.008), st(side * 0.04, 0.13, -0.04, 0.027, 0.008), st(side * 0.054, 0.225, -0.047, 0.026, 0.007), st(side * 0.062, 0.3, -0.053, 0.004, 0.004)], { radial: 10, steps: 6, color: '#9a7a54', tint: earTint }, coat, 1.5);
    ear.rotation.z = side * -0.1; ear.rotation.x = -0.15; ear.userData.rest = ear.rotation.clone();
  }
  const legTint: Tint = (t, n, out) => { blend(out, flank, 0.35); blend(out, white, smooth(t, 0.6, 0.95) * 0.5); };
  const paw = solid('#c4ad88', 0.85);
  for (const side of [-1, 1]) {
    const front = limb(rig, side * 0.042, 0.27, 0.2, [[0, 0, 0, 0.04], [0, -0.1, 0, 0.026], [0, -0.2, 0.01, 0.017], [0, -0.255, 0.02, 0.015]], 0, coat, { color: back, tint: legTint });
    foot(rig, front, 0, -0.259, 0.04, 0.07, 0.014, 0.012, paw, '#b9a27e', 4);
    const hind = limb(rig, side * 0.085, 0.3, -0.2, [[0, 0, 0, 0.078], [0, -0.1, 0.08, 0.052], [0, -0.21, -0.06, 0.028], [0, -0.27, -0.075, 0.02]], Math.PI, coat, { color: back, tint: legTint });
    foot(rig, hind, 0, -0.284, -0.02, 0.17, 0.028, 0.018, paw, '#b9a27e', 4);
  }
  const tailTint: Tint = (t, n, out) => { blend(out, black, smooth(n.y, 0, 0.7) * 0.9); blend(out, white, smooth(-n.y, 0, 0.5)); };
  rig.add(animal, loft([st(0, 0.31, -0.3, 0.02), st(0, 0.33, -0.34, 0.035, 0.03), st(0, 0.32, -0.385, 0.012)], { radial: 10, steps: 4, capEnd: 0.6, color: '#ffffff', tint: tailTint }), coat);
}

export function buildSquirrel(rig: Rig): void {
  const { animal, head } = rig;
  const coat = furMaterial({ key: 'squirrel', seed: 21, length: 22, count: 5000, contrast: 0.3, bump: 1.1, angle: 0.4 });
  const red = '#a9531f', cream = '#eadfca', tuft = color('#3f1c0d');
  const body = new THREE.Group(); body.position.y = 0.1; animal.add(body);
  rig = { ...rig, animal: body };
  const torso: Tint = (t, n, out) => { blend(out, color('#8f4318'), smooth(n.y, 0.2, 0.95) * smooth(t, 0.25, 0.0) * 0.5); };
  rig.add(body, loft([st(0, 0.0, -0.115, 0.045, 0.05), st(0, 0.012, -0.07, 0.07, 0.078), st(0, 0.02, -0.01, 0.068, 0.076), st(0, 0.035, 0.07, 0.056, 0.064), st(0, 0.062, 0.135, 0.048, 0.054)], { radial: 16, steps: 6, capStart: 0.9, capEnd: 0.2, color: red, belly: cream, tint: torso }), coat);
  // Rounded haunches and shoulders so the legs blend into the torso instead of poking out of it.
  for (const side of [-1, 1]) {
    blob(rig, body, [side * 0.052, 0.0, -0.065], [0.036, 0.05, 0.06], coat, '#a04c1d');
    blob(rig, body, [side * 0.036, 0.02, 0.095], [0.026, 0.034, 0.04], coat, '#a8531f');
  }

  head.position.set(0, 0.07, 0.14); body.add(head);
  const face: Tint = (t, n, out) => {
    blend(out, color(cream), smooth(t, 0.55, 0.85) * smooth(n.y, 0.2, -0.6) * 0.95);
    blend(out, color('#f1e6d0'), smooth(t, 0.3, 0.5) * smooth(Math.abs(n.x), 0.6, 0.95) * smooth(n.y, 0.4, 0.0) * 0.55);
  };
  rig.add(head, loft([st(0, -0.002, -0.07, 0.046, 0.05), st(0, 0.004, -0.02, 0.054, 0.058), st(0, 0.0, 0.03, 0.05, 0.053), st(0, -0.008, 0.075, 0.035, 0.038), st(0, -0.014, 0.105, 0.021, 0.024), st(0, -0.017, 0.118, 0.013, 0.014)], { radial: 14, steps: 5, capStart: 0.95, capEnd: 0.7, color: red, belly: '#d9a877', tint: face }), coat);
  rig.ellipsoid(head, [0, -0.012, 0.126], [0.0105, 0.0085, 0.0095], solid('#3a2625', 0.3));
  const jaw = hinge(rig, head, 0, -0.026, 0.01, [st(0, -0.004, 0.0, 0.026, 0.012), st(0, -0.006, 0.045, 0.019, 0.011), st(0, -0.008, 0.088, 0.009, 0.007)], coat, '#eadfca', 0.5);
  // Chisel incisors, always showing a little under the lip.
  for (const side of [-1, 1]) rig.add(head, loft([st(side * 0.0042, -0.026, 0.112, 0.0034, 0.0022), st(side * 0.0042, -0.037, 0.118, 0.003, 0.0018)], { radial: 5, steps: 1, capEnd: 0.3 }), solid('#e9b14d', 0.45));
  for (const side of [-1, 1]) {
    rig.eye(head, side * 0.041, 0.02, 0.034, 0.0145);
    const earTint: Tint = (t, n, out) => blend(out, tuft, smooth(t, 0.5, 1) * 0.95);
    earLoft(rig, head, [side * 0.03, 0.044, -0.026], side, [st(side * 0.03, 0.044, -0.026, 0.03, 0.011), st(side * 0.035, 0.07, -0.031, 0.034, 0.01), st(side * 0.039, 0.093, -0.036, 0.024, 0.008), st(side * 0.041, 0.112, -0.04, 0.009, 0.005), st(side * 0.042, 0.14, -0.043, 0.003, 0.003)], { radial: 8, steps: 5, color: red, tint: earTint }, coat);
  }
  // A held acorn sits across the incisors; `animateSquirrel` shows it while the squirrel carries or eats one.
  const held = new THREE.Mesh(createAcornGeometry(), createAcornMaterial()); held.position.set(0, -0.03, 0.112); held.rotation.z = Math.PI / 2; held.scale.setScalar(0.85); held.visible = false; head.add(held);
  animal.userData.heldAcorn = held; animal.userData.jaw = jaw;

  // Eight hinged tail segments, each starting where the last ends, so the plume can bend smoothly along its length.
  const tail: THREE.Group[] = [], segments = 8, length = 0.034;
  const widthAt = (u: number) => 0.034 + 0.036 * Math.sin(Math.PI * Math.min(1, u * 0.82 + 0.1)) ** 0.8 * (1 - 0.35 * u) - 0.026 * smooth(u, 0.9, 1);
  const heightAt = (u: number) => 0.032 + 0.012 * Math.sin(Math.PI * Math.min(1, u * 0.8 + 0.1)) - 0.024 * smooth(u, 0.9, 1);
  let parent: THREE.Object3D = body;
  for (let index = 0; index < segments; index++) {
    const joint = new THREE.Group(); joint.position.set(0, index ? 0 : 0.012, index ? -length : -0.125); parent.add(joint); tail.push(joint);
    const u0 = index / segments, u1 = (index + 1) / segments;
    const tone = new THREE.Color('#a14c1c').lerp(new THREE.Color('#5a2810'), smooth(u0, 0.3, 1) * 0.6).lerp(new THREE.Color('#d9a371'), smooth(u0, 0.8, 1) * 0.45);
    const tint: Tint = (t, n, out) => { out.copy(tone).lerp(color('#c98550'), smooth(Math.abs(n.x), 0.75, 1) * 0.3); };
    // Each piece reaches half a segment past both joints, so bending never opens a gap between neighbours.
    const over = 0.5 / segments;
    rig.add(joint, loft([st(0, 0, index ? length * 0.5 : 0, widthAt(u0 - (index ? over : 0)), heightAt(u0 - (index ? over : 0))), st(0, 0, -length * 1.5, widthAt(u1 + over), heightAt(u1 + over))], { radial: 12, steps: 1, capStart: index ? 0 : 0.6, capEnd: 0.9, color: '#ffffff', tint }), coat);
    parent = joint;
  }
  animal.userData.tail = tail;

  const legTint: Tint = (t, n, out) => blend(out, color('#d29a64'), smooth(t, 0.55, 1) * 0.45);
  for (const side of [-1, 1]) {
    const arm = limb(rig, side * 0.04, 0.0, 0.1, [[0, 0.01, 0, 0.03], [0, -0.04, -0.014, 0.022], [0, -0.078, 0.008, 0.015], [0, -0.1, 0.03, 0.012]], 0, coat, { color: '#a8592a', tint: legTint });
    arm.userData.front = true;
    foot(rig, arm, 0, -0.108, 0.04, 0.05, 0.016, 0.01, coat, '#bd7a47', 4);
    const hind = limb(rig, side * 0.058, 0.0, -0.065, [[0, 0.01, 0, 0.044], [0, -0.03, 0.025, 0.034], [0, -0.075, -0.012, 0.018], [0, -0.1, -0.006, 0.014]], 0.9, coat, { color: '#a14e20', tint: legTint });
    hind.userData.front = false;
    foot(rig, hind, 0, -0.105, 0.05, 0.1, 0.02, 0.012, coat, '#b5693a', 4);
  }
  animal.userData.squirrelBody = body;
}
