import * as THREE from 'three';
import { blend, loft, smooth, solid, st } from './animal-models';
import type { Station, Tint, V3 } from './animal-models';
import { featherGeometry } from './eagle-model';
import type { LakesideKind, LakesideModel, LakesideModelBuilder } from './lakeside-types';

/*
 * Water birds of the lake: grey heron, great egret, mallard (drake and duck), mute swan and its cygnet.
 * Every model is built facing +z with y = 0 under the feet, in metres. Part names follow lakeside-types.ts:
 * body > (neck > head > jaw, wingL, wingR, tail), legL > shinL > feetL, legR > shinR > feetR (legs hang from the root so the body can bob).
 * Wings are built open along +/-x, each feather a flat tinted blade so the open wing shows primaries, secondaries and coverts.
 */

type Paint = (t: number, u: number, out: THREE.Color) => void;
const hasCanvas = () => typeof document !== 'undefined';
const col = (hex: string) => new THREE.Color(hex);
const mix = (a: string, b: string, k: number) => col(a).lerp(col(b), THREE.MathUtils.clamp(k, 0, 1));

let state = 11;
const rand = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };

// --- Materials ---------------------------------------------------------------------------------------------------------------

const cache = new Map<string, THREE.MeshStandardMaterial>();
function barbTexture(key: string, shaft: boolean, width: number, height: number): THREE.CanvasTexture | undefined {
  if (!hasCanvas()) return undefined;
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d')!; ctx.fillStyle = '#f1eee7'; ctx.fillRect(0, 0, width, height);
  state = key.length * 17 + width;
  const count = shaft ? 900 : 2200;
  for (let index = 0; index < count; index++) {
    const x = rand() * width, y = rand() * height, side = x < width / 2 ? -1 : 1;
    ctx.strokeStyle = rand() > 0.5 ? `rgba(40,34,26,${0.04 + rand() * 0.12})` : `rgba(255,255,252,${0.05 + rand() * 0.2})`;
    ctx.lineWidth = 0.5 + rand() * 0.8; ctx.beginPath(); ctx.moveTo(x, y);
    if (shaft) ctx.lineTo(x + side * (3 + rand() * 7), y + 8 + rand() * 14); else ctx.lineTo(x + (rand() - 0.5) * 4, y + 4 + rand() * 9);
    ctx.stroke();
  }
  if (shaft) { ctx.fillStyle = 'rgba(255,250,236,0.5)'; ctx.fillRect(width / 2 - 2, 0, 4, height); }
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}
/** Soft body plumage; vertex colours carry the pattern. */
function plumage(): THREE.MeshStandardMaterial {
  let m = cache.get('plumage');
  if (!m) { const map = barbTexture('plumage', false, 128, 128); m = new THREE.MeshStandardMaterial({ vertexColors: true, map, bumpMap: map, bumpScale: 0.45, roughness: 0.88 }); cache.set('plumage', m); }
  return m;
}
/** Flight-feather blades with a pale shaft; double-sided because a feather is a sheet. */
function blades(): THREE.MeshStandardMaterial {
  let m = cache.get('blades');
  if (!m) { const map = barbTexture('blades', true, 128, 256); m = new THREE.MeshStandardMaterial({ vertexColors: true, map, roughness: 0.8, side: THREE.DoubleSide }); cache.set('blades', m); }
  return m;
}
function bill(): THREE.MeshStandardMaterial {
  let m = cache.get('bill');
  if (!m) { m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38 }); cache.set('bill', m); }
  return m;
}
const gloss = (hex: string) => solid(hex, 0.12);

