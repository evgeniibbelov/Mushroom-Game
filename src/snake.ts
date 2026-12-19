import * as THREE from 'three';
import type { WaterField } from './fish';
import type { AnimalInstance } from './wildlife';
import { callDuration, callInterval } from './turtle';
import type { PondProps, TurtleHooks } from './turtle';

/**
 * Three snakes native to Germany, built in metres with the head toward +z:
 *  - grass snake (Ringelnatter, Natrix natrix): harmless water snake, olive back with black spots, yellow collar edged in black, pale belly with black checks;
 *  - smooth snake (Schlingnatter, Coronella austriaca): harmless, slender, grey-brown with paired dark spots and a dark stripe through the eye;
 *  - adder (Kreuzotter, Vipera berus): venomous, stocky, dark zigzag band down a grey-brown back, broad head with a dark V and slit pupils.
 */
export type SnakeKind = 'grass-snake' | 'smooth-snake' | 'adder' | DesertSnakeKind;
/**
 * Five desert snakes: harmless Caspian whip snake (yellow-olive, fast, rears its head to look around) and sand boa (stout, sand-coloured, buries itself),
 * and venomous Central Asian cobra (spreads its hood), sand viper Echis (sidewinds, rubs its scales with a sizzling rasp) and Halys pit viper.
 */
export type DesertSnakeKind = 'whip-snake' | 'sand-boa' | 'cobra' | 'sand-viper' | 'halys';
export const desertSnakeKinds: DesertSnakeKind[] = ['whip-snake', 'sand-boa', 'cobra', 'sand-viper', 'halys'];
export const snakeKinds: SnakeKind[] = ['grass-snake', 'smooth-snake', 'adder', ...desertSnakeKinds];
export const isSnake = (kind: string): kind is SnakeKind => (snakeKinds as string[]).includes(kind);
/** Grass snakes live at the pond; smooth snakes and adders in the forest. */
export const snakePopulation: Record<SnakeKind, number> = { 'grass-snake': 2, 'smooth-snake': 5, adder: 3, 'whip-snake': 0, 'sand-boa': 0, cobra: 0, 'sand-viper': 0, halys: 0 };
/** What lives on the desert's sand. */
export const desertSnakePopulation: Record<SnakeKind, number> = { 'grass-snake': 0, 'smooth-snake': 0, adder: 0, 'whip-snake': 3, 'sand-boa': 3, cobra: 2, 'sand-viper': 3, halys: 2 };

const RINGS = 30, SIDES = 12;
/** Number of rings along a snake body: the length `shapeBody` expects of its spine (xyz triples). */
export const snakeRings = RINGS;
const smooth = (t: number) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const angleDifference = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const clamp = THREE.MathUtils.clamp;
const colour = (hex: string) => new THREE.Color(hex);
type Paint = (s: number, length: number, angle: number, ring: number, side: number, out: THREE.Color) => void;

interface Species {
  length: [number, number]; radius: number; neck: number; tailAt: number; amp: number; lift: number; speed: number; flee: number;
  head: { scale: [number, number, number]; skin: string; lip: string; eye: string; slit: boolean; extras?: (head: THREE.Group, skin: THREE.Material) => void };
  paint: Paint;
}

const dark = colour('#15160e');
const paintGrass: Paint = (s, length, angle, ring, side, out) => {
  const top = Math.sin(angle), along = s * length;
  if (top < -0.4) { out.set('#e4ddb2'); if (top < -0.7 && (ring + side) % 2 === 0) out.lerp(colour('#25251d'), 0.85); }
  else {
    out.set('#7b8461').lerp(colour('#56603a'), smooth((top - 0.15) / 0.6));
    const flip = Math.cos(angle) > 0 ? 0 : 2.6;
    if (top > 0.15 && top < 0.85 && Math.sin(along * 72 + flip) > 0.5) out.lerp(dark, 0.85);
    if (top > -0.3 && top < 0.45 && Math.sin(along * 54 + flip * 0.5) > 0.6) out.lerp(dark, 0.9);
    if (s > 0.05 && s <= 0.1) out.lerp(colour('#ebd135'), 0.95); else if (s > 0.1 && s < 0.155) out.lerp(colour('#111110'), 0.97);
  }
  if (s > 0.85) out.lerp(colour('#3b4130'), (s - 0.85) * 4);
};
const paintSmooth: Paint = (s, length, angle, ring, side, out) => {
  const top = Math.sin(angle), along = s * length;
  if (top < -0.4) { out.set('#c9a487'); if (Math.sin(along * 90 + side * 2) > 0.4) out.lerp(colour('#6b5a50'), 0.55); }
  else {
    out.set('#9a8266').lerp(colour('#8a6a48'), smooth((top - 0.2) / 0.6));
    const flip = Math.cos(angle) > 0 ? 0 : 1.2;
    if (top > 0.45 && top < 0.97 && Math.sin(along * 85 + flip) > 0.55) out.lerp(colour('#3f2c1e'), 0.85);
    if (top > -0.2 && top < 0.3 && Math.sin(along * 70 + flip) > 0.7) out.lerp(colour('#4f3a2a'), 0.6);
    if (s > 0.03 && s < 0.14) out.lerp(colour('#4a3a30'), 0.6 * (top > 0.2 ? 1 : 0.5));
  }
  if (s > 0.88) out.lerp(colour('#6e5b45'), (s - 0.88) * 5);
};
const paintAdder: Paint = (s, length, angle, ring, side, out) => {
  const top = Math.sin(angle), lateral = Math.cos(angle), along = s * length;
  if (top < -0.3) { out.set('#43434a'); if (Math.sin(along * 110 + side * 3) > 0.5) out.lerp(colour('#bdb9a8'), 0.4); }
  else {
    out.set('#9a917a').lerp(colour('#82796a'), smooth((top - 0.1) / 0.7));
    // Zigzag band down the back, with a row of dark spots on each flank.
    const centre = 0.38 * Math.sin(along * 60);
    if (top > 0.35 && Math.abs(lateral - centre) < 0.3) out.lerp(colour('#17140f'), 0.92);
    if (top > -0.1 && top < 0.3 && Math.sin(along * 60 + (lateral > 0 ? 1.5 : 3)) > 0.55) out.lerp(colour('#2c261d'), 0.8);
    if (s > 0.02 && s < 0.12 && top > 0.3) out.lerp(colour('#2a241c'), 0.5);
  }
  if (s > 0.86) out.lerp(colour('#c8a24a'), (s - 0.86) * 4 * (top < 0 ? 1 : 0.4));
};

