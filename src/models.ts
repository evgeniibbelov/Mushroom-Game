import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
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
export const hasYoungForm = (kind: MushroomKind): boolean => kind !== 'chanterelle' && ['bolete', 'amanita', 'parasol', 'bell', 'round', 'russula', 'morel', 'honey'].includes(species[kind].shape);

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
  // A young honey fungus button sits on a short, stout stem: the stem stretches as the cap opens.
  const youngHoney = young && family === 'honey';
  const stemProfile = (young && family === 'morel' ? [[0, 0], [0.028, 0], [0.034, 0.02], [0.03, 0.06], [0.027, 0.1], [0.025, 0.11], [0, 0.112]] : youngHoney ? [[0, 0], [0.02, 0], [0.023, 0.03], [0.021, 0.08], [0.019, 0.11], [0, 0.115]] : undefined) ?? custom?.stem ?? (milkcap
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
  if (youngHoney) capProfile = capProfile.map(([radius, height]) => [radius, height - 0.09]);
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
  if (family === 'morel') {
    // Spread the honeycomb by length along the profile, so the pits on the short lower bands are not squashed.
    const along = [0];
    for (let point = 1; point < capProfile.length; point++) along.push(along[point - 1] + Math.hypot(capProfile[point][0] - capProfile[point - 1][0], capProfile[point][1] - capProfile[point - 1][1]));
    const uv = capGeometry.attributes.uv, total = along[along.length - 1];
    for (let index = 0; index < uv.count; index++) uv.setY(index, along[index % capProfile.length] / total);
  }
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
      // A morel has no gills: its honeycomb runs right down to the cap's margin, only the flat ring against the stem is plain.
      const target = profile < (family === 'morel' ? 1 : 3) ? lowerIndices : upperIndices;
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

function mushroomTemplate(kind: MushroomKind, young = false, age?: number, straight = false): THREE.Group {
  const shape = species[kind].shape;
  if (young && hasYoungForm(kind)) return capMushroom(kind, true);
  if (shape === 'frond') return frondMushroom(kind);
  if (shape === 'puffball') return puffballMushroom(kind);
  if (kind === 'chanterelle') return chanterelleMushroom();
  if (shape === 'conk') return kind === 'chaga' ? chagaConk(young) : bracketFungus(kind, age ?? (young ? 0 : 1), straight);
  // Honey fungus is one fruiting body here: the world sprouts it by the dozen from stumps, logs and trunks, which makes the tuft.
  return capMushroom(kind);
}

/** Width across the trunk of a chaga template, in metres at scale 1; chagaOnTrunk sizes it against the birch from this. */
export const chagaWidth = 0.2;
/** Radius of the trunk the base of a chaga template curls around, as a share of its width. */
const chagaBarkRadius = 0.625;

/**
 * Chaga: a sterile conk, a black, charcoal-like lump on a birch trunk. Its crust is split by deep cracks into knobbly blocks,
 * rusty-brown where the cracks open onto the flesh beneath. The base sits on the trunk at the origin and it swells along +y;
 * local x runs across the trunk (the base curls back with the bark's curve) and local z runs up and down it. Two forms: a
 * low, broad cushion and a taller lump that juts further out of the bark.
 */
function chagaConk(tall: boolean): THREE.Group {
  const group = new THREE.Group();
  const random = randomGenerator(tall ? 4417 : 2903);
  const map = texture((context, size) => {
    // Fine grit and pitting over the crust; the colour itself comes from the vertex colours.
    context.fillStyle = '#d8d2cc';
    context.fillRect(0, 0, size, size);
    for (let index = 0; index < 5000; index++) {
      const shade = 70 + random() * 185;
      context.fillStyle = `rgba(${shade},${shade * 0.92},${shade * 0.85},${0.25 + random() * 0.5})`;
      context.fillRect(random() * size, random() * size, 1 + random() * 3, 1 + random() * 3);
    }
    for (let index = 0; index < 600; index++) {
      context.strokeStyle = `rgba(20,14,10,${0.3 + random() * 0.5})`;
      context.lineWidth = 0.6 + random() * 1.2;
      let x = random() * size, y = random() * size;
      context.beginPath(); context.moveTo(x, y);
      for (let step = 0; step < 3; step++) { x += (random() - 0.5) * 14; y += (random() - 0.5) * 14; context.lineTo(x, y); }
      context.stroke();
    }
  }, 256);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 2);
  // Cellular noise: the gap between the nearest and second-nearest seed is small along cell borders, which become the cracks.
  const seeds = new Map<string, THREE.Vector3>();
  const seed = (i: number, j: number, k: number) => {
    const key = `${i},${j},${k}`;
    if (!seeds.has(key)) seeds.set(key, new THREE.Vector3(i + random(), j + random(), k + random()));
    return seeds.get(key)!;
  };
  const cells = (p: THREE.Vector3): number => {
    const ci = Math.floor(p.x), cj = Math.floor(p.y), ck = Math.floor(p.z);
    let first = Infinity, second = Infinity;
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (let k = ck - 1; k <= ck + 1; k++) {
      const distance = p.distanceTo(seed(i, j, k));
      if (distance < first) { second = first; first = distance; } else if (distance < second) second = distance;
    }
    return second - first;
  };
  const smooth = (edge: number, value: number) => { const t = Math.min(1, Math.max(0, value / edge)); return 1 - t * t * (3 - 2 * t); };
  // A few broad swellings give the lump its outline; dozens of small knobs make the bumpy, warty surface.
  const lobes = Array.from({ length: tall ? 6 : 5 }, () => ({ direction: new THREE.Vector3(random() - 0.5, 0.2 + random() * 0.8, random() - 0.5).normalize(), amount: 0.1 + random() * 0.18, width: 2.5 + random() * 3 }));
  const knobs = Array.from({ length: 70 }, () => ({ direction: new THREE.Vector3(random() - 0.5, random() * 1.1 - 0.1, random() - 0.5).normalize(), amount: 0.04 + random() * 0.09, width: 30 + random() * 80 }));
  // An icosphere has no poles, so no seam or pinch shows on the face of the lump.
  const sphere = new THREE.IcosahedronGeometry(1, 32);
  sphere.deleteAttribute('normal'); sphere.deleteAttribute('uv');
  const geometry = mergeVertices(sphere);
  const position = geometry.getAttribute('position'), colors: number[] = [], uvs: number[] = [];
  const point = new THREE.Vector3(), probe = new THREE.Vector3(), colour = new THREE.Color();
  const crust = new THREE.Color('#0b0806'), crustLight = new THREE.Color('#211a14'), rust = new THREE.Color('#7a4119'), deep = new THREE.Color('#2a180c');
  const half = tall ? { x: 0.085, z: 0.13, y: 0.12 } : { x: 0.1, z: 0.115, y: 0.075 };
  for (let index = 0; index < position.count; index++) {
    point.fromBufferAttribute(position, index).normalize();
    let radius = 1;
    for (const lobe of lobes) radius += lobe.amount * Math.exp(-lobe.width * (1 - point.dot(lobe.direction)));
    for (const knob of knobs) radius += knob.amount * Math.exp(-knob.width * (1 - point.dot(knob.direction)));
    const top = Math.max(0, point.y);
    // Wide, deep cracks between blocks of crust, and finer ones splitting the blocks again.
    const gap = cells(probe.copy(point).multiplyScalar(3.6).addScalar(11)), crack = smooth(0.075, gap) * Math.min(1, top * 3);
    const fine = smooth(0.05, cells(probe.copy(point).multiplyScalar(8).addScalar(37))) * Math.min(1, top * 3);
    // Each block of crust between the cracks bulges into its own knob.
    radius += Math.sqrt(Math.min(gap, 0.35) / 0.35) * 0.09 * Math.min(1, top * 3) - crack * 0.12 - fine * 0.045;
    const below = point.y < 0;
    const x = point.x * radius * half.x, z = point.z * radius * half.z;
    const y = below ? point.y * radius * 0.025 - 0.012 : point.y * radius * half.y;
    position.setXYZ(index, x, y, z);
    uvs.push(point.x * 0.5 + 0.5, point.z * 0.5 + 0.5);
    colour.copy(crust).lerp(crustLight, Math.max(0, Math.sin(point.x * 17 + point.z * 13) * Math.sin(point.y * 19)) * 0.6 + random() * 0.15);
    // Only the bottoms of the cracks show the rusty flesh; their walls and the finer splits stay dark.
    colour.lerp(deep, Math.min(1, fine * 1.1 + crack * 0.6)).lerp(rust, Math.max(0, crack - 0.45) / 0.55);
    colors.push(colour.r, colour.g, colour.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  // Scale so the lump is exactly chagaWidth across the trunk.
  geometry.computeBoundingBox();
  const across = geometry.boundingBox!.max.x - geometry.boundingBox!.min.x;
  geometry.scale(chagaWidth / across, chagaWidth / across, chagaWidth / across);
  // Curl back with the trunk, so the edges of the base hug the bark instead of standing off it. chagaOnTrunk sizes each lump
  // to the same share of its birch's girth, so one curve fits them all.
  const bark = chagaWidth * chagaBarkRadius;
  for (let index = 0; index < position.count; index++) {
    const x = position.getX(index);
    position.setY(index, position.getY(index) - (bark - Math.sqrt(Math.max(0, bark * bark - x * x))));
  }
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 1.5, vertexColors: true, roughness: 0.97, metalness: 0 });
  group.add(new THREE.Mesh(geometry, material));
  return finalize(group);
}

