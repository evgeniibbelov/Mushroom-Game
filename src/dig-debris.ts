import * as THREE from 'three';

interface Piece { mesh: THREE.Mesh; velocity: THREE.Vector3; spin: THREE.Vector3; life: number }
interface Scar { mesh: THREE.Mesh; mounds: THREE.Mesh[]; age: number }

/** Rooted ground stays torn for a long time (boar rooting is a lasting scar), and many strokes overlap into a ploughed-looking patch. */
const scarLife = 200, heapCount = 6;
const up = new THREE.Vector3(0, 1, 0);

/** Soil clods and leaves thrown up when a boar digs, and the dark scrapes it leaves on the ground. */
export class DigDebris {
  readonly group = new THREE.Group();
  private readonly pieces: Piece[] = [];
  private readonly scars: Scar[] = [];
  private nextPiece = 0;
  private nextScar = 0;

  private readonly ground: (x: number, z: number) => number;

  constructor(ground: (x: number, z: number) => number, pieceCount = 48, scarCount = 36) {
    this.ground = ground;
    this.group.name = 'dig-debris';
    const soil = new THREE.MeshStandardMaterial({ color: '#3f2d1d', roughness: 1 }), leaf = new THREE.MeshStandardMaterial({ color: '#8c6a2b', roughness: 1, side: THREE.DoubleSide });
    const clod = new THREE.IcosahedronGeometry(0.035, 0), flake = new THREE.PlaneGeometry(0.1, 0.07);
    for (let index = 0; index < pieceCount; index++) {
      const mesh = new THREE.Mesh(index % 3 === 0 ? clod : flake, index % 3 === 0 ? soil : leaf);
      mesh.visible = false; mesh.castShadow = false; this.group.add(mesh);
      this.pieces.push({ mesh, velocity: new THREE.Vector3(), spin: new THREE.Vector3(), life: 0 });
    }
    // A rooted patch is not a clean disc: torn, lumpy turf with a dark churned middle, a soft ragged rim, and heaps of spoil thrown to the sides.
    const scarMaterial = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const moundMaterial = new THREE.MeshStandardMaterial({ color: '#3a2819', roughness: 1, flatShading: true });
    // Sod the snout has flipped over: grass and roots on top, still green-brown, lying in torn strips beside the bare earth.
    const turfMaterial = new THREE.MeshStandardMaterial({ color: '#4f5326', roughness: 1, flatShading: true });
    const patches = Array.from({ length: 6 }, (_, variant) => scarGeometry(variant + 1)), heaps = Array.from({ length: 4 }, (_, variant) => moundGeometry(variant + 11));
    for (let index = 0; index < scarCount; index++) {
      const mesh = new THREE.Mesh(patches[index % patches.length], scarMaterial.clone());
      mesh.visible = false; this.group.add(mesh);
      const mounds = Array.from({ length: heapCount }, (_, k) => { const heap = new THREE.Mesh(heaps[(index + k) % heaps.length], k >= 4 ? turfMaterial : moundMaterial); heap.visible = false; heap.castShadow = false; this.group.add(heap); return heap; });
      this.scars.push({ mesh, mounds, age: scarLife });
    }
  }

