import { lake, lakeLevel, lakeWaterDepth } from './lake';
import type { FishKind } from './fish';

/** Points for every fish landed. */
export const fishPoints = 20;

export type LakeFishKind = Extract<FishKind, 'bleak' | 'ruffe' | 'roach' | 'perch' | 'rudd' | 'crucian' | 'bream' | 'tench' | 'carp' | 'pike' | 'zander'>;
/** A place in the lake where a species gathers: an offset from the lake's centre (metres) and a radius. */
export interface Haunt { dx: number; dz: number; r: number }
export interface LakeFishInfo {
  kind: LakeFishKind; russian: string; english: string; latin: string; symbol: string; color: string;
  minCm: number; maxCm: number; minGrams: number; maxGrams: number;
  /** Where the species is found; the fish map draws these and the bite roll follows them. */
  haunts: Haunt[];
}

/** The eleven lake species, small to large, each with two haunts: a few near the pier so the first fish come easily, the rest far out on the water. */
export const lakeFish: LakeFishInfo[] = [
  { kind: 'bleak', russian: 'Уклейка', english: 'Bleak', latin: 'Alburnus alburnus', symbol: 'Ук', color: '#8fb4b8', minCm: 9, maxCm: 15, minGrams: 12, maxGrams: 40, haunts: [{ dx: 3, dz: 57, r: 11 }, { dx: -26, dz: -18, r: 12 }] },
  { kind: 'ruffe', russian: 'Ёрш', english: 'Ruffe', latin: 'Gymnocephalus cernua', symbol: 'Ёр', color: '#9a8f4a', minCm: 8, maxCm: 15, minGrams: 15, maxGrams: 60, haunts: [{ dx: -6, dz: 28, r: 13 }, { dx: 14, dz: -30, r: 14 }] },
  { kind: 'roach', russian: 'Плотва', english: 'Roach', latin: 'Rutilus rutilus', symbol: 'Пл', color: '#c9564a', minCm: 14, maxCm: 32, minGrams: 60, maxGrams: 400, haunts: [{ dx: 14, dz: 48, r: 13 }, { dx: -30, dz: 22, r: 12 }] },
  { kind: 'perch', russian: 'Окунь', english: 'Perch', latin: 'Perca fluviatilis', symbol: 'Ок', color: '#6f8a2c', minCm: 14, maxCm: 40, minGrams: 80, maxGrams: 1500, haunts: [{ dx: -9, dz: 50, r: 13 }, { dx: 24, dz: -5, r: 13 }] },
  { kind: 'rudd', russian: 'Краснопёрка', english: 'Rudd', latin: 'Scardinius erythrophthalmus', symbol: 'Кр', color: '#d8742a', minCm: 16, maxCm: 34, minGrams: 100, maxGrams: 700, haunts: [{ dx: -20, dz: 40, r: 12 }, { dx: 16, dz: -47, r: 13 }] },
  { kind: 'crucian', russian: 'Карась', english: 'Crucian carp', latin: 'Carassius carassius', symbol: 'Кс', color: '#c9a24a', minCm: 16, maxCm: 36, minGrams: 150, maxGrams: 1400, haunts: [{ dx: 25, dz: 22, r: 11 }, { dx: -24, dz: -40, r: 12 }] },
  { kind: 'bream', russian: 'Лещ', english: 'Common bream', latin: 'Abramis brama', symbol: 'Лщ', color: '#8d8a72', minCm: 28, maxCm: 55, minGrams: 400, maxGrams: 3500, haunts: [{ dx: 2, dz: 12, r: 16 }, { dx: -10, dz: -38, r: 15 }] },
  { kind: 'tench', russian: 'Линь', english: 'Tench', latin: 'Tinca tinca', symbol: 'Ли', color: '#4f6428', minCm: 25, maxCm: 50, minGrams: 400, maxGrams: 3500, haunts: [{ dx: 22, dz: -24, r: 12 }, { dx: -19, dz: 42, r: 11 }] },
  { kind: 'carp', russian: 'Карп', english: 'Common carp', latin: 'Cyprinus carpio', symbol: 'Кп', color: '#b98a2e', minCm: 40, maxCm: 80, minGrams: 1500, maxGrams: 9000, haunts: [{ dx: -5, dz: -5, r: 18 }, { dx: 12, dz: 32, r: 14 }] },
  { kind: 'zander', russian: 'Судак', english: 'Zander', latin: 'Sander lucioperca', symbol: 'Су', color: '#7c8a62', minCm: 35, maxCm: 90, minGrams: 500, maxGrams: 7000, haunts: [{ dx: -3, dz: -24, r: 13 }, { dx: -20, dz: -8, r: 11 }] },
  { kind: 'pike', russian: 'Щука', english: 'Northern pike', latin: 'Esox lucius', symbol: 'Щу', color: '#4d5e26', minCm: 45, maxCm: 110, minGrams: 1500, maxGrams: 9000, haunts: [{ dx: -12, dz: -58, r: 13 }, { dx: 13, dz: 45, r: 10 }] },
];
export const lakeFishInfo = Object.fromEntries(lakeFish.map(info => [info.kind, info])) as Record<LakeFishKind, LakeFishInfo>;
export const fishName = (kind: LakeFishKind, russian: boolean) => russian ? lakeFishInfo[kind].russian : lakeFishInfo[kind].english;

