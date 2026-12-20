import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * A timber viewing platform and a plank bridge, built from merged boxes with vertex colours.
 * Lookout local space: origin at the middle of the deck on the pad, +z points outward (the view), the entrance is on the -z side.
 */
export interface LookoutBox { position: THREE.Vector3; quaternion: THREE.Quaternion; half: THREE.Vector3 }
export interface LookoutBuilt { group: THREE.Group; colliders: LookoutBox[]; deckTop: number }

class Boxes {
  private readonly parts: THREE.BufferGeometry[] = [];
  private seed = 17;
  private random(): number { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  box(center: THREE.Vector3, size: THREE.Vector3, shades: string[], rotationY = 0): void {
    const geometry = new THREE.BoxGeometry(size.x, size.y, size.z);
    geometry.applyMatrix4(new THREE.Matrix4().makeRotationY(rotationY).setPosition(center));
    const colour = new THREE.Color(shades[Math.floor(this.random() * shades.length)]).offsetHSL(0, 0, (this.random() - 0.5) * 0.05);
    const count = geometry.getAttribute('position').count, colours = new Float32Array(count * 3);
    for (let index = 0; index < count; index++) { colours[index * 3] = colour.r; colours[index * 3 + 1] = colour.g; colours[index * 3 + 2] = colour.b; }
    geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    this.parts.push(geometry);
  }
  /** A box stretched between two points. */
  beam(from: THREE.Vector3, to: THREE.Vector3, thickness: number, shades: string[]): void {
    const direction = to.clone().sub(from), length = direction.length();
    const geometry = new THREE.BoxGeometry(thickness, length, thickness);
    geometry.applyMatrix4(new THREE.Matrix4().compose(from.clone().add(to).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize()), new THREE.Vector3(1, 1, 1)));
    const colour = new THREE.Color(shades[Math.floor(this.random() * shades.length)]);
    const count = geometry.getAttribute('position').count, colours = new Float32Array(count * 3);
    for (let index = 0; index < count; index++) { colours[index * 3] = colour.r; colours[index * 3 + 1] = colour.g; colours[index * 3 + 2] = colour.b; }
    geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    this.parts.push(geometry);
  }
  build(material: THREE.Material): THREE.Mesh {
    const mesh = new THREE.Mesh(mergeGeometries(this.parts, false)!, material);
    mesh.castShadow = true; mesh.receiveShadow = true;
    this.parts.forEach(part => part.dispose());
    return mesh;
  }
}

const wood = ['#8d7655', '#7d6849', '#98835f', '#6f5b3f'];
const planks = ['#a58f6b', '#9b8662', '#b09a75', '#94805d'];
const stone = ['#8b8a84', '#7c7b76', '#9a988f', '#706f6a'];
const woodMaterial = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });

export function signTexture(lines: string[]): THREE.CanvasTexture | undefined {
  if (typeof document === 'undefined') return undefined;
  // Drawn at twice the size for sharper letters; the layout below is in 256 x 128 units.
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 256;
  const context = canvas.getContext('2d'); if (!context) return undefined;
  context.scale(2, 2);
  context.fillStyle = '#7a6444'; context.fillRect(0, 0, 256, 128);
  context.strokeStyle = '#4a3b27'; context.lineWidth = 6; context.strokeRect(5, 5, 246, 118);
  context.fillStyle = '#f1e7cf'; context.textAlign = 'center'; context.textBaseline = 'middle';
  // Longer (Russian) lines shrink until they sit inside the frame instead of running over it.
  const room = 210;
  lines.forEach((line, index) => {
    const weight = index === 0 ? 'bold ' : '';
    let size = index === 0 ? 27 : 22;
    for (; size > 12; size--) { context.font = `${weight}${size}px sans-serif`; if (context.measureText(line).width <= room) break; }
    context.fillText(line, 128, 36 + index * 38);
  });
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
  return texture;
}

/** Signboard: lettering on the front face only; the back is plain wood so the text never shows mirrored. Faces +z. */
export function signBoard(width: number, height: number, lines: string[]): THREE.Group {
  const map = signTexture(lines), group = new THREE.Group();
  const front = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshStandardMaterial({ map, color: map ? '#ffffff' : '#7a6444', roughness: 0.9 }));
  const back = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshStandardMaterial({ color: '#7a6444', roughness: 0.95 }));
  back.rotation.y = Math.PI; back.position.z = -0.005; front.castShadow = true;
  group.add(front, back);
  return group;
}

export interface LookoutOptions {
  x: number; z: number; yaw: number;
  /** Height of the deck's upper face above the world origin. */
  deckTop: number;
  ground: (x: number, z: number) => number;
  summit: boolean;
  /** Sign text: the viewpoint name and a short line. */
  sign: string[];
}

