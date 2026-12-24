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
import { BinocularsView, binocularsSensitivity, handSway, magnifiedFov, binocularsStartZoom } from './binoculars';
import { element, mountUI, wireLanguageChoice, setSoundIcon, setPauseIcon, showFeedback, updateBasket, updateBerryBasket, updateFishBasket, updateHudCounts, showBerryFeedback, updateHistory, updateForestMap, updateMinimap, updateAnimalDiscoveries, showAnimalName, showLabelName, hideAnimalName , updateFishHud, showFishFeedback, updateFishingHud } from './ui';
import { AttemptHistory } from './history';
import { BerryBasket, berrySpecies } from './berries';
import { FishBasket } from './fishing';
import type { FishCatch } from './fishing';
import type { BerryPick } from './berries';
import type { AnimalKind } from './wildlife';
import { labelDetail, labelTitle } from './labels';
import type { LabelSpot } from './labels';
import { scientificNames, mushroomName } from './mushrooms';
import { isSavannaCreature } from './savanna-kinds';
import { animalName } from './wildlife';
/** The end-of-walk line for a savanna animal that reached the walker: the one that charged, or the crocodile that lunged from the water. */
function savannaEnding(kind: string | null): string {
	const ru = language === 'ru', name = kind && isSavannaCreature(kind) ? animalName(kind).toLowerCase() : ru ? 'зверь' : 'animal';
	if (kind === 'crocodile') return ru ? 'Вы подошли к воде слишком близко. Крокодил выскочил из неё и схватил вас. Прогулка окончена.' : 'You stood too close to the water. The crocodile lunged out of it and seized you. The walk was over.';
	if (kind === 'lion' || kind === 'lioness' || kind === 'leopard' || kind === 'hyena') return ru ? `Вы не ушли от животного (${name}) после трёх предупреждений. Оно прыгнуло, и прогулка закончилась.` : `You did not leave after the ${name}'s three warnings. It sprang and the walk was over.`;
	return ru ? `Вы остались слишком близко (${name}) после трёх предупреждений. Оно бросилось в атаку, и прогулка закончилась.` : `You stayed too close to the ${name} after its three warnings. It charged and the walk was over.`;
}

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
let berryOpen = false;
let fishOpen = false;
const berryBasket = new BerryBasket();
const fishBasket = new FishBasket();
let lastAimType = '';
let berryAim: ReturnType<ForestWorld['berryTarget']> = null;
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
	captureDesired = false; hadMouseLock = false;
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
	basketOpen = false; berryOpen = false; fishOpen = false;
	element('menu').hidden = true;
	element('basket-panel').hidden = true; element('berry-panel').hidden = true; element('fish-panel').hidden = true;
	element('feedback').hidden = true;
	element('capture-error').hidden = true;
	player.clearInput();
	audio.resume();
	setPauseIcon(false);
	canvas.focus();
	if (!inspection.inspecting || inspection.mode === 'releasing') captureMouse();
	updateUI();
}

function pause(showBasket = false, berries = false, fish = false): void {
	if (!ready || !started || inspection.collection.gameOver || foresterOpen || historyOpen || controlsOpen || mapOpen || animalOverviewOpen) return;
	active = false;
	needsRender = true;
	basketOpen = showBasket && !berries && !fish; berryOpen = showBasket && berries; fishOpen = showBasket && fish;
	player.clearInput();
	world.lake.rod.reelHeld = false;
	audio.pause();
	setPauseIcon(true);
	releaseMouse();
	element('menu').hidden = showBasket;
	element('basket-panel').hidden = !showBasket || berries || fish; element('berry-panel').hidden = !showBasket || !berries; element('fish-panel').hidden = !showBasket || !fish;
	element('menu-title').textContent = t('A quiet moment');
	element('start').innerHTML = `<span>${t('Resume walk')}</span><span aria-hidden="true">&rarr;</span>`;
	element('settings').hidden = false;
	updateBasket(inspection); updateBerryBasket(berryBasket); updateFishBasket(fishBasket);
	updateUI();
	(showBasket ? element(fish ? 'close-fish' : berries ? 'close-berries' : 'close-basket') : element('start')).focus();
}

