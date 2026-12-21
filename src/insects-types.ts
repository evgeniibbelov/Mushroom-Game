/**
 * The small winged and crawling animals of the meadows, the water's edge and the forest floor: dragonflies and damselflies, butterflies, beetles,
 * ladybirds, a bumblebee, a hoverfly, a grasshopper and a bug. The species are the commonest ones of Germany and central Russia.
 */
export type InsectGroup = 'dragonfly' | 'damselfly' | 'butterfly' | 'beetle' | 'ladybird' | 'bee' | 'hoverfly' | 'grasshopper' | 'bug';
/** Where each lives: the water's edge, open meadow and its edges, or the wooded floor. */
export type InsectHabitat = 'water' | 'meadow' | 'wood' | 'steppe';

export type InsectKind =
  | 'southern-hawker' | 'four-spotted-chaser' | 'ruddy-darter' | 'banded-demoiselle'
  | 'brimstone' | 'peacock-butterfly' | 'red-admiral' | 'small-tortoiseshell' | 'cabbage-white' | 'swallowtail' | 'common-blue'
  | 'stag-beetle' | 'rose-chafer' | 'cockchafer' | 'violet-ground-beetle' | 'forest-dung-beetle' | 'spotted-longhorn'
  | 'seven-spot-ladybird' | 'two-spot-ladybird' | 'harlequin-ladybird'
  | 'bumblebee' | 'marmalade-hoverfly' | 'great-green-bush-cricket' | 'firebug'
  // The open steppe's own.
  | 'eastern-clouded-yellow' | 'russian-marbled-white' | 'scarce-swallowtail' | 'small-heath' | 'six-spot-burnet'
  | 'spanish-fly' | 'hungarian-ground-beetle' | 'steppe-lethrus' | 'variegated-ladybird' | 'red-tailed-bumblebee'
  | 'predatory-bush-cricket' | 'italian-locust' | 'field-cricket' | 'striped-shield-bug';

export interface InsectSpec {
  kind: InsectKind; english: string; russian: string; latin: string;
  group: InsectGroup; habitat: InsectHabitat;
  /** How many live in the world. */
  count: number;
  /** Body length in metres at real size, and how much larger than life it is drawn so that a walker can see it. */
  length: number; scale: number;
  /** Colours: the main body, the second colour (wing bar, abdomen bands, elytra), and a spot or eye colour. */
  body: string; accent: string; mark: string;
  /** Whether it flies strongly, and for how long at a time (s). */
  flight: { speed: number; hop: number };
}

