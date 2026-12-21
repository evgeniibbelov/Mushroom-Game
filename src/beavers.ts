import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loft, st } from './animal-models';
import { turnPose, updateYawRate } from './turning';
import type { AnimalInstance } from './wildlife';

/**
 * A pair of Eurasian beavers finishing a dam across the river.
 * They fell saplings on the west bank, gnaw them into sticks, tow the sticks through the pool and press them into the dam.
 * The pool behind the dam (and the thinner river below it) follow the dam's progress through `BeaverField.setProgress`.
 * Once the dam is finished they feed on bark and float about the pool.
 */
export interface BeaverField {
  surface(x: number, z: number): number | undefined;
  ground(x: number, z: number): number;
  center(z: number): number;
  /** Distance from the river's centre line to the water's edge on one side (-1 west, 1 east). */
  edge(z: number, side: number): number;
  damZ: number;
  /** Absolute height of the finished dam crest. */
  crest: number;
  setProgress(progress: number): void;
}
export interface BeaverHooks {
  advance(animal: AnimalInstance, distance: number, delta: number): boolean;
  cry(animal: AnimalInstance, distance: number, first: boolean): void;
  flee(animal: AnimalInstance): void;
}

const generator = (seed: number) => { let state = seed >>> 0 || 1; return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; }; };
const angleDifference = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const approach = (value: number, target: number, rate: number, delta: number) => value + (target - value) * (1 - Math.exp(-rate * delta));
const hasCanvas = () => typeof document !== 'undefined';

// --- The dam ---------------------------------------------------------------------------------------------------------

export interface DamPiece { x: number; y: number; z: number; yaw: number; roll: number; length: number; radius: number; layer: number; key: number; tint: number }
const layerStep = 0.065, openGap = 28;

/**
 * Every stick of the finished dam, in the order the beavers add them.
 * Like a real dam it spans bank to bank, bows upstream in plan, is a broad mound of interlocked sticks (wide at the base, narrow at the crest)
 * and is a little higher in the middle. Whole rows go in from the bottom up, so the river is always blocked and the last gap is at the crest.
 */
export function planDam(field: BeaverField, seed = 31): DamPiece[] {
  const random = generator(seed), zd = field.damZ, cx = field.center(zd), pieces: DamPiece[] = [];
  const left = -(field.edge(zd, -1) + 2.2), right = field.edge(zd, 1) + 2.2, middle = (left + right) / 2, half = (right - left) / 2, layers = 20;
  for (let layer = 0; layer < layers; layer++) {
    const rise = layer / (layers - 1), thickness = 2.4 - 1.6 * rise, rows = Math.max(3, Math.round(thickness / 0.2));
    for (let row = 0; row < rows; row++) {
      let x = left + random() * 0.6 + ((layer + row) % 2) * 0.55;
      while (x < right) {
        // Mostly sticks and poles, now and then a whole trunk laid along the base.
        const trunk = layer < 9 && Math.abs(x + 1.5 - middle) < half * 0.7 && random() < 0.16, length = trunk ? 1.8 + random() * 1.4 : 1.0 + random() * 0.9, centre = x + length / 2, radius = trunk ? 0.085 + random() * 0.05 : 0.03 + random() * 0.05;
        x += length * (trunk ? 0.6 : 0.62);
        const u = (centre - middle) / half, crest = field.crest - 0.16 * u * u;
        const ground = Math.max(field.ground(cx + centre - length / 2, zd), field.ground(cx + centre, zd), field.ground(cx + centre + length / 2, zd));
        const y = ground + 0.03 + radius + layer * layerStep;
        if (layer > 0 && y + radius > crest) continue;
        // Sloping, bowed footprint: the upstream face (higher z) is gentle, the crest sits on the downstream side of the base.
        const z = zd + 0.9 * (1 - u * u) - (0.45 * rise) + thickness / 2 - (row + 0.5) * thickness / rows + (random() - 0.5) * 0.14;
        pieces.push({
          x: cx + centre, y, z, yaw: (random() - 0.5) * 0.5 - Math.atan(1.8 * u / half),
          roll: Math.atan2(field.ground(cx + centre + length / 2, zd) - field.ground(cx + centre - length / 2, zd), length) * 0.5 * (1 - rise) + (random() - 0.5) * 0.08,
          length, radius, layer, key: layer + (1 - Math.abs(u)) * 1.3 + random() * 0.5, tint: random(),
        });
      }
    }
  }
  return pieces.sort((a, b) => a.key - b.key);
}
/** Sticks still to be fetched when the walk begins. */
export const sticksToPlace = openGap;