export function createLookout(options: LookoutOptions): LookoutBuilt {
  const { x, z, yaw, deckTop, ground, summit } = options;
  const group = new THREE.Group(); group.name = summit ? 'Summit lookout' : 'Lookout';
  group.position.set(x, deckTop, z); group.rotation.y = yaw; group.updateMatrixWorld(true);
  const half = summit ? 1.45 : 1.75, boxes = new Boxes(), colliders: LookoutBox[] = [];
  const rotation = group.quaternion, local = (point: THREE.Vector3) => point.clone().applyMatrix4(group.matrixWorld);
  const collide = (centre: THREE.Vector3, size: THREE.Vector3) => colliders.push({ position: local(centre), quaternion: rotation.clone(), half: size.clone().multiplyScalar(0.5) });
  const V = (px: number, py: number, pz: number) => new THREE.Vector3(px, py, pz);

  // Deck: boards across two joists, thickness 0.1; local y 0 is the walking surface.
  const boardCount = summit ? 7 : 8, boardWidth = half * 2 / boardCount;
  for (let index = 0; index < boardCount; index++) boxes.box(V(0, -0.05, -half + boardWidth * (index + 0.5)), V(half * 2, 0.1, boardWidth - 0.015), planks);
  for (const side of [-0.7, 0.7]) boxes.box(V(side * half * 0.8, -0.2, 0), V(0.14, 0.2, half * 2), wood);
  collide(V(0, -0.1, 0), V(half * 2, 0.2, half * 2));

  // Stilts down to the slope under each corner, braced across.
  const corners: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const [sx, sz] of corners) {
    const world = local(V(sx * (half - 0.12), 0, sz * (half - 0.12)));
    const bottom = ground(world.x, world.z) - deckTop - 0.4;
    boxes.beam(V(sx * (half - 0.12), bottom, sz * (half - 0.12)), V(sx * (half - 0.12), -0.1, sz * (half - 0.12)), 0.17, wood);
  }
  const lowestFoot = Math.min(...corners.map(([sx, sz]) => { const world = local(V(sx * half, 0, sz * half)); return ground(world.x, world.z) - deckTop; }));
  if (lowestFoot < -0.9) for (const [a, b] of [[0, 2], [1, 3]]) boxes.beam(V(corners[a][0] * (half - 0.12), lowestFoot + 0.2, corners[a][1] * (half - 0.12)), V(corners[b][0] * (half - 0.12), -0.5, corners[b][1] * (half - 0.12)), 0.08, wood);

  // Rails: three closed sides and an open entrance on the -z side.
  const rail = (a: THREE.Vector3, b: THREE.Vector3) => {
    boxes.beam(V(a.x, 1.0, a.z), V(b.x, 1.0, b.z), 0.09, wood);
    boxes.beam(V(a.x, 0.55, a.z), V(b.x, 0.55, b.z), 0.06, wood);
    const middle = V((a.x + b.x) / 2, 0.55, (a.z + b.z) / 2);
    collide(middle, V(Math.max(0.1, Math.abs(a.x - b.x)), 1.1, Math.max(0.1, Math.abs(a.z - b.z))));
  };
  const edge = half - 0.06;
  rail(V(-edge, 0, edge), V(edge, 0, edge));
  rail(V(-edge, 0, -edge * 0.2), V(-edge, 0, edge));
  rail(V(edge, 0, -edge * 0.2), V(edge, 0, edge));
  rail(V(-edge, 0, -edge), V(-edge, 0, -edge * 0.2));
  rail(V(edge, 0, -edge), V(edge, 0, -edge * 0.2));
  for (const [px, pz] of [[-edge, edge], [edge, edge], [-edge, -edge * 0.2], [edge, -edge * 0.2], [-edge, -edge], [edge, -edge]]) boxes.beam(V(px, 0, pz), V(px, 1.05, pz), 0.1, wood);

  // A bench along the back rail for the walker to rest at; the summit gets a cairn and a flagpole instead.
  if (!summit) {
    boxes.box(V(0, 0.45, edge - 0.45), V(1.4, 0.07, 0.38), planks);
    for (const side of [-0.55, 0.55]) boxes.box(V(side, 0.22, edge - 0.45), V(0.08, 0.44, 0.34), wood);
    collide(V(0, 0.25, edge - 0.45), V(1.4, 0.5, 0.4));
  } else {
    for (let layer = 0; layer < 5; layer++) boxes.box(V(0.55 + layer * 0.02, 0.1 + layer * 0.2, -0.2), V(0.85 - layer * 0.14, 0.2, 0.75 - layer * 0.12), stone, layer * 0.5);
    boxes.beam(V(-0.6, 0, 0.3), V(-0.6, 3.4, 0.3), 0.08, wood);
    collide(V(0.55, 0.45, -0.2), V(0.8, 0.9, 0.7));
    boxes.box(V(-0.12, 3.05, 0.3), V(1.0, 0.55, 0.02), ['#c9402f']);
  }
  group.add(boxes.build(woodMaterial()));

  // A signboard on two posts beside the entrance, facing the approaching walker.
  const board = signBoard(1.0, 0.5, options.sign);
  board.position.set(-edge - 0.05, 1.45, -edge - 0.35); board.rotation.y = Math.PI;
  const posts = new Boxes();
  for (const side of [-0.42, 0.42]) posts.beam(V(-edge - 0.05 + side, -0.1, -edge - 0.36), V(-edge - 0.05 + side, 1.75, -edge - 0.36), 0.07, wood);
  group.add(posts.build(woodMaterial()), board);
  return { group, colliders, deckTop };
}

