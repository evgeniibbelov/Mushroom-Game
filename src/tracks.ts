import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { AnimalKind } from './wildlife';

/**
 * Footprints of the animals, drawn as flat decals pressed into grass, mud, sand or snow, from field-guide descriptions of each print:
 * cloven hooves, canine and feline pads with or without claws, the five toes of bears and badgers, webbed feet, bird toes, a tortoise's
 * drag line, a snake's sinuous groove. Prints face +x, lie on y = 0 and are built at real size.
 */
type Random = () => number;
export type Substrate = 'grass' | 'mud' | 'sand' | 'snow';
interface Blob { x: number; z: number; rx: number; rz: number; rot?: number }
type Shape = Blob[];
type Gait = 'walk' | 'hop' | 'slither' | 'line';

export interface TrackSpec {
  kinds: AnimalKind[];
  detail: { en: string; ru: string };
  gait: Gait;
  /** Distance between steps, and the width of the whole pattern. */
  stride: number; straddle: number;
  /** One print, left or right foot (mirrored). A hopper's front feet use `front`. */
  print: (side: 1 | -1) => Shape;
  front?: (side: 1 | -1) => Shape;
  /** A groove dragged between the prints (tortoise shell, beaver tail, lizard tail). */
  drag?: number;
  count?: number;
  /** Radius of the aiming circle round each print. */
  size: number;
}

const arc = (count: number, radius: number, spread: number, rx: number, rz: number, cx = 0, cz = 0): Shape =>
  Array.from({ length: count }, (_, index) => { const angle = count === 1 ? 0 : (index / (count - 1) - 0.5) * spread; return { x: cx + Math.cos(angle) * radius, z: cz + Math.sin(angle) * radius, rx, rz, rot: angle }; });
const mirror = (shape: Shape, side: 1 | -1): Shape => shape.map(blob => ({ ...blob, z: blob.z * side, rot: (blob.rot ?? 0) * side }));
const scaled = (shape: Shape, factor: number): Shape => shape.map(blob => ({ x: blob.x * factor, z: blob.z * factor, rx: blob.rx * factor, rz: blob.rz * factor, rot: blob.rot }));

const canine = (length: number): Shape => [{ x: -0.2 * length, z: 0, rx: 0.2 * length, rz: 0.24 * length }, ...arc(4, 0.32 * length, 1.7, 0.12 * length, 0.09 * length, 0.02 * length), ...arc(4, 0.48 * length, 1.7, 0.035 * length, 0.015 * length, 0.02 * length)];
const feline = (length: number): Shape => [{ x: -0.18 * length, z: 0, rx: 0.24 * length, rz: 0.3 * length }, ...arc(4, 0.34 * length, 1.5, 0.13 * length, 0.12 * length, 0.02 * length)];
const bear = (length: number): Shape => [{ x: -0.2 * length, z: 0, rx: 0.3 * length, rz: 0.3 * length }, ...arc(5, 0.4 * length, 1.5, 0.12 * length, 0.09 * length, 0.12 * length), ...arc(5, 0.58 * length, 1.5, 0.045 * length, 0.015 * length, 0.12 * length)];
const cloven = (length: number, width: number, dew = false): Shape => [
  { x: 0, z: 0.27 * width, rx: 0.5 * length, rz: 0.26 * width, rot: -0.07 }, { x: 0, z: -0.27 * width, rx: 0.5 * length, rz: 0.26 * width, rot: 0.07 },
  ...(dew ? [{ x: -0.62 * length, z: 0.36 * width, rx: 0.07 * length, rz: 0.06 * length }, { x: -0.62 * length, z: -0.36 * width, rx: 0.07 * length, rz: 0.06 * length }] : []),
];
const camel = (length: number): Shape => [{ x: 0, z: 0, rx: 0.5 * length, rz: 0.46 * length }, { x: 0.46 * length, z: 0.23 * length, rx: 0.14 * length, rz: 0.12 * length }, { x: 0.46 * length, z: -0.23 * length, rx: 0.14 * length, rz: 0.12 * length }];
const longFoot = (length: number): Shape => [{ x: 0, z: 0, rx: 0.5 * length, rz: 0.2 * length }, { x: 0.52 * length, z: 0, rx: 0.1 * length, rz: 0.12 * length }];
const smallPaw = (length: number, toes = 4): Shape => [{ x: -0.15 * length, z: 0, rx: 0.2 * length, rz: 0.2 * length }, ...arc(toes, 0.32 * length, 1.4, 0.13 * length, 0.07 * length, 0.05 * length)];
const badger = (length: number): Shape => [{ x: -0.22 * length, z: 0, rx: 0.3 * length, rz: 0.42 * length }, ...Array.from({ length: 5 }, (_, index) => ({ x: 0.2 * length, z: (index - 2) * 0.2 * length, rx: 0.1 * length, rz: 0.07 * length })), ...Array.from({ length: 5 }, (_, index) => ({ x: 0.46 * length, z: (index - 2) * 0.21 * length, rx: 0.07 * length, rz: 0.015 * length }))];
const webbed = (length: number): Shape => [{ x: -0.3 * length, z: 0, rx: 0.2 * length, rz: 0.22 * length }, { x: 0.12 * length, z: 0, rx: 0.4 * length, rz: 0.48 * length }, ...arc(5, 0.48 * length, 1.7, 0.1 * length, 0.05 * length)];
const bird = (length: number, web = false): Shape => [
  ...[-0.55, 0, 0.55].map(angle => ({ x: Math.cos(angle) * length * 0.5, z: Math.sin(angle) * length * 0.5, rx: length * 0.5, rz: length * 0.04, rot: angle })),
  { x: -0.18 * length, z: 0, rx: 0.2 * length, rz: 0.04 * length },
  ...(web ? [{ x: 0.3 * length, z: 0, rx: 0.34 * length, rz: 0.36 * length }] : []),
];
const toed = (length: number, toes: number, spread: number): Shape => [{ x: 0, z: 0, rx: 0.15 * length, rz: 0.12 * length }, ...Array.from({ length: toes }, (_, index) => { const angle = (index / (toes - 1) - 0.5) * spread; return { x: Math.cos(angle) * length * 0.4, z: Math.sin(angle) * length * 0.4, rx: length * 0.4, rz: length * 0.035, rot: angle }; })];
const dot = (length: number): Shape => [{ x: 0, z: 0, rx: length, rz: length * 0.8 }];
const streak = (length: number): Shape => [{ x: 0, z: 0, rx: length, rz: length * 0.12 }];

