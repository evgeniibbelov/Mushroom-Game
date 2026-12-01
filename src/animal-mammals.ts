import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { blend, blob, color, foot, furMaterial, hoof, limb, loft, smooth, solid, st, tube } from './animal-models';
import type { Rig, Tint } from './animal-models';

function jawPivot(rig: Rig, skull: THREE.Group, x: number, y: number, z: number, stations: ReturnType<typeof st>[], material: THREE.Material, hex: string): void {
  const jaw = new THREE.Group(); jaw.position.set(x, y, z); skull.add(jaw);
  rig.add(jaw, loft(stations, { radial: 10, steps: 4, capEnd: 0.5, color: hex }), material);
  rig.head.userData.jaw = jaw;
}

export function buildWolf(rig: Rig): void {
  const { animal, head } = rig;
  const coat = furMaterial({ key: 'wolf', seed: 5, length: 34, count: 4600, contrast: 0.34, bump: 1.4, angle: 0.5 });
  const saddle = color('#4b453c'), flank = color('#8c8373'), pale = color('#cdc5b2'), tan = color('#98876a');
  const torso: Tint = (t, n, out) => {
    blend(out, saddle, smooth(n.y, 0.2, 0.9) * smooth(t, 0.05, 0.3) * smooth(t, 0.95, 0.7) * 0.85);
    blend(out, flank, smooth(n.y, 0.5, 0) * 0.5);
  };
  rig.add(animal, loft([st(0, 0.64, 0.38, 0.125, 0.215), st(0, 0.66, 0.16, 0.15, 0.245), st(0, 0.69, -0.1, 0.145, 0.22), st(0, 0.71, -0.34, 0.13, 0.2)], { radial: 16, steps: 6, capStart: 1, capEnd: 0.9, color: '#6d665a', belly: '#cbc3b0', tint: torso }), coat);
  head.position.set(0, 0.72, 0.36);
  const ruff: Tint = (t, n, out) => { blend(out, saddle, smooth(n.y, 0.3, 1) * 0.55); blend(out, pale, smooth(-n.y, 0.2, 0.8) * 0.5); };
  rig.add(head, loft([st(0, 0, -0.08, 0.135, 0.175), st(0, 0.07, 0.12, 0.115, 0.155), st(0, 0.11, 0.3, 0.095, 0.12)], { radial: 14, steps: 6, color: '#6d665a', belly: '#cbc3b0', tint: ruff }), coat);
  const skull = new THREE.Group(); skull.position.set(0, 0.11, 0.3); skull.rotation.x = 0.22; head.add(skull);
  const face: Tint = (t, n, out) => {
    blend(out, pale, smooth(t, 0.45, 0.8) * 0.75 * smooth(n.y, 0.7, -0.2) + smooth(t, 0.2, 0.4) * smooth(Math.abs(n.x), 0.4, 0.9) * 0.55);
    blend(out, saddle, smooth(t, 0.5, 0.8) * smooth(n.y, 0.6, 0.95) * 0.7);
  };
  rig.add(skull, loft([st(0, 0, -0.1, 0.095, 0.1), st(0, 0.005, 0, 0.112, 0.112), st(0, -0.01, 0.1, 0.076, 0.082), st(0, -0.025, 0.21, 0.054, 0.06), st(0, -0.03, 0.28, 0.05, 0.052)], { radial: 14, steps: 6, capStart: 0.9, capEnd: 0.5, color: '#6d665a', belly: '#c9c0ad', tint: face }), coat);
  rig.ellipsoid(skull, [0, -0.022, 0.312], [0.04, 0.03, 0.034], solid('#141110', 0.3));
  jawPivot(rig, skull, 0, -0.05, 0.02, [st(0, 0, 0.02, 0.035, 0.024), st(0, -0.005, 0.13, 0.042, 0.026), st(0, -0.015, 0.24, 0.03, 0.02)], coat, '#c4bba7');
  for (const side of [-1, 1]) {
    rig.eye(skull, side * 0.075, 0.04, 0.07, 0.016, '#c58a2c');
    const earTint: Tint = (t, n, out) => { blend(out, color('#2b2621'), smooth(t, 0.65, 1) * 0.6 + smooth(n.z, 0.2, 0.9) * 0.5); };
    rig.add(skull, loft([st(side * 0.07, 0.07, -0.04, 0.05, 0.018), st(side * 0.082, 0.15, -0.052, 0.043, 0.016), st(side * 0.092, 0.25, -0.065, 0.005, 0.004)], { radial: 10, steps: 5, color: '#6d665a', tint: earTint }), coat);
  }
  const legTint: Tint = (t, n, out) => { blend(out, tan, 0.5); blend(out, color('#3d362d'), smooth(n.z, 0.4, 0.95) * smooth(t, 0.2, 0.7) * 0.6); };
  for (const side of [-1, 1]) {
    const front = limb(rig, side * 0.1, 0.58, 0.26, [[0, 0, 0, 0.075], [0, -0.18, -0.02, 0.058], [0, -0.36, 0, 0.04], [0, -0.48, 0, 0.033], [0, -0.545, 0.03, 0.03]], side < 0 ? 0 : Math.PI, coat, { color: '#84765e', tint: legTint });
    foot(rig, front, 0, -0.555, 0.06, 0.16, 0.04, 0.026, solid('#6f6454', 0.85), '#84765e', 4);
    const hind = limb(rig, side * 0.11, 0.58, -0.3, [[0, 0, 0, 0.1], [0, -0.17, 0.07, 0.078], [0, -0.34, 0.02, 0.05], [0, -0.42, -0.07, 0.038], [0, -0.54, -0.04, 0.03], [0, -0.553, 0, 0.029]], side < 0 ? Math.PI : 0, coat, { color: '#84765e', tint: legTint });
    foot(rig, hind, 0, -0.555, 0.03, 0.16, 0.04, 0.026, solid('#6f6454', 0.85), '#84765e', 4);
  }
  const tailTint: Tint = (t, n, out) => { blend(out, saddle, smooth(n.y, 0.2, 0.9) * 0.5); blend(out, color('#2a2622'), smooth(t, 0.78, 1) * 0.9); blend(out, pale, smooth(-n.y, 0.4, 0.9) * 0.4); };
  rig.add(animal, loft([st(0, 0.67, -0.36, 0.045), st(0, 0.6, -0.52, 0.068), st(0, 0.46, -0.7, 0.082), st(0, 0.31, -0.82, 0.07), st(0, 0.2, -0.87, 0.034)], { radial: 12, steps: 5, capEnd: 0.6, color: '#6d665a', belly: '#9a9282', tint: tailTint }), coat);
}

