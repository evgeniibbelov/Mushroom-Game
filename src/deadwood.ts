import * as THREE from 'three';
import type { MushroomKind, Position } from './mushrooms';

/** A stump or a fallen log standing in the forest: honey fungus tufts grow on them. */
export interface WoodSite {
  kind: 'stump' | 'log';
  x: number; y: number; z: number;
  /** Stump: top radius is 0.85 of this, the foot flares to it. Log: radius of the trunk. */
  radius: number;
  /** Stump height, or log length. */
  size: number;
  yaw: number;
  /** Log only: rise of the far end over the near end (radians, about the log's own side axis). */
  pitch: number;
}

export interface WoodSpawn { kind: MushroomKind; position: Position; scale: number; yaw: number; normal: Position }

const barkColour = new THREE.Color('#5b4733'), mossColour = new THREE.Color('#586a3a'), cutColour = new THREE.Color('#b99d6e'), rotColour = new THREE.Color('#7b5f3d');

function hash(a: number, b: number): number {
  const value = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

/** A cylinder along +y with a ragged outline, a jagged top and a flared foot; vertex colours give bark, moss and pale cut wood. */
function rough(radiusTop: number, radiusBottom: number, height: number, seed: number, jag: number): THREE.BufferGeometry {
  const geometry = new THREE.CylinderGeometry(radiusTop, radiusBottom, height, 20, 6, false);
  const position = geometry.getAttribute('position'), colours = new Float32Array(position.count * 3), normal = geometry.getAttribute('normal');
  const colour = new THREE.Color();
  for (let index = 0; index < position.count; index++) {
    const x = position.getX(index), z = position.getZ(index);
    let y = position.getY(index);
    const angle = Math.atan2(z, x), top = y > height * 0.49, side = Math.abs(normal.getY(index)) < 0.5;
    const grain = 1 + Math.sin(angle * 5 + seed) * 0.05 + Math.sin(angle * 11 + seed * 2.3 + y * 6) * 0.03;
    const flare = 1 + Math.max(0, 0.5 - (y + height / 2) / height) * 0.5 * (side ? 1 : 0);
    position.setX(index, x * grain * flare); position.setZ(index, z * grain * flare);
    // Broken top: one side stands higher than the other, with splinters.
    if (top) { y += (Math.cos(angle - seed) * 0.5 + 0.5) * jag + hash(Math.round(angle * 4), seed) * jag * 0.35; position.setY(index, y); }
    if (!side) colour.copy(top ? cutColour : rotColour).multiplyScalar(0.85 + hash(index, seed) * 0.25);
    else {
      const low = THREE.MathUtils.clamp(1 - (y + height / 2) / (height * 0.7), 0, 1);
      colour.copy(barkColour).multiplyScalar(0.7 + hash(Math.round(angle * 9), Math.round(y * 14) + seed) * 0.5).lerp(mossColour, low * 0.55 * hash(Math.round(angle * 3), seed));
    }
    colours.set([colour.r, colour.g, colour.b], index * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  geometry.computeVertexNormals();
  return geometry;
}

const woodMaterial = (): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96 });
const stumpSeed = (site: WoodSite): number => site.x * 7.3 + site.z;
/** Height of a stump's broken top above its foot, at `angle` around the stump (the high side is where the trunk snapped last). */
function stumpTop(site: WoodSite, angle: number): number {
  const jag = site.size * 0.18;
  return site.size + (Math.cos(angle - stumpSeed(site)) * 0.5 + 0.5) * jag + 0.012;
}

/** The group's origin is the foot of the stump on the ground. */
export function createStump(site: WoodSite): THREE.Group {
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(rough(site.radius * 0.85, site.radius, site.size, stumpSeed(site), site.size * 0.18), woodMaterial());
  mesh.position.y = site.size / 2; mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  // Roots creeping out along the ground: low, bark-coloured, half buried.
  for (let root = 0; root < 5; root++) {
    const angle = root * 1.26 + hash(root, site.x) * 0.6, length = site.radius * (0.8 + hash(root, site.z) * 0.6);
    const geometry = new THREE.CylinderGeometry(site.radius * 0.07, site.radius * 0.2, length, 6); geometry.rotateZ(Math.PI / 2 - 0.15); geometry.translate(site.radius * 0.8 + length / 2 - 0.05, site.radius * 0.03, 0); geometry.rotateY(angle);
    const colours = new Float32Array(geometry.getAttribute('position').count * 3); for (let index = 0; index < colours.length; index += 3) colours.set([barkColour.r * 0.85, barkColour.g * 0.85, barkColour.b * 0.85], index);
    geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    const part = new THREE.Mesh(geometry, woodMaterial()); part.castShadow = part.receiveShadow = true; group.add(part);
  }
  group.position.set(site.x, site.y, site.z);
  group.rotation.y = site.yaw;
  group.updateMatrixWorld(true);
  return group;
}

/** The group's origin is the log's middle on the ground, the log lies along local +x; its far end is broken. */
export function createLog(site: WoodSite): THREE.Group {
  const group = new THREE.Group();
  const geometry = rough(site.radius * 0.9, site.radius, site.size, site.x * 3.1 + site.z, site.radius * 0.5);
  geometry.rotateZ(-Math.PI / 2);
  const mesh = new THREE.Mesh(geometry, woodMaterial()); mesh.position.y = site.radius * 0.8; mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  // A couple of broken-off branch stubs.
  for (let stub = 0; stub < 3; stub++) {
    const along = (hash(stub, site.x) - 0.5) * site.size * 0.7, angle = 0.5 + hash(stub, site.z) * 1.1, branch = new THREE.CylinderGeometry(site.radius * 0.1, site.radius * 0.2, site.radius * 1.1, 6);
    branch.translate(0, site.radius * 0.55, 0); branch.rotateX(stub % 2 ? angle : -angle); branch.translate(along, site.radius * 1.0, 0);
    const colours = new Float32Array(branch.getAttribute('position').count * 3); for (let index = 0; index < colours.length; index += 3) colours.set([barkColour.r * 0.9, barkColour.g * 0.9, barkColour.b * 0.9], index);
    branch.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    const part = new THREE.Mesh(branch, woodMaterial()); part.castShadow = true; group.add(part);
  }
  group.position.set(site.x, site.y, site.z);
  group.rotation.set(0, site.yaw, site.pitch, 'YZX');
  group.updateMatrixWorld(true);
  return group;
}

function toWorld(matrix: THREE.Matrix4, point: THREE.Vector3, direction: THREE.Vector3): { position: Position; normal: Position } {
  const world = point.clone().applyMatrix4(matrix), normal = direction.clone().transformDirection(matrix).normalize();
  return { position: { x: world.x, y: world.y, z: world.z }, normal: { x: normal.x, y: normal.y, z: normal.z } };
}

/** Sizes of a tuft: mostly small and medium, a few big ones. */
function tuftSize(random: () => number): number { return 0.5 + Math.pow(random(), 1.3) * 0.85; }

/**
 * Honey fungus on a stump or a log: dense tufts with caps from small to big. On a stump they crowd the cut top and climb the sides;
 * on a log they run in rows along the upper flanks, stems curving up toward the light.
 */
export function honeyOnWood(site: WoodSite, random: () => number): WoodSpawn[] {
  const result: WoodSpawn[] = [];
  const matrix = new THREE.Matrix4().compose(new THREE.Vector3(site.x, site.y, site.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, site.yaw, site.kind === 'log' ? site.pitch : 0, 'YZX')), new THREE.Vector3(1, 1, 1));
  const add = (point: THREE.Vector3, direction: THREE.Vector3): void => {
    const placed = toWorld(matrix, point, direction.normalize());
    result.push({ kind: 'honey-fungus', position: placed.position, normal: placed.normal, scale: tuftSize(random), yaw: random() * Math.PI * 2 });
  };
  if (site.kind === 'stump') {
    const count = 7 + Math.floor(random() * 6);
    for (let index = 0; index < count; index++) {
      const angle = random() * Math.PI * 2;
      if (random() < 0.3) {
        const reach = site.radius * 0.8 * Math.sqrt(random());
        add(new THREE.Vector3(Math.cos(angle) * reach, stumpTop(site, Math.atan2(Math.sin(angle), Math.cos(angle))) - 0.012, Math.sin(angle) * reach), new THREE.Vector3(Math.cos(angle) * 0.25, 1, Math.sin(angle) * 0.25));
      } else {
        const fraction = 0.02 + Math.pow(random(), 1.6) * 0.9, radius = site.radius * (1 - 0.15 * fraction) - 0.015;
        add(new THREE.Vector3(Math.cos(angle) * radius, site.size * fraction, Math.sin(angle) * radius), new THREE.Vector3(Math.cos(angle), 0.7 + random() * 0.4, Math.sin(angle)));
      }
    }
  } else {
    // Rows along the log, one on each upper flank and one on top.
    const rows = [-1.0, -0.45, 0.2, 0.9], perRow = 1 + Math.floor(random() * 2);
    for (const row of rows) {
      if (random() < 0.25) continue;
      let along = -site.size / 2 + site.size * (0.1 + random() * 0.25);
      for (let index = 0; index < perRow + Math.floor(random() * 2) && along < site.size * 0.45; index++) {
        const around = row + (random() - 0.5) * 0.35, radius = site.radius * 0.9 - 0.01 + (along / site.size) * 0.1 * site.radius;
        add(new THREE.Vector3(along, site.radius * 0.8 + Math.cos(around) * radius, Math.sin(around) * radius), new THREE.Vector3(0.1 * (random() - 0.5), Math.cos(around) + 0.5, Math.sin(around)));
        along += 0.08 + random() * 0.32;
      }
    }
  }
  return result;
}