  /** Throws a spray of soil and leaves from `point`, mostly backwards over the animal heading `yaw`, and leaves a scrape. */
  burst(point: THREE.Vector3, yaw: number, random: () => number, power = 1): void {
    const y = this.ground(point.x, point.z);
    for (let count = 0; count < 7 * power; count++) {
      const piece = this.pieces[this.nextPiece++ % this.pieces.length], spread = (random() - 0.5) * 1.6, heading = yaw + Math.PI + spread, speed = 1.1 + random() * 1.6;
      piece.mesh.position.set(point.x + (random() - 0.5) * 0.25, y + 0.05, point.z + (random() - 0.5) * 0.25);
      piece.velocity.set(Math.sin(heading) * speed, 1.6 + random() * 1.8, Math.cos(heading) * speed);
      piece.spin.set(random() * 12, random() * 12, random() * 12);
      piece.life = 0.9 + random() * 0.5; piece.mesh.visible = true; piece.mesh.scale.setScalar(0.7 + random() * 0.8);
    }
    const scar = this.scars[this.nextScar++ % this.scars.length], angle = yaw + (random() - 0.5) * 0.9, shift = (random() - 0.5) * 0.5;
    // Each stroke lands a little to one side of the last, so strokes overlap into a wide churned patch.
    point = point.clone().add(new THREE.Vector3(Math.cos(yaw) * shift, 0, -Math.sin(yaw) * shift));
    scar.mesh.position.set(point.x, this.ground(point.x, point.z) + 0.02, point.z);
    // Laid along the ground's slope, not level, so its downhill edge does not hang in the air nor its uphill edge sink into the soil.
    const step = 0.4, normal = new THREE.Vector3(this.ground(point.x - step, point.z) - this.ground(point.x + step, point.z), 2 * step, this.ground(point.x, point.z - step) - this.ground(point.x, point.z + step)).normalize();
    scar.mesh.quaternion.setFromUnitVectors(up, normal).multiply(new THREE.Quaternion().setFromAxisAngle(up, angle));
    // Longer across the heading than along it: the tusks sweep side to side.
    scar.mesh.scale.set(0.9 + random() * 0.7, 1, 0.55 + random() * 0.45);
    scar.age = 0; scar.mesh.visible = true;
    scar.mounds.forEach((heap, k) => {
      const side = k % 2 ? 1 : -1, back = 0.1 + random() * 0.4, out = (0.25 + random() * 0.35) * (k < 2 ? 1 : 1.5);
      const x = point.x + Math.cos(angle) * side * out - Math.sin(angle) * back * (k < 2 ? 1 : -1), z = point.z - Math.sin(angle) * side * out - Math.cos(angle) * back * (k < 2 ? 1 : -1);
      heap.position.set(x, this.ground(x, z) + 0.005, z); heap.rotation.y = random() * Math.PI * 2;
      if (k >= 4) heap.scale.set(1.1 + random() * 1.0, 0.35 + random() * 0.25, 0.8 + random() * 0.6); else heap.scale.set(0.8 + random() * 0.9, 0.7 + random() * 0.7, 0.8 + random() * 0.9); heap.userData.size = heap.scale.clone(); heap.visible = true;
    });
  }

  update(delta: number): void {
    for (const piece of this.pieces) {
      if (!piece.mesh.visible) continue;
      piece.life -= delta;
      const position = piece.mesh.position;
      piece.velocity.y -= 9.8 * delta; position.addScaledVector(piece.velocity, delta);
      piece.mesh.rotation.x += piece.spin.x * delta; piece.mesh.rotation.y += piece.spin.y * delta; piece.mesh.rotation.z += piece.spin.z * delta;
      const floor = this.ground(position.x, position.z) + 0.02;
      if (position.y < floor) { position.y = floor; piece.velocity.set(0, 0, 0); piece.spin.set(0, 0, 0); }
      if (piece.life <= 0) piece.mesh.visible = false;
    }
    for (const scar of this.scars) {
      if (!scar.mesh.visible) continue;
      scar.age += delta;
      if (scar.age >= scarLife) { scar.mesh.visible = false; scar.mounds.forEach(heap => { heap.visible = false; }); continue; }
      const fade = 1 - THREE.MathUtils.smoothstep(scar.age, scarLife * 0.5, scarLife);
      (scar.mesh.material as THREE.MeshStandardMaterial).opacity = 0.92 * fade;
      // Heaps settle and crumble back into the ground as the scrape fades.
      scar.mounds.forEach(heap => { const size = heap.userData.size as THREE.Vector3 | undefined; if (size) heap.scale.set(size.x, size.y * (0.35 + 0.65 * fade), size.z); });
    }
  }
}

