import * as THREE from 'three';
import { berth, lakeLevel, lakeWaterDepth, onPier } from './lake';
import { createFish, fishSpecies } from './fish';
import type { FishKind } from './fish';

/** A weathered-wood canvas texture: pale planks with dark grain and a seam between boards. */
export function woodTexture(base: string, seed = 1, boards = 6): THREE.CanvasTexture {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256;
  const context = canvas.getContext('2d')!;
  context.fillStyle = base; context.fillRect(0, 0, 256, 256);
  let state = seed * 9301 + 49297; const random = () => { state = (state * 9301 + 49297) % 233280; return state / 233280; };
  for (let index = 0; index < 260; index++) {
    context.strokeStyle = `rgba(40,24,10,${0.05 + random() * 0.16})`; context.lineWidth = 0.6 + random() * 1.4;
    const x = random() * 256, y = random() * 256; context.beginPath(); context.moveTo(x, y); context.bezierCurveTo(x + 3, y + 30, x - 3, y + 60, x + 1, y + 90 + random() * 80); context.stroke();
  }
  for (let board = 1; board < boards; board++) { context.fillStyle = 'rgba(25,14,6,0.55)'; context.fillRect(board * 256 / boards - 1, 0, 2, 256); }
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}
function wickerTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#a6803f'; context.fillRect(0, 0, 128, 128);
  for (let row = 0; row < 16; row++) for (let column = 0; column < 16; column++) {
    context.fillStyle = (row + column) % 2 ? '#c29a52' : '#7e5f2c'; context.fillRect(column * 8 + 0.5, row * 8 + 0.5, 7, 7);
  }
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(4, 1);
  return texture;
}

const hullLength = 4.9, hullBeam = 1.9;
/** Half-beam at fraction `s` along the hull (0 bow, 1 stern): a pointed bow, full amidships, a narrower flat stern. */
const beamAt = (s: number) => hullBeam / 2 * (s < 0.42 ? Math.pow(s / 0.42, 0.62) : s < 0.78 ? 1 : 1 - 0.26 * ((s - 0.78) / 0.22) ** 1.5);
const gunwaleAt = (s: number) => 0.46 + 0.3 * (1 - s) ** 3.2 + 0.04 * s;
const keelAt = (s: number) => -0.3 + 0.2 * (1 - s) ** 2.4;