export function buildBear(rig: Rig): void {
  const { animal, head } = rig;
  const coat = furMaterial({ key: 'bear', seed: 9, length: 38, count: 4200, contrast: 0.38, bump: 1.6, angle: 0.55 });
  const brown = '#5a432f', hump = color('#7a5e42'), dark = color('#352819');
  const torso: Tint = (t, n, out) => {
    blend(out, hump, smooth(n.y, 0.3, 1) * smooth(t, 0.05, 0.2) * smooth(t, 0.55, 0.3) * 0.8);
    blend(out, dark, smooth(t, 0.55, 1) * 0.25);
  };
  rig.add(animal, loft([st(0, 0.76, 0.6, 0.2, 0.3), st(0, 0.88, 0.34, 0.31, 0.4), st(0, 0.78, -0.04, 0.34, 0.38), st(0, 0.74, -0.42, 0.33, 0.36), st(0, 0.72, -0.78, 0.26, 0.3)], { radial: 18, steps: 6, capStart: 1, capEnd: 0.9, color: brown, belly: '#44352a', tint: torso }), coat);
  head.position.set(0, 0.92, 0.56);
  const neckTint: Tint = (t, n, out) => { blend(out, hump, smooth(n.y, 0.2, 1) * 0.5); };
  rig.add(head, loft([st(0, 0, -0.1, 0.25, 0.3), st(0, 0.02, 0.12, 0.215, 0.26), st(0, 0, 0.28, 0.18, 0.21)], { radial: 14, steps: 6, color: brown, belly: '#44352a', tint: neckTint }), coat);
  const skull = new THREE.Group(); skull.position.set(0, 0, 0.28); skull.rotation.x = 0.3; head.add(skull);
  const face: Tint = (t, n, out) => { blend(out, color('#7b6045'), smooth(t, 0.55, 0.85) * smooth(n.y, 0.6, -0.4) * 0.8); };
  rig.add(skull, loft([st(0, 0, -0.12, 0.18, 0.2), st(0, 0, 0, 0.21, 0.22), st(0, -0.02, 0.13, 0.145, 0.145), st(0, -0.05, 0.26, 0.098, 0.092), st(0, -0.06, 0.34, 0.09, 0.083)], { radial: 16, steps: 6, capStart: 0.9, capEnd: 0.5, color: brown, belly: '#5e4733', tint: face }), coat);
  rig.ellipsoid(skull, [0, -0.052, 0.372], [0.074, 0.05, 0.04], solid('#17120f', 0.3));
  jawPivot(rig, skull, 0, -0.1, 0.03, [st(0, 0, 0.03, 0.07, 0.035), st(0, -0.01, 0.16, 0.078, 0.038), st(0, -0.03, 0.27, 0.058, 0.03)], coat, '#4e3b2a');
  for (const side of [-1, 1]) {
    rig.eye(skull, side * 0.105, 0.06, 0.12, 0.02);
    blob(rig, skull, [side * 0.15, 0.19, -0.08], [0.066, 0.074, 0.036], coat, '#3a2c1f');
  }
  const legTint: Tint = (t, n, out) => blend(out, dark, 0.55);
  for (const side of [-1, 1]) {
    const front = limb(rig, side * 0.27, 0.62, 0.38, [[0, 0, 0, 0.145], [0, -0.2, 0, 0.115], [0, -0.4, 0.0, 0.088], [0, -0.52, 0.01, 0.08]], side < 0 ? 0 : Math.PI, coat, { color: '#3f3022', tint: legTint });
    foot(rig, front, 0, -0.575, 0.07, 0.3, 0.085, 0.048, solid('#2a1f17', 0.85), '#2f241a', 5);
    const hind = limb(rig, side * 0.27, 0.62, -0.56, [[0, 0, 0, 0.17], [0, -0.18, 0.05, 0.135], [0, -0.38, 0.0, 0.095], [0, -0.52, -0.03, 0.082]], side < 0 ? Math.PI : 0, coat, { color: '#3f3022', tint: legTint });
    foot(rig, hind, 0, -0.575, 0.04, 0.34, 0.088, 0.048, solid('#2a1f17', 0.85), '#2f241a', 5);
  }
  blob(rig, animal, [0, 0.7, -1.02], [0.06, 0.06, 0.05], coat, '#35281b');
}

