/** Fixed landmarks of insect life that are marked on the animal map: the wood-ant hill and the wild bees' tree. */
export type ColonyKind = 'ant-hill' | 'bee-tree' | 'hornet-nest';

export const colonyKinds: ColonyKind[] = ['ant-hill', 'bee-tree', 'hornet-nest'];
export const isColony = (kind: string): kind is ColonyKind => kind === 'ant-hill' || kind === 'bee-tree' || kind === 'hornet-nest';

export const colonyNames: Record<ColonyKind, { english: string; russian: string }> = {
  'ant-hill': { english: 'Red wood ant hill', russian: 'Муравейник рыжих лесных муравьёв' },
  'bee-tree': { english: 'Wild honey bees in a hollow tree', russian: 'Дикие пчёлы в дупле' },
  'hornet-nest': { english: 'Hornet nest in the ground', russian: 'Гнездо шершней в земле' },
};
export const colonyRules: Record<ColonyKind, { name: string; alert: number; flee: number; safe: number; speed: number }> = {
  'ant-hill': { name: 'Formica rufa', alert: 0, flee: 0, safe: 0, speed: 0 },
  'bee-tree': { name: 'Apis mellifera', alert: 0, flee: 0, safe: 0, speed: 0 },
  'hornet-nest': { name: 'Vespa crabro', alert: 0, flee: 0, safe: 0, speed: 0 },
};
export const colonyMarkerColors: Record<ColonyKind, string> = { 'ant-hill': '#c4521f', 'bee-tree': '#f2c230', 'hornet-nest': '#d9731a' };
export const colonySymbols: Record<ColonyKind, string> = { 'ant-hill': 'An', 'bee-tree': 'Hv', 'hornet-nest': 'Hn' };
