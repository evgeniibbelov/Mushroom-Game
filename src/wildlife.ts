import { birdWatch } from './bird-watch';
import { turnPose, viewerFacingOffset } from './turning';
import { isSavannaDanger, savannaNames, savannaRules } from './savanna-kinds';
import type { SavannaKind, SavannaSnakeKind } from './savanna-kinds';
import { insectNames, insectRules, isInsect } from './insects-types';
import { colonyNames, colonyRules, isColony } from './colony-types';
import type { ColonyKind } from './colony-types';
import type { InsectKind } from './insects-types';
import * as THREE from 'three';
import type { BarkRoute, TreeClimbSurface } from './tree-climbing';
import type { Bush } from './bushes';
import { createRig, buildDeer } from './animal-models';
import type { Acorn } from './acorns';
import { animateSquirrel } from './squirrel-pose';
import type { SquirrelActivity } from './squirrel-pose';
import type { RootingState } from './rooting';
import { digPose, warningDigStart, warningDigLength } from './rooting';
import { buildWolf, buildBear, buildBoar, buildSquirrel, buildFox, buildHare } from './animal-mammals';
import { buildBird } from './animal-birds';
import { attachBirdPhoto, hasBirdPhoto } from './bird-photo';
import { dressPhotoSquirrel } from './squirrel-photo';
import { animateRiggedSquirrel, dressRiggedSquirrel } from './squirrel-rig';
import type { SquirrelMixer } from './squirrel-rig';
import { buildElk } from './animal-elk';
import { createPhotoWildlife, dressPhotoAnimal } from './wildlife-photo';
import { hareBound, hareTime, poseHare } from './hare-hop';
import type { HareRig } from './hare-hop';
import { animateRiggedHare, dressRiggedHare } from './hare-rig';
import type { HareMixer } from './hare-rig';
import { animateIdleLife, isPredator } from './animal-life';
import type { BrowseState } from './browsing';
import type { ElkVariant } from './animal-elk';
import { createTortoise, createTurtle } from './turtle';
import { createBeaver } from './beavers';
import { createSnake } from './snake';
import type { DesertCreature } from './desert-models';
import type { SnakeKind } from './snake';
import { isSnake } from './snake';
import type { LakesideKind } from './lakeside-types';
import { createFrog } from './frog';
import { createHedgehog } from './hedgehog';
import type { HedgehogBehavior } from './hedgehog';
import { language } from './i18n';