export function buildBoar(rig: Rig): void {
  const { animal, head } = rig;
  const coat = furMaterial({ key: 'boar', seed: 13, length: 40, count: 5200, contrast: 0.46, bump: 1.8, angle: 0.7 });
  const back = '#5b4b3b', belly = '#75644f', dark = color('#3b3129'), light = color('#85735d');
  const torso: Tint = (t, n, out) => { blend(out, dark, smooth(n.y, 0.4, 1) * 0.55); blend(out, light, smooth(-n.y, 0.1, 0.8) * 0.25); };
  rig.add(animal, loft([st(0, 0.62, 0.5, 0.17, 0.3), st(0, 0.64, 0.26, 0.26, 0.33), st(0, 0.62, -0.1, 0.27, 0.32), st(0, 0.56, -0.46, 0.24, 0.28), st(0, 0.54, -0.64, 0.19, 0.23)], { radial: 18, steps: 6, capStart: 0.8, capEnd: 0.8, color: back, belly, tint: torso }), coat);
  head.position.set(0, 0.74, 0.48);
  rig.add(head, loft([st(0, 0, -0.1, 0.23, 0.29), st(0, -0.01, 0.16, 0.2, 0.25), st(0, -0.05, 0.3, 0.15, 0.18)], { radial: 14, steps: 6, color: back, belly, tint: torso }), coat);
  const skull = new THREE.Group(); skull.position.set(0, -0.05, 0.3); skull.rotation.x = 0.32; head.add(skull);
  const face: Tint = (t, n, out) => { blend(out, light, smooth(t, 0.3, 0.7) * smooth(Math.abs(n.x), 0.3, 0.9) * 0.55); blend(out, color('#4d4036'), smooth(t, 0.85, 1) * 0.8); };
  rig.add(skull, loft([st(0, 0.02, -0.15, 0.14, 0.16), st(0, 0, 0, 0.14, 0.16), st(0, -0.03, 0.17, 0.085, 0.1), st(0, -0.05, 0.33, 0.07, 0.08), st(0, -0.06, 0.43, 0.068, 0.07)], { radial: 14, steps: 6, capStart: 0.9, capEnd: 0.4, color: back, belly: '#5d5042', tint: face }), coat);
  rig.ellipsoid(skull, [0, -0.062, 0.475], [0.073, 0.06, 0.028], solid('#3a2c27', 0.35));
  for (const side of [-1, 1]) {
    rig.ellipsoid(skull, [side * 0.026, -0.058, 0.502], [0.014, 0.012, 0.01], solid('#0f0b0a', 0.3));
    rig.eye(skull, side * 0.108, 0.05, 0.05, 0.013, '#3b2a1a');
    const earTint: Tint = (t, n, out) => blend(out, dark, smooth(t, 0.5, 1) * 0.7);
    rig.add(skull, loft([st(side * 0.085, 0.09, -0.1, 0.05, 0.016), st(side * 0.115, 0.18, -0.12, 0.042, 0.014), st(side * 0.14, 0.26, -0.14, 0.005, 0.004)], { radial: 10, steps: 5, color: back, tint: earTint }), coat);
    tube(rig, skull, [[side * 0.07, -0.07, 0.3], [side * 0.095, -0.03, 0.375], [side * 0.09, 0.03, 0.4]], [0.014, 0.011, 0.002], solid('#d9cfb8', 0.55));
  }
  for (const side of [-1, 1]) {
    const front = limb(rig, side * 0.19, 0.42, 0.34, [[0, 0, 0, 0.082], [0, -0.15, 0, 0.058], [0, -0.29, 0, 0.04], [0, -0.38, 0.01, 0.036]], side < 0 ? 0 : Math.PI, coat, { color: '#4a3d31', tint: (t, n, out) => blend(out, dark, 0.35) });
    hoof(rig, front, 0, -0.385, 0.01, 0.036, solid('#1c1714', 0.4));
    const hind = limb(rig, side * 0.2, 0.42, -0.42, [[0, 0, 0, 0.108], [0, -0.15, 0.05, 0.075], [0, -0.29, 0, 0.046], [0, -0.38, 0, 0.038]], side < 0 ? Math.PI : 0, coat, { color: '#4a3d31', tint: (t, n, out) => blend(out, dark, 0.35) });
    hoof(rig, hind, 0, -0.385, 0, 0.036, solid('#1c1714', 0.4));
  }
  const ridge: [number, number][] = [[0.8, 0.9], [0.62, 0.99], [0.4, 1.0], [0.2, 0.99], [-0.1, 0.95], [-0.46, 0.85], [-0.64, 0.78]];
  const spikes: THREE.BufferGeometry[] = [];
  for (let index = 0; index < 44; index++) {
    const along = index / 43 * (ridge.length - 1), i = Math.min(ridge.length - 2, Math.floor(along)), f = along - i;
    const z = THREE.MathUtils.lerp(ridge[i][0], ridge[i + 1][0], f), y = THREE.MathUtils.lerp(ridge[i][1], ridge[i + 1][1], f);
    const height = 0.1 + 0.07 * Math.sin(index * 1.7) ** 2, cone = new THREE.ConeGeometry(0.011, height, 4);
    cone.translate(0, height / 2, 0); cone.rotateX(-0.55 - (index % 3) * 0.1); cone.rotateZ(Math.sin(index * 2.3) * 0.25); cone.translate((Math.sin(index * 5.1)) * 0.025, y - 0.03, z);
    spikes.push(cone);
  }
  rig.add(animal, mergeGeometries(spikes)!, solid('#241e19', 0.8));
  tube(rig, animal, [[0, 0.58, -0.64], [0.01, 0.46, -0.76], [0.02, 0.33, -0.8]], [0.02, 0.012, 0.01], coat);
}

