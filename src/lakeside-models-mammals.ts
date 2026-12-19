import * as THREE from 'three';
import { blend, blob, color, createRig, earLoft, furMaterial, jawPivot, limb, loft, smooth, solid, st, tube } from './animal-models';
import type { Rig, Tint, V3 } from './animal-models';
import type { LakesideModel, LakesideModelBuilder } from './lakeside-types';

/**
 * Lakeside mammals: Eurasian otter and European badger. Both follow the contract in `lakeside-types.ts` (faces +z, soles on y = 0, metres):
 * `body` (pivot at the centre of mass, rest height in `userData.restY`) holds torso, `head` (with `jaw`) and `tail`; the four legs
 * `legFL/legFR/legBL/legBR` are siblings of `body`, pivoting at shoulder/hip and hanging along -y.
 * Teeth, mouth roof and tongue are always visible but sit inside the closed muzzle; `head.userData.mouth` lists them for an engine that wants to toggle.
 */

interface MouthSpec { x: number; upperZ: number; upperY: number; lowerZ: number; lowerY: number; fang: number; roof: [number, number, number, number]; tongue: [number, number, number, number] }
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
      cone(skull, side * spec.x * (0.45 + offset * 0.3), spec.upperY, spec.upperZ + spec.fang * 0.9, spec.fang * 0.3, spec.fang * 0.1, -1);
      cone(jaw, side * spec.x * (0.4 + offset * 0.3), spec.lowerY, spec.lowerZ + spec.fang * 0.9, spec.fang * 0.28, spec.fang * 0.1, 1);
    }
  }
  const [roofY, roofZ, roofX, roofLength] = spec.roof, [tongueY, tongueZ, tongueX, tongueLength] = spec.tongue;
  parts.push(rig.ellipsoid(skull, [0, roofY, roofZ], [roofX, roofX * 0.2, roofLength], solid('#5a1f22', 0.5)));
  parts.push(rig.ellipsoid(jaw, [0, tongueY, tongueZ], [tongueX, tongueX * 0.4, tongueLength], solid('#b4545c', 0.5)));
  rig.head.userData.mouth = parts;
}

/** Thin pale whisker from `from` out to `to`, drooping slightly. */
function whisker(rig: Rig, parent: THREE.Object3D, from: V3, to: V3, material: THREE.Material): void {
  const mid: V3 = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 + 0.004, (from[2] + to[2]) / 2];
  const mesh = rig.add(parent, loft([st(...from, 0.0007), st(...mid, 0.0005), st(...to, 0.00018)], { radial: 4, steps: 3, capEnd: 0.4 }), material);
  mesh.name = 'whisker'; mesh.castShadow = false;
}

interface Frame { root: THREE.Group; body: THREE.Group; shell: THREE.Group; head: THREE.Group; rig: Rig; restY: number }
/** Root + body (pivot at height `restY`) + shell that cancels the offset, so all geometry is written in absolute standing coordinates. */
function frame(restY: number): Frame {
  const root = new THREE.Group(), body = new THREE.Group(), shell = new THREE.Group(), head = new THREE.Group();
  body.name = 'body'; head.name = 'head';
  body.position.y = restY; body.userData.restY = restY; shell.position.y = -restY;
  root.add(body); body.add(shell); shell.add(head);
  const rig = createRig(root, head);
  return { root, body, shell, head, rig, restY };
}

/** Rebuilds `rig.add`-style parenting so `limb()` (which parents to `rig.animal`) puts legs on the root; then names them. */
function legs(f: Frame, defs: { name: 'legFL' | 'legFR' | 'legBL' | 'legBR'; x: number; y: number; z: number; chain: [number, number, number, number][]; phase: number; foot: (pivot: THREE.Group) => void }[], coat: THREE.Material, options: { color: string; belly?: string; tint?: Tint; lateral?: number }): void {
  for (const def of defs) {
    const pivot = limb(f.rig, def.x, def.y, def.z, def.chain, def.phase, coat, options);
    pivot.name = def.name; def.foot(pivot);
  }
}

