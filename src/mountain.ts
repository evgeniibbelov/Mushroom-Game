import * as THREE from 'three';

/**
 * A mountain in the north-east of the forest. Pure geometry (no scene objects), so terrain, trees, berries, animals and the map can all consult it.
 *
 * From the foot up: forest, shrubland, alpine meadow, bare rock, snow. Two trails climb in serpentines (one up the east spur) and join a ring trail that circles
 * the mountain just below the snow line; two lookouts stand on that ring and a short trail climbs through the snow to a third on the summit.
 * Two brooks wind down the flank in long slanting runs, crossing the trails on bridges, and join the big river.
 */
export const mountain = { x: 180, z: -180, radius: 130, height: 300 };
/** How much wider the mountain is than the first version (38 m radius): spawn spreads and trail distances scale with it. */
export const mountainScale = mountain.radius / 38;
export type MountainZone = 'forest' | 'shrub' | 'meadow' | 'rock' | 'snow';

/**
 * Zone limits as fractions of the mountain's height. On the 300 m mountain: forest 0–53 m, shrub 53–101 m, meadow 101–154 m, rock 154–217 m,
 * snow above. The three lower belts are kept thin so the rock and snow, where the highland animals live, get most of the climb.
 */
export const zoneLimits = { forest: 0.177, shrub: 0.336, meadow: 0.513, rock: 0.723 } as const;
const zoneBounds: Record<MountainZone, [number, number]> = {
  forest: [0, zoneLimits.forest], shrub: [zoneLimits.forest, zoneLimits.shrub], meadow: [zoneLimits.shrub, zoneLimits.meadow],
  rock: [zoneLimits.meadow, zoneLimits.rock], snow: [zoneLimits.rock, 1],
};
/** A height fraction `t` of the way through a zone (0 its lower edge, 1 its upper), so callers name places by belt, not by raw fraction. */
export function zoneLevel(zone: MountainZone, t: number): number { const [low, high] = zoneBounds[zone]; return low + (high - low) * t; }

const sine = Math.sin, cosine = Math.cos;
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (value: number, from: number, to: number) => { const t = clamp01((value - from) / (to - from)); return t * t * (3 - 2 * t); };

/** Cheap smooth noise in -1..1. */
export function noise(x: number, z: number): number {
  return (sine(x * 0.31 + sine(z * 0.23) * 1.7) * cosine(z * 0.27 + sine(x * 0.19) * 1.3)
    + 0.5 * sine(x * 0.77 + z * 0.61 + 1.3) * cosine(x * 0.53 - z * 0.71) + 0.25 * sine(x * 1.7 + 2.1) * sine(z * 1.9 + 0.7)) / 1.75;
}

/**
 * The east spur: the whole mountain (every belt, snow included) is drawn out towards the south-east, into the woods between the steppe,
 * the savanna and the desert, so the rock and snow get room on a long, gentler flank. `angle` follows Math.atan2(dz, dx): 0 is east,
 * +90° south. The lobe is centred 30° south of east and falls away faster on its north side, where a tongue of the savanna reaches in;
 * at its tip the foot lies 1.6 times further out than elsewhere, and everywhere it stops about 12 m short of the savanna's plants.
 */
const spur = { angle: 30 * Math.PI / 180, north: 18 * Math.PI / 180, south: 25 * Math.PI / 180, stretch: 0.6 };
export function spurStretch(angle: number): number {
  const offset = Math.atan2(sine(angle - spur.angle), cosine(angle - spur.angle)), u = Math.abs(offset) / (offset < 0 ? spur.north : spur.south);
  if (u >= 1) return 1;
  const v = 1 - u * u;
  return 1 + spur.stretch * v * v * (1 + 2 * u * u);
}
/** Distance from the summit in "round mountain" metres: the east spur is divided out, so `spurDistance < mountain.radius` traces the spur's foot. */
export function spurDistance(x: number, z: number): number { const dx = x - mountain.x, dz = z - mountain.z; return Math.hypot(dx, dz) / spurStretch(Math.atan2(dz, dx)); }

/** Outline wobble: the mountain is not a circular cone, and it runs out into the east spur. */
export function wobble(angle: number): number { return (1 + 0.05 * sine(angle * 3 + 1) + 0.03 * sine(angle * 5 + 2)) * spurStretch(angle); }

/**
 * Radius (from the summit) → height, through control points given as fractions of the radius and of the height. The points sit on the zone
 * limits, so each belt has a chosen width: snow r 0–43 m, rock 43–67 m (wide, so the highland animals have room), meadow 67–86 m,
 * shrub 86–104 m, forest 104–130 m, with a rounded summit and a foot that eases out into the plain.
 */
const knots: [number, number][] = ([
  [0, 1], [0.154, 0.94], [0.331, zoneLimits.rock], [0.515, zoneLimits.meadow], [0.662, zoneLimits.shrub], [0.8, zoneLimits.forest], [0.908, 0.05], [1, 0],
] as [number, number][]).map(([radius, height]) => [radius * mountain.radius, height * mountain.height]);
const slopes = (() => {
  const result: number[] = [], secants = knots.slice(1).map((knot, index) => (knot[1] - knots[index][1]) / (knot[0] - knots[index][0]));
  knots.forEach((_, index) => {
    if (index === 0 || index === knots.length - 1) { result.push(0); return; }
    result.push(secants[index - 1] * secants[index] <= 0 ? 0 : (secants[index - 1] + secants[index]) / 2);
  });
  return result;
})();
export function profile(radius: number): number {
  if (radius <= 0) return knots[0][1];
  if (radius >= mountain.radius) return 0;
  let index = 0; while (radius > knots[index + 1][0]) index++;
  const [r0, h0] = knots[index], [r1, h1] = knots[index + 1], span = r1 - r0, t = (radius - r0) / span;
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * h0 + (t3 - 2 * t2 + t) * span * slopes[index] + (-2 * t3 + 3 * t2) * h1 + (t3 - t2) * span * slopes[index + 1];
}
/** Radius at which the profile reaches `level` (metres above the foot). */
export function radiusAt(level: number): number {
  let low = 0, high = mountain.radius;
  for (let step = 0; step < 40; step++) { const mid = (low + high) / 2; if (profile(mid) > level) low = mid; else high = mid; }
  return (low + high) / 2;
}

/** Radius of the ring trail: on the line where bare rock gives way to snow. */
export const ringRadius = radiusAt(zoneLimits.rock * mountain.height);

/** Distance from the summit measured so the outline wobbles: 1 contour = one radius of the clean profile. */
export function effectiveRadius(x: number, z: number): number {
  const dx = x - mountain.x, dz = z - mountain.z, angle = Math.atan2(dz, dx), radius = Math.hypot(dx, dz) / wobble(angle);
  return radius - fold(angle, radius);
}

/**
 * Folds: ridges and gullies running down every flank, so the mountain is not a smooth cone. Returns how far (in the same units as
 * `effectiveRadius`) the contours are pushed out at this angle and distance: outward on a ridge, inward in a gully. Ridges are sharp-crested
 * and gullies rounded, three sizes are layered, and they meander a little on the way down. The belts follow them, so rock runs down the ridges
 * in tongues and the meadow climbs the gullies. They fade near the summit and ease off at the foot, so the outline stays where it was.
 */
export function fold(angle: number, radius: number): number {
  if (radius <= 0) return 0;
  const ca = cosine(angle), sa = sine(angle);
  // The meander is gentle: contours of different heights must never run together, or the trails on them would collide.
  const bend = angle + 0.06 * noise(radius * 0.03 + 5 + ca * 3, sa * 3 - 1);
  const crest = (count: number, phase: number) => 1 - 2 * Math.abs(sine(bend * count / 2 + phase));
  const shape = 0.5 * crest(9, 0.7) + 0.32 * crest(17, 2.1) + 0.18 * crest(31, 4.4);
  const strength = 0.16 * radius * (1 - 0.7 * smooth(radius, mountain.radius * 0.8, mountain.radius)) * smooth(radius, 4, 30);
  return strength * shape * (0.7 + 0.3 * noise(ca * 4 + 2, sa * 4 + radius * 0.03));
}
export function inMountainArea(x: number, z: number, margin = 0): boolean { return spurDistance(x, z) < mountain.radius * 1.08 + margin; }
/** How strongly the mountain replaces the natural ground: 1 inside, easing to 0 at the foot. */
export function mountainBlend(x: number, z: number): number { return 1 - smooth(effectiveRadius(x, z), mountain.radius * 0.66, mountain.radius); }

/** Height of the mountain over its foot, with rock texture; the natural ground is blended out underneath by the caller. */
/**
 * Terraces: bands of height where the slope is reshaped into a face, a near-level shelf and a cliff above it. The shelf follows the contours,
 * so it bends with the folds. Each terrace is broken into stretches round the mountain (`cover` is the share of the way round it runs) and
 * runs almost unbroken along the east spur, where the flank is longest. `level` and `span` are fractions of the height: one terrace in each
 * lower belt, two wide ledges in the rock (the highland animals' grounds) and a shoulder in the snow below the summit.
 */
