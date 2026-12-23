import * as THREE from 'three';
import type { MushroomKind, Position } from './mushrooms';
import { bracketBulk, bracketWidth, chagaWidth } from './models';
import { logShape, stumpShape } from './deadwood-models';
import type { WoodSite } from './deadwood-models';

export { createLog, createStump } from './deadwood-models';
export type { WoodSite } from './deadwood-models';

export interface WoodSpawn { kind: MushroomKind; position: Position; scale: number; yaw: number; normal: Position; young?: boolean }

const TAU = Math.PI * 2;
// Seed of the old cylinder stumps, still used by bracketsOnWood's roughRadius.
const stumpSeed = (site: WoodSite): number => site.x * 7.3 + site.z;

function toWorld(matrix: THREE.Matrix4, point: THREE.Vector3, direction: THREE.Vector3): { position: Position; normal: Position } {
  const world = point.clone().applyMatrix4(matrix), normal = direction.clone().transformDirection(matrix).normalize();
  return { position: { x: world.x, y: world.y, z: world.z }, normal: { x: normal.x, y: normal.y, z: normal.z } };
}

type TuftMember = (point: THREE.Vector3, direction: THREE.Vector3, scale: number, young: boolean) => void;

/**
 * One tuft of honey fungus: from a single base on the bark rise three to seven fruit bodies (now and then a lone one) of
 * different ages. Young closed buttons stand nearly upright in the middle; grown caps lean out round them. `outward` is the
 * bark's normal at the base; the tuft rises from the side of the wood, never back into it or hanging down.
 */
function honeyTuft(base: THREE.Vector3, outward: THREE.Vector3, random: () => number, add: TuftMember): void {
  const count = random() < 0.1 ? 1 : 3 + Math.floor(Math.pow(random(), 1.4) * 5);
  const flat = outward.clone().setY(0);
  if (flat.lengthSq() < 1e-4) flat.set(1, 0, 0);
  flat.normalize();
  const axis = flat.clone().multiplyScalar(0.45).add(new THREE.Vector3(0, 1, 0)).normalize();
  const across = new THREE.Vector3().crossVectors(axis, flat).normalize(), out = new THREE.Vector3().crossVectors(across, axis).normalize();
  const vigour = 0.8 + random() * 0.45, start = random() * TAU;
  for (let member = 0; member < count; member++) {
    const young = member > 0 && random() < 0.4, scale = vigour * (young ? 0.5 + random() * 0.25 : 0.72 + random() * 0.5);
    const azimuth = start + member / count * TAU + (random() - 0.5) * 0.8;
    const tilt = count === 1 ? random() * 0.15 : young ? 0.08 + random() * 0.2 : 0.32 + random() * 0.3;
    const sideways = across.clone().multiplyScalar(Math.cos(azimuth)).addScaledVector(out, Math.sin(azimuth));
    const direction = axis.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(sideways, Math.sin(tilt));
    const into = direction.dot(flat);
    if (into < 0.05) direction.addScaledVector(flat, 0.05 - into);
    direction.y = Math.max(direction.y, 0.45);
    add(base.clone().addScaledVector(sideways, 0.006 + random() * 0.01).addScaledVector(flat, -0.004), direction.normalize(), scale, young);
  }
}

/** Places one to three tufts with `spot` (which returns a base on the bark and its normal), keeping tufts apart. */
function tufts(random: () => number, spot: () => { point: THREE.Vector3; normal: THREE.Vector3 }, add: TuftMember): void {
  const count = 1 + Math.floor(random() * 2.6), bases: THREE.Vector3[] = [];
  for (let tries = 0; bases.length < count && tries < count * 6; tries++) {
    const { point, normal } = spot();
    if (bases.some(other => other.distanceTo(point) < 0.2)) continue;
    bases.push(point);
    honeyTuft(point, normal, random, add);
  }
}

/**
 * Honey fungus on a stump or a log, in tufts on the bark: on a stump low on its sides and round its foot (hardly ever on the
 * cut), on a log along its flanks, down to the line where it lies on the ground.
 */
