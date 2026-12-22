import * as THREE from 'three';
import { disposeSource } from './dispose';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildSkinned } from './highland-photo';
import type { PhotoSource, Spec } from './highland-photo';
import type { Quadruped } from './highland-models';

/**
 * Savanna quadrupeds. Each is a static, single-piece CC0 scan (see ASSET_CREDITS.md) skinned at load time by `buildSkinned`, so the
 * rig is the ordinary `Quadruped`: hips are the leg pivots (use `placeLeg`), `neck` bows to graze, `head`/`jaw`/`tail` sway.
 * Source space: +z forward, +y up, ground at y = 0 under the feet; every mesh is normalised to ~1.9 units on its largest axis, so
 * each kind carries its own metres-per-unit scale.
 */
export type SavannaQuad = 'giraffe' | 'giraffe-calf' | 'zebra' | 'zebra-foal' | 'wildebeest' | 'gazelle' | 'impala' | 'kudu' | 'topi' | 'waterbuck' | 'warthog' | 'warthog-piglet' | 'elephant' | 'elephant-calf' | 'rhino' | 'buffalo' | 'hippo' | 'hippo-calf' | 'lion' | 'lioness' | 'lion-cub' | 'hyena' | 'leopard' | 'cheetah' | 'jackal' | 'baboon' | 'vervet' | 'baboon-infant' | 'vervet-infant';

export type Mesh = 'giraffe' | 'baby-giraffe' | 'plains-zebra' | 'zebra-foal' | 'blue-wildebeest' | 'thomsons-gazelle' | 'impala-antelope' | 'greater-kudu' | 'topi-antelope' | 'waterbuck' | 'warthog' | 'african-elephant' | 'baby-elephant' | 'white-rhinoceros' | 'cape-buffalo' | 'hippopotamus' | 'african-lion' | 'african-lioness' | 'spotted-hyena' | 'leopard' | 'cheetah' | 'black-backed-jackal' | 'olive-baboon';

const common = { bend: { front: 1, hind: -1 } as const };
const cat = { bend: { front: -1, hind: -1 } as const };

interface MeshSpec extends Spec {
  /** Source height of the withers (shoulder), and of the top of the head, for sizing. */
  back: number; top: number;
  /** Length of the scan along z (tail included), source units. */
  span?: number;
}

