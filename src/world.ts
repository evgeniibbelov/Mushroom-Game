import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createGrassGeometry, createLeafGeometry, createMeadowTexture, hasYoungForm, randomGenerator } from './models';
import type { MushroomKind, Position } from './mushrooms';
import { species } from './mushrooms';
import { createAnimal, animateAnimal, animalRules, advanceAnimalWarning, advanceIdleWander, birdIdleStance, animalMovement, isRemoteAnimal, remoteDens, remoteAnimalLocation, birdSpecies, isBird, birdSongInterval, birdSongDelay, animalCallInterval, animalPopulation, animalWarningCalls, isSlug, isElk, isBrowser, isFox, isHedgehog, foxBoundRate, AnimalDiscoveries } from './wildlife';
import { advanceHedgehog, newHedgehogBehavior, poseHedgehog } from './hedgehog';
import type { AnimalInstance, AnimalKind, RemoteAnimalKind } from './wildlife';
import { FishLife, rippleGlsl } from './fish';
import type { WaterField } from './fish';
import { TurtleLife, createPondProps, poseTortoiseHead } from './turtle';
import type { TurtleHooks } from './turtle';
import { SnakeLife, isSnake, snakePopulation } from './snake';
import { EagleLife } from './eagles';
import { createTower, towerBaseHalf } from './tower';
import type { Ladder, Tower } from './tower';
import type { EagleSound } from './eagle-voice';
import { FrogLife, createFrogStones, frogLoudness, planRiverStones } from './frog';
import type { FrogHooks } from './frog';
import { BeaverLife } from './beavers';
import { Forester, FORESTER_MODEL_URL, animateForester, attachForesterModel, createForesterMesh } from './forester';
import { TreeClimbSurface } from './tree-climbing';
import { loadTreeModels, pickSpecies } from './trees';
import type { TreeModel } from './trees';
import { AcornField } from './acorns';
import { abandonForage, advanceForage } from './squirrel-forage';
import { abandonBrowse, advanceBrowse } from './browsing';
import type { MushroomHost } from './browsing';
import { abandonRooting, advanceRooting, digPose } from './rooting';
import { DigDebris } from './dig-debris';
import type { BarkRoute } from './tree-climbing';
import { BushLayer, bushAt, bushKinds, bushModel, bushSpecies, planBushes } from './bushes';
import type { Bush, BushKind, BushModel } from './bushes';

export const worldLimit = 108;
export const meadows = [{ x: 14, z: -12, radius: 12 }, { x: 56, z: 42, radius: 20 }, { x: -49, z: -38, radius: 19 }, { x: -25, z: 67, radius: 16 }];
export type Habitat = 'meadow' | 'sparse' | 'woodland' | 'dense';
export function habitatAt(x: number, z: number): Habitat {
  if (meadows.some(area => Math.hypot(x - area.x, z - area.z) < area.radius)) return 'meadow';
  if ([[-18, 8], [38, -53], [-65, 27], [70, -5]].some(([centerX, centerZ]) => Math.hypot(x - centerX, z - centerZ) < 24)) return 'dense';
  return Math.sin(x * 0.045) + Math.cos(z * 0.036) > 0.6 ? 'sparse' : 'woodland';
}

/** Water runs past the playable edge to the terrain edge so the river never visibly ends. */
export const streamExtent = 120;
export function streamCenter(z: number): number { return 46 + Math.sin(z * 0.075) * 17 + Math.sin(z * 0.155 + 0.6) * 5; }
export function streamHalfWidth(z: number, side = 1): number {
  return 1.9 + Math.sin(z * 0.12) * 0.5 + Math.sin(z * 0.32 + side) * 0.2 + Math.sin(z * 0.93 + side * 2) * 0.08;
}
export function pathHalfWidth(fraction: number, side = 1): number {
  const angle = fraction * Math.PI * 2;
  return 0.82 + Math.sin(angle * 5 + side) * 0.16 + Math.sin(angle * 23 + side * 2) * 0.09 + Math.sin(angle * 71 + side) * 0.035;
}
export const streamRocks = Array.from({ length: 34 }, (_, index) => {
  const z = -110 + index * 6.6;
  return { x: streamCenter(z) + Math.sin(index * 2.4) * 0.5, z, radius: 0.14 + (Math.sin(index * 1.7) + 1) * 0.09 };
});
export function streamFlow(x: number, z: number): THREE.Vector2 {
  const flow = new THREE.Vector2(0, 1);
  for (const rock of streamRocks) {
    const dx = x - rock.x, dz = z - rock.z;
    const distanceSquared = Math.max(dx * dx + dz * dz, rock.radius ** 2 * 1.1);
    const strength = rock.radius ** 2 / distanceSquared ** 2;
    flow.x -= 2 * strength * dx * dz;
    flow.y += strength * (dx * dx - dz * dz);
  }
  return flow;
}
/** Still pond west of the path: an irregular ellipse. */
export const pond = { x: -20, z: 40, rx: 14.25, rz: 10.8 };
/** Normalised pond distance: 1 at the shoreline, below 1 in the water. */
export function pondField(x: number, z: number): number {
  const dx = x - pond.x, dz = z - pond.z, angle = Math.atan2(dz, dx);
  return Math.hypot(dx / pond.rx, dz / pond.rz) / (1 + Math.sin(angle * 3 + 1) * 0.12 + Math.sin(angle * 5) * 0.07);
}
const riverEdge = 0.76;

/** Beaver dam: a straight crest across the river. The river runs toward +z, so the pool lies at lower z and the starved reach at higher z. */
export const damSite = { z: 8 };
export const damState = { progress: 0.9 };
const poolFade = { from: -24, full: -12 };
let riverEdges: Float32Array | null = null;
const edgeStep = 0.25, edgeFrom = -34, edgeTo = 70;
export function setDamProgress(progress: number): void { damState.progress = THREE.MathUtils.clamp(progress, 0, 1); riverEdges = null; }
/** How far the pool stands above the natural river at the dam. */
export function poolRise(progress = damState.progress): number { return 0.08 + 0.22 * progress; }
/** Water-surface shift caused by the dam at a river position: raised behind it, lowered below it. */
export function damLift(z: number): number {
  if (z < damSite.z - 0.5) return poolRise() * THREE.MathUtils.smoothstep(z, poolFade.from, poolFade.full);
  const toTail = THREE.MathUtils.smoothstep(z, damSite.z - 0.5, damSite.z + 0.7);
  return poolRise() * (1 - toTail) - (0.22 * toTail) * Math.exp(-Math.max(0, z - damSite.z - 0.7) / 12);
}
function naturalRiverSurface(z: number): number { return naturalGround(streamCenter(z), z) - 0.32; }
export function riverSurface(z: number): number { return naturalRiverSurface(z) + damLift(z); }
/** Height of the finished dam's crest, a little above the highest the pool will stand. */
export const damCrest = () => naturalRiverSurface(damSite.z) + poolRise(1) + 0.42;
/** The beavers have cleared the bank around their work: no trees or shrubs grow within this circle. */
export const beaverClearing = () => ({ x: streamCenter(damSite.z) - 5, z: damSite.z - 4, radius: 14 });
export function inBeaverClearing(x: number, z: number, margin = 0): boolean { const area = beaverClearing(); return Math.hypot(x - area.x, z - area.z) < area.radius + margin; }
/** Edge of the water on one side of the river: the natural bank, or where the raised or lowered surface meets the real ground. */
export function riverHalfWidth(z: number, side = 1): number {
  const natural = streamHalfWidth(z, side), lift = Math.abs(damLift(z));
  if (z < edgeFrom || z > edgeTo || lift < 0.004) return natural;
  if (!riverEdges) {
    const rows = Math.round((edgeTo - edgeFrom) / edgeStep) + 1;
    riverEdges = new Float32Array(rows * 2);
    for (let row = 0; row < rows; row++) {
      const rowZ = edgeFrom + row * edgeStep, centre = streamCenter(rowZ), level = riverSurface(rowZ), lift = Math.abs(damLift(rowZ));
      for (const [slot, sign] of [[0, -1], [1, 1]] as const) {
        const nat = streamHalfWidth(rowZ, sign);
        let found = 5.5;
        for (let distance = nat * 0.4; distance < 5.5; distance += 0.1) {
          if (groundHeight(centre + sign * distance, rowZ) >= level) { found = distance; break; }
        }
        riverEdges[row * 2 + slot] = nat + (found - nat) * Math.min(1, lift / 0.04);
      }
    }
  }
  const position = (z - edgeFrom) / edgeStep, row = Math.min(Math.floor(position), Math.round((edgeTo - edgeFrom) / edgeStep) - 1), fraction = position - row, slot = side < 0 ? 0 : 1;
  return riverEdges[row * 2 + slot] * (1 - fraction) + riverEdges[(row + 1) * 2 + slot] * fraction;
}
/** Distance to open water, measured so that earlier thresholds tuned for a 0.76 m half-width river still keep clear of the banks. */
export function streamDistance(x: number, z: number): number {
  const river = Math.abs(z) <= streamExtent ? Math.abs(x - streamCenter(z)) - (riverHalfWidth(z, Math.sign(x - streamCenter(z)) || 1) - riverEdge) : Infinity;
  const pondDistance = (pondField(x, z) - 1) * Math.min(pond.rx, pond.rz) + riverEdge;
  return Math.min(river, pondDistance);
}
export const pondSurface = () => naturalGround(pond.x, pond.z) - 0.3;
/** Height of the water surface at a point, or undefined on dry land. */
export function waterSurface(x: number, z: number): number | undefined {
  if (pondField(x, z) < 1) return pondSurface();
  if (Math.abs(z) > streamExtent) return undefined;
  const dx = x - streamCenter(z);
  return Math.abs(dx) < riverHalfWidth(z, Math.sign(dx) || 1) ? riverSurface(z) : undefined;
}
export function waterDepth(x: number, z: number): number {
  const surface = waterSurface(x, z);
  return surface === undefined ? 0 : Math.max(0, surface - groundHeight(x, z));
}
function naturalGround(x: number, z: number): number {
  const outerTerrain = 1 - Math.exp(-((Math.hypot(x, z - 26) / 28) ** 2));
  return Math.sin(x * 0.095) * 0.45 + Math.cos(z * 0.12) * 0.3 + Math.sin((x + z) * 0.19) * 0.13
    + outerTerrain * (3.4 * Math.sin(x * 0.027) * Math.cos(z * 0.031) + 1.7 * Math.sin((x - z) * 0.037));
}
export function groundHeight(x: number, z: number): number {
  let height = naturalGround(x, z), dip = 0;
  if (Math.abs(z) <= streamExtent) {
    const dx = x - streamCenter(z), width = streamHalfWidth(z, Math.sign(dx) || 1);
    dip = 0.95 * Math.exp(-((Math.abs(dx) / (width * 0.96)) ** 2));
  }
  const field = pondField(x, z);
  if (field < 2) {
    const flatten = 1 - THREE.MathUtils.smoothstep(field, 1, 1.9);
    height += (naturalGround(pond.x, pond.z) - height) * flatten;
    dip = Math.max(dip, 0.9 * Math.exp(-((field / 0.95) ** 2)));
  }
  return height - dip;
}

export const trail = new THREE.CatmullRomCurve3([
  new THREE.Vector3(0, 0, 30), new THREE.Vector3(4, 0, 15),
  new THREE.Vector3(-5, 0, 1), new THREE.Vector3(1, 0, -15),
  new THREE.Vector3(16, 0, -22), new THREE.Vector3(25, 0, -8),
  new THREE.Vector3(19, 0, 12), new THREE.Vector3(48, 0, 32),
  new THREE.Vector3(80, 0, 12), new THREE.Vector3(70, 0, -48),
  new THREE.Vector3(30, 0, -78), new THREE.Vector3(-28, 0, -76),
  new THREE.Vector3(-75, 0, -40), new THREE.Vector3(-68, 0, 20),
  new THREE.Vector3(-32, 0, 65), new THREE.Vector3(12, 0, 75),
  new THREE.Vector3(35, 0, 52), new THREE.Vector3(0, 0, 30),
], true, 'catmullrom', 0.4);
const pathSamples = trail.getPoints(600);

export function thickenTreeBase(geometry: THREE.BufferGeometry): void {
  geometry.computeBoundingBox();
  const positions = geometry.getAttribute('position'), bottom = geometry.boundingBox!.min.y;
  const base = new THREE.Vector2(); let count = 0;
  for (let index = 0; index < positions.count; index++) if (positions.getY(index) < bottom + 0.06) { base.x += positions.getX(index); base.y += positions.getZ(index); count++; }
  if (!count) return;
  base.divideScalar(count);
  for (let index = 0; index < positions.count; index++) {
    const height = positions.getY(index) - bottom;
    if (height > 0.7) continue;
    const dx = positions.getX(index) - base.x, dz = positions.getZ(index) - base.y;
    const radius = Math.hypot(dx, dz), angle = Math.atan2(dz, dx);
    const minimum = 0.14 * Math.pow(1 - height / 0.7, 1.4) * (1 + Math.cos(angle * 5) * 0.06);
    if (radius < minimum && radius > 0.00001) positions.setXYZ(index, base.x + dx / radius * minimum, positions.getY(index), base.y + dz / radius * minimum);
  }
  positions.needsUpdate = true; geometry.computeVertexNormals(); geometry.computeBoundingBox(); geometry.computeBoundingSphere();
}

function pathDistance(x: number, z: number): number {
  let nearest = Infinity;
  for (const point of pathSamples) nearest = Math.min(nearest, (point.x - x) ** 2 + (point.z - z) ** 2);
  return Math.sqrt(nearest);
}

export interface ForestAssets {
  glove: THREE.Group;
  hand?: THREE.Group;
  basket: THREE.Group;
}

