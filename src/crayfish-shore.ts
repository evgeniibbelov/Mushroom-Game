import * as THREE from 'three';
import { lake, lakeLevel, shoreDistance, shoreRadius } from './lake';
import { createLog, createStump, createBranch } from './deadwood-models';
import type { WoodSite } from './deadwood-models';
import { randomGenerator } from './models';
import { stoneShapes, stoneTint } from './stones';

/**
 * The crayfish cove on the lake's north-west shore: instead of pale sand, a stony beach where old trees have fallen into the water,
 * snags and their roots stick up out of the shallows and boulders lie half drowned, with gravel and pebbles between them. The
 * crayfish (`crayfish.ts`) live among the stones in the shallows and climb out on the flat-topped ones to sun themselves.
 *
 * Everything is planned once from a fixed seed (the same cove every walk): `planCove` decides where every stone, log and snag
 * goes, `createCove` builds them, and the plan answers the questions the crayfish ask: how high the bed is here (stones included),
 * whether wood blocks the way, where the dens and the sunning stones are.
 */

/** Bearing of the cove's middle from the lake's centre, and how far along the shore it reaches either side (radians). */
export const cove = { angle: -2.33, span: 0.29 };
const TAU = Math.PI * 2;
const smooth = (value: number, from: number, to: number) => { const t = Math.min(1, Math.max(0, (value - from) / (to - from))); return t * t * (3 - 2 * t); };
const angleDifference = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/** A point `inland` metres from the waterline (negative: out in the water) at bearing `angle` from the lake's centre. */
export function shorePoint(angle: number, inland: number): { x: number; z: number } {
  const reach = shoreRadius(angle) + inland;
  return { x: lake.x + Math.cos(angle) * reach, z: lake.z + Math.sin(angle) * reach };
}
export const coveCentre = shorePoint(cove.angle, -1.5);

/** 0 outside the cove, 1 in its stony heart: along the shore it fades out over the last few metres, inland past 9 m and out past 11 m of water. */
export function coveAmount(x: number, z: number): number {
  if (Math.abs(x - coveCentre.x) > 40 || Math.abs(z - coveCentre.z) > 40) return 0;
  const along = Math.abs(angleDifference(Math.atan2(z - lake.z, x - lake.x), cove.angle)), wobble = Math.sin(x * 0.7 + z * 0.4) * 0.025;
  const distance = shoreDistance(x, z);
  return (1 - smooth(along + wobble, cove.span * 0.78, cove.span * 1.08)) * (1 - smooth(distance, 6, 10)) * (1 - smooth(-distance, 10, 14));
}

export interface CoveStone { x: number; z: number; y: number; rx: number; ry: number; rz: number; yaw: number; shape: number; tint: number; perch: boolean }
export interface CoveLog { site: WoodSite; butt: THREE.Vector3; tip: THREE.Vector3; radius: number; roots: boolean }
export interface CoveSnag { x: number; z: number; y: number; radius: number; size: number; yaw: number; tilt: number; reach: number; wood: CoveBranch }
export interface CoveBranch { points: THREE.Vector3[]; radii: number[]; forks: { points: THREE.Vector3[]; radii: number[] }[] }
export interface CovePlan {
  stones: CoveStone[]; pebbles: CoveStone[]; logs: CoveLog[]; snags: CoveSnag[]; branches: CoveBranch[];
  /** Sunning stones: their flat tops stand just out of the water. */
  perches: { x: number; z: number; y: number; stone: CoveStone }[];
  /** Hollows under stone edges and wood where a crayfish backs in and waits. */
  dens: { x: number; z: number; heading: number }[];
  /** Where a dead fish may lie: open gravel in the shallows, in view from the bank. */
  fishSpots: { x: number; z: number; yaw: number }[];
}

