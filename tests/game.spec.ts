import { expect, test } from '@playwright/test';
import { PNG } from 'pngjs';
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Page, TestInfo } from '@playwright/test';

async function snapshot(page: Page, info: TestInfo, name: string, checkForest = true) {
  const session = await page.context().newCDPSession(page);
  const capture = await session.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false, fromSurface: true });
  await session.detach();
  const image = Buffer.from(capture.data, 'base64');
  await writeFile(info.outputPath(`${name}.png`), image);
  const pixels = PNG.sync.read(image);
  const colors = new Set<number>();
  let litPixels = 0;
  for (let offset = 0; offset < pixels.data.length; offset += 64) {
    const red = pixels.data[offset], green = pixels.data[offset + 1], blue = pixels.data[offset + 2];
    colors.add((red >> 3) * 1024 + (green >> 3) * 32 + (blue >> 3));
    if (red + green + blue > 45) litPixels++;
  }
  if (checkForest) expect(colors.size, 'Rendered forest should contain varied textured geometry').toBeGreaterThan(150);
  expect(litPixels, 'Canvas must not be blank or black').toBeGreaterThan(1000);
  return image;
}

async function start(page: Page) {
  await page.goto('/');
  await expect(page.locator('#start')).toBeEnabled({ timeout: 90000 });
  await page.locator('#start').click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'walking');
  if (!await page.evaluate(() => matchMedia('(pointer: coarse)').matches)) {
    await expect.poll(() => page.evaluate(() => document.pointerLockElement?.id)).toBe('forest');
    await expect(page.locator('#crosshair')).toBeVisible();
  }
}

async function inspect(page: Page, mobile: boolean) {
  await expect(page.locator('#inspect-button')).toBeVisible();
  if (mobile) await page.locator('#inspect-button').click();
  else { await page.mouse.down({ button: 'left' }); await page.mouse.up({ button: 'left' }); }
}

async function openBasket(page: Page, mobile: boolean) {
  if (mobile) await page.locator('#basket-button').click();
  else await page.keyboard.press('b');
}

async function pauseWalk(page: Page, mobile: boolean) {
  if (mobile) await page.locator('#pause-button').click();
  else await page.keyboard.press('Escape');
}

test('shareable standalone file starts and collects mushrooms completely offline', async ({ page, context, isMobile }, info) => {
  test.skip(process.env.UNDERSTORY_RELEASE_TEST !== '1', 'Run after npm run package with UNDERSTORY_RELEASE_TEST=1.');
  const errors: string[] = [], external: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => { if (/^https?:/.test(request.url())) external.push(request.url()); });
  await context.setOffline(true);
  await page.goto(pathToFileURL(resolve('releases/Understory/Understory-Standalone.html')).href);
  await expect(page.locator('#start')).toBeEnabled({ timeout: 90000 });
  await expect(page.locator('#animal-found-count')).toHaveText(/^0 \/ \d+$/);
  await page.locator('#start').click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'walking');
  await inspect(page, isMobile);
  await expect(page.locator('#keep')).toBeEnabled(); await page.locator('#keep').click();
  await expect(page.locator('#score-value')).toHaveText('10');
  await expect(page.locator('#basket-count')).toHaveText(/^1 \/ \d+$/);
  await snapshot(page, info, 'standalone-offline-game');
  expect(external).toEqual([]); expect(errors).toEqual([]);
});

test('installable web edition precaches models and starts again offline', async ({ page, context }, info) => {
  test.skip(process.env.UNDERSTORY_RELEASE_TEST !== '1', 'Run against the production preview after packaging.');
  const productionUrl = process.env.UNDERSTORY_RELEASE_URL ?? 'http://localhost:5174';
  await page.goto(productionUrl);
  await expect(page.locator('#start')).toBeEnabled({ timeout: 90000 });
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), { timeout: 90000 }).toBe(true);
  const cached = await page.evaluate(async () => {
    const keys = await caches.keys(), urls: string[] = [];
    for (const key of keys) for (const request of await (await caches.open(key)).keys()) urls.push(request.url);
    return urls;
  });
  expect(cached.some(url => url.includes('trees/oak/oak.glb'))).toBe(true);
  expect(cached.some(url => url.includes('/assets/audio/squirrel.mp3'))).toBe(true);
  const manifestUrl = await page.locator('link[rel=manifest]').getAttribute('href');
  expect(manifestUrl).toBeTruthy();
  await context.setOffline(true); await page.reload();
  await expect(page.locator('#start')).toBeEnabled({ timeout: 90000 });
  await expect(page.locator('#animal-found-count')).toHaveText(/^0 \/ \d+$/);
  await page.locator('#start').click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'walking');
  await snapshot(page, info, 'installed-web-game-offline');
});

test('animal counter and overview are visible before beginning the walk', async ({ page }, info) => {
  await page.goto('/');
  await expect(page.locator('#start')).toBeEnabled({ timeout: 90000 });
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'start');
  await expect(page.locator('#animal-scores')).toBeVisible();
  await expect(page.locator('#animal-found-count')).toHaveText(/^0 \/ \d+$/);
  await expect(page.locator('#animal-score-value')).toHaveText('0');
  await snapshot(page, info, 'animal-counter-before-start', false);
  await page.locator('#animal-scores').click();
  await expect(page.locator('#animal-overview')).toBeVisible();
  expect(await page.locator('.animal-score-row').count()).toBeGreaterThanOrEqual(22);
  await expect(page.locator('#animal-overview-resume')).toHaveText('Begin walk');
  expect(await page.evaluate(() => document.pointerLockElement === null)).toBe(true);
  await page.locator('#close-animal-overview').click();
  await expect(page.locator('#animal-overview')).toBeHidden();
  await expect(page.locator('#menu')).toBeVisible();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'start');
  await expect(page.locator('#animal-found-count')).toHaveText(/^0 \/ \d+$/);
});

