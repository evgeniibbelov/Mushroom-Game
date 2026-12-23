import * as THREE from 'three';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/**
 * The noble crayfish (Astacus astacus) assembled joint by joint from the parts built in Blender (`scripts/blender/crayfish/build.py`,
 * `public/assets/wildlife/crayfish.glb`). Body frame: +z toward the head, +y up, the origin on the ground under the middle of the
 * carapace; a full-grown animal of scale 1 is about 15.5 cm from the rostrum to the tail fan.
 *
 * The rig is posed every frame by `poseCrayfish` from a handful of numbers (where the feet are, how far the claws are raised or
 * reaching, how much the abdomen is curled), so the behaviour code never touches the joints. The eight walking legs are placed by
 * a two-bone solver on feet the behaviour code puts on the ground, so they never slide or float.
 */
export const CRAYFISH_URL = '/assets/wildlife/crayfish.glb';

const partNames = ['carapace', 'abdomen1', 'abdomen2', 'abdomen3', 'abdomen4', 'abdomen5', 'abdomen6', 'telson', 'uropod_in', 'uropod_out', 'ch_base', 'ch_merus', 'ch_carpus', 'ch_hand',
  'ch_dactyl', 'leg_upper', 'leg_lower', 'leg_lower_chela', 'ant_base', 'ant_flag', 'antennule', 'eye_stalk', 'eye_ball', 'mxp'] as const;
type PartName = typeof partNames[number];
let parts: Partial<Record<PartName, THREE.BufferGeometry>> | undefined;
let eyeMaterial: THREE.Material | undefined;

export const crayfishModelLoaded = (): boolean => !!parts;

export async function loadCrayfishModel(loader: GLTFLoader): Promise<void> {
  try {
    const gltf = await loader.loadAsync(CRAYFISH_URL);
    const found: Partial<Record<PartName, THREE.BufferGeometry>> = {};
    gltf.scene.traverse(object => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      const name = (mesh.name || mesh.parent?.name || '') as PartName;
      if (!partNames.includes(name)) return;
      found[name] = mesh.geometry;
      if (name === 'eye_ball') eyeMaterial = new THREE.MeshPhysicalMaterial({ color: '#050506', roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.05 });
    });
    if (partNames.every(name => found[name])) parts = found;
  } catch { /* no crayfish */ }
}

/** The shell's fine granulation, painted once: a bump map of tiny tubercles and pits laid over the parts' own UVs (u round the part, v one unit per centimetre). */
let shellBump: THREE.Texture | undefined;
function granules(): THREE.Texture | undefined {
  if (shellBump || typeof document === 'undefined') return shellBump;
  const size = 256, canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  const paint = canvas.getContext('2d')!; paint.fillStyle = '#808080'; paint.fillRect(0, 0, size, size);
  let seed = 91; const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let index = 0; index < 900; index++) {
    const x = random() * size, y = random() * size, radius = 1.2 + random() * 3.2, light = random() < 0.8;
    const gradient = paint.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, light ? 'rgba(255,255,255,0.55)' : 'rgba(0,0,0,0.45)'); gradient.addColorStop(1, 'rgba(128,128,128,0)');
    paint.fillStyle = gradient;
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) { paint.beginPath(); paint.arc(x + dx, y + dy, radius, 0, Math.PI * 2); paint.fill(); }
  }
  shellBump = new THREE.CanvasTexture(canvas); shellBump.wrapS = shellBump.wrapT = THREE.RepeatWrapping; shellBump.repeat.set(9, 0.9);
  return shellBump;
}