/** A stick gnawed to a point at both ends: unit length along x, unit radius. */
function stickGeometry(): THREE.BufferGeometry {
  const geometry = new THREE.CylinderGeometry(1, 1, 1, 7, 6, false);
  geometry.rotateZ(Math.PI / 2);
  const positions = geometry.getAttribute('position');
  for (let index = 0; index < positions.count; index++) {
    const x = positions.getX(index), taper = THREE.MathUtils.clamp((0.5 - Math.abs(x)) / 0.09, 0.14, 1);
    positions.setY(index, positions.getY(index) * taper); positions.setZ(index, positions.getZ(index) * taper);
  }
  geometry.computeVertexNormals();
  return geometry;
}
function barkTexture(): THREE.CanvasTexture | undefined {
  if (!hasCanvas()) return undefined;
  const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 64;
  const context = canvas.getContext('2d'); if (!context) return undefined;
  context.fillStyle = '#9a8666'; context.fillRect(0, 0, 128, 64);
  const random = generator(77);
  for (let index = 0; index < 90; index++) {
    context.strokeStyle = `rgba(${random() < 0.5 ? '52,38,24' : '210,190,150'},${0.15 + random() * 0.3})`; context.lineWidth = 0.6 + random() * 1.6;
    const y = random() * 64, x = random() * 128; context.beginPath(); context.moveTo(x, y); context.lineTo(x + 14 + random() * 40, y + (random() - 0.5) * 3); context.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(2, 1);
  return texture;
}
const barkTints = ['#8a7556', '#a1906d', '#7b6a4e', '#b8a47e', '#9a8668', '#c4b38e'].map(hex => new THREE.Color(hex));

class Dam {
  readonly group = new THREE.Group();
  private readonly sticks: THREE.InstancedMesh; private readonly twigs: THREE.InstancedMesh; private readonly mud: THREE.InstancedMesh;
  private readonly matrices: THREE.Matrix4[] = []; private readonly twigMatrices: THREE.Matrix4[][] = []; private readonly mudMatrices: THREE.Matrix4[] = [];
  placed: boolean[];
  readonly pieces: DamPiece[];
  constructor(pieces: DamPiece[]) {
    this.pieces = pieces;
    this.group.name = 'Beaver dam';
    const barkMap = barkTexture(), bark = new THREE.MeshStandardMaterial({ color: '#ffffff', map: barkMap, roughness: 0.92 });
    this.sticks = new THREE.InstancedMesh(stickGeometry(), bark, pieces.length);
    this.twigs = new THREE.InstancedMesh(stickGeometry(), new THREE.MeshStandardMaterial({ color: '#8f7d5c', roughness: 0.95 }), pieces.length * 7);
    this.mud = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: '#4a3d2c', roughness: 1 }), pieces.length);
    const random = generator(5), object = new THREE.Object3D();
    pieces.forEach((piece, index) => {
      object.position.set(piece.x, piece.y, piece.z); object.rotation.set(0, piece.yaw, piece.roll, 'YZX'); object.scale.set(piece.length, piece.radius, piece.radius); object.updateMatrix();
      this.matrices.push(object.matrix.clone());
      this.sticks.setColorAt(index, barkTints[Math.floor(piece.tint * barkTints.length)]);
      const spare: THREE.Matrix4[] = [];
      for (let twig = 0; twig < 7; twig++) {
        // Brush poking out of the mound in every direction: short twigs and longer branches, some standing well up from the surface.
        const along = (random() - 0.5) * piece.length * 0.9, yaw = piece.yaw + (random() - 0.5) * 3.4, lift = 0.05 + random() * 0.9;
        object.position.set(piece.x + Math.cos(piece.yaw) * along, piece.y + 0.02, piece.z - Math.sin(piece.yaw) * along); object.rotation.set(0, yaw, lift, 'YZX'); object.scale.set(0.2 + random() * 0.55, 0.011 + random() * 0.008, 0.011 + random() * 0.008); object.updateMatrix();
        spare.push(object.matrix.clone());
      }
      this.twigMatrices.push(spare);
      object.position.set(piece.x + (random() - 0.5) * 0.4, piece.y - piece.radius * 0.2, piece.z + (random() - 0.5) * 0.4); object.rotation.set(0, random() * 6, 0); object.scale.set(0.14 + random() * 0.18, 0.03 + random() * 0.03, 0.1 + random() * 0.12); object.updateMatrix();
      this.mudMatrices.push(object.matrix.clone());
    });
    for (const mesh of [this.sticks, this.twigs, this.mud]) { mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; this.group.add(mesh); }
    this.placed = pieces.map(() => false);
  }
  get remaining(): number { return this.placed.filter(done => !done).length; }
  /** Shows exactly the placed pieces. */
  refresh(): void {
    let stickCount = 0, twigCount = 0;
    this.placed.forEach((done, index) => {
      if (!done) return;
      this.sticks.setMatrixAt(stickCount, this.matrices[index]);
      this.sticks.setColorAt(stickCount, barkTints[Math.floor(this.pieces[index].tint * barkTints.length)]);
      this.mud.setMatrixAt(stickCount, this.mudMatrices[index]);
      stickCount++;
      for (const matrix of this.twigMatrices[index]) this.twigs.setMatrixAt(twigCount++, matrix);
    });
    this.sticks.count = stickCount; this.mud.count = stickCount; this.twigs.count = twigCount;
    for (const mesh of [this.sticks, this.twigs, this.mud]) { mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }
  }
  /** All but `open` sticks are in place when the walk begins: the lowest rows go first, so the river is blocked and the gap is at the crest. */
  reset(open: number): void {
    const count = Math.max(0, this.pieces.length - open);
    this.placed = this.pieces.map((_, index) => index < count);
    this.refresh();
  }
}

// --- Saplings ----------------------------------------------------------------------------------------------------------

const withColor = (geometry: THREE.BufferGeometry, color: THREE.Color, jitter = 0, random?: () => number): THREE.BufferGeometry => {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry; flat.deleteAttribute('uv');
  const count = flat.getAttribute('position').count, colors = new Float32Array(count * 3), shade = new THREE.Color();
  for (let index = 0; index < count; index++) { shade.copy(color); if (jitter && random) shade.offsetHSL(0, 0, (random() - 0.5) * jitter); colors.set([shade.r, shade.g, shade.b], index * 3); }
  flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return flat;
};

/** A young aspen: slim pale trunk, a few ascending branches, round green leaf clusters. */
function saplingGeometry(random: () => number): { geometry: THREE.BufferGeometry; height: number } {
  const height = 2.3 + random() * 1.5, radius = 0.03 + random() * 0.016, lean = (random() - 0.5) * 0.35;
  const parts: THREE.BufferGeometry[] = [];
  parts.push(withColor(loft([st(0, -0.02, 0, radius * 1.15), st(lean * 0.2, height * 0.3, 0, radius * 0.85), st(lean * 0.6, height * 0.65, 0, radius * 0.55), st(lean, height, 0, radius * 0.2)], { radial: 7, steps: 4 }), new THREE.Color('#8f957a'), 0.08, random));
  const leafGreens = ['#587d32', '#6a8f3a', '#7a9d45', '#4f7430'].map(hex => new THREE.Color(hex));
  const clump = (x: number, y: number, z: number, size: number) => {
    const sphere = new THREE.IcosahedronGeometry(size, 1), positions = sphere.getAttribute('position');
    for (let index = 0; index < positions.count; index++) {
      const k = 0.78 + random() * 0.42; positions.setXYZ(index, positions.getX(index) * k, positions.getY(index) * k * 0.72, positions.getZ(index) * k);
    }
    sphere.translate(x, y, z); sphere.computeVertexNormals();
    parts.push(withColor(sphere, leafGreens[Math.floor(random() * leafGreens.length)], 0.12, random));
  };
  const branches = 5 + Math.floor(random() * 3);
  for (let index = 0; index < branches; index++) {
    const along = 0.42 + (index / branches) * 0.52, angle = index * 2.4 + random(), reach = 0.35 + (1 - along) * 0.6 + random() * 0.2;
    const root = new THREE.Vector3(lean * along, height * along, 0), tip = root.clone().add(new THREE.Vector3(Math.cos(angle) * reach, 0.28 + random() * 0.3, Math.sin(angle) * reach));
    const mid = root.clone().lerp(tip, 0.5).add(new THREE.Vector3(0, 0.06, 0));
    parts.push(withColor(loft([st(root.x, root.y, root.z, 0.014), st(mid.x, mid.y, mid.z, 0.01), st(tip.x, tip.y, tip.z, 0.005)], { radial: 5, steps: 3 }), new THREE.Color('#7e8268'), 0, random));
    clump(tip.x, tip.y + 0.04, tip.z, 0.17 + random() * 0.1); if (random() < 0.5) clump(mid.x, mid.y + 0.1, mid.z, 0.12 + random() * 0.06);
  }
  clump(lean, height + 0.04, 0, 0.2 + random() * 0.08);
  return { geometry: mergeGeometries(parts)!, height };
}
const saplingMaterial = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });

