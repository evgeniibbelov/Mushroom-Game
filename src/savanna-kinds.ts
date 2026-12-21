/**
 * The savanna's animals as game data: names, warning distances, map colours and symbols, and how each one behaves. No imports, so `wildlife.ts`
 * and `ui.ts` can spread these tables into their own without a cycle.
 */
export const savannaHerbivores = ['giraffe', 'giraffe-calf', 'zebra', 'zebra-foal', 'wildebeest', 'gazelle', 'impala', 'kudu', 'topi', 'waterbuck', 'warthog', 'warthog-piglet', 'elephant', 'elephant-calf', 'rhino', 'buffalo', 'hippo', 'hippo-calf'] as const;
export const savannaPredators = ['lion', 'lioness', 'lion-cub', 'hyena', 'leopard', 'cheetah', 'jackal'] as const;
export const savannaPrimates = ['baboon', 'vervet', 'baboon-infant', 'vervet-infant'] as const;
export const savannaBirdKinds = ['ostrich', 'ostrich-hen', 'ostrich-chick', 'secretary-bird', 'guinea-fowl', 'flamingo', 'shoebill', 'vulture'] as const;
export const savannaReptiles = ['crocodile', 'crocodile-small'] as const;
/** Cobras on the savanna reuse the desert's `cobra`; the black mamba is its own kind. */
export const savannaSnakes = ['black-mamba'] as const;
export const savannaSmall = ['termite', 'meerkat', 'aardvark', 'porcupine'] as const;
export type SavannaKind = typeof savannaHerbivores[number] | typeof savannaPredators[number] | typeof savannaPrimates[number] | typeof savannaBirdKinds[number] | typeof savannaReptiles[number] | typeof savannaSmall[number];
export type SavannaSnakeKind = typeof savannaSnakes[number];
export const savannaKinds: readonly SavannaKind[] = [...savannaHerbivores, ...savannaPredators, ...savannaPrimates, ...savannaBirdKinds, ...savannaReptiles, ...savannaSmall];
export const isSavannaCreature = (kind: string): kind is SavannaKind => (savannaKinds as readonly string[]).includes(kind);
export const isSavannaSnake = (kind: string): kind is SavannaSnakeKind => (savannaSnakes as readonly string[]).includes(kind);

/** Animals that hold their ground, warn three times and then charge: the walker who stays within reach ends the walk. */
const dangerous: readonly string[] = ['lion', 'lioness', 'hyena', 'leopard', 'elephant', 'rhino', 'buffalo', 'hippo', 'crocodile'];
export const isSavannaDanger = (kind: string): boolean => dangerous.includes(kind);

