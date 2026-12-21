import { desertAmount } from './desert';
import { steppeAmount } from './steppe';
import { savannaAmount } from './savanna';
import { shoreDistance } from './lake';
import { bogBlend } from './bog';
import { inMountainArea, zoneAt } from './mountain';

/**
 * Where the walker stands, as weights 0-1 for each kind of country. Drives the ambient bed (wind, leaves, grass, lapping water) and which
 * distant animals and birds are heard, so each part of the map sounds like the place it is.
 */
export interface Regions {
  /** Tree cover: leaves rustle and woodland birds sing. */
  forest: number;
  lake: number;
  /** Nearness to the waterline (lapping of small waves, reeds), 0-1. */
  shore: number;
  bog: number;
  steppe: number;
  desert: number;
  /** African savanna east of the desert. */
  savanna: number;
  /** Mountain flanks (meadow, shrub, forest); `alpine` is the bare rock and snow above them. */
  mountain: number;
  alpine: number;
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

export function regionsAt(x: number, z: number): Regions {
  const desert = desertAmount(x, z), steppe = steppeAmount(x, z), bog = bogBlend(x, z), savanna = savannaAmount(x, z);
  const shoreGap = shoreDistance(x, z), lake = shoreGap < 0 ? 1 : 1 / (1 + (shoreGap / 30) ** 2), shore = shoreGap < 0 ? 1 : 1 / (1 + (shoreGap / 8) ** 2);
  const zone = inMountainArea(x, z) ? zoneAt(x, z) : null;
  const alpine = zone === 'rock' || zone === 'snow' ? 1 : zone === 'meadow' ? 0.35 : 0;
  const mountain = zone ? 1 : 0;
  const trees = zone ? (zone === 'forest' ? 1 : zone === 'shrub' ? 0.3 : zone === 'meadow' ? 0.08 : 0) : 1;
  const forest = clamp01(trees * (1 - desert) * (1 - steppe) * (1 - savanna * 0.8) * (1 - 0.75 * clamp01(lake * 1.2)));
  return { forest, lake, shore, bog, steppe, desert, savanna, mountain, alpine };
}

export type AmbientVoice =
  | { kind: 'call'; animal: string }
  | { kind: 'desert'; sound: 'bactrian-bleat' | 'dromedary-groan' | 'suslik-whistle' }
  | { kind: 'highland'; sound: 'argali-bleat' }
  | { kind: 'eagle' };

const call = (...animals: string[]): AmbientVoice[] => animals.map(animal => ({ kind: 'call', animal }));

/** Distant voices per country: only animals that live there. `every` is the usual gap in seconds between calls from that country. */
export const ambientVoices: Record<keyof Pick<Regions, 'forest' | 'lake' | 'bog' | 'steppe' | 'desert' | 'savanna' | 'mountain' | 'alpine'>, { every: number; voices: AmbientVoice[] }> = {
  forest: { every: 9, voices: call('blackbird', 'robin', 'great-tit', 'jay', 'woodpecker', 'blackbird', 'robin', 'squirrel') },
  lake: { every: 10, voices: call('grey-heron', 'great-egret', 'mallard-drake', 'mallard-duck', 'mute-swan', 'frog', 'frog', 'robin') },
  bog: { every: 7, voices: call('frog', 'frog', 'frog', 'great-tit') },
  steppe: { every: 11, voices: call('saiga', 'little-suslik', 'bustard', 'steppe-marmot', 'little-suslik', 'hare') },
  desert: { every: 14, voices: [{ kind: 'desert', sound: 'suslik-whistle' }, { kind: 'desert', sound: 'bactrian-bleat' }, { kind: 'desert', sound: 'dromedary-groan' }, { kind: 'desert', sound: 'suslik-whistle' }] },
  savanna: { every: 12, voices: call('elephant', 'hyena', 'baboon', 'impala', 'guinea-fowl', 'lion', 'impala', 'ostrich') },
  mountain: { every: 16, voices: [{ kind: 'highland', sound: 'argali-bleat' }, ...call('jay', 'great-tit'), { kind: 'eagle' }] },
  alpine: { every: 18, voices: [{ kind: 'eagle' }, { kind: 'highland', sound: 'argali-bleat' }] },
};
