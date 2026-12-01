import * as THREE from 'three';

export type ForesterMode = 'absent' | 'patrolling' | 'approaching' | 'questioning' | 'leaving';
export interface ForestInspection { messages: string[]; fine: number; totalFines: number }

export class Forester {
  mode: ForesterMode = 'absent';
  position = { x: 0, z: 0 };
  destination = { x: 0, z: 0 };
  totalFines = 0;
  warnings = { weight: false, disturbance: false };
  private lastDisturbance = 0;
  private timer = 0;
  private nextVisit = 65 + Math.random() * 35;
  private assessed = false;

  update(delta: number, player: { x: number; z: number; moving: boolean; quiet: boolean }, visible: boolean): void {
    this.timer += delta;
    if (this.mode === 'questioning') return;
    if (this.mode === 'absent') {
      if (this.timer < this.nextVisit) return;
      const angle = Math.random() * Math.PI * 2;
      this.position = { x: Math.max(-99, Math.min(99, player.x + Math.cos(angle) * 78)), z: Math.max(-99, Math.min(99, player.z + Math.sin(angle) * 78)) };
      this.destination = { x: player.x + Math.cos(angle + 1) * 35, z: player.z + Math.sin(angle + 1) * 35 };
      this.mode = 'patrolling'; this.timer = 0; this.assessed = false;
    }
    const distance = Math.hypot(player.x - this.position.x, player.z - this.position.z);
    if (this.mode !== 'leaving' && visible && distance < 50 && ((player.moving && !player.quiet) || distance < 12)) this.mode = 'approaching';
    if (this.mode === 'approaching') {
      if (distance < 3) { this.mode = 'questioning'; return; }
      if (distance > 58 || (distance > 22 && player.quiet && !visible)) this.mode = 'patrolling';
      else this.destination = { x: player.x, z: player.z };
    }
    if (this.timer > 95 && this.mode !== 'approaching') this.mode = 'leaving';
    if (this.mode === 'leaving') this.destination = { x: this.position.x >= 0 ? 108 : -108, z: this.position.z >= 0 ? 108 : -108 };
    const dx = this.destination.x - this.position.x, dz = this.destination.z - this.position.z;
    const remaining = Math.hypot(dx, dz);
    const step = Math.min(remaining, delta * (this.mode === 'approaching' ? 3.8 : 1.7));
    if (remaining > 0) { this.position.x += dx / remaining * step; this.position.z += dz / remaining * step; }
    if (this.mode === 'leaving' && (remaining < 2 || this.timer > 145)) { this.mode = 'absent'; this.timer = 0; this.nextVisit = 80 + Math.random() * 60; }
    else if (this.mode === 'patrolling' && remaining < 2) this.destination = { x: -this.destination.x, z: -this.destination.z };
  }

  inspect(weightGrams: number, disturbances: number): ForestInspection | null {
    if (this.mode !== 'questioning' || this.assessed) return null;
    this.assessed = true;
    const messages: string[] = [];
    let fine = 0;
    if (weightGrams > 2000) {
      if (this.warnings.weight) { fine += 1000; messages.push('Excess basket weight: EUR 1,000 fine.'); }
      else { this.warnings.weight = true; messages.push('Verbal warning: your basket exceeds 2 kg.'); }
    }
    if (disturbances > this.lastDisturbance) {
      if (this.warnings.disturbance) { fine += 1000; messages.push('Disturbing wildlife: EUR 1,000 fine.'); }
      else { this.warnings.disturbance = true; messages.push('Verbal warning: you have disturbed wildlife.'); }
    }
    this.lastDisturbance = disturbances;
    this.totalFines += fine;
    if (!messages.length) messages.push('Your basket and wildlife record are in order. Enjoy your walk.');
    return { messages, fine, totalFines: this.totalFines };
  }

