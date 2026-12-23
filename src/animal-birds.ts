import * as THREE from 'three';
import { blend, color, jawPivot, loft, smooth, solid, st, tube } from './animal-models';
import type { Rig, Tint, V3 } from './animal-models';

export interface BirdPalette { body: string; breast: string; wing: string; beak: string }
type BirdName = 'blackbird' | 'robin' | 'great-tit' | 'jay' | 'woodpecker';

let featherMaterial: THREE.MeshStandardMaterial | undefined;
function feathers(): THREE.MeshStandardMaterial {
  if (featherMaterial) return featherMaterial;
  let map: THREE.CanvasTexture | undefined;
  if (typeof document !== 'undefined') {
    const size = 256, canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
    const context = canvas.getContext('2d')!; context.fillStyle = '#ece8e0'; context.fillRect(0, 0, size, size);
    let state = 7; const random = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
    for (let index = 0; index < 1500; index++) {
      const x = random() * size, y = random() * size;
      context.strokeStyle = random() > 0.5 ? `rgba(40,34,28,${random() * 0.28})` : `rgba(255,255,250,${random() * 0.3})`;
      context.lineWidth = 1 + random() * 1.5; context.beginPath(); context.moveTo(x, y); context.lineTo(x + (random() - 0.5) * 3, y + 6 + random() * 14); context.stroke();
    }
    map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping;
  }
  featherMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, map, bumpMap: map, bumpScale: 0.8, roughness: 0.82 });
  return featherMaterial;
}

function plumage(kind: BirdName, palette: BirdPalette): Tint {
  const body = color(palette.body);
  const orange = color('#c9622b'), cream = color('#e4dac4'), black = color('#141517'), white = color('#efede4'), yellow = color('#e2cf4b'), red = color('#c3282b'), moustache = color('#17181a');
  switch (kind) {
    case 'robin': return (t, n, out) => {
      blend(out, orange, smooth(t, 0.34, 0.45) * smooth(t, 0.97, 0.9) * smooth(n.y, 0.7, 0.15));
      blend(out, cream, smooth(-n.y, 0.35, 0.8) * smooth(t, 0.4, 0.28));
    };
    case 'great-tit': return (t, n, out) => {
      blend(out, yellow, smooth(-n.y, 0.1, 0.55) * smooth(t, 0.6, 0.5));
      blend(out, black, smooth(t, 0.6, 0.68));
      blend(out, white, smooth(t, 0.64, 0.72) * smooth(t, 0.95, 0.86) * smooth(Math.abs(n.x), 0.5, 0.8) * smooth(n.y, 0.55, 0.05));
      blend(out, black, smooth(Math.abs(n.x), 0.16, 0.06) * smooth(-n.y, 0.4, 0.8) * smooth(t, 0.55, 0.45) * smooth(t, 0.05, 0.12));
    };
    case 'jay': return (t, n, out) => {
      blend(out, white, smooth(t, 0.14, 0.05) * 0.95);
      blend(out, color('#d9cbbf'), smooth(t, 0.66, 0.76) * smooth(n.y, 0.35, 0.8) * (0.55 + 0.45 * Math.sin(n.x * 38) ** 2));
      blend(out, white, smooth(-n.y, 0.2, 0.7) * smooth(t, 0.55, 0.7) * smooth(t, 0.99, 0.9) * 0.8);
      blend(out, moustache, smooth(Math.abs(n.x), 0.4, 0.62) * smooth(Math.abs(n.y), 0.55, 0.3) * smooth(t, 0.78, 0.84) * smooth(t, 0.97, 0.9));
    };
    case 'woodpecker': return (t, n, out) => {
      blend(out, cream, smooth(-n.y, -0.1, 0.5));
      blend(out, black, smooth(t, 0.6, 0.7) * smooth(n.y, 0.2, 0.6));
      blend(out, white, smooth(t, 0.62, 0.7) * smooth(t, 0.94, 0.88) * smooth(Math.abs(n.x), 0.5, 0.8) * smooth(n.y, 0.5, 0));
      blend(out, black, smooth(Math.abs(n.x), 0.35, 0.55) * smooth(Math.abs(n.y + 0.2), 0.3, 0.1) * smooth(t, 0.72, 0.8) * smooth(t, 0.95, 0.9));
      blend(out, red, smooth(t, 0.6, 0.68) * smooth(-n.z, 0.1, 0.6) * smooth(n.y, 0.1, 0.5) * 0.9);
      blend(out, red, smooth(t, 0.14, 0.05) * smooth(-n.y, -0.2, 0.4));
    };
    default: return (t, n, out) => { blend(out, body, 0.3 * smooth(n.y, 0, 1)); };
  }
}

function wingPattern(kind: BirdName, palette: BirdPalette): Tint {
  const base = color(palette.wing);
  if (kind === 'jay') return (t, n, out) => {
    out.copy(base);
    const bar = Math.floor(t * 9) % 2 === 0;
    blend(out, color(bar ? '#2f8fc9' : '#101a22'), smooth(t, 0.05, 0.1) * smooth(t, 0.55, 0.45) * 0.95);
    blend(out, color('#f1eee6'), smooth(t, 0.55, 0.62) * smooth(t, 0.78, 0.7) * 0.9);
  };
  if (kind === 'woodpecker') return (t, n, out) => {
    out.copy(base);
    blend(out, color('#f0eee4'), smooth(t, 0.04, 0.12) * smooth(t, 0.45, 0.3) * 0.95);
    if (t > 0.5) blend(out, color('#ecebe3'), (Math.floor(t * 12) % 3 === 0 ? 1 : 0) * smooth(Math.abs(n.y), 0, 0.6) * 0.8);
  };
  return (t, n, out) => { out.copy(base); blend(out, color('#d9d0b8'), smooth(t, 0.4, 0.9) * smooth(Math.abs(n.y), 0.3, 1) * 0.25); };
}