function beginInspection(quick = false): void {
	if (!active || !inspection.inspect(quick)) return;
	element('feedback').hidden = true;
	if (quick) { audio.rustle(); updateUI(); return; }
	player.clearInput();
	releaseMouse();
	updateUI();
}

function pickBerries(): void {
	if (!active || inspection.inspecting || !berryAim) return;
	if (!inspection.pickBerries(berryAim.plant)) return;
	berryAim = null;
	player.clearInput();
	element('feedback').hidden = true;
	releaseMouse();
	updateUI();
}

/** Berries on the palm were kept (into the berry basket and the score) or thrown away. */
function berriesDecided(decision: 'keep' | 'discard', pick: BerryPick): void {
	if (decision !== 'keep') return;
	berryBasket.add(pick);
	audio.collection(pick.edible);
	showBerryFeedback(pick);
	updateBerryBasket(berryBasket);
	if (inspection.collection.award(pick.points) && inspection.collection.gameOver) finishWalk(t('Your score fell below zero.'));
}

type Aim = { type: 'animal'; distance: number; kind: AnimalKind } | { type: 'label'; distance: number; spot: LabelSpot } | { type: 'berries' | 'mushroom' | 'boat' | 'binoculars'; distance: number } | null;
/** The nearest thing under the finder: an animal, a berry plant or a mushroom. */
function currentAim(): Aim {
	if (!active || inspection.inspecting || binoView?.on) return null;
	// In the boat the only thing to do besides fishing is to step out again, when the pier or the shore is within reach.
	if (world.lake.riding) { berryAim = null; return world.lake.rod.busy || !world.lake.landingSpot() ? null : { type: 'boat', distance: 0 }; }
	berryAim = world.berryTarget(player.camera);
	const animal = world.identifyAnimal(player.camera);
	const options: NonNullable<Aim>[] = [];
	if (animal) options.push({ type: 'animal', distance: animal.distance, kind: animal.kind });
	if (berryAim) options.push({ type: 'berries', distance: berryAim.distance });
	const lens = world.binocularsPoint;
	if (lens) {
		// The binoculars on the rail are picked up when the finder passes within a hand's width of them, close by.
		const toward = lens.clone().sub(player.camera.position), reach = toward.length(), along = toward.dot(player.camera.getWorldDirection(new THREE.Vector3()));
		if (reach < 2.6 && along > 0 && Math.sqrt(Math.max(0, reach * reach - along * along)) < 0.3) options.push({ type: 'binoculars', distance: reach });
	}
	if (world.lake.canBoard(player.camera.position)) options.push({ type: 'boat', distance: world.lake.distanceTo(player.camera.position) });
	if (inspection.target !== null) options.push({ type: 'mushroom', distance: inspection.targetDistance });
	// Things that can be picked or are alive always come first, so a bush or tree behind them never takes their click; plants and droppings are named only when nothing else is under the finder.
	if (!options.length) { const label = world.labelTarget(player.camera); if (label) return { type: 'label', distance: label.distance, spot: label.spot }; }
	return options.sort((first, second) => first.distance - second.distance)[0] ?? null;
}

/** E, click or the touch button: name the animal, pick the berries or inspect the mushroom, whichever is nearest under the finder. */
function interact(): void {
	const aim = currentAim();
	if (!aim) return;
	if (aim.type === 'animal') showAnimalName(aim.kind, aim.distance);
	else if (aim.type === 'label') showLabelName(labelTitle(aim.spot.text), labelDetail(aim.spot.text), aim.distance);
	else if (aim.type === 'binoculars') { hideAnimalName(); enterBinoculars(); }
	else if (aim.type === 'boat') { hideAnimalName(); if (world.lake.riding) world.lake.leave(player); else world.lake.board(player, player.camera); audio.splash(0, 0.3); }
	else { hideAnimalName(); if (aim.type === 'berries') pickBerries(); else beginInspection(); }
}