/** One age of a bracket fungus: its shape against the template's half-width and its colours. */
interface BracketAge {
  /** Reach out of the bark, thickness where it meets the bark and thickness at the rim, as shares of the half-width. */
  reach: number; base: number; rim: number;
  /** Growth ridges across the upper surface (each year adds one) and how deeply they are cut, as a share of the half-width. */
  ridges: number; ridge: number;
  /** Upper crust (by the bark, the oldest part), the darker grooves between ridges, an optional coloured band behind the rim
   * (from this share of the reach outward), the growing margin and how wide it is (share of the reach), and the pore surface. */
  crust: string; groove: string; band?: [number, string]; margin: string; marginWidth: number; pores: string;
  /** How cracked the crust is (0-1) and how much green algae has settled on it (0-1). */
  cracks: number; algae: number;
}
interface BracketLook {
  /** Shape of the upper surface from the bark to the rim: about 1 slopes all the way like a hoof, 3 is a domed cushion. */
  slope: number;
  /** Width of the attachment as a share of the full width (1: attached along the whole width; less: a kidney on a short neck). */
  waist: number;
  /** How far the rim rolls down below the pore surface, as a share of the half-width. */
  lip: number;
  /** Young (a soft rounded knob), mature and old (woody, dark, cracked). */
  ages: [BracketAge, BracketAge, BracketAge];
}
const bracketLooks: Record<string, BracketLook> = {
  // Fomes fomentarius: a grey hoof with deep growth ridges; brown and soft while young, black-grey, cracked and green with algae when old.
  'tinder-fungus': { slope: 1.25, waist: 1, lip: 0, ages: [
    { reach: 0.55, base: 0.7, rim: 0.3, ridges: 0, ridge: 0, crust: '#8a6a45', groove: '#6e5538', margin: '#e4d6b8', marginWidth: 0.4, pores: '#cdb994', cracks: 0, algae: 0 },
    { reach: 1, base: 1.2, rim: 0.17, ridges: 5, ridge: 0.05, crust: '#8e8a83', groove: '#5c5852', band: [0.7, '#8f7759'], margin: '#c4a77c', marginWidth: 0.1, pores: '#9e8868', cracks: 0.12, algae: 0.1 },
    { reach: 1.1, base: 1.5, rim: 0.2, ridges: 7, ridge: 0.07, crust: '#5a5651', groove: '#35322e', band: [0.84, '#5f574c'], margin: '#716859', marginWidth: 0.06, pores: '#5f4b37', cracks: 0.6, algae: 0.45 },
  ] },
  // Fomitopsis betulina: a white knob, then a smooth tan kidney on a short neck with a thick rolled white rim; grey-brown and peeling when old.
  'birch-polypore': { slope: 3, waist: 0.5, lip: 0.07, ages: [
    { reach: 0.7, base: 0.6, rim: 0.38, ridges: 0, ridge: 0, crust: '#efe9dc', groove: '#e3dac6', margin: '#f7f4ec', marginWidth: 0.25, pores: '#f4f0e6', cracks: 0, algae: 0 },
    { reach: 1.25, base: 0.55, rim: 0.24, ridges: 0, ridge: 0, crust: '#b39875', groove: '#a08463', margin: '#efe6d2', marginWidth: 0.15, pores: '#f1eadb', cracks: 0.05, algae: 0 },
    { reach: 1.3, base: 0.55, rim: 0.22, ridges: 0, ridge: 0, crust: '#7d6c59', groove: '#635445', margin: '#a99a80', marginWidth: 0.08, pores: '#c8b084', cracks: 0.55, algae: 0.15 },
  ] },
  // Fomitopsis pinicola: a cream-and-orange knob, then a dark shelf with a red-orange belt and a cream rim; dull and blackened when old.
  'red-belted-conk': { slope: 1.6, waist: 1, lip: 0, ages: [
    { reach: 0.55, base: 0.65, rim: 0.32, ridges: 0, ridge: 0, crust: '#c8742e', groove: '#b2602a', margin: '#efe2b6', marginWidth: 0.45, pores: '#efe3bd', cracks: 0, algae: 0 },
    { reach: 1, base: 1, rim: 0.18, ridges: 5, ridge: 0.05, crust: '#3b2c24', groove: '#221915', band: [0.6, '#b4451c'], margin: '#ecdcae', marginWidth: 0.12, pores: '#e8d8ac', cracks: 0.1, algae: 0 },
    { reach: 1.05, base: 1.25, rim: 0.2, ridges: 7, ridge: 0.06, crust: '#35302c', groove: '#1d1916', band: [0.78, '#6e3420'], margin: '#9c8b6d', marginWidth: 0.07, pores: '#a99371', cracks: 0.4, algae: 0.2 },
  ] },
  // Phellinus robustus: a rusty knob, then a woody grey-brown hoof with a rusty rim; old ones are black, deeply cracked and mossy.
  'oak-bracket': { slope: 1.15, waist: 1, lip: 0, ages: [
    { reach: 0.5, base: 0.7, rim: 0.32, ridges: 0, ridge: 0, crust: '#8a5a28', groove: '#74491f', margin: '#c68e3e', marginWidth: 0.4, pores: '#a26b2c', cracks: 0, algae: 0 },
    { reach: 0.9, base: 1.25, rim: 0.18, ridges: 6, ridge: 0.05, crust: '#5b4b3d', groove: '#3a2f27', band: [0.8, '#8a5a2a'], margin: '#b07a34', marginWidth: 0.1, pores: '#8a5a28', cracks: 0.4, algae: 0.15 },
    { reach: 1, base: 1.55, rim: 0.22, ridges: 8, ridge: 0.07, crust: '#423d38', groove: '#26221f', band: [0.9, '#4e3a26'], margin: '#5f4b35', marginWidth: 0.06, pores: '#5e3f1f', cracks: 0.8, algae: 0.4 },
  ] },
};

