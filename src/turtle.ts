import * as THREE from 'three';
import { stoneTint } from './stones';
import { loft, st } from './animal-models';
import type { WaterField } from './fish';
import type { AnimalInstance } from './wildlife';

/** A European pond turtle (Emys orbicularis): dark shell with fine yellow radiating speckles, spotted olive skin. One metre long in model space, facing +z. */
const shellColor = '#2a261a', plastronColor = '#bba96b', skinColor = '#363a27', spotColor = '#d8c764';
let shared: { shell: THREE.Group } | undefined;

function shellTexture(): THREE.CanvasTexture | undefined {
  if (typeof document === 'undefined') return undefined;
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 256;
  const context = canvas.getContext('2d')!;
  context.fillStyle = shellColor; context.fillRect(0, 0, 512, 256);
  let state = 4177; const random = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
  // Scute seams: growth rings plus radial divisions, with warm tint in each scute centre.
  const rowEdges = [0, 0.3, 0.64, 1];
  for (let row = 0; row < 3; row++) {
    const cells = row === 0 ? 5 : 8;
    for (let cell = 0; cell < cells; cell++) {
      const x0 = cell / cells * 512, x1 = (cell + 1) / cells * 512, y0 = rowEdges[row] * 256, y1 = rowEdges[row + 1] * 256;
      const gradient = context.createRadialGradient((x0 + x1) / 2, (y0 + y1) / 2, 2, (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) * 0.7);
      gradient.addColorStop(0, 'rgba(96,82,48,0.55)'); gradient.addColorStop(1, 'rgba(20,18,12,0)');
      context.fillStyle = gradient; context.fillRect(x0, y0, x1 - x0, y1 - y0);
      context.strokeStyle = 'rgba(12,11,8,0.9)'; context.lineWidth = 3; context.strokeRect(x0, y0, x1 - x0, y1 - y0);
      // Fine yellow lines fan out from every scute centre.
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      for (let spoke = 0; spoke < 26; spoke++) {
        const angle = random() * Math.PI * 2, from = 3 + random() * 6, to = from + 8 + random() * 20;
        context.strokeStyle = `rgba(214,196,96,${0.35 + random() * 0.4})`; context.lineWidth = 1 + random() * 1.2;
        context.beginPath(); context.moveTo(cx + Math.cos(angle) * from * 1.6, cy + Math.sin(angle) * from * 0.8); context.lineTo(cx + Math.cos(angle) * to * 1.6, cy + Math.sin(angle) * to * 0.8); context.stroke();
      }
    }
  }
  for (let index = 0; index < 500; index++) { context.fillStyle = `rgba(222,204,104,${random() * 0.5})`; context.fillRect(random() * 512, random() * 256, 1.5, 1.5); }
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.wrapS = THREE.RepeatWrapping; texture.anisotropy = 4;
  return texture;
}

function buildTemplate(): THREE.Group {
  const turtle = new THREE.Group(); turtle.name = 'European pond turtle';
  const shellMaterial = new THREE.MeshStandardMaterial({ map: shellTexture(), color: '#ffffff', roughness: 0.35, metalness: 0.04 });
  const plastronMaterial = new THREE.MeshStandardMaterial({ color: plastronColor, roughness: 0.6 });
  const skin = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.6 });
  const body = new THREE.Group(); body.name = 'body'; turtle.add(body);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 36, 18, 0, Math.PI * 2, 0, Math.PI / 2), shellMaterial);
  dome.scale.set(0.34, 0.25, 0.5); dome.position.y = 0.035;
  // Reshape the dome: flatter on top, steeper at the rim and slightly pointed at the tail.
  const positions = dome.geometry.getAttribute('position');
  for (let index = 0; index < positions.count; index++) {
    const x = positions.getX(index), y = positions.getY(index), z = positions.getZ(index);
    positions.setXYZ(index, x * (1 + 0.04 * Math.max(0, -z)), Math.pow(y, 0.8), z * (1 + (z < 0 ? -0.04 : 0.02)));
  }
  dome.geometry.computeVertexNormals();
  const plastron = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), plastronMaterial);
  plastron.scale.set(0.3, 0.045, 0.44); plastron.position.y = 0.035;
  body.add(dome, plastron);
  const head = new THREE.Group(); head.name = 'head'; head.position.set(0, 0.1, 0.42); body.add(head);
  const spots: (t: number, n: THREE.Vector3, out: THREE.Color) => void = (t, n, out) => {
    const dotted = Math.sin(t * 70 + n.x * 5) * Math.sin(n.y * 14 + t * 33) > 0.72 && t > 0.2;
    if (dotted) out.lerp(new THREE.Color(spotColor), 0.8);
    out.lerp(new THREE.Color('#9a9660'), Math.max(0, -n.y) * 0.5);
  };
  head.add(new THREE.Mesh(loft([st(0, 0, 0, 0.05, 0.045), st(0, 0, 0.08, 0.052, 0.046), st(0, 0, 0.16, 0.042, 0.038), st(0, 0, 0.215, 0.026, 0.024)], { radial: 14, steps: 5, capEnd: 0.7, color: skinColor, belly: '#8e8a58', tint: spots }), skin));
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), new THREE.MeshStandardMaterial({ color: '#e0a73a', roughness: 0.25 }));
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0095, 8, 6), new THREE.MeshStandardMaterial({ color: '#050504', roughness: 0.1 }));
    pupil.position.x = side * 0.008; pupil.position.z = 0.004; eye.add(pupil); eye.position.set(side * 0.04, 0.016, 0.14); head.add(eye);
  }
  const flipper = (name: string, x: number, z: number, side: number, size: number) => {
    const pivot = new THREE.Group(); pivot.name = name; pivot.position.set(side * 0.27, 0.035, z); pivot.userData.side = side;
    const geometry = new THREE.SphereGeometry(1, 14, 10); geometry.computeVertexNormals();
    const paint = new Float32Array(geometry.getAttribute('position').count * 3);
    for (let index = 0; index < paint.length; index += 3) { paint[index] = 0.21; paint[index + 1] = 0.23; paint[index + 2] = 0.15; }
    geometry.setAttribute('color', new THREE.BufferAttribute(paint, 3));
    const mesh = new THREE.Mesh(geometry, skin); mesh.scale.set(size, 0.026, size * 0.5); mesh.position.x = side * size * 0.8; pivot.add(mesh); body.add(pivot);
  };
  flipper('legFL', 0, 0.2, 1, 0.12); flipper('legFR', 0, 0.2, -1, 0.12);
  flipper('legBL', 0, -0.27, 1, 0.1); flipper('legBR', 0, -0.27, -1, 0.1);
  const tail = new THREE.Group(); tail.name = 'tail'; tail.position.set(0, 0.04, -0.46); body.add(tail);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.24, 8), new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.6 }));
  cone.rotation.x = -Math.PI / 2; cone.position.z = -0.1; tail.add(cone);
  return turtle;
}

