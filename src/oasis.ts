import type { LabelText } from './labels';

/**
 * The desert's oasis: a spring-fed pond in a hollow between the dunes, ringed by reeds and wet sand, with date palms, Euphrates poplars, oleasters
 * and tamarisks round it, and a stone well with a sweep and a trough on the western bank. This file holds the pure parts: where everything is,
 * how the ground is shaped and painted, and what things are called. The meshes are in oasis-flora.ts.
 */
export const oasis = { x: 215, z: 55, rx: 7.5, rz: 5.2, tilt: 0.45 };
/** How far the pond's water stands below the flat floor of the hollow. */
export const oasisDrop = 0.35;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (value: number, from: number, to: number) => { const t = clamp01((value - from) / (to - from)); return t * t * (3 - 2 * t); };

/** Field value of the pond's oval: below 1 inside the shore, 1 on it; the shore wobbles so it is not a neat ellipse. */
export function oasisField(x: number, z: number): number {
  const dx = x - oasis.x, dz = z - oasis.z, cos = Math.cos(oasis.tilt), sin = Math.sin(oasis.tilt);
  const u = (dx * cos + dz * sin) / oasis.rx, v = (-dx * sin + dz * cos) / oasis.rz;
  const angle = Math.atan2(v, u), wobble = 1 + Math.sin(angle * 3 + 0.7) * 0.1 + Math.sin(angle * 5 + 2) * 0.06;
  return Math.hypot(u, v) / wobble;
}
/** Depth of the pond's bed below the flat floor of the hollow: the waterline (at `oasisDrop`) lies where the field is 1, with a bank rising from it. */
export function oasisDepth(x: number, z: number): number {
  const field = oasisField(x, z);
  if (field >= 1.7) return 0;
  return field < 1 ? oasisDrop + 0.85 * (1 - field * field) : oasisDrop * (1 - smooth(field, 1, 1.7));
}
/** 1 on the oasis's floor, easing to 0 about 35 m out: the dunes are levelled into a shallow hollow. */
export function oasisFlat(x: number, z: number): number { return 1 - smooth(oasisField(x, z), 2.2, 4.6); }
/** How green and damp the ground is: dark wet sand at the water's edge, then grass, thinning into the sand. */
export function oasisWet(x: number, z: number): number { return 1 - smooth(oasisField(x, z), 1.0, 1.45); }
export function oasisGreen(x: number, z: number, patch = 0.5): number { return (1 - smooth(oasisField(x, z), 1.35, 2.9 + patch * 1.6)) * (1 - oasisWet(x, z) * 0.6); }

/** A point on the bank, at `reach` times the shore's radius, in the given direction (radians from the pond's own x axis). */
export function oasisPoint(angle: number, reach: number): { x: number; z: number } {
  const cos = Math.cos(oasis.tilt), sin = Math.sin(oasis.tilt);
  // Walk outward until the field reaches `reach`; the wobble makes a closed form awkward.
  let radius = 1;
  for (let step = 0; step < 24; step++) {
    const u = Math.cos(angle) * radius * oasis.rx, v = Math.sin(angle) * radius * oasis.rz;
    const field = oasisField(oasis.x + u * cos - v * sin, oasis.z + u * sin + v * cos);
    radius *= 1 + (reach - field) * 0.7;
  }
  const u = Math.cos(angle) * radius * oasis.rx, v = Math.sin(angle) * radius * oasis.rz;
  return { x: oasis.x + u * cos - v * sin, z: oasis.z + u * sin + v * cos };
}

/** The bank where the well stands (west), and the open bank where animals come down to drink (east, south-east). */
export const wellAngle = Math.PI * 0.95, drinkAngles: [number, number] = [-0.9, 0.5];
export const well = { ...oasisPoint(wellAngle, 1.75), yaw: 0 };
well.yaw = Math.atan2(oasis.x - well.x, oasis.z - well.z);
/** The trough stands beside the well, filled from it. */
export const trough = (() => { const side = well.yaw + Math.PI / 2; return { x: well.x + Math.sin(side) * 2.6 + Math.sin(well.yaw) * 0.4, z: well.z + Math.cos(side) * 2.6 + Math.cos(well.yaw) * 0.4, yaw: side }; })();
export const hitching = (() => { const side = well.yaw - Math.PI / 2; return { x: well.x + Math.sin(side) * 3.4 - Math.sin(well.yaw) * 1.5, z: well.z + Math.cos(side) * 3.4 - Math.cos(well.yaw) * 1.5, yaw: side + Math.PI / 2 }; })();

export type OasisKind = 'palm' | 'poplar' | 'oleaster' | 'tamarisk' | 'reed' | 'grass';
export interface OasisSite { kind: OasisKind; x: number; z: number; y: number; scale: number; yaw: number; lean: number }
export const oasisCounts = { palm: 8, poplar: 4, oleaster: 5, tamarisk: 10, reed: 90, grass: 260 } as const;