class Sapling {
  readonly pivot = new THREE.Group(); readonly stump: THREE.Mesh; private readonly body: THREE.Mesh;
  state: 'standing' | 'falling' | 'down' = 'standing'; pieces = 4; fall = 0; direction = new THREE.Vector2(1, 0); height: number;
  claimed = false; shake = 0;
  readonly x: number; readonly y: number; readonly z: number;
  constructor(x: number, y: number, z: number, seed: number, material: THREE.Material) {
    this.x = x; this.y = y; this.z = z;
    const { geometry, height } = saplingGeometry(generator(seed));
    this.height = height;
    this.body = new THREE.Mesh(geometry, material); this.body.castShadow = true; this.pivot.add(this.body); this.pivot.position.set(x, y, z);
    const radius = 0.042;
    this.stump = new THREE.Mesh(withColor(loft([st(0, -0.05, 0, radius * 1.25), st(0, 0.14, 0, radius), st(0, 0.26, 0, radius * 0.55), st(0, 0.35, 0, radius * 0.1)], { radial: 8, steps: 3 }), new THREE.Color('#d9c291'), 0.1, generator(seed + 1)), material);
    this.stump.position.set(x, y, z); this.stump.visible = false; this.stump.castShadow = true;
    this.reset();
  }
  reset(): void { this.state = 'standing'; this.pieces = 4; this.fall = 0; this.claimed = false; this.shake = 0; this.stump.visible = false; this.pivot.visible = true; this.apply(); }
  /** Where along a felled trunk the beaver works, as a point on the ground. */
  logPoint(fraction: number): THREE.Vector2 { return new THREE.Vector2(this.x + this.direction.x * this.height * this.scale() * fraction, this.z + this.direction.y * this.height * this.scale() * fraction); }
  scale(): number { return this.state === 'down' ? 0.35 + this.pieces / 4 * 0.65 : 1; }
  topple(direction: THREE.Vector2): void { this.state = 'falling'; this.fall = 0; this.direction.copy(direction).normalize(); this.stump.visible = true; }
  update(delta: number, elapsed: number): void {
    if (this.state === 'falling') {
      this.fall = Math.min(1, this.fall + delta / 1.7);
      if (this.fall >= 1) this.state = 'down';
    }
    this.shake = Math.max(0, this.shake - delta);
    this.apply(elapsed);
  }
  private apply(elapsed = 0): void {
    // Rotation about the base: the tree leans away along `direction`, accelerating, and ends propped on its crown.
    const eased = this.state === 'standing' ? 0 : this.fall * this.fall * (3 - 2 * this.fall) * 1.46;
    const axis = new THREE.Vector3(this.direction.y, 0, -this.direction.x).normalize();
    this.pivot.quaternion.setFromAxisAngle(axis, eased);
    if (this.state === 'standing' && this.shake > 0) this.pivot.rotation.set(Math.sin(elapsed * 40) * 0.01 * this.shake, 0, Math.cos(elapsed * 33) * 0.01 * this.shake);
    this.pivot.scale.setScalar(this.scale());
    this.pivot.visible = this.state !== 'down' || this.pieces > 0;
  }
}

// --- The beaver --------------------------------------------------------------------------------------------------------

interface Rig { pivot: THREE.Group; head: THREE.Group; jaw: THREE.Group; armL: THREE.Group; armR: THREE.Group; legL: THREE.Group; legR: THREE.Group; tail: THREE.Group; held: THREE.Group }
let template: THREE.Group | undefined;

function tailTexture(): THREE.CanvasTexture | undefined {
  if (!hasCanvas()) return undefined;
  const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 128;
  const context = canvas.getContext('2d'); if (!context) return undefined;
  context.fillStyle = '#3b3430'; context.fillRect(0, 0, 128, 128);
  for (let row = 0; row < 16; row++) for (let column = 0; column < 12; column++) {
    context.fillStyle = (row + column) % 2 ? 'rgba(20,16,14,0.55)' : 'rgba(86,76,68,0.4)';
    context.beginPath(); context.ellipse(column * 11 + (row % 2) * 5.5, row * 8, 5.6, 4.6, 0, 0, Math.PI * 2); context.fill();
  }
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; return texture;
}

