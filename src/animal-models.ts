import * as THREE from 'three';

export type V3 = [number, number, number];
export interface Station { p: V3; rx: number; ry: number }
export const st = (x: number, y: number, z: number, rx: number, ry = rx): Station => ({ p: [x, y, z], rx, ry });

export type Tint = (t: number, n: THREE.Vector3, out: THREE.Color) => void;
export interface LoftOptions {
  side?: V3; radial?: number; steps?: number; capStart?: number; capEnd?: number; uvScale?: number; shear?: boolean;
  color?: THREE.ColorRepresentation; belly?: THREE.ColorRepresentation; tint?: Tint;
}

export const smooth = (value: number, from: number, to: number) => {
  const t = THREE.MathUtils.clamp((value - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};
export const blend = (out: THREE.Color, color: THREE.Color, weight: number) => out.lerp(color, THREE.MathUtils.clamp(weight, 0, 1));

function spline(values: number[], f: number): number {
  const last = values.length - 1;
  const i = Math.min(last - 1, Math.max(0, Math.floor(f))), t = f - i;
  const p0 = values[Math.max(0, i - 1)], p1 = values[i], p2 = values[i + 1], p3 = values[Math.min(last, i + 2)];
  return Math.max(0.0004, 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t));
}

/** Sweeps an elliptical cross-section along a smooth spine; radii and colours are interpolated per station. */
export function loft(stations: Station[], options: LoftOptions = {}): THREE.BufferGeometry {
  const radial = options.radial ?? 14, steps = options.steps ?? 5, count = stations.length - 1;
  const curve = new THREE.CatmullRomCurve3(stations.map(station => new THREE.Vector3(...station.p)), false, 'centripetal');
  const rxs = stations.map(station => station.rx), rys = stations.map(station => station.ry);
  const reference = new THREE.Vector3(...(options.side ?? [1, 0, 0])).normalize();
  const fixedUp = options.shear ? new THREE.Vector3(0, 1, 0) : undefined;
  interface Ring { center: THREE.Vector3; side: THREE.Vector3; up: THREE.Vector3; rx: number; ry: number; t: number }
  const main: Ring[] = [];
  let tangentStart = new THREE.Vector3(), tangentEnd = new THREE.Vector3();
  for (let index = 0; index <= count * steps; index++) {
    const u = index / (count * steps), tangent = curve.getTangent(u).normalize();
    const side = reference.clone().addScaledVector(tangent, -reference.dot(tangent));
    if (side.lengthSq() < 1e-4) side.set(0, 0, 1).addScaledVector(tangent, -tangent.z);
    side.normalize();
    main.push({ center: curve.getPoint(u), side: fixedUp ? reference.clone() : side, up: fixedUp ? fixedUp.clone() : tangent.clone().cross(side), rx: spline(rxs, u * count), ry: spline(rys, u * count), t: u });
    if (index === 0) tangentStart = tangent.clone();
    if (index === count * steps) tangentEnd = tangent.clone();
  }
  const caps = 5, rings: Ring[] = [];
  if (options.capStart) for (let j = caps; j >= 1; j--) {
    const first = main[0], angle = j / caps * Math.PI / 2, scale = Math.cos(angle);
    rings.push({ ...first, center: first.center.clone().addScaledVector(tangentStart, -options.capStart * (first.rx + first.ry) / 2 * Math.sin(angle)), rx: first.rx * scale + 1e-5, ry: first.ry * scale + 1e-5 });
  }
  rings.push(...main);
  if (options.capEnd) for (let j = 1; j <= caps; j++) {
    const last = main[main.length - 1], angle = j / caps * Math.PI / 2, scale = Math.cos(angle);
    rings.push({ ...last, center: last.center.clone().addScaledVector(tangentEnd, options.capEnd * (last.rx + last.ry) / 2 * Math.sin(angle)), rx: last.rx * scale + 1e-5, ry: last.ry * scale + 1e-5 });
  }
  const row = radial + 1, positions: number[] = [], uvs: number[] = [], colors: number[] = [], indices: number[] = [];
  const top = options.color === undefined ? undefined : new THREE.Color(options.color), bottom = top && new THREE.Color(options.belly ?? options.color);
  const scale = options.uvScale ?? 0.32, paint = new THREE.Color(), normal = new THREE.Vector3();
  let length = 0;
  const wrap = Math.max(1, Math.round(Math.PI * Math.max(...rings.map(ring => ring.rx + ring.ry)) / scale));
  rings.forEach((ring, ringIndex) => {
    if (ringIndex) {
      const previous = rings[ringIndex - 1];
      length += Math.hypot(ring.center.distanceTo(previous.center), (ring.rx + ring.ry - previous.rx - previous.ry) / 2);
    }
    for (let j = 0; j <= radial; j++) {
      const angle = j / radial * Math.PI * 2, cos = Math.cos(angle), sin = Math.sin(angle);
      positions.push(...ring.center.clone().addScaledVector(ring.side, cos * ring.rx).addScaledVector(ring.up, sin * ring.ry).toArray());
      uvs.push(j / radial * wrap, length / scale);
      if (top && bottom) {
        normal.copy(ring.side).multiplyScalar(cos * ring.ry).addScaledVector(ring.up, sin * ring.rx).normalize();
        paint.copy(bottom).lerp(top, smooth(normal.y, -0.55, 0.4));
        options.tint?.(ring.t, normal, paint);
        colors.push(paint.r, paint.g, paint.b);
      }
    }
  });
  for (let r = 0; r < rings.length - 1; r++) for (let j = 0; j < radial; j++) {
    const a = r * row + j, b = a + row;
    indices.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  if (top) geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  const mid = Math.floor(rings.length / 2) * row, first = new THREE.Vector3().fromArray(positions, (mid + Math.floor(radial / 8)) * 3);
  const a = new THREE.Vector3().fromArray(positions, mid * 3), b = new THREE.Vector3().fromArray(positions, (mid + row) * 3), c = new THREE.Vector3().fromArray(positions, (mid + 1) * 3);
  const facing = b.clone().sub(a).cross(c.clone().sub(a)), outward = first.clone().sub(rings[Math.floor(rings.length / 2)].center);
  if (facing.dot(outward) < 0) for (let k = 0; k < indices.length; k += 3) [indices[k + 1], indices[k + 2]] = [indices[k + 2], indices[k + 1]];
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const normals = geometry.getAttribute('normal');
  for (let r = 0; r < rings.length; r++) {
    const first = r * row, last = first + radial;
    normal.set(normals.getX(first) + normals.getX(last), normals.getY(first) + normals.getY(last), normals.getZ(first) + normals.getZ(last)).normalize();
    normals.setXYZ(first, normal.x, normal.y, normal.z); normals.setXYZ(last, normal.x, normal.y, normal.z);
  }
  return geometry;
}

let randomState = 1;
const random = () => { randomState = (randomState * 1664525 + 1013904223) >>> 0; return randomState / 4294967296; };

export interface FurStyle { key: string; seed: number; length: number; count: number; contrast: number; bump: number; angle?: number; roughness?: number }
const materials = new Map<string, THREE.MeshStandardMaterial>();

function furTexture(style: FurStyle): THREE.CanvasTexture | undefined {
  if (typeof document === 'undefined') return undefined;
  const size = 512, canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#e4dfd6'; context.fillRect(0, 0, size, size);
  randomState = style.seed;
  for (let index = 0; index < 70; index++) {
    const x = random() * size, y = random() * size, radius = 25 + random() * 70;
    const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
    const dark = random() > 0.45;
    gradient.addColorStop(0, dark ? `rgba(60,48,36,${0.1 + random() * 0.18})` : `rgba(255,250,240,${0.1 + random() * 0.2})`); gradient.addColorStop(1, 'rgba(0,0,0,0)');
    for (const wrapX of [0, -size, size]) for (const wrapY of [0, -size, size]) {
      context.fillStyle = gradient; context.save(); context.translate(wrapX, wrapY); context.fillRect(x - radius, y - radius, radius * 2, radius * 2); context.restore();
    }
  }
  for (let index = 0; index < style.count; index++) {
    const x = random() * size, y = random() * size, lean = (random() - 0.5) * (style.angle ?? 0.35), run = style.length * (0.5 + random());
    context.strokeStyle = random() > 0.42 ? `rgba(45,36,28,${random() * style.contrast})` : `rgba(255,252,244,${random() * style.contrast * 0.8})`;
    context.lineWidth = 1 + random() * 1.6;
    for (const wrapX of [0, -size, size]) for (const wrapY of [0, -size, size]) {
      if ((wrapX && x + wrapX < -8) || (wrapY && y + wrapY < -8)) continue;
      context.beginPath(); context.moveTo(x + wrapX, y + wrapY); context.lineTo(x + wrapX + lean * run, y + wrapY + run); context.stroke();
      if (!wrapX && !wrapY && x > 8 && x < size - 8 && y > 8 && y < size - run - 8) break;
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace; texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.anisotropy = 4;
  return texture;
}

export function furMaterial(style: FurStyle): THREE.MeshStandardMaterial {
  let material = materials.get(style.key);
  if (!material) {
    const map = furTexture(style);
    material = new THREE.MeshStandardMaterial({ vertexColors: true, map, bumpMap: map, bumpScale: style.bump, roughness: style.roughness ?? 0.93 });
    materials.set(style.key, material);
  }
  return material;
}

export function solid(color: string, roughness = 0.7): THREE.MeshStandardMaterial {
  const key = `${color}:${roughness}`;
  let material = materials.get(key);
  if (!material) { material = new THREE.MeshStandardMaterial({ color, roughness }); materials.set(key, material); }
  return material;
}

let boneMap: THREE.CanvasTexture | undefined | null = null;
export function bone(): THREE.MeshStandardMaterial {
  let material = materials.get('bone');
  if (!material) {
    if (boneMap === null) {
      boneMap = undefined;
      if (typeof document !== 'undefined') {
        const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256;
        const context = canvas.getContext('2d')!; context.fillStyle = '#d8d0bd'; context.fillRect(0, 0, 256, 256);
        randomState = 99;
        for (let index = 0; index < 1100; index++) {
          const x = random() * 256, y = random() * 256;
          context.strokeStyle = random() > 0.5 ? `rgba(80,62,40,${random() * 0.35})` : `rgba(255,250,236,${random() * 0.4})`;
          context.lineWidth = 0.7 + random() * 1.4; context.beginPath(); context.moveTo(x, y); context.lineTo(x + (random() - 0.5) * 3, y + 14 + random() * 40); context.stroke();
        }
        boneMap = new THREE.CanvasTexture(canvas); boneMap.colorSpace = THREE.SRGBColorSpace; boneMap.wrapS = boneMap.wrapT = THREE.RepeatWrapping;
      }
    }
    material = new THREE.MeshStandardMaterial({ vertexColors: true, map: boneMap, bumpMap: boneMap, bumpScale: 1.4, roughness: 0.78 });
    materials.set('bone', material);
  }
  return material;
}

export interface Rig {
  animal: THREE.Group; head: THREE.Group;
  legs: { pivot: THREE.Group; phase: number }[];
  add: (parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material) => THREE.Mesh;
  ellipsoid: (parent: THREE.Object3D, position: V3, scale: V3, material: THREE.Material) => THREE.Mesh;
  eye: (parent: THREE.Object3D, x: number, y: number, z: number, radius: number, iris?: string) => void;
}
export const color = (hex: string) => new THREE.Color(hex);

function eye(rig: Rig, parent: THREE.Object3D, x: number, y: number, z: number, radius: number, iris?: string): void {
  const sign = Math.sign(x) || 1;
  rig.ellipsoid(parent, [x, y, z], [radius, radius, radius], iris ? solid(iris, 0.3) : solid('#100b07', 0.12));
  if (iris) rig.ellipsoid(parent, [x + sign * radius * 0.55, y, z + radius * 0.4], [radius * 0.55, radius * 0.7, radius * 0.55], solid('#080604', 0.1));
}

export function createRig(animal: THREE.Group, head: THREE.Group): Rig {
  const rig: Rig = {
    animal, head, legs: [],
    add: (parent, geometry, material) => { const mesh = new THREE.Mesh(geometry, material); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh; },
    ellipsoid: (parent, position, scale, material) => {
      const mesh = rig.add(parent, new THREE.SphereGeometry(1, 18, 12), material);
      mesh.position.set(...position); mesh.scale.set(...scale);
      return mesh;
    },
    eye: (parent, x, y, z, radius, iris) => eye(rig, parent, x, y, z, radius, iris),
  };
  return rig;
}

export function limb(rig: Rig, x: number, y: number, z: number, chain: [number, number, number, number][], phase: number, coat: THREE.Material, options: { tint?: Tint; color: string; belly?: string; lateral?: number }): THREE.Group {
  const pivot = new THREE.Group(); pivot.position.set(x, y, z); pivot.userData.restPosition = pivot.position.clone(); rig.animal.add(pivot);
  rig.add(pivot, loft(chain.map(([dx, dy, dz, r]) => st(dx, dy, dz, r * (options.lateral ?? 1), r)), { radial: 10, steps: 4, capStart: 0.9, capEnd: 0.6, color: options.color, belly: options.belly ?? options.color, tint: options.tint }), coat);
  rig.legs.push({ pivot, phase });
  return pivot;
}

export function hoof(rig: Rig, pivot: THREE.Group, x: number, y: number, z: number, size: number, material = solid('#2a2420', 0.45)): void {
  rig.add(pivot, loft([st(x, y, z, size * 0.9, size), st(x, y - size * 1.1, z + size * 0.5, size * 0.95, size * 1.3)], { radial: 10, steps: 3, capEnd: 0.25 }), material);
}

export function foot(rig: Rig, pivot: THREE.Group, x: number, y: number, z: number, length: number, width: number, height: number, material: THREE.Material, colorHex: string, claws = 0): void {
  rig.add(pivot, loft([st(x, y + height * 0.2, z - length * 0.3, width * 0.85, height), st(x, y, z + length * 0.1, width, height * 0.9), st(x, y - height * 0.2, z + length * 0.5, width * 0.8, height * 0.7)], { radial: 10, steps: 3, capStart: 0.7, capEnd: 0.5, color: colorHex }), material);
  for (let index = 0; index < claws; index++) {
    const offset = (index - (claws - 1) / 2) * (width * 1.7 / claws);
    rig.add(pivot, loft([st(x + offset, y - height * 0.15, z + length * 0.55, width * 0.15), st(x + offset, y - height * 0.45, z + length * 0.55 + length * 0.18, width * 0.04)], { radial: 5, steps: 1, capEnd: 0.3 }), solid('#cfc4ab', 0.5));
  }
}

export function tube(rig: Rig, parent: THREE.Object3D, points: V3[], radii: number[], material: THREE.Material, tint?: Tint): void {
  rig.add(parent, loft(points.map((point, index) => st(...point, radii[index])), { radial: 8, steps: 4, capEnd: 0.5, color: '#ffffff', tint }), material);
}


export interface EarPivot { pivot: THREE.Group; side: number; gain: number }

/** Lower jaw hinged under the skull; `animateAnimal` swings it open while the animal cries. */
export function jawPivot(rig: Rig, skull: THREE.Object3D, x: number, y: number, z: number, stations: Station[], material: THREE.Material, hex?: string, max = 0.4): THREE.Group {
  const jaw = new THREE.Group(); jaw.position.set(x, y, z); jaw.userData.max = max; skull.add(jaw);
  rig.add(jaw, loft(stations, { radial: 10, steps: 4, capEnd: 0.5, color: hex }), material);
  rig.head.userData.jaw = jaw;
  return jaw;
}

/** Registers a movable ear: an empty hinge at `base` that the ear geometry hangs from. */
export function earHinge(rig: Rig, parent: THREE.Object3D, base: V3, side: number, gain = 1): THREE.Group {
  const pivot = new THREE.Group(); pivot.position.set(...base); parent.add(pivot);
  pivot.userData.rest = pivot.rotation.clone();
  ((rig.head.userData.ears ??= []) as EarPivot[]).push({ pivot, side, gain });
  return pivot;
}

/** Lofted ear whose stations are given in the parent's space but hinge around `base`. */
export function earLoft(rig: Rig, parent: THREE.Object3D, base: V3, side: number, stations: Station[], options: LoftOptions, material: THREE.Material, gain = 1): THREE.Group {
  const pivot = earHinge(rig, parent, base, side, gain);
  rig.add(pivot, loft(stations.map(station => st(station.p[0] - base[0], station.p[1] - base[1], station.p[2] - base[2], station.rx, station.ry)), options), material);
  return pivot;
}

/** Small fur-covered ellipsoid (ears, tail stubs) with a flat vertex colour so it matches the lofted coat. */
export function blob(rig: Rig, parent: THREE.Object3D, position: V3, scale: V3, material: THREE.Material, hex: string): THREE.Mesh {
  const mesh = rig.ellipsoid(parent, position, scale, material);
  const count = mesh.geometry.getAttribute('position').count, paint = color(hex), values = new Float32Array(count * 3);
  for (let index = 0; index < count; index++) values.set([paint.r, paint.g, paint.b], index * 3);
  mesh.geometry.setAttribute('color', new THREE.BufferAttribute(values, 3));
  return mesh;
}

/** Red deer stag (with antlers) or roe deer, built from lofted torso, neck, head and jointed legs. */
export function buildDeer(rig: Rig, roe: boolean): void {
  const { animal, head } = rig;
  const style: FurStyle = roe ? { key: 'roe', seed: 17, length: 26, count: 4200, contrast: 0.3, bump: 1.2 } : { key: 'red', seed: 31, length: 30, count: 4200, contrast: 0.32, bump: 1.3 };
  const coat = furMaterial(style);
  const back = color(roe ? '#8f6a47' : '#7a5a40'), flank = color(roe ? '#a07c56' : '#957454'), pale = color(roe ? '#d2c3a6' : '#c8b898'), neckDark = color(roe ? '#7d6246' : '#5b4331'), rump = color(roe ? '#f0e8d6' : '#d8c29b'), nose = color('#2d2521');
  const legTint: Tint = (t, n, out) => { blend(out, color(roe ? '#6b5440' : '#5c4533'), smooth(t, 0.35, 0.8) * 0.8); blend(out, color('#231c17'), smooth(t, 0.9, 1) * 0.8); };
  const torsoTint: Tint = (t, n, out) => {
    blend(out, flank, 0.55 * smooth(n.y, 0.55, -0.05));
    blend(out, rump, smooth(t, 0.86, 0.96) * smooth(-n.z + 0.4 * n.y, -0.2, 0.55));
    if (roe) blend(out, rump, smooth(t, 0.82, 0.93) * smooth(n.y, -0.8, 0.5) * 0.9);
    blend(out, neckDark, smooth(t, 0.2, 0) * smooth(n.y, 0.1, 0.9) * 0.35);
  };
  animal.userData.bodyHeight = 1.5;
  rig.add(animal, loft([
    st(0, 1.04, 0.56, 0.15, 0.26), st(0, 1.06, 0.34, 0.21, 0.34), st(0, 1.03, 0.0, 0.22, 0.35), st(0, 1.06, -0.28, 0.19, 0.31), st(0, 1.09, -0.56, 0.14, 0.23), st(0, 1.1, -0.68, 0.07, 0.11),
  ], { radial: 18, steps: 6, capStart: 1.1, capEnd: 0.9, color: back, belly: pale, tint: torsoTint }), coat);

  head.position.set(0, 1.2, 0.5);
  const neckLength = roe ? 0.8 : 1;
  const neckTint: Tint = (t, n, out) => { blend(out, neckDark, smooth(n.y, 0, 0.8) * 0.6); blend(out, pale, smooth(-n.y, 0.3, 0.9) * 0.4); };
  rig.add(head, loft([st(0, 0, -0.05, 0.19, 0.22), st(0, 0.17 * neckLength, 0.2, 0.16, 0.19), st(0, 0.4 * neckLength, 0.47, roe ? 0.085 : 0.105, 0.12)], { radial: 14, steps: 6, color: back, belly: pale, tint: neckTint }), coat);
  const skull = new THREE.Group(); skull.position.set(0, 0.4 * neckLength, 0.47); skull.rotation.x = 0.68; head.add(skull);
  head.userData.skull = skull; head.userData.skullRest = 0.68;
  const face: Tint = (t, n, out) => {
    blend(out, pale, smooth(t, 0.62, 0.95) * 0.7 + smooth(-n.y, 0.2, 0.8) * 0.4);
    blend(out, nose, smooth(t, 0.93, 1) * 0.9);
    if (roe) blend(out, color('#cfc6b6'), smooth(t, 0.5, 0.8) * 0.4);
  };
  rig.add(skull, loft([st(0, 0.02, -0.1, 0.07, 0.085), st(0, 0.015, 0.02, 0.083, 0.098), st(0, -0.005, 0.15, 0.06, 0.075), st(0, -0.03, 0.29, 0.048, 0.056), st(0, -0.042, 0.37, 0.047, 0.05)], { radial: 14, steps: 6, capStart: 0.9, capEnd: 0.45, color: back, belly: pale, tint: face }), coat);
  rig.ellipsoid(skull, [0, -0.04, 0.4], [0.043, 0.032, 0.03], solid('#1a1513', 0.3));
  jawPivot(rig, skull, 0, -0.06, 0.02, [st(0, -0.012, 0.03, 0.04, 0.022), st(0, -0.02, 0.15, 0.032, 0.02), st(0, -0.026, 0.27, 0.025, 0.015)], coat, roe ? '#cfc6b6' : '#c8b898', 0.45);
  for (const side of [-1, 1]) {
    rig.eye(skull, side * 0.077, 0.045, 0.045, 0.02);
    const earSize = roe ? 1.35 : 1;
    const earTint: Tint = (t, n, out) => { blend(out, color(roe ? '#d8c4a6' : '#c8ae8a'), smooth(n.z, 0.1, 0.9) * 0.7); blend(out, color('#2a211b'), smooth(t, 0.8, 1) * 0.7); };
    earLoft(rig, skull, [side * 0.07, 0.07, -0.07], side, [
      st(side * 0.07, 0.07, -0.07, 0.022, 0.012), st(side * 0.13 * earSize, 0.115 * earSize, -0.085, 0.05 * earSize, 0.011), st(side * 0.2 * earSize, 0.17 * earSize, -0.09, 0.046 * earSize, 0.009), st(side * 0.255 * earSize, 0.2 * earSize, -0.09, 0.006, 0.006),
    ], { side: [0, 0, 1], radial: 10, steps: 5, color: back, belly: back, tint: earTint }, coat);
  }
  if (!roe) {
    const antlers = new THREE.Group(); antlers.rotation.x = -0.68; skull.add(antlers);
    for (const side of [-1, 1]) {
      const beam: V3[] = [[0.05, 0.105, 0.03], [0.11, 0.26, -0.03], [0.2, 0.46, -0.11], [0.26, 0.69, -0.14], [0.22, 0.9, -0.09], [0.15, 1.04, 0.02]];
      const tint: Tint = (t, n, out) => { blend(out, color('#5c4a36'), smooth(t, 0.2, 0) * 0.85); blend(out, color('#cdb995'), smooth(t, 0.7, 1) * 0.7); out.multiplyScalar(0.8); };
      tube(rig, antlers, beam.map(([x, y, z]) => [x * side, y, z]), [0.042, 0.034, 0.03, 0.026, 0.018, 0.006], bone(), tint);
      const tines: { from: V3; path: V3[]; radius: number }[] = [
        { from: [0.07, 0.17, 0.01], radius: 0.015, path: [[0.075, 0.17, 0.01], [0.1, 0.25, 0.14], [0.1, 0.38, 0.25]] },
        { from: [0.1, 0.3, -0.03], radius: 0.014, path: [[0.12, 0.3, -0.04], [0.17, 0.42, 0.1], [0.17, 0.56, 0.2]] },
        { from: [0.22, 0.52, -0.1], radius: 0.013, path: [[0.22, 0.52, -0.1], [0.3, 0.66, -0.0], [0.3, 0.82, 0.08]] },
        { from: [0.26, 0.69, -0.14], radius: 0.012, path: [[0.26, 0.69, -0.14], [0.35, 0.82, -0.2], [0.4, 0.97, -0.16]] },
        { from: [0.22, 0.9, -0.09], radius: 0.01, path: [[0.22, 0.9, -0.09], [0.28, 1.0, -0.02], [0.3, 1.12, 0.05]] },
      ];
      for (const tine of tines) tube(rig, antlers, tine.path.map(([x, y, z]) => [x * side, y, z]), [tine.radius * 1.35, tine.radius, 0.004], bone(), tint);
    }
  }

  const hoofMaterial = solid('#251f1b', 0.42);
  for (const side of [-1, 1]) {
    const front = limb(rig, side * 0.15, 0.98, 0.36, [[0, 0, 0, 0.1], [0, -0.2, -0.015, 0.075], [0, -0.42, 0.0, 0.05], [0, -0.5, 0.012, 0.048], [0, -0.74, 0.005, 0.033], [0, -0.86, 0.025, 0.038], [0, -0.92, 0.05, 0.032]], side < 0 ? 0 : Math.PI, coat, { color: roe ? '#8f6a47' : '#7a5a40', belly: roe ? '#6b5440' : '#5c4533', tint: legTint });
    hoof(rig, front, 0, -0.915, 0.05, 0.036, hoofMaterial);
    const hind = limb(rig, side * 0.15, 0.98, -0.46, [[0, 0, 0, 0.1], [0, -0.21, 0.09, 0.08], [0, -0.42, 0.03, 0.062], [0, -0.56, -0.1, 0.048], [0, -0.78, -0.04, 0.033], [0, -0.87, -0.015, 0.038], [0, -0.92, 0.015, 0.032]], side < 0 ? Math.PI : 0, coat, { color: roe ? '#8f6a47' : '#7a5a40', belly: roe ? '#6b5440' : '#5c4533', tint: legTint });
    hoof(rig, hind, 0, -0.915, 0.015, 0.036, hoofMaterial);
  }
  rig.ellipsoid(animal, [0, 1.17, -0.8], roe ? [0.03, 0.03, 0.03] : [0.05, 0.075, 0.04], solid(roe ? '#d8c7a6' : '#6e5237', 0.9));
}
