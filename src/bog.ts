/** A small raised bog in the western woods: shallow peat basin, mossy hummocks and a few dark pools. Pure geometry, so terrain, trees and berries can all consult it. */
export const bog = { x: -50, z: -14, rx: 15, rz: 11 };

/** Normalised distance from the bog centre with a wobbling outline: 1 at the edge, below 1 inside. */
export function bogField(x: number, z: number): number {
  const dx = x - bog.x, dz = z - bog.z, angle = Math.atan2(dz, dx);
  return Math.hypot(dx / bog.rx, dz / bog.rz) / (1 + Math.sin(angle * 3 + 0.4) * 0.13 + Math.sin(angle * 5 + 2) * 0.07);
}
export function inBog(x: number, z: number, margin = 0): boolean { return bogField(x, z) < 1 + margin / Math.min(bog.rx, bog.rz); }

function sequence(seed: number): () => number {
  let state = seed >>> 0;
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
}

export interface Hummock { x: number; z: number; radius: number; height: number }
/** One rounded part of a pool; a pool is a few of them run together, so it bends, narrows and bulges like real bog water. */
export interface Lobe { x: number; z: number; rx: number; rz: number; angle: number }
export interface Pool { x: number; z: number; lobes: Lobe[] }

const random = sequence(20260);
/** A pool whose lobes follow a bent axis from its centre: `steps` are [along, across, rx, rz] in metres, relative to the axis heading. */
function pool(x: number, z: number, heading: number, bend: number, steps: [number, number, number, number][]): Pool {
  // The water stands a little inside each lobe's outline, so the lobes are drawn this much larger than the open water they make.
  const grow = 1.3;
  const lobes = steps.map(([along, across, rx, rz]) => {
    const turn = heading + bend * along * grow, cos = Math.cos(turn), sin = Math.sin(turn);
    return { x: x + (along * cos - across * sin) * grow, z: z + (along * sin + across * cos) * grow, rx: rx * grow, rz: rz * grow, angle: turn };
  });
  return { x, z, lobes };
}
/** Pools first, then hummocks that keep clear of them: two long, crooked pools, a kidney-shaped one, and two small bog windows. */
export const pools: Pool[] = [
  pool(bog.x - 4.5, bog.z + 1.5, 0.45, 0.16, [[0, 0, 2.4, 1.6], [-2.3, -0.3, 1.5, 1.0], [2.4, 0.5, 1.7, 1.1], [4.1, 1.4, 1.0, 0.7], [-3.9, 0.4, 0.8, 0.55]]),
  pool(bog.x + 4.8, bog.z - 2.6, -0.55, -0.22, [[0, 0, 2.0, 1.4], [2.1, 0.6, 1.4, 1.0], [-1.9, -0.5, 1.3, 0.85], [3.6, 1.6, 0.8, 0.55]]),
  pool(bog.x + 0.5, bog.z + 5.2, 0.15, 0.4, [[0, 0, 1.5, 1.2], [1.3, -0.7, 1.0, 0.8], [-1.2, 0.5, 1.1, 0.75]]),
  pool(bog.x + 7.5, bog.z + 3.8, 1.1, 0, [[0, 0, 0.9, 0.65], [0.7, 0.3, 0.55, 0.4]]),
  pool(bog.x - 7.6, bog.z - 4.2, -0.3, 0, [[0, 0, 0.75, 0.6], [-0.6, 0.35, 0.5, 0.4]]),
];

