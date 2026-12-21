import { savannaVoiceProxy } from './savanna-kinds';
import { animalCallDuration, animalCallInterval, isBird, isFox } from './wildlife';
import type { AnimalKind } from './wildlife';
import { synthEagleSound } from './eagle-voice';
import type { EagleSound } from './eagle-voice';
import { synthHedgehogHuff } from './hedgehog-voice';
import { synthHippoRoar } from './hippo-voice';
import { synthSnakeHiss, synthTailSlap, synthTortoiseCall, synthTurtleCall } from './turtle-voice';
import { synthFrogCall } from './frog-voice';
import { synthLakesideCall } from './lakeside-voice';
import type { LakesideCall } from './lakeside-voice';
import { synthBabble, synthFallNoise, riverBabble, brookBabble } from './water-voice';
import type { WaterLevels } from './water-voice';
import { synthArgaliBleat, synthLynxHiss, synthSnowLeopardGrowl } from './highland-voice';
import type { HighlandSound } from './highland-voice';
import { desertSynth, synthMonitorHiss, synthSuslikWhistle } from './desert-voice';
import type { DesertSound } from './desert-voice';
import { ambientVoices } from './ambience';
import type { Regions } from './ambience';

export const animalRecordings = {
  saiga: '/assets/audio/saiga.mp3',
  'saiga-calf': '/assets/audio/saiga-calf.mp3',
  'little-suslik': '/assets/audio/steppe-suslik.mp3',
  'steppe-marmot': '/assets/audio/steppe-suslik.mp3',
  bustard: '/assets/audio/bustard.mp3',
  hare: '/assets/audio/hare.mp3',
  'red-deer': '/assets/audio/red-deer.ogg',
  elk: '/assets/audio/elk.ogg',
  'elk-calf': '/assets/audio/elk.ogg',
  'roe-deer': '/assets/audio/roe-deer.ogg',
  'wild-boar': '/assets/audio/wild-boar.mp3',
  rodent: '/assets/audio/rodent.mp3',
  bear: '/assets/audio/bear.mp3',
  wolf: '/assets/audio/wolf.ogg',
  'red-fox': '/assets/audio/fox.ogg',
  'dark-fox': '/assets/audio/fox.ogg',
  blackbird: '/assets/audio/blackbird.ogg',
  robin: '/assets/audio/robin.mp3',
  'great-tit': '/assets/audio/great-tit.ogg',
  jay: '/assets/audio/jay.mp3',
  woodpecker: '/assets/audio/woodpecker.mp3',
  squirrel: '/assets/audio/squirrel.mp3',
  // Real savanna recordings; other savanna kinds fall back to `savannaVoiceProxy`.
  elephant: '/assets/audio/savanna-elephant.mp3',
  hyena: '/assets/audio/savanna-hyena.mp3',
  baboon: '/assets/audio/savanna-baboon.mp3',
  impala: '/assets/audio/savanna-impala.mp3',
};

/** Up to `count` distinct, non-overlapping loud windows of one recording, so repeated calls differ. */
export function extractAnimalCalls(context: BaseAudioContext, recording: AudioBuffer, count = 4): AudioBuffer[] {
  const clips: AudioBuffer[] = [];
  const exclude: number[] = [];
  for (let index = 0; index < count; index++) {
    const clip = extractAnimalCall(context, recording, exclude);
    if (!clip) break;
    clips.push(clip.buffer); exclude.push(clip.start);
  }
  return clips.length ? clips : [extractAnimalCall(context, recording, [])!.buffer];
}

