import * as THREE from 'three';
import { blend, furMaterial, loft, smooth, st } from './animal-models';
import type { Tint } from './animal-models';
import type { AnimalInstance } from './wildlife';

/**
 * European hedgehog (Erinaceus europaeus), modelled in code so the coat can curl: about a thousand banded spines grow from a
 * dome over the back, and the same spines re-seat themselves on a sphere when the animal rolls up. Model space: metres, facing +z.
 */
export const hedgehogRules = {
  /** Within this distance (m) the hedgehog stops, faces the walker and snorts. */
  huff: 6,
  /** Closer than this (m) it rolls into a ball. */
  ball: 1,
  /** It stays rolled up until the walker has been farther away than this ... */
  release: 7.5,
  /** ... for this many seconds. */
  quiet: 4,
};
/** Moments (s) inside a huffing call at which a puff of breath leaves the nose; the synthesised voice uses the same times. */
export const hedgehogPuffTimes = [0.05, 0.37, 0.66, 0.95, 1.22];
export const hedgehogHuffInterval = 2.7;

const UP = new THREE.Vector3(0, 1, 0);
const spineCount = { adult: 1000, juvenile: 640 };
const domeShape = { cz: -0.005, hx: 0.074, hz: 0.096, top: 0.108 };
const ballRadius = 0.068, ballLift = 0.012, ballSpan = 2.75;
const coreCalm = { y: 0.062, z: -0.005, sx: 0.074, sy: 0.05, sz: 0.094 }, coreBall = { y: ballRadius + ballLift, sx: 0.066, sy: 0.066, sz: 0.066 };
const headRest = new THREE.Vector3(0, 0.05, 0.068);

function generator(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
}

/** Spine bases sit on this dome (sheet coordinates a = sideways, b = lengthwise, both in the unit disc); the front rim hangs higher, over the forehead. */
function domePoint(a: number, b: number, out: THREE.Vector3): THREE.Vector3 {
  const s = Math.hypot(a, b), psi = Math.atan2(a, b), w = Math.sqrt(Math.max(0, 1 - s * s));
  const rim = 0.04 + 0.05 * smooth(Math.cos(psi), 0.1, 0.95);
  return out.set(a * domeShape.hx, rim + (domeShape.top - rim) * w ** 0.8, domeShape.cz + b * domeShape.hz);
}

interface Coat {
  count: number; calmPosition: Float32Array; ballPosition: Float32Array; calmDirection: Float32Array; raisedDirection: Float32Array; ballDirection: Float32Array; jitter: Float32Array; length: Float32Array;
}