export function buildSquirrel(rig: Rig): void {
  const { animal, head } = rig;
  const coat = furMaterial({ key: 'squirrel', seed: 21, length: 22, count: 5000, contrast: 0.3, bump: 1.1, angle: 0.4 });
  const red = '#a14e20', cream = color('#e6dcc8'), tuft = color('#4d2411');
  const body = new THREE.Group(); body.position.y = 0.14; animal.add(body);
  const torso: Tint = (t, n, out) => { blend(out, cream, smooth(n.z, 0.15, 0.7) * smooth(t, 0.12, 0.35) * smooth(t, 0.9, 0.75) * 0.95); };
  rig.add(body, loft([st(0, -0.08, -0.075, 0.085, 0.085), st(0, 0.01, -0.07, 0.098, 0.105), st(0, 0.11, -0.03, 0.085, 0.09), st(0, 0.19, 0.045, 0.055, 0.06)], { radial: 14, steps: 6, capStart: 0.8, capEnd: 0.4, color: red, belly: '#b0652f', tint: torso }), coat);
  head.position.set(0, 0.2, 0.1); body.add(head);
  const face: Tint = (t, n, out) => blend(out, cream, smooth(t, 0.55, 0.8) * smooth(n.y, 0.3, -0.5) * 0.9);
  rig.add(head, loft([st(0, 0, -0.06, 0.05, 0.055), st(0, 0, 0, 0.056, 0.058), st(0, -0.01, 0.06, 0.036, 0.04), st(0, -0.015, 0.098, 0.021, 0.022)], { radial: 12, steps: 5, capStart: 0.8, capEnd: 0.5, color: red, belly: '#c98a5a', tint: face }), coat);
  rig.ellipsoid(head, [0, -0.015, 0.112], [0.011, 0.009, 0.009], solid('#3a2625', 0.3));
  for (const side of [-1, 1]) {
    rig.eye(head, side * 0.043, 0.014, 0.028, 0.015);
    const earTint: Tint = (t, n, out) => blend(out, tuft, smooth(t, 0.55, 1) * 0.9);
    rig.add(head, loft([st(side * 0.032, 0.04, -0.02, 0.03, 0.01), st(side * 0.04, 0.09, -0.03, 0.026, 0.009), st(side * 0.046, 0.165, -0.045, 0.004, 0.004)], { radial: 8, steps: 5, color: red, tint: earTint }), coat);
  }
  const tailTint: Tint = (t, n, out) => { blend(out, color('#8c4219'), 0.5); blend(out, color('#cf9560'), smooth(t, 0.7, 1) * 0.6); };
  rig.add(body, loft([st(0, -0.04, -0.1, 0.03), st(0, 0.04, -0.22, 0.055, 0.04), st(0, 0.2, -0.3, 0.075, 0.05), st(0, 0.34, -0.27, 0.085, 0.055), st(0, 0.4, -0.15, 0.07, 0.05), st(0, 0.38, -0.07, 0.03, 0.03)], { radial: 12, steps: 6, capStart: 0.5, capEnd: 0.8, color: red, tint: tailTint }), coat);
  animal.userData.tail = body.children[body.children.length - 1];
  const legTint: Tint = (t, n, out) => blend(out, color('#c98a5a'), 0.4);
  for (const side of [-1, 1]) {
    const arm = limb(rig, side * 0.04, 0.19, 0.055, [[0, 0, 0, 0.03], [0, -0.07, 0.03, 0.02], [0, -0.15, 0.065, 0.013]], side < 0 ? 0 : Math.PI, coat, { color: '#a8592a', tint: legTint });
    foot(rig, arm, 0, -0.175, 0.08, 0.05, 0.016, 0.011, coat, '#c98a5a');
    const hind = limb(rig, side * 0.075, 0.14, -0.09, [[0, 0, 0, 0.052], [0, -0.06, -0.01, 0.036], [0, -0.115, 0.04, 0.016]], side < 0 ? Math.PI : 0, coat, { color: '#a14e20', tint: legTint });
    foot(rig, hind, 0, -0.13, 0.08, 0.1, 0.022, 0.014, coat, '#b8683a');
  }
  animal.userData.squirrelBody = body;
}
