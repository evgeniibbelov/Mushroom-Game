import * as THREE from 'three';
import { shared } from './shared-geometry';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createAcornGeometry, createAcornMaterial } from './acorns';
import type { ScanRun } from './squirrel-pose';
import { tailBend } from './squirrel-pose';

/**
 * A scanned red squirrel (CC0 mesh from mint.gg, see ASSET_CREDITS.md) in place of the procedural one. The scan is a seated squirrel, so
 * the skeleton is bound in the animator's own "sitting" pose: body pitch, head, leg and tail-joint angles are the values `animateSquirrel`
 * sets for a sitting squirrel, so sitting is the scan untouched and running, climbing and crouching are rotations away from it.
 * Set `useSquirrelScan` to false to go back to the procedural squirrel.
 */
export const useSquirrelScan = true;

/** Pitch of the seated scan's back above the horizontal, as `animateSquirrel` sets it for a squirrel sitting up (the procedural one sits at -0.98). */
const sitPitch = -0.43;
/** Metres per source unit, and the body pivot in source units (z, y): the middle of the torso, 0.083 m up when sitting. */
const k = 0.13, pivot = { z: 0.28, y: 0.64 }, sitHeight = 0.083;
const SEGMENTS = 8;
/** The scan is about half the size of the old procedural squirrel (tail included), so the whole animal is scaled up to match, and then some so a squirrel is easy to look over. */
export const squirrelScale = 1.8;

// Landmarks in source units (+z forward, y up from the ground, z measured from the middle of the mesh).
const tailPath: [number, number][] = [[-0.36, 0.30], [-0.45, 0.70], [-0.40, 1.13], [-0.30, 1.50], [-0.50, 1.62], [-0.75, 1.45], [-0.85, 1.25]];
const neck = { z: 0.57, y: 0.96 }, hinge = { z: 0.685, y: 0.855 };
const sigma = { body: 0.38, head: 0.2, tail: 0.14, arm: 0.07, leg: 0.08 };

/** Bounding gait of the scan, in the animator's units (metres before `squirrelScale`, radians): body low enough that forepaws (stretched by `armReach`) and hind feet both land on the ground, nose slightly down. */
const scanRun: ScanRun = { height: 0.068, pitch: 0.15, lift: 0.015, rock: 0.1, front: 1.25, frontSwing: 0.5, armReach: 2.1, climbReach: 0.05, climbFront: 0.9, climbFrontSwing: 0.6, climbHind: 0.9, climbHindSwing: 0.7, climbPitch: 1, digPitch: 0.3, digHeight: 0.06, digFront: 1.3, digSwing: 0.5, hind: 0.45, hindSwing: 0.5 };

let source: THREE.BufferGeometry | undefined, material: THREE.MeshStandardMaterial | undefined;

export async function loadSquirrelModel(loader: GLTFLoader): Promise<void> {
  try {
    const gltf = await loader.loadAsync('/assets/wildlife/red-squirrel.glb');
    let mesh: THREE.Mesh | undefined;
    gltf.scene.traverse(object => { if ((object as THREE.Mesh).isMesh && !mesh) mesh = object as THREE.Mesh; });
    if (!mesh) return;
    const geometry = mesh.geometry.clone(); geometry.computeBoundingBox();
    const box = geometry.boundingBox!, size = box.getSize(new THREE.Vector3()), u = 1.9 / Math.max(size.x, size.y, size.z), position = geometry.getAttribute('position') as THREE.BufferAttribute;
    const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
    for (let i = 0; i < position.count; i++) position.setXYZ(i, (position.getX(i) - cx) * u, (position.getY(i) - box.min.y) * u, (position.getZ(i) - cz) * u);
    source = geometry;
    material = (mesh.material as THREE.MeshStandardMaterial).clone(); material.roughness = Math.max(0.85, material.roughness); material.metalness = 0;
  } catch { /* keep the procedural squirrel */ }
}

export const hasSquirrelScan = (): boolean => useSquirrelScan && !!source;

const segmentDistance = (p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, scratch: THREE.Vector3): number => {
  const ab = scratch.copy(b).sub(a), t = THREE.MathUtils.clamp(p.clone().sub(a).dot(ab) / Math.max(ab.lengthSq(), 1e-9), 0, 1);
  return p.distanceTo(ab.multiplyScalar(t).add(a));
};

