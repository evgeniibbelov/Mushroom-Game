/**
 * Synthesised running water, built once as seamless loops:
 *  - a babble: low noise with a stream of small rising "bloops", the sound of water rolling over stones;
 *  - a fall: dense, hissing noise with slow surges, which the player filters differently for each waterfall.
 */
function generator(seed: number): () => number {
  let state = (seed * 2654435761) >>> 0 || 1;
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
}

export interface BabbleOptions {
  /** Bubbles per second. */
  rate: number;
  /** Lowest and highest bubble pitch in Hz. */
  low: number; high: number;
  /** Level of the steady hiss under the bubbles, and its smoothing (higher = duller). */
  hiss: number; dull: number;
  /** Strength of the bubbles. */
  bubble: number;
}

/** Makes the end of a loop meet its start: the last `fade` seconds are blended into the beginning. */
function seamless(samples: Float32Array, rate: number, fade = 0.25): Float32Array {
  const length = Math.round(rate * fade), out = samples.subarray(0, samples.length - length);
  for (let index = 0; index < length; index++) {
    const t = index / length;
    out[index] = out[index] * t + samples[samples.length - length + index] * (1 - t);
  }
  return out;
}

export function synthBabble(rate: number, seed: number, seconds: number, options: BabbleOptions): Float32Array {
  const random = generator(seed), padded = new Float32Array(Math.round(rate * (seconds + 0.25)));
  // Steady hiss: smoothed noise, with a slow swell so the stream never sounds mechanical.
  let smooth = 0, swell = 0;
  for (let index = 0; index < padded.length; index++) {
    smooth += ((random() * 2 - 1) - smooth) * (1 - options.dull);
    swell += ((random() * 2 - 1) - swell) * 0.00012;
    padded[index] = smooth * options.hiss * (1.2 + swell * 14) * 2;
  }
  // Bubbles: short sine chirps that rise in pitch as a drop closes over an air pocket.
  const events = Math.round(options.rate * seconds);
  for (let event = 0; event < events; event++) {
    const start = Math.floor(random() * padded.length), duration = (0.012 + random() * 0.05) * rate;
    const pitch = options.low * (options.high / options.low) ** (random() ** 1.4), rise = 1.2 + random() * 2.4, amplitude = options.bubble * (0.2 + random() ** 2 * 0.8);
    let phase = 0;
    for (let index = 0; index < duration; index++) {
      const t = index / duration, frequency = pitch * (1 + rise * t);
      phase += 2 * Math.PI * frequency / rate;
      const envelope = Math.min(1, index / (rate * 0.002)) * Math.exp(-t * 4.5);
      const at = (start + index) % padded.length;
      padded[at] += Math.sin(phase) * envelope * amplitude;
    }
  }
  const out = seamless(padded, rate), peak = out.reduce((max, value) => Math.max(max, Math.abs(value)), 0.0001);
  for (let index = 0; index < out.length; index++) out[index] = out[index] / peak * 0.8;
  return out;
}

export function synthFallNoise(rate: number, seed: number, seconds: number): Float32Array {
  const random = generator(seed), padded = new Float32Array(Math.round(rate * (seconds + 0.25)));
  let a = 0, b = 0, surge = 0, surge2 = 0;
  for (let index = 0; index < padded.length; index++) {
    const white = random() * 2 - 1;
    // A light one-pole low-pass keeps the hiss from being harsh; the surges are very slow random walks.
    a += (white - a) * 0.55; b += (white - b) * 0.06;
    surge += ((random() * 2 - 1) - surge) * 0.00018; surge2 += ((random() * 2 - 1) - surge2) * 0.0009;
    padded[index] = (a * 0.55 + b * 0.9) * (0.75 + surge * 9 + surge2 * 2.4);
  }
  const out = seamless(padded, rate), peak = out.reduce((max, value) => Math.max(max, Math.abs(value)), 0.0001);
  for (let index = 0; index < out.length; index++) out[index] = out[index] / peak * 0.8;
  return out;
}

/** The two babbles: a river is deep and broad, a brook bright and chattering. */
export const riverBabble: BabbleOptions = { rate: 26, low: 180, high: 800, hiss: 0.16, dull: 0.93, bubble: 0.5 };
export const brookBabble: BabbleOptions = { rate: 58, low: 520, high: 2600, hiss: 0.1, dull: 0.7, bubble: 0.42 };

/** How loud each kind of running water should be right now, worked out by the world from where the walker stands. */
export interface WaterLevels {
  river: number; brook: number;
  falls: { gain: number; pan: number; tone: number; power: number }[];
}