export type RemoteAnimalKind = 'wolf' | 'bear';
export const birdSpecies = {
  blackbird: { english: 'Common blackbird', russian: 'Чёрный дрозд', body: '#252724', breast: '#292b27', wing: '#33352f', beak: '#d49a33', size: 0.65 },
  robin: { english: 'European robin', russian: 'Зарянка', body: '#88775c', breast: '#c76f37', wing: '#76654e', beak: '#38382b', size: 0.5 },
  'great-tit': { english: 'Great tit', russian: 'Большая синица', body: '#788050', breast: '#dfcf62', wing: '#596763', beak: '#393d32', size: 0.48 },
  jay: { english: 'Eurasian jay', russian: 'Сойка', body: '#b79383', breast: '#ccb3a1', wing: '#75645d', beak: '#41433c', size: 0.85 },
  woodpecker: { english: 'Great spotted woodpecker', russian: 'Большой пёстрый дятел', body: '#30342f', breast: '#e0decb', wing: '#252b29', beak: '#63695e', size: 0.62 },
};
export type FoxKind = 'red-fox' | 'dark-fox';
export type HedgehogKind = 'hedgehog' | 'hedgehog-juvenile';
export type ElkKind = 'elk' | 'elk-calf';
export type BirdKind = keyof typeof birdSpecies;
export type AnimalKind = ColonyKind | 'slug' | 'orange-slug' | 'hare' | 'red-deer' | 'roe-deer' | 'wild-boar' | 'boar-piglet' | 'rodent' | 'squirrel' | 'tortoise' | 'pond-turtle' | 'frog' | 'beaver' | 'crayfish' | HedgehogKind | SnakeKind | FoxKind | ElkKind | RemoteAnimalKind | BirdKind | 'argali' | 'argali-lamb' | 'lynx' | 'lynx-kitten' | 'snow-leopard' | DesertCreature | 'saiga' | 'saiga-calf' | 'little-suslik' | 'steppe-marmot' | 'bustard' | LakesideKind | SavannaKind | SavannaSnakeKind | InsectKind;
export const animalPopulation = { slug: 25, 'orange-slug': 25, hare: 8, squirrel: 10, tortoise: 3, hedgehog: 5, 'hedgehog-juvenile': 2, 'red-fox': 5, 'dark-fox': 3, elk: 3, 'elk-calf': 2 };
/** Desert animals that never run from the walker: camels come to look, scorpions threaten, beetles carry on. */
export function isFearless(kind: AnimalKind): boolean { return isColony(kind) || isInsect(kind) || kind === 'bactrian-camel' || kind === 'bactrian-calf' || kind === 'dromedary' || kind === 'dromedary-calf' || kind === 'scorpion-large' || kind === 'scorpion' || kind === 'scorpion-small' || kind === 'scarab' || kind === 'darkling-beetle'; }
export function isSlug(kind: AnimalKind): kind is 'slug' | 'orange-slug' { return kind === 'slug' || kind === 'orange-slug'; }
export function isElk(kind: AnimalKind): kind is ElkKind { return kind === 'elk' || kind === 'elk-calf'; }
/** Large herbivores that wander, graze and nibble the caps of boletes and fly agarics. */
export function isBrowser(kind: AnimalKind): boolean { return kind === 'red-deer' || kind === 'roe-deer' || kind === 'wild-boar' || isElk(kind); }
export function isHedgehog(kind: AnimalKind): kind is HedgehogKind { return kind === 'hedgehog' || kind === 'hedgehog-juvenile'; }
export function isFox(kind: AnimalKind): kind is FoxKind { return kind === 'red-fox' || kind === 'dark-fox'; }
export function isBird(kind: AnimalKind): kind is BirdKind { return Object.hasOwn(birdSpecies, kind); }
export type AnimalMood = 'idle' | 'alert' | 'fleeing' | 'hidden' | 'roaring';
/** Display name in the chosen language. */
export const animalName = (kind: AnimalKind): string => language === 'ru' ? animalNames[kind].russian : animalNames[kind].english;
export const animalNames: Record<AnimalKind, { english: string; russian: string }> = {
  ...savannaNames,
  ...insectNames,
  ...colonyNames,
  ...birdSpecies,
  squirrel: { english: 'Red squirrel', russian: 'Обыкновенная белка' },
  hedgehog: { english: 'European hedgehog', russian: 'Обыкновенный ёж' },
  'hedgehog-juvenile': { english: 'Hedgehog hoglet', russian: 'Ежонок' },
  tortoise: { english: 'Hermann\'s tortoise', russian: 'Балканская черепаха' },
  'pond-turtle': { english: 'European pond turtle', russian: 'Европейская болотная черепаха' },
  beaver: { english: 'Eurasian beaver', russian: 'Европейский бобр' },
  frog: { english: 'Edible frog', russian: 'Съедобная лягушка' },
  crayfish: { english: 'Noble crayfish', russian: 'Широкопалый рак' },
  'grass-snake': { english: 'Grass snake', russian: 'Обыкновенный уж' },
  'smooth-snake': { english: 'Smooth snake', russian: 'Медянка' },
  adder: { english: 'Common adder (venomous)', russian: 'Обыкновенная гадюка (ядовитая)' },
  'whip-snake': { english: 'Caspian whip snake', russian: 'Каспийский желтобрюх' },
  'sand-boa': { english: 'Sand boa', russian: 'Песчаный удавчик' },
  cobra: { english: 'Central Asian cobra (venomous)', russian: 'Среднеазиатская кобра (ядовитая)' },
  'sand-viper': { english: 'Sand viper (venomous)', russian: 'Песчаная эфа (ядовитая)' },
  halys: { english: 'Halys pit viper (venomous)', russian: 'Щитомордник (ядовитый)' },
  elk: { english: 'Elk (moose)', russian: 'Лось' },
  'elk-calf': { english: 'Elk calf', russian: 'Лосёнок' },
  'red-fox': { english: 'Red fox', russian: 'Рыжая лисица' },
  'dark-fox': { english: 'Dark brown fox', russian: 'Тёмная лисица' },
  slug: { english: 'Black-brown slug', russian: 'Чёрно-коричневый слизень' },
  'orange-slug': { english: 'Bright orange slug', russian: 'Ярко-оранжевый слизень' },
  hare: { english: 'European hare', russian: 'Заяц-русак' },
  'red-deer': { english: 'Red deer', russian: 'Благородный олень' },
  'roe-deer': { english: 'European roe deer', russian: 'Европейская косуля' },
  'wild-boar': { english: 'Wild boar', russian: 'Дикий кабан' },
  'boar-piglet': { english: 'Wild boar piglet', russian: 'Поросёнок кабана' },
  rodent: { english: 'Brown rat', russian: 'Серая крыса' },
  wolf: { english: 'Grey wolf', russian: 'Серый волк' },
  bear: { english: 'Brown bear', russian: 'Бурый медведь' },
  argali: { english: 'Argali (mountain sheep)', russian: 'Архар (горный баран)' },
  'argali-lamb': { english: 'Argali lamb', russian: 'Детёныш архара' },
  lynx: { english: 'Eurasian lynx', russian: 'Рысь' },
  'lynx-kitten': { english: 'Lynx kitten', russian: 'Рысёнок' },
  'snow-leopard': { english: 'Snow leopard', russian: 'Снежный барс' },
  'bactrian-camel': { english: 'Bactrian camel (two humps)', russian: 'Двугорбый верблюд' },
  'bactrian-calf': { english: 'Bactrian camel calf', russian: 'Детёныш двугорбого верблюда' },
  dromedary: { english: 'Dromedary (one hump)', russian: 'Одногорбый верблюд' },
  'dromedary-calf': { english: 'Dromedary calf', russian: 'Детёныш одногорбого верблюда' },
  'scorpion-large': { english: 'Giant yellow scorpion (dangerous)', russian: 'Большой жёлтый скорпион (опасный)' },
  scorpion: { english: 'Central Asian scorpion (dangerous)', russian: 'Среднеазиатский скорпион (опасный)' },
  'scorpion-small': { english: 'Small scorpion (dangerous)', russian: 'Маленький скорпион (опасный)' },
  monitor: { english: 'Desert monitor lizard', russian: 'Серый варан' },
  agama: { english: 'Steppe agama', russian: 'Степная агама' },
  tarantula: { english: 'Southern Russian tarantula', russian: 'Южнорусский тарантул' },
  scarab: { english: 'Sacred scarab beetle', russian: 'Священный скарабей' },
  'darkling-beetle': { english: 'Darkling beetle', russian: 'Жук-чернотелка' },
  suslik: { english: 'Ground squirrel (suslik)', russian: 'Суслик' },
  saiga: { english: 'Saiga antelope', russian: 'Сайгак' },
  'saiga-calf': { english: 'Saiga calf', russian: 'Детёныш сайгака' },
  'little-suslik': { english: 'Little ground squirrel', russian: 'Малый суслик' },
  'steppe-marmot': { english: 'Bobak marmot', russian: 'Степной сурок (байбак)' },
  bustard: { english: 'Great bustard', russian: 'Дрофа' },
  'grey-heron': { english: 'Grey heron', russian: 'Серая цапля' },
  'great-egret': { english: 'Great egret', russian: 'Большая белая цапля' },
  'mallard-drake': { english: 'Mallard (drake)', russian: 'Кряква (селезень)' },
  'mallard-duck': { english: 'Mallard (duck)', russian: 'Кряква (утка)' },
  'mute-swan': { english: 'Mute swan', russian: 'Лебедь-шипун' },
  'swan-cygnet': { english: 'Swan cygnet', russian: 'Лебедёнок' },
  otter: { english: 'Eurasian otter', russian: 'Европейская выдра' },
  badger: { english: 'European badger', russian: 'Барсук' },
  partridge: { english: 'Grey partridge', russian: 'Серая куропатка' },
  'black-grouse': { english: 'Black grouse (cock)', russian: 'Тетерев (косач)' },
  'black-grouse-hen': { english: 'Black grouse (hen)', russian: 'Тетерев (тетёрка)' },
  osprey: { english: 'Osprey', russian: 'Скопа' },
  kingfisher: { english: 'Common kingfisher', russian: 'Обыкновенный зимородок' },
};
/** Three wolf and three bear dens spaced evenly along the far (north) edge of the forest, alternating, all well away from the starting trail. */
export const remoteDens: { kind: RemoteAnimalKind; x: number; z: number }[] = [
  { kind: 'wolf', x: -97, z: -55 },
  { kind: 'bear', x: -85, z: -97 },
  { kind: 'wolf', x: -28, z: -97 },
  { kind: 'bear', x: 28, z: -97 },
  { kind: 'wolf', x: -102, z: 100 },
  { kind: 'bear', x: 102, z: 100 },
];
export function isRemoteAnimal(kind: AnimalKind): kind is RemoteAnimalKind {
  return kind === 'wolf' || kind === 'bear';
}
export function remoteAnimalLocation(index: number, random: () => number): { x: number; z: number } {
  const den = remoteDens[index], clamp = (value: number) => Math.max(-102, Math.min(102, value));
  return { x: clamp(den.x + (random() - 0.5) * 8), z: clamp(den.z + (random() - 0.5) * 8) };
}
export const animalRules: Record<AnimalKind, { name: string; alert: number; flee: number; safe: number; speed: number }> = {
  ...savannaRules,
  ...insectRules,
  ...colonyRules,
  slug: { name: 'Nacktschnecke', alert: 0, flee: 0, safe: 0, speed: 0.018 },
  'orange-slug': { name: 'Rote Wegschnecke', alert: 0, flee: 0, safe: 0, speed: 0.018 },
  hare: { name: 'Feldhase', alert: 8.5, flee: 5.5, safe: 22, speed: 7.6 },
  'red-deer': { name: 'Rothirsch', alert: 12, flee: 7, safe: 28, speed: 6.5 },
  'roe-deer': { name: 'Reh', alert: 10, flee: 6, safe: 24, speed: 6 },
  'wild-boar': { name: 'Wildschwein', alert: 10, flee: 6, safe: 24, speed: 4.8 },
  'boar-piglet': { name: 'Frischling', alert: 10, flee: 6, safe: 24, speed: 4.4 },
  rodent: { name: 'Waldnager', alert: 5, flee: 2.5, safe: 10, speed: 2.4 },
  elk: { name: 'Elch', alert: 18, flee: 9, safe: 32, speed: 6.4 },
  'elk-calf': { name: 'Elchkalb', alert: 15, flee: 8, safe: 28, speed: 6.8 },
  'red-fox': { name: 'Rotfuchs', alert: 0, flee: 5.5, safe: 22, speed: 7.4 },
  'dark-fox': { name: 'Dunkler Fuchs', alert: 0, flee: 5.5, safe: 22, speed: 7.4 },
  wolf: { name: 'Wolf', alert: 16, flee: 8, safe: 0, speed: 0 },
  bear: { name: 'Brown bear', alert: 18, flee: 9, safe: 0, speed: 0 },
  hedgehog: { name: 'Igel', alert: 5, flee: 1, safe: 6.5, speed: 0.55 },
  'hedgehog-juvenile': { name: 'Jungigel', alert: 4.5, flee: 1, safe: 6, speed: 0.42 },
  tortoise: { name: 'Landschildkröte', alert: 6, flee: 3, safe: 9, speed: 0.5 },
  'pond-turtle': { name: 'Sumpfschildkröte', alert: 6, flee: 3, safe: 9, speed: 0.3 },
  // Beavers tolerate a quiet watcher beyond a few strides, so the walker can see them work; closer than `flee` they slap the water and dive.
  beaver: { name: 'Biber', alert: 5.5, flee: 3.2, safe: 9, speed: 0.9 },
  frog: { name: 'Wasserfrosch', alert: 6, flee: 1, safe: 8.5, speed: 1.8 },
  // Mirror crayfishThreat / crayfishFlee in crayfish.ts: it threatens with raised claws, then flips away tail first.
  crayfish: { name: 'Edelkrebs', alert: 1.7, flee: 0.95, safe: 3, speed: 0.9 },
  'grass-snake': { name: 'Ringelnatter', alert: 5, flee: 3, safe: 14, speed: 0.5 },
  'smooth-snake': { name: 'Schlingnatter', alert: 5, flee: 3, safe: 14, speed: 0.9 },
  adder: { name: 'Kreuzotter', alert: 5, flee: 3, safe: 14, speed: 0.7 },
  'whip-snake': { name: 'Pfeilnatter', alert: 5, flee: 3, safe: 14, speed: 1.2 },
  'sand-boa': { name: 'Sandboa', alert: 5, flee: 3, safe: 14, speed: 0.4 },
  cobra: { name: 'Zentralasiatische Kobra', alert: 5, flee: 3, safe: 14, speed: 0.8 },
  'sand-viper': { name: 'Sandrasselotter', alert: 5, flee: 3, safe: 14, speed: 0.9 },
  halys: { name: 'Halys-Grubenotter', alert: 5, flee: 3, safe: 14, speed: 0.6 },
  squirrel: { name: 'Red squirrel', alert: 7.5, flee: 3, safe: 20, speed: 3.2 },
  blackbird: { name: 'Common blackbird', alert: 6, flee: 3, safe: 13, speed: 7 },
  robin: { name: 'European robin', alert: 4.5, flee: 2.5, safe: 11, speed: 6 },
  'great-tit': { name: 'Great tit', alert: 4.5, flee: 2.5, safe: 11, speed: 7 },
  jay: { name: 'Eurasian jay', alert: 8, flee: 4.5, safe: 16, speed: 8 },
  woodpecker: { name: 'Great spotted woodpecker', alert: 7, flee: 4, safe: 15, speed: 7.5 },
  argali: { name: 'Archar', alert: 14, flee: 6.5, safe: 28, speed: 7 },
  'argali-lamb': { name: 'Archar-Lamm', alert: 12, flee: 5.5, safe: 26, speed: 6.5 },
  lynx: { name: 'Luchs', alert: 12, flee: 5.5, safe: 27, speed: 7.6 },
  'lynx-kitten': { name: 'Luchskater', alert: 9, flee: 4, safe: 22, speed: 6 },
  'snow-leopard': { name: 'Schneeleopard', alert: 14, flee: 6.5, safe: 30, speed: 8.5 },
  'bactrian-camel': { name: 'Trampeltier', alert: 0, flee: 0, safe: 0, speed: 1.6 },
  'bactrian-calf': { name: 'Trampeltier-Fohlen', alert: 0, flee: 0, safe: 0, speed: 2 },
  dromedary: { name: 'Dromedar', alert: 0, flee: 0, safe: 0, speed: 1.6 },
  'dromedary-calf': { name: 'Dromedar-Fohlen', alert: 0, flee: 0, safe: 0, speed: 2 },
  'scorpion-large': { name: 'Gelber Skorpion', alert: 0, flee: 0, safe: 0, speed: 0.2 },
  scorpion: { name: 'Skorpion', alert: 0, flee: 0, safe: 0, speed: 0.15 },
  'scorpion-small': { name: 'Kleiner Skorpion', alert: 0, flee: 0, safe: 0, speed: 0.1 },
  monitor: { name: 'Wüstenwaran', alert: 11, flee: 6, safe: 20, speed: 4.2 },
  agama: { name: 'Steppenagame', alert: 7, flee: 3.5, safe: 14, speed: 3.4 },
  tarantula: { name: 'Tarantel', alert: 4, flee: 1.6, safe: 8, speed: 1.1 },
  scarab: { name: 'Pillendreher', alert: 0, flee: 0, safe: 0, speed: 0.07 },
  'darkling-beetle': { name: 'Schwarzkäfer', alert: 0, flee: 0, safe: 0, speed: 0.14 },
  suslik: { name: 'Ziesel', alert: 10, flee: 6, safe: 20, speed: 5.2 },
  saiga: { name: 'Saiga', alert: 48, flee: 30, safe: 75, speed: 9.2 },
  'saiga-calf': { name: 'Saiga-Kalb', alert: 42, flee: 26, safe: 70, speed: 8 },
  'little-suslik': { name: 'Zwergziesel', alert: 14, flee: 8, safe: 22, speed: 5.4 },
  'steppe-marmot': { name: 'Steppenmurmeltier', alert: 20, flee: 10, safe: 30, speed: 4.6 },
  bustard: { name: 'Großtrappe', alert: 40, flee: 25, safe: 60, speed: 6.2 },
  'grey-heron': { name: 'Graureiher', alert: 22, flee: 12, safe: 40, speed: 0 },
  'great-egret': { name: 'Silberreiher', alert: 22, flee: 12, safe: 40, speed: 0 },
  'mallard-drake': { name: 'Stockente', alert: 20, flee: 11, safe: 36, speed: 0 },
  'mallard-duck': { name: 'Stockente', alert: 20, flee: 11, safe: 36, speed: 0 },
  'mute-swan': { name: 'Höckerschwan', alert: 14, flee: 7, safe: 22, speed: 0 },
  'swan-cygnet': { name: 'Schwanenküken', alert: 14, flee: 7, safe: 22, speed: 0 },
  otter: { name: 'Fischotter', alert: 18, flee: 8, safe: 30, speed: 0 },
  badger: { name: 'Dachs', alert: 12, flee: 6, safe: 24, speed: 0 },
  partridge: { name: 'Rebhuhn', alert: 14, flee: 7, safe: 28, speed: 0 },
  'black-grouse': { name: 'Birkhahn', alert: 16, flee: 8, safe: 30, speed: 0 },
  'black-grouse-hen': { name: 'Birkhuhn', alert: 16, flee: 8, safe: 30, speed: 0 },
  osprey: { name: 'Fischadler', alert: 0, flee: 0, safe: 0, speed: 0 },
  kingfisher: { name: 'Eisvogel', alert: 12, flee: 6, safe: 24, speed: 0 },
};

