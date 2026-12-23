import * as THREE from 'three';
import { berth, lakeLevel, lakeWaterDepth, onPier } from './lake';
import { createFish, fishSpecies } from './fish';
import type { FishKind } from './fish';
import { basketFishLength } from './fishing';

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

/** Half-width of the hull's planking at fraction `s` and height `y`, read off the same section the hull is lofted from. */
function widthAt(s: number, y: number): number {
  const b = beamAt(s), top = gunwaleAt(s), keel = keelAt(s);
  const section: [number, number][] = [[0, keel], [b * 0.7, keel + 0.1], [b * 0.96, top * 0.4], [b, top]];
  for (let index = 0; index < section.length - 1; index++) {
    const [x0, y0] = section[index], [x1, y1] = section[index + 1];
    if (y <= y1) return x0 + (x1 - x0) * Math.max(0, (y - y0) / (y1 - y0));
  }
  return b;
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
  const iron = new THREE.MeshStandardMaterial({ color: '#4a4a4a', metalness: 0.7, roughness: 0.45 });
  // The gunwale is one continuous rail, port stern round the bow to starboard stern, so the bow has no gap; a stem post closes the prow below it.
  const railPoints: THREE.Vector3[] = [];
  for (const side of [-1, 1]) {
    for (let step = 0; step <= 24; step++) {
      const s = side < 0 ? 1 - step / 24 : step / 24;
      if (side > 0 && step === 0) continue;
      railPoints.push(new THREE.Vector3(side * (beamAt(s) - 0.015), gunwaleAt(s) + 0.012, -hullLength / 2 + s * hullLength));
    }
  }
  const rail = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railPoints, false, 'centripetal'), 120, 0.032, 8), trim); rail.castShadow = true; group.add(rail);
  const stem = new THREE.Mesh(new THREE.BoxGeometry(0.06, gunwaleAt(0) - keelAt(0) + 0.05, 0.07), trim); stem.position.set(0, (gunwaleAt(0) + keelAt(0)) / 2, -hullLength / 2 + 0.01); group.add(stem);
  // A second, lower strake line along each side gives the clinker look without leaving the hull.
  // The transom is cut to the hull's own section at the stern (never wider or taller than it) and sits just inside the planking.
  const sternS = 1, sb = beamAt(sternS) - 0.012, st = gunwaleAt(sternS), sk = keelAt(sternS) + 0.012;
  const outline = new THREE.Shape();
  [[-sb, st], [-sb * 0.96, st * 0.4], [-sb * 0.7, sk + 0.1], [0, sk], [sb * 0.7, sk + 0.1], [sb * 0.96, st * 0.4], [sb, st]].forEach(([x, y], index) => index ? outline.lineTo(x, y) : outline.moveTo(x, y));
  outline.closePath();
  const transom = new THREE.Mesh(new THREE.ExtrudeGeometry(outline, { depth: 0.05, bevelEnabled: false }), new THREE.MeshStandardMaterial({ map: planks, color: '#b8b09a', roughness: 0.85 }));
  transom.position.z = hullLength / 2 - 0.06; transom.castShadow = true; group.add(transom);
  const transomCap = new THREE.Mesh(new THREE.BoxGeometry(sb * 2 + 0.04, 0.05, 0.09), trim); transomCap.position.set(0, st + 0.01, hullLength / 2 - 0.035); group.add(transomCap);
  // Floorboards: a deck above the waterline, cut to the hull at that height. Without it the lake's surface shows inside the hull, like water in the boat.
  {
    const floorY = -0.09, rows = 30, positions: number[] = [], uv: number[] = [], indices: number[] = [];
    for (let row = 0; row <= rows; row++) {
      const s = 0.05 + 0.94 * row / rows, z = -hullLength / 2 + s * hullLength, w = Math.max(0.01, widthAt(s, floorY) - 0.05);
      positions.push(-w, floorY, z, 0, floorY, z, w, floorY, z); uv.push(0, row / rows * 3, 1, row / rows * 3, 2, row / rows * 3);
    }
    for (let row = 0; row < rows; row++) for (let lane = 0; lane < 2; lane++) { const i = row * 3 + lane; indices.push(i, i + 3, i + 1, i + 1, i + 3, i + 4); }
    const deck = new THREE.BufferGeometry();
    deck.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); deck.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); deck.setIndex(indices); deck.computeVertexNormals();
    const boards = new THREE.Mesh(deck, new THREE.MeshStandardMaterial({ map: innerWood, color: '#cdb78d', roughness: 0.9, side: THREE.DoubleSide })); boards.receiveShadow = true; group.add(boards);
  }
  // Thwarts sit on the ribs, cut to the hull's width at seat height so no end pokes through the planking; each rests on a small cleat on both sides.
  const seatY = 0.14;
  for (const z of [-1.0, 0.35, 1.45]) {
    const half = widthAt((z + hullLength / 2) / hullLength, seatY) - 0.085;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(half * 2, 0.045, 0.3), trim); seat.position.set(0, seatY, z); seat.castShadow = true; group.add(seat);
    for (const side of [-1, 1]) { const cleat = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.26), trim); cleat.position.set(side * (half - 0.04), seatY - 0.05, z); group.add(cleat); }
  }
  // Oars rest in rowlocks: a wooden pad on the gunwale with an iron horn, and a leather collar on the loom.
  const oars: THREE.Group[] = [];
  const blade = new THREE.Shape(); blade.moveTo(0, -0.07); blade.lineTo(0.55, -0.095); blade.quadraticCurveTo(0.72, 0, 0.55, 0.095); blade.lineTo(0, 0.07); blade.closePath();
  const bladeGeometry = new THREE.ExtrudeGeometry(blade, { depth: 0.014, bevelEnabled: false }); bladeGeometry.rotateX(Math.PI / 2); bladeGeometry.translate(0, 0.007, 0);
  const lockS = (0.15 + hullLength / 2) / hullLength, lockX = beamAt(lockS) - 0.015, lockY = gunwaleAt(lockS) + 0.07;
  for (const side of [-1, 1]) {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.22), trim); pad.position.set(side * lockX, gunwaleAt(lockS) + 0.035, 0.15); group.add(pad);
    const horn = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.01, 6, 14, Math.PI * 1.3), iron); horn.position.set(side * lockX, lockY + 0.02, 0.15); horn.rotation.y = Math.PI / 2; horn.rotation.z = Math.PI * 0.35; group.add(horn);
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.07, 6), iron); pin.position.set(side * lockX, gunwaleAt(lockS) + 0.07, 0.15); group.add(pin);
    const oar = new THREE.Group(); oar.position.set(side * lockX, lockY + 0.03, 0.15);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.026, 3.0, 8), trim); shaft.rotation.z = Math.PI / 2; shaft.position.x = side * 0.9; oar.add(shaft);
    const leaf = new THREE.Mesh(bladeGeometry, trim); leaf.position.x = side * 1.9; leaf.scale.x = side; oar.add(leaf);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.14, 8), new THREE.MeshStandardMaterial({ color: '#2b2118', roughness: 1 })); collar.rotation.z = Math.PI / 2; collar.position.x = side * 0.08; oar.add(collar);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.22, 8), new THREE.MeshStandardMaterial({ color: '#2b2118', roughness: 1 })); grip.rotation.z = Math.PI / 2; grip.position.x = side * -0.55; oar.add(grip);
    group.add(oar); oars.push(oar);
  }
  // The fish basket: a separate wicker pail standing in the bow, with an open top.
  const basket = new THREE.Group(); basket.position.set(0, -0.06, -1.55);
  const wicker = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.27, 0.42, 20, 1, true), new THREE.MeshStandardMaterial({ map: wickerTexture(), roughness: 1, side: THREE.DoubleSide })); wicker.position.y = 0.21; wicker.castShadow = true; basket.add(wicker);
  const bottom = new THREE.Mesh(new THREE.CircleGeometry(0.27, 20), new THREE.MeshStandardMaterial({ color: '#4a3820', roughness: 1 })); bottom.rotation.x = -Math.PI / 2; bottom.position.y = 0.04; basket.add(bottom);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.022, 6, 24), new THREE.MeshStandardMaterial({ color: '#6e4f22', roughness: 1 })); rim.rotation.x = Math.PI / 2; rim.position.y = 0.42; basket.add(rim);
  group.add(basket);
  // Where the landed fish lie: a loose heap on the basket floor, then stacked.
  const basketSlots: THREE.Vector3[] = [];
  for (let index = 0; index < 14; index++) { const angle = index * 2.4, radius = 0.015 + (index % 5) * 0.012; basketSlots.push(new THREE.Vector3(basket.position.x + Math.cos(angle) * radius, basket.position.y + 0.08 + Math.floor(index / 5) * 0.07, basket.position.z + Math.sin(angle) * radius)); }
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
  /** How fast the bow is swinging, radians a second: the oars build a turn up and let it die away rather than snapping. */
  private yawRate = 0;
  private clock = 0;
  private stroke = 0;
  private catches = 0;
  constructor() {
    this.parts = createBoatModel(); this.group = this.parts.group;
    this.place(0);
  }

  reset(): void {
    this.x = berth.x; this.z = berth.z; this.heading = berth.heading; this.velocity.set(0, 0); this.yawRate = 0; this.speed = 0; this.occupied = false;
    for (const fish of this.fishViews.splice(0)) this.group.remove(fish);
    this.catches = 0; this.place(0);
  }
  private readonly fishViews: THREE.Object3D[] = [];
  private readonly fishUnits = new Map<FishKind, number>();
  private fishUnit(kind: FishKind, mesh: THREE.Object3D): number {
    let unit = this.fishUnits.get(kind);
    if (unit === undefined) { unit = new THREE.Box3().setFromObject(mesh).getSize(new THREE.Vector3()).z || 1; this.fishUnits.set(kind, unit); }
    return unit;
  }
  /** A landed fish appears in the basket. */
  addCatch(kind: FishKind, cm: number): void {
    if (this.catches >= this.parts.basketSlots.length) { this.catches++; return; }
    const mesh = createFish(kind);
    mesh.scale.setScalar(basketFishLength(cm) / (this.fishUnit(kind, mesh)));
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

  /**
   * Advance: `forward` rows ahead (or back, slower) along the boat's own heading and `turn` swings the bow (+1 to starboard), whichever way
   * the walker looks, so they can face the side or the stern and fish there while rowing on. Null when nobody is rowing.
   * Returns how far the boat turned this step, in radians, so the seated walker turns with it.
   */
  update(delta: number, input: { forward: number; turn: number } | null): number {
    this.clock += delta;
    const before = this.heading;
    // The oars swing the bow even at rest; under way the turn is a little quicker.
    const turnRate = input && input.turn ? -input.turn * (0.75 + Math.min(0.35, this.speed * 0.15)) : 0;
    this.yawRate += (turnRate - this.yawRate) * (1 - Math.exp(-delta * (turnRate ? 3 : 2.2)));
    if (Math.abs(this.yawRate) < 1e-4) this.yawRate = 0;
    const heading = this.heading + this.yawRate * delta;
    const wanted = new THREE.Vector2();
    if (input && input.forward) wanted.set(-Math.sin(heading), -Math.cos(heading)).multiplyScalar(input.forward * (input.forward < 0 ? 1.3 : 2.5));
    // The keel keeps the boat running along its heading: way already on swings round with the bow, and the rest fades.
    if (this.velocity.lengthSq() > 0) {
      const along = this.velocity.x * -Math.sin(heading) + this.velocity.y * -Math.cos(heading), side = new THREE.Vector2(this.velocity.x, this.velocity.y).addScaledVector(new THREE.Vector2(-Math.sin(heading), -Math.cos(heading)), -along);
      this.velocity.set(-Math.sin(heading) * along, -Math.cos(heading) * along).addScaledVector(side, Math.exp(-delta * 2.5));
    }
    this.velocity.lerp(wanted, 1 - Math.exp(-delta * (wanted.lengthSq() > 0 ? 1.5 : 0.9)));
    const length = this.velocity.length();
    if (length > 0.02 || heading !== this.heading) {
      const nextX = this.x + this.velocity.x * delta, nextZ = this.z + this.velocity.y * delta;
      if (this.clear(nextX, nextZ, heading)) { this.x = nextX; this.z = nextZ; this.heading = heading; }
      else if (this.clear(nextX, this.z, heading)) { this.x = nextX; this.heading = heading; this.velocity.y *= 0.3; }
      else if (this.clear(this.x, nextZ, heading)) { this.z = nextZ; this.heading = heading; this.velocity.x *= 0.3; }
      else if (this.clear(this.x, this.z, heading)) { this.heading = heading; this.velocity.multiplyScalar(0.2); }
      else { this.velocity.multiplyScalar(0.2); this.yawRate = 0; }
      if (length <= 0.02) this.velocity.set(0, 0);
    } else this.velocity.set(0, 0);
    this.speed = this.velocity.length();
    this.stroke += delta * this.speed * 2.2;
    this.place(delta);
    return this.heading - before;
  }

  /** A point in the water in the boat's own frame (x to starboard, z aft, from the hull's middle), ignoring the gentle roll. */
  private toLocal(x: number, z: number): { lx: number; lz: number } {
    const dx = x - this.x, dz = z - this.z, sin = Math.sin(this.heading), cos = Math.cos(this.heading);
    return { lx: dx * cos - dz * sin, lz: dx * sin + dz * cos };
  }
  /** Something floating where the hull now is (a float or lure the boat has run over) is shoved out to the nearer side. */
  keepClear(point: { x: number; z: number }, margin = 0.15): void {
    const { lx, lz } = this.toLocal(point.x, point.z), s = (lz + hullLength / 2) / hullLength;
    if (s < -0.02 || s > 1.02) return;
    const half = beamAt(Math.min(1, Math.max(0, s))) + margin;
    if (Math.abs(lx) >= half) return;
    const out = (lx < 0 ? -1 : 1) * half, sin = Math.sin(this.heading), cos = Math.cos(this.heading);
    point.x = this.x + out * cos + lz * sin; point.z = this.z - out * sin + lz * cos;
  }
  /**
   * Where a line from `tip` (over the boat) to `end` (out on the water), sagging by `sag` at its middle, would cut through the hull: the spot
   * on the gunwale rail it rests on instead, in world space, or null if it clears the side. The line then runs tip to rail, rail to water.
   */
  lineRest(tip: THREE.Vector3, end: THREE.Vector3, sag: number, out = new THREE.Vector3()): THREE.Vector3 | null {
    this.group.updateMatrixWorld();
    const a = this.group.worldToLocal(this.localTip.copy(tip)), b = this.group.worldToLocal(this.localEnd.copy(end));
    const inside = (t: number) => { const z = a.z + (b.z - a.z) * t, s = (z + hullLength / 2) / hullLength; return s >= 0 && s <= 1 && Math.abs(a.x + (b.x - a.x) * t) < beamAt(s); };
    if (!inside(0)) return null;
    // March out from the tip to the first step outside the footprint, then narrow down on the crossing.
    let low = 0, high = -1;
    for (let step = 1; step <= 40; step++) { const t = step / 40; if (!inside(t)) { high = t; break; } low = t; }
    if (high < 0) return null;
    for (let index = 0; index < 12; index++) { const mid = (low + high) / 2; if (inside(mid)) low = mid; else high = mid; }
    const t = high, z = a.z + (b.z - a.z) * t, s = Math.min(1, Math.max(0, (z + hullLength / 2) / hullLength)), rail = gunwaleAt(s) + 0.045;
    const y = a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * sag;
    if (y >= rail) return null;
    return this.group.localToWorld(out.set(a.x + (b.x - a.x) * t, rail, z));
  }
  private readonly localTip = new THREE.Vector3();
  private readonly localEnd = new THREE.Vector3();

  private place(_delta: number): void {
    const sway = Math.sin(this.clock * 1.25) * 0.012, bob = Math.sin(this.clock * 1.7 + 1) * 0.02;
    this.group.position.set(this.x, lakeLevel + 0.2 + bob + (this.occupied ? -0.03 : 0), this.z);
    this.group.rotation.set(sway * 0.8 - Math.min(0.05, this.speed * 0.012), this.heading, Math.sin(this.clock * 1.1) * 0.02 + sway, 'YXZ');
    this.group.updateMatrixWorld();
    // Oars dip and sweep with the stroke while the boat moves; they rest raised otherwise.
    const sweep = Math.sin(this.stroke) * Math.min(1, this.speed), moving = this.speed > 0.2;
    this.parts.oars.forEach((oar, index) => { const side = index ? 1 : -1; { const dip = moving ? 0.36 + 0.12 * Math.sin(this.stroke + 1.5) : 0.42; oar.rotation.set(0, sweep * 0.45 * side, -side * dip); } });
  }
}