/** Height of a stone's upper surface at a point, or -Infinity off it. */
export function stoneTop(stone: CoveStone, x: number, z: number): number {
  const dx = x - stone.x, dz = z - stone.z, cos = Math.cos(stone.yaw), sin = Math.sin(stone.yaw);
  const lx = dx * cos - dz * sin, lz = dx * sin + dz * cos, k = (lx / stone.rx) ** 2 + (lz / stone.rz) ** 2;
  return k >= 1 ? -Infinity : stone.y + stone.ry * Math.sqrt(1 - k);
}

export function planCove(ground: (x: number, z: number) => number, trees: { x: number; z: number }[]): CovePlan {
  const random = randomGenerator(424242);
  const stones: CoveStone[] = [], pebbles: CoveStone[] = [], logs: CoveLog[] = [], snags: CoveSnag[] = [], branches: CoveBranch[] = [];
  const free = (x: number, z: number, radius: number) => !stones.some(stone => Math.hypot(stone.x - x, stone.z - z) < Math.max(stone.rx, stone.rz) + radius + 0.12)
    && !trees.some(tree => Math.hypot(tree.x - x, tree.z - z) < radius + 0.9)
    && !logs.some(log => segmentDistance(x, z, log.butt, log.tip) < log.radius + radius + 0.1)
    && !snags.some(snag => Math.hypot(snag.x - x, snag.z - z) < snag.reach + radius);
  const bearing = () => cove.angle + (random() * 2 - 1) * cove.span * 0.85;

  // Fallen trees first: their butts on the bank, their crowns out in the water. They lie roughly across the shoreline.
  for (const [offset, length, radius, roots] of [[-0.2, 9.5, 0.34, true], [0.04, 7.5, 0.26, false], [0.21, 11, 0.4, true], [-0.07, 5.5, 0.2, false]] as const) {
    const angle = cove.angle + offset, butt = shorePoint(angle, 3.5 + random() * 2.5), outward = { x: -Math.cos(angle), z: -Math.sin(angle) };
    const turn = (random() - 0.5) * 0.9, dx = outward.x * Math.cos(turn) - outward.z * Math.sin(turn), dz = outward.x * Math.sin(turn) + outward.z * Math.cos(turn);
    const tipX = butt.x + dx * length, tipZ = butt.z + dz * length;
    if (trees.some(tree => segmentDistance(tree.x, tree.z, new THREE.Vector3(butt.x, 0, butt.z), new THREE.Vector3(tipX, 0, tipZ)) < radius + 0.6)) continue;
    const near = ground(butt.x, butt.z), far = ground(tipX, tipZ);
    // A log's frame runs along local +x: yaw so +x points from butt to tip (three.js turns +x toward -z for a positive yaw).
    const yaw = Math.atan2(-dz, dx), middleX = (butt.x + tipX) / 2, middleZ = (butt.z + tipZ) / 2;
    const site: WoodSite = { kind: 'log', x: middleX, y: (near + far) / 2 - radius * 0.25, z: middleZ, radius, size: length, yaw, pitch: Math.atan2(far - near, length) };
    logs.push({ site, butt: new THREE.Vector3(butt.x, near, butt.z), tip: new THREE.Vector3(tipX, far, tipZ), radius, roots });
  }
  // Snags: old stumps torn out and lying on their sides in the shallows, roots reaching up out of the water.
  for (let attempt = 0; attempt < 200 && snags.length < 6; attempt++) {
    const angle = bearing(), inland = -0.8 - random() * 5.5, point = shorePoint(angle, inland), radius = 0.16 + random() * 0.16;
    if (!free(point.x, point.z, radius * 3)) continue;
    const y = ground(point.x, point.z), yaw = random() * TAU, length = 0.8 + random() * 1.1;
    // The trunk lies half sunk in the silt; from its butt the roots fan out and twist up out of the water like antlers.
    const along = { x: Math.cos(yaw), z: Math.sin(yaw) }, trunk: THREE.Vector3[] = [];
    for (let step = 0; step <= 4; step++) {
      const t = step / 4, x = point.x + along.x * length * t, z = point.z + along.z * length * t;
      trunk.push(new THREE.Vector3(x, ground(x, z) + radius * (0.35 - 0.15 * t), z));
    }
    const roots: CoveBranch['forks'] = [], count = 5 + Math.floor(random() * 4);
    for (let index = 0; index < count; index++) {
      const around = index / count * TAU + random() * 0.5, out = new THREE.Vector3(-along.x * 0.35, 0, -along.z * 0.35);
      const side = new THREE.Vector3(-along.z, 0, along.x), up = new THREE.Vector3(0, 1, 0);
      const spread = side.clone().multiplyScalar(Math.cos(around)).addScaledVector(up, Math.max(-0.2, Math.sin(around))).add(out).normalize();
      const reachRoot = radius * (2.2 + random() * 2.8), points = [trunk[0].clone()];
      let at = trunk[0].clone(), direction = spread.clone();
      for (let step = 1; step <= 6; step++) {
        // Roots wander: each stretch bends off at random, and they tend to curl upward toward their tips.
        direction.add(new THREE.Vector3((random() - 0.5) * 1.1, 0.1 + random() * 0.3, (random() - 0.5) * 1.1)).normalize();
        at = at.clone().addScaledVector(direction, reachRoot / 6);
        at.y = Math.max(at.y, ground(at.x, at.z) + 0.02);
        points.push(at);
      }
      roots.push({ points, radii: [0.55, 0.42, 0.32, 0.23, 0.15, 0.09, 0.04].map(share => radius * share) });
    }
    snags.push({ x: point.x, z: point.z, y, radius, size: length, yaw, tilt: 0, reach: radius * 4, wood: { points: trunk, radii: trunk.map((_, i) => radius * (1 - 0.35 * i / 4)), forks: roots } });
  }
  // Sunning stones: flat-topped, in 10-35 cm of water, their tops 3-7 cm above it.
  for (let attempt = 0; attempt < 400 && stones.filter(stone => stone.perch).length < 7; attempt++) {
    const angle = bearing(), inland = -1.4 - random() * 4.2, point = shorePoint(angle, inland), bed = ground(point.x, point.z);
    const rx = 0.3 + random() * 0.2, rz = rx * (0.75 + random() * 0.3);
    if (lakeLevel - bed < 0.06 || !free(point.x, point.z, rx)) continue;
    const top = lakeLevel + 0.03 + random() * 0.04, ry = Math.max(0.16, (top - bed) * 0.72);
    stones.push({ x: point.x, z: point.z, y: top - ry, rx, ry, rz, yaw: random() * TAU, shape: random() < 0.6 ? 0 : 1, tint: Math.floor(random() * 1000), perch: true });
  }
  // Boulders: big ones at the waterline and on the bank, smaller ones scattered through the shallows.
  for (let attempt = 0; attempt < 900 && stones.length < 44; attempt++) {
    const angle = bearing(), inland = -7.5 + random() * 12, point = shorePoint(angle, inland);
    const big = Math.exp(-(((inland - 0.5) / 3.2) ** 2)), r = (0.14 + random() * 0.28 + random() * random() * 0.55 * big), rx = r, rz = r * (0.65 + random() * 0.4);
    if (!free(point.x, point.z, rx)) continue;
    const ry = r * (0.45 + random() * 0.3), bed = ground(point.x, point.z);
    stones.push({ x: point.x, z: point.z, y: bed - ry * (0.25 + random() * 0.25), rx, ry, rz, yaw: random() * TAU, shape: Math.floor(random() * 3), tint: Math.floor(random() * 1000), perch: false });
  }
  // Gravel and pebbles everywhere between them, thickest along the waterline.
  for (let attempt = 0; attempt < 16000 && pebbles.length < 3600; attempt++) {
    const angle = cove.angle + (random() * 2 - 1) * cove.span * 1.05, inland = -9 + random() * 15, point = shorePoint(angle, inland);
    const density = coveAmount(point.x, point.z) * (0.45 + 0.55 * Math.exp(-(((inland - 0.3) / 2.5) ** 2)));
    if (random() > density) continue;
    if (stones.some(stone => stoneTop(stone, point.x, point.z) > -Infinity)) continue;
    const r = 0.012 + random() ** 2.6 * 0.1, bed = ground(point.x, point.z);
    pebbles.push({ x: point.x, z: point.z, y: bed - r * 0.15, rx: r, ry: r * (0.45 + random() * 0.3), rz: r * (0.6 + random() * 0.4), yaw: random() * TAU, shape: Math.floor(random() * 3), tint: Math.floor(random() * 1000), perch: false });
  }
  // Dead branches washed up along the waterline and lying in the shallows.
  for (let attempt = 0; attempt < 200 && branches.length < 12; attempt++) {
    const angle = bearing(), inland = -3.5 + random() * 5.5, start = shorePoint(angle, inland), heading = random() * TAU, length = 0.9 + random() * 1.8;
    if (!free(start.x, start.z, 0.2)) continue;
    const points: THREE.Vector3[] = [], steps = 5, bend = (random() - 0.5) * 0.5;
    for (let step = 0; step <= steps; step++) {
      const t = step / steps, along = heading + bend * t, x = start.x + Math.cos(along) * length * t, z = start.z + Math.sin(along) * length * t;
      points.push(new THREE.Vector3(x, ground(x, z) + 0.02, z));
    }
    const thick = 0.03 + random() * 0.035, radii = points.map((_, index) => thick * (1 - 0.6 * index / steps));
    const forks: CoveBranch['forks'] = [];
    for (let fork = 0; fork < 1 + Math.floor(random() * 3); fork++) {
      const at = 1 + Math.floor(random() * (steps - 2)), root = points[at], side = (random() < 0.5 ? -1 : 1) * (0.5 + random() * 0.4), reach = length * (0.2 + random() * 0.25);
      const direction = heading + side, tip = new THREE.Vector3(root.x + Math.cos(direction) * reach, 0, root.z + Math.sin(direction) * reach);
      tip.y = ground(tip.x, tip.z) + 0.02 + random() * 0.1;
      const middle = root.clone().lerp(tip, 0.5); middle.y += 0.03;
      forks.push({ points: [root.clone(), middle, tip], radii: [radii[at] * 0.6, radii[at] * 0.45, radii[at] * 0.25] });
    }
    branches.push({ points, radii, forks });
  }
  // Dens: hollows at the water's side of the big stones and under the logs and snags, in the water.
  const dens: CovePlan['dens'] = [];
  for (const stone of stones) {
    if (stone.perch || stone.rx < 0.22) continue;
    const toLake = Math.atan2(lake.z - stone.z, lake.x - stone.x), around = toLake + (random() - 0.5) * 1.6, reach = Math.max(stone.rx, stone.rz) + 0.04;
    const x = stone.x + Math.cos(around) * reach, z = stone.z + Math.sin(around) * reach;
    if (shoreDistance(x, z) < -0.5 && shoreDistance(x, z) > -9) dens.push({ x, z, heading: Math.atan2(Math.cos(around), Math.sin(around)) });
  }
  for (const log of logs) for (const t of [0.55, 0.7, 0.85]) {
    const x = log.butt.x + (log.tip.x - log.butt.x) * t, z = log.butt.z + (log.tip.z - log.butt.z) * t, nx = -(log.tip.z - log.butt.z), nz = log.tip.x - log.butt.x, n = Math.hypot(nx, nz) || 1;
    for (const side of [-1, 1]) {
      const dx = x + nx / n * side * (log.radius + 0.06), dz = z + nz / n * side * (log.radius + 0.06);
      if (shoreDistance(dx, dz) < -0.5) dens.push({ x: dx, z: dz, heading: Math.atan2(nx / n * side, nz / n * side) });
    }
  }
  // Dead fish lie on open gravel 2-4.5 m out, between stones, where a walker on the bank or in the shallows can watch.
  const fishSpots: CovePlan['fishSpots'] = [];
  for (let attempt = 0; attempt < 400 && fishSpots.length < 3; attempt++) {
    const angle = cove.angle + (random() * 2 - 1) * cove.span * 0.6, point = shorePoint(angle, -2 - random() * 2.5);
    if (!free(point.x, point.z, 0.35) || fishSpots.some(spot => Math.hypot(spot.x - point.x, spot.z - point.z) < 5)) continue;
    fishSpots.push({ ...point, yaw: random() * TAU });
  }
  const perches = stones.filter(stone => stone.perch).map(stone => ({ x: stone.x, z: stone.z, y: stone.y + stone.ry, stone }));
  return { stones, pebbles, logs, snags, branches, perches, dens, fishSpots };
}

