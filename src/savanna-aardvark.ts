import * as THREE from 'three';

/**
 * The aardvark ("earth pig", the African anteater): an arched back, a long tubular snout, tall donkey ears, short digging forelegs with spade claws,
 * thick hindquarters and a heavy tapering tail. It is built here from lofted pieces because no scan is bundled. Faces +z, feet on y = 0.
 * Its sticky tongue (up to 30 cm) is a separate mesh that slides out of the snout tip, so the feeding scene can push it into a termite mound.
 */
export interface AardvarkRig {
  root: THREE.Group; body: THREE.Group; neck: THREE.Group; head: THREE.Group; snout: THREE.Group; tongue: THREE.Mesh; ears: THREE.Group[]; tail: THREE.Group;
  /** Front left, front right, hind left, hind right: the hip pivot to swing, and whether it is a foreleg. */
  legs: { pivot: THREE.Group; front: boolean; side: number; claws: THREE.Group }[];
  stand: number; length: number;
  /** Distance from the body's centre to the snout tip when the head is level, for placing the animal against a mound. */
  reach: number;
}

const skinColour = '#a39588', darkColour = '#7e7266', pinkColour = '#d98c93', clawColour = '#cbbfa8', earInner = '#c79a96';
const material = (colour: string, roughness = 0.95) => new THREE.MeshStandardMaterial({ color: colour, roughness, metalness: 0 });

function blob(parent: THREE.Object3D, mat: THREE.Material, position: [number, number, number], radii: [number, number, number], rotation: [number, number, number] = [0, 0, 0]): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), mat); mesh.scale.set(...radii); mesh.position.set(...position); mesh.rotation.set(...rotation); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
}
/** A tapered tube from one point to another, for limbs, snout and tail segments. */
function tube(parent: THREE.Object3D, mat: THREE.Material, from: THREE.Vector3, to: THREE.Vector3, r0: number, r1: number): THREE.Mesh {
  const length = from.distanceTo(to), mesh = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, length, 14, 1), mat);
  mesh.position.copy(from).add(to).multiplyScalar(0.5); mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()); mesh.castShadow = true; parent.add(mesh); return mesh;
}

