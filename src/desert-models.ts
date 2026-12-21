import * as THREE from 'three';
import { createPhotoCamel } from './desert-photo';
import { createPhotoBeetle, createPhotoDesertSuslik, createPhotoLizard, createPhotoScorpion, createPhotoTarantula } from './desert-critters-photo';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { LegRig, Quadruped } from './highland-models';

/**
 * Procedural models of the desert's animals, built in metres with the head toward +z and the origin on the ground under the middle of the body.
 * Proportions follow reference photographs of the animals: camels (dromedary and Bactrian, adult and calf), the yellow and the Central Asian
 * scorpions, the grey monitor and the steppe agama, the long-legged tarantula (a burrowing wolf spider), the scarab and the darkling beetle,
 * and the ground squirrel (suslik).
 */
export type DesertCreature = 'bactrian-camel' | 'bactrian-calf' | 'dromedary' | 'dromedary-calf' | 'scorpion-large' | 'scorpion' | 'scorpion-small'
  | 'monitor' | 'agama' | 'tarantula' | 'scarab' | 'darkling-beetle' | 'suslik';
export const camelKinds = ['bactrian-camel', 'bactrian-calf', 'dromedary', 'dromedary-calf'] as const;
export const scorpionKinds = ['scorpion-large', 'scorpion', 'scorpion-small'] as const;
export type CamelKind = typeof camelKinds[number];
export type ScorpionKind = typeof scorpionKinds[number];
export const isCamel = (kind: string): kind is CamelKind => (camelKinds as readonly string[]).includes(kind);
export const isScorpion = (kind: string): kind is ScorpionKind => (scorpionKinds as readonly string[]).includes(kind);
export const isDesertCreature = (kind: string): kind is DesertCreature => isCamel(kind) || isScorpion(kind) || ['monitor', 'agama', 'tarantula', 'scarab', 'darkling-beetle', 'suslik'].includes(kind);

function generator(seed: number): () => number {
  let state = (seed * 2654435761) >>> 0 || 1;
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
}
const solid = (color: string, roughness = 0.85, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });

function shade(geometry: THREE.BufferGeometry, top: THREE.ColorRepresentation, bottom: THREE.ColorRepresentation): THREE.BufferGeometry {
  const positions = geometry.getAttribute('position'), colours = new Float32Array(positions.count * 3), upper = new THREE.Color(top), lower = new THREE.Color(bottom), mix = new THREE.Color();
  geometry.computeBoundingBox();
  const box = geometry.boundingBox!, span = box.max.y - box.min.y || 1;
  for (let index = 0; index < positions.count; index++) {
    const t = THREE.MathUtils.clamp((positions.getY(index) - box.min.y) / span * 1.3 - 0.15, 0, 1);
    mix.copy(lower).lerp(upper, t); colours[index * 3] = mix.r; colours[index * 3 + 1] = mix.g; colours[index * 3 + 2] = mix.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return geometry;
}
const vertexMaterial = (roughness = 0.9, map?: THREE.Texture) => new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness, ...(map ? { map } : {}) });

function ell(parent: THREE.Object3D, position: [number, number, number], scale: [number, number, number], material: THREE.Material, top?: string, bottom?: string, rotation?: [number, number, number], detail = 14): THREE.Mesh {
  const geometry = new THREE.SphereGeometry(1, detail + 6, detail);
  if (top && bottom) shade(geometry, top, bottom);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position); mesh.scale.set(...scale); if (rotation) mesh.rotation.set(...rotation);
  mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
}
/** A tapered limb bone hanging down from the group origin. */
function bone(parent: THREE.Object3D, length: number, top: number, bottom: number, material: THREE.Material, colour: string, tip = colour): THREE.Mesh {
  const geometry = new THREE.CylinderGeometry(top, bottom, length, 10, 1).translate(0, -length / 2, 0);
  shade(geometry, colour, tip);
  const mesh = new THREE.Mesh(geometry, material); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
}
/** A tapered rod along +z from the origin. */
function rod(parent: THREE.Object3D, length: number, from: number, to: number, material: THREE.Material, sides = 8): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(to, from, length, sides, 1).rotateX(Math.PI / 2).translate(0, 0, length / 2), material);
  mesh.castShadow = true; parent.add(mesh); return mesh;
}
const canvasOf = (size: number, draw: (context: CanvasRenderingContext2D, size: number) => void, repeat = 1): THREE.CanvasTexture | undefined => {
  if (typeof document === 'undefined') return undefined;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  const context = canvas.getContext('2d'); if (!context) return undefined;
  draw(context, size);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(repeat, repeat); return texture;
};
/** Short coat strokes (and long shaggy ones for the Bactrian) over a neutral grey, tinted by vertex colour. */
const coatMap = (seed: number, shaggy: boolean) => canvasOf(256, (context, size) => {
  const random = generator(seed);
  context.fillStyle = '#ececec'; context.fillRect(0, 0, size, size);
  for (let index = 0; index < (shaggy ? 2600 : 1500); index++) {
    const x = random() * size, y = random() * size, light = random() > 0.5, length = shaggy ? 6 + random() * 16 : 3 + random() * 6;
    context.strokeStyle = light ? `rgba(255,248,230,${0.1 + random() * 0.3})` : `rgba(60,45,30,${0.08 + random() * 0.25})`;
    context.lineWidth = shaggy ? 0.8 + random() * 1.6 : 0.6 + random(); context.beginPath(); context.moveTo(x, y); context.quadraticCurveTo(x + (random() - 0.5) * 5, y + length / 2, x + (random() - 0.5) * 6, y + length); context.stroke();
  }
}, 2);

// ---------------------------------------------------------------------------------------------------------------------------------
// Camels
// ---------------------------------------------------------------------------------------------------------------------------------

export interface CamelRig extends Quadruped {
  /** The three neck bones from the shoulders up to the head. */
  segments: THREE.Object3D[];
  eyelids: THREE.Object3D[];
  humps: THREE.Object3D[];
  bactrian: boolean; calf: boolean;
  /** Neck base orientation when standing. */
  neckRest: number[];
  /** Resting pitch of the head, and how strongly the neck bends for grazing, reaching and calling (1 for the procedural camel). */
  headRestAngle: number; neckGain: number;
  /** True for the skinned photographic mesh. */
  photo: boolean;
}