export interface AnimalInstance {
  kind: AnimalKind;
  /** Piglets follow this boar. */
  mother?: AnimalInstance;
  mesh: THREE.Group;
  mood: AnimalMood;
  direction: THREE.Vector3;
  phase: number;
  home: THREE.Vector3;
  resting?: Bush;
  nextFlightAt?: number;
  nextSongAt?: number;
  flight?: { curve: THREE.CatmullRomCurve3; progress: number; duration: number };
  treeTarget?: THREE.Vector3;
  wander?: IdleWander;
  browse?: BrowseState;
  /** Wolf/bear searching state: seconds left in a sniffing pause. */
  prowl?: { pause: number; homing?: boolean; side?: 1 | -1 };
  climbing?: boolean;
  warning?: { elapsed: number; calls: number; complete?: boolean };
  /** A wolf or bear that has finished roaring and is charging the walker. */
  charge?: { time: number; leap?: { t: number; fromX: number; fromZ: number; toX: number; toZ: number } };
  /** Set while the animal is part of a hunt (`hunt-world.ts`), which then moves and poses it instead of the ordinary update. */
  hunt?: boolean;
  hedgehog?: HedgehogBehavior;
  rooting?: RootingState;
  tortoise?: { target: THREE.Vector3; until: number; hidden: boolean; refuge?: Bush; leaveAt?: number };
  squirrel?: { state: 'ground' | 'running' | 'climbing' | 'branch' | 'perched'; descending?: boolean; perchedAt?: number; forage?: SquirrelForage; trunk: THREE.Vector3; perch: THREE.Vector3; calls: number; nextCallAt: number; climb?: { surface: TreeClimbSurface; route: BarkRoute; matrix: THREE.Matrix4; inverse: THREE.Matrix4; segment: number; progress: number; /** Route length to skip at once (m): a squirrel that leapt onto the trunk starts that far up. */ skip?: number }; /** The jump onto the trunk at the end of a dash. */ leap?: { from: THREE.Vector3; t: number; height: number; duration: number } };
}

/** What a ground squirrel is doing with acorns; `activity` drives its pose, `holding` shows the acorn in its mouth. */
export interface SquirrelForage {
  task: 'idle' | 'seek' | 'grab' | 'dig-up' | 'eat' | 'carry' | 'bury';
  until: number; startedAt: number; nextSearchAt: number; target: THREE.Vector3;
  acorn?: Acorn; holding: boolean; activity?: SquirrelActivity; progress: number;
}

