import * as THREE from 'three';
import { disposeSource } from './dispose';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { termiteField } from './savanna';

/**
 * The termite field: a patch of bare red ground with a dozen cathedral mounds (a scanned CC0 mesh, see ASSET_CREDITS.md) and, round each of them,
 * foraging trails along which pale workers file out to the grass and come back carrying straw and pellets of clay, with soldiers standing guard at
 * the trail's edge, their heads turned outward. Workers also crawl over the mounds' walls, mending them. One mound stands dissected: a half-mound
 * with a painted cross-section (the royal cell with queen and king, brood combs with eggs and larvae, fungus gardens, ventilation shafts) and workers
 * hurrying along the tunnels, so the walker can see the colony from the inside.
 * Sizes are exaggerated for the game: a worker is 2.4 cm long (a real one is 5 mm), so a file of them reads as a moving line from standing height.
 */
export interface MoundSite { x: number; z: number; y: number; scale: number; yaw: number }
export interface Trail { points: THREE.Vector3[]; length: number; mound: number }

const mound: { geometry?: THREE.BufferGeometry; material?: THREE.MeshStandardMaterial } = {};
const worker: { geometry?: THREE.BufferGeometry; material?: THREE.MeshStandardMaterial } = {};
/** Height of the mound mesh per unit of scale, and the depth of its base below its origin. */
export const moundHeight = 1.89, moundBase = 0.94, moundRadius = 0.36;

export async function loadTermiteModels(loader: GLTFLoader): Promise<void> {
  const [moundGltf, workerGltf] = await Promise.all([loader.loadAsync('/assets/savanna/termite-mound.glb'), loader.loadAsync('/assets/savanna/termite-worker.glb')]);
  const first = (scene: THREE.Object3D) => { let found: THREE.Mesh | undefined; scene.traverse(object => { if ((object as THREE.Mesh).isMesh && !found) found = object as THREE.Mesh; }); return found; };
  const moundMesh = first(moundGltf.scene), workerMesh = first(workerGltf.scene);
  if (moundMesh) { mound.geometry = moundMesh.geometry; mound.material = (moundMesh.material as THREE.MeshStandardMaterial).clone(); mound.material.roughness = 1; mound.material.metalness = 0; mound.material.side = THREE.DoubleSide; }
  if (workerMesh) {
    // The scan stands the termite on its tail with its belly facing +z: lay it flat on its legs, head toward +z, feet on y = 0, and shrink it to one unit long.
    const geometry = workerMesh.geometry.clone().rotateX(Math.PI / 2);
    geometry.computeBoundingBox(); const box = geometry.boundingBox!, length = box.max.z - box.min.z;
    geometry.translate(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2); geometry.scale(1 / length, 1 / length, 1 / length);
    worker.geometry = geometry; worker.material = (workerMesh.material as THREE.MeshStandardMaterial).clone(); worker.material.roughness = 0.8; worker.material.metalness = 0;
  }
}
/** Drops the mound and worker meshes; `loadTermiteModels` brings them back. */
export function unloadTermiteModels(): void {
  disposeSource(mound); disposeSource(worker);
  mound.geometry = mound.material = worker.geometry = worker.material = undefined;
}
export const termiteModelsReady = (): boolean => !!mound.geometry && !!worker.geometry;

function generator(seed: number): () => number {
  let state = (seed * 2654435761) >>> 0 || 1;
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
}

/** Where the mounds stand: tall cathedrals near the middle of the field, younger and lower ones toward its edge, never closer than their own width. */
export function planMounds(ground: (x: number, z: number) => number, open: (x: number, z: number) => boolean, random: () => number = generator(6101)): MoundSite[] {
  const sites: MoundSite[] = [];
  for (let attempt = 0; attempt < 600 && sites.length < 14; attempt++) {
    const angle = random() * Math.PI * 2, radius = Math.sqrt(random()) * termiteField.radius * 0.95;
    const x = termiteField.x + Math.cos(angle) * radius, z = termiteField.z + Math.sin(angle) * radius;
    const centre = 1 - radius / (termiteField.radius * 0.95), scale = 0.8 + centre * 1.5 * (0.6 + random() * 0.5);
    if (!open(x, z) || sites.some(site => Math.hypot(site.x - x, site.z - z) < (site.scale + scale) * 1.9 + 2)) continue;
    sites.push({ x, z, y: ground(x, z), scale, yaw: random() * Math.PI * 2 });
  }
  return sites;
}

