import * as THREE from 'three';
import { bog, bogField, hummocks, poolField, tussocks } from './bog';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createGrassGeometry } from './models';

/** The bog's plants and water as meshes: sphagnum cushions, sedge tussocks, cotton grass and thick wet grass, and the pools' water sheet. */

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Accumulates vertex-coloured triangles into one geometry. */
class Pieces {
  positions: number[] = []; colours: number[] = [];
  triangle(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, ca: THREE.Color, cb = ca, cc = ca): void {
    for (const [point, tone] of [[a, ca], [b, cb], [c, cc]] as const) { this.positions.push(point.x, point.y, point.z); this.colours.push(tone.r, tone.g, tone.b); }
  }
  /** A flat blade along a polyline, `width` at the base narrowing to a point, facing across `side`. */
  blade(points: THREE.Vector3[], side: THREE.Vector3, width: number, base: THREE.Color, tip: THREE.Color): void {
    const count = points.length - 1;
    for (let step = 0; step < count; step++) {
      const w0 = width * (1 - step / count), w1 = width * (1 - (step + 1) / count) + 0.0015, a = points[step], b = points[step + 1];
      const c0 = base.clone().lerp(tip, step / count), c1 = base.clone().lerp(tip, (step + 1) / count);
      const a0 = a.clone().addScaledVector(side, w0), a1 = a.clone().addScaledVector(side, -w0), b0 = b.clone().addScaledVector(side, w1), b1 = b.clone().addScaledVector(side, -w1);
      this.triangle(a0, a1, b0, c0, c0, c1); this.triangle(a1, b1, b0, c0, c1, c1);
    }
  }
  geometry(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colours, 3));
    geometry.computeVertexNormals();
    return geometry;
  }
}
function generator(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
}
const tone = (value: THREE.ColorRepresentation, random: () => number, jitter = 0.06) => new THREE.Color(value).offsetHSL((random() - 0.5) * jitter * 0.4, 0, (random() - 0.5) * jitter);