test('bright idle finder identifies an animal on left click without pausing gameplay', async ({ page, isMobile }, info) => {
  test.skip(isMobile, 'This case verifies captured desktop mouse input.');
  await start(page);
  await page.mouse.move(1000, 450);
  // Something (a plant, a mushroom, a tree) may sit under the finder at the start spot: turn on the spot until it is idle.
  for (let turn = 0; turn < 16 && /target/.test(await page.locator('#crosshair').getAttribute('class') ?? ''); turn++) {
    await page.evaluate(() => { const player = (window as unknown as { __dbg: { player: { yaw: number; pitch: number; camera: { rotation: { set(x: number, y: number, z: number): void } } } } }).__dbg.player; player.yaw += 0.8; player.pitch = 0.2; player.camera.rotation.set(player.pitch, player.yaw, 0); });
    await page.waitForTimeout(150);
  }
  await expect(page.locator('#crosshair')).not.toHaveClass(/target/);
  await expect.poll(() => page.locator('#crosshair').evaluate(node => getComputedStyle(node).borderTopColor)).toMatch(/^rgba?\(255, 255, 255/);
  const finder = await page.locator('#crosshair').evaluate(node => {
    const style = getComputedStyle(node);
    return { borderWidth: parseFloat(style.borderTopWidth), borderColor: style.borderTopColor, shadow: style.boxShadow, dot: getComputedStyle(node.firstElementChild!).backgroundColor };
  });
  expect(finder.borderWidth).toBeGreaterThanOrEqual(2);
  expect(finder.borderColor).toMatch(/^rgba?\(255, 255, 255/);
  expect(finder.shadow).not.toBe('none');
  expect(finder.dot).toBe('rgb(255, 255, 255)');
  await snapshot(page, info, 'bright-idle-finder');
  await page.evaluate(async () => {
    const worldPath = performance.getEntriesByType('resource').map(entry => entry.name).find(name => new URL(name).pathname === '/src/world.ts')!;
    const { ForestWorld } = await import(worldPath);
    ForestWorld.prototype.identifyAnimal = (_camera: unknown, point = { x: 0, y: 0 }) => {
      Reflect.set(window, 'animalIdentificationRay', { x: point.x, y: point.y });
      return { kind: 'hare', distance: 7 };
    };
  });
  await page.mouse.down({ button: 'left' }); await page.mouse.up({ button: 'left' });
  expect(await page.evaluate(() => Reflect.get(window, 'animalIdentificationRay'))).toEqual({ x: 0, y: 0 });
  await expect(page.locator('#animal-identification')).toBeVisible();
  await expect(page.locator('#animal-identification-name')).toHaveText('European hare');
  await expect(page.locator('#animal-identification-distance')).toHaveText('7 m');
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'walking');
  expect(await page.evaluate(() => document.pointerLockElement?.id)).toBe('forest');
  await snapshot(page, info, 'animal-name-from-finder');
  await expect(page.locator('#animal-identification')).toBeHidden({ timeout: 7000 });
  await page.mouse.down({ button: 'left' }); await page.mouse.up({ button: 'left' });
  await expect(page.locator('#animal-identification')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#animal-identification')).toBeHidden();
});

test('forest map pauses play and fits desktop and mobile controls', async ({ page, isMobile }, info) => {
  await start(page);
  const basketBounds = (await page.locator('#basket-button').boundingBox())!;
  const scoreBounds = (await page.locator('#score-hud').boundingBox())!;
  await expect(page.locator('#score-hud #score-value')).toHaveText('0');
  await expect(page.locator('#basket-button #basket-count')).toHaveText(/^0 \/ \d+$/);
  await expect(page.locator('#basket-button #basket-weight')).toHaveText('0 g');
  const animalsBounds = (await page.locator('#animal-scores').boundingBox())!;
  // The top bar runs points, animals, then the baskets, side by side without overlapping.
  expect(scoreBounds.x + scoreBounds.width).toBeLessThanOrEqual(animalsBounds.x + 1);
  expect(animalsBounds.x + animalsBounds.width).toBeLessThanOrEqual(basketBounds.x + 1);
  expect(Math.abs(animalsBounds.y - basketBounds.y)).toBeLessThan(2);
  expect(animalsBounds.x).toBeGreaterThanOrEqual(0);
  expect(animalsBounds.y + animalsBounds.height).toBeLessThan(page.viewportSize()!.height / 2);
  expect(animalsBounds.width).toBeLessThanOrEqual(100);
  expect(animalsBounds.height).toBeLessThanOrEqual(44);
  await expect(page.locator('#animal-overview')).toBeHidden();
  await expect(page.locator('#animal-found-count')).toHaveText(/^\d+ \/ \d+$/);
  expect(await page.locator('.animal-score-row').count()).toBeGreaterThanOrEqual(22);
  await expect(page.locator('#minimap')).toBeVisible();
  const markerBefore = await page.locator('#minimap-player').getAttribute('style');
  await page.keyboard.down('w'); await page.waitForTimeout(600); await page.keyboard.up('w');
  await expect.poll(() => page.locator('#minimap-player').getAttribute('style')).not.toBe(markerBefore);
  await snapshot(page, info, 'live-minimap');
  await pauseWalk(page, isMobile);
  await expect(page.locator('#minimap')).toBeHidden();
  await expect(page.locator('#animal-scores')).toBeVisible();
  await page.locator('#animal-scores').click();
  await expect(page.locator('#animal-overview')).toBeVisible();
  await expect(page.locator('#animal-scores')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('.animal-score-row[data-kind=hare] .animal-score-progress')).toHaveText(/^\d+ \/ [1-9]\d*$/);
  await expect(page.locator('.animal-score-row[data-kind=squirrel] .animal-score-progress')).toHaveText(/^\d+ \/ [1-9]\d*$/);
  await expect(page.locator('.animal-score-row[data-kind=slug] .animal-score-progress')).toHaveText(/^\d+ \/ [1-9]\d*$/);
  await snapshot(page, info, 'closable-animal-overview', false);
  await page.locator('#close-animal-overview').click();
  await expect(page.locator('#animal-overview')).toBeHidden();
  await expect(page.locator('#animal-scores')).toHaveAttribute('aria-expanded', 'false');
  await page.locator('#animal-scores').click(); await page.keyboard.press('Escape');
  await expect(page.locator('#animal-overview')).toBeHidden();
  await page.locator('#animal-scores').click(); await page.locator('#animal-overview-resume').click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'walking');
  if (!isMobile) await expect.poll(() => page.evaluate(() => document.pointerLockElement?.id)).toBe('forest');
  await pauseWalk(page, isMobile);
  await page.locator('#basket-button').click();
  await expect(page.locator('#basket-panel')).toBeVisible();
  await page.locator('#close-basket').click();
  await pauseWalk(page, isMobile);
  await page.locator('#animal-scores').click();
  await expect(page.locator('#basket-panel')).toBeHidden();
  await expect(page.locator('#animal-overview')).toBeVisible();
  await page.locator('#close-animal-overview').click();
  await expect(page.locator('#menu')).toBeVisible();
  await page.locator('#map-button').click();
  await expect(page.locator('#map-panel')).toBeVisible();
  await expect(page.locator('#crosshair')).toBeHidden();
  expect(await page.locator('#map-markers [data-kind=wolf]').count(), 'wolf').toBeGreaterThan(0);
  expect(await page.locator('#map-markers [data-kind=bear]').count(), 'bear').toBeGreaterThan(0);
  expect(await page.locator('#map-markers [data-kind=hare]').count(), 'hare').toBeGreaterThan(0);
  expect(await page.locator('#map-markers [data-kind=red-deer]').count(), 'red-deer').toBeGreaterThan(0);
  expect(await page.locator('#map-markers [data-kind=roe-deer]').count(), 'roe-deer').toBeGreaterThan(0);
  expect(await page.locator('#map-markers [data-kind=wild-boar]').count(), 'wild-boar').toBeGreaterThan(0);
  expect(await page.locator('#map-markers [data-kind=rodent]').count(), 'rodent').toBeGreaterThan(0);
  expect(await page.locator('#map-markers [data-kind=slug]').count(), 'slug').toBeGreaterThan(0);
  expect(await page.locator('#map-markers [data-kind=orange-slug]').count(), 'orange-slug').toBeGreaterThan(0);
  expect(await page.locator('#map-markers [data-kind=squirrel]').count(), 'squirrel').toBeGreaterThan(0);
  for (const kind of ['blackbird', 'robin', 'great-tit', 'jay', 'woodpecker']) expect(await page.locator(`#map-markers [data-kind=${kind}]`).count(), kind).toBeGreaterThan(0);
  const firstPositions = await page.locator('#map-markers .map-marker:not(.map-player):not([data-kind=pond-turtle])').evaluateAll(markers => markers.map(marker => (marker as HTMLElement).style.cssText));
  expect(await page.evaluate(() => document.pointerLockElement === null)).toBe(true);
  const bounds = await page.locator('.map-surface').boundingBox();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  await snapshot(page, info, 'responsive-forest-map');
  await page.locator('#map-resume').click();
  await expect(page.locator('#map-panel')).toBeHidden();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'walking');
  await expect(page.locator('#crosshair')).toBeVisible();
  if (!isMobile) await expect.poll(() => page.evaluate(() => document.pointerLockElement?.id)).toBe('forest');
  await pauseWalk(page, isMobile);
  await page.locator('#reset').click();
  await pauseWalk(page, isMobile);
  await page.locator('#map-button').click();
  const nextPositions = await page.locator('#map-markers .map-marker:not(.map-player):not([data-kind=pond-turtle])').evaluateAll(markers => markers.map(marker => (marker as HTMLElement).style.cssText));
  expect(nextPositions).toHaveLength(firstPositions.length);
  // Nests, hills and frog ponds stay where they are; the animals are placed anew, so nearly every marker moves.
  const moved = nextPositions.filter((position, index) => position !== firstPositions[index]).length;
  expect(moved).toBeGreaterThan(nextPositions.length * 0.9);
});

