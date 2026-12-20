/**
 * The three belts that meet east of the mountain, as winding lines (z for a given x): the steppe in the north, the mountain's forest
 * running out east of it, and the desert in the south. Pure geometry with no imports, so the desert, the steppe and the world can all consult it.
 */
/** South edge of the steppe: north of this line the open plain, south of it the woods. */
export function steppeSouthZ(x: number): number {
  return -166 + Math.sin(x * 0.045 + 0.8) * 8 + Math.sin(x * 0.12 + 2) * 4;
}
/** North edge of the desert: south of this line the dunes, north of it the woods. */
export function desertNorthZ(x: number): number {
  return -30 + Math.sin(x * 0.04 + 1.5) * 9 + Math.sin(x * 0.11) * 4;
}
