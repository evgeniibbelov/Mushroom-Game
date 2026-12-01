import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { randomGenerator } from './models';

const { lerp, clamp, smoothstep } = THREE.MathUtils;

type Curls = [number, number, number];

interface FingerSpec {
  x: number; y: number; splay: number;
  lengths: Curls; radius: number;
  relaxed: Curls;
}

const fingerSpecs: FingerSpec[] = [
  { x: 0.0315, y: 0.097, splay: -0.07, lengths: [0.043, 0.025, 0.021], radius: 0.0096, relaxed: [0.20, 0.34, 0.20] },
  { x: 0.0105, y: 0.100, splay: -0.01, lengths: [0.047, 0.029, 0.022], radius: 0.0099, relaxed: [0.26, 0.40, 0.22] },
  { x: -0.0105, y: 0.096, splay: 0.04, lengths: [0.043, 0.027, 0.021], radius: 0.0093, relaxed: [0.34, 0.46, 0.24] },
  { x: -0.0315, y: 0.088, splay: 0.13, lengths: [0.034, 0.019, 0.018], radius: 0.0079, relaxed: [0.42, 0.50, 0.26] },
];

function texture(size: number, srgb: boolean, draw: (context: CanvasRenderingContext2D, size: number) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d')!, size);
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  if (srgb) map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function createSkinMaterial(): THREE.MeshStandardMaterial {
  const random = randomGenerator(77);
  const color = texture(256, true, (context, size) => {
    context.fillStyle = '#d9a98a';
    context.fillRect(0, 0, size, size);
    for (let index = 0; index < 900; index++) {
      const warm = random() < 0.55;
      context.fillStyle = warm ? `rgba(196,112,92,${0.025 + random() * 0.05})` : `rgba(150,102,70,${0.02 + random() * 0.04})`;
      context.beginPath();
      context.arc(random() * size, random() * size, 3 + random() * 14, 0, Math.PI * 2);
      context.fill();
    }
    for (let index = 0; index < 2600; index++) {
      context.fillStyle = `rgba(112,70,48,${0.05 + random() * 0.1})`;
      context.fillRect(random() * size, random() * size, 1, 1);
    }
    for (let index = 0; index < 420; index++) {
      context.strokeStyle = `rgba(130,86,62,${0.04 + random() * 0.07})`;
      context.lineWidth = 0.6;
      context.beginPath();
      const x = random() * size, y = random() * size, angle = random() * Math.PI;
      context.moveTo(x, y);
      context.lineTo(x + Math.cos(angle) * (4 + random() * 9), y + Math.sin(angle) * (4 + random() * 9));
      context.stroke();
    }
  });
  const bump = texture(256, false, (context, size) => {
    context.fillStyle = '#808080';
    context.fillRect(0, 0, size, size);
    for (let index = 0; index < 4200; index++) {
      const shade = Math.floor(90 + random() * 80);
      context.fillStyle = `rgb(${shade},${shade},${shade})`;
      context.fillRect(random() * size, random() * size, 1 + random(), 1 + random());
    }
    for (let index = 0; index < 160; index++) {
      context.strokeStyle = 'rgba(40,40,40,0.35)';
      context.lineWidth = 0.7;
      context.beginPath();
      const x = random() * size, y = random() * size, angle = random() * Math.PI;
      context.moveTo(x, y);
      context.quadraticCurveTo(x + Math.cos(angle) * 6, y + Math.sin(angle) * 6, x + Math.cos(angle) * 14, y + Math.sin(angle) * 14);
      context.stroke();
    }
  });
  return new THREE.MeshPhysicalMaterial({
    map: color, bumpMap: bump, bumpScale: 1.1, roughness: 0.58,
    sheen: 0.6, sheenColor: new THREE.Color('#ffc2ab'), sheenRoughness: 0.45,
    emissive: new THREE.Color('#5a2214'), emissiveIntensity: 0.22,
  });
}

function createFabricMaterial(side: THREE.Side, color: string): THREE.MeshStandardMaterial {
  const random = randomGenerator(31);
  const weave = texture(128, false, (context, size) => {
    context.fillStyle = '#7a7a7a';
    context.fillRect(0, 0, size, size);
    for (let line = 0; line < size; line += 4) {
      context.fillStyle = `rgba(210,210,210,${0.45 + random() * 0.2})`;
      context.fillRect(line, 0, 2, size);
      context.fillStyle = `rgba(40,40,40,${0.35 + random() * 0.2})`;
      context.fillRect(0, line, size, 2);
    }
  });
  return new THREE.MeshStandardMaterial({ color, roughness: 0.96, bumpMap: weave, bumpScale: 0.8, side });
}

// Lathe capsule along +Y whose bottom cap is centred on the joint origin, so neighbouring segments overlap smoothly.
function limbGeometry(bottom: number, top: number, length: number, flatten: number): THREE.BufferGeometry {
  const profile: THREE.Vector2[] = [];
  const steps = 7;
  for (let index = 0; index <= steps; index++) {
    const angle = -Math.PI / 2 + (index / steps) * (Math.PI / 2);
    profile.push(new THREE.Vector2(Math.max(0.00005, bottom * Math.cos(angle)), bottom * Math.sin(angle)));
  }
  for (let index = 1; index <= steps; index++) {
    const angle = (index / steps) * (Math.PI / 2);
    profile.push(new THREE.Vector2(Math.max(0.00005, top * Math.cos(angle)), length + top * Math.sin(angle)));
  }
  const geometry = new THREE.LatheGeometry(profile, 24);
  geometry.scale(1, 1, flatten);
  tileUv(geometry, Math.max(bottom, top));
  return geometry;
}

// Lathe/cylinder UVs span 0..1 around and along the shape; rescale them so the skin and fabric textures keep a constant physical size.
function tileUv(geometry: THREE.BufferGeometry, radius: number, tile = 0.03): void {
  const uv = geometry.getAttribute('uv');
  geometry.computeBoundingBox();
  const length = geometry.boundingBox!.max.y - geometry.boundingBox!.min.y;
  const across = Math.max(1, Math.round(Math.PI * 2 * radius / tile));
  for (let index = 0; index < uv.count; index++) uv.setXY(index, uv.getX(index) * across, uv.getY(index) * length / tile);
}

function palmGeometry(): THREE.BufferGeometry {
  const sphere = new THREE.SphereGeometry(1, 56, 36);
  sphere.deleteAttribute('uv');
  sphere.deleteAttribute('normal');
  const geometry = mergeVertices(sphere);
  const position = geometry.getAttribute('position');
  const squash = (value: number, exponent: number) => Math.sign(value) * Math.pow(Math.abs(value), exponent);
  for (let index = 0; index < position.count; index++) {
    const nx = squash(position.getX(index), 0.72), ny = squash(position.getY(index), 0.8), nz = position.getZ(index);
    const along = (ny + 1) / 2;
    const halfWidth = lerp(0.029, 0.0445, smoothstep(along, 0, 0.85));
    const halfThickness = lerp(0.0185, 0.0125, along);
    // The back of the hand arches slightly more than the palm.
    const z = nz < 0 ? nz * halfThickness * 1.08 : nz * halfThickness * 0.82;
    const arch = -0.0035 * (1 - nx * nx) * (1 - Math.abs(ny));
    position.setXYZ(index, nx * halfWidth, 0.049 + ny * 0.0525, z + arch);
  }
  const uv = new Float32Array(position.count * 2);
  for (let index = 0; index < position.count; index++) {
    uv[index * 2] = position.getX(index) * 34;
    uv[index * 2 + 1] = position.getY(index) * 34;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  return geometry;
}

function ellipsoid(material: THREE.Material, position: number[], scale: number[], rotation: number[] = [0, 0, 0]): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), material);
  mesh.position.set(position[0], position[1], position[2]);
  mesh.scale.set(scale[0], scale[1], scale[2]);
  mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
  return mesh;
}

