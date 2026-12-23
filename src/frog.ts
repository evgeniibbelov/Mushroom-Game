import { viewerFacingOffset } from './turning';
import * as THREE from 'three';
import { stoneTint } from './stones';
import { loft, st } from './animal-models';
import type { Tint } from './animal-models';
import type { WaterField } from './fish';
import type { PondProps } from './turtle';
import type { AnimalInstance } from './wildlife';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { frogCallLength, frogPulseGap, frogPulseStart } from './frog-voice';

/**
 * Edible frogs (Pelophylax esculentus, Wasserfrosch): green with dark spots, a pale green stripe down the back, tan folds along the sides,
 * golden eyes with a horizontal pupil and a pair of balloon-like vocal sacs at the corners of the mouth. Built in metres, facing +z, about 8 cm long.
 */
export const frogScale = 1.15;
/** Mirror animalRules.frog in wildlife.ts (a test keeps them equal; importing would be circular). */
export const frogAlertDistance = 6, frogFleeDistance = 1, frogSafeDistance = 8.5;
export const frogPopulation = 20;

const lobe = (x: number, power = 1) => Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, x)))) ** power;
const smooth = (t: number) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const angleDifference = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const colour = (hex: string) => new THREE.Color(hex);

let seedState = 5;
const fixedRandom = () => { seedState = (seedState * 1664525 + 1013904223) >>> 0; return seedState / 4294967296; };

/** One unwrapped skin sheet: u runs round the body (0..0.5 over the back, 0.5..1 under the belly), v runs rump to snout. Dark blotches on the back, a clean belly. */
function skinTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } | undefined {
  if (typeof document === 'undefined') return undefined;
  seedState = 311;
  const size = 512, make = () => { const canvas = document.createElement('canvas'); canvas.width = canvas.height = size; return canvas; };
  const colourCanvas = make(), bumpCanvas = make(), paint = colourCanvas.getContext('2d')!, relief = bumpCanvas.getContext('2d')!;
  paint.fillStyle = '#ffffff'; paint.fillRect(0, 0, size, size);
  relief.fillStyle = '#808080'; relief.fillRect(0, 0, size, size);
  const blotch = (context: CanvasRenderingContext2D, x: number, y: number, radius: number, aspect: number, turn: number, fill: string) => {
    context.save(); context.translate(x, y); context.rotate(turn); context.scale(1, aspect); context.fillStyle = fill; context.beginPath();
    for (let step = 0; step <= 12; step++) { const angle = step / 12 * Math.PI * 2, wobble = radius * (0.78 + fixedRandom() * 0.4); context.lineTo(Math.cos(angle) * wobble, Math.sin(angle) * wobble); }
    context.closePath(); context.fill(); context.restore();
  };
  // Back: u in 0..0.5 (x 0..256). Fewer marks toward the snout (high v is the top of the sheet's lower part, since v grows with y here).
  for (let index = 0; index < 230; index++) {
    const x = fixedRandom() * size * 0.5, y = fixedRandom() * size, head = smooth((1 - y / size - 0.47) / 0.15), edge = 1 - 0.7 * smooth(Math.abs(x / size - 0.25) / 0.25 - 0.55);
    if (fixedRandom() < head * 0.75) continue;
    const radius = 5 + fixedRandom() * 11;
    blotch(paint, x, y, radius, 0.55 + fixedRandom() * 0.5, fixedRandom() * Math.PI, `rgba(34,40,16,${(0.4 + fixedRandom() * 0.45) * edge})`);
  }
  for (let index = 0; index < 60; index++) blotch(paint, fixedRandom() * size * 0.5, fixedRandom() * size, 10 + fixedRandom() * 16, 0.7, fixedRandom() * Math.PI, `rgba(120,92,40,${0.16 + fixedRandom() * 0.18})`);
  // Faint marbling on the flanks and belly edge, none under the middle of the belly.
  for (let index = 0; index < 40; index++) blotch(paint, size * (0.5 + 0.06 * fixedRandom()) + (fixedRandom() < 0.5 ? 0 : size * 0.42), fixedRandom() * size, 4 + fixedRandom() * 6, 0.8, 0, 'rgba(70,64,36,0.16)');
  // Skin relief: small warts on the back and a fine grain everywhere.
  for (let index = 0; index < 1500; index++) {
    const x = fixedRandom() * size, back = x < size * 0.5 ? 1 : 0.25, y = fixedRandom() * size;
    relief.fillStyle = `rgba(${fixedRandom() < 0.5 ? '255,255,255' : '0,0,0'},${(0.1 + fixedRandom() * 0.25) * back})`;
    relief.beginPath(); relief.arc(x, y, 1 + fixedRandom() * 2.6 * back, 0, Math.PI * 2); relief.fill();
  }
  const texture = (canvas: HTMLCanvasElement, srgb: boolean) => {
    const result = new THREE.CanvasTexture(canvas); result.wrapS = result.wrapT = THREE.RepeatWrapping; result.anisotropy = 4;
    if (srgb) result.colorSpace = THREE.SRGBColorSpace; return result;
  };
  return { map: texture(colourCanvas, true), bump: texture(bumpCanvas, false) };
}

const topGreen = colour('#6a8c38'), olive = colour('#7c7a38'), paleGreen = colour('#b9d067'), tan = colour('#c7a95a'), dark = colour('#24291a'), belly = colour('#f2edcc'), yellowThigh = colour('#d7c76a');
/** Colours the body: brownish-olive over the rump, bright green over the head, a pale stripe down the spine and tan folds along each side. */
const bodyTint: Tint = (t, n, out) => {
  const back = THREE.MathUtils.smoothstep(n.y, 0.05, 0.5);
  out.lerp(olive, back * (1 - THREE.MathUtils.smoothstep(t, 0.3, 0.75)) * 0.4);
  if (t > 0.08 && t < 0.78) out.lerp(paleGreen, THREE.MathUtils.smoothstep(n.y, 0.9, 0.985) * 0.85);
  const fold = Math.exp(-(((Math.abs(n.x) - 0.58) / 0.1) ** 2)) * THREE.MathUtils.smoothstep(n.y, 0.35, 0.6);
  if (t > 0.16 && t < 0.86) out.lerp(tan, fold * 0.75);
  if (t > 0.78) out.lerp(colour('#4f8a34'), back * 0.4);
};
const legTint = (bars: number): Tint => (t, n, out) => {
  const bar = Math.sin(t * Math.PI * bars - 0.7) > 0.5 && n.y > -0.25;
  if (bar) out.lerp(dark, 0.55 * THREE.MathUtils.smoothstep(n.y, -0.25, 0.3));
  if (n.y < -0.1) out.lerp(yellowThigh, 0.55 * THREE.MathUtils.smoothstep(-n.y, 0.1, 0.6));
};

/** A tapered, rounded limb segment lying along +z from the origin. */
function segment(length: number, from: number, to: number, bars: number, options: { belly?: string; color?: string } = {}): THREE.BufferGeometry {
  return loft([st(0, 0, 0, from * 0.92), st(0, 0, length * 0.3, from), st(0, 0, length, to)], { radial: 10, steps: 3, capStart: 0.9, capEnd: 0.8, color: options.color ?? '#6f8a3a', belly: options.belly ?? '#d6c986', tint: legTint(bars), uvScale: 0.4 });
}