/** How long a fish looks when seen on the line and when lying in the basket, in metres: sizes vary with the catch but within a narrow band so every fish can be seen and none overflows the pail. */
const sizeFactor = (cm: number) => Math.min(1, Math.max(0, (cm - 8) / 102)) ** 0.6;
export const hangingFishLength = (cm: number) => 0.3 + 0.25 * sizeFactor(cm);
export const basketFishLength = (cm: number) => 0.14 + 0.16 * sizeFactor(cm);

/** How many of each species the lake holds in all: 72 fish. Every landed fish is gone from the water. */
export const lakeStock: Record<LakeFishKind, number> = { bleak: 10, ruffe: 5, roach: 6, perch: 6, rudd: 5, crucian: 15, bream: 5, tench: 5, carp: 5, zander: 5, pike: 5 };
export const lakeStockTotal = Object.values(lakeStock).reduce((sum, count) => sum + count, 0);

/** One landed fish. */
export interface FishCatch { kind: LakeFishKind; cm: number; grams: number; points: number }

/** How strongly each species is drawn to a spot in the lake: 1 at a haunt's centre, fading to nothing at its edge: a fish bites only inside the circle the fish map draws. */
export function biteWeights(x: number, z: number): { kind: LakeFishKind; weight: number }[] {
  const result: { kind: LakeFishKind; weight: number }[] = [];
  for (const info of lakeFish) {
    let weight = 0;
    for (const haunt of info.haunts) weight += Math.max(0, 1 - Math.hypot(x - (lake.x + haunt.dx), z - (lake.z + haunt.dz)) / haunt.r);
    if (weight > 0) result.push({ kind: info.kind, weight });
  }
  return result;
}
/** The fish that takes the bait at (x, z), or null where no species lives. Sizes lean small: big fish are rare. */
export type Tackle = 'float' | 'spinning';
/** What takes a spinner: the predators. The float rod, baited with worm or dough, takes everything but the pike and the zander (the perch takes both). */
const takesLure: Partial<Record<LakeFishKind, number>> = { pike: 1.2, zander: 1.2, perch: 1.0 };
export function rollCatch(x: number, z: number, random: () => number, tackle: Tackle = 'float', available: (kind: LakeFishKind) => boolean = () => true): FishCatch | null {
  const weights = biteWeights(x, z).filter(entry => available(entry.kind)).filter(entry => tackle === 'spinning' ? takesLure[entry.kind] !== undefined : takesLure[entry.kind] === undefined || entry.kind === 'perch').map(entry => tackle === 'spinning' ? { ...entry, weight: entry.weight * takesLure[entry.kind]! } : entry), total = weights.reduce((sum, entry) => sum + entry.weight, 0);
  if (total <= 0) return null;
  let pick = random() * total, kind = weights[0].kind;
  for (const entry of weights) { pick -= entry.weight; if (pick <= 0) { kind = entry.kind; break; } }
  const info = lakeFishInfo[kind], size = random() ** 1.7;
  const cm = Math.round(info.minCm + (info.maxCm - info.minCm) * size);
  return { kind, cm, grams: Math.round((info.minGrams + (info.maxGrams - info.minGrams) * size ** 2.2) / 10) * 10, points: fishPoints };
}
/** Seconds of steady reeling a fish needs: a bleak is a flick of the wrist, a big pike is a fight. */
export function fightSeconds(fish: FishCatch): number { return 1.4 + Math.min(5.5, fish.grams / 1000 * 1.1); }