/** Every animal that reacts to the walker calls this many times before it leaves. */
export const animalWarningCalls = 3;
export const animalCallDuration = 2;
export class AnimalDiscoveries {
  readonly individuals = new Set<AnimalInstance>();
  readonly counts = new Map<AnimalKind, number>();
  get score(): number { return this.individuals.size * 5; }
  discover(animal: AnimalInstance): boolean {
    if (this.individuals.has(animal)) return false;
    this.individuals.add(animal);
    this.counts.set(animal.kind, (this.counts.get(animal.kind) ?? 0) + 1);
    animal.mesh.userData.discovered = true;
    return true;
  }
  reset(): void {
    for (const animal of this.individuals) delete animal.mesh.userData.discovered;
    this.individuals.clear(); this.counts.clear();
  }
}
export const animalCallInterval = 2.35;
export const birdSongInterval = 5;
/** Uneven pause before a bird sings again: mostly long, skewed short-to-long, sometimes a quick answering phrase. */
export function birdSongDelay(random: () => number = Math.random): number {
  return random() < 0.2 ? 1.5 + random() * 2 : 4 + 22 * random() ** 1.6;
}

/** Wolves, bears and snow leopards hold their ground, warn three times and then charge rather than flee. */
export function isChargingAnimal(kind: AnimalKind): boolean { return isRemoteAnimal(kind) || kind === 'snow-leopard' || isSavannaDanger(kind); }

export function advanceAnimalWarning(animal: AnimalInstance, distance: number, delta: number): boolean {
  const next = nextAnimalMood(animal.kind, animal.mood, distance);
  const remote = isChargingAnimal(animal.kind);
  const totalCalls = animalWarningCalls;
  if (animal.warning) {
    if (animal.warning.complete) return false;
    animal.warning.elapsed += delta;
    const call = animal.warning.calls < totalCalls && animal.warning.elapsed >= animal.warning.calls * animalCallInterval;
    if (call) animal.warning.calls++;
    if (animal.warning.elapsed >= (totalCalls - 1) * animalCallInterval + (animal.kind === 'wild-boar' || animal.kind === 'boar-piglet' ? warningDigStart + warningDigLength : animalCallDuration)) {
      if (remote) animal.warning.complete = true;
      else { animal.warning = undefined; animal.mood = 'fleeing'; }
    } else animal.mood = remote ? 'roaring' : 'alert';
    return call;
  }
  if ((remote && next === 'roaring') || (!remote && next === 'fleeing' && animal.mood !== 'fleeing')) {
    animal.warning = { elapsed: 0, calls: 1 };
    animal.mood = remote ? 'roaring' : 'alert';
    return true;
  }
  animal.mood = next;
  return false;
}

export function nextAnimalMood(kind: AnimalKind, current: AnimalMood, distance: number): AnimalMood {
  if (isSlug(kind) || isFearless(kind)) return 'idle';
  const rule = animalRules[kind];
  if (isRemoteAnimal(kind)) return distance < rule.flee ? 'roaring' : distance < rule.alert ? 'alert' : 'hidden';
  if (kind === 'snow-leopard' || isSavannaDanger(kind)) return distance < rule.flee ? 'roaring' : distance < rule.alert ? 'alert' : 'idle';
  if (distance < rule.flee || (current === 'fleeing' && distance < rule.safe)) return 'fleeing';
  return distance < rule.alert ? 'alert' : 'idle';
}

function furTexture(color: string, seed: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const context = canvas.getContext('2d')!;
  context.fillStyle = color;
  context.fillRect(0, 0, 256, 256);
  let state = seed;
  const random = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
  for (let index = 0; index < 14000; index++) {
    context.strokeStyle = random() > 0.5 ? `rgba(255,235,199,${random() * 0.2})` : `rgba(20,18,13,${random() * 0.3})`;
    const x = random() * 256, y = random() * 256;
    context.beginPath(); context.moveTo(x, y); context.lineTo(x + random() * 2, y + 3 + random() * 7); context.stroke();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function createDetailedAnimal(kind: Exclude<AnimalKind, 'rodent' | 'slug' | 'orange-slug'>, animal: THREE.Group, variant: ElkVariant = {}): THREE.Group {
  // Scanned meshes, when loaded, stand in for the procedural mammals (birds and squirrels are handled separately).
  if (kind === 'hare' && dressRiggedHare(animal)) return animal;
  const photo = isBird(kind) || kind === 'squirrel' ? undefined : createPhotoWildlife(kind, !!variant.cow);
  if (photo) { dressPhotoAnimal(animal, photo, kind); return animal; }
  if (kind === 'squirrel' && (dressRiggedSquirrel(animal) || dressPhotoSquirrel(animal))) return animal;
  const head = new THREE.Group(); animal.add(head);
  const rig = createRig(animal, head);
  if (isBird(kind)) buildBird(rig, kind, birdSpecies[kind]);
  else if (kind === 'red-deer' || kind === 'roe-deer') buildDeer(rig, kind === 'roe-deer');
  else if (isElk(kind)) buildElk(rig, { ...variant, calf: kind === 'elk-calf' });
  else if (kind === 'hare') buildHare(rig);
  else if (isFox(kind)) buildFox(rig, kind === 'dark-fox');
  else if (kind === 'wolf') buildWolf(rig);
  else if (kind === 'bear') buildBear(rig);
  else if (kind === 'wild-boar' || kind === 'boar-piglet') buildBoar(rig, kind === 'boar-piglet');
  else buildSquirrel(rig);
  if (kind === 'roe-deer') animal.scale.setScalar(0.62);
  if (kind === 'elk-calf') animal.scale.setScalar(0.5);
  if (kind === 'boar-piglet') animal.scale.setScalar(0.42);
  if (isFox(kind)) animal.scale.setScalar(1.25);
  if (isBird(kind) && hasBirdPhoto(kind)) attachBirdPhoto(kind, animal, new THREE.Box3().setFromObject(animal).max.y, { head, jaw: head.userData.jaw });
  if (isBird(kind)) animal.scale.setScalar(birdSpecies[kind].size);
  animal.userData.legs = rig.legs; animal.userData.head = head; animal.userData.jaw = head.userData.jaw;
  return animal;
}

export function createAnimal(kind: Exclude<AnimalKind, 'rodent'>, variant: ElkVariant = {}): THREE.Group {
  const animal = new THREE.Group();
  animal.name = animalRules[kind].name;
  if (kind === 'tortoise') { const tortoise = createTortoise(); tortoise.scale.setScalar(0.75); return tortoise; }
  if (isHedgehog(kind)) return createHedgehog(kind === 'hedgehog-juvenile');
  if (kind === 'pond-turtle') { animal.add(createTurtle()); return animal; }
  if (kind === 'beaver') { animal.add(createBeaver()); return animal; }
  if (kind === 'frog') return createFrog();
  // Crayfish are built and posed by crayfish.ts; this empty group only stands in where a generic animal is asked for.
  if (kind === 'crayfish') return animal;
  if (isSnake(kind)) { animal.add(createSnake(kind)); return animal; }
  if (!isSlug(kind)) return createDetailedAnimal(kind, animal, variant);
  const color = kind === 'slug' ? '#30251d' : kind === 'orange-slug' ? '#ff7418' : '#897761';
  const coat = new THREE.MeshStandardMaterial({ color: '#ffffff', map: furTexture(color, kind.length * 8731), roughness: isSlug(kind) ? 0.38 : 0.95 });
  const dark = new THREE.MeshStandardMaterial({ color: '#27261f', roughness: 0.75 });
  const pale = new THREE.MeshStandardMaterial({ color: '#cbbda3', roughness: 0.95 });
  const eye = new THREE.MeshStandardMaterial({ color: '#15160e', roughness: 0.18 });
  const ellipsoid = (parent: THREE.Object3D, position: number[], scale: number[], material = coat) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), material);
    mesh.position.set(...position as [number, number, number]);
    mesh.scale.set(...scale as [number, number, number]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const segment = (parent: THREE.Object3D, start: number[], end: number[], radius: number, material = coat, tip = radius * 0.72) => {
    const first = new THREE.Vector3(...start as [number, number, number]);
    const second = new THREE.Vector3(...end as [number, number, number]);
    const difference = second.clone().sub(first);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(tip, radius, difference.length(), 12), material);
    mesh.position.copy(first).add(second).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), difference.normalize());
    mesh.castShadow = true;
    parent.add(mesh);
  };
  if (isSlug(kind)) {
    animal.scale.setScalar(0.6);
    ellipsoid(animal, [0, 0.027, 0], [0.026, 0.025, 0.105]);
    ellipsoid(animal, [0, 0.035, 0.055], [0.023, 0.023, 0.035]);
    ellipsoid(animal, [0, 0.012, -0.035], [0.028, 0.009, 0.095], pale);
    for (const side of [-1, 1]) {
      segment(animal, [side * 0.009, 0.048, 0.075], [side * 0.021, 0.071, 0.097], 0.0017, coat);
      ellipsoid(animal, [side * 0.021, 0.071, 0.097], [0.002, 0.002, 0.002], eye);
    }
    return animal;
  }
  return animal;
}