/** The webbed hind foot: five toes fanned in the horizontal plane (inner toe toward -x), with skin stretched between them. */
const toeAngles = [-0.52, -0.26, 0, 0.26, 0.5], hindToes = [0.021, 0.029, 0.036, 0.044, 0.031], handToes = [0.0095, 0.0125, 0.0125, 0.0095];
function foot(toes: number[], spread: number, radius: number, material: THREE.Material, webMaterial: THREE.Material | undefined): THREE.Group {
  const group = new THREE.Group(), vertices: number[] = [], indices: number[] = [], count = toes.length;
  toes.forEach((length, index) => {
    const angle = (count === 5 ? toeAngles[index] : (index - 1.5) * 0.34) * (spread / 0.5), direction = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
    const toe = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.7, radius, length, 6), material);
    toe.position.copy(direction).multiplyScalar(length / 2); toe.rotation.set(Math.PI / 2, 0, 0); toe.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction); toe.castShadow = true;
    const pad = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.5, 8, 6), material); pad.scale.set(1, 0.6, 1); pad.position.copy(direction).multiplyScalar(length);
    group.add(toe, pad);
    vertices.push(direction.x * length * 0.93, -radius * 0.2, direction.z * length * 0.93);
  });
  if (webMaterial) {
    vertices.push(0, -radius * 0.2, 0);
    for (let index = 0; index < count - 1; index++) indices.push(count, index, index + 1);
    const web = new THREE.BufferGeometry(); web.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3)); web.setIndex(indices); web.computeVertexNormals();
    group.add(new THREE.Mesh(web, webMaterial));
  }
  return group;
}

interface Limb { root: THREE.Group; mid: THREE.Group; end: THREE.Group }
let shared: THREE.Group | undefined;

function buildTemplate(): THREE.Group {
  const frog = new THREE.Group(); frog.name = 'Wasserfrosch';
  const textures = skinTextures();
  const skin = new THREE.MeshPhysicalMaterial({ color: '#ffffff', vertexColors: true, map: textures?.map, bumpMap: textures?.bump, bumpScale: 1.2, roughness: 0.48, clearcoat: 0.5, clearcoatRoughness: 0.28 });
  const limbSkin = new THREE.MeshPhysicalMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.3 });
  const toeSkin = new THREE.MeshStandardMaterial({ color: '#93a15e', roughness: 0.55 });
  const web = new THREE.MeshStandardMaterial({ color: '#8f9c5a', roughness: 0.5, side: THREE.DoubleSide, transparent: true, opacity: 0.9 });
  const body = new THREE.Group(); body.name = 'body'; frog.add(body);
  // Rump to snout; the front of the body is carried higher than the rump and the head slopes to a pointed snout.
  const torso = new THREE.Mesh(loft([
    st(0, 0.014, -0.040, 0.011, 0.010), st(0, 0.018, -0.028, 0.019, 0.015), st(0, 0.0215, -0.010, 0.0225, 0.0165), st(0, 0.025, 0.010, 0.0205, 0.0165),
    st(0, 0.0305, 0.026, 0.0175, 0.0135), st(0, 0.0355, 0.040, 0.0135, 0.0085), st(0, 0.0345, 0.052, 0.0055, 0.0050),
  ], { radial: 22, steps: 6, capStart: 0.6, capEnd: 0.7, color: topGreen, belly, tint: bodyTint, uvScale: 0.145 }), skin);
  torso.name = 'torso'; torso.castShadow = true; torso.receiveShadow = true; body.add(torso);

  // Eyes bulge from the top of the head: a golden iris with a horizontal pupil, half-covered by a skin lid.
  const eyes: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const eye = new THREE.Group(); eye.position.set(side * 0.0098, 0.0427, 0.0356);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.0062, 16, 12), new THREE.MeshStandardMaterial({ color: '#c79a2a', roughness: 0.18, metalness: 0.15 }));
    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.0066, 14, 10), new THREE.MeshStandardMaterial({ color: '#5f8638', roughness: 0.5 }));
    lid.position.set(-side * 0.0014, -0.0016, -0.0022); lid.scale.set(1, 0.92, 1);
    const direction = new THREE.Vector3(side * 0.5, 0.38, 0.78).normalize();
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshStandardMaterial({ color: '#07070a', roughness: 0.05 }));
    pupil.scale.set(0.0031, 0.001, 0.0008); pupil.position.copy(direction).multiplyScalar(0.0059); pupil.lookAt(direction.clone().multiplyScalar(2));
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.00085, 6, 5), new THREE.MeshBasicMaterial({ color: '#fbfaf0' })); glint.position.copy(direction).add(new THREE.Vector3(-side * 0.25, 0.4, 0.1)).normalize().multiplyScalar(0.0062);
    eye.add(ball, lid, pupil, glint); body.add(eye); eyes.push(eye);
  }
  // The round eardrum behind each eye, the nostrils and the line of the mouth.
  for (const side of [-1, 1]) {
    const drum = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), new THREE.MeshStandardMaterial({ color: '#86a252', roughness: 0.4 }));
    drum.scale.set(0.0012, 0.0048, 0.0048); drum.position.set(side * 0.0182, 0.0312, 0.0215); body.add(drum);
    const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.0009, 6, 5), new THREE.MeshStandardMaterial({ color: '#1a1d12' })); nostril.position.set(side * 0.0023, 0.0388, 0.0488); body.add(nostril);
    const lip = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.0037, 0.0332, 0.0522), new THREE.Vector3(side * 0.0083, 0.0335, 0.0468), new THREE.Vector3(side * 0.0133, 0.0338, 0.0402), new THREE.Vector3(side * 0.0160, 0.0318, 0.0332), new THREE.Vector3(side * 0.0174, 0.0296, 0.0262),
    ]), 14, 0.00042, 5, false), new THREE.MeshStandardMaterial({ color: '#2f3a1f', roughness: 0.6 }));
    body.add(lip);
  }
  // Vocal sacs: two pale balloons that swell at the mouth corners while the frog calls.
  const sacMaterial = new THREE.MeshStandardMaterial({ color: '#dfe2d2', roughness: 0.28, transparent: true, opacity: 0.94 });
  const sacs: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const sac = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), sacMaterial); sac.position.set(side * 0.0150, 0.0302, 0.0305); sac.scale.setScalar(0.0001); sac.visible = false; sac.userData.side = side; body.add(sac); sacs.push(sac);
  }

  // Hind legs, from the hip: thigh, shank and a long webbed foot, all lying along +z and folded by joint angles.
  const hind: Limb[] = [];
  for (const side of [-1, 1]) {
    const root = new THREE.Group(); root.position.set(side * 0.0185, 0.0195, -0.028); root.scale.x = side; root.rotation.order = 'YXZ'; root.name = side > 0 ? 'hipL' : 'hipR';
    const thigh = new THREE.Mesh(segment(0.037, 0.0076, 0.0058, 5), limbSkin); thigh.castShadow = true;
    const mid = new THREE.Group(); mid.position.z = 0.037;
    const shank = new THREE.Mesh(segment(0.041, 0.0055, 0.0034, 6), limbSkin); shank.castShadow = true;
    const end = new THREE.Group(); end.position.z = 0.041;
    const tarsus = new THREE.Mesh(segment(0.02, 0.0034, 0.0026, 2), limbSkin);
    const toes = foot(hindToes, 0.5, 0.0012, toeSkin, web); toes.position.z = 0.02;
    end.add(tarsus, toes); mid.add(shank, end); root.add(thigh, mid); body.add(root); hind.push({ root, mid, end });
  }
  // Front legs: short, with four slim fingers.
  const arms: Limb[] = [];
  for (const side of [-1, 1]) {
    const root = new THREE.Group(); root.position.set(side * 0.0182, 0.0225, 0.021); root.scale.x = side; root.rotation.order = 'YXZ'; root.name = side > 0 ? 'shoulderL' : 'shoulderR';
    const upper = new THREE.Mesh(segment(0.016, 0.0046, 0.0038, 2), limbSkin);
    const mid = new THREE.Group(); mid.position.z = 0.016;
    const fore = new THREE.Mesh(segment(0.016, 0.0036, 0.003, 2), limbSkin);
    const end = new THREE.Group(); end.position.z = 0.016;
    const fingers = foot(handToes, 0.5, 0.0009, toeSkin, undefined); end.add(fingers); mid.add(fore, end); root.add(upper, mid); body.add(root); arms.push({ root, mid, end });
  }
  frog.userData = { body, eyes, sacs, hind, arms };
  return frog;
}