test('natural animal recordings decode into audible normalized warning calls', async ({ page }) => {
  await page.goto('/');
  const clips = await page.evaluate(async () => {
    const soundModulePath = '/src/sound.ts';
    const { animalRecordings, extractAnimalCall } = await import(soundModulePath);
    const context = new OfflineAudioContext(2, 44100, 44100);
    return Promise.all(Object.entries(animalRecordings as Record<string, string>).map(async ([kind, url]) => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`${kind}: ${response.status}`);
      const recording = await context.decodeAudioData(await response.arrayBuffer());
      const call: AudioBuffer = extractAnimalCall(context, recording);
      let peak = 0, energy = 0;
      for (let channel = 0; channel < call.numberOfChannels; channel++) {
        for (const sample of call.getChannelData(channel)) { peak = Math.max(peak, Math.abs(sample)); energy += sample * sample; }
      }
      return { kind, duration: call.duration, source: recording.duration, peak, rms: Math.sqrt(energy / (call.length * call.numberOfChannels)), first: call.getChannelData(0)[0], last: call.getChannelData(0)[call.length - 1] };
    }));
  });
  expect(clips.length).toBeGreaterThanOrEqual(15);
  for (const clip of clips) {
    // A recording shorter than the two-second call window is used whole.
    expect(clip.duration, clip.kind).toBeGreaterThan(Math.min(1.9, clip.source - 0.01));
    expect(clip.duration, clip.kind).toBeLessThanOrEqual(2);
    expect(clip.peak, clip.kind).toBeGreaterThan(0.5);
    expect(clip.peak, clip.kind).toBeLessThanOrEqual(0.851);
    expect(clip.rms, clip.kind).toBeGreaterThan(0.015);
    expect(Math.abs(clip.first), clip.kind).toBe(0);
    expect(Math.abs(clip.last), clip.kind).toBe(0);
  }
});

test('perched squirrel plays exactly its warning calls, loud, through Web Audio', async ({ page }) => {
  await page.goto('/'); await expect(page.locator('#start')).toBeEnabled({ timeout: 90000 });
  const calls = await page.evaluate(async () => { const path = '/src/wildlife.ts'; return (await import(path)).animalWarningCalls as number; });
  await page.evaluate(async () => {
    const soundPath = '/src/sound.ts', worldPath = '/src/world.ts', threePath = '/node_modules/.vite/deps/three.js';
    const { ForestAudio } = await import(soundPath), { ForestWorld } = await import(worldPath), THREE = await import(threePath);
    const audio = new ForestAudio(); await audio.preloadAnimalCalls();
    const world = new ForestWorld(), mesh = new THREE.Group(), perch = new THREE.Vector3(5, 4, 26);
    mesh.position.copy(perch).add(new THREE.Vector3(0, 0, -0.02));
    const squirrel = { kind: 'squirrel', mesh, mood: 'fleeing', direction: new THREE.Vector3(), phase: 0, home: new THREE.Vector3(), squirrel: { state: 'branch', trunk: new THREE.Vector3(5, 0, 26), perch, calls: 0, nextCallAt: 0 } };
    world.wildlife.push(squirrel);
    const result = { starts: [] as number[], durations: [] as number[], gains: [] as number[], ended: 0, events: [] as string[] };
    Reflect.set(window, 'squirrelAlarmResult', result);
    const originalStart = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function(...args: [number?, number?, number?]) {
      if (!this.loop) {
        result.starts.push(args[0] ?? 0); result.durations.push(this.buffer!.duration);
        const ended = this.onended;
        this.onended = event => { result.ended++; if (ended) ended.call(this, event); };
      }
      originalStart.apply(this, args);
    };
    const originalConnect = AudioBufferSourceNode.prototype.connect;
    AudioBufferSourceNode.prototype.connect = function(destination: AudioNode) {
      if (!this.loop && destination instanceof GainNode) result.gains.push(destination.gain.value);
      return originalConnect.call(this, destination);
    } as typeof AudioBufferSourceNode.prototype.connect;
    world.onAnimalCall = (kind: string, distance: number, repeats: number) => { result.events.push(squirrel.squirrel.state); audio.animalCry(kind, distance, repeats); };
    const button = document.createElement('button'); button.id = 'squirrel-alarm-test'; button.textContent = 'Play squirrel encounter';
    Object.assign(button.style, { position: 'fixed', top: '0', left: '0', zIndex: '100' }); document.body.append(button);
    button.addEventListener('click', () => {
      audio.resume();
      for (let frame = 0; frame < 300; frame++) world.update(1 / 60, new THREE.Vector3(0, 1.7, 26));
    }, { once: true });
  });
  await page.locator('#squirrel-alarm-test').click();
  await expect.poll(() => page.evaluate(() => Reflect.get(window, 'squirrelAlarmResult').ended), { timeout: 15000 }).toBe(calls);
  const result = await page.evaluate(() => Reflect.get(window, 'squirrelAlarmResult'));
  expect(result.events).toEqual(['perched']);
  expect(result.starts).toHaveLength(calls);
  expect(result.starts[1] - result.starts[0]).toBeCloseTo(2.35, 2);
  expect(result.durations).toEqual(Array(calls).fill(2));
  expect(result.gains.every((gain: number) => gain >= 0.8)).toBe(true);
});