export function createTurtle(): THREE.Group {
  shared ??= { shell: buildTemplate() };
  return shared.shell.clone();
}

// --- Pond furniture -------------------------------------------------------------------------------------------------

export interface Perch { x: number; z: number; y: number; heading: number; entry: { x: number; z: number }; owner?: Turtle; name: string }
export interface Obstacle { x: number; z: number; radius: number; x2?: number; z2?: number }
export interface LogShape { curve: THREE.CatmullRomCurve3; radiusAt(t: number): number; branches: { curve: THREE.CatmullRomCurve3; radius: number }[] }
export interface Stone { x: number; z: number; y: number; radius: number; spin: number; bed: number }
export interface PondProps { logs: LogShape[]; stones: Stone[]; perches: Perch[]; obstacles: Obstacle[]; log: LogShape; stone: Stone }

/** Where the pond furniture sits, as fractions of the pond's half-axes from its centre (kept out of the shallows). */
const logSpecs = [
  { fx: 0.2, fz: -0.2, angle: 0.5, bow: 1, length: 1 }, { fx: -0.4, fz: -0.3, angle: 2.5, bow: -1, length: 0.8 }, { fx: 0.38, fz: 0.34, angle: -0.35, bow: 1, length: 0.9 },
];
const stoneSpecs = [
  { fx: -0.22, fz: 0.16, radius: 0.8, spin: 0.7 }, { fx: 0.04, fz: 0.46, radius: 0.6, spin: 2 }, { fx: -0.52, fz: -0.06, radius: 0.9, spin: 1.2 }, { fx: 0.1, fz: -0.5, radius: 0.55, spin: 0.2 },
];

/** A weathered, bowed trunk with a fork: sunk at both ends, arched a little in the middle, with a snag and a side branch. */
function planLog(field: WaterField, level: number, spec: typeof logSpecs[number]): LogShape {
  const { pond } = field, angle = spec.angle, cx = pond.x + spec.fx * pond.rx, cz = pond.z + spec.fz * pond.rz;
  const at = (u: number, v: number, h: number) => new THREE.Vector3(cx + Math.cos(angle) * u * spec.length - Math.sin(angle) * v * spec.bow, level + 0.02 + h, cz + Math.sin(angle) * u * spec.length + Math.cos(angle) * v * spec.bow);
  const curve = new THREE.CatmullRomCurve3([at(-2.1, -0.25, -0.14), at(-1.3, 0.2, 0.0), at(-0.4, 0.55, 0.08), at(0.5, 0.5, 0.1), at(1.35, 0.1, 0.02), at(2.0, -0.45, -0.1)], false, 'centripetal');
  const radiusAt = (t: number) => 0.3 - 0.13 * t + Math.exp(-(((t - 0.2) / 0.08) ** 2)) * 0.045 + Math.exp(-(((t - 0.62) / 0.06) ** 2)) * 0.03;
  const branch = (t: number, out: [number, number, number][], radius: number) => {
    const root = curve.getPointAt(t), tangent = curve.getTangentAt(t), side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
    return { radius, curve: new THREE.CatmullRomCurve3(out.map(([along, sideways, up], index) => root.clone().addScaledVector(tangent, along).addScaledVector(side, sideways).add(new THREE.Vector3(0, up + (index ? 0.1 : 0), 0))), false, 'centripetal') };
  };
  return {
    curve, radiusAt,
    branches: [
      branch(0.3, [[0, 0, 0.05], [0.12, -0.12, 0.35], [0.05, -0.3, 0.68], [-0.08, -0.4, 0.95]], 0.075),
      branch(0.66, [[0, 0, 0.05], [0.25, 0.2, 0.14], [0.5, 0.45, 0.2]], 0.045),
    ],
  };
}

export function planPondProps(field: WaterField): PondProps {
  const { pond } = field, level = field.surface(pond.x, pond.z) ?? 0;
  const logs = logSpecs.map(spec => planLog(field, level, spec));
  const stones: Stone[] = stoneSpecs.map(spec => ({ x: pond.x + spec.fx * pond.rx, z: pond.z + spec.fz * pond.rz, y: level - 0.14 * spec.radius / 0.8, radius: spec.radius, spin: spec.spin, bed: field.ground(pond.x + spec.fx * pond.rx, pond.z + spec.fz * pond.rz) }));
  const perches: Perch[] = [];
  // Spots sit on clear stretches of trunk, well away from where the branches leave it (at 0.3 and 0.66).
  logs.forEach((log, logIndex) => [0.46, 0.88].forEach((t, index) => {
    const point = log.curve.getPointAt(t), tangent = log.curve.getTangentAt(t), radius = log.radiusAt(t);
    let side = (index + logIndex) % 2 ? -1 : 1;
    const entryAt = (sign: number) => ({ x: point.x - tangent.z * sign * (radius + 0.55), z: point.z + tangent.x * sign * (radius + 0.55) });
    if ((field.surface(entryAt(side).x, entryAt(side).z) ?? 0) - field.ground(entryAt(side).x, entryAt(side).z) < 0.4) side = -side;
    perches.push({ name: `log-${logIndex}-${index}`, x: point.x, z: point.z, y: point.y + radius * 0.9, heading: Math.atan2(tangent.x, tangent.z) + (index ? Math.PI : 0), entry: entryAt(side) });
  }));
  stones.forEach((stone, stoneIndex) => {
    const offsets = stone.radius > 0.58 ? [[0.35, -0.15], [-0.37, 0.22]] : [[0.2, 0.1]];
    offsets.forEach(([ox, oz], index) => {
      const dx = ox * stone.radius, dz = oz * stone.radius, length = Math.hypot(dx, dz), x = stone.x + dx, z = stone.z + dz;
      perches.push({ name: `stone-${stoneIndex}-${index}`, x, z, y: level + 0.14 * stone.radius / 0.8, heading: Math.atan2(dx, dz) + 0.4, entry: { x: x + dx / length * (stone.radius * 0.5 + 0.7), z: z + dz / length * (stone.radius * 0.5 + 0.7) } });
    });
  });
  // Each bowed trunk is approximated by a chain of capsules.
  const obstacles: Obstacle[] = [], segments = 10;
  for (const log of logs) for (let step = 0; step < segments; step++) {
    const a = log.curve.getPointAt(step / segments), b = log.curve.getPointAt((step + 1) / segments);
    obstacles.push({ x: a.x, z: a.z, x2: b.x, z2: b.z, radius: log.radiusAt((step + 0.5) / segments) + 0.12 });
  }
  for (const stone of stones) obstacles.push({ x: stone.x, z: stone.z, radius: stone.radius * 0.95 });
  return { logs, stones, perches, obstacles, log: logs[0], stone: stones[0] };
}

