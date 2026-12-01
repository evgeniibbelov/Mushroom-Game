import { mkdir, writeFile, readFile, stat } from 'node:fs/promises';

const directory = new URL('../public/assets/audio/', import.meta.url);
await mkdir(directory, { recursive: true });
let records = [];
try { records = JSON.parse(await readFile(new URL('sources.json', directory), 'utf8')); } catch {}
async function download(url, filename) {
  const destination = new URL(filename, directory);
  try { if ((await stat(destination)).size > 1024) return; } catch {}
  const response = await fetch(url, { headers: { 'User-Agent': 'UnderstoryAssetDownloader/1.0' } });
  if (!response.ok) throw new Error(`Audio ${filename}: ${response.status}`);
  await writeFile(destination, new Uint8Array(await response.arrayBuffer()));
}
async function save(record) {
  records = records.filter(existing => existing.kind !== record.kind); records.push(record);
  await writeFile(new URL('sources.json', directory), `${JSON.stringify(records, null, 2)}\n`);
}
for (const [kind, title] of [
  ['red-deer', 'File:Hirsch roehrt.ogg'],
  ['roe-deer', 'File:Male roe deer growl.ogg'],
  ['bear', 'File:Yellowstone sound library - Grizzly Bears Roar - 001.mp3'],
  ['wolf', 'File:Wolf howls.ogg'],
  ['elk', 'File:Moose mate.ogg'],
  ['fox', 'File:Red Fox (Vulpes vulpes) (W1CDR0001529 BD12).ogg'],
  ['blackbird', 'File:Turdus merula 2.ogg'],
  ['robin', 'File:Erithacus rubecula - European Robin XC473253.mp3'],
  ['great-tit', 'File:Parus major - Great Tit XC129643.ogg'],
  ['jay', 'File:Garrulus glandarius - Eurasian Jay XC493584.mp3'],
  ['woodpecker', 'File:Dendrocopos major - Great Spotted Woodpecker XC542957.mp3'],
]) {
  const api = new URL('https://commons.wikimedia.org/w/api.php');
  api.search = new URLSearchParams({ action: 'query', titles: title, prop: 'imageinfo', iiprop: 'url|extmetadata', format: 'json' });
  const existing = records.find(record => record.kind === kind && record.title === title);
  let file;
  if (existing?.metadata) file = { url: existing.url, descriptionurl: existing.source, extmetadata: existing.metadata };
  else {
    const response = await fetch(api);
    if (!response.ok) throw new Error(`Metadata: ${response.status}`);
    const metadata = await response.json();
    file = Object.values(metadata.query.pages)[0].imageinfo[0];
  }
  const extension = title.endsWith('.mp3') ? 'mp3' : 'ogg';
  const sourceUrl = new URL(file.url); sourceUrl.search = '';
  await download(sourceUrl, `${kind}.${extension}`);
  await save({ kind, title, source: file.descriptionurl, url: file.url, metadata: file.extmetadata, changes: 'Runtime excerpt, peak normalization and edge fades; source file unmodified.' });
  console.log(`Downloaded ${kind}`);
}
for (const recording of [
  { kind: 'squirrel', title: 'SquirrelFussingOct13th2015.WAV', artist: 'kvgarlic', license: 'CC0-1.0', licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/', source: 'https://freesound.org/people/kvgarlic/sounds/324917/', url: 'https://cdn.freesound.org/previews/324/324917_1050391-hq.mp3', note: 'Field-recorded fox squirrel used as a game audio proxy for the red squirrel model.' },
  { kind: 'wild-boar', title: 'wild boar squeak field recording with tascam dr-70d & Rode NTG4+', artist: 'Garuda1982', license: 'CC0-1.0', licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/', source: 'https://freesound.org/people/Garuda1982/sounds/425241/', url: 'https://cdn.freesound.org/previews/425/425241_2061858-hq.mp3' },
  { kind: 'hare', title: 'Rabbit 3', artist: 'quetzalcontla', license: 'CC-BY-4.0', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/', source: 'https://freesound.org/people/quetzalcontla/sounds/397312/', url: 'https://cdn.freesound.org/previews/397/397312_241103-hq.mp3', note: 'Real rabbit growl used as a hare audio proxy; not an authenticated European-hare recording.' },
  { kind: 'rodent', title: 'Rats Gnawing, Scratching, Squeaking and Scuttling', artist: 'iainmccurdy', license: 'CC-BY-4.0', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/', source: 'https://freesound.org/people/iainmccurdy/sounds/640245/', url: 'https://cdn.freesound.org/previews/640/640245_3655844-hq.mp3' },
]) {
  await download(recording.url, `${recording.kind}.mp3`);
  await save({ ...recording, changes: 'MP3 preview; runtime excerpt, peak normalization and edge fades.' });
  console.log(`Downloaded ${recording.kind}`);
}
await writeFile(new URL('sources.json', directory), `${JSON.stringify(records, null, 2)}\n`);
console.log('Saved audio attribution.');