/** Hair tufts hanging along a bone (the Bactrian's beard, mane and shaggy forelegs), merged into one mesh. */
function tufts(parent: THREE.Object3D, material: THREE.Material, random: () => number, count: number, length: number, spread: number, radius: number, size: number, bias: [number, number, number] = [0, -1, 0]): void {
  const parts: THREE.BufferGeometry[] = [];
  for (let index = 0; index < count; index++) {
    const cone = new THREE.ConeGeometry(size * (0.55 + random() * 0.35), size * (2.2 + random() * 2.2), 5, 1).translate(0, -size * 1.2, 0), angle = random() * Math.PI * 2;
    const direction = new THREE.Vector3(Math.cos(angle) * 0.5 + bias[0], bias[1] - random() * 0.4, Math.sin(angle) * 0.5 + bias[2]).normalize();
    const matrix = new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(angle) * radius * spread, -random() * length, Math.sin(angle) * radius * spread), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), direction), new THREE.Vector3(1, 1, 1));
    parts.push(cone.applyMatrix4(matrix));
  }
  const mesh = new THREE.Mesh(mergeGeometries(parts)!, material); mesh.castShadow = true; parent.add(mesh);
}

/** A camel: the photographic skinned mesh once it has loaded, otherwise the procedural one. */
export function createCamel(kind: CamelKind, seed = 1): CamelRig {
  return createPhotoCamel(kind) ?? createProceduralCamel(kind, seed);
}