test('animal discovery scores show green ticks, never duplicate, and reset independently of mushrooms', async ({ page }, info) => {
  await page.goto('/'); await expect(page.locator('#start')).toBeEnabled({ timeout: 90000 });
  await page.evaluate(async () => {
    const worldPath = '/src/world.ts', wildlifePath = '/src/wildlife.ts', uiPath = '/src/ui.ts', threePath = '/node_modules/.vite/deps/three.js';
    const { ForestWorld, groundHeight } = await import(worldPath), { createAnimal } = await import(wildlifePath), { updateAnimalDiscoveries } = await import(uiPath), THREE = await import(threePath);
    const world = new ForestWorld(), camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.02, 100);
    camera.position.set(0, 1.5, 31); camera.lookAt(0, 0.5, 26);   // 5 m from the hares: inside their 5.5 m flee distance
    for (const x of [-1, 1]) {
      const mesh = createAnimal('hare'); mesh.position.set(x, groundHeight(x, 26), 26); world.scene.add(mesh);
      world.wildlife.push({ kind: 'hare', mesh, mood: 'idle', direction: new THREE.Vector3(0, 0, -1), phase: x, home: mesh.position.clone() });
    }
    const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.setSize(innerWidth, innerHeight); Object.assign(renderer.domElement.style, { position: 'fixed', inset: '0', zIndex: '1' }); document.body.append(renderer.domElement);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(100, 100), new THREE.MeshStandardMaterial({ color: '#78915c' })); floor.rotation.x = -Math.PI / 2; floor.position.y = -0.02; world.scene.add(floor);
    document.getElementById('menu')!.hidden = true; document.getElementById('animal-scores')!.hidden = false;
    const draw = () => { camera.updateMatrixWorld(); world.scene.updateMatrixWorld(true); renderer.render(world.scene, camera); updateAnimalDiscoveries(world, camera, true); };
    // Each hare gives its warning calls (about 7 s) before it bolts and is found.
    for (let frame = 0; frame < 900 && world.discoveries.individuals.size < 2; frame++) world.update(1 / 60, camera.position);
    draw();
    Reflect.set(window, 'animalDiscoveryFixture', (reset: boolean) => {
      if (reset) world.resetWildlife();
      else { for (const animal of world.wildlife) { animal.mesh.position.set(animal.home.x, animal.home.y, animal.home.z); animal.mood = 'idle'; } for (let frame = 0; frame < 300; frame++) world.update(1 / 60, camera.position); }
      draw();
    });
    let obstruction: any = null;
    Reflect.set(window, 'animalMarkerVisibilityFixture', (mode: string) => {
      if (obstruction) { world.obstacles.splice(world.obstacles.indexOf(obstruction), 1); world.scene.remove(obstruction); obstruction = null; }
      world.wildlife.forEach((animal: any) => {
        animal.mesh.visible = true; animal.mesh.position.copy(animal.home);
        if (mode === 'far') animal.mesh.position.z = -25;
        if (mode === 'behind') animal.mesh.position.z = 38;
        if (mode === 'offscreen') animal.mesh.position.set(12 + animal.home.x, animal.home.y, 28);
        if (mode === 'invisible') animal.mesh.visible = false;
      });
      if (mode === 'blocked') {
        obstruction = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2, 4, 12), new THREE.MeshStandardMaterial({ color: '#625b43' }));
        obstruction.position.set(0, 1.4, 29); world.obstacles.push(obstruction); world.scene.add(obstruction);
      }
      if (mode === 'crowd') for (let index = 0; index < 20; index++) {
        const mesh = new THREE.Group(); mesh.add(new THREE.Mesh(new THREE.SphereGeometry(0.1), new THREE.MeshStandardMaterial({ color: '#806b52' }))); mesh.position.set((index - 10) * 0.3, 0.4, -25 - index);
        const animal = { kind: 'hare', mesh, mood: 'idle', direction: new THREE.Vector3(), phase: index, home: mesh.position.clone() };
        world.wildlife.push(animal); world.scene.add(mesh); world.discoveries.discover(animal);
      }
      draw();
    });
  });
  await expect(page.locator('#animal-score-value')).toHaveText('10');
  await expect(page.locator('#score-value')).toHaveText('0');
  await expect(page.locator('.animal-score-row[data-kind=hare] .animal-score-progress')).toHaveText('2 / 2');
  await expect(page.locator('.animal-score-row[data-kind=hare] strong')).toHaveText('10');
  await expect(page.locator('.animal-found-tick[data-kind=hare]')).toHaveCount(2);
  await expect(page.locator('.animal-found-tick[data-kind=hare]').first()).toBeVisible();
  await snapshot(page, info, 'animal-points-and-green-ticks', false);
  await page.evaluate(() => Reflect.get(window, 'animalDiscoveryFixture')(false));
  await expect(page.locator('#animal-score-value')).toHaveText('10');
  await expect(page.locator('.animal-found-tick')).toHaveCount(2);
  for (const mode of ['far', 'behind', 'offscreen', 'invisible', 'blocked']) {
    await page.evaluate(mode => Reflect.get(window, 'animalMarkerVisibilityFixture')(mode), mode);
    await expect(page.locator('.animal-found-tick:visible')).toHaveCount(0);
    await expect(page.locator('#animal-score-value')).toHaveText('10');
  }
  await snapshot(page, info, 'no-ticks-through-tree', false);
  await page.evaluate(() => Reflect.get(window, 'animalMarkerVisibilityFixture')('visible'));
  await expect(page.locator('.animal-found-tick:visible')).toHaveCount(2);
  await page.evaluate(() => Reflect.get(window, 'animalMarkerVisibilityFixture')('crowd'));
  await expect(page.locator('.animal-found-tick')).toHaveCount(22);
  await expect(page.locator('.animal-found-tick:visible')).toHaveCount(2);
  await expect(page.locator('#animal-score-value')).toHaveText('110');
  await snapshot(page, info, 'distant-discoveries-no-clutter', false);
  await page.evaluate(() => Reflect.get(window, 'animalDiscoveryFixture')(true));
  await expect(page.locator('#animal-score-value')).toHaveText('0');
  await expect(page.locator('.animal-found-tick')).toHaveCount(0);
  await expect(page.locator('#score-value')).toHaveText('0');
});

