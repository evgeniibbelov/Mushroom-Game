import { animalCallDuration, animalCallInterval, isBird } from './wildlife';
import type { AnimalKind } from './wildlife';

export const animalRecordings = {
  hare: '/assets/audio/hare.mp3',
  'red-deer': '/assets/audio/red-deer.ogg',
  'roe-deer': '/assets/audio/roe-deer.ogg',
  'wild-boar': '/assets/audio/wild-boar.mp3',
  rodent: '/assets/audio/rodent.mp3',
  bear: '/assets/audio/bear.mp3',
  wolf: '/assets/audio/wolf.ogg',
  blackbird: '/assets/audio/blackbird.ogg',
  robin: '/assets/audio/robin.mp3',
  'great-tit': '/assets/audio/great-tit.ogg',
  jay: '/assets/audio/jay.mp3',
  woodpecker: '/assets/audio/woodpecker.mp3',
  squirrel: '/assets/audio/squirrel.mp3',
};

export function extractAnimalCall(context: BaseAudioContext, recording: AudioBuffer): AudioBuffer {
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
  for (let block = 0; block <= blocks - windowBlocks; block++) {
    const level = energy[block + windowBlocks] - energy[block];
    if (level > bestEnergy) { bestEnergy = level; bestBlock = block; }
  }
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
  return clip;
}

export class ForestAudio {
  enabled = true;
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private animalMaster: GainNode | null = null;
  private animalBuffers = new Map<AnimalKind, Promise<AudioBuffer | null>>();
  private animalSources = new Set<AudioBufferSourceNode>();
  private audioEpoch = 0;
  private playing = false;

  resume(): void {
    if (!this.enabled) return;
    if (!this.context) this.initialize();
    this.playing = true;
    void this.context!.resume();
    this.master!.gain.setTargetAtTime(0.20, this.context!.currentTime, 0.4);
    this.animalMaster!.gain.setTargetAtTime(0.8, this.context!.currentTime, 0.03);
  }

  pause(): void {
    this.playing = false;
    this.audioEpoch++;
    for (const source of this.animalSources) source.stop();
    this.animalSources.clear();
    if (this.context && this.master) this.master.gain.setTargetAtTime(0, this.context.currentTime, 0.1);
    if (this.context && this.animalMaster) this.animalMaster.gain.setTargetAtTime(0, this.context.currentTime, 0.03);
  }

  async preloadAnimalCalls(): Promise<void> {
    if (!this.animalBuffers.size) {
      const context = new OfflineAudioContext(2, 1, 44100);
      for (const [kind, url] of Object.entries(animalRecordings)) {
        this.animalBuffers.set(kind as AnimalKind, fetch(url).then(response => {
          if (!response.ok) throw new Error(`Animal recording ${response.status}: ${url}`);
          return response.arrayBuffer();
        }).then(bytes => context.decodeAudioData(bytes)).then(buffer => extractAnimalCall(context, buffer)).catch(error => {
          console.warn('Animal recording unavailable', error); return null;
        }));
      }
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
  }

  footstep(): void { this.noise(0.12, 380, 0.6); }
  rustle(): void { this.noise(0.24, 1400, 0.28); }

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

  animalCry(kind: AnimalKind, distance: number, repeats = 1): void {
    if (!this.enabled || !this.playing || distance > 60) return;
    const epoch = this.audioEpoch;
    void this.animalBuffers.get(kind)?.then(buffer => {
      if (!buffer || !this.enabled || !this.playing || epoch !== this.audioEpoch) return;
      const context = this.context!;
      const start = context.currentTime + (repeats > 1 ? 0.03 : 0);
      for (let call = 0; call < repeats; call++) {
        const source = context.createBufferSource(), gain = context.createGain();
        source.buffer = buffer;
        gain.gain.value = kind === 'bear' || kind === 'wolf' ? 1.3 : kind === 'squirrel' ? Math.max(0.8, 1.15 - distance / 150) : isBird(kind) ? Math.max(0.12, 0.5 * (1 - distance / 75)) : Math.max(0.55, 1 - distance / 90);
        source.connect(gain).connect(this.animalMaster!);
        this.animalSources.add(source);
        source.onended = () => { this.animalSources.delete(source); source.disconnect(); gain.disconnect(); };
        source.start(start + call * animalCallInterval);
      }
    });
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