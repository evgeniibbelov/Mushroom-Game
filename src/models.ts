import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { MushroomKind } from './mushrooms';
import { species } from './mushrooms';

export function randomGenerator(seed: number): () => number {
  return () => {
    seed |= 0;
    seed = seed + 0x6d2b79f5 | 0;
    let value = Math.imul(seed ^ seed >>> 15, 1 | seed);
    value = value + Math.imul(value ^ value >>> 7, 61 | value) ^ value;
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
}

function texture(draw: (context: CanvasRenderingContext2D, size: number) => void, size = 512): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d')!, size);
  const result = new THREE.CanvasTexture(canvas);
  result.colorSpace = THREE.SRGBColorSpace;
  result.anisotropy = 4;
  return result;
}


/** Honeycomb pattern of a morel cap on a wrapping 20 x 9 grid of jittered cells: how close (0-1) a point is to a ridge, and a tone for its pit. */
function morelCell(u: number, v: number): { ridge: number; tone: number } {
  const cols = 20, rows = 9, x = u * cols, y = v * rows * 1;
  const cx = Math.floor(x), cy = Math.floor(y);
  let first = Infinity, second = Infinity, tone = 0.5;
  const jitter = (a: number, b: number, k: number) => { const value = Math.sin(a * 127.1 + b * 311.7 + k * 74.7) * 43758.5453; return value - Math.floor(value); };
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const gx = cx + dx, gy = cy + dy, wrapped = ((gx % cols) + cols) % cols;
    const px = gx + 0.2 + jitter(wrapped, gy, 1) * 0.6, py = gy + 0.2 + jitter(wrapped, gy, 2) * 0.6;
    // Pits are taller than wide.
    const distance = Math.hypot(x - px, (y - py) * 0.72);
    if (distance < first) { second = first; first = distance; tone = jitter(wrapped, gy, 3); } else if (distance < second) second = distance;
  }
  const edge = second - first;
  return { ridge: 1 - Math.min(1, Math.max(0, (edge - 0.02) / 0.2)), tone };
}

const mushroomTemplates = new Map<string, THREE.Group>();

/** Cap families whose young fruiting bodies look clearly different: a closed, rounded button instead of a spread cap. */
export const hasYoungForm = (kind: MushroomKind): boolean => kind !== 'chanterelle' && ['bolete', 'amanita', 'parasol', 'bell', 'round', 'russula', 'morel'].includes(species[kind].shape);

interface CustomProfile { stem?: number[][]; cap?: number[][]; ring?: [number, number]; }

const customProfiles: Partial<Record<MushroomKind, CustomProfile>> = {
  'birch-bolete': {
    stem: [[0, 0], [0.032, 0], [0.036, 0.04], [0.032, 0.14], [0.028, 0.26], [0.03, 0.31], [0, 0.32]],
    cap: [[0, 0.30], [0.05, 0.296], [0.11, 0.296], [0.15, 0.31], [0.147, 0.345], [0.12, 0.385], [0.08, 0.41], [0.04, 0.42], [0, 0.423]],
  },
  'aspen-bolete': {
    stem: [[0, 0], [0.04, 0], [0.046, 0.05], [0.04, 0.15], [0.034, 0.27], [0.036, 0.32], [0, 0.33]],
    cap: [[0, 0.31], [0.06, 0.305], [0.13, 0.305], [0.17, 0.322], [0.167, 0.362], [0.14, 0.405], [0.095, 0.435], [0.045, 0.45], [0, 0.453]],
  },
  'slippery-jack': {
    stem: [[0, 0], [0.03, 0], [0.034, 0.04], [0.032, 0.11], [0.03, 0.17], [0, 0.18]],
    cap: [[0, 0.17], [0.05, 0.165], [0.11, 0.167], [0.15, 0.18], [0.148, 0.205], [0.12, 0.24], [0.08, 0.262], [0.04, 0.272], [0, 0.275]],
    ring: [0.04, 0.135],
  },
  'devils-bolete': { stem: [[0, 0], [0.06, 0], [0.08, 0.05], [0.075, 0.12], [0.05, 0.22], [0.04, 0.27], [0, 0.28]] },
  morel: {
    stem: [[0, 0], [0.037, 0], [0.045, 0.03], [0.039, 0.09], [0.034, 0.17], [0.032, 0.235], [0.03, 0.27], [0, 0.275]],
    cap: [[0, 0.22], [0.045, 0.222], [0.075, 0.24], [0.092, 0.3], [0.094, 0.38], [0.079, 0.46], [0.045, 0.53], [0, 0.565]],
  },
  'honey-fungus': {
    stem: [[0, 0], [0.018, 0], [0.02, 0.05], [0.017, 0.15], [0.016, 0.2], [0, 0.205]],
    cap: [[0.02, 0.185], [0.045, 0.19], [0.08, 0.2], [0.1, 0.215], [0.097, 0.232], [0.07, 0.255], [0.035, 0.27], [0.012, 0.278], [0, 0.28]],
    ring: [0.03, 0.15],
  },
  'green-russula': {
    stem: [[0, 0], [0.034, 0], [0.04, 0.04], [0.038, 0.1], [0.035, 0.15], [0.03, 0.165], [0, 0.168]],
    cap: [[0.03, 0.16], [0.07, 0.165], [0.12, 0.175], [0.16, 0.192], [0.158, 0.205], [0.125, 0.21], [0.08, 0.2], [0.035, 0.19], [0, 0.186]],
  },
  sickener: {
    stem: [[0, 0], [0.032, 0], [0.037, 0.04], [0.035, 0.1], [0.032, 0.14], [0.028, 0.155], [0, 0.158]],
    cap: [[0.03, 0.15], [0.065, 0.155], [0.11, 0.165], [0.145, 0.183], [0.143, 0.196], [0.115, 0.2], [0.075, 0.19], [0.035, 0.18], [0, 0.176]],
  },
  'milk-mushroom': {
    stem: [[0, 0], [0.04, 0], [0.045, 0.03], [0.044, 0.07], [0.04, 0.1], [0, 0.105]],
    cap: [[0.04, 0.092], [0.09, 0.11], [0.14, 0.14], [0.18, 0.17], [0.176, 0.19], [0.14, 0.172], [0.09, 0.148], [0.04, 0.13], [0, 0.126]],
  },
};