export const trackSpecs: TrackSpec[] = [
  { kinds: ['red-deer'], gait: 'walk', stride: 0.7, straddle: 0.14, size: 0.3, print: side => mirror(cloven(0.09, 0.07, true), side), detail: { en: 'Two pointed hoof halves, 8–9 cm long, in a nearly straight line; dewclaws show in soft ground', ru: 'Две заострённые половинки копыта 8–9 см, следы почти в одну линию; в мягкой земле видны боковые копытца' } },
  { kinds: ['roe-deer'], gait: 'walk', stride: 0.5, straddle: 0.1, size: 0.25, print: side => mirror(cloven(0.05, 0.04), side), detail: { en: 'Small neat heart-shaped hoof print, about 5 cm', ru: 'Небольшой аккуратный отпечаток копыта в форме сердечка, около 5 см' } },
  { kinds: ['elk'], gait: 'walk', stride: 0.9, straddle: 0.18, size: 0.36, print: side => mirror(cloven(0.14, 0.11, true), side), detail: { en: 'Large, long, pointed hoof, 13–15 cm, with wide-set dewclaws', ru: 'Крупное вытянутое заострённое копыто 13–15 см с широко расставленными боковыми копытцами' } },
  { kinds: ['saiga'], gait: 'walk', stride: 0.5, straddle: 0.09, size: 0.25, print: side => mirror(cloven(0.055, 0.04), side), detail: { en: 'Small rounded, almost square hoof, 5 cm, on firm steppe ground', ru: 'Небольшое округлое, почти квадратное копытце 5 см, на твёрдой степной земле' } },
  { kinds: ['argali'], gait: 'walk', stride: 0.55, straddle: 0.12, size: 0.28, print: side => mirror(cloven(0.075, 0.06), side), detail: { en: 'Blunt, broad hoof halves, 7 cm, deep-cut on rocky slopes', ru: 'Тупые широкие половинки копыта 7 см, глубоко прорезанные на каменистых склонах' } },
  { kinds: ['wild-boar'], gait: 'walk', stride: 0.5, straddle: 0.14, size: 0.28, print: side => mirror(cloven(0.065, 0.06, true), side), detail: { en: 'Rounded hoof halves with two dewclaw dots set wide behind, 6 cm', ru: 'Округлые половинки копыта и два широко поставленных следа боковых копытец, около 6 см' } },
  { kinds: ['bactrian-camel', 'dromedary'], gait: 'walk', stride: 1.2, straddle: 0.35, size: 0.4, print: side => mirror(camel(0.2), side), detail: { en: 'Huge round, soft-padded print with two toe nails ahead, 18–20 cm', ru: 'Огромный круглый след мягкой подушки с двумя когтевыми метками впереди, 18–20 см' } },
  { kinds: ['red-fox', 'dark-fox'], gait: 'walk', stride: 0.35, straddle: 0.03, size: 0.2, print: side => mirror(canine(0.05), side), detail: { en: 'Oval print 4–5 cm with four toes and claw marks, set in a neat straight line', ru: 'Овальный след 4–5 см, четыре пальца с когтями, следы идут ровной цепочкой' } },
  { kinds: ['wolf'], gait: 'walk', stride: 0.9, straddle: 0.06, size: 0.3, print: side => mirror(canine(0.11), side), detail: { en: 'Big oval print 10–11 cm, four toes with claws, in a straight, purposeful line', ru: 'Крупный овальный след 10–11 см, четыре пальца с когтями, цепочка прямая и целеустремлённая' } },
  { kinds: ['bear'], gait: 'walk', stride: 0.7, straddle: 0.28, size: 0.4, print: side => mirror(bear(0.22), side), detail: { en: 'Broad five-toed print with long claw marks ahead; the hind foot leaves a human-like sole, 20 cm', ru: 'Широкий пятипалый след с длинными отметками когтей; задняя лапа оставляет подошву, похожую на человеческую, 20 см' } },
  { kinds: ['lynx'], gait: 'walk', stride: 0.6, straddle: 0.05, size: 0.26, print: side => mirror(feline(0.085), side), detail: { en: 'Round print, 8 cm, four toes and no claw marks; big furry paw blurs the edges', ru: 'Круглый след 8 см, четыре пальца, без следов когтей; мохнатая лапа размывает края' } },
  { kinds: ['snow-leopard'], gait: 'walk', stride: 0.8, straddle: 0.08, size: 0.32, print: side => mirror(feline(0.115), side), detail: { en: 'Huge round furry paw, 11–12 cm, four toes, no claws, with a long tail drag in snow', ru: 'Огромная круглая мохнатая лапа 11–12 см, четыре пальца, без когтей, в снегу рядом борозда от хвоста' } },
  { kinds: ['hare'], gait: 'hop', stride: 0.9, straddle: 0.1, size: 0.3, print: side => mirror(longFoot(0.14), side), front: side => mirror(longFoot(0.05), side), detail: { en: 'Long narrow hind feet side by side ahead of two small front prints in line', ru: 'Длинные узкие задние лапы рядом впереди двух небольших передних лап, стоящих в линию' } },
  { kinds: ['squirrel'], gait: 'hop', stride: 0.45, straddle: 0.08, size: 0.22, print: side => mirror(smallPaw(0.045, 5), side), front: side => mirror(smallPaw(0.03), side), detail: { en: 'Pairs of long hind prints ahead of small front prints, bounding between trees', ru: 'Пары длинных задних следов впереди маленьких передних, прыжки между деревьями' } },
  { kinds: ['rodent', 'suslik', 'little-suslik', 'steppe-marmot'], gait: 'hop', stride: 0.18, straddle: 0.04, size: 0.18, print: side => mirror(smallPaw(0.03), side), front: side => mirror(smallPaw(0.02), side), detail: { en: 'Tiny four-toed prints, 2–3 cm, often with a thin tail line between', ru: 'Крошечные четырёхпалые следы 2–3 см, между ними нередко тонкая линия хвоста' } },
  { kinds: ['hedgehog'], gait: 'walk', stride: 0.12, straddle: 0.05, size: 0.18, print: side => mirror(smallPaw(0.032, 5), side), detail: { en: 'Small five-toed prints 3 cm, set close and wide, with toes splayed', ru: 'Маленькие пятипалые следы 3 см, близко друг к другу и широко, пальцы растопырены' } },
  { kinds: ['badger'], gait: 'walk', stride: 0.4, straddle: 0.12, size: 0.24, print: side => mirror(badger(0.065), side), detail: { en: 'Broad pad with five toes in a straight row and long claw marks ahead, 6–7 cm', ru: 'Широкая подушка, пять пальцев в ряд и длинные следы когтей спереди, 6–7 см' } },
  { kinds: ['otter'], gait: 'walk', stride: 0.4, straddle: 0.1, size: 0.24, drag: 0.03, print: side => mirror(webbed(0.07), side), detail: { en: 'Five round toes joined by webbing, 7 cm, at the water’s edge, with a tail drag', ru: 'Пять округлых пальцев с перепонкой, 7 см, у кромки воды, рядом борозда от хвоста' } },
  { kinds: ['beaver'], gait: 'walk', stride: 0.3, straddle: 0.14, size: 0.26, drag: 0.1, print: side => mirror(webbed(0.14), side), detail: { en: 'Big webbed hind foot, 12–15 cm, beside a flat dragged-tail swath on the bank', ru: 'Крупная перепончатая задняя лапа 12–15 см, рядом широкая борозда от волочащегося хвоста на берегу' } },
  { kinds: ['tortoise', 'pond-turtle'], gait: 'walk', stride: 0.12, straddle: 0.08, size: 0.2, drag: 0.04, print: side => mirror([{ x: 0, z: 0, rx: 0.016, rz: 0.015 }, ...arc(4, 0.026, 1.1, 0.011, 0.004)], side), detail: { en: 'Small clawed round prints either side of a shallow belly-shell drag line', ru: 'Маленькие круглые следы с когтями по обе стороны от неглубокой борозды панциря' } },
  { kinds: ['frog'], gait: 'hop', stride: 0.35, straddle: 0.05, size: 0.18, print: side => mirror(toed(0.05, 4, 1.5), side), front: side => mirror(toed(0.025, 4, 1.4), side), detail: { en: 'Long-toed hind prints with small star-shaped front prints, in the mud at the water’s edge', ru: 'Длиннопалые задние отпечатки и маленькие звёздчатые передние, в иле у воды' } },
  { kinds: ['grass-snake', 'smooth-snake', 'whip-snake', 'adder', 'halys'], gait: 'slither', stride: 0.05, straddle: 0.07, size: 0.25, print: () => streak(0.03), detail: { en: 'A smooth sinuous groove with small ridges at each bend, 1–2 cm wide', ru: 'Гладкий извилистый жёлоб с небольшими валиками на каждом изгибе, шириной 1–2 см' } },
  { kinds: ['sand-boa', 'cobra', 'sand-viper'], gait: 'slither', stride: 0.05, straddle: 0.12, size: 0.28, print: () => streak(0.04), detail: { en: 'Sinuous groove in the sand; the viper’s sidewinding track is a row of separate diagonal bars', ru: 'Извилистый жёлоб на песке; у эфы след «боковой ход» — ряд отдельных косых полос' } },
  { kinds: ['monitor'], gait: 'walk', stride: 0.3, straddle: 0.14, size: 0.26, drag: 0.03, print: side => mirror(toed(0.1, 5, 2.2), side), detail: { en: 'Five long splayed toes with claws, 9–10 cm, and a wavy tail groove between', ru: 'Пять длинных растопыренных пальцев с когтями 9–10 см и волнистая борозда хвоста между ними' } },
  { kinds: ['agama'], gait: 'walk', stride: 0.08, straddle: 0.04, size: 0.16, drag: 0.006, print: side => mirror(toed(0.03, 5, 2.2), side), detail: { en: 'Tiny five-toed prints with a thin wavy tail line', ru: 'Крошечные пятипалые следы с тонкой волнистой линией хвоста' } },
  { kinds: ['scarab', 'darkling-beetle'], gait: 'walk', stride: 0.014, straddle: 0.016, size: 0.14, print: () => dot(0.003), count: 14, detail: { en: 'Two fine rows of tiny dots, the track of six legs, sometimes with a dung ball’s drag', ru: 'Две тонкие цепочки крошечных точек — след шести ног, иногда с бороздой от навозного шарика' } },
  { kinds: ['grey-heron', 'great-egret'], gait: 'walk', stride: 0.4, straddle: 0.03, size: 0.26, print: side => mirror(bird(0.13), side), detail: { en: 'Long thin three-toed print with a hind toe, 12–14 cm, in one file along the shore', ru: 'Длинный тонкий трёхпалый след с задним пальцем 12–14 см, цепочкой вдоль берега' } },
  { kinds: ['mallard-drake', 'mallard-duck'], gait: 'walk', stride: 0.17, straddle: 0.06, size: 0.2, print: side => mirror(bird(0.07, true), side), detail: { en: 'Webbed three-toed print, 6–7 cm, pigeon-toed, in the mud by the water', ru: 'Перепончатый трёхпалый след 6–7 см, носками внутрь, в иле у воды' } },
  { kinds: ['mute-swan'], gait: 'walk', stride: 0.4, straddle: 0.12, size: 0.3, print: side => mirror(bird(0.16, true), side), detail: { en: 'Large webbed print, 14–16 cm, in the mud and sand of the shore', ru: 'Крупный перепончатый след 14–16 см на береговом иле и песке' } },
  { kinds: ['partridge', 'black-grouse', 'black-grouse-hen'], gait: 'walk', stride: 0.13, straddle: 0.03, size: 0.18, print: side => mirror(bird(0.055), side), detail: { en: 'Stout three-toed print with a short hind toe, 4–5 cm, scattered by scratching', ru: 'Крепкий трёхпалый след с коротким задним пальцем 4–5 см, вперемешку с ямками от раскапывания' } },
  { kinds: ['bustard'], gait: 'walk', stride: 0.45, straddle: 0.05, size: 0.28, print: side => mirror(bird(0.12), side), detail: { en: 'Three thick short toes, no hind toe, 11–12 cm, on bare steppe', ru: 'Три толстых коротких пальца без заднего, 11–12 см, на голой степи' } },
  { kinds: ['blackbird', 'robin', 'great-tit', 'jay', 'woodpecker', 'kingfisher'], gait: 'hop', stride: 0.2, straddle: 0.04, size: 0.16, print: side => mirror(bird(0.04), side), front: side => mirror(bird(0.04), side), detail: { en: 'Tiny paired bird prints with a hind toe, hopping side by side', ru: 'Крошечные парные следы птицы с задним пальцем, прыжки двумя лапками сразу' } },
  // Savanna
  { kinds: ['giraffe'], gait: 'walk', stride: 1.4, straddle: 0.3, size: 0.4, print: side => mirror(cloven(0.17, 0.14, true), side), detail: { en: 'Huge rounded hoof halves, 15–18 cm, set in two wide lines with a very long stride', ru: 'Огромные округлые половинки копыта 15–18 см, две широкие цепочки с очень длинным шагом' } },
  { kinds: ['zebra'], gait: 'walk', stride: 0.9, straddle: 0.18, size: 0.3, print: side => mirror([{ x: 0, z: 0, rx: 0.065, rz: 0.06 }, { x: -0.03, z: 0, rx: 0.02, rz: 0.025, rot: 0 }], side), detail: { en: 'Round single hoof, 11–12 cm, with a notch of the frog at the back', ru: 'Круглое цельное копыто 11–12 см со вмятиной стрелки сзади' } },
  { kinds: ['wildebeest', 'topi', 'kudu'], gait: 'walk', stride: 0.8, straddle: 0.16, size: 0.3, print: side => mirror(cloven(0.085, 0.07), side), detail: { en: 'Two blunt-ended hoof halves, 8–9 cm, close together, the print of a big antelope', ru: 'Две тупые половинки копыта 8–9 см вплотную — след крупной антилопы' } },
  { kinds: ['gazelle', 'impala'], gait: 'walk', stride: 0.55, straddle: 0.09, size: 0.24, print: side => mirror(cloven(0.045, 0.035), side), detail: { en: 'Small, neat, pointed hoof halves, 4–5 cm, in a tidy line', ru: 'Небольшие аккуратные заострённые половинки копыта 4–5 см в ровной цепочке' } },
  { kinds: ['waterbuck'], gait: 'walk', stride: 0.8, straddle: 0.16, size: 0.3, print: side => mirror(cloven(0.09, 0.075, true), side), detail: { en: 'Broad hoof halves, 9 cm, splayed, with dewclaws showing in the mud', ru: 'Широкие расставленные половинки копыта 9 см, во влажной грязи видны мякиши' } },
  { kinds: ['warthog'], gait: 'walk', stride: 0.5, straddle: 0.12, size: 0.26, print: side => mirror(cloven(0.06, 0.05, true), side), detail: { en: 'Pig-like hoof halves, 6 cm, with the tail-up trotting line and dewclaw dots', ru: 'Свиные половинки копыта 6 см, цепочка бегущего с поднятым хвостом, точки мякишей' } },
  { kinds: ['buffalo'], gait: 'walk', stride: 0.9, straddle: 0.22, size: 0.34, print: side => mirror(cloven(0.13, 0.11, true), side), detail: { en: 'Big, broad, rounded hoof halves, 13 cm, wider than long', ru: 'Крупные широкие округлые половинки копыта 13 см, ширина больше длины' } },
  { kinds: ['elephant'], gait: 'walk', stride: 1.4, straddle: 0.45, size: 0.5, print: side => mirror([{ x: 0, z: 0, rx: 0.2, rz: 0.19 }, ...arc(5, 0.22, 1.6, 0.04, 0.03, 0.0)], side), detail: { en: 'Enormous round cushion print, 40–50 cm, cracked like old leather, with toenails ahead', ru: 'Огромный круглый след-подушка 40–50 см с трещинами, как старая кожа, спереди следы ногтей' } },
  { kinds: ['rhino'], gait: 'walk', stride: 1.1, straddle: 0.25, size: 0.4, print: side => mirror([{ x: -0.04, z: 0, rx: 0.12, rz: 0.15 }, ...arc(3, 0.15, 1.2, 0.06, 0.05, 0.0)], side), detail: { en: 'Three blunt toes round a big pad, 25 cm, like a clover leaf', ru: 'Три тупых пальца вокруг большой подушки 25 см, похоже на лист клевера' } },
  { kinds: ['hippo'], gait: 'walk', stride: 0.9, straddle: 0.35, size: 0.4, drag: 0.1, print: side => mirror(arc(4, 0.14, 1.9, 0.07, 0.065, -0.03), side), detail: { en: 'Four broad toes in a wide fan, 25 cm, in the mud, with a belly drag in between', ru: 'Четыре широких пальца веером, 25 см, в грязи, между ними борозда от брюха' } },
  { kinds: ['lion', 'lioness'], gait: 'walk', stride: 0.9, straddle: 0.08, size: 0.32, print: side => mirror(feline(0.12), side), detail: { en: 'Huge round pad with three lobes at the heel and four toes, 12 cm, no claws', ru: 'Огромная круглая подушка с тремя дольками сзади и четырьмя пальцами, 12 см, без когтей' } },
  { kinds: ['leopard'], gait: 'walk', stride: 0.7, straddle: 0.07, size: 0.26, print: side => mirror(feline(0.09), side), detail: { en: 'Round print, 8–9 cm, four toes and no claws, in a single neat line', ru: 'Круглый след 8–9 см, четыре пальца без когтей, одной ровной цепочкой' } },
  { kinds: ['cheetah'], gait: 'walk', stride: 0.9, straddle: 0.08, size: 0.26, print: side => mirror(canine(0.08), side), detail: { en: 'Oval cat print, 7–8 cm, with claw marks that always show, like a dog’s', ru: 'Овальный кошачий след 7–8 см, когти всегда отпечатываются, как у собаки' } },
  { kinds: ['hyena'], gait: 'walk', stride: 0.7, straddle: 0.06, size: 0.28, print: side => mirror(canine(0.095), side), detail: { en: 'Blunt, heavy dog-like print, 9–10 cm, four toes with thick claws', ru: 'Тупой тяжёлый собачий след 9–10 см, четыре пальца с толстыми когтями' } },
  { kinds: ['jackal'], gait: 'walk', stride: 0.45, straddle: 0.04, size: 0.2, print: side => mirror(canine(0.055), side), detail: { en: 'Neat oval print, 5 cm, four toes and claws, in a straight line', ru: 'Аккуратный овальный след 5 см, четыре пальца и когти, ровной цепочкой' } },
  { kinds: ['baboon'], gait: 'walk', stride: 0.4, straddle: 0.14, size: 0.24, print: side => mirror(toed(0.13, 5, 2.4), side), detail: { en: 'Hand-like print, 12 cm, with five long toes and a thumb set aside', ru: 'След, похожий на ладонь, 12 см, пять длинных пальцев и отставленный большой' } },
  { kinds: ['vervet'], gait: 'walk', stride: 0.28, straddle: 0.08, size: 0.18, print: side => mirror(toed(0.06, 5, 2.4), side), detail: { en: 'Small hand-like print, 6 cm, five fingers', ru: 'Маленький след-ладошка 6 см, пять пальцев' } },
  { kinds: ['ostrich', 'ostrich-hen'], gait: 'walk', stride: 1.8, straddle: 0.16, size: 0.36, print: side => mirror([{ x: 0, z: 0, rx: 0.12, rz: 0.06, rot: 0 }, { x: 0.02, z: 0.1, rx: 0.05, rz: 0.04 }], side), detail: { en: 'Only two toes: a big one, 15 cm, and a small outer one, with a stride of two metres', ru: 'Всего два пальца: большой 15 см и малый внешний, шаг около двух метров' } },
  { kinds: ['secretary-bird', 'vulture', 'shoebill'], gait: 'walk', stride: 0.4, straddle: 0.06, size: 0.26, print: side => mirror(bird(0.14), side), detail: { en: 'Long three-toed print with a hind toe, 12–15 cm, stalking in a straight line', ru: 'Длинный трёхпалый след с задним пальцем 12–15 см, ровная цепочка охотящейся птицы' } },
  { kinds: ['guinea-fowl'], gait: 'walk', stride: 0.15, straddle: 0.04, size: 0.18, print: side => mirror(bird(0.055), side), detail: { en: 'Stout three-toed print, 5 cm, in the dust, scratched about in flocks', ru: 'Крепкий трёхпалый след 5 см в пыли, много следов стаи вперемешку' } },
  { kinds: ['flamingo'], gait: 'walk', stride: 0.35, straddle: 0.05, size: 0.26, print: side => mirror(bird(0.14, true), side), detail: { en: 'Webbed three-toed print, 12–14 cm, in the mud of the waterhole', ru: 'Перепончатый трёхпалый след 12–14 см в грязи у водопоя' } },
  { kinds: ['crocodile'], gait: 'walk', stride: 0.5, straddle: 0.35, size: 0.4, drag: 0.1, print: side => mirror(toed(0.16, 5, 2.4), side), detail: { en: 'Splayed clawed toes, 15 cm, either side of a wide wavy belly and tail groove', ru: 'Растопыренные пальцы с когтями 15 см по сторонам от широкой волнистой борозды хвоста и брюха' } },
  { kinds: ['meerkat'], gait: 'walk', stride: 0.1, straddle: 0.04, size: 0.16, print: side => mirror(smallPaw(0.025, 4), side), detail: { en: 'Tiny four-toed prints with long claws, around the burrow mouths', ru: 'Крошечные четырёхпалые следы с длинными когтями вокруг входов в норы' } },
  { kinds: ['black-mamba'], gait: 'slither', stride: 0.06, straddle: 0.14, size: 0.28, print: () => streak(0.04), detail: { en: 'A smooth, broad sinuous groove in the dust, fast and nearly straight', ru: 'Гладкая широкая извилистая борозда в пыли, быстрая и почти прямая' } },
  // Desert arachnids
  { kinds: ['scorpion-large', 'scorpion', 'scorpion-small'], gait: 'walk', stride: 0.02, straddle: 0.03, size: 0.14, count: 16, drag: 0.004, print: () => dot(0.003), detail: { en: 'Four rows of tiny dots, the walk of eight legs, with a thin line where the tail trails', ru: 'Четыре цепочки крошечных точек — следы восьми ног, и тонкая линия от волочащегося хвоста' } },
  { kinds: ['tarantula'], gait: 'walk', stride: 0.03, straddle: 0.05, size: 0.14, count: 12, print: () => dot(0.004), detail: { en: 'Scattered pairs of dots, 2–3 cm apart, in the dust by a burrow', ru: 'Разбросанные парные точки в 2–3 см друг от друга в пыли у норы' } },
];

