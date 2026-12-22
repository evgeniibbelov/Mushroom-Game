import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { noise, radiusAt, slopePoint, spurStretch, terraceBand, terraceStrength } from './mountain';

/**
 * Overhangs: a handful of rock pieces that the heightmap cannot make, set on the terrace cliffs so the mountain is not a smooth cake.
 * A cornice is a great slab on the brink of a cliff, jutting out over the shelf below it; an arch spans a shelf from its lip to the foot
 * of the cliff, so a walker on the shelf passes underneath; a grotto is a slab thrust out of the foot of a cliff at twice head height and
 * propped on fallen boulders, with shelter beneath. Most of them stand on the east spur, where the shelves are widest; the rest are spread
 * round the other flanks.
 */
export type OverhangKind = 'cornice' | 'arch' | 'grotto';

export interface OverhangSite {
  kind: OverhangKind;
  terrace: number;
  angle: number;
  /** The foot of the cliff, on the shelf. */
  base: { x: number; z: number; height: number };
  /** The top of the cliff. */
  top: { x: number; z: number; height: number };
  /** The middle of the shelf. */
  shelf: { x: number; z: number; height: number };
  /** Horizontal unit vector pointing out of the cliff, downhill. */
  out: { x: number; z: number };
  shelfWidth: number;
  cliffHeight: number;
}

export interface OverhangContext {
  ground: (x: number, z: number) => number;
  trailDistance: (x: number, z: number) => number;
  streamDistance: (x: number, z: number) => number;
  lookouts: { x: number; z: number }[];
}

export interface OverhangPiece { site: OverhangSite; geometry: THREE.BufferGeometry }

/**
 * The ground an overhang's rock stands on at walking height (feet, props, the brink a cornice is sunk in), as a set of 1.5-metre cells, each
 * marked with its neighbours too so a walker is kept about a cell clear. Animals that roam the mountain step round them.
 */
export class OverhangGround {
  private readonly cells = new Set<string>();
  private static key(column: number, row: number): string { return `${column},${row}`; }
  add(geometry: THREE.BufferGeometry, ground: OverhangContext['ground']): void {
    const position = geometry.getAttribute('position');
    for (let index = 0; index < position.count; index += 4) {
      const x = position.getX(index), y = position.getY(index), z = position.getZ(index), floor = ground(x, z);
      if (y < floor - 0.3 || y > floor + 1.6) continue;
      const column = Math.round(x / 1.5), row = Math.round(z / 1.5);
      for (let dc = -1; dc <= 1; dc++) for (let dr = -1; dr <= 1; dr++) this.cells.add(OverhangGround.key(column + dc, row + dr));
    }
  }
  blocks(x: number, z: number): boolean { return this.cells.has(OverhangGround.key(Math.round(x / 1.5), Math.round(z / 1.5))); }
}

/** Terraces that carry overhangs: the upper meadow ledge, the two wide rock ledges and the snow shoulder. */
const carrying = [2, 3, 4, 5];
/** What to set where, in order of preference: most on the east spur, a few round the other flanks. A wish no place fits is skipped. Pieces stand at least `spacing` metres apart, two of a kind more than twice that. */
const wanted: { spur: boolean; kind: OverhangKind }[] = [
  { spur: true, kind: 'cornice' }, { spur: true, kind: 'arch' }, { spur: true, kind: 'grotto' },
  { spur: true, kind: 'cornice' }, { spur: true, kind: 'arch' }, { spur: true, kind: 'grotto' }, { spur: true, kind: 'cornice' },
  { spur: false, kind: 'cornice' }, { spur: false, kind: 'arch' }, { spur: false, kind: 'grotto' },
];
const spacing = 14;
/** The length and reach of a grotto's roof. */
const grottoLength = 7.5, grottoReach = (site: OverhangSite) => Math.min(4.5, site.shelfWidth * 0.55);

