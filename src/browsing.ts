import * as THREE from 'three';
import type { AnimalInstance, AnimalKind } from './wildlife';

/** A mushroom a large herbivore may nibble: the world knows where it is, the mushroom collection knows whether it is still there. */
export interface MushroomSite { id: number; position: THREE.Vector3 }
export interface MushroomHost {
  /** Every mushroom currently standing in the forest that deer and elk like to eat (boletes and fly agarics). */
  sites(): MushroomSite[];
  /** Position of one mushroom, or undefined once it has been picked or eaten away. */
  site(id: number): THREE.Vector3 | undefined;
  /** Eats `amount` (0..1) of the whole original cap. */
  bite(id: number, amount: number): void;
}

export interface BrowseState {
  task: 'idle' | 'seek' | 'eat';
  nextSearchAt: number;
  site?: number;
  target: THREE.Vector3;
  face: THREE.Vector3;
  nextBiteAt: number;
  bites: number;
  planned: number;
  amount: number;
}

export interface BrowseContext {
  host: MushroomHost;
  claims: Map<number, AnimalInstance>;
  elapsed: number;
  delta: number;
  random: () => number;
  /** True while the walker is far enough away for the animal to feel undisturbed. */
  calm: boolean;
  blocked: (point: THREE.Vector3) => boolean;
}

export const browseRange = 18;
export const biteInterval = 1.7;
/** Distance from the body centre to the mushroom while eating, so the lowered muzzle lands on the cap. */
export const browseReach: Partial<Record<AnimalKind, number>> = { 'red-deer': 1.0, 'roe-deer': 0.6, 'wild-boar': 1.0, elk: 1.2, 'elk-calf': 0.6 };
const up = new THREE.Vector3(0, 1, 0);

export function createBrowse(elapsed: number, random: () => number): BrowseState {
  return { task: 'idle', nextSearchAt: elapsed + 4 + random() * 14, target: new THREE.Vector3(), face: new THREE.Vector3(), nextBiteAt: 0, bites: 0, planned: 0, amount: 0 };
}

export function abandonBrowse(animal: AnimalInstance, ctx: Pick<BrowseContext, 'claims' | 'elapsed' | 'random'>): void {
  const browse = animal.browse;
  if (!browse || browse.task === 'idle') return;
  if (browse.site !== undefined && ctx.claims.get(browse.site) === animal) ctx.claims.delete(browse.site);
  browse.task = 'idle'; browse.site = undefined; browse.nextSearchAt = ctx.elapsed + 8 + ctx.random() * 10;
  animal.wander = undefined;
}

/**
 * A calm deer or elk now and then notices a bolete or fly agaric nearby, walks up, lowers its head and eats all or part of the cap.
 * Returns whether it moved, or undefined when it has nothing to do and should simply wander.
 */
export function advanceBrowse(animal: AnimalInstance, ctx: BrowseContext): boolean | undefined {
  const browse = animal.browse ??= createBrowse(ctx.elapsed, ctx.random);
  const { host, elapsed, random } = ctx, position = animal.mesh.position;
  if (!ctx.calm) { abandonBrowse(animal, ctx); return undefined; }
  if (browse.task !== 'idle' && (browse.site === undefined || !host.site(browse.site))) { abandonBrowse(animal, ctx); return undefined; }

  const turnToward = (point: THREE.Vector3, rate: number) => {
    const heading = Math.atan2(point.x - position.x, point.z - position.z), diff = THREE.MathUtils.euclideanModulo(heading - animal.mesh.rotation.y + Math.PI, Math.PI * 2) - Math.PI;
    animal.mesh.rotation.y += diff * Math.min(1, ctx.delta * rate);
  };
  switch (browse.task) {
    case 'idle': {
      if (elapsed < browse.nextSearchAt) return undefined;
      browse.nextSearchAt = elapsed + 6 + random() * 10;
      let best: MushroomSite | undefined, bestDistance = browseRange;
      for (const site of ctx.host.sites()) {
        if (ctx.claims.has(site.id)) continue;
        const distance = Math.hypot(site.position.x - position.x, site.position.z - position.z);
        if (distance < bestDistance) { best = site; bestDistance = distance; }
      }
      if (!best || random() > 0.75) return undefined;
      ctx.claims.set(best.id, animal);
      const reach = (animal.mesh.userData.muzzle as { reach: number } | undefined)?.reach ?? browseReach[animal.kind] ?? 1, direction = new THREE.Vector3(best.position.x - position.x, 0, best.position.z - position.z).normalize();
      browse.site = best.id; browse.face.copy(best.position);
      browse.target.set(best.position.x - direction.x * reach, position.y, best.position.z - direction.z * reach);
      browse.task = 'seek'; animal.wander = undefined;
      return false;
    }
    case 'seek': {
      const to = new THREE.Vector3(browse.target.x - position.x, 0, browse.target.z - position.z), remaining = to.length();
      if (remaining < 0.15) {
        // Whole cap now and then, more often just a bite or two.
        browse.task = 'eat'; browse.bites = 0; browse.planned = random() < 0.4 ? 3 : 1 + Math.floor(random() * 2);
        browse.amount = (browse.planned === 3 ? 1 : 0.3 + random() * 0.4) / browse.planned; browse.nextBiteAt = elapsed + 1.2;
        animal.wander = { mode: 'graze', until: elapsed + 1, target: position.clone(), stills: 0 };
        return false;
      }
      to.divideScalar(remaining);
      const speed = 1.15;
      for (const turn of [0, 0.6, -0.6, 1.2, -1.2]) {
        const direction = to.clone().applyAxisAngle(up, turn), next = position.clone().addScaledVector(direction, Math.min(remaining, speed * ctx.delta));
        if (ctx.blocked(next)) continue;
        position.x = next.x; position.z = next.z; turnToward(new THREE.Vector3(position.x + direction.x, 0, position.z + direction.z), 6);
        return true;
      }
      abandonBrowse(animal, ctx);
      return false;
    }
    case 'eat': {
      turnToward(browse.face, 5);
      // Holding the grazing pose keeps the head down at the cap.
      animal.wander = { mode: 'graze', until: elapsed + 1, target: position.clone(), stills: 0 };
      if (elapsed >= browse.nextBiteAt) {
        host.bite(browse.site!, browse.amount); browse.bites++; browse.nextBiteAt = elapsed + biteInterval;
        if (browse.bites >= browse.planned) {
          if (ctx.claims.get(browse.site!) === animal) ctx.claims.delete(browse.site!);
          browse.task = 'idle'; browse.site = undefined; browse.nextSearchAt = elapsed + 25 + random() * 35;
          animal.wander = undefined; animal.home.copy(position);
        }
      }
      return false;
    }
  }
}