const terraces = [
  { level: 0.09, span: 0.08, cover: 0.35, spur: 0.6 },
  { level: 0.25, span: 0.09, cover: 0.4, spur: 0.7 },
  { level: 0.42, span: 0.1, cover: 0.45, spur: 0.85 },
  { level: 0.565, span: 0.1, cover: 0.65, spur: 1 },
  { level: 0.665, span: 0.1, cover: 0.65, spur: 1 },
  { level: 0.84, span: 0.1, cover: 0.3, spur: 1 },
];
const terracePatch = (index: number, angle: number) => { const ca = cosine(angle), sa = sine(angle); return noise(ca * 2.2 + index * 7.3, sa * 2.2 - index * 3.1) * 0.6 + noise(ca * 5 - index, sa * 5 + index * 2) * 0.25; };
/** For each terrace, the patch value above which it is present, read off the noise itself so it runs `cover` of the way round. */
const terraceThresholds = terraces.map((terrace, index) => {
  const values = Array.from({ length: 720 }, (_, step) => terracePatch(index, step / 720 * Math.PI * 2)).sort((a, b) => a - b);
  return values[Math.min(719, Math.floor((1 - terrace.cover) * 720))];
});
/** A terrace's band of height in metres: it starts at `low` and climbs `span` (face below, shelf, cliff above). */
export function terraceBand(index: number): { low: number; span: number } { const terrace = terraces[index]; return { low: (terrace.level - terrace.span / 2) * mountain.height, span: terrace.span * mountain.height }; }
/** How strongly each terrace is present at this angle (0..1). */
export function terraceStrength(index: number, angle: number): number {
  const threshold = terraceThresholds[index], along = smooth(terracePatch(index, angle), threshold - 0.06, threshold + 0.06);
  return Math.max(along, terraces[index].spur * smooth(spurStretch(angle), 1.1, 1.35));
}
/** A height on the clean profile reshaped by the terraces at this angle: a steep face, a shelf rising only gently inward, then a cliff. */
export function terraced(height: number, angle: number): number {
  let result = height;
  terraces.forEach((terrace, index) => {
    const low = (terrace.level - terrace.span / 2) * mountain.height, span = terrace.span * mountain.height, u = (height - low) / span;
    if (u <= 0 || u >= 1) return;
    const strength = terraceStrength(index, angle);
    if (strength <= 0) return;
    const step = 0.42 * smooth(u, 0, 0.12) + 0.06 * smooth(u, 0.12, 0.8) + 0.52 * smooth(u, 0.8, 1);
    result += (low + step * span - height) * strength;
  });
  return result;
}

export function mountainRise(x: number, z: number): number {
  const radius = effectiveRadius(x, z), base = terraced(profile(radius), Math.atan2(z - mountain.z, x - mountain.x));
  if (base <= 0) return 0;
  const level = base / mountain.height;
  const rough = noise(x * 0.45, z * 0.45) * (1.1 + 1.4 * smooth(level, 0.2, 0.6)) + noise(x * 1.3 + 7, z * 1.3) * (0.18 + 0.2 * smooth(level, 0.4, 0.6)) + noise(x * 0.12 - 3, z * 0.12 + 8) * 2.2;
  // Bare rock is broken into ledges and ribs: the slope climbs in stepped benches with steep faces between them, and ridged crests run down the flank.
  const rockBand = smooth(level, 0.5, 0.62) * (1 - smooth(level, 0.9, 0.99));
  const bench = base * 0.7 + noise(x * 0.1 + 9, z * 0.1) * 1.6, fraction = bench - Math.floor(bench);
  const ledge = (Math.floor(bench) + smooth(fraction, 0.7, 1)) / 0.7 - base;
  const rib = (1 - Math.abs(noise(x * 0.33 + 4, z * 0.33 - 2))) ** 3 * 1.7 + (1 - Math.abs(noise(x * 0.8, z * 0.8 + 6))) ** 4 * 0.7;
  return base + rough * smooth(radius, mountain.radius * 0.97, mountain.radius * 0.8) * smooth(radius, 3, 14) + (ledge * 0.4 + rib * 0.8) * rockBand * smooth(radius, mountain.radius * 0.97, mountain.radius * 0.85);
}

/** Zone at a point from its height fraction, with a wobbly border so the bands are not perfect rings. */
export function zoneAt(x: number, z: number): MountainZone | null {
  const radius = effectiveRadius(x, z);
  if (radius >= mountain.radius * 0.97) return null;
  const level = profile(radius) / mountain.height + noise(x * 0.21 + 3, z * 0.21) * 0.035;
  return level < zoneLimits.forest ? 'forest' : level < zoneLimits.shrub ? 'shrub' : level < zoneLimits.meadow ? 'meadow' : level < snowLine(x, z) ? 'rock' : 'snow';
}
/**
 * Height fraction where the snow begins. The shaded north face keeps its snow far down (a snowfield), the sunny south and west flanks stay
 * bare rock almost to the summit, so one side of the mountain is stone and scree and the other is white.
 */
export function snowLine(x: number, z: number): number {
  const angle = Math.atan2(z - mountain.z, x - mountain.x);
  return zoneLimits.rock + 0.1 * sine(angle) + noise(x * 0.12 - 8, z * 0.12) * 0.03;
}
/** The fraction of the mountain's height at a point, 0 at the foot and 1 on the summit. */
export function altitude(x: number, z: number): number { return profile(effectiveRadius(x, z)) / mountain.height; }
export function onMountain(x: number, z: number): boolean { return zoneAt(x, z) !== null; }
/** Patches of ice among the snow: 1 where the snow gives way to blue-grey ice. */
export function iceAt(x: number, z: number): number { return smooth(noise(x * 0.16 + 11, z * 0.16 - 5) + noise(x * 0.5, z * 0.5) * 0.3, 0.2, 0.42); }

// ---------------------------------------------------------------------------------------------------------------------------------
// Trails and brooks: polylines whose heights are fixed once, so the ground can be cut and filled around them.

export interface TrailSample { x: number; z: number; height: number }
export interface MountainTrail { name: string; samples: TrailSample[]; closed: boolean; halfWidth: number; snow?: boolean }
export interface Lookout { name: string; x: number; z: number; yaw: number; height: number; summit: boolean }

type Natural = (x: number, z: number) => number;
/** The ground position (x, z) on the slope at this angle whose clean-profile contour radius is `radius`, folds and spur included. */
export function slopePoint(angle: number, radius: number): { x: number; z: number } { const point = polar(angle, radius); return { x: point.x, z: point.z }; }
/** A point on the slope at this angle whose (folded) contour radius is `radius`: trails and brooks follow the folds instead of cutting through them. */
const polar = (angle: number, radius: number) => {
  let along = radius; for (let pass = 0; pass < 3; pass++) along = radius + fold(angle, along);
  return new THREE.Vector3(mountain.x + cosine(angle) * along * wobble(angle), 0, mountain.z + sine(angle) * along * wobble(angle));
};
const deg = (value: number) => value * Math.PI / 180;

/** Polar waypoints (angle in degrees, height above the foot in metres) as control points on the slope. */
function waypoints(list: [number, number][]): THREE.Vector3[] { return list.map(([angle, level]) => polar(deg(angle), radiusAt(level))); }

/** A cascade on a brook. Each one has its own character: how high, how much water, how much foam and spray, and how it sounds. */
export interface BrookFall {
  x: number; z: number; top: number; bottom: number; from: number; to: number;
  /** 0..1: the volume of water, which widens the cascade and sets how loud it is. */
  power: number;
  /** 0..1: how white the water is. */
  foam: number;
  /** 0..1: how many droplets and how much mist it throws up. */
  spray: number;
  /** 0 = deep roar, 1 = bright patter. */
  tone: number;
}

export interface BrookSample {
  x: number; z: number;
  /** Water surface, monotone downhill. */
  surface: number;
  /** Depth of the water at the centre line. */
  depth: number;
  /** Half the width of the water: a thread at the spring, widening downhill to `brookHalfWidth` where the brook meets the river. */
  half: number;
  /** Channel floor at the centre line. */
  bed: number;
  /** 0 on a calm stretch, 1 where the water tumbles. */
  steep: number;
  /** Distance travelled from the spring. */
  run: number;
}

export interface Mountain {
  trails: MountainTrail[];
  streams: { samples: BrookSample[]; fall?: BrookFall }[];
  lookouts: Lookout[];
  /** True where `ground` differs from the natural ground. */
  covers(x: number, z: number): boolean;
  /** Ground height: natural ground blended into the mountain, trails cut in, brooks carved. */
  ground(x: number, z: number): number;
  /** Distance from the centre line of a brook (metres), or Infinity. */
  streamDistance(x: number, z: number): number;
  /** Surface of the brook water at a point inside the channel, else undefined. */
  waterSurface(x: number, z: number): number | undefined;
  /** Distance from the centre line of any trail (or lookout pad), or Infinity. */
  trailDistance(x: number, z: number): number;
}