export function createProceduralCamel(kind: CamelKind, seed = 1): CamelRig {
  const bactrian = kind.startsWith('bactrian'), calf = kind.endsWith('calf'), random = generator(seed * 131 + (bactrian ? 7 : 3));
  const root = new THREE.Group(); root.name = bactrian ? (calf ? 'Bactrian calf' : 'Bactrian camel') : (calf ? 'Dromedary calf' : 'Dromedary');
  // An adult dromedary stands 1.9 m at the shoulder, a Bactrian is thicker and a little shorter; a calf is small but long-legged.
  const bodyK = calf ? 0.62 : bactrian ? 1.06 : 1, legK = calf ? 0.82 : bactrian ? 0.93 : 1, neckK = calf ? 0.72 : 1, headK = calf ? 0.86 : 1;
  const coat = bactrian ? { top: calf ? '#9c7b57' : '#7b5a3a', bottom: calf ? '#b79c78' : '#a58660', fur: calf ? '#a98a63' : '#4d3523', pale: '#c3a97f' } : { top: calf ? '#cba878' : '#bd9a66', bottom: calf ? '#e0c79c' : '#d3b786', fur: '#b99560', pale: '#ddc79b' };
  const material = vertexMaterial(0.96, coatMap(seed, bactrian || calf)), dark = solid('#2b2118', 0.7), pad = solid('#3d3228', 0.9), furMaterial = solid(coat.fur, 1);
  const lipColour = '#8a6b50';
  const thin = calf ? 0.72 : 1;
  const stand = 1.2 * legK + (bodyK - 1) * 0.1 + 0.02;
  const body = new THREE.Group(); body.position.y = stand; root.add(body);
  // Barrel, chest and haunch.
  ell(body, [0, 0.1 * bodyK, 0.05], [0.33 * bodyK, 0.42 * bodyK, 0.9 * bodyK], material, coat.top, coat.bottom, undefined, 18);
  ell(body, [0, -0.04, 0.6 * bodyK], [0.31 * bodyK, 0.46 * bodyK, 0.42 * bodyK], material, coat.top, coat.bottom);
  ell(body, [0, 0.12, -0.6 * bodyK], [0.35 * bodyK, 0.38 * bodyK, 0.44 * bodyK], material, coat.top, coat.bottom);
  // Callus pad on the chest.
  ell(body, [0, -0.3 * bodyK, 0.62 * bodyK], [0.14 * bodyK, 0.07, 0.17], solid('#6f5a43', 1));
  // Humps: one tall for the dromedary, two softer ones for the Bactrian (the calf's are barely there).
  const humps: THREE.Object3D[] = [], humpK = calf ? 0.38 : 1;
  const humpSpots: [number, number][] = bactrian ? [[0.42 * bodyK, 0.05], [-0.42 * bodyK, -0.06]] : [[-0.02, 0]];
  for (const [z, lean] of humpSpots) {
    const hump = new THREE.Group(); hump.position.set(0, 0.42 * bodyK, z); body.add(hump); humps.push(hump);
    const size = bactrian ? [0.22, 0.34, 0.27] : [0.26, 0.32, 0.38];
    ell(hump, [0, 0.12 * humpK, 0], [size[0] * humpK + 0.02, size[1] * humpK, size[2] * humpK + 0.02], material, coat.top, coat.bottom, [lean, 0, 0], 14);
    if (bactrian) { hump.rotation.x = lean; tufts(hump, furMaterial, random, calf ? 10 : 26, 0.1, 0.9, 0.18 * humpK, 0.04, [0, -0.5, 0]); }
  }
  if (!bactrian && !calf) tufts(body, furMaterial, random, 10, 0.1, 0.5, 0.18, 0.035, [0, -0.5, 0]);

  // Neck: three bones in an S, each a child of the one below so the whole neck can sway and the head can bob.
  const neck = new THREE.Group(); neck.position.set(0, 0.34 * bodyK, 0.82 * bodyK); body.add(neck);
  const lengths = [0.46 * neckK, 0.42 * neckK, 0.34 * neckK], radii = [[0.21, 0.16], [0.16, 0.12], [0.12, 0.092]], neckRest = [0.95, -0.78, 0.5];
  const segments: THREE.Object3D[] = []; let parent: THREE.Object3D = neck;
  lengths.forEach((length, index) => {
    const segment = new THREE.Group(); segment.rotation.x = neckRest[index]; if (index) segment.position.y = lengths[index - 1]; parent.add(segment); segments.push(segment);
    const geometry = new THREE.CylinderGeometry(radii[index][1] * thin, radii[index][0] * thin, length, 12, 1).translate(0, length / 2, 0);
    shade(geometry, coat.top, coat.bottom);
    const mesh = new THREE.Mesh(geometry, material); mesh.castShadow = true; segment.add(mesh);
    ell(segment, [0, length, 0], [radii[index][1] * thin * 1.02, radii[index][1] * thin * 1.02, radii[index][1] * thin * 1.02], material, coat.top, coat.bottom, undefined, 8);
    // The Bactrian's beard of long hair hangs from the underside of the neck.
    if (bactrian && index < 2) {
      const hairs = new THREE.Group(); hairs.position.set(0, length * 0.95, 0.0); segment.add(hairs);
      tufts(hairs, furMaterial, random, calf ? 8 : 22, length * 0.9, 1, radii[index][0] * 0.9, 0.05, [0, -0.3, 0.1]);
    }
    parent = segment;
  });

  // Head: long skull, split upper lip, nostrils, lashed eye, jaw that opens for chewing and calling.
  const head = new THREE.Group(); head.position.y = lengths[2]; head.scale.setScalar(headK); head.rotation.x = -0.45; segments[2].add(head);
  ell(head, [0, 0.04, 0.1], [0.115, 0.125, 0.2], material, coat.top, coat.bottom);
  ell(head, [0, -0.04, 0.3], [0.09, 0.085, 0.19], material, coat.top, coat.pale);
  const lipMaterial = solid(lipColour, 0.75);
  for (const side of [-1, 1]) {
    ell(head, [side * 0.034, -0.085, 0.455], [0.05, 0.05, 0.075], lipMaterial);
    ell(head, [side * 0.06, -0.03, 0.46], [0.012, 0.022, 0.02], dark);
    const eye = ell(head, [side * 0.105, 0.075, 0.15], [0.026, 0.028, 0.026], solid('#14100c', 0.12, { metalness: 0.2 }));
    eye.name = 'eye';
    ell(head, [side * 0.112, 0.082, 0.155], [0.008, 0.008, 0.006], solid('#ffffff', 0.1));
    const lid = ell(head, [side * 0.105, 0.098, 0.15], [0.036, 0.015, 0.034], material, coat.top, coat.top); lid.name = 'eyelid';
    for (let lash = 0; lash < 6; lash++) {
      const hair = new THREE.Mesh(new THREE.BoxGeometry(0.002, 0.003, 0.028), dark); hair.position.set(side * 0.108, 0.106, 0.125 + lash * 0.0105); hair.rotation.set(-0.7, 0, side * 0.4); head.add(hair);
    }
    // Camel ears are small, rounded and furred, set low on the back of the skull and held out to the sides, not tall and upright.
    const ear = ell(head, [side * 0.1, 0.1, -0.03], [0.034, 0.03, 0.022], material, coat.top, coat.bottom, [0.2, 0, side * -0.9]); ear.name = 'ear';
  }
  const jaw = new THREE.Group(); jaw.position.set(0, -0.075, 0.1); head.add(jaw);
  ell(jaw, [0, -0.006, 0.18], [0.058, 0.04, 0.18], material, coat.pale, coat.pale);
  ell(jaw, [0, -0.012, 0.34], [0.045, 0.035, 0.06], lipMaterial);
  ell(jaw, [0, -0.02, 0.07], [0.04, 0.02, 0.05], solid('#74403e', 0.5));
  if (bactrian) tufts(head, furMaterial, random, calf ? 6 : 14, 0.12, 0.8, 0.09, 0.03, [0, -0.5, -0.2]);
  const eyelids = head.children.filter(child => child.name === 'eyelid'), ears = head.children.filter(child => child.name === 'ear');

  // Tail: a thin rope ending in a small brush.
  const tail = new THREE.Group(); tail.position.set(0, 0.2 * bodyK, -1.0 * bodyK); body.add(tail);
  bone(tail, 0.55 * bodyK, 0.03, 0.02, material, coat.top, coat.top).rotation.x = 0.1;
  ell(tail, [0, -0.58 * bodyK, 0.02], [0.04, 0.09, 0.04], furMaterial);

  // Legs: long, knobbly, bending forward at the knee in front and back at the hock behind; the foot is a broad two-toed pad.
  const legs: LegRig[] = [], upper = 0.56 * legK, lower = 0.62 * legK;
  for (const [front, side] of [[true, 1], [true, -1], [false, 1], [false, -1]] as const) {
    const hip = new THREE.Group(); hip.position.set(side * 0.2 * bodyK, -0.04, front ? 0.62 * bodyK : -0.62 * bodyK); body.add(hip);
    bone(hip, upper, (front ? 0.17 : 0.2) * thin, 0.085 * thin, material, coat.top, coat.bottom);
    if (bactrian && front) tufts(hip, furMaterial, random, calf ? 5 : 14, upper, 1, 0.09, 0.04, [0, -0.4, 0]);
    const lowerGroup = new THREE.Group(); lowerGroup.position.y = -upper; hip.add(lowerGroup);
    ell(lowerGroup, [0, 0, 0.012], [0.092 * thin, 0.095 * thin, 0.1 * thin], material, coat.bottom, coat.bottom);
    bone(lowerGroup, lower, 0.07 * thin, 0.052 * thin, material, coat.bottom, coat.pale);
    const foot = new THREE.Group(); foot.position.y = -lower; lowerGroup.add(foot);
    ell(foot, [0, 0.0, 0.0], [0.07 * thin, 0.06 * thin, 0.075 * thin], material, coat.pale, coat.pale);
    ell(foot, [0, -0.035, 0.045], [0.085 * thin, 0.034, 0.13 * thin], pad);
    legs.push({ hip, lower: lowerGroup, foot, a: upper, b: lower + 0.03, front, bend: front ? 1 : -1, origin: new THREE.Vector3(hip.position.x, hip.position.y, hip.position.z) });
  }
  if (calf) root.scale.setScalar(1);
  const headRest = new THREE.Vector3(0, 1.7, 1.4);
  return { root, body, neck, head, jaw, ears, tail, legs, stand, headRest, horns: [], segments, eyelids, humps, bactrian, calf, neckRest, headRestAngle: -0.45, neckGain: 1, photo: false };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Scorpions
// ---------------------------------------------------------------------------------------------------------------------------------

export interface ScorpionRig {
  root: THREE.Group; body: THREE.Object3D; tail: THREE.Object3D[]; claws: THREE.Object3D[]; clawTips: THREE.Object3D[]; legs: THREE.Object3D[]; sting: THREE.Object3D; length: number; scale: number;
  /** True for the skinned photographic mesh (its bones rest in the pose of the scan, so poses are offsets from it). */
  photo?: boolean;
}

const scorpionSpec: Record<ScorpionKind, { scale: number; shell: string; tail: string; claw: string; band: string }> = {
  'scorpion-large': { scale: 1.9, shell: '#d9b445', tail: '#c9902a', claw: '#cf9c34', band: '#a9751d' },
  scorpion: { scale: 1.15, shell: '#b78e46', tail: '#9a7436', claw: '#a4793a', band: '#5a4326' },
  'scorpion-small': { scale: 0.6, shell: '#d6c07a', tail: '#c4a960', claw: '#cdb26a', band: '#8d7840' },
};

/** A scorpion about 11 cm long at scale 1: carapace with two eyes, seven-plated abdomen, five-jointed curved tail with a sting, jointed claws and four pairs of legs. */
/** A scorpion: the photographic skinned mesh once loaded, otherwise the procedural one. */
export const createScorpion = (kind: ScorpionKind): ScorpionRig => createPhotoScorpion(kind) ?? createProceduralScorpion(kind);

export function createProceduralScorpion(kind: ScorpionKind): ScorpionRig {
  const spec = scorpionSpec[kind], root = new THREE.Group(); root.name = kind;
  const shell = solid(spec.shell, 0.35, { metalness: 0.08 }), tailMaterial = solid(spec.tail, 0.35, { metalness: 0.08 }), claw = solid(spec.claw, 0.4), band = solid(spec.band, 0.4), black = solid('#120e08', 0.2);
  const body = new THREE.Group(); body.position.y = 0.012; body.scale.setScalar(spec.scale); root.add(body);
  ell(body, [0, 0.007, 0.03], [0.021, 0.011, 0.026], shell);
  for (const side of [-1, 1]) ell(body, [side * 0.008, 0.0165, 0.04], [0.0017, 0.0017, 0.0017], black, undefined, undefined, undefined, 6);
  ell(body, [0, 0.0185, 0.03], [0.0045, 0.0028, 0.0045], black, undefined, undefined, undefined, 6);
  // Abdomen: seven plates tapering backward, banded on the back.
  for (let index = 0; index < 7; index++) {
    const t = index / 6, width = 0.02 - 0.007 * t, z = -0.001 - index * 0.0105;
    ell(body, [0, 0.006, z], [width, 0.0105 - 0.002 * t, 0.0065], index % 2 ? band : shell, undefined, undefined, undefined, 8);
  }
  // Tail: five segments, each rotated further upward and forward, ending in the bulb and curved sting.
  const tail: THREE.Object3D[] = []; let parent: THREE.Object3D = body;
  const base = new THREE.Group(); base.position.set(0, 0.007, -0.078); base.rotation.y = Math.PI; body.add(base); parent = base;
  for (let index = 0; index < 5; index++) {
    const segment = new THREE.Group(); segment.rotation.x = -0.34; if (index) segment.position.z = 0.017;
    parent.add(segment); tail.push(segment);
    const radius = 0.0068 - index * 0.0007; rod(segment, 0.0185, radius, radius * 0.95, index > 2 ? tailMaterial : shell, 8);
    ell(segment, [0, 0, 0], [radius * 1.1, radius * 1.1, radius * 1.1], tailMaterial, undefined, undefined, undefined, 6);
    parent = segment; if (index === 4) segment.position.z = 0.017;
  }
  const telson = new THREE.Group(); telson.position.z = 0.0185; parent.add(telson);
  ell(telson, [0, 0, 0.004], [0.0058, 0.0062, 0.0085], black, undefined, undefined, undefined, 8);
  const sting = new THREE.Mesh(new THREE.ConeGeometry(0.002, 0.012, 7).rotateX(Math.PI / 2).translate(0, 0, 0.006), solid('#1a1208', 0.25)); sting.position.set(0, 0.0, 0.0105); sting.rotation.x = -0.65; telson.add(sting);
  // Claws: two arms from the front of the carapace; each has an upper arm, forearm and a pincer of fixed and movable fingers.
  const claws: THREE.Object3D[] = [], clawTips: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(side * 0.012, 0.006, 0.05); arm.rotation.y = side * 0.55; body.add(arm); claws.push(arm);
    rod(arm, 0.02, 0.004, 0.0035, claw, 6);
    const fore = new THREE.Group(); fore.position.z = 0.02; fore.rotation.y = -side * 0.8; arm.add(fore); rod(fore, 0.02, 0.0036, 0.004, claw, 6);
    const hand = new THREE.Group(); hand.position.z = 0.02; hand.rotation.y = -side * 0.35; fore.add(hand);
    ell(hand, [0, 0, 0.007], [0.0075, 0.0055, 0.011], claw, undefined, undefined, undefined, 8);
    const fixed = new THREE.Mesh(new THREE.ConeGeometry(0.0028, 0.016, 6).rotateX(Math.PI / 2).translate(0, 0, 0.008), claw); fixed.position.set(-side * 0.0028, 0, 0.014); hand.add(fixed);
    const finger = new THREE.Group(); finger.position.set(side * 0.0028, 0, 0.014); hand.add(finger); clawTips.push(finger);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.0026, 0.015, 6).rotateX(Math.PI / 2).translate(0, 0, 0.0075), claw); finger.add(tip);
  }
  // Legs: four pairs, each a hip, upper joint raised and a lower segment angled to the ground.
  const legs: THREE.Object3D[] = [];
  for (const side of [-1, 1]) for (let pair = 0; pair < 4; pair++) {
    const hip = new THREE.Group(); hip.position.set(side * 0.014, 0.004, 0.036 - pair * 0.0105); hip.rotation.y = side * (1.15 + (pair - 1.5) * -0.12); body.add(hip); legs.push(hip);
    rod(hip, 0.017, 0.0022, 0.0018, claw, 5).rotation.x = -0.65;
    const lower = new THREE.Group(); lower.position.set(0, 0.011, 0.012); hip.add(lower);
    rod(lower, 0.02, 0.0018, 0.001, claw, 5).rotation.x = 1.25;
  }
  // Body hugs the ground: legs reach from y 0.012 downward.
  body.position.y = 0.011 * spec.scale;
  return { root, body, tail, claws, clawTips, legs, sting, length: 0.11 * spec.scale, scale: spec.scale };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Lizards: grey monitor and steppe agama
