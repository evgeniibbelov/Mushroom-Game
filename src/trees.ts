import * as THREE from 'three';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { TreeClimbSurface } from './tree-climbing';
import type { BarkRoute } from './tree-climbing';

export type TreeSpecies = 'spruce' | 'pine' | 'birch' | 'oak' | 'beech';
export const treeSpeciesList: TreeSpecies[] = ['spruce', 'pine', 'birch', 'oak', 'beech'];

interface SpeciesSpec {
  /** GLB holding the adult variants (and, for broadleaves, a `young` node). */
  url: string;
  /** Separate GLB of saplings (conifers only). */
  youngUrl?: string;
  adultNodes: string[];
  youngNodes: string[];
  /** Nominal heights in metres the models are normalised to; instances then vary around them. */
  adultHeight: number;
  youngHeight: number;
  climbable: boolean;
  /** Grow a few small surface roots around the trunk foot (adults only). */
  roots?: boolean;
}

export const treeSpecs: Record<TreeSpecies, SpeciesSpec> = {
  spruce: { url: '/assets/trees/spruce/spruce.glb', adultNodes: ['a', 'b'], youngNodes: ['young'], adultHeight: 18, youngHeight: 3.4, climbable: false, roots: true },
  pine: { url: '/assets/trees/pine/pine.glb', youngUrl: '/assets/trees/pine/pine-young.glb', adultNodes: ['a', 'b', 'c'], youngNodes: ['a', 'b', 'c'], adultHeight: 16, youngHeight: 2.8, climbable: false, roots: true },
  birch: { url: '/assets/trees/birch/birch.glb', adultNodes: ['a', 'b'], youngNodes: ['young'], adultHeight: 13, youngHeight: 4, climbable: true },
  oak: { url: '/assets/trees/oak/oak.glb', adultNodes: ['a', 'b'], youngNodes: ['young'], adultHeight: 14, youngHeight: 4.2, climbable: true, roots: true },
  beech: { url: '/assets/trees/beech/beech.glb', adultNodes: ['a', 'b'], youngNodes: ['young'], adultHeight: 17, youngHeight: 4.6, climbable: true },
};

export interface TreePart { geometry: THREE.BufferGeometry; material: THREE.Material }

/** One loaded tree shape, normalised so its base sits at the origin and its height is the species' nominal height. */
export interface TreeModel {
  species: TreeSpecies;
  young: boolean;
  parts: TreePart[];
  height: number;
  /** Trunk radius at the base, in model units. */
  baseRadius: number;
  /** Low outer-branch spot a bird can sit on, in model space. */
  birdSpot?: THREE.Vector3;
  /** Higher branch a squirrel climbs to, with the bark route to it. */
  climb?: { surface: TreeClimbSurface; route: BarkRoute; perch: THREE.Vector3 };
}

const isWood = (material: THREE.Material) => /trunk|bark|branch/i.test(material.name);

/** Pull the meshes under one named node into a flat list with the node's transform baked in. */
function collect(root: THREE.Object3D, name: string): TreePart[] {
  const node = root.getObjectByName(name);
  if (!node) throw new Error(`Tree model has no variant "${name}".`);
  root.updateMatrixWorld(true);
  const parts: TreePart[] = [];
  node.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    const geometry = object.geometry.clone();
    geometry.applyMatrix4(object.matrixWorld);
    const material = (Array.isArray(object.material) ? object.material[0] : object.material).clone() as THREE.Material;
    material.side = THREE.DoubleSide;
    if (material instanceof THREE.MeshStandardMaterial) {
      material.roughness = Math.max(material.roughness, 0.85); material.metalness = 0;
      // Foliage is lit from inside as well so shaded canopies never go black.
      if (!isWood(material) && material.map) { material.emissive = material.color.clone(); material.emissiveMap = material.map; material.emissiveIntensity = 0.28; }
    }
    parts.push({ geometry, material });
  });
  return parts;
}