/** A low, flat cushion of sphagnum, unit radius and unit height; its UVs are a top-down projection so the moss texture lies evenly over it. */
export function mossCushionGeometry(): THREE.BufferGeometry {
  const geometry = new THREE.SphereGeometry(1, 20, 6, 0, Math.PI * 2, 0, Math.PI / 2), positions = geometry.getAttribute('position'), uv = geometry.getAttribute('uv'), colours: number[] = [];
  const random = generator(771), rim = new THREE.Color('#6b6440'), crown = new THREE.Color('#ffffff');
  for (let index = 0; index < positions.count; index++) {
    const x = positions.getX(index), y = positions.getY(index), z = positions.getZ(index), angle = Math.atan2(z, x);
    // An uneven outline and a gently lumpy top; the rim is pulled below the ground so no edge shows.
    const lobes = 1 + Math.sin(angle * 3 + 1.3) * 0.12 + Math.sin(angle * 5 + 0.4) * 0.07 + (random() - 0.5) * 0.03;
    const top = y > 0.02 ? y * (0.85 + Math.sin(x * 5 + z * 3) * 0.1 + (random() - 0.5) * 0.08) : -0.4;
    positions.setXYZ(index, x * lobes, top, z * lobes);
    uv.setXY(index, x * lobes * 1.6 + 0.5, z * lobes * 1.6 + 0.5);
    // The edges are browner where the moss thins onto bare peat.
    const shade = rim.clone().lerp(crown, Math.min(1, Math.max(0, y) * 2.2));
    colours.push(shade.r, shade.g, shade.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** Sphagnum seen close: a mat of little star-shaped heads, yellow-green in the light, with dark wet gaps between. Tiles seamlessly. */
function mossTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 256, canvas = document.createElement('canvas'), context = canvas.getContext('2d');
  if (!context) return null;
  canvas.width = canvas.height = size;
  const random = generator(5303);
  context.fillStyle = '#3f4a1f'; context.fillRect(0, 0, size, size);
  const head = (x: number, y: number, radius: number, light: string, dark: string) => {
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
      const cx = x + dx, cy = y + dy;
      if (cx < -radius || cx > size + radius || cy < -radius || cy > size + radius) continue;
      const gradient = context.createRadialGradient(cx, cy, 0, cx, cy, radius);
      gradient.addColorStop(0, light); gradient.addColorStop(0.55, dark); gradient.addColorStop(1, 'rgba(40,48,20,0)');
      context.fillStyle = gradient; context.beginPath();
      // Five to seven short branches round each head, so it reads as a star rather than a dot.
      const arms = 5 + Math.floor(random() * 3), turn = random() * Math.PI;
      for (let step = 0; step <= arms * 2; step++) {
        const angle = turn + step / (arms * 2) * Math.PI * 2, reach = step % 2 ? radius * 0.55 : radius;
        if (step) context.lineTo(cx + Math.cos(angle) * reach, cy + Math.sin(angle) * reach); else context.moveTo(cx + Math.cos(angle) * reach, cy + Math.sin(angle) * reach);
      }
      context.fill();
    }
  };
  const palettes: [string, string][] = [['#c9cf72', '#7f9338'], ['#b5c25e', '#6d822e'], ['#d6cf7e', '#8d9440'], ['#a9bb55', '#5f7628'], ['#c7a46a', '#8a6a3a']];
  for (let index = 0; index < 2600; index++) {
    const palette = palettes[random() < 0.04 ? 4 : Math.floor(random() * 4)];
    head(random() * size, random() * size, 4 + random() * 5, palette[0], palette[1]);
  }
  const result = new THREE.CanvasTexture(canvas);
  result.colorSpace = THREE.SRGBColorSpace; result.wrapS = result.wrapT = THREE.RepeatWrapping; result.anisotropy = 4;
  return result;
}

/** The bog floor seen from standing height, one tile about 2.5 m across: olive-brown peat, sphagnum lawns spreading over it in soft-edged
 *  patches, dark wet hollows, a few dead sedge stalks, and only here and there a fallen birch or willow leaf. Tiles seamlessly. */
export function bogGroundTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 512, canvas = document.createElement('canvas'), context = canvas.getContext('2d');
  if (!context) return null;
  canvas.width = canvas.height = size * 2;
  const random = generator(6127);
  // Drawn at 512 and scaled up, so the sizes below read as for a 512 tile.
  context.scale(2, 2);
  // Draws a shape at a point and at its wrapped copies, so nothing is cut at the tile's edge.
  const wrapped = (x: number, y: number, reach: number, draw: (cx: number, cy: number) => void) => {
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
      const cx = x + dx, cy = y + dy;
      if (cx > -reach && cx < size + reach && cy > -reach && cy < size + reach) draw(cx, cy);
    }
  };
  const blot = (x: number, y: number, radius: number, colour: string) => wrapped(x, y, radius, (cx, cy) => {
    const gradient = context.createRadialGradient(cx, cy, 0, cx, cy, radius);
    gradient.addColorStop(0, colour); gradient.addColorStop(1, colour.replace(/[\d.]+\)$/, '0)'));
    context.fillStyle = gradient; context.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
  });
  context.fillStyle = '#5a5232'; context.fillRect(0, 0, size, size);
  // Peat mottling: darker wet patches and paler dry ones.
  for (let index = 0; index < 90; index++) blot(random() * size, random() * size, 20 + random() * 45, random() < 0.5 ? 'rgba(52,44,26,0.35)' : 'rgba(120,108,64,0.28)');
  // Sphagnum lawns: broad soft greens, then the moss heads themselves, crowded inside the lawns and sparse between them.
  const lawns = Array.from({ length: 9 }, () => ({ x: random() * size, y: random() * size, r: 60 + random() * 90 }));
  for (const lawn of lawns) blot(lawn.x, lawn.y, lawn.r * 1.2, 'rgba(110,126,52,0.4)');
  const lawnAt = (x: number, y: number) => lawns.some(lawn => { const dx = Math.abs(x - lawn.x), dy = Math.abs(y - lawn.y); return Math.hypot(Math.min(dx, size - dx), Math.min(dy, size - dy)) < lawn.r; });
  // Each head about a centimetre across: a darker rosette with a paler bud at its centre, packed edge to edge inside the lawns.
  const heads: [string, string][] = [['#b9c466', '#6f8436'], ['#a8bb58', '#5f752c'], ['#c6c272', '#848a3c'], ['#99ae50', '#566c28'], ['#b08458', '#74522f']];
  for (let index = 0; index < 52000; index++) {
    const x = random() * size, y = random() * size;
    if (!lawnAt(x, y) && random() < 0.6) continue;
    const [light, dark] = heads[random() < 0.05 ? 4 : Math.floor(random() * 4)], radius = 0.9 + random() * 0.9;
    wrapped(x, y, radius, (cx, cy) => {
      context.fillStyle = dark; context.beginPath(); context.arc(cx, cy, radius, 0, Math.PI * 2); context.fill();
      context.fillStyle = light; context.beginPath(); context.arc(cx - radius * 0.15, cy - radius * 0.15, radius * 0.5, 0, Math.PI * 2); context.fill();
    });
  }
  // Dead sedge and grass stalks lying across the peat.
  context.lineCap = 'round';
  for (let index = 0; index < 160; index++) {
    const x = random() * size, y = random() * size, angle = random() * Math.PI, length = 14 + random() * 40, bend = (random() - 0.5) * 10;
    context.strokeStyle = `rgba(${150 + random() * 40},${130 + random() * 30},${80 + random() * 20},${0.35 + random() * 0.35})`; context.lineWidth = 1 + random() * 1.2;
    wrapped(x, y, length, (cx, cy) => {
      context.beginPath(); context.moveTo(cx, cy);
      context.quadraticCurveTo(cx + Math.cos(angle) * length / 2 - Math.sin(angle) * bend, cy + Math.sin(angle) * length / 2 + Math.cos(angle) * bend, cx + Math.cos(angle) * length, cy + Math.sin(angle) * length);
      context.stroke();
    });
  }
  // A handful of fallen leaves, small and muted: birch yellow and willow brown, nothing like the forest's carpet.
  for (let index = 0; index < 7; index++) {
    const x = random() * size, y = random() * size, angle = random() * Math.PI, length = 9 + random() * 6, colour = ['#a8883e', '#8a6a3a', '#9b7a3c', '#7d6234'][Math.floor(random() * 4)];
    wrapped(x, y, length, (cx, cy) => {
      context.save(); context.translate(cx, cy); context.rotate(angle); context.fillStyle = colour;
      context.beginPath(); context.ellipse(0, 0, length / 2, length / 3.4, 0, 0, Math.PI * 2); context.fill();
      context.strokeStyle = 'rgba(70,52,28,0.6)'; context.lineWidth = 0.8; context.beginPath(); context.moveTo(-length / 2, 0); context.lineTo(length / 2 + 2, 0); context.stroke();
      context.restore();
    });
  }
  const result = new THREE.CanvasTexture(canvas);
  result.colorSpace = THREE.SRGBColorSpace; result.wrapS = result.wrapT = THREE.RepeatWrapping; result.anisotropy = 8;
  return result;
}