export const savannaNames: Record<SavannaKind | SavannaSnakeKind, { english: string; russian: string }> = {
  giraffe: { english: 'Masai giraffe', russian: 'Жираф' },
  'giraffe-calf': { english: 'Giraffe calf', russian: 'Детёныш жирафа' },
  zebra: { english: 'Plains zebra', russian: 'Равнинная зебра' },
  'zebra-foal': { english: 'Zebra foal', russian: 'Жеребёнок зебры' },
  wildebeest: { english: 'Blue wildebeest', russian: 'Голубой гну' },
  gazelle: { english: "Thomson's gazelle", russian: 'Газель Томсона' },
  impala: { english: 'Impala', russian: 'Импала' },
  kudu: { english: 'Greater kudu', russian: 'Большой куду' },
  topi: { english: 'Topi', russian: 'Топи' },
  waterbuck: { english: 'Waterbuck', russian: 'Водяной козёл' },
  warthog: { english: 'Common warthog', russian: 'Бородавочник' },
  'warthog-piglet': { english: 'Warthog piglet', russian: 'Поросёнок бородавочника' },
  elephant: { english: 'African elephant', russian: 'Африканский слон' },
  'elephant-calf': { english: 'Elephant calf', russian: 'Слонёнок' },
  rhino: { english: 'White rhinoceros', russian: 'Белый носорог' },
  buffalo: { english: 'Cape buffalo', russian: 'Африканский буйвол' },
  hippo: { english: 'Hippopotamus', russian: 'Бегемот' },
  'hippo-calf': { english: 'Hippopotamus calf', russian: 'Детёныш бегемота' },
  lion: { english: 'Lion', russian: 'Лев' },
  lioness: { english: 'Lioness', russian: 'Львица' },
  'lion-cub': { english: 'Lion cub', russian: 'Львёнок' },
  hyena: { english: 'Spotted hyena', russian: 'Пятнистая гиена' },
  leopard: { english: 'Leopard', russian: 'Леопард' },
  cheetah: { english: 'Cheetah', russian: 'Гепард' },
  jackal: { english: 'Black-backed jackal', russian: 'Чепрачный шакал' },
  baboon: { english: 'Olive baboon', russian: 'Оливковый павиан' },
  vervet: { english: 'Vervet monkey', russian: 'Верветка' },
  'baboon-infant': { english: 'Baboon infant', russian: 'Детёныш павиана' },
  'vervet-infant': { english: 'Vervet infant', russian: 'Детёныш верветки' },
  ostrich: { english: 'Common ostrich (cock)', russian: 'Африканский страус (самец)' },
  'ostrich-hen': { english: 'Common ostrich (hen)', russian: 'Африканский страус (самка)' },
  'ostrich-chick': { english: 'Ostrich chick', russian: 'Страусёнок' },
  'secretary-bird': { english: 'Secretary bird', russian: 'Птица-секретарь' },
  'guinea-fowl': { english: 'Helmeted guineafowl', russian: 'Шлемоносная цесарка' },
  flamingo: { english: 'Greater flamingo', russian: 'Розовый фламинго' },
  shoebill: { english: 'Shoebill', russian: 'Китоглав' },
  vulture: { english: 'Griffon vulture', russian: 'Сип-гриф' },
  crocodile: { english: 'Nile crocodile', russian: 'Нильский крокодил' },
  'crocodile-small': { english: 'Young Nile crocodile', russian: 'Молодой нильский крокодил' },
  termite: { english: 'Savanna termite', russian: 'Саванновый термит' },
  meerkat: { english: 'Meerkat', russian: 'Суриката' },
  aardvark: { english: 'Aardvark (African anteater)', russian: 'Трубкозуб (африканский муравьед)' },
  porcupine: { english: 'Cape porcupine', russian: 'Капский дикобраз' },
  'black-mamba': { english: 'Black mamba', russian: 'Чёрная мамба' },
};

