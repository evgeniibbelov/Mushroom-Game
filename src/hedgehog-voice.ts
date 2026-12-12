import { hedgehogPuffTimes } from './hedgehog';

/** Synthesised hedgehog huffing: a run of short, sharp nasal puffs (filtered breath over a faint low snort) timed to the puffs the body animation shows. Mono samples in -1..1. */
export function synthHedgehogHuff(rate: number, seed: number, seconds = 2): Float32Array {
  let state = (seed * 7919 + 17) >>> 0 || 1;
  const random = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
  const length = Math.floor(rate * seconds), out = new Float32Array(length);
  // State-variable band-pass filters shaping the breath.
  const makeBand = (centre: number, q: number) => {
    const f = 2 * Math.sin(Math.PI * centre / rate), damping = 1 / q; let low = 0, band = 0;
    return (input: number) => { low += f * band; const high = input - low - damping * band; band += f * high; return band; };
  };
  const nasal = makeBand(1350 + random() * 200, 1.6), bright = makeBand(3300 + random() * 500, 1.3), airy = makeBand(5200, 0.8);
  hedgehogPuffTimes.forEach((time, index) => {
    const start = Math.floor(rate * (time + (random() - 0.5) * 0.02)), strength = 1 - index * 0.09 + (random() - 0.5) * 0.12, pitch = 170 + random() * 40;
    for (let n = 0; n < Math.floor(rate * 0.3) && start + n < length; n++) {
      const t = n / rate, attack = 1 - Math.exp(-t / 0.005), breath = attack * Math.exp(-t / 0.05), tail = attack * Math.exp(-t / 0.11);
      const noise = random() * 2 - 1;
      const grunt = Math.sin(2 * Math.PI * (pitch * (1.2 - 0.9 * t)) * t) + 0.5 * Math.sin(4 * Math.PI * pitch * t) + 0.25 * Math.sin(6 * Math.PI * pitch * t);
      out[start + n] += strength * (nasal(noise) * 1.5 * breath + bright(noise) * 1.1 * breath + airy(noise) * 0.45 * tail + grunt * 0.22 * attack * Math.exp(-t / 0.07));
    }
  });
  let peak = 1e-5; for (const value of out) peak = Math.max(peak, Math.abs(value));
  for (let index = 0; index < length; index++) out[index] *= 0.85 / peak * Math.min(1, index / (rate * 0.01), (length - 1 - index) / (rate * 0.05));
  return out;
}