export function extractAnimalCall(context: BaseAudioContext, recording: AudioBuffer): AudioBuffer;
export function extractAnimalCall(context: BaseAudioContext, recording: AudioBuffer, exclude: number[]): { buffer: AudioBuffer; start: number } | null;
export function extractAnimalCall(context: BaseAudioContext, recording: AudioBuffer, exclude?: number[]): AudioBuffer | { buffer: AudioBuffer; start: number } | null {
  const blockSize = 512;
  const blocks = Math.ceil(recording.length / blockSize);
  const energy = new Float64Array(blocks + 1);
  for (let block = 0; block < blocks; block++) {
    energy[block + 1] = energy[block];
    for (let channel = 0; channel < recording.numberOfChannels; channel++) {
      const samples = recording.getChannelData(channel);
      for (let index = block * blockSize; index < Math.min(samples.length, (block + 1) * blockSize); index += 16) energy[block + 1] += samples[index] ** 2;
    }
  }
  const windowBlocks = Math.min(blocks, Math.ceil(recording.sampleRate * animalCallDuration / blockSize));
  let bestBlock = 0, bestEnergy = -1;
  let found = false;
  for (let block = 0; block <= blocks - windowBlocks; block++) {
    if (exclude?.some(taken => Math.abs(taken - block * blockSize) < recording.sampleRate * animalCallDuration * 0.75)) continue;
    found = true;
    const level = energy[block + windowBlocks] - energy[block];
    if (level > bestEnergy) { bestEnergy = level; bestBlock = block; }
  }
  if (exclude && !found) return null;
  const start = bestBlock * blockSize;
  const length = Math.min(recording.length - start, Math.floor(recording.sampleRate * animalCallDuration));
  const clip = context.createBuffer(recording.numberOfChannels, length, recording.sampleRate);
  let peak = 0.00001;
  for (let channel = 0; channel < recording.numberOfChannels; channel++) {
    const samples = recording.getChannelData(channel);
    for (let index = 0; index < length; index++) peak = Math.max(peak, Math.abs(samples[start + index]));
  }
  for (let channel = 0; channel < recording.numberOfChannels; channel++) {
    const source = recording.getChannelData(channel), target = clip.getChannelData(channel);
    for (let index = 0; index < length; index++) target[index] = source[start + index] * 0.85 / peak * Math.min(1, index / (recording.sampleRate * 0.02), (length - 1 - index) / (recording.sampleRate * 0.035));
  }
  return exclude ? { buffer: clip, start } : clip;
}

export class ForestAudio {
  enabled = true;
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private animalMaster: GainNode | null = null;
  private animalBuffers = new Map<AnimalKind, Promise<AudioBuffer[] | null>>();
  private animalSources = new Set<AudioBufferSourceNode>();
  private audioEpoch = 0;
  private playing = false;
  private waterMaster: GainNode | null = null;
  /** The ambient bed: wind that gusts and changes with the country, leaves, dry grass and reeds, and waves lapping the shore. */
  private bed: { wind: GainNode; windFilter: BiquadFilterNode; whistle: GainNode; whistleFilter: BiquadFilterNode; leaves: GainNode; grass: GainNode; grassFilter: BiquadFilterNode; lap: GainNode } | null = null;
  private nextAmbient = new Map<string, number>();
  private water: {
    river: GainNode; brook: GainNode; noise: AudioBuffer;
    falls: { gain: GainNode; pan: StereoPannerNode; filter: BiquadFilterNode; rumble: GainNode; rumbleFilter: BiquadFilterNode }[];
  } | null = null;

  resume(): void {
    if (!this.enabled) return;
    if (!this.context) this.initialize();
    this.playing = true;
    void this.context!.resume();
    this.master!.gain.setTargetAtTime(0.20, this.context!.currentTime, 0.4);
    this.animalMaster!.gain.setTargetAtTime(0.8, this.context!.currentTime, 0.03);
    this.waterMaster?.gain.setTargetAtTime(0.5, this.context!.currentTime, 0.4);
  }

  /** Safari suspends or "interrupts" a context on its own (a tab switch, a device change, an unlock that did not take): wake it on any gesture. */
  nudge(): void {
    if (!this.enabled || !this.playing || !this.context || this.context.state === 'running') return;
    void this.context.resume().catch(() => undefined);
  }

  pause(): void {
    this.playing = false;
    this.audioEpoch++;
    for (const source of this.animalSources) source.stop();
    this.animalSources.clear();
    if (this.context && this.master) this.master.gain.setTargetAtTime(0, this.context.currentTime, 0.1);
    if (this.context && this.animalMaster) this.animalMaster.gain.setTargetAtTime(0, this.context.currentTime, 0.03);
    if (this.context && this.waterMaster) this.waterMaster.gain.setTargetAtTime(0, this.context.currentTime, 0.1);
  }