test('squirrel visibly follows the actual tree bark and runs onto its branch', async ({ page }, info) => {
  await page.goto('/'); await expect(page.locator('#start')).toBeEnabled({ timeout: 90000 });
  await page.evaluate(async () => {
    const worldPath = '/src/world.ts', wildlifePath = '/src/wildlife.ts', climbPath = '/src/tree-climbing.ts', threePath = '/node_modules/.vite/deps/three.js', loaderPath = '/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
    const { ForestWorld, groundHeight, thickenTreeBase } = await import(worldPath), { createAnimal } = await import(wildlifePath), { TreeClimbSurface } = await import(climbPath), THREE = await import(threePath), { GLTFLoader } = await import(loaderPath);
    const model = await new GLTFLoader().loadAsync('/tests/fixtures/tree_small_02/tree.glb'), parts: Record<string, any> = {};
    model.scene.traverse((object: any) => {
      if (!object.isMesh) return;
      object.geometry = object.geometry.clone(); object.material.side = THREE.DoubleSide;
      if (object.material.name.includes('trunk')) { thickenTreeBase(object.geometry); parts.trunk = object.geometry; }
      if (object.material.name.includes('branches')) parts.branches = object.geometry;
    });
    let target = new THREE.Vector3(), best = -Infinity;
    for (const kind of ['trunk', 'branches']) {
      const positions = parts[kind].getAttribute('position'), normals = parts[kind].getAttribute('normal');
      for (let index = 0; index < positions.count; index++) {
      const point = new THREE.Vector3().fromBufferAttribute(positions, index), radius = Math.hypot(point.x, point.z);
      if (point.y < 1.5 || point.y > 3.1 || radius < 0.65 || radius > 1.5 || normals.getY(index) < 0.65) continue;
      const score = normals.getY(index) - Math.abs(point.y - 2.4) * 0.5 - Math.abs(radius - 0.95) * 0.4 + (kind === 'trunk' ? 0.6 : 0);
      if (score > best) { best = score; target = point; }
      }
    }
    const surface = new TreeClimbSurface(parts.trunk, parts.branches), route = surface.routeTo(target);
    if (!route) throw new Error('Actual tree has no reachable climbing route');
    const world = new ForestWorld(), trunk = new THREE.Vector3(6, groundHeight(6, 26), 26), matrix = new THREE.Matrix4().compose(trunk, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.65), new THREE.Vector3(1.8, 2.43, 1.8)), inverse = matrix.clone().invert();
    const support = surface.topPoint(route.points[route.points.length - 1].position);
    if (!support) throw new Error('Perch has no supporting wood surface');
    const perch = support.position.applyMatrix4(matrix).add(new THREE.Vector3(0, 0.012, 0));
    model.scene.applyMatrix4(matrix); world.scene.add(model.scene);
    world.perches.push({ trunk, position: perch, climb: { surface, route, matrix, inverse } });
    const mesh = createAnimal('squirrel'); mesh.position.set(1, groundHeight(1, 26), 26); world.scene.add(mesh);
    const squirrel = { kind: 'squirrel', mesh, mood: 'idle', direction: new THREE.Vector3(), phase: 0, home: mesh.position.clone(), squirrel: undefined as any }; world.wildlife.push(squirrel);
    const calls: number[] = []; world.onAnimalCall = (_kind: string, _distance: number, repeats: number) => calls.push(repeats);
    const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.setSize(innerWidth, innerHeight); Object.assign(renderer.domElement.style, { position: 'fixed', inset: '0', zIndex: '30' }); document.body.append(renderer.domElement);
    const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.02, 100), player = new THREE.Vector3(0, 1.7, 26);
    const draw = () => {
      const contact = surface.closestPoint(mesh.position.clone().applyMatrix4(inverse), matrix), normal = contact.normal.applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(matrix)).normalize();
      const tangent = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), normal).normalize();
      camera.position.copy(mesh.position).addScaledVector(normal, innerWidth < 700 ? 1.8 : 1.4).addScaledVector(tangent, innerWidth < 700 ? 0.7 : 0.8).add(new THREE.Vector3(0, 0.35, 0));
      if (squirrel.squirrel?.state !== 'climbing') {
        const facing = new THREE.Vector3(0, 0, 1).applyQuaternion(mesh.quaternion), side = facing.clone().cross(new THREE.Vector3(0, 1, 0)).normalize();
        camera.position.copy(mesh.position).addScaledVector(side, innerWidth < 700 ? 2 : 1.6).addScaledVector(facing, 0.25).add(new THREE.Vector3(0, 0.75, 0));
      }
      camera.lookAt(mesh.position.clone().add(new THREE.Vector3(0, 0.25, 0))); renderer.render(world.scene, camera);
    };
    Reflect.set(window, 'squirrelBarkFixture', (phase: string) => {
      for (let frame = 0; frame < 1800; frame++) {
        world.update(1 / 60, player);
        const state = squirrel.squirrel?.state;
        if (state === phase && (phase !== 'climbing' || mesh.position.y > trunk.y + 1)) { for (let settle = 0; settle < 5; settle++) world.update(1 / 60, player); draw(); return { state: squirrel.squirrel.state, calls, bodyTilt: mesh.userData.squirrelBody.rotation.x }; }
      }
      throw new Error(`Squirrel never reached ${phase}`);
    });
  });
  const climbing = await page.evaluate(() => Reflect.get(window, 'squirrelBarkFixture')('climbing'));
  expect(climbing.state).toBe('climbing'); expect(Math.abs(climbing.bodyTilt)).toBeGreaterThan(1);
  await snapshot(page, info, 'squirrel-paws-on-real-trunk', false);
  const branch = await page.evaluate(() => Reflect.get(window, 'squirrelBarkFixture')('branch'));
  expect(branch.state).toBe('branch'); expect(Math.abs(branch.bodyTilt)).toBeLessThan(0.8);
  await snapshot(page, info, 'squirrel-horizontal-on-real-branch', false);
  const perched = await page.evaluate(() => Reflect.get(window, 'squirrelBarkFixture')('perched'));
  const warningCalls = await page.evaluate(async () => { const path = '/src/wildlife.ts'; return (await import(path)).animalWarningCalls as number; });
  expect(perched.calls).toEqual([warningCalls]);
  await snapshot(page, info, 'squirrel-seated-on-real-branch', false);
});