/** Thickness at the bark and lip below the pores of a bracket of `age`, as shares of its half-width: what it takes up on the bark. */
export function bracketBulk(kind: MushroomKind, age: number): { base: number; lip: number } {
  const look = bracketLooks[kind];
  return { base: look.ages[age].base + look.ages[age].ridge, lip: look.lip };
}

/** Full width across the trunk of every bracket template at scale 1, in metres; the world sizes each bracket from this. */
export const bracketWidth = 0.2;
/** Half-width of a bracket as a share of the radius of the bark it grows on: the curve its back is curled to. */
export const bracketBarkShare = 0.6;

/** Fine grit and pitting for a fungus crust; the colour itself comes from vertex colours. */
function gritTexture(random: () => number): THREE.CanvasTexture {
  const map = texture((context, size) => {
    context.fillStyle = '#e2ddd6';
    context.fillRect(0, 0, size, size);
    for (let index = 0; index < 4200; index++) {
      const shade = 110 + random() * 145;
      context.fillStyle = `rgba(${shade},${shade * 0.95},${shade * 0.9},${0.2 + random() * 0.45})`;
      context.fillRect(random() * size, random() * size, 1 + random() * 2.5, 1 + random() * 2.5);
    }
    for (let index = 0; index < 260; index++) {
      context.strokeStyle = `rgba(40,32,26,${0.15 + random() * 0.3})`;
      context.lineWidth = 0.5 + random() * 0.9;
      let x = random() * size, y = random() * size;
      context.beginPath(); context.moveTo(x, y);
      for (let step = 0; step < 3; step++) { x += (random() - 0.5) * 12; y += (random() - 0.5) * 12; context.lineTo(x, y); }
      context.stroke();
    }
  }, 256);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 3);
  return map;
}

