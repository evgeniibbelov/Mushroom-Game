import { language } from './i18n';
export type MushroomKind = keyof typeof species;
export type Location = 'world' | 'held' | 'basket';
export type Decision = 'keep' | 'discard';
export type Position = { x: number; y: number; z: number };

export interface SpeciesDefinition {
  name: string;
  edible: boolean;
  /** Not edible but harmless and useful (bracket fungi): collecting it is rewarded like an edible one. */
  medicinal?: boolean;
  shape: 'bolete' | 'funnel' | 'amanita' | 'parasol' | 'morel' | 'round' | 'bell' | 'russula' | 'honey' | 'frond' | 'puffball' | 'conk';
  cap: string;
  stem: string;
  underside: string;
  spots: boolean;
  weightRange: readonly [number, number];
}

export const species = {
  porcini: { name: 'Porcini', edible: true, shape: 'bolete', cap: '#765039', stem: '#e8dcc0', underside: '#c7bf8c', spots: false, weightRange: [80, 240] },
  chanterelle: { name: 'Chanterelle', edible: true, shape: 'funnel', cap: '#dda23d', stem: '#e9b950', underside: '#d99d38', spots: false, weightRange: [8, 30] },
  'fly-agaric': { name: 'Fly agaric', edible: false, shape: 'amanita', cap: '#bc3f25', stem: '#e8dcc0', underside: '#e6d9b5', spots: true, weightRange: [50, 150] },
  'bay-bolete': { name: 'Bay bolete', edible: true, shape: 'bolete', cap: '#4d3021', stem: '#ba905c', underside: '#a9ad63', spots: false, weightRange: [45, 140] },
  parasol: { name: 'Parasol mushroom', edible: true, shape: 'parasol', cap: '#ddd0b6', stem: '#bba482', underside: '#efe3cb', spots: true, weightRange: [60, 180] },
  morel: { name: 'Common morel', edible: true, shape: 'morel', cap: '#ac8751', stem: '#e6d8b7', underside: '#b39b6a', spots: false, weightRange: [10, 35] },
  'saffron-milkcap': { name: 'Saffron milkcap', edible: true, shape: 'funnel', cap: '#d97a30', stem: '#e09a55', underside: '#e08c3c', spots: false, weightRange: [25, 80] },
  hedgehog: { name: 'Wood hedgehog', edible: true, shape: 'round', cap: '#e2c99e', stem: '#e8dcc2', underside: '#ddc6a0', spots: false, weightRange: [20, 70] },
  'death-cap': { name: 'Death cap', edible: false, shape: 'amanita', cap: '#8e9760', stem: '#e2dfc6', underside: '#ece9d5', spots: false, weightRange: [40, 100] },
  'destroying-angel': { name: 'Destroying angel', edible: false, shape: 'bell', cap: '#eee9d9', stem: '#eeeadd', underside: '#e9e4d7', spots: false, weightRange: [35, 90] },
  'panther-cap': { name: 'Panther cap', edible: false, shape: 'amanita', cap: '#775b3c', stem: '#e5dbc6', underside: '#e6dcc8', spots: true, weightRange: [40, 110] },
  'deadly-webcap': { name: 'Deadly webcap', edible: false, shape: 'bell', cap: '#a4572b', stem: '#b67c3c', underside: '#946039', spots: false, weightRange: [12, 40] },
  'sulphur-tuft': { name: 'Sulphur tuft', edible: false, shape: 'round', cap: '#d4bd49', stem: '#c6b24e', underside: '#92984b', spots: false, weightRange: [5, 20] },
  'birch-bolete': { name: 'Birch bolete', edible: true, shape: 'bolete', cap: '#8a7660', stem: '#e4dfd2', underside: '#d8d2bd', spots: false, weightRange: [40, 160] },
  'aspen-bolete': { name: 'Orange birch bolete', edible: true, shape: 'bolete', cap: '#b9531f', stem: '#e8e1d2', underside: '#e1dbc6', spots: false, weightRange: [50, 200] },
  'slippery-jack': { name: 'Slippery jack', edible: true, shape: 'bolete', cap: '#6b4325', stem: '#ead9a2', underside: '#e0c24a', spots: false, weightRange: [20, 70] },
  'devils-bolete': { name: "Devil's bolete", edible: false, shape: 'bolete', cap: '#d8d2bd', stem: '#d79a47', underside: '#c4412b', spots: false, weightRange: [90, 300] },
  'honey-fungus': { name: 'Honey fungus', edible: true, shape: 'honey', cap: '#b78b4c', stem: '#cdb48a', underside: '#e9dcb8', spots: false, weightRange: [30, 120] },
  'green-russula': { name: 'Green-cracking russula', edible: true, shape: 'russula', cap: '#7f9d5d', stem: '#f1efe6', underside: '#f0ecdc', spots: false, weightRange: [20, 70] },
  sickener: { name: 'The sickener', edible: false, shape: 'russula', cap: '#c42a28', stem: '#f3efe8', underside: '#f1ede0', spots: false, weightRange: [15, 50] },
  'milk-mushroom': { name: 'Milk mushroom', edible: true, shape: 'russula', cap: '#e9e2cb', stem: '#eee8d6', underside: '#ece4c9', spots: false, weightRange: [60, 200] },
  'hen-of-the-woods': { name: 'Hen of the woods', edible: true, shape: 'frond', cap: '#a98240', stem: '#d9c58f', underside: '#e6d6a6', spots: false, weightRange: [900, 3200] },
  'common-puffball': { name: 'Common puffball', edible: true, shape: 'puffball', cap: '#e6dcc4', stem: '#e6dcc4', underside: '#e6dcc4', spots: false, weightRange: [8, 30] },
  chaga: { name: 'Chaga', edible: true, shape: 'conk', cap: '#17110d', stem: '#17110d', underside: '#7a4a24', spots: false, weightRange: [300, 3500] },
  'tinder-fungus': { name: 'Tinder fungus', edible: false, medicinal: true, shape: 'conk', cap: '#8c8173', stem: '#8c8173', underside: '#a58b66', spots: false, weightRange: [200, 2500] },
  'birch-polypore': { name: 'Birch polypore', edible: false, medicinal: true, shape: 'conk', cap: '#c8b496', stem: '#c8b496', underside: '#efe8d8', spots: false, weightRange: [60, 900] },
  'red-belted-conk': { name: 'Red-belted conk', edible: false, medicinal: true, shape: 'conk', cap: '#2c231d', stem: '#2c231d', underside: '#e9d9ae', spots: false, weightRange: [150, 1800] },
  'oak-bracket': { name: 'Oak bracket', edible: false, medicinal: true, shape: 'conk', cap: '#4b3320', stem: '#4b3320', underside: '#a8742f', spots: false, weightRange: [200, 3000] },
  earthball: { name: 'Common earthball', edible: false, shape: 'puffball', cap: '#a98a3e', stem: '#a98a3e', underside: '#a98a3e', spots: false, weightRange: [20, 70] },
} satisfies Record<string, SpeciesDefinition>;

