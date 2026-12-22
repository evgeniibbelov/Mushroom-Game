import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildDryFruitMarks, buildDryPlant, dryKinds, drySpecies } from './dry-berries';
import type { DryKind } from './dry-berries';

export type BerryKind = 'blueberry' | 'lingonberry' | 'raspberry' | 'strawberry' | 'stonebramble' | 'cloudberry' | 'bogbilberry' | 'cranberry' | 'baneberry' | 'daphne' | DryKind;
export type LeafStyle = 'oval' | 'lance' | 'serrate' | 'lobed';
export type BerryShape = 'round' | 'drupelets' | 'strawberry';

export interface BerrySpecies {
  english: string;
  russian: string;
  latin: string;
  edible: boolean;
  /** Berry colour (photographed ripe fruit) and leaf tint when there is no leaf photo. */
  berry: string;
  leaf: string;
  /** Leaf photograph in /assets/berries, cropped from the references listed in ASSET_CREDITS.md. */
  texture?: string;
  leafStyle: LeafStyle;
  shape: BerryShape;
  /** The fruit stands up on its stalk (calyx at the bottom) instead of hanging. */
  upright?: boolean;
  /** Number of patches in the forest, plants per patch, berries per plant. */
  patches: number;
  plants: [number, number];
  berries: [number, number];
  /** Fruit radius in metres. */
  size: number;
  /** Grams per berry. */
  grams: number;
  /** Radius around the plant centre that counts as "aiming at" the plant. */
  reach: number;
  /** Centre height of the aiming sphere. */
  centre: number;
  /** Size of the whole plant and its fruit relative to the template. */
  plantScale?: number;
  /** Plants that come in several sizes: one template per size (small to large), the chance of each, and the aiming sphere's growth with it. The fruit count follows the template. */
  sizes?: { chance: number; grow: number }[];
  /** Least distance between patches. */
  spacing?: number;
  roughness: number;
  habitats: readonly string[];
  /** Round fruit: height over width (default 0.9), a waxy bloom over the skin, lengthwise stripes, and small extras such as a stalk stub or sepals. */
  stretch?: number;
  bloom?: { color: string; amount: number };
  stripes?: { count: number; color: string; amount: number };
  marks?: readonly ('stalk' | 'crown' | 'scar' | 'calyx' | 'sepals' | 'glochids')[];
}

export const berrySpecies: Record<BerryKind, BerrySpecies> = {
  blueberry: { english: 'Bilberry', russian: 'Черника', latin: 'Vaccinium myrtillus', edible: true, berry: '#38457a', leaf: '#6fa23c', texture: 'blueberry-leaf', leafStyle: 'oval', shape: 'round', patches: 9, plants: [4, 7], berries: [8, 13], size: 0.0055, grams: 1, reach: 0.34, centre: 0.2, roughness: 0.8, habitats: ['woodland', 'dense'] },
  lingonberry: { english: 'Lingonberry', russian: 'Брусника', latin: 'Vaccinium vitis-idaea', edible: true, berry: '#b3182c', leaf: '#356a2f', texture: 'lingonberry-leaf', leafStyle: 'oval', shape: 'round', patches: 8, plants: [5, 8], berries: [5, 9], size: 0.0050, grams: 0.7, reach: 0.26, centre: 0.1, roughness: 0.3, habitats: ['woodland', 'dense', 'sparse'] },
  raspberry: { english: 'Wild raspberry', russian: 'Малина', latin: 'Rubus idaeus', edible: true, berry: '#b51f45', leaf: '#5e9140', texture: 'raspberry-leaf', leafStyle: 'serrate', shape: 'drupelets', patches: 7, plants: [3, 5], berries: [6, 10], size: 0.0095, grams: 4, reach: 0.5, centre: 0.7, roughness: 0.5, habitats: ['sparse', 'woodland'] },
  strawberry: { english: 'Wild strawberry', russian: 'Земляника', latin: 'Fragaria vesca', edible: true, berry: '#d3222a', leaf: '#5c9a3d', texture: 'strawberry-leaf', leafStyle: 'serrate', shape: 'strawberry', patches: 8, plants: [5, 9], berries: [3, 6], size: 0.0070, grams: 3, reach: 0.26, centre: 0.06, roughness: 0.4, habitats: ['meadow', 'sparse'] },
  stonebramble: { english: 'Stone bramble', russian: 'Костяника', latin: 'Rubus saxatilis', edible: true, berry: '#d8241d', leaf: '#4f8a3a', texture: 'stonebramble-leaf', leafStyle: 'serrate', shape: 'drupelets', patches: 8, plants: [4, 7], berries: [3, 6], size: 0.0062, grams: 2, reach: 0.3, centre: 0.14, roughness: 0.22, habitats: ['woodland', 'sparse', 'dense'] },
  cloudberry: { english: 'Cloudberry', russian: 'Морошка', latin: 'Rubus chamaemorus', edible: true, berry: '#e2872c', leaf: '#3f7a35', texture: 'cloudberry-leaf', leafStyle: 'lobed', shape: 'drupelets', upright: true, patches: 10, plants: [2, 4], berries: [2, 3], size: 0.0105, grams: 4, reach: 0.26, centre: 0.1, spacing: 2, roughness: 0.45, habitats: ['bog'] },
  bogbilberry: { english: 'Bog bilberry', russian: 'Голубика', latin: 'Vaccinium uliginosum', edible: true, berry: '#2e3a63', leaf: '#6a9a74', texture: 'bogbilberry-leaf', leafStyle: 'oval', shape: 'round', patches: 7, plants: [3, 5], berries: [8, 14], size: 0.0062, grams: 1.2, reach: 0.42, centre: 0.3, spacing: 3.2, roughness: 0.78, habitats: ['bog'] },
  cranberry: { english: 'Small cranberry', russian: 'Клюква', latin: 'Vaccinium oxycoccos', edible: true, berry: '#b3152a', leaf: '#3a6a38', texture: 'cranberry-leaf', leafStyle: 'oval', shape: 'round', patches: 28, plants: [2, 3], berries: [4, 8], plantScale: 2, size: 0.0058, grams: 0.9, reach: 0.22, centre: 0.03, roughness: 0.25, habitats: ['bog'] },
  baneberry: { english: 'Herb Paris (baneberry)', russian: 'Вороний глаз', latin: 'Paris quadrifolia', edible: false, berry: '#16121f', leaf: '#4c8a3b', leafStyle: 'oval', shape: 'round', upright: true, patches: 5, plants: [3, 5], berries: [3, 4], size: 0.0075, grams: 1.2, reach: 0.22, centre: 0.18, roughness: 0.45, habitats: ['woodland', 'dense'] },
  daphne: { english: 'Mezereon', russian: 'Волчье лыко', latin: 'Daphne mezereum', edible: false, berry: '#d11a2a', leaf: '#6fa04c', leafStyle: 'lance', shape: 'round', patches: 5, plants: [2, 4], berries: [10, 16], size: 0.0045, grams: 0.5, reach: 0.32, centre: 0.4, roughness: 0.3, habitats: ['woodland', 'dense'] },
  ...drySpecies,
};
export const berryKinds = Object.keys(berrySpecies) as BerryKind[];
/** Kinds of the open biomes (desert, savanna, steppe), which grow where the world's zones say rather than in the forest's habitats. */
export const zoneKinds: readonly BerryKind[] = dryKinds;
export const bogKinds: readonly BerryKind[] = ['cloudberry', 'bogbilberry', 'cranberry'];

