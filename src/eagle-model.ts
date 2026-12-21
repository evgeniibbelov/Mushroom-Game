import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { blend, color, loft, smooth, st } from './animal-models';
import type { Tint, V3 } from './animal-models';

/**
 * Procedural golden eagle (Aquila chrysaetos), its eyrie with four downy eaglets and a common frog, all built in metres.
 * The eagle faces +z with +x on its left; every wing is authored for +x and mirrored with a negative x scale for the other side.
 */

let randomState = 17;
const random = () => { randomState = (randomState * 1664525 + 1013904223) >>> 0; return randomState / 4294967296; };
const hasCanvas = () => typeof document !== 'undefined';

// --- Materials --------------------------------------------------------------------------------------------------------------

let featherMap: THREE.CanvasTexture | undefined;
let featherMaterial: THREE.MeshStandardMaterial | undefined;
/** One shared feather material: vertex colours carry the plumage, the texture adds barbs and a pale shaft. */
export function eagleFeathers(): THREE.MeshStandardMaterial {
  if (featherMaterial) return featherMaterial;
  if (hasCanvas()) {
    const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 256;
    const context = canvas.getContext('2d')!; context.fillStyle = '#f2eee6'; context.fillRect(0, 0, 128, 256);
    randomState = 31;
    for (let index = 0; index < 900; index++) {
      const x = random() * 128, y = random() * 256, side = x < 64 ? -1 : 1;
      context.strokeStyle = random() > 0.5 ? `rgba(30,22,14,${0.05 + random() * 0.16})` : `rgba(255,250,240,${0.05 + random() * 0.18})`;
      context.lineWidth = 0.6 + random() * 1.2; context.beginPath(); context.moveTo(x, y); context.lineTo(x + side * (3 + random() * 7), y + 8 + random() * 14); context.stroke();
    }
    context.fillStyle = 'rgba(255,248,230,0.55)'; context.fillRect(62, 0, 4, 256);
    featherMap = new THREE.CanvasTexture(canvas); featherMap.colorSpace = THREE.SRGBColorSpace; featherMap.wrapS = featherMap.wrapT = THREE.RepeatWrapping;
  }
  // A faint warm glow lifts the shaded underside, which is what the walker mostly sees from below.
  featherMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, map: featherMap, roughness: 0.78, side: THREE.DoubleSide, emissive: '#3a2a1a', emissiveIntensity: 0.55 });
  return featherMaterial;
}

let downMaterial: THREE.MeshStandardMaterial | undefined;
function downy(): THREE.MeshStandardMaterial {
  if (downMaterial) return downMaterial;
  let map: THREE.CanvasTexture | undefined;
  if (hasCanvas()) {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 128;
    const context = canvas.getContext('2d')!; context.fillStyle = '#e4e0d6'; context.fillRect(0, 0, 128, 128);
    randomState = 77;
    for (let index = 0; index < 1800; index++) {
      const x = random() * 128, y = random() * 128;
      context.strokeStyle = random() > 0.5 ? `rgba(120,112,98,${random() * 0.3})` : `rgba(255,255,252,${random() * 0.5})`; context.lineWidth = 0.8 + random();
      context.beginPath(); context.moveTo(x, y); context.lineTo(x + (random() - 0.5) * 5, y + 3 + random() * 5); context.stroke();
    }
    map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping;
  }
  downMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, map, bumpMap: map, bumpScale: 1.2, roughness: 1 });
  return downMaterial;
}

const plain = new Map<string, THREE.MeshStandardMaterial>();
function matte(hex: string, roughness = 0.6, metalness = 0): THREE.MeshStandardMaterial {
  const key = `${hex}:${roughness}:${metalness}`;
  let material = plain.get(key);
  if (!material) { material = new THREE.MeshStandardMaterial({ color: hex, roughness, metalness }); plain.set(key, material); }
  return material;
}

function addMesh(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, shadow = true): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material); mesh.castShadow = shadow; mesh.receiveShadow = true; parent.add(mesh); return mesh;
}

// --- Feathers ---------------------------------------------------------------------------------------------------------------

type FeatherPaint = (t: number, u: number, out: THREE.Color) => void;
interface FeatherSpec { length: number; width: number; curl?: number; narrowing?: number; paint: FeatherPaint }
const ROWS = 8;

