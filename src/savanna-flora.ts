import * as THREE from 'three';
import { disposeSource } from './dispose';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createGrassGeometry } from './models';
import { createAcaciaGeometry, createBaobabGeometry, createScrubGeometry } from './savanna-flora-models';
import { holeField, inSavannaRect, savanna, savannaAmount, savannaBare, termiteField, waterholes } from './savanna';

/**
 * The savanna's plants: flat-topped umbrella thorn acacias and baobabs (scanned CC0 meshes, decimated by `scripts/optimize-savanna.mjs`), thorn scrub,
 * tufts of tall straw-coloured grass and scattered rocks. Everything is drawn as instanced meshes split into square chunks, so distant chunks are culled.
 */
export type SavannaKind = 'acacia' | 'baobab' | 'scrub' | 'grass' | 'grassLow' | 'rock';
export interface SavannaSite { kind: SavannaKind; x: number; z: number; y: number; scale: number; yaw: number }
export const savannaFloraCounts = { baobab: 22, acacia: 150, scrub: 450, grass: 72000, grassLow: 90000, rock: 100 } as const;
/** Metres of height per unit of scale for each tree model, the depth its base is sunk below its own origin, and the trunk's radius per unit of scale (the models are procedural: see `savanna-flora-models.ts`). */
export const treeSpecs = {
  acacia: { height: 1.61, base: 0, trunk: 0.06 },
  baobab: { height: 1.65, base: 0, trunk: 0.4 },
} as const;
const sources: Partial<Record<'acacia' | 'baobab', { geometry: THREE.BufferGeometry; material: THREE.Material }>> = {};
const treeMaterial = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, side: THREE.DoubleSide });

/** Builds the tree models (they are generated, not downloaded; the loader argument is kept so callers need not change). */
export async function loadSavannaTrees(_loader?: GLTFLoader): Promise<void> {
  sources.acacia ??= { geometry: createAcaciaGeometry(), material: treeMaterial() };
  sources.baobab ??= { geometry: createBaobabGeometry(), material: treeMaterial() };
}

/** Drops the two tree meshes; `loadSavannaTrees` brings them back. */
export function unloadSavannaTrees(): void {
  for (const kind of Object.keys(sources) as (keyof typeof sources)[]) { disposeSource(sources[kind]); delete sources[kind]; }
}

function generator(seed: number): () => number {
  let state = (seed * 2654435761) >>> 0 || 1;
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
}
const smooth = (value: number, from: number, to: number) => { const t = Math.min(1, Math.max(0, (value - from) / (to - from))); return t * t * (3 - 2 * t); };
const noise = (x: number, z: number) => (Math.sin(x * 0.043 + Math.cos(z * 0.051) * 2) + Math.sin(z * 0.037 - x * 0.021 + 1.3)) * 0.25 + 0.5;

/** True where open ground may carry plants: inside the savanna, past the desert's sand and out of the water holes. */
function dry(x: number, z: number, margin = 6, crown = 0): boolean {
  if (!inSavannaRect(x, z, margin) || savannaAmount(x, z) < 0.35) return false;
  // A crown of radius `crown` must not reach over the water: keep its edge (plus 3 m) outside the shoreline.
  return waterholes.every(hole => holeField(x, z, hole) > (crown > 0 ? Math.max(1.12, 1 + (crown + 3) / Math.min(hole.rx, hole.rz)) : 1.12));
}

/** 0 at the waterline to 1 about 12 m out: the grass thins to nothing on the clay of the banks. */
const shoreThin = (x: number, z: number): number => waterholes.reduce((least, hole) => Math.min(least, smooth(holeField(x, z, hole), 1.04, 1 + 12 / Math.min(hole.rx, hole.rz))), 1);

