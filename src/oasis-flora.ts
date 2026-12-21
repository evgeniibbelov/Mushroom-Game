import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hitching, trough, well } from './oasis';
import { stoneShapes } from './stones';
import type { OasisKind, OasisSite } from './oasis';

/** Meshes of the oasis: date palms, Euphrates poplars, oleasters, tamarisks, reeds and green grass (instanced), and the well, trough and hitching post. */
function generator(seed: number): () => number {
  let state = (seed * 2654435761) >>> 0 || 1;
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
}
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const colour = (value: THREE.ColorRepresentation, jitter: number, random: () => number) => new THREE.Color(value).offsetHSL((random() - 0.5) * jitter * 0.3, 0, (random() - 0.5) * jitter);

/** Accumulates vertex-coloured triangles; one geometry per plant, merged once. */
class Pieces {
  positions: number[] = []; colours: number[] = [];
  triangle(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, ca: THREE.Color, cb = ca, cc = ca): void {
    for (const [p, k] of [[a, ca], [b, cb], [c, cc]] as const) { this.positions.push(p.x, p.y, p.z); this.colours.push(k.r, k.g, k.b); }
  }
  /**
   * A tube along a polyline, tapering from `r0` to `r1`. The cross-section frame is carried along the curve (not rebuilt from "up" at each point,
   * which twists and pinches the rings where the curve runs near vertical). `paint(t)` colours a ring; `relief(t, turn)` instead gives each vertex
   * its own radius scale and colour (`turn` runs 0..1 round the tube), for bark.
   */
  tube(points: THREE.Vector3[], r0: number, r1: number, sides: number, paint: (t: number) => THREE.Color, relief?: (t: number, turn: number) => { scale: number; color: THREE.Color }): void {
    const rings: THREE.Vector3[][] = [], tints: THREE.Color[][] = [], count = points.length - 1;
    const tangentAt = (index: number) => points[Math.min(index + 1, count)].clone().sub(points[Math.max(index - 1, 0)]).normalize();
    let side = new THREE.Vector3().crossVectors(tangentAt(0), Math.abs(tangentAt(0).y) > 0.95 ? V(1, 0, 0) : V(0, 1, 0)).normalize();
    points.forEach((point, index) => {
      const t = index / count, tangent = tangentAt(index);
      side = side.clone().addScaledVector(tangent, -side.dot(tangent)).normalize();
      const other = new THREE.Vector3().crossVectors(tangent, side).normalize(), radius = r0 + (r1 - r0) * t, ring: THREE.Vector3[] = [], tone: THREE.Color[] = [], flat = paint(t);
      for (let step = 0; step < sides; step++) {
        const turn = step / sides, angle = turn * Math.PI * 2, detail = relief?.(t, turn), r = radius * (detail?.scale ?? 1);
        ring.push(point.clone().addScaledVector(side, Math.cos(angle) * r).addScaledVector(other, Math.sin(angle) * r)); tone.push(detail?.color ?? flat);
      }
      rings.push(ring); tints.push(tone);
    });
    for (let index = 0; index < count; index++) for (let step = 0; step < sides; step++) {
      const next = (step + 1) % sides, a = rings[index][step], b = rings[index][next], c = rings[index + 1][next], d = rings[index + 1][step];
      this.triangle(a, b, c, tints[index][step], tints[index][next], tints[index + 1][next]); this.triangle(a, c, d, tints[index][step], tints[index + 1][next], tints[index + 1][step]);
    }
  }
  /** A narrow pointed leaf (or needle): two triangles, its base at `at`, along `direction`, widest a third of the way up. */
  leaf(at: THREE.Vector3, direction: THREE.Vector3, length: number, width: number, side: THREE.Vector3, base: THREE.Color, tip = base): void {
    const mid = at.clone().addScaledVector(direction, length * 0.35), end = at.clone().addScaledVector(direction, length);
    this.triangle(at, mid.clone().addScaledVector(side, width), mid.clone().addScaledVector(side, -width), base, base, base);
    this.triangle(mid.clone().addScaledVector(side, width), end, mid.clone().addScaledVector(side, -width), base, tip, base);
  }
  blob(centre: THREE.Vector3, size: [number, number, number], paint: THREE.Color, detail = 1, random?: () => number): void {
    const geometry = new THREE.IcosahedronGeometry(1, detail), position = geometry.getAttribute('position');
    for (let index = 0; index < position.count; index += 3) {
      const shade = 1 + ((random?.() ?? 0.5) - 0.5) * 0.18, tone = paint.clone().multiplyScalar(shade);
      const corners = [0, 1, 2].map(step => V(position.getX(index + step) * size[0], position.getY(index + step) * size[1], position.getZ(index + step) * size[2]).add(centre));
      this.triangle(corners[0], corners[1], corners[2], tone);
    }
  }
  geometry(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3)); geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colours, 3));
    geometry.computeVertexNormals(); return geometry;
  }
}