/** A single feather lying along -z from its quill at the origin; the vane is in the xz plane and bends up toward the tip. */
export function featherGeometry(spec: FeatherSpec): THREE.BufferGeometry {
  const positions: number[] = [], uvs: number[] = [], colors: number[] = [], indices: number[] = [], tint = new THREE.Color();
  for (let row = 0; row <= ROWS; row++) {
    const t = row / ROWS;
    const tip = t < 0.78 ? 1 : Math.cos((t - 0.78) / 0.22 * Math.PI / 2) ** 0.55;
    const half = spec.width / 2 * (0.5 + 0.5 * smooth(t, 0, 0.16)) * tip * (1 - (spec.narrowing ?? 0) * smooth(t, 0.35, 0.95));
    const lift = (spec.curl ?? 0.1) * t * t * spec.length;
    for (let column = 0; column < 3; column++) {
      const u = column / 2, x = (u - 0.5) * 2 * half;
      positions.push(x, lift + (column === 1 ? 0.0035 : 0), -t * spec.length);
      uvs.push(u, t * spec.length / 0.22);
      spec.paint(t, u, tint.setRGB(1, 1, 1)); colors.push(tint.r, tint.g, tint.b);
    }
    if (row < ROWS) for (let column = 0; column < 2; column++) {
      const a = row * 3 + column, b = a + 3;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  return geometry;
}

const C = {
  dark: color('#4a3420'), brown: color('#5e4429'), warm: color('#805930'), buff: color('#c2954f'), gold: color('#d8ab5c'),
  grey: color('#9a8b76'), pale: color('#c4b79d'), black: color('#241a11'), belly: color('#6b4f34'), cream: color('#dcd2bb'),
};
/** Flight feather: dark brown, paler and finely barred toward the base, with a dark trailing edge. */
const flightPaint = (base: THREE.Color, bars = true): FeatherPaint => (t, u, out) => {
  out.copy(C.dark).lerp(base, smooth(t, 0.62, 0.05) * 0.85);
  if (bars) blend(out, C.black, (Math.sin(t * 38) > 0.4 ? 0.25 : 0) * smooth(t, 0.1, 0.4));
  blend(out, C.black, smooth(t, 0.85, 1) * 0.5 + (Math.abs(u - 0.5) > 0.4 ? 0.12 : 0));
};

function featherMesh(parent: THREE.Object3D, spec: FeatherSpec): THREE.Group {
  const pivot = new THREE.Group(); pivot.rotation.order = 'YXZ'; parent.add(pivot);
  addMesh(pivot, featherGeometry(spec), eagleFeathers());
  return pivot;
}

/** A flat, slightly arched sheet of covert feathers between two spanwise edges, banded dark / golden / dark across the chord. */
function covertSheet(spanStart: number, spanEnd: number, leading: [number, number], trailing: [number, number], paintAcross: (v: number, along: number, out: THREE.Color) => void): THREE.BufferGeometry {
  const positions: number[] = [], colors: number[] = [], uvs: number[] = [], indices: number[] = [], tint = new THREE.Color(), nu = 10, nv = 6;
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const u = i / nu, v = j / nv, x = THREE.MathUtils.lerp(spanStart, spanEnd, u);
    const lead = THREE.MathUtils.lerp(leading[0], leading[1], u) + 0.022 * Math.sin(Math.PI * u) ** 0.8, trail = THREE.MathUtils.lerp(trailing[0], trailing[1], u);
    const z = THREE.MathUtils.lerp(lead, trail, v), thickness = Math.sin(v * Math.PI) * 0.022 * (1 - u * 0.5);
    positions.push(x, thickness - v * 0.012, z); uvs.push(u * 2, v * 2);
    paintAcross(v, u, tint.setRGB(1, 1, 1)); colors.push(tint.r, tint.g, tint.b);
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; indices.push(a, b, a + 1, a + 1, b, b + 1); }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  return geometry;
}

// --- Eagle ------------------------------------------------------------------------------------------------------------------

export interface EagleWing {
  /** Mirrored wrapper (scale.x = -1 for the left side). */
  root: THREE.Group;
  /** Shoulder joint: rotation.z flaps, rotation.y sweeps back. */
  shoulder: THREE.Group;
  /** Wrist joint: rotation.y folds the hand back, rotation.z lets it lag in the stroke. */
  hand: THREE.Group;
  primaries: { pivot: THREE.Group; index: number; base: number }[];
  secondaries: THREE.Group[];
}
export interface EagleRig {
  group: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  jaw: THREE.Group;
  wings: EagleWing[];
  tail: THREE.Group;
  tailFeathers: THREE.Group[];
  legs: { pivot: THREE.Group; toes: THREE.Group[]; side: number }[];
  /** Where a carried animal hangs, in body space: updated by `poseEagle` to sit between the feet. */
  carry: THREE.Group;
}
export interface EaglePose {
  /** Flap angle -1 (full downstroke) .. 1 (full upstroke). */
  flap: number;
  /** How hard the wing works: 0 holds it still, 1 is a full stroke (wrist lag, fold on the upstroke, feather bend). */
  effort: number;
  /** Wings held out (1) or drawn back against the body in a stoop (0). */
  spread: number;
  /** Primary-feather fingers spread apart: 0 closed, 1 normal soaring, 1.5 wide open. */
  splay: number;
  /** Tail fan 0..1 and its tilt (positive pitches the tail down, braking). */
  tailFan: number; tailPitch: number;
  /** Leg swing: negative reaches forward (strike, landing), positive trails behind (flight). */
  leg: number;
  /** Toes curl 0 (open, spread) .. 1 (clenched). */
  grip: number;
  /** Head pitch (positive looks down), yaw, and beak opening 0..1. */
  headPitch: number; headYaw: number; beak: number;
  time: number;
}
export const restPose = (): EaglePose => ({ flap: 0, effort: 0, spread: 1, splay: 1, tailFan: 0.3, tailPitch: 0, leg: 0.9, grip: 0.6, headPitch: 0.3, headYaw: 0, beak: 0, time: 0 });

export function createEagle(): EagleRig {
  const group = new THREE.Group(); group.name = 'Eagle';
  const body = new THREE.Group(); group.add(body);
  const plumage = eagleFeathers();
  const furTint: Tint = (t, n, out) => {
    out.copy(C.dark); blend(out, C.belly, smooth(-n.y, -0.1, 0.6) * 0.8); blend(out, C.warm, smooth(t, 0.55, 0.9) * smooth(n.y, 0.2, 0.9) * 0.35);
    blend(out, C.black, smooth(t, 0.9, 1) * 0.5);
  };
  addMesh(body, loft([
    st(0, 0.03, 0.22, 0.05, 0.052), st(0, 0.0, 0.14, 0.09, 0.088), st(0, -0.01, 0.02, 0.108, 0.1), st(0, -0.015, -0.1, 0.092, 0.084),
    st(0, -0.005, -0.22, 0.056, 0.05), st(0, 0.0, -0.31, 0.032, 0.028),
  ], { radial: 18, steps: 6, shear: true, capStart: 0.6, capEnd: 0.8, color: '#3a281a', belly: '#54402b', tint: furTint }), plumage);

  // Head: golden nape and hackles, dark crown, hooked yellow-cered beak, amber eyes under a heavy brow.
  const head = new THREE.Group(); head.position.set(0, 0.07, 0.235); body.add(head);
  const headTint: Tint = (t, n, out) => {
    out.copy(C.brown); blend(out, C.gold, smooth(-t, -0.7, -0.1) * smooth(n.y, -0.1, 0.6) * 0.95);
    blend(out, C.buff, smooth(t, 0.2, 0.0) * 0.6);
  };
  addMesh(head, loft([st(0, -0.01, -0.07, 0.044, 0.042), st(0, 0.0, -0.03, 0.05, 0.05), st(0, 0.008, 0.02, 0.046, 0.047), st(0, 0.004, 0.058, 0.03, 0.034)], { radial: 16, steps: 5, shear: true, capStart: 0.7, capEnd: 0.8, color: '#4a3322', belly: '#6a4a2b', tint: headTint }), plumage);
  for (const side of [-1, 1]) {
    const hackle = addMesh(head, new THREE.SphereGeometry(1, 10, 8), matte('#b88c4a', 0.9));
    hackle.position.set(side * 0.03, 0.0, -0.065); hackle.scale.set(0.022, 0.036, 0.05);
    const brow = addMesh(head, new THREE.SphereGeometry(1, 10, 8), matte('#33241a', 0.8));
    brow.position.set(side * 0.034, 0.031, 0.034); brow.scale.set(0.017, 0.011, 0.034); brow.rotation.set(0, -side * 0.3, 0);
    const eye = addMesh(head, new THREE.SphereGeometry(1, 14, 12), matte('#a96b1b', 0.22), false);
    eye.position.set(side * 0.037, 0.016, 0.034); eye.scale.set(0.0085, 0.0095, 0.0095);
    const pupil = addMesh(head, new THREE.SphereGeometry(1, 10, 8), matte('#050403', 0.1), false);
    pupil.position.set(side * 0.0435, 0.016, 0.0365); pupil.scale.set(0.0044, 0.0058, 0.0058);
  }
  const hornBlack = matte('#3e3b38', 0.35), horn = matte('#6d6a63', 0.35), cere = matte('#d4ac2c', 0.45);
  addMesh(head, loft([st(0, -0.004, 0.052, 0.022, 0.026), st(0, -0.008, 0.078, 0.019, 0.027), st(0, -0.022, 0.103, 0.0125, 0.021), st(0, -0.048, 0.116, 0.0055, 0.011), st(0, -0.066, 0.113, 0.0012, 0.003)], { radial: 12, steps: 6, capStart: 0.3, capEnd: 0.4 }), horn);
  addMesh(head, loft([st(0, 0.0, 0.054, 0.0235, 0.0275), st(0, -0.004, 0.076, 0.0205, 0.0285)], { radial: 12, steps: 2 }), cere);
  for (const side of [-1, 1]) { const nostril = addMesh(head, new THREE.SphereGeometry(1, 8, 6), hornBlack, false); nostril.position.set(side * 0.011, 0.003, 0.0745); nostril.scale.set(0.0036, 0.005, 0.0045); }
  const jaw = new THREE.Group(); jaw.position.set(0, -0.016, 0.03); head.add(jaw);
  addMesh(jaw, loft([st(0, 0, 0, 0.018, 0.009), st(0, -0.003, 0.03, 0.0155, 0.01), st(0, -0.01, 0.062, 0.006, 0.006), st(0, -0.016, 0.07, 0.0013, 0.002)], { radial: 10, steps: 4, capEnd: 0.4 }), horn);
  const mouth = addMesh(jaw, new THREE.SphereGeometry(1, 10, 8), matte('#9a3b3a', 0.5), false); mouth.position.set(0, 0.006, 0.026); mouth.scale.set(0.012, 0.004, 0.024);
  head.userData.mouth = mouth;
  // Neck: a thick feathered column from the shoulders to the head, with golden hackles.
  addMesh(body, loft([st(0, 0.03, 0.17, 0.06, 0.06), st(0, 0.055, 0.215, 0.05, 0.052), st(0, 0.07, 0.24, 0.042, 0.045)], { radial: 14, steps: 3, color: '#4a3322', belly: '#54402b', tint: (t, n, out) => { blend(out, C.gold, smooth(n.y, 0.1, 0.9) * smooth(t, 0.2, 0.8) * 0.8); } }), plumage);

  // Tail: twelve broad feathers, grey-brown with a dark terminal band.
  const tail = new THREE.Group(); tail.position.set(0, 0.0, -0.26); body.add(tail);
  const tailFeathers: THREE.Group[] = [];
  const tailPaint: FeatherPaint = (t, u, out) => {
    out.copy(C.grey).lerp(C.dark, smooth(t, 0.55, 0.7)); if (t > 0.1 && t < 0.5) blend(out, C.brown, (Math.sin(t * 24) > 0.5 ? 0.3 : 0));
    blend(out, C.pale, smooth(t, 0.95, 1.0) * 0.4); blend(out, C.black, (Math.abs(u - 0.5) > 0.42 ? 0.15 : 0));
  };
  for (let index = 0; index < 12; index++) {
    const centre = Math.abs(index - 5.5) / 5.5, pivot = featherMesh(tail, { length: 0.4 - centre * 0.045, width: 0.085, curl: -0.02, paint: tailPaint });
    pivot.rotation.set(0.03 + index * 0.0005, 0, 0); tailFeathers.push(pivot);
  }

  // Wings.
  const wings: EagleWing[] = [];
  const coverPaint = (v: number, u: number, out: THREE.Color) => {
    out.copy(C.brown); blend(out, C.buff, smooth(v, 0.2, 0.4) * smooth(v, 0.85, 0.6) * (0.65 + 0.35 * (1 - u))); blend(out, C.gold, smooth(v, 0.3, 0.5) * smooth(v, 0.7, 0.55) * 0.35 * (1 - u)); blend(out, C.dark, smooth(v, 0.8, 0.96) * 0.7);
  };
  for (const side of [1, -1]) {
    const root = new THREE.Group(); root.scale.x = side; root.position.set(0.07, 0.065, 0.1); body.add(root);
    const shoulder = new THREE.Group(); shoulder.rotation.order = 'ZYX'; root.add(shoulder);
    addMesh(shoulder, covertSheet(0, 0.5, [0.075, 0.05], [-0.15, -0.115], coverPaint), plumage);
    const secondaries: THREE.Group[] = [];
    for (let index = 0; index < 11; index++) {
      const at = index / 10, pivot = featherMesh(shoulder, { length: 0.32 - 0.04 * Math.sin(at * Math.PI) * 0.0 - at * 0.035, width: 0.078, curl: 0.05, paint: flightPaint(C.grey) });
      pivot.position.set(0.03 + at * 0.47, 0, -0.145 + at * 0.025); pivot.rotation.set(0, -(0.06 - at * 0.1), 0); secondaries.push(pivot);
    }
    const hand = new THREE.Group(); hand.position.set(0.5, 0, 0.04); hand.rotation.order = 'ZYX'; shoulder.add(hand);
    addMesh(hand, covertSheet(0, 0.34, [0.012, 0.0], [-0.1, -0.06], (v, u, out) => { out.copy(C.brown); blend(out, C.buff, smooth(v, 0.25, 0.5) * smooth(v, 0.85, 0.65) * 0.5 * (1 - u)); blend(out, C.dark, smooth(v, 0.7, 1) * 0.8 + u * 0.4); }), plumage);
    const primaries: EagleWing['primaries'] = [];
    for (let index = 0; index < 8; index++) {
      const peak = 1 - Math.abs(index - 5.2) / 6, pivot = featherMesh(hand, { length: 0.3 + 0.17 * peak, width: 0.07, curl: 0.16, narrowing: index > 2 ? 0.28 : 0.1, paint: flightPaint(C.pale, index < 6) });
      pivot.position.set(0.012 + index * 0.034, 0, -0.07 + index * 0.0045); primaries.push({ pivot, index, base: 0 });
    }
    wings.push({ root, shoulder, hand, primaries, secondaries });
  }

  // Legs: feathered "trousers", yellow toes and black talons.
  const legs: EagleRig['legs'] = [];
  for (const side of [1, -1]) {
    const pivot = new THREE.Group(); pivot.position.set(side * 0.06, -0.075, -0.03); body.add(pivot);
    addMesh(pivot, loft([st(0, 0.0, 0, 0.052, 0.058), st(0, -0.06, 0.004, 0.044, 0.044), st(0, -0.12, 0.008, 0.026, 0.026), st(0, -0.175, 0.01, 0.013, 0.015)], { radial: 12, steps: 4, capStart: 0.8, color: '#5a3d24', belly: '#6a4a2b', tint: (t, n, out) => { blend(out, C.buff, smooth(t, 0.1, 0.5) * 0.3); } }), plumage);
    const toes: THREE.Group[] = [];
    const foot = new THREE.Group(); foot.position.set(0, -0.18, 0.012); pivot.add(foot);
    for (const [spread, length] of [[-0.3, 0.045], [0.0, 0.056], [0.3, 0.045], [Math.PI, 0.042]] as [number, number][]) {
      const toe = new THREE.Group(); toe.position.set(0, 0, 0); toe.rotation.set(0, spread, 0); toe.rotation.order = 'YXZ'; foot.add(toe);
      const hind = spread === Math.PI;
      addMesh(toe, loft([st(0, 0, 0, 0.011, 0.01), st(0, -0.004, length * 0.5, 0.0085, 0.008), st(0, -0.01, length, 0.0065, 0.0065)], { radial: 8, steps: 3, capStart: 0.5 }), matte('#d5ae34', 0.5));
      const talon = new THREE.Group(); talon.position.set(0, -0.01, length); toe.add(talon);
      addMesh(talon, loft([st(0, 0, 0, 0.0055), st(0, -0.01, hind ? 0.012 : 0.01, 0.0042), st(0, -0.026, hind ? 0.014 : 0.008, 0.0016), st(0, -0.038, hind ? 0.004 : -0.004, 0.0003)], { radial: 6, steps: 4, capEnd: 0.2 }), matte('#161210', 0.35));
      toes.push(toe);
    }
    legs.push({ pivot, toes, side });
  }
  const carry = new THREE.Group(); body.add(carry);
  const rig: EagleRig = { group, body, head, jaw, wings, tail, tailFeathers, legs, carry };
  group.traverse(object => { if (object instanceof THREE.Mesh) object.frustumCulled = false; });
  poseEagle(rig, restPose());
  return rig;
}

const flexTemp = new THREE.Vector3();
/** Poses every joint of the eagle from a handful of flight parameters. */
export function poseEagle(rig: EagleRig, pose: EaglePose): void {
  const { flap, effort, spread } = pose, tuck = 1 - spread;
  const down = Math.max(0, -flap), up = Math.max(0, flap);
  rig.wings.forEach((wing, side) => {
    // Shoulder: flap up/down, sweep back as the wings close, and a slight dihedral while soaring.
    const sway = Math.sin(pose.time * 0.7 + side * 0.8) * 0.025 * (1 - effort);
    wing.shoulder.rotation.set(0, 0.0, 0);
    wing.shoulder.rotation.z = 0.13 * spread + flap * 0.72 * effort + sway - tuck * 0.25;
    wing.shoulder.rotation.y = 0.12 + tuck * 1.15 + up * 0.16 * effort;
    wing.shoulder.rotation.x = -0.04 * spread + down * 0.1 * effort;
    // Wrist: lags behind the arm in the stroke and folds back on the upstroke; folds fully in a stoop.
    wing.hand.rotation.z = -flap * 0.42 * effort - 0.04 - tuck * 0.2;
    wing.hand.rotation.y = 0.08 + up * 0.5 * effort + tuck * 1.5;
    wing.hand.rotation.x = 0;
    for (const secondary of wing.secondaries) {
      secondary.rotation.x = 0.04 + flap * 0.1 * effort + tuck * 0.12;
    }
    for (const { pivot, index } of wing.primaries) {
      // Fingers: each primary points a little further outward than its neighbour; splay opens them like a hand.
      const outward = 0.12 + index * 0.17 * pose.splay + (pose.splay > 1 ? (pose.splay - 1) * index * 0.06 : 0);
      pivot.rotation.y = -Math.min(1.45, outward * (0.35 + 0.65 * spread) + tuck * (0.15 - index * 0.01));
      // Feather tips bow up in glide and flex with the air load in the stroke, outer ones most.
      const bow = 0.1 + index * 0.028;
      pivot.rotation.x = bow + (flap * -0.07 + down * 0.1 + up * 0.04) * effort * (0.4 + index * 0.18) + Math.sin(pose.time * 5 + index * 0.9 + side) * 0.012 * (1 + effort * 2);
    }
  });
  const fan = pose.tailFan;
  rig.tailFeathers.forEach((feather, index) => {
    const offset = (index - 5.5) / 5.5;
    feather.rotation.y = -offset * (0.07 + fan * 0.42);
    feather.rotation.x = 0.03 + pose.tailPitch * (0.5 + 0.5 * Math.abs(offset)) - fan * 0.02;
    feather.rotation.z = offset * fan * 0.08;
  });
  rig.tail.rotation.x = pose.tailPitch * 0.35;
  for (const { pivot, toes, side } of rig.legs) {
    pivot.rotation.set(pose.leg, 0, side * (0.04 + (1 - pose.grip) * 0.06)); pivot.rotation.order = 'XYZ';
    toes.forEach((toe, index) => {
      const hind = index === 3;
      toe.rotation.x = -0.18 * (1 - pose.grip) + pose.grip * (hind ? 1.0 : 1.15);
      if (!hind) toe.rotation.y = (index - 1) * (0.3 + (1 - pose.grip) * 0.28);
    });
  }
  rig.head.rotation.set(pose.headPitch, pose.headYaw, 0);
  rig.jaw.rotation.x = pose.beak * 0.55;
  const mouth = rig.head.userData.mouth as THREE.Object3D | undefined; if (mouth) mouth.visible = pose.beak > 0.12;
  // Carried prey hangs between the two feet.
  const foot = flexTemp.set(0, -0.2, 0.012).applyAxisAngle(new THREE.Vector3(1, 0, 0), pose.leg);
  rig.carry.position.set(0, -0.075 + foot.y - 0.01, -0.03 + foot.z);
}

// --- Nest -------------------------------------------------------------------------------------------------------------------

export interface Eaglet {
  group: THREE.Group;
  head: THREE.Group;
  jaw: THREE.Group;
  wings: THREE.Group[];
  /** Where in the nest it sits (local x, z) and how tall it is. */
  home: THREE.Vector3;
  size: number;
  seed: number;
}
export interface Nest {
  group: THREE.Group;
  eaglets: Eaglet[];
  /** Where the adult stands to feed, in nest space. */
  perch: THREE.Vector3;
  radius: number;
}

/** A gnawed-looking stick along x, unit length and unit diameter: tapering, with a slight kink, in a few variants. */
function stickGeometry(bend = 0, taper = 0.55): THREE.BufferGeometry {
  const geometry = new THREE.CylinderGeometry(0.5 * taper, 0.5, 1, 6, 6);
  geometry.rotateZ(Math.PI / 2);
  const position = geometry.getAttribute('position');
  for (let index = 0; index < position.count; index++) {
    const x = position.getX(index), curve = (0.25 - x * x) * bend;
    position.setY(index, position.getY(index) + curve); position.setZ(index, position.getZ(index) + Math.sin(x * 6 + bend * 9) * 0.04 * Math.abs(bend) * 3);
  }
  geometry.computeVertexNormals();
  return geometry;
}

let barkMap: THREE.CanvasTexture | undefined, matMap: THREE.CanvasTexture | undefined;
/** Grey-brown weathered bark with long dark cracks, for the sticks. */
function barkTexture(): THREE.CanvasTexture | undefined {
  if (barkMap || !hasCanvas()) return barkMap;
  const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 64;
  const context = canvas.getContext('2d')!; context.fillStyle = '#9a8a74'; context.fillRect(0, 0, 128, 64);
  for (let index = 0; index < 140; index++) {
    context.strokeStyle = random() < 0.55 ? `rgba(40,30,22,${0.15 + random() * 0.3})` : `rgba(225,210,180,${0.1 + random() * 0.2})`; context.lineWidth = 0.6 + random() * 1.6;
    const x = random() * 128, y = random() * 64; context.beginPath(); context.moveTo(x, y); context.lineTo(x + 10 + random() * 36, y + (random() - 0.5) * 3); context.stroke();
  }
  barkMap = new THREE.CanvasTexture(canvas); barkMap.colorSpace = THREE.SRGBColorSpace; barkMap.wrapS = barkMap.wrapT = THREE.RepeatWrapping; barkMap.repeat.set(2, 1);
  return barkMap;
}
/** A tangle of fine twigs, bark and dead grass: the compacted body of the nest that the big sticks sit on. */
function matTexture(): THREE.CanvasTexture | undefined {
  if (matMap || !hasCanvas()) return matMap;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256;
  const context = canvas.getContext('2d')!; context.fillStyle = '#3d3226'; context.fillRect(0, 0, 256, 256);
  for (let index = 0; index < 1600; index++) {
    context.strokeStyle = ['#5a4a38', '#2c231a', '#7a6850', '#4a3d2e', '#8c7b60'][Math.floor(random() * 5)]; context.globalAlpha = 0.45 + random() * 0.5; context.lineWidth = 0.7 + random() * 1.8;
    const x = random() * 256, y = random() * 256, angle = random() * Math.PI, length = 8 + random() * 34;
    context.beginPath(); context.moveTo(x, y); context.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length); context.stroke();
  }
  matMap = new THREE.CanvasTexture(canvas); matMap.colorSpace = THREE.SRGBColorSpace; matMap.wrapS = matMap.wrapT = THREE.RepeatWrapping; matMap.repeat.set(4, 2);
  return matMap;
}

