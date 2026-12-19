import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { desert, desertAmount, duneHeight } from './desert';

/**
 * The desert's plants and litter, drawn as instanced meshes: camel thorn (Alhagi), saxaul trees, ephedra, tumbleweed, dry grass tufts,
 * dead wood, bleached bones and sandstone rocks. Plants thicken in the hollows between the dunes and thin out on the crests.
 */
export interface DesertSite { x: number; z: number; y: number; scale: number; yaw: number; kind: 'thorn' | 'saxaul' | 'ephedra' | 'tumbleweed' | 'grass' | 'deadwood' | 'bones' | 'rock' | 'outcrop' }
export const desertFloraCounts = { thorn: 650, saxaul: 85, ephedra: 260, tumbleweed: 36, grass: 800, deadwood: 36, bones: 6, rock: 130, outcrop: 22 } as const;

function generator(seed: number): () => number {
  let state = (seed * 2654435761) >>> 0 || 1;
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
}

const tint = (geometry: THREE.BufferGeometry, color: THREE.ColorRepresentation, jitter = 0, random: () => number = Math.random): THREE.BufferGeometry => {
  const base = new THREE.Color(color), count = geometry.getAttribute('position').count, colours = new Float32Array(count * 3), mix = new THREE.Color();
  for (let index = 0; index < count; index++) { mix.copy(base).offsetHSL(0, 0, (random() - 0.5) * jitter); colours[index * 3] = mix.r; colours[index * 3 + 1] = mix.g; colours[index * 3 + 2] = mix.b; }
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3)); return geometry;
};
/** A thin spike or twig from the origin in the given direction. */
function twig(length: number, radius: number, direction: THREE.Vector3, origin: THREE.Vector3, color: string, random: () => number, tip = 0.15): THREE.BufferGeometry {
  const geometry = new THREE.CylinderGeometry(radius * tip, radius, length, 4, 1).translate(0, length / 2, 0);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize())); geometry.translate(origin.x, origin.y, origin.z);
  return tint(geometry.toNonIndexed(), color, 0.12, random);
}

function camelThorn(random: () => number): THREE.BufferGeometry {
  // A dense, spiny dome of green-grey stems, each fanning into side spines, with a few pink flowers.
  const parts: THREE.BufferGeometry[] = [];
  for (let index = 0; index < 34; index++) {
    const angle = random() * Math.PI * 2, tilt = 0.25 + random() * 1.0, direction = new THREE.Vector3(Math.sin(tilt) * Math.cos(angle), Math.cos(tilt), Math.sin(tilt) * Math.sin(angle));
    const length = 0.35 + random() * 0.35, origin = new THREE.Vector3((random() - 0.5) * 0.08, 0, (random() - 0.5) * 0.08);
    parts.push(twig(length, 0.009, direction, origin, random() > 0.3 ? '#8a8d4f' : '#a39a57', random));
    for (let spine = 0; spine < 5; spine++) {
      const at = origin.clone().addScaledVector(direction, length * (0.2 + spine * 0.15)), side = new THREE.Vector3(random() - 0.5, random() * 0.5, random() - 0.5).add(direction.clone().multiplyScalar(0.6));
      parts.push(twig(0.07 + random() * 0.05, 0.004, side, at, '#7d7a42', random, 0.05));
    }
    if (random() > 0.78) { const flower = new THREE.IcosahedronGeometry(0.014, 0).translate(origin.x + direction.x * length * 0.8, direction.y * length * 0.8, origin.z + direction.z * length * 0.8); parts.push(tint(flower.toNonIndexed(), '#c4607c', 0.1, random)); }
  }
  return mergeGeometries(parts)!;
}