trackSpecs.push(
  { kinds: ['aardvark'], gait: 'walk', stride: 0.45, straddle: 0.14, size: 0.26, drag: 0.05, print: side => mirror(toed(0.1, 4, 1.8), side), detail: { en: 'Broad four-toed prints with heavy digging claws, 9–10 cm, and a tail groove between them, near the burrows', ru: 'Широкие четырёхпалые следы с мощными роющими когтями 9–10 см и бороздой от хвоста между ними, возле нор' } },
  { kinds: ['porcupine'], gait: 'walk', stride: 0.25, straddle: 0.09, size: 0.2, drag: 0.02, print: side => mirror(toed(0.06, 5, 1.9), side), detail: { en: 'Pigeon-toed five-toed prints, 5–6 cm, with long claws, and a scatter of dragged quill marks', ru: 'Пятипалые следы 5–6 см с длинными когтями, носками внутрь, и чёрточки от волочащихся игл' } },
);
/** Young animals leave the same prints as their parents, only smaller and closer together. */
const youngTracks: [AnimalKind, AnimalKind, number][] = [
  ['giraffe-calf', 'giraffe', 0.6], ['zebra-foal', 'zebra', 0.6], ['warthog-piglet', 'warthog', 0.5], ['elephant-calf', 'elephant', 0.55], ['hippo-calf', 'hippo', 0.5],
  ['lion-cub', 'lion', 0.5], ['baboon-infant', 'baboon', 0.5], ['vervet-infant', 'vervet', 0.5], ['ostrich-chick', 'ostrich', 0.35], ['crocodile-small', 'crocodile', 0.35],
  ['hedgehog-juvenile', 'hedgehog', 0.8], ['elk-calf', 'elk', 0.65], ['boar-piglet', 'wild-boar', 0.5], ['argali-lamb', 'argali', 0.6], ['lynx-kitten', 'lynx', 0.6],
  ['bactrian-calf', 'bactrian-camel', 0.6], ['dromedary-calf', 'dromedary', 0.6], ['saiga-calf', 'saiga', 0.65], ['swan-cygnet', 'mute-swan', 0.35],
];
for (const [young, adult, factor] of youngTracks) {
  const parent = trackSpecs.find(spec => spec.kinds.includes(adult));
  if (!parent) continue;
  trackSpecs.push({
    ...parent, kinds: [young], stride: parent.stride * factor, straddle: parent.straddle * factor, size: Math.max(0.14, parent.size * factor), drag: parent.drag && parent.drag * factor,
    print: side => scaled(parent.print(side), factor), front: parent.front && (side => scaled(parent.front!(side), factor)),
    detail: { en: `${parent.detail.en}; a young one’s prints are smaller and closer together`, ru: `${parent.detail.ru}; у детёныша следы мельче и чаще` },
  });
}

