/** Synthesised calls of the lakeside and forest-edge animals (herons, ducks, swans, otter, badger, game birds, osprey, kingfisher). Everything is built from additive harmonics shaped by formants, FM/AM roughness and filtered noise. Mono samples in -1..1. */
export type LakesideCall = 'heron-croak' | 'egret-croak' | 'mallard-quack' | 'mallard-duck-quack' | 'swan-hiss' | 'swan-trumpet' | 'cygnet-peep' | 'otter-chirp' | 'badger-growl' | 'partridge-call' | 'grouse-bubble' | 'grouse-hen-cluck' | 'osprey-whistle' | 'kingfisher-trill';
export const lakesideCalls: LakesideCall[] = ['heron-croak', 'egret-croak', 'mallard-quack', 'mallard-duck-quack', 'swan-hiss', 'swan-trumpet', 'cygnet-peep', 'otter-chirp', 'badger-growl', 'partridge-call', 'grouse-bubble', 'grouse-hen-cluck', 'osprey-whistle', 'kingfisher-trill'];

type Random = () => number;
function generator(seed: number): Random {
  let state = (Math.imul(Math.floor(seed) | 0, 2654435761) + 977) >>> 0 || 1;
  return () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
}

class Resonator {
  private x1 = 0; private x2 = 0; private y1 = 0; private y2 = 0;
  private readonly rate: number;
  constructor(rate: number) { this.rate = rate; }
  next(input: number, frequency: number, q: number): number {
    const omega = 2 * Math.PI * Math.min(frequency, this.rate * 0.45) / this.rate, alpha = Math.sin(omega) / (2 * q), a0 = 1 + alpha;
    const output = (alpha * input - alpha * this.x2 + 2 * Math.cos(omega) * this.y1 - (1 - alpha) * this.y2) / a0;
    this.x2 = this.x1; this.x1 = input; this.y2 = this.y1; this.y1 = output;
    return output;
  }
}

/** [centre Hz, width Hz, gain]. */
type Formant = [number, number, number];
interface Note {
  start: number; duration: number;
  /** Fundamental in Hz at position t (0..1) through the note. */
  pitch: (t: number) => number;
  formants?: Formant[];
  /** Number of harmonics and spectral tilt exponent. */
  harmonics?: number; tilt?: number;
  /** Amplitude modulation [Hz, depth 0..1] gives the rasp; vibrato/FM [Hz, depth in fractions of pitch]. */
  am?: [number, number]; fm?: [number, number];
  /** Formant-filtered noise mixed with the voice. */
  noise?: number;
  /** Peak level, attack and release in seconds. */
  level?: number; attack?: number; release?: number;
  /** Optional extra shaping of the envelope. */
  shape?: (t: number) => number;
}

function note(out: Float32Array, rate: number, random: Random, spec: Note): void {
  const first = Math.floor(spec.start * rate), count = Math.floor(spec.duration * rate);
  const formants = spec.formants ?? [], tilt = spec.tilt ?? 1, wanted = spec.harmonics ?? 20;
  const level = spec.level ?? 1, attack = spec.attack ?? 0.012, release = spec.release ?? 0.04;
  const resonators = formants.map(() => new Resonator(rate));
  let phase = 0, wobble = 0;
  for (let index = 0; index < count; index++) {
    const at = first + index; if (at < 0 || at >= out.length) continue;
    const t = index / count, seconds = index / rate;
    wobble += ((random() * 2 - 1) - wobble) * 0.02;
    let pitch = spec.pitch(t) * (1 + wobble * 0.04);
    if (spec.fm) pitch *= 1 + spec.fm[1] * Math.sin(2 * Math.PI * spec.fm[0] * seconds);
    phase += 2 * Math.PI * pitch / rate;
    const harmonics = Math.max(1, Math.min(wanted, Math.floor(rate * 0.45 / Math.max(pitch, 1))));
    let voiced = 0;
    for (let h = 1; h <= harmonics; h++) {
      const frequency = pitch * h;
      let weight = 1 / h ** tilt;
      if (formants.length) {
        let shaped = 0.04;
        for (const [centre, width, gain] of formants) shaped += gain * Math.exp(-(((frequency - centre) / width) ** 2));
        weight *= shaped;
      }
      voiced += Math.sin(phase * h) * weight;
    }
    let sample = voiced;
    if (spec.noise) {
      const white = random() * 2 - 1; let noisy = 0;
      formants.forEach(([centre, width, gain], k) => { noisy += resonators[k].next(white, centre, Math.max(1.2, centre / width)) * gain; });
      if (!formants.length) noisy = white;
      sample += noisy * spec.noise * 1.2;
    }
    if (spec.am) sample *= 1 - spec.am[1] * (0.5 + 0.5 * Math.sin(2 * Math.PI * spec.am[0] * seconds));
    const envelope = Math.min(1, seconds / attack, (count - 1 - index) / rate / release) * (spec.shape ? spec.shape(t) : 1);
    out[at] += sample * envelope * level;
  }
}

