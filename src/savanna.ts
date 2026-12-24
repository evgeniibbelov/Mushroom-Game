/**
 * The African savanna: a 300 m wide rectangle east of the desert and the mountain, as tall as the original map (forest, lake, mountain and desert). It is pure geometry, so terrain, plants,
 * animals and the maps can all consult it. Its west edge is not a line: dunes give way to dry grass across a winding belt, and the desert's own
 * sand fades out under `savannaAmount`.
 */
/** The desert's east edge (`desert.x1`), repeated here because `desert.ts` itself consults `savannaAmount`. */
export const desertEast = 326;
export const savanna = { x0: desertEast, x1: desertEast + 300, z0: -326, z1: 108 };

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (value: number, from: number, to: number) => { const t = clamp01((value - from) / (to - from)); return t * t * (3 - 2 * t); };

/** True inside the savanna's playable rectangle, `margin` metres from its outer (world-edge) sides. The west side is shared with the desert. */
export function inSavannaRect(x: number, z: number, margin = 0): boolean {
  return x >= savanna.x0 && x <= savanna.x1 - margin && z >= savanna.z0 + margin && z <= savanna.z1 - margin;
}

/** True where the savanna's ground shows at all: its rectangle plus the winding belt of ground that reaches west into the desert. */
export function inSavannaZone(x: number, z: number): boolean {
  return x >= savanna.x0 - 44 && x <= savanna.x1 + 30 && z >= savanna.z0 - 30 && z <= savanna.z1 + 30;
}

/** 0 on the desert's dunes, 1 on open savanna: the border winds in bays and tongues over a belt about 70 m deep, east of the desert and the mountain. */
export function savannaAmount(x: number, z: number): number {
  const warpedX = x + Math.sin(z * 0.031 + 1.1) * 17 + Math.sin(z * 0.083 + 0.3) * 9 + Math.sin(z * 0.21 + 2.4) * 3.5;
  // The belt lies wholly east of the desert's edge (the warp swings it about 30 m either way), so the desert and the mountain's foot keep their full size.
  return smooth(warpedX, desertEast + 26, desertEast + 96);
}

/** Water holes and the shallow dry river bed that links them; the savanna's lakes (with crocodiles) lie in these hollows. */
export const waterholes = [
  { x: savanna.x0 + 205, z: savanna.z0 + 266, rx: 34, rz: 24, tilt: 0.35 },
  { x: savanna.x0 + 105, z: savanna.z0 + 116, rx: 17, rz: 12, tilt: -0.5 },
] as const;
/** The termite mound field: a patch of open, bare ground that is thick with mounds. */
export const termiteField = { x: savanna.x0 + 120, z: savanna.z0 + 346, radius: 34 };

/** Field value of a water hole's oval: below 1 inside the shore, 1 on it. */
export function holeField(x: number, z: number, hole: { x: number; z: number; rx: number; rz: number; tilt: number }): number {
  const dx = x - hole.x, dz = z - hole.z, cos = Math.cos(hole.tilt), sin = Math.sin(hole.tilt);
  const u = (dx * cos + dz * sin) / hole.rx, v = (-dx * sin + dz * cos) / hole.rz;
  // The shore wobbles so the lakes are not neat ellipses.
  const angle = Math.atan2(v, u), wobble = 1 + Math.sin(angle * 3 + hole.x) * 0.09 + Math.sin(angle * 7 + 1) * 0.04;
  return Math.hypot(u, v) / wobble;
}
/** Surface of every water hole, in metres above the flat (the hollows are dug below it, so the shore is where the ground crosses it). */
export const waterLevel = -1;

/** Height of the savanna's ground in metres above the flat: long low swells and the hollows of the water holes. */
export function savannaRelief(x: number, z: number): number {
  const swell = Math.sin(x * 0.019 + 0.6) * Math.cos(z * 0.023 - 0.4) * 1.5 + Math.sin((x + z) * 0.041) * 0.7 + Math.sin(x * 0.09) * Math.sin(z * 0.077) * 0.25;
  let height = swell;
  for (const hole of waterholes) {
    const field = holeField(x, z, hole);
    if (field >= 2.2) continue;
    // Inside the shore (field < 1) the bed falls away from the waterline to a metre and a half below it; outside it the bank rises into the swells.
    const bed = field < 1 ? waterLevel - 1.5 * (1 - field * field) : waterLevel + (field - 1) * 0.35;
    height += (bed - height) * (1 - smooth(field, 0.9, 2.2));
  }
  return height;
}

/** How dry and bare the ground is (0 = thick grass, 1 = red bare earth): bare round the water holes and on the termite field. */
export function savannaBare(x: number, z: number): number {
  let bare = 0;
  for (const hole of waterholes) bare = Math.max(bare, 1 - smooth(holeField(x, z, hole), 1.05, 1.9));
  bare = Math.max(bare, (1 - smooth(Math.hypot(x - termiteField.x, z - termiteField.z), termiteField.radius * 0.5, termiteField.radius * 1.3)) * 0.8);
  return bare;
}

/** Metres from the waterline of the nearest water hole (negative inside it). */
export function shoreMetres(x: number, z: number): number {
  let least = Infinity;
  for (const hole of waterholes) least = Math.min(least, (holeField(x, z, hole) - 1) * Math.min(hole.rx, hole.rz));
  return least;
}
/** 0..1: the clay of the lake banks and beds: 1 in the water and out to about 5 m from it, fading out by about 20 m. */
export function savannaClay(x: number, z: number): number { return 1 - smooth(shoreMetres(x, z), 5, 20); }
/** `clay` is the reddish-brown clay of the banks, `greyClay` the grey-brown clay in patches, `crackedClay` the pale dried and cracked mud, `wetClay` the dark wet mud at the waterline and on the bed. */
// The grass is green-gold, as a savanna is for most of the year; the dry patches keep the straw colour.
export const savannaColors = { grass: '#aab15c', dry: '#c0ad60', soil: '#b9794d', bare: '#c79c6a', clay: '#b27c56', greyClay: '#9a8672', crackedClay: '#c7ab86', wetClay: '#6b4f3e' };

/** A cheap deterministic 0..1 hash of a point. */
export function savannaHash(x: number, z: number): number {
  const value = Math.sin(x * 91.7 + z * 173.3 + 11.1) * 43758.5453;
  return value - Math.floor(value);
}