/** Soft down: short tapering wisps standing off a lofted surface along its normals, merged into one mesh so a downy chick has a fuzzy outline. */
function fuzz(parent: THREE.Object3D, surface: THREE.BufferGeometry, count: number, length: number, hex: string, transform?: THREE.Matrix4): void {
  const position = surface.getAttribute('position'), normal = surface.getAttribute('normal'), parts: THREE.BufferGeometry[] = [];
  const up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), out = new THREE.Vector3(), quaternion = new THREE.Quaternion(), matrix = new THREE.Matrix4(), unit = new THREE.Vector3(1, 1, 1);
  for (let index = 0; index < count; index++) {
    const vertex = Math.floor(random() * position.count);
    at.fromBufferAttribute(position, vertex); out.fromBufferAttribute(normal, vertex);
    out.x += (random() - 0.5) * 0.9; out.y += (random() - 0.5) * 0.9 + 0.15; out.z += (random() - 0.5) * 0.9; out.normalize();
    const size = length * (0.6 + random() * 0.8), cone = new THREE.ConeGeometry(size * 0.3, size, 4, 1, true);
    cone.translate(0, size / 2 - size * 0.15, 0);
    quaternion.setFromUnitVectors(up, out); matrix.compose(at, quaternion, unit); cone.applyMatrix4(matrix);
    parts.push(cone);
  }
  const merged = mergeGeometries(parts); parts.forEach(part => part.dispose());
  if (!merged) return;
  if (transform) merged.applyMatrix4(transform);
  const mesh = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ color: hex, roughness: 1, side: THREE.DoubleSide })); mesh.castShadow = false; mesh.receiveShadow = true; parent.add(mesh);
}

