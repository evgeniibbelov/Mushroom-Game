import * as THREE from 'three';
import { pier } from './lake';
import { woodTexture } from './boat';

export interface PierBox { x: number; y: number; z: number; hx: number; hy: number; hz: number }
/**
 * The wooden pier: a plank deck on stringers, round posts down to the lake bed, rails along both sides (the east rail is left open beside the
 * mooring so a walker can step down into the boat), and a bollard at the tip. `ground` gives the height of the bed or beach under a post.
 */
export function createPier(ground: (x: number, z: number) => number): { group: THREE.Group; colliders: PierBox[] } {
  const group = new THREE.Group(); group.name = 'Pier';
  const length = pier.rootZ - pier.tipZ, centreZ = (pier.rootZ + pier.tipZ) / 2, top = pier.deckY;
  const deckWood = woodTexture('#a98b5d', 11, 1), postWood = woodTexture('#5e4630', 13, 1);
  const deckMaterial = new THREE.MeshStandardMaterial({ map: deckWood, color: '#c9b185', roughness: 0.95 });
  const dark = new THREE.MeshStandardMaterial({ map: postWood, roughness: 1 });
  // Deck planks across the pier, with thin gaps.
  const plankCount = Math.floor(length / 0.2);
  const planks = new THREE.InstancedMesh(new THREE.BoxGeometry(pier.half * 2 + 0.12, 0.06, 0.235), deckMaterial, plankCount);
  const matrix = new THREE.Matrix4(); const shade = new THREE.Color();
  for (let index = 0; index < plankCount; index++) {
    matrix.makeTranslation(pier.x + (Math.sin(index * 7.1) * 0.015), top - 0.03 + Math.sin(index * 3.3) * 0.004, pier.tipZ + 0.12 + index * (length - 0.24) / (plankCount - 1));
    planks.setMatrixAt(index, matrix); planks.setColorAt(index, shade.setHSL(0.09, 0.28, 0.62 + Math.sin(index * 5.7) * 0.07));
  }
  planks.castShadow = planks.receiveShadow = true; group.add(planks);
  // Stringers under the deck.
  for (const side of [-0.7, 0, 0.7]) { const beam = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, length), dark); beam.position.set(pier.x + side, top - 0.14, centreZ); group.add(beam); }
  // Posts and rails.
  const rail = new THREE.MeshStandardMaterial({ map: woodTexture('#7b5d3b', 17, 1), roughness: 0.9 });
  const spacing = 2.35, count = Math.floor(length / spacing) + 1;
  for (let index = 0; index < count; index++) {
    const z = pier.tipZ + 0.3 + index * (length - 0.6) / (count - 1);
    for (const side of [-1, 1]) {
      const x = pier.x + side * (pier.half + 0.02), bottom = ground(x, z) - 0.25, height = top + 0.95 - bottom;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, height, 8), dark); post.position.set(x, bottom + height / 2, z); post.castShadow = true; group.add(post);
    }
  }
  const mooring = pier.tipZ + 7.8;
  for (const side of [-1, 1]) {
    const x = pier.x + side * (pier.half + 0.02);
    // The east side stays open from the tip back to the mooring so the boat can be boarded.
    const from = side > 0 ? mooring : pier.tipZ + 0.3, to = pier.rootZ - 0.3;
    for (const height of [0.5, 0.92]) { const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, to - from), rail); bar.position.set(x, top + height, (from + to) / 2); bar.castShadow = true; group.add(bar); }
  }
  // End rail across the tip.
  const endRail = new THREE.Mesh(new THREE.BoxGeometry(pier.half * 2, 0.06, 0.06), rail); endRail.position.set(pier.x, top + 0.92, pier.tipZ + 0.3); group.add(endRail);
  // Bollards on the east edge where the boat ties up.
  for (const z of [pier.tipZ + 2.2, pier.tipZ + 6.2]) { const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.3, 8), dark); bollard.position.set(pier.x + pier.half - 0.12, top + 0.15, z); group.add(bollard); }
  return { group, colliders: [{ x: pier.x, y: top - 0.1, z: centreZ, hx: pier.half + 0.05, hy: 0.1, hz: length / 2 }] };
}