function datePalm(random: () => number): THREE.BufferGeometry {
  const pieces = new Pieces(), height = 6.2 + random() * 1.2, bend = 0.5 + random() * 0.6, bark = new THREE.Color('#7c6648'), trunk: THREE.Vector3[] = [];
  const rows = 90;
  for (let index = 0; index <= rows; index++) { const t = index / rows; trunk.push(V(bend * t * t * 1.4, t * height, 0)); }
  // Date palm bark is a lattice of diamond-shaped leaf-base stubs wound slowly round the trunk, with a flared, fibrous foot.
  const stub = new THREE.Color('#9a8460'), groove = new THREE.Color('#4a3a29'), fibre = new THREE.Color('#6a5a40');
  pieces.tube(trunk, 0.25, 0.2, 16, () => bark, (t, turn) => {
    const row = t * height / 0.2, ridge = (Math.cos((turn * 8 + row * 0.5 + t * 2) * Math.PI * 2) + Math.cos((turn * 8 - row * 0.5 - t * 2) * Math.PI * 2)) / 2;
    const foot = Math.exp(-t * height / 0.45), ring = 0.5 + 0.5 * Math.sin(row * Math.PI * 2 * 0.5 + turn * 3), lift = Math.max(0, ridge) ;
    const color = groove.clone().lerp(stub, Math.min(1, Math.max(0, ridge * 0.5 + 0.55))).lerp(fibre, foot * 0.5).offsetHSL((random() - 0.5) * 0.015, 0, (random() - 0.5) * 0.07 + (ring - 0.5) * 0.03);
    return { scale: 1 + 0.05 * ridge + 0.02 * lift + 0.35 * foot * (0.8 + 0.2 * Math.sin(turn * 37)) + (random() - 0.5) * 0.012, color };
  });
  const top = trunk[trunk.length - 1].clone();
  // The crown: a spiral of arching fronds, the young ones upright in the middle, the old ones drooping.
  const fronds = 20;
  for (let index = 0; index < fronds; index++) {
    const turn = index * 2.399963 + random() * 0.2, tilt = 1.15 - (index / fronds) * 1.75, length = 3.0 + random() * 0.7 + (1 - Math.abs(tilt) / 1.2) * 0.4;
    const flat = V(Math.cos(turn), 0, Math.sin(turn)), side = V(-Math.sin(turn), 0, Math.cos(turn)), steps = 12, points: THREE.Vector3[] = [];
    for (let step = 0; step <= steps; step++) { const s = step / steps; points.push(top.clone().addScaledVector(flat, Math.cos(tilt) * s * length).add(V(0, Math.sin(tilt) * s * length - s * s * length * 0.5, 0))); }
    const rib = new THREE.Color('#8b8f4c');
    for (let step = 0; step < steps; step++) { const a = points[step], b = points[step + 1], w = 0.025; pieces.triangle(a.clone().addScaledVector(side, w), a.clone().addScaledVector(side, -w), b, rib); }
    for (let step = 2; step <= steps; step++) {
      const s = step / steps, base = points[step], tangent = points[Math.min(step + 1, steps)].clone().sub(points[step - 1]).normalize(), size = Math.pow(Math.sin(Math.PI * Math.min(1, s * 0.95 + 0.04)), 0.7) * 0.95 + 0.1;
      for (const sign of [-1, 1]) {
        const direction = side.clone().multiplyScalar(sign).addScaledVector(tangent, 0.45).add(V(0, -0.55, 0)).normalize();
        const tip = base.clone().addScaledVector(direction, size), mid = base.clone().addScaledVector(tangent, 0.12);
        const green = colour(s < 0.4 ? '#5f8a3b' : '#76a043', 0.12, random);
        pieces.triangle(base, tip, mid, green, green.clone().offsetHSL(0.01, 0, 0.05), green);
      }
    }
  }
  // Dates hang in heavy clusters under the crown.
  for (let cluster = 0; cluster < 3; cluster++) {
    const turn = random() * 6.28, at = top.clone().add(V(Math.cos(turn) * 0.3, -0.35, Math.sin(turn) * 0.3));
    for (let fruit = 0; fruit < 16; fruit++) pieces.blob(at.clone().add(V((random() - 0.5) * 0.4, -random() * 0.5, (random() - 0.5) * 0.4)), [0.045, 0.06, 0.045], colour('#b5622a', 0.2, random), 0);
  }
  return pieces.geometry();
}
function poplar(random: () => number): THREE.BufferGeometry {
  // Euphrates poplar: a thick, crooked, often forking trunk of deeply furrowed grey-brown bark, heavy crooked limbs, and an open crown of fluttering
  // leaves, broad and rounded-diamond on the mature branches, narrow and willow-like on the young shoots, yellow-green above and greyer beneath.
  const pieces = new Pieces(), bark = new THREE.Color('#7a7062'), furrow = new THREE.Color('#3d372f'), ridgeTone = new THREE.Color('#928877');
  const broad = ['#8fa96a', '#a3b87a', '#7f9a5e', '#b3c283'], narrow = ['#9db07a', '#88a06a'], underside = new THREE.Color('#c0c9a8');
  const jitter = (amount: number) => V((random() - 0.5) * amount, (random() - 0.5) * amount, (random() - 0.5) * amount);
  const leaves = (points: THREE.Vector3[], young: boolean) => {
    for (let node = 1; node < points.length; node++) {
      const along = points[node].clone().sub(points[node - 1]), length = along.length(), tangent = along.normalize();
      for (let step = 0; step < 4; step++) for (let count = 0; count < 6; count++) {
        const at = points[node - 1].clone().addScaledVector(tangent, length * (step / 4 + random() * 0.15)), out = jitter(2).addScaledVector(tangent, 0.5); out.y -= 0.15; out.normalize();
        const side = new THREE.Vector3().crossVectors(out, jitter(1)).normalize(), tone = colour((young ? narrow : broad)[Math.floor(random() * (young ? 2 : 4))], 0.08, random);
        // A broad leaf is a wide diamond on a short stalk: the stalk is the first quarter of the length, the blade the rest.
        if (young) pieces.leaf(at, out, 0.16 + random() * 0.06, 0.02, side, tone, tone.clone().lerp(underside, 0.3));
        else { const stalk = at.clone().addScaledVector(out, 0.03); pieces.leaf(stalk, out, 0.11 + random() * 0.05, 0.05 + random() * 0.02, side, tone, tone.clone().lerp(underside, 0.35)); }
      }
    }
  };
  const grow = (start: THREE.Vector3, direction: THREE.Vector3, length: number, radius: number, depth: number) => {
    const heading = direction.clone().normalize(), points = [start.clone()];
    for (let step = 0; step < 5; step++) { heading.add(jitter(0.6)); heading.y += depth === 0 ? -0.05 : 0.08; heading.normalize(); points.push(points[step].clone().addScaledVector(heading, length / 5)); }
    pieces.tube(points, radius, radius * 0.5, 6, () => bark.clone().offsetHSL(0, 0, (random() - 0.5) * 0.05));
    if (depth === 0) { leaves(points, random() > 0.8); return; }
    for (let child = 0; child < 3; child++) {
      const at = 2 + Math.min(3, child + (random() > 0.5 ? 1 : 0)), out = jitter(1.6).addScaledVector(heading, 0.8); out.y += 0.3;
      grow(points[at], out, length * (0.6 + random() * 0.2), radius * 0.55, depth - 1);
    }
    grow(points[5], heading.clone().add(jitter(0.5)), length * 0.6, radius * 0.5, depth - 1);
  };
  const height = 3.4 + random() * 0.8, rings = 70, trunk: THREE.Vector3[] = [], lean = random() * 6.28;
  for (let index = 0; index <= rings; index++) { const t = index / rings; trunk.push(V(Math.sin(t * 3 + 1) * 0.3 + Math.cos(lean) * t * t * 0.5, t * height, Math.cos(t * 2.4) * 0.25 + Math.sin(lean) * t * t * 0.5)); }
  // Deep, wandering vertical furrows between broad ridges, widening into buttress-like flutes at the foot.
  pieces.tube(trunk, 0.34, 0.2, 30, () => bark, (t, turn) => {
    const wave = Math.sin(turn * Math.PI * 2 * 6 + Math.sin(t * 7 + turn * 9) * 1.2 + t * 2), ridge = 1 - Math.pow(1 - Math.abs(wave), 2), foot = Math.exp(-t * height / 0.6), shade = Math.min(1, ridge * 1.3 + (random() - 0.5) * 0.25);
    return { scale: 1 + 0.16 * (ridge - 0.5) + 0.3 * foot * (0.7 + 0.3 * Math.sin(turn * 25)) + (random() - 0.5) * 0.015, color: furrow.clone().lerp(ridgeTone, shade).lerp(bark, 0.2).offsetHSL(0, 0, (random() - 0.5) * 0.04) };
  });
  const top = trunk[rings], upper = trunk[rings].clone().sub(trunk[rings - 4]).normalize();
  for (let limb = 0; limb < 5; limb++) { const turn = limb * 1.9 + random(), at = trunk[Math.floor(rings * (0.55 + 0.1 * (limb % 4)))]; grow(at.clone(), V(Math.cos(turn), 0.8 + random() * 0.6, Math.sin(turn)), 1.7 + random() * 0.8, 0.14, 2); }
  grow(top, upper.add(jitter(0.4)), 1.5, 0.13, 2);
  return pieces.geometry();
}
function oleaster(random: () => number): THREE.BufferGeometry {
  // Russian olive: a short, leaning, gnarled trunk of shaggy bark forking into crooked grey branches; a loose, open crown of narrow, silvery, willow-like leaves.
  const pieces = new Pieces(), bark = new THREE.Color('#6a5f50'), strip = new THREE.Color('#4d4337'), silver = ['#a7b5a0', '#98aa92', '#bcc7b2', '#8c9f88'], underside = new THREE.Color('#d3dccb');
  const jitter = (amount: number) => V((random() - 0.5) * amount, (random() - 0.5) * amount, (random() - 0.5) * amount);
  const leaves = (points: THREE.Vector3[]) => {
    for (let node = 1; node < points.length; node++) {
      const along = points[node].clone().sub(points[node - 1]), length = along.length(), tangent = along.normalize();
      for (let step = 0; step < 6; step++) for (let count = 0; count < 3; count++) {
        const at = points[node - 1].clone().addScaledVector(tangent, length * (step / 6 + random() * 0.1)), out = jitter(1.6).addScaledVector(tangent, 0.9); out.y -= 0.25; out.normalize();
        const side = new THREE.Vector3().crossVectors(out, jitter(1)).normalize(), tone = colour(silver[Math.floor(random() * silver.length)], 0.07, random);
        pieces.leaf(at, out, 0.15 + random() * 0.09, 0.016 + random() * 0.008, side, tone, tone.clone().lerp(underside, 0.45));
      }
    }
  };
  const grow = (start: THREE.Vector3, direction: THREE.Vector3, length: number, radius: number, depth: number) => {
    const heading = direction.clone().normalize(), points = [start.clone()];
    for (let step = 0; step < 5; step++) { heading.add(jitter(0.55)); heading.y += depth === 0 ? -0.1 : 0.05; heading.normalize(); points.push(points[step].clone().addScaledVector(heading, length / 5)); }
    pieces.tube(points, radius, radius * 0.5, 5, () => bark.clone().offsetHSL(0, 0, (random() - 0.5) * 0.04));
    if (depth === 0) { leaves(points); return; }
    for (let child = 0; child < 3; child++) {
      const at = 2 + Math.min(2, child + (random() > 0.5 ? 1 : 0)), out = jitter(1.5).addScaledVector(heading, 0.7); out.y += 0.35;
      grow(points[at], out, length * (0.62 + random() * 0.2), radius * 0.55, depth - 1);
    }
    grow(points[5], heading.clone().add(jitter(0.5)), length * 0.6, radius * 0.5, depth - 1);
  };
  for (let stem = 0; stem < 2; stem++) {
    const turn = stem * 3 + random() * 2, lean = V(Math.cos(turn) * 0.45, 1, Math.sin(turn) * 0.45), height = 1.4 + random() * 0.6, points = [V((stem - 0.5) * 0.12, -0.05, 0)];
    for (let step = 0; step < 14; step++) { const t = step / 13; points.push(points[step].clone().addScaledVector(lean.clone().add(V(Math.sin(t * 5 + stem * 2) * 0.35, 0, Math.cos(t * 4 + stem) * 0.35)).normalize(), height / 14)); }
    // Bark of long shaggy strips that peel in vertical ribbons.
    pieces.tube(points, 0.15, 0.09, 10, () => bark, (t, turn2) => {
      const ribbon = Math.sin(turn2 * Math.PI * 2 * 5 + t * 6) * 0.5 + 0.5, flake = random();
      return { scale: 1 + 0.06 * ribbon + 0.12 * Math.exp(-t * 7) + (random() - 0.5) * 0.02, color: bark.clone().lerp(strip, ribbon * 0.6 + flake * 0.2).offsetHSL(0, 0, (random() - 0.5) * 0.05) };
    });
    const top = points[points.length - 1], heading = points[points.length - 1].clone().sub(points[points.length - 4]).normalize();
    for (let branch = 0; branch < 4; branch++) { const turn3 = branch * 1.7 + random(); grow(points[9 + (branch % 3) * 2].clone(), V(Math.cos(turn3), 0.9 + random() * 0.5, Math.sin(turn3)), 1.0 + random() * 0.5, 0.06, 2); }
    grow(top, heading, 1.0, 0.07, 2);
  }
  return pieces.geometry();
}
function tamarisk(random: () => number): THREE.BufferGeometry {
  // Tamarisk: several slim reddish-brown stems arching out from the base, hung with fine, feathery, blue-green scale-leaved shoots and long, tapering plumes of tiny pink flowers.
  const pieces = new Pieces(), red = new THREE.Color('#6e4033'), young = new THREE.Color('#8a5240'), greens = ['#8fae9c', '#a2bb9d', '#7fa08e', '#b1c4a4'], pinks = ['#e9a9c0', '#dc93b0', '#f0bfd0'];
  const jitter = (amount: number) => V((random() - 0.5) * amount, (random() - 0.5) * amount, (random() - 0.5) * amount);
  const feather = (points: THREE.Vector3[]) => {
    for (let node = 1; node < points.length; node++) for (let needle = 0; needle < 9; needle++) {
      const along = points[node].clone().sub(points[node - 1]).normalize(), out = jitter(1.7).addScaledVector(along, 0.8); out.y -= 0.3; out.normalize();
      const side = new THREE.Vector3().crossVectors(out, jitter(1)).normalize(), tone = colour(greens[Math.floor(random() * greens.length)], 0.08, random);
      pieces.leaf(points[node].clone(), out, 0.1 + random() * 0.12, 0.007 + random() * 0.004, side, tone.clone().multiplyScalar(0.9), tone);
    }
  };
  const plume = (at: THREE.Vector3, direction: THREE.Vector3) => {
    const length = 0.22 + random() * 0.2, heading = direction.clone().normalize(), points = [at.clone()];
    for (let step = 0; step < 3; step++) { heading.add(jitter(0.25)).normalize(); points.push(points[step].clone().addScaledVector(heading, length / 3)); }
    const base = colour(pinks[Math.floor(random() * pinks.length)], 0.08, random);
    pieces.tube(points, 0.015, 0.004, 5, t => base.clone().lerp(new THREE.Color('#c97d98'), t * 0.5), (t, turn) => ({ scale: 1 + 0.35 * Math.max(0, Math.sin(turn * Math.PI * 2 * 3 + t * 22)), color: base.clone().lerp(new THREE.Color('#fbe0e8'), 0.25 * Math.sin(turn * 40 + t * 30)).offsetHSL(0, 0, (random() - 0.5) * 0.08 - t * 0.04) }));
  };
  const stems = 6 + Math.floor(random() * 3);
  for (let stem = 0; stem < stems; stem++) {
    const turn = stem / stems * Math.PI * 2 + random() * 0.6, spread = 0.5 + random() * 0.6, length = 1.6 + random() * 0.8, points = [V(Math.cos(turn) * 0.05, -0.05, Math.sin(turn) * 0.05)];
    for (let step = 0; step < 7; step++) { const s = (step + 1) / 7; points.push(V(Math.cos(turn) * spread * s * s * length * 0.7 + (random() - 0.5) * 0.06, s * length * (1 - 0.3 * s), Math.sin(turn) * spread * s * s * length * 0.7 + (random() - 0.5) * 0.06)); }
    pieces.tube(points, 0.028, 0.008, 5, t => red.clone().lerp(young, t));
    feather(points.slice(2));
    plume(points[7], points[7].clone().sub(points[6]).add(V(0, 0.4, 0)));
    for (let branchlet = 0; branchlet < 6; branchlet++) {
      const from = points[1 + branchlet], out = V(Math.cos(turn + (random() - 0.5) * 1.6), 0.5 + random() * 0.5, Math.sin(turn + (random() - 0.5) * 1.6)), heading = out.normalize(), shoot = [from.clone()], reach = 0.45 + random() * 0.4;
      for (let step = 0; step < 6; step++) { heading.add(jitter(0.3)); heading.y -= 0.12; heading.normalize(); shoot.push(shoot[step].clone().addScaledVector(heading, reach / 6)); }
      pieces.tube(shoot, 0.011, 0.004, 4, t => red.clone().lerp(young, t));
      feather(shoot);
      if (random() > 0.15) plume(shoot[6], heading.clone().add(V(0, 0.5, 0)));
    }
  }
  return pieces.geometry();
}
function reed(random: () => number): THREE.BufferGeometry {
  const pieces = new Pieces();
  for (let blade = 0; blade < 16; blade++) {
    const turn = random() * 6.28, height = 1.7 + random() * 1.0, lean = 0.1 + random() * 0.55, width = 0.022 + random() * 0.012, base = V((random() - 0.5) * 0.2, 0, (random() - 0.5) * 0.2), green = colour(random() > 0.25 ? '#7f9c4a' : '#a9a85a', 0.1, random);
    const side = V(-Math.sin(turn), 0, Math.cos(turn)), flat = V(Math.cos(turn), 0, Math.sin(turn)), points = [0, 1, 2, 3].map(step => { const s = step / 3; return base.clone().addScaledVector(flat, lean * s * s * height).add(V(0, s * height * (1 - 0.1 * s), 0)); });
    for (let step = 0; step < 3; step++) {
      const w0 = width * (1 - step / 3.4), w1 = width * (1 - (step + 1) / 3.4), a = points[step], b = points[step + 1];
      pieces.triangle(a.clone().addScaledVector(side, w0), a.clone().addScaledVector(side, -w0), b.clone().addScaledVector(side, w1), green); pieces.triangle(a.clone().addScaledVector(side, -w0), b.clone().addScaledVector(side, -w1), b.clone().addScaledVector(side, w1), green);
    }
    if (blade < 2) pieces.blob(points[3].clone().add(V(0, 0.05, 0)), [0.03, 0.17, 0.03], colour('#a89570', 0.15, random), 0, random);
  }
  return pieces.geometry();
}
function greenGrass(random: () => number): THREE.BufferGeometry {
  const pieces = new Pieces();
  for (let blade = 0; blade < 24; blade++) {
    const turn = random() * 6.28, height = 0.22 + random() * 0.3, bend = 0.05 + random() * 0.2, base = V((random() - 0.5) * 0.14, 0, (random() - 0.5) * 0.14), green = colour(random() > 0.3 ? '#6f9a3c' : '#8aa947', 0.12, random);
    const flat = V(Math.cos(turn), 0, Math.sin(turn)), side = V(-Math.sin(turn), 0, Math.cos(turn)), tip = base.clone().addScaledVector(flat, bend).add(V(0, height, 0)), mid = base.clone().addScaledVector(flat, bend * 0.25).add(V(0, height * 0.55, 0));
    pieces.triangle(base.clone().addScaledVector(side, 0.012), base.clone().addScaledVector(side, -0.012), mid.clone().addScaledVector(side, 0.008), green.clone().multiplyScalar(0.8), green.clone().multiplyScalar(0.8), green);
    pieces.triangle(base.clone().addScaledVector(side, -0.012), mid.clone().addScaledVector(side, -0.008), mid.clone().addScaledVector(side, 0.008), green.clone().multiplyScalar(0.8), green, green); pieces.triangle(mid.clone().addScaledVector(side, 0.008), mid.clone().addScaledVector(side, -0.008), tip, green);
  }
  return pieces.geometry();
}

