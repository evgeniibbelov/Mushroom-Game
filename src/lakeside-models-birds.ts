import * as THREE from 'three';
import { blend, color, loft, smooth, st } from './animal-models';
import type { Station, Tint, V3 } from './animal-models';
import { eagleFeathers } from './eagle-model';
import type { LakesideModel, LakesideModelBuilder } from './lakeside-types';

/*
 * Land and air birds of the lake shore: grey partridge, black grouse (cock and hen), osprey and kingfisher.
 * Facing +z, y = 0 under the feet, metres at real size. Part names follow lakeside-types.ts:
 *   body > (neck > head > jaw, wingL, wingR, tail, legL > shinL > feetL, legR > shinR > feetR).
 * Wings are built open along +/-x from the shoulder (rotation.y = 0). Each wing pivot also owns a closed-wing twin (foldedL / foldedR,
 * fixed to the body, shingled feather rows on the flank) that swaps in while |wing.rotation.y| > 1.0 rad (the engine folds with ~1.45);
 * the swap runs from a probe mesh's onBeforeRender, and `wing.userData.refresh()` does the same on demand.
 * Colours and proportions were taken from Wikimedia Commons reference photographs and a Keulemans plate; no textures are shipped, everything is procedural.
 */

type Paint = (t: number, u: number, out: THREE.Color) => void;
const hasCanvas = () => typeof document !== 'undefined';
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const hash = (a: number, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

let state = 3;
const rand = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };

// --- Materials -----------------------------------------------------------------------------------------------------------------

let scaleMap: THREE.CanvasTexture | undefined | null = null;
/** Overlapping body feathers: rounded tips pointing rearwards, a faint shaft, a darker rim. Multiplies the vertex colours. */
function scales(): THREE.CanvasTexture | undefined {
  if (scaleMap !== null) return scaleMap;
  scaleMap = undefined;
  if (!hasCanvas()) return scaleMap;
  const size = 256, canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!; ctx.fillStyle = '#d9d5cc'; ctx.fillRect(0, 0, size, size);
  state = 41;
  const rows = 12, cols = 8, h = size / rows, w = size / cols;
  for (let r = rows; r >= -1; r--) for (let c = -1; c <= cols; c++) {
    const cx = (c + (r & 1 ? 0.5 : 0)) * w + w / 2, cy = r * h + h * 0.4, tone = 238 + Math.floor(rand() * 18) - 8;
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.6, cy - h * 0.9); ctx.lineTo(cx - w * 0.6, cy + h * 0.1);
    ctx.quadraticCurveTo(cx - w * 0.6, cy + h * 0.78, cx, cy + h * 0.8); ctx.quadraticCurveTo(cx + w * 0.6, cy + h * 0.78, cx + w * 0.6, cy + h * 0.1);
    ctx.lineTo(cx + w * 0.6, cy - h * 0.9); ctx.closePath();
    const g = ctx.createLinearGradient(0, cy - h * 0.8, 0, cy + h * 0.8);
    g.addColorStop(0, `rgb(${tone - 16},${tone - 16},${tone - 18})`); g.addColorStop(0.5, `rgb(${tone},${tone},${tone - 2})`); g.addColorStop(0.9, `rgb(${tone + 8},${tone + 7},${tone + 5})`); g.addColorStop(1, `rgb(${tone - 22},${tone - 24},${tone - 26})`);
    ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = 'rgba(30,24,18,0.14)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,250,0.22)'; ctx.beginPath(); ctx.moveTo(cx, cy - h * 0.3); ctx.lineTo(cx, cy + h * 0.6); ctx.stroke();
  }
  for (let i = 0; i < 1400; i++) {
    const x = rand() * size, y = rand() * size;
    ctx.strokeStyle = rand() > 0.5 ? `rgba(30,24,18,${rand() * 0.1})` : `rgba(255,255,250,${rand() * 0.12})`; ctx.lineWidth = 0.6;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (rand() - 0.5) * 2, y + 3 + rand() * 5); ctx.stroke();
  }
  scaleMap = new THREE.CanvasTexture(ctx.canvas); scaleMap.colorSpace = THREE.SRGBColorSpace; scaleMap.wrapS = scaleMap.wrapT = THREE.RepeatWrapping; scaleMap.anisotropy = 4;
  return scaleMap;
}

const cache = new Map<string, THREE.MeshStandardMaterial>();
/** Body plumage: vertex colours carry the pattern, the scale texture the feather structure. */
function plumage(roughness = 0.85, metalness = 0, bump = 0.8, glow = 0): THREE.MeshStandardMaterial {
  const key = `plumage:${roughness}:${metalness}:${bump}:${glow}`;
  let m = cache.get(key);
  if (!m) { const map = scales(); m = new THREE.MeshStandardMaterial({ vertexColors: true, bumpScale: bump, roughness, metalness, emissive: '#3a3935', emissiveIntensity: glow }); if (map) { m.map = map; m.bumpMap = map; } cache.set(key, m); }
  return m;
}
function matte(hex: string, roughness = 0.6, metalness = 0): THREE.MeshStandardMaterial {
  const key = `${hex}:${roughness}:${metalness}`;
  let m = cache.get(key);
  if (!m) { m = new THREE.MeshStandardMaterial({ color: hex, roughness, metalness }); cache.set(key, m); }
  return m;
}
/** Flight-feather sheet. `front` / `back` render one face each so the upper and under sides carry different plumage. */
function blade(face: 'front' | 'back' | 'double', under = false): THREE.MeshStandardMaterial {
  const key = `blade:${face}:${under}`;
  let m = cache.get(key);
  if (!m) {
    m = eagleFeathers().clone(); m.side = face === 'front' ? THREE.FrontSide : face === 'back' ? THREE.BackSide : THREE.DoubleSide;
    m.emissive.set(under ? '#4a4741' : '#0a0a0b'); m.emissiveIntensity = under ? 0.8 : 0.4; m.roughness = 0.72; cache.set(key, m);
  }
  return m;
}

function put(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, shadow = true): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material); mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.frustumCulled = false; parent.add(mesh); return mesh;
}
function node(parent: THREE.Object3D, name: string, x = 0, y = 0, z = 0): THREE.Group {
  const g = new THREE.Group(); g.name = name; g.position.set(x, y, z); parent.add(g); return g;
}
function ball(parent: THREE.Object3D, p: V3, s: V3, material: THREE.Material, shadow = false): THREE.Mesh {
  const mesh = put(parent, new THREE.SphereGeometry(1, 16, 12), material, shadow); mesh.position.set(...p); mesh.scale.set(...s); return mesh;
}
const gloss = (hex: string) => matte(hex, 0.14);