/** Berries taken by one pick. */
/** Berries drawn larger on the bush than their true size so they are easy to spot; the berries held in the hand keep `size`. */
const plantBerryBoost: Partial<Record<BerryKind, number>> = { bogbilberry: 1.6 };
export const berriesPerPick = 4;
export const berryPickReach = 3.2;
export const berryPickPoints = { edible: 2, poisonous: -10 } as const;

export interface BerrySlot { position: THREE.Vector3; rotation: THREE.Quaternion; picked: boolean; index: number }
export interface BerryPlant {
  kind: BerryKind;
  x: number;
  z: number;
  yaw: number;
  scale: number;
  /** Which size template of a multi-size kind this plant uses, and how much larger its aiming sphere is. */
  variant?: number;
  grow?: number;
  slots: BerrySlot[];
}

export interface BerryPick { kind: BerryKind; count: number; grams: number; edible: boolean; points: number; slots?: BerrySlot[] }

/** Deterministic pseudo-random sequence so a plant model never changes between runs. */
function sequence(seed: number): () => number {
  let state = seed >>> 0;
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
}

function tint(geometry: THREE.BufferGeometry, color: THREE.Color, shade = 1): THREE.BufferGeometry {
  const count = geometry.getAttribute('position').count, values = new Float32Array(count * 3);
  for (let index = 0; index < count; index++) values.set([color.r * shade, color.g * shade, color.b * shade], index * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(values, 3));
  return geometry;
}

/** Half-width profile and tooth pattern of each leaf outline, as seen on the reference photographs. */
function leafOutline(style: LeafStyle, ratio: number): THREE.Vector2[] {
  const points: THREE.Vector2[] = [];
  if (style === 'lobed') {
    // Rounded, kidney-shaped blade with five shallow lobes and a notch where the stalk joins.
    const steps = 60;
    for (let step = 0; step <= steps; step++) {
      const angle = -Math.PI / 2 + 0.3 + (step / steps) * (Math.PI * 2 - 0.6);
      const lobe = 1 + 0.12 * Math.cos((angle + Math.PI / 2) * 5), tooth = 1 - 0.04 * ((step * 7) % 3) / 2;
      points.push(new THREE.Vector2(Math.cos(angle) * lobe * tooth, 0.5 + Math.sin(angle) * lobe * tooth * 0.5));
    }
    return points.map(point => new THREE.Vector2(point.x, point.y * ratio * 2));
  }
  const rows = 14, teeth = style === 'serrate';
  const profile = (t: number) => style === 'lance' ? Math.sin(Math.PI * Math.pow(t, 0.9)) * 0.32 : Math.sin(Math.PI * Math.pow(t, style === 'serrate' ? 0.7 : 0.8)) * (style === 'oval' ? 1 : 1);
  const side = (sign: number) => {
    const out: THREE.Vector2[] = [];
    for (let row = 0; row <= rows; row++) {
      const t = row / rows;
      let width = profile(t);
      if (teeth && row > 0 && row < rows) width *= row % 2 ? 1.0 : 0.86;
      out.push(new THREE.Vector2(sign * width, t * ratio * 2));
    }
    return out;
  };
  return [...side(1), ...side(-1).reverse().slice(1)];
}

/** One leaf blade, fanned from its centre, with the photograph mapped across it, a fold down the midrib and a slight droop. */
function leafGeometry(style: LeafStyle, ratio: number, fold: number): THREE.BufferGeometry {
  const outline = leafOutline(style, ratio);
  const centre = new THREE.Vector2(0, ratio);
  let minX = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const point of outline) { minX = Math.min(minX, point.x); maxX = Math.max(maxX, point.x); maxY = Math.max(maxY, point.y); }
  const positions: number[] = [], uvs: number[] = [];
  const vertex = (point: THREE.Vector2) => {
    const z = -Math.abs(point.x) * fold - Math.max(0, point.y - ratio * 1.1) * 0.12;
    positions.push(point.x, z, -point.y + 0);
    uvs.push(0.1 + 0.8 * (point.x - minX) / (maxX - minX || 1), 0.1 + 0.8 * (point.y / (maxY || 1)));
  };
  for (let index = 0; index < outline.length; index++) {
    vertex(centre); vertex(outline[index]); vertex(outline[(index + 1) % outline.length]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  // The blade is built in the x/z plane running along -z; turn it so its tip points to +y like a standing leaf and the face looks outward.
  geometry.rotateX(Math.PI / 2);
  geometry.computeVertexNormals();
  return geometry;
}

export class PlantBuilder {
  readonly stems: THREE.BufferGeometry[] = [];
  readonly leaves: THREE.BufferGeometry[] = [];
  readonly slots: { position: THREE.Vector3; rotation: THREE.Quaternion }[] = [];
  private readonly shapes = new Map<string, THREE.BufferGeometry>();
  private readonly leafColor: THREE.Color;
  private readonly textured: boolean;
  private readonly style: LeafStyle;
  private readonly random: () => number;

  constructor(species: BerrySpecies, random: () => number) {
    this.leafColor = new THREE.Color(species.texture ? '#ffffff' : species.leaf);
    this.textured = !!species.texture; this.style = species.leafStyle; this.random = random;
  }

  stem(from: THREE.Vector3, to: THREE.Vector3, radius: number, color = '#5b6b3a'): void {
    const length = from.distanceTo(to);
    const geometry = new THREE.CylinderGeometry(radius * 0.7, radius, length, 5, 1).toNonIndexed();
    const quaternion = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
    geometry.applyQuaternion(quaternion).translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
    this.stems.push(tint(geometry, new THREE.Color(color), 0.9 + this.random() * 0.2));
  }

  /** Leaf with its base at `at`; `size` is the half-width, `ratio` the length over the width, `pitch` lifts the tip above horizontal. */
  leaf(at: THREE.Vector3, size: number, yaw: number, pitch: number, ratio = 1.6, roll = 0): void {
    const key = `${ratio.toFixed(2)}`;
    let blade = this.shapes.get(key);
    if (!blade) { blade = leafGeometry(this.style, ratio, this.style === 'serrate' ? 0.22 : 0.16); this.shapes.set(key, blade); }
    const geometry = blade.clone();
    // The blade lies along +y after leafGeometry; lay it flat along +z, then pitch and turn it about the stem.
    geometry.scale(size, size, size);
    geometry.rotateX(-Math.PI / 2 + pitch).rotateZ(roll).rotateY(yaw).translate(at.x, at.y, at.z);
    const shade = (this.textured ? 0.78 : 0.7) + this.random() * 0.3;
    this.leaves.push(tint(geometry, this.leafColor, shade));
  }

  berry(at: THREE.Vector3, rotation = new THREE.Quaternion()): void { this.slots.push({ position: at.clone(), rotation }); }

  build(): { stems: THREE.BufferGeometry | undefined; leaves: THREE.BufferGeometry } {
    const merge = (parts: THREE.BufferGeometry[]) => {
      const prepared = parts.map(part => { const copy = part.index ? part.toNonIndexed() : part; return copy; });
      for (const part of prepared) if (!part.getAttribute('uv')) part.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(part.getAttribute('position').count * 2), 2));
      const merged = mergeGeometries(prepared, false)!;
      merged.computeVertexNormals();
      return merged;
    };
    return { stems: this.stems.length ? merge(this.stems) : undefined, leaves: merge(this.leaves) };
  }
}