function buildBeaver(): THREE.Group {
  const root = new THREE.Group(); root.name = 'Eurasian beaver';
  const pivot = new THREE.Group(); pivot.name = 'pivot'; pivot.position.set(0, 0, -0.1);
  const rig = new THREE.Group(); rig.position.z = 0.1; pivot.add(rig); root.add(pivot);
  const fur = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.94 });
  // Guard hairs and clumping: the coat darkens and lightens in streaks that run along the body.
  const coat: (t: number, n: THREE.Vector3, out: THREE.Color) => void = (t, n, out) => { out.multiplyScalar(0.9 + 0.14 * Math.sin(n.x * 31 + n.z * 23 + t * 57) * Math.cos(n.y * 37 + t * 19) + 0.05 * Math.sin(t * 130 + n.x * 9)); };
  const colour = (color: string, belly: string) => ({ color, belly, tint: coat });
  // A body of one piece: rump, barrel, shoulders and a thick neck that runs on into the head, so no gap shows between them.
  const body = new THREE.Mesh(loft([st(0, 0.14, -0.35, 0.065, 0.06), st(0, 0.185, -0.22, 0.15, 0.14), st(0, 0.21, -0.04, 0.19, 0.175), st(0, 0.225, 0.14, 0.175, 0.17), st(0, 0.245, 0.29, 0.14, 0.14), st(0, 0.255, 0.38, 0.112, 0.112)], { radial: 18, steps: 5, capStart: 0.7, capEnd: 0.4, ...colour('#5b3d26', '#86653f') }), fur);
  body.castShadow = true; rig.add(body);
  const head = new THREE.Group(); head.name = 'head'; head.position.set(0, 0.265, 0.33); rig.add(head);
  // Skull and cheeks, a blunt tapering muzzle; it starts well back inside the neck.
  const skull = new THREE.Mesh(loft([st(0, 0, -0.07, 0.105, 0.098), st(0, 0.004, 0.03, 0.12, 0.108), st(0, 0, 0.12, 0.103, 0.094), st(0, -0.02, 0.2, 0.072, 0.068), st(0, -0.033, 0.255, 0.05, 0.05)], { radial: 16, steps: 5, capEnd: 0.6, ...colour('#523620', '#7a5a3a') }), fur);
  skull.castShadow = true; head.add(skull);
  const blob = (rx: number, ry: number, rz: number, color: string, jitter = 0): THREE.Mesh => {
    const geometry = new THREE.SphereGeometry(1, 14, 10); geometry.scale(rx, ry, rz);
    const mesh = new THREE.Mesh(withColor(geometry, new THREE.Color(color), jitter, generator(Math.round(rx * 9973 + rz * 331))), fur); mesh.castShadow = true; return mesh;
  };
  const dark = new THREE.MeshStandardMaterial({ color: '#1b1511', roughness: 0.45 }), eyeMat = new THREE.MeshStandardMaterial({ color: '#050403', roughness: 0.1 }), glintMat = new THREE.MeshBasicMaterial({ color: '#f4efe6' });
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 8), dark); nose.scale.set(1.15, 0.8, 0.85); nose.position.set(0, -0.026, 0.292); head.add(nose);
  for (const side of [-1, 1]) {
    // Small furry round ears set low on the sides of the head, a pale rim inside.
    const ear = blob(0.026, 0.03, 0.012, '#4a2f1d'); ear.position.set(side * 0.085, 0.07, -0.005); ear.rotation.set(0, side * 0.9, side * 0.3); head.add(ear);
    // The eye sits on the surface of the skull, small and dark, with a glint.
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 8), eyeMat); eye.position.set(side * 0.099, 0.032, 0.115); head.add(eye);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.0042, 6, 5), glintMat); glint.position.set(side * 0.1065, 0.039, 0.122); head.add(glint);
    // A heavy brow and plump muzzle sides.
    const brow = blob(0.03, 0.014, 0.05, '#4a3020'); brow.position.set(side * 0.082, 0.052, 0.115); brow.rotation.y = side * 0.25; head.add(brow);
    const cheek = blob(0.04, 0.045, 0.07, '#6a4a30'); cheek.position.set(side * 0.055, -0.04, 0.2); head.add(cheek);
    // Whiskers.
    for (let k = 0; k < 4; k++) {
      const whisker = new THREE.Mesh(new THREE.CylinderGeometry(0.0006, 0.0003, 0.1, 3), new THREE.MeshStandardMaterial({ color: '#cfc6b4', roughness: 0.6 }));
      whisker.geometry.translate(0, 0.05, 0); whisker.position.set(side * 0.03, -0.03 + (k % 2) * 0.014, 0.265 - k * 0.008); whisker.rotation.set(Math.PI / 2 - 0.35 + k * 0.17, 0, -side * (1.1 + k * 0.1) + Math.PI / 2 * 0); whisker.rotation.z = -side * (1.15 + k * 0.1); head.add(whisker);
    }
  }
  // Orange incisors: the beaver's one conspicuous feature, set just under the muzzle.
  const incisor = new THREE.MeshStandardMaterial({ color: '#c8651f', roughness: 0.4 });
  for (const side of [-1, 1]) { const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.034, 0.01), incisor); tooth.position.set(side * 0.0085, -0.07, 0.272); head.add(tooth); }
  const jaw = new THREE.Group(); jaw.name = 'jaw'; jaw.position.set(0, -0.055, 0.1); head.add(jaw);
  const chin = blob(0.05, 0.03, 0.085, '#7a5a3a'); chin.position.set(0, -0.014, 0.085); jaw.add(chin);
  const held = new THREE.Group(); held.name = 'held'; held.position.set(0, -0.07, 0.262); head.add(held);
  const limb = (name: string, x: number, y: number, z: number, build: (group: THREE.Group) => void) => { const group = new THREE.Group(); group.name = name; group.position.set(x, y, z); build(group); rig.add(group); return group; };
  const paws = new THREE.MeshStandardMaterial({ color: '#34261b', roughness: 0.85 });
  const arm = (name: string, side: number) => limb(name, side * 0.12, 0.14, 0.21, group => {
    // Slim forelimb: furred up to the wrist, then a bare dark hand with fingers and claws.
    const upper = new THREE.Mesh(loft([st(0, 0.01, 0, 0.046, 0.05), st(0, -0.06, 0.005, 0.034, 0.034), st(0, -0.115, 0.012, 0.023, 0.025)], { radial: 10, steps: 3, capStart: 0.6, ...colour('#523620', '#6e4e32') }), fur);
    upper.castShadow = true; group.add(upper);
    const hand = new THREE.Mesh(loft([st(0, -0.11, 0.012, 0.022, 0.015), st(0, -0.13, 0.04, 0.03, 0.012), st(0, -0.135, 0.065, 0.028, 0.008)], { radial: 8, steps: 3, capEnd: 0.8 }), paws); group.add(hand);
    for (let finger = -1; finger <= 1; finger++) { const claw = new THREE.Mesh(new THREE.ConeGeometry(0.004, 0.018, 5), dark); claw.position.set(finger * 0.011, -0.137, 0.08); claw.rotation.x = Math.PI / 2; group.add(claw); }
  });
  const leg = (name: string, side: number) => limb(name, side * 0.135, 0.125, -0.13, group => {
    // A heavy haunch, a short shin and a long, flat, webbed hind foot.
    const thigh = blob(0.085, 0.11, 0.135, '#523620'); thigh.position.y = -0.015; group.add(thigh);
    const shin = new THREE.Mesh(loft([st(0, -0.05, 0.02, 0.045, 0.05), st(0, -0.1, 0.045, 0.026, 0.026)], { radial: 8, steps: 2, ...colour('#4a3020', '#5e4430') }), fur); group.add(shin);
    const foot = new THREE.Mesh(loft([st(side * 0.004, -0.108, 0.04, 0.022, 0.012), st(side * 0.006, -0.116, 0.115, 0.05, 0.008), st(side * 0.006, -0.118, 0.185, 0.058, 0.006)], { radial: 10, steps: 4, capEnd: 0.5 }), paws);
    foot.castShadow = true; group.add(foot);
  });
  const armL = arm('armL', 1), armR = arm('armR', -1), legL = leg('legL', 1), legR = leg('legR', -1);
  const tail = limb('tail', 0, 0.11, -0.33, group => {
    const paddle = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10), new THREE.MeshStandardMaterial({ color: '#ffffff', map: tailTexture(), roughness: 0.55 }));
    paddle.scale.set(0.095, 0.014, 0.17); paddle.position.z = -0.17; paddle.castShadow = true; group.add(paddle);
  });
  return root;
}

export function createBeaver(): THREE.Group {
  template ??= buildBeaver();
  return template.clone();
}
function rigOf(mesh: THREE.Group): Rig {
  const find = (name: string) => mesh.getObjectByName(name) as THREE.Group;
  return { pivot: find('pivot'), head: find('head'), jaw: find('jaw'), armL: find('armL'), armR: find('armR'), legL: find('legL'), legR: find('legR'), tail: find('tail'), held: find('held') };
}

// --- Behaviour -------------------------------------------------------------------------------------------------------

interface Pt { x: number; z: number }
type Step =
  | { type: 'go'; path: Pt[]; speed: number; hurry?: boolean }
  | { type: 'fell'; sapling: Sapling; time: number }
  | { type: 'cut'; sapling: Sapling; time: number }
  | { type: 'place'; piece: number; time: number }
  | { type: 'eat'; time: number }
  | { type: 'float'; time: number; goal?: Pt; entered?: boolean }
  | { type: 'wait'; time: number; then?: () => void }
  | { type: 'hide' };
type Mode = 'walk' | 'swim' | 'dive' | 'gnaw' | 'sit' | 'place' | 'cut' | 'watch';

export interface Beaver {
  mesh: THREE.Group; animal: AnimalInstance; rig: Rig;
  x: number; z: number; y: number; heading: number; speed: number; mode: Mode;
  steps: Step[]; time: number; phase: number; seed: number; wake: number;
  rear: number; sink: number; chew: number; arms: number; headDown: number; slap: number;
  carry: THREE.Group | null; piece: number; swimming: boolean; hidden: boolean; fleeing: boolean; index: number;
  /** True when the stick being fetched is a meal rather than building material. */
  food: boolean;
  /** Smoothed turning rate and last frame's heading: a beaver that pivots on land shuffles its feet. */
  yawRate?: number; lastHeading?: number;
}

