import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Procedural savanna plants: an umbrella thorn acacia (forked trunk, spreading limbs that carry layered clumps of feathery foliage), a baobab
 * (a huge fluted bottle trunk with stubby limbs and a sparse crown) and a black-thorn scrub bush (many curved stems, twigs with paired thorns and
 * leaflets clustered along them). Every part is joined to its parent, so leaves hang on twigs and twigs grow from limbs. All three are single indexed
 * geometries painted with vertex colours, ready for instancing; they stand with their base at y = 0 and are measured in the units of `treeSpecs`.
 */
export function seeded(seed: number): () => number {
  let state = (seed * 2654435761) >>> 0 || 1;
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
}

const up = new THREE.Vector3(0, 1, 0);
const hash3 = (x: number, y: number, z: number) => { const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return v - Math.floor(v); };

/** Collects triangles with a colour per vertex; `build` returns one smooth-shaded geometry. */
class Mesher {
  private readonly position: number[] = []; private readonly colour: number[] = []; private readonly index: number[] = [];
  private readonly mix = new THREE.Color();
  private readonly random: () => number;
  constructor(random: () => number) { this.random = random; }
  private vertex(p: THREE.Vector3, c: THREE.Color): number { this.position.push(p.x, p.y, p.z); this.colour.push(c.r, c.g, c.b); return this.position.length / 3 - 1; }
  private shade(base: THREE.Color, jitter: number): THREE.Color { return this.mix.copy(base).offsetHSL((this.random() - 0.5) * jitter * 0.12, 0, (this.random() - 0.5) * jitter); }

  /** A tapered tube along a path (radii per point). `flute` multiplies the radius by angle and path fraction. */
  tube(path: THREE.Vector3[], radii: number[], radial: number, base: THREE.Color, jitter: number, flute?: (angle: number, t: number) => number, cap = false): void {
    const first = this.position.length / 3, rings = path.length;
    let normal = new THREE.Vector3(1, 0, 0);
    const tangent = new THREE.Vector3(), binormal = new THREE.Vector3(), point = new THREE.Vector3();
    const tint = base.clone();
    for (let ring = 0; ring < rings; ring++) {
      tangent.subVectors(path[Math.min(rings - 1, ring + 1)], path[Math.max(0, ring - 1)]).normalize();
      if (Math.abs(normal.dot(tangent)) > 0.95) normal = new THREE.Vector3(0, 0, 1);
      normal = normal.sub(tangent.clone().multiplyScalar(normal.dot(tangent))).normalize();
      binormal.crossVectors(tangent, normal);
      const t = ring / Math.max(1, rings - 1), ringTint = this.shade(tint, jitter * 0.6).clone();
      for (let side = 0; side < radial; side++) {
        const angle = side / radial * Math.PI * 2, r = radii[ring] * (flute ? flute(angle, t) : 1);
        point.copy(path[ring]).addScaledVector(normal, Math.cos(angle) * r).addScaledVector(binormal, Math.sin(angle) * r);
        const c = ringTint.clone().offsetHSL(0, 0, (hash3(side, ring, path[0].x * 9) - 0.5) * jitter * 0.5);
        this.vertex(point, c);
      }
    }
    for (let ring = 0; ring < rings - 1; ring++) for (let side = 0; side < radial; side++) {
      const a = first + ring * radial + side, b = first + ring * radial + (side + 1) % radial, c = a + radial, d = b + radial;
      this.index.push(a, c, b, b, c, d);
    }
    if (cap) {
      const top = this.vertex(path[rings - 1], base), start = first + (rings - 1) * radial;
      for (let side = 0; side < radial; side++) this.index.push(start + side, top, start + (side + 1) % radial);
    }
  }

  /** A single flat leaf card (a diamond) hung from `at`, `length` long along `dir`, `width` across. */
  leaf(at: THREE.Vector3, dir: THREE.Vector3, length: number, width: number, base: THREE.Color, jitter = 0.1): void {
    const side = new THREE.Vector3().crossVectors(dir, Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : up).normalize();
    const twist = this.random() * Math.PI; side.applyAxisAngle(dir, twist);
    const c = this.shade(base, jitter), mid = at.clone().addScaledVector(dir, length * 0.45);
    const a = this.vertex(at, c), b = this.vertex(mid.clone().addScaledVector(side, width), c), d = this.vertex(mid.clone().addScaledVector(side, -width), c), e = this.vertex(at.clone().addScaledVector(dir, length), c.clone().offsetHSL(0, 0, 0.03));
    this.index.push(a, b, d, b, e, d);
  }

