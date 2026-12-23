import * as THREE from 'three';
import { loft, st } from './animal-models';
import type { Station } from './animal-models';

export type FishKind = 'brown-trout' | 'grayling' | 'perch' | 'roach' | 'carp' | 'bleak' | 'ruffe' | 'rudd' | 'crucian' | 'bream' | 'tench' | 'pike' | 'zander';
export type FishHabitat = 'river' | 'pond' | 'brook';
type Paint = (context: CanvasRenderingContext2D, width: number, height: number, random: () => number) => void;
interface FinSpec { s0: number; s1: number; height: number; rake: number }

interface FishSpecies {
  english: string; german: string;
  /** Adult length in metres. */
  length: number;
  /** Largest half-height / half-width of the body relative to length, and where along the body (0 snout, 1 tail) it sits. */
  depth: number; width: number; peak: number; waist: number;
  paint: Paint;
  finColor: string; finOpacity: number; eye: string;
  dorsal: FinSpec[]; anal: FinSpec; pectoral: number; fork: number; tailHeight: number;
  /** Head shape: half-depth at the snout tip relative to the deepest point (a pike's flat bill is low, a tench's head blunt), and its width likewise. */
  snout?: number; snoutWidth?: number;
  /** How much higher the back arches than the belly hangs, as a share of depth (a perch's or bream's hump is large). */
  arch?: number;
  /** Where the pelvic fins and the eye sit along the body, the gape of the mouth along the cheek, and the eye's size relative to the usual. */
  pelvic?: number; eyeAt?: number; mouth?: number; eyeSize?: number;
  /** Seconds between jumps (mean), 0 = never jumps. */
  jumpEvery: number; jumpSpeed: number;
  /** Cruising speed in body lengths per second. */
  cruise: number;
  upstream: boolean;
  habitats: { habitat: FishHabitat; count: number; school: number }[];
}

type Stop = [number, string];
function base(context: CanvasRenderingContext2D, width: number, height: number, back: string, high: string, flank: string, low: string, belly: string): void {
  const gradient = context.createLinearGradient(0, 0, width, 0);
  const stops: Stop[] = [[0, flank], [0.17, low], [0.25, belly], [0.33, low], [0.5, flank], [0.64, high], [0.75, back], [0.86, high], [1, flank]];
  for (const [at, hex] of stops) gradient.addColorStop(at, hex);
  context.fillStyle = gradient; context.fillRect(0, 0, width, height);
  // Dark head, pale gill cover and a soft shoulder line.
  const head = context.createLinearGradient(0, 0, 0, height * 0.24);
  head.addColorStop(0, 'rgba(20,24,18,0.45)'); head.addColorStop(1, 'rgba(20,24,18,0)');
  context.fillStyle = head; context.fillRect(0, 0, width, height * 0.24);
  context.strokeStyle = 'rgba(20,20,12,0.45)'; context.lineWidth = 2;
  for (const x of [0, width * 0.5, width]) { context.beginPath(); context.ellipse(x, height * 0.2, width * 0.12, height * 0.05, 0, -Math.PI / 2, Math.PI / 2); context.stroke(); }
}
function dots(context: CanvasRenderingContext2D, width: number, height: number, random: () => number, count: number, draw: (x: number, y: number, size: number) => void, from = 0.16): void {
  for (let index = 0; index < count; index++) {
    const u = random(), v = from + random() * (0.98 - from), x = u * width, y = v * height;
    // Keep dots off the belly; they sit on back and flanks.
    if (u > 0.17 && u < 0.33) continue;
    for (const shift of [-width, 0, width]) draw(x + shift, y, 0.6 + random() * 0.8);
  }
}
const circle = (context: CanvasRenderingContext2D, x: number, y: number, radius: number, fill: string, ring?: string) => {
  if (ring) { context.fillStyle = ring; context.beginPath(); context.arc(x, y, radius * 1.9, 0, Math.PI * 2); context.fill(); }
  context.fillStyle = fill; context.beginPath(); context.arc(x, y, radius, 0, Math.PI * 2); context.fill();
};

