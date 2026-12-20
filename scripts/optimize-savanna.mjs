// Shrinks the savanna meshes downloaded from https://mint.gg/free-3d-models (CC0 1.0) into public/assets/savanna/:
// the base-colour texture is resized to 1024 px JPEG, the normal and roughness maps are dropped, and the trees are decimated.
// Usage: node scripts/optimize-savanna.mjs <source dir>   (source dir holds <slug>.glb files)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, simplifyPrimitive, weld } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { mkdirSync, readdirSync } from 'node:fs';

await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const source = process.argv[2], target = 'public/assets/savanna';
mkdirSync(target, { recursive: true });
// Triangle ratio kept per mesh: plants are drawn in their hundreds, so they are decimated; animals keep their full detail (they are skinned at load).
const ratios = { 'savanna-acacia-tree': 0.1, 'baobab-tree': 0.25, 'termite-mound': 0.5, 'termite-worker': 0.05 };
for (const file of readdirSync(source).filter(name => name.endsWith('.glb'))) {
  const slug = file.replace(/\.glb$/, '');
  if (slug === 'low-poly-baobab-tree') continue;
  const document = await io.read(`${source}/${file}`);
  const ratio = ratios[slug];
  if (slug === 'savanna-acacia-tree') {
    // The scan stands on a flat disc of sand: drop it so the tree rises straight out of the game's ground.
    for (const primitive of document.getRoot().listMeshes().flatMap(mesh => mesh.listPrimitives())) {
      const position = primitive.getAttribute('POSITION'), indices = primitive.getIndices(), corner = [0, 0, 0];
      let floor = Infinity; for (let index = 0; index < position.getCount(); index++) { position.getElement(index, corner); floor = Math.min(floor, corner[1]); }
      const kept = [];
      for (let triangle = 0; triangle < indices.getCount(); triangle += 3) {
        const ids = [0, 1, 2].map(k => indices.getScalar(triangle + k));
        const flat = ids.every(id => { position.getElement(id, corner); return corner[1] < floor + 0.05 && Math.hypot(corner[0], corner[2]) > 0.12; });
        if (!flat) kept.push(...ids);
      }
      indices.setArray(new Uint32Array(kept));
    }
  }
  if (ratio) {
    await document.transform(weld());
    for (const mesh of document.getRoot().listMeshes()) for (const primitive of mesh.listPrimitives()) simplifyPrimitive(primitive, { simplifier: MeshoptSimplifier, ratio, error: slug === 'savanna-acacia-tree' ? 0.6 : slug === 'termite-worker' ? 0.4 : 0.02 });
  }
  for (const material of document.getRoot().listMaterials()) {
    material.setNormalTexture(null); material.setMetallicRoughnessTexture(null); material.setOcclusionTexture(null);
    material.setRoughnessFactor(0.92).setMetallicFactor(0);
    const base = material.getBaseColorTexture();
    if (base) { base.setImage(new Uint8Array(await sharp(Buffer.from(base.getImage())).resize(1024, 1024, { fit: 'inside' }).jpeg({ quality: 82 }).toBuffer())); base.setMimeType('image/jpeg'); }
  }
  await document.transform(dedup(), prune());
  await io.write(`${target}/${slug}.glb`, document);
  console.log(slug);
}