/** Everything landed so far this walk. */
export class FishBasket {
  readonly catches: FishCatch[] = [];
  add(fish: FishCatch): void { this.catches.push(fish); }
  reset(): void { this.catches.length = 0; }
  get count(): number { return this.catches.length; }
  countOf(kind: LakeFishKind): number { return this.catches.filter(fish => fish.kind === kind).length; }
  get grams(): number { return this.catches.reduce((sum, fish) => sum + fish.grams, 0); }
  get points(): number { return this.catches.reduce((sum, fish) => sum + fish.points, 0); }
  /** Per species: how many and the biggest. */
  get summary(): { kind: LakeFishKind; count: number; grams: number; biggest: FishCatch }[] {
    const rows = new Map<LakeFishKind, { kind: LakeFishKind; count: number; grams: number; biggest: FishCatch }>();
    for (const fish of this.catches) {
      const row = rows.get(fish.kind) ?? { kind: fish.kind, count: 0, grams: 0, biggest: fish };
      row.count++; row.grams += fish.grams; if (fish.grams > row.biggest.grams) row.biggest = fish;
      rows.set(fish.kind, row);
    }
    return lakeFish.flatMap(info => rows.get(info.kind) ?? []);
  }
}

// ---------------------------------------------------------------------------------------------------------------------------------
// The rod: cast, wait, bite, strike, reel, land. Pure state; the scene objects are drawn by fishing-gear.ts.

export type RodState = 'stowed' | 'ready' | 'casting' | 'waiting' | 'bite' | 'reeling' | 'landing' | 'hanging' | 'dropping';
export interface RodHost {
  ripple(x: number, z: number, size: number): void;
  splash(x: number, y: number, z: number, strength: number): void;
  random(): number;
  /** Whether any fish of the species is still left in the lake. */
  available?(kind: LakeFishKind): boolean;
}
const castSeconds = 0.75, biteWindow = 1.5, landSeconds = 1.1, dropSeconds = 0.6, castMin = 3.5, castMax = 26;
/** The spinning rod throws a lure much farther, and a strike is sudden and short. */
const spinCastMax = 50, spinCastMin = 9, spinBiteWindow = 1.0, lureSpeed = 1.3, lureFastSpeed = 3.4;

export class Rod {
  state: RodState = 'stowed';
  /** Which rod is in hand: the float rod (bait, peaceful fish) or the spinning rod (lure, predators). */
  tackle: Tackle = 'float';
  /** Where the bobber floats (or flies). */
  bobber = { x: 0, y: lakeLevel, z: 0 };
  /** How far through casting, waiting or landing the rod is, in seconds. */
  clock = 0;
  /** Reeling progress, 0 to 1: the fish is landed at 1. */
  progress = 0;
  /** A short instruction or result for the player to read. */
  message = '';
  messageAge = 0;
  fish: FishCatch | null = null;
  /** Set once a fish is landed, for the caller to take. */
  landed: FishCatch | null = null;
  reelHeld = false;
  /** Where the line comes from now: the walker in the boat, kept up to date by the caller as the boat moves. */
  anchor = { x: 0, z: 0 };
  /** How much line is out, in metres: the float or lure can drift no farther from the anchor, so a rowing boat drags it along. */
  lineLength = 0;
  private origin = { x: 0, y: 0, z: 0 };
  private wait = 0;
  private slack = 0;
  private run = 0;
  private nibble = 0;
  private trail = 0;
  private readonly host: RodHost;
  constructor(host: RodHost) { this.host = host; }

  get busy(): boolean { return this.state !== 'stowed' && this.state !== 'ready'; }
  private say(text: string): void { this.message = text; this.messageAge = 0; }
  take(): void { if (this.state === 'stowed') { this.state = 'ready'; this.say('Click to cast the line'); } }
  /** Take the other rod, only while nothing is in the water. */
  select(tackle: Tackle): boolean {
    if (this.state === 'stowed') { this.tackle = tackle; return true; }
    if (this.busy) { this.say('Reel in first'); return false; }
    if (this.tackle !== tackle) { this.tackle = tackle; this.state = 'ready'; this.say(tackle === 'spinning' ? 'Spinning rod: cast the lure far, reel it in slowly' : 'Float rod: bait for peaceful fish'); }
    return true;
  }
  stow(): void { this.state = 'stowed'; this.fish = null; this.reelHeld = false; this.message = ''; }

