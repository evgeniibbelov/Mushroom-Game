import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createGrassGeometry, createLeafGeometry, createMeadowTexture, randomGenerator } from './models';
import type { MushroomKind, Position } from './mushrooms';
import { species } from './mushrooms';
import { createAnimal, animateAnimal, animalRules, advanceAnimalWarning, advanceIdleWander, birdIdleStance, animalMovement, isRemoteAnimal, remoteDens, remoteAnimalLocation, birdSpecies, isBird, birdSongInterval, animalCallInterval, animalPopulation, isSlug, AnimalDiscoveries } from './wildlife';
import type { AnimalInstance, AnimalKind, RemoteAnimalKind } from './wildlife';
import { Forester, createForesterMesh } from './forester';
import { TreeClimbSurface } from './tree-climbing';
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

export function streamCenter(z: number): number { return 46 + Math.sin(z * 0.075) * 14 + Math.sin(z * 0.155 + 0.6) * 4.5; }
export function streamHalfWidth(z: number, side = 1): number {
  return 0.76 + Math.sin(z * 0.12) * 0.24 + Math.sin(z * 0.32 + side) * 0.11 + Math.sin(z * 0.93 + side * 2) * 0.055;
}
export function pathHalfWidth(fraction: number, side = 1): number {
  const angle = fraction * Math.PI * 2;
  return 0.82 + Math.sin(angle * 5 + side) * 0.16 + Math.sin(angle * 23 + side * 2) * 0.09 + Math.sin(angle * 71 + side) * 0.035;
}
export const streamRocks = Array.from({ length: 24 }, (_, index) => {
  const z = -85 + index * 7.3;
  return { x: streamCenter(z) + Math.sin(index * 2.4) * 0.26, z, radius: 0.12 + (Math.sin(index * 1.7) + 1) * 0.065 };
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
export function streamDistance(x: number, z: number): number { return Math.abs(z) < 93 ? Math.abs(x - streamCenter(z)) : Infinity; }
function naturalGround(x: number, z: number): number {
  const outerTerrain = 1 - Math.exp(-((Math.hypot(x, z - 26) / 28) ** 2));
  return Math.sin(x * 0.095) * 0.45 + Math.cos(z * 0.12) * 0.3 + Math.sin((x + z) * 0.19) * 0.13
    + outerTerrain * (3.4 * Math.sin(x * 0.027) * Math.cos(z * 0.031) + 1.7 * Math.sin((x - z) * 0.037));
}
export function groundHeight(x: number, z: number): number {
  return naturalGround(x, z) - 0.36 * Math.exp(-((streamDistance(x, z) / (streamHalfWidth(z, Math.sign(x - streamCenter(z))) + 0.23)) ** 2));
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
  basket: THREE.Group;
}

export class ForestWorld {
  readonly scene = new THREE.Scene();
  readonly physics = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  readonly obstacles: THREE.Object3D[] = [];
  readonly animals: THREE.Group[] = [];
  readonly wildlife: AnimalInstance[] = [];
  readonly discoveries = new AnimalDiscoveries();
  readonly perches: { trunk: THREE.Vector3; position: THREE.Vector3; climb?: { surface: TreeClimbSurface; route: BarkRoute; matrix: THREE.Matrix4; inverse: THREE.Matrix4 } }[] = [];
  encounter: RemoteAnimalKind | null = null;
  disturbances = 0;
  readonly forester = new Forester();
  readonly foresterMesh = createForesterMesh();
  readonly bushes: Bush[] = [];
  onAnimalCall?: (kind: AnimalKind, distance: number, repeats?: number) => void;
  private grass: THREE.InstancedMesh | undefined;
  private bushLayer: BushLayer | undefined;
  private readonly occupiedBushes = new Set<Bush>();
  private sun: THREE.DirectionalLight;
  private elapsed = 0;
  private readonly idleRandom = randomGenerator(4099);
  private readonly treeMeshes: THREE.InstancedMesh[] = [];
  private readonly treePositions: THREE.Vector3[] = [];
  private readonly treeMatrices: THREE.Matrix4[] = [];
  private lastCull = -1;
  private lowQuality = false;
  private readonly lastViewPosition = new THREE.Vector3(0, 0, 26);
  private runSeed = Math.floor(Math.random() * 2147483647);
  private streamTexture: THREE.CanvasTexture | null = null;
  private readonly waterTime = { value: 0 };

  constructor() {
    this.scene.background = new THREE.Color('#c7d9d6');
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
    const loader = new GLTFLoader(manager);
    const textures = new THREE.TextureLoader(manager);
    const [tree, fern, glove, basket, rodent, floor, floorNormal, mud, mudNormal, ...shrubs] = await Promise.all([
      loader.loadAsync('/assets/tree_small_02/tree.glb'),
      loader.loadAsync('/assets/fern_02/model.glb'),
      loader.loadAsync('/assets/garden_gloves_01/model.glb'),
      loader.loadAsync('/assets/wicker_basket_01/model.glb'),
      loader.loadAsync('/assets/street_rat/model.glb'),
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
    this.buildVegetation(tree.scene, fern.scene);
    this.buildBushes(Object.fromEntries(bushKinds.map((kind, index) => [kind, bushModel(shrubs[index].scene)])) as Record<BushKind, BushModel>);
    this.buildWildlife(rodent.scene);
    return { glove: glove.scene, basket: basket.scene };
  }

  private buildTerrain(map: THREE.Texture, normalMap: THREE.Texture): void {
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
    for (let index = 0; index < coarseIndices.count; index += 3) {
      const first = coarseIndices.getX(index), second = coarseIndices.getX(index + 1), third = coarseIndices.getX(index + 2);
      const nearWater = [first, second, third].some(vertex => streamDistance(terrainPositions[vertex * 3], terrainPositions[vertex * 3 + 2]) < 2.4);
      subdivide(first, second, third, nearWater ? 3 : 0);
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

  private buildVegetation(tree: THREE.Group, ferns: THREE.Group): void {
    const random = randomGenerator(1129);
    const transform = new THREE.Object3D();
    for (let attempt = 0; attempt < 10000 && this.treePositions.length < 900; attempt++) {
      const x = (random() - 0.5) * 230, z = (random() - 0.5) * 230;
      const habitat = habitatAt(x, z);
      if (habitat === 'meadow' || streamDistance(x, z) < 2 || pathDistance(x, z) < 2.2 || Math.hypot(x, z - 26) < 4) continue;
      if (random() > (habitat === 'dense' ? 0.98 : habitat === 'sparse' ? 0.10 : 0.54)) continue;
      const spacing = habitat === 'dense' ? 1.8 : habitat === 'sparse' ? 9 : 4.3;
      if (this.treePositions.some(point => Math.hypot(point.x - x, point.z - z) < spacing)) continue;
      const scale = 1.4 + random() * 1.1;
      transform.position.set(x, groundHeight(x, z) - 0.08, z);
      transform.scale.set(scale, scale * (1.2 + random() * 0.35), scale);
      transform.rotation.y = random() * Math.PI * 2;
      transform.updateMatrix();
      this.treePositions.push(transform.position.clone());
      this.treeMatrices.push(transform.matrix.clone());
      this.physics.createCollider(RAPIER.ColliderDesc.cylinder(4, 0.28 * scale).setTranslation(x, groundHeight(x, z) + 4, z));
      const trunkTarget = new THREE.Mesh(new THREE.CylinderGeometry(0.28 * scale, 0.36 * scale, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
      trunkTarget.position.set(x, groundHeight(x, z) + 4, z);
      this.obstacles.push(trunkTarget);
      this.scene.add(trunkTarget);
    }
    tree.updateMatrixWorld(true);
    let branchPerch: THREE.Vector3 | undefined;
    let trunkGeometry: THREE.BufferGeometry | undefined;
    let branchGeometry: THREE.BufferGeometry | undefined;
    let perchScore = -Infinity;
    tree.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return;
      const geometry = object.geometry.clone();
      geometry.applyMatrix4(object.matrixWorld);
      const material = object.material;
      const materials = Array.isArray(material) ? material : [material];
      if (materials.some(item => item.name.includes('trunk'))) { thickenTreeBase(geometry); trunkGeometry = geometry; }
      if (materials.some(item => item.name.includes('branches'))) {
        branchGeometry = geometry;
      }
      if (materials.some(item => item.name.includes('branches') || item.name.includes('trunk'))) {
        const vertices = geometry.getAttribute('position'), normals = geometry.getAttribute('normal');
        for (let index = 0; index < vertices.count; index++) {
          const point = new THREE.Vector3().fromBufferAttribute(vertices, index);
          const radius = Math.hypot(point.x, point.z);
          if (point.y < 1.5 || point.y > 3.1 || radius < 0.65 || radius > 1.5 || normals.getY(index) < 0.65) continue;
          const score = normals.getY(index) - Math.abs(point.y - 2.4) * 0.5 - Math.abs(radius - 0.95) * 0.4 + (materials.some(item => item.name.includes('trunk')) ? 0.6 : 0);
          if (score > perchScore) { perchScore = score; branchPerch = point.add(new THREE.Vector3(0, 0.01, 0)); }
        }
      }
      if (!Array.isArray(material)) {
        material.side = THREE.DoubleSide;
        if (material instanceof THREE.MeshStandardMaterial) material.roughness = Math.max(material.roughness, 0.8);
      }
      const instances = new THREE.InstancedMesh(geometry, material, this.treeMatrices.length);
      this.treeMatrices.forEach((matrix, index) => instances.setMatrixAt(index, matrix));
      instances.castShadow = true;
      instances.receiveShadow = true;
      instances.computeBoundingSphere();
      this.treeMeshes.push(instances);
      this.scene.add(instances);
    });
    if (!branchPerch) throw new Error('The tree asset has no suitable natural branch surface.');
    const surface = new TreeClimbSurface(trunkGeometry!, branchGeometry!);
    const climbRoute = surface.routeTo(branchPerch);
    if (!climbRoute) throw new Error('No continuous wood-surface route reaches the tree perch.');
    const perchContact = surface.topPoint(climbRoute.points[climbRoute.points.length - 1].position);
    if (!perchContact) throw new Error('Reachable tree branch has no supporting upper surface.');
    branchPerch = perchContact.position.add(new THREE.Vector3(0, 0.012, 0));
    this.treeMatrices.forEach((matrix, index) => {
      const trunk = this.treePositions[index];
      if (Math.abs(trunk.x) < 103 && Math.abs(trunk.z) < 103 && !remoteDens.some(den => Math.hypot(trunk.x - den.x, trunk.z - den.z) < 32)) this.perches.push({ trunk: trunk.clone(), position: branchPerch!.clone().applyMatrix4(matrix), climb: { surface, route: climbRoute, matrix: matrix.clone(), inverse: matrix.clone().invert() } });
    });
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
        if (Math.abs(x) > 100 || Math.abs(z) > 100) return false;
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

  private buildWildlife(source: THREE.Group): void {
    const bounds = new THREE.Box3().setFromObject(source);
    const center = bounds.getCenter(new THREE.Vector3());
    source.position.sub(new THREE.Vector3(center.x, bounds.min.y, center.z));
    for (let index = 0; index < 3; index++) {
      const rodent = new THREE.Group();
      rodent.add(source.clone());
      rodent.scale.setScalar(2.1);
      rodent.position.set(7 + index * 5, groundHeight(7 + index * 5, 13 - index * 9), 13 - index * 9);
      this.scene.add(rodent);
      this.animals.push(rodent);
      this.wildlife.push({ kind: 'rodent', mesh: rodent, mood: 'idle', direction: new THREE.Vector3(0, 0, 1), phase: index, home: rodent.position.clone() });
    }
    const placements: { kind: Exclude<AnimalKind, 'rodent'>; x: number; z: number }[] = [
      ...Array.from({ length: animalPopulation.slug }, () => ({ kind: 'slug' as const, x: 0, z: 0 })),
      ...Array.from({ length: animalPopulation['orange-slug'] }, () => ({ kind: 'orange-slug' as const, x: 0, z: 0 })),
      ...Array.from({ length: animalPopulation.hare }, () => ({ kind: 'hare' as const, x: 0, z: 0 })),
      { kind: 'red-deer', x: -14, z: 6 }, { kind: 'red-deer', x: -61, z: 27 },
      { kind: 'roe-deer', x: 15, z: -17 }, { kind: 'roe-deer', x: 42, z: -48 }, { kind: 'roe-deer', x: -29, z: 60 },
      { kind: 'wild-boar', x: -9, z: -8 }, { kind: 'wild-boar', x: 65, z: -9 }, { kind: 'wild-boar', x: -68, z: -33 },
      ...remoteDens,
      ...Array.from({ length: animalPopulation.squirrel }, () => ({ kind: 'squirrel' as const, x: 0, z: 0 })),
    ];
    const spawnRandom = randomGenerator(this.runSeed + 103);
    let remoteIndex = 0;
    for (const [index, placement] of placements.entries()) {
      const mesh = createAnimal(placement.kind);
      const location: { x: number; z: number; bush?: Bush } = isRemoteAnimal(placement.kind)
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
      this.wildlife.push({ kind: placement.kind, mesh, mood: concealed ? 'hidden' : 'idle', direction: new THREE.Vector3(0, 0, 1), phase: index * 1.7, home: mesh.position.clone(), resting: location.bush });
    }
    for (const animal of this.wildlife.filter(item => item.kind === 'rodent')) {
      const location = this.animalLocation(animal.kind, spawnRandom);
      animal.mesh.position.set(location.x, groundHeight(location.x, location.z), location.z); animal.home.copy(animal.mesh.position); animal.resting = location.bush;
    }
    const usedPerches = new Set<THREE.Vector3>();
    for (const kind of Object.keys(birdSpecies) as (keyof typeof birdSpecies)[]) for (let index = 0; index < 2; index++) {
      const available = this.perches.slice(0, 90).filter(perch => !usedPerches.has(perch.position));
      const mesh = createAnimal(kind), perch = available[Math.floor(spawnRandom() * available.length)];
      usedPerches.add(perch.position);
      mesh.position.copy(perch.position); mesh.rotation.y = spawnRandom() * Math.PI * 2; mesh.userData.animalKind = kind;
      this.scene.add(mesh); this.animals.push(mesh);
      this.wildlife.push({ kind, mesh, mood: 'idle', direction: new THREE.Vector3(0, 0, 1), phase: spawnRandom() * 6, home: perch.position.clone(), nextSongAt: this.elapsed + birdSongInterval + spawnRandom() * 2 });
    }
    this.update(0, new THREE.Vector3(0, 0, 26));
  }

  private blocksWander(point: THREE.Vector3): boolean {
    return Math.abs(point.x) > worldLimit - 3 || Math.abs(point.z) > worldLimit - 3
      || streamDistance(point.x, point.z) < 1.5
      || remoteDens.some(den => Math.hypot(point.x - den.x, point.z - den.z) < 40)
      || this.treePositions.some(tree => Math.hypot(point.x - tree.x, point.z - tree.z) < 1.1)
      || this.bushes.some(bush => Math.hypot(point.x - bush.x, point.z - bush.z) < bush.radius + 0.3);
  }

  private updateBird(animal: AnimalInstance, delta: number, camera: THREE.Vector3): void {
    const position = animal.mesh.position;
    const distance = Math.hypot(position.x - camera.x, position.z - camera.z);
    if (delta > 0 && !animal.flight && distance < animalRules[animal.kind].flee) {
      const target = this.perches.filter(perch => Math.hypot(perch.position.x - camera.x, perch.position.z - camera.z) > animalRules[animal.kind].safe && perch.position.distanceTo(position) > 12).sort((first, second) => first.position.distanceToSquared(position) - second.position.distanceToSquared(position))[0];
      if (target) {
        const away = position.clone().sub(camera).setY(0).normalize();
        const curve = new THREE.CatmullRomCurve3([position.clone(), position.clone().addScaledVector(away, 5).add(new THREE.Vector3(0, 3, 0)), target.position.clone().add(new THREE.Vector3(0, 2.5, 0)), target.position.clone()]);
        animal.flight = { curve, progress: 0, duration: Math.max(2, curve.getLength() / animalRules[animal.kind].speed) };
        animal.mood = 'fleeing'; this.disturbances++; this.discoveries.discover(animal);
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
      animal.nextSongAt = this.elapsed + birdSongInterval;
      if (!animal.flight && distance < 60) this.onAnimalCall?.(animal.kind, distance);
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
        state.climb = { ...target.climb!, segment: 0, progress: 0 };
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
      state.state = climb.segment < climb.route.branchIndex ? 'climbing' : 'branch';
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
      if (climb.segment === points.length - 1) { state.state = 'perched'; animal.mood = 'alert'; position.copy(state.perch); animal.mesh.rotation.x = 0; animal.mesh.rotation.z = 0; }
    } else if (state.state === 'branch') {
      if (travel(state.perch, 1.1)) { state.state = 'perched'; animal.mood = 'alert'; }
    } else if (state.state === 'perched') {
      animal.mesh.rotation.y = Math.atan2(camera.x - position.x, camera.z - position.z);
    } else if (state.state === 'ground') {
      moving = advanceIdleWander(animal, this.elapsed, delta, this.idleRandom, point => point.distanceTo(animal.home) > 6 || this.blocksWander(point));
      position.y = groundHeight(position.x, position.z);
    }
    if (delta > 0 && state.state === 'perched' && state.calls === 0) {
      state.calls = 2;
      this.onAnimalCall?.('squirrel', distance, 2);
    }
    animal.mesh.userData.state = state.state;
    animateAnimal(animal, this.elapsed, moving);
  }

  update(delta: number, cameraPosition: THREE.Vector3): void {
    this.lastViewPosition.copy(cameraPosition);
    this.elapsed += delta;
    this.waterTime.value = this.elapsed;
    if (this.streamTexture) this.streamTexture.offset.y -= delta * 0.035;
    for (const animal of this.wildlife) {
      if (isBird(animal.kind)) { this.updateBird(animal, delta, cameraPosition); continue; }
      if (animal.kind === 'squirrel') { this.updateSquirrel(animal, delta, cameraPosition); continue; }
      const position = animal.mesh.position;
      const away = new THREE.Vector3(position.x - cameraPosition.x, 0, position.z - cameraPosition.z);
      const distance = away.length();
      const alreadyFleeing = animal.mood === 'fleeing';
      const alreadyWarning = !!animal.warning;
      if (delta > 0 && advanceAnimalWarning(animal, distance, delta)) {
        if (!alreadyWarning && !isRemoteAnimal(animal.kind)) this.disturbances++;
        if (isRemoteAnimal(animal.kind)) this.discoveries.discover(animal);
        this.onAnimalCall?.(animal.kind, distance);
      }
      if (delta > 0 && !alreadyFleeing && animal.mood === 'fleeing') this.discoveries.discover(animal);
      if (delta > 0 && isSlug(animal.kind) && distance < 1.2) this.discoveries.discover(animal);
      if (isRemoteAnimal(animal.kind)) {
        animal.mesh.visible = animal.mood !== 'hidden';
        if (animal.mesh.visible) animal.mesh.rotation.y = Math.atan2(-away.x, -away.z);
        if (animal.warning?.complete && delta > 0) this.encounter ??= animal.kind;
        animateAnimal(animal, this.elapsed, false);
        animal.mesh.userData.mood = animal.mood;
        continue;
      }
      let moving = false, walking = false;
      if (isSlug(animal.kind)) {
        position.x += Math.sin(animal.phase) * animalRules.slug.speed * delta;
        position.z += Math.cos(animal.phase) * animalRules.slug.speed * delta;
      } else if (animal.mood === 'fleeing') {
        animal.wander = undefined;
        const preferred = animalMovement(animal.kind, animal.mood, away, this.elapsed, animal.phase);
        if (!alreadyFleeing) animal.direction.copy(preferred.direction);
        away.normalize();
        if (away.lengthSq() < 0.5) away.set(Math.sin(animal.phase), 0, Math.cos(animal.phase));
        let best: THREE.Vector3 | undefined;
        let bestScore = -Infinity;
        for (const angle of [0, -0.5, 0.5, -1, 1, -1.6, 1.6]) {
          const direction = preferred.direction.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
          const candidate = position.clone().addScaledVector(direction, 2.2);
          if (Math.abs(candidate.x) > worldLimit - 2 || Math.abs(candidate.z) > worldLimit - 2) continue;
          if (remoteDens.some(den => Math.hypot(candidate.x - den.x, candidate.z - den.z) < 40)) continue;
          if (this.treePositions.some(tree => Math.hypot(candidate.x - tree.x, candidate.z - tree.z) < 0.95)) continue;
          const habitat = habitatAt(candidate.x, candidate.z);
          const cover = animal.kind !== 'red-deer' && bushAt(this.bushes, candidate.x, candidate.z, 0.7) ? 0.8 : 0;
          const score = direction.dot(preferred.direction) * 4 + direction.dot(away) + (habitat === 'dense' ? 0.3 : 0) + cover;
          if (score > bestScore) { bestScore = score; best = direction; }
        }
        if (best) {
          animal.direction.lerp(best, Math.min(1, delta * 7)).normalize();
          position.addScaledVector(animal.direction, preferred.speed * delta);
          animal.mesh.rotation.y = Math.atan2(animal.direction.x, animal.direction.z);
          moving = true;
        }
      } else if (animal.mood === 'alert') {
        animal.mesh.rotation.y = Math.atan2(-away.x, -away.z);
        animal.wander = undefined;
      } else if (!animal.resting) {
        walking = advanceIdleWander(animal, this.elapsed, delta, this.idleRandom, point => this.blocksWander(point));
      }
      position.x = THREE.MathUtils.clamp(position.x, -worldLimit + 1, worldLimit - 1);
      position.z = THREE.MathUtils.clamp(position.z, -worldLimit + 1, worldLimit - 1);
      position.y = groundHeight(position.x, position.z) + (moving ? Math.abs(Math.sin(this.elapsed * 13 + animal.phase)) * (animal.kind === 'hare' ? 0.12 : 0.035) : 0);
      if (animal.mood === 'fleeing') animal.resting = undefined;
      else if (alreadyFleeing && animal.mood === 'idle' && !isSlug(animal.kind) && animal.kind !== 'red-deer') animal.resting = bushAt(this.bushes, position.x, position.z, 0.7);
      this.poseResting(animal, delta);
      animateAnimal(animal, this.elapsed, moving || walking, walking && !moving ? 0.4 : 1);
      animal.mesh.userData.mood = animal.mood;
    }
    if (this.elapsed - this.lastCull > 0.6) {
      this.lastCull = this.elapsed;
      for (const mesh of this.treeMeshes) {
        let visible = 0;
        this.treeMatrices.forEach((matrix, index) => {
          if (this.treePositions[index].distanceTo(cameraPosition) < (this.lowQuality ? 38 : 62)) mesh.setMatrixAt(visible++, matrix);
        });
        mesh.count = visible;
        mesh.instanceMatrix.needsUpdate = true;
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
    if (this.grass) this.grass.count = low ? 23000 : 75000;
    this.update(0, this.lastViewPosition);
  }

  resetWildlife(): void {
    this.discoveries.reset();
    this.runSeed = (this.runSeed + 1 + Math.floor(Math.random() * 2147483646)) % 2147483647;
    const random = randomGenerator(this.runSeed + 103);
    this.encounter = null;
    this.disturbances = 0;
    this.forester.reset();
    this.foresterMesh.visible = false;
    let remoteIndex = 0;
    let hareIndex = 0;
    const usedPerches = new Set<THREE.Vector3>();
    this.occupiedBushes.clear();
    for (const animal of this.wildlife) {
      if (isBird(animal.kind)) {
        const available = this.perches.slice(0, 90).filter(perch => perch.position.distanceTo(animal.home) > 1 && !usedPerches.has(perch.position));
        const perch = available[Math.floor(random() * available.length)];
        usedPerches.add(perch.position);
        animal.mesh.position.copy(perch.position); animal.home.copy(perch.position); animal.flight = undefined; animal.mood = 'idle'; animal.mesh.userData.baseYaw = animal.mesh.userData.perchY = undefined; animal.nextSongAt = this.elapsed + birdSongInterval + random() * 2; continue;
      }
      const den = isRemoteAnimal(animal.kind) ? remoteDens[remoteIndex++] : null;
      const location: { x: number; z: number; bush?: Bush } = den ? remoteAnimalLocation(remoteIndex - 1, random)
        : animal.kind === 'hare' && hareIndex++ === 0 ? { x: 6 + random() * 14, z: 8 + random() * 8 } : this.animalLocation(animal.kind, random);
      animal.phase = random() * Math.PI * 2;
      animal.home.set(location.x, groundHeight(location.x, location.z), location.z);
      animal.mesh.position.copy(animal.home);
      animal.resting = location.bush;
      animal.mesh.rotation.y = animal.phase;
      animal.mood = isRemoteAnimal(animal.kind) ? 'hidden' : 'idle';
      this.poseResting(animal, 0);
      animal.warning = undefined;
      animal.squirrel = undefined; animal.mesh.rotation.x = 0;
      animal.mesh.visible = !isRemoteAnimal(animal.kind);
      animal.direction.set(0, 0, 1);
      animateAnimal(animal, 0, false);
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
      return { x, z };
    }
    return { x: 10 + random() * 8, z: 8 + random() * 8 };
  }

  updateForester(delta: number, camera: THREE.Vector3, moving: boolean, quiet: boolean): void {
    const policy = this.forester;
    const origin = new THREE.Vector3(policy.position.x, groundHeight(policy.position.x, policy.position.z) + 1.6, policy.position.z);
    const direction = camera.clone().sub(origin);
    const ray = new THREE.Raycaster(origin, direction.clone().normalize(), 0, direction.length());
    const visible = policy.mode !== 'absent' && !ray.intersectObjects(this.obstacles, false).length;
    const before = { ...policy.position };
    policy.update(delta, { x: camera.x, z: camera.z, moving, quiet }, visible);
    if (this.treePositions.some(tree => Math.hypot(tree.x - policy.position.x, tree.z - policy.position.z) < 0.75)) {
      policy.position.x = before.x + delta * 1.2;
      policy.position.z = before.z;
    }
    this.foresterMesh.visible = policy.mode !== 'absent';
    this.foresterMesh.position.set(policy.position.x, groundHeight(policy.position.x, policy.position.z), policy.position.z);
    this.foresterMesh.rotation.y = Math.atan2(policy.destination.x - policy.position.x, policy.destination.z - policy.position.z);
    for (const child of this.foresterMesh.children) if (child.name === 'leg' || child.name === 'arm') {
      const stride = policy.mode === 'questioning' ? 0 : Math.sin(this.elapsed * 7 + (child.position.x < 0 ? 0 : Math.PI));
      child.rotation.x = stride * (child.name === 'arm' ? -0.25 : 0.34);
      const knee = child.getObjectByName('knee'); if (knee) knee.rotation.x = Math.max(0, -stride) * 0.4;
    }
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

  spawns(): { kind: MushroomKind; position: Position }[] {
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
    const kinds: MushroomKind[] = ['porcini', 'fly-agaric', 'chanterelle', ...(Object.keys(species) as MushroomKind[]).filter(kind => !['porcini', 'fly-agaric', 'chanterelle'].includes(kind))];
    return positions.map(([x, z], index) => ({ kind: kinds[index % kinds.length], position: { x, y: groundHeight(x, z), z } }));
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
    this.streamTexture.wrapS = this.streamTexture.wrapT = THREE.RepeatWrapping; this.streamTexture.repeat.set(1, 100);
    const positions: number[] = [], uv: number[] = [], indices: number[] = [];
    for (let index = 0; index <= 600; index++) {
      const z = -92 + index / 600 * 184;
      const center = streamCenter(z);
      for (const side of [-1, 1]) { positions.push(center + side * streamHalfWidth(z, side), naturalGround(center, z) - 0.24, z); uv.push((side + 1) / 2, index / 600); }
      if (index < 600) { const base = index * 2; indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2); }
    }
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geometry.setIndex(indices); geometry.computeVertexNormals();
    const waterMaterial = new THREE.MeshStandardMaterial({ map: this.streamTexture, color: '#b5dad2', roughness: 0.22, metalness: 0.15, transparent: true, opacity: 0.82, side: THREE.DoubleSide });
    waterMaterial.onBeforeCompile = shader => {
      shader.uniforms.uFlowTime = this.waterTime;
      shader.uniforms.uFlowRocks = { value: streamRocks.map(rock => new THREE.Vector3(rock.x, rock.z, rock.radius)) };
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWaterWorld;');
      shader.vertexShader = shader.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWaterWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWaterWorld;\nuniform float uFlowTime;\nuniform vec3 uFlowRocks[24];');
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
        vec2 waterPoint = vWaterWorld.xz;
        vec2 current = vec2(0.0, 1.0);
        float exposedStone = 0.0;
        float foam = 0.0;
        for (int rockIndex = 0; rockIndex < 24; rockIndex++) {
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
        float riverCenter = 46.0 + sin(waterPoint.y * 0.075) * 14.0 + sin(waterPoint.y * 0.155 + 0.6) * 4.5;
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
      `);
    };
    const water = new THREE.Mesh(geometry, waterMaterial); water.name = 'Little stream'; this.scene.add(water);
    const riverStones = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshStandardMaterial({ color: '#687368', roughness: 0.68 }), streamRocks.length);
    const rockTransform = new THREE.Object3D();
    streamRocks.forEach((rock, index) => {
      rockTransform.position.set(rock.x, naturalGround(rock.x, rock.z) - 0.26, rock.z);
      rockTransform.scale.set(rock.radius, rock.radius * 0.65, rock.radius * 1.15); rockTransform.rotation.set(index * 0.8, index * 1.7, index * 0.3); rockTransform.updateMatrix(); riverStones.setMatrixAt(index, rockTransform.matrix);
      this.physics.createCollider(RAPIER.ColliderDesc.ball(rock.radius * 0.65).setTranslation(rock.x, rockTransform.position.y, rock.z));
    });
    riverStones.castShadow = true; riverStones.receiveShadow = true; this.scene.add(riverStones);
    const stones = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.13, 1), new THREE.MeshStandardMaterial({ color: '#7f8971', roughness: 1 }), 150);
    const transform = new THREE.Object3D();
    for (let index = 0; index < stones.count; index++) {
      const z = -90 + random() * 180, side = index % 2 ? -1 : 1, x = streamCenter(z) + side * (streamHalfWidth(z, side) + 0.12 + random() * 0.25);
      transform.position.set(x, groundHeight(x, z) - 0.02, z); transform.scale.set(0.6 + random(), 0.4 + random() * 0.5, 0.6 + random()); transform.rotation.set(random(), random(), random()); transform.updateMatrix(); stones.setMatrixAt(index, transform.matrix);
    }
    stones.receiveShadow = true; this.scene.add(stones);
  }
}