export const fishSpecies: Record<FishKind, FishSpecies> = {
  'brown-trout': {
    english: 'Brown trout', german: 'Bachforelle', length: 0.38, depth: 0.095, width: 0.062, peak: 0.42, waist: 0.4,
    snout: 0.42, arch: 0.08, mouth: 0.085, pelvic: 0.5,
    paint: (context, width, height, random) => {
      base(context, width, height, '#4d4a28', '#7d7338', '#b39a52', '#cdb878', '#ece4c6');
      dots(context, width, height, random, 150, (x, y, size) => circle(context, x, y, 1.6 * size, '#1f1a14', 'rgba(230,226,205,0.65)'), 0.2);
      dots(context, width, height, random, 34, (x, y, size) => circle(context, x, y, 1.7 * size, '#c0261f', 'rgba(235,235,230,0.75)'), 0.3);
    },
    finColor: '#a8844a', finOpacity: 0.86, eye: '#caa84a',
    dorsal: [{ s0: 0.4, s1: 0.56, height: 0.1, rake: 0.3 }, { s0: 0.76, s1: 0.82, height: 0.035, rake: 0.5 }],
    anal: { s0: 0.66, s1: 0.76, height: 0.075, rake: 0.3 }, pectoral: 0.1, fork: 0.015, tailHeight: 0.14,
    jumpEvery: 12, jumpSpeed: 3.5, cruise: 1.6, upstream: true,
    habitats: [{ habitat: 'river', count: 8, school: 2 }],
  },
  grayling: {
    english: 'Grayling', german: 'Äsche', length: 0.34, depth: 0.085, width: 0.055, peak: 0.4, waist: 0.36,
    snout: 0.34, snoutWidth: 0.5, arch: 0.12, mouth: 0.04, pelvic: 0.5, eyeSize: 1.1,
    paint: (context, width, height, random) => {
      base(context, width, height, '#5b5f6e', '#8d92a0', '#b7bbbc', '#c9cbc6', '#ecece6');
      // Faint violet lateral stripes along the scale rows.
      context.strokeStyle = 'rgba(94,76,112,0.34)'; context.lineWidth = 1.4;
      for (const u of [0.58, 0.64, 0.7, 0.9, 0.96]) { context.beginPath(); context.moveTo(u * width, height * 0.22); context.lineTo(u * width + 2, height); context.stroke(); }
      dots(context, width, height, random, 30, (x, y, size) => circle(context, x, y, 1.8 * size, 'rgba(34,28,38,0.9)'), 0.22);
    },
    finColor: '#7e6a96', finOpacity: 0.8, eye: '#2d2a28',
    dorsal: [{ s0: 0.34, s1: 0.58, height: 0.2, rake: 0.72 }, { s0: 0.76, s1: 0.8, height: 0.03, rake: 0.5 }],
    anal: { s0: 0.68, s1: 0.76, height: 0.06, rake: 0.3 }, pectoral: 0.1, fork: 0.07, tailHeight: 0.15,
    jumpEvery: 16, jumpSpeed: 3.2, cruise: 1.5, upstream: true,
    habitats: [{ habitat: 'river', count: 9, school: 3 }],
  },
  perch: {
    english: 'European perch', german: 'Flussbarsch', length: 0.24, depth: 0.165, width: 0.07, peak: 0.36, waist: 0.3,
    snout: 0.3, arch: 0.26, mouth: 0.075, pelvic: 0.3, eyeSize: 0.95,
    paint: (context, width, height) => {
      base(context, width, height, '#34401f', '#68762f', '#a39c3c', '#c4bb58', '#efeed0');
      context.fillStyle = 'rgba(22,26,14,0.7)';
      for (const v of [0.27, 0.36, 0.46, 0.57, 0.68, 0.79]) for (const [u0, u1] of [[0.56, 0.98], [0, 0.1]]) {
        context.beginPath(); context.moveTo(u0 * width, (v - 0.014) * height); context.lineTo(u1 * width, (v + 0.01) * height); context.lineTo(u1 * width, (v + 0.055) * height); context.lineTo(u0 * width, (v + 0.035) * height); context.fill();
      }
    },
    finColor: '#d85a2a', finOpacity: 0.9, eye: '#d6b13a',
    dorsal: [{ s0: 0.3, s1: 0.5, height: 0.12, rake: 0.3 }, { s0: 0.54, s1: 0.68, height: 0.085, rake: 0.4 }],
    anal: { s0: 0.7, s1: 0.78, height: 0.065, rake: 0.3 }, pectoral: 0.085, fork: 0.045, tailHeight: 0.16,
    jumpEvery: 45, jumpSpeed: 2.4, cruise: 1.5, upstream: false,
    habitats: [{ habitat: 'river', count: 8, school: 4 }, { habitat: 'pond', count: 8, school: 4 }],
  },
  roach: {
    english: 'Common roach', german: 'Rotauge', length: 0.22, depth: 0.105, width: 0.05, peak: 0.4, waist: 0.34,
    snout: 0.36, arch: 0.14, mouth: 0.04, pelvic: 0.46, eyeSize: 1.15,
    paint: (context, width, height, random) => {
      base(context, width, height, '#4e6c70', '#8ea6a5', '#cfd8d4', '#e3e8e2', '#f4f4ee');
      context.strokeStyle = 'rgba(255,255,255,0.28)'; context.lineWidth = 1;
      for (let index = 0; index < 260; index++) { const x = random() * width, y = (0.2 + random() * 0.78) * height; context.beginPath(); context.arc(x, y, 3.2, 0.2, Math.PI - 0.2); context.stroke(); }
    },
    finColor: '#e04a2c', finOpacity: 0.88, eye: '#d83a28',
    dorsal: [{ s0: 0.42, s1: 0.56, height: 0.1, rake: 0.3 }],
    anal: { s0: 0.62, s1: 0.76, height: 0.08, rake: 0.3 }, pectoral: 0.075, fork: 0.05, tailHeight: 0.15,
    jumpEvery: 24, jumpSpeed: 2.7, cruise: 1.6, upstream: false,
    habitats: [{ habitat: 'river', count: 9, school: 5 }, { habitat: 'pond', count: 12, school: 6 }],
  },
  carp: {
    english: 'Common carp', german: 'Karpfen', length: 0.58, depth: 0.15, width: 0.1, peak: 0.4, waist: 0.4,
    snout: 0.36, arch: 0.2, mouth: 0.035, pelvic: 0.44, eyeSize: 0.85,
    paint: (context, width, height, random) => {
      base(context, width, height, '#4b4524', '#8a7a37', '#cfa23f', '#e0b85a', '#f1e2b0');
      for (let index = 0; index < 560; index++) {
        const x = random() * width, y = (0.2 + random() * 0.78) * height;
        context.strokeStyle = `rgba(110,78,24,${0.12 + random() * 0.22})`; context.lineWidth = 1.2;
        context.beginPath(); context.arc(x, y, 3.6, 0.1, Math.PI - 0.1); context.stroke();
      }
      dots(context, width, height, random, 12, (x, y, size) => circle(context, x, y, 3.2 * size, 'rgba(255,238,170,0.55)'), 0.3);
    },
    finColor: '#a85a2a', finOpacity: 0.85, eye: '#bc8a2c',
    dorsal: [{ s0: 0.32, s1: 0.72, height: 0.12, rake: 0.2 }],
    anal: { s0: 0.7, s1: 0.78, height: 0.08, rake: 0.3 }, pectoral: 0.1, fork: 0.05, tailHeight: 0.15,
    jumpEvery: 40, jumpSpeed: 2.9, cruise: 0.8, upstream: false,
    habitats: [{ habitat: 'river', count: 3, school: 1 }, { habitat: 'pond', count: 8, school: 2 }],
  },
  bleak: {
    english: 'Bleak', german: 'Ukelei', length: 0.13, depth: 0.065, width: 0.03, peak: 0.36, waist: 0.22,
    snout: 0.34, arch: -0.04, mouth: 0.035, pelvic: 0.46, eyeSize: 1.2,
    paint: (context, width, height) => {
      base(context, width, height, '#4f747c', '#a2bcbc', '#e2e9e6', '#eff2ee', '#fbfbf7');
      context.strokeStyle = 'rgba(255,255,255,0.4)'; context.lineWidth = 1.4; context.beginPath(); context.moveTo(0, height * 0.55); context.lineTo(width, height * 0.55); context.stroke();
    },
    finColor: '#d6d2c4', finOpacity: 0.7, eye: '#e8e0b8',
    dorsal: [{ s0: 0.46, s1: 0.56, height: 0.1, rake: 0.3 }],
    anal: { s0: 0.6, s1: 0.8, height: 0.07, rake: 0.3 }, pectoral: 0.08, fork: 0.07, tailHeight: 0.16,
    jumpEvery: 14, jumpSpeed: 2.3, cruise: 2.2, upstream: false, habitats: [],
  },
  ruffe: {
    english: 'Ruffe', german: 'Kaulbarsch', length: 0.13, depth: 0.12, width: 0.055, peak: 0.3, waist: 0.3,
    snout: 0.42, arch: 0.16, mouth: 0.05, pelvic: 0.3, eyeSize: 1.2,
    paint: (context, width, height, random) => {
      base(context, width, height, '#4a4a26', '#7a763a', '#a49a52', '#bfb472', '#e6e0b8');
      dots(context, width, height, random, 70, (x, y, size) => circle(context, x, y, 1.6 * size, 'rgba(36,30,18,0.8)'), 0.2);
    },
    finColor: '#8a8248', finOpacity: 0.85, eye: '#d8b454',
    dorsal: [{ s0: 0.26, s1: 0.64, height: 0.1, rake: 0.1 }],
    anal: { s0: 0.7, s1: 0.78, height: 0.06, rake: 0.3 }, pectoral: 0.08, fork: 0.02, tailHeight: 0.13,
    jumpEvery: 0, jumpSpeed: 0, cruise: 0.9, upstream: false, habitats: [],
  },
  rudd: {
    english: 'Rudd', german: 'Rotfeder', length: 0.26, depth: 0.13, width: 0.055, peak: 0.4, waist: 0.32,
    snout: 0.36, arch: 0.12, mouth: 0.035, pelvic: 0.44, eyeSize: 1.1,
    paint: (context, width, height) => { base(context, width, height, '#4f5b2c', '#9a8a3e', '#d5bf68', '#e6d68a', '#f4ecc8'); },
    finColor: '#d8402a', finOpacity: 0.9, eye: '#e0a42c',
    dorsal: [{ s0: 0.56, s1: 0.68, height: 0.1, rake: 0.3 }],
    anal: { s0: 0.62, s1: 0.78, height: 0.085, rake: 0.3 }, pectoral: 0.08, fork: 0.06, tailHeight: 0.16,
    jumpEvery: 20, jumpSpeed: 2.6, cruise: 1.5, upstream: false, habitats: [],
  },
  crucian: {
    english: 'Crucian carp', german: 'Karausche', length: 0.3, depth: 0.17, width: 0.075, peak: 0.42, waist: 0.4,
    snout: 0.34, arch: 0.22, mouth: 0.03, pelvic: 0.44,
    paint: (context, width, height, random) => {
      base(context, width, height, '#4a4a22', '#8a7a34', '#c9a246', '#dcb85c', '#efe0a8');
      for (let index = 0; index < 300; index++) { const x = random() * width, y = (0.2 + random() * 0.78) * height; context.strokeStyle = `rgba(120,86,26,${0.1 + random() * 0.2})`; context.beginPath(); context.arc(x, y, 3.2, 0.1, Math.PI - 0.1); context.stroke(); }
    },
    finColor: '#a8683a', finOpacity: 0.85, eye: '#c08a2c',
    dorsal: [{ s0: 0.3, s1: 0.74, height: 0.12, rake: 0.2 }],
    anal: { s0: 0.7, s1: 0.78, height: 0.08, rake: 0.3 }, pectoral: 0.09, fork: 0.0, tailHeight: 0.15,
    jumpEvery: 30, jumpSpeed: 2.6, cruise: 0.8, upstream: false, habitats: [],
  },
  bream: {
    english: 'Common bream', german: 'Brachse', length: 0.45, depth: 0.215, width: 0.055, peak: 0.4, waist: 0.3,
    snout: 0.26, snoutWidth: 0.6, arch: 0.2, mouth: 0.035, pelvic: 0.4, eyeSize: 0.9,
    paint: (context, width, height, random) => {
      base(context, width, height, '#46483a', '#7a7a60', '#aeab88', '#c8c4a0', '#e9e6cd');
      context.strokeStyle = 'rgba(255,255,255,0.18)'; context.lineWidth = 1;
      for (let index = 0; index < 300; index++) { const x = random() * width, y = (0.2 + random() * 0.78) * height; context.beginPath(); context.arc(x, y, 3.4, 0.2, Math.PI - 0.2); context.stroke(); }
    },
    finColor: '#6a6658', finOpacity: 0.85, eye: '#cfd2c4',
    dorsal: [{ s0: 0.42, s1: 0.56, height: 0.13, rake: 0.3 }],
    anal: { s0: 0.56, s1: 0.8, height: 0.09, rake: 0.3 }, pectoral: 0.09, fork: 0.09, tailHeight: 0.18,
    jumpEvery: 36, jumpSpeed: 2.8, cruise: 0.9, upstream: false, habitats: [],
  },
  tench: {
    english: 'Tench', german: 'Schleie', length: 0.4, depth: 0.14, width: 0.095, peak: 0.42, waist: 0.46,
    snout: 0.46, arch: 0.08, mouth: 0.035, pelvic: 0.44, eyeSize: 0.7,
    paint: (context, width, height, random) => {
      base(context, width, height, '#2e3d1c', '#4f6428', '#7d8a36', '#a09a46', '#cbc27a');
      for (let index = 0; index < 120; index++) { const x = random() * width, y = (0.2 + random() * 0.78) * height; context.fillStyle = `rgba(210,190,90,${0.08 + random() * 0.12})`; context.fillRect(x, y, 3, 2); }
    },
    finColor: '#3e4a26', finOpacity: 0.92, eye: '#d84a24',
    dorsal: [{ s0: 0.5, s1: 0.64, height: 0.1, rake: 0.2 }],
    anal: { s0: 0.66, s1: 0.76, height: 0.07, rake: 0.2 }, pectoral: 0.09, fork: 0.0, tailHeight: 0.17,
    jumpEvery: 50, jumpSpeed: 2.4, cruise: 0.7, upstream: false, habitats: [],
  },
  pike: {
    english: 'Northern pike', german: 'Hecht', length: 0.85, depth: 0.088, width: 0.06, peak: 0.55, waist: 0.4,
    snout: 0.24, snoutWidth: 0.75, arch: 0.04, mouth: 0.13, pelvic: 0.55, eyeAt: 0.14, eyeSize: 1.0,
    paint: (context, width, height, random) => {
      base(context, width, height, '#2c3a1c', '#4d5e26', '#7a8a3a', '#a2a850', '#e8e8c8');
      context.fillStyle = 'rgba(226,222,140,0.55)';
      for (let index = 0; index < 90; index++) { const x = random() * width, y = (0.24 + random() * 0.55) * height; context.fillRect(x, y, 5 + random() * 8, 2 + random() * 3); }
    },
    finColor: '#8a7a3a', finOpacity: 0.88, eye: '#d4b23a',
    dorsal: [{ s0: 0.72, s1: 0.84, height: 0.075, rake: 0.3 }],
    anal: { s0: 0.74, s1: 0.84, height: 0.06, rake: 0.3 }, pectoral: 0.07, fork: 0.03, tailHeight: 0.12,
    jumpEvery: 80, jumpSpeed: 3.6, cruise: 1.2, upstream: false, habitats: [],
  },
  zander: {
    english: 'Zander', german: 'Zander', length: 0.62, depth: 0.098, width: 0.052, peak: 0.4, waist: 0.3,
    snout: 0.3, snoutWidth: 0.6, arch: 0.1, mouth: 0.09, pelvic: 0.32, eyeAt: 0.1,
    paint: (context, width, height, random) => {
      base(context, width, height, '#3f4a38', '#6b7658', '#a9b090', '#cdd0b0', '#f0f0e0');
      // Soft dark saddles crossing the back and flanks, the zander's blurred bars, plus fine dark spots on the back.
      for (const u of [0.55, 0.6, 0.665, 0.73, 0.795, 0.86, 0.92]) {
        const bar = context.createLinearGradient((u - 0.022) * width, 0, (u + 0.022) * width, 0);
        bar.addColorStop(0, 'rgba(36,42,30,0)'); bar.addColorStop(0.5, 'rgba(36,42,30,0.5)'); bar.addColorStop(1, 'rgba(36,42,30,0)');
        context.fillStyle = bar; context.fillRect((u - 0.022) * width, height * 0.3, 0.044 * width, height * 0.5);
      }
      dots(context, width, height, random, 70, (x, y, size) => circle(context, x, y, 1.1 * size, 'rgba(30,34,24,0.55)'), 0.3);
      context.strokeStyle = 'rgba(255,255,255,0.12)'; context.lineWidth = 1;
      for (let index = 0; index < 220; index++) { const x = random() * width, y = (0.3 + random() * 0.6) * height; context.beginPath(); context.arc(x, y, 2.6, 0.2, Math.PI - 0.2); context.stroke(); }
    },
    finColor: '#8a9170', finOpacity: 0.78, eye: '#d8e4c0',
    // Two separate dorsal fins: a tall spiny one in front and a lower soft one behind it.
    dorsal: [{ s0: 0.3, s1: 0.5, height: 0.105, rake: 0.3 }, { s0: 0.56, s1: 0.72, height: 0.075, rake: 0.3 }],
    anal: { s0: 0.7, s1: 0.8, height: 0.06, rake: 0.3 }, pectoral: 0.085, fork: 0.05, tailHeight: 0.13,
    jumpEvery: 60, jumpSpeed: 3.0, cruise: 1.1, upstream: false, habitats: [],
  },
};
export const fishKinds = Object.keys(fishSpecies) as FishKind[];