/** Foraging trails: each mound sends two to four winding trails out over the bare earth to a patch of grass. */
export function planTrails(sites: MoundSite[], ground: (x: number, z: number) => number, open: (x: number, z: number) => boolean, random: () => number = generator(6103)): Trail[] {
  const trails: Trail[] = [];
  sites.forEach((site, index) => {
    const count = 2 + Math.floor(random() * 3);
    for (let n = 0; n < count; n++) {
      const heading = random() * Math.PI * 2, points: THREE.Vector3[] = [];
      let x = site.x + Math.cos(heading) * site.scale * 0.55, z = site.z + Math.sin(heading) * site.scale * 0.55, angle = heading;
      const steps = 7 + Math.floor(random() * 5);
      for (let step = 0; step < steps; step++) {
        points.push(new THREE.Vector3(x, ground(x, z) + 0.004, z));
        angle += (random() - 0.5) * 0.9;
        const nx = x + Math.cos(angle) * 2.2, nz = z + Math.sin(angle) * 2.2;
        if (!open(nx, nz)) { angle += Math.PI * 0.6; continue; }
        x = nx; z = nz;
      }
      if (points.length < 4) continue;
      let length = 0; for (let i = 1; i < points.length; i++) length += points[i].distanceTo(points[i - 1]);
      trails.push({ points, length, mound: index });
    }
  });
  return trails;
}

function pointOnTrail(trail: Trail, u: number, out: THREE.Vector3, tangent: THREE.Vector3): void {
  let remaining = u * trail.length;
  for (let i = 1; i < trail.points.length; i++) {
    const a = trail.points[i - 1], b = trail.points[i], segment = a.distanceTo(b);
    if (remaining <= segment || i === trail.points.length - 1) {
      const f = THREE.MathUtils.clamp(remaining / (segment || 1), 0, 1); out.lerpVectors(a, b, f); tangent.subVectors(b, a).normalize(); return;
    }
    remaining -= segment;
  }
}

interface Walker { trail: number; u: number; dir: 1 | -1; speed: number; side: number; phase: number; carrying: boolean; soldier: boolean; wobble: number }
const workerLength = 0.024, soldierLength = 0.034;

export class TermiteColony {
  readonly group = new THREE.Group();
  readonly sites: MoundSite[]; readonly trails: Trail[];
  private readonly walkers: Walker[] = [];
  private readonly workers: THREE.InstancedMesh; private readonly cargo: THREE.InstancedMesh;
  private readonly random: () => number;
  private elapsed = 0;
  /** Termites beyond this distance from the walker are not moved or drawn. */
  static readonly range = 55;

