import type * as THREE from 'three';

/**
 * Animals that live round the lake. Each has a procedural model (a function in a `lakeside-models-*.ts` file) built to the contract below,
 * so the behaviour engine in `lakeside.ts` can drive any of them the same way. The models are built facing +z, standing on y = 0 with their
 * feet (or belly, for swimmers, at the waterline) there, in metres at real size.
 */
export type LakesideKind =
  | 'grey-heron' | 'great-egret' | 'mallard-drake' | 'mallard-duck' | 'mute-swan' | 'swan-cygnet'
  | 'otter' | 'badger'
  | 'partridge' | 'black-grouse' | 'black-grouse-hen'
  | 'osprey' | 'kingfisher';

export const lakesideKinds: LakesideKind[] = [
  'grey-heron', 'great-egret', 'mallard-drake', 'mallard-duck', 'mute-swan', 'swan-cygnet', 'otter', 'badger', 'partridge', 'black-grouse', 'black-grouse-hen', 'osprey', 'kingfisher',
];
export const isLakeside = (kind: string): kind is LakesideKind => (lakesideKinds as string[]).includes(kind);

/**
 * What the engine animates. Every part is optional except `body`; the engine finds them by these exact names in `group` (Object3D.name),
 * and only touches the ones that exist. Pivots sit at the joint, so rotating the pivot swings the part.
 *
 *  body    — the whole torso group; the engine pitches/rolls/bobs it (pivot near the centre of mass).
 *  neck    — pivot at the base of the neck: pitched to stretch the neck out, hunch it in, or strike down (herons, swans, ducks dipping).
 *  head    — pivot at the top of the neck: pitched/yawed to look around.
 *  jaw     — lower beak/jaw pivot: opens (positive rotation.x) when the animal calls.
 *  wingL / wingR — pivots at the shoulders, built with the wing OPEN and spread out along ±x (left = +x). The engine flaps with rotation.z and
 *            folds the wing back along the body by rotating about y.
 *  tail    — pivot at the tail's root: wagged and lifted.
 *  legL / legR — pivots at the hips (birds) or the four limbs are `legFL, legFR, legBL, legBR` (mammals: pivot at the shoulder/hip, hanging down
 *            along -y, swung about x). Birds' legs may have a knee `shinL` / `shinR` child pivot.
 *  feetL / feetR — optional webbed or toed feet, hidden by the engine while the bird flies if it wants to tuck them (scale only).
 */
export interface LakesideModel {
  group: THREE.Group;
  /** Standing height of the top of the head (m) — used for aim and picking radii. */
  height: number;
  /** Body length, beak to tail (m). */
  length: number;
}
export type LakesideModelBuilder = () => LakesideModel;