  /** Throw the bobber toward where the walker looks: the spot on the water along the view ray, kept 3.5 to 26 metres out. */
  cast(from: { x: number; y: number; z: number }, direction: { x: number; y: number; z: number }): boolean {
    if (this.state !== 'ready') return false;
    const flat = Math.hypot(direction.x, direction.z) || 1;
    const maxReach = this.tackle === 'spinning' ? spinCastMax : castMax, minReach = this.tackle === 'spinning' ? spinCastMin : castMin;
    const reach = direction.y < -0.03 ? Math.min(maxReach, Math.max(minReach, (from.y - lakeLevel) / -direction.y * flat)) : maxReach * 0.55;
    const x = from.x + direction.x / flat * reach, z = from.z + direction.z / flat * reach;
    if (lakeWaterDepth(x, z) < 0.5) { this.say('Cast out over the water'); return false; }
    this.origin = { ...from }; this.anchor = { x: from.x, z: from.z }; this.bobber = { x, y: lakeLevel, z }; this.state = 'casting'; this.clock = 0;
    this.lineLength = Math.hypot(x - from.x, z - from.z);
    return true;
  }
  /** The bobber's position while it flies. */
  flight(): { x: number; y: number; z: number } {
    const k = Math.min(1, this.clock / castSeconds);
    return { x: this.origin.x + (this.bobber.x - this.origin.x) * k, y: this.origin.y + (lakeLevel - this.origin.y) * k + Math.sin(k * Math.PI) * (2.2 + Math.hypot(this.bobber.x - this.origin.x, this.bobber.z - this.origin.z) * 0.12), z: this.origin.z + (this.bobber.z - this.origin.z) * k };
  }

  /** A click: strike on a bite, pull the line in while waiting. */
  click(): void {
    if (this.state === 'waiting') { if (this.tackle === 'float') { this.state = 'ready'; this.say('Click to cast the line'); } }
    else if (this.state === 'hanging') { this.state = 'dropping'; this.clock = 0; this.say(''); }
    else if (this.state === 'bite' && this.fish) { this.state = 'reeling'; this.progress = 0.2; this.slack = 0; this.run = 0; this.say('Hold the mouse button to reel in'); this.host.splash(this.bobber.x, lakeLevel, this.bobber.z, 0.6); this.host.ripple(this.bobber.x, this.bobber.z, 1.2); }
  }