/** Eaglet about five weeks old: thick creamy-white down going grey, big hooked beak and yellow feet, dark brown flight feathers pushing out of their sheaths. */
export function createEaglet(size: number, seed: number): Eaglet {
  const group = new THREE.Group(); group.name = 'Eaglet';
  randomState = 91 + seed * 17;
  const down = downy();
  const body = new THREE.Group(); group.add(body);
  const bodyTint: Tint = (t, n, out) => { out.set('#e9e4d6'); blend(out, color('#bdb29c'), smooth(n.y, 0.1, 0.9) * 0.55); blend(out, color('#6a5440'), smooth(t, 0.1, 0.0) * 0.5); blend(out, color('#f3efe4'), smooth(-n.y, 0.1, 0.8) * 0.5); };
  // Plump, hunched body: broad back, round belly.
  const trunk = loft([st(0, 0.1, -0.13, 0.05, 0.055), st(0, 0.125, -0.05, 0.11, 0.115), st(0, 0.14, 0.04, 0.115, 0.125), st(0, 0.165, 0.1, 0.085, 0.098), st(0, 0.19, 0.125, 0.06, 0.07)], { radial: 18, steps: 6, capStart: 0.8, capEnd: 0.6, color: '#e2ddcf', belly: '#f0ece1', tint: bodyTint });
  addMesh(body, trunk, down);
  fuzz(body, trunk, 1500, 0.017, '#f2eee3');
  fuzz(body, trunk, 500, 0.014, '#c4baa5');
  const head = new THREE.Group(); head.position.set(0, 0.22, 0.12); body.add(head);
  const skull = loft([st(0, -0.02, -0.045, 0.05, 0.05), st(0, 0.0, 0.0, 0.062, 0.058), st(0, 0.002, 0.045, 0.048, 0.046), st(0, -0.004, 0.065, 0.032, 0.034)], { radial: 16, steps: 5, capStart: 0.8, capEnd: 0.4, color: '#e6e1d4', belly: '#f1ede2', tint: (t, n, out) => { blend(out, color('#8a7a68'), smooth(t, 0.6, 0.95) * smooth(-n.y, 0.0, 0.5) * 0.4); } });
  addMesh(head, skull, down);
  fuzz(head, skull, 450, 0.012, '#f5f1e8');
  const eyeMat = matte('#2a1a0e', 0.1), pupil = matte('#050302', 0.05);
  for (const side of [-1, 1]) {
    // A dark smudge round the eye, a heavy brow, a dark iris with a bright glint: the severe look of a young raptor.
    const patch = addMesh(head, new THREE.SphereGeometry(1, 10, 8), matte('#4d3d2e', 1), false); patch.position.set(side * 0.047, 0.008, 0.033); patch.scale.set(0.012, 0.02, 0.024);
    const eye = addMesh(head, new THREE.SphereGeometry(1, 14, 12), eyeMat, false); eye.position.set(side * 0.053, 0.009, 0.036); eye.scale.setScalar(0.0115);
    const dot = addMesh(head, new THREE.SphereGeometry(1, 8, 6), pupil, false); dot.position.set(side * 0.0615, 0.009, 0.039); dot.scale.setScalar(0.0055);
    const glint = addMesh(head, new THREE.SphereGeometry(1, 6, 5), matte('#ffffff', 0.1), false); glint.position.set(side * 0.062, 0.0135, 0.0425); glint.scale.setScalar(0.0018);
    const brow = addMesh(head, new THREE.SphereGeometry(1, 10, 6), matte('#e7e1d2', 1), false); brow.position.set(side * 0.047, 0.026, 0.04); brow.scale.set(0.014, 0.007, 0.024); brow.rotation.z = -side * 0.4;
  }
  const horn = matte('#4b4640', 0.35), cere = matte('#e3c554', 0.45);
  // Strong hooked beak, dark at the tip, waxy yellow cere with nostrils at the base.
  addMesh(head, loft([st(0, -0.004, 0.05, 0.027, 0.03), st(0, -0.008, 0.078, 0.023, 0.03), st(0, -0.024, 0.104, 0.013, 0.022), st(0, -0.05, 0.114, 0.004, 0.009)], { radial: 12, steps: 6, capStart: 0.3, capEnd: 0.4 }), horn);
  addMesh(head, loft([st(0, 0.0, 0.049, 0.0285, 0.031), st(0, -0.002, 0.07, 0.0245, 0.03)], { radial: 12, steps: 2 }), cere);
  for (const side of [-1, 1]) { const nostril = addMesh(head, new THREE.SphereGeometry(1, 6, 5), matte('#2a2210', 0.6), false); nostril.position.set(side * 0.01, 0.014, 0.075); nostril.scale.set(0.0035, 0.004, 0.006); }
  const jaw = new THREE.Group(); jaw.position.set(0, -0.015, 0.03); head.add(jaw);
  addMesh(jaw, loft([st(0, 0, 0, 0.02, 0.009), st(0, -0.003, 0.03, 0.016, 0.01), st(0, -0.01, 0.06, 0.006, 0.006)], { radial: 10, steps: 4, capEnd: 0.4 }), matte('#6a645a', 0.4));
  const throat = addMesh(jaw, new THREE.SphereGeometry(1, 10, 8), matte('#c7544f', 0.5), false); throat.position.set(0, 0.006, 0.024); throat.scale.set(0.013, 0.004, 0.024);
  head.userData.mouth = throat;
  // Folded wings: a downy shoulder, rows of dark coverts and long quills that still carry white tips of down.
  const wings: THREE.Group[] = [];
  const quillPaint = (t: number, _u: number, out: THREE.Color) => { out.set('#3a2b1e').lerp(color('#7a5c3c'), smooth(t, 0.1, 0.4) * 0.5); blend(out, color('#e9e4d6'), smooth(t, 0.82, 1) * 0.9); };
  const covertPaint = (t: number, _u: number, out: THREE.Color) => { out.set('#4a3626').lerp(color('#9a7a52'), smooth(t, 0.5, 0.95) * 0.55); blend(out, color('#efe9db'), smooth(t, 0.85, 1) * 0.7); };
  for (const side of [1, -1]) {
    const wing = new THREE.Group(); wing.position.set(side * 0.1, 0.17, -0.005); group.add(wing); wings.push(wing);
    const sheet = addMesh(wing, covertSheet(0, 0.16, [0.05, 0.02], [-0.07, -0.05], (v, _u, out) => { out.set('#d4cdbd'); blend(out, color('#5b4634'), smooth(v, 0.3, 0.9) * 0.8); }), down);
    sheet.scale.x = side; sheet.rotation.z = side * -0.9;
    for (let index = 0; index < 9; index++) {
      const quill = featherMesh(wing, { length: 0.11 + index * 0.013, width: 0.034, curl: 0.04, paint: quillPaint });
      quill.position.set(side * (0.018 + index * 0.013), -0.015 - index * 0.012, -0.055); quill.rotation.set(0.12, side * (-0.08 - index * 0.012), 0);
    }
    for (let index = 0; index < 8; index++) {
      const covert = featherMesh(wing, { length: 0.055 + (index % 3) * 0.008, width: 0.03, curl: 0.06, paint: covertPaint });
      covert.position.set(side * (0.012 + index * 0.014), -0.003 - index * 0.01, -0.025 + (index % 2) * 0.012); covert.rotation.set(0.2, side * (-0.05 - index * 0.015), 0);
    }
    const shoulderFuzz = loft([st(0, 0, 0, 0.03, 0.03), st(side * 0.05, -0.03, -0.02, 0.035, 0.03)], { radial: 8, steps: 3, capStart: 0.7, capEnd: 0.7 });
    fuzz(wing, shoulderFuzz, 120, 0.014, '#efeadf');
  }
  // A stub of tail: dark quills with pale tips, pushing out behind.
  const tail = new THREE.Group(); tail.position.set(0, 0.12, -0.16); body.add(tail);
  for (let index = 0; index < 5; index++) {
    const offset = index - 2, quill = featherMesh(tail, { length: 0.085, width: 0.026, curl: 0.03, paint: quillPaint });
    quill.rotation.set(-0.05, offset * 0.09, 0); quill.position.x = offset * 0.012; quill.rotation.y += Math.PI;
  }
  // Big yellow feet with black talons, half buried in the down of the belly.
  for (const side of [-1, 1]) {
    const thigh = addMesh(group, new THREE.SphereGeometry(1, 12, 10), down === undefined ? matte('#eee', 1) : matte('#ebe6d9', 1), false); thigh.position.set(side * 0.062, 0.062, 0.015); thigh.scale.set(0.045, 0.065, 0.075);
    const foot = addMesh(group, loft([st(0, 0.022, -0.01, 0.014, 0.012), st(0, 0.016, 0.03, 0.02, 0.014), st(0, 0.01, 0.06, 0.021, 0.012)], { radial: 8, steps: 3, capStart: 0.5 }), matte('#dcbc4a', 0.5)); foot.position.x = side * 0.058;
    for (const toe of [-1, 0, 1]) {
      const digit = addMesh(group, loft([st(0, 0, 0, 0.0075, 0.007), st(0, -0.002, 0.022, 0.006, 0.0055), st(0, -0.004, 0.04, 0.0045, 0.004)], { radial: 6, steps: 3, capEnd: 0.4 }), matte('#dcbc4a', 0.5), false);
      digit.position.set(side * 0.058 + toe * 0.016, 0.015, 0.072); digit.rotation.y = toe * 0.22;
      const claw = addMesh(group, new THREE.ConeGeometry(0.0055, 0.03, 6), matte('#17130f', 0.3), false); claw.position.set(side * 0.058 + toe * 0.022, 0.011, 0.118); claw.rotation.set(Math.PI / 2 + 0.55, 0, 0); claw.rotation.z = -toe * 0.22;
    }
  }
  group.scale.setScalar(size);
  return { group, head, jaw, wings, home: new THREE.Vector3(), size, seed };
}