function finalize(group: THREE.Group): THREE.Group {
  group.traverse(object => {
    if (object instanceof THREE.Mesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });
  return group;
}

function capMushroom(kind: MushroomKind, young = false): THREE.Group {
  const mushroom = new THREE.Group();
  const appearance = species[kind];
  const family = appearance.shape;
  const custom = customProfiles[kind];
  const ringedMilkcap = kind === 'saffron-milkcap' || kind === 'milk-mushroom';
  const random = randomGenerator(Object.keys(species).indexOf(kind) * 37 + 18);
  const capMap = texture((context, size) => {
    context.fillStyle = appearance.cap;
    context.fillRect(0, 0, size, size);
    for (let index = 0; index < 18000; index++) {
      context.fillStyle = random() > 0.5 ? `rgba(255,220,160,${random() * 0.18})` : `rgba(46,20,8,${random() * 0.16})`;
      context.beginPath();
      context.ellipse(random() * size, random() * size, random() * 5 + 1, random() * 8 + 1, random() * 6, 0, Math.PI * 2);
      context.fill();
    }
    if (appearance.spots) {
      for (let index = 0; index < 95; index++) {
        context.fillStyle = kind === 'parasol' ? '#775738' : '#e9debb';
        context.beginPath();
        context.ellipse(random() * size, random() * size, 3 + random() * 7, 2 + random() * 6, random() * 6, 0, Math.PI * 2);
        context.fill();
      }
    }
    if (family === 'morel') {
      // Honeycomb: deep, irregular pits (darker toward their centres) walled off by pale, narrow ridges.
      const image = context.getImageData?.(0, 0, size, size), ridge = new THREE.Color(young ? '#9a937e' : '#cdb57c'), pit = new THREE.Color(young ? '#38332b' : '#5c4329'), mix = new THREE.Color();
      if (!image) return;
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const cell = morelCell(x / size, y / size);
        mix.copy(pit).multiplyScalar(0.75 + cell.tone * 0.5).lerp(ridge, cell.ridge * 0.92);
        const at = (y * size + x) * 4;
        image.data[at] = mix.r * 255; image.data[at + 1] = mix.g * 255; image.data[at + 2] = mix.b * 255; image.data[at + 3] = 255;
      }
      context.putImageData(image, 0, 0);
    }
    if (family === 'parasol') {
      // Dark central umbo fading into the paler, scaly cap.
      const umbo = context.createLinearGradient(0, 0, 0, size * 0.16);
      umbo.addColorStop(0, 'rgba(112,80,50,0.95)');
      umbo.addColorStop(1, 'rgba(112,80,50,0)');
      context.fillStyle = umbo;
      context.fillRect(0, 0, size, size * 0.16);
    }
    if (ringedMilkcap) {
      // Cap top spans canvas y 0 (centre) to ~0.625 (rim): draw wavy concentric zones.
      const orange = kind === 'saffron-milkcap';
      for (let band = 0; band < 9; band++) {
        const base = (band + 0.6) * size * 0.625 / 9;
        const wobble = 2 + random() * 3;
        const phase = random() * 6;
        const lobes = 2 + Math.floor(random() * 3);
        context.fillStyle = band % 2 ? orange ? 'rgba(160,62,18,0.5)' : 'rgba(176,150,98,0.38)' : orange ? 'rgba(240,160,70,0.3)' : 'rgba(255,255,248,0.35)';
        context.beginPath();
        context.moveTo(0, base);
        for (let x = 0; x <= size; x += 8) context.lineTo(x, base + Math.sin(x / size * Math.PI * 2 * lobes + phase) * wobble);
        for (let x = size; x >= 0; x -= 8) context.lineTo(x, base + 16 + Math.sin(x / size * Math.PI * 2 * lobes + phase) * wobble);
        context.closePath();
        context.fill();
      }
      for (let index = 0; orange && index < 26; index++) {
        const gradient = context.createRadialGradient(0, 0, 0, 0, 0, 14 + random() * 16);
        gradient.addColorStop(0, 'rgba(92,128,86,0.55)');
        gradient.addColorStop(1, 'rgba(92,128,86,0)');
        context.save();
        context.translate(random() * size, size * (0.35 + random() * 0.28));
        context.fillStyle = gradient;
        context.fillRect(-32, -32, 64, 64);
        context.restore();
      }
    }
    if (kind === 'honey-fungus') {
      // Dark fibrous scales concentrated on the centre of the cap.
      for (let index = 0; index < 360; index++) {
        context.fillStyle = `rgba(66,42,22,${0.3 + random() * 0.4})`;
        context.beginPath();
        context.ellipse(random() * size, random() * random() * size * 0.5, 2 + random() * 3, 1 + random() * 2, random() * 6, 0, Math.PI * 2);
        context.fill();
      }
    }
    if (family === 'russula') {
      // Radial margin furrows near the rim (canvas y 0.4-0.62).
      for (let index = 0; index < 260; index++) {
        context.strokeStyle = `rgba(30,20,10,${0.05 + random() * 0.12})`;
        context.lineWidth = 1 + random() * 2;
        const x = random() * size, y = size * (0.38 + random() * 0.1);
        context.beginPath(); context.moveTo(x, y); context.lineTo(x + (random() - 0.5) * 4, y + 20 + random() * 40); context.stroke();
      }
    }
    if (kind === 'green-russula') {
      // The cuticle cracks into small pale-edged patches.
      for (let index = 0; index < 340; index++) {
        context.strokeStyle = `rgba(226,236,190,${0.35 + random() * 0.4})`;
        context.lineWidth = 1 + random() * 1.5;
        context.beginPath();
        let x = random() * size, y = random() * size;
        context.moveTo(x, y);
        for (let step = 0; step < 3; step++) { x += (random() - 0.5) * 30; y += (random() - 0.5) * 30; context.lineTo(x, y); }
        context.stroke();
      }
    }
  });
  const stemMap = texture((context, size) => {
    context.fillStyle = appearance.stem;
    context.fillRect(0, 0, size, size);
    for (let index = 0; index < 1300; index++) {
      context.strokeStyle = `rgba(115,86,51,${random() * 0.17})`;
      context.lineWidth = 0.4 + random();
      context.beginPath();
      const start = random() * size;
      context.moveTo(start, random() * size);
      context.lineTo(start + random() * 10, size);
      context.stroke();
    }
    if (kind === 'birch-bolete' || kind === 'aspen-bolete') {
      // Dark rough scabers on the stem.
      for (let index = 0; index < 520; index++) {
        context.fillStyle = `rgba(${kind === 'birch-bolete' ? '38,30,26' : '70,34,22'},${0.4 + random() * 0.45})`;
        context.fillRect(random() * size, random() * size, 1.5 + random() * 2.5, 4 + random() * 8);
      }
    }
    if (kind === 'devils-bolete') {
      // Red reticulate network on the yellow stem.
      context.strokeStyle = 'rgba(196,52,34,0.6)';
      context.lineWidth = 2.5;
      for (let row = -2; row < 24; row++) {
        context.beginPath(); context.moveTo(0, row * 28); context.lineTo(size, row * 28 + size * 0.45); context.stroke();
        context.beginPath(); context.moveTo(0, row * 28 + size * 0.45); context.lineTo(size, row * 28); context.stroke();
      }
    }
    if (kind === 'saffron-milkcap') {
      // Orange pits (scrobicules) typical of the stem.
      for (let index = 0; index < 120; index++) {
        context.fillStyle = `rgba(176,84,28,${0.25 + random() * 0.3})`;
        context.beginPath();
        context.ellipse(random() * size, random() * size, 4 + random() * 7, 3 + random() * 5, 0, 0, Math.PI * 2);
        context.fill();
      }
    }
  });
  const roughness = ({ 'saffron-milkcap': 0.5, 'slippery-jack': 0.28, sickener: 0.42, 'green-russula': 0.6 } as Partial<Record<MushroomKind, number>>)[kind] ?? 0.68;
  const capMaterial = new THREE.MeshStandardMaterial({ map: capMap, roughness, side: THREE.DoubleSide });
  if (family === 'morel') {
    capMaterial.bumpMap = texture((context, size) => {
      const image = context.getImageData?.(0, 0, size, size);
      if (!image) return;
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const value = 255 * (0.12 + 0.88 * morelCell(x / size, y / size).ridge), at = (y * size + x) * 4; image.data[at] = image.data[at + 1] = image.data[at + 2] = value; image.data[at + 3] = 255; }
      context.putImageData(image, 0, 0);
    });
    capMaterial.bumpScale = 5; capMaterial.roughness = 0.92;
  }
  const stemMaterial = new THREE.MeshStandardMaterial({ map: stemMap, roughness: 0.88 });
  const undersideMaterial = new THREE.MeshStandardMaterial({ color: appearance.underside, roughness: 0.93, side: THREE.DoubleSide });
  const milkcap = kind === 'saffron-milkcap';
  const stemProfile = (young && family === 'morel' ? [[0, 0], [0.028, 0], [0.034, 0.02], [0.03, 0.06], [0.027, 0.1], [0.025, 0.11], [0, 0.112]] : undefined) ?? custom?.stem ?? (milkcap
    ? [[0, 0], [0.036, 0], [0.043, 0.03], [0.045, 0.08], [0.041, 0.12], [0.036, 0.128], [0, 0.13]]
    : family === 'bolete'
    ? [[0, 0], [0.047, 0], [0.062, 0.04], [0.056, 0.12], [0.033, 0.23], [0.038, 0.27], [0, 0.28]]
    : family === 'funnel'
      ? [[0, 0], [0.025, 0], [0.026, 0.05], [0.021, 0.13], [0.036, 0.20], [0.07, 0.24], [0, 0.25]]
      : [[0, 0], [0.045, 0], [0.042, 0.06], [0.023, 0.10], [0.021, 0.29], [0.029, 0.32], [0, 0.33]]);
  const stem = new THREE.Mesh(new THREE.LatheGeometry(stemProfile.map(point => new THREE.Vector2(point[0], point[1])), 40), stemMaterial);
  mushroom.add(stem);
  let capProfile = family === 'bolete'
    ? [[0, 0.29], [0.05, 0.284], [0.13, 0.283], [0.173, 0.301], [0.169, 0.335], [0.139, 0.374], [0.092, 0.40], [0.043, 0.414], [0, 0.417]]
    : family === 'funnel'
      ? [[0.031, 0.205], [0.075, 0.23], [0.128, 0.268], [0.162, 0.305], [0.158, 0.323], [0.126, 0.313], [0.088, 0.278], [0.037, 0.259], [0, 0.269]]
      : [[0, 0.315], [0.085, 0.316], [0.16, 0.327], [0.19, 0.348], [0.178, 0.377], [0.143, 0.414], [0.095, 0.445], [0.041, 0.46], [0, 0.465]];
  // Short stout stem, slightly sunken centre and an inrolled margin.
  if (milkcap) capProfile = [[0.04, 0.115], [0.085, 0.13], [0.125, 0.15], [0.152, 0.172], [0.147, 0.19], [0.118, 0.18], [0.075, 0.158], [0.035, 0.14], [0, 0.136]];
  if (family === 'parasol') capProfile = [[0, 0.32], [0.08, 0.32], [0.18, 0.32], [0.23, 0.33], [0.21, 0.345], [0.11, 0.37], [0.045, 0.39], [0.016, 0.415], [0, 0.42]];
  if (family === 'bell') capProfile = [[0, 0.31], [0.055, 0.31], [0.12, 0.31], [0.145, 0.32], [0.11, 0.39], [0.06, 0.46], [0, 0.475]];
  if (family === 'round') capProfile = [[0, 0.31], [0.05, 0.31], [0.12, 0.31], [0.155, 0.32], [0.135, 0.36], [0.07, 0.39], [0, 0.395]];
  if (custom?.cap) capProfile = custom.cap;
  if (young && family === 'morel') {
    // A young morel: a short pale stem and a slim, dark grey conical cap that is already pitted.
    capProfile = [[0, 0.1], [0.03, 0.102], [0.05, 0.115], [0.06, 0.16], [0.056, 0.23], [0.038, 0.3], [0.016, 0.35], [0, 0.375]];
  } else if (young) {
    // A young cap is a rounded button: narrower, its margin curled down against the stem, the veil still closed.
    const base = capProfile[0][1];
    const widest = Math.max(...capProfile.map(point => point[0])) * 0.66, rise = Math.max(...capProfile.map(point => point[1])) - base;
    const stretch = THREE.MathUtils.clamp(widest * 0.95 / rise, 1.1, 3.2);
    capProfile = capProfile.map(([radius, height], index) => [radius * 0.66, base + (height - base) * stretch - (index >= 1 && index <= 3 ? 0.03 * (index / 3) : 0)]);
    if (family === 'parasol' || family === 'russula') {
      // These caps are flat discs when grown; the young button is a plain dome with its margin tucked in.
      const radiusMax = widest, top = radiusMax * 0.9;
      capProfile = [[0.012, base], [radiusMax * 0.4, base - 0.004], [radiusMax * 0.8, base - 0.012], [radiusMax, base + 0.01],
        ...[0.35, 0.7, 1.0, 1.3, 1.5].map(angle => [radiusMax * Math.cos(angle), base + 0.01 + top * Math.sin(angle)] as number[]), [0, base + 0.01 + top]];
    }
  }
  const capGeometry = new THREE.LatheGeometry(capProfile.map(point => new THREE.Vector2(point[0], point[1])), 64);
  const positions = capGeometry.attributes.position;
  const ripple = (angle: number, radius: number) => {
    if (milkcap) return Math.sin(angle * 9 + 0.4) * radius * 0.02;
    if (family === 'funnel') return (Math.sin(angle * 9 + 0.4) * 0.65 + Math.sin(angle * 4 + 1.7) * 0.4 + Math.sin(angle * 15 + 2.2) * 0.15) * radius * 0.1;
    return Math.sin(angle * 9 + 0.4) * radius * (kind === 'hedgehog' ? 0.1 : 0.02);
  };
  for (let index = 0; index < positions.count; index++) {
    const angle = Math.atan2(positions.getZ(index), positions.getX(index));
    const radius = Math.hypot(positions.getX(index), positions.getZ(index));
    positions.setY(index, positions.getY(index) + ripple(angle, radius));
  }
  capGeometry.computeVertexNormals();
  const originalIndices = capGeometry.index!;
  const upperIndices: number[] = [], lowerIndices: number[] = [];
  for (let segment = 0; segment < 64; segment++) {
    for (let profile = 0; profile < capProfile.length - 1; profile++) {
      const target = profile < 3 ? lowerIndices : upperIndices;
      const offset = (segment * (capProfile.length - 1) + profile) * 6;
      for (let corner = 0; corner < 6; corner++) target.push(originalIndices.getX(offset + corner));
    }
  }
  capGeometry.setIndex([...lowerIndices, ...upperIndices]);
  capGeometry.clearGroups();
  capGeometry.addGroup(0, lowerIndices.length, 1);
  capGeometry.addGroup(lowerIndices.length, upperIndices.length, 0);
  mushroom.add(new THREE.Mesh(capGeometry, [capMaterial, undersideMaterial]));
  const poreLayer = family === 'bolete' || kind === 'hedgehog';
  const poreRadius = capProfile[3][0] * 0.94;
  // Height of the cap's lower surface at a given radius, so gills follow the real geometry.
  const surfaceHeight = (radius: number, angle: number) => {
    let height = capProfile[3][1];
    for (let point = 0; point < 3; point++) {
      const [x0, y0] = capProfile[point], [x1, y1] = capProfile[point + 1];
      if (radius <= x1 || point === 2) { height = y0 + (y1 - y0) * Math.min(1, Math.max(0, (radius - x0) / (x1 - x0))); break; }
    }
    return height + ripple(angle, radius);
  };
  const details: THREE.BufferGeometry[] = [];
  const detailCount = poreLayer ? 220 : family === 'morel' ? 0 : milkcap ? 110 : family === 'funnel' ? 84 : 56;
  const gillInner = Math.max(0.034, capProfile[0][0] + 0.004), gillOuter = capProfile[3][0] * 0.93;
  for (let index = 0; index < detailCount; index++) {
    const angle = index / detailCount * Math.PI * 2;
    if (poreLayer) {
      // Pores sit on the cap's own lower surface, so there is no separate plate under the cap.
      const radius = poreRadius * (0.2 + random() * 0.8);
      const pore = kind === 'hedgehog' ? new THREE.ConeGeometry(0.0018, 0.014, 4) : new THREE.SphereGeometry(0.0017, 4, 3);
      pore.translate(Math.cos(angle) * radius, surfaceHeight(radius, angle) - (kind === 'hedgehog' ? 0.007 : 0.001), Math.sin(angle) * radius);
      details.push(pore);
    } else {
      const points = [0, 0.33, 0.66, 1].map(step => {
        const radius = gillInner + (gillOuter - gillInner) * step;
        return new THREE.Vector3(Math.cos(angle) * radius, surfaceHeight(radius, angle) - 0.002, Math.sin(angle) * radius);
      });
      details.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 4, 0.0018, 3, false));
    }
  }
  const detailColor = ({ porcini: '#968764', 'saffron-milkcap': '#d9843a', 'devils-bolete': '#a8321f', 'slippery-jack': '#c9a62e', 'green-russula': '#ece6d4', sickener: '#ece6d4', 'milk-mushroom': '#e5dcc0', 'honey-fungus': '#d9c9a0', 'birch-bolete': '#cfc7aa', 'aspen-bolete': '#cfc7aa' } as Partial<Record<MushroomKind, string>>)[kind] ?? '#c5ad7d';
  if (details.length) mushroom.add(new THREE.Mesh(mergeGeometries(details), new THREE.MeshStandardMaterial({ color: detailColor, roughness: 1 })));
  details.forEach(geometry => geometry.dispose());
  const ring = young ? null : custom?.ring ?? (family === 'amanita' || family === 'parasol' || kind === 'destroying-angel' ? [0.048, 0.216] : null);
  if (ring) {
    const collar = new THREE.Mesh(new THREE.ConeGeometry(ring[0], ring[0] * 0.5, 32, 1, true), undersideMaterial);
    collar.position.y = ring[1];
    mushroom.add(collar);
  }
  return finalize(mushroom);
}

