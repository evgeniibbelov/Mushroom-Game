import * as THREE from 'three';
import { lake, lakeLevel, shoreDistance, shoreRadius } from './lake';
import { createLog, createBranch, createDriftwood } from './deadwood-models';
import type { WoodSite } from './deadwood-models';
import { randomGenerator } from './models';
import { stoneShapes, stoneTint, stoneTints } from './stones';

/**
 * The crayfish cove on the lake's north-west shore: instead of pale sand, a stony beach where old trees have fallen into the water,
 * snags (коряги: crooked, branching boughs and torn-out root crowns, bare grey wood sawn or broken off at every end) lie in the
 * shallows and out into knee-deep water, boulders and flat, angular slabs lie half drowned, with gravel, pebbles and slate chips
 * between them. Under the stones, slabs and wood the crayfish (`crayfish.ts`) have dug burrows, dark mouths with the spoil heaped
 * in front, where they back in and wait; they climb out on the flat-topped stones to sun themselves.
 *
 * Everything is planned once from a fixed seed (the same cove every walk): `planCove` decides where every stone, log and snag
 * goes, `createCove` builds them, and the plan answers the questions the crayfish ask: how high the bed is here (stones included),
 * whether wood blocks the way, where the dens and the sunning stones are.
 */

/** Bearing of the cove's middle from the lake's centre, and how far along the shore it reaches either side (radians). */
export const cove = { angle: -2.33, span: 0.29 };
const TAU = Math.PI * 2;
const smooth = (value: number, from: number, to: number) => { const t = Math.min(1, Math.max(0, (value - from) / (to - from))); return t * t * (3 - 2 * t); };
const angleDifference = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/** A point `inland` metres from the waterline (negative: out in the water) at bearing `angle` from the lake's centre. */
export function shorePoint(angle: number, inland: number): { x: number; z: number } {
  const reach = shoreRadius(angle) + inland;
  return { x: lake.x + Math.cos(angle) * reach, z: lake.z + Math.sin(angle) * reach };
}
export const coveCentre = shorePoint(cove.angle, -1.5);

/** 0 outside the cove, 1 in its stony heart: along the shore it fades out over the last few metres, inland past 9 m and out past 11 m of water. */
export function coveAmount(x: number, z: number): number {
  if (Math.abs(x - coveCentre.x) > 40 || Math.abs(z - coveCentre.z) > 40) return 0;
  const along = Math.abs(angleDifference(Math.atan2(z - lake.z, x - lake.x), cove.angle)), wobble = Math.sin(x * 0.7 + z * 0.4) * 0.025;
  const distance = shoreDistance(x, z);
  return (1 - smooth(along + wobble, cove.span * 0.78, cove.span * 1.08)) * (1 - smooth(distance, 6, 10)) * (1 - smooth(-distance, 10, 14));
}

export interface CoveStone { x: number; z: number; y: number; rx: number; ry: number; rz: number; yaw: number; shape: number; tint: number; perch: boolean }
/** One limb of a piece of driftwood: a bent, tapering run of wood, every point with its radius (world positions). */
export interface CoveLimb { points: THREE.Vector3[]; radii: number[] }
export interface CoveLog { site: WoodSite; butt: THREE.Vector3; tip: THREE.Vector3; radius: number; roots: CoveLimb[] }
/**
 * A snag (коряга): a bent, branching length of old wood or a torn-out root crown, bare and grey, every end broken or sawn off.
 * `low` are the stretches lying on the bed (a crayfish must go round them); under the rest it can creep through.
 */
export interface CoveSnag { x: number; z: number; y: number; radius: number; reach: number; limbs: CoveLimb[]; low: { a: THREE.Vector3; b: THREE.Vector3; r: number }[]; tint: number }
export interface CoveBranch { points: THREE.Vector3[]; radii: number[]; forks: { points: THREE.Vector3[]; radii: number[] }[] }
/**
 * A flat, angular stone: a slab of slate or sandstone `sx` by `sz` and `thick` thick, turned `yaw` and tipped `tilt` about its own
 * x axis (its local -z edge rises). Propped slabs rest on a pebble with a gap under their raised edge: a crayfish's hiding place.
 */
export interface CoveSlab { x: number; z: number; y: number; sx: number; sz: number; thick: number; yaw: number; tilt: number; shape: number; tint: number; bed: number }
/** The dark mouth of a burrow dug under a stone or wood, with the spoil the crayfish pushed out of it heaped in front. */
export interface CoveBurrow { x: number; z: number; y: number; heading: number; width: number; depth: number; spoil: { x: number; z: number; y: number } }
export interface CovePlan {
  stones: CoveStone[]; pebbles: CoveStone[]; logs: CoveLog[]; snags: CoveSnag[]; branches: CoveBranch[];
  slabs: CoveSlab[]; chips: CoveSlab[]; burrows: CoveBurrow[];
  /** Sunning stones: their flat tops stand just out of the water. */
  perches: { x: number; z: number; y: number; stone: CoveStone }[];
  /** Hollows under stone edges, slabs and wood where a crayfish backs in and waits; each has a burrow dug there. */
  dens: { x: number; z: number; heading: number }[];
  /** Where a dead fish may lie: open gravel in the shallows, in view from the bank. */
  fishSpots: { x: number; z: number; yaw: number }[];
}

/** Height of a stone's upper surface at a point, or -Infinity off it. */
export function stoneTop(stone: CoveStone, x: number, z: number): number {
  const dx = x - stone.x, dz = z - stone.z, cos = Math.cos(stone.yaw), sin = Math.sin(stone.yaw);
  const lx = dx * cos - dz * sin, lz = dx * sin + dz * cos, k = (lx / stone.rx) ** 2 + (lz / stone.rz) ** 2;
  return k >= 1 ? -Infinity : stone.y + stone.ry * Math.sqrt(1 - k);
}