/**
 * Body shape at s (0 at the snout, 1 at the tail root), as fractions of fish length: half-width, half-depth and how far the
 * centre of the cross-section sits above the fish's axis (the back arches higher than the belly hangs).
 */
function bodyAt(species: FishSpecies, s: number): { rx: number; ry: number; yc: number } {
  const snout = species.snout ?? 0.4, snoutWidth = species.snoutWidth ?? 0.55, arch = species.arch ?? 0.12;
  let depth: number, width: number;
  if (s < species.peak) {
    // A blunt, rounded head: the profile rises quickly from the snout instead of tapering to a point.
    const rise = Math.sin(Math.min(1, s / species.peak) * Math.PI / 2);
    depth = snout + (1 - snout) * Math.pow(rise, 0.9);
    width = snoutWidth + (1 - snoutWidth) * Math.pow(rise, 0.7);
  } else {
    // The trunk narrows into a slim tail stock, which flares a little again where the caudal fin rays begin.
    const t = (s - species.peak) / (1 - species.peak), fall = Math.pow(Math.cos(Math.min(1, t / 0.93) * Math.PI / 2), 1.15);
    const flare = THREE.MathUtils.smoothstep(s, 0.9, 1) * 0.28;
    depth = species.waist * (1 + flare) + (1 - species.waist) * fall;
    width = 0.34 + 0.66 * fall;
  }
  const yc = species.depth * arch * Math.sin(Math.PI * Math.min(1, s)) * Math.min(1, depth * 1.4);
  return { rx: Math.max(0.006, species.width * width), ry: Math.max(0.01, species.depth * depth), yc };
}
const SEAM = 0.56;
const zAt = (s: number) => 0.5 - s;
const RADIAL = 20;
/** How far the rounded nose cap reaches in front of s = 0. */
const noseLength = (species: FishSpecies) => { const { rx, ry } = bodyAt(species, 0); return 0.9 * (rx + ry) / 2; };