// --- Binoculars: lie on the lookout's rail; picking them up narrows the view to two circles and magnifies it. ---
let binoView: BinocularsView, baseFov = 60, binoTime = 0, binoClock = 0, binoKey = '', binoShownAt = 0, binoMisses = 0, binoFocusAt = 0;
function applyBinocularZoom(): void { player.camera.fov = magnifiedFov(baseFov, binoView.zoom); player.camera.updateProjectionMatrix(); }
function setBinocularZoom(zoom: number): void {
	const before = binoView.zoom;
	binoView.setZoom(zoom);
	if (binoView.zoom === before) return;
	applyBinocularZoom();
	if (performance.now() - binoFocusAt > 70) { binoFocusAt = performance.now(); audio.binocularsFocus(); }
}
function enterBinoculars(): void {
	if (!active || binoView.on || inspection.inspecting) return;
	player.clearInput(); hideAnimalName();
	binoView.show(binoView.zoom);
	applyBinocularZoom();
	// Raised to the eye, they always start on the bees' hollow; from there the walker looks wherever they like.
	if (world.beeTree) player.aimAt(world.beeTree.entranceWorld(new THREE.Vector3()), Infinity);
	if (world.binoculars) world.binoculars.visible = false;   // they are in the walker's hands now
	world.setTowerSeeThrough(true);
	document.body.dataset.binoculars = 'on'; binoKey = ''; binoMisses = 0; binoClock = 1;
	audio.binocularsRaise(true); audio.setBinocularBreath(true);
	needsRender = true;
}
function exitBinoculars(sound = true): void {
	if (!binoView?.on) return;
	binoView.hide();
	player.camera.fov = baseFov; player.camera.updateProjectionMatrix(); player.sway.set(0, 0); player.syncCamera(0);
	if (world.binoculars) world.binoculars.visible = true;
	world.setTowerSeeThrough(false);
	delete document.body.dataset.binoculars;
	audio.setBinocularBreath(false); if (sound) audio.binocularsRaise(false);
	hideAnimalName(); needsRender = true;
}
/** Names whatever the reticle rests on: an animal or a plant, a long way off. */
function nameThroughBinoculars(): void {
	const animal = world.identifyAnimal(player.camera, new THREE.Vector2(), 140), label = world.labelTarget(player.camera, true);
	let key = '', show: (() => void) | null = null;
	if (animal && (!label || animal.distance <= label.distance)) { key = `a:${animal.kind}`; show = () => showAnimalName(animal.kind, animal.distance); }
	else if (label) { key = `l:${label.spot.text.en}:${Math.round(label.spot.x)}:${Math.round(label.spot.z)}`; show = () => showLabelName(labelTitle(label.spot.text), labelDetail(label.spot.text), label.distance); }
	if (!show) { if (++binoMisses >= 3 && binoKey) { binoKey = ''; hideAnimalName(); } return; }
	binoMisses = 0;
	if (key !== binoKey || performance.now() - binoShownAt > 3000) { binoKey = key; binoShownAt = performance.now(); show(); }
}

function finishWalk(message: string): void {
	attempts.finish(inspection.collection.gameOverReason ?? 'score', inspection.collection.score);
	active = false;
	needsRender = true;
	basketOpen = false; berryOpen = false; fishOpen = false;
	player.clearInput();
	audio.pause();
	releaseMouse();
	element('menu').hidden = true;
	element('basket-panel').hidden = true; element('berry-panel').hidden = true; element('fish-panel').hidden = true;
	element('game-over').hidden = false;
	element('final-score').textContent = language === 'ru' ? `Очки за грибы: ${inspection.collection.score}. Встречи с животными: ${world.discoveries.score} ${pointsWord(world.discoveries.score)} (найдено: ${world.discoveries.individuals.size}).` : `Mushroom score: ${inspection.collection.score} points. Animal discoveries: ${world.discoveries.score} points (${world.discoveries.individuals.size} found).`;
	element('game-over-reason').textContent = message;
	element('restart-game').focus();
}