export function createAardvark(seed = 1): AardvarkRig {
  const root = new THREE.Group(); root.name = 'Aardvark';
  const skin = material(skinColour), dark = material(darkColour), pink = material(pinkColour, 0.55), claw = material(clawColour, 0.8), inner = material(earInner, 0.8);
  const shade = 0.94 + (seed % 5) * 0.025; skin.color.multiplyScalar(shade);
  const stand = 0.335;
  const body = new THREE.Group(); body.position.y = stand; root.add(body);
  // The arched trunk: a high rump, a rounded back and a lower chest, with a heavy belly line.
  blob(body, skin, [0, 0.02, -0.42], [0.27, 0.3, 0.46]);
  blob(body, skin, [0, 0.05, -0.05], [0.26, 0.29, 0.42]);
  blob(body, skin, [0, -0.02, 0.32], [0.23, 0.25, 0.3]);
  blob(body, dark, [0, -0.2, -0.05], [0.2, 0.09, 0.55]);
  // Sparse coarse hair along the back: a darker saddle.
  blob(body, dark, [0, 0.24, -0.2], [0.14, 0.05, 0.5]);
  const neck = new THREE.Group(); neck.position.set(0, 0.08, 0.5); body.add(neck);
  blob(neck, skin, [0, -0.01, 0.1], [0.17, 0.17, 0.2]);
  const head = new THREE.Group(); head.position.set(0, 0, 0.22); neck.add(head);
  blob(head, skin, [0, 0, 0.05], [0.13, 0.13, 0.17]);
  // The snout: a long, slightly downturned tube with a flat, piglike muzzle disc and two nostrils.
  const snout = new THREE.Group(); snout.position.set(0, -0.015, 0.14); head.add(snout);
  tube(snout, skin, new THREE.Vector3(0, 0.02, 0), new THREE.Vector3(0, -0.01, 0.3), 0.092, 0.058);
  const muzzle = blob(snout, dark, [0, -0.012, 0.315], [0.062, 0.058, 0.028]);
  for (const side of [-1, 1]) blob(snout, material('#2b2522', 0.6), [side * 0.02, -0.01, 0.34], [0.011, 0.012, 0.01]);
  muzzle.castShadow = true;
  // The tongue: a thin pink cylinder whose far end is at its origin; scaled along z it slides out of the muzzle.
  const tongueGeometry = new THREE.CylinderGeometry(0.0085, 0.006, 1, 8).rotateX(Math.PI / 2).translate(0, 0, 0.5);
  const tongue = new THREE.Mesh(tongueGeometry, pink); tongue.position.set(0, -0.012, 0.335); tongue.scale.set(1, 1, 0.001); tongue.visible = false; snout.add(tongue);
  // Small eyes and tall, tubular donkey ears that fold and swivel.
  for (const side of [-1, 1]) { blob(head, material('#16110e', 0.2), [side * 0.085, 0.045, 0.1], [0.016, 0.016, 0.016]); blob(head, dark, [side * 0.085, 0.07, 0.1], [0.03, 0.012, 0.03]); }
  const ears: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const ear = new THREE.Group(); ear.position.set(side * 0.075, 0.09, -0.03); ear.rotation.set(-0.35, 0, side * 0.45); head.add(ear);
    blob(ear, skin, [0, 0.16, 0], [0.04, 0.17, 0.028]); blob(ear, inner, [side * 0.006, 0.16, 0.012], [0.026, 0.14, 0.014]);
    ears.push(ear);
  }
  // Tail: thick at the base, tapering, carried low.
  const tail = new THREE.Group(); tail.position.set(0, 0.0, -0.84); body.add(tail);
  tube(tail, skin, new THREE.Vector3(0, 0.02, 0.05), new THREE.Vector3(0, -0.07, -0.34), 0.1, 0.07);
  tube(tail, skin, new THREE.Vector3(0, -0.07, -0.34), new THREE.Vector3(0, -0.17, -0.72), 0.07, 0.025);
  // Four short, strong legs; the forelegs end in broad spade claws.
  const legs: AardvarkRig['legs'] = [];
  for (const [front, z] of [[true, 0.3], [false, -0.45]] as const) for (const side of [-1, 1]) {
    const pivot = new THREE.Group(); pivot.position.set(side * (front ? 0.17 : 0.2), -0.02, z); body.add(pivot);
    const upper = front ? 0.27 : 0.3, thick = front ? 0.082 : 0.095;
    tube(pivot, skin, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -upper, front ? 0.03 : -0.02), thick, thick * 0.62);
    const foot = new THREE.Group(); foot.position.set(0, -upper - 0.005, front ? 0.03 : -0.02); pivot.add(foot);
    blob(foot, dark, [0, -0.0, 0.04], [0.06, 0.035, front ? 0.1 : 0.12]);
    const claws = new THREE.Group(); foot.add(claws);
    for (let nail = 0; nail < (front ? 4 : 4); nail++) { const spread = (nail - 1.5) * 0.034; const c = new THREE.Mesh(new THREE.ConeGeometry(0.012, front ? 0.07 : 0.05, 6).rotateX(Math.PI / 2), claw); c.position.set(spread, -0.012, front ? 0.13 : 0.15); c.scale.set(1, front ? 1.3 : 1, 1); claws.add(c); }
    legs.push({ pivot, front, side, claws });
  }
  root.scale.z = 0.72;
  root.userData.aardvark = true;
  return { root, body, neck, head, snout, tongue, ears, tail, legs, stand, length: 1.7, reach: 0.5 + 0.22 + 0.14 + 0.335 + 0.2 };
}