function finish(out: Float32Array, rate: number, peak = 0.85): Float32Array {
  let top = 1e-5; for (const value of out) top = Math.max(top, Math.abs(value));
  const fade = Math.max(1, Math.floor(rate * 0.04)), start = Math.max(1, Math.floor(rate * 0.004));
  for (let index = 0; index < out.length; index++) {
    const value = out[index] / top * peak * Math.min(1, index / start, (out.length - 1 - index) / fade);
    out[index] = Number.isFinite(value) ? value : 0;
  }
  return out;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function heron(rate: number, random: Random, out: Float32Array): void {
  // Harsh deep "fraaank": a falling, heavily rasped buzz with wide throat formants and a lot of noise.
  const base = 118 + random() * 22, start = 0.1 + random() * 0.05;
  for (let k = 0; k < 2; k++) {
    const gain = k ? 0.7 : 1, duration = 0.5 + random() * 0.1 - k * 0.1, at = start + k * 0.85;
    note(out, rate, random, { start: at, duration, level: gain, pitch: t => base * (1.25 - 0.45 * t ** 0.7), formants: [[620, 260, 1], [1450, 500, 1.1], [2700, 800, 0.6]], harmonics: 40, tilt: 0.6, am: [78 + random() * 10, 0.75], noise: 0.35, attack: 0.03, release: 0.12, shape: t => 0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, t * 1.4)) });
  }
}

function egret(rate: number, random: Random, out: Float32Array): void {
  // Lower, hoarser and more broken-up than the heron: a dry, gravelly "kraaw" repeated.
  const base = 76 + random() * 14, start = 0.08 + random() * 0.06;
  for (let k = 0; k < 3; k++) {
    note(out, rate, random, { start: start + k * 0.58, duration: 0.46 - k * 0.04, level: 1 - k * 0.2, pitch: t => base * (1.2 - 0.35 * t), formants: [[480, 200, 1], [1050, 400, 1], [2100, 700, 0.45]], harmonics: 50, tilt: 0.55, am: [58 + random() * 8, 0.85], noise: 0.5, attack: 0.04, release: 0.1, shape: t => Math.sin(Math.PI * Math.min(1, t * 1.25)) ** 0.6 });
  }
}

function drake(rate: number, random: Random, out: Float32Array): void {
  // A soft rasping "raeb raeb" with a thin whistle between.
  const base = 255 + random() * 30;
  [0.08, 0.38].forEach((at, k) => note(out, rate, random, { start: at + random() * 0.02, duration: 0.17, level: 0.8 - k * 0.1, pitch: t => base * (1.1 - 0.25 * t), formants: [[800, 300, 1], [2100, 600, 0.8]], harmonics: 24, tilt: 0.8, am: [95, 0.5], noise: 0.35, attack: 0.02, release: 0.06 }));
  const whistle = 2400 + random() * 300;
  note(out, rate, random, { start: 0.78, duration: 0.42, level: 0.45, pitch: t => whistle * (0.9 + 0.35 * Math.sin(Math.PI * t) ** 1.5), harmonics: 3, tilt: 2, attack: 0.08, release: 0.15 });
  note(out, rate, random, { start: 1.3, duration: 0.17, level: 0.6, pitch: t => base * (1.05 - 0.3 * t), formants: [[800, 300, 1], [2100, 600, 0.8]], harmonics: 24, tilt: 0.8, am: [95, 0.5], noise: 0.35, attack: 0.02, release: 0.08 });
}

function duck(rate: number, random: Random, out: Float32Array): void {
  // Loud nasal "quack-quack-quack-quack-quack", each lower and weaker.
  const base = 400 + random() * 60, count = 5;
  for (let k = 0; k < count; k++) {
    const drop = 1 - k * 0.055, duration = 0.2 + random() * 0.03;
    note(out, rate, random, { start: 0.05 + k * 0.31 + (random() - 0.5) * 0.02, duration, level: 1 - k * 0.12, pitch: t => base * drop * (1.12 - 0.3 * t), formants: [[1000, 350, 1], [2150, 500, 0.9], [3300, 700, 0.35]], harmonics: 25, tilt: 0.7, am: [110, 0.45], noise: 0.15, attack: 0.015, release: 0.07, shape: t => Math.exp(-t * 1.3) });
  }
}