export function createPondProps(props: PondProps): THREE.Group {
  const group = new THREE.Group(); group.name = 'Pond log and stone';
  let state = 91; const random = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
  const bark = document.createElement('canvas'); bark.width = 512; bark.height = 256;
  const context = bark.getContext('2d')!; context.fillStyle = '#4a3f33'; context.fillRect(0, 0, 512, 256);
  // Grain runs along the trunk (texture u): long dark furrows, pale weathered streaks, grey patches of dead bark and moss.
  for (let index = 0; index < 340; index++) {
    const x = random() * 512, y = random() * 256, length = 40 + random() * 180;
    context.strokeStyle = random() > 0.45 ? `rgba(22,18,13,${0.25 + random() * 0.45})` : `rgba(150,138,118,${0.08 + random() * 0.22})`; context.lineWidth = 1 + random() * 3.5;
    context.beginPath(); context.moveTo(x, y); context.quadraticCurveTo(x + length * 0.5, y + (random() - 0.5) * 6, x + length, y + (random() - 0.5) * 8); context.stroke();
  }
  for (let index = 0; index < 18; index++) {
    const x = random() * 512, y = random() * 256, radius = 14 + random() * 30, gradient = context.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, 'rgba(176,170,156,0.5)'); gradient.addColorStop(1, 'rgba(176,170,156,0)'); context.fillStyle = gradient; context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  for (let index = 0; index < 34; index++) {
    const x = random() * 512, y = random() * 256, radius = 12 + random() * 28, gradient = context.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, 'rgba(72,108,40,0.75)'); gradient.addColorStop(1, 'rgba(72,108,40,0)'); context.fillStyle = gradient; context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  const barkMap = new THREE.CanvasTexture(bark); barkMap.colorSpace = THREE.SRGBColorSpace; barkMap.wrapS = barkMap.wrapT = THREE.RepeatWrapping; barkMap.repeat.set(3, 2); barkMap.anisotropy = 4;
  const barkMaterial = new THREE.MeshStandardMaterial({ map: barkMap, color: '#d9d0c0', roughness: 1 });
  const wood = new THREE.MeshStandardMaterial({ color: '#9a8466', roughness: 0.95 });

  /** A tube along `curve` whose girth changes along its length and is roughened with knots and ridges. */
  const limb = (curve: THREE.CatmullRomCurve3, radiusAt: (t: number) => number, segments: number, seed: number): THREE.Mesh => {
    const radial = 16, geometry = new THREE.TubeGeometry(curve, segments, 1, radial, false), position = geometry.getAttribute('position');
    for (let ring = 0; ring <= segments; ring++) {
      const t = ring / segments, centre = curve.getPointAt(t);
      for (let j = 0; j <= radial; j++) {
        const index = ring * (radial + 1) + j, angle = j / radial * Math.PI * 2;
        const rough = 1 + Math.sin(angle * 5 + t * 14 + seed) * 0.05 + Math.sin(angle * 2 - t * 9 + seed * 2) * 0.06 + Math.sin(angle * 11 + t * 40) * 0.015 + Math.sin(t * 17 + seed) * 0.04;
        position.setXYZ(index, centre.x + (position.getX(index) - centre.x) * radiusAt(t) * rough, centre.y + (position.getY(index) - centre.y) * radiusAt(t) * rough * 0.94, centre.z + (position.getZ(index) - centre.z) * radiusAt(t) * rough);
      }
    }
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, barkMaterial); mesh.castShadow = true; mesh.receiveShadow = true;
    for (const end of [0, 1]) {
      const cap = new THREE.Mesh(new THREE.CircleGeometry(radiusAt(end) * 0.95, 14), wood), tangent = curve.getTangentAt(end);
      cap.position.copy(curve.getPointAt(end)); cap.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tangent.clone().multiplyScalar(end ? 1 : -1)); mesh.add(cap);
    }
    return mesh;
  };
  props.logs.forEach((log, logIndex) => {
    group.add(limb(log.curve, log.radiusAt, 60, 1 + logIndex * 2.3));
    log.branches.forEach((branch, index) => group.add(limb(branch.curve, t => branch.radius * (1 - t * 0.55), 14, 3 + index + logIndex)));
  });

  for (const stone of props.stones) {
  const stone3 = new THREE.IcosahedronGeometry(stone.radius, 4), sp = stone3.getAttribute('position'), paint: number[] = [];
  const colour = new THREE.Color();
  for (let index = 0; index < sp.count; index++) {
    const x = sp.getX(index), y = sp.getY(index), z = sp.getZ(index);
    const rough = 1 + Math.sin(x * 5.3 + z * 2.1) * 0.06 + Math.sin(y * 7.7 - x * 3.3) * 0.045 + Math.sin(z * 11 + y * 4) * 0.025;
    // The underside reaches down to the pond bed, so the stone never hangs above it.
    const below = y < 0 ? Math.max(0.45 * stone.radius, stone.y - stone.bed + 0.05) / stone.radius : 0.45;
    sp.setXYZ(index, x * rough * 1.1, y * rough * (y < 0 ? below : 0.45), z * rough * 0.88);
    colour.copy(stoneTint(props.stones.indexOf(stone), 33.1)).offsetHSL(0, 0, Math.sin(x * 9 + z * 6) * 0.03 + (y > 0 ? 0.02 : -0.05)); if (y > 0.25 * stone.radius && Math.sin(x * 12 + z * 8) > 0.55) colour.lerp(new THREE.Color('#58703a'), 0.45);
    paint.push(colour.r, colour.g, colour.b);
  }
  stone3.setAttribute('color', new THREE.Float32BufferAttribute(paint, 3)); stone3.computeVertexNormals();
  const stoneMesh = new THREE.Mesh(stone3, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }));
  stoneMesh.position.set(stone.x, stone.y, stone.z); stoneMesh.rotation.y = stone.spin; stoneMesh.castShadow = true; stoneMesh.receiveShadow = true;
  group.add(stoneMesh);
  }
  return group;
}