/** Outlines of the slab shapes on the unit disc (x, z): five to eight straight edges, uneven, so every slab is angular. */
export const slabOutlines: [number, number][][] = (() => {
  const random = randomGenerator(90917);
  return [0, 1, 2, 3, 4, 5, 6, 7].map(() => {
    const count = 6 + Math.floor(random() * 5), outline: [number, number][] = [];
    for (let index = 0; index < count; index++) {
      const angle = (index + (random() - 0.5) * 0.9) / count * TAU, reach = index % 3 === 1 && random() < 0.6 ? 0.45 + random() * 0.25 : 0.72 + random() * 0.28;
      outline.push([Math.cos(angle) * reach, Math.sin(angle) * reach]);
    }
    return outline;
  });
})();
function insideOutline(outline: [number, number][], x: number, z: number): boolean {
  let inside = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [xi, zi] = outline[i], [xj, zj] = outline[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
/** Height of a slab's upper face at a point, or -Infinity off it. */
export function slabTop(slab: CoveSlab, x: number, z: number): number {
  const dx = x - slab.x, dz = z - slab.z, cos = Math.cos(slab.yaw), sin = Math.sin(slab.yaw);
  const lx = dx * cos - dz * sin, tz = dx * sin + dz * cos, half = slab.thick * 0.5, lz = (tz - half * Math.sin(slab.tilt)) / Math.cos(slab.tilt);
  if (Math.abs(lx) > slab.sx || Math.abs(lz) > slab.sz || !insideOutline(slabOutlines[slab.shape], lx / slab.sx, lz / slab.sz)) return -Infinity;
  return slab.y + half * Math.cos(slab.tilt) - lz * Math.sin(slab.tilt);
}
/** A point in a slab's own frame (x across, z along, before the tilt) put back in the world. */
function slabPoint(slab: { x: number; z: number; yaw: number }, lx: number, lz: number): { x: number; z: number } {
  const cos = Math.cos(slab.yaw), sin = Math.sin(slab.yaw);
  return { x: slab.x + lx * cos + lz * sin, z: slab.z - lx * sin + lz * cos };
}

type Ground = (x: number, z: number) => number;
const yawBy = (direction: THREE.Vector3, angle: number) => { const c = Math.cos(angle), s = Math.sin(angle); return new THREE.Vector3(direction.x * c - direction.z * s, direction.y, direction.x * s + direction.z * c); };

/**
 * Grows one limb of driftwood from `start` and, `depth` levels down, the limbs that fork off it. Old wood never runs straight: each
 * stretch kinks off a little and the whole limb sweeps round one way; `sag` pulls it down each step, so roots and boughs droop to
 * the bed and then run along it. Every limb ends sawn or broken off, well before it would have tapered away.
 */
function grow(random: () => number, ground: Ground, out: CoveLimb[], start: THREE.Vector3, direction: THREE.Vector3, length: number, radius: number, depth: number, sag: number): void {
  const steps = Math.max(5, Math.min(12, Math.round(length / 0.12))), points = [start.clone()], radii = [radius];
  const tip = radius * (0.38 + random() * 0.22), sweep = (random() - 0.5) * 2.4;
  let at = start.clone(), heading = direction.clone().normalize(), twist = 0;
  for (let step = 1; step <= steps; step++) {
    // Kinks come in runs: a few steps bending one way, then another, as old wood grows round knots.
    if (step === 1 || random() < 0.3) twist = (random() - 0.5) * 0.9;
    heading = yawBy(heading, sweep / steps + twist + (random() - 0.5) * 0.25);
    heading.y += (random() - 0.5) * 0.4 + sag; heading.normalize();
    at = at.clone().addScaledVector(heading, length / steps);
    const r = (radius + (tip - radius) * Math.sqrt(step / steps)) * (0.88 + random() * 0.24), floor = ground(at.x, at.z) + r * 0.3;
    if (at.y < floor) { at.y = floor; if (heading.y < 0) { heading.y *= 0.15; heading.normalize(); } }
    if (at.y > lakeLevel + 0.9 && heading.y > 0) { heading.y = -0.15; heading.normalize(); }
    points.push(at); radii.push(r);
  }
  out.push({ points, radii });
  if (depth <= 0) return;
  const forks = depth >= 2 ? 2 + Math.floor(random() * 2.5) : random() < 0.75 ? 1 + Math.floor(random() * 1.6) : 0;
  for (let fork = 0; fork < forks; fork++) {
    const k = 1 + Math.floor((0.2 + random() * 0.6) * (steps - 1)), base = points[k + 1].clone().sub(points[k - 1]).normalize();
    // Some forks reach up out of the water and curl over; the rest spread low and prop the piece on the bed.
    const up = random() < 0.4, branch = yawBy(base, (random() < 0.5 ? -1 : 1) * (0.5 + random() * 0.6));
    branch.y += up ? 0.55 + random() * 0.6 : -0.15 + random() * 0.3;
    grow(random, ground, out, points[k], branch, length * (1 - k / steps) * (0.5 + random() * 0.5) + 0.2, radii[k] * (0.6 + random() * 0.2), depth - 1, up ? -0.07 : -0.03);
  }
}

/** A bough: a crooked length of trunk or a big branch, one end resting on the bed and rising gently, with forked side branches. */
function bough(random: () => number, ground: Ground, x: number, z: number): CoveLimb[] {
  const limbs: CoveLimb[] = [], heading = random() * TAU, radius = 0.08 + random() * 0.07;
  grow(random, ground, limbs, new THREE.Vector3(x, ground(x, z) + radius * 0.4, z), new THREE.Vector3(Math.cos(heading), 0.1 + random() * 0.14, Math.sin(heading)), 1.5 + random() * 1.3, radius, 2, -0.025);
  return limbs;
}
/**
 * A root crown torn out of a bank: the sawn-off foot of a trunk, swollen where the roots meet it, and the roots spreading round it
 * like the spokes of a wheel, forking, twisting, sagging to the bed and running along it, every one broken off. `upright`: it
 * stands on its roots with the trunk stub reaching up out of the water; otherwise it lies on its side.
 */
function rootCrown(random: () => number, ground: Ground, x: number, z: number, upright: boolean): CoveLimb[] {
  const limbs: CoveLimb[] = [], knotRadius = 0.13 + random() * 0.1, heading = random() * TAU;
  const axis = (upright ? new THREE.Vector3(Math.cos(heading) * 0.8, 0.5 + random() * 0.35, Math.sin(heading) * 0.8) : new THREE.Vector3(Math.cos(heading), 0.15 + random() * 0.15, Math.sin(heading))).normalize();
  const knot = new THREE.Vector3(x, ground(x, z) + knotRadius * (upright ? 0.9 : 0.8), z);
  grow(random, ground, limbs, knot, axis, upright ? 0.8 + random() * 0.6 : 0.5 + random() * 0.6, knotRadius * 0.8, upright ? 1 : 0, -0.01);
  limbs.push({ points: [knot.clone().addScaledVector(axis, knotRadius * 0.7), knot.clone(), knot.clone().addScaledVector(axis, -knotRadius * 0.6)], radii: [knotRadius * 0.95, knotRadius * 1.15, knotRadius * 0.85] });
  const side = new THREE.Vector3().crossVectors(axis, new THREE.Vector3(0, 1, 0)).normalize(), lift = new THREE.Vector3().crossVectors(side, axis).normalize();
  const count = 5 + Math.floor(random() * 3);
  for (let index = 0; index < count; index++) {
    const around = (index + random() * 0.6) / count * TAU;
    const out = side.clone().multiplyScalar(Math.cos(around)).addScaledVector(lift, Math.sin(around)).addScaledVector(axis, -0.25 - random() * 0.4);
    grow(random, ground, limbs, knot.clone().addScaledVector(axis, -knotRadius * 0.3), out, 0.6 + random() * 0.9, knotRadius * (0.5 + random() * 0.2), 1, -0.06);
  }
  return limbs;
}
/** The roots still on a fallen tree's butt: a fan of them round the trunk's end, sagging to the bank, forked and broken off. */
function rootFan(random: () => number, ground: Ground, butt: THREE.Vector3, tip: THREE.Vector3, radius: number): CoveLimb[] {
  const limbs: CoveLimb[] = [], along = tip.clone().sub(butt).normalize(), centre = butt.clone(); centre.y += radius * 0.95;
  const side = new THREE.Vector3().crossVectors(along, new THREE.Vector3(0, 1, 0)).normalize(), lift = new THREE.Vector3().crossVectors(side, along).normalize();
  limbs.push({ points: [centre.clone().addScaledVector(along, 0.3), centre.clone().addScaledVector(along, -radius * 0.2)], radii: [radius * 1.02, radius * 1.3] });
  const count = 7 + Math.floor(random() * 3);
  for (let index = 0; index < count; index++) {
    const around = (index + random() * 0.6) / count * TAU, out = side.clone().multiplyScalar(Math.cos(around)).addScaledVector(lift, Math.sin(around)).addScaledVector(along, -0.2 - random() * 0.35);
    grow(random, ground, limbs, centre.clone().addScaledVector(out, radius * 0.6), out, 0.5 + radius + random() * 0.8, radius * (0.28 + random() * 0.14), 1, -0.06);
  }
  return limbs;
}

export function planCove(ground: (x: number, z: number) => number, trees: { x: number; z: number }[]): CovePlan {
  // The roots on the fallen trees draw from their own sequence, so the trees lie where they always did.
  const random = randomGenerator(424242), rootRandom = randomGenerator(424243);
  const stones: CoveStone[] = [], pebbles: CoveStone[] = [], logs: CoveLog[] = [], snags: CoveSnag[] = [], branches: CoveBranch[] = [], slabs: CoveSlab[] = [], chips: CoveSlab[] = [];
  const nearWood = (x: number, z: number, radius: number) => snags.some(snag => Math.hypot(snag.x - x, snag.z - z) < snag.reach + radius + 0.3
    && snag.limbs.some(limb => limb.points.some((point, index) => Math.hypot(point.x - x, point.z - z) < radius + limb.radii[index] + 0.06)));
  const free = (x: number, z: number, radius: number) => !stones.some(stone => Math.hypot(stone.x - x, stone.z - z) < Math.max(stone.rx, stone.rz) + radius + 0.12)
    && !trees.some(tree => Math.hypot(tree.x - x, tree.z - z) < radius + 0.9)
    && !logs.some(log => segmentDistance(x, z, log.butt, log.tip) < log.radius + radius + 0.1)
    && !slabs.some(slab => Math.hypot(slab.x - x, slab.z - z) < Math.max(slab.sx, slab.sz) + radius + 0.08)
    && !nearWood(x, z, radius);
  const bearing = () => cove.angle + (random() * 2 - 1) * cove.span * 0.85;
  const dens: CovePlan['dens'] = [];
  const holes = new Map<CovePlan['dens'][number], number>();
  const den = (x: number, z: number, heading: number, back: number) => { const spot = { x, z, heading }; dens.push(spot); holes.set(spot, back); };

  // Fallen trees first: their butts on the bank, their crowns out in the water. They lie roughly across the shoreline.
  for (const [offset, length, radius, roots] of [[-0.2, 9.5, 0.34, true], [0.04, 7.5, 0.26, false], [0.21, 11, 0.4, true], [-0.07, 5.5, 0.2, false]] as const) {
    const angle = cove.angle + offset, butt = shorePoint(angle, 3.5 + random() * 2.5), outward = { x: -Math.cos(angle), z: -Math.sin(angle) };
    const turn = (random() - 0.5) * 0.9, dx = outward.x * Math.cos(turn) - outward.z * Math.sin(turn), dz = outward.x * Math.sin(turn) + outward.z * Math.cos(turn);
    const tipX = butt.x + dx * length, tipZ = butt.z + dz * length;
    if (trees.some(tree => segmentDistance(tree.x, tree.z, new THREE.Vector3(butt.x, 0, butt.z), new THREE.Vector3(tipX, 0, tipZ)) < radius + 0.6)) continue;
    const near = ground(butt.x, butt.z), far = ground(tipX, tipZ);
    // A log's frame runs along local +x: yaw so +x points from butt to tip (three.js turns +x toward -z for a positive yaw).
    const yaw = Math.atan2(-dz, dx), middleX = (butt.x + tipX) / 2, middleZ = (butt.z + tipZ) / 2;
    const site: WoodSite = { kind: 'log', x: middleX, y: (near + far) / 2 - radius * 0.25, z: middleZ, radius, size: length, yaw, pitch: Math.atan2(far - near, length) };
    const buttPoint = new THREE.Vector3(butt.x, near, butt.z), tipPoint = new THREE.Vector3(tipX, far, tipZ);
    logs.push({ site, butt: buttPoint, tip: tipPoint, radius, roots: roots ? rootFan(rootRandom, ground, buttPoint, tipPoint, radius) : [] });
  }
  // Snags (коряги): crooked boughs and torn-out root crowns, a few in the shallows and more out where the water is knee deep.
  const kinds = ['crown', 'bough', 'upright', 'crown', 'bough', 'upright', 'crown', 'bough', 'upright', 'crown', 'bough', 'upright'] as const;
  for (let attempt = 0; attempt < 600 && snags.length < kinds.length; attempt++) {
    const kind = kinds[snags.length], inland = snags.length < 4 ? -1 - random() * 3 : -3.5 - random() * 6.5, point = shorePoint(bearing(), inland);
    if (snags.some(snag => Math.hypot(snag.x - point.x, snag.z - point.z) < snag.reach + 1.4)) continue;
    const limbs = kind === 'bough' ? bough(random, ground, point.x, point.z) : rootCrown(random, ground, point.x, point.z, kind === 'upright');
    const all = limbs.flatMap(limb => limb.points.map((p, index) => ({ p, r: limb.radii[index] })));
    if (all.some(({ p, r }) => shoreDistance(p.x, p.z) > -0.4 || trees.some(tree => Math.hypot(tree.x - p.x, tree.z - p.z) < r + 0.9)
      || logs.some(log => segmentDistance(p.x, p.z, log.butt, log.tip) < log.radius + r + 0.08))) continue;
    const x = all.reduce((sum, item) => sum + item.p.x, 0) / all.length, z = all.reduce((sum, item) => sum + item.p.z, 0) / all.length;
    if (snags.some(snag => Math.hypot(snag.x - x, snag.z - z) < snag.reach + 1.2)) continue;
    const reach = Math.max(...all.map(({ p }) => Math.hypot(p.x - x, p.z - z)));
    const low: CoveSnag['low'] = [];
    for (const limb of limbs) for (let index = 0; index + 1 < limb.points.length; index++) {
      const a = limb.points[index], b = limb.points[index + 1], r = Math.max(limb.radii[index], limb.radii[index + 1]);
      if (Math.min(a.y - ground(a.x, a.z), b.y - ground(b.x, b.z)) - r < 0.06) low.push({ a, b, r });
    }
    const foot = limbs[0].points[0], radius = kind === 'bough' ? limbs[0].radii[0] : limbs[0].radii[0] / 0.8;
    const snag: CoveSnag = { x, z, y: ground(foot.x, foot.z), radius, reach, limbs, low, tint: Math.floor(random() * 1000) };
    // Hidey-holes: the hollows under its arching roots and branches, and against the knot of a root crown.
    for (const limb of limbs) for (let index = 1; index + 1 < limb.points.length; index += 2) {
      const p = limb.points[index], clearance = p.y - limb.radii[index] - ground(p.x, p.z);
      if (clearance < 0.05 || clearance > 0.3 || random() < 0.5) continue;
      const along = limb.points[index + 1].clone().sub(limb.points[index - 1]), away = Math.atan2(p.x - x, p.z - z), across = Math.atan2(-along.z, along.x);
      den(p.x, p.z, Math.cos(across - away) > 0 ? across : across + Math.PI, 0.05);
    }
    if (kind !== 'bough') for (let index = 0; index < 3; index++) {
      const around = random() * TAU, reach = radius * 1.15 + 0.09;
      den(foot.x + Math.cos(around) * reach, foot.z + Math.sin(around) * reach, Math.atan2(Math.cos(around), Math.sin(around)), 0.07);
    }
    snags.push(snag);
  }
  // Flat, angular slabs of slate and sandstone: a few on the bank and at the waterline, most in the water, many of them tipped up on
  // a pebble with a dark gap under the raised edge where a crayfish has dug itself in.
  for (let attempt = 0; attempt < 2000 && slabs.length < 30; attempt++) {
    const index = slabs.length, inland = index < 4 ? -0.4 + random() * 3 : index < 12 ? -0.7 - random() * 3.5 : -3.5 - random() * 7, point = shorePoint(bearing(), inland);
    const sx = 0.26 + random() * 0.36 + (inland < -3.5 ? 0.08 : 0), sz = sx * (0.55 + random() * 0.4), thick = 0.045 + random() * 0.06;
    if (!free(point.x, point.z, Math.max(sx, sz))) continue;
    const toWater = Math.atan2(-(lake.x - point.x), -(lake.z - point.z)), propped = inland < -0.6 && random() < 0.72;
    const yaw = toWater + (random() - 0.5) * 1.8, slab = { x: point.x, z: point.z, yaw };
    const high = slabPoint(slab, 0, -sz * 0.9), lowEdge = slabPoint(slab, 0, sz * 0.9), highBed = ground(high.x, high.z), lowBed = ground(lowEdge.x, lowEdge.z);
    const gap = propped ? 0.07 + random() * 0.06 : -0.015 - random() * 0.02;
    const tilt = Math.asin(Math.max(-0.45, Math.min(0.45, (highBed + gap - lowBed + 0.03) / (2 * sz * 0.9))));
    const y = (lowBed - 0.03 + highBed + gap) / 2 + thick / 2;
    slabs.push({ x: point.x, z: point.z, y, sx, sz, thick, yaw, tilt, shape: Math.floor(random() * slabOutlines.length), tint: Math.floor(random() * 1000), bed: ground(point.x, point.z) });
    if (!propped) continue;
    // The pebble it rests on, under one corner of the raised edge, and the burrow under the middle of it.
    const prop = slabPoint(slab, (random() < 0.5 ? -1 : 1) * sx * 0.5, -sz * 0.6), r = gap * 0.7 + 0.02;
    pebbles.push({ x: prop.x, z: prop.z, y: ground(prop.x, prop.z), rx: r * 1.2, ry: gap * 0.8 + 0.03, rz: r, yaw: random() * TAU, shape: 1, tint: Math.floor(random() * 1000), perch: false });
    const mouth = slabPoint(slab, (random() - 0.5) * sx * 0.4, -sz * 0.84 - 0.05);
    den(mouth.x, mouth.z, Math.atan2(-Math.sin(yaw), -Math.cos(yaw)), sz * 0.45);
  }
  // Sunning stones: flat-topped, in 10-35 cm of water, their tops 3-7 cm above it.
  for (let attempt = 0; attempt < 400 && stones.filter(stone => stone.perch).length < 7; attempt++) {
    const angle = bearing(), inland = -1.4 - random() * 4.2, point = shorePoint(angle, inland), bed = ground(point.x, point.z);
    const rx = 0.3 + random() * 0.2, rz = rx * (0.75 + random() * 0.3);
    if (lakeLevel - bed < 0.06 || !free(point.x, point.z, rx)) continue;
    const top = lakeLevel + 0.03 + random() * 0.04, ry = Math.max(0.16, (top - bed) * 0.72);
    stones.push({ x: point.x, z: point.z, y: top - ry, rx, ry, rz, yaw: random() * TAU, shape: random() < 0.6 ? 0 : 1, tint: Math.floor(random() * 1000), perch: true });
  }
  // Boulders: big ones at the waterline and on the bank, smaller ones scattered through the shallows and out into the deeper water.
  for (let attempt = 0; attempt < 1400 && stones.length < 64; attempt++) {
    const angle = bearing(), inland = -10.5 + random() * 15, point = shorePoint(angle, inland);
    const big = Math.exp(-(((inland - 0.5) / 3.2) ** 2)), r = (0.14 + random() * 0.28 + random() * random() * 0.55 * big), rx = r, rz = r * (0.65 + random() * 0.4);
    if (!free(point.x, point.z, rx)) continue;
    const ry = r * (0.45 + random() * 0.3), bed = ground(point.x, point.z);
    stones.push({ x: point.x, z: point.z, y: bed - ry * (0.25 + random() * 0.25), rx, ry, rz, yaw: random() * TAU, shape: Math.floor(random() * 3), tint: Math.floor(random() * 1000), perch: false });
  }
  // Gravel and pebbles everywhere between them, thickest along the waterline, with flat angular chips of slate among them.
  for (let attempt = 0; attempt < 18000 && pebbles.length < 3600; attempt++) {
    const angle = cove.angle + (random() * 2 - 1) * cove.span * 1.05, inland = -10 + random() * 16, point = shorePoint(angle, inland);
    const density = coveAmount(point.x, point.z) * (0.45 + 0.55 * Math.exp(-(((inland - 0.3) / 2.5) ** 2)));
    if (random() > density) continue;
    if (stones.some(stone => stoneTop(stone, point.x, point.z) > -Infinity)) continue;
    if (slabs.some(slab => Math.hypot(slab.x - point.x, slab.z - point.z) < Math.max(slab.sx, slab.sz) && slabTop(slab, point.x, point.z) > -Infinity)) continue;
    const r = 0.012 + random() ** 2.6 * 0.1, bed = ground(point.x, point.z);
    if (random() < 0.12 && chips.length < 420) {
      const size = 0.04 + random() ** 1.8 * 0.13;
      chips.push({ x: point.x, z: point.z, y: bed + size * 0.04, sx: size, sz: size * (0.55 + random() * 0.4), thick: size * (0.18 + random() * 0.14), yaw: random() * TAU, tilt: (random() - 0.5) * 0.3, shape: Math.floor(random() * slabOutlines.length), tint: Math.floor(random() * 1000), bed });
      continue;
    }
    pebbles.push({ x: point.x, z: point.z, y: bed - r * 0.15, rx: r, ry: r * (0.45 + random() * 0.3), rz: r * (0.6 + random() * 0.4), yaw: random() * TAU, shape: Math.floor(random() * 3), tint: Math.floor(random() * 1000), perch: false });
  }
  // Dead branches washed up along the waterline and lying in the shallows.
  for (let attempt = 0; attempt < 200 && branches.length < 12; attempt++) {
    const angle = bearing(), inland = -3.5 + random() * 5.5, start = shorePoint(angle, inland), heading = random() * TAU, length = 0.9 + random() * 1.8;
    if (!free(start.x, start.z, 0.2)) continue;
    const points: THREE.Vector3[] = [], steps = 5, bend = (random() - 0.5) * 0.5;
    for (let step = 0; step <= steps; step++) {
      const t = step / steps, along = heading + bend * t, x = start.x + Math.cos(along) * length * t, z = start.z + Math.sin(along) * length * t;
      points.push(new THREE.Vector3(x, ground(x, z) + 0.02, z));
    }
    const thick = 0.03 + random() * 0.035, radii = points.map((_, index) => thick * (1 - 0.6 * index / steps));
    const forks: CoveBranch['forks'] = [];
    for (let fork = 0; fork < 1 + Math.floor(random() * 3); fork++) {
      const at = 1 + Math.floor(random() * (steps - 2)), root = points[at], side = (random() < 0.5 ? -1 : 1) * (0.5 + random() * 0.4), reach = length * (0.2 + random() * 0.25);
      const direction = heading + side, tip = new THREE.Vector3(root.x + Math.cos(direction) * reach, 0, root.z + Math.sin(direction) * reach);
      tip.y = ground(tip.x, tip.z) + 0.02 + random() * 0.1;
      const middle = root.clone().lerp(tip, 0.5); middle.y += 0.03;
      forks.push({ points: [root.clone(), middle, tip], radii: [radii[at] * 0.6, radii[at] * 0.45, radii[at] * 0.25] });
    }
    branches.push({ points, radii, forks });
  }
  // Dens at the water's side of the big stones and under the logs.
  for (const stone of stones) {
    if (stone.perch || stone.rx < 0.22) continue;
    const toLake = Math.atan2(lake.z - stone.z, lake.x - stone.x), around = toLake + (random() - 0.5) * 1.6, reach = Math.max(stone.rx, stone.rz) + 0.05;
    den(stone.x + Math.cos(around) * reach, stone.z + Math.sin(around) * reach, Math.atan2(Math.cos(around), Math.sin(around)), 0.09);
  }
  for (const log of logs) for (const t of [0.55, 0.7, 0.85]) {
    const x = log.butt.x + (log.tip.x - log.butt.x) * t, z = log.butt.z + (log.tip.z - log.butt.z) * t, nx = -(log.tip.z - log.butt.z), nz = log.tip.x - log.butt.x, n = Math.hypot(nx, nz) || 1;
    for (const side of [-1, 1]) den(x + nx / n * side * (log.radius + 0.07), z + nz / n * side * (log.radius + 0.07), Math.atan2(nx / n * side, nz / n * side), 0.09);
  }
  // Dead fish lie on open gravel 2-4.5 m out, between stones, where a walker on the bank or in the shallows can watch.
  const fishSpots: CovePlan['fishSpots'] = [];
  for (let attempt = 0; attempt < 400 && fishSpots.length < 3; attempt++) {
    const angle = cove.angle + (random() * 2 - 1) * cove.span * 0.6, point = shorePoint(angle, -2 - random() * 2.5);
    if (!free(point.x, point.z, 0.35) || fishSpots.some(spot => Math.hypot(spot.x - point.x, spot.z - point.z) < 5)) continue;
    fishSpots.push({ ...point, yaw: random() * TAU });
  }
  const perches = stones.filter(stone => stone.perch).map(stone => ({ x: stone.x, z: stone.z, y: stone.y + stone.ry, stone }));
  const plan: CovePlan = { stones, pebbles, logs, snags, branches, slabs, chips, burrows: [], perches, dens: [], fishSpots };
  // Keep the dens a crayfish can reach (in the water, not inside wood or stone, apart from each other) and dig a burrow at each.
  for (const spot of dens) {
    const shore = shoreDistance(spot.x, spot.z);
    if (shore > -0.5 || shore < -10.8 || coveBlocked(plan, spot.x, spot.z, 0.03) || slabs.some(slab => slabTop(slab, spot.x, spot.z) > -Infinity)) continue;
    if (plan.dens.some(other => Math.hypot(other.x - spot.x, other.z - spot.z) < 0.4)) continue;
    plan.dens.push(spot);
    const back = holes.get(spot) ?? 0.08, forward = { x: Math.sin(spot.heading), z: Math.cos(spot.heading) }, x = spot.x - forward.x * back, z = spot.z - forward.z * back;
    const width = 0.17 + random() * 0.09, depth = 0.2 + random() * 0.1;
    plan.burrows.push({ x, z, y: ground(x, z), heading: spot.heading, width, depth, spoil: { x: spot.x - forward.x * 0.02, z: spot.z - forward.z * 0.02, y: ground(spot.x, spot.z) } });
  }
  return plan;
}

function segmentDistance(x: number, z: number, a: { x: number; z: number }, b: { x: number; z: number }): number {
  const dx = b.x - a.x, dz = b.z - a.z, length = dx * dx + dz * dz, t = length ? Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / length)) : 0;
  return Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t));
}