// ---------------------------------------------------------------------------------------------------------------------------------

export interface LizardRig {
  root: THREE.Group; body: THREE.Object3D; neck: THREE.Object3D; head: THREE.Object3D; jaw: THREE.Object3D; tongue: THREE.Group; tail: THREE.Object3D[]; legs: { hip: THREE.Object3D; lower: THREE.Object3D; front: boolean; side: 1 | -1 }[]; photo?: boolean; length: number;
}

/** The grey monitor or the steppe agama: photographic once loaded, otherwise procedural. */
export const createLizard = (kind: 'monitor' | 'agama', seed = 1): LizardRig => createPhotoLizard(kind) ?? createProceduralLizard(kind, seed);

export function createProceduralLizard(kind: 'monitor' | 'agama', seed = 1): LizardRig {
  const monitor = kind === 'monitor', root = new THREE.Group(); root.name = monitor ? 'Desert monitor' : 'Steppe agama';
  // Monitor: 1.1 m, sand-grey with brown cross-bands and a pale belly. Agama: 0.28 m, grey-brown with a blue-grey throat.
  const top = monitor ? '#b4a07a' : '#9d8f74', under = monitor ? '#e0d4b4' : '#cfc3a5', mark = monitor ? '#6e5a3a' : '#5b4c3a';
  const stripes = canvasOf(256, (context, size) => {
    const random = generator(seed + 5);
    context.fillStyle = '#ffffff'; context.fillRect(0, 0, size, size);
    for (let index = 0; index < (monitor ? 14 : 60); index++) {
      context.fillStyle = `rgba(${monitor ? '90,70,40' : '70,55,40'},${0.25 + random() * 0.35})`;
      if (monitor) context.fillRect(0, index / 14 * size + random() * 6, size, 5 + random() * 9); else { context.beginPath(); context.ellipse(random() * size, random() * size, 5 + random() * 8, 3 + random() * 5, 0, 0, 7); context.fill(); }
    }
    for (let index = 0; index < 1800; index++) { context.fillStyle = `rgba(${random() > 0.5 ? '255,250,230' : '60,50,35'},${random() * 0.18})`; context.fillRect(random() * size, random() * size, 2, 2); }
  }, 1);
  const skin = vertexMaterial(0.8, stripes), dark = solid('#151008', 0.2), limb = solid(top, 0.8);
  const K = monitor ? 1 : 0.26, bodyHeight = monitor ? 0.17 : 0.045;
  const body = new THREE.Group(); body.position.y = bodyHeight; root.add(body);
  ell(body, [0, 0.01 * K, 0], [0.09 * K, 0.085 * K, 0.3 * K], skin, top, under, undefined, 14);
  ell(body, [0, 0.0, 0.24 * K], [0.085 * K, 0.075 * K, 0.14 * K], skin, top, under);
  ell(body, [0, 0.0, -0.22 * K], [0.085 * K, 0.075 * K, 0.18 * K], skin, top, under);
  // Neck rises to the head, which is long and tapered (the agama's is short and blunt).
  const neck = new THREE.Group(); neck.position.set(0, 0.02 * K, 0.33 * K); body.add(neck); neck.rotation.x = monitor ? -0.25 : -0.1;
  rod(neck, 0.26 * K, 0.058 * K, 0.04 * K, limb, 10);
  const head = new THREE.Group(); head.position.z = 0.26 * K; head.rotation.x = monitor ? 0.25 : 0.1; neck.add(head);
  ell(head, [0, 0, 0.06 * K], [0.04 * K, 0.034 * K, 0.1 * K], skin, top, under);
  ell(head, [0, -0.008 * K, 0.14 * K], [0.028 * K, 0.022 * K, monitor ? 0.075 * K : 0.04 * K], skin, top, under);
  const jaw = new THREE.Group(); jaw.position.set(0, -0.02 * K, 0.03 * K); head.add(jaw);
  ell(jaw, [0, 0, 0.07 * K], [0.026 * K, 0.014 * K, monitor ? 0.1 * K : 0.065 * K], skin, under, under);
  const mouth = ell(jaw, [0, 0.008 * K, 0.07 * K], [0.02 * K, 0.006 * K, 0.08 * K], solid('#7c3d44', 0.5)); mouth.name = 'mouth';
  for (const side of [-1, 1]) { ell(head, [side * 0.033 * K, 0.016 * K, 0.08 * K], [0.009 * K, 0.009 * K, 0.009 * K], dark); ell(head, [side * 0.012 * K, 0.0, monitor ? 0.205 * K : 0.17 * K], [0.003 * K, 0.003 * K, 0.003 * K], dark); }
  if (!monitor) ell(head, [0, -0.025 * K, 0.07 * K], [0.03 * K, 0.014 * K, 0.04 * K], solid('#7f93a3', 0.6));
  // Forked tongue (the monitor flicks it constantly).
  const tongue = new THREE.Group(); tongue.position.set(0, 0, monitor ? 0.205 * K : 0.17 * K); head.add(tongue); tongue.visible = false;
  const tongueMaterial = solid(monitor ? '#6b2f45' : '#a2505a', 0.5);
  rod(tongue, 0.08 * K, 0.004 * K, 0.003 * K, tongueMaterial, 4);
  for (const side of [-1, 1]) { const prong = rod(tongue, 0.03 * K, 0.0025 * K, 0.0015 * K, tongueMaterial, 4); prong.position.z = 0.08 * K; prong.rotation.y = side * 0.35; }
  // Tail: nine tapering links that can be waved.
  const tail: THREE.Group[] = []; let parent: THREE.Object3D = body; let z = -0.36 * K;
  for (let index = 0; index < 9; index++) {
    const link = new THREE.Group(); link.position.z = index === 0 ? z : -(monitor ? 0.17 : 0.1) * K; parent.add(link); tail.push(link);
    const from = (0.07 - index * 0.0065) * K, to = (0.07 - (index + 1) * 0.0065) * K, length = (monitor ? 0.17 : 0.1) * K;
    const part = new THREE.Mesh(new THREE.CylinderGeometry(Math.max(to, 0.002), Math.max(from, 0.003), length, 8, 1).rotateX(-Math.PI / 2).translate(0, 0, -length / 2), skin); part.castShadow = true;
    shade(part.geometry, top, mark); link.add(part);
    if (index === 0) link.position.z = z;
    parent = link;
  }
  // Legs: sprawled to the side, elbows out, hands flat.
  const legs: LizardRig['legs'] = [];
  for (const [front, side] of [[true, 1], [true, -1], [false, 1], [false, -1]] as const) {
    const hip = new THREE.Group(); hip.position.set(side * 0.075 * K, -0.01 * K, front ? 0.2 * K : -0.2 * K); body.add(hip);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.014 * K, 0.02 * K, 0.13 * K, 7).rotateZ(Math.PI / 2).translate(side * 0.065 * K, 0, 0), limb); upper.castShadow = true; hip.add(upper);
    const lower = new THREE.Group(); lower.position.x = side * 0.13 * K; hip.add(lower);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.01 * K, 0.014 * K, bodyHeight * 1.05, 7).translate(0, -bodyHeight * 0.52, 0), limb); lower.add(shin);
    ell(lower, [0, -bodyHeight * 1.02, 0.02 * K], [0.03 * K, 0.008 * K, 0.05 * K], limb);
    legs.push({ hip, lower, front, side });
  }
  return { root, body, neck, head, jaw, tongue, tail, legs, length: (monitor ? 1.1 : 0.28) };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Tarantula, beetles, suslik