// --- Calling ---------------------------------------------------------------------------------------------------------

/** Mirror wildlife.ts' animalCallInterval and animalCallDuration (a test keeps them equal; importing would be circular). */
export const callInterval = 2.35, callDuration = 2;
/** Head movement during a warning cry: each of the three calls nods in a different direction (up and down, side to side, then a wide circle). */
export function headNod(at: number | undefined, index: number, elapsed: number): { yaw: number; pitch: number; extend: number } {
  const none = { yaw: 0, pitch: 0, extend: 0 };
  if (at === undefined) return none;
  const t = elapsed - at;
  if (t < 0 || t >= callDuration) return none;
  const envelope = Math.sin(Math.PI * t / callDuration) ** 0.6;
  switch (index % 3) {
    case 0: return { yaw: 0, pitch: Math.sin(t * 7.5) * 0.5 * envelope, extend: envelope };
    case 1: return { yaw: Math.sin(t * 5.5) * 0.85 * envelope, pitch: -0.1 * envelope, extend: envelope };
    default: return { yaw: Math.sin(t * 4.2) * 0.65 * envelope, pitch: Math.cos(t * 4.2) * 0.45 * envelope, extend: envelope * 1.2 };
  }
}

// --- Tortoise ---------------------------------------------------------------------------------------------------------

/** Fine reptile scales for the head: rows of small rounded plates, olive with dark seams. */
function scaleTexture(): THREE.CanvasTexture | undefined {
  if (typeof document === 'undefined') return undefined;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#d8d4b8'; context.fillRect(0, 0, 256, 256);
  let state = 911; const random = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
  for (let row = 0; row < 24; row++) for (let column = 0; column < 24; column++) {
    const x = (column + (row % 2) * 0.5) * 256 / 24, y = row * 256 / 24, shade = 0.78 + random() * 0.22;
    const gradient = context.createRadialGradient(x, y, 0.5, x, y, 6.5);
    gradient.addColorStop(0, `rgba(${255 * shade | 0},${250 * shade | 0},${228 * shade | 0},1)`); gradient.addColorStop(0.75, `rgba(${200 * shade | 0},${196 * shade | 0},${170 * shade | 0},1)`); gradient.addColorStop(1, 'rgba(110,104,80,1)');
    context.fillStyle = gradient; context.beginPath(); context.ellipse(x, y, 5.6, 5.2, 0, 0, Math.PI * 2); context.fill();
  }
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.anisotropy = 4;
  return texture;
}

function tortoiseShellTexture(): THREE.CanvasTexture | undefined {
  if (typeof document === 'undefined') return undefined;
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 256;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#b79c4a'; context.fillRect(0, 0, 512, 256);
  let state = 2203; const random = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
  const rowEdges = [0, 0.3, 0.64, 1];
  for (let row = 0; row < 3; row++) {
    const cells = row === 0 ? 5 : 8;
    for (let cell = 0; cell < cells; cell++) {
      const x0 = cell / cells * 512, x1 = (cell + 1) / cells * 512, y0 = rowEdges[row] * 256, y1 = rowEdges[row + 1] * 256, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      const blotch = context.createRadialGradient(cx, cy, 2, cx, cy, (x1 - x0) * 0.55);
      blotch.addColorStop(0, 'rgba(24,20,10,0.92)'); blotch.addColorStop(0.55, 'rgba(40,32,14,0.55)'); blotch.addColorStop(1, 'rgba(60,50,20,0)');
      context.fillStyle = blotch; context.fillRect(x0, y0, x1 - x0, y1 - y0);
      context.strokeStyle = 'rgba(20,16,8,0.95)'; context.lineWidth = 4; context.strokeRect(x0, y0, x1 - x0, y1 - y0);
      for (let index = 0; index < 5; index++) { context.strokeStyle = `rgba(30,24,10,${0.25 + random() * 0.3})`; context.lineWidth = 1; context.strokeRect(x0 + (index + 1) * 5, y0 + (index + 1) * 4, x1 - x0 - (index + 1) * 10, y1 - y0 - (index + 1) * 8); }
    }
  }
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.wrapS = THREE.RepeatWrapping; texture.anisotropy = 4;
  return texture;
}

