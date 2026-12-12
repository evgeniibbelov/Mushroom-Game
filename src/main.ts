import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { ForestWorld } from './world';
import { PlayerController } from './player';
import { InspectionController } from './inspection';
import { ForestAudio } from './sound';
import { speakDialogue, stopSpeaking, unlockVoice, voiceLevel, warmUpVoices } from './forester-voice';
import voiceLines from './forester-lines.json';
import type { DialogueLine } from './forester';
import { t, language, bearings, unit, pointsWord } from './i18n';
import { element, mountUI, wireLanguageChoice, setSoundIcon, setPauseIcon, showFeedback, updateBasket, updateHistory, updateForestMap, updateMinimap, updateAnimalDiscoveries, showAnimalName, hideAnimalName } from './ui';
import { AttemptHistory } from './history';
import { scientificNames, mushroomName } from './mushrooms';
import './style.css';

mountUI();
wireLanguageChoice();
const canvas = element<HTMLCanvasElement>('forest');
const touchDevice = matchMedia('(pointer: coarse)').matches;
const audio = new ForestAudio();
const attempts = new AttemptHistory();
let historyOpen = false;
let controlsOpen = false;
let mapOpen = false;
let animalOverviewOpen = false;
let active = false;
let started = false;
let ready = false;
let basketOpen = false;
let foresterOpen = false;
let qualityLow = touchDevice;
let lastMode = '';
let world: ForestWorld;
let player: PlayerController;
let inspection: InspectionController;
let renderer: THREE.WebGLRenderer;
let needsRender = true;
let pointer: { id: number; x: number; y: number; inspection: boolean } | null = null;
let captureDesired = false;
let capturePending = false;

function releaseMouse(): void {
	captureDesired = false;
	pointer = null;
	if (document.pointerLockElement === canvas) document.exitPointerLock();
}

function captureFailed(): void {
	capturePending = false;
	if (!active || !captureDesired) return;
	pause();
	element('capture-error').textContent = t('Mouse capture was blocked. Click Resume to try again.');
	element('capture-error').hidden = false;
}

function captureMouse(): void {
	if (touchDevice || !active) return;
	captureDesired = true;
	if (document.pointerLockElement === canvas || capturePending) return;
	capturePending = true;
	try {
		Promise.resolve(canvas.requestPointerLock()).catch(captureFailed);
	} catch { captureFailed(); }
}

function resume(): void {
	if (!ready || inspection.collection.gameOver || foresterOpen || historyOpen || controlsOpen || mapOpen || animalOverviewOpen) return;
	if (!started) { attempts.begin(); audio.enabled = true; setSoundIcon(true); }
	active = true;
	started = true;
	element('language').hidden = true;
	basketOpen = false;
	element('menu').hidden = true;
	element('basket-panel').hidden = true;
	element('feedback').hidden = true;
	element('capture-error').hidden = true;
	player.clearInput();
	audio.resume();
	setPauseIcon(false);
	canvas.focus();
	if (!inspection.inspecting || inspection.mode === 'releasing') captureMouse();
	updateUI();
}

function pause(showBasket = false): void {
	if (!ready || !started || inspection.collection.gameOver || foresterOpen || historyOpen || controlsOpen || mapOpen || animalOverviewOpen) return;
	active = false;
	needsRender = true;
	basketOpen = showBasket;
	player.clearInput();
	audio.pause();
	setPauseIcon(true);
	releaseMouse();
	element('menu').hidden = showBasket;
	element('basket-panel').hidden = !showBasket;
	element('menu-title').textContent = t('A quiet moment');
	element('start').innerHTML = `<span>${t('Resume walk')}</span><span aria-hidden="true">&rarr;</span>`;
	element('settings').hidden = false;
	updateBasket(inspection);
	updateUI();
	(showBasket ? element('close-basket') : element('start')).focus();
}

function beginInspection(): void {
	if (!active || !inspection.inspect()) return;
	player.clearInput();
	element('feedback').hidden = true;
	releaseMouse();
	updateUI();
}