export const trackFor = (kind: AnimalKind): TrackSpec | undefined => trackSpecs.find(spec => spec.kinds.includes(kind));

const palette: Record<Substrate, { inner: string; rim: string }> = {
  grass: { inner: '#3f4a22', rim: '#667638' },
  mud: { inner: '#2a2217', rim: '#4d3d29' },
  sand: { inner: '#a98f58', rim: '#eadcb0' },
  snow: { inner: '#93a6bd', rim: '#ffffff' },
};

function blobGeometry(blob: Blob, color: THREE.Color, grow: number, y: number): THREE.BufferGeometry {
  const segments = 10, positions: number[] = [blob.x, y, blob.z], indices: number[] = [], rot = blob.rot ?? 0, cos = Math.cos(rot), sin = Math.sin(rot);
  for (let index = 0; index < segments; index++) {
    const angle = index / segments * Math.PI * 2, px = Math.cos(angle) * (blob.rx + grow), pz = Math.sin(angle) * (blob.rz + grow);
    positions.push(blob.x + px * cos - pz * sin, y, blob.z + px * sin + pz * cos);
    indices.push(0, 1 + (index + 1) % segments, 1 + index);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); geometry.setIndex(indices);
  const flat = geometry.toNonIndexed(), count = flat.getAttribute('position').count, colours = new Float32Array(count * 3), normals = new Float32Array(count * 3);
  for (let index = 0; index < count; index++) { colours[index * 3] = color.r; colours[index * 3 + 1] = color.g; colours[index * 3 + 2] = color.b; normals[index * 3 + 1] = 1; }
  flat.setAttribute('color', new THREE.BufferAttribute(colours, 3)); flat.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return flat;
}

