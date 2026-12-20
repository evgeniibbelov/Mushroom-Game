import * as THREE from 'three';
import type { AnimalInstance } from './wildlife';

/** Wolves, bears and foxes keep their predatory stillness; everything else fidgets, glances and shifts its weight. */
const predators = new Set(['wolf', 'bear', 'red-fox', 'dark-fox', 'snow-leopard', 'lynx', 'lynx-kitten']);
export const isPredator = (kind: string): boolean => predators.has(kind);

const wrap = (u: number): number => u - Math.floor(u);
/** 0 outside the window [0, width) of each cycle, a smooth bump (0..1..0) inside it. */
function bump(cycle: number, width: number): number {
  const u = wrap(cycle);
  return u < width ? Math.sin(Math.PI * u / width) ** 2 : 0;
}

interface Leg { pivot: THREE.Object3D; lower?: THREE.Object3D }

/**
 * Small signs of life for a standing, non-predatory animal: it shifts its weight from foot to foot (a hoof lifts and the body leans away),
 * flicks its tail, and, once it has noticed the walker, tosses its head, sways its attention and twitches its ears more often.
 * Birds tilt their heads to look at the walker with one eye and now and then open the beak.
 * Call after the regular pose each frame; it only adds to the pose when the animal is not moving.
 */
export function animateIdleLife(animal: AnimalInstance, elapsed: number, moving: boolean): void {
  if (moving || isPredator(animal.kind)) return;
  const data = animal.mesh.userData, watching = animal.mood === 'alert' || !!animal.warning || !!data.watching, fleeing = animal.mood === 'fleeing';
  if (fleeing) return;
  const head = data.head as THREE.Object3D | undefined;
  if (data.wings) {
    // A bird: look at the walker with first one eye, then the other, and open the beak every so often.
    if (head && watching && !animal.flight) {
      head.rotation.z = THREE.MathUtils.lerp(head.rotation.z, Math.sin(elapsed * 0.7 + animal.phase) * 0.32 + Math.sin(elapsed * 2.9 + animal.phase) * 0.06, 0.12);
      const jaw = data.jaw as THREE.Object3D | undefined;
      if (jaw) {
        const pulse = Math.max(0, Math.sin(elapsed * 1.9 + animal.phase * 3)) ** 5;
        jaw.rotation.x = Math.max(jaw.rotation.x, pulse * ((jaw.userData.max as number | undefined) ?? 0.45) * 0.8);
      }
    } else if (head) head.rotation.z *= 0.9;
    return;
  }
  const legs = data.legs as Leg[] | undefined;
  if (legs?.length && !data.rear) {
    // Weight shifting: each leg takes its turn to lift; the faster rhythm of an alert animal reads as nervous.
    const period = watching ? 3.4 : 7.5, sway = data.sway as THREE.Object3D | undefined;
    let lean = 0;
    legs.forEach((leg, index) => {
      const lift = bump(elapsed / (period + index * 0.9) + animal.phase * 0.31 + index * 0.27, watching ? 0.2 : 0.13);
      if (lift <= 0) return;
      leg.pivot.rotation.x -= lift * 0.28;
      if (leg.lower) leg.lower.rotation.x += lift * 0.6;
      lean -= Math.sign(leg.pivot.position.x || 1) * lift;
    });
    if (sway) sway.rotation.z = THREE.MathUtils.lerp(sway.rotation.z, lean * 0.035 + Math.sin(elapsed * 0.5 + animal.phase) * 0.006, 0.15);
  }
  const tail = data.tailBone as THREE.Object3D | undefined;
  if (tail) {
    const flick = Math.max(0, Math.sin(elapsed * 0.9 + animal.phase * 4)) ** 20;
    tail.rotation.x = Math.sin(elapsed * 1.3 + animal.phase) * 0.08 + flick * 0.5 * Math.sin(elapsed * 24);
    tail.rotation.y = Math.sin(elapsed * 0.8 + animal.phase * 2) * 0.12 + flick * 0.3 * Math.sin(elapsed * 19);
  }
}
