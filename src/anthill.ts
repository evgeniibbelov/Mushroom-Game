import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * A red wood ant (Formica rufa) hill: a big dome of spruce needles and twigs against the foot of a tree, with trails running out across
 * the forest floor. Hundreds of ants run the trails, loaded with needles, twigs, leaf scraps and dead insects on the way home, and more
 * crawl over the dome carrying pupae and building material between the entrances.
 */

export interface AntSite { x: number; y: number; z: number; /** Mound radius and height in metres. */ radius: number; height: number; /** Direction (radians) in which the tree stands, so no trail leaves that way. */ treeAngle: number }
export interface AntTrail { points: THREE.Vector3[]; length: number; /** The lane ends at a tree (aphids) rather than open ground. */ aphids: boolean }
export interface AntPlanOptions { ground: (x: number, z: number) => number; /** True where a trail may not go (trees, water, stones). */ blocked: (x: number, z: number) => boolean }

const TAU = Math.PI * 2;
/** Life-size is 9 mm; drawn larger so that it can be seen from standing height. */
const antLength = 0.03;
const maxWalkers = 560;
const maxDome = 190;
export const antRange = 48;

/** Plan up to seven trails leaving the mound, bending as they go and turning aside from trees. */
export function planAntTrails(site: AntSite, options: AntPlanOptions, random: () => number): AntTrail[] {
  const trails: AntTrail[] = [];
  const wanted = 7, starts: number[] = [];
  for (let attempt = 0; attempt < 240 && trails.length < wanted; attempt++) {
    const base = random() * TAU;
    if (starts.some(other => Math.abs(Math.atan2(Math.sin(base - other), Math.cos(base - other))) < 0.55)) continue;
    if (Math.abs(Math.atan2(Math.sin(base - site.treeAngle), Math.cos(base - site.treeAngle))) < 0.7) continue;
    let heading = base, x = site.x + Math.cos(base) * site.radius * 1.02, z = site.z + Math.sin(base) * site.radius * 1.02;
    const points = [new THREE.Vector3(x, options.ground(x, z), z)];
    const length = 6 + random() * 9, bend = (random() - 0.5) * 0.5;
    let travelled = 0, aphids = false;
    while (travelled < length) {
      heading += bend * 0.05 + (random() - 0.5) * 0.18;
      let nx = x + Math.cos(heading) * 0.3, nz = z + Math.sin(heading) * 0.3, turned = 0;
      while (options.blocked(nx, nz) && turned < 8) { heading += 0.35 * (turned % 2 ? -1 : 1) * (1 + Math.floor(turned / 2)); nx = x + Math.cos(heading) * 0.3; nz = z + Math.sin(heading) * 0.3; turned++; }
      if (turned >= 8) { aphids = true; break; }
      x = nx; z = nz; travelled += 0.3;
      points.push(new THREE.Vector3(x, options.ground(x, z), z));
    }
    if (points.length < 10) continue;
    // A lane that ends at a tree is the aphid run: the ants milk the trunk's aphids.
    if (!aphids && options.blocked(x + Math.cos(heading) * 1.2, z + Math.sin(heading) * 1.2)) aphids = true;
    starts.push(base);
    trails.push({ points, length: (points.length - 1) * 0.3, aphids });
  }
  return trails;
}

function pointAlong(trail: AntTrail, u: number, into: THREE.Vector3, tangent: THREE.Vector3): void {
  const f = Math.min(Math.max(u, 0), 0.9999) * (trail.points.length - 1), i = Math.floor(f), t = f - i;
  const a = trail.points[i], b = trail.points[i + 1];
  into.lerpVectors(a, b, t); tangent.subVectors(b, a).normalize();
}

// --- Models ---------------------------------------------------------------------------------------------------------

