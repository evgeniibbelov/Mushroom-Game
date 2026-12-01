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

const mushroomTemplates = new Map<MushroomKind, THREE.Group>();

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

function capMushroom(kind: MushroomKind): THREE.Group {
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
      for (let row = 0; row < 17; row++) for (let column = 0; column < 20; column++) {
        const x = (column + (row % 2) * 0.5) * size / 20;
        const y = row * size / 17;
        context.fillStyle = '#4c3824';
        context.strokeStyle = '#d9b77d';
        context.lineWidth = 5;
        context.beginPath();
        context.ellipse(x, y, 9 + random() * 3, 11 + random() * 4, random() * 0.4, 0, Math.PI * 2);
        context.fill();
        context.stroke();
      }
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
  const stemMaterial = new THREE.MeshStandardMaterial({ map: stemMap, roughness: 0.88 });
  const undersideMaterial = new THREE.MeshStandardMaterial({ color: appearance.underside, roughness: 0.93, side: THREE.DoubleSide });
  const milkcap = kind === 'saffron-milkcap';
  const stemProfile = custom?.stem ?? (milkcap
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
  if (family === 'morel') capProfile = [[0, 0.23], [0.045, 0.23], [0.075, 0.25], [0.082, 0.32], [0.07, 0.43], [0.035, 0.52], [0, 0.54]];
  if (family === 'bell') capProfile = [[0, 0.31], [0.055, 0.31], [0.12, 0.31], [0.145, 0.32], [0.11, 0.39], [0.06, 0.46], [0, 0.475]];
  if (family === 'round') capProfile = [[0, 0.31], [0.05, 0.31], [0.12, 0.31], [0.155, 0.32], [0.135, 0.36], [0.07, 0.39], [0, 0.395]];
  if (custom?.cap) capProfile = custom.cap;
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
  const poreRadius = custom?.cap ? capProfile[3][0] * 0.9 : family === 'bolete' ? 0.156 : 0.137;
  const underside = new THREE.Mesh(new THREE.CircleGeometry(poreRadius, 64), undersideMaterial);
  underside.rotation.x = Math.PI / 2;
  underside.position.y = custom?.cap ? Math.min(capProfile[0][1], capProfile[1][1], capProfile[2][1]) - 0.006 : family === 'bolete' ? 0.277 : 0.309;
  underside.visible = poreLayer;
  if (poreLayer) mushroom.add(underside);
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
      const radius = custom?.cap ? poreRadius * (0.29 + random() * 0.71) : 0.045 + random() * 0.11;
      const pore = kind === 'hedgehog' ? new THREE.ConeGeometry(0.0018, 0.014, 4) : new THREE.SphereGeometry(0.0017, 4, 3);
      pore.translate(Math.cos(angle) * radius, underside.position.y - (kind === 'hedgehog' ? 0.007 : 0.003), Math.sin(angle) * radius);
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
  const ring = custom?.ring ?? (family === 'amanita' || family === 'parasol' || kind === 'destroying-angel' ? [0.048, 0.216] : null);
  if (ring) {
    const collar = new THREE.Mesh(new THREE.ConeGeometry(ring[0], ring[0] * 0.5, 32, 1, true), undersideMaterial);
    collar.position.y = ring[1];
    mushroom.add(collar);
  }
  return finalize(mushroom);
}

function frondMushroom(kind: MushroomKind): THREE.Group {
  const group = new THREE.Group();
  const random = randomGenerator(Object.keys(species).indexOf(kind) * 37 + 18);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.05, 0.2, 16), new THREE.MeshStandardMaterial({ color: species[kind].stem, roughness: 0.9 }));
  base.position.y = 0.1;
  group.add(base);
  const dark = new THREE.Color(species[kind].cap), light = new THREE.Color('#b9ab90');
  const up = new THREE.Vector3(0, 1, 0);
  const lobes: THREE.BufferGeometry[] = [];
  for (let index = 0; index < 240; index++) {
    // Overlapping fan-shaped fronds spread over a dome, lighter toward the edges.
    const polar = Math.acos(1 - random() * 0.97);
    const azimuth = random() * Math.PI * 2;
    const direction = new THREE.Vector3(Math.sin(polar) * Math.cos(azimuth), Math.cos(polar), Math.sin(polar) * Math.sin(azimuth));
    const position = direction.clone().multiplyScalar(0.05 + random() * 0.1).add(new THREE.Vector3(0, 0.2, 0));
    const normal = direction.clone().add(new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(0.9)).normalize();
    const orientation = new THREE.Quaternion().setFromUnitVectors(up, normal).multiply(new THREE.Quaternion().setFromAxisAngle(up, random() * Math.PI * 2));
    const lobe = new THREE.SphereGeometry(1, 8, 4);
    const tone = dark.clone().lerp(light, random() * 0.3);
    const colors: number[] = [];
    const vertices = lobe.attributes.position;
    for (let vertex = 0; vertex < vertices.count; vertex++) {
      const edge = Math.hypot(vertices.getX(vertex), vertices.getZ(vertex));
      const color = tone.clone().lerp(light, edge * edge * 0.6);
      colors.push(color.r, color.g, color.b);
    }
    lobe.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    lobe.applyMatrix4(new THREE.Matrix4().compose(position, orientation, new THREE.Vector3(0.045 + random() * 0.04, 0.005, 0.03 + random() * 0.035)));
    lobes.push(lobe);
  }
  group.add(new THREE.Mesh(mergeGeometries(lobes), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })));
  lobes.forEach(geometry => geometry.dispose());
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

function mushroomTemplate(kind: MushroomKind): THREE.Group {
  const shape = species[kind].shape;
  if (shape === 'frond') return frondMushroom(kind);
  if (shape === 'puffball') return puffballMushroom(kind);
  const single = capMushroom(kind);
  if (shape !== 'honey') return single;
  // Honey fungus grows in dense tufts: several fruiting bodies leaning outward from a shared base.
  const cluster = new THREE.Group();
  for (const [x, z, scale, lean] of [[0, 0, 1, 0.05], [0.075, 0.02, 0.82, 0.3], [-0.06, 0.06, 0.72, 0.35], [0.02, -0.08, 0.9, 0.28], [-0.07, -0.04, 0.6, 0.4]]) {
    const body = single.clone();
    const angle = Math.atan2(z, x);
    body.position.set(x, 0, z);
    body.scale.setScalar(scale);
    body.rotation.set(Math.sin(angle) * lean, 0, -Math.cos(angle) * lean);
    cluster.add(body);
  }
  return cluster;
}

export function createMushroom(kind: MushroomKind): THREE.Group {
  if (!mushroomTemplates.has(kind)) mushroomTemplates.set(kind, mushroomTemplate(kind));
  return mushroomTemplates.get(kind)!.clone();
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