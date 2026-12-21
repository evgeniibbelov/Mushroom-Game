import * as THREE from 'three';
import type { InsectSpec } from './insects-types';

/**
 * Procedural models of the insects, built at real size (metres) facing +z with wings along ±x; the engine scales them up for visibility.
 * Every model comes as an `InsectRig`: the parts the behaviour code moves. Wings are flat membranes painted on canvas in the browser (veins for
 * dragonflies, the real patterns for each butterfly); under node there is no canvas, so they take the species' colour instead.
 */
export interface InsectWing { pivot: THREE.Group; side: 1 | -1; pair: 0 | 1; /** Resting roll (about z) and yaw (about y) while open, and while folded over the back. */ open: { roll: number; yaw: number }; folded: { roll: number; yaw: number } }
export interface InsectLeg { hip: THREE.Group; knee: THREE.Group; side: 1 | -1; /** 0 front, 1 middle, 2 hind. */ index: number; hind?: boolean }
export interface InsectRig {
  group: THREE.Group; root: THREE.Group;
  wings: InsectWing[];
  elytra: { pivot: THREE.Group; side: 1 | -1 }[];
  /** A beetle's flight wings, hidden under the elytra until it takes off. */
  flightWings: InsectWing[];
  legs: InsectLeg[];
  antennae: THREE.Group[];
  mandibles: THREE.Group[];
  /** A grasshopper's or cricket's hind legs. */
  jumpLegs: THREE.Group[];
  abdomen?: THREE.Group;
  /** Height of the body centre above the ground when standing, and the body length, in metres. */
  stand: number; length: number;
}

const sphere = new THREE.SphereGeometry(1, 14, 10);
const dome = (phiStart: number, phiLength: number) => new THREE.SphereGeometry(1, 16, 8, phiStart, phiLength, 0, Math.PI / 2);
const materials = new Map<string, THREE.MeshStandardMaterial>();
function material(color: string, roughness = 0.6, metalness = 0): THREE.MeshStandardMaterial {
  const key = `${color}|${roughness}|${metalness}`;
  let found = materials.get(key);
  if (!found) { found = new THREE.MeshStandardMaterial({ color, roughness, metalness }); materials.set(key, found); }
  return found;
}
function ball(parent: THREE.Object3D, position: [number, number, number], scale: [number, number, number], mat: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(sphere, mat); mesh.position.set(...position); mesh.scale.set(...scale); parent.add(mesh); return mesh;
}
const up = new THREE.Vector3(0, 1, 0);
/** A thin tapered rod between two points. */
function rod(parent: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3, radius: number, mat: THREE.Material, tip = 0.6): THREE.Mesh {
  const length = from.distanceTo(to), geometry = new THREE.CylinderGeometry(radius * tip, radius, length, 5, 1);
  const mesh = new THREE.Mesh(geometry, mat); mesh.position.copy(from).add(to).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(up, to.clone().sub(from).normalize()); parent.add(mesh); return mesh;
}
const group = (parent: THREE.Object3D, x = 0, y = 0, z = 0): THREE.Group => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };

// --- Wings -------------------------------------------------------------------------------------------------------------

const wingCache = new Map<string, THREE.Texture | null>();
type Painter = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
const canvasAvailable = () => typeof document !== 'undefined' && typeof document.createElement === 'function';

function texture(key: string, paint: Painter): THREE.Texture | null {
  if (wingCache.has(key)) return wingCache.get(key)!;
  let made: THREE.Texture | null = null;
  if (canvasAvailable()) {
    try {
      const canvas = document.createElement('canvas'); canvas.width = 160; canvas.height = 120;
      const ctx = canvas.getContext('2d');
      if (ctx) { paint(ctx, 160, 120); made = new THREE.CanvasTexture(canvas); made.colorSpace = THREE.SRGBColorSpace; made.anisotropy = 4; }
    } catch { made = null; }
  }
  wingCache.set(key, made); return made;
}
const disc = (ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); };
const veins = (ctx: CanvasRenderingContext2D, w: number, h: number, color: string, count: number, width = 1.1) => {
  ctx.strokeStyle = color; ctx.lineWidth = width;
  ctx.beginPath(); ctx.moveTo(0, h * 0.12); ctx.lineTo(w, h * 0.16); ctx.stroke();
  for (let i = 1; i <= count; i++) { const y = h * (0.2 + 0.7 * i / count); ctx.beginPath(); ctx.moveTo(0, h * 0.2); ctx.quadraticCurveTo(w * 0.5, y * 0.8, w, y); ctx.stroke(); }
  ctx.lineWidth = 0.6; for (let x = 12; x < w; x += 9) { ctx.beginPath(); ctx.moveTo(x, h * 0.1); ctx.lineTo(x + 3, h * 0.95); ctx.stroke(); }
};