  /** A pair of opposite leaflets on either side of a twig, the way a mimosa-type leaf is made. */
  leafPair(at: THREE.Vector3, dir: THREE.Vector3, length: number, base: THREE.Color): void {
    const side = new THREE.Vector3().crossVectors(dir, up); if (side.lengthSq() < 0.01) side.set(1, 0, 0); side.normalize().applyAxisAngle(dir, this.random() * Math.PI * 2);
    for (const sign of [1, -1]) {
      const out = dir.clone().multiplyScalar(0.55).addScaledVector(side, sign * 0.85).normalize();
      this.leaf(at, out, length, length * 0.2, base, 0.12);
    }
  }

  /** A small thorn: a three-sided cone. */
  thorn(at: THREE.Vector3, dir: THREE.Vector3, length: number, width: number, base: THREE.Color): void {
    const side = new THREE.Vector3().crossVectors(dir, up); if (side.lengthSq() < 0.01) side.set(1, 0, 0); side.normalize();
    const other = new THREE.Vector3().crossVectors(dir, side).normalize();
    const tip = this.vertex(at.clone().addScaledVector(dir, length), base.clone().offsetHSL(0, 0, 0.08));
    const ring = [0, 1, 2].map(k => { const angle = k / 3 * Math.PI * 2; return this.vertex(at.clone().addScaledVector(side, Math.cos(angle) * width).addScaledVector(other, Math.sin(angle) * width), base); });
    this.index.push(ring[0], tip, ring[1], ring[1], tip, ring[2], ring[2], tip, ring[0]);
  }

  /** A lumpy ellipsoid of foliage with noisy surface, wearing a fringe of leaf cards. */
  clump(centre: THREE.Vector3, radii: THREE.Vector3, base: THREE.Color, cards: number, cardSize: number, tilt = 0): void {
    let geometry: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, 1);
    geometry.deleteAttribute('normal'); geometry.deleteAttribute('uv'); geometry = mergeVertices(geometry, 1e-4);
    const position = geometry.getAttribute('position'), first = this.position.length / 3, seed = this.random() * 100;
    const local = new THREE.Vector3(), world: THREE.Vector3[] = [], normals: THREE.Vector3[] = [];
    for (let index = 0; index < position.count; index++) {
      local.fromBufferAttribute(position, index);
      const k = 0.62 + hash3(local.x * 3 + seed, local.y * 3, local.z * 3) * 0.7, shade = hash3(local.x * 5, local.y * 5 + seed, local.z * 5);
      const p = local.clone().multiplyScalar(k); normals.push(local.clone().normalize());
      p.set(p.x * radii.x, p.y * radii.y, p.z * radii.z);
      if (tilt) p.y += p.x * tilt;
      p.add(centre); world.push(p);
      const c = this.mix.copy(base).offsetHSL(0, 0, (shade - 0.5) * 0.1 + local.y * 0.04).clone();
      this.vertex(p, c);
    }
    const idx = geometry.getIndex()!;
    for (let i = 0; i < idx.count; i++) this.index.push(first + idx.getX(i));
    for (let card = 0; card < cards; card++) {
      const pick = Math.floor(this.random() * world.length), out = normals[pick].clone();
      if (out.y < -0.2) continue;
      const dir = out.clone().add(new THREE.Vector3(this.random() - 0.5, (this.random() - 0.3) * 0.6, this.random() - 0.5).multiplyScalar(0.9)).normalize();
      this.leaf(world[pick], dir, cardSize * (0.8 + this.random() * 0.5), cardSize * 0.22, base.clone().offsetHSL(0, 0.02, 0.03), 0.14);
    }
  }

  /**
   * A flat, layered pad of acacia foliage: a thin ragged disc (flat underneath, gently domed on top) covered in many small narrow leaflets that lie
   * along its surface, so the crown reads as feathery fine-leaved layers and not as a lumpy blob with big leaf shards. Leaflets are darker below, lighter on top.
   */
  pad(centre: THREE.Vector3, radii: THREE.Vector3, base: THREE.Color, cards: number, cardLength: number): void {
    let geometry: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, 1);
    geometry.deleteAttribute('normal'); geometry.deleteAttribute('uv'); geometry = mergeVertices(geometry, 1e-4);
    const position = geometry.getAttribute('position'), first = this.position.length / 3, seed = this.random() * 100, local = new THREE.Vector3();
    for (let index = 0; index < position.count; index++) {
      local.fromBufferAttribute(position, index);
      const k = 0.7 + hash3(local.x * 3 + seed, local.y * 3, local.z * 3) * 0.45, below = local.y < 0 ? 0.35 : 1;
      const p = new THREE.Vector3(local.x * k * radii.x, local.y * k * radii.y * below, local.z * k * radii.z).add(centre);
      this.vertex(p, this.mix.copy(base).multiplyScalar(0.8 + 0.2 * Math.max(0, local.y)).clone());
    }
    const idx = geometry.getIndex()!;
    for (let i = 0; i < idx.count; i++) this.index.push(first + idx.getX(i));
    const dark = base.clone().multiplyScalar(0.8), light = base.clone().offsetHSL(0.01, 0.04, 0.08);
    for (let card = 0; card < cards; card++) {
      // A random point on the upper skin of the ellipsoid (a few on the underside, so the pad has a leafy lower edge).
      const u = new THREE.Vector3(this.random() * 2 - 1, 0, this.random() * 2 - 1);
      const flat = Math.min(1, u.length()); u.y = Math.sqrt(Math.max(0, 1 - flat * flat)) * (this.random() < 0.9 ? 1 : -0.4);
      const edge = Math.min(1, flat * 1.05), at = new THREE.Vector3(u.x * radii.x, u.y * radii.y, u.z * radii.z).multiplyScalar(0.92 + this.random() * 0.2).add(centre);
      const dir = new THREE.Vector3(u.x + (this.random() - 0.5) * 1.6, 0.18 + this.random() * 0.5 - (u.y < 0 ? 0.6 : 0), u.z + (this.random() - 0.5) * 1.6).normalize();
      const tone = (u.y < 0 ? dark : dark.clone().lerp(light, 0.35 + 0.65 * u.y * (1 - edge * 0.4))).clone().lerp(base, this.random() * 0.3);
      this.leaf(at, dir, cardLength * (0.75 + this.random() * 0.5), cardLength * 0.17, tone, 0.1);
    }
  }

  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colour, 3));
    geometry.setIndex(this.index); geometry.computeVertexNormals(); geometry.computeBoundingSphere();
    return geometry;
  }
}

