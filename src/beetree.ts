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
const reserves = 130, ballSize = 114, porterCount = 15;
const flyers = 72, fanners = 6, guards = 5, crawlers = 440, courtiers = 10, drones = 6, queens = 1;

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

/** Pixels of comb texture per metre of slab, and the circumradius of a worker cell in pixels: cells about 1.8 cm across the flats, a little under half a bee's length, as in life. */
const combPixels = 768, cellRadius = 8;
type CellKind = 'roof' | 'capHoney' | 'openHoney' | 'pollen' | 'capped' | 'larva' | 'egg' | 'emptyBrood' | 'empty';
/**
 * What fills a cell at height `v` (0 under the roof, 1 at the lower edge) and `x` (0 the back of the slab, 1 its front, by the opening), as in a wild nest:
 * an arc of capped and open honey under the roof, a band of bee bread below it, and the brood nest near the entrance: capped pupae in the middle,
 * ringed by larvae, then eggs, then pollen; old empty brood cells at the bottom.
 */
function cellAt(v: number, x: number, noise: number): CellKind {
  if (v < 0.05) return 'roof';
  if (v < 0.33) return noise < 0.64 ? 'capHoney' : 'openHoney';
  if (v < 0.43) return noise < 0.86 ? 'pollen' : 'openHoney';
  if (v < 0.87) {
    const centre = Math.hypot((x - 0.7) / 0.5, (v - 0.65) / 0.23), edge = noise * 0.55 + centre * 0.8;
    return edge < 0.66 ? 'capped' : edge < 0.95 ? 'larva' : edge < 1.1 ? 'egg' : edge < 1.22 ? 'pollen' : 'emptyBrood';
  }
  return 'empty';
}
const pollenColours = ['#e8a020', '#c4651a', '#e6cf48', '#9a7a2a', '#d88a3a', '#b8a838', '#a0522a'];
/** Wall and cell colours of each kind, and the height of what lies in the cell for the bump map (the cell walls stand at 1). */
const cellLook: Record<CellKind, { wall: string; inside: string; height: number }> = {
  roof: { wall: '#f4e9c0', inside: '#e2cf92', height: 0.62 },
  capHoney: { wall: '#e2cf90', inside: '#f2e6b8', height: 0.9 },
  openHoney: { wall: '#f0d688', inside: '#d98a12', height: 0.5 },
  pollen: { wall: '#e6cc84', inside: '#e8a020', height: 0.55 },
  capped: { wall: '#a87a3c', inside: '#c39552', height: 0.86 },
  larva: { wall: '#c8a660', inside: '#4a2e10', height: 0.16 },
  egg: { wall: '#c8a660', inside: '#432a0e', height: 0.1 },
  emptyBrood: { wall: '#a07436', inside: '#4e3214', height: 0.08 },
  empty: { wall: '#bc9250', inside: '#5e4018', height: 0.1 },
};
const hexPath = (c: CanvasRenderingContext2D, x: number, y: number, r: number) => {
  c.beginPath();
  for (let k = 0; k < 6; k++) { const a = k * TAU / 6 + TAU / 12, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; if (k) c.lineTo(px, py); else c.moveTo(px, py); }
  c.closePath();
};
const grey = (h: number) => { const g = Math.round(THREE.MathUtils.clamp(h, 0, 1) * 255); return `rgb(${g},${g},${g})`; };

/**
 * The textures of one comb slab `width` x `height` metres: the face (a true hexagonal grid of cells, pointy-topped as bees build them, each with
 * its pale wax wall and its contents) with a bump map that sinks the open cells and domes the cappings; and the edge, where the comb is seen
 * end-on: the midrib down the middle and the cells as short tubes running out from it to both faces, filled or capped like the face beside them.
 */