/** A big stick eyrie, to sit in the fork of limbs the tree itself provides, lined with fresh green sprigs, with four eaglets. Origin = centre of the bowl floor. */
export function createNest(): Nest {
  const group = new THREE.Group(); group.name = 'Eagle nest';
  randomState = 4242;
  const radius = 1.25;
  // The body of the nest: a thick bowl of packed fine twigs and bark with a lumpy rim, so no sky shows through from below and the sticks have something to lie on.
  const profile: THREE.Vector2[] = [[0, -0.62], [0.35, -0.6], [0.7, -0.5], [1.0, -0.3], [1.2, -0.05], [1.3, 0.2], [1.27, 0.34], [1.12, 0.36], [0.98, 0.22], [0.8, 0.02], [0.5, -0.04], [0, -0.05]].map(([x, y]) => new THREE.Vector2(x, y));
  const bowl = new THREE.LatheGeometry(profile, 40);
  const bowlPosition = bowl.getAttribute('position');
  for (let index = 0; index < bowlPosition.count; index++) {
    const x = bowlPosition.getX(index), y = bowlPosition.getY(index), z = bowlPosition.getZ(index), lump = 1 + 0.07 * Math.sin(x * 7.3 + z * 5.1) * Math.cos(z * 6.7 - y * 4);
    bowlPosition.setXYZ(index, x * lump, y + 0.04 * Math.sin(x * 9 + z * 8), z * lump);
  }
  bowl.computeVertexNormals();
  const body = addMesh(group, bowl, new THREE.MeshStandardMaterial({ map: matTexture(), color: '#b8a88e', roughness: 1, side: THREE.DoubleSide })); body.receiveShadow = true;
  // Hundreds of sticks laid in courses: a heavy mat underneath, tangential rims, long ends poking out.
  const shades = ['#5a4a38', '#6b5a46', '#7d6c56', '#4b3c2e', '#8a7a64', '#62523f', '#948470'].map(hex => new THREE.Color(hex));
  interface Stick { position: THREE.Vector3; yaw: number; tilt: number; roll: number; length: number; width: number; shade: THREE.Color; kind: number }
  const sticks: Stick[] = [];
  const add = (position: THREE.Vector3, yaw: number, tilt: number, length: number, width: number) => sticks.push({ position, yaw, tilt, roll: (random() - 0.5) * 0.3, length, width, shade: shades[Math.floor(random() * shades.length)], kind: Math.floor(random() * 3) });
  // Wall and rim: sticks laid roughly along the circumference, course upon course.
  for (let index = 0; index < 620; index++) {
    const course = Math.floor(random() * 9), angle = random() * Math.PI * 2, lean = course / 8;
    const reach = radius * (0.86 + lean * 0.14 + (random() - 0.5) * 0.16), height = -0.28 + course * 0.075 + random() * 0.07;
    add(new THREE.Vector3(Math.cos(angle) * reach, height, Math.sin(angle) * reach), angle + Math.PI / 2 + (random() - 0.5) * 0.7, (random() - 0.5) * 0.14, 0.5 + random() * 1.0, 0.02 + random() * 0.034);
  }
  // Under the floor and across the base: criss-crossed.
  for (let index = 0; index < 220; index++) {
    const angle = random() * Math.PI * 2, reach = radius * Math.sqrt(random()) * 0.95;
    add(new THREE.Vector3(Math.cos(angle) * reach, -0.2 - random() * 0.18, Math.sin(angle) * reach), random() * Math.PI, (random() - 0.5) * 0.2, 0.7 + random() * 0.9, 0.025 + random() * 0.03);
  }
  // A few thick limbs and long sticks bristling out of the rim.
  for (let index = 0; index < 34; index++) {
    const angle = random() * Math.PI * 2;
    add(new THREE.Vector3(Math.cos(angle) * radius * 1.0, -0.12 + random() * 0.4, Math.sin(angle) * radius * 1.0), angle + (random() - 0.5) * 0.9, (random() - 0.2) * 0.45, 1.0 + random() * 1.0, 0.03 + random() * 0.035);
  }
  const material = new THREE.MeshStandardMaterial({ roughness: 0.95, color: '#ffffff', map: barkTexture() });
  const variants = [stickGeometry(0), stickGeometry(0.22), stickGeometry(-0.16, 0.4)], dummy = new THREE.Object3D();
  variants.forEach((geometry, kind) => {
    const mine = sticks.filter(stick => stick.kind === kind), instanced = new THREE.InstancedMesh(geometry, material, mine.length);
    mine.forEach((stick, index) => {
      dummy.position.copy(stick.position); dummy.rotation.set(stick.tilt, stick.yaw, stick.roll); dummy.scale.set(stick.length, stick.width, stick.width); dummy.updateMatrix();
      instanced.setMatrixAt(index, dummy.matrix); instanced.setColorAt(index, stick.shade);
    });
    instanced.castShadow = true; instanced.receiveShadow = true; group.add(instanced);
  });
  // Soft lining on the bowl floor: dry grass, moss, shredded bark and a few white down feathers, mounded a little.
  let liningMap: THREE.CanvasTexture | undefined;
  if (hasCanvas()) {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256;
    const context = canvas.getContext('2d')!; context.fillStyle = '#756f45'; context.fillRect(0, 0, 256, 256);
    for (let index = 0; index < 1800; index++) {
      context.strokeStyle = ['#9a9460', '#55602f', '#b4aa78', '#3e4522', '#85774f', '#6a5a3c'][Math.floor(random() * 6)]; context.globalAlpha = 0.4 + random() * 0.55; context.lineWidth = 0.7 + random() * 1.4;
      const x = random() * 256, y = random() * 256; context.beginPath(); context.moveTo(x, y); context.quadraticCurveTo(x + (random() - 0.5) * 18, y + (random() - 0.5) * 18, x + (random() - 0.5) * 36, y + (random() - 0.5) * 36); context.stroke();
    }
    for (let index = 0; index < 40; index++) { context.fillStyle = `rgba(245,242,232,${0.4 + random() * 0.4})`; context.beginPath(); context.ellipse(random() * 256, random() * 256, 1.5 + random() * 2, 0.6 + random(), random() * 3, 0, Math.PI * 2); context.fill(); }
    liningMap = new THREE.CanvasTexture(canvas); liningMap.colorSpace = THREE.SRGBColorSpace; liningMap.wrapS = liningMap.wrapT = THREE.RepeatWrapping; liningMap.repeat.set(2, 2);
  }
  const lining = new THREE.CircleGeometry(radius * 0.84, 36, 0, Math.PI * 2); lining.rotateX(-Math.PI / 2);
  const liningPosition = lining.getAttribute('position');
  for (let index = 0; index < liningPosition.count; index++) {
    const x = liningPosition.getX(index), z = liningPosition.getZ(index), edge = Math.hypot(x, z) / (radius * 0.84);
    liningPosition.setY(index, 0.012 + 0.05 * edge * edge + 0.018 * Math.sin(x * 11 + z * 7) * Math.cos(z * 9 - x * 5));
  }
  lining.computeVertexNormals();
  addMesh(group, lining, new THREE.MeshStandardMaterial({ map: liningMap, bumpMap: liningMap, bumpScale: 1.5, color: '#d6d0a8', roughness: 1 }));
  // Fresh green sprigs tucked in along the inside of the rim, the way eagles dress their nests.
  const leafMat = new THREE.MeshStandardMaterial({ color: '#5f8a34', roughness: 0.7, side: THREE.DoubleSide }), twigMat = matte('#5b4a35', 0.9);
  for (let index = 0; index < 18; index++) {
    const angle = random() * Math.PI * 2, sprig = new THREE.Group(); sprig.position.set(Math.cos(angle) * radius * (0.72 + random() * 0.12), 0.06 + random() * 0.1, Math.sin(angle) * radius * (0.72 + random() * 0.12)); sprig.rotation.set((random() - 0.5) * 0.5, random() * 6.28, -0.5 - random() * 0.6); group.add(sprig);
    addMesh(sprig, new THREE.CylinderGeometry(0.004, 0.007, 0.34, 4).translate(0, 0.17, 0), twigMat, false);
    for (let leaf = 0; leaf < 9; leaf++) {
      const piece = addMesh(sprig, new THREE.SphereGeometry(1, 8, 5), leafMat, false), u = leaf / 8;
      piece.scale.set(0.032, 0.004, 0.016); piece.position.set((leaf % 2 ? 1 : -1) * 0.02, 0.06 + u * 0.27, 0); piece.rotation.set(0, (leaf % 2 ? 1 : -1) * 0.6, (leaf % 2 ? 1 : -1) * -0.5);
    }
  }
  // Droppings: small dull whitewash splashes on the rim, each with a darker core and thin streaks running outward and down the sticks.
  const whitewash = [matte('#c9c5b4', 1), matte('#b8b49f', 1), matte('#d4d0c0', 1)], core = matte('#8f8a6e', 1);
  for (let index = 0; index < 11; index++) {
    const angle = random() * Math.PI * 2, reach = radius * (0.95 + random() * 0.2), size = 0.035 + random() * 0.05;
    const splash = new THREE.Group(); splash.position.set(Math.cos(angle) * reach, 0.12 + random() * 0.2, Math.sin(angle) * reach); splash.rotation.y = -angle; group.add(splash);   // local +x points out of the nest
    const blob = addMesh(splash, new THREE.SphereGeometry(1, 8, 6), whitewash[index % 3], false); blob.scale.set(size * 1.5, size * 0.28, size); blob.rotation.y = (random() - 0.5) * 0.8;
    const dark = addMesh(splash, new THREE.SphereGeometry(1, 6, 5), core, false); dark.position.set(size * 0.2, 0.004, 0); dark.scale.set(size * 0.5, size * 0.15, size * 0.4);
    for (let streak = 0, count = 2 + Math.floor(random() * 3); streak < count; streak++) {
      const length = 0.08 + random() * 0.16, line = addMesh(splash, new THREE.SphereGeometry(1, 6, 4), whitewash[(index + streak) % 3], false);
      line.scale.set(length, 0.006 + random() * 0.006, 0.008 + random() * 0.01);
      line.position.set(size * 0.8 + length * 0.7, -length * 0.35, (random() - 0.5) * size * 1.6); line.rotation.z = -0.5 - random() * 0.6; line.rotation.y = (random() - 0.5) * 0.4;
    }
  }
  // The four eaglets, two bigger and two smaller, seated round the bowl facing the middle.
  const eaglets: Eaglet[] = [];
  const places: [number, number, number][] = [[-0.5, -0.38, 1.0], [0.45, -0.45, 0.88], [-0.42, 0.45, 0.8], [0.5, 0.4, 0.94]];
  places.forEach(([x, z, size], index) => {
    const eaglet = createEaglet(size, index + 1);
    eaglet.home.set(x, 0.02, z); eaglet.group.position.copy(eaglet.home); eaglet.group.rotation.y = Math.atan2(-x, -z) + (index % 2 ? 0.6 : -0.5);
    group.add(eaglet.group); eaglets.push(eaglet);
  });
  return { group, eaglets, perch: new THREE.Vector3(0, 0.14, 0), radius };
}

