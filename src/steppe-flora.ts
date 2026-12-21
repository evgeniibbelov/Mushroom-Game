import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { generator, tint, twig } from './desert-flora';
import { steppe, steppeAmount } from './steppe';
import type { LabelText } from './labels';

/**
 * The steppe's plants, drawn as instanced meshes: feather grass (kovyl) and wormwood on the open plain, caragana shrubs, and the flowers of the
 * steppe meadow (red and yellow tulips, dwarf iris, nodding sage, daisies, pheasant's-eye and cornflowers) that grow in drifts, not evenly.
 * Where a species grows follows slow noise: wormwood on the dry knolls, the flowers in damper hollows, feather grass almost everywhere.
 */
export type SteppePlant = 'feather' | 'wormwood' | 'caragana' | 'tulipRed' | 'tulipYellow' | 'iris' | 'sage' | 'daisy' | 'adonis' | 'cornflower';
export interface SteppeSite { kind: SteppePlant; x: number; z: number; y: number; scale: number; yaw: number }

/** How many of each at full quality, and the size of its label: [height, radius] in metres at scale 1. */
const spec = (count: number, height: number, radius: number) => ({ count, size: [height, radius] as [number, number] });
export const steppeFlora: Record<SteppePlant, { count: number; size: [number, number] }> = {
  feather: spec(1500, 0.9, 0.4), wormwood: spec(750, 0.6, 0.45), caragana: spec(90, 1.2, 0.7),
  tulipRed: spec(750, 0.3, 0.1), tulipYellow: spec(520, 0.28, 0.1), iris: spec(380, 0.25, 0.14), sage: spec(480, 0.55, 0.12),
  daisy: spec(900, 0.3, 0.1), adonis: spec(380, 0.25, 0.12), cornflower: spec(560, 0.45, 0.1),
};

const name = (en: string, ru: string, latin: string, detailEn: string, detailRu: string): LabelText => ({ en: `${en} (${latin})`, ru: `${ru} (${latin})`, detailEn, detailRu });
export const steppePlantNames: Record<SteppePlant, LabelText> = {
  feather: name('Feather grass', 'Ковыль перистый', 'Stipa pennata', 'Tussock grass whose long silky awns stream in the wind like silver waves; the very sign of the true steppe', 'Дерновинный злак с длинными шелковистыми остями; они колышутся на ветру серебристыми волнами — настоящий признак степи'),
  wormwood: name('Wormwood', 'Полынь горькая', 'Artemisia absinthium', 'Silver-grey, finely cut leaves with a sharp bitter scent that keeps insects and grazers away', 'Серебристо-серая рассечённая листва с резким горьким запахом; её не трогают ни насекомые, ни скот'),
  caragana: name('Steppe caragana', 'Карагана кустарниковая', 'Caragana frutex', 'Low shrub of dry slopes with pale-yellow pea flowers; its roots bind the soil and fix nitrogen', 'Невысокий кустарник сухих склонов с бледно-жёлтыми мотыльковыми цветками; корни скрепляют почву и накапливают азот'),
  tulipRed: name("Schrenk's tulip", 'Тюльпан Шренка', 'Tulipa suaveolens', 'Red cup on a short stem with grey-green leaves, in bloom only a few spring weeks; the steppe turns scarlet', 'Алый бокал на невысоком стебле с сизыми листьями; цветёт несколько весенних недель, и степь краснеет'),
  tulipYellow: name('Yellow steppe tulip', 'Тюльпан степной жёлтый', 'Tulipa biebersteiniana', 'Small yellow tulip with a pointed bud; the bulb sleeps deep underground through the dry summer', 'Небольшой жёлтый тюльпан с заострённым бутоном; луковица спит глубоко под землёй всё сухое лето'),
  iris: name('Dwarf iris', 'Ирис карликовый', 'Iris pumila', 'Short sword-like leaves and a violet flower sitting almost on the ground', 'Короткие мечевидные листья и фиолетовый цветок почти у самой земли'),
  sage: name('Nodding sage', 'Шалфей поникающий', 'Salvia nutans', 'Tall spike of violet-blue flowers that nod over at the tip; bumblebees come for the nectar', 'Высокий колос сине-фиолетовых цветков с поникающей верхушкой; к нектару летят шмели'),
  daisy: name('Oxeye daisy', 'Нивяник', 'Leucanthemum vulgare', 'White petals round a yellow disc; a favourite of hoverflies and beetles', 'Белые лепестки вокруг жёлтой серединки; любимое место журчалок и жуков'),
  adonis: name("Pheasant's-eye", 'Адонис весенний (горицвет)', 'Adonis vernalis', 'Big golden flower over feathery leaves; one of the first blooms after the snow, and poisonous', 'Крупный золотистый цветок над перистыми листьями; цветёт одним из первых после снега, ядовит'),
  cornflower: name('Cornflower', 'Василёк', 'Centaurea cyanus', 'Bright blue ragged flowers on a thin grey stem, among the dry grass', 'Ярко-синие бахромчатые цветки на тонком сером стебле среди сухой травы'),
};