/**
 * Hen of the woods (Krause Glucke look): a stemless, ruffled rosette of curly ribbons, pale at the core and
 * yellow-brown at the tips. The origin is the point touching the trunk and +z points away from it, so the
 * clump sits flat on the ground with its back against the tree.
 */
function frondMushroom(kind: MushroomKind): THREE.Group {
  const group = new THREE.Group();
  const random = randomGenerator(Object.keys(species).indexOf(kind) * 37 + 18);
  const core = new THREE.Color('#ecdca8'), mid = new THREE.Color('#e4cc86'), tip = new THREE.Color('#bf9040'), dark = new THREE.Color('#7a5420');
  // Several overlapping sub-clumps of unequal size make the outline irregular.
  // A full-grown hen is a tall, rounded mass of curls, roughly the size of one to two heads: about 40 cm across and 25 cm high at scale 1.
  const clumps = [[0, 0.11, 0.13, 1.45], [-0.11, 0.08, 0.12, 1.05], [0.115, 0.08, 0.125, 1.1], [0.02, 0.07, 0.24, 0.95], [-0.05, 0.15, 0.2, 0.9], [0.06, 0.17, 0.12, 0.8]];
  const ribbons: THREE.BufferGeometry[] = [];
  const side = new THREE.Vector3(), normal = new THREE.Vector3(), point = new THREE.Vector3();
  for (let index = 0; index < 1100; index++) {
    const [cx, cy, cz, size] = clumps[Math.min(clumps.length - 1, Math.floor(Math.pow(random(), 1.5) * clumps.length))];
    const polar = Math.acos(1 - random() * 0.9), azimuth = random() * Math.PI * 2;
    const direction = new THREE.Vector3(Math.sin(polar) * Math.cos(azimuth), Math.cos(polar) * 0.75 + 0.05, Math.sin(polar) * Math.sin(azimuth) * 0.9 + 0.1).normalize();
    side.crossVectors(direction, new THREE.Vector3(0, 1, 0)); if (side.lengthSq() < 0.01) side.set(1, 0, 0); side.normalize();
    normal.crossVectors(side, direction).normalize();
    // Ribbons start inside the clump so the whole mass is filled, not just its surface.
    const start = new THREE.Vector3(cx, cy, cz).addScaledVector(direction, (0.2 + random() * 0.8) * 0.045 * size);
    const length = (0.04 + random() * 0.045) * size, width = (0.018 + random() * 0.024) * size;
    const phase = random() * 6.28, frequency = 8 + random() * 8, curl = 0.5 + random() * 0.7, shade = random();
    const columns = 8, rows = 3, positions: number[] = [], colors: number[] = [], indices: number[] = [];
    for (let column = 0; column <= columns; column++) for (let row = 0; row <= rows; row++) {
      const u = column / columns, v = row / rows * 2 - 1;
      const span = width * (0.3 + 0.8 * Math.sin(u * Math.PI * 0.5)) * (1 - Math.pow(u, 5) * 0.75); // rounded lobe tips
      // Ruffle: the edges wave quickly while the whole ribbon curls up toward its sides.
      point.copy(start).addScaledVector(direction, length * u).addScaledVector(side, v * span)
        .addScaledVector(normal, Math.sin(u * frequency + phase) * 0.007 * u * (0.4 + Math.abs(v)) + v * v * span * curl * 0.8);
      point.y = Math.max(point.y - u * u * 0.02, 0.005 + random() * 0.003);
      positions.push(point.x, point.y, point.z);
      const warm = Math.min(1, u * 1.1 + shade * 0.25);
      const color = (warm < 0.5 ? core.clone().lerp(mid, warm * 2) : mid.clone().lerp(tip, (warm - 0.5) * 2)).lerp(dark, Math.max(0, u - 0.7) * (0.2 + shade * 0.5) * (0.4 + Math.abs(v) * 0.6));
      colors.push(color.r, color.g, color.b);
    }
    for (let column = 0; column < columns; column++) for (let row = 0; row < rows; row++) {
      const first = column * (rows + 1) + row, second = first + rows + 1;
      indices.push(first, second, first + 1, second, second + 1, first + 1);
    }
    const ribbon = new THREE.BufferGeometry();
    ribbon.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    ribbon.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    ribbon.setIndex(indices);
    ribbon.computeVertexNormals();
    ribbons.push(ribbon);
  }
  const merged = mergeGeometries(ribbons);
  // Trim to about 41 cm across and sit the lowest curls on the ground.
  merged.scale(0.88, 0.88, 0.88); merged.computeBoundingBox(); merged.translate(0, 0.004 - merged.boundingBox!.min.y, 0);
  group.add(new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide })));
  ribbons.forEach(geometry => geometry.dispose());
  return finalize(group);
}

