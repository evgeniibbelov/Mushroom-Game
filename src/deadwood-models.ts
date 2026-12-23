import * as THREE from 'three';
import { randomGenerator } from './models';

/**
 * Stumps and fallen logs: the shapes (shared with the honey fungus that grows on them, so every tuft sits on the bark) and the
 * painted textures. Bark is either an old conifer's (deep furrows between flaking plates) or a birch's (white, with dark
 * lenticels and black fissured patches); the saw cuts show annual rings round an off-centre pith, darker heartwood,
 * radial checks, saw marks and weathering.
 */

/** A stump or a fallen log standing in the forest: honey fungus tufts grow on them. */
export interface WoodSite {
  kind: 'stump' | 'log';
  x: number; y: number; z: number;
  /** Stump: top radius is 0.85 of this, the foot flares to it. Log: radius of the trunk. */
  radius: number;
  /** Stump height, or log length. */
  size: number;
  yaw: number;
  /** Log only: rise of the far end over the near end (radians, about the log's own side axis). */
  pitch: number;
}

type WoodKind = 'conifer' | 'birch';

const TAU = Math.PI * 2;
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (edge0: number, edge1: number, value: number) => { const t = clamp01((value - edge0) / (edge1 - edge0)); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const wrapAngle = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

export function hash(a: number, b: number): number {
  const value = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

// --- Noise --------------------------------------------------------------------------------------------------------

const lattice = (i: number, j: number, periodX: number, periodY: number, seed: number) => {
  let value = Math.imul(((i % periodX) + periodX) % periodX, 374761393) + Math.imul(((j % periodY) + periodY) % periodY, 668265263) + Math.imul(seed | 0, 1442695041);
  value = Math.imul(value ^ (value >>> 13), 1274126177);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
};

/** Smooth value noise repeating every `period` cells along both axes. */
function noise(x: number, y: number, period: number, seed: number, periodY = period): number {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = lattice(i, j, period, periodY, seed), b = lattice(i + 1, j, period, periodY, seed), c = lattice(i, j + 1, period, periodY, seed), d = lattice(i + 1, j + 1, period, periodY, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

/** Fractal noise over the unit square that tiles seamlessly: `base` cells across at the coarsest octave. */
function fbm(u: number, v: number, base: number, octaves: number, seed: number): number {
  let sum = 0, amplitude = 0.5, total = 0, frequency = base;
  for (let octave = 0; octave < octaves; octave++) { sum += amplitude * noise(u * frequency, v * frequency, frequency, seed + octave * 17); total += amplitude; amplitude *= 0.5; frequency *= 2; }
  return sum / total;
}

/** Noise that never repeats, for shapes. */
const free = (x: number, y: number, seed: number) => noise(x, y, 1 << 20, seed);
/** Noise round a trunk: closes on itself after a full turn of `angle`, with `cells` cells per turn; free along `y`. */
const ringNoise = (angle: number, y: number, cells: number, seed: number) => noise((((angle / TAU) % 1) + 1) % 1 * cells, y, cells, seed, 1 << 20);

// --- Textures -----------------------------------------------------------------------------------------------------

type Pixel = [number, number, number, number];
interface WoodTextures { map: THREE.CanvasTexture; bump: THREE.CanvasTexture }

/** Paints a colour map and a matching height map pixel by pixel (r, g, b in 0-255, height 0-1), then lets `after` draw strokes on both. */
function paintWood(size: number, pixel: (u: number, v: number, out: Pixel) => void, after?: (colour: CanvasRenderingContext2D, height: CanvasRenderingContext2D, size: number) => void): WoodTextures | null {
  if (typeof document === 'undefined') return null;
  const make = () => { const canvas = document.createElement('canvas'); canvas.width = canvas.height = size; return canvas; };
  const colourCanvas = make(), heightCanvas = make(), colour = colourCanvas.getContext('2d'), height = heightCanvas.getContext('2d');
  if (!colour || !height || typeof colour.createImageData !== 'function') return null;
  const colourData = colour.createImageData(size, size), heightData = height.createImageData(size, size), out: Pixel = [0, 0, 0, 0];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    pixel((x + 0.5) / size, (y + 0.5) / size, out);
    const at = (y * size + x) * 4, level = clamp01(out[3]) * 255;
    colourData.data[at] = out[0]; colourData.data[at + 1] = out[1]; colourData.data[at + 2] = out[2]; colourData.data[at + 3] = 255;
    heightData.data[at] = heightData.data[at + 1] = heightData.data[at + 2] = level; heightData.data[at + 3] = 255;
  }
  colour.putImageData(colourData, 0, 0); height.putImageData(heightData, 0, 0);
  after?.(colour, height, size);
  const map = new THREE.CanvasTexture(colourCanvas), bump = new THREE.CanvasTexture(heightCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  for (const texture of [map, bump]) { texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.anisotropy = 8; }
  return { map, bump };
}

/**
 * Old conifer bark, u around the trunk and v along it: long corky plates split by deep, dark furrows and broken across by
 * cracks; where flakes have fallen the plates show reddish inner bark, weather grey elsewhere and carry pale lichen.
 */
function coniferBark(u: number, v: number, out: Pixel): void {
  const seed = 3, warp = fbm(u, v, 2, 4, seed) - 0.5, columns = 6;
  const across = u * columns + warp * 1.7 + (fbm(u, v, 8, 3, seed + 5) - 0.5) * 0.7;
  const column = ((Math.floor(across) % columns) + columns) % columns, ridge = 1 - Math.abs((across - Math.floor(across)) * 2 - 1);
  // Furrows vary in depth and width along their length; plates have flat, scaly tops.
  const depth = 0.55 + 0.45 * fbm(u, v, 6, 2, seed + 31);
  let plate = smooth(0.04 + 0.12 * (1 - depth), 0.32 + 0.12 * depth, ridge);
  // Cross cracks break some plates, at uneven spacing, some only part way across.
  const rows = 4 + (column % 3), row = v * rows + hash(column, 7.7) * 3 + warp * 1.5, rowIndex = ((Math.floor(row) % rows) + rows) % rows, along = row - Math.floor(row);
  const present = hash(column * 13 + rowIndex, 3.3) > 0.35, crackWidth = 0.025 + 0.05 * hash(column + rowIndex * 7, 9.1);
  const crack = present ? (1 - smooth(crackWidth * 0.4, crackWidth, Math.min(along, 1 - along))) * smooth(0.15, 0.4, ridge + (hash(rowIndex, column) - 0.5) * 0.5) : 0;
  plate *= 1 - crack * 0.85;
  const fine = fbm(u, v, 48, 2, seed + 9), middle = fbm(u, v, 16, 3, seed + 13), scales = smooth(0.45, 0.6, fbm(u, v, 24, 2, seed + 41));
  const grey = smooth(0.4, 0.75, fbm(u, v, 3, 3, seed + 3)), flake = smooth(0.62, 0.74, middle) * plate * (1 - grey);
  const lichen = smooth(0.68, 0.8, fbm(u, v, 10, 2, seed + 21)) * plate;
  let r = mix(28, mix(92, 112, grey), plate), g = mix(22, mix(76, 104, grey), plate), b = mix(17, mix(60, 94, grey), plate);
  r = mix(r, 118, flake * 0.35); g = mix(g, 74, flake * 0.35); b = mix(b, 52, flake * 0.35);
  r = mix(r, 130, lichen * 0.35); g = mix(g, 136, lichen * 0.35); b = mix(b, 110, lichen * 0.35);
  const shade = (0.78 + 0.4 * fine) * (1 - 0.12 * scales * plate);
  out[0] = r * shade; out[1] = g * shade; out[2] = b * shade; out[3] = plate * (0.62 + 0.25 * middle + 0.13 * scales) + (fine - 0.5) * 0.14;
}

/** Birch bark: chalk-white with thin horizontal lenticels, black fissured patches and a few warm curls where the skin peels. */
function birchBark(u: number, v: number, out: Pixel): void {
  const seed = 41, tone = fbm(u, v, 4, 3, seed);
  let r = 224 - tone * 34, g = 219 - tone * 34, b = 207 - tone * 30, height = 0.6 + (tone - 0.5) * 0.1;
  const rows = 34, rowAt = v * rows + (fbm(u, v, 6, 2, seed + 2) - 0.5) * 0.6, rowIndex = Math.floor(rowAt), dy = rowAt - rowIndex;
  const segments = 14, segmentAt = u * segments, segmentIndex = Math.floor(segmentAt), dx = segmentAt - segmentIndex;
  const key = hash(((rowIndex % rows) + rows) % rows, ((segmentIndex % segments) + segments) % segments + seed);
  const centre = 0.2 + hash(key * 13, 1) * 0.6, half = 0.08 + hash(key * 7, 2) * 0.25;
  const lenticel = key > 0.35 ? (1 - smooth(0.03, 0.065, Math.abs(dy - 0.5))) * (1 - smooth(half * 0.6, half, Math.abs(dx - centre))) : 0;
  r = mix(r, 58, lenticel * 0.85); g = mix(g, 52, lenticel * 0.85); b = mix(b, 48, lenticel * 0.85); height -= lenticel * 0.35;
  const patch = smooth(0.64, 0.7, fbm(u, v, 12, 3, seed + 7)) * (0.55 + 0.45 * fbm(u, v, 3, 2, seed + 29)), rough = fbm(u, v, 40, 2, seed + 9);
  r = mix(r, 62 + rough * 34, patch * 0.9); g = mix(g, 57 + rough * 32, patch * 0.9); b = mix(b, 52 + rough * 30, patch * 0.9); height = mix(height, 0.2 + 0.4 * rough, patch);
  const peel = smooth(0.7, 0.75, fbm(u, v, 9, 3, seed + 15)) * (1 - patch);
  r = mix(r, 196, peel * 0.7); g = mix(g, 158, peel * 0.7); b = mix(b, 130, peel * 0.7); height += peel * 0.15;
  const shade = 0.92 + 0.16 * fbm(u, v, 64, 1, seed + 19);
  out[0] = r * shade; out[1] = g * shade; out[2] = b * shade; out[3] = height;
}

interface CutStyle { seed: number; rings: number; pith: [number, number]; heart: number; early: [number, number, number]; late: [number, number, number]; heartTint: [number, number, number]; checks: number }

const cutStyles: Record<string, CutStyle> = {
  pine: { seed: 5, rings: 46, pith: [0.12, -0.07], heart: 0.62, early: [126, 102, 76], late: [78, 58, 40], heartTint: [0.84, 0.72, 0.62], checks: 6 },
  spruce: { seed: 9, rings: 64, pith: [-0.06, 0.1], heart: 0.5, early: [120, 104, 84], late: [86, 70, 54], heartTint: [0.9, 0.84, 0.78], checks: 4 },
  birch: { seed: 13, rings: 38, pith: [0.05, 0.08], heart: 0, early: [134, 118, 98], late: [104, 90, 74], heartTint: [1, 1, 1], checks: 5 },
};

/**
 * A weathered saw cut seen from above (the unit disc fills the square): annual rings, wide near the pith and narrowing outward,
 * wavy and off-centre; darker heartwood; greyed, rotting sapwood with green algae at the rim; faint arcs of the saw; a ring of
 * bark; radial checks running in from the rim and a ring shake.
 */
function cutFace(style: CutStyle): WoodTextures | null {
  const [px, py] = style.pith, seed = style.seed, sawAngle = hash(seed, 3) * TAU, sawX = Math.cos(sawAngle) * 2.6, sawY = Math.sin(sawAngle) * 2.6;
  const rimDistance = (ex: number, ey: number) => { const along = px * ex + py * ey; return -along + Math.sqrt(Math.max(0, along * along - (px * px + py * py) + 1)); };
  return paintWood(512, (u, v, out) => {
    const x = u * 2 - 1, y = v * 2 - 1, radius = Math.hypot(x, y), rough = fbm(u, v, 24, 2, seed + 17);
    if (radius > 0.94) {
      // Bark, in section: a dark, corky band with a thin pale cambium line inside it.
      const cambium = 1 - smooth(0, 0.012, Math.abs(radius - 0.945));
      out[0] = mix(52 + rough * 26, 120, cambium * 0.5); out[1] = mix(40 + rough * 20, 100, cambium * 0.5); out[2] = mix(30 + rough * 16, 78, cambium * 0.5); out[3] = 0.62 + rough * 0.25;
      return;
    }
    const dx = x - px, dy = y - py, fromPith = Math.max(1e-5, Math.hypot(dx, dy)), relative = fromPith / (rimDistance(dx / fromPith, dy / fromPith) * 0.94);
    const angle = Math.atan2(dy, dx) / TAU + 0.5;
    const wobble = (fbm(angle, relative * 0.5, 5, 3, seed) - 0.5) * 0.09 + (fbm(angle, 0.3, 17, 1, seed + 1) - 0.5) * 0.025;
    const grown = Math.max(0, relative * (1 + wobble));
    const growth = style.rings * Math.pow(grown, 1.15) + (free(grown * 9, 0.5, seed + 3) - 0.5) * 2.2, phase = growth - Math.floor(growth);
    const late = smooth(0.62, 0.86, phase) * (1 - smooth(0.93, 1, phase));
    let r = mix(style.early[0], style.late[0], late), g = mix(style.early[1], style.late[1], late), b = mix(style.early[2], style.late[2], late);
    const heart = style.heart ? 1 - smooth(style.heart - 0.06, style.heart + 0.04, grown) : 0;
    r *= mix(1, style.heartTint[0], heart); g *= mix(1, style.heartTint[1], heart); b *= mix(1, style.heartTint[2], heart);
    const grey = smooth(0.35, 0.75, fbm(u, v, 3, 4, seed + 5));
    r = mix(r, 108, grey * 0.4); g = mix(g, 103, grey * 0.4); b = mix(b, 96, grey * 0.4);
    const rot = smooth(0.58, 0.7, fbm(u, v, 4, 4, seed + 7)) * (0.5 + 0.5 * smooth(0.5, 0.95, grown));
    r = mix(r, 56, rot * 0.6); g = mix(g, 40, rot * 0.6); b = mix(b, 28, rot * 0.6);
    const algae = smooth(0.8, 0.97, grown) * smooth(0.45, 0.65, fbm(u, v, 8, 2, seed + 11));
    r = mix(r, 74, algae * 0.5); g = mix(g, 90, algae * 0.5); b = mix(b, 50, algae * 0.5);
    const pith = 1 - smooth(0.012, 0.03, relative);
    r = mix(r, 60, pith); g = mix(g, 44, pith); b = mix(b, 32, pith);
    const saw = Math.sin(Math.hypot(x - sawX, y - sawY) * 150 + fbm(u, v, 6, 2, seed + 23) * 6);
    const shade = (1 - 0.16 * smooth(0.72, 0.98, grown)) * (1 + saw * 0.035) * (0.88 + 0.24 * rough);
    out[0] = r * shade; out[1] = g * shade; out[2] = b * shade;
    out[3] = 0.5 + late * 0.14 - rot * 0.12 + saw * 0.03 + (rough - 0.5) * 0.08;
  }, (colour, height, size) => {
    const random = randomGenerator(seed * 31 + 7), toPixel = (value: number) => (value + 1) / 2 * size;
    // A crack as a tapering wedge from (relative) `from` to `to` along a wandering ray out of the pith.
    const crack = (angle: number, from: number, to: number, width: number) => {
      const left: [number, number][] = [], right: [number, number][] = [];
      let heading = angle;
      for (let step = 0; step <= 10; step++) {
        const t = step / 10, relative = mix(from, to, t), ex = Math.cos(heading), ey = Math.sin(heading), reach = relative * rimDistance(ex, ey) * 0.94;
        const cx = px + ex * reach, cy = py + ey * reach, half = width * mix(1, 0.15, t) / size;
        left.push([toPixel(cx - ey * half), toPixel(cy + ex * half)]); right.unshift([toPixel(cx + ey * half), toPixel(cy - ex * half)]);
        heading += (random() - 0.5) * 0.07;
      }
      for (const [context, fill] of [[colour, 'rgba(20,14,10,0.9)'], [height, 'rgb(0,0,0)']] as const) {
        context.fillStyle = fill; context.beginPath();
        [...left, ...right].forEach(([x, y], index) => index ? context.lineTo(x, y) : context.moveTo(x, y));
        context.closePath(); context.fill();
      }
    };
    // Checks open from the rim inward as the wood dries; a few short ones start at the pith.
    for (let index = 0; index < style.checks; index++) crack(random() * TAU, 0.99, 0.2 + random() * 0.55, 3 + random() * 5);
    for (let index = 0; index < 3; index++) crack(random() * TAU, 0.02, 0.12 + random() * 0.22, 2 + random() * 2);
    // A ring shake: the wood parted along one growth ring.
    const shake = 0.3 + random() * 0.4, start = random() * TAU, sweep = 0.5 + random() * 0.9;
    for (const [context, stroke] of [[colour, 'rgba(24,17,12,0.8)'], [height, 'rgb(20,20,20)']] as const) {
      context.strokeStyle = stroke; context.lineWidth = 2; context.beginPath();
      for (let step = 0; step <= 24; step++) {
        const heading = start + sweep * step / 24, ex = Math.cos(heading), ey = Math.sin(heading), reach = shake * rimDistance(ex, ey) * 0.94;
        const x = toPixel(px + ex * reach), y = toPixel(py + ey * reach);
        if (step) context.lineTo(x, y); else context.moveTo(x, y);
      }
      context.stroke();
    }
  });
}

const textures = new Map<string, WoodTextures | null>();
const cached = (key: string, make: () => WoodTextures | null) => { if (!textures.has(key)) textures.set(key, make()); return textures.get(key)!; };
const materials = new Map<string, THREE.Material>();

function barkMaterial(wood: WoodKind): THREE.Material {
  const key = `bark:${wood}`;
  if (!materials.has(key)) {
    const painted = cached(key, () => paintWood(512, wood === 'birch' ? birchBark : coniferBark));
    materials.set(key, new THREE.MeshStandardMaterial({
      name: 'deadwood bark', vertexColors: true, roughness: 0.96, color: painted ? '#ffffff' : wood === 'birch' ? '#c9c4b8' : '#5b4733',
      map: painted?.map ?? null, bumpMap: painted?.bump ?? null, bumpScale: 4,
    }));
  }
  return materials.get(key)!;
}

function cutMaterial(style: string): THREE.Material {
  const key = `cut:${style}`;
  if (!materials.has(key)) {
    const painted = cached(key, () => cutFace(cutStyles[style]));
    materials.set(key, new THREE.MeshStandardMaterial({ name: 'deadwood cut', roughness: 0.93, color: painted ? '#ffffff' : '#7a6650', map: painted?.map ?? null, bumpMap: painted?.bump ?? null, bumpScale: 3 }));
  }
  return materials.get(key)!;
}

// --- Geometry -----------------------------------------------------------------------------------------------------

interface Vertex { p: THREE.Vector3; u: number; v: number; c: THREE.Color }
const white = new THREE.Color(1, 1, 1);

/** Collects vertices and triangles for one material; seams of wrapped surfaces get their normals averaged so no line shows. */
class MeshBuilder {
  private positions: number[] = []; private uvs: number[] = []; private colours: number[] = []; private indices: number[] = []; private seams: [number, number][] = [];
  get count(): number { return this.positions.length / 3; }
  private vertex(vertex: Vertex): number { this.positions.push(vertex.p.x, vertex.p.y, vertex.p.z); this.uvs.push(vertex.u, vertex.v); this.colours.push(vertex.c.r, vertex.c.g, vertex.c.b); return this.count - 1; }
  /** A surface wrapped round once: `rows` + 1 rings of `columns` + 1 vertices (the last repeats the first). `flip` turns its faces over. */
  wrapped(rows: number, columns: number, at: (row: number, column: number) => Vertex, flip: boolean): number[][] {
    const grid: number[][] = [];
    for (let row = 0; row <= rows; row++) { grid.push([]); for (let column = 0; column <= columns; column++) grid[row].push(this.vertex(at(row, column))); this.seams.push([grid[row][0], grid[row][columns]]); }
    for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
      const a = grid[row][column], b = grid[row + 1][column], c = grid[row][column + 1], d = grid[row + 1][column + 1];
      if (flip) this.indices.push(a, c, b, c, d, b); else this.indices.push(a, b, c, b, d, c);
    }
    return grid;
  }
  /** A cap: a centre vertex and `rings` rings of `columns` + 1 vertices out to the rim; faced along `outward`. */
  disc(rings: number, columns: number, centre: Vertex, at: (ring: number, column: number) => Vertex, outward: THREE.Vector3): void {
    const middle = this.vertex(centre), grid: number[][] = [];
    for (let ring = 1; ring <= rings; ring++) { const row: number[] = []; for (let column = 0; column <= columns; column++) row.push(this.vertex(at(ring, column))); grid.push(row); this.seams.push([row[0], row[columns]]); }
    const first = this.indices.length;
    for (let column = 0; column < columns; column++) this.indices.push(middle, grid[0][column], grid[0][column + 1]);
    for (let ring = 0; ring < rings - 1; ring++) for (let column = 0; column < columns; column++) {
      const a = grid[ring][column], b = grid[ring + 1][column], c = grid[ring][column + 1], d = grid[ring + 1][column + 1];
      this.indices.push(a, b, c, b, d, c);
    }
    // Face it the right way: test the first fan triangle against `outward`.
    const p = (index: number) => new THREE.Vector3(this.positions[index * 3], this.positions[index * 3 + 1], this.positions[index * 3 + 2]);
    const [i0, i1, i2] = this.indices.slice(first, first + 3), normal = p(i1).sub(p(i0)).cross(p(i2).sub(p(i0)));
    if (normal.dot(outward) < 0) for (let index = first; index < this.indices.length; index += 3) { const swap = this.indices[index + 1]; this.indices[index + 1] = this.indices[index + 2]; this.indices[index + 2] = swap; }
  }
  /** A tapering branch or root along `points`, bark all round, closed at the tip: in bark, or with bare wood from `end` when it broke off. */
  limb(points: THREE.Vector3[], radii: number[], sides: number, tint: (step: number) => THREE.Color, end?: MeshBuilder): void {
    const frames = points.map((point, index) => {
      const along = points[Math.min(index + 1, points.length - 1)].clone().sub(points[Math.max(index - 1, 0)]).normalize();
      const reference = Math.abs(along.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
      const up = reference.addScaledVector(along, -reference.dot(along)).normalize();
      return { along, up, side: along.clone().cross(up) };
    });
    const lengths = [0]; for (let index = 1; index < points.length; index++) lengths.push(lengths[index - 1] + points[index].distanceTo(points[index - 1]));
    const girth = TAU * radii[0], around = Math.max(1, Math.round(girth / 0.45)), tile = girth / around;
    const ring = (index: number, column: number): Vertex => {
      const angle = column / sides * TAU, { up, side } = frames[index];
      return { p: points[index].clone().addScaledVector(up, Math.cos(angle) * radii[index]).addScaledVector(side, Math.sin(angle) * radii[index]), u: column / sides * around, v: lengths[index] / tile, c: tint(index / (points.length - 1)) };
    };
    this.wrapped(points.length - 1, sides, ring, true);
    const last = points.length - 1, tip = points[last].clone().addScaledVector(frames[last].along, radii[last] * 0.4);
    if (end) end.disc(1, sides, { p: tip, u: 0.5, v: 0.5, c: white }, (_, column) => ({ ...ring(last, column), u: 0.5 + 0.49 * Math.cos(column / sides * TAU), v: 0.5 + 0.49 * Math.sin(column / sides * TAU), c: white }), frames[last].along);
    else this.disc(1, sides, { p: tip, u: 0.5, v: lengths[last] / tile, c: tint(1) }, (_, column) => ring(last, column), frames[last].along);
  }
  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colours, 3));
    geometry.setIndex(this.indices);
    geometry.computeVertexNormals();
    const normal = geometry.getAttribute('normal') as THREE.BufferAttribute, sum = new THREE.Vector3();
    for (const [a, b] of this.seams) {
      sum.set(normal.getX(a) + normal.getX(b), normal.getY(a) + normal.getY(b), normal.getZ(a) + normal.getZ(b)).normalize();
      normal.setXYZ(a, sum.x, sum.y, sum.z); normal.setXYZ(b, sum.x, sum.y, sum.z);
    }
    return geometry;
  }
}

interface Knot { angle: number; at: number; size: number; amount: number }
/** Swelling of the bark over knots (metres) and how dark the knot is there (0-1). `distance` maps a knot to its distance from the point. */
function knotted(knots: Knot[], distance: (knot: Knot) => number): { swell: number; dark: number } {
  let swell = 0, dark = 0;
  for (const knot of knots) { const falloff = Math.exp(-Math.pow(distance(knot) / knot.size, 2)); swell += knot.amount * falloff; dark = Math.max(dark, smooth(0.35, 0.8, falloff)); }
  return { swell, dark };
}

/** Bark covered by one repeat of its texture, metres: the birch's has big features, so it is spread wider to hide the repeat. */
const tileOf = (wood: WoodKind) => wood === 'birch' ? 0.9 : 0.45;
const siteSeed = (site: WoodSite) => Math.floor(Math.abs(site.x * 7919.3 + site.z * 3571.7)) + 17;
const woodOf = (site: WoodSite): WoodKind => hash(site.x * 0.71, site.z * 1.3) < 0.3 ? 'birch' : 'conifer';
const cutStyleOf = (site: WoodSite, wood: WoodKind) => wood === 'birch' ? 'birch' : hash(site.z, site.x) < 0.5 ? 'pine' : 'spruce';
const mossTint = new THREE.Color(0.5, 0.74, 0.32), birchMoss = new THREE.Color(0.26, 0.36, 0.15), dampTint = new THREE.Color(0.62, 0.6, 0.56), birchFoot = new THREE.Color(0.3, 0.29, 0.27), knotTint = new THREE.Color(0.42, 0.36, 0.32);

// --- Stump --------------------------------------------------------------------------------------------------------

export interface StumpShape {
  /** Radius of the bark at height `height` (from the foot) and angle `angle` round the stump. */
  radiusAt(height: number, angle: number): number;
  /** Height of the saw cut where it meets the bark at `angle`. */
  rimAt(angle: number): number;
  /** The lowest point of the rim. */
  lowestRim: number;
}

interface StumpPlan extends StumpShape { wood: WoodKind; tilt: number; tiltAngle: number; roots: number[]; knots: Knot[]; mossAngle: number; random: () => number }

function stumpPlan(site: WoodSite): StumpPlan {
  const random = randomGenerator(siteSeed(site)), wood = woodOf(site), radius = site.radius, height = site.size;
  const tilt = 0.05 + random() * 0.14, tiltAngle = random() * TAU, phase = random() * TAU;
  const rootCount = 4 + Math.floor(random() * 3), roots = Array.from({ length: rootCount }, (_, index) => (index + 0.2 + random() * 0.6) / rootCount * TAU);
  const knots: Knot[] = Array.from({ length: 1 + Math.floor(random() * 3) }, () => ({ angle: random() * TAU, at: height * (0.3 + random() * 0.5), size: 0.03 + random() * 0.03, amount: 0.01 + random() * 0.015 }));
  const radiusAt = (h: number, angle: number) => {
    const up = clamp01(h / height), lobes = Math.min(1, roots.reduce((sum, root) => sum + Math.pow(Math.max(0, Math.cos(angle - root)), 8), 0));
    const flare = 1 + (0.12 + 0.3 * lobes) * Math.exp(-Math.max(0, h) / (0.07 + 0.12 * radius));
    const grain = 1 + 0.022 * Math.sin(angle * 6 + phase) + 0.014 * Math.sin(angle * 13 + phase * 2 + h * 8) + (ringNoise(angle, h * 6, 19, siteSeed(site)) - 0.5) * 0.04;
    return radius * (0.86 + 0.14 * Math.pow(1 - up, 1.5)) * flare * grain + knotted(knots, knot => Math.hypot(wrapAngle(angle - knot.angle) * radius, h - knot.at)).swell;
  };
  const rimAt = (angle: number) => height + tilt * radiusAt(height, angle) * Math.cos(angle - tiltAngle);
  return { wood, tilt, tiltAngle, roots, knots, mossAngle: random() * TAU, random, radiusAt, rimAt, lowestRim: height - tilt * radius * 1.1 };
}

export function stumpShape(site: WoodSite): StumpShape { return stumpPlan(site); }

/** The group's origin is the foot of the stump on the ground. */
export function createStump(site: WoodSite): THREE.Group {
  const group = new THREE.Group(), plan = stumpPlan(site), { random, radiusAt, rimAt } = plan, height = site.size, radius = site.radius;
  const bark = new MeshBuilder(), cut = new MeshBuilder(), columns = 48, rows = 14, foot = -0.08;
  const girth = TAU * radius, around = Math.max(1, Math.round(girth / tileOf(plan.wood))), tile = girth / around;
  const colour = (angle: number, h: number, dark: number) => {
    const c = white.clone();
    if (plan.wood === 'birch') c.lerp(birchFoot, 0.6 * (1 - smooth(0, height * 0.35, h)) * (0.6 + 0.4 * ringNoise(angle, h * 5, 13, 3)));
    const moss = Math.pow(Math.max(0, Math.cos(angle - plan.mossAngle)), 2) * (1 - smooth(0, height * 0.75, h)) * smooth(0.4, 0.65, ringNoise(angle, h * 9, 25, 11));
    c.lerp(plan.wood === 'birch' ? birchMoss : mossTint, moss * 0.75).lerp(dampTint, 1 - smooth(-0.02, 0.07, h)).lerp(knotTint, dark);
    return c;
  };
  const side = (row: number, column: number): Vertex => {
    const angle = column / columns * TAU, top = rimAt(angle), h = mix(foot, top, Math.pow(row / rows, 1.35)), r = radiusAt(h, angle);
    const dark = knotted(plan.knots, knot => Math.hypot(wrapAngle(angle - knot.angle) * radius, h - knot.at)).dark;
    return { p: new THREE.Vector3(Math.cos(angle) * r, h, Math.sin(angle) * r), u: column / columns * around, v: (h + 1) / tile, c: colour(angle, h, dark) };
  };
  bark.wrapped(rows, columns, side, false);
  // The saw cut: a plane, slightly tilted, meeting the bark exactly at the side's top ring.
  const cutY = (x: number, z: number) => height + plan.tilt * (x * Math.cos(plan.tiltAngle) + z * Math.sin(plan.tiltAngle));
  cut.disc(8, columns, { p: new THREE.Vector3(0, cutY(0, 0), 0), u: 0.5, v: 0.5, c: white }, (ring, column) => {
    const rim = side(rows, column).p, share = ring / 8, angle = column / columns * TAU, point = new THREE.Vector3(rim.x * share, 0, rim.z * share);
    point.y = ring === 8 ? rim.y : cutY(point.x, point.z) + (hash(ring * 7 + column, site.x) - 0.5) * 0.005;
    return { p: point, u: 0.5 + 0.5 * share * Math.cos(angle), v: 0.5 + 0.5 * share * Math.sin(angle), c: white };
  }, new THREE.Vector3(0, 1, 0));
  // Roots: they run out of the buttresses, sink and taper into the ground.
  for (const root of plan.roots) {
    const length = radius * (0.7 + random() * 0.9), bend = (random() - 0.5) * 0.5, start = radiusAt(0.1, root) * 0.6;
    const points = [0, 0.2, 0.45, 0.7, 1].map(t => {
      const angle = root + bend * t * t, reach = start + (radius * 0.45 + length) * t;
      return new THREE.Vector3(Math.cos(angle) * reach, mix(0.08, -0.16, Math.pow(t, 0.7)) + radius * 0.05 * Math.sin(t * Math.PI), Math.sin(angle) * reach);
    });
    bark.limb(points, [0.24, 0.19, 0.14, 0.1, 0.07].map(share => share * radius), 9, t => white.clone().lerp(dampTint, 0.4 + 0.4 * t));
  }
  // A tall stump may keep the broken stub of a low branch.
  if (height > 0.45 && random() < 0.5) {
    const angle = random() * TAU, h = height * (0.55 + random() * 0.2), r = radiusAt(h, angle), outward = new THREE.Vector3(Math.cos(angle), 0.55, Math.sin(angle)).normalize();
    const base = new THREE.Vector3(Math.cos(angle) * r * 0.75, h, Math.sin(angle) * r * 0.75), length = r * 0.25 + 0.07 + random() * 0.1, thick = 0.025 + random() * 0.02;
    bark.limb([0, 0.5, 1].map(t => base.clone().addScaledVector(outward, t * length)), [thick * 1.3, thick, thick * 0.8], 8, () => white.clone().lerp(knotTint, 0.3), cut);
  }
  const barkMesh = new THREE.Mesh(bark.build(), barkMaterial(plan.wood)), cutMesh = new THREE.Mesh(cut.build(), cutMaterial(cutStyleOf(site, plan.wood)));
  for (const mesh of [barkMesh, cutMesh]) { mesh.castShadow = mesh.receiveShadow = true; group.add(mesh); }
  group.position.set(site.x, site.y, site.z);
  group.rotation.y = site.yaw;
  group.updateMatrixWorld(true);
  return group;
}

// --- Log ----------------------------------------------------------------------------------------------------------

export interface LogShape {
  /** Point on the bark (in the log's own frame) at `t` along it (0 the butt, 1 the far end) and `angle` round it (0 on top, +pi/2 toward +z). */
  surface(t: number, angle: number): { point: THREE.Vector3; normal: THREE.Vector3 };
}

interface LogPlan extends LogShape {
  wood: WoodKind; random: () => number; knots: Knot[]; broken: boolean; mossy: number;
  spine(t: number): THREE.Vector3; frame(t: number): { along: THREE.Vector3; up: THREE.Vector3; side: THREE.Vector3 }; radiusAt(t: number, angle: number): number; girth(t: number): number;
}

function logPlan(site: WoodSite): LogPlan {
  const random = randomGenerator(siteSeed(site)), wood = woodOf(site), radius = site.radius, length = site.size;
  // A trunk is rarely straight: a gentle sweep to one side and a smaller S-wiggle.
  const bend = (random() - 0.5) * 0.08 * length, wiggle = (random() - 0.5) * 0.04 * length, wigglePhase = random() * TAU, taper = 0.18 + random() * 0.12;
  const girth = (t: number) => radius * (1 - taper * t) * (1 + 0.22 * Math.exp(-t * length / 0.3));
  const spine = (t: number) => new THREE.Vector3(-length / 2 + t * length, girth(t) * 0.8, bend * Math.sin(Math.PI * t) + wiggle * (Math.sin(TAU * t + wigglePhase) - Math.sin(wigglePhase)));
  const frame = (t: number) => {
    const along = spine(Math.min(1, t + 0.01)).sub(spine(Math.max(0, t - 0.01))).normalize();
    const up = new THREE.Vector3(0, 1, 0).addScaledVector(along, -along.y).normalize();
    return { along, up, side: along.clone().cross(up) };
  };
  const knots: Knot[] = Array.from({ length: 2 + Math.floor(random() * 3) }, () => ({ angle: (random() - 0.5) * 3.4, at: 0.15 + random() * 0.75, size: 0.04 + random() * 0.04, amount: 0.012 + random() * 0.018 }));
  const phase = random() * TAU, seed = siteSeed(site);
  const radiusAt = (t: number, angle: number) => girth(t) * (1 + 0.02 * Math.sin(angle * 5 + phase) + 0.015 * Math.sin(angle * 11 + t * length * 6) + (ringNoise(angle, t * length * 3, 13, seed) - 0.5) * 0.04)
    + knotted(knots, knot => Math.hypot(wrapAngle(angle - knot.angle) * radius, (t - knot.at) * length)).swell;
  const surface = (t: number, angle: number) => {
    const { up, side } = frame(t), normal = up.clone().multiplyScalar(Math.cos(angle)).addScaledVector(side, Math.sin(angle));
    return { point: spine(t).addScaledVector(normal, radiusAt(t, angle)), normal };
  };
  return { wood, random, knots, broken: random() < 0.35, mossy: random(), spine, frame, radiusAt, girth, surface };
}

export function logShape(site: WoodSite): LogShape { return logPlan(site); }

/** The group's origin is the log's middle on the ground, the log lies along local +x from its butt to its far end, which is sawn or broken. */
export function createLog(site: WoodSite): THREE.Group {
  const group = new THREE.Group(), plan = logPlan(site), { random } = plan, length = site.size, radius = site.radius;
  const bark = new MeshBuilder(), cut = new MeshBuilder(), columns = 36, rows = Math.max(16, Math.round(length / 0.09));
  const around = Math.max(1, Math.round(TAU * radius / tileOf(plan.wood))), tile = TAU * radius / around;
  // The butt is sawn on a slight slant; the far end is sawn too, or snapped off in splinters.
  const buttTilt = (random() - 0.5) * 0.5, buttAngle = random() * TAU, farTilt = (random() - 0.5) * 0.5, farAngle = random() * TAU, seed = siteSeed(site);
  const endShift = (end: 0 | 1, angle: number, r: number) => end === 0 ? buttTilt * r * Math.cos(angle - buttAngle)
    : plan.broken ? -r * (0.45 * (Math.cos(angle - farAngle) * 0.5 + 0.5) + 0.35 * hash(Math.round(angle * 4), seed)) : farTilt * r * Math.cos(angle - farAngle);
  const colour = (t: number, angle: number, dark: number) => {
    const c = white.clone(), top = Math.cos(angle);
    if (plan.wood === 'birch') c.lerp(birchFoot, 0.35 * smooth(0.3, 0.7, ringNoise(angle, t * length * 2, 13, seed + 5)));
    const moss = smooth(0.1, 0.7, top) * smooth(0.45 - plan.mossy * 0.15, 0.62 - plan.mossy * 0.15, ringNoise(angle, t * length * 4, 19, seed + 9));
    c.lerp(plan.wood === 'birch' ? birchMoss : mossTint, moss * (plan.wood === 'birch' ? 0.55 : 0.8)).lerp(dampTint, smooth(-0.2, -0.75, top)).lerp(knotTint, dark);
    return c;
  };
  const ring = (row: number, column: number): Vertex => {
    const t = row / rows, angle = column / columns * TAU, r = plan.radiusAt(t, angle), { point } = plan.surface(t, angle);
    if (row === 0 || row === rows) point.addScaledVector(plan.frame(t).along, endShift(row === 0 ? 0 : 1, angle, r));
    const dark = knotted(plan.knots, knot => Math.hypot(wrapAngle(angle - knot.angle) * radius, (t - knot.at) * length)).dark;
    return { p: point, u: column / columns * around, v: t * length / tile, c: colour(t, angle, dark) };
  };
  bark.wrapped(rows, columns, ring, true);
  // End faces, in the cut texture: each rim ring is the side's own end ring.
  for (const end of [0, 1] as const) {
    const t = end, { along } = plan.frame(t), centre = plan.spine(t), outward = along.clone().multiplyScalar(end ? 1 : -1);
    const middle = centre.clone().addScaledVector(along, end && plan.broken ? -radius * 0.45 : endShift(end, 0, 0));
    cut.disc(6, columns, { p: middle, u: 0.5, v: 0.5, c: white }, (step, column) => {
      const rim = ring(end * rows, column).p, share = step / 6, angle = column / columns * TAU, point = middle.clone().lerp(rim, share);
      // A snapped end is all splinters: the wood stands out in ragged tongues between the rim and the core.
      if (end && plan.broken && step < 6) point.addScaledVector(along, (hash(step * 5 + column, seed) - 0.3) * radius * 0.35);
      return { p: point, u: 0.5 + 0.5 * share * Math.cos(angle) * (end ? 1 : -1), v: 0.5 + 0.5 * share * Math.sin(angle), c: white };
    }, outward);
  }
  // Branches: stubs broken off short, and a dead limb or two; they lean toward the far end, where the crown was, and never into the ground.
  const branches = 3 + Math.floor(random() * 4), limbs = random() < 0.6 ? 1 + Math.floor(random() * 2) : 0;
  for (let index = 0; index < branches + limbs; index++) {
    const long = index >= branches, t = long ? 0.45 + random() * 0.45 : 0.15 + random() * 0.8, angle = (random() - 0.5) * 3.2;
    const { point, normal } = plan.surface(t, angle), { along } = plan.frame(t), girth = plan.girth(t);
    const lean = long ? 0.6 + random() * 0.4 : 0.35 + random() * 0.5, direction = normal.clone().multiplyScalar(Math.cos(lean)).addScaledVector(along, Math.sin(lean));
    direction.y += 0.25; direction.normalize();
    const reach = long ? 0.45 + random() * 0.55 : 0.05 + random() * 0.2, thick = Math.min(0.06, girth * (long ? 0.2 : 0.18 + random() * 0.12));
    const sag = long ? 0.1 + random() * 0.15 : 0, steps = long ? 6 : 3;
    const points = Array.from({ length: steps + 1 }, (_, step) => {
      const s = step / steps, p = point.clone().addScaledVector(normal, -girth * 0.25).addScaledVector(direction, s * (reach + girth * 0.25));
      p.y = Math.max(0.03, p.y - sag * s * s);
      return p;
    });
    const radii = points.map((_, step) => long ? mix(thick, 0.006, Math.pow(step / steps, 0.8)) : mix(thick * 1.25, thick * 0.75, step / steps));
    bark.limb(points, radii, long ? 7 : 8, () => white.clone().lerp(knotTint, 0.25), long ? undefined : cut);
  }
  const barkMesh = new THREE.Mesh(bark.build(), barkMaterial(plan.wood)), cutMesh = new THREE.Mesh(cut.build(), cutMaterial(cutStyleOf(site, plan.wood)));
  for (const mesh of [barkMesh, cutMesh]) { mesh.castShadow = mesh.receiveShadow = true; group.add(mesh); }
  group.position.set(site.x, site.y, site.z);
  group.rotation.set(0, site.yaw, site.pitch, 'YZX');
  group.updateMatrixWorld(true);
  return group;
}

// --- Loose wood ---------------------------------------------------------------------------------------------------

/**
 * A dead branch or a forked bough lying loose (on a shore, in the shallows): a tapering limb along `points` with `radii`, in old
 * conifer bark, greyed and wet toward `damp` (0..1 along it); side forks branch off it. The points are in the group's own frame.
 */
export function createBranch(points: THREE.Vector3[], radii: number[], forks: { points: THREE.Vector3[]; radii: number[] }[] = [], damp = 0.5): THREE.Group {
  const group = new THREE.Group(), bark = new MeshBuilder(), cut = new MeshBuilder();
  const grey = new THREE.Color(0.78, 0.76, 0.72);
  const tint = (t: number) => white.clone().lerp(grey, 0.5).lerp(dampTint, damp * t);
  bark.limb(points, radii, 10, tint, cut);
  for (const fork of forks) bark.limb(fork.points, fork.radii, 7, tint, cut);
  const barkMesh = new THREE.Mesh(bark.build(), barkMaterial('conifer')), cutMesh = new THREE.Mesh(cut.build(), cutMaterial('pine'));
  for (const mesh of [barkMesh, cutMesh]) { mesh.castShadow = mesh.receiveShadow = true; group.add(mesh); }
  return group;
}

// --- Driftwood ----------------------------------------------------------------------------------------------------

/**
 * Driftwood, u around a limb and v along it: the bark long gone, silver-grey wood worn smooth, with the grain standing out as
 * fine raised ribs between dark, eroded grooves, a few long checks and brown stains where it lay in the silt.
 */
function driftwoodGrain(u: number, v: number, out: Pixel): void {
  const seed = 61, warp = (fbm(u, v, 3, 3, seed) - 0.5) * 2.2, across = u * 26 + warp + (fbm(u, v, 9, 2, seed + 4) - 0.5) * 0.8;
  const rib = 1 - Math.abs((across - Math.floor(across)) * 2 - 1), groove = 1 - smooth(0.08, 0.32, rib);
  const check = (1 - smooth(0.0, 0.06, Math.abs(fbm(u, v, 5, 2, seed + 9) - 0.5))) * smooth(0.55, 0.7, fbm(u * 0.5, v, 2, 2, seed + 13));
  const tone = fbm(u, v, 4, 3, seed + 21), stain = smooth(0.58, 0.78, fbm(u, v, 3, 3, seed + 33)), fine = fbm(u, v, 48, 2, seed + 41);
  let r = mix(118, 92, tone), g = mix(106, 82, tone), b = mix(90, 68, tone);
  r = mix(r, 84, stain * 0.7); g = mix(g, 64, stain * 0.7); b = mix(b, 44, stain * 0.7);
  const dark = Math.max(groove * 0.55, check * 0.85);
  r = mix(r, 46, dark); g = mix(g, 40, dark); b = mix(b, 34, dark);
  const shade = 0.86 + 0.24 * fine;
  out[0] = r * shade; out[1] = g * shade; out[2] = b * shade; out[3] = 0.72 - groove * 0.4 - check * 0.35 + (fine - 0.5) * 0.08;
}

/** Driftwood material; below `waterLevel` the wood is soaked dark and carries an olive film of algae, with a dark wet band just above. */
function driftwoodMaterial(waterLevel: number): THREE.Material {
  const key = `driftwood:${waterLevel}`;
  if (!materials.has(key)) {
    const painted = cached('driftwood', () => paintWood(512, driftwoodGrain));
    const material = new THREE.MeshStandardMaterial({
      name: 'driftwood', vertexColors: true, roughness: 0.9, color: painted ? '#ffffff' : '#8a8172', map: painted?.map ?? null, bumpMap: painted?.bump ?? null, bumpScale: 3,
    });
    material.onBeforeCompile = shader => {
      shader.uniforms.uWoodWater = { value: waterLevel };
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vWoodY;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWoodY = (modelMatrix * vec4(transformed, 1.0)).y;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vWoodY;\nuniform float uWoodWater;')
        .replace('#include <color_fragment>', `#include <color_fragment>
float woodUnder = smoothstep(0.0, -0.06, vWoodY - uWoodWater);
float woodBand = smoothstep(0.12, 0.0, vWoodY - uWoodWater) * (1.0 - woodUnder);
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.55, woodBand);
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.42, 0.4, 0.27), woodUnder * 0.85);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.5, smoothstep(0.12, 0.0, vWoodY - uWoodWater));');
    };
    material.customProgramCacheKey = () => 'driftwood';
    materials.set(key, material);
  }
  return materials.get(key)!;
}

/**
 * A snag of driftwood: bent, branching limbs or roots (each `points` with `radii`, world positions), bare grey wood with every end
 * broken or sawn off square, showing pale wood. The first limb's base is capped too (it is where the piece was cut from the tree);
 * the others start inside the limb they grow from. `tint` shades the whole piece (some are paler, some browner).
 */
export function createDriftwood(limbs: { points: THREE.Vector3[]; radii: number[] }[], waterLevel: number, tint = white): THREE.Group {
  const group = new THREE.Group(), wood = new MeshBuilder(), cut = new MeshBuilder();
  limbs.forEach((limb, index) => {
    const sides = limb.radii[0] > 0.1 ? 11 : limb.radii[0] > 0.05 ? 9 : 7;
    wood.limb(limb.points, limb.radii, sides, () => tint, cut);
    if (index === 0 && limb.points.length > 1) {
      const base = limb.points[0], back = base.clone().sub(limb.points[1]).normalize();
      wood.limb([limb.points[1].clone().lerp(base, 0.5), base.clone().addScaledVector(back, limb.radii[0] * 0.05)], [limb.radii[0] * 0.98, limb.radii[0]], sides, () => tint, cut);
    }
  });
  const woodMesh = new THREE.Mesh(wood.build(), driftwoodMaterial(waterLevel)), cutMesh = new THREE.Mesh(cut.build(), cutMaterial('spruce'));
  for (const mesh of [woodMesh, cutMesh]) { mesh.castShadow = mesh.receiveShadow = true; group.add(mesh); }
  return group;
}