/** Where every plant stands. Trees are kept apart by a minimum spacing; acacias gather in loose groves, baobabs stand alone on the higher ground. */
export function planSavannaSites(ground: (x: number, z: number) => number, random: () => number = generator(5801)): SavannaSite[] {
  const sites: SavannaSite[] = [], trees: { x: number; z: number; r: number }[] = [];
  const sizeX = savanna.x1 - savanna.x0, sizeZ = savanna.z1 - savanna.z0;
  const free = (x: number, z: number, radius: number) => trees.every(tree => Math.hypot(tree.x - x, tree.z - z) > tree.r + radius);
  const push = (kind: SavannaKind, x: number, z: number, scale: number, yaw = random() * Math.PI * 2) => sites.push({ kind, x, z, y: ground(x, z), scale, yaw });
  let placed = 0;
  for (let attempt = 0; attempt < 6000 && placed < savannaFloraCounts.baobab; attempt++) {
    const x = savanna.x0 + 30 + random() * (sizeX - 60), z = savanna.z0 + 25 + random() * (sizeZ - 50), scale = 8 + random() * 3.5;
    if (!dry(x, z, 14, scale * 1.2) || savannaAmount(x, z) < 0.9 || Math.hypot(x - termiteField.x, z - termiteField.z) < termiteField.radius || !free(x, z, 60)) continue;
    push('baobab', x, z, scale); trees.push({ x, z, r: scale * 1.2 }); placed++;
  }
  placed = 0;
  for (let attempt = 0; attempt < 12000 && placed < savannaFloraCounts.acacia; attempt++) {
    const x = savanna.x0 + 10 + random() * (sizeX - 20), z = savanna.z0 + 8 + random() * (sizeZ - 16);
    const scale = 3.3 + random() * 2.2;
    if (!dry(x, z, 8, scale * 1.3) || random() > 0.15 + 0.85 * smooth(noise(x, z), 0.42, 0.7) || Math.hypot(x - termiteField.x, z - termiteField.z) < termiteField.radius * 0.7) continue;
    if (!free(x, z, 7)) continue;
    push('acacia', x, z, scale); trees.push({ x, z, r: scale * 0.9 }); placed++;
  }
  // Perch groves: small acacias a few metres apart, so a troop of monkeys can leap from crown to crown (about eight clumps of five).
  const groves = 8;
  for (let grove = 0, attempt = 0; grove < groves && attempt < 3000; attempt++) {
    const cx = savanna.x0 + 20 + random() * (sizeX - 40), cz = savanna.z0 + 20 + random() * (sizeZ - 40);
    if (!dry(cx, cz, 14, 12) || !free(cx, cz, 14)) continue;
    let made = 0;
    for (let tries = 0; tries < 60 && made < 5; tries++) {
      const angle = random() * Math.PI * 2, reach = 3 + random() * 6, x = cx + Math.cos(angle) * reach, z = cz + Math.sin(angle) * reach;
      const scale = 2.2 + random() * 1.2;
      if (!dry(x, z, 8, scale * 1.3) || !free(x, z, 3)) continue; push('acacia', x, z, scale); trees.push({ x, z, r: scale * 0.9 }); made++;
    }
    grove++;
  }
  placed = 0;
  for (let attempt = 0; attempt < 8000 && placed < savannaFloraCounts.scrub; attempt++) {
    const x = savanna.x0 + random() * sizeX, z = savanna.z0 + random() * sizeZ;
    if (!dry(x, z, 3, 1.5) || random() > 0.35 + 0.65 * smooth(noise(x + 40, z - 70), 0.4, 0.65) || !free(x, z, 1.6)) continue;
    push('scrub', x, z, 0.9 + random() * 1.1); placed++;
  }
  placed = 0;
  for (let attempt = 0; attempt < savannaFloraCounts.grass * 3 && placed < savannaFloraCounts.grass; attempt++) {
    const x = savanna.x0 + random() * sizeX, z = savanna.z0 + random() * sizeZ;
    if (!inSavannaRect(x, z, 2) || savannaAmount(x, z) < 0.12 || !waterholes.every(hole => holeField(x, z, hole) > 1.04)) continue;
    // Thick where the ground is not bare, thin through the belt where the desert still shows.
    if (random() > (1 - savannaBare(x, z) * 0.85) * smooth(savannaAmount(x, z), 0.1, 0.7) * (0.5 + 0.5 * smooth(noise(x - 30, z + 20), 0.3, 0.6))) continue;
    if (random() > shoreThin(x, z)) continue;
    push('grass', x, z, 2.3 + random() * 1.9); placed++;
  }
  placed = 0;
  // A second, shorter grass fills in between the tall tufts so the ground cover is thick; it grows wherever the tall grass does, a little denser.
  for (let attempt = 0; attempt < savannaFloraCounts.grassLow * 3 && placed < savannaFloraCounts.grassLow; attempt++) {
    const x = savanna.x0 + random() * sizeX, z = savanna.z0 + random() * sizeZ;
    if (!inSavannaRect(x, z, 2) || savannaAmount(x, z) < 0.12 || !waterholes.every(hole => holeField(x, z, hole) > 1.04)) continue;
    if (random() > (1 - savannaBare(x, z) * 0.7) * smooth(savannaAmount(x, z), 0.1, 0.6)) continue;
    if (random() > shoreThin(x, z)) continue;
    push('grassLow', x, z, 1.1 + random() * 1.0); placed++;
  }
  placed = 0;
  for (let attempt = 0; attempt < 3000 && placed < savannaFloraCounts.rock; attempt++) {
    const x = savanna.x0 + random() * sizeX, z = savanna.z0 + random() * sizeZ;
    if (!dry(x, z, 4) || !free(x, z, 3)) continue;
    push('rock', x, z, 0.35 + Math.pow(random(), 3) * 2.4); placed++;
  }
  return sites;
}