// ───────────────────────────── Eurasian otter ─────────────────────────────
function buildOtter(): LakesideModel {
  const f = frame(0.15), { rig, shell, head, root, body } = f;
  const coat = furMaterial({ key: 'otter-wet', seed: 211, length: 24, count: 5600, contrast: 0.26, bump: 0.9, angle: 0.5, roughness: 0.58 });
  const back = color('#3b2b21'), flank = color('#4f3b2c'), under = color('#7a644e'), cream = color('#c9b79a'), dark = color('#251912');
  const torso: Tint = (t, n, out) => {
    blend(out, flank, smooth(n.y, 0.55, -0.1) * 0.55);
    blend(out, under, smooth(-n.y, 0.1, 0.8) * 0.85);
    blend(out, cream, smooth(-n.y, 0.35, 0.95) * smooth(t, 0.35, 0.05) * 0.8);
    blend(out, dark, smooth(n.y, 0.4, 1) * 0.35);
  };
  const wetLook = (c: THREE.Color) => c;
  void wetLook;
  rig.add(shell, loft([
    st(0, 0.15, 0.17, 0.072, 0.076), st(0, 0.16, 0.11, 0.088, 0.088), st(0, 0.162, 0.0, 0.092, 0.088), st(0, 0.158, -0.1, 0.1, 0.092), st(0, 0.148, -0.23, 0.104, 0.092), st(0, 0.135, -0.32, 0.08, 0.072),
  ], { radial: 18, steps: 6, capStart: 1, capEnd: 0.8, color: back, belly: under, tint: torso }), coat);

  head.position.set(0, 0.168, 0.2); head.rotation.x = 0.1;
  const neck: Tint = (t, n, out) => { blend(out, under, smooth(-n.y, 0.1, 0.8) * 0.7); blend(out, cream, smooth(-n.y, 0.3, 0.9) * smooth(t, 0.2, 0.9) * 0.9); };
  rig.add(head, loft([st(0, -0.01, -0.14, 0.078, 0.082), st(0, 0.0, -0.06, 0.07, 0.07), st(0, 0.004, 0.03, 0.06, 0.054)], { radial: 16, steps: 5, color: back, belly: under, tint: neck }), coat);
  const skull = new THREE.Group(); skull.position.set(0, 0.0, 0.02); skull.rotation.x = 0.1; head.add(skull); skull.name = 'skull';
  const face: Tint = (t, n, out) => {
    blend(out, cream, smooth(-n.y, 0.0, 0.7) * smooth(t, 0.2, 0.55) * 0.95);
    blend(out, cream, smooth(Math.abs(n.x), 0.55, 0.95) * smooth(t, 0.45, 0.75) * smooth(-n.y, 0.4, -0.3) * 0.55);
    blend(out, flank, smooth(t, 0.5, 0.9) * smooth(n.y, 0.4, 0.95) * 0.4);
  };
  rig.add(skull, loft([st(0, 0, -0.06, 0.056, 0.052), st(0, 0.002, 0.0, 0.058, 0.049), st(0, -0.003, 0.05, 0.05, 0.039), st(0, -0.008, 0.09, 0.04, 0.03), st(0, -0.012, 0.118, 0.032, 0.022)], { radial: 16, steps: 6, capStart: 0.9, capEnd: 0.6, color: back, belly: cream, tint: face }), coat);
  const nose = rig.ellipsoid(skull, [0, -0.004, 0.125], [0.021, 0.011, 0.0085], solid('#17120f', 0.42)); nose.name = 'nose';
  const jaw = jawPivot(rig, skull, 0, -0.017, 0.0, [st(0, -0.008, 0.03, 0.036, 0.014), st(0, -0.009, 0.075, 0.031, 0.013), st(0, -0.01, 0.108, 0.021, 0.011)], coat, '#cdbca0', 0.55);
  jaw.name = 'jaw';
  mouth(rig, skull, { x: 0.017, upperZ: 0.098, upperY: -0.02, lowerZ: 0.088, lowerY: 0.006, fang: 0.014, roof: [-0.03, 0.065, 0.02, 0.045], tongue: [-0.002, 0.065, 0.014, 0.05] });
  const whiskerMat = solid('#d9d1bf', 0.5);
  for (const side of [-1, 1]) {
    rig.eye(skull, side * 0.045, 0.02, 0.042, 0.0068);
    blob(rig, skull, [side * 0.037, 0.041, -0.03], [0.012, 0.011, 0.007], coat, '#3b2b21').name = 'ear';
    // Whisker pads: three fan rows from the broad muzzle plus a pair of brow whiskers.
    for (const [row, [dy, dz]] of ([[0.008, 0.0], [0.0, 0.004], [-0.007, 0.0]] as [number, number][]).entries()) {
      whisker(rig, skull, [side * 0.017, -0.004 + dy * 0.2, 0.108 + dz], [side * (0.075 - row * 0.008), -0.016 + dy * 2.2 - row * 0.012, 0.128 + row * 0.004 + (row === 0 ? 0.01 : 0)], whiskerMat);
    }
    whisker(rig, skull, [side * 0.03, 0.026, 0.07], [side * 0.05, 0.05, 0.1], whiskerMat);
  }

  // Thick, tapering rudder tail, carried low and slightly arched.
  const tail = new THREE.Group(); tail.name = 'tail'; tail.position.set(0, 0.14, -0.3); shell.add(tail);
  const tailTint: Tint = (t, n, out) => { blend(out, under, smooth(-n.y, 0.2, 0.9) * 0.5); blend(out, dark, smooth(t, 0.7, 1) * 0.35); };
  rig.add(tail, loft([st(0, 0.0, 0.0, 0.058, 0.05), st(0, -0.002, -0.11, 0.049, 0.043), st(0, -0.015, -0.24, 0.032, 0.029), st(0, -0.05, -0.36, 0.017, 0.016), st(0, -0.09, -0.45, 0.006, 0.006)], { radial: 12, steps: 7, capEnd: 0.9, color: back, belly: under, tint: tailTint }), coat);

  const paw = solid('#2a1d15', 0.5), web = solid('#33251c', 0.5), skin = solid('#1f1611', 0.55);
  const foot = (pivot: THREE.Group, y: number, z: number, length: number, width: number, claws: number) => {
    rig.add(pivot, loft([st(0, y + 0.012, z - length * 0.35, width * 0.8, 0.017), st(0, y + 0.004, z + length * 0.05, width, 0.012), st(0, y - 0.003, z + length * 0.5, width * 0.9, 0.008)], { radial: 10, steps: 3, capStart: 0.7, capEnd: 0.6, color: '#2d2018' }), paw);
    // Webbing between the toes: a thin fan.
    const membrane = rig.ellipsoid(pivot, [0, y - 0.004, z + length * 0.4], [width * 1.12, 0.0035, length * 0.3], web); membrane.name = 'web';
    for (let i = 0; i < claws; i++) {
      const dx = (i - (claws - 1) / 2) * (width * 1.55 / claws);
      rig.add(pivot, loft([st(dx, y - 0.004, z + length * 0.62, 0.0038, 0.0045), st(dx * 1.12, y - 0.009, z + length * 0.78, 0.0035, 0.004), st(dx * 1.15, y - 0.012, z + length * 0.86, 0.0006)], { radial: 5, steps: 1, capEnd: 0.3 }), skin);
    }
  };
  const defs: Parameters<typeof legs>[1] = [];
  for (const side of [-1, 1]) {
    defs.push({ name: side < 0 ? 'legFL' : 'legFR', x: side * 0.072, y: 0.135, z: 0.2, phase: side < 0 ? 0 : Math.PI, foot: p => foot(p, -0.122, 0.0, 0.085, 0.026, 5), chain: [[0, 0, 0, 0.046], [0, -0.04, -0.004, 0.036], [0, -0.082, 0.004, 0.026], [0, -0.118, 0.006, 0.019]] });
    defs.push({ name: side < 0 ? 'legBL' : 'legBR', x: side * 0.078, y: 0.135, z: -0.2, phase: side < 0 ? Math.PI : 0, foot: p => foot(p, -0.122, -0.01, 0.115, 0.03, 5), chain: [[0, 0, 0, 0.066], [0, -0.04, 0.016, 0.05], [0, -0.082, 0.006, 0.032], [0, -0.118, -0.006, 0.02]] });
  }
  legs(f, defs, coat, { color: '#3b2b21', belly: '#2d2018', tint: (t, n, out) => { blend(out, color('#2c1f17'), smooth(t, 0.4, 0.8) * 0.6); } });
  void tube; void body;
  return { group: root, height: 0.26, length: 1.18 };
}