/** A patch of haircap moss (Polytrichum): a crowd of stiff little stems, each a dark green star of needle leaves at the top, a few carrying a
 *  capsule on a red-brown stalk. Unit footprint about 0.5 m across, 6 cm tall. */
export function haircapGeometry(): THREE.BufferGeometry {
  const pieces = new Pieces(), random = generator(3391);
  for (let stem = 0; stem < 46; stem++) {
    const angle = random() * Math.PI * 2, reach = Math.sqrt(random()) * 0.24, base = V(Math.cos(angle) * reach, -0.01, Math.sin(angle) * reach), height = 0.03 + random() * 0.035;
    const green = tone(random() > 0.3 ? '#355522' : '#4c6a2a', random, 0.08), brown = tone('#5a4a2a', random);
    const top = base.clone().add(V((random() - 0.5) * 0.01, height, (random() - 0.5) * 0.01));
    pieces.blade([base, top], V(1, 0, 0), 0.003, brown, green); pieces.blade([base, top], V(0, 0, 1), 0.003, brown, green);
    // The star: six needle leaves splayed out and up from the tip.
    for (let leaf = 0; leaf < 6; leaf++) {
      const turn = leaf / 6 * Math.PI * 2 + random(), out = V(Math.cos(turn), 0.45, Math.sin(turn)).normalize(), side = V(-Math.sin(turn), 0, Math.cos(turn));
      const from = top.clone().add(V(0, -0.012, 0)), tip = from.clone().addScaledVector(out, 0.016 + random() * 0.008);
      pieces.triangle(from.clone().addScaledVector(side, 0.0025), from.clone().addScaledVector(side, -0.0025), tip, green.clone().multiplyScalar(0.8), green.clone().multiplyScalar(0.8), green.clone().offsetHSL(0, 0, 0.08));
    }
    if (random() < 0.15) {
      // A sporophyte: a thin red-brown seta with a small angular capsule, nodding.
      const seta = [top.clone(), top.clone().add(V(0.004, 0.04, 0)), top.clone().add(V(0.01, 0.07, 0.002))], red = tone('#8a4a2a', random);
      pieces.blade(seta, V(1, 0, 0), 0.0012, red, red); pieces.blade(seta, V(0, 0, 1), 0.0012, red, red);
      const capsule = seta[2], gold = tone('#9a7a3a', random);
      pieces.triangle(capsule.clone().add(V(-0.003, 0, 0)), capsule.clone().add(V(0.003, 0, 0)), capsule.clone().add(V(0.006, -0.008, 0)), gold);
      pieces.triangle(capsule.clone().add(V(0, 0, -0.003)), capsule.clone().add(V(0, 0, 0.003)), capsule.clone().add(V(0.006, -0.008, 0)), gold);
    }
  }
  return pieces.geometry();
}

