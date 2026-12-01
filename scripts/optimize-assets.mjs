import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, simplifyPrimitive, weld } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';

await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const input = '.asset-sources/tree_small_02/model.gltf';
const document = await io.read(input);
const triangles = () => document.getRoot().listMeshes().flatMap(mesh => mesh.listPrimitives())
  .reduce((total, primitive) => total + (primitive.getIndices()?.getCount() ?? 0) / 3, 0);
const before = triangles();
await document.transform(weld());
for (const mesh of document.getRoot().listMeshes()) for (const primitive of mesh.listPrimitives()) {
  const trunk = primitive.getMaterial()?.getName().includes('trunk');
  simplifyPrimitive(primitive, { simplifier: MeshoptSimplifier, ratio: trunk ? 0.015 : 0.006, error: trunk ? 0.002 : 0.06, lockBorder: !!trunk });
}
await document.transform(dedup(), prune());
await io.write('tests/fixtures/tree_small_02/tree.glb', document);
console.log(`Tree: ${before.toLocaleString()} -> ${triangles().toLocaleString()} triangles`);

for (const asset of process.argv.includes('--tree-only') ? [] : ['garden_gloves_01', 'wicker_basket_01', 'street_rat', 'fern_02']) {
  const model = await io.read(`.asset-sources/${asset}/model.gltf`);
  if (asset === 'garden_gloves_01') {
    const primitive = model.getRoot().listMeshes()[0].listPrimitives()[0];
    const positions = primitive.getAttribute('POSITION');
    const indices = primitive.getIndices();
    const parents = Array.from({ length: positions.getCount() }, (_, index) => index);
    function find(index) {
      while (parents[index] !== index) { parents[index] = parents[parents[index]]; index = parents[index]; }
      return index;
    }
    const coordinates = new Map();
    const point = [0, 0, 0];
    for (let index = 0; index < positions.getCount(); index++) {
      positions.getElement(index, point);
      const key = point.map(value => Math.round(value * 100000)).join(',');
      const previous = coordinates.get(key);
      if (previous !== undefined) parents[find(index)] = find(previous);
      coordinates.set(key, index);
    }
    for (let index = 0; index < indices.getCount(); index += 3) {
      const root = find(indices.getScalar(index));
      parents[find(indices.getScalar(index + 1))] = root;
      parents[find(indices.getScalar(index + 2))] = root;
    }
    const components = new Map();
    for (let index = 0; index < indices.getCount(); index += 3) {
      const root = find(indices.getScalar(index));
      if (!components.has(root)) components.set(root, []);
      components.get(root).push(indices.getScalar(index), indices.getScalar(index + 1), indices.getScalar(index + 2));
    }
    const parts = [...components.values()].sort((first, second) => second.length - first.length);
    console.log(`Glove connected components: ${parts.slice(0, 5).map(part => part.length / 3).join(', ')}`);
    const candidates = parts.filter(part => part.length > indices.getCount() * 0.2);
    const meanHeight = part => part.reduce((total, vertex) => { positions.getElement(vertex, point); return total + point[1]; }, 0) / part.length;
    candidates.sort((first, second) => meanHeight(second) - meanHeight(first));
    primitive.setIndices(model.createAccessor().setType('SCALAR').setArray(new Uint16Array(candidates[0])).setBuffer(indices.getBuffer()));
    await model.transform(prune());
  }
  console.log(`${asset}: ${model.getRoot().listNodes().map(node => node.getName()).join(', ')}`);
  await io.write(`public/assets/${asset}/model.glb`, model);
}