  release(): void { if (this.mode === 'questioning') { this.mode = 'leaving'; this.timer = 96; } }
  reset(): void {
    this.mode = 'absent'; this.timer = 0; this.nextVisit = 65 + Math.random() * 35;
    this.totalFines = 0; this.warnings = { weight: false, disturbance: false }; this.lastDisturbance = 0; this.assessed = false;
  }
}

type Vec3 = [number, number, number];

const sphereGeometries = new Map<string, THREE.SphereGeometry>();
const cylinderGeometries = new Map<string, THREE.CylinderGeometry>();
const boxGeometries = new Map<string, THREE.BoxGeometry>();
let fabricMap: THREE.CanvasTexture | null | undefined;

function sharedSphere(size: number): THREE.SphereGeometry {
  const [w, h] = size >= 0.1 ? [18, 12] : size >= 0.03 ? [12, 8] : [8, 6], key = `${w}x${h}`;
  let geometry = sphereGeometries.get(key);
  if (!geometry) sphereGeometries.set(key, geometry = new THREE.SphereGeometry(1, w, h));
  return geometry;
}

function sharedCylinder(top: number, bottom: number, height: number): THREE.CylinderGeometry {
  const key = `${top}/${bottom}/${height}`;
  let geometry = cylinderGeometries.get(key);
  if (!geometry) cylinderGeometries.set(key, geometry = new THREE.CylinderGeometry(top, bottom, height, 16));
  return geometry;
}

function sharedBox(x: number, y: number, z: number): THREE.BoxGeometry {
  const key = `${x}/${y}/${z}`;
  let geometry = boxGeometries.get(key);
  if (!geometry) boxGeometries.set(key, geometry = new THREE.BoxGeometry(x, y, z));
  return geometry;
}

// Deterministic woven-cloth texture; unavailable outside the browser (unit tests).
function fabricTexture(): THREE.CanvasTexture | null {
  if (fabricMap !== undefined) return fabricMap;
  if (typeof document === 'undefined') return fabricMap = null;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 64;
  const context = canvas.getContext('2d');
  if (!context) return fabricMap = null;
  context.fillStyle = '#ececec'; context.fillRect(0, 0, 64, 64);
  for (let line = 0; line < 64; line += 2) {
    context.fillStyle = `rgba(0,0,0,${0.06 + ((line * 7) % 5) * 0.012})`;
    context.fillRect(0, line, 64, 1); context.fillRect(line, 0, 1, 64);
  }
  for (let speck = 0; speck < 420; speck++) {
    const value = 205 + ((speck * 97) % 50);
    context.fillStyle = `rgb(${value},${value},${value})`; context.fillRect((speck * 37) % 64, (speck * 53) % 64, 1, 1);
  }
  fabricMap = new THREE.CanvasTexture(canvas);
  fabricMap.wrapS = fabricMap.wrapT = THREE.RepeatWrapping; fabricMap.repeat.set(3, 3); fabricMap.colorSpace = THREE.SRGBColorSpace;
  return fabricMap;
}

interface Limb { group: THREE.Group; elbow?: THREE.Group; knee?: THREE.Group; foot?: THREE.Group; side: number }

const lerp = (from: number, to: number, amount: number) => from + (to - from) * amount;