function remapUv(geometry: THREE.BufferGeometry, radial: number, offset: number): void {
  const positions = geometry.getAttribute('position'), row = radial + 1, rings = positions.count / row, uv = geometry.getAttribute('uv');
  for (let ring = 0; ring < rings; ring++) {
    let sum = 0; for (let j = 0; j < radial; j++) sum += positions.getZ(ring * row + j);
    // Texture rows run along the whole fish, not along each segment, so front and rear join seamlessly.
    const v = THREE.MathUtils.clamp((0.5 - (sum / radial + offset)) / 1, 0, 1);
    for (let j = 0; j <= radial; j++) uv.setXY(ring * row + j, j / radial, v);
  }
}

function bodyPart(species: FishSpecies, from: number, to: number, ratios: number[], startCap: boolean, offset: number, plug = 0): THREE.BufferGeometry {
  const stations: Station[] = ratios.map(ratio => {
    const s = from + (to - from) * ratio, { rx, ry, yc } = bodyAt(species, s);
    return st(0, yc, zAt(s) - offset, rx, ry);
  });
  // A slightly slimmer collar reaching past the joint, hidden inside the next segment, so no crack opens there when the body bends.
  if (plug) { const { rx, ry, yc } = bodyAt(species, to + plug); stations.push(st(0, yc, zAt(to + plug) - offset, rx * 0.94, ry * 0.94)); }
  const geometry = loft(stations, { radial: RADIAL, steps: 5, capStart: startCap ? 0.9 : 0, capEnd: startCap ? 0 : 0.12 });
  remapUv(geometry, RADIAL, offset);
  return geometry;
}

function finGeometry(points: [number, number][], rays: 'up' | 'back', offset: number): THREE.BufferGeometry {
  const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
  const geometry = new THREE.ShapeGeometry(shape, 6);
  const position = geometry.getAttribute('position'), uv = geometry.getAttribute('uv');
  const box = new THREE.Box2(new THREE.Vector2(Infinity, Infinity), new THREE.Vector2(-Infinity, -Infinity));
  for (let index = 0; index < position.count; index++) box.expandByPoint(new THREE.Vector2(position.getX(index), position.getY(index)));
  for (let index = 0; index < position.count; index++) {
    const z = position.getX(index), y = position.getY(index);
    const u = (z - box.min.x) / Math.max(1e-4, box.max.x - box.min.x), v = (y - box.min.y) / Math.max(1e-4, box.max.y - box.min.y);
    uv.setXY(index, rays === 'up' ? u : v, rays === 'up' ? v : u);
    position.setXYZ(index, 0, y, z - offset);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Points along a quadratic curve from a to b bending towards control c, without the start point. */
function curve(a: [number, number], c: [number, number], b: [number, number], count = 8): [number, number][] {
  const out: [number, number][] = [];
  for (let index = 1; index <= count; index++) {
    const t = index / count, u = 1 - t;
    out.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]);
  }
  return out;
}

/** Fin along the back (flip 1) or belly (flip -1): its base follows the body's outline, then a curved leading edge to a raked apex and a concave trailing edge. */
function dorsalPolygon(species: FishSpecies, fin: FinSpec, flip = 1): [number, number][] {
  const edge = (s: number) => { const { ry, yc } = bodyAt(species, s); return yc + flip * (ry - 0.008); };
  const z0 = zAt(fin.s0), z1 = zAt(fin.s1), y0 = edge(fin.s0), y1 = edge(fin.s1);
  const apexZ = z0 + (z1 - z0) * fin.rake, top = Math.max(flip * y0, flip * y1) * flip + flip * fin.height;
  const start: [number, number] = [z0, y0], apex: [number, number] = [apexZ, top], back: [number, number] = [z1 + (z1 - z0) * 0.08, y1 + flip * fin.height * 0.12];
  const points: [number, number][] = [start];
  points.push(...curve(start, [z0 + (apexZ - z0) * 0.15, y0 + (top - y0) * 0.75], apex, 6));
  points.push(...curve(apex, [apexZ + (z1 - apexZ) * 0.45, y1 + flip * fin.height * 0.3], back, 6));
  points.push([z1, y1]);
  // Back along the body to the start, so the fin's root hugs the curve of the back.
  for (let index = 1; index < 6; index++) { const s = fin.s1 + (fin.s0 - fin.s1) * index / 6; points.push([zAt(s), edge(s)]); }
  return points;
}

/** The caudal fin about its own root: two lobes whose trailing edge is forked, straight or rounded according to the species. */
function caudalPolygon(species: FishSpecies): [number, number][] {
  const h = species.tailHeight, len = h * 1.1, root = bodyAt(species, 1).ry * 0.92;
  const notch = -len * (1 - Math.min(0.52, species.fork * 7)), forked = species.fork > 0.02;
  const lobe = (sign: number): [number, number][] => {
    const tip: [number, number] = [-len, sign * h], start: [number, number] = [0, sign * root];
    const leading = curve(start, [-len * 0.5, sign * (root + (h - root) * 0.45)], tip, 8);
    const trailing = curve(tip, forked ? [notch - len * 0.03, sign * h * 0.52] : [-len * 1.12, sign * h * 0.45], [notch, 0], 8);
    return [start, ...leading, ...trailing];
  };
  const upper = lobe(1), lower = lobe(-1).reverse();
  // Upper: root top, leading edge, tip, trailing edge to the notch; then the lower lobe walked back from the notch to the root.
  return [...upper, ...lower.slice(1)];
}

const finTextures = new Map<string, THREE.CanvasTexture>();
function finTexture(color: string): THREE.CanvasTexture | undefined {
  if (typeof document === 'undefined') return undefined;
  const cached = finTextures.get(color); if (cached) return cached;
  const canvas = document.createElement('canvas'); canvas.width = 64; canvas.height = 16;
  const context = canvas.getContext('2d')!; context.fillStyle = color; context.fillRect(0, 0, 64, 16);
  for (let x = 1; x < 64; x += 3) { context.fillStyle = 'rgba(0,0,0,0.22)'; context.fillRect(x, 0, 1, 16); context.fillStyle = 'rgba(255,255,255,0.1)'; context.fillRect(x + 1, 0, 1, 16); }
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; finTextures.set(color, texture); return texture;
}

