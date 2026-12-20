// Shrinks the desert animal and animal-remains meshes downloaded from https://mint.gg/free-3d-models (CC0 1.0) into public/assets/desert/:
// the base-colour texture is resized to a JPEG (and recoloured where the animal needs it), normal and roughness maps are dropped,
// the display bases under the skeletons are cut away, and the monitor's permanently extended tongue is removed (the game animates its own).
// Usage: node scripts/build-desert-fauna.mjs <source dir>   (source dir holds <slug>.glb files; defaults to .asset-sources/mint-desert)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const source = process.argv[2] ?? '.asset-sources/mint-desert', target = 'public/assets/desert';
mkdirSync(`${target}/remains`, { recursive: true });

// `drop` decides, from a connected piece's vertex count and bounding box, whether the whole piece is removed.
// The disc and its rim sit at y -0.95 to -0.86, under the hooves (which touch -0.86): everything there that is not part of a leg goes.
const base = piece => (piece.min[1] < -0.85 && piece.max[1] - piece.min[1] < 0.12 && piece.max[0] - piece.min[0] > 0.3) || piece.min[1] < -0.9 || (piece.n <= 10 && piece.max[1] < -0.8);
const jobs = [
  // The grey monitor is sand-grey with brown bands, not the Nile monitor's black and yellow: lift the blacks, wash out the colour, warm it.
  { slug: 'nile-monitor-lizard', out: 'grey-monitor', size: 1024, image: s => s.modulate({ saturation: 0.3 }).linear(0.62, 78).tint({ r: 205, g: 186, b: 150 }), drop: piece => piece.n < 700 && piece.min[2] > 0.82 && piece.max[1] < 0.5 && piece.min[1] > 0.1 },
  { slug: 'texas-horned-lizard', out: 'toad-agama', size: 1024, image: s => s.modulate({ saturation: 0.55, brightness: 1.08 }) },
  { slug: 'desert-scorpion', out: 'scorpion', size: 1024 },
  { slug: 'brown-tarantula', out: 'tarantula', size: 1024 },
  { slug: 'dung-beetle', out: 'beetle', size: 512 },
  { slug: 'horse-skeleton', out: 'remains/skeleton', size: 1024, drop: base },
  { slug: 'horse-skull', out: 'remains/skull', size: 1024 },
  { slug: 'horse-leg-bones', out: 'remains/leg-bones', size: 512 },
  { slug: 'rat-skeleton', out: 'remains/small-skeleton', size: 512 },
  { slug: 'snake-skeleton', out: 'remains/snake-skeleton', size: 512 },
  { slug: 'crocodile-skull', out: 'remains/reptile-skull', size: 512 },
];

for (const job of jobs) {
  const document = await io.read(`${source}/${job.slug}.glb`), root = document.getRoot();
  for (const material of root.listMaterials()) { material.setNormalTexture(null); material.setMetallicRoughnessTexture(null); material.setOcclusionTexture(null); material.setEmissiveTexture(null); material.setRoughnessFactor(1); material.setMetallicFactor(0); }
  for (const texture of root.listTextures()) {
    if (!root.listMaterials().some(material => material.getBaseColorTexture() === texture)) continue;
    let image = sharp(Buffer.from(texture.getImage())).resize(job.size, job.size, { fit: 'inside' });
    if (job.image) image = job.image(image);
    texture.setImage(new Uint8Array(await image.jpeg({ quality: 84 }).toBuffer())).setMimeType('image/jpeg');
  }
  if (job.drop) for (const primitive of root.listMeshes().flatMap(mesh => mesh.listPrimitives())) {
    const position = primitive.getAttribute('POSITION'), indices = primitive.getIndices(), count = position.getCount(), parent = Array.from({ length: count }, (_, i) => i), point = [0, 0, 0];
    const find = a => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
    for (let t = 0; t < indices.getCount(); t += 3) { const a = find(indices.getScalar(t)); parent[find(indices.getScalar(t + 1))] = a; parent[find(indices.getScalar(t + 2))] = a; }
    const pieces = new Map();
    for (let i = 0; i < count; i++) {
      const id = find(i); position.getElement(i, point); let piece = pieces.get(id);
      if (!piece) pieces.set(id, piece = { n: 0, min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] });
      piece.n++; for (let k = 0; k < 3; k++) { piece.min[k] = Math.min(piece.min[k], point[k]); piece.max[k] = Math.max(piece.max[k], point[k]); }
    }
    const kept = []; let dropped = 0;
    for (let t = 0; t < indices.getCount(); t += 3) {
      if (job.drop(pieces.get(find(indices.getScalar(t))))) { dropped++; continue; }
      kept.push(indices.getScalar(t), indices.getScalar(t + 1), indices.getScalar(t + 2));
    }
    indices.setArray(new Uint32Array(kept)); console.log(job.out, 'dropped triangles:', dropped);
  }
  await document.transform(prune());
  await io.write(`${target}/${job.out}.glb`, document);
}