/** A sedge tussock: a dense fountain of long, narrow, arching leaves, a few of last year's gone to straw. About 0.6 m tall. */
export function sedgeGeometry(): THREE.BufferGeometry {
  const pieces = new Pieces(), random = generator(4421);
  for (let leaf = 0; leaf < 38; leaf++) {
    const turn = random() * Math.PI * 2, height = 0.35 + random() * 0.4, arch = 0.12 + random() * 0.4, dead = random() < 0.2;
    const out = V(Math.cos(turn), 0, Math.sin(turn)), side = V(-Math.sin(turn), 0, Math.cos(turn)), root = out.clone().multiplyScalar(random() * 0.07);
    const points = [0, 1, 2, 3, 4, 5].map(step => {
      const s = step / 5;
      // Rises steeply, then the outer half bows over and droops.
      return root.clone().addScaledVector(out, arch * s * s * height * 1.6).add(V(0, height * Math.sin(s * Math.PI * 0.5) * (1 - arch * 0.55 * s * s), 0));
    });
    const base = dead ? tone('#8d7d4c', random) : tone(random() > 0.4 ? '#3e5a22' : '#4b6528', random), tip = dead ? tone('#c5b47a', random) : tone(random() > 0.5 ? '#7d9a3e' : '#93a24a', random);
    pieces.blade(points, side, 0.006 + random() * 0.004, base, tip);
  }
  return pieces.geometry();
}

/** A clump of hare's-tail cotton grass: thin stalks, each with a white tuft of seed hairs, over a few fine leaves. About 0.45 m tall. */
export function cottonGrassGeometry(): THREE.BufferGeometry {
  const pieces = new Pieces(), random = generator(9061), heads: THREE.BufferGeometry[] = [];
  for (let leaf = 0; leaf < 14; leaf++) {
    const turn = random() * Math.PI * 2, height = 0.12 + random() * 0.14, out = V(Math.cos(turn), 0, Math.sin(turn)), side = V(-Math.sin(turn), 0, Math.cos(turn));
    const points = [0, 1, 2, 3].map(step => { const s = step / 3; return out.clone().multiplyScalar(0.02 + s * s * 0.08).add(V(0, height * s, 0)); });
    pieces.blade(points, side, 0.004, tone('#4d6527', random), tone('#8c9a45', random));
  }
  const white = new THREE.Color('#f6f4ea'), cream = new THREE.Color('#cfc9ad');
  for (let stalk = 0; stalk < 8; stalk++) {
    const turn = random() * Math.PI * 2, lean = 0.02 + random() * 0.08, height = 0.3 + random() * 0.18, out = V(Math.cos(turn), 0, Math.sin(turn)), side = V(-Math.sin(turn), 0, Math.cos(turn));
    const root = out.clone().multiplyScalar(random() * 0.05), points = [0, 1, 2, 3].map(step => root.clone().addScaledVector(out, lean * (step / 3) ** 2).add(V(0, height * step / 3, 0)));
    const stem = tone('#5f6f33', random), stemTip = tone('#7a7a44', random);
    pieces.blade(points, side, 0.0022, stem, stemTip); pieces.blade(points, out, 0.0022, stem, stemTip);
    // The seed head: a small soft ball of white hairs, a little taller than wide, creamier underneath, with smooth (radial) shading.
    const radius = 0.011 + random() * 0.005, centre = points[3].clone().add(V(0, radius, 0)), ball = new THREE.IcosahedronGeometry(1, 1);
    ball.deleteAttribute('uv');
    const ballPositions = ball.getAttribute('position'), normals: number[] = [], colours: number[] = [];
    for (let index = 0; index < ballPositions.count; index++) {
      const x = ballPositions.getX(index), y = ballPositions.getY(index), z = ballPositions.getZ(index), fluff = 1 + (random() - 0.5) * 0.25;
      normals.push(x, y, z);
      const shade = cream.clone().lerp(white, (y + 1) / 2); colours.push(shade.r, shade.g, shade.b);
      ballPositions.setXYZ(index, centre.x + x * radius * fluff, centre.y + y * radius * 1.3 * fluff, centre.z + z * radius * fluff);
    }
    ball.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    ball.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
    heads.push(ball);
  }
  const leaves = pieces.geometry(), result = mergeGeometries([leaves, ...heads])!;
  [leaves, ...heads].forEach(geometry => geometry.dispose());
  return result;
}