/** One walking leg: the coxa turns it round the body's vertical, the merus rises from the body and the distal part drops to the foot. */
export interface CrayfishLeg { side: 1 | -1; pair: number; socket: THREE.Vector3; upper: number; lower: number; root: THREE.Group; knee: THREE.Group; upperMesh: THREE.Mesh; lowerMesh: THREE.Mesh }
export interface CrayfishClaw { side: 1 | -1; mirror: THREE.Group; base: THREE.Group; merus: THREE.Group; carpus: THREE.Group; hand: THREE.Group; dactyl: THREE.Group }
export interface CrayfishAntenna { side: 1 | -1; base: THREE.Group; segments: THREE.Group[] }
export interface CrayfishRig {
  root: THREE.Group;
  /** Lifted and pitched for the threat display; everything but the feet follows it. */
  body: THREE.Group;
  abdomen: THREE.Group[];
  telson: THREE.Group; uropods: { group: THREE.Group; side: 1 | -1; outer: boolean }[];
  legs: CrayfishLeg[]; claws: CrayfishClaw[]; antennae: CrayfishAntenna[]; antennules: THREE.Group[]; eyes: THREE.Group[]; mouth: THREE.Group[];
  /** Body length in metres (rostrum to tail fan) and how big the claws are for that body. */
  length: number; clawScale: number;
  material: THREE.MeshPhysicalMaterial;
}

/** Leg sockets (body frame, right side), the upper and lower lengths, and where each foot rests: its bearing from straight ahead and reach. */
export const legPlan = [
  { z: 0.0165, upper: 0.0165, lower: 0.0195, bearing: 0.75, reach: 0.028 },
  { z: 0.0100, upper: 0.0180, lower: 0.0210, bearing: 1.15, reach: 0.031 },
  { z: 0.0035, upper: 0.0180, lower: 0.0205, bearing: 1.75, reach: 0.031 },
  { z: -0.0035, upper: 0.0172, lower: 0.0195, bearing: 2.35, reach: 0.028 },
];
const legSocketX = 0.0088, legSocketY = 0.0125;
const abdomenLengths = [0.0080, 0.0100, 0.0096, 0.0092, 0.0088, 0.0094];
const flagellumSegments = 10, flagellumLength = 0.108;

const mesh = (geometry: THREE.BufferGeometry, material: THREE.Material) => { const m = new THREE.Mesh(geometry, material); m.castShadow = true; m.receiveShadow = true; return m; };
const pivot = (name: string, x = 0, y = 0, z = 0) => { const group = new THREE.Group(); group.name = name; group.position.set(x, y, z); return group; };