// --- Frog -------------------------------------------------------------------------------------------------------------------

export interface FrogRig {
  group: THREE.Group;
  body: THREE.Group;
  jaw: THREE.Group;
  throat: THREE.Mesh;
  inside: THREE.Mesh;
  hind: { thigh: THREE.Group; shin: THREE.Group; foot: THREE.Group; side: number }[];
  fore: { pivot: THREE.Group; side: number }[];
}

/** Common frog (Rana temporaria): olive-brown, dark blotches, a dark mask behind the eye, pale belly, long folded hind legs. */
export function createFrog(): FrogRig {
  const group = new THREE.Group(); group.name = 'Frog';
  const body = new THREE.Group(); group.add(body);
  const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.02 });
  randomState = 321;
  const spots = Array.from({ length: 14 }, () => ({ x: (random() - 0.5) * 1.6, z: random(), r: 0.1 + random() * 0.12 }));
  const skinTint: Tint = (t, n, out) => {
    out.set('#6f6a35'); blend(out, color('#8a7a3a'), smooth(n.y, 0.2, 0.9) * 0.6); blend(out, color('#d8cf9c'), smooth(-n.y, 0.05, 0.5));
    for (const spot of spots) blend(out, color('#2c2a17'), smooth(0.14 - Math.hypot(n.x - spot.x * 0.5, t - spot.z), 0, 0.1) * smooth(n.y, 0, 0.5) * 0.9);
  };
  addMesh(body, loft([st(0, 0.035, -0.055, 0.03, 0.03), st(0, 0.045, -0.005, 0.045, 0.045), st(0, 0.047, 0.04, 0.04, 0.043), st(0, 0.043, 0.075, 0.025, 0.03)], { radial: 14, steps: 5, capStart: 0.7, capEnd: 0.5, color: '#6f6a35', belly: '#d8cf9c', tint: skinTint }), skin);
  const head = new THREE.Group(); head.position.set(0, 0.052, 0.075); body.add(head);
  addMesh(head, loft([st(0, -0.005, -0.012, 0.027, 0.022), st(0, 0.0, 0.018, 0.023, 0.02), st(0, -0.004, 0.044, 0.01, 0.011)], { radial: 12, steps: 4, capStart: 0.6, capEnd: 0.8, color: '#756f3a', belly: '#c9c08c' }), skin);
  for (const side of [-1, 1]) {
    const eyeball = addMesh(head, new THREE.SphereGeometry(1, 12, 10), matte('#b58a2a', 0.15), false); eyeball.position.set(side * 0.02, 0.019, 0.006); eyeball.scale.setScalar(0.0105);
    const pupil = addMesh(head, new THREE.SphereGeometry(1, 10, 8), matte('#050403', 0.1), false); pupil.position.set(side * 0.0255, 0.021, 0.0085); pupil.scale.set(0.0045, 0.0065, 0.0065);
    const mask = addMesh(head, new THREE.SphereGeometry(1, 10, 8), matte('#2a2012', 0.7), false); mask.position.set(side * 0.02, 0.008, -0.008); mask.scale.set(0.007, 0.011, 0.016);
  }
  const jaw = new THREE.Group(); jaw.position.set(0, -0.006, 0.0); head.add(jaw);
  addMesh(jaw, loft([st(0, 0, -0.006, 0.02, 0.004), st(0, -0.001, 0.02, 0.016, 0.0045), st(0, -0.001, 0.038, 0.006, 0.003)], { radial: 8, steps: 3, capEnd: 0.4, color: '#c9c08c' }), skin);
  const inside = addMesh(jaw, new THREE.SphereGeometry(1, 8, 6), matte('#b24a4a', 0.4), false); inside.position.set(0, 0.004, 0.016); inside.scale.set(0.014, 0.003, 0.02); inside.visible = false;
  head.userData.mouth = inside;
  const throat = addMesh(body, new THREE.SphereGeometry(1, 12, 10), skin, false); throat.position.set(0, 0.036, 0.083); throat.scale.set(0.017, 0.01, 0.017);
  const hind: FrogRig['hind'] = [], fore: FrogRig['fore'] = [];
  const limbPaint: Tint = (t, n, out) => { out.set('#6a6434'); blend(out, color('#352f19'), (Math.sin(t * 22) > 0.55 ? 0.7 : 0) * smooth(n.y, -0.2, 0.5)); blend(out, color('#cfc693'), smooth(-n.y, 0.1, 0.6) * 0.6); };
  for (const side of [-1, 1]) {
    const thigh = new THREE.Group(); thigh.position.set(side * 0.04, 0.04, -0.045); body.add(thigh);
    addMesh(thigh, loft([st(0, 0, 0, 0.017, 0.015), st(0, 0, -0.03, 0.014, 0.012), st(0, 0, -0.058, 0.01, 0.01)], { radial: 8, steps: 3, capStart: 0.7, color: '#6a6434', belly: '#cfc693', tint: limbPaint }), skin);
    const shin = new THREE.Group(); shin.position.set(0, 0, -0.058); thigh.add(shin);
    addMesh(shin, loft([st(0, 0, 0, 0.0095, 0.0095), st(0, 0, 0.032, 0.009, 0.009), st(0, 0, 0.062, 0.006, 0.006)], { radial: 8, steps: 3, color: '#6a6434', belly: '#cfc693', tint: limbPaint }), skin);
    const foot = new THREE.Group(); foot.position.set(0, 0, 0.062); shin.add(foot);
    for (let toe = 0; toe < 5; toe++) {
      const spread = (toe - 2) * 0.28, toeMesh = addMesh(foot, loft([st(0, 0, 0, 0.0034), st(0, 0, 0.026 + (toe === 2 ? 0.01 : 0) + Math.abs(toe - 2) * -0.003, 0.0027), st(0, 0, 0.05 + (toe === 2 ? 0.012 : 0), 0.0016)], { radial: 5, steps: 2, capEnd: 0.4, color: '#6a6434' }), skin);
      toeMesh.rotation.y = spread;
    }
    const web = addMesh(foot, new THREE.CircleGeometry(0.026, 10, -0.5, 1.0), matte('#8a8148', 0.5), false); web.rotation.x = -Math.PI / 2; web.position.set(0, -0.002, 0.034); web.scale.set(1.1, 1, 1.4);
    hind.push({ thigh, shin, foot, side });
    const pivot = new THREE.Group(); pivot.position.set(side * 0.03, 0.03, 0.045); body.add(pivot);
    addMesh(pivot, loft([st(0, 0, 0, 0.0085, 0.0085), st(0, -0.018, 0.008, 0.0075, 0.0075), st(0, -0.034, 0.016, 0.0055, 0.0055)], { radial: 7, steps: 3, color: '#6a6434', belly: '#cfc693', tint: limbPaint }), skin);
    for (let toe = -1; toe <= 1; toe++) { const finger = addMesh(pivot, loft([st(0, -0.034, 0.016, 0.003), st(toe * 0.008, -0.04, 0.036, 0.0022)], { radial: 5, steps: 1, capEnd: 0.4, color: '#8a7f48' }), skin); finger.castShadow = false; }
    fore.push({ pivot, side });
  }
  group.traverse(object => { if (object instanceof THREE.Mesh) object.frustumCulled = false; });
  const rig: FrogRig = { group, body, jaw, throat, inside, hind, fore };
  poseFrog(rig, { crouch: 1, extend: 0, kick: 0, mouth: 0, breath: 0, time: 0 });
  return rig;
}