/** Canvas paint for a wing of a species. `u` runs from the wing root (left) to the tip (right), the leading edge is at the top. */
function wingPaint(spec: InsectSpec, pair: 0 | 1, face: 'top' | 'under'): Painter {
  const top = face === 'top', fore = pair === 0;
  return (ctx, w, h) => {
    const fill = (color: string) => { ctx.fillStyle = color; ctx.fillRect(0, 0, w, h); };
    switch (spec.kind) {
      case 'brimstone':
        fill(top ? '#f1e63c' : '#c9d56a'); veins(ctx, w, h, top ? '#b8ad2a' : '#7c8a3a', 6, 1.4);
        disc(ctx, w * 0.55, h * 0.45, 5, 5, top ? '#e5862a' : '#9a5a2a'); break;
      case 'peacock-butterfly':
        if (!top) { fill('#2a1c16'); for (let i = 0; i < 40; i++) disc(ctx, Math.random() * w, Math.random() * h, 6 + Math.random() * 10, 2 + Math.random() * 3, `rgba(${30 + Math.random() * 30},${24 + Math.random() * 20},${20},0.6)`); break; }
        fill('#9c2a1a'); disc(ctx, w * 0.2, h * 0.5, w * 0.22, h * 0.45, '#7a1c10');
        disc(ctx, w * 0.78, fore ? h * 0.32 : h * 0.55, 20, 20, '#e8c33a'); disc(ctx, w * 0.78, fore ? h * 0.32 : h * 0.55, 15, 15, '#241a14'); disc(ctx, w * 0.78, fore ? h * 0.32 : h * 0.55, 11, 11, '#2f44b0'); disc(ctx, w * 0.77, fore ? h * 0.31 : h * 0.54, 5, 5, '#10122e');
        ctx.fillStyle = '#2a1c16'; ctx.fillRect(w * 0.93, 0, w * 0.07, h); break;
      case 'red-admiral':
        if (!top) { fill('#59483a'); for (let i = 0; i < 30; i++) disc(ctx, Math.random() * w, Math.random() * h, 8, 3, `rgba(${90 + Math.random() * 60},${80 + Math.random() * 40},${70},0.5)`); if (fore) disc(ctx, w * 0.5, h * 0.4, 22, 14, '#c4301c'); break; }
        fill('#17120f'); if (fore) { ctx.fillStyle = '#d2381c'; ctx.beginPath(); ctx.moveTo(w * 0.2, h * 0.78); ctx.lineTo(w * 0.85, h * 0.32); ctx.lineTo(w * 0.8, h * 0.52); ctx.lineTo(w * 0.28, h * 0.98); ctx.fill(); for (const [x, y] of [[0.8, 0.12], [0.88, 0.2], [0.72, 0.15]]) disc(ctx, w * x, h * y, 5, 5, '#f6f3ec'); }
        else { ctx.fillStyle = '#d2381c'; ctx.fillRect(w * 0.62, 0, w * 0.2, h); for (const y of [0.3, 0.55, 0.78]) disc(ctx, w * 0.74, h * y, 3, 3, '#17120f'); } break;
      case 'small-tortoiseshell':
        if (!top) { fill('#3a2a1e'); for (let i = 0; i < 40; i++) disc(ctx, Math.random() * w, Math.random() * h, 8, 3, `rgba(${60 + Math.random() * 40},${44 + Math.random() * 20},${30},0.5)`); break; }
        fill('#e2701c'); if (fore) { disc(ctx, w * 0.6, h * 0.14, 10, 8, '#f3d44a'); disc(ctx, w * 0.4, h * 0.2, 11, 8, '#17120f'); disc(ctx, w * 0.55, h * 0.78, 10, 9, '#17120f'); disc(ctx, w * 0.75, h * 0.16, 6, 6, '#f6f1e2'); }
        ctx.fillStyle = '#251c14'; ctx.fillRect(w * 0.9, 0, w * 0.1, h); ctx.fillRect(0, 0, w * 0.08, h);
        for (let i = 0; i < 7; i++) disc(ctx, w * (0.12 + i * 0.12), h * 0.9, 6, 5, '#3a63c4'); break;
      case 'cabbage-white':
        fill(top ? '#f6f4ec' : '#e9e49a'); veins(ctx, w, h, top ? '#d8d6cc' : '#b4ad62', 5, 0.9);
        if (top && fore) { ctx.fillStyle = '#1a1612'; ctx.beginPath(); ctx.moveTo(w * 0.62, 0); ctx.lineTo(w, 0); ctx.lineTo(w, h * 0.7); ctx.quadraticCurveTo(w * 0.8, h * 0.3, w * 0.62, 0); ctx.fill(); }
        if (!top) for (const [x, y] of [[0.5, 0.45], [0.6, 0.6]]) disc(ctx, w * x, h * y, 3, 3, '#262018'); break;
      case 'swallowtail':
        if (!top) { fill('#e9d676'); veins(ctx, w, h, '#2a2218', 6, 1.6); break; }
        fill('#f0d23a'); veins(ctx, w, h, '#17140f', 7, 2); ctx.fillStyle = '#17140f'; ctx.fillRect(w * 0.88, 0, w * 0.12, h); ctx.fillRect(0, 0, w, h * 0.09); ctx.fillRect(0, 0, w * 0.12, h);
        for (let i = 0; i < 6; i++) disc(ctx, w * (0.2 + i * 0.11), h * 0.82, 8, 9, '#2c5aa8');
        if (!fore) disc(ctx, w * 0.78, h * 0.9, 8, 8, '#d2381c'); break;
      case 'common-blue':
        if (top) { fill('#5f7fe0'); ctx.fillStyle = '#3a3a44'; ctx.fillRect(w * 0.93, 0, w * 0.07, h); ctx.fillStyle = '#f2f0e8'; ctx.fillRect(w * 0.985, 0, w * 0.015, h); veins(ctx, w, h, '#3a53b4', 5, 0.8); break; }
        fill('#b5aa90'); for (let i = 0; i < 7; i++) { disc(ctx, w * (0.25 + (i % 4) * 0.15), h * (0.3 + (i % 3) * 0.22), 4, 4, '#2a2018'); disc(ctx, w * (0.25 + (i % 4) * 0.15), h * (0.3 + (i % 3) * 0.22), 2, 2, '#f4f0e6'); }
        for (let i = 0; i < 6; i++) disc(ctx, w * (0.2 + i * 0.13), h * 0.88, 5, 4, '#e0832a'); break;
      case 'banded-demoiselle':
        fill('#1a2a62'); ctx.fillStyle = 'rgba(70,120,230,0.55)'; ctx.fillRect(w * 0.1, 0, w * 0.8, h); veins(ctx, w, h, '#0c1236', 5, 0.8); break;
      case 'eastern-clouded-yellow':
        fill(top ? '#efd548' : '#d6d070'); veins(ctx, w, h, top ? '#c9b032' : '#9a9a42', 6, 1.2);
        if (top) { ctx.fillStyle = '#1c1810'; ctx.fillRect(w * 0.88, 0, w * 0.12, h); ctx.fillRect(0, 0, w, h * 0.06); if (fore) disc(ctx, w * 0.62, h * 0.42, 4, 4, '#2a2214'); else disc(ctx, w * 0.5, h * 0.45, 4, 4, '#e08a2a'); }
        else disc(ctx, w * 0.55, h * 0.45, 3, 3, '#f4f0e0'); break;
      case 'russian-marbled-white':
        fill(top ? '#f4f1e8' : '#e6e2c6'); ctx.fillStyle = '#17140f';
        if (top) { for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2 === 0) ctx.fillRect(w * (0.08 + i * 0.14), h * (0.04 + j * 0.24), w * 0.11, h * 0.17); ctx.fillRect(w * 0.94, 0, w * 0.06, h); }
        else { for (let i = 0; i < 5; i++) disc(ctx, w * (0.25 + i * 0.14), h * 0.78, 4, 4, '#4a3a22'); ctx.fillStyle = '#7a6a48'; ctx.fillRect(w * 0.9, 0, w * 0.1, h); }
        break;
      case 'scarce-swallowtail':
        fill(top ? '#f2ecb8' : '#efe6a0'); ctx.fillStyle = '#17140f';
        for (let i = 0; i < 6; i++) ctx.fillRect(w * (0.1 + i * 0.13), 0, w * 0.045, h * (fore ? 0.95 : 0.75));
        ctx.fillRect(w * 0.9, 0, w * 0.1, h); ctx.fillRect(0, 0, w, h * 0.05);
        if (top && !fore) { for (let i = 0; i < 4; i++) disc(ctx, w * (0.3 + i * 0.14), h * 0.9, 7, 6, '#3a63c4'); disc(ctx, w * 0.78, h * 0.92, 7, 6, '#d2381c'); }
        break;
      case 'small-heath':
        fill(top ? '#d9a050' : fore ? '#d9a050' : '#a89a7a'); ctx.fillStyle = top ? '#7a5a30' : '#6a5a3a'; ctx.fillRect(w * 0.93, 0, w * 0.07, h);
        if (fore) disc(ctx, w * 0.8, h * 0.3, 4, 4, '#17120e'); if (fore || !top) disc(ctx, w * 0.8, h * 0.3, 1.6, 1.6, '#f4f0e0');
        if (!top && !fore) { ctx.fillStyle = '#e6dcc0'; ctx.fillRect(w * 0.5, 0, w * 0.12, h); } break;
      case 'six-spot-burnet':
        if (fore) { fill('#16202c'); for (const [x, y] of [[0.3, 0.3], [0.3, 0.62], [0.5, 0.26], [0.5, 0.56], [0.7, 0.24], [0.7, 0.5]]) disc(ctx, w * x, h * y, 6, 5, '#d0201a'); }
        else { fill('#cc2a20'); ctx.fillStyle = '#16202c'; ctx.fillRect(w * 0.86, 0, w * 0.14, h); } break;
      default:
        // Dragonflies, bees, flies: glassy wing with a network of dark veins and a pterostigma.
        ctx.clearRect(0, 0, w, h); ctx.fillStyle = spec.group === 'bee' || spec.group === 'hoverfly' ? 'rgba(220,230,235,0.5)' : 'rgba(225,235,240,0.36)'; ctx.fillRect(0, 0, w, h);
        veins(ctx, w, h, 'rgba(60,45,30,0.75)', 6, 1.2); ctx.fillStyle = spec.mark; ctx.fillRect(w * 0.82, h * 0.1, w * 0.07, h * 0.1);
        if (spec.kind === 'four-spotted-chaser') { disc(ctx, w * 0.5, h * 0.12, 7, 5, 'rgba(45,30,16,0.9)'); if (!fore) ctx.fillStyle = 'rgba(190,150,60,0.5)', ctx.fillRect(0, 0, w * 0.22, h); }
    }
  };
}