function finishWalk(message: string): void {
	attempts.finish(inspection.collection.gameOverReason ?? 'score', inspection.collection.score);
	active = false;
	needsRender = true;
	basketOpen = false;
	player.clearInput();
	audio.pause();
	releaseMouse();
	element('menu').hidden = true;
	element('basket-panel').hidden = true;
	element('game-over').hidden = false;
	element('final-score').textContent = language === 'ru' ? `Очки за грибы: ${inspection.collection.score}. Встречи с животными: ${world.discoveries.score} ${pointsWord(world.discoveries.score)} (найдено: ${world.discoveries.individuals.size}).` : `Mushroom score: ${inspection.collection.score} points. Animal discoveries: ${world.discoveries.score} points (${world.discoveries.individuals.size} found).`;
	element('game-over-reason').textContent = message;
	element('restart-game').focus();
}

function decide(choice: 'keep' | 'discard'): void {
	if (!active || !inspection.choose(choice)) return;
	audio.rustle();
	captureMouse();
	updateUI();
}

function updateUI(): void {
	if (!ready) return;
	attempts.update(inspection.collection.score);
	const mode = inspection.collection.gameOver ? 'game-over' : foresterOpen ? 'questioning' : !started ? 'start' : !active ? basketOpen ? 'basket' : 'paused' : inspection.mode;
	document.body.dataset.mode = mode;
	const playingInput = active && !inspection.inspecting && (touchDevice || document.pointerLockElement === canvas);
	document.body.dataset.inputMode = playingInput ? 'playing' : 'controls';
	element('score-value').textContent = String(inspection.collection.score);
	element('animal-scores').hidden = inspection.inspecting || mapOpen || historyOpen || foresterOpen || inspection.collection.gameOver;
	updateAnimalDiscoveries(world, player.camera, active && !inspection.inspecting);
	element('crosshair').hidden = !playingInput;
	if (!active || inspection.inspecting) hideAnimalName();
	element('minimap').hidden = !active || inspection.inspecting;
	if (active && !inspection.inspecting) updateMinimap(world, player.camera.position, player.heading());
	element('inspect-button').hidden = !active || inspection.inspecting || inspection.target === null;
	element('crosshair').classList.toggle('target', inspection.target !== null);
	element('inspection-ui').hidden = !active || !inspection.inspecting;
	element('touch-controls').hidden = !touchDevice || !active || inspection.inspecting;
	element('run-toggle').setAttribute('aria-pressed', String(player.keys.has('ShiftLeft')));
	element('quiet-toggle').setAttribute('aria-pressed', String(player.keys.has('KeyC')));
	element('location-bar').hidden = inspection.inspecting && active;
	element('weight-alert').hidden = !inspection.collection.overweight || inspection.inspecting || inspection.collection.gameOver;
	for (const id of ['keep', 'discard', 'cancel-inspect', 'rotate-left', 'rotate-right', 'tilt', 'zoom']) element<HTMLButtonElement>(id).disabled = inspection.busy;
	if (mode !== lastMode) {
		lastMode = mode;
		const specimen = inspection.collection.held;
		element('specimen-name').textContent = specimen ? mushroomName(specimen.kind) : '';
		element('specimen-scientific').textContent = specimen ? scientificNames[specimen.kind] : '';
		if (mode === 'examining') element('keep').focus({ preventScroll: true });
	}
	element<HTMLInputElement>('zoom').value = String(Math.round(inspection.zoom * 100));
	const direction = player.heading();
	element('bearing').textContent = bearings()[Math.round(direction / 45) % 8];
	const position = player.camera.position;
	element('location-name').textContent = Math.hypot(position.x - 14, position.z + 12) < 12 ? t('Sunlit clearing') : t('Fernwood trail');
}

function resize(): void {
	if (!renderer) return;
	needsRender = true;
	renderer.setSize(innerWidth, innerHeight);
	renderer.setPixelRatio(Math.min(devicePixelRatio, qualityLow ? 0.85 : 1.6));
	if (!ready) return;
	player.camera.aspect = inspection.viewCamera.aspect = innerWidth / innerHeight;
	player.camera.updateProjectionMatrix();
	inspection.viewCamera.fov = innerWidth < 640 ? 64 : 54;
	inspection.viewCamera.updateProjectionMatrix();
}

