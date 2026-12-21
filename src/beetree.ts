import * as THREE from 'three';
import type { LabelSpot, LabelText } from './labels';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { isWood } from './trees';
import type { TreePart } from './trees';

/**
 * A wild honey-bee nest: an old linden, thick and gnarled, with a big hollow in its trunk. Through the opening one sees wax combs hanging
 * from the roof, capped honey above, pollen and brood below; bees crawl on the combs, fan at the entrance and stream out to the meadows
 * and back with pollen on their legs.
 */

export interface BeeSite {
  x: number; y: number; z: number;
  /** Direction (radians, atan2(z, x)) the hollow faces. */
  facing: number;
  /** Trunk height, and height of the hollow's centre above the ground. */
  height: number; hollow: number;
  trunkRadius: number;
  /** World position of the eye that watches the hollow (the lookout platform): nothing of the tree's own crown is grown in the line of sight. */
  view?: THREE.Vector3;
}
export interface BeeField { ground: (x: number, z: number) => number; /** A place in a meadow within the bees' range of the tree. */ flower: (random: () => number) => { x: number; z: number } }

const TAU = Math.PI * 2;
export const beeRange = 110;
const reserves = 130, ballSize = 114, porterCount = 10;
const flyers = 72, fanners = 6, guards = 5, crawlers = 26, courtiers = 6, drones = 4, queens = 1;

// --- Textures ---------------------------------------------------------------------------------------------------

const canvasOf = (size: number, height = size): { canvas: HTMLCanvasElement; c: CanvasRenderingContext2D } | null => {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas'); canvas.width = size; canvas.height = height;
  return { canvas, c: canvas.getContext('2d')! };
};
const rng = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

function barkTexture(): THREE.CanvasTexture | null {
  const made = canvasOf(512); if (!made) return null;
  const { canvas, c } = made, random = rng(11);
  c.fillStyle = '#4a4036'; c.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 900; i++) {
    const x = random() * 512, w = 2 + random() * 6, shade = 30 + random() * 40;
    c.fillStyle = `rgba(${shade},${shade * 0.85},${shade * 0.7},${0.35 + random() * 0.4})`;
    c.fillRect(x, random() * 512, w, 30 + random() * 120);
  }
  for (let i = 0; i < 500; i++) { const x = random() * 512; c.fillStyle = `rgba(150,140,120,${0.08 + random() * 0.12})`; c.fillRect(x, random() * 512, 1 + random() * 2, 20 + random() * 60); }
  for (let i = 0; i < 60; i++) { c.fillStyle = `rgba(70,95,50,${0.15 + random() * 0.2})`; c.beginPath(); c.arc(random() * 512, random() * 512, 6 + random() * 18, 0, TAU); c.fill(); }
  const texture = new THREE.CanvasTexture(canvas); texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
  return texture;
}

/** A hexagonal wax comb face: capped and open honey on top, a band of pollen, brood in the middle (eggs, curled white larvae in open cells, brown-capped pupae), empty cells at the bottom. */
function combTexture(seed: number): THREE.CanvasTexture | null {
  const made = canvasOf(768, 960); if (!made) return null;
  const { canvas, c } = made, random = rng(seed), cell = 22, rowHeight = cell * 0.866;
  c.fillStyle = '#c9a24a'; c.fillRect(0, 0, 768, 960);
  for (let row = 0; row * rowHeight < 990; row++) {
    for (let col = 0; col * cell * 2 < 840; col++) {
      const x = col * cell * 2 + (row % 2 ? cell : 0), y = row * rowHeight + cell * 0.6, v = y / 960;
      const noise = random();
      let fill: string, rim = 'rgba(110,72,18,0.75)', kind = 'plain';
      if (v < 0.07) fill = '#e8dca8';                                        // the wax at the roof
      else if (v < 0.36) fill = noise < 0.58 ? '#eadfae' : noise < 0.85 ? '#e39a14' : '#f0b030';   // capped honey (pale) and open honey (amber)
      else if (v < 0.46) fill = noise < 0.3 ? '#e8a020' : noise < 0.55 ? '#c4651a' : noise < 0.8 ? '#e8d048' : '#7a5a2a';  // pollen stores
      else if (v < 0.84) {
        // The brood nest: a solid patch of capped brood round a core of larvae and eggs, thinning at the edges.
        const centre = Math.hypot((x - 384) / 330, (v - 0.62) / 0.26), edge = noise + centre * 0.55;
        if (edge < 0.55) { fill = '#b79258'; kind = 'capped'; }
        else if (edge < 0.9) { fill = '#d8c488'; kind = 'larva'; }
        else if (edge < 1.1) { fill = '#cdb272'; kind = 'egg'; }
        else fill = '#9c7a3a';
      }
      else fill = noise < 0.6 ? '#7a5a22' : '#a8802c';                       // empty cells
      c.fillStyle = fill; c.strokeStyle = rim; c.lineWidth = 2.5;
      c.beginPath();
      for (let k = 0; k < 6; k++) { const a = k * TAU / 6 + TAU / 12, px = x + Math.cos(a) * cell * 0.98, py = y + Math.sin(a) * cell * 0.98; if (k) c.lineTo(px, py); else c.moveTo(px, py); }
      c.closePath(); c.fill(); c.stroke();
      if (v > 0.07 && v < 0.36 && noise >= 0.58) { c.fillStyle = 'rgba(255,240,170,0.55)'; c.beginPath(); c.arc(x - 4, y - 4, 5, 0, TAU); c.fill(); }
      if (kind === 'capped') {
        // A porous, slightly domed brown cap with a small pore in the middle.
        c.fillStyle = 'rgba(120,84,40,0.55)'; c.beginPath(); c.arc(x, y, cell * 0.62, 0, TAU); c.fill();
        c.fillStyle = 'rgba(55,36,14,0.8)'; c.beginPath(); c.arc(x + (random() - 0.5) * 2, y + (random() - 0.5) * 2, 1.8, 0, TAU); c.fill();
      } else if (kind === 'larva') {
        // A fat white grub curled into a C at the bottom of the open cell, lying in a pale pool of royal-jelly-like food.
        c.fillStyle = 'rgba(70,48,18,0.55)'; c.beginPath(); c.arc(x, y, cell * 0.68, 0, TAU); c.fill();
        c.strokeStyle = '#f6f1e2'; c.lineWidth = 6.5; c.lineCap = 'round'; c.beginPath(); c.arc(x, y, cell * 0.34, 0.5 + random() * 3, 0.5 + random() * 3 + 4.4); c.stroke();
        c.strokeStyle = 'rgba(190,175,130,0.6)'; c.lineWidth = 1; c.beginPath(); c.arc(x, y, cell * 0.34, 0.9, 4.6); c.stroke();
      } else if (kind === 'egg') {
        c.fillStyle = 'rgba(70,48,18,0.5)'; c.beginPath(); c.arc(x, y, cell * 0.62, 0, TAU); c.fill();
        c.strokeStyle = '#f8f4e8'; c.lineWidth = 2.4; c.lineCap = 'round'; const a = random() * TAU; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * cell * 0.42, y + Math.sin(a) * cell * 0.42); c.stroke();
      }
    }
  }
  // A few larger, peanut-shaped queen cells hanging off the bottom edge of the brood patch.
  for (let k = 0; k < 2; k++) {
    const x = 220 + random() * 330, y = 840 + k * 40; c.fillStyle = '#b08848'; c.strokeStyle = 'rgba(80,52,16,0.8)'; c.lineWidth = 3;
    c.beginPath(); c.ellipse(x, y, 17, 32, 0, 0, TAU); c.fill(); c.stroke(); c.fillStyle = 'rgba(70,48,18,0.5)'; for (let j = 0; j < 5; j++) { c.beginPath(); c.arc(x + (random() - 0.5) * 12, y + (random() - 0.5) * 40, 2, 0, TAU); c.fill(); }
  }
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
  return texture;
}