interface Digit {
  base: THREE.Group;
  joints: THREE.Group[];
  lengths: number[];
}

export class HandRig {
  readonly group = new THREE.Group();
  private readonly skeleton = new THREE.Group();
  private readonly skin = createSkinMaterial();
  private readonly nail = new THREE.MeshStandardMaterial({ color: '#e9c0b2', roughness: 0.32, metalness: 0.02 });
  private readonly fingers: Digit[] = [];
  private readonly thumb: Digit;
  private radius = 0.02;
  // Drawn slightly larger than life so the fingers read clearly at first-person distance.
  private readonly size = 1.2;
  private closedCurls: Curls[] = [];
  private grip = 0;

  constructor() {
    const palm = new THREE.Mesh(palmGeometry(), this.skin);
    this.skeleton.add(palm);
    this.skeleton.add(ellipsoid(this.skin, [0.027, 0.03, 0.009], [0.021, 0.031, 0.0125], [0.1, 0, -0.35]));
    this.skeleton.add(ellipsoid(this.skin, [-0.027, 0.04, 0.007], [0.0135, 0.036, 0.0095], [0, 0, 0.12]));
    this.skeleton.add(ellipsoid(this.skin, [0.002, 0.07, 0.004], [0.026, 0.02, 0.011]));
    for (const [index, spec] of fingerSpecs.entries()) this.fingers.push(this.buildFinger(spec, index));
    this.thumb = this.buildThumb();
    this.buildForearm();
    this.group.add(this.skeleton);
    this.group.scale.setScalar(this.size);
    this.setStemRadius(0.02);
  }