element('start').addEventListener('click', resume);
element('pause-button').addEventListener('click', () => active ? pause() : resume());
element('basket-button').addEventListener('click', () => basketOpen ? resume() : pause(true));
element('close-basket').addEventListener('click', resume);
element('basket-resume').addEventListener('click', resume);
element('inspect-button').addEventListener('click', beginInspection);
element('keep').addEventListener('click', () => decide('keep'));
element('discard').addEventListener('click', () => decide('discard'));
element('cancel-inspect').addEventListener('click', () => {
	if (active && inspection.cancel()) captureMouse();
});
element('rotate-left').addEventListener('click', () => inspection.rotate(-55, 0));
element('rotate-right').addEventListener('click', () => inspection.rotate(55, 0));
element('tilt').addEventListener('click', () => inspection.turnOver());
element<HTMLInputElement>('zoom').addEventListener('input', event => { inspection.zoom = Number((event.target as HTMLInputElement).value) / 100; });
function toggleSound(): void {
	audio.enabled = !audio.enabled;
	if (audio.enabled && active) audio.resume();
	else audio.pause();
	setSoundIcon(audio.enabled);
}
element('sound-button').addEventListener('click', toggleSound);
function restartWalk(): void {
	audio.enabled = true; setSoundIcon(true);
	if (started) { attempts.finish('restarted', inspection.collection.score); attempts.begin(); }
	stopSpeaking(); world.foresterSpeaking = false;
	foresterOpen = false;
	element('forester-dialog').hidden = true;
	element('fine-hud').hidden = true;
	world.resetWildlife();
	inspection.reset();
	player.reset();
	element('game-over').hidden = true;
	updateBasket(inspection);
	resume();
}
element('reset').addEventListener('click', restartWalk);
element('restart-game').addEventListener('click', restartWalk);
function openHistory(): void {
	if (foresterOpen || mapOpen || controlsOpen || animalOverviewOpen) return;
	if (active) pause();
	historyOpen = true;
	element('menu').hidden = true;
	updateHistory(attempts);
	element('history-panel').hidden = false;
	element('close-history').focus();
}
function closeHistory(resumeAfter = true): void {
	historyOpen = false; element('history-panel').hidden = true;
	if (!started) element('menu').hidden = false;
	else if (!inspection.collection.gameOver) {
		if (resumeAfter) resume();
		else { element('menu').hidden = false; element('start').focus(); }
	}
}
for (const id of ['history-button', 'menu-history', 'results-history']) element(id).addEventListener('click', openHistory);
element('close-history').addEventListener('click', () => closeHistory());
function openControls(): void {
	if (!ready || foresterOpen || historyOpen || mapOpen || animalOverviewOpen || controlsOpen) return;
	if (active) pause();
	controlsOpen = true; element('menu').hidden = true; element('controls-panel').hidden = false; element('close-controls').focus();
}
function closeControls(resumeAfter = true): void {
	controlsOpen = false; element('controls-panel').hidden = true;
	if (!started) element('menu').hidden = false;
	else if (!inspection.collection.gameOver) {
		if (resumeAfter) resume();
		else { element('menu').hidden = false; element('start').focus(); }
	}
}
element('controls-button').addEventListener('click', () => (controlsOpen ? closeControls() : openControls()));
element('close-controls').addEventListener('click', () => closeControls(false));
element('controls-resume').addEventListener('click', () => closeControls());
function openMap(mode: 'animals' | 'mushrooms' = 'animals'): void {
	if (!ready || foresterOpen || historyOpen || controlsOpen || animalOverviewOpen) return;
	if (active) pause();
	mapOpen = true; element('menu').hidden = true;
	updateForestMap(world, player.camera.position, player.heading(), mode, inspection.collection.specimens);
	element('map-panel').hidden = false; element('close-map').focus();
}
function closeMap(resumeAfter = true): void {
	mapOpen = false; element('map-panel').hidden = true;
	if (!started) element('menu').hidden = false;
	else if (!inspection.collection.gameOver) {
		if (resumeAfter) resume();
		else { element('menu').hidden = false; element('start').focus(); }
	}
}
element('map-button').addEventListener('click', () => openMap('animals'));
element('mushroom-map-button').addEventListener('click', () => openMap('mushrooms'));
element('close-map').addEventListener('click', () => closeMap(false));
element('map-resume').addEventListener('click', () => closeMap());
function openAnimalOverview(): void {
	if (!ready || foresterOpen || historyOpen || controlsOpen || mapOpen || inspection.collection.gameOver) return;
	if (active) pause();
	basketOpen = false; element('basket-panel').hidden = true;
	animalOverviewOpen = true; needsRender = true;
	element('menu').hidden = true; element('animal-overview').hidden = false;
	element('animal-overview-resume').textContent = t(started ? 'Resume walk' : 'Begin walk');
	element('animal-scores').setAttribute('aria-expanded', 'true'); element('close-animal-overview').focus();
}
function closeAnimalOverview(resumeAfter = false): void {
	animalOverviewOpen = false; needsRender = true; element('animal-overview').hidden = true;
	element('animal-scores').setAttribute('aria-expanded', 'false');
	if (resumeAfter) resume();
	else { element('menu').hidden = false; element('animal-scores').focus(); }
}
element('animal-scores').addEventListener('click', () => animalOverviewOpen ? closeAnimalOverview() : openAnimalOverview());
element('close-animal-overview').addEventListener('click', () => closeAnimalOverview());
element('animal-overview-resume').addEventListener('click', () => closeAnimalOverview(true));
element('jump-button').addEventListener('click', () => { if (active && !inspection.inspecting) player.requestJump(); });
element('run-toggle').addEventListener('click', () => { if (!active) return; player.keys.has('ShiftLeft') ? player.keys.delete('ShiftLeft') : player.keys.add('ShiftLeft'); player.keys.delete('KeyC'); });
element('quiet-toggle').addEventListener('click', () => { if (!active) return; player.keys.has('KeyC') ? player.keys.delete('KeyC') : player.keys.add('KeyC'); player.keys.delete('ShiftLeft'); });
addEventListener('beforeunload', () => { if (ready && started) attempts.finish('left', inspection.collection.score); });
function beginConversation(lines: readonly DialogueLine[]): void {
	const container = element('forester-lines');
	container.replaceChildren(...lines.map(line => {
		const paragraph = document.createElement('p'); paragraph.dataset.kind = line.kind; paragraph.textContent = line.text; paragraph.hidden = true; return paragraph;
	}));
	const reveal = (count: number) => container.querySelectorAll<HTMLElement>('p').forEach((paragraph, index) => { paragraph.hidden = index >= count; paragraph.classList.toggle('current', index === count - 1); });
	const spoken = audio.enabled && speakDialogue(lines, {
		onLine: index => reveal(index + 1),
		onSpeaking: speaking => { world.foresterSpeaking = speaking; },
		onDone: () => { world.foresterSpeaking = false; },
	});
	if (!spoken) reveal(lines.length); else reveal(1);
	element('forester-dialog').hidden = false; element('forester-continue').focus();
}
function endConversation(): void {
	stopSpeaking(); world.foresterSpeaking = false; world.foresterMouth = undefined;
	world.forester.release(); foresterOpen = false; element('forester-dialog').hidden = true; resume();
}
element('forester-continue').addEventListener('click', endConversation);
element<HTMLSelectElement>('quality').value = qualityLow ? 'low' : 'high';
element('quality').addEventListener('change', event => {
	qualityLow = (event.target as HTMLSelectElement).value === 'low';
	world.setQuality(qualityLow);
	resize();
});
addEventListener('resize', resize);
addEventListener('blur', () => { if (active) pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && active) pause(); });
document.addEventListener('pointerlockchange', () => {
	capturePending = false;
	if (document.pointerLockElement === canvas) {
		if (!active || !captureDesired) document.exitPointerLock();
	} else if (active && captureDesired && !touchDevice) pause();
	if (ready) updateUI();
});
document.addEventListener('pointerlockerror', captureFailed);
addEventListener('keydown', event => {
	if (!ready || event.repeat) return;
	if (event.code === 'Tab' && started && !inspection.collection.gameOver && !foresterOpen) {
		event.preventDefault();
		if (animalOverviewOpen) closeAnimalOverview(true);
		else if (mapOpen) closeMap();
		else if (historyOpen) closeHistory();
		else if (controlsOpen) closeControls();
		else if (active) pause();
		else resume();
		return;
	}
	if (event.code === 'KeyV' && !(event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement)) { event.preventDefault(); toggleSound(); return; }
	if (event.target instanceof HTMLSelectElement) return;
	if (controlsOpen) { if (event.code === 'Escape' || event.code === 'KeyH') closeControls(false); return; }
	if (animalOverviewOpen) { if (event.code === 'Escape') closeAnimalOverview(); return; }
	if (mapOpen) { if (event.code === 'Escape' || event.code === 'KeyM') closeMap(false); return; }
	if (historyOpen) { if (event.code === 'Escape') closeHistory(false); return; }
	if (event.code === 'KeyM') { openMap('animals'); return; }
	if (event.code === 'KeyH') { openControls(); return; }
	if (event.code === 'Escape') {
		if (active) pause();
		return;
	}
	if (event.code === 'KeyB' && started) active ? pause(true) : resume();
	if (event.code === 'KeyE' && active) beginInspection();
});
document.addEventListener('mousemove', event => {
	if (!active || document.pointerLockElement !== canvas) return;
	// Chrome on Windows can emit one huge movement delta when the pointer lock engages; drop it instead of spinning the view.
	if (Math.abs(event.movementX) > 600 || Math.abs(event.movementY) > 600) return;
	if (!inspection.inspecting) player.look(event.movementX, event.movementY);
});
canvas.addEventListener('pointerdown', event => {
	if (!active) return;
	if (event.pointerType === 'mouse' && event.button !== 0) return;
	if (event.pointerType === 'mouse' && !inspection.inspecting) {
		if (document.pointerLockElement !== canvas) { captureMouse(); return; }
		inspection.updateTarget(new THREE.Vector2());
		const animal = world.identifyAnimal(player.camera);
		if (animal && animal.distance < inspection.targetDistance) { showAnimalName(animal.kind, animal.distance); return; }
		hideAnimalName();
		if (inspection.target !== null) { beginInspection(); return; }
	}
	pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, inspection: inspection.inspecting };
	canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', event => {
	if (!active) return;
	if (!pointer || event.pointerId !== pointer.id) return;
	const horizontal = event.clientX - pointer.x, vertical = event.clientY - pointer.y;
	if (pointer.inspection) inspection.rotate(horizontal, vertical);
	else if (touchDevice) player.look(horizontal * 1.6, vertical * 1.6);
	pointer.x = event.clientX;
	pointer.y = event.clientY;
});
canvas.addEventListener('pointerup', () => { pointer = null; });
canvas.addEventListener('pointercancel', () => { pointer = null; });
canvas.addEventListener('wheel', event => {
	if (!active) return;
	event.preventDefault();
	if (inspection.inspecting) inspection.changeZoom(-Math.sign(event.deltaY) * 0.06);
	else player.walkWithWheel(event.deltaY, event.deltaMode, event.deltaX);
}, { passive: false });
const directions = { forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD' };
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-move]')) {
	const direction = directions[button.dataset.move as keyof typeof directions];
	button.addEventListener('pointerdown', event => {
		if (!active || inspection.inspecting) return;
		event.preventDefault();
		button.setPointerCapture(event.pointerId);
		player.keys.add(direction);
	});
	for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(name, () => player?.keys.delete(direction));
}