interface PlantTemplate { stems?: THREE.BufferGeometry; leaves: THREE.BufferGeometry; slots: { position: THREE.Vector3; rotation: THREE.Quaternion }[] }

const hangingTilt = (random: () => number) => new THREE.Quaternion().setFromEuler(new THREE.Euler((random() - 0.5) * 0.5, random() * Math.PI * 2, (random() - 0.5) * 0.5));
const uprightTilt = (random: () => number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI + (random() - 0.5) * 0.3, random() * Math.PI * 2, (random() - 0.5) * 0.3));

/** Builds the shape of one plant, standing at the origin and facing +y. Sizes are in metres, taken from field measurements and the reference photographs. */
export function buildPlantTemplate(kind: BerryKind, variant = 0): PlantTemplate {
  const species = berrySpecies[kind], random = sequence(kind.length * 7919 + kind.charCodeAt(0) * 104729 + kind.charCodeAt(3) * 31 + variant * 6151);
  const plant = new PlantBuilder(species, random);
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const around = (index: number, count: number) => (index / count) * Math.PI * 2 + (random() - 0.5) * 0.5;
  const hang = () => hangingTilt(random);
  if (zoneKinds.includes(kind)) {
    buildDryPlant(kind as DryKind, plant, random, variant);
  } else if (kind === 'blueberry') {
    // Many upright, green, angular twigs 25-40 cm tall, with alternate light-green leaves and nodding berries in the leaf axils.
    for (let stem = 0; stem < 9; stem++) {
      const angle = around(stem, 9), lean = 0.05 + random() * 0.12, height = 0.26 + random() * 0.14;
      const top = v(Math.cos(angle) * lean, height, Math.sin(angle) * lean);
      plant.stem(v(0, 0, 0), top, 0.0022, '#6f8a3a');
      for (let node = 1; node <= 9; node++) {
        const t = node / 9, at = v(top.x * t, top.y * t, top.z * t), turn = node * 2.4 + stem;
        plant.leaf(at, 0.0095, turn, 0.55 + random() * 0.35, 1.8);
        plant.leaf(at, 0.0095, turn + 2.9, 0.45 + random() * 0.35, 1.8);
        if (node >= 3 && node % 2 === 1 && random() < 0.7) {
          const hung = v(at.x + Math.cos(turn) * 0.014, at.y - 0.012, at.z + Math.sin(turn) * 0.014);
          plant.stem(at, hung, 0.0007, '#9a7a5a'); plant.berry(hung.clone().setY(hung.y - 0.004), hang());
        }
      }
    }
  } else if (kind === 'lingonberry') {
    // Low creeping evergreen mat: short stems packed with glossy oval leaves, berries in a nodding cluster at the tip.
    for (let stem = 0; stem < 8; stem++) {
      const angle = around(stem, 8), lean = 0.05 + random() * 0.08, height = 0.12 + random() * 0.07;
      const top = v(Math.cos(angle) * lean, height, Math.sin(angle) * lean);
      plant.stem(v(0, 0, 0), top, 0.0016, '#6a4a30');
      for (let node = 1; node <= 11; node++) {
        const t = node / 11, at = v(top.x * t, top.y * t, top.z * t);
        plant.leaf(at, 0.0065, node * 2.2 + stem, 0.35 + random() * 0.4, 1.55);
      }
      if (stem % 2 === 0) for (let berry = 0; berry < 3; berry++) {
        const dropped = v(top.x + Math.cos(berry * 2.1) * 0.012, top.y - 0.012 - berry * 0.006, top.z + Math.sin(berry * 2.1) * 0.012);
        plant.stem(top, dropped, 0.0006, '#9a5a4a'); plant.berry(dropped.clone().setY(dropped.y - 0.004), hang());
      }
    }
  } else if (kind === 'raspberry') {
    // Arching biennial canes with compound leaves of three or five toothed leaflets and berries hanging below them.
    for (let cane = 0; cane < 5; cane++) {
      const angle = around(cane, 5), height = 0.85 + random() * 0.3, arch = 0.18 + random() * 0.2;
      const middle = v(Math.cos(angle) * arch * 0.35, height * 0.6, Math.sin(angle) * arch * 0.35);
      const top = v(Math.cos(angle) * arch, height, Math.sin(angle) * arch);
      plant.stem(v(0, 0, 0), middle, 0.0045, '#8a6a48'); plant.stem(middle, top, 0.0035, '#8a6a48');
      for (let node = 1; node <= 6; node++) {
        const at = node <= 3 ? middle.clone().multiplyScalar(node / 3) : middle.clone().lerp(top, (node - 3) / 3);
        const turn = angle + (node % 2 ? 0.9 : -0.9);
        plant.stem(at, at.clone().add(v(Math.cos(turn) * 0.05, 0.015, Math.sin(turn) * 0.05)), 0.0012, '#7a8a4a');
        const base = at.clone().add(v(Math.cos(turn) * 0.05, 0.015, Math.sin(turn) * 0.05));
        plant.leaf(base, 0.03, turn, 0.2 + random() * 0.3, 1.5);
        plant.leaf(base, 0.022, turn + 1.0, 0.25, 1.4); plant.leaf(base, 0.022, turn - 1.0, 0.25, 1.4);
        if (node >= 3 && random() < 0.7) {
          const hung = at.clone().add(v(Math.cos(turn + 1.7) * 0.03, -0.04, Math.sin(turn + 1.7) * 0.03));
          plant.stem(at, hung.clone().setY(hung.y + 0.016), 0.001, '#8a9a58'); plant.berry(hung, hang());
        }
      }
    }
  } else if (kind === 'strawberry') {
    // Rosette of trifoliate leaves on hairy stalks, with berries on slender stalks held among them.
    for (let leafIndex = 0; leafIndex < 8; leafIndex++) {
      const angle = around(leafIndex, 8), reach = 0.04 + random() * 0.05, top = v(Math.cos(angle) * reach, 0.07 + random() * 0.03, Math.sin(angle) * reach);
      plant.stem(v(0, 0.01, 0), top, 0.0014, '#8a9a58');
      for (let leaflet = 0; leaflet < 3; leaflet++) plant.leaf(top, 0.017, angle + (leaflet - 1) * 1.0, 0.1 + random() * 0.25, 1.25);
    }
    for (let berry = 0; berry < 6; berry++) {
      const angle = around(berry, 6), reach = 0.05 + random() * 0.05, top = v(Math.cos(angle) * reach, 0.045, Math.sin(angle) * reach);
      plant.stem(v(0, 0.012, 0), top, 0.001, '#a2ac68'); plant.berry(top.clone().setY(top.y - 0.004), hang());
    }
  } else if (kind === 'stonebramble') {
    // Herbaceous stems with trifoliate leaves; a little head of a few big, glossy, translucent drupelets on a stalk.
    for (let stem = 0; stem < 4; stem++) {
      const angle = around(stem, 4), height = 0.18 + random() * 0.1, lean = 0.06 + random() * 0.07;
      const top = v(Math.cos(angle) * lean, height, Math.sin(angle) * lean);
      plant.stem(v(0, 0, 0), top, 0.0022, '#8a5a4a');
      for (let node = 1; node <= 3; node++) {
        const t = node / 3, at = v(top.x * t, top.y * t, top.z * t), turn = angle + node * 2.1;
        const base = at.clone().add(v(Math.cos(turn) * 0.03, 0.01, Math.sin(turn) * 0.03));
        plant.stem(at, base, 0.001, '#8a7a4a');
        plant.leaf(base, 0.022, turn, 0.2 + random() * 0.2, 1.35);
        plant.leaf(base, 0.017, turn + 0.95, 0.25, 1.3); plant.leaf(base, 0.017, turn - 0.95, 0.25, 1.3);
      }
      if (stem < 3) { const stalk = top.clone().add(v(0.02, 0.05, 0.02)); plant.stem(top, stalk, 0.0009, '#8a6a58'); plant.berry(stalk.clone().setY(stalk.y - 0.006), hang()); }
    }
  } else if (kind === 'cloudberry') {
    // Each shoot: one or two big kidney-shaped lobed leaves on a stalk and a single fruit standing above on its own stalk.
    for (let shoot = 0; shoot < 3; shoot++) {
      const base = v((random() - 0.5) * 0.2, 0, (random() - 0.5) * 0.2), height = 0.08 + random() * 0.05, top = base.clone().setY(height);
      plant.stem(base, top, 0.0018, '#8a6a4a');
      for (let blade = 0; blade < 2; blade++) {
        const turn = random() * Math.PI * 2, node = top.clone().setY(height * (0.7 + blade * 0.3));
        const tip = node.clone().add(v(Math.cos(turn) * 0.03, 0.02, Math.sin(turn) * 0.03));
        plant.stem(node, tip, 0.001, '#8a7a4a'); plant.leaf(tip, 0.034, turn, 0.12 + random() * 0.18, 1.0);
      }
      plant.stem(top, top.clone().setY(height + 0.03), 0.0012, '#9a7a5a');
      plant.berry(top.clone().setY(height + 0.03 + 0.008), uprightTilt(random));
    }
  } else if (kind === 'bogbilberry') {
    // Branched woody shrub 40-70 cm tall, bluish-grey rounded leaves, berries hanging among them.
    for (let stem = 0; stem < 8; stem++) {
      const angle = around(stem, 8), lean = 0.09 + random() * 0.14, height = 0.38 + random() * 0.22;
      const top = v(Math.cos(angle) * lean, height, Math.sin(angle) * lean);
      plant.stem(v(0, 0, 0), top, 0.0032, '#5a3f2c');
      for (let twig = 0; twig < 4; twig++) {
        const t = 0.35 + twig * 0.18, at = v(top.x * t, top.y * t, top.z * t), turn = random() * Math.PI * 2;
        const end = at.clone().add(v(Math.cos(turn) * 0.1, 0.06 + random() * 0.05, Math.sin(turn) * 0.1));
        plant.stem(at, end, 0.0016, '#6a4a34');
        for (let node = 1; node <= 7; node++) {
          const f = node / 7, point = at.clone().lerp(end, f), spin = turn + node * 2.3;
          plant.leaf(point, 0.0095, spin, 0.3 + random() * 0.35, 1.5);
          plant.leaf(point, 0.0095, spin + 3.1, 0.4 + random() * 0.35, 1.5);
          if (node >= 2 && node % 2 === 0 && random() < 0.8) {
            const hung = point.clone().add(v(Math.cos(spin) * 0.012, -0.018, Math.sin(spin) * 0.012));
            plant.stem(point, hung.clone().setY(hung.y + 0.008), 0.0007, '#a06a58'); plant.berry(hung, hang());
          }
        }
      }
    }
  } else if (kind === 'cranberry') {
    // Wiry creeping stems laid over the moss, studded with tiny glossy oblong leaves; each berry hangs from its own long thread-like stalk.
    for (let run = 0; run < 5; run++) {
      const angle = around(run, 5), length = 0.26 + random() * 0.2;
      let at = v(0, 0.02, 0);
      const steps = 11;
      for (let step = 1; step <= steps; step++) {
        const bend = angle + Math.sin(step * 1.3 + run) * 0.35, next = at.clone().add(v(Math.cos(bend) * length / steps, 0.002 + random() * 0.006, Math.sin(bend) * length / steps));
        plant.stem(at, next, 0.00055, '#7a4a38');
        for (let pair = 0; pair < 3; pair++) plant.leaf(next, 0.0036, bend + (pair % 2 ? 1.6 : -1.6) + (random() - 0.5) * 0.6, 0.1 + random() * 0.35, 2.3);
        if (step % 3 === 0 && random() < 0.9) {
          const hung = next.clone().add(v(Math.cos(bend + 1.2) * 0.012, 0.022, Math.sin(bend + 1.2) * 0.012));
          plant.stem(next, hung, 0.00035, '#9a4a48');
          plant.berry(hung.clone().setY(hung.y - 0.003), hangingTilt(random));
        }
        at = next;
      }
    }
  } else if (kind === 'baneberry') {
    for (let stalk = 0; stalk < 3; stalk++) {
      const base = v((random() - 0.5) * 0.18, 0, (random() - 0.5) * 0.18), height = 0.22 + random() * 0.08, top = base.clone().setY(height);
      plant.stem(base, top, 0.0022, '#7fa05a');
      // Four broad leaves in a whorl: the plant's best-known mark.
      for (let blade = 0; blade < 4; blade++) plant.leaf(top.clone().setY(height - 0.02), 0.032, (blade / 4) * Math.PI * 2 + stalk, 0.12, 1.15);
      plant.stem(top, top.clone().setY(height + 0.035), 0.0012, '#9bb36a');
      plant.berry(top.clone().setY(height + 0.045), uprightTilt(random));
    }
  } else {
    for (let stem = 0; stem < 5; stem++) {
      const angle = around(stem, 5), height = 0.5 + random() * 0.22, lean = 0.05 + random() * 0.07;
      const top = v(Math.cos(angle) * lean, height, Math.sin(angle) * lean);
      plant.stem(v(0, 0, 0), top, 0.004, '#8a7a62');
      for (let tuft = 0; tuft < 7; tuft++) plant.leaf(top.clone().setY(height - tuft * 0.004), 0.011, random() * Math.PI * 2, 0.35 + random() * 0.3, 3.6);
      for (let berry = 0; berry < 5; berry++) {
        const t = 0.45 + berry * 0.11 + random() * 0.04, side = random() * Math.PI * 2;
        plant.berry(v(top.x * t + Math.cos(side) * 0.012, top.y * t, top.z * t + Math.sin(side) * 0.012), hang());
      }
    }
  }
  const built = plant.build();
  return { stems: built.stems, leaves: built.leaves, slots: plant.slots };
}