export function honeyOnWood(site: WoodSite, random: () => number): WoodSpawn[] {
  const result: WoodSpawn[] = [];
  const matrix = new THREE.Matrix4().compose(new THREE.Vector3(site.x, site.y, site.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, site.yaw, site.kind === 'log' ? site.pitch : 0, 'YZX')), new THREE.Vector3(1, 1, 1));
  const add: TuftMember = (point, direction, scale, young) => {
    const placed = toWorld(matrix, point, direction);
    result.push({ kind: 'honey-fungus', position: placed.position, normal: placed.normal, scale, yaw: random() * TAU, young });
  };
  if (site.kind === 'stump') {
    const shape = stumpShape(site), top = Math.max(0.06, shape.lowestRim - 0.1);
    tufts(random, () => {
      const angle = random() * TAU, height = 0.015 + Math.pow(random(), 1.5) * (top - 0.015), reach = shape.radiusAt(height, angle) - 0.012;
      return { point: new THREE.Vector3(Math.cos(angle) * reach, height, Math.sin(angle) * reach), normal: new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle)) };
    }, add);
  } else {
    const shape = logShape(site);
    tufts(random, () => {
      const { point, normal } = shape.surface(0.08 + random() * 0.84, (random() < 0.5 ? -1 : 1) * (0.55 + random() * 1.35));
      return { point: point.addScaledVector(normal, -0.012), normal };
    }, add);
  }
  return result;
}

/** One or two tufts of honey fungus at the foot of a standing tree. `bark`, when known, is the trunk's measured radius at a height and angle. */
export function honeyOnTrunk(trunk: { x: number; z: number; ground: number; radius: number; bark?: (height: number, angle: number) => number }, random: () => number): WoodSpawn[] {
  const result: WoodSpawn[] = [], count = random() < 0.65 ? 1 : 2;
  for (let tuft = 0; tuft < count; tuft++) {
    const angle = random() * TAU, height = 0.03 + random() * 0.45, reach = (trunk.bark?.(height, angle) ?? trunk.radius * 1.15) - 0.015;
    honeyTuft(new THREE.Vector3(trunk.x + Math.cos(angle) * reach, trunk.ground + height, trunk.z + Math.sin(angle) * reach), new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle)), random, (point, direction, scale, young) =>
      result.push({ kind: 'honey-fungus', position: { x: point.x, y: point.y, z: point.z }, normal: { x: direction.x, y: direction.y, z: direction.z }, scale, yaw: random() * TAU, young }));
  }
  return result;
}

/**
 * Chaga on a birch: a black lump on the trunk, never wider than the trunk it grows on, at a height a walker can reach (about
 * half a metre to two metres), in two forms. Its template lies across the trunk (local x) with its base curled to the bark,
 * so it is sized to the trunk's girth there and turned so that axis stays level.
 */