  async preloadAnimalCalls(): Promise<void> {
    if (!this.animalBuffers.size) {
      const context = new OfflineAudioContext(2, 1, 44100);
      for (const [kind, url] of Object.entries(animalRecordings)) {
        this.animalBuffers.set(kind as AnimalKind, fetch(url).then(response => {
          if (!response.ok) throw new Error(`Animal recording ${response.status}: ${url}`);
          return response.arrayBuffer();
        }).then(bytes => context.decodeAudioData(bytes)).then(buffer => extractAnimalCalls(context, buffer)).catch(error => {
          console.warn('Animal recording unavailable', error); return null;
        }));
      }
    }
    // Piglets squeal with the boar recording, played higher.
    if (!this.animalBuffers.has('boar-piglet') && this.animalBuffers.has('wild-boar')) this.animalBuffers.set('boar-piglet', this.animalBuffers.get('wild-boar')!);
    if (!this.animalBuffers.has('tortoise')) {
      // No recordings are bundled for the shelled animals: their voices are synthesised once here.
      const context = new OfflineAudioContext(1, 1, 44100), clips = (synth: (rate: number, seed: number, seconds: number) => Float32Array) => [1, 2, 3, 4].map(seed => {
        const samples = synth(44100, seed, animalCallDuration), buffer = context.createBuffer(1, samples.length, 44100); buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0); return buffer;
      });
      this.animalBuffers.set('tortoise', Promise.resolve(clips(synthTortoiseCall)));
      this.animalBuffers.set('hedgehog', Promise.resolve(clips(synthHedgehogHuff)));
      this.animalBuffers.set('hedgehog-juvenile', this.animalBuffers.get('hedgehog')!);
      this.animalBuffers.set('pond-turtle', Promise.resolve(clips(synthTurtleCall)));
      this.animalBuffers.set('beaver', Promise.resolve(clips(synthTailSlap)));
      this.animalBuffers.set('frog', Promise.resolve(clips(synthFrogCall)));
      this.animalBuffers.set('grass-snake', Promise.resolve(clips((rate, seed, seconds) => synthSnakeHiss(rate, seed, seconds, 1))));
      this.animalBuffers.set('smooth-snake', Promise.resolve(clips((rate, seed, seconds) => synthSnakeHiss(rate, seed, seconds, 0))));
      this.animalBuffers.set('adder', Promise.resolve(clips((rate, seed, seconds) => synthSnakeHiss(rate, seed, seconds, 2))));
      const lakeside: [AnimalKind, LakesideCall][] = [['grey-heron', 'heron-croak'], ['great-egret', 'egret-croak'], ['mallard-drake', 'mallard-quack'], ['mallard-duck', 'mallard-duck-quack'], ['mute-swan', 'swan-hiss'], ['swan-cygnet', 'cygnet-peep'], ['otter', 'otter-chirp'], ['badger', 'badger-growl'], ['partridge', 'partridge-call'], ['black-grouse', 'grouse-bubble'], ['black-grouse-hen', 'grouse-hen-cluck'], ['osprey', 'osprey-whistle'], ['kingfisher', 'kingfisher-trill']];
      for (const [kind, call] of lakeside) this.animalBuffers.set(kind, Promise.resolve(clips((rate, seed, seconds) => synthLakesideCall(call, rate, seed, seconds))));
      // Desert snakes: each has its own hiss; the cobra's is long and deep, the sand viper's a sizzling rasp of rubbed scales.
      for (const [kind, variant] of [['whip-snake', 1], ['sand-boa', 0], ['cobra', 3], ['sand-viper', 4], ['halys', 2]] as const) this.animalBuffers.set(kind, Promise.resolve(clips((rate, seed, seconds) => synthSnakeHiss(rate, seed, seconds, variant))));
      this.animalBuffers.set('monitor', Promise.resolve(clips(synthMonitorHiss)));
      this.animalBuffers.set('agama', this.animalBuffers.get('monitor')!);
      this.animalBuffers.set('tarantula', this.animalBuffers.get('monitor')!);
      this.animalBuffers.set('suslik', Promise.resolve(clips(synthSuslikWhistle)));
      this.animalBuffers.set('hippo', Promise.resolve(clips((rate, seed, seconds) => synthHippoRoar(rate, seed, seconds))));
      this.animalBuffers.set('hippo-calf', Promise.resolve(clips((rate, seed, seconds) => synthHippoRoar(rate, seed, seconds, true))));
      for (const [kind, sound] of [['bactrian-camel', 'bactrian-bleat'], ['bactrian-calf', 'camel-calf'], ['dromedary', 'dromedary-groan'], ['dromedary-calf', 'camel-calf'], ['scorpion-large', 'scorpion-rattle'], ['scorpion', 'scorpion-rattle'], ['scorpion-small', 'scorpion-rattle']] as const) this.animalBuffers.set(kind, Promise.resolve(clips(desertSynth[sound])));
    }
    for (const [kind, proxy] of Object.entries(savannaVoiceProxy)) if (!this.animalBuffers.has(kind as AnimalKind) && this.animalBuffers.has(proxy as AnimalKind)) this.animalBuffers.set(kind as AnimalKind, this.animalBuffers.get(proxy as AnimalKind)!);
    await Promise.all(this.animalBuffers.values());
  }

  private initialize(): void {
    this.context = new AudioContext();
    this.context.addEventListener('statechange', () => this.nudge());
    this.master = this.context.createGain();
    this.master.gain.value = 0;
    this.master.connect(this.context.destination);
    this.animalMaster = this.context.createGain();
    this.animalMaster.gain.value = 0;
    const limiter = this.context.createDynamicsCompressor();
    limiter.threshold.value = -8; limiter.knee.value = 8; limiter.ratio.value = 8;
    this.animalMaster.connect(limiter).connect(this.context.destination);
    void this.preloadAnimalCalls();
    const buffer = this.context.createBuffer(1, this.context.sampleRate * 4, this.context.sampleRate);
    const channel = buffer.getChannelData(0);
    let previous = 0;
    for (let index = 0; index < channel.length; index++) {
      previous = (previous + (Math.random() * 2 - 1) * 0.025) / 1.025;
      channel[index] = previous * 4;
    }
    const wind = this.context.createBufferSource();
    wind.buffer = buffer;
    wind.loop = true;
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 650;
    const windGain = this.context.createGain(); windGain.gain.value = 0.7;
    wind.connect(filter).connect(windGain).connect(this.master);
    wind.start();
    this.buildBed(windGain, filter);
    this.buildWater();
  }

  /** Layers of filtered noise for the ambient bed; `setAmbience` shapes them from where the walker stands. */
  private buildBed(wind: GainNode, windFilter: BiquadFilterNode): void {
    const context = this.context!, rate = context.sampleRate, length = rate * 6;
    const white = context.createBuffer(1, length, rate), data = white.getChannelData(0);
    for (let index = 0; index < length; index++) data[index] = Math.random() * 2 - 1;
    const layer = (type: BiquadFilterType, frequency: number, q: number, extra?: (source: AudioNode) => AudioNode) => {
      const source = context.createBufferSource(); source.buffer = white; source.loop = true; source.loopStart = 0; source.loopEnd = 6;
      source.playbackRate.value = 0.9 + Math.random() * 0.2;
      const filter = context.createBiquadFilter(); filter.type = type; filter.frequency.value = frequency; filter.Q.value = q;
      const gain = context.createGain(); gain.gain.value = 0;
      source.connect(filter); (extra ? extra(filter) : filter).connect(gain).connect(this.master!); source.start();
      return { gain, filter };
    };
    // Wind in the leaves: a broad hush of high noise, swelling with each gust.
    const leaves = layer('bandpass', 3200, 0.45, node => { const high = context.createBiquadFilter(); high.type = 'highpass'; high.frequency.value = 1500; node.connect(high); return high; });
    // Dry stems: grass, reeds, thorn scrub and sand hiss.
    const grass = layer('bandpass', 4200, 0.9);
    // Wind whistling over rock, dunes and ridges.
    const whistle = layer('bandpass', 900, 9);
    // Small waves washing the shore: a soft low wash that swells and fades.
    const lap = layer('lowpass', 750, 0.7);
    this.bed = { wind, windFilter, whistle: whistle.gain, whistleFilter: whistle.filter, leaves: leaves.gain, grass: grass.gain, grassFilter: grass.filter, lap: lap.gain };
  }

  /** Sets the wind, leaves, grass and lapping water for the country the walker is in, and now and then lets a distant animal be heard there. */
  setAmbience(regions: Regions, seconds: number): void {
    if (!this.enabled || !this.playing || !this.context || !this.bed) return;
    const now = this.context.currentTime, bed = this.bed, t = seconds;
    // Gusts: two slow waves multiplied, so the wind rises and drops unevenly.
    const gust = 0.55 + 0.45 * Math.sin(t * 0.31) * Math.sin(t * 0.173 + 1.3) + 0.2 * Math.sin(t * 0.9);
    const exposed = regions.steppe * 0.55 + regions.desert * 0.5 + regions.mountain * 0.35 + regions.alpine * 0.8 + regions.lake * 0.25 + regions.savanna * 0.3;
    bed.wind.gain.setTargetAtTime((0.35 + exposed + regions.forest * 0.1) * (0.55 + gust * 0.7), now, 0.4);
    bed.windFilter.frequency.setTargetAtTime(550 + 450 * Math.min(1, regions.desert + regions.alpine + regions.steppe * 0.6) + 250 * gust, now, 0.5);
    bed.whistle.gain.setTargetAtTime((regions.alpine * 0.05 + regions.desert * 0.025 + regions.mountain * 0.012) * Math.max(0, gust - 0.2), now, 0.5);
    bed.whistleFilter.frequency.setTargetAtTime(700 + 500 * gust + 200 * Math.sin(t * 0.7), now, 0.3);
    bed.leaves.gain.setTargetAtTime((regions.forest * 0.07 + regions.bog * 0.015) * (0.25 + gust * 0.9), now, 0.35);
    bed.grass.gain.setTargetAtTime((regions.steppe * 0.045 + regions.savanna * 0.04 + regions.desert * 0.02 + regions.shore * 0.03 + regions.bog * 0.02) * (0.25 + gust), now, 0.35);
    bed.grassFilter.frequency.setTargetAtTime(regions.desert > regions.steppe ? 2600 : 4200, now, 1);
    // Waves arrive in sets: a slow swell with a faster ripple on it.
    bed.lap.gain.setTargetAtTime(regions.shore * 0.11 * (0.3 + 0.7 * Math.max(0, Math.sin(t * 0.9) * 0.6 + Math.sin(t * 0.37 + 2) * 0.4 + 0.3)), now, 0.15);
    this.ambientAnimals(regions, now);
  }

  /** Distant birds and animals, drawn only from those that live where the walker is. */
  private ambientAnimals(regions: Regions, now: number): void {
    for (const key of Object.keys(ambientVoices) as (keyof typeof ambientVoices)[]) {
      const weight = key === 'alpine' ? regions.alpine : key === 'mountain' ? regions.mountain * (1 - regions.alpine * 0.7) : regions[key];
      if (weight < 0.3) continue;
      const due = this.nextAmbient.get(key);
      const info = ambientVoices[key];
      if (due === undefined) { this.nextAmbient.set(key, now + 1 + Math.random() * info.every); continue; }
      if (now < due) continue;
      this.nextAmbient.set(key, now + info.every * (0.5 + Math.random() * 1.2) / Math.max(0.5, weight));
      const voice = info.voices[Math.floor(Math.random() * info.voices.length)], distance = 24 + Math.random() * 34;
      if (voice.kind === 'call') this.animalCry(voice.animal as AnimalKind, distance, 1, 0.8);
      else if (voice.kind === 'desert') this.desertSound(voice.sound, 30 + Math.random() * 40, 1, 0.8);
      else if (voice.kind === 'highland') this.highlandSound(voice.sound, 28 + Math.random() * 30);
      else this.eagleSound('eagle-cry', 50 + Math.random() * 70, 0.7);
    }
  }

  /** Looping running water: a river babble, a brook babble and the fall hiss that each waterfall shapes for itself. */
  private buildWater(): void {
    const context = this.context!, rate = context.sampleRate;
    const loop = (samples: Float32Array): AudioBuffer => { const buffer = context.createBuffer(1, samples.length, rate); buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0); return buffer; };
    const master = context.createGain(); master.gain.value = 0; master.connect(context.destination); this.waterMaster = master;
    const layer = (buffer: AudioBuffer, offset: number): GainNode => {
      const source = context.createBufferSource(); source.buffer = buffer; source.loop = true;
      const gain = context.createGain(); gain.gain.value = 0;
      source.connect(gain).connect(master); source.start(0, offset);
      return gain;
    };
    this.water = { river: layer(loop(synthBabble(rate, 11, 7, riverBabble)), 0), brook: layer(loop(synthBabble(rate, 23, 6, brookBabble)), 1.3), noise: loop(synthFallNoise(rate, 37, 6)), falls: [] };
    if (this.playing) master.gain.setTargetAtTime(0.5, context.currentTime, 0.4);
  }

  private addFall(): void {
    const context = this.context!, water = this.water!, index = water.falls.length;
    const source = context.createBufferSource(); source.buffer = water.noise; source.loop = true;
    const filter = context.createBiquadFilter(); filter.type = 'lowpass';
    const high = context.createBiquadFilter(); high.type = 'highpass'; high.frequency.value = 160;
    const gain = context.createGain(); gain.gain.value = 0;
    const pan = context.createStereoPanner();
    source.connect(high).connect(filter).connect(gain).connect(pan).connect(this.waterMaster!);
    // A separate low rumble that only a big fall has.
    const rumbleFilter = context.createBiquadFilter(); rumbleFilter.type = 'lowpass'; rumbleFilter.frequency.value = 220;
    const rumble = context.createGain(); rumble.gain.value = 0;
    source.connect(rumbleFilter).connect(rumble).connect(pan);
    source.start(0, (index * 1.7) % 5);
    water.falls.push({ gain, pan, filter, rumble, rumbleFilter });
  }

  /** Sets how loud the river, the brooks and each waterfall are, from where the walker stands. */
  setWater(levels: WaterLevels): void {
    if (!this.enabled || !this.context || !this.water) return;
    const now = this.context.currentTime, water = this.water;
    water.river.gain.setTargetAtTime(levels.river * 0.7, now, 0.2);
    water.brook.gain.setTargetAtTime(levels.brook * 0.55, now, 0.2);
    while (water.falls.length < levels.falls.length) this.addFall();
    levels.falls.forEach((level, index) => {
      const fall = water.falls[index];
      // Tone: a big fall roars through a low-passed band; a small one is a bright patter.
      fall.filter.frequency.setTargetAtTime(700 + level.tone * 4200, now, 0.3);
      fall.gain.gain.setTargetAtTime(level.gain * (0.35 + level.power * 0.65) * 1.1, now, 0.2);
      fall.rumble.gain.setTargetAtTime(level.gain * level.power ** 2 * 1.5, now, 0.2);
      fall.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, level.pan)), now, 0.1);
    });
  }

  /** Picking the binoculars up (cloth and a plastic knock) or putting them down. */
  binocularsRaise(up: boolean): void {
    if (!this.enabled) return;
    if (!this.context) this.initialize();
    this.noise(0.30, up ? 900 : 700, 0.32);
    this.click(up ? 0.09 : 0.06, up ? 1900 : 1500, 0.28);
  }
  /** The focus wheel: a short dry tick. */
  binocularsFocus(): void { if (this.enabled && this.context) this.click(0.012, 3300, 0.2); }
  /** Quiet, slow breathing while looking through the binoculars. */
  setBinocularBreath(on: boolean): void {
    if (!this.context || !this.master) return;
    const now = this.context.currentTime;
    if (!on) { if (this.breath) { this.breath.gain.gain.setTargetAtTime(0, now, 0.2); const old = this.breath; this.breath = null; setTimeout(() => { try { old.source.stop(); old.lfo.stop(); } catch { /* already stopped */ } old.gain.disconnect(); }, 1200); } return; }
    if (!this.enabled || this.breath) return;
    const length = this.context.sampleRate * 2, buffer = this.context.createBuffer(1, length, this.context.sampleRate), data = buffer.getChannelData(0);
    for (let index = 0; index < length; index++) data[index] = Math.random() * 2 - 1;
    const source = this.context.createBufferSource(); source.buffer = buffer; source.loop = true;
    const filter = this.context.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = 650; filter.Q.value = 0.6;
    const gain = this.context.createGain(); gain.gain.value = 0.13;
    const out = this.context.createGain(); out.gain.value = 0; out.gain.setTargetAtTime(1, now, 0.4);
    // One breath in and out about every 4.2 s: the level swells and sinks with a slow oscillator.
    const lfo = this.context.createOscillator(), depth = this.context.createGain(); lfo.frequency.value = 0.24; depth.gain.value = 0.11;
    lfo.connect(depth).connect(gain.gain);
    source.connect(filter).connect(gain).connect(out).connect(this.master);
    source.start(); lfo.start();
    this.breath = { source, lfo, gain: out };
  }
  private breath: { source: AudioBufferSourceNode; lfo: OscillatorNode; gain: GainNode } | null = null;
  /** A very short click: a burst of high-passed noise. */
  private click(duration: number, frequency: number, volume: number): void {
    if (!this.context || !this.master) return;
    const length = Math.max(1, Math.floor(this.context.sampleRate * duration)), buffer = this.context.createBuffer(1, length, this.context.sampleRate), data = buffer.getChannelData(0);
    for (let index = 0; index < length; index++) data[index] = (Math.random() * 2 - 1) * (1 - index / length) ** 3;
    const source = this.context.createBufferSource(); source.buffer = buffer;
    const filter = this.context.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = frequency; filter.Q.value = 1.2;
    const gain = this.context.createGain(); gain.gain.value = volume;
    source.connect(filter).connect(gain).connect(this.master); source.start();
  }

  footstep(): void { this.noise(0.12, 380, 0.6); }
  rustle(): void { this.noise(0.24, 1400, 0.28); }
  /** Fish leaping: a short wet burst that fades with distance from the walker. */
  splash(distance: number, strength: number): void {
    const volume = Math.min(0.5, 0.9 * strength / (1 + distance * 0.35));
    if (volume > 0.01) { this.noise(0.35, 2600, volume); this.noise(0.18, 900, volume * 0.6); }
  }

  collection(edible: boolean): void {
    if (!this.enabled) return;
    if (!this.context) this.initialize();
    const context = this.context!; void context.resume();
    const notes = edible ? [523.25, 659.25, 783.99, 1046.5] : [330, 233, 164, 110];
    for (const [index, frequency] of notes.entries()) {
      const start = context.currentTime + index * (edible ? 0.12 : 0.20);
      const tone = context.createOscillator(), gain = context.createGain();
      tone.type = edible ? 'sine' : 'triangle'; tone.frequency.value = frequency;
      gain.gain.setValueAtTime(0, start); gain.gain.linearRampToValueAtTime(edible ? 0.11 : 0.14, start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, start + (edible ? 0.38 : 0.55));
      tone.connect(gain).connect(context.destination); tone.start(start); tone.stop(start + 0.6);
      tone.onended = () => gain.disconnect();
    }
  }

  animalCry(kind: AnimalKind, distance: number, repeats = 1, volume = 1): void {
    if (!this.enabled || !this.playing || distance > 60) return;
    const epoch = this.audioEpoch;
    void this.animalBuffers.get(kind)?.then(clips => {
      if (!clips || !this.enabled || !this.playing || epoch !== this.audioEpoch) return;
      const context = this.context!;
      const start = context.currentTime + (repeats > 1 ? 0.03 : 0);
      for (let call = 0; call < repeats; call++) {
        const source = context.createBufferSource(), gain = context.createGain();
        source.buffer = clips[Math.floor(Math.random() * clips.length)];
        source.playbackRate.value = (0.94 + Math.random() * 0.12) * (kind === 'frog' ? 0.9 + Math.random() * 0.22 : 1) * (kind === 'boar-piglet' ? 1.75 : kind === 'elk-calf' ? 1.55 : kind === 'hedgehog-juvenile' ? 1.4 : 1);
        gain.gain.value = (0.8 + Math.random() * 0.4) * (kind === 'bear' || kind === 'wolf' || kind === 'hippo' ? 1.3 : isFox(kind) ? 1.25 : kind === 'squirrel' ? Math.max(0.8, 1.15 - distance / 150) : isBird(kind) ? Math.max(0.12, 0.5 * (1 - distance / 75)) : kind === 'hedgehog' || kind === 'hedgehog-juvenile' ? Math.max(0.3, 1.1 - distance / 14) : kind === 'frog' ? 0.5 * volume * Math.max(0.1, 1 - distance / 55) : Math.max(0.55, 1 - distance / 90));
        source.connect(gain).connect(this.animalMaster!);
        this.animalSources.add(source);
        source.onended = () => { this.animalSources.delete(source); source.disconnect(); gain.disconnect(); };
        source.start(start + call * animalCallInterval);
      }
    });
  }

  private eagleBuffers = new Map<EagleSound, AudioBuffer[]>();
  /** The eagles' hunt: their cry, the screams of caught prey, hungry eaglets and the rush of a dive. Synthesised on first use; louder when closer. */
  eagleSound(sound: EagleSound, distance: number, volume = 1): void {
    const reach = sound === 'eagle-cry' ? 150 : sound === 'eaglet-peep' ? 80 : sound === 'dive' ? 70 : 100;
    if (!this.enabled || !this.playing || !this.context || !this.animalMaster || distance > reach) return;
    const context = this.context;
    let clips = this.eagleBuffers.get(sound);
    if (!clips) {
      clips = [1, 2, 3].map(seed => {
        const samples = synthEagleSound(sound, context.sampleRate, seed), buffer = context.createBuffer(1, samples.length, context.sampleRate);
        buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0); return buffer;
      });
      this.eagleBuffers.set(sound, clips);
    }
    const source = context.createBufferSource(), gain = context.createGain();
    source.buffer = clips[Math.floor(Math.random() * clips.length)];
    source.playbackRate.value = (sound === 'eaglet-peep' ? 0.92 : 0.95) + Math.random() * 0.1;
    const base = sound === 'eagle-cry' ? 0.9 : sound === 'dive' ? 0.7 : sound === 'eaglet-peep' ? 0.55 : 1.15;
    gain.gain.value = base * volume * Math.max(0.04, (1 - distance / reach) ** 1.4);
    source.connect(gain).connect(this.animalMaster);
    this.animalSources.add(source);
    source.onended = () => { this.animalSources.delete(source); source.disconnect(); gain.disconnect(); };
    source.start();
  }

  private highlandBuffers = new Map<HighlandSound, AudioBuffer[]>();
  /** The argali's bleat and the lynx's hiss, synthesised on first use; `pitch` raises the voice of the young. */
  highlandSound(sound: HighlandSound, distance: number, pitch = 1): void {
    const reach = 70;
    if (!this.enabled || !this.playing || !this.context || !this.animalMaster || distance > reach) return;
    const context = this.context;
    let clips = this.highlandBuffers.get(sound);
    if (!clips) {
      clips = [1, 2, 3].map(seed => {
        const samples = sound === 'argali-bleat' ? synthArgaliBleat(context.sampleRate, seed) : sound === 'snow-leopard-growl' ? synthSnowLeopardGrowl(context.sampleRate, seed) : synthLynxHiss(context.sampleRate, seed), buffer = context.createBuffer(1, samples.length, context.sampleRate);
        buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0); return buffer;
      });
      this.highlandBuffers.set(sound, clips);
    }
    const source = context.createBufferSource(), gain = context.createGain();
    source.buffer = clips[Math.floor(Math.random() * clips.length)];
    source.playbackRate.value = (0.95 + Math.random() * 0.1) * pitch;
    gain.gain.value = (sound === 'argali-bleat' ? 1.0 : sound === 'snow-leopard-growl' ? 1.5 : 0.9) * Math.max(0.1, (1 - distance / reach) ** 1.2) * 1.3;
    source.connect(gain).connect(this.animalMaster);
    this.animalSources.add(source);
    source.onended = () => { this.animalSources.delete(source); source.disconnect(); gain.disconnect(); };
    source.start();
  }

  private desertBuffers = new Map<DesertSound, AudioBuffer[]>();
  /** Camel groans and bleats, the scorpion's rustle, the ground squirrel's whistle and the monitor's hiss, synthesised on first use. `pitch` raises young voices, `volume` scales loudness. */
  desertSound(sound: DesertSound, distance: number, pitch = 1, volume = 1): void {
    const reach = sound === 'scorpion-rattle' ? 30 + 20 * volume : sound === 'camel-drink' ? 38 : 90;
    if (!this.enabled || !this.playing || !this.context || !this.animalMaster || distance > reach) return;
    const context = this.context;
    let clips = this.desertBuffers.get(sound);
    if (!clips) {
      clips = [1, 2, 3].map(seed => {
        const samples = desertSynth[sound](context.sampleRate, seed, 2), buffer = context.createBuffer(1, samples.length, context.sampleRate);
        buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0); return buffer;
      });
      this.desertBuffers.set(sound, clips);
    }
    const source = context.createBufferSource(), gain = context.createGain();
    source.buffer = clips[Math.floor(Math.random() * clips.length)];
    source.playbackRate.value = (0.95 + Math.random() * 0.1) * pitch;
    gain.gain.value = (sound === 'scorpion-rattle' ? 1.8 : 1.15) * volume * Math.max(0.06, (1 - distance / reach) ** 1.3);
    source.connect(gain).connect(this.animalMaster);
    this.animalSources.add(source);
    source.onended = () => { this.animalSources.delete(source); source.disconnect(); gain.disconnect(); };
    source.start();
  }

  private noise(duration: number, frequency: number, volume: number): void {
    if (!this.enabled || !this.context || !this.master) return;
    const buffer = this.context.createBuffer(1, this.context.sampleRate * duration, this.context.sampleRate);
    const channel = buffer.getChannelData(0);
    for (let index = 0; index < channel.length; index++) channel[index] = (Math.random() * 2 - 1) * (1 - index / channel.length) ** 2;
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = frequency;
    const gain = this.context.createGain();
    gain.gain.value = volume;
    source.connect(filter).connect(gain).connect(this.master);
    source.start();
  }
}