function put(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
}
function node(parent: THREE.Object3D, name: string, x = 0, y = 0, z = 0): THREE.Group {
  const g = new THREE.Group(); g.name = name; g.position.set(x, y, z); parent.add(g); return g;
}
function ellipsoid(parent: THREE.Object3D, p: V3, s: V3, material: THREE.Material): THREE.Mesh {
  const mesh = put(parent, new THREE.SphereGeometry(1, 16, 12), material); mesh.position.set(...p); mesh.scale.set(...s); return mesh;
}
function rod(parent: THREE.Object3D, points: V3[], radii: number[], material: THREE.Material): THREE.Mesh {
  return put(parent, loft(points.map((p, i) => st(...p, radii[i])), { radial: 8, steps: 4, capStart: 0.6, capEnd: 0.6 }), material);
}
/** A glossy eye: coloured iris, black pupil pushed out a hair, tiny catch-light. */
function eye(parent: THREE.Object3D, x: number, y: number, z: number, r: number, iris?: string): void {
  const side = Math.sign(x) || 1;
  ellipsoid(parent, [x, y, z], [r, r, r], gloss(iris ?? '#0b0807'));
  if (iris) ellipsoid(parent, [x + side * r * 0.5, y, z + r * 0.32], [r * 0.6, r * 0.62, r * 0.6], gloss('#050403'));
  const light = ellipsoid(parent, [x + side * r * 0.62, y + r * 0.42, z + r * 0.5], [r * 0.2, r * 0.2, r * 0.2], new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  light.castShadow = false;
}

// --- Feathers -----------------------------------------------------------------------------------------------------------------

interface FeatherSpec { length: number; width: number; curl?: number; narrowing?: number; paint: Paint }
/** One feather blade with its quill at (x, y, z) pointing along the azimuth `phi` (0 = +x, 90 deg = backwards, -z) of the given side. */
function feather(parent: THREE.Object3D, side: number, x: number, y: number, z: number, phi: number, pitch: number, spec: FeatherSpec): THREE.Group {
  const g = new THREE.Group(); g.rotation.order = 'YXZ'; g.position.set(side * x, y, z);
  g.rotation.y = side * (phi - Math.PI / 2); g.rotation.x = pitch;
  put(g, featherGeometry(spec), blades()); parent.add(g); return g;
}
const deg = (d: number) => d * Math.PI / 180;

interface WingSpec {
  arm: number; hand: number; chord: number;
  nSec: number; secLen: number; secW: number; secCurl?: number;
  nPrim: number; primLen: number; primW: number; primNarrow?: number;
  /** Paint per feather index (i of n). */
  secPaint: (i: number, n: number) => Paint; primPaint: (i: number, n: number) => Paint; coverPaint: (row: number) => Paint;
  armColor: string; coverRows?: number; tertial?: Paint;
}
/** An open wing along +/-x: arm and hand base, then rows of secondaries, primaries and covert feathers laid over them. */
function wing(parent: THREE.Object3D, side: number, shoulder: V3, s: WingSpec): THREE.Group {
  const pivot = node(parent, side > 0 ? 'wingL' : 'wingR', side * shoulder[0], shoulder[1], shoulder[2]);
  const c = s.chord, aw = s.arm;
  put(pivot, loft([
    st(0, 0, -c * 0.45, c * 0.5, c * 0.2), st(side * aw * 0.5, 0, -c * 0.42, c * 0.48, c * 0.15), st(side * aw, 0, -c * 0.4, c * 0.4, c * 0.12),
    st(side * (aw + s.hand * 0.5), 0, -c * 0.35, c * 0.28, c * 0.07), st(side * (aw + s.hand * 0.9), 0, -c * 0.3, c * 0.1, c * 0.03),
  ], { side: [0, 0, 1], radial: 12, steps: 5, uvScale: Math.max(0.06, c * 0.9), capStart: 0.7, capEnd: 0.5, color: s.armColor, tint: (t, n, out) => { out.lerp(col(s.armColor), 0.3); } }), plumage());
  const rows = s.coverRows ?? 3;
  for (let i = 0; i < s.nSec; i++) {
    const u = s.nSec > 1 ? i / (s.nSec - 1) : 0, x = 0.02 + u * (aw - 0.02), phi = deg(98 - 16 * u);
    feather(pivot, side, x, -0.004, -c * 0.55, phi, 0, { length: s.secLen * (0.9 + 0.1 * u), width: s.secW, curl: s.secCurl ?? 0.03, narrowing: 0.15, paint: s.secPaint(i, s.nSec) });
    for (let row = 0; row < rows; row++) {
      const len = s.secLen * [0.5, 0.34, 0.22][row];
      feather(pivot, side, x + 0.004 * row, 0.003 + 0.003 * row, -c * (0.28 - row * 0.2), phi, 0, { length: len, width: s.secW * (1.05 - row * 0.1), curl: 0.03, narrowing: 0.2, paint: s.coverPaint(row) });
    }
  }
  for (let j = 0; j < s.nPrim; j++) {
    const u = s.nPrim > 1 ? j / (s.nPrim - 1) : 0, x = aw + j * s.hand * 0.04, phi = deg(84 - 66 * u);
    const length = s.primLen * (0.8 + 0.2 * Math.sin(Math.min(1, (u + 0.12) * 1.15) * Math.PI * 0.9) ** 0.6) * (1 - 0.14 * smooth(u, 0.7, 1));
    feather(pivot, side, x, -0.004, -c * 0.42, phi, 0, { length, width: s.primW * (1 - 0.18 * u), curl: 0.02 + 0.03 * u, narrowing: s.primNarrow ?? 0.22, paint: s.primPaint(j, s.nPrim) });
    feather(pivot, side, x, 0.003, -c * 0.2, phi, 0, { length: s.primLen * 0.38, width: s.primW * 1.05, curl: 0.03, narrowing: 0.25, paint: s.coverPaint(0) });
  }
  return pivot;
}

/** A fan of tail feathers from the pivot, pointing backwards. */
function tailFan(parent: THREE.Object3D, p: V3, n: number, length: number, width: number, spread: number, paint: (i: number, n: number) => Paint, pitch = -0.04): THREE.Group {
  const pivot = node(parent, 'tail', ...p);
  for (let i = 0; i < n; i++) {
    const k = n > 1 ? i / (n - 1) * 2 - 1 : 0, g = new THREE.Group(); g.rotation.order = 'YXZ';
    g.rotation.y = k * spread; g.rotation.x = pitch + Math.abs(k) * 0.03; g.position.y = -0.002 * Math.abs(k);
    put(g, featherGeometry({ length: length * (1 - 0.1 * Math.abs(k)), width, curl: 0.02, narrowing: 0.1, paint: paint(i, n) }), blades()); pivot.add(g);
  }
  return pivot;
}

// --- Feet ---------------------------------------------------------------------------------------------------------------------

/** Long toed foot (heron, egret): three front toes and a hind toe. Origin at the ground below the ankle. */
function toedFoot(parent: THREE.Object3D, name: string, hex: string, len: number, r: number): THREE.Group {
  const foot = node(parent, name), mat = solid(hex, 0.55), claw = solid('#2a2622', 0.4);
  for (const yaw of [-0.42, 0, 0.42]) {
    const l = yaw === 0 ? len : len * 0.82, dx = Math.sin(yaw) * l, dz = Math.cos(yaw) * l;
    rod(foot, [[0, r * 1.2, -0.004], [dx * 0.4, r * 0.9, dz * 0.4], [dx * 0.8, r * 0.75, dz * 0.8], [dx, r * 0.6, dz]], [r * 1.1, r, r * 0.8, r * 0.55], mat);
    ellipsoid(foot, [dx * 1.02, r * 0.55, dz * 1.02], [r * 0.5, r * 0.45, r * 1.1], claw);
  }
  rod(foot, [[0, r * 1.2, 0], [0, r * 0.8, -len * 0.3], [0, r * 0.65, -len * 0.5]], [r * 1.1, r * 0.9, r * 0.6], mat);
  ellipsoid(foot, [0, r * 0.6, -len * 0.52], [r * 0.5, r * 0.45, r * 0.9], claw);
  return foot;
}
/** Webbed foot (duck, swan): a flat scalloped web with three stout toes along its ribs. */
function webbedFoot(parent: THREE.Object3D, name: string, hex: string, rib: string, length: number, spread: number): THREE.Group {
  const foot = node(parent, name), w = spread, l = length;
  const shape = new THREE.Shape();
  shape.moveTo(-0.008 * l / 0.09, -0.006);
  shape.lineTo(-w * 0.5, l * 0.9); shape.quadraticCurveTo(-w * 0.27, l * 0.74, 0, l);
  shape.quadraticCurveTo(w * 0.27, l * 0.74, w * 0.5, l * 0.9); shape.lineTo(0.008 * l / 0.09, -0.006); shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.0035, bevelEnabled: false, curveSegments: 6 });
  geometry.rotateX(Math.PI / 2); geometry.translate(0, 0.0045, 0);
  const web = solid(hex, 0.6); web.side = THREE.DoubleSide; put(foot, geometry, web);
  const r = l * 0.045, toe = solid(rib, 0.55);
  for (const dir of [-1, 0, 1]) {
    const dx = dir * w * 0.5, dz = dir === 0 ? l : l * 0.9;
    rod(foot, [[0, r * 1.5, 0], [dx * 0.5, r * 1.2, dz * 0.5], [dx, r * 1, dz]], [r * 1.6, r * 1.25, r * 0.8], toe);
  }
  return foot;
}