const templates = new Map<FishKind, THREE.Group>();
/** Builds a fish facing +z, one metre long, from front (head + trunk) and rear (tail stock + caudal fin) segments joined at a hinge. */
function buildTemplate(kind: FishKind): THREE.Group {
  const species = fishSpecies[kind], fish = new THREE.Group();
  fish.name = species.english;
  let map: THREE.CanvasTexture | undefined;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas'); canvas.width = 160; canvas.height = 360;
    let state = kind.length * 7919 + 13; const random = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
    species.paint(canvas.getContext('2d')!, 160, 360, random);
    map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = THREE.RepeatWrapping; map.flipY = false; map.anisotropy = 4;
  }
  const skin = new THREE.MeshStandardMaterial({ map, color: map ? '#ffffff' : '#9aa', roughness: 0.32, metalness: 0.08 });
  // Fins write depth: drawn before the water, they must not let the lake surface paint over them when a fish leaps.
  const fins = new THREE.MeshStandardMaterial({ map: finTexture(species.finColor), color: map ? '#ffffff' : species.finColor, roughness: 0.6, transparent: true, opacity: Math.max(0.9, species.finOpacity), side: THREE.DoubleSide, depthWrite: true, alphaTest: 0.05 });
  const front = new THREE.Group(); front.name = 'front';
  const rear = new THREE.Group(); rear.name = 'rear'; rear.position.z = zAt(SEAM);
  const tail = new THREE.Group(); tail.name = 'tail'; rear.add(tail);
  fish.add(front, rear);
  const frontBody = new THREE.Mesh(bodyPart(species, 0, SEAM, [0, 0.03, 0.08, 0.15, 0.25, 0.37, 0.5, 0.64, 0.78, 0.9, 1], true, 0, 0.04), skin);
  const rearBody = new THREE.Mesh(bodyPart(species, SEAM, 1, [0, 0.2, 0.42, 0.62, 0.8, 0.92, 1], false, zAt(SEAM)), skin);
  front.add(frontBody); rear.add(rearBody);
  const rearOffset = zAt(SEAM), tailRoot = zAt(1) - rearOffset;
  // The caudal fin is drawn about its own root, so the tail group can swing about the joint with the body instead of about the middle of the fish.
  const tailMesh = new THREE.Mesh(finGeometry(caudalPolygon(species), 'back', 0), fins);
  tail.position.z = tailRoot + 0.012; tail.add(tailMesh);
  const addFin = (group: THREE.Group, polygon: [number, number][], offset: number) => { const mesh = new THREE.Mesh(finGeometry(polygon, 'up', offset), fins); group.add(mesh); };
  for (const fin of species.dorsal) {
    const group = fin.s0 + 0.01 < SEAM ? front : rear;
    addFin(group, dorsalPolygon(species, fin), group === rear ? rearOffset : 0);
  }
  addFin(rear, dorsalPolygon(species, species.anal, -1), rearOffset);
  // Paired fins: the pectorals hinge low behind the gill cover and sweep back and out; the pelvics sit on the belly.
  const size = species.pectoral * 1.25, pelvicAt = species.pelvic ?? 0.44;
  for (const side of [-1, 1]) {
    const hinge = new THREE.Group(); hinge.name = side < 0 ? 'pectoralL' : 'pectoralR';
    const at = 0.23, { rx, ry, yc } = bodyAt(species, at);
    hinge.position.set(side * rx * 0.82, yc - ry * 0.55, zAt(at)); hinge.userData.side = side;
    const outline: [number, number][] = [[0, 0.004], ...curve([0, 0.004], [-size * 0.5, size * 0.42], [-size * 1.05, size * 0.12], 6), ...curve([-size * 1.05, size * 0.12], [-size * 0.85, -size * 0.12], [-size * 0.15, -size * 0.1], 5), [0, -0.004]];
    const mesh = new THREE.Mesh(finGeometry(outline, 'back', 0), fins); mesh.rotation.x = side * 0.95; hinge.add(mesh); hinge.rotation.y = side * 0.5; front.add(hinge);
    const pelvicSize = species.pectoral * 0.95, { rx: px, ry: py, yc: pc } = bodyAt(species, pelvicAt);
    const pelvicOutline: [number, number][] = [[0, 0.004], ...curve([0, 0.004], [-pelvicSize * 0.45, -pelvicSize * 0.5], [-pelvicSize * 0.95, -pelvicSize * 0.3], 5), ...curve([-pelvicSize * 0.95, -pelvicSize * 0.3], [-pelvicSize * 0.6, -pelvicSize * 0.05], [-pelvicSize * 0.1, -0.004], 4)];
    const pelvic = new THREE.Mesh(finGeometry(pelvicOutline, 'back', 0), fins);
    pelvic.position.set(side * px * 0.45, pc - py * 0.9, zAt(pelvicAt)); pelvic.rotation.set(side * 0.55, side * 0.15, 0);
    (pelvicAt + 0.02 < SEAM ? front : rear).add(pelvic);
    if (pelvicAt + 0.02 >= SEAM) pelvic.position.z -= rearOffset;
  }
  // Eyes: flattened against the head, set high and forward, with a domed pupil.
  const eyeAt = species.eyeAt ?? 0.085, { rx: ex, ry: ey, yc: eyc } = bodyAt(species, eyeAt);
  const eyeMaterial = new THREE.MeshStandardMaterial({ color: species.eye, roughness: 0.25 }), pupilMaterial = new THREE.MeshStandardMaterial({ color: '#080806', roughness: 0.05, metalness: 0.2 });
  for (const side of [-1, 1]) {
    const radius = (species.eyeSize ?? 1) * (0.02 + species.depth * 0.06);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(radius, 16, 12), eyeMaterial);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.56, 14, 10), pupilMaterial);
    eye.scale.x = 0.5; pupil.position.x = side * radius * 0.62;
    const height = 0.28;
    eye.position.set(side * ex * Math.sqrt(1 - height * height) * 0.93, eyc + ey * height, zAt(eyeAt)); eye.add(pupil); front.add(eye);
  }
  // The mouth: a dark lip line round the front of the snout, slightly below the eye line, running back along each cheek.
  {
    const nose = noseLength(species), tip = bodyAt(species, 0), gape = species.mouth ?? 0.055, drop = -0.22, path: THREE.Vector3[] = [];
    const at = (side: number, s: number) => { const { rx, ry, yc } = bodyAt(species, s); return new THREE.Vector3(side * rx * Math.sqrt(1 - drop * drop) * 1.0, yc + ry * drop, zAt(s)); };
    for (const side of [-1, 1]) {
      const run: THREE.Vector3[] = [];
      for (let index = 4; index >= 1; index--) run.push(at(side, gape * index / 4));
      for (let index = 0; index <= 4; index++) {
        const angle = index / 5 * Math.PI / 2, scale = Math.cos(angle);
        run.push(new THREE.Vector3(side * tip.rx * Math.sqrt(1 - drop * drop) * scale, tip.yc + tip.ry * drop * scale, zAt(0) + nose * Math.sin(angle)));
      }
      if (side < 0) path.push(...run); else path.push(...run.reverse());
    }
    const lips = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path), 40, 0.0035 + species.depth * 0.01, 5, false), new THREE.MeshStandardMaterial({ color: '#1c1a14', roughness: 0.6 }));
    lips.name = 'mouth'; front.add(lips);
  }
  // Barbels on the carp and the tench.
  if (kind === 'carp' || kind === 'tench') for (const side of [-1, 1]) {
    const tip = bodyAt(species, 0.02);
    const barbel = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.006, 0.045, 6), new THREE.MeshStandardMaterial({ color: kind === 'carp' ? '#c09a4c' : '#6a6a32', roughness: 0.7 }));
    barbel.rotation.set(Math.PI / 2 + 0.6, 0, side * 0.5); barbel.position.set(side * tip.rx * 0.9, tip.yc - tip.ry * 0.45, zAt(0.02)); front.add(barbel);
  }
  fish.traverse(object => { if ((object as THREE.Mesh).isMesh) object.castShadow = false; });
  return fish;
}

export function createFish(kind: FishKind): THREE.Group {
  let template = templates.get(kind);
  if (!template) { template = buildTemplate(kind); templates.set(kind, template); }
  const fish = template.clone();
  fish.scale.setScalar(fishSpecies[kind].length * 1.3);
  fish.userData.fishKind = kind;
  return fish;
}

export interface WaterField {
  surface(x: number, z: number): number | undefined;
  ground(x: number, z: number): number;
  river(z: number): { x: number; half: number };
  riverZ: [number, number];
  pond: { x: number; z: number; rx: number; rz: number };
}