const paintWhip: Paint = (s, length, angle, ring, side, out) => {
  const top = Math.sin(angle), along = s * length;
  if (top < -0.35) out.set('#e9dca0');
  else {
    out.set('#a39a62').lerp(colour('#7e7442'), smooth((top - 0.1) / 0.8));
    // Pale streaks on the neck and forebody, a darker tail.
    if (s < 0.4 && Math.sin(along * 70 + (Math.cos(angle) > 0 ? 0 : 2)) > 0.6 && top > 0) out.lerp(colour('#d6c985'), 0.5);
    if (s < 0.08 && top > 0.4) out.lerp(colour('#4a3f26'), 0.5);
  }
  if (s > 0.78) out.lerp(colour('#5d4d2f'), (s - 0.78) * 3);
};
const paintBoa: Paint = (s, length, angle, ring, side, out) => {
  const top = Math.sin(angle), along = s * length;
  if (top < -0.25) out.set('#e5d6ac');
  else {
    out.set('#cdb27a').lerp(colour('#b9996a'), smooth((top - 0.1) / 0.6));
    // Brown blotches in a row down the back, smaller spots along the flanks.
    if (top > 0.45 && Math.sin(along * 38) > 0.2) out.lerp(colour('#6f5233'), 0.8);
    if (top > -0.15 && top < 0.4 && Math.sin(along * 38 + 1.6) > 0.5) out.lerp(colour('#8c6c45'), 0.65);
  }
};
const paintCobra: Paint = (s, length, angle, ring, side, out) => {
  const top = Math.sin(angle), along = s * length;
  if (top < -0.3) { out.set('#cbb98d'); if (s < 0.22 && Math.sin(along * 20) > 0.3) out.lerp(colour('#2a2218'), 0.8); }
  else {
    out.set('#6a5d3e').lerp(colour('#4a4029'), smooth((top - 0.1) / 0.8));
    // Faint pale crossbands on the back, deep black behind the head.
    if (Math.sin(along * 24) > 0.8) out.lerp(colour('#7a6c4c'), 0.35);
    if (s < 0.2 && s > 0.06 && top > 0.3) out.lerp(colour('#16120c'), 0.6);
  }
};
const paintViper: Paint = (s, length, angle, ring, side, out) => {
  const top = Math.sin(angle), lateral = Math.cos(angle), along = s * length;
  if (top < -0.3) out.set('#e2d8c0');
  else {
    out.set('#b9a782').lerp(colour('#a38f68'), smooth((top - 0.1) / 0.7));
    // Dark saddles down the back; a pale wavy line along each flank (the Echis "sword" pattern).
    if (top > 0.35 && Math.sin(along * 52) > 0.45) out.lerp(colour('#6f5d3f'), 0.7);
    if (top > -0.2 && top < 0.25 && Math.sin(along * 52 + (lateral > 0 ? 0 : 1.1)) > 0.2) out.lerp(colour('#f2eadb'), 0.8);
    if (s < 0.1 && top > 0.45) out.lerp(colour('#e6dcc4'), 0.5);
  }
};
const paintHalys: Paint = (s, length, angle, ring, side, out) => {
  const top = Math.sin(angle), along = s * length;
  if (top < -0.3) out.set('#cfc7b4');
  else {
    out.set('#8f8470').lerp(colour('#776c58'), smooth((top - 0.1) / 0.7));
    // Large dark brown blotches, paired along the back, pale-edged.
    if (top > 0.2 && Math.sin(along * 34) > 0.15) out.lerp(colour('#4a3b2b'), 0.85);
    if (top > -0.3 && top < 0.2 && Math.sin(along * 34 + 1.4) > 0.6) out.lerp(colour('#5b4a37'), 0.6);
    if (s < 0.1 && top > 0.45) out.lerp(colour('#3b2f22'), 0.5);
  }
  if (s > 0.88) out.lerp(colour('#4d4332'), (s - 0.88) * 5);
};

function headPart(head: THREE.Object3D, material: THREE.Material, scale: [number, number, number], position: [number, number, number]): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), material); mesh.scale.set(...scale); mesh.position.set(...position); head.add(mesh); return mesh;
}
const species: Record<SnakeKind, Species> = {
  'grass-snake': {
    length: [1.1, 1.35], radius: 0.034, neck: 0.6, tailAt: 0.68, amp: 1, lift: 0.22, speed: 0.2, flee: 0.5, paint: paintGrass,
    head: { scale: [1.8, 1.8, 1.8], skin: '#69714a', lip: '#e8e2b8', eye: '#d9b648', slit: false },
  },
  'smooth-snake': {
    length: [0.8, 1.0], radius: 0.023, neck: 0.72, tailAt: 0.72, amp: 1.1, lift: 0.17, speed: 0.22, flee: 0.9, paint: paintSmooth,
    head: {
      scale: [1.2, 1.15, 1.25], skin: '#8a7155', lip: '#d6c4a8', eye: '#c0612c', slit: false,
      extras: (head) => {
        const stripe = new THREE.MeshStandardMaterial({ color: '#2b1d14', roughness: 0.6 });
        for (const side of [-1, 1]) headPart(head, stripe, [0.0014, 0.0022, 0.0125], [side * 0.0138, 0.0028, 0.0145]);
      },
    },
  },
  adder: {
    length: [0.7, 0.9], radius: 0.032, neck: 0.62, tailAt: 0.8, amp: 1.2, lift: 0.16, speed: 0.12, flee: 0.7, paint: paintAdder,
    head: {
      scale: [2.1, 1.85, 1.5], skin: '#756f5b', lip: '#c4bb94', eye: '#c0301d', slit: true,
      extras: (head, skin) => {
        for (const side of [-1, 1]) headPart(head, skin, [0.0058, 0.0058, 0.008], [side * 0.0105, 0.0006, 0.004]);
        const mark = new THREE.MeshStandardMaterial({ color: '#17130e', roughness: 0.7 });
        for (const side of [-1, 1]) {
          const bar = new THREE.Mesh(new THREE.BoxGeometry(0.0016, 0.0008, 0.013), mark); bar.position.set(side * 0.0035, 0.0084, 0.0105); bar.rotation.y = -side * 0.42; head.add(bar);
          headPart(head, mark, [0.0014, 0.0022, 0.0105], [side * 0.0138, 0.0028, 0.0155]);
        }
      },
    },
  },
  'whip-snake': {
    length: [1.15, 1.45], radius: 0.019, neck: 0.8, tailAt: 0.62, amp: 1.1, lift: 0.4, speed: 0.34, flee: 0.5, paint: paintWhip,
    head: { scale: [1.3, 1.25, 1.4], skin: '#8a8052', lip: '#e9dca0', eye: '#2a1d10', slit: false },
  },
  'sand-boa': {
    length: [0.5, 0.7], radius: 0.027, neck: 0.95, tailAt: 0.82, amp: 0.8, lift: 0.07, speed: 0.1, flee: 0.9, paint: paintBoa,
    head: { scale: [1.45, 1.1, 1.0], skin: '#c4a870', lip: '#e6d8ae', eye: '#1b140a', slit: true },
  },
  cobra: {
    length: [1.35, 1.7], radius: 0.034, neck: 0.8, tailAt: 0.7, amp: 1.0, lift: 0.5, speed: 0.22, flee: 0.8, paint: paintCobra,
    head: { scale: [1.7, 1.45, 1.55], skin: '#3a3224', lip: '#cbb98d', eye: '#1a120a', slit: false },
  },
  'sand-viper': {
    length: [0.45, 0.6], radius: 0.021, neck: 0.55, tailAt: 0.86, amp: 2.1, lift: 0.14, speed: 0.2, flee: 0.9, paint: paintViper,
    head: {
      scale: [1.9, 1.5, 1.2], skin: '#b4a27c', lip: '#e2d8c0', eye: '#c9a64a', slit: true,
      extras: (head, skin) => { for (const side of [-1, 1]) headPart(head, skin, [0.0058, 0.0058, 0.008], [side * 0.0105, 0.0006, 0.004]); },
    },
  },
  halys: {
    length: [0.55, 0.75], radius: 0.026, neck: 0.58, tailAt: 0.84, amp: 1.1, lift: 0.14, speed: 0.12, flee: 0.7, paint: paintHalys,
    head: {
      scale: [2.0, 1.7, 1.5], skin: '#7b705c', lip: '#cfc7b4', eye: '#b8913a', slit: true,
      extras: (head, skin) => {
        for (const side of [-1, 1]) headPart(head, skin, [0.0058, 0.0058, 0.008], [side * 0.0105, 0.0006, 0.004]);
        const mark = new THREE.MeshStandardMaterial({ color: '#2f2418', roughness: 0.7 });
        for (const side of [-1, 1]) headPart(head, mark, [0.0014, 0.0022, 0.0105], [side * 0.0138, 0.0028, 0.0155]);
      },
    },
  },
};