// --- Beaks --------------------------------------------------------------------------------------------------------------------

function beak(parent: THREE.Object3D, stations: Station[], tint: Tint, base: string, cap = 0.4): THREE.Mesh {
  return put(parent, loft(stations, { radial: 12, steps: 5, capStart: 0.3, capEnd: cap, color: base, tint }), bill());
}

// --- Legs ---------------------------------------------------------------------------------------------------------------------

interface LegSpec {
  hip: V3; thigh: Station[]; tibia: V3[]; tibiaR: number[]; heel: V3; tarsus: V3[]; tarsusR: number[]; hex: string; scaleHex?: string;
  foot: (parent: THREE.Object3D, name: string) => THREE.Group; thighTint?: Tint; thighColor?: string; thighBelly?: string;
}
function legs(root: THREE.Object3D, s: LegSpec): void {
  for (const side of [1, -1]) {
    const tag = side > 0 ? 'L' : 'R', leg = node(root, `leg${tag}`, side * s.hip[0], s.hip[1], s.hip[2]);
    put(leg, loft(s.thigh.map(t => st(side * t.p[0], t.p[1], t.p[2], t.rx, t.ry)), { radial: 12, steps: 4, capStart: 0.6, capEnd: 0.5, color: s.thighColor ?? '#e8e6de', belly: s.thighBelly, tint: s.thighTint }), plumage());
    const mat = solid(s.hex, 0.5);
    if (s.tibia.length) rod(leg, s.tibia.map(p => [0, p[1], p[2]] as V3), s.tibiaR, mat);
    const shin = node(leg, `shin${tag}`, 0, s.heel[1], s.heel[2]);
    ellipsoid(shin, [0, 0, 0], [s.tarsusR[0] * 1.35, s.tarsusR[0] * 1.35, s.tarsusR[0] * 1.35], mat);
    rod(shin, s.tarsus, s.tarsusR, mat);
    const end = s.tarsus[s.tarsus.length - 1], feet = s.foot(shin, `feet${tag}`);
    feet.position.set(0, end[1], end[2]);
  }
}

// --- Common assembly ----------------------------------------------------------------------------------------------------------

function finish(group: THREE.Group, length: number): LakesideModel {
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  return { group, height: Math.max(0.1, box.max.y), length };
}
const streak = (freq: number, phase = 0) => (n: THREE.Vector3, t: number) => Math.max(0, Math.sin(n.x * freq + t * 9 + phase));

// === Grey heron / great egret ==================================================================================================

