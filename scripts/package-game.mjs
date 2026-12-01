import { mkdir, readFile, writeFile, readdir, cp, rm } from 'node:fs/promises';
import { resolve, relative, join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, serialize } from 'parse5';
import postcss from 'postcss';
import valueParser from 'postcss-value-parser';
import { build } from 'esbuild';
import { zipSync } from 'fflate';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = resolve(root, 'dist');
const releases = resolve(root, 'releases');
const output = join(releases, 'Understory');
const web = join(output, 'web');
await mkdir(output, { recursive: true });
await rm(web, { recursive: true, force: true });
await cp(dist, web, { recursive: true });

async function files(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  return (await Promise.all(entries.map(entry => entry.isDirectory() ? files(join(directory, entry.name)) : join(directory, entry.name)))).flat();
}
const types = { '.glb': 'model/gltf-binary', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.json': 'application/json', '.txt': 'text/plain', '.md': 'text/plain' };
const embedded = {};
for (const path of await files(dist)) {
  const key = '/' + relative(dist, path).split('\\').join('/');
  if (!key.startsWith('/assets/') && !key.startsWith('/app-icons/')) continue;
  const extension = extname(path);
  if (extension === '.js' || extension === '.css') continue;
  embedded[key] = `data:${types[extension] ?? 'application/octet-stream'};base64,${(await readFile(path)).toString('base64')}`;
}

const document = parse(await readFile(join(dist, 'index.html'), 'utf8'));
const nodes = [];
function visit(node) { nodes.push(node); for (const child of node.childNodes ?? []) visit(child); }
visit(document);
const attribute = (node, name) => node.attrs?.find(attr => attr.name === name)?.value;
const remove = node => { const siblings = node.parentNode?.childNodes; if (siblings) siblings.splice(siblings.indexOf(node), 1); };
const content = (tagName, text) => {
  const node = { nodeName: tagName, tagName, attrs: [], namespaceURI: 'http://www.w3.org/1999/xhtml', childNodes: [] };
  node.childNodes.push({ nodeName: '#text', value: text, parentNode: node }); return node;
};
const head = nodes.find(node => node.tagName === 'head'), body = nodes.find(node => node.tagName === 'body');
let entry;
for (const node of nodes) {
  if (node.tagName === 'script') {
    if (attribute(node, 'type') === 'module') entry = attribute(node, 'src');
    remove(node);
  }
  if (node.tagName !== 'link') continue;
  const relationship = attribute(node, 'rel');
  if (relationship === 'manifest' || relationship === 'modulepreload') { remove(node); continue; }
  const href = attribute(node, 'href');
  if (relationship === 'stylesheet') {
    const sheet = postcss.parse(await readFile(resolve(dist, href.replace(/^\//, '')), 'utf8'));
    sheet.walkDecls(declaration => {
      const value = valueParser(declaration.value);
      value.walk(part => {
        if (part.type !== 'function' || part.value !== 'url') return;
        const source = part.nodes.find(child => child.type === 'string' || child.type === 'word');
        if (!source) return;
        const absolute = '/' + relative(dist, resolve(dirname(resolve(dist, href.replace(/^\//, ''))), source.value)).split('\\').join('/');
        const replacement = embedded[source.value] ?? embedded[absolute];
        if (replacement) { source.type = 'string'; source.quote = '"'; source.value = replacement; }
      });
      declaration.value = value.toString();
    });
    const style = content('style', sheet.toString()); style.parentNode = head; head.childNodes.push(style); remove(node);
  } else if (embedded[href]) node.attrs.find(attr => attr.name === 'href').value = embedded[href];
}
if (!entry) throw new Error('Production entry script not found');
const script = await build({ entryPoints: [resolve(dist, entry.replace(/^\//, ''))], bundle: true, write: false, format: 'iife', minify: true, target: ['es2022'], logLevel: 'silent' });
const bootstrap = `(()=>{const assets=${JSON.stringify(embedded)};const resolveAsset=value=>{if(typeof value!=='string')return value;if(assets[value])return assets[value];try{const path=new URL(value,location.href).pathname;const index=path.indexOf('/assets/');const key=index>=0?path.slice(index):path;return assets[key]??value;}catch{return value;}};const NativeRequest=window.Request;window.Request=class extends NativeRequest{constructor(input,options){super(typeof input==='string'?resolveAsset(input):input,options);}};const nativeFetch=window.fetch.bind(window);window.fetch=(input,options)=>nativeFetch(typeof input==='string'?resolveAsset(input):input,options);const descriptor=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');if(descriptor?.set)Object.defineProperty(HTMLImageElement.prototype,'src',{...descriptor,set(value){descriptor.set.call(this,resolveAsset(value));}});})();`;
const inline = content('script', (bootstrap + '\n' + script.outputFiles[0].text).replace(/<\/script/gi, '<\\/script'));
inline.parentNode = body; body.childNodes.push(inline);
const standalonePath = join(output, 'Understory-Standalone.html');
const thirdParty = await readFile(join(dist, 'THIRD-PARTY-NOTICES.txt'), 'utf8');
const credits = await readFile(join(root, 'ASSET_CREDITS.md'), 'utf8');
await writeFile(standalonePath, serialize(document) + '\n<!--\n' + (credits + '\n\n' + thirdParty).replace(/-->/g, '-- >') + '\n-->\n');

const instructions = `UNDERSTORY - SHAREABLE GAME\n\nWINDOWS AND macOS: NO INSTALLATION OR SERVER REQUIRED\nOpen Understory-Standalone.html in a current Chrome, Edge, Firefox or Safari browser.\nAll game code, models, textures, fonts and sounds are embedded in that file.\nYou can share just that HTML file together with ASSET_CREDITS.md. Internet is not\nneeded to play. Browser file-origin storage may limit saved history.\n\niPHONE, iPAD AND ANDROID\nPublish the CONTENTS of the web folder at the root of an HTTPS website, then send\nthat real website link. Any static HTTPS host works; no server code or database\nis required. Open it in Safari on iOS or Chrome on Android. On iOS use Share >\nAdd to Home Screen; on Android use the browser's Install/Add to Home Screen.\nThe installable web edition works on Windows and macOS too. After the first\nsuccessful online load and offline-cache installation it can run offline.\nDo not use localhost as a public share link: localhost refers to each recipient's\nown device. Mobile file preview apps do not reliably execute standalone HTML;\nuse the HTTPS web edition on phones and tablets.\n\nHOSTING\nUpload all files inside web/ without changing the folder structure. Serve from\nthe website root, not a subdirectory. HTTPS is required for installation/offline\ncaching, except on localhost during testing. The web edition does not require\nNode.js, npm, Vite or the source project on recipients' devices.\n\nREQUIREMENTS AND LIMITATIONS\nA current browser with WebGL 2 and WebAssembly. Touch controls are included.\nThis package is a standalone HTML game plus an installable web app, NOT signed\nWindows/macOS/iOS/Android native installers. Physical iOS/Android hardware\ncompatibility and performance are not certified by desktop browser emulation.\n\nCONTROLS\nDesktop: Begin/Resume captures mouse; WASD or mouse wheel walks, left click\ninteracts through the finder, Tab releases cursor/pauses, Escape pauses, V toggles\nsound. Mobile: use the visible movement/action controls and drag to look.\n\nSAFETY\nThis is a fictional game, not a mushroom-foraging guide. Never use it to identify\nreal mushrooms for eating.\n\nCREDITS\nSee ASSET_CREDITS.md and web/assets/sources.json and web/assets/audio/sources.json.\nAll referenced source/license information is included.\n`;
await writeFile(join(output, 'START-HERE.txt'), instructions);
await cp(join(root, 'ASSET_CREDITS.md'), join(output, 'ASSET_CREDITS.md'));
await writeFile(join(output, 'THIRD-PARTY-NOTICES.txt'), thirdParty);
const archive = {};
for (const path of await files(output)) {
  const name = 'Understory/' + relative(output, path).split('\\').join('/');
  archive[name] = [new Uint8Array(await readFile(path)), { level: /\.(html|js|css|json|txt|md|webmanifest)$/.test(path) ? 6 : 0 }];
}
const zip = zipSync(archive);
const zipPath = join(releases, 'Understory-Shareable.zip'); await writeFile(zipPath, zip);
console.log(`Standalone: ${standalonePath}`);
console.log(`Web/PWA: ${web}`);
console.log(`Shareable ZIP: ${zipPath} (${(zip.length / 1048576).toFixed(1)} MB)`);