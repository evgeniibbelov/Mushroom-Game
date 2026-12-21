import * as THREE from 'three';
import { language } from './i18n';

/**
 * Things the walker can name by looking at them: plants that are not picked, and droppings. Each is a few upright cylinders
 * (a trunk and a crown, a bush, a tuft) tested against the view ray; picked things (mushrooms, berries) and animals keep their own aim.
 */
export interface LabelText { en: string; ru: string; detailEn?: string; detailRu?: string; /** Not a plant (a termite mound, an ant hill): the aim prompt says just "Inspect". */ generic?: boolean }
export interface LabelPart { y0: number; y1: number; r: number }
export interface LabelSpot {
  x: number; y: number; z: number;
  parts: LabelPart[];
  /** Furthest distance in metres at which the label can be read. */
  reach: number;
  kind: 'plant' | 'dropping' | 'track' | 'remains';
  text: LabelText;
  /** Metres by which this spot beats a nearer one when both are hit: lets a creature inside a hollow be named although the tree around it is hit first. */
  bias?: number;
}
export interface LabelHit { spot: LabelSpot; distance: number }

const cell = 8;
const key = (ix: number, iz: number) => ix * 100003 + iz;

/** Distance along the ray (unit direction `d`) at which it first meets an upright cylinder, or null. */
export function hitCylinder(o: THREE.Vector3, d: THREE.Vector3, cx: number, cz: number, y0: number, y1: number, r: number, max: number): number | null {
  const ox = o.x - cx, oz = o.z - cz, a = d.x * d.x + d.z * d.z;
  let t0: number, t1: number;
  if (a < 1e-9) {
    if (ox * ox + oz * oz > r * r) return null;
    t0 = 0; t1 = max;
  } else {
    const b = ox * d.x + oz * d.z, c = ox * ox + oz * oz - r * r, disc = b * b - a * c;
    if (disc < 0) return null;
    const s = Math.sqrt(disc);
    t0 = (-b - s) / a; t1 = (-b + s) / a;
  }
  t0 = Math.max(t0, 0); t1 = Math.min(t1, max);
  if (t1 < t0) return null;
  if (Math.abs(d.y) < 1e-9) return o.y < y0 || o.y > y1 ? null : t0;
  let ta = (y0 - o.y) / d.y, tb = (y1 - o.y) / d.y;
  if (ta > tb) [ta, tb] = [tb, ta];
  const lo = Math.max(t0, ta), hi = Math.min(t1, tb);
  return hi < lo ? null : lo;
}

export class LabelIndex {
  private readonly cells = new Map<number, LabelSpot[]>();
  /** Things that move (rolling tumbleweed): their x, y and z are updated by their owner and they are tested on every aim. */
  private readonly moving: LabelSpot[] = [];
  count = 0;

  /** While set, every spot added is also recorded here, so a biome that is built later can take its labels away again. */
  private recording: LabelSpot[] | null = null;
  record(into: LabelSpot[] | null): void { this.recording = into; }

  /** Takes the given spots out of the index. */
  remove(spots: Iterable<LabelSpot>): void {
    const gone = new Set(spots);
    if (!gone.size) return;
    for (const [id, list] of this.cells) {
      const kept = list.filter(spot => !gone.has(spot));
      this.count -= list.length - kept.length;
      if (kept.length) this.cells.set(id, kept); else this.cells.delete(id);
    }
    const keptMoving = this.moving.filter(spot => !gone.has(spot));
    this.count -= this.moving.length - keptMoving.length;
    this.moving.length = 0; this.moving.push(...keptMoving);
  }

  addMoving(spot: LabelSpot): void { this.moving.push(spot); this.count++; this.recording?.push(spot); }

  add(spot: LabelSpot): void {
    this.recording?.push(spot);
    const id = key(Math.floor(spot.x / cell), Math.floor(spot.z / cell));
    const list = this.cells.get(id);
    if (list) list.push(spot); else this.cells.set(id, [spot]);
    this.count++;
  }

  /** The nearest labelled thing the ray passes through and is close enough to read; origin inside a crown does not count. */
  aim(origin: THREE.Vector3, direction: THREE.Vector3, maxDistance = 14, reachScale = 1): LabelHit | null {
    const ex = origin.x + direction.x * maxDistance, ez = origin.z + direction.z * maxDistance;
    const x0 = Math.floor((Math.min(origin.x, ex) - 3) / cell), x1 = Math.floor((Math.max(origin.x, ex) + 3) / cell);
    const z0 = Math.floor((Math.min(origin.z, ez) - 3) / cell), z1 = Math.floor((Math.max(origin.z, ez) + 3) / cell);
    let best: LabelHit | null = null, bestScore = Infinity;
    const consider = (spot: LabelSpot): void => {
      const limit = Math.min(spot.reach * reachScale, best ? bestScore + (spot.bias ?? 0) : Infinity, maxDistance);
      if (Math.hypot(spot.x - origin.x, spot.z - origin.z) > limit + 6) return;
      for (const part of spot.parts) {
        const t = hitCylinder(origin, direction, spot.x, spot.z, spot.y + part.y0, spot.y + part.y1, part.r, limit);
        if (t === null || t < 0.05 || (best && t - (spot.bias ?? 0) >= bestScore)) continue;
        best = { spot, distance: t }; bestScore = t - (spot.bias ?? 0);
      }
    };
    for (const spot of this.moving) consider(spot);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      const list = this.cells.get(key(ix, iz));
      if (!list) continue;
      for (const spot of list) {
        const limit = Math.min(spot.reach * reachScale, best ? bestScore + (spot.bias ?? 0) : Infinity, maxDistance);
        if (Math.hypot(spot.x - origin.x, spot.z - origin.z) > limit + 6) continue;
        for (const part of spot.parts) {
          const t = hitCylinder(origin, direction, spot.x, spot.z, spot.y + part.y0, spot.y + part.y1, part.r, limit);
          if (t === null || t < 0.05 || (best && t - (spot.bias ?? 0) >= bestScore)) continue;
          best = { spot, distance: t }; bestScore = t - (spot.bias ?? 0);
        }
      }
    }
    return best;
  }
}

export const labelTitle = (text: LabelText): string => language === 'ru' ? text.ru : text.en;
export const labelDetail = (text: LabelText): string => (language === 'ru' ? text.detailRu : text.detailEn) ?? '';