/** A curved path from `from` to `to` that bows sideways by `bow` and rises/droops by `sag` (a quadratic Bézier with `steps` segments). */
function curve(from: THREE.Vector3, to: THREE.Vector3, bow: THREE.Vector3, steps: number): THREE.Vector3[] {
  const control = from.clone().add(to).multiplyScalar(0.5).add(bow), points: THREE.Vector3[] = [];
  for (let step = 0; step <= steps; step++) { const t = step / steps, a = (1 - t) * (1 - t), b = 2 * (1 - t) * t, c = t * t; points.push(new THREE.Vector3().addScaledVector(from, a).addScaledVector(control, b).addScaledVector(to, c)); }
  return points;
}
const taper = (count: number, from: number, to: number) => Array.from({ length: count }, (_, index) => from + (to - from) * Math.pow(index / (count - 1), 0.85));

/**
 * Umbrella thorn acacia, 1.61 units high and about 2.7 wide: a short, leaning, forking trunk; four or five limbs that sweep out and up; thinner
 * branches that carry layered, flat-topped clumps of feathery foliage; a few pale paired thorns on the twigs.
 */
export function createAcaciaGeometry(seed = 11): THREE.BufferGeometry {
  const random = seeded(seed), m = new Mesher(random);
  const bark = new THREE.Color('#5c4a3b'), barkLight = new THREE.Color('#7a6552'), leafA = new THREE.Color('#566b30'), leafB = new THREE.Color('#72833c'), thornColour = new THREE.Color('#d9d2c0');
  const lean = (random() - 0.5) * 0.14, forkHeight = 0.34 + random() * 0.1;
  const trunkTop = new THREE.Vector3(lean, forkHeight, lean * 0.4);
  const trunkPath = curve(new THREE.Vector3(0, -0.04, 0), trunkTop, new THREE.Vector3(-lean * 0.6, 0, 0.02), 6);
  const flare = (index: number) => 1 + Math.max(0, 1 - index / 2) * 0.9;
  m.tube(trunkPath, trunkPath.map((_, index) => (0.062 - index * 0.0045) * flare(index)), 8, bark, 0.12, (angle, t) => 1 + Math.sin(angle * 5 + t * 3) * 0.1 * (1 - t * 0.3));
  // Canopy clumps: a flat disc of overlapping lobes in two tiers, higher in the middle.
  const radius = 1.28, clumps: { at: THREE.Vector3; size: number }[] = [];
  const tiers = [{ y: 1.18, count: 24, spread: 1 }, { y: 1.36, count: 16, spread: 0.72 }];
  for (const tier of tiers) for (let n = 0; n < tier.count; n++) {
    const angle = n / tier.count * Math.PI * 2 + random() * 0.5 + tier.y, rho = radius * tier.spread * (0.25 + 0.75 * Math.sqrt((n + 0.5) / tier.count)) * (0.85 + random() * 0.25);
    clumps.push({ at: new THREE.Vector3(Math.cos(angle) * rho + lean, tier.y - 0.1 * (rho / radius) ** 2 + (random() - 0.5) * 0.06, Math.sin(angle) * rho), size: 0.21 + random() * 0.09 + (1 - rho / radius) * 0.05 });
  }
  const limbs = 4 + Math.floor(random() * 2);
  for (let limb = 0; limb < limbs; limb++) {
    const sector = limb / limbs * Math.PI * 2 + random() * 0.4, owned = clumps.filter(c => { const a = Math.atan2(c.at.z, c.at.x - lean); return Math.abs(Math.atan2(Math.sin(a - sector), Math.cos(a - sector))) < Math.PI / limbs; });
    const reach = 0.5 + random() * 0.2, end = new THREE.Vector3(Math.cos(sector) * reach + lean, 0.8 + random() * 0.14, Math.sin(sector) * reach);
    const path = curve(trunkTop, end, new THREE.Vector3(Math.cos(sector) * 0.12, 0.2, Math.sin(sector) * 0.12), 6);
    m.tube(path, taper(path.length, 0.036, 0.016), 6, barkLight.clone().lerp(bark, random() * 0.5), 0.12);
    for (const target of owned) {
      const from = path[3 + Math.floor(random() * 4)], to = target.at.clone().add(new THREE.Vector3(0, -target.size * 0.25, 0));
      const twig = curve(from, to, new THREE.Vector3((random() - 0.5) * 0.1, 0.07, (random() - 0.5) * 0.1), 4);
      m.tube(twig, taper(twig.length, 0.017, 0.005), 4, barkLight, 0.14);
      // Pale thorns sit in pairs along the twig.
      for (let k = 1; k < twig.length - 1; k++) { const dir = twig[k + 1].clone().sub(twig[k]).normalize(), side = new THREE.Vector3(-dir.z, 0, dir.x).normalize(); for (const sign of [1, -1]) m.thorn(twig[k], dir.clone().addScaledVector(side, sign * 1.4).normalize(), 0.035, 0.004, thornColour); }
    }
    // Branch ends with no clump of their own still carry a small tuft.
    if (!owned.length) clumps.push({ at: end.clone().add(new THREE.Vector3(Math.cos(sector) * 0.3, 0.3, Math.sin(sector) * 0.3)), size: 0.3 });
  }
  for (const clump of clumps) {
    const colour = leafA.clone().lerp(leafB, random());
    m.pad(clump.at, new THREE.Vector3(clump.size * 1.5, clump.size * 0.42, clump.size * 1.5), colour, 240, 0.078);
  }
  return m.build();
}