interface HeronSpec {
  egret: boolean; length: number;
}
function heron(spec: HeronSpec): LakesideModel {
  const egret = spec.egret, group = new THREE.Group(), cy = 0.6;
  const white = egret ? '#f7f6f1' : '#ece9e0', greyBack = '#8e9aa5', charcoal = '#2c3138', black = '#14161a';
  const body = node(group, 'body', 0, cy, 0);
  const bodyTint: Tint = (t, n, out) => {
    if (egret) { blend(out, col('#e7e6e0'), smooth(-n.y, 0.1, 0.8) * 0.5); return; }
    const back = smooth(n.y, -0.1, 0.45);
    out.copy(mix('#f3f1eb', greyBack, back));
    // dark lanceolate streaks down the white breast, black shoulder patch, grey flanks
    blend(out, col('#3a3e44'), smooth(Math.sin(n.x * 34), 0.5, 0.9) * smooth(-n.y, -0.1, 0.6) * smooth(t, 0.55, 0.85) * smooth(1, 0.98, 0.6) * 0.65);
    blend(out, col(black), smooth(t, 0.62, 0.78) * smooth(t, 0.95, 0.85) * smooth(Math.abs(n.x), 0.55, 0.9) * smooth(n.y, 0.1, 0.5) * 0.5);
    blend(out, col('#aab2ba'), smooth(Math.abs(n.x), 0.6, 0.9) * smooth(Math.abs(n.y), 0.5, 0.2) * 0.35);
  };
  put(body, loft([
    st(0, 0.03, -0.3, 0.022, 0.024), st(0, 0.025, -0.21, 0.055, 0.058), st(0, 0.01, -0.09, 0.074, 0.088), st(0, 0.01, 0.03, 0.078, 0.094),
    st(0, 0.03, 0.14, 0.066, 0.088), st(0, 0.062, 0.205, 0.042, 0.064),
  ], { radial: 18, steps: 5, shear: true, uvScale: 0.17, capStart: 0.7, capEnd: 0.6, color: egret ? white : greyBack, belly: white, tint: bodyTint }), plumage());

  // Neck: S-curve, thick at the base, slim in the middle.
  const neck = node(body, 'neck', 0, 0.065, 0.19);
  const npts: V3[] = [[0, 0, 0], [0, 0.05, 0.05], [0, 0.11, 0.07], [0, 0.17, 0.045], [0, 0.22, 0.018], [0, 0.265, 0.03], [0, 0.29, 0.065]];
  const nrad = egret ? [0.031, 0.025, 0.017, 0.0135, 0.0125, 0.0125, 0.0135] : [0.034, 0.027, 0.019, 0.015, 0.0142, 0.0142, 0.0152];
  const neckTint: Tint = (t, n, out) => {
    if (egret) return;
    out.copy(mix('#eceae5', '#f6f4ef', smooth(t, 0.3, 0.9)));
    blend(out, mix('#9aa4ad', white, 0.2), smooth(1 - t, 0.75, 1) * smooth(n.y, -0.2, 0.7) * 0.6);
    // black dotted streak down the front of the neck
    blend(out, col('#2b2d31'), smooth(Math.sin(t * 95), 0.1, 0.8) * smooth(n.z, 0.2, 0.9) * smooth(Math.abs(n.x), 0.4, 0) * smooth(t, 0.12, 0.3) * smooth(t, 0.97, 0.9) * 0.85);
  };
  put(neck, loft(npts.map((p, i) => st(...p, nrad[i], nrad[i] * 0.92)), { radial: 12, steps: 6, capStart: 0.6, capEnd: 0.4, color: white, tint: neckTint }), plumage());
  // Long hackle plumes hanging over the front of the lower neck.
  const hackle = (t: number, u: number, out: THREE.Color) => { out.copy(mix(egret ? '#fbfaf6' : '#e6e3dc', egret ? '#efede6' : '#9ba4ab', smooth(t, 0.3, 1))); blend(out, out, 0); };
  for (let i = 0; i < (egret ? 5 : 9); i++) {
    const g = new THREE.Group(); g.rotation.order = 'YXZ'; g.position.set((rand() - 0.5) * 0.03, 0.03 - i * 0.002, 0.004 + rand() * 0.01);
    g.rotation.x = -deg(84 + rand() * 8); g.rotation.y = (rand() - 0.5) * 0.5;
    put(g, featherGeometry({ length: egret ? 0.1 : 0.14 + rand() * 0.04, width: 0.011, curl: 0.05, narrowing: 0.4, paint: hackle }), blades()); neck.add(g);
  }

  // Head
  const head = node(neck, 'head', 0, 0.29, 0.065);
  const headTint: Tint = (t, n, out) => {
    if (egret) { blend(out, col('#d6d3a6'), smooth(t, 0.8, 1) * 0.25); return; }
    out.copy(col(white));
    blend(out, col(black), smooth(n.y, 0.1, 0.4) * smooth(t, 0.72, 0.3) * 0.95);
    blend(out, col('#1b1d20'), smooth(Math.abs(n.x), 0.5, 0.9) * smooth(Math.abs(n.y), 0.55, 0.1) * smooth(t, 0.72, 0.3) * 0.85);
    blend(out, col('#b8c27a'), smooth(t, 0.82, 0.95) * 0.5);
  };
  put(head, loft([st(0, -0.012, -0.045, 0.012, 0.014), st(0, 0.0, -0.012, 0.0175, 0.0195), st(0, 0.002, 0.02, 0.0165, 0.0175), st(0, -0.002, 0.046, 0.0125, 0.0125)],
    { radial: 14, steps: 5, capStart: 0.9, capEnd: 0.5, color: white, tint: headTint }), plumage());
  const yellow = egret ? '#e2b52c' : '#dba73d', ridge = egret ? '#c99a1c' : '#a58a3a';
  const upperTint: Tint = (t, n, out) => { blend(out, col(ridge), smooth(n.y, 0.5, 0.95) * 0.7); blend(out, col(egret ? '#d9c24a' : '#e0a56a'), smooth(t, 0.4, 0.95) * 0.12); };
  beak(head, [st(0, -0.002, 0.04, 0.0125, 0.0145), st(0, -0.004, 0.09, 0.0098, 0.0118), st(0, -0.0085, 0.15, 0.0052, 0.0062), st(0, -0.0122, 0.195, 0.0012, 0.0016)], upperTint, yellow, 0.2);
  const jaw = node(head, 'jaw', 0, -0.01, 0.042); jaw.userData.max = 0.45;
  beak(jaw, [st(0, 0, 0, 0.0105, 0.006), st(0, 0, 0.05, 0.0086, 0.0055), st(0, -0.0015, 0.11, 0.0036, 0.0032), st(0, -0.003, 0.15, 0.001, 0.001)], (t, n, out) => { blend(out, col('#e8c08a'), smooth(t, 0.2, 0.9) * 0.3); }, yellow, 0.2);
  for (const side of [-1, 1]) {
    ellipsoid(head, [side * 0.0082, 0.0, 0.07], [0.0016, 0.0013, 0.007], solid('#4a3a1a', 0.5));
    eye(head, side * 0.0152, 0.004, 0.026, 0.0066, egret ? '#e7d248' : '#e8c627');
  }
  if (!egret) { // black plume trailing from the nape
    for (let i = 0; i < 3; i++) {
      const g = new THREE.Group(); g.rotation.order = 'YXZ'; g.position.set((i - 1) * 0.004, 0.012 - i * 0.002, -0.03); g.rotation.y = (i - 1) * 0.04; g.rotation.x = deg(-10 - i * 6);
      put(g, featherGeometry({ length: 0.17 - i * 0.03, width: 0.0075, curl: 0.03, narrowing: 0.3, paint: (t, u, out) => { out.copy(col('#14161a')); } }), blades()); head.add(g);
    }
  }

  // Back plumes: long lanceolate scapulars (grey heron) or the breeding aigrettes (egret).
  const plumes = egret ? 26 : 12;
  for (let i = 0; i < plumes; i++) {
    const g = new THREE.Group(); g.rotation.order = 'YXZ', g.position.set((rand() - 0.5) * 0.09, 0.098 + rand() * 0.004, -0.14 + rand() * 0.1);
    g.rotation.y = (rand() - 0.5) * (egret ? 0.14 : 0.2); g.rotation.x = deg(egret ? -3 - rand() * 6 : -3 - rand() * 5);
    put(g, featherGeometry({
      length: egret ? 0.34 + rand() * 0.2 : 0.2 + rand() * 0.1, width: egret ? 0.006 : 0.016, curl: egret ? 0.14 : 0.06, narrowing: 0.4,
      paint: (t, u, out) => out.copy(egret ? mix('#fbfaf6', '#efede4', t) : mix('#a6b1bb', '#d8dde0', smooth(t, 0.1, 1))),
    }), blades()); body.add(g);
  }

  // Wings
  const grey = (a: string, b: string): Paint => (t, u, out) => { out.copy(mix(a, b, smooth(t, 0.3, 1))); blend(out, col('#0e1013'), smooth(t, 0.82, 1) * 0.35 * (egret ? 0 : 1)); };
  const wspec: WingSpec = {
    arm: 0.36, hand: 0.4, chord: 0.17, nSec: 13, secLen: 0.3, secW: 0.05, nPrim: 10, primLen: 0.36, primW: 0.052,
    armColor: egret ? white : greyBack, coverRows: 3,
    secPaint: (i) => egret ? (t, u, out) => out.copy(mix('#f2f1ec', '#fbfaf7', t)) : (t, u, out) => { out.copy(mix('#8a959f', i < 4 ? '#6f7a85' : charcoal, smooth(t, 0.25, 0.7))); blend(out, col('#171a1e'), smooth(t, 0.9, 1) * 0.4); },
    primPaint: egret ? () => (t, u, out) => out.copy(mix('#f1f0ea', '#f8f7f3', t)) : () => (t, u, out) => { out.copy(mix('#5d6772', '#1a1d22', smooth(t, 0.1, 0.55))); },
    coverPaint: egret ? () => (t, u, out) => out.copy(mix('#f6f5f0', '#fbfaf7', t)) : (row) => (t, u, out) => out.copy(row === 0 ? mix('#8e9aa4', '#7a8691', t) : mix('#a6b1ba', '#8f9ba6', t)),
  };
  for (const side of [1, -1]) wing(body, side, [0.07, 0.065, 0.02], wspec);
  tailFan(body, [0, 0.025, -0.27], 10, 0.14, 0.03, 0.22, () => (t, u, out) => out.copy(egret ? mix('#f2f1ec', '#faf9f6', t) : mix('#8d98a2', '#6c7782', t)), 0.02);

  // Legs: feathered thigh ("trousers"), bare tibia, tarsus, long toes
  const legHex = egret ? '#1c1b19' : '#a8a45a';
  legs(group, {
    hip: [0.04, 0.54, -0.02], thigh: [st(0, 0.04, 0, 0.034, 0.04), st(0, -0.04, -0.008, 0.032, 0.038), st(0, -0.1, -0.02, 0.018, 0.022), st(0, -0.14, -0.026, 0.012, 0.013)],
    tibia: [[0, -0.12, -0.022], [0, -0.17, -0.028], [0, -0.23, -0.034]], tibiaR: [0.0105, 0.0085, 0.0078], heel: [0, -0.24, -0.034],
    tarsus: [[0, 0, 0], [0, -0.1, 0.018], [0, -0.2, 0.03], [0, -0.285, 0.04]], tarsusR: [0.0075, 0.0065, 0.0062, 0.0058], hex: legHex,
    foot: (parent, name) => toedFoot(parent, name, egret ? '#1c1b19' : '#98914f', 0.105, 0.0042),
    thighColor: egret ? white : '#d9d6cf', thighBelly: egret ? white : '#cfccc4',
    thighTint: (t, n, out) => { if (!egret) blend(out, col('#b8b3a8'), smooth(n.z, -0.3, 0.8) * 0.35); },
  });
  return finish(group, spec.length);
}