function insideTexture(): THREE.CanvasTexture | null {
  const made = canvasOf(256); if (!made) return null;
  const { canvas, c } = made, random = rng(23);
  c.fillStyle = '#2a1a10'; c.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 400; i++) { c.fillStyle = `rgba(${60 + random() * 50},${35 + random() * 30},${15 + random() * 15},${0.2 + random() * 0.4})`; c.fillRect(random() * 256, random() * 256, 2 + random() * 5, 20 + random() * 80); }
  for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(170,100,20,${0.2 + random() * 0.3})`; c.beginPath(); c.arc(random() * 256, random() * 256, 4 + random() * 10, 0, TAU); c.fill(); }  // propolis
  const texture = new THREE.CanvasTexture(canvas); texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// --- The bee ----------------------------------------------------------------------------------------------------

/** Vertex attributes: color, aKind (1 wing-left, 2 wing-right, 3 pollen basket, 0 body). */
const tag = (geometry: THREE.BufferGeometry, color: string, kind = 0): THREE.BufferGeometry => {
  const base = geometry.index ? geometry.toNonIndexed() : geometry, count = base.getAttribute('position').count, tint = new THREE.Color(color);
  const colors = new Float32Array(count * 3), kinds = new Float32Array(count);
  for (let i = 0; i < count; i++) { colors[i * 3] = tint.r; colors[i * 3 + 1] = tint.g; colors[i * 3 + 2] = tint.b; kinds[i] = kind; }
  base.setAttribute('color', new THREE.BufferAttribute(colors, 3)); base.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1)); base.deleteAttribute('uv');
  return base;
};
const blob = (x: number, y: number, z: number, rx: number, ry: number, rz: number, color: string, kind = 0): THREE.BufferGeometry => {
  const g = new THREE.SphereGeometry(1, 10, 7); g.scale(rx, ry, rz); g.translate(x, y, z); return tag(g, color, kind);
};

/** A honey bee of unit length, head toward +z: fuzzy brown thorax, banded abdomen, big eyes, six legs, two pollen baskets. Wings are a separate geometry. */
export function buildBeeBody(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(blob(0, 0.2, 0.42, 0.17, 0.16, 0.14, '#2a2018'));          // head
  parts.push(blob(-0.1, 0.22, 0.5, 0.07, 0.09, 0.08, '#3a2c20'), blob(0.1, 0.22, 0.5, 0.07, 0.09, 0.08, '#3a2c20'));   // eyes
  parts.push(blob(0, 0.22, 0.14, 0.22, 0.21, 0.24, '#a8742a'));         // thorax, fuzzy golden brown
  parts.push(blob(0, 0.23, 0.16, 0.2, 0.16, 0.2, '#c8923a'));           // lighter fuzz on top
  const bands = ['#d8a02a', '#1e1810', '#d49a26', '#1e1810', '#c08a22', '#16120c'];
  bands.forEach((color, i) => parts.push(blob(0, 0.2 - i * 0.012, -0.14 - i * 0.1, 0.19 - i * 0.012, 0.17 - i * 0.012, 0.075, color)));
  for (const side of [-1, 1]) {
    for (const [z, reach] of [[0.22, 0.2], [0.12, 0.26], [0.02, 0.3]] as const) {
      const leg = new THREE.CylinderGeometry(0.014, 0.01, 0.3, 4); leg.rotateZ(side * 0.9); leg.translate(side * 0.19, 0.05, z - reach * 0.1);
      parts.push(tag(leg, '#2a1c10'));
    }
    parts.push(blob(side * 0.22, 0.06, 0.0, 0.055, 0.075, 0.08, '#e88a14', 3));   // pollen basket on the hind leg
    const antenna = new THREE.CylinderGeometry(0.008, 0.008, 0.3, 4); antenna.rotateX(1.2); antenna.rotateZ(side * 0.3); antenna.translate(side * 0.06, 0.32, 0.64);
    parts.push(tag(antenna, '#1a120c'));
  }
  const merged = mergeGeometries(parts, false)!; parts.forEach(part => part.dispose());
  return merged;
}
/** Two pairs of wings per side, as flat leaves hinged at the thorax. */
export function buildBeeWings(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) for (const [length, width, z] of [[0.7, 0.28, 0.18], [0.48, 0.2, 0.08]] as const) {
    const wing = new THREE.CircleGeometry(1, 10); wing.scale(length * 0.5, width * 0.5, 1); wing.rotateX(-Math.PI / 2); wing.translate(side * (0.12 + length * 0.5), 0.4, z);
    parts.push(tag(wing, '#d6e2e8', side > 0 ? 2 : 1));
  }
  const merged = mergeGeometries(parts, false)!; parts.forEach(part => part.dispose());
  return merged;
}

function beeMaterial(clock: { value: number }, wings: boolean): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: wings ? 0.2 : 0.85, side: wings ? THREE.DoubleSide : THREE.FrontSide, transparent: wings, opacity: wings ? 0.5 : 1, depthWrite: !wings });
  material.onBeforeCompile = shader => {
    shader.uniforms.uTime = clock;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aKind;\nattribute float aPhase;\nattribute vec2 aBee;\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        if (aKind > 2.5) { transformed *= aBee.y; }
        else if (aKind > 0.5) {
          float side = aKind > 1.5 ? 1.0 : -1.0;
          vec3 hinge = vec3(side * 0.12, 0.4, 0.1);
          vec3 rel = transformed - hinge;
          if (aBee.x > 0.5) {
            float a = sin(uTime * 110.0 + aPhase * 6.2831) * 0.9 * side;
            float ca = cos(a), sa = sin(a);
            transformed = hinge + vec3(rel.x * ca - rel.y * sa, rel.x * sa + rel.y * ca, rel.z);
          } else {
            // Folded along the back.
            transformed = vec3(side * 0.09 + rel.z * 0.6, 0.25, 0.1 - abs(rel.x) * 0.95);
          }
        }`);
  };
  return material;
}

// --- The tree ---------------------------------------------------------------------------------------------------

