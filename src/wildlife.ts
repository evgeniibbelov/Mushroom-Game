import * as THREE from 'three';
import type { BarkRoute, TreeClimbSurface } from './tree-climbing';
import type { Bush } from './bushes';
import { createRig, buildDeer } from './animal-models';
import { buildWolf, buildBear, buildBoar, buildSquirrel } from './animal-mammals';
import { buildBird } from './animal-birds';

export type RemoteAnimalKind = 'wolf' | 'bear';
export const birdSpecies = {
  blackbird: { english: 'Common blackbird', russian: 'Чёрный дрозд', body: '#252724', breast: '#292b27', wing: '#33352f', beak: '#d49a33', size: 0.9 },
  robin: { english: 'European robin', russian: 'Зарянка', body: '#88775c', breast: '#c76f37', wing: '#76654e', beak: '#38382b', size: 0.65 },
  'great-tit': { english: 'Great tit', russian: 'Большая синица', body: '#788050', breast: '#dfcf62', wing: '#596763', beak: '#393d32', size: 0.62 },
  jay: { english: 'Eurasian jay', russian: 'Сойка', body: '#b79383', breast: '#ccb3a1', wing: '#75645d', beak: '#41433c', size: 1.25 },
  woodpecker: { english: 'Great spotted woodpecker', russian: 'Большой пёстрый дятел', body: '#30342f', breast: '#e0decb', wing: '#252b29', beak: '#63695e', size: 1.05 },
};
export type BirdKind = keyof typeof birdSpecies;
export type AnimalKind = 'slug' | 'orange-slug' | 'hare' | 'red-deer' | 'roe-deer' | 'wild-boar' | 'rodent' | 'squirrel' | RemoteAnimalKind | BirdKind;
export const animalPopulation = { slug: 25, 'orange-slug': 25, hare: 8, squirrel: 10 };
export function isSlug(kind: AnimalKind): kind is 'slug' | 'orange-slug' { return kind === 'slug' || kind === 'orange-slug'; }
export function isBird(kind: AnimalKind): kind is BirdKind { return Object.hasOwn(birdSpecies, kind); }
export type AnimalMood = 'idle' | 'alert' | 'fleeing' | 'hidden' | 'roaring';
export const animalNames: Record<AnimalKind, { english: string; russian: string }> = {
  ...birdSpecies,
  squirrel: { english: 'Red squirrel', russian: 'Обыкновенная белка' },
  slug: { english: 'Black-brown slug', russian: 'Чёрно-коричневый слизень' },
  'orange-slug': { english: 'Bright orange slug', russian: 'Ярко-оранжевый слизень' },
  hare: { english: 'European hare', russian: 'Заяц-русак' },
  'red-deer': { english: 'Red deer', russian: 'Благородный олень' },
  'roe-deer': { english: 'European roe deer', russian: 'Европейская косуля' },
  'wild-boar': { english: 'Wild boar', russian: 'Дикий кабан' },
  rodent: { english: 'Brown rat', russian: 'Серая крыса' },
  wolf: { english: 'Grey wolf', russian: 'Серый волк' },
  bear: { english: 'Brown bear', russian: 'Бурый медведь' },
};
export const remoteDens: { kind: RemoteAnimalKind; x: number; z: number }[] = [
  { kind: 'wolf', x: -97, z: -94 },
  { kind: 'bear', x: 97, z: -92 },
  { kind: 'wolf', x: -97, z: -66 },
  { kind: 'bear', x: 97, z: -64 },
];
export function isRemoteAnimal(kind: AnimalKind): kind is RemoteAnimalKind {
  return kind === 'wolf' || kind === 'bear';
}
export function remoteAnimalLocation(index: number, random: () => number): { x: number; z: number } {
  return { x: Math.sign(remoteDens[index].x) * (89 + random() * 14), z: index < 2 ? -86 - random() * 16 : -60 - random() * 16 };
}
export const animalRules: Record<AnimalKind, { name: string; alert: number; flee: number; safe: number; speed: number }> = {
  slug: { name: 'Nacktschnecke', alert: 0, flee: 0, safe: 0, speed: 0.018 },
  'orange-slug': { name: 'Rote Wegschnecke', alert: 0, flee: 0, safe: 0, speed: 0.018 },
  hare: { name: 'Feldhase', alert: 19, flee: 7, safe: 29, speed: 7.6 },
  'red-deer': { name: 'Rothirsch', alert: 27, flee: 12, safe: 42, speed: 6.5 },
  'roe-deer': { name: 'Reh', alert: 22, flee: 9, safe: 33, speed: 6 },
  'wild-boar': { name: 'Wildschwein', alert: 20, flee: 8, safe: 31, speed: 4.8 },
  rodent: { name: 'Waldnager', alert: 7, flee: 2.8, safe: 13, speed: 2.4 },
  wolf: { name: 'Wolf', alert: 20, flee: 8, safe: 0, speed: 0 },
  bear: { name: 'Brown bear', alert: 22, flee: 9, safe: 0, speed: 0 },
  squirrel: { name: 'Red squirrel', alert: 14, flee: 7, safe: 23, speed: 3.2 },
  blackbird: { name: 'Common blackbird', alert: 13, flee: 7, safe: 24, speed: 7 },
  robin: { name: 'European robin', alert: 10, flee: 5, safe: 20, speed: 6 },
  'great-tit': { name: 'Great tit', alert: 11, flee: 6, safe: 22, speed: 7 },
  jay: { name: 'Eurasian jay', alert: 18, flee: 10, safe: 30, speed: 8 },
  woodpecker: { name: 'Great spotted woodpecker', alert: 16, flee: 8, safe: 27, speed: 7.5 },
};