function swanHiss(rate: number, random: Random, out: Float32Array): void {
  // A long breathy hiss with a throaty growl underneath, ending on a hoarse snort.
  const length = 1.3 + random() * 0.15;
  note(out, rate, random, { start: 0.05, duration: length, level: 1, pitch: () => 1, formants: [[3200, 1800, 1], [5600, 2200, 0.9], [1800, 900, 0.5]], harmonics: 1, tilt: 0, noise: 1, attack: 0.05, release: 0.2, shape: t => 0.7 + 0.3 * Math.sin(Math.PI * t * 3) ** 2 });
  note(out, rate, random, { start: 0.1, duration: length - 0.1, level: 0.5, pitch: t => 64 + 10 * Math.sin(t * 9), formants: [[180, 120, 1], [520, 260, 0.6]], harmonics: 16, tilt: 0.8, am: [26, 0.6], noise: 0.2, attack: 0.1, release: 0.2, shape: t => Math.sin(Math.PI * t) });
  note(out, rate, random, { start: 0.05 + length - 0.05, duration: 0.3, level: 0.9, pitch: t => 95 - 25 * t, formants: [[400, 250, 1], [1000, 500, 0.8]], harmonics: 24, tilt: 0.6, am: [55, 0.8], noise: 0.7, attack: 0.02, release: 0.1, shape: t => Math.exp(-t * 2.5) });
}

function swanTrumpet(rate: number, random: Random, out: Float32Array): void {
  // A nasal "honk-honk": bright, narrow resonances over a steady pitch with a slight bend.
  const base = 400 + random() * 60;
  [0.1, 0.78].forEach((at, k) => note(out, rate, random, { start: at, duration: 0.55 - k * 0.08, level: 1 - k * 0.1, pitch: t => base * (0.92 + 0.2 * Math.min(1, t * 5) - 0.18 * t), formants: [[1250, 250, 1], [2500, 400, 0.8], [3700, 500, 0.3]], harmonics: 30, tilt: 0.5, am: [60, 0.2], fm: [7, 0.012], noise: 0.08, attack: 0.04, release: 0.1 }));
}

function cygnet(rate: number, random: Random, out: Float32Array): void {
  // High thin whistly peeps, each rising, in bursts.
  const base = 2900 + random() * 400;
  for (let k = 0; k < 6; k++) note(out, rate, random, { start: 0.07 + k * 0.29 + (random() - 0.5) * 0.03, duration: 0.17, level: 1 - k * 0.07, pitch: t => base * (0.85 + 0.35 * t ** 0.7), harmonics: 3, tilt: 1.8, fm: [34, 0.025], noise: 0.04, attack: 0.02, release: 0.06 });
}

function otter(rate: number, random: Random, out: Float32Array): void {
  // A short, rising "hweep" whistle with breath, then a quick twittering trill.
  const base = 1700 + random() * 300;
  note(out, rate, random, { start: 0.1, duration: 0.3, level: 1, pitch: t => base * (1 + 1.2 * t ** 1.3), formants: [[2600, 1800, 1]], harmonics: 4, tilt: 1.5, noise: 0.07, attack: 0.04, release: 0.07 });
  note(out, rate, random, { start: 0.55, duration: 0.45, level: 0.7, pitch: t => base * (1.6 + 0.3 * Math.sin(t * 7)), harmonics: 3, tilt: 1.6, fm: [32, 0.14], noise: 0.04, attack: 0.03, release: 0.1, shape: t => 1 - 0.5 * t });
}

function badger(rate: number, random: Random, out: Float32Array): void {
  // A low gruff snarl-growl, then a short purr-bark.
  const base = 58 + random() * 10;
  note(out, rate, random, { start: 0.05, duration: 1.15, level: 1, pitch: t => base * (1 + 0.25 * Math.sin(t * 5) + 0.15 * t), formants: [[220, 120, 1], [520, 250, 0.9], [1000, 400, 0.4]], harmonics: 28, tilt: 1.1, am: [27 + random() * 5, 0.7], noise: 0.35, attack: 0.1, release: 0.2, shape: t => 0.6 + 0.4 * Math.sin(Math.PI * Math.min(1, t * 1.2)) });
  note(out, rate, random, { start: 1.3, duration: 0.2, level: 0.95, pitch: t => 150 * (1.2 - 0.5 * t), formants: [[350, 200, 1], [800, 300, 0.9]], harmonics: 20, tilt: 1.0, am: [40, 0.55], noise: 0.4, attack: 0.01, release: 0.08, shape: t => Math.exp(-t * 2) });
}