const wood = (variation = 0.5) => new THREE.Color('#6b5338').offsetHSL(0, 0, (variation - 0.5) * 0.08);
/** The stone well, its sweep (a counterweighted pole), the trough and the hitching post, in world position. */
function structures(random: () => number): THREE.Group {
  const group = new THREE.Group(); group.name = 'oasis-structures';
  const stone = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.95 }), timber = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.9 });
  const paint = (geometry: THREE.BufferGeometry, tone: THREE.Color) => { const count = geometry.getAttribute('position').count, colours = new Float32Array(count * 3); for (let index = 0; index < count; index++) { colours[index * 3] = tone.r; colours[index * 3 + 1] = tone.g; colours[index * 3 + 2] = tone.b; } geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3)); return geometry; };
  const place = (geometry: THREE.BufferGeometry, tone: THREE.Color, at: THREE.Vector3, rotation: THREE.Euler = new THREE.Euler()) => { const mesh = geometry.clone(); mesh.deleteAttribute('uv'); paint(mesh, tone); mesh.applyMatrix4(new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromEuler(rotation), V(1, 1, 1))); return mesh.index ? mesh.toNonIndexed() : mesh; };
  const wells: THREE.BufferGeometry[] = [], woods: THREE.BufferGeometry[] = [], ropes: THREE.BufferGeometry[] = [];
  // The curb: five courses of rough field stones, staggered and bedded in mortar, under a ring of flat capstones, round a shaft a metre and a quarter across.
  const shapes = stoneShapes(), curbHeight = 0.93, shaftRadius = 0.6, stoneTones = ['#b3a78c', '#a69b82', '#9a9078', '#c2b79c', '#8f8670', '#b8ab8f'];
  const blob = (shape: number, tone: THREE.Color, at: THREE.Vector3, yaw: number, scale: THREE.Vector3, tilt = 0) => {
    const mesh = shapes[shape].clone(); mesh.deleteAttribute('uv'); paint(mesh, tone);
    mesh.applyMatrix4(new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, yaw, 0)), scale));
    return mesh.index ? mesh.toNonIndexed() : mesh;
  };
  for (let course = 0; course < 5; course++) {
    const count = 13 + (course % 2), radius = 0.84 - course * 0.012;
    for (let block = 0; block < count; block++) {
      const angle = (block + (course % 2) * 0.5 + (random() - 0.5) * 0.2) / count * Math.PI * 2, reach = radius + (random() - 0.5) * 0.05;
      const tone = new THREE.Color(stoneTones[Math.floor(random() * stoneTones.length)]).offsetHSL(0, 0, (random() - 0.5) * 0.05);
      wells.push(blob(Math.floor(random() * 3), tone, V(Math.cos(angle) * reach, 0.1 + course * 0.18 + (random() - 0.5) * 0.02, Math.sin(angle) * reach), -angle + (random() - 0.5) * 0.25, V(0.2 + random() * 0.05, 0.1 + random() * 0.025, 0.2 + random() * 0.08)));
    }
  }
  for (let block = 0; block < 11; block++) {
    const angle = (block + (random() - 0.5) * 0.15) / 11 * Math.PI * 2, tone = new THREE.Color(stoneTones[Math.floor(random() * stoneTones.length)]).offsetHSL(0, 0, 0.03 + (random() - 0.5) * 0.04);
    wells.push(blob(0, tone, V(Math.cos(angle) * 0.78, curbHeight + 0.01, Math.sin(angle) * 0.78), -angle + (random() - 0.5) * 0.2, V(0.27 + random() * 0.04, 0.055, 0.28 + random() * 0.06)));
  }
  // A paving of flat stones round the foot, trodden down by the animals and the buckets.
  for (let block = 0; block < 9; block++) {
    const angle = (block + (random() - 0.5) * 0.3) / 9 * Math.PI * 2, tone = new THREE.Color(stoneTones[Math.floor(random() * stoneTones.length)]).offsetHSL(0, 0, -0.04);
    wells.push(blob(0, tone, V(Math.cos(angle) * 1.32, 0.0, Math.sin(angle) * 1.32), random() * 3, V(0.3 + random() * 0.12, 0.05, 0.26 + random() * 0.1)));
  }
  const curbParts = new THREE.Group();
  // Mortar fills the joints between the stones and caps the wall under the capstones.
  const mortarMaterial = new THREE.MeshStandardMaterial({ color: '#7d7563', roughness: 1, side: THREE.DoubleSide });
  const mortar = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.84, curbHeight, 24, 1, true), mortarMaterial); mortar.position.y = curbHeight / 2; curbParts.add(mortar);
  const cap = new THREE.Mesh(new THREE.RingGeometry(shaftRadius, 0.95, 24).rotateX(-Math.PI / 2), mortarMaterial); cap.position.y = curbHeight - 0.01; curbParts.add(cap);
  // The shaft: a dry-laid lining that darkens and turns damp towards the water.
  const lining = new THREE.CylinderGeometry(shaftRadius, shaftRadius, curbHeight + 0.02, 24, 6, true), liningAt = lining.getAttribute('position'), liningColours: number[] = [], liningTone = new THREE.Color();
  for (let vertex = 0; vertex < liningAt.count; vertex++) {
    const depth = 1 - (liningAt.getY(vertex) + (curbHeight + 0.02) / 2) / (curbHeight + 0.02), turn = Math.atan2(liningAt.getZ(vertex), liningAt.getX(vertex)), course = Math.floor((liningAt.getY(vertex) + 0.5) / 0.18);
    liningTone.set('#a39984').lerp(new THREE.Color('#1f2b26'), Math.min(1, depth * 1.05)).offsetHSL(0, 0, Math.sin(turn * 7 + course * 2.3) * 0.025);
    liningColours.push(liningTone.r, liningTone.g, liningTone.b);
  }
  lining.setAttribute('color', new THREE.Float32BufferAttribute(liningColours, 3));
  const shaft = new THREE.Mesh(lining, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.BackSide })); shaft.position.y = curbHeight / 2; curbParts.add(shaft);
  // The sweep: an upright post with a crossbar, a long pole resting on the crossbar and swinging on it, a stone lashed to the short end as a counterweight,
  // and a bucket on a rope tied to the long end. The pole's line is fixed first and everything else is placed from it.
  const slope = 0.2, along = V(0, Math.sin(slope), Math.cos(slope)), pivot = V(0, 3.07, -1.7), onPole = (distance: number) => pivot.clone().addScaledVector(along, distance);
  woods.push(place(new THREE.BoxGeometry(0.2, 3.0, 0.2), wood(0.3), V(0, 1.5, -1.7)));
  woods.push(place(new THREE.BoxGeometry(0.16, 0.16, 1.5), wood(0.6), V(0, 2.9, -1.7), new THREE.Euler(0, Math.PI / 2, 0)));
  woods.push(place(new THREE.CylinderGeometry(0.055, 0.1, 5.2, 8), wood(0.4), onPole(0.6), new THREE.Euler(Math.PI / 2 - slope, 0, 0)));
  // Counterweight: a rough stone in a rope sling under the short end of the pole.
  const back = onPole(-1.95), stoneAt = back.clone().add(V(0, -0.62, -0.02));
  const weight = new THREE.DodecahedronGeometry(0.34, 0); weight.scale(1, 0.85, 1.1); wells.push(place(weight, new THREE.Color('#8f877a'), stoneAt));
  const hemp = new THREE.Color('#a08a5c'), hempDark = new THREE.Color('#7d6a43');
  ropes.push(place(new THREE.TorusGeometry(0.085, 0.014, 5, 10), hempDark, back.clone().add(V(0, 0.01, 0)), new THREE.Euler(0, Math.PI / 2, 0)));
  for (const side of [-1, 1]) ropes.push(place(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 5), hemp, back.clone().add(V(side * 0.05, -0.3, 0)), new THREE.Euler(0, 0, -side * 0.12)));
  // The rope hangs from a hitch round the pole, over the curb, to the bail of the bucket.
  const ropeTop = onPole(2.53), bucketY = 1.2, ropeBottom = bucketY + 0.42;
  ropes.push(place(new THREE.TorusGeometry(0.1, 0.017, 5, 12), hempDark, ropeTop, new THREE.Euler(0, 0, 0)));
  ropes.push(place(new THREE.CylinderGeometry(0.016, 0.016, ropeTop.y - ropeBottom, 6), hemp, V(0, (ropeTop.y + ropeBottom) / 2, ropeTop.z)));
  for (let twist = 0; twist < 6; twist++) ropes.push(place(new THREE.TorusGeometry(0.02, 0.008, 4, 6), hempDark, V(0, ropeBottom + 0.1 + twist * (ropeTop.y - ropeBottom - 0.2) / 5, ropeTop.z), new THREE.Euler(Math.PI / 2, 0, 0)));
  // The bucket: staves of two woods, two iron hoops, a bottom, a dark inside and an iron bail.
  const staves = 14, shell = new THREE.CylinderGeometry(0.2, 0.15, 0.34, staves, 1, true).toNonIndexed(), shellPosition = shell.getAttribute('position'), shellColours = new Float32Array(shellPosition.count * 3), light = new THREE.Color('#8a6a45'), deep = new THREE.Color('#6b4e32');
  for (let index = 0; index < shellPosition.count; index++) { const stave = Math.floor(Math.floor(index / 6) % staves), tone = (stave % 2 ? light : deep).clone().offsetHSL(0, 0, ((stave * 37) % 7 - 3) * 0.006); shellColours.set([tone.r, tone.g, tone.b], index * 3); }
  shell.setAttribute('color', new THREE.BufferAttribute(shellColours, 3)); shell.deleteAttribute('uv');
  const bucketParts: THREE.BufferGeometry[] = [shell.applyMatrix4(new THREE.Matrix4().makeTranslation(0, bucketY, ropeTop.z))];
  const inside = new THREE.CylinderGeometry(0.19, 0.145, 0.33, staves, 1, true); inside.scale(-1, 1, 1); bucketParts.push(place(inside.toNonIndexed(), new THREE.Color('#3a2a1b'), V(0, bucketY, ropeTop.z)));
  bucketParts.push(place(new THREE.CircleGeometry(0.148, staves).rotateX(Math.PI / 2), new THREE.Color('#4a3622'), V(0, bucketY - 0.16, ropeTop.z)));
  const iron = new THREE.Color('#3b3a38');
  for (const [height, radius] of [[0.1, 0.178], [-0.1, 0.158]] as const) bucketParts.push(place(new THREE.TorusGeometry(radius, 0.011, 4, 18).rotateX(Math.PI / 2), iron, V(0, bucketY + height, ropeTop.z)));
  bucketParts.push(place(new THREE.TorusGeometry(0.2, 0.008, 4, 14, Math.PI), iron, V(0, bucketY + 0.17, ropeTop.z), new THREE.Euler(0, 0, 0)));
  ropes.push(place(new THREE.TorusGeometry(0.03, 0.01, 4, 8), hempDark, V(0, ropeBottom, ropeTop.z), new THREE.Euler(0, Math.PI / 2, 0)));
  const wellMesh = new THREE.Mesh(mergeGeometries(wells)!, stone), wellWood = new THREE.Mesh(mergeGeometries(woods)!, timber), wellRope = new THREE.Mesh(mergeGeometries(ropes)!, timber);
  const bucket = new THREE.Mesh(mergeGeometries(bucketParts)!, new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }));
  // Water stands in the shaft below the rim, so a walker who leans over the curb sees the sky and the wall mirrored in it.
  const dark = new THREE.Mesh(new THREE.CircleGeometry(shaftRadius + 0.01, 24).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#2c5a58', roughness: 0.04, metalness: 0.35 })); dark.position.y = 0.12; dark.name = 'well-water';
  const set = new THREE.Group(); set.add(wellMesh, wellWood, wellRope, bucket, dark, curbParts); [wellMesh, wellWood, wellRope, bucket].forEach(mesh => { mesh.castShadow = true; mesh.receiveShadow = true; });
  set.position.set(well.x, 0, well.z); set.rotation.y = well.yaw; set.name = 'well'; group.add(set);
  // The trough: a hollowed log with the water standing in it, on two flat stones.
  const trunk = new THREE.Group(), logs: THREE.BufferGeometry[] = [];
  logs.push(place(new THREE.BoxGeometry(2.4, 0.1, 0.62), wood(0.3), V(0, 0.32, 0)), place(new THREE.BoxGeometry(2.4, 0.4, 0.09), wood(0.5), V(0, 0.5, 0.27)), place(new THREE.BoxGeometry(2.4, 0.4, 0.09), wood(0.4), V(0, 0.5, -0.27)), place(new THREE.BoxGeometry(0.09, 0.4, 0.62), wood(0.6), V(1.16, 0.5, 0)), place(new THREE.BoxGeometry(0.09, 0.4, 0.62), wood(0.7), V(-1.16, 0.5, 0)));
  logs.push(place(new THREE.BoxGeometry(0.5, 0.26, 0.7), new THREE.Color('#9b9382'), V(0.8, 0.13, 0)), place(new THREE.BoxGeometry(0.5, 0.26, 0.7), new THREE.Color('#948c7b'), V(-0.8, 0.13, 0)));
  const troughMesh = new THREE.Mesh(mergeGeometries(logs)!, timber); troughMesh.castShadow = true; troughMesh.receiveShadow = true; trunk.add(troughMesh);
  const fill = new THREE.Mesh(new THREE.PlaneGeometry(2.25, 0.46).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#4c7f80', roughness: 0.1, metalness: 0.15, transparent: true, opacity: 0.85 })); fill.position.y = 0.6; trunk.add(fill);
  trunk.position.set(trough.x, 0, trough.z); trunk.rotation.y = trough.yaw; trunk.name = 'trough'; group.add(trunk);
  // The hitching post: two stout posts and a rail.
  const rail = [place(new THREE.BoxGeometry(0.16, 1.5, 0.16), wood(0.3), V(-1.1, 0.75, 0)), place(new THREE.BoxGeometry(0.16, 1.5, 0.16), wood(0.5), V(1.1, 0.75, 0)), place(new THREE.CylinderGeometry(0.06, 0.06, 2.5, 6), wood(0.4), V(0, 1.25, 0), new THREE.Euler(0, 0, Math.PI / 2)), place(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6), wood(0.6), V(0, 0.8, 0), new THREE.Euler(0, 0, Math.PI / 2))];
  const post = new THREE.Mesh(mergeGeometries(rail)!, timber); post.castShadow = true; post.position.set(hitching.x, 0, hitching.z); post.rotation.y = hitching.yaw; post.name = 'hitching'; group.add(post);
  return group;
}

