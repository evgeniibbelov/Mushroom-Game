import * as THREE from 'three';

export type BushKind = 'hazel' | 'blackthorn' | 'willow';

export interface BushSpecies {
  asset: string;
  german: string;
  english: string;
  russian: string;
  latin: string;
  count: number;
  radius: [number, number];
  sprigs: [number, number];
  // Height of one model plant is multiplied by a value in this range.
  scale: [number, number];
  lean: [number, number];
  tint: THREE.ColorRepresentation;
  minHideRadius: number;
}

export const bushSpecies: Record<BushKind, BushSpecies> = {
  hazel: { asset: 'shrub_01', german: 'Haselnuss', english: 'Common hazel', russian: 'Лещина обыкновенная', latin: 'Corylus avellana', count: 34, radius: [1.2, 2.0], sprigs: [64, 80], scale: [3.0, 4.6], lean: [0.15, 0.6], tint: '#dcebc4', minHideRadius: 1.2 },
  blackthorn: { asset: 'shrub_04', german: 'Schlehe', english: 'Blackthorn', russian: 'Тёрн колючий', latin: 'Prunus spinosa', count: 30, radius: [1.0, 1.7], sprigs: [30, 42], scale: [6.5, 9.5], lean: [0.25, 0.95], tint: '#cfd8c3', minHideRadius: 1.0 },
  willow: { asset: 'shrub_02', german: 'Salweide', english: 'Goat willow', russian: 'Ива козья', latin: 'Salix caprea', count: 26, radius: [1.5, 2.3], sprigs: [14, 20], scale: [0.95, 1.45], lean: [0, 0.3], tint: '#cdeeb0', minHideRadius: 1.4 },
};
/** Leaf green of each species as seen from afar. */
const farGreen: Record<BushKind, string> = { hazel: '#4f6e2c', blackthorn: '#475f31', willow: '#62803c' };
export const bushKinds = Object.keys(bushSpecies) as BushKind[];

export interface Sprig {
  variant: number;
  base: THREE.Vector3;
  quaternion: THREE.Quaternion;
  scale: number;
  color: THREE.Color;
}

export interface Bush {
  kind: BushKind;
  x: number;
  z: number;
  radius: number;
  height: number;
  sprigs: Sprig[];
}

/** A smaller copy of a planned bush, for scrub that thins out onto open ground: sprigs, spread and height all shrink about its centre. */
export function shrinkBush(bush: Bush, factor: number): Bush {
  const sprigs = bush.sprigs.map(sprig => ({ ...sprig, scale: sprig.scale * factor, base: new THREE.Vector3(bush.x + (sprig.base.x - bush.x) * factor, 0, bush.z + (sprig.base.z - bush.z) * factor) }));
  return { ...bush, radius: bush.radius * factor, height: bush.height * factor, sprigs };
}

export type VariantHeights = Record<BushKind, number[]>;

export function planBush(kind: BushKind, x: number, z: number, random: () => number, variantHeights: number[]): Bush {
  const species = bushSpecies[kind];
  const radius = species.radius[0] + random() * (species.radius[1] - species.radius[0]);
  const count = Math.round(species.sprigs[0] + random() * (species.sprigs[1] - species.sprigs[0]));
  const tint = new THREE.Color(species.tint);
  const sprigs: Sprig[] = [];
  let height = 0;
  for (let index = 0; index < count; index++) {
    const angle = random() * Math.PI * 2;
    const maxRing = radius * (kind === 'willow' ? 0.3 : 0.22);
    const ring = Math.sqrt(random()) * maxRing, outer = ring / maxRing;
    const direction = angle + (random() - 0.5) * 0.7;
    const lean = (species.lean[0] + random() * (species.lean[1] - species.lean[0])) * (0.35 + 0.65 * outer);
    const spin = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), random() * Math.PI * 2);
    const tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.sin(direction), 0, -Math.cos(direction)), lean);
    const variant = Math.floor(random() * variantHeights.length);
    // Sprigs near the centre stand taller and outer ones are shorter, which gives the rounded outline of a real shrub.
    const scale = (species.scale[0] + random() * (species.scale[1] - species.scale[0])) * (1 - outer * 0.14);
    const base = new THREE.Vector3(x + Math.cos(angle) * ring, 0, z + Math.sin(angle) * ring);
    const shade = 0.82 + random() * 0.18;
    sprigs.push({ variant, base, quaternion: tilt.multiply(spin), scale, color: tint.clone().multiplyScalar(shade) });
    height = Math.max(height, variantHeights[variant] * scale * Math.cos(lean));
  }
  return { kind, x, z, radius, height, sprigs };
}