/** The point on terrace `index` at this angle that is `u` of the way up its band (0 the foot of its face, 1 the top of its cliff). */
function bandPoint(index: number, angle: number, u: number, ground: OverhangContext['ground']) {
  const band = terraceBand(index), point = slopePoint(angle, radiusAt(band.low + u * band.span));
  return { x: point.x, z: point.z, height: ground(point.x, point.z) };
}
const across = (site: OverhangSite) => ({ x: -site.out.z, z: site.out.x });
/** Where an arch's two feet stand: one on the outer lip of the shelf, one against the foot of the cliff, so it spans the shelf like a gate. */
function archFeet(site: OverhangSite, ground: OverhangContext['ground']) {
  return [bandPoint(site.terrace, site.angle, 0.2, ground), bandPoint(site.terrace, site.angle, 0.84, ground)];
}
/**
 * How far out from `from` (along the outward direction, in metres) the rock face stands at this height: the outermost point at which the
 * ground is still that high. The rough rock and benches move the real face in or out from the clean terrace band.
 */
function faceAt(site: OverhangSite, from: { x: number; z: number }, height: number, ground: OverhangContext['ground']): number {
  let face = -10;
  for (let depth = -10; depth <= 10; depth += 0.25) if (ground(from.x + site.out.x * depth, from.z + site.out.z * depth) >= height) face = depth;
  return face;
}
const grottoCeiling = (site: OverhangSite) => site.base.height + 3.4;
/** Where a grotto's props stand: under the outer corners of its roof, out on the shelf from the face. */
function grottoProps(site: OverhangSite, ground: OverhangContext['ground']) {
  const along = across(site), out = faceAt(site, site.base, grottoCeiling(site), ground) + grottoReach(site) * 0.6;
  return [-1, 1].map(sign => ({ x: site.base.x + along.x * sign * grottoLength * 0.3 + site.out.x * out, z: site.base.z + along.z * sign * grottoLength * 0.3 + site.out.z * out }));
}

/**
 * The ground a piece stands on or grows out of, which must be clear of trails, brooks and lookouts. A trail may still run beneath a
 * piece: along the shelf under a cornice, under a grotto's roof between its pillars, or through an arch between its feet.
 */
function footprint(site: OverhangSite, kind: OverhangKind, ground: OverhangContext['ground']): { x: number; z: number; clearance: number }[] {
  const along = across(site), points: { x: number; z: number; clearance: number }[] = [];
  const line = (x: number, z: number, half: number, clearance: number) => { for (let side = -half; side <= half; side += 1.5) points.push({ x: x + along.x * side, z: z + along.z * side, clearance }); };
  if (kind === 'cornice') {
    // Its root behind the cliff top and the upper cliff face it juts from.
    const upper = bandPoint(site.terrace, site.angle, 0.93, ground);
    for (const point of [site.top, upper, { x: site.top.x - site.out.x * 3, z: site.top.z - site.out.z * 3 }, { x: site.top.x - site.out.x * 5, z: site.top.z - site.out.z * 5 }]) line(point.x, point.z, 6, 2.5);
  } else if (kind === 'arch') {
    for (const foot of archFeet(site, ground)) line(foot.x, foot.z, 1.5, 2.8);
  } else {
    // The foot of the cliff the roof grows from, and both pillars.
    const upper = bandPoint(site.terrace, site.angle, 0.9, ground);
    for (const point of [site.base, upper]) line(point.x, point.z, grottoLength / 2, 2.2);
    for (const prop of grottoProps(site, ground)) line(prop.x, prop.z, 1.5, 2.2);
  }
  return points;
}

/** Every place on the terrace cliffs where an overhang could stand, then a spread-out choice of them, each kind where it fits. */
export function overhangSites(context: OverhangContext): OverhangSite[] { return planOverhangs(context).map(plan => plan.site); }

