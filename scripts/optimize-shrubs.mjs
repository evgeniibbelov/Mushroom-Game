import { Document, NodeIO } from '@gltf-transform/core';
import { mkdir } from 'node:fs/promises';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, simplifyPrimitive, weld } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';

await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const targets = { shrub_01: 1500, shrub_02: 1900, shrub_04: 1500 };

function components(indices, vertexCount) {
  const parents = Array.from({ length: vertexCount }, (_, index) => index);
  const find = index => { while (parents[index] !== index) { parents[index] = parents[parents[index]]; index = parents[index]; } return index; };
  for (let index = 0; index < indices.length; index += 3) {
    const root = find(indices[index]);
    parents[find(indices[index + 1])] = root; parents[find(indices[index + 2])] = root;
  }
  const groups = new Map();
  for (let index = 0; index < indices.length; index += 3) {
    const root = find(indices[index]);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(indices[index], indices[index + 1], indices[index + 2]);
  }
  return [...groups.values()];
}

function plantsOf(document) {
  const node = document.getRoot().listNodes().find(item => item.getMesh());
  const primitive = node.getMesh().listPrimitives()[0];
  const groups = components(primitive.getIndices().getArray(), primitive.getAttribute('POSITION').getCount());
  return [{ node, primitive, groups, offset: node.getTranslation() }];
}

for (const [asset, triangles] of Object.entries(targets)) {
  const source = await io.read(`.asset-sources/${asset}/model.gltf`);
  const output = new Document();
  const buffer = output.createBuffer();
  const scene = output.createScene(asset);
  const sourceMaterial = source.getRoot().listMaterials()[0];
  const material = output.createMaterial(asset)
    .setBaseColorTexture(output.createTexture('diffuse').setImage(sourceMaterial.getBaseColorTexture().getImage()).setMimeType('image/jpeg'))
    .setNormalTexture(output.createTexture('normal').setImage(sourceMaterial.getNormalTexture().getImage()).setMimeType('image/jpeg'))
    .setAlphaMode('MASK').setAlphaCutoff(0.5).setDoubleSided(true).setRoughnessFactor(0.82).setMetallicFactor(0);
  const plants = asset === 'shrub_02' ? source.getRoot().listNodes().filter(node => node.getMesh()).map(node => ({ node, primitive: node.getMesh().listPrimitives()[0], groups: [Array.from(node.getMesh().listPrimitives()[0].getIndices().getArray())], offset: node.getTranslation() })) : plantsOf(source);
  const groupedByX = asset === 'shrub_02' ? plants : mergeClusters(plants, asset === 'shrub_01' ? 5 : 4);
  let total = 0;
  groupedByX.forEach((plant, plantIndex) => {
    const positions = plant.primitive.getAttribute('POSITION'), normals = plant.primitive.getAttribute('NORMAL'), uvs = plant.primitive.getAttribute('TEXCOORD_0');
    const indices = plant.groups.flat();
    const remap = new Map(), pos = [], nor = [], uv = [], index = [];
    const inFlower = (vertices) => {
      if (asset !== 'shrub_01') return false;
      let u = 0, v = 0;
      for (const vertex of vertices) { const [tu, tv] = uvs.getElement(vertex, [0, 0]); u += tu / 3; v += tv / 3; }
      // The atlas keeps the white flower heads and their stalks in the upper-left corner; hazel carries leaves in summer.
      return v < 0.22 && ((u > 0.2 && u < 0.45) || (u > 0.8 && v < 0.17));
    };
    for (let corner = 0; corner < indices.length; corner += 3) {
      if (inFlower(indices.slice(corner, corner + 3))) continue;
      for (const vertex of indices.slice(corner, corner + 3)) {
        if (!remap.has(vertex)) {
          remap.set(vertex, remap.size);
          pos.push(...positions.getElement(vertex, [0, 0, 0]).map((value, axis) => value + plant.offset[axis]));
          nor.push(...normals.getElement(vertex, [0, 0, 0]));
          uv.push(...uvs.getElement(vertex, [0, 0]));
        }
        index.push(remap.get(vertex));
      }
    }
    let minY = Infinity, maxY = -Infinity;
    for (let vertex = 0; vertex < pos.length; vertex += 3) { minY = Math.min(minY, pos[vertex + 1]); maxY = Math.max(maxY, pos[vertex + 1]); }
    let cx = 0, cz = 0, count = 0;
    for (let vertex = 0; vertex < pos.length; vertex += 3) if (pos[vertex + 1] < minY + (maxY - minY) * 0.06) { cx += pos[vertex]; cz += pos[vertex + 2]; count++; }
    cx /= count; cz /= count;
    for (let vertex = 0; vertex < pos.length; vertex += 3) { pos[vertex] -= cx; pos[vertex + 1] -= minY; pos[vertex + 2] -= cz; }
    const primitive = output.createPrimitive().setMaterial(material)
      .setAttribute('POSITION', output.createAccessor().setType('VEC3').setArray(new Float32Array(pos)).setBuffer(buffer))
      .setAttribute('NORMAL', output.createAccessor().setType('VEC3').setArray(new Float32Array(nor)).setBuffer(buffer))
      .setAttribute('TEXCOORD_0', output.createAccessor().setType('VEC2').setArray(new Float32Array(uv)).setBuffer(buffer))
      .setIndices(output.createAccessor().setType('SCALAR').setArray(new Uint32Array(index)).setBuffer(buffer));
    const mesh = output.createMesh(`${asset}_${plantIndex}`).addPrimitive(primitive);
    scene.addChild(output.createNode(`${asset}_${plantIndex}`).setMesh(mesh));
    total += index.length / 3;
  });
  await output.transform(weld());
  const before = total;
  for (const mesh of output.getRoot().listMeshes()) for (const primitive of mesh.listPrimitives()) {
    const current = primitive.getIndices().getCount() / 3;
    simplifyPrimitive(primitive, { simplifier: MeshoptSimplifier, ratio: Math.min(1, triangles / current), error: 0.04, lockBorder: false });
  }
  await output.transform(dedup(), prune());
  await mkdir(`public/assets/${asset}`, { recursive: true });
  await io.write(`public/assets/${asset}/model.glb`, output);
  const after = output.getRoot().listMeshes().flatMap(mesh => mesh.listPrimitives()).reduce((sum, primitive) => sum + primitive.getIndices().getCount() / 3, 0);
  console.log(`${asset}: ${output.getRoot().listMeshes().length} plants, ${before.toLocaleString()} -> ${after.toLocaleString()} triangles`);
}

function mergeClusters(parts, wanted) {
  // Split one packed mesh into the requested number of plants by sorting island x positions into equal-width bins.
  const all = parts.flatMap(part => part.groups.map(group => ({ part, group })));
  const positions = parts[0].primitive.getAttribute('POSITION');
  const centres = all.map(({ group }) => { let sum = 0; for (const vertex of group) sum += positions.getElement(vertex, [0, 0, 0])[0]; return sum / group.length; });
  const sorted = [...centres].sort((first, second) => first - second);
  const gaps = sorted.slice(1).map((value, index) => ({ gap: value - sorted[index], at: (value + sorted[index]) / 2 })).sort((first, second) => second.gap - first.gap).slice(0, wanted - 1).map(item => item.at).sort((first, second) => first - second);
  const bins = Array.from({ length: wanted }, () => ({ node: parts[0].node, primitive: parts[0].primitive, offset: parts[0].offset, groups: [] }));
  all.forEach(({ group }, index) => bins[gaps.filter(edge => centres[index] > edge).length].groups.push(group));
  return bins;
}
