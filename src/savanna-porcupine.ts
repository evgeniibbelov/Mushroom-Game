import * as THREE from 'three';

/**
 * The Cape porcupine: a heavy, hump-backed rodent about 80 cm long with a blunt head, short legs and a mane of long banded quills that it can raise into
 * a fan, rattling the hollow tail quills as it does. Built from lofted pieces (no scan is bundled). Faces +z, feet on y = 0.
 * `quills` is the whole spiny mantle: `raise` (0..1) lifts and spreads it, `rattle` shakes the tail quills.
 */
export interface PorcupineRig {
  root: THREE.Group; body: THREE.Group; neck: THREE.Group; head: THREE.Group; tail: THREE.Group; quills: THREE.Group; rattle: THREE.Group;
  legs: { pivot: THREE.Group; front: boolean }[];
  stand: number; length: number;
}

const material = (colour: string, roughness = 0.9) => new THREE.MeshStandardMaterial({ color: colour, roughness, metalness: 0 });
function blob(parent: THREE.Object3D, mat: THREE.Material, position: [number, number, number], radii: [number, number, number]): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), mat); mesh.scale.set(...radii); mesh.position.set(...position); mesh.castShadow = true; parent.add(mesh); return mesh;
}
function generator(seed: number): () => number {
  let state = (seed * 2654435761) >>> 0 || 1;
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
}

/** One quill: a thin cone with black and white bands (vertex colours), base at the origin, pointing along +y. */
export function quillGeometry(length: number, radius: number): THREE.BufferGeometry {
  const geometry = new THREE.CylinderGeometry(0, radius, length, 5, 4).translate(0, length / 2, 0), position = geometry.getAttribute('position');
  const colours = new Float32Array(position.count * 3);
  for (let index = 0; index < position.count; index++) {
    const t = position.getY(index) / length, band = t < 0.3 ? 0 : t < 0.55 ? 1 : t < 0.8 ? 0 : 1, shade = band ? 0.92 : 0.1;
    colours[index * 3] = shade; colours[index * 3 + 1] = shade * 0.97; colours[index * 3 + 2] = shade * 0.9;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return geometry;
}
export const quillMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0 });

