import * as THREE from 'three';
import { noise } from './mountain';

/**
 * The lake basin in the north-west: the ground left of the mountain and north of the forest square. A big lake fills most of it,
 * ringed by a sand beach, then meadow fringe and forest, and wooded hills that rise toward the west and north edges.
 * Pure geometry (no scene objects), so terrain, trees, animals, fish and the maps can all consult it.
 */
export const basin = { x0: -108, x1: 45, z0: -322, z1: -62, corner: 38 };
/** The lake: an ellipse with a wobbling outline. */
export const lake = { x: -31, z: -216, rx: 43, rz: 71 };
/** Height of the still surface above the world's zero. */
export const lakeLevel = -3.9;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (value: number, from: number, to: number) => { const t = clamp01((value - from) / (to - from)); return t * t * (3 - 2 * t); };

/** Metres from the basin's edge, positive inside. The south end is open to the forest square, so only the north corners are rounded. */
export function basinInside(x: number, z: number): number {
  const centreX = (basin.x0 + basin.x1) / 2, centreZ = (basin.z0 + basin.z1) / 2, halfX = (basin.x1 - basin.x0) / 2, halfZ = (basin.z1 - basin.z0) / 2;
  const qx = Math.abs(x - centreX) - (halfX - basin.corner), qz = Math.abs(z - centreZ) - (halfZ - basin.corner);
  return basin.corner - (Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0));
}
/** True inside the basin, `margin` metres from its edge (a negative margin looks beyond the edge). */
export function inBasin(x: number, z: number, margin = 0): boolean { return basinInside(x, z) >= margin; }
/** The nearest point inside the basin, `margin` metres from its edge. */
export function clampToBasin(x: number, z: number, margin = 0): { x: number; z: number } {
  if (inBasin(x, z, margin)) return { x, z };
  let low = 0, high = 1;
  // Walk from the point toward the basin's centre until it is inside: the basin is convex, so one crossing exists.
  const centreX = (basin.x0 + basin.x1) / 2, centreZ = (basin.z0 + basin.z1) / 2;
  for (let step = 0; step < 24; step++) { const mid = (low + high) / 2; if (inBasin(x + (centreX - x) * mid, z + (centreZ - z) * mid, margin)) high = mid; else low = mid; }
  return { x: x + (centreX - x) * high, z: z + (centreZ - z) * high };
}

/** Distance from the lake's centre to its shore in a direction: an ellipse with a wobble, so the outline is not a regular oval. */
export function shoreRadius(angle: number): number {
  const cos = Math.cos(angle), sin = Math.sin(angle), ellipse = lake.rx * lake.rz / Math.hypot(lake.rz * cos, lake.rx * sin);
  // A bay where the river arrives: the lake reaches up the river's last stretch, so the two waters join instead of a beach lying between them.
  const bay = 20 * Math.exp(-(((angle - 0.97) / 0.13) ** 2));
  return ellipse * (1 + 0.07 * Math.sin(angle * 3 + 0.8) + 0.05 * Math.sin(angle * 5 + 2.1) + 0.025 * Math.sin(angle * 9 + 0.3)) + bay;
}
/** Metres from the shoreline: negative in the water, positive on land. */
export function shoreDistance(x: number, z: number): number {
  const dx = x - lake.x, dz = z - lake.z;
  if (Math.abs(dx) > lake.rx * 1.3 + 60 || Math.abs(dz) > lake.rz * 1.3 + 60) return 999;
  return Math.hypot(dx, dz) - shoreRadius(Math.atan2(dz, dx));
}
export function inLake(x: number, z: number): boolean { return shoreDistance(x, z) < 0; }

/** Depth of the lake bed below the surface at `inside` metres from the shore: a wading shelf, then a steeper drop to the deep middle. */
export function bedDepth(inside: number): number {
  return 0.5 * smooth(inside, 0, 7) + 3.4 * smooth(inside, 5, 34);
}
/** How deep a walker would stand in the lake at a point, in metres. */
export function lakeWaterDepth(x: number, z: number): number {
  const distance = shoreDistance(x, z);
  return distance < 0 ? bedDepth(-distance) : 0;
}
/** A walker wades the shallows but not the deep: beyond this depth the lake is a wall. */
export const wadingDepth = 0.9;
export function blocksWalker(x: number, z: number): boolean { return lakeWaterDepth(x, z) > wadingDepth && !onPier(x, z, 0.35); }

