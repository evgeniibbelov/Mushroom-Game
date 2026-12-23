import * as THREE from 'three';
import { noise } from './mountain';
import { randomGenerator } from './models';
import { pickSpecies, type TreeModel, type TreeSpecies } from './trees';
import { TreeImpostors } from './tree-impostors';

/**
 * The land beyond the world's edge. The playable terrain mesh stops a few metres past the walls; without more, whatever stands on its edge
 * (the lake basin's 20 m hills above all) shows its cut-off side against the sky. This rim carries the ground on for `rimWidth` metres:
 * it keeps the world's own relief, rises into a low ridge, wooded wherever the world's edge is wooded, and falls away again behind that
 * crest, so from inside the world its outer edge is always hidden behind it and the eye only meets hills and trees fading into the haze.
 * Pure geometry and instancing; the world passes in its own ground, colouring and playable area.
 */
export const rimWidth = 90;
/** The ridge starts rising only past every part of the playable mesh, so the rim never stands above the ground it continues. */
const riseFrom = 16, crestAt = 52, fallFrom = 66;

export interface RimSurface {
  /** Ground colour, as the terrain paints it. */
  color: THREE.Color;
  /** Terrain material group: 0 forest floor, 1 meadow, 3 sand. */
  kind: 0 | 1 | 3;
  /** 0 open ground, 1 woodland: how thickly trees stand there. */
  wooded: number;
}
export interface RimContext {
  inWorld(x: number, z: number, margin: number): boolean;
  /** True where the playable terrain mesh already draws the ground. */
  covered(x: number, z: number): boolean;
  /** The world's own ground height (it is defined beyond the edge as well). */
  ground(x: number, z: number): number;
  /** The nearest playable point. */
  clamp(x: number, z: number): { x: number; z: number };
  /** What the world's ground is like at a playable point. */
  surface(x: number, z: number): RimSurface;
  /** Bounding box of the playable world. */
  bounds: { x0: number; x1: number; z0: number; z1: number };
}

const smooth = (value: number, from: number, to: number) => { const t = Math.min(1, Math.max(0, (value - from) / (to - from))); return t * t * (3 - 2 * t); };

/** Metres outside the playable world (0 inside it, Infinity farther out than the rim reaches). */
export function outsideDistance(context: RimContext, x: number, z: number): number {
  if (context.inWorld(x, z, 0)) return 0;
  if (!context.inWorld(x, z, -rimWidth)) return Infinity;
  let low = 0, high = rimWidth;
  for (let step = 0; step < 9; step++) { const mid = (low + high) / 2; if (context.inWorld(x, z, -mid)) high = mid; else low = mid; }
  return high;
}

/** Height of the rim's ridge above the world's own ground, `outside` metres past the edge: higher where it is wooded, uneven along its length. */
export function rimRise(x: number, z: number, outside: number, wooded: number): number {
  if (outside <= riseFrom) return 0;
  const swell = 0.55 + 0.9 * (0.5 + 0.5 * noise(x * 0.021 + 5.3, z * 0.021 - 2.2)) + 0.25 * noise(x * 0.07, z * 0.07 + 8);
  const crest = (3.5 + 4.5 * wooded) * swell;
  return crest * smooth(outside, riseFrom, crestAt) - (crest + 9) * smooth(outside, fallFrom, rimWidth);
}

interface RimSample { outside: number; height: number; surface: RimSurface }

/** The surface of the edge nearest a point. It changes only along the edge, so it is worked out once per 3 m of edge and reused outward. */
const surfaceCaches = new WeakMap<RimContext, Map<string, RimSurface>>();
function edgeSurface(context: RimContext, x: number, z: number): RimSurface {
  const near = context.clamp(x, z), qx = Math.round(near.x / 3) * 3, qz = Math.round(near.z / 3) * 3, key = `${qx},${qz}`;
  const cache = surfaceCaches.get(context) ?? surfaceCaches.set(context, new Map()).get(context)!;
  let surface = cache.get(key);
  if (!surface) { const inside = context.inWorld(qx, qz, 0) ? { x: qx, z: qz } : near; surface = context.surface(inside.x, inside.z); cache.set(key, surface); }
  return surface;
}

