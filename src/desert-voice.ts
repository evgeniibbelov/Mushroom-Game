/** Synthesised voices of the desert: camels, scorpions, ground squirrels and monitor lizards. All return mono samples in -1..1. */
export type DesertSound = 'dromedary-groan' | 'bactrian-bleat' | 'camel-calf' | 'camel-snort' | 'camel-drink' | 'scorpion-rattle' | 'suslik-whistle' | 'monitor-hiss';

function generator(seed: number): () => number {
  let state = (seed * 2654435761 + 12345) >>> 0 || 1;
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
}
const normalise = (out: Float32Array, peak = 0.85): Float32Array => {
  let max = 1e-5; for (const value of out) max = Math.max(max, Math.abs(value));
  const fade = Math.floor(out.length * 0.01) + 1;
  for (let index = 0; index < out.length; index++) out[index] *= peak / max * Math.min(1, index / fade, (out.length - 1 - index) / (fade * 3));
  return out;
};
/** A two-pole state-variable band-pass. */
const band = (rate: number, centre: number, q: number) => {
  const f = 2 * Math.sin(Math.PI * Math.min(centre, rate * 0.15) / rate), damping = Math.min(1 / q, 1.3); let low = 0, mid = 0;
  return (input: number) => { low += f * mid; const high = input - low - damping * mid; mid += f * high; return mid; };
};

/**
 * A voiced, throaty camel call: a pulse train (the vocal folds) whose pitch glides and wobbles, shaped by two throat resonances and
 * roughened with a slow gurgle; `breath` adds the wet rush of air through the nose and the open mouth.
 */
function camelVoice(rate: number, seed: number, seconds: number, spec: { f0: number; end: number; length: number; formants: [number, number]; gurgle: number; breath: number; vibrato: number }): Float32Array {
  const random = generator(seed * 7717 + 3), length = Math.floor(rate * seconds), out = new Float32Array(length);
  const one = band(rate, spec.formants[0] * (0.95 + random() * 0.1), 3.2), two = band(rate, spec.formants[1] * (0.95 + random() * 0.1), 3.8), hiss = band(rate, 2400, 0.9);
  let phase = 0;
  for (let index = 0; index < length; index++) {
    const t = index / rate;
    if (t > spec.length + 0.2) break;
    const progress = Math.min(1, t / spec.length);
    const f0 = (spec.f0 + (spec.end - spec.f0) * progress) * (1 + 0.035 * Math.sin(t * spec.vibrato * 6.283 + seed) + (random() - 0.5) * 0.012);
    phase += f0 / rate; phase -= Math.floor(phase);
    // Glottal pulse: a sharp rise and quick fall, rich in harmonics.
    const pulse = phase < 0.12 ? phase / 0.12 : Math.exp(-(phase - 0.12) * 7) - 0.15;
    const gurgle = 1 - spec.gurgle * (0.5 + 0.5 * Math.sin(t * 24 + seed + 3 * Math.sin(t * 5)));
    const envelope = Math.min(1, t / 0.06) * Math.min(1, Math.max(0, (spec.length + 0.2 - t) / 0.3)) * (0.75 + 0.25 * Math.sin(Math.PI * progress));
    const noise = random() * 2 - 1;
    out[index] = (one(pulse) * 1.6 + two(pulse) * 0.9 + pulse * 0.12) * gurgle * envelope + hiss(noise) * spec.breath * envelope * (0.5 + 0.5 * gurgle);
  }
  return normalise(out, 0.85);
}

/** The dromedary's groan: a deep, bubbling roar that rolls and sinks. */
export function synthDromedaryGroan(rate: number, seed: number, seconds = 2): Float32Array {
  return camelVoice(rate, seed, seconds, { f0: 95, end: 62, length: 1.5, formants: [420, 1050], gurgle: 0.7, breath: 0.35, vibrato: 3 });
}
/** The Bactrian's bleat: a nasal, buzzing bawl that rises, then breaks. */
export function synthBactrianBleat(rate: number, seed: number, seconds = 2): Float32Array {
  return camelVoice(rate, seed, seconds, { f0: 150, end: 205, length: 1.05, formants: [700, 1650], gurgle: 0.35, breath: 0.18, vibrato: 7 });
}
/** A calf's high, thin bleat. */
export function synthCamelCalf(rate: number, seed: number, seconds = 2): Float32Array {
  return camelVoice(rate, seed, seconds, { f0: 330, end: 410, length: 0.65, formants: [950, 2300], gurgle: 0.2, breath: 0.1, vibrato: 9 });
}
/** A short wet snort and huff through the nose: what a camel does when it sniffs someone. */
export function synthCamelSnort(rate: number, seed: number, seconds = 2): Float32Array {
  const random = generator(seed * 313 + 7), length = Math.floor(rate * seconds), out = new Float32Array(length), nose = band(rate, 900, 1.1), air = band(rate, 3000, 0.8);
  for (let burst = 0; burst < 3; burst++) {
    const start = Math.floor(rate * (0.05 + burst * 0.32 + random() * 0.04));
    for (let n = 0; n < rate * 0.25 && start + n < length; n++) {
      const t = n / rate, noise = random() * 2 - 1, env = Math.min(1, t / 0.01) * Math.exp(-t / 0.07);
      out[start + n] += (nose(noise) * 1.4 + air(noise) * 0.5) * env * (1 - burst * 0.2);
    }
  }
  return normalise(out, 0.7);
}

