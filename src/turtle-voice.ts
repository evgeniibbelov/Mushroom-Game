/** Synthesised voices. Tortoises grunt and huff in low pulses with a final hiss; pond turtles give soft, high squeaks and hiss. Returns mono samples in -1..1. */
function generator(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
}
const lobe = (x: number, power: number) => Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, x)))) ** power;
const fade = (index: number, length: number, rate: number) => Math.min(1, index / (rate * 0.015), (length - 1 - index) / (rate * 0.05));
function normalise(samples: Float32Array, peak = 0.85): Float32Array {
  let top = 1e-5; for (const value of samples) top = Math.max(top, Math.abs(value));
  for (let index = 0; index < samples.length; index++) samples[index] *= peak / top * fade(index, samples.length, 44100);
  return samples;
}

export function synthTortoiseCall(rate: number, seed: number, seconds = 2): Float32Array {
  const random = generator(seed * 7919 + 3), length = Math.floor(rate * seconds), out = new Float32Array(length);
  const base = 95 + random() * 45, pulses = 4 + Math.floor(random() * 3), pulseGap = 0.28 + random() * 0.08;
  let low = 0;
  for (let pulse = 0; pulse < pulses; pulse++) {
    const start = 0.08 + pulse * pulseGap, duration = 0.2 + random() * 0.05, pitch = base * (1 + (random() - 0.5) * 0.18);
    for (let index = Math.floor(start * rate); index < Math.min(length, Math.floor((start + duration) * rate)); index++) {
      const t = index / rate - start, envelope = lobe(t / duration, 1.4), glide = pitch * (1.18 - 0.35 * t / duration);
      let phase = 0;
      let voiced = 0;
      for (let harmonic = 1; harmonic <= 9; harmonic++) { phase = 2 * Math.PI * glide * harmonic * t; voiced += Math.sin(phase + harmonic * 0.7) / harmonic ** 1.15; }
      const breath = (random() * 2 - 1) * 0.25; low += (breath - low) * 0.12;
      out[index] += (voiced * 0.55 + low * 1.4) * envelope;
    }
  }
  // Closing hiss as the head is drawn in.
  const hissStart = Math.floor(rate * (seconds - 0.65)); let band = 0, previous = 0;
  for (let index = hissStart; index < length; index++) {
    const t = (index - hissStart) / (length - hissStart), white = random() * 2 - 1;
    band += (white - band) * 0.55; const high = band - previous; previous = band;
    out[index] += high * 0.9 * lobe(Math.min(1, t * 1.3), 1.5);
  }
  return normalise(out);
}

export function synthTurtleCall(rate: number, seed: number, seconds = 2): Float32Array {
  const random = generator(seed * 104729 + 11), length = Math.floor(rate * seconds), out = new Float32Array(length);
  const squeaks = 3 + Math.floor(random() * 2);
  for (let squeak = 0; squeak < squeaks; squeak++) {
    const start = 0.1 + squeak * (0.42 + random() * 0.12), duration = 0.16 + random() * 0.08, from = 620 + random() * 260, to = from * (1.25 + random() * 0.3);
    let phase = 0;
    for (let index = Math.floor(start * rate); index < Math.min(length, Math.floor((start + duration) * rate)); index++) {
      const t = (index / rate - start) / duration, frequency = (from + (to - from) * Math.sin(Math.PI * t * 0.5)) * (1 + Math.sin(t * 40) * 0.015);
      phase += 2 * Math.PI * frequency / rate;
      out[index] += (Math.sin(phase) + 0.35 * Math.sin(phase * 2) + 0.12 * Math.sin(phase * 3)) * lobe(t, 0.8);
    }
  }
  const hissStart = Math.floor(rate * (seconds - 0.7)); let band = 0, previous = 0;
  for (let index = hissStart; index < length; index++) {
    const t = (index - hissStart) / (length - hissStart), white = random() * 2 - 1;
    band += (white - band) * 0.6; const high = band - previous; previous = band;
    out[index] += high * 0.8 * lobe(t, 1.2);
  }
  return normalise(out, 0.7);
}

/** Snake hiss: a breathy burst of filtered noise, swelling and fading once per call. `deep` 0 = thin and soft (smooth snake), 1 = broad (grass snake), 2 = long and rasping (adder). */
export function synthSnakeHiss(rate: number, seed: number, seconds = 2, deep = 1): Float32Array {
  const random = generator(seed * 15485863 + deep * 31), length = Math.floor(rate * seconds), out = new Float32Array(length);
  const centre = [6200, 4800, 3300, 2700, 7600][deep] * (0.94 + random() * 0.12), q = [1.2, 0.9, 0.7, 0.55, 1.8][deep], omega = 2 * Math.PI * centre / rate, alpha = Math.sin(omega) / (2 * q);
  const b0 = alpha, b2 = -alpha, a0 = 1 + alpha, a1 = -2 * Math.cos(omega), a2 = 1 - alpha;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0, drift = 0;
  const duration = [1.15, 1.45, 1.7, 1.85, 1.5][deep], rasp = [0.25, 0.4, 0.8, 1.1, 0.6][deep];
  for (let index = 0; index < length; index++) {
    const t = index / rate, white = random() * 2 - 1;
    const y = (b0 * white + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = white; y2 = y1; y1 = y;
    drift += ((random() * 2 - 1) - drift) * 0.002;
    const attack = Math.min(1, t / 0.07), release = Math.min(1, Math.max(0, (duration + 0.15 - t) / 0.45)) ** 1.3, breath = (0.8 + 0.2 * Math.sin(t * 14 + seed) + drift * rasp) * (deep === 4 ? 0.55 + 0.45 * Math.max(0, Math.sin(t * 62 + Math.sin(t * 5) * 3)) : 1);
    const burst = t < 0.05 ? 1.6 : 1;
    out[index] = y * attack * (t < duration + 0.15 ? release : 0) * breath * burst;
  }
  return normalise(out, 0.75);
}

/** A beaver's alarm: the flat tail smacked on the water, a hard crack and a low thump, then a short wash of spray. */
export function synthTailSlap(rate: number, seed: number, seconds = 2): Float32Array {
  const random = generator(seed * 3571 + 19), length = Math.floor(rate * seconds), out = new Float32Array(length), hit = Math.floor(rate * 0.26);
  let low = 0, band = 0, previous = 0;
  for (let index = hit; index < length; index++) {
    const t = (index - hit) / rate, white = random() * 2 - 1;
    // Crack: bright noise that dies in about 60 ms. Thump: a falling sine. Spray: softer high noise that lingers.
    low += (white - low) * 0.35; band += (white - band) * 0.75; const high = band - previous; previous = band;
    out[index] += (low * 0.9 + high * 0.6) * Math.exp(-t * 55);
    out[index] += Math.sin(2 * Math.PI * (48 + 70 * Math.exp(-t * 18)) * t) * 1.1 * Math.exp(-t * 14);
    out[index] += high * 0.22 * Math.exp(-t * 6) * Math.min(1, t * 40);
  }
  // A faint lead-in swish as the tail lifts.
  for (let index = Math.floor(rate * 0.04); index < hit; index++) { const t = (index / rate - 0.04) / 0.22; out[index] += (random() * 2 - 1) * 0.05 * Math.sin(Math.PI * t) ** 2; }
  return normalise(out, 0.9);
}