export interface AnimalInstance {
  kind: AnimalKind;
  mesh: THREE.Group;
  mood: AnimalMood;
  direction: THREE.Vector3;
  phase: number;
  home: THREE.Vector3;
  resting?: Bush;
  nextFlightAt?: number;
  nextSongAt?: number;
  flight?: { curve: THREE.CatmullRomCurve3; progress: number; duration: number };
  treeTarget?: THREE.Vector3;
  wander?: IdleWander;
  climbing?: boolean;
  warning?: { elapsed: number; calls: number; complete?: boolean };
  squirrel?: { state: 'ground' | 'running' | 'climbing' | 'branch' | 'perched'; trunk: THREE.Vector3; perch: THREE.Vector3; calls: number; nextCallAt: number; climb?: { surface: TreeClimbSurface; route: BarkRoute; matrix: THREE.Matrix4; inverse: THREE.Matrix4; segment: number; progress: number } };
}

export const animalCallDuration = 2;
export class AnimalDiscoveries {
  readonly individuals = new Set<AnimalInstance>();
  readonly counts = new Map<AnimalKind, number>();
  get score(): number { return this.individuals.size * 5; }
  discover(animal: AnimalInstance): boolean {
    if (this.individuals.has(animal)) return false;
    this.individuals.add(animal);
    this.counts.set(animal.kind, (this.counts.get(animal.kind) ?? 0) + 1);
    animal.mesh.userData.discovered = true;
    return true;
  }
  reset(): void {
    for (const animal of this.individuals) delete animal.mesh.userData.discovered;
    this.individuals.clear(); this.counts.clear();
  }
}
export const animalCallInterval = 2.35;
export const birdSongInterval = 5;

export function advanceAnimalWarning(animal: AnimalInstance, distance: number, delta: number): boolean {
  const next = nextAnimalMood(animal.kind, animal.mood, distance);
  const remote = isRemoteAnimal(animal.kind);
  const totalCalls = remote ? 3 : 2;
  if (animal.warning) {
    if (animal.warning.complete) return false;
    animal.warning.elapsed += delta;
    const call = animal.warning.calls < totalCalls && animal.warning.elapsed >= animal.warning.calls * animalCallInterval;
    if (call) animal.warning.calls++;
    if (animal.warning.elapsed >= (totalCalls - 1) * animalCallInterval + animalCallDuration) {
      if (remote) animal.warning.complete = true;
      else { animal.warning = undefined; animal.mood = 'fleeing'; }
    } else animal.mood = remote ? 'roaring' : 'alert';
    return call;
  }
  if ((remote && next === 'roaring') || (!remote && next === 'fleeing' && animal.mood !== 'fleeing')) {
    animal.warning = { elapsed: 0, calls: 1 };
    animal.mood = remote ? 'roaring' : 'alert';
    return true;
  }
  animal.mood = next;
  return false;
}

