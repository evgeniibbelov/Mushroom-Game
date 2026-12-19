import * as THREE from 'three';

/**
 * Procedural models of the mountain's two animals: the argali (a huge wild sheep with spiral horns) and the Eurasian lynx.
 * Both are quadrupeds with two-bone legs posed by inverse kinematics, so the same code walks, crouches, gallops and swipes.
 * Local space: +z forward, +y up, the origin on the ground under the middle of the body.
 */
export interface LegRig {
  hip: THREE.Object3D; lower: THREE.Object3D; foot: THREE.Object3D;
  /** Upper and lower bone lengths. */
  a: number; b: number;
  front: boolean;
  /** +1 bends the joint forward, -1 backward. */
  bend: 1 | -1;
  origin: THREE.Vector3;
}
export interface Quadruped {
  root: THREE.Group; body: THREE.Object3D; neck: THREE.Object3D; head: THREE.Object3D; jaw: THREE.Object3D;
  ears: THREE.Object3D[]; tail: THREE.Object3D;
  /** Front left, front right, back left, back right. */
  legs: LegRig[];
  /** Height of the hips above the ground when standing. */
  stand: number;
  /** Where the head sits relative to the body for a standing animal. */
  headRest: THREE.Vector3;
  horns: THREE.Object3D[];
}

function generator(seed: number): () => number {
  let state = (seed * 2654435761) >>> 0 || 1;
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
}
const hasCanvas = () => typeof document !== 'undefined';

function canvasTexture(size: number, draw: (context: CanvasRenderingContext2D, size: number) => void, repeat = 1): THREE.CanvasTexture | undefined {
  if (!hasCanvas()) return undefined;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  const context = canvas.getContext('2d'); if (!context) return undefined;
  draw(context, size);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(repeat, repeat); texture.anisotropy = 4;
  return texture;
}

/** Grey fur strokes: a neutral map the vertex colours tint. */
function furMap(seed: number, strokes: number): THREE.CanvasTexture | undefined {
  return canvasTexture(256, (context, size) => {
    const random = generator(seed);
    context.fillStyle = '#e9e9e9'; context.fillRect(0, 0, size, size);
    for (let index = 0; index < strokes; index++) {
      const x = random() * size, y = random() * size, light = random() > 0.45;
      context.strokeStyle = light ? `rgba(255,255,255,${0.15 + random() * 0.4})` : `rgba(60,55,48,${0.1 + random() * 0.3})`;
      context.lineWidth = 0.6 + random() * 1.2; context.beginPath(); context.moveTo(x, y); context.lineTo(x + (random() - 0.5) * 3, y + 4 + random() * 9); context.stroke();
    }
  }, 2);
}

/** Lynx coat: pale base with scattered dark rosettes and spots; the vertex colours supply tan on the back and cream underneath. */
function lynxMap(seed: number): THREE.CanvasTexture | undefined {
  return canvasTexture(512, (context, size) => {
    const random = generator(seed);
    context.fillStyle = '#f2f2f2'; context.fillRect(0, 0, size, size);
    for (let index = 0; index < 900; index++) {
      const x = random() * size, y = random() * size, tone = random() > 0.5 ? 'rgba(90,70,48,' : 'rgba(255,255,255,';
      context.strokeStyle = `${tone}${0.1 + random() * 0.25})`; context.lineWidth = 0.6 + random(); context.beginPath(); context.moveTo(x, y); context.lineTo(x + (random() - 0.5) * 3, y + 3 + random() * 8); context.stroke();
    }
    for (let index = 0; index < 340; index++) {
      const x = random() * size, y = random() * size, r = 2.5 + random() * 6.5;
      context.fillStyle = `rgba(62,44,28,${0.45 + random() * 0.4})`;
      context.beginPath(); context.ellipse(x, y, r, r * (0.7 + random() * 0.5), random() * 3, 0, Math.PI * 2); context.fill();
      if (random() > 0.6) { context.fillStyle = 'rgba(242,230,205,0.5)'; context.beginPath(); context.arc(x, y, r * 0.4, 0, Math.PI * 2); context.fill(); }
    }
  }, 1);
}

