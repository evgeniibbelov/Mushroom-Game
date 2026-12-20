import { mountain } from './mountain';
import { basin, basinInside } from './lake';
import { savannaAmount } from './savanna';
import { steppeSouthZ } from './east-belts';

/**
 * The steppe: the open plain that fills the north of the world between the lake basin and the mountain's north-east foot, so the world is not a
 * disc with a bite out of its corner. Its south edge lies on the mountain's own east-west axis, where the disc already covers the ground; its
 * other edges are the world's edge. Its west end tucks in behind the basin's rounded north-east corner.
 */
const reach = mountain.radius * 1.12;
export const steppe = { x0: basin.x1 - basin.corner, x1: 326 + 70, z0: mountain.z - reach, z1: mountain.z + 35 };
/** The strip between the steppe and the desert, east of the mountain, that lies in no other rectangle: the forest runs on over it. */
export const woodsGap = { x0: mountain.x, x1: 326, z0: steppe.z1, z1: -108 };
export function inWoodsGap(x: number, z: number, margin = 0): boolean {
  return x >= woodsGap.x0 + margin && x <= woodsGap.x1 - margin && z >= woodsGap.z0 + margin && z <= woodsGap.z1 - margin;
}

/** True inside the steppe rectangle, `margin` metres from its outer (world-edge) sides. */
export function inSteppe(x: number, z: number, margin = 0): boolean {
  return x >= steppe.x0 && x <= steppe.x1 - margin && z >= steppe.z0 + margin && z <= steppe.z1;
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
export const smoothstep = (value: number, from: number, to: number) => { const t = clamp01((value - from) / (to - from)); return t * t * (3 - 2 * t); };

/** Where the mountain's forest ends (metres from its centre) and the basin's woods end (x). */
export const mountainForestEdge = mountain.radius * 0.92;
export const basinForestEdge = basin.x1 - 1;
/** The east edge of the basin's woods as a winding line (x for a given z), so the forest meets the plain in bays and tongues, not a ruler line. */
export function basinEdgeX(z: number): number {
  return basinForestEdge + Math.sin(z * 0.045 + 0.7) * 11 + Math.sin(z * 0.113 + 2.1) * 6 + Math.sin(z * 0.29 + 4.2) * 2.5;
}

/** Metres out from the nearest forest edge, mountain foot or the basin's east woods: negative inside the forest, positive on the open plain. */
export function plainDepth(x: number, z: number): number {
  const fromMountain = Math.hypot(x - mountain.x, z - mountain.z) - mountainForestEdge;
  const fromWoods = x > mountain.x ? steppeSouthZ(x) - z : Infinity;
  return Math.min(z < mountain.z - 60 ? Math.min(fromMountain, x - basinEdgeX(z)) : fromMountain, fromWoods);
}

/** How much of the mountain forest's outer band survives: thins toward the north, where it gives way to the plain. */
export function mountainForestKeep(x: number, z: number): number {
  const r = Math.hypot(x - mountain.x, z - mountain.z), north = smoothstep(mountain.z - z, 0, 80);
  return 1 - 0.88 * north * smoothstep(r, mountain.radius * 0.6, mountainForestEdge);
}

/** How much of the basin's east woods survive near its east edge, along the stretch that opens onto the plain. */
export function basinForestKeep(x: number, z: number): number {
  return 1 - 0.8 * smoothstep(x, 6, basinForestEdge) * smoothstep(-z, 235, 262);
}

/** Tree density on the plain: full at the forest edge, gone 40 m out. */
export function plainTreeKeep(u: number): number { return u <= 0 ? 1 : 1 - smoothstep(u, 0, 40); }
/** Tall scrub (hazel, blackthorn): thickest just beyond the trees, thinning out over the next fifty metres. */
export function tallScrubKeep(u: number): number { return smoothstep(u, -8, 4) * (1 - smoothstep(u, 18, 55)); }
/** Low scrub: starts among the tall shrubs and carries on well out onto the grass. */
export function lowScrubKeep(u: number): number { return smoothstep(u, 12, 30) * (1 - smoothstep(u, 55, 100)); }
/** Steppe grass: the plain is bare of it only right under the trees. */
export function plainGrassKeep(u: number): number { return smoothstep(u, -4, 24); }

/** 0 in the woods, easing to 1 out on the plain, so the steppe tint fades in from the forest edge and from the lake side. */
export function steppeAmount(x: number, z: number): number {
  if (!inSteppe(x, z, -16) || (basinInside(x, z) > 0 && x < basinEdgeX(z))) return 0;
  return smoothstep(plainDepth(x, z), 2, 48) * (1 - savannaAmount(x, z));
}

/** Dry golden-green of steppe grass. */
export const steppeGrass = '#c9c985';