function segmentDistance(x: number, z: number, a: { x: number; z: number }, b: { x: number; z: number }): number {
  const dx = b.x - a.x, dz = b.z - a.z, length = dx * dx + dz * dz, t = length ? Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / length)) : 0;
  return Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t));
}

/** The bed under a crayfish: the ground, or a stone's top where it is higher. */
export function coveBed(plan: CovePlan, ground: (x: number, z: number) => number, x: number, z: number): number {
  let height = ground(x, z);
  for (const stone of plan.stones) {
    if (Math.abs(stone.x - x) > 1 || Math.abs(stone.z - z) > 1) continue;
    height = Math.max(height, stoneTop(stone, x, z));
  }
  return height;
}

/** True where wood (a log or a snag) or a tall stone stands in a crayfish's way. `allow` is a stone it means to climb. */
export function coveBlocked(plan: CovePlan, x: number, z: number, radius: number, allow?: CoveStone): boolean {
  for (const log of plan.logs) if (segmentDistance(x, z, log.butt, log.tip) < log.radius + radius) return true;
  for (const snag of plan.snags) {
    const trunk = snag.wood.points;
    if (segmentDistance(x, z, trunk[0], trunk[trunk.length - 1]) < snag.radius + radius || Math.hypot(snag.x - x, snag.z - z) < snag.reach * 0.45 + radius) return true;
  }
  for (const stone of plan.stones) {
    if (stone === allow || Math.abs(stone.x - x) > 1.2 || Math.abs(stone.z - z) > 1.2) continue;
    if (stone.y + stone.ry - stoneBase(stone) > 0.2 && stoneTop(stone, x, z) > -Infinity) return true;
  }
  return false;
}
const stoneBase = (stone: CoveStone) => stone.y - stone.ry * 0.3;