export function createPorcupine(seed = 1): PorcupineRig {
  const root = new THREE.Group(); root.name = 'Porcupine';
  const random = generator(seed * 77 + 3), skin = material('#3b322b'), pale = material('#6a5b4b'), nose = material('#241d19', 0.5);
  const stand = 0.16, body = new THREE.Group(); body.position.y = stand; root.add(body);
  blob(body, skin, [0, 0.04, -0.12], [0.17, 0.17, 0.3]); blob(body, skin, [0, 0.0, 0.14], [0.15, 0.15, 0.24]);
  const neck = new THREE.Group(); neck.position.set(0, 0, 0.3); body.add(neck);
  const head = new THREE.Group(); head.position.set(0, -0.02, 0.06); neck.add(head);
  blob(head, pale, [0, 0, 0.04], [0.09, 0.085, 0.13]); blob(head, nose, [0, -0.02, 0.165], [0.045, 0.04, 0.035]);
  for (const side of [-1, 1]) { blob(head, material('#0c0a09', 0.2), [side * 0.06, 0.03, 0.09], [0.011, 0.011, 0.011]); blob(head, skin, [side * 0.065, 0.065, -0.02], [0.022, 0.02, 0.012]); }
  // The mantle: several hundred quills in a merged mesh, longest over the rump and shortest at the shoulders; one group so it can lift as a whole.
  const quills = new THREE.Group(); quills.position.set(0, 0.1, 0); body.add(quills);
  const parts: THREE.BufferGeometry[] = [], up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(), quaternion = new THREE.Quaternion(), matrix = new THREE.Matrix4();
  for (let index = 0; index < 260; index++) {
    const z = 0.28 - random() * 0.78, across = (random() - 0.5) * 2, length = 0.2 + 0.22 * (1 - Math.abs(z + 0.1) * 0.6) * (0.7 + random() * 0.6);
    const geometry = quillGeometry(length, 0.0045).toNonIndexed();
    // Lie back along the spine, splayed out sideways; `raise` later tilts the whole group.
    dir.set(across * 0.55, 0.55 + random() * 0.3, -0.75 - random() * 0.3).normalize(); quaternion.setFromUnitVectors(up, dir);
    matrix.compose(new THREE.Vector3(across * 0.1, 0.02 - Math.abs(across) * 0.03, z), quaternion, new THREE.Vector3(1, 1, 1)); geometry.applyMatrix4(matrix); parts.push(geometry);
  }
  const mantle = new THREE.Mesh(mergeParts(parts), quillMaterial); mantle.castShadow = true; quills.add(mantle);
  // The tail: short, ending in a bunch of hollow white rattle quills.
  const tail = new THREE.Group(); tail.position.set(0, 0.02, -0.4); body.add(tail);
  const rattle = new THREE.Group(); rattle.position.set(0, 0.0, -0.08); tail.add(rattle);
  for (let index = 0; index < 7; index++) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.09, 6).translate(0, 0.045, 0), material('#efe9dc', 0.5));
    mesh.rotation.set(-1.4 + random() * 0.3, 0, (index - 3) * 0.16); rattle.add(mesh);
  }
  const legs: PorcupineRig['legs'] = [];
  for (const [front, z] of [[true, 0.2], [false, -0.2]] as [boolean, number][]) for (const side of [-1, 1]) {
    const pivot = new THREE.Group(); pivot.position.set(side * 0.1, -0.01, z); body.add(pivot);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.026, stand, 8).translate(0, -stand / 2, 0), skin); leg.castShadow = true; pivot.add(leg);
    blob(pivot, pale, [0, -stand + 0.01, 0.02], [0.034, 0.016, 0.05]);
    legs.push({ pivot, front });
  }
  return { root, body, neck, head, tail, quills, rattle, legs, stand, length: 0.8 };
}

function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let total = 0; for (const part of parts) total += part.getAttribute('position').count;
  const position = new Float32Array(total * 3), normal = new Float32Array(total * 3), color = new Float32Array(total * 3);
  let offset = 0;
  for (const part of parts) {
    const count = part.getAttribute('position').count;
    position.set(part.getAttribute('position').array as Float32Array, offset * 3); normal.set(part.getAttribute('normal').array as Float32Array, offset * 3); color.set(part.getAttribute('color').array as Float32Array, offset * 3);
    offset += count;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3)); geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3)); geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
  return geometry;
}

/** Poses the porcupine for one frame. `raise` 0..1 lifts the quills into a fan (facing away from a threat); `walking` swings the legs at `phase`. */
export function posePorcupine(rig: PorcupineRig, phase: number, walking: boolean, headDown: number, raise: number, t: number, delta: number): void {
  const blend = Math.min(1, delta * 8);
  rig.neck.rotation.x += (headDown * 0.5 - rig.neck.rotation.x) * blend;
  rig.head.rotation.y = Math.sin(t * 0.4) * 0.2;
  // Raised quills stand up and fan out, bristling over the whole back.
  rig.quills.rotation.x += (-raise * 0.8 - rig.quills.rotation.x) * blend;
  const spread = 1 + raise * 0.9; rig.quills.scale.x += (spread - rig.quills.scale.x) * blend; rig.quills.scale.y += (1 + raise * 0.5 - rig.quills.scale.y) * blend;
  rig.rattle.rotation.z = raise > 0.5 ? Math.sin(t * 60) * 0.15 : 0; rig.tail.rotation.x = raise > 0.5 ? 0.6 : -0.1;
  rig.body.position.y = rig.stand + (walking ? Math.abs(Math.sin(phase * Math.PI * 2)) * 0.012 : 0);
  rig.legs.forEach((leg, index) => {
    const diagonal = index === 0 || index === 3 ? 0 : 0.5;
    leg.pivot.rotation.x = walking ? Math.sin((phase + diagonal) * Math.PI * 2) * 0.5 : 0;
  });
}