const outline = (points: [number, number][], closed = true): [number, number][] => new THREE.SplineCurve(points.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(points.length * 6).map(p => [p.x, p.y] as [number, number]).concat(closed ? [] : []);

/** A wing outline: x from the root along the wing, z chord with the leading edge at +z. Both sides of the body are built the same way, mirrored. */
function wingGeometry(points: [number, number][], side: 1 | -1): THREE.BufferGeometry {
  const shape = new THREE.Shape(); const list = outline(points);
  const ordered = side > 0 ? list : [...list].reverse();
  ordered.forEach(([x, z], index) => { const px = x * side; if (!index) shape.moveTo(px, -z); else shape.lineTo(px, -z); });
  const geometry = new THREE.ShapeGeometry(shape, 1); geometry.rotateX(-Math.PI / 2);
  const position = geometry.getAttribute('position'), uv = geometry.getAttribute('uv');
  let minZ = Infinity, maxZ = -Infinity, maxX = 0; for (let i = 0; i < position.count; i++) { minZ = Math.min(minZ, position.getZ(i)); maxZ = Math.max(maxZ, position.getZ(i)); maxX = Math.max(maxX, Math.abs(position.getX(i))); }
  for (let i = 0; i < position.count; i++) uv.setXY(i, Math.abs(position.getX(i)) / maxX, (position.getZ(i) - minZ) / (maxZ - minZ));
  return geometry;
}

interface WingSpec { spec: InsectSpec; pair: 0 | 1; points: [number, number][]; translucent?: boolean; at: [number, number, number]; open: { roll: number; yaw: number }; folded: { roll: number; yaw: number } }
function addWings(rig: InsectRig, parent: THREE.Object3D, { spec, pair, points, translucent, at, open, folded }: WingSpec, list: InsectWing[] = rig.wings): void {
  for (const side of [1, -1] as const) {
    const pivot = group(parent, at[0] * side, at[1], at[2]); pivot.rotation.order = 'YZX';
    const geometry = wingGeometry(points, side);
    const topMap = texture(`${spec.kind}-${pair}-top`, wingPaint(spec, pair, 'top')), underMap = texture(`${spec.kind}-${pair}-under`, wingPaint(spec, pair, 'under'));
    const common = { transparent: !!translucent, opacity: translucent ? 0.9 : 1, roughness: 0.7, depthWrite: !translucent } as const;
    const top = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ ...common, map: topMap, color: topMap ? '#ffffff' : spec.accent, side: THREE.FrontSide }));
    const under = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ ...common, map: underMap, color: underMap ? '#ffffff' : spec.accent, side: THREE.BackSide }));
    pivot.add(top, under); list.push({ pivot, side, pair, open, folded });
  }
}