// ---------------------------------------------------------------------------------------------------------------------------------

export interface CrawlerRig { root: THREE.Group; body: THREE.Object3D; legs: THREE.Object3D[]; extra: THREE.Object3D[]; photo?: boolean }

/** A tarantula (the southern Russian wolf spider): hairy brown-grey, a pale-banded body with a dark belly, long legs raised on tiptoe. */
export const createTarantula = (): CrawlerRig => createPhotoTarantula() ?? createProceduralTarantula();

export function createProceduralTarantula(): CrawlerRig {
  const root = new THREE.Group(); root.name = 'Tarantula';
  const fur = solid('#7a6448', 1), pale = solid('#a58b66', 1), dark = solid('#2c2318', 0.8), eye = solid('#050505', 0.1, { metalness: 0.3 });
  const body = new THREE.Group(); body.position.y = 0.025; body.scale.setScalar(1.7); root.add(body);
  ell(body, [0, 0.004, 0.012], [0.014, 0.01, 0.016], fur); ell(body, [0, 0.006, -0.026], [0.016, 0.013, 0.024], pale); ell(body, [0, 0.012, -0.03], [0.007, 0.004, 0.018], dark);
  for (const side of [-1, 1]) { ell(body, [side * 0.005, 0.011, 0.026], [0.0028, 0.0028, 0.0028], eye); ell(body, [side * 0.003, 0.013, 0.021], [0.0018, 0.0018, 0.0018], eye); ell(body, [side * 0.006, -0.002, 0.03], [0.004, 0.004, 0.009], dark, undefined, undefined, [0.3, 0, 0]); }
  const legs: THREE.Group[] = [], extra: THREE.Object3D[] = [];
  for (const side of [-1, 1]) for (let pair = 0; pair < 4; pair++) {
    const hip = new THREE.Group(); hip.position.set(side * 0.009, 0.004, 0.016 - pair * 0.0095); hip.rotation.y = side * (0.55 + pair * 0.32 + (pair > 1 ? 0.2 : 0)); body.add(hip); legs.push(hip);
    rod(hip, 0.03, 0.0032, 0.0026, fur, 5).rotation.x = -0.9;
    const lower = new THREE.Group(); lower.position.set(0, 0.0215, 0.0185); hip.add(lower);
    rod(lower, 0.036, 0.0026, 0.0012, fur, 5).rotation.x = 1.75;
  }
  return { root, body, legs, extra };
}