/**
 * A bracket fungus (a shelf or hoof on a trunk), at one of three ages: 0 young, 1 mature, 2 old. Local +y points out of the
 * bark and the pore surface faces local +z (the world's down once placed); local x runs across the trunk. It meets the bark
 * along its whole thick base, which is curled to the trunk's curve (see bracketBarkShare), and grows out to a thinner rounded
 * rim. The upper crust carries the year-by-year growth ridges, darker towards the bark, with a paler growing margin.
 */
function bracketFungus(kind: MushroomKind, stage: number, straight = false): THREE.Group {
  const group = new THREE.Group(), look = bracketLooks[kind], age = look.ages[stage];
  const random = randomGenerator(Object.keys(species).indexOf(kind) * 53 + stage * 17 + 5);
  const half = bracketWidth / 2, reach = age.reach * half, base = age.base * half, rim = age.rim * half, lip = look.lip * half;
  const phase = random() * Math.PI * 2, phase2 = random() * Math.PI * 2, crackPhase = random() * 100;
  const smooth = (low: number, high: number, value: number) => { const t = Math.min(1, Math.max(0, (value - low) / (high - low))); return t * t * (3 - 2 * t); };
  // Cellular noise for the cracked crust: the gap between the nearest and second-nearest seed is small along cell borders.
  const seeds = new Map<string, THREE.Vector3>();
  const seed = (i: number, j: number, k: number) => {
    const key = `${i},${j},${k}`;
    if (!seeds.has(key)) seeds.set(key, new THREE.Vector3(i + random(), j + random(), k + random()));
    return seeds.get(key)!;
  };
  const probe = new THREE.Vector3();
  const cells = (x: number, y: number, z: number): number => {
    probe.set(x, y, z);
    const ci = Math.floor(x), cj = Math.floor(y), ck = Math.floor(z);
    let first = Infinity, second = Infinity;
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (let k = ck - 1; k <= ck + 1; k++) {
      const distance = probe.distanceTo(seed(i, j, k));
      if (distance < first) { second = first; first = distance; } else if (distance < second) second = distance;
    }
    return second - first;
  };
  // Fine enough for several vertices across each growth ridge.
  const sphere = new THREE.IcosahedronGeometry(1, 40);
  sphere.deleteAttribute('normal'); sphere.deleteAttribute('uv');
  const geometry = mergeVertices(sphere);
  const position = geometry.getAttribute('position'), colours: number[] = [], uvs: number[] = [];
  const point = new THREE.Vector3(), colour = new THREE.Color();
  const crust = new THREE.Color(age.crust), groove = new THREE.Color(age.groove), band = age.band ? new THREE.Color(age.band[1]) : null;
  const margin = new THREE.Color(age.margin), pores = new THREE.Color(age.pores), algae = new THREE.Color('#5a6a38'), dark = new THREE.Color('#15110e');
  const barkRadius = straight ? Infinity : half / bracketBarkShare;
  for (let index = 0; index < position.count; index++) {
    point.fromBufferAttribute(position, index).normalize();
    // The sphere's +y half becomes the body (t: 0 at the bark, 1 at the rim); its -y half is squashed into a flat pad on the bark.
    const t = Math.max(0, point.y), ring = Math.sqrt(Math.max(1e-8, 1 - point.y * point.y));
    // Across a slice parallel to the bark, s runs from -1 on the upper crust to 1 on the pore surface.
    const s = THREE.MathUtils.clamp(point.z / ring, -1, 1);
    const plan = Math.atan2(t, point.x);
    const wobble = 1 + Math.sin(plan * 3 + phase) * 0.05 + Math.sin(plan * 7 + phase2) * 0.025;
    const waist = look.waist + (1 - look.waist) * smooth(0, 0.5, t);
    const x = half * point.x * wobble * waist;
    let y = point.y >= 0 ? reach * point.y * wobble : point.y * 0.012;
    // Thickness falls from the base to the rim; the growth ridges stand on top as rolls with grooves between them.
    const thick = rim + (base - rim) * Math.pow(Math.max(0, 1 - Math.pow(t, look.slope)), 0.8);
    // Each year's layer is a shell under the last one, so its edge runs parallel to the rim: across the top it follows the
    // distance from the bark, down the flanks it turns level. `grown` runs 0 at the oldest crust to 1 at the rim and the pores.
    const fall = s < 0 ? 0.5 - 0.5 * Math.pow(-s, 0.55) : 0.5 + 0.5 * Math.pow(s, 0.28);
    const grown = 1 - (1 - t) * (1 - fall * 0.85);
    const yearly = age.ridges * grown + Math.sin(plan * 2 + phase) * 0.15;
    const roll = age.ridges ? 1 - Math.pow(2 * (yearly - Math.floor(yearly)) - 1, 2) : 0;
    const ridged = roll * age.ridge * half * smooth(0.04, 0.2, grown) * smooth(0.98, 0.8, grown);
    const bottom = lip * smooth(0.72, 1, t), top = -thick - ridged;
    const middle = (top + bottom) / 2;
    let z = s < 0 ? middle + (top - middle) * Math.pow(-s, 0.55) : middle + (bottom - middle) * Math.pow(s, 0.28);
    // The crust splits into blocks as it ages: cracks sink into the top and darken.
    const upper = smooth(-0.15, -0.55, s), crackGap = age.cracks ? cells(x * 60 + crackPhase, y * 60, z * 45) : 1;
    const crack = age.cracks ? smooth(0.09 * age.cracks + 0.02, 0, crackGap) * upper * smooth(0.05, 0.25, t) : 0;
    z += crack * 0.004 * age.cracks;
    // Sit the pad a little into the bark and curl the base with the trunk, so its edges hug the bark instead of standing off it.
    y -= 0.008 + (straight ? 0 : barkRadius - Math.sqrt(Math.max(0, barkRadius * barkRadius - x * x)));
    position.setXYZ(index, x, y, z);
    uvs.push(x / half * 0.5 + 0.5, y / half * 0.5 + 0.5 - z / half * 0.5);
    // Colours: grooves between ridges darker, the oldest crust by the bark darkest, a band behind the rim, the pale growing margin.
    colour.copy(crust).lerp(groove, (age.ridges ? (1 - roll) * 0.75 : 0.25 * (1 - grown)) + (1 - grown) * 0.15);
    if (band && age.band) colour.lerp(band, smooth(age.band[0] - 0.04, age.band[0] + 0.06, grown) * 0.85);
    colour.lerp(margin, smooth(1 - age.marginWidth, 1 - age.marginWidth * 0.35, grown));
    // Green algae settle in patches on the upper crust of the old ones.
    if (age.algae) {
      const patch = Math.sin(x * 70 + phase) * Math.sin(y * 55 + phase2) + Math.sin((x + y) * 130) * 0.4;
      colour.lerp(algae, age.algae * upper * smooth(0.2, 0.9, patch));
    }
    colour.lerp(dark, crack * 0.85);
    // The pore surface underneath, with the rim's own colour wrapping round the rounded edge.
    colour.lerp(pores, smooth(0.15, 0.55, s) * (1 - smooth(0.9, 1, t) * 0.6));
    colour.multiplyScalar(0.96 + random() * 0.06);
    colours.push(colour.r, colour.g, colour.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  const map = gritTexture(random);
  const material = new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: stage === 0 ? 0.6 : 1.4, vertexColors: true, roughness: stage === 0 ? 0.85 : 0.95, metalness: 0 });
  group.add(new THREE.Mesh(geometry, material));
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

/**
 * `age` picks a bracket fungus's form: 0 young, 1 mature, 2 old (without it, `young` chooses between the first two); `straight`
 * gives it the straight back of one grown on a fallen log.
 */
export function createMushroom(kind: MushroomKind, young = false, age?: number, straight = false): THREE.Group {
  const bracket = species[kind].shape === 'conk' && kind !== 'chaga';
  const key = bracket ? `${kind}:age${age ?? (young ? 0 : 1)}${straight ? ':straight' : ''}` : young && (hasYoungForm(kind) || species[kind].shape === 'conk') ? `${kind}:young` : kind;
  if (!mushroomTemplates.has(key)) mushroomTemplates.set(key, mushroomTemplate(kind, young, age, straight));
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