  constructor(parent: THREE.Object3D, sites: MoundSite[], trails: Trail[], random: () => number) {
    this.sites = sites; this.trails = trails; this.random = random; this.group.name = 'termite field'; parent.add(this.group);
    // The mounds.
    if (mound.geometry && mound.material) {
      for (const site of sites) {
        const mesh = new THREE.Mesh(mound.geometry, mound.material);
        mesh.scale.setScalar(site.scale); mesh.position.set(site.x, site.y + moundBase * site.scale - 0.05 * site.scale, site.z); mesh.rotation.y = site.yaw;
        mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = 'Termite mound'; this.group.add(mesh);
      }
    }
    // The walkers: workers go out empty and come home loaded; soldiers hold their post beside a trail.
    const workerCount = Math.min(600, Math.floor(trails.reduce((sum, trail) => sum + trail.length * 3.2, 0)));
    const geometry = worker.geometry ?? new THREE.CapsuleGeometry(0.3, 0.4, 3, 6).rotateX(Math.PI / 2).translate(0, 0.3, 0).scale(1, 1, 1 / 1.0);
    const material = worker.material ?? new THREE.MeshStandardMaterial({ color: '#e8d9b8', roughness: 0.8 });
    this.workers = new THREE.InstancedMesh(geometry, material, workerCount + 80);
    this.workers.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array((workerCount + 80) * 3).fill(1), 3);
    this.workers.frustumCulled = false; this.workers.castShadow = false; this.workers.receiveShadow = false; this.workers.name = 'termites';
    this.cargo = new THREE.InstancedMesh(new THREE.BoxGeometry(0.014, 0.004, 0.02).translate(0, 0.004, 0), new THREE.MeshStandardMaterial({ color: '#b59a55', roughness: 1 }), workerCount);
    this.cargo.frustumCulled = false; this.cargo.name = 'termite cargo';
    this.group.add(this.workers, this.cargo);
    for (let index = 0; index < workerCount; index++) {
      const trail = Math.floor(this.random() * trails.length);
      this.walkers.push({ trail, u: this.random(), dir: this.random() < 0.5 ? 1 : -1, speed: 0.045 + this.random() * 0.05, side: (this.random() - 0.5) * 0.07, phase: this.random() * 6, carrying: false, soldier: false, wobble: this.random() * 6 });
    }
    for (let index = 0; index < 80; index++) {
      const trail = Math.floor(this.random() * trails.length);
      this.walkers.push({ trail, u: 0.1 + this.random() * 0.9, dir: 1, speed: 0, side: (this.random() < 0.5 ? -1 : 1) * (0.045 + this.random() * 0.03), phase: this.random() * 6, carrying: false, soldier: true, wobble: this.random() * 6 });
    }
    this.workers.count = this.walkers.length; this.cargo.count = 0;
    const tint = new THREE.Color();
    this.walkers.forEach((walker, index) => { this.workers.setColorAt(index, walker.soldier ? tint.set('#e0a070') : tint.set('#ffffff').multiplyScalar(0.92 + this.random() * 0.1)); });
  }

  update(delta: number, viewer: THREE.Vector3): void {
    delta = Math.min(delta, 0.05); this.elapsed += delta;
    const position = new THREE.Vector3(), tangent = new THREE.Vector3(), matrix = new THREE.Matrix4(), quaternion = new THREE.Quaternion(), scale = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const near = (x: number, z: number) => Math.hypot(x - viewer.x, z - viewer.z) < TermiteColony.range;
    let loads = 0;
    this.walkers.forEach((walker, index) => {
      const trail = this.trails[walker.trail];
      pointOnTrail(trail, walker.u, position, tangent);
      if (!near(position.x, position.z)) { matrix.makeScale(0, 0, 0); this.workers.setMatrixAt(index, matrix); if (!walker.soldier) walker.u += walker.dir * walker.speed * delta / trail.length * 4; this.wrap(walker); return; }
      if (!walker.soldier) {
        // Workers shuffle along; a little jostling in the lane, a pause now and then to touch antennae.
        const pause = Math.sin(this.elapsed * 0.7 + walker.phase * 3) > 0.92 ? 0.1 : 1;
        walker.u += walker.dir * walker.speed * pause * delta / trail.length;
        this.wrap(walker);
      }
      const lane = walker.soldier ? walker.side : walker.side + Math.sin(this.elapsed * 1.6 + walker.wobble) * 0.008;
      const normalX = -tangent.z, normalZ = tangent.x;
      const heading = Math.atan2(tangent.x * walker.dir, tangent.z * walker.dir) + (walker.soldier ? (walker.side > 0 ? 1 : -1) * 1.45 : Math.sin(this.elapsed * 5 + walker.wobble) * 0.12);
      quaternion.setFromAxisAngle(up, heading);
      const length = walker.soldier ? soldierLength : workerLength;
      scale.setScalar(length);
      const bob = walker.soldier ? 0 : Math.abs(Math.sin(this.elapsed * 14 + walker.phase)) * 0.0012;
      matrix.compose(position.clone().addScaledVector(new THREE.Vector3(normalX, 0, normalZ), lane).setY(position.y + bob), quaternion, scale);
      this.workers.setMatrixAt(index, matrix);
      // Returning workers carry a bit of straw or clay on their backs.
      if (!walker.soldier && walker.dir === -1 && loads < this.cargo.instanceMatrix.count) {
        const lift = new THREE.Vector3(0, 0.0085, 0.002).applyQuaternion(quaternion).multiplyScalar(length / workerLength * 1.0);
        matrix.compose(position.clone().addScaledVector(new THREE.Vector3(normalX, 0, normalZ), lane).add(lift).setY(position.y + 0.0105 + bob), quaternion, new THREE.Vector3(1, 1, 1));
        this.cargo.setMatrixAt(loads++, matrix);
      }
    });
    this.cargo.count = loads; this.cargo.instanceMatrix.needsUpdate = true; this.workers.instanceMatrix.needsUpdate = true;
    if (this.workers.instanceColor) this.workers.instanceColor.needsUpdate = true;
  }
  private wrap(walker: Walker): void {
    if (walker.u > 1) { walker.u = 1; walker.dir = -1; } else if (walker.u < 0) { walker.u = 0; walker.dir = 1; }
  }
}