/** One print as geometry at the origin: a lit rim round each toe or pad, and the shadowed pressed-in middle. */
export function printGeometry(shape: Shape, substrate: Substrate): THREE.BufferGeometry {
  const { inner, rim } = palette[substrate], rimColour = new THREE.Color(rim), innerColour = new THREE.Color(inner), parts: THREE.BufferGeometry[] = [];
  const edge = substrate === 'grass' || substrate === 'mud' ? 0.004 : 0.006;
  for (const blob of shape) parts.push(blobGeometry(blob, rimColour, edge, 0.004));
  for (const blob of shape) parts.push(blobGeometry(blob, innerColour, 0, 0.007));
  return mergeGeometries(parts)!;
}

export interface PrintSite { x: number; z: number; yaw: number; shape: Shape; scale: number }

/** Where each print of one trail lies, from the gait: alternating feet, bounding groups, a weaving groove, or a plain line. */
export function planTrail(spec: TrackSpec, x: number, z: number, heading: number, random: Random): PrintSite[] {
  const sites: PrintSite[] = [], forward = new THREE.Vector2(Math.cos(heading), Math.sin(heading)), across = new THREE.Vector2(-forward.y, forward.x), count = spec.count ?? (spec.gait === 'slither' ? 26 : spec.gait === 'hop' ? 3 : 7);
  const put = (along: number, side: number, shape: Shape, yawOffset = 0, scale = 1) => sites.push({ x: x + forward.x * along + across.x * side, z: z + forward.y * along + across.y * side, yaw: heading + yawOffset, shape, scale });
  if (spec.gait === 'slither') {
    const wavelength = 0.32 + random() * 0.1, amplitude = spec.straddle * 0.5;
    for (let step = 0; step < count; step++) {
      const along = step * spec.stride, side = Math.sin(along / wavelength * Math.PI * 2) * amplitude, slope = Math.cos(along / wavelength * Math.PI * 2) * amplitude * Math.PI * 2 / wavelength;
      put(along, side, spec.print(1), Math.atan(slope));
    }
    return sites;
  }
  for (let step = 0; step < count; step++) {
    const along = step * spec.stride + (random() - 0.5) * spec.stride * 0.08;
    if (spec.gait === 'hop') {
      const side = (step % 2 ? 1 : -1) * spec.straddle * 0.3;
      put(along, spec.straddle * 0.35 + side * 0, spec.print(1), 0.05); put(along, -spec.straddle * 0.35, spec.print(-1), -0.05);
      put(along - spec.stride * 0.35, spec.straddle * 0.1, spec.front!(1), 0.1); put(along - spec.stride * 0.35 - spec.stride * 0.06, -spec.straddle * 0.1, spec.front!(-1), -0.1);
    } else {
      const side = step % 2 ? 1 : -1;
      put(along, side * spec.straddle / 2, spec.print(side as 1 | -1), side * 0.06 + (random() - 0.5) * 0.08);
    }
  }
  if (spec.drag) for (let along = 0; along < count * spec.stride; along += spec.drag * 0.8 + 0.02) put(along, Math.sin(along * 14) * spec.drag * 0.3, streak(spec.drag * 0.9), Math.cos(along * 14) * 0.4);
  return sites;
}