test('forest birds render all five species with animated wings', async ({ page }, info) => {
  await page.goto('/'); await expect(page.locator('#start')).toBeEnabled({ timeout: 90000 });
  await page.evaluate(async () => {
    const wildlifePath = '/src/wildlife.ts', threePath = '/node_modules/.vite/deps/three.js';
    const { createAnimal, animateAnimal, birdSpecies } = await import(wildlifePath), THREE = await import(threePath);
    const scene = new THREE.Scene(); scene.background = new THREE.Color('#a7c8b7'); scene.add(new THREE.HemisphereLight('#fff8e6', '#526b43', 3));
    const sun = new THREE.DirectionalLight('#fff6de', 2); sun.position.set(1, 4, 3); scene.add(sun);
    const birds = Object.keys(birdSpecies).map((kind, index) => {
      const mesh = createAnimal(kind); mesh.position.set(index < 3 ? (index - 1) * 0.45 : (index - 3.5) * 0.65, index < 3 ? 1.3 : 0.8, 0); scene.add(mesh);
      const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.023, 0.4, 8), new THREE.MeshStandardMaterial({ color: '#655b44' })); branch.rotation.z = Math.PI / 2; branch.position.copy(mesh.position); scene.add(branch);
      return { kind, mesh, mood: 'fleeing', phase: index, home: mesh.position.clone(), direction: new THREE.Vector3() };
    });
    const squirrel = createAnimal('squirrel'); squirrel.position.set(0, 0, 0.15); scene.add(squirrel);
    const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.setSize(innerWidth, innerHeight); Object.assign(renderer.domElement.style, { position: 'fixed', inset: '0', zIndex: '30' }); document.body.append(renderer.domElement);
    const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 30); camera.position.set(0, 1.4, innerWidth < 700 ? 4.3 : 2.2); camera.lookAt(0, 1.12, 0);
    renderer.setAnimationLoop((time: number) => { birds.forEach(bird => animateAnimal(bird, time / 1000, true)); renderer.render(scene, camera); });
  });
  const first = await snapshot(page, info, 'five-forest-birds', false); await page.waitForTimeout(170);
  expect((await snapshot(page, info, 'birds-wings-moving', false)).equals(first)).toBe(false);
});

test('black-brown and bright orange slugs render distinct natural colours', async ({ page }, info) => {
  await page.goto('/'); await expect(page.locator('#start')).toBeEnabled({ timeout: 90000 });
  await page.evaluate(async () => {
    const wildlifePath = '/src/wildlife.ts', threePath = '/node_modules/.vite/deps/three.js';
    const { createAnimal } = await import(wildlifePath), THREE = await import(threePath);
    const scene = new THREE.Scene(); scene.background = new THREE.Color('#a5bba0'); scene.add(new THREE.HemisphereLight('#fff8e6', '#566849', 3));
    const sun = new THREE.DirectionalLight('#fff5df', 2); sun.position.set(1, 3, 2); scene.add(sun);
    for (const [index, kind] of ['slug', 'orange-slug'].entries()) { const mesh = createAnimal(kind); mesh.position.x = index ? 0.1 : -0.1; scene.add(mesh); }
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshStandardMaterial({ color: '#788f5f' })); floor.rotation.x = -Math.PI / 2; scene.add(floor);
    const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.setSize(innerWidth, innerHeight); Object.assign(renderer.domElement.style, { position: 'fixed', inset: '0', zIndex: '30' }); document.body.append(renderer.domElement);
    const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.01, 20); camera.position.set(0, 0.35, innerWidth < 700 ? 1 : 0.6); camera.lookAt(0, 0.03, 0); renderer.render(scene, camera);
  });
  await snapshot(page, info, 'two-slug-species', false);
});

test('real tree has a broad rooted base tapering into its upper stem', async ({ page }, info) => {
  await page.goto('/'); await expect(page.locator('#start')).toBeEnabled({ timeout: 90000 });
  const widths = await page.evaluate(async () => {
    const worldPath = '/src/world.ts', threePath = '/node_modules/.vite/deps/three.js', loaderPath = '/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
    const { thickenTreeBase } = await import(worldPath), THREE = await import(threePath), { GLTFLoader } = await import(loaderPath);
    const model = await new GLTFLoader().loadAsync('/tests/fixtures/tree_small_02/tree.glb');
    let profile = { base: 0, upper: 0 };
    model.scene.traverse((object: any) => {
      if (!object.isMesh || !object.material.name.includes('trunk')) return;
      object.geometry = object.geometry.clone(); thickenTreeBase(object.geometry);
      const positions = object.geometry.getAttribute('position'), bottom = object.geometry.boundingBox.min.y;
      const width = (height: number) => {
        const values: number[] = [];
        for (let index = 0; index < positions.count; index++) if (Math.abs(positions.getY(index) - bottom - height) < 0.06) values.push(positions.getX(index));
        return Math.max(...values) - Math.min(...values);
      };
      profile = { base: width(0.06), upper: width(1.05) };
    });
    const scene = new THREE.Scene(); scene.background = new THREE.Color('#bed2c8'); scene.add(model.scene);
    scene.add(new THREE.HemisphereLight('#fff8e6', '#56704b', 2.5));
    const light = new THREE.DirectionalLight('#fff1d2', 3); light.position.set(-3, 5, 3); scene.add(light);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(50, 50), new THREE.MeshStandardMaterial({ color: '#7c9365' })); floor.rotation.x = -Math.PI / 2; floor.position.y = -0.02; scene.add(floor);
    const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.setSize(innerWidth, innerHeight); Object.assign(renderer.domElement.style, { position: 'fixed', inset: '0', zIndex: '30' }); document.body.append(renderer.domElement);
    const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.02, 60);
    const view = (close: boolean) => { camera.position.set(close ? 0.7 : 0, close ? 0.8 : 2.4, close ? innerWidth < 700 ? 3.8 : 2.2 : innerWidth < 700 ? 12 : 8); camera.lookAt(close ? 0.12 : 0.15, close ? 0.6 : 2.15, 0.1); renderer.render(scene, camera); };
    Reflect.set(window, 'treeFixtureView', view); view(false); return profile;
  });
  expect(widths.base).toBeGreaterThan(widths.upper * 1.2);
  await snapshot(page, info, 'natural-tree-taper', false);
  await page.evaluate(() => Reflect.get(window, 'treeFixtureView')(true));
  await snapshot(page, info, 'tree-root-closeup', false);
});

test('forest loads, moves and supports pause, basket and responsive layout', async ({ page, isMobile }, info) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => { if (response.status() >= 400 && response.url().includes('/assets/')) errors.push(`${response.status()} ${response.url()}`); });
  await start(page);
  const before = await snapshot(page, info, 'forest');
  if (isMobile) {
    await expect(page.locator('#touch-controls')).toBeVisible();
    const button = await page.getByRole('button', { name: 'Walk forward', exact: true }).boundingBox();
    const session = await page.context().newCDPSession(page);
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: button!.x + button!.width / 2, y: button!.y + button!.height / 2 }] });
    await page.waitForTimeout(600);
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await session.detach();
  } else {
    await page.keyboard.down('w');
    await page.waitForTimeout(600);
    await page.keyboard.up('w');
  }
  const after = await snapshot(page, info, 'after-walking');
  expect(after.equals(before)).toBe(false);
  await openBasket(page, isMobile);
  await expect(page.locator('#basket-panel')).toBeVisible();
  await expect(page.locator('#basket-summary')).toHaveText('No mushrooms collected');
  await snapshot(page, info, 'basket-empty', false);
  await page.locator('#close-basket').click();
  await pauseWalk(page, isMobile);
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'paused');
  await page.locator('#quality').selectOption('low');
  await page.locator('#start').click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'walking');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  expect(overflow).toBe(false);
  expect(errors).toEqual([]);
});

