import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BeeTree } from './beetree';

function lcg(seed: number) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const ground = (x: number, z: number) => Math.sin(x * 0.2) * 0.1 + Math.cos(z * 0.2) * 0.1;
const site = { x: 0, y: 0, z: 0, facing: Math.PI / 2, height: 12, hollow: 7, trunkRadius: 0.85 };
const field = { ground, flower: (random: () => number) => ({ x: (random() - 0.5) * 80, z: 15 + random() * 40 }) };

describe('bee tree', () => {
  it('sends bees out, brings them home and keeps them moving', () => {
    const tree = new BeeTree(new THREE.Scene(), site, field, lcg(4));
    const viewer = new THREE.Vector3(0, 6, 25);
    const seen = new Set<string>(), pollen = { count: 0 };
    let farthest = 0;
    for (let step = 0; step < 20 * 120; step++) {
      tree.update(0.05, viewer);
      if (step % 10) continue;
      const bees = (tree as unknown as { bees: { phase: string; pollen: number; position: THREE.Vector3 }[] }).bees;
      for (const bee of bees) { seen.add(bee.phase); if (bee.phase === 'back' && bee.pollen) pollen.count++; if (bee.phase !== 'inside') farthest = Math.max(farthest, bee.position.distanceTo(new THREE.Vector3(0, 7, 0))); }
      expect(bees.every(bee => Number.isFinite(bee.position.x + bee.position.y + bee.position.z))).toBe(true);
    }
    for (const phase of ['out', 'forage', 'back', 'enter', 'inside', 'fan', 'guard', 'crawl']) expect(seen.has(phase), phase).toBe(true);
    expect(pollen.count).toBeGreaterThan(0);
    expect(farthest).toBeGreaterThan(14);
    expect(tree.body.count).toBeGreaterThan(40);
    tree.update(0.05, new THREE.Vector3(400, 1.6, 400));
    expect(tree.body.count).toBe(0);
  });
});

describe('bee tree with a model crown', () => {
  it('grows a connected crown of tapering wood and leaf tufts', () => {
    const leaves = new THREE.PlaneGeometry(0.3, 0.3).toNonIndexed(), pieces: THREE.BufferGeometry[] = [];
    const rand = lcg(9);
    for (let i = 0; i < 600; i++) { const g = leaves.clone(); g.translate(rand() * 8 - 4, 6 + rand() * 9, rand() * 8 - 4); pieces.push(g); }
    const geometry = pieces.reduce((all, g) => { const merged = new THREE.BufferGeometry(); for (const name of ['position', 'normal', 'uv']) { const a = all.getAttribute(name), b = g.getAttribute(name); merged.setAttribute(name, new THREE.BufferAttribute(new Float32Array([...a.array, ...b.array]), a.itemSize)); } return merged; });
    const tree = new BeeTree(new THREE.Scene(), site, field, lcg(4), [{ geometry, material: new THREE.MeshStandardMaterial({ name: 'leaf' }) }]);
    let meshes = 0, triangles = 0;
    tree.group.traverse(o => { if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh)) { meshes++; const p = o.geometry.getAttribute('position'); expect(Number.isNaN(p.getX(0) + p.getY(0))).toBe(false); triangles += (o.geometry.index?.count ?? p.count) / 3; } });
    expect(meshes).toBeGreaterThan(3);
    expect(triangles).toBeGreaterThan(2000);
  });
});
