import * as THREE from 'three';
import type { AcornField } from './acorns';
import type { AnimalInstance, SquirrelForage } from './wildlife';

export interface ForageContext {
  field: AcornField;
  elapsed: number;
  delta: number;
  random: () => number;
  /** True where a squirrel cannot step (tree trunks, water, bushes, world edge). */
  blocked: (point: THREE.Vector3) => boolean;
  /** True while the walker is far enough away that the squirrel feels undisturbed. */
  calm: boolean;
}

export const forageRange = 16;
const walkSpeed = 1.6, grabTime = 0.5, digTime = 2.4;
const up = new THREE.Vector3(0, 1, 0);

export function createForage(elapsed: number, random: () => number): SquirrelForage {
  return { task: 'idle', until: 0, startedAt: elapsed, nextSearchAt: elapsed + 1 + random() * 5, target: new THREE.Vector3(), holding: false, progress: 0 };
}

/** Ends whatever the squirrel was doing: a carried acorn is dropped where it stands, a claimed one is freed. */
export function abandonForage(animal: AnimalInstance, ctx: Pick<ForageContext, 'field' | 'elapsed' | 'random'>): void {
  const forage = animal.squirrel?.forage;
  if (!forage) return;
  const { acorn } = forage;
  if (acorn) {
    if (acorn.state === 'carried') ctx.field.putDown(acorn, animal.mesh.position, ctx.random);
    else ctx.field.release(acorn);
  }
  forage.acorn = undefined; forage.holding = false; forage.activity = undefined; forage.task = 'idle'; forage.progress = 0;
  forage.nextSearchAt = ctx.elapsed + 4 + ctx.random() * 6;
}

/**
 * Advances a calm ground squirrel's acorn routine: spot an acorn, run to it, grab it (or dig up one it buried earlier), then either
 * sit up and eat it or carry it off, scrape a hollow and cover it with leaves. Returns whether it moved, or undefined when it has
 * nothing to do and should simply potter about.
 */
export function advanceForage(animal: AnimalInstance, ctx: ForageContext): boolean | undefined {
  const squirrel = animal.squirrel!, forage = squirrel.forage ??= createForage(ctx.elapsed, ctx.random);
  const { field, elapsed, random } = ctx, position = animal.mesh.position;
  if (!ctx.calm) { if (forage.task !== 'idle') abandonForage(animal, ctx); return undefined; }

  const walk = (speed: number): boolean | 'blocked' => {
    const to = new THREE.Vector3(forage.target.x - position.x, 0, forage.target.z - position.z), remaining = to.length();
    if (remaining < 0.1) return true;
    to.divideScalar(remaining);
    for (const turn of [0, 0.7, -0.7, 1.4, -1.4]) {
      const direction = to.clone().applyAxisAngle(up, turn), next = position.clone().addScaledVector(direction, Math.min(remaining, speed * ctx.delta));
      if (ctx.blocked(next)) continue;
      position.x = next.x; position.z = next.z;
      const heading = Math.atan2(direction.x, direction.z), diff = THREE.MathUtils.euclideanModulo(heading - animal.mesh.rotation.y + Math.PI, Math.PI * 2) - Math.PI;
      animal.mesh.rotation.y += diff * Math.min(1, ctx.delta * 9);
      return false;
    }
    return 'blocked';
  };
  const settle = () => { animal.home.copy(position); animal.wander = undefined; };
  const finish = (pause: number) => {
    forage.task = 'idle'; forage.acorn = undefined; forage.holding = false; forage.activity = undefined; forage.progress = 0;
    forage.nextSearchAt = elapsed + pause + random() * 5; settle();
  };
  const hide = () => {
    // Pick a hiding place a few metres off, clear of trunks and water.
    for (let attempt = 0; attempt < 12; attempt++) {
      const angle = random() * Math.PI * 2, distance = 4 + random() * 5;
      const spot = new THREE.Vector3(position.x + Math.sin(angle) * distance, position.y, position.z + Math.cos(angle) * distance);
      if (ctx.blocked(spot)) continue;
      forage.target.copy(spot); forage.task = 'carry'; forage.activity = undefined; return;
    }
    eat();
  };
  const eat = () => { forage.task = 'eat'; forage.activity = 'eat'; forage.startedAt = elapsed; forage.until = elapsed + 5 + random() * 3; forage.progress = 0; };

  switch (forage.task) {
    case 'idle': {
      if (elapsed < forage.nextSearchAt) return undefined;
      forage.nextSearchAt = elapsed + 2 + random() * 5;
      let acorn = field.nearest(position, forageRange, 'ground');
      if (!acorn && random() < 0.4) acorn = field.nearest(position, forageRange, 'buried');
      if (!acorn || !field.claim(acorn, animal)) return undefined;
      forage.acorn = acorn; forage.target.copy(acorn.position); forage.task = 'seek';
      animal.wander = undefined;
      return false;
    }
    case 'seek': {
      const acorn = forage.acorn!, arrived = walk(walkSpeed + 0.6);
      if (arrived === 'blocked') { field.release(acorn); finish(3); return false; }
      if (!arrived) return true;
      forage.task = acorn.state === 'buried' ? 'dig-up' : 'grab'; forage.activity = forage.task === 'grab' ? 'grab' : 'dig';
      forage.until = elapsed + (forage.task === 'grab' ? grabTime : digTime);
      return false;
    }
    case 'grab': case 'dig-up': {
      if (elapsed < forage.until) return false;
      const acorn = forage.acorn!, wasBuried = forage.task === 'dig-up';
      field.pickUp(acorn); forage.holding = true; forage.activity = undefined;
      if (random() < (wasBuried ? 0.85 : 0.45)) eat(); else hide();
      return false;
    }
    case 'eat': {
      forage.progress = THREE.MathUtils.clamp((elapsed - forage.startedAt) / Math.max(0.01, forage.until - forage.startedAt), 0, 1);
      if (elapsed < forage.until) return false;
      field.eat(forage.acorn!, elapsed, 70 + random() * 80);
      finish(4);
      return false;
    }
    case 'carry': {
      const arrived = walk(walkSpeed + 0.5);
      if (arrived === 'blocked') { eat(); return false; }
      if (!arrived) return true;
      forage.task = 'bury'; forage.activity = 'dig'; forage.until = elapsed + digTime;
      return false;
    }
    case 'bury': {
      if (elapsed < forage.until) return false;
      const spot = position.clone().addScaledVector(new THREE.Vector3(Math.sin(animal.mesh.rotation.y), 0, Math.cos(animal.mesh.rotation.y)), 0.14);
      field.bury(forage.acorn!, spot);
      finish(5);
      return false;
    }
  }
  return undefined;
}