// === Mallard ====================================================================================================================

function mallard(drake: boolean): LakesideModel {
  const group = new THREE.Group(), cy = 0.2, body = node(group, 'body', 0, cy, 0);
  const rand2 = (x: number) => Math.sin(x * 12.9898) * 43758.5453 % 1;
  const brown = '#7a5c3d', cream = '#d9c7a0';
  /** Staggered scale cells (0 at a cell edge, 1 in its centre) so the hen shows dark-centred buff-edged feathers. */
  const cells = (n: THREE.Vector3, t: number, rows: number, cols: number) => {
    const row = t * rows, r = Math.floor(row), a = Math.atan2(n.y, n.x) / (Math.PI * 2) * cols + (r % 2) * 0.5;
    const u = a - Math.floor(a) - 0.5, v = row - r - 0.5;
    return 1 - smooth(Math.hypot(u * 0.9, v), 0.25, 0.6);
  };
  const bodyTint: Tint = (t, n, out) => {
    if (drake) {
      const back = smooth(n.y, -0.15, 0.35);
      out.copy(mix('#c9c5bc', '#6f6759', back * smooth(t, 0.2, 0.5)));          // pale grey flanks, brown-grey back
      blend(out, col('#cfccc4'), smooth(Math.abs(n.y), 0.55, 0.0) * smooth(t, 0.2, 0.6) * smooth(t, 0.85, 0.6) * 0.45);
      blend(out, col('#9d998f'), smooth(Math.sin(n.z * 70 + n.x * 40), 0.2, 0.95) * 0.18 * smooth(t, 0.2, 0.6));
      blend(out, col('#74402c'), smooth(t, 0.64, 0.8) * smooth(n.y, 0.65, -0.2));  // chestnut breast
      blend(out, col('#17181a'), smooth(t, 0.2, 0.05) * smooth(n.y, -0.55, 0.3));    // black rump and undertail
      blend(out, col('#17181a'), smooth(t, 0.12, 0.02));
      blend(out, col('#ece9e0'), smooth(t, 0.12, 0.02) * smooth(Math.abs(n.x), 0.35, 0.8) * 0.0);
      blend(out, col('#e6e3da'), smooth(-n.y, 0.35, 0.9) * smooth(t, 0.6, 0.35) * smooth(t, 0.2, 0.3) * 0.0);
    } else {
      out.copy(mix(brown, '#c8b085', smooth(-n.y, 0.0, 0.7) * 0.6));
      blend(out, col('#3a2a1b'), cells(n, t, 15, 13) * smooth(n.y, -0.75, 0.2) * 0.65);
      blend(out, col(cream), (1 - cells(n, t, 15, 13)) * 0.22 * smooth(n.y, -0.6, 0.4));
      blend(out, col('#e8dcc0'), smooth(-n.y, 0.55, 0.95) * 0.4);
    }
  };
  put(body, loft([
    st(0, -0.005, -0.215, 0.018, 0.018), st(0, -0.012, -0.16, 0.052, 0.042), st(0, 0.0, -0.075, 0.082, 0.074), st(0, 0.005, 0.02, 0.089, 0.088),
    st(0, 0.01, 0.1, 0.076, 0.085), st(0, 0.034, 0.152, 0.045, 0.058),
  ], { radial: 40, steps: 14, shear: true, uvScale: 0.12, capStart: 0.6, capEnd: 0.6, color: drake ? '#6f6759' : brown, belly: drake ? '#d6d3ca' : '#c8b085', tint: bodyTint }), plumage());

  const neck = node(body, 'neck', 0, 0.04, 0.14);
  const npts: V3[] = [[0, 0, 0], [0, 0.04, 0.02], [0, 0.085, 0.03], [0, 0.125, 0.038]];
  const neckTint: Tint = (t, n, out) => {
    if (drake) {
      out.copy(mix('#6a3c2a', '#1c5f40', smooth(t, 0.1, 0.35)));
      blend(out, col('#f3f1ea'), smooth(t, 0.16, 0.24) * smooth(t, 0.42, 0.32));     // white collar
      blend(out, mix('#1a6e4a', '#2a5f8c', smooth(n.y, 0.3, 0.9)), smooth(t, 0.5, 0.75) * 0.5);
    } else {
      out.copy(mix('#b79e78', '#a58a64', t)); blend(out, col('#4a3a28'), smooth(Math.sin(t * 60 + n.x * 5), 0.3, 0.95) * 0.3 * smooth(n.y, -0.4, 0.5));
    }
  };
  put(neck, loft(npts.map((p, i) => st(...p, [0.04, 0.032, 0.027, 0.026][i], [0.04, 0.032, 0.027, 0.026][i])), { radial: 14, steps: 5, capStart: 0.6, capEnd: 0.5, color: '#fff', tint: neckTint }), plumage());

  const head = node(neck, 'head', 0, 0.125, 0.038);
  const headTint: Tint = (t, n, out) => {
    if (drake) {
      out.copy(mix('#1b5a3d', '#1f7a52', smooth(n.y, 0.0, 0.6)));
      blend(out, col('#2d6a9a'), smooth(n.y, 0.55, 0.0) * smooth(Math.abs(n.x), 0.3, 0.9) * 0.3);
      blend(out, col('#0f3b2a'), smooth(t, 0.1, 0.0) * 0.4);
    } else {
      out.copy(mix('#b8a07c', '#9b805c', smooth(n.y, -0.2, 0.7)));
      blend(out, col('#3a2a1c'), smooth(n.y, 0.25, 0.6) * smooth(t, 0.9, 0.2) * 0.8);                   // dark crown
      blend(out, col('#2b1f15'), smooth(Math.abs(n.y), 0.45, 0.0) * smooth(Math.abs(n.x), 0.7, 0.95) * smooth(t, 0.35, 0.8) * smooth(t, 1, 0.8) * 0.8); // eye stripe
      blend(out, col('#d9c8a4'), smooth(-n.y, 0.2, 0.8) * 0.5);
    }
  };
  put(head, loft([st(0, -0.012, -0.024, 0.022, 0.024), st(0, -0.001, -0.002, 0.0285, 0.029), st(0, 0.0, 0.026, 0.026, 0.0255), st(0, -0.004, 0.049, 0.02, 0.0185)],
    { radial: 16, steps: 5, capStart: 0.45, capEnd: 0.5, color: '#fff', tint: headTint }), plumage());
  const billHex = drake ? '#d5c53e' : '#c9892f';
  const upperTint: Tint = (t, n, out) => {
    if (!drake) blend(out, col('#3b2a1a'), smooth(n.y, 0.25, 0.9) * smooth(t, 0.1, 0.35) * smooth(t, 0.95, 0.75) * 0.9);
    else blend(out, col('#a89c28'), smooth(n.y, 0.4, 1) * 0.35);
    blend(out, col('#17140f'), smooth(t, 0.92, 1));                                              // nail
  };
  beak(head, [st(0, -0.003, 0.04, 0.0195, 0.0145), st(0, -0.0065, 0.07, 0.0198, 0.0108), st(0, -0.01, 0.095, 0.0205, 0.0076), st(0, -0.0125, 0.108, 0.0168, 0.0042)], upperTint, billHex, 0.5);
  const jaw = node(head, 'jaw', 0, -0.012, 0.044); jaw.userData.max = 0.4;
  beak(jaw, [st(0, 0, 0, 0.0165, 0.0065), st(0, -0.0005, 0.035, 0.0178, 0.0055), st(0, -0.001, 0.056, 0.0158, 0.004)], (t, n, out) => { blend(out, col(drake ? '#c0b137' : '#d79a40'), 0.2); }, billHex, 0.5);
  for (const side of [-1, 1]) {
    ellipsoid(head, [side * 0.0105, 0.0036, 0.062], [0.0028, 0.0012, 0.0075], solid('#403418', 0.5));
    eye(head, side * 0.0232, 0.009, 0.014, 0.0063, drake ? '#4a2c14' : undefined);
  }

  const wspec: WingSpec = {
    arm: 0.2, hand: 0.2, chord: 0.085, nSec: 9, secLen: 0.12, secW: 0.034, nPrim: 10, primLen: 0.19, primW: 0.03,
    armColor: drake ? '#6c6354' : '#6e5337', coverRows: 3,
    secPaint: (i, n) => (t, u, out) => {
      const specul = i >= 1 && i < n - 1;                                                   // iridescent blue speculum bordered black and white
      out.copy(drake ? col('#6c6354') : col('#7a5c3d'));
      if (specul) {
        blend(out, mix('#1e4690', '#2d6aa8', smooth(Math.sin(t * 8 + i), -0.5, 1)), smooth(t, 0.15, 0.3) * smooth(t, 0.75, 0.62));
        blend(out, col('#111214'), smooth(t, 0.62, 0.7) * smooth(t, 0.8, 0.76));
        blend(out, col('#f3f1ea'), smooth(t, 0.76, 0.84));
      } else blend(out, col('#4a3f31'), smooth(t, 0.6, 1) * 0.4);
    },
    primPaint: () => (t, u, out) => { out.copy(mix('#6b6252', '#3d362c', smooth(t, 0.2, 0.8))); },
    coverPaint: (row) => (t, u, out) => { out.copy(drake ? mix('#7d7466', '#9b9488', t * (row + 1) * 0.4) : mix('#8a6a47', '#b79a6e', t * 0.6)); blend(out, col('#fff'), smooth(t, 0.9, 1) * 0.15); },
  };
  for (const side of [1, -1]) wing(body, side, [0.075, 0.045, 0.01], wspec);
  tailFan(body, [0, 0.0, -0.195], 14, 0.1, 0.022, 0.38, (i, n) => (t, u, out) => out.copy(drake ? mix('#9b968a', '#ece9e0', smooth(Math.abs(i - (n - 1) / 2) / (n / 2), 0.2, 0.9)) : mix('#7a5c3d', '#d9c7a0', smooth(t, 0.7, 1) * 0.6)), -0.12);
  if (drake) for (const [dx, curl] of [[-0.008, 1], [0.008, -1]]) { // the black curled drake feathers
    const g = new THREE.Group(); g.rotation.order = 'YXZ'; g.position.set(dx, 0.0, -0.205); g.rotation.x = deg(18);
    put(g, featherGeometry({ length: 0.06, width: 0.02, curl: 1.0, narrowing: 0.3, paint: (t, u, out) => { out.copy(col('#15171a')); } }), blades());
    g.position.y = 0.002; body.add(g); void curl;
  }
  void rand2;
  const legHex = drake ? '#ee8a1c' : '#e5871f';
  legs(group, {
    hip: [0.034, 0.145, -0.02], thigh: [st(0, 0.03, 0, 0.024, 0.028), st(0, -0.015, -0.004, 0.02, 0.022), st(0, -0.034, -0.006, 0.011, 0.01)],
    tibia: [], tibiaR: [], heel: [0, -0.06, -0.006],
    tarsus: [[0, 0, 0], [0, -0.04, 0.008], [0, -0.075, 0.018]], tarsusR: [0.0075, 0.0068, 0.0064], hex: legHex,
    foot: (parent, name) => webbedFoot(parent, name, '#e8851c', '#d9741a', 0.075, 0.07),
    thighColor: drake ? '#d2cfc6' : '#a88a64',
  });
  return finish(group, 0.58);
}