/**
 * A scanned bullfrog (CC0 mesh from mint.gg, see ASSET_CREDITS.md) shows while the frog sits; the procedural frog, whose three-joint legs can
 * stretch out, takes over for a crouch, a leap, a swim stroke or a croak (its vocal sacs live on the procedural body).
 * Set `useFrogScan` to false to keep the procedural frog throughout.
 */
export const useFrogScan = false;
let photo: { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial } | undefined;
export async function loadFrogModel(loader: GLTFLoader): Promise<void> {
  try {
    const gltf = await loader.loadAsync('/assets/wildlife/american-bullfrog.glb');
    let mesh: THREE.Mesh | undefined;
    gltf.scene.traverse(object => { if ((object as THREE.Mesh).isMesh && !mesh) mesh = object as THREE.Mesh; });
    if (!mesh) return;
    const geometry = mesh.geometry.clone(); geometry.computeBoundingBox();
    const box = geometry.boundingBox!, factor = 0.1 / (box.max.z - box.min.z), position = geometry.getAttribute('position') as THREE.BufferAttribute;
    const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2 - 0.004 / factor;
    for (let i = 0; i < position.count; i++) position.setXYZ(i, (position.getX(i) - cx) * factor, (position.getY(i) - box.min.y) * factor, (position.getZ(i) - cz) * factor);
    geometry.computeBoundingSphere();
    const material = (mesh.material as THREE.MeshStandardMaterial).clone(); material.roughness = Math.min(material.roughness, 0.6); material.metalness = 0;
    photo = { geometry, material };
  } catch { /* keep the procedural frog */ }
}

export function createFrog(): THREE.Group {
  shared ??= buildTemplate();
  const frog = shared.clone(true), body = frog.getObjectByName('body') as THREE.Group;
  const limbs = (prefix: string): Limb[] => ['L', 'R'].map(side => {
    const root = body.getObjectByName(prefix + side) as THREE.Group, mid = root.children.find(child => child instanceof THREE.Group) as THREE.Group;
    return { root, mid, end: mid.children.find(child => child instanceof THREE.Group) as THREE.Group };
  });
  frog.userData = {
    body, hind: limbs('hip'), arms: limbs('shoulder'),
    sacs: body.children.filter(child => child instanceof THREE.Mesh && child.userData.side !== undefined),
  };
  if (useFrogScan && photo) {
    const scan = new THREE.Mesh(photo.geometry, photo.material); scan.name = 'photo'; scan.castShadow = true; scan.receiveShadow = true; scan.visible = false;
    frog.add(scan); frog.userData.photo = scan;
  }
  frog.scale.setScalar(frogScale);
  return frog;
}

// --- Posing ---------------------------------------------------------------------------------------------------------

export interface FrogPose {
  /** 0 = folded and sitting, 1 = hind legs stretched out behind. */
  ext: number;
  /** How far the legs are driven back: ~2.3 for a leap, ~2.8 for the glide of a swimming stroke. */
  reach: number;
  /** 0 = hands planted, 1 = arms tucked along the sides, -1 = reaching forward for a landing. */
  arm: number;
  /** Outward swing of the thighs. */
  spread: number;
  /** Head raised when watching the walker. */
  look: number;
  /** Body lowered into a crouch before a leap. */
  crouch: number;
  /** Vocal sac inflation 0..1. */
  sac: number;
  /** Throat pulse 0..1. */
  throat: number;
}
export const restPose: FrogPose = { ext: 0, reach: 2.3, arm: 0, spread: 0.45, look: 0, crouch: 0, sac: 0, throat: 0 };

// Joint angles are measured in the leg's own plane: 0 points forward, +pi/2 straight down, +pi backward. Each joint is relative to the one before it.
const sitting = [-0.1, 2.65, -2.4];
const straight = (reach: number) => [reach, 0.12, 0.2];
const armSit = [2.0, -1.45, -0.35], armTuck = [2.75, 0.1, 0.1], armReach = [0.9, -0.4, -0.2];
const mix = (from: number[], to: number[], k: number) => from.map((value, index) => value + (to[index] - value) * k);

export function poseFrog(frog: THREE.Group, pose: FrogPose): void {
  const { body, hind, arms, sacs } = frog.userData as { body: THREE.Group; hind: Limb[]; arms: Limb[]; sacs: THREE.Mesh[] };
  const scan = frog.userData.photo as THREE.Mesh | undefined;
  if (scan) {
    // The scan is a seated frog: it stands in only while the pose is a plain sit (possibly looking up), never while a leg is stretched or a sac is out.
    const seated = pose.ext < 0.02 && pose.crouch < 0.15 && pose.sac < 0.02;
    scan.visible = seated; body.visible = !seated;
    scan.rotation.x = -pose.look * 0.16; scan.scale.set(1 + pose.throat * 0.012, 1 + pose.throat * 0.025, 1);
  }
  const legs = mix(sitting, straight(pose.reach), smooth(pose.ext));
  for (const leg of hind) {
    leg.root.rotation.set(legs[0], pose.spread * (1 - 0.65 * smooth(pose.ext)) * leg.root.scale.x, 0); leg.mid.rotation.x = legs[1]; leg.end.rotation.x = legs[2];
  }
  const arm = pose.arm >= 0 ? mix(armSit, armTuck, pose.arm) : mix(armSit, armReach, -pose.arm);
  for (const limb of arms) { limb.root.rotation.set(arm[0], 0.28 * (1 - Math.abs(pose.arm) * 0.7) * limb.root.scale.x, 0); limb.mid.rotation.x = arm[1]; limb.end.rotation.x = arm[2]; }
  body.rotation.x = -pose.look * 0.16 + pose.crouch * 0.05; body.position.y = -pose.crouch * 0.006;
  const size = pose.sac * 0.0094;
  for (const sac of sacs) { sac.visible = size > 0.0004; sac.scale.set(size * 0.95, size * 0.9, size * 1.05); sac.position.x = (sac.userData.side as number) * (0.0145 + size * 0.45); }
  body.scale.set(1 + pose.throat * 0.012, 1 + pose.throat * 0.025, 1);
}

/** Vocal sac inflation over one croak (seconds since it began): a held swell with a puff on every pulse. */
export function sacLevel(t: number): number {
  if (t < 0 || t >= frogCallLength) return 0;
  const held = lobe(t / frogCallLength, 0.55) * 0.6, pulse = (t - frogPulseStart) / frogPulseGap, near = pulse - Math.round(pulse);
  return Math.min(1, held + 0.42 * Math.exp(-((near / 0.32) ** 2)) * (pulse > -0.4 && pulse < 6.8 ? 1 : 0) * lobe(t / frogCallLength, 0.3));
}

// --- Perches ---------------------------------------------------------------------------------------------------------

export interface FrogPerch { name: string; x: number; z: number; y: number; heading: number; entry: { x: number; z: number }; owner?: Frog; radius: number }
export interface FrogStone { x: number; z: number; radius: number; y: number; top: number; spin: number; bed: number }
export interface FrogObstacle { x: number; z: number; radius: number }

