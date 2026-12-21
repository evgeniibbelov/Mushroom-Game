import * as THREE from 'three';
import { remainVariants } from './desert-remains';
import type { RemainVariant } from './desert-remains';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { desert, desertAmount, duneHeight } from './desert';

/**
 * The desert's plants and litter, drawn as instanced meshes: camel thorn (Alhagi), saxaul trees, ephedra, tumbleweed, dry grass tufts,
 * dead wood, bleached bones and sandstone rocks. Plants thicken in the hollows between the dunes and thin out on the crests.
 */
export interface DesertSite { x: number; z: number; y: number; scale: number; yaw: number; kind: 'thorn' | 'saxaul' | 'ephedra' | 'tumbleweed' | 'grass' | 'deadwood' | 'bones' | 'rock' | 'outcrop'; /** For `bones`: which animal's remains these are (see desert-remains.ts). */ variant?: RemainVariant }
export const desertFloraCounts = { thorn: 650, saxaul: 85, ephedra: 260, tumbleweed: 36, grass: 800, deadwood: 36, bones: 26, rock: 130, outcrop: 22 } as const;

export function generator(seed: number): () => number {
  let state = (seed * 2654435761) >>> 0 || 1;
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
}

export const tint = (geometry: THREE.BufferGeometry, color: THREE.ColorRepresentation, jitter = 0, random: () => number = Math.random): THREE.BufferGeometry => {
  const base = new THREE.Color(color), count = geometry.getAttribute('position').count, colours = new Float32Array(count * 3), mix = new THREE.Color();
  for (let index = 0; index < count; index++) { mix.copy(base).offsetHSL(0, 0, (random() - 0.5) * jitter); colours[index * 3] = mix.r; colours[index * 3 + 1] = mix.g; colours[index * 3 + 2] = mix.b; }
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3)); return geometry;
};
/** A thin spike or twig from the origin in the given direction. */
export function twig(length: number, radius: number, direction: THREE.Vector3, origin: THREE.Vector3, color: string, random: () => number, tip = 0.15, sides = 4): THREE.BufferGeometry {
  const geometry = new THREE.CylinderGeometry(radius * tip, radius, length, sides, 1, sides === 3).translate(0, length / 2, 0);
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

/** A crooked, tapering branch: a smooth curve through jittered points, tubed and thinned toward the tip. */
function crookedLimb(start: THREE.Vector3, direction: THREE.Vector3, length: number, radius: number, crook: number, color: string, random: () => number, tubular = 8, radial = 5): { geometry: THREE.BufferGeometry; curve: THREE.CatmullRomCurve3 } {
  const points = [start.clone()], heading = direction.clone().normalize(), steps = 4;
  for (let step = 0; step < steps; step++) {
    heading.add(new THREE.Vector3((random() - 0.5) * crook, (random() - 0.35) * crook * 0.5, (random() - 0.5) * crook)).normalize();
    points.push(points[step].clone().addScaledVector(heading, length / steps));
  }
  const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.5), tube = new THREE.TubeGeometry(curve, tubular, 1, radial, false), position = tube.getAttribute('position');
  for (let ring = 0; ring <= tubular; ring++) {
    const t = ring / tubular, centre = curve.getPointAt(t), thickness = radius * (1 - 0.82 * t) * (1 + 0.12 * Math.sin(t * 17 + radius * 90));
    for (let index = 0; index <= radial; index++) {
      const vertex = ring * (radial + 1) + index;
      position.setXYZ(vertex, centre.x + (position.getX(vertex) - centre.x) * thickness, centre.y + (position.getY(vertex) - centre.y) * thickness, centre.z + (position.getZ(vertex) - centre.z) * thickness);
    }
  }
  return { geometry: tint(tube.toNonIndexed(), color, 0.14, random), curve };
}
/** A fine jointed shoot that leaves a branch and bows over under its own weight. */
function droopingShoot(at: THREE.Vector3, outward: THREE.Vector3, length: number, random: () => number, parts: THREE.BufferGeometry[]): void {
  const heading = outward.clone().normalize(), position = at.clone(), color = random() > 0.5 ? '#9fa982' : '#8c9a70', segments = 2;
  for (let segment = 0; segment < segments; segment++) {
    heading.y -= 0.5 + segment * 0.6; heading.normalize();
    parts.push(twig(length / segments, 0.011 * (1 - segment * 0.25), heading, position, color, random, 0.8, 3));
    position.addScaledVector(heading, length / segments);
  }
}