export class BeaverLife {
  readonly beavers: Beaver[] = [];
  readonly dam: Dam;
  readonly saplings: Sapling[] = [];
  readonly group = new THREE.Group();
  private elapsed = 0;
  private readonly random: () => number;
  private readonly claims = new Set<number>();
  /** Called with x, z, size whenever a beaver disturbs the water. */
  disturb?: (x: number, z: number, size: number) => void;

  private readonly field: BeaverField;
  constructor(parent: THREE.Object3D, field: BeaverField, random: () => number) {
    this.field = field; this.random = random; this.group.name = 'Beaver site';
    this.dam = new Dam(planDam(field));
    this.group.add(this.dam.group);
    const material = saplingMaterial(), placer = generator(907);
    for (let attempt = 0; attempt < 200 && this.saplings.length < 11; attempt++) {
      const z = field.damZ + 11.5 - placer() * 12, x = field.center(z) - field.edge(z, -1) - 1.4 - placer() * 5.2;
      if (this.saplings.some(other => Math.hypot(other.x - x, other.z - z) < 1.5)) continue;
      const sapling = new Sapling(x, field.ground(x, z), z, 1000 + this.saplings.length * 17, material);
      this.saplings.push(sapling); this.group.add(sapling.pivot, sapling.stump);
    }
    parent.add(this.group);
    for (let index = 0; index < 2; index++) this.spawn(index);
    this.reset();
  }

  get animals(): AnimalInstance[] { return this.beavers.map(beaver => beaver.animal); }
  get progress(): number { return 1 - this.dam.remaining / this.dam.pieces.length; }
  get finished(): boolean { return this.dam.remaining === 0; }

  private spawn(index: number): void {
    const mesh = createBeaver(); mesh.scale.setScalar(index ? 0.92 : 1.05); mesh.rotation.order = 'YXZ'; this.group.add(mesh);
    mesh.userData.animalKind = 'beaver';
    const animal: AnimalInstance = { kind: 'beaver', mesh, mood: 'idle', direction: new THREE.Vector3(0, 0, 1), phase: this.random() * 6, home: new THREE.Vector3() };
    this.beavers.push({
      mesh, animal, rig: rigOf(mesh), x: 0, z: 0, y: 0, heading: 0, speed: 0, mode: 'swim', steps: [], time: 0, phase: this.random() * 6, seed: this.random() * 100, wake: 0,
      rear: 0, sink: 0, chew: 0, arms: 0, headDown: 0, slap: -9, carry: null, piece: -1, swimming: true, hidden: false, fleeing: false, index, food: false,
    });
  }

  reset(): void {
    this.dam.reset(sticksToPlace); this.claims.clear();
    for (const sapling of this.saplings) sapling.reset();
    this.reported = this.progress; this.field.setProgress(this.progress);
    this.beavers.forEach((beaver, index) => {
      this.dropCarry(beaver);
      const z = this.field.damZ + 5 + index * 3.5, x = this.field.center(z) + (index ? 1.1 : -1.0);
      Object.assign(beaver, { x, z, heading: this.random() * 6, speed: 0, mode: 'swim', steps: [], time: 0, rear: 0, sink: 0, chew: 0, arms: 0, headDown: 0, slap: -9, piece: -1, hidden: false, fleeing: false, swimming: true, food: false });
      beaver.y = (this.field.surface(x, z) ?? this.field.ground(x, z));
      Object.assign(beaver.animal, { mood: 'idle', warning: undefined }); delete beaver.mesh.userData.callAt;
      beaver.mesh.visible = true; beaver.animal.home.set(x, beaver.y, z);
      beaver.steps = [{ type: 'float', time: 2 + index * 4 }];
      this.pose(beaver, 0);
    });
  }

  // -- geometry helpers --
  private shore(z: number): Pt { return { x: this.field.center(z) - this.field.edge(z, -1) + 0.1, z }; }
  /** A point on the west side of the pool at height z, far enough from the bank for a beaver to swim (not wade). */
  private inWater(z: number): Pt {
    const centre = this.field.center(z); let best = 0;
    for (let distance = 0; distance <= this.field.edge(z, -1); distance += 0.1) {
      if (this.depthAt(centre - distance, z) >= 0.32) best = distance; else if (distance > 0.4) break;
    }
    return { x: centre - Math.max(0, best - 0.15), z };
  }
  private depthAt(x: number, z: number): number { const level = this.field.surface(x, z); return level === undefined ? 0 : level - this.field.ground(x, z); }
  private deep(x: number, z: number): boolean { return this.depthAt(x, z) > 0.16; }
  private standPoint(piece: DamPiece): Pt {
    const z = Math.max(piece.z + 1.1, this.field.damZ + 1.5), cx = this.field.center(z);
    return { x: THREE.MathUtils.clamp(piece.x, cx - this.field.edge(z, -1) + 0.6, cx + this.field.edge(z, 1) - 0.6), z };
  }
  /** Route from wherever the beaver stands into water deep enough to swim. */
  private toWater(from: Pt): Pt[] { return this.depthAt(from.x, from.z) > 0.02 ? [this.inWater(from.z)] : [this.shore(from.z), this.inWater(from.z)]; }
  private poolPoint(): Pt {
    const zd = this.field.damZ, z = zd + 3 + this.random() * 9, cx = this.field.center(z);
    return { x: cx + (this.random() * 2 - 1) * Math.max(0.5, Math.min(this.field.edge(z, -1), this.field.edge(z, 1)) - 1), z };
  }
  /** Where a scared beaver swims to vanish: somewhere in the pool away from the walker (either bank, varying distance), or into its lodge in the dam. */
  private hidePoint(viewer: THREE.Vector3, from: Pt): Pt {
    const zd = this.field.damZ, here = Math.hypot(from.x - viewer.x, from.z - viewer.z);
    const options: Pt[] = [];
    for (const offset of [16, 12, 8, 5]) {
      const z = zd + offset, cx = this.field.center(z), room = Math.max(0.6, Math.min(this.field.edge(z, -1), this.field.edge(z, 1)) - 1);
      for (const side of [-1, 1]) options.push({ x: cx + side * Math.min(1.4, room), z });
    }
    // Never swim toward the walker: keep only spots at least as far from them as the beaver is now (fall back to the farthest few).
    options.sort((a, b) => Math.hypot(b.x - viewer.x, b.z - viewer.z) - Math.hypot(a.x - viewer.x, a.z - viewer.z));
    const away = options.filter(point => Math.hypot(point.x - viewer.x, point.z - viewer.z) >= here);
    const pool = away.length ? away : options.slice(0, 3);
    const lodgeZ = zd + 0.9, lodgeX = this.field.center(lodgeZ) + (this.random() * 2 - 1) * Math.max(0.3, Math.min(this.field.edge(lodgeZ, -1), this.field.edge(lodgeZ, 1)) - 1.2);
    const lodge = { x: lodgeX, z: lodgeZ };
    const lodgeOk = Math.hypot(lodge.x - viewer.x, lodge.z - viewer.z) >= here * 0.8;
    if (lodgeOk && this.random() < 0.4) return lodge;
    return pool[Math.floor(this.random() * pool.length)];
  }