/** A crayfish rig; `scale` 1 is a 15.5 cm adult, `tint` shifts its colour (some are more olive, some more reddish). */
export function createCrayfish(scale: number, tint: THREE.Color, clawBoost = 1): CrayfishRig | undefined {
  if (!parts) return undefined;
  const p = parts as Record<PartName, THREE.BufferGeometry>;
  const material = new THREE.MeshPhysicalMaterial({ color: tint, vertexColors: true, roughness: 0.52, clearcoat: 0.35, clearcoatRoughness: 0.42, bumpMap: granules() ?? null, bumpScale: 0.6 });
  const root = new THREE.Group(); root.name = 'Crayfish'; root.rotation.order = 'YXZ'; root.scale.setScalar(scale);
  const body = pivot('body'); root.add(body);
  body.add(mesh(p.carapace, material));

  // Abdomen: six hinged segments, then the tail fan.
  const abdomen: THREE.Group[] = [];
  let parent: THREE.Object3D = body, hinge = new THREE.Vector3(0, 0.0333, -0.0185);
  abdomenLengths.forEach((length, index) => {
    const segment = pivot(`abdomen${index + 1}`, hinge.x, hinge.y, hinge.z);
    segment.add(mesh(p[`abdomen${index + 1}` as PartName], material));
    parent.add(segment); abdomen.push(segment); parent = segment; hinge = new THREE.Vector3(0, -0.0002, -length);
  });
  const telson = pivot('telson', 0, -0.0010, -abdomenLengths[5] + 0.0006); telson.add(mesh(p.telson, material)); parent.add(telson);
  const uropods: CrayfishRig['uropods'] = [];
  for (const side of [-1, 1] as const) for (const outer of [false, true]) {
    const group = pivot('uropod', side * (outer ? 0.0060 : 0.0034), -0.0012, -abdomenLengths[5] + 0.0012);
    group.add(mesh(p[outer ? 'uropod_out' : 'uropod_in'], material)); parent.add(group); uropods.push({ group, side, outer });
  }

  // Walking legs.
  const legs: CrayfishLeg[] = [];
  legPlan.forEach((plan, pair) => {
    for (const side of [-1, 1] as const) {
      const legRoot = pivot('leg', side * legSocketX, legSocketY, plan.z), upperMesh = mesh(p.leg_upper, material);
      upperMesh.scale.set(1, 1, plan.upper); legRoot.add(upperMesh);
      const knee = pivot('knee', 0, 0, plan.upper), lowerMesh = mesh(pair < 2 ? p.leg_lower_chela : p.leg_lower, material);
      lowerMesh.scale.set(1, 1, plan.lower / (pair < 2 ? 0.86 : 1)); knee.add(lowerMesh); legRoot.add(knee); body.add(legRoot);
      legs.push({ side, pair, socket: legRoot.position.clone(), upper: plan.upper, lower: plan.lower, root: legRoot, knee, upperMesh, lowerMesh });
    }
  });

  // Claws: the right chain is built once, the left one mirrored through its root.
  const claws: CrayfishClaw[] = [];
  for (const side of [-1, 1] as const) {
    const mirror = pivot('claw', side * 0.0098, 0.0135, 0.0262); mirror.scale.set(side * clawBoost, clawBoost, clawBoost); body.add(mirror);
    const base = pivot('ch_base'); base.rotation.order = 'YXZ'; base.add(mesh(p.ch_base, material)); mirror.add(base);
    const merus = pivot('ch_merus', 0, 0, 0.0100); merus.rotation.order = 'YXZ'; merus.add(mesh(p.ch_merus, material)); base.add(merus);
    const carpus = pivot('ch_carpus', 0, 0, 0.0230); carpus.rotation.order = 'YXZ'; carpus.add(mesh(p.ch_carpus, material)); merus.add(carpus);
    const hand = pivot('ch_hand', 0, 0, 0.0135); hand.rotation.order = 'YXZ'; hand.add(mesh(p.ch_hand, material)); carpus.add(hand);
    const dactyl = pivot('ch_dactyl', -0.0040, 0, 0.0255); dactyl.add(mesh(p.ch_dactyl, material)); hand.add(dactyl);
    claws.push({ side, mirror, base, merus, carpus, hand, dactyl });
  }

  // Antennae: the peduncle with its scale, then a whip of tapering segments.
  const antennae: CrayfishAntenna[] = [];
  for (const side of [-1, 1] as const) {
    const base = pivot('antenna', side * 0.0060, 0.0240, 0.0465); base.rotation.order = 'YXZ'; base.add(mesh(p.ant_base, material));
    if (side < 0) base.scale.x = -1;
    body.add(base);
    const segments: THREE.Group[] = [];
    let holder: THREE.Object3D = base, at = 0.0140;
    for (let index = 0; index < flagellumSegments; index++) {
      const t = index / flagellumSegments, length = flagellumLength / flagellumSegments, radius = 0.00078 * (1 - 0.72 * t);
      const segment = pivot('flagellum', 0, 0, at); segment.rotation.order = 'YXZ';
      const piece = mesh(p.ant_flag, material); piece.scale.set(radius, radius, length * 1.04); piece.castShadow = false; segment.add(piece);
      holder.add(segment); segments.push(segment); holder = segment; at = length;
    }
    antennae.push({ side, base, segments });
  }
  const antennules: THREE.Group[] = [], eyes: THREE.Group[] = [], mouth: THREE.Group[] = [];
  for (const side of [-1, 1] as const) {
    const antennule = pivot('antennule', side * 0.0021, 0.0282, 0.0490); antennule.rotation.order = 'YXZ'; antennule.add(mesh(p.antennule, material));
    if (side < 0) antennule.scale.x = -1;
    body.add(antennule); antennules.push(antennule);
    const eye = pivot('eye', side * 0.0034, 0.0300, 0.0452); eye.rotation.set(-0.3, side * 0.62, 0, 'YXZ');
    eye.add(mesh(p.eye_stalk, material), mesh(p.eye_ball, eyeMaterial!)); body.add(eye); eyes.push(eye);
    const palp = pivot('mxp', side * 0.0016, 0.0150, 0.0440); palp.rotation.order = 'YXZ'; palp.add(mesh(p.mxp, material)); body.add(palp); mouth.push(palp);
  }
  const rig: CrayfishRig = { root, body, abdomen, telson, uropods, legs, claws, antennae, antennules, eyes, mouth, length: 0.155 * scale, clawScale: clawBoost, material };
  poseCrayfish(rig, restPose(), 0);
  return rig;
}