export const idleWanderRules: Partial<Record<AnimalKind, { speed: number; radius: number; graze: boolean; grazeChance?: number; walkChance?: number; roam?: boolean }>> = {
  hare: { speed: 0.9, radius: 8, graze: true, grazeChance: 0.5, walkChance: 0.9 },
  'red-deer': { speed: 0.82, radius: 14, graze: true, grazeChance: 0.45, walkChance: 1 },
  elk: { speed: 0.85, radius: 15, graze: true, grazeChance: 0.45, walkChance: 1 },
  'elk-calf': { speed: 0.95, radius: 12, graze: true, grazeChance: 0.4, walkChance: 1 },
  'roe-deer': { speed: 0.82, radius: 13, graze: true, grazeChance: 0.45, walkChance: 1 },
  'wild-boar': { speed: 0.7, radius: 8, graze: true, grazeChance: 0.6, walkChance: 0.9 },
  // Piglets scamper around their mother (their home is her position) a little faster than she walks.
  'boar-piglet': { speed: 1.1, radius: 2.4, graze: true, grazeChance: 0.5, walkChance: 1 },
  rodent: { speed: 0.55, radius: 4, graze: false },
  squirrel: { speed: 1, radius: 4, graze: false },
  'red-fox': { speed: 1.15, radius: 14, graze: true, grazeChance: 0.62, walkChance: 0.9, roam: true },
  'dark-fox': { speed: 1.15, radius: 14, graze: true, grazeChance: 0.62, walkChance: 0.9, roam: true },
};
// How far the neck (and the skull relative to the neck) bows while an animal feeds.
const grazePose: Partial<Record<AnimalKind, { neck: number; skull: number; drop: number; reach: number }>> = {
  elk: { neck: 0.8, skull: -0.1, drop: 0.44, reach: 0.55 }, 'elk-calf': { neck: 0.8, skull: -0.1, drop: 0.44, reach: 0.55 },
  hare: { neck: 0.9, skull: 0, drop: 0.1, reach: 0.03 }, 'red-deer': { neck: 1.2, skull: -0.3, drop: 0.4, reach: 0.12 }, 'roe-deer': { neck: 1.15, skull: -0.3, drop: 0.38, reach: 0.1 },
  'wild-boar': { neck: 0.85, skull: 0.2, drop: 0.1, reach: 0.05 }, 'boar-piglet': { neck: 0.6, skull: 0.15, drop: 0.03, reach: 0.02 }, 'red-fox': { neck: 1.1, skull: 0.25, drop: 0.12, reach: 0.04 }, 'dark-fox': { neck: 1.1, skull: 0.25, drop: 0.12, reach: 0.04 },
};

export interface IdleWander { mode: 'rest' | 'walk' | 'graze'; until: number; target: THREE.Vector3; stills: number; facing?: number; turnAt?: number }

const wrapPi = (angle: number): number => THREE.MathUtils.euclideanModulo(angle + Math.PI, Math.PI * 2) - Math.PI;

/**
 * Turns an animal's body toward heading `wanted` the way a live animal does: the angular speed builds up and eases off (no sudden start or stop),
 * capped by its size, and the angle still to go is kept in `userData.turnRemaining` so `animateAnimal` can swing the head ahead of the body first.
 * Returns the angle still to go (radians, signed). Without time passing (`delta <= 0`) it just faces the heading.
 */
export function turnAnimal(animal: AnimalInstance, wanted: number, delta: number, speedScale = 1): number {
  const mesh = animal.mesh, data = mesh.userData;
  // Animals that turn to face the walker do not all look at them the same way: each keeps its own small offset to one side or the other.
  if (animal.mood === 'alert') wanted += viewerFacingOffset(Math.floor(animal.phase * 0.83) % 5, animal.phase);
  const diff = wrapPi(wanted - mesh.rotation.y);
  if (delta <= 0) { mesh.rotation.y += diff; data.turnRate = 0; data.turnRemaining = 0; data.pivotRate = 0; return 0; }
  const kind = animal.kind, top = speedScale * (isBird(kind) ? 4.5 : kind === 'hare' ? 3.8 : isElk(kind) || kind === 'bear' || kind === 'wild-boar' || kind === 'red-deer' ? 1.7 : 2.6), accel = top * 3.2;
  let rate = (data.turnRate as number | undefined) ?? 0;
  // Brake so the turn ends exactly on the heading.
  const desired = Math.sign(diff) * Math.min(top, Math.sqrt(2 * accel * 0.7 * Math.abs(diff)));
  rate += THREE.MathUtils.clamp(desired - rate, -accel * delta, accel * delta);
  let step = rate * delta;
  if (Math.abs(step) >= Math.abs(diff)) { step = diff; rate = 0; }
  mesh.rotation.y += step; data.turnRate = rate; data.pivotRate = delta > 0 ? step / delta : 0;
  return data.turnRemaining = wrapPi(wanted - mesh.rotation.y);
}

/** Lets an undisturbed animal alternate between standing, feeding and short walks around its home. Returns true while it walked this frame. */
export function advanceIdleWander(animal: AnimalInstance, elapsed: number, delta: number, random: () => number, blocked: (point: THREE.Vector3) => boolean): boolean {
  const rule = idleWanderRules[animal.kind];
  if (!rule || delta <= 0) return false;
  const position = animal.mesh.position;
  let wander = animal.wander;
  if (!wander) {
    wander = animal.wander = { mode: 'rest', until: elapsed + 1 + random() * 4, target: position.clone(), stills: 1 };
    if (animal.kind !== 'squirrel') animal.home.copy(position);
  }
  if (elapsed >= wander.until) {
    // Never stand around for more than two pauses in a row.
    if (wander.mode !== 'walk' && (wander.stills >= 2 || random() < (rule.walkChance ?? 0.75))) {
      // Roaming animals drift their home along with them and pick a target whose straight path is clear (no stream or obstacle in the way), so they do not circle one spot.
      if (rule.roam) animal.home.lerp(position, 0.8);
      const tries = rule.roam ? 16 : 1;
      for (let attempt = 0; attempt < tries; attempt++) {
        const angle = random() * Math.PI * 2, distance = rule.roam ? (attempt < 8 ? rule.radius * (0.6 + random() * 0.4) : 2.5 + random() * 3) : rule.radius * (0.3 + random() * 0.7);
        wander.target.set(animal.home.x + Math.sin(angle) * distance, position.y, animal.home.z + Math.cos(angle) * distance);
        if (!rule.roam) break;
        let clear = true;
        for (let step = 1; step <= 6 && clear; step++) clear = !blocked(new THREE.Vector3(THREE.MathUtils.lerp(position.x, wander.target.x, step / 6), position.y, THREE.MathUtils.lerp(position.z, wander.target.z, step / 6)));
        if (clear) break;
      }
      wander.mode = 'walk'; wander.until = elapsed + 40; wander.stills = 0;
    } else {
      wander.mode = rule.graze && wander.mode === 'rest' ? 'graze' : 'rest'; wander.stills++;
      wander.until = elapsed + (wander.mode === 'graze' ? 5 + random() * 8 : 2.5 + random() * 5);
    }
  }
  if (wander.mode !== 'walk') {
    // Standing or feeding: shift the stance now and then, turning the whole body a little to one side or the other.
    if (elapsed >= (wander.turnAt ?? 0)) { const roll = Math.abs(Math.sin(elapsed * 12.9898 + animal.phase * 78.233)); wander.facing = animal.mesh.rotation.y + (roll - 0.5) * (wander.mode === 'graze' ? 1.1 : 2.2); wander.turnAt = elapsed + 3 + ((roll * 97) % 1) * 6; }
    if (wander.facing !== undefined) {
      turnAnimal(animal, wander.facing, delta, 0.55);
    }
    return false;
  }
  const toTarget = new THREE.Vector3(wander.target.x - position.x, 0, wander.target.z - position.z), remaining = toTarget.length();
  if (remaining < 0.3) {
    // Arrived: often stop to feed, otherwise just stand a moment.
    wander.mode = rule.graze && random() < (rule.grazeChance ?? 0.25) ? 'graze' : 'rest'; wander.stills = 1;
    wander.until = elapsed + (wander.mode === 'graze' ? 5 + random() * 8 : 2 + random() * 4);
    return false;
  }
  toTarget.divideScalar(remaining);
  // Roamers ease into the walk: they slow while the body is still swinging round toward the target instead of sliding sideways or snapping about.
  const pace = rule.roam ? THREE.MathUtils.clamp(Math.cos(wrapPi(Math.atan2(toTarget.x, toTarget.z) - animal.mesh.rotation.y)), 0.2, 1) : 1;
  const candidate = position.clone().addScaledVector(toTarget, rule.speed * delta * pace);
  if (blocked(candidate)) { wander.mode = 'rest'; wander.until = elapsed + 1.5 + random() * 2.5; wander.stills = rule.roam ? 2 : 1; return false; }
  position.x = candidate.x; position.z = candidate.z;
  turnAnimal(animal, Math.atan2(toTarget.x, toTarget.z), delta);
  return true;
}

