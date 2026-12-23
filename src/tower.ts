import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * A timber lookout tower of the kind German foresters and hunters build: four slightly leaning posts, ledgers and crossed braces,
 * a ladder up one face, and a railed platform under a small roof at the top. Local space: origin at the middle of the footprint on
 * the ground, +z is the ladder side (outward), +y up.
 */
export interface TowerColliders { position: THREE.Vector3; quaternion: THREE.Quaternion; half: THREE.Vector3 }

export interface Ladder {
  /** World point on the ladder at ground level / at platform level (the ladder plane, not where the body stands). */
  foot: THREE.Vector3; top: THREE.Vector3;
  /** Horizontal unit vector pointing away from the tower on the ladder side. */
  outward: THREE.Vector3;
  /** Where the body stands on the platform after stepping off the ladder (floor level, world). */
  landing: THREE.Vector3;
}

export interface Tower {
  group: THREE.Group;
  /** Floor height above the group origin: the highest ground under the footprint, so equal to the centre ground on the flat. */
  platformHeight: number;
  colliders: TowerColliders[];
  ladder: Ladder;
  /** Half-width of the platform floor. */
  floorHalf: number;
}

export interface TowerOptions { x: number; z: number; ground: (x: number, z: number) => number; yaw: number; platformHeight: number }

export const towerFloorHalf = 1.15;
const postSize = 0.17, topHalf = towerFloorHalf - 0.1;
const hasCanvas = () => typeof document !== 'undefined';

/** Half-width of the footprint between the posts at ground level for a tower of this height. */
export const towerBaseHalf = (height: number) => topHalf + 0.25 + Math.min(1.5, height * 0.05);

let seed = 91;
const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