/** How the crayfish holds itself: every number is a blend weight or an angle the behaviour code eases toward. */
export interface CrayfishPose {
  /** Each foot in the root frame (metres, unscaled body units: the rig's own size), set by the gait; undefined feet rest. */
  feet?: THREE.Vector3[];
  /** Lift of the body over its rest height (body units) and its pitch (radians, positive = head up). */
  lift: number; pitch: number;
  /** 0..1: claws raised high and spread in threat. */
  threat: number;
  /** 0..1 per claw (left, right): reaching forward along the ground; 0..1 bringing the fingers to the mouth. */
  reach: [number, number]; toMouth: [number, number];
  /** 0..1 per claw: gape of the fingers. */
  open: [number, number];
  /** Radians the claws turn to the left (+) or right as a pair, toward something. */
  clawYaw: number;
  /** Abdomen curl (radians per segment, negative curls under), and how far the tail fan is spread (0..1). */
  curl: number; fan: number;
  /** Antennae: their sweep (radians, + to the left), how far they are lifted, and a 0..1 forward point for the threat. */
  sweep: number; lift2: number; point: number;
  /** 0..1: mouthparts fluttering (eating, tasting). */
  chew: number;
}

export function restPose(): CrayfishPose {
  return { lift: 0, pitch: 0, threat: 0, reach: [0, 0], toMouth: [0, 0], open: [0.1, 0.1], clawYaw: 0, curl: -0.03, fan: 0.2, sweep: 0, lift2: 0, point: 0, chew: 0 };
}

/** Where a leg's foot rests on flat ground (root frame, body units). */
export function restFoot(leg: { side: number; pair: number }, out = new THREE.Vector3()): THREE.Vector3 {
  const plan = legPlan[leg.pair];
  return out.set(leg.side * (legSocketX + Math.sin(plan.bearing) * plan.reach), 0, plan.z + Math.cos(plan.bearing) * plan.reach);
}

/** Claw key poses (right claw; the left is mirrored): base yaw/pitch, merus yaw/pitch, carpus yaw/pitch, hand yaw/pitch/roll. */
type ClawKey = [number, number, number, number, number, number, number, number, number];
const clawRest: ClawKey = [0.5, 0.5, -0.05, -0.35, -0.5, 0.0, -0.2, 0.05, 0.1];
const clawReach: ClawKey = [0.3, 0.35, 0.05, -0.15, -0.25, 0.05, -0.1, 0.2, 0.1];
const clawThreat: ClawKey = [1.1, -0.4, -0.05, -0.4, -0.2, -0.2, 0.15, 0.3, 0.9];
const clawMouth: ClawKey = [0.7, 0.4, -0.6, -0.5, -1.2, 0.1, -0.85, -0.2, 0.4];

const scratch = new THREE.Vector3(), local = new THREE.Vector3();

