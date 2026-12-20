import * as THREE from 'three';
import { disposeSource } from './dispose';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { DesertSite } from './desert-flora';
import { createBeetle, createScorpion } from './desert-models';
import type { LabelSpot, LabelText } from './labels';

/**
 * What the desert leaves of its animals: bleached camel skeletons, skulls and leg bones, a ground squirrel's skeleton, a snake's coil, a monitor's skull,
 * and the dry shells of scorpions and beetles. The bones are scanned-style CC0 meshes (see ASSET_CREDITS.md, shrunk by `scripts/build-desert-fauna.mjs`):
 * there is no free camel scan, so the camel's remains are a horse's (a long-skulled, long-legged grazer of about the right build) scaled up,
 * the squirrel's is a rodent's, the monitor's is a small crocodilian's skull (a lizard's skull is the same long, toothed wedge).
 */
export type RemainVariant = 'camel-skeleton' | 'camel-skull' | 'camel-legs' | 'suslik' | 'snake' | 'monitor-skull' | 'scorpion' | 'beetles';
/** How the sites are divided among the kinds of remains. */
export const remainVariants: RemainVariant[] = [
  'camel-skeleton', 'camel-skull', 'camel-legs', 'suslik', 'camel-skull', 'snake', 'camel-skeleton', 'monitor-skull', 'suslik', 'scorpion', 'camel-legs', 'beetles', 'camel-skull', 'suslik', 'snake',
  'camel-skeleton', 'monitor-skull', 'beetles', 'camel-legs', 'suslik', 'scorpion', 'camel-skull', 'snake', 'camel-skeleton', 'beetles', 'monitor-skull',
];

const remains = (en: string, ru: string, detailEn: string, detailRu: string): LabelText => ({ en, ru, detailEn, detailRu });
export const remainNames: Record<RemainVariant, LabelText> = {
  'camel-skeleton': remains('Camel skeleton', 'Скелет верблюда', 'Bones of a camel that died long ago; the dry air and sun have bleached them white and the wind has half buried them', 'Кости давно погибшего верблюда; сухой воздух и солнце выбелили их, а ветер наполовину занёс песком'),
  'camel-skull': remains('Camel skull', 'Череп верблюда', 'A camel\'s skull: long, with a split upper lip once and big eye sockets set high on the sides', 'Череп верблюда: вытянутый, с высоко посаженными глазницами по бокам'),
  'camel-legs': remains('Camel leg bones', 'Кости ноги верблюда', 'Long leg bones of a camel, carried apart by jackals and then polished by sand', 'Длинные кости ноги верблюда; их растащили шакалы, а песок отполировал'),
  suslik: remains('Ground squirrel skeleton', 'Скелет суслика', 'The small skeleton of a ground squirrel, taken by a hawk or a monitor and left among the sand', 'Маленький скелет суслика: его поймал ястреб или варан, а остатки лежат на песке'),
  snake: remains('Snake skeleton', 'Скелет змеи', 'A snake\'s backbone and ribs, a long row of small vertebrae still lying in their coil', 'Позвоночник и рёбра змеи: ряд мелких позвонков, всё ещё лежащих кольцом'),
  'monitor-skull': remains('Monitor lizard skull', 'Череп варана', 'The skull of a grey monitor: a long, narrow wedge with small sharp teeth', 'Череп серого варана: длинный узкий клин с мелкими острыми зубами'),
  scorpion: remains('Dry scorpion shell', 'Высохший панцирь скорпиона', 'The empty, dried shell of a dead scorpion lying on its back; the shell outlasts the animal', 'Пустой высохший панцирь погибшего скорпиона; он лежит на спине и сохраняется дольше самого животного'),
  beetles: remains('Beetle shells', 'Панцири жуков', 'Dry wing cases of darkling beetles that died in the heat and lie on their backs', 'Сухие надкрылья чернотелок, погибших от жары; они лежат на спине'),
};
/** Size of the thing for looking at it: height above the ground, radius, and how far away it can be named. */
const labelSize: Record<RemainVariant, { height: number; radius: number; reach: number }> = {
  'camel-skeleton': { height: 0.9, radius: 1.3, reach: 11 }, 'camel-skull': { height: 0.3, radius: 0.4, reach: 7 }, 'camel-legs': { height: 0.2, radius: 0.55, reach: 7 }, suslik: { height: 0.12, radius: 0.22, reach: 4.5 },
  snake: { height: 0.15, radius: 0.4, reach: 5 }, 'monitor-skull': { height: 0.08, radius: 0.15, reach: 3.5 }, scorpion: { height: 0.06, radius: 0.12, reach: 3 }, beetles: { height: 0.05, radius: 0.15, reach: 3 },
};
export function remainLabel(site: DesertSite): LabelSpot | undefined {
  const variant = site.variant; if (!variant) return undefined;
  const size = labelSize[variant];
  return { x: site.x, y: site.y, z: site.z, kind: 'remains', reach: size.reach, text: remainNames[variant], parts: [{ y0: -0.1, y1: size.height * site.scale, r: size.radius * site.scale }] };
}