export function chagaOnTrunk(trunk: { x: number; z: number; ground: number; radius: number }, index: number, random: () => number): WoodSpawn & { young: boolean } {
  const angle = random() * Math.PI * 2, height = 0.45 + Math.pow(random(), 1.2) * 1.45;
  // `radius` is the trunk at its foot; the bark measured on the birches stands about a fifth further out and tapers slowly.
  const bark = trunk.radius * 1.2 * (1 - 0.012 * height);
  // Across the trunk the lump covers 70-90% of its diameter: the share at which its curled base fits this bark.
  const share = 0.7 + random() * 0.2, width = 2 * bark * share;
  const reach = bark - 0.012;
  const normal = new THREE.Vector3(Math.cos(angle), 0.04 + random() * 0.08, Math.sin(angle)).normalize();
  return {
    kind: 'chaga', young: index % 2 === 1, scale: width / chagaWidth, yaw: bracketYaw(normal) + (random() < 0.5 ? 0 : Math.PI) + (random() - 0.5) * 0.3,
    position: { x: trunk.x + Math.cos(angle) * reach, y: trunk.ground + height, z: trunk.z + Math.sin(angle) * reach },
    normal,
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

export interface TreeTrunk {
  x: number; z: number; ground: number; radius: number; species: string;
  /** Distance from the trunk's axis to its bark at `height` above the ground, facing `angle`, measured on the tree's own mesh. */
  bark?: (height: number, angle: number) => number;
}

type BracketSpawn = WoodSpawn & { young: boolean; age: number; straight?: boolean };

/**
 * A patch of bark brackets can grow on, unrolled flat: `u` runs across it (round the trunk, or along a log) and `v` up it, both
 * in metres. `at` gives the bark point there, the direction a bracket grows out along and the radius of the bark's curve across.
 */
interface BarkPatch {
  at(u: number, v: number): { point: THREE.Vector3; normal: THREE.Vector3; radius: number };
  /** Lowest and highest pore level, and how far to either side of u = 0 a group may spread. */
  low: number; high: number; spread: number;
  /** A fallen log: the bark is straight along `u`. */
  straight?: boolean;
}

/** Full width of a bracket of each age, metres: [young, mature, old] ranges. */
type AgeWidths = [[number, number], [number, number], [number, number]];

/** Age of one member of a group: a few young knobs, mostly grown ones, and some old woody ones that have stood for years. */
function bracketAge(random: () => number, first: boolean): number {
  const roll = random();
  if (first) return roll < 0.55 ? 1 : 2;
  return roll < 0.32 ? 0 : roll < 0.75 ? 1 : 2;
}

/**
 * A group of brackets of one kind on one patch of bark, of mixed ages: they crowd in tiers a little to either side of each
 * other, never in a neat column, and never overlap: each takes up its width across the bark and its thickness up it.
 */
function bracketGroup(kind: MushroomKind, patch: BarkPatch, count: number, widths: AgeWidths, random: () => number, avoid: Position[] = []): BracketSpawn[] {
  const result: BracketSpawn[] = [], taken: { u0: number; u1: number; v0: number; v1: number }[] = [];
  const centre = patch.low + random() * (patch.high - patch.low), rise = Math.min(0.75, (patch.high - patch.low) * 0.6);
  for (let member = 0, tries = 0; member < count && tries < count * 14; tries++) {
    const age = bracketAge(random, member === 0);
    const v = THREE.MathUtils.clamp(centre + (random() - 0.5) * rise, patch.low, patch.high), u = (random() - 0.5) * 2 * patch.spread;
    const site = patch.at(u, v), range = widths[age];
    // Never wider than most of the trunk it grows on.
    const width = Math.min(range[0] + random() * (range[1] - range[0]), site.radius * 2 * 0.8);
    const bulk = bracketBulk(kind, age), half = width / 2;
    const box = { u0: u - half - 0.012, u1: u + half + 0.012, v0: v - bulk.lip * half - 0.012, v1: v + bulk.base * half + 0.012 };
    if (taken.some(other => box.u0 < other.u1 && box.u1 > other.u0 && box.v0 < other.v1 && box.v1 > other.v0)) continue;
    if (avoid.some(other => Math.hypot(other.x - site.point.x, other.y - site.point.y, other.z - site.point.z) < half + 0.07)) continue;
    taken.push(box);
    const normal = { x: site.normal.x, y: site.normal.y, z: site.normal.z };
    result.push({
      // The world draws a mushroom at 0.7 of its scale.
      kind, young: age === 0, age, straight: patch.straight, scale: width / (0.7 * bracketWidth), yaw: bracketYaw(normal) + (random() - 0.5) * 0.2,
      position: { x: site.point.x, y: site.point.y, z: site.point.z }, normal,
    });
    member++;
  }
  return result;
}

/** Where each bracket fungus lives: which trees, how many groups, how high up the trunk, how many to a group and how big. */
const bracketRules: { kind: MushroomKind; trees: string[]; groups: number; low: number; high: number; members: [number, number]; widths: AgeWidths }[] = [
  { kind: 'tinder-fungus', trees: ['birch', 'beech', 'oak'], groups: 9, low: 0.45, high: 2.0, members: [2, 5], widths: [[0.05, 0.09], [0.13, 0.22], [0.17, 0.28]] },
  { kind: 'birch-polypore', trees: ['birch'], groups: 6, low: 0.6, high: 2.2, members: [1, 4], widths: [[0.05, 0.08], [0.1, 0.17], [0.12, 0.19]] },
  { kind: 'red-belted-conk', trees: ['spruce', 'pine'], groups: 6, low: 0.3, high: 1.9, members: [2, 4], widths: [[0.05, 0.09], [0.13, 0.22], [0.16, 0.26]] },
  { kind: 'oak-bracket', trees: ['oak'], groups: 4, low: 0.5, high: 1.9, members: [1, 3], widths: [[0.05, 0.08], [0.1, 0.17], [0.13, 0.2]] },
];
const ruleOf = (kind: MushroomKind) => bracketRules.find(rule => rule.kind === kind)!;
const memberCount = (members: [number, number], random: () => number) => members[0] + Math.floor(random() * (members[1] - members[0] + 1));

/** Inedible bracket fungi on living and dying trunks, each on the trees it favours: groups of young, mature and old ones together. */
export function bracketsOnTrees(trees: TreeTrunk[], random: () => number): BracketSpawn[] {
  const result: BracketSpawn[] = [];
  for (const rule of bracketRules) {
    const hosts = trees.filter(tree => rule.trees.includes(tree.species)), used = new Set<TreeTrunk>();
    for (let group = 0, tries = 0; group < rule.groups && hosts.length && tries < 200; tries++) {
      const tree = hosts[Math.floor(random() * hosts.length)];
      if (used.has(tree) && used.size < hosts.length) continue;
      used.add(tree);
      const face = random() * Math.PI * 2;
      const bark = (height: number, angle: number) => tree.bark?.(height, angle) ?? tree.radius * 1.2 * (1 - 0.012 * height);
      const patch: BarkPatch = {
        low: rule.low, high: rule.high, spread: 0.6 * bark(1, face),
        at: (u, v) => {
          const reach = bark(v, face), angle = face + u / reach, here = bark(v, angle);
          return {
            point: new THREE.Vector3(tree.x + Math.cos(angle) * (here - 0.004), tree.ground + v, tree.z + Math.sin(angle) * (here - 0.004)),
            normal: new THREE.Vector3(Math.cos(angle), 0.03 + random() * 0.05, Math.sin(angle)).normalize(), radius: here,
          };
        },
      };
      result.push(...bracketGroup(rule.kind, patch, memberCount(rule.members, random), rule.widths, random));
      group++;
    }
  }
  return result;
}

/**
 * Bracket fungi on dead wood: a group on the side of a stump, or along the flank of a fallen log, kept clear of the honey
 * fungus already there (`avoid`). Tinder fungus is the commonest; the others turn up now and then.
 */
export function bracketsOnWood(site: WoodSite, random: () => number, avoid: Position[]): BracketSpawn[] {
  if (random() > (site.kind === 'stump' ? 0.5 : 0.6)) return [];
  const kinds: MushroomKind[] = ['tinder-fungus', 'tinder-fungus', 'tinder-fungus', 'red-belted-conk', 'birch-polypore'];
  const kind = kinds[Math.floor(random() * kinds.length)], rule = ruleOf(kind);
  const matrix = new THREE.Matrix4().compose(new THREE.Vector3(site.x, site.y, site.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, site.yaw, site.kind === 'log' ? site.pitch : 0, 'YZX')), new THREE.Vector3(1, 1, 1));
  const world = (point: THREE.Vector3, normal: THREE.Vector3, radius: number) => ({ point: point.applyMatrix4(matrix), normal: normal.transformDirection(matrix).normalize(), radius });
  // Dead wood is small: smaller brackets than on standing trunks.
  const widths = rule.widths.map(([low, high]) => [low * 0.85, high * 0.8]) as AgeWidths;
  let patch: BarkPatch;
  if (site.kind === 'stump') {
    const face = random() * Math.PI * 2, shape = stumpShape(site);
    patch = {
      // Below the saw cut, above the flared foot.
      low: Math.min(0.1, shape.lowestRim * 0.4), high: Math.max(0.1, shape.lowestRim - 0.08), spread: 0.8 * site.radius,
      at: (u, v) => {
        const angle = face + u / shape.radiusAt(v, face), here = shape.radiusAt(v, angle) - 0.004;
        return world(new THREE.Vector3(Math.cos(angle) * here, v, Math.sin(angle) * here), new THREE.Vector3(Math.cos(angle), 0.04, Math.sin(angle)), here);
      },
    };
  } else {
    // Along one flank of the log, from a little below its widest line to partway up its side; the shelves grow level.
    const side = random() < 0.5 ? -1 : 1, radius = site.radius, shape = logShape(site);
    patch = {
      straight: true, low: -0.15 * radius, high: 0.55 * radius, spread: site.size * 0.36,
      at: (u, v) => {
        // Round the log from its side (pi/2 toward +z) up by `v` of arc; the bracket still grows out level from that flank.
        const t = THREE.MathUtils.clamp(u / site.size + 0.5, 0.05, 0.95), angle = side * (Math.PI / 2 - v / radius);
        const bark = shape.surface(t, angle), flank = shape.surface(t, side * Math.PI / 2).normal;
        const point = bark.point.addScaledVector(bark.normal, -0.004);
        return world(point, flank.setY(flank.y + 0.04), radius * (1 - 0.2 * t));
      },
    };
  }
  return bracketGroup(kind, patch, memberCount(site.kind === 'stump' ? [1, 3] : [2, 5], random), widths, random, avoid);
}