/** The rim's ground: a 3 m grid round the world, from just inside the playable mesh's edge out to `rimWidth`. */
export function createRimGeometry(context: RimContext): THREE.BufferGeometry {
  const cell = 3, { x0, x1, z0, z1 } = context.bounds;
  const startX = Math.floor((x0 - rimWidth) / cell) * cell, startZ = Math.floor((z0 - rimWidth) / cell) * cell;
  const columns = Math.ceil((x1 + rimWidth - startX) / cell), rows = Math.ceil((z1 + rimWidth - startZ) / cell);
  const pointX = (index: number) => startX + (index % (columns + 1)) * cell, pointZ = (index: number) => startZ + Math.floor(index / (columns + 1)) * cell;
  // First only how far each grid point lies outside the world (cheap); the rest is worked out for the points a kept cell uses.
  const outside = new Float32Array((rows + 1) * (columns + 1));
  for (let index = 0; index < outside.length; index++) {
    const x = pointX(index), z = pointZ(index);
    outside[index] = context.inWorld(x, z, cell * 1.5) ? -1 : outsideDistance(context, x, z);
  }
  const samples = new Map<number, RimSample>();
  const sample = (index: number): RimSample => {
    let found = samples.get(index);
    if (!found) {
      const x = pointX(index), z = pointZ(index), surface = edgeSurface(context, x, z), distance = Math.max(0, outside[index]);
      // Inside the playable mesh's reach the rim lies a little under it, so the two never fight; past it the rim is the only ground.
      const sink = context.covered(x, z) ? 0.3 : 0;
      found = { outside: distance, height: context.ground(x, z) + rimRise(x, z, distance, surface.wooded) - sink, surface };
      samples.set(index, found);
    }
    return found;
  };
  const positions: number[] = [], colors: number[] = [], uvs: number[] = [], remap = new Map<number, number>();
  const groups: Record<0 | 1 | 3, number[]> = { 0: [], 1: [], 3: [] };
  const vertex = (index: number): number => {
    const known = remap.get(index);
    if (known !== undefined) return known;
    const point = sample(index), x = pointX(index), z = pointZ(index), slot = positions.length / 3;
    remap.set(index, slot);
    positions.push(x, point.height, z);
    uvs.push((x + 120) / 240, (120 - z) / 240);
    // The colour is the edge's own, carried outward; a slow mottle keeps it from running in stripes, and under the trees the floor is darker.
    const tone = point.surface.color.clone().multiplyScalar((0.9 + 0.14 * noise(x * 0.035 + 1.7, z * 0.035 - 3.1)) * (1 - 0.1 * point.surface.wooded * smooth(point.outside, 1, 8)));
    colors.push(tone.r, tone.g, tone.b);
    return slot;
  };
  for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
    const a = row * (columns + 1) + column, b = a + 1, c = a + columns + 1, d = c + 1, corners = [a, b, c, d];
    // Cells wholly inside the world are the playable mesh's own; cells reaching past the rim's width are left out.
    if (corners.some(corner => !Number.isFinite(outside[corner])) || corners.every(corner => outside[corner] <= 0)) continue;
    const kinds = corners.map(corner => sample(corner).surface.kind), kind = kinds.filter(value => value === kinds[0]).length >= 2 ? kinds[0] : kinds[3];
    groups[kind].push(vertex(a), vertex(c), vertex(b), vertex(b), vertex(c), vertex(d));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex([...groups[0], ...groups[1], ...groups[3]]);
  geometry.addGroup(0, groups[0].length, 0);
  geometry.addGroup(groups[0].length, groups[1].length, 1);
  geometry.addGroup(groups[0].length + groups[1].length, groups[3].length, 3);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/** Height of the rim's ground at a point (its own ridge included), for whatever stands on it. */
export function rimGround(context: RimContext, x: number, z: number): number {
  const outside = outsideDistance(context, x, z);
  return context.ground(x, z) + rimRise(x, z, Number.isFinite(outside) ? outside : rimWidth, edgeSurface(context, x, z).wooded);
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Trees: the real tree shapes near the walker; farther out, pictures of those same shapes (see `tree-impostors.ts`), so the woods
// keep their leaves and branches from across the lake, from the tower or from the mountain.

interface FarTree { position: THREE.Vector3; model: TreeModel; matrix: THREE.Matrix4; tint: THREE.Color; rim: boolean }

/**
 * Every tree beyond the detailed range is drawn as a picture of its own shape, so the woods stay woods with distance instead of
 * thinning to bare ground. The rim's own trees are also drawn here with their real shapes when the walker is near (the world's
 * trees draw theirs themselves).
 */
export class FarWoods {
  private readonly trees: FarTree[] = [];
  private readonly impostors: TreeImpostors;
  private readonly far = new Map<TreeModel, THREE.InstancedMesh>();
  private readonly real = new Map<TreeModel, { meshes: THREE.InstancedMesh[]; trees: FarTree[] }>();
  /** Index of the first rim tree: those before it are the world's own, skipped while `skip` says they are replaced. */
  private worldTrees = 0;
  private readonly scene: THREE.Scene;

  /** `low` is asked when the pictures are taken, at the first frame: smaller pictures on the low quality setting. */
  constructor(scene: THREE.Scene, low: () => boolean = () => false) {
    this.scene = scene;
    this.impostors = new TreeImpostors(scene, low);
  }

  /** The world's own trees: only their far pictures are drawn here. */
  addWorldTree(model: TreeModel, matrix: THREE.Matrix4, position: THREE.Vector3, random: () => number): void {
    this.trees.push({ position, model, matrix, tint: this.tint(random), rim: false });
    this.worldTrees = this.trees.length;
  }

  /** Plants the rim's woods: real tree shapes, chosen like the world's own, wherever the edge they continue is wooded. */
  plantRim(context: RimContext, models: TreeModel[], seed: number): void {
    const random = randomGenerator(seed), spacing = 4.4, { x0, x1, z0, z1 } = context.bounds, transform = new THREE.Object3D();
    const adults = (species: TreeSpecies) => models.filter(model => model.species === species && !model.young);
    for (let x = x0 - rimWidth; x <= x1 + rimWidth; x += spacing) for (let z = z0 - rimWidth; z <= z1 + rimWidth; z += spacing) {
      if (context.inWorld(x, z, spacing)) continue;
      const px = x + (random() - 0.5) * spacing * 0.9, pz = z + (random() - 0.5) * spacing * 0.9;
      const outside = outsideDistance(context, px, pz);
      // Trees start just past the walls and stop short of the ridge's far fall, which is never seen from inside.
      if (!(outside > 1.5 && outside < fallFrom + 2)) continue;
      const surface = edgeSurface(context, px, pz);
      // Thick woods with the odd gap; on open edges only a scatter of trees.
      const keep = surface.wooded * (0.62 + 0.38 * noise(px * 0.05 + 3, pz * 0.05 - 1));
      if (random() > keep) continue;
      const options = adults(pickSpecies(px, pz, surface.wooded > 0.8 ? 'dense' : 'normal', random()));
      if (!options.length) continue;
      const model = options[Math.floor(random() * options.length)], scale = 0.82 + random() * 0.4, stretch = 0.92 + random() * 0.2;
      // Planted at the lowest ground under the trunk, so on a slope no cut-off trunk end hangs in the air.
      const reach = model.baseRadius * scale * 1.2 + 0.1;
      // The ridge itself changes slowly, so it is taken once at the trunk; only the ground is felt round it.
      const ridge = rimRise(px, pz, outside, surface.wooded);
      const base = Math.min(...[[0, 0], [reach, 0], [-reach, 0], [0, reach], [0, -reach]].map(([dx, dz]) => context.ground(px + dx, pz + dz))) + ridge - 0.1;
      transform.position.set(px, base, pz); transform.scale.set(scale, scale * stretch, scale); transform.rotation.set(0, random() * Math.PI * 2, 0); transform.updateMatrix();
      const tree: FarTree = { position: transform.position.clone(), model, matrix: transform.matrix.clone(), tint: this.tint(random), rim: true };
      this.trees.push(tree);
      const group = this.real.get(model) ?? this.real.set(model, { meshes: [], trees: [] }).get(model)!;
      group.trees.push(tree);
    }
    for (const [model, group] of this.real) {
      group.meshes = model.parts.map(part => {
        const mesh = new THREE.InstancedMesh(part.geometry, part.material, group.trees.length);
        mesh.count = 0; mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.name = 'Rim woods';
        this.scene.add(mesh);
        return mesh;
      });
    }
    this.buildFar();
  }

  /** Room for every tree's picture at once, one instanced mesh per shape; the count drawn is set on each cull. */
  private buildFar(): void {
    const counts = new Map<TreeModel, number>();
    for (const tree of this.trees) counts.set(tree.model, (counts.get(tree.model) ?? 0) + 1);
    for (const [model, count] of counts) if (!this.far.has(model)) this.far.set(model, this.impostors.mesh(model, count));
  }

  /** Real shapes for the rim's trees within `near` of the camera, pictures for every tree between `near` and `far`. */
  cull(camera: THREE.Vector3, near: number, far: number, skip: (index: number) => boolean): void {
    if (this.far.size === 0 && this.trees.length) this.buildFar();
    for (const group of this.real.values()) for (const mesh of group.meshes) mesh.count = 0;
    for (const mesh of this.far.values()) mesh.count = 0;
    for (const [index, tree] of this.trees.entries()) {
      const distance = Math.hypot(tree.position.x - camera.x, tree.position.z - camera.z);
      if (distance >= far || (index < this.worldTrees && skip(index))) continue;
      if (distance < near) {
        if (!tree.rim) continue;
        for (const mesh of this.real.get(tree.model)!.meshes) mesh.setMatrixAt(mesh.count++, tree.matrix);
        continue;
      }
      const mesh = this.far.get(tree.model)!, slot = mesh.count++;
      mesh.setMatrixAt(slot, tree.matrix); mesh.setColorAt(slot, tree.tint);
    }
    for (const mesh of this.far.values()) { mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }
    for (const group of this.real.values()) for (const mesh of group.meshes) mesh.instanceMatrix.needsUpdate = true;
  }

  /** A slight difference of shade from tree to tree, as the real ones differ in light and age. */
  private tint(random: () => number): THREE.Color {
    return new THREE.Color(1, 1, 1).multiplyScalar(0.9 + random() * 0.18);
  }
}