export interface BridgeOptions { x: number; z: number; yaw: number; level: number; length: number; width: number; /** Tilt along the walking direction (radians, positive climbs). */ pitch?: number; /** Ground height under a world point, so the posts at each end can reach down into the bank. */ groundAt?: (x: number, z: number) => number }

/** Two planked bridge spans: a flat deck with a low rail each side, `yaw` along the walking direction. */
export function createBridge(options: BridgeOptions): LookoutBuilt {
  const { x, z, yaw, level, length, width, pitch = 0, groundAt } = options;
  const group = new THREE.Group(); group.name = 'Plank bridge';
  group.position.set(x, level, z); group.rotation.order = 'YXZ'; group.rotation.y = yaw; group.rotation.x = -pitch; group.updateMatrixWorld(true);
  const boxes = new Boxes(), colliders: LookoutBox[] = [];
  const V = (px: number, py: number, pz: number) => new THREE.Vector3(px, py, pz);
  const count = Math.round(length / 0.22);
  for (let index = 0; index < count; index++) boxes.box(V(0, -0.04, -length / 2 + (index + 0.5) * length / count), V(width, 0.08, length / count - 0.02), planks);
  for (const side of [-1, 1]) {
    boxes.beam(V(side * (width / 2 - 0.1), -0.3, -length / 2), V(side * (width / 2 - 0.1), -0.3, length / 2), 0.16, wood);
    boxes.beam(V(side * (width / 2 + 0.02), 0.5, -length / 2 + 0.1), V(side * (width / 2 + 0.02), 0.5, length / 2 - 0.1), 0.07, wood);
    for (const t of [0, 0.5, 1]) boxes.beam(V(side * (width / 2 + 0.02), -0.1, -length / 2 + 0.1 + t * (length - 0.2)), V(side * (width / 2 + 0.02), 0.55, -length / 2 + 0.1 + t * (length - 0.2)), 0.09, wood);
  }
  const toWorld = (point: THREE.Vector3) => point.clone().applyMatrix4(group.matrixWorld);
  // Posts and a sill at each end reach down into the bank, so the deck never floats above the ground.
  if (groundAt) for (const end of [-1, 1]) {
    const at = end * (length / 2 - 0.15);
    let lowest = 0;
    for (const side of [-1, 1]) {
      const world = toWorld(V(side * (width / 2 - 0.1), 0, at)), drop = (groundAt(world.x, world.z) - level) / Math.cos(pitch);
      lowest = Math.min(lowest, drop);
      boxes.beam(V(side * (width / 2 - 0.1), -0.3, at), V(side * (width / 2 - 0.1), Math.min(-0.5, drop - 0.3), at), 0.2, wood);
    }
    boxes.box(V(0, Math.min(-0.45, lowest - 0.1), at + end * 0.05), V(width, 0.2, 0.3), wood);
  }
  // Where the bank lies well below the deck, a few plank steps lead up to it.
  if (groundAt) for (const end of [-1, 1]) {
    const edge = toWorld(V(0, 0, end * length / 2)), deckEnd = level + end * Math.sin(pitch) * length / 2, gap = deckEnd - groundAt(edge.x, edge.z);
    const steps = Math.min(7, Math.max(0, Math.ceil((gap - 0.12) / 0.17)));
    for (let step = 1; step <= steps; step++) {
      const local = V(0, -step * (gap / (steps + 0.4)) - 0.06, end * (length / 2 + 0.2 + (step - 1) * 0.36));
      const tread = new THREE.Vector3(local.x, local.y / Math.cos(pitch), local.z);
      boxes.box(tread, V(width - 0.1, 0.1, 0.34), planks);
      colliders.push({ position: toWorld(tread.clone().add(V(0, -0.05, 0))), quaternion: group.quaternion.clone(), half: V((width - 0.1) / 2, 0.08, 0.17) });
    }
  }
  group.add(boxes.build(woodMaterial()));
  colliders.push({ position: toWorld(V(0, -0.12, 0)), quaternion: group.quaternion.clone(), half: V(width / 2, 0.1, length / 2) });
  return { group, colliders, deckTop: level };
}