// === Mute swan / cygnet =========================================================================================================

function swan(cygnet: boolean): LakesideModel {
  const k = cygnet ? 0.3 : 1, group = new THREE.Group(), cy = cygnet ? 0.125 : 0.42, body = node(group, 'body', 0, cy, 0);
  const white = '#f4f2ea';
  const bodyTint: Tint = cygnet ? (t, n, out) => {
    out.copy(mix('#a89c8d', '#7f7466', smooth(n.y, -0.2, 0.7)));
    blend(out, col('#cbc3b6'), smooth(-n.y, 0.2, 0.9) * 0.6);
    blend(out, col('#d9d2c6'), smooth(Math.sin(n.x * 60 + t * 50), 0.5, 1) * 0.12);
  } : (t, n, out) => { out.copy(mix('#e2dfd6', white, smooth(n.y, -0.5, 0.5))); blend(out, col('#fff'), smooth(Math.sin(n.x * 38 + t * 11), 0.6, 1) * 0.15); };
  const sh = (a: Station[]) => a.map(t => st(t.p[0], t.p[1] * 0.85, t.p[2] * 0.85, t.rx * 0.85, t.ry * 0.85));
  const bs: Station[] = cygnet ? sh([
    st(0, 0.005, -0.2, 0.014, 0.014), st(0, 0.0, -0.16, 0.048, 0.045), st(0, 0.0, -0.075, 0.085, 0.078), st(0, 0.005, 0.03, 0.092, 0.088), st(0, 0.02, 0.1, 0.078, 0.084), st(0, 0.045, 0.142, 0.05, 0.06),
  ]) : [
    st(0, 0.0, -0.66, 0.012, 0.012), st(0, 0.02, -0.52, 0.07, 0.056), st(0, 0.02, -0.34, 0.15, 0.13), st(0, 0.0, -0.1, 0.19, 0.18),
    st(0, 0.01, 0.14, 0.183, 0.18), st(0, 0.03, 0.3, 0.135, 0.155), st(0, 0.06, 0.4, 0.078, 0.105),
  ];
  put(body, loft(bs, { radial: 20, steps: 6, shear: true, uvScale: cygnet ? 0.08 : 0.24, capStart: 0.6, capEnd: 0.6, color: cygnet ? '#9a8e7f' : white, belly: cygnet ? '#c4bcaf' : '#e2dfd6', tint: bodyTint }), plumage());

  const neckBase: V3 = cygnet ? [0, 0.036, 0.12] : [0, 0.085, 0.4];
  const neck = node(body, 'neck', ...neckBase);
  const npts: V3[] = cygnet ? [[0, 0, 0], [0, 0.03, 0.018], [0, 0.06, 0.03], [0, 0.088, 0.034]]
    : [[0, 0, 0], [0, 0.06, 0.07], [0, 0.17, 0.11], [0, 0.3, 0.1], [0, 0.43, 0.05], [0, 0.53, 0.03], [0, 0.6, 0.05]];
  const nrad = cygnet ? [0.032, 0.0235, 0.0185, 0.0175] : [0.07, 0.054, 0.04, 0.033, 0.03, 0.029, 0.0285];
  put(neck, loft(npts.map((p, i) => st(...p, nrad[i])), { radial: 14, steps: 6, capStart: 0.6, capEnd: cygnet ? 0 : 0.4, color: cygnet ? '#a89d8d' : white, belly: cygnet ? '#b4a99a' : white, tint: cygnet ? (t, n, out) => { out.lerp(col('#8b8070'), smooth(t, 0.5, 1) * 0.5); } : (t, n, out) => blend(out, col('#e8e5dc'), smooth(-n.y, 0.2, 0.9) * 0.4) }), plumage());

  const top = npts[npts.length - 1], head = node(neck, 'head', ...top), s = cygnet ? 0.8 : 1, bl = cygnet ? 0.5 : 1, dip = cygnet ? 0.55 : 1, hl = cygnet ? 0.62 : 1, hw = cygnet ? 1.25 : 1;
  /** Bill station in swan units, with the length from the skull foreshortened for the cygnet's short bill. */
  const B = (y: number, z: number, rx: number, ry: number) => st(0, (-0.04 + (y + 0.04) * bl) * dip * s, (0.098 + (z - 0.098) * bl) * hl * s, rx * s, ry * s);
  const headTint: Tint = cygnet ? (t, n, out) => { out.copy(mix('#8a7f70', '#a09484', smooth(-n.y, 0, 0.8))); blend(out, col('#6d6356'), smooth(n.y, 0.3, 0.8) * 0.4); }
    : (t, n, out) => { out.copy(col(white)); blend(out, col('#17140f'), smooth(t, 0.55, 0.78) * 0.9); };
  put(head, loft([st(0, 0.0, -0.022 * s * hl, 0.025 * s * hw, 0.027 * s * hw), st(0, -0.004 * s * dip, 0.025 * s * hl, 0.0295 * s * hw, 0.03 * s * hw), st(0, -0.028 * s * dip, 0.07 * s * hl, 0.0245 * s * hw, 0.025 * s * hw), st(0, -0.04 * s * dip, 0.1 * s * hl, 0.021 * s * hw, 0.021 * s * hw)],
    { radial: 14, steps: 5, capStart: 0.9, capEnd: 0.4, color: '#fff', tint: headTint }), plumage());
  const orange = cygnet ? '#b99890' : '#e5651d';
  const upperTint: Tint = cygnet ? (t, n, out) => { blend(out, col('#6a5a58'), smooth(t, 0.85, 1) * 0.7); } : (t, n, out) => {
    blend(out, col('#17140f'), smooth(Math.abs(n.x), 0.78, 1) * 0.9);                       // black rim of the bill
    blend(out, col('#17140f'), smooth(t, 0.04, 0.0) + smooth(t, 0.86, 1));                   // black base and nail
    blend(out, col('#1b1713'), smooth(n.y, 0.7, 0.95) * smooth(t, 0.8, 0.45) * 0.4);
  };
  beak(head, [B(-0.04, 0.098, 0.0215, 0.0215), B(-0.054, 0.14, 0.0195, 0.0165), B(-0.069, 0.17, 0.0188, 0.0125), B(-0.08, 0.19, 0.0152, 0.0065)], upperTint, orange, 0.5);
  const jaw = node(head, 'jaw', 0, -0.052 * s * dip, 0.108 * s * hl); jaw.userData.max = 0.4;
  beak(jaw, [st(0, 0, 0, 0.0165 * s, 0.0075 * s), st(0, -0.008 * s * bl * dip, 0.035 * s * bl * hl, 0.0175 * s, 0.0068 * s), st(0, -0.018 * s * bl * dip, 0.073 * s * bl * hl, 0.014 * s, 0.0045 * s)], (t, n, out) => { out.lerp(col(cygnet ? '#8a7a76' : '#17140f'), smooth(Math.abs(n.x), 0.7, 1) * 0.6); }, orange, 0.5);
  if (!cygnet) {
    ellipsoid(head, [0, -0.0285, 0.1], [0.0125, 0.017, 0.022], gloss('#18150f'));          // basal knob
  }
  const nose = B(-0.046, 0.135, 0, 0).p;
  for (const side of [-1, 1]) ellipsoid(head, [side * (cygnet ? 0.0075 : 0.0125), nose[1], nose[2]], [0.0025 * s, 0.002 * s, 0.008 * s * bl], solid(cygnet ? '#4a3c3a' : '#1c1812', 0.5));
  for (const side of [-1, 1]) eye(head, side * (cygnet ? 0.034 : 0.0215) * s, -0.004 * s, 0.062 * s * hl, (cygnet ? 0.0036 : 0.0072), undefined);

  const downMat = cygnet;
  const swanPaint = (a: string, b: string): Paint => (t, u, out) => { out.copy(mix(a, b, smooth(t, 0.2, 1))); };
  const wspec: WingSpec = cygnet ? {
    arm: 0.065, hand: 0.05, chord: 0.05, nSec: 6, secLen: 0.065, secW: 0.022, nPrim: 6, primLen: 0.085, primW: 0.02,
    armColor: '#a1968a', coverRows: 2, secPaint: () => swanPaint('#a89d8f', '#8c8174'), primPaint: () => swanPaint('#a49a8c', '#7d7366'), coverPaint: () => swanPaint('#b2a89a', '#9a8f81'),
  } : {
    arm: 0.5, hand: 0.55, chord: 0.24, nSec: 15, secLen: 0.42, secW: 0.07, nPrim: 10, primLen: 0.5, primW: 0.068,
    armColor: white, coverRows: 3, secPaint: () => swanPaint('#f1efe7', '#fbfaf6'), primPaint: () => swanPaint('#eceae2', '#f7f6f1'), coverPaint: () => swanPaint('#f8f7f2', '#fdfdfb'),
  };
  for (const side of [1, -1]) wing(body, side, cygnet ? [0.065, 0.045, 0.0] : [0.17, 0.1, -0.02], wspec);
  tailFan(body, cygnet ? [0, 0.0, -0.16] : [0, 0.02, -0.55], cygnet ? 6 : 12, cygnet ? 0.05 : 0.21, cygnet ? 0.02 : 0.045, cygnet ? 0.3 : 0.16, () => swanPaint(cygnet ? '#9a8f80' : '#f1efe7', cygnet ? '#85796b' : '#fafaf6'), 0.02);
  void downMat;

  if (cygnet) legs(group, {
    hip: [0.032, 0.08, -0.02], thigh: [st(0, 0.03, 0, 0.03, 0.034), st(0, -0.01, 0, 0.022, 0.025)], tibia: [], tibiaR: [], heel: [0, -0.03, 0],
    tarsus: [[0, 0, 0], [0, -0.03, 0.006], [0, -0.052, 0.012]], tarsusR: [0.0065, 0.006, 0.0056], hex: '#8a7a78',
    foot: (parent, name) => webbedFoot(parent, name, '#8f7f7d', '#7c6c6a', 0.052, 0.046), thighColor: '#a89d8f',
  }); else legs(group, {
    hip: [0.09, 0.34, -0.04], thigh: [st(0, 0.06, 0, 0.07, 0.08), st(0, -0.04, -0.005, 0.045, 0.05), st(0, -0.1, -0.01, 0.022, 0.024)],
    tibia: [[0, -0.07, -0.01], [0, -0.13, -0.012], [0, -0.19, -0.014]], tibiaR: [0.018, 0.0155, 0.0145], heel: [0, -0.2, -0.014],
    tarsus: [[0, 0, 0], [0, -0.07, 0.01], [0, -0.14, 0.02]], tarsusR: [0.0135, 0.0125, 0.012], hex: '#2e2b29',
    foot: (parent, name) => webbedFoot(parent, name, '#3a3634', '#2a2725', 0.16, 0.14), thighColor: white,
  });
  return finish(group, cygnet ? 0.45 : 1.5);
}

export const buildWaterModels: Record<'grey-heron' | 'great-egret' | 'mallard-drake' | 'mallard-duck' | 'mute-swan' | 'swan-cygnet', LakesideModelBuilder> = {
  'grey-heron': () => heron({ egret: false, length: 1.0 }),
  'great-egret': () => heron({ egret: true, length: 1.0 }),
  'mallard-drake': () => mallard(true),
  'mallard-duck': () => mallard(false),
  'mute-swan': () => swan(false),
  'swan-cygnet': () => swan(true),
};
export type WaterKind = Extract<LakesideKind, keyof typeof buildWaterModels>;