/** Gives a material wet, slimy stone below the waterline: darker, olive-brown algae on everything under it, a dark wet band just above. */
export function waterlineStone(material: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  material.onBeforeCompile = shader => {
    shader.uniforms.uWaterLevel = { value: lakeLevel };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vStoneY;\nvarying vec3 vStoneLocal;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvStoneLocal = position * 7.0;\n#ifdef USE_INSTANCING\nvStoneLocal += instanceMatrix[3].xyz * 3.1;\n#endif\nvec4 stoneWorld = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nstoneWorld = instanceMatrix * stoneWorld;\n#endif\nvStoneY = (modelMatrix * stoneWorld).y;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
varying float vStoneY;
varying vec3 vStoneLocal;
uniform float uWaterLevel;
float stoneHash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float stoneNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(stoneHash3(i), stoneHash3(i + vec3(1, 0, 0)), f.x), mix(stoneHash3(i + vec3(0, 1, 0)), stoneHash3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(stoneHash3(i + vec3(0, 0, 1)), stoneHash3(i + vec3(1, 0, 1)), f.x), mix(stoneHash3(i + vec3(0, 1, 1)), stoneHash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
// Granite grain: dark and pale crystals over broad mottling, so a stone reads as rock and not as plastic.
float grain = stoneNoise(vStoneLocal * 9.0), mottle = stoneNoise(vStoneLocal * 1.3 + 4.0), fleck = step(0.86, stoneNoise(vStoneLocal * 23.0));
diffuseColor.rgb *= 0.72 + 0.3 * grain + 0.22 * (mottle - 0.5);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.76, 0.72), fleck * 0.35);
float under = smoothstep(0.0, -0.05, vStoneY - uWaterLevel);
float band = smoothstep(0.09, 0.0, vStoneY - uWaterLevel) * (1.0 - under);
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.62, band);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.10, 0.088, 0.05) * (0.8 + 0.4 * mottle) + diffuseColor.rgb * 0.25, under * 0.8);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.45, smoothstep(0.09, 0.0, vStoneY - uWaterLevel));');
  };
  material.customProgramCacheKey = () => 'waterline-stone';
  return material;
}

