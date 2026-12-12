import * as THREE from 'three';
import type { Acorn, AcornField } from './acorns';
import type { AnimalInstance } from './wildlife';

/** A wild boar digging with its snout and tusks: walking to a smelled-out acorn, or just turning the leaf litter over. */
export interface RootingState {
  task: 'idle' | 'seek' | 'root';
  nextAt: number;
  target: THREE.Vector3;
  face: THREE.Vector3;
  acorn?: Acorn;
  startedAt: number;
  until: number;
}

export interface RootingContext {
  field?: AcornField;
  elapsed: number;
  delta: number;
  random: () => number;
  calm: boolean;
  blocked: (point: THREE.Vector3) => boolean;
}

export const rootingRange = 14;
/** Seconds per dig stroke while rooting. */
export const rootStroke = 0.9;
/** Distance from the body centre to the acorn while digging, so the lowered snout lands on it. */
export const rootReach = 1.0;
/** A warning boar paws the ground once per cry, late in each cry interval. */
export const warningDigStart = 1.5, warningDigLength = 0.8;
const up = new THREE.Vector3(0, 1, 0);

export const isBoar = (kind: string): boolean => kind === 'wild-boar' || kind === 'boar-piglet';

export function abandonRooting(animal: AnimalInstance, ctx: Pick<RootingContext, 'field' | 'elapsed' | 'random'>): void {
  const state = animal.rooting;
  if (!state || state.task === 'idle') return;
  if (state.acorn) ctx.field?.release(state.acorn);
  state.acorn = undefined; state.task = 'idle'; state.nextAt = ctx.elapsed + 10 + ctx.random() * 15;
  animal.wander = undefined;
}

/**
 * Now and then a calm boar smells out an acorn (lying under the leaves or buried by a squirrel), walks up and roots it out,
 * or simply stops and ploughs the ground for roots and grubs. Returns whether it moved, or undefined when it has nothing to do.
 */
export function advanceRooting(animal: AnimalInstance, ctx: RootingContext): boolean | undefined {
  const state = animal.rooting ??= { task: 'idle', nextAt: ctx.elapsed + 6 + ctx.random() * 16, target: new THREE.Vector3(), face: new THREE.Vector3(), startedAt: 0, until: 0 };
  const { elapsed, random } = ctx, position = animal.mesh.position;
  if (!ctx.calm) { abandonRooting(animal, ctx); return undefined; }
  if (state.acorn && (state.acorn.claimedBy !== animal || (state.acorn.state !== 'ground' && state.acorn.state !== 'buried'))) { abandonRooting(animal, ctx); return undefined; }
  const turnToward = (point: THREE.Vector3, rate: number) => {
    const heading = Math.atan2(point.x - position.x, point.z - position.z), diff = THREE.MathUtils.euclideanModulo(heading - animal.mesh.rotation.y + Math.PI, Math.PI * 2) - Math.PI;
    animal.mesh.rotation.y += diff * Math.min(1, ctx.delta * rate);
  };
  const startDigging = () => {
    state.task = 'root'; state.startedAt = elapsed; state.until = elapsed + (state.acorn ? 3.5 : 4) + random() * 4;
    animal.wander = { mode: 'rest', until: elapsed + 1, target: position.clone(), stills: 0 };
  };
  switch (state.task) {
    case 'idle': {
      if (elapsed < state.nextAt) return undefined;
      state.nextAt = elapsed + 12 + random() * 20;
      if (random() > 0.7) return undefined;
      const field = ctx.field, found = field && (field.nearest(position, rootingRange, 'ground') ?? field.nearest(position, rootingRange, 'buried'));
      if (found && field!.claim(found, animal)) {
        const direction = new THREE.Vector3(found.position.x - position.x, 0, found.position.z - position.z).normalize();
        state.acorn = found; state.face.copy(found.position);
        state.target.set(found.position.x - direction.x * rootReach, position.y, found.position.z - direction.z * rootReach);
        state.task = 'seek'; animal.wander = undefined;
        return false;
      }
      // Nothing smelled out: plough the ground right here.
      state.face.set(position.x + Math.sin(animal.mesh.rotation.y), 0, position.z + Math.cos(animal.mesh.rotation.y));
      startDigging();
      return false;
    }
    case 'seek': {
      const to = new THREE.Vector3(state.target.x - position.x, 0, state.target.z - position.z), remaining = to.length();
      if (remaining < 0.15) { startDigging(); return false; }
      to.divideScalar(remaining);
      for (const turn of [0, 0.6, -0.6, 1.2, -1.2]) {
        const direction = to.clone().applyAxisAngle(up, turn), next = position.clone().addScaledVector(direction, Math.min(remaining, 1.1 * ctx.delta));
        if (ctx.blocked(next)) continue;
        position.x = next.x; position.z = next.z; turnToward(new THREE.Vector3(position.x + direction.x, 0, position.z + direction.z), 6);
        return true;
      }
      abandonRooting(animal, ctx);
      return false;
    }
    case 'root': {
      turnToward(state.face, 4);
      animal.wander = { mode: 'rest', until: elapsed + 1, target: position.clone(), stills: 0 };
      if (elapsed >= state.until) {
        // The acorn is eaten where it was found; a fresh one drops elsewhere later.
        if (state.acorn) { ctx.field?.eat(state.acorn, elapsed, 120); state.acorn = undefined; }
        state.task = 'idle'; state.nextAt = elapsed + 20 + random() * 30; animal.wander = undefined; animal.home.copy(position);
      }
      return false;
    }
  }
}

export interface DigPose {
  /** 0..1: how far the head is lowered at baseline. */
  bow: number;
  /** 0..1: how deep the current stroke presses the snout into the ground. */
  stroke: number;
  /** Changes with every stroke, so callers can fire one effect per impact. */
  key: string;
  /** Which forefoot rakes this stroke. */
  side: 0 | 1;
  /** Sideways sweep of the head, -1..1, for scooping with the tusks. */
  sweep: number;
}

/** Digging pose of a boar at `elapsed`: the three warning stamps, or the strokes of foraging. */
export function digPose(animal: AnimalInstance, elapsed: number, interval: number): DigPose | undefined {
  if (!isBoar(animal.kind)) return undefined;
  const warning = animal.warning;
  if (warning && !warning.complete) {
    const index = Math.min(2, Math.floor(warning.elapsed / interval)), t = warning.elapsed - index * interval, u = (t - warningDigStart) / warningDigLength;
    if (u < 0 || u > 1) return undefined;
    // Down fast, scoop up: the tusks sweep the ground in front of the boar.
    const w = Math.sin(Math.PI * u) ** 0.8;
    return { bow: w * 0.4, stroke: w, key: `warn${index}`, side: (index % 2) as 0 | 1, sweep: Math.sin(u * Math.PI * 2) * 0.5 * (index % 2 ? -1 : 1) };
  }
  const state = animal.rooting;
  if (!state || state.task !== 'root' || animal.mood !== 'idle') return undefined;
  const age = elapsed - state.startedAt, ramp = THREE.MathUtils.smoothstep(age, 0, 0.5) * (1 - THREE.MathUtils.smoothstep(age, state.until - state.startedAt - 0.4, state.until - state.startedAt));
  const count = Math.floor(age / rootStroke), phase = age / rootStroke - count;
  return { bow: ramp * 0.55, stroke: ramp * Math.sin(Math.PI * phase) ** 0.8, key: `root${count}`, side: (count % 2) as 0 | 1, sweep: Math.sin(phase * Math.PI * 2) * 0.45 * (count % 2 ? -1 : 1) * ramp };
}