type Mesh = 'skeleton' | 'skull' | 'leg-bones' | 'small-skeleton' | 'snake-skeleton' | 'reptile-skull';
const files: Record<Mesh, string> = { skeleton: 'skeleton', skull: 'skull', 'leg-bones': 'leg-bones', 'small-skeleton': 'small-skeleton', 'snake-skeleton': 'snake-skeleton', 'reptile-skull': 'reptile-skull' };
const sources: Partial<Record<Mesh, { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial }>> = {};

export async function loadDesertRemains(loader: GLTFLoader): Promise<void> {
  await Promise.all((Object.keys(files) as Mesh[]).map(async key => {
    const gltf = await loader.loadAsync(`/assets/desert/remains/${files[key]}.glb`);
    let mesh: THREE.Mesh | undefined;
    gltf.scene.traverse(object => { if ((object as THREE.Mesh).isMesh && !mesh) mesh = object as THREE.Mesh; });
    if (!mesh) return;
    // Sun-bleached: a touch paler and drier than the museum bone of the scan.
    const material = (mesh.material as THREE.MeshStandardMaterial).clone(); material.color.multiply(new THREE.Color('#f4efe4')); material.roughness = 1; material.metalness = 0;
    sources[key] = { geometry: mesh.geometry.clone(), material };
  }));
}

/** Drops the bone scans; `loadDesertRemains` brings them back. */
export function unloadDesertRemains(): void {
  for (const key of Object.keys(sources) as Mesh[]) { disposeSource(sources[key]); delete sources[key]; }
}

interface Piece { mesh: Mesh; size: number; /** Roll about the long axis, in turns of a quarter circle; lying bones are laid down by this. */ lie: 'side' | 'flat' | 'upright'; sink: number }
const pieces: Partial<Record<RemainVariant, Piece>> = {
  'camel-skeleton': { mesh: 'skeleton', size: 2.5, lie: 'side', sink: 0.12 }, 'camel-skull': { mesh: 'skull', size: 0.62, lie: 'upright', sink: 0.06 }, 'camel-legs': { mesh: 'leg-bones', size: 1.1, lie: 'flat', sink: 0.03 },
  suslik: { mesh: 'small-skeleton', size: 0.3, lie: 'side', sink: 0.01 }, snake: { mesh: 'snake-skeleton', size: 0.6, lie: 'upright', sink: 0.0 }, 'monitor-skull': { mesh: 'reptile-skull', size: 0.14, lie: 'upright', sink: 0.005 },
};

/** Builds the remains at the sites that carry a variant; bones that have not loaded (or tests) simply leave nothing. */
export function buildDesertRemains(parent: THREE.Object3D, sites: readonly DesertSite[]): THREE.Group {
  const group = new THREE.Group(); group.name = 'desert-remains';
  const box = new THREE.Box3(), size = new THREE.Vector3();
  const dry = new THREE.MeshStandardMaterial({ color: '#cdbd92', roughness: 1 });
  sites.forEach((site, index) => {
    const variant = site.variant; if (site.kind !== 'bones' || !variant) return;
    const thing = new THREE.Group();
    const piece = pieces[variant];
    if (piece) {
      const source = sources[piece.mesh]; if (!source) return;
      const mesh = new THREE.Mesh(source.geometry, source.material); mesh.castShadow = true; mesh.receiveShadow = true;
      box.setFromBufferAttribute(source.geometry.getAttribute('position') as THREE.BufferAttribute); box.getSize(size);
      const k = piece.size * site.scale / Math.max(size.x, size.y, size.z), inner = new THREE.Group();
      mesh.scale.setScalar(k); inner.add(mesh);
      // Laid on the sand: the standing skeleton on its side, a skull on its cheek, a bone flat.
      if (piece.lie === 'side') inner.rotation.z = (index % 2 ? 1 : -1) * (Math.PI / 2 - 0.15); else if (piece.lie === 'flat') inner.rotation.x = Math.PI / 2; else inner.rotation.set((index % 3 - 1) * 0.35, 0, (index % 2 ? 1 : -1) * 0.3);
      thing.add(inner); thing.rotation.y = site.yaw; thing.updateMatrixWorld(true);
      box.setFromObject(thing); thing.position.set(site.x, site.y - box.min.y - piece.sink * site.scale, site.z);
    } else {
      // The dry shell of a scorpion, or of some beetles, belly up.
      const count = variant === 'beetles' ? 3 : 1;
      for (let item = 0; item < count; item++) {
        const rig = variant === 'scorpion' ? createScorpion('scorpion') : createBeetle('darkling-beetle');
        rig.root.traverse(object => { if ((object as THREE.Mesh).isMesh) { const mesh = object as THREE.Mesh; if (!(mesh.material as THREE.Material & { map?: unknown }).map) return; const material = (mesh.material as THREE.MeshStandardMaterial).clone(); material.color.multiply(new THREE.Color(variant === 'scorpion' ? '#b9ad8e' : '#9a9080')); material.roughness = 1; mesh.material = material; } });
        const spot = new THREE.Group(); spot.add(rig.root); spot.rotation.set(0, item * 2.1 + site.yaw, Math.PI); spot.position.set(item * 0.09, 0, item % 2 * 0.06);
        thing.add(spot);
        if (variant === 'scorpion') rig.root.scale.setScalar(1.2);
      }
      thing.updateMatrixWorld(true); box.setFromObject(thing); thing.position.set(site.x, site.y - box.min.y - 0.003, site.z);
    }
    void dry; group.add(thing);
  });
  parent.add(group);
  return group;
}