/** Warning distances in metres and top speed (m/s), as in `animalRules`: the animal warns inside `alert`, flees (or, for dangerous ones, charges) inside `flee`, and is safe again beyond `safe`. */
export const savannaRules: Record<SavannaKind | SavannaSnakeKind, { name: string; alert: number; flee: number; safe: number; speed: number }> = {
  giraffe: { name: 'Giraffe', alert: 50, flee: 30, safe: 85, speed: 13 },
  'giraffe-calf': { name: 'Giraffe calf', alert: 46, flee: 28, safe: 80, speed: 12 },
  zebra: { name: 'Zebra', alert: 44, flee: 26, safe: 80, speed: 14 },
  'zebra-foal': { name: 'Zebra foal', alert: 40, flee: 24, safe: 75, speed: 12 },
  wildebeest: { name: 'Wildebeest', alert: 44, flee: 26, safe: 80, speed: 13 },
  gazelle: { name: 'Gazelle', alert: 48, flee: 30, safe: 85, speed: 17 },
  impala: { name: 'Impala', alert: 44, flee: 27, safe: 80, speed: 15 },
  kudu: { name: 'Kudu', alert: 42, flee: 26, safe: 75, speed: 12 },
  topi: { name: 'Topi', alert: 42, flee: 25, safe: 75, speed: 14 },
  waterbuck: { name: 'Waterbuck', alert: 38, flee: 22, safe: 65, speed: 11 },
  warthog: { name: 'Warthog', alert: 32, flee: 18, safe: 60, speed: 12 },
  'warthog-piglet': { name: 'Warthog piglet', alert: 28, flee: 16, safe: 55, speed: 9 },
  elephant: { name: 'Elephant', alert: 40, flee: 20, safe: 55, speed: 7 },
  'elephant-calf': { name: 'Elephant calf', alert: 34, flee: 16, safe: 50, speed: 6 },
  rhino: { name: 'Rhino', alert: 36, flee: 18, safe: 55, speed: 8.5 },
  buffalo: { name: 'Buffalo', alert: 38, flee: 18, safe: 55, speed: 9.5 },
  hippo: { name: 'Hippo', alert: 26, flee: 12, safe: 40, speed: 8 },
  'hippo-calf': { name: 'Hippo calf', alert: 18, flee: 5, safe: 28, speed: 5 },
  lion: { name: 'Lion', alert: 36, flee: 17, safe: 55, speed: 9 },
  lioness: { name: 'Lioness', alert: 34, flee: 16, safe: 55, speed: 9.5 },
  'lion-cub': { name: 'Lion cub', alert: 26, flee: 12, safe: 40, speed: 6 },
  hyena: { name: 'Hyena', alert: 34, flee: 16, safe: 55, speed: 9.5 },
  leopard: { name: 'Leopard', alert: 32, flee: 15, safe: 55, speed: 10 },
  cheetah: { name: 'Cheetah', alert: 46, flee: 26, safe: 85, speed: 17 },
  jackal: { name: 'Jackal', alert: 36, flee: 20, safe: 65, speed: 10 },
  baboon: { name: 'Baboon', alert: 34, flee: 18, safe: 60, speed: 9 },
  vervet: { name: 'Vervet', alert: 30, flee: 16, safe: 55, speed: 8 },
  'baboon-infant': { name: 'Baboon infant', alert: 28, flee: 14, safe: 50, speed: 6 },
  'vervet-infant': { name: 'Vervet infant', alert: 26, flee: 13, safe: 48, speed: 5.5 },
  ostrich: { name: 'Ostrich', alert: 50, flee: 30, safe: 90, speed: 16 },
  'ostrich-hen': { name: 'Ostrich hen', alert: 50, flee: 30, safe: 90, speed: 15 },
  'ostrich-chick': { name: 'Ostrich chick', alert: 30, flee: 16, safe: 60, speed: 8 },
  'secretary-bird': { name: 'Secretary bird', alert: 38, flee: 22, safe: 65, speed: 7 },
  'guinea-fowl': { name: 'Guineafowl', alert: 30, flee: 16, safe: 55, speed: 7 },
  flamingo: { name: 'Flamingo', alert: 44, flee: 26, safe: 80, speed: 6 },
  shoebill: { name: 'Shoebill', alert: 26, flee: 12, safe: 45, speed: 5 },
  vulture: { name: 'Vulture', alert: 32, flee: 16, safe: 55, speed: 6 },
  crocodile: { name: 'Crocodile', alert: 22, flee: 8, safe: 35, speed: 6 },
  'crocodile-small': { name: 'Young crocodile', alert: 16, flee: 6, safe: 28, speed: 4.5 },
  termite: { name: 'Termite', alert: 3, flee: 1, safe: 6, speed: 0.1 },
  meerkat: { name: 'Meerkat', alert: 26, flee: 12, safe: 40, speed: 6 },
  aardvark: { name: 'Aardvark', alert: 24, flee: 11, safe: 40, speed: 9 },
  porcupine: { name: 'Porcupine', alert: 16, flee: 7, safe: 26, speed: 3.2 },
  'black-mamba': { name: 'Black mamba', alert: 8, flee: 3, safe: 16, speed: 6 },
};