/** A lifelike eye: bare-skin ring, coloured iris, black pupil that looks outward and a catch-light. */
function eye(parent: THREE.Object3D, side: number, p: V3, r: number, iris: string, ring?: string, ringScale = 1.3): void {
  const [x, y, z] = p, dir = new THREE.Vector3(side, 0.08, 0.38).normalize();
  if (ring) ball(parent, [x - side * r * 0.05, y, z], [r * ringScale * 0.82, r * ringScale, r * ringScale], matte(ring, 0.5));
  ball(parent, [x, y, z], [r * 0.85, r, r], gloss(iris));
  ball(parent, [x + dir.x * r * 0.74, y + dir.y * r * 0.74, z + dir.z * r * 0.74], [r * 0.5, r * 0.56, r * 0.5], gloss('#030303'));
  const light = ball(parent, [x + side * r * 0.62, y + r * 0.52, z + r * 0.5], [r * 0.2, r * 0.2, r * 0.2], new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  light.castShadow = false;
}

function rod(parent: THREE.Object3D, points: V3[], radii: number[], material: THREE.Material, radial = 8): THREE.Mesh {
  return put(parent, loft(points.map((p, i) => st(...p, radii[i])), { radial, steps: 4, capStart: 0.6, capEnd: 0.6 }), material);
}

// --- Feathers ------------------------------------------------------------------------------------------------------------------

interface FeatherSpec { length: number; width: number; curl?: number; narrowing?: number; /** Fraction of the length over which the tip rounds off (0.1 pointed .. 0.3 broad and round). */ round?: number }

/** A feather vane lying along -z from the quill, bending up toward the tip, with a rounded or pointed end and a slightly cupped vane. */
function vane(spec: FeatherSpec, paint: Paint): THREE.BufferGeometry {
  const rows = 10, cols = 5, positions: number[] = [], uvs: number[] = [], colors: number[] = [], indices: number[] = [], tint = new THREE.Color();
  const tipLength = spec.round ?? 0.2;
  for (let row = 0; row <= rows; row++) {
    const t = row / rows, k = Math.max(0, (t - (1 - tipLength)) / tipLength), tip = k <= 0 ? 1 : Math.max(0, 1 - k ** 2.6) ** 0.45;
    const half = spec.width / 2 * (0.45 + 0.55 * smooth(t, 0, 0.18)) * Math.max(tip, 0.02) * (1 - (spec.narrowing ?? 0) * smooth(t, 0.35, 0.95));
    const lift = (spec.curl ?? 0.05) * t * t * spec.length;
    for (let c = 0; c < cols; c++) {
      const u = c / (cols - 1), x = (u - 0.5) * 2 * half, cup = (1 - Math.abs(u - 0.5) * 2) * 0.0035 * Math.min(1, spec.width / 0.03);
      positions.push(x, lift + cup, -t * spec.length); uvs.push(u, t * spec.length / 0.22);
      paint(t, u, tint.setRGB(1, 1, 1)); colors.push(tint.r, tint.g, tint.b);
    }
    if (row < rows) for (let c = 0; c < cols - 1; c++) { const a = row * cols + c, b = a + cols; indices.push(a, a + 1, b, a + 1, b + 1, b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)); g.setIndex(indices); g.computeVertexNormals();
  return g;
}
interface PaintPair { top: Paint; bottom: Paint }

/** One feather with different plumage above and below: the same blade drawn twice, one face each. */
function featherPair(parent: THREE.Object3D, spec: FeatherSpec, paint: PaintPair): THREE.Mesh[] {
  const a = vane(spec, paint.top), b = vane(spec, paint.bottom);
  const faceUp = a.getAttribute('normal').getY(4) >= 0;
  return [put(parent, a, blade(faceUp ? 'front' : 'back')), put(parent, b, blade(faceUp ? 'back' : 'front', true))];
}

/** Smooth ribbon along a path (tail streamers): `widths` per point, `paint(t, u)` for colour, vane lying roughly in the horizontal plane. */
function ribbon(points: V3[], widths: number[], paint: Paint, cup = 0.004): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), n = 16;
  const positions: number[] = [], colors: number[] = [], uvs: number[] = [], indices: number[] = [], tint = new THREE.Color();
  const up = new THREE.Vector3(0, 1, 0);
  const wAt = (t: number) => { const f = t * (widths.length - 1), i = Math.min(widths.length - 2, Math.floor(f)); return lerp(widths[i], widths[i + 1], f - i); };
  for (let i = 0; i <= n; i++) {
    const t = i / n, p = curve.getPoint(t), tan = curve.getTangent(t), w = new THREE.Vector3().crossVectors(up, tan).normalize(), half = wAt(t) / 2;
    for (let c = 0; c < 3; c++) {
      const u = c / 2, at = p.clone().addScaledVector(w, (u - 0.5) * 2 * half); at.y += cup * Math.abs(u - 0.5) * 2 - cup * 0.5 + (c === 1 ? 0.002 : 0);
      positions.push(at.x, at.y, at.z); uvs.push(u, t * 1.4);
      paint(t, u, tint.setRGB(1, 1, 1)); colors.push(tint.r, tint.g, tint.b);
    }
    if (i < n) for (let c = 0; c < 2; c++) { const a = i * 3 + c, b = a + 3; indices.push(a, a + 1, b, a + 1, b + 1, b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)); g.setIndex(indices); g.computeVertexNormals();
  return g;
}

// --- Wings ---------------------------------------------------------------------------------------------------------------------

interface WingDesign {
  /** Shoulder pivot for the left (+x) wing, in the standing frame (y = 0 at the feet). */
  shoulder: V3;
  /** Wrist relative to the shoulder, and the wingtip relative to the wrist (x outward, y up, z forward). */
  wrist: V3; tip: V3;
  /** Depth of the covert shell (m) at shoulder, wrist and tip, and its thickness. */
  chord: [number, number, number]; thick: number;
  shell: Tint;
  secondaries: { count: number; len: [number, number]; width: number; paint: PaintPair; curl?: number };
  primaries: { count: number; len: [number, number, number]; width: number; fan: [number, number]; paint: PaintPair; narrowing?: number; curl?: number };
  /** Covert rows laid over the flight-feather bases: feather length as a fraction of the secondary length, per row. */
  coverts: { rows: { len: number; paint: PaintPair; width?: number }[] };
  /** Folded wing laid on the flank: torso cross-sections [z, y, rx, ry] (rump to chest), shoulder z, and folded length shoulder to wingtip. */
  fold: { torso: [number, number, number, number][]; zs: number; length: number };
}

/** The torso cross-section at z (linear between the given stations). */
function section(table: [number, number, number, number][], z: number): { y: number; rx: number; ry: number } {
  let i = 0;
  while (i < table.length - 2 && z > table[i + 1][0]) i++;
  const [z0, y0, a0, b0] = table[i], [z1, y1, a1, b1] = table[i + 1], k = clamp((z - z0) / (z1 - z0), 0, 1);
  return { y: lerp(y0, y1, k), rx: lerp(a0, a1, k), ry: lerp(b0, b1, k) };
}

/**
 * A closed wing as it really sits: shingled rows of feathers following the flank (scapulars on top, then coverts, secondaries and the long
 * primaries lowest, their tips reaching the tail). Built in the body frame, shown only while the wing pivot is folded.
 */
function buildFolded(parent: THREE.Object3D, side: number, d: WingDesign): THREE.Group {
  const group = node(parent, side > 0 ? 'foldedL' : 'foldedR'); group.scale.x = side; group.visible = false;
  const { torso, zs, length: L } = d.fold, ref = section(torso, zs), radius = (ref.rx + ref.ry) / 2;
  const dbl = blade('double'), pos = new THREE.Vector3(), prev = new THREE.Vector3(), nor = new THREE.Vector3(), tan = new THREE.Vector3();
  const at = (z: number, phi: number, out: THREE.Vector3, lift: number) => {
    const c = section(torso, z); out.set(Math.sin(phi) * (c.rx + lift), c.y + Math.cos(phi) * (c.ry + lift), z);
  };
  interface Row { phi: number; z0: number; z1: number; n: number; tip0: number; tip1: number; width: number; lift: number; paint: Paint; round?: number; narrowing?: number }
  const [greater, lesser] = d.coverts.rows;
  const rows: Row[] = [
    { phi: 0.36, z0: zs - 0.02 * L, z1: zs - 0.5 * L, n: 8, tip0: zs - 0.5 * L, tip1: zs - 0.78 * L, width: radius * 0.36, lift: 0.006, paint: lesser.paint.top },
    { phi: 0.62, z0: zs + 0.01, z1: zs - 0.3 * L, n: 8, tip0: zs - 0.36 * L, tip1: zs - 0.6 * L, width: radius * 0.32, lift: 0.0045, paint: greater.paint.top },
    { phi: 0.8, z0: zs - 0.03 * L, z1: zs - 0.4 * L, n: 9, tip0: zs - 0.62 * L, tip1: zs - 0.86 * L, width: radius * 0.32, lift: 0.0035, paint: d.secondaries.paint.top },
    { phi: 1.05, z0: zs + 0.03 * L, z1: zs - 0.12 * L, n: 6, tip0: zs - 0.22 * L, tip1: zs - 0.36 * L, width: radius * 0.3, lift: 0.0045, paint: lesser.paint.top },
    { phi: 1.13, z0: zs - 0.1 * L, z1: zs - 0.42 * L, n: 10, tip0: zs - L, tip1: zs - 0.86 * L, width: radius * 0.3, lift: 0.0022, paint: d.primaries.paint.top, narrowing: 0.2 },
  ];
  rows.forEach((row, r) => {
    for (let i = 0; i < row.n; i++) {
      const u = i / (row.n - 1), z = lerp(row.z0, row.z1, u), tip = lerp(row.tip0, row.tip1, u), jitter = (hash(i * 3.1 + r) - 0.5) * 0.08, phi = row.phi + jitter;
      const lift = row.lift + i * 0.0005;
      at(z, phi, pos, lift); at(z - 0.012, phi, prev, lift);
      tan.copy(prev).sub(pos).normalize();
      const c = section(torso, z); nor.set(Math.sin(phi) / (c.rx + lift), Math.cos(phi) / (c.ry + lift), 0).normalize();
      nor.addScaledVector(tan, -nor.dot(tan)).normalize();
      const zAxis = tan.clone().negate(), xAxis = new THREE.Vector3().crossVectors(nor, zAxis).normalize();
      const g = new THREE.Group(); g.position.copy(pos); g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, nor, zAxis)); group.add(g);
      put(g, vane({ length: Math.max(0.02, (z - tip) * 1.04), width: row.width * (1 + 0.15 * hash(i + r * 9)), curl: -0.02, narrowing: row.narrowing ?? 0.1, round: 0.18 }, row.paint), dbl);
    }
  });
  return group;
}