function saxaul(random: () => number): THREE.BufferGeometry {
  // A squat twisted trunk splitting into crooked grey limbs hung with drooping, jointed, grey-green twigs.
  const parts: THREE.BufferGeometry[] = [], limbs = 4 + Math.floor(random() * 3);
  parts.push(tint(new THREE.CylinderGeometry(0.1, 0.17, 0.8, 7, 2).translate(0, 0.4, 0).rotateZ(0.05).toNonIndexed(), '#6b5d4b', 0.1, random));
  for (let limb = 0; limb < limbs; limb++) {
    const angle = limb / limbs * Math.PI * 2 + random() * 0.5, lean = 0.55 + random() * 0.5, length = 0.9 + random() * 0.9;
    const direction = new THREE.Vector3(Math.sin(lean) * Math.cos(angle), Math.cos(lean), Math.sin(lean) * Math.sin(angle)), origin = new THREE.Vector3(0, 0.65 + random() * 0.2, 0);
    parts.push(twig(length, 0.055, direction, origin, '#756651', random, 0.4));
    const end = origin.clone().addScaledVector(direction, length);
    for (let hang = 0; hang < 26; hang++) {
      const at = origin.clone().addScaledVector(direction, length * (0.35 + random() * 0.65)), drop = new THREE.Vector3((random() - 0.5) * 0.9, -0.6 - random() * 0.8, (random() - 0.5) * 0.9);
      parts.push(twig(0.3 + random() * 0.35, 0.01, drop, at, random() > 0.5 ? '#8f9a74' : '#7c8a62', random, 0.5));
    }
    parts.push(twig(0.5, 0.025, new THREE.Vector3(random() - 0.5, 0.7, random() - 0.5), end, '#7a6a55', random, 0.3));
  }
  return mergeGeometries(parts)!;
}

function ephedra(random: () => number): THREE.BufferGeometry {
  // Jointed, almost leafless green stems standing in a bunch.
  const parts: THREE.BufferGeometry[] = [];
  for (let index = 0; index < 22; index++) {
    const angle = random() * Math.PI * 2, tilt = random() * 0.55, direction = new THREE.Vector3(Math.sin(tilt) * Math.cos(angle), Math.cos(tilt), Math.sin(tilt) * Math.sin(angle)), length = 0.3 + random() * 0.4;
    parts.push(twig(length, 0.0055, direction, new THREE.Vector3((random() - 0.5) * 0.06, 0, (random() - 0.5) * 0.06), random() > 0.2 ? '#7c9a52' : '#9aa762', random, 0.7));
    for (let node = 1; node < 4; node++) parts.push(tint(new THREE.SphereGeometry(0.0085, 5, 3).translate(direction.x * length * node / 4, direction.y * length * node / 4, direction.z * length * node / 4).toNonIndexed(), '#66834a', 0.1, random));
  }
  return mergeGeometries(parts)!;
}

function tumbleweed(random: () => number): THREE.BufferGeometry {
  // A round, loose ball of pale dry stems.
  const parts: THREE.BufferGeometry[] = [];
  for (let index = 0; index < 22; index++) {
    const ring = new THREE.TorusGeometry(0.28 + random() * 0.07, 0.005, 3, 14); ring.rotateX(random() * 3.14); ring.rotateY(random() * 3.14); ring.rotateZ(random() * 3.14);
    parts.push(tint(ring.toNonIndexed(), random() > 0.4 ? '#bba983' : '#a3926d', 0.1, random));
  }
  return mergeGeometries(parts)!.translate(0, 0.3, 0);
}

function dryGrass(random: () => number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let index = 0; index < 18; index++) {
    const angle = random() * Math.PI * 2, tilt = 0.1 + random() * 0.55, direction = new THREE.Vector3(Math.sin(tilt) * Math.cos(angle), Math.cos(tilt), Math.sin(tilt) * Math.sin(angle));
    parts.push(twig(0.25 + random() * 0.3, 0.006, direction, new THREE.Vector3((random() - 0.5) * 0.05, 0, (random() - 0.5) * 0.05), random() > 0.35 ? '#b9a566' : '#9b8d57', random, 0.1));
  }
  return mergeGeometries(parts)!;
}