// --- Noise ---------------------------------------------------------------------------------------------------------------

const hash = (ix: number, iz: number, seed: number): number => { let h = (ix * 374761393 + iz * 668265263 + seed * 2246822519) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Smooth value noise in 0..1 at the given wavelength (m). */
export function steppeNoise(x: number, z: number, wavelength: number, seed: number): number {
  const u = x / wavelength, v = z / wavelength, ix = Math.floor(u), iz = Math.floor(v), fx = u - ix, fz = v - iz, sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz, seed), b = hash(ix + 1, iz, seed), c = hash(ix, iz + 1, seed), d = hash(ix + 1, iz + 1, seed);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

// --- Shapes --------------------------------------------------------------------------------------------------------------

/** A curved stalk or awn: a few straight pieces, the heading sinking by `bend` after each. */
function arc(parts: THREE.BufferGeometry[], at: THREE.Vector3, heading: THREE.Vector3, length: number, radius: number, bend: number, segments: number, color: string, random: () => number): THREE.Vector3 {
  const direction = heading.clone().normalize(), position = at.clone();
  for (let segment = 0; segment < segments; segment++) {
    parts.push(twig(length / segments, radius * (1 - segment * 0.5 / segments), direction, position, color, random, 0.6, 3));
    position.addScaledVector(direction, length / segments); direction.y -= bend; direction.normalize();
  }
  return position;
}
/** A flat leaf blade: a strip of two quads rising from `at`, leaning toward `lean` and drooping at the tip. Double-sided material. */
function blade(at: THREE.Vector3, yaw: number, length: number, width: number, lean: number, droop: number, color: string, random: () => number): THREE.BufferGeometry {
  const positions: number[] = [], index: number[] = [], rows = 3;
  for (let row = 0; row <= rows; row++) {
    const t = row / rows, half = width * 0.5 * (1 - t * t * 0.85), out = length * t * Math.sin(lean) - droop * t * t * length * 0.5, up = length * t * Math.cos(lean) - droop * t * t * length * 0.2;
    positions.push(-half, up, out, half, up, out);
    if (row) index.push((row - 1) * 2, (row - 1) * 2 + 1, row * 2, (row - 1) * 2 + 1, row * 2 + 1, row * 2);
  }
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); geometry.setIndex(index);
  geometry.rotateY(yaw); geometry.translate(at.x, at.y, at.z); geometry.computeVertexNormals();
  return tint(geometry.toNonIndexed(), color, 0.14, random);
}
const blob = (at: THREE.Vector3, radius: number, scale: [number, number, number], color: string, random: () => number, jitter = 0.12): THREE.BufferGeometry =>
  tint(new THREE.IcosahedronGeometry(radius, 0).scale(...scale).translate(at.x, at.y, at.z).toNonIndexed(), color, jitter, random);
