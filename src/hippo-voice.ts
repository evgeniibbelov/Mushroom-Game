/** Synthesised hippopotamus call: a run of booming, wheezing honks, each a rough low bellow (a sawtooth-rich tone with a wobbling pitch, wet breath over it) that swells and drops away. Mono samples in -1..1. */
export function synthHippoRoar(rate: number, seed: number, seconds = 2, calf = false): Float32Array {
  let state = (seed * 6271 + 29) >>> 0 || 1;
  const random = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
  const length = Math.floor(rate * seconds), out = new Float32Array(length);
  const makeBand = (centre: number, q: number) => {
    const f = 2 * Math.sin(Math.PI * centre / rate), damping = 1 / q; let low = 0, band = 0;
    return (input: number) => { low += f * band; const high = input - low - damping * band; band += f * high; return band; };
  };
  const breath = makeBand(700 + random() * 150, 1.1), body = makeBand(320, 0.9);
  const honks = calf ? 2 : 3 + Math.floor(random() * 2), base = (calf ? 300 : 135) + random() * 25, gap = Math.min(0.5, (seconds - 0.4) / honks);
  for (let honk = 0; honk < honks; honk++) {
    const start = Math.floor(rate * (0.04 + honk * gap + random() * 0.03)), span = Math.floor(rate * Math.min(gap * 0.9, 0.42)), pitch = base * (1 + (random() - 0.5) * 0.12);
    let phase = 0;
    for (let n = 0; n < span && start + n < length; n++) {
      const t = n / rate, fraction = n / span, swell = Math.min(1, t / 0.04) * Math.pow(1 - fraction, 0.7);
      const hz = pitch * (1.35 - 0.45 * fraction) * (1 + 0.06 * Math.sin(2 * Math.PI * 23 * t)); phase += 2 * Math.PI * hz / rate;
      const tone = Math.sin(phase) + 0.7 * Math.sin(2 * phase + 0.4) + 0.5 * Math.sin(3 * phase + 1.1) + 0.35 * Math.sin(5 * phase) + 0.2 * Math.sin(8 * phase);
      const noise = random() * 2 - 1, rough = 0.6 + 0.4 * Math.sin(2 * Math.PI * 38 * t);
      out[start + n] += swell * (tone * rough * 0.8 + body(noise) * 0.5 + breath(noise) * 0.9 * Math.pow(1 - fraction, 2));
    }
  }
  let peak = 1e-5; for (const value of out) peak = Math.max(peak, Math.abs(value));
  for (let index = 0; index < length; index++) out[index] *= 0.9 / peak * Math.min(1, index / (rate * 0.01), (length - 1 - index) / (rate * 0.05));
  return out;
}
