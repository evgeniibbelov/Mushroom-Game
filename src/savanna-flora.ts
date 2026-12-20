import * as THREE from 'three';
import { disposeSource } from './dispose';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createGrassGeometry } from './models';
import { holeField, inSavannaRect, savanna, savannaAmount, savannaBare, termiteField, waterholes } from './savanna';

/**
 * The savanna's plants: flat-topped umbrella thorn acacias and baobabs (scanned CC0 meshes, decimated by `scripts/optimize-savanna.mjs`), thorn scrub,
 * tufts of tall straw-coloured grass and scattered rocks. Everything is drawn as instanced meshes split into square chunks, so distant chunks are culled.
 */
export type SavannaKind = 'acacia' | 'baobab' | 'scrub' | 'grass' | 'rock';
export interface SavannaSite { kind: SavannaKind; x: number; z: number; y: number; scale: number; yaw: number }
export const savannaFloraCounts = { baobab: 22, acacia: 150, scrub: 700, grass: 72000, rock: 100 } as const;
/** Metres of height per unit of scale for each tree mesh, the depth its base is sunk below its own origin, and the trunk's radius per unit of scale. */
export const treeSpecs = {
  acacia: { url: '/assets/savanna/savanna-acacia-tree.glb', height: 1.61, base: 0.82, trunk: 0.05 },
  baobab: { url: '/assets/savanna/baobab-tree.glb', height: 1.85, base: 0.93, trunk: 0.33 },
} as const;
const sources: Partial<Record<'acacia' | 'baobab', { geometry: THREE.BufferGeometry; material: THREE.Material }>> = {};