/** A smooth, restless gaze: the head holds on one direction for a moment, then glances to another. Returns a yaw in [-amplitude, amplitude]. */
export function gazeYaw(elapsed: number, phase: number, amplitude: number, period = 3.1): number {
  const cycle = (elapsed + phase * 1.7) / period, index = Math.floor(cycle), progress = cycle - index;
  const target = (step: number) => Math.sin(step * 12.9898 + phase * 78.233) * amplitude;
  return THREE.MathUtils.lerp(target(index - 1), target(index), THREE.MathUtils.smoothstep(progress, 0, 0.18));
}

/** Short lift (0-1) now and then: a grazing animal raises its head to look about before bowing again. */
export function headLift(elapsed: number, phase: number): number {
  const period = 7 + (phase % 3), cycle = (elapsed + phase * 2.3) / period, progress = cycle - Math.floor(cycle);
  return THREE.MathUtils.smoothstep(progress, 0, 0.05) * (1 - THREE.MathUtils.smoothstep(progress, 0.2, 0.26));
}

/** Bird pecking: bursts of two or three quick dips of the head every few seconds. Returns 0-1. */
export function birdPeck(elapsed: number, phase: number): number {
  const period = 5.5, cycle = (elapsed + phase * 1.9) / period, progress = cycle - Math.floor(cycle);
  if (progress > 0.3) return 0;
  return Math.abs(Math.sin(progress / 0.3 * Math.PI * 3)) * Math.sin(progress / 0.3 * Math.PI);
}

/** Perched birds shift their stance every few seconds with a small hop and turn. */
export function birdIdleStance(elapsed: number, phase: number): { yaw: number; hop: number } {
  const period = 4.6, cycle = (elapsed + phase * 1.3) / period, index = Math.floor(cycle), progress = cycle - index;
  const target = (step: number) => Math.sin(step * 12.9898 + phase * 78.233) * 0.9;
  const settle = THREE.MathUtils.smoothstep(progress, 0, 0.07);
  return { yaw: THREE.MathUtils.lerp(target(index - 1), target(index), settle), hop: Math.sin(Math.min(1, progress / 0.07) * Math.PI) * 0.018 };
}

export const foxBoundRate = 9;
export const foxStandAngle = 1.2;
const foxStandDuration = 1.5;
/** Rear-up pose per calling animal: body pitch, forelimb swing (relative to body), head tilt share, stand time, jaw opening. */
const rearPose = {
  fox: { angle: foxStandAngle, front: -0.7, head: 0.75, duration: foxStandDuration, jaw: 0.35 },
  wolf: { angle: 1.4, front: 0.55, head: 0.4, duration: animalCallDuration, jaw: 0.6 },
  bear: { angle: 1.45, front: 0.75, head: 0.75, duration: animalCallDuration, jaw: 0.55 },
};
const rearPoseOf = (kind: AnimalKind) => kind === 'wolf' ? rearPose.wolf : kind === 'bear' ? rearPose.bear : rearPose.fox;

