import { mountain } from './mountain';
import { savannaAmount } from './savanna';
import { desertNorthZ } from './east-belts';

/**
 * The desert in the south-east of the world: a sandy plain of barkhan dunes east of the forest square and south of the mountain.
 * Pure geometry (no scene objects), so terrain, plants, animals and the maps can all consult it.
 */
export const desert = { x0: 108, x1: 326, z0: -108, z1: 108 };

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (value: number, from: number, to: number) => { const t = clamp01((value - from) / (to - from)); return t * t * (3 - 2 * t); };

/** True inside the desert's playable rectangle, `margin` metres from its edge. */
export function inDesertRect(x: number, z: number, margin = 0): boolean {
  // The west edge is shared with the forest square, so only the other three edges are the world's edge.
  return x >= desert.x0 && x <= desert.x1 - margin && z >= desert.z0 + margin && z <= desert.z1 - margin;
}

/**
 * How much of the ground is desert at a point: 0 in the forest, 1 on the open sand, easing over a belt of about 40 m both from the forest in
 * the west and from the foot of the mountain in the north.
 */
export function desertAmount(x: number, z: number): number {
  // The forest edge winds: bays of sand reach into the woods and tongues of forest run out into the dunes, so there is no ruler line.
  const warpedX = x + Math.sin(z * 0.037 + 0.5) * 15 + Math.sin(z * 0.091 + 2.2) * 8 + Math.sin(z * 0.23 + 1) * 3;
  const fromForest = smooth(warpedX, 66, 138);
  const angle = Math.atan2(z - mountain.z, x - mountain.x), wobble = Math.sin(angle * 5 + 1) * 8 + Math.sin(angle * 11 + 0.4) * 3.5;
  const fromMountain = smooth(Math.hypot(x - mountain.x, z - mountain.z) + wobble, mountain.radius * 1.0, mountain.radius * 1.34);
  // East of the mountain the dunes stop at a winding line: north of it the mountain's forest runs on out to the savanna.
  const fromNorth = smooth(z - desertNorthZ(x), -22, 10);
  return fromForest * fromMountain * fromNorth * (1 - savannaAmount(x, z));
}

/** A cheap deterministic 0..1 hash of a point, used to thin out forest plants over the transition belt. */
export function scatterHash(x: number, z: number): number {
  const value = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

/** True where a forest plant may stand (trees pass a high strictness so they give out first, then shrubs, then grass): its chance falls to nothing as the ground turns to sand. */
export function forestAllowed(x: number, z: number, strictness = 1.15): boolean {
  const amount = desertAmount(x, z);
  return amount <= 0 || scatterHash(x, z) >= amount * strictness;
}

/** The wind blows toward the south-east; barkhan horns trail downwind. */
const windAngle = Math.atan2(0.45, 0.9);
const windCos = Math.cos(windAngle), windSin = Math.sin(windAngle);
const duneCell = 52;

function cellHash(ix: number, iz: number, salt: number): number {
  const value = Math.sin(ix * 12.9898 + iz * 78.233 + salt * 37.719) * 43758.5453;
  return value - Math.floor(value);
}

export interface Barkhan { x: number; z: number; height: number; width: number; length: number; wind: number }

/** The barkhan whose centre lies in a grid cell: a crescent, gentle on the windward side and steep on the slip face. */
export function barkhanInCell(ix: number, iz: number): Barkhan {
  const height = 2.4 + cellHash(ix, iz, 3) * 3.4;
  const width = 9 + cellHash(ix, iz, 4) * 8 + height * 1.4;
  return {
    x: (ix + 0.2 + cellHash(ix, iz, 1) * 0.6) * duneCell, z: (iz + 0.2 + cellHash(ix, iz, 2) * 0.6) * duneCell,
    height, width, length: width * 0.75, wind: windAngle + (cellHash(ix, iz, 5) - 0.5) * 0.45,
  };
}

/** Sand dune height over the plain, in metres (0 or more): crescent barkhans, soft swells and fine wind ripples. */
export function duneHeight(x: number, z: number): number {
  const ix0 = Math.floor(x / duneCell), iz0 = Math.floor(z / duneCell);
  let top = 0;
  for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
    const dune = barkhanInCell(ix0 + di, iz0 + dj);
    const dx = x - dune.x, dz = z - dune.z, cos = Math.cos(dune.wind), sin = Math.sin(dune.wind);
    const u = dx * cos + dz * sin, v = -dx * sin + dz * cos, q = v / dune.width;
    if (Math.abs(q) >= 1.3 || Math.abs(u) > dune.width * 2.4) continue;
    // The crest is a curve bowed downwind at the horns; s is the distance from it (positive on the lee side).
    const s = u - (dune.length * q * q - dune.length * 0.3);
    const envelope = smooth(1 - (q / 1.3) ** 2, 0, 0.55);
    const local = dune.height * envelope;
    const profile = s < 0 ? Math.max(0, 1 + s / (local * 6 + 1)) ** 1.4 : Math.max(0, 1 - s / (local * 1.5 + 0.5)) ** 1.25;
    top = Math.max(top, local * profile);
  }
  const along = x * windCos + z * windSin;
  const swell = 0.9 * (Math.sin(x * 0.021 + 1.3) + Math.sin(z * 0.027 + 0.4) + 1.2 * Math.sin((x + z) * 0.013));
  const ripple = 0.035 * Math.sin(along * 2.3 + Math.sin(z * 0.31 + x * 0.17) * 1.6) * smooth(top, 0.2, 1);
  return Math.max(0, top + swell * 0.6 + 1.1 + ripple);
}

/** The sand colours: pale on windward faces and crests, ochre in the hollows. */
export const sandColors = { pale: '#e7d3a1', mid: '#d9bd84', dark: '#c4a56c', gravel: '#b8a68a' };