function deadWood(random: () => number): THREE.BufferGeometry {
  // A bleached, twisted log with a couple of broken stubs.
  const parts: THREE.BufferGeometry[] = [], log = new THREE.CylinderGeometry(0.06, 0.09, 1.4, 7, 4);
  const position = log.getAttribute('position');
  for (let index = 0; index < position.count; index++) position.setX(index, position.getX(index) + Math.sin(position.getY(index) * 3.2) * 0.04);
  log.rotateZ(Math.PI / 2).translate(0, 0.07, 0); parts.push(tint(log.toNonIndexed(), '#b8ab94', 0.14, random));
  for (let stub = 0; stub < 3; stub++) parts.push(twig(0.25 + random() * 0.25, 0.03, new THREE.Vector3(random() - 0.5, 0.7, random() - 0.5), new THREE.Vector3((random() - 0.5) * 1.0, 0.1, 0), '#a89b84', random, 0.3));
  return mergeGeometries(parts)!;
}

function bones(random: () => number): THREE.BufferGeometry {
  // The skull of a large animal and a fan of ribs half-buried in the sand.
  const parts: THREE.BufferGeometry[] = [];
  parts.push(tint(new THREE.SphereGeometry(0.12, 8, 6).scale(1.1, 0.8, 1.9).translate(0, 0.07, 0).toNonIndexed(), '#e6dfcb', 0.08, random));
  parts.push(tint(new THREE.SphereGeometry(0.07, 7, 5).scale(1, 0.8, 1.3).translate(0, 0.05, 0.28).toNonIndexed(), '#ddd5be', 0.08, random));
  for (let rib = 0; rib < 7; rib++) {
    const arc = new THREE.TorusGeometry(0.28, 0.018, 4, 10, Math.PI * 0.8); arc.rotateY(Math.PI / 2).translate(0.5, 0, -0.35 + rib * 0.11).rotateZ((random() - 0.5) * 0.1);
    parts.push(tint(arc.toNonIndexed(), '#e1dac6', 0.1, random));
  }
  return mergeGeometries(parts)!;
}

function rock(random: () => number, size: number, outcrop: boolean): THREE.BufferGeometry {
  // Vertices that share a position must move together, so the displacement is a function of the position alone.
  const geometry = new THREE.DodecahedronGeometry(size, outcrop ? 2 : 1), position = geometry.getAttribute('position'), phase = random() * 100;
  for (let index = 0; index < position.count; index++) {
    const x = position.getX(index), y = position.getY(index), z = position.getZ(index);
    const bump = 0.82 + 0.2 * Math.sin(x * 9 / size + phase) * Math.cos(z * 7 / size + phase * 0.7) + 0.12 * Math.sin(y * 13 / size + phase * 1.3);
    position.setXYZ(index, x * bump * (outcrop ? 1.5 : 1.2), y * bump * (outcrop ? 0.8 : 0.65), z * bump);
  }
  const result = geometry; result.computeVertexNormals();
  // Banded sandstone: pale and rust-brown strata.
  const colours = new Float32Array(position.count * 3), mix = new THREE.Color(), pale = new THREE.Color(outcrop ? '#d1a77a' : '#c7b9a0');
  for (let index = 0; index < position.count; index++) {
    const y = position.getY(index), band = Math.sin(y * 18 / size + 1.3) * 0.5 + 0.5;
    mix.set(outcrop ? '#b0805a' : '#a79883').lerp(pale, band * 0.6); colours[index * 3] = mix.r; colours[index * 3 + 1] = mix.g; colours[index * 3 + 2] = mix.b;
  }
  result.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return result.translate(0, size * (outcrop ? 0.25 : 0.2), 0);
}