  private buildSegment(parent: THREE.Object3D, bottom: number, top: number, length: number, flatten: number, last: boolean): void {
    parent.add(new THREE.Mesh(limbGeometry(bottom, top, length, flatten), this.skin));
    if (last) {
      const nail = ellipsoid(this.nail, [0, length * 0.55, -top * flatten * 0.93], [top * 0.64, length * 0.36, 0.0014]);
      parent.add(nail);
    }
  }

  private addCreases(joint: THREE.Object3D, radius: number, flatten: number): void {
    joint.add(ellipsoid(this.skin, [0, 0.0015, -radius * flatten * 0.32], [radius * 1.04, radius * 1.05, radius * flatten * 0.92]));
  }

  private buildFinger(spec: FingerSpec, index: number): Digit {
    const flatten = 0.9;
    const root = new THREE.Group();
    root.position.set(spec.x, spec.y, 0.0015);
    const [first, second, third] = spec.lengths;
    const r = spec.radius;
    this.buildSegment(root, r * 1.02, r * 0.9, first, flatten, false);
    root.add(ellipsoid(this.skin, [0, 0.002, -r * 0.35], [r * 1.05, r * 1.05, r * 0.85]));
    const middle = new THREE.Group();
    middle.position.y = first;
    root.add(middle);
    this.buildSegment(middle, r * 0.9, r * 0.82, second, flatten, false);
    this.addCreases(middle, r * 0.9, flatten);
    const tip = new THREE.Group();
    tip.position.y = second;
    middle.add(tip);
    this.buildSegment(tip, r * 0.82, r * 0.72, third, flatten, true);
    this.addCreases(tip, r * 0.82, flatten);
    this.skeleton.add(root);
    return { base: root, joints: [root, middle, tip], lengths: [...spec.lengths] };
  }

  private buildThumb(): Digit {
    const base = new THREE.Group();
    base.position.set(0.029, 0.014, 0.004);
    const roll = new THREE.Group();
    base.add(roll);
    const flatten = 0.92;
    this.buildSegment(roll, 0.0128, 0.0112, 0.045, flatten, false);
    const proximal = new THREE.Group();
    proximal.position.y = 0.045;
    roll.add(proximal);
    this.buildSegment(proximal, 0.0112, 0.0104, 0.033, flatten, false);
    this.addCreases(proximal, 0.0112, flatten);
    const distal = new THREE.Group();
    distal.position.y = 0.033;
    proximal.add(distal);
    this.buildSegment(distal, 0.0104, 0.0088, 0.026, flatten, true);
    this.addCreases(distal, 0.0104, flatten);
    this.skeleton.add(base);
    return { base, joints: [roll, proximal, distal], lengths: [0.045, 0.033, 0.026] };
  }