function saxaul(random: () => number): THREE.BufferGeometry {
  // Black saxaul: a short, thick, leaning trunk of pale fissured bark that forks low into crooked, zigzagging limbs, with a broad ragged crown
  // of fine, pale grey-green jointed shoots that hang in dense curtains from the outer branches.
  const parts: THREE.BufferGeometry[] = [], bark = ['#7d7060', '#8a7d6a', '#756a5a'], lean = new THREE.Vector3((random() - 0.5) * 0.5, 1, (random() - 0.5) * 0.5);
  const trunk = crookedLimb(new THREE.Vector3(0, -0.05, 0), lean, 0.75 + random() * 0.3, 0.17, 0.55, bark[0], random); parts.push(trunk.geometry);
  const forks = 3 + Math.floor(random() * 3), spread = random() * Math.PI * 2;
  const grow = (from: THREE.CatmullRomCurve3, t: number, angle: number, lift: number, length: number, radius: number, depth: number) => {
    const tangent = from.getTangentAt(t), start = from.getPointAt(t).addScaledVector(tangent, -radius * 0.9), direction = new THREE.Vector3(Math.cos(angle) * lift + tangent.x * 0.5, 0.55 + tangent.y * 0.5 + random() * 0.4, Math.sin(angle) * lift + tangent.z * 0.5);
    const limb = crookedLimb(start, direction, length, radius * 1.15, 0.75, bark[Math.floor(random() * 3)], random); parts.push(limb.geometry);
    if (depth > 0) {
      const children = 2 + Math.floor(random() * 2);
      for (let child = 0; child < children; child++) grow(limb.curve, 0.35 + child * 0.25 + random() * 0.15, angle + (random() - 0.5) * 2.2, 0.85 + random() * 0.5, length * (0.6 + random() * 0.2), radius * 0.5, depth - 1);
    }
    // Hanging shoots grow along the outer half of the finest branches, thicker toward the tip.
    if (depth === 0) for (let shoot = 0; shoot < 46; shoot++) {
      const along = 0.25 + Math.sqrt(random()) * 0.75, base = limb.curve.getPointAt(along), side = new THREE.Vector3(random() - 0.5, random() * 0.5, random() - 0.5);
      droopingShoot(base, side, 0.3 + random() * 0.32, random, parts);
    }
  };
  for (let fork = 0; fork < forks; fork++) grow(trunk.curve, 0.6 + random() * 0.4, spread + fork / forks * Math.PI * 2 + (random() - 0.5) * 0.6, 1.1 + random() * 0.8, 0.9 + random() * 0.5, 0.1, 1);
  return mergeGeometries(parts)!;
}

function ephedra(random: () => number): THREE.BufferGeometry {
  // Ephedra: a woody foot sending up slender, springy, grooved green stems. Each is jointed, and at the joints it throws out opposite pairs of
  // finer stems, which branch again; the leaves are only tiny brown scales, in pairs, at the joints. Every part grows from the one before it.
  const parts: THREE.BufferGeometry[] = [], up = new THREE.Vector3(0, 1, 0);
  const grow = (start: THREE.Vector3, direction: THREE.Vector3, length: number, radius: number, depth: number) => {
    const green = depth === 2 ? '#7a9552' : depth === 1 ? '#869f58' : '#9bae66', limb = crookedLimb(start, direction, length, radius, 0.28, green, random, 4, 3);
    parts.push(limb.geometry);
    const nodes = Math.floor(length / 0.07);
    for (let node = 1; node <= nodes; node++) {
      const t = 0.12 + 0.82 * node / (nodes + 1), at = limb.curve.getPointAt(t), tangent = limb.curve.getTangentAt(t), side = new THREE.Vector3().crossVectors(tangent, new THREE.Vector3(random() - 0.5, 0.2, random() - 0.5)).normalize();
      if (depth > 0) for (const sign of [-1, 1]) parts.push(twig(0.016, 0.0035, side.clone().multiplyScalar(sign).addScaledVector(tangent, 0.9), at, '#8b7852', random, 0.05, 3));
      if (depth > 0 && (node === 2 || node === 4)) for (const sign of [-1, 1]) grow(at, side.clone().multiplyScalar(sign * 0.65).addScaledVector(tangent, 0.9).addScaledVector(up, 0.25), length * (0.5 - node * 0.03), radius * 0.6, depth - 1);
    }
  };
  const stems = 5 + Math.floor(random() * 2);
  for (let stem = 0; stem < stems; stem++) {
    const angle = stem / stems * Math.PI * 2 + random() * 0.8, tilt = 0.12 + random() * 0.5;
    grow(new THREE.Vector3((random() - 0.5) * 0.05, -0.02, (random() - 0.5) * 0.05), new THREE.Vector3(Math.sin(tilt) * Math.cos(angle), Math.cos(tilt), Math.sin(tilt) * Math.sin(angle)), 0.5 + random() * 0.25, 0.0085, 2);
  }
  return mergeGeometries(parts)!;
}