test('natural stream renders moving water around its stones', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error' && /shader|WebGLProgram|VALIDATE_STATUS/.test(message.text())) errors.push(message.text()); });
  await page.goto('/');
  await expect(page.locator('#start')).toBeEnabled({ timeout: 90000 });
  await page.evaluate(async () => {
    const worldModulePath = '/src/world.ts', playerModulePath = '/src/player.ts', threeModulePath = '/node_modules/.vite/deps/three.js';
    const { ForestWorld, streamCenter, groundHeight, streamRocks } = await import(worldModulePath);
    const { PlayerController } = await import(playerModulePath);
    const THREE = await import(threeModulePath);
    const world = new ForestWorld(); await world.initialize(() => {});
    world.scene.traverse((object: { isMesh?: boolean; geometry?: { attributes: { position?: { count: number }; normal?: { count: number } } } }) => {
      const attributes = object.geometry?.attributes;
      if (object.isMesh && attributes?.position && attributes.normal && attributes.position.count !== attributes.normal.count) throw new Error('Mesh position and normal buffers must have matching vertex counts');
    });
    const player = new PlayerController(world.physics);
    const rock = streamRocks[12];
    player.camera.position.set(streamCenter(rock.z) + 2.4, groundHeight(streamCenter(rock.z), rock.z) + 2.8, rock.z + 4.4);
    player.camera.lookAt(rock.x, groundHeight(rock.x, rock.z) + 0.1, rock.z);
    player.camera.aspect = innerWidth / innerHeight; player.camera.updateProjectionMatrix();
    const canvas = document.createElement('canvas'); canvas.id = 'river-verification';
    Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', zIndex: '100' }); document.body.append(canvas);
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); renderer.setSize(innerWidth, innerHeight); renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping;
    let previous = performance.now();
    renderer.setAnimationLoop(() => {
      const now = performance.now(); world.update(Math.min((now - previous) / 1000, 0.05), player.camera.position); previous = now;
      renderer.render(world.scene, player.camera);
    });
  });
  const before = await snapshot(page, info, 'stream-stones-closeup');
  await page.waitForTimeout(700);
  const after = await snapshot(page, info, 'stream-flowing');
  expect(after.equals(before)).toBe(false);
  expect(errors).toEqual([]);
});

test('sound shortcut and released-cursor toolbar work with captured gameplay', async ({ page, isMobile }, info) => {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await start(page);
  await expect(page.locator('#sound-button')).toHaveAttribute('aria-pressed', 'true');
  if (!isMobile) {
    await page.keyboard.press('v');
    await expect(page.locator('#sound-button')).toHaveAttribute('aria-pressed', 'false');
    await page.keyboard.press('v');
    await expect(page.locator('#sound-button')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Tab');
  } else await page.locator('#pause-button').click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'paused');
  expect(await page.evaluate(() => document.pointerLockElement === null)).toBe(true);
  await expect(page.locator('#crosshair')).toBeHidden();
  await page.locator('#sound-button').click();
  await expect(page.locator('#sound-button')).toHaveAttribute('aria-pressed', 'false');
  await page.locator('#sound-button').click();
  await expect(page.locator('#sound-button')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#pause-button')).toHaveAccessibleName('Resume walk');
  await page.locator('#sound-button').click();
  await page.locator('#pause-button').click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'walking');
  if (!isMobile) await expect.poll(() => page.evaluate(() => document.pointerLockElement?.id)).toBe('forest');
  await expect(page.locator('#sound-button')).toHaveAttribute('aria-pressed', 'false');
  await inspect(page, isMobile);
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'examining');
  await snapshot(page, info, 'clickable-sound-pause-controls');
  expect(errors).toEqual([]);
});

test('Tab switches between a centred finder with captured mouse and paused cursor controls', async ({ page, isMobile }, info) => {
  test.skip(isMobile, 'Touch continues to use drag-to-look.');
  await start(page);
  const size = page.viewportSize()!;
  await page.mouse.move(size.width / 2, size.height / 2);
  await page.mouse.move(size.width / 2 + 300, size.height / 2 + 70, { steps: 10 });
  await expect(page.locator('#bearing')).not.toHaveText('N');
  const finder = await page.locator('#crosshair').boundingBox();
  expect(finder!.x + finder!.width / 2).toBeCloseTo(size.width / 2, 0);
  expect(finder!.y + finder!.height / 2).toBeCloseTo(size.height / 2, 0);
  expect(await page.locator('#forest').evaluate(node => getComputedStyle(node).cursor)).toBe('none');
  await page.keyboard.press('Tab');
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'paused');
  await expect(page.locator('#crosshair')).toBeHidden();
  expect(await page.evaluate(() => document.pointerLockElement === null)).toBe(true);
  await page.locator('#sound-button').click();
  await expect(page.locator('#sound-button')).toHaveAttribute('aria-pressed', 'false');
  await snapshot(page, info, 'cursor-controls-mode');
  await page.keyboard.press('Tab');
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'walking');
  await expect.poll(() => page.evaluate(() => document.pointerLockElement?.id)).toBe('forest');
  await expect(page.locator('#crosshair')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'paused');
  await expect(page.locator('#crosshair')).toBeHidden();
  expect(await page.evaluate(() => document.pointerLockElement === null)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'paused');
  await page.locator('#start').click();
  await expect.poll(() => page.evaluate(() => document.pointerLockElement?.id)).toBe('forest');
  await page.keyboard.press('Tab');
  await page.locator('#menu-history').click();
  await expect(page.locator('#history-panel')).toBeVisible();
  expect(await page.evaluate(() => document.pointerLockElement === null)).toBe(true);
  await page.keyboard.press('Tab');
  await expect(page.locator('#history-panel')).toBeHidden();
  await expect.poll(() => page.evaluate(() => document.pointerLockElement?.id)).toBe('forest');
  await page.keyboard.press('Tab');
  await page.locator('#map-button').click();
  await expect(page.locator('#map-panel')).toBeVisible();
  expect(await page.locator('#map-markers [data-kind=wolf]').count(), 'wolf').toBeGreaterThan(0);
  expect(await page.locator('#map-markers [data-kind=bear]').count(), 'bear').toBeGreaterThan(0);
  expect(await page.locator('#map-markers [data-kind=player]').count(), 'player').toBeGreaterThan(0);
  expect(await page.evaluate(() => document.pointerLockElement === null)).toBe(true);
  await snapshot(page, info, 'paused-forest-map');
  await page.locator('#map-resume').click();
  await expect(page.locator('#map-panel')).toBeHidden();
  await expect.poll(() => page.evaluate(() => document.pointerLockElement?.id)).toBe('forest');
});