/**
 * Chanterelle: one continuous funnel, a short tapering stem flaring into a wavy, irregular cap. Textures are
 * unwrapped from real photographs (see scripts/build-chanterelle-textures.py): forked ridges run from the
 * cap edge down the stem on the underside, and the top is smooth egg-yellow, paler toward the centre.
 */
function chanterelleMushroom(): THREE.Group {
  const group = new THREE.Group();
  const loader = new THREE.TextureLoader();
  const load = (url: string) => { const map = loader.load(url); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = THREE.RepeatWrapping; map.anisotropy = 4; return map; };
  const rim = 0.085;
  // [radius, height] from the stem base to the cap edge (outside) and from the cap centre to the edge (inside).
  const outer = [[0.011, 0], [0.015, 0.014], [0.017, 0.038], [0.024, 0.06], [0.04, 0.078], [0.062, 0.095], [rim, 0.111]];
  const inner = [[0, 0.066], [0.02, 0.07], [0.042, 0.086], [0.064, 0.103], [rim, 0.114]];
  const smooth = (points: number[][]) => new THREE.SplineCurve(points.map(point => new THREE.Vector2(point[0], point[1]))).getPoints(points.length * 4);
  const build = (points: number[][], map: THREE.Texture, roughness: number) => {
    const geometry = new THREE.LatheGeometry(smooth(points), 64);
    const positions = geometry.attributes.position;
    for (let index = 0; index < positions.count; index++) {
      const x = positions.getX(index), z = positions.getZ(index), y = positions.getY(index);
      const angle = Math.atan2(z, x), radius = Math.hypot(x, z), edge = Math.max(0, radius / rim - 0.3) / 0.7;
      // Wavy, lobed margin: the outline bulges unevenly and the rim rises and dips.
      const lobes = Math.sin(angle * 2 + 0.5) * 0.6 + Math.sin(angle * 7 + 1.3) * 0.4;
      const wave = Math.sin(angle * 3 + 1) * 0.5 + Math.sin(angle * 5 + 2) * 0.35 + Math.sin(angle * 9) * 0.25;
      const stretch = 1 + 0.12 * lobes * edge * edge;
      positions.setXYZ(index, x * stretch, y + wave * 0.02 * edge * edge * edge, z * stretch);
    }
    geometry.computeVertexNormals();
    return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map, roughness, side: THREE.DoubleSide }));
  };
  group.add(build(outer, load('/assets/chanterelle/underside.jpg'), 0.88));
  group.add(build(inner, load('/assets/chanterelle/top.jpg'), 0.62));
  return finalize(group);
}