/** The bed under a crayfish: the ground, or a stone's top where it is higher. */
export function coveBed(plan: CovePlan, ground: (x: number, z: number) => number, x: number, z: number): number {
  let height = ground(x, z);
  for (const stone of plan.stones) {
    if (Math.abs(stone.x - x) > 1 || Math.abs(stone.z - z) > 1) continue;
    height = Math.max(height, stoneTop(stone, x, z));
  }
  for (const slab of plan.slabs) {
    if (Math.abs(slab.x - x) > 1 || Math.abs(slab.z - z) > 1) continue;
    height = Math.max(height, slabTop(slab, x, z));
  }
  return height;
}

/** True where wood (a log or a snag) or a tall stone stands in a crayfish's way. `allow` is a stone it means to climb. */
export function coveBlocked(plan: CovePlan, x: number, z: number, radius: number, allow?: CoveStone): boolean {
  for (const log of plan.logs) if (segmentDistance(x, z, log.butt, log.tip) < log.radius + radius) return true;
  for (const snag of plan.snags) {
    if (Math.hypot(snag.x - x, snag.z - z) > snag.reach + radius + 0.3) continue;
    for (const { a, b, r } of snag.low) if (segmentDistance(x, z, a, b) < r + radius) return true;
  }
  // A slab's high edge is a step too tall to climb; its low side it walks up onto.
  for (const slab of plan.slabs) {
    if (Math.abs(slab.x - x) > 1 || Math.abs(slab.z - z) > 1) continue;
    if (slabTop(slab, x, z) - slab.bed > 0.085) return true;
  }
  for (const stone of plan.stones) {
    if (stone === allow || Math.abs(stone.x - x) > 1.2 || Math.abs(stone.z - z) > 1.2) continue;
    if (stone.y + stone.ry - stoneBase(stone) > 0.2 && stoneTop(stone, x, z) > -Infinity) return true;
  }
  return false;
}
const stoneBase = (stone: CoveStone) => stone.y - stone.ry * 0.3;