function hullGeometry(inset: number): THREE.BufferGeometry {
  const stations = 22, positions: number[] = [], indices: number[] = [];
  for (let station = 0; station <= stations; station++) {
    const s = Math.min(1, Math.max(0.0001, station / stations)), z = -hullLength / 2 + s * hullLength, b = Math.max(0.001, beamAt(s) - inset), top = gunwaleAt(s) - inset * 0.3, keel = keelAt(s) + inset;
    // Gunwale, upper side, chine, keel, chine, upper side, gunwale: the two halves of one smooth section.
    const section: [number, number][] = [[-b, top], [-b * 0.96, top * 0.4], [-b * 0.7, keel + 0.1], [0, keel], [b * 0.7, keel + 0.1], [b * 0.96, top * 0.4], [b, top]];
    for (const [x, y] of section) positions.push(x, y, z);
  }
  const width = 7;
  for (let station = 0; station < stations; station++) for (let index = 0; index < width - 1; index++) {
    const a = station * width + index, b = a + 1, c = a + width, d = c + 1;
    indices.push(a, c, b, b, c, d);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const uv: number[] = []; for (let station = 0; station <= stations; station++) for (let index = 0; index < width; index++) uv.push(index / (width - 1) * 2, station / stations * 3);
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  return geometry;
}

export interface BoatParts { group: THREE.Group; oars: THREE.Group[]; basketSlots: THREE.Vector3[]; basket: THREE.Group }

/** A broad clinker-style rowing boat: hull, three thwarts, two oars and, in the bow, a separate wicker basket for the catch. */
export function createBoatModel(): BoatParts {
  const group = new THREE.Group(); group.name = 'Rowing boat';
  const planks = woodTexture('#6f7f86', 3, 5); planks.repeat.set(1, 1.5);
  const outer = new THREE.Mesh(hullGeometry(0), new THREE.MeshStandardMaterial({ map: planks, color: '#9fb3b8', roughness: 0.85, side: THREE.DoubleSide }));
  const innerWood = woodTexture('#b59563', 5, 4);
  const inner = new THREE.Mesh(hullGeometry(0.06), new THREE.MeshStandardMaterial({ map: innerWood, color: '#d9c39a', roughness: 0.9, side: THREE.DoubleSide }));
  outer.castShadow = inner.receiveShadow = true; group.add(outer, inner);
  const trim = new THREE.MeshStandardMaterial({ map: woodTexture('#5b3e24', 7, 2), roughness: 0.8 });
  // Gunwale rails along both sides, a stem post at the bow and a transom board at the stern.
  for (const side of [-1, 1]) {
    const points: THREE.Vector3[] = []; for (let step = 0; step <= 22; step++) { const s = Math.max(0.01, step / 22); points.push(new THREE.Vector3(side * (beamAt(s) - 0.02), gunwaleAt(s) + 0.01, -hullLength / 2 + s * hullLength)); }
    const rail = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 44, 0.035, 6), trim); rail.castShadow = true; group.add(rail);
  }
  const stem = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.8, 0.09), trim); stem.position.set(0, 0.36, -hullLength / 2 + 0.03); stem.rotation.x = -0.28; group.add(stem);
  const transom = new THREE.Mesh(new THREE.BoxGeometry(beamAt(1) * 2 - 0.02, gunwaleAt(1) + 0.28, 0.07), new THREE.MeshStandardMaterial({ map: planks, color: '#b8b09a', roughness: 0.85 }));
  transom.position.set(0, (gunwaleAt(1) - 0.28) / 2 + 0.0, hullLength / 2 - 0.03); group.add(transom);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.04, 3.4), new THREE.MeshStandardMaterial({ map: innerWood, color: '#cdb78d', roughness: 0.9 })); floor.position.set(0, -0.08, 0.15); group.add(floor);
  // Thwarts: the rowing seat is the middle one.
  for (const z of [-1.0, 0.35, 1.45]) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(beamAt((z + hullLength / 2) / hullLength) * 2 - 0.12, 0.05, 0.3), trim);
    seat.position.set(0, 0.1, z); seat.castShadow = true; group.add(seat);
  }
  // Oars on rowlocks amidships.
  const oars: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const oar = new THREE.Group(); oar.position.set(side * (beamAt((0.15 + hullLength / 2) / hullLength) + 0.02), gunwaleAt(0.5) + 0.1, 0.15);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 3.0, 8), trim); shaft.rotation.z = Math.PI / 2; shaft.position.x = side * 0.9; oar.add(shaft);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.012, 0.15), trim); blade.position.x = side * 2.25; oar.add(blade);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.22, 8), new THREE.MeshStandardMaterial({ color: '#2b2118', roughness: 1 })); grip.rotation.z = Math.PI / 2; grip.position.x = side * -0.55; oar.add(grip);
    const lock = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 6, 12), new THREE.MeshStandardMaterial({ color: '#555', metalness: 0.7, roughness: 0.4 })); lock.rotation.x = Math.PI / 2; oar.add(lock);
    group.add(oar); oars.push(oar);
  }
  // The fish basket: a separate wicker pail standing in the bow, with an open top.
  const basket = new THREE.Group(); basket.position.set(0, -0.06, -1.55);
  const wicker = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.27, 0.42, 20, 1, true), new THREE.MeshStandardMaterial({ map: wickerTexture(), roughness: 1, side: THREE.DoubleSide })); wicker.position.y = 0.21; wicker.castShadow = true; basket.add(wicker);
  const bottom = new THREE.Mesh(new THREE.CircleGeometry(0.27, 20), new THREE.MeshStandardMaterial({ color: '#4a3820', roughness: 1 })); bottom.rotation.x = -Math.PI / 2; bottom.position.y = 0.04; basket.add(bottom);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.022, 6, 24), new THREE.MeshStandardMaterial({ color: '#6e4f22', roughness: 1 })); rim.rotation.x = Math.PI / 2; rim.position.y = 0.42; basket.add(rim);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.018, 6, 20, Math.PI), new THREE.MeshStandardMaterial({ color: '#6e4f22', roughness: 1 })); handle.position.y = 0.42; basket.add(handle);
  group.add(basket);
  // Where the landed fish lie: a loose heap on the basket floor, then stacked.
  const basketSlots: THREE.Vector3[] = [];
  for (let index = 0; index < 14; index++) { const angle = index * 2.4, radius = 0.05 + (index % 5) * 0.045; basketSlots.push(new THREE.Vector3(basket.position.x + Math.cos(angle) * radius, basket.position.y + 0.08 + Math.floor(index / 5) * 0.07, basket.position.z + Math.sin(angle) * radius)); }
  return { group, oars, basketSlots, basket };
}

/** The player's seat: the middle thwart, on the boat's own centre line. */
export const seatOffset = new THREE.Vector3(0, 0.42, 0.35);

/** The rowing boat in the water: it drifts, bobs, and is driven by the walker who sits in it. */
export class Boat {
  readonly group: THREE.Group;
  x = berth.x; z = berth.z; heading = berth.heading;
  speed = 0;
  occupied = false;
  private readonly parts: BoatParts;
  private velocity = new THREE.Vector2();
  private clock = 0;
  private stroke = 0;
  private catches = 0;
  constructor() {
    this.parts = createBoatModel(); this.group = this.parts.group;
    this.place(0);
  }