function puffballMushroom(kind: MushroomKind): THREE.Group {
  const group = new THREE.Group();
  const earthball = kind === 'earthball';
  const random = randomGenerator(Object.keys(species).indexOf(kind) * 37 + 18);
  const map = texture((context, size) => {
    context.fillStyle = species[kind].cap;
    context.fillRect(0, 0, size, size);
    if (earthball) {
      // Thick cuticle broken into dark-edged scales.
      for (let index = 0; index < 900; index++) {
        context.fillStyle = `rgba(${random() > 0.5 ? '196,164,78' : '120,92,36'},${0.25 + random() * 0.3})`;
        context.beginPath();
        context.ellipse(random() * size, random() * size, 6 + random() * 10, 5 + random() * 8, random() * 6, 0, Math.PI * 2);
        context.fill();
      }
      context.strokeStyle = 'rgba(70,50,18,0.55)';
      context.lineWidth = 2;
      for (let index = 0; index < 520; index++) {
        let x = random() * size, y = random() * size;
        context.beginPath(); context.moveTo(x, y);
        for (let step = 0; step < 3; step++) { x += (random() - 0.5) * 36; y += (random() - 0.5) * 36; context.lineTo(x, y); }
        context.stroke();
      }
    } else {
      // Short pale-brown spines with scars where they have fallen off.
      for (let index = 0; index < 9000; index++) {
        context.fillStyle = `rgba(${random() > 0.6 ? '120,92,60' : '255,250,236'},${0.25 + random() * 0.4})`;
        context.beginPath();
        context.arc(random() * size, random() * size, 0.8 + random() * 1.8, 0, Math.PI * 2);
        context.fill();
      }
    }
  });
  const profile = earthball
    ? [[0, 0.012], [0.04, 0.012], [0.075, 0.035], [0.098, 0.075], [0.1, 0.115], [0.085, 0.155], [0.05, 0.184], [0, 0.196]]
    : [[0, 0], [0.026, 0], [0.03, 0.045], [0.055, 0.08], [0.078, 0.12], [0.083, 0.155], [0.066, 0.192], [0.035, 0.214], [0, 0.222]];
  group.add(new THREE.Mesh(
    new THREE.LatheGeometry(profile.map(point => new THREE.Vector2(point[0], point[1])), 48),
    new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: earthball ? 3 : 2, roughness: 0.9 }),
  ));
  return finalize(group);
}

