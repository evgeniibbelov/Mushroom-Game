import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../public/assets/', import.meta.url));
const sourceRoot = fileURLToPath(new URL('../.asset-sources/', import.meta.url));
const records = [];

async function json(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response.json();
}

async function download(url, relative, expectedSize, base = root) {
  const destination = join(base, relative);
  await mkdir(dirname(destination), { recursive: true });
  try {
    const existing = await readFile(destination);
    if (existing.length === expectedSize) return;
  } catch {}
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (expectedSize && bytes.length !== expectedSize) throw new Error(`Incomplete download: ${relative}`);
  await writeFile(destination, bytes);
  console.log(`${relative}: ${(bytes.length / 1048576).toFixed(1)} MB`);
}

for (const asset of ['tree_small_02', 'fern_02', 'garden_gloves_01', 'wicker_basket_01', 'street_rat', 'shrub_01', 'shrub_04', 'shrub_02', 'pine_tree_01', 'pine_sapling_small']) {
  const manifest = await json(`https://api.polyhaven.com/files/${asset}`);
  const model = manifest.gltf['1k'].gltf;
  await download(model.url, `${asset}/model.gltf`, model.size, sourceRoot);
  await Promise.all(Object.entries(model.include).map(([relative, file]) =>
    download(file.url, `${asset}/${relative}`, file.size, sourceRoot),
  ));
  records.push({ asset, source: `https://polyhaven.com/a/${asset}`, license: 'CC0-1.0', url: model.url });
}

for (const asset of ['forest_floor', 'brown_mud_leaves_01']) {
  const manifest = await json(`https://api.polyhaven.com/files/${asset}`);
  for (const map of ['Diffuse', 'nor_gl']) {
    const file = manifest[map]['1k'].jpg;
    await download(file.url, `${asset}/${map}.jpg`, file.size);
  }
  records.push({ asset, source: `https://polyhaven.com/a/${asset}`, license: 'CC0-1.0' });
}

await writeFile(join(root, 'sources.json'), `${JSON.stringify(records, null, 2)}\n`);
console.log('Asset downloads complete.');