export function nextAnimalMood(kind: AnimalKind, current: AnimalMood, distance: number): AnimalMood {
  if (isSlug(kind)) return 'idle';
  const rule = animalRules[kind];
  if (isRemoteAnimal(kind)) return distance < rule.flee ? 'roaring' : distance < rule.alert ? 'alert' : 'hidden';
  if (distance < rule.flee || (current === 'fleeing' && distance < rule.safe)) return 'fleeing';
  return distance < rule.alert ? 'alert' : 'idle';
}

function furTexture(color: string, seed: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const context = canvas.getContext('2d')!;
  context.fillStyle = color;
  context.fillRect(0, 0, 256, 256);
  let state = seed;
  const random = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
  for (let index = 0; index < 14000; index++) {
    context.strokeStyle = random() > 0.5 ? `rgba(255,235,199,${random() * 0.2})` : `rgba(20,18,13,${random() * 0.3})`;
    const x = random() * 256, y = random() * 256;
    context.beginPath(); context.moveTo(x, y); context.lineTo(x + random() * 2, y + 3 + random() * 7); context.stroke();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function createDetailedAnimal(kind: Exclude<AnimalKind, 'rodent' | 'hare' | 'slug' | 'orange-slug'>, animal: THREE.Group): THREE.Group {
  const head = new THREE.Group(); animal.add(head);
  const rig = createRig(animal, head);
  if (isBird(kind)) buildBird(rig, kind, birdSpecies[kind]);
  else if (kind === 'red-deer' || kind === 'roe-deer') buildDeer(rig, kind === 'roe-deer');
  else if (kind === 'wolf') buildWolf(rig);
  else if (kind === 'bear') buildBear(rig);
  else if (kind === 'wild-boar') buildBoar(rig);
  else buildSquirrel(rig);
  if (kind === 'roe-deer') animal.scale.setScalar(0.62);
  if (isBird(kind)) animal.scale.setScalar(birdSpecies[kind].size);
  animal.userData.legs = rig.legs; animal.userData.head = head; animal.userData.jaw = head.userData.jaw;
  return animal;
}

export function createAnimal(kind: Exclude<AnimalKind, 'rodent'>): THREE.Group {
  const animal = new THREE.Group();
  animal.name = animalRules[kind].name;
  if (kind !== 'hare' && !isSlug(kind)) return createDetailedAnimal(kind, animal);
  const color = kind === 'slug' ? '#30251d' : kind === 'orange-slug' ? '#ff7418' : '#897761';
  const coat = new THREE.MeshStandardMaterial({ color: '#ffffff', map: furTexture(color, kind.length * 8731), roughness: isSlug(kind) ? 0.38 : 0.95 });
  const dark = new THREE.MeshStandardMaterial({ color: '#27261f', roughness: 0.75 });
  const pale = new THREE.MeshStandardMaterial({ color: '#cbbda3', roughness: 0.95 });
  const eye = new THREE.MeshStandardMaterial({ color: '#15160e', roughness: 0.18 });
  const ellipsoid = (parent: THREE.Object3D, position: number[], scale: number[], material = coat) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), material);
    mesh.position.set(...position as [number, number, number]);
    mesh.scale.set(...scale as [number, number, number]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const segment = (parent: THREE.Object3D, start: number[], end: number[], radius: number, material = coat, tip = radius * 0.72) => {
    const first = new THREE.Vector3(...start as [number, number, number]);
    const second = new THREE.Vector3(...end as [number, number, number]);
    const difference = second.clone().sub(first);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(tip, radius, difference.length(), 12), material);
    mesh.position.copy(first).add(second).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), difference.normalize());
    mesh.castShadow = true;
    parent.add(mesh);
  };
  if (isSlug(kind)) {
    ellipsoid(animal, [0, 0.027, 0], [0.026, 0.025, 0.105]);
    ellipsoid(animal, [0, 0.035, 0.055], [0.023, 0.023, 0.035]);
    ellipsoid(animal, [0, 0.012, -0.035], [0.028, 0.009, 0.095], pale);
    for (const side of [-1, 1]) {
      segment(animal, [side * 0.009, 0.048, 0.075], [side * 0.021, 0.071, 0.097], 0.0017, coat);
      ellipsoid(animal, [side * 0.021, 0.071, 0.097], [0.002, 0.002, 0.002], eye);
    }
    return animal;
  }
  const legs: { pivot: THREE.Group; phase: number }[] = [];
  const quadrupedLeg = (x: number, y: number, z: number, length: number, radius: number, phase: number, hoof = true) => {
    const pivot = new THREE.Group(); pivot.position.set(x, y, z); pivot.userData.restPosition = pivot.position.clone(); animal.add(pivot);
    segment(pivot, [0, 0, 0], [0, -length * 0.50, -0.025], radius, coat);
    segment(pivot, [0, -length * 0.50, -0.025], [0, -length + 0.04, 0.02], radius * 0.57, coat);
    ellipsoid(pivot, [0, -length + 0.025, 0.035], [radius * 1.15, 0.034, radius * 1.7], hoof ? dark : coat);
    legs.push({ pivot, phase });
  };
  const head = new THREE.Group();
  animal.add(head);
  if (kind === 'hare') {
    ellipsoid(animal, [0, 0.30, -0.06], [0.16, 0.22, 0.28]);
    ellipsoid(animal, [0, 0.22, 0.12], [0.11, 0.15, 0.16], pale);
    head.position.set(0, 0.47, 0.19);
    ellipsoid(head, [0, 0, 0], [0.084, 0.11, 0.12]);
    ellipsoid(head, [0, -0.025, 0.095], [0.05, 0.041, 0.06], pale);
    ellipsoid(head, [0, -0.013, 0.149], [0.018, 0.012, 0.009], dark);
    for (const side of [-1, 1]) {
      const ear = ellipsoid(head, [side * 0.052, 0.20, -0.005], [0.032, 0.155, 0.023]);
      ear.rotation.z = side * -0.13;
      ellipsoid(head, [side * 0.054, 0.23, 0.014], [0.016, 0.10, 0.007], pale);
      ellipsoid(head, [side * 0.075, 0.025, 0.052], [0.011, 0.014, 0.012], eye);
      quadrupedLeg(side * 0.07, 0.24, 0.15, 0.24, 0.023, 0, false);
      quadrupedLeg(side * 0.12, 0.25, -0.19, 0.25, 0.043, Math.PI, false);
    }
    ellipsoid(animal, [0, 0.31, -0.33], [0.065, 0.07, 0.07], pale);
  }
  animal.userData.legs = legs;
  animal.userData.head = head;
  return animal;
}