/** A round, loose ball of pale dry stems, centred on its own middle (radius about 0.35) so that it can roll. */
export function tumbleweed(random: () => number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let index = 0; index < 22; index++) {
    const ring = new THREE.TorusGeometry(0.28 + random() * 0.07, 0.005, 3, 14); ring.rotateX(random() * 3.14); ring.rotateY(random() * 3.14); ring.rotateZ(random() * 3.14);
    parts.push(tint(ring.toNonIndexed(), random() > 0.4 ? '#bba983' : '#a3926d', 0.1, random));
  }
  return mergeGeometries(parts)!;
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
  place('bones', desertFloraCounts.bones, () => true, [0.85, 1.25]);
  sites.filter(site => site.kind === 'bones').forEach((site, index) => { site.variant = remainVariants[index % remainVariants.length]; });
  place('rock', desertFloraCounts.rock, () => true, [0.6, 1.5]);
  place('outcrop', desertFloraCounts.outcrop, (_x, _z, hollow) => random() < 0.3 + 0.7 * (1 - hollow), [0.9, 1.9]);
  return sites;
}

/** Builds the desert's plants as instanced meshes and adds them to `parent`. */
export function buildDesertFlora(parent: THREE.Object3D, sites: DesertSite[], seed = 7): THREE.Group {
  const group = new THREE.Group(); group.name = 'desert-flora';
  const random = generator(seed);
  const shapes: Record<Exclude<DesertSite['kind'], 'bones'>, { geometry: THREE.BufferGeometry; roughness: number; cast: boolean }> = {
    thorn: { geometry: camelThorn(random), roughness: 0.9, cast: false }, saxaul: { geometry: saxaul(random), roughness: 0.95, cast: true },
    ephedra: { geometry: ephedra(random), roughness: 0.85, cast: false }, tumbleweed: { geometry: tumbleweed(random), roughness: 1, cast: false },
    grass: { geometry: dryGrass(random), roughness: 1, cast: false }, deadwood: { geometry: deadWood(random), roughness: 1, cast: true },
    rock: { geometry: rock(random, 0.28, false), roughness: 0.95, cast: true },
    outcrop: { geometry: rock(random, 0.9, true), roughness: 0.95, cast: true },
  };
  const matrix = new THREE.Matrix4(), rotation = new THREE.Quaternion(), position = new THREE.Vector3(), scale = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (const kind of Object.keys(shapes) as Exclude<DesertSite['kind'], 'bones'>[]) {
    const list = sites.filter(site => site.kind === kind);
    // Tumbleweeds roll about in the wind, so `Tumbleweeds` (tumbleweed.ts) draws them, and the remains of animals are scanned meshes drawn by desert-remains.ts.
    if (!list.length || kind === 'tumbleweed') continue;
    const mesh = new THREE.InstancedMesh(shapes[kind].geometry, new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: shapes[kind].roughness, flatShading: kind === 'rock' || kind === 'outcrop' }), list.length);
    mesh.name = `desert-${kind}`; mesh.castShadow = shapes[kind].cast; mesh.receiveShadow = true;
    list.forEach((site, index) => {
      rotation.setFromAxisAngle(up, site.yaw);
      const sink = kind === 'rock' || kind === 'outcrop' ? -0.05 * site.scale : 0;
      position.set(site.x, site.y + sink, site.z); scale.setScalar(site.scale); if (kind === 'outcrop') scale.y *= 0.8 + (index % 4) * 0.12;
      matrix.compose(position, rotation, scale); mesh.setMatrixAt(index, matrix);
    });
    mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere(); mesh.frustumCulled = true; group.add(mesh);
  }
  parent.add(group);
  return group;
}