export function buildBird(rig: Rig, kind: BirdName, palette: BirdPalette): void {
  const { animal } = rig;
  const plume = feathers();
  const dark = solid('#2b2a26', 0.55), beak = solid(palette.beak, 0.4);
  const crossSections = [
    st(0, 0.1, -0.13, 0.028), st(0, 0.113, -0.07, 0.05, 0.052), st(0, 0.128, -0.01, 0.064, 0.066), st(0, 0.148, 0.04, 0.062, 0.066),
    st(0, 0.176, 0.075, 0.05, 0.054), st(0, 0.196, 0.1, 0.046, 0.05), st(0, 0.2, 0.123, 0.04, 0.043), st(0, 0.197, 0.138, 0.03, 0.032),
  ];
  const upper = kind === 'robin' ? '#78664b' : palette.body;
  rig.add(animal, loft(crossSections, { radial: 16, steps: 5, shear: true, capStart: 0.7, capEnd: 0.8, color: upper, belly: kind === 'robin' ? '#d9d0bd' : palette.breast, tint: plumage(kind, palette) }), plume);
  const length = kind === 'woodpecker' ? 0.062 : kind === 'jay' ? 0.05 : kind === 'blackbird' ? 0.042 : kind === 'robin' ? 0.032 : 0.022;
  rig.add(animal, loft([st(0, 0.197, 0.145, 0.014, 0.013), st(0, 0.193, 0.145 + length * 0.55, 0.009, 0.01), st(0, 0.187, 0.145 + length, 0.0016, 0.002)], { radial: 8, steps: 3, capEnd: 0.4 }), beak);
  jawPivot(rig, animal, 0, 0.187, 0.135, [st(0, 0, 0, 0.011, 0.006), st(0, -0.002, length * 0.6, 0.007, 0.005), st(0, -0.004, length * 1.05, 0.0013, 0.0015)], beak, undefined, 0.5);
  for (const side of [-1, 1]) {
    rig.eye(animal, side * 0.037, 0.203, 0.105, 0.0075, kind === 'jay' ? '#9db7c4' : undefined);
    if (kind === 'blackbird') rig.ellipsoid(animal, [side * 0.0365, 0.203, 0.105], [0.0105, 0.0105, 0.0105], solid('#d79a22', 0.5)).scale.set(0.0105, 0.0105, 0.0085);
    // Each leg hangs from a hip pivot (animal.userData.birdLegs) so it can be drawn back in flight; the geometry keeps its standing coordinates.
    const hip = new THREE.Group(); hip.position.set(0, 0.075, 0); animal.add(hip);
    const leg = new THREE.Group(); leg.position.set(0, -0.075, 0); hip.add(leg);
    ((animal.userData.birdLegs ??= []) as THREE.Group[]).push(hip);
    const tarsus: V3[] = [[side * 0.026, 0.075, 0.0], [side * 0.026, 0.045, 0.012], [side * 0.026, 0.012, 0.03]];
    tube(rig, leg, tarsus, [0.0045, 0.0034, 0.0032], dark);
    for (const toe of [-0.012, 0, 0.012]) tube(rig, leg, [[side * 0.026, 0.01, 0.03], [side * 0.026 + toe, 0.004, 0.058]], [0.0028, 0.0018], dark);
    tube(rig, leg, [[side * 0.026, 0.01, 0.03], [side * 0.026, 0.004, 0.004]], [0.0028, 0.0018], dark);
  }
  const tailTint: Tint = (t, n, out) => { out.set(kind === 'jay' ? '#16181a' : palette.wing); if (kind === 'woodpecker') out.set('#191c1b'); };
  rig.add(animal, loft([st(0, 0.105, -0.12, 0.022, 0.007), st(0, 0.085, -0.2, 0.03, 0.006), st(0, 0.062, -0.28, kind === 'woodpecker' ? 0.024 : 0.03, 0.005)], { side: [1, 0, 0], radial: 10, steps: 4, capEnd: 0.6, color: palette.wing, tint: tailTint }), plume);
  const wings: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group(); pivot.position.set(side * 0.07, 0.142, 0.005); pivot.userData.side = side; animal.add(pivot);
    const roll = new THREE.Group(); pivot.add(roll); pivot.userData.roll = roll;
    const span = (x: number, z: number, chord: number, thick: number) => st(side * x, 0, z, chord, thick);
    rig.add(roll, loft([span(0, 0, 0.026, 0.011), span(0.06, -0.025, 0.034, 0.008), span(0.13, -0.045, 0.03, 0.006), span(0.2, -0.07, 0.008, 0.004)], { side: [0, 0, 1], radial: 12, steps: 5, capStart: 0.7, capEnd: 0.5, color: palette.wing, tint: wingPattern(kind, palette) }), plume);
    wings.push(pivot);
    pivot.rotation.set(0, side * 1.45, 0); roll.rotation.x = -1.35;
  }
  animal.userData.wings = wings;
}
