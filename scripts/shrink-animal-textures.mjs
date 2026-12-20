// Cuts the GPU memory of animal models: base-colour textures larger than 1024 px are resized to 1024, normal and
// occlusion/roughness maps larger than 512 px to 512. Geometry and materials are untouched. Idempotent.
// Usage: node scripts/shrink-animal-textures.mjs [assets dir, default public/assets]
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const root = process.argv[2] ?? 'public/assets';
const files = [];
const walk = dir => { for (const name of readdirSync(dir)) { const path = join(dir, name); statSync(path).isDirectory() ? walk(path) : path.endsWith('.glb') && files.push(path); } };
walk(root);

let before = 0, after = 0;
for (const file of files) {
  const document = await io.read(file);
  const limits = new Map();
  for (const material of document.getRoot().listMaterials()) {
    const set = (texture, limit) => { if (texture) limits.set(texture, Math.min(limit, limits.get(texture) ?? limit)); };
    set(material.getBaseColorTexture(), 1024); set(material.getEmissiveTexture(), 1024);
    set(material.getNormalTexture(), 512); set(material.getOcclusionTexture(), 512); set(material.getMetallicRoughnessTexture(), 512);
  }
  let changed = false;
  for (const [texture, limit] of limits) {
    const size = texture.getSize();
    if (!size || Math.max(...size) <= limit) continue;
    const mime = texture.getMimeType();
    const pipeline = sharp(Buffer.from(texture.getImage())).resize(limit, limit, { fit: 'inside' });
    texture.setImage(new Uint8Array(await (mime === 'image/png' ? pipeline.png({ compressionLevel: 9 }) : pipeline.jpeg({ quality: 85 })).toBuffer()));
    changed = true;
  }
  if (!changed) continue;
  const old = statSync(file).size;
  await io.write(file, document);
  before += old; after += statSync(file).size;
  console.log(file, `${(old / 1e6).toFixed(1)} -> ${(statSync(file).size / 1e6).toFixed(1)} MB`);
}
console.log(`files ${files.length}, rewritten sizes ${(before / 1e6).toFixed(0)} -> ${(after / 1e6).toFixed(0)} MB`);