const disc = (at: THREE.Vector3, radius: number, sides: number, tilt: number, yaw: number, color: string, random: () => number): THREE.BufferGeometry =>
  tint(new THREE.CircleGeometry(radius, sides).rotateX(-Math.PI / 2 + tilt).rotateY(yaw).translate(at.x, at.y, at.z).toNonIndexed(), color, 0.06, random);
const ring = (random: () => number) => random() * Math.PI * 2;
const direction = (angle: number, tilt: number) => new THREE.Vector3(Math.sin(tilt) * Math.cos(angle), Math.cos(tilt), Math.sin(tilt) * Math.sin(angle));

function featherGrass(random: () => number): THREE.BufferGeometry {
  // A tussock of fine leaves, from which rise stalks ending in long, pale, silky awns that curve over in the wind.
  const parts: THREE.BufferGeometry[] = [], origin = new THREE.Vector3();
  for (let index = 0; index < 12; index++) arc(parts, origin.clone().add(new THREE.Vector3((random() - 0.5) * 0.06, 0, (random() - 0.5) * 0.06)), direction(ring(random), 0.12 + random() * 0.4), 0.4 + random() * 0.3, 0.0045, 0.2, 2, random() > 0.35 ? '#a9ab62' : '#c4b878', random);
  for (let stalk = 0; stalk < 5; stalk++) {
    const angle = ring(random), lean = 0.08 + random() * 0.22, top = arc(parts, new THREE.Vector3((random() - 0.5) * 0.05, 0, (random() - 0.5) * 0.05), direction(angle, lean), 0.5 + random() * 0.3, 0.004, 0.12, 2, '#b9b074', random);
    for (let awn = 0; awn < 2; awn++) arc(parts, top, direction(angle + (random() - 0.5) * 0.7, 0.55 + random() * 0.35), 0.3 + random() * 0.22, 0.0028, 0.32, 3, random() > 0.4 ? '#f1ecd9' : '#dcd6bb', random);
  }
  return mergeGeometries(parts)!;
}

function wormwood(random: () => number): THREE.BufferGeometry {
  // A rounded clump of grey-green stems, each ending in a cushion of finely cut silver leaves.
  const parts: THREE.BufferGeometry[] = [];
  for (let index = 0; index < 20; index++) {
    const angle = ring(random), tilt = 0.15 + random() * 0.85, top = arc(parts, new THREE.Vector3((random() - 0.5) * 0.06, 0, (random() - 0.5) * 0.06), direction(angle, tilt), 0.28 + random() * 0.3, 0.007, 0.2, 2, '#8a8f6a', random);
    parts.push(blob(top, 0.075 + random() * 0.05, [1.2, 0.85, 1.2], random() > 0.5 ? '#aab5a0' : '#bdc4b0', random, 0.16));
  }
  for (let index = 0; index < 6; index++) parts.push(blob(new THREE.Vector3((random() - 0.5) * 0.3, 0.12 + random() * 0.25, (random() - 0.5) * 0.3), 0.1, [1.1, 0.8, 1.1], '#a3ae98', random, 0.14));
  return mergeGeometries(parts)!;
}

function caragana(random: () => number): THREE.BufferGeometry {
  // A twiggy, spreading shrub of olive-green stems with small paired leaves and a few pale-yellow flowers.
  const parts: THREE.BufferGeometry[] = [];
  for (let index = 0; index < 22; index++) {
    const angle = ring(random), tilt = 0.12 + random() * 0.6, start = new THREE.Vector3((random() - 0.5) * 0.12, 0, (random() - 0.5) * 0.12);
    const top = arc(parts, start, direction(angle, tilt), 0.7 + random() * 0.55, 0.011, 0.12, 3, random() > 0.5 ? '#6d7a3c' : '#847a46', random);
    parts.push(blob(top, 0.085, [1.3, 0.8, 1.3], '#6f9a42', random, 0.2));
    const middle = start.clone().lerp(top, 0.55); parts.push(blob(middle, 0.06, [1.2, 0.8, 1.2], '#7aa44a', random, 0.2));
    if (random() > 0.55) parts.push(blob(top.clone().add(new THREE.Vector3(0.03, 0.04, 0)), 0.026, [1, 1.3, 1], '#ecd75a', random, 0.1));
  }
  return mergeGeometries(parts)!;
}