  update(delta: number): void {
    this.messageAge += delta;
    const random = this.host.random;
    if (this.state === 'casting') {
      this.clock += delta;
      if (this.clock >= castSeconds) {
        this.state = 'waiting'; this.clock = 0; this.host.splash(this.bobber.x, lakeLevel, this.bobber.z, 0.5); this.host.ripple(this.bobber.x, this.bobber.z, 0.9);
        this.fish = rollCatch(this.bobber.x, this.bobber.z, random, this.tackle, this.host.available);
        const spinning = this.tackle === 'spinning';
        this.wait = this.fish ? (spinning ? 3.5 + random() * 6 : 3 + random() * 7) : 26; this.nibble = 1 + random() * 2; this.trail = 0;
        this.say(this.fish || spinning ? (spinning ? 'Reel in slowly (hold the mouse button to reel faster)' : 'Wait for a bite') : 'Nothing seems to live here. Try elsewhere on the lake');
      }
    } else if (this.state === 'waiting') {
      this.clock += delta; this.nibble -= delta;
      if (this.tackle === 'spinning') {
        // The lure is drawn slowly back toward the boat (where it is now, not where the cast was made); a hungry predator takes it on the way.
        // Rowing on past it drags it along behind on the line that is out.
        this.lineLength = Math.max(0, Math.min(this.lineLength, Math.hypot(this.anchor.x - this.bobber.x, this.anchor.z - this.bobber.z)) - (this.reelHeld ? lureFastSpeed : lureSpeed) * delta);
        this.tether();
        const distance = Math.hypot(this.anchor.x - this.bobber.x, this.anchor.z - this.bobber.z);
        this.trail -= delta; if (this.trail <= 0) { this.trail = 0.55; this.host.ripple(this.bobber.x, this.bobber.z, 0.3); }
        if (this.fish && this.clock >= this.wait) { this.state = 'bite'; this.clock = 0; this.host.splash(this.bobber.x, lakeLevel, this.bobber.z, 0.9); this.host.ripple(this.bobber.x, this.bobber.z, 1.4); this.say('A strike! Click now to set the hook'); }
        else if (distance < 3.2 || lakeWaterDepth(this.bobber.x, this.bobber.z) < 0.4) { this.state = 'ready'; this.fish = null; this.say('The lure is back. Click to cast again'); }
        return;
      }
      // A float left out while the boat rows away is towed along behind it; into the shallows, and it is lifted out.
      if (this.tether() && lakeWaterDepth(this.bobber.x, this.bobber.z) < 0.3) { this.state = 'ready'; this.fish = null; this.say('Click to cast the line'); return; }
      if (this.fish && this.nibble <= 0) { this.nibble = 1.2 + random() * 2; this.host.ripple(this.bobber.x, this.bobber.z, 0.35); }
      if (this.fish && this.clock >= this.wait) { this.state = 'bite'; this.clock = 0; this.host.splash(this.bobber.x, lakeLevel, this.bobber.z, 0.4); this.host.ripple(this.bobber.x, this.bobber.z, 1.0); this.say('A bite! Click now'); }
      else if (!this.fish && this.clock >= this.wait) { this.state = 'ready'; this.fish = null; this.say('Click to cast the line'); }
    } else if (this.state === 'bite') {
      this.clock += delta; this.tether();
      if (Math.floor(this.clock * 6) !== Math.floor((this.clock - delta) * 6)) this.host.ripple(this.bobber.x, this.bobber.z, 0.5);
      if (this.clock >= (this.tackle === 'spinning' ? spinBiteWindow : biteWindow)) { this.state = 'ready'; this.fish = null; this.say('It got away. Click to cast again'); }
    } else if (this.state === 'reeling' && this.fish) {
      this.tether();
      const fight = fightSeconds(this.fish);
      this.run -= delta;
      if (this.run <= 0 && random() < delta * 0.5) this.run = 0.5 + random() * 0.6;
      const running = this.run > 0;
      if (this.reelHeld) { this.progress += delta / fight * (running ? 0.35 : 1); this.slack = 0; } else { this.progress -= delta * (running ? 0.5 : 0.22); this.slack += delta; }
      const before = this.clock; this.clock += delta;
      if (running && Math.floor(this.clock * 8) !== Math.floor(before * 8)) this.host.ripple(this.bobber.x, this.bobber.z, 0.8);
      this.progress = Math.min(1, this.progress);
      if (this.progress >= 1) { this.state = 'landing'; this.clock = 0; this.say('Landed!'); }
      else if (this.progress <= 0 || this.slack > 3.5) { this.state = 'ready'; this.fish = null; this.say('The fish slipped the hook. Click to cast again'); }
    } else if (this.state === 'landing') {
      this.clock += delta;
      if (this.clock >= landSeconds && this.fish) { this.state = 'hanging'; this.clock = 0; this.host.splash(this.bobber.x, lakeLevel, this.bobber.z, 0.8); this.say('The fish hangs on the line. Click to drop it into the basket'); }
    } else if (this.state === 'hanging') {
      // The fish dangles from the tip, thrashing, until the walker lets it go.
      this.clock += delta;
    } else if (this.state === 'dropping') {
      this.clock += delta;
      if (this.clock >= dropSeconds && this.fish) { this.landed = this.fish; this.fish = null; this.state = 'ready'; this.say('Click to cast the line'); }
    }
  }
  /** Keeps the float or lure within the line that is out: pulled toward the anchor if the boat has moved away. True if it was pulled. */
  private tether(): boolean {
    const dx = this.bobber.x - this.anchor.x, dz = this.bobber.z - this.anchor.z, distance = Math.hypot(dx, dz);
    if (distance <= this.lineLength || distance < 1e-6) return false;
    this.bobber.x = this.anchor.x + dx / distance * this.lineLength; this.bobber.z = this.anchor.z + dz / distance * this.lineLength;
    return true;
  }
  /** Takes the landed fish, if one has just been brought aboard. */
  collect(): FishCatch | null { const fish = this.landed; this.landed = null; return fish; }
}