export const brookHalfWidth = 0.5;
/** Half-width of a brook at its spring, just below the snow. */
export const brookSourceHalf = 0.05;
/** How far below the snowline (as a fraction of the mountain's height) a brook's spring lies: right at the snow's lower edge. */
export const brookSpringBelowSnow = 0.008;
/** Depth over the banks' edge. */
export const brookEdgeDepth = 0.08;
/** How far past its half-width a brook's bed stays under water: the ribbon of water reaches 0.1 m past it, and the rest keeps the terrain's triangles from rising through its edge. */
export const brookWetMargin = 0.18;

/** Smoothed running height along a polyline (moving average), so cut-and-fill follows the slope without bumps. */
function smoothHeights(samples: TrailSample[], closed: boolean, window: number): void {
  const heights = samples.map(sample => sample.height), count = samples.length;
  for (let index = 0; index < count; index++) {
    let sum = 0, weight = 0;
    for (let offset = -window; offset <= window; offset++) {
      let at = index + offset;
      if (closed) at = (at % count + count) % count; else at = Math.min(count - 1, Math.max(0, at));
      sum += heights[at]; weight++;
    }
    samples[index].height = sum / weight;
  }
}

/** Keep the walking grade of a trail within what a walker can climb: no step steeper than `grade`, whatever the ground does. */
function limitGrade(samples: TrailSample[], closed: boolean, grade: number): void {
  const count = samples.length, run = (a: number, b: number) => Math.max(0.2, Math.hypot(samples[a].x - samples[b].x, samples[a].z - samples[b].z));
  const pairs = closed ? count : count - 1;
  // An open trail keeps its two end heights; between them no height may lie out of reach of either end at this grade.
  const along = [0]; for (let index = 1; index < count; index++) along.push(along[index - 1] + run(index - 1, index));
  const startHeight = samples[0].height, endHeight = samples[count - 1].height, total = along[count - 1];
  const bound = () => { if (closed) return; for (let index = 0; index < count; index++) { const lo = Math.max(startHeight - grade * along[index], endHeight - grade * (total - along[index])), hi = Math.min(startHeight + grade * along[index], endHeight + grade * (total - along[index])); if (lo <= hi) samples[index].height = Math.min(hi, Math.max(lo, samples[index].height)); } };
  bound();
  for (let pass = 0; pass < (closed ? 8 : 3); pass++) {
    for (let index = 0; index < pairs; index++) { const a = index, b = (index + 1) % count, limit = grade * run(a, b); samples[b].height = Math.min(samples[a].height + limit, Math.max(samples[a].height - limit, samples[b].height)); }
    for (let index = pairs - 1; index >= 0; index--) { const a = index, b = (index + 1) % count, limit = grade * run(a, b); samples[a].height = Math.min(samples[b].height + limit, Math.max(samples[b].height - limit, samples[a].height)); }
    bound();
  }
}

/** The playable world: the forest square plus the disc round the mountain (mirrors `inWorld` in world.ts, which cannot be imported here). */
const insideWorld = (x: number, z: number, margin: number) => (Math.abs(x) <= 108 - margin && Math.abs(z) <= 108 - margin) || spurDistance(x, z) <= mountain.radius * 1.12 - margin;