export const idleWanderRules: Partial<Record<AnimalKind, { speed: number; radius: number; graze: boolean }>> = {
  hare: { speed: 0.9, radius: 8, graze: true },
  'red-deer': { speed: 0.8, radius: 10, graze: true },
  'roe-deer': { speed: 0.7, radius: 9, graze: true },
  'wild-boar': { speed: 0.7, radius: 8, graze: true },
  rodent: { speed: 0.55, radius: 4, graze: false },
  squirrel: { speed: 1, radius: 4, graze: false },
};
// How far the neck (and the skull relative to the neck) bows while an animal feeds.
const grazePose: Partial<Record<AnimalKind, { neck: number; skull: number }>> = {
  hare: { neck: 0.55, skull: 0 }, 'red-deer': { neck: 1.2, skull: -0.3 }, 'roe-deer': { neck: 1.15, skull: -0.3 }, 'wild-boar': { neck: 0.5, skull: 0.15 },
};

export interface IdleWander { mode: 'rest' | 'walk' | 'graze'; until: number; target: THREE.Vector3; stills: number }

/** Lets an undisturbed animal alternate between standing, feeding and short walks around its home. Returns true while it walked this frame. */
export function advanceIdleWander(animal: AnimalInstance, elapsed: number, delta: number, random: () => number, blocked: (point: THREE.Vector3) => boolean): boolean {
  const rule = idleWanderRules[animal.kind];
  if (!rule || delta <= 0) return false;
  const position = animal.mesh.position;
  let wander = animal.wander;
  if (!wander) {
    wander = animal.wander = { mode: 'rest', until: elapsed + 1 + random() * 4, target: position.clone(), stills: 1 };
    if (animal.kind !== 'squirrel') animal.home.copy(position);
  }
  if (elapsed >= wander.until) {
    // Never stand around for more than two pauses in a row.
    if (wander.mode !== 'walk' && (wander.stills >= 2 || random() < 0.75)) {
      const angle = random() * Math.PI * 2, distance = rule.radius * (0.3 + random() * 0.7);
      wander.target.set(animal.home.x + Math.sin(angle) * distance, position.y, animal.home.z + Math.cos(angle) * distance);
      wander.mode = 'walk'; wander.until = elapsed + 40; wander.stills = 0;
    } else {
      wander.mode = rule.graze && wander.mode === 'rest' ? 'graze' : 'rest'; wander.stills++;
      wander.until = elapsed + (wander.mode === 'graze' ? 5 + random() * 8 : 2.5 + random() * 5);
    }
  }
  if (wander.mode !== 'walk') return false;
  const toTarget = new THREE.Vector3(wander.target.x - position.x, 0, wander.target.z - position.z), remaining = toTarget.length();
  if (remaining < 0.3) { wander.mode = 'rest'; wander.until = elapsed + 2 + random() * 4; wander.stills = 1; return false; }
  toTarget.divideScalar(remaining);
  const candidate = position.clone().addScaledVector(toTarget, rule.speed * delta);
  if (blocked(candidate)) { wander.mode = 'rest'; wander.until = elapsed + 1.5 + random() * 2.5; wander.stills = 1; return false; }
  position.x = candidate.x; position.z = candidate.z;
  const turn = THREE.MathUtils.euclideanModulo(Math.atan2(toTarget.x, toTarget.z) - animal.mesh.rotation.y + Math.PI, Math.PI * 2) - Math.PI;
  animal.mesh.rotation.y += turn * Math.min(1, delta * 3);
  return true;
}