/** Flat river stones set against the banks, with their tops a hand's breadth above the water. */
export function planRiverStones(field: WaterField, zs: number[]): FrogStone[] {
  const stones: FrogStone[] = [];
  zs.forEach((z, index) => {
    const river = field.river(z), side = index % 2 ? 1 : -1, radius = 0.34 + ((index * 37) % 11) / 11 * 0.16, x = river.x + side * river.half * 0.5, level = field.surface(x, z);
    const entry = { x: x - side * (radius + 0.34), z };
    if (level === undefined || level - field.ground(x, z) < 0.22 || (field.surface(entry.x, entry.z) ?? 0) - field.ground(entry.x, entry.z) < 0.25) return;
    stones.push({ x, z, radius, y: level + 0.16 - radius * 0.42, top: level + 0.16, spin: index * 1.3, bed: field.ground(x, z) });
  });
  return stones;
}

/** Every place a frog can sit out of the water: along the pond's logs and stones, and on the river stones. */
export function planFrogPerches(field: WaterField, props: PondProps, stones: FrogStone[]): FrogPerch[] {
  const perches: FrogPerch[] = [], level = field.surface(field.pond.x, field.pond.z) ?? 0;
  props.logs.forEach((log, logIndex) => [0.2, 0.37, 0.56, 0.76].forEach((t, index) => {
    const point = log.curve.getPointAt(t), tangent = log.curve.getTangentAt(t), radius = log.radiusAt(t), at = (sign: number) => ({ x: point.x - tangent.z * sign * (radius + 0.34), z: point.z + tangent.x * sign * (radius + 0.34) });
    let side = (index + logIndex) % 2 ? -1 : 1;
    const deep = (sign: number) => (field.surface(at(sign).x, at(sign).z) ?? 0) - field.ground(at(sign).x, at(sign).z);
    if (deep(side) < 0.3 && deep(-side) > deep(side)) side = -side;
    const entry = at(side);
    perches.push({ name: `frog-log-${logIndex}-${index}`, x: point.x, z: point.z, y: point.y + radius * 0.88, heading: Math.atan2(entry.x - point.x, entry.z - point.z), entry, radius: 0.06 });
  }));
  props.stones.forEach((stone, index) => {
    const [ox, oz] = stone.radius > 0.58 ? [0.05, 0.5] : [-0.2, -0.3], dx = ox * stone.radius, dz = oz * stone.radius, length = Math.hypot(dx, dz);
    const cos = Math.cos(stone.spin), sin = Math.sin(stone.spin), x = stone.x + dx * cos + dz * sin, z = stone.z - dx * sin + dz * cos;
    const lift = 0.4725 * stone.radius * Math.sqrt(Math.max(0.3, 1 - (ox / 1.1) ** 2 - (oz / 0.88) ** 2)) - 0.175 * stone.radius;
    const outward = new THREE.Vector2(x - stone.x, z - stone.z).normalize();
    perches.push({ name: `frog-stone-${index}`, x, z, y: level + lift * 1.02, heading: Math.atan2(outward.x, outward.y), entry: { x: stone.x + outward.x * (stone.radius * 0.95 + 0.34 + length * 0), z: stone.z + outward.y * (stone.radius * 0.95 + 0.34) }, radius: 0.06 });
  });
  stones.forEach((stone, index) => {
    const river = field.river(stone.z), side = Math.sign(stone.x - river.x) || 1;
    perches.push({ name: `frog-river-${index}`, x: stone.x, z: stone.z, y: stone.top, heading: Math.atan2(-side, 0), entry: { x: stone.x - side * (stone.radius + 0.34), z: stone.z }, radius: 0.06 });
  });
  return perches;
}

export function createFrogStones(stones: FrogStone[]): THREE.Group {
  const group = new THREE.Group(); group.name = 'River stones for frogs';
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  stones.forEach((stone, stoneIndex) => {
    const geometry = new THREE.IcosahedronGeometry(stone.radius, 3), position = geometry.getAttribute('position'), colours: number[] = [], paint = new THREE.Color();
    for (let index = 0; index < position.count; index++) {
      const x = position.getX(index), y = position.getY(index), z = position.getZ(index), rough = 1 + Math.sin(x * 9.1 + z * 3.7 + stoneIndex) * 0.05 + Math.sin(y * 11 - x * 5) * 0.035;
      // The underside reaches down to the river bed, so a stone in deep water stands on it and never hangs above it.
      const below = y < 0 ? Math.max(0.42 * stone.radius, stone.y - stone.bed + 0.05) / stone.radius : 0.42;
      position.setXYZ(index, x * rough * 1.12, y * rough * (y < 0 ? below : 0.42), z * rough * 0.9);
      paint.copy(stoneTint(stoneIndex, 21.7)).offsetHSL(0, 0, Math.sin(x * 13 + z * 7 + stoneIndex) * 0.035 + (y > 0 ? 0.03 : -0.05));
      if (y > 0.2 * stone.radius && Math.sin(x * 14 + z * 9 + stoneIndex * 2) > 0.5) paint.lerp(new THREE.Color('#5f7a3c'), 0.5);
      colours.push(paint.r, paint.g, paint.b);
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3)); geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material); mesh.position.set(stone.x, stone.y, stone.z); mesh.rotation.y = stone.spin; mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh);
  });
  return group;
}

// --- Behaviour ------------------------------------------------------------------------------------------------------

type FrogState = 'sit' | 'hop' | 'jump' | 'swim' | 'rest';
type JumpEnd = 'land' | 'water' | 'perch';
interface Jump { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; t: number; duration: number; height: number; end: JumpEnd; perch?: FrogPerch; shore?: boolean }
type Goal = { kind: 'perch'; perch: FrogPerch } | { kind: 'shore'; x: number; z: number; land: { x: number; z: number }; dest?: { x: number; z: number } };
export interface Frog {
  mesh: THREE.Group; animal: AnimalInstance; index: number; seed: number; state: FrogState;
  x: number; y: number; z: number; heading: number; pitch: number; roll: number;
  /** Last heading seen by the pose and how fast the frog is turning (rad/s, smoothed): a frog turning on the spot shuffles round in little hops. */
  seenHeading?: number; spin?: number; poseAt?: number;
  home: { x: number; z: number }; habitat: 'pond' | 'river';
  jump?: Jump; goal?: Goal; perch?: FrogPerch; hopTarget?: { x: number; z: number; kind: 'water' | 'home' };
  /** True from the moment the walker came within a metre until the frog is on a perch (or back on land): it moves fast and keeps its head low. */
  panic: boolean; leaving: boolean; lastPerch?: FrogPerch; lookTarget?: number;
  timer: number; pause: number; nextCroak: number; croakAt: number; alerted: boolean;
  kick: number; ext: number; arm: number; look: number; crouch: number; breath: number; swimTime: number; rippleAt: number;
}
export interface FrogHooks {
  /** A croak goes out: loud when the frog is calling at a walker who came close. */
  cry(animal: AnimalInstance, distance: number, loud: boolean): void;
  /** The walker came within a metre and the frog is leaping for the water. */
  flee(animal: AnimalInstance): void;
}
export interface FrogOptions {
  count?: number;
  /** Dry ground where a frog may sit and hop (clear of trees, bushes and open water). */
  walkable?: (x: number, z: number) => boolean;
  /** A spot in the grass beside the pond or the river. */
  spot?: (habitat: 'pond' | 'river', random: () => number) => { x: number; z: number };
  stones?: FrogStone[];
  /** How many frogs begin out on a log or stone instead of in the grass. */
  onPerches?: number;
  /** Force every frog into one habitat, and give them no logs or stones to bask on (frogs of a mountain brook). */
  habitat?: 'pond' | 'river';
  noPerches?: boolean;
}