export async function loadSavannaTrees(loader: GLTFLoader): Promise<void> {
  await Promise.all((Object.keys(treeSpecs) as (keyof typeof treeSpecs)[]).map(async kind => {
    const gltf = await loader.loadAsync(treeSpecs[kind].url);
    let mesh: THREE.Mesh | undefined;
    gltf.scene.traverse(object => { if ((object as THREE.Mesh).isMesh && !mesh) mesh = object as THREE.Mesh; });
    if (!mesh) return;
    const material = (mesh.material as THREE.MeshStandardMaterial).clone();
    material.roughness = 0.95; material.metalness = 0; material.side = THREE.DoubleSide;
    sources[kind] = { geometry: mesh.geometry, material };
  }));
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
function dry(x: number, z: number, margin = 6): boolean {
  if (!inSavannaRect(x, z, margin) || savannaAmount(x, z) < 0.35) return false;
  return waterholes.every(hole => holeField(x, z, hole) > 1.12);
}

/** Where every plant stands. Trees are kept apart by a minimum spacing; acacias gather in loose groves, baobabs stand alone on the higher ground. */
export function planSavannaSites(ground: (x: number, z: number) => number, random: () => number = generator(5801)): SavannaSite[] {
  const sites: SavannaSite[] = [], trees: { x: number; z: number; r: number }[] = [];
  const sizeX = savanna.x1 - savanna.x0, sizeZ = savanna.z1 - savanna.z0;
  const free = (x: number, z: number, radius: number) => trees.every(tree => Math.hypot(tree.x - x, tree.z - z) > tree.r + radius);
  const push = (kind: SavannaKind, x: number, z: number, scale: number, yaw = random() * Math.PI * 2) => sites.push({ kind, x, z, y: ground(x, z), scale, yaw });
  let placed = 0;
  for (let attempt = 0; attempt < 6000 && placed < savannaFloraCounts.baobab; attempt++) {
    const x = savanna.x0 + 30 + random() * (sizeX - 60), z = savanna.z0 + 25 + random() * (sizeZ - 50), scale = 5.6 + random() * 2.6;
    if (!dry(x, z, 14) || savannaAmount(x, z) < 0.9 || Math.hypot(x - termiteField.x, z - termiteField.z) < termiteField.radius || !free(x, z, 34)) continue;
    push('baobab', x, z, scale); trees.push({ x, z, r: scale * 1.2 }); placed++;
  }
  placed = 0;
  for (let attempt = 0; attempt < 12000 && placed < savannaFloraCounts.acacia; attempt++) {
    const x = savanna.x0 + 10 + random() * (sizeX - 20), z = savanna.z0 + 8 + random() * (sizeZ - 16);
    if (!dry(x, z, 8) || random() > 0.15 + 0.85 * smooth(noise(x, z), 0.42, 0.7) || Math.hypot(x - termiteField.x, z - termiteField.z) < termiteField.radius * 0.7) continue;
    const scale = 3.3 + random() * 2.2;
    if (!free(x, z, 7)) continue;
    push('acacia', x, z, scale); trees.push({ x, z, r: scale * 0.9 }); placed++;
  }
  placed = 0;
  for (let attempt = 0; attempt < 8000 && placed < savannaFloraCounts.scrub; attempt++) {
    const x = savanna.x0 + random() * sizeX, z = savanna.z0 + random() * sizeZ;
    if (!dry(x, z, 3) || random() > 0.35 + 0.65 * smooth(noise(x + 40, z - 70), 0.4, 0.65) || !free(x, z, 1.6)) continue;
    push('scrub', x, z, 0.6 + random() * 0.9); placed++;
  }
  placed = 0;
  for (let attempt = 0; attempt < savannaFloraCounts.grass * 3 && placed < savannaFloraCounts.grass; attempt++) {
    const x = savanna.x0 + random() * sizeX, z = savanna.z0 + random() * sizeZ;
    if (!inSavannaRect(x, z, 2) || savannaAmount(x, z) < 0.12 || !waterholes.every(hole => holeField(x, z, hole) > 1.04)) continue;
    // Thick where the ground is not bare, thin through the belt where the desert still shows.
    if (random() > (1 - savannaBare(x, z) * 0.85) * smooth(savannaAmount(x, z), 0.1, 0.7) * (0.5 + 0.5 * smooth(noise(x - 30, z + 20), 0.3, 0.6))) continue;
    push('grass', x, z, 2.3 + random() * 1.9); placed++;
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
/** A low, flat-topped thorn bush: a tangle of grey twigs under a dome of small olive leaves. */
function scrubGeometry(random: () => number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let index = 0; index < 9; index++) {
    const angle = random() * Math.PI * 2, lean = 0.5 + random() * 0.6, length = 0.55 + random() * 0.4;
    const twig = new THREE.CylinderGeometry(0.008, 0.03, length, 4, 1).translate(0, length / 2, 0).rotateZ(-lean).rotateY(angle);
    parts.push(tint(twig.toNonIndexed(), '#6d6048', 0.1, random));
  }
  for (let index = 0; index < 7; index++) {
    const blob = new THREE.IcosahedronGeometry(0.22 + random() * 0.14, 1).scale(1.4, 0.45, 1.4);
    const angle = random() * Math.PI * 2, radius = random() * 0.38;
    blob.translate(Math.cos(angle) * radius, 0.55 + random() * 0.2, Math.sin(angle) * radius);
    parts.push(tint(blob, random() > 0.5 ? '#7d8442' : '#8c8c4a', 0.14, random));
  }
  return mergeGeometries(parts)!;
}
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
    scrub: { geometry: scrubGeometry(random), material: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }), lift: 0, shadow: false },
    grass: { geometry: createGrassGeometry(), material: grassMaterial, lift: 0, shadow: false },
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
      const lift = site.scale * spec.lift, tilt = kind === 'grass' ? (random() - 0.5) * 0.25 : kind === 'rock' ? random() * 0.4 : 0;
      euler.set(tilt, site.yaw, kind === 'grass' ? (random() - 0.5) * 0.25 : 0); quaternion.setFromEuler(euler);
      const stretch = kind === 'rock' ? new THREE.Vector3(site.scale, site.scale * (0.6 + random() * 0.5), site.scale * (0.8 + random() * 0.5)) : new THREE.Vector3(site.scale, site.scale * (kind === 'grass' ? 0.8 + random() * 0.5 : 1), site.scale);
      matrix.compose(new THREE.Vector3(site.x, site.y - lift + (kind === 'rock' ? -0.05 * site.scale : 0), site.z), quaternion, stretch);
      mesh.setMatrixAt(index, matrix);
      if (kind === 'grass') mesh.setColorAt(index, colour.setHSL(0.125 + random() * 0.04, 0.38 + random() * 0.2, 0.46 + random() * 0.16));
      if (kind === 'baobab') colliders.push({ x: site.x, z: site.z, r: site.scale * treeSpecs.baobab.trunk, height: site.scale * treeSpecs.baobab.height });
      if (kind === 'acacia') colliders.push({ x: site.x, z: site.z, r: Math.max(0.2, site.scale * treeSpecs.acacia.trunk), height: site.scale * treeSpecs.acacia.height * 0.6 });
    });
    mesh.castShadow = spec.shadow; mesh.receiveShadow = true; mesh.name = `savanna-${kind}`;
    mesh.computeBoundingSphere();
    mesh.frustumCulled = true;
    group.add(mesh);
    if (kind === 'grass') grassMeshes.push({ mesh, full: members.length });
  }
  return { group, colliders, setGrassDensity: fraction => { for (const entry of grassMeshes) entry.mesh.count = Math.floor(entry.full * fraction); } };
}
