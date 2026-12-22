import * as THREE from 'three';

/** The European hornet's body: a full model for the nest and a lighter one for crowds. Head toward +z, feet on y = 0, about 3.5 cm long. */

export interface HornetModel { group: THREE.Group; wings: THREE.Group[]; legs: THREE.Group[]; head: THREE.Group; abdomen: THREE.Group }

export const material = (hex: string, roughness = 0.5, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color: hex, roughness, ...extra });
const materials = {
  black: material('#1f1710', 0.45), brown: material('#5a2c12', 0.5), orange: material('#c4621c', 0.45), yellow: material('#e8b422', 0.4), tan: material('#d79a3a', 0.5),
  eye: material('#120a06', 0.15), leg: material('#4a2a12', 0.5), wing: new THREE.MeshStandardMaterial({ color: '#d9a550', roughness: 0.3, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
};
const sphereGeometry = new THREE.SphereGeometry(1, 14, 10), roundGeometry = new THREE.CircleGeometry(1, 12);
const ellipsoid = (parent: THREE.Object3D, mat: THREE.Material, x: number, y: number, z: number, rx: number, ry: number, rz: number): THREE.Mesh => {
  const mesh = new THREE.Mesh(sphereGeometry, mat); mesh.scale.set(rx, ry, rz); mesh.position.set(x, y, z); mesh.castShadow = true; parent.add(mesh); return mesh;
};

/** A hornet about 3 cm long (2.4 times a honey bee, as in life: the bee model is 4 cm), head toward +z, feet on y = 0: russet head and thorax, a long abdomen banded yellow and brown, four amber wings. */
export function buildHornet(simple = false): HornetModel {
  const group = new THREE.Group(); group.name = 'European hornet';
  const body = new THREE.Group(); body.scale.setScalar(0.0125); group.add(body);   // body about 7 units long: 0.0125 gives 9 cm against the 4 cm game bee
  if (simple) return buildSimple(group, body);
  const head = new THREE.Group(); head.position.set(0, 1.1, 1.55); body.add(head);
  ellipsoid(head, materials.orange, 0, 0, 0.1, 0.85, 0.8, 0.7);                     // head, russet orange
  ellipsoid(head, materials.yellow, 0, -0.2, 0.62, 0.55, 0.45, 0.28);               // pale face and clypeus
  for (const side of [-1, 1]) {
    ellipsoid(head, materials.eye, side * 0.62, 0.15, 0.2, 0.3, 0.5, 0.38);        // kidney-shaped compound eyes
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.4, 4), materials.black); antenna.position.set(side * 0.22, 0.65, 0.85); antenna.rotation.set(0.9, 0, -side * 0.3); head.add(antenna);
    const jaw = ellipsoid(head, materials.black, side * 0.22, -0.55, 0.85, 0.16, 0.12, 0.3); jaw.rotation.y = side * 0.4;
  }
  ellipsoid(body, materials.black, 0, 1.05, 0.3, 1.0, 0.95, 1.25);                  // thorax: black on top…
  ellipsoid(body, materials.brown, 0, 1.15, 0.35, 0.95, 0.85, 1.1);                 // …shaded to chestnut
  ellipsoid(body, materials.orange, 0, 0.78, 0.9, 0.55, 0.3, 0.3);
  const abdomen = new THREE.Group(); abdomen.position.set(0, 0.95, -0.9); body.add(abdomen);
  ellipsoid(abdomen, materials.brown, 0, 0, -0.25, 0.75, 0.7, 0.6);                 // first segment, chestnut
  const bands: [THREE.Material, number, number, number][] = [[materials.yellow, -1.05, 1.0, 0.95], [materials.black, -1.65, 0.98, 0.78], [materials.yellow, -2.2, 0.9, 0.7], [materials.black, -2.7, 0.78, 0.55], [materials.yellow, -3.1, 0.62, 0.45]];
  for (const [mat, z, rx, rz] of bands) ellipsoid(abdomen, mat, 0, -0.05 + z * 0.02, z, rx, rx * 0.88, rz);
  ellipsoid(abdomen, materials.black, 0, -0.15, -3.5, 0.34, 0.3, 0.32);
  const legs: THREE.Group[] = [];
  for (const side of [-1, 1]) for (let index = 0; index < 3; index++) {
    const leg = new THREE.Group(); leg.position.set(side * 0.45, 0.65, 0.95 - index * 0.7); body.add(leg);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 1.1, 4), materials.leg); upper.position.set(side * 0.45, -0.2, 0.15 + (index - 1) * 0.1); upper.rotation.set(0, 0, side * 0.9); leg.add(upper);
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.05, 1.1, 4), materials.orange); lower.position.set(side * 0.95, -0.65, 0.3 + (index - 1) * 0.15); lower.rotation.set(0, 0, -side * 0.25); leg.add(lower);
    legs.push(leg);
  }
  const wings: THREE.Group[] = [];
  for (const side of [-1, 1]) for (const pair of [0, 1]) {
    const wing = new THREE.Group(); wing.position.set(side * 0.55, 1.95, 0.45 - pair * 0.45); body.add(wing);
    const blade = new THREE.Mesh(new THREE.CircleGeometry(1, 12), materials.wing); blade.scale.set(pair ? 1.3 : 1.7, 0.55, 1); blade.rotation.x = -Math.PI / 2; blade.position.set(side * (pair ? 1.2 : 1.6), 0, -0.9 - pair * 0.5); wing.add(blade);
    wing.userData.side = side; wing.userData.pair = pair; wings.push(wing);
  }
  group.traverse(object => { object.frustumCulled = false; });
  return { group, wings, legs, head, abdomen };
}