export const savannaSpecs: Record<Mesh, MeshSpec> = {
  giraffe: {
    url: '/assets/savanna/giraffe.glb', scale: 1, span: 1.28, back: 1.08, top: 1.9, hipY: 0.85, kneeY: 0.42, front: [0.1, 0.04], hind: [0.1, -0.5],
    neckBase: [0, 1.1, 0.05], headJoint: [0, 1.72, 0.38], headTip: [0, 1.64, 0.58],
    tail: { base: [0, 1.0, -0.68], tip: [0, 0.38, -0.7] }, spine: { from: [0, 0.95, -0.5], to: [0, 1.05, 0] },
    sigma: { spine: 0.45, neck: 0.2, head: 0.14, upper: 0.15, lower: 0.07, tail: 0.06 }, ...common,
    headOnly: (_x, y, z) => y > 1.6 && z > 0.3,
    tailOnly: (x, y, z) => z < -0.6 && y < 0.98 && Math.abs(x) < 0.1,
  },
  'baby-giraffe': {
    url: '/assets/savanna/baby-giraffe.glb', scale: 1, span: 1.38, back: 1.05, top: 1.9, hipY: 0.85, kneeY: 0.42, front: [0.125, 0.05], hind: [0.125, -0.53],
    neckBase: [0, 1.05, 0.05], headJoint: [0, 1.74, 0.4], headTip: [0, 1.66, 0.6],
    tail: { base: [0, 0.95, -0.68], tip: [0, 0.6, -0.7] }, spine: { from: [0, 0.95, -0.5], to: [0, 1.0, 0] },
    sigma: { spine: 0.45, neck: 0.2, head: 0.14, upper: 0.15, lower: 0.07, tail: 0.06 }, ...common,
    headOnly: (_x, y, z) => y > 1.62 && z > 0.3,
    tailOnly: (x, y, z) => z < -0.62 && y < 0.95 && Math.abs(x) < 0.1,
  },
  'plains-zebra': {
    url: '/assets/savanna/plains-zebra.glb', scale: 1, back: 1.2, top: 1.75, hipY: 0.8, kneeY: 0.42, front: [0.14, 0.24], hind: [0.145, -0.59],
    neckBase: [0, 1.25, 0.35], headJoint: [0, 1.5, 0.7], headTip: [0, 1.25, 0.88],
    tail: { base: [0, 1.05, -0.87], tip: [0, 0.4, -0.97] }, spine: { from: [0, 1.0, -0.6], to: [0, 1.15, 0.3] },
    sigma: { spine: 0.5, neck: 0.2, head: 0.2, upper: 0.16, lower: 0.08, tail: 0.07 }, ...common,
    headOnly: (_x, y, z) => y > 1.3 && z > 0.65,
  },
  'zebra-foal': {
    url: '/assets/savanna/zebra-foal.glb', scale: 1, back: 1.2, top: 1.9, hipY: 0.8, kneeY: 0.42, front: [0.12, 0.27], hind: [0.135, -0.49],
    neckBase: [0, 1.25, 0.35], headJoint: [0, 1.55, 0.7], headTip: [0, 1.3, 0.88],
    tail: { base: [0, 1.15, -0.75], tip: [0, 0.8, -0.97] }, spine: { from: [0, 1.0, -0.6], to: [0, 1.15, 0.3] },
    sigma: { spine: 0.5, neck: 0.2, head: 0.2, upper: 0.14, lower: 0.07, tail: 0.07 }, ...common,
    headOnly: (_x, y, z) => y > 1.4 && z > 0.65,
  },
  'blue-wildebeest': {
    url: '/assets/savanna/blue-wildebeest.glb', scale: 1, back: 1.2, top: 1.6, hipY: 0.8, kneeY: 0.42, front: [0.135, 0.19], hind: [0.165, -0.6],
    neckBase: [0, 1.15, 0.45], headJoint: [0, 1.15, 0.75], headTip: [0, 1.0, 0.92],
    tail: { base: [0, 1.0, -0.93], tip: [0, 0.35, -0.97] }, spine: { from: [0, 1.0, -0.55], to: [0, 1.15, 0.35] },
    sigma: { spine: 0.5, neck: 0.2, head: 0.22, upper: 0.16, lower: 0.08, tail: 0.07 }, ...common,
    headOnly: (_x, y, z) => z > 0.78 || (y > 1.35 && z > 0.55),
    tailOnly: (x, y, z) => z < -0.72 && y < 0.98 && Math.abs(x) < 0.1,
  },
  'thomsons-gazelle': {
    url: '/assets/savanna/thomsons-gazelle.glb', scale: 1, span: 1.45, back: 1.0, top: 1.5, hipY: 0.78, kneeY: 0.42, front: [0.095, 0.2], hind: [0.135, -0.52],
    neckBase: [0, 1.0, 0.25], headJoint: [0, 1.4, 0.5], headTip: [0, 1.3, 0.7],
    tail: { base: [0, 1.0, -0.75], tip: [0, 0.9, -0.82] }, spine: { from: [0, 0.9, -0.5], to: [0, 1.0, 0.2] },
    sigma: { spine: 0.45, neck: 0.15, head: 0.15, upper: 0.12, lower: 0.06, tail: 0.05 }, ...common,
    headOnly: (_x, y, z) => y > 1.25 && z > 0.4,
  },
  'impala-antelope': {
    url: '/assets/savanna/impala-antelope.glb', scale: 1, span: 1.49, back: 1.0, top: 1.5, hipY: 0.78, kneeY: 0.42, front: [0.095, 0.14], hind: [0.125, -0.57],
    neckBase: [0, 1.0, 0.25], headJoint: [0, 1.4, 0.5], headTip: [0, 1.3, 0.7],
    tail: { base: [0, 0.95, -0.78], tip: [0, 0.88, -0.85] }, spine: { from: [0, 0.9, -0.5], to: [0, 1.0, 0.2] },
    sigma: { spine: 0.45, neck: 0.15, head: 0.15, upper: 0.12, lower: 0.06, tail: 0.05 }, ...common,
    headOnly: (_x, y, z) => y > 1.25 && z > 0.4,
  },
  'greater-kudu': {
    url: '/assets/savanna/greater-kudu.glb', scale: 1, span: 1.48, back: 1.05, top: 1.6, hipY: 0.8, kneeY: 0.42, front: [0.1, 0.12], hind: [0.115, -0.62],
    neckBase: [0, 1.05, 0.25], headJoint: [0, 1.4, 0.5], headTip: [0, 1.25, 0.82],
    tail: { base: [0, 0.95, -0.77], tip: [0, 0.8, -0.82] }, spine: { from: [0, 0.9, -0.5], to: [0, 1.0, 0.2] },
    sigma: { spine: 0.45, neck: 0.17, head: 0.16, upper: 0.13, lower: 0.07, tail: 0.05 }, ...common,
    headOnly: (_x, y, z) => y > 1.25 && z > 0.4,
  },
  'topi-antelope': {
    url: '/assets/savanna/topi-antelope.glb', scale: 1, span: 1.46, back: 1.05, top: 1.5, hipY: 0.8, kneeY: 0.42, front: [0.095, 0.13], hind: [0.095, -0.49],
    neckBase: [0, 1.05, 0.25], headJoint: [0, 1.4, 0.55], headTip: [0, 1.3, 0.72],
    tail: { base: [0, 0.95, -0.75], tip: [0, 0.8, -0.8] }, spine: { from: [0, 0.9, -0.5], to: [0, 1.0, 0.2] },
    sigma: { spine: 0.45, neck: 0.16, head: 0.15, upper: 0.12, lower: 0.06, tail: 0.05 }, ...common,
    headOnly: (_x, y, z) => y > 1.25 && z > 0.45,
  },
  waterbuck: {
    url: '/assets/savanna/waterbuck.glb', scale: 1, span: 1.44, back: 1.05, top: 1.6, hipY: 0.8, kneeY: 0.42, front: [0.08, 0.125], hind: [0.125, -0.57],
    neckBase: [0, 1.05, 0.25], headJoint: [0, 1.4, 0.5], headTip: [0, 1.25, 0.82],
    tail: { base: [0, 0.95, -0.75], tip: [0, 0.8, -0.8] }, spine: { from: [0, 0.9, -0.5], to: [0, 1.0, 0.2] },
    sigma: { spine: 0.45, neck: 0.17, head: 0.16, upper: 0.13, lower: 0.07, tail: 0.05 }, ...common,
    headOnly: (_x, y, z) => y > 1.25 && z > 0.4,
  },
  warthog: {
    url: '/assets/savanna/warthog.glb', scale: 1, back: 1.3, top: 1.4, hipY: 0.7, kneeY: 0.33, front: [0.16, 0.16], hind: [0.175, -0.7],
    neckBase: [0, 1.15, 0.25], headJoint: [0, 1.1, 0.7], headTip: [0, 0.85, 0.92],
    tail: { base: [0, 1.08, -0.88], tip: [0, 1.45, -0.95] }, spine: { from: [0, 0.95, -0.7], to: [0, 1.05, 0.2] },
    sigma: { spine: 0.5, neck: 0.2, head: 0.25, upper: 0.15, lower: 0.07, tail: 0.05 }, ...common,
    headOnly: (_x, y, z) => z > 0.62,
  },
  'african-elephant': {
    url: '/assets/savanna/african-elephant.glb', scale: 1, back: 1.55, top: 1.8, hipY: 0.85, kneeY: 0.42, front: [0.22, 0.11], hind: [0.19, -0.65],
    neckBase: [0, 1.3, 0.45], headJoint: [0, 1.25, 0.7], headTip: [0, 0.7, 0.95],
    tail: { base: [0, 1.0, -0.88], tip: [0, 0.2, -0.92] }, spine: { from: [0, 1.2, -0.6], to: [0, 1.4, 0.3] },
    sigma: { spine: 0.55, neck: 0.25, head: 0.3, upper: 0.25, lower: 0.12, tail: 0.05 }, ...common,
    headOnly: (_x, y, z) => z > 0.55,
  },
  'baby-elephant': {
    url: '/assets/savanna/baby-elephant.glb', scale: 1, back: 1.25, top: 1.65, hipY: 0.75, kneeY: 0.38, front: [0.21, 0.08], hind: [0.19, -0.68],
    neckBase: [0, 1.15, 0.45], headJoint: [0, 1.15, 0.7], headTip: [0, 0.9, 0.95],
    tail: { base: [0, 1.0, -0.85], tip: [0, 0.3, -0.9] }, spine: { from: [0, 1.0, -0.6], to: [0, 1.15, 0.3] },
    sigma: { spine: 0.55, neck: 0.22, head: 0.28, upper: 0.2, lower: 0.1, tail: 0.05 }, ...common,
    headOnly: (_x, y, z) => z > 0.55,
  },
  'white-rhinoceros': {
    url: '/assets/savanna/white-rhinoceros.glb', scale: 1, back: 1.3, top: 1.45, hipY: 0.75, kneeY: 0.38, front: [0.25, 0.095], hind: [0.19, -0.65],
    neckBase: [0, 1.1, 0.5], headJoint: [0, 0.95, 0.8], headTip: [0, 0.6, 0.95],
    tail: { base: [0, 1.0, -0.9], tip: [0, 0.5, -0.95] }, spine: { from: [0, 1.1, -0.6], to: [0, 1.2, 0.4] },
    sigma: { spine: 0.5, neck: 0.22, head: 0.25, upper: 0.2, lower: 0.1, tail: 0.05 }, ...common,
    headOnly: (_x, y, z) => z > 0.65,
  },
  'cape-buffalo': {
    url: '/assets/savanna/cape-buffalo.glb', scale: 1, back: 1.6, top: 1.7, hipY: 0.85, kneeY: 0.4, front: [0.155, 0.155], hind: [0.155, -0.72],
    neckBase: [0, 1.4, 0.6], headJoint: [0, 1.2, 0.8], headTip: [0, 1.0, 0.95],
    tail: { base: [0, 1.3, -0.95], tip: [0, 0.5, -0.93] }, spine: { from: [0, 1.3, -0.6], to: [0, 1.45, 0.4] },
    sigma: { spine: 0.55, neck: 0.25, head: 0.25, upper: 0.2, lower: 0.1, tail: 0.05 }, ...common,
    headOnly: (_x, y, z) => z > 0.7,
  },
  hippopotamus: {
    url: '/assets/savanna/hippopotamus.glb', scale: 1, back: 1.1, top: 1.2, hipY: 0.5, kneeY: 0.22, front: [0.23, 0.12], hind: [0.19, -0.66],
    neckBase: [0, 0.95, 0.4], headJoint: [0, 0.9, 0.7], headTip: [0, 0.7, 0.95],
    tail: { base: [0, 0.95, -0.9], tip: [0, 0.7, -0.95] }, spine: { from: [0, 0.9, -0.6], to: [0, 1.0, 0.3] },
    sigma: { spine: 0.55, neck: 0.22, head: 0.25, upper: 0.18, lower: 0.09, tail: 0.05 }, ...common,
    headOnly: (_x, y, z) => z > 0.62,
  },
  'african-lion': {
    url: '/assets/savanna/african-lion.glb', scale: 1, back: 1.08, top: 1.5, hipY: 0.62, kneeY: 0.3, front: [0.155, 0.45], hind: [0.155, -0.48],
    neckBase: [0, 1.15, 0.46], headJoint: [0, 1.1, 0.84], headTip: [0, 1.12, 0.94],
    tail: { base: [0, 1.0, -0.58], tip: [0, 0.28, -0.92] }, spine: { from: [0, 0.95, -0.5], to: [0, 1.0, 0.4] },
    sigma: { spine: 0.45, neck: 0.2, head: 0.2, upper: 0.15, lower: 0.1, tail: 0.06 }, ...cat,
    headOnly: (_x, y, z) => z > 0.72 && y > 0.8,
    tailOnly: (x, y, z) => z < -0.62 && y < 0.95 && Math.abs(x) < 0.09,
  },
  'african-lioness': {
    url: '/assets/savanna/african-lioness.glb', scale: 1, back: 1.05, top: 1.35, hipY: 0.6, kneeY: 0.3, front: [0.165, 0.46], hind: [0.17, -0.46],
    neckBase: [0, 1.07, 0.52], headJoint: [0, 1.2, 0.78], headTip: [0, 1.13, 0.92],
    tail: { base: [0, 0.84, -0.64], tip: [0, 0.38, -0.9] }, spine: { from: [0, 0.95, -0.5], to: [0, 1.0, 0.4] },
    sigma: { spine: 0.45, neck: 0.2, head: 0.2, upper: 0.15, lower: 0.1, tail: 0.06 }, ...cat,
    headOnly: (_x, y, z) => z > 0.7 && y > 0.9,
    tailOnly: (x, y, z) => z < -0.66 && y < 0.8 && Math.abs(x) < 0.09,
  },
  'spotted-hyena': {
    url: '/assets/savanna/spotted-hyena.glb', scale: 1, back: 1.5, top: 1.6, hipY: 0.85, kneeY: 0.4, front: [0.145, 0.25], hind: [0.15, -0.75],
    neckBase: [0, 1.4, 0.3], headJoint: [0, 1.5, 0.64], headTip: [0, 1.2, 0.93],
    tail: { base: [0, 0.85, -0.92], tip: [0, 0.4, -0.92] }, spine: { from: [0, 1.0, -0.7], to: [0, 1.3, 0.3] },
    sigma: { spine: 0.45, neck: 0.2, head: 0.2, upper: 0.15, lower: 0.08, tail: 0.05 }, ...common,
    headOnly: (_x, y, z) => z > 0.7,
    tailOnly: (x, y, z) => z < -0.86 && y < 0.85 && Math.abs(x) < 0.09,
  },
  leopard: {
    url: '/assets/savanna/leopard.glb', scale: 1, back: 1.1, top: 1.2, hipY: 0.6, kneeY: 0.3, front: [0.28, 0.4], hind: [0.235, -0.44],
    neckBase: [0, 1.0, 0.5], headJoint: [0, 0.85, 0.85], headTip: [0, 0.7, 0.95],
    tail: { base: [0, 1.0, -0.88], tip: [0, 0.72, -0.95] }, spine: { from: [0, 1.0, -0.6], to: [0, 1.0, 0.4] },
    tailOnly: (_x, y, z) => z < -0.84 && y > 0.55,
    sigma: { spine: 0.45, neck: 0.2, head: 0.2, upper: 0.15, lower: 0.1, tail: 0.06 }, ...cat,
    headOnly: (_x, y, z) => z > 0.78,
  },
  cheetah: {
    url: '/assets/savanna/cheetah.glb', scale: 1, back: 1.45, top: 1.8, hipY: 0.85, kneeY: 0.42, front: [0.15, 0.485], hind: [0.155, -0.37],
    neckBase: [0, 1.4, 0.55], headJoint: [0, 1.6, 0.8], headTip: [0, 1.5, 0.93],
    tail: { base: [0, 1.0, -0.55], tip: [0, 0.4, -0.95] }, spine: { from: [0, 1.1, -0.4], to: [0, 1.3, 0.4] },
    sigma: { spine: 0.45, neck: 0.15, head: 0.15, upper: 0.09, lower: 0.05, tail: 0.06 }, ...cat,
    headOnly: (_x, y, z) => y > 1.45 && z > 0.65,
    tailOnly: (_x, y, z) => z < -0.64 && y < 1.0,
  },
  'black-backed-jackal': {
    url: '/assets/savanna/black-backed-jackal.glb', scale: 1, back: 1.0, top: 1.7, hipY: 0.6, kneeY: 0.3, front: [0.12, 0.42], hind: [0.135, -0.27],
    neckBase: [0, 1.0, 0.45], headJoint: [0, 1.0, 0.75], headTip: [0, 0.95, 0.95],
    tail: { base: [0, 0.8, -0.6], tip: [0, 0.5, -0.95] }, spine: { from: [0, 0.8, -0.5], to: [0, 0.95, 0.4] },
    sigma: { spine: 0.45, neck: 0.15, head: 0.15, upper: 0.12, lower: 0.07, tail: 0.1 }, ...common,
    headOnly: (_x, y, z) => z > 0.65,
    tailOnly: (_x, y, z) => z < -0.64 && y < 0.8,
  },
  'olive-baboon': {
    url: '/assets/savanna/olive-baboon.glb', scale: 1, back: 1.3, top: 1.5, hipY: 0.7, kneeY: 0.35, front: [0.2, 0.56], hind: [0.175, -0.37],
    neckBase: [0, 1.3, 0.5], headJoint: [0, 1.3, 0.75], headTip: [0, 1.15, 0.95],
    tail: { base: [0, 1.0, -0.8], tip: [0, 0.8, -0.95] }, spine: { from: [0, 1.0, -0.6], to: [0, 1.2, 0.4] },
    sigma: { spine: 0.5, neck: 0.2, head: 0.2, upper: 0.14, lower: 0.09, tail: 0.07 }, ...common,
    headOnly: (_x, y, z) => z > 0.7,
  },
};