/** Scarab (black, shining, with a ball of dung it rolls backward) or the long-legged darkling beetle (matt black, lifts its tail when alarmed). */
export const createBeetle = (kind: 'scarab' | 'darkling-beetle'): CrawlerRig => createPhotoBeetle(kind) ?? createProceduralBeetle(kind);

export function createProceduralBeetle(kind: 'scarab' | 'darkling-beetle'): CrawlerRig {
  const scarab = kind === 'scarab', root = new THREE.Group(); root.name = scarab ? 'Scarab beetle' : 'Darkling beetle';
  const shell = solid(scarab ? '#15130f' : '#26221c', scarab ? 0.18 : 0.55, { metalness: scarab ? 0.35 : 0.1 }), dark = solid('#0c0a07', 0.4);
  const body = new THREE.Group(); body.position.y = scarab ? 0.01 : 0.017; body.scale.setScalar(scarab ? 1.7 : 1.6); root.add(body);
  ell(body, [0, 0.007, -0.006], [0.0125, 0.0082, scarab ? 0.016 : 0.019], shell, undefined, undefined, undefined, 12);
  ell(body, [0, 0.006, 0.014], [0.01, 0.006, 0.008], shell, undefined, undefined, undefined, 8);
  ell(body, [0, 0.004, 0.0235], [0.0088, 0.0045, 0.0055], shell, undefined, undefined, undefined, 8);
  if (scarab) for (let tooth = -2; tooth <= 2; tooth++) { const spike = new THREE.Mesh(new THREE.ConeGeometry(0.0013, 0.004, 4).rotateX(Math.PI / 2), dark); spike.position.set(tooth * 0.0034, 0.003, 0.029 - Math.abs(tooth) * 0.0008); body.add(spike); }
  const legs: THREE.Group[] = [], extra: THREE.Object3D[] = [];
  for (const side of [-1, 1]) for (let pair = 0; pair < 3; pair++) {
    const hip = new THREE.Group(); hip.position.set(side * 0.007, 0.004, 0.011 - pair * 0.0105); hip.rotation.y = side * (1.0 + pair * 0.28); body.add(hip); legs.push(hip);
    rod(hip, scarab ? 0.012 : 0.016, 0.0012, 0.001, dark, 4).rotation.x = -0.5;
    const lower = new THREE.Group(); lower.position.set(0, scarab ? 0.005 : 0.007, scarab ? 0.011 : 0.015); hip.add(lower); rod(lower, scarab ? 0.012 : 0.02, 0.001, 0.0007, dark, 4).rotation.x = 1.45;
  }
  for (const side of [-1, 1]) { const antenna = rod(body, 0.01, 0.0005, 0.0004, dark, 3); antenna.position.set(side * 0.003, 0.005, 0.027); antenna.rotation.set(-0.3, side * 0.5, 0); }
  if (scarab) { const ball = ell(root, [0, 0.014, -0.045], [0.017, 0.017, 0.017], solid('#4a3a24', 1), undefined, undefined, undefined, 10); extra.push(ball); }
  return { root, body, legs, extra };
}