export const savannaMarkerColors: Record<SavannaKind | SavannaSnakeKind, string> = {
  giraffe: '#d2a65a', 'giraffe-calf': '#e0bd7c', zebra: '#d9d6cc', 'zebra-foal': '#e4e0d4', wildebeest: '#7d8590', gazelle: '#d6a678', impala: '#c47a45', kudu: '#9b8e84', topi: '#9a5a3a', waterbuck: '#8b7f72',
  warthog: '#6d6a68', 'warthog-piglet': '#8b8683', elephant: '#a29a95', 'elephant-calf': '#b8b0aa', rhino: '#8f8b86', buffalo: '#4d4742', hippo: '#8c7f87', 'hippo-calf': '#a4979f', lion: '#d4a85a', lioness: '#d9b477', 'lion-cub': '#e6c48c',
  hyena: '#a88b5c', leopard: '#d9a441', cheetah: '#e0b45a', jackal: '#b9824d', baboon: '#8a7a55', vervet: '#9ea09a', 'baboon-infant': '#a4966c', 'vervet-infant': '#b4b6ae', ostrich: '#3c3c3c', 'ostrich-hen': '#8d806c', 'ostrich-chick': '#b5a78a', 'secretary-bird': '#b8bdc2',
  'guinea-fowl': '#3d4650', flamingo: '#e88a9a', shoebill: '#6f8396', vulture: '#8a7660', crocodile: '#6f7a48', 'crocodile-small': '#86915a', termite: '#c9ab80', meerkat: '#c6a97b', aardvark: '#9a8b7c', porcupine: '#4a4038', 'black-mamba': '#5a5f54',
};
export const savannaSymbols: Record<SavannaKind | SavannaSnakeKind, string> = {
  giraffe: 'Gf', 'giraffe-calf': 'Gc', zebra: 'Zb', 'zebra-foal': 'Zf', wildebeest: 'Wb', gazelle: 'Gz', impala: 'Im', kudu: 'Ku', topi: 'Tp', waterbuck: 'Wk', warthog: 'Wg', 'warthog-piglet': 'Wp',
  elephant: 'Ep', 'elephant-calf': 'Ec', rhino: 'Rh', buffalo: 'Bf', hippo: 'Hi', 'hippo-calf': 'Hc', lion: 'Lo', lioness: 'Ls', 'lion-cub': 'Lc', hyena: 'Hy', leopard: 'Lp', cheetah: 'Ct', jackal: 'Jk', baboon: 'Bb', vervet: 'Vm', 'baboon-infant': 'Bi', 'vervet-infant': 'Vi',
  ostrich: 'Os', 'ostrich-hen': 'Oh', 'ostrich-chick': 'Oc', 'secretary-bird': 'Sb', 'guinea-fowl': 'Gn', flamingo: 'Fl', shoebill: 'Sh', vulture: 'Vu', crocodile: 'Cr', 'crocodile-small': 'Cs', termite: 'Te', meerkat: 'Mk', aardvark: 'Av', porcupine: 'Pc',
  'black-mamba': 'Bm',
};

/** Until real savanna recordings exist, each savanna animal borrows the voice of an animal that already has one (an elephant trumpets with the bear's roar, and so on). */
export const savannaVoiceProxy: Record<SavannaKind | SavannaSnakeKind, string> = {
  giraffe: 'roe-deer', 'giraffe-calf': 'roe-deer', zebra: 'red-deer', 'zebra-foal': 'roe-deer', wildebeest: 'wild-boar', gazelle: 'roe-deer', impala: 'roe-deer', kudu: 'roe-deer', topi: 'saiga', waterbuck: 'red-deer',
  warthog: 'wild-boar', 'warthog-piglet': 'wild-boar', elephant: 'bear', 'elephant-calf': 'wild-boar', rhino: 'bear', buffalo: 'wild-boar', hippo: 'bear', 'hippo-calf': 'wild-boar',
  lion: 'bear', lioness: 'bear', 'lion-cub': 'hare', hyena: 'fox', leopard: 'bear', cheetah: 'bear', jackal: 'fox', baboon: 'jay', vervet: 'squirrel', 'baboon-infant': 'robin', 'vervet-infant': 'robin',
  ostrich: 'bustard', 'ostrich-hen': 'bustard', 'ostrich-chick': 'robin', 'secretary-bird': 'jay', 'guinea-fowl': 'jay', flamingo: 'bustard', shoebill: 'bustard', vulture: 'jay',
  crocodile: 'monitor', 'crocodile-small': 'monitor', termite: 'rodent', meerkat: 'rodent', aardvark: 'wild-boar', porcupine: 'rodent', 'black-mamba': 'cobra',
};