const builders: Record<OasisKind, (random: () => number) => THREE.BufferGeometry> = { palm: datePalm, poplar, oleaster, tamarisk, reed, grass: greenGrass };
/** Adds the oasis's plants and structures to `parent`; `ground` places the structures on the terrain. */
export function buildOasis(parent: THREE.Object3D, sites: OasisSite[], ground: (x: number, z: number) => number, seed = 11): THREE.Group {
  const group = new THREE.Group(); group.name = 'oasis'; const random = generator(seed);
  const matrix = new THREE.Matrix4(), rotation = new THREE.Quaternion(), tilt = new THREE.Quaternion(), position = new THREE.Vector3(), scale = new THREE.Vector3(), up = V(0, 1, 0), lean = V(1, 0, 0);
  for (const kind of Object.keys(builders) as OasisKind[]) {
    const list = sites.filter(site => site.kind === kind); if (!list.length) continue;
    const variants = kind === 'palm' || kind === 'poplar' || kind === 'oleaster' || kind === 'tamarisk' ? 3 : 1, geometries = Array.from({ length: variants }, () => builders[kind](random));
    for (let variant = 0; variant < variants; variant++) {
      const mine = list.filter((_, index) => index % variants === variant); if (!mine.length) continue;
      const mesh = new THREE.InstancedMesh(geometries[variant], new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), mine.length);
      mine.forEach((site, index) => {
        rotation.setFromAxisAngle(up, site.yaw); tilt.setFromAxisAngle(lean, kind === 'palm' ? site.lean * 0.4 : kind === 'poplar' ? site.lean * 0.3 : 0); rotation.multiply(tilt);
        position.set(site.x, site.y - 0.05, site.z); scale.setScalar(site.scale); matrix.compose(position, rotation, scale); mesh.setMatrixAt(index, matrix);
      });
      mesh.castShadow = kind === 'palm' || kind === 'poplar' || kind === 'oleaster'; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.name = `oasis-${kind}`; group.add(mesh);
    }
  }
  const built = structures(random);
  for (const child of built.children) child.position.y = ground(child.position.x, child.position.z) - 0.04;
  group.add(built); parent.add(group);
  return group;
}