/** Builds the skinned squirrel inside `animal` and fills the `userData` that `animateSquirrel` reads. */
export function dressPhotoSquirrel(animal: THREE.Group): boolean {
  if (!hasSquirrelScan() || !source || !material) return false;
  // World (bind) position of a source-space point, in metres, the animal's origin on the ground under the pivot.
  const world = (x: number, y: number, z: number) => new THREE.Vector3(x * k, (y - pivot.y) * k + sitHeight, (z - pivot.z) * k);
  const bones: THREE.Bone[] = [];
  const make = (at: THREE.Vector3, rotation: number, parent: THREE.Object3D | undefined, accumulated: number): THREE.Bone => {
    const bone = new THREE.Bone(); bone.position.copy(at); bone.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), accumulated + rotation);
    animal.add(bone); bones.push(bone);
    if (parent) { parent.attach(bone); }
    return bone;
  };
  // Every bone is placed in the world with its sitting orientation, then re-parented, which keeps that placement and leaves the local angles
  // equal to the animator's sitting values.
  const body = make(world(0, pivot.y, pivot.z), 0, undefined, sitPitch);
  const headAngle = -sitPitch * 0.82, headWorld = sitPitch + headAngle;
  const head = make(world(0, neck.y, neck.z), 0, undefined, headWorld); body.attach(head); head.userData.world = headWorld;
  const jaw = make(world(0, hinge.y, hinge.z), 0, undefined, headWorld); head.attach(jaw);
  const arms = [-1, 1].map(side => { const bone = make(world(side * 0.17, 0.63, 0.56), 0, undefined, sitPitch + 0.3); body.attach(bone); bone.userData.front = true; return bone; });
  const hinds = [-1, 1].map(side => { const bone = make(world(side * 0.22, 0.42, 0.12), 0, undefined, sitPitch + 0.74); body.attach(bone); bone.userData.front = false; return bone; });
  // Tail path resampled into equal joints.
  const lengths: number[] = [0]; for (let i = 1; i < tailPath.length; i++) lengths.push(lengths[i - 1] + Math.hypot(tailPath[i][0] - tailPath[i - 1][0], tailPath[i][1] - tailPath[i - 1][1]));
  const total = lengths[lengths.length - 1];
  const at = (distance: number): [number, number] => { let i = 1; while (i < lengths.length - 1 && lengths[i] < distance) i++; const f = THREE.MathUtils.clamp((distance - lengths[i - 1]) / (lengths[i] - lengths[i - 1]), 0, 1); return [THREE.MathUtils.lerp(tailPath[i - 1][0], tailPath[i][0], f), THREE.MathUtils.lerp(tailPath[i - 1][1], tailPath[i][1], f)]; };
  const tail: THREE.Bone[] = []; let accumulated = sitPitch, previous: THREE.Bone = body; const tailPoints: THREE.Vector3[] = [];
  for (let i = 0; i < SEGMENTS; i++) {
    const [z, y] = at(total * i / SEGMENTS); accumulated += tailBend('sit', i, SEGMENTS);
    const bone = make(world(0, y, z), 0, undefined, accumulated); previous.attach(bone); previous = bone; tail.push(bone); tailPoints.push(world(0, y, z));
  }
  const [z, y] = at(total); tailPoints.push(world(0, y, z));

  // Skin: each vertex follows the nearest bones (Gaussian weights along capsules), the head and jaw rigidly where the mesh is the head.
  // Every squirrel has the same size and pose, so they all wear one skinned geometry; the bones above are each animal's own.
  const cached = shared(source, 'skinned', () => ({ geometry: undefined as THREE.BufferGeometry | undefined }));
  const geometry = cached.geometry ?? source.clone(), positions = geometry.getAttribute('position') as THREE.BufferAttribute;
  const capsules: { index: number; a: THREE.Vector3; b: THREE.Vector3; sigma: number }[] = [];
  const add = (bone: THREE.Bone, a: THREE.Vector3, b: THREE.Vector3, s: number) => capsules.push({ index: bones.indexOf(bone), a, b, sigma: s * k });
  add(body, world(0, 0.43, 0.05), world(0, 0.64, 0.51), sigma.body);
  tail.forEach((bone, i) => add(bone, tailPoints[i], tailPoints[i + 1], sigma.tail));
  [-1, 1].forEach((side, i) => { add(arms[i], world(side * 0.15, 0.56, 0.6), world(side * 0.1, 0.62, 0.8), sigma.arm); add(hinds[i], world(side * 0.24, 0.22, 0.35), world(side * 0.26, 0.05, 0.3), sigma.leg); });
  if (!cached.geometry) {
    const indices = new Uint16Array(positions.count * 4), weights = new Float32Array(positions.count * 4), point = new THREE.Vector3(), scratch = new THREE.Vector3();
    const headIndex = bones.indexOf(head), jawIndex = bones.indexOf(jaw), bodyIndex = bones.indexOf(body);
    for (let i = 0; i < positions.count; i++) {
      const sx = positions.getX(i), sy = positions.getY(i), sz = positions.getZ(i);
      point.copy(world(sx, sy, sz));
      positions.setXYZ(i, point.x, point.y, point.z);
      if (Math.abs(sx) < 0.09 && sz > 0.72 && sy < hinge.y && sy > 0.74) { indices[i * 4] = jawIndex; weights[i * 4] = 1; continue; }
      if ((sz > 0.55 && sy > 0.78) || (sz > 0.35 && sz < 0.7 && sy > 1.0)) { indices[i * 4] = headIndex; weights[i * 4] = 1; continue; }
      const scored = capsules.map(c => ({ index: c.index, weight: Math.exp(-Math.pow(segmentDistance(point, c.a, c.b, scratch) / c.sigma, 2)) })).sort((p, q) => q.weight - p.weight).slice(0, 4);
      let sum = 0; for (const entry of scored) sum += entry.weight;
      if (sum < 1e-6) { indices[i * 4] = bodyIndex; weights[i * 4] = 1; continue; }
      scored.forEach((entry, slot) => { indices[i * 4 + slot] = entry.index; weights[i * 4 + slot] = entry.weight / sum; });
    }
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(indices, 4));
    geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
    geometry.computeBoundingSphere();
    cached.geometry = geometry;
  }
  const mesh = new THREE.SkinnedMesh(geometry, material); mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
  animal.add(mesh); animal.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones));

  // A held acorn sits across the incisors, as on the procedural squirrel.
  const held = new THREE.Mesh(createAcornGeometry(), createAcornMaterial());
  held.scale.setScalar(0.85); held.rotation.z = Math.PI / 2; held.position.copy(head.worldToLocal(world(0, 0.84, 0.86))); held.visible = false; head.add(held);

  animal.scale.setScalar(squirrelScale);
  animal.userData.squirrelBody = body; animal.userData.head = head; animal.userData.jaw = jaw; animal.userData.tail = tail; animal.userData.heldAcorn = held;
  animal.userData.legs = [...arms, ...hinds].map((bone, index) => ({ pivot: bone, phase: index * Math.PI / 2 }));
  animal.userData.sitPitch = sitPitch;
  animal.userData.scanRun = scanRun;
  return true;
}