interface Jump { vy: number; hx: number; hz: number; surface: number; splashedUp: boolean }
export interface Fish {
  kind: FishKind; habitat: FishHabitat; mesh: THREE.Group;
  x: number; z: number; y: number; heading: number; speed: number; depthFraction: number;
  home: THREE.Vector2; leash: number; phase: number; wiggle: number; seed: number;
  wakeAt: number; turnA: number; turnB: number; nextJump: number; scare: number; jump?: Jump; school: Fish[]; pitch: number; roll: number; turn: number;
  /** Anti-spin: where the fish was a moment ago, and a heading it commits to when it has barely moved. */
  anchorX: number; anchorZ: number; anchorAt: number; escape?: number; escapeUntil: number;
}
interface Ripple { age: number; life: number; size: number; x: number; z: number; active: boolean }
export const rippleSlots = 48, rippleLife = 2.2;
/** GLSL that turns the ripple list into expanding wave crests: a height-like term for shading and a gradient for tilting the surface normal. */
export const rippleGlsl = {
  declarations: `uniform vec4 uRipples[${rippleSlots}];\nuniform float uDrift;\nfloat gRippleWave; vec2 gRippleGrad;`,
  compute: `
    gRippleWave = 0.0; gRippleGrad = vec2(0.0);
    for (int rippleIndex = 0; rippleIndex < ${rippleSlots}; rippleIndex++) {
      vec4 ripple = uRipples[rippleIndex];
      if (ripple.z < 0.0) continue;
      vec2 centre = ripple.xy + vec2(0.0, uDrift * ripple.z * ${rippleLife.toFixed(1)});
      vec2 offset = waterPoint - centre;
      float distanceToCentre = max(length(offset), 0.001);
      float band = distanceToCentre - (0.08 + ripple.z * ripple.w * 1.5);
      float width = 0.012 + 0.03 * ripple.w;
      float envelope = exp(-band * band / width) * pow(1.0 - ripple.z, 1.6) * min(1.0, ripple.w * 1.6);
      float phase = band * 44.0;
      gRippleWave += cos(phase) * envelope;
      gRippleGrad += offset / distanceToCentre * (-sin(phase) * 44.0 * envelope - 2.0 * band / width * cos(phase) * envelope);
    }`,
  colour: `diffuseColor.rgb += vec3(0.5, 0.58, 0.56) * clamp(gRippleWave, -0.4, 0.8) * 0.7;`,
  normal: `normal = normalize(normal + (viewMatrix * vec4(-gRippleGrad.x, 0.0, -gRippleGrad.y, 0.0)).xyz * 0.03);`,
};

const GRAVITY = 9.8;
const angleDifference = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/** Fish that wander in curved paths below the surface and now and then leap clear of the water. */
/** Where small fish live in a brook: the centres of its calm pools. */
export interface BrookFish { pools: { x: number; z: number }[]; kinds: FishKind[]; perPool: number; scale: number; /** How far a fish may stray from its spot; a brook pool keeps them tight, a lake lets them roam. */ leash?: number }
export class FishLife {
  readonly fish: Fish[] = [];
  onSplash?: (x: number, y: number, z: number, strength: number) => void;
  private readonly root = new THREE.Group();
  private readonly ripples: Ripple[] = [];
  /** Shader uniform: x, z, progress (negative when unused), size. Share it with every water material. */
  readonly rippleUniform = { value: Array.from({ length: rippleSlots }, () => new THREE.Vector4(0, 0, -1, 1)) };
  private readonly droplets: { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number }[] = [];
  private readonly dropletPoints: THREE.Points;
  private elapsed = 0;
  private recycleTimer = 0;

  private readonly field: WaterField;
  private readonly random: () => number;

  constructor(parent: THREE.Object3D, field: WaterField, random: () => number, brook?: BrookFish) {
    this.field = field; this.random = random;
    this.root.name = 'Fish'; parent.add(this.root);
    for (let index = 0; index < rippleSlots; index++) this.ripples.push({ age: 0, life: rippleLife, size: 1, x: 0, z: 0, active: false });
    const count = 48, positions = new Float32Array(count * 3).fill(-1000);
    for (let index = 0; index < count; index++) this.droplets.push({ x: 0, y: -1000, z: 0, vx: 0, vy: 0, vz: 0, life: 0 });
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.dropletPoints = new THREE.Points(geometry, new THREE.PointsMaterial({ color: '#e8f6f4', size: 0.07, transparent: true, opacity: 0.9, depthWrite: false }));
    this.dropletPoints.frustumCulled = false; this.root.add(this.dropletPoints);
    if (brook) this.populateBrook(brook); else this.populate();
  }

  private place(habitat: FishHabitat, center?: THREE.Vector2): { x: number; z: number } | undefined {
    for (let attempt = 0; attempt < 60; attempt++) {
      let x: number, z: number;
      if (habitat === 'pond') {
        const angle = this.random() * Math.PI * 2, radius = Math.sqrt(this.random()) * 0.8;
        x = this.field.pond.x + Math.cos(angle) * this.field.pond.rx * radius; z = this.field.pond.z + Math.sin(angle) * this.field.pond.rz * radius;
      } else if (center) {
        x = center.x + (this.random() - 0.5) * 3; z = center.y + (this.random() - 0.5) * 3;
      } else {
        z = this.field.riverZ[0] + this.random() * (this.field.riverZ[1] - this.field.riverZ[0]);
        const river = this.field.river(z); x = river.x + (this.random() * 2 - 1) * river.half * 0.6;
      }
      const surface = this.field.surface(x, z);
      if (surface !== undefined && surface - this.field.ground(x, z) > 0.35) return { x, z };
    }
    return undefined;
  }

  /** Small trout and grayling in the calm pools of a mountain brook: a few little groups, each kept near its pool. */
  private populateBrook(brook: BrookFish): void {
    brook.pools.forEach((pool, poolIndex) => {
      const school: Fish[] = [], kind = brook.kinds[poolIndex % brook.kinds.length], home = new THREE.Vector2(pool.x, pool.z);
      for (let index = 0; index < brook.perPool; index++) {
        this.add(kind, 'brook', pool.x + (this.random() - 0.5) * 0.4, pool.z + (this.random() - 0.5) * 0.4, school, home);
        const fish = this.fish[this.fish.length - 1]; fish.mesh.scale.multiplyScalar(brook.scale); if (brook.leash) fish.leash = brook.leash;
      }
    });
  }

  private populate(): void {
    for (const kind of fishKinds) for (const spec of fishSpecies[kind].habitats) {
      let school: Fish[] = [], center: THREE.Vector2 | undefined;
      for (let index = 0; index < spec.count; index++) {
        if (index % spec.school === 0) { school = []; center = undefined; }
        const spot = this.place(spec.habitat, spec.habitat === 'river' ? center : undefined); if (!spot) continue;
        center ??= new THREE.Vector2(spot.x, spot.z);
        this.add(kind, spec.habitat, spot.x, spot.z, school, spec.habitat === 'pond' ? new THREE.Vector2(this.field.pond.x, this.field.pond.z) : center);
      }
    }
  }

  private add(kind: FishKind, habitat: FishHabitat, x: number, z: number, school: Fish[], home: THREE.Vector2): void {
    const species = fishSpecies[kind], mesh = createFish(kind);
    mesh.scale.multiplyScalar(1 + (this.random() - 0.5) * 0.25); mesh.rotation.order = 'YXZ';
    const fish: Fish = {
      kind, habitat, mesh, x, z, y: 0, heading: species.upstream ? (this.random() - 0.5) : this.random() * Math.PI * 2, speed: species.length * species.cruise,
      depthFraction: 0.12 + this.random() * 0.3, home: home.clone(), leash: habitat === 'brook' ? 2.6 : habitat === 'pond' ? 9 : kind === 'brown-trout' || kind === 'grayling' ? 10 : 16,
      phase: this.random() * 10, wiggle: 0, seed: this.random() * 100, turnA: 0.5 + this.random() * 0.5, turnB: 0.9 + this.random() * 0.8,
      nextJump: 4 + this.random() * (species.jumpEvery || 1) * 1.5, scare: 0, wakeAt: 0, school, pitch: 0, roll: 0, turn: 0, anchorX: 0, anchorZ: 0, anchorAt: 0, escapeUntil: 0,
    };
    const surface = this.field.surface(x, z) ?? 0; fish.y = surface - (surface - this.field.ground(x, z)) * fish.depthFraction;
    school.push(fish); this.fish.push(fish); this.root.add(mesh); this.pose(fish);
  }

