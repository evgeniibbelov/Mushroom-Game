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
export interface Pool { x: number; z: number; rx: number; rz: number; angle: number }

const random = sequence(20260);
/** Pools first, then hummocks that keep clear of them. */
export const pools: Pool[] = [
  { x: bog.x - 4.5, z: bog.z + 1.5, rx: 3.0, rz: 2.0, angle: 0.4 },
  { x: bog.x + 4.8, z: bog.z - 2.6, rx: 2.6, rz: 1.7, angle: -0.5 },
  { x: bog.x + 0.5, z: bog.z + 5.2, rx: 2.0, rz: 1.5, angle: 0.1 },
];
export function poolField(x: number, z: number): number {
  let best = Infinity;
  for (const pool of pools) {
    const dx = x - pool.x, dz = z - pool.z, cos = Math.cos(pool.angle), sin = Math.sin(pool.angle);
    best = Math.min(best, Math.hypot((dx * cos + dz * sin) / pool.rx, (-dx * sin + dz * cos) / pool.rz));
  }
  return best;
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
  let height = 0;
  for (const hummock of hummocks) {
    const distance = Math.hypot(x - hummock.x, z - hummock.z);
    if (distance < hummock.radius * 2.2) height += hummock.height * Math.exp(-((distance / hummock.radius) ** 2));
  }
  return height;
}

/** Height change the bog adds to the natural ground, given the ground height at the bog centre. */
export function bogOffset(x: number, z: number, naturalHere: number, naturalCentre: number): number {
  const blend = bogBlend(x, z);
  if (blend <= 0) return 0;
  const flatten = (naturalCentre - 0.12 - naturalHere) * blend;
  const pool = poolField(x, z);
  const dip = pool < 1.25 ? 0.3 * (1 - smooth(pool, 0.2, 1.25)) : 0;
  return flatten + hummockHeight(x, z) * blend - dip * blend;
}

/** Water surface in the bog's pools relative to the basin floor. */
export const poolLevel = -0.1;