export interface SitePlan {
  propose(kind: BushKind, random: () => number): { x: number; z: number };
  accept(kind: BushKind, x: number, z: number, radius: number): boolean;
}

export function planBushes(random: () => number, heights: VariantHeights, plan: SitePlan): Bush[] {
  const bushes: Bush[] = [];
  for (const kind of bushKinds) {
    const species = bushSpecies[kind];
    let placed = 0;
    for (let attempt = 0; attempt < 6000 && placed < species.count; attempt++) {
      const { x, z } = plan.propose(kind, random);
      const bush = planBush(kind, x, z, random, heights[kind]);
      if (!plan.accept(kind, x, z, bush.radius)) continue;
      if (bushes.some(other => Math.hypot(other.x - x, other.z - z) < (other.radius + bush.radius) * 0.85 + 0.4)) continue;
      bushes.push(bush); placed++;
    }
  }
  return bushes;
}

export interface BushModel {
  geometries: THREE.BufferGeometry[];
  heights: number[];
  material: THREE.Material;
}

export function bushModel(source: THREE.Group): BushModel {
  source.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = [];
  source.traverse(object => { if (object instanceof THREE.Mesh) meshes.push(object); });
  meshes.sort((first, second) => first.name.localeCompare(second.name, undefined, { numeric: true }));
  const geometries = meshes.map(mesh => { const geometry = mesh.geometry.clone(); geometry.applyMatrix4(mesh.matrixWorld); geometry.computeBoundingBox(); return geometry; });
  const material = meshes[0].material as THREE.MeshStandardMaterial;
  material.side = THREE.DoubleSide;
  material.roughness = Math.max(material.roughness, 0.85);
  return { geometries, heights: geometries.map(geometry => geometry.boundingBox!.max.y), material };
}

export class BushLayer {
  private readonly meshes = new Map<string, THREE.InstancedMesh>();
  private readonly matrix = new THREE.Matrix4();
  private readonly scale = new THREE.Vector3();
  private readonly scene: THREE.Scene;
  private readonly bushes: Bush[];
  private readonly far: THREE.InstancedMesh;
  private readonly farTint = new THREE.Color();
  private readonly turn = new THREE.Quaternion();
  private readonly place = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly ground: (x: number, z: number) => number;