/** Perched birds shift their stance every few seconds with a small hop and turn. */
export function birdIdleStance(elapsed: number, phase: number): { yaw: number; hop: number } {
  const period = 4.6, cycle = (elapsed + phase * 1.3) / period, index = Math.floor(cycle), progress = cycle - index;
  const target = (step: number) => Math.sin(step * 12.9898 + phase * 78.233) * 0.9;
  const settle = THREE.MathUtils.smoothstep(progress, 0, 0.07);
  return { yaw: THREE.MathUtils.lerp(target(index - 1), target(index), settle), hop: Math.sin(Math.min(1, progress / 0.07) * Math.PI) * 0.018 };
}

export function animateAnimal(animal: AnimalInstance, elapsed: number, moving: boolean, gait = 1): void {
  const wings = animal.mesh.userData.wings as THREE.Group[] | undefined;
  wings?.forEach(wing => {
    const side = wing.userData.side as number, roll = wing.userData.roll as THREE.Group;
    wing.rotation.set(0, moving ? 0 : side * 1.45, moving ? side * Math.sin(elapsed * 36) * 0.95 : 0);
    roll.rotation.x = moving ? 0 : -1.35 + Math.sin(elapsed * 2.1 + animal.phase) * 0.025;
  });
  const legs = animal.mesh.userData.legs as { pivot: THREE.Group; phase: number }[] | undefined;
  const climbing = animal.kind === 'squirrel' && animal.squirrel?.state === 'climbing';
  const horizontal = animal.kind === 'squirrel' && moving && !climbing;
  const squirrelBody = animal.mesh.userData.squirrelBody as THREE.Group | undefined;
  if (squirrelBody) {
    const previous = animal.mesh.userData.poseTime as number | undefined;
    const blend = previous === undefined || elapsed < previous ? 1 : 1 - Math.exp(-(elapsed - previous) * 18);
    squirrelBody.rotation.x = THREE.MathUtils.lerp(squirrelBody.rotation.x, horizontal ? 1.35 : 0, blend);
    squirrelBody.position.y = THREE.MathUtils.lerp(squirrelBody.position.y, horizontal ? 0.23 : 0.14, blend);
    animal.mesh.userData.poseTime = elapsed;
  }
  for (const leg of legs ?? []) {
    leg.pivot.rotation.x = climbing ? -1.9 + Math.sin(elapsed * 12 + leg.phase) * 0.25 : moving ? Math.sin(elapsed * (animal.kind === 'hare' ? 19 : 13) * gait + leg.phase) * 0.62 * Math.sqrt(gait) : 0;
    if (animal.kind === 'squirrel') {
      const rest = leg.pivot.userData.restPosition as THREE.Vector3;
      leg.pivot.position.copy(rest);
      if (climbing) leg.pivot.position.z = 0.08;
      if (animal.squirrel?.state === 'branch') leg.pivot.position.x *= 0.5;
    }
  }
  const head = animal.mesh.userData.head as THREE.Group | undefined;
  if (head) {
    const pose = grazePose[animal.kind];
    const previous = animal.mesh.userData.grazeTime as number | undefined;
    const target = animal.wander?.mode === 'graze' && animal.mood === 'idle' ? 1 : 0;
    const blend = previous === undefined || elapsed < previous ? 1 : 1 - Math.exp(-(elapsed - previous) * 2.2);
    const bow = THREE.MathUtils.lerp((animal.mesh.userData.grazeBlend as number | undefined) ?? 0, target, blend);
    animal.mesh.userData.grazeBlend = bow; animal.mesh.userData.grazeTime = elapsed;
    const rest = horizontal ? -(squirrelBody?.rotation.x ?? 0) : climbing ? -0.35 : animal.mood === 'idle' ? 0.05 + Math.sin(elapsed * 0.5 + animal.phase) * 0.07 : -0.06;
    head.rotation.x = rest + (pose ? bow * pose.neck : 0);
    const skull = head.userData.skull as THREE.Group | undefined;
    if (skull && pose) skull.rotation.x = (head.userData.skullRest as number) + bow * pose.skull;
  }
  const jaw = animal.mesh.userData.jaw as THREE.Object3D | undefined;
  if (jaw) jaw.rotation.x = animal.mood === 'roaring' ? 0.35 : 0;
}

export function animalMovement(kind: AnimalKind, mood: AnimalMood, away: THREE.Vector3, elapsed: number, phase: number): { direction: THREE.Vector3; speed: number } {
  const direction = away.clone().setY(0);
  if (direction.lengthSq() < 0.0001) direction.set(Math.sin(phase), 0, Math.cos(phase));
  direction.normalize();
  if (isSlug(kind) || isRemoteAnimal(kind) || (mood !== 'alert' && mood !== 'fleeing')) return { direction, speed: 0 };
  direction.applyAxisAngle(new THREE.Vector3(0, 1, 0), mood === 'fleeing' ? Math.sin(elapsed * 1.05 + phase) * 0.43 + Math.sin(elapsed * 0.37 + phase * 1.7) * 0.18 : Math.sin(elapsed * 0.9 + phase) * 0.65);
  return { direction, speed: mood === 'fleeing' ? animalRules[kind].speed : (kind === 'rodent' ? 0.13 : 0.28) * (0.75 + 0.25 * Math.sin(elapsed * 1.7 + phase)) };
}