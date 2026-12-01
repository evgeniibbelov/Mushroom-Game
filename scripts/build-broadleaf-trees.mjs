// Bakes spruce and the three broadleaf species (birch, oak, beech) into GLB files using the MIT-licensed
// ez-tree procedural generator (https://github.com/dgreenheck/ez-tree, npm @dgreenheck/ez-tree).
// Setup: `npm pack @dgreenheck/ez-tree`, unpack, and copy package/{src,LICENSE} to .asset-sources/ez-tree/.
// Usage: node scripts/build-broadleaf-trees.mjs
import { build } from 'esbuild';
import { Document, NodeIO } from '@gltf-transform/core';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const lib = join(root, '.asset-sources/ez-tree/src/lib');
const scratch = join(root, '.asset-sources/ez-tree/bundle.mjs');

// Textures are baked into the GLB from disk, so the generator's browser texture loader is stubbed out.
await writeFile(join(lib, 'patch.js'), `import * as THREE from 'three';\nTHREE.TextureLoader.prototype.load = () => new THREE.Texture();\n`);
await build({
  stdin: {
    resolveDir: lib,
    sourcefile: 'entry.js',
    contents: `
      import './patch.js';
      export { Tree } from './tree.js';
      export { TreePreset } from './presets/index.js';
    `,
  },
  nodePaths: [join(root, 'node_modules')],
  bundle: true, format: 'esm', platform: 'node', outfile: scratch,
  loader: { '.jpg': 'empty', '.png': 'empty' },
  logLevel: 'error',
});
const { Tree, TreePreset } = await import(`${pathToFileURL(scratch).href}?${Date.now()}`);

const mergeDeep = (target, source) => {
  for (const key of Object.keys(source)) {
    if (source[key] && typeof source[key] === 'object') mergeDeep(target[key] ??= {}, source[key]);
    else target[key] = source[key];
  }
  return target;
};

// Each species: ez-tree preset plus overrides. One GLB per species holds nodes `a` and `b` (two adult
// seeds) and `young` (a third seed, scaled down in game), all sharing the same bark and leaf textures.
const species = {
  spruce: {
    preset: 'Pine Medium', seeds: [2717, 8841, 5533], leafScale: 1.0, leafCount: 1.5,
    overrides: { bark: { tint: 0x8a6f5a }, leaves: { tint: 0x7da06a } },
  },
  birch: {
    preset: 'Aspen Medium', seeds: [18020, 5530, 7711],
    overrides: { bark: { type: 'birch', tint: 0xffffff }, leaves: { tint: 0x8fcf5c, size: 3.4, count: 24 } },
  },
  oak: {
    preset: 'Oak Medium', seeds: [35729, 12091, 4410],
    overrides: { bark: { tint: 0xc9b9a0 }, leaves: { tint: 0xb9d27f } },
  },
  beech: {
    preset: 'Ash Medium', seeds: [36330, 20817, 9021],
    overrides: { bark: { type: 'birch', tint: 0x9d9a90, textureScale: { x: 1, y: 3 } }, leaves: { type: 'aspen', tint: 0x7fc458, size: 1.8, count: 22 } },
  },
};

const io = new NodeIO();
// THREE.Color already holds linear values, which is what glTF factors expect.
const toLinear = color => color.toArray();

for (const [name, config] of Object.entries(species)) {
  const document = new Document();
  const buffer = document.createBuffer();
  const scene = document.createScene(name);
  const json = structuredClone(TreePreset[config.preset]);
  mergeDeep(json, config.overrides);
  // ez-tree presets are cartoonishly stocky: thin the wood and use smaller, more numerous leaves.
  for (const level of Object.keys(json.branch.radius)) json.branch.radius[level] *= level === '0' ? 0.55 : 0.4;
  json.leaves.size *= config.leafScale ?? 0.55; json.leaves.count = Math.round(json.leaves.count * (config.leafCount ?? 1.6));
  // Random per-section bending makes the trunk kink at sharp angles; keep it straight and gently curved.
  for (const level of ['0', '1']) json.branch.gnarliness[level] *= level === '0' ? 0.25 : 0.6;
  const { bark, leaves } = json;
  const image = async (file, mime) => document.createTexture(file).setImage(new Uint8Array(await readFile(file))).setMimeType(mime);
  const barkFile = kind => join(lib, `assets/bark/${bark.type}_${kind}_1k.jpg`);

  const probe = new Tree();
  probe.loadFromJson({ ...json, seed: config.seeds[0] });
  const barkMaterial = document.createMaterial('trunk')
    .setBaseColorFactor([...toLinear(probe.branchesMesh.material.color), 1])
    .setBaseColorTexture(await image(barkFile('color'), 'image/jpeg'))
    .setNormalTexture(await image(barkFile('normal'), 'image/jpeg'))
    .setRoughnessFactor(0.95).setMetallicFactor(0).setDoubleSided(true);
  const leafMaterial = document.createMaterial('leaves')
    .setBaseColorFactor([...toLinear(probe.leavesMesh.material.color), 1])
    .setBaseColorTexture(await image(join(lib, `assets/leaves/${leaves.type}_color.png`), 'image/png'))
    .setAlphaMode('MASK').setAlphaCutoff(leaves.alphaTest).setRoughnessFactor(0.85).setMetallicFactor(0).setDoubleSided(true);

  // The bark texture repeat is a runtime texture property in ez-tree, so it is baked into the UVs here.
  const textureScale = bark.textureScale ?? { x: 1, y: 1 };
  const addMesh = (label, geometry, material, uvScale) => {
    const position = geometry.getAttribute('position'), normal = geometry.getAttribute('normal'), uv = geometry.getAttribute('uv');
    const uvs = new Float32Array(uv.count * 2);
    for (let i = 0; i < uv.count; i++) { uvs[i * 2] = uv.getX(i) * uvScale.x; uvs[i * 2 + 1] = uv.getY(i) / uvScale.y; }
    const primitive = document.createPrimitive()
      .setAttribute('POSITION', document.createAccessor().setType('VEC3').setArray(new Float32Array(position.array)).setBuffer(buffer))
      .setAttribute('NORMAL', document.createAccessor().setType('VEC3').setArray(new Float32Array(normal.array)).setBuffer(buffer))
      .setAttribute('TEXCOORD_0', document.createAccessor().setType('VEC2').setArray(uvs).setBuffer(buffer))
      .setIndices(document.createAccessor().setType('SCALAR').setArray(new Uint16Array(geometry.index.array)).setBuffer(buffer))
      .setMaterial(material);
    return document.createNode(label).setMesh(document.createMesh(label).addPrimitive(primitive));
  };
  for (const [index, label] of ['a', 'b', 'young'].entries()) {
    const tree = new Tree();
    tree.loadFromJson({ ...json, seed: config.seeds[index] });
    const node = document.createNode(label)
      .addChild(addMesh('trunk', tree.branchesMesh.geometry, barkMaterial, textureScale))
      .addChild(addMesh('leaves', tree.leavesMesh.geometry, leafMaterial, { x: 1, y: 1 }));
    scene.addChild(node);
    console.log(`${name}/${label}: ${tree.branchesMesh.geometry.getAttribute('position').count} trunk verts, ${tree.leavesMesh.geometry.getAttribute('position').count / 4} leaf quads`);
  }
  await mkdir(join(root, `public/assets/trees/${name}`), { recursive: true });
  await io.write(join(root, `public/assets/trees/${name}/${name}.glb`), document);
}