const pondFrogs = 11;
/** Water at least this deep (m) is swum in; anything shallower counts as the bank. */
const wet = 0.08;

export class FrogLife {
  readonly frogs: Frog[] = [];
  readonly perches: FrogPerch[];
  readonly stones: FrogStone[];
  private elapsed = 0;
  private readonly field: WaterField;
  private readonly props: PondProps;
  private readonly random: () => number;
  private readonly options: FrogOptions;
  /** Called with x, z, size whenever a frog disturbs the water. */
  disturb?: (x: number, z: number, size: number) => void;
  /** Called with a position and strength when a frog drops into the water. */
  splash?: (x: number, y: number, z: number, strength: number) => void;

  constructor(parent: THREE.Object3D, field: WaterField, random: () => number, props: PondProps, options: FrogOptions = {}) {
    this.field = field; this.random = random; this.props = props; this.options = options;
    this.stones = options.stones ?? [];
    this.perches = options.noPerches ? [] : planFrogPerches(field, props, this.stones);
    const count = options.count ?? frogPopulation;
    for (let index = 0; index < count; index++) this.spawn(parent, index);
  }

  get animals(): AnimalInstance[] { return this.frogs.map(frog => frog.animal); }
  private depth(x: number, z: number): number { const surface = this.field.surface(x, z); return surface === undefined ? 0 : surface - this.field.ground(x, z); }
  private waterY(x: number, z: number): number { return (this.field.surface(x, z) ?? 0) - 0.02; }
  private isWater(x: number, z: number): boolean { return this.depth(x, z) >= wet; }
  /** Open water too shallow to swim in counts as blocked, and so do the logs and stones. */
  private blocked(x: number, z: number): boolean {
    if (this.depth(x, z) < wet) return true;
    for (const item of this.props.obstacles) {
      if (item.x2 === undefined) { if (Math.hypot(x - item.x, z - item.z) < item.radius) return true; continue; }
      const dx = item.x2 - item.x, dz = item.z2! - item.z, t = THREE.MathUtils.clamp(((x - item.x) * dx + (z - item.z) * dz) / (dx * dx + dz * dz), 0, 1);
      if (Math.hypot(x - (item.x + dx * t), z - (item.z + dz * t)) < item.radius) return true;
    }
    return this.stones.some(stone => Math.hypot(x - stone.x, z - stone.z) < stone.radius * 0.95);
  }
  /** Dry point clear of logs and stones. */
  private clearOfProps(x: number, z: number): boolean {
    return !this.stones.some(stone => Math.hypot(x - stone.x, z - stone.z) < stone.radius * 0.95) && !this.props.obstacles.some(item => item.x2 === undefined && Math.hypot(x - item.x, z - item.z) < item.radius);
  }
  private landOk(x: number, z: number): boolean {
    if (this.depth(x, z) >= wet) return false;
    return this.options.walkable ? this.options.walkable(x, z) : true;
  }

  private spawn(parent: THREE.Object3D, index: number): void {
    const mesh = createFrog(); mesh.rotation.order = 'YXZ'; parent.add(mesh); mesh.userData.animalKind = 'frog';
    const animal: AnimalInstance = { kind: 'frog', mesh, mood: 'idle', direction: new THREE.Vector3(0, 0, 1), phase: this.random() * 6, home: new THREE.Vector3() };
    const habitat = this.options.habitat ?? (index < pondFrogs ? 'pond' : 'river');
    const frog: Frog = {
      mesh, animal, index, seed: this.random() * 100, state: 'sit', x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0, home: { x: 0, z: 0 }, habitat,
      panic: false, leaving: false, timer: 0, pause: 0, nextCroak: 0, croakAt: -99, alerted: false, kick: 0, ext: 0, arm: 0, look: 0, crouch: 0, breath: 0, swimTime: 0, rippleAt: 0,
    };
    this.frogs.push(frog);
    this.settle(frog);
  }

  /** Puts a frog in its starting place: most sit in the grass by the water, a few are already out on a log or stone. */
  private settle(frog: Frog): void {
    if (frog.perch) { frog.perch.owner = undefined; frog.perch = undefined; }
    let spot = this.options.spot?.(frog.habitat, this.random) ?? { x: this.field.pond.x + (this.random() - 0.5) * 36, z: this.field.pond.z + 14 };
    for (let attempt = 0; attempt < 60; attempt++) {
      if (this.landOk(spot.x, spot.z) && this.frogs.every(other => other === frog || other.index > frog.index || Math.hypot(other.x - spot.x, other.z - spot.z) > 0.9)) break;
      spot = this.options.spot?.(frog.habitat, this.random) ?? spot;
    }
    Object.assign(frog, {
      state: 'sit', x: spot.x, z: spot.z, y: this.field.ground(spot.x, spot.z), heading: this.random() * Math.PI * 2, pitch: 0, roll: 0, home: { ...spot }, jump: undefined, goal: undefined, hopTarget: undefined,
      panic: false, leaving: false, timer: 4 + this.random() * 22, pause: 0, nextCroak: 1 + this.random() * 14, croakAt: -99, alerted: false, kick: 0, ext: 0, arm: 0, look: 0, crouch: 0, swimTime: 0,
    });
    Object.assign(frog.animal, { mood: 'idle', warning: undefined });
    const wanted = this.options.onPerches ?? 5, onPerch = frog.index < Math.ceil(wanted / 2) ? frog.index : frog.index >= pondFrogs && frog.index < pondFrogs + Math.floor(wanted / 2) ? frog.index - pondFrogs + 3 : -1;
    if (onPerch >= 0) {
      const mine = this.perches.filter(perch => frog.habitat === 'pond' ? !perch.name.startsWith('frog-river') : perch.name.startsWith('frog-river'));
      const perch = mine.filter(candidate => !candidate.owner)[(onPerch * 5 + 2) % Math.max(1, mine.filter(candidate => !candidate.owner).length)];
      if (perch) this.land(frog, perch, true);
    }
    frog.animal.home.set(frog.x, frog.y, frog.z);
    frog.mesh.userData.callAt = undefined;
    this.pose(frog);
  }

  reset(): void {
    for (const perch of this.perches) perch.owner = undefined;
    for (const frog of this.frogs) this.settle(frog);
  }

  private land(frog: Frog, perch: FrogPerch, settleNow: boolean): void {
    perch.owner = frog; frog.perch = perch; frog.state = 'rest'; frog.jump = undefined; frog.goal = undefined; frog.panic = false; frog.leaving = false;
    frog.x = perch.x; frog.z = perch.z; frog.y = perch.y; frog.ext = 0; frog.arm = 0;
    frog.heading = perch.heading + (this.random() - 0.5) * 1.1; frog.timer = 20 + this.random() * 35; frog.alerted = false; frog.lookTarget = undefined; frog.animal.mood = 'idle';
    frog.nextCroak = this.elapsed + (settleNow ? 1 + this.random() * 6 : 1.2 + this.random() * 2.5);
  }

  // --- Update ---------------------------------------------------------------------------------------------------

  update(delta: number, viewer: THREE.Vector3, hooks?: FrogHooks): void {
    delta = Math.min(delta, 0.05); if (delta <= 0) return;
    this.elapsed += delta;
    for (const frog of this.frogs) {
      const distance = Math.hypot(viewer.x - frog.x, viewer.z - frog.z);
      switch (frog.state) {
        case 'sit': this.sit(frog, delta, distance, viewer, hooks); break;
        case 'rest': this.rest(frog, delta, distance, viewer, hooks); break;
        case 'hop': this.hop(frog, delta); break;
        case 'jump': this.fly(frog, delta); break;
        case 'swim': this.swim(frog, delta); break;
      }
      frog.animal.home.set(frog.x, frog.y, frog.z);
      this.pose(frog);
    }
  }