export const insectSpecs: InsectSpec[] = [
  // Dragonflies and damselflies, by water.
  { kind: 'southern-hawker', english: 'Southern hawker', russian: 'Коромысло синее', latin: 'Aeshna cyanea', group: 'dragonfly', habitat: 'water', count: 3, length: 0.072, scale: 1.5, body: '#243b2a', accent: '#5fae3a', mark: '#2f78c7', flight: { speed: 4.6, hop: 14 } },
  { kind: 'four-spotted-chaser', english: 'Four-spotted chaser', russian: 'Стрекоза четырёхпятнистая', latin: 'Libellula quadrimaculata', group: 'dragonfly', habitat: 'water', count: 3, length: 0.048, scale: 1.7, body: '#8a6a2a', accent: '#b88a34', mark: '#2a1c10', flight: { speed: 3.8, hop: 10 } },
  { kind: 'ruddy-darter', english: 'Ruddy darter', russian: 'Стрекоза кроваво-красная', latin: 'Sympetrum sanguineum', group: 'dragonfly', habitat: 'water', count: 3, length: 0.038, scale: 1.8, body: '#b5201a', accent: '#d03a24', mark: '#3a1a12', flight: { speed: 3.4, hop: 9 } },
  { kind: 'banded-demoiselle', english: 'Banded demoiselle', russian: 'Красотка-девушка', latin: 'Calopteryx splendens', group: 'damselfly', habitat: 'water', count: 4, length: 0.046, scale: 1.7, body: '#1d6f8f', accent: '#2a9bb5', mark: '#1a1f33', flight: { speed: 1.6, hop: 7 } },
  // Butterflies of the meadows and woodland edges.
  { kind: 'brimstone', english: 'Brimstone', russian: 'Лимонница', latin: 'Gonepteryx rhamni', group: 'butterfly', habitat: 'meadow', count: 4, length: 0.026, scale: 2.2, body: '#3a3a30', accent: '#e8dd3c', mark: '#e08a2a', flight: { speed: 2.4, hop: 12 } },
  { kind: 'peacock-butterfly', english: 'Peacock butterfly', russian: 'Павлиний глаз', latin: 'Aglais io', group: 'butterfly', habitat: 'meadow', count: 4, length: 0.026, scale: 2.2, body: '#2a1a14', accent: '#a52a1c', mark: '#2c3fa0', flight: { speed: 2.2, hop: 10 } },
  { kind: 'red-admiral', english: 'Red admiral', russian: 'Адмирал', latin: 'Vanessa atalanta', group: 'butterfly', habitat: 'meadow', count: 4, length: 0.026, scale: 2.2, body: '#1a1512', accent: '#c4301c', mark: '#f2efe8', flight: { speed: 2.8, hop: 14 } },
  { kind: 'small-tortoiseshell', english: 'Small tortoiseshell', russian: 'Крапивница', latin: 'Aglais urticae', group: 'butterfly', habitat: 'meadow', count: 4, length: 0.022, scale: 2.2, body: '#2a1c14', accent: '#e0701c', mark: '#2a2018', flight: { speed: 2.2, hop: 10 } },
  { kind: 'cabbage-white', english: 'Large white', russian: 'Капустница', latin: 'Pieris brassicae', group: 'butterfly', habitat: 'meadow', count: 5, length: 0.024, scale: 2.2, body: '#2a2a2a', accent: '#f4f2ea', mark: '#17140f', flight: { speed: 2.3, hop: 12 } },
  { kind: 'swallowtail', english: 'Swallowtail', russian: 'Махаон', latin: 'Papilio machaon', group: 'butterfly', habitat: 'meadow', count: 2, length: 0.034, scale: 2.0, body: '#1d1a12', accent: '#f0d23a', mark: '#2d5ea8', flight: { speed: 2.8, hop: 14 } },
  { kind: 'common-blue', english: 'Common blue', russian: 'Голубянка Икар', latin: 'Polyommatus icarus', group: 'butterfly', habitat: 'meadow', count: 4, length: 0.016, scale: 2.6, body: '#4a4638', accent: '#5f86e0', mark: '#e8e2d0', flight: { speed: 1.9, hop: 8 } },
  // Beetles of the forest floor and the flowers.
  { kind: 'stag-beetle', english: 'Stag beetle', russian: 'Жук-олень', latin: 'Lucanus cervus', group: 'beetle', habitat: 'wood', count: 3, length: 0.06, scale: 1.4, body: '#2a1b12', accent: '#6e3a1c', mark: '#a35a2a', flight: { speed: 1.4, hop: 6 } },
  { kind: 'rose-chafer', english: 'Rose chafer', russian: 'Бронзовка золотистая', latin: 'Cetonia aurata', group: 'beetle', habitat: 'meadow', count: 4, length: 0.02, scale: 2.4, body: '#4fa23a', accent: '#bfa13a', mark: '#e8e0b0', flight: { speed: 2.4, hop: 8 } },
  { kind: 'cockchafer', english: 'Cockchafer', russian: 'Майский жук', latin: 'Melolontha melolontha', group: 'beetle', habitat: 'wood', count: 3, length: 0.027, scale: 2.0, body: '#6e3a1c', accent: '#8a4a22', mark: '#e8dcc4', flight: { speed: 2.0, hop: 8 } },
  { kind: 'violet-ground-beetle', english: 'Violet ground beetle', russian: 'Жужелица фиолетовая', latin: 'Carabus violaceus', group: 'beetle', habitat: 'wood', count: 4, length: 0.03, scale: 1.9, body: '#171528', accent: '#4a3a9a', mark: '#2a2250', flight: { speed: 0, hop: 0 } },
  { kind: 'forest-dung-beetle', english: 'Forest dung beetle', russian: 'Навозник лесной', latin: 'Anoplotrupes stercorosus', group: 'beetle', habitat: 'wood', count: 4, length: 0.017, scale: 2.4, body: '#14183a', accent: '#2a3d9a', mark: '#0b0b18', flight: { speed: 1.8, hop: 5 } },
  { kind: 'spotted-longhorn', english: 'Spotted longhorn beetle', russian: 'Усач пятнистый', latin: 'Rutpela maculata', group: 'beetle', habitat: 'meadow', count: 3, length: 0.016, scale: 2.4, body: '#e8c63a', accent: '#17140f', mark: '#17140f', flight: { speed: 1.6, hop: 6 } },
  // Ladybirds.
  { kind: 'seven-spot-ladybird', english: 'Seven-spot ladybird', russian: 'Божья коровка семиточечная', latin: 'Coccinella septempunctata', group: 'ladybird', habitat: 'meadow', count: 7, length: 0.0075, scale: 3.4, body: '#d3231a', accent: '#17140f', mark: '#f0ece0', flight: { speed: 1.2, hop: 3 } },
  { kind: 'two-spot-ladybird', english: 'Two-spot ladybird', russian: 'Божья коровка двуточечная', latin: 'Adalia bipunctata', group: 'ladybird', habitat: 'meadow', count: 5, length: 0.0053, scale: 3.4, body: '#d0261c', accent: '#17140f', mark: '#f0ece0', flight: { speed: 1.2, hop: 3 } },
  { kind: 'harlequin-ladybird', english: 'Harlequin ladybird', russian: 'Божья коровка-арлекин', latin: 'Harmonia axyridis', group: 'ladybird', habitat: 'wood', count: 5, length: 0.007, scale: 3.4, body: '#e2761c', accent: '#17140f', mark: '#f0ece0', flight: { speed: 1.2, hop: 3 } },
  // The rest.
  { kind: 'bumblebee', english: 'Buff-tailed bumblebee', russian: 'Шмель земляной', latin: 'Bombus terrestris', group: 'bee', habitat: 'meadow', count: 6, length: 0.021, scale: 2.2, body: '#16120e', accent: '#e8b81c', mark: '#f4efe4', flight: { speed: 2.0, hop: 10 } },
  { kind: 'marmalade-hoverfly', english: 'Marmalade hoverfly', russian: 'Журчалка полосатая', latin: 'Episyrphus balteatus', group: 'hoverfly', habitat: 'meadow', count: 6, length: 0.011, scale: 3.0, body: '#d9731c', accent: '#17140f', mark: '#7a2a1a', flight: { speed: 2.6, hop: 5 } },
  { kind: 'great-green-bush-cricket', english: 'Great green bush-cricket', russian: 'Зелёный кузнечик', latin: 'Tettigonia viridissima', group: 'grasshopper', habitat: 'meadow', count: 5, length: 0.035, scale: 2.0, body: '#6fb23a', accent: '#8a5a2a', mark: '#c43a2a', flight: { speed: 1.6, hop: 4 } },
  { kind: 'firebug', english: 'Firebug', russian: 'Клоп-солдатик', latin: 'Pyrrhocoris apterus', group: 'bug', habitat: 'wood', count: 8, length: 0.01, scale: 3.0, body: '#d4261a', accent: '#17140f', mark: '#17140f', flight: { speed: 0, hop: 0 } },
  // The steppe: butterflies and a burnet moth of the dry grass, beetles on the flowers and the bare ground, bumblebees, grasshoppers and a shield bug.
  { kind: 'eastern-clouded-yellow', english: 'Eastern pale clouded yellow', russian: 'Желтушка степная', latin: 'Colias erate', group: 'butterfly', habitat: 'steppe', count: 7, length: 0.026, scale: 2.2, body: '#4a4a2a', accent: '#efd548', mark: '#17140f', flight: { speed: 2.7, hop: 14 } },
  { kind: 'russian-marbled-white', english: 'Russian marbled white', russian: 'Пестроглазка русская', latin: 'Melanargia russiae', group: 'butterfly', habitat: 'steppe', count: 6, length: 0.028, scale: 2.2, body: '#2a2a2a', accent: '#f4f1e8', mark: '#17140f', flight: { speed: 2.0, hop: 10 } },
  { kind: 'scarce-swallowtail', english: 'Scarce swallowtail', russian: 'Подалирий', latin: 'Iphiclides podalirius', group: 'butterfly', habitat: 'steppe', count: 3, length: 0.036, scale: 2.0, body: '#1d1a12', accent: '#f2ecb8', mark: '#2d5ea8', flight: { speed: 2.9, hop: 14 } },
  { kind: 'small-heath', english: 'Small heath', russian: 'Сенница Памфил', latin: 'Coenonympha pamphilus', group: 'butterfly', habitat: 'steppe', count: 7, length: 0.015, scale: 2.6, body: '#5a4a30', accent: '#d9a050', mark: '#1a1410', flight: { speed: 1.7, hop: 7 } },
  { kind: 'six-spot-burnet', english: 'Six-spot burnet', russian: 'Пестрянка таволговая', latin: 'Zygaena filipendulae', group: 'butterfly', habitat: 'steppe', count: 7, length: 0.019, scale: 2.5, body: '#16202c', accent: '#cc2a20', mark: '#16202c', flight: { speed: 1.5, hop: 7 } },
  { kind: 'spanish-fly', english: 'Spanish fly', russian: 'Шпанская мушка', latin: 'Lytta vesicatoria', group: 'beetle', habitat: 'steppe', count: 4, length: 0.018, scale: 2.4, body: '#2fa05a', accent: '#1f6a3a', mark: '#d8e6c0', flight: { speed: 2.0, hop: 7 } },
  { kind: 'hungarian-ground-beetle', english: 'Hungarian ground beetle', russian: 'Жужелица венгерская', latin: 'Carabus hungaricus', group: 'beetle', habitat: 'steppe', count: 5, length: 0.024, scale: 2.0, body: '#2a2f1a', accent: '#6a7a2a', mark: '#2a2f1a', flight: { speed: 0, hop: 0 } },
  { kind: 'steppe-lethrus', english: 'Wingless dung beetle', russian: 'Лётрус бескрылый', latin: 'Lethrus apterus', group: 'beetle', habitat: 'steppe', count: 4, length: 0.02, scale: 2.3, body: '#14110f', accent: '#2a2420', mark: '#3a2a20', flight: { speed: 0, hop: 0 } },
  { kind: 'variegated-ladybird', english: 'Variegated ladybird', russian: 'Божья коровка изменчивая', latin: 'Hippodamia variegata', group: 'ladybird', habitat: 'steppe', count: 6, length: 0.0045, scale: 3.6, body: '#e8541c', accent: '#17140f', mark: '#f0ece0', flight: { speed: 1.2, hop: 3 } },
  { kind: 'red-tailed-bumblebee', english: 'Red-tailed bumblebee', russian: 'Шмель каменный', latin: 'Bombus lapidarius', group: 'bee', habitat: 'steppe', count: 6, length: 0.02, scale: 2.2, body: '#16120e', accent: '#241a14', mark: '#c8321c', flight: { speed: 2.0, hop: 10 } },
  { kind: 'predatory-bush-cricket', english: 'Predatory bush-cricket', russian: 'Дыбка степная', latin: 'Saga pedo', group: 'grasshopper', habitat: 'steppe', count: 4, length: 0.075, scale: 1.5, body: '#9cc35a', accent: '#c8d890', mark: '#8a5a2a', flight: { speed: 0, hop: 0 } },
  { kind: 'italian-locust', english: 'Italian locust', russian: 'Прус итальянский', latin: 'Calliptamus italicus', group: 'grasshopper', habitat: 'steppe', count: 7, length: 0.026, scale: 2.4, body: '#8a7a52', accent: '#b05a3a', mark: '#c43a2a', flight: { speed: 1.6, hop: 4 } },
  { kind: 'field-cricket', english: 'Field cricket', russian: 'Сверчок полевой', latin: 'Gryllus campestris', group: 'grasshopper', habitat: 'steppe', count: 5, length: 0.024, scale: 2.4, body: '#16110d', accent: '#4a2a14', mark: '#c8a030', flight: { speed: 0, hop: 0 } },
  { kind: 'striped-shield-bug', english: 'Striped shield bug', russian: 'Графозома полосатая', latin: 'Graphosoma lineatum', group: 'bug', habitat: 'steppe', count: 8, length: 0.011, scale: 3.0, body: '#d4261a', accent: '#17140f', mark: '#17140f', flight: { speed: 0, hop: 0 } },
];