export function animateAnimal(animal: AnimalInstance, elapsed: number, moving: boolean, gait = 1): void {
  const wings = animal.mesh.userData.wings as THREE.Group[] | undefined;
  wings?.forEach(wing => {
    const side = wing.userData.side as number, roll = wing.userData.roll as THREE.Group;
    wing.rotation.set(0, moving ? 0 : side * 1.45, moving ? side * Math.sin(elapsed * 36) * 0.95 : 0);
    roll.rotation.x = moving ? 0 : -1.35 + Math.sin(elapsed * 2.1 + animal.phase) * 0.025;
  });
  if (animal.kind === 'squirrel') {
    const squirrelMixer = animal.mesh.userData.squirrelMixer as SquirrelMixer | undefined;
    if (squirrelMixer) animateRiggedSquirrel(animal, squirrelMixer, elapsed, moving, callMouth(animal, elapsed));
    else animateSquirrel(animal, elapsed, moving, callMouth(animal, elapsed));
    animateEars(animal, elapsed); return;
  }
  const legs = animal.mesh.userData.legs as { pivot: THREE.Group; phase: number; lower?: THREE.Object3D }[] | undefined;
  const rear = animal.mesh.userData.rear as THREE.Group | undefined;
  let standing = 0;
  // A body that turns on the spot (the walk flag is off) shuffles its feet and swings the neck round, and does not spin on frozen legs. `pivotRate` is set by `turnAnimal` and used up here.
  // Animals that are steered some other way (a tortoise, a roaring wolf) are caught by watching their heading change from frame to frame.
  const data0 = animal.mesh.userData, yawNow = animal.mesh.rotation.y, yawBefore = data0.yawSeen as number | undefined, timeBefore = data0.yawSeenAt as number | undefined;
  const measured = yawBefore !== undefined && timeBefore !== undefined && elapsed - timeBefore > 1e-4 && elapsed - timeBefore < 0.5 ? Math.atan2(Math.sin(yawNow - yawBefore), Math.cos(yawNow - yawBefore)) / (elapsed - timeBefore) : 0;
  data0.yawSeen = yawNow; data0.yawSeenAt = elapsed;
  const steered = (data0.pivotRate as number | undefined) ?? 0, pivotRate = steered !== 0 || isBird(animal.kind) ? steered : measured; data0.pivotRate = 0;
  const turn = turnPose({ yawRate: pivotRate, speed: moving ? 1 : 0, length: animal.kind === 'bear' || isElk(animal.kind) ? 2 : 1 }), pivoting = !moving && turn.pivot && !isSlug(animal.kind);
  const rearing = rearPoseOf(animal.kind);
  // The feet keep stepping a moment after the turn rate drops under the threshold, and ease off, rather than freezing in mid-stride.
  {
    const data = animal.mesh.userData, previous = data.stepTime as number | undefined;
    const blend = previous === undefined || elapsed < previous ? 1 : 1 - Math.exp(-(elapsed - previous) * 6);
    data.stepAmount = THREE.MathUtils.lerp((data.stepAmount as number | undefined) ?? 0, pivoting ? turn.stepScale : 0, blend); data.stepTime = elapsed;
    if (pivoting) data.stepYaw = pivotRate;
  }
  const shuffle = moving ? 0 : (animal.mesh.userData.stepAmount as number), stepYaw = (animal.mesh.userData.stepYaw as number | undefined) ?? 1;
  if (rear) {
    const previous = animal.mesh.userData.rearTime as number | undefined;
    const towering = animal.kind === 'wolf' || animal.kind === 'bear';
    // Wolves and bears stay up on their hind legs for the whole warning; other callers rise only while calling.
    // A fox first turns to face the walker on its four feet, and only then rises: its first rise counts from the moment it faces the walker.
    const data = animal.mesh.userData, warning = animal.warning && !animal.warning.complete ? animal.warning : undefined;
    if (!warning) data.facedAt = undefined;
    else if (data.facedAt === undefined && (towering || Math.abs((data.turnRemaining as number | undefined) ?? 0) < 0.5)) data.facedAt = warning.elapsed;
    const start = warning && warning.elapsed < animalCallInterval ? (data.facedAt as number | undefined) ?? Infinity : 0;
    const target = warning && warning.elapsed >= start && (towering || (warning.elapsed - start) % animalCallInterval < rearing.duration) ? 1 : 0;
    const blend = previous === undefined || elapsed < previous ? 1 : 1 - Math.exp(-(elapsed - previous) * 7);
    standing = THREE.MathUtils.lerp((animal.mesh.userData.rearBlend as number | undefined) ?? 0, target, blend);
    animal.mesh.userData.rearBlend = standing; animal.mesh.userData.rearTime = elapsed;
    rear.rotation.x = -rearing.angle * standing;
    // Wolves and bears straighten the hind legs and stretch up to full height.
    if (animal.kind === 'wolf' || animal.kind === 'bear') rear.position.y = 0.13 * standing;
  }
  // A small forest bird in the air draws its legs back under the belly and tail instead of holding them as if it stood on a branch.
  for (const hip of (animal.mesh.userData.birdLegs as THREE.Group[] | undefined) ?? []) hip.rotation.x = animal.flight ? 1.85 : 0;
  const birdLegWatch = isBird(animal.kind) ? birdWatch(elapsed, animal.phase, (animal.mesh.userData.watchAttention as number | undefined) ?? 0) : birdWatch(0, 0, 0);
  for (const [legIndex, leg] of (legs ?? []).entries()) {
    const bounding = isFox(animal.kind) && animal.mood === 'fleeing' && moving, bound = leg.pivot.userData.boundPhase as number | undefined;
    if (bounding && bound !== undefined) { leg.pivot.rotation.x = Math.sin(elapsed * foxBoundRate + bound) * 0.95; if (leg.lower) leg.lower.rotation.x = Math.max(0, -Math.cos(elapsed * foxBoundRate + bound)) * 0.9; continue; }
    const stride = elapsed * (moving ? (animal.kind === 'hare' ? 19 : 13) * gait : 4 + 5 * turn.phaseRate) + leg.phase;
    const swing = moving ? 1 : shuffle * 0.6;
    leg.pivot.rotation.x = Math.sin(stride) * 0.62 * Math.sqrt(moving ? gait : 1) * swing;
    // Turning on the spot: each foot lifts and steps sideways along the circle round the body (front and hind feet in opposite directions), so the feet are re-placed instead of marching in place.
    // A foot on the ground travels against the body's turn: forward on one side, back on the other, and across for the front and hind pairs.
    leg.pivot.rotation.z = 0;
    if (!moving && swing > 0.001) {
      const at = leg.pivot.position, aside = Math.sign(-stepYaw * at.x) || 1, across = Math.sign(-stepYaw * at.z) || 1;
      leg.pivot.rotation.x = Math.sin(stride) * 0.3 * aside * shuffle;
      leg.pivot.rotation.z = Math.sin(stride) * 0.3 * across * shuffle;
    }
    if (isBird(animal.kind) && !moving) { const lift = legIndex % 2 ? birdLegWatch.stepR : birdLegWatch.stepL; leg.pivot.rotation.x += lift * 0.5; if (leg.lower) leg.lower.rotation.x -= lift * 0.7; }
    // A skinned leg folds at the knee or hock while it swings forward.
    if (leg.lower) leg.lower.rotation.x = Math.max(0, -Math.cos(stride)) * 0.85 * Math.sqrt(moving ? gait : 1) * swing;
    // Mid-leap the forelegs reach out ahead and the hind legs trail behind, stretched for the landing.
    const leaping = ((animal.mesh.userData.leapHeight as number | undefined) ?? 0) > 0.05;
    if (leaping) { const hindLeg = (leg.pivot.userData.boundPhase as number) > 1; leg.pivot.rotation.x = hindLeg ? 0.95 : -1.0; if (leg.lower) leg.lower.rotation.x = hindLeg ? 0.2 : 0; continue; }
    if (rear && standing > 0) {
      const hind = (leg.pivot.userData.boundPhase as number) > 1;
      leg.pivot.rotation.x = THREE.MathUtils.lerp(leg.pivot.rotation.x, hind ? rearing.angle : rearing.front, standing);
      if (hind && !leg.lower && (animal.kind === 'wolf' || animal.kind === 'bear')) leg.pivot.scale.set(1, 1 + 0.22 * standing, 1 - 0.85 * standing);
    }
  }
  const hareMixer = animal.mesh.userData.hareMixer as HareMixer | undefined;
  if (hareMixer) {
    const data = animal.mesh.userData;
    animateRiggedHare(animal.mesh, hareMixer, elapsed, { moving, gait, mood: animal.mood, graze: (data.grazeBlend as number | undefined) ?? 0, leaping: !!data.hareLeap });
  }
  const hareRig = animal.mesh.userData.hareRig as HareRig | undefined;
  if (hareRig) {
    // Blend in and out of the bound so a hare that stops settles back into its sitting pose instead of snapping to it.
    const data = animal.mesh.userData, previous = data.hareTime as number | undefined;
    const blend = previous === undefined || elapsed < previous ? 1 : 1 - Math.exp(-(elapsed - previous) * 9);
    const amount = THREE.MathUtils.lerp((data.hareAmount as number | undefined) ?? 0, moving ? 1 : 0, blend);
    data.hareAmount = amount; data.hareTime = elapsed;
    poseHare(hareRig, hareBound(hareTime(data, elapsed, moving), gait).u, amount);
  }
  const dig = digPose(animal, elapsed, animalCallInterval);
  if (dig) {
    // Pawing the ground: one forefoot rakes backwards with every stroke.
    const front = (legs ?? []).filter(leg => leg.pivot.userData.boundPhase === 0)[dig.side];
    if (front) front.pivot.rotation.x = -0.75 * dig.stroke;
  }
  const head = animal.mesh.userData.head as THREE.Group | undefined;
  if (head) {
    const pose = (animal.mesh.userData.grazePose as typeof grazePose[AnimalKind] | undefined) ?? grazePose[animal.kind];
    const previous = animal.mesh.userData.grazeTime as number | undefined, previousWatch = animal.mesh.userData.watchTime as number | undefined;
    const lifting = animal.wander?.mode === 'graze' ? headLift(elapsed, animal.phase) : 0;
    const target = animal.wander?.mode === 'graze' && animal.mood === 'idle' ? 1 - lifting * 0.85 : 0;
    const blend = previous === undefined || elapsed < previous ? 1 : 1 - Math.exp(-(elapsed - previous) * 2.2);
    const bow = THREE.MathUtils.lerp((animal.mesh.userData.grazeBlend as number | undefined) ?? 0, target, blend);
    animal.mesh.userData.grazeBlend = bow; animal.mesh.userData.grazeTime = elapsed;
    const rest = animal.mood === 'idle' ? 0.05 + Math.sin(elapsed * 0.5 + animal.phase) * 0.07 : -0.06;
    const scanning = isRemoteAnimal(animal.kind) && (animal.mood === 'alert' || animal.mood === 'hidden');
    // A watching elk turns its heavy head slowly from side to side.
    const watching = !isBird(animal.kind) && !isPredator(animal.kind) && !isSlug(animal.kind) && (animal.mood === 'alert' || !!animal.warning);
    const bird = isBird(animal.kind), calm = !scanning && !watching && !animal.flight && !rear && !dig && animal.mood !== 'fleeing';
    // Undisturbed or merely watchful animals never hold the head dead still: they glance about, birds in quick jerks.
    const glance = calm || (animal.mood === 'alert' && !scanning && !watching && !rear) ? gazeYaw(elapsed, animal.phase, bird ? 1.0 : animal.mood === 'alert' ? 0.28 : 0.55, bird ? 1.7 : 3.1) * (moving ? 0.35 : 1) * (1 - bow * 0.6) : 0;
    // Turning toward something: the head swings ahead of the body, and settles back as the body catches up.
    const turnLead = !scanning && !dig ? THREE.MathUtils.clamp(((animal.mesh.userData.turnRemaining as number | undefined) ?? 0) * 0.85, bird ? -1.15 : -0.7, bird ? 1.15 : 0.7) : 0;
    animal.mesh.userData.turnRemaining = 0;
    const scan = THREE.MathUtils.lerp(head.rotation.y, turnLead !== 0 ? turnLead + glance * 0.2 : scanning ? Math.sin(elapsed * 0.9 + animal.phase) * 0.6 : watching ? Math.sin(elapsed * 0.8 + animal.phase) * 0.26 + Math.sin(elapsed * 0.33 + animal.phase * 2) * 0.12 : glance, 0.12);
    // A bird that watches the walker sways and cocks its head and nods; `watching` is read by the perch code for hops and foot shifts.
    const watchWanted = bird && !moving && !animal.flight && (animal.mood === 'alert' || !!animal.warning) ? 1 : 0;
    const watchBlend = previousWatch === undefined || elapsed < previousWatch ? 1 : 1 - Math.exp(-(elapsed - previousWatch) * 3);
    const attention = THREE.MathUtils.lerp((animal.mesh.userData.watchAttention as number | undefined) ?? 0, watchWanted, watchBlend);
    animal.mesh.userData.watchAttention = attention; animal.mesh.userData.watchTime = elapsed;
    const watchPose = birdWatch(elapsed, animal.phase, attention);
    head.rotation.y = scan + watchPose.yaw * 0.7;
    head.rotation.z = watchPose.tilt;
    head.rotation.x = rest + (scanning ? 0.22 + Math.sin(elapsed * 0.55 + animal.phase * 2) * 0.14 : 0) + (watching ? -0.12 + Math.sin(elapsed * 0.6 + animal.phase) * 0.07 : 0) + (pose ? bow * pose.neck : 0) + (rear ? standing * rearing.angle * rearing.head : 0) + (dig ? dig.bow * 0.9 + dig.stroke * 0.55 : 0) + (bird && calm && !moving ? birdPeck(elapsed, animal.phase) * 0.7 : 0) + watchPose.nod + ((animal.mesh.userData.hareRig as HareRig | undefined)?.neckLift ?? 0);
    if (dig) head.rotation.y = dig.sweep * dig.stroke;
    // Feeding lowers the whole head and neck base toward the grass, not just the angle.
    const home = (head.userData.restPosition ??= head.position.clone()) as THREE.Vector3;
    head.position.set(home.x, home.y - (pose ? bow * pose.drop : 0) - (dig ? dig.stroke * 0.14 : 0), home.z + (pose ? bow * pose.reach : 0) + (dig ? dig.stroke * 0.08 : 0));
    const skull = head.userData.skull as THREE.Group | undefined;
    if (skull && pose) skull.rotation.x = (head.userData.skullRest as number) + bow * pose.skull + (dig ? dig.stroke * 0.25 : 0);
  }
  const jaw = animal.mesh.userData.jaw as THREE.Object3D | undefined;
  if (jaw) {
    const snarling = (animal.kind === 'wolf' || animal.kind === 'bear') && animal.warning && !animal.warning.complete ? 0.8 : 0;
    const held = animal.mesh.userData.charging ? 1 : animal.mood === 'roaring' && !animal.warning ? 0.6 : snarling;
    const limit = (animal.kind === 'wolf' || animal.kind === 'bear' || isFox(animal.kind) ? rearing.jaw : (jaw.userData.max as number | undefined) ?? 0.4) * (animal.mesh.userData.photo ? 0.62 : 1);
    // Chewing: a quick small champing of the jaw while a deer or elk eats a mushroom.
    const chew = animal.browse?.task === 'eat' ? (0.55 + 0.45 * Math.sin(elapsed * 9)) * 0.14 : 0;
    jaw.rotation.x = Math.max(Math.max(callMouth(animal, elapsed), held) * limit, chew);
    const mouth = head?.userData.mouth as THREE.Object3D[] | undefined;
    if (mouth) for (const part of mouth) part.visible = jaw.rotation.x > 0.08;
    const seam = head?.userData.seam as THREE.Material | undefined;
    if (seam) seam.visible = jaw.rotation.x <= 0.08;
  }
  animateIdleLife(animal, elapsed, moving);
  (animal.mesh.userData.hybrid as ((flying: boolean, wet: boolean) => void) | undefined)?.(!!animal.flight, false);
  animateEars(animal, elapsed);
}