/** Bracket fungi that are inedible but harmless medicinal ones: keeping them is rewarded, not punished. */
export const isMedicinal = (kind: string): boolean => !!(species as Record<string, SpeciesDefinition>)[kind]?.medicinal;

/** Boletes and fly agarics are what deer and elk go for. */
export const grazedByDeer = (kind: MushroomKind): boolean => kind === 'fly-agaric' || (species[kind].shape === 'bolete' && kind !== 'devils-bolete');

export const scientificNames: Record<MushroomKind, string> = {
  porcini: 'Boletus edulis', chanterelle: 'Cantharellus cibarius', 'fly-agaric': 'Amanita muscaria',
  'bay-bolete': 'Imleria badia', parasol: 'Macrolepiota procera', morel: 'Morchella esculenta',
  'saffron-milkcap': 'Lactarius deliciosus', hedgehog: 'Hydnum repandum', 'death-cap': 'Amanita phalloides',
  'destroying-angel': 'Amanita virosa', 'panther-cap': 'Amanita pantherina', 'deadly-webcap': 'Cortinarius rubellus',
  'sulphur-tuft': 'Hypholoma fasciculare',
  'birch-bolete': 'Leccinum scabrum', 'aspen-bolete': 'Leccinum aurantiacum', 'slippery-jack': 'Suillus luteus',
  'devils-bolete': 'Rubroboletus satanas', 'honey-fungus': 'Armillaria mellea', 'green-russula': 'Russula virescens',
  sickener: 'Russula emetica', 'milk-mushroom': 'Lactarius resimus', 'hen-of-the-woods': 'Grifola frondosa',
  'common-puffball': 'Lycoperdon perlatum', earthball: 'Scleroderma citrinum', chaga: 'Inonotus obliquus', 'tinder-fungus': 'Fomes fomentarius', 'birch-polypore': 'Fomitopsis betulina', 'red-belted-conk': 'Fomitopsis pinicola', 'oak-bracket': 'Phellinus robustus',
};