export interface FrogPose { crouch: number; extend: number; kick: number; mouth: number; breath: number; time: number }
/** Sitting crouch (crouch 1) to a full leap (extend 1); `kick` thrashes the legs of a frog in the talons. */
export function poseFrog(rig: FrogRig, pose: FrogPose): void {
  const sit = pose.crouch * (1 - pose.extend);
  rig.hind.forEach(({ thigh, shin, foot, side }, index) => {
    const flail = pose.kick * Math.sin(pose.time * 21 + index * 2.3);
    thigh.rotation.set(0.15 * sit + 0.35 * pose.extend + flail * 0.6, side * (0.35 * sit + pose.kick * 0.25 * Math.sin(pose.time * 13 + index)), side * (0.1 + 0.45 * sit));
    shin.rotation.set(-1.9 * sit + Math.PI * 0.93 * pose.extend + flail * 0.7, 0, 0);
    foot.rotation.set(1.0 * sit + 0.1 * pose.extend + flail * 0.5, 0, 0);
  });
  rig.fore.forEach(({ pivot, side }, index) => {
    pivot.rotation.set(0.1 * sit - 1.1 * pose.extend + pose.kick * Math.sin(pose.time * 18 + index * 1.7) * 0.7, side * 0.1, side * (0.1 + pose.kick * 0.2));
  });
  rig.body.rotation.x = -0.05 * sit - 0.45 * pose.extend - pose.kick * 0.1;
  rig.jaw.rotation.x = pose.mouth * 0.6;
  rig.inside.visible = pose.mouth > 0.15;
  const breathing = 1 + pose.breath * (0.5 + 0.5 * Math.sin(pose.time * 6)) * 0.9 + pose.mouth * 0.5;
  rig.throat.scale.set(0.017 * breathing, 0.01 * breathing, 0.017 * breathing);
}

export type { V3 };