/** The water of every pool as one flat sheet at `level`. Its outer edge runs a little beyond the shore and is hidden under the ground, so the
 *  visible waterline is wherever the ragged peat meets the surface. */
export function bogWaterGeometry(level: number, step = 0.25): THREE.BufferGeometry {
  const x0 = bog.x - bog.rx - 2, z0 = bog.z - bog.rz - 2, columns = Math.ceil((bog.rx * 2 + 4) / step), rows = Math.ceil((bog.rz * 2 + 4) / step);
  const field: number[] = [];
  for (let row = 0; row <= rows; row++) for (let column = 0; column <= columns; column++) field.push(poolField(x0 + column * step, z0 + row * step));
  const positions: number[] = [], indices: number[] = [], vertexOf = new Map<number, number>();
  const vertex = (column: number, row: number) => {
    const key = row * (columns + 1) + column;
    let index = vertexOf.get(key);
    if (index === undefined) { index = positions.length / 3; positions.push(x0 + column * step, level, z0 + row * step); vertexOf.set(key, index); }
    return index;
  };
  for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
    const corners = [row * (columns + 1) + column, row * (columns + 1) + column + 1, (row + 1) * (columns + 1) + column, (row + 1) * (columns + 1) + column + 1];
    if (Math.min(...corners.map(corner => field[corner])) > 1.02) continue;
    const a = vertex(column, row), b = vertex(column + 1, row), c = vertex(column, row + 1), d = vertex(column + 1, row + 1);
    indices.push(a, c, b, b, c, d);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export type BogPlant = 'sphagnum' | 'haircap' | 'sedge' | 'cottongrass';
export interface BogPlantSite { kind: BogPlant; x: number; y: number; z: number; scale: number }
interface Placement { x: number; y: number; z: number; yaw: number; sx: number; sy: number; sz: number; colour: THREE.Color }

/**
 * Plants the bog: a carpet of sphagnum cushions (thickest on the hummocks and round the pools), sedge tussocks on the islands and in the
 * shallows, drifts of cotton grass, and thick wet grass everywhere between. `ground` is the terrain height, `water` the pools' level.
 */
export class BogFlora {
  readonly group = new THREE.Group();
  readonly sites: BogPlantSite[] = [];
  private readonly meshes: { mesh: THREE.InstancedMesh; full: number }[] = [];

  constructor(ground: (x: number, z: number) => number, water: number, random: () => number) {
    this.group.name = 'bog-flora';
    const depth = (x: number, z: number) => water - ground(x, z);
    // Thins out over the outer third of the bog, so the plants fade into the forest instead of stopping at a line.
    const inside = (x: number, z: number) => { const field = bogField(x, z); return field < 0.7 || (field < 1.2 && random() > (field - 0.7) / 0.5); };
    const somewhere = () => ({ x: bog.x + (random() * 2 - 1) * (bog.rx + 2), z: bog.z + (random() * 2 - 1) * (bog.rz + 2) });
    // The lowest ground under a footprint, so a cushion never floats off a slope.
    const settle = (x: number, z: number, radius: number) => Math.min(ground(x, z), ...[0, 1, 2, 3, 4, 5].map(side => ground(x + Math.cos(side * 1.047) * radius * 0.7, z + Math.sin(side * 1.047) * radius * 0.7)));

    // Sphagnum: lawns round the pools and on the hummocks, scattered cushions elsewhere; green, yellow-green and a few rusty red ones.
    const moss: Placement[] = [], mossTones = ['#d8dcb0', '#e2e0b4', '#cfd8a8', '#e8dcae', '#d9c2a6'];
    const addMoss = (x: number, z: number, radius: number) => {
      if (depth(x, z) > -0.005) return;
      const stretch = 0.7 + random() * 0.6, y = settle(x, z, radius) - 0.01;
      const pick = mossTones[random() < 0.06 ? 4 : Math.floor(random() * 4)];
      moss.push({ x, y, z, yaw: random() * Math.PI * 2, sx: radius * stretch, sy: radius * (0.1 + random() * 0.1) + 0.02, sz: radius / stretch, colour: tone(pick, random, 0.08) });
    };
    for (const hummock of hummocks) for (let index = 0; index < 7; index++) {
      const angle = random() * Math.PI * 2, reach = Math.sqrt(random()) * hummock.radius * 1.2;
      addMoss(hummock.x + Math.cos(angle) * reach, hummock.z + Math.sin(angle) * reach, 0.25 + random() * 0.3);
    }
    for (let attempt = 0; attempt < 9000 && moss.length < 1300; attempt++) {
      const { x, z } = somewhere();
      if (!inside(x, z)) continue;
      const shore = poolField(x, z);
      if (shore > 1.6 && random() < 0.6) continue;
      addMoss(x, z, 0.18 + random() * 0.3);
      if (moss.length % 3 === 0) this.sites.push({ kind: 'sphagnum', x, y: ground(x, z), z, scale: 1 });
    }

    // Haircap moss: dark green patches on the drier peat between the sphagnum, often at the foot of a hummock.
    const haircap: Placement[] = [];
    for (let attempt = 0; attempt < 5000 && haircap.length < 650; attempt++) {
      const { x, z } = somewhere();
      if (!inside(x, z) || poolField(x, z) < 1.25 || depth(x, z) > -0.03) continue;
      const s = 0.6 + random() * 0.9, stretch = 0.7 + random() * 0.6;
      haircap.push({ x, y: settle(x, z, s * 0.25), z, yaw: random() * Math.PI * 2, sx: s * stretch, sy: 0.8 + random() * 0.5, sz: s / stretch, colour: tone('#ffffff', random, 0.1) });
      if (haircap.length % 4 === 0) this.sites.push({ kind: 'haircap', x, y: ground(x, z), z, scale: s });
    }

    // Sedge: a big clump crowning every tussock, a fringe in the shallows and along the shores, and loose clumps across the peat.
    const sedge: Placement[] = [];
    const addSedge = (x: number, z: number, scale: number, maxDepth = 0.12) => {
      if (depth(x, z) > maxDepth) return;
      const s = scale * (0.8 + random() * 0.45);
      sedge.push({ x, y: ground(x, z) - 0.02, z, yaw: random() * Math.PI * 2, sx: s * (0.9 + random() * 0.3), sy: s, sz: s * (0.9 + random() * 0.3), colour: tone('#ffffff', random, 0.12) });
      this.sites.push({ kind: 'sedge', x, y: ground(x, z), z, scale: s });
    };
    for (const tussock of tussocks) addSedge(tussock.x, tussock.z, 1.25, 0.5);
    for (let attempt = 0; attempt < 6000 && sedge.length < 1100; attempt++) {
      const { x, z } = somewhere();
      if (!inside(x, z)) continue;
      const shore = poolField(x, z);
      // Most sedge stands right at the water: half the tries are thrown away unless they land near a shore.
      if (shore > 1.5 && random() < 0.6) continue;
      addSedge(x, z, shore < 1.2 ? 1.05 : 0.8);
    }

    // Cotton grass in drifts: white heads crowded on the wet lawns, thinning out from each drift's heart.
    const cotton: Placement[] = [];
    for (let drift = 0, tries = 0; drift < 16 && tries < 400; tries++) {
      const centre = somewhere();
      if (bogField(centre.x, centre.z) > 0.85 || poolField(centre.x, centre.z) < 1.05) continue;
      drift++;
      const size = 14 + Math.floor(random() * 18);
      for (let index = 0; index < size; index++) {
        const angle = random() * Math.PI * 2, reach = Math.sqrt(random()) * (1.1 + random() * 1.2), x = centre.x + Math.cos(angle) * reach, z = centre.z + Math.sin(angle) * reach;
        if (depth(x, z) > 0.02 || bogField(x, z) > 1.05) continue;
        const s = 0.8 + random() * 0.5;
        cotton.push({ x, y: ground(x, z) - 0.01, z, yaw: random() * Math.PI * 2, sx: s, sy: s * (0.85 + random() * 0.3), sz: s, colour: tone('#ffffff', random, 0.05) });
        if (index % 4 === 0) this.sites.push({ kind: 'cottongrass', x, y: ground(x, z), z, scale: s });
      }
    }

    // Thick grass between everything, taller and more yellow than the forest's; it grows in the shallows too.
    const grass: Placement[] = [];
    for (let attempt = 0; attempt < 16000 && grass.length < 9000; attempt++) {
      const { x, z } = somewhere();
      if (!inside(x, z) || depth(x, z) > 0.06) continue;
      const s = 0.8 + random() * 0.8;
      grass.push({ x, y: ground(x, z), z, yaw: random() * Math.PI * 2, sx: s, sy: s * (1 + random() * 0.4), sz: s, colour: new THREE.Color().setHSL(0.16 + random() * 0.06, 0.32 + random() * 0.2, 0.26 + random() * 0.14) });
    }

    const plant = (geometry: THREE.BufferGeometry, material: THREE.Material, list: Placement[], name: string) => {
      // Shuffled, so a lower count on weak machines thins the bog evenly instead of dropping one corner.
      for (let index = list.length - 1; index > 0; index--) { const other = Math.floor(random() * (index + 1)); [list[index], list[other]] = [list[other], list[index]]; }
      const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, list.length)), transform = new THREE.Object3D();
      list.forEach((item, index) => {
        transform.position.set(item.x, item.y, item.z); transform.rotation.set(0, item.yaw, 0); transform.scale.set(item.sx, item.sy, item.sz); transform.updateMatrix();
        mesh.setMatrixAt(index, transform.matrix); mesh.setColorAt(index, item.colour);
      });
      mesh.count = list.length; mesh.name = name; mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      this.meshes.push({ mesh, full: list.length });
      this.group.add(mesh);
    };
    const leafy = (color = '#ffffff') => new THREE.MeshStandardMaterial({ color, vertexColors: true, roughness: 0.92, side: THREE.DoubleSide });
    const mossMap = mossTexture();
    plant(mossCushionGeometry(), new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 1, map: mossMap, bumpMap: mossMap, bumpScale: 1.5 }), moss, 'bog-sphagnum');
    plant(haircapGeometry(), leafy(), haircap, 'bog-haircap');
    plant(sedgeGeometry(), leafy(), sedge, 'bog-sedge');
    plant(cottonGrassGeometry(), leafy(), cotton, 'bog-cottongrass');
    plant(createGrassGeometry(), new THREE.MeshStandardMaterial({ color: '#7d9a3a', roughness: 0.95, side: THREE.DoubleSide }), grass, 'bog-grass');
  }

  /** Fewer grass tufts and sedge clumps on weak machines; the moss and cotton grass stay. */
  setDensity(low: boolean): void {
    for (const { mesh, full } of this.meshes) mesh.count = low && (mesh.name === 'bog-grass' || mesh.name === 'bog-sedge') ? Math.floor(full * 0.45) : full;
  }
}

/** Whether a point lies in the open water of a bog pool (for keeping the forest's own grass out of it). */
export function inBogWater(x: number, z: number): boolean {
  return Math.abs(x - bog.x) < bog.rx + 2 && Math.abs(z - bog.z) < bog.rz + 2 && poolField(x, z) < 0.85;
}