export function createForesterMesh(): THREE.Group {
  const person = new THREE.Group();
  person.name = 'Forester';
  const cloth = fabricTexture();
  const fabric = (color: string, roughness: number) => new THREE.MeshStandardMaterial({ color, roughness, map: cloth, bumpMap: cloth, bumpScale: 0.35 });
  const plain = (color: string, roughness: number, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const coat = fabric('#52664b', 0.96), hatFelt = fabric('#46583c', 1), trousers = fabric('#4a5342', 0.94);
  const pack = fabric('#6b6844', 0.98), packDark = fabric('#4d4a33', 0.98);
  const skin = plain('#cda07f', 0.82), lips = plain('#a8685c', 0.7), leather = plain('#302c27', 0.8), sole = plain('#1c1a18', 0.95);
  const glove = plain('#6a4b32', 0.78), strap = plain('#2a2723', 0.85), wood = plain('#8a6a45', 0.85);
  const shirt = plain('#d3ceba', 0.9), hair = plain('#574a3c', 1), beard = plain('#6a5842', 1), white = plain('#e1d9ca', 0.65);
  const paper = plain('#efeadb', 0.9), feather = plain('#8a7a52', 0.9), metal = plain('#bdab6a', 0.4, 0.6);
  const part = (parent: THREE.Object3D, position: Vec3, scale: Vec3, material: THREE.Material, rotation?: Vec3) => {
    const mesh = new THREE.Mesh(sharedSphere(Math.max(...scale)), material);
    mesh.position.set(...position); mesh.scale.set(...scale);
    if (rotation) mesh.rotation.set(...rotation);
    mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); return mesh;
  };
  const cylinder = (parent: THREE.Object3D, top: number, bottom: number, height: number, y: number, material: THREE.Material, rotation?: Vec3) => {
    const mesh = new THREE.Mesh(sharedCylinder(top, bottom, height), material);
    mesh.position.y = y; if (rotation) mesh.rotation.set(...rotation);
    mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); return mesh;
  };
  const box = (parent: THREE.Object3D, position: Vec3, size: Vec3, material: THREE.Material) => {
    const mesh = new THREE.Mesh(sharedBox(...size), material);
    mesh.position.set(...position); mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); return mesh;
  };

  const reflective = plain('#c7d12e', 0.5, 0.1), radioCase = plain('#1f2226', 0.55, 0.2), optics = plain('#25272a', 0.5, 0.3);
  const eyes: { mesh: THREE.Mesh; height: number }[] = [];
  const upper = new THREE.Group(); upper.name = 'upper'; person.add(upper);
  const torso = cylinder(upper, 0.225, 0.17, 0.51, 1.265, coat); torso.name = 'torso'; torso.scale.z = 0.62;
  part(upper, [0, 0.98, 0], [0.18, 0.14, 0.115], trousers);
  const belt = cylinder(upper, 0.178, 0.178, 0.035, 1.02, leather); belt.scale.z = 0.67;
  part(upper, [0, 1.022, 0.123], [0.026, 0.022, 0.009], metal);
  cylinder(upper, 0.043, 0.05, 0.115, 1.545, skin);
  for (let index = 0; index < 5; index++) part(upper, [0, 1.13 + index * 0.065, 0.139], [0.006, 0.006, 0.004], metal);
  const badge = part(upper, [-0.11, 1.34, 0.146], [0.021, 0.029, 0.005], metal); badge.name = 'badge';

  const head = new THREE.Group(); head.name = 'head'; head.position.set(0, 1.68, 0); upper.add(head);
  part(head, [0, 0, 0], [0.088, 0.12, 0.091], skin);
  part(head, [0, -0.07, 0.025], [0.069, 0.054, 0.065], skin);
  part(head, [0, -0.005, 0.091], [0.017, 0.035, 0.024], skin);
  part(head, [0, -0.024, 0.111], [0.021, 0.014, 0.019], skin);
  part(head, [0, -0.064, 0.084], [0.024, 0.005, 0.005], lips);
  part(head, [0, -0.082, 0.045], [0.06, 0.042, 0.05], beard);
  part(head, [0, -0.047, 0.098], [0.032, 0.008, 0.008], beard);
  part(head, [0, 0.077, -0.018], [0.09, 0.05, 0.084], hair);
  part(head, [0, 0.01, -0.052], [0.085, 0.085, 0.052], hair);
  for (const side of [-1, 1]) {
    part(head, [side * 0.087, 0.002, 0], [0.019, 0.032, 0.016], skin);
    part(head, [side * 0.08, 0.035, -0.012], [0.014, 0.04, 0.05], hair);
    for (const eye of [part(head, [side * 0.036, 0.024, 0.081], [0.021, 0.01, 0.009], white), part(head, [side * 0.036, 0.024, 0.089], [0.007, 0.008, 0.004], leather)]) eyes.push({ mesh: eye, height: eye.scale.y });
    box(upper, [side * 0.205, 1.538, 0], [0.085, 0.012, 0.115], hatFelt).rotation.z = side * -0.18;
    for (const bar of [-1, 1]) part(upper, [side * 0.205 + side * 0.004, 1.548, bar * 0.025], [0.018, 0.004, 0.006], metal);
    part(head, [side * 0.036, 0.043, 0.079], [0.027, 0.004, 0.009], hair);
    const collar = part(upper, [side * 0.065, 1.515, 0.078], [0.065, 0.023, 0.04], shirt); collar.rotation.z = side * 0.35;
    part(upper, [side * 0.114, 1.32, 0.136], [0.063, 0.048, 0.007], coat);
    part(upper, [side * 0.114, 1.352, 0.14], [0.065, 0.012, 0.007], hatFelt);
    part(upper, [side * 0.205, 1.485, 0], [0.072, 0.055, 0.072], coat);
    part(upper, [side * 0.1, 1.45, 0.134], [0.018, 0.085, 0.008], strap);
    part(upper, [side * 0.12, 1.525, -0.02], [0.02, 0.012, 0.1], strap);
    part(upper, [side * 0.14, 1.2, -0.16], [0.04, 0.075, 0.06], packDark);
  }
  part(upper, [0, 1.42, 0.138], [0.1, 0.008, 0.006], strap);

  const radio = new THREE.Group(); radio.name = 'radio'; radio.position.set(0.15, 1.4, 0.128); upper.add(radio);
  box(radio, [0, 0, 0], [0.05, 0.085, 0.03], radioCase);
  box(radio, [0, 0.005, 0.017], [0.034, 0.03, 0.004], plain('#6f8a6a', 0.4));
  const antenna = new THREE.Group(); antenna.name = 'antenna'; antenna.position.y = 0.04; radio.add(antenna);
  cylinder(antenna, 0.004, 0.004, 0.13, 0.065, radioCase);

  const binoculars = new THREE.Group(); binoculars.name = 'binoculars'; binoculars.position.set(0, 1.4, 0.15); upper.add(binoculars);
  for (const side of [-1, 1]) {
    const tube = cylinder(binoculars, 0.028, 0.028, 0.1, -0.12, optics, [Math.PI / 2, 0, 0]); tube.position.set(side * 0.032, -0.12, 0.02);
    part(binoculars, [side * 0.03, 0.0, -0.02], [0.004, 0.09, 0.004], strap, [0, 0, side * -0.12]).position.y = -0.045;
  }
  box(binoculars, [0, -0.12, 0.02], [0.02, 0.02, 0.06], optics);

  const rucksack = new THREE.Group(); rucksack.name = 'rucksack'; upper.add(rucksack);
  part(rucksack, [0, 1.33, -0.175], [0.155, 0.2, 0.1], pack);
  part(rucksack, [0, 1.46, -0.19], [0.14, 0.075, 0.105], packDark);
  part(rucksack, [0, 1.395, -0.272], [0.09, 0.07, 0.015], packDark);
  cylinder(rucksack, 0.045, 0.045, 0.3, 1.085, packDark, [0, 0, Math.PI / 2]).position.z = -0.2;
  box(rucksack, [0, 1.25, -0.274], [0.2, 0.018, 0.012], reflective);
  box(rucksack, [0, 1.17, -0.268], [0.19, 0.018, 0.012], reflective);

  const hat = new THREE.Group(); hat.name = 'hat'; hat.position.y = 0.113; hat.rotation.x = 0.06; head.add(hat);
  const brim = cylinder(hat, 0.16, 0.16, 0.016, 0, hatFelt); brim.scale.z = 1.12;
  cylinder(hat, 0.083, 0.105, 0.09, 0.047, hatFelt);
  part(hat, [0, 0.092, 0], [0.083, 0.02, 0.083], hatFelt);
  cylinder(hat, 0.105, 0.107, 0.022, 0.012, leather);
  part(hat, [0.097, 0.07, 0.04], [0.007, 0.065, 0.02], feather, [0, 0, -0.3]);
  part(hat, [0, 0.045, 0.1], [0.014, 0.017, 0.004], metal);

  const limbs: Limb[] = [];
  const legs: Limb[] = [], arms: Limb[] = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Group(); leg.name = 'leg'; leg.position.set(side * 0.1, 0.97, 0); person.add(leg);
    part(leg, [0, -0.215, 0], [0.079, 0.242, 0.087], trousers);
    const knee = new THREE.Group(); knee.name = 'knee'; knee.position.y = -0.43; leg.add(knee);
    part(knee, [0, -0.194, 0.006], [0.06, 0.226, 0.065], trousers);
    const foot = new THREE.Group(); foot.name = 'foot'; foot.position.y = -0.4; knee.add(foot);
    part(foot, [0, -0.054, 0.065], [0.072, 0.08, 0.142], leather);
    part(foot, [0, 0.005, 0], [0.058, 0.07, 0.062], leather);
    part(foot, [0, -0.122, 0.07], [0.076, 0.02, 0.152], sole);
    part(foot, [0, 0.03, 0], [0.062, 0.03, 0.066], leather);
    part(foot, [0, -0.002, 0.075], [0.03, 0.006, 0.05], white);
    legs.push({ group: leg, knee, foot, side });

    const arm = new THREE.Group(); arm.name = 'arm'; arm.position.set(side * 0.235, 1.47, 0); arm.rotation.z = side * 0.07; person.add(arm);
    part(arm, [0, -0.13, 0], [0.067, 0.173, 0.071], coat);
    part(arm, [side * 0.064, -0.1, 0], [0.006, 0.034, 0.034], metal);
    part(arm, [side * 0.065, -0.1, 0], [0.007, 0.022, 0.022], hatFelt);
    const elbow = new THREE.Group(); elbow.name = 'elbow'; elbow.position.y = -0.28; elbow.rotation.x = -0.12; arm.add(elbow);
    part(elbow, [0, -0.115, 0], [0.051, 0.14, 0.055], coat);
    part(elbow, [0, -0.215, 0], [0.055, 0.03, 0.058], hatFelt);
    part(elbow, [0, -0.27, 0.012], [0.04, 0.065, 0.027], glove);
    part(elbow, [-side * 0.039, -0.25, 0.026], [0.014, 0.032, 0.017], glove);
    arms.push({ group: arm, elbow, side });
    if (side === 1) {
      const clipboard = new THREE.Group(); clipboard.name = 'clipboard'; clipboard.position.set(0, -0.31, 0.055); elbow.add(clipboard);
      box(clipboard, [0, 0, 0], [0.15, 0.22, 0.012], wood);
      box(clipboard, [0, -0.01, 0.008], [0.13, 0.18, 0.003], paper);
      box(clipboard, [0, 0.105, 0.01], [0.05, 0.02, 0.008], metal);
      const pen = box(clipboard, [0.03, -0.02, 0.016], [0.008, 0.07, 0.008], reflective); pen.name = 'pen';
    }
  }
  limbs.push(...legs, ...arms);

  // Procedural pose: world.ts only writes arm/leg/knee x-rotation, so everything else is driven from here.
  const pose = { last: 0, signature: Number.NaN, walk: 0, talk: 0 };
  const pen = person.getObjectByName('pen')!;
  const animate = () => {
    const now = performance.now(), dt = pose.last ? Math.min(0.1, (now - pose.last) / 1000) : 0; pose.last = now;
    const t = now / 1000, [legA, legB] = legs, [armA, armB] = arms;
    const signature = legA.group.rotation.x * 3 + legB.group.rotation.x * 5 + armA.group.rotation.x * 7 + armB.group.rotation.x * 11;
    const moving = Number.isFinite(pose.signature) && Math.abs(signature - pose.signature) > 1e-5; pose.signature = signature;
    const still = limbs.every(limb => limb.group.rotation.x === 0);
    const blend = 1 - Math.exp(-dt * 6);
    pose.walk = lerp(pose.walk, moving ? 1 : 0, blend); pose.talk = lerp(pose.talk, still ? 1 : 0, blend);
    const { walk, talk } = pose, breath = Math.sin(t * 1.9);
    const twist = legA.group.rotation.x * 0.3, bob = -0.03 * Math.min(1, Math.abs(legA.group.rotation.x) / 0.34) * walk;

    upper.position.y = bob; upper.rotation.y = twist; upper.rotation.z = talk * 0.025 * Math.sin(t * 0.7);
    torso.scale.set(1 + 0.014 * breath, 1 + 0.006 * breath, 0.62 * (1 + 0.025 * breath));
    const look = (0.2 + 0.25 * (1 - walk)) * (1 - talk) * Math.sin(t * 0.55) * Math.sin(t * 0.23 + 1);
    head.rotation.set(talk * (0.05 + 0.05 * Math.sin(t * 1.6)) - walk * 0.03, -twist * 0.7 + look + talk * 0.05 * Math.sin(t * 1.3), talk * 0.05 * Math.sin(t * 0.8));
    for (const eye of eyes) eye.mesh.scale.y = eye.height * ((t + 1.3) % 4.6 < 0.14 ? 0.1 : 1);
    antenna.rotation.z = 0.04 * Math.sin(t * 2.1) + legA.group.rotation.x * 0.35 * walk;
    antenna.rotation.x = 0.03 * Math.sin(t * 1.7 + 1) - bob * 2;
    binoculars.rotation.x = legA.group.rotation.x * 0.3 * walk + 0.02 * breath;
    pen.position.set(0.03 + talk * 0.012 * Math.sin(t * 9), -0.02 + talk * 0.01 * Math.sin(t * 7.3), 0.016);
    pen.rotation.z = talk * 0.25 * Math.sin(t * 9);

    for (const leg of legs) {
      const swing = leg.group.rotation.x + (leg.knee?.rotation.x ?? 0);
      leg.group.rotation.z = leg.side * 0.05 * talk;
      if (leg.foot) leg.foot.rotation.x = -swing * 0.85;
    }
    for (const arm of arms) {
      const forward = Math.max(0, -arm.group.rotation.x), gesturing = arm.side < 0;
      const walkBend = -0.12 - forward * 1.6 - (gesturing ? 0 : 0.55);
      const talkBend = gesturing ? -1.05 - 0.3 * Math.sin(t * 1.4) * Math.max(0, Math.sin(t * 0.6)) : -1.45 + 0.03 * Math.sin(t * 2.3);
      const talkZ = gesturing ? arm.side * (0.3 + 0.1 * Math.sin(t * 1.1)) : -arm.side * 0.22;
      arm.group.rotation.z = lerp(arm.side * 0.07 + 0.012 * breath, talkZ, talk);
      arm.group.rotation.y = twist;
      arm.group.position.set(arm.side * 0.235 * Math.cos(twist), 1.47 + bob, -arm.side * 0.235 * Math.sin(twist));
      if (arm.elbow) arm.elbow.rotation.x = lerp(walkBend, talkBend, talk);
    }
  };
  const updateMatrixWorld = person.updateMatrixWorld.bind(person);
  person.updateMatrixWorld = (force?: boolean) => { if (person.visible) animate(); updateMatrixWorld(force); };
  return person;
}