/** Bakes a trail into one world-space mesh, each print lying on the ground and tilted with its slope. */
export function buildTrail(sites: PrintSite[], substrate: Substrate, ground: (x: number, z: number) => number, material: THREE.Material): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = [], cache = new Map<Shape, THREE.BufferGeometry>(), matrix = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0);
  for (const site of sites) {
    let base = cache.get(site.shape);
    if (!base) { base = printGeometry(site.shape, substrate); cache.set(site.shape, base); }
    const e = 0.08, slopeX = (ground(site.x + e, site.z) - ground(site.x - e, site.z)) / (2 * e), slopeZ = (ground(site.x, site.z + e) - ground(site.x, site.z - e)) / (2 * e);
    const normal = new THREE.Vector3(-slopeX, 1, -slopeZ).normalize(), tilt = new THREE.Quaternion().setFromUnitVectors(up, normal), turn = new THREE.Quaternion().setFromAxisAngle(up, -site.yaw);
    matrix.compose(new THREE.Vector3(site.x, ground(site.x, site.z) + 0.01, site.z), tilt.multiply(turn), new THREE.Vector3(site.scale, 1, site.scale));
    parts.push(base.clone().applyMatrix4(matrix));
  }
  const mesh = new THREE.Mesh(mergeGeometries(parts)!, material);
  mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.renderOrder = 1;
  return mesh;
}

export const trackMaterial = (): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