/** Move the base to the origin, centre on the trunk and scale to the nominal height. */
function normalise(parts: TreePart[], targetHeight: number, roots: boolean): { height: number; baseRadius: number } {
  const box = new THREE.Box3();
  for (const part of parts) { part.geometry.computeBoundingBox(); box.union(part.geometry.boundingBox!); }
  const rawHeight = box.max.y - box.min.y, scale = targetHeight / rawHeight;
  const centre = new THREE.Vector2(); let count = 0;
  for (const part of parts) {
    if (!isWood(part.material)) continue;
    const position = part.geometry.getAttribute('position');
    for (let index = 0; index < position.count; index++) if (position.getY(index) < box.min.y + rawHeight * 0.006) { centre.x += position.getX(index); centre.y += position.getZ(index); count++; }
  }
  if (count) centre.divideScalar(count); else { centre.x = (box.min.x + box.max.x) / 2; centre.y = (box.min.z + box.max.z) / 2; }
  const transform = new THREE.Matrix4().makeScale(scale, scale, scale).multiply(new THREE.Matrix4().makeTranslation(-centre.x, -box.min.y, -centre.y));
  for (const part of parts) { part.geometry.applyMatrix4(transform); part.geometry.computeBoundingBox(); part.geometry.computeBoundingSphere(); }
  const trunkRadius = reshapeBase(parts, targetHeight);
  // Sink the whole tree a little so no trunk ever hangs above uneven ground.
  const sink = Math.max(0.12, trunkRadius * 0.35);
  for (const part of parts) { part.geometry.translate(0, -sink, 0); part.geometry.computeBoundingBox(); part.geometry.computeBoundingSphere(); }
  const wood = parts.find(part => isWood(part.material));
  if (roots && wood) {
    // Roots grow around the actual trunk foot, even when a leaning trunk starts off the model's centre line.
    const foot = new THREE.Vector2(); let samples = 0;
    for (const part of parts) {
      if (!isWood(part.material)) continue;
      const position = part.geometry.getAttribute('position');
      for (let index = 0; index < position.count; index++) if (position.getY(index) < 0.05 - sink + targetHeight * 0.004) { foot.x += position.getX(index); foot.y += position.getZ(index); samples++; }
    }
    const geometry = createRoots(trunkRadius, sink, targetHeight);
    if (samples) geometry.translate(foot.x / samples, 0, foot.y / samples);
    parts.push({ geometry, material: wood.material });
  }
  return { height: targetHeight, baseRadius: Math.max(0.1, trunkRadius * 1.1) };
}

/**
 * Real trees do not stand on a wide flat plate: pull any plate-like flare at the foot in to a gentle swell
 * around the trunk and return the trunk radius just above it.
 */
function reshapeBase(parts: TreePart[], height: number): number {
  const wood = parts.filter(part => isWood(part.material));
  const band: number[] = [], ground: number[] = [];
  for (const part of wood) {
    const position = part.geometry.getAttribute('position');
    for (let index = 0; index < position.count; index++) {
      const y = position.getY(index);
      if (y > height * 0.05 && y < height * 0.09) band.push(Math.hypot(position.getX(index), position.getZ(index)));
      if (y < height * 0.01) ground.push(Math.hypot(position.getX(index), position.getZ(index)));
    }
  }
  band.sort((first, second) => first - second);
  ground.sort((first, second) => first - second);
  // Branches can cross the band, and a flare inflates the ground ring: the smaller reading is the trunk.
  const reading = (values: number[], rank: number) => values.length ? values[Math.floor(values.length * rank)] : Infinity;
  const trunk = Math.max(0.05, Math.min(reading(band, 0.3), reading(ground, 0.8), height * 0.025, 0.4));
  for (const part of wood) {
    const position = part.geometry.getAttribute('position');
    for (let index = 0; index < position.count; index++) {
      const y = position.getY(index);
      if (y > 1.2) continue;
      const x = position.getX(index), z = position.getZ(index), radius = Math.hypot(x, z);
      const limit = trunk * (1 + 0.35 * Math.pow(Math.max(0, 1 - y / 0.8), 2));
      if (radius > limit && radius > 1e-5) { position.setX(index, x / radius * limit); position.setZ(index, z / radius * limit); }
    }
    position.needsUpdate = true; part.geometry.computeVertexNormals();
  }
  return trunk;
}

/**
 * Five or six small roots that leave the trunk, arch low over the ground and sink back into it.
 * Their size follows the measured trunk radius, so they never outgrow the tree.
 */