function tulip(random: () => number, petal: string, base: string, height: number, pointed: boolean): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [], stem = height * (0.8 + random() * 0.3), lean = (random() - 0.5) * 0.18, angle = ring(random);
  const top = arc(parts, new THREE.Vector3(), direction(angle, Math.abs(lean)), stem, 0.0042, 0.04, 2, '#6f9a4a', random);
  for (let leaf = 0; leaf < 3; leaf++) parts.push(blade(new THREE.Vector3(), angle + leaf * 2.1 + random() * 0.6, stem * 0.9, 0.034, 0.5 + random() * 0.3, 0.9, '#7a9a82', random));
  const cup = new THREE.SphereGeometry(0.026, 6, 4).scale(0.85, pointed ? 1.9 : 1.55, 0.85).translate(top.x, top.y + 0.02, top.z);
  parts.push(tint(cup.toNonIndexed(), petal, 0.1, random));
  parts.push(blob(new THREE.Vector3(top.x, top.y - 0.012, top.z), 0.014, [1, 0.8, 1], base, random, 0.04));
  return mergeGeometries(parts)!;
}

function iris(random: () => number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let leaf = 0; leaf < 6; leaf++) parts.push(blade(new THREE.Vector3((random() - 0.5) * 0.03, 0, (random() - 0.5) * 0.03), ring(random), 0.18 + random() * 0.1, 0.014, 0.35 + random() * 0.4, 0.5, '#7aa05a', random));
  const base = new THREE.Vector3((random() - 0.5) * 0.03, 0.1, (random() - 0.5) * 0.03), top = arc(parts, base.clone().setY(0), direction(ring(random), 0.08), 0.12 + random() * 0.05, 0.0035, 0.05, 2, '#7a9a54', random);
  for (let fall = 0; fall < 3; fall++) { const a = fall * 2.1 + random() * 0.4; parts.push(blob(new THREE.Vector3(top.x + Math.cos(a) * 0.026, top.y - 0.004, top.z + Math.sin(a) * 0.026), 0.024, [1.1, 0.35, 0.8], fall ? '#6a3f9c' : '#7a4cac', random, 0.1)); }
  for (let standard = 0; standard < 3; standard++) { const a = standard * 2.1 + 1.0; parts.push(blob(new THREE.Vector3(top.x + Math.cos(a) * 0.01, top.y + 0.026, top.z + Math.sin(a) * 0.01), 0.02, [0.6, 1.3, 0.6], '#8d62b8', random, 0.1)); }
  return mergeGeometries(parts)!;
}

function sage(random: () => number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [], angle = ring(random);
  for (let leaf = 0; leaf < 4; leaf++) parts.push(blade(new THREE.Vector3(), angle + leaf * 1.6, 0.16, 0.05, 1.0, 0.6, '#6f8a5a', random));
  const top = arc(parts, new THREE.Vector3(), direction(angle, 0.05), 0.42 + random() * 0.2, 0.0045, 0.05, 3, '#6a7e48', random);
  const steps = 6, tall = top.y;
  for (let whorl = 0; whorl < steps; whorl++) {
    const t = 0.42 + 0.58 * whorl / steps, height = tall * t, droop = whorl === steps - 1 ? 1 : 0;
    for (const side of [-1, 1]) parts.push(blob(new THREE.Vector3(top.x * t + side * 0.022, height, top.z * t + side * 0.006), 0.017, [1, 0.9, 1.2], whorl % 2 ? '#6c58b8' : '#7a63c4', random, 0.1));
    void droop;
  }
  parts.push(blob(new THREE.Vector3(top.x + 0.012, top.y + 0.014, top.z), 0.014, [1, 1.4, 1], '#7a63c4', random, 0.1));
  return mergeGeometries(parts)!;
}