// --- Legs and feelers --------------------------------------------------------------------------------------------------

/** Six jointed legs that reach the ground from a body whose centre is `height` up; fliers' legs are lighter and tuck away. */
function addLegs(rig: InsectRig, parent: THREE.Object3D, height: number, span: number, along: number[], radius: number, mat: THREE.Material, reach = 1.4): void {
  along.forEach((z, index) => {
    for (const side of [1, -1] as const) {
      const hip = group(parent, side * span * 0.35, -height * 0.15, z), knee = group(hip);
      const out = span * (0.9 + index * 0.1) * reach, kneeAt = new THREE.Vector3(side * out * 0.7, height * 0.3, index === 0 ? span * 0.5 : index === 2 ? -span * 0.45 : 0), footAt = new THREE.Vector3(side * out * 1.15, -height * 0.85, kneeAt.z + (index === 0 ? span * 0.45 : -span * 0.15));
      rod(hip, new THREE.Vector3(), kneeAt, radius, mat); knee.position.copy(kneeAt); rod(knee, new THREE.Vector3(), footAt.clone().sub(kneeAt), radius * 0.8, mat, 0.5);
      rig.legs.push({ hip, knee, side, index, hind: index === 2 });
    }
  });
}
function addAntennae(rig: InsectRig, parent: THREE.Object3D, at: [number, number, number], length: number, spread: number, mat: THREE.Material, club = 0, fan = false): void {
  for (const side of [1, -1] as const) {
    const pivot = group(parent, at[0] * side, at[1], at[2]); pivot.rotation.y = side * spread; pivot.rotation.x = -0.5;
    rod(pivot, new THREE.Vector3(), new THREE.Vector3(0, 0, length), length * 0.012, mat, 0.5);
    if (club) ball(pivot, [0, 0, length], [club, club, club * 1.6], mat);
    if (fan) for (let i = 0; i < 3; i++) ball(pivot, [i * 0.0012 * (length / 0.01) - 0.0012, 0, length * (0.9 + i * 0.045)], [length * 0.05, length * 0.012, length * 0.09], mat);
    rig.antennae.push(pivot);
  }
}
const newRig = (length: number, stand: number): InsectRig => { const g = new THREE.Group(), root = group(g, 0, stand, 0); return { group: g, root, wings: [], elytra: [], flightWings: [], legs: [], antennae: [], mandibles: [], jumpLegs: [], stand, length }; };

// --- Butterflies -------------------------------------------------------------------------------------------------------

function butterfly(spec: InsectSpec): InsectRig {
  const L = spec.length, rig = newRig(L, L * 0.5), root = rig.root, dark = material(spec.body, 0.9);
  const fuzz = material('#3a3228', 1);
  ball(root, [0, 0, L * 0.2], [L * 0.1, L * 0.1, L * 0.2], fuzz);
  ball(root, [0, 0, -L * 0.2], [L * 0.065, L * 0.065, L * 0.42], dark);
  ball(root, [0, 0.0005, L * 0.42], [L * 0.095, L * 0.095, L * 0.095], fuzz);
  for (const side of [1, -1]) ball(root, [side * L * 0.07, L * 0.02, L * 0.47], [L * 0.05, L * 0.055, L * 0.05], material('#14110e', 0.3));
  addAntennae(rig, root, [L * 0.03, L * 0.04, L * 0.5], L * 0.75, 0.28, dark, L * 0.03);
  addLegs(rig, root, L * 0.4, L * 0.12, [L * 0.2, L * 0.12, 0], L * 0.012, dark, 1.0);
  const swallow = spec.kind === 'swallowtail' || spec.kind === 'scarce-swallowtail';
  const fore: [number, number][] = [[0, 0.1], [0.3, 0.32], [0.75, 0.55], [1.12, 0.5], [1.3, 0.36], [1.28, 0.08], [1.12, -0.25], [0.78, -0.4], [0.35, -0.28], [0, -0.12]];
  const hind: [number, number][] = swallow ? [[0, 0.05], [0.35, 0.0], [0.8, -0.12], [1.0, -0.45], [0.9, -0.9], [0.8, -1.0], [0.72, -0.6], [0.45, -0.58], [0, -0.35]] : [[0, 0.05], [0.35, 0.0], [0.85, -0.1], [1.0, -0.4], [0.82, -0.72], [0.45, -0.7], [0, -0.38]];
  const scaled = (pts: [number, number][], k: number) => pts.map(([x, z]) => [x * L * k, z * L * k] as [number, number]);
  const open = { roll: 0.1, yaw: -0.2 }, closed = { roll: Math.PI / 2 - 0.12, yaw: 0 };
  addWings(rig, root, { spec, pair: 0, points: scaled(fore, 1.05), at: [L * 0.05, L * 0.08, L * 0.2], open, folded: closed });
  addWings(rig, root, { spec, pair: 1, points: scaled(hind, 1.0), at: [L * 0.05, L * 0.07, L * 0.12], open: { roll: 0.08, yaw: 0.1 }, folded: { roll: Math.PI / 2 - 0.12, yaw: 0 } });
  return rig;
}

// --- Dragonflies and damselflies ---------------------------------------------------------------------------------------

