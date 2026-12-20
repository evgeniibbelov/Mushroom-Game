// Downloads licence-checked savanna animal recordings from Wikimedia Commons into public/assets/audio/.
// Only CC0 / public domain / CC-BY (any version) are accepted; anything else is skipped. Downloads are untrusted data:
// they go into a fresh temp dir and are only passed to ffmpeg (never executed); the game ships the trimmed result.
import { mkdir, writeFile, readFile, mkdtemp, rm, stat } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const directory = new URL('../public/assets/audio/', import.meta.url);
await mkdir(directory, { recursive: true });
let records = [];
try { records = JSON.parse(await readFile(new URL('sources.json', directory), 'utf8')); } catch {}
const allowed = /^(CC0|Public domain|PD|CC[ -]BY[ -][0-9.]+$)/i; // excludes CC BY-SA and anything with extra terms
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const strip = html => String(html ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const hasFfmpeg = (() => { try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); return true; } catch { return false; } })();

// kind = key in animalRecordings (SavannaKind); start/seconds = excerpt window.
const libraryCredit = "British Library (Wildlife Sound Recording Society collection), via Wikimedia Commons";
const clips = [
  { kind: 'elephant', title: 'File:Elephant voice - trumpeting.ogg', start: 0, seconds: 6 },
  { kind: 'baboon', title: 'File:Yellow Baboon (Papio cynocephalus) (W PAPIO CYNOCEPHALUS R1 C1).ogg', start: 0, seconds: 14 },
  { kind: 'impala', title: 'File:Impala (Aepyceros melampus) (W1CDR0000514 BD37).ogg', start: 0, seconds: 14 },
  { kind: 'hyena', title: 'File:Giggling call of a spotted hyena (Crocuta crocuta) - 1472-6785-10-9-S2.oga', start: 0, seconds: 8 },
];

async function metadata(title) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const api = new URL('https://commons.wikimedia.org/w/api.php');
    api.search = new URLSearchParams({ action: 'query', titles: title, prop: 'imageinfo', iiprop: 'url|extmetadata', format: 'json' });
    const text = await (await fetch(api, { headers: { 'User-Agent': 'UnderstoryAssetDownloader/1.0' } })).text();
    try { return Object.values(JSON.parse(text).query.pages)[0].imageinfo?.[0]; } catch { await sleep(8000); }
  }
}

for (const clip of clips) {
  const out = new URL(`savanna-${clip.kind}.mp3`, directory);
  try { if ((await stat(out)).size > 1024) { console.log(`Have ${clip.kind}`); continue; } } catch {}
  const info = await metadata(clip.title);
  if (!info) { console.log(`SKIP ${clip.kind}: no metadata`); continue; }
  const meta = info.extmetadata, license = strip(meta.LicenseShortName?.value);
  if (!allowed.test(license)) { console.log(`SKIP ${clip.kind}: licence ${license}`); continue; }
  if (!hasFfmpeg) { console.log(`SKIP ${clip.kind}: ffmpeg missing`); continue; }
  const temp = await mkdtemp(join(tmpdir(), 'savanna-audio-'));
  try {
    const sourceUrl = new URL(info.url); sourceUrl.search = '';
    const response = await fetch(sourceUrl, { headers: { 'User-Agent': 'UnderstoryAssetDownloader/1.0' } });
    if (!response.ok) throw new Error(`${clip.kind}: ${response.status}`);
    const raw = join(temp, 'download.bin');
    await writeFile(raw, new Uint8Array(await response.arrayBuffer()));
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-ss', String(clip.start), '-t', String(clip.seconds), '-i', raw, '-ac', '1', '-ar', '32000', '-af', 'afade=t=in:d=0.02,afade=t=out:st=' + Math.max(0, clip.seconds - 0.3) + ':d=0.3', '-b:a', '64k', fileURLToPath(out)]);
    const record = { kind: clip.kind, file: `savanna-${clip.kind}.mp3`, title: clip.title, source: info.descriptionurl, url: info.url, artist: strip(meta.Artist?.value) || libraryCredit, license, licenseUrl: meta.LicenseUrl?.value, changes: `Trimmed to ${clip.seconds}s from ${clip.start}s, mono, MP3 64 kbps transcode.` };
    records = records.filter(existing => existing.file !== record.file); records.push(record);
    await writeFile(new URL('sources.json', directory), `${JSON.stringify(records, null, 2)}\n`);
    console.log(`Downloaded ${clip.kind} (${license})`);
  } finally { await rm(temp, { recursive: true, force: true }); }
  await sleep(1500);
}