  private buildForearm(): void {
    const forearm = new THREE.CylinderGeometry(0.0285, 0.043, 0.5, 40, 24, true);
    forearm.translate(0, -0.25, 0);
    const position = forearm.getAttribute('position');
    for (let index = 0; index < position.count; index++) {
      const y = position.getY(index);
      const swell = 1 + 0.07 * Math.sin(clamp(-y / 0.25, 0, 1) * Math.PI);
      position.setX(index, position.getX(index) * swell);
      position.setZ(index, position.getZ(index) * swell * 0.7);
    }
    forearm.computeVertexNormals();
    tileUv(forearm, 0.035);
    this.skeleton.add(new THREE.Mesh(forearm, this.skin));

    const sleeveGeometry = (radiusTop: number, radiusBottom: number) => {
      const geometry = new THREE.CylinderGeometry(radiusTop, radiusTop + (radiusBottom - radiusTop) * (2.4 / 0.46), 2.4, 72, 80, true);
      geometry.translate(0, -1.31, 0);
      const points = geometry.getAttribute('position');
      for (let index = 0; index < points.count; index++) {
        const x = points.getX(index), y = points.getY(index), z = points.getZ(index);
        const angle = Math.atan2(z, x);
        const nearCuff = clamp(1 - (-y - 0.11) / 0.25, 0, 1);
        const fold = 1 + nearCuff * (0.07 * Math.sin(angle * 6 + y * 22) + 0.05 * Math.sin(angle * 3 - y * 9)) + 0.03 * Math.sin(angle * 5 + y * 7);
        points.setXYZ(index, x * fold, y, z * fold * 0.88);
      }
      geometry.computeVertexNormals();
      tileUv(geometry, 0.055, 0.06);
      return geometry;
    };
    this.skeleton.add(new THREE.Mesh(sleeveGeometry(0.0445, 0.056), createFabricMaterial(THREE.FrontSide, '#5d6c4f')));
    this.skeleton.add(new THREE.Mesh(sleeveGeometry(0.0438, 0.0555), createFabricMaterial(THREE.BackSide, '#2e3727')));
    const hem = new THREE.Mesh(new THREE.TorusGeometry(0.0445, 0.0036, 10, 56), createFabricMaterial(THREE.FrontSide, '#566548'));
    hem.rotation.x = Math.PI / 2;
    hem.scale.set(1, 1, 0.88);
    hem.position.y = -0.112;
    this.skeleton.add(hem);
  }

  // Stem radius controls how far the fingers wrap and where the palm sits against the stem.
  setStemRadius(worldRadius: number): void {
    const radius = worldRadius / this.size;
    this.radius = radius;
    const center = radius + 0.0072;
    this.closedCurls = this.fingers.map(finger => {
      const [first, second, third] = finger.lengths;
      return [
        clamp(first / (2 * center) + 0.22, 0.5, 1.7),
        clamp((first + second) / (2 * center), 0.5, 1.9),
        clamp((second + third) / (2 * center), 0.4, 1.7),
      ] as Curls;
    });
    // Right hand in a handshake pose: fingers point away from the viewer, palm faces left, thumb up.
    const basis = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0));
    this.skeleton.quaternion.setFromRotationMatrix(basis);
    const stemY = 0.085, stemZ = center + 0.006;
    this.skeleton.position.set(stemZ, -0.03, stemY);
    this.setGrip(this.grip);
  }

  setGrip(amount: number): void {
    this.grip = amount;
    for (const [index, finger] of this.fingers.entries()) {
      const spec = fingerSpecs[index];
      const local = clamp((amount - index * 0.05) / 0.85, 0, 1);
      const closed = this.closedCurls[index];
      const eased = smoothstep(local, 0, 1);
      finger.joints[0].rotation.set(lerp(spec.relaxed[0], closed[0], eased), 0, lerp(spec.splay, spec.splay * 0.15, eased));
      finger.joints[1].rotation.x = lerp(spec.relaxed[1], closed[1], eased);
      finger.joints[2].rotation.x = lerp(spec.relaxed[2], closed[2], smoothstep(local, 0.1, 1));
    }
    const eased = smoothstep(amount, 0, 1);
    const [roll, proximal, distal] = this.thumb.joints;
    const wrap = clamp(0.045 / (this.radius + 0.01), 0.7, 2.2);
    this.thumb.base.rotation.set(lerp(0.35, 0.95, eased), 0, lerp(-0.85, -0.5, eased));
    roll.rotation.y = lerp(-0.2, -0.75, eased);
    proximal.rotation.x = lerp(0.18, 0.35 * wrap, eased);
    distal.rotation.x = lerp(0.12, 0.3 * wrap, eased);
  }
}