function createRoots(trunk: number, ground: number, height: number): THREE.BufferGeometry {
  const positions: number[] = [], uvs: number[] = [], indices: number[] = [];
  const count = 6, rings = 8, around = 6;
  let state = Math.round(trunk * 1000) + Math.round(height * 10);
  const random = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
  for (let root = 0; root < count; root++) {
    const angle = (root + (random() - 0.5) * 0.7) / count * Math.PI * 2, reach = trunk * (1.7 + random() * 0.8), thickness = trunk * (0.28 + random() * 0.14);
    const direction = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle)), side = new THREE.Vector3(-direction.z, 0, direction.x);
    const curve = new THREE.CatmullRomCurve3([
      direction.clone().multiplyScalar(trunk * 0.5).setY(ground + trunk * 0.55),
      direction.clone().multiplyScalar(trunk * 1.0).setY(ground + trunk * 0.22),
      direction.clone().multiplyScalar(reach * 0.75).addScaledVector(side, (random() - 0.5) * trunk * 0.3).setY(ground + trunk * 0.03),
      direction.clone().multiplyScalar(reach).setY(ground - trunk * 0.2),
    ]);
    const first = positions.length / 3;
    for (let ring = 0; ring <= rings; ring++) {
      const t = ring / rings, centre = curve.getPoint(t), tangent = curve.getTangent(t);
      const normal = new THREE.Vector3().crossVectors(tangent, new THREE.Vector3(0, 1, 0)).normalize(), binormal = new THREE.Vector3().crossVectors(tangent, normal).normalize();
      const radius = thickness * (1 - t * 0.7);
      for (let step = 0; step <= around; step++) {
        const turn = step / around * Math.PI * 2;
        const point = centre.clone().addScaledVector(normal, Math.cos(turn) * radius).addScaledVector(binormal, Math.sin(turn) * radius * 0.6);
        positions.push(point.x, point.y, point.z); uvs.push(step / around, t);
      }
    }
    for (let ring = 0; ring < rings; ring++) for (let step = 0; step < around; step++) {
      const a = first + ring * (around + 1) + step, b = a + around + 1;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals(); geometry.computeBoundingBox(); geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Find a low outer-branch spot for birds and a climbable branch for squirrels on a broadleaf's wood.
 * Heights are fractions of the tree so the search works for any model size.
 */
function branchSpots(parts: TreePart[], height: number): Pick<TreeModel, 'birdSpot' | 'climb'> {
  const wood = parts.filter(part => isWood(part.material));
  if (!wood.length) return {};
  let low: THREE.Vector3 | undefined, lowScore = -Infinity, high: THREE.Vector3 | undefined, highScore = -Infinity;
  const point = new THREE.Vector3();
  for (const part of wood) {
    const positions = part.geometry.getAttribute('position'), normals = part.geometry.getAttribute('normal');
    for (let index = 0; index < positions.count; index++) {
      point.fromBufferAttribute(positions, index);
      const radius = Math.hypot(point.x, point.z), up = normals.getY(index), fraction = point.y / height;
      if (up < 0.5 || radius < height * 0.07 || radius > height * 0.4) continue;
      if (fraction > 0.2 && fraction < 0.5) {
        const score = up * 0.5 - Math.abs(fraction - 0.32) * 4 + radius / height;
        if (score > lowScore) { lowScore = score; low = point.clone(); }
      }
      if (fraction > 0.3 && fraction < 0.62) {
        const score = up - Math.abs(fraction - 0.45) * 2 - Math.abs(radius / height - 0.2) * 1.5;
        if (score > highScore) { highScore = score; high = point.clone(); }
      }
    }
  }
  const result: Pick<TreeModel, 'birdSpot' | 'climb'> = { birdSpot: low?.add(new THREE.Vector3(0, 0.01, 0)) };
  if (!high) return result;
  try {
    const geometry = wood.length === 1 ? wood[0].geometry : undefined;
    if (!geometry) return result;
    const surface = new TreeClimbSurface(geometry, geometry);
    const route = surface.routeTo(high);
    const contact = route && surface.topPoint(route.points[route.points.length - 1].position);
    if (route && contact) result.climb = { surface, route, perch: contact.position.add(new THREE.Vector3(0, 0.012, 0)) };
  } catch { /* the species stays unclimbable */ }
  return result;
}

/** Load every species and return its adult and young shapes. */
export async function loadTreeModels(loader: GLTFLoader): Promise<TreeModel[]> {
  const models: TreeModel[] = [];
  await Promise.all(treeSpeciesList.map(async species => {
    const spec = treeSpecs[species];
    const [adults, youngs] = await Promise.all([loader.loadAsync(spec.url), spec.youngUrl ? loader.loadAsync(spec.youngUrl) : undefined]);
    const build = (scene: THREE.Object3D, name: string, young: boolean) => {
      const parts = collect(scene, name), size = normalise(parts, young ? spec.youngHeight : spec.adultHeight, !young && !!spec.roots);
      models.push({ species, young, parts, ...size, ...(!young && spec.climbable ? branchSpots(parts, size.height) : {}) });
    };
    for (const name of spec.adultNodes) build(adults.scene, name, false);
    for (const name of spec.youngNodes) build((youngs ?? adults).scene, name, true);
  }));
  return models;
}

const WEIGHTS: Record<'dense' | 'normal' | 'sparse', Record<TreeSpecies, number>> = {
  dense: { spruce: 0.3, pine: 0.1, birch: 0.1, oak: 0.2, beech: 0.3 },
  normal: { spruce: 0.15, pine: 0.15, birch: 0.18, oak: 0.28, beech: 0.24 },
  sparse: { spruce: 0.1, pine: 0.3, birch: 0.35, oak: 0.2, beech: 0.05 },
};

/** Pick a species for a spot: habitat sets the mix and slow-varying patches group each kind into stands. */
export function pickSpecies(x: number, z: number, habitat: 'dense' | 'normal' | 'sparse', roll: number): TreeSpecies {
  const weights = treeSpeciesList.map((species, index) =>
    WEIGHTS[habitat][species] * (0.25 + 1.5 * (0.5 + 0.5 * Math.sin(x * 0.045 + index * 1.9) * Math.cos(z * 0.038 + index * 2.7))));
  let remaining = roll * weights.reduce((sum, weight) => sum + weight, 0);
  for (const [index, weight] of weights.entries()) { remaining -= weight; if (remaining <= 0) return treeSpeciesList[index]; }
  return treeSpeciesList[treeSpeciesList.length - 1];
}