/** Hermann's tortoise, built in metres: about 0.32 m of shell on stout, scaly legs. Facing +z; `userData.legs` drives the crawl and `userData.tortoiseHead` the neck. */
export function createTortoise(): THREE.Group {
  const tortoise = new THREE.Group(); tortoise.name = 'Landschildkröte';
  const shellMaterial = new THREE.MeshStandardMaterial({ map: tortoiseShellTexture(), color: '#ffffff', roughness: 0.45 });
  const plastron = new THREE.MeshStandardMaterial({ color: '#cdb878', roughness: 0.7 });
  const skin = new THREE.MeshStandardMaterial({ color: '#7a6f46', roughness: 0.9 });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 36, 20, 0, Math.PI * 2, 0, Math.PI / 2), shellMaterial);
  dome.scale.set(0.135, 0.125, 0.17); dome.position.y = 0.075; dome.castShadow = true; dome.receiveShadow = true;
  const positions = dome.geometry.getAttribute('position');
  for (let index = 0; index < positions.count; index++) { const y = positions.getY(index); positions.setY(index, Math.pow(Math.max(0, y), 0.85)); }
  dome.geometry.computeVertexNormals();
  const under = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), plastron);
  under.scale.set(0.115, 0.03, 0.15); under.position.y = 0.078;
  tortoise.add(dome, under);
  const legs: { pivot: THREE.Group; phase: number }[] = [];
  const toe = new THREE.MeshStandardMaterial({ color: '#4a4332', roughness: 0.8 });
  for (const [x, z, phase] of [[0.1, 0.1, 0], [-0.1, 0.1, Math.PI], [0.1, -0.1, Math.PI], [-0.1, -0.1, 0]] as const) {
    const pivot = new THREE.Group(); pivot.position.set(x, 0.082, z); pivot.userData.restPosition = pivot.position.clone();
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.036, 0.075, 10), skin); upper.position.y = -0.035; upper.castShadow = true;
    const foot = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), skin); foot.scale.set(0.04, 0.016, 0.052); foot.position.set(Math.sign(x) * 0.005, -0.07, 0.016);
    pivot.add(upper, foot);
    for (const claw of [-1, 0, 1]) { const nail = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.02, 6), toe); nail.rotation.x = Math.PI / 2; nail.position.set(claw * 0.016 + Math.sign(x) * 0.005, -0.07, 0.068); pivot.add(nail); }
    tortoise.add(pivot); legs.push({ pivot, phase });
  }
  const head = new THREE.Group(); head.name = 'head'; head.position.set(0, 0.092, 0.15); tortoise.add(head);
  // A long neck of wrinkled skin runs into the shell; the head is a rounded wedge, broadest behind the eyes, ending in a hooked horny beak.
  const wrinkles = (t: number, n: THREE.Vector3, out: THREE.Color) => {
    if (t < 0.4) out.lerp(new THREE.Color('#4e482c'), (0.22 + 0.2 * Math.sin(t * 150 + n.x * 4)) * (1 - t / 0.4));
    if (n.y > 0.35 && t > 0.3) out.lerp(new THREE.Color('#9b9358'), 0.2 * Math.max(0, Math.sin(t * 90 + n.x * 9)));
    if (t > 0.55 && n.y < 0) out.lerp(new THREE.Color('#d2c88a'), Math.min(1, -n.y) * 0.5);
  };
  const headSkin = new THREE.MeshStandardMaterial({ color: '#ffffff', map: scaleTexture(), vertexColors: true, roughness: 0.85 });
  head.add(new THREE.Mesh(loft([st(0, -0.012, -0.075, 0.034, 0.031), st(0, -0.007, -0.035, 0.03, 0.028), st(0, -0.001, -0.005, 0.0285, 0.0265), st(0, 0.005, 0.025, 0.0305, 0.0285), st(0, 0.0065, 0.05, 0.0265, 0.0245), st(0, 0.003, 0.072, 0.019, 0.0185), st(0, -0.0015, 0.088, 0.0125, 0.0125)], { radial: 28, steps: 9, capEnd: 0.55, color: '#85804a', belly: '#c9bd80', tint: wrinkles, uvScale: 0.05 }), headSkin));
  const horn = new THREE.MeshStandardMaterial({ color: '#6b5b32', roughness: 0.4 });
  const upper = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), horn); upper.scale.set(0.0095, 0.0042, 0.0125); upper.position.set(0, -0.0012, 0.0925); head.add(upper);
  const hook = new THREE.Mesh(new THREE.ConeGeometry(0.0038, 0.0075, 8), horn); hook.position.set(0, -0.0065, 0.1015); hook.rotation.x = Math.PI - 0.25; head.add(hook);
  const lower = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 8), new THREE.MeshStandardMaterial({ color: '#8a7a48', roughness: 0.5 })); lower.scale.set(0.0075, 0.0028, 0.0095); lower.position.set(0, -0.0088, 0.088); head.add(lower);
  for (const side of [-1, 1]) {
    const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.0013, 6, 5), new THREE.MeshStandardMaterial({ color: '#1a150b', roughness: 0.8 })); nostril.position.set(side * 0.0035, 0.0016, 0.0985); head.add(nostril);
    // Eyes sit in a heavy-lidded ring of skin.
    const lid = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshStandardMaterial({ color: '#6f6a3c', roughness: 0.85 })); lid.scale.set(0.0058, 0.0072, 0.0072); lid.position.set(side * 0.0252, 0.0095, 0.049); head.add(lid);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0046, 12, 10), new THREE.MeshStandardMaterial({ color: '#0d0b07', roughness: 0.08, metalness: 0.1 })); eye.position.set(side * 0.0285, 0.0098, 0.0495); head.add(eye);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.0011, 6, 5), new THREE.MeshBasicMaterial({ color: '#f4f1e4' })); glint.position.set(side * 0.0316, 0.0121, 0.0512); head.add(glint);
  }
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.07, 8), skin); tail.rotation.x = -Math.PI / 2; tail.position.set(0, 0.08, -0.19); tortoise.add(tail);
  tortoise.userData.legs = legs; tortoise.userData.tortoiseHead = head;
  return tortoise;
}

/** Neck and head pose for a tortoise: extended when walking, drawn in when fleeing, nodding during cries. */
export function poseTortoiseHead(mesh: THREE.Group, elapsed: number, phase: number, options: { moving: boolean; fleeing: boolean; hidden: boolean }): void {
  const head = mesh.userData.tortoiseHead as THREE.Group, nod = headNod(mesh.userData.callAt as number | undefined, (mesh.userData.callIndex as number | undefined) ?? 0, elapsed);
  const retract = options.fleeing || options.hidden ? 0.75 : 0;
  const extension = 0.7 + (options.moving ? Math.sin(elapsed * 2.2 + phase) * 0.06 : Math.sin(elapsed * 0.6 + phase) * 0.04) + nod.extend * 0.35 - retract;
  head.position.set(0, 0.09 + nod.extend * 0.012, 0.11 + extension * 0.07);
  head.rotation.set(-0.08 - nod.extend * 0.2 + nod.pitch + retract * 0.2, nod.yaw + (options.moving ? Math.sin(elapsed * 0.45 + phase) * 0.12 : Math.sin(elapsed * 0.3 + phase) * 0.18), 0);
}