/** The share of a shell's points that stand clear of the ground. */
function exposed(geometry: THREE.BufferGeometry, ground: OverhangContext['ground']): number {
  const position = geometry.getAttribute('position');
  // Every eighth point is plenty to tell, and keeps the choice quick. The drawn ground is a mesh, which fills the inner corner at the foot
  // of a cliff, so a point counts as clear only if it stands above the ground a little way round it too.
  const above = (x: number, z: number, y: number) => [[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]].every(([dx, dz]) => y > ground(x + dx, z + dz) + 0.2);
  let clear = 0, seen = 0; for (let index = 0; index < position.count; index += 8, seen++) if (above(position.getX(index), position.getZ(index), position.getY(index))) clear++;
  return clear / seen;
}
/** The shells of one piece. */
function build(site: OverhangSite, ground: OverhangContext['ground'], seed: number): THREE.BufferGeometry[] {
  return site.kind === 'cornice' ? [cornice(site, ground, seed)] : site.kind === 'arch' ? [arch(site, ground, seed)] : grotto(site, ground, seed);
}

/**
 * The chosen sites with their shells. Each piece is built while its place is chosen, and a place is passed over if the rough rock would
 * swallow most of it: a cornice or a grotto roof must stand at least two fifths clear of the ground, a prop half.
 */
function planOverhangs(context: OverhangContext): { site: OverhangSite; shells: THREE.BufferGeometry[] }[] {
  const candidates: (OverhangSite & { score: number; spur: boolean })[] = [];
  for (const terrace of carrying) for (let step = 0; step < 360; step++) {
    const angle = step * Math.PI / 180;
    if (terraceStrength(terrace, angle) < 0.75) continue;
    const lip = bandPoint(terrace, angle, 0.12, context.ground), base = bandPoint(terrace, angle, 0.8, context.ground), top = bandPoint(terrace, angle, 1, context.ground);
    const shelf = { x: (lip.x + base.x) / 2, z: (lip.z + base.z) / 2, height: 0 }; shelf.height = context.ground(shelf.x, shelf.z);
    const shelfWidth = Math.hypot(lip.x - base.x, lip.z - base.z), cliffHeight = top.height - base.height;
    if (shelfWidth < 4.5) continue;
    const length = Math.hypot(lip.x - top.x, lip.z - top.z) || 1;
    candidates.push({ kind: 'cornice', terrace, angle, base, top, shelf, out: { x: (lip.x - top.x) / length, z: (lip.z - top.z) / length }, shelfWidth, cliffHeight, score: cliffHeight + shelfWidth * 0.8, spur: spurStretch(angle) > 1.15 });
  }
  const fits = (site: OverhangSite, kind: OverhangKind) => (kind === 'arch' ? site.shelfWidth > 8 : site.cliffHeight > 9) && footprint(site, kind, context.ground).every(point =>
    context.trailDistance(point.x, point.z) > point.clearance && context.streamDistance(point.x, point.z) > 3 && context.lookouts.every(spot => Math.hypot(point.x - spot.x, point.z - spot.z) > 9));
  const chosen: OverhangSite[] = [], plans: { site: OverhangSite; shells: THREE.BufferGeometry[] }[] = [];
  const apart = (site: OverhangSite, kind: OverhangKind) => chosen.every(other => Math.hypot(other.base.x - site.base.x, other.base.z - site.base.z, other.base.height - site.base.height) > (other.kind === kind ? spacing * 2.2 : spacing));
  for (const want of wanted) {
    const pool = candidates.filter(item => item.spur === want.spur).sort((a, b) => b.score - a.score), seed = 17 + plans.length * 13;
    for (const item of pool) {
      if (!apart(item, want.kind) || !fits(item, want.kind)) continue;
      const site: OverhangSite = { kind: want.kind, terrace: item.terrace, angle: item.angle, base: item.base, top: item.top, shelf: item.shelf, out: item.out, shelfWidth: item.shelfWidth, cliffHeight: item.cliffHeight };
      const shells = build(site, context.ground, seed);
      if (want.kind !== 'arch' && shells.some((shell, index) => exposed(shell, context.ground) < (index === 0 ? 0.4 : 0.5))) { shells.forEach(shell => shell.dispose()); continue; }
      chosen.push(site); plans.push({ site, shells });
      break;
    }
  }
  return plans;
}