export interface SuslikRig { root: THREE.Group; body: THREE.Object3D; head: THREE.Object3D; tail: THREE.Object3D; arms: THREE.Object3D[]; feet: THREE.Object3D[]; jaw: THREE.Object3D; /** Hip height of the photographic squirrel; the procedural one stands at 0.075. */ stand?: number; photo?: boolean }

/** Ground squirrel: sandy back finely flecked with pale spots, pale belly, big dark eyes, short ears, a short tail; it stands on its hind legs to look around. */
export const createSuslik = (seed = 1): SuslikRig => createPhotoDesertSuslik() ?? createProceduralSuslik(seed);

export function createProceduralSuslik(seed = 1): SuslikRig {
  const root = new THREE.Group(); root.name = 'Ground squirrel';
  const fleck = canvasOf(128, (context, size) => {
    const random = generator(seed + 99);
    context.fillStyle = '#ffffff'; context.fillRect(0, 0, size, size);
    for (let index = 0; index < 260; index++) { context.fillStyle = `rgba(255,255,255,${0.5 + random() * 0.4})`; context.fillRect(random() * size, random() * size, 2, 2); context.fillStyle = `rgba(110,90,60,${random() * 0.3})`; context.fillRect(random() * size, random() * size, 3, 3); }
  }, 2);
  const skin = vertexMaterial(0.95, fleck), dark = solid('#0d0a07', 0.12, { metalness: 0.2 }), pale = solid('#d9ccb0', 0.95);
  const body = new THREE.Group(); body.position.y = 0.075; root.add(body);
  ell(body, [0, 0, 0], [0.055, 0.058, 0.12], skin, '#b79a6c', '#e0d2b0', undefined, 14);
  ell(body, [0, 0.0, -0.075], [0.058, 0.055, 0.075], skin, '#b79a6c', '#e0d2b0');
  const head = new THREE.Group(); head.position.set(0, 0.03, 0.115); body.add(head);
  ell(head, [0, 0.01, 0.025], [0.04, 0.038, 0.05], skin, '#b79a6c', '#d6c6a4');
  ell(head, [0, -0.008, 0.07], [0.022, 0.02, 0.03], skin, '#b79a6c', '#e0d2b0');
  ell(head, [0, -0.003, 0.098], [0.008, 0.007, 0.007], solid('#3a2a24', 0.5));
  const jaw = new THREE.Group(); jaw.position.set(0, -0.02, 0.04); head.add(jaw); ell(jaw, [0, 0, 0.022], [0.014, 0.008, 0.026], pale);
  for (const side of [-1, 1]) { ell(head, [side * 0.034, 0.022, 0.04], [0.011, 0.012, 0.01], dark); ell(head, [side * 0.03, 0.04, 0.0], [0.01, 0.013, 0.006], skin, '#b79a6c', '#b79a6c'); }
  const tail = new THREE.Group(); tail.position.set(0, 0.0, -0.135); body.add(tail);
  rod(tail, 0.07, 0.014, 0.01, solid('#a98f65', 1), 6).rotation.x = 0.35; ell(tail, [0, 0.02, -0.065], [0.014, 0.014, 0.025], solid('#8a7352', 1), undefined, undefined, [0.3, 0, 0]);
  const arms: THREE.Group[] = [], feet: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(side * 0.04, -0.02, 0.07); body.add(arm); arms.push(arm);
    const limb = bone(arm, 0.055, 0.014, 0.01, skin, '#b79a6c', '#d6c6a4'); limb.rotation.x = 0.0; ell(arm, [0, -0.057, 0.008], [0.012, 0.007, 0.015], pale);
    const foot = new THREE.Group(); foot.position.set(side * 0.04, -0.03, -0.07); body.add(foot); feet.push(foot);
    bone(foot, 0.06, 0.02, 0.012, skin, '#b79a6c', '#d6c6a4'); ell(foot, [0, -0.062, 0.025], [0.014, 0.007, 0.033], pale);
  }
  return { root, body, head, tail, arms, feet, jaw };
}

