import * as THREE from 'three';
import { disposeSource } from './dispose';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { termiteField } from './savanna';
import { paintNest, planNest, populateNest } from './termite-interior';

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

/** How each mound is weathered: grey (0..1 toward grey), lightness, and ochre shift. Red-brown young mounds through ochre and grey-brown to pale grey old ones. */
export const moundTones: readonly [number, number, number][] = [[0.04, 0.95, 0], [0.12, 1.2, 0.8], [0.5, 1.02, 0], [0.7, 1.4, 0.1], [0.3, 0.88, 0.25], [0.2, 1.1, 0.5], [0.6, 1.18, 0.15]];
const noiseGlsl = `
float h31(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
/** Surface relief of a Macrotermes wall in the mound's own space: clay pellets, horizontal ridges and nodules, rain grooves running down, hairline cracks. */
float moundHeightField(vec3 p, out float damp, out float crack){
  float a = atan(p.z, p.x), h = p.y;
  float pellets = smoothstep(0.35, 0.75, vnoise(p * 70.0)) * 0.55 + vnoise(p * 150.0) * 0.25;
  float ridges = pow(abs(sin(h * 46.0 + vnoise(p * 5.0) * 4.0)), 3.0) * 0.5 + smoothstep(0.62, 0.8, vnoise(vec3(a * 6.0, h * 22.0, 1.0))) * 0.6;
  float groovePos = a * 26.0 + vnoise(vec3(a * 4.0, h * 2.5, 3.0)) * 5.0 + sin(h * 3.0) * 1.5;
  float groove = (1.0 - smoothstep(0.0, 0.22, abs(sin(groovePos)))) * smoothstep(-0.5, 0.5, h) * (0.4 + 0.6 * vnoise(vec3(a * 5.0, h * 1.2, 7.0)));
  float c = abs(vnoise(p * vec3(9.0, 5.0, 9.0) + 11.0) - 0.5) + abs(vnoise(p * 17.0 + 4.0) - 0.5) * 0.5;
  crack = (1.0 - smoothstep(0.0, 0.035, c)) * smoothstep(0.35, 0.7, vnoise(p * 3.0));
  damp = smoothstep(0.45, 0.8, vnoise(p * vec3(2.5, 1.5, 2.5) + 2.0)) * (1.0 - smoothstep(-0.2, 0.8, h)) + groove * 0.35;
  return pellets + ridges - groove * 1.3 - crack * 1.0;
}`;
const flatTexture = (() => { let texture: THREE.DataTexture | undefined; return () => texture ??= new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); })();
/** A weathered clay surface for one mound: the scanned colour tinted per mound, with procedural pellet, ridge, groove and crack relief (in the mound's own space, so it follows the wall). */
export function makeMoundMaterial(tone: readonly [number, number, number]): THREE.MeshStandardMaterial {
  const base = mound.material!, material = base.clone();
  const flat = flatTexture(); flat.needsUpdate = true; material.bumpMap = flat; material.bumpScale = 0;
  material.customProgramCacheKey = () => 'termite-mound-weathered';
  material.onBeforeCompile = shader => {
    shader.uniforms.uTone = { value: new THREE.Vector3(tone[0], tone[1], tone[2]) };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vObj;\nuniform vec3 uTone;\n${noiseGlsl}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        { float damp, crack; float hf = moundHeightField(vObj, damp, crack); float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
          vec3 c = mix(diffuseColor.rgb, vec3(lum), uTone.x) * uTone.y; c = mix(c, c * vec3(1.12, 1.0, 0.74), uTone.z);
          float top = smoothstep(0.1, 0.9, vObj.y); c = mix(c, vec3(dot(c, vec3(0.33))) * 1.12, top * 0.3);
          c *= mix(1.0, 0.62, damp) * (0.84 + 0.2 * clamp(hf, 0.0, 1.5)) * (1.0 - 0.4 * crack);
          diffuseColor.rgb = c; }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float damp2, crack2; float hh = moundHeightField(vObj, damp2, crack2); normal = perturbNormalArb( - vViewPosition, normal, vec2( dFdx( hh ), dFdy( hh ) ) * 0.05, faceDirection ); }`);
  };
  return material;
}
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
        const mesh = new THREE.Mesh(mound.geometry, makeMoundMaterial(moundTones[Math.floor(this.random() * moundTones.length)]));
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
  const shell = makeMoundMaterial(moundTones[1]); shell.clippingPlanes = [plane]; shell.clipShadows = true;
  const half = new THREE.Mesh(geometry, shell); half.scale.setScalar(scale); half.position.set(0, moundBase * scale - 0.05 * scale, 0); half.castShadow = true; half.receiveShadow = true;
  group.add(half);
  // Silhouette of the cut: slice the mesh with the plane z = 0 and, for each height, take the solid stretch that holds the centre (gaps between towers stay open).
  const position = geometry.getAttribute('position') as THREE.BufferAttribute, index = geometry.index, bins = 48, lo = new Float32Array(bins).fill(Infinity), hi = new Float32Array(bins).fill(-Infinity);
  let minY = Infinity, maxY = -Infinity; for (let i = 0; i < position.count; i++) { minY = Math.min(minY, position.getY(i)); maxY = Math.max(maxY, position.getY(i)); }
  const segments: number[] = [], triangles = index ? index.count / 3 : position.count / 3;
  for (let t = 0; t < triangles; t++) {
    const ids = [0, 1, 2].map(k => index ? index.getX(t * 3 + k) : t * 3 + k), cuts: number[] = [];
    for (let k = 0; k < 3; k++) {
      const i = ids[k], j = ids[(k + 1) % 3], za = position.getZ(i), zb = position.getZ(j);
      if ((za < 0) === (zb < 0) || za === zb) continue;
      const f = za / (za - zb); cuts.push(position.getX(i) + (position.getX(j) - position.getX(i)) * f, position.getY(i) + (position.getY(j) - position.getY(i)) * f);
    }
    if (cuts.length === 4) segments.push(cuts[0], cuts[1], cuts[2], cuts[3]);
  }
  for (let bin = 0; bin < bins; bin++) {
    const y = minY + (bin + 0.5) / bins * (maxY - minY), crossings: number[] = [];
    for (let k = 0; k < segments.length; k += 4) { const y1 = segments[k + 1], y2 = segments[k + 3]; if ((y1 <= y) !== (y2 <= y)) crossings.push(segments[k] + (segments[k + 2] - segments[k]) * (y - y1) / (y2 - y1)); }
    crossings.sort((p, q) => p - q);
    let best = -1, bestGap = Infinity;
    for (let k = 0; k + 1 < crossings.length; k += 2) { const gap = crossings[k] <= 0 && crossings[k + 1] >= 0 ? 0 : Math.min(Math.abs(crossings[k]), Math.abs(crossings[k + 1])); if (gap < bestGap) { bestGap = gap; best = k; } }
    if (best >= 0) { lo[bin] = crossings[best]; hi[bin] = crossings[best + 1]; }
  }
  const left: THREE.Vector2[] = [], right: THREE.Vector2[] = [];
  let lastLo = -0.45, lastHi = 0.45;
  for (let bin = 0; bin < bins; bin++) {
    const y = minY + (bin + 0.5) / bins * (maxY - minY);
    if (Number.isFinite(lo[bin])) { lastLo = lo[bin]; lastHi = hi[bin]; }
    left.push(new THREE.Vector2(lastLo, y)); right.push(new THREE.Vector2(lastHi, y));
  }
  // The silhouette must come to a point at the top and sit on the ground.
  const outline = [new THREE.Vector2(left[0].x, minY), ...left, new THREE.Vector2((left[bins - 1].x + right[bins - 1].x) / 2, maxY), ...[...right].reverse(), new THREE.Vector2(right[0].x, minY)];
  const shape = new THREE.Shape(outline), cap = new THREE.ShapeGeometry(shape);
  const widthSpan = Math.max(...outline.map(p => p.x)) - Math.min(...outline.map(p => p.x)), heightSpan = maxY - minY, minX = Math.min(...outline.map(p => p.x));
  const uv = cap.getAttribute('uv') as THREE.BufferAttribute, pos = cap.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) - minX) / widthSpan, (pos.getY(i) - minY) / heightSpan);
  // The nest inside: laid out on the cut face in panel units (x across, y up, same scale), so circles stay round and nothing is mirrored.
  const aspect = widthSpan / heightSpan;
  const bounds = (y: number): [number, number] => {
    const f = Math.min(bins - 1, Math.max(0, y * bins - 0.5)), i = Math.floor(f), k = f - i, j = Math.min(bins - 1, i + 1);
    let l = left[i].x + (left[j].x - left[i].x) * k, h = right[i].x + (right[j].x - right[i].x) * k;
    if (y > 1 - 0.5 / bins) { const t = (y - (1 - 0.5 / bins)) / (0.5 / bins), m = (l + h) / 2; l += (m - l) * t; h += (m - h) * t; }
    return [(l - minX) / heightSpan, (h - minX) / heightSpan];
  };
  const nest = planNest(generator(site.x * 7 + site.z * 13 + 77), aspect, bounds);
  const texture = new THREE.CanvasTexture(paintNest(nest, 2560, generator(77))); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
  const panel = new THREE.Mesh(cap, new THREE.MeshStandardMaterial({ map: texture, roughness: 1, side: THREE.DoubleSide }));
  panel.scale.setScalar(scale); panel.position.set(0, moundBase * scale - 0.05 * scale, 0.0); panel.receiveShadow = true; group.add(panel);
  const unit = heightSpan * scale, ox = minX * scale, oy = minY * scale + moundBase * scale - 0.05 * scale;
  const contents = populateNest(nest, (x, y, z) => new THREE.Vector3(ox + x * unit, oy + y * unit, z), unit, { geometry: worker.geometry, material: worker.material }, 4001);
  group.add(contents.group);
  let clock = 0;
  const local = new THREE.Vector3();
  const update = (delta: number, viewer: THREE.Vector3): void => {
    delta = Math.min(delta, 0.05);
    local.copy(viewer); group.worldToLocal(local);
    const distance = Math.hypot(local.x, local.y - 1.2, local.z);
    // The termites lie in the cut plane: seen from behind or edge-on they would hang in mid-air, so they are only drawn to a viewer facing the cut.
    const facing = local.z > 0.5 * distance && distance < 45;
    contents.group.visible = facing;
    if (!facing) return;
    clock += delta; contents.update(delta, clock);
  };
  const stand = new THREE.Vector3(0, 0, 0).add(new THREE.Vector3(0, 0, 3.2 + scale * 1.2).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw)).add(new THREE.Vector3(site.x, site.y, site.z));
  const focus = new THREE.Vector3(site.x, site.y + scale * 0.9, site.z);
  return { group, update, stand, focus, position: new THREE.Vector3(site.x, site.y, site.z), scale, yaw };
}