/** Gives a material wet, slimy stone below the waterline: darker, olive-brown algae on everything under it, a dark wet band just above. */
export function waterlineStone(material: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  material.onBeforeCompile = shader => {
    shader.uniforms.uWaterLevel = { value: lakeLevel };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vStoneY;\nvarying vec3 vStoneLocal;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvStoneLocal = position * 7.0;\n#ifdef USE_INSTANCING\nvStoneLocal += instanceMatrix[3].xyz * 3.1;\n#endif\nvec4 stoneWorld = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nstoneWorld = instanceMatrix * stoneWorld;\n#endif\nvStoneY = (modelMatrix * stoneWorld).y;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
varying float vStoneY;
varying vec3 vStoneLocal;
uniform float uWaterLevel;
float stoneHash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float stoneNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(stoneHash3(i), stoneHash3(i + vec3(1, 0, 0)), f.x), mix(stoneHash3(i + vec3(0, 1, 0)), stoneHash3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(stoneHash3(i + vec3(0, 0, 1)), stoneHash3(i + vec3(1, 0, 1)), f.x), mix(stoneHash3(i + vec3(0, 1, 1)), stoneHash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
// Granite grain: dark and pale crystals over broad mottling, so a stone reads as rock and not as plastic.
float grain = stoneNoise(vStoneLocal * 9.0), mottle = stoneNoise(vStoneLocal * 1.3 + 4.0), fleck = step(0.86, stoneNoise(vStoneLocal * 23.0));
diffuseColor.rgb *= 0.72 + 0.3 * grain + 0.22 * (mottle - 0.5);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.76, 0.72), fleck * 0.35);
float under = smoothstep(0.0, -0.05, vStoneY - uWaterLevel);
float band = smoothstep(0.09, 0.0, vStoneY - uWaterLevel) * (1.0 - under);
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.62, band);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.10, 0.088, 0.05) * (0.8 + 0.4 * mottle) + diffuseColor.rgb * 0.25, under * 0.8);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.45, smoothstep(0.09, 0.0, vStoneY - uWaterLevel));');
  };
  material.customProgramCacheKey = () => 'waterline-stone';
  return material;
}