function daisy(random: () => number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [], angle = ring(random), top = arc(parts, new THREE.Vector3(), direction(angle, 0.1 + random() * 0.12), 0.22 + random() * 0.1, 0.0035, 0.05, 2, '#6f9a4a', random);
  for (let leaf = 0; leaf < 2; leaf++) parts.push(blade(new THREE.Vector3(), angle + leaf * 3, 0.1, 0.02, 0.9, 0.7, '#6f9a4a', random));
  const tilt = 0.35 + random() * 0.5;
  parts.push(disc(top.clone().setY(top.y + 0.004), 0.034, 9, tilt, angle, '#f4f3ea', random));
  parts.push(disc(top.clone().setY(top.y + 0.008), 0.013, 7, tilt, angle, '#e6b320', random));
  return mergeGeometries(parts)!;
}

function adonis(random: () => number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [], angle = ring(random), top = arc(parts, new THREE.Vector3(), direction(angle, 0.08), 0.16 + random() * 0.07, 0.0035, 0.05, 2, '#6f9a4a', random);
  for (let frond = 0; frond < 5; frond++) arc(parts, new THREE.Vector3(0, 0.03 + frond * 0.03, 0).add(top.clone().multiplyScalar(0.2 + frond * 0.1).setY(0)), direction(angle + frond * 1.3, 0.9 + random() * 0.3), 0.07, 0.0022, 0.1, 2, '#5f9a3e', random);
  const tilt = 0.25 + random() * 0.3;
  parts.push(disc(top.clone().setY(top.y + 0.004), 0.04, 12, tilt, angle, '#f2c61a', random));
  parts.push(disc(top.clone().setY(top.y + 0.01), 0.013, 7, tilt, angle, '#a8761c', random));
  return mergeGeometries(parts)!;
}

function cornflower(random: () => number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [], angle = ring(random), top = arc(parts, new THREE.Vector3(), direction(angle, 0.12 + random() * 0.1), 0.34 + random() * 0.14, 0.0032, 0.08, 3, '#8a9a6a', random);
  for (let leaf = 0; leaf < 3; leaf++) parts.push(blade(new THREE.Vector3(0, 0.02 + leaf * 0.06, 0), angle + leaf * 2.1, 0.09, 0.012, 1.1, 0.4, '#8fa078', random));
  parts.push(blob(top, 0.012, [1, 0.9, 1], '#4a3a78', random, 0.05));
  for (let petal = 0; petal < 7; petal++) { const a = petal / 7 * Math.PI * 2; parts.push(blob(top.clone().add(new THREE.Vector3(Math.cos(a) * 0.022, 0.006, Math.sin(a) * 0.022)), 0.011, [0.6, 0.5, 1.6], petal % 2 ? '#2f5fd0' : '#3a6ee0', random, 0.08)); }
  return mergeGeometries(parts)!;
}

// --- Where things grow ---------------------------------------------------------------------------------------------------

/**
 * Plans the steppe's plants. `accept` says whether a point is open ground (clear of trees, bushes, water, the mountain); `density` scales every
 * count (a lower figure on weak machines). Species follow slow noise so they come in drifts: wormwood on dry knolls, flowers in hollows.
 */