function woodTexture(): THREE.CanvasTexture | undefined {
  if (!hasCanvas()) return undefined;
  const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 128;
  const context = canvas.getContext('2d'); if (!context) return undefined;
  context.fillStyle = '#9b8466'; context.fillRect(0, 0, 128, 128);
  for (let index = 0; index < 90; index++) {
    context.strokeStyle = ['#7d6748', '#b19b7b', '#695639', '#a68f6d'][Math.floor(random() * 4)]; context.globalAlpha = 0.25 + random() * 0.4; context.lineWidth = 0.6 + random() * 1.6;
    const x = random() * 128; context.beginPath(); context.moveTo(x, 0); context.bezierCurveTo(x + (random() - 0.5) * 8, 40, x + (random() - 0.5) * 8, 90, x + (random() - 0.5) * 6, 128); context.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** Collects boxes (optionally stretched between two points) into one merged, vertex-coloured geometry. */
class Timber {
  private readonly parts: THREE.BufferGeometry[] = [];
  private readonly matrix = new THREE.Matrix4();
  private readonly color = new THREE.Color();
  private readonly shades: string[];
  constructor(shades: string[]) { this.shades = shades; }

  private push(size: THREE.Vector3, matrix: THREE.Matrix4, uvScale = 1): void {
    const geometry = new THREE.BoxGeometry(size.x, size.y, size.z);
    geometry.applyMatrix4(matrix);
    const uv = geometry.getAttribute('uv'); for (let index = 0; index < uv.count; index++) uv.setXY(index, uv.getX(index) * uvScale + random(), uv.getY(index) * uvScale * Math.max(1, Math.max(size.x, size.y, size.z) / 1.2) + random());
    const count = geometry.getAttribute('position').count, colors = new Float32Array(count * 3);
    this.color.set(this.shades[Math.floor(random() * this.shades.length)]).offsetHSL(0, 0, (random() - 0.5) * 0.04);
    for (let index = 0; index < count; index++) { colors[index * 3] = this.color.r; colors[index * 3 + 1] = this.color.g; colors[index * 3 + 2] = this.color.b; }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.parts.push(geometry);
  }

  /** A square-section beam from `from` to `to`. */
  beam(from: THREE.Vector3, to: THREE.Vector3, thickness: number, depth = thickness): void {
    const length = from.distanceTo(to), direction = to.clone().sub(from).normalize();
    // Local y runs along the beam; local z (the beam's "depth") faces as nearly outward as possible, so boards lie flat on the face.
    const side = new THREE.Vector3(0, 0, 1).cross(direction); if (side.lengthSq() < 1e-6) side.set(1, 0, 0); side.normalize();
    const front = new THREE.Vector3().crossVectors(side, direction).normalize();
    this.matrix.makeBasis(side, direction, front).setPosition(from.clone().add(to).multiplyScalar(0.5));
    this.push(new THREE.Vector3(thickness, length, depth), this.matrix);
  }

  box(center: THREE.Vector3, size: THREE.Vector3, rotationY = 0): void {
    this.matrix.makeRotationY(rotationY).setPosition(center);
    this.push(size, this.matrix);
  }

  build(material: THREE.Material): THREE.Mesh {
    const mesh = new THREE.Mesh(mergeGeometries(this.parts, false)!, material);
    mesh.castShadow = true; mesh.receiveShadow = true;
    this.parts.forEach(part => part.dispose());
    return mesh;
  }
}

export function createTower(options: TowerOptions): Tower {
  seed = 91;
  const { x, z, ground, yaw } = options;
  const group = new THREE.Group(); group.name = 'Lookout tower';
  group.rotation.y = yaw;
  // On a slope the frame is set out from the highest ground under the footprint: every ledger and brace then clears the earth,
  // and the downhill posts simply run longer into the ground. The platform keeps its height above the centre.
  const centreGround = ground(x, z), reach = towerBaseHalf(options.platformHeight) + 0.3, cos = Math.cos(yaw), sin = Math.sin(yaw);
  let base = centreGround;
  for (let u = -1; u <= 1; u += 0.25) for (let v = -1; v <= 1; v += 0.25) {
    const lx = u * reach, lz = v * reach;
    base = Math.max(base, ground(x + lx * cos + lz * sin, z - lx * sin + lz * cos));
  }
  const height = options.platformHeight - (base - centreGround);
  group.position.set(x, base, z);
  group.updateMatrixWorld(true);
  const baseHalf = towerBaseHalf(height);
  const map = woodTexture();
  const frame = new Timber(['#8a7452', '#7c6747', '#93805e', '#6f5b3f']);
  const floors = new Timber(['#a08a68', '#94805f', '#ab9672']);
  const colliders: TowerColliders[] = [];
  const groupQuaternion = group.quaternion;
  const local = (point: THREE.Vector3) => point.clone().applyMatrix4(group.matrixWorld);
  const addCollider = (from: THREE.Vector3, to: THREE.Vector3, thickness: number) => {
    const direction = to.clone().sub(from), length = direction.length(); direction.normalize();
    const quaternion = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction).premultiply(groupQuaternion);
    colliders.push({ position: local(from.clone().add(to).multiplyScalar(0.5)), quaternion, half: new THREE.Vector3(thickness / 2, length / 2, thickness / 2) });
  };
  const addBox = (center: THREE.Vector3, half: THREE.Vector3) => colliders.push({ position: local(center), quaternion: groupQuaternion.clone(), half });

  // Posts: lean inward as they rise, footed a little below ground at each corner so a slope never leaves a gap.
  const corners: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const foot = corners.map(([sx, sz]) => {
    const world = new THREE.Vector3(sx * baseHalf, 0, sz * baseHalf).applyMatrix4(group.matrixWorld);
    return ground(world.x, world.z) - group.position.y - 0.45;
  });
  const topY = height + 1.1;
  const post = (index: number, y: number) => {
    const [sx, sz] = corners[index], t = (y - foot[index]) / (height - foot[index]), half = baseHalf + (topHalf - baseHalf) * t;
    return new THREE.Vector3(sx * half, y, sz * half);
  };
  corners.forEach((_, index) => {
    const top = post(index, height); top.y = topY;
    const bottom = post(index, foot[index]);
    // Posts rise above the floor as corner uprights for the rail and roof; the upper part is vertical.
    const lean = post(index, height);
    frame.beam(bottom, lean, postSize * 1.25);
    frame.beam(lean, top, postSize * 1.25);
    addCollider(bottom, lean, postSize * 1.25);
  });

  // Ledgers and crossed braces every ~2.4 m up the four faces.
  const sections = Math.max(2, Math.round(height / 2.4));
  const levels = Array.from({ length: sections + 1 }, (_, index) => 0.35 + (height - 0.35) * index / sections);
  levels[levels.length - 1] = height - 0.1;
  const face: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 0]];
  levels.forEach(y => {
    face.forEach(([a, b]) => {
      const first = post(a, y), second = post(b, y);
      frame.beam(first, second, 0.1, 0.14);
    });
  });
  for (let level = 0; level < sections; level++) {
    face.forEach(([a, b], faceIndex) => {
      // Every face is braced, but the ladder face gets a single diagonal so the climb stays clear.
      const low = levels[level], high = levels[level + 1];
      frame.beam(post(a, low), post(b, high), 0.09, 0.12);
      if (faceIndex !== 2) frame.beam(post(b, low), post(a, high), 0.09, 0.12);
    });
  }

  // Ladder on the +z face: two rails and rungs, leaning with the posts.
  const ladderHalf = 0.28, standOff = 0.2;
  const faceZ = (y: number) => post(2, y).z + standOff;
  const ladderFootY = Math.max(foot[2], foot[3]) + 0.45;
  for (const side of [-1, 1]) {
    const bottom = new THREE.Vector3(side * ladderHalf, ladderFootY, faceZ(ladderFootY)), top = new THREE.Vector3(side * ladderHalf, height + 1.05, faceZ(height));
    frame.beam(bottom, top, 0.07, 0.09);
  }
  const rungs = Math.floor((height - ladderFootY) / 0.3);
  for (let index = 0; index <= rungs; index++) {
    const y = ladderFootY + index * 0.3 + 0.1;
    frame.beam(new THREE.Vector3(-ladderHalf, y, faceZ(y)), new THREE.Vector3(ladderHalf, y, faceZ(y)), 0.045, 0.05);
  }
  // Short stand-off blocks tie the ladder to the leaning face every ~1.5 m.
  for (let y = ladderFootY + 0.8; y < height; y += 1.5) {
    for (const side of [-1, 1]) frame.beam(new THREE.Vector3(side * ladderHalf, y, faceZ(y)), new THREE.Vector3(side * ladderHalf, y, post(2, y).z), 0.06, 0.06);
  }

  // Platform: joists under floorboards.
  const floorHalf = towerFloorHalf;
  for (let index = -2; index <= 2; index++) floors.beam(new THREE.Vector3(index * 0.5, height - 0.14, -floorHalf), new THREE.Vector3(index * 0.5, height - 0.14, floorHalf), 0.1, 0.16);
  const boards = 12, boardWidth = floorHalf * 2 / boards;
  for (let index = 0; index < boards; index++) floors.box(new THREE.Vector3(0, height - 0.04, -floorHalf + boardWidth * (index + 0.5)), new THREE.Vector3(floorHalf * 2 + 0.1, 0.07, boardWidth - 0.012));
  addBox(new THREE.Vector3(0, height - 0.1, 0), new THREE.Vector3(floorHalf + 0.05, 0.1, floorHalf + 0.05));

  // Railing: three closed sides at hip height with a mid rail, and a gap on the ladder side where it comes up through the floor edge.
  const railTop = height + 1.02, railMid = height + 0.55;
  const gap = ladderHalf + 0.22, edge = floorHalf - 0.04;
  const wallBox = (a: THREE.Vector3, b: THREE.Vector3) => {
    frame.beam(new THREE.Vector3(a.x, railTop, a.z), new THREE.Vector3(b.x, railTop, b.z), 0.07, 0.1);
    frame.beam(new THREE.Vector3(a.x, railMid, a.z), new THREE.Vector3(b.x, railMid, b.z), 0.05, 0.08);
    for (let level = 0; level < 3; level++) frame.beam(new THREE.Vector3(a.x, height + 0.14 + level * 0.14, a.z), new THREE.Vector3(b.x, height + 0.14 + level * 0.14, b.z), 0.02, 0.05);
    const center = new THREE.Vector3((a.x + b.x) / 2, height + 0.55, (a.z + b.z) / 2);
    addBox(center, new THREE.Vector3(Math.max(0.05, Math.abs(a.x - b.x) / 2), 0.55, Math.max(0.05, Math.abs(a.z - b.z) / 2)));
  };
  const o = (px: number, pz: number) => new THREE.Vector3(px, 0, pz);
  wallBox(o(-edge, -edge), o(edge, -edge));
  wallBox(o(-edge, -edge), o(-edge, edge));
  wallBox(o(edge, -edge), o(edge, edge));
  wallBox(o(-edge, edge), o(-gap, edge));
  wallBox(o(gap, edge), o(edge, edge));
  // Uprights at the rail ends.
  for (const [px, pz] of [[-edge, -edge], [edge, -edge], [edge, edge], [-edge, edge], [-gap, edge], [gap, edge]]) {
    frame.beam(new THREE.Vector3(px, height, pz), new THREE.Vector3(px, railTop + 0.03, pz), 0.08);
  }
  // An invisible bar across the gap: stepping toward it starts the climb down, so the walker never walks off the edge.
  addBox(new THREE.Vector3(0, height + 0.5, edge + 0.02), new THREE.Vector3(gap, 0.5, 0.04));

  // Roof: four posts, a pitched roof of boards with a ridge along x, overhanging a little.
  const roofY = height + 2.55, roofHalf = floorHalf + 0.3;
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) frame.beam(new THREE.Vector3(sx * (floorHalf - 0.06), railTop, sz * (floorHalf - 0.06)), new THREE.Vector3(sx * (floorHalf - 0.06), roofY, sz * (floorHalf - 0.06)), 0.1);
  for (const sz of [-1, 1]) frame.beam(new THREE.Vector3(-roofHalf, roofY, sz * (floorHalf - 0.06)), new THREE.Vector3(roofHalf, roofY, sz * (floorHalf - 0.06)), 0.1, 0.12);
  const roofShades = new Timber(['#4d4a3f', '#57533f', '#443f33', '#5a5646']);
  const pitch = 0.42, slope = (roofHalf + 0.1) / Math.cos(pitch);
  for (const sz of [-1, 1]) {
    const from = new THREE.Vector3(0, roofY + 0.18 + Math.sin(pitch) * slope, 0), to = new THREE.Vector3(0, roofY + 0.18, sz * (roofHalf + 0.1));
    for (let plank = -6; plank <= 6; plank++) {
      const px = plank * (roofHalf * 2 + 0.3) / 13;
      roofShades.beam(from.clone().setX(px), to.clone().setX(px), 0.2, 0.05);
    }
  }
  roofShades.beam(new THREE.Vector3(-roofHalf - 0.1, roofY + 0.18 + Math.sin(pitch) * slope + 0.02, 0), new THREE.Vector3(roofHalf + 0.1, roofY + 0.18 + Math.sin(pitch) * slope + 0.02, 0), 0.12, 0.12);

  const woodMaterial = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.95, color: '#ffffff' });
  group.add(frame.build(woodMaterial), floors.build(woodMaterial.clone()), roofShades.build(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, color: '#ffffff' })));

  // Ladder points in world space: the ladder plane at the ground and at the platform; the body stands 0.45 m out from it.
  const outward = new THREE.Vector3(0, 0, 1).applyQuaternion(groupQuaternion).setY(0).normalize();
  const point = (px: number, py: number, pz: number) => new THREE.Vector3(px, py, pz).applyMatrix4(group.matrixWorld);
  const ladder: Ladder = {
    foot: point(0, ladderFootY, faceZ(ladderFootY)),
    top: point(0, height, faceZ(height)),
    outward,
    landing: point(0, height, edge - 0.55),
  };
  return { group, platformHeight: height, colliders, ladder, floorHalf };
}