/**
 * The slab shapes: each outline cut as a flat stone with straight, slightly bevelled edges, a gently uneven top and underside, all
 * flat-shaded so every facet catches the light. Unit size: the outline on the unit disc, y from -0.5 to 0.5.
 */
function slabShapes(): THREE.BufferGeometry[] {
  return slabOutlines.map((outline, kind) => {
    const random = randomGenerator(5150 + kind), positions: number[] = [];
    // Rings round the outline from the underside up to the top face: [inset, height].
    const rings = [[0.86, -0.5], [1, -0.2], [0.97, 0.28], [0.86, 0.5]].map(([inset, height]) => outline.map(([x, z]) => new THREE.Vector3(x * inset * (0.96 + random() * 0.08), height + (random() - 0.5) * 0.22, z * inset * (0.96 + random() * 0.08))));
    const top = new THREE.Vector3((random() - 0.5) * 0.3, 0.45 + random() * 0.2, (random() - 0.5) * 0.3), bottom = new THREE.Vector3(0, -0.52, 0);
    const triangle = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
      const normal = b.clone().sub(a).cross(c.clone().sub(a)), middle = a.clone().add(b).add(c).divideScalar(3);
      if (normal.dot(middle) < 0) [b, c] = [c, b];
      positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    };
    const count = outline.length;
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      for (let ring = 0; ring + 1 < rings.length; ring++) { triangle(rings[ring][i], rings[ring][j], rings[ring + 1][i]); triangle(rings[ring][j], rings[ring + 1][j], rings[ring + 1][i]); }
      triangle(top, rings[3][i], rings[3][j]); triangle(bottom, rings[0][j], rings[0][i]);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.computeVertexNormals();
    return geometry;
  });
}