export function planSteppeSites(ground: (x: number, z: number) => number, random: () => number, accept: (x: number, z: number) => boolean, density = 1): SteppeSite[] {
  const sites: SteppeSite[] = [];
  const draw = (kind: SteppePlant, chance: (x: number, z: number, amount: number) => number, scale: [number, number]): void => {
    const target = Math.round(steppeFlora[kind].count * density);
    let placed = 0;
    for (let attempt = 0; attempt < target * 60 && placed < target; attempt++) {
      const x = steppe.x0 + 3 + random() * (steppe.x1 - steppe.x0 - 6), z = steppe.z0 + 3 + random() * (steppe.z1 - steppe.z0 - 6), amount = steppeAmount(x, z);
      if (amount < 0.4 || random() > chance(x, z, amount) || !accept(x, z)) continue;
      sites.push({ kind, x, z, y: ground(x, z), scale: scale[0] + random() * (scale[1] - scale[0]), yaw: random() * Math.PI * 2 }); placed++;
    }
  };
  const dry = (x: number, z: number) => steppeNoise(x, z, 70, 11) * 0.65 + steppeNoise(x, z, 22, 12) * 0.35;
  const damp = (x: number, z: number) => 1 - dry(x, z);
  /** A drift: noise made sharp so there are bare gaps between thick patches. */
  const drift = (x: number, z: number, seed: number, wavelength: number, edge: number) => { const n = steppeNoise(x, z, wavelength, seed) * 0.7 + steppeNoise(x, z, wavelength * 0.4, seed + 1) * 0.3; return Math.min(1, Math.max(0, (n - edge) / 0.18)); };
  draw('feather', (x, z, amount) => (0.25 + 0.75 * drift(x, z, 21, 40, 0.3)) * amount, [0.75, 1.35]);
  draw('wormwood', (x, z) => Math.pow(dry(x, z), 2.4) * 1.6, [0.7, 1.3]);
  draw('caragana', (x, z) => drift(x, z, 31, 90, 0.5), [0.8, 1.35]);
  draw('tulipRed', (x, z) => damp(x, z) * drift(x, z, 41, 45, 0.45), [0.85, 1.2]);
  draw('tulipYellow', (x, z) => damp(x, z) * drift(x, z, 43, 50, 0.5), [0.85, 1.2]);
  draw('iris', (x, z) => drift(x, z, 51, 38, 0.52), [0.8, 1.25]);
  draw('sage', (x, z) => drift(x, z, 61, 42, 0.45) * (0.4 + 0.6 * dry(x, z)), [0.8, 1.3]);
  draw('daisy', (x, z) => damp(x, z) * drift(x, z, 71, 35, 0.4), [0.8, 1.3]);
  draw('adonis', (x, z) => drift(x, z, 81, 48, 0.55), [0.85, 1.2]);
  draw('cornflower', (x, z) => damp(x, z) * drift(x, z, 91, 30, 0.42), [0.8, 1.3]);
  return sites;
}

/** Builds the steppe's plants as instanced meshes and adds them to `parent`. */
export function buildSteppeFlora(parent: THREE.Object3D, sites: SteppeSite[], seed = 5): THREE.Group {
  const group = new THREE.Group(); group.name = 'steppe-flora';
  const random = generator(seed);
  const shapes: Record<SteppePlant, THREE.BufferGeometry> = {
    feather: featherGrass(random), wormwood: wormwood(random), caragana: caragana(random),
    tulipRed: tulip(random, '#d4281c', '#2a1810', 0.3, false), tulipYellow: tulip(random, '#f0cb2a', '#7a5a10', 0.28, true),
    iris: iris(random), sage: sage(random), daisy: daisy(random), adonis: adonis(random), cornflower: cornflower(random),
  };
  const matrix = new THREE.Matrix4(), rotation = new THREE.Quaternion(), position = new THREE.Vector3(), scale = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (const kind of Object.keys(shapes) as SteppePlant[]) {
    const list = sites.filter(site => site.kind === kind);
    if (!list.length) continue;
    // One mesh cannot share a single shape across all its plants without looking cloned, so the shape is flipped, stretched and turned per plant.
    const mesh = new THREE.InstancedMesh(shapes[kind], new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), list.length);
    mesh.name = `steppe-${kind}`; mesh.castShadow = kind === 'caragana'; mesh.receiveShadow = true;
    list.forEach((site, index) => {
      rotation.setFromAxisAngle(up, site.yaw);
      position.set(site.x, site.y - 0.01, site.z);
      const stretch = 0.85 + ((index * 7919) % 100) / 100 * 0.35, flip = index % 2 ? 1 : -1;
      scale.set(site.scale * flip, site.scale * stretch, site.scale);
      matrix.compose(position, rotation, scale); mesh.setMatrixAt(index, matrix);
    });
    mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere(); group.add(mesh);
  }
  parent.add(group);
  return group;
}