/** Where the plants stand: reeds in a ring at the water's edge (with the drinking bank left open), tamarisk close behind, then palms and the taller trees, grass between. */
export function planOasis(ground: (x: number, z: number) => number, random: () => number): OasisSite[] {
  const sites: OasisSite[] = [], keepOut = (x: number, z: number) => Math.hypot(x - well.x, z - well.z) < 2.2 || Math.hypot(x - trough.x, z - trough.z) < 2.0 || Math.hypot(x - hitching.x, z - hitching.z) < 1.4;
  const angleOf = (x: number, z: number) => { const dx = x - oasis.x, dz = z - oasis.z, cos = Math.cos(oasis.tilt), sin = Math.sin(oasis.tilt); return Math.atan2((-dx * sin + dz * cos) / oasis.rz, (dx * cos + dz * sin) / oasis.rx); };
  const onDrinkBank = (x: number, z: number) => { const angle = angleOf(x, z); return angle > drinkAngles[0] && angle < drinkAngles[1]; };
  const place = (kind: OasisKind, count: number, from: number, to: number, scale: [number, number], extra: (x: number, z: number) => boolean = () => true) => {
    let placed = 0;
    for (let attempt = 0; attempt < count * 60 && placed < count; attempt++) {
      const angle = random() * Math.PI * 2, reach = from + random() * (to - from), spot = oasisPoint(angle, reach);
      if (keepOut(spot.x, spot.z) || !extra(spot.x, spot.z)) continue;
      // The sweep reaches several metres over the well, so no tree grows beside it.
      if ((kind === 'palm' || kind === 'poplar' || kind === 'oleaster') && Math.hypot(spot.x - well.x, spot.z - well.z) < 5) continue;
      // Trees keep their distance from each other.
      if (kind === 'palm' || kind === 'poplar' || kind === 'oleaster') { const crowd = kind === 'palm' ? 4.2 : 3.4; if (sites.some(other => (other.kind === 'palm' || other.kind === 'poplar' || other.kind === 'oleaster') && Math.hypot(other.x - spot.x, other.z - spot.z) < crowd)) continue; }
      sites.push({ kind, x: spot.x, z: spot.z, y: ground(spot.x, spot.z), scale: scale[0] + random() * (scale[1] - scale[0]), yaw: random() * Math.PI * 2, lean: (random() - 0.5) * 0.5 }); placed++;
    }
  };
  place('reed', oasisCounts.reed, 0.78, 1.16, [0.8, 1.45], (x, z) => !onDrinkBank(x, z));
  place('tamarisk', oasisCounts.tamarisk, 1.25, 1.9, [0.8, 1.3], (x, z) => !onDrinkBank(x, z));
  place('palm', oasisCounts.palm, 1.4, 2.5, [0.85, 1.3]);
  place('poplar', oasisCounts.poplar, 1.9, 3.1, [0.9, 1.25]);
  place('oleaster', oasisCounts.oleaster, 1.8, 3.2, [0.8, 1.2]);
  place('grass', oasisCounts.grass, 1.2, 3.8, [0.7, 1.5], (x, z) => !onDrinkBank(x, z) || oasisField(x, z) > 1.5);
  return sites;
}
/** Solid things an animal or the walker must go round: tree trunks, the well and trough. */
export function oasisColliders(sites: OasisSite[]): { x: number; z: number; r: number }[] {
  const trunk = { palm: 0.3, poplar: 0.4, oleaster: 0.28 } as const;
  return [
    ...sites.filter(site => site.kind in trunk).map(site => ({ x: site.x, z: site.z, r: trunk[site.kind as keyof typeof trunk] * site.scale })),
    { x: well.x, z: well.z, r: 1.1 }, { x: trough.x, z: trough.z, r: 1.0 },
    // The sweep's upright post and the hitching post's two uprights and rail are timber too; an animal must not stand inside them.
    ...[{ at: well, lx: 0, lz: -1.7, r: 0.45 }, { at: hitching, lx: -1.1, lz: 0, r: 0.4 }, { at: hitching, lx: 0, lz: 0, r: 0.4 }, { at: hitching, lx: 1.1, lz: 0, r: 0.4 }].map(({ at, lx, lz, r }) => ({
      x: at.x + lx * Math.cos(at.yaw) + lz * Math.sin(at.yaw), z: at.z - lx * Math.sin(at.yaw) + lz * Math.cos(at.yaw), r,
    })),
  ];
}
/** The trough in its own frame: x along the log (half-length 1.2 m), z across it (half-width 0.31 m); the water stands 0.6 m above the ground. */
export function troughLocal(x: number, z: number): { x: number; z: number } {
  const dx = x - trough.x, dz = z - trough.z, cos = Math.cos(trough.yaw), sin = Math.sin(trough.yaw);
  return { x: dx * cos - dz * sin, z: dx * sin + dz * cos };
}
/** Metres from a point to the trough's outline (0 inside it). */
export function troughDistance(x: number, z: number): number { const at = troughLocal(x, z); return Math.hypot(Math.max(0, Math.abs(at.x) - 1.2), Math.max(0, Math.abs(at.z) - 0.31)); }
/** True over the water in the trough. */
export function overTroughWater(x: number, z: number): boolean { const at = troughLocal(x, z); return Math.abs(at.x) < 1.1 && Math.abs(at.z) < 0.25; }
export const troughWaterHeight = 0.6;

