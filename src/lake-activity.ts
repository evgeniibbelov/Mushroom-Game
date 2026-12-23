import * as THREE from 'three';
import { Boat } from './boat';
import { createPier } from './pier';
import { FishingGear } from './fishing-gear';
import { Rod, lakeStock } from './fishing';
import type { FishBasket, FishCatch } from './fishing';
import { lakeWaterDepth, onPier, pier, shoreDistance } from './lake';
import type { PlayerController } from './player';

export interface LakeHost {
  scene: THREE.Scene;
  collide(box: { x: number; y: number; z: number; hx: number; hy: number; hz: number }): void;
  ground(x: number, z: number): number;
  ripple(x: number, z: number, size: number): void;
  splash(x: number, y: number, z: number, strength: number): void;
}
/** How far from the boat a walker can board it, and how far from the pier or shore the boat may be to step out. */
const boardReach = 4.6;

/** The pier, the rowing boat and the fishing rod: boarding and leaving, rowing, casting, and bringing fish aboard. */
export class LakeActivity {
  readonly boat = new Boat();
  readonly rod: Rod;
  gear: FishingGear | null = null;
  riding = false;
  /** The basket of landed fish: what it holds is gone from the lake. */
  basket: FishBasket | null = null;
  /** Called once for every fish brought into the boat. */
  onCatch: ((fish: FishCatch) => void) | null = null;
  private readonly host: LakeHost;
  private camera: THREE.Camera | null = null;
  constructor(host: LakeHost) {
    this.host = host;
    const { group, colliders } = createPier(host.ground); host.scene.add(group);
    for (const box of colliders) host.collide(box);
    host.scene.add(this.boat.group);
    this.rod = new Rod({ ripple: host.ripple, splash: host.splash, random: Math.random, available: kind => !this.basket || this.basket.countOf(kind) < lakeStock[kind] });
  }
  /** The rod is drawn in the foreground scene (like the basket), which exists once the inspection controller does. */
  attach(foreground: THREE.Scene): void { this.gear = new FishingGear(foreground, this.host.scene); }

  /** Distance from the walker to the boat's middle, or Infinity while rowing. */
  distanceTo(position: THREE.Vector3): number { return this.riding ? Infinity : Math.hypot(position.x - this.boat.x, position.z - this.boat.z); }
  canBoard(position: THREE.Vector3): boolean { return !this.riding && this.distanceTo(position) < boardReach && Math.abs(position.y - (this.boat.group.position.y + 1.6)) < 3.2; }

  /** Step into the boat: sit on the middle thwart with the rod in hand. */
  board(player: PlayerController, camera: THREE.Camera): boolean {
    if (!this.canBoard(camera.position)) return false;
    this.riding = true; this.boat.occupied = true; this.camera = camera;
    const seat = this.boat.seatWorld(); player.teleport(seat.x, seat.y + 0.1, seat.z);
    // W and S row along the boat's heading, A and D swing the bow; the mouse only turns the walker's head, so they can fish off either side or the stern.
    player.rider = (forward, sideways, delta) => {
      const turn = this.boat.update(delta, { forward, turn: sideways });
      const spot = this.boat.seatWorld(); return { x: spot.x, y: spot.y + 0.1, z: spot.z, turn };
    };
    this.rod.take();
    return true;
  }
  /** Where the walker can step out: onto the pier beside the mooring, or onto the shore if the bow is near it. Null if neither is within reach. */
  landingSpot(): { x: number; y: number; z: number } | null {
    const { x, z } = this.boat;
    if (Math.abs(x - (pier.x + pier.half)) < 3.9 && z > pier.tipZ - 0.8 && z < pier.tipZ + 11) return { x: pier.x, y: pier.deckY + 0.92, z: Math.min(pier.rootZ - 2, Math.max(pier.tipZ + 1.2, z)) };
    for (let radius = 2.6; radius <= 7; radius += 0.6) for (let step = 0; step < 24; step++) {
      const angle = step / 24 * Math.PI * 2, px = x + Math.cos(angle) * radius, pz = z + Math.sin(angle) * radius;
      if (shoreDistance(px, pz) > 0.8 && shoreDistance(px, pz) < 4 && lakeWaterDepth(px, pz) === 0 && !onPier(px, pz, 0.3)) return { x: px, y: this.host.ground(px, pz) + 0.92, z: pz };
    }
    return null;
  }
  leave(player: PlayerController): boolean {
    const spot = this.landingSpot(); if (!spot || this.rod.busy) return false;
    this.riding = false; this.boat.occupied = false; player.rider = null; this.rod.stow();
    player.teleport(spot.x, spot.y, spot.z);
    this.boat.update(0, null);
    return true;
  }
  reset(): void { this.riding = false; this.boat.reset(); this.rod.stow(); }

  /** Mouse button: press casts, strikes or retrieves; holding it reels in. */
  pointer(down: boolean, camera: THREE.Camera): void {
    if (!this.riding) return;
    this.rod.reelHeld = down;
    if (!down) return;
    if (this.rod.state === 'ready') { const direction = camera.getWorldDirection(new THREE.Vector3()); this.rod.cast({ x: camera.position.x, y: camera.position.y - 0.1, z: camera.position.z }, direction); }
    else this.rod.click();
  }

  update(delta: number, camera: THREE.Camera): void {
    this.camera = camera;
    if (!this.riding) this.boat.update(delta, null);
    // The line runs from wherever the boat is now: rowing away from the float or lure drags it along on the line that is out.
    this.rod.anchor.x = camera.position.x; this.rod.anchor.z = camera.position.z;
    this.rod.update(delta);
    if (this.rod.state === 'waiting' || this.rod.state === 'bite' || this.rod.state === 'reeling') this.boat.keepClear(this.rod.bobber);
    const fish = this.rod.collect();
    if (fish) { this.boat.addCatch(fish.kind, fish.cm); this.onCatch?.(fish); }
    this.gear?.update(delta, this.rod, camera, this.boat.basketWorld(), this.boat);
  }
}