export function createMountain(natural: Natural, riverCentre: (z: number) => number, riverLevel: (z: number) => number, mainTrail: { x: number; z: number }[], riverHalf: (z: number, side: number) => number = () => 2.5): Mountain {
  const nearestMain = (x: number, z: number) => mainTrail.reduce((best, point) => Math.hypot(point.x - x, point.z - z) < Math.hypot(best.x - x, best.z - z) ? point : best, mainTrail[0]);
  const centreNatural = natural(mountain.x, mountain.z);
  const raw = (x: number, z: number) => {
    const blend = mountainBlend(x, z);
    return natural(x, z) * (1 - blend) + centreNatural * blend + mountainRise(x, z);
  };

  const curveSamples = (points: THREE.Vector3[], closed: boolean, spacing: number): TrailSample[] => {
    const curve = new THREE.CatmullRomCurve3(points, closed, 'centripetal');
    const count = Math.max(8, Math.round(curve.getLength() / spacing));
    const spaced = curve.getSpacedPoints(count);
    if (closed) spaced.pop();
    return spaced.map(point => ({ x: point.x, z: point.z, height: raw(point.x, point.z) }));
  };

  // The mountain is far steeper than a walker can climb, so the foot trails climb in serpentines: long legs across the slope, each turning
  // back on itself in a hairpin, rather than one dull spiral round the whole mountain. The ring trail then goes round at the rock/snow line.
  const ringLevel = profile(ringRadius), ringAngles = 120;
  const ringPoints = Array.from({ length: ringAngles }, (_, index) => polar(index / ringAngles * Math.PI * 2, ringRadius));
  const ring = curveSamples(ringPoints, true, 1);
  const jitter = (n: number) => { const v = Math.sin(n * 127.1 + 31.7) * 43758.5453; return v - Math.floor(v); };
  /** Height of the slope's clean shape at this angle and contour radius: the profile with the terraces' faces, shelves and cliffs. */
  const slopeHeight = (angle: number, contour: number) => terraced(profile(contour), angle);
  /** The contour radius at which the slope at this angle reaches `level`, terraces included (the terraced height still falls steadily outward). */
  const contourAt = (angle: number, level: number) => {
    let low = 0, high = mountain.radius;
    for (let step = 0; step < 40; step++) { const mid = (low + high) / 2; if (slopeHeight(angle, mid) > level) low = mid; else high = mid; }
    return (low + high) / 2;
  };
  /**
   * Waypoints of a serpentine climbing from `from` to `to` metres of height inside a band of angles round `centre`. Each leg runs across the
   * slope at `grade` (rise over run) to an edge of the band, which is jittered per leg so no two legs are the same length; there it turns in
   * a hairpin about 4.5 m across and climbs back the other way. `legLength` caps a leg in metres, so legs stay short near the summit.
   * The legs keep to the terraced slope's own contours, so a leg never runs into a terrace's face or cliff, and each hairpin is put where
   * the slope one hairpin's width above rises least (on a shelf, not against a cliff), so the trail turns on gentle ground instead of
   * vanishing into a deep cutting.
   */
  const serpentine = (centre: number, halfWidth: number, from: number, to: number, grade: number, direction: number, seed: number, legLength = 90): THREE.Vector3[] => {
    const points: THREE.Vector3[] = [], step = deg(1), hairpin = 4.5, spacing = 4, turnLength = 9, gentleRise = 6;
    /** The terraced slope's height at a ground point, and which way is straight up it (the steepest way, square to the contours). */
    const heightAt = (x: number, z: number) => slopeHeight(Math.atan2(z - mountain.z, x - mountain.x), effectiveRadius(x, z));
    const uphill = (x: number, z: number) => new THREE.Vector3(heightAt(x + 0.2, z) - heightAt(x - 0.2, z), 0, heightAt(x, z + 0.2) - heightAt(x, z - 0.2)).normalize();
    /**
     * The hairpin a leg heading this way would turn in here. The next leg starts `spacing` metres straight up the slope (following the
     * steepest way, which is always square to the contours), so it runs beside this one and parallel to it however the spur and the folds
     * skew the contours; the loop swings out beyond the leg's end and back to it. `rise` is how far the turn must climb.
     */
    const turn = (at: number, contour: number, heading: number) => {
      const here = polar(at, contour), next = here.clone();
      for (let walked = 0; walked < spacing; walked += 0.5) next.addScaledVector(uphill(next.x, next.z), 0.5);
      const ahead = polar(at + heading * step * 0.5, contour).sub(here).setY(0).normalize();
      return { here, ahead, next, rise: heightAt(next.x, next.z) - heightAt(here.x, here.z) };
    };
    // A leg must be long enough that leg and hairpin together still average no more than a walkable 0.5 (the walker's limit is 0.55).
    const legNeeded = (rise: number) => Math.max(0, (rise - 0.5 * turnLength) / (0.5 - grade));
    let angle = centre - direction * halfWidth * 0.8, level = from, contour = contourAt(angle, level), leg = 0;
    let previous = polar(angle, contour); points.push(previous);
    let run = 0, sinceLast = 0;
    const advance = () => {
      angle += direction * step;
      const distance = polar(angle, contour).distanceTo(previous);
      run += distance; sinceLast += distance;
      level = Math.min(to, level + grade * distance); contour = contourAt(angle, level);
      previous = polar(angle, contour);
      if (sinceLast >= 4 || level >= to) { points.push(previous); sinceLast = 0; }
    };
    while (level < to - 0.5 && leg < 60) {
      const edge = centre + direction * halfWidth * (0.55 + 0.45 * jitter(seed + leg));
      // The leg runs to the band's edge; where the band is too narrow for the hairpin's climb (near the summit) it runs on past it.
      const cap = legLength * (0.6 + 0.4 * jitter(seed * 3 + leg));
      run = 0; sinceLast = 0;
      const state = () => { const { rise } = turn(angle, contour, direction); return { angle, level, contour, previous, count: points.length, sinceLast, run, rise, gentle: rise <= gentleRise && run >= legNeeded(rise) }; };
      const states = [state()];
      while (level < to && ((run < cap && (direction > 0 ? angle < edge : angle > edge)) || run < legNeeded(states[states.length - 1].rise))) { advance(); states.push(state()); }
      if (level >= to) break;
      // Where a terrace's face or cliff stands above, the hairpin would have to climb it at once. So the hairpin goes to the nearest gentle
      // ground (a shelf for choice) between halfway along the leg and 60 m past its end; failing that, to where its climb is least.
      const planned = run;
      if (!states[states.length - 1].gentle) while (run < planned + 60 && level < to - 2) { advance(); states.push(state()); if (states[states.length - 1].gentle) break; }
      const usable = states.filter(item => item.run >= planned * 0.5 && item.run >= legNeeded(item.rise) * 0.8);
      const gentle = usable.filter(item => item.gentle);
      const best = gentle.length ? gentle.reduce((near, item) => Math.abs(item.run - planned) < Math.abs(near.run - planned) ? item : near) : (usable.length ? usable : states).reduce((low, item) => item.rise < low.rise - 0.5 ? item : low);
      ({ angle, level, contour, previous } = best); points.length = best.count;
      if (best.sinceLast > 0.5) points.push(previous);
      // The loop: on past the leg's end, then a half circle as wide as the gap between the legs, back to the start of the next leg.
      const { here, ahead, next } = turn(angle, contour, direction), up = next.clone().sub(here), reach = hairpin * 0.45;
      for (let index = 0; index <= 6; index++) { const sweep = index / 6 * Math.PI; points.push(here.clone().addScaledVector(ahead, reach + Math.sin(sweep) * spacing / 2).addScaledVector(up, (1 - Math.cos(sweep)) / 2)); }
      angle = Math.atan2(next.z - mountain.z, next.x - mountain.x); level = Math.min(to, heightAt(next.x, next.z)); contour = contourAt(angle, level);
      direction = -direction; leg++;
      previous = polar(angle, contour); points.push(previous);
    }
    return points;
  };
  /** Waypoints of a spiral climbing from `from` to `to` metres of height: it turns round the mountain only as far as it must to keep within `grade` (rise over run). The brooks follow these. */
  const spiral = (startAngle: number, from: number, to: number, grade: number, direction: number, leastSweep = Math.PI): THREE.Vector3[] => {
    const probes = 160, level = (u: number) => from + (to - from) * u, at = (sweep: number, u: number) => polar(startAngle + direction * sweep * u, radiusAt(level(u)));
    const steepest = (sweep: number) => {
      let worst = 0, previous = at(sweep, 0);
      for (let index = 1; index <= probes; index++) { const next = at(sweep, index / probes); worst = Math.max(worst, (level(index / probes) - level((index - 1) / probes)) / Math.max(1e-3, previous.distanceTo(next))); previous = next; }
      return worst;
    };
    let sweep = leastSweep; while (sweep < 16 * Math.PI && steepest(sweep) > grade) sweep += 0.05;
    const count = Math.max(16, Math.ceil(sweep / deg(8)));
    return Array.from({ length: count + 1 }, (_, index) => at(sweep, index / count));
  };
  // From the forest path the foot trails first cross the open ground through a gateway on the forest's north-east edge, so the way never leaves the playable world.
  const gateway = new THREE.Vector3(86, 0, -102);
  const link = (angle: number): THREE.Vector3[] => {
    const foot = polar(deg(angle), radiusAt(0.5)), from = nearestMain(foot.x, foot.z), viaGate: THREE.Vector3[] = [];
    return [new THREE.Vector3(from.x, 0, from.z), ...viaGate, new THREE.Vector3((foot.x * 3 + (viaGate[0] ?? from).x) / 4, 0, (foot.z * 3 + (viaGate[0] ?? from).z) / 4)];
  };
  const footRadius = radiusAt(0.5) + 3;
  const footPath = (from: number, to: number): THREE.Vector3[] => { const steps = Math.ceil(Math.abs(to - from) / deg(8)); return Array.from({ length: steps + 1 }, (_, index) => polar(from + (to - from) * index / steps, footRadius)); };
  // A climbs the south-west face in a serpentine. B follows the foot round the south to the east spur, whose long gentle back takes it up.
  const trailA = curveSamples([...link(150), ...serpentine(deg(150), deg(32), 0.5, ringLevel, 0.3, 1, 11)], false, 1);
  const trailB = curveSamples([...link(150), ...footPath(deg(150), deg(28)), ...serpentine(deg(28), deg(20), 0.5, ringLevel, 0.3, -1, 37)], false, 1);
  const nearestHeight = (samples: TrailSample[], x: number, z: number) => {
    let best = samples[0], distance = Infinity;
    for (const sample of samples) { const d = Math.hypot(sample.x - x, sample.z - z); if (d < distance) { distance = d; best = sample; } }
    return best.height;
  };
  smoothHeights(ring, true, 3); limitGrade(ring, true, 0.4); smoothHeights(ring, true, 2);
  // Each foot trail ends on the ring at exactly the ring's own height, so the two benches meet cleanly.
  for (const trail of [trailA, trailB]) {
    const end = trail[trail.length - 1];
    smoothHeights(trail, false, 3); end.height = nearestHeight(ring, end.x, end.z); limitGrade(trail, false, 0.55); smoothHeights(trail, false, 2);
  }
  // Lookouts sit on short spurs off the ring, at the two ring angles with the most room: no other trail passes close by on a lower level.
  const lookoutRadius = ringRadius + 3.4;
  const gapOf = (a: number, b: number) => { let gap = (a - b) % (Math.PI * 2); if (gap > Math.PI) gap -= Math.PI * 2; if (gap < -Math.PI) gap += Math.PI * 2; return gap; };
  const roomAt = (angle: number) => {
    const spot = polar(angle, lookoutRadius), level = nearestHeight(ring, spot.x, spot.z);
    let room = Infinity;
    for (const other of [trailA, trailB]) {
      for (const sample of other) if (Math.abs(sample.height - level) > 2.5) room = Math.min(room, Math.hypot(sample.x - spot.x, sample.z - spot.z));
      const end = other[other.length - 1]; room = Math.min(room, Math.hypot(end.x - spot.x, end.z - spot.z));
    }
    return room;
  };
  const candidates = Array.from({ length: 72 }, (_, index) => ({ angle: deg(index * 5), room: roomAt(deg(index * 5)) }));
  const pick = (list: typeof candidates) => list.reduce((best, item) => item.room > best.room ? item : best);
  const first = pick(candidates), second = pick(candidates.filter(item => Math.abs(gapOf(item.angle, first.angle)) > deg(110)));
  // The summit trail leaves the ring a little way from the first lookout (so it never brushes the lookout's rails) and zigzags up through the snow.
  const summitStart = first.angle - deg(40);
  const summitLegs = serpentine(summitStart + deg(18), deg(26), ringLevel, mountain.height - 14, 0.3, -1, 71, 45), lastLeg = summitLegs[summitLegs.length - 1];
  // Above the last hairpin the slope rounds over into the summit dome, so the trail walks straight up to the top. It stops at the open
  // side of the summit lookout, which is turned to face it (see lookoutAt), so it never runs under the deck or through a stilt.
  const finalAngle = Math.atan2(lastLeg.z - mountain.z, lastLeg.x - mountain.x), summitEntrance = 2.0;
  const summitPoints = [...summitLegs, polar(finalAngle, radiusAt(mountain.height - 6)), new THREE.Vector3(mountain.x + Math.cos(finalAngle) * summitEntrance, 0, mountain.z + Math.sin(finalAngle) * summitEntrance)];
  const summit = curveSamples(summitPoints, false, 1);
  smoothHeights(summit, false, 3);
  // The summit trail begins on the ring and ends at the lookout on the peak: pin its ends to the ground there.
  summit[summit.length - 1].height = raw(summit[summit.length - 1].x, summit[summit.length - 1].z);
  summit[0].height = nearestHeight(ring, summit[0].x, summit[0].z);
  limitGrade(summit, false, 0.55);
  smoothHeights(summit, false, 2);

  const trails: MountainTrail[] = [
    { name: 'west trail', samples: trailA, closed: false, halfWidth: 0.82 },
    { name: 'south trail', samples: trailB, closed: false, halfWidth: 0.82 },
    { name: 'ring trail', samples: ring, closed: true, halfWidth: 0.85 },
    { name: 'summit trail', samples: summit, closed: false, halfWidth: 0.75, snow: true },
  ];

  // Lookouts: two on spurs off the ring, and one on the peak.
  const lookouts: Lookout[] = [];
  const lookoutAt = (name: string, angle: number, summitSpot = false): Lookout => {
    if (summitSpot) {
      const top = { x: mountain.x, z: mountain.z };
      // The open (entrance, local -z) side faces the arriving summit trail; local +z points away from it.
      return { name, x: top.x, z: top.z, yaw: Math.atan2(-Math.cos(finalAngle), -Math.sin(finalAngle)), height: raw(top.x, top.z), summit: true };
    }
    const spot = polar(angle, lookoutRadius), onRing = polar(angle, ringRadius);
    return { name, x: spot.x, z: spot.z, yaw: Math.atan2(spot.x - onRing.x, spot.z - onRing.z), height: nearestHeight(ring, onRing.x, onRing.z), summit: false };
  };
  lookouts.push(lookoutAt('First lookout', first.angle), lookoutAt('Second lookout', second.angle), lookoutAt('Summit lookout', 0, true));
  for (const spot of lookouts) {
    if (spot.summit) continue;
    const angle = Math.atan2(spot.z - mountain.z, spot.x - mountain.x), from = polar(angle, ringRadius), to = polar(angle, lookoutRadius - 0.8);
    const spur = curveSamples([from, to], false, 0.6);
    for (const sample of spur) sample.height = spot.height;
    trails.push({ name: 'lookout spur', samples: spur, closed: false, halfWidth: 0.8 });
  }

  // Flat pads for the lookouts, and the summit's own flattened top.
  const pads = lookouts.map(lookout => ({ x: lookout.x, z: lookout.z, height: lookout.height, half: 2.3 }));

  // Brooks: each one starts at a spring at the lower edge of the snow (meltwater) and feels its way down the flank at a gentle grade, so it winds along the
  // mountain instead of dropping straight down. One short, steep cascade breaks the calm water, and the last stretch meets the river
  // at the level of its surface.
  // Each brook follows a spiral of its own, like the foot trails but steeper, so it winds down the flank in long slanting runs instead of dropping
  // straight to the river: `foot` is where it leaves the mountain (degrees, towards the river), `spring` where it rises under the snow (degrees),
  // `grade` how steeply the water falls, `fallLevel` the height on the flank (metres) where its cascade begins.
  const brookSpecs = [{ foot: 142, spring: -75, dir: 1, grade: 1.2, pull: 1.6, targetZ: -92, phase: 2.4, fallDrop: 3, fallLevel: 73, power: 0.4, foam: 0.45, spray: 0.3, tone: 0.85 }, { foot: 168, spring: -40, dir: 1, grade: 1.6, pull: 1.1, targetZ: -128, phase: 0.6, fallDrop: 6, fallLevel: 30, power: 0.95, foam: 0.95, spray: 0.95, tone: 0.2 }];
  const nearTrail = (x: number, z: number): number => {
    let best = Infinity;
    for (const trail of trails) for (let index = 0; index < trail.samples.length; index += 2) { const sample = trail.samples[index]; const distance = Math.hypot(sample.x - x, sample.z - z); if (distance < best) best = distance; }
    return best;
  };
  const angleGap = (a: number, b: number) => { let gap = (a - b) % (Math.PI * 2); if (gap > Math.PI) gap -= Math.PI * 2; if (gap < -Math.PI) gap += Math.PI * 2; return gap; };
  // The courses of the brooks already laid: a later brook keeps well clear of them, so two brooks never run together or cross.
  const taken: { x: number; z: number }[] = [];
  const streams = brookSpecs.map(spec => {
    const targetX = riverCentre(spec.targetZ) + riverHalf(spec.targetZ, 1) - 0.2, target = { x: targetX, z: spec.targetZ };
    const riverBank = (z: number) => riverCentre(z) + riverHalf(z, 1) - 0.2;
    // The course climbs from the foot (so it ends where the spec says) and is then read downhill, from the spring.
    // The spring lies at the lower edge of the snow, where the meltwater gathers, at `spring` degrees round the mountain: on the shaded north
    // face the snowfield reaches down below the ring trail, so the water never has to run along the trail's bench. The spiral turns from the
    // foot at least as far as the spring; if it must turn further to keep its grade, its top moves on, so the snowline is read off at the top
    // and the spiral laid again until the two agree.
    const leastSweep = (((spec.spring - spec.foot) * spec.dir) % 360 + 360) % 360;
    let springLevel = (snowLine(slopePoint(deg(spec.spring), ringRadius).x, slopePoint(deg(spec.spring), ringRadius).z) - brookSpringBelowSnow) * mountain.height;
    let rising = spiral(deg(spec.foot), 0.5, springLevel, spec.grade, spec.dir, deg(leastSweep));
    for (let pass = 0; pass < 6; pass++) {
      const top = rising[rising.length - 1], wanted = (snowLine(top.x, top.z) - brookSpringBelowSnow) * mountain.height;
      if (Math.abs(wanted - springLevel) < 0.5) break;
      springLevel = wanted; rising = spiral(deg(spec.foot), 0.5, springLevel, spec.grade, spec.dir, deg(leastSweep));
    }
    const climb = rising.reverse();
    const lead = new THREE.CatmullRomCurve3(climb, false, 'centripetal').getSpacedPoints(Math.max(8, Math.round(new THREE.CatmullRomCurve3(climb, false, 'centripetal').getLength())));
    const points: { x: number; z: number }[] = lead.map(point => ({ x: point.x, z: point.z }));
    let heading = Math.atan2(points[points.length - 1].z - points[points.length - 2].z, points[points.length - 1].x - points[points.length - 2].x), fall = 0, fallStartHeight = 0, fallFrom = -1, fallTo = -1;
    for (let index = 1; index < points.length; index++) {
      // The cascade sits at a fixed height on the flank, whatever the spring's height.
      const height = raw(points[index].x, points[index].z);
      if (fall === 0 && index > 6 && height <= spec.fallLevel) { fall = 1; fallStartHeight = height; fallFrom = index; }
      else if (fall === 1 && fallStartHeight - raw(points[index].x, points[index].z) >= spec.fallDrop) { fall = 2; fallTo = index; }
    }
    const ds = 1;
    for (let step = 0; step < 1400; step++) {
      const here = points[points.length - 1], height = raw(here.x, here.z);
      const onMountain = height > riverLevel(here.z) + 1.1 && mountainBlend(here.x, here.z) > 0.15;
      // Below the mountain the brook heads for the stretch of bank around its own target, so each brook joins the river at its own place.
      if (!onMountain) { let near = Infinity; for (let dz = -8; dz <= 8; dz += 2) { const z = spec.targetZ + dz, d = Math.hypot(riverBank(z) - here.x, z - here.z); if (d < near) { near = d; target.x = riverBank(z); target.z = z; } }
        // Aim a little downstream (toward -z) of the nearest bank, so the brook joins the river at a slant, as a tributary does, not square on.
        const lead = Math.min(2.5, Math.hypot(target.x - here.x, target.z - here.z) * 0.4); target.z -= lead; target.x = riverBank(target.z); }
      // Up on the bare rock the water falls faster, so the long climb to the snow does not coil into endless switchbacks.
      const grade = 0.4;
      const pull = Math.atan2(target.z - here.z, target.x - here.x) + (onMountain ? 0 : 0.35 * sine(step * 0.3 + spec.phase));
      let best = heading, bestCost = Infinity;
      for (let k = -6; k <= 6; k++) {
        const angle = heading + k * 0.045, qx = here.x + Math.cos(angle) * ds, qz = here.z + Math.sin(angle) * ds;
        let cost = k * k * 0.045 * 0.045 * 0.6 + angleGap(angle, pull) ** 2 * (onMountain ? spec.pull * (0.6 + step / 50) : 2.2);
        if (onMountain) cost += (height - raw(qx, qz) - grade * ds) ** 2 * 4;
        const gap = nearTrail(qx, qz); if (gap < 3) cost += (3 - gap) ** 2 * 0.25;
        if (!insideWorld(qx, qz, 3)) cost += 60;
        // Keep clear of the brook's own earlier course so loops never come within a channel's width of each other.
        for (let back = 0; back < points.length - 9; back++) { const other = points[back], close = Math.hypot(other.x - qx, other.z - qz); if (close < 3.6) cost += (3.6 - close) ** 2 * 1.2; }
        for (const other of taken) { const close = Math.hypot(other.x - qx, other.z - qz); if (close < 16) cost += (16 - close) ** 2 * 1.5; }
        if (cost < bestCost) { bestCost = cost; best = angle; }
      }
      heading = best; points.push({ x: here.x + Math.cos(best) * ds, z: here.z + Math.sin(best) * ds });
      const last = points[points.length - 1];
      if (Math.hypot(last.x - target.x, last.z - target.z) < 1.1) break;
    }
    points.push({ x: target.x, z: target.z });
    // Carry the water on into the river, bearing downstream (toward -z) with the current, so the two surfaces overlap with no bare ground between.
    { const across = riverCentre(target.z) - target.x, ux = Math.sign(across || -1), uz = -0.25, ul = Math.hypot(ux, uz); for (const reach of [2, 4, 6.5]) points.push({ x: target.x + ux / ul * reach, z: target.z + uz / ul * reach }); }
    if (fall === 1) fallTo = points.length - 1;
    const curve = new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(point.x, 0, point.z)), false, 'centripetal');
    const spacing = 0.8, length = curve.getLength(), spaced = curve.getSpacedPoints(Math.max(8, Math.round(length / spacing)));
    // Round off any tight bend so the water ribbon cannot fold over itself.
    for (let pass = 0; pass < 4; pass++) for (let index = 1; index < spaced.length - 1; index++) { spaced[index].x = (spaced[index - 1].x + spaced[index].x * 2 + spaced[index + 1].x) / 4; spaced[index].z = (spaced[index - 1].z + spaced[index].z * 2 + spaced[index + 1].z) / 4; }
    for (const point of points) taken.push(point);
    const fallFraction = (index: number) => index < 0 ? -1 : index / Math.max(1, points.length - 1);
    // Surface: the ground less a hand's breadth, forced downhill; the cascade keeps its drop by following the ground closely.
    let surface = Infinity;
    const result: BrookSample[] = spaced.map((point, index) => {
      surface = Math.min(surface - 0.004, raw(point.x, point.z) - 0.1);
      // Once the water is over the river's own bed it takes the river's level exactly.
      if (point.x < riverCentre(point.z) + riverHalf(point.z, 1) + 0.6) surface = Math.min(surface, riverLevel(point.z) - 0.005);
      return { x: point.x, z: point.z, surface, depth: 0, half: brookHalfWidth, bed: 0, steep: 0, run: index * length / Math.max(1, spaced.length - 1) };
    });
    // Meet the river: the last sample is at the river surface, and the water above it never lies below it.
    const end = result[result.length - 1], mouth = riverLevel(end.z) - 0.005;
    end.surface = mouth;
    for (let index = result.length - 3; index < result.length; index++) result[index].surface = riverLevel(result[index].z) - 0.005;
    for (let index = result.length - 2; index >= 0; index--) result[index].surface = Math.max(result[index].surface, result[index + 1].surface + 0.004);
    // Over the river's bed the water simply is the river: same level as the river's own surface, wobble and all.
    for (const sample of result) if (sample.x < riverCentre(sample.z) + riverHalf(sample.z, 1) + 0.6) sample.surface = riverLevel(sample.z) - 0.005;
    // How steep each stretch is, from the fall of the surface over a few metres.
    const count = result.length;
    result.forEach((sample, index) => {
      const a = result[Math.max(0, index - 3)], b = result[Math.min(count - 1, index + 3)];
      const grade = (a.surface - b.surface) / Math.max(0.1, b.run - a.run);
      sample.steep = smooth(grade, 0.2, 0.5);
    });
    // Calm stretches hold deep pools (where fish live); riffles and the cascade are shallow, a plunge pool sits below the cascade.
    let cascade: { from: number; to: number } | undefined;
    if (fallFrom >= 0) {
      const lo = Math.floor(fallFraction(fallFrom) * (count - 1)), hi = Math.ceil(fallFraction(Math.max(fallTo, fallFrom + 1)) * (count - 1));
      cascade = { from: Math.max(0, lo), to: Math.min(count - 1, Math.max(lo + 3, hi)) };
      for (let index = cascade.from; index <= cascade.to; index++) result[index].steep = Math.max(result[index].steep, 0.5 + 0.45 * spec.foam);
    }
    result.forEach((sample, index) => {
      let depth = 0.2 + 0.42 * (1 - sample.steep);
      if (cascade && index > cascade.to && index <= cascade.to + 5) depth = Math.max(depth, 0.62);
      if (index > count - 6) depth = Math.max(depth, 0.4);
      sample.depth = depth; sample.bed = sample.surface - depth;
    });
    // The brook is a mere thread where it leaves the snow and widens steadily downhill to its full width a little above the river.
    const total = Math.max(1, result[count - 1].run);
    for (const sample of result) sample.half = brookSourceHalf + (brookHalfWidth - brookSourceHalf) * smooth(sample.run / total, 0, 0.72);
    for (const sample of result) sample.depth = Math.min(sample.depth, 0.06 + sample.half * 0.9);
    // Smooth the depth a little so the bed has no steps.
    for (let pass = 0; pass < 2; pass++) for (let index = 1; index < count - 1; index++) { result[index].depth = (result[index - 1].depth + result[index].depth * 2 + result[index + 1].depth) / 4; result[index].bed = result[index].surface - result[index].depth; }
    const middle = cascade ? result[Math.floor((cascade.from + cascade.to) / 2)] : undefined;
    const fallInfo: BrookFall | undefined = cascade && middle ? { x: middle.x, z: middle.z, top: result[cascade.from].surface, bottom: result[cascade.to].surface, from: cascade.from, to: cascade.to, power: spec.power, foam: spec.foam, spray: spec.spray, tone: spec.tone } : undefined;
    return { samples: result, fall: fallInfo };
  });

  // --- Fields: where the trail cut and the brook carve apply, sampled once on a half-metre grid.
  const bounds = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
  const grow = (x: number, z: number) => { bounds.x0 = Math.min(bounds.x0, x); bounds.x1 = Math.max(bounds.x1, x); bounds.z0 = Math.min(bounds.z0, z); bounds.z1 = Math.max(bounds.z1, z); };
  for (const trail of trails) for (const sample of trail.samples) grow(sample.x, sample.z);
  for (const stream of streams) for (const sample of stream.samples) grow(sample.x, sample.z);
  grow(mountain.x - mountain.radius, mountain.z - mountain.radius); grow(mountain.x + mountain.radius, mountain.z + mountain.radius);
  const margin = 8, cell = 0.5;
  const x0 = bounds.x0 - margin, z0 = bounds.z0 - margin, columns = Math.ceil((bounds.x1 + margin - x0) / cell) + 1, rows = Math.ceil((bounds.z1 + margin - z0) / cell) + 1;
  const cutWeight = new Float32Array(columns * rows), cutHeight = new Float32Array(columns * rows), cutDistance = new Float32Array(columns * rows).fill(99);
  const brookDistance = new Float32Array(columns * rows).fill(99), brookSegment = new Int32Array(columns * rows).fill(-1);
  const reach = 6.5;
  const splat = (ax: number, az: number, bx: number, bz: number, ha: number, hb: number, half: number, apply: (index: number, distance: number, t: number) => void) => {
    const minColumn = Math.max(0, Math.floor((Math.min(ax, bx) - reach - x0) / cell)), maxColumn = Math.min(columns - 1, Math.ceil((Math.max(ax, bx) + reach - x0) / cell));
    const minRow = Math.max(0, Math.floor((Math.min(az, bz) - reach - z0) / cell)), maxRow = Math.min(rows - 1, Math.ceil((Math.max(az, bz) + reach - z0) / cell));
    const dx = bx - ax, dz = bz - az, length2 = dx * dx + dz * dz;
    void ha; void hb; void half;
    for (let row = minRow; row <= maxRow; row++) for (let column = minColumn; column <= maxColumn; column++) {
      const px = x0 + column * cell, pz = z0 + row * cell;
      const t = length2 > 0 ? clamp01(((px - ax) * dx + (pz - az) * dz) / length2) : 0;
      const distance = Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
      if (distance < reach) apply(row * columns + column, distance, t);
    }
  };
  const fadeOut = 2.8;
  const cut = (ax: number, az: number, bx: number, bz: number, ha: number, hb: number, half: number, trailLike = true) =>
    splat(ax, az, bx, bz, ha, hb, half, (index, distance, t) => {
      const weight = 1 - smooth(distance, half, half + fadeOut);
      // Where two trails run close together at different heights (a foot trail arriving beneath the ring, the summit trail leaving above it),
      // each cell takes the height of the nearer trail, so each trail's own centre line keeps its bench.
      const nearer = trailLike && distance < cutDistance[index];
      if (nearer) cutDistance[index] = distance;
      // A brook's shelf never overrides a trail's own bench: a trail cut into a slope keeps its shape however near a brook runs.
      if (!trailLike && cutWeight[index] > 0.01 && cutDistance[index] < half + fadeOut) return;
      const height = ha + (hb - ha) * t;
      // Trails meeting at nearly the same height (a junction) blend into one surface, so the junction has no little steps.
      if (trailLike && weight > 0.5 && cutWeight[index] > 0.5 && Math.abs(cutHeight[index] - height) < 0.5) { cutHeight[index] = (cutHeight[index] * cutWeight[index] + height * weight) / (cutWeight[index] + weight); cutWeight[index] = Math.max(weight, cutWeight[index]); }
      else if (weight > cutWeight[index] || (nearer && weight > 0.5)) { cutWeight[index] = Math.max(weight, cutWeight[index]); cutHeight[index] = height; }
    });
  // Trail benches. Where two benches lie close together at different heights (the legs of a serpentine either side of a hairpin, a foot trail
  // arriving beneath the ring) the ground between them is a weighted blend of both, so it ramps from one bench to the other instead of
  // stepping where the nearer one changes. Each trail is cut in short pieces, so the two legs of one hairpin count as two benches.
  const blendSum = new Float32Array(columns * rows), blendHeight = new Float32Array(columns * rows);
  const cutPiece = (segments: { a: TrailSample; b: TrailSample; half: number }[]) => {
    const pieceDistance = new Map<number, number>(), pieceHeight = new Map<number, number>(), pieceHalf = new Map<number, number>();
    for (const { a, b, half } of segments) splat(a.x, a.z, b.x, b.z, a.height, b.height, half, (index, distance, t) => {
      if (distance < cutDistance[index]) cutDistance[index] = distance;
      if (distance < half + fadeOut && distance < (pieceDistance.get(index) ?? Infinity)) { pieceDistance.set(index, distance); pieceHeight.set(index, a.height + (b.height - a.height) * t); pieceHalf.set(index, half); }
    });
    pieces.push({ distance: pieceDistance, height: pieceHeight, half: pieceHalf });
  };
  const pieces: { distance: Map<number, number>; height: Map<number, number>; half: Map<number, number> }[] = [];
  const pieceLength = 14;
  for (const trail of trails) {
    const { samples } = trail, count = samples.length, last = trail.closed ? count : count - 1;
    for (let start = 0; start < last; start += pieceLength) {
      const segments: { a: TrailSample; b: TrailSample; half: number }[] = [];
      for (let index = start; index < Math.min(last, start + pieceLength); index++) segments.push({ a: samples[index], b: samples[(index + 1) % count], half: 1.5 });
      cutPiece(segments);
    }
  }
  for (const pad of pads) { const spot = { x: pad.x, z: pad.z, height: pad.height }; cutPiece([{ a: spot, b: spot, half: pad.half }]); }
  // Where the legs of a serpentine lie one above the other on a steep flank, each bench's cut or fill fades out by halfway to the next bench
  // of another height, so the slope between them keeps its own lie instead of being squeezed into one step where the nearer bench changes.
  const benchDistance = new Float32Array(columns * rows).fill(99), benchHeight = new Float32Array(columns * rows), otherDistance = new Float32Array(columns * rows).fill(99);
  for (const piece of pieces) for (const [index, distance] of piece.distance) if (distance < benchDistance[index]) { benchDistance[index] = distance; benchHeight[index] = piece.height.get(index)!; }
  for (const piece of pieces) for (const [index, distance] of piece.distance) if (Math.abs(piece.height.get(index)! - benchHeight[index]) > 1.5) otherDistance[index] = Math.min(otherDistance[index], distance);
  // Each bench's share falls off with the inverse fourth power of the distance, so on its own centre line a bench keeps its own height
  // whatever lies beside it, while halfway between two benches they share the ground evenly.
  for (const piece of pieces) for (const [index, distance] of piece.distance) {
    const half = piece.half.get(index)!, height = piece.height.get(index)!;
    // The bench beside this one at another height: the nearest bench, or the nearest one of another height than the nearest.
    const beside = Math.abs(height - benchHeight[index]) > 1.5 ? benchDistance[index] : otherDistance[index];
    const reach = Math.min(half + fadeOut, Math.max(half + 0.3, (distance + beside) / 2));
    // Squeezed between two benches the fade runs straight, so its steepest pitch is no more than the average one.
    const weight = reach < half + fadeOut ? 1 - clamp01((distance - half) / (reach - half)) : 1 - smooth(distance, half, reach), share = weight / (distance * distance + 0.04) ** 2;
    blendSum[index] += share; blendHeight[index] += share * height; cutWeight[index] = Math.max(cutWeight[index], weight);
  }
  for (let index = 0; index < blendSum.length; index++) if (blendSum[index] > 0) cutHeight[index] = blendHeight[index] / blendSum[index];
  const bilinear = (field: Float32Array, x: number, z: number): number => {
    const fx = (x - x0) / cell, fz = (z - z0) / cell, column = Math.floor(fx), row = Math.floor(fz);
    if (column < 0 || row < 0 || column >= columns - 1 || row >= rows - 1) return NaN;
    const tx = fx - column, tz = fz - row, i = row * columns + column;
    return (field[i] * (1 - tx) + field[i + 1] * tx) * (1 - tz) + (field[i + columns] * (1 - tx) + field[i + columns + 1] * tx) * tz;
  };
  // Where a trail's bench has been cut into the slope under a brook, the water follows the cut ground, not the original hillside, so it
  // never hangs in the air over the notch. The surface is then re-read downhill, the depth and bed follow it, and the river mouth stays put.
  const trailGround = (x: number, z: number): number => {
    const height = raw(x, z), fx = (x - x0) / cell, fz = (z - z0) / cell, column = Math.floor(fx), row = Math.floor(fz);
    if (column < 0 || row < 0 || column >= columns - 1 || row >= rows - 1) return height;
    const weight = bilinear(cutWeight, x, z);
    if (weight <= 0.001) return height;
    const tx = fx - column, tz = fz - row;
    let sum = 0, total = 0;
    for (const [dc, dr, w] of [[0, 0, (1 - tx) * (1 - tz)], [1, 0, tx * (1 - tz)], [0, 1, (1 - tx) * tz], [1, 1, tx * tz]] as const) {
      const index = (row + dr) * columns + column + dc;
      sum += cutHeight[index] * cutWeight[index] * w; total += cutWeight[index] * w;
    }
    return total > 0 ? height + (sum / total - height) * weight : height;
  };
  streams.forEach((stream, streamIndex) => {
    const spec = brookSpecs[streamIndex], { samples } = stream, count = samples.length;
    const lowest = (sample: BrookSample, tx: number, tz: number): number => {
      // The ribbon is level across, so it sits no higher than ground a trail has cut away beside the centre line (the natural cross slope is left to the brook's own shelf).
      const reachSide = sample.half + 0.1, nx = -tz, nz = tx;
      let low = trailGround(sample.x, sample.z);
      for (const side of [-1, 1]) { const px = sample.x + nx * side * reachSide, pz = sample.z + nz * side * reachSide, cutDown = trailGround(px, pz); if (cutDown < raw(px, pz) - 0.01) low = Math.min(low, cutDown); }
      return low;
    };
    let surface = Infinity;
    samples.forEach((sample, index) => {
      const a = samples[Math.max(0, index - 1)], b = samples[Math.min(count - 1, index + 1)], length = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const river = sample.x < riverCentre(sample.z) + riverHalf(sample.z, 1) + 0.6 || index >= count - 3;
      surface = Math.min(surface - 0.004, lowest(sample, (b.x - a.x) / length, (b.z - a.z) / length) - 0.1);
      if (!river) sample.surface = Math.min(sample.surface, surface); else surface = Math.min(surface, sample.surface);
    });
    // Never let the water run uphill toward the river: each sample lies at least as high as the one below it.
    for (let index = count - 2; index >= 0; index--) samples[index].surface = Math.max(samples[index].surface, samples[index + 1].surface + 0.004);
    // The cut ground may have eaten the drop the cascade was laid on, so choose the cascade again on the final surface: the gentlest run
    // of the brook near the old one (clear of the river mouth) that still drops by the brook's own cascade height.
    if (stream.fall) {
      let from = -1, to = -1;
      const near = stream.fall.from;
      for (let start = Math.max(6, near - 30); start < Math.min(count - 14, near + 30); start++) for (let end = start + 3; end < Math.min(count - 12, start + 24); end++) {
        if (samples[start].surface - samples[end].surface >= spec.fallDrop) { if (from < 0 || end - start > to - from) { from = start; to = end; } break; }
      }
      if (from >= 0) { stream.fall.from = from; stream.fall.to = to; const middle = samples[Math.floor((from + to) / 2)]; stream.fall.x = middle.x; stream.fall.z = middle.z; }
      stream.fall.top = samples[stream.fall.from].surface; stream.fall.bottom = samples[stream.fall.to].surface;
    }
    samples.forEach((sample, index) => {
      const a = samples[Math.max(0, index - 3)], b = samples[Math.min(count - 1, index + 3)];
      sample.steep = smooth((a.surface - b.surface) / Math.max(0.1, b.run - a.run), 0.2, 0.5);
    });
    if (stream.fall) for (let index = stream.fall.from; index <= stream.fall.to; index++) samples[index].steep = Math.max(samples[index].steep, 0.5 + 0.45 * spec.foam);
    samples.forEach((sample, index) => {
      let depth = 0.2 + 0.42 * (1 - sample.steep);
      if (stream.fall && index > stream.fall.to && index <= stream.fall.to + 5) depth = Math.max(depth, 0.62);
      if (index > count - 6) depth = Math.max(depth, 0.4);
      sample.depth = Math.min(depth, 0.06 + sample.half * 0.9);
    });
    for (let pass = 0; pass < 2; pass++) for (let index = 1; index < count - 1; index++) samples[index].depth = (samples[index - 1].depth + samples[index].depth * 2 + samples[index + 1].depth) / 4;
    for (const sample of samples) sample.bed = sample.surface - sample.depth;
  });
  // Where a steep run of water levels out (the foot of a drop) the terrain's triangles, a quarter of a metre across, cut the corner and would
  // rise through the water; the water digs a pool there anyway, so the bed is lowered by as much as the triangles can cut off.
  const plunges = streams.map(({ samples }) => samples.map((sample, index) => {
    if (index === 0 || index === samples.length - 1) return 0;
    const before = samples[index - 1], after = samples[index + 1];
    const slopeIn = (before.surface - sample.surface) / Math.max(0.05, Math.hypot(sample.x - before.x, sample.z - before.z));
    const slopeOut = (sample.surface - after.surface) / Math.max(0.05, Math.hypot(after.x - sample.x, after.z - sample.z));
    return Math.min(0.8, Math.max(0, slopeIn - slopeOut) * 0.12);
  }));
  // A level shelf for each brook, a hand above the water, so its banks hold the water on a hillside.
  for (const stream of streams) for (let index = 0; index < stream.samples.length - 1; index++) {
    const a = stream.samples[index], b = stream.samples[index + 1];
    cut(a.x, a.z, b.x, b.z, a.surface + 0.12, b.surface + 0.12, (a.half + b.half) / 2 + 0.35, false);
  }
  // Each cell remembers its nearest brook segment (numbered across all brooks); the bed itself is then measured exactly from that segment.
  const segments: { stream: number; index: number }[] = [];
  streams.forEach((stream, streamIndex) => {
    const { samples } = stream;
    for (let index = 0; index < samples.length - 1; index++) {
      const a = samples[index], b = samples[index + 1], id = segments.length;
      segments.push({ stream: streamIndex, index });
      splat(a.x, a.z, b.x, b.z, a.bed, b.bed, 0, (cellIndex, distance) => {
        if (distance < brookDistance[cellIndex]) { brookDistance[cellIndex] = distance; brookSegment[cellIndex] = id; }
      });
    }
  });

  const inField = (x: number, z: number) => x > x0 + 1 && x < x0 + (columns - 2) * cell && z > z0 + 1 && z < z0 + (rows - 2) * cell;

  /**
   * Distance from the brook, its water surface, the depth at its centre line and its half-width, measured exactly from the nearest segment of
   * the brook's course (the grid only says which segments are near). A distance read off the half-metre grid is out by up to a quarter of a
   * metre beside the line, more than a narrow brook's whole width, so the banks would close over the water in places.
   */
  const brookBedAt = (x: number, z: number): { distance: number; surface: number; depth: number; half: number; plunge: number } => {
    const none = { distance: Infinity, surface: 0, depth: 0, half: brookHalfWidth, plunge: 0 };
    const fx = (x - x0) / cell, fz = (z - z0) / cell, column = Math.floor(fx), row = Math.floor(fz);
    if (column < 0 || row < 0 || column >= columns - 1 || row >= rows - 1) return none;
    let best = none;
    const seen: number[] = [];
    for (const [dc, dr] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
      const id = brookSegment[(row + dr) * columns + column + dc];
      if (id < 0) continue;
      const { stream, index: centre } = segments[id], samples = streams[stream].samples;
      // The segments either side too: at a bend the nearest segment of a point can differ from its cell corners'.
      for (let index = Math.max(0, centre - 2); index <= Math.min(samples.length - 2, centre + 2); index++) {
        const key = id - centre + index;
        if (seen.includes(key)) continue;
        seen.push(key);
        const a = samples[index], b = samples[index + 1], dx = b.x - a.x, dz = b.z - a.z, length2 = dx * dx + dz * dz;
        const t = length2 > 0 ? clamp01(((x - a.x) * dx + (z - a.z) * dz) / length2) : 0, distance = Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t));
        const plunge = plunges[stream][index] * (1 - t) + plunges[stream][index + 1] * t;
        if (distance < best.distance) best = { distance, surface: a.surface + (b.surface - a.surface) * t, depth: a.depth + (b.depth - a.depth) * t, half: a.half + (b.half - a.half) * t, plunge };
      }
    }
    return best.distance < reach ? best : none;
  };

  const ground = (x: number, z: number): number => {
    let height = raw(x, z);
    if (!inField(x, z)) return height;
    const weight = bilinear(cutWeight, x, z);
    if (weight > 0.001) {
      // Height of the nearest cut line, weighted by the weight of each corner so empty corners add nothing.
      const fx = (x - x0) / cell, fz = (z - z0) / cell, column = Math.floor(fx), row = Math.floor(fz), tx = fx - column, tz = fz - row;
      let sum = 0, total = 0;
      for (const [dc, dr, w] of [[0, 0, (1 - tx) * (1 - tz)], [1, 0, tx * (1 - tz)], [0, 1, (1 - tx) * tz], [1, 1, tx * tz]] as const) {
        const index = (row + dr) * columns + column + dc;
        sum += cutHeight[index] * cutWeight[index] * w; total += cutWeight[index] * w;
      }
      if (total > 0) height += (sum / total - height) * weight;
    }
    const brook = brookBedAt(x, z);
    if (brook.distance < Infinity) {
      // Channel: the floor is deepest on the centre line and shoals to a hand's depth at the banks. Past the banks it keeps rising gently but
      // stays under the water all the way across the ribbon of water and a little beyond (`wet`), so the ground never closes over the water,
      // and only then climbs to the surrounding ground. The edge of the water is where this gentle rise meets the surface: it follows the
      // brook's own course, wide where the brook is wide and narrow where it is narrow, with no bites taken out of it.
      const { distance, half } = brook, wet = half + brookWetMargin;
      const floor = (distance <= half
        ? brook.surface - brook.depth + (brook.depth - brookEdgeDepth) * smooth(distance, half * 0.3, half)
        : brook.surface - brookEdgeDepth + Math.min(distance - half, wet - half) * (brookEdgeDepth - 0.02) / (wet - half) + Math.max(0, distance - wet) * 0.55)
        - brook.plunge * (1 - smooth(distance, wet, wet + 0.6));
      const bank = 1 - smooth(distance, wet, wet + 2.2);
      const channel = Math.min(height, floor);
      // The sloping banks of a brook never eat into a trail's bench beside it; only the wet channel crosses a trail (under a bridge).
      const trailNear = distance > wet + 0.3 ? 1 - smooth(bilinear(cutDistance, x, z), 1.5, 3.2) : 0;
      height += (channel - height) * bank * (1 - trailNear);
      // Where the ground lies lower than the water (low land by the river, where the brook runs along a trail's bench, or a hollow), the bed
      // and a low bank either side are built up to hold the water, so the brook runs in a channel of its own instead of spreading as a film
      // over the floor of a dry ditch. Inside the river itself the river's own bed is left alone.
      const target = distance <= wet ? floor : Math.min(brook.surface + 0.12, floor);
      if (height < target) height += (target - height) * (1 - smooth(distance, wet + 0.5, wet + 3)) * smooth(x - riverCentre(z) - riverHalf(z, 1), 0.3, 2.5);
    }
    return height;
  };

  const streamDistance = (x: number, z: number): number => {
    if (!inField(x, z)) return Infinity;
    const distance = bilinear(brookDistance, x, z);
    return distance < reach ? distance : Infinity;
  };
  const waterSurface = (x: number, z: number): number | undefined => {
    if (!inField(x, z)) return undefined;
    const brook = brookBedAt(x, z);
    return brook.distance < brook.half ? brook.surface : undefined;
  };
  const trailDistance = (x: number, z: number): number => {
    if (!inField(x, z)) return Infinity;
    const distance = bilinear(cutDistance, x, z);
    return distance < reach ? distance : Infinity;
  };

  const covers = (x: number, z: number) => x > x0 && x < x0 + (columns - 1) * cell && z > z0 && z < z0 + (rows - 1) * cell;
  return { trails, streams, lookouts, covers, ground, streamDistance, waterSurface, trailDistance };
}
