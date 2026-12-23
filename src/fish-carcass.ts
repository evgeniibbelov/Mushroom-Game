import * as THREE from 'three';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/**
 * A dead roach lying on its side on the lake bed (`scripts/blender/crayfish/carcass.py`, `public/assets/wildlife/fish-carcass.glb`):
 * a full skeleton inside, flesh in fourteen pieces (seven slices from head to tail, each split along the midline) and the fins.
 * Crayfish tear the flesh away piece by piece (`bite`): a piece shrinks toward the bones, its raw cut faces showing, until it is
 * gone and only the ribs, spine, skull and fin rays are left. Frame: the fish lies along +z (head toward +z) on its left side, so
 * its right flank (the `u` pieces) faces up; the origin is on the bed under its middle.
 */
export const CARCASS_URL = '/assets/wildlife/fish-carcass.glb';

let source: THREE.Group | undefined;
export const carcassModelLoaded = (): boolean => !!source;

export async function loadCarcassModel(loader: GLTFLoader): Promise<void> {
  try {
    const gltf = await loader.loadAsync(CARCASS_URL);
    const names = ['bones', 'fins', 'fins_u', 'fins_l', ...[0, 1, 2, 3, 4, 5, 6].flatMap(i => [`flesh_u${i}`, `flesh_l${i}`])];
    if (!names.every(name => gltf.scene.getObjectByName(name))) return;
    const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.22 });
    const bone = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
    const fin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false });
    gltf.scene.traverse(object => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      const name = mesh.name || mesh.parent?.name || '';
      mesh.material = name.startsWith('bones') ? bone : name.startsWith('fins') ? fin : skin;
      mesh.castShadow = true; mesh.receiveShadow = true;
    });
    source = gltf.scene;
  } catch { /* no carcass: the crayfish simply forage */ }
}

export interface CarcassPiece {
  node: THREE.Object3D;
  /** 0..1 of the flesh left on this piece. */
  left: number;
  /** Upper (right flank, facing up) or lower piece, and its slice from the head (0) to the tail (6). */
  upper: boolean; slice: number;
  /** Where the piece is along the fish (metres from its middle, + toward the head). */
  along: number;
}

export class FishCarcass {
  readonly group = new THREE.Group();
  readonly pieces: CarcassPiece[] = [];
  private fins?: THREE.Object3D;
  private paired: Record<'u' | 'l', THREE.Object3D | undefined> = { u: undefined, l: undefined };
  /** Seconds since every piece was eaten (undefined while flesh remains). */
  bare?: number;

  constructor() {
    this.group.name = 'Dead roach';
    if (!source) return;
    const fish = source.clone(true);
    // Lay it on its left side: the fish's +x (right flank) turns up. Its lowest flank then rests on the bed.
    fish.rotation.z = Math.PI / 2;
    // A good-sized roach, about 21 cm.
    fish.scale.setScalar(1.25);
    fish.position.y = 0.0105 * 1.25;
    this.group.add(fish);
    fish.traverse(object => {
      const match = /^flesh_([ul])(\d)$/.exec(object.name);
      if (match) {
        this.pieces.push({ node: object, left: 1, upper: match[1] === 'u', slice: Number(match[2]), along: object.position.z });
      }
      if (object.name === 'fins') this.fins = object;
      if (object.name === 'fins_u') this.paired.u = object;
      if (object.name === 'fins_l') this.paired.l = object;
    });
    // A node may wrap its mesh; keep one entry per name.
    const seen = new Set<string>();
    for (let index = this.pieces.length - 1; index >= 0; index--) { if (seen.has(this.pieces[index].node.name)) this.pieces.splice(index, 1); else seen.add(this.pieces[index].node.name); }
  }

  get ready(): boolean { return this.pieces.length > 0; }
  /** True once every piece has been torn away and only the bones are left. */
  get eaten(): boolean { return this.pieces.every(piece => piece.left <= 0.02); }
  /** 0..1 of the whole fish's flesh left. */
  get flesh(): number { return this.pieces.length ? this.pieces.reduce((sum, piece) => sum + piece.left, 0) / this.pieces.length : 0; }

  /** The piece a crayfish standing at `local` (the carcass's own frame) would tear at: the nearest upper piece with flesh, then the lower ones. */
  pieceFor(localAlong: number): CarcassPiece | undefined {
    const live = this.pieces.filter(piece => piece.left > 0.02);
    const upper = live.filter(piece => piece.upper), pool = upper.length ? upper : live;
    let best: CarcassPiece | undefined, bestScore = Infinity;
    for (const piece of pool) {
      // The head goes last: crayfish strip the body first.
      const score = Math.abs(piece.along - localAlong) + (piece.slice === 0 ? 0.05 : 0);
      if (score < bestScore) { bestScore = score; best = piece; }
    }
    return best;
  }

  /** Tear `amount` of flesh off a piece; returns how much came away. */
  bite(piece: CarcassPiece, amount: number): number {
    const taken = Math.min(piece.left, amount);
    piece.left -= taken;
    this.shape(piece);
    if (this.eaten && this.bare === undefined) this.bare = 0;
    return taken;
  }

  private shape(piece: CarcassPiece): void {
    const left = piece.left, node = piece.node;
    node.visible = left > 0.02;
    // The flesh shrinks toward the bones: thinner across (local x, the flank's depth) fastest, then lower, then shorter.
    node.scale.set(0.12 + 0.88 * left ** 0.8, 0.3 + 0.7 * left ** 0.6, 0.55 + 0.45 * left ** 0.5);
    if (this.fins) { const all = this.flesh; this.fins.visible = all > 0.12; this.fins.scale.setScalar(0.6 + 0.4 * Math.min(1, all * 2)); }
    for (const side of ['u', 'l'] as const) {
      const fins = this.paired[side]; if (!fins) continue;
      const front = this.pieces.filter(item => item.upper === (side === 'u') && item.slice >= 1 && item.slice <= 3);
      fins.visible = front.reduce((sum, item) => sum + item.left, 0) / Math.max(1, front.length) > 0.35;
    }
  }

  /** A fresh fish again. */
  restore(): void {
    for (const piece of this.pieces) { piece.left = 1; this.shape(piece); }
    this.bare = undefined;
  }
}