function planCoat(count: number, seed: number): Coat {
  const random = generator(seed), coat: Coat = {
    count, calmPosition: new Float32Array(count * 3), ballPosition: new Float32Array(count * 3), calmDirection: new Float32Array(count * 3),
    raisedDirection: new Float32Array(count * 3), ballDirection: new Float32Array(count * 3), jitter: new Float32Array(count * 3), length: new Float32Array(count),
  };
  const point = new THREE.Vector3(), pa = new THREE.Vector3(), pb = new THREE.Vector3(), normal = new THREE.Vector3(), tangent = new THREE.Vector3(), side = new THREE.Vector3(), direction = new THREE.Vector3();
  const epsilon = 0.012, golden = 2.399963;
  for (let index = 0; index < count; index++) {
    // Fibonacci disc with a little jitter: even coverage without rows.
    const s = Math.sqrt((index + 0.5) / count), psi = index * golden + (random() - 0.5) * 0.35, radius = Math.min(1, s * (1 + (random() - 0.5) * 0.03));
    const a = radius * Math.sin(psi), b = radius * Math.cos(psi);
    domePoint(a, b, point);
    pa.copy(domePoint(a + epsilon, b, new THREE.Vector3())).sub(domePoint(a - epsilon, b, new THREE.Vector3()));
    pb.copy(domePoint(a, b + epsilon, new THREE.Vector3())).sub(domePoint(a, b - epsilon, new THREE.Vector3()));
    normal.crossVectors(pb, pa).normalize();
    // Resting spines lie back along the body, fanning out a little to the sides.
    tangent.set(0, 0, -1).addScaledVector(normal, normal.z); tangent.normalize();
    side.crossVectors(normal, tangent).normalize();
    direction.copy(tangent).multiplyScalar(0.95).addScaledVector(normal, 0.5).addScaledVector(side, -a * 0.35).normalize();
    const jx = (random() - 0.5) * 2, jy = (random() - 0.5) * 2, jz = (random() - 0.5) * 2;
    coat.calmPosition.set([point.x, point.y, point.z], index * 3);
    coat.calmDirection.set([direction.x + jx * 0.12, direction.y + jy * 0.12, direction.z + jz * 0.12], index * 3);
    coat.raisedDirection.set([normal.x + jx * 0.22, normal.y + jy * 0.22, normal.z + jz * 0.22], index * 3);
    // Rolled up, the same sheet of spines wraps a ball; the equal-area map keeps the density even and leaves a small closing gap underneath.
    const alpha = Math.acos(1 - (1 - Math.cos(ballSpan)) * radius * radius);
    const sx = Math.sin(alpha) * Math.sin(psi), sy = Math.cos(alpha), sz = Math.sin(alpha) * Math.cos(psi);
    coat.ballPosition.set([sx * ballRadius, coreBall.y + sy * ballRadius, sz * ballRadius], index * 3);
    coat.ballDirection.set([sx + jx * 0.38, sy + jy * 0.38, sz + jz * 0.38], index * 3);
    coat.jitter.set([jx, jy, jz], index * 3);
    coat.length[index] = 0.034 * (0.82 + random() * 0.36);
  }
  return coat;
}

let spineGeometry: THREE.BufferGeometry | undefined;
/** One spine: a thin three-sided spike, pale at the base, with a dark band and a pale tip. Base at the origin, 1 m long along +y. */
function spike(): THREE.BufferGeometry {
  if (spineGeometry) return spineGeometry;
  const geometry = new THREE.ConeGeometry(1, 1, 3, 3, true); geometry.translate(0, 0.5, 0);
  const positions = geometry.getAttribute('position'), colors = new Float32Array(positions.count * 3), pale = new THREE.Color('#e3d8bd'), dark = new THREE.Color('#33261a'), paint = new THREE.Color();
  for (let index = 0; index < positions.count; index++) {
    const y = positions.getY(index);
    paint.copy(pale).lerp(dark, smooth(y, 0.12, 0.38) * (1 - smooth(y, 0.62, 0.9)));
    colors.set([paint.r, paint.g, paint.b], index * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return spineGeometry = geometry;
}

const spineMaterial = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.7 });
const scratch = { matrix: new THREE.Matrix4(), position: new THREE.Vector3(), direction: new THREE.Vector3(), calm: new THREE.Vector3(), ball: new THREE.Vector3(), quaternion: new THREE.Quaternion(), scale: new THREE.Vector3() };