export const insectKinds = insectSpecs.map(spec => spec.kind);
export const insectSpec = (kind: InsectKind): InsectSpec => insectSpecs.find(spec => spec.kind === kind)!;
export const isInsect = (kind: string): kind is InsectKind => insectSpecs.some(spec => spec.kind === kind);
export const insectPopulation = insectSpecs.reduce((sum, spec) => sum + spec.count, 0);

/** Game data tables for `wildlife.ts` and `ui.ts` to spread into their own. */
export const insectNames = Object.fromEntries(insectSpecs.map(spec => [spec.kind, { english: spec.english, russian: spec.russian }])) as Record<InsectKind, { english: string; russian: string }>;
/** Insects never warn or flee as other animals do; they simply go about their business. */
export const insectRules = Object.fromEntries(insectSpecs.map(spec => [spec.kind, { name: spec.latin, alert: 0, flee: 0, safe: 0, speed: 0 }])) as Record<InsectKind, { name: string; alert: number; flee: number; safe: number; speed: number }>;
export const insectMarkerColors = Object.fromEntries(insectSpecs.map(spec => [spec.kind, spec.group === 'beetle' || spec.group === 'bug' ? spec.accent === '#17140f' || spec.accent.length < 1 ? spec.body : spec.body : spec.accent])) as Record<InsectKind, string>;
const symbolOf: Record<InsectGroup, string> = { dragonfly: 'Dr', damselfly: 'Dm', butterfly: 'Bf', beetle: 'Bt', ladybird: 'Lb', bee: 'Bb', hoverfly: 'Hf', grasshopper: 'Gh', bug: 'Fb' };
export const insectSymbols = Object.fromEntries(insectSpecs.map(spec => [spec.kind, symbolOf[spec.group]])) as Record<InsectKind, string>;