/** Cut a model's foliage into small tufts of leaves (by a coarse grid), each centred on its own middle, to be set on twig tips. */
function leafTufts(parts: TreePart[], cell = 1.2, minTriangles = 14): { geometry: THREE.BufferGeometry; material: THREE.Material }[] {
  const tufts: { geometry: THREE.BufferGeometry; material: THREE.Material }[] = [];
  for (const part of parts) {
    if (isWood(part.material)) continue;
    const source = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry, position = source.getAttribute('position');
    const cells = new Map<string, number[]>();
    for (let t = 0; t + 2 < position.count; t += 3) {
      const x = (position.getX(t) + position.getX(t + 1) + position.getX(t + 2)) / 3, y = (position.getY(t) + position.getY(t + 1) + position.getY(t + 2)) / 3, z = (position.getZ(t) + position.getZ(t + 1) + position.getZ(t + 2)) / 3;
      const key = `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
      (cells.get(key) ?? cells.set(key, []).get(key)!).push(t);
    }
    const middle = (t: number, into: THREE.Vector3) => into.set(0, 0, 0).add(new THREE.Vector3(position.getX(t), position.getY(t), position.getZ(t))).add(new THREE.Vector3(position.getX(t + 1), position.getY(t + 1), position.getZ(t + 1))).add(new THREE.Vector3(position.getX(t + 2), position.getY(t + 2), position.getZ(t + 2))).divideScalar(3);
    for (const all of cells.values()) {
      if (all.length < minTriangles) continue;
      // Stray leaves at the far edge of a cell would hang in the air once the tuft sits on a twig tip: keep only the dense core of the cell.
      const spot = new THREE.Vector3(), mean = new THREE.Vector3();
      for (const t of all) mean.add(middle(t, spot));
      mean.divideScalar(all.length);
      const distances = all.map(t => middle(t, spot).distanceTo(mean)), sorted = [...distances].sort((a, b) => a - b);
      const reach = Math.min(cell * 0.55, sorted[Math.floor(sorted.length * 0.8)] * 1.1);
      const triangles = all.filter((_, index) => distances[index] <= reach);
      if (triangles.length < minTriangles) continue;
      const geometry = new THREE.BufferGeometry(), centre = new THREE.Vector3();
      for (const t of triangles) for (let k = 0; k < 3; k++) centre.add(new THREE.Vector3(position.getX(t + k), position.getY(t + k), position.getZ(t + k)));
      centre.divideScalar(triangles.length * 3);
      for (const name of Object.keys(source.attributes)) {
        const attribute = source.getAttribute(name), size = attribute.itemSize, array = new (attribute.array.constructor as new (n: number) => Float32Array)(triangles.length * 3 * size);
        triangles.forEach((from, to) => { for (let k = 0; k < 3; k++) for (let c = 0; c < size; c++) array[(to * 3 + k) * size + c] = attribute.array[(from + k) * size + c]; });
        geometry.setAttribute(name, new THREE.BufferAttribute(array, size, attribute.normalized));
      }
      geometry.translate(-centre.x, -centre.y, -centre.z);
      tufts.push({ geometry, material: part.material });
    }
  }
  return tufts;
}

/** A curved, tapering tube along `points`, radii `radii`; bark texture runs along its length. */
export function tube(points: THREE.Vector3[], radii: number[], sides: number): THREE.BufferGeometry {
  const positions: number[] = [], normals: number[] = [], uvs: number[] = [], indices: number[] = [];
  const side = new THREE.Vector3(), up = new THREE.Vector3(), along = new THREE.Vector3();
  let length = 0;
  for (let i = 0; i < points.length; i++) {
    along.copy(points[Math.min(i + 1, points.length - 1)]).sub(points[Math.max(i - 1, 0)]).normalize();
    side.crossVectors(along, Math.abs(along.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize();
    up.crossVectors(side, along).normalize();
    if (i) length += points[i].distanceTo(points[i - 1]);
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * TAU, nx = Math.cos(a), ny = Math.sin(a);
      const n = side.clone().multiplyScalar(nx).add(up.clone().multiplyScalar(ny));
      positions.push(points[i].x + n.x * radii[i], points[i].y + n.y * radii[i], points[i].z + n.z * radii[i]); normals.push(n.x, n.y, n.z); uvs.push(j / sides, length / 2.2);
    }
  }
  for (let i = 0; i < points.length - 1; i++) for (let j = 0; j < sides; j++) { const a = i * (sides + 1) + j, b = a + sides + 1; indices.push(a, b, a + 1, a + 1, b, b + 1); }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3)); geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); geometry.setIndex(indices);
  return geometry;
}

/**
 * A grown crown: from the trunk's thinning top, limbs curve out and up; every limb sprouts thinner branches along its length, every branch
 * thinner twigs, and every twig ends in a tuft of real beech leaves. All of it starts on the wood that carries it, so nothing hangs in the air,
 * and no thick limb ends bare.
 */
export function grownCrown(parts: TreePart[], trunk: { top: number; from: number; radiusAt: (y: number) => number; lean: (y: number) => { x: number; z: number }; viewAngle?: number }, bark: THREE.Material, random: () => number, avoid?: (point: THREE.Vector3, radius: number) => boolean, shape: { limbRatio?: number; minLimb?: number } = {}): THREE.Group {
  const { limbRatio = 0.55, minLimb = 0.2 } = shape;
  const group = new THREE.Group(), wood: THREE.BufferGeometry[] = [];
  const tufts = leafTufts(parts), placed = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const rand = (low: number, high: number) => low + random() * (high - low);
  const tuft = (at: THREE.Vector3, size: number) => {
    if (!tufts.length) return;
    if (avoid?.(at, size * 1.3)) return;
    const pick = tufts[Math.floor(random() * tufts.length)], geometry = pick.geometry.clone();
    geometry.applyMatrix4(new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromEuler(new THREE.Euler((random() - 0.5) * 0.6, random() * TAU, (random() - 0.5) * 0.6)), new THREE.Vector3(size, size * rand(0.8, 1.05), size)));
    (placed.get(pick.material) ?? placed.set(pick.material, []).get(pick.material)!).push(geometry);
  };
  const grow = (start: THREE.Vector3, heading: THREE.Vector3, length: number, radius: number, depth: number): void => {
    const segments = [8, 6, 4][depth] ?? 4, points = [start.clone()], radii = [radius];
    const bend = new THREE.Vector3(random() - 0.5, (random() - 0.3) * 0.4, random() - 0.5).multiplyScalar(0.34);
    const direction = heading.clone().normalize();
    for (let i = 1; i <= segments; i++) {
      direction.add(bend.clone().multiplyScalar(1 / segments * 2)).add(new THREE.Vector3((random() - 0.5) * 0.14, 0.05 + depth * 0.025, (random() - 0.5) * 0.14)).normalize();
      points.push(points[i - 1].clone().add(direction.clone().multiplyScalar(length / segments)));
      radii.push(radius * Math.max(0.16, 1 - 0.84 * Math.pow(i / segments, 0.9)));
    }
    // A branch that would cross the line of sight to the hollow is not grown at all.
    if (avoid && depth >= 1 && points.some((point, index) => avoid(point, radii[index] + 0.15))) return;
    wood.push(tube(points, radii, depth < 2 ? 8 : 5));
    const at = (t: number) => { const f = t * segments, i = Math.min(segments - 1, Math.floor(f)), k = f - i; return { point: points[i].clone().lerp(points[i + 1], k), radius: radii[i] + (radii[i + 1] - radii[i]) * k, heading: points[i + 1].clone().sub(points[i]).normalize() }; };
    if (depth >= 2) { for (const t of [0.55, 0.8, 1]) { const spot = at(t); tuft(spot.point, rand(1.35, 1.9) * (t === 1 ? 1.1 : 0.85)); } return; }
    const children = depth === 0 ? 5 + Math.floor(random() * 2) : 3 + Math.floor(random() * 2);
    for (let c = 0; c < children; c++) {
      const t = 0.28 + 0.66 * (c + random() * 0.6) / children, spot = at(Math.min(0.97, t));
      const turn = (c % 2 ? 1 : -1) * rand(0.5, 1.2), perpendicular = new THREE.Vector3(-spot.heading.z, 0, spot.heading.x).normalize().multiplyScalar(Math.sin(turn)).add(spot.heading.clone().multiplyScalar(Math.cos(turn) + 0.5)).add(new THREE.Vector3(0, rand(0.05, 0.45), 0));
      grow(spot.point.clone().sub(spot.heading.clone().multiplyScalar(spot.radius * 0.5)), perpendicular, length * rand(0.5, 0.7) * (1 - t * 0.35), Math.max(0.025, spot.radius * rand(0.5, 0.65)), depth + 1);
    }
    // The tip carries its own leaves, so a limb never ends bare.
    const end = at(1); tuft(end.point, rand(1.5, 2)); tuft(end.point.clone().add(new THREE.Vector3(0, 0.5, 0)), rand(1.2, 1.7));
  };
  // Limbs leave the thinning upper trunk in a ring, climbing higher the nearer the top.
  const limbs = 7;
  for (let k = 0; k < limbs; k++) {
    let a = (k / limbs) * TAU + random() * 0.5;
    // Limbs on the viewer's side swing round away from the line of sight.
    if (avoid && trunk.viewAngle !== undefined) { const turn = Math.atan2(Math.sin(a - trunk.viewAngle), Math.cos(a - trunk.viewAngle)); if (Math.abs(turn) < 1.1) a = trunk.viewAngle + (turn < 0 ? -1.1 : 1.1); }
    const start = trunk.from + (trunk.top * 0.9 - trunk.from) * k / (limbs - 1) + rand(-0.3, 0.3), l = trunk.lean(start), r = trunk.radiusAt(start) * limbRatio;
    const reach = rand(5.2, 7.2) * (1 - 0.35 * (k / (limbs - 1)));
    const heading = new THREE.Vector3(Math.cos(a), rand(0.5, 0.95) + 0.5 * k / limbs, Math.sin(a));
    grow(new THREE.Vector3(Math.cos(a) * r * 0.4 + l.x, start, Math.sin(a) * r * 0.4 + l.z), heading, reach, Math.max(minLimb, r), 0);
  }
  // The leader: the trunk's own tip carries straight on up.
  const l = trunk.lean(trunk.top);
  grow(new THREE.Vector3(l.x, trunk.top - 0.4, l.z), new THREE.Vector3(0.1, 1, 0.05), 6.5, Math.max(minLimb * 0.5, trunk.radiusAt(trunk.top) * 0.95), 0);
  const mesh = new THREE.Mesh(mergeGeometries(wood, false)!, bark); mesh.castShadow = true; group.add(mesh);
  for (const [material, list] of placed) { const leaves = new THREE.Mesh(mergeGeometries(list, false)!, material); leaves.castShadow = true; group.add(leaves); }
  return group;
}

function buildTree(site: BeeSite, ground: (x: number, z: number) => number, random: () => number, crownParts?: TreePart[]): { group: THREE.Group; hollow: THREE.Group; entrance: THREE.Vector3; out: THREE.Vector3; comb: THREE.Mesh; lip: THREE.Vector3; rim: { rx: number; ry: number; z: number } } {
  const group = new THREE.Group(), { height, trunkRadius, hollow: hollowHeight } = site;
  group.position.set(site.x, site.y, site.z);
  // With a model crown the trunk carries on well past `height`, thinning steadily into the leader.
  const top = crownParts ? height * 1.3 : height;
  const bark = barkTexture(), rings = crownParts ? Math.round(top / 0.12) : 28, segments = crownParts ? 48 : 24;
  if (bark) bark.repeat.set(3, 3.5);
  // The opening of the hollow: an old limb scar, an oval hole in the trunk itself, ringed by a low lip of healed bark.
  const open = 0.7, sx = 0.72, sy = 0.85, sz = 0.3, sink = -0.13, depth = 0.32;
  const holeX = sx * Math.sin(open) * 0.9, holeY = sy * Math.sin(open) * 0.9;
  // A trunk that swells at the base, leans a little and thins towards the broken crown.
  const positions: number[] = [], uvs: number[] = [], indices: number[] = [];
  const radiusAt = (y: number, angle: number) => trunkRadius * (1 + 0.55 * Math.exp(-y * 1.1) - (crownParts ? 0.72 * Math.pow(y / top, 2.2) : 0.3 * (y / height))) * (1 + 0.06 * Math.sin(angle * 5 + y * 0.8) + 0.04 * Math.sin(angle * 9 - y * 1.7));
  const lean = (y: number) => ({ x: Math.sin(y * 0.35) * 0.1, z: Math.cos(y * 0.3) * 0.08 });
  for (let i = 0; i <= rings; i++) {
    const y = (i / rings) * top;
    for (let j = 0; j <= segments; j++) {
      const a = (j / segments) * TAU, r = radiusAt(y, a), l = lean(y);
      positions.push(Math.cos(a) * r + l.x, y - (i === 0 ? 0.5 : 0), Math.sin(a) * r + l.z); uvs.push(j / segments, y / 2.2);
    }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < segments; j++) {
    const a = i * (segments + 1) + j, b = a + segments + 1;
    // Leave the hole open: skip the quads whose middle falls inside the opening.
    if (crownParts) {
      const yc = ((i + 0.5) / rings) * top - hollowHeight, turn = Math.atan2(Math.sin(((j + 0.5) / segments) * TAU - site.facing), Math.cos(((j + 0.5) / segments) * TAU - site.facing));
      const across = turn * radiusAt(hollowHeight, site.facing);
      if ((across / holeX) ** 2 + (yc / holeY) ** 2 < 1) continue;
    }
    indices.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const trunkGeometry = new THREE.BufferGeometry();
  trunkGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); trunkGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); trunkGeometry.setIndex(indices); trunkGeometry.computeVertexNormals();
  const barkMaterial = new THREE.MeshStandardMaterial({ map: bark ?? undefined, color: bark ? '#ffffff' : '#4a4036', roughness: 1 });
  const trunk = new THREE.Mesh(trunkGeometry, barkMaterial); trunk.castShadow = true; trunk.receiveShadow = true; group.add(trunk);

  // Boughs and leaf masses.
  const leaf = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });
  const boughs: THREE.BufferGeometry[] = [];
  const topY = height + 0.2;
  const mass = (x: number, y: number, z: number, size: number) => {
    const g = new THREE.IcosahedronGeometry(1, 1); g.scale(size, size * 0.7, size); g.translate(x, y, z);
    const pos = g.getAttribute('position'), colors = new Float32Array(pos.count * 3), tint = new THREE.Color();
    for (let k = 0; k < pos.count; k++) { tint.set(['#5f8a2c', '#78a038', '#4e7a28', '#8aa83a'][Math.floor(random() * 4)]); colors[k * 3] = tint.r; colors[k * 3 + 1] = tint.g; colors[k * 3 + 2] = tint.b; }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3)); g.deleteAttribute('uv'); boughs.push(g.toNonIndexed());
  };
  const limbs = new THREE.Group();
  for (let k = 0; k < (crownParts ? 0 : 6); k++) {
    const a = (k / 6) * TAU + random() * 0.5, start = height * (0.62 + random() * 0.3), reach = 2.6 + random() * 1.6, rise = 1.4 + random() * 1.4;
    const root = new THREE.Vector3(Math.cos(a) * trunkRadius * 0.5, start, Math.sin(a) * trunkRadius * 0.5), tip = new THREE.Vector3(Math.cos(a) * reach, start + rise, Math.sin(a) * reach);
    const length = root.distanceTo(tip), limb = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.24, length, 7), barkMaterial);
    limb.position.copy(root).add(tip).multiplyScalar(0.5); limb.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tip.clone().sub(root).normalize()); limb.castShadow = true; limbs.add(limb);
    mass(tip.x, tip.y + 0.4, tip.z, 1.6 + random() * 0.7);
    mass(tip.x * 0.6, tip.y + 0.9, tip.z * 0.6, 1.4 + random() * 0.6);
  }
  // The cone of sight from the hollow to the watcher: it widens with distance, and no branch or leaf may stand in it.
  let avoid: ((point: THREE.Vector3, radius: number) => boolean) | undefined, viewAngle: number | undefined;
  if (site.view) {
    const lh = lean(hollowHeight), from = new THREE.Vector3(Math.cos(site.facing) * radiusAt(hollowHeight, site.facing) + lh.x, hollowHeight, Math.sin(site.facing) * radiusAt(hollowHeight, site.facing) + lh.z);
    const to = new THREE.Vector3(site.view.x - site.x, site.view.y - site.y, site.view.z - site.z), line = to.clone().sub(from), lengthSq = line.lengthSq(), length = Math.sqrt(lengthSq), near = new THREE.Vector3();
    viewAngle = Math.atan2(line.z, line.x);
    avoid = (point, radius) => {
      const t = THREE.MathUtils.clamp(point.clone().sub(from).dot(line) / lengthSq, 0, 1);
      near.copy(from).addScaledVector(line, t);
      return point.distanceTo(near) < 0.9 + 0.12 * t * length + radius * 0.8;
    };
  }
  if (crownParts) group.add(grownCrown(crownParts, { top, from: Math.max(top * 0.5, hollowHeight + 2.5), radiusAt: y => radiusAt(y, 0), lean, viewAngle }, barkMaterial, random, avoid));
  else {
    mass(0, topY + 0.9, 0, 2.0); mass(0.6, topY + 0.2, -0.4, 1.6);
    group.add(limbs);
    const crown = new THREE.Mesh(mergeGeometries(boughs, false)!, leaf); crown.castShadow = true; group.add(crown);
  }

  // The hollow: a burl swelling out of the trunk with a tall opening, dark inside.
  const hollow = new THREE.Group();
  const l = lean(hollowHeight), rHere = radiusAt(hollowHeight, site.facing);
  const dx = Math.cos(site.facing), dz = Math.sin(site.facing);
  const set = crownParts ? rHere - depth : rHere * 0.98;
  hollow.position.set(dx * set + l.x, hollowHeight, dz * set + l.z);
  hollow.rotation.y = Math.PI / 2 - site.facing;   // local +z points out of the trunk
  const shell = (scale: number, side: THREE.Side, material: THREE.Material) => {
    const g = new THREE.SphereGeometry(1, 28, 16, 0, TAU, open, Math.PI / 2 - open); g.rotateX(Math.PI / 2); g.scale(sx * scale, sy * scale, sz * scale); g.translate(0, 0, -sink);
    const mesh = new THREE.Mesh(g, material); (material as THREE.MeshStandardMaterial).side = side; return mesh;
  };
  const outer = shell(1, THREE.FrontSide, barkMaterial.clone()); outer.castShadow = true;
  const rotten = insideTexture(), innerMaterial = new THREE.MeshStandardMaterial({ map: rotten ?? undefined, color: rotten ? '#ffffff' : '#2a1a10', roughness: 1, emissive: '#3a2008', emissiveIntensity: 0.9 });
  const inner = crownParts ? (() => {
    // A cavity eaten into the trunk: a half-egg running back behind the opening.
    const g = new THREE.SphereGeometry(1, 28, 20, 0, TAU, open, Math.PI - open); g.rotateX(Math.PI / 2); g.scale(sx * 0.9, sy * 0.9, 0.3); g.translate(0, 0, -sink);
    innerMaterial.side = THREE.BackSide; return new THREE.Mesh(g, innerMaterial);
  })() : shell(0.88, THREE.BackSide, innerMaterial);
  hollow.add(outer, inner);
  // A warm glow inside so the combs, queen, drones and brood can be seen through the opening even in shade.
  const glow = new THREE.PointLight('#ffb862', 1.6, 3.2, 1.6); glow.position.set(0, 0.05, 0.3); hollow.add(glow);
  const rimRadiusX = sx * Math.sin(open), rimRadiusY = sy * Math.sin(open), rimZ = sz * Math.cos(open) - sink;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.07, 8, 36), barkMaterial.clone()); rim.scale.set(rimRadiusX * 0.97, rimRadiusY * 0.97, 1.4); rim.position.z = rimZ; hollow.add(rim);
  // The back wall of the cavity, just in front of the trunk's surface so that no bark shows through.
  const back = new THREE.Mesh(new THREE.CircleGeometry(1, 24), innerMaterial.clone()); (back.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide; back.scale.set(sx * 0.88 * 0.97, sy * 0.88 * 0.97, 1); back.position.z = -0.02; if (!crownParts) hollow.add(back);
  // Combs: two hang from the roof facing the opening, a third behind.
  const waxMaterial = (seed: number) => new THREE.MeshStandardMaterial({ map: combTexture(seed) ?? undefined, color: '#ffffff', roughness: 0.55, emissive: '#4a2c08', emissiveIntensity: 0.55, side: THREE.DoubleSide });
  const combFront = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.66, 0.05), [waxMaterial(5), waxMaterial(5), waxMaterial(5), waxMaterial(5), waxMaterial(7), waxMaterial(7)]);
  combFront.position.set(0.0, 0.04, 0.2); hollow.add(combFront);
  const combBack = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.74, 0.05), [waxMaterial(9), waxMaterial(9), waxMaterial(9), waxMaterial(9), waxMaterial(13), waxMaterial(13)]);
  combBack.position.set(-0.03, 0.07, 0.05); hollow.add(combBack);
  const combSide = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.52, 0.34), waxMaterial(17)); combSide.position.set(0.25, 0.2, 0.12); hollow.add(combSide);
  // No landing board: bees land on the bare, propolis-stained bark of the rim.
  group.add(hollow);

  group.updateMatrixWorld(true);
  const entrance = new THREE.Vector3(0, 0, rimZ + 0.1).applyMatrix4(hollow.matrixWorld);
  const out = new THREE.Vector3(dx, 0, dz);
  const lip = new THREE.Vector3(0, -rimRadiusY * 0.97 + 0.03, rimZ + 0.1).applyMatrix4(hollow.matrixWorld);
  void ground;
  return { group, hollow, entrance, out, comb: combFront, lip, rim: { rx: rimRadiusX * 0.97, ry: rimRadiusY * 0.97, z: rimZ } };
}

// --- The bees ---------------------------------------------------------------------------------------------------

type Phase = 'inside' | 'out' | 'forage' | 'back' | 'enter' | 'fan' | 'guard' | 'loop' | 'crawl' | 'queen' | 'court' | 'drone' | 'victim' | 'gone' | 'ball' | 'fall' | 'lie' | 'porter';
interface Bee {
  phase: Phase; timer: number; from: THREE.Vector3; to: THREE.Vector3; mid: THREE.Vector3; t: number; duration: number;
  position: THREE.Vector3; heading: number; seed: number; pollen: number; side: number; u: number; v: number; dir: number;
  /** Place on the rim of the opening (radians round the ellipse), the way it is walking (-1, 0, 1) and the seconds left of the current spell. */
  ang: number; walk: number; pause: number; index: number;
}

export class BeeTree {
  readonly group = new THREE.Group();
  readonly site: BeeSite;
  private readonly bees: Bee[] = [];
  readonly body: THREE.InstancedMesh;
  private readonly wings: THREE.InstancedMesh;
  private readonly clock = { value: 0 };
  private readonly field: BeeField;
  private readonly random: () => number;
  private readonly entrance: THREE.Vector3;
  private readonly lip: THREE.Vector3;
  private readonly out: THREE.Vector3;
  private readonly hollow: THREE.Group;
  private readonly comb: THREE.Mesh;
  private readonly rim: { rx: number; ry: number; z: number };
  /** The queen, drones and fixed spots in the hollow the walker can aim at and have named. */
  readonly labelSpots: { spot: LabelSpot; moving: boolean }[] = [];
  private readonly beeAttr: THREE.InstancedBufferAttribute;
  private readonly phaseAttr: THREE.InstancedBufferAttribute;
  private elapsed = 0;
  active = false;

  constructor(scene: THREE.Scene, site: BeeSite, field: BeeField, random: () => number, crown?: TreePart[]) {
    this.site = site; this.field = field; this.random = random;
    const built = buildTree(site, field.ground, random, crown);
    this.group.add(built.group); this.hollow = built.hollow; this.entrance = built.entrance; this.out = built.out; this.comb = built.comb; this.lip = built.lip; this.rim = built.rim;
    this.group.name = 'bee tree';
    const total = flyers + fanners + guards + crawlers + queens + courtiers + drones + reserves;
    const bodyGeometry = buildBeeBody(), wingGeometry = buildBeeWings();
    this.phaseAttr = new THREE.InstancedBufferAttribute(new Float32Array(total), 1);
    this.beeAttr = new THREE.InstancedBufferAttribute(new Float32Array(total * 2), 2);
    for (const geometry of [bodyGeometry, wingGeometry]) { geometry.setAttribute('aPhase', this.phaseAttr); geometry.setAttribute('aBee', this.beeAttr); }
    this.body = new THREE.InstancedMesh(bodyGeometry, beeMaterial(this.clock, false), total);
    this.wings = new THREE.InstancedMesh(wingGeometry, beeMaterial(this.clock, true), total);
    for (const mesh of [this.body, this.wings]) { mesh.frustumCulled = false; mesh.count = 0; this.group.add(mesh); }
    this.wings.renderOrder = 2;
    scene.add(this.group);
    const origin = this.entrance;
    for (let i = 0; i < total; i++) {
      const crawlEnd = flyers + fanners + guards + crawlers;
      const kind: Phase = i < flyers ? 'inside' : i < flyers + fanners ? 'fan' : i < flyers + fanners + guards ? 'guard' : i < crawlEnd ? 'crawl' : i < crawlEnd + queens ? 'queen' : i < crawlEnd + queens + courtiers ? 'court' : i < crawlEnd + queens + courtiers + drones ? 'drone' : 'inside';
      const bee: Bee = { phase: kind, timer: random() * 16, from: new THREE.Vector3(), to: new THREE.Vector3(), mid: new THREE.Vector3(), t: 0, duration: 1, position: origin.clone(), heading: random() * TAU, seed: random() * 100, pollen: 0, side: random() < 0.5 ? -1 : 1, u: (random() - 0.5) * 0.4, v: (random() - 0.5) * 0.5, dir: random() * TAU, ang: 0, walk: 0, pause: random() * 4, index: i };
      // Rim bees start somewhere on the ridge round the opening: fanners low down on it, guards anywhere.
      if (kind === 'fan') bee.ang = Math.PI * (1.18 + random() * 0.64); else if (kind === 'guard') bee.ang = random() * TAU;
      if (kind === 'queen') { bee.u = -0.02; bee.v = -0.08; this.queenIndex = i; }
      if (i >= crawlEnd + queens + courtiers + drones) bee.timer = Infinity;   // a reserve: waits inside the dark until the nest needs her
      if (kind === 'drone') { bee.u = (random() - 0.5) * 0.3; bee.v = -0.2 + random() * 0.4; }
      this.bees.push(bee);
      this.phaseAttr.setX(i, random());
      // Flyers start spread through their cycle, some already out in the meadow.
      if (kind === 'inside' && random() < 0.55) { this.startOut(bee); bee.t = random(); }
    }
    this.makeLabels();
  }
  /** Where the hornets meet the bees (world space). */
  lipWorld(into: THREE.Vector3): THREE.Vector3 { return into.copy(this.lip); }
  insideWorld(into: THREE.Vector3): THREE.Vector3 { return into.set(0, -0.04, this.rim.z - 0.06).applyMatrix4(this.hollow.matrixWorld); }
  entranceWorld(into: THREE.Vector3): THREE.Vector3 { return into.copy(this.entrance); }
  get outward(): THREE.Vector3 { return this.out; }
  /** Where bark is, just below the opening, for a hornet to perch on. */
  perchWorld(into: THREE.Vector3): THREE.Vector3 { return into.set(0, -this.rim.ry - 0.13, 0.35).applyMatrix4(this.hollow.matrixWorld); }
  /** Takes a slow bee from the door: it stops and trembles until a hornet takes it. */
  pickVictim(): number | null {
    const options = this.bees.filter(bee => bee.phase === 'guard' || bee.phase === 'fan');
    if (!options.length) return null;
    const bee = options[Math.floor(this.random() * options.length)]; bee.phase = 'victim'; bee.pause = 0; bee.timer = this.elapsed; return bee.index;
  }
  victimAt(index: number, into: THREE.Vector3): boolean {
    const bee = this.bees[index]; if (bee.phase !== 'victim') return false;
    this.rimAt(bee.ang, into); return true;
  }
  removeVictim(index: number): void { const bee = this.bees[index]; bee.phase = 'gone'; bee.timer = 60 + this.random() * 30; }
  /** The workers swarm into a ball round the hornet at `centre`. */
  startBall(centre: THREE.Vector3): void {
    this.ball = { centre: centre.clone(), age: 0 };
    let taken = 0;
    for (const bee of this.bees) {
      if (taken >= ballSize) break;
      if (bee.phase !== 'inside' || bee.timer !== Infinity) continue;
      bee.phase = 'ball'; taken++;
      bee.from.set(this.random() - 0.5, this.random() - 0.5, this.random() - 0.5).normalize();
      bee.to.set(this.random() - 0.5, this.random() - 0.5, this.random() - 0.5).normalize();
      bee.t = 2 + this.random() * 2.5; bee.duration = 0.04 + this.random() * 0.04; bee.mid.set(0.3, 0, 0); bee.position.copy(this.entrance);
    }
  }
  /** The hornet is dead: some of the ball fall, the rest go back in. */
  endBall(kill: number): void {
    const members = this.bees.filter(bee => bee.phase === 'ball');
    members.forEach(bee => {
      if (this.random() < kill) { bee.phase = 'fall'; bee.mid.set((this.random() - 0.5) * 0.6, 0, (this.random() - 0.5) * 0.6); bee.t = 0; }
      else { bee.phase = 'inside'; bee.timer = Infinity; }
    });
    this.ball = null;
  }
  /** Workers gather round the dead hornet to drag it out; `null` sends them back to the door. */
  setPorters(target: THREE.Vector3 | null): void {
    this.porterTarget = target;
    if (target) {
      let taken = 0;
      for (const bee of this.bees) { if (taken >= porterCount) break; if (bee.phase === 'guard' || bee.phase === 'fan') { bee.phase = 'porter'; bee.walk = taken; taken++; } }
    } else for (const bee of this.bees) if (bee.phase === 'porter') { bee.phase = 'guard'; bee.pause = 0; bee.ang = Math.PI * (1.2 + this.random() * 0.6); }
  }

  /** Position on the ridge round the opening at angle `a` (radians round the ellipse, 3/2 pi = the bottom), in world space. */
  private rimAt(a: number, into: THREE.Vector3, lift = 0.07): THREE.Vector3 {
    return into.set(this.rim.rx * Math.cos(a), this.rim.ry * Math.sin(a), this.rim.z + lift).applyMatrix4(this.hollow.matrixWorld);
  }
  /** Spot in the plane of the front comb (u across, v up from its middle), in world space. */
  private combAt(u: number, v: number, into: THREE.Vector3): THREE.Vector3 {
    return into.set(u, this.comb.position.y + v, this.comb.position.z + 0.04).applyMatrix4(this.hollow.matrixWorld);
  }
  private spot(text: LabelText, x: number, y: number, z: number, radius: number, moving: boolean, half = 0.12): LabelSpot {
    const spot: LabelSpot = { x, y, z, kind: 'plant', reach: 60, text, bias: 4, parts: [{ y0: -half, y1: half, r: radius }] };
    this.labelSpots.push({ spot, moving });
    return spot;
  }
  private queenSpot?: LabelSpot; private droneSpots: LabelSpot[] = []; private queenIndex = 0;
  private ball: { centre: THREE.Vector3; age: number } | null = null;
  private porterTarget: THREE.Vector3 | null = null;
  /** How hot the ball of bees round an intruding hornet has made it (0-1). */
  get heat(): number { return this.ball ? Math.min(1, this.ball.age / 9) : 0; }
  /** Names for what can be seen in the hollow: the queen, the drones, the brood, the honey, the pollen and the workers at the door. */
  private makeLabels(): void {
    const world = new THREE.Vector3();
    const text = (en: string, ru: string, detailEn: string, detailRu: string): LabelText => ({ en, ru, detailEn, detailRu });
    this.queenSpot = this.spot(text('Queen honey bee (Apis mellifera)', 'Матка медоносной пчелы (Apis mellifera)', 'The only egg-laying female of the colony, longer and slimmer than her workers, with a long abdomen and a ring of attendants who feed and groom her; she lays up to 1,500 eggs a day', 'Единственная откладывающая яйца самка семьи: крупнее и стройнее рабочих, с длинным брюшком; её окружает свита, которая кормит и вылизывает её; за день она откладывает до 1500 яиц'), 0, 0, 0, 0.1, true, 0.1);
    for (let n = 0; n < drones; n++) this.droneSpots.push(this.spot(text('Drone (male honey bee)', 'Трутень (самец медоносной пчелы)', 'Stout, broad-bodied, with huge eyes meeting on top of the head and no sting; he does no work in the hive and only lives to mate with a young queen in flight, then dies', 'Коренастый, широкий, с огромными глазами, сходящимися на макушке, без жала; в улье не работает, живёт ради спаривания с молодой маткой в полёте, после чего погибает'), 0, 0, 0, 0.09, true, 0.1));
    this.hollow.updateMatrixWorld(true);
    this.combAt(0, 0.22, world); this.spot(text('Honey and capped honeycombs', 'Мёд и запечатанные соты', 'Pale wax cappings seal the ripe honey; amber open cells beside them are still being ripened by fanning workers', 'Светлые восковые крышечки запечатывают зрелый мёд; янтарные открытые ячейки рядом ещё дозревают — рабочие обмахивают их крыльями'), world.x, world.y, world.z, 0.13, false, 0.12);
    this.combAt(0, 0.0, world); this.spot(text('Pollen stores (bee bread)', 'Запасы пыльцы (перга)', 'Cells packed with pollen of different flowers, each colour from a different plant, the protein food of the larvae', 'Ячейки, набитые пыльцой разных цветов — каждый оттенок от своего растения; белковая пища личинок'), world.x, world.y, world.z, 0.12, false, 0.05);
    this.combAt(0, -0.1, world); this.spot(text('Brood: eggs, larvae and capped pupae', 'Расплод: яйца, личинки и запечатанные куколки', 'In the middle of the comb: tiny eggs standing in the cells, fat white larvae curled in their food, and brown wax-capped cells where they turn into bees; a worker takes 21 days to emerge', 'В середине сота: крошечные яйца в ячейках, толстые белые личинки, свёрнутые в корме, и коричневые запечатанные ячейки, где они превращаются в пчёл; рабочая пчела выходит на 21-й день'), world.x, world.y, world.z, 0.15, false, 0.14);
    this.rimAt(Math.PI * 1.5, world); this.spot(text('Worker bees at the entrance', 'Рабочие пчёлы у летка', 'Guards inspect every arrival by scent, while fanners beat their wings to push fresh air through the nest and dry the nectar into honey', 'Стражи проверяют каждую входящую пчелу по запаху, а вентилирующие пчёлы машут крыльями, прогоняя воздух через гнездо и выпаривая нектар до мёда'), world.x, world.y, world.z, 0.17, false, 0.14);
  }

  private flower(): THREE.Vector3 {
    const spot = this.field.flower(this.random) ?? { x: this.site.x + 25, z: this.site.z };
    return new THREE.Vector3(spot.x, this.field.ground(spot.x, spot.z) + 0.5 + this.random() * 0.7, spot.z);
  }
  private startOut(bee: Bee): void {
    bee.phase = 'out'; bee.t = 0; bee.pollen = 0; bee.from.copy(this.entrance); bee.to.copy(this.flower());
    bee.mid.copy(bee.from).lerp(bee.to, 0.5); bee.mid.y = Math.max(bee.from.y, bee.to.y) + 2 + this.random() * 3;
    bee.mid.addScaledVector(new THREE.Vector3(-this.out.z, 0, this.out.x), (this.random() - 0.5) * 8);
    bee.duration = Math.max(2.5, bee.from.distanceTo(bee.to) / (4.5 + this.random() * 1.5));
  }
  private startBack(bee: Bee): void {
    bee.phase = 'back'; bee.t = 0; bee.pollen = 1; bee.from.copy(bee.position); bee.to.copy(this.lip).addScaledVector(this.out, 0.14).y += 0.02;
    bee.mid.copy(bee.from).lerp(bee.to, 0.6); bee.mid.y = Math.max(bee.from.y, bee.to.y) + 1 + this.random() * 2.5;
    bee.mid.addScaledVector(new THREE.Vector3(-this.out.z, 0, this.out.x), (this.random() - 0.5) * 6);
    bee.duration = Math.max(2.5, bee.from.distanceTo(bee.to) / (4.2 + this.random() * 1.5));
  }
  private bezier(bee: Bee, t: number, into: THREE.Vector3): void {
    const a = 1 - t; into.set(0, 0, 0).addScaledVector(bee.from, a * a).addScaledVector(bee.mid, 2 * a * t).addScaledVector(bee.to, t * t);
  }

  update(delta: number, viewer: THREE.Vector3): void {
    const range = Math.hypot(viewer.x - this.site.x, viewer.z - this.site.z);
    this.group.visible = range < 180;
    if (range > beeRange) { this.active = false; this.body.count = 0; this.wings.count = 0; return; }
    this.active = true;
    delta = Math.min(delta, 0.05); this.elapsed += delta; this.clock.value = this.elapsed;
    const matrix = new THREE.Matrix4(), quaternion = new THREE.Quaternion(), scale = new THREE.Vector3(), position = new THREE.Vector3(), previous = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0), forward = new THREE.Vector3(), right = new THREE.Vector3(), normal = new THREE.Vector3(), lateral = new THREE.Vector3(), ahead = new THREE.Vector3();
    const size = 0.04;
    let slot = 0;
    const tint = new THREE.Color();
    const emit = (bee: Bee, fast: boolean, scaleFactor = 1, stretch = 1, girth = 1, shade?: THREE.ColorRepresentation) => {
      if (slot >= this.body.instanceMatrix.count) return;
      matrix.compose(bee.position, quaternion, scale.set(size * scaleFactor * girth, size * scaleFactor * girth, size * scaleFactor * stretch));
      this.body.setMatrixAt(slot, matrix); this.wings.setMatrixAt(slot, matrix);
      tint.set(shade ?? '#ffffff'); this.body.setColorAt(slot, tint); this.wings.setColorAt(slot, tint);
      this.beeAttr.setXY(slot, fast ? 1 : 0, bee.pollen);
      this.phaseAttr.setX(slot, (bee.seed * 0.137) % 1);
      slot++;
    };
    const aim = (dx: number, dy: number, dz: number, pitchScale = 1, reference: THREE.Vector3 = up) => {
      forward.set(dx, dy * pitchScale, dz); if (forward.lengthSq() < 1e-8) forward.set(0, 0, 1); forward.normalize();
      right.crossVectors(reference, forward); if (right.lengthSq() < 1e-6) right.set(1, 0, 0); right.normalize(); normal.crossVectors(forward, right);
      quaternion.setFromRotationMatrix(matrix.makeBasis(right, normal, forward));
    };
    const world = this.hollow.matrixWorld;
    if (this.ball) this.ball.age += delta;
    for (let i = 0; i < this.bees.length; i++) {
      const bee = this.bees[i];
      if (bee.phase === 'inside') {
        bee.timer -= delta;
        if (bee.timer <= 0) { this.startOut(bee); this.bees[i].position.copy(this.entrance); }
        else continue;
      }
      if (bee.phase === 'out' || bee.phase === 'back') {
        previous.copy(bee.position);
        bee.t += delta / bee.duration;
        const t = Math.min(bee.t, 1), eased = bee.phase === 'out' ? t * t * (3 - 2 * t) * 0.4 + t * 0.6 : t;
        this.bezier(bee, eased, bee.position);
        bee.position.x += Math.sin(this.elapsed * 7 + bee.seed) * 0.06; bee.position.y += Math.sin(this.elapsed * 9 + bee.seed * 2) * 0.05;
        aim(bee.position.x - previous.x, bee.position.y - previous.y, bee.position.z - previous.z, 0.8);
        emit(bee, true);
        if (bee.t >= 1) {
          if (bee.phase === 'out') { bee.phase = 'forage'; bee.timer = 3 + this.random() * 8; bee.from.copy(bee.position); bee.heading = this.random() * TAU; }
          else { bee.phase = 'enter'; bee.timer = 0.9; bee.from.copy(bee.position); }
        }
      } else if (bee.phase === 'forage') {
        // Works a flower: small circuits, dropping onto it for a moment now and then.
        bee.timer -= delta; bee.heading += delta * (1.5 + (bee.seed % 1));
        const land = Math.sin(this.elapsed * 0.9 + bee.seed) > 0.35;
        position.set(bee.from.x + Math.cos(bee.heading) * 0.35, bee.from.y - (land ? 0.28 : 0) + Math.sin(this.elapsed * 6 + bee.seed) * 0.04, bee.from.z + Math.sin(bee.heading) * 0.35);
        previous.copy(bee.position); bee.position.lerp(position, Math.min(1, delta * 6));
        aim(-Math.sin(bee.heading), -0.1, Math.cos(bee.heading));
        emit(bee, !land);
        if (bee.timer <= 0) this.startBack(bee);
      } else if (bee.phase === 'enter') {
        // Walks over the landing board and into the dark.
        bee.timer -= delta;
        const k = 1 - Math.max(bee.timer, 0) / 0.9;
        position.copy(this.lip).addScaledVector(this.out, 0.14 - k * 0.3); position.y += 0.02 + k * 0.1;
        bee.position.copy(position);
        aim(-this.out.x, 0, -this.out.z);
        emit(bee, false, 1 - Math.max(0, k - 0.7) * 2);
        if (bee.timer <= 0) { bee.phase = 'inside'; bee.pollen = 0; bee.timer = 4 + this.random() * 22; }
      } else if (bee.phase === 'fan' || bee.phase === 'guard' || bee.phase === 'victim') {
        // Standing on the ridge round the opening, not hanging in the air: fanners almost still low down on it with their wings a blur and the abdomen raised,
        // guards walking slowly along it with pauses, turning their heads to look about. A bee marked for a hornet only trembles.
        const fan = bee.phase === 'fan', victim = bee.phase === 'victim';
        if (victim && this.elapsed - bee.timer > 30) { bee.phase = 'guard'; bee.pause = 0; continue; }
        bee.pause -= delta;
        if (bee.pause <= 0 && !victim && !fan && this.random() < 0.4) {
          // Orientation flight: lifts off the rim and loops in front of the opening, then alights again.
          bee.phase = 'loop'; bee.t = 0; bee.duration = 7 + this.random() * 9; bee.heading = this.random() * TAU; bee.side = this.random() < 0.5 ? -1 : 1; bee.pause = 0;
          continue;
        }
        if (bee.pause <= 0 && !victim) {
          const roll = this.random();
          bee.walk = fan ? (roll < 0.2 ? (roll < 0.1 ? -1 : 1) : 0) : (roll < 0.65 ? (roll < 0.33 ? -1 : 1) : 0);
          bee.pause = fan ? 5 + this.random() * 14 : 1.2 + this.random() * 5;
          if (bee.walk) bee.side = bee.walk;
        }
        if (!victim) {
          bee.ang += bee.walk * (fan ? 0.035 : 0.09) * delta;
          if (fan) { if (bee.ang < Math.PI * 1.12 || bee.ang > Math.PI * 1.88) { bee.walk = -bee.walk; bee.side = bee.walk || bee.side; bee.ang = THREE.MathUtils.clamp(bee.ang, Math.PI * 1.12, Math.PI * 1.88); } }
          else bee.ang = (bee.ang + TAU) % TAU;
        }
        this.rimAt(bee.ang, position);
        this.rimAt(bee.ang + 0.03, previous).sub(this.rimAt(bee.ang - 0.03, ahead)).normalize().multiplyScalar(bee.side || 1);
        lateral.crossVectors(this.out, previous).normalize();
        const look = victim ? 0 : Math.sin(this.elapsed * 0.9 + bee.seed) * (bee.walk ? 0.2 : 0.7), cos = Math.cos(look), sin = Math.sin(look);
        forward.copy(previous).multiplyScalar(cos).addScaledVector(lateral, sin);
        if (fan) forward.addScaledVector(this.out, 0.3);
        // Tiny motions: legs stepping, or the whole body shuddering with the wings.
        if (bee.walk) position.addScaledVector(this.out, 0.0012 * Math.sin(this.elapsed * 16 + bee.seed));
        else if (fan) { position.addScaledVector(lateral, 0.0008 * Math.sin(this.elapsed * 55 + bee.seed)); position.addScaledVector(this.out, 0.0006 * Math.sin(this.elapsed * 61 + bee.seed * 2)); }
        else if (victim) position.addScaledVector(lateral, 0.0012 * Math.sin(this.elapsed * 30 + bee.seed));
        bee.position.copy(position);
        aim(forward.x, forward.y, forward.z, 1, this.out);
        emit(bee, fan || (!victim && Math.sin(this.elapsed * 0.35 + bee.seed) > 0.96) || victim);
      } else if (bee.phase === 'loop') {
        // Loops and figure-eights in front of the hollow, rising and dropping, wings blurring; lifts off from and settles back on the rim.
        bee.t += delta;
        const u = bee.t / bee.duration;
        if (u >= 1) { bee.phase = 'guard'; bee.pause = 1 + this.random() * 3; bee.walk = 0; continue; }
        const w = bee.t * (1.5 + (bee.seed % 1) * 0.6) + bee.heading, side = bee.side;
        lateral.set(-this.out.z, 0, this.out.x);
        previous.copy(bee.position);
        position.copy(this.entrance).addScaledVector(this.out, 0.3 + 0.18 * Math.cos(w * 1.3) + 0.08 * Math.sin(w * 3.1));
        position.addScaledVector(lateral, side * (0.55 * Math.sin(w) + 0.12 * Math.sin(w * 2.7 + bee.seed)));
        position.y += 0.1 + 0.4 * Math.sin(w * 2) + 0.15 * Math.sin(w * 0.7 + bee.seed) + 0.04 * Math.sin(this.elapsed * 21 + bee.seed);
        const env = THREE.MathUtils.smoothstep(u, 0, 0.1) * (1 - THREE.MathUtils.smoothstep(u, 0.9, 1));
        this.rimAt(bee.ang, ahead);
        bee.position.copy(ahead).lerp(position, env);
        aim(bee.position.x - previous.x, bee.position.y - previous.y, bee.position.z - previous.z, 0.8);
        emit(bee, true);
      } else if (bee.phase === 'crawl') {
        // Wanders over the face of the front comb.
        bee.dir += (Math.sin(this.elapsed * 0.8 + bee.seed) * 1.4) * delta;
        bee.u += Math.cos(bee.dir) * 0.012 * delta * 4; bee.v += Math.sin(bee.dir) * 0.012 * delta * 4;
        if (Math.abs(bee.u) > 0.2) { bee.u = Math.sign(bee.u) * 0.2; bee.dir = Math.PI - bee.dir; }
        if (bee.v > 0.3 || bee.v < -0.28) { bee.v = Math.max(-0.28, Math.min(0.3, bee.v)); bee.dir = -bee.dir; }
        this.combAt(bee.u, bee.v, position);
        bee.position.copy(position);
        ahead.set(Math.cos(bee.dir), Math.sin(bee.dir), 0).transformDirection(world);
        aim(ahead.x, ahead.y, ahead.z, 1, this.out);
        emit(bee, false, 0.9);
      } else if (bee.phase === 'queen' || bee.phase === 'drone') {
        // The queen paces slowly across the brood, laying; a drone ambles about and rests, bulky and dark with big eyes.
        const queen = bee.phase === 'queen';
        bee.pause -= delta;
        if (bee.pause <= 0) { bee.walk = this.random() < (queen ? 0.55 : 0.4) ? 1 : 0; bee.pause = bee.walk ? 3 + this.random() * 5 : 4 + this.random() * 9; bee.dir += (this.random() - 0.5) * 2.2; }
        const speed = queen ? 0.011 : 0.007;
        if (bee.walk) { bee.u += Math.cos(bee.dir) * speed * delta; bee.v += Math.sin(bee.dir) * speed * delta; }
        const uMax = queen ? 0.15 : 0.2, vMin = queen ? -0.2 : -0.26, vMax = queen ? 0.02 : 0.28;
        if (Math.abs(bee.u) > uMax) { bee.u = Math.sign(bee.u) * uMax; bee.dir = Math.PI - bee.dir; }
        if (bee.v > vMax || bee.v < vMin) { bee.v = THREE.MathUtils.clamp(bee.v, vMin, vMax); bee.dir = -bee.dir; }
        this.combAt(bee.u, bee.v, position); bee.position.copy(position);
        ahead.set(Math.cos(bee.dir), Math.sin(bee.dir), 0).transformDirection(world);
        aim(ahead.x, ahead.y, ahead.z, 1, this.out);
        if (queen) emit(bee, false, 2.3, 1.55, 1.05, '#ffcf6a'); else emit(bee, false, 1.8, 1.1, 1.4, '#5a4636');
        const spot = (queen ? this.queenSpot : this.droneSpots[bee.index - (flyers + fanners + guards + crawlers + queens + courtiers)]);
        if (spot) { spot.x = position.x; spot.y = position.y; spot.z = position.z; }
      } else if (bee.phase === 'court') {
        // The queen's retinue: a ring of workers facing her, antennae to her, shuffling round.
        const queen = this.bees[this.queenIndex], k = bee.index - (flyers + fanners + guards + crawlers + queens);
        const a = k * TAU / courtiers + this.elapsed * 0.04 + Math.sin(this.elapsed * 0.7 + bee.seed) * 0.15, r = 0.052 + Math.sin(this.elapsed * 1.3 + bee.seed) * 0.006;
        this.combAt(queen.u + Math.cos(a) * r, queen.v + Math.sin(a) * r, position); bee.position.copy(position);
        ahead.set(-Math.cos(a), -Math.sin(a), 0).transformDirection(world);
        aim(ahead.x, ahead.y, ahead.z, 1, this.out);
        emit(bee, false, 0.95);
      } else if (bee.phase === 'gone') {
        bee.timer -= delta;
        if (bee.timer <= 0) { bee.phase = 'inside'; bee.timer = Infinity; }
      } else if (bee.phase === 'ball' && this.ball) {
        // Hundreds of wings and flight muscles shivering round the hornet: the ball spins, tightens and vibrates, and its heart climbs past what the hornet can bear.
        const age = this.ball.age, shell = THREE.MathUtils.lerp(bee.mid.x, bee.duration + 0.015, Math.min(1, age / 1.5));
        bee.mid.x = shell;
        bee.from.applyAxisAngle(bee.to, bee.t * delta);
        position.copy(this.ball.centre).addScaledVector(bee.from, shell * (1 + 0.12 * Math.sin(this.elapsed * 40 + bee.seed)));
        position.x += 0.003 * Math.sin(this.elapsed * 90 + bee.seed * 3);
        bee.position.copy(position);
        previous.crossVectors(bee.to, bee.from).normalize();
        aim(previous.x, previous.y, previous.z, 1, bee.from);
        emit(bee, true, 0.95);
      } else if (bee.phase === 'fall') {
        // Dead bees spiral down from the hollow to the ground.
        bee.t += delta;
        bee.position.x += bee.mid.x * delta; bee.position.z += bee.mid.z * delta;
        bee.mid.y = Math.max(bee.mid.y - 4 * delta, -3);
        bee.position.y += bee.mid.y * delta;
        const floor = this.field.ground(bee.position.x, bee.position.z) + 0.02;
        aim(Math.sin(bee.t * 7 + bee.seed), Math.sin(bee.t * 5 + bee.seed) * 1.5, Math.cos(bee.t * 6 + bee.seed));
        if (bee.position.y <= floor) { bee.position.y = floor; bee.phase = 'lie'; bee.timer = 100 + this.random() * 60; }
        emit(bee, false);
      } else if (bee.phase === 'lie') {
        bee.timer -= delta;
        forward.set(Math.cos(bee.seed * 5), 0, Math.sin(bee.seed * 5)); right.crossVectors(up, forward).normalize();
        quaternion.setFromRotationMatrix(matrix.makeBasis(right, normal.copy(up).negate(), forward));   // on its back
        emit(bee, false);
        if (bee.timer <= 0) { bee.phase = 'inside'; bee.timer = Infinity; }
      } else if (bee.phase === 'porter' && this.porterTarget) {
        // Dragging the corpse out: the first five shove from behind and the sides, heads down and legs braced, the rest hold the rim ahead of it, hovering with wings blurring, and haul.
        const k = bee.walk, pushers = k < 5;
        lateral.crossVectors(this.out, up).normalize();
        const spread = pushers ? (k - 2) * 0.034 : (k - 7) * 0.04, along = pushers ? -0.055 - 0.012 * Math.abs(k - 2) : 0.075 + 0.015 * (k % 2);
        position.copy(this.porterTarget).addScaledVector(lateral, spread).addScaledVector(this.out, along);
        position.y += pushers ? 0.012 + 0.004 * Math.sin(this.elapsed * 26 + k) : 0.03 + 0.012 * Math.sin(this.elapsed * 3 + k * 1.7);
        position.addScaledVector(lateral, 0.002 * Math.sin(this.elapsed * 28 + k));
        bee.position.copy(position);
        if (pushers) aim(this.out.x, -0.35, this.out.z, 1, up); else aim(-this.out.x, -0.2, -this.out.z, 1, up);
        emit(bee, !pushers || k % 2 === 0);
      }
    }
    this.body.count = slot; this.wings.count = slot;
    this.body.instanceMatrix.needsUpdate = true; this.wings.instanceMatrix.needsUpdate = true; this.beeAttr.needsUpdate = true; this.phaseAttr.needsUpdate = true;
    for (const mesh of [this.body, this.wings]) if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
}