function paint(geometry: THREE.BufferGeometry, color: string, leg = 0, weight = 0): THREE.BufferGeometry {
  const count = geometry.getAttribute('position').count, tint = new THREE.Color(color), colors = new Float32Array(count * 3), legs = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) { colors[i * 3] = tint.r; colors[i * 3 + 1] = tint.g; colors[i * 3 + 2] = tint.b; legs[i * 2] = leg; legs[i * 2 + 1] = weight; }
  const clean = geometry.index ? geometry.toNonIndexed() : geometry;
  if (clean !== geometry) { geometry.dispose(); }
  const n = clean.getAttribute('position').count;
  clean.setAttribute('color', new THREE.BufferAttribute(count === n ? colors : new Float32Array(n * 3).map((_, k) => colors[k % 3]), 3));
  clean.setAttribute('aLeg', new THREE.BufferAttribute(count === n ? legs : new Float32Array(n * 2).map((_, k) => (k % 2 ? weight : leg)), 2));
  clean.deleteAttribute('uv');
  return clean;
}
const ellipsoid = (x: number, y: number, z: number, rx: number, ry: number, rz: number, color: string): THREE.BufferGeometry => {
  const g = new THREE.SphereGeometry(1, 9, 6); g.scale(rx, ry, rz); g.translate(x, y, z); return paint(g, color);
};
/** A thin limb segment between two points. */
function limb(from: THREE.Vector3, to: THREE.Vector3, radius: number, color: string, leg = 0, weight = 0): THREE.BufferGeometry {
  const length = from.distanceTo(to), g = new THREE.CylinderGeometry(radius, radius * 0.8, length, 4, 1);
  g.rotateX(Math.PI / 2);
  const m = new THREE.Matrix4().lookAt(from, to, new THREE.Vector3(0, 1, 0)); m.setPosition(from.clone().add(to).multiplyScalar(0.5));
  g.applyMatrix4(m);
  return paint(g, color, leg, weight);
}

/** An ant of unit length along +z, head at the front: head, waist, long reddish thorax, dark abdomen, three pairs of jointed legs, elbowed antennae, mandibles. */
export function buildAntGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const dark = '#241812', red = '#9a3a16', redDark = '#7a2c10';
  parts.push(ellipsoid(0, 0.12, 0.42, 0.1, 0.085, 0.11, dark));      // head
  parts.push(ellipsoid(0.0, 0.11, 0.5, 0.045, 0.03, 0.03, dark));   // mandibles' base
  parts.push(ellipsoid(0, 0.13, 0.17, 0.085, 0.085, 0.17, red));    // thorax
  parts.push(ellipsoid(0, 0.14, -0.02, 0.05, 0.06, 0.06, redDark)); // waist (petiole)
  parts.push(ellipsoid(0, 0.15, -0.3, 0.14, 0.14, 0.28, dark));     // abdomen
  parts.push(ellipsoid(0, 0.26, -0.3, 0.07, 0.03, 0.2, '#3a2a20')); // sheen on the back of the abdomen
  for (const side of [-1, 1]) {
    // Mandibles.
    parts.push(limb(new THREE.Vector3(side * 0.04, 0.1, 0.5), new THREE.Vector3(side * 0.02, 0.09, 0.62), 0.016, '#5a3a22'));
    // Antennae: scape, then the club bent forward.
    parts.push(limb(new THREE.Vector3(side * 0.04, 0.16, 0.48), new THREE.Vector3(side * 0.13, 0.26, 0.66), 0.008, dark, 7, 0.4));
    parts.push(limb(new THREE.Vector3(side * 0.13, 0.26, 0.66), new THREE.Vector3(side * 0.12, 0.2, 0.88), 0.007, dark, 7, 0.8));
    // Legs: coxa on the thorax, femur up and out, tibia down to the foot. Alternating tripod phases.
    [0.27, 0.17, 0.07].forEach((z, row) => {
      const id = 1 + row * 2 + (side > 0 ? 1 : 0), reach = row === 0 ? 0.07 : row === 1 ? 0 : -0.08;
      const hip = new THREE.Vector3(side * 0.06, 0.1, z), knee = new THREE.Vector3(side * 0.24, 0.26, z + reach * 0.4), foot = new THREE.Vector3(side * 0.34, 0.0, z + reach);
      parts.push(limb(hip, knee, 0.012, '#2a1c14', id, 0.15));
      parts.push(limb(knee, foot, 0.009, '#2a1c14', id, 1));
    });
  }
  const merged = mergeGeometries(parts, false)!;
  parts.forEach(part => part.dispose());
  return merged;
}