// --- Behaviour ------------------------------------------------------------------------------------------------------

type TurtleState = 'swim' | 'approach' | 'turn' | 'climb' | 'bask' | 'slide';
export interface Turtle {
  mesh: THREE.Group; animal: AnimalInstance; state: TurtleState; x: number; z: number; y: number; heading: number; pitch: number; speed: number;
  turn: number; phase: number; seed: number; timer: number; restAt: number; perch?: Perch; progress: number; from: { x: number; z: number; y: number };
  dive: number; diveUntil: number; wakeAt: number; head: number; index: number;
}
/** What the world supplies so turtles take part in the same warning and flight rules as the other animals. */
export interface TurtleHooks {
  /** Advances the animal's warning; true when a call is due now. */
  advance(animal: AnimalInstance, distance: number, delta: number): boolean;
  cry(animal: AnimalInstance, distance: number, first: boolean): void;
  flee(animal: AnimalInstance): void;
}

const turtleScale = 0.22;
const angleDifference = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const smooth = (t: number) => t * t * (3 - 2 * t);

export class TurtleLife {
  readonly turtles: Turtle[] = [];
  readonly props: PondProps;
  private elapsed = 0;
  private readonly field: WaterField;
  private readonly random: () => number;
  /** Called with x, z, size whenever a turtle disturbs the water. */
  disturb?: (x: number, z: number, size: number) => void;

  constructor(parent: THREE.Object3D, field: WaterField, random: () => number, count = 7) {
    this.field = field; this.random = random;
    this.props = planPondProps(field);
    for (let index = 0; index < count; index++) this.spawn(parent, index);
  }

  get animals(): AnimalInstance[] { return this.turtles.map(turtle => turtle.animal); }
  private waterY(x: number, z: number): number { return this.field.surface(x, z) ?? 0; }
  private depth(x: number, z: number): number { const surface = this.field.surface(x, z); return surface === undefined ? 0 : surface - this.field.ground(x, z); }
  private blocked(x: number, z: number): boolean {
    if (this.depth(x, z) < 0.22) return true;
    return this.props.obstacles.some(item => {
      if (item.x2 === undefined) return Math.hypot(x - item.x, z - item.z) < item.radius;
      const dx = item.x2 - item.x, dz = item.z2! - item.z, t = THREE.MathUtils.clamp(((x - item.x) * dx + (z - item.z) * dz) / (dx * dx + dz * dz), 0, 1);
      return Math.hypot(x - (item.x + dx * t), z - (item.z + dz * t)) < item.radius;
    });
  }

  private spawn(parent: THREE.Object3D, index: number): void {
    const mesh = createTurtle(); mesh.scale.setScalar(turtleScale * (0.9 + this.random() * 0.2)); mesh.rotation.order = 'YXZ'; parent.add(mesh);
    mesh.userData.animalKind = 'pond-turtle';
    const animal: AnimalInstance = { kind: 'pond-turtle', mesh, mood: 'idle', direction: new THREE.Vector3(0, 0, 1), phase: this.random() * 6, home: new THREE.Vector3() };
    const turtle: Turtle = {
      mesh, animal, state: 'swim', x: 0, z: 0, y: 0, heading: 0, pitch: 0, speed: 0.12, turn: 0, phase: this.random() * 6, seed: this.random() * 100,
      timer: 0, restAt: 0, progress: 0, from: { x: 0, z: 0, y: 0 }, dive: 0, diveUntil: 0, wakeAt: 0, head: 0.6, index,
    };
    this.turtles.push(turtle);
    this.settle(turtle);
  }

  /** Puts a turtle in its starting situation: the first sunning on the log, the others swimming. */
  private settle(turtle: Turtle): void {
    const { pond } = this.field;
    let x = pond.x, z = pond.z;
    for (let attempt = 0; attempt < 80; attempt++) {
      const angle = this.random() * Math.PI * 2, radius = Math.sqrt(this.random()) * 0.7;
      x = pond.x + Math.cos(angle) * pond.rx * radius; z = pond.z + Math.sin(angle) * pond.rz * radius;
      if (!this.blocked(x, z) && this.turtles.every(other => other === turtle || other.index > turtle.index || Math.hypot(other.x - x, other.z - z) > 2)) break;
    }
    Object.assign(turtle, { state: 'swim', x, z, y: this.waterY(x, z) - 0.05, heading: this.random() * Math.PI * 2, pitch: 0, speed: 0.12, turn: 0, perch: undefined, progress: 0, dive: 0, diveUntil: 0, head: 0.6, restAt: 10 + turtle.index * 9 + this.random() * 25 });
    Object.assign(turtle.animal, { mood: 'idle', warning: undefined });
    delete turtle.mesh.userData.callAt;
    if (turtle.index === 0) {
      const perch = this.props.perches[0]; perch.owner = turtle;
      Object.assign(turtle, { state: 'bask', perch, x: perch.x, z: perch.z, y: perch.y - 0.005, heading: perch.heading, timer: 40 + this.random() * 40 });
    }
    turtle.animal.home.set(turtle.x, turtle.y, turtle.z);
    this.pose(turtle);
  }

  reset(): void {
    for (const perch of this.props.perches) perch.owner = undefined;
    for (const turtle of this.turtles) this.settle(turtle);
  }