/** A tuft of honey fungus on a standing tree: low on the trunk, caps rising out of the bark in a tier. */
export function honeyOnTrunk(trunk: { x: number; z: number; ground: number; radius: number }, random: () => number): WoodSpawn[] {
  const result: WoodSpawn[] = [], count = 3 + Math.floor(random() * 4), face = random() * Math.PI * 2, spread = 0.5 + random() * 0.5;
  for (let index = 0; index < count; index++) {
    const angle = face + (random() - 0.5) * spread * 2, height = 0.08 + random() * 0.7 + (index % 3) * 0.12;
    const reach = trunk.radius * (1 - 0.02 * height) - 0.015;
    result.push({
      kind: 'honey-fungus', position: { x: trunk.x + Math.cos(angle) * reach, y: trunk.ground + height, z: trunk.z + Math.sin(angle) * reach },
      normal: new THREE.Vector3(Math.cos(angle), 0.8 + random() * 0.4, Math.sin(angle)).normalize(), scale: tuftSize(random), yaw: random() * Math.PI * 2,
    });
  }
  return result;
}

/** Chaga on a birch: a black lump on the trunk, from a hand's breadth above the ground up to a few metres, in a range of sizes and two forms. */
export function chagaOnTrunk(trunk: { x: number; z: number; ground: number; radius: number }, index: number, random: () => number): WoodSpawn & { young: boolean } {
  const angle = random() * Math.PI * 2, height = 0.35 + Math.pow(random(), 1.4) * 3.2, reach = trunk.radius * (1 - 0.035 * height) - 0.03;
  const scale = 0.6 + ((index * 7) % 10) / 10 * 1.2 + random() * 0.2;
  return {
    kind: 'chaga', young: index % 2 === 1, scale, yaw: random() * Math.PI * 2,
    position: { x: trunk.x + Math.cos(angle) * reach, y: trunk.ground + height, z: trunk.z + Math.sin(angle) * reach },
    normal: new THREE.Vector3(Math.cos(angle), 0.12 + random() * 0.2, Math.sin(angle)).normalize(),
  };
}