/** Common name in the chosen language. */
export const mushroomName = (kind: MushroomKind): string => language === 'ru' ? russianNames[kind] : species[kind].name;

export const russianNames: Record<MushroomKind, string> = {
  porcini: 'Белый гриб', chanterelle: 'Лисичка обыкновенная', 'fly-agaric': 'Мухомор красный',
  'bay-bolete': 'Польский гриб', parasol: 'Гриб-зонтик пёстрый', morel: 'Сморчок настоящий',
  'saffron-milkcap': 'Рыжик настоящий', hedgehog: 'Ежовик жёлтый', 'death-cap': 'Бледная поганка',
  'destroying-angel': 'Мухомор вонючий', 'panther-cap': 'Мухомор пантерный', 'deadly-webcap': 'Паутинник красивейший',
  'sulphur-tuft': 'Ложноопёнок серно-жёлтый',
  'birch-bolete': 'Подберёзовик обыкновенный', 'aspen-bolete': 'Подосиновик красный', 'slippery-jack': 'Маслёнок обыкновенный',
  'devils-bolete': 'Сатанинский гриб', 'honey-fungus': 'Опёнок осенний', 'green-russula': 'Сыроежка зеленоватая',
  sickener: 'Сыроежка рвотная', 'milk-mushroom': 'Груздь настоящий', 'hen-of-the-woods': 'Гриб-баран (грифола курчавая)',
  'common-puffball': 'Дождевик шиповатый', earthball: 'Ложный дождевик (склеродерма лимонная)', chaga: 'Чага (берёзовый гриб)', 'tinder-fungus': 'Трутовик настоящий', 'birch-polypore': 'Берёзовый трутовик', 'red-belted-conk': 'Трутовик окаймлённый', 'oak-bracket': 'Дубовый трутовик',
};

export interface Specimen {
  id: number;
  kind: MushroomKind;
  location: Location;
  position: Position;
  origin: Position;
  revealed: boolean;
  decisions: Decision[];
  weightGrams: number;
  fallen: boolean;
  /** Size multiplier of the world model; 1 for ordinary mushrooms. */
  scale: number;
  /** Rotation about the vertical axis of the world model. */
  yaw: number;
  /** A young fruiting body growing beside an adult: smaller, with a closed rounded cap. */
  young?: boolean;
  /** Age of a bracket fungus: 0 young, 1 mature, 2 old. */
  age?: number;
  /** A bracket fungus grown on a fallen log: its back is straight along the log instead of curled round a standing trunk. */
  straight?: boolean;
  /** Direction the mushroom grows along (unit vector) when it sprouts from a trunk, stump or log instead of from level ground. */
  normal?: Position;
  /** Share (0-1) of the cap that deer or elk have eaten. */
  eaten?: number;
  /** Weight before any animal took a bite. */
  fullWeightGrams?: number;
}

export interface Finding {
  id: number;
  name: string;
  edible: boolean;
  medicinal: boolean;
  decision: Decision;
  correct: boolean;
  points: number;
  score: number;
  gameOver: boolean;
}

export class MushroomCollection {
  readonly specimens: Specimen[];
  readonly basket = new Set<number>();
  heldId: number | null = null;
  score = 0;
  gameOver = false;
  gameOverReason: 'score' | 'wolf' | 'bear' | 'adder' | 'snow-leopard' | 'scorpion' | 'savanna' | null = null;
  private readonly rewardedRejections = new Set<number>();

  constructor(spawns: { kind: MushroomKind; position: Position; scale?: number; yaw?: number; young?: boolean; age?: number; straight?: boolean; normal?: Position }[]) {
    this.specimens = spawns.map((spawn, index) => ({
      id: index,
      kind: spawn.kind,
      location: 'world',
      position: { ...spawn.position },
      origin: { ...spawn.position },
      revealed: false,
      decisions: [],
      fallen: false,
      scale: spawn.scale ?? 1,
      yaw: spawn.yaw ?? 0,
      young: spawn.young,
      age: spawn.age,
      straight: spawn.straight,
      normal: spawn.normal,
      // A sized spawn weighs in proportion to its size across the species range.
      weightGrams: Math.round(species[spawn.kind].weightRange[0] + (spawn.scale === undefined ? ((index * 9301 + Object.keys(species).indexOf(spawn.kind) * 49297 + 6781) % 233280) / 233280 : Math.min(1, Math.max(0, spawn.scale - 0.5))) * (species[spawn.kind].weightRange[1] - species[spawn.kind].weightRange[0])),
    }));
  }