  update(delta: number, viewer: THREE.Vector3, hooks?: TurtleHooks): void {
    delta = Math.min(delta, 0.05); if (delta <= 0) return;
    this.elapsed += delta;
    for (const turtle of this.turtles) {
      const { animal } = turtle, distance = Math.hypot(viewer.x - turtle.x, viewer.z - turtle.z);
      if (hooks) {
        const warned = !!animal.warning, fled = animal.mood === 'fleeing';
        if (hooks.advance(animal, distance, delta)) {
          animal.mesh.userData.callAt = this.elapsed; animal.mesh.userData.callIndex = (animal.warning?.calls ?? 1) - 1;
          hooks.cry(animal, distance, !warned);
        }
        if (!fled && animal.mood === 'fleeing') hooks.flee(animal);
      }
      if (animal.warning) { turtle.speed = 0; turtle.phase += delta * 0.4; this.pose(turtle); continue; }
      const fleeing = animal.mood === 'fleeing';
      if (fleeing) this.takeFlight(turtle);
      switch (turtle.state) {
        case 'swim': case 'approach': this.swim(turtle, delta, fleeing ? viewer : undefined); break;
        case 'turn': this.alignOnEntry(turtle, delta); break;
        case 'climb': this.climb(turtle, delta, 1); break;
        case 'slide': this.climb(turtle, delta, -1); break;
        case 'bask': this.bask(turtle, delta); break;
      }
      this.pose(turtle);
    }
  }

  /** A frightened turtle gives up its plan: sunning turtles slip off, climbing ones back down, approaching ones turn to swim away. */
  private takeFlight(turtle: Turtle): void {
    if (turtle.state === 'bask') { const perch = turtle.perch!; turtle.state = 'slide'; turtle.from = { x: perch.entry.x, z: perch.entry.z, y: this.waterY(perch.entry.x, perch.entry.z) - 0.05 }; turtle.progress = 1; }
    else if (turtle.state === 'climb') turtle.state = 'slide';
    else if (turtle.state === 'approach' || turtle.state === 'turn') { if (turtle.perch) turtle.perch.owner = undefined; turtle.perch = undefined; turtle.state = 'swim'; }
  }

  private freePerch(turtle: Turtle): Perch | undefined {
    const free = this.props.perches.filter(perch => !perch.owner);
    free.sort((a, b) => Math.hypot(a.x - turtle.x, a.z - turtle.z) - Math.hypot(b.x - turtle.x, b.z - turtle.z));
    return free[0];
  }

  private swim(turtle: Turtle, delta: number, frightener?: THREE.Vector3): void {
    const t = this.elapsed + turtle.seed;
    if (turtle.state === 'swim' && !frightener && this.elapsed >= turtle.restAt) {
      const perch = this.freePerch(turtle);
      if (perch) { perch.owner = turtle; turtle.perch = perch; turtle.state = 'approach'; } else turtle.restAt = this.elapsed + 20;
    }
    let turn = (Math.sin(t * 0.21) * 0.6 + Math.sin(t * 0.37 + 1.3) * 0.4) * 0.35;
    let speed = 0.11 + 0.05 * Math.sin(t * 0.3);
    const ahead = (angle: number, far: number) => this.blocked(turtle.x + Math.sin(turtle.heading + angle) * far, turtle.z + Math.cos(turtle.heading + angle) * far);
    if (frightener) {
      // Swim off steadily, well below the surface.
      turn = -THREE.MathUtils.clamp(angleDifference(turtle.heading, Math.atan2(turtle.x - frightener.x, turtle.z - frightener.z)), -1, 1) * 1.4;
      speed = 0.3;
      // While fleeing it goes up and down as it likes: some stretches at the surface, some well below it.
      if (this.elapsed >= turtle.diveUntil) { turtle.dive = this.random() < 0.55 ? 1 : 0; turtle.diveUntil = this.elapsed + 2.5 + this.random() * 4; }
    }
    if (ahead(0, 0.55) || ahead(0, 1.0)) turn = (ahead(-0.7, 0.7) ? 1 : ahead(0.7, 0.7) ? -1 : (Math.sin(t) > 0 ? 1 : -1)) * 1.1;
    else if (ahead(-0.6, 0.6)) turn += 0.8; else if (ahead(0.6, 0.6)) turn -= 0.8;
    if (turtle.state === 'approach' && turtle.perch) {
      const { entry } = turtle.perch, dx = entry.x - turtle.x, dz = entry.z - turtle.z, distance = Math.hypot(dx, dz);
      turn = -THREE.MathUtils.clamp(angleDifference(turtle.heading, Math.atan2(dx, dz)), -1, 1) * 1.6;
      speed = Math.min(0.2, 0.06 + distance * 0.12);
      if (distance < 0.1) { turtle.state = 'turn'; turtle.timer = 0; return; }
      if (turtle.dive > 0) turtle.dive = Math.max(0, turtle.dive - delta * 0.3);
    } else if (!frightener && this.elapsed > turtle.diveUntil) {
      // Now and then drift down for a while, then come back up to breathe.
      turtle.dive = turtle.dive > 0.5 ? 0 : (Math.sin(t * 0.07) > 0.55 ? 1 : 0);
      turtle.diveUntil = this.elapsed + 8 + this.random() * 14;
    }
    turtle.turn += (turn - turtle.turn) * Math.min(1, delta * 2.5);
    turtle.heading += turtle.turn * delta;
    turtle.speed += (speed - turtle.speed) * Math.min(1, delta * 1.5);
    const nx = turtle.x + Math.sin(turtle.heading) * turtle.speed * delta, nz = turtle.z + Math.cos(turtle.heading) * turtle.speed * delta;
    if (turtle.state === 'approach' || !this.blocked(nx, nz)) { turtle.x = nx; turtle.z = nz; } else turtle.heading += delta * 1.5;
    const surface = this.waterY(turtle.x, turtle.z), ground = this.field.ground(turtle.x, turtle.z);
    const dive = turtle.dive * Math.min(0.4, Math.max(0, surface - ground - 0.25));
    const target = surface - 0.05 - dive + Math.sin(t * 0.9) * 0.008;
    turtle.pitch += (-(target - turtle.y) * 1.5 - turtle.pitch) * Math.min(1, delta * 2);
    turtle.y += (target - turtle.y) * Math.min(1, delta * 0.8);
    turtle.head += ((dive > 0.05 ? 0.1 : 0.7) - turtle.head) * Math.min(1, delta * 0.8);
    turtle.phase += delta * (1.2 + turtle.speed * 9);
    if (dive < 0.05 && this.elapsed >= turtle.wakeAt) { this.disturb?.(turtle.x - Math.sin(turtle.heading) * 0.1, turtle.z - Math.cos(turtle.heading) * 0.1, 0.45); turtle.wakeAt = this.elapsed + 1.8 + this.random(); }
  }