function mushroomTemplate(kind: MushroomKind, young = false): THREE.Group {
  const shape = species[kind].shape;
  if (young && hasYoungForm(kind)) return capMushroom(kind, true);
  if (shape === 'frond') return frondMushroom(kind);
  if (shape === 'puffball') return puffballMushroom(kind);
  if (kind === 'chanterelle') return chanterelleMushroom();
  if (shape === 'conk') return kind === 'chaga' ? chagaConk(young) : bracketFungus(kind, young);
  // Honey fungus is one fruiting body here: the world sprouts it by the dozen from stumps, logs and trunks, which makes the tuft.
  return capMushroom(kind);
}

/**
 * Chaga: a black, cracked, charcoal-like lump on a birch trunk, rusty-brown where the crust has split. Its base sits on the
 * trunk at the origin and it swells along +y. Two forms: a broad flat cushion and a taller knobbly mass.
 */
function chagaConk(tall: boolean): THREE.Group {
  const group = new THREE.Group();
  const random = randomGenerator(tall ? 4417 : 2903);
  const map = texture((context, size) => {
    context.fillStyle = '#15100c';
    context.fillRect(0, 0, size, size);
    for (let index = 0; index < 260; index++) {
      context.fillStyle = `rgba(${random() > 0.5 ? '44,30,20' : '8,6,4'},${0.3 + random() * 0.4})`;
      context.beginPath(); context.ellipse(random() * size, random() * size, 6 + random() * 22, 5 + random() * 16, random() * 6, 0, Math.PI * 2); context.fill();
    }
    // The crust splits into blocks; the cracks show the rust-brown flesh beneath.
    for (let index = 0; index < 420; index++) {
      context.strokeStyle = random() < 0.35 ? `rgba(150,84,34,${0.5 + random() * 0.4})` : `rgba(66,46,30,${0.5 + random() * 0.4})`;
      context.lineWidth = 1 + random() * 2.2;
      let x = random() * size, y = random() * size;
      context.beginPath(); context.moveTo(x, y);
      for (let step = 0; step < 4; step++) { x += (random() - 0.5) * 46; y += (random() - 0.5) * 46; context.lineTo(x, y); }
      context.stroke();
    }
  }, 256);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const geometry = new THREE.SphereGeometry(1, 36, 24);
  const position = geometry.getAttribute('position');
  const lobes = Array.from({ length: tall ? 9 : 7 }, () => ({ direction: new THREE.Vector3(random() - 0.5, random() * 0.9, random() - 0.5).normalize(), amount: 0.12 + random() * 0.22, width: 3 + random() * 5 }));
  const point = new THREE.Vector3();
  for (let index = 0; index < position.count; index++) {
    point.fromBufferAttribute(position, index).normalize();
    let radius = 1;
    for (const lobe of lobes) radius += lobe.amount * Math.exp(-lobe.width * (1 - point.dot(lobe.direction)));
    radius += Math.sin(point.x * 23 + point.z * 17) * 0.025 + Math.sin(point.y * 31 + point.x * 11) * 0.02;
    const below = point.y < 0;
    // Broad cushion: wide and low; tall form: narrow along the trunk's width but swelling out further.
    const x = point.x * radius * (tall ? 0.11 : 0.2), z = point.z * radius * (tall ? 0.19 : 0.14), y = below ? point.y * radius * 0.03 - 0.01 : point.y * radius * (tall ? 0.22 : 0.13);
    position.setXYZ(index, x, y, z);
  }
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 4, roughness: 0.96, metalness: 0 });
  group.add(new THREE.Mesh(geometry, material));
  return finalize(group);
}

interface BracketLook { w: number; d: number; h: number; top: string; ring: string; band?: [number, string]; margin: string; under: string; cracks?: boolean }
const bracketLooks: Record<string, BracketLook> = {
  'tinder-fungus': { w: 0.2, d: 0.17, h: 0.15, top: '#8c8173', ring: '#4d453b', band: [0.84, '#b49a72'], margin: '#c9ae80', under: '#a58b66' },
  'birch-polypore': { w: 0.1, d: 0.085, h: 0.04, top: '#c8b496', ring: '#a89674', margin: '#efe7d3', under: '#efe8d8' },
  'red-belted-conk': { w: 0.19, d: 0.15, h: 0.1, top: '#2c231d', ring: '#171210', band: [0.74, '#c0501e'], margin: '#e9d9ae', under: '#e9d9ae', cracks: true },
  'oak-bracket': { w: 0.16, d: 0.14, h: 0.13, top: '#4b3320', ring: '#2a1b10', band: [0.9, '#a8742f'], margin: '#a8742f', under: '#8c5f2a', cracks: true },
};

/**
 * A bracket fungus (a shelf or hoof on a trunk). Local +y points out of the bark and the flat pore surface faces local +z (the world's
 * down once placed), so the bracket sticks out of the trunk with its pores underneath. `tall` is the thicker, more hoof-like form.
 */