function dragonfly(spec: InsectSpec): InsectRig {
  const damsel = spec.group === 'damselfly', L = spec.length, rig = newRig(L, L * 0.45), root = rig.root;
  const body = material(spec.body, 0.45, 0.2), accent = material(spec.accent, 0.4, 0.2), eye = material(spec.kind === 'southern-hawker' ? '#2a6fcf' : spec.kind === 'ruddy-darter' ? '#7a2a1a' : spec.kind === 'banded-demoiselle' ? '#1a2a2a' : '#6a5a2a', 0.2, 0.1);
  const thorax = ball(root, [0, 0, L * 0.18], damsel ? [L * 0.07, L * 0.07, L * 0.14] : [L * 0.1, L * 0.11, L * 0.16], spec.kind === 'southern-hawker' ? material('#4a8a2a', 0.5) : body); void thorax;
  // Head with great compound eyes.
  const head = group(root, 0, 0, L * 0.38); ball(head, [0, 0, 0], [L * 0.07, L * 0.06, L * 0.055], body);
  for (const side of [1, -1]) ball(head, [side * L * (damsel ? 0.095 : 0.06), L * 0.015, L * 0.02], damsel ? [L * 0.05, L * 0.05, L * 0.05] : [L * 0.075, L * 0.08, L * 0.07], eye);
  // Abdomen: segments tapering back, banded in two colours, in a pivot so it can curl up a little.
  const abdomen = group(root, 0, 0, -L * 0.02); rig.abdomen = abdomen;
  const segments = damsel ? 10 : 10, reach = L * 0.7;
  for (let i = 0; i < segments; i++) {
    const t = i / (segments - 1), radius = (damsel ? L * 0.018 : L * (0.045 - 0.018 * Math.sin(t * Math.PI * 0.5))) * (i === 2 && !damsel ? 0.75 : 1);
    const mat = spec.kind === 'southern-hawker' ? (i % 2 ? body : accent) : spec.kind === 'four-spotted-chaser' ? (i > 6 ? material('#17120a', 0.5) : i % 2 ? body : accent) : spec.kind === 'banded-demoiselle' ? (i > 8 ? material('#2ab29a', 0.4, 0.3) : accent) : (i % 3 === 2 ? material('#7a1612', 0.5) : body);
    ball(abdomen, [0, 0, -t * reach - L * 0.05], [radius, radius, reach / segments * 0.75], mat);
  }
  addLegs(rig, root, L * 0.3, L * 0.08, [L * 0.3, L * 0.22, L * 0.14], L * 0.01, body, 0.8);
  // Two pairs of long wings.
  const fore: [number, number][] = damsel ? [[0, 0.03], [0.3, 0.05], [0.7, 0.06], [1.0, 0.04], [1.02, -0.02], [0.7, -0.07], [0.3, -0.08], [0, -0.04]] : [[0, 0.06], [0.3, 0.1], [0.7, 0.1], [1.0, 0.06], [1.02, -0.03], [0.7, -0.1], [0.3, -0.12], [0, -0.1]];
  const hind: [number, number][] = damsel ? fore : [[0, 0.04], [0.3, 0.08], [0.7, 0.1], [1.0, 0.05], [1.01, -0.05], [0.7, -0.15], [0.3, -0.18], [0, -0.13]];
  const k = L * (damsel ? 0.95 : 0.85);
  const scaled = (pts: [number, number][]) => pts.map(([x, z]) => [x * k, z * k] as [number, number]);
  const sweep = damsel ? 0 : 0.0;
  addWings(rig, root, { spec, pair: 0, points: scaled(fore), translucent: !(spec.kind === 'banded-demoiselle'), at: [L * 0.04, L * 0.1, L * 0.24], open: { roll: -0.05, yaw: 0.15 + sweep }, folded: { roll: 1.2, yaw: -1.3 } });
  addWings(rig, root, { spec, pair: 1, points: scaled(hind), translucent: !(spec.kind === 'banded-demoiselle'), at: [L * 0.04, L * 0.1, L * 0.14], open: { roll: -0.05, yaw: -0.12 }, folded: { roll: 1.2, yaw: -1.3 } });
  return rig;
}

// --- Beetles, ladybirds, bugs ------------------------------------------------------------------------------------------