/** A burrow: a low mound of dug-out sand and gravel with a dark hole. */
export function createBurrow(seed = 1): THREE.Group {
  const random = generator(seed * 17 + 1), group = new THREE.Group(); group.name = 'burrow';
  // A heap of dug-out earth: an irregular mound, paler where the sun has dried it and darker where the soil is fresh, with a fan of spoil thrown out on one side.
  const mound = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), position = mound.getAttribute('position'), colours = new Float32Array(position.count * 3), fresh = new THREE.Color('#8f7650'), dry = new THREE.Color('#d6bd91'), mix = new THREE.Color();
  const phase = random() * 6;
  for (let index = 0; index < position.count; index++) {
    const x = position.getX(index), y = position.getY(index), z = position.getZ(index), angle = Math.atan2(z, x);
    const lump = 1 + 0.13 * Math.sin(angle * 3 + phase) + 0.07 * Math.sin(angle * 7 + phase * 2) + 0.05 * Math.sin(x * 9 + z * 7 + phase);
    position.setXYZ(index, x * 0.52 * lump, y * 0.14 * (0.9 + 0.2 * Math.sin(angle * 2 + phase)), z * 0.46 * lump);
    mix.copy(dry).lerp(fresh, Math.pow(Math.max(0, y), 1.6) * 0.8 + random() * 0.08); colours[index * 3] = mix.r; colours[index * 3 + 1] = mix.g; colours[index * 3 + 2] = mix.b;
  }
  mound.setAttribute('color', new THREE.BufferAttribute(colours, 3)); mound.computeVertexNormals();
  const heap = new THREE.Mesh(mound, new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 1 })); heap.position.y = -0.015; heap.receiveShadow = true; heap.castShadow = true; group.add(heap);
  const loose = solid('#cbb286', 1);
  for (let index = 0; index < 5; index++) {
    const spill = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.16 + random() * 0.12, 0.03 + random() * 0.02, 0.1 + random() * 0.08), loose);
    const angle = (random() - 0.5) * 1.6 + 0.5; spill.position.set(Math.cos(angle) * (0.5 + random() * 0.18), -0.012, Math.sin(angle) * (0.4 + random() * 0.2)); spill.rotation.y = random() * 3; spill.receiveShadow = true; group.add(spill);
  }
  // The entrance, dug into the mound's slope: a ragged oval mouth with crumbled soil round the lip and a dark throat that fades to black.
  const entrance = { x: -0.14, z: 0.02, top: 0.122 }, slope = new THREE.Vector3(0, 1, 0);
  { heap.updateMatrixWorld(true); const hit = new THREE.Raycaster(new THREE.Vector3(entrance.x, 1, entrance.z), new THREE.Vector3(0, -1, 0)).intersectObject(heap)[0]; if (hit) { entrance.top = hit.point.y + 0.008; slope.copy(hit.face!.normal); } }
  const mouth = new THREE.Group(); mouth.position.set(entrance.x, entrance.top, entrance.z); mouth.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), slope).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.4 + random() * 0.6)); group.add(mouth);
  const outline = (radiusX: number, radiusZ: number, wobble: number): THREE.Vector2[] => Array.from({ length: 22 }, (_, i) => { const a = i / 22 * Math.PI * 2, r = 1 + wobble * (Math.sin(a * 3 + phase) * 0.6 + Math.sin(a * 5 + phase * 2) * 0.4); return new THREE.Vector2(Math.cos(a) * radiusX * r, Math.sin(a) * radiusZ * r); });
  // Trodden earth round the hole.
  const ringShape = new THREE.Shape(outline(0.17, 0.13, 0.15)); ringShape.holes.push(new THREE.Path(outline(0.09, 0.064, 0.1)));
  const trodden = new THREE.Mesh(new THREE.ShapeGeometry(ringShape).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#8d7650', roughness: 1, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); trodden.position.set(0.01, -0.0, 0); mouth.add(trodden);
  // Throat: an irregular tube sinking into the earth; the vertex colours run from dusty brown at the lip to pitch black.
  const rings = 6, sides = 22, ringPoints: number[] = [], ringColours: number[] = [], throatIndex: number[] = [];
  for (let ring = 0; ring <= rings; ring++) {
    const depth = ring / rings, shrink = 1 - depth * 0.45, shape = outline(0.092 * shrink, 0.066 * shrink, 0.1), tone = new THREE.Color('#6a5438').lerp(new THREE.Color('#020100'), Math.min(1, depth * 1.6));
    for (const point of shape) { ringPoints.push(point.x - depth * 0.05, -depth * 0.2, point.y); ringColours.push(tone.r, tone.g, tone.b); }
  }
  for (let ring = 0; ring < rings; ring++) for (let i = 0; i < sides; i++) { const a = ring * sides + i, b = ring * sides + (i + 1) % sides, c = a + sides, d = b + sides; throatIndex.push(a, c, b, b, c, d); }
  const throatGeometry = new THREE.BufferGeometry(); throatGeometry.setAttribute('position', new THREE.Float32BufferAttribute(ringPoints, 3)); throatGeometry.setAttribute('color', new THREE.Float32BufferAttribute(ringColours, 3)); throatGeometry.setIndex(throatIndex); throatGeometry.computeVertexNormals();
  mouth.add(new THREE.Mesh(throatGeometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
  const hole = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(outline(0.088, 0.062, 0.1))).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#030201' })); hole.position.set(-0.004, -0.012, 0); mouth.add(hole);
  // Crumbled clods heaped round the lip, thickest on the downhill side where the animal pushes the spoil out.
  const clodTones = [solid('#a58c64', 1), solid('#bba37a', 1), solid('#8f7852', 1)];
  for (let index = 0; index < 26; index++) {
    const a = index / 26 * Math.PI * 2 + (random() - 0.5) * 0.25, front = 0.5 + 0.5 * Math.cos(a), size = 0.007 + random() * 0.011 * (0.5 + front);
    const clod = new THREE.Mesh(new THREE.DodecahedronGeometry(size, 0), clodTones[index % 3]); clod.scale.set(1 + random() * 0.5, 0.55 + random() * 0.3, 0.9 + random() * 0.4);
    clod.position.set(Math.cos(a) * (0.1 + random() * 0.025) * 1.05, -0.004 + size * 0.2, Math.sin(a) * (0.072 + random() * 0.02)); clod.rotation.set(random() * 3, random() * 3, random() * 3); clod.castShadow = true; clod.receiveShadow = true; mouth.add(clod);
  }
  // A couple of dry roots or stems frayed across the hole's upper edge.
  for (let index = 0; index < 2; index++) { const root = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.002, 0.09, 4).rotateZ(Math.PI / 2 + (random() - 0.5) * 0.6), solid('#7b6544', 1)); root.position.set(-0.09 - random() * 0.03, 0.0, (index ? 1 : -1) * 0.04); mouth.add(root); }
  // Pebbles, dry stems, droppings and a few husks round the mound.
  for (let index = 0; index < 7; index++) { const pebble = new THREE.Mesh(new THREE.DodecahedronGeometry(0.01 + random() * 0.016, 0), solid(random() > 0.5 ? '#9d8b72' : '#b4a487', 1)); pebble.position.set((random() - 0.5) * 0.95, 0.008, (random() - 0.5) * 0.85); pebble.scale.y = 0.6; pebble.rotation.set(random() * 3, random() * 3, 0); pebble.castShadow = true; group.add(pebble); }
  const pellet = solid('#3f2f21', 0.9);
  for (let index = 0; index < 9; index++) { const dropping = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 5, 4).scale(1.6, 0.9, 1), pellet); const angle = random() * Math.PI * 2, radius = 0.3 + random() * 0.3; dropping.position.set(Math.cos(angle) * radius, 0.004, Math.sin(angle) * radius); dropping.rotation.y = random() * 3; group.add(dropping); }
  const stems: THREE.BufferGeometry[] = [];
  for (let index = 0; index < 8; index++) { const stem = new THREE.ConeGeometry(0.004, 0.1 + random() * 0.1, 4).translate(0, 0.05, 0).rotateZ((random() - 0.5) * 0.9).rotateY(random() * 6); const angle = random() * Math.PI * 2, radius = 0.35 + random() * 0.3; stem.translate(Math.cos(angle) * radius, 0, Math.sin(angle) * radius); stems.push(stem); }
  const grass = new THREE.Mesh(mergeGeometries(stems)!, solid('#b3a062', 1)); grass.castShadow = true; group.add(grass);
  group.userData.entrance = entrance;
  return group;
}