/** The lowest ground within `radius` of a point, so a foot set there is buried all round even on a slope. */
function lowest(x: number, z: number, radius: number, ground: OverhangContext['ground']): number {
  let result = ground(x, z);
  for (let index = 0; index < 8; index++) { const angle = index * Math.PI / 4; result = Math.min(result, ground(x + Math.cos(angle) * radius, z + Math.sin(angle) * radius)); }
  return result;
}

/** Smooth noise in three dimensions, about -1..1, built from three crossed planes of the two-dimensional noise. */
const noise3 = (x: number, y: number, z: number) => (noise(x + y * 0.7, z - y * 0.3) + noise(y + z * 0.6, x + 3.1) + noise(z + x * 0.5, y - 1.7)) * 0.58;

/** Weathering: every point is pushed in or out along the surface by lumps of three sizes, so the piece is knobbly rock and not a smooth casting. */
function weather(geometry: THREE.BufferGeometry, amount: number, seed: number): void {
  geometry.computeVertexNormals();
  const position = geometry.getAttribute('position') as THREE.BufferAttribute, normal = geometry.getAttribute('normal');
  for (let index = 0; index < position.count; index++) {
    const x = position.getX(index), y = position.getY(index), z = position.getZ(index);
    // Broad bulges, then sharp-crested ridges and pits, then grit.
    const ridge = 1 - 2 * Math.abs(noise3(x * 1.1 - seed, y * 1.1, z * 1.1 + 2));
    const lump = noise3(x * 0.5 + seed, y * 0.5, z * 0.5) * 0.8 + ridge * 0.45 + noise3(x * 2.6, y * 2.6, z * 2.6 + seed) * 0.2;
    position.setXYZ(index, x + normal.getX(index) * lump * amount, y + normal.getY(index) * lump * amount, z + normal.getZ(index) * lump * amount);
  }
}

/**
 * Weathered brown-grey rock; in the snow its upper faces carry a white cap. The undersides' normals are tipped towards the horizontal, so
 * the shade beneath an overhang reads as shadowed rock and not a black (or, under the sky light's ground colour, olive) gap.
 */