/** Body radius from head (s = 0) to tail tip (s = 1). */
export function snakeRadius(s: number, kind: SnakeKind = 'grass-snake'): number {
  const sp = species[kind];
  return sp.radius * (sp.neck + (1 - sp.neck) * smooth(s / 0.25)) * (1 - 0.94 * Math.pow(smooth((s - sp.tailAt) / (1 - sp.tailAt)), 0.85));
}

/** Writes ring positions (head first) into the body geometry. `spine` holds RINGS xyz triples. */
export function shapeBody(geometry: THREE.BufferGeometry, spine: ArrayLike<number>, kind: SnakeKind = 'grass-snake'): void {
  const position = geometry.getAttribute('position') as THREE.BufferAttribute;
  const centre = new THREE.Vector3(), forward = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(), world = new THREE.Vector3(0, 1, 0);
  for (let ring = 0; ring < RINGS; ring++) {
    centre.fromArray(spine, ring * 3);
    a.fromArray(spine, Math.max(0, ring - 1) * 3); b.fromArray(spine, Math.min(RINGS - 1, ring + 1) * 3);
    forward.subVectors(a, b); if (forward.lengthSq() < 1e-10) forward.set(0, 0, 1); forward.normalize();
    side.crossVectors(world, forward); if (side.lengthSq() < 1e-6) side.set(1, 0, 0); side.normalize();
    up.crossVectors(forward, side).normalize();
    const radius = snakeRadius(ring / (RINGS - 1), kind);
    for (let j = 0; j < SIDES; j++) {
      const angle = j / SIDES * Math.PI * 2, c = Math.cos(angle), s = Math.sin(angle) * (Math.sin(angle) < 0 ? 0.78 : 1);
      position.setXYZ(ring * SIDES + j, centre.x + (side.x * c + up.x * s) * radius, centre.y + (side.y * c + up.y * s) * radius, centre.z + (side.z * c + up.z * s) * radius);
    }
  }
  position.needsUpdate = true; geometry.computeVertexNormals();
  // The body bends every frame: a stale bounding sphere would make it impossible to aim at.
  geometry.computeBoundingSphere();
}

function buildBody(kind: SnakeKind, length: number): THREE.Mesh {
  const geometry = new THREE.BufferGeometry(), out = new THREE.Color(), colours: number[] = [], indices: number[] = [];
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RINGS * SIDES * 3), 3));
  for (let ring = 0; ring < RINGS; ring++) for (let j = 0; j < SIDES; j++) {
    species[kind].paint(ring / (RINGS - 1), length, j / SIDES * Math.PI * 2, ring, j, out); colours.push(out.r, out.g, out.b);
    if (ring < RINGS - 1) {
      const n = (j + 1) % SIDES, p = ring * SIDES, q = (ring + 1) * SIDES;
      indices.push(p + j, q + j, p + n, p + n, q + j, q + n);
    }
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3)); geometry.setIndex(indices);
  const spine = new Float32Array(RINGS * 3); for (let ring = 0; ring < RINGS; ring++) spine[ring * 3 + 2] = -ring / (RINGS - 1) * length;
  shapeBody(geometry, spine, kind);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: kind === 'grass-snake' ? 0.55 : 0.7, metalness: 0.02 }));
  mesh.name = 'body'; mesh.frustumCulled = false; mesh.castShadow = true;
  return mesh;
}