/** How wide the mouth is (0-1) at `elapsed`: each cry swells open and shuts again, with the syllables of the call. */
export function callMouth(animal: AnimalInstance, elapsed: number): number {
  const at = animal.mesh.userData.callAt as number | undefined;
  if (at === undefined) return 0;
  const repeats = (animal.mesh.userData.callRepeats as number | undefined) ?? 1, bird = isBird(animal.kind);
  const slow = animal.kind === 'wolf' || animal.kind === 'bear' || animal.kind === 'red-deer' || animal.kind === 'roe-deer' || isElk(animal.kind);
  const length = bird ? 1.6 : animalCallDuration;
  for (let call = 0; call < repeats; call++) {
    const t = elapsed - at - call * animalCallInterval;
    if (t < 0 || t >= length) continue;
    const envelope = Math.sin(Math.PI * t / length) ** 0.5, syllables = 0.5 + 0.5 * Math.abs(Math.sin(t * (bird ? 19 : slow ? 2.2 : 8.5) + animal.phase));
    return envelope * (slow ? 0.7 + 0.3 * syllables : 0.35 + 0.65 * syllables);
  }
  return 0;
}

/** Ears prick forward and swivel on their own while an animal watches the walker, with the odd quick flick. */
export function animateEars(animal: AnimalInstance, elapsed: number): void {
  const head = animal.mesh.userData.head as THREE.Group | undefined;
  const ears = head?.userData.ears as { pivot: THREE.Group; side: number; gain: number }[] | undefined;
  if (!ears) return;
  const previous = animal.mesh.userData.earTime as number | undefined;
  const watching = animal.mood === 'alert' || animal.mood === 'roaring' || !!animal.warning ? 1 : animal.mood === 'fleeing' ? 0.35 : 0.12;
  const blend = previous === undefined || elapsed < previous ? 1 : 1 - Math.exp(-(elapsed - previous) * 4);
  const attention = THREE.MathUtils.lerp((animal.mesh.userData.earAttention as number | undefined) ?? 0, watching, blend);
  animal.mesh.userData.earAttention = attention; animal.mesh.userData.earTime = elapsed;
  ears.forEach(({ pivot, side, gain }, index) => {
    const rest = pivot.userData.rest as THREE.Euler, phase = animal.phase * 3.1 + index * 2.37 + 1;
    const scan = Math.sin(elapsed * 0.9 + phase) * 0.16 + Math.sin(elapsed * 2.3 + phase * 1.7) * 0.07;
    const flick = Math.max(0, Math.sin(elapsed * 1.15 + phase * 2.9)) ** 16 * Math.sin(elapsed * 34 + phase) * 0.22;
    // A running hare lays its ears back along its neck.
    const back = ((animal.mesh.userData.hareMixer as HareMixer | undefined)?.earsBack ?? 0) * 1.15;
    pivot.rotation.set(rest.x - 0.16 * attention * gain + Math.sin(elapsed * 1.1 + phase) * 0.07 * attention * gain - back, rest.y, rest.z + side * (scan + flick) * attention * gain * (1 - back * 0.6));
  });
}

export function animalMovement(kind: AnimalKind, mood: AnimalMood, away: THREE.Vector3, elapsed: number, phase: number): { direction: THREE.Vector3; speed: number } {
  const direction = away.clone().setY(0);
  if (direction.lengthSq() < 0.0001) direction.set(Math.sin(phase), 0, Math.cos(phase));
  direction.normalize();
  if (isSlug(kind) || isRemoteAnimal(kind) || (mood !== 'alert' && mood !== 'fleeing')) return { direction, speed: 0 };
  direction.applyAxisAngle(new THREE.Vector3(0, 1, 0), mood === 'fleeing' ? Math.sin(elapsed * 1.05 + phase) * 0.43 + Math.sin(elapsed * 0.37 + phase * 1.7) * 0.18 : Math.sin(elapsed * 0.9 + phase) * 0.65);
  return { direction, speed: mood === 'fleeing' ? animalRules[kind].speed : (kind === 'rodent' ? 0.13 : 0.28) * (0.75 + 0.25 * Math.sin(elapsed * 1.7 + phase)) };
}