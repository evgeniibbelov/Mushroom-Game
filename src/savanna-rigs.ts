import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createSavannaQuad, loadSavannaQuadModels, savannaQuadKinds } from './savanna-photo';
import type { SavannaQuad } from './savanna-photo';
import { createCrocodile, createSavannaBird, crocodileJawClosed, loadSavannaBirdModels, savannaBirdKinds } from './savanna-birds-photo';
import type { Rig } from './savanna-pose';
import { createAardvark } from './savanna-aardvark';
import { createPorcupine } from './savanna-porcupine';
import type { SavannaKind } from './savanna-kinds';
import type * as THREE from 'three';

/** Loads every savanna mesh (quadrupeds, birds, crocodiles) once. Animals whose mesh failed to load are simply left out of the world. */
export async function loadSavannaRigs(loader: GLTFLoader): Promise<void> {
  await Promise.all([loadSavannaQuadModels(loader).catch(() => undefined), loadSavannaBirdModels(loader).catch(() => undefined)]);
}

const quads = new Set<string>(savannaQuadKinds);
/** A fresh rig for one animal, with the object that goes into the scene; undefined when its kind has no mesh (yet). */
export function buildSavannaRig(kind: SavannaKind): { rig: Rig; root: THREE.Object3D } | undefined {
  if (quads.has(kind)) {
    const rig = createSavannaQuad(kind as SavannaQuad);
    return rig ? { rig: { type: 'quad', rig }, root: rig.root } : undefined;
  }
  if ((savannaBirdKinds as readonly string[]).includes(kind)) {
    const rig = createSavannaBird(kind as Parameters<typeof createSavannaBird>[0]);
    return rig ? { rig: { type: 'bird', rig }, root: rig.root } : undefined;
  }
  if (kind === 'porcupine') { const rig = createPorcupine(); return { rig: { type: 'porc', rig }, root: rig.root }; }
  if (kind === 'aardvark') { const rig = createAardvark(); return { rig: { type: 'aard', rig }, root: rig.root }; }
  if (kind === 'crocodile' || kind === 'crocodile-small') {
    const rig = createCrocodile(kind);
    return rig ? { rig: { type: 'croc', rig, jawClosed: crocodileJawClosed }, root: rig.root } : undefined;
  }
  return undefined;
}