/** The animated coat. Re-seating every spine is only done while the pose changes. */
class SpineCoat {
  readonly mesh: THREE.InstancedMesh;
  private lastCurl = Number.NaN; private lastBristle = Number.NaN;
  readonly plan: Coat;
  constructor(plan: Coat, seed: number) {
    this.plan = plan;
    this.mesh = new THREE.InstancedMesh(spike(), spineMaterial, plan.count);
    this.mesh.name = 'spines'; this.mesh.castShadow = false; this.mesh.receiveShadow = true;
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.08, 0), 0.22); this.mesh.boundingBox = new THREE.Box3(new THREE.Vector3(-0.15, -0.02, -0.17), new THREE.Vector3(0.15, 0.17, 0.17));
    const random = generator(seed ^ 0x9e37), tone = new THREE.Color();
    for (let index = 0; index < plan.count; index++) {
      const shade = 0.72 + random() * 0.42;
      this.mesh.setColorAt(index, tone.setRGB(shade * (1 + random() * 0.06), shade, shade * (0.9 + random() * 0.1)));
    }
    this.update(0, 0);
  }
  update(curl: number, bristle: number): void {
    if (Math.abs(curl - this.lastCurl) < 0.002 && Math.abs(bristle - this.lastBristle) < 0.004) return;
    this.lastCurl = curl; this.lastBristle = bristle;
    const { plan } = this, { matrix, position, direction, calm, ball, quaternion, scale } = scratch, eased = curl * curl * (3 - 2 * curl);
    const thickness = 0.0021 * (1 + 0.12 * eased);
    for (let index = 0; index < plan.count; index++) {
      const o = index * 3;
      position.set(
        plan.calmPosition[o] + (plan.ballPosition[o] - plan.calmPosition[o]) * eased,
        plan.calmPosition[o + 1] + (plan.ballPosition[o + 1] - plan.calmPosition[o + 1]) * eased,
        plan.calmPosition[o + 2] + (plan.ballPosition[o + 2] - plan.calmPosition[o + 2]) * eased,
      );
      calm.set(
        plan.calmDirection[o] + (plan.raisedDirection[o] - plan.calmDirection[o]) * bristle,
        plan.calmDirection[o + 1] + (plan.raisedDirection[o + 1] - plan.calmDirection[o + 1]) * bristle,
        plan.calmDirection[o + 2] + (plan.raisedDirection[o + 2] - plan.calmDirection[o + 2]) * bristle,
      ).normalize();
      ball.set(plan.ballDirection[o], plan.ballDirection[o + 1], plan.ballDirection[o + 2]).normalize();
      direction.lerpVectors(calm, ball, eased).normalize();
      quaternion.setFromUnitVectors(UP, direction);
      const length = plan.length[index] * (0.9 + 0.32 * bristle + 0.08 * eased);
      scale.set(thickness, length, thickness);
      this.mesh.setMatrixAt(index, matrix.compose(position, quaternion, scale));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

const leafColors = ['#8a5a2b', '#a9742f', '#6e4a26', '#b8893a', '#7a4f22'];
interface Leaf { mesh: THREE.Mesh; velocity: THREE.Vector3; period: number; offset: number; spin: number }

/** Everything the pose code moves. Kept in `mesh.userData.hedgehog`. */
export interface HedgehogRig {
  model: THREE.Group; body: THREE.Group; core: THREE.Mesh; head: THREE.Group; nose: THREE.Mesh; legs: THREE.Group[]; coat: SpineCoat; leaves: Leaf[]; leafGroup: THREE.Group;
  juvenile: boolean; lastTime: number; lastYaw: number; spin: number; walk: number; pitch: number; yaw: number; dig: number; gait: number; bodyYaw: number;
}

export function createHedgehog(juvenile: boolean): THREE.Group {
  const root = new THREE.Group(); root.name = juvenile ? 'Hedgehog hoglet' : 'European hedgehog';
  const model = new THREE.Group(); model.scale.setScalar(juvenile ? 0.44 : 0.78); root.add(model);
  const body = new THREE.Group(); body.name = 'body'; model.add(body);
  const fur = furMaterial({ key: 'hedgehog', seed: 91, length: 12, count: 3600, contrast: 0.26, bump: 0.9, angle: 0.3, roughness: 0.95 });
  const skin = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.85 });
  // Skin and underfur beneath the spines: dark on top, lighter on the belly.
  const coreGeometry = new THREE.SphereGeometry(1, 22, 14), corePaint = new Float32Array(coreGeometry.getAttribute('position').count * 3), upper = new THREE.Color('#3f3024'), lower = new THREE.Color('#9d866a'), mix = new THREE.Color();
  for (let index = 0; index < coreGeometry.getAttribute('position').count; index++) { mix.copy(upper).lerp(lower, smooth(-coreGeometry.getAttribute('position').getY(index), -0.2, 0.7)); corePaint.set([mix.r, mix.g, mix.b], index * 3); }
  coreGeometry.setAttribute('color', new THREE.BufferAttribute(corePaint, 3));
  const core = new THREE.Mesh(coreGeometry, skin); core.castShadow = true; core.receiveShadow = true; core.name = 'core'; body.add(core);

  const coat = new SpineCoat(planCoat(juvenile ? spineCount.juvenile : spineCount.adult, juvenile ? 7331 : 4177), juvenile ? 11 : 5);
  body.add(coat.mesh);

  const head = new THREE.Group(); head.name = 'head'; head.position.copy(headRest); body.add(head);
  const face: Tint = (t, n, out) => {
    const base = new THREE.Color('#8f785c');
    out.copy(base);
    blend(out, new THREE.Color('#4f3c2c'), smooth(t, 0.38, 0.55) * (1 - smooth(t, 0.7, 0.85)) * smooth(Math.abs(n.x), 0.15, 0.8) * 0.9);
    blend(out, new THREE.Color('#c1ab8d'), smooth(t, 0.55, 0.95) * 0.7);
    blend(out, new THREE.Color('#dccfb4'), smooth(-n.y, 0.1, 0.8) * 0.8);
  };
  const skull = new THREE.Mesh(loft([st(0, 0, -0.03, 0.043, 0.037), st(0, 0, 0.0, 0.043, 0.038), st(0, -0.002, 0.035, 0.034, 0.032), st(0, -0.008, 0.07, 0.019, 0.02), st(0, -0.013, 0.097, 0.009, 0.011)], { radial: 14, steps: 6, capStart: 0.9, capEnd: 0.55, color: '#8f785c', belly: '#d6c8ae', tint: face }), fur);
  skull.castShadow = true; head.add(skull);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), new THREE.MeshStandardMaterial({ color: '#150f0d', roughness: 0.18 })); nose.scale.set(0.0092, 0.0078, 0.0085); nose.position.set(0, -0.0145, 0.104); head.add(nose);
  const eyeMaterial = new THREE.MeshStandardMaterial({ color: '#070606', roughness: 0.08 }), earMaterial = new THREE.MeshStandardMaterial({ color: '#7d6850', roughness: 0.9 });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0062, 12, 10), eyeMaterial); eye.position.set(side * 0.0255, 0.011, 0.034); head.add(eye);
    const ear = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), earMaterial); ear.scale.set(0.012, 0.013, 0.0045); ear.position.set(side * 0.034, 0.026, -0.015); ear.rotation.set(0.1, side * 0.9, side * 0.3); head.add(ear);
    // A few pale whiskers on each side of the muzzle.
    for (let strand = 0; strand < 3; strand++) {
      const whisker = new THREE.Mesh(new THREE.CylinderGeometry(0.0003, 0.0005, 0.03, 4), new THREE.MeshStandardMaterial({ color: '#d8ceb8', roughness: 0.6 }));
      whisker.position.set(side * 0.012, -0.01 + strand * 0.003, 0.083); whisker.rotation.set(Math.PI / 2 - 0.15 + strand * 0.13, 0, -side * (0.9 + strand * 0.12)); whisker.position.x += side * 0.012; head.add(whisker);
    }
  }
  // Short legs with pale feet and small dark claws, mostly hidden under the skirt of spines.
  const legs: THREE.Group[] = [], foot = new THREE.MeshStandardMaterial({ color: '#b39c88', roughness: 0.8 }), claw = new THREE.MeshStandardMaterial({ color: '#3b3028', roughness: 0.5 });
  for (const [x, z, front] of [[0.05, 0.05, 1], [-0.05, 0.05, 1], [0.05, -0.06, 0], [-0.05, -0.06, 0]] as const) {
    const pivot = new THREE.Group(); pivot.position.set(x, 0.03, z); pivot.name = front ? 'legFront' : 'legBack'; pivot.userData.rest = pivot.position.clone();
    const leg = new THREE.Mesh(loft([st(0, 0, 0, 0.015, 0.014), st(0, -0.012, 0.003, 0.011, 0.011), st(0, -0.024, 0.006, 0.0085, 0.009)], { radial: 8, steps: 3, capEnd: 0.6, color: '#7e684f', belly: '#8d7761' }), skin); leg.castShadow = true; pivot.add(leg);
    const paw = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), foot); paw.scale.set(0.011, 0.005, 0.017); paw.position.set(0, -0.026, 0.011); pivot.add(paw);
    for (let toe = -1; toe <= 1; toe++) { const nail = new THREE.Mesh(new THREE.ConeGeometry(0.0013, 0.009, 4), claw); nail.rotation.x = Math.PI / 2; nail.position.set(toe * 0.0045, -0.026, 0.029); pivot.add(nail); }
    body.add(pivot); legs.push(pivot);
  }
  // Flying bits of leaf litter for digging.
  const leafGroup = new THREE.Group(); leafGroup.visible = false; model.add(leafGroup);
  const leafRandom = generator(juvenile ? 5 : 3), leaves: Leaf[] = [];
  for (let index = 0; index < 7; index++) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.02), new THREE.MeshStandardMaterial({ color: leafColors[index % leafColors.length], roughness: 0.9, side: THREE.DoubleSide }));
    leafGroup.add(mesh);
    leaves.push({ mesh, velocity: new THREE.Vector3((leafRandom() - 0.5) * 0.28, 0.1 + leafRandom() * 0.1, -0.05 - leafRandom() * 0.2), period: 0.6 + leafRandom() * 0.5, offset: leafRandom(), spin: 4 + leafRandom() * 6 });
  }
  const rig: HedgehogRig = { model, body, core, head, nose, legs, coat, leaves, leafGroup, juvenile, lastTime: Number.NaN, lastYaw: Number.NaN, spin: 0, walk: 0, pitch: 0.1, yaw: 0, dig: 0, gait: 0, bodyYaw: 0 };
  root.userData.hedgehog = rig;
  // Shadows come from the core; thousands of spikes would double the cost of the shadow pass for little.
  poseHedgehog(root, 0, newHedgehogBehavior(new THREE.Vector3(), 0), false);
  return root;
}