function hash(x: number, z: number): number {
  const value = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return value - Math.floor(value);
}
/** Smooth value noise in 0..1. */
function valueNoise(x: number, z: number): number {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const top = hash(ix, iz) + (hash(ix + 1, iz) - hash(ix, iz)) * u, bottom = hash(ix, iz + 1) + (hash(ix + 1, iz + 1) - hash(ix, iz + 1)) * u;
  return top + (bottom - top) * v;
}
/** How much the shoreline is pushed out (negative) or pulled in (positive) at a point: broad bays and points, then small ragged notches. */
function shoreWobble(x: number, z: number): number {
  return (valueNoise(x * 0.32 + 7, z * 0.32 - 3) - 0.5) * 0.3 + (valueNoise(x * 1.05 - 11, z * 1.05 + 5) - 0.5) * 0.16 + (valueNoise(x * 2.7 + 2, z * 2.7 + 9) - 0.5) * 0.08;
}
const lobeBlend = 0.16;
/** Normalised distance to the nearest pool, with a ragged shoreline: below about 0.85 is open water, 1.25 is the outer edge of its hollow. */
export function poolField(x: number, z: number): number {
  let best = Infinity;
  for (const { lobes } of pools) {
    // A soft union: where two lobes meet, the water fills the waist between them instead of pinching.
    let sum = 0;
    for (const lobe of lobes) {
      const dx = x - lobe.x, dz = z - lobe.z, cos = Math.cos(lobe.angle), sin = Math.sin(lobe.angle);
      sum += Math.exp(-Math.hypot((dx * cos + dz * sin) / lobe.rx, (-dx * sin + dz * cos) / lobe.rz) / lobeBlend);
    }
    if (sum > 0) best = Math.min(best, -lobeBlend * Math.log(sum));
  }
  return best === Infinity ? 99 : best * (1 + shoreWobble(x, z));
}
/** Sedge tussocks standing in the shallows of the pools: small islands each topped by a clump of sedge. */
export const tussocks: Hummock[] = [];
{
  const tussockRandom = sequence(9137);
  for (let attempt = 0; attempt < 900 && tussocks.length < 22; attempt++) {
    const x = bog.x + (tussockRandom() * 2 - 1) * bog.rx, z = bog.z + (tussockRandom() * 2 - 1) * bog.rz, field = poolField(x, z);
    if (field < 0.45 || field > 0.8) continue;
    if (tussocks.some(other => Math.hypot(other.x - x, other.z - z) < 0.9)) continue;
    tussocks.push({ x, z, radius: 0.22 + tussockRandom() * 0.16, height: 0.2 + tussockRandom() * 0.1 });
  }
}
export const hummocks: Hummock[] = [];
for (let attempt = 0; attempt < 600 && hummocks.length < 26; attempt++) {
  const x = bog.x + (random() * 2 - 1) * bog.rx * 0.85, z = bog.z + (random() * 2 - 1) * bog.rz * 0.85;
  const radius = 0.7 + random() * 0.7;
  if (bogField(x, z) > 0.8 || poolField(x, z) < 1.25 + radius / 2.4) continue;
  if (hummocks.some(other => Math.hypot(other.x - x, other.z - z) < other.radius + radius + 0.5)) continue;
  hummocks.push({ x, z, radius, height: 0.28 + random() * 0.24 });
}

/** How strongly the bog shapes the ground at a point: 1 inside, easing to 0 beyond the rim. */
export function bogBlend(x: number, z: number): number {
  const field = bogField(x, z);
  return field >= 1.5 ? 0 : 1 - smooth(field, 0.85, 1.5);
}
function smooth(value: number, from: number, to: number): number {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/** Moss-mound height at a point, in metres above the basin floor. */
export function hummockHeight(x: number, z: number): number {
  return mounds(hummocks, x, z);
}
/** Height of the sedge tussocks in the pools at a point. */
export function tussockHeight(x: number, z: number): number {
  return mounds(tussocks, x, z);
}
function mounds(list: Hummock[], x: number, z: number): number {
  let height = 0;
  for (const hummock of list) {
    const distance = Math.hypot(x - hummock.x, z - hummock.z);
    if (distance < hummock.radius * 2.2) height += hummock.height * Math.exp(-((distance / hummock.radius) ** 2));
  }
  return height;
}
/** Low, uneven relief of the peat between the mounds, so the water's edge wanders instead of following one smooth contour. */
function peatRelief(x: number, z: number): number {
  return (valueNoise(x * 0.9 + 3, z * 0.9 - 8) - 0.5) * 0.07 + (valueNoise(x * 2.4 - 5, z * 2.4 + 1) - 0.5) * 0.035;
}

/** Height change the bog adds to the natural ground, given the ground height at the bog centre. */
export function bogOffset(x: number, z: number, naturalHere: number, naturalCentre: number): number {
  const blend = bogBlend(x, z);
  if (blend <= 0) return 0;
  const flatten = (naturalCentre - 0.12 - naturalHere) * blend;
  const pool = poolField(x, z);
  const dip = pool < 1.25 ? 0.3 * (1 - smooth(pool, 0.2, 1.25)) : 0;
  return flatten + (hummockHeight(x, z) + tussockHeight(x, z) + peatRelief(x, z)) * blend - dip * blend;
}

/** Water surface in the bog's pools relative to the basin floor. */
export const poolLevel = -0.1;
