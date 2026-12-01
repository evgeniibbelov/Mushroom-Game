import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

export interface BarkPoint {
  position: THREE.Vector3;
  normal: THREE.Vector3;
}

export interface BarkRoute {
  points: BarkPoint[];
  branchIndex: number;
}

export class TreeClimbSurface {
  readonly geometry: THREE.BufferGeometry;
  private readonly positions: THREE.Vector3[] = [];
  private readonly normals: THREE.Vector3[] = [];
  private readonly edges: Map<number, number>[] = [];
  private readonly trunkVertices = new Set<string>();
  private readonly triangle = new THREE.Triangle();
  private readonly indices: THREE.BufferAttribute;
  private readonly rayMesh: THREE.Mesh;

  constructor(trunk: THREE.BufferGeometry, branches: THREE.BufferGeometry) {
    const key = (point: THREE.Vector3) => `${Math.round(point.x * 10000)},${Math.round(point.y * 10000)},${Math.round(point.z * 10000)}`;
    const parts = [trunk, branches].map((source, part) => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', source.getAttribute('position').clone());
      geometry.setIndex(source.index ? source.index.clone() : Array.from({ length: source.getAttribute('position').count }, (_, index) => index));
      if (part === 0) for (let index = 0; index < geometry.getAttribute('position').count; index++) this.trunkVertices.add(key(new THREE.Vector3().fromBufferAttribute(geometry.getAttribute('position'), index)));
      return geometry;
    });
    const merged = mergeGeometries(parts)!;
    this.geometry = mergeVertices(merged, 0.0001);
    merged.dispose(); parts.forEach(part => part.dispose());
    this.geometry.computeVertexNormals(); this.geometry.computeBoundingBox();
    this.rayMesh = new THREE.Mesh(this.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); this.rayMesh.updateMatrixWorld(true);
    this.indices = this.geometry.index!;
    const positions = this.geometry.getAttribute('position'), normals = this.geometry.getAttribute('normal');
    for (let index = 0; index < positions.count; index++) {
      this.positions.push(new THREE.Vector3().fromBufferAttribute(positions, index));
      this.normals.push(new THREE.Vector3().fromBufferAttribute(normals, index).normalize());
      this.edges.push(new Map());
    }
    const parents = this.positions.map((_, index) => index);
    const root = (index: number): number => { while (parents[index] !== index) { parents[index] = parents[parents[index]]; index = parents[index]; } return index; };
    const connect = (first: number, second: number, penalty = 1) => {
      const length = this.positions[first].distanceTo(this.positions[second]) * penalty;
      this.edges[first].set(second, length); this.edges[second].set(first, length);
      parents[root(second)] = root(first);
    };
    for (let index = 0; index < this.indices.count; index += 3) {
      const first = this.indices.getX(index), second = this.indices.getX(index + 1), third = this.indices.getX(index + 2);
      connect(first, second); connect(second, third); connect(third, first);
    }
    const cells = new Map<string, number[]>(), bridges: { first: number; second: number; distance: number }[] = [];
    const cellSize = 0.14;
    this.positions.forEach((point, index) => {
      const cell = [Math.floor(point.x / cellSize), Math.floor(point.y / cellSize), Math.floor(point.z / cellSize)];
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
        for (const other of cells.get(`${cell[0] + dx},${cell[1] + dy},${cell[2] + dz}`) ?? []) {
          if (root(index) === root(other)) continue;
          const distance = point.distanceTo(this.positions[other]);
          if (distance < cellSize) bridges.push({ first: index, second: other, distance });
        }
      }
      const cellKey = cell.join(','); if (!cells.has(cellKey)) cells.set(cellKey, []); cells.get(cellKey)!.push(index);
    });
    bridges.sort((first, second) => first.distance - second.distance);
    for (const bridge of bridges) if (root(bridge.first) !== root(bridge.second)) connect(bridge.first, bridge.second, 2);
  }

  closestPoint(point: THREE.Vector3, matrix?: THREE.Matrix4): BarkPoint {
    const candidate = new THREE.Vector3(), closest = new THREE.Vector3(), normal = new THREE.Vector3();
    const query = matrix ? point.clone().applyMatrix4(matrix) : point;
    const first = new THREE.Vector3(), second = new THREE.Vector3(), third = new THREE.Vector3();
    let best = Infinity;
    for (let index = 0; index < this.indices.count; index += 3) {
      first.copy(this.positions[this.indices.getX(index)]); second.copy(this.positions[this.indices.getX(index + 1)]); third.copy(this.positions[this.indices.getX(index + 2)]);
      if (matrix) { first.applyMatrix4(matrix); second.applyMatrix4(matrix); third.applyMatrix4(matrix); }
      this.triangle.set(first, second, third);
      this.triangle.closestPointToPoint(query, candidate);
      const distance = candidate.distanceToSquared(query);
      if (distance < best) { best = distance; closest.copy(candidate); this.triangle.getNormal(normal); }
    }
    if (matrix) {
      const inverse = matrix.clone().invert(); closest.applyMatrix4(inverse); normal.applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(inverse)).normalize();
    }
    return { position: closest, normal };
  }

  topPoint(point: THREE.Vector3): BarkPoint | null {
    const ray = new THREE.Raycaster(point.clone().add(new THREE.Vector3(0, 0.45, 0)), new THREE.Vector3(0, -1, 0), 0, 0.9);
    const hits = ray.intersectObject(this.rayMesh, false).filter(hit => hit.face && hit.face.normal.y > 0.2);
    hits.sort((first, second) => Math.abs(first.point.y - point.y) - Math.abs(second.point.y - point.y));
    return hits.length ? { position: hits[0].point.clone(), normal: hits[0].face!.normal.clone() } : null;
  }

  routeTo(branch: THREE.Vector3): BarkRoute | null {
    const bottom = this.geometry.boundingBox!.min.y;
    const base = this.positions.filter(point => point.y < bottom + 0.15);
    const center = base.reduce((sum, point) => sum.add(point), new THREE.Vector3()).divideScalar(base.length);
    const outward = branch.clone().sub(center).setY(0).normalize();
    const startPoint = center.clone().addScaledVector(outward, 0.15); startPoint.y = bottom + 0.12;
    const nearest = (point: THREE.Vector3) => this.positions.reduce((best, candidate, index) => candidate.distanceToSquared(point) < this.positions[best].distanceToSquared(point) ? index : best, 0);
    const start = nearest(startPoint); let end = nearest(branch);
    const distances = new Float64Array(this.positions.length).fill(Infinity), previous = new Int32Array(this.positions.length).fill(-1), visited = new Uint8Array(this.positions.length);
    distances[start] = 0;
    for (let iteration = 0; iteration < this.positions.length; iteration++) {
      let current = -1;
      for (let index = 0; index < distances.length; index++) if (!visited[index] && (current === -1 || distances[index] < distances[current])) current = index;
      if (current === -1 || !Number.isFinite(distances[current])) break;
      if (current === end) break;
      visited[current] = 1;
      for (const [next, length] of this.edges[current]) {
        const cost = length + Math.max(0, this.positions[current].y - this.positions[next].y) * 2;
        if (distances[current] + cost < distances[next]) { distances[next] = distances[current] + cost; previous[next] = current; }
      }
    }
    if (!Number.isFinite(distances[end])) {
      let best = Infinity, reachable = -1;
      this.positions.forEach((point, index) => {
        if (!Number.isFinite(distances[index]) || this.normals[index].y < 0.3 || point.y < bottom + 0.8 || Math.hypot(point.x - center.x, point.z - center.z) < 0.25) return;
        const score = point.distanceToSquared(branch) - this.normals[index].y * 0.05;
        if (score < best) { best = score; reachable = index; }
      });
      if (reachable === -1) return null;
      end = reachable;
    }
    const path: number[] = [];
    for (let index = end; index !== -1; index = previous[index]) { path.push(index); if (index === start) break; }
    if (path[path.length - 1] !== start) return null;
    path.reverse();
    const isTrunk = (index: number) => {
      const point = this.positions[index];
      return this.trunkVertices.has(`${Math.round(point.x * 10000)},${Math.round(point.y * 10000)},${Math.round(point.z * 10000)}`);
    };
    let branchIndex = path.findIndex((index, offset) => {
      if (offset <= 1 || this.positions[index].y < bottom + 0.8 || Math.hypot(this.positions[index].x - center.x, this.positions[index].z - center.z) < 0.25) return false;
      const direction = this.positions[index].clone().sub(this.positions[path[offset - 1]]);
      return Math.hypot(direction.x, direction.z) > Math.abs(direction.y) * 0.8 || (!isTrunk(index) && this.normals[index].y > 0.5);
    });
    if (branchIndex < 0) branchIndex = Math.max(1, path.length - 2);
    return { points: path.map(index => ({ position: this.positions[index].clone(), normal: this.normals[index].clone() })), branchIndex };
  }
}