  /** Watches the walker. True when the frog took off. */
  private attend(frog: Frog, delta: number, distance: number, viewer: THREE.Vector3, hooks?: FrogHooks): boolean {
    const { animal } = frog;
    if (distance < frogFleeDistance) { animal.mood = 'fleeing'; hooks?.flee(animal); frog.alerted = false; this.takeFlight(frog, viewer); return true; }
    const alert = distance < frogAlertDistance || (frog.alerted && distance < frogSafeDistance);
    if (alert) {
      // A walker is near: croak loudly right away (each frog a moment apart) and keep looking at them.
      if (!frog.alerted) { frog.alerted = true; animal.mood = 'alert'; frog.nextCroak = this.elapsed + this.random() * 0.45; }
      const wanted = Math.atan2(viewer.x - frog.x, viewer.z - frog.z) + viewerFacingOffset(frog.index, frog.seed), difference = angleDifference(wanted, frog.heading);
      frog.heading += Math.sign(difference) * Math.min(Math.abs(difference), delta * 2.4);
    } else if (frog.alerted) { frog.alerted = false; animal.mood = 'idle'; frog.nextCroak = this.elapsed + 2 + this.random() * 6; }
    frog.look += ((frog.alerted ? 1 : 0) - frog.look) * Math.min(1, delta * 6);
    if (this.elapsed >= frog.nextCroak && this.elapsed - frog.croakAt > frogCallLength) {
      frog.croakAt = this.elapsed; frog.mesh.userData.callAt = this.elapsed;
      hooks?.cry(animal, distance, frog.alerted);
      frog.nextCroak = this.elapsed + (frog.alerted ? 3.2 + this.random() * 2.6 : frog.state === 'rest' ? 3.5 + this.random() * 7 : 7 + this.random() * 20);
    }
    return false;
  }

  private sit(frog: Frog, delta: number, distance: number, viewer: THREE.Vector3, hooks?: FrogHooks): void {
    frog.ext += (0 - frog.ext) * Math.min(1, delta * 10); frog.arm += (0 - frog.arm) * Math.min(1, delta * 10); frog.crouch += (0 - frog.crouch) * Math.min(1, delta * 8);
    if (this.attend(frog, delta, distance, viewer, hooks)) return;
    frog.breath += delta;
    if (frog.alerted || this.elapsed - frog.croakAt < frogCallLength) return;
    this.glance(frog, delta);
    frog.timer -= delta;
    if (frog.timer > 0) return;
    // Never still for long: shift over the grass, turn about, and now and then take a swim.
    frog.timer = 2.5 + this.random() * 6;
    const roll = this.random();
    if (roll < 0.1) {
      const water = this.findWater(frog.x, frog.z);
      if (water) { frog.hopTarget = { x: water.x, z: water.z, kind: 'water' }; frog.leaving = true; frog.state = 'hop'; frog.pause = 0.4; return; }
    }
    if (roll < 0.3) { frog.lookTarget = frog.heading + (this.random() - 0.5) * 2.6; return; }
    for (let attempt = 0; attempt < 8; attempt++) {
      const angle = this.random() * Math.PI * 2, reach = 0.25 + this.random() * 0.5, x = frog.x + Math.sin(angle) * reach, z = frog.z + Math.cos(angle) * reach;
      if (Math.hypot(x - frog.home.x, z - frog.home.z) > 3.5 || !this.landOk(x, z) || !this.landOk(frog.x + Math.sin(angle) * reach * 0.5, frog.z + Math.cos(angle) * reach * 0.5)) continue;
      frog.hopTarget = { x, z, kind: 'home' }; frog.state = 'hop'; frog.pause = 0.2 + this.random() * 0.3; return;
    }
  }

  /** Turns the head slowly toward a spot it has picked to look at. */
  private glance(frog: Frog, delta: number): void {
    if (frog.lookTarget === undefined) return;
    const difference = angleDifference(frog.lookTarget, frog.heading);
    if (Math.abs(difference) < 0.03) { frog.lookTarget = undefined; return; }
    frog.heading += Math.sign(difference) * Math.min(Math.abs(difference), delta * 2.2);
  }

  private rest(frog: Frog, delta: number, distance: number, viewer: THREE.Vector3, hooks?: FrogHooks): void {
    frog.ext += (0 - frog.ext) * Math.min(1, delta * 10); frog.arm += (0 - frog.arm) * Math.min(1, delta * 10); frog.crouch += (0 - frog.crouch) * Math.min(1, delta * 8);
    if (this.attend(frog, delta, distance, viewer, hooks)) return;
    frog.breath += delta;
    if (!frog.alerted) {
      frog.timer -= delta; this.glance(frog, delta);
      if (frog.lookTarget === undefined && this.random() < delta * 0.25) frog.lookTarget = frog.heading + (this.random() - 0.5) * 2;
    }
    if (frog.timer <= 0 && this.elapsed - frog.croakAt > frogCallLength) { frog.leaving = true; this.dropIntoWater(frog); }
  }

  /** The walker came within a metre. */
  private takeFlight(frog: Frog, viewer: THREE.Vector3): void {
    frog.panic = true;
    if (frog.state === 'rest') { this.dropIntoWater(frog); return; }
    const entry = this.findWater(frog.x, frog.z, viewer);
    if (entry) frog.hopTarget = { x: entry.x, z: entry.z, kind: 'water' };
    else {
      // No water in reach: scramble a few metres straight away from the walker.
      const away = Math.atan2(frog.x - viewer.x, frog.z - viewer.z);
      frog.hopTarget = { x: frog.x + Math.sin(away) * 3.5, z: frog.z + Math.cos(away) * 3.5, kind: 'home' };
    }
    frog.state = 'hop'; frog.pause = 0; frog.ext = 0;
  }

  /** From a log or stone straight into the water at its entry point. */
  private dropIntoWater(frog: Frog): void {
    const perch = frog.perch!;
    perch.owner = undefined; frog.perch = undefined; frog.lastPerch = perch;
    this.startJump(frog, perch.entry.x, perch.entry.z, 'water', { duration: 0.42, height: 0.12 });
  }

  /** The first stretch of water in the nearest direction (the walker's side counts against a direction): the water point and the last dry point before it. */
  private findWater(x: number, z: number, viewer?: THREE.Vector3): { x: number; z: number; land: { x: number; z: number } } | undefined {
    let best: { x: number; z: number; land: { x: number; z: number } } | undefined, bestScore = Infinity;
    const away = viewer ? new THREE.Vector2(viewer.x - x, viewer.z - z).normalize() : undefined;
    for (let direction = 0; direction < 28; direction++) {
      const angle = direction / 28 * Math.PI * 2, dx = Math.sin(angle), dz = Math.cos(angle);
      let last = { x, z };
      for (let radius = 0.4; radius <= 10; radius += 0.3) {
        const px = x + dx * radius, pz = z + dz * radius;
        if (this.isWater(px, pz) && !this.blocked(px + dx * 0.3, pz + dz * 0.3)) {
          const score = radius + (away ? Math.max(0, dx * away.x + dz * away.y) * 6 : 0);
          if (score < bestScore) { bestScore = score; best = { x: px + dx * 0.15, z: pz + dz * 0.15, land: last }; }
          break;
        }
        if (!this.landOk(px, pz)) break;
        last = { x: px, z: pz };
      }
    }
    return best;
  }