const fibonacci = (index: number, count: number) => {
  const y = 1 - (index + 0.5) / count * 2, radius = Math.sqrt(Math.max(0, 1 - y * y)), angle = index * 2.399963;
  return new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
};

/** Fruit of one kind, unit radius, calyx at +y; the instance matrix scales it to the real size. Colours are taken from the reference photographs. */
export function buildBerryGeometry(kind: BerryKind): THREE.BufferGeometry {
  const species = berrySpecies[kind], base = new THREE.Color(species.berry), random = sequence(kind.length * 977);
  const parts: THREE.BufferGeometry[] = [];
  const calyx = (color: string, radius: number, y: number, points = 5, droop = 0.35) => {
    const sepal = new THREE.ConeGeometry(radius * 0.22, radius * 0.9, 3).toNonIndexed();
    sepal.translate(0, radius * 0.45, 0).rotateZ(Math.PI / 2 - droop);
    for (let index = 0; index < points; index++) {
      const copy = sepal.clone().rotateY((index / points) * Math.PI * 2 + random() * 0.2).translate(0, y, 0);
      parts.push(tint(copy, new THREE.Color(color)));
    }
  };
  if (species.shape === 'round') {
    const sphere = new THREE.SphereGeometry(1, 16, 12).toNonIndexed();
    const stretch = species.stretch ?? (kind === 'lingonberry' ? 0.93 : 0.9);
    sphere.scale(1, stretch, 1);
    const colors: number[] = [], position = sphere.getAttribute('position');
    const bloom = new THREE.Color(species.bloom?.color ?? (kind === 'bogbilberry' ? '#8995b5' : kind === 'blueberry' ? '#95a1c4' : '#ffffff'));
    const bloomAmount = species.bloom?.amount ?? (kind === 'blueberry' ? 0.4 : kind === 'bogbilberry' ? 0.5 : kind === 'lingonberry' ? 0.04 : 0);
    const stripe = species.stripes ? new THREE.Color(species.stripes.color) : null;
    for (let index = 0; index < position.count; index++) {
      const y = position.getY(index) / stretch, color = base.clone().lerp(bloom, bloomAmount * (0.55 + 0.45 * Math.abs(y)));
      // Dark lengthwise bands that pinch together at both poles, as on a striped melon.
      if (stripe && species.stripes) color.lerp(stripe, THREE.MathUtils.smoothstep(Math.abs(Math.sin(Math.atan2(position.getX(index), position.getZ(index)) * species.stripes.count / 2)), 0.45, 0.9) * species.stripes.amount * (1 - y * y * 0.6));
      const shade = 0.92 + 0.12 * y;
      colors.push(color.r * shade, color.g * shade, color.b * shade);
    }
    sphere.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    parts.push(sphere);
    if (kind === 'blueberry' || kind === 'bogbilberry') {
      // Dark five-pointed crown where the flower fell off, the mark of every Vaccinium berry.
      const crown = new THREE.TorusGeometry(0.3, 0.07, 5, 5).toNonIndexed();
      crown.rotateX(Math.PI / 2).translate(0, -0.9, 0);
      parts.push(tint(crown, new THREE.Color('#1c1a2a')));
      const dimple = new THREE.CircleGeometry(0.26, 5).toNonIndexed();
      dimple.rotateX(Math.PI / 2).translate(0, -0.875, 0);
      parts.push(tint(dimple, new THREE.Color('#262236')));
    } else if (kind === 'lingonberry') {
      const crown = new THREE.TorusGeometry(0.25, 0.06, 5, 4).toNonIndexed();
      crown.rotateX(Math.PI / 2).translate(0, -0.9, 0);
      parts.push(tint(crown, new THREE.Color('#4a1a18')));
    } else if (kind === 'baneberry') {
      calyx('#7aa050', 0.8, 0.0, 4, -0.1);
    } else if (kind === 'daphne') {
      parts.push(tint(new THREE.CylinderGeometry(0.2, 0.2, 0.2, 5).toNonIndexed().translate(0, 0.95, 0), new THREE.Color('#5a4a30')));
    } else if (species.marks) {
      parts.push(...buildDryFruitMarks(species, random));
    }
  } else if (species.shape === 'drupelets') {
    const raspberry = kind === 'raspberry', cloud = kind === 'cloudberry';
    const count = raspberry ? 38 : cloud ? 56 : 8, stretch = raspberry ? 1.15 : cloud ? 0.82 : 0.9, drupelet = raspberry ? 0.27 : cloud ? 0.3 : 0.56;
    const core = new THREE.SphereGeometry(cloud ? 0.6 : raspberry ? 0.72 : 0.88, 10, 8).toNonIndexed();
    core.scale(1, stretch, 1);
    parts.push(tint(core, base.clone().multiplyScalar(0.55)));
    for (let index = 0; index < count; index++) {
      const direction = fibonacci(index, count + (raspberry ? 8 : 4));
      if (direction.y > (cloud ? 0.96 : 0.82)) continue;
      const bead = new THREE.SphereGeometry(drupelet, 8, 6).toNonIndexed();
      const shade = 0.88 + random() * 0.22;
      // A ripe cloudberry is amber and glassy, each drupelet a little different: pale gold, deep orange, a blush of red towards the stalk end.
      const mix = random();
      const topLight = cloud ? new THREE.Color(mix < 0.3 ? '#f0b24c' : mix < 0.75 ? '#e5902f' : '#d8692a').lerp(new THREE.Color('#c8402a'), 0.25 * Math.max(0, -direction.y)) : base.clone();
      const reach = cloud ? 0.78 + random() * 0.05 : 0.8;
      bead.scale(1, cloud ? 0.92 : 1, 1);
      bead.translate(direction.x * reach, direction.y * reach * stretch, direction.z * reach);
      parts.push(tint(bead, topLight, shade));
    }
    calyx(cloud ? '#7a6a3a' : '#6f8a40', 0.9, stretch * 0.72, 5, 0.5);
  } else {
    // Wild strawberry: a rounded cone studded with tiny seeds, wearing a star of green sepals.
    const profile = [[0, -1.12], [0.28, -1.0], [0.62, -0.7], [0.88, -0.3], [0.97, 0.1], [0.88, 0.5], [0.55, 0.8], [0.12, 0.88], [0, 0.88]].map(([x, y]) => new THREE.Vector2(x, y));
    const body = new THREE.LatheGeometry(profile, 14).toNonIndexed();
    parts.push(tint(body, base));
    for (let index = 0; index < 46; index++) {
      const direction = fibonacci(index, 56), height = direction.y * 0.95, radius = Math.sqrt(Math.max(0, 1 - direction.y * direction.y)) * (0.97 - Math.abs(direction.y) * 0.18);
      if (direction.y > 0.78 || direction.y < -0.92) continue;
      const seed = new THREE.SphereGeometry(0.075, 4, 3).toNonIndexed();
      seed.translate(direction.x / (Math.hypot(direction.x, direction.z) || 1) * radius, height, direction.z / (Math.hypot(direction.x, direction.z) || 1) * radius);
      parts.push(tint(seed, new THREE.Color('#e9c95a')));
    }
    calyx('#5f8f3c', 0.95, 0.84, 6, 0.55);
  }
  const merged = mergeGeometries(parts.map(part => part.index ? part.toNonIndexed() : part), false)!;
  // Weld shared vertices and recompute normals so fruit looks round instead of faceted at close range.
  merged.deleteAttribute('normal');
  const smooth = mergeVertices(merged, 1e-4);
  smooth.computeVertexNormals();
  return smooth;
}