function beetle(spec: InsectSpec): InsectRig {
  const L = spec.length, stag = spec.kind === 'stag-beetle', long = spec.kind === 'spotted-longhorn', metal = spec.kind === 'rose-chafer' || spec.kind === 'forest-dung-beetle' || spec.kind === 'violet-ground-beetle' || spec.kind === 'spanish-fly' || spec.kind === 'hungarian-ground-beetle';
  const height = L * (long ? 0.22 : 0.28), rig = newRig(L, height), root = rig.root;
  const shell = material(spec.body, metal ? 0.25 : 0.5, metal ? 0.6 : 0.05), black = material(spec.kind === 'cockchafer' || stag || spec.kind === 'rose-chafer' ? '#1a120d' : spec.accent === '#17140f' ? '#17140f' : '#14120f', 0.35, 0.15);
  const elytraMat = material(stag ? '#5a2a14' : spec.kind === 'cockchafer' ? '#8a4a22' : spec.kind === 'rose-chafer' ? '#5fae3a' : spec.kind === 'violet-ground-beetle' ? '#2a2060' : spec.kind === 'spotted-longhorn' ? '#e8c63a' : spec.body, metal ? 0.22 : 0.45, metal ? 0.65 : 0.05);
  const width = long ? 0.16 : stag ? 0.32 : 0.28;
  // Head, pronotum (the shield behind it), and the two elytra over the abdomen.
  const head = group(root, 0, 0, L * 0.5); ball(head, [0, 0, 0], [L * (stag ? 0.2 : 0.11), L * 0.08, L * 0.1], black);
  for (const side of [1, -1]) ball(head, [side * L * (stag ? 0.18 : 0.09), L * 0.03, L * 0.04], [L * 0.03, L * 0.035, L * 0.03], material('#0a0807', 0.2));
  const pro = ball(root, [0, L * 0.02, L * 0.32], [L * (stag ? 0.26 : long ? 0.1 : 0.2), L * 0.12, L * 0.13], spec.kind === 'cockchafer' ? black : stag ? black : spec.kind === 'forest-dung-beetle' || spec.kind === 'violet-ground-beetle' ? shell : spec.kind === 'rose-chafer' ? material('#4a9a3a', 0.25, 0.6) : spec.kind === 'spotted-longhorn' ? material('#6a5a2a', 0.6) : shell); void pro;
  const half = (side: 1 | -1) => {
    const pivot = group(root, side * L * 0.005, L * 0.06, L * 0.22), mesh = new THREE.Mesh(dome(side > 0 ? Math.PI / 2 : -Math.PI / 2, Math.PI), elytraMat);
    mesh.scale.set(L * (long ? 0.1 : width * 0.62), L * (long ? 0.09 : 0.2), L * (long ? 0.62 : 0.52)); mesh.position.set(side * L * (long ? 0.0 : 0.0), 0, -L * (long ? 0.34 : 0.28)); pivot.add(mesh);
    if (long) { for (const z of [-0.18, -0.42, -0.62]) ball(pivot, [side * L * 0.03, L * 0.045, L * z], [L * 0.08, L * 0.012, L * 0.04], black); }
    rig.elytra.push({ pivot, side });
  };
  half(1); half(-1);
  // The abdomen peeks out behind the wing cases; cockchafers show white triangles along its edge.
  ball(root, [0, 0, -L * 0.55], [L * (long ? 0.06 : 0.16), L * 0.07, L * 0.06], black);
  if (spec.kind === 'cockchafer') for (const side of [1, -1]) for (let i = 0; i < 4; i++) { const tri = new THREE.Mesh(new THREE.ConeGeometry(L * 0.025, L * 0.05, 3), material('#eee6d4', 0.9)); tri.position.set(side * L * 0.19, 0, -L * (0.2 + i * 0.1)); tri.rotation.z = -side * Math.PI / 2; root.add(tri); }
  if (stag) {
    // The male's great branched mandibles.
    for (const side of [1, -1] as const) {
      const jaw = group(head, side * L * 0.07, 0, L * 0.08); jaw.rotation.y = side * 0.12;
      const mandible = material('#4a2210', 0.4, 0.1), pts = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(side * L * 0.04, 0, L * 0.18), new THREE.Vector3(side * L * 0.02, 0, L * 0.34), new THREE.Vector3(-side * L * 0.04, 0, L * 0.4)];
      for (let i = 0; i < 3; i++) rod(jaw, pts[i], pts[i + 1], L * 0.028 * (1 - i * 0.25), mandible, 0.6);
      rod(jaw, new THREE.Vector3(side * L * 0.04, 0, L * 0.18), new THREE.Vector3(-side * L * 0.01, L * 0.03, L * 0.24), L * 0.016, mandible, 0.3);
      rig.mandibles.push(jaw);
    }
  }
  addAntennae(rig, head, [L * 0.05, L * 0.03, L * 0.08], L * (long ? 0.9 : 0.25), 0.55, black, stag ? L * 0.018 : 0, spec.kind === 'cockchafer');
  addLegs(rig, root, height, L * 0.2, [L * 0.28, L * 0.05, -L * 0.2], L * (long ? 0.014 : 0.026), black, long ? 1.2 : 1.0);
  // Membranous flight wings, folded away until it takes off.
  const wing: [number, number][] = [[0, 0.06], [0.4, 0.1], [0.85, 0.08], [1, 0], [0.85, -0.1], [0.4, -0.12], [0, -0.08]];
  const hindSpec: InsectSpec = { ...spec, group: 'bee', kind: spec.kind };
  void hindSpec;
  addWings(rig, root, { spec: { ...spec, kind: 'bumblebee', group: 'bee', mark: '#6a4a2a' }, pair: 1, points: wing.map(([x, z]) => [x * L * 1.1, z * L * 1.1] as [number, number]), translucent: true, at: [L * 0.1, L * 0.05, L * 0.2], open: { roll: 0.1, yaw: 0.2 }, folded: { roll: 0, yaw: 0 } }, rig.flightWings);
  for (const w of rig.flightWings) w.pivot.visible = false;
  return rig;
}