function buildHead(kind: SnakeKind): THREE.Group {
  const spec = species[kind].head, head = new THREE.Group(); head.name = 'head'; head.scale.set(...spec.scale);
  const skin = new THREE.MeshStandardMaterial({ color: spec.skin, roughness: 0.55 }), lip = new THREE.MeshStandardMaterial({ color: spec.lip, roughness: 0.55 });
  headPart(head, skin, [0.0145, 0.0082, 0.025], [0, 0.0005, 0.014]); headPart(head, lip, [0.0125, 0.0035, 0.021], [0, -0.0055, 0.0135]);
  headPart(head, new THREE.MeshStandardMaterial({ color: spec.skin, roughness: 0.6 }), [0.0035, 0.0035, 0.009], [0, 0.0032, 0.0035]);
  const jaw = new THREE.Group(); jaw.name = 'jaw'; jaw.position.set(0, -0.0065, 0); head.add(jaw);
  headPart(jaw, lip, [0.0115, 0.0035, 0.0195], [0, -0.0005, 0.0125]);
  headPart(jaw, new THREE.MeshStandardMaterial({ color: '#7a2a33', roughness: 0.4 }), [0.008, 0.0016, 0.014], [0, 0.0022, 0.012]);
  for (const side of [-1, 1]) {
    headPart(head, new THREE.MeshStandardMaterial({ color: spec.eye, roughness: 0.2 }), [0.0034, 0.0034, 0.0034], [side * 0.0108, 0.0034, 0.0195]);
    const pupil = headPart(head, new THREE.MeshStandardMaterial({ color: '#050504', roughness: 0.1 }), spec.slit ? [0.0009, 0.0033, 0.0018] : [0.0019, 0.0019, 0.0019], [side * 0.0128, 0.0035, 0.0205]);
    if (spec.slit) pupil.position.x = side * 0.0134;
  }
  spec.extras?.(head, skin);
  if (isVenomous(kind)) {
    const fangs = new THREE.Group(); fangs.name = 'fangs'; fangs.visible = false; head.add(fangs);
    const fang = new THREE.MeshStandardMaterial({ color: '#f4f0dc', roughness: 0.2 });
    for (const side of [-1, 1]) { const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.0016, 0.011, 8), fang); tooth.rotation.x = Math.PI + 0.25; tooth.position.set(side * 0.0045, -0.0105, 0.0245); fangs.add(tooth); }
  }
  if (kind === 'cobra') {
    // The hood: skin of the neck spread by the long front ribs, a pale shield with a dark band across the throat.
    const hood = new THREE.Group(); hood.name = 'hood'; hood.visible = false; head.add(hood);
    const shield = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), new THREE.MeshStandardMaterial({ color: '#463c2a', roughness: 0.6 }));
    shield.scale.set(0.034, 0.03, 0.0035); shield.position.set(0, -0.004, -0.018); hood.add(shield);
    const belly = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 8), new THREE.MeshStandardMaterial({ color: '#cbb98d', roughness: 0.6 }));
    belly.scale.set(0.026, 0.024, 0.0012); belly.position.set(0, -0.006, -0.0155); hood.add(belly);
  }
  const tongue = new THREE.Group(); tongue.name = 'tongue'; tongue.position.set(0, -0.0045, 0.0265); tongue.visible = false; head.add(tongue);
  const tongueMaterial = new THREE.MeshStandardMaterial({ color: isVenomous(kind) ? '#3a0c10' : '#2b0f14', roughness: 0.6 });
  const stem = new THREE.Mesh(new THREE.BoxGeometry(0.0016, 0.0012, 0.016), tongueMaterial); stem.position.z = 0.008; tongue.add(stem);
  for (const side of [-1, 1]) { const fork = new THREE.Mesh(new THREE.BoxGeometry(0.001, 0.001, 0.007), tongueMaterial); fork.position.set(side * 0.0022, 0, 0.0185); fork.rotation.y = -side * 0.35; tongue.add(fork); }
  return head;
}

export function createSnake(kind: SnakeKind = 'grass-snake', length = (species[kind].length[0] + species[kind].length[1]) / 2): THREE.Group {
  const snake = new THREE.Group(); snake.name = ({ 'grass-snake': 'Ringelnatter', 'smooth-snake': 'Schlingnatter', adder: 'Kreuzotter', 'whip-snake': 'Pfeilnatter', 'sand-boa': 'Sandboa', cobra: 'Zentralasiatische Kobra', 'sand-viper': 'Sandrasselotter', halys: 'Halys-Grubenotter' } as Record<SnakeKind, string>)[kind];
  const body = buildBody(kind, length), head = buildHead(kind);
  snake.add(body, head);
  snake.userData.length = length; snake.userData.snakeBody = body; snake.userData.snakeKind = kind;
  return snake;
}

// --- Banks ---------------------------------------------------------------------------------------------------------------

export interface Bank { x: number; z: number; entry: { x: number; z: number }; owner?: Snake; name: string }

const nearObstacle = (props: PondProps, x: number, z: number, extra: number) => props.obstacles.some(item => {
  if (item.x2 === undefined) return Math.hypot(x - item.x, z - item.z) < item.radius + extra;
  const dx = item.x2 - item.x, dz = item.z2! - item.z, t = clamp(((x - item.x) * dx + (z - item.z) * dz) / (dx * dx + dz * dz), 0, 1);
  return Math.hypot(x - (item.x + dx * t), z - (item.z + dz * t)) < item.radius + extra;
});

/** Spots on the pond edge where a snake can leave the water and lie in the open: found by walking outward from the pond centre. */
export function planBanks(field: WaterField, props: PondProps, count = 18): Bank[] {
  const { pond } = field, banks: Bank[] = [], depth = (x: number, z: number) => { const surface = field.surface(x, z); return surface === undefined ? 0 : surface - field.ground(x, z); };
  for (let index = 0; index < count; index++) {
    const angle = index / count * Math.PI * 2 + 0.2, dx = Math.cos(angle), dz = Math.sin(angle);
    let last = -1, shore = -1;
    for (let r = 0; r < Math.max(pond.rx, pond.rz) * 1.8; r += 0.05) {
      const x = pond.x + dx * r, z = pond.z + dz * r;
      if (field.surface(x, z) === undefined) { shore = r; break; }
      if (depth(x, z) >= 0.12) last = r;
    }
    if (last < 0 || shore < 0) continue;
    const entry = { x: pond.x + dx * last, z: pond.z + dz * last }, x = pond.x + dx * (shore + 0.6), z = pond.z + dz * (shore + 0.6);
    if (field.surface(x, z) !== undefined || Math.abs(field.ground(x, z) - field.ground(pond.x + dx * shore, pond.z + dz * shore)) > 0.2) continue;
    if (nearObstacle(props, x, z, 1) || nearObstacle(props, entry.x, entry.z, 0.5)) continue;
    banks.push({ name: `bank-${index}`, x, z, entry });
  }
  return banks;
}

// --- Behaviour ------------------------------------------------------------------------------------------------------------

