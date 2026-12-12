import * as THREE from 'three';

interface Piece { mesh: THREE.Mesh; velocity: THREE.Vector3; spin: THREE.Vector3; life: number }
interface Scar { mesh: THREE.Mesh; age: number }

const scarLife = 90;

/** Soil clods and leaves thrown up when a boar digs, and the dark scrapes it leaves on the ground. */
export class DigDebris {
  readonly group = new THREE.Group();
  private readonly pieces: Piece[] = [];
  private readonly scars: Scar[] = [];
  private nextPiece = 0;
  private nextScar = 0;

  private readonly ground: (x: number, z: number) => number;

  constructor(ground: (x: number, z: number) => number, pieceCount = 48, scarCount = 14) {
    this.ground = ground;
    this.group.name = 'dig-debris';
    const soil = new THREE.MeshStandardMaterial({ color: '#3f2d1d', roughness: 1 }), leaf = new THREE.MeshStandardMaterial({ color: '#8c6a2b', roughness: 1, side: THREE.DoubleSide });
    const clod = new THREE.IcosahedronGeometry(0.035, 0), flake = new THREE.PlaneGeometry(0.1, 0.07);
    for (let index = 0; index < pieceCount; index++) {
      const mesh = new THREE.Mesh(index % 3 === 0 ? clod : flake, index % 3 === 0 ? soil : leaf);
      mesh.visible = false; mesh.castShadow = false; this.group.add(mesh);
      this.pieces.push({ mesh, velocity: new THREE.Vector3(), spin: new THREE.Vector3(), life: 0 });
    }
    const scarMaterial = new THREE.MeshStandardMaterial({ color: '#2e2016', roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const disc = new THREE.CircleGeometry(0.4, 14).rotateX(-Math.PI / 2);
    for (let index = 0; index < scarCount; index++) {
      const mesh = new THREE.Mesh(disc, scarMaterial.clone());
      mesh.visible = false; this.group.add(mesh); this.scars.push({ mesh, age: scarLife });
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
    const scar = this.scars[this.nextScar++ % this.scars.length];
    scar.mesh.position.set(point.x, y + 0.02, point.z); scar.mesh.rotation.y = random() * Math.PI; scar.mesh.scale.set(0.8 + random() * 0.5, 1, 0.5 + random() * 0.4);
    scar.age = 0; scar.mesh.visible = true;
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
      if (scar.age >= scarLife) { scar.mesh.visible = false; continue; }
      (scar.mesh.material as THREE.MeshStandardMaterial).opacity = 0.75 * (1 - THREE.MathUtils.smoothstep(scar.age, scarLife * 0.5, scarLife));
    }
  }
}