function bracketFungus(kind: MushroomKind, tall: boolean): THREE.Group {
  const group = new THREE.Group(), look = bracketLooks[kind], random = randomGenerator(Object.keys(species).indexOf(kind) * 53 + (tall ? 7 : 3));
  const map = texture((context, size) => {
    // Rows run from the attachment point (v = 0) to the rim (v = 1): concentric growth zones, a coloured band, a pale margin.
    const base = new THREE.Color(look.top), ring = new THREE.Color(look.ring), band = look.band ? new THREE.Color(look.band[1]) : null, margin = new THREE.Color(look.margin), mix = new THREE.Color();
    for (let y = 0; y < size; y++) {
      const rho = y / size, zone = Math.sin(rho * 46 + Math.sin(rho * 9) * 1.4) * 0.5 + 0.5;
      mix.copy(base).lerp(ring, zone * 0.55 * (0.4 + rho * 0.6));
      if (band && rho > look.band![0] && rho < 0.97) mix.lerp(band, 0.85);
      if (rho >= 0.96) mix.lerp(margin, 0.9);
      context.fillStyle = `#${mix.getHexString()}`; context.fillRect(0, y, size, 1);
    }
    for (let index = 0; index < (look.cracks ? 500 : 120); index++) {
      context.strokeStyle = `rgba(10,8,6,${0.15 + random() * 0.3})`; context.lineWidth = 0.6 + random() * 1.4;
      const x = random() * size, y = random() * size * 0.9; context.beginPath(); context.moveTo(x, y); context.lineTo(x + (random() - 0.5) * 30, y + 4 + random() * 22); context.stroke();
    }
  }, 256);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const w = look.w * (tall ? 0.9 : 1.05), d = look.d * (tall ? 0.95 : 1.1), h = look.h * (tall ? 1.35 : 0.85), cols = 36, rows = 14;
  const positions: number[] = [], uvs: number[] = [], top: number[] = [], under: number[] = [];
  const sink = d * 0.18;
  for (let i = 0; i <= cols; i++) for (let j = 0; j <= rows; j++) {
    const theta = i / cols * Math.PI, rho = j / rows;
    const x = w * rho * Math.cos(theta), y = d * rho * Math.sin(theta) - sink, depth = rho * Math.sin(theta);
    // Thick against the trunk, thinning to a rounded rim; a slight wobble keeps the outline from being a perfect ellipse.
    const wobble = 1 + Math.sin(theta * 5 + rho * 3) * 0.04;
    const z = -h * Math.pow(Math.max(0, 1 - Math.pow(rho * wobble, 2.4)), 0.5) * (1 - 0.42 * depth);
    positions.push(x, y, z); uvs.push(i / cols, rho);
  }
  const count = (rows + 1) * (cols + 1), flatStart = count;
  for (let i = 0; i <= cols; i++) for (let j = 0; j <= rows; j++) {
    const theta = i / cols * Math.PI, rho = j / rows;
    positions.push(w * rho * Math.cos(theta), d * rho * Math.sin(theta) - sink, 0.004); uvs.push(i / cols, rho);
  }
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const a = i * (rows + 1) + j, b = a + 1, c = a + rows + 1, e = c + 1;
    top.push(a, c, b, b, c, e); under.push(flatStart + a, flatStart + b, flatStart + c, flatStart + b, flatStart + e, flatStart + c);
  }
  // A solid back wall where the bracket meets the bark, so no hollow shows when the fungus is picked and turned in the hand.
  for (const i of [0, cols]) for (let j = 0; j < rows; j++) {
    const a = i * (rows + 1) + j, b = a + 1, fa = flatStart + a, fb = flatStart + b;
    top.push(a, fa, b, b, fa, fb);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex([...top, ...under]); geometry.addGroup(0, top.length, 0); geometry.addGroup(top.length, under.length, 1);
  geometry.computeVertexNormals();
  const upper = new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 2, roughness: 0.92, side: THREE.DoubleSide });
  const lower = new THREE.MeshStandardMaterial({ color: look.under, roughness: 0.95, side: THREE.DoubleSide });
  group.add(new THREE.Mesh(geometry, [upper, lower]));
  return finalize(group);
}

/** Copy of `geometry` keeping only the triangles `keep` accepts (called with the triangle's centre). Material groups survive. */
function trimTriangles(geometry: THREE.BufferGeometry, keep: (x: number, y: number, z: number) => boolean): THREE.BufferGeometry {
  const source = geometry.index ? geometry.toNonIndexed() : geometry, position = source.getAttribute('position');
  const groups = source.groups.length ? source.groups : [{ start: 0, count: position.count, materialIndex: 0 }];
  const names = Object.keys(source.attributes), data = new Map(names.map(name => [name, [] as number[]]));
  const result = new THREE.BufferGeometry(), kept: { start: number; count: number; materialIndex: number }[] = [];
  let vertices = 0;
  for (const group of groups) {
    const first = vertices;
    for (let start = group.start; start + 2 < group.start + group.count; start += 3) {
      const x = (position.getX(start) + position.getX(start + 1) + position.getX(start + 2)) / 3, y = (position.getY(start) + position.getY(start + 1) + position.getY(start + 2)) / 3, z = (position.getZ(start) + position.getZ(start + 1) + position.getZ(start + 2)) / 3;
      if (!keep(x, y, z)) continue;
      for (const name of names) {
        const attribute = source.getAttribute(name);
        for (let corner = 0; corner < 3; corner++) for (let item = 0; item < attribute.itemSize; item++) data.get(name)!.push(attribute.getComponent(start + corner, item));
      }
      vertices += 3;
    }
    if (vertices > first) kept.push({ start: first, count: vertices - first, materialIndex: group.materialIndex ?? 0 });
  }
  for (const name of names) result.setAttribute(name, new THREE.BufferAttribute(new Float32Array(data.get(name)!), source.getAttribute(name).itemSize));
  for (const group of kept) result.addGroup(group.start, group.count, group.materialIndex);
  return result;
}

/**
 * Shows a mushroom after animals have eaten `eaten` (0-1) of its cap: a bite taken from one side, or no cap at all once it is all gone.
 * Child 0 is the stem; the cap and its details follow. Calling it again recomputes from the untouched shapes.
 */
