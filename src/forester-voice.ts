import type { DialogueLine } from './forester';
import { language } from './i18n';

/**
 * Speaks the forester's lines with the most natural English voice the browser offers.
 * Neural/"natural" and premium system voices are preferred; plain default voices are the fallback.
 */
const preferred: [RegExp, number][] = [
  [/natural|neural|online \(natural\)/i, 100], [/premium|enhanced|siri/i, 70], [/google uk english male/i, 55],
  [/daniel|arthur|oliver|ryan|guy|davis|alex|aaron|fred/i, 35], [/google/i, 20],
];
const female = /female|woman|milena|irina|svetlana|katya|anna|tatyana|samantha|karen|moira|tessa|fiona|victoria|serena|susan|zira|hazel|libby|sonia|jenny|aria|emma|amy|joanna|salli|kimberly|kendra|allison|ava|nicky|catherine|martha|stephanie|siri.*female/i;
const unwanted = /compact|novelty|whisper|bad news|bells|boing|bubbles|cellos|deranged|good news|hysterical|junior|organ|trinoids|zarvox|albert|superstar|jester|ralph|kathy|princess/i;

export function pickVoice(voices: readonly SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined {
  let best: SpeechSynthesisVoice | undefined, bestScore = -Infinity;
  for (const voice of voices) {
    const wanted = language === 'ru' ? /^ru([-_]|$)/i : /^en([-_]|$)/i;
    if (!wanted.test(voice.lang) || unwanted.test(voice.name)) continue;
    let score = language === 'ru' ? 40 : /^en[-_]gb/i.test(voice.lang) ? 40 : /^en[-_](us|au|ie)/i.test(voice.lang) ? 25 : 10;
    for (const [pattern, value] of preferred) if (pattern.test(voice.name)) score += value;
    if (language === 'ru' && /yuri|pavel|dmitri|maxim|ruslan|denis/i.test(voice.name)) score += 40;
    if (!voice.localService) score += 5;
    if (female.test(voice.name)) score -= 150;
    if (score > bestScore) { best = voice; bestScore = score; }
  }
  return best;
}

export interface SpeechHandlers { onLine?: (index: number) => void; onSpeaking?: (speaking: boolean) => void; onDone?: () => void }

const CLIP_URL = (id: string) => `/assets/forester/voice/${language === 'ru' ? 'ru/' : ''}${id}.wav`;
let session = 0;
let context: AudioContext | null = null;
let analyser: AnalyserNode | null = null;
let current: AudioBufferSourceNode | null = null;
const clips = new Map<string, Promise<AudioBuffer | null>>();
const samples = new Uint8Array(512);

function audioContext(): AudioContext | null {
  if (context) return context;
  const Constructor = typeof AudioContext !== 'undefined' ? AudioContext : undefined;
  if (!Constructor) return null;
  context = new Constructor();
  analyser = context.createAnalyser(); analyser.fftSize = 512; analyser.connect(context.destination);
  return context;
}

function loadClip(id: string): Promise<AudioBuffer | null> {
  let clip = clips.get(id);
  if (!clip) {
    clip = (async () => {
      const audio = audioContext();
      if (!audio) return null;
      try {
        const response = await fetch(CLIP_URL(id));
        if (!response.ok) return null;
        return await audio.decodeAudioData(await response.arrayBuffer());
      } catch { return null; }
    })();
    clips.set(id, clip);
  }
  return clip;
}

/** Loudness 0..1 of the forester's recording right now, or undefined when no recording is playing. Drives lip movement. */
export function voiceLevel(): number | undefined {
  if (!current || !analyser) return undefined;
  analyser.getByteTimeDomainData(samples);
  let sum = 0; for (const value of samples) sum += ((value - 128) / 128) ** 2;
  return Math.min(1, Math.sqrt(sum / samples.length) * 5);
}

/** Starts decoding the recordings and the browser voice list so the first meeting speaks without delay. */
export function warmUpVoices(ids: readonly string[] = []): void {
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.getVoices();
  for (const id of ids) void loadClip(id);
}

/** Resumes the voice's audio context; call from a user gesture so the forester can be heard later (browsers keep it muted until then). */
export function unlockVoice(): void {
  const audio = audioContext();
  if (audio?.state === 'suspended') void audio.resume();
}

export function speechAvailable(): boolean { return typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined'; }

export function stopSpeaking(): void {
  session++;
  if (current) { try { current.stop(); } catch { /* already stopped */ } current = null; }
  if (speechAvailable()) speechSynthesis.cancel();
}

/** Fallback when a recording is unavailable: the best male browser voice for the chosen language. */
function speakWithBrowser(text: string, done: () => void, started: () => void): void {
  if (!speechAvailable()) { started(); setTimeout(done, text.length * 55); return; }
  const voice = pickVoice(speechSynthesis.getVoices());
  const utterance = new SpeechSynthesisUtterance(text);
  if (voice) { utterance.voice = voice; utterance.lang = voice.lang; } else utterance.lang = language === 'ru' ? 'ru-RU' : 'en-GB';
  utterance.rate = 0.93; utterance.pitch = 0.7; utterance.volume = 1;
  let begun = false;
  const begin = () => { if (!begun) { begun = true; started(); } };
  // Some engines never report start/end (muted tabs, missing voices): show the text and move on after a reading-speed delay.
  const watchdog = setTimeout(() => { begin(); speechSynthesis.cancel(); setTimeout(done, text.length * 55); }, 2500);
  utterance.onstart = () => { clearTimeout(watchdog); begin(); };
  utterance.onend = () => { clearTimeout(watchdog); begin(); done(); };
  utterance.onerror = () => { clearTimeout(watchdog); begin(); done(); };
  speechSynthesis.speak(utterance);
}

/** Plays each line's recording in turn (browser voice as fallback) with a natural pause between them. */
export function speakDialogue(lines: readonly DialogueLine[], handlers: SpeechHandlers): boolean {
  stopSpeaking();
  const audio = audioContext();
  if (!audio && !speechAvailable()) return false;
  const mine = session;
  if (audio?.state === 'suspended') void audio.resume();
  const next = async (index: number): Promise<void> => {
    if (mine !== session) return;
    if (index >= lines.length) { handlers.onSpeaking?.(false); handlers.onDone?.(); return; }
    let finished = false;
    const finish = () => {
      if (mine !== session || finished) return;
      finished = true; current = null; handlers.onSpeaking?.(false); setTimeout(() => void next(index + 1), 450);
    };
    const buffer = await loadClip(lines[index].id);
    if (mine !== session) return;
    // A context still suspended would play nothing and never finish: give it a moment to wake, else use the browser voice.
    if (audio && audio.state !== 'running') await Promise.race([audio.resume().catch(() => undefined), new Promise(resolve => setTimeout(resolve, 700))]);
    if (mine !== session) return;
    if (buffer && audio && analyser && audio.state === 'running') {
      const source = audio.createBufferSource();
      source.buffer = buffer; source.connect(analyser); source.onended = finish;
      current = source; handlers.onLine?.(index); handlers.onSpeaking?.(true); source.start();
    } else speakWithBrowser(lines[index].text, finish, () => { if (mine === session) { handlers.onLine?.(index); handlers.onSpeaking?.(true); } });
  };
  void next(0);
  return true;
}