/** The place beside the trough where an animal stands to drink, `along` metres from the log's middle, facing across the water (on the side away from the well). */
export function troughSpot(along: number): { x: number; z: number; face: number } {
  const across = 1.9, cos = Math.cos(trough.yaw), sin = Math.sin(trough.yaw);
  return { x: trough.x + along * cos + across * sin, z: trough.z - along * sin + across * cos, face: trough.yaw + Math.PI };
}

/** A spot where an animal can stand to drink, and the way it faces (toward the water): on the open bank of the pond, or beside the trough. It steps forward from there until its muzzle is over the water. */
export function drinkingSpot(random: () => number): { x: number; z: number; face: number; trough: boolean } {
  if (random() < 0.4) return { ...troughSpot((random() - 0.5) * 1.1), trough: true };
  const angle = drinkAngles[0] + 0.1 + random() * (drinkAngles[1] - drinkAngles[0] - 0.2), spot = oasisPoint(angle, 1.06 + random() * 0.1);
  return { ...spot, face: Math.atan2(oasis.x - spot.x, oasis.z - spot.z), trough: false };
}

const named = (en: string, ru: string, latin: string, detailEn: string, detailRu: string): LabelText => ({ en: latin ? `${en} (${latin})` : en, ru: latin ? `${ru} (${latin})` : ru, detailEn, detailRu });
export const oasisNames: Record<OasisKind | 'well' | 'trough' | 'hitching' | 'spring', LabelText> = {
  palm: named('Date palm', 'Финиковая пальма', 'Phoenix dactylifera', 'Feathery crown on a ringed trunk; its sweet fruit ripens in heavy clusters under the fronds', 'Перистая крона на трёхгранном кольчатом стволе; сладкие плоды созревают тяжёлыми гроздьями под листьями'),
  poplar: named('Euphrates poplar', 'Тополь разнолистный (туранга)', 'Populus euphratica', 'The tree of desert rivers and springs; its leaves are narrow on young shoots and round on old ones', 'Дерево пустынных рек и родников; листья на молодых побегах узкие, на старых округлые'),
  oleaster: named('Oleaster', 'Лох узколистный (джида)', 'Elaeagnus angustifolia', 'Silvery willow-like leaves and small, very fragrant yellow flowers; the mealy fruit is eaten', 'Серебристые ивовые листья и мелкие очень душистые жёлтые цветки; мучнистые плоды съедобны'),
  tamarisk: named('Tamarisk', 'Гребенщик', 'Tamarix ramosissima', 'Feathery, scale-leaved shrub with plumes of pink flowers; it grows where there is water under the sand', 'Пушистый чешуйчатолистный кустарник с розовыми соцветиями; растёт там, где под песком есть вода'),
  reed: named('Common reed', 'Тростник обыкновенный', 'Phragmites australis', 'Tall grass that stands in the shallows and marks the water\'s edge', 'Высокая трава мелководий; отмечает границу воды'),
  grass: named('Oasis grass', 'Луговая трава оазиса', 'Cynodon dactylon', 'Dense green turf that lives only where the ground stays damp', 'Плотный зелёный дёрн, растущий лишь на сырой земле'),
  well: named('Stone well', 'Каменный колодец', '', 'A dug well with a stone curb and a sweep with a counterweight; the water is clear and cold', 'Копаный колодец с каменным срубом и журавлём с противовесом; вода чистая и холодная'),
  trough: named('Wooden trough', 'Деревянная поилка', '', 'A hollowed log, filled from the well for the herds that come in from the desert', 'Выдолбленная колода, которую наполняют из колодца для стад, приходящих из пустыни'),
  hitching: named('Hitching post', 'Коновязь', '', 'Two posts and a rail where caravan animals are tied while they drink', 'Два столба с перекладиной, где привязывают караванных животных, пока они пьют'),
  spring: named('Spring pond', 'Родниковый пруд', '', 'A spring wells up under the sand here and keeps the pond clear all year', 'Здесь из-под песка бьёт родник и круглый год держит пруд чистым'),
};