/** A camel drinking: long wet pulls, each ending in a gulp, with bubbles of air bursting at the lips. */
export function synthCamelDrink(rate: number, seed: number, seconds = 2): Float32Array {
  const random = generator(seed * 557 + 9), length = Math.floor(rate * seconds), out = new Float32Array(length), water = band(rate, 1500, 0.7), body = band(rate, 170, 1.6);
  let at = 0.04 + random() * 0.05;
  while (at < Math.min(seconds - 0.25, 1.65)) {
    // One pull: a short wash of water, a bubble that bursts, then the swallow in the throat.
    const pull = Math.floor(rate * at), bubbleFrom = 380 + random() * 220, bubbleTo = bubbleFrom * (1.7 + random() * 0.8), gulp = 0.055 + random() * 0.04;
    for (let n = 0; n < rate * 0.2 && pull + n < length; n++) {
      const t = n / rate, noise = random() * 2 - 1, wash = Math.min(1, t / 0.02) * Math.exp(-t / 0.07);
      const sweep = bubbleFrom + (bubbleTo - bubbleFrom) * Math.min(1, t / 0.07), burst = t < 0.09 ? Math.sin(t * sweep * 6.283) * Math.exp(-t / 0.028) : 0;
      const swallow = t > gulp ? body(noise) * Math.exp(-(t - gulp) / 0.045) * 2.2 : 0;
      out[pull + n] += water(noise) * wash * 0.55 + burst * 0.9 + swallow;
    }
    at += 0.2 + random() * 0.16;
  }
  return normalise(out, 0.7);
}

/**
 * A scorpion's warning: a dry, scratchy rustle, claws and legs scraping on sand and the tail's plates rubbing, in pulses that
 * follow the three tail swings. Louder and deeper for a big scorpion (`size` 0..1).
 */
export function synthScorpionRattle(rate: number, seed: number, seconds = 2, size = 1): Float32Array {
  const random = generator(seed * 911 + 5), length = Math.floor(rate * seconds), out = new Float32Array(length);
  const scrape = band(rate, 3600 - size * 1200, 0.8), grit = band(rate, 6800, 0.6), body = band(rate, 900 - size * 300, 1.4);
  for (let index = 0; index < length; index++) {
    const t = index / rate, noise = random() * 2 - 1;
    if (t > 1.7) break;
    // Fast scratching modulation (about 22 per second) in three slow swells, one per swing of the tail.
    const swell = Math.max(0, Math.sin(t / 1.7 * Math.PI * 3)), scratch = 0.35 + 0.65 * Math.max(0, Math.sin(t * 140 + Math.sin(t * 17) * 2) * Math.sin(t * 61));
    const pop = random() < 0.0015 ? (random() * 2 - 1) * 2.5 : 0;
    out[index] = (scrape(noise) * 1.2 + grit(noise) * 0.9 + body(noise) * 0.6 + pop) * swell * scratch * Math.min(1, t / 0.03);
  }
  return normalise(out, 0.7 + 0.25 * size);
}

/** The ground squirrel's alarm: one or two sharp, piercing whistles. */
export function synthSuslikWhistle(rate: number, seed: number, seconds = 2): Float32Array {
  const random = generator(seed * 5381 + 11), length = Math.floor(rate * seconds), out = new Float32Array(length), base = 2900 + random() * 500;
  let phase = 0;
  const calls = [0.05, 0.5 + random() * 0.1];
  for (const start of calls) for (let n = 0; n < rate * 0.3; n++) {
    const i = Math.floor(start * rate) + n; if (i >= length) break;
    const t = n / rate, f = base * (0.9 + 0.35 * Math.min(1, t / 0.12) - 0.1 * t / 0.3) + Math.sin(t * 90) * 60;
    phase += f / rate;
    out[i] += (Math.sin(phase * 6.283) + 0.25 * Math.sin(phase * 12.566)) * Math.min(1, t / 0.02) * Math.exp(-Math.max(0, t - 0.12) * 14);
  }
  return normalise(out, 0.6);
}

/** A monitor lizard's hiss: a long, hoarse breath out. */
export function synthMonitorHiss(rate: number, seed: number, seconds = 2): Float32Array {
  const random = generator(seed * 2203 + 17), length = Math.floor(rate * seconds), out = new Float32Array(length), air = band(rate, 2100, 0.7), low = band(rate, 450, 1.2);
  for (let index = 0; index < length; index++) {
    const t = index / rate; if (t > 1.5) break;
    const noise = random() * 2 - 1, env = Math.min(1, t / 0.12) * Math.min(1, (1.5 - t) / 0.5) * (0.8 + 0.2 * Math.sin(t * 19));
    out[index] = (air(noise) * 1.4 + low(noise) * 0.7) * env;
  }
  return normalise(out, 0.7);
}

export const desertSynth: Record<DesertSound, (rate: number, seed: number, seconds: number) => Float32Array> = {
  'dromedary-groan': synthDromedaryGroan, 'bactrian-bleat': synthBactrianBleat, 'camel-calf': synthCamelCalf, 'camel-snort': synthCamelSnort, 'camel-drink': synthCamelDrink,
  'scorpion-rattle': (rate, seed, seconds) => synthScorpionRattle(rate, seed, seconds, 1), 'suslik-whistle': synthSuslikWhistle, 'monitor-hiss': synthMonitorHiss,
};