function hornMap(): THREE.CanvasTexture | undefined {
  return canvasTexture(256, (context, size) => {
    const random = generator(41);
    context.fillStyle = '#b39d70'; context.fillRect(0, 0, size, size);
    for (let band = 0; band < 26; band++) {
      const x = band / 26 * size;
      context.fillStyle = `rgba(70,52,30,${0.3 + random() * 0.3})`; context.fillRect(x, 0, 3 + random() * 3, size);
      context.fillStyle = 'rgba(230,215,175,0.25)'; context.fillRect(x + 6, 0, 4, size);
    }
    for (let index = 0; index < 600; index++) { context.fillStyle = `rgba(60,45,28,${random() * 0.18})`; context.fillRect(random() * size, random() * size, 1 + random() * 2, 5 + random() * 18); }
  }, 1);
}

/** Tints a geometry by height: `top` at the upper surface fading to `bottom` underneath. */
function shade(geometry: THREE.BufferGeometry, top: THREE.ColorRepresentation, bottom: THREE.ColorRepresentation, from = -1, to = 1, power = 1): THREE.BufferGeometry {
  const positions = geometry.getAttribute('position'), colours = new Float32Array(positions.count * 3), upper = new THREE.Color(top), lower = new THREE.Color(bottom), mix = new THREE.Color();
  geometry.computeBoundingBox();
  const box = geometry.boundingBox!, span = box.max.y - box.min.y || 1;
  for (let index = 0; index < positions.count; index++) {
    const t = THREE.MathUtils.clamp(((positions.getY(index) - box.min.y) / span - (from + 1) / 2) / ((to - from) / 2), 0, 1) ** power;
    mix.copy(lower).lerp(upper, t); colours[index * 3] = mix.r; colours[index * 3 + 1] = mix.g; colours[index * 3 + 2] = mix.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return geometry;
}

interface Kit { fur: THREE.Material; dark: THREE.Material; pale: THREE.Material }

function ellipsoid(parent: THREE.Object3D, position: [number, number, number], scale: [number, number, number], material: THREE.Material, top?: string, bottom?: string, rotation?: [number, number, number]): THREE.Mesh {
  const geometry = new THREE.SphereGeometry(1, 24, 16);
  if (top && bottom) shade(geometry, top, bottom, -0.55, 0.65, 0.9);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position); mesh.scale.set(...scale); if (rotation) mesh.rotation.set(...rotation);
  mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh);
  return mesh;
}
/** A tapered limb bone hanging from the group's origin. */
function bone(parent: THREE.Object3D, length: number, top: number, bottom: number, material: THREE.Material, colour: string, tip?: string): THREE.Mesh {
  const geometry = new THREE.CylinderGeometry(top, bottom, length, 12, 1).translate(0, -length / 2, 0);
  shade(geometry, colour, tip ?? colour, -1, 1, 1);
  const mesh = new THREE.Mesh(geometry, material); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh);
  return mesh;
}

const solid = (color: string, roughness = 0.85) => new THREE.MeshStandardMaterial({ color, roughness });