/** swim / toBank / crawlOut / crawlIn belong to pond snakes; wander / flee to forest snakes; rest to both. */
export type SnakeState = 'swim' | 'toBank' | 'crawlOut' | 'rest' | 'crawlIn' | 'wander' | 'flee' | 'strike';
export interface Snake {
  kind: SnakeKind; mesh: THREE.Group; animal: AnimalInstance; state: SnakeState; x: number; z: number; heading: number; speed: number; turn: number;
  seed: number; index: number; length: number; k: number; timer: number; swimUntil: number; fleeUntil: number; fast: boolean; wave: number; raise: number; sink?: number;
  stuck: number; bank?: Bank; target?: { x: number; z: number }; home: { x: number; z: number }; trail: { x: number; z: number }[]; wakeAt: number; flickAt: number; wasWet?: boolean;
  spine: Float32Array; body: THREE.Mesh; head: THREE.Object3D; jaw: THREE.Object3D; tongue: THREE.Object3D;
}

export interface SnakeOptions {
  /** Snakes per kind; defaults to {@link snakePopulation} for the pond snakes and none in the forest. */
  counts?: Partial<Record<SnakeKind, number>>;
  /** Forest ground a snake may cross (false near water, trees, the edge of the world). */
  walkable?: (x: number, z: number) => boolean;
  /** A random starting point for a forest snake. */
  spot?: (random: () => number) => { x: number; z: number };
}

/** Distance from a person inside which a snake on land hisses (and a swimming one slips away). */
export const hissDistance = 3;
/** A venomous snake that has finished hissing and still has someone this close shows its fangs and gets ready to bite. */
export const strikeDistance = 3.6;
/** Seconds the adder stays coiled with open mouth before it bites; stepping beyond `strikeRelease` in that time makes it back off. */
export const strikeTime = 2.5, strikeRelease = 4.5;
/** Seconds at the end of the strike in which the adder darts at the walker. */
const lungeTime = 0.5;
/** Venomous kinds that escalate to a bite. */
export const isVenomous = (kind: SnakeKind) => kind === 'adder' || kind === 'cobra' || kind === 'sand-viper' || kind === 'halys';
const trailStep = 0.012, trailMax = 150;

export class SnakeLife {
  readonly snakes: Snake[] = [];
  readonly banks: Bank[];
  private elapsed = 0;
  private readonly field: WaterField;
  private readonly props: PondProps;
  private readonly random: () => number;
  private readonly options: SnakeOptions;
  /** Called with x, z, size whenever a snake disturbs the water. */
  disturb?: (x: number, z: number, size: number) => void;
  /** Called when a venomous snake bites. */
  onBite?: (kind: SnakeKind) => void;

  constructor(parent: THREE.Object3D, field: WaterField, random: () => number, props: PondProps, options: SnakeOptions = {}) {
    this.field = field; this.random = random; this.props = props; this.options = options;
    this.banks = planBanks(field, props);
    const counts: Record<SnakeKind, number> = { ...snakePopulation, 'smooth-snake': 0, adder: 0, ...options.counts };
    for (const kind of snakeKinds) for (let index = 0; index < counts[kind]; index++) this.spawn(parent, kind, index);
  }

  get animals(): AnimalInstance[] { return this.snakes.map(snake => snake.animal); }
  private depth(x: number, z: number): number { const surface = this.field.surface(x, z); return surface === undefined ? 0 : surface - this.field.ground(x, z); }
  private blocked(x: number, z: number): boolean { return this.depth(x, z) < 0.1 || nearObstacle(this.props, x, z, 0.05); }
  private landBlocked(x: number, z: number): boolean { return this.options.walkable ? !this.options.walkable(x, z) : this.depth(x, z) > 0.02; }

  private spawn(parent: THREE.Object3D, kind: SnakeKind, index: number): void {
    const [low, high] = species[kind].length, length = low + this.random() * (high - low), mesh = createSnake(kind, length); parent.add(mesh);
    mesh.userData.animalKind = kind;
    const animal: AnimalInstance = { kind, mesh, mood: 'idle', direction: new THREE.Vector3(0, 0, 1), phase: this.random() * 6, home: new THREE.Vector3() };
    const snake: Snake = {
      kind, mesh, animal, state: 'swim', x: 0, z: 0, heading: 0, speed: 0, turn: 0, seed: this.random() * 100, index, length, k: Math.PI * 2 / (0.42 * length / 0.9), timer: 0, swimUntil: 0,
      fleeUntil: 0, fast: false, wave: this.random() * 6, stuck: 0, raise: 0.2, trail: [], wakeAt: 0, flickAt: 2 + this.random() * 3, home: { x: 0, z: 0 },
      spine: new Float32Array(RINGS * 3), body: mesh.userData.snakeBody as THREE.Mesh, head: mesh.getObjectByName('head')!, jaw: mesh.getObjectByName('jaw')!, tongue: mesh.getObjectByName('tongue')!,
    };
    this.snakes.push(snake);
    this.settle(snake);
  }

  private settle(snake: Snake): void {
    if (snake.kind === 'grass-snake') this.settlePond(snake); else this.settleForest(snake);
    snake.trail = [];
    for (let step = 1; step <= trailMax; step++) snake.trail.push({ x: snake.x - Math.sin(snake.heading) * step * trailStep, z: snake.z - Math.cos(snake.heading) * step * trailStep });
    Object.assign(snake.animal, { mood: 'idle', warning: undefined });
    delete snake.mesh.userData.callAt;
    snake.animal.home.set(snake.x, 0, snake.z);
    this.pose(snake, 0);
  }

  private settlePond(snake: Snake): void {
    const { pond } = this.field, mates = this.snakes.filter(other => other.kind === 'grass-snake');
    let x = pond.x, z = pond.z;
    for (let attempt = 0; attempt < 120; attempt++) {
      const angle = this.random() * Math.PI * 2, radius = Math.sqrt(this.random()) * 0.8;
      x = pond.x + Math.cos(angle) * pond.rx * radius; z = pond.z + Math.sin(angle) * pond.rz * radius;
      if (!this.blocked(x, z) && this.depth(x, z) > 0.25 && mates.every(other => other === snake || other.index > snake.index || Math.hypot(other.x - x, other.z - z) > 2)) break;
    }
    Object.assign(snake, { state: 'swim', x, z, heading: this.random() * Math.PI * 2, speed: 0.3, turn: 0, bank: undefined, fast: false, fleeUntil: 0, raise: 0.2, swimUntil: 15 + snake.index * 20 + this.random() * 30 });
    // The second grass snake starts out sunning itself on the bank.
    const free = this.banks.filter(candidate => !candidate.owner);
    if (snake.index % 2 === 1 && free.length) {
      const bank = free[Math.floor(this.random() * free.length)]; bank.owner = snake;
      Object.assign(snake, { state: 'rest', bank, x: bank.x, z: bank.z, speed: 0, heading: Math.atan2(bank.x - bank.entry.x, bank.z - bank.entry.z) + (this.random() - 0.5) * 1.2, timer: 40 + this.random() * 50, raise: 0.06 });
    }
  }