const hidden = new THREE.Matrix4().makeScale(0, 0, 0);

function loadLeafTexture(name: string): THREE.Texture | undefined {
  if (typeof document === 'undefined') return undefined;
  const texture = new THREE.TextureLoader().load(`/assets/berries/${name}.jpg`);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Berry plants scattered in patches, with berries that vanish into the player's berry basket. */
/** Patches of some kinds at spots of the world's own choosing; `trail` plants one kind in patches that line the footpaths. */
export interface BerryExtra {
  patches: Partial<Record<BerryKind, number>>;
  spot: (random: () => number) => { x: number; z: number };
  /** Patches round the lake: plants may grow there whatever the habitat, at spots the world picks along the shore. */
  lake?: { patches: Partial<Record<BerryKind, number>>; spot: (random: () => number) => { x: number; z: number } };
  trail?: { kind: BerryKind; patches: number; spot: (random: () => number) => { x: number; z: number } };
  /** Kinds that grow only at spots the world picks (the desert's, the savanna's and the steppe's wild fruit), with the number of patches of each. */
  zones?: Partial<Record<BerryKind, { patches: number; spot: (random: () => number) => { x: number; z: number } }>>;
}

export class BerryField {
  readonly plants: BerryPlant[] = [];
  /** Every berry on every edible plant, picked or not: the HUD's total to gather. */
  get edibleTotal(): number { return this.plants.reduce((sum, plant) => sum + (berrySpecies[plant.kind].edible ? plant.slots.length : 0), 0); }
  readonly group = new THREE.Group();
  private readonly templates = new Map<BerryKind, PlantTemplate[]>();
  private readonly bodies = new Map<string, THREE.InstancedMesh[]>();
  private readonly berries = new Map<BerryKind, THREE.InstancedMesh>();
  private readonly ground: (x: number, z: number) => number;
  private readonly allowed: (x: number, z: number, kind: BerryKind, anywhere?: boolean) => boolean;
  private readonly anchors: (kind: BerryKind) => { x: number; z: number }[] | undefined;
  private readonly matrix = new THREE.Matrix4();
  private readonly capacity = new Map<BerryKind, number>();

  private readonly extra?: BerryExtra;

  /** `extra` adds patches of some kinds at spots of its own choosing (for instance the mountain's shrub band). */
  constructor(ground: (x: number, z: number) => number, allowed: (x: number, z: number, kind: BerryKind, anywhere?: boolean) => boolean, anchors: (kind: BerryKind) => { x: number; z: number }[] | undefined = () => undefined, extra?: BerryExtra) {
    this.ground = ground; this.allowed = allowed; this.anchors = anchors; this.extra = extra;
    for (const kind of berryKinds) {
      const species = berrySpecies[kind], variants = (species.sizes ?? [{ chance: 1, grow: 1 }]).map((_, variant) => buildPlantTemplate(kind, variant));
      this.templates.set(kind, variants);
      const plants = ((extra?.zones?.[kind]?.patches ?? species.patches) + (extra?.patches[kind] ?? 0) + (extra?.lake?.patches[kind] ?? 0) + (extra?.trail?.kind === kind ? extra.trail.patches : 0)) * species.plants[1];
      this.capacity.set(kind, plants);
      const map = species.texture ? loadLeafTexture(species.texture) : undefined;
      const leafMaterial = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: species.texture ? 0.62 : 0.85, side: THREE.DoubleSide });
      const stemMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
      variants.forEach((template, variant) => {
        const meshes: THREE.InstancedMesh[] = [];
        for (const [geometry, material] of [[template.leaves, leafMaterial], [template.stems, stemMaterial]] as const) {
          if (!geometry) continue;
          const body = new THREE.InstancedMesh(geometry, material, plants);
          body.castShadow = true; body.receiveShadow = true; body.frustumCulled = false; body.count = 0; body.name = `berry-plants-${kind}`;
          meshes.push(body); this.group.add(body);
        }
        this.bodies.set(`${kind}:${variant}`, meshes);
      });
      const fruit = new THREE.InstancedMesh(buildBerryGeometry(kind), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: species.roughness }), Math.max(1, plants * Math.max(...variants.map(template => template.slots.length))));
      fruit.castShadow = false; fruit.frustumCulled = false; fruit.count = 0; fruit.name = `berries-${kind}`;
      fruit.setColorAt(0, new THREE.Color('#ffffff'));
      this.berries.set(kind, fruit); this.group.add(fruit);
    }
  }

  /** Lays out new patches and refreshes every instance, so a restarted walk finds fresh berries elsewhere. */
  scatter(random: () => number): void {
    this.plants.length = 0;
    for (const kind of berryKinds) {
      const species = berrySpecies[kind], template = this.templates.get(kind)![0];
      const anchors = this.anchors(kind);
      if (anchors) {
        // Plants that grow on fixed spots, such as cloudberries on the bog's moss hummocks.
        const chosen: { x: number; z: number }[] = [];
        for (const anchor of [...anchors].sort(() => random() - 0.5)) {
          if (chosen.length >= species.patches) break;
          if (chosen.every(other => Math.hypot(other.x - anchor.x, other.z - anchor.z) >= (species.spacing ?? 0))) chosen.push(anchor);
        }
        for (const anchor of chosen) {
          const count = species.plants[0] + Math.floor(random() * (species.plants[1] - species.plants[0] + 1));
          for (let member = 0; member < count; member++) {
            const angle = random() * Math.PI * 2, distance = member === 0 ? 0 : kind === 'cloudberry' ? 0.25 + random() * 0.3 : 0.4 + random() * 0.7;
            this.plants.push(this.plant(kind, anchor.x + Math.cos(angle) * distance, anchor.z + Math.sin(angle) * distance, random, template));
          }
        }
        continue;
      }
      let patches = 0;
      const spacing = species.spacing ?? 6;
      const zone = this.extra?.zones?.[kind];
      if (zone) {
        // Wild fruit of the open biomes: patches at spots of the world's choosing, whatever the forest habitat there.
        for (let attempt = 0, placed = 0; attempt < 3000 && placed < zone.patches; attempt++) {
          const { x, z } = zone.spot(random);
          if (!this.allowed(x, z, kind, true) || this.plants.some(other => other.kind === kind && Math.hypot(other.x - x, other.z - z) < spacing)) continue;
          placed++;
          const count = species.plants[0] + Math.floor(random() * (species.plants[1] - species.plants[0] + 1));
          for (let member = 0; member < count; member++) {
            const angle = random() * Math.PI * 2, distance = member === 0 ? 0 : 0.5 + Math.sqrt(random()) * 1.6;
            const px = x + Math.cos(angle) * distance, pz = z + Math.sin(angle) * distance;
            if (!this.allowed(px, pz, kind, true) || this.plants.some(other => Math.hypot(other.x - px, other.z - pz) < 0.6)) continue;
            this.plants.push(this.plant(kind, px, pz, random, template));
          }
        }
        continue;
      }
      for (let attempt = 0; attempt < 900 && patches < species.patches; attempt++) {
        const x = (random() - 0.5) * 200, z = (random() - 0.5) * 200;
        if (!this.allowed(x, z, kind)) continue;
        if (this.plants.some(other => other.kind === kind && Math.hypot(other.x - x, other.z - z) < spacing)) continue;
        patches++;
        const count = species.plants[0] + Math.floor(random() * (species.plants[1] - species.plants[0] + 1));
        for (let member = 0; member < count; member++) {
          const angle = random() * Math.PI * 2, distance = Math.sqrt(random()) * (spacing < 4 ? 1.2 : 2.4);
          const px = x + Math.cos(angle) * distance, pz = z + Math.sin(angle) * distance;
          if (!this.allowed(px, pz, kind) || this.plants.some(other => Math.hypot(other.x - px, other.z - pz) < 0.45)) continue;
          this.plants.push(this.plant(kind, px, pz, random, template));
        }
      }
      const wanted = this.extra?.patches[kind] ?? 0;
      for (let attempt = 0, extraPatches = 0; attempt < 1500 && extraPatches < wanted; attempt++) {
        const { x, z } = this.extra!.spot(random);
        if (!this.allowed(x, z, kind) || this.plants.some(other => other.kind === kind && Math.hypot(other.x - x, other.z - z) < spacing)) continue;
        extraPatches++;
        const count = species.plants[0] + Math.floor(random() * (species.plants[1] - species.plants[0] + 1));
        for (let member = 0; member < count; member++) {
          const angle = random() * Math.PI * 2, distance = Math.sqrt(random()) * (spacing < 4 ? 1.2 : 2.4);
          const px = x + Math.cos(angle) * distance, pz = z + Math.sin(angle) * distance;
          if (!this.allowed(px, pz, kind) || this.plants.some(other => Math.hypot(other.x - px, other.z - pz) < 0.45)) continue;
          this.plants.push(this.plant(kind, px, pz, random, template));
        }
      }
      const lakeWanted = this.extra?.lake?.patches[kind] ?? 0;
      for (let attempt = 0, shore = 0; attempt < 3000 && shore < lakeWanted; attempt++) {
        const { x, z } = this.extra!.lake!.spot(random);
        if (!this.allowed(x, z, kind, true) || this.plants.some(other => other.kind === kind && Math.hypot(other.x - x, other.z - z) < Math.max(spacing, 4))) continue;
        shore++;
        const count = species.plants[0] + Math.floor(random() * (species.plants[1] - species.plants[0] + 1));
        for (let member = 0; member < count; member++) {
          const angle = random() * Math.PI * 2, distance = Math.sqrt(random()) * 1.6;
          const px = x + Math.cos(angle) * distance, pz = z + Math.sin(angle) * distance;
          if (!this.allowed(px, pz, kind, true) || this.plants.some(other => Math.hypot(other.x - px, other.z - pz) < 0.45)) continue;
          this.plants.push(this.plant(kind, px, pz, random, template));
        }
      }
      // Patches lining the footpaths: the spot is chosen beside a trail and the plants may grow there whatever the habitat.
      if (this.extra?.trail?.kind === kind) {
        for (let attempt = 0, along = 0; attempt < 3000 && along < this.extra.trail.patches; attempt++) {
          const { x, z } = this.extra.trail.spot(random);
          if (!this.allowed(x, z, kind, true) || this.plants.some(other => other.kind === kind && Math.hypot(other.x - x, other.z - z) < 4)) continue;
          along++;
          const count = species.plants[0] + Math.floor(random() * (species.plants[1] - species.plants[0] + 1));
          for (let member = 0; member < count; member++) {
            const angle = random() * Math.PI * 2, distance = Math.sqrt(random()) * 1.2;
            const px = x + Math.cos(angle) * distance, pz = z + Math.sin(angle) * distance;
            if (!this.allowed(px, pz, kind, true) || this.plants.some(other => Math.hypot(other.x - px, other.z - pz) < 0.45)) continue;
            this.plants.push(this.plant(kind, px, pz, random, template));
          }
        }
      }
    }
    this.refresh();
  }

  private plant(kind: BerryKind, x: number, z: number, random: () => number, _template: PlantTemplate): BerryPlant {
    const species = berrySpecies[kind];
    let variant = 0;
    if (species.sizes) { let roll = random() * species.sizes.reduce((sum, size) => sum + size.chance, 0); while (variant < species.sizes.length - 1 && roll >= species.sizes[variant].chance) roll -= species.sizes[variant++].chance; }
    const template = this.templates.get(kind)![variant], yaw = random() * Math.PI * 2, scale = (0.85 + random() * 0.35) * (species.plantScale ?? 1);
    const y = this.ground(x, z);
    const transform = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(scale, scale, scale));
    const wanted = species.sizes ? Math.ceil(template.slots.length * (0.75 + random() * 0.25)) : species.berries[0] + Math.floor(random() * (species.berries[1] - species.berries[0] + 1));
    const order = template.slots.map((_, index) => index).sort(() => random() - 0.5).slice(0, wanted);
    const slots = order.map(index => ({ position: template.slots[index].position.clone().applyMatrix4(transform), rotation: template.slots[index].rotation.clone(), picked: false, index: 0 }));
    return { kind, x, z, yaw, scale, variant, grow: species.sizes?.[variant].grow ?? 1, slots };
  }

  /** Rewrites every instance matrix from the plant list. */
  private refresh(): void {
    const counts = new Map<string, number>(), fruitCounts = new Map<BerryKind, number>();
    const colour = new THREE.Color();
    for (const plant of this.plants) {
      const species = berrySpecies[plant.kind], key = `${plant.kind}:${plant.variant ?? 0}`, slot = counts.get(key) ?? 0;
      if (slot >= this.capacity.get(plant.kind)!) continue;
      this.matrix.compose(new THREE.Vector3(plant.x, this.ground(plant.x, plant.z), plant.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), plant.yaw), new THREE.Vector3(plant.scale, plant.scale, plant.scale));
      for (const body of this.bodies.get(key)!) body.setMatrixAt(slot, this.matrix);
      counts.set(key, slot + 1);
      const fruit = this.berries.get(plant.kind)!;
      for (const berry of plant.slots) {
        const index = fruitCounts.get(plant.kind) ?? 0;
        if (index >= fruit.instanceMatrix.count) break;
        berry.index = index; berry.picked = false;
        const size = species.size * (plantBerryBoost[plant.kind] ?? 1) * plant.scale * (0.9 + ((index * 37) % 11) / 55);
        this.matrix.compose(berry.position, berry.rotation, new THREE.Vector3(size, size, size));
        fruit.setMatrixAt(index, this.matrix);
        fruit.setColorAt(index, colour.setScalar(0.9 + ((index * 53) % 17) / 85));
        fruitCounts.set(plant.kind, index + 1);
      }
    }
    for (const [key, meshes] of this.bodies) for (const body of meshes) { body.count = counts.get(key) ?? 0; body.instanceMatrix.needsUpdate = true; }
    for (const [kind, fruit] of this.berries) {
      fruit.count = fruitCounts.get(kind) ?? 0;
      fruit.instanceMatrix.needsUpdate = true;
      if (fruit.instanceColor) fruit.instanceColor.needsUpdate = true;
    }
  }

  /** The plant, with berries left, that a ray from `origin` along `direction` passes through within reach. */
  aim(origin: THREE.Vector3, direction: THREE.Vector3, far = berryPickReach): { plant: BerryPlant; distance: number } | null {
    let best: { plant: BerryPlant; distance: number } | null = null;
    const toPlant = new THREE.Vector3();
    for (const plant of this.plants) {
      if (!plant.slots.some(slot => !slot.picked)) continue;
      const species = berrySpecies[plant.kind];
      toPlant.set(plant.x - origin.x, this.ground(plant.x, plant.z) + species.centre * plant.scale * (plant.grow ?? 1) - origin.y, plant.z - origin.z);
      const along = toPlant.dot(direction);
      if (along < 0.15 || along > far) continue;
      const miss = Math.sqrt(Math.max(0, toPlant.lengthSq() - along * along));
      if (miss > species.reach * plant.scale * (plant.grow ?? 1)) continue;
      if (!best || along < best.distance) best = { plant, distance: along };
    }
    return best;
  }

  /** Takes the berries of `plant` nearest to `from`, up to `berriesPerPick`. */
  pick(plant: BerryPlant, from: THREE.Vector3): BerryPick | null {
    const species = berrySpecies[plant.kind];
    const ripe = plant.slots.filter(slot => !slot.picked).sort((a, b) => a.position.distanceToSquared(from) - b.position.distanceToSquared(from)).slice(0, berriesPerPick);
    if (!ripe.length) return null;
    const fruit = this.berries.get(plant.kind)!;
    for (const slot of ripe) { slot.picked = true; fruit.setMatrixAt(slot.index, hidden); }
    fruit.instanceMatrix.needsUpdate = true;
    return { kind: plant.kind, count: ripe.length, grams: ripe.length * species.grams, edible: species.edible, points: species.edible ? berryPickPoints.edible : berryPickPoints.poisonous, slots: ripe };
  }

  /** Puts berries that were picked back on their plant. */
  restore(plant: BerryPlant, slots: BerrySlot[]): void {
    const species = berrySpecies[plant.kind], fruit = this.berries.get(plant.kind)!;
    for (const slot of slots) {
      slot.picked = false;
      const size = species.size * (plantBerryBoost[plant.kind] ?? 1) * plant.scale * (0.9 + ((slot.index * 37) % 11) / 55);
      this.matrix.compose(slot.position, slot.rotation, new THREE.Vector3(size, size, size));
      fruit.setMatrixAt(slot.index, this.matrix);
    }
    fruit.instanceMatrix.needsUpdate = true;
  }

  get remaining(): number { return this.plants.reduce((sum, plant) => sum + plant.slots.filter(slot => !slot.picked).length, 0); }
}

export interface BerryBasketEntry { kind: BerryKind; count: number; grams: number }

/** The second basket, kept apart from the mushroom basket. */
export class BerryBasket {
  private readonly entries = new Map<BerryKind, BerryBasketEntry>();

  add(pick: BerryPick): void {
    const entry = this.entries.get(pick.kind) ?? { kind: pick.kind, count: 0, grams: 0 };
    entry.count += pick.count; entry.grams += pick.grams;
    this.entries.set(pick.kind, entry);
  }

  get summary(): BerryBasketEntry[] { return berryKinds.filter(kind => this.entries.has(kind)).map(kind => this.entries.get(kind)!); }
  get count(): number { return [...this.entries.values()].reduce((sum, entry) => sum + entry.count, 0); }
  /** Edible berries kept so far (the HUD counts these against the edible berries in the forest). */
  get edibleCount(): number { return [...this.entries.values()].reduce((sum, entry) => sum + (berrySpecies[entry.kind].edible ? entry.count : 0), 0); }
  get grams(): number { return Math.round([...this.entries.values()].reduce((sum, entry) => sum + entry.grams, 0)); }
  reset(): void { this.entries.clear(); }
}