function antMaterial(clock: { value: number }): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05 });
  material.onBeforeCompile = shader => {
    shader.uniforms.uTime = clock;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aLeg;\nattribute float aPhase;\nattribute float aPace;\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        if (aLeg.x > 0.5) {
          float swing = sin(uTime * (10.0 + aPace * 9.0) + aPhase * 6.2831 + mod(aLeg.x, 2.0) * 3.14159) * aLeg.y;
          transformed.z += swing * 0.16;
          transformed.y += max(0.0, cos(uTime * (10.0 + aPace * 9.0) + aPhase * 6.2831 + mod(aLeg.x, 2.0) * 3.14159)) * aLeg.y * 0.07;
          transformed.x += swing * 0.02 * sign(position.x);
        }`);
  };
  return material;
}

/** The mound's height at radius r: a steep-shouldered dome. */
export const moundProfile = (r: number, radius: number, height: number): number => {
  const t = Math.min(r / radius, 1);
  return height * Math.pow(1 - t * t, 0.72);
};
const moundSlope = (r: number, radius: number, height: number): number => (moundProfile(r + 0.01, radius, height) - moundProfile(Math.max(r - 0.01, 0), radius, height)) / 0.02;

function needleTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 1024, canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  const c = canvas.getContext('2d')!, random = (() => { let s = 4141; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();
  c.fillStyle = '#6a4a2a'; c.fillRect(0, 0, size, size);
  const palette = ['#8a6034', '#a07440', '#5a3c20', '#7a5a30', '#b08a50', '#4c3018', '#6e4a28', '#9a6a3a'];
  for (let i = 0; i < 9000; i++) {
    const x = random() * size, y = random() * size, a = random() * Math.PI, l = 10 + random() * 26;
    c.strokeStyle = palette[Math.floor(random() * palette.length)]; c.globalAlpha = 0.55 + random() * 0.4; c.lineWidth = 1 + random() * 1.6;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke();
  }
  for (let i = 0; i < 700; i++) { const x = random() * size, y = random() * size, a = random() * Math.PI, l = 30 + random() * 50; c.strokeStyle = random() < 0.5 ? '#4a301c' : '#6b4a2c'; c.globalAlpha = 0.9; c.lineWidth = 3 + random() * 3; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); }
  c.globalAlpha = 1;
  const texture = new THREE.CanvasTexture(canvas); texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
  return texture;
}

// --- Loads ----------------------------------------------------------------------------------------------------------

type Load = 0 | 1 | 2 | 3 | 4 | 5;
/** 0 nothing; 1 needle; 2 twig; 3 leaf scrap; 4 pupa; 5 dead insect. */
interface LoadModel { geometry: THREE.BufferGeometry; colors: string[]; /** How far ahead of the head it is held, its height and its yaw relative to the ant. */ ahead: number; lift: number; yaw: number }
const loadModels = (): LoadModel[] => {
  const needle = new THREE.CylinderGeometry(0.0022, 0.0022, 0.05, 4); needle.rotateX(Math.PI / 2);
  const twig = new THREE.CylinderGeometry(0.0048, 0.0042, 0.085, 5); twig.rotateX(Math.PI / 2);
  const leaf = new THREE.BoxGeometry(0.026, 0.0016, 0.034);
  const pupa = new THREE.SphereGeometry(0.0085, 8, 6); pupa.scale(0.75, 0.75, 1.25);
  const prey = new THREE.SphereGeometry(0.01, 8, 6); prey.scale(0.8, 0.7, 1.5);
  return [
    { geometry: new THREE.BufferGeometry(), colors: [], ahead: 0, lift: 0, yaw: 0 },
    { geometry: needle, colors: ['#9a7a3a', '#7a5a28', '#a58a48', '#6c6a2a'], ahead: 0.02, lift: 0.0, yaw: 0 },
    { geometry: twig, colors: ['#5a4030', '#6e5036', '#4a3626'], ahead: 0.018, lift: 0.0, yaw: 0.0 },
    { geometry: leaf, colors: ['#7a8a30', '#a07a28', '#8a5a22', '#6a7a2a'], ahead: 0.012, lift: 0.002, yaw: 0.4 },
    { geometry: pupa, colors: ['#f2ead2', '#ece0c0', '#f6f0dc'], ahead: 0.012, lift: -0.003, yaw: 0 },
    { geometry: prey, colors: ['#1c1a14', '#3a4a22', '#5a3a1c', '#2a2a30'], ahead: 0.016, lift: 0.0, yaw: 0.2 },
  ];
};

interface Runner { trail: number; u: number; dir: 1 | -1; speed: number; lane: number; phase: number; load: Load; pause: number; wobble: number }
interface Climber { r: number; angle: number; heading: number; speed: number; phase: number; load: Load; target: { r: number; angle: number }; wobble: number; pause: number }

export class AntHill {
  readonly group = new THREE.Group();
  readonly trails: AntTrail[];
  private readonly clock = { value: 0 };
  private readonly runners: Runner[] = [];
  private readonly climbers: Climber[] = [];
  readonly ants: THREE.InstancedMesh;
  readonly loads: THREE.InstancedMesh[] = [];
  private readonly loadCounts: number[] = [];
  private readonly phases: THREE.InstancedBufferAttribute;
  private readonly holes: { r: number; angle: number }[] = [];
  private elapsed = 0;
  active = false;

  readonly site: AntSite;
  private readonly ground: (x: number, z: number) => number;
  private readonly random: () => number;

  constructor(scene: THREE.Scene, site: AntSite, trails: AntTrail[], ground: (x: number, z: number) => number, random: () => number) {
    this.site = site; this.ground = ground; this.random = random;
    this.trails = trails;
    this.group.name = 'ant hill'; this.group.position.set(0, 0, 0);
    this.buildMound();
    this.buildHoles();
    this.buildLitter();

    const geometry = buildAntGeometry();
    const total = maxWalkers + maxDome;
    this.phases = new THREE.InstancedBufferAttribute(new Float32Array(total), 1);
    const pace = new THREE.InstancedBufferAttribute(new Float32Array(total), 1);
    for (let i = 0; i < total; i++) { this.phases.setX(i, random()); pace.setX(i, random()); }
    geometry.setAttribute('aPhase', this.phases); geometry.setAttribute('aPace', pace);
    this.ants = new THREE.InstancedMesh(geometry, antMaterial(this.clock), total);
    this.ants.frustumCulled = false; this.ants.name = 'ants'; this.ants.count = 0;
    const models = loadModels();
    models.forEach((model, index) => {
      const mesh = new THREE.InstancedMesh(model.geometry, new THREE.MeshStandardMaterial({ roughness: 0.8 }), index === 0 ? 1 : 260);
      mesh.frustumCulled = false; mesh.count = 0; mesh.name = `ant load ${index}`;
      const tint = new THREE.Color();
      for (let i = 0; i < mesh.instanceMatrix.count; i++) mesh.setColorAt(i, tint.set(model.colors[i % Math.max(model.colors.length, 1)] ?? '#ffffff'));
      this.loads.push(mesh); this.loadCounts.push(0);
      if (index > 0) this.group.add(mesh);
    });
    this.models = models;
    this.group.add(this.ants);
    scene.add(this.group);

    // Runners on the lanes: half going out, half coming back; each lane has its own mix of loads.
    if (trails.length) for (let i = 0; i < maxWalkers; i++) {
      const trail = Math.floor(random() * trails.length), dir: 1 | -1 = random() < 0.5 ? 1 : -1;
      this.runners.push({ trail, u: random(), dir, speed: 0.1 + random() * 0.09, lane: (random() - 0.5) * 0.11 + (dir > 0 ? 0.03 : -0.03), phase: random() * TAU, load: dir < 0 ? this.pickLoad(trail) : 0, pause: 0, wobble: random() * TAU });
    }
    for (let i = 0; i < maxDome; i++) this.climbers.push(this.newClimber());
  }
  private readonly models: LoadModel[];

  private pickLoad(trail: number): Load {
    const t = this.trails[trail], roll = this.random();
    if (t.aphids) return roll < 0.12 ? 5 : 0;
    return roll < 0.3 ? 1 : roll < 0.5 ? 2 : roll < 0.58 ? 3 : roll < 0.72 ? 5 : 0;
  }

  private newClimber(): Climber {
    const angle = this.random() * TAU, r = Math.sqrt(this.random()) * this.site.radius * 0.95, load: Load = this.random() < 0.55 ? ([1, 2, 4, 4, 3] as Load[])[Math.floor(this.random() * 5)] : 0;
    const climber: Climber = { r, angle, heading: this.random() * TAU, speed: 0.07 + this.random() * 0.07, phase: this.random() * TAU, load, target: { r: 0, angle: 0 }, wobble: this.random() * TAU, pause: 0 };
    this.retarget(climber);
    return climber;
  }
  /** A loaded ant heads for an entrance; an empty one heads for the rim, to fetch something. */
  private retarget(climber: Climber): void {
    if (climber.load) { const hole = this.holes[Math.floor(this.random() * this.holes.length)] ?? { r: 0.2, angle: 0 }; climber.target = { r: hole.r, angle: hole.angle }; }
    else climber.target = { r: this.site.radius * (0.82 + this.random() * 0.15), angle: this.random() * TAU };
  }

  private surface(r: number, angle: number, into: THREE.Vector3): THREE.Vector3 {
    const { x, y, z, radius, height } = this.site;
    return into.set(x + Math.cos(angle) * r, y + moundProfile(r, radius, height) + 0.012, z + Math.sin(angle) * r);
  }

  private buildMound(): void {
    const { x, y, z, radius, height } = this.site, rings = 26, segments = 64, random = this.random;
    const positions: number[] = [], colors: number[] = [], uvs: number[] = [], indices: number[] = [];
    const tint = new THREE.Color(), phase = random() * 10;
    for (let i = 0; i <= rings; i++) {
      for (let j = 0; j <= segments; j++) {
        const angle = (j / segments) * TAU, edge = 1.06 + 0.07 * Math.sin(angle * 3 + phase) + 0.04 * Math.sin(angle * 7 + phase * 2);
        // Rings are packed towards the rim where the profile is steep.
        const t = 1 - Math.pow(1 - i / rings, 1.5), r = t * radius * edge;
        const bump = (Math.sin(angle * 11 + r * 9 + phase) + Math.sin(angle * 5 - r * 13)) * 0.012 + (random() - 0.5) * 0.006;
        const px = x + Math.cos(angle) * r, pz = z + Math.sin(angle) * r;
        const base = Math.min(this.ground(px, pz), y + 0.4);
        const h = moundProfile(r, radius, height) * (1 + 0.04 * Math.sin(angle * 4 + phase)) + bump;
        positions.push(px, Math.max(base, y - 0.05) + h - (i === rings ? 0.06 : 0), pz);
        tint.setHSL(0.085 + random() * 0.02, 0.2 + random() * 0.1, 0.34 + random() * 0.1 + (1 - t) * 0.04); colors.push(tint.r, tint.g, tint.b);
        uvs.push((px - x) * 0.75 + 0.5, (pz - z) * 0.75 + 0.5);
      }
    }
    for (let i = 0; i < rings; i++) for (let j = 0; j < segments; j++) {
      const a = i * (segments + 1) + j, b = a + segments + 1;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)); geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices); geometry.computeVertexNormals();
    const mound = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map: needleTexture(), vertexColors: true, roughness: 0.95 }));
    mound.name = 'ant mound'; mound.receiveShadow = true; mound.castShadow = false;
    this.group.add(mound);

    // Needles and twigs laid over the dome, every one lying along the surface.
    const needles = new THREE.InstancedMesh(loadModels()[1].geometry.clone(), new THREE.MeshStandardMaterial({ roughness: 0.9 }), 3600);
    const twigs = new THREE.InstancedMesh(loadModels()[2].geometry.clone(), new THREE.MeshStandardMaterial({ roughness: 0.9 }), 900);
    const sticks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.008, 0.007, 0.3, 5).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: 0.9 }), 60);
    const matrix = new THREE.Matrix4(), position = new THREE.Vector3(), quaternion = new THREE.Quaternion(), scale = new THREE.Vector3(), colour = new THREE.Color();
    const lay = (mesh: THREE.InstancedMesh, count: number, lengthScale: number, palette: string[], floor: boolean) => {
      for (let i = 0; i < count; i++) {
        let angle: number, r: number;
        if (floor) { angle = random() * TAU; r = radius * (1.0 + random() * 1.4); } else { angle = random() * TAU; r = Math.sqrt(random()) * radius * 0.98; }
        position.set(x + Math.cos(angle) * r, 0, z + Math.sin(angle) * r);
        const inside = r < radius;
        const h = inside ? moundProfile(r, radius, height) : 0, slope = inside ? moundSlope(r, radius, height) : 0;
        position.y = (inside ? y + h : this.ground(position.x, position.z)) + 0.008 + random() * 0.01;
        const normal = new THREE.Vector3(-slope * Math.cos(angle), 1, -slope * Math.sin(angle)).normalize();
        const along = new THREE.Vector3(Math.cos(random() * TAU), 0, Math.sin(random() * TAU)); along.addScaledVector(normal, -along.dot(normal)).normalize();
        const side = new THREE.Vector3().crossVectors(normal, along);
        quaternion.setFromRotationMatrix(matrix.makeBasis(side, normal, along));
        const s = lengthScale * (0.7 + random() * 0.7); scale.set(1 + random() * 0.4, 1, s);
        mesh.setMatrixAt(i, matrix.compose(position, quaternion, scale));
        mesh.setColorAt(i, colour.set(palette[Math.floor(random() * palette.length)]).multiplyScalar(0.8 + random() * 0.4));
      }
      mesh.instanceMatrix.needsUpdate = true; mesh.frustumCulled = false; mesh.castShadow = false; this.group.add(mesh);
    };
    lay(needles, 3200, 1, ['#8a6a34', '#a08046', '#6a4a24', '#b09050', '#7a5a2c'], false);
    lay(twigs, 800, 1, ['#5a4030', '#6e5036', '#4a3626', '#7a5a40'], false);
    lay(sticks, 40, 1, ['#4a3626', '#5a4030'], false);
    // The litter that the ants have not yet carried up.
    const litter = new THREE.InstancedMesh(needles.geometry, new THREE.MeshStandardMaterial({ roughness: 0.9 }), 900);
    lay(litter, 900, 1, ['#8a6a34', '#a08046', '#6a4a24', '#4a3a1c'], true);
  }

  private buildHoles(): void {
    const { radius } = this.site, material = new THREE.MeshBasicMaterial({ color: '#0e0906' });
    for (let i = 0; i < 9; i++) {
      const angle = (i / 9) * TAU + this.random() * 0.5, r = radius * (0.15 + this.random() * 0.5);
      this.holes.push({ r, angle });
      const slope = moundSlope(r, radius, this.site.height), normal = new THREE.Vector3(-slope * Math.cos(angle), 1, -slope * Math.sin(angle)).normalize();
      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.04 + this.random() * 0.025, 12), material);
      this.surface(r, angle, disc.position); disc.position.addScaledVector(normal, 0.004);
      disc.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
      this.group.add(disc);
    }
  }

  /** The bare, trodden strip of each lane. */
  private buildLitter(): void {
    const material = new THREE.MeshBasicMaterial({ color: '#4a3622', transparent: true, opacity: 0.45, depthWrite: false });
    for (const trail of this.trails) {
      const geometry = new THREE.BufferGeometry(), positions: number[] = [], indices: number[] = [], up = new THREE.Vector3(0, 1, 0), width = 0.07;
      trail.points.forEach((point, index) => {
        const next = trail.points[Math.min(index + 1, trail.points.length - 1)], prev = trail.points[Math.max(index - 1, 0)];
        const tangent = new THREE.Vector3().subVectors(next, prev).normalize(), side = new THREE.Vector3().crossVectors(tangent, up).normalize().multiplyScalar(width * (index < 3 ? 0.6 + index * 0.2 : 1));
        positions.push(point.x - side.x, point.y + 0.012, point.z - side.z, point.x + side.x, point.y + 0.012, point.z + side.z);
        if (index) { const a = (index - 1) * 2; indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      });
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); geometry.setIndex(indices);
      const strip = new THREE.Mesh(geometry, material); strip.renderOrder = 1; strip.frustumCulled = false; this.group.add(strip);
    }
  }

  update(delta: number, viewer: THREE.Vector3): void {
    const near = Math.hypot(viewer.x - this.site.x, viewer.z - this.site.z) < antRange;
    this.group.visible = Math.hypot(viewer.x - this.site.x, viewer.z - this.site.z) < 140;
    if (!near) { this.active = false; this.ants.count = 0; this.loads.forEach(mesh => { mesh.count = 0; }); return; }
    this.active = true;
    delta = Math.min(delta, 0.05); this.elapsed += delta; this.clock.value = this.elapsed;
    const matrix = new THREE.Matrix4(), position = new THREE.Vector3(), tangent = new THREE.Vector3(), quaternion = new THREE.Quaternion(), scale = new THREE.Vector3(antLength, antLength, antLength);
    const forward = new THREE.Vector3(), right = new THREE.Vector3(), upVector = new THREE.Vector3(0, 1, 0), normal = new THREE.Vector3();
    const counts = [0, 0, 0, 0, 0, 0];
    const mount = (slot: number, load: Load, phase: number) => {
      // The ant, then whatever it carries in its jaws.
      this.ants.setMatrixAt(slot, matrix.compose(position, quaternion, scale));
      this.phases.setX(slot, phase);
      if (load) {
        const model = this.models[load], mesh = this.loads[load];
        if (counts[load] >= mesh.instanceMatrix.count) return;
        const hold = new THREE.Vector3(0, 0.12 * antLength + model.lift, 0.6 * antLength + model.ahead).applyQuaternion(quaternion);
        const spin = new THREE.Quaternion().setFromAxisAngle(upVector.set(0, 1, 0), model.yaw * (phase < 0.5 ? 1 : -1));
        const q = quaternion.clone().multiply(spin);
        // Needles and twigs are carried lengthwise in the jaws and trail behind; pupae hang below the head.
        const lengthwise = load === 1 || load === 2;
        mesh.setMatrixAt(counts[load]++, matrix.compose(position.clone().add(hold).addScaledVector(forward, lengthwise ? model.ahead : 0), q, new THREE.Vector3(1, 1, 1)));
      }
    };
    let slot = 0;
    for (const runner of this.runners) {
      const trail = this.trails[runner.trail];
      runner.wobble += delta * 3;
      if (runner.pause > 0) runner.pause -= delta;
      else {
        runner.u += runner.dir * runner.speed * (runner.load ? 0.8 : 1) * delta / trail.length;
        if (this.random() < delta * 0.04) runner.pause = 0.15 + this.random() * 0.5;
        if (runner.u >= 1) { runner.u = 1; runner.dir = -1; runner.load = this.pickLoad(runner.trail); runner.pause = 0.2 + this.random() * 0.6; }
        else if (runner.u <= 0) { runner.u = 0; runner.dir = 1; runner.load = 0; runner.pause = 0.1 + this.random() * 0.6; runner.trail = Math.floor(this.random() * this.trails.length); runner.lane = (this.random() - 0.5) * 0.11 + 0.03; }
      }
      pointAlong(trail, runner.u, position, tangent);
      if (position.distanceToSquared(viewer) > (antRange + 5) ** 2) continue;
      right.set(-tangent.z, 0, tangent.x);
      position.addScaledVector(right, runner.lane + Math.sin(runner.wobble) * 0.012).y += 0.004;
      forward.copy(tangent).multiplyScalar(runner.dir); forward.x += Math.sin(runner.wobble * 1.3) * 0.08; forward.normalize();
      right.crossVectors(upVector, forward).normalize(); normal.crossVectors(forward, right).normalize();
      quaternion.setFromRotationMatrix(matrix.makeBasis(right, normal, forward));
      mount(slot++, runner.load, runner.phase / TAU);
    }
    for (const climber of this.climbers) {
      if (climber.pause > 0) { climber.pause -= delta; }
      else {
        const tx = Math.cos(climber.target.angle) * climber.target.r, tz = Math.sin(climber.target.angle) * climber.target.r;
        const x = Math.cos(climber.angle) * climber.r, z = Math.sin(climber.angle) * climber.r;
        const want = Math.atan2(tz - z, tx - x);
        let turn = Math.atan2(Math.sin(want - climber.heading), Math.cos(want - climber.heading));
        turn += Math.sin(this.elapsed * 2.2 + climber.wobble) * 0.5;
        climber.heading += Math.max(-4, Math.min(4, turn * 3)) * delta;
        const speed = climber.speed * (climber.load ? 0.75 : 1);
        const nx = x + Math.cos(climber.heading) * speed * delta, nz = z + Math.sin(climber.heading) * speed * delta;
        climber.r = Math.hypot(nx, nz); climber.angle = Math.atan2(nz, nx);
        if (Math.hypot(tx - nx, tz - nz) < 0.07) {
          climber.pause = 0.3 + this.random() * 1.2;
          if (climber.load) climber.load = 0;
          else climber.load = ([1, 2, 4, 4, 5, 3] as Load[])[Math.floor(this.random() * 6)];
          this.retarget(climber);
        }
        if (climber.r > this.site.radius * 1.05) { climber.heading = Math.atan2(-nz, -nx) + (this.random() - 0.5); }
      }
      this.surface(climber.r, climber.angle, position);
      const slope = moundSlope(climber.r, this.site.radius, this.site.height);
      normal.set(-slope * Math.cos(climber.angle), 1, -slope * Math.sin(climber.angle)).normalize();
      forward.set(Math.cos(climber.heading), 0, Math.sin(climber.heading)); forward.addScaledVector(normal, -forward.dot(normal)).normalize();
      right.crossVectors(normal, forward).normalize();
      quaternion.setFromRotationMatrix(matrix.makeBasis(right, normal, forward));
      mount(slot++, climber.load, climber.phase / TAU);
    }
    this.ants.count = slot; this.ants.instanceMatrix.needsUpdate = true; this.phases.needsUpdate = true;
    this.loads.forEach((mesh, index) => { if (!index) return; mesh.count = counts[index]; mesh.instanceMatrix.needsUpdate = true; });
  }
}