  private settleForest(snake: Snake): void {
    let spot = this.options.spot?.(this.random) ?? { x: 10 + this.random() * 20, z: -20 + this.random() * 20 };
    for (let attempt = 0; attempt < 40 && this.landBlocked(spot.x, spot.z); attempt++) spot = this.options.spot?.(this.random) ?? { x: (this.random() - 0.5) * 120, z: (this.random() - 0.5) * 120 };
    Object.assign(snake, { state: 'rest', x: spot.x, z: spot.z, home: { ...spot }, heading: this.random() * Math.PI * 2, speed: 0, turn: 0, target: undefined, fast: false, raise: 0.05, timer: 3 + this.random() * 25 });
  }

  reset(): void {
    for (const bank of this.banks) bank.owner = undefined;
    for (const snake of this.snakes) this.settle(snake);
  }

  private onLand(snake: Snake): boolean { return snake.state !== 'swim' && snake.state !== 'toBank'; }

  update(delta: number, viewer: THREE.Vector3, hooks?: TurtleHooks): void {
    delta = Math.min(delta, 0.05); if (delta <= 0) return;
    this.elapsed += delta;
    for (const snake of this.snakes) {
      const { animal } = snake, distance = Math.hypot(viewer.x - snake.x, viewer.z - snake.z), wasWarning = !!animal.warning;
      if (snake.state === 'strike') { this.strike(snake, delta, viewer, distance); this.pose(snake, delta); continue; }
      if (hooks) {
        const warned = !!animal.warning, fled = animal.mood === 'fleeing';
        // Only a snake out of the water hisses; a swimming one just slips away.
        if (hooks.advance(animal, this.onLand(snake) ? distance : 1e6, delta)) {
          animal.mesh.userData.callAt = this.elapsed; animal.mesh.userData.callIndex = (animal.warning?.calls ?? 1) - 1;
          hooks.cry(animal, distance, !warned);
        }
        if (!fled && animal.mood === 'fleeing') hooks.flee(animal);
        // Hissing did not work: a venomous snake stands its ground, mouth open, ready to bite.
        if (wasWarning && !animal.warning && animal.mood === 'fleeing' && isVenomous(snake.kind) && distance < strikeDistance) {
          snake.state = 'strike'; snake.timer = strikeTime; snake.fast = false; animal.mood = 'alert';
          animal.mesh.userData.callAt = this.elapsed; hooks.cry(animal, distance, false);
          this.pose(snake, delta); continue;
        }
      }
      if (animal.warning) {
        // Rear up, stare at the intruder and hold still.
        snake.speed = 0;
        snake.heading += clamp(angleDifference(Math.atan2(viewer.x - snake.x, viewer.z - snake.z), snake.heading), -1, 1) * Math.min(1, delta * 2.2);
        this.pose(snake, delta); continue;
      }
      if (animal.mood === 'fleeing' && (snake.state === 'rest' || snake.state === 'crawlOut' || snake.state === 'wander')) {
        snake.fast = true;
        snake.state = snake.kind === 'grass-snake' ? 'crawlIn' : 'flee';
      }
      switch (snake.state) {
        case 'swim': this.swim(snake, delta, viewer, distance); break;
        case 'toBank': this.toBank(snake, delta, viewer, distance); break;
        case 'crawlOut': this.crawl(snake, delta, snake.bank!.x, snake.bank!.z, 0.2, 0.1, 'rest'); break;
        case 'crawlIn': this.crawl(snake, delta, snake.bank!.entry.x, snake.bank!.entry.z, snake.fast ? 0.5 : 0.24, 0.12, 'swim'); break;
        case 'rest': this.rest(snake, delta); break;
        case 'wander': this.wander(snake, delta); break;
        case 'flee': this.flee(snake, delta, viewer, distance); break;
      }
      this.pose(snake, delta);
    }
  }

  private strike(snake: Snake, delta: number, viewer: THREE.Vector3, distance: number): void {
    snake.speed = 0; snake.timer -= delta;
    snake.heading += clamp(angleDifference(Math.atan2(viewer.x - snake.x, viewer.z - snake.z), snake.heading), -1, 1) * Math.min(1, delta * 4);
    if (distance > strikeRelease) { snake.state = 'flee'; snake.fast = true; snake.animal.mood = 'fleeing'; return; }
    // The lunge: in the last half second the snake darts at the walker, mouth wide open, until it is at their feet.
    if (snake.timer <= lungeTime && snake.timer > 0 && distance > 0.35) {
      const step = Math.min(distance - 0.3, (distance / Math.max(snake.timer, 0.08)) * delta * 1.6);
      snake.x += Math.sin(snake.heading) * step; snake.z += Math.cos(snake.heading) * step;
    }
    if (snake.timer > 0) return;
    this.onBite?.(snake.kind);
    snake.state = 'rest'; snake.timer = 60; snake.animal.mood = 'idle';
  }

  private steer(snake: Snake, delta: number, targetX: number, targetZ: number, rate: number, speed: number): void {
    const turn = -clamp(angleDifference(snake.heading, Math.atan2(targetX - snake.x, targetZ - snake.z)), -1, 1) * rate;
    this.move(snake, delta, speed, turn);
  }

  /** Steers and advances the head. A move into ground the snake may not cross is refused: it stops, turns, and its body wave stops with it. */
  private move(snake: Snake, delta: number, speed: number, turn: number, allowed?: (x: number, z: number) => boolean): void {
    snake.turn += (turn - snake.turn) * Math.min(1, delta * 4);
    snake.heading += snake.turn * delta;
    snake.speed += (speed - snake.speed) * Math.min(1, delta * 3);
    const nx = snake.x + Math.sin(snake.heading) * snake.speed * delta, nz = snake.z + Math.cos(snake.heading) * snake.speed * delta;
    if (allowed && !allowed(nx, nz)) { snake.speed = 0; snake.stuck += delta; snake.heading += (snake.turn >= 0 ? 1 : -1) * delta * 2.5; return; }
    snake.stuck = 0;
    const travelled = Math.hypot(nx - snake.x, nz - snake.z);
    snake.x = nx; snake.z = nz;
    const last = snake.trail[0];
    if (!last || Math.hypot(snake.x - last.x, snake.z - last.z) >= trailStep) { snake.trail.unshift({ x: snake.x, z: snake.z }); if (snake.trail.length > trailMax) snake.trail.pop(); }
    // The S-wave only travels as far as the snake actually does.
    snake.wave += snake.k * travelled * (this.onLand(snake) ? 1 : 1.7);
  }