  private startJump(frog: Frog, x: number, z: number, end: JumpEnd, options: { duration?: number; height?: number; perch?: FrogPerch; y?: number; shore?: boolean } = {}): void {
    const reach = Math.hypot(x - frog.x, z - frog.z), y1 = options.y ?? (end === 'water' ? this.waterY(x, z) : this.field.ground(x, z));
    frog.jump = {
      x0: frog.x, y0: frog.y, z0: frog.z, x1: x, y1, z1: z, t: 0, end, perch: options.perch, shore: options.shore,
      duration: options.duration ?? 0.26 + reach * 0.2, height: options.height ?? 0.06 + reach * 0.16,
    };
    frog.state = 'jump';
    if (reach > 0.02) frog.heading = Math.atan2(x - frog.x, z - frog.z);
  }

  /** Crouch, then spring toward the target. */
  private hop(frog: Frog, delta: number): void {
    const target = frog.hopTarget!;
    frog.ext += (0 - frog.ext) * Math.min(1, delta * 14); frog.arm += (0 - frog.arm) * Math.min(1, delta * 10);
    const dx = target.x - frog.x, dz = target.z - frog.z, distance = Math.hypot(dx, dz), bearing = Math.atan2(dx, dz);
    if (target.kind === 'home' && distance < 0.3) { this.settleDown(frog); return; }
    frog.pause -= delta;
    frog.crouch += (Math.min(1, frog.pause > 0 ? 0.8 : 0.4) - frog.crouch) * Math.min(1, delta * 10);
    const difference = angleDifference(bearing, frog.heading);
    frog.heading += Math.sign(difference) * Math.min(Math.abs(difference), delta * (frog.panic ? 12 : 5));
    if (frog.pause > 0 || Math.abs(difference) > 0.5) return;
    const calm = !frog.panic, length = calm ? (distance > 2 ? 0.4 + this.random() * 0.2 : 0.2 + this.random() * 0.15) : 0.5 + this.random() * 0.25;
    let aim = Math.min(length, distance);
    // The last leap before the water carries the frog well in.
    const intoWater = target.kind === 'water' && distance <= length + 0.15;
    if (intoWater) aim = distance + 0.3;
    for (const turn of [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3]) {
      const angle = bearing + turn, x = frog.x + Math.sin(angle) * aim, z = frog.z + Math.cos(angle) * aim;
      const water = this.isWater(x, z);
      if (water && !(target.kind === 'water' && distance < length + 1)) continue;
      // Heading for the water, a frog may cross the bare strip along the shore even where it would not choose to sit.
      if (!water && !this.landOk(x, z) && !(target.kind === 'water' && this.depth(x, z) < wet && this.clearOfProps(x, z))) continue;
      this.startJump(frog, x, z, water ? 'water' : 'land', { duration: 0.24 + aim * 0.2, height: 0.05 + aim * 0.15 });
      return;
    }
    // Boxed in by trees and bushes: leap in place toward the target and try again.
    frog.pause = 0.25;
    if ((frog.swimTime += 0.25) > 1) { frog.swimTime = 0; this.settleDown(frog); }
  }

  private settleDown(frog: Frog): void {
    frog.state = 'sit'; frog.hopTarget = undefined; frog.panic = false; frog.animal.mood = 'idle'; frog.timer = 5 + this.random() * 20; frog.swimTime = 0;
    frog.nextCroak = Math.max(frog.nextCroak, this.elapsed + 1 + this.random() * 4);
  }

  private fly(frog: Frog, delta: number): void {
    const jump = frog.jump!;
    jump.t = Math.min(1, jump.t + delta / jump.duration);
    const u = jump.t, k = u;
    frog.x = jump.x0 + (jump.x1 - jump.x0) * k; frog.z = jump.z0 + (jump.z1 - jump.z0) * k;
    frog.y = jump.y0 + (jump.y1 - jump.y0) * k + 4 * jump.height * u * (1 - u);
    const along = Math.hypot(jump.x1 - jump.x0, jump.z1 - jump.z0), rise = (jump.y1 - jump.y0) + 4 * jump.height * (1 - 2 * u);
    frog.pitch = -Math.atan2(rise, Math.max(0.2, along)) * 0.9;
    frog.ext = u < 0.18 ? smooth(u / 0.18) * 0.85 : u < 0.72 ? 0.85 : 0.85 - 0.6 * smooth((u - 0.72) / 0.28);
    frog.arm = u < 0.12 ? 0 : u < 0.55 ? 1 : u < 0.75 ? 1 - 2 * smooth((u - 0.55) / 0.2) : -1 + smooth((u - 0.75) / 0.25);
    frog.crouch = 0;
    if (jump.t < 1) return;
    frog.pitch = 0; frog.x = jump.x1; frog.z = jump.z1; frog.y = jump.y1; frog.jump = undefined;
    if (jump.end === 'perch') { this.land(frog, jump.perch!, false); return; }
    if (jump.end === 'water') {
      frog.state = 'swim'; frog.kick = 0.45; frog.swimTime = 0; frog.ext = 0.4; frog.arm = 1; frog.rippleAt = -1;
      this.disturb?.(frog.x, frog.z, 0.55); this.splash?.(frog.x, frog.y, frog.z, 0.22);
      this.chooseGoal(frog);
      return;
    }
    // Landed on the bank, or in shallows too thin to swim in: there the water still takes the hop with a ring and a little spray.
    if (this.depth(frog.x, frog.z) > 0.005) { this.disturb?.(frog.x, frog.z, 0.4); this.splash?.(frog.x, this.waterY(frog.x, frog.z) + 0.02, frog.z, 0.12); }
    if (frog.hopTarget) { frog.state = 'hop'; frog.pause = frog.panic ? 0.02 + this.random() * 0.06 : 0.35 + this.random() * 0.7; return; }
    this.settleDown(frog);
  }

  /** In the water: head for a free log or stone with a clear swim to it, or else for the bank. */
  private chooseGoal(frog: Frog): void {
    // A frog that was startled, or finished resting, never goes back to where it sat: it picks another log or stone, or another stretch of bank.
    const wantPerch = !frog.leaving || this.random() < 0.5;
    if (wantPerch) {
      const candidates = this.perches.filter(perch => !perch.owner && perch !== frog.lastPerch && Math.hypot(perch.entry.x - frog.x, perch.entry.z - frog.z) < 40 && this.swimClear(frog.x, frog.z, perch.entry.x, perch.entry.z));
      candidates.sort((a, b) => Math.hypot(a.entry.x - frog.x, a.entry.z - frog.z) - Math.hypot(b.entry.x - frog.x, b.entry.z - frog.z));
      const pick = candidates[Math.min(candidates.length - 1, Math.floor(this.random() * this.random() * 3))];
      if (pick) { pick.owner = frog; frog.perch = pick; frog.goal = { kind: 'perch', perch: pick }; return; }
    }
    for (let attempt = 0; attempt < 10; attempt++) {
      const dest = this.options.spot?.(frog.habitat, this.random);
      if (!dest || Math.hypot(dest.x - frog.home.x, dest.z - frog.home.z) < 6 || Math.hypot(dest.x - frog.x, dest.z - frog.z) > 45) continue;
      const bank = this.findWater(dest.x, dest.z);
      if (bank && this.swimClear(frog.x, frog.z, bank.x, bank.z)) { frog.goal = { kind: 'shore', x: bank.x, z: bank.z, land: bank.land, dest }; return; }
    }
    const near = this.nearestShore(frog);
    frog.goal = near ? { kind: 'shore', x: near.x, z: near.z, land: near.land } : undefined;
  }