/** Deterministic pseudo-random so every patch variant is the same each run. */
function seeded(seed: number): () => number { let state = seed * 9301 + 49297; return () => { state = (state * 9301 + 49297) % 233280; return state / 233280; }; }

/** A ragged, lumpy patch of turned earth: dark churned middle, brown rim, soft transparent torn edge. Local x is across the animal, z along it. */
function scarGeometry(seed: number): THREE.BufferGeometry {
  const random = seeded(seed), rim = 20, positions: number[] = [0, 0, 0], colors: number[] = [0.09, 0.06, 0.04, 1];
  const inner: number[] = [], outer: number[] = [];
  for (let index = 0; index < rim; index++) {
    const angle = index / rim * Math.PI * 2, lump = 0.62 + random() * 0.5 + 0.18 * Math.sin(angle * 3 + seed), stretch = 0.8 + 0.35 * Math.cos(angle * 2 + seed);
    inner.push(angle, lump * stretch);
    outer.push(lump * stretch * (1.2 + random() * 0.35));
  }
  for (let index = 0; index < rim; index++) {
    const angle = inner[index * 2], radius = inner[index * 2 + 1] * 0.34;
    positions.push(Math.sin(angle) * radius * 1.3, 0.004, Math.cos(angle) * radius * 0.75); colors.push(0.13, 0.09, 0.06, 1);
  }
  for (let index = 0; index < rim; index++) {
    const angle = inner[index * 2], radius = inner[index * 2 + 1] * 0.34 * 1.7;
    positions.push(Math.sin(angle) * radius * 1.3, 0.002, Math.cos(angle) * radius * 0.75); colors.push(0.26 + random() * 0.05, 0.18, 0.11, 0.95);
  }
  for (let index = 0; index < rim; index++) {
    const angle = inner[index * 2], radius = outer[index] * 0.34 * 2;
    positions.push(Math.sin(angle) * radius * 1.3, 0, Math.cos(angle) * radius * 0.75); colors.push(0.3, 0.22, 0.13, 0);
  }
  const indices: number[] = [];
  for (let index = 0; index < rim; index++) {
    const next = (index + 1) % rim;
    indices.push(0, 1 + index, 1 + next);
    for (let ring = 0; ring < 2; ring++) {
      const a = 1 + ring * rim + index, b = 1 + ring * rim + next, c = 1 + (ring + 1) * rim + index, d = 1 + (ring + 1) * rim + next;
      indices.push(a, c, b, b, c, d);
    }
  }
  // The shades above are picked as sRGB, like the soil material's hex colours; vertex colours are read as linear, so convert them, or the patch shows pale tan instead of dark earth.
  const shade = new THREE.Color();
  for (let index = 0; index < colors.length; index += 4) { shade.setRGB(colors[index], colors[index + 1], colors[index + 2], THREE.SRGBColorSpace); colors[index] = shade.r; colors[index + 1] = shade.g; colors[index + 2] = shade.b; }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  // Winding is arbitrary above: flip so the faces point up.
  const normal = geometry.getAttribute('normal'); if (normal.getY(0) < 0) { geometry.setIndex(indices.slice().reverse()); geometry.computeVertexNormals(); }
  return geometry;
}

/** A lumpy clod heap: a squashed, jittered icosahedron resting on the ground. */
function moundGeometry(seed: number): THREE.BufferGeometry {
  const random = seeded(seed), geometry = new THREE.IcosahedronGeometry(0.09, 1), position = geometry.getAttribute('position');
  for (let index = 0; index < position.count; index++) {
    const k = 0.7 + random() * 0.6; position.setXYZ(index, position.getX(index) * k * 1.3, Math.max(0, position.getY(index)) * (0.5 + random() * 0.4), position.getZ(index) * k);
  }
  geometry.computeVertexNormals(); return geometry;
}