  private swim(snake: Snake, delta: number, viewer: THREE.Vector3, distance: number): void {
    const t = this.elapsed + snake.seed;
    if (distance < hissDistance) snake.fleeUntil = this.elapsed + 4;
    const frightened = this.elapsed < snake.fleeUntil;
    if (this.elapsed >= snake.swimUntil && !frightened) {
      const free = this.banks.filter(bank => !bank.owner && Math.hypot(viewer.x - bank.x, viewer.z - bank.z) > 5);
      free.sort((a, b) => Math.hypot(a.x - snake.x, a.z - snake.z) - Math.hypot(b.x - snake.x, b.z - snake.z));
      if (free.length) { free[0].owner = snake; snake.bank = free[0]; snake.state = 'toBank'; return; }
      snake.swimUntil = this.elapsed + 15;
    }
    let turn = (Math.sin(t * 0.33) * 0.6 + Math.sin(t * 0.71 + 1.3) * 0.4) * 0.55, speed = 0.32 + 0.1 * Math.sin(t * 0.5);
    if (frightened) { turn = -clamp(angleDifference(snake.heading, Math.atan2(snake.x - viewer.x, snake.z - viewer.z)), -1, 1) * 2; speed = 0.55; }
    const ahead = (angle: number, far: number) => this.blocked(snake.x + Math.sin(snake.heading + angle) * far, snake.z + Math.cos(snake.heading + angle) * far);
    if (ahead(0, 0.5) || ahead(0, 0.9)) turn = (ahead(-0.7, 0.6) ? 1 : ahead(0.7, 0.6) ? -1 : (Math.sin(t) > 0 ? 1 : -1)) * 1.8;
    else if (ahead(-0.6, 0.5)) turn += 1.1; else if (ahead(0.6, 0.5)) turn -= 1.1;
    // Wedged in the shallows: head for the middle of the pond.
    if (snake.stuck > 0.8) turn = -clamp(angleDifference(snake.heading, Math.atan2(this.field.pond.x - snake.x, this.field.pond.z - snake.z)), -1, 1) * 2.5;
    this.move(snake, delta, speed, turn, (x, z) => !this.blocked(x, z));
    if (snake.speed > 0.05) this.wake(snake);
  }

  private toBank(snake: Snake, delta: number, viewer: THREE.Vector3, distance: number): void {
    const bank = snake.bank!, { entry } = bank;
    if (distance < hissDistance + 1 || Math.hypot(viewer.x - bank.x, viewer.z - bank.z) < hissDistance) {
      bank.owner = undefined; snake.bank = undefined; snake.state = 'swim'; snake.swimUntil = this.elapsed + 25; snake.fleeUntil = this.elapsed + 4; return;
    }
    this.steer(snake, delta, entry.x, entry.z, 2, 0.3);
    this.wake(snake);
    if (Math.hypot(entry.x - snake.x, entry.z - snake.z) < 0.15) { snake.state = 'crawlOut'; this.disturb?.(snake.x, snake.z, 0.5); }
  }

  private crawl(snake: Snake, delta: number, targetX: number, targetZ: number, speed: number, arrive: number, next: 'rest' | 'swim'): void {
    const distance = Math.hypot(targetX - snake.x, targetZ - snake.z);
    this.steer(snake, delta, targetX, targetZ, 2.6, speed);
    // Ring the water from the very first wet moment (not once the snake is well afloat), then keep wakes coming.
    if (this.depth(snake.x, snake.z) > 0.02) {
      if (!snake.wasWet) { snake.wasWet = true; snake.wakeAt = 0; this.disturb?.(snake.x, snake.z, 0.9); }
      this.wake(snake);
    } else snake.wasWet = false;
    if (distance >= arrive) return;
    if (next === 'rest') { snake.state = 'rest'; snake.timer = 40 + this.random() * 60; return; }
    const bank = snake.bank!;
    bank.owner = undefined; snake.bank = undefined; snake.state = 'swim'; snake.swimUntil = this.elapsed + 30 + this.random() * 40;
    snake.fleeUntil = snake.fast ? this.elapsed + 5 : 0; snake.fast = false; this.disturb?.(snake.x, snake.z, 0.9);
  }

  private rest(snake: Snake, delta: number): void {
    snake.speed *= 0.8; snake.timer -= delta; snake.wasWet = false;
    if (snake.timer > 0) return;
    if (snake.kind === 'grass-snake') { snake.state = 'crawlIn'; snake.fast = false; } else this.pickTarget(snake);
  }

  /** Forest snakes lie still a while, then slither a few metres to a new spot. */
  private pickTarget(snake: Snake): void {
    const home = snake.home;
    for (let attempt = 0; attempt < 14; attempt++) {
      const far = Math.hypot(snake.x - home.x, snake.z - home.z) > 22, angle = far ? Math.atan2(home.x - snake.x, home.z - snake.z) + (this.random() - 0.5) : this.random() * Math.PI * 2, reach = 3 + this.random() * 7;
      const x = snake.x + Math.sin(angle) * reach, z = snake.z + Math.cos(angle) * reach;
      if (this.landBlocked(x, z) || this.landBlocked((x + snake.x) / 2, (z + snake.z) / 2)) continue;
      snake.target = { x, z }; snake.state = 'wander'; snake.timer = reach / species[snake.kind].speed + 8; return;
    }
    snake.timer = 10 + this.random() * 20;
  }

  private wander(snake: Snake, delta: number): void {
    const target = snake.target;
    snake.timer -= delta;
    if (!target || snake.timer <= 0 || Math.hypot(target.x - snake.x, target.z - snake.z) < 0.25) { snake.state = 'rest'; snake.timer = 10 + this.random() * 40; snake.target = undefined; snake.fast = false; return; }
    const ahead = { x: snake.x + Math.sin(snake.heading) * 0.35, z: snake.z + Math.cos(snake.heading) * 0.35 };
    if (this.landBlocked(ahead.x, ahead.z)) { snake.state = 'rest'; snake.timer = 2 + this.random() * 8; snake.target = undefined; this.move(snake, delta, 0, 1.5); return; }
    const turn = -clamp(angleDifference(snake.heading, Math.atan2(target.x - snake.x, target.z - snake.z)), -1, 1) * 1.6;
    this.move(snake, delta, species[snake.kind].speed, turn, (x, z) => !this.landBlocked(x, z));
  }