  reset(): void {
    this.x = berth.x; this.z = berth.z; this.heading = berth.heading; this.velocity.set(0, 0); this.speed = 0; this.occupied = false;
    for (const fish of this.fishViews.splice(0)) this.group.remove(fish);
    this.catches = 0; this.place(0);
  }
  private readonly fishViews: THREE.Object3D[] = [];
  /** A landed fish appears in the basket. */
  addCatch(kind: FishKind, cm: number): void {
    if (this.catches >= this.parts.basketSlots.length) { this.catches++; return; }
    const mesh = createFish(kind);
    mesh.scale.setScalar(Math.min(cm / 100, 0.5) / (fishSpecies[kind].length * 1.3));
    const slot = this.parts.basketSlots[this.catches++];
    mesh.position.copy(slot); mesh.rotation.set(0, this.catches * 1.9, Math.PI / 2 * 0.15); mesh.rotation.order = 'YXZ';
    this.group.add(mesh); this.fishViews.push(mesh);
  }
  /** World position of the basket's mouth, where landed fish drop in. */
  basketWorld(out = new THREE.Vector3()): THREE.Vector3 {
    this.group.updateMatrixWorld(); return this.group.localToWorld(out.copy(this.parts.basket.position).add(new THREE.Vector3(0, 0.45, 0)));
  }
  /** World position of the rowing seat. */
  seatWorld(out = new THREE.Vector3()): THREE.Vector3 { this.group.updateMatrixWorld(); return this.group.localToWorld(out.copy(seatOffset)); }

  /** Whether a boat centred at (x, z) turned to `heading` floats clear of the shallows and the pier. */
  private clear(x: number, z: number, heading: number): boolean {
    const sin = Math.sin(heading), cos = Math.cos(heading);
    for (const [px, pz] of [[0, -2.3], [0, 2.3], [0.9, -0.6], [-0.9, -0.6], [0.9, 1.0], [-0.9, 1.0]]) {
      const wx = x + px * cos + pz * sin, wz = z - px * sin + pz * cos;
      if (lakeWaterDepth(wx, wz) < 0.55) return false;
      if (onPier(wx, wz, 0.12)) return false;
    }
    return true;
  }

  /** Advance: `forward` and `sideways` are the walker's inputs in the view's frame (yaw is the view direction); null when nobody is rowing. */
  update(delta: number, input: { forward: number; sideways: number; yaw: number } | null): void {
    this.clock += delta;
    const wanted = new THREE.Vector2();
    if (input && (input.forward || input.sideways)) {
      const length = Math.hypot(input.forward, input.sideways) || 1, forward = input.forward / length, sideways = input.sideways / length;
      const sin = Math.sin(input.yaw), cos = Math.cos(input.yaw);
      // View-relative: yaw 0 looks along -z.
      wanted.set((-sin * forward + cos * sideways), (-cos * forward - sin * sideways)).multiplyScalar(forward < 0 ? 1.3 : 2.5);
    }
    this.velocity.lerp(wanted, 1 - Math.exp(-delta * (wanted.lengthSq() > 0 ? 1.5 : 0.9)));
    const length = this.velocity.length();
    if (length > 0.02) {
      const nextX = this.x + this.velocity.x * delta, nextZ = this.z + this.velocity.y * delta;
      const heading = length > 0.25 ? this.heading + Math.atan2(Math.sin(Math.atan2(-this.velocity.x, -this.velocity.y) - this.heading), Math.cos(Math.atan2(-this.velocity.x, -this.velocity.y) - this.heading)) * (1 - Math.exp(-delta * 1.8)) : this.heading;
      if (this.clear(nextX, nextZ, heading)) { this.x = nextX; this.z = nextZ; this.heading = heading; }
      else if (this.clear(nextX, this.z, heading)) { this.x = nextX; this.heading = heading; this.velocity.y *= 0.3; }
      else if (this.clear(this.x, nextZ, heading)) { this.z = nextZ; this.heading = heading; this.velocity.x *= 0.3; }
      else this.velocity.multiplyScalar(0.2);
    } else this.velocity.set(0, 0);
    this.speed = this.velocity.length();
    this.stroke += delta * this.speed * 2.2;
    this.place(delta);
  }

  private place(_delta: number): void {
    const sway = Math.sin(this.clock * 1.25) * 0.012, bob = Math.sin(this.clock * 1.7 + 1) * 0.02;
    this.group.position.set(this.x, lakeLevel + 0.2 + bob + (this.occupied ? -0.03 : 0), this.z);
    this.group.rotation.set(sway * 0.8 - Math.min(0.05, this.speed * 0.012), this.heading, Math.sin(this.clock * 1.1) * 0.02 + sway, 'YXZ');
    this.group.updateMatrixWorld();
    // Oars dip and sweep with the stroke while the boat moves; they rest raised otherwise.
    const sweep = Math.sin(this.stroke) * Math.min(1, this.speed), moving = this.speed > 0.2;
    this.parts.oars.forEach((oar, index) => { const side = index ? 1 : -1; oar.rotation.set(0, sweep * 0.45 * side, -0.1 * side + (moving ? 0.08 * Math.sin(this.stroke + 1.5) : 0.18)); });
  }
}