warmUpVoices(Object.keys(voiceLines));
for (const type of ['pointerdown', 'keydown'] as const) addEventListener(type, () => unlockVoice(), { passive: true });
async function boot(): Promise<void> {
	try {
		renderer = new THREE.WebGLRenderer({ canvas, antialias: !touchDevice, powerPreference: 'high-performance' });
		const context = renderer.getContext();
		const debugInfo = context.getExtension('WEBGL_debug_renderer_info');
		const graphicsName = debugInfo ? String(context.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)) : '';
		qualityLow = qualityLow || /swiftshader|llvmpipe|software|microsoft basic render|\bwarp\b/i.test(graphicsName);
		element<HTMLSelectElement>('quality').value = qualityLow ? 'low' : 'high';
		renderer.setClearColor('#c7d9d6');
		renderer.outputColorSpace = THREE.SRGBColorSpace;
		renderer.toneMapping = THREE.ACESFilmicToneMapping;
		renderer.toneMappingExposure = 1.05;
		renderer.shadowMap.enabled = true;
		renderer.shadowMap.type = THREE.PCFSoftShadowMap;
		renderer.autoClear = false;
		resize();
		await RAPIER.init();
		world = new ForestWorld();
		world.onAnimalCall = (kind, distance, repeats, volume) => audio.animalCry(kind, distance, repeats, volume);
		world.onEagleSound = (sound, distance, volume) => audio.eagleSound(sound, distance, volume);
		world.onFishSplash = (x, y, z, strength) => audio.splash(Math.hypot(x - player.camera.position.x, y - player.camera.position.y, z - player.camera.position.z), strength);
		const [assets] = await Promise.all([
			world.initialize(fraction => { element('loading-progress').style.width = `${Math.round(fraction * 100)}%`; }),
			audio.preloadAnimalCalls(),
		]);
		player = new PlayerController(world.physics);
		player.ladders = world.ladders;
		if (import.meta.env.DEV) (window as unknown as { __dbg: unknown }).__dbg = { world, player };
		inspection = new InspectionController(world, player.camera, assets, finding => {
			if (finding.decision === 'keep') audio.collection(finding.edible);
			showFeedback(finding);
			updateBasket(inspection);
			if (finding.gameOver) {
				finishWalk(t('Your score fell below zero.'));
			}
		});
		if (import.meta.env.DEV) (window as unknown as { __dbg: Record<string, unknown> }).__dbg.inspection = inspection;
		world.setQuality(qualityLow);
		ready = true;
		resize();
		element('loading').hidden = true;
		element<HTMLButtonElement>('start').disabled = false;
		canvas.tabIndex = -1;
		updateUI();
		const clock = new THREE.Clock();
		let accumulator = 0;
		let footstep = 0;
		renderer.setAnimationLoop(() => {
			const delta = Math.min(clock.getDelta(), 0.1);
			if (foresterOpen) { world.foresterMouth = voiceLevel(); world.animateForesterBody(delta); player.aimAt(world.foresterMesh.position.clone().setY(world.foresterMesh.position.y + 0.95), delta); needsRender = true; }
			if (!active && !needsRender) return;
			needsRender = false;
			if (active) {
				accumulator += delta;
				while (accumulator >= 1 / 60) {
					player.step(1 / 60, !inspection.inspecting);
					world.physics.timestep = 1 / 60;
					world.physics.step();
					accumulator -= 1 / 60;
				}
				player.syncCamera(delta);
				inspection.update(delta, player.moving);
				inspection.updateTarget();
				player.camera.getWorldDirection(world.viewDirection).setY(0).normalize();
				world.update(delta, player.camera.position);
				world.updateForester(delta, player.camera.position, player.moving, player.quiet, player.camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize());
				if (world.encounter && inspection.collection.endWalk(world.encounter)) {
					finishWalk(world.encounter === 'adder' ? (language === 'ru' ? 'Вы остались слишком близко к гадюке, и она укусила вас. Яд закончил эту прогулку.' : 'You stayed too close to an adder and it bit you. Its venom ended this walk.') : language === 'ru' ? `Вы слишком близко подошли к ${world.encounter === 'bear' ? 'бурому медведю' : 'волку'}. Его предупреждение закончило эту прогулку.` : `You approached a ${world.encounter === 'bear' ? 'brown bear' : 'wolf'} too closely. Its warning ended this walk.`);
				}
				if (!inspection.collection.gameOver && world.forester.mode === 'questioning' && !foresterOpen) {
					const report = world.forester.inspect(inspection.collection.totalWeightGrams, world.disturbances);
					if (report) {
						foresterOpen = true; active = false; needsRender = true; player.clearInput(); audio.pause(); releaseMouse();
						element('forester-fines').textContent = language === 'ru' ? `Корзина: ${inspection.collection.totalWeightGrams} г. Всего штрафов: ${report.totalFines.toLocaleString('ru-RU')} EUR.` : `Basket: ${inspection.collection.totalWeightGrams} g. Total fines: EUR ${report.totalFines.toLocaleString('en-GB')}.`;
						element('fine-total').textContent = `EUR ${report.totalFines.toLocaleString('en-GB')}`;
						element('fine-hud').hidden = report.totalFines === 0;
						beginConversation(report.dialogue);
						element('forester-dialog').hidden = false; element('forester-continue').focus();
					}
				}
				if (player.moving && !player.quiet) {
					footstep += delta;
					if (footstep > (player.running ? 0.30 : 0.48)) { audio.footstep(); footstep = 0; }
				}
			}
			updateUI();
			renderer.clear();
			renderer.render(world.scene, player.camera);
			renderer.clearDepth();
			renderer.render(inspection.foreground, inspection.viewCamera);
		});
		canvas.addEventListener('webglcontextlost', event => {
			event.preventDefault();
			pause();
			element('loading-status').textContent = t('Graphics connection lost. Reload to return to the woodland.');
			element('loading').hidden = false;
			element<HTMLButtonElement>('start').disabled = true;
		});
	} catch (error) {
		console.error(error);
		element('loading-status').textContent = t('The woodland could not load. Check WebGL support and reload to try again.');
		element('loading-progress').style.width = '0';
	}
}

void boot();
