/** Synthesised voices of the mountain animals: the argali's nasal, trembling bleat and the lynx's hiss and growl. Mono samples in -1..1. */
export type HighlandSound = 'argali-bleat' | 'lynx-hiss' | 'snow-leopard-growl';
export const highlandSounds: HighlandSound[] = ['argali-bleat', 'lynx-hiss', 'snow-leopard-growl'];

function generator(seed: number): () => number {
  let state = (seed * 2654435761) >>> 0 || 1;
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
}
function finish(out: Float32Array, rate: number, peak = 0.85): Float32Array {
  let top = 1e-5; for (const value of out) top = Math.max(top, Math.abs(value));
  for (let index = 0; index < out.length; index++) out[index] *= peak / top * Math.min(1, index / (rate * 0.012), (out.length - 1 - index) / (rate * 0.06));
  return out;
}

/** A ram's bleat: a low buzzing "meeeh" with a fast vibrato, harmonics shaped by a nasal formant, ending on a falling slide. */
export function synthArgaliBleat(rate: number, seed: number, seconds = 1.5): Float32Array {
  const random = generator(seed * 41 + 5), out = new Float32Array(Math.floor(rate * seconds));
  const length = 1.0 + random() * 0.25, base = 190 + random() * 40;
  let phase = 0, hiss = 0;
  const last = Math.min(out.length, Math.floor(length * rate));
  for (let index = 0; index < last; index++) {
    const t = index / last, seconds2 = index / rate;
    // Rises quickly to the note, holds, then drops away.
    const slide = t < 0.12 ? 0.82 + t / 0.12 * 0.18 : 1 - Math.max(0, t - 0.65) * 0.55;
    const tremble = 1 + 0.045 * Math.sin(2 * Math.PI * 27 * seconds2) + 0.012 * Math.sin(2 * Math.PI * 5 * seconds2);
    phase += 2 * Math.PI * base * slide * tremble / rate;
    let voiced = 0;
    for (let harmonic = 1; harmonic <= 22; harmonic++) {
      const frequency = base * harmonic;
      // Two formants: a strong nasal peak near 1.1 kHz and a weaker one near 2.4 kHz.
      const weight = 1 / harmonic ** 0.8 * (0.35 + 1.6 * Math.exp(-(((frequency - 1100) / 380) ** 2)) + 0.7 * Math.exp(-(((frequency - 2400) / 600) ** 2)));
      voiced += Math.sin(phase * harmonic + harmonic * 0.7) * weight;
    }
    hiss += ((random() * 2 - 1) - hiss) * 0.5;
    const rough = 1 + 0.35 * Math.sin(2 * Math.PI * 58 * seconds2);
    out[index] = (voiced * rough + hiss * 0.5) * Math.sin(Math.PI * Math.min(1, t * 1.05)) ** 0.5 * (t < 0.06 ? t / 0.06 : 1);
  }
  return finish(out, rate, 0.85);
}

/** A lynx's hiss: a sharp spit, then a long, airy "ssshh" with a low throaty growl underneath. */
export function synthLynxHiss(rate: number, seed: number, seconds = 1.6): Float32Array {
  const random = generator(seed * 67 + 11), out = new Float32Array(Math.floor(rate * seconds));
  const length = 0.9 + random() * 0.3, last = Math.min(out.length, Math.floor(length * rate));
  let low = 0, band = 0, mid = 0, phase = 0;
  for (let index = 0; index < last; index++) {
    const t = index / last, noise = random() * 2 - 1;
    // High-passed noise: the difference between fast and slow smoothers leaves the hiss band.
    low += (noise - low) * 0.06; band += (noise - band) * 0.55; mid += (noise - mid) * 0.22;
    const hiss = (band - low) * 1.6 + (mid - low) * 0.5;
    const spit = t < 0.08 ? 2.2 * (1 - t / 0.08) : 0;
    phase += 2 * Math.PI * (86 + 12 * Math.sin(index / rate * 9)) / rate;
    let growl = 0; for (let harmonic = 1; harmonic <= 9; harmonic++) growl += Math.sin(phase * harmonic) / harmonic;
    const envelope = Math.min(1, t / 0.05) * (t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3);
    out[index] = (hiss * (0.7 + spit) + growl * 0.22 * Math.sin(Math.PI * t) ** 1.2) * envelope;
  }
  return finish(out, rate, 0.8);
}

/** A snow leopard's threat: a deep, rolling growl whose pulse quickens, broken by a ripping snarl, with a hoarse breath beneath (big cats of the mountains cannot roar, so it is a throaty rumble). */
export function synthSnowLeopardGrowl(rate: number, seed: number, seconds = 2): Float32Array {
  const random = generator(seed * 83 + 17), out = new Float32Array(Math.floor(rate * seconds));
  const length = 1.5 + random() * 0.3, last = Math.min(out.length, Math.floor(length * rate)), base = 62 + random() * 10;
  let phase = 0, low = 0, breath = 0;
  for (let index = 0; index < last; index++) {
    const t = index / last, time = index / rate, noise = random() * 2 - 1;
    // The rumble's pulse (a purr-like roll) speeds up toward the snarl in the middle and falls away.
    const roll = 0.55 + 0.45 * Math.sin(2 * Math.PI * (18 + 14 * Math.sin(Math.PI * t)) * time);
    phase += 2 * Math.PI * base * (1 + 0.18 * Math.sin(Math.PI * t) + 0.03 * Math.sin(time * 31)) / rate;
    let voiced = 0; for (let harmonic = 1; harmonic <= 16; harmonic++) voiced += Math.sin(phase * harmonic + harmonic) * Math.exp(-(((base * harmonic - 420) / 380) ** 2) * 0.5 - harmonic * 0.05) / harmonic ** 0.5;
    low += (noise - low) * 0.12; breath += (noise - breath) * 0.5;
    const snarl = Math.exp(-(((t - 0.5) / 0.14) ** 2)), grit = (breath - low) * (0.45 + 1.3 * snarl);
    const envelope = Math.min(1, t / 0.07) * (t < 0.78 ? 1 : 1 - (t - 0.78) / 0.22);
    out[index] = (voiced * roll * (0.8 + 0.6 * snarl) + grit * 0.6) * envelope;
  }
  return finish(out, rate, 0.9);
}