/** A fish was brought into the boat: into the fish basket, 20 points, and a note on screen. */
function fishCaught(fish: FishCatch): void {
	fishBasket.add(fish);
	audio.collection(true);
	showFishFeedback(fish);
	if (inspection.collection.award(fish.points) && inspection.collection.gameOver) finishWalk(t('Your score fell below zero.'));
}

function decide(choice: 'keep' | 'discard'): void {
	if (!active || !inspection.choose(choice)) return;
	audio.rustle();
	captureMouse();
	updateUI();
}

// Browser extensions (e.g. a search-as-you-type overlay) react to letters typed on a page that has no focused field, steal focus and release the mouse. A focused hidden field makes them leave the keys alone.
const keySink = document.createElement('input');
keySink.id = 'key-sink'; keySink.type = 'text'; keySink.autocomplete = 'off'; keySink.tabIndex = -1; keySink.readOnly = true;
keySink.setAttribute('aria-hidden', 'true'); keySink.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;border:0;padding:0;pointer-events:none;caret-color:transparent';
document.body.append(keySink);
function holdKeyboardFocus(): void {
	if (touchDevice || !active || document.activeElement === keySink) return;
	if (document.activeElement === document.body || document.activeElement instanceof HTMLButtonElement || document.activeElement === canvas) keySink.focus({ preventScroll: true });
}