// --- The dissected mound ---------------------------------------------------------------------------------------------

interface Tunnel { points: [number, number][] }
/** Tunnels of the cross-section in panel coordinates (0..1 across and up): the central shaft, the ventilation shafts, the passages to the combs and the queen. */
const tunnels: Tunnel[] = [
  { points: [[0.5, 0.02], [0.5, 0.3], [0.5, 0.6], [0.5, 0.88]] },
  { points: [[0.34, 0.02], [0.36, 0.2], [0.42, 0.34], [0.5, 0.42]] },
  { points: [[0.66, 0.02], [0.64, 0.2], [0.58, 0.34], [0.5, 0.42]] },
  { points: [[0.5, 0.5], [0.38, 0.55], [0.3, 0.62], [0.28, 0.74]] },
  { points: [[0.5, 0.5], [0.62, 0.56], [0.7, 0.64], [0.72, 0.76]] },
  { points: [[0.5, 0.18], [0.4, 0.14], [0.24, 0.12], [0.1, 0.1]] },
  { points: [[0.5, 0.18], [0.6, 0.14], [0.76, 0.12], [0.9, 0.1]] },
];

function sectionTexture(width: number, height: number): THREE.CanvasTexture {
  const size = 1024, canvas = document.createElement('canvas'); canvas.width = size; canvas.height = Math.round(size * height / width);
  const context = canvas.getContext('2d')!, w = canvas.width, h = canvas.height, X = (u: number) => u * w, Y = (v: number) => (1 - v) * h, random = generator(77);
  context.fillStyle = '#8c4a30'; context.fillRect(0, 0, w, h);
  // Clay: mottled with grains.
  for (let i = 0; i < 9000; i++) { context.fillStyle = `rgba(${random() < 0.5 ? '70,34,22' : '176,112,78'},${0.08 + random() * 0.14})`; context.beginPath(); context.arc(random() * w, random() * h, 1 + random() * 3, 0, Math.PI * 2); context.fill(); }
  // Fungus gardens: dark sponge-like combs on shelves, studded with pale fungus knobs.
  const garden = (u: number, v: number, rx: number, ry: number) => {
    context.fillStyle = '#3d2a1d'; context.beginPath(); context.ellipse(X(u), Y(v), rx * w, ry * h, 0, 0, Math.PI * 2); context.fill();
    for (let i = 0; i < 70; i++) { const a = random() * Math.PI * 2, r = Math.sqrt(random()); context.fillStyle = random() < 0.45 ? '#cdbda0' : '#5a4332'; context.beginPath(); context.arc(X(u) + Math.cos(a) * r * rx * w * 0.9, Y(v) + Math.sin(a) * r * ry * h * 0.9, 2 + random() * 4, 0, Math.PI * 2); context.fill(); }
  };
  for (const [u, v, rx, ry] of [[0.3, 0.46, 0.09, 0.05], [0.7, 0.44, 0.09, 0.05], [0.34, 0.74, 0.07, 0.04], [0.66, 0.72, 0.07, 0.04], [0.25, 0.28, 0.07, 0.04], [0.76, 0.3, 0.07, 0.04]] as const) garden(u, v, rx, ry);
  // Brood chambers: pale eggs and larvae in layered cells.
  for (const [u, v] of [[0.4, 0.24], [0.6, 0.26], [0.44, 0.58], [0.56, 0.62]] as const) {
    context.fillStyle = '#5a3c28'; context.beginPath(); context.ellipse(X(u), Y(v), 0.055 * w, 0.032 * h, 0, 0, Math.PI * 2); context.fill();
    for (let i = 0; i < 28; i++) { context.fillStyle = '#f0e8d6'; context.beginPath(); context.ellipse(X(u) + (random() - 0.5) * 0.09 * w, Y(v) + (random() - 0.5) * 0.045 * h, 3.5 + random() * 2, 2.5 + random(), random() * 3, 0, Math.PI * 2); context.fill(); }
  }
  // The royal cell: a vaulted chamber low in the centre.
  context.fillStyle = '#4a2a1a'; context.beginPath(); context.ellipse(X(0.5), Y(0.1), 0.1 * w, 0.055 * h, 0, 0, Math.PI * 2); context.fill();
  context.strokeStyle = '#2b1a10'; context.lineWidth = 5; context.stroke();
  // Tunnels, thin and dark, with a lighter rim.
  context.lineCap = 'round'; context.lineJoin = 'round';
  for (const tunnel of tunnels) {
    for (const pass of [[14, '#b07a54'], [9, '#2a1a10']] as const) {
      context.strokeStyle = pass[1]; context.lineWidth = pass[0] * (w / 1024) * 0.8; context.beginPath();
      tunnel.points.forEach(([u, v], i) => { if (i) context.lineTo(X(u), Y(v)); else context.moveTo(X(u), Y(v)); }); context.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4; return texture;
}

export interface Dissection {
  group: THREE.Group;
  update(delta: number, viewer: THREE.Vector3): void;
  /** Where the walker should stand to look at it, and the point to look at. */
  stand: THREE.Vector3; focus: THREE.Vector3;
  position: THREE.Vector3; scale: number; yaw: number;
}

/**
 * A half-mound with its cut face turned to the walker. `site` is where its base stands; it faces `yaw` (the direction the cut face looks toward).
 * The mound mesh is clipped along its centre plane (needs `renderer.localClippingEnabled`); a panel painted as a cross-section closes the cut.
 */
export function buildDissection(parent: THREE.Object3D, site: MoundSite, yaw: number): Dissection | undefined {
  if (!mound.geometry || !mound.material || !worker.geometry || !worker.material) return undefined;
  const group = new THREE.Group(); group.name = 'dissected termite mound'; group.position.set(site.x, site.y, site.z); group.rotation.y = yaw; parent.add(group);
  const scale = site.scale, geometry = mound.geometry;
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.0); // keeps z <= 0 in group space (the cut face looks toward +z)
  group.updateMatrixWorld(true); plane.applyMatrix4(group.matrixWorld);
  const shell = mound.material.clone(); shell.clippingPlanes = [plane]; shell.clipShadows = true;
  const half = new THREE.Mesh(geometry, shell); half.scale.setScalar(scale); half.position.set(0, moundBase * scale - 0.05 * scale, 0); half.castShadow = true; half.receiveShadow = true;
  group.add(half);
  // Silhouette of the cut: for each height, the widest reach of the mesh near the centre plane.
  const position = geometry.getAttribute('position') as THREE.BufferAttribute, bins = 48, lo = new Float32Array(bins).fill(Infinity), hi = new Float32Array(bins).fill(-Infinity);
  let minY = Infinity, maxY = -Infinity; for (let i = 0; i < position.count; i++) { minY = Math.min(minY, position.getY(i)); maxY = Math.max(maxY, position.getY(i)); }
  for (let i = 0; i < position.count; i++) {
    if (Math.abs(position.getZ(i)) > 0.05) continue;
    const bin = Math.min(bins - 1, Math.floor((position.getY(i) - minY) / (maxY - minY) * bins)); lo[bin] = Math.min(lo[bin], position.getX(i)); hi[bin] = Math.max(hi[bin], position.getX(i));
  }
  const left: THREE.Vector2[] = [], right: THREE.Vector2[] = [];
  let lastLo = -0.45, lastHi = 0.45;
  for (let bin = 0; bin < bins; bin++) {
    const y = minY + (bin + 0.5) / bins * (maxY - minY);
    if (Number.isFinite(lo[bin])) { lastLo = lo[bin]; lastHi = hi[bin]; }
    left.push(new THREE.Vector2(lastLo, y)); right.push(new THREE.Vector2(lastHi, y));
  }
  // The silhouette must come to a point at the top and sit on the ground.
  const outline = [new THREE.Vector2(left[0].x, minY), ...left, new THREE.Vector2((left[bins - 1].x + right[bins - 1].x) / 2, maxY), ...right.reverse(), new THREE.Vector2(right[0].x, minY)];
  const shape = new THREE.Shape(outline), cap = new THREE.ShapeGeometry(shape);
  const widthSpan = Math.max(...outline.map(p => p.x)) - Math.min(...outline.map(p => p.x)), heightSpan = maxY - minY, minX = Math.min(...outline.map(p => p.x));
  const uv = cap.getAttribute('uv') as THREE.BufferAttribute, pos = cap.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) - minX) / widthSpan, (pos.getY(i) - minY) / heightSpan);
  const texture = sectionTexture(widthSpan, heightSpan);
  const panel = new THREE.Mesh(cap, new THREE.MeshStandardMaterial({ map: texture, roughness: 1, side: THREE.DoubleSide }));
  panel.scale.setScalar(scale); panel.position.set(0, moundBase * scale - 0.05 * scale, 0.0); panel.receiveShadow = true; group.add(panel);
  // Queen and king in the royal cell, eggs, and workers on the tunnels; all in front of the panel, in panel coordinates mapped to the group.
  const toWorld = (u: number, v: number): THREE.Vector3 => new THREE.Vector3((minX + u * widthSpan) * scale, (minY + v * heightSpan) * scale + moundBase * scale - 0.05 * scale, 0.035);
  const pale = new THREE.MeshStandardMaterial({ color: '#efe6cf', roughness: 0.55 }), dark = new THREE.MeshStandardMaterial({ color: '#6d4a2a', roughness: 0.7 });
  const queen = new THREE.Group(), abdomen = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), pale); abdomen.scale.set(0.2, 0.09, 0.09); abdomen.position.x = -0.09;
  const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), dark), head = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshStandardMaterial({ color: '#c58f5e', roughness: 0.6 }));
  thorax.position.x = 0.09; head.position.x = 0.15; queen.add(abdomen, thorax, head);
  for (let band = 0; band < 6; band++) { const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.075 - Math.abs(band - 2.5) * 0.006, 0.006, 6, 18), dark); stripe.rotation.y = Math.PI / 2; stripe.position.x = -0.22 + band * 0.07; queen.add(stripe); }
  queen.scale.setScalar(0.62 * scale / 1.5); queen.position.copy(toWorld(0.47, 0.1)); queen.position.y += 0.02; queen.rotation.z = 0.05; group.add(queen);
  const king = new THREE.Group(), kb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8).scale(1.8, 0.8, 0.8), pale), kh = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), new THREE.MeshStandardMaterial({ color: '#c58f5e' })); kh.position.x = 0.1; king.add(kb, kh);
  king.scale.setScalar(0.5 * scale / 1.5); king.position.copy(toWorld(0.56, 0.12)); king.position.z += 0.01; king.rotation.y = 0.4; group.add(king);
  // Eggs round the queen: she lays one every few seconds; the workers carry them off to the nursery.
  const eggs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.012, 8, 6).scale(1.5, 1, 1), pale, 40); eggs.frustumCulled = false; group.add(eggs);
  const eggMatrix = new THREE.Matrix4(); for (let i = 0; i < 40; i++) { const a = i * 2.4, r = 0.03 + (i % 7) * 0.012; eggMatrix.makeTranslation(toWorld(0.5, 0.1).x + Math.cos(a) * r * scale * 3, toWorld(0.5, 0.1).y - 0.04 * scale + Math.abs(Math.sin(a)) * 0.01 * scale, 0.035 + Math.sin(a) * 0.005); eggs.setMatrixAt(i, eggMatrix); }
  // Workers on the tunnels.
  const crawlers = new THREE.InstancedMesh(worker.geometry, worker.material, 120); crawlers.frustumCulled = false; group.add(crawlers);
  const lanes: { tunnel: Tunnel; u: number; dir: number; speed: number; phase: number }[] = [];
  for (let i = 0; i < 120; i++) lanes.push({ tunnel: tunnels[i % tunnels.length], u: (i * 0.37) % 1, dir: i % 2 ? 1 : -1, speed: 0.05 + (i % 5) * 0.012, phase: i });
  const at = (tunnel: Tunnel, u: number): { u: number; v: number; du: number; dv: number } => {
    const count = tunnel.points.length - 1, s = Math.min(count - 1e-6, u * count), i = Math.floor(s), f = s - i, a = tunnel.points[i], b = tunnel.points[i + 1];
    return { u: a[0] + (b[0] - a[0]) * f, v: a[1] + (b[1] - a[1]) * f, du: b[0] - a[0], dv: b[1] - a[1] };
  };
  const matrix = new THREE.Matrix4(), quaternion = new THREE.Quaternion(), size = new THREE.Vector3(), backward = new THREE.Vector3(0, 0, 1), direction = new THREE.Vector3(), basis = new THREE.Matrix4();
  let clock = 0;
  const update = (delta: number, viewer: THREE.Vector3): void => {
    delta = Math.min(delta, 0.05);
    const world = group.getWorldPosition(new THREE.Vector3());
    if (Math.hypot(viewer.x - world.x, viewer.z - world.z) > 40) return;
    clock += delta;
    lanes.forEach((lane, index) => {
      lane.u += lane.dir * lane.speed * delta; if (lane.u > 1) { lane.u = 1; lane.dir = -1; } else if (lane.u < 0) { lane.u = 0; lane.dir = 1; }
      const p = at(lane.tunnel, lane.u), point = toWorld(p.u, p.v);
      // Walk along the panel: the termite's head points along the tunnel (panel x, y → world x, y); its belly faces the panel.
      direction.set(p.du * widthSpan, p.dv * heightSpan, 0).multiplyScalar(lane.dir).normalize();
      const side = new THREE.Vector3().crossVectors(backward, direction).normalize(); basis.makeBasis(side, backward, direction); quaternion.setFromRotationMatrix(basis);
      size.setScalar(0.07 * (0.9 + (index % 3) * 0.1)); point.z += 0.012 + Math.sin(clock * 5 + lane.phase) * 0.0015;
      matrix.compose(point, quaternion, size); crawlers.setMatrixAt(index, matrix);
    });
    crawlers.instanceMatrix.needsUpdate = true;
    // The queen's abdomen swells and relaxes slowly.
    abdomen.scale.set(0.2 + Math.sin(clock * 0.8) * 0.006, 0.09 + Math.sin(clock * 0.8) * 0.004, 0.09);
  };
  const stand = new THREE.Vector3(0, 0, 0).add(new THREE.Vector3(0, 0, 3.2 + scale * 1.2).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw)).add(new THREE.Vector3(site.x, site.y, site.z));
  const focus = new THREE.Vector3(site.x, site.y + scale * 0.9, site.z);
  return { group, update, stand, focus, position: new THREE.Vector3(site.x, site.y, site.z), scale, yaw };
}