interface Kind { mesh: Mesh; /** Real standing height in metres: shoulder, or head top for the giraffes. */ metres: number; by: 'back' | 'top'; tint?: string }
const kinds: Record<SavannaQuad, Kind> = {
  giraffe: { mesh: 'giraffe', metres: 4.7, by: 'top' }, 'giraffe-calf': { mesh: 'baby-giraffe', metres: 1.9, by: 'top' },
  zebra: { mesh: 'plains-zebra', metres: 1.3, by: 'back' }, 'zebra-foal': { mesh: 'zebra-foal', metres: 0.85, by: 'back' },
  wildebeest: { mesh: 'blue-wildebeest', metres: 1.35, by: 'back' }, gazelle: { mesh: 'thomsons-gazelle', metres: 0.8, by: 'back' },
  impala: { mesh: 'impala-antelope', metres: 0.9, by: 'back' }, kudu: { mesh: 'greater-kudu', metres: 1.5, by: 'back' },
  topi: { mesh: 'topi-antelope', metres: 1.2, by: 'back' }, waterbuck: { mesh: 'waterbuck', metres: 1.3, by: 'back' },
  warthog: { mesh: 'warthog', metres: 0.75, by: 'back' }, 'warthog-piglet': { mesh: 'warthog', metres: 0.4, by: 'back' },
  elephant: { mesh: 'african-elephant', metres: 3.1, by: 'back' }, 'elephant-calf': { mesh: 'baby-elephant', metres: 1.1, by: 'back' },
  rhino: { mesh: 'white-rhinoceros', metres: 1.7, by: 'back' }, buffalo: { mesh: 'cape-buffalo', metres: 1.5, by: 'back' },
  hippo: { mesh: 'hippopotamus', metres: 1.45, by: 'back' }, 'hippo-calf': { mesh: 'hippopotamus', metres: 0.72, by: 'back', tint: '#e8dde2' },
  lion: { mesh: 'african-lion', metres: 1.15, by: 'back' }, lioness: { mesh: 'african-lioness', metres: 1.0, by: 'back' },
  // The scanned cub and vervet are sitting, so they cannot walk: the cub is a small lioness, the vervet a small olive baboon.
  'lion-cub': { mesh: 'african-lioness', metres: 0.45, by: 'back', tint: '#f0d6a8' },
  hyena: { mesh: 'spotted-hyena', metres: 0.8, by: 'back' }, leopard: { mesh: 'leopard', metres: 0.7, by: 'back' },
  cheetah: { mesh: 'cheetah', metres: 0.85, by: 'back' }, jackal: { mesh: 'black-backed-jackal', metres: 0.45, by: 'back' },
  baboon: { mesh: 'olive-baboon', metres: 0.6, by: 'back' }, vervet: { mesh: 'olive-baboon', metres: 0.4, by: 'back', tint: '#d2dcd2' },
  'baboon-infant': { mesh: 'olive-baboon', metres: 0.28, by: 'back', tint: '#e6d8c0' }, 'vervet-infant': { mesh: 'olive-baboon', metres: 0.19, by: 'back', tint: '#e2eadc' },
};
export const savannaQuadKinds = Object.keys(kinds) as readonly SavannaQuad[];