  private dropCarry(beaver: Beaver): void {
    if (beaver.carry) { beaver.carry.removeFromParent(); beaver.carry = null; }
    if (beaver.piece >= 0) { this.claims.delete(beaver.piece); beaver.piece = -1; }
  }

  private nextPiece(): number {
    for (let index = 0; index < this.dam.pieces.length; index++) if (!this.dam.placed[index] && !this.claims.has(index)) return index;
    return -1;
  }

  /** Decide what to do next. Dam unfinished: fetch another stick. Finished: eat bark, float, rest. */
  private plan(beaver: Beaver): void {
    const here: Pt = { x: beaver.x, z: beaver.z };
    const logs = () => this.saplings.filter(sapling => sapling.state === 'down' && sapling.pieces > 0).sort((a, b) => Math.hypot(a.x - here.x, a.z - here.z) - Math.hypot(b.x - here.x, b.z - here.z));
    const hungry = this.finished || this.nextPiece() < 0;
    if (!hungry || this.random() < 0.35) {
      const log = logs()[0], tree = log ? undefined : this.pickTree(here);
      if (log) { this.fetchStick(beaver, log, hungry); return; }
      if (tree) { this.fell(beaver, tree, hungry); return; }
    }
    beaver.steps = [{ type: 'float', time: 10 + this.random() * 14 }];
  }