/** A cheaper hornet for crowds: ten meshes, no legs, the same colours and proportions. */
function buildSimple(group: THREE.Group, body: THREE.Group): HornetModel {
  const head = new THREE.Group(); head.position.set(0, 1.1, 1.55); body.add(head);
  ellipsoid(head, materials.orange, 0, 0, 0.1, 0.85, 0.8, 0.7);
  ellipsoid(head, materials.eye, 0, 0.15, 0.3, 0.95, 0.4, 0.3);
  ellipsoid(body, materials.brown, 0, 1.05, 0.3, 1.0, 0.95, 1.25);
  const abdomen = new THREE.Group(); abdomen.position.set(0, 0.95, -0.9); body.add(abdomen);
  ellipsoid(abdomen, materials.brown, 0, 0, -0.25, 0.75, 0.7, 0.6);
  ellipsoid(abdomen, materials.yellow, 0, -0.1, -1.4, 0.95, 0.85, 1.1);
  ellipsoid(abdomen, materials.black, 0, -0.15, -2.4, 0.82, 0.72, 0.8);
  ellipsoid(abdomen, materials.yellow, 0, -0.2, -3.0, 0.6, 0.52, 0.55);
  const wings: THREE.Group[] = [];
  for (const side of [-1, 1]) for (const pair of [0, 1]) {
    const wing = new THREE.Group(); wing.position.set(side * 0.55, 1.95, 0.45 - pair * 0.45); body.add(wing);
    const blade = new THREE.Mesh(roundGeometry, materials.wing); blade.scale.set(pair ? 1.3 : 1.7, 0.55, 1); blade.rotation.x = -Math.PI / 2; blade.position.set(side * (pair ? 1.2 : 1.6), 0, -0.9 - pair * 0.5); wing.add(blade);
    wing.userData.side = side; wing.userData.pair = pair; wings.push(wing);
  }
  group.traverse(object => { object.frustumCulled = false; });
  return { group, wings, legs: [], head, abdomen };
}


/** Poses a hornet's wings, legs and abdomen. `flying` beats the wings; otherwise they rest folded. */
export function poseHornet(model: HornetModel, time: number, seed: number, flying: boolean): void {
  model.wings.forEach(wing => {
    const side = wing.userData.side as number, pair = wing.userData.pair as number;
    if (flying) { const beat = Math.sin(time * 190 + pair * 0.8 + seed) * 0.7; wing.rotation.set(0, side * (0.45 - pair * 0.15), side * beat); }
    else wing.rotation.set(0.05, side * 0.18, side * -0.25);
  });
  model.legs.forEach((leg, index) => { leg.rotation.x = flying ? -0.6 + (index % 3) * 0.15 : 0; leg.rotation.z = 0; });
  model.abdomen.rotation.x = flying ? -0.18 + Math.sin(time * 14 + seed) * 0.06 : 0;
}
