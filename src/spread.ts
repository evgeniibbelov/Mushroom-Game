export interface Point { x: number; z: number }

/**
 * Best-candidate sampling: of `tries` random candidates, the one farthest from every point in `others`. Placing animals one by one this way
 * gives an even, blue-noise spread over the biome, with no empty patches and no heaps, where plain random spots leave both.
 * Candidates for which `candidate` returns null (water, rock) are skipped; with none left, returns null.
 */
export function farthest(candidate: () => Point | null, others: readonly Point[], tries = 20): Point | null {
  let best: Point | null = null, bestGap = -1;
  for (let attempt = 0; attempt < tries; attempt++) {
    const spot = candidate();
    if (!spot) continue;
    let gap = Infinity;
    for (const other of others) { const d = Math.hypot(other.x - spot.x, other.z - spot.z); if (d < gap) gap = d; }
    if (gap > bestGap) { bestGap = gap; best = spot; }
  }
  return best;
}