export type HedgehogMode = 'rest' | 'walk' | 'sniff' | 'dig' | 'huff' | 'ball' | 'unroll';
export interface HedgehogBehavior {
  mode: HedgehogMode; until: number; target: THREE.Vector3;
  /** 0 = walking about, 1 = tightly rolled up. */
  curl: number;
  /** 0 = spines lying back, 1 = every spine standing out. */
  bristle: number;
  /** Seconds the walker has been far enough away for the ball to open. */
  quiet: number;
  /** Seconds the walker has been out of huffing range. */
  calm: number;
  cryAt: number; lastCryAt: number;
  /** Yaw of the walker relative to the body, so the head can follow them. */
  lookYaw: number;
}
export const newHedgehogBehavior = (at: THREE.Vector3, elapsed: number): HedgehogBehavior => ({ mode: 'rest', until: elapsed + 0.5, target: at.clone(), curl: 0, bristle: 0, quiet: 0, calm: 0, cryAt: -99, lastCryAt: -99, lookYaw: 0 });

export interface HedgehogEnvironment { elapsed: number; delta: number; camera: THREE.Vector3; random: () => number; blocked: (point: THREE.Vector3) => boolean }
export interface HedgehogStep { moving: boolean; cry: boolean; startedHuff: boolean; startedBall: boolean }