  private pickTree(from: Pt): Sapling | undefined {
    return this.saplings.filter(sapling => sapling.state === 'standing' && !sapling.claimed).sort((a, b) => Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z))[0];
  }

  /** Land route to a spot: from the pool, wade out onto the bank first. */
  private overland(beaver: Beaver, path: Pt[]): Step {
    return { type: 'go', path: this.deep(beaver.x, beaver.z) ? [this.shore(path[0].z), ...path] : path, speed: 1.1 };
  }

  private fell(beaver: Beaver, tree: Sapling, food: boolean): void {
    tree.claimed = true; beaver.food = food;
    // The tree falls toward the water, away from the beaver, so the beaver works from the land side.
    const toWater = Math.sign(this.field.center(tree.z) - tree.x) || 1;
    beaver.steps = [
      this.overland(beaver, [{ x: tree.x - toWater * 1.0, z: tree.z + 0.8 }, { x: tree.x - toWater * 0.14, z: tree.z }]),
      { type: 'fell', sapling: tree, time: 8 + this.random() * 4 },
    ];
  }

  private fetchStick(beaver: Beaver, log: Sapling, food: boolean): void {
    beaver.food = food;
    const spot = log.logPoint(0.45);
    beaver.steps = [this.overland(beaver, [{ x: spot.x, z: spot.y + 0.32 }]), { type: 'cut', sapling: log, time: 3.5 + this.random() * 1.5 }];
  }

  /** After gnawing a stick free: carry it to the dam, or sit down and eat it. */
  private afterCut(beaver: Beaver): void {
    if (beaver.food || this.finished || this.nextPiece() < 0) { beaver.food = true; beaver.steps = [{ type: 'eat', time: 16 + this.random() * 12 }]; return; }
    const piece = this.nextPiece(); this.claims.add(piece); beaver.piece = piece;
    const stand = this.standPoint(this.dam.pieces[piece]);
    beaver.steps = [{ type: 'go', path: [...this.toWater({ x: beaver.x, z: beaver.z }), { x: stand.x, z: stand.z + 0.8 }, stand], speed: 0.95 }, { type: 'place', piece, time: 3.2 }];
  }

  private carryStick(beaver: Beaver, long: boolean): void {
    this.dropCarry(beaver);
    const stick = new THREE.Group(), length = long ? 1.15 : 0.5;
    const wood = new THREE.Mesh(carryGeometry(), new THREE.MeshStandardMaterial({ color: '#b9a57d', roughness: 0.9 }));
    wood.scale.set(length, 0.017, 0.017); wood.position.x = length * 0.3; stick.add(wood);
    const random = generator(Math.floor(beaver.seed * 91 + this.elapsed * 7));
    const leaves = new THREE.MeshStandardMaterial({ color: '#678a37', roughness: 0.85, side: THREE.DoubleSide });
    for (let index = 0; index < 6; index++) {
      const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.06 + random() * 0.03, 0), leaves); leaf.scale.set(1, 0.4, 1);
      leaf.position.set(length * (0.35 + random() * 0.4), 0.02 + random() * 0.05, (random() - 0.5) * 0.1); stick.add(leaf);
    }
    stick.rotation.y = long ? 1.15 : 0; beaver.carry = stick; beaver.rig.held.add(stick);
  }

  update(delta: number, viewer: THREE.Vector3, hooks?: BeaverHooks): void {
    delta = Math.min(delta, 0.05); if (delta <= 0) return;
    this.elapsed += delta;
    for (const sapling of this.saplings) sapling.update(delta, this.elapsed);
    for (const beaver of this.beavers) {
      const { animal } = beaver, distance = Math.hypot(viewer.x - beaver.x, viewer.z - beaver.z);
      if (hooks) {
        const warned = !!animal.warning, fled = animal.mood === 'fleeing';
        if (hooks.advance(animal, distance, delta)) {
          animal.mesh.userData.callAt = this.elapsed; animal.mesh.userData.callIndex = (animal.warning?.calls ?? 1) - 1; beaver.slap = this.elapsed;
          hooks.cry(animal, distance, !warned);
        }
        if (!fled && animal.mood === 'fleeing') hooks.flee(animal);
      }
      if (animal.warning) { this.watch(beaver, viewer, delta); continue; }
      if (animal.mood === 'fleeing') { this.flee(beaver, viewer, delta); continue; }
      if (beaver.hidden) this.surface(beaver);
      if (animal.mood === 'alert') { this.watch(beaver, viewer, delta); continue; }
      beaver.fleeing = false;
      if (!beaver.steps.length) this.plan(beaver);
      this.run(beaver, delta);
    }
    // The pool follows the dam: tell the world whenever a stick has been added.
    const progress = this.progress;
    if (Math.abs(progress - this.reported) > 1e-6) { this.reported = progress; this.field.setProgress(progress); }
  }
  private reported = 0.5;

  /** Freezes and faces the walker: on land the beaver rears up for a better look, in water it floats still. */
  private watch(beaver: Beaver, viewer: THREE.Vector3, delta: number): void {
    beaver.speed = approach(beaver.speed, 0, 6, delta);
    const goal = Math.atan2(viewer.x - beaver.x, viewer.z - beaver.z);
    beaver.heading += THREE.MathUtils.clamp(angleDifference(goal, beaver.heading), -2.2 * delta, 2.2 * delta);
    beaver.mode = beaver.swimming ? 'swim' : 'watch';
    this.pose(beaver, delta);
  }

  /** Dive and swim off under water; the beaver stays out of sight until the walker has gone. */
  private flee(beaver: Beaver, viewer: THREE.Vector3, delta: number): void {
    if (!beaver.fleeing) {
      beaver.fleeing = true; this.dropCarry(beaver);
      for (const sapling of this.saplings) if (sapling.state === 'standing' && sapling.claimed && !this.beavers.some(other => other !== beaver && other.steps.some(step => step.type === 'fell' && step.sapling === sapling))) sapling.claimed = false;
      const path: Pt[] = [];
      if (!this.deep(beaver.x, beaver.z)) path.push(...this.toWater(beaver));
      path.push(this.hidePoint(viewer, beaver));
      beaver.steps = [{ type: 'go', path, speed: 2.6, hurry: true }, { type: 'hide' }];
    }
    this.run(beaver, delta);
  }

  private surface(beaver: Beaver): void {
    beaver.hidden = false; beaver.mesh.visible = true; beaver.steps = []; beaver.fleeing = false; beaver.time = 0;
  }

  private run(beaver: Beaver, delta: number): void {
    const step = beaver.steps[0];
    if (!step) { this.pose(beaver, delta); return; }
    const face = (goal: number, rate = 4) => { beaver.heading += THREE.MathUtils.clamp(angleDifference(goal, beaver.heading), -rate * delta, rate * delta); };
    const stand = () => { beaver.speed = approach(beaver.speed, 0, 8, delta); };
    switch (step.type) {
      case 'go': {
        const target = step.path[0], dx = target.x - beaver.x, dz = target.z - beaver.z;
        const remaining = Math.hypot(dx, dz);
        if (remaining < 0.22) { step.path.shift(); if (!step.path.length) beaver.steps.shift(); break; }
        const turn = angleDifference(Math.atan2(dx, dz), beaver.heading);
        face(Math.atan2(dx, dz), 5);
        const swimming = this.deep(beaver.x, beaver.z);
        beaver.speed = approach(beaver.speed, step.speed * Math.max(0.12, Math.cos(Math.min(1.4, Math.abs(turn)))) * Math.min(1, remaining / 0.6 + 0.3) * (swimming ? 1 : 0.85), 5, delta);
        beaver.x += Math.sin(beaver.heading) * beaver.speed * delta; beaver.z += Math.cos(beaver.heading) * beaver.speed * delta;
        beaver.mode = step.hurry && swimming ? 'dive' : swimming ? 'swim' : 'walk';
        beaver.phase += beaver.speed * delta * 7;
        break;
      }
      case 'fell': {
        const tree = step.sapling;
        face(Math.atan2(tree.x - beaver.x, tree.z - beaver.z)); stand(); beaver.mode = 'gnaw'; beaver.time += delta;
        if (beaver.time > step.time - 2.4) tree.shake = 2;
        if (beaver.time >= step.time) {
          beaver.time = 0;
          tree.topple(new THREE.Vector2(tree.x - beaver.x, tree.z - beaver.z));
          // Step back and watch it fall, then start work on the felled trunk.
          const spot = () => tree.logPoint(0.45);
          beaver.steps = [{ type: 'wait', time: 2.2, then: () => { beaver.steps = [{ type: 'go', path: [{ x: spot().x, z: spot().y + 0.32 }], speed: 1.1 }, { type: 'cut', sapling: tree, time: 3.5 }]; } }];
        }
        break;
      }
      case 'wait': {
        stand(); beaver.mode = beaver.swimming ? 'swim' : 'watch'; step.time -= delta;
        if (step.time <= 0) { beaver.steps.shift(); step.then?.(); }
        break;
      }
      case 'cut': {
        const log = step.sapling;
        face(Math.atan2(log.direction.x, log.direction.y)); stand(); beaver.mode = 'cut'; beaver.time += delta;
        if (beaver.time >= step.time) {
          beaver.time = 0; beaver.steps.shift();
          if (log.pieces > 0) { log.pieces--; this.carryStick(beaver, !beaver.food); this.afterCut(beaver); }
          else beaver.steps = [{ type: 'float', time: 4 }];
        }
        break;
      }
      case 'place': {
        const piece = this.dam.pieces[step.piece];
        face(0); stand(); beaver.mode = 'place'; beaver.time += delta;
        if (beaver.carry && beaver.time > 1.0) {
          // The stick lifts from the mouth onto the dam while the beaver tamps it down with both paws.
          const k = THREE.MathUtils.smoothstep(beaver.time, 1.0, 2.0);
          beaver.mesh.updateMatrixWorld(true);
          const from = beaver.rig.held.getWorldPosition(new THREE.Vector3()), at = from.lerp(new THREE.Vector3(piece.x, piece.y, piece.z), k);
          at.y += Math.sin(k * Math.PI) * 0.35;
          beaver.carry.position.copy(beaver.rig.held.worldToLocal(at));
          if (k >= 1) {
            this.dam.placed[step.piece] = true; this.dam.refresh(); this.dropCarry(beaver);
            this.disturb?.(piece.x, piece.z + 0.5, 0.5);
          }
        }
        if (beaver.time >= step.time) { beaver.time = 0; beaver.steps = [{ type: 'float', time: 1.2 + this.random() * 2 }]; }
        break;
      }
      case 'eat': {
        stand(); beaver.mode = 'sit'; beaver.time += delta;
        if (beaver.time >= step.time) { beaver.time = 0; beaver.steps.shift(); this.dropCarry(beaver); beaver.food = false; }
        break;
      }
      case 'float': {
        beaver.time += delta;
        if (!step.entered && !this.deep(beaver.x, beaver.z)) { step.entered = true; beaver.steps = [{ type: 'go', path: this.toWater(beaver), speed: 0.8 }, step]; break; }
        if (!step.goal || Math.hypot(step.goal.x - beaver.x, step.goal.z - beaver.z) < 0.4) {
          if (beaver.time > step.time) { beaver.time = 0; beaver.steps.shift(); break; }
          step.goal = this.poolPoint();
        }
        const turn = angleDifference(Math.atan2(step.goal.x - beaver.x, step.goal.z - beaver.z), beaver.heading);
        face(Math.atan2(step.goal.x - beaver.x, step.goal.z - beaver.z), 1.6);
        beaver.speed = approach(beaver.speed, Math.abs(turn) > 0.8 ? 0.1 : 0.34, 2, delta);
        beaver.x += Math.sin(beaver.heading) * beaver.speed * delta; beaver.z += Math.cos(beaver.heading) * beaver.speed * delta;
        beaver.mode = 'swim'; beaver.phase += beaver.speed * delta * 5;
        break;
      }
      case 'hide': if (!beaver.hidden) this.disturb?.(beaver.x, beaver.z, 0.9); beaver.speed = 0; beaver.mode = 'dive'; beaver.hidden = true; break;
    }
    this.pose(beaver, delta);
  }

  // -- animation --
  private pose(beaver: Beaver, delta: number): void {
    const { rig, mesh } = beaver, t = this.elapsed + beaver.seed, field = this.field;
    const level = field.surface(beaver.x, beaver.z), floor = field.ground(beaver.x, beaver.z);
    const wet = level !== undefined && level - floor > 0.16, wading = level !== undefined && level - floor > 0.03;
    beaver.swimming = wet;
    const mode = beaver.mode;
    const targetY = wet ? level! : floor;
    beaver.y = delta > 0 ? approach(beaver.y, targetY, 7, delta) : targetY;
    const slapAge = this.elapsed - beaver.slap;
    // Per-mode targets: rear = how far the body is raised on the hind legs and tail, sink = how deep it rides in the water.
    const target = { rear: 0, sink: wet ? 0.13 : 0, arms: 0, headDown: 0, chew: 0 };
    if (mode === 'dive') { target.sink = 0.55; target.arms = -0.9; }
    else if (mode === 'swim') { target.sink = 0.13 + (beaver.carry ? 0.02 : 0); target.arms = -1.0; target.rear = 0.05; }
    else if (mode === 'gnaw') { target.rear = 1.0; target.arms = 1.75; target.headDown = 0.12; target.chew = 1; }
    else if (mode === 'sit') { target.rear = 1.0; target.arms = 1.95; target.headDown = 0.2; target.chew = 1; }
    else if (mode === 'place') { target.rear = wet ? 0.65 : 0.9; target.arms = 1.5; target.headDown = 0.15; target.sink = wet ? 0.2 : 0; }
    else if (mode === 'cut') { target.headDown = 0.75; target.chew = 1; target.arms = 0.2; }
    else if (mode === 'watch') { target.rear = 0.55; target.arms = 0.7; target.headDown = -0.15; }
    if (wet && mode === 'watch') target.rear = 0.1;
    if (beaver.carry && mode !== 'place') target.headDown += 0.1;
    const rate = delta > 0 ? 6 : 100;
    beaver.rear = approach(beaver.rear, target.rear, rate, delta || 1); beaver.sink = approach(beaver.sink, target.sink, rate, delta || 1);
    beaver.arms = approach(beaver.arms, target.arms, rate, delta || 1); beaver.headDown = approach(beaver.headDown, target.headDown, rate, delta || 1); beaver.chew = approach(beaver.chew, target.chew, rate, delta || 1);
    beaver.yawRate = updateYawRate(beaver.yawRate ?? 0, beaver.lastHeading ?? beaver.heading, beaver.heading, delta); beaver.lastHeading = beaver.heading;
    const turn = turnPose({ yawRate: beaver.yawRate, speed: beaver.speed, length: 0.8 }), pivoting = !wet && turn.pivot && beaver.rear < 0.3 && mode !== 'dive';
    if (pivoting && delta > 0) beaver.phase += delta * turn.phaseRate * Math.PI * 2;
    const walk = !wet && mode === 'walk' ? Math.min(1, beaver.speed / 0.6) : 0, swing = Math.sin(beaver.phase) * Math.max(walk, pivoting ? turn.stepScale * 0.6 : 0);
    mesh.position.set(beaver.x, beaver.y, beaver.z); mesh.rotation.y = beaver.heading;
    // Hop and bob while walking, gentle roll when swimming.
    mesh.rotation.z = wet ? Math.sin(t * 1.3) * 0.02 : swing * 0.05;
    const bob = !wet && walk ? Math.abs(Math.sin(beaver.phase)) * 0.025 : wet ? Math.sin(t * 1.7) * 0.008 : 0;
    rig.pivot.position.set(0, bob - beaver.sink, -0.1);
    rig.pivot.rotation.x = -beaver.rear + (mode === 'swim' && beaver.speed > 0.5 ? 0.04 : 0);
    const chew = beaver.chew * Math.abs(Math.sin(t * (mode === 'cut' || mode === 'gnaw' ? 13 : 9)));
    rig.head.rotation.x = beaver.headDown + beaver.rear * 0.0 + (mode === 'gnaw' ? Math.sin(t * 6.5) * 0.12 * beaver.chew : 0) + (mode === 'sit' ? Math.sin(t * 4.5) * 0.06 * beaver.chew : 0) - beaver.rear * 0.25;
    rig.head.rotation.y = (mode === 'sit' ? Math.sin(t * 0.9) * 0.18 : mode === 'watch' ? Math.sin(t * 0.7) * 0.2 : mode === 'gnaw' ? Math.sin(t * 6.5 + 1) * 0.07 * beaver.chew : 0) + turn.headLead;
    rig.jaw.rotation.x = chew * 0.32;
    rig.armL.rotation.x = -beaver.arms + swing * 0.5 + (mode === 'place' ? Math.sin(t * 5) * 0.2 : mode === 'cut' ? Math.sin(t * 7) * 0.2 : 0);
    rig.armR.rotation.x = -beaver.arms - swing * 0.5 + (mode === 'place' ? Math.sin(t * 5 + 1) * 0.2 : 0);
    const paddle = wet ? Math.sin(t * 6 + beaver.phase) * 0.5 * Math.min(1, beaver.speed + 0.2) : 0;
    const flat = beaver.rear * 0.95; // keep the broad hind feet flat on the ground while the body rears
    rig.legL.rotation.x = -swing * 0.6 + flat + paddle * (mode === 'dive' ? 1.2 : 0.7); rig.legR.rotation.x = swing * 0.6 + flat - paddle * (mode === 'dive' ? 1.2 : 0.7);
    // The tail trails flat in the water, props the body when it rears, and slaps the surface as a warning.
    let tailPitch = wet ? 0.02 + Math.sin(t * 2 + 1) * 0.04 : 0.1 + beaver.rear * 0.55;
    let tailY = wet ? 0.14 : 0.11;
    if (slapAge >= 0 && slapAge < 0.6) {
      const lift = slapAge < 0.25 ? Math.sin(slapAge / 0.25 * Math.PI / 2) : Math.max(0, 1 - (slapAge - 0.25) / 0.1);
      tailPitch = 0.1 + lift * 1.15 - (slapAge > 0.35 ? 0.1 : 0); tailY += lift * 0.12;
      if (!beaver.fleeing && slapAge >= 0.25 && slapAge - delta < 0.25) this.disturb?.(beaver.x - Math.sin(beaver.heading) * 0.35, beaver.z - Math.cos(beaver.heading) * 0.35, 1.4);
    }
    rig.tail.rotation.x = approach(rig.tail.rotation.x, tailPitch, delta > 0 ? 14 : 100, delta || 1); rig.tail.position.y = tailY; rig.tail.rotation.y = approach(rig.tail.rotation.y, turn.tailSwing, delta > 0 ? 10 : 100, delta || 1);
    beaver.wake -= delta;
    if (wading && beaver.speed > 0.2 && beaver.wake <= 0) { this.disturb?.(beaver.x - Math.sin(beaver.heading) * 0.2, beaver.z - Math.cos(beaver.heading) * 0.2, 0.28 + beaver.speed * 0.2); beaver.wake = 0.45; }
    // A carried stick rides across the mouth; while placed it is positioned by the step logic.
    if (beaver.carry && mode !== 'place') beaver.carry.position.set(0, 0, 0);
    if (mode === 'dive' && beaver.hidden) mesh.visible = false;
    else if (mode === 'dive' && beaver.sink > 0.45 && !wet) mesh.visible = true;
    beaver.animal.mesh.userData.state = mode;
  }
}

let carryShape: THREE.BufferGeometry | undefined;
function carryGeometry(): THREE.BufferGeometry { return carryShape ??= stickGeometry(); }