  inspect(id: number): boolean {
    const specimen = this.specimens.find(item => item.id === id);
    if (this.gameOver || this.heldId !== null || !specimen || specimen.location !== 'world') return false;
    specimen.location = 'held';
    this.heldId = id;
    return true;
  }

  cancel(dropPosition?: Position): boolean {
    const specimen = this.held;
    if (this.gameOver || !specimen) return false;
    specimen.location = 'world';
    if (dropPosition) { specimen.position = { ...dropPosition }; specimen.fallen = true; }
    this.score += this.rewardRejection(specimen);
    this.heldId = null;
    return true;
  }

  decide(decision: Decision, dropPosition?: Position): Finding | null {
    const specimen = this.held;
    if (this.gameOver || !specimen || (decision === 'discard' && !dropPosition)) return null;
    const information = species[specimen.kind];
    specimen.revealed = true;
    specimen.decisions.push(decision);
    specimen.location = decision === 'keep' ? 'basket' : 'world';
    if (decision === 'keep') this.basket.add(specimen.id);
    else { specimen.position = { ...dropPosition! }; specimen.fallen = true; }
    this.heldId = null;
    const points = decision === 'keep' ? information.edible || isMedicinal(specimen.kind) ? 10 : -20 : this.rewardRejection(specimen);
    this.score += points;
    this.gameOver = this.score < 0;
    if (this.gameOver) this.gameOverReason = 'score';
    return {
      id: specimen.id,
      name: mushroomName(specimen.kind),
      edible: information.edible,
      medicinal: isMedicinal(specimen.kind),
      decision,
      correct: decision === 'keep' ? information.edible || isMedicinal(specimen.kind) : !(information.edible || isMedicinal(specimen.kind)),
      points,
      score: this.score,
      gameOver: this.gameOver,
    };
  }

  get held(): Specimen | undefined {
    return this.specimens.find(specimen => specimen.id === this.heldId);
  }

  /** Points from outside the mushroom basket, such as berries; a negative total ends the walk. */
  award(points: number): boolean {
    if (this.gameOver) return false;
    this.score += points;
    if (this.score < 0) { this.gameOver = true; this.gameOverReason = 'score'; }
    return true;
  }

  endWalk(reason: 'wolf' | 'bear' | 'adder' | 'snow-leopard' | 'scorpion' | 'savanna'): boolean {
    if (this.gameOver) return false;
    this.score -= 20;
    this.gameOver = true;
    this.gameOverReason = reason;
    return true;
  }

  private rewardRejection(specimen: Specimen): number {
    if (species[specimen.kind].edible || isMedicinal(specimen.kind) || this.rewardedRejections.has(specimen.id)) return 0;
    this.rewardedRejections.add(specimen.id);
    return 10;
  }

  get totalWeightGrams(): number {
    return [...this.basket].reduce((total, id) => total + this.specimens[id].weightGrams, 0);
  }

  /** Edible mushrooms lying in the forest or already kept: the HUD's total to gather. */
  get edibleTotal(): number { return this.specimens.filter(specimen => species[specimen.kind].edible).length; }
  get edibleKept(): number { return [...this.basket].filter(id => species[this.specimens[id].kind].edible).length; }

  get overweight(): boolean { return this.totalWeightGrams > 2000; }

  get basketSummary(): { kind: MushroomKind; name: string; count: number; weightGrams: number }[] {
    const grouped = new Map<MushroomKind, { kind: MushroomKind; name: string; count: number; weightGrams: number }>();
    for (const id of this.basket) {
      const specimen = this.specimens[id];
      const entry = grouped.get(specimen.kind) ?? { kind: specimen.kind, name: mushroomName(specimen.kind), count: 0, weightGrams: 0 };
      entry.count++;
      entry.weightGrams += specimen.weightGrams;
      grouped.set(specimen.kind, entry);
    }
    return [...grouped.values()];
  }

  reset(spawns?: { kind: MushroomKind; position: Position; scale?: number; yaw?: number; young?: boolean; age?: number; straight?: boolean; normal?: Position }[]): void {
    this.heldId = null;
    this.basket.clear();
    this.score = 0;
    this.gameOver = false;
    this.gameOverReason = null;
    this.rewardedRejections.clear();
    if (spawns) this.specimens.splice(0, this.specimens.length, ...new MushroomCollection(spawns).specimens);
    for (const specimen of this.specimens) {
      specimen.location = 'world';
      specimen.position = { ...specimen.origin };
      specimen.revealed = false;
      specimen.decisions = [];
      specimen.fallen = false;
    }
  }
}