  /** The nearest bank seen from open water. */
  private nearestShore(frog: Frog): { x: number; z: number; land: { x: number; z: number } } | undefined {
    let best: { x: number; z: number; land: { x: number; z: number } } | undefined, bestDistance = Infinity;
    for (let direction = 0; direction < 24; direction++) {
      const angle = direction / 24 * Math.PI * 2, dx = Math.sin(angle), dz = Math.cos(angle);
      for (let radius = 0.4; radius <= 14; radius += 0.3) {
        const x = frog.x + dx * radius, z = frog.z + dz * radius;
        if (this.depth(x, z) < wet) {
          const landX = x + dx * 0.5, landZ = z + dz * 0.5;
          if (radius > 0.7 && this.landOk(landX, landZ) && radius < bestDistance && this.swimClear(frog.x, frog.z, x - dx * 0.4, z - dz * 0.4)) { bestDistance = radius; best = { x: x - dx * 0.4, z: z - dz * 0.4, land: { x: landX, z: landZ } }; }
          break;
        }
      }
    }
    return best;
  }

  private swimClear(x0: number, z0: number, x1: number, z1: number): boolean {
    const steps = Math.max(2, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.3));
    for (let step = 1; step < steps; step++) { const t = step / steps; if (this.blocked(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t)) return false; }
    return true;
  }

  /** Breaststroke: a quick double kick, then a glide with the legs trailing. */
  private swim(frog: Frog, delta: number): void {
    frog.swimTime += delta;
    frog.kick += delta / (frog.panic ? 0.7 : 1.0);
    const phase = frog.kick % 1, power = Math.exp(-(((phase - 0.55) / 0.13) ** 2));
    const goal = frog.goal;
    let tx = frog.x + Math.sin(frog.heading), tz = frog.z + Math.cos(frog.heading);
    if (goal?.kind === 'perch') { tx = goal.perch.entry.x; tz = goal.perch.entry.z; } else if (goal?.kind === 'shore') { tx = goal.x; tz = goal.z; }
    const dx = tx - frog.x, dz = tz - frog.z, distance = Math.hypot(dx, dz);
    let wanted = Math.atan2(dx, dz);
    const ahead = (angle: number, far: number) => this.blocked(frog.x + Math.sin(frog.heading + angle) * far, frog.z + Math.cos(frog.heading + angle) * far);
    if (ahead(0, 0.3) && distance > 0.5) wanted = frog.heading + (ahead(-0.8, 0.35) ? 1.2 : ahead(0.8, 0.35) ? -1.2 : (Math.sin(frog.seed + this.elapsed) > 0 ? 1 : -1));
    const difference = angleDifference(wanted, frog.heading), steer = frog.panic ? 3.4 : 2.4;
    frog.heading += Math.sign(difference) * Math.min(Math.abs(difference), delta * steer * (0.4 + power));
    const speed = (frog.panic ? 1.05 : 0.65) * (0.12 + 1.9 * power);
    const step = Math.min(speed * delta, distance), nx = frog.x + Math.sin(frog.heading) * step, nz = frog.z + Math.cos(frog.heading) * step;
    if (!this.blocked(nx, nz) || distance < 0.4) { frog.x = nx; frog.z = nz; }
    const bob = Math.sin(this.elapsed * 2.1 + frog.seed) * 0.0025;
    frog.y += (this.waterY(frog.x, frog.z) + bob - frog.y) * Math.min(1, delta * 10);
    frog.roll = Math.sin(frog.kick * Math.PI * 2) * 0.05; frog.pitch = (0.04 - power * 0.06);
    // Legs fold up, drive back and trail, in step with the kick.
    frog.ext = phase < 0.4 ? 1 - smooth(phase / 0.4) * 0.95 : phase < 0.62 ? 0.05 + 0.95 * smooth((phase - 0.4) / 0.22) : 1;
    frog.arm = 1; frog.crouch = 0; frog.look = 1;
    if (phase > 0.5 && frog.rippleAt !== Math.floor(frog.kick)) { frog.rippleAt = Math.floor(frog.kick); this.disturb?.(frog.x - Math.sin(frog.heading) * 0.05, frog.z - Math.cos(frog.heading) * 0.05, 0.2); }
    if (distance < 0.14 && goal) { this.arrive(frog, goal); return; }
    if (frog.swimTime > 90) this.arriveAnywhere(frog);
  }

  private arrive(frog: Frog, goal: Goal): void {
    frog.look = 0;
    if (goal.kind === 'perch') {
      const perch = goal.perch;
      this.startJump(frog, perch.x, perch.z, 'perch', { perch, y: perch.y, duration: 0.52, height: Math.max(0.12, perch.y - frog.y) + 0.1 });
    } else {
      const land = goal.land;
      // The new bank becomes the frog's place; it hops the rest of the way there over the grass.
      frog.home = goal.dest ? { ...goal.dest } : { x: land.x, z: land.z };
      frog.hopTarget = { x: frog.home.x, z: frog.home.z, kind: 'home' };
      this.startJump(frog, land.x, land.z, 'land', { duration: 0.4, height: 0.12, shore: true });
    }
  }

  /** A frog that cannot get where it was going climbs out where it is. */
  private arriveAnywhere(frog: Frog): void {
    const shore = this.nearestShore(frog);
    frog.swimTime = 0;
    if (shore) this.arrive(frog, { kind: 'shore', x: shore.x, z: shore.z, land: shore.land });
  }

  // --- Look ------------------------------------------------------------------------------------------------------

  private pose(frog: Frog): void {
    const { mesh } = frog, t = this.elapsed + frog.seed, call = this.elapsed - frog.croakAt;
    const swimming = frog.state === 'swim', airborne = frog.state === 'jump';
    // Turning on the spot: a sitting frog shuffles round in small hops, rocking from one hand to the other, instead of swivelling like a statue.
    const step = Math.min(0.1, Math.max(1e-3, this.elapsed - (frog.poseAt ?? this.elapsed - 1 / 60)));
    frog.poseAt = this.elapsed;
    frog.spin = (frog.spin ?? 0) + ((frog.seenHeading === undefined ? 0 : angleDifference(frog.heading, frog.seenHeading) / step) - (frog.spin ?? 0)) * Math.min(1, step * 10); frog.seenHeading = frog.heading;
    const shuffling = !swimming && !airborne && (frog.state === 'rest' || frog.state === 'sit') ? Math.min(1, Math.max(0, (Math.abs(frog.spin) - 0.3) / 0.8)) : 0, beat = this.elapsed * 9 + frog.seed;
    mesh.position.set(frog.x, frog.y + Math.abs(Math.sin(beat)) * 0.012 * shuffling, frog.z);
    mesh.rotation.set(frog.pitch - Math.max(0, Math.sin(beat)) * 0.08 * shuffling, frog.heading, frog.roll + Math.sin(beat) * 0.07 * shuffling * Math.sign(frog.spin));
    const calling = call >= 0 && call < frogCallLength;
    const quiet = !swimming && !airborne;
    poseFrog(mesh, {
      ext: frog.ext, reach: swimming ? 2.75 : airborne ? 1.85 : 2.25, arm: frog.arm, spread: swimming ? 0.55 : 0.42, look: frog.look + (calling ? 0.35 : 0), crouch: frog.crouch + (quiet ? Math.sin(t * 1.7) * 0.03 : 0),
      sac: calling ? sacLevel(call) : 0, throat: quiet ? 0.5 + 0.5 * Math.sin(t * 5.2) : 0.3,
    });
  }
}

/** Cry volume factor for a frog calling at an approaching walker. */
export const frogLoudness = 2.6;