function ladybird(spec: InsectSpec): InsectRig {
  const L = spec.length, rig = newRig(L, L * 0.12), root = rig.root, black = material('#14120f', 0.3, 0.1), shell = material(spec.body, 0.18, 0.05);
  // A dome shell split in two, so it can open for flight; a black head and a white-patched pronotum.
  const a = L * 0.45, b = L * 0.4, c = L * 0.5;
  const dots: [number, number, number][] = spec.kind === 'seven-spot-ladybird' ? [[0.5, 0.32, 0.18], [-0.5, 0.32, 0.18], [0.45, -0.1, 0.2], [-0.45, -0.1, 0.2], [0.35, -0.5, 0.16], [-0.35, -0.5, 0.16], [0, 0.55, 0.12]]
    : spec.kind === 'two-spot-ladybird' ? [[0.4, 0.0, 0.3], [-0.4, 0.0, 0.3]] : [[0.5, 0.45, 0.14], [-0.5, 0.45, 0.14], [0.55, 0.05, 0.14], [-0.55, 0.05, 0.14], [0.45, -0.38, 0.13], [-0.45, -0.38, 0.13], [0.2, -0.7, 0.1], [-0.2, -0.7, 0.1], [0, 0.0, 0.12]];
  for (const side of [1, -1] as const) {
    const pivot = group(root, 0, L * 0.12, L * 0.18), mesh = new THREE.Mesh(dome(side > 0 ? Math.PI / 2 : -Math.PI / 2, Math.PI), shell);
    mesh.scale.set(a, b, c); mesh.position.set(0, 0, -c * 0.4); pivot.add(mesh);
    for (const [dx, dz, size] of dots) if (Math.sign(dx || side) === side) {
      const x = dx * a * 0.95, z = -c * 0.4 + dz * c * 0.9, y = b * Math.sqrt(Math.max(0, 1 - (x / a) ** 2 - ((z + c * 0.4) / c) ** 2));
      const spot = ball(pivot, [x, y * 0.985, z], [L * size * 0.36, L * 0.012, L * size * 0.36], black);
      spot.quaternion.setFromUnitVectors(up, new THREE.Vector3(x / (a * a), y / (b * b), (z + c * 0.4) / (c * c)).normalize());
    }
    rig.elytra.push({ pivot, side });
  }
  ball(root, [0, L * 0.1, L * 0.3], [L * 0.33, L * 0.14, L * 0.16], black);
  for (const side of [1, -1]) ball(root, [side * L * 0.16, L * 0.16, L * 0.32], [L * 0.07, L * 0.05, L * 0.06], material('#f4f0e2', 0.4));
  ball(root, [0, L * 0.07, L * 0.46], [L * 0.17, L * 0.1, L * 0.09], black);
  addAntennae(rig, root, [L * 0.07, L * 0.1, L * 0.52], L * 0.22, 0.5, black);
  addLegs(rig, root, L * 0.12, L * 0.2, [L * 0.25, L * 0.02, -L * 0.2], L * 0.03, black, 1.0);
  const wing: [number, number][] = [[0, 0.05], [0.5, 0.08], [1, 0.0], [0.5, -0.1], [0, -0.06]];
  addWings(rig, root, { spec: { ...spec, kind: 'bumblebee', group: 'bee', mark: '#6a4a2a' }, pair: 1, points: wing.map(([x, z]) => [x * L * 1.2, z * L * 1.2] as [number, number]), translucent: true, at: [L * 0.1, L * 0.14, L * 0.1], open: { roll: 0.1, yaw: 0.2 }, folded: { roll: 0, yaw: 0 } }, rig.flightWings);
  for (const w of rig.flightWings) w.pivot.visible = false;
  return rig;
}

function firebug(spec: InsectSpec): InsectRig {
  const L = spec.length, rig = newRig(L, L * 0.14), root = rig.root, red = material(spec.body, 0.45), black = material('#17140f', 0.4);
  ball(root, [0, 0, L * 0.05], [L * 0.2, L * 0.1, L * 0.45], red);
  ball(root, [0, L * 0.02, L * 0.3], [L * 0.18, L * 0.08, L * 0.15], red);
  // The shield bug's black stripes run the length of its red back.
  if (spec.kind === 'striped-shield-bug') for (const x of [-0.12, -0.06, 0, 0.06, 0.12]) ball(root, [x * L, L * 0.1 * Math.sqrt(1 - (x / 0.2) ** 2) + L * 0.004, L * 0.1], [L * 0.022, L * 0.012, L * 0.5], black);
  ball(root, [0, L * 0.1, -L * 0.1], [L * 0.08, L * 0.02, L * 0.12], black);
  for (const side of [1, -1]) { ball(root, [side * L * 0.07, L * 0.09, -L * 0.28], [L * 0.04, L * 0.02, L * 0.04], black); ball(root, [side * L * 0.09, L * 0.1, L * 0.1], [L * 0.04, L * 0.02, L * 0.06], black); }
  ball(root, [0, L * 0.03, L * 0.5], [L * 0.1, L * 0.07, L * 0.08], black);
  ball(root, [0, L * 0.03, -L * 0.42], [L * 0.1, L * 0.04, L * 0.05], black);
  addAntennae(rig, root, [L * 0.05, L * 0.03, L * 0.55], L * 0.3, 0.4, black);
  addLegs(rig, root, L * 0.14, L * 0.15, [L * 0.25, L * 0.02, -L * 0.2], L * 0.02, black, 1.1);
  return rig;
}

// --- Bees, flies, grasshoppers -----------------------------------------------------------------------------------------

function bee(spec: InsectSpec): InsectRig {
  const hover = spec.group === 'hoverfly', L = spec.length, rig = newRig(L, L * 0.35), root = rig.root;
  const black = material('#16120e', 1), yellow = material(spec.accent, 0.9), white = material(spec.mark, 1);
  ball(root, [0, 0, L * 0.2], hover ? [L * 0.1, L * 0.1, L * 0.16] : [L * 0.2, L * 0.19, L * 0.22], hover ? material('#4a3a22', 0.7) : black);
  if (!hover) ball(root, [0, L * 0.04, L * 0.3], [L * 0.21, L * 0.19, L * 0.07], yellow);
  const abdomen = group(root, 0, 0, -L * 0.1); rig.abdomen = abdomen;
  if (hover) { for (let i = 0; i < 4; i++) ball(abdomen, [0, 0, -i * L * 0.11], [L * (0.085 - i * 0.006), L * 0.07, L * 0.07], i % 2 ? black : yellow); }
  else { ball(abdomen, [0, 0, -L * 0.1], [L * 0.2, L * 0.2, L * 0.24], black); ball(abdomen, [0, 0.0, -L * 0.22], [L * 0.19, L * 0.18, L * 0.1], yellow); ball(abdomen, [0, 0, -L * 0.42], [L * 0.14, L * 0.14, L * 0.12], white); }
  const head = group(root, 0, 0, L * 0.42);
  if (hover) { for (const side of [1, -1]) ball(head, [side * L * 0.06, L * 0.01, 0], [L * 0.06, L * 0.07, L * 0.06], material('#5a2a1a', 0.2)); ball(head, [0, -L * 0.02, L * 0.03], [L * 0.05, L * 0.05, L * 0.05], yellow); }
  else { ball(head, [0, 0, 0], [L * 0.13, L * 0.12, L * 0.11], black); for (const side of [1, -1]) ball(head, [side * L * 0.08, L * 0.02, L * 0.03], [L * 0.04, L * 0.07, L * 0.04], material('#0a0807', 0.2)); }
  addAntennae(rig, head, [L * 0.03, L * 0.05, L * 0.08], L * 0.22, 0.4, black);
  addLegs(rig, root, L * 0.28, L * 0.12, [L * 0.28, L * 0.18, L * 0.08], L * 0.016, black, 0.9);
  const fore: [number, number][] = [[0, 0.04], [0.4, 0.1], [0.9, 0.09], [1.1, 0.0], [0.8, -0.1], [0.3, -0.1], [0, -0.05]];
  const k = L * (hover ? 0.75 : 0.65);
  addWings(rig, root, { spec, pair: 0, points: fore.map(([x, z]) => [x * k, z * k] as [number, number]), translucent: true, at: [L * 0.05, L * 0.18, L * 0.24], open: { roll: 0.3, yaw: -0.15 }, folded: { roll: 0.5, yaw: -1.0 } });
  return rig;
}

