import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { ForestWorld, groundHeight, habitatAt, meadows, worldLimit, streamCenter, streamHalfWidth, pathHalfWidth, streamRocks, streamFlow, thickenTreeBase } from './world';
import type { AnimalKind, AnimalInstance } from './wildlife';
import { TreeClimbSurface } from './tree-climbing';

beforeAll(async () => { await RAPIER.init(); });

function specimen(kind: AnimalKind): AnimalInstance {
  const mesh = new THREE.Group(); mesh.position.set(1, groundHeight(1, 26), 26);
  return { kind, mesh, mood: 'idle', direction: new THREE.Vector3(1, 0, 0), phase: 0, home: mesh.position.clone() };
}

describe('expanded woodland', () => {
  it('builds a climbing route on real wood triangles instead of a fixed line in the air', () => {
    const trunk = new THREE.CylinderGeometry(0.13, 0.3, 3, 12, 12).translate(0, 1.5, 0);
    const branch = new THREE.CylinderGeometry(0.055, 0.09, 1.2, 8, 8).rotateZ(-Math.PI / 2).translate(0.6, 2, 0);
    const surface = new TreeClimbSurface(trunk, branch), route = surface.routeTo(new THREE.Vector3(1.1, 2.055, 0));
    expect(route).not.toBeNull();
    expect(route!.points.length).toBeGreaterThan(5);
    expect(route!.branchIndex).toBeGreaterThan(1);
    for (const point of route!.points) expect(surface.closestPoint(point.position).position.distanceTo(point.position)).toBeLessThan(0.00001);
    expect(surface.closestPoint(new THREE.Vector3(0.8, 1, 0)).position.x).toBeLessThan(0.3);
  });
  it('keeps all ten squirrels on the actual tree mesh across scaled and rotated instances', async () => {
    const { NodeIO } = await import('@gltf-transform/core'), { ALL_EXTENSIONS } = await import('@gltf-transform/extensions');
    const document = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read('public/assets/tree_small_02/tree.glb');
    const parts = new Map<string, THREE.BufferGeometry>();
    for (const primitive of document.getRoot().listMeshes().flatMap(mesh => mesh.listPrimitives())) {
      const name = primitive.getMaterial()!.getName(); if (!name.includes('trunk') && !name.includes('branches')) continue;
      const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(primitive.getAttribute('POSITION')!.getArray()!, 3));
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(primitive.getAttribute('NORMAL')!.getArray()!, 3));
      geometry.setIndex(Array.from(primitive.getIndices()!.getArray()!));
      if (name.includes('trunk')) { thickenTreeBase(geometry); parts.set('trunk', geometry); } else parts.set('branches', geometry);
    }
    const branches = parts.get('branches')!;
    let perchPoint = new THREE.Vector3(), best = -Infinity;
    for (const [kind, geometry] of parts) {
      const positions = geometry.getAttribute('position'), normals = geometry.getAttribute('normal');
      for (let index = 0; index < positions.count; index++) {
      const point = new THREE.Vector3().fromBufferAttribute(positions, index), radius = Math.hypot(point.x, point.z);
      if (point.y < 1.5 || point.y > 3.1 || radius < 0.65 || radius > 1.5 || normals.getY(index) < 0.65) continue;
      const score = normals.getY(index) - Math.abs(point.y - 2.4) * 0.5 - Math.abs(radius - 0.95) * 0.4 + (kind === 'trunk' ? 0.6 : 0);
      if (score > best) { best = score; perchPoint = point.add(new THREE.Vector3(0, 0.01, 0)); }
      }
    }
    const surface = new TreeClimbSurface(parts.get('trunk')!, branches), route = surface.routeTo(perchPoint);
    expect(route).not.toBeNull();
    const support = surface.topPoint(route!.points[route!.points.length - 1].position);
    expect(support).not.toBeNull();
    perchPoint = support!.position.add(new THREE.Vector3(0, 0.012, 0));
    for (let index = 0; index < 10; index++) {
      const world = new ForestWorld(), trunk = new THREE.Vector3(6, groundHeight(6, 26), 26), scale = 1.4 + index * 0.11;
      const matrix = new THREE.Matrix4().compose(trunk, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), index * 0.67), new THREE.Vector3(scale, scale * 1.35, scale));
      const inverse = matrix.clone().invert(), perch = perchPoint.clone().applyMatrix4(matrix), squirrel = specimen('squirrel');
      world.perches.push({ trunk, position: perch, climb: { surface, route: route!, matrix, inverse } }); world.wildlife.push(squirrel);
      const calls: number[] = []; world.onAnimalCall = (_kind, _distance, repeats) => calls.push(repeats ?? 1);
      let climbed = false;
      for (let frame = 0; frame < 250; frame++) {
        world.update(0.08, new THREE.Vector3(0, 1.7, 26));
        if (squirrel.squirrel?.state === 'climbing') {
          climbed = true;
          const bark = surface.closestPoint(squirrel.mesh.position.clone().applyMatrix4(inverse), matrix).position.applyMatrix4(matrix);
          expect(squirrel.mesh.position.distanceTo(bark)).toBeLessThan(0.24);
        }
      }
      expect(climbed).toBe(true); expect(squirrel.squirrel?.state).toBe('perched'); expect(calls).toEqual([2]); world.physics.free();
    }
  }, 30000);
  it('identifies only the visible animal under the centre finder and rejects targets behind trees', () => {
    const world = new ForestWorld(), camera = new THREE.PerspectiveCamera(66, 1, 0.02, 100);
    camera.position.set(0, 2, 26); camera.lookAt(0, 2, 16); camera.updateMatrixWorld();
    const animal = specimen('hare');
    animal.mesh.add(new THREE.Mesh(new THREE.SphereGeometry(0.35), new THREE.MeshBasicMaterial()));
    animal.mesh.position.set(0, 2, 20); animal.mesh.updateMatrixWorld(true); world.wildlife.push(animal);
    expect(world.identifyAnimal(camera)?.kind).toBe('hare');
    animal.mesh.visible = false; expect(world.identifyAnimal(camera)).toBeNull();
    animal.mesh.visible = true; animal.mesh.position.x = 2; animal.mesh.updateMatrixWorld(true);
    expect(world.identifyAnimal(camera)).toBeNull();
    animal.mesh.position.x = 0; animal.mesh.updateMatrixWorld(true);
    const trunk = new THREE.Mesh(new THREE.BoxGeometry(1, 4, 1), new THREE.MeshBasicMaterial());
    trunk.position.set(0, 2, 23); trunk.updateMatrixWorld(true); world.obstacles.push(trunk);
    expect(world.identifyAnimal(camera)).toBeNull(); world.physics.free();
  });
  it('hides animal markers behind tree obstacles and terrain instead of drawing them through the forest', () => {
    const world = new ForestWorld(), eye = new THREE.Vector3(0, 2, 26), target = new THREE.Vector3(0, 2, 16);
    expect(world.hasClearView(eye, target)).toBe(true);
    const trunk = new THREE.Mesh(new THREE.BoxGeometry(1, 4, 1), new THREE.MeshBasicMaterial());
    trunk.position.set(0, 2, 21); trunk.updateMatrixWorld(true); world.obstacles.push(trunk);
    expect(world.hasClearView(eye, target)).toBe(false);
    world.obstacles.length = 0;
    expect(world.hasClearView(eye, new THREE.Vector3(0, groundHeight(0, 16) - 1, 16))).toBe(false);
    world.physics.free();
  });
  it('undisturbed ground animals wander around instead of waiting where they spawned, and stop wandering once startled', () => {
    const world = new ForestWorld(), far = new THREE.Vector3(0, 1.7, -100);
    const animals = (['hare', 'red-deer', 'roe-deer', 'wild-boar', 'rodent'] as const).map((kind, index) => {
      const animal = specimen(kind); animal.mesh.position.set(-40 + index * 6, groundHeight(-40 + index * 6, 60), 60); animal.home.copy(animal.mesh.position);
      world.wildlife.push(animal); return animal;
    });
    const start = animals.map(animal => animal.mesh.position.clone());
    for (let frame = 0; frame < 60 * 90; frame++) world.update(1 / 60, far);
    animals.forEach((animal, index) => {
      expect(animal.mood).toBe('idle');
      expect(animal.mesh.position.distanceTo(start[index])).toBeGreaterThan(0.5);
      expect(animal.mesh.position.distanceTo(start[index])).toBeLessThan(14);
    });
    world.update(1 / 60, new THREE.Vector3(animals[1].mesh.position.x, 1.7, animals[1].mesh.position.z - 5));
    expect(animals[1].mood).not.toBe('idle'); expect(animals[1].wander).toBeUndefined();
    world.physics.free();
  });
  it('awards five points per individual on escape, never duplicates, and clears discoveries on a new walk', () => {
    const world = new ForestWorld(), hare = specimen('hare'), second = specimen('hare');
    const camera = new THREE.Vector3(0, 1.7, 26); world.wildlife.push(hare, second);
    world.update(0, camera); expect(world.discoveries.score).toBe(0);
    world.update(0.1, camera); expect(world.discoveries.score).toBe(0);
    for (let frame = 0; frame < 300; frame++) world.update(1 / 60, camera);
    expect(world.discoveries.score).toBe(10); expect(world.discoveries.counts.get('hare')).toBe(2);
    expect(hare.mesh.userData.discovered).toBe(true);
    hare.mesh.position.set(1, groundHeight(1, 26), 26); hare.mood = 'idle';
    for (let frame = 0; frame < 300; frame++) world.update(1 / 60, camera);
    expect(world.discoveries.score).toBe(10);
    world.resetWildlife(); expect(world.discoveries.score).toBe(0); expect(world.discoveries.counts.size).toBe(0);
    expect(hare.mesh.userData.discovered).toBeUndefined(); world.physics.free();
  });
  it('preserves a full base cross-section in the actual optimized tree asset', async () => {
    const { NodeIO } = await import('@gltf-transform/core');
    const { ALL_EXTENSIONS } = await import('@gltf-transform/extensions');
    const document = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read('public/assets/tree_small_02/tree.glb');
    const trunk = document.getRoot().listMeshes().flatMap(mesh => mesh.listPrimitives()).find(primitive => primitive.getMaterial()?.getName().includes('trunk'))!;
    const attribute = trunk.getAttribute('POSITION')!;
    const points = Array.from({ length: attribute.getCount() }, (_, index) => attribute.getElement(index, [0, 0, 0]));
    const bottom = Math.min(...points.map(point => point[1]));
    const base = points.filter(point => point[1] < bottom + 0.12);
    expect(base.length).toBeGreaterThan(12);
    expect(Math.max(...base.map(point => point[0])) - Math.min(...base.map(point => point[0]))).toBeGreaterThan(0.12);
    expect(Math.max(...base.map(point => point[2])) - Math.min(...base.map(point => point[2]))).toBeGreaterThan(0.12);
  });
  it('widens thin trunk bases without changing upper trunks or their vertex count', () => {
    const trunk = new THREE.CylinderGeometry(0.09, 0.02, 3, 12, 12).translate(0, 1.5, 0);
    const original = trunk.getAttribute('position').array.slice(); thickenTreeBase(trunk);
    const positions = trunk.getAttribute('position'); let bottomRadius = 0;
    for (let index = 0; index < positions.count; index++) {
      if (positions.getY(index) < 0.01) bottomRadius = Math.max(bottomRadius, Math.hypot(positions.getX(index), positions.getZ(index)));
      if (positions.getY(index) > 0.7) { expect(positions.getX(index)).toBe(original[index * 3]); expect(positions.getZ(index)).toBe(original[index * 3 + 2]); }
    }
    expect(bottomRadius).toBeGreaterThan(0.13); expect(positions.array.length).toBe(original.length);
  });
  it('squirrels retreat to a tree, climb and perch looking at the player with exactly two calls', () => {
    const world = new ForestWorld(), squirrel = specimen('squirrel'), camera = new THREE.Vector3(0, 1.7, 26);
    const trunk = new THREE.Vector3(5, groundHeight(5, 26), 26);
    const wood = new THREE.CylinderGeometry(0.13, 0.3, 3, 12, 12).translate(0, 1.5, 0), branch = new THREE.CylinderGeometry(0.055, 0.09, 1.2, 8, 8).rotateZ(-Math.PI / 2).translate(0.6, 2, 0);
    const surface = new TreeClimbSurface(wood, branch), route = surface.routeTo(new THREE.Vector3(1.1, 2.055, 0))!, matrix = new THREE.Matrix4().makeTranslation(trunk.x, trunk.y, trunk.z);
    const perch = route.points[route.points.length - 1].position.clone().applyMatrix4(matrix).add(new THREE.Vector3(0, 0.012, 0));
    world.perches.push({ trunk, position: perch, climb: { surface, route, matrix, inverse: matrix.clone().invert() } }); world.wildlife.push(squirrel);
    const calls: string[] = []; const events: string[] = [];
    world.onAnimalCall = (kind, _distance, repeats = 1) => {
      events.push(squirrel.squirrel?.state ?? 'ground');
      for (let call = 0; call < repeats; call++) calls.push(kind);
    };
    world.update(0.1, camera); expect(squirrel.squirrel?.state).toBe('running'); expect(world.discoveries.score).toBe(5);
    let climbed = false;
    for (let frame = 0; frame < 900; frame++) {
      world.update(1 / 60, camera);
      if (squirrel.squirrel?.state === 'climbing') {
        climbed = true;
        expect(new THREE.Vector3(0, 1, 0).applyQuaternion(squirrel.mesh.quaternion).y).toBeGreaterThan(0.7);
        const contact = surface.closestPoint(squirrel.mesh.position.clone().applyMatrix4(matrix.clone().invert()));
        const clearance = squirrel.mesh.position.distanceTo(contact.position.applyMatrix4(matrix));
        expect(clearance).toBeLessThanOrEqual(0.225);
        expect(clearance).toBeGreaterThan(0.09);
      }
    }
    expect(climbed).toBe(true); expect(squirrel.squirrel?.state).toBe('perched');
    expect(squirrel.mesh.position.distanceTo(perch)).toBeLessThan(0.02);
    expect(calls).toEqual(['squirrel', 'squirrel']); expect(events).toEqual(['perched']); expect(world.disturbances).toBe(1);
    expect(squirrel.mesh.rotation.y).toBeCloseTo(Math.atan2(camera.x - perch.x, camera.z - perch.z));
    world.resetWildlife(); expect(squirrel.squirrel).toBeUndefined(); world.physics.free();
  });
  it('birds perch above ground, fly to a safer tree when approached and sing every five seconds', () => {
    const world = new ForestWorld(), bird = specimen('robin'); bird.mesh.position.y = 4; bird.nextSongAt = 5;
    world.perches.push({ trunk: new THREE.Vector3(30, 0, 0), position: new THREE.Vector3(31, 4, 0) });
    world.wildlife.push(bird); const calls: string[] = []; world.onAnimalCall = kind => calls.push(kind);
    const far = new THREE.Vector3(1, 1.7, 40);
    for (let frame = 0; frame < 601; frame++) world.update(1 / 60, far);
    expect(calls).toEqual(['robin', 'robin']); expect(bird.mesh.position.y).toBe(4); expect(world.discoveries.score).toBe(0);
    world.update(1 / 60, new THREE.Vector3(1, 1.7, 26)); expect(bird.flight).toBeDefined();
    expect(world.discoveries.score).toBe(5);
    for (let frame = 0; frame < 600; frame++) world.update(1 / 60, new THREE.Vector3(1, 1.7, 26));
    expect(bird.flight).toBeUndefined(); expect(bird.mesh.position.distanceTo(world.perches[0].position)).toBeLessThan(0.01);
    world.physics.free();
  });
  for (const kind of ['bear', 'wolf'] as const) {
    it(`${kind} calls three times before ending the walk, only after the last call finishes`, () => {
      const world = new ForestWorld(), animal = specimen(kind), camera = new THREE.Vector3(0, 1.7, 26);
      const calls: number[] = [];
      let elapsed = 0;
      world.wildlife.push(animal);
      world.onAnimalCall = () => calls.push(elapsed);
      for (let frame = 0; frame < 400; frame++) { world.update(1 / 60, camera); elapsed += 1 / 60; }
      expect(calls).toHaveLength(3);
      expect(calls[1] - calls[0]).toBeCloseTo(2.35, 1);
      expect(calls[2] - calls[1]).toBeCloseTo(2.35, 1);
      expect(world.encounter).toBeNull();
      world.update(0, camera);
      expect(world.encounter).toBeNull();
      for (let frame = 0; frame < 5; frame++) world.update(1 / 60, camera);
      expect(world.encounter).toBe(kind);
      expect(calls).toHaveLength(3);
      expect(world.disturbances).toBe(0);
      expect(world.discoveries.score).toBe(5);
      world.physics.free();
    });
  }
  it('does not consume warning calls during setup and paused rendering', () => {
    const world = new ForestWorld(), animal = specimen('hare');
    const calls: string[] = [];
    world.wildlife.push(animal);
    world.onAnimalCall = kind => calls.push(kind);
    world.update(0, new THREE.Vector3(0, 1.7, 26));
    expect(animal.warning).toBeUndefined();
    expect(calls).toHaveLength(0);
    world.update(1 / 60, new THREE.Vector3(0, 1.7, 26));
    expect(calls).toEqual(['hare']);
    world.physics.free();
  });
  for (const kind of ['hare', 'red-deer', 'roe-deer', 'wild-boar', 'rodent'] as const) {
    it(`${kind} really waits for two calls then follows a curved escape in the world update`, () => {
      const world = new ForestWorld(), animal = specimen(kind), camera = new THREE.Vector3(0, 1.7, 26);
      world.wildlife.push(animal);
      const calls: number[] = [];
      let elapsed = 0;
      world.onAnimalCall = () => calls.push(elapsed);
      for (let frame = 0; frame < 260; frame++) { world.update(1 / 60, camera); elapsed += 1 / 60; }
      expect(calls).toHaveLength(2);
      expect(calls[1] - calls[0]).toBeCloseTo(2.35, 1);
      expect(animal.mesh.position.x).toBe(1);
      expect(animal.mesh.position.z).toBe(26);
      for (let frame = 0; frame < 120; frame++) world.update(1 / 60, camera);
      expect(animal.mesh.position.x).toBeGreaterThan(2);
      expect(Math.abs(animal.mesh.position.z - 26)).toBeGreaterThan(0.1);
      expect(world.disturbances).toBe(1);
      expect(calls).toHaveLength(2);
      world.physics.free();
    });
  }
  it('counts both silent slug types at close range once without making them flee', () => {
    const world = new ForestWorld(), dark = specimen('slug'), orange = specimen('orange-slug');
    world.wildlife.push(dark, orange);
    world.update(0.1, new THREE.Vector3(0, 1.7, 30)); expect(world.discoveries.score).toBe(0);
    const camera = new THREE.Vector3(0, 1.7, 26);
    for (let frame = 0; frame < 60; frame++) world.update(1 / 60, camera);
    expect(world.discoveries.score).toBe(10); expect(world.discoveries.counts.get('slug')).toBe(1); expect(world.discoveries.counts.get('orange-slug')).toBe(1);
    expect(dark.mood).toBe('idle'); expect(orange.mood).toBe('idle'); world.physics.free();
  });
  it('changes every animal location on new walks and clears warning state', () => {
    const world = new ForestWorld();
    for (const kind of ['rodent', 'slug', 'hare', 'red-deer', 'roe-deer', 'wild-boar', 'wolf', 'bear', 'wolf', 'bear'] as const) world.wildlife.push(specimen(kind));
    world.resetWildlife();
    const first = world.wildlife.map(animal => animal.mesh.position.clone());
    world.wildlife[0].warning = { elapsed: 1, calls: 1 };
    world.resetWildlife();
    world.wildlife.forEach((animal, index) => {
      expect(animal.mesh.position.distanceTo(first[index])).toBeGreaterThan(0.01);
      expect(Math.abs(animal.mesh.position.x)).toBeLessThan(worldLimit);
      expect(Math.abs(animal.mesh.position.z)).toBeLessThan(worldLimit);
      expect(animal.warning).toBeUndefined();
    });
    expect(world.disturbances).toBe(0);
    world.physics.free();
  });
  it('deflects water around both sides of stream stones', () => {
    const rock = streamRocks[10];
    const right = streamFlow(rock.x + rock.radius, rock.z - rock.radius);
    const left = streamFlow(rock.x - rock.radius, rock.z - rock.radius);
    expect(right.x).toBeGreaterThan(0.1); expect(left.x).toBeLessThan(-0.1);
    expect(right.y).toBeGreaterThan(0); expect(left.y).toBeGreaterThan(0);
    expect(streamFlow(rock.x, rock.z - rock.radius * 1.05).y).toBeLessThan(0.4);
  });
  it('varies both banks independently while keeping paths and stream narrow enough to cross', () => {
    const widths = Array.from({ length: 60 }, (_, index) => streamHalfWidth(index - 30));
    expect(Math.max(...widths) - Math.min(...widths)).toBeGreaterThan(0.25);
    for (let index = 0; index < 60; index++) {
      expect(streamHalfWidth(index)).toBeGreaterThan(0.3);
      expect(streamHalfWidth(index)).toBeLessThan(1.2);
      expect(pathHalfWidth(index / 60)).toBeGreaterThan(0.5);
      expect(pathHalfWidth(index / 60)).toBeLessThan(1.2);
    }
    expect(streamHalfWidth(15, -1)).not.toBe(streamHalfWidth(15, 1));
    expect(pathHalfWidth(0.4, -1)).not.toBe(pathHalfWidth(0.4, 1));
  });
  it('has pronounced meanders and visibly different narrow and wide stretches', () => {
    const centers = Array.from({ length: 184 }, (_, index) => streamCenter(index - 92));
    const widths = Array.from({ length: 184 }, (_, index) => streamHalfWidth(index - 92, -1) + streamHalfWidth(index - 92, 1));
    expect(Math.max(...centers) - Math.min(...centers)).toBeGreaterThan(28);
    expect(Math.max(...widths) - Math.min(...widths)).toBeGreaterThan(0.8);
    expect(Math.max(...widths)).toBeLessThan(2.4);
  });
  it('has a 216-metre-wide playable area', () => {
    expect(worldLimit * 2).toBe(216);
  });
  it('contains tree-free meadows and dense, sparse and ordinary woodland', () => {
    for (const area of meadows) expect(habitatAt(area.x, area.z)).toBe('meadow');
    expect(habitatAt(-18, 8)).toBe('dense');
    const habitats = new Set<string>();
    for (let x = -100; x <= 100; x += 10) for (let z = -100; z <= 100; z += 10) habitats.add(habitatAt(x, z));
    expect([...habitats].sort()).toEqual(['dense', 'meadow', 'sparse', 'woodland']);
  });
  it('has walkable hills and hollows instead of a flat plane', () => {
    const heights: number[] = [];
    for (let x = -108; x <= 108; x += 3) for (let z = -108; z <= 108; z += 3) {
      const height = groundHeight(x, z);
      expect(Number.isFinite(height)).toBe(true);
      expect(Math.abs(height - groundHeight(x + 0.5, z))).toBeLessThan(0.5);
      expect(Math.abs(height - groundHeight(x, z + 0.5))).toBeLessThan(0.5);
      heights.push(height);
    }
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(7);
  });
});