function combTextures(seed: number, width: number, height: number): { face: THREE.CanvasTexture; faceBump: THREE.CanvasTexture; edge: THREE.CanvasTexture; edgeBump: THREE.CanvasTexture } | null {
  const w = Math.round(width * combPixels), h = Math.round(height * combPixels);
  const made = canvasOf(w, h), bumped = canvasOf(w, h), edged = canvasOf(64, h), edgeBumped = canvasOf(64, h);
  if (!made || !bumped || !edged || !edgeBumped) return null;
  const { c } = made, b = bumped.c, random = rng(seed), r = cellRadius, across = Math.sqrt(3) * r, rowStep = 1.5 * r;
  const age = 0.12 + random() * 0.22;   // older combs are darker: brood leaves cocoons in the cells
  c.fillStyle = '#c9a65a'; c.fillRect(0, 0, w, h); b.fillStyle = grey(1); b.fillRect(0, 0, w, h);
  for (let row = -1; row * rowStep < h + r; row++) {
    for (let col = -1; col * across < w + across; col++) {
      const x = col * across + (row & 1 ? across / 2 : 0) + (random() - 0.5) * 0.7, y = row * rowStep + (random() - 0.5) * 0.7;
      const kind = cellAt(y / h, x / w, random()), look = cellLook[kind], inner = r * 0.8;
      hexPath(c, x, y, r + 0.3); c.fillStyle = look.wall; c.fill();
      hexPath(b, x, y, r + 0.3); b.fillStyle = grey(1); b.fill();
      hexPath(c, x, y, inner);
      if (kind === 'capHoney' || kind === 'capped') {
        // A wax capping: flat and pale over honey; domed, porous and tan over a pupa.
        const dome = c.createRadialGradient(x - 1.5, y - 1.5, 0.5, x, y, inner);
        if (kind === 'capHoney') { dome.addColorStop(0, '#f8eecb'); dome.addColorStop(1, '#e4d29a'); }
        else { dome.addColorStop(0, '#d2a462'); dome.addColorStop(0.7, '#b8884a'); dome.addColorStop(1, '#8e6430'); }
        c.fillStyle = dome; c.fill();
        if (kind === 'capped') { c.fillStyle = 'rgba(70,44,16,0.7)'; c.beginPath(); c.arc(x + (random() - 0.5) * 1.5, y + (random() - 0.5) * 1.5, 0.9, 0, TAU); c.fill(); }
        const bump = b.createRadialGradient(x, y, 0, x, y, inner); bump.addColorStop(0, grey(look.height + 0.08)); bump.addColorStop(1, grey(look.height - 0.08));
        hexPath(b, x, y, inner); b.fillStyle = bump; b.fill();
        continue;
      }
      // An open cell: a tube going down into the comb, darker towards its upper wall (the cells tilt upwards a little and the light comes from the opening).
      const fill = kind === 'pollen' ? pollenColours[Math.floor(random() * pollenColours.length)] : look.inside;
      const deep = c.createLinearGradient(x, y - inner, x, y + inner);
      deep.addColorStop(0, `rgba(30,18,6,0.55)`); deep.addColorStop(0.45, fill); deep.addColorStop(1, fill);
      c.fillStyle = fill; c.fill(); c.fillStyle = deep; c.fill();
      hexPath(b, x, y, inner); b.fillStyle = grey(look.height); b.fill();
      if (kind === 'openHoney') {
        // Nectar ripening into honey: a glossy meniscus with a bright glint.
        c.fillStyle = 'rgba(255,214,110,0.55)'; c.beginPath(); c.ellipse(x, y + 1, inner * 0.7, inner * 0.55, 0, 0, TAU); c.fill();
        c.fillStyle = 'rgba(255,250,220,0.85)'; c.beginPath(); c.arc(x - 1.6, y - 1.2, 1.3, 0, TAU); c.fill();
      } else if (kind === 'pollen') {
        for (let k = 0; k < 3; k++) { c.fillStyle = `rgba(${random() < 0.5 ? '255,230,150' : '90,50,10'},0.35)`; c.fillRect(x + (random() - 0.5) * inner, y + (random() - 0.5) * inner, 1.2, 1.2); }
      } else if (kind === 'larva') {
        // A fat, pearly larva curled into a C in a little milky food.
        const start = random() * TAU, curl = 0.35 + random() * 0.5;
        c.fillStyle = 'rgba(230,222,190,0.5)'; c.beginPath(); c.arc(x, y, inner * 0.62, 0, TAU); c.fill();
        c.strokeStyle = '#f8f4e6'; c.lineWidth = inner * 0.42 * curl + 1.2; c.lineCap = 'round'; c.beginPath(); c.arc(x, y, inner * 0.36, start, start + 3.6 + curl * 1.4); c.stroke();
        b.strokeStyle = grey(0.42); b.lineWidth = c.lineWidth; b.lineCap = 'round'; b.beginPath(); b.arc(x, y, inner * 0.36, start, start + 3.6 + curl * 1.4); b.stroke();
      } else if (kind === 'egg') {
        // A tiny white egg standing on the bottom of the cell, seen almost end-on.
        c.fillStyle = '#fbf8ee'; c.beginPath(); c.ellipse(x, y, 0.9, 2, random() * TAU, 0, TAU); c.fill();
      }
    }
  }
  // The age of the wax over everything, darker in the brood nest (cocoons), lightest in the new honey arc.
  c.globalCompositeOperation = 'multiply';
  const tan = (ctx: CanvasRenderingContext2D) => { const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#ffffff'); g.addColorStop(0.4, `rgb(255,${Math.round(250 - age * 60)},${Math.round(240 - age * 120)})`); g.addColorStop(1, `rgb(${Math.round(255 - age * 140)},${Math.round(235 - age * 170)},${Math.round(210 - age * 190)})`); return g; };
  c.fillStyle = tan(c); c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'source-over';

  // The edge: x across the slab's thickness (0 and 64 are the two faces, 32 the midrib), y as on the face.
  const e = edged.c, eb = edgeBumped.c;
  e.fillStyle = '#ead89c'; e.fillRect(0, 0, 64, h); eb.fillStyle = grey(0.95); eb.fillRect(0, 0, 64, h);
  for (const side of [-1, 1]) {
    for (let row = side > 0 ? 0.5 : 0; row * rowStep < h + rowStep; row++) {
      const y = row * rowStep, kind = cellAt(y / h, 0.97, random()), look = cellLook[kind], tilt = 2.2;
      // One cell seen from the side: a tube from the midrib out to the face, tilted a little upwards, walls of wax above and below.
      const x0 = 32 + side * 1.5, x1 = 32 + side * 31;
      const poly = (ctx: CanvasRenderingContext2D, inset: number) => { ctx.beginPath(); ctx.moveTo(x0, y + inset); ctx.lineTo(x1, y + inset - tilt); ctx.lineTo(x1, y + rowStep - inset - tilt); ctx.lineTo(x0, y + rowStep - inset); ctx.closePath(); };
      poly(e, 1.4);
      const deep = e.createLinearGradient(x0, 0, x1, 0);
      const fill = kind === 'pollen' ? pollenColours[Math.floor(random() * pollenColours.length)] : kind === 'capHoney' || kind === 'openHoney' ? '#d9921e' : kind === 'roof' ? '#e0c27a' : '#8a6230';
      deep.addColorStop(0, '#7a5426'); deep.addColorStop(0.5, fill); deep.addColorStop(1, fill);
      e.fillStyle = deep; e.fill();
      poly(eb, 0.9); eb.fillStyle = grey(0.3); eb.fill();
      const mid = y + rowStep / 2 - tilt / 2;
      if (kind === 'openHoney' || kind === 'capHoney') { e.fillStyle = 'rgba(255,220,120,0.5)'; e.fillRect(Math.min(x0, x1) + 4, mid - 1.5, 22, 1.2); }
      if (kind === 'larva') { e.fillStyle = 'rgba(244,238,220,0.75)'; e.beginPath(); e.ellipse(x0 + side * 5, mid, 3, rowStep * 0.25, 0, 0, TAU); e.fill(); }
      if (kind === 'capped') { e.fillStyle = 'rgba(214,196,160,0.45)'; e.beginPath(); e.ellipse(32 + side * 16, mid, 9, rowStep * 0.2, 0, 0, TAU); e.fill(); }
      if (kind === 'capHoney' || kind === 'capped') { e.fillStyle = kind === 'capped' ? '#b08048' : '#f2e6b8'; e.fillRect(side > 0 ? 60 : 0, y + 0.9 - tilt, 4, rowStep - 1.8); eb.fillStyle = grey(0.9); eb.fillRect(side > 0 ? 60 : 0, y + 0.9 - tilt, 4, rowStep - 1.8); }
    }
  }
  e.fillStyle = '#d8bc78'; e.fillRect(31, 0, 2, h); eb.fillStyle = grey(1); eb.fillRect(31, 0, 2, h);   // the midrib
  e.globalCompositeOperation = 'multiply'; e.fillStyle = tan(e); e.fillRect(0, 0, 64, h); e.globalCompositeOperation = 'source-over';

  const texture = (canvas: HTMLCanvasElement, colour: boolean) => { const t = new THREE.CanvasTexture(canvas); if (colour) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  return { face: texture(made.canvas, true), faceBump: texture(bumped.canvas, false), edge: texture(edged.canvas, true), edgeBump: texture(edgeBumped.canvas, false) };
}

// --- The combs: thick wax slabs hanging side by side from the roof of the cavity, bees walking on both faces and round the lower edges ---

/** One slab, in hollow-local space: it stands `o` away from the middle along its normal; `s` runs along its width (towards +s = towards the opening), `y` is height. */
export interface Slab { o: number; sMin: number; sMax: number; top: (s: number) => number; bottom: (s: number) => number; seed: number }
const slabAngle = 0.55, slabThickness = 0.07, slabPitch = 0.18, slabCount = 6;
/** The ellipsoid the combs must stay within (a little smaller than the eaten-out cavity) and how far forward they may reach. */
const cavity = { z: -0.2, a: 0.54, b: 0.68, c: 0.58, front: 0.12 };
const slabDir = new THREE.Vector3(Math.sin(slabAngle), 0, Math.cos(slabAngle)), slabNormal = new THREE.Vector3(-Math.cos(slabAngle), 0, Math.sin(slabAngle));

export function combLayout(): Slab[] {
  const slabs: Slab[] = [];
  for (let i = 0; i < slabCount; i++) {
    const o = (i - (slabCount - 1) / 2) * slabPitch;
    const roof = (s: number) => { const x = o * slabNormal.x + s * slabDir.x, z = o * slabNormal.z + s * slabDir.z, w = 1 - (x / cavity.a) ** 2 - ((z - cavity.z) / cavity.c) ** 2; return w > 0 ? cavity.b * Math.sqrt(w) : -1; };
    const low = -0.4 + 0.12 * Math.abs(i - (slabCount - 1) / 2) / 2.5 + 0.04 * (i % 2);
    const top = (s: number) => roof(s) - 0.02;
    const bottom = (s: number) => Math.max(-roof(s) + 0.03, low + 0.05 * Math.sin(s * 8 + i * 1.7));
    let sMin = Infinity, sMax = -Infinity;
    for (let s = -1.4; s <= 1.4; s += 0.02) {
      const z = o * slabNormal.z + s * slabDir.z;
      if (z <= cavity.front && top(s) - bottom(s) > 0.25) { sMin = Math.min(sMin, s); sMax = Math.max(sMax, s); }
    }
    if (sMax <= sMin + 0.3) continue;
    // Bees build a comb's free edge as a rounded tongue, not a square corner: the lower front corner curves up into the front edge.
    const reach = Math.min(0.26, 0.32 * (sMax - sMin)), front = sMax, rise = 0.38 * (top(front) - bottom(front));
    const rounded = (s: number) => { const f = (s - (front - reach)) / reach; return f <= 0 ? bottom(s) : bottom(s) + rise * (1 - Math.sqrt(Math.max(0, 1 - Math.min(1, f) ** 2))); };
    slabs.push({ o, sMin, sMax, top, bottom: rounded, seed: 5 + i * 4 });
  }
  return slabs;
}
/** The lowest and highest points of a slab. */
export function slabHeights(slab: Slab): { minY: number; maxY: number } {
  let minY = Infinity, maxY = -Infinity;
  for (let k = 0; k <= 60; k++) { const s = slab.sMin + (slab.sMax - slab.sMin) * k / 60; minY = Math.min(minY, slab.bottom(s)); maxY = Math.max(maxY, slab.top(s)); }
  return { minY, maxY };
}
/** A slab of wax with softly rounded edges; the faces are mapped onto the comb texture, the rim round them onto the end-on view of the cells. */
function slabGeometry(slab: Slab): THREE.BufferGeometry {
  const steps = 48, shape = new THREE.Shape(), upper: [number, number][] = [], lower: [number, number][] = [];
  for (let k = 0; k <= steps; k++) { const s = slab.sMin + (slab.sMax - slab.sMin) * k / steps; upper.push([s, slab.top(s)]); lower.push([s, slab.bottom(s)]); }
  shape.moveTo(upper[0][0], upper[0][1]); for (const [x, y] of upper) shape.lineTo(x, y); for (const [x, y] of lower.reverse()) shape.lineTo(x, y); shape.closePath();
  const round = 0.014, core = slabThickness - 2 * round;
  const g = new THREE.ExtrudeGeometry(shape, { depth: core, bevelEnabled: true, bevelThickness: round, bevelSize: round, bevelOffset: -round, bevelSegments: 2, steps: 1, curveSegments: 4 });
  g.translate(0, 0, -core / 2);
  const position = g.getAttribute('position'), uv = g.getAttribute('uv'), { minY, maxY } = slabHeights(slab);
  const faces = g.groups.find(group => group.materialIndex === 0);
  for (let k = 0; k < position.count; k++) {
    const v = (position.getY(k) - minY) / (maxY - minY), onFace = !!faces && k >= faces.start && k < faces.start + faces.count;
    uv.setXY(k, onFace ? (position.getX(k) - slab.sMin) / (slab.sMax - slab.sMin) : (position.getZ(k) + slabThickness / 2) / slabThickness, v);
  }
  g.applyMatrix4(new THREE.Matrix4().makeBasis(slabDir, new THREE.Vector3(0, 1, 0), slabNormal).setPosition(slabNormal.x * slab.o, 0, slabNormal.z * slab.o));
  return g;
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
/** The queen at worker scale, head toward +z: a long, tapering abdomen that reaches well past her folded wings, glossy orange-brown and only faintly banded, a broader, balder thorax, longer legs, no pollen baskets. */
export function buildQueenBody(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(blob(0, 0.2, 0.44, 0.17, 0.16, 0.14, '#2a1c12'));
  parts.push(blob(-0.1, 0.22, 0.51, 0.065, 0.085, 0.075, '#3a2618'), blob(0.1, 0.22, 0.51, 0.065, 0.085, 0.075, '#3a2618'));
  parts.push(blob(0, 0.22, 0.15, 0.24, 0.22, 0.26, '#8a5826'));
  parts.push(blob(0, 0.24, 0.17, 0.2, 0.16, 0.2, '#a06a30'));
  const bands = ['#c0722a', '#5a3216', '#c0722a', '#56301a', '#b0682a', '#4e2c14', '#a05c22', '#3a2210'];
  bands.forEach((color, i) => { const taper = 1 - 0.62 * Math.pow(i / (bands.length - 1), 1.5); parts.push(blob(0, 0.2 - i * 0.014, -0.15 - i * 0.098, 0.2 * taper, 0.18 * taper, 0.082, color)); });
  for (const side of [-1, 1]) {
    for (const [z, reach] of [[0.24, 0.2], [0.12, 0.28], [0.0, 0.36]] as const) {
      const leg = new THREE.CylinderGeometry(0.015, 0.01, 0.38, 4); leg.rotateZ(side * 0.95); leg.translate(side * 0.22, 0.04, z - reach * 0.12);
      parts.push(tag(leg, '#3a2414'));
    }
    const antenna = new THREE.CylinderGeometry(0.008, 0.008, 0.3, 4); antenna.rotateX(1.2); antenna.rotateZ(side * 0.3); antenna.translate(side * 0.06, 0.32, 0.66);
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
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: wings ? 0.2 : 0.85, side: wings ? THREE.DoubleSide : THREE.FrontSide, transparent: wings, opacity: wings ? 0.72 : 1, depthWrite: !wings });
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
            float a = sin(uTime * 62.0 + aPhase * 6.2831) * 1.0 * side;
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

function buildTree(site: BeeSite, ground: (x: number, z: number) => number, random: () => number, crownParts?: TreePart[]): { group: THREE.Group; hollow: THREE.Group; entrance: THREE.Vector3; out: THREE.Vector3; slabs: Slab[]; lip: THREE.Vector3; rim: { rx: number; ry: number; z: number } } {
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
    // A cavity eaten into the trunk: a deep half-egg behind the opening, its front ring just inside the hole.
    const g = new THREE.SphereGeometry(1, 28, 20, 0, TAU, open, Math.PI - open); g.rotateX(Math.PI / 2); g.scale(0.6, 0.74, 0.65); g.translate(0, 0, cavity.z);
    innerMaterial.side = THREE.BackSide; return new THREE.Mesh(g, innerMaterial);
  })() : shell(0.88, THREE.BackSide, innerMaterial);
  hollow.add(outer, inner);
  // A warm glow inside so the combs, queen, drones and brood can be seen through the opening even in shade.
  const glow = new THREE.PointLight('#ffb862', 1.6, 3.2, 1.6); glow.position.set(0, 0.05, 0.3); hollow.add(glow);
  const deepGlow = new THREE.PointLight('#ff9d44', 1.1, 2.2, 1.6); deepGlow.position.set(0, 0.25, -0.35); hollow.add(deepGlow);
  const rimRadiusX = sx * Math.sin(open), rimRadiusY = sy * Math.sin(open), rimZ = sz * Math.cos(open) - sink;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.07, 8, 36), barkMaterial.clone()); rim.scale.set(rimRadiusX * 0.97, rimRadiusY * 0.97, 1.4); rim.position.z = rimZ; hollow.add(rim);
  // The back wall of the cavity, just in front of the trunk's surface so that no bark shows through.
  const back = new THREE.Mesh(new THREE.CircleGeometry(1, 24), innerMaterial.clone()); (back.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide; back.scale.set(sx * 0.88 * 0.97, sy * 0.88 * 0.97, 1); back.position.z = -0.02; if (!crownParts) hollow.add(back);
  // Combs: thick slabs of wax hanging side by side from the roof, with gaps between them for the bees to walk in.
  const slabs = combLayout();
  for (const slab of slabs) {
    const { minY, maxY } = slabHeights(slab), textures = combTextures(slab.seed, slab.sMax - slab.sMin, maxY - minY);
    // The glow lights the wax from within a little (emissive from the colour map itself), so the cells read even in the shade of the hollow.
    const face = new THREE.MeshStandardMaterial({ map: textures?.face, bumpMap: textures?.faceBump, bumpScale: 1.4, color: textures ? '#ffffff' : '#c9a24a', roughness: 0.5, emissive: '#ffffff', emissiveMap: textures?.face, emissiveIntensity: textures ? 0.16 : 0 });
    const edge = new THREE.MeshStandardMaterial({ map: textures?.edge, bumpMap: textures?.edgeBump, bumpScale: 1.4, color: textures ? '#ffffff' : '#c9a24a', roughness: 0.55, emissive: '#ffffff', emissiveMap: textures?.edge, emissiveIntensity: textures ? 0.14 : 0 });
    hollow.add(new THREE.Mesh(slabGeometry(slab), [face, edge]));
  }
  // No landing board: bees land on the bare, propolis-stained bark of the rim.
  group.add(hollow);

  group.updateMatrixWorld(true);
  const entrance = new THREE.Vector3(0, 0, rimZ + 0.1).applyMatrix4(hollow.matrixWorld);
  const out = new THREE.Vector3(dx, 0, dz);
  const lip = new THREE.Vector3(0, -rimRadiusY * 0.97 + 0.03, rimZ + 0.1).applyMatrix4(hollow.matrixWorld);
  void ground;
  return { group, hollow, entrance, out, slabs, lip, rim: { rx: rimRadiusX * 0.97, ry: rimRadiusY * 0.97, z: rimZ } };
}