/**
 * Baobab, 1.4 units high with a trunk about 0.4 units in radius: a swollen, fluted, bottle-shaped trunk that flares at the root and narrows toward the
 * top, topped with a handful of short, thick limbs that fork into twigs bearing small tufts of palmate leaves. Bark is smooth grey-brown with deep
 * creases and lumps where old stems have fused.
 */
export function createBaobabGeometry(seed = 23): THREE.BufferGeometry {
  const random = seeded(seed), m = new Mesher(random);
  const height = 1.12, radius = 0.4, bark = new THREE.Color('#8a7765'), barkDark = new THREE.Color('#6f5f50'), leaf = new THREE.Color('#5e8238'), twigColour = new THREE.Color('#7b6a58');
  const rings = 30, path: THREE.Vector3[] = [], radii: number[] = [];
  for (let ring = 0; ring < rings; ring++) {
    const t = ring / (rings - 1);
    path.push(new THREE.Vector3(Math.sin(t * 3) * 0.02, -0.06 + (height + 0.06) * t, Math.cos(t * 2.3) * 0.02));
    // A broad root flare, a belly in the lower half, then the narrowing shoulders.
    const belly = 0.86 + 0.3 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.8), shoulders = 1 - 0.5 * Math.pow(Math.max(0, t - 0.4) / 0.6, 1.4);
    radii.push(radius * (belly * shoulders + 0.4 * Math.exp(-t * 14)) * 0.92);
  }
  const topRadius = radii[rings - 1], topPoint = path[rings - 1].clone();
  for (const [lift, k] of [[0.04, 0.85], [0.075, 0.6], [0.095, 0.3]] as [number, number][]) { path.push(topPoint.clone().add(new THREE.Vector3(0, lift, 0))); radii.push(topRadius * k); }
  const lumps = random() * 10;
  m.tube(path, radii, 40, bark, 0.1, (angle, t) => {
    const flute = Math.sin(angle * 9 + Math.sin(t * 5 + lumps) * 1.2) * 0.035 + Math.sin(angle * 17 + t * 9) * 0.015, bulge = Math.sin(angle * 3 + lumps + t * 2.2) * 0.07 + Math.sin(angle * 2 - lumps) * 0.04;
    const crease = Math.pow(Math.abs(Math.sin(angle * 6.5 + lumps)), 14) * -0.05, rootWeb = Math.pow(Math.abs(Math.sin(angle * 5 + lumps * 2)), 3) * 0.22 * Math.exp(-t * 16);
    return 1 + flute + bulge * (0.4 + t * 0.6) + crease + rootWeb;
  }, true);
  // Dark creases: a few thin darker ribs painted down the trunk as tubes hugging the surface would cost too much, so the bark colour jitter does the work.
  const top = new THREE.Vector3(path[rings - 1].x, height, path[rings - 1].z), limbCount = 5 + Math.floor(random() * 2);
  for (let limb = 0; limb < limbCount; limb++) {
    const angle = limb / limbCount * Math.PI * 2 + random() * 0.5, spread = 0.12 + random() * 0.1;
    const start = top.clone().add(new THREE.Vector3(Math.cos(angle) * topRadius * 0.55, -0.12 - random() * 0.08, Math.sin(angle) * topRadius * 0.55));
    const mid = start.clone().add(new THREE.Vector3(Math.cos(angle) * (0.24 + spread), 0.16 + random() * 0.1, Math.sin(angle) * (0.24 + spread)));
    const limbPath = curve(start, mid, new THREE.Vector3((random() - 0.5) * 0.1, 0.05, (random() - 0.5) * 0.1), 5);
    m.tube(limbPath, taper(limbPath.length, 0.2 + random() * 0.05, 0.085), 10, barkDark.clone().lerp(bark, random()), 0.12, (a, t) => 1 + Math.sin(a * 4 + t * 3) * 0.08);
    // Each limb forks into two or three branches reaching up and out, with a tuft of leaves on every tip.
    const forks = 2 + Math.floor(random() * 2);
    void forks;
    for (let fork = 0; fork < forks; fork++) {
      const heading = angle + (fork - (forks - 1) / 2) * 0.6 + (random() - 0.5) * 0.3, length = 0.24 + random() * 0.16;
      const tip = mid.clone().add(new THREE.Vector3(Math.cos(heading) * length, 0.12 + random() * 0.2, Math.sin(heading) * length));
      const branch = curve(mid, tip, new THREE.Vector3((random() - 0.5) * 0.08, 0.08, (random() - 0.5) * 0.08), 4);
      m.tube(branch, taper(branch.length, 0.085, 0.03), 7, twigColour, 0.12);
      // A few finer twigs and the palmate leaf tufts (each leaf is five narrow leaflets spread like a hand).
      for (let twig = 0; twig < 5; twig++) {
        const from = branch[2 + (twig % 3 === 0 ? 1 : 0)], to = from.clone().add(new THREE.Vector3((random() - 0.5) * 0.45, 0.04 + random() * 0.16, (random() - 0.5) * 0.45));
        const fine = curve(from, to, new THREE.Vector3(0, 0.03, 0), 3); m.tube(fine, taper(fine.length, 0.022, 0.006), 5, twigColour, 0.1);
        for (let tuft = 0; tuft < 3; tuft++) {
          const at = to.clone().lerp(from, tuft * 0.18), out = new THREE.Vector3((random() - 0.5), 0.5 + random() * 0.4, (random() - 0.5)).normalize();
          for (let finger = 0; finger < 5; finger++) { const dir = out.clone().applyAxisAngle(new THREE.Vector3(out.z, 0, -out.x).normalize(), (finger - 2) * 0.32).applyAxisAngle(out, random() * 0.4); m.leaf(at, dir, 0.1, 0.014, leaf, 0.14); }
        }
      }
    }
  }
  return m.build();
}