/** Two-bone IK in the leg's sagittal plane: put the foot at (z, y) relative to the hip. */
export function placeLeg(leg: LegRig, targetZ: number, targetY: number, footTilt = 0): void {
  const dz = targetZ - leg.origin.z, dy = targetY - leg.origin.y;
  const reach = Math.min(leg.a + leg.b - 0.002, Math.max(Math.abs(leg.a - leg.b) + 0.01, Math.hypot(dz, dy)));
  const toFoot = Math.atan2(dz, -dy);
  const hipAngle = Math.acos(THREE.MathUtils.clamp((leg.a * leg.a + reach * reach - leg.b * leg.b) / (2 * leg.a * reach), -1, 1));
  const kneeAngle = Math.acos(THREE.MathUtils.clamp((leg.a * leg.a + leg.b * leg.b - reach * reach) / (2 * leg.a * leg.b), -1, 1));
  const upper = toFoot + leg.bend * hipAngle, lower = upper - leg.bend * (Math.PI - kneeAngle);
  leg.hip.rotation.x = -upper;
  leg.lower.rotation.x = leg.bend * (Math.PI - kneeAngle);
  leg.foot.rotation.x = lower + footTilt;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Argali

/** A horn: a tapering, ribbed tube that curls back, down beside the cheek and forward again in a wide spiral. */
function hornGeometry(side: number, size: number): THREE.BufferGeometry {
  const points: THREE.Vector3[] = [], turns = 1.72 * Math.PI;
  for (let step = 0; step <= 48; step++) {
    const t = step / 48, angle = t * turns, radius = 0.235 * (1 - 0.3 * t) * size;
    points.push(new THREE.Vector3(side * (0.035 + 0.2 * size * t ** 1.15 + 0.03 * Math.sin(t * 3)), radius * Math.cos(angle) - radius + 0.02, -radius * Math.sin(angle) * 0.92 + 0.04 * t * size));
  }
  const curve = new THREE.CatmullRomCurve3(points), tubular = 90, radial = 12;
  const geometry = new THREE.TubeGeometry(curve, tubular, 1, radial, false), positions = geometry.getAttribute('position');
  for (let ring = 0; ring <= tubular; ring++) {
    const t = ring / tubular, centre = curve.getPointAt(t), thickness = (0.056 * (1 - t) ** 0.8 + 0.011) * size * (1 + 0.05 * Math.sin(t * 70));
    for (let around = 0; around <= radial; around++) {
      const index = ring * (radial + 1) + around, offset = new THREE.Vector3(positions.getX(index), positions.getY(index), positions.getZ(index)).sub(centre);
      // The section is a little flattened, wider across the horn than along it.
      positions.setXYZ(index, centre.x + offset.x * thickness, centre.y + offset.y * thickness * 0.92, centre.z + offset.z * thickness);
    }
  }
  geometry.computeVertexNormals();
  return geometry;
}

export interface ArgaliOptions { lamb?: boolean }

export function createArgali(options: ArgaliOptions = {}): Quadruped {
  const lamb = !!options.lamb, root = new THREE.Group(); root.name = lamb ? 'Argali lamb' : 'Argali';
  const map = furMap(lamb ? 53 : 29, 6000);
  const fur = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.96 });
  const kit: Kit = { fur, dark: solid('#2b2622', 0.7), pale: new THREE.MeshStandardMaterial({ map, color: '#efe6d3', roughness: 0.96 }) };
  const back = lamb ? '#a89377' : '#85715a', belly = '#e2d6bf', rumpColour = '#f1eadb';
  const stand = lamb ? 0.62 : 0.86, body = new THREE.Group(); body.position.y = stand; root.add(body);

  // Barrel, deep chest, haunches and a pale rump patch.
  ellipsoid(body, [0, 0.0, 0.02], [0.27, 0.29, 0.62], kit.fur, back, belly);
  ellipsoid(body, [0, -0.02, 0.36], [0.26, 0.29, 0.3], kit.fur, back, belly);
  ellipsoid(body, [0, 0.0, -0.4], [0.25, 0.27, 0.27], kit.fur, back, belly);
  ellipsoid(body, [0, 0.03, -0.62], [0.17, 0.19, 0.12], kit.pale);
  // A dark dorsal stripe running along the spine.
  ellipsoid(body, [0, 0.255, 0.0], [0.045, 0.04, 0.55], solid('#4f4234', 0.95));
  // The ram's dark saddle patch on the flank is a shade deeper than the rest.
  for (const side of [-1, 1]) ellipsoid(body, [side * 0.2, 0.08, 0.0], [0.09, 0.14, 0.3], solid('#6d5b47', 0.96));
  void rumpColour;

  // Neck with the pale ruff of the ram.
  const neck = new THREE.Group(); neck.position.set(0, 0.12, 0.54); body.add(neck);
  const neckMesh = new THREE.Mesh(shade(new THREE.CylinderGeometry(0.115, 0.17, 0.46, 14, 1).translate(0, 0.23, 0), back, belly, -0.8, 1, 0.8), kit.fur);
  neckMesh.rotation.x = Math.PI / 2 - 0.62; neckMesh.castShadow = true; neck.add(neckMesh);
  const headRest = new THREE.Vector3(0, 0.28, 0.4);
  if (!lamb) ellipsoid(neck, [0, -0.12, 0.17], [0.13, 0.16, 0.2], kit.pale, '#f3ecdd', '#e3d8c2');

  // Head: roman-nosed, long, with a pale muzzle.
  const head = new THREE.Group(); head.position.copy(headRest); neck.add(head);
  const headScale = lamb ? 1.2 : 1; head.scale.setScalar(headScale);
  ellipsoid(head, [0, 0.0, 0.03], [0.095, 0.105, 0.16], kit.fur, '#85725b', '#a99880');
  ellipsoid(head, [0, -0.045, 0.2], [0.062, 0.066, 0.14], kit.pale, '#e3d6bf', '#efe4cf', [0.18, 0, 0]);
  ellipsoid(head, [0, 0.02, 0.17], [0.045, 0.05, 0.1], kit.fur, '#85725b', '#a99880', [-0.35, 0, 0]);
  ellipsoid(head, [0, -0.065, 0.325], [0.045, 0.04, 0.03], kit.dark);
  for (const side of [-1, 1]) {
    ellipsoid(head, [side * 0.016, -0.05, 0.352], [0.011, 0.014, 0.01], solid('#150f0e', 0.5));
    ellipsoid(head, [side * 0.088, 0.035, 0.08], [0.017, 0.017, 0.017], solid('#16110d', 0.15));
    ellipsoid(head, [side * 0.088, 0.035, 0.08], [0.021, 0.012, 0.021], solid('#b4883a', 0.4));
  }
  const jaw = new THREE.Group(); jaw.position.set(0, -0.07, 0.07); head.add(jaw);
  ellipsoid(jaw, [0, -0.012, 0.12], [0.045, 0.03, 0.12], kit.pale);
  const ears: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const ear = new THREE.Group(); ear.position.set(side * 0.085, 0.055, -0.04); head.add(ear);
    ellipsoid(ear, [side * 0.05, 0, 0], [0.065, 0.026, 0.04], kit.fur, '#85725b', '#a99880', [0, 0, side * 0.2]);
    ear.rotation.z = side * -0.15; ears.push(ear);
  }
  const horns: THREE.Object3D[] = [];
  const hornMaterial = new THREE.MeshStandardMaterial({ map: hornMap(), color: '#ffffff', roughness: 0.62 });
  for (const side of [-1, 1]) {
    const horn = new THREE.Mesh(hornGeometry(side, lamb ? 0.2 : 1), hornMaterial);
    horn.position.set(side * 0.045, 0.1, -0.02); horn.rotation.y = side * -0.12; horn.castShadow = true; head.add(horn); horns.push(horn);
  }

  // Short pale tail.
  const tail = new THREE.Group(); tail.position.set(0, 0.12, -0.7); body.add(tail);
  ellipsoid(tail, [0, -0.04, -0.03], [0.035, 0.07, 0.045], kit.pale);

  // Legs: pale, slender and long for a sheep; the forelegs bend forward at the knee, the hind legs back at the hock.
  const legs: LegRig[] = [];
  const upper = lamb ? 0.3 : 0.4, lower = lamb ? 0.3 : 0.42;
  for (const [front, side] of [[true, 1], [true, -1], [false, 1], [false, -1]] as const) {
    const hip = new THREE.Group(); hip.position.set(side * 0.16, -0.06, front ? 0.38 : -0.4); body.add(hip);
    bone(hip, upper, front ? 0.075 : 0.095, 0.05, kit.fur, front ? '#9a8a74' : '#a7977f', '#d7cbb4');
    const lowerGroup = new THREE.Group(); lowerGroup.position.y = -upper; hip.add(lowerGroup);
    ellipsoid(lowerGroup, [0, 0, 0], [0.056, 0.056, 0.056], kit.pale);
    bone(lowerGroup, lower, 0.042, 0.03, kit.pale, '#d7cbb4', '#cdbfa6');
    const foot = new THREE.Group(); foot.position.y = -lower; lowerGroup.add(foot);
    ellipsoid(foot, [0, 0.0, 0.0], [0.034, 0.034, 0.04], kit.pale);
    ellipsoid(foot, [0, -0.025, 0.02], [0.034, 0.03, 0.055], kit.dark);
    legs.push({ hip, lower: lowerGroup, foot, a: upper, b: lower + 0.04, front, bend: front ? 1 : -1, origin: new THREE.Vector3(hip.position.x, hip.position.y, hip.position.z) });
  }
  if (lamb) root.scale.setScalar(0.92);
  return { root, body, neck, head, jaw, ears, tail, legs, stand: stand + (lamb ? 0.06 : 0.08), headRest, horns };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Lynx

