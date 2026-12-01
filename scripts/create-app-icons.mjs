import { mkdir, writeFile, copyFile, readdir, readFile } from 'node:fs/promises';
import { PNG } from 'pngjs';

const directory = new URL('../public/app-icons/', import.meta.url);
await mkdir(directory, { recursive: true });
await copyFile(new URL('../ASSET_CREDITS.md', import.meta.url), new URL('../public/ASSET_CREDITS.md', import.meta.url));
const notices = [];
for (const name of ['three', 'lucide', '@dimforge/rapier3d-compat', 'fflate', 'workbox-core', 'workbox-precaching', 'workbox-routing', 'workbox-strategies', 'workbox-expiration', 'workbox-cacheable-response', 'workbox-window']) {
  const packageDirectory = new URL(`../node_modules/${name}/`, import.meta.url);
  const license = (await readdir(packageDirectory)).find(filename => /^(license|copying)([.-]|$)/i.test(filename));
  let text;
  if (license) text = await readFile(new URL(license, packageDirectory), 'utf8');
  else if (name === '@dimforge/rapier3d-compat') {
    const licenseDirectory = new URL('../public/licenses/', import.meta.url); await mkdir(licenseDirectory, { recursive: true });
    const destination = new URL('rapier-APACHE-2.0.txt', licenseDirectory);
    try { text = await readFile(destination, 'utf8'); }
    catch {
      const response = await fetch('https://www.apache.org/licenses/LICENSE-2.0.txt');
      if (!response.ok) throw new Error(`Apache license download: ${response.status}`);
      text = await response.text(); await writeFile(destination, text);
    }
  } else throw new Error(`Missing redistribution license for ${name}`);
  notices.push(`${name}\n${text}`);
}
await writeFile(new URL('../public/THIRD-PARTY-NOTICES.txt', import.meta.url), notices.join('\n\n--------------------\n\n'));
for (const size of [180, 192, 512]) {
  const image = new PNG({ width: size, height: size });
  for (let row = 0; row < size; row++) for (let column = 0; column < size; column++) {
    const horizontal = column / size, vertical = row / size;
    let color = [21, 57, 44];
    if (vertical > 0.75 && vertical < 0.79 && horizontal > 0.23 && horizontal < 0.77) color = [117, 152, 86];
    if (horizontal > 0.45 && horizontal < 0.55 && vertical > 0.43 && vertical < 0.76) color = [239, 230, 199];
    if (((horizontal - 0.5) / 0.3) ** 2 + ((vertical - 0.43) / 0.24) ** 2 < 1 && vertical < 0.47) color = [197, 78, 56];
    if (vertical > 0.435 && vertical < 0.48 && horizontal > 0.2 && horizontal < 0.8) color = [242, 231, 197];
    for (const [spotX, spotY] of [[0.38, 0.31], [0.57, 0.28], [0.65, 0.38], [0.47, 0.4]]) if (Math.hypot(horizontal - spotX, vertical - spotY) < 0.025) color = [248, 242, 219];
    const offset = (row * size + column) * 4;
    image.data[offset] = color[0]; image.data[offset + 1] = color[1]; image.data[offset + 2] = color[2]; image.data[offset + 3] = 255;
  }
  await writeFile(new URL(`icon-${size}.png`, directory), PNG.sync.write(image));
}
console.log('Generated local app icons.');