/** Synthesised edible-frog croak: a run of short, nasal "kwek" pulses. Each pulse is a buzzy glottal impulse train (about 100 Hz) pushed through two vocal-tract resonances. Returns mono samples in -1..1. */
function generator(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
}

/** How long one croak lasts, in seconds (the vocal sacs inflate for this long). The synthesised clips fit inside this. */
export const frogCallLength = 1.3;
/** Seconds between the pulses of one croak, and when the first one starts. */
export const frogPulseGap = 0.165, frogPulseStart = 0.07;

class Resonator {
  private x1 = 0; private x2 = 0; private y1 = 0; private y2 = 0;
  private readonly rate: number;
  constructor(rate: number) { this.rate = rate; }
  next(input: number, frequency: number, q: number): number {
    const omega = 2 * Math.PI * frequency / this.rate, alpha = Math.sin(omega) / (2 * q), a0 = 1 + alpha;
    const output = (alpha * input - alpha * this.x2 + 2 * Math.cos(omega) * this.y1 - (1 - alpha) * this.y2) / a0;
    this.x2 = this.x1; this.x1 = input; this.y2 = this.y1; this.y1 = output;
    return output;
  }
}

export function synthFrogCall(rate: number, seed: number, seconds = 2): Float32Array {
  const random = generator(seed * 2654435761 + 17), length = Math.floor(rate * seconds), out = new Float32Array(length);
  const pulses = 6 + (seed % 2), base = 98 + random() * 26, formant = 1550 + random() * 380;
  const low = new Resonator(rate), high = new Resonator(rate), nasal = new Resonator(rate);
  let phase = 0, glottis = 0;
  for (let pulse = 0; pulse < pulses; pulse++) {
    const start = frogPulseStart + pulse * frogPulseGap + (random() - 0.5) * 0.012, duration = 0.115 + random() * 0.02;
    const strength = 0.72 + 0.28 * Math.sin(Math.PI * Math.min(1, (pulse + 0.6) / (pulses + 0.2))) + (random() - 0.5) * 0.1;
    for (let index = Math.floor(start * rate); index < Math.min(length, Math.floor((start + duration) * rate)); index++) {
      const t = (index / rate - start) / duration;
      // Pitch dips through each pulse, the upper resonance sweeps up then settles: that is the "kw-ek".
      phase += (base * (1.12 - 0.3 * t)) / rate;
      let impulse = 0; if (phase >= 1) { phase -= 1; impulse = 1; }
      glottis += (impulse * 3 - glottis) * 0.45;
      const attack = Math.min(1, t / 0.07), decay = Math.exp(-t * 3.4), envelope = attack * decay * strength;
      const breath = (random() * 2 - 1) * 0.12;
      const voiced = low.next(glottis + breath, 560 + 120 * t, 5) * 0.9 + high.next(glottis + breath, formant * (0.82 + 0.3 * Math.min(1, t * 2.2)), 7) * 1.2 + nasal.next(glottis, 2600, 9) * 0.35;
      out[index] += voiced * envelope;
    }
  }
  let top = 1e-5; for (const value of out) top = Math.max(top, Math.abs(value));
  const fade = Math.floor(rate * 0.01);
  for (let index = 0; index < length; index++) out[index] *= 0.85 / top * Math.min(1, index / fade, (length - 1 - index) / fade);
  return out;
}