function paint(geometry: THREE.BufferGeometry, seed: number, snowy: boolean): void {
  geometry.computeVertexNormals();
  const normals = geometry.getAttribute('normal') as THREE.BufferAttribute, tipped = new THREE.Vector3();
  for (let index = 0; index < normals.count; index++) { tipped.set(normals.getX(index), Math.max(normals.getY(index), -0.2), normals.getZ(index)).normalize(); normals.setXYZ(index, tipped.x, tipped.y, tipped.z); }
  const position = geometry.getAttribute('position'), normal = normals, colors: number[] = [], color = new THREE.Color(), snow = new THREE.Color().setHSL(0.6, 0.08, 0.9);
  for (let index = 0; index < position.count; index++) {
    const x = position.getX(index), y = position.getY(index), z = position.getZ(index), up = normal.getY(index);
    // Bands along the bedding, mottling, and darker cracks where the weathering ridges dip.
    const streak = noise3(x * 0.15 + seed, y * 0.9, z * 0.15) * 0.06 + noise3(x * 1.5, y * 1.5, z * 1.5) * 0.035 - Math.max(0, Math.abs(noise3(x * 1.1 - seed, y * 1.1, z * 1.1 + 2)) - 0.35) * 0.12;
    color.setHSL(0.075 + noise(x * 0.1, z * 0.1 + seed) * 0.015, 0.11, Math.max(0.08, (0.25 + streak)));
    if (snowy) color.lerp(snow, Math.max(0, Math.min(1, (up - 0.45) / 0.3)));
    colors.push(color.r, color.g, color.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
}

/**
 * A great weathered boulder: a lumpy ovoid with worn flats and a flattened top, `size` its half-extents along the cliff, up and out from
 * it, tipped by `tilt` (positive lifts its outer edge) and set with its centre at `centre`.
 */
function boulder(site: OverhangSite, centre: THREE.Vector3, size: THREE.Vector3, tilt: number, seed: number): THREE.BufferGeometry {
  const source = new THREE.IcosahedronGeometry(1, 10);
  source.deleteAttribute('normal'); source.deleteAttribute('uv');
  const geometry = mergeVertices(source, 1e-4), position = geometry.getAttribute('position') as THREE.BufferAttribute, point = new THREE.Vector3();
  const cuts = [0, 1, 2].map(index => ({ normal: new THREE.Vector3(noise(seed, index * 3.1), noise(index * 2.3, seed) * 0.6, noise(seed + index, 7.7)).normalize(), distance: 0.7 + 0.1 * noise(index, seed * 0.3) }));
  for (let index = 0; index < position.count; index++) {
    point.set(position.getX(index), position.getY(index), position.getZ(index));
    // Broad lumps, sharper ridges, then grit; worn flats pressed in; a flattened, walkable top.
    const ridge = 1 - 2 * Math.abs(noise3(point.x * 2.2 - seed, point.y * 2.2, point.z * 2.2 + 2));
    point.multiplyScalar(1 + noise3(point.x * 1.3 + seed, point.y * 1.3, point.z * 1.3) * 0.22 + ridge * 0.09 + noise3(point.x * 5, point.y * 5, point.z * 5 + seed) * 0.025);
    for (const flat of cuts) { const over = point.dot(flat.normal) - flat.distance; if (over > 0) point.addScaledVector(flat.normal, -over * 0.7); }
    if (point.y > 0.5) point.y = 0.5 + (point.y - 0.5) * 0.35;
    position.setXYZ(index, point.x * size.x, point.y * size.y, point.z * size.z);
  }
  // Local x runs along the cliff, y up and z out of it.
  const along = across(site), basis = new THREE.Matrix4().makeBasis(new THREE.Vector3(along.x, 0, along.z), new THREE.Vector3(0, 1, 0), new THREE.Vector3(site.out.x, 0, site.out.z));
  geometry.applyMatrix4(new THREE.Matrix4().makeRotationX(-tilt)).applyMatrix4(basis).translate(centre.x, centre.y, centre.z);
  return geometry;
}

/**
 * A cornice: a great flat slab of rock on the brink of the cliff, its inner half sunk into the slope behind and its outer half jutting out
 * over the shelf below, its outer edge lifted a little.
 */
function cornice(site: OverhangSite, ground: OverhangContext['ground'], seed: number): THREE.BufferGeometry {
  const reach = 3.8 + Math.min(1.6, site.cliffHeight * 0.08), half = new THREE.Vector3(6.5 + (seed % 3) * 0.7, 2.4, 5.5);
  const out = faceAt(site, site.top, site.top.height - 1, ground) + reach - half.z;
  const centre = new THREE.Vector3(site.top.x + site.out.x * out, site.top.height - 0.9, site.top.z + site.out.z * out);
  const geometry = boulder(site, centre, half, 0.1, seed);
  paint(geometry, seed, site.terrace === 5);
  return geometry;
}

/** An arch: a massive, knobbly bow of rock spanning the shelf from near its lip to the foot of the cliff, high enough to walk under. */
function arch(site: OverhangSite, ground: OverhangContext['ground'], seed: number): THREE.BufferGeometry {
  const along = across(site), rise = 6 + (seed % 3) * 0.5, [footA, footB] = archFeet(site, ground);
  const groundA = lowest(footA.x, footA.z, 2.4, ground), groundB = lowest(footB.x, footB.z, 2.4, ground), crown = Math.max(footA.height, footB.height) + rise;
  const points: THREE.Vector3[] = [], steps = 24;
  for (let step = -2; step <= steps + 2; step++) {
    const s = Math.min(1, Math.max(0, step / steps)), angle = s * Math.PI, share = (1 - Math.cos(angle)) / 2;
    const x = footA.x + (footB.x - footA.x) * share, z = footA.z + (footB.z - footA.z) * share, floor = groundA + (groundB - groundA) * share;
    // Past either end the bow runs straight down into the ground, so its feet are buried.
    const y = step < 0 || step > steps ? floor - 1.2 * (step < 0 ? -step : step - steps) : floor + (crown - floor) * Math.sin(angle);
    points.push(new THREE.Vector3(x, y, z));
  }
  const curve = new THREE.CatmullRomCurve3(points), tubular = 90, radial = 20;
  const source = new THREE.TubeGeometry(curve, tubular, 1, radial, false);
  const position = source.getAttribute('position') as THREE.BufferAttribute, centre = new THREE.Vector3(), offset = new THREE.Vector3(), sideways = new THREE.Vector3(along.x, 0, along.z);
  for (let ring = 0; ring <= tubular; ring++) {
    const t = ring / tubular; curve.getPointAt(t, centre);
    // Broad feet and a slimmer crown; wider across the bow than through it, so it is a fin of rock rather than a ring.
    const crownness = Math.sin(Math.min(1, Math.max(0, (t * (steps + 4) - 2) / steps)) * Math.PI), width = (1.7 - 0.65 * crownness) * (1 + 0.15 * noise(t * 7 + seed, 4));
    for (let spoke = 0; spoke <= radial; spoke++) {
      const index = ring * (radial + 1) + spoke;
      offset.set(position.getX(index), position.getY(index), position.getZ(index)).sub(centre);
      const side = offset.dot(sideways), rest = offset.clone().addScaledVector(sideways, -side);
      offset.copy(rest.multiplyScalar(width * 0.8)).addScaledVector(sideways, side * width * 1.25);
      position.setXYZ(index, centre.x + offset.x, centre.y + offset.y, centre.z + offset.z);
    }
  }
  source.deleteAttribute('normal'); source.deleteAttribute('uv');
  // The tube's open ends are buried in the ground, out of sight.
  const geometry = mergeVertices(source, 1e-4);
  weather(geometry, 0.4, seed);
  paint(geometry, seed, site.terrace === 5);
  return geometry;
}

/**
 * A grotto: a slab of rock thrust out of the foot of the cliff at twice head height, roofing a hollow, with a boulder or two fallen under
 * its outer corners.
 */
function grotto(site: OverhangSite, ground: OverhangContext['ground'], seed: number): THREE.BufferGeometry[] {
  const reach = grottoReach(site), half = new THREE.Vector3(grottoLength / 2 + 0.6, 1.5, 4.6), ceiling = grottoCeiling(site);
  const out = faceAt(site, site.base, ceiling, ground) + reach - half.z;
  const roof = boulder(site, new THREE.Vector3(site.base.x + site.out.x * out, ceiling + half.y * 0.75, site.base.z + site.out.z * out), half, 0.06, seed);
  const props = grottoProps(site, ground).slice(0, seed % 3 === 0 ? 1 : 2).map(({ x, z }, index) => {
    const floor = lowest(x, z, 1.4, ground), tall = (ceiling + 0.6 - floor) / 2;
    return boulder(site, new THREE.Vector3(x, floor + tall - 0.3, z), new THREE.Vector3(1.4 + (index ? 0.2 : 0), tall + 0.3, 1.3), 0, seed + 5 + index * 7);
  });
  return [roof, ...props].map((geometry, index) => { paint(geometry, seed + index, site.terrace === 5); return geometry; });
}

/** The geometry of every overhang, in world coordinates, one piece per closed shell (each becomes its own mesh and collider). */
export function createOverhangs(context: OverhangContext): OverhangPiece[] {
  return planOverhangs(context).flatMap(({ site, shells }) => shells.map(geometry => ({ site, geometry })));
}