test('inspect in hand, zoom, cancel, keep, reset and discard', async ({ page, isMobile }, info) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await start(page);
  await inspect(page, isMobile);
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'examining');
  await expect(page.locator('#specimen-name')).toHaveText('Porcini');
  await expect(page.locator('#specimen-scientific')).toHaveText('Boletus edulis');
  await expect(page.locator('#feedback')).toBeHidden();
  const firstView = await snapshot(page, info, 'hand-inspection');
  await page.locator('#tilt').click();
  await page.locator('#rotate-right').click();
  await page.locator('#zoom').fill('85');
  const secondView = await snapshot(page, info, 'hand-rotated-zoomed');
  expect(secondView.equals(firstView)).toBe(false);
  await page.locator('#cancel-inspect').click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'walking');
  await expect(page.locator('#basket-count')).toHaveText(/^0 \/ \d+$/);
  await expect(page.locator('#feedback')).toBeHidden();
  await page.waitForTimeout(3000);
  await snapshot(page, info, 'left-on-ground');
  await pauseWalk(page, isMobile);
  await page.locator('#reset').click();
  await inspect(page, isMobile);
  await expect(page.locator('#keep')).toBeEnabled();
  await page.locator('#keep').click();
  await expect(page.locator('#basket-count')).toHaveText(/^1 \/ \d+$/);
  await expect(page.locator('#score-value')).toHaveText('10');
  await expect(page.locator('#basket-weight')).toHaveText(/\d+ g/);
  await expect(page.locator('#feedback')).toContainText('Porcini');
  await expect(page.locator('#feedback')).toContainText('Edible');
  await snapshot(page, info, 'kept-feedback');
  await openBasket(page, isMobile);
  await expect(page.locator('#basket-items')).toContainText('Porcini');
  await expect(page.locator('#basket-total-count')).toHaveText('1');
  await expect(page.locator('#basket-total-weight')).toHaveText(/\d+ g/);
  await page.locator('#close-basket').click();
  await pauseWalk(page, isMobile);
  await page.locator('#menu-history').click();
  await expect(page.locator('#history-panel')).toBeVisible();
  await expect(page.locator('#history-rows')).toContainText('10');
  await snapshot(page, info, 'attempt-history', false);
  await page.locator('#close-history').click();
  await pauseWalk(page, isMobile);
  await page.locator('#reset').click();
  await expect(page.locator('#basket-count')).toHaveText(/^0 \/ \d+$/);
  await expect(page.locator('#score-value')).toHaveText('0');
  await page.locator('#menu-history').isVisible();
  await inspect(page, isMobile);
  await expect(page.locator('#discard')).toBeEnabled();
  await page.locator('#discard').click();
  await expect(page.locator('#feedback')).toContainText('Left on the forest floor');
  await expect(page.locator('#basket-count')).toHaveText(/^0 \/ \d+$/);
  await page.waitForTimeout(3500);
  await snapshot(page, info, 'discarded-on-ground');
  expect(errors).toEqual([]);
});

test('poisonous collection ends a negative-score walk and restart clears it', async ({ page, isMobile }, info) => {
  test.skip(isMobile, 'The same score rules are unit tested; this scenario exercises desktop aiming.');
  await start(page);
  await page.keyboard.down('w');
  await page.waitForTimeout(650);
  await page.keyboard.up('w');
  let aimed = false;
  const look = async (movementX: number, movementY: number) => {
    await page.locator('#forest').evaluate((canvas, movement) => canvas.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, movementX: movement.movementX, movementY: movement.movementY })), { movementX, movementY });
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  };
  for (const pitchOffset of [0, -20, 20, -40, 40, -60, 60, -80, 80, 100, 120]) {
    await look(0, pitchOffset);
    let horizontal = 0;
    for (let angle = 100; angle <= 340; angle += 20) {
      await look(horizontal - angle, 0);
      horizontal = angle;
      if (await page.locator('#inspect-button').isVisible()) { aimed = true; break; }
    }
    if (aimed) break;
    await look(horizontal, -pitchOffset);
  }
  expect(aimed, 'A nearby fly agaric must be reachable').toBe(true);
  await page.keyboard.press('e');
  await expect(page.locator('#keep')).toBeEnabled();
  await page.locator('#keep').click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'game-over');
  await expect(page.locator('#final-score')).toContainText('-20');
  await expect(page.locator('#game-over')).toBeVisible();
  await snapshot(page, info, 'game-over', false);
  await page.keyboard.press('Escape');
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'game-over');
  await page.locator('#restart-game').click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'walking');
  await expect(page.locator('#score-value')).toHaveText('0');
  await expect(page.locator('#basket-weight')).toHaveText('0 g');
});

test('attempt history persists after restart and browser reload', async ({ page, isMobile }, info) => {
  await start(page); await inspect(page, isMobile);
  await expect(page.locator('#keep')).toBeEnabled(); await page.locator('#keep').click();
  await expect(page.locator('#score-value')).toHaveText('10');
  await pauseWalk(page, isMobile); await page.locator('#reset').click();
  await pauseWalk(page, isMobile); await page.locator('#menu-history').click();
  await expect(page.locator('#history-rows tr')).toHaveCount(2);
  await expect(page.locator('#history-rows')).toContainText('10');
  await expect(page.locator('#history-rows')).toContainText('New walk');
  await snapshot(page, info, 'saved-history', false);
  await page.reload(); await expect(page.locator('#start')).toBeEnabled({ timeout: 90000 });
  await page.locator('#menu-history').click();
  await expect(page.locator('#history-rows tr')).toHaveCount(2);
  await expect(page.locator('#history-rows')).toContainText('10');
  await expect(page.locator('#history-storage')).toHaveText('Saved in this browser');
});

test('human forester renders as a skinned person and animates through idle, walk and speech', async ({ page }, info) => {
  await page.goto('/');
  await expect(page.locator('#start')).toBeEnabled({ timeout: 90000 });
  await page.evaluate(async () => {
    const forester = '/src/forester.ts', threePath = '/node_modules/.vite/deps/three.js', loaderPath = '/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
    const { createForesterMesh, attachForesterModel, animateForester } = await import(forester), THREE = await import(threePath);
    const { GLTFLoader } = await import(loaderPath);
    const scene = new THREE.Scene(); scene.background = new THREE.Color('#b6ccc2');
    scene.add(new THREE.HemisphereLight('#fff8e6', '#57664a', 2.5));
    const light = new THREE.DirectionalLight('#fff1d6', 3); light.position.set(3, 5, 4); scene.add(light);
    const figure = createForesterMesh(); scene.add(figure);
    attachForesterModel(figure, await new GLTFLoader().loadAsync('/assets/forester/forester.glb'));
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshStandardMaterial({ color: '#728764' })); ground.rotation.x = -Math.PI / 2; scene.add(ground);
    const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 50); camera.position.set(1.7, 1.6, 3.2); camera.lookAt(0, 0.98, 0);
    const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.setSize(innerWidth, innerHeight);
    Object.assign(renderer.domElement.style, { position: 'fixed', inset: '0', zIndex: '30' }); document.body.append(renderer.domElement);
    let last = 0;
    renderer.setAnimationLoop((time: number) => {
      animateForester(figure, last ? (time - last) / 1000 : 0, 1.5, true); last = time;
      renderer.render(scene, camera);
    });
  });
  const first = await snapshot(page, info, 'human-forester', false);
  await page.waitForTimeout(250);
  expect((await snapshot(page, info, 'human-forester-moving', false)).equals(first)).toBe(false);
});