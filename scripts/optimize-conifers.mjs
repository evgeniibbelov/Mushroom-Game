// Simplifies the Poly Haven conifer sources (CC0) and packs the three variants of each into one GLB.
// Needs `node scripts/download-assets.mjs` first. Output: public/assets/trees/<species>/<species>[-young].glb (nodes a, b, c)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, simplifyPrimitive, weld, resample } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import { mkdir } from 'node:fs/promises';

await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

// asset -> output species; foliage ratio is the fraction of needle triangles kept.
const jobs = [
  { asset: 'pine_tree_01', species: 'pine', foliage: 0.006, young: false },
  { asset: 'pine_sapling_small', species: 'pine', foliage: 0.12, young: true },
];

for (const job of jobs) {
  const document = await io.read(`.asset-sources/${job.asset}/model.gltf`);
  await document.transform(weld());
  for (const mesh of document.getRoot().listMeshes()) for (const primitive of mesh.listPrimitives()) {
    const name = primitive.getMaterial()?.getName() ?? '';
    const foliage = /twig/.test(name);
    const wood = /trunk/.test(name);
    simplifyPrimitive(primitive, {
      simplifier: MeshoptSimplifier,
      ratio: foliage ? job.foliage : wood ? 0.04 : 0.25,
      error: foliage ? 0.08 : 0.004,
      lockBorder: wood,
    });
    if (foliage && primitive.getMaterial().getAlphaMode() === 'BLEND') primitive.getMaterial().setAlphaMode('MASK').setAlphaCutoff(0.5);
    primitive.getMaterial()?.setDoubleSided(true);
  }
  // One GLB per species and age: the three variants share textures. Only the diffuse map is kept.
  for (const material of document.getRoot().listMaterials()) {
    material.setNormalTexture(null).setMetallicRoughnessTexture(null).setOcclusionTexture(null).setMetallicFactor(0).setRoughnessFactor(0.9);
  }
  document.getRoot().listScenes()[0].listChildren().forEach((node, index) => node.setName('abc'[index]).setTranslation([0, 0, 0]));
  await document.transform(prune(), dedup());
  await mkdir(`public/assets/trees/${job.species}`, { recursive: true });
  const out = `public/assets/trees/${job.species}/${job.species}${job.young ? '-young' : ''}.glb`;
  await io.write(out, document);
  const triangles = document.getRoot().listMeshes().flatMap(m => m.listPrimitives()).reduce((sum, p) => sum + p.getIndices().getCount() / 3, 0);
  console.log(`${out}: ${triangles.toLocaleString()} triangles in 3 variants`);
}