/** Terrain mesh: fine near the stream, coarse elsewhere, split into forest and meadow groups, with no cracks where detail levels meet. */
export function createTerrainGeometry(): THREE.BufferGeometry {
    const geometry = new THREE.PlaneGeometry(240, 240, 240, 240);
    geometry.rotateX(-Math.PI / 2);
    const terrainPositions = Array.from(geometry.attributes.position.array);
    const terrainUv = Array.from(geometry.attributes.uv.array);
    const refinedIndices: number[] = [];
    const midpointCache = new Map<string, number>();
    const midpoint = (first: number, second: number): number => {
      const key = first < second ? `${first}:${second}` : `${second}:${first}`;
      const cached = midpointCache.get(key); if (cached !== undefined) return cached;
      const index = terrainPositions.length / 3;
      for (let axis = 0; axis < 3; axis++) terrainPositions.push((terrainPositions[first * 3 + axis] + terrainPositions[second * 3 + axis]) / 2);
      terrainUv.push((terrainUv[first * 2] + terrainUv[second * 2]) / 2, (terrainUv[first * 2 + 1] + terrainUv[second * 2 + 1]) / 2);
      midpointCache.set(key, index); return index;
    };
    const subdivide = (first: number, second: number, third: number, depth: number): void => {
      if (!depth) { refinedIndices.push(first, second, third); return; }
      const firstSecond = midpoint(first, second), secondThird = midpoint(second, third), thirdFirst = midpoint(third, first);
      subdivide(first, firstSecond, thirdFirst, depth - 1); subdivide(firstSecond, second, secondThird, depth - 1);
      subdivide(thirdFirst, secondThird, third, depth - 1); subdivide(firstSecond, secondThird, thirdFirst, depth - 1);
    };
    const coarseIndices = geometry.index!;
    const triangleDepth: number[] = [];
    const edgeKey = (first: number, second: number) => first < second ? `${first}:${second}` : `${second}:${first}`;
    const edgeDepths = new Map<string, Set<number>>();
    for (let index = 0; index < coarseIndices.count; index += 3) {
      const corners = [coarseIndices.getX(index), coarseIndices.getX(index + 1), coarseIndices.getX(index + 2)];
      const nearWater = corners.some(vertex => streamDistance(terrainPositions[vertex * 3], terrainPositions[vertex * 3 + 2]) < 2.4);
      const deepWater = corners.every(vertex => streamDistance(terrainPositions[vertex * 3], terrainPositions[vertex * 3 + 2]) < -0.8);
      const depth = nearWater ? (deepWater ? 2 : 3) : 0;
      triangleDepth.push(depth);
      for (let corner = 0; corner < 3; corner++) {
        const key = edgeKey(corners[corner], corners[(corner + 1) % 3]);
        (edgeDepths.get(key) ?? edgeDepths.set(key, new Set()).get(key)!).add(depth);
      }
    }
    // Edges shared by triangles of different detail would crack open (the finer side adds vertices at true ground height), so those edges are kept straight.
    const straightEdges: [number, number][] = [];
    for (const [key, depths] of edgeDepths) if (depths.size > 1) straightEdges.push(key.split(':').map(Number) as [number, number]);
    const coarseVertexCount = terrainPositions.length / 3;
    for (let index = 0; index < coarseIndices.count; index += 3) {
      subdivide(coarseIndices.getX(index), coarseIndices.getX(index + 1), coarseIndices.getX(index + 2), triangleDepth[index / 3]);
    }
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(terrainPositions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(terrainUv, 2));
    geometry.setIndex(refinedIndices);
    geometry.deleteAttribute('normal');
    const positions = geometry.attributes.position;
    const colors: number[] = [];
    const forest = new THREE.Color('#a7b88c');
    const clearing = new THREE.Color('#bdd995');
    for (let index = 0; index < positions.count; index++) {
      const x = positions.getX(index), z = positions.getZ(index);
      positions.setY(index, groundHeight(x, z));
      const color = forest.clone().lerp(clearing, habitatAt(x, z) === 'meadow' ? 1 : 0);
      colors.push(color.r, color.g, color.b);
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const vertexAt = new Map<string, number>();
    for (let index = coarseVertexCount; index < positions.count; index++) vertexAt.set(`${positions.getX(index)},${positions.getZ(index)}`, index);
    const steps = 8;
    for (const [first, second] of straightEdges) {
      for (let step = 1; step < steps; step++) {
        const fraction = step / steps;
        const found = vertexAt.get(`${positions.getX(first) + (positions.getX(second) - positions.getX(first)) * fraction},${positions.getZ(first) + (positions.getZ(second) - positions.getZ(first)) * fraction}`);
        if (found !== undefined) positions.setY(found, positions.getY(first) + (positions.getY(second) - positions.getY(first)) * fraction);
      }
    }
    geometry.computeVertexNormals();
    const forestIndices: number[] = [], meadowIndices: number[] = [];
    const original = geometry.index!;
    for (let index = 0; index < original.count; index += 3) {
      const first = original.getX(index), second = original.getX(index + 1), third = original.getX(index + 2);
      const centerX = (positions.getX(first) + positions.getX(second) + positions.getX(third)) / 3;
      const centerZ = (positions.getZ(first) + positions.getZ(second) + positions.getZ(third)) / 3;
      (habitatAt(centerX, centerZ) === 'meadow' ? meadowIndices : forestIndices).push(first, second, third);
    }
    geometry.setIndex([...forestIndices, ...meadowIndices]);
    geometry.clearGroups();
    geometry.addGroup(0, forestIndices.length, 0);
    geometry.addGroup(forestIndices.length, meadowIndices.length, 1);
  return geometry;
}

export class ForestWorld {
  readonly scene = new THREE.Scene();
  readonly physics = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  readonly obstacles: THREE.Object3D[] = [];
  readonly animals: THREE.Group[] = [];
  readonly wildlife: AnimalInstance[] = [];
  /** Set by the mushroom collection: lets deer and elk find and nibble boletes and fly agarics. */
  mushroomHost: MushroomHost | null = null;
  private readonly mushroomClaims = new Map<number, AnimalInstance>();
  private readonly digDebris = new DigDebris(groundHeight);
  readonly discoveries = new AnimalDiscoveries();
  /** Low outer-branch perches, near enough to eye level that a walker can see the bird. */
  readonly birdPerches: { trunk: THREE.Vector3; position: THREE.Vector3 }[] = [];
  readonly perches: { trunk: THREE.Vector3; position: THREE.Vector3; climb?: { surface: TreeClimbSurface; route: BarkRoute; matrix: THREE.Matrix4; inverse: THREE.Matrix4 } }[] = [];
  encounter: RemoteAnimalKind | 'adder' | null = null;
  disturbances = 0;
  readonly forester = new Forester();
  readonly foresterMesh = createForesterMesh();
  foresterSpeaking = false;
  /** Loudness of the playing recording (0..1) for lip sync; undefined means imitate syllables. */
  foresterMouth: number | undefined;
  private foresterFocus = new THREE.Vector3();
  private foresterYaw = Number.NaN;
  readonly bushes: Bush[] = [];
  acorns!: AcornField;
  onAnimalCall?: (kind: AnimalKind, distance: number, repeats?: number, volume?: number) => void;
  private grass: THREE.InstancedMesh | undefined;
  private bushLayer: BushLayer | undefined;
  private readonly occupiedBushes = new Set<Bush>();
  private sun: THREE.DirectionalLight;
  private elapsed = 0;
  private readonly idleRandom = randomGenerator(4099);
  /** Every tree, adults first then young ones: parallel arrays indexed by tree. */
  private readonly treePositions: THREE.Vector3[] = [];
  private readonly treeMatrices: THREE.Matrix4[] = [];
  private readonly treeRadii: number[] = [];
  private readonly treeModels: TreeModel[] = [];
  private adultTreeCount = 0;
  private readonly treeGroups: { meshes: THREE.InstancedMesh[]; indices: number[] }[] = [];
  private lastCull = -1;
  private lowQuality = false;
  private readonly lastViewPosition = new THREE.Vector3(0, 0, 26);
  private runSeed = Math.floor(Math.random() * 2147483647);
  private streamTexture: THREE.CanvasTexture | null = null;
  private pondTexture: THREE.CanvasTexture | null = null;
  fish: FishLife | null = null;
  turtles: TurtleLife | null = null;
  snakes: SnakeLife | null = null;
  /** Two eagles that hunt rats, frogs and snakes near the walker and feed them to four eaglets in a big nest. */
  eagles: EagleLife | null = null;
  /** Timber lookout tower beside the eyrie, and its climbable ladders. */
  tower: Tower | null = null;
  get ladders(): Ladder[] { return this.tower ? [this.tower.ladder] : []; }
  /** Horizontal direction the walker faces, so the eagles hunt where it can be watched. */
  readonly viewDirection = new THREE.Vector3(0, 0, -1);
  private ratTemplate: { source: THREE.Group; chin: ReturnType<typeof splitRatChin> } | null = null;
  onEagleSound?: (sound: EagleSound, distance: number, volume?: number) => void;
  frogs: FrogLife | null = null;
  beavers: BeaverLife | null = null;
  private riverGeometry: THREE.BufferGeometry | undefined;
  /** Frogs croak at their own pace and go off loudly when the walker draws near; being startled costs the walker nothing with the forester. */
  private readonly frogHooks: FrogHooks = {
    cry: (animal, distance, loud) => this.onAnimalCall?.('frog', distance, 1, loud ? frogLoudness : 1),
    flee: animal => { this.discoveries.discover(animal); },
  };
  private readonly turtleHooks: TurtleHooks = {
    advance: (animal, distance, delta) => advanceAnimalWarning(animal, distance, delta),
    cry: (animal, distance, first) => { if (first) this.disturbances++; this.onAnimalCall?.(animal.kind, distance, 1); },
    flee: animal => { this.discoveries.discover(animal); },
  };
  private readonly rippleUniform = { value: Array.from({ length: 48 }, () => new THREE.Vector4(0, 0, -1, 1)) };
  onFishSplash?: (x: number, y: number, z: number, strength: number) => void;
  private readonly waterTime = { value: 0 };

  constructor() {
    this.scene.background = new THREE.Color('#c7d9d6');
    this.scene.add(this.digDebris.group);
    this.scene.fog = new THREE.FogExp2('#c7d9d6', 0.015);
    this.scene.add(new THREE.HemisphereLight('#e4f2fa', '#63744a', 2.4));
    this.sun = new THREE.DirectionalLight('#fff2d2', 3.2);
    this.sun.position.set(-18, 32, 16);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -23, right: 23, top: 23, bottom: -23, near: 0.5, far: 85 });
    this.sun.shadow.bias = -0.00015;
    this.sun.shadow.normalBias = 0.04;
    this.sun.shadow.radius = 2;
    this.scene.add(this.sun, this.sun.target);
    this.foresterMesh.visible = false;
    this.scene.add(this.foresterMesh);
  }

  async initialize(onProgress: (fraction: number) => void): Promise<ForestAssets> {
    const manager = new THREE.LoadingManager();
    manager.onProgress = (_url, loaded, total) => onProgress(loaded / total);
    const loader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);
    const textures = new THREE.TextureLoader(manager);
    const [treeModels, fern, glove, handModel, basket, rodent, foresterModel, floor, floorNormal, mud, mudNormal, ...shrubs] = await Promise.all([
      loadTreeModels(loader),
      loader.loadAsync('/assets/fern_02/model.glb'),
      loader.loadAsync('/assets/garden_gloves_01/model.glb'),
      loader.loadAsync('/assets/hand/hand.glb'),
      loader.loadAsync('/assets/wicker_basket_01/model.glb'),
      loader.loadAsync('/assets/street_rat/model.glb'),
      loader.loadAsync(FORESTER_MODEL_URL),
      textures.loadAsync('/assets/forest_floor/Diffuse.jpg'),
      textures.loadAsync('/assets/forest_floor/nor_gl.jpg'),
      textures.loadAsync('/assets/brown_mud_leaves_01/Diffuse.jpg'),
      textures.loadAsync('/assets/brown_mud_leaves_01/nor_gl.jpg'),
      ...bushKinds.map(kind => loader.loadAsync(`/assets/${bushSpecies[kind].asset}/model.glb`)),
    ]);
    floor.colorSpace = mud.colorSpace = THREE.SRGBColorSpace;
    for (const map of [floor, floorNormal, mud, mudNormal]) {
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.anisotropy = 4;
    }
    floor.repeat.set(84, 84);
    floorNormal.repeat.set(84, 84);
    mud.repeat.set(1.5, 120);
    mudNormal.repeat.set(1.5, 120);
    this.buildTerrain(floor, floorNormal);
    this.buildPath(mud, mudNormal);
    this.buildStream();
    this.buildVegetation(treeModels, fern.scene);
    this.buildBushes(Object.fromEntries(bushKinds.map((kind, index) => [kind, bushModel(shrubs[index].scene)])) as Record<BushKind, BushModel>);
    attachForesterModel(this.foresterMesh, foresterModel);
    this.buildAcorns();
    this.buildWildlife(rodent.scene);
    this.buildFish();
    this.buildBeavers();
    this.buildEagles();
    return { glove: glove.scene, hand: handModel.scene, basket: basket.scene };
  }

  private buildTerrain(map: THREE.Texture, normalMap: THREE.Texture): void {
    const geometry = createTerrainGeometry();
    const positions = geometry.attributes.position;
    const terrain = new THREE.Mesh(geometry, [
      new THREE.MeshStandardMaterial({ map, normalMap, normalScale: new THREE.Vector2(0.7, 0.7), vertexColors: true, roughness: 1 }),
      new THREE.MeshStandardMaterial({ map: createMeadowTexture(), vertexColors: true, roughness: 1 }),
    ]);
    terrain.receiveShadow = true;
    this.scene.add(terrain);
    this.physics.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(positions.array), new Uint32Array(geometry.index!.array)).setFriction(0.9));
    for (const boundary of [{ x: -110, z: 0, width: 1, depth: 110 }, { x: 110, z: 0, width: 1, depth: 110 }, { x: 0, z: -110, width: 110, depth: 1 }, { x: 0, z: 110, width: 110, depth: 1 }]) {
      this.physics.createCollider(RAPIER.ColliderDesc.cuboid(boundary.width, 20, boundary.depth).setTranslation(boundary.x, 0, boundary.z));
    }
  }

  private buildPath(map: THREE.Texture, normalMap: THREE.Texture): void {
    const positions: number[] = [], uv: number[] = [], indices: number[] = [], colors: number[] = [];
    const across = [-1.22, -1, -0.78, 0.78, 1, 1.22];
    for (let index = 0; index <= 800; index++) {
      const fraction = index / 800;
      const point = trail.getPoint(fraction);
      const tangent = trail.getTangent(fraction);
      const normal = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
      for (const side of across) {
        const width = pathHalfWidth(fraction, Math.sign(side));
        const x = point.x + normal.x * side * width;
        const z = point.z + normal.z * side * width;
        positions.push(x, groundHeight(x, z) + 0.017, z);
        uv.push((side / 1.22 + 1) / 2, fraction);
        colors.push(1, 1, 1, Math.abs(side) > 1.2 ? 0 : Math.abs(side) > 0.9 ? 0.55 : 1);
      }
      if (index < 800) {
        for (let lane = 0; lane < across.length - 1; lane++) {
          const base = index * across.length + lane;
          indices.push(base, base + across.length, base + 1, base + 1, base + across.length, base + across.length + 1);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const path = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map, normalMap, color: '#d4c8b2', roughness: 1, side: THREE.DoubleSide, vertexColors: true, transparent: true, depthWrite: false }));
    path.receiveShadow = true;
    this.scene.add(path);
  }

  private buildVegetation(models: TreeModel[], ferns: THREE.Group): void {
    const random = randomGenerator(1129);
    const transform = new THREE.Object3D();
    const adultModels = (species: string) => models.filter(model => model.species === species && !model.young);
    const youngModels = (species: string) => models.filter(model => model.species === species && model.young);
    const habitatMix = (habitat: string) => habitat === 'dense' ? 'dense' : habitat === 'sparse' ? 'sparse' : 'normal';
    const place = (model: TreeModel, x: number, z: number, scale: number, stretch: number) => {
      transform.position.set(x, groundHeight(x, z) - 0.08, z);
      transform.scale.set(scale, scale * stretch, scale);
      transform.rotation.y = random() * Math.PI * 2;
      transform.updateMatrix();
      this.treePositions.push(transform.position.clone());
      this.treeMatrices.push(transform.matrix.clone());
      this.treeModels.push(model);
      const radius = model.baseRadius * scale;
      this.treeRadii.push(radius);
      const heightHere = Math.min(model.height * scale * stretch, 8);
      this.physics.createCollider(RAPIER.ColliderDesc.cylinder(heightHere / 2, radius).setTranslation(x, groundHeight(x, z) + heightHere / 2, z));
      const trunkTarget = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.25, heightHere, 6), new THREE.MeshBasicMaterial({ visible: false }));
      trunkTarget.position.set(x, groundHeight(x, z) + heightHere / 2, z);
      this.obstacles.push(trunkTarget);
      this.scene.add(trunkTarget);
    };
    for (let attempt = 0; attempt < 10000 && this.treePositions.length < 900; attempt++) {
      const x = (random() - 0.5) * 230, z = (random() - 0.5) * 230;
      const habitat = habitatAt(x, z);
      if (habitat === 'meadow' || streamDistance(x, z) < 2 || pathDistance(x, z) < 2.2 || Math.hypot(x, z - 26) < 4 || inBeaverClearing(x, z)) continue;
      if (random() > (habitat === 'dense' ? 0.98 : habitat === 'sparse' ? 0.10 : 0.54)) continue;
      const spacing = habitat === 'dense' ? 1.8 : habitat === 'sparse' ? 9 : 4.3;
      if (this.treePositions.some(point => Math.hypot(point.x - x, point.z - z) < spacing)) continue;
      const options = adultModels(pickSpecies(x, z, habitatMix(habitat), random()));
      const scale = 0.8 + random() * 0.4;
      place(options[Math.floor(random() * options.length)], x, z, scale, 0.92 + random() * 0.2);
    }
    this.adultTreeCount = this.treePositions.length;
    // Young trees of every species fill the gaps between the adults, in loose thickets.
    for (let attempt = 0, young = 0; attempt < 8000 && young < 420; attempt++) {
      const x = (random() - 0.5) * 230, z = (random() - 0.5) * 230;
      const habitat = habitatAt(x, z);
      if (habitat === 'meadow' || streamDistance(x, z) < 2 || pathDistance(x, z) < 1.8 || Math.hypot(x, z - 26) < 4 || inBeaverClearing(x, z)) continue;
      if (random() > (habitat === 'dense' ? 0.9 : habitat === 'sparse' ? 0.2 : 0.5)) continue;
      if (this.treePositions.some((point, index) => Math.hypot(point.x - x, point.z - z) < (index < this.adultTreeCount ? 2.2 + this.treeRadii[index] : 1.3))) continue;
      const options = youngModels(pickSpecies(x, z, habitatMix(habitat), random()));
      place(options[Math.floor(random() * options.length)], x, z, 0.6 + random() * 0.8, 0.9 + random() * 0.25);
      young++;
    }
    // One instanced mesh per part of each shape; each is culled by distance in update().
    for (const model of models) {
      const indices = this.treeModels.flatMap((other, index) => other === model ? [index] : []);
      if (!indices.length) continue;
      const meshes = model.parts.map(part => {
        const instances = new THREE.InstancedMesh(part.geometry, part.material, indices.length);
        indices.forEach((treeIndex, slot) => instances.setMatrixAt(slot, this.treeMatrices[treeIndex]));
        instances.castShadow = true;
        instances.receiveShadow = true;
        instances.computeBoundingSphere();
        this.scene.add(instances);
        return instances;
      });
      this.treeGroups.push({ meshes, indices });
    }
    // Bird perches and squirrel climbs exist only on the broadleaf shapes that have branch geometry.
    this.treeMatrices.forEach((matrix, index) => {
      if (index >= this.adultTreeCount) return;
      const trunk = this.treePositions[index], model = this.treeModels[index];
      if (Math.abs(trunk.x) >= 103 || Math.abs(trunk.z) >= 103 || remoteDens.some(den => Math.hypot(trunk.x - den.x, trunk.z - den.z) < 32)) return;
      if (model.climb) this.perches.push({ trunk: trunk.clone(), position: model.climb.perch.clone().applyMatrix4(matrix), climb: { surface: model.climb.surface, route: model.climb.route, matrix: matrix.clone(), inverse: matrix.clone().invert() } });
      if (model.birdSpot) this.birdPerches.push({ trunk: trunk.clone(), position: model.birdSpot.clone().applyMatrix4(matrix) });
    });
    const fromStart = (item: { trunk: THREE.Vector3 }) => Math.hypot(item.trunk.x, item.trunk.z - 26);
    this.birdPerches.sort((first, second) => fromStart(first) - fromStart(second));
    this.perches.sort((first, second) => Math.hypot(first.trunk.x, first.trunk.z - 26) - Math.hypot(second.trunk.x, second.trunk.z - 26));
    this.grass = new THREE.InstancedMesh(createGrassGeometry(), new THREE.MeshStandardMaterial({ color: '#6f8c35', roughness: 0.95, side: THREE.DoubleSide }), 75000);
    let grassCount = 0;
    for (let attempt = 0; attempt < 90000 && grassCount < 75000; attempt++) {
      const x = (random() - 0.5) * 225, z = (random() - 0.5) * 225;
      if (streamDistance(x, z) < 0.85 || pathDistance(x, z) < 1.10 || Math.hypot(x, z - 23.4) < 0.6) continue;
      transform.position.set(x, groundHeight(x, z), z);
      transform.rotation.set(0, random() * Math.PI * 2, 0);
      transform.scale.setScalar((0.45 + random() * 0.85) * (habitatAt(x, z) === 'meadow' ? 1.8 : 1));
      transform.updateMatrix();
      this.grass.setMatrixAt(grassCount, transform.matrix);
      this.grass.setColorAt(grassCount, new THREE.Color().setHSL(0.19 + random() * 0.045, 0.30 + random() * 0.2, 0.22 + random() * 0.12));
      grassCount++;
    }
    this.grass.count = grassCount;
    this.grass.receiveShadow = true;
    this.scene.add(this.grass);
    const leaves = new THREE.InstancedMesh(createLeafGeometry(), new THREE.MeshStandardMaterial({ color: '#a1a478', roughness: 1, side: THREE.DoubleSide }), 9000);
    for (let index = 0; index < leaves.count; index++) {
      const x = (random() - 0.5) * 215, z = (random() - 0.5) * 215;
      if (streamDistance(x, z) < 0.85 || habitatAt(x, z) === 'meadow') { leaves.setMatrixAt(index, new THREE.Matrix4().makeScale(0, 0, 0)); continue; }
      transform.position.set(x, groundHeight(x, z) + 0.028, z);
      transform.rotation.set((random() - 0.5) * 0.2, random() * Math.PI * 2, (random() - 0.5) * 0.18);
      transform.scale.setScalar(0.55 + random());
      transform.updateMatrix();
      leaves.setMatrixAt(index, transform.matrix);
      leaves.setColorAt(index, new THREE.Color().setHSL(0.12 + random() * 0.12, 0.26, 0.32 + random() * 0.12));
    }
    leaves.receiveShadow = true;
    this.scene.add(leaves);
    for (let index = 0; index < 130; index++) {
      const x = (random() - 0.5) * 210, z = (random() - 0.5) * 210;
      if (streamDistance(x, z) < 1.2 || habitatAt(x, z) === 'meadow' || pathDistance(x, z) < 1.8 || Math.hypot(x, z - 23.4) < 2) continue;
      const fern = ferns.children[index % ferns.children.length].clone();
      const bounds = new THREE.Box3().setFromObject(fern);
      fern.position.sub(new THREE.Vector3(bounds.getCenter(new THREE.Vector3()).x, bounds.min.y, bounds.getCenter(new THREE.Vector3()).z));
      const group = new THREE.Group();
      group.add(fern);
      group.scale.setScalar(0.8 + random() * 0.8);
      group.position.set(x, groundHeight(x, z), z);
      group.rotation.y = random() * Math.PI * 2;
      this.scene.add(group);
    }
  }

  private buildBushes(models: Record<BushKind, BushModel>): void {
    const meadowEdge = (random: () => number) => {
      const area = meadows[Math.floor(random() * meadows.length)], angle = random() * Math.PI * 2, distance = area.radius + (random() - 0.35) * 7;
      return { x: area.x + Math.cos(angle) * distance, z: area.z + Math.sin(angle) * distance };
    };
    const heights = Object.fromEntries(bushKinds.map(kind => [kind, models[kind].heights])) as Record<BushKind, number[]>;
    this.bushes.push(...planBushes(randomGenerator(2477), heights, {
      propose: (kind, random) => {
        if (kind === 'willow') { const z = (random() - 0.5) * 176; return { x: streamCenter(z) + (random() < 0.5 ? -1 : 1) * (1.8 + random() * 8), z }; }
        if (kind === 'blackthorn' && random() < 0.6) return meadowEdge(random);
        return { x: (random() - 0.5) * 200, z: (random() - 0.5) * 200 };
      },
      accept: (kind, x, z, radius) => {
        if (Math.abs(x) > 100 || Math.abs(z) > 100 || inBeaverClearing(x, z)) return false;
        const habitat = habitatAt(x, z);
        if (habitat === 'meadow' && !(kind === 'blackthorn' && meadows.some(area => Math.hypot(x - area.x, z - area.z) > area.radius - 1.5))) return false;
        if (kind === 'willow' ? streamDistance(x, z) < 1.8 : streamDistance(x, z) < radius * 0.6 + 1.4) return false;
        if (pathDistance(x, z) < radius * 0.8 + 1.2 || Math.hypot(x, z - 26) < 7 + radius * 0.5) return false;
        if (remoteDens.some(den => Math.hypot(x - den.x, z - den.z) < 30)) return false;
        return !this.treePositions.some(tree => Math.hypot(tree.x - x, tree.z - z) < 0.55 + radius * 0.25);
      },
    }));
    this.bushLayer = new BushLayer(this.scene, this.bushes, models, groundHeight);
    const occluder = new THREE.SphereGeometry(1, 12, 8), hidden = new THREE.MeshBasicMaterial({ visible: false });
    for (const bush of this.bushes) {
      const ground = groundHeight(bush.x, bush.z);
      // The dense core blocks the player like a real stem cluster, while the outer foliage can be brushed through.
      this.physics.createCollider(RAPIER.ColliderDesc.cylinder(Math.min(bush.height, 1.2) / 2, bush.radius * 0.2).setTranslation(bush.x, ground + Math.min(bush.height, 1.2) / 2, bush.z));
      const cover = new THREE.Mesh(occluder, hidden);
      cover.scale.set(bush.radius * 0.85, bush.height * 0.5, bush.radius * 0.85);
      cover.position.set(bush.x, ground + bush.height * 0.5, bush.z);
      cover.updateMatrixWorld(true);
      this.obstacles.push(cover); this.scene.add(cover);
    }
  }

  /** One hundred acorns scattered beneath the trees, free of water, bushes, the path and the start clearing. */
  private buildAcorns(): void {
    this.acorns = new AcornField(this.treePositions, groundHeight, (x, z) =>
      Math.abs(x) < 100 && Math.abs(z) < 100 && habitatAt(x, z) !== 'meadow' && streamDistance(x, z) > 1.6 && pathDistance(x, z) > 1.2 && Math.hypot(x, z - 26) > 3
      && !this.bushes.some(bush => Math.hypot(bush.x - x, bush.z - z) < bush.radius + 0.2));
    this.acorns.scatter(randomGenerator(this.runSeed + 211));
    this.acorns.update(0, this.idleRandom);
    this.scene.add(this.acorns.mesh, this.acorns.heaps);
  }

  private buildWildlife(source: THREE.Group): void {
    const chin = splitRatChin(source);
    const bounds = new THREE.Box3().setFromObject(source);
    const center = bounds.getCenter(new THREE.Vector3());
    source.position.sub(new THREE.Vector3(center.x, bounds.min.y, center.z));
    this.ratTemplate = { source, chin };
    for (let index = 0; index < 9; index++) {
      const rodent = new THREE.Group();
      const body = source.clone();
      rodent.add(body);
      if (chin) rodent.userData.jaw = attachRatJaw(body, chin);
      rodent.scale.setScalar(2.1);
      rodent.position.set(7 + index * 5, groundHeight(7 + index * 5, 13 - index * 9), 13 - index * 9);
      this.scene.add(rodent);
      this.animals.push(rodent);
      this.wildlife.push({ kind: 'rodent', mesh: rodent, mood: 'idle', direction: new THREE.Vector3(0, 0, 1), phase: index, home: rodent.position.clone() });
    }
    const placements: { kind: Exclude<AnimalKind, 'rodent'>; x: number; z: number; cow?: boolean }[] = [
      ...Array.from({ length: animalPopulation.slug }, () => ({ kind: 'slug' as const, x: 0, z: 0 })),
      ...Array.from({ length: animalPopulation['orange-slug'] }, () => ({ kind: 'orange-slug' as const, x: 0, z: 0 })),
      ...Array.from({ length: animalPopulation.hare }, () => ({ kind: 'hare' as const, x: 0, z: 0 })),
      { kind: 'red-deer', x: -14, z: 6 }, { kind: 'red-deer', x: -61, z: 27 },
      { kind: 'roe-deer', x: 15, z: -17 }, { kind: 'roe-deer', x: 42, z: -48 }, { kind: 'roe-deer', x: -29, z: 60 },
      { kind: 'elk', x: 30, z: 35 }, { kind: 'elk', x: -45, z: -55 }, { kind: 'elk', x: 55, z: 62, cow: true }, { kind: 'elk-calf', x: 0, z: 0 }, { kind: 'elk-calf', x: 0, z: 0 },
      // Each sow comes with two piglets, placed right after her.
      ...[{ x: -9, z: -8 }, { x: 65, z: -9 }, { x: -68, z: -33 }].flatMap(({ x, z }) => [{ kind: 'wild-boar' as const, x, z }, { kind: 'boar-piglet' as const, x, z }, { kind: 'boar-piglet' as const, x, z }]),
      ...Array.from({ length: animalPopulation['red-fox'] }, () => ({ kind: 'red-fox' as const, x: 0, z: 0 })),
      ...Array.from({ length: animalPopulation['dark-fox'] }, () => ({ kind: 'dark-fox' as const, x: 0, z: 0 })),
      ...remoteDens,
      ...Array.from({ length: animalPopulation.squirrel }, () => ({ kind: 'squirrel' as const, x: 0, z: 0 })),
      ...Array.from({ length: animalPopulation.tortoise }, () => ({ kind: 'tortoise' as const, x: 0, z: 0 })),
      // Hoglets are placed after the adults and stay near the first two of them.
      ...Array.from({ length: animalPopulation.hedgehog }, () => ({ kind: 'hedgehog' as const, x: 0, z: 0 })),
      ...Array.from({ length: animalPopulation['hedgehog-juvenile'] }, () => ({ kind: 'hedgehog-juvenile' as const, x: 0, z: 0 })),
    ];
    const spawnRandom = randomGenerator(this.runSeed + 103);
    let remoteIndex = 0, sow: AnimalInstance | undefined, litter = 0, cow: AnimalInstance | undefined, calves = 0;
    const hedgehogs: AnimalInstance[] = []; let hoglets = 0;
    for (const [index, placement] of placements.entries()) {
      const mesh = createAnimal(placement.kind, { cow: placement.cow });
      if (placement.kind === 'wild-boar') litter = 0;
      const location: { x: number; z: number; bush?: Bush } = placement.kind === 'boar-piglet' && sow
        ? { x: sow.mesh.position.x + Math.sin(++litter * 2.4) * 1.1, z: sow.mesh.position.z + Math.cos(litter * 2.4) * 1.1, bush: sow.resting }
        : placement.kind === 'elk-calf' && cow
        ? { x: cow.mesh.position.x + Math.sin(++calves * 3.1) * 3, z: cow.mesh.position.z + Math.cos(calves * 3.1) * 3 }
        : placement.kind === 'hedgehog-juvenile' && hedgehogs.length
        ? this.hoglet(hedgehogs[hoglets++ % Math.min(2, hedgehogs.length)].mesh.position, spawnRandom)
        : placement.kind === 'hedgehog' && !hedgehogs.length ? this.hedgehogStart(spawnRandom)
        : isRemoteAnimal(placement.kind)
        ? remoteAnimalLocation(remoteIndex++, spawnRandom)
        : placement.kind === 'hare' && !this.wildlife.some(animal => animal.kind === 'hare')
          ? { x: 6 + spawnRandom() * 14, z: 8 + spawnRandom() * 8 }
          : this.animalLocation(placement.kind, spawnRandom);
      mesh.position.set(location.x, groundHeight(location.x, location.z), location.z);
      mesh.rotation.y = index * 1.7;
      mesh.userData.animalKind = placement.kind;
      this.scene.add(mesh);
      this.animals.push(mesh);
      const concealed = isRemoteAnimal(placement.kind);
      mesh.visible = !concealed;
      const instance: AnimalInstance = { kind: placement.kind, mesh, mood: concealed ? 'hidden' : 'idle', direction: new THREE.Vector3(0, 0, 1), phase: index * 1.7, home: mesh.position.clone(), resting: location.bush };
      if (placement.cow) cow = instance;
      if (placement.kind === 'wild-boar') sow = instance; else if (placement.kind === 'boar-piglet') instance.mother = sow;
      if (placement.kind === 'hedgehog') hedgehogs.push(instance);
      else if (placement.kind === 'hedgehog-juvenile') instance.mother = hedgehogs[(hoglets - 1) % Math.min(2, hedgehogs.length)];
      this.wildlife.push(instance);
    }
    for (const animal of this.wildlife.filter(item => item.kind === 'rodent')) {
      const location = this.animalLocation(animal.kind, spawnRandom);
      animal.mesh.position.set(location.x, groundHeight(location.x, location.z), location.z); animal.home.copy(animal.mesh.position); animal.resting = location.bush;
    }
    const usedPerches = new Set<THREE.Vector3>();
    for (const kind of Object.keys(birdSpecies) as (keyof typeof birdSpecies)[]) for (let index = 0; index < 2; index++) {
      const available = this.birdPerchPool().filter(perch => !usedPerches.has(perch.position));
      const mesh = createAnimal(kind), perch = available[Math.floor(spawnRandom() * available.length)];
      usedPerches.add(perch.position);
      mesh.position.copy(perch.position); mesh.rotation.y = spawnRandom() * Math.PI * 2; mesh.userData.animalKind = kind;
      this.scene.add(mesh); this.animals.push(mesh);
      this.wildlife.push({ kind, mesh, mood: 'idle', direction: new THREE.Vector3(0, 0, 1), phase: spawnRandom() * 6, home: perch.position.clone(), nextSongAt: this.elapsed + 1 + spawnRandom() * birdSongInterval * 3 });
    }
    (['robin', 'blackbird', 'great-tit'] as const).forEach((kind, index) => {
      const mesh = createAnimal(kind), spot = this.startBirdSpot(index, spawnRandom);
      mesh.position.copy(spot); mesh.rotation.y = spawnRandom() * Math.PI * 2; mesh.userData.animalKind = kind; mesh.userData.startBird = index;
      this.scene.add(mesh); this.animals.push(mesh);
      this.wildlife.push({ kind, mesh, mood: 'idle', direction: new THREE.Vector3(0, 0, 1), phase: spawnRandom() * 6, home: spot.clone(), nextSongAt: this.elapsed + 2 + spawnRandom() * 6 });
    });
    this.update(0, new THREE.Vector3(0, 0, 26));
  }

  /** Open ground in front of the starting point (player at z=26 looks toward -z), so a few birds are in view from the first seconds. */
  /** Perches birds use: the 60 lowest of the 120 trees nearest the start (falls back to climbing perches). */
  private birdPerchPool(): { trunk: THREE.Vector3; position: THREE.Vector3 }[] {
    const source = this.birdPerches.length ? this.birdPerches : this.perches;
    return source.slice(0, 120).sort((first, second) => first.position.y - groundHeight(first.position.x, first.position.z) - (second.position.y - groundHeight(second.position.x, second.position.z))).slice(0, 60);
  }

  private startBirdSpot(index: number, random: () => number): THREE.Vector3 {
    const ahead = [9, 13, 17][index], side = [-3.5, 4, -1][index];
    for (let attempt = 0; attempt < 40; attempt++) {
      const x = side + (random() - 0.5) * (attempt + 1) * 0.5, z = 26 - ahead - (random() - 0.5) * (attempt + 1) * 0.5;
      const point = new THREE.Vector3(x, groundHeight(x, z), z);
      if (!this.blocksWander(point)) return point;
    }
    return new THREE.Vector3(side, groundHeight(side, 26 - ahead), 26 - ahead);
  }

  /** Slow searching walk for wolves and bears: wanders around the den, or sweeps toward the walker when alerted; returns whether it moved. */
  private prowl(animal: AnimalInstance, delta: number, away: THREE.Vector3, stalking: boolean): boolean {
    const mesh = animal.mesh, state = animal.prowl ??= { pause: 0 };
    if (state.pause > 0) { state.pause -= delta; return false; }
    if (this.idleRandom() < delta * 0.18) { state.pause = 1.2 + this.idleRandom() * 1.8; return false; }
    const toHome = new THREE.Vector3().subVectors(animal.home, mesh.position).setY(0), leash = stalking ? 8 : 5;
    const sweep = Math.sin(this.elapsed * 0.55 + animal.phase) * 0.9;
    let target = stalking ? Math.atan2(-away.x, -away.z) + sweep : animal.phase + this.elapsed * 0.12 + sweep;
    if (toHome.length() > leash) target = Math.atan2(toHome.x, toHome.z);
    let diff = target - mesh.rotation.y;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    mesh.rotation.y += Math.sign(diff) * Math.min(Math.abs(diff), delta * 0.9);
    const speed = stalking ? 1.2 : 0.8;
    const next = mesh.position.clone().add(new THREE.Vector3(Math.sin(mesh.rotation.y), 0, Math.cos(mesh.rotation.y)).multiplyScalar(speed * delta * 3));
    if (Math.abs(next.x) > worldLimit - 1.5 || Math.abs(next.z) > worldLimit - 1.5 || streamDistance(next.x, next.z) < 1.5 || this.treePositions.some(tree => Math.hypot(next.x - tree.x, next.z - tree.z) < 1.4)) {
      mesh.rotation.y += 0.6; state.pause = 0.3; return false;
    }
    mesh.position.x += Math.sin(mesh.rotation.y) * speed * delta; mesh.position.z += Math.cos(mesh.rotation.y) * speed * delta;
    return true;
  }

  private blocksWander(point: THREE.Vector3, from?: THREE.Vector3): boolean {
    return Math.abs(point.x) > worldLimit - 3 || Math.abs(point.z) > worldLimit - 3
      || streamDistance(point.x, point.z) < 1.5
      || remoteDens.some(den => Math.hypot(point.x - den.x, point.z - den.z) < 40)
      || this.treePositions.some(tree => Math.hypot(point.x - tree.x, point.z - tree.z) < 1.1)
      || this.bushes.some(bush => {
        const reach = Math.hypot(point.x - bush.x, point.z - bush.z);
        // An animal already inside a bush may walk outward, never deeper in.
        return reach < bush.radius + 0.3 && (!from || reach < Math.hypot(from.x - bush.x, from.z - bush.z) + 0.001);
      });
  }

  /** Fires one spray of soil and leaves at the snout each time a boar's tusks strike the ground. */
  private throwSoil(animal: AnimalInstance): void {
    const data = animal.mesh.userData, pose = digPose(animal, this.elapsed, animalCallInterval);
    if (!pose) { data.digKey = undefined; return; }
    if (pose.stroke < 0.9 || data.digKey === pose.key) return;
    data.digKey = pose.key;
    const yaw = animal.mesh.rotation.y, reach = animal.kind === 'wild-boar' ? 1.2 : 0.55, point = new THREE.Vector3(animal.mesh.position.x + Math.sin(yaw) * reach, 0, animal.mesh.position.z + Math.cos(yaw) * reach);
    this.digDebris.burst(point, yaw, this.idleRandom, animal.kind === 'wild-boar' ? 1 : 0.5);
  }

  private cry(animal: AnimalInstance, distance: number, repeats = 1): void {
    animal.mesh.userData.callAt = this.elapsed; animal.mesh.userData.callRepeats = repeats;
    this.onAnimalCall?.(animal.kind, distance, repeats);
  }

  /** Tortoises crawl slowly all the time. Close up they stop, nod their head through three cries, then creep to the nearest bush and wait in it. */
  private updateTortoise(animal: AnimalInstance, delta: number, camera: THREE.Vector3): void {
    const mesh = animal.mesh, position = mesh.position;
    const state = animal.tortoise ??= { target: position.clone(), until: 0, hidden: false };
    const away = new THREE.Vector3(position.x - camera.x, 0, position.z - camera.z), distance = away.length();
    const alreadyFleeing = animal.mood === 'fleeing', alreadyWarning = !!animal.warning;
    if (delta > 0 && advanceAnimalWarning(animal, distance, delta)) {
      if (!alreadyWarning) this.disturbances++;
      this.cry(animal, distance); mesh.userData.callIndex = (animal.warning?.calls ?? 1) - 1;
    }
    if (delta > 0 && !alreadyFleeing && animal.mood === 'fleeing') this.discoveries.discover(animal);
    const fleeing = animal.mood === 'fleeing';
    let moving = false, gait = 0.17;
    if (delta > 0 && !animal.warning) {
      if (fleeing) {
        state.leaveAt = undefined;
        if (!state.refuge && !state.hidden) state.refuge = this.tortoiseRefuge(position, camera);
        gait = 0.3;
        if (state.refuge && Math.hypot(state.refuge.x - position.x, state.refuge.z - position.z) < state.refuge.radius * 0.3) state.hidden = true;
        if (!state.hidden) {
          const target = state.refuge ? new THREE.Vector3(state.refuge.x, 0, state.refuge.z) : position.clone().addScaledVector(away.lengthSq() > 0.01 ? away.normalize() : new THREE.Vector3(1, 0, 0), 5);
          moving = this.crawl(animal, target, 0.42, delta, true);
        }
      } else if (state.hidden) {
        state.leaveAt ??= this.elapsed + 15;
        if (this.elapsed >= state.leaveAt) { state.hidden = false; state.refuge = undefined; state.leaveAt = undefined; state.until = 0; animal.home.copy(position); }
      } else {
        state.refuge = undefined;
        if (this.elapsed >= state.until || Math.hypot(state.target.x - position.x, state.target.z - position.z) < 0.4) {
          for (let attempt = 0; attempt < 12; attempt++) {
            const angle = this.idleRandom() * Math.PI * 2, reach = 3 + this.idleRandom() * 11, point = new THREE.Vector3(animal.home.x + Math.sin(angle) * reach, 0, animal.home.z + Math.cos(angle) * reach);
            if (!this.blocksTortoise(point, false)) { state.target.copy(point); break; }
          }
          state.until = this.elapsed + 40 + this.idleRandom() * 40;
        }
        moving = this.crawl(animal, state.target, 0.1, delta, false);
      }
    }
    position.x = THREE.MathUtils.clamp(position.x, -worldLimit + 1, worldLimit - 1); position.z = THREE.MathUtils.clamp(position.z, -worldLimit + 1, worldLimit - 1);
    position.y = groundHeight(position.x, position.z);
    animateAnimal(animal, this.elapsed, moving, gait);
    poseTortoiseHead(mesh, this.elapsed, animal.phase, { moving, fleeing, hidden: state.hidden });
    mesh.userData.mood = animal.mood;
  }

  /**
   * Hedgehogs forage all the time: they walk, sniff the ground and root in the leaf litter. Within a few metres of the walker they stop, face them and snort;
   * closer than a metre they roll into a bristling ball and keep still until the walker has gone.
   */
  private updateHedgehog(animal: AnimalInstance, delta: number, camera: THREE.Vector3): void {
    const mesh = animal.mesh, position = mesh.position;
    const step = advanceHedgehog(animal, { elapsed: this.elapsed, delta, camera, random: this.idleRandom, blocked: point => this.blocksHedgehog(point) });
    if (step.startedHuff || step.startedBall) this.discoveries.discover(animal);
    if (step.cry) this.cry(animal, Math.hypot(position.x - camera.x, position.z - camera.z));
    position.x = THREE.MathUtils.clamp(position.x, -worldLimit + 1, worldLimit - 1); position.z = THREE.MathUtils.clamp(position.z, -worldLimit + 1, worldLimit - 1);
    position.y = groundHeight(position.x, position.z);
    const behavior = animal.hedgehog!;
    animal.mood = behavior.mode === 'huff' || behavior.mode === 'ball' ? 'alert' : 'idle';
    poseHedgehog(mesh, this.elapsed, behavior, step.moving);
    mesh.userData.mood = animal.mood;
  }

  private blocksHedgehog(point: THREE.Vector3): boolean {
    return Math.abs(point.x) > worldLimit - 2 || Math.abs(point.z) > worldLimit - 2 || streamDistance(point.x, point.z) < 2.5 || pondField(point.x, point.z) < 1.15
      || this.treePositions.some(tree => Math.hypot(point.x - tree.x, point.z - tree.z) < 0.7)
      || this.bushes.some(bush => Math.hypot(point.x - bush.x, point.z - bush.z) < bush.radius + 0.15);
  }

  /** The first hedgehog lives close to the start, so the walker meets it early. */
  private hedgehogStart(random: () => number): { x: number; z: number } {
    for (let attempt = 0; attempt < 40; attempt++) {
      const x = -16 + random() * 10, z = 6 + random() * 12;
      if (!this.blocksHedgehog(new THREE.Vector3(x, 0, z))) return { x, z };
    }
    return { x: -10, z: 12 };
  }

  private hoglet(mother: THREE.Vector3, random: () => number): { x: number; z: number } {
    for (let attempt = 0; attempt < 20; attempt++) {
      const angle = random() * Math.PI * 2, reach = 0.8 + random() * 1.2, x = mother.x + Math.sin(angle) * reach, z = mother.z + Math.cos(angle) * reach;
      if (!this.blocksHedgehog(new THREE.Vector3(x, 0, z))) return { x, z };
    }
    return { x: mother.x + 1, z: mother.z };
  }

  private blocksTortoise(point: THREE.Vector3, fleeing: boolean): boolean {
    return Math.abs(point.x) > worldLimit - 2 || Math.abs(point.z) > worldLimit - 2 || streamDistance(point.x, point.z) < (fleeing ? 1.2 : 6)
      || this.treePositions.some(tree => Math.hypot(point.x - tree.x, point.z - tree.z) < 0.8)
      || (!fleeing && this.bushes.some(bush => Math.hypot(point.x - bush.x, point.z - bush.z) < bush.radius + 0.2));
  }

  /** Turns slowly toward `target` and steps forward when roughly facing it. Returns true when it moved. */
  private crawl(animal: AnimalInstance, target: THREE.Vector3, speed: number, delta: number, fleeing: boolean): boolean {
    const mesh = animal.mesh, position = mesh.position, toTarget = new THREE.Vector3(target.x - position.x, 0, target.z - position.z);
    if (toTarget.length() < 0.15) return false;
    const difference = Math.atan2(Math.sin(Math.atan2(toTarget.x, toTarget.z) - mesh.rotation.y), Math.cos(Math.atan2(toTarget.x, toTarget.z) - mesh.rotation.y));
    mesh.rotation.y += Math.sign(difference) * Math.min(Math.abs(difference), delta * (fleeing ? 1.3 : 0.7));
    if (Math.abs(difference) > 0.8) return false;
    const next = position.clone().add(new THREE.Vector3(Math.sin(mesh.rotation.y), 0, Math.cos(mesh.rotation.y)).multiplyScalar(speed * delta));
    if (this.blocksTortoise(next, fleeing)) { if (animal.tortoise) animal.tortoise.until = 0; mesh.rotation.y += delta * 1.1; return false; }
    position.x = next.x; position.z = next.z;
    return true;
  }

  private tortoiseRefuge(position: THREE.Vector3, camera: THREE.Vector3): Bush | undefined {
    const own = Math.hypot(position.x - camera.x, position.z - camera.z);
    let best: Bush | undefined, bestScore = Infinity;
    for (const bush of this.bushes) {
      if (bush.radius < 0.8) continue;
      const gap = Math.hypot(bush.x - position.x, bush.z - position.z); if (gap > 60) continue;
      // Never creep toward the walker: only bushes on the far side count.
      if (Math.hypot(bush.x - camera.x, bush.z - camera.z) < own + 1) continue;
      if (gap < bestScore) { bestScore = gap; best = bush; }
    }
    return best;
  }

  private updateBird(animal: AnimalInstance, delta: number, camera: THREE.Vector3): void {
    const position = animal.mesh.position;
    const distance = Math.hypot(position.x - camera.x, position.z - camera.z);
    if (delta > 0 && !animal.flight) {
      // Like every other animal: watch, call three times, and only then take off.
      const alreadyWarning = !!animal.warning;
      if (advanceAnimalWarning(animal, distance, delta)) {
        if (!alreadyWarning) this.disturbances++;
        this.cry(animal, distance);
      }
      if (animal.mood === 'fleeing' && !animal.warning) {
        const target = this.birdPerchPool().filter(perch => Math.hypot(perch.position.x - camera.x, perch.position.z - camera.z) > animalRules[animal.kind].safe && perch.position.distanceTo(position) > 12).sort((first, second) => first.position.distanceToSquared(position) - second.position.distanceToSquared(position))[0];
        if (target) {
          const away = position.clone().sub(camera).setY(0).normalize();
          const curve = new THREE.CatmullRomCurve3([position.clone(), position.clone().addScaledVector(away, 5).add(new THREE.Vector3(0, 3, 0)), target.position.clone().add(new THREE.Vector3(0, 2.5, 0)), target.position.clone()]);
          animal.flight = { curve, progress: 0, duration: Math.max(2, curve.getLength() / animalRules[animal.kind].speed) };
          this.discoveries.discover(animal);
        }
      }
    }
    if (animal.flight) {
      animal.mesh.userData.baseYaw = animal.mesh.userData.perchY = undefined;
      animal.flight.progress = Math.min(1, animal.flight.progress + delta / animal.flight.duration);
      position.copy(animal.flight.curve.getPoint(animal.flight.progress));
      const tangent = animal.flight.curve.getTangent(animal.flight.progress); animal.mesh.rotation.y = Math.atan2(tangent.x, tangent.z);
      if (animal.flight.progress === 1) { animal.home.copy(position); animal.flight = undefined; animal.mood = 'idle'; }
    } else if (delta > 0) {
      const stance = birdIdleStance(this.elapsed, animal.phase);
      animal.mesh.rotation.y = (animal.mesh.userData.baseYaw ??= animal.mesh.rotation.y - stance.yaw) + stance.yaw;
      position.y = (animal.mesh.userData.perchY ??= position.y) + stance.hop;
    }
    if (delta > 0 && this.elapsed >= (animal.nextSongAt ?? birdSongInterval)) {
      animal.nextSongAt = this.elapsed + birdSongDelay();
      if (!animal.flight && !animal.warning && distance < 60) this.cry(animal, distance);
    }
    animateAnimal(animal, this.elapsed, !!animal.flight); animal.mesh.userData.mood = animal.mood;
  }

  private updateSquirrel(animal: AnimalInstance, delta: number, camera: THREE.Vector3): void {
    const position = animal.mesh.position;
    const state = animal.squirrel ??= { state: 'ground', trunk: new THREE.Vector3(), perch: new THREE.Vector3(), calls: 0, nextCallAt: 0 };
    let moving = false;
    const distance = Math.hypot(position.x - camera.x, position.z - camera.z);
    if (delta > 0 && state.state === 'ground' && distance < animalRules.squirrel.flee) {
      const target = this.perches.filter(perch => perch.climb && Math.hypot(perch.trunk.x - camera.x, perch.trunk.z - camera.z) > distance + 3).sort((first, second) => first.trunk.distanceToSquared(position) - second.trunk.distanceToSquared(position))[0];
      if (target) {
        abandonForage(animal, { field: this.acorns, elapsed: this.elapsed, random: this.idleRandom });
        state.climb = { ...target.climb!, segment: 0, progress: 0 }; state.descending = false;
        const first = target.climb!.route.points[0], normal = first.normal.clone().applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(target.climb!.matrix)).setY(0).normalize();
        state.trunk.copy(first.position).applyMatrix4(target.climb!.matrix).addScaledVector(normal, 0.22);
        state.perch.copy(target.position); state.state = 'running'; animal.mood = 'fleeing'; this.disturbances++; this.discoveries.discover(animal);
      }
    }
    const travel = (target: THREE.Vector3, speed: number) => {
      const direction = target.clone().sub(position), remaining = direction.length();
      if (remaining > 0.01) { direction.normalize(); position.addScaledVector(direction, Math.min(remaining, speed * delta)); animal.mesh.rotation.y = Math.atan2(direction.x, direction.z); moving = true; }
      return remaining <= speed * delta + 0.01;
    };
    if (state.state === 'running') {
      const target = state.trunk.clone(); target.y = position.y;
      if (travel(target, 3.2)) { state.state = 'climbing'; position.copy(state.trunk); }
      else position.y = groundHeight(position.x, position.z);
    } else if ((state.state === 'climbing' || state.state === 'branch') && state.climb) {
      const climb = state.climb, points = climb.route.points;
      let remaining = delta * (state.state === 'climbing' ? 1.5 : 1.1);
      while (remaining > 0 && climb.segment < points.length - 1) {
        const first = points[climb.segment].position.clone().applyMatrix4(climb.matrix), next = points[climb.segment + 1].position.clone().applyMatrix4(climb.matrix);
        const length = Math.max(0.00001, first.distanceTo(next)), step = Math.min(remaining, length * (1 - climb.progress));
        climb.progress += step / length; remaining -= step;
        if (climb.progress >= 0.99999) { climb.segment++; climb.progress = 0; }
      }
      const nextIndex = Math.min(climb.segment + 1, points.length - 1);
      const desired = points[climb.segment].position.clone().lerp(points[nextIndex].position, climb.progress);
      const contact = climb.surface.closestPoint(desired);
      const normal = contact.normal.clone().applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(climb.matrix)).normalize();
      const bark = contact.position.clone().applyMatrix4(climb.matrix);
      const onTrunk = state.descending ? climb.segment >= climb.route.branchIndex : climb.segment < climb.route.branchIndex;
      state.state = onTrunk ? 'climbing' : 'branch';
      if (state.state === 'climbing') {
        position.copy(bark).addScaledVector(normal, 0.22);
        for (let attempt = 0; attempt < 3; attempt++) {
          const nearest = climb.surface.closestPoint(position.clone().applyMatrix4(climb.inverse), climb.matrix);
          const wood = nearest.position.applyMatrix4(climb.matrix), away = position.clone().sub(wood), clearance = away.length();
          if (clearance >= 0.105) break;
          const outward = nearest.normal.clone().applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(climb.matrix)).normalize();
          if (clearance < 0.00001 || away.dot(outward) < 0) {
            position.copy(wood).addScaledVector(outward, 0.105);
          } else position.addScaledVector(away.normalize(), 0.105 - clearance);
        }
        const inward = normal.clone().negate(), up = new THREE.Vector3(0, 1, 0).addScaledVector(inward, -inward.y).normalize();
        if (up.lengthSq() < 0.5) up.set(0, 1, 0);
        const right = up.clone().cross(inward).normalize(); up.copy(inward).cross(right).normalize();
        animal.mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, inward));
      } else {
        const top = climb.surface.topPoint(desired);
        position.copy(top ? top.position.applyMatrix4(climb.matrix) : bark).add(new THREE.Vector3(0, 0.012, 0));
        const tangent = points[nextIndex].position.clone().sub(points[climb.segment].position).transformDirection(climb.matrix);
        animal.mesh.rotation.set(0, Math.atan2(tangent.x, tangent.z), 0);
      }
      moving = true;
      if (climb.segment === points.length - 1) {
        animal.mesh.rotation.set(0, animal.mesh.rotation.y, 0);
        if (state.descending) {
          // Back on the forest floor: calm again and ready to forage from wherever it landed.
          state.state = 'ground'; state.descending = false; state.climb = undefined; state.calls = 0; state.forage = undefined; animal.mood = 'idle';
          position.y = groundHeight(position.x, position.z); animal.home.copy(position); animal.wander = undefined;
        } else { state.state = 'perched'; state.perchedAt = this.elapsed; animal.mood = 'alert'; position.copy(state.perch); }
      }
    } else if (state.state === 'branch') {
      if (travel(state.perch, 1.1)) { state.state = 'perched'; animal.mood = 'alert'; }
    } else if (state.state === 'perched') {
      animal.mesh.rotation.y = Math.atan2(camera.x - position.x, camera.z - position.z);
      // Once the walker has been gone a while the squirrel climbs back down the way it came.
      if (delta > 0 && state.climb && distance > 26 && this.elapsed - (state.perchedAt ?? this.elapsed) > 10) {
        const { route } = state.climb, N = route.points.length;
        state.climb = { ...state.climb, route: { points: route.points.slice().reverse(), branchIndex: N - 1 - route.branchIndex }, segment: 0, progress: 0 };
        state.descending = true; state.state = 'branch'; animal.mood = 'idle';
      }
    } else if (state.state === 'ground') {
      const forageContext = {
        field: this.acorns, elapsed: this.elapsed, delta, random: this.idleRandom, calm: distance > animalRules.squirrel.flee + 2 && animal.mood === 'idle',
        blocked: (point: THREE.Vector3) => Math.abs(point.x) > worldLimit - 3 || Math.abs(point.z) > worldLimit - 3 || streamDistance(point.x, point.z) < 1.3
          || this.treePositions.some(tree => Math.hypot(point.x - tree.x, point.z - tree.z) < 0.85) || this.bushes.some(bush => Math.hypot(point.x - bush.x, point.z - bush.z) < bush.radius * 0.5),
      };
      const foraging = delta > 0 && this.acorns ? advanceForage(animal, forageContext) : undefined;
      moving = foraging ?? advanceIdleWander(animal, this.elapsed, delta, this.idleRandom, point => point.distanceTo(animal.home) > 6 || this.blocksWander(point));
      position.y = groundHeight(position.x, position.z);
    }
    if (delta > 0 && state.state === 'perched' && state.calls === 0) {
      state.calls = animalWarningCalls;
      this.cry(animal, distance, animalWarningCalls);
    }
    animal.mesh.userData.state = state.state;
    animateAnimal(animal, this.elapsed, moving);
  }

  update(delta: number, cameraPosition: THREE.Vector3): void {
    this.lastViewPosition.copy(cameraPosition);
    this.elapsed += delta;
    this.waterTime.value = this.elapsed;
    this.fish?.update(delta, cameraPosition);
    this.acorns?.update(this.elapsed, this.idleRandom);
    this.digDebris.update(delta);
    this.turtles?.update(delta, cameraPosition, this.turtleHooks);
    this.beavers?.update(delta, cameraPosition, this.turtleHooks);
    this.snakes?.update(delta, cameraPosition, this.turtleHooks);
    this.frogs?.update(delta, cameraPosition, this.frogHooks);
    if (this.eagles) { this.eagles.facing.copy(this.viewDirection); this.eagles.update(delta, cameraPosition); }
    if (this.streamTexture) this.streamTexture.offset.y -= delta * 0.035;
    if (this.pondTexture) { this.pondTexture.offset.x += delta * 0.004; this.pondTexture.offset.y += delta * 0.0025; }
    for (const animal of this.wildlife) {
      if (isBird(animal.kind)) { this.updateBird(animal, delta, cameraPosition); continue; }
      if (animal.kind === 'squirrel') { this.updateSquirrel(animal, delta, cameraPosition); continue; }
      if (animal.kind === 'pond-turtle' || animal.kind === 'frog' || animal.kind === 'beaver' || isSnake(animal.kind)) continue;
      if (animal.mother) {
        // Piglets stay with their mother: she is their home, and they lie down where she lies.
        animal.home.copy(animal.mother.mesh.position);
        if (animal.mother.mood === 'idle' || animal.mother.mood === 'alert') animal.resting = animal.mother.resting;
      }
      if (animal.kind === 'tortoise') { this.updateTortoise(animal, delta, cameraPosition); continue; }
      if (isHedgehog(animal.kind)) { this.updateHedgehog(animal, delta, cameraPosition); continue; }
      const position = animal.mesh.position;
      const away = new THREE.Vector3(position.x - cameraPosition.x, 0, position.z - cameraPosition.z);
      const distance = away.length();
      if (animal.browse && animal.browse.task !== 'idle' && animal.mood !== 'idle') abandonBrowse(animal, { claims: this.mushroomClaims, elapsed: this.elapsed, random: this.idleRandom });
      if (animal.rooting && animal.rooting.task !== 'idle' && animal.mood !== 'idle') abandonRooting(animal, { field: this.acorns, elapsed: this.elapsed, random: this.idleRandom });
      const alreadyFleeing = animal.mood === 'fleeing';
      const alreadyWarning = !!animal.warning;
      if (delta > 0 && advanceAnimalWarning(animal, distance, delta)) {
        if (!alreadyWarning && !isRemoteAnimal(animal.kind)) this.disturbances++;
        if (isRemoteAnimal(animal.kind)) this.discoveries.discover(animal);
        this.cry(animal, distance);
      }
      if (delta > 0 && !alreadyFleeing && animal.mood === 'fleeing') this.discoveries.discover(animal);
      if (delta > 0 && isSlug(animal.kind) && distance < 1.2) this.discoveries.discover(animal);
      if (isRemoteAnimal(animal.kind)) {
        // Far away they patrol near the den, nearer they stalk toward the walker sniffing and scanning, and only close up do they face and roar.
        const rule = animalRules[animal.kind];
        const searching = animal.mood === 'alert' || (animal.mood === 'hidden' && distance < rule.alert + 16);
        animal.mesh.visible = animal.mood !== 'hidden' || searching;
        const walkingNow = searching && delta > 0 && this.prowl(animal, delta, away, animal.mood === 'alert');
        if (animal.mood === 'roaring') {
          const diff = Math.atan2(Math.sin(Math.atan2(-away.x, -away.z) - animal.mesh.rotation.y), Math.cos(Math.atan2(-away.x, -away.z) - animal.mesh.rotation.y));
          animal.mesh.rotation.y += delta > 0 ? Math.sign(diff) * Math.min(Math.abs(diff), delta * 3) : diff;
        }
        if (animal.warning?.complete && delta > 0) this.encounter ??= animal.kind;
        animal.mesh.position.y = groundHeight(animal.mesh.position.x, animal.mesh.position.z);
        animateAnimal(animal, this.elapsed, walkingNow, 0.45);
        animal.mesh.userData.mood = animal.mood;
        continue;
      }
      let moving = false, walking = false;
      if (isSlug(animal.kind)) {
        // Slugs wander: the heading drifts slowly and the glide pauses and resumes.
        if (delta > 0) animal.phase += Math.sin(this.elapsed * 0.17 + animal.phase * 5) * delta * 0.35;
        const glide = 0.15 + 0.85 * Math.max(0, Math.sin(this.elapsed * 0.4 + animal.phase * 3));
        position.x += Math.sin(animal.phase) * animalRules.slug.speed * glide * delta;
        position.z += Math.cos(animal.phase) * animalRules.slug.speed * glide * delta;
        animal.mesh.rotation.y = animal.phase;
      } else if (animal.mood === 'fleeing') {
        animal.wander = undefined;
        const preferred = animalMovement(animal.kind, animal.mood, away, this.elapsed, animal.phase);
        if (!alreadyFleeing) animal.direction.copy(preferred.direction);
        away.normalize();
        if (away.lengthSq() < 0.5) away.set(Math.sin(animal.phase), 0, Math.cos(animal.phase));
        let best: THREE.Vector3 | undefined;
        let bestScore = -Infinity;
        for (const angle of [0, -0.5, 0.5, -1, 1, -1.6, 1.6, -2.2, 2.2]) {
          const direction = preferred.direction.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
          const candidate = position.clone().addScaledVector(direction, 2.2);
          // Escape over land: never head into the river or pond, and look far enough ahead to turn along the shore.
          if ([1, 2.2, 4].some(reach => streamDistance(position.x + direction.x * reach, position.z + direction.z * reach) < 1.3)) continue;
          if (Math.abs(candidate.x) > worldLimit - 2 || Math.abs(candidate.z) > worldLimit - 2) continue;
          if (remoteDens.some(den => Math.hypot(candidate.x - den.x, candidate.z - den.z) < 40)) continue;
          if (this.treePositions.some(tree => Math.hypot(candidate.x - tree.x, candidate.z - tree.z) < 0.95)) continue;
          const habitat = habitatAt(candidate.x, candidate.z);
          const cover = animal.kind !== 'red-deer' && !isElk(animal.kind) && bushAt(this.bushes, candidate.x, candidate.z, 0.7) ? 0.8 : 0;
          const score = direction.dot(preferred.direction) * 4 + direction.dot(away) + (habitat === 'dense' ? 0.3 : 0) + cover;
          if (score > bestScore) { bestScore = score; best = direction; }
        }
        if (best) {
          animal.direction.lerp(best, Math.min(1, delta * 7)).normalize();
          const before = position.clone();
          position.addScaledVector(animal.direction, preferred.speed * delta);
          if (streamDistance(position.x, position.z) < 1.1) position.copy(before);
          animal.mesh.rotation.y = Math.atan2(animal.direction.x, animal.direction.z);
          moving = true;
        }
      } else if (animal.mood === 'alert') {
        animal.mesh.rotation.y = Math.atan2(-away.x, -away.z);
        animal.wander = undefined;
      } else {
        // Animals lying in a bush get up after a while and go about their day.
        if (animal.resting && delta > 0) {
          const until = (animal.mesh.userData.restUntil as number | undefined) ?? (animal.mesh.userData.restUntil = this.elapsed + 5 + this.idleRandom() * 12);
          if (this.elapsed >= until) { animal.resting = undefined; animal.mesh.userData.restUntil = undefined; }
        }
        if (!animal.resting) {
          const from = position.clone();
          const digging = !!animal.rooting && animal.rooting.task !== 'idle';
          const browsing = delta > 0 && !digging && this.mushroomHost && isBrowser(animal.kind)
            ? advanceBrowse(animal, { host: this.mushroomHost, claims: this.mushroomClaims, elapsed: this.elapsed, delta, random: this.idleRandom, calm: distance > animalRules[animal.kind].alert + 4 && animal.mood === 'idle', blocked: point => this.blocksWander(point, from) })
            : undefined;
          const rooting = delta > 0 && browsing === undefined && animal.kind === 'wild-boar'
            ? advanceRooting(animal, { field: this.acorns, elapsed: this.elapsed, delta, random: this.idleRandom, calm: distance > animalRules[animal.kind].alert + 4 && animal.mood === 'idle', blocked: point => this.blocksWander(point, from) })
            : undefined;
          walking = browsing ?? rooting ?? advanceIdleWander(animal, this.elapsed, delta, this.idleRandom, point => this.blocksWander(point, from));
        }
      }
      position.x = THREE.MathUtils.clamp(position.x, -worldLimit + 1, worldLimit - 1);
      position.z = THREE.MathUtils.clamp(position.z, -worldLimit + 1, worldLimit - 1);
      position.y = groundHeight(position.x, position.z) + (moving ? (isFox(animal.kind) ? Math.max(0, Math.sin(this.elapsed * foxBoundRate + 0.9)) * 0.24 : Math.abs(Math.sin(this.elapsed * 13 + animal.phase)) * (animal.kind === 'hare' ? 0.12 : 0.035)) : 0);
      if (animal.mood === 'fleeing') animal.resting = undefined;
      else if (alreadyFleeing && animal.mood === 'idle' && !isSlug(animal.kind) && animal.kind !== 'red-deer' && !isElk(animal.kind)) animal.resting = bushAt(this.bushes, position.x, position.z, 0.7);
      this.poseResting(animal, delta);
      this.throwSoil(animal);
      animateAnimal(animal, this.elapsed, moving || walking, walking && !moving ? 0.4 : 1);
      animal.mesh.userData.mood = animal.mood;
    }
    if (this.elapsed - this.lastCull > 0.6) {
      this.lastCull = this.elapsed;
      const range = this.lowQuality ? 38 : 62;
      for (const group of this.treeGroups) {
        let visible = 0;
        for (const index of group.indices) {
          if (this.treePositions[index].distanceTo(cameraPosition) >= range) continue;
          for (const mesh of group.meshes) mesh.setMatrixAt(visible, this.treeMatrices[index]);
          visible++;
        }
        for (const mesh of group.meshes) { mesh.count = visible; mesh.instanceMatrix.needsUpdate = true; }
      }
      this.bushLayer?.cull(cameraPosition, this.lowQuality);
    }
    this.sun.target.position.set(cameraPosition.x, 0, cameraPosition.z);
    this.sun.position.set(cameraPosition.x - 18, 32, cameraPosition.z + 16);
    this.sun.target.updateMatrixWorld();
  }

  // Animals that hide in a bush lie flat while undisturbed and stand up the moment they bolt.
  private poseResting(animal: AnimalInstance, delta: number): void {
    const stored = animal.mesh.userData.restBaseScale as number | undefined;
    const base = stored ?? animal.mesh.scale.y;
    animal.mesh.userData.restBaseScale = base;
    const lying = !!animal.resting && (animal.mood === 'idle' || animal.mood === 'alert');
    const target = base * (lying ? 0.72 : 1);
    animal.mesh.scale.y = delta > 0 ? THREE.MathUtils.lerp(animal.mesh.scale.y, target, 1 - Math.exp(-delta * 6)) : target;
  }

  setQuality(low: boolean): void {
    this.lowQuality = low;
    this.lastCull = -1;
    this.sun.castShadow = !low;
    if (this.eagles) this.eagles.nestRange = low ? 34 : 58;
    if (this.grass) this.grass.count = low ? 23000 : 75000;
    this.update(0, this.lastViewPosition);
  }

  resetWildlife(): void {
    this.discoveries.reset();
    this.runSeed = (this.runSeed + 1 + Math.floor(Math.random() * 2147483646)) % 2147483647;
    const random = randomGenerator(this.runSeed + 103);
    this.encounter = null;
    this.mushroomClaims.clear();
    this.disturbances = 0;
    this.forester.reset();
    this.foresterMesh.visible = false; this.foresterSpeaking = false; this.foresterYaw = Number.NaN; this.foresterJump = null; this.foresterAir = 0; this.foresterSide = 0; this.foresterSpeed = 0; this.foresterHeading = Number.NaN;
    let remoteIndex = 0;
    let hareIndex = 0, hedgehogIndex = 0;
    const usedPerches = new Set<THREE.Vector3>();
    this.occupiedBushes.clear();
    this.turtles?.reset(); this.snakes?.reset(); this.frogs?.reset(); this.beavers?.reset(); this.eagles?.reset(this.lastViewPosition);
    this.acorns?.scatter(random);
    for (const animal of this.wildlife) {
      if (animal.kind === 'pond-turtle' || animal.kind === 'frog' || animal.kind === 'beaver' || isSnake(animal.kind)) continue;
      if (isBird(animal.kind)) {
        const startIndex = animal.mesh.userData.startBird as number | undefined;
        if (startIndex !== undefined) {
          const spot = this.startBirdSpot(startIndex, random);
          animal.mesh.position.copy(spot); animal.home.copy(spot); animal.flight = undefined; animal.mood = 'idle'; animal.mesh.userData.baseYaw = animal.mesh.userData.perchY = undefined; animal.nextSongAt = this.elapsed + 2 + random() * 6; continue;
        }
        const available = this.birdPerchPool().filter(perch => perch.position.distanceTo(animal.home) > 1 && !usedPerches.has(perch.position));
        const perch = available[Math.floor(random() * available.length)];
        usedPerches.add(perch.position);
        animal.mesh.position.copy(perch.position); animal.home.copy(perch.position); animal.flight = undefined; animal.mood = 'idle'; animal.mesh.userData.baseYaw = animal.mesh.userData.perchY = undefined; animal.nextSongAt = this.elapsed + 1 + random() * birdSongInterval * 3; continue;
      }
      const den = isRemoteAnimal(animal.kind) ? remoteDens[remoteIndex++] : null;
      const mother = animal.mother?.mesh.position;
      const location: { x: number; z: number; bush?: Bush } = mother ? { x: mother.x + Math.sin(animal.phase * 3.1) * 1.1, z: mother.z + Math.cos(animal.phase * 3.1) * 1.1, bush: animal.mother!.resting }
        : den ? remoteAnimalLocation(remoteIndex - 1, random)
        : animal.kind === 'hedgehog' && hedgehogIndex++ === 0 ? this.hedgehogStart(random)
        : animal.kind === 'hare' && hareIndex++ === 0 ? { x: 6 + random() * 14, z: 8 + random() * 8 } : this.animalLocation(animal.kind, random);
      animal.phase = random() * Math.PI * 2;
      animal.home.set(location.x, groundHeight(location.x, location.z), location.z);
      animal.mesh.position.copy(animal.home);
      animal.resting = location.bush;
      animal.mesh.rotation.y = animal.phase;
      animal.mood = isRemoteAnimal(animal.kind) ? 'hidden' : 'idle';
      this.poseResting(animal, 0);
      animal.warning = undefined;
      abandonBrowse(animal, { claims: this.mushroomClaims, elapsed: this.elapsed, random: random });
      animal.browse = undefined; abandonRooting(animal, { field: this.acorns, elapsed: this.elapsed, random }); animal.rooting = undefined;
      animal.squirrel = undefined; animal.tortoise = undefined; animal.hedgehog = undefined; animal.wander = undefined; animal.mesh.rotation.x = 0;
      animal.mesh.visible = !isRemoteAnimal(animal.kind);
      animal.direction.set(0, 0, 1);
      animateAnimal(animal, 0, false);
      if (isHedgehog(animal.kind)) poseHedgehog(animal.mesh, 0, newHedgehogBehavior(animal.home, 0), false);
    }
  }

  private bushShelter(kind: AnimalKind, random: () => number): { x: number; z: number; bush: Bush } | null {
    const chance = kind === 'hare' ? 0.75 : kind === 'roe-deer' || kind === 'wild-boar' ? 0.85 : kind === 'rodent' ? 0.7 : 0;
    if (!chance || random() >= chance) return null;
    const minimum = kind === 'wild-boar' ? 1.5 : kind === 'roe-deer' ? 1.3 : kind === 'hare' ? 1 : 0.8;
    const candidates = this.bushes.filter(bush => !this.occupiedBushes.has(bush) && bush.radius >= minimum && bush.radius >= bushSpecies[bush.kind].minHideRadius * 0.9
      && !remoteDens.some(den => Math.hypot(bush.x - den.x, bush.z - den.z) < 48));
    if (!candidates.length) return null;
    const bush = candidates[Math.floor(random() * candidates.length)];
    this.occupiedBushes.add(bush);
    return { x: bush.x + (random() - 0.5) * bush.radius * 0.3, z: bush.z + (random() - 0.5) * bush.radius * 0.3, bush };
  }

  private animalLocation(kind: AnimalKind, random: () => number): { x: number; z: number; bush?: Bush } {
    if (isRemoteAnimal(kind)) {
      const den = remoteDens.find(item => item.kind === kind)!;
      return { x: den.x + (random() - 0.5) * 6, z: den.z + (random() - 0.5) * 6 };
    }
    const shelter = this.bushShelter(kind, random);
    if (shelter) return shelter;
    for (let attempt = 0; attempt < 300; attempt++) {
      const x = (random() - 0.5) * 178, z = (random() - 0.5) * 178;
      if (remoteDens.some(den => Math.hypot(x - den.x, z - den.z) < 48)) continue;
      if (streamDistance(x, z) < 1.2 || this.treePositions.some(tree => Math.hypot(x - tree.x, z - tree.z) < 1.2)) continue;
      if (Math.hypot(x, z - 26) < 7) continue;
      // Tortoises live on dry ground, well away from the river and the pond.
      if (kind === 'tortoise' && (streamDistance(x, z) < 8 || habitatAt(x, z) === 'meadow')) continue;
      if (isHedgehog(kind) && this.blocksHedgehog(new THREE.Vector3(x, 0, z))) continue;
      return { x, z };
    }
    return { x: 10 + random() * 8, z: 8 + random() * 8 };
  }

  updateForester(delta: number, camera: THREE.Vector3, moving: boolean, quiet: boolean, forward = new THREE.Vector3(0, 0, -1)): void {
    const policy = this.forester;
    const origin = new THREE.Vector3(policy.position.x, groundHeight(policy.position.x, policy.position.z) + 1.6, policy.position.z);
    const direction = camera.clone().sub(origin);
    const ray = new THREE.Raycaster(origin, direction.clone().normalize(), 0, direction.length());
    const visible = policy.mode !== 'absent' && !ray.intersectObjects(this.obstacles, false).length;
    const before = { ...policy.position };
    this.foresterFocus.copy(camera);
    policy.update(delta, { x: camera.x, z: camera.z, moving, quiet, fx: forward.x, fz: forward.z, wet: !!this.wetAt(camera.x, camera.z) }, visible);
    if (policy.mode !== 'absent') this.keepForesterClear(before, delta);
    // Animate by the distance actually covered, so he never runs on the spot when something blocks the way.
    const covered = delta > 0 ? Math.hypot(policy.position.x - before.x, policy.position.z - before.z) / delta : 0;
    this.foresterSpeed += (Math.min(covered, policy.speed) - this.foresterSpeed) * (1 - Math.exp(-delta * 8));
    if (covered > 0.3) this.foresterHeading = Math.atan2(policy.position.x - before.x, policy.position.z - before.z);

    this.foresterMesh.visible = policy.mode !== 'absent';
    this.foresterMesh.position.set(policy.position.x, Math.max(groundHeight(policy.position.x, policy.position.z), this.foresterJump ? this.foresterJump.level() : -Infinity) + this.foresterAir, policy.position.z);
    this.foresterFocus.copy(camera);
    this.turnForester(delta, true);
    this.playForester(delta);
  }

  private foresterJump: { from: { x: number; z: number; y: number }; to: { x: number; z: number; y: number }; t: number; duration: number; level: () => number } | null = null;
  private foresterAir = 0;
  private foresterSide = 0;
  private foresterSpeed = 0;
  private foresterHeading = Number.NaN;

  private wetAt(x: number, z: number): 'pond' | 'river' | null {
    if (pondField(x, z) < 1.2) return 'pond';
    return Math.abs(z) <= streamExtent && streamDistance(x, z) < 0.9 ? 'river' : null;
  }

  /**
   * The forester never wades: he walks round the pond, and leaps over the river where it can be cleared.
   * Runs after the policy has moved him this frame.
   */
  private keepForesterClear(before: { x: number; z: number }, delta: number): void {
    const policy = this.forester, position = policy.position;
    if (this.foresterJump) {
      const jump = this.foresterJump;
      jump.t = Math.min(1, jump.t + delta / jump.duration);
      position.x = jump.from.x + (jump.to.x - jump.from.x) * jump.t; position.z = jump.from.z + (jump.to.z - jump.from.z) * jump.t;
      this.foresterAir = 4 * 0.85 * jump.t * (1 - jump.t);
      if (jump.t >= 1) { this.foresterJump = null; this.foresterAir = 0; }
      return;
    }
    this.foresterAir = 0;
    if (policy.mode === 'questioning') return;
    if (this.wetAt(before.x, before.z)) { // spawned or pushed into water: step out to the nearest dry ground
      for (let radius = 1; radius <= 24; radius++) for (let angle = 0; angle < 12; angle++) {
        const x = before.x + Math.cos(angle / 12 * Math.PI * 2) * radius, z = before.z + Math.sin(angle / 12 * Math.PI * 2) * radius;
        if (!this.wetAt(x, z) && streamDistance(x, z) > 1.6) { position.x = x; position.z = z; return; }
      }
      return;
    }
    const dx = position.x - before.x, dz = position.z - before.z, length = Math.hypot(dx, dz);
    if (length < 1e-6) return;
    const ux = dx / length, uz = dz / length;
    const aheadX = position.x + ux * 0.5, aheadZ = position.z + uz * 0.5;
    const wet = this.wetAt(position.x, position.z) ?? this.wetAt(aheadX, aheadZ);
    const nearPerson = Math.hypot(position.x - this.foresterFocus.x, position.z - this.foresterFocus.z) < 3.2;
    const tree = wet || nearPerson ? null : this.treeNear(position.x, position.z) ?? this.treeNear(aheadX, aheadZ);
    if (!wet && !tree) { if (pondField(position.x, position.z) > 1.8) this.foresterSide = 0; return; }
    if (wet === 'river') {
      let sawWater = false;
      for (let reach = 0.25; reach <= 12; reach += 0.25) {
        const x = position.x + ux * reach, z = position.z + uz * reach;
        if (streamDistance(x, z) < 0.9) sawWater = true;
        else if (sawWater && streamDistance(x, z) > 1.6 && pondField(x, z) > 1.3 && !this.treeNear(x, z)) {
          const from = { x: position.x, z: position.z, y: groundHeight(position.x, position.z) }, to = { x, z, y: groundHeight(x, z) };
          this.foresterJump = { from, to, t: 0, duration: Math.max(0.75, reach / 5), level: () => from.y + (to.y - from.y) * this.foresterJump!.t };
          return;
        }
      }
    }
    // Pond, a river too wide to clear, or a tree: slide round it, keeping to the same side until clear.
    const centre = wet === 'pond' ? pond : wet === 'river' ? { x: streamCenter(position.z), z: position.z } : tree!;
    const cross = ux * (centre.z - position.z) - uz * (centre.x - position.x);
    const preferred = this.foresterSide || (cross > 0 ? -1 : 1);
    const free = (x: number, z: number) => !this.wetAt(x, z) && !this.treeNear(x, z);
    for (const side of [preferred, -preferred]) for (const turn of [0.4, 0.8, 1.2, 1.7, 2.3]) {
      const angle = turn * side, cos = Math.cos(angle), sin = Math.sin(angle), vx = ux * cos - uz * sin, vz = ux * sin + uz * cos;
      if (free(before.x + vx * length, before.z + vz * length) && free(before.x + vx * (length + 0.5), before.z + vz * (length + 0.5))) {
        position.x = before.x + vx * length; position.z = before.z + vz * length; this.foresterSide = side; return;
      }
    }
    position.x = before.x; position.z = before.z;
  }

  /** The tree trunk (if any) within the forester's body clearance of the point. */
  private treeNear(x: number, z: number): THREE.Vector3 | null {
    for (const tree of this.treePositions) if (Math.hypot(tree.x - x, tree.z - z) < 0.85) return tree;
    return null;
  }

  private playForester(delta: number): void {
    animateForester(this.foresterMesh, delta, this.foresterJump ? 3.9 : this.forester.mode === 'questioning' ? 0 : this.foresterSpeed, this.foresterSpeaking, this.foresterMouth);
  }

  /** Turns the body: towards his heading while walking, towards the person once the talk starts. */
  private turnForester(delta: number, snapFirst: boolean): void {
    const policy = this.forester, focus = this.foresterFocus;
    const target = policy.mode === 'questioning'
      ? Math.atan2(focus.x - policy.position.x, focus.z - policy.position.z)
      : this.foresterSpeed > 0.4 && !Number.isNaN(this.foresterHeading) ? this.foresterHeading
      : Math.atan2(policy.destination.x - policy.position.x, policy.destination.z - policy.position.z);
    if ((snapFirst && Number.isNaN(this.foresterYaw)) || policy.mode === 'absent') this.foresterYaw = target;
    else {
      const diff = Math.atan2(Math.sin(target - this.foresterYaw), Math.cos(target - this.foresterYaw));
      const rate = policy.mode === 'questioning' ? 9 : 5;
      this.foresterYaw += Math.sign(diff) * Math.min(Math.abs(diff), delta * rate);
    }
    this.foresterMesh.rotation.y = this.foresterYaw;
  }

  /** Animation only; used while the conversation pauses the walk so the forester keeps turning, breathing and speaking. */
  animateForesterBody(delta: number): void {
    if (this.forester.mode === 'questioning') this.turnForester(delta, false);
    this.playForester(delta);
  }

  hasClearView(origin: THREE.Vector3, target: THREE.Vector3): boolean {
    const direction = target.clone().sub(origin), distance = direction.length();
    if (distance < 0.1) return true;
    const ray = new THREE.Raycaster(origin, direction.normalize(), 0.05, Math.max(0.05, distance - 0.08));
    if (ray.intersectObjects(this.obstacles, false).length) return false;
    for (let step = 0.25; step < distance - 0.08; step += 0.25) {
      const point = ray.ray.at(step, new THREE.Vector3());
      if (point.y < groundHeight(point.x, point.z) + 0.015) return false;
    }
    return true;
  }

  identifyAnimal(camera: THREE.Camera, point = new THREE.Vector2()): { kind: AnimalKind; distance: number } | null {
    const ray = new THREE.Raycaster(); ray.setFromCamera(point, camera); ray.far = 70;
    let closest: { kind: AnimalKind; distance: number } | null = null;
    for (const animal of this.wildlife) {
      if (!animal.mesh.visible) continue;
      const hit = ray.intersectObject(animal.mesh, true)[0];
      if (hit && (!closest || hit.distance < closest.distance)) closest = { kind: animal.kind, distance: hit.distance };
    }
    if (!closest) return null;
    const trunk = ray.intersectObjects(this.obstacles, false)[0];
    if (trunk && trunk.distance < closest.distance) return null;
    for (let distance = 0.5; distance < closest.distance; distance += 0.5) {
      const position = ray.ray.at(distance, new THREE.Vector3());
      if (position.y < groundHeight(position.x, position.z)) return null;
    }
    return closest;
  }

  spawns(): { kind: MushroomKind; position: Position; scale?: number; yaw?: number; young?: boolean }[] {
    const random = randomGenerator(this.runSeed);
    const positions = [[(random() - 0.5) * 0.04, 23.4 + (random() - 0.5) * 0.12], [-1.45 + (random() - 0.5) * 0.10, 22 + (random() - 0.5) * 0.10], [1.4 + random(), 20.8 + random()]];
    for (let index = 0; index < 200; index++) {
      const point = trail.getPoint((index + random()) / 200);
      const angle = random() * Math.PI * 2;
      const distance = 1.4 + random() * 5;
      const x = point.x + Math.cos(angle) * distance;
      const z = point.z + Math.sin(angle) * distance;
      if (streamDistance(x, z) > 1.2 && Math.hypot(x, z - 26) > 5 && !this.treePositions.some(tree => Math.hypot(tree.x - x, tree.z - z) < 0.8) && !this.bushes.some(bush => Math.hypot(bush.x - x, bush.z - z) < bush.radius + 0.4)) positions.push([x, z]);
    }
    const first: MushroomKind[] = ['porcini', 'fly-agaric', 'chanterelle'];
    const others = (Object.keys(species) as MushroomKind[]).filter(kind => !['porcini', 'fly-agaric', 'chanterelle', 'hen-of-the-woods'].includes(kind));
    const adults: { kind: MushroomKind; position: Position; scale?: number; yaw?: number; young?: boolean }[] = [
      ...positions.map(([x, z], index) => ({ kind: index < 3 ? first[index] : others[(index - 3) % others.length], position: { x, y: groundHeight(x, z), z } })),
      ...this.chanterelleGroups(),
      ...this.porciniSpawns(),
    ];
    // Mushrooms rarely grow alone: beside every second full-grown one stands a young, half-size, closed-capped sibling.
    const youngRandom = randomGenerator(this.runSeed + 9127);
    const young = adults.filter(spawn => hasYoungForm(spawn.kind) && (spawn.scale ?? 1) >= 0.9).filter((_, index) => index % 2 === 0).map(parent => {
      const angle = youngRandom() * Math.PI * 2, distance = 0.22 + youngRandom() * 0.18;
      const x = parent.position.x + Math.cos(angle) * distance, z = parent.position.z + Math.sin(angle) * distance;
      return { kind: parent.kind, position: { x, y: groundHeight(x, z), z }, scale: (parent.scale ?? 1) * (0.42 + youngRandom() * 0.16), yaw: youngRandom() * Math.PI * 2, young: true };
    });
    return [...adults, ...young, ...this.henSpawns()];
  }

  /** Chanterelles fruit in groups: fourteen patches beside the trail holding between one and nine mushrooms each, in mixed sizes. */
  private chanterelleGroups(): { kind: MushroomKind; position: Position; scale: number; yaw: number }[] {
    const random = randomGenerator(this.runSeed + 4421);
    const free = (x: number, z: number) => streamDistance(x, z) > 1.2 && Math.hypot(x, z - 26) > 5 && !this.treePositions.some(tree => Math.hypot(tree.x - x, tree.z - z) < 0.8) && !this.bushes.some(bush => Math.hypot(bush.x - x, bush.z - z) < bush.radius + 0.4);
    const result: { kind: MushroomKind; position: Position; scale: number; yaw: number }[] = [];
    for (let patch = 0, attempts = 0; patch < 14 && attempts < 400; attempts++) {
      const point = trail.getPoint(random()), angle = random() * Math.PI * 2, distance = 1.6 + random() * 5.5;
      const cx = point.x + Math.cos(angle) * distance, cz = point.z + Math.sin(angle) * distance;
      if (!free(cx, cz)) continue;
      patch++;
      const count = 1 + Math.floor(Math.pow(random(), 1.4) * 9), spread = 0.1 + count * 0.035;
      for (let member = 0; member < count; member++) {
        const around = random() * Math.PI * 2, reach = Math.sqrt(random()) * spread;
        const x = cx + Math.cos(around) * reach, z = cz + Math.sin(around) * reach;
        if (!free(x, z)) continue;
        result.push({ kind: 'chanterelle', position: { x, y: groundHeight(x, z), z }, scale: 0.55 + random() * 0.6, yaw: random() * Math.PI * 2 });
      }
    }
    return result;
  }

  /** Seven extra porcini beside the trail, from a small young button to a full-grown cap. */
  private porciniSpawns(): { kind: MushroomKind; position: Position; scale: number; yaw: number }[] {
    const random = randomGenerator(this.runSeed + 7013);
    const sizes = [0.55, 0.68, 0.8, 0.92, 1.05, 1.18, 0.74];
    const result: { kind: MushroomKind; position: Position; scale: number; yaw: number }[] = [];
    for (let attempts = 0; result.length < sizes.length && attempts < 600; attempts++) {
      const point = trail.getPoint(random()), angle = random() * Math.PI * 2, distance = 1.4 + random() * 5;
      const x = point.x + Math.cos(angle) * distance, z = point.z + Math.sin(angle) * distance;
      if (streamDistance(x, z) > 1.2 && Math.hypot(x, z - 26) > 5 && !this.treePositions.some(tree => Math.hypot(tree.x - x, tree.z - z) < 0.8) && !this.bushes.some(bush => Math.hypot(bush.x - x, bush.z - z) < bush.radius + 0.4)) {
        result.push({ kind: 'porcini', position: { x, y: groundHeight(x, z), z }, scale: sizes[result.length], yaw: random() * Math.PI * 2 });
      }
    }
    return result;
  }

  /** Ten hens of the woods, each hugging the foot of a different tree beside the trail, in ten sizes. */
  private henSpawns(): { kind: MushroomKind; position: Position; scale: number; yaw: number }[] {
    const random = randomGenerator(this.runSeed + 6007);
    const candidates = this.treeMatrices.slice(0, this.adultTreeCount)
      .map((_, index) => ({ index, trunk: this.treePositions[index], girth: this.treeRadii[index] * 1.1 }))
      .filter(tree => {
        if (streamDistance(tree.trunk.x, tree.trunk.z) < 4 || Math.hypot(tree.trunk.x, tree.trunk.z - 26) < 8) return false;
        return pathDistance(tree.trunk.x, tree.trunk.z) < 14;
      });
    const chosen: typeof candidates = [];
    while (chosen.length < 10 && candidates.length) {
      const tree = candidates.splice(Math.floor(random() * candidates.length), 1)[0];
      if (chosen.every(other => other.trunk.distanceTo(tree.trunk) > 12)) chosen.push(tree);
    }
    return chosen.map((tree, index) => {
      const angle = random() * Math.PI * 2;
      const x = tree.trunk.x + Math.cos(angle) * tree.girth, z = tree.trunk.z + Math.sin(angle) * tree.girth;
      return { kind: 'hen-of-the-woods' as MushroomKind, position: { x, y: groundHeight(x, z), z }, scale: 0.8 + (index + random() * 0.6) / 10 * 0.6, yaw: Math.atan2(Math.cos(angle), Math.sin(angle)) };
    });
  }

  /** The eyrie sits near the top of the tallest sparse-woodland tree beside the first stretch of trail; the eagles live around it. */
  private buildEagles(): void {
    const template = this.ratTemplate; if (!template) return;
    let best = -1, bestScore = -Infinity;
    for (let index = 0; index < this.adultTreeCount; index++) {
      const trunk = this.treePositions[index], model = this.treeModels[index], fromStart = Math.hypot(trunk.x, trunk.z - 26), trail = pathDistance(trunk.x, trunk.z), habitat = habitatAt(trunk.x, trunk.z);
      if (fromStart < 20 || fromStart > 60 || trail < 5 || trail > 18 || streamDistance(trunk.x, trunk.z) < 6 || (habitat !== 'woodland' && habitat !== 'sparse')) continue;
      const height = model.height * this.treeMatrices[index].elements[5];
      const crowd = this.treePositions.reduce((count, other, otherIndex) => otherIndex < this.adultTreeCount && otherIndex !== index && Math.hypot(other.x - trunk.x, other.z - trunk.z) < 7 ? count + 1 : count, 0);
      const score = height * 1.5 - crowd * 1.3 - Math.abs(fromStart - 36) * 0.12 + (model.species === 'pine' ? 3 : model.species === 'spruce' ? -2 : 0);
      if (score > bestScore) { bestScore = score; best = index; }
    }
    if (best < 0) return;
    const trunk = this.treePositions[best], model = this.treeModels[best], height = model.height * this.treeMatrices[best].elements[5];
    // The nest leans out toward the nearest bit of trail, so it is seen from below as one walks by.
    let nearest = pathSamples[0];
    for (const point of pathSamples) if (Math.hypot(point.x - trunk.x, point.z - trunk.z) < Math.hypot(nearest.x - trunk.x, nearest.z - trunk.z)) nearest = point;
    const side = Math.atan2(nearest.z - trunk.z, nearest.x - trunk.x);
    this.eagles = new EagleLife(this.scene, {
      ground: groundHeight, limit: worldLimit,
      clearance: (x, z) => {
        if (Math.abs(x) > worldLimit - 4 || Math.abs(z) > worldLimit - 4) return -1;
        let gap = Math.min(8, streamDistance(x, z) - 1.6);
        for (let index = 0; index < this.treePositions.length; index++) {
          const tree = this.treePositions[index], dx = Math.abs(tree.x - x), dz = Math.abs(tree.z - z);
          if (dx < gap + 3 && dz < gap + 3) gap = Math.min(gap, Math.hypot(dx, dz) - this.treeRadii[index] - 0.4);
        }
        for (const bush of this.bushes) gap = Math.min(gap, Math.hypot(bush.x - x, bush.z - z) - bush.radius);
        return gap;
      },
      makeRat: () => {
        const rodent = new THREE.Group(), body = template.source.clone();
        rodent.add(body);
        if (template.chin) rodent.userData.jaw = attachRatJaw(body, template.chin);
        rodent.scale.setScalar(2.1);
        return rodent;
      },
      nest: { trunk: trunk.clone(), trunkRadius: Math.max(0.12, model.baseRadius * 0.3), height: height * 0.9, side },
    }, randomGenerator(this.runSeed + 1777));
    this.eagles.onSound = (sound, distance, volume) => this.onEagleSound?.(sound, distance, volume);
    this.buildTower(this.eagles.nestOrigin, side);
  }

  /** A lookout tower on open ground a few metres from the eyrie, to one side of the eagles' approach, its platform level with the nest. */
  private buildTower(nest: THREE.Vector3, side: number): void {
    const field = this.eagles; if (!field) return;
    let best: { x: number; z: number; score: number } | null = null;
    for (let step = 0; step < 90; step++) {
      const angle = side + (step % 2 ? 1 : -1) * (Math.PI / 2 + (Math.floor(step / 2) - 22) * 0.09), radius = 6.5 + (step % 5) * 1.4;
      const x = nest.x + Math.cos(angle) * radius, z = nest.z + Math.sin(angle) * radius;
      const height = nest.y - groundHeight(x, z) + 1.1, half = towerBaseHalf(height) + 1.4;
      if (height < 4 || Math.abs(x) > worldLimit - 8 || Math.abs(z) > worldLimit - 8 || streamDistance(x, z) < half + 3) continue;
      let clear = Infinity;
      for (let index = 0; index < this.treePositions.length; index++) {
        const tree = this.treePositions[index], gap = Math.hypot(tree.x - x, tree.z - z) - this.treeRadii[index];
        if (gap < clear) clear = gap;
      }
      for (const bush of this.bushes) clear = Math.min(clear, Math.hypot(bush.x - x, bush.z - z) - bush.radius);
      if (clear < half) continue;
      let low = Infinity, high = -Infinity;
      for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const g = groundHeight(x + dx * half, z + dz * half); low = Math.min(low, g); high = Math.max(high, g); }
      const score = -(high - low) * 2 - Math.abs(radius - 7.5) * 0.5 - pathDistance(x, z) * 0.15 - Math.abs(step) * 0.01;
      if (!best || score > best.score) best = { x, z, score };
    }
    if (!best) return;
    // The ladder faces the nearest bit of trail, so walkers meet it as they approach.
    let nearest = pathSamples[0];
    for (const point of pathSamples) if (Math.hypot(point.x - best.x, point.z - best.z) < Math.hypot(nearest.x - best.x, nearest.z - best.z)) nearest = point;
    const yaw = Math.atan2(nearest.x - best.x, nearest.z - best.z);
    const tower = createTower({ x: best.x, z: best.z, ground: groundHeight, yaw, platformHeight: nest.y - groundHeight(best.x, best.z) + 1.1 });
    this.scene.add(tower.group);
    for (const box of tower.colliders) {
      this.physics.createCollider(RAPIER.ColliderDesc.cuboid(box.half.x, box.half.y, box.half.z).setTranslation(box.position.x, box.position.y, box.position.z).setRotation({ x: box.quaternion.x, y: box.quaternion.y, z: box.quaternion.z, w: box.quaternion.w }));
    }
    this.tower = tower;
  }

  private buildFish(): void {
    const field = {
      surface: waterSurface, ground: groundHeight, pond,
      river: (z: number) => ({ x: streamCenter(z), half: Math.min(riverHalfWidth(z, -1), riverHalfWidth(z, 1)) }),
      riverZ: [-112, 112] as [number, number],
    };
    this.fish = new FishLife(this.scene, field, randomGenerator(this.runSeed + 509));
    this.rippleUniform.value = this.fish.rippleUniform.value;
    this.turtles = new TurtleLife(this.scene, field, randomGenerator(this.runSeed + 733));
    this.turtles.disturb = (x, z, size) => this.fish?.ripple(x, z, size);
    for (const animal of this.turtles.animals) { this.wildlife.push(animal); this.animals.push(animal.mesh); }
    this.scene.add(createPondProps(this.turtles.props));
    this.snakes = new SnakeLife(this.scene, field, randomGenerator(this.runSeed + 881), this.turtles.props, {
      counts: { 'grass-snake': snakePopulation['grass-snake'], 'smooth-snake': snakePopulation['smooth-snake'], adder: snakePopulation.adder },
      walkable: (x, z) => Math.abs(x) < worldLimit - 3 && Math.abs(z) < worldLimit - 3 && streamDistance(x, z) > 2.5 && !this.treePositions.some(tree => Math.hypot(x - tree.x, z - tree.z) < 0.7),
      spot: random => {
        for (let attempt = 0; attempt < 200; attempt++) {
          const x = (random() - 0.5) * 170, z = (random() - 0.5) * 170;
          if (streamDistance(x, z) < 8 || habitatAt(x, z) === 'meadow' || remoteDens.some(den => Math.hypot(x - den.x, z - den.z) < 20) || Math.hypot(x, z - 26) < 8 || this.treePositions.some(tree => Math.hypot(x - tree.x, z - tree.z) < 1.2)) continue;
          return { x, z };
        }
        return { x: 20, z: -20 };
      },
    });
    this.snakes.disturb = (x, z, size) => this.fish?.ripple(x, z, size);
    this.snakes.onBite = kind => { this.encounter ??= kind as 'adder'; };
    for (const animal of this.snakes.animals) { this.wildlife.push(animal); this.animals.push(animal.mesh); }
    this.buildFrogs(field);
    this.fish.onSplash = (x, y, z, strength) => this.onFishSplash?.(x, y, z, strength);
  }

  /** Twenty edible frogs in the grass along the pond and the river, with flat stones in the river for them to bask on. */
  private buildFrogs(field: WaterField): void {
    const stones = planRiverStones(field, Array.from({ length: 16 }, (_, index) => -76 + index * 10.5));
    this.scene.add(createFrogStones(stones));
    // Open ground for a frog to hop over: clear of trees and bushes (the frogs themselves keep out of open water).
    const open = (x: number, z: number) => Math.abs(x) < worldLimit - 3 && Math.abs(z) < worldLimit - 3
      && !this.treePositions.some(tree => Math.hypot(x - tree.x, z - tree.z) < 0.7) && !this.bushes.some(bush => Math.hypot(bush.x - x, bush.z - z) < bush.radius * 0.8 + 0.2);
    const dry = (x: number, z: number) => open(x, z) && streamDistance(x, z) > 0.95 && pondField(x, z) > 1.03 && pathDistance(x, z) > 0.9 && Math.hypot(x, z - 26) > 3;
    this.frogs = new FrogLife(this.scene, field, randomGenerator(this.runSeed + 1301), this.turtles!.props, {
      stones, walkable: open,
      spot: (habitat, random) => {
        for (let attempt = 0; attempt < 300; attempt++) {
          if (habitat === 'pond') {
            const x = pond.x + (random() * 2 - 1) * pond.rx * 1.55, z = pond.z + (random() * 2 - 1) * pond.rz * 1.55, edge = pondField(x, z);
            if (edge > 1.08 && edge < 1.45 && dry(x, z)) return { x, z };
          } else {
            const z = -82 + random() * 160, side = random() < 0.5 ? -1 : 1, x = streamCenter(z) + side * (streamHalfWidth(z, side) + 0.3 + random() * 3.8);
            if (streamDistance(x, z) > 1 && streamDistance(x, z) < 4.5 && dry(x, z)) return { x, z };
          }
        }
        return { x: pond.x, z: pond.z + pond.rz * 1.3 };
      },
    });
    this.frogs.disturb = (x, z, size) => this.fish?.ripple(x, z, size);
    this.frogs.splash = (x, y, z, strength) => this.onFishSplash?.(x, y, z, strength);
    for (const animal of this.frogs.animals) { this.wildlife.push(animal); this.animals.push(animal.mesh); }
  }

  /** The beaver pair and their half-built dam; the river's water level and width follow the dam as sticks go in. */
  private buildBeavers(): void {
    const field = {
      surface: waterSurface, ground: groundHeight, center: streamCenter, edge: riverHalfWidth, damZ: damSite.z, crest: damCrest(),
      setProgress: (progress: number) => { setDamProgress(progress); this.refreshRiver(); },
    };
    this.beavers = new BeaverLife(this.scene, field, randomGenerator(this.runSeed + 1701));
    this.beavers.disturb = (x, z, size) => this.fish?.ripple(x, z, size);
    for (const animal of this.beavers.animals) { this.wildlife.push(animal); this.animals.push(animal.mesh); }
  }

  /** Re-lays the river ribbon after the dam changed the water level. */
  private refreshRiver(): void {
    const geometry = this.riverGeometry; if (!geometry) return;
    const position = geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let index = 0; index <= 800; index++) {
      const z = -streamExtent + index / 800 * streamExtent * 2, center = streamCenter(z);
      for (const side of [-1, 1]) position.setXYZ(index * 2 + (side + 1) / 2, center + side * riverHalfWidth(z, side), riverSurface(z), z);
    }
    position.needsUpdate = true; geometry.computeVertexNormals(); geometry.computeBoundingSphere();
  }

  private buildPond(): void {
    const segments = 72, positions = [pond.x, pondSurface(), pond.z], uv = [0.5, 0.5], indices: number[] = [];
    for (let index = 0; index <= segments; index++) {
      const angle = index / segments * Math.PI * 2, edge = 1 + Math.sin(angle * 3 + 1) * 0.12 + Math.sin(angle * 5) * 0.07;
      // Overshoot the shoreline slightly; the terrain hides the rim.
      const x = pond.x + Math.cos(angle) * pond.rx * edge * 1.02, z = pond.z + Math.sin(angle) * pond.rz * edge * 1.02;
      positions.push(x, pondSurface(), z); uv.push(0.5 + Math.cos(angle) * 0.5, 0.5 + Math.sin(angle) * 0.5);
      if (index < segments) indices.push(0, index + 2, index + 1);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.setIndex(indices); geometry.computeVertexNormals();
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256;
    const context = canvas.getContext('2d')!; context.fillStyle = '#5f8f86'; context.fillRect(0, 0, 256, 256);
    const random = randomGenerator(411);
    for (let index = 0; index < 160; index++) {
      context.strokeStyle = `rgba(230,244,232,${random() * 0.2})`; context.lineWidth = 1 + random();
      const x = random() * 256, y = random() * 256; context.beginPath(); context.ellipse(x, y, 6 + random() * 14, 2 + random() * 3, random() * 3, 0, Math.PI * 2); context.stroke();
    }
    this.pondTexture = new THREE.CanvasTexture(canvas); this.pondTexture.colorSpace = THREE.SRGBColorSpace; this.pondTexture.wrapS = this.pondTexture.wrapT = THREE.RepeatWrapping; this.pondTexture.repeat.set(3, 3);
    const material = new THREE.MeshStandardMaterial({ map: this.pondTexture, color: '#b3d6cc', roughness: 0.14, metalness: 0.12, transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide });
    material.onBeforeCompile = shader => {
      shader.uniforms.uRipples = this.rippleUniform; shader.uniforms.uDrift = { value: 0 };
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWaterWorld;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWaterWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWaterWorld;\n' + rippleGlsl.declarations)
        .replace('#include <map_fragment>', '#include <map_fragment>\nvec2 waterPoint = vWaterWorld.xz;\n' + rippleGlsl.compute + '\n' + rippleGlsl.colour)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + rippleGlsl.normal);
    };
    const water = new THREE.Mesh(geometry, material); water.name = 'Pond'; this.scene.add(water);
  }

  private buildStream(): void {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#719b96'; context.fillRect(0, 0, 256, 256);
    const random = randomGenerator(873);
    for (let index = 0; index < 280; index++) {
      context.strokeStyle = `rgba(222,239,222,${random() * 0.25})`;
      const x = random() * 256, y = random() * 256;
      context.beginPath(); context.moveTo(x, y); context.quadraticCurveTo(x + 8, y + 8, x + 3, y + 26); context.stroke();
    }
    this.streamTexture = new THREE.CanvasTexture(canvas); this.streamTexture.colorSpace = THREE.SRGBColorSpace;
    this.streamTexture.wrapS = this.streamTexture.wrapT = THREE.RepeatWrapping; this.streamTexture.repeat.set(1, 130);
    const positions: number[] = [], uv: number[] = [], indices: number[] = [];
    for (let index = 0; index <= 800; index++) {
      const z = -streamExtent + index / 800 * streamExtent * 2;
      const center = streamCenter(z);
      for (const side of [-1, 1]) { positions.push(center + side * riverHalfWidth(z, side), riverSurface(z), z); uv.push((side + 1) / 2, index / 800); }
      if (index < 800) { const base = index * 2; indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2); }
    }
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geometry.setIndex(indices); geometry.computeVertexNormals();
    const waterMaterial = new THREE.MeshStandardMaterial({ map: this.streamTexture, color: '#b5dad2', roughness: 0.22, metalness: 0.15, transparent: true, opacity: 0.42, side: THREE.DoubleSide });
    waterMaterial.onBeforeCompile = shader => {
      shader.uniforms.uFlowTime = this.waterTime;
      shader.uniforms.uRipples = this.rippleUniform; shader.uniforms.uDrift = { value: 0.22 };
      shader.uniforms.uFlowRocks = { value: streamRocks.map(rock => new THREE.Vector3(rock.x, rock.z, rock.radius)) };
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWaterWorld;');
      shader.vertexShader = shader.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWaterWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWaterWorld;\nuniform float uFlowTime;\nuniform vec3 uFlowRocks[34];\n' + rippleGlsl.declarations);
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
        vec2 waterPoint = vWaterWorld.xz;
        vec2 current = vec2(0.0, 1.0);
        float exposedStone = 0.0;
        float foam = 0.0;
        for (int rockIndex = 0; rockIndex < 34; rockIndex++) {
          vec3 rock = uFlowRocks[rockIndex];
          vec2 offset = waterPoint - rock.xy;
          float radiusSquared = rock.z * rock.z;
          float distanceSquared = max(dot(offset, offset), radiusSquared * 1.1);
          current += radiusSquared / (distanceSquared * distanceSquared) * vec2(-2.0 * offset.x * offset.y, offset.x * offset.x - offset.y * offset.y);
          exposedStone = max(exposedStone, 1.0 - smoothstep(rock.z * 0.76, rock.z * 0.98, length(offset)));
          float downstream = smoothstep(0.0, 0.20, offset.y) * exp(-max(offset.y, 0.0) * 1.8);
          float wakeWidth = rock.z + max(offset.y, 0.0) * 0.12;
          float wakeOffset = abs(offset.x) - wakeWidth;
          foam += downstream * exp(-wakeOffset * wakeOffset * 180.0) * (0.5 + 0.5 * sin(offset.y * 35.0 - uFlowTime * 8.0));
        }
        if (exposedStone > 0.8) discard;
        float riverCenter = 46.0 + sin(waterPoint.y * 0.075) * 17.0 + sin(waterPoint.y * 0.155 + 0.6) * 5.0;
        float acrossStream = waterPoint.x - riverCenter;
        float flowingPhase = waterPoint.y * 22.0 - uFlowTime * 6.0 + current.x * 3.0;
        float ripple = sin(flowingPhase + sin(acrossStream * 18.0 + uFlowTime * 0.8) * 0.9);
        float streak = sin(acrossStream * 16.0 + waterPoint.y * 0.45);
        float brightCrests = pow(max(0.0, ripple), 10.0) * (0.25 + 0.75 * streak * streak);
        vec2 flowUv = vMapUv + vec2(current.x * 0.06, -uFlowTime * 0.20 * clamp(current.y, 0.2, 1.8));
        vec4 sampledWater = texture2D(map, flowUv);
        diffuseColor *= vec4(sampledWater.rgb * (0.82 + ripple * 0.18), sampledWater.a);
        diffuseColor.a *= smoothstep(0.0, 0.045, vMapUv.x) * (1.0 - smoothstep(0.955, 1.0, vMapUv.x));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.87, 0.95, 0.92), clamp(foam * 0.52 + brightCrests * 0.38, 0.0, 0.66));
        ${rippleGlsl.compute}
        ${rippleGlsl.colour}
      `);
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + rippleGlsl.normal);
    };
    this.riverGeometry = geometry;
    const water = new THREE.Mesh(geometry, waterMaterial); water.name = 'River'; this.scene.add(water);
    this.buildPond();
    const riverStones = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshStandardMaterial({ color: '#687368', roughness: 0.68 }), streamRocks.length);
    const rockTransform = new THREE.Object3D();
    streamRocks.forEach((rock, index) => {
      rockTransform.position.set(rock.x, riverSurface(rock.z) - 0.1, rock.z);
      rockTransform.scale.set(rock.radius, rock.radius * 0.65, rock.radius * 1.15); rockTransform.rotation.set(index * 0.8, index * 1.7, index * 0.3); rockTransform.updateMatrix(); riverStones.setMatrixAt(index, rockTransform.matrix);
      this.physics.createCollider(RAPIER.ColliderDesc.ball(rock.radius * 0.65).setTranslation(rock.x, rockTransform.position.y, rock.z));
    });
    riverStones.castShadow = true; riverStones.receiveShadow = true; this.scene.add(riverStones);
    const stones = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.13, 1), new THREE.MeshStandardMaterial({ color: '#7f8971', roughness: 1 }), 150);
    const transform = new THREE.Object3D();
    for (let index = 0; index < stones.count; index++) {
      const z = -streamExtent + 2 + random() * (streamExtent * 2 - 4), side = index % 2 ? -1 : 1, x = streamCenter(z) + side * (riverHalfWidth(z, side) + 0.12 + random() * 0.25);
      transform.position.set(x, groundHeight(x, z) - 0.02, z); transform.scale.set(0.6 + random(), 0.4 + random() * 0.5, 0.6 + random()); transform.rotation.set(random(), random(), random()); transform.updateMatrix(); stones.setMatrixAt(index, transform.matrix);
    }
    stones.receiveShadow = true; this.scene.add(stones);
  }
}
/** Rat model is one static mesh: hinge point of the lower jaw, in model units. */
const ratJawPivot = new THREE.Vector3(0, 0.0145, 0.026);

/** Moves the rat's chin triangles out of its mesh so they can swing open; returns the chin geometry. */
function splitRatChin(source: THREE.Object3D): { geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[] } | undefined {
  let mesh: THREE.Mesh | undefined;
  source.traverse(node => { if (!mesh && (node as THREE.Mesh).isMesh) mesh = node as THREE.Mesh; });
  if (!mesh) return undefined;
  const geometry = mesh.geometry, position = geometry.getAttribute('position');
  const index = geometry.getIndex(), count = index ? index.count : position.count;
  const upper: number[] = [], lower: number[] = [];
  for (let i = 0; i + 2 < count; i += 3) {
    const a = index ? index.getX(i) : i, b = index ? index.getX(i + 1) : i + 1, c = index ? index.getX(i + 2) : i + 2;
    const y = (position.getY(a) + position.getY(b) + position.getY(c)) / 3, z = (position.getZ(a) + position.getZ(b) + position.getZ(c)) / 3;
    (z > ratJawPivot.z && y < ratJawPivot.y ? lower : upper).push(a, b, c);
  }
  if (!lower.length) return undefined;
  const make = (indices: number[]) => { const part = geometry.clone(); part.setIndex(indices); return part; };
  const chin = make(lower);
  mesh.geometry = make(upper);
  return { geometry: chin, material: mesh.material };
}

/** Hangs a hinged chin (plus a dark mouth interior and incisors) on a cloned rat mesh; returns the hinge. */
function attachRatJaw(body: THREE.Object3D, chin: { geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[] }): THREE.Group {
  let mesh: THREE.Mesh | undefined;
  body.traverse(node => { if (!mesh && (node as THREE.Mesh).isMesh) mesh = node as THREE.Mesh; });
  const jaw = new THREE.Group();
  jaw.position.copy(ratJawPivot); jaw.userData.max = 0.7;
  const lower = new THREE.Mesh(chin.geometry, chin.material);
  lower.position.copy(ratJawPivot).negate();
  const inside = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshStandardMaterial({ color: '#5a2228', roughness: 0.7 }));
  inside.scale.set(0.0055, 0.0018, 0.010); inside.position.set(0, 0.0005, 0.012);
  jaw.add(lower, inside);
  (mesh ?? body).add(jaw);
  return jaw;
}