export function biteMushroom(mushroom: THREE.Group, eaten: number, seed = 0): void {
  const parts = mushroom.children.slice(1).filter((child): child is THREE.Mesh => child instanceof THREE.Mesh);
  for (const part of parts) part.userData.pristine ??= part.geometry;
  if (eaten <= 0.001) { for (const part of parts) { part.geometry = part.userData.pristine; part.visible = true; } return; }
  if (eaten >= 0.98) { for (const part of parts) part.visible = false; return; }
  const cap = parts[0];
  if (!cap) return;
  const angle = seed * 2.399 + 0.7, dx = Math.cos(angle), dz = Math.sin(angle), pristine = cap.userData.pristine as THREE.BufferGeometry, position = pristine.getAttribute('position');
  const shadow: number[] = [];
  const probe = pristine.index ? pristine.toNonIndexed().getAttribute('position') : position;
  for (let index = 0; index + 2 < probe.count; index += 3) shadow.push(dx * (probe.getX(index) + probe.getX(index + 1) + probe.getX(index + 2)) / 3 + dz * (probe.getZ(index) + probe.getZ(index + 1) + probe.getZ(index + 2)) / 3);
  shadow.sort((a, b) => a - b);
  const threshold = shadow[Math.min(shadow.length - 1, Math.floor(shadow.length * (1 - eaten)))];
  for (const part of parts) { part.visible = true; part.geometry = trimTriangles(part.userData.pristine, (x, _y, z) => dx * x + dz * z < threshold); }
}

export function createMushroom(kind: MushroomKind, young = false): THREE.Group {
  const key = young && (hasYoungForm(kind) || species[kind].shape === 'conk') ? `${kind}:young` : kind;
  if (!mushroomTemplates.has(key)) mushroomTemplates.set(key, mushroomTemplate(kind, young));
  return mushroomTemplates.get(key)!.clone();
}

export function createGrassGeometry(): THREE.BufferGeometry {
  const geometries: THREE.BufferGeometry[] = [];
  const random = randomGenerator(54);
  for (let index = 0; index < 7; index++) {
    const height = 0.17 + random() * 0.32;
    const blade = new THREE.PlaneGeometry(0.021 + random() * 0.012, height, 1, 3);
    const positions = blade.attributes.position;
    for (let vertex = 0; vertex < positions.count; vertex++) {
      const fraction = (positions.getY(vertex) + height / 2) / height;
      positions.setX(vertex, positions.getX(vertex) * (1 - fraction * 0.92) + fraction * fraction * 0.10);
      positions.setZ(vertex, fraction * fraction * 0.08);
    }
    blade.translate(0, height / 2, 0);
    blade.rotateY(random() * Math.PI * 2);
    blade.translate((random() - 0.5) * 0.14, 0, (random() - 0.5) * 0.14);
    geometries.push(blade);
  }
  const result = mergeGeometries(geometries);
  result.computeVertexNormals();
  geometries.forEach(geometry => geometry.dispose());
  return result;
}

export function createMeadowTexture(): THREE.CanvasTexture {
  const random = randomGenerator(417);
  const map = texture((context, size) => {
    context.fillStyle = '#627446';
    context.fillRect(0, 0, size, size);
    for (let index = 0; index < 28000; index++) {
      const x = random() * size, y = random() * size;
      context.strokeStyle = random() > 0.5 ? `rgba(174,184,100,${0.1 + random() * 0.5})` : `rgba(31,65,28,${0.1 + random() * 0.5})`;
      context.lineWidth = 0.6 + random();
      context.beginPath(); context.moveTo(x, y); context.lineTo(x + (random() - 0.5) * 8, y - 2 - random() * 12); context.stroke();
    }
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(84, 84);
  return map;
}

export function createLeafGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(-0.06, 0.04, -0.07, 0.13, 0, 0.23);
  shape.bezierCurveTo(0.07, 0.13, 0.06, 0.04, 0, 0);
  const geometry = new THREE.ShapeGeometry(shape, 5);
  const positions = geometry.attributes.position;
  for (let index = 0; index < positions.count; index++) positions.setZ(index, Math.abs(positions.getX(index)) * 0.2);
  geometry.rotateX(-Math.PI / 2);
  geometry.computeVertexNormals();
  return geometry;
}
/** Fine grey speckle for bare rock and snow: close to white so the terrain's vertex colours decide rock, scree, snow or ice. */
/** Neutral warm sand: fine grains and faint wind ripples; the terrain's vertex colours supply the hue. */
export function createSandTexture(): THREE.CanvasTexture {
  const random = randomGenerator(1291);
  const map = texture((context, size) => {
    context.fillStyle = '#efe6d2';
    context.fillRect(0, 0, size, size);
    for (let index = 0; index < 6500; index++) {
      const x = random() * size, y = random() * size, tone = Math.floor(205 + random() * 50);
      context.fillStyle = `rgba(${tone},${tone - 8},${tone - 26},${0.16 + random() * 0.34})`;
      context.beginPath(); context.ellipse(x, y, 0.5 + random() * 2.2, 0.4 + random() * 1.6, random() * 3, 0, Math.PI * 2); context.fill();
    }
    for (let index = 0; index < 36; index++) {
      context.strokeStyle = `rgba(120,98,60,${0.05 + random() * 0.08})`; context.lineWidth = 0.7 + random() * 0.8;
      const y = random() * size, x = random() * size; context.beginPath(); context.moveTo(x, y);
      context.bezierCurveTo(x + 20, y - 4 + random() * 8, x + 42, y + 4 - random() * 8, x + 64 + random() * 30, y + (random() - 0.5) * 6); context.stroke();
    }
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(70, 70);
  return map;
}

export function createAlpineTexture(): THREE.CanvasTexture {
  const random = randomGenerator(733);
  const map = texture((context, size) => {
    context.fillStyle = '#d9d9d6';
    context.fillRect(0, 0, size, size);
    for (let index = 0; index < 5200; index++) {
      const x = random() * size, y = random() * size, tone = Math.floor(150 + random() * 105);
      context.fillStyle = `rgba(${tone},${tone},${tone + 4},${0.18 + random() * 0.4})`;
      context.beginPath(); context.ellipse(x, y, 0.8 + random() * 3.5, 0.6 + random() * 2.4, random() * 3, 0, Math.PI * 2); context.fill();
    }
    for (let index = 0; index < 90; index++) {
      context.strokeStyle = `rgba(70,70,74,${0.05 + random() * 0.14})`; context.lineWidth = 0.6 + random();
      const x = random() * size, y = random() * size; context.beginPath(); context.moveTo(x, y); context.lineTo(x + (random() - 0.5) * 40, y + (random() - 0.5) * 40); context.stroke();
    }
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(70, 70);
  return map;
}
