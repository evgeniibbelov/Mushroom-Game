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
}

export const treeSpecs: Record<TreeSpecies, SpeciesSpec> = {
  spruce: { url: '/assets/trees/spruce/spruce.glb', adultNodes: ['a', 'b'], youngNodes: ['young'], adultHeight: 18, youngHeight: 3.4, climbable: false },
  pine: { url: '/assets/trees/pine/pine.glb', youngUrl: '/assets/trees/pine/pine-young.glb', adultNodes: ['a', 'b', 'c'], youngNodes: ['a', 'b', 'c'], adultHeight: 16, youngHeight: 2.8, climbable: false },
  birch: { url: '/assets/trees/birch/birch.glb', adultNodes: ['a', 'b'], youngNodes: ['young'], adultHeight: 13, youngHeight: 4, climbable: true },
  oak: { url: '/assets/trees/oak/oak.glb', adultNodes: ['a', 'b'], youngNodes: ['young'], adultHeight: 14, youngHeight: 4.2, climbable: true },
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

export const isWood = (material: THREE.Material) => /trunk|bark|branch/i.test(material.name);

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
function normalise(parts: TreePart[], targetHeight: number, straighten = false): { height: number; baseRadius: number } {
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
  // Pines are recentred on the trunk first (their ground plate is off-axis), then share the base reshaping.
  const straightRadius = straighten ? straightenTrunk(parts, targetHeight) : undefined;
  const trunkRadius = reshapeBase(parts, targetHeight, straightRadius === undefined ? undefined : straightRadius * 1.1);
  // Sink the whole tree a little so no trunk ever hangs above uneven ground.
  const sink = Math.max(0.12, trunkRadius * 0.35);
  for (const part of parts) { part.geometry.translate(0, -sink, 0); part.geometry.computeBoundingBox(); part.geometry.computeBoundingSphere(); }
  return { height: targetHeight, baseRadius: Math.max(0.1, trunkRadius * 1.1) };
}

/**
 * Some scanned trunks (the pines) jog sideways and step from thin to wide a little above the ground. Track the
 * trunk's centre and radius up its lower part, then pull the centre onto a straight line, make the radius never
 * widen going up, and shift everything above rigidly so the crown stays attached.
 */
function straightenTrunk(parts: TreePart[], height: number): number | undefined {
  const wood = parts.filter(part => isWood(part.material));
  if (!wood.length) return;
  const slices = 36, top = height * 0.5, step = top / slices;
  const centre: THREE.Vector2[] = [], radius: number[] = [];
  const near = (y: number, cx: number, cz: number, gate: number, visit: (x: number, z: number, dist: number) => void) => {
    for (const part of wood) {
      const position = part.geometry.getAttribute('position');
      for (let index = 0; index < position.count; index++) {
        if (Math.abs(position.getY(index) - y) > step * 0.6) continue;
        const x = position.getX(index), z = position.getZ(index), dist = Math.hypot(x - cx, z - cz);
        if (dist < gate) visit(x, z, dist);
      }
    }
  };
  let cx = 0, cz = 0, r = height * 0.03, seeded = false;
  for (let k = 0; k <= slices; k++) {
    const y = k * step;
    let gate = seeded ? r * 1.8 + step : height * 0.05;
    for (let pass = 0; pass < 4; pass++) {
      let sx = 0, sz = 0, count = 0; const dists: number[] = [];
      near(y, cx, cz, gate, (x, z, dist) => { sx += x; sz += z; count++; dists.push(dist); });
      if (!count) break;
      cx = sx / count; cz = sz / count; seeded = true;
      const ring: number[] = [];
      near(y, cx, cz, gate, (_x, _z, dist) => ring.push(dist));
      ring.sort((first, second) => first - second);
      r = Math.max(0.02, ring[Math.floor(ring.length * 0.6)]);
      gate = r * 1.6;
    }
    centre.push(new THREE.Vector2(cx, cz)); radius.push(r);
  }
  // Tracking is only trustworthy while the trunk is the sole thing near the axis: stop at the first branch whorl.
  let valid = slices;
  for (let k = 3; k <= slices; k++) {
    const ref = radius.slice(Math.max(2, k - 4), k).sort((first, second) => first - second)[1] ?? radius[k - 1];
    if (radius[k] > ref * 1.7 + 0.01 || centre[k].distanceTo(centre[k - 1]) > Math.max(ref * 2.5, height * 0.004)) { valid = k - 1; break; }
  }
  if (valid < 5) return undefined;
  // The ground-plate flare is off-axis on some models: centre the tree on the trunk above it, not on the plate.
  const origin = centre[3].clone();
  for (const part of parts) {
    const position = part.geometry.getAttribute('position');
    for (let index = 0; index < position.count; index++) { position.setX(index, position.getX(index) - origin.x); position.setZ(index, position.getZ(index) - origin.y); }
  }
  for (const point of centre) point.sub(origin);
  for (let k = 1; k < valid; k++) radius[k] = [radius[k - 1], radius[k], radius[k + 1]].sort((first, second) => first - second)[1];
  const start = 2, first = centre[start], last = centre[valid];
  const target = [...radius];
  for (let k = valid - 1; k >= start; k--) target[k] = Math.max(radius[k], target[k + 1]);
  const along = (k: number) => Math.min(valid, Math.max(start, k));
  const sample = (y: number): { dx: number; dz: number; scale: number; k: number } => {
    const f = THREE.MathUtils.clamp(y / step, start, valid), a = Math.floor(f), b = Math.min(valid, a + 1), t = f - a;
    const line = (i: number) => first.clone().lerp(last, (i - start) / (valid - start)).sub(centre[i]);
    const da = line(a), db = line(b), ra = target[a] / radius[a], rb = target[b] / radius[b];
    return { dx: da.x + (db.x - da.x) * t, dz: da.y + (db.y - da.y) * t, scale: ra + (rb - ra) * t, k: f };
  };
  const reachTop = valid * step;
  for (const part of parts) {
    const position = part.geometry.getAttribute('position'), wooden = isWood(part.material);
    for (let index = 0; index < position.count; index++) {
      const y = position.getY(index);
      if (y < start * step) continue;
      const { dx, dz, scale, k } = sample(Math.min(y, reachTop));
      let x = position.getX(index), z = position.getZ(index);
      if (wooden && y <= reachTop) {
        const i = along(Math.round(k)), c = centre[i], dist = Math.hypot(x - c.x, z - c.y), reach = radius[i] * 1.6;
        if (dist < reach) { const blend = 1 - THREE.MathUtils.smoothstep(dist, reach * 0.7, reach), factor = 1 + (scale - 1) * blend; x = c.x + (x - c.x) * factor; z = c.y + (z - c.y) * factor; }
      }
      position.setX(index, x + dx); position.setZ(index, z + dz);
    }
    position.needsUpdate = true; part.geometry.computeVertexNormals();
  }
  return Math.max(...radius.slice(start, 7));
}

/**
 * Real trees do not stand on a wide flat plate: pull any plate-like flare at the foot in to a gentle swell
 * around the trunk and return the trunk radius just above it.
 */
function reshapeBase(parts: TreePart[], height: number, knownTrunk?: number): number {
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
  const trunk = knownTrunk ?? Math.max(0.05, Math.min(reading(band, 0.3), reading(ground, 0.8), height * 0.025, 0.4));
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
      const parts = collect(scene, name), size = normalise(parts, young ? spec.youngHeight : spec.adultHeight, species === 'pine');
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