// ───────────────────────────── European badger ─────────────────────────────
function buildBadger(): LakesideModel {
  const f = frame(0.23), { rig, shell, head, root } = f;
  const coat = furMaterial({ key: 'badger', seed: 307, length: 30, count: 7200, contrast: 0.42, bump: 1.5, angle: 0.5 });
  const silver = color('#85888c'), flank = color('#74777b'), ridge = color('#5e6064'), black = color('#08080a'), white = color('#f6f4ee');
  const torso: Tint = (t, n, out) => {
    blend(out, flank, smooth(n.y, 0.6, 0.0) * 0.5);
    blend(out, ridge, smooth(n.y, 0.75, 1) * 0.55);
    blend(out, black, smooth(-n.y, -0.05, 0.42) * 0.95);
    blend(out, black, smooth(t, 0.32, 0.04) * smooth(n.y, 0.62, -0.2) * 0.62);
  };
  rig.add(shell, loft([
    st(0, 0.205, 0.1, 0.1, 0.105), st(0, 0.222, 0.03, 0.13, 0.122), st(0, 0.232, -0.07, 0.142, 0.13), st(0, 0.24, -0.19, 0.148, 0.135), st(0, 0.225, -0.29, 0.112, 0.112),
  ], { radial: 20, steps: 6, capStart: 1, capEnd: 0.9, color: silver, belly: black, tint: torso }), coat);

  head.position.set(0, 0.245, 0.2); head.rotation.x = 0.0;
  const neck: Tint = (t, n, out) => { blend(out, black, smooth(-n.y, -0.1, 0.5) * smooth(t, 0.1, 0.9) * 0.92); blend(out, ridge, smooth(n.y, 0.3, 0.9) * 0.4); };
  rig.add(head, loft([st(0, -0.02, -0.14, 0.098, 0.1), st(0, -0.006, -0.06, 0.082, 0.083), st(0, 0.0, 0.01, 0.07, 0.07)], { radial: 16, steps: 5, color: silver, belly: black, tint: neck }), coat);
  const skull = new THREE.Group(); skull.position.set(0, 0.0, 0.0); skull.rotation.x = 0.12; head.add(skull); skull.name = 'skull';
  const face: Tint = (t, n, out) => {
    out.copy(white);
    // Two bold black bars from the muzzle sides, through the eyes, up over the ears; white crown stripe and cheeks.
    const bar = smooth(Math.abs(n.x), 0.16 + 0.1 * t, 0.34 + 0.1 * t) * smooth(n.y, -0.1, 0.12) * smooth(t, 0.0, 0.1) * (1 - smooth(t, 0.8, 0.96));
    blend(out, black, Math.min(1, bar * 1.4));
    blend(out, black, smooth(-n.y, 0.6, 0.95) * 0.9 * smooth(t, 0.0, 0.2));
  };
  rig.add(skull, loft([st(0, 0, -0.1, 0.075, 0.07), st(0, 0.0, -0.02, 0.077, 0.068), st(0, -0.006, 0.06, 0.06, 0.054), st(0, -0.013, 0.115, 0.042, 0.038), st(0, -0.017, 0.155, 0.03, 0.028)], { radial: 18, steps: 7, capStart: 0.9, capEnd: 0.6, color: white, belly: white, tint: face }), coat);
  const nose = rig.ellipsoid(skull, [0, -0.016, 0.158], [0.0215, 0.0145, 0.012], solid('#1d1d1b', 0.5)); nose.name = 'nose';
  const jaw = jawPivot(rig, skull, 0, -0.022, -0.005, [st(0, -0.006, 0.03, 0.038, 0.017), st(0, -0.008, 0.085, 0.03, 0.015), st(0, -0.01, 0.135, 0.019, 0.011)], coat, '#1c1c1e', 0.5);
  jaw.name = 'jaw';
  mouth(rig, skull, { x: 0.018, upperZ: 0.115, upperY: -0.03, lowerZ: 0.1, lowerY: 0.004, fang: 0.02, roof: [-0.036, 0.075, 0.024, 0.05], tongue: [-0.002, 0.075, 0.017, 0.055] });
  const whiskerMat = solid('#cfcabc', 0.5);
  const earTint: Tint = (t, n, out) => { out.copy(black); blend(out, white, smooth(t, 0.55, 0.85)); };
  for (const side of [-1, 1]) {
    rig.eye(skull, side * 0.047, 0.03, 0.04, 0.0072);
    earLoft(rig, skull, [side * 0.056, 0.042, -0.055], side, [st(side * 0.056, 0.042, -0.055, 0.021, 0.013), st(side * 0.063, 0.054, -0.058, 0.02, 0.011), st(side * 0.069, 0.066, -0.06, 0.012, 0.008), st(side * 0.071, 0.071, -0.061, 0.003, 0.003)], { radial: 10, steps: 5, color: '#ffffff', tint: earTint }, coat);
    whisker(rig, skull, [side * 0.02, -0.015, 0.135], [side * 0.075, -0.035, 0.16], whiskerMat);
    whisker(rig, skull, [side * 0.02, -0.012, 0.13], [side * 0.07, -0.01, 0.15], whiskerMat);
    whisker(rig, skull, [side * 0.04, 0.03, 0.07], [side * 0.075, 0.055, 0.1], whiskerMat);
  }

  const tail = new THREE.Group(); tail.name = 'tail'; tail.position.set(0, 0.225, -0.28); shell.add(tail);
  const tailTint: Tint = (t, n, out) => { blend(out, color('#aeb0b2'), smooth(t, 0.2, 0.9) * 0.55); };
  rig.add(tail, loft([st(0, 0, 0, 0.05, 0.048), st(0, -0.012, -0.07, 0.058, 0.055), st(0, -0.035, -0.14, 0.046, 0.044), st(0, -0.06, -0.18, 0.012, 0.012)], { radial: 12, steps: 5, capEnd: 0.8, color: ridge, belly: flank, tint: tailTint }), coat);

  const claw = solid('#d6cdb8', 0.45), pad = solid('#121214', 0.8);
  const footFn = (pivot: THREE.Group, y: number, z: number, length: number, width: number, clawLength: number) => {
    rig.add(pivot, loft([st(0, y + 0.02, z - length * 0.3, width * 0.9, 0.024), st(0, y + 0.006, z + length * 0.12, width, 0.016), st(0, y - 0.004, z + length * 0.5, width * 0.85, 0.012)], { radial: 10, steps: 3, capStart: 0.7, capEnd: 0.6, color: '#141416' }), pad);
    for (let i = 0; i < 5; i++) {
      const dx = (i - 2) * (width * 1.6 / 5);
      rig.add(pivot, loft([st(dx, y - 0.003, z + length * 0.58, 0.0042, 0.005), st(dx * 1.08, y - 0.01, z + length * 0.58 + clawLength * 0.6, 0.0034, 0.0042), st(dx * 1.12, y - 0.014, z + length * 0.58 + clawLength, 0.0007)], { radial: 5, steps: 2, capEnd: 0.3 }), claw);
    }
  };
  const defs: Parameters<typeof legs>[1] = [];
  for (const side of [-1, 1]) {
    defs.push({ name: side < 0 ? 'legFL' : 'legFR', x: side * 0.09, y: 0.185, z: 0.11, phase: side < 0 ? 0 : Math.PI, foot: p => footFn(p, -0.165, 0.015, 0.11, 0.03, 0.04), chain: [[0, 0, 0, 0.062], [0, -0.06, 0.0, 0.05], [0, -0.12, 0.006, 0.037], [0, -0.158, 0.01, 0.03]] });
    defs.push({ name: side < 0 ? 'legBL' : 'legBR', x: side * 0.095, y: 0.185, z: -0.19, phase: side < 0 ? Math.PI : 0, foot: p => footFn(p, -0.165, 0.0, 0.1, 0.028, 0.022), chain: [[0, 0, 0, 0.075], [0, -0.06, 0.01, 0.055], [0, -0.12, 0.0, 0.038], [0, -0.158, -0.004, 0.03]] });
  }
  legs(f, defs, coat, { color: '#161618', belly: '#101012' });
  return { group: root, height: 0.38, length: 0.88 };
}

export const buildMammalModels: Record<'otter' | 'badger', LakesideModelBuilder> = { otter: buildOtter, badger: buildBadger };