/** A soft dark oval: the shadowed mouth of a burrow seen against the gravel. */
function burrowTexture(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d');
  if (!context || typeof context.createRadialGradient !== 'function') return null;
  const gradient = context.createRadialGradient(64, 54, 4, 64, 64, 63);
  gradient.addColorStop(0, 'rgba(4, 3, 2, 1)'); gradient.addColorStop(0.45, 'rgba(10, 8, 5, 0.94)'); gradient.addColorStop(0.75, 'rgba(24, 20, 13, 0.55)'); gradient.addColorStop(1, 'rgba(30, 26, 18, 0)');
  context.fillStyle = gradient; context.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Builds the cove's stones, wood and gravel. */
export function createCove(plan: CovePlan): THREE.Group {
  const group = new THREE.Group(); group.name = 'Crayfish cove';
  const shapes = stoneShapes(), matrix = new THREE.Matrix4(), quaternion = new THREE.Quaternion(), colour = new THREE.Color(), euler = new THREE.Euler();
  const lay = (list: CoveStone[], name: string, shadows: boolean) => {
    for (let shape = 0; shape < 3; shape++) {
      const mine = list.filter(stone => stone.shape === shape);
      if (!mine.length) continue;
      const material = waterlineStone(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.88 }));
      const mesh = new THREE.InstancedMesh(shapes[shape], material, mine.length);
      mine.forEach((stone, index) => {
        quaternion.setFromEuler(euler.set((stone.tint % 7 - 3) * 0.03, stone.yaw, (stone.tint % 5 - 2) * 0.04));
        matrix.compose(new THREE.Vector3(stone.x, stone.y, stone.z), quaternion, new THREE.Vector3(stone.rx, stone.ry, stone.rz));
        mesh.setMatrixAt(index, matrix);
        // Lake stones: mostly grey granite and gneiss, some reddish, a few dark.
        mesh.setColorAt(index, stoneTint(stone.tint, 5.7, colour).lerp(new THREE.Color('#6f6a5f'), 0.3).multiplyScalar(0.8));
      });
      mesh.castShadow = shadows; mesh.receiveShadow = true; mesh.name = name; group.add(mesh);
    }
  };
  lay(plan.stones, 'Cove boulders', true);
  lay(plan.pebbles, 'Cove pebbles', false);
  // Slabs and chips: slate, sandstone, limestone and gneiss, the flat-splitting rocks.
  const flatTints = [stoneTints[8], stoneTints[6], stoneTints[4], stoneTints[7], stoneTints[9], stoneTints[10], stoneTints[0]], slabGeometry = slabShapes();
  const layFlat = (list: CoveSlab[], name: string, shadows: boolean) => {
    for (let shape = 0; shape < slabGeometry.length; shape++) {
      const mine = list.filter(slab => slab.shape === shape);
      if (!mine.length) continue;
      const mesh = new THREE.InstancedMesh(slabGeometry[shape], waterlineStone(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 })), mine.length);
      mine.forEach((slab, index) => {
        quaternion.setFromEuler(euler.set(slab.tilt, slab.yaw, 0, 'YXZ'));
        matrix.compose(new THREE.Vector3(slab.x, slab.y, slab.z), quaternion, new THREE.Vector3(slab.sx, slab.thick, slab.sz));
        mesh.setMatrixAt(index, matrix);
        mesh.setColorAt(index, colour.copy(flatTints[slab.tint % flatTints.length]).lerp(new THREE.Color('#6f6a5f'), 0.25).multiplyScalar(0.55 + (slab.tint % 13) / 13 * 0.25));
      });
      mesh.castShadow = shadows; mesh.receiveShadow = true; mesh.name = name; group.add(mesh);
    }
  };
  layFlat(plan.slabs, 'Cove slabs', true);
  layFlat(plan.chips, 'Cove chips', false);
  // Burrows: a dark mouth under the stone or wood, and the gravel and silt dug out of it heaped in a low crescent in front.
  if (plan.burrows.length) {
    const map = burrowTexture(), mouthShape = new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2);
    const mouths = new THREE.InstancedMesh(mouthShape, new THREE.MeshStandardMaterial({
      color: map ? '#ffffff' : '#0a0805', map, transparent: true, opacity: map ? 1 : 0.8, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    }), plan.burrows.length);
    const spoilShape = new THREE.TorusGeometry(1, 0.34, 5, 14, Math.PI).rotateX(Math.PI / 2), heap = spoilShape.getAttribute('position');
    // Lumpy: a heap of gravel and silt, not a neat ring.
    for (let vertex = 0; vertex < heap.count; vertex++) {
      const x = heap.getX(vertex), z = heap.getZ(vertex), lump = 1 + 0.3 * Math.sin(x * 9.1 + z * 5.3) * Math.sin(z * 7.7 - x * 3.1);
      heap.setY(vertex, heap.getY(vertex) * lump); heap.setX(vertex, x * (1 + 0.06 * Math.sin(z * 11)));
    }
    spoilShape.computeVertexNormals();
    const spoil = new THREE.InstancedMesh(spoilShape, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1 }), plan.burrows.length);
    plan.burrows.forEach((burrow, index) => {
      quaternion.setFromEuler(euler.set(0, burrow.heading, 0, 'YXZ'));
      matrix.compose(new THREE.Vector3(burrow.x, burrow.y + 0.006, burrow.z), quaternion, new THREE.Vector3(burrow.width / 2, 1, burrow.depth / 2));
      mouths.setMatrixAt(index, matrix);
      matrix.compose(new THREE.Vector3(burrow.x, burrow.spoil.y - 0.004, burrow.z), quaternion, new THREE.Vector3(burrow.width * 0.6, 0.05 + (index % 3) * 0.012, burrow.depth * 0.55));
      spoil.setMatrixAt(index, matrix);
      spoil.setColorAt(index, colour.set('#5a523f').multiplyScalar(0.8 + (index % 5) * 0.06));
    });
    mouths.renderOrder = 0.5; mouths.name = 'Crayfish burrows'; mouths.receiveShadow = true; group.add(mouths);
    spoil.receiveShadow = true; spoil.name = 'Burrow spoil'; group.add(spoil);
  }
  for (const log of plan.logs) {
    const tree = createLog(log.site); tree.name = 'Fallen tree in the lake'; group.add(tree);
    if (log.roots.length) { const roots = createDriftwood(log.roots, lakeLevel, new THREE.Color(0.8, 0.7, 0.6)); roots.name = 'Torn-up roots'; group.add(roots); }
  }
  for (const snag of plan.snags) {
    const shade = 0.82 + (snag.tint % 17) / 17 * 0.25, warm = (snag.tint % 7) / 7 * 0.12;
    const wood = createDriftwood(snag.limbs, lakeLevel, new THREE.Color(shade, shade * (1 - warm * 0.4), shade * (1 - warm))); wood.name = 'Snag'; group.add(wood);
  }
  for (const branch of plan.branches) { const wood = createBranch(branch.points, branch.radii, branch.forks, 0.8); wood.name = 'Washed-up branch'; group.add(wood); }
  return group;
}