/** Apply a pose; `time` drives the small idle motions (antennae flicking, mouthparts, gill-bailer twitches). */
export function poseCrayfish(rig: CrayfishRig, pose: CrayfishPose, time: number): void {
  const { body } = rig;
  body.position.set(0, pose.lift, 0);
  body.rotation.set(-pose.pitch, 0, 0);
  body.updateMatrix();
  // Legs: two-bone solve to the feet, worked in the body's frame.
  const inverse = new THREE.Matrix4().copy(body.matrix).invert();
  rig.legs.forEach((leg, index) => {
    const foot = pose.feet?.[index] ?? restFoot(leg, scratch);
    local.copy(foot).applyMatrix4(inverse).sub(leg.socket);
    const yaw = Math.atan2(local.x, local.z), horizontal = Math.hypot(local.x, local.z), vertical = local.y;
    const reach = Math.min(leg.upper + leg.lower - 1e-4, Math.max(Math.abs(leg.upper - leg.lower) + 1e-4, Math.hypot(horizontal, vertical)));
    const toFoot = Math.atan2(vertical, horizontal);
    const elbow = Math.acos(Math.min(1, Math.max(-1, (leg.upper ** 2 + reach ** 2 - leg.lower ** 2) / (2 * leg.upper * reach))));
    const upperAngle = toFoot + elbow;
    const kneeX = Math.cos(upperAngle) * leg.upper, kneeY = Math.sin(upperAngle) * leg.upper;
    const lowerAngle = Math.atan2(Math.sin(toFoot) * reach - kneeY, Math.cos(toFoot) * reach - kneeX);
    leg.root.rotation.set(-upperAngle, yaw, 0, 'YXZ');
    leg.knee.rotation.set(upperAngle - lowerAngle, 0, 0);
  });
  // Claws: blend the key poses.
  rig.claws.forEach((claw, index) => {
    const reach = pose.reach[index], mouthing = pose.toMouth[index], threat = pose.threat;
    const angle = (k: number) => clawRest[k] + (clawReach[k] - clawRest[k]) * reach + (clawMouth[k] - clawRest[k]) * mouthing + (clawThreat[k] - clawRest[k]) * threat;
    // The pair turns together toward a target: for the mirrored left claw a turn to the left is an outward turn.
    const turn = pose.clawYaw * claw.side;
    claw.base.rotation.set(angle(1), angle(0) + turn * 0.6, 0);
    claw.merus.rotation.set(angle(3), angle(2) + turn * 0.4, 0);
    claw.carpus.rotation.set(angle(5), angle(4), 0);
    claw.hand.rotation.set(angle(7), angle(6), angle(8));
    claw.dactyl.rotation.set(0, -(0.04 + pose.open[index] * 0.62), 0);
  });
  // Abdomen and tail fan.
  rig.abdomen.forEach((segment, index) => { segment.rotation.x = -pose.curl * (index === 0 ? 0.6 : 1); });
  rig.telson.rotation.x = -pose.curl * 0.8;
  for (const uropod of rig.uropods) uropod.group.rotation.set(-pose.curl * 0.8, uropod.side * (uropod.outer ? 0.32 : 0.12) * (0.5 + pose.fan), 0);
  // Antennae: a gentle curve back over the body, a sweep, flicks; pointed at the threat.
  rig.antennae.forEach((antenna, index) => {
    const side = antenna.side, wave = Math.sin(time * 1.3 + index * 2.1) * 0.12 + Math.sin(time * 3.7 + index) * 0.05;
    antenna.base.rotation.set(-0.22 - pose.lift2 * 0.3 + pose.point * 0.1, side * (0.42 - pose.point * 0.28) + pose.sweep + wave * 0.6, 0);
    antenna.segments.forEach((segment, k) => {
      const t = k / antenna.segments.length;
      // The base is mirrored on the left, so the same local turn bends either whip outward.
      const outward = (0.06 + 0.1 * t) * (1 - pose.point * 0.7);
      segment.rotation.set(0.035 + 0.03 * t - pose.point * 0.03, outward + Math.sin(time * 2.2 - k * 0.55 + index * 1.4) * 0.05 * t, 0);
    });
  });
  rig.antennules.forEach((antennule, index) => {
    const flick = Math.max(0, Math.sin(time * 6.5 + index * 1.7)) ** 6 * 0.35;
    antennule.rotation.set(-0.45 - flick, (index === 0 ? -1 : 1) * 0.12, 0);
  });
  rig.mouth.forEach((palp, index) => {
    const flutter = pose.chew * Math.sin(time * 17 + index * 1.5) * 0.35;
    palp.rotation.set(0.55 + flutter + pose.chew * 0.15, (index === 0 ? -1 : 1) * (0.15 + Math.sin(time * 9 + index) * 0.12 * pose.chew), 0);
  });
}