/**
 * Black thorn scrub, about 1.1 units tall and wide: five stems from the root, each curving out and forking into zigzag twigs. Every twig has
 * pairs of small hooked thorns and little pairs of leaflets along it, thickest toward the tip, so the bush reads as a dense grey-green tangle.
 */
export function createScrubGeometry(seed = 31): THREE.BufferGeometry {
  const random = seeded(seed), m = new Mesher(random);
  const bark = new THREE.Color('#5d5144'), barkLight = new THREE.Color('#756857'), leaf = new THREE.Color('#79823f'), leafPale = new THREE.Color('#8f9150'), thornColour = new THREE.Color('#cfc7b0');
  const grow = (from: THREE.Vector3, dir: THREE.Vector3, length: number, radius: number, depth: number): void => {
    const steps = depth === 0 ? 4 : 3, points = [from.clone()], radii = [radius];
    const heading = dir.clone();
    for (let step = 1; step <= steps; step++) {
      // Zigzag growth: each segment bends a little, and the whole twig sags toward the horizontal as it lengthens.
      heading.add(new THREE.Vector3((random() - 0.5) * 0.7, (random() - 0.5) * 0.35 - 0.07 * depth, (random() - 0.5) * 0.7)).normalize();
      points.push(points[step - 1].clone().addScaledVector(heading, length / steps)); radii.push(radius * (1 - step / (steps + 0.7)));
    }
    m.tube(points, radii, depth === 0 ? 6 : depth === 1 ? 5 : 3, bark.clone().lerp(barkLight, depth * 0.3), 0.14);
    for (let step = 1; step <= steps; step++) {
      const segment = points[step].clone().sub(points[step - 1]).normalize(), side = new THREE.Vector3(-segment.z, 0.2, segment.x).normalize();
      if (depth >= 1 && depth <= 2) for (const sign of [1, -1]) m.thorn(points[step], segment.clone().addScaledVector(side, sign * 1.3).add(new THREE.Vector3(0, -0.25, 0)).normalize(), 0.03, 0.004, thornColour);
      if (depth >= 2 || (depth === 1 && step >= 2)) for (let pair = 0; pair < 2; pair++) {
        const at = points[step - 1].clone().lerp(points[step], (pair + 0.5) / 2), out = segment.clone().multiplyScalar(0.6).add(new THREE.Vector3((random() - 0.5), 0.35 + random() * 0.4, (random() - 0.5))).normalize();
        m.leafPair(at, out, 0.06 + random() * 0.03, leaf.clone().lerp(leafPale, random()));
      }
    }
    const tip = points[points.length - 1];
    if (depth >= 2) for (let tuft = 0; tuft < 3; tuft++) { const out = heading.clone().add(new THREE.Vector3(random() - 0.5, random() * 0.4, random() - 0.5)).normalize(); m.leafPair(tip, out, 0.07, leaf.clone().lerp(leafPale, random())); }
    if (depth < 3) {
      const children = depth === 0 ? 2 : 1;
      for (let child = 0; child < children; child++) {
        const at = points[1 + Math.floor(random() * (steps - 1)) + (depth === 0 ? 0 : 0)], out = heading.clone().add(new THREE.Vector3((random() - 0.5) * 1.6, (random() - 0.4) * 0.6, (random() - 0.5) * 1.6)).normalize();
        grow(at, out, length * (0.55 + random() * 0.2), radius * 0.55, depth + 1);
      }
      if (depth < 2) grow(tip, heading.clone().add(new THREE.Vector3((random() - 0.5) * 0.4, 0.1, (random() - 0.5) * 0.4)).normalize(), length * 0.6, radius * 0.5, depth + 1);
    }
  };
  const stems = 5;
  for (let stem = 0; stem < stems; stem++) {
    const angle = stem / stems * Math.PI * 2 + random() * 0.5, lean = 0.35 + random() * 0.5;
    grow(new THREE.Vector3(Math.cos(angle) * 0.03, -0.03, Math.sin(angle) * 0.03), new THREE.Vector3(Math.cos(angle) * lean, 1, Math.sin(angle) * lean).normalize(), 0.5 + random() * 0.15, 0.028, 0);
  }
  return m.build();
}