  /** At the entry point, pivot in place until facing the perch, then crawl up. */
  private alignOnEntry(turtle: Turtle, delta: number): void {
    const perch = turtle.perch!, wanted = Math.atan2(perch.x - turtle.x, perch.z - turtle.z), difference = angleDifference(wanted, turtle.heading);
    turtle.heading += Math.sign(difference) * Math.min(Math.abs(difference), delta * 1.2);
    turtle.phase += delta * 2.5; turtle.speed = 0;
    const target = this.waterY(turtle.x, turtle.z) - 0.05; turtle.y += (target - turtle.y) * Math.min(1, delta * 2); turtle.pitch *= 0.9;
    if (Math.abs(difference) < 0.12) { turtle.state = 'climb'; turtle.progress = 0; turtle.from = { x: turtle.x, z: turtle.z, y: turtle.y }; this.disturb?.(turtle.x, turtle.z, 0.6); }
  }

  private climb(turtle: Turtle, delta: number, direction: 1 | -1): void {
    const perch = turtle.perch!, duration = direction > 0 ? 6 : 2.2;
    turtle.progress = THREE.MathUtils.clamp(turtle.progress + direction * delta / duration, 0, 1);
    const k = smooth(turtle.progress), previous = { x: turtle.x, y: turtle.y };
    turtle.x = turtle.from.x + (perch.x - turtle.from.x) * k; turtle.z = turtle.from.z + (perch.z - turtle.from.z) * k;
    const lift = Math.max(0, (k - 0.35) / 0.65);
    turtle.y = turtle.from.y + (perch.y - 0.005 - turtle.from.y) * smooth(lift);
    turtle.heading += angleDifference(direction > 0 ? perch.heading : Math.atan2(turtle.from.x - perch.x, turtle.from.z - perch.z), turtle.heading) * Math.min(1, delta * (direction > 0 ? (k > 0.7 ? 1.2 : 0) : 3));
    turtle.pitch += ((direction > 0 ? 0.35 : 0.2) * Math.sin(Math.PI * Math.min(1, k * 1.3)) - turtle.pitch) * Math.min(1, delta * 3);
    turtle.speed = Math.hypot(turtle.x - previous.x, turtle.y - previous.y) / delta; turtle.phase += delta * 3.2 * (direction > 0 ? 1 : 2.4);
    turtle.head += (0.8 - turtle.head) * Math.min(1, delta);
    if (direction > 0 && turtle.progress >= 1) { turtle.state = 'bask'; turtle.timer = 45 + this.random() * 80; turtle.pitch = 0; }
    if (direction < 0 && turtle.progress <= 0) {
      this.disturb?.(turtle.x, turtle.z, 1.1);
      perch.owner = undefined; turtle.perch = undefined; turtle.state = 'swim'; turtle.restAt = this.elapsed + 50 + this.random() * 70; turtle.pitch = 0; turtle.dive = 0; turtle.diveUntil = this.elapsed + 6;
    }
  }

  private bask(turtle: Turtle, delta: number): void {
    const perch = turtle.perch!;
    turtle.timer -= delta; turtle.speed = 0; turtle.phase += delta * 0.5;
    turtle.head += (1 - turtle.head) * Math.min(1, delta * 0.6);
    if (turtle.timer <= 0) { turtle.state = 'slide'; turtle.from = { x: perch.entry.x, z: perch.entry.z, y: this.waterY(perch.entry.x, perch.entry.z) - 0.05 }; turtle.progress = 1; }
  }

  private pose(turtle: Turtle): void {
    const { mesh } = turtle, t = this.elapsed + turtle.seed;
    const nod = headNod(mesh.userData.callAt as number | undefined, (mesh.userData.callIndex as number | undefined) ?? 0, this.elapsed);
    mesh.position.set(turtle.x, turtle.y, turtle.z);
    mesh.rotation.set(-turtle.pitch, turtle.heading, Math.sin(t * 0.8) * (turtle.state === 'swim' ? 0.02 : 0) - turtle.turn * 0.08);
    const body = mesh.getObjectByName('body')!, head = mesh.getObjectByName('head')!, tail = mesh.getObjectByName('tail')!;
    const basking = turtle.state === 'bask', crawling = turtle.state === 'climb' || turtle.state === 'slide' || turtle.state === 'turn';
    body.position.y = basking ? 0.012 + Math.sin(t * 1.4) * 0.002 : 0;
    // Neck stretches forward and up when basking or at the surface, and draws in when diving; during a cry it nods about.
    const reach = Math.min(1.1, turtle.head + nod.extend * 0.4);
    head.position.set(0, 0.1 + reach * 0.04, 0.34 + reach * 0.12);
    head.rotation.x = -0.1 - turtle.head * 0.3 + (basking ? Math.sin(t * 0.37) * 0.05 : 0) + nod.pitch;
    head.rotation.y = (basking ? Math.sin(t * 0.23) * 0.55 + Math.sin(t * 0.61) * 0.2 : turtle.turn * 0.3) * (nod.extend ? 0 : 1) + nod.yaw;
    tail.rotation.y = Math.sin(t * 1.2) * 0.2;
    for (const name of ['legFL', 'legFR', 'legBL', 'legBR']) {
      const leg = body.getObjectByName(name)!, side = leg.userData.side as number, front = name.startsWith('legF');
      const alternate = (front ? 1 : -1) * side;
      if (basking) {
        leg.rotation.set(0, side * (front ? -0.35 : 0.85), -0.04 * side);
      } else if (crawling) {
        const cycle = Math.sin(turtle.phase * 2 + (alternate > 0 ? 0 : Math.PI));
        leg.rotation.set(0, side * (front ? -0.15 : 0.45) + side * cycle * 0.5, side * (0.15 + Math.max(0, cycle) * 0.35));
      } else {
        const cycle = Math.sin(turtle.phase + (alternate > 0 ? 0 : Math.PI));
        leg.rotation.set(0, side * ((front ? 0.1 : 0.55) + cycle * 0.6), side * (0.35 + Math.cos(turtle.phase + (alternate > 0 ? 0 : Math.PI)) * 0.25));
      }
    }
  }
}
