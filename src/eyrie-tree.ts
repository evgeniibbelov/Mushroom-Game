import * as THREE from 'three';
import { isWood } from './trees';
import type { TreePart } from './trees';
import { grownCrown, tube } from './beetree';

/**
 * The eagles' tree, drawn whole to carry the nest: one bark all the way from the roots, a trunk that thins to a fork just under the eyrie,
 * three thick limbs growing out of that fork and meeting the underside of the nest, and the leader carrying on up into a crown above it.
 */

export interface EyrieTreeSite {
  /** Height of the nest floor above the tree's foot. */
  nestHeight: number;
  /** Trunk radius at the fork. */
  forkRadius: number;
  /** Trunk radius at the foot. */
  footRadius: number;
  /** Nest centre relative to the trunk axis, horizontal. */
  nestOffset: THREE.Vector2;
  /** Radius of the nest mat the limbs must reach. */
  nestRadius: number;
}

export function createEyrieTree(parts: TreePart[], site: EyrieTreeSite, random: () => number): THREE.Group {
  const group = new THREE.Group(); group.name = 'Eyrie tree';
  const { nestHeight, forkRadius, footRadius, nestOffset, nestRadius } = site;
  const forkY = nestHeight - 2.5, top = nestHeight + 6.5;
  const source = parts.find(part => isWood(part.material))?.material;
  const bark = source ? source.clone() as THREE.Material : new THREE.MeshStandardMaterial({ color: '#4d3e32', roughness: 1 });
  bark.side = THREE.DoubleSide;
  // Straight where the limbs leave it, with a gentle bow lower down.
  const lean = (y: number) => ({ x: Math.sin(Math.PI * Math.min(1, y / forkY)) * 0.14, z: Math.sin(Math.PI * Math.min(1, y / forkY) * 1.4) * 0.09 });
  const radiusAt = (y: number): number => {
    if (y <= forkY) {
      const u = y / forkY;
      return forkRadius + (footRadius - forkRadius) * Math.pow(1 - u, 1.25) + footRadius * 0.45 * Math.exp(-y * 1.6) + 0.07 * Math.exp(-((y - forkY) ** 2) / 0.5);
    }
    return Math.max(0.06, forkRadius * 0.92 * (1 - 0.85 * Math.pow((y - forkY) / (top - forkY), 1.3)));
  };
  const points: THREE.Vector3[] = [], radii: number[] = [];
  for (let y = -0.5; y < top; y += 0.35) { const l = lean(y); points.push(new THREE.Vector3(l.x, y, l.z)); radii.push(radiusAt(Math.max(0, y))); }
  points.push(new THREE.Vector3(lean(top).x, top, lean(top).z)); radii.push(radiusAt(top));
  const wood = new THREE.Mesh(tube(points, radii, 24), bark); wood.castShadow = true; wood.receiveShadow = true; group.add(wood);
  // Three limbs out of the fork, each rising and curving in under the nest mat.
  const centre = new THREE.Vector3(nestOffset.x, nestHeight, nestOffset.y), inward = Math.atan2(-nestOffset.y, -nestOffset.x);
  const lf = lean(forkY);
  [[0, 0.5, 0], [-2.15, 0.78, 0.3], [2.15, 0.78, 0.15]].forEach(([turn, reach, lift]) => {
    const angle = inward + turn, start = new THREE.Vector3(lf.x, forkY + lift, lf.z);
    const end = new THREE.Vector3(centre.x + Math.cos(angle) * reach * nestRadius, nestHeight - 0.3, centre.z + Math.sin(angle) * reach * nestRadius);
    const rise = end.y - start.y, d = new THREE.Vector3(end.x - start.x, 0, end.z - start.z);
    const p1 = start.clone().add(new THREE.Vector3(0, rise * 0.6, 0)).addScaledVector(d, 0.2), p2 = end.clone().addScaledVector(d, -0.3).add(new THREE.Vector3(0, -rise * 0.15, 0));
    const curve = new THREE.CubicBezierCurve3(start, p1, p2, end), samples = curve.getPoints(16);
    const limbRadii = samples.map((_, i) => 0.3 - 0.15 * Math.pow(i / (samples.length - 1), 0.8) - (i === 0 ? 0.04 : 0));
    const limb = new THREE.Mesh(tube(samples, limbRadii, 12), bark); limb.castShadow = true; limb.receiveShadow = true; group.add(limb);
  });
  // The crown starts above the nest so no bough runs through it.
  group.add(grownCrown(parts, { top, from: nestHeight + 1.4, radiusAt, lean }, bark, random, undefined, { limbRatio: 0.34, minLimb: 0.035 }));
  return group;
}
