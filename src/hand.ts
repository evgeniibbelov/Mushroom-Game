import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { randomGenerator } from './models';

import type { Collider } from './stem';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';

const { lerp, clamp, smoothstep } = THREE.MathUtils;

interface ModelFinger { spec: FingerSpec; chain: THREE.Bone[]; rest: number[]; restQuat: THREE.Quaternion[] }
interface ModelHand { handBone: THREE.Bone; handRest: THREE.Quaternion; mesh: THREE.SkinnedMesh; root: THREE.Object3D; groups: Record<string, number[]>; fingers: ModelFinger[]; thumb: THREE.Bone[]; thumbRest: THREE.Quaternion[]; thumbClosed: THREE.Quaternion[]; scale: number }

type Curls = [number, number, number];

interface FingerSpec {
  x: number; y: number; z?: number; splay: number;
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

/** Offsets (m) from the wrist-to-knuckle midpoint to the hollow of the palm, along the fingers and away from the thumb. */
const PALM_ALONG = 0.008, PALM_ACROSS = 0.04;

export class HandRig {
  readonly group = new THREE.Group();
  private readonly skeleton = new THREE.Group();
  private readonly skin = createSkinMaterial();
  private readonly nail = new THREE.MeshStandardMaterial({ color: '#e9c0b2', roughness: 0.32, metalness: 0.02 });
  private readonly fingers: Digit[] = [];
  private readonly thumb: Digit;
  private radius = 0.02;
  private axisY = 0.085;
  private axisZ = 0.02;
  // Drawn slightly larger than life so the fingers read clearly at first-person distance.
  private readonly size = 1.2;
  private closedCurls: Curls[] = [];
  private grip = 0;
  private specs: FingerSpec[] = fingerSpecs;
  // Where the skeleton origin sits along the stem axis; keeps the finger band centred on the grip point.
  private shiftY = -0.03;
  private bandCenter = 0;
  private model: ModelHand | null = null;
  private collider: Collider | null = null;
  readonly pivot = new THREE.Group();
  readonly view = new THREE.Euler();
  private mounted: THREE.Object3D | null = null;
  private readonly anchor = new THREE.Vector3();
  private wristParent = new THREE.Quaternion();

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
    this.group.add(this.pivot);
    this.group.scale.setScalar(this.size);
    this.setStem([0.024, 0.024, 0.024, 0.024]);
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
    for (const sleeve of [new THREE.Mesh(sleeveGeometry(0.0445, 0.056), createFabricMaterial(THREE.FrontSide, '#5d6c4f')), new THREE.Mesh(sleeveGeometry(0.0438, 0.0555), createFabricMaterial(THREE.BackSide, '#2e3727'))]) {
      sleeve.userData.keep = true;
      this.skeleton.add(sleeve);
    }
    const hem = new THREE.Mesh(new THREE.TorusGeometry(0.0445, 0.0036, 10, 56), createFabricMaterial(THREE.FrontSide, '#566548'));
    hem.rotation.x = Math.PI / 2;
    hem.scale.set(1, 1, 0.88);
    hem.position.y = -0.112;
    hem.userData.keep = true;
    this.skeleton.add(hem);
  }

  // Distance along the stem axis (in the hand's parent units) of each finger from the hand centre.
  get fingerOffsets(): number[] { return this.specs.map(spec => (spec.x - this.bandCenter) * this.size); }
  get handSize(): number { return this.size; }
  // Position along the stem axis (rig units) where the hand centre sits.
  get gripCenter(): number { return -0.03; }