export interface LynxOptions { kitten?: boolean }

export function createLynx(options: LynxOptions = {}): Quadruped {
  const kitten = !!options.kitten, root = new THREE.Group(); root.name = kitten ? 'Lynx kitten' : 'Lynx';
  const map = lynxMap(kitten ? 7 : 19);
  const fur = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.97 });
  const kit: Kit = { fur, dark: solid('#171210', 0.7), pale: new THREE.MeshStandardMaterial({ map, color: '#f6efe0', roughness: 0.97 }) };
  const back = kitten ? '#b59c78' : '#b99a6a', belly = '#efe5cf';
  const stand = 0.5, body = new THREE.Group(); body.position.y = stand; root.add(body);

  // Long, lean body with the rump carried higher than the shoulders.
  ellipsoid(body, [0, 0.0, 0.02], [0.17, 0.18, 0.42], fur, back, belly);
  ellipsoid(body, [0, -0.01, 0.26], [0.17, 0.19, 0.2], fur, back, belly);
  ellipsoid(body, [0, 0.03, -0.27], [0.17, 0.19, 0.2], fur, back, belly);
  body.rotation.x = -0.03;

  const neck = new THREE.Group(); neck.position.set(0, 0.06, 0.4); body.add(neck);
  const neckMesh = new THREE.Mesh(shade(new THREE.CylinderGeometry(0.1, 0.135, 0.26, 14, 1).translate(0, 0.13, 0), back, belly, -0.8, 1, 0.8), fur);
  neckMesh.rotation.x = Math.PI / 2 - 0.45; neckMesh.castShadow = true; neck.add(neckMesh);
  const headRest = new THREE.Vector3(0, 0.1, 0.24);

  // Round head, ruffed cheeks, tufted ears.
  const head = new THREE.Group(); head.position.copy(headRest); neck.add(head);
  head.scale.setScalar(kitten ? 1.3 : 1);
  ellipsoid(head, [0, 0, 0.02], [0.115, 0.1, 0.115], fur, back, '#e8dcc3');
  ellipsoid(head, [0, -0.025, 0.115], [0.055, 0.045, 0.06], kit.pale, '#efe4cf', '#f2eadb');
  ellipsoid(head, [0, -0.012, 0.172], [0.026, 0.02, 0.02], solid('#a76a64', 0.5));
  ellipsoid(head, [0, 0.045, 0.1], [0.04, 0.03, 0.05], kit.dark);
  for (const side of [-1, 1]) {
    // Cheek ruff: a downward fan of long pale fur with dark tips, the lynx's "beard".
    const ruff = new THREE.Mesh(shade(new THREE.ConeGeometry(0.07, 0.17, 10, 1, true).rotateX(Math.PI), '#ece1c8', '#3a2f26', -1, 1, 1), kit.fur);
    ruff.position.set(side * 0.09, -0.08, 0.03); ruff.rotation.z = side * 0.35; ruff.scale.set(1, 1, 0.65); ruff.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }); head.add(ruff);
    ellipsoid(head, [side * 0.055, 0.025, 0.105], [0.026, 0.026, 0.02], solid('#cfc968', 0.25));
    ellipsoid(head, [side * 0.055, 0.025, 0.121], [0.011, 0.016, 0.01], solid('#0b0908', 0.1));
    ellipsoid(head, [side * 0.026, 0.005, 0.168], [0.016, 0.012, 0.012], solid('#17110f', 0.4));
  }
  const jaw = new THREE.Group(); jaw.position.set(0, -0.06, 0.06); head.add(jaw);
  ellipsoid(jaw, [0, -0.005, 0.06], [0.036, 0.022, 0.06], kit.pale);
  for (const side of [-1, 1]) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.004, 0.026, 6), solid('#f4efe4', 0.4)); cone.position.set(side * 0.022, 0.018, 0.1); cone.rotation.x = Math.PI; jaw.add(cone);
  }
  const ears: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const ear = new THREE.Group(); ear.position.set(side * 0.075, 0.085, -0.01); head.add(ear);
    const shell = new THREE.Mesh(shade(new THREE.ConeGeometry(0.052, 0.13, 8, 1), '#2a1f19', '#b49c70', -1, 1, 0.6), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
    shell.position.y = 0.05; shell.castShadow = true; ear.add(shell);
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.075, 6), solid('#0e0b09', 0.8)); tuft.position.y = 0.145; ear.add(tuft);
    ear.rotation.z = side * -0.2; ears.push(ear);
  }

  // The short, blunt "bobbed" tail with a black tip.
  const tail = new THREE.Group(); tail.position.set(0, 0.07, -0.44); body.add(tail);
  const tailLength = 0.2, tailMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, tailLength, 10).translate(0, -tailLength / 2, 0), fur);
  tailMesh.rotation.x = Math.PI / 2 + 0.5; tailMesh.castShadow = true; tail.add(tailMesh);
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.045, 0.085, 10).translate(0, -0.0425, 0), kit.dark); tip.position.y = -tailLength; tailMesh.add(tip);

  // Long legs ending in big furred paws.
  const legs: LegRig[] = [], upper = 0.26, lower = 0.27;
  for (const [front, side] of [[true, 1], [true, -1], [false, 1], [false, -1]] as const) {
    const hip = new THREE.Group(); hip.position.set(side * 0.1, -0.05, front ? 0.27 : -0.28); body.add(hip);
    bone(hip, upper, front ? 0.058 : 0.075, 0.04, fur, front ? '#b0946a' : '#b99a6a', '#c7ad82');
    const lowerGroup = new THREE.Group(); lowerGroup.position.y = -upper; hip.add(lowerGroup);
    ellipsoid(lowerGroup, [0, 0, 0], [0.043, 0.043, 0.043], fur, '#c7ad82', '#c7ad82');
    bone(lowerGroup, lower, 0.033, 0.03, fur, '#c7ad82', '#d9c8a2');
    const foot = new THREE.Group(); foot.position.y = -lower; lowerGroup.add(foot);
    ellipsoid(foot, [0, -0.012, 0.035], [0.05, 0.032, 0.075], kit.pale);
    legs.push({ hip, lower: lowerGroup, foot, a: upper, b: lower + 0.03, front, bend: front ? -1 : -1, origin: new THREE.Vector3(hip.position.x, hip.position.y, hip.position.z) });
  }
  if (kitten) root.scale.setScalar(0.5);
  return { root, body, neck, head, jaw, ears, tail, legs, stand: stand + 0.04, headRest, horns: [] };
}