/** Where each thing stands: the hollows of the dunes get the plants, the crests stay bare. */
export function planDesertSites(ground: (x: number, z: number) => number, random: () => number, blocked: (x: number, z: number) => boolean = () => false): DesertSite[] {
  const sites: DesertSite[] = [];
  const place = (kind: DesertSite['kind'], count: number, accept: (x: number, z: number, hollow: number, amount: number) => boolean, scale: [number, number]) => {
    let placed = 0;
    for (let attempt = 0; attempt < count * 40 && placed < count; attempt++) {
      const x = desert.x0 + 4 + random() * (desert.x1 - desert.x0 - 8), z = desert.z0 + 4 + random() * (desert.z1 - desert.z0 - 8), amount = desertAmount(x, z);
      if (amount < 0.45 || blocked(x, z)) continue;
      // `hollow` is 1 in the lowest sand between dunes and 0 on a crest.
      const hollow = 1 - Math.min(1, Math.max(0, (duneHeight(x, z) - 1.1) / 5));
      if (!accept(x, z, hollow, amount)) continue;
      sites.push({ kind, x, z, y: ground(x, z), scale: scale[0] + random() * (scale[1] - scale[0]), yaw: random() * Math.PI * 2 }); placed++;
    }
  };
  place('thorn', desertFloraCounts.thorn, (_x, _z, hollow) => random() < 0.25 + hollow * 0.9, [0.7, 1.5]);
  place('saxaul', desertFloraCounts.saxaul, (_x, _z, hollow) => random() < hollow * hollow, [0.8, 1.5]);
  place('ephedra', desertFloraCounts.ephedra, (_x, _z, hollow) => random() < 0.2 + hollow * 0.8, [0.8, 1.4]);
  place('tumbleweed', desertFloraCounts.tumbleweed, (_x, _z, hollow) => random() < hollow, [0.5, 1.1]);
  place('grass', desertFloraCounts.grass, (_x, _z, hollow) => random() < 0.15 + hollow, [0.7, 1.4]);
  place('deadwood', desertFloraCounts.deadwood, () => true, [0.6, 1.4]);
  place('bones', desertFloraCounts.bones, () => true, [0.9, 1.4]);
  place('rock', desertFloraCounts.rock, () => true, [0.6, 1.5]);
  place('outcrop', desertFloraCounts.outcrop, (_x, _z, hollow) => random() < 0.3 + 0.7 * (1 - hollow), [0.9, 1.9]);
  return sites;
}

/** Builds the desert's plants as instanced meshes and adds them to `parent`. */
export function buildDesertFlora(parent: THREE.Object3D, sites: DesertSite[], seed = 7): THREE.Group {
  const group = new THREE.Group(); group.name = 'desert-flora';
  const random = generator(seed);
  const shapes: Record<DesertSite['kind'], { geometry: THREE.BufferGeometry; roughness: number; cast: boolean }> = {
    thorn: { geometry: camelThorn(random), roughness: 0.9, cast: false }, saxaul: { geometry: saxaul(random), roughness: 0.95, cast: true },
    ephedra: { geometry: ephedra(random), roughness: 0.85, cast: false }, tumbleweed: { geometry: tumbleweed(random), roughness: 1, cast: false },
    grass: { geometry: dryGrass(random), roughness: 1, cast: false }, deadwood: { geometry: deadWood(random), roughness: 1, cast: true },
    bones: { geometry: bones(random), roughness: 0.8, cast: false }, rock: { geometry: rock(random, 0.28, false), roughness: 0.95, cast: true },
    outcrop: { geometry: rock(random, 0.9, true), roughness: 0.95, cast: true },
  };
  const matrix = new THREE.Matrix4(), rotation = new THREE.Quaternion(), position = new THREE.Vector3(), scale = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (const kind of Object.keys(shapes) as DesertSite['kind'][]) {
    const list = sites.filter(site => site.kind === kind);
    if (!list.length) continue;
    const mesh = new THREE.InstancedMesh(shapes[kind].geometry, new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: shapes[kind].roughness, flatShading: kind === 'rock' || kind === 'outcrop' }), list.length);
    mesh.name = `desert-${kind}`; mesh.castShadow = shapes[kind].cast; mesh.receiveShadow = true;
    list.forEach((site, index) => {
      rotation.setFromAxisAngle(up, site.yaw);
      const sink = kind === 'bones' ? -0.03 : kind === 'rock' || kind === 'outcrop' ? -0.05 * site.scale : 0;
      position.set(site.x, site.y + sink, site.z); scale.setScalar(site.scale); if (kind === 'outcrop') scale.y *= 0.8 + (index % 4) * 0.12;
      matrix.compose(position, rotation, scale); mesh.setMatrixAt(index, matrix);
    });
    mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere(); mesh.frustumCulled = true; group.add(mesh);
  }
  parent.add(group);
  return group;
}
