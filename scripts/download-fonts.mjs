import { mkdir, writeFile } from 'node:fs/promises';

const directory = new URL('../public/assets/fonts/', import.meta.url);
await mkdir(directory, { recursive: true });
const fonts = [
  ['dm-sans.ttf', 'https://fonts.gstatic.com/s/dmsans/v17/rP2tp2ywxg089UriI5-g4vlH9VoD8CmcqZG40F9JadbnoEwAopxhTg.ttf'],
  ['dm-sans-medium.ttf', 'https://fonts.gstatic.com/s/dmsans/v17/rP2tp2ywxg089UriI5-g4vlH9VoD8CmcqZG40F9JadbnoEwAkJxhTg.ttf'],
  ['newsreader.ttf', 'https://fonts.gstatic.com/s/newsreader/v26/cY9qfjOCX1hbuyalUrK49dLac06G1ZGsZBtoBCzBDXXD9JVF438weI_ADA.ttf'],
  ['DM-Sans-OFL.txt', 'https://raw.githubusercontent.com/google/fonts/main/ofl/dmsans/OFL.txt'],
  ['Newsreader-OFL.txt', 'https://raw.githubusercontent.com/google/fonts/main/ofl/newsreader/OFL.txt'],
];
for (const [name, url] of fonts) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status}: ${url}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  await writeFile(new URL(name, directory), bytes);
  console.log(`${name}: ${bytes.length} bytes`);
}