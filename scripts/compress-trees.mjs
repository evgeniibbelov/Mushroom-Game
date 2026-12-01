/** Meshopt-compresses the tree models in place (geometry only; textures untouched). Positions and UVs stay float32 (the code reads them directly); --quantize also packs normals and colours. Usage: node scripts/compress-trees.mjs [--quantize] */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { quantize, reorder } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const walk = directory => readdirSync(directory, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? walk(join(directory, entry.name)) : [join(directory, entry.name)]);
for (const file of walk('public/assets/trees').filter(path => path.endsWith('.glb'))) {
  const before = statSync(file).size;
  const document = await io.read(file);
  if (document.getRoot().listExtensionsUsed().some(extension => extension.extensionName === 'EXT_meshopt_compression')) { console.log(`${file}: already compressed`); continue; }
  await document.transform(reorder({ encoder: MeshoptEncoder }), ...(process.argv.includes('--quantize') ? [quantize({ pattern: /^(NORMAL|TANGENT|COLOR_0)$/, quantizeNormal: 10 })] : []));
  document.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await io.write(file, document);
  console.log(`${file}: ${(before / 1e6).toFixed(2)} MB -> ${(statSync(file).size / 1e6).toFixed(2)} MB`);
}