/** Spin about its own axis that puts a bracket's pore side (local +z) toward the ground when it sticks out along `normal`. */
export function bracketYaw(normal: Position): number {
  const n = new THREE.Vector3(normal.x, normal.y, normal.z).normalize(), tilt = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
  const x = new THREE.Vector3(1, 0, 0).applyQuaternion(tilt), z = new THREE.Vector3(0, 0, 1).applyQuaternion(tilt);
  const down = new THREE.Vector3(0, -1, 0); down.addScaledVector(n, -down.dot(n));
  if (down.lengthSq() < 1e-4) return 0;
  down.normalize();
  return Math.atan2(down.dot(x), down.dot(z));
}

export interface TreeTrunk { x: number; z: number; ground: number; radius: number; species: string }

/** Where each bracket fungus lives: which trees, how many, and how high up the trunk. Heights are metres above the ground. */
const bracketRules: { kind: MushroomKind; trees: string[]; count: number; low: number; high: number; cluster: number }[] = [
  { kind: 'tinder-fungus', trees: ['birch', 'birch', 'birch', 'birch', 'beech', 'oak'], count: 16, low: 0.8, high: 2.0, cluster: 1 },
  { kind: 'birch-polypore', trees: ['birch'], count: 8, low: 0.7, high: 2.0, cluster: 3 },
  { kind: 'red-belted-conk', trees: ['spruce', 'pine'], count: 8, low: 0.25, high: 1.9, cluster: 2 },
  { kind: 'oak-bracket', trees: ['oak'], count: 5, low: 0.6, high: 2.0, cluster: 1 },
];

/** Inedible bracket fungi on living and dying trunks, each on the trees it favours: a few apiece, singly or in short vertical rows. */
export function bracketsOnTrees(trees: TreeTrunk[], random: () => number): (WoodSpawn & { young: boolean })[] {
  const result: (WoodSpawn & { young: boolean })[] = [];
  for (const rule of bracketRules) {
    const hosts = trees.filter(tree => rule.trees.includes(tree.species)), used = new Set<TreeTrunk>();
    for (let placed = 0, tries = 0; placed < rule.count && hosts.length && tries < 200; tries++) {
      const tree = hosts[Math.floor(random() * hosts.length)];
      if (used.has(tree) && used.size < hosts.length) continue;
      used.add(tree);
      const angle = random() * Math.PI * 2, rowSize = 1 + Math.floor(random() * rule.cluster);
      let height = rule.low + Math.pow(random(), 1.3) * (rule.high - rule.low);
      for (let member = 0; member < rowSize; member++, placed++) {
        const around = angle + (random() - 0.5) * 0.35, reach = tree.radius * (1 - 0.03 * height) - 0.03;
        const normal = new THREE.Vector3(Math.cos(around), 0.04 + random() * 0.08, Math.sin(around)).normalize();
        result.push({
          kind: rule.kind, young: random() < 0.5, scale: 0.55 + random() * 1.1, yaw: bracketYaw(normal) + (random() - 0.5) * 0.25,
          position: { x: tree.x + Math.cos(around) * reach, y: tree.ground + height, z: tree.z + Math.sin(around) * reach }, normal,
        });
        height += 0.25 + random() * 0.45;
      }
    }
  }
  return result;
}
