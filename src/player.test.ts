import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { PlayerController } from './player';
import { groundHeight } from './world';

let physics: RAPIER.World;
beforeAll(async () => { await RAPIER.init(); });
beforeEach(() => {
  vi.stubGlobal('innerWidth', 1440); vi.stubGlobal('innerHeight', 900); vi.stubGlobal('addEventListener', vi.fn());
  physics = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  physics.createCollider(RAPIER.ColliderDesc.cuboid(100, 0.1, 100).setTranslation(0, groundHeight(0, 26) - 0.1, 0));
});
afterEach(() => { physics.free(); vi.unstubAllGlobals(); });
function steps(player: PlayerController, count = 60) {
  for (let index = 0; index < count; index++) { player.step(1 / 60, true); physics.step(); player.syncCamera(1 / 60); }
}

describe('mouse-wheel walking', () => {
  it('walks forward on scroll up, backward on scroll down and stops after the impulse', () => {
    const player = new PlayerController(physics); steps(player);
    const start = player.body.translation();
    player.walkWithWheel(-120); steps(player);
    const forward = player.body.translation(); expect(forward.z).toBeLessThan(start.z - 0.3);
    steps(player); expect(player.body.translation().z).toBeCloseTo(forward.z, 3);
    player.walkWithWheel(120); steps(player); expect(player.body.translation().z).toBeGreaterThan(forward.z + 0.3);
  });
  it('follows camera yaw, not camera pitch, and clears queued movement with other inputs', () => {
    const player = new PlayerController(physics); steps(player);
    player.look(-Math.PI / 2 / 0.0024, -400);
    player.walkWithWheel(-120); steps(player);
    expect(player.body.translation().x).toBeLessThan(-0.3);
    const before = player.body.translation();
    player.walkWithWheel(-1000); player.clearInput(); steps(player);
    expect(player.body.translation().x).toBeCloseTo(before.x, 3);
  });
  it('does not pass through solid objects when scrolling repeatedly', () => {
    const player = new PlayerController(physics); steps(player);
    physics.createCollider(RAPIER.ColliderDesc.cuboid(2, 2, 0.1).setTranslation(0, 1, 24.8));
    player.walkWithWheel(-2000); steps(player, 180);
    expect(player.body.translation().z).toBeGreaterThan(25.1);
  });
});