/** Builds the cove's stones, wood and gravel. */
export function createCove(plan: CovePlan): THREE.Group {
  const group = new THREE.Group(); group.name = 'Crayfish cove';
  const shapes = stoneShapes(), matrix = new THREE.Matrix4(), quaternion = new THREE.Quaternion(), colour = new THREE.Color(), euler = new THREE.Euler();
  const lay = (list: CoveStone[], name: string, shadows: boolean) => {
    for (let shape = 0; shape < 3; shape++) {
      const mine = list.filter(stone => stone.shape === shape);
      if (!mine.length) continue;
      const material = waterlineStone(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.88 }));
      const mesh = new THREE.InstancedMesh(shapes[shape], material, mine.length);
      mine.forEach((stone, index) => {
        quaternion.setFromEuler(euler.set((stone.tint % 7 - 3) * 0.03, stone.yaw, (stone.tint % 5 - 2) * 0.04));
        matrix.compose(new THREE.Vector3(stone.x, stone.y, stone.z), quaternion, new THREE.Vector3(stone.rx, stone.ry, stone.rz));
        mesh.setMatrixAt(index, matrix);
        // Lake stones: mostly grey granite and gneiss, some reddish, a few dark.
        mesh.setColorAt(index, stoneTint(stone.tint, 5.7, colour).lerp(new THREE.Color('#6f6a5f'), 0.3).multiplyScalar(0.8));
      });
      mesh.castShadow = shadows; mesh.receiveShadow = true; mesh.name = name; group.add(mesh);
    }
  };
  lay(plan.stones, 'Cove boulders', true);
  lay(plan.pebbles, 'Cove pebbles', false);
  for (const log of plan.logs) {
    const tree = createLog(log.site); tree.name = 'Fallen tree in the lake'; group.add(tree);
    if (log.roots) {
      // The torn-up root plate at the butt: a stump laid on its side, its axis along the trunk, its roots spread round the butt.
      const along = log.tip.clone().sub(log.butt).normalize(), radius = log.radius * 1.2;
      const plate = createStump({ kind: 'stump', x: 0, y: 0, z: 0, radius, size: 0.18, yaw: 0, pitch: 0 });
      plate.position.copy(log.butt).addScaledVector(along, 0.12); plate.position.y += log.radius * 0.95;
      plate.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.clone().negate());
      plate.name = 'Root plate'; group.add(plate);
    }
  }
  for (const snag of plan.snags) { const wood = createBranch(snag.wood.points, snag.wood.radii, snag.wood.forks, 1); wood.name = 'Snag'; group.add(wood); }
  for (const branch of plan.branches) { const wood = createBranch(branch.points, branch.radii, branch.forks, 0.8); wood.name = 'Washed-up branch'; group.add(wood); }
  return group;
}