function updateUI(): void {
	if (!ready) return;
	holdKeyboardFocus();
	attempts.update(inspection.collection.score);
	const mode = inspection.collection.gameOver ? 'game-over' : foresterOpen ? 'questioning' : !started ? 'start' : !active ? basketOpen || berryOpen || fishOpen ? 'basket' : 'paused' : inspection.mode;
	document.body.dataset.mode = mode;
	const playingInput = active && !inspection.inspecting && (touchDevice || document.pointerLockElement === canvas);
	document.body.dataset.inputMode = playingInput ? 'playing' : 'controls';
	element('score-value').textContent = String(inspection.collection.score);
	updateHudCounts(inspection, berryBasket, world.berries.edibleTotal);
	updateFishHud(fishBasket); updateFishingHud(world.lake.rod, world.lake.riding && active);
	element('animal-scores').hidden = inspection.inspecting || mapOpen || historyOpen || foresterOpen || inspection.collection.gameOver;
	updateAnimalDiscoveries(world, player.camera, active && !inspection.inspecting);
	element('crosshair').hidden = !playingInput || !!binoView?.on;
	if (!active || inspection.inspecting) hideAnimalName();
	element('minimap').hidden = !active || inspection.inspecting;
	if (active && !inspection.inspecting) updateMinimap(world, player.camera.position, player.heading());
	const aim = currentAim();
	element('inspect-button').hidden = !aim;
	element('crosshair').classList.toggle('target', !!aim);
	const aimKey = aim ? `${aim.type}${aim.type === 'label' ? aim.spot.kind : ''}${world.lake.riding}` : '';
	if (aim && aimKey !== lastAimType) {
		lastAimType = aimKey;
		element('inspect-button').querySelector('span')!.textContent = t(aim.type === 'animal' ? 'Inspect animal' : aim.type === 'label' ? (aim.spot.kind === 'dropping' ? 'Inspect droppings' : aim.spot.kind === 'track' ? 'Inspect tracks' : aim.spot.kind === 'remains' ? 'Inspect remains' : aim.spot.text.generic ? 'Inspect' : 'Inspect plant') : aim.type === 'berries' ? 'Inspect berries' : aim.type === 'boat' ? (world.lake.riding ? 'Leave the boat' : 'Board the boat') : aim.type === 'binoculars' ? 'Look through binoculars' : 'Inspect mushroom');
	}
	element('inspection-ui').hidden = !active || !inspection.inspecting || inspection.quick;
	element('touch-controls').hidden = !touchDevice || !active || inspection.inspecting || !!binoView?.on;
	element('run-toggle').setAttribute('aria-pressed', String(player.keys.has('ShiftLeft')));
	element('quiet-toggle').setAttribute('aria-pressed', String(player.keys.has('KeyC')));
	element('location-bar').hidden = inspection.inspecting && active;
	element('weight-alert').hidden = !inspection.collection.overweight || inspection.inspecting || inspection.collection.gameOver;
	for (const id of ['keep', 'discard', 'cancel-inspect', 'rotate-left', 'rotate-right', 'tilt', 'zoom']) element<HTMLButtonElement>(id).disabled = inspection.busy;
	if (mode !== lastMode) {
		lastMode = mode;
		const specimen = inspection.collection.held, berries = inspection.heldBerries;
		element('specimen-name').textContent = berries ? (language === 'ru' ? berrySpecies[berries.kind].russian : berrySpecies[berries.kind].english) : specimen ? mushroomName(specimen.kind) : '';
		element('specimen-scientific').textContent = berries ? berrySpecies[berries.kind].latin : specimen ? scientificNames[specimen.kind] : '';
		element('keep').querySelector('span')!.textContent = t(berries ? 'Keep in berry basket' : 'Keep in basket');
		if (mode === 'examining' || mode === 'berries') element('keep').focus({ preventScroll: true });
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
for (const tab of document.querySelectorAll<HTMLButtonElement>('.basket-tabs button')) tab.addEventListener('click', () => pause(true, tab.dataset.basket === 'berries', tab.dataset.basket === 'fish'));
element('berry-button').addEventListener('click', () => berryOpen ? resume() : pause(true, true));
element('close-berries').addEventListener('click', resume);
element('fish-hud').addEventListener('click', () => fishOpen ? resume() : pause(true, false, true));
element('close-fish').addEventListener('click', resume);
element('fish-resume').addEventListener('click', resume);
element('berry-resume').addEventListener('click', resume);
element('basket-resume').addEventListener('click', resume);
element('inspect-button').addEventListener('click', interact);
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
	berryBasket.reset(); berryAim = null; updateBerryBasket(berryBasket);
	fishBasket.reset(); updateFishHud(fishBasket);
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
function openMap(mode: 'animals' | 'mushrooms' | 'berries' | 'fish' | 'droppings' | 'tracks' = 'animals'): void {
	if (!ready || foresterOpen || historyOpen || controlsOpen || animalOverviewOpen) return;
	if (active) pause();
	mapOpen = true; element('menu').hidden = true;
	updateForestMap(world, player.camera.position, player.heading(), mode, inspection.collection.specimens, fishBasket);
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
element('berry-map-button').addEventListener('click', () => openMap('berries'));
element('fish-map-button').addEventListener('click', () => openMap('fish'));
element('dropping-map-button').addEventListener('click', () => openMap('droppings'));
element('track-map-button').addEventListener('click', () => openMap('tracks'));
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
// Esc is reserved by browsers to release the mouse (and to leave full screen). Some (Safari) do not always send pointerlockchange or the key,
// so the frame loop also notices a lost lock; whichever fires first pauses the game.
let hadMouseLock = false;
function pauseIfMouseLockLost(): void {
	if (document.pointerLockElement === canvas) { hadMouseLock = true; return; }
	if (!hadMouseLock || !active || !captureDesired || touchDevice || capturePending) return;
	hadMouseLock = false;
	pause();
}
document.addEventListener('webkitpointerlockchange', () => { capturePending = false; pauseIfMouseLockLost(); if (ready) updateUI(); });
document.addEventListener('pointerlockchange', () => {
	capturePending = false;
	if (document.pointerLockElement === canvas) hadMouseLock = true;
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
	if (event.code === 'KeyV' && !((event.target instanceof HTMLInputElement && event.target.id !== 'key-sink') || event.target instanceof HTMLSelectElement)) { event.preventDefault(); toggleSound(); return; }
	if (event.target instanceof HTMLSelectElement) return;
	if (controlsOpen) { if (event.code === 'Escape' || event.code === 'KeyH') closeControls(false); return; }
	if (animalOverviewOpen) { if (event.code === 'Escape') closeAnimalOverview(); return; }
	if (mapOpen) { if (event.code === 'Escape' || event.code === 'KeyM') closeMap(false); return; }
	if (historyOpen) { if (event.code === 'Escape') closeHistory(false); return; }
	if (event.code === 'KeyM') { openMap('animals'); return; }
	if (event.code === 'KeyH') { openControls(); return; }
	if (event.code === 'Escape' || event.code === 'KeyP') {
		if (active) pause();
		return;
	}
	if (binoView?.on) {
		// E, Q, Backspace (or Esc, which also pauses) put the binoculars down.
		if (event.code === 'KeyE' || event.code === 'KeyQ' || event.code === 'Backspace') { exitBinoculars(); event.preventDefault(); }
		return;
	}
	if (event.code === 'KeyB' && started) active ? pause(true) : resume();
	if (event.code === 'KeyG' && started) active ? pause(true, true) : resume();
	if (event.code === 'KeyN' && started) active ? pause(true, false, true) : resume();
	if (active && world.lake.riding && !event.repeat && !event.ctrlKey && !event.metaKey) {
		if (event.code === 'Digit1') world.lake.rod.select('float');
		else if (event.code === 'Digit2') world.lake.rod.select('spinning');
		else if (event.code === 'KeyR') world.lake.rod.select(world.lake.rod.tackle === 'float' ? 'spinning' : 'float');
	}
	if (event.code === 'KeyE' && active) interact();
	if (event.code === 'KeyF' && active && !inspection.inspecting) { inspection.updateTarget(new THREE.Vector2()); beginInspection(true); }
});
document.addEventListener('mousemove', event => {
	if (!active || document.pointerLockElement !== canvas) return;
	// Chrome on Windows can emit one huge movement delta when the pointer lock engages; drop it instead of spinning the view.
	if (Math.abs(event.movementX) > 600 || Math.abs(event.movementY) > 600) return;
	if (!inspection.inspecting) { const slow = binoView?.on ? binocularsSensitivity(binoView.zoom) : 1; player.look(event.movementX * slow, event.movementY * slow); }
});
canvas.addEventListener('contextmenu', event => { if (binoView?.on) event.preventDefault(); });
canvas.addEventListener('pointerdown', event => {
	if (!active) return;
	if (binoView?.on) {
		// Right click puts the binoculars down; a left click or a touch just drags the view.
		if (event.pointerType === 'mouse' && event.button === 2) { exitBinoculars(); return; }
		if (event.pointerType === 'mouse' && document.pointerLockElement !== canvas) captureMouse();
		if (event.pointerType === 'mouse') return;
	}
	if (event.pointerType === 'mouse' && event.button !== 0) return;
	if (world.lake.riding && !inspection.inspecting) {
		if (event.pointerType === 'mouse' && document.pointerLockElement !== canvas) { captureMouse(); return; }
		world.lake.pointer(true, player.camera); return;
	}
	if (event.pointerType === 'mouse' && !inspection.inspecting) {
		if (document.pointerLockElement !== canvas) { captureMouse(); return; }
		inspection.updateTarget(new THREE.Vector2());
		if (currentAim()) { interact(); return; }
		hideAnimalName();
	}
	pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, inspection: inspection.inspecting };
	canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', event => {
	if (!active) return;
	if (!pointer || event.pointerId !== pointer.id) return;
	const horizontal = event.clientX - pointer.x, vertical = event.clientY - pointer.y;
	if (pointer.inspection) inspection.rotate(horizontal, vertical);
	else if (touchDevice) { const slow = binoView?.on ? binocularsSensitivity(binoView.zoom) : 1; player.look(horizontal * 1.6 * slow, vertical * 1.6 * slow); }
	pointer.x = event.clientX;
	pointer.y = event.clientY;
});
canvas.addEventListener('pointerup', () => { pointer = null; if (ready && world.lake.riding) world.lake.pointer(false, player.camera); });
canvas.addEventListener('pointercancel', () => { pointer = null; if (ready && world.lake.riding) world.lake.pointer(false, player.camera); });
canvas.addEventListener('wheel', event => {
	if (!active) return;
	event.preventDefault();
	if (binoView?.on) setBinocularZoom(binoView.zoom * (event.deltaY < 0 ? 1.1 : 1 / 1.1));
	else if (inspection.inspecting) inspection.changeZoom(-Math.sign(event.deltaY) * 0.06);
	// Browsers turn Shift + wheel into a horizontal scroll (deltaY 0): treat it as forward/back so Shift + wheel runs instead of strafing.
	else if (event.shiftKey && event.deltaY === 0 && event.deltaX !== 0) player.walkWithWheel(event.deltaX, event.deltaMode, 0);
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

// Some browsers (Yandex, Opera, Firefox quick find) open a search box when a printable key goes unhandled; this game has no text fields to type into.
addEventListener('keydown', event => {
	if (event.ctrlKey || event.metaKey || event.altKey) return;
	if ((event.target instanceof HTMLInputElement && event.target.id !== 'key-sink') || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement) return;
	if (event.key.length === 1 && event.key !== ' ') event.preventDefault();
});
addEventListener('keypress', event => {
	if (event.ctrlKey || event.metaKey || event.altKey) return;
	if ((event.target instanceof HTMLInputElement && event.target.id !== 'key-sink') || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement) return;
	if (event.key.length === 1 && event.key !== ' ') event.preventDefault();
});
warmUpVoices(Object.keys(voiceLines));
for (const type of ['pointerdown', 'keydown'] as const) addEventListener(type, () => { unlockVoice(); audio.nudge(); }, { passive: true });
addEventListener('focus', () => audio.nudge()); document.addEventListener('visibilitychange', () => { if (!document.hidden) audio.nudge(); });
async function boot(): Promise<void> {
	try {
		renderer = new THREE.WebGLRenderer({ canvas, antialias: !touchDevice, powerPreference: 'high-performance' });
		renderer.localClippingEnabled = true;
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
		// PCFShadowMap, not PCFSoftShadowMap: three r182 has dropped the soft type, and asking for it leaves every shadow hard and blocky (one texel, unfiltered).
		renderer.shadowMap.type = THREE.PCFShadowMap;
		renderer.autoClear = false;
		resize();
		await RAPIER.init();
		world = new ForestWorld();
		world.onAnimalCall = (kind, distance, repeats, volume) => audio.animalCry(kind, distance, repeats, volume);
		world.onEagleSound = (sound, distance, volume) => audio.eagleSound(sound, distance, volume);
		world.onHighlandSound = (sound, distance, pitch) => audio.highlandSound(sound, distance, pitch);
		world.onDesertSound = (sound, distance, pitch, volume) => audio.desertSound(sound, distance, pitch, volume);
		world.onWater = levels => audio.setWater(levels);
		world.onAmbience = (regions, seconds) => audio.setAmbience(regions, seconds);
		world.onFishSplash = (x, y, z, strength) => audio.splash(Math.hypot(x - player.camera.position.x, y - player.camera.position.y, z - player.camera.position.z), strength);
		const [assets] = await Promise.all([
			world.initialize(fraction => { element('loading-progress').style.width = `${Math.round(fraction * 100)}%`; }),
			audio.preloadAnimalCalls(),
		]);
		player = new PlayerController(world.physics);
		player.ladders = world.ladders;
		baseFov = player.camera.fov;
		binoView = new BinocularsView(document.body);
		binoView.zoom = binocularsStartZoom;
		binoView.onZoom = factor => setBinocularZoom(binoView.zoom * factor);
		binoView.onClose = () => exitBinoculars();
		if (import.meta.env.DEV) (window as unknown as { __dbg: unknown }).__dbg = { world, player };
		inspection = new InspectionController(world, player.camera, assets, finding => {
			if (finding.decision === 'keep') audio.collection(finding.edible);
			showFeedback(finding);
			updateBasket(inspection);
			if (finding.gameOver) {
				finishWalk(t('Your score fell below zero.'));
			}
		});
		inspection.onBerryDecision = berriesDecided;
		world.lake.attach(inspection.foreground);
		world.lake.onCatch = fishCaught; world.lake.basket = fishBasket;
		if (import.meta.env.DEV) (window as unknown as { __dbg: Record<string, unknown> }).__dbg.inspection = inspection;
		if (import.meta.env.DEV) (window as unknown as { __dbg: Record<string, unknown> }).__dbg.THREE = THREE;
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
			pauseIfMouseLockLost();
			if (!active && binoView?.on) exitBinoculars(false);
			if (foresterOpen) { world.foresterMouth = voiceLevel(); world.animateForesterBody(delta); player.aimAt(world.foresterMesh.position.clone().setY(world.foresterMesh.position.y + 0.95), delta); needsRender = true; }
			if (!active && !needsRender) return;
			needsRender = false;
			if (active) {
				accumulator += delta;
				while (accumulator >= 1 / 60) {
					player.step(1 / 60, !inspection.inspecting && !binoView.on);
					world.physics.timestep = 1 / 60;
					world.physics.step();
					accumulator -= 1 / 60;
				}
				if (binoView.on) { binoTime += delta; handSway(binoTime, binoView.zoom, player.sway); if ((binoClock += delta) > 0.2) { binoClock = 0; nameThroughBinoculars(); } } else if (player.sway.lengthSq() > 0) player.sway.set(0, 0);
				player.syncCamera(delta);
				world.lake.update(delta, player.camera);
				inspection.update(delta, player.moving);
				inspection.updateTarget();
				berryAim = inspection.inspecting ? null : world.berryTarget(player.camera);
				player.camera.getWorldDirection(world.viewDirection).setY(0).normalize();
				player.camera.getWorldDirection(world.lookDirection);
				world.update(delta, player.camera.position);
				world.updateForester(delta, player.camera.position, player.moving, player.quiet, player.camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize());
				if (world.encounter && inspection.collection.endWalk(world.encounter === 'tarantula' ? 'scorpion' : world.encounter)) {
					finishWalk(world.encounter === 'savanna' ? savannaEnding(world.encounterKind) : world.encounter === 'tarantula' ? (language === 'ru' ? 'Вы не ушли от тарантула после трёх угроз, и он догнал вас и укусил. Прогулка закончилась.' : 'You stayed near the tarantula after its third threat display, and it ran you down and bit you. The walk was over.') : world.encounter === 'scorpion' ? (language === 'ru' ? 'Вы не ушли от скорпиона после трёх предупреждений хвостом, и он ужалил вас. Яд закончил эту прогулку.' : 'You stayed near the scorpion after its third tail-swing warning and it stung you. Its venom ended this walk.') : world.encounter === 'adder' && world.encounterKind && world.encounterKind !== 'adder' ? (language === 'ru' ? 'Вы остались слишком близко к ядовитой змее, и она укусила вас. Яд закончил эту прогулку.' : 'You stayed too close to a venomous snake and it bit you. Its venom ended this walk.') : world.encounter === 'snow-leopard' ? (language === 'ru' ? 'Вы не успели уйти от снежного барса. Он прыгнул, и прогулка закончилась.' : 'You did not get away from the snow leopard. It sprang and the walk was over.') : world.encounter === 'adder' ? (language === 'ru' ? 'Вы остались слишком близко к гадюке, и она укусила вас. Яд закончил эту прогулку.' : 'You stayed too close to an adder and it bit you. Its venom ended this walk.') : language === 'ru' ? `Вы слишком близко подошли к ${world.encounter === 'bear' ? 'бурому медведю' : 'волку'}. Его предупреждение закончило эту прогулку.` : `You approached a ${world.encounter === 'bear' ? 'brown bear' : 'wolf'} too closely. Its warning ended this walk.`);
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
			world.backdrop.render(renderer, player.camera);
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