const tint = (geometry: THREE.BufferGeometry, color: THREE.ColorRepresentation, jitter: number, random: () => number): THREE.BufferGeometry => {
  const base = new THREE.Color(color), count = geometry.getAttribute('position').count, colours = new Float32Array(count * 3), mix = new THREE.Color();
  for (let index = 0; index < count; index++) { mix.copy(base).offsetHSL(0, 0, (random() - 0.5) * jitter); colours[index * 3] = mix.r; colours[index * 3 + 1] = mix.g; colours[index * 3 + 2] = mix.b; }
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3)); return geometry;
};
function rockGeometry(random: () => number): THREE.BufferGeometry {
  const geometry = new THREE.IcosahedronGeometry(0.5, 1), position = geometry.getAttribute('position');
  for (let index = 0; index < position.count; index++) { const k = 0.82 + random() * 0.3; position.setXYZ(index, position.getX(index) * k * 1.15, position.getY(index) * k * 0.7, position.getZ(index) * k); }
  geometry.translate(0, 0.12, 0); geometry.computeVertexNormals();
  return tint(geometry, '#9b8a74', 0.2, random);
}

const chunkSize = 50;
export interface SavannaFlora { group: THREE.Group; colliders: { x: number; z: number; r: number; height: number }[]; setGrassDensity(fraction: number): void }