/** Height of the sloped hills above the rolling ground: they rise toward the basin's west and north edges, behind the beach and the forest fringe. */
export function hillRise(x: number, z: number): number {
  if (x > 60 || z > -96) return 0;
  const west = 1 - smooth(x - basin.x0, 4, 70), north = (1 - smooth(z - basin.z0, 4, 70)) * (1 - smooth(x, -20, 44));
  // The hills' south end, facing the forest square, is a ragged front of spurs and bays, not one even ramp across the basin.
  const front = z + 14 * Math.sin(x * 0.047 + 1.2) + 9 * noise(x * 0.05 + 2, z * 0.05 - 6);
  const weight = 1 - (1 - west) * (1 - north), south = (1 - smooth(front, -172, -116)) * (1 - smooth(z, -124, -102));
  if (weight <= 0 || south <= 0) return 0;
  const shore = shoreDistance(x, z), away = shore > 900 ? 1 : smooth(shore, 9, 44);
  const height = 21 * (0.72 + 0.28 * noise(x * 0.035 + 3, z * 0.035)) + 2.6 * noise(x * 0.13, z * 0.13 + 4);
  return Math.max(0, height) * weight * south * away;
}

/** The ground around the lake: the shore slopes under the water, a beach climbs out of it, and the rolling forest ground takes over a few dozen metres inland. */
export function lakeGround(x: number, z: number, natural: number): number {
  // The hills run on past the west and north walls, under the land beyond the world's edge.
  if (x > 64 || z > -90 || x < -210 || z < -425) return natural;
  const distance = shoreDistance(x, z);
  let height = natural;
  if (distance < 0) height = lakeLevel - bedDepth(-distance);
  else if (distance < 44) {
    const beach = distance < 8 ? 0.11 * distance : 0.88 + 0.24 * (distance - 8);
    height = natural + (lakeLevel + beach - natural) * (1 - smooth(distance, 7, 44));
  }
  return height + hillRise(x, z);
}

/** How much of the ground is beach sand: all of it near the waterline, fading out across the first dozen metres inland and under the shallows. */
export function beachAmount(x: number, z: number): number {
  const distance = shoreDistance(x, z);
  if (distance > 14) return 0;
  const ragged = noise(x * 0.22 + 7, z * 0.22) * 1.4;
  return distance < 0 ? 1 - 0.35 * smooth(-distance, 3, 14) : 1 - smooth(distance + ragged, 5.5, 11.5);
}
/** 0 in the water and on the beach, rising to 1 on a grassy fringe just behind the sand where reeds and sedge grow. */
export function fringeAmount(x: number, z: number): number {
  const distance = shoreDistance(x, z);
  return distance < 8 || distance > 22 ? 0 : smooth(distance, 8, 12) * (1 - smooth(distance, 17, 22));
}
/** How bare and rocky the hills are: 0 on the wooded lower slopes, 1 on their crowns. */
export function hillRock(x: number, z: number): number { return smooth(hillRise(x, z), 15, 23); }

// ---------------------------------------------------------------------------------------------------------------------------------
// The way to the water: a path from the forest trail, a wooden pier, and a rowing boat tied up beside it.

/** The point where the lake's south shore crosses the line through its centre. */
const southShoreZ = (() => { for (let z = lake.z + 10; z < lake.z + 140; z += 0.25) if (shoreDistance(lake.x, z) >= 0) return z; return lake.z + 70; })();
/** The pier runs north from the beach into the water along x = pier.x: its root stands on dry sand, its tip over about a metre of water. */
export const pier = { x: lake.x, rootZ: southShoreZ + 6.5, tipZ: southShoreZ - 13.5, half: 0.95, deckY: lakeLevel + 0.72 };
/** True on the pier's deck (or within `margin` metres of it). */
export function onPier(x: number, z: number, margin = 0): boolean {
  return Math.abs(x - pier.x) <= pier.half + margin && z >= pier.tipZ - margin && z <= pier.rootZ + margin;
}
/** Where the rowing boat lies when it is moored: alongside the pier, a little back from its tip, its bow pointing north. */
export const berth = { x: pier.x + 2.55, z: pier.tipZ + 4.2, heading: 0 };

/** The footpath from the forest trail's northern stretch to the pier. */
export const lakePath = new THREE.CatmullRomCurve3([
  new THREE.Vector3(-28, 0, -76), new THREE.Vector3(-33, 0, -90), new THREE.Vector3(-29, 0, -104),
  new THREE.Vector3(-34, 0, -118), new THREE.Vector3(-30, 0, -130), new THREE.Vector3(pier.x, 0, pier.rootZ + 0.5),
], false, 'catmullrom', 0.4);
const lakePathSamples = lakePath.getPoints(160);
/** Metres from the lake path's centre line. */
export function lakePathDistance(x: number, z: number): number {
  if (z > -70 || z < -150 || x > 0 || x < -60) return Infinity;
  let nearest = Infinity;
  for (const point of lakePathSamples) nearest = Math.min(nearest, (point.x - x) ** 2 + (point.z - z) ** 2);
  return Math.sqrt(nearest);
}