/** Builds an open wing (+x authored, mirrored for the right) with covert shell and layered flight feathers, plus the closed-wing twin. */
function buildWing(parent: THREE.Object3D, side: number, d: WingDesign): THREE.Group {
  const pivot = node(parent, side > 0 ? 'wingL' : 'wingR', side * d.shoulder[0], d.shoulder[1], d.shoulder[2]);
  const mirror = node(pivot, 'mirror'); mirror.scale.x = side;
  const roll = mirror;
  const W = new THREE.Vector3(...d.wrist), T = W.clone().add(new THREE.Vector3(...d.tip));
  const edge = (s: number) => s <= 1 ? W.clone().multiplyScalar(s) : W.clone().lerp(T, s - 1);
  const chordAt = (s: number) => s <= 1 ? lerp(d.chord[0], d.chord[1], s) : lerp(d.chord[1], d.chord[2], s - 1);
  const marks = [0, 0.5, 1, 1.5, 2], taper = [1, 0.92, 0.75, 0.5, 0.18];
  put(roll, loft(marks.map((s, i) => { const p = edge(s), c = chordAt(s); return st(p.x, p.y, p.z - c / 2, c / 2, d.thick * taper[i]); }), {
    side: [0, 0, 1], radial: 14, steps: 6, capStart: 0.6, capEnd: 0.6, color: '#ffffff', tint: d.shell, uvScale: Math.max(0.05, d.chord[0] * 0.55),
  }), plumage(0.85, 0, 0.6));

  const sec = d.secondaries, pri = d.primaries;
  const addFeather = (x: number, y: number, z: number, spec: FeatherSpec, paint: PaintPair, a0: number, bow0 = 0): void => {
    const g = new THREE.Group(); g.rotation.order = 'YXZ'; g.position.set(x, y, z); g.rotation.set(bow0, -a0, 0); roll.add(g);
    featherPair(g, spec, paint);
  };
  // Secondaries along the arm, tucked under the shell's trailing edge.
  for (let i = 0; i < sec.count; i++) {
    const u = sec.count > 1 ? i / (sec.count - 1) : 0, s = 0.1 + u * 0.88, p = edge(s), c = chordAt(s);
    addFeather(p.x, p.y - 0.002, p.z - c * 0.62, { length: lerp(sec.len[0], sec.len[1], u), width: sec.width, curl: sec.curl ?? 0.04, narrowing: 0.12, round: 0.14 }, sec.paint, 0.02 + u * 0.08, 0.02);
  }
  // Primaries from the hand: inner ones nearly straight back, outer ones angled out like fingers, the longest toward the middle.
  for (let j = 0; j < pri.count; j++) {
    const u = pri.count > 1 ? j / (pri.count - 1) : 0, s = 1.06 + u * 0.82, p = edge(s), c = chordAt(s);
    const peak = Math.sin(Math.min(1, (u + 0.1) / 0.85) * Math.PI * 0.5), len = lerp(pri.len[0], pri.len[1], peak) * (1 - (1 - pri.len[2]) * smooth(u, 0.78, 1));
    addFeather(p.x, p.y - 0.001, p.z - c * 0.55, { length: len, width: pri.width * (1 - 0.2 * u), curl: pri.curl ?? 0.05, narrowing: pri.narrowing ?? 0.25, round: 0.2 }, pri.paint, lerp(pri.fan[0], pri.fan[1], u), 0.03 + u * 0.03);
  }
  // Covert rows over the bases: greater coverts first, each row shorter, slightly higher, further forward.
  d.coverts.rows.forEach((row, r) => {
    const count = sec.count + Math.round(pri.count * 0.7);
    for (let i = 0; i < count; i++) {
      const arm = i < sec.count, s = arm ? 0.1 + (i / Math.max(1, sec.count - 1)) * 0.88 : 1.06 + ((i - sec.count) / Math.max(1, count - sec.count - 1)) * 0.7;
      const p = edge(s), c = chordAt(s), tilt = arm ? 0.02 + (i / Math.max(1, sec.count - 1)) * 0.08 : lerp(pri.fan[0], pri.fan[1], clamp((s - 1.06) / 0.82, 0, 1)) * 0.95;
      const len = row.len * sec.len[0] * (arm ? 1 : 0.9);
      addFeather(p.x, p.y + 0.002 + 0.0025 * (r + 1), p.z - c * (0.45 - r * 0.17), { length: len, width: (row.width ?? sec.width) * 1.05, curl: 0.04, narrowing: 0.2, round: 0.16 }, row.paint, tilt, 0.03);
    }
  });

  // Closed-wing twin, fixed to the body: swaps in while the engine has the pivot yawed back (~1.45 rad).
  const folded = buildFolded(parent, side, d);
  const probe = put(pivot, new THREE.SphereGeometry(0.0004, 4, 3), matte('#222', 1), false);
  let closed = false;
  const refresh = () => {
    const now = Math.abs(pivot.rotation.y) > 1.0;
    if (now === closed) return;
    closed = now; folded.visible = now; mirror.visible = !now;
  };
  refresh();
  probe.onBeforeRender = () => refresh();
  pivot.userData.refresh = refresh;
  return pivot;
}

// --- Legs ----------------------------------------------------------------------------------------------------------------------

interface LegDesign {
  hip: V3; ankleY: number; tibia: { r: [number, number]; color: string; belly?: string; tint?: Tint; fwd?: number };
  tarsus: { r: number; material: THREE.Material; length?: number; feathered?: { color: string; tint?: Tint } };
  toe: { len: [number, number, number]; r: number; material: THREE.Material; claw: { len: number; r: number; material: THREE.Material }; spread: number; zygodactyl?: boolean };
}
/** legL > shinL (ankle) > feetL (toes on the ground). Tibia is feathered, tarsus bare or feathered. */
function buildLegs(parent: THREE.Object3D, d: LegDesign, mat: THREE.Material): void {
  for (const side of [1, -1]) {
    const tag = side > 0 ? 'L' : 'R', leg = node(parent, `leg${tag}`, side * d.hip[0], d.hip[1], d.hip[2]);
    const toeR = d.toe.r, drop = d.hip[1] - d.ankleY, fwd = d.tibia.fwd ?? 0.01;
    put(leg, loft([st(0, 0.0, -0.004, d.tibia.r[0]), st(0, -drop * 0.45, fwd * 0.2, d.tibia.r[0] * 0.92), st(0, -drop, fwd, d.tibia.r[1])], { radial: 12, steps: 5, capStart: 0.9, capEnd: 0.6, color: d.tibia.color, belly: d.tibia.belly ?? d.tibia.color, tint: d.tibia.tint, uvScale: 0.08 }), mat);
    const shin = node(leg, `shin${tag}`, 0, -drop, fwd), len = d.ankleY - toeR, r = d.tarsus.r;
    if (d.tarsus.feathered) put(shin, loft([st(0, 0, 0, r * 1.25, r * 1.2), st(0, -len * 0.5, 0.003, r * 1.1, r * 1.05), st(0, -len, 0.006, r * 1.0, r * 0.95)], { radial: 10, steps: 4, capEnd: 0.5, color: d.tarsus.feathered.color, tint: d.tarsus.feathered.tint, uvScale: 0.06 }), mat);
    else { rod(shin, [[0, 0, 0], [0, -len * 0.5, 0.003], [0, -len, 0.006]], [r, r * 0.82, r * 0.78], d.tarsus.material, 8); ball(shin, [0, 0, 0], [r * 1.5, r * 1.5, r * 1.5], d.tarsus.material, true); }
    const feet = node(shin, `feet${tag}`, 0, -len, 0.006);
    const toes: [number, number, boolean][] = d.toe.zygodactyl
      ? [[d.toe.spread, d.toe.len[1], false], [-d.toe.spread * 0.4, d.toe.len[0], false], [Math.PI - 0.5, d.toe.len[2], true], [Math.PI + 0.45, d.toe.len[2] * 0.9, true]]
      : [[0, d.toe.len[0], false], [d.toe.spread, d.toe.len[1], false], [-d.toe.spread, d.toe.len[1], false], [Math.PI, d.toe.len[2], true]];
    for (const [yaw, length, hind] of toes) {
      const toe = node(feet, 'toe'); toe.rotation.y = side * yaw;
      const base = hind ? 1.15 : 1;
      put(toe, loft([st(0, 0, 0, toeR * 1.25 * base, toeR), st(0, -0.001, length * 0.35, toeR * 1.05, toeR * 0.92), st(0, -0.002, length * 0.7, toeR * 0.88, toeR * 0.8), st(0, -0.004, length, toeR * 0.75, toeR * 0.72)], { radial: 8, steps: 4, capStart: 0.7, capEnd: 0.5 }), d.toe.material);
      const c = d.toe.claw;
      put(toe, loft([st(0, -0.003, length, c.r, c.r * 1.05), st(0, -c.len * 0.3, length + c.len * 0.5, c.r * 0.75, c.r * 0.8), st(0, -c.len * 0.85, length + c.len * 0.78, c.r * 0.38, c.r * 0.4), st(0, -c.len * 1.2, length + c.len * 0.74, c.r * 0.04, c.r * 0.04)], { radial: 6, steps: 4, capEnd: 0.2 }), c.material);
    }
  }
}

// --- Common frame --------------------------------------------------------------------------------------------------------------

