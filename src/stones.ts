import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

/** Natural rock colours: granite, red granite, basalt, flint, limestone, quartz, sandstone, gneiss, slate, ironstone. */
export const stoneTints = ['#8f857b', '#a2766a', '#3e4144', '#2f3235', '#4b463f', '#a8a496', '#b9b4a6', '#9b8668', '#6c776b', '#76706a', '#7d6350'].map(hex => new THREE.Color(hex));

/** Repeatable pseudo-random number in [0, 1) from an index and a salt. */
export function stoneHash(index: number, salt: number): number {
  const value = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

/** A stone's natural colour, slightly varied in brightness. */
export function stoneTint(index: number, salt = 2.9, out = new THREE.Color()): THREE.Color {
  return out.copy(stoneTints[Math.floor(stoneHash(index, salt) * stoneTints.length * 0.999)]).multiplyScalar(0.9 + stoneHash(index, salt + 3.2) * 0.2);
}

/** Three unit stone shapes: a smooth pebble, a lumpy boulder and an angular chunk with flat facets. */
export function stoneShapes(): THREE.BufferGeometry[] {
  return [{ lumps: 0.1, facets: false }, { lumps: 0.24, facets: false }, { lumps: 0.3, facets: true }].map((shape, kind) => {
    let geometry: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, 3);
    geometry.deleteAttribute('uv'); geometry.deleteAttribute('normal');
    geometry = mergeVertices(geometry, 1e-4);
    const at = geometry.getAttribute('position'), point = new THREE.Vector3();
    for (let vertex = 0; vertex < at.count; vertex++) {
      point.fromBufferAttribute(at, vertex).normalize();
      const bump = Math.sin(point.x * 3.1 + kind * 2) * Math.sin(point.y * 2.7 + 1.3 * kind) + Math.sin(point.z * 3.9 - kind) * Math.sin(point.x * 2.3 + point.y * 1.9) * 0.7 + Math.sin(point.x * 7.1 + point.z * 6.3 + kind) * 0.25;
      const cut = shape.facets ? Math.max(-0.12, Math.min(0.12, Math.sin(point.x * 5 + point.z * 4 + 1) * 0.2)) : 0;
      at.setXYZ(vertex, ...point.multiplyScalar(1 + bump * shape.lumps * 0.5 + cut).toArray());
    }
    if (shape.facets) geometry = geometry.toNonIndexed();
    geometry.computeVertexNormals();
    return geometry;
  });
}

/**
 * Stretches the underside of a stone shape (modelled around y = 0) down to `reach` below its centre, so a stone standing in deeper water still
 * rests on the bed instead of hanging above it.
 */
export function reachDown(geometry: THREE.BufferGeometry, reach: number, height: number): void {
  const at = geometry.getAttribute('position');
  if (reach <= height) return;
  for (let vertex = 0; vertex < at.count; vertex++) { const y = at.getY(vertex); if (y < 0) at.setY(vertex, y / height * reach); }
}