function partridge(rate: number, random: Random, out: Float32Array): void {
  // The grating "ke-rrick": a short low syllable then a harsh, rising, rasping one, repeated.
  const base = 1250 + random() * 150;
  for (let k = 0; k < 3; k++) {
    const at = 0.06 + k * 0.62 + (random() - 0.5) * 0.03;
    note(out, rate, random, { start: at, duration: 0.1, level: 0.6, pitch: t => base * (0.85 + 0.1 * t), formants: [[2200, 700, 1], [3500, 800, 0.6]], harmonics: 14, tilt: 0.7, am: [140, 0.6], noise: 0.25, attack: 0.01, release: 0.04 });
    note(out, rate, random, { start: at + 0.13, duration: 0.27, level: 1, pitch: t => base * (0.95 + 0.55 * t ** 0.8), formants: [[2400, 800, 1], [3800, 900, 0.7]], harmonics: 14, tilt: 0.6, am: [190, 0.7], noise: 0.35, attack: 0.012, release: 0.06, shape: t => 0.6 + 0.4 * Math.sin(Math.PI * Math.min(1, t * 1.8)) });
  }
}

function grouse(rate: number, random: Random, out: Float32Array): void {
  // The lek's rolling, bubbling "roo-koo": a dove-like coo wobbled by fast FM and AM for a wet gurgle.
  const base = 430 + random() * 50;
  [0.08, 1.0].forEach((at, k) => {
    note(out, rate, random, { start: at, duration: 0.78, level: 1 - k * 0.1, pitch: t => base * (0.85 + 0.3 * Math.min(1, t * 3) - 0.1 * t), formants: [[550, 220, 1], [1100, 350, 0.7], [1900, 500, 0.2]], harmonics: 14, tilt: 1.0, am: [16 + random() * 3, 0.75], fm: [17, 0.07], noise: 0.07, attack: 0.08, release: 0.12, shape: t => Math.sin(Math.PI * t) ** 0.5 });
  });
}

function hen(rate: number, random: Random, out: Float32Array): void {
  // A short chuckling "kok-kok-kok".
  const base = 620 + random() * 80, count = 4 + Math.floor(random() * 2);
  for (let k = 0; k < count; k++) note(out, rate, random, { start: 0.1 + k * 0.17 + (random() - 0.5) * 0.015, duration: 0.09, level: 1 - k * 0.1, pitch: t => base * (1.1 - 0.3 * t), formants: [[900, 300, 1], [1800, 500, 0.7]], harmonics: 18, tilt: 0.8, noise: 0.15, attack: 0.008, release: 0.04, shape: t => Math.exp(-t * 2.2) });
}

function osprey(rate: number, random: Random, out: Float32Array): void {
  // A series of loud, clear, fluty "pyew" whistles, each falling, fading.
  const base = 2900 + random() * 300, count = 5;
  for (let k = 0; k < count; k++) note(out, rate, random, { start: 0.06 + k * 0.33 + (random() - 0.5) * 0.015, duration: 0.27, level: 1 - k * 0.1, pitch: t => base * (1.08 - 0.48 * t ** 0.8) * (1 - k * 0.02), harmonics: 3, tilt: 2.2, fm: [6, 0.008], noise: 0.025, attack: 0.025, release: 0.1, shape: t => 1 - 0.3 * t });
}

function kingfisher(rate: number, random: Random, out: Float32Array): void {
  // A piercing, very high "chee-keee": two sharp rising whistles, repeated as a short double.
  const base = 5200 + random() * 500;
  for (let k = 0; k < 2; k++) {
    const at = 0.1 + k * 0.7 + (random() - 0.5) * 0.02;
    note(out, rate, random, { start: at, duration: 0.09, level: 0.8, pitch: t => base * (0.95 + 0.12 * t), harmonics: 2, tilt: 2.5, noise: 0.02, attack: 0.008, release: 0.03 });
    note(out, rate, random, { start: at + 0.17, duration: 0.25, level: 1 - k * 0.1, pitch: t => base * (0.92 + 0.3 * t ** 0.6), harmonics: 2, tilt: 2.5, fm: [60, 0.01], noise: 0.02, attack: 0.012, release: 0.08, shape: t => 1 - 0.4 * t });
  }
}

const builders: Record<LakesideCall, (rate: number, random: Random, out: Float32Array) => void> = {
  'heron-croak': heron, 'egret-croak': egret, 'mallard-quack': drake, 'mallard-duck-quack': duck, 'swan-hiss': swanHiss, 'swan-trumpet': swanTrumpet,
  'cygnet-peep': cygnet, 'otter-chirp': otter, 'badger-growl': badger, 'partridge-call': partridge, 'grouse-bubble': grouse, 'grouse-hen-cluck': hen,
  'osprey-whistle': osprey, 'kingfisher-trill': kingfisher,
};

/** Synthesises one call into a mono buffer of round(rate*seconds) samples, deterministic for a given seed. */
export function synthLakesideCall(call: LakesideCall, rate: number, seed: number, seconds: number): Float32Array {
  const out = new Float32Array(Math.max(0, Math.round(rate * seconds)));
  if (!out.length) return out;
  builders[call](rate, generator(seed * 31 + call.length * 7 + 3), out);
  return finish(out, rate, 0.85);
}