const angleBetween = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const approach = (value: number, target: number, rate: number, delta: number) => value + Math.sign(target - value) * Math.min(Math.abs(target - value), rate * delta);

/** Whether the hedgehog is rolled up (or nearly so). */
export const isRolledUp = (behavior: HedgehogBehavior) => behavior.mode === 'ball' || behavior.mode === 'unroll';

/**
 * One tick of hedgehog behaviour. It forages (walks, sniffs the ground, roots in the leaves); closer than `huff` metres to the walker it stops,
 * faces them and snorts; closer than `ball` metres it rolls up and bristles, and stays that way until the walker has gone.
 */
export function advanceHedgehog(animal: AnimalInstance, env: HedgehogEnvironment): HedgehogStep {
  const mesh = animal.mesh, position = mesh.position, juvenile = animal.kind === 'hedgehog-juvenile';
  const b = animal.hedgehog ??= newHedgehogBehavior(position, env.elapsed);
  const result: HedgehogStep = { moving: false, cry: false, startedHuff: false, startedBall: false };
  const { elapsed, delta, random } = env;
  if (delta <= 0) return result;
  const toWalker = Math.atan2(env.camera.x - position.x, env.camera.z - position.z), distance = Math.hypot(env.camera.x - position.x, env.camera.z - position.z);
  const cry = () => { if (elapsed - b.lastCryAt < 0.9) return; b.cryAt = b.lastCryAt = elapsed; result.cry = true; };
  const enterBall = () => { b.mode = 'ball'; b.quiet = 0; result.startedBall = true; cry(); };

  if (b.mode === 'ball') {
    b.quiet = distance > hedgehogRules.release ? b.quiet + delta : 0;
    if (b.quiet >= hedgehogRules.quiet) { b.mode = 'unroll'; b.quiet = 0; }
  } else if (b.mode === 'unroll') {
    if (distance < hedgehogRules.ball) enterBall();
    else if (b.curl <= 0.001) { b.mode = 'rest'; b.until = elapsed + 0.6; }
  } else if (distance < hedgehogRules.ball) enterBall();
  else if (b.mode === 'huff') {
    b.calm = distance > hedgehogRules.huff + 1.5 ? b.calm + delta : 0;
    if (b.calm > 1.5) { b.mode = 'rest'; b.until = elapsed + 0.8; }
  } else if (distance < hedgehogRules.huff) {
    b.mode = 'huff'; b.calm = 0; result.startedHuff = true; cry();
  }

  // Curl and bristle follow the mode, the roll closing fast and opening slowly.
  const curlTarget = b.mode === 'ball' ? 1 : 0;
  b.curl = approach(b.curl, curlTarget, curlTarget > b.curl ? 4.2 : 0.42, delta);
  const bristleTarget = b.mode === 'ball' ? 1 : b.mode === 'huff' ? 0.6 : b.mode === 'unroll' ? Math.max(0, b.curl) : 0;
  b.bristle = approach(b.bristle, bristleTarget, bristleTarget > b.bristle ? 4 : 0.7, delta);
  b.lookYaw = 0;

  if (b.mode === 'ball' || b.mode === 'unroll') return result;
  if (b.mode === 'huff') {
    const diff = angleBetween(mesh.rotation.y, toWalker);
    mesh.rotation.y += Math.sign(diff) * Math.min(Math.abs(diff), delta * 2.2);
    b.lookYaw = THREE.MathUtils.clamp(angleBetween(mesh.rotation.y, toWalker), -0.9, 0.9);
    if (elapsed - b.lastCryAt >= hedgehogHuffInterval) cry();
    return result;
  }

  // Foraging.
  const speed = juvenile ? 0.42 : 0.55;
  if (elapsed >= b.until) {
    const roll = random(), previous = b.mode;
    if (previous === 'walk' ? roll < 0.55 : previous === 'dig' ? roll < 0.4 : roll < 0.15) { b.mode = 'sniff'; b.until = elapsed + 2.5 + random() * 3; }
    else if (previous === 'walk' ? roll < 0.85 : previous === 'sniff' ? roll < 0.55 : false) { b.mode = 'dig'; b.until = elapsed + 3.5 + random() * 3.5; }
    else {
      const radius = juvenile ? 3 : 8;
      for (let attempt = 0; attempt < 10; attempt++) {
        const angle = random() * Math.PI * 2, reach = 1.5 + random() * radius, point = new THREE.Vector3(animal.home.x + Math.sin(angle) * reach, 0, animal.home.z + Math.cos(angle) * reach);
        if (!env.blocked(point)) { b.target.copy(point); b.mode = 'walk'; b.until = elapsed + 30; break; }
        b.mode = 'sniff'; b.until = elapsed + 1.5;
      }
    }
  }
  if (b.mode === 'walk') {
    const toTarget = new THREE.Vector3(b.target.x - position.x, 0, b.target.z - position.z), remaining = toTarget.length();
    if (remaining < 0.2) { b.until = elapsed; return result; }
    const diff = angleBetween(mesh.rotation.y, Math.atan2(toTarget.x, toTarget.z));
    mesh.rotation.y += Math.sign(diff) * Math.min(Math.abs(diff), delta * 2.6);
    if (Math.abs(diff) < 0.7) {
      const next = position.clone().add(new THREE.Vector3(Math.sin(mesh.rotation.y), 0, Math.cos(mesh.rotation.y)).multiplyScalar(speed * delta));
      if (env.blocked(next)) { b.mode = 'rest'; b.until = elapsed; mesh.rotation.y += 0.9; }
      else { position.x = next.x; position.z = next.z; result.moving = true; }
    }
  }
  return result;
}