// --- The bees ---------------------------------------------------------------------------------------------------

type Phase = 'inside' | 'out' | 'forage' | 'back' | 'enter' | 'fan' | 'guard' | 'loop' | 'crawl' | 'queen' | 'court' | 'drone' | 'victim' | 'gone' | 'ball' | 'fall' | 'lie' | 'porter';
interface Bee {
  phase: Phase; timer: number; from: THREE.Vector3; to: THREE.Vector3; mid: THREE.Vector3; t: number; duration: number;
  position: THREE.Vector3; heading: number; seed: number; pollen: number; side: number; u: number; v: number; dir: number;
  /** Place on the rim of the opening (radians round the ellipse), the way it is walking (-1, 0, 1) and the seconds left of the current spell. */
  ang: number; walk: number; pause: number; index: number;
  /** Which slab the bee walks on (`side` is its face, +1 or -1, or 0 on its front edge, where `u` runs across the thickness; else `u` along the slab, `v` its height). */
  comb: number;
  /** The patch of comb the bee keeps to, if any (slab coordinates). */
  box?: CombBox;
}
interface CombBox { u0: number; u1: number; v0: number; v1: number }
/** A spot on a comb face that the watcher on the lookout can see through the opening; `x`, `y` are its place in the hollow (the opening's middle is 0, 0). */
interface CombSpot { comb: number; side: number; u: number; v: number; x: number; y: number }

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
  private readonly slabs: Slab[];
  private hero = 0;
  /** The comb in view from the lookout, and where on it the queen keeps. */
  private readonly inView: CombSpot[];
  private readonly queenHome: CombSpot | null;
  private readonly queenBody: THREE.InstancedMesh;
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
    this.group.add(built.group); this.hollow = built.hollow; this.entrance = built.entrance; this.out = built.out; this.slabs = built.slabs; this.hero = Math.floor(this.slabs.length / 2); this.lip = built.lip; this.rim = built.rim;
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
    // The queen has a body of her own (long abdomen); she shares the workers' material and wings.
    const queenGeometry = buildQueenBody();
    queenGeometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(new Float32Array(1), 1)); queenGeometry.setAttribute('aBee', new THREE.InstancedBufferAttribute(new Float32Array(2), 2));
    this.queenBody = new THREE.InstancedMesh(queenGeometry, this.body.material, 1); this.queenBody.frustumCulled = false; this.queenBody.count = 0; this.group.add(this.queenBody);
    this.hollow.updateMatrixWorld(true);
    this.inView = this.visibleSpots(site.view);
    this.queenHome = this.pickQueenHome();
    if (this.queenHome) this.hero = this.queenHome.comb;
    scene.add(this.group);
    const origin = this.entrance;
    for (let i = 0; i < total; i++) {
      const crawlEnd = flyers + fanners + guards + crawlers;
      const kind: Phase = i < flyers ? 'inside' : i < flyers + fanners ? 'fan' : i < flyers + fanners + guards ? 'guard' : i < crawlEnd ? 'crawl' : i < crawlEnd + queens ? 'queen' : i < crawlEnd + queens + courtiers ? 'court' : i < crawlEnd + queens + courtiers + drones ? 'drone' : 'inside';
      const bee: Bee = { phase: kind, timer: random() * 16, from: new THREE.Vector3(), to: new THREE.Vector3(), mid: new THREE.Vector3(), t: 0, duration: 1, position: origin.clone(), heading: random() * TAU, seed: random() * 100, pollen: 0, side: random() < 0.5 ? -1 : 1, u: (random() - 0.5) * 0.4, v: (random() - 0.5) * 0.5, dir: random() * TAU, ang: 0, walk: 0, pause: random() * 4, index: i, comb: 0 };
      // Rim bees start somewhere on the ridge round the opening: fanners low down on it, guards anywhere.
      if (kind === 'fan') bee.ang = Math.PI * (1.18 + random() * 0.64); else if (kind === 'guard') bee.ang = random() * TAU;
      if (kind === 'crawl' || kind === 'queen' || kind === 'drone') this.place(bee, kind);
      if (i >= crawlEnd + queens + courtiers + drones) bee.timer = Infinity;   // a reserve: waits inside the dark until the nest needs her
      this.bees.push(bee);
      this.phaseAttr.setX(i, random());
      // Flyers start spread through their cycle, some already out in the meadow.
      if (kind === 'inside' && random() < 0.55) { this.startOut(bee); bee.t = random(); }
    }
    this.makeLabels();
  }
  /**
   * Spots on the comb faces that can be seen from `eye` (world space; straight out of the opening if not given): in front of the face, through the
   * opening, and not behind another slab. The workers crowd mostly onto these, and the queen keeps to the clearest patch of brood among them.
   */
  private visibleSpots(eye?: THREE.Vector3): CombSpot[] {
    const local = eye ? this.hollow.worldToLocal(eye.clone()) : new THREE.Vector3(0, 0, 12), spots: CombSpot[] = [], step = 0.025, lift = slabThickness / 2 + 0.004;
    const point = new THREE.Vector3(), ray = new THREE.Vector3(), at = new THREE.Vector3();
    this.slabs.forEach((slab, comb) => {
      for (const side of [-1, 1]) {
        for (let u = slab.sMin + 0.03; u <= slab.sMax - 0.03; u += step) {
          for (let v = slab.bottom(u) + 0.03; v <= slab.top(u) - 0.03; v += step) {
            point.set(slabNormal.x * (slab.o + side * lift) + slabDir.x * u, v, slabNormal.z * (slab.o + side * lift) + slabDir.z * u);
            ray.subVectors(local, point);
            if (ray.dot(slabNormal) * side <= 0 || ray.z <= 0) continue;
            const t = (this.rim.z - point.z) / ray.z;
            if (t < 0 || t > 1) continue;
            at.copy(point).addScaledVector(ray, t);
            if ((at.x / (this.rim.rx * 0.9)) ** 2 + (at.y / (this.rim.ry * 0.9)) ** 2 > 1) continue;
            const hidden = this.slabs.some((other, k) => k !== comb && [-1, 1].some(face => {
              const denominator = ray.dot(slabNormal); if (Math.abs(denominator) < 1e-6) return false;
              const tt = (other.o + face * slabThickness / 2 - point.dot(slabNormal)) / denominator; if (tt <= 0.001 || tt >= 1) return false;
              at.copy(point).addScaledVector(ray, tt); const s = at.dot(slabDir);
              return s >= other.sMin && s <= other.sMax && at.y >= other.bottom(s) && at.y <= other.top(s);
            }));
            if (!hidden) spots.push({ comb, side, u, v, x: point.x, y: point.y });
          }
        }
      }
    });
    return spots;
  }
  /** The middle of the brood nest in plain view: brood height, a whole clear patch round it, as near the middle of the opening as can be. */
  private pickQueenHome(): CombSpot | null {
    let best: CombSpot | null = null, bestScore = -Infinity;
    for (const p of this.inView) {
      const slab = this.slabs[p.comb], depth = (slab.top(p.u) - p.v) / (slab.top(p.u) - slab.bottom(p.u));
      if (depth < 0.38 || depth > 0.8) continue;
      let around = 0;
      for (const q of this.inView) if (q.comb === p.comb && q.side === p.side && (q.u - p.u) ** 2 + (q.v - p.v) ** 2 < 0.08 ** 2) around++;
      const score = around - 30 * Math.hypot(p.x, p.y + 0.05);
      if (score > bestScore) { bestScore = score; best = p; }
    }
    return best;
  }
  /** Sets a comb bee down: the queen on her patch, drones about the brood, workers mostly over the comb in view, some on the front edges, a few out of sight. */
  private place(bee: Bee, kind: 'crawl' | 'queen' | 'drone'): void {
    const random = this.random, spots = this.inView, box = (p: { u: number; v: number }, half: number): CombBox => ({ u0: p.u - half, u1: p.u + half, v0: p.v - half, v1: p.v + half });
    const anywhere = () => { bee.comb = Math.floor(random() * this.slabs.length); bee.side = random() < 0.6 ? 1 : -1; const sl = this.slabs[bee.comb]; bee.u = sl.sMin + random() * (sl.sMax - sl.sMin); bee.v = sl.bottom(bee.u) + random() * Math.max(0.05, sl.top(bee.u) - sl.bottom(bee.u)); };
    const take = (p: CombSpot) => { bee.comb = p.comb; bee.side = p.side; bee.u = p.u; bee.v = p.v; };
    if (kind === 'queen') {
      this.queenIndex = bee.index;
      if (this.queenHome) { take(this.queenHome); bee.box = { u0: bee.u - 0.05, u1: bee.u + 0.05, v0: bee.v - 0.035, v1: bee.v + 0.035 }; return; }
      const sl = this.slabs[this.hero]; bee.comb = this.hero; bee.side = 1; bee.u = sl.sMax - 0.3; bee.v = sl.bottom(bee.u) + 0.15;
      bee.box = { u0: bee.u - 0.2, u1: bee.u + 0.2, v0: -Infinity, v1: sl.bottom(bee.u) + 0.35 }; return;
    }
    const home = this.queenHome, crowding = (p: CombSpot, reach: number) => !!home && p.comb === home.comb && p.side === home.side && (p.u - home.u) ** 2 + (p.v - home.v) ** 2 < reach ** 2;
    if (kind === 'drone') {
      const brood = spots.filter(p => { const sl = this.slabs[p.comb], depth = (sl.top(p.u) - p.v) / (sl.top(p.u) - sl.bottom(p.u)); return depth > 0.3 && depth < 0.92 && !crowding(p, 0.3); });
      if (brood.length) { take(brood[Math.floor(random() * brood.length)]); bee.box = box(bee, 0.1); } else anywhere();
      return;
    }
    const roll = random();
    if (roll < 0.13) {
      // On the comb's front edge, over the ends of the cells.
      bee.comb = Math.floor(random() * this.slabs.length); bee.side = 0;
      const sl = this.slabs[bee.comb], low = sl.bottom(sl.sMax) + 0.02, high = sl.top(sl.sMax) - 0.03;
      bee.v = low + random() * Math.max(0, high - low); bee.u = (random() - 0.5) * (slabThickness - 0.024);
    } else if (roll < 0.9 && spots.length) {
      // Not on the queen's own patch: her retinue keeps a clear ring round her.
      let pick = spots[Math.floor(random() * spots.length)];
      for (let tries = 0; tries < 12 && crowding(pick, 0.17); tries++) pick = spots[Math.floor(random() * spots.length)];
      take(pick); bee.box = box(bee, 0.09);
    }
    else anywhere();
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
      bee.t = 2 + this.random() * 2.5; bee.duration = 0.11 + this.random() * 0.07; bee.mid.set(0.5, 0, 0); bee.position.copy(this.entrance);
    }
  }
  /** The ball follows the thrashing hornet. */
  moveBall(centre: THREE.Vector3): void { this.ball?.centre.copy(centre); }
  /** A bee of the ball is stung or crushed and drops. */
  shedDead(): void {
    const members = this.bees.filter(bee => bee.phase === 'ball'); if (members.length < 12) return;
    const bee = members[Math.floor(this.random() * members.length)];
    bee.phase = 'fall'; bee.mid.set((this.random() - 0.5) * 0.8, 0.4, (this.random() - 0.5) * 0.8); bee.t = 0;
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
  setPorters(target: THREE.Vector3 | null, frame?: THREE.Object3D): void {
    this.porterTarget = target; this.porterFrame = frame ?? null;
    if (target) {
      if (this.bees.some(bee => bee.phase === 'porter')) return;
      let taken = 0;
      // Door bees first, then the reserves come out of the dark.
      for (const bee of this.bees) { if (taken >= 6) break; if (bee.phase === 'guard' || bee.phase === 'fan') { bee.phase = 'porter'; bee.walk = taken; taken++; } }
      const reserveFrom = flyers + fanners + guards + crawlers + queens + courtiers + drones;
      for (const bee of this.bees) { if (taken >= porterCount) break; if (bee.index >= reserveFrom && bee.phase === 'inside' && bee.timer === Infinity) { bee.phase = 'porter'; bee.walk = taken; bee.position.copy(this.entrance); taken++; } }
    } else {
      const reserveFrom = flyers + fanners + guards + crawlers + queens + courtiers + drones;
      for (const bee of this.bees) if (bee.phase === 'porter') {
        if (bee.index >= reserveFrom) { bee.phase = 'inside'; bee.timer = Infinity; }
        else { bee.phase = 'guard'; bee.pause = 0; bee.ang = Math.PI * (1.2 + this.random() * 0.6); }
      }
    }
  }
  private porterFrame: THREE.Object3D | null = null;
  /** Hornet-local grip points (in hornet units, about 1 cm) for fifteen porters: along both flanks of the abdomen and thorax, at the tail, and at the head. */
  private static readonly grips: [number, number, number][] = [
    [1.0, 0.9, -3.0], [-1.0, 0.9, -3.0], [1.05, 0.9, -2.2], [-1.05, 0.9, -2.2], [1.05, 0.9, -1.3], [-1.05, 0.9, -1.3], [1.15, 1.0, -0.3], [-1.15, 1.0, -0.3], [1.15, 1.0, 0.7], [-1.15, 1.0, 0.7],
    [0.0, 0.8, -4.1], [0.45, 0.8, -3.9], [-0.45, 0.8, -3.9], [0.4, 0.9, 2.6], [-0.4, 0.9, 2.6],
  ];

  /** Position on the ridge round the opening at angle `a` (radians round the ellipse, 3/2 pi = the bottom), in world space. `lift` clears the rim torus (tube radius 0.07 x 1.4 deep), else the body sinks into the bark and only the wings show. */
  private rimAt(a: number, into: THREE.Vector3, lift = 0.108): THREE.Vector3 {
    return into.set(this.rim.rx * Math.cos(a), this.rim.ry * Math.sin(a), this.rim.z + lift).applyMatrix4(this.hollow.matrixWorld);
  }
  /** Spot on a face of a slab (`s` along it, `y` up), in world space. */
  private onComb(slab: Slab, side: number, s: number, y: number, into: THREE.Vector3): THREE.Vector3 {
    const lift = slabThickness / 2 + 0.004;
    return into.set(slabNormal.x * (slab.o + side * lift) + slabDir.x * s, y, slabNormal.z * (slab.o + side * lift) + slabDir.z * s).applyMatrix4(this.hollow.matrixWorld);
  }
  /** One step of a bee over a slab: walks on, turns back at the edges of the slab or of its patch (`box`); without a patch it may go round the lower edge onto the other face. */
  private walkComb(bee: Bee, delta: number, speed: number, box?: CombBox): void {
    const slab = this.slabs[bee.comb], margin = 0.04;
    bee.u += Math.cos(bee.dir) * speed * delta; bee.v += Math.sin(bee.dir) * speed * delta;
    const lo = Math.max(slab.sMin + margin, box ? box.u0 : -Infinity), hi = Math.max(lo, Math.min(slab.sMax - margin, box ? box.u1 : Infinity));
    if (bee.u < lo || bee.u > hi) { bee.u = THREE.MathUtils.clamp(bee.u, lo, hi); bee.dir = Math.PI - bee.dir; }
    const top = slab.top(bee.u) - margin * 0.5, bottom = slab.bottom(bee.u), ceiling = box ? Math.min(top, box.v1) : top, floor = box ? Math.max(bottom, box.v0) : bottom;
    if (floor > ceiling) { bee.v = THREE.MathUtils.clamp(bee.v, bottom, top); return; }
    if (bee.v > ceiling) { bee.v = ceiling; bee.dir = -bee.dir; }
    else if (bee.v < floor) { bee.v = floor; bee.dir = -bee.dir; if (!box && this.random() < 0.5) bee.side = -bee.side; }
  }
  /** One step of a bee on a slab's front edge: mostly up and down it, a little across, between the rounded lower corner and the roof. */
  private walkEdge(bee: Bee, delta: number, speed: number): void {
    const slab = this.slabs[bee.comb], half = slabThickness / 2 - 0.012;
    bee.u += Math.cos(bee.dir) * speed * 0.3 * delta; bee.v += Math.sin(bee.dir) * speed * delta;
    if (Math.abs(bee.u) > half) { bee.u = THREE.MathUtils.clamp(bee.u, -half, half); bee.dir = Math.PI - bee.dir; }
    const low = slab.bottom(slab.sMax) + 0.02, high = Math.max(low, slab.top(slab.sMax) - 0.03);
    if (bee.v > high) { bee.v = high; bee.dir = -bee.dir; } else if (bee.v < low) { bee.v = low; bee.dir = -bee.dir; }
  }
  /** Spot on a slab's front edge (`across` its thickness, `y` up), in world space. */
  private onEdge(slab: Slab, across: number, y: number, into: THREE.Vector3): THREE.Vector3 {
    const s = slab.sMax + 0.006;
    return into.set(slabNormal.x * (slab.o + across) + slabDir.x * s, y, slabNormal.z * (slab.o + across) + slabDir.z * s).applyMatrix4(this.hollow.matrixWorld);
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
    // Each name sits on the part of the queen's comb in view at that depth below the roof (honey high up, bee bread, brood), near her.
    const hero = this.slabs[this.hero], home = this.queenHome, depthOf = (p: CombSpot) => (hero.top(p.u) - p.v) / (hero.top(p.u) - hero.bottom(p.u));
    const mine = home ? this.inView.filter(p => p.comb === home.comb && p.side === home.side) : [];
    const at = (f: number) => {
      if (!home || !mine.length) { const u = hero.sMax - 0.3; return this.onComb(hero, 1, u, hero.top(u) - (hero.top(u) - hero.bottom(u)) * f, world); }
      const best = mine.reduce((a, b) => Math.abs(depthOf(b) - f) + 0.3 * Math.abs(b.u - home.u) < Math.abs(depthOf(a) - f) + 0.3 * Math.abs(a.u - home.u) ? b : a);
      return this.onComb(hero, home.side, best.u, best.v, world);
    };
    at(0.18); this.spot(text('Honey and capped honeycombs', 'Мёд и запечатанные соты', 'Pale wax cappings seal the ripe honey; amber open cells beside them are still being ripened by fanning workers', 'Светлые восковые крышечки запечатывают зрелый мёд; янтарные открытые ячейки рядом ещё дозревают — рабочие обмахивают их крыльями'), world.x, world.y, world.z, 0.13, false, 0.12);
    at(0.41); this.spot(text('Pollen stores (bee bread)', 'Запасы пыльцы (перга)', 'Cells packed with pollen of different flowers, each colour from a different plant, the protein food of the larvae', 'Ячейки, набитые пыльцой разных цветов — каждый оттенок от своего растения; белковая пища личинок'), world.x, world.y, world.z, 0.12, false, 0.05);
    at(0.65); this.spot(text('Brood: eggs, larvae and capped pupae', 'Расплод: яйца, личинки и запечатанные куколки', 'In the middle of the comb: tiny eggs standing in the cells, fat white larvae curled in their food, and brown wax-capped cells where they turn into bees; a worker takes 21 days to emerge', 'В середине сота: крошечные яйца в ячейках, толстые белые личинки, свёрнутые в корме, и коричневые запечатанные ячейки, где они превращаются в пчёл; рабочая пчела выходит на 21-й день'), world.x, world.y, world.z, 0.15, false, 0.14);
    this.rimAt(Math.PI * 1.5, world); this.spot(text('Worker bees at the entrance', 'Рабочие пчёлы у летка', 'Guards inspect every arrival by scent, while fanners beat their wings to push fresh air through the nest and dry the nectar into honey', 'Стражи проверяют каждую входящую пчелу по запаху, а вентилирующие пчёлы машут крыльями, прогоняя воздух через гнездо и выпаривая нектар до мёда'), world.x, world.y, world.z, 0.17, false, 0.14);
  }

  private flower(): THREE.Vector3 {
    const spot = this.field.flower(this.random) ?? { x: this.site.x + 25, z: this.site.z };
    return new THREE.Vector3(spot.x, this.field.ground(spot.x, spot.z) + 0.5 + this.random() * 0.7, spot.z);
  }
  /** Where on the rim a bee comes or goes: mostly the lower half, but anywhere round it now and then. */
  private entryAngle(): number {
    const spread = this.random() < 0.72 ? Math.PI * 1.5 + (this.random() + this.random() + this.random() - 1.5) * 1.5 : this.random() * TAU;
    return (spread + TAU) % TAU;
  }
  private startOut(bee: Bee): void {
    bee.phase = 'out'; bee.t = 0; bee.pollen = 0; this.rimAt(this.entryAngle(), bee.from, 0.2); bee.to.copy(this.flower());
    bee.mid.copy(bee.from).lerp(bee.to, 0.5); bee.mid.y = Math.max(bee.from.y, bee.to.y) + 2 + this.random() * 3;
    bee.mid.addScaledVector(new THREE.Vector3(-this.out.z, 0, this.out.x), (this.random() - 0.5) * 8);
    bee.duration = Math.max(2.5, bee.from.distanceTo(bee.to) / (4.5 + this.random() * 1.5));
  }
  private startBack(bee: Bee): void {
    bee.phase = 'back'; bee.t = 0; bee.pollen = 1; bee.from.copy(bee.position); bee.ang = this.entryAngle(); this.rimAt(bee.ang, bee.to, 0.2);
    bee.mid.copy(bee.from).lerp(bee.to, 0.6); bee.mid.y = Math.max(bee.from.y, bee.to.y) + 0.5 + this.random() * 2.5;
    bee.mid.addScaledVector(new THREE.Vector3(-this.out.z, 0, this.out.x), (this.random() - 0.5) * 8);
    bee.duration = Math.max(2.5, bee.from.distanceTo(bee.to) / (4.2 + this.random() * 1.5));
  }
  private bezier(bee: Bee, t: number, into: THREE.Vector3): void {
    const a = 1 - t; into.set(0, 0, 0).addScaledVector(bee.from, a * a).addScaledVector(bee.mid, 2 * a * t).addScaledVector(bee.to, t * t);
  }

  update(delta: number, viewer: THREE.Vector3): void {
    const range = Math.hypot(viewer.x - this.site.x, viewer.z - this.site.z);
    this.group.visible = range < 180;
    if (range > beeRange) { this.active = false; this.body.count = 0; this.wings.count = 0; this.queenBody.count = 0; return; }
    this.active = true;
    delta = Math.min(delta, 0.05); this.elapsed += delta; this.clock.value = this.elapsed;
    const matrix = new THREE.Matrix4(), quaternion = new THREE.Quaternion(), scale = new THREE.Vector3(), position = new THREE.Vector3(), previous = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0), forward = new THREE.Vector3(), right = new THREE.Vector3(), normal = new THREE.Vector3(), lateral = new THREE.Vector3(), ahead = new THREE.Vector3(), face = new THREE.Vector3();
    const size = 0.04;
    let slot = 0;
    const tint = new THREE.Color(), hidden = new THREE.Matrix4().makeScale(0, 0, 0);
    let queenShown = false;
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
        // Alights on the rim where it arrived, then crawls over it into the dark.
        bee.timer -= delta;
        const k = 1 - Math.max(bee.timer, 0) / 0.9;
        this.rimAt(bee.ang, position, 0.108);
        if (k < 0.3) position.lerpVectors(bee.from, position, k / 0.3);
        else { this.insideWorld(ahead); previous.copy(ahead).sub(position); position.lerp(ahead, (k - 0.3) / 0.7 * 0.9); }
        bee.position.copy(position);
        aim(-this.out.x, -0.1, -this.out.z, 1, this.out);
        emit(bee, k < 0.3, 1 - Math.max(0, k - 0.7) * 2);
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
      } else if (bee.phase === 'crawl' || bee.phase === 'queen' || bee.phase === 'drone') {
        // Workers crowd the comb in view: each keeps to her own patch, now walking, now standing head-down in a cell, always fidgeting; some work the front edges.
        // The queen paces slowly over her patch of brood, laying, her retinue round her; a drone ambles about and rests, bulky and dark with big eyes.
        const slab = this.slabs[bee.comb], queen = bee.phase === 'queen', drone = bee.phase === 'drone', crawl = bee.phase === 'crawl';
        bee.pause -= delta;
        if (bee.pause <= 0) {
          bee.walk = this.random() < (queen ? 0.55 : crawl ? 0.5 : 0.4) ? 1 : 0;
          bee.pause = crawl ? (bee.walk ? 1 + this.random() * 4 : 1.5 + this.random() * 6) : bee.walk ? 3 + this.random() * 5 : 4 + this.random() * 9;
          bee.dir += (this.random() - 0.5) * 2.2;
        }
        if (crawl && bee.side !== 0) {
          // Make way for the queen.
          const q = this.bees[this.queenIndex];
          if (bee.comb === q.comb && bee.side === q.side) { const du = bee.u - q.u, dv = bee.v - q.v; if (du * du + dv * dv < 0.12 * 0.12) { bee.dir = Math.atan2(dv, du); bee.walk = 1; } }
        }
        if (bee.walk) {
          if (crawl) bee.dir += Math.sin(this.elapsed * 0.8 + bee.seed) * 1.4 * delta;
          if (bee.side === 0) this.walkEdge(bee, delta, 0.03); else this.walkComb(bee, delta, queen ? 0.011 : drone ? 0.007 : 0.04, bee.box);
        }
        const fidget = crawl && !bee.walk ? 0.35 * Math.sin(this.elapsed * 2.7 + bee.seed * 3) : 0, heading = bee.dir + fidget;
        if (bee.side === 0) {
          this.onEdge(slab, bee.u, bee.v, position);
          ahead.set(slabNormal.x * Math.cos(heading) * 0.3, Math.sin(heading), slabNormal.z * Math.cos(heading) * 0.3).transformDirection(world);
          face.copy(slabDir).transformDirection(world);
        } else {
          this.onComb(slab, bee.side, bee.u, bee.v, position);
          ahead.set(slabDir.x * Math.cos(heading), Math.sin(heading), slabDir.z * Math.cos(heading)).transformDirection(world);
          face.set(slabNormal.x * bee.side, 0, slabNormal.z * bee.side).transformDirection(world);
        }
        if (bee.position.distanceToSquared(position) > 0.02) bee.position.copy(position); else bee.position.lerp(position, Math.min(1, delta * 12));
        aim(ahead.x, ahead.y, ahead.z, 1, face);
        if (queen) {
          // Her own long body in place of a worker's; the worker mesh keeps only her wings.
          emit(bee, false, 1.3);
          this.queenBody.setMatrixAt(0, matrix); this.body.setMatrixAt(slot - 1, hidden); queenShown = true;
        } else if (drone) emit(bee, false, 1.3, 1.15, 1.3, '#5a4636'); else emit(bee, false, 0.9);
        if (!crawl) {
          const spot = queen ? this.queenSpot : this.droneSpots[bee.index - (flyers + fanners + guards + crawlers + queens + courtiers)];
          if (spot) { spot.x = bee.position.x; spot.y = bee.position.y; spot.z = bee.position.z; }
        }
      } else if (bee.phase === 'court') {
        // The queen's retinue: a ring of workers round her long body, facing her, antennae to her, shuffling round.
        const queen = this.bees[this.queenIndex], k = bee.index - (flyers + fanners + guards + crawlers + queens);
        const a = k * TAU / courtiers + this.elapsed * 0.04 + Math.sin(this.elapsed * 0.7 + bee.seed) * 0.15, wobble = 1 + Math.sin(this.elapsed * 1.3 + bee.seed) * 0.1;
        const along = Math.cos(a) * 0.085 * wobble, across = Math.sin(a) * 0.06 * wobble, cd = Math.cos(queen.dir), sd = Math.sin(queen.dir);
        const du = along * cd - across * sd, dv = along * sd + across * cd;
        const slab = this.slabs[queen.comb];
        this.onComb(slab, queen.side, queen.u + du, queen.v + dv, position); bee.position.copy(position);
        ahead.set(-slabDir.x * du, -dv, -slabDir.z * du).transformDirection(world);
        face.set(slabNormal.x * queen.side, 0, slabNormal.z * queen.side).transformDirection(world);
        aim(ahead.x, ahead.y, ahead.z, 1, face);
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
        // Dragging the corpse out: each worker grips the hornet's body (flanks, tail, head) with her feet, braced and heaving; all touch it and follow its every tilt.
        const k = bee.walk, grip = BeeTree.grips[k % BeeTree.grips.length], frame = this.porterFrame;
        const pushing = k % 5 !== 4;
        if (frame) {
          frame.updateMatrixWorld(true);
          position.set(grip[0] * 0.038, grip[1] * 0.038, grip[2] * 0.038); frame.localToWorld(position);
          ahead.set(0, grip[1] * 0.038, grip[2] * 0.038); frame.localToWorld(ahead);
        } else { position.copy(this.porterTarget); ahead.copy(position).addScaledVector(this.out, -0.05); }
        position.addScaledVector(lateral.crossVectors(this.out, up).normalize(), 0.0015 * Math.sin(this.elapsed * 26 + k));
        if (bee.position.distanceToSquared(position) > 0.0004) bee.position.lerp(position, Math.min(1, delta * 7)); else bee.position.copy(position);
        aim(ahead.x - bee.position.x, ahead.y - bee.position.y - 0.01, ahead.z - bee.position.z, 1, up);
        emit(bee, !pushing || k % 2 === 0, 0.95);
      }
    }
    this.body.count = slot; this.wings.count = slot; this.queenBody.count = queenShown ? 1 : 0; this.queenBody.instanceMatrix.needsUpdate = true;
    this.body.instanceMatrix.needsUpdate = true; this.wings.instanceMatrix.needsUpdate = true; this.beeAttr.needsUpdate = true; this.phaseAttr.needsUpdate = true;
    for (const mesh of [this.body, this.wings]) if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
}
