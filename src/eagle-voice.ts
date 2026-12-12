import { synthSnakeHiss } from './turtle-voice';

/** Synthesised voices for the eagles' hunt: the eagle's yelping cry, the screams of caught prey and the eaglets' begging. Mono samples in -1..1. */
export type EagleSound = 'eagle-cry' | 'rat-squeal' | 'frog-scream' | 'snake-hiss' | 'eaglet-peep' | 'dive';
export const eagleSounds: EagleSound[] = ['eagle-cry', 'rat-squeal', 'frog-scream', 'snake-hiss', 'eaglet-peep', 'dive'];

function generator(seed: number): () => number {
  let state = (seed * 2654435761) >>> 0 || 1;
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
}
const lobe = (x: number, power = 1) => Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, x)))) ** power;
function finish(out: Float32Array, rate: number, peak = 0.85): Float32Array {
  let top = 1e-5; for (const value of out) top = Math.max(top, Math.abs(value));
  for (let index = 0; index < out.length; index++) out[index] *= peak / top * Math.min(1, index / (rate * 0.01), (out.length - 1 - index) / (rate * 0.04));
  return out;
}

/** One voiced note: harmonic stack gliding from `from` to `to` Hz with vibrato, a breathy edge and a given brightness. */
function note(out: Float32Array, rate: number, start: number, duration: number, from: number, to: number, options: { vibrato?: number; depth?: number; breath?: number; harmonics?: number; gain?: number; random: () => number }): void {
  const first = Math.floor(start * rate), last = Math.min(out.length, Math.floor((start + duration) * rate));
  const harmonics = options.harmonics ?? 6, vibrato = options.vibrato ?? 0, depth = options.depth ?? 0;
  let phase = 0, hiss = 0;
  for (let index = first; index < last; index++) {
    const t = (index - first) / (last - first), seconds = index / rate - start;
    const frequency = (from + (to - from) * t ** 0.8) * (1 + depth * Math.sin(2 * Math.PI * vibrato * seconds));
    phase += 2 * Math.PI * frequency / rate;
    let voiced = 0; for (let harmonic = 1; harmonic <= harmonics; harmonic++) voiced += Math.sin(phase * harmonic + harmonic) / harmonic ** 1.1;
    hiss += ((options.random() * 2 - 1) - hiss) * 0.4;
    out[index] += (voiced + hiss * (options.breath ?? 0.15)) * lobe(t, 0.7) * (options.gain ?? 1);
  }
}

/** The eagle's cry: a run of thin, ringing "kyow" yelps that slide down in pitch and fade. */
export function synthEagleCry(rate: number, seed: number, seconds = 2): Float32Array {
  const random = generator(seed * 31 + 7), out = new Float32Array(Math.floor(rate * seconds));
  const count = 4 + Math.floor(random() * 3), top = 2700 + random() * 500;
  for (let index = 0; index < count; index++) {
    const start = 0.05 + index * (0.34 + random() * 0.04), duration = 0.22 + random() * 0.05;
    note(out, rate, start, duration, top * (1.12 - index * 0.025), top * (0.7 - index * 0.02), { vibrato: 38, depth: 0.012, breath: 0.2, harmonics: 7, gain: 1 - index * 0.09, random });
  }
  return finish(out, rate, 0.8);
}

/** A rat's shrill squeals: short bursts at the top of the hearing range with a fast tremble. */
export function synthRatSqueal(rate: number, seed: number, seconds = 1): Float32Array {
  const random = generator(seed * 97 + 3), out = new Float32Array(Math.floor(rate * seconds));
  const bursts = 3 + Math.floor(random() * 2);
  for (let index = 0; index < bursts; index++) {
    const start = 0.02 + index * (0.2 + random() * 0.05), top = 4300 + random() * 1300;
    note(out, rate, start, 0.15 + random() * 0.06, top * 0.85, top * (1.1 + random() * 0.2), { vibrato: 52, depth: 0.05, breath: 0.35, harmonics: 4, random });
  }
  return finish(out, rate, 0.8);
}

/** A frog's distress scream: a harsh, wavering wail like a baby's cry, with a rough rattle in it. */
export function synthFrogScream(rate: number, seed: number, seconds = 1.1): Float32Array {
  const random = generator(seed * 53 + 11), out = new Float32Array(Math.floor(rate * seconds));
  const pitch = 950 + random() * 250;
  const length = Math.floor(rate * 0.85);
  let phase = 0, hiss = 0;
  for (let index = 0; index < length; index++) {
    const t = index / length, seconds2 = index / rate;
    const frequency = pitch * (1.18 - 0.5 * t ** 0.9) * (1 + 0.04 * Math.sin(2 * Math.PI * 9 * seconds2));
    phase += 2 * Math.PI * frequency / rate;
    let voiced = 0; for (let harmonic = 1; harmonic <= 12; harmonic++) voiced += Math.sin(phase * harmonic + harmonic * 0.5) / harmonic ** 0.9;
    hiss += ((random() * 2 - 1) - hiss) * 0.5;
    const rattle = 0.55 + 0.45 * Math.sin(2 * Math.PI * (70 + 15 * Math.sin(seconds2 * 7)) * seconds2);
    out[index] = (voiced * rattle + hiss * 0.4) * lobe(t, 0.5);
  }
  return finish(out, rate, 0.85);
}

/** A grabbed snake hisses loudly and rasps: the adder's long breathy hiss, shortened. */
export function synthSnakeScream(rate: number, seed: number, seconds = 1.2): Float32Array {
  return synthSnakeHiss(rate, seed, seconds, 2);
}

/** Hungry eaglets: a rapid run of high, plaintive peeps. */
export function synthEagletPeep(rate: number, seed: number, seconds = 1.6): Float32Array {
  const random = generator(seed * 17 + 5), out = new Float32Array(Math.floor(rate * seconds));
  let start = 0.03;
  while (start < seconds - 0.25) {
    const duration = 0.1 + random() * 0.08, top = 3600 + random() * 1100;
    note(out, rate, start, duration, top * 0.82, top, { vibrato: 24, depth: 0.03, breath: 0.12, harmonics: 3, gain: 0.7 + random() * 0.3, random });
    start += duration + 0.05 + random() * 0.1;
  }
  return finish(out, rate, 0.7);
}

/** Wind tearing past folded wings in a stoop: a rising, then roaring burst of filtered noise. */
export function synthDive(rate: number, seed: number, seconds = 2.2): Float32Array {
  const random = generator(seed * 7 + 1), out = new Float32Array(Math.floor(rate * seconds));
  let low = 0, band = 0;
  for (let index = 0; index < out.length; index++) {
    const t = index / out.length, white = random() * 2 - 1, cutoff = 0.02 + 0.3 * t;
    low += (white - low) * cutoff; band += (low - band) * 0.5;
    out[index] = (low - band * 0.6) * (t ** 1.4) * (1 - 0.9 * smoothTail(t));
  }
  return finish(out, rate, 0.7);
}
const smoothTail = (t: number) => t > 0.85 ? ((t - 0.85) / 0.15) ** 2 : 0;

export function synthEagleSound(sound: EagleSound, rate: number, seed: number): Float32Array {
  switch (sound) {
    case 'eagle-cry': return synthEagleCry(rate, seed);
    case 'rat-squeal': return synthRatSqueal(rate, seed);
    case 'frog-scream': return synthFrogScream(rate, seed);
    case 'snake-hiss': return synthSnakeScream(rate, seed);
    case 'eaglet-peep': return synthEagletPeep(rate, seed);
    default: return synthDive(rate, seed);
  }
}