const smoothTo = (value: number, target: number, rate: number, delta: number) => value + (target - value) * (1 - Math.exp(-rate * delta));

/** Strength (0-1) of the puff of breath at `elapsed` for a huff begun at `cryAt`. */
export function puffStrength(elapsed: number, cryAt: number): number {
  const t = elapsed - cryAt;
  if (t < 0 || t > 1.7) return 0;
  let strength = 0;
  for (const time of hedgehogPuffTimes) if (t >= time) strength = Math.max(strength, Math.exp(-(t - time) / 0.08));
  return strength;
}

/** Poses the body, head, legs and coat for the current behaviour. */
export function poseHedgehog(mesh: THREE.Group, elapsed: number, b: HedgehogBehavior, moving: boolean): void {
  const rig = mesh.userData.hedgehog as HedgehogRig | undefined;
  if (!rig) return;
  const delta = Number.isNaN(rig.lastTime) || elapsed < rig.lastTime ? 1 : Math.min(0.25, elapsed - rig.lastTime);
  rig.lastTime = elapsed;
  const { body, head, core, legs, nose, coat } = rig;
  const curl = b.curl, rolled = THREE.MathUtils.smoothstep(curl, 0, 1);
  const puff = b.mode === 'huff' || b.mode === 'ball' ? puffStrength(elapsed, b.cryAt) : 0;
  const digging = b.mode === 'dig' ? 1 : 0, sniffing = b.mode === 'sniff' ? 1 : 0, huffing = b.mode === 'huff' ? 1 : 0;
  const phase = (mesh.id % 17) * 0.7;
  // Turning on the spot (towards the walker, or round to a new heading) is done with little steps of the feet, not on frozen legs.
  const yaw = mesh.rotation.y, turned = Number.isNaN(rig.lastYaw) ? 0 : Math.atan2(Math.sin(yaw - rig.lastYaw), Math.cos(yaw - rig.lastYaw));
  rig.spin = smoothTo(rig.spin, delta > 1e-3 ? turned / delta : 0, 10, delta); rig.lastYaw = yaw;
  const stepping = moving || (Math.abs(rig.spin) > 0.25 && curl < 0.5);

  // Head: nose to the ground while foraging, up and towards the walker while huffing.
  const pitchTarget = (digging ? 0.95 + Math.sin(elapsed * 11 + phase) * 0.22 : sniffing ? 0.72 + Math.sin(elapsed * 5.5 + phase) * 0.12 : moving ? 0.34 + Math.sin(elapsed * 4.2 + phase) * 0.14 : huffing ? -0.18 - puff * 0.12 : 0.12);
  rig.pitch = smoothTo(rig.pitch, pitchTarget, 7, delta);
  const yawTarget = huffing ? b.lookYaw : sniffing ? Math.sin(elapsed * 1.6 + phase) * 0.5 + Math.sin(elapsed * 6.3) * 0.08 : moving ? Math.sin(elapsed * 2.3 + phase) * 0.3 : digging ? Math.sin(elapsed * 2.2) * 0.2 : 0;
  rig.yaw = smoothTo(rig.yaw, yawTarget, 6, delta);
  head.rotation.set(rig.pitch * (1 - rolled) + 1.1 * rolled, rig.yaw * (1 - rolled), 0);
  head.position.set(headRest.x, headRest.y * (1 - rolled) + 0.06 * rolled, headRest.z * (1 - rolled) + puff * 0.012);
  head.scale.setScalar(1 - 0.72 * rolled); head.visible = curl < 0.97;
  nose.scale.set(0.0092, 0.0078 * (1 + (sniffing || moving || digging ? Math.sin(elapsed * 34 + phase) * 0.14 : 0)), 0.0085);

  // Gait: small quick steps, diagonal pairs, with the body bobbing a little.
  rig.gait = smoothTo(rig.gait, stepping ? 1 : 0, 8, delta);
  rig.walk += delta * (stepping ? 15 : 0);
  const raking = rig.dig = smoothTo(rig.dig, digging, 6, delta);
  legs.forEach((leg, index) => {
    const front = index < 2, swing = Math.sin(rig.walk + (index === 0 || index === 3 ? 0 : Math.PI)) * 0.55 * rig.gait;
    const rest = leg.userData.rest as THREE.Vector3;
    let angle = swing;
    // Digging: the front paws rake the litter alternately, the hind legs brace.
    if (front && raking > 0.01) angle = THREE.MathUtils.lerp(angle, Math.sin(elapsed * 17 + (index ? Math.PI : 0)) * 0.95 - 0.1, raking);
    leg.rotation.x = angle * (1 - rolled);
    leg.position.set(rest.x * (1 - 0.7 * rolled), rest.y + 0.012 * rolled, rest.z * (1 - rolled * 0.8)); leg.visible = curl < 0.95;
  });

  // Body: breathing, bob, forward lunge with each puff, the push of digging.
  const breath = Math.sin(elapsed * (rolled > 0.5 ? 2.4 : 3.1) + phase);
  body.position.y = Math.abs(Math.sin(rig.walk * 0.5)) * 0.004 * rig.gait - raking * 0.007 + puff * 0.012 + breath * 0.0012;
  body.position.z = puff * 0.01;
  body.rotation.x = raking * (0.06 + Math.sin(elapsed * 11 + phase) * 0.03) - puff * 0.05;
  body.rotation.z = Math.sin(rig.walk) * 0.025 * rig.gait;
  const shiver = b.mode === 'ball' ? Math.max(0, Math.sin(elapsed * 0.9 + phase * 3)) ** 24 * Math.sin(elapsed * 47) * 0.012 : 0;
  body.scale.setScalar(1 + breath * 0.006 * (1 + rolled) + shiver);

  core.position.set(0, THREE.MathUtils.lerp(coreCalm.y, coreBall.y, rolled), THREE.MathUtils.lerp(coreCalm.z, 0, rolled));
  core.scale.set(THREE.MathUtils.lerp(coreCalm.sx, coreBall.sx, rolled), THREE.MathUtils.lerp(coreCalm.sy, coreBall.sy, rolled), THREE.MathUtils.lerp(coreCalm.sz, coreBall.sz, rolled));
  coat.update(curl, THREE.MathUtils.clamp(b.bristle + puff * 0.35, 0, 1));

  // Leaf litter flung up beside the nose while rooting.
  rig.leafGroup.visible = raking > 0.3;
  if (rig.leafGroup.visible) for (const leaf of rig.leaves) {
    const u = ((elapsed / leaf.period + leaf.offset) % 1 + 1) % 1, lift = 4 * u * (1 - u), fade = Math.min(1, u * 8) * Math.min(1, (1 - u) * 5);
    leaf.mesh.position.set(leaf.velocity.x * u, 0.004 + leaf.velocity.y * lift * 1.3, 0.15 + leaf.velocity.z * u * 2);
    leaf.mesh.rotation.set(elapsed * leaf.spin, elapsed * leaf.spin * 0.7, u * 3);
    leaf.mesh.scale.setScalar(Math.max(0.001, fade * raking));
  }
}