  // Radii are the stem thickness (parent units) under each finger and the thumb. Every finger closes until its tip
  // touches the stem surface, so thin and thick stems are both gripped snugly.
  setStem(radii: number[], thumbRadius = radii[0]): void {
    const mean = radii.reduce((sum, value) => sum + value, 0) / radii.length / this.size;
    this.radius = thumbRadius / this.size;
    const center = mean + 0.0072;
    this.axisY = 0.085;
    this.axisZ = center + 0.006;
    this.closedCurls = this.specs.map(spec => {
      const index = this.specs.indexOf(spec);
      const [first, second, third] = spec.lengths;
      const local = radii[index] / this.size + 0.0072;
      const pattern: Curls = [first / (2 * local) + 0.22, (first + second) / (2 * local), (second + third) / (2 * local)];
      const target = radii[index] / this.size + spec.radius * 0.9;
      let best = 1;
      for (let k = 0.3; k <= 2.2; k += 0.01) {
        const curls = pattern.map(value => value * k) as Curls;
        if (this.tipDistance(spec, curls) <= target) { best = k; break; }
        best = k;
      }
      return [clamp(pattern[0] * best, 0.2, 2.0), clamp(pattern[1] * best, 0.2, 2.2), clamp(pattern[2] * best, 0.2, 1.9)] as Curls;
    });
    // Right hand in a handshake pose: fingers point away from the viewer, palm faces left, thumb up.
    const basis = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0));
    this.skeleton.quaternion.setFromRotationMatrix(basis);
    const stemY = this.axisY, stemZ = this.axisZ;
    this.skeleton.position.set(stemZ, this.shiftY, stemY);
    if (this.model) this.fitModel(radii, thumbRadius);
    this.updatePivot();
    this.setGrip(this.grip);
  }

  // Gap between each fingertip surface and the stem surface at full grip (0 = touching, negative = sunk in).
  tipGaps(radii: number[]): number[] {
    return this.specs.map((spec, index) => this.tipDistance(spec, this.closedCurls[index]) - radii[index] / this.size - spec.radius * 0.9);
  }

  // Replace the procedural hand with the scanned CC0 hand mesh (Blender Studio Human Base Meshes). The sleeve stays.
  useModel(source: THREE.Object3D): void {
    const clone = cloneSkeleton(source);
    const bones = new Map<string, THREE.Bone>();
    clone.traverse(object => { if ((object as THREE.Bone).isBone) bones.set(object.name, object as THREE.Bone); });
    clone.traverse(object => {
      const mesh = object as THREE.SkinnedMesh;
      if (!mesh.isSkinnedMesh) return;
      mesh.material = this.skin;
      mesh.frustumCulled = false;
    });
    // The source is a left hand. Mirror its geometry, bones and bind matrices into a right hand (no negative scale).
    const flip = new THREE.Matrix4().makeScale(-1, 1, 1);
    clone.traverse(object => {
      if ((object as THREE.Bone).isBone) {
        object.position.x *= -1;
        object.quaternion.set(object.quaternion.x, -object.quaternion.y, -object.quaternion.z, object.quaternion.w);
      }
      const mesh = object as THREE.SkinnedMesh;
      if (!mesh.isSkinnedMesh) return;
      mesh.geometry = mesh.geometry.clone();
      const position = mesh.geometry.attributes.position, normal = mesh.geometry.attributes.normal;
      for (let index = 0; index < position.count; index++) {
        position.setX(index, -position.getX(index));
        if (normal) normal.setX(index, -normal.getX(index));
      }
      const triangles = mesh.geometry.index!;
      for (let index = 0; index < triangles.count; index += 3) {
        const second = triangles.getX(index + 1);
        triangles.setX(index + 1, triangles.getX(index + 2));
        triangles.setX(index + 2, second);
      }
      // The cloned skeleton shares its bind matrices with the source, so mirror private copies.
      mesh.skeleton.boneInverses = mesh.skeleton.boneInverses.map(inverse => inverse.clone().premultiply(flip).multiply(flip));
      mesh.bindMatrix.premultiply(flip).multiply(flip);
      mesh.bindMatrixInverse.copy(mesh.bindMatrix).invert();
    });
    // 1 unit of the source is about 27 cm; put the wrist on the sleeve's axis.
    const scale = 0.273;
    const holder = new THREE.Group();
    holder.scale.setScalar(scale);
    holder.add(clone);
    this.skeleton.add(holder);
    clone.updateMatrixWorld(true);
    const wrist = clone.worldToLocal(bones.get('hand')!.getWorldPosition(new THREE.Vector3()));
    clone.position.set(-wrist.x, -wrist.y, -wrist.z);
    for (const child of this.skeleton.children) {
      if (child === holder) continue;
      if (!child.userData.keep) { child.visible = false; continue; }
      // The scanned forearm is wider than the procedural one and sits slightly off the skeleton axis; fit the sleeve to it.
      child.scale.x *= 1.55;
      child.scale.z *= 1.55;
      child.position.x = -0.011;
      child.position.z = -0.011;
    }
    this.group.updateMatrixWorld(true);

    const local = (bone: THREE.Bone) => this.skeleton.worldToLocal(bone.getWorldPosition(new THREE.Vector3()));
    const direction = (bone: THREE.Bone) => {
      const axis = new THREE.Vector3(0, 1, 0).applyQuaternion(bone.getWorldQuaternion(new THREE.Quaternion()));
      return axis.transformDirection(new THREE.Matrix4().copy(this.skeleton.matrixWorld).invert()); // into skeleton frame
    };
    const fingers = ['index', 'middle', 'ring', 'pinky'].map((name, index) => {
      const chain = [1, 2, 3].map(number => bones.get(`${name}_0${number}`)!);
      const points = chain.map(local);
      const first = points[0].distanceTo(points[1]), second = points[1].distanceTo(points[2]);
      const spec: FingerSpec = {
        ...fingerSpecs[index], x: points[0].x, y: points[0].y, z: points[0].z,
        lengths: [first, second, second * 0.85],
      };
      const rest = chain.map(bone => { const axis = direction(bone); return Math.atan2(axis.z, axis.y); });
      return { spec, chain, rest, restQuat: chain.map(bone => bone.quaternion.clone()) };
    });
    const thumbChain = ['thumb_01', 'thumb_02', 'thumb_03'].map(name => bones.get(name)!);
    let skinned!: THREE.SkinnedMesh;
    clone.traverse(object => { if ((object as THREE.SkinnedMesh).isSkinnedMesh) skinned = object as THREE.SkinnedMesh; });
    const groups: Record<string, number[]> = { hand: [], index: [], middle: [], ring: [], pinky: [], thumb: [], tips: [], thumbTip: [] };
    const skinIndex = skinned.geometry.attributes.skinIndex, skinWeight = skinned.geometry.attributes.skinWeight;
    for (let vertex = 0; vertex < skinIndex.count; vertex++) {
      let strongest = 0;
      for (let slot = 1; slot < 4; slot++) if (skinWeight.getComponent(vertex, slot) > skinWeight.getComponent(vertex, strongest)) strongest = slot;
      const name = skinned.skeleton.bones[skinIndex.getComponent(vertex, strongest)].name;
      const group = name.split('_')[0];
      if (group in groups) groups[group].push(vertex);
      if (name.endsWith('_03') && group !== 'thumb') groups.tips.push(vertex);
      if (name === 'thumb_03') groups.thumbTip.push(vertex);
    }
    this.model = { handBone: bones.get('hand')!, handRest: bones.get('hand')!.quaternion.clone(), mesh: skinned, root: clone, groups, fingers, thumb: thumbChain, thumbRest: thumbChain.map(bone => bone.quaternion.clone()), thumbClosed: thumbChain.map(bone => bone.quaternion.clone()), scale };
    this.specs = fingers.map(finger => finger.spec);
    // Centre the finger band on the grip point.
    this.bandCenter = fingers.reduce((sum, finger) => sum + finger.spec.x, 0) / fingers.length;
    this.shiftY = -0.03 - this.bandCenter;
    this.setStem(this.specs.map(() => this.radius * this.size));
  }

  private poseFinger(finger: ModelFinger, curls: Curls): void {
    const axis = new THREE.Vector3(1, 0, 0);
    // Curl angles are absolute (from straight ahead); convert to each bone's rotation relative to its rest pose.
    let previousRest = 0;
    for (const [joint, bone] of finger.chain.entries()) {
      const delta = curls[joint] - (finger.rest[joint] - previousRest);
      bone.quaternion.copy(finger.restQuat[joint]).multiply(new THREE.Quaternion().setFromAxisAngle(axis, delta));
      previousRest = finger.rest[joint];
    }
  }

  private poseModel(amount: number): void {
    const model = this.model!;
    for (const [index, finger] of model.fingers.entries()) {
      const spec = finger.spec;
      const local = clamp((amount - index * 0.05) / 0.85, 0, 1);
      const closed = this.closedCurls[index];
      const eased = smoothstep(local, 0, 1);
      this.poseFinger(finger, [
        lerp(spec.relaxed[0], closed[0], eased),
        lerp(spec.relaxed[1], closed[1], eased),
        lerp(spec.relaxed[2], closed[2], smoothstep(local, 0.1, 1)),
      ]);
    }
    const eased = smoothstep(amount, 0, 1);
    for (const [joint, bone] of model.thumb.entries()) bone.quaternion.copy(model.thumbRest[joint]).slerp(model.thumbClosed[joint], eased);
  }

  // Smallest signed distance (negative = inside the stem) from the skinned vertices in a group to the stem surface.
  // Real outline of the held mushroom (stem and cap); when set, the scanned hand backs off from all of it.
  setCollider(collider: Collider | null): void { this.collider = collider; }

  private stemClearance(group: number[], radiusAt: (x: number) => number): number {
    const model = this.model!;
    this.group.updateMatrixWorld(true);
    model.mesh.skeleton.update();
    const toSkeleton = new THREE.Matrix4().copy(this.skeleton.matrixWorld).invert().multiply(model.mesh.matrixWorld);
    this.collider?.prepare();
    const vertex = new THREE.Vector3(), world = new THREE.Vector3();
    let min = Infinity;
    for (const index of group) {
      model.mesh.getVertexPosition(index, vertex).applyMatrix4(toSkeleton);
      let distance = Math.hypot(vertex.y - this.axisY, vertex.z - this.axisZ) - radiusAt(vertex.x);
      if (this.collider) distance = Math.min(distance, this.collider.distance(world.copy(vertex).applyMatrix4(this.skeleton.matrixWorld)));
      min = Math.min(min, distance);
    }
    return min;
  }

  // Fit the scanned hand to the stem using its real skinned surface: palm rests on the stem, each finger closes until its
  // tip touches (or the next step would push the skin into the stem), and the thumb presses on the opposite side.
  private fitModel(radii: number[], thumbRadius: number): void {
    const model = this.model!;
    const rig = radii.map(value => value / this.size);
    const xs = model.fingers.map(finger => finger.spec.x);
    const radiusAt = (x: number) => {
      if (x >= xs[0]) return rig[0];
      for (let index = 1; index < xs.length; index++) {
        if (x >= xs[index]) return lerp(rig[index], rig[index - 1], (x - xs[index]) / (xs[index - 1] - xs[index]));
      }
      return rig[rig.length - 1];
    };
    const touch = 0.0004;
    // Fingers straight out while measuring the palm; slide the stem axis until the palm just touches.
    for (const finger of model.fingers) this.poseFinger(finger, [0, 0, 0].map((_, joint) => finger.spec.relaxed[joint]) as Curls);
    const palm = model.groups.hand.filter(index => {
      const probe = new THREE.Vector3();
      model.mesh.getVertexPosition(index, probe);
      return this.skeleton.worldToLocal(probe.applyMatrix4(model.mesh.matrixWorld)).y > 0.02;
    });
    for (let round = 0; round < 8; round++) {
      this.skeleton.position.set(this.axisZ, this.shiftY, this.axisY);
      const clearance = this.stemClearance(palm, radiusAt);
      this.axisZ += touch - clearance;
    }
    this.skeleton.position.set(this.axisZ, this.shiftY, this.axisY);
    this.closedCurls = model.fingers.map((finger, index) => {
      const [first, second, third] = finger.spec.lengths;
      const local = rig[index] + 0.0072;
      const pattern: Curls = [first / (2 * local) + 0.22, (first + second) / (2 * local), (second + third) / (2 * local)];
      const tips = model.groups.tips.filter(vertex => model.mesh.skeleton.bones[model.mesh.geometry.attributes.skinIndex.getX(vertex)].name.startsWith(finger.chain[0].name.split('_')[0]));
      let best = 0.3;
      for (let k = 0.3; k <= 2.4; k += 0.02) {
        this.poseFinger(finger, pattern.map(value => value * k) as Curls);
        const clearance = this.stemClearance(model.groups[finger.chain[0].name.split('_')[0]], radiusAt);
        if (clearance < -touch) break;
        best = k;
        if (tips.length && this.stemClearance(tips, radiusAt) <= touch) break;
      }
      return pattern.map(value => value * best) as Curls;
    });
    this.solveThumb(thumbRadius / this.size, radiusAt);
  }

  // Search the thumb's joint angles so its tip presses on the stem opposite the fingers.
  private solveThumb(radius: number, radiusAt: (x: number) => number): void {
    const model = this.model!;
    const everyThird = (group: number[]) => group.filter((_, index) => index % 3 === 0);
    const xs = model.fingers.map(finger => finger.spec.x);
    const body = everyThird(model.groups.thumb), pad = everyThird(model.groups.thumbTip);
    const rotation = (x: number, y: number, z: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
    // Joint limits from a real thumb, as rotations from the model's rest pose (radians). The two outer joints only
    // hinge about their local x axis, where +x flexes towards the palm and -x bends the phalanx backwards: a thumb's
    // MCP joint flexes up to ~50° and its IP joint up to ~75°, and neither bends back more than a few degrees.
    // The base (CMC) joint swings both ways but barely twists about the thumb's own axis (y).
    const low = [-0.7, -0.35, -0.8, -0.05, -0.05], high = [1.1, 0.35, 0.9, 0.75, 1.3];
    const limit = (values: number[]) => values.map((value, index) => clamp(value, low[index], high[index]));
    // Base roll/swing/twist, then the two bending joints.
    const apply = (values: number[]) => {
      const [a, b, c, d, e] = values;
      model.thumb[0].quaternion.copy(model.thumbRest[0]).multiply(rotation(a, b, c));
      model.thumb[1].quaternion.copy(model.thumbRest[1]).multiply(rotation(d, 0, 0));
      model.thumb[2].quaternion.copy(model.thumbRest[2]).multiply(rotation(e, 0, 0));
    };
    const cost = (values: number[]) => {
      apply(values);
      const whole = this.stemClearance(body, radiusAt), tip = this.stemClearance(pad, radiusAt);
      // The pad must press on the stem; no part of the thumb may sink in; stay beside the finger band, not above it.
      const sink = Math.max(0, -whole - 0.0004);
      const reach = Math.max(0, tip - 0.0004);
      const position = pad.length ? this.thumbPadPosition(model) : new THREE.Vector3();
      const behind = Math.max(0, position.z - this.axisZ);
      // A natural grip lays the thumb across the stem, towards the fingertips, not along it like a second finger.
      const along = this.thumbAlong(model, 2) ** 2 + 0.6 * this.thumbAlong(model, 1) ** 2;
      // A gripping thumb curls gently and evenly: both outer joints a little flexed, the tip joint a bit more, and
      // the base barely twisted. This keeps the solver off poses that touch the stem but look broken.
      const [, twist, , mcp, ip] = values;
      const natural = (mcp - 0.35) ** 2 + (ip - 0.45) ** 2 + 0.6 * (ip - mcp * 1.2) ** 2 + 2 * twist * twist;
      return along * 1.2e-2 + reach * reach * 12 + sink * sink * 300 + (position.x - (xs[0] + xs[1]) / 2) ** 2 * 0.6 + behind * behind * 2 + values.reduce((sum, value) => sum + value * value, 0) * 2e-5 + natural * 6e-4;
    };
    let winner = [0, 0, 0, 0, 0], winnerCost = Infinity;
    const seeds = [[0, 0, 0, 0.35, 0.45], [0.6, 0, -0.5, 0.5, 0.4], [0.9, 0.3, -0.3, 0.8, 0.6], [0.3, -0.3, -0.8, 0.4, 0.2], [1.1, 0, 0, 0.3, 0.9], [0.5, 0.3, -0.7, 0.7, 0.5], [1.0, -0.3, -0.6, 0.6, 0.3], [-0.4, 0.2, -0.4, 0.7, 0.7], [0.8, 0.3, 0.3, 0.2, 0.2]].map(limit);
    for (const seed of seeds) {
      const angles = [...seed];
      let step = 0.35, best = cost(angles);
      for (let round = 0; round < 26; round++) {
        for (let index = 0; index < angles.length; index++) {
          for (const sign of [1, -1]) {
            const trial = [...angles];
            trial[index] = clamp(trial[index] + sign * step, low[index], high[index]);
            const value = cost(trial);
            if (value < best) { best = value; angles.splice(0, angles.length, ...trial); }
          }
        }
        step *= 0.86;
      }
      if (best < winnerCost) { winnerCost = best; winner = angles; }
    }
    apply(winner);
    model.thumbClosed = model.thumb.map(bone => bone.quaternion.clone());
  }

  // Component of a thumb bone's direction along the stem axis (the skeleton's x axis), -1..1.
  private thumbAlong(model: ModelHand, joint: number): number {
    this.group.updateMatrixWorld(true);
    const direction = new THREE.Vector3(0, 1, 0).applyQuaternion(model.thumb[joint].getWorldQuaternion(new THREE.Quaternion()));
    return direction.applyQuaternion(this.skeleton.getWorldQuaternion(new THREE.Quaternion()).invert()).x;
  }

  // Centre of the thumb pad in the skeleton frame.
  private thumbPadPosition(model: ModelHand): THREE.Vector3 {
    this.group.updateMatrixWorld(true);
    const bone = model.thumb[2];
    const along = new THREE.Vector3(0, 1, 0).applyQuaternion(bone.getWorldQuaternion(new THREE.Quaternion())).multiplyScalar(0.04 * model.scale);
    return this.skeleton.worldToLocal(bone.getWorldPosition(new THREE.Vector3()).add(along));
  }

  // The held object hangs from a pivot at the wrist, so it turns with the hand while the forearm turns less.
  /** The palm's frame in world space from the skeleton: its middle, the direction of the fingers, across, and the normal pointing out of the palm (the side the fingers curl towards). */
  palmFrame(): { origin: THREE.Vector3; along: THREE.Vector3; across: THREE.Vector3; normal: THREE.Vector3 } {
    const model = this.model!;
    this.group.updateMatrixWorld(true);
    const at = (bone: THREE.Object3D) => bone.getWorldPosition(new THREE.Vector3());
    const wrist = at(model.handBone), knuckles = new THREE.Vector3(), tips = new THREE.Vector3();
    for (const finger of model.fingers) { knuckles.add(at(finger.chain[0])); tips.add(at(finger.chain[finger.chain.length - 1])); }
    knuckles.divideScalar(model.fingers.length); tips.divideScalar(model.fingers.length);
    const along = new THREE.Vector3().subVectors(knuckles, wrist).normalize();
    const side = new THREE.Vector3().subVectors(at(model.fingers[0].chain[0]), at(model.fingers[model.fingers.length - 1].chain[0])).normalize();
    const normal = new THREE.Vector3().crossVectors(along, side).normalize();
    if (normal.dot(new THREE.Vector3().subVectors(tips, knuckles)) < 0) normal.negate();
    const across = new THREE.Vector3().crossVectors(normal, along).normalize();
    // The thumb's side of the palm: nudge the centre away from it so the heap sits in the hollow, not on the thumb's root.
    const thumb = at(model.thumb[0]).sub(wrist);
    const origin = new THREE.Vector3().lerpVectors(wrist, knuckles, 0.68).addScaledVector(along, PALM_ALONG).addScaledVector(across, thumb.dot(across) > 0 ? -PALM_ACROSS : PALM_ACROSS);
    return { origin, along, across, normal };
  }

  /** Skin vertices of the posed hand in world space (flat xyz list), for resting objects on its surface. */
  skinPoints(): Float32Array {
    const model = this.model;
    if (!model) return new Float32Array(0);
    this.group.updateMatrixWorld(true);
    model.mesh.skeleton.update();
    const count = model.mesh.geometry.attributes.position.count, points = new Float32Array(count * 3), vertex = new THREE.Vector3();
    for (let index = 0; index < count; index++) {
      model.mesh.getVertexPosition(index, vertex).applyMatrix4(model.mesh.matrixWorld);
      points[index * 3] = vertex.x; points[index * 3 + 1] = vertex.y; points[index * 3 + 2] = vertex.z;
    }
    return points;
  }

  mount(display: THREE.Object3D, anchor: THREE.Vector3): void {
    this.mounted = display;
    this.anchor.copy(anchor);
    this.pivot.add(display);
    display.position.copy(anchor).sub(this.pivot.position);
  }

  private updatePivot(): void {
    this.skeleton.updateMatrix();
    this.pivot.position.set(0, 0, 0).applyMatrix4(this.skeleton.matrix);
    this.mounted?.position.copy(this.anchor).sub(this.pivot.position);
    if (!this.model) return;
    // Orientation of the forearm bone in the rig's frame; the wrist bends relative to it.
    this.group.updateMatrixWorld(true);
    const parent = this.model.handBone.parent!;
    const relative = new THREE.Matrix4().copy(this.group.matrixWorld).invert().multiply(parent.matrixWorld);
    this.wristParent.setFromRotationMatrix(new THREE.Matrix4().extractRotation(relative));
  }

  // Turn the hand and mushroom by the total rotation (x, y, z): the arm turns by a share of it and the wrist bends by the
  // rest, pivoting at the wrist, so the sleeve and forearm never swing round like a rigid block.
  setView(pose: THREE.Object3D, x: number, y: number, z = 0, armShare = 0.5): void {
    this.group.updateMatrix();
    this.view.set(x, y, z);
    const total = new THREE.Quaternion().setFromEuler(this.view);
    if (!this.model) { pose.quaternion.copy(total); pose.position.set(0, 0, 0); return; }
    const arm = new THREE.Quaternion().setFromEuler(new THREE.Euler(x * armShare, y * armShare, z * armShare));
    const wrist = arm.clone().invert().multiply(total);
    pose.quaternion.copy(arm);
    // Keep the grip point where a rigid turn about it would put it.
    const toPose = (point: THREE.Vector3) => point.clone().applyMatrix4(this.group.matrix);
    const center = toPose(new THREE.Vector3(0, this.gripCenter, 0)), wristPoint = toPose(this.pivot.position);
    const placed = wristPoint.clone().add(center.clone().sub(wristPoint).applyQuaternion(wrist)).applyQuaternion(arm);
    pose.position.copy(center.applyQuaternion(total)).sub(placed);
    // The same wrist turn in the rig's own frame drives the pivot (mushroom) and the hand bone (skin and fingers).
    const rig = this.group.quaternion;
    const local = rig.clone().invert().multiply(wrist).multiply(rig);
    this.pivot.quaternion.copy(local);
    const parent = this.wristParent;
    this.model.handBone.quaternion.copy(parent).invert().multiply(local).multiply(parent).multiply(this.model.handRest);
  }

  // Distance from the stem axis to the fingertip for the given curls, in the finger's bending plane.
  private tipDistance(spec: FingerSpec, curls: Curls): number {
    let y = spec.y, z = spec.z ?? 0.0015, angle = 0;
    for (const [index, length] of spec.lengths.entries()) {
      angle += curls[index];
      y += Math.cos(angle) * length;
      z += Math.sin(angle) * length;
    }
    return Math.hypot(y - this.axisY, z - this.axisZ);
  }

  setGrip(amount: number): void {
    this.grip = amount;
    if (this.model) { this.poseModel(amount); return; }
    for (const [index, finger] of this.fingers.entries()) {
      const spec = this.specs[index];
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