/** The scans are normalised by shoulder height, so heavy, long-backed animals come out short-bodied; this lengthens the body (forward axis only) to the real proportions. */
const bodyStretch: Partial<Record<SavannaQuad, number>> = {
  elephant: 1.3, 'elephant-calf': 1.15, rhino: 1.35, buffalo: 1.3, hippo: 1.28, 'hippo-calf': 1.2,
  zebra: 1.1, lion: 1.12, lioness: 1.1, 'lion-cub': 1.08, cheetah: 1.2, leopard: 1.08,
};
const scaleOf = (kind: SavannaQuad): number => { const k = kinds[kind], spec = savannaSpecs[k.mesh]; return k.metres / spec[k.by]; };

/** Standing size in metres: shoulder height, body length and head-top height. */
export const savannaQuadInfo = Object.fromEntries(savannaQuadKinds.map(kind => {
  const k = kinds[kind], spec = savannaSpecs[k.mesh], scale = scaleOf(kind);
  return [kind, { shoulder: spec.back * scale, length: (spec.span ?? 1.9) * scale * (bodyStretch[kind] ?? 1), headHeight: spec.top * scale }];
})) as Record<SavannaQuad, { shoulder: number; length: number; headHeight: number }>;

const sources: Partial<Record<Mesh, PhotoSource>> = {};
export async function loadSavannaQuadModels(loader: GLTFLoader): Promise<void> {
  const used = new Set(savannaQuadKinds.map(kind => kinds[kind].mesh));
  await Promise.all([...used].map(async name => {
    if (sources[name]) return;
    const gltf = await loader.loadAsync(savannaSpecs[name].url);
    let mesh: THREE.Mesh | undefined;
    gltf.scene.traverse(object => { if ((object as THREE.Mesh).isMesh && !mesh) mesh = object as THREE.Mesh; });
    if (!mesh) return;
    mesh.updateWorldMatrix(true, false);
    const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
    const material = (mesh.material as THREE.MeshStandardMaterial).clone();
    material.roughness = Math.max(0.85, material.roughness); material.metalness = 0;
    sources[name] = { geometry, material };
  }));
}
/** Drops every loaded scan; `loadSavannaQuadModels` brings them back. */
export function unloadSavannaQuadModels(): void {
  for (const name of Object.keys(sources) as Mesh[]) { disposeSource(sources[name]); delete sources[name]; }
}
export const savannaQuadsReady = (): boolean => [...new Set(savannaQuadKinds.map(kind => kinds[kind].mesh))].every(name => !!sources[name]);

export function createSavannaQuad(kind: SavannaQuad): Quadruped | undefined {
  const k = kinds[kind], source = sources[k.mesh];
  if (!source) return undefined;
  const material = source.material.clone();
  if (k.tint) material.color.multiply(new THREE.Color(k.tint));
  const rig = buildSkinned(savannaSpecs[k.mesh], { geometry: source.geometry, material }, scaleOf(kind), { cacheKey: kind });
  if (rig) { rig.root.name = kind; rig.root.scale.z = bodyStretch[kind] ?? 1; }
  return rig;
}