  /** After the warning: crawl straight away from the person, fast, until well clear, then carry on as before. */
  private flee(snake: Snake, delta: number, viewer: THREE.Vector3, distance: number): void {
    if (distance > 14.5) { snake.state = 'rest'; snake.timer = 20 + this.random() * 30; snake.fast = false; snake.home = { x: snake.x, z: snake.z }; return; }
    let away = Math.atan2(snake.x - viewer.x, snake.z - viewer.z);
    for (const swing of [0, 0.6, -0.6, 1.2, -1.2, 2]) {
      if (!this.landBlocked(snake.x + Math.sin(away + swing) * 0.6, snake.z + Math.cos(away + swing) * 0.6)) { away += swing; break; }
    }
    const turn = -clamp(angleDifference(snake.heading, away), -1, 1) * 3.5;
    this.move(snake, delta, species[snake.kind].flee, turn, (x, z) => !this.landBlocked(x, z));
  }

  private wake(snake: Snake): void {
    if (this.elapsed < snake.wakeAt) return;
    this.disturb?.(snake.x - Math.sin(snake.heading) * 0.15, snake.z - Math.cos(snake.heading) * 0.15, 0.25); snake.wakeAt = this.elapsed + 1.2 + this.random() * 0.6;
  }

  private baseY(x: number, z: number, radius: number): number {
    const surface = this.field.surface(x, z);
    return Math.max(this.field.ground(x, z) + radius * 0.9, surface === undefined ? -Infinity : surface - radius * 0.25);
  }

  private pose(snake: Snake, delta: number): void {
    const { mesh } = snake, spec = species[snake.kind], t = this.elapsed + snake.seed, warning = !!snake.animal.warning;
    const striking = snake.state === 'strike', wet = snake.state === 'swim' || snake.state === 'toBank', scale = snake.length / 0.9;
    const target = striking ? 1.25 : warning ? 1 : snake.state === 'rest' ? 0.07 : wet ? 0.2 : snake.fast ? 0.02 : 0.03;
    snake.raise += (target - snake.raise) * Math.min(1, delta * (warning || striking ? 4 : 2));
    const lift = snake.raise * spec.lift, moving = clamp(snake.speed / 0.2, 0, 1), amplitude = (0.035 + (wet ? 0.04 : 0.03) * moving) * spec.amp * Math.max(0.7, scale);
    // A sand boa lies half-buried while it rests.
    snake.sink = (snake.sink ?? 0) + ((snake.kind === 'sand-boa' && snake.state === 'rest' ? 0.022 : 0) - (snake.sink ?? 0)) * Math.min(1, delta * 2); const sink = snake.sink;
    const step = snake.length / (RINGS - 1), headY = this.baseY(snake.x, snake.z, spec.radius * 0.6) - sink;
    mesh.position.set(snake.x, headY, snake.z);
    // Walk the head's trail, laying the rings along it with a travelling S-wave across the path.
    let index = 0, startX = snake.x, startZ = snake.z, consumed = 0;
    for (let ring = 0; ring < RINGS; ring++) {
      const distance = ring * step, s = ring / (RINGS - 1);
      let dx = -Math.sin(snake.heading), dz = -Math.cos(snake.heading), length = 0;
      for (;;) {
        const next = snake.trail[index];
        if (!next) { length = Infinity; break; }
        dx = next.x - startX; dz = next.z - startZ; length = Math.hypot(dx, dz);
        if (length < 1e-6) { index++; continue; }
        if (consumed + length >= distance) break;
        consumed += length; startX = next.x; startZ = next.z; index++;
      }
      if (length !== Infinity) { dx /= length; dz /= length; }
      const along = distance - consumed, offset = amplitude * (0.2 + 0.8 * smooth(s / 0.35)) * Math.sin(snake.k * distance - snake.wave + (snake.state === 'rest' ? snake.seed : 0));
      const x = startX + dx * along - dz * offset, z = startZ + dz * along + dx * offset, radius = snakeRadius(s, snake.kind);
      const bump = Math.pow(Math.max(0, 1 - distance / (0.3 * scale)), 2);
      const base = ring * 3;
      snake.spine[base] = x - snake.x; snake.spine[base + 1] = this.baseY(x, z, radius) - sink - headY + lift * bump; snake.spine[base + 2] = z - snake.z;
    }
    shapeBody(snake.body.geometry, snake.spine, snake.kind);
    // Head sits on the first ring, turned to the snake's heading and tipped down toward the intruder when reared up.
    snake.head.position.set(snake.spine[0], snake.spine[1], snake.spine[2]);
    snake.head.rotation.order = 'YXZ';
    snake.head.rotation.set(0.05 + (striking ? 0.55 : warning ? 0.3 : 0) + Math.sin(t * 1.9) * 0.05 * snake.raise, snake.heading + (warning ? Math.sin(t * 2.3) * 0.07 : 0), 0);
    const gape = striking ? 1 : this.gape(mesh.userData.callAt as number | undefined);
    snake.jaw.rotation.x = gape * (striking ? 1.05 : 0.55);
    const hood = snake.head.getObjectByName('hood'); if (hood) { const open = smooth((snake.raise - 0.35) / 0.65); hood.visible = open > 0.03; hood.scale.set(Math.max(0.01, open), Math.max(0.01, open), 1); }
    const fangs = snake.head.getObjectByName('fangs'); if (fangs) { fangs.visible = gape > 0.45; fangs.scale.setScalar(striking ? 1.5 : 1); }
    // Tongue: flickering fast while defending, now and then when calm.
    const tongue = snake.tongue;
    if (striking) { tongue.visible = true; tongue.scale.z = 0.7 + 0.3 * Math.abs(Math.sin(t * 14)); }
    else if (warning) { tongue.visible = true; tongue.scale.z = 0.45 + 0.55 * Math.abs(Math.sin(t * 9)); }
    else if (this.elapsed >= snake.flickAt) {
      const k = (this.elapsed - snake.flickAt) / 0.55;
      if (k < 1) { tongue.visible = true; tongue.scale.z = 0.4 + 0.6 * Math.abs(Math.sin(k * Math.PI * 3)); }
      else { tongue.visible = false; snake.flickAt = this.elapsed + (wet || snake.state === 'wander' ? 1.5 : 2.5) + this.random() * 4; }
    } else tongue.visible = false;
  }

  /** 0..1 mouth opening: gaping during each hiss, closed between. */
  private gape(at: number | undefined): number {
    if (at === undefined) return 0;
    const t = this.elapsed - at;
    if (t < 0 || t >= callDuration) return 0;
    return Math.pow(Math.sin(Math.PI * t / callDuration), 0.5) * (0.75 + 0.25 * Math.sin(t * 11));
  }
}

export { callInterval as snakeCallInterval };