function cricket(spec: InsectSpec): InsectRig {
  const L = spec.length, rig = newRig(L, L * 0.12), root = rig.root, green = material(spec.body, 0.65), dark = material('#3a5a20', 0.7), brown = material(spec.accent, 0.8);
  ball(root, [0, 0, L * 0.12], [L * 0.065, L * 0.07, L * 0.2], green); ball(root, [0, 0, -L * 0.16], [L * 0.06, L * 0.06, L * 0.24], green);
  ball(root, [0, L * 0.05, -L * 0.04], [L * 0.045, L * 0.015, L * 0.55], brown); // brown stripe along the back
  const head = group(root, 0, -L * 0.02, L * 0.36); ball(head, [0, 0, 0], [L * 0.06, L * 0.085, L * 0.08], green);
  for (const side of [1, -1]) ball(head, [side * L * 0.05, L * 0.04, L * 0.03], [L * 0.025, L * 0.03, L * 0.03], material('#2a1a12', 0.2));
  const feelers = spec.kind === 'italian-locust' ? 0.6 : spec.kind === 'field-cricket' ? 1.5 : spec.kind === 'predatory-bush-cricket' ? 3.2 : 2.6;
  addAntennae(rig, head, [L * 0.02, L * 0.05, L * 0.06], L * feelers, 0.18, dark);
  // The wings lie folded along the back as long narrow wing cases, extending past the abdomen.
  const cases: [number, number][] = [[0, 0.06], [0.5, 0.09], [1.0, 0.06], [1.15, 0.0], [1.0, -0.06], [0.5, -0.09], [0, -0.06]];
  const wingless = spec.kind === 'predatory-bush-cricket';
  for (const side of wingless ? [] : [1, -1] as const) { const pivot = group(root, side * L * 0.03, L * 0.065, L * 0.06), mesh = new THREE.Mesh(wingGeometry(cases.map(([x, z]) => [x * L * 0.7, z * L * 0.7] as [number, number]), 1), new THREE.MeshStandardMaterial({ color: spec.body, roughness: 0.7, side: THREE.DoubleSide })); mesh.rotation.y = Math.PI / 2 * 0 + (side > 0 ? 0 : 0); mesh.rotation.x = 0; mesh.rotation.z = 0; mesh.scale.set(1, 1, 1); pivot.rotation.set(0, 0, 0); mesh.rotation.y = Math.PI / 2; mesh.position.z = 0; pivot.add(mesh); pivot.position.x = side * L * 0.035; rig.elytra.push({ pivot, side }); }
  // Short front and middle legs and long jumping hind legs with the big femur folded back.
  addLegs(rig, root, L * 0.12, L * 0.1, [L * 0.25, L * 0.1], L * 0.018, green, 1.2);
  for (const side of [1, -1] as const) {
    const hip = group(root, side * L * 0.05, L * 0.02, -L * 0.06), knee = group(hip), kneeAt = new THREE.Vector3(side * L * 0.08, L * 0.1, -L * 0.3), footAt = new THREE.Vector3(side * L * 0.1, -L * 0.14, L * 0.1);
    rod(hip, new THREE.Vector3(), kneeAt, L * 0.03, green); knee.position.copy(kneeAt); rod(knee, new THREE.Vector3(), footAt.clone().sub(kneeAt).setY(-L * 0.24).setZ(L * 0.35), L * 0.015, green, 0.4);
    rig.jumpLegs.push(hip); rig.legs.push({ hip, knee, side, index: 2, hind: true });
  }
  const flight: [number, number][] = [[0, 0.05], [0.5, 0.1], [1, 0.05], [1, -0.08], [0.5, -0.1], [0, -0.05]];
  if (!wingless) addWings(rig, root, { spec: { ...spec, kind: 'bumblebee', group: 'bee', mark: '#6a4a2a' }, pair: 1, points: flight.map(([x, z]) => [x * L * 0.8, z * L * 0.8] as [number, number]), translucent: true, at: [L * 0.05, L * 0.08, L * 0.05], open: { roll: 0.1, yaw: 0.2 }, folded: { roll: 0, yaw: 0 } }, rig.flightWings);
  for (const w of rig.flightWings) w.pivot.visible = false;
  return rig;
}

/** Builds the model of a species, drawn `spec.scale` times larger than life. */
export function buildInsect(spec: InsectSpec): InsectRig {
  const rig = spec.group === 'butterfly' ? butterfly(spec) : spec.group === 'dragonfly' || spec.group === 'damselfly' ? dragonfly(spec)
    : spec.group === 'beetle' ? beetle(spec) : spec.group === 'ladybird' ? ladybird(spec) : spec.group === 'bug' ? firebug(spec)
    : spec.group === 'grasshopper' ? cricket(spec) : bee(spec);
  rig.group.scale.setScalar(spec.scale);
  rig.group.traverse(object => { object.castShadow = false; object.receiveShadow = false; });
  return rig;
}