  constructor(scene: THREE.Scene, bushes: Bush[], models: Record<BushKind, BushModel>, ground: (x: number, z: number) => number) {
    this.scene = scene; this.bushes = bushes; this.ground = ground;
    for (const kind of bushKinds) {
      models[kind].geometries.forEach((geometry, variant) => {
        const capacity = bushes.reduce((sum, bush) => sum + (bush.kind === kind ? bush.sprigs.filter(sprig => sprig.variant === variant).length : 0), 0);
        const mesh = new THREE.InstancedMesh(geometry, models[kind].material, Math.max(1, capacity));
        mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.count = 0;
        mesh.name = `${bushSpecies[kind].english} ${variant + 1}`;
        mesh.setColorAt(0, new THREE.Color('#ffffff'));
        this.meshes.set(`${kind}:${variant}`, mesh);
        scene.add(mesh);
      });
    }
    // Bushes beyond the detailed range are drawn as soft blobs in their own colour, so the scrub never pops in or out with distance.
    this.far = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: 1 }), Math.max(1, bushes.length * 2));
    this.far.frustumCulled = false; this.far.count = 0; this.far.setColorAt(0, new THREE.Color('#ffffff')); scene.add(this.far);
    this.cull(new THREE.Vector3(0, 0, 26), false);
  }

  // Distant bushes keep a thinned subset of their sprigs, so the whole forest edge stays visible without paying for every leaf.
  cull(position: THREE.Vector3, low: boolean): void {
    const range = low ? 36 : 60, full = low ? 11 : 16, medium = low ? 20 : 34;
    const counts = new Map<string, number>();
    for (const mesh of this.meshes.values()) mesh.count = 0;
    let farCount = 0;
    for (const bush of this.bushes) {
      const distance = Math.hypot(bush.x - position.x, bush.z - position.z) - bush.radius;
      if (distance > range) {
        // Each bush is two lumpy lobes in its species' own leaf green, never the pale tint the detailed model borrows from its leaf texture.
        const h = Math.abs(Math.sin(bush.x * 12.9898 + bush.z * 78.233) * 43758.5453) % 1, h2 = Math.abs(Math.sin(bush.x * 3.7 - bush.z * 9.1) * 9631.7) % 1;
        this.farTint.set(farGreen[bush.kind]).offsetHSL((h - 0.5) * 0.05, (h2 - 0.5) * 0.12, (h2 - 0.5) * 0.1);
        this.turn.setFromAxisAngle(this.up, h * Math.PI);
        const ground = this.ground(bush.x, bush.z), spread = bush.radius * (0.8 + 0.25 * h2);
        this.scale.set(spread, Math.max(0.2, bush.height * (0.42 + 0.14 * h)), spread * (0.8 + 0.3 * h));
        this.matrix.compose(this.place.set(bush.x, ground + bush.height * 0.38, bush.z), this.turn, this.scale);
        this.far.setMatrixAt(farCount, this.matrix); this.far.setColorAt(farCount, this.farTint); farCount++;
        const side = h * Math.PI * 2 + 2;
        this.scale.set(spread * 0.6, Math.max(0.15, bush.height * 0.34), spread * 0.55);
        this.matrix.compose(this.place.set(bush.x + Math.cos(side) * spread * 0.45, ground + bush.height * 0.28, bush.z + Math.sin(side) * spread * 0.45), this.turn, this.scale);
        this.far.setMatrixAt(farCount, this.matrix); this.far.setColorAt(farCount, this.farTint.multiplyScalar(0.92)); farCount++;
        continue;
      }
      const share = distance < full ? 1 : distance < medium ? 0.5 : 0.22;
      const visible = Math.ceil(bush.sprigs.length * share);
      for (let index = 0; index < visible; index++) {
        const sprig = bush.sprigs[index], key = `${bush.kind}:${sprig.variant}`, mesh = this.meshes.get(key)!;
        const slot = counts.get(key) ?? 0;
        if (slot >= mesh.instanceMatrix.count) continue;
        this.scale.setScalar(sprig.scale);
        this.matrix.compose(new THREE.Vector3(sprig.base.x, this.ground(sprig.base.x, sprig.base.z) - 0.04, sprig.base.z), sprig.quaternion, this.scale);
        mesh.setMatrixAt(slot, this.matrix); mesh.setColorAt(slot, sprig.color);
        counts.set(key, slot + 1);
      }
    }
    this.far.count = farCount; this.far.instanceMatrix.needsUpdate = true; if (this.far.instanceColor) this.far.instanceColor.needsUpdate = true;
    for (const [key, mesh] of this.meshes) {
      mesh.count = counts.get(key) ?? 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  get instanceCount(): number { let total = 0; for (const mesh of this.meshes.values()) total += mesh.count; return total; }
}

export function bushAt(bushes: readonly Bush[], x: number, z: number, share = 1): Bush | undefined {
  return bushes.find(bush => Math.hypot(bush.x - x, bush.z - z) < bush.radius * share);
}