/** `body` sits at the centre of mass; everything else hangs from `base`, which cancels that offset so parts are authored in standing coordinates. */
function frame(cy: number, drop = 0) {
  const group = new THREE.Group(), body = node(group, 'body', 0, cy, 0), base = node(body, 'base', 0, -cy - drop, 0), legs = node(base, 'legs', 0, drop, 0);
  return { group, body, base, legs };
}
function neckOf(base: THREE.Object3D, at: V3, stations: Station[], tint: Tint, top: string, belly: string, mat: THREE.Material, uvScale: number): THREE.Group {
  const neck = node(base, 'neck', ...at);
  put(neck, loft(stations, { radial: 14, steps: 5, side: [1, 0, 0], capStart: 0.3, color: top, belly, tint, uvScale }), mat);
  return neck;
}
const model = (group: THREE.Group, height: number, length: number): LakesideModel => {
  group.traverse(o => { if (o instanceof THREE.Mesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { group, height, length };
};

/** Fan of tail feathers rooted at the pivot origin. `rows` give each feather's length / width / paint; angle spreads from -spread to +spread. */
function fanTail(parent: THREE.Object3D, p: V3, n: number, length: (k: number) => number, width: number, spread: number, paint: (i: number, n: number) => PaintPair, pitch: number, curl = 0.03): THREE.Group {
  const tail = node(parent, 'tail', ...p);
  for (let i = 0; i < n; i++) {
    const k = n > 1 ? i / (n - 1) * 2 - 1 : 0, g = new THREE.Group(); g.rotation.order = 'YXZ'; g.rotation.set(pitch + Math.abs(k) * 0.02, k * spread, 0); g.position.y = -0.0015 * Math.abs(k) + 0.0006 * (i % 2); tail.add(g);
    featherPair(g, { length: length(k), width, curl, narrowing: 0.1, round: 0.22 }, paint(i, n));
  }
  return tail;
}

const simple = (hex: string, variation = 0): Paint => { const c = color(hex); return (t, u, out) => { out.copy(c); if (variation) out.multiplyScalar(1 - variation * Math.abs(u - 0.5)); }; };
const pair = (top: Paint, bottom: Paint): PaintPair => ({ top, bottom });

// ================================================================================================================================
// Grey partridge
// ================================================================================================================================

export const buildPartridge: LakesideModelBuilder = () => {
  const { group, body, base } = frame(0.12);
  const mat = plumage(0.9);
  const orange = color('#c4803c'), grey = color('#8d918e'), brown = color('#86704d'), cream = color('#d8cfb3'), rufous = color('#9e4a24'), chest = color('#5a2b1b'), buff = color('#d6c496');
  const torsoTint: Tint = (t, n, out) => {
    out.multiplyScalar(0.94 + 0.12 * hash(Math.floor(t * 40), Math.floor(n.x * 8 + 8)));
    blend(out, grey, smooth(0.35 - n.y, -0.2, 0.9) * smooth(t, 0.25, 0.6));
    blend(out, cream, smooth(-n.y, 0.55, 0.92) * smooth(t, 0.1, 0.25));
    const side = smooth(Math.abs(n.x), 0.45, 0.8) * smooth(Math.abs(n.y + 0.15), 0.6, 0.2), span = smooth(t, 0.12, 0.26) * smooth(t, 0.7, 0.55);
    blend(out, color('#94502c'), smooth(Math.sin(t * 95 + n.y * 3), 0.45, 0.85) * side * span * (0.55 + 0.4 * hash(Math.floor(t * 95 / 6.28))));
    blend(out, chest, smooth(-n.y, 0.55, 0.88) * smooth(t, 0.4, 0.5) * smooth(t, 0.86, 0.7) * (1 - 0.6 * smooth(0.2, 0.0, Math.abs(n.x))) * 0.95);
    blend(out, buff, smooth(Math.sin(t * 90 + n.x * 5), 0.6, 0.9) * smooth(n.y, 0.4, 0.9) * 0.3);
  };
  put(base, loft([
    st(0, 0.108, -0.125, 0.02, 0.022), st(0, 0.113, -0.085, 0.05, 0.055), st(0, 0.118, -0.025, 0.066, 0.07), st(0, 0.121, 0.035, 0.066, 0.073), st(0, 0.126, 0.082, 0.05, 0.062), st(0, 0.124, 0.097, 0.026, 0.036), st(0, 0.12, 0.104, 0.006, 0.008),
  ], { radial: 18, steps: 6, shear: true, capStart: 0.8, capEnd: 0.5, color: brown, belly: cream, tint: torsoTint, uvScale: 0.034 }), mat);
  const neckTint: Tint = (t, n, out) => {
    blend(out, orange, smooth(t, 0.3, 0.85) * smooth(n.z, -0.35, 0.5) * 0.9);
    blend(out, grey, smooth(0.5 - t, 0, 0.5) * 0.5);
  };
  const neck = neckOf(base, [0, 0.15, 0.078], [st(0, 0, 0, 0.034, 0.038), st(0, 0.03, 0.014, 0.027, 0.03), st(0, 0.058, 0.03, 0.023, 0.026)], neckTint, '#8d8f86', '#b78e66', mat, 0.035);
  const head = node(neck, 'head', 0, 0.058, 0.03);
  const headTint: Tint = (t, n, out) => {
    blend(out, color('#8c7a5b'), smooth(n.y, 0.3, 0.85) * smooth(t, 0.7, 0.2) * 0.9);
    blend(out, color('#a49a82'), smooth(0.28 - t, 0, 0.28) * 0.7);
    blend(out, color('#d79a52'), smooth(0.6 - Math.abs(n.y + 0.1), 0, 0.5) * smooth(t, 0.35, 0.6) * 0.35);
  };
  put(head, loft([st(0, 0.0, -0.012, 0.02, 0.021), st(0, 0.004, 0.01, 0.0225, 0.0225), st(0, 0.0, 0.03, 0.0175, 0.0195), st(0, -0.004, 0.045, 0.011, 0.0125)], { radial: 14, steps: 5, shear: true, capStart: 0.8, capEnd: 0.5, color: '#bf8340', belly: '#c98d48', tint: headTint, uvScale: 0.02 }), mat);
  const horn = matte('#9fa088', 0.38), dark = matte('#2a2a26', 0.4);
  put(head, loft([st(0, -0.004, 0.041, 0.0095, 0.0105), st(0, -0.006, 0.054, 0.0065, 0.0075), st(0, -0.01, 0.068, 0.0015, 0.0035)], { radial: 10, steps: 4, capStart: 0.5, capEnd: 0.4 }), horn);
  const jaw = node(head, 'jaw', 0, -0.012, 0.028);
  put(jaw, loft([st(0, 0, 0, 0.0078, 0.004), st(0, -0.0015, 0.016, 0.0055, 0.0035), st(0, -0.003, 0.03, 0.0012, 0.0016)], { radial: 8, steps: 3, capEnd: 0.4 }), horn);
  for (const s of [-1, 1]) {
    eye(head, s, [s * 0.0165, 0.006, 0.017], 0.0058, '#3a2010', '#3a2a1c', 1.2);
    ball(head, [s * 0.0185, 0.004, 0.007], [0.0022, 0.0045, 0.006], matte('#b5503a', 0.6));
    ball(head, [s * 0.0045, -0.0045, 0.06], [0.0014, 0.001, 0.003], dark);
  }
  const legMat = matte('#a79d78', 0.55);
  buildLegs(base, {
    hip: [0.034, 0.088, -0.01], ankleY: 0.04, tibia: { r: [0.021, 0.009], color: '#d1c7a8', tint: (t, n, out) => { blend(out, color('#8f9390'), smooth(1 - t, 0.3, 0.8) * 0.4); } },
    tarsus: { r: 0.0055, material: legMat }, toe: { len: [0.03, 0.024, 0.012], r: 0.0042, material: legMat, claw: { len: 0.009, r: 0.0028, material: matte('#6e6a58', 0.5) }, spread: 0.45 },
  }, mat);
  const tailPaint = (i: number, n: number): PaintPair => {
    const mid = Math.abs(i - (n - 1) / 2) / ((n - 1) / 2), c = color('#a64e25'), dull = color('#76593a');
    const top: Paint = (t, u, out) => { out.copy(c).lerp(dull, 1 - mid * 1.1 > 0.5 ? smooth(1 - mid, 0.4, 1) * 0.8 : 0); blend(out, color('#caa66b'), smooth(t, 0.9, 1) * 0.6); blend(out, color('#4a2a18'), smooth(Math.abs(u - 0.5), 0.3, 0.5) * 0.3); };
    return pair(top, (t, u, out) => { out.copy(c).lerp(color('#c9a47a'), 0.35); });
  };
  const tail = fanTail(base, [0, 0.118, -0.125], 12, k => 0.085 - Math.abs(k) * 0.012, 0.03, 0.32, tailPaint, -0.2);
  const wingTop = (base0: string): Paint => { const c = color(base0); return (t, u, out) => { out.copy(c); blend(out, color('#d7c59a'), smooth(Math.abs(u - 0.5), 0.3, 0.5) * 0.55 + (Math.sin(t * 34 + u * 4) > 0.82 ? 0.3 : 0)); blend(out, color('#a85a30'), (Math.sin(t * 28) > 0.7 ? 0.35 : 0) * smooth(t, 0.1, 0.4)); }; };
  const wingBottom = simple('#b3ab97', 0.2);
  const covertPaint = pair((t, u, out) => { out.copy(color('#80684a')); blend(out, color('#e0cfa0'), smooth(Math.abs(u - 0.5), 0.22, 0.12) * 0.0 + (1 - smooth(Math.abs(u - 0.5), 0, 0.12)) * smooth(t, 0.2, 0.6) * 0.85); blend(out, color('#a24f28'), smooth(t, 0.25, 0.5) * smooth(Math.abs(u - 0.5), 0.1, 0.3) * 0.5); }, simple('#b9b09b', 0.2));
  const design: WingDesign = {
    shoulder: [0.067, 0.14, 0.04], wrist: [0.075, 0.008, 0.012], tip: [0.115, -0.012, -0.03], chord: [0.095, 0.085, 0.045], thick: 0.014,
    shell: (t, n, out) => { out.set(n.y > 0 ? '#7b6445' : '#c0b8a2'); blend(out, color('#d9c79d'), (Math.sin(t * 50) > 0.6 ? 0.3 : 0) * smooth(n.y, 0, 0.7)); },
    secondaries: { count: 9, len: [0.095, 0.105], width: 0.026, paint: pair(wingTop('#6c5639'), wingBottom) },
    primaries: { count: 9, len: [0.1, 0.125, 0.8], width: 0.022, fan: [0.25, 0.8], paint: pair(wingTop('#5b4a35'), wingBottom), narrowing: 0.25 },
    coverts: { rows: [{ len: 0.62, paint: covertPaint }, { len: 0.42, paint: covertPaint }, { len: 0.28, paint: covertPaint }] },
    fold: { torso: [[-0.125, 0.108, 0.02, 0.022], [-0.085, 0.113, 0.05, 0.055], [-0.025, 0.118, 0.066, 0.07], [0.035, 0.121, 0.066, 0.073], [0.082, 0.126, 0.05, 0.062]], zs: 0.045, length: 0.15 },
  };
  buildWing(base, 1, design); buildWing(base, -1, design);
  void tail; void body;
  return model(group, 0.24, 0.31);
};

// ================================================================================================================================
// Black grouse: cock and hen
// ================================================================================================================================

function grouse(cock: boolean): LakesideModel {
  const k = cock ? 1 : 0.8, cy = 0.17 * k;
  const { group, base } = frame(cy);
  const mat = cock ? plumage(0.42, 0.12, 0.7) : plumage(0.88);
  const navy = color('#070b1c'), sheen = color('#1d3c82'), violet = color('#2a2670'), ink = color('#05060b');
  const rust = color('#a06a35'), rustHen = color('#8f6d49'), bar = color('#2a1d12'), pale = color('#c8bba0'), grey = color('#8b8372'), gold = color('#c79a52');
  const torsoTint: Tint = cock
    ? (t, n, out) => {
      out.copy(navy); blend(out, sheen, smooth(n.y, 0.1, 0.9) * 0.45 * (0.6 + 0.4 * Math.sin(t * 18 + n.x * 9)));
      blend(out, violet, smooth(t, 0.7, 1) * smooth(n.y, -0.2, 0.7) * 0.6); blend(out, ink, smooth(-n.y, 0.4, 0.9) * 0.6);
    }
    : (t, n, out) => {
      out.copy(rustHen); const cell = hash(Math.floor(t * 46), Math.floor((n.x + 1) * 6 + (n.y + 1) * 4));
      blend(out, bar, smooth(Math.sin(t * 150 + n.x * 9 + cell * 6), 0.1, 0.9) * (0.35 + 0.5 * cell) * smooth(n.y, -0.5, 0.2));
      blend(out, gold, cell * 0.3 * smooth(n.y, 0, 0.8)); blend(out, bar, smooth(cell, 0.65, 1) * 0.5 * smooth(n.y, -0.2, 0.6));
      blend(out, pale, smooth(-n.y, 0.4, 0.9) * 0.55 * smooth(t, 0.1, 0.3)); blend(out, grey, smooth(-n.y, 0.4, 0.95) * 0.25);
    };
  put(base, loft([
    st(0, 0.146 * k, -0.18 * k, 0.03 * k, 0.03 * k), st(0, 0.156 * k, -0.125 * k, 0.074 * k, 0.074 * k), st(0, 0.172 * k, -0.035 * k, 0.092 * k, 0.093 * k), st(0, 0.188 * k, 0.055 * k, 0.09 * k, 0.098 * k), st(0, 0.205 * k, 0.115 * k, 0.07 * k, 0.086 * k), st(0, 0.21 * k, 0.14 * k, 0.034 * k, 0.05 * k), st(0, 0.205 * k, 0.15 * k, 0.006 * k, 0.01 * k),
  ], { radial: 18, steps: 6, shear: true, capStart: 0.8, capEnd: 0.5, color: cock ? '#070b1c' : '#9a6a38', belly: cock ? '#05060b' : '#bfb398', tint: torsoTint, uvScale: 0.05 * k }), mat);
  if (cock) {
    // Long white flank stripe where the wing meets the body and the white undertail coverts.
    for (const s of [-1, 1]) put(base, loft([st(s * 0.075, 0.14, -0.1, 0.016, 0.018), st(s * 0.062, 0.148, -0.16, 0.022, 0.02), st(s * 0.035, 0.148, -0.2, 0.022, 0.016)], { radial: 10, steps: 4, capStart: 0.6, capEnd: 0.6, color: '#f4f2ea' }), matte('#f1efe7', 0.9));
  }
  const neckTint: Tint = cock
    ? (t, n, out) => { out.copy(navy); blend(out, violet, smooth(t, 0.2, 0.9) * 0.5); blend(out, sheen, smooth(Math.sin(t * 20 + n.x * 6), 0.2, 0.9) * 0.3); }
    : (t, n, out) => { out.copy(rustHen); blend(out, bar, smooth(Math.sin(t * 90 + n.x * 9), 0.3, 0.9) * 0.4); blend(out, pale, smooth(n.z, 0.2, 0.9) * smooth(t, 0.55, 1) * 0.55); };
  const neck = neckOf(base, [0, 0.215 * k, 0.098 * k], [st(0, 0, 0, 0.062 * k, 0.062 * k), st(0, 0.05 * k, 0.012 * k, 0.047 * k, 0.05 * k), st(0, 0.1 * k, 0.026 * k, 0.034 * k, 0.036 * k)], neckTint, cock ? '#070b1c' : '#9a6a38', cock ? '#070b1c' : '#b8a98a', mat, 0.1 * k);
  const head = node(neck, 'head', 0, 0.1 * k, 0.026 * k);
  const headTint: Tint = cock
    ? (t, n, out) => { out.copy(navy); blend(out, violet, smooth(n.y, 0, 0.8) * 0.5); }
    : (t, n, out) => {
      out.copy(color('#8c6a3c')); blend(out, pale, smooth(-n.y, -0.2, 0.7) * smooth(t, 0.3, 0.55) * 0.85); blend(out, bar, smooth(Math.sin(t * 90 + n.x * 12), 0.5, 0.95) * 0.5 * smooth(n.y, 0, 0.6));
      blend(out, color('#e6dcc2'), smooth(0.14 - Math.abs(n.y - 0.1), 0, 0.14) * smooth(Math.abs(n.x), 0.5, 0.9) * smooth(t, 0.3, 0.45) * smooth(t, 0.85, 0.7) * 0.8);
      blend(out, color('#2a1d12'), smooth(0.1 - Math.abs(n.y + 0.2), 0, 0.1) * smooth(Math.abs(n.x), 0.6, 0.95) * smooth(t, 0.5, 0.62) * smooth(t, 0.82, 0.7) * 0.7);
    };
  const hr = 0.027 * k;
  put(head, loft([st(0, 0, -0.016 * k, hr * 0.93, hr), st(0, 0.004 * k, 0.008 * k, hr, hr * 1.02), st(0, 0, 0.03 * k, hr * 0.78, hr * 0.85), st(0, -0.004 * k, 0.047 * k, hr * 0.5, hr * 0.55)], { radial: 14, steps: 5, shear: true, capStart: 0.8, capEnd: 0.5, color: cock ? '#070b1c' : '#9a6a38', belly: cock ? '#05060b' : '#cdbf9f', tint: headTint, uvScale: 0.025 * k }), mat);
  const horn = matte(cock ? '#26241f' : '#4a4338', 0.35);
  put(head, loft([st(0, -0.002 * k, 0.046 * k, 0.0125 * k, 0.014 * k), st(0, -0.005 * k, 0.062 * k, 0.0095 * k, 0.0125 * k), st(0, -0.013 * k, 0.076 * k, 0.0014 * k, 0.004 * k)], { radial: 10, steps: 4, capStart: 0.5, capEnd: 0.4 }), horn);
  const jaw = node(head, 'jaw', 0, -0.013 * k, 0.034 * k);
  put(jaw, loft([st(0, 0, 0, 0.0105 * k, 0.005 * k), st(0, -0.002 * k, 0.016 * k, 0.0075 * k, 0.0045 * k), st(0, -0.005 * k, 0.03 * k, 0.0012 * k, 0.0018 * k)], { radial: 8, steps: 3, capEnd: 0.4 }), horn);
  for (const s of [-1, 1]) {
    eye(head, s, [s * hr * 0.86, 0.004 * k, 0.014 * k], 0.0068 * k, '#2b1a0c', cock ? '#4a1410' : '#5a4a3a', 1.2);
    ball(head, [s * 0.005 * k, -0.002 * k, 0.07 * k], [0.0015, 0.0012, 0.0035], matte('#0c0c0c', 0.4));
    if (cock) {
      // The red wattle: a ridged, scalloped comb that rises over the eye.
      const wattle = ball(head, [s * hr * 0.66, 0.0125 * k, 0.012 * k], [0.0062, 0.0052, 0.019], matte('#c4141a', 0.5)); wattle.rotation.z = -s * 0.65;
      ball(head, [s * hr * 0.5, 0.017 * k, 0.012 * k], [0.0048, 0.0042, 0.015], matte('#d81c20', 0.45)).rotation.z = -s * 0.4;
    }
  }
  const legMat = matte(cock ? '#4a4540' : '#6a6050', 0.6);
  const tibTint: Tint = (t, n, out) => { out.set(cock ? '#05060a' : '#8b6a3e'); if (!cock) blend(out, bar, smooth(Math.sin(t * 40), 0.3, 0.8) * 0.5); };
  buildLegs(base, {
    hip: [0.05 * k, 0.14 * k, -0.01], ankleY: 0.06 * k, tibia: { r: [0.044 * k, 0.026 * k], color: cock ? '#05060a' : '#8b6a3e', tint: tibTint, fwd: 0.012 },
    tarsus: { r: 0.0115 * k, material: legMat, feathered: { color: cock ? '#06070b' : '#a28458', tint: (t, n, out) => { if (!cock) blend(out, pale, 0.35); } } },
    toe: { len: [0.045 * k, 0.036 * k, 0.02 * k], r: 0.0062 * k, material: legMat, claw: { len: 0.013 * k, r: 0.0042 * k, material: matte('#3a352e', 0.5) }, spread: 0.5 },
  }, mat);

  // Tail.
  const ty = 0.158 * k, tz = -0.16 * k;
  let tail: THREE.Group;
  if (cock) {
    const blue = (t: number, u: number, out: THREE.Color) => { out.copy(navy); blend(out, sheen, smooth(Math.abs(u - 0.5), 0.25, 0.5) * 0.7 * (0.6 + 0.4 * Math.sin(t * 40))); blend(out, color('#14234f'), smooth(t, 0.2, 0.6) * 0.4); };
    tail = fanTail(base, [0, ty, tz], 10, kk => 0.19 - Math.abs(kk) * 0.02, 0.048, 0.5, () => pair(blue, blue), -0.12, 0.05);
    for (const s of [-1, 1]) for (const [shift, reach, flare] of [[0, 1, 1], [0.012, 0.9, 0.8]] as [number, number, number][]) {
      const pts: V3[] = [[s * (0.02 + shift), 0.0, 0.0], [s * (0.05 + shift) * 1.1, 0.008, -0.07 * reach], [s * (0.1 * flare + shift), 0.014, -0.15 * reach], [s * (0.15 * flare + shift), 0.006, -0.225 * reach], [s * (0.19 * flare + shift), -0.016, -0.28 * reach]];
      put(tail, ribbon(pts, [0.03, 0.05, 0.062, 0.056, 0.03], (t, u, out) => { out.copy(navy); blend(out, sheen, smooth(Math.abs(u - 0.5), 0.25, 0.5) * 0.8 * (0.6 + 0.4 * Math.sin(t * 36))); blend(out, violet, smooth(t, 0.4, 0.9) * 0.3); }, 0.012), blade('double'));
    }
    // White undertail coverts, fanned beneath the tail.
    const white = (t: number, u: number, out: THREE.Color) => { out.set('#f4f2eb'); blend(out, color('#cfcdc6'), smooth(t, 0.8, 1) * 0.4); };
    for (let i = 0; i < 5; i++) {
      const kk = i / 4 * 2 - 1, g = new THREE.Group(); g.rotation.order = 'YXZ'; g.rotation.set(-0.5 - Math.abs(kk) * 0.1, kk * 0.6, 0); g.position.set(0, -0.028, 0.0); tail.add(g);
      featherPair(g, { length: 0.07 - Math.abs(kk) * 0.015, width: 0.034, curl: 0.0, narrowing: 0.1 }, pair(white, white));
    }
    put(base, loft([st(0, 0.13, -0.1, 0.026, 0.024), st(0, 0.124, -0.145, 0.034, 0.022), st(0, 0.122, -0.18, 0.026, 0.016)], { radial: 12, steps: 4, capStart: 0.6, capEnd: 0.5, color: '#f4f2ea', uvScale: 0.07 }), plumage(0.9));
  } else {
    tail = fanTail(base, [0, ty, tz], 14, kk => 0.15 + Math.abs(kk) * 0.018, 0.036, 0.45, () => {
      const top: Paint = (t, u, out) => { out.copy(rust); blend(out, bar, smooth(Math.sin(t * 52), 0.1, 0.7) * 0.85); blend(out, bar, smooth(t, 0.8, 0.95) * 0.5); blend(out, pale, smooth(t, 0.96, 1) * 0.5); };
      return pair(top, (t, u, out) => { out.copy(grey); blend(out, bar, smooth(Math.sin(t * 52), 0.2, 0.8) * 0.5); });
    }, -0.14, 0.04);
  }

  const wTop = cock
    ? (t: number, u: number, out: THREE.Color) => { out.set('#12142a'); blend(out, color('#4a3a2a'), smooth(t, 0.45, 0.9) * 0.55); blend(out, sheen, smooth(Math.abs(u - 0.5), 0.3, 0.5) * 0.35); blend(out, color('#f1efe6'), smooth(0.45 - t, 0, 0.2) * smooth(t, 0.0, 0.08) * smooth(Math.abs(u - 0.5), 0.5, 0.15) * 0.0); }
    : (t: number, u: number, out: THREE.Color) => { out.set('#6e5434'); blend(out, bar, smooth(Math.sin(t * 40 + u * 3), 0.4, 0.9) * 0.5); blend(out, pale, smooth(Math.abs(u - 0.5), 0.3, 0.5) * 0.35); };
  const wBar = cock
    ? (t: number, u: number, out: THREE.Color) => { out.set('#12142a'); blend(out, color('#f4f1e6'), smooth(0.7 - t, 0.0, 0.35) * 0.95); blend(out, color('#4a3a2a'), smooth(t, 0.7, 1) * 0.5); }
    : (t: number, u: number, out: THREE.Color) => { out.set('#715636'); blend(out, color('#e3d6b6'), smooth(0.5 - t, 0.0, 0.3) * 0.75); blend(out, bar, smooth(t, 0.6, 1) * 0.5); };
  const wUnder = cock ? simple('#bcbab4', 0.2) : simple('#aaa190', 0.2);
  const covert = cock
    ? pair((t, u, out) => { out.set('#0a0e22'); blend(out, sheen, smooth(t, 0.8, 1.0) * 0.6); blend(out, color('#f4f2e8'), smooth(t, 0.55, 0.85) * smooth(0.5, 0.3, Math.abs(u - 0.5)) * 0.95); }, simple('#e9e7df', 0.1))
    : pair((t, u, out) => { out.set('#8c6a3c'); blend(out, bar, smooth(Math.sin(t * 36 + u * 4), 0.3, 0.9) * 0.6); blend(out, color('#e8dcc0'), smooth(t, 0.7, 0.95) * 0.6); }, simple('#cdc2a8', 0.1));
  const covert2 = cock ? pair((t, u, out) => { out.set('#090c1e'); blend(out, sheen, smooth(Math.sin(t * 28 + u * 6), 0.3, 0.9) * 0.4); }, simple('#e9e7df', 0.1)) : covert;
  const wd = (kk: number): WingDesign => ({
    shoulder: [0.093 * kk, 0.212 * kk, 0.04 * kk], wrist: [0.095 * kk, 0.01, 0.014], tip: [0.14 * kk, -0.012, -0.045], chord: [0.15 * kk, 0.13 * kk, 0.07 * kk], thick: 0.02 * kk,
    shell: (t, n, out) => { if (n.y > 0) { cock ? out.set('#0a0e24') : out.set('#8a6a3c'); blend(out, cock ? sheen : bar, smooth(Math.sin(t * 40 + n.z * 5), 0.4, 0.9) * (cock ? 0.35 : 0.5)); } else out.set(cock ? '#e9e7df' : '#c9bfa6'); },
    secondaries: { count: 10, len: [0.15 * kk, 0.17 * kk], width: 0.034 * kk, paint: pair(wBar, wUnder) },
    primaries: { count: 10, len: [0.15 * kk, 0.2 * kk, 0.78], width: 0.029 * kk, fan: [0.22, 0.82], paint: pair(wTop, wUnder), narrowing: 0.22 },
    coverts: { rows: [{ len: 0.7, paint: covert }, { len: 0.46, paint: covert2 }, { len: 0.3, paint: covert2 }] },
    fold: { torso: ([[-0.18, 0.146, 0.03, 0.03], [-0.125, 0.156, 0.074, 0.074], [-0.035, 0.172, 0.092, 0.093], [0.055, 0.188, 0.09, 0.098], [0.115, 0.205, 0.07, 0.086]] as [number, number, number, number][]).map(r => r.map(v => v * kk) as [number, number, number, number]), zs: 0.045 * kk, length: 0.22 * kk },
  });
  buildWing(base, 1, wd(k)); buildWing(base, -1, wd(k));
  void tail;
  return model(group, cock ? 0.44 : 0.36, cock ? 0.56 : 0.42);
}
export const buildBlackGrouse: LakesideModelBuilder = () => grouse(true);
export const buildBlackGrouseHen: LakesideModelBuilder = () => grouse(false);

// ================================================================================================================================
// Osprey
// ================================================================================================================================

export const buildOsprey: LakesideModelBuilder = () => {
  const { group, base } = frame(0.3);
  const mat = plumage(0.86, 0, 0.9, 0.22);
  const dark = color('#3d2a1c'), brown = color('#5a4130'), white = color('#f0ede6'), streak = color('#6b5442');
  const torsoTint: Tint = (t, n, out) => {
    out.copy(dark); blend(out, brown, smooth(Math.sin(t * 55 + n.x * 8), 0.3, 0.9) * 0.25 * smooth(n.y, 0, 0.5));
    blend(out, white, smooth(0.15 - n.y, 0, 0.55) * smooth(t, 0.05, 0.12) * 0.98);
    blend(out, streak, smooth(Math.sin(t * 110 + n.x * 14), 0.3, 0.9) * smooth(t, 0.65, 0.78) * smooth(t, 0.98, 0.84) * smooth(0.1 - n.y, -0.4, 0.5) * 0.7 * smooth(Math.abs(n.x), 0.0, 0.5));
    blend(out, white, smooth(Math.abs(n.x) - 0.3, 0, 0.3) * smooth(-n.y, -0.2, 0.2) * smooth(t, 0.4, 0.1) * 0.0);
  };
  put(base, loft([
    st(0, 0.225, -0.15, 0.03, 0.03), st(0, 0.235, -0.1, 0.068, 0.07), st(0, 0.252, -0.03, 0.096, 0.095), st(0, 0.274, 0.04, 0.098, 0.1), st(0, 0.302, 0.092, 0.07, 0.085), st(0, 0.306, 0.115, 0.036, 0.05), st(0, 0.3, 0.126, 0.006, 0.01),
  ], { radial: 20, steps: 6, shear: true, capStart: 0.8, capEnd: 0.5, color: '#3d2a1c', belly: '#efece4', tint: torsoTint, uvScale: 0.06 }), mat);
  const neckTint: Tint = (t, n, out) => {
    out.copy(dark); blend(out, white, smooth(n.z, -0.1, 0.7) * smooth(t, 0.1, 0.5) * 0.95);
    blend(out, streak, smooth(Math.sin(t * 60 + n.x * 10), 0.3, 0.9) * smooth(n.z, 0.0, 0.8) * 0.55);
    blend(out, white, smooth(t, 0.6, 1) * smooth(n.x, -0.9, 0.9) * 0.3 * smooth(n.z, -0.3, 0.3));
  };
  const neck = neckOf(base, [0, 0.32, 0.082], [st(0, 0, 0, 0.066, 0.068), st(0, 0.045, 0.02, 0.053, 0.056), st(0, 0.088, 0.034, 0.04, 0.043)], neckTint, '#3d2a1c', '#f0ede6', mat, 0.1);
  const head = node(neck, 'head', 0, 0.088, 0.034);
  const headTint: Tint = (t, n, out) => {
    out.copy(white); blend(out, streak, smooth(Math.sin(t * 70 + n.x * 14), 0.3, 0.9) * smooth(n.y, 0.4, 0.8) * 0.65 * smooth(t, 0.9, 0.5));
    blend(out, color('#2a1d14'), smooth(0.34 - Math.abs(n.y - 0.16), 0, 0.14) * smooth(Math.abs(n.x), 0.3, 0.65) * smooth(t, 0.04, 0.16) * smooth(t, 0.97, 0.82) * 0.98);
    blend(out, color('#4a3526'), smooth(0.3 - t, 0, 0.3) * smooth(n.y, -0.6, 0.0) * 0.5);
  };
  put(head, loft([st(0, 0.0, -0.036, 0.04, 0.041), st(0, 0.006, -0.008, 0.046, 0.043), st(0, 0.006, 0.02, 0.041, 0.037), st(0, -0.002, 0.044, 0.026, 0.028)], { radial: 18, steps: 6, shear: true, capStart: 0.8, capEnd: 0.6, color: '#f0ede6', belly: '#f0ede6', tint: headTint, uvScale: 0.035 }), mat);
  // Crest of long nape feathers.
  for (let i = 0; i < 5; i++) {
    const g = new THREE.Group(); g.position.set((i - 2) * 0.009, 0.026, -0.034); g.rotation.set(0.6, (i - 2) * 0.14, 0); head.add(g);
    put(g, vane({ length: 0.05 - Math.abs(i - 2) * 0.006, width: 0.012, curl: 0.2, narrowing: 0.4, round: 0.1 }, (t, u, out) => { out.copy(white).lerp(streak, 0.35 + t * 0.2); }), blade('double'));
  }
  const beakMat = matte('#17181a', 0.28), cere = matte('#6f7882', 0.4);
  put(head, loft([st(0, 0.0, 0.043, 0.0215, 0.027), st(0, -0.003, 0.064, 0.0185, 0.027), st(0, -0.016, 0.082, 0.012, 0.021), st(0, -0.036, 0.09, 0.0055, 0.011), st(0, -0.053, 0.087, 0.0012, 0.003)], { radial: 12, steps: 6, capStart: 0.4, capEnd: 0.4 }), beakMat);
  put(head, loft([st(0, 0.0, 0.044, 0.0222, 0.0275), st(0, -0.002, 0.058, 0.0195, 0.0275)], { radial: 12, steps: 2 }), cere);
  const jaw = node(head, 'jaw', 0, -0.016, 0.03);
  put(jaw, loft([st(0, 0, 0, 0.0175, 0.008), st(0, -0.003, 0.026, 0.0145, 0.01), st(0, -0.008, 0.05, 0.007, 0.007), st(0, -0.012, 0.058, 0.001, 0.002)], { radial: 10, steps: 4, capEnd: 0.4 }), beakMat);
  for (const s of [-1, 1]) {
    eye(head, s, [s * 0.036, 0.011, 0.013], 0.0085, '#e8c61a', '#241a12', 1.25);
    ball(head, [s * 0.009, -0.001, 0.06], [0.0032, 0.0045, 0.004], matte('#050505', 0.4));
    ball(head, [s * 0.026, 0.021, 0.014], [0.011, 0.005, 0.017], matte('#4a3626', 0.8)).rotation.y = -s * 0.2; // brow
  }
  const scaly = matte('#cfd3d0', 0.6);
  buildLegs(base, {
    hip: [0.05, 0.195, -0.015], ankleY: 0.094, tibia: { r: [0.038, 0.019], color: '#f1eee7', tint: (t, n, out) => { blend(out, color('#a08568'), smooth(t, 0.6, 0.2) * smooth(n.z, 0, 0.9) * 0.35); }, fwd: 0.025 },
    tarsus: { r: 0.0112, material: scaly }, toe: { len: [0.052, 0.045, 0.034], r: 0.0092, material: matte('#c3c8c5', 0.65), claw: { len: 0.024, r: 0.0068, material: matte('#101010', 0.3) }, spread: 0.5, zygodactyl: true },
  }, mat);
  const tailTop: Paint = (t, u, out) => { out.set('#5b4636'); blend(out, color('#2e2218'), smooth(Math.sin(t * 22), 0.3, 0.9) * 0.45 * smooth(t, 0.12, 0.4)); blend(out, color('#2a2018'), smooth(t, 0.82, 0.95) * 0.5); blend(out, color('#ccbfa8'), smooth(t, 0.96, 1) * 0.6); };
  const tailBottom: Paint = (t, u, out) => { out.set('#e4e0d6'); blend(out, color('#9c9488'), smooth(Math.sin(t * 22), 0.5, 0.95) * 0.35 * smooth(t, 0.12, 0.4)); blend(out, color('#6e6458'), smooth(t, 0.85, 1) * 0.5); };
  fanTail(base, [0, 0.248, -0.138], 12, kk => 0.235 - Math.abs(kk) * 0.025, 0.056, 0.22, () => pair(tailTop, tailBottom), -0.26, 0.015);

  const topFlight = (bars: boolean): Paint => (t, u, out) => { out.set('#4a3523'); blend(out, color('#6a5340'), smooth(0.4 - t, 0, 0.4) * 0.4); if (bars) blend(out, color('#2c1f15'), smooth(Math.sin(t * 40), 0.4, 0.9) * 0.35 * smooth(t, 0.15, 0.4)); blend(out, color('#201710'), smooth(t, 0.72, 0.95) * 0.7); blend(out, color('#d8cfbd'), smooth(Math.abs(u - 0.5), 0.46, 0.5) * 0.35); };
  const underFlight = (dark2: number): Paint => (t, u, out) => { out.set('#ddd9cf'); blend(out, color('#8a8176'), smooth(Math.sin(t * 38), 0.35, 0.9) * 0.45 * smooth(t, 0.2, 0.6)); blend(out, color('#3a2c22'), smooth(t, 0.78, 0.98) * dark2); blend(out, color('#6a5c4e'), smooth(Math.abs(u - 0.5), 0.46, 0.5) * 0.2); };
  const coverTop = pair((t, u, out) => { out.set('#533b29'); blend(out, color('#8b7258'), smooth(t, 0.7, 0.98) * 0.7); blend(out, color('#2f2218'), smooth(Math.abs(u - 0.5), 0.3, 0.5) * 0.25); }, simple('#f0ede6', 0.08));
  const coverTop2 = pair((t, u, out) => { out.set('#473120'); blend(out, color('#80664d'), smooth(t, 0.72, 0.98) * 0.6); }, (t, u, out) => { out.set('#ecd9c5'); blend(out, color('#7a5f48'), smooth(t, 0.4, 0.9) * 0.3); });
  const design: WingDesign = {
    shoulder: [0.098, 0.31, 0.035], wrist: [0.3, 0.1, 0.1], tip: [0.395, -0.06, -0.155], chord: [0.2, 0.15, 0.06], thick: 0.025,
    shell: (t, n, out) => {
      if (n.y > 0) { out.set('#4a3524'); blend(out, color('#6e553f'), smooth(Math.sin(t * 42 + n.z * 7), 0.4, 0.95) * 0.35); }
      else {
        out.set('#f1eee7'); blend(out, color('#b49a7e'), smooth(Math.sin(t * 60 + n.z * 12), 0.5, 0.95) * 0.3 * smooth(t, 0.12, 0.3));
        blend(out, color('#2e2118'), smooth(0.28 - Math.abs(t - 0.58), 0, 0.28) * smooth(n.z, -0.1, 0.8) * 0.97); // dark carpal patch on the wrist
        blend(out, color('#5e4733'), smooth(0.2 - n.z, 0, 0.5) * smooth(Math.abs(n.z), 0.4, 0.9) * 0.0 + smooth(t, 0.04, 0.0) * 0.25);
      }
    },
    secondaries: { count: 12, len: [0.2, 0.27], width: 0.06, paint: pair(topFlight(true), underFlight(0.8)), curl: 0.05 },
    primaries: { count: 10, len: [0.2, 0.335, 0.8], width: 0.052, fan: [0.12, 1.1], paint: pair(topFlight(true), underFlight(0.85)), narrowing: 0.3, curl: 0.09 },
    coverts: { rows: [{ len: 0.52, paint: coverTop }, { len: 0.34, paint: coverTop2 }] },
    fold: { torso: [[-0.15, 0.225, 0.03, 0.03], [-0.1, 0.235, 0.068, 0.07], [-0.03, 0.252, 0.096, 0.095], [0.04, 0.274, 0.098, 0.1], [0.092, 0.302, 0.07, 0.085]], zs: 0.04, length: 0.4 },
  };
  buildWing(base, 1, design); buildWing(base, -1, design);
  return model(group, 0.5, 0.58);
};

// ================================================================================================================================
// Kingfisher
// ================================================================================================================================

export const buildKingfisher: LakesideModelBuilder = () => {
  const { group, base, legs } = frame(0.075, 0.022);
  const mat = plumage(0.48, 0.1, 0.6);
  const orange = color('#e17a2b'), teal = color('#1c8a8a'), blue = color('#2f9cf0'), cobalt = color('#2f75e6'), white = color('#f5eedc'), dark = color('#133b52');
  const torsoTint: Tint = (t, n, out) => {
    out.copy(teal); blend(out, blue, smooth(0.62 - t, 0, 0.4) * smooth(n.y, 0.1, 0.8) * smooth(0.65 - Math.abs(n.x), 0, 0.5));
    blend(out, cobalt, smooth(0.3 - t, 0, 0.25) * smooth(n.y, 0.2, 0.9) * 0.85);
    blend(out, orange, smooth(-n.y, -0.35, 0.15) * smooth(t, 0.04, 0.14) * 0.97 + smooth(Math.abs(n.x) - 0.55, 0, 0.3) * smooth(0.45 - n.y, 0, 0.4) * smooth(t, 0.2, 0.4) * 0.9);
    blend(out, color('#d9a24a'), smooth(0.25 - t, 0, 0.2) * smooth(-n.y, 0.3, 0.9) * 0.4);
    blend(out, color('#8ee0f2'), smooth(Math.sin(t * 90 + n.x * 22) * Math.sin(n.x * 30), 0.7, 0.95) * smooth(n.y, 0.4, 0.9) * 0.18 * smooth(t, 0.6, 0.9));
  };
  put(base, loft([
    st(0, 0.066, -0.052, 0.012, 0.012), st(0, 0.07, -0.032, 0.026, 0.026), st(0, 0.075, -0.004, 0.032, 0.033), st(0, 0.081, 0.022, 0.031, 0.033), st(0, 0.089, 0.042, 0.024, 0.027),
  ], { radial: 16, steps: 5, shear: true, capStart: 0.8, capEnd: 0.8, color: '#1c8a8a', belly: '#e17a2b', tint: torsoTint, uvScale: 0.016 }), mat);
  const neckTint: Tint = (t, n, out) => { out.copy(orange); blend(out, white, smooth(t, 0.35, 0.8) * smooth(n.z, 0.1, 0.7)); blend(out, teal, smooth(-n.z, 0.1, 0.6) * 0.8); blend(out, white, smooth(Math.abs(n.x), 0.55, 0.9) * smooth(-n.z, 0.0, 0.35) * smooth(t, 0.3, 0.7) * 0.0); };
  const neck = neckOf(base, [0, 0.097, 0.034], [st(0, 0, 0, 0.026, 0.027), st(0, 0.01, 0.01, 0.024, 0.025), st(0, 0.02, 0.018, 0.022, 0.023)], neckTint, '#1c8a8a', '#f5eedc', mat, 0.02);
  const head = node(neck, 'head', 0, 0.02, 0.018);
  const headTint: Tint = (t, n, out) => {
    out.copy(teal); blend(out, color('#31a58f'), smooth(Math.sin(t * 90 + n.x * 20) * Math.sin(n.x * 36 + t * 30), 0.5, 0.95) * 0.7 * smooth(n.y, 0.3, 0.8));
    blend(out, color('#7fdcec'), smooth(Math.sin(t * 100 + n.x * 24) * Math.sin(n.x * 40 - t * 40), 0.8, 0.98) * 0.6 * smooth(n.y, 0.4, 0.8));
    blend(out, orange, smooth(0.5 - Math.abs(n.y + 0.05), 0, 0.5) * smooth(Math.abs(n.x), 0.45, 0.85) * smooth(t, 0.2, 0.34) * smooth(t, 0.82, 0.55) * 0.97);
    blend(out, white, smooth(-n.y, 0.05, 0.6) * smooth(t, 0.45, 0.7) * smooth(Math.abs(n.x), 0.85, 0.4) * 0.97);
    blend(out, color('#1f7fa3'), smooth(0.3 - Math.abs(n.y + 0.3), 0, 0.3) * smooth(Math.abs(n.x), 0.6, 0.95) * smooth(t, 0.1, 0.2) * smooth(0.3, 0.12, t) * 0.8);
  };
  put(head, loft([st(0, 0.0, -0.014, 0.019, 0.02), st(0, 0.002, 0.004, 0.0215, 0.0215), st(0, 0.0, 0.022, 0.0185, 0.0195), st(0, -0.003, 0.034, 0.0125, 0.014)], { radial: 14, steps: 5, shear: true, capStart: 0.8, capEnd: 0.4, color: '#1c8a8a', belly: '#f5eedc', tint: headTint, uvScale: 0.014 }), mat);
  // White ear spot patch on the side of the neck.
  for (const s of [-1, 1]) ball(head, [s * 0.0192, -0.002, -0.009], [0.0014, 0.0075, 0.0095], matte('#f6efdc', 0.7));
  const beak = matte('#111213', 0.3);
  put(head, loft([st(0, -0.003, 0.029, 0.0092, 0.0092), st(0, -0.0035, 0.046, 0.0066, 0.0072), st(0, -0.005, 0.062, 0.0036, 0.0042), st(0, -0.0066, 0.0715, 0.0006, 0.001)], { radial: 10, steps: 6, capStart: 0.5, capEnd: 0.3 }), beak);
  const jaw = node(head, 'jaw', 0, -0.0085, 0.024);
  put(jaw, loft([st(0, 0, 0, 0.0082, 0.004), st(0, -0.0006, 0.02, 0.0058, 0.0036), st(0, -0.0016, 0.04, 0.0026, 0.0025), st(0, -0.002, 0.049, 0.0005, 0.0009)], { radial: 8, steps: 5, capEnd: 0.3 }), beak);
  for (const s of [-1, 1]) {
    eye(head, s, [s * 0.0165, 0.004, 0.011], 0.0049, '#0a0706', undefined);
    ball(head, [s * 0.0035, -0.0015, 0.04], [0.001, 0.0007, 0.0025], matte('#000', 0.5));
  }
  const red = matte('#d6512c', 0.5);
  buildLegs(legs, {
    hip: [0.017, 0.045, -0.008], ankleY: 0.016, tibia: { r: [0.008, 0.0045], color: '#e17a2b' },
    tarsus: { r: 0.0036, material: red }, toe: { len: [0.016, 0.011, 0.007], r: 0.0027, material: red, claw: { len: 0.0055, r: 0.0017, material: matte('#2a1a14', 0.5) }, spread: 0.3, zygodactyl: true },
  }, mat);
  const tailTop: Paint = (t, u, out) => { out.set('#1a8da6'); blend(out, color('#2c6fc0'), smooth(t, 0.2, 0.9) * 0.4); blend(out, color('#14607a'), smooth(Math.abs(u - 0.5), 0.3, 0.5) * 0.4); };
  fanTail(base, [0, 0.067, -0.052], 12, kk => 0.036 - Math.abs(kk) * 0.004, 0.0165, 0.16, () => pair(tailTop, simple('#a45a2b')), -0.32, 0.01);
  const wingTop = (bars: boolean): Paint => (t, u, out) => { out.set('#1f6f7a'); blend(out, color('#14374a'), smooth(t, 0.5, 0.95) * 0.7); blend(out, color('#3a8a9a'), smooth(0.35 - t, 0, 0.35) * 0.3); if (bars) blend(out, color('#6bd0e0'), smooth(t, 0.9, 0.98) * smooth(0.5 - Math.abs(u - 0.5), 0, 0.2) * 0.0); };
  const wingUnder = simple('#d8a672', 0.25);
  const spots = pair((t, u, out) => { out.set('#1c8a82'); blend(out, color('#7fe6f0'), smooth(t, 0.78, 0.9) * smooth(0.25, 0.1, Math.abs(u - 0.5)) * 0.95); }, simple('#e3a15f', 0.1));
  const design: WingDesign = {
    shoulder: [0.034, 0.093, 0.012], wrist: [0.036, 0.004, 0.006], tip: [0.07, -0.004, -0.022], chord: [0.05, 0.044, 0.022], thick: 0.008,
    shell: (t, n, out) => { out.set(n.y > 0 ? '#1c8a82' : '#e3a15f'); if (n.y > 0) blend(out, color('#6fd7e6'), smooth(Math.sin(t * 90 + n.z * 40), 0.8, 0.97) * 0.4); },
    secondaries: { count: 8, len: [0.045, 0.05], width: 0.015, paint: pair(wingTop(true), wingUnder) },
    primaries: { count: 9, len: [0.048, 0.062, 0.8], width: 0.0125, fan: [0.2, 0.75], paint: pair(wingTop(false), wingUnder), narrowing: 0.2 },
    coverts: { rows: [{ len: 0.6, paint: spots }, { len: 0.42, paint: spots }, { len: 0.28, paint: spots }] },
    fold: { torso: [[-0.052, 0.066, 0.012, 0.012], [-0.032, 0.07, 0.026, 0.026], [-0.004, 0.075, 0.032, 0.033], [0.022, 0.081, 0.031, 0.033], [0.042, 0.089, 0.024, 0.027]], zs: 0.016, length: 0.06 },
  };
  buildWing(base, 1, design); buildWing(base, -1, design);
  return model(group, 0.11, 0.165);
};

export const buildBirdModels: Record<'partridge' | 'black-grouse' | 'black-grouse-hen' | 'osprey' | 'kingfisher', LakesideModelBuilder> = {
  partridge: buildPartridge,
  'black-grouse': buildBlackGrouse,
  'black-grouse-hen': buildBlackGrouseHen,
  osprey: buildOsprey,
  kingfisher: buildKingfisher,
};