/** Builds the instanced plants. Trees need their meshes loaded first (`loadSavannaTrees`); until then they are left out. */
export function buildSavannaFlora(scene: THREE.Scene, sites: SavannaSite[], seed = 17): SavannaFlora {
  const group = new THREE.Group(); group.name = 'savanna-flora'; scene.add(group);
  const random = generator(seed), colliders: SavannaFlora['colliders'] = [];
  const grassMaterial = new THREE.MeshStandardMaterial({ color: '#d4c277', roughness: 0.95, side: THREE.DoubleSide });
  const kinds: Record<SavannaKind, { geometry: THREE.BufferGeometry; material: THREE.Material; lift: number; shadow: boolean } | undefined> = {
    acacia: sources.acacia && { ...sources.acacia, lift: treeSpecs.acacia.base / treeSpecs.acacia.height, shadow: true },
    baobab: sources.baobab && { ...sources.baobab, lift: treeSpecs.baobab.base / treeSpecs.baobab.height, shadow: true },
    scrub: { geometry: createScrubGeometry(), material: treeMaterial(), lift: 0, shadow: false },
    grass: { geometry: createGrassGeometry(), material: grassMaterial, lift: 0, shadow: false },
    grassLow: { geometry: createGrassGeometry(), material: new THREE.MeshStandardMaterial({ color: '#c3b96a', roughness: 0.95, side: THREE.DoubleSide }), lift: 0, shadow: false },
    rock: { geometry: rockGeometry(random), material: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }), lift: 0, shadow: true },
  };
  const chunks = new Map<string, SavannaSite[]>();
  for (const site of sites) {
    if (!kinds[site.kind]) continue;
    const key = `${site.kind}:${Math.floor(site.x / chunkSize)}:${Math.floor(site.z / chunkSize)}`;
    (chunks.get(key) ?? chunks.set(key, []).get(key)!).push(site);
  }
  const grassMeshes: { mesh: THREE.InstancedMesh; full: number }[] = [];
  const matrix = new THREE.Matrix4(), quaternion = new THREE.Quaternion(), euler = new THREE.Euler(), colour = new THREE.Color();
  for (const [key, members] of chunks) {
    const kind = key.split(':')[0] as SavannaKind, spec = kinds[kind]!;
    const mesh = new THREE.InstancedMesh(spec.geometry, spec.material, members.length);
    members.forEach((site, index) => {
      const lift = site.scale * spec.lift, tilt = kind === 'grass' || kind === 'grassLow' ? (random() - 0.5) * 0.25 : kind === 'rock' ? random() * 0.4 : 0;
      euler.set(tilt, site.yaw, kind === 'grass' || kind === 'grassLow' ? (random() - 0.5) * 0.25 : 0); quaternion.setFromEuler(euler);
      const stretch = kind === 'rock' ? new THREE.Vector3(site.scale, site.scale * (0.6 + random() * 0.5), site.scale * (0.8 + random() * 0.5)) : new THREE.Vector3(site.scale, site.scale * (kind === 'grass' || kind === 'grassLow' ? 0.8 + random() * 0.5 : 1), site.scale);
      matrix.compose(new THREE.Vector3(site.x, site.y - lift + (kind === 'rock' ? -0.05 * site.scale : 0), site.z), quaternion, stretch);
      mesh.setMatrixAt(index, matrix);
      if (kind === 'grass') mesh.setColorAt(index, colour.setHSL(0.125 + random() * 0.04, 0.38 + random() * 0.2, 0.46 + random() * 0.16));
      if (kind === 'grassLow') mesh.setColorAt(index, colour.setHSL(0.16 + random() * 0.05, 0.34 + random() * 0.2, 0.42 + random() * 0.14));
      if (kind === 'baobab') colliders.push({ x: site.x, z: site.z, r: site.scale * treeSpecs.baobab.trunk, height: site.scale * treeSpecs.baobab.height });
      if (kind === 'acacia') colliders.push({ x: site.x, z: site.z, r: Math.max(0.2, site.scale * treeSpecs.acacia.trunk), height: site.scale * treeSpecs.acacia.height * 0.6 });
    });
    mesh.castShadow = spec.shadow; mesh.receiveShadow = true; mesh.name = `savanna-${kind}`;
    mesh.computeBoundingSphere();
    mesh.frustumCulled = true;
    group.add(mesh);
    if (kind === 'grass' || kind === 'grassLow') grassMeshes.push({ mesh, full: members.length });
  }
  return { group, colliders, setGrassDensity: fraction => { for (const entry of grassMeshes) entry.mesh.count = Math.floor(entry.full * fraction); } };
}
