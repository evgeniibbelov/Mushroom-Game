import { animalCallDuration, animalCallInterval, isBird, isFox } from './wildlife';
import type { AnimalKind } from './wildlife';
import { synthEagleSound } from './eagle-voice';
import type { EagleSound } from './eagle-voice';
import { synthHedgehogHuff } from './hedgehog-voice';
import { synthSnakeHiss, synthTailSlap, synthTortoiseCall, synthTurtleCall } from './turtle-voice';
import { synthFrogCall } from './frog-voice';
import { synthLakesideCall } from './lakeside-voice';
import type { LakesideCall } from './lakeside-voice';
import { synthBabble, synthFallNoise, riverBabble, brookBabble } from './water-voice';
import type { WaterLevels } from './water-voice';
import { synthArgaliBleat, synthLynxHiss } from './highland-voice';
import type { HighlandSound } from './highland-voice';
import { desertSynth, synthMonitorHiss, synthSuslikWhistle } from './desert-voice';
import type { DesertSound } from './desert-voice';

export const animalRecordings = {
  saiga: '/assets/audio/saiga.mp3',
  'saiga-calf': '/assets/audio/saiga-calf.mp3',
  'little-suslik': '/assets/audio/steppe-suslik.mp3',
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
      for (const [kind, sound] of [['bactrian-camel', 'bactrian-bleat'], ['bactrian-calf', 'camel-calf'], ['dromedary', 'dromedary-groan'], ['dromedary-calf', 'camel-calf'], ['scorpion-large', 'scorpion-rattle'], ['scorpion', 'scorpion-rattle'], ['scorpion-small', 'scorpion-rattle']] as const) this.animalBuffers.set(kind, Promise.resolve(clips(desertSynth[sound])));
    }
    await Promise.all(this.animalBuffers.values());
  }

  private initialize(): void {
    this.context = new AudioContext();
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
    wind.connect(filter).connect(this.master);
    wind.start();
    this.buildWater();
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
        gain.gain.value = (0.8 + Math.random() * 0.4) * (kind === 'bear' || kind === 'wolf' ? 1.3 : isFox(kind) ? 1.25 : kind === 'squirrel' ? Math.max(0.8, 1.15 - distance / 150) : isBird(kind) ? Math.max(0.12, 0.5 * (1 - distance / 75)) : kind === 'hedgehog' || kind === 'hedgehog-juvenile' ? Math.max(0.3, 1.1 - distance / 14) : kind === 'frog' ? 0.5 * volume * Math.max(0.1, 1 - distance / 55) : Math.max(0.55, 1 - distance / 90));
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
        const samples = sound === 'argali-bleat' ? synthArgaliBleat(context.sampleRate, seed) : synthLynxHiss(context.sampleRate, seed), buffer = context.createBuffer(1, samples.length, context.sampleRate);
        buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0); return buffer;
      });
      this.highlandBuffers.set(sound, clips);
    }
    const source = context.createBufferSource(), gain = context.createGain();
    source.buffer = clips[Math.floor(Math.random() * clips.length)];
    source.playbackRate.value = (0.95 + Math.random() * 0.1) * pitch;
    gain.gain.value = (sound === 'argali-bleat' ? 1.0 : 0.9) * Math.max(0.1, (1 - distance / reach) ** 1.2) * 1.3;
    source.connect(gain).connect(this.animalMaster);
    this.animalSources.add(source);
    source.onended = () => { this.animalSources.delete(source); source.disconnect(); gain.disconnect(); };
    source.start();
  }

  private desertBuffers = new Map<DesertSound, AudioBuffer[]>();
  /** Camel groans and bleats, the scorpion's rustle, the ground squirrel's whistle and the monitor's hiss, synthesised on first use. `pitch` raises young voices, `volume` scales loudness. */
  desertSound(sound: DesertSound, distance: number, pitch = 1, volume = 1): void {
    const reach = sound === 'scorpion-rattle' ? 30 + 20 * volume : 90;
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