  /**
   * Keeps fish where the walker can see them: whenever the river is within reach, any school that has been left far behind is
   * moved up or down the river to a stretch near the walker. It happens well out of sight, so nobody notices.
   */
  private recycle(viewer: THREE.Vector3): void {
    const [low, high] = this.field.riverZ;
    let nearestZ = 0, nearest = Infinity;
    for (let z = low; z <= high; z += 3) { const river = this.field.river(z), gap = Math.hypot(river.x - viewer.x, z - viewer.z); if (gap < nearest) { nearest = gap; nearestZ = z; } }
    if (nearest > 70) return;
    let moved = 0;
    for (const school of new Set(this.fish.filter(fish => fish.habitat === 'river').map(fish => fish.school))) {
      if (moved >= 2 || !school.length) continue;
      const cx = school.reduce((sum, fish) => sum + fish.x, 0) / school.length, cz = school.reduce((sum, fish) => sum + fish.z, 0) / school.length;
      if (Math.hypot(cx - viewer.x, cz - viewer.z) < 80 && Math.abs(cz - nearestZ) < 60) continue;
      moved++;
      const z0 = THREE.MathUtils.clamp(nearestZ + (this.random() * 2 - 1) * 45, low, high), river = this.field.river(z0), x0 = river.x + (this.random() * 2 - 1) * river.half * 0.4;
      for (const fish of school) {
        let x = x0, z = z0;
        for (let attempt = 0; attempt < 20; attempt++) {
          const tryX = x0 + (this.random() - 0.5) * 3, tryZ = z0 + (this.random() - 0.5) * 3;
          if (this.depth(tryX, tryZ) > 0.35) { x = tryX; z = tryZ; break; }
        }
        const surface = this.field.surface(x, z) ?? fish.y, species = fishSpecies[fish.kind];
        Object.assign(fish, { x, z, jump: undefined, scare: 0, heading: species.upstream ? (this.random() - 0.5) : this.random() * Math.PI * 2, nextJump: this.elapsed + 2 + this.random() * (species.jumpEvery || 1) });
        fish.y = surface - Math.max(0.1, surface - this.field.ground(x, z)) * fish.depthFraction; fish.home.set(x0, z0);
      }
    }
  }

  private depth(x: number, z: number): number {
    const surface = this.field.surface(x, z);
    return surface === undefined ? 0 : surface - this.field.ground(x, z);
  }

  update(delta: number, viewer: THREE.Vector3): void {
    delta = Math.min(delta, 0.05);
    if (delta <= 0) return;
    this.elapsed += delta;
    this.recycleTimer -= delta;
    if (this.recycleTimer <= 0) { this.recycleTimer = 1.5; this.recycle(viewer); }
    for (const fish of this.fish) {
      const near = Math.hypot(fish.x - viewer.x, fish.z - viewer.z) < 110;
      fish.mesh.visible = near;
      if (!near) continue;
      if (fish.jump) this.fly(fish, delta); else this.swim(fish, delta, viewer);
      this.pose(fish);
    }
    this.updateEffects(delta);
  }

  private swim(fish: Fish, delta: number, viewer: THREE.Vector3): void {
    const species = fishSpecies[fish.kind], t = this.elapsed + fish.seed;
    let turn = (Math.sin(t * fish.turnA) * 0.6 + Math.sin(t * fish.turnB + 1.7) * 0.4) * 0.8;
    const lookahead = Math.max(1.0, fish.speed * 1.8 + species.length * 2);
    const probe = (angle: number, far = lookahead) => this.depth(fish.x + Math.sin(fish.heading + angle) * far, fish.z + Math.cos(fish.heading + angle) * far);
    const minimum = 0.2 + species.depth * species.length;
    const ahead = probe(0), left = probe(-0.7), right = probe(0.7);
    if (ahead < minimum || probe(0, lookahead * 0.5) < minimum) turn = (left > right ? -1 : 1) * 3.2;
    else if (left < minimum) turn += 2.2; else if (right < minimum) turn -= 2.2;
    const toHome = Math.atan2(fish.home.x - fish.x, fish.home.y - fish.z), away = Math.hypot(fish.home.x - fish.x, fish.home.y - fish.z);
    if (away > fish.leash) turn -= Math.max(-1, Math.min(1, angleDifference(fish.heading, toHome))) * 1.6;
    if (species.upstream && fish.habitat === 'river') turn -= angleDifference(fish.heading, 0) * 0.22;
    // Schooling: drift toward neighbours, but keep a body length apart.
    if (fish.school.length > 1) {
      let cx = 0, cz = 0;
      for (const mate of fish.school) { cx += mate.x; cz += mate.z; }
      cx /= fish.school.length; cz /= fish.school.length;
      if (Math.hypot(cx - fish.x, cz - fish.z) > 1.2) turn -= Math.max(-1, Math.min(1, angleDifference(fish.heading, Math.atan2(cx - fish.x, cz - fish.z)))) * 0.7;
      for (const mate of fish.school) if (mate !== fish) {
        const gap = Math.hypot(mate.x - fish.x, mate.z - fish.z);
        if (gap < species.length * 1.8) turn += Math.sign(angleDifference(fish.heading, Math.atan2(mate.x - fish.x, mate.z - fish.z)) || 1) * 1.1;
      }
    }
    // A walker at the bank startles fish into a quick dart away.
    const gap = Math.hypot(fish.x - viewer.x, fish.z - viewer.z);
    if (gap < 3.2 && viewer.y - (this.field.surface(fish.x, fish.z) ?? 0) < 2.6) fish.scare = 1.1;
    if (fish.scare > 0) {
      fish.scare -= delta;
      turn -= Math.max(-1, Math.min(1, angleDifference(fish.heading, Math.atan2(fish.x - viewer.x, fish.z - viewer.z)))) * 3;
    }
    // A fish that has hardly moved for a while is circling in a pocket too shallow to turn in: commit to the deepest way out and swim it.
    if (this.elapsed >= fish.anchorAt) {
      const moved = Math.hypot(fish.x - fish.anchorX, fish.z - fish.anchorZ);
      if (fish.anchorAt > 0 && moved < species.length * 0.8 && fish.scare <= 0) {
        let best = fish.heading, bestDepth = -1;
        for (let step = 0; step < 16; step++) {
          const angle = step / 16 * Math.PI * 2, reach = Math.max(1.5, species.length * 3);
          const d = this.depth(fish.x + Math.sin(angle) * reach, fish.z + Math.cos(angle) * reach) + this.depth(fish.x + Math.sin(angle) * reach * 2, fish.z + Math.cos(angle) * reach * 2) * 0.5;
          if (d > bestDepth) { bestDepth = d; best = angle; }
        }
        fish.escape = best; fish.escapeUntil = this.elapsed + 3;
      }
      fish.anchorX = fish.x; fish.anchorZ = fish.z; fish.anchorAt = this.elapsed + 2.5;
    }
    const escaping = fish.escape !== undefined && this.elapsed < fish.escapeUntil;
    if (escaping) turn = -Math.max(-1, Math.min(1, angleDifference(fish.heading, fish.escape!))) * 2.4;
    fish.turn += (turn - fish.turn) * Math.min(1, delta * 4);
    fish.heading += fish.turn * delta;
    const cruise = species.length * species.cruise * (0.75 + 0.25 * Math.sin(t * 0.7)) * (fish.scare > 0 ? 2.8 : 1);
    fish.speed += (cruise - fish.speed) * Math.min(1, delta * 2.5);
    const current = fish.habitat === 'river' ? 0.22 : 0;
    const nx = fish.x + Math.sin(fish.heading) * fish.speed * delta, nz = fish.z + Math.cos(fish.heading) * fish.speed * delta + current * delta;
    // Normally stay in water deep enough; while escaping a pocket, any step that is not shallower than here will do. A blocked fish slows and turns toward open water instead of spinning in place.
    if (this.depth(nx, nz) >= minimum * 0.8 || (escaping && this.depth(nx, nz) >= Math.max(0.22, this.depth(fish.x, fish.z) - 0.01))) { fish.x = nx; fish.z = nz; }
    else { fish.heading += (left > right ? -1 : 1) * 0.9 * delta * 2; fish.speed *= 0.9; }
    // Cruise between a third and two thirds of the way down; dart a little shallower when startled.
    const surface = this.field.surface(fish.x, fish.z) ?? fish.y, ground = this.field.ground(fish.x, fish.z), depth = Math.max(0.1, surface - ground);
    const fraction = fish.depthFraction + Math.sin(t * 0.31) * 0.16;
    const target = Math.min(surface - 0.08, Math.max(ground + 0.07 + species.depth * species.length, surface - depth * Math.max(0, fraction) * 0.9 - 0.05));
    const previous = fish.y;
    fish.y = Math.max(ground + 0.04, Math.min(surface - 0.04, fish.y + (target - fish.y) * Math.min(1, delta * 1.4)));
    fish.pitch += (Math.atan2(fish.y - previous, Math.max(0.01, fish.speed * delta)) - fish.pitch) * Math.min(1, delta * 5);
    fish.wiggle += delta * (2.2 + fish.speed / species.length * 2.4) * Math.PI;
    // Fish near the surface push the water: a small ring every so often, bigger when startled or fast.
    if (surface - fish.y < 0.3 + species.length * 0.4 && this.elapsed >= fish.wakeAt) {
      this.ripple(fish.x - Math.sin(fish.heading) * species.length * 0.4, fish.z - Math.cos(fish.heading) * species.length * 0.4, species.length * (fish.scare > 0 ? 2.6 : 1.5));
      fish.wakeAt = this.elapsed + (fish.scare > 0 ? 0.15 : 0.35 + (1 - Math.min(1, fish.speed)) * 0.3);
    }
    // Fish close to the walker leap more often, so there is always something to see.
    if (species.jumpEvery && gap < 30 && fish.nextJump - this.elapsed > 9) fish.nextJump = this.elapsed + 2 + this.random() * 7;
    // Leap.
    if (species.jumpEvery && this.elapsed >= fish.nextJump) {
      const vy = species.jumpSpeed * (0.9 + this.random() * 0.25), flight = 2 * vy / GRAVITY, reach = Math.max(0.9, species.length * 4.2);
      const hx = Math.sin(fish.heading) * reach / flight, hz = Math.cos(fish.heading) * reach / flight;
      let clear = depth > 0.4;
      for (const fraction of [0.25, 0.5, 0.75, 1]) if (this.depth(fish.x + hx * flight * fraction, fish.z + hz * flight * fraction) < 0.3) clear = false;
      if (clear) {
        fish.jump = { vy, hx, hz, surface, splashedUp: false };
        fish.nextJump = this.elapsed + species.jumpEvery * (0.5 + this.random());
      } else fish.nextJump = this.elapsed + 3;
    }
  }

  private fly(fish: Fish, delta: number): void {
    const jump = fish.jump!, species = fishSpecies[fish.kind];
    if (!jump.splashedUp) {
      // Rise from below the surface toward the break-out point first.
      jump.vy = Math.max(jump.vy, 2);
    }
    fish.y += jump.vy * delta; fish.x += jump.hx * delta; fish.z += jump.hz * delta;
    jump.vy -= GRAVITY * delta;
    fish.wiggle += delta * 38;
    const target = Math.atan2(jump.vy, Math.hypot(jump.hx, jump.hz));
    fish.pitch += (target - fish.pitch) * Math.min(1, delta * 12);
    // The surface height changes along the river, so test against the water under the fish right now.
    const surface = this.field.surface(fish.x, fish.z) ?? jump.surface;
    if (!jump.splashedUp && fish.y > surface) { jump.splashedUp = true; this.splash(fish.x, surface, fish.z, species.length * 3.2); }
    if (jump.splashedUp && jump.vy < 0 && fish.y < surface) {
      this.splash(fish.x, surface, fish.z, species.length * 4);
      fish.jump = undefined; fish.speed = species.length * species.cruise * 1.5; fish.y = surface - 0.1;
    }
  }

  /** Starts an expanding ring on the water at x, z (also used by other animals). */
  ripple(x: number, z: number, size: number): void {
    const slot = this.ripples.find(item => !item.active) ?? this.ripples.reduce((a, b) => (a.age > b.age ? a : b));
    Object.assign(slot, { x, z, size, age: 0, life: rippleLife, active: true });
  }

  private splash(x: number, y: number, z: number, size: number): void {
    this.ripple(x, z, size);
    let sprayed = 0;
    for (const drop of this.droplets) {
      if (sprayed >= 8) break;
      if (drop.life > 0) continue;
      const angle = this.random() * Math.PI * 2, outward = 0.3 + this.random() * 0.8;
      Object.assign(drop, { x, y: y + 0.03, z, vx: Math.cos(angle) * outward, vz: Math.sin(angle) * outward, vy: 1.2 + this.random() * 1.8, life: 0.9 });
      sprayed++;
    }
    this.onSplash?.(x, y, z, size);
  }

  private updateEffects(delta: number): void {
    this.ripples.forEach((ripple, index) => {
      const slot = this.rippleUniform.value[index];
      if (!ripple.active) return;
      ripple.age += delta;
      if (ripple.age >= ripple.life) { ripple.active = false; slot.z = -1; return; }
      slot.set(ripple.x, ripple.z, ripple.age / ripple.life, ripple.size);
    });
    const array = this.dropletPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    this.droplets.forEach((drop, index) => {
      if (drop.life > 0) {
        drop.life -= delta; drop.vy -= GRAVITY * delta;
        drop.x += drop.vx * delta; drop.y += drop.vy * delta; drop.z += drop.vz * delta;
        const level = this.field.surface(drop.x, drop.z);
        if (level !== undefined && drop.vy < 0 && drop.y < level) { this.ripple(drop.x, drop.z, 0.18); drop.life = 0; }
        if (drop.life <= 0) drop.y = -1000;
      }
      array.setXYZ(index, drop.x, drop.y, drop.z);
    });
    array.needsUpdate = true;
  }

  private pose(fish: Fish): void {
    const { mesh } = fish, bend = Math.min(1, 0.45 + fish.speed * 1.2);
    mesh.position.set(fish.x, fish.y, fish.z);
    mesh.rotation.set(-fish.pitch, fish.heading, THREE.MathUtils.clamp(-fish.turn * 0.12, -0.35, 0.35));
    const front = mesh.getObjectByName('front')!, rear = mesh.getObjectByName('rear')!, tail = mesh.getObjectByName('tail')!;
    front.rotation.y = Math.sin(fish.wiggle) * 0.05 * bend;
    rear.rotation.y = Math.sin(fish.wiggle - 0.9) * 0.24 * bend + fish.turn * 0.05;
    tail.rotation.y = Math.sin(fish.wiggle - 1.9) * 0.3 * bend;
    for (const name of ['pectoralL', 'pectoralR']) {
      const fin = front.getObjectByName(name); if (fin) fin.rotation.z = Math.sin(fish.wiggle * 0.5 + (fin.userData.side as number)) * 0.18;
    }
  }
}
