import type { IconNode } from 'lucide';
import {
  createIcons, Cherry, Dog, Fish, Sprout, ShoppingBasket, VolumeX, Volume2, Pause, Play, Hand, Sun, Map as MapIcon,
  RotateCcw, RotateCw, FlipVertical2, ZoomOut, ZoomIn, Undo2, MoveDownRight,
  ArrowRight, TriangleAlert, X, Leaf, Check, ChevronUp, ChevronDown, ChevronLeft, ChevronRight, History, Keyboard, Footprints, PawPrint, Feather, ArrowUpFromLine, Trophy,
} from 'lucide';
import type { Finding, Specimen, MushroomKind } from './mushrooms';
import { species, mushroomName, isMedicinal } from './mushrooms';
import { t, translateDom, collectedText, unit, pointsWord, language, setLanguage } from './i18n';
import type { Language } from './i18n';
import type { InspectionController } from './inspection';
import { berrySpecies } from './berries';
import type { BerryBasket, BerryKind, BerryPick } from './berries';
import { bog } from './bog';
import { zoneAt } from './mountain';
import type { AttemptHistory } from './history';
import { desertAmount } from './desert';
import { savannaMarkerColors, savannaSymbols } from './savanna-kinds';
import { insectMarkerColors, insectSymbols, isInsect } from './insects-types';
import { colonyMarkerColors, colonySymbols } from './colony-types';
import { inSavannaRect, savannaAmount, savannaBare, savannaClay, waterholes } from './savanna';
import { oasis } from './oasis';
import { mountainTerrain, damSite, habitatAt, pond, streamCenter, streamExtent, inWorld, mapView, trail } from './world';
import { beachAmount, hillRock, lake, lakePath, pier, shoreRadius } from './lake';
import { fishName, lakeFish, lakeStockTotal } from './fishing';
import type { FishBasket, FishCatch, Rod } from './fishing';
import type { ForestWorld } from './world';
import { animalName, animalNames, isSlug } from './wildlife';
import type { AnimalKind } from './wildlife';
import type { AnimalInstance } from './wildlife';
import * as THREE from 'three';

/** Lucide has no mushroom glyph; drawn here in the same 24px stroke style. */
const Mushroom: IconNode = ['svg', { xmlns: 'http://www.w3.org/2000/svg', width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, [
  ['path', { d: 'M12 3C6.5 3 3 7 3 11.5c0 .8.6 1.5 1.5 1.5h15c.9 0 1.5-.7 1.5-1.5C21 7 17.5 3 12 3Z' }],
  ['path', { d: 'M9.5 13v5.5a2.5 2.5 0 0 0 5 0V13' }],
  ['path', { d: 'M8 8.2h.01M13 6.5h.01M16 9.5h.01' }],
]];
const icons = {
  Mushroom, Cherry, Dog, Fish, Sprout, ShoppingBasket, VolumeX, Volume2, Pause, Play, Hand, Sun, Map: MapIcon, RotateCcw, RotateCw,
  FlipVertical2, ZoomOut, ZoomIn, Undo2, MoveDownRight, ArrowRight, TriangleAlert,
  X, Leaf, Check, ChevronUp, ChevronDown, ChevronLeft, ChevronRight, History, Keyboard, Footprints, PawPrint, Feather, ArrowUpFromLine, Trophy,
};

export function mountUI(): void {
  document.querySelector('#app')!.innerHTML = `
    <canvas id="forest" aria-label="First-person woodland mushroom gathering game"></canvas>
    <div class="shade"></div>
    <header class="topbar">
      <div class="brand"><i data-lucide="sprout"></i><div><h1>Understory</h1><span>THE NORTHERN WOODLAND</span></div></div>
      <div class="compass" aria-label="Compass"><span>W</span><span class="compass-dot"></span><strong id="bearing">N</strong><span class="compass-dot"></span><span>E</span><div class="compass-needle"></div></div>
      <nav aria-label="Game actions">
        <div class="basket-totals"><div id="score-hud" class="basket-button combined-basket stats-1" role="status" aria-label="Points" title="Points for mushrooms and berries"><i data-lucide="trophy"></i><span class="basket-stat"><strong id="score-value">0</strong><small>points</small></span></div><button id="animal-scores" aria-label="Open animal overview" aria-controls="animal-overview" aria-expanded="false" title="Animals found / total in forest"><span>ANIMALS</span><strong id="animal-found-count">0 / 0</strong><small id="animal-score-value">0</small></button><button id="basket-button" class="basket-button combined-basket stats-2" aria-label="Open basket" title="Mushrooms kept / edible mushrooms in the forest, and weight - open basket (B)"><i data-lucide="shopping-basket"></i><span class="basket-stat"><strong id="basket-count">0 / 0</strong><small>mushrooms</small></span><span class="basket-stat"><strong id="basket-weight">0 g</strong><small>weight</small></span></button><button id="berry-button" class="basket-button combined-basket stats-1" aria-label="Open berry basket" title="Berries and fruit kept / edible berries and fruit - berry basket (G)"><i data-lucide="cherry"></i><span class="basket-stat"><strong id="berry-count">0 / 0</strong><small>berries</small></span></button><div id="fish-hud" class="basket-button combined-basket stats-1" role="status" aria-label="Fish caught" title="Fish caught out of all in the lake (20 points for every fish)"><i data-lucide="fish"></i><span class="basket-stat"><strong id="fish-count">0</strong><small>fish</small></span></div></div>
        <button id="sound-button" class="icon-button" aria-label="Mute forest sound" title="Forest sound" aria-pressed="true"><i data-lucide="volume-2"></i></button>
        <button id="pause-button" class="icon-button" aria-label="Pause walk" title="Pause (Escape)"><i data-lucide="pause"></i></button>
        <button id="history-button" class="icon-button" aria-label="Attempt history" title="Attempt history"><i data-lucide="history"></i></button>
        <button id="mushroom-map-button" class="icon-button" aria-label="Mushroom map" title="Mushroom map"><i data-lucide="mushroom"></i></button>
        <button id="berry-map-button" class="icon-button" aria-label="Berry map" title="Berry map"><i data-lucide="cherry"></i></button>
        <button id="fish-map-button" class="icon-button" aria-label="Fish map" title="Fish map"><i data-lucide="fish"></i></button>
        <button id="map-button" class="icon-button" aria-label="Animal map" title="Animal map (M)"><i data-lucide="dog"></i></button>
        <button id="dropping-map-button" class="icon-button" aria-label="Droppings map" title="Droppings map"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.5 20.5c-2.2 0-3.5-1.3-3.5-3s1.3-3 3.5-3h13c2.2 0 3.5 1.3 3.5 3s-1.3 3-3.5 3z"/><path d="M7 14.5C5.8 14 5.5 13 5.5 12c0-1.6 1.3-2.8 3.2-2.8h6.6c1.9 0 3.2 1.2 3.2 2.8 0 1-.3 2-1.5 2.5"/><path d="M9 9.2C8.4 8.7 8.2 8 8.2 7.4c0-1.6 1.6-2.4 2.6-3.1C11.800 3.600 12.200 2.600 12 2c2.200.4 3.800 1.800 3.800 3.600 0 .5-.1 1-.4 1.400.8.4 1.300 1.100 1.300 1.700"/></svg></button>
        <button id="track-map-button" class="icon-button" aria-label="Tracks map" title="Tracks map"><i data-lucide="paw-print"></i></button>
        <button id="controls-button" class="icon-button" aria-label="Controls" title="Controls (H)"><i data-lucide="keyboard"></i></button>
      </nav>
    </header>
    <div id="weight-alert" role="alert" hidden><i data-lucide="triangle-alert"></i><span>Basket exceeds 2 kg</span><strong id="alert-weight"></strong></div>
    <div id="crosshair" aria-hidden="true"><span></span></div>
    <div id="animal-identification" role="status" aria-live="polite" hidden><div class="identification-text"><strong id="animal-identification-name"></strong><small id="animal-identification-detail" hidden></small></div><span id="animal-identification-distance"></span></div>
    <button id="inspect-button" class="inspect-prompt" hidden><i data-lucide="hand"></i><span>Inspect mushroom</span><kbd>E</kbd></button>
    <footer id="location-bar"><span class="trail-marker"></span><span id="location-name">Fernwood trail</span><span class="location-divider"></span><span>08:42 AM</span><span class="weather"><i data-lucide="sun"></i>14&deg;</span></footer>
    <section id="inspection-ui" aria-label="Mushroom inspection" hidden>
      <div class="inspection-heading"><span class="eyebrow">A CLOSER LOOK</span><h2 id="specimen-name"></h2><p id="specimen-scientific"></p></div>
      <div class="inspection-tools">
        <button id="rotate-left" class="icon-button" title="Rotate left" aria-label="Rotate left"><i data-lucide="rotate-ccw"></i></button>
        <button id="tilt" class="icon-button" title="Turn over" aria-label="Turn over"><i data-lucide="flip-vertical-2"></i></button>
        <button id="rotate-right" class="icon-button" title="Rotate right" aria-label="Rotate right"><i data-lucide="rotate-cw"></i></button>
        <span class="tool-divider"></span>
        <i data-lucide="zoom-out"></i><input id="zoom" type="range" min="0" max="100" value="50" aria-label="Inspection zoom"><i data-lucide="zoom-in"></i>
      </div>
      <div class="decision-bar">
        <button id="cancel-inspect" class="quiet-button" title="Leave on the ground without deciding (Escape)"><i data-lucide="undo-2"></i><span>Leave on ground</span></button>
        <button id="discard" class="secondary-button"><i data-lucide="move-down-right"></i><span>Discard</span></button>
        <button id="keep" class="primary-button"><i data-lucide="shopping-basket"></i><span>Keep in basket</span></button>
      </div>
    </section>
    <div id="feedback" role="status" aria-live="polite" hidden></div>
    <div id="fishing-hud" role="status" aria-live="polite" hidden><span id="fishing-message"></span><div class="fishing-bar" hidden><i id="fishing-progress"></i></div></div>
    <section id="forester-dialog" class="menu-overlay" role="dialog" aria-modal="true" aria-labelledby="forester-title" hidden><div class="menu-content"><span class="eyebrow">FOREST INSPECTION</span><h2 id="forester-title">The forester</h2><div id="forester-lines" aria-live="polite"></div><p id="forester-fines"></p><button id="forester-continue" class="primary-button">Continue walk<i data-lucide="arrow-right"></i></button><p class="safety">Fines and the 2 kg rule are fictional game rules, not legal advice.</p></div></section>
    <div id="fine-hud" hidden>FINES <strong id="fine-total">EUR 0</strong></div>
    <section id="game-over" class="menu-overlay" role="dialog" aria-modal="true" aria-labelledby="game-over-title" hidden><div class="menu-content"><span class="eyebrow">WALK FINISHED</span><h2 id="game-over-title">Game over</h2><p id="final-score" class="reserve"></p><button id="restart-game" class="primary-button"><i data-lucide="rotate-ccw"></i>Start a new walk</button><button id="results-history" class="quiet-button"><i data-lucide="history"></i>Attempt history</button><p id="game-over-reason" class="safety">Your score fell below zero.</p></div></section>
    <section id="menu" class="menu-overlay" aria-label="Walk menu">
      <div class="menu-content">
        <div id="language" role="group" aria-label="Language"><button type="button" data-lang="en" lang="en">English</button><button type="button" data-lang="ru" lang="ru">Русский</button></div>
        <span class="eyebrow">A WALK IN THE WOODS</span><h2 id="menu-title">Understory</h2>
        <p class="reserve">Fernwood nature reserve</p>
        <div id="loading"><div class="loading-track"><span id="loading-progress"></span></div><span id="loading-status">Opening the woodland...</span></div>
        <button id="start" class="primary-button" disabled><span>Begin walk</span><i data-lucide="arrow-right"></i></button>
        <p id="capture-error" role="alert" hidden></p>
        <button id="menu-history" class="quiet-button"><i data-lucide="history"></i>Attempt history</button>
        <div id="settings" hidden><label>Graphics<select id="quality"><option value="high">Full detail</option><option value="low">Reduced detail</option></select></label><button id="reset" class="quiet-button"><i data-lucide="rotate-ccw"></i>New walk</button></div>
        <p class="safety"><i data-lucide="triangle-alert"></i><span>A game, not a foraging guide. Never use it to identify wild mushrooms for eating.</span></p>
      </div>
      <div class="menu-coordinate">FERNWOOD &nbsp; / &nbsp; NORTHERN LOOP</div>
    </section>
    <aside id="basket-panel" aria-label="Basket contents" hidden>
      <div class="panel-top"><span class="eyebrow">TODAY'S FINDS</span><button id="close-basket" class="icon-button" aria-label="Close basket" title="Close basket"><i data-lucide="x"></i></button></div>
      <div class="basket-tabs" role="tablist"><button data-basket="mushrooms" role="tab" aria-selected="true" class="active">Mushroom basket</button><button data-basket="berries" role="tab" aria-selected="false" class="">Berry basket</button><button data-basket="fish" role="tab" aria-selected="false" class="">Fish basket</button></div><h2>Your basket</h2><p id="basket-summary">No mushrooms collected</p><div class="basket-metrics"><div><span>MUSHROOMS</span><strong id="basket-total-count">0</strong></div><div><span>TOTAL WEIGHT</span><strong id="basket-total-weight">0 g</strong></div></div><progress id="basket-capacity" max="2000" value="0" aria-label="Basket weight relative to 2 kilograms"></progress><p id="basket-limit" hidden>Above the 2 kg basket threshold</p><div id="basket-items"></div>
      <button id="basket-resume" class="primary-button"><span>Return to the forest</span><i data-lucide="arrow-right"></i></button>
    </aside>
    <aside id="berry-panel" aria-label="Berry basket contents" hidden>
      <div class="panel-top"><span class="eyebrow">WILD BERRIES</span><button id="close-berries" class="icon-button" aria-label="Close berry basket" title="Close berry basket"><i data-lucide="x"></i></button></div>
      <div class="basket-tabs" role="tablist"><button data-basket="mushrooms" role="tab" aria-selected="false" class="">Mushroom basket</button><button data-basket="berries" role="tab" aria-selected="true" class="active">Berry basket</button><button data-basket="fish" role="tab" aria-selected="false" class="">Fish basket</button></div><h2>Berry basket</h2><p id="berry-summary">No berries collected</p><div class="basket-metrics"><div><span>BERRIES</span><strong id="berry-total-count">0</strong></div><div><span>TOTAL WEIGHT</span><strong id="berry-total-weight">0 g</strong></div></div><div id="berry-items"></div>
      <button id="berry-resume" class="primary-button"><span>Return to the forest</span><i data-lucide="arrow-right"></i></button>
    </aside>
    <aside id="fish-panel" aria-label="Fish basket contents" hidden>
      <div class="panel-top"><span class="eyebrow">LAKE CATCH</span><button id="close-fish" class="icon-button" aria-label="Close fish basket" title="Close fish basket"><i data-lucide="x"></i></button></div>
      <div class="basket-tabs" role="tablist"><button data-basket="mushrooms" role="tab" aria-selected="false" class="">Mushroom basket</button><button data-basket="berries" role="tab" aria-selected="false" class="">Berry basket</button><button data-basket="fish" role="tab" aria-selected="true" class="active">Fish basket</button></div><h2>Fish basket</h2><p id="fish-summary">No fish caught</p><div class="basket-metrics"><div><span>FISH</span><strong id="fish-total-count">0</strong></div><div><span>TOTAL WEIGHT</span><strong id="fish-total-weight">0 g</strong></div></div><div id="fish-items"></div>
      <button id="fish-resume" class="primary-button"><span>Return to the forest</span><i data-lucide="arrow-right"></i></button>
    </aside>
    <aside id="history-panel" role="dialog" aria-modal="true" aria-labelledby="history-title" hidden><div class="panel-top"><span class="eyebrow">PAST WALKS</span><button id="close-history" class="icon-button" aria-label="Close history" title="Close history"><i data-lucide="x"></i></button></div><h2 id="history-title">Attempt history</h2><p id="history-storage"></p><div class="history-scroll"><table><thead><tr><th>Attempt</th><th>Started</th><th>Score</th><th>Result</th></tr></thead><tbody id="history-rows"></tbody></table><p id="history-empty">No attempts yet.</p></div></aside>
    <div id="touch-controls" aria-label="Movement controls" hidden><div class="dpad"><button data-move="forward" aria-label="Walk forward"><i data-lucide="chevron-up"></i></button><button data-move="left" aria-label="Walk left"><i data-lucide="chevron-left"></i></button><button data-move="back" aria-label="Walk backward"><i data-lucide="chevron-down"></i></button><button data-move="right" aria-label="Walk right"><i data-lucide="chevron-right"></i></button></div><div class="touch-actions"><button id="run-toggle" class="icon-button" aria-label="Run" aria-pressed="false" title="Run"><i data-lucide="footprints"></i></button><button id="quiet-toggle" class="icon-button" aria-label="Quiet movement" aria-pressed="false" title="Quiet movement"><i data-lucide="feather"></i></button><button id="jump-button" class="icon-button" aria-label="Jump" title="Jump"><i data-lucide="arrow-up-from-line"></i></button></div></div>
  `;
  document.querySelector('#app')!.insertAdjacentHTML('beforeend', '<aside id="controls-panel" role="dialog" aria-modal="true" aria-labelledby="controls-title" hidden><div class="panel-top"><span class="eyebrow">HOW TO PLAY</span><button id="close-controls" class="icon-button" aria-label="Close controls" title="Close controls"><i data-lucide="x"></i></button></div><h2 id="controls-title">Controls</h2><div class="history-scroll"><table class="controls-table"><tbody><tr><th scope="row"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd><br><kbd>↑</kbd><kbd>←</kbd><kbd>↓</kbd><kbd>→</kbd></th><td>Walk</td></tr><tr><th scope="row"><kbd>Mouse</kbd></th><td>Look around</td></tr><tr><th scope="row"><kbd>Mouse wheel</kbd></th><td>Walk forward / back</td></tr><tr><th scope="row"><kbd>Shift (hold)</kbd></th><td>Run</td></tr><tr><th scope="row"><kbd>C (hold)</kbd></th><td>Move quietly</td></tr><tr><th scope="row"><kbd>J</kbd> <kbd>L</kbd> <kbd>I</kbd> <kbd>K</kbd></th><td>Turn the view left / right, look up / down (without the mouse)</td></tr><tr><th scope="row"><kbd>Ctrl (hold)</kbd> <kbd>X</kbd></th><td>Crouch: lower view, slow and quiet; no jumping</td></tr><tr><th scope="row"><kbd>Space</kbd></th><td>Jump</td></tr><tr><th scope="row"><kbd>E</kbd> <kbd>Left click</kbd></th><td>Inspect a mushroom, pick berries, or name an animal, plant, droppings or tracks</td></tr><tr><th scope="row"><kbd>E</kbd> <kbd>Left click</kbd></th><td>On the lookout tower: pick up the binoculars from the rail. Then the mouse wheel zooms, <kbd>E</kbd> <kbd>Q</kbd> <kbd>Right click</kbd> put them down, and the name of what you look at appears</td></tr><tr><th scope="row"><kbd>F</kbd></th><td>Quick collect: put the mushroom under the finder straight into the basket, without inspecting it</td></tr><tr><th scope="row"><kbd>B</kbd></th><td>Open the mushroom basket</td></tr><tr><th scope="row"><kbd>G</kbd></th><td>Open the berry basket</td></tr><tr><th scope="row"><kbd>N</kbd></th><td>Open the fish basket</td></tr><tr><th scope="row"><kbd>1</kbd> <kbd>2</kbd> <kbd>R</kbd></th><td>In the boat: take the float rod (bait, peaceful fish) or the spinning rod (lure, pike and perch)</td></tr><tr><th scope="row"><kbd>M</kbd></th><td>Animal map</td></tr><tr><th scope="row"><kbd>V</kbd></th><td>Forest sound on / off</td></tr><tr><th scope="row"><kbd>Esc</kbd> <kbd>Tab</kbd> <kbd>P</kbd></th><td>Pause / resume</td></tr><tr><th scope="row"><kbd>H</kbd></th><td>This list of controls</td></tr><tr><th scope="row"><kbd>W</kbd> <kbd>S</kbd> <kbd>on a ladder</kbd></th><td>Climb up / down: walk into the foot of the ladder; on the tower, walk to the gap in the rail</td></tr></tbody></table></div><button id="controls-resume" class="primary-button">Resume walk</button></aside>');
  document.querySelector('#app')!.insertAdjacentHTML('beforeend', '<aside id="map-panel" role="dialog" aria-modal="true" aria-labelledby="map-title" hidden><div class="panel-top"><span class="eyebrow">FERNWOOD RESERVE</span><button id="close-map" class="icon-button" aria-label="Close map" title="Close map"><i data-lucide="x"></i></button></div><h2 id="map-title">Animal map</h2><div class="map-surface"><canvas id="forest-map" width="1200" height="1200" aria-label="Forest paths, meadows and river"></canvas><div id="map-markers"></div><span class="map-north">N</span><div id="map-tip" hidden></div></div><div class="map-legend"><span>You (cone = facing)</span></div><p id="map-status"></p><button id="map-resume" class="primary-button">Resume walk</button></aside>');
  document.querySelector('#app')!.insertAdjacentHTML('beforeend', '<aside id="minimap" aria-label="Live forest map" hidden><canvas id="minimap-canvas" width="400" height="400" aria-label="Forest paths, river and animals"></canvas><span class="minimap-north">N</span><span id="minimap-player" aria-label="Your map position and facing direction"><svg class="map-arrow" viewBox="-20 -20 40 40" aria-hidden="true"><path class="arrow-cone" d="M0 0 L-13 -19 A23 23 0 0 1 13 -19 Z"/><path class="arrow-head" d="M0 -14 L8 7 L0 3 L-8 7 Z"/></svg></span></aside>');
  document.querySelector('#app')!.insertAdjacentHTML('beforeend', '<aside id="animal-overview" role="dialog" aria-modal="true" aria-labelledby="animal-overview-title" hidden><div class="panel-top"><span class="eyebrow">WILDLIFE DISCOVERIES</span><button id="close-animal-overview" class="icon-button" aria-label="Close animal overview" title="Close animal overview"><i data-lucide="x"></i></button></div><h2 id="animal-overview-title">Animal overview</h2><div class="animal-score-columns" aria-hidden="true"><span>Animal</span><span>Found / total</span><span>Points</span></div><div id="animal-score-rows"></div><button id="animal-overview-resume" class="primary-button">Resume walk</button></aside><div id="animal-discovery-marks" aria-label="Discovered animal markers"></div>');
  translateDom(document.getElementById('app')!);
  createIcons({ icons });
}

export function element<T extends HTMLElement = HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

let animalNameTimeout: ReturnType<typeof setTimeout> | undefined;
export function hideAnimalName(): void {
  if (animalNameTimeout !== undefined) clearTimeout(animalNameTimeout);
  animalNameTimeout = undefined; element('animal-identification').hidden = true;
}
export function showAnimalName(kind: AnimalKind, distance: number): void {
  hideAnimalName();
  showLabelName(animalName(kind), '', distance);
}
/** Names whatever is under the finder: an animal, a plant, or droppings with a line on what they look like. */
export function showLabelName(name: string, detail: string, distance: number): void {
  hideAnimalName();
  element('animal-identification-name').textContent = name;
  const note = element('animal-identification-detail');
  note.textContent = detail; note.hidden = !detail;
  element('animal-identification-distance').textContent = `${Math.round(distance)} ${unit('m')}`;
  element('animal-identification').hidden = false;
  animalNameTimeout = setTimeout(hideAnimalName, detail ? 6000 : 4000);
}

export function setSoundIcon(enabled: boolean): void {
  element('sound-button').innerHTML = `<i data-lucide="${enabled ? 'volume-2' : 'volume-x'}"></i>`;
  element('sound-button').setAttribute('aria-pressed', String(enabled));
  element('sound-button').setAttribute('aria-label', t(enabled ? 'Mute forest sound' : 'Enable forest sound'));
  createIcons({ icons });
}

export function setPauseIcon(paused: boolean): void {
  element('pause-button').innerHTML = `<i data-lucide="${paused ? 'play' : 'pause'}"></i>`;
  element('pause-button').setAttribute('aria-label', t(paused ? 'Resume walk' : 'Pause walk'));
  element('pause-button').setAttribute('title', t(paused ? 'Resume walk' : 'Pause walk'));
  createIcons({ icons });
}

let feedbackTimer: ReturnType<typeof setTimeout>;
export function showFeedback(finding: Finding): void {
  const action = t(finding.decision === 'keep' ? 'Added to your basket' : 'Left on the forest floor');
  element('feedback').innerHTML = `<div class="finding-icon ${finding.correct ? 'correct' : 'incorrect'}"><i data-lucide="${finding.correct ? 'check' : 'triangle-alert'}"></i></div><div><span class="eyebrow">${action}</span><strong>${finding.name}</strong><p>${t(finding.edible ? 'Edible in this game' : finding.medicinal ? 'Medicinal, not poisonous' : 'Poisonous in this game')}${finding.points ? ` &middot; ${finding.points > 0 ? '+' : ''}${finding.points} ${pointsWord(finding.points)}` : ''}</p></div>`;
  element('feedback').hidden = false;
  createIcons({ icons });
  clearTimeout(feedbackTimer);
  feedbackTimer = setTimeout(() => { element('feedback').hidden = true; }, 6500);
}

export function updateBasket(inspection: InspectionController): void {
  const collection = inspection.collection;
  const count = collection.basket.size;
  const weight = collection.totalWeightGrams;
  const formatted = weight >= 1000 ? `${(weight / 1000).toFixed(2)} ${unit('kg')}` : `${weight} ${unit('g')}`;
  element('basket-weight').textContent = formatted;
  element('basket-total-count').textContent = String(count);
  element('basket-total-weight').textContent = formatted;
  element<HTMLProgressElement>('basket-capacity').value = Math.min(weight, 2000);
  element('basket-limit').hidden = !collection.overweight;
  element('weight-alert').hidden = !collection.overweight;
  element('alert-weight').textContent = formatted;
  element('basket-button').classList.toggle('overweight', collection.overweight);
  element('basket-summary').textContent = collectedText(count);
  element('basket-items').innerHTML = count ? collection.basketSummary.map(entry => {
    const information = species[entry.kind];
    return `<article class="basket-item"><span class="specimen-swatch ${entry.kind}" style="background:${information.cap}22;color:${information.cap}"><i data-lucide="leaf"></i></span><div><h3>${mushroomName(entry.kind)}</h3><span>${t(information.edible ? 'Edible in this game' : isMedicinal(entry.kind) ? 'Medicinal, not poisonous' : 'Poisonous in this game')}</span></div><div class="species-totals"><strong>${entry.count} &times;</strong><span>${entry.weightGrams} ${unit('g')}</span></div></article>`;
  }).join('') : `<div class="empty-basket"><i data-lucide="shopping-basket"></i><span>${t('Nothing gathered yet.')}</span></div>`;
  createIcons({ icons });
}

export function showBerryFeedback(pick: BerryPick): void {
  const info = berrySpecies[pick.kind], name = language === 'ru' ? info.russian : info.english;
  element('feedback').innerHTML = `<div class="finding-icon ${pick.edible ? 'correct' : 'incorrect'}"><i data-lucide="${pick.edible ? 'check' : 'triangle-alert'}"></i></div><div><span class="eyebrow">${t('Added to your berry basket')}</span><strong>${name}</strong><p>${pick.count} &times; &middot; ${t(pick.edible ? 'Edible in this game' : 'Poisonous in this game')} &middot; ${pick.points > 0 ? '+' : ''}${pick.points} ${pointsWord(pick.points)}</p></div>`;
  element('feedback').hidden = false;
  createIcons({ icons });
  clearTimeout(feedbackTimer);
  feedbackTimer = setTimeout(() => { element('feedback').hidden = true; }, 6500);
}

/** Top-bar counters: kept edible mushrooms / edible mushrooms in the forest, and the same for berries. */
export function updateHudCounts(inspection: InspectionController, berries: BerryBasket, edibleBerries: number): void {
  const collection = inspection.collection;
  element('basket-count').textContent = `${collection.edibleKept} / ${collection.edibleTotal}`;
  element('berry-count').textContent = `${berries.edibleCount} / ${edibleBerries}`;
}

export function updateBerryBasket(basket: BerryBasket): void {
  const count = basket.count, weight = basket.grams;
  const formatted = weight >= 1000 ? `${(weight / 1000).toFixed(2)} ${unit('kg')}` : `${weight} ${unit('g')}`;
  element('berry-total-count').textContent = String(count);
  element('berry-total-weight').textContent = formatted;
  element('berry-summary').textContent = t(count ? 'Berries gathered' : 'No berries collected');
  element('berry-items').innerHTML = count ? basket.summary.map(entry => {
    const info = berrySpecies[entry.kind];
    return `<article class="basket-item"><span class="berry-swatch" style="background:${info.berry}22;color:${info.berry}"><i></i></span><div><h3>${language === 'ru' ? info.russian : info.english}</h3><span class="${info.edible ? '' : 'warn'}">${t(info.edible ? 'Edible in this game' : 'Poisonous in this game')} &middot; <em>${info.latin}</em></span></div><div class="species-totals"><strong>${entry.count} &times;</strong><span>${Math.round(entry.grams)} ${unit('g')}</span></div></article>`;
  }).join('') : `<div class="empty-basket"><i data-lucide="cherry"></i><span>${t('Nothing gathered yet.')}</span></div>`;
  createIcons({ icons });
}

export function updateFishBasket(basket: FishBasket): void {
  const count = basket.count, weight = basket.grams;
  const formatted = weight >= 1000 ? `${(weight / 1000).toFixed(2)} ${unit('kg')}` : `${weight} ${unit('g')}`;
  element('fish-total-count').textContent = String(count);
  element('fish-total-weight').textContent = formatted;
  element('fish-summary').textContent = t(count ? 'Fish caught' : 'No fish caught');
  element('fish-items').innerHTML = count ? basket.summary.map(entry => {
    const name = fishName(entry.kind, language === 'ru'), grams = entry.grams >= 1000 ? `${(entry.grams / 1000).toFixed(2)} ${unit('kg')}` : `${entry.grams} ${unit('g')}`;
    return `<article class="basket-item"><span class="berry-swatch"><i data-lucide="fish"></i></span><div><h3>${name}</h3><span>${entry.count} &times; &middot; ${t('biggest')} ${entry.biggest.cm} ${unit('cm')}</span></div><strong>${grams}</strong></article>`;
  }).join('') : `<div class="empty-basket"><i data-lucide="fish"></i><span>${t('Nothing caught yet.')}</span></div>`;
  createIcons({ icons });
}

export function updateHistory(history: AttemptHistory): void {
  element('history-storage').textContent = t(history.persistent ? 'Saved in this browser' : 'Session only: browser storage is unavailable');
  element('history-empty').hidden = history.records.length > 0;
  const rows = element('history-rows'); rows.replaceChildren();
  const labels = { playing: t('In progress'), score: t('Game over'), wolf: t('Wolf warning'), bear: t('Bear warning'), adder: t('Adder bite'), 'snow-leopard': t('Snow leopard attack'), scorpion: t('Scorpion sting'), savanna: t('Savanna attack'), restarted: t('New walk'), left: t('Left walk') };
  history.records.forEach((record, index) => {
    const row = document.createElement('tr');
    const values = [String(history.records.length - index), new Date(record.startedAt).toLocaleString(language === 'ru' ? 'ru-RU' : undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }), String(record.score), labels[record.result]];
    for (const value of values) { const cell = document.createElement('td'); cell.textContent = value; row.append(cell); }
    rows.append(row);
  });
}

const arrowSvg = '<svg class="map-arrow" viewBox="-20 -20 40 40" aria-hidden="true"><path class="arrow-cone" d="M0 0 L-13 -19 A23 23 0 0 1 13 -19 Z"/><path class="arrow-head" d="M0 -14 L8 7 L0 3 L-8 7 Z"/></svg>';
export const markerColors: Record<AnimalKind | 'forester', string> = {
  ...savannaMarkerColors,
  ...insectMarkerColors,
  ...colonyMarkerColors,
  'grey-heron': '#8e9aa3', 'great-egret': '#f0eee8', 'mallard-drake': '#2f7a4a', 'mallard-duck': '#9a7a52', 'mute-swan': '#f4f4f0', 'swan-cygnet': '#bfb7aa', otter: '#4e3a2a', badger: '#8b8f92', partridge: '#b58b5c', 'black-grouse': '#1d2330', 'black-grouse-hen': '#8a5f3a', osprey: '#5a4630', kingfisher: '#2aa5c9',
  saiga: '#cbb283', 'saiga-calf': '#e0cda3', 'little-suslik': '#b89e6a', 'steppe-marmot': '#a8845a', bustard: '#a9a28e',
  argali: '#9b8a70', 'argali-lamb': '#c3b49a', lynx: '#b8905a', 'lynx-kitten': '#d3b78d', 'snow-leopard': '#a9b0b3',
  wolf: '#a14d45', bear: '#665350', hare: '#8c7844', slug: '#30251d', 'orange-slug': '#f36d18', rodent: '#7a6a58', 'red-deer': '#9b5a2c', elk: '#4a3a2e', 'elk-calf': '#9a6540', 'roe-deer': '#c18a4a', 'wild-boar': '#4a3a30', 'boar-piglet': '#8a6a45',
  'whip-snake': '#9a9156', 'sand-boa': '#c9ae74', cobra: '#4b4230', 'sand-viper': '#b8a47c', halys: '#7b705c',
  'bactrian-camel': '#6e4f33', 'bactrian-calf': '#9c7b57', dromedary: '#c19e69', 'dromedary-calf': '#d2b585', 'scorpion-large': '#e0b73c', scorpion: '#b58a40', 'scorpion-small': '#d8c27c',
  monitor: '#8f7f5a', agama: '#8d7f66', tarantula: '#5b4630', scarab: '#1a1814', 'darkling-beetle': '#2c2822', suslik: '#bfa575',
  squirrel: '#aa5436', hedgehog: '#7b5f45', 'hedgehog-juvenile': '#a58865', tortoise: '#8a7a3a', 'pond-turtle': '#3f5a3a', beaver: '#6b4a2e', frog: '#5e8a34', crayfish: '#7a3d24', 'grass-snake': '#6b7a45', 'smooth-snake': '#8a6a48', adder: '#a33a2a', 'red-fox': '#d9611c', 'dark-fox': '#5b3a26', blackbird: '#262826', robin: '#d4602a', 'great-tit': '#d6c326', jay: '#6f8fc4', woodpecker: '#c0262d', forester: '#2c7059',
};
let highlightKind: string | null = null;
function applyHighlight(): void {
  const markers = element('map-markers');
  markers.classList.toggle('map-focus', highlightKind !== null);
  markers.querySelectorAll<HTMLElement>('.map-marker').forEach(node => node.classList.toggle('map-hit', highlightKind !== null && node.dataset.kind === highlightKind));
  document.querySelectorAll<HTMLElement>('.map-legend-item').forEach(item => item.classList.toggle('active', highlightKind !== null && item.dataset.kind === highlightKind));
}
let mapQuery = '';
const searchKey = (text: string): string => text.toLowerCase().replace(/ё/g, 'е');
// Search: legend rows and markers whose kind does not match the typed text are hidden or dimmed.
function applySearch(): void {
  const query = searchKey(mapQuery.trim());
  const matching = new Set<string>();
  document.querySelectorAll<HTMLElement>('.map-legend-item').forEach(item => {
    const hit = !query || item.dataset.kind === 'player' || searchKey(item.textContent ?? '').includes(query);
    item.hidden = !hit; if (hit && query) matching.add(item.dataset.kind ?? '');
  });
  const markers = element('map-markers');
  markers.classList.toggle('map-searching', query !== '');
  markers.querySelectorAll<HTMLElement>('.map-marker').forEach(node => {
    const kind = node.dataset.kind ?? '';
    node.classList.toggle('map-found', query !== '' && kind !== 'player' && (matching.has(kind) || searchKey(node.dataset.name ?? '').includes(query)));
  });
  const none = document.querySelector<HTMLElement>('.map-search-none');
  if (none) none.hidden = !query || [...matching].some(kind => kind !== 'player') || markers.querySelector('.map-found') !== null;
}
function ensureMapSearch(legend: Element): void {
  if (legend.querySelector('.map-search')) return;
  const box = document.createElement('div'); box.className = 'map-search';
  const input = document.createElement('input'); input.type = 'search'; input.id = 'map-search-input'; input.autocomplete = 'off';
  input.placeholder = language === 'ru' ? 'Поиск…' : 'Search…'; input.setAttribute('aria-label', input.placeholder);
  input.addEventListener('input', () => { mapQuery = input.value; applySearch(); });
  input.addEventListener('keydown', event => { event.stopPropagation(); if (event.key === 'Escape' && input.value) { event.preventDefault(); input.value = ''; mapQuery = ''; applySearch(); } });
  const none = document.createElement('span'); none.className = 'map-search-none'; none.hidden = true; none.textContent = language === 'ru' ? 'Ничего не найдено' : 'Nothing found';
  box.append(input, none); legend.prepend(box);
}
function wireMapTip(): void {
  const markers = element('map-markers'), tip = element('map-tip');
  if (markers.dataset.tip) return; markers.dataset.tip = '1';
  markers.addEventListener('pointermove', event => {
    const node = (event.target as HTMLElement).closest<HTMLElement>('.map-marker');
    if (!node) { tip.hidden = true; return; }
    const box = markers.getBoundingClientRect();
    tip.textContent = node.dataset.name ?? ''; tip.hidden = false;
    tip.style.left = `${event.clientX - box.left}px`; tip.style.top = `${event.clientY - box.top}px`;
  });
  markers.addEventListener('pointerleave', () => { tip.hidden = true; });
}
export type MapMode = 'animals' | 'mushrooms' | 'berries' | 'fish' | 'droppings' | 'tracks';
const berrySymbols: Record<BerryKind, string> = { blueberry: 'Чр', lingonberry: 'Бр', raspberry: 'Ма', strawberry: 'Зе', stonebramble: 'Ко', cloudberry: 'Мо', bogbilberry: 'Го', cranberry: 'Кл', baneberry: '☠', daphne: '☠', caper: 'Кп', pricklypear: 'Оп', goji: 'Дз', tsamma: 'Тс', numnum: 'Нн', buffalothorn: 'Зи', steppecherry: 'Вш', dogrose: 'Шп', blackthorn: 'Тр' };
const mushroomSymbols: Record<MushroomKind, string> = {
  porcini: 'Pc', chanterelle: 'Ch', 'fly-agaric': 'FA', 'bay-bolete': 'BB', parasol: 'Pa', morel: 'Mo', 'saffron-milkcap': 'SM', hedgehog: 'WH', 'death-cap': 'DC', 'destroying-angel': 'DA', 'panther-cap': 'PC', 'deadly-webcap': 'DW', 'sulphur-tuft': 'ST', 'birch-bolete': 'Bi', 'aspen-bolete': 'As', 'slippery-jack': 'SJ', 'devils-bolete': 'Dv', 'honey-fungus': 'HF', 'green-russula': 'GR', sickener: 'Si', 'milk-mushroom': 'MM', 'hen-of-the-woods': 'Hn', 'common-puffball': 'Pf', earthball: 'Eb', chaga: 'Cg', 'tinder-fungus': 'Tf', 'birch-polypore': 'Bp', 'red-belted-conk': 'Rb', 'oak-bracket': 'Ob',
};
export function updateForestMap(world: ForestWorld, player: { x: number; z: number }, heading: number, mode: MapMode = 'animals', specimens: readonly Specimen[] = [], fish?: FishBasket): void {
  const canvas = element<HTMLCanvasElement>('forest-map');
  // The map is a rectangle wider than it is tall: the canvas keeps the world's proportions, with one scale on both axes.
  const rows = Math.round(150 * mapView.height / mapView.width), canvasHeight = Math.round(1200 * mapView.height / mapView.width);
  document.documentElement.style.setProperty('--map-aspect', String(mapView.width / mapView.height));
  if (canvas.height !== canvasHeight) canvas.height = canvasHeight;
  const context = canvas.getContext('2d')!;
  context.setTransform(2, 0, 0, 2, 0, 0);
  const projectX = (value: number) => (value - mapView.x0) / mapView.size * 600, projectZ = (value: number) => (value - mapView.z0) / mapView.size * 600, metres = (value: number) => value / mapView.size * 600;
  const palette = { dense: '#456d50', woodland: '#698c65', sparse: '#91af7a', meadow: '#b5c77a' };
  for (let row = 0; row < rows; row++) for (let column = 0; column < 150; column++) {
    const cx = mapView.x0 + (column + 0.5) / 150 * mapView.size, cz = mapView.z0 + (row + 0.5) / 150 * mapView.size, zone = zoneAt(cx, cz);
    const sand = desertAmount(cx, cz), veld = savannaAmount(cx, cz) * (inSavannaRect(cx, cz, -3) ? 1 : 0);
    context.fillStyle = !inWorld(cx, cz, -3) ? '#2f4a3a' : beachAmount(cx, cz) > 0.5 ? '#dccf9f' : hillRock(cx, cz) > 0.5 ? '#9a968d' : veld > 0.55 ? (savannaBare(cx, cz) > 0.5 ? (savannaClay(cx, cz) > 0.5 ? '#b27c56' : '#c79c6a') : '#aab15c') : sand > 0.5 ? '#d9bf86' : sand > 0.15 ? '#bfb67c' : zone === 'snow' ? '#f1f5f8' : zone === 'rock' ? '#9a968d' : zone === 'meadow' ? '#a9bf74' : zone === 'shrub' ? '#7f9a5c' : zone === 'forest' ? '#456d50' : palette[habitatAt(cx, cz)]; context.fillRect(column * 4, row * 4, 4, 4);
  }
  context.strokeStyle = '#e4dfb9'; context.lineWidth = 3; context.beginPath();
  trail.getPoints(600).forEach((point, index) => { if (!index) context.moveTo(projectX(point.x), projectZ(point.z)); else context.lineTo(projectX(point.x), projectZ(point.z)); }); context.stroke();
  // The path from the forest trail to the lake, and the pier at its end.
  context.strokeStyle = '#e4dfb9'; context.lineWidth = 3; context.beginPath();
  lakePath.getPoints(80).forEach((point, index) => { if (!index) context.moveTo(projectX(point.x), projectZ(point.z)); else context.lineTo(projectX(point.x), projectZ(point.z)); }); context.stroke();
  context.strokeStyle = '#7a5530'; context.lineWidth = 3; context.beginPath(); context.moveTo(projectX(pier.x), projectZ(pier.rootZ)); context.lineTo(projectX(pier.x), projectZ(pier.tipZ)); context.stroke();
  context.strokeStyle = '#78c3cf'; context.lineWidth = 8; context.beginPath();
  for (let z = -streamExtent; z <= streamExtent; z++) { if (z === -streamExtent) context.moveTo(projectX(streamCenter(z)), projectZ(z)); else context.lineTo(projectX(streamCenter(z)), projectZ(z)); } context.stroke();
  // The beavers' dam: a short brown bar across the river.
  context.strokeStyle = '#8b6a3f'; context.lineWidth = 3; context.beginPath(); context.moveTo(projectX(streamCenter(damSite.z)) - 8, projectZ(damSite.z)); context.lineTo(projectX(streamCenter(damSite.z)) + 8, projectZ(damSite.z)); context.stroke();
  // The lake: a sand rim round the water, which follows the wobbling shoreline.
  context.beginPath();
  for (let step = 0; step <= 120; step++) { const angle = step / 120 * Math.PI * 2, reach = shoreRadius(angle), px = projectX(lake.x + Math.cos(angle) * reach), pz = projectZ(lake.z + Math.sin(angle) * reach); if (!step) context.moveTo(px, pz); else context.lineTo(px, pz); }
  context.closePath(); context.fillStyle = '#78c3cf'; context.fill();
  context.fillStyle = '#78c3cf'; context.beginPath(); context.ellipse(projectX(pond.x), projectZ(pond.z), metres(pond.rx), metres(pond.rz), 0, 0, Math.PI * 2); context.fill();
  // The oasis pond and the savanna's water holes (clay-brown rim, then water), outlined like the shoreline in the world.
  const tiltedWater = (x: number, z: number, rx: number, rz: number, tilt: number, shore: (angle: number) => number, rim: boolean) => {
    context.beginPath(); const cos = Math.cos(tilt), sin = Math.sin(tilt), grow = rim ? 1.18 : 1;
    for (let step = 0; step <= 72; step++) { const angle = step / 72 * Math.PI * 2, wobble = shore(angle) * grow, u = Math.cos(angle) * wobble * rx, v = Math.sin(angle) * wobble * rz, px = projectX(x + u * cos - v * sin), pz = projectZ(z + u * sin + v * cos); if (!step) context.moveTo(px, pz); else context.lineTo(px, pz); }
    context.closePath(); context.fillStyle = rim ? '#b27c56' : '#78c3cf'; context.fill();
  };
  for (const rim of [true, false]) {
    for (const hole of waterholes) tiltedWater(hole.x, hole.z, hole.rx, hole.rz, hole.tilt, angle => 1 + Math.sin(angle * 3 + hole.x) * 0.09 + Math.sin(angle * 7 + 1) * 0.04, rim);
    tiltedWater(oasis.x, oasis.z, oasis.rx, oasis.rz, oasis.tilt, angle => 1 + Math.sin(angle * 3 + 0.7) * 0.1 + Math.sin(angle * 5 + 2) * 0.06, rim);
  }
  // The mountain: its brooks, trails and lookouts.
  context.strokeStyle = '#78c3cf'; context.lineWidth = 2; for (const brook of mountainTerrain.streams) { context.beginPath(); brook.samples.forEach((point, index) => { if (!index) context.moveTo(projectX(point.x), projectZ(point.z)); else context.lineTo(projectX(point.x), projectZ(point.z)); }); context.stroke(); }
  context.strokeStyle = '#e4dfb9'; context.lineWidth = 2;
  for (const route of mountainTerrain.trails) { context.beginPath(); route.samples.forEach((point, index) => { if (!index) context.moveTo(projectX(point.x), projectZ(point.z)); else context.lineTo(projectX(point.x), projectZ(point.z)); }); if (route.closed) context.closePath(); context.stroke(); }
  context.fillStyle = '#c9402f'; for (const spot of mountainTerrain.lookouts) { context.beginPath(); context.arc(projectX(spot.x), projectZ(spot.z), spot.summit ? 4 : 3, 0, Math.PI * 2); context.fill(); }
  // The bog: a brown-green patch with dark pools.
  context.fillStyle = '#7d7a4c'; context.beginPath(); context.ellipse(projectX(bog.x), projectZ(bog.z), metres(bog.rx), metres(bog.rz), 0, 0, Math.PI * 2); context.fill();
  wireMapTip();
  element('map-title').textContent = t(mode === 'animals' ? 'Animal map' : mode === 'berries' ? 'Berry map' : mode === 'fish' ? 'Fish map' : mode === 'droppings' ? 'Droppings map' : mode === 'tracks' ? 'Tracks map' : 'Mushroom map');
  const markers = element('map-markers'); markers.replaceChildren();
  highlightKind = null;
  const marker = (name: string, kind: string, x: number, z: number, symbol: string, color?: string) => {
    const node = document.createElement('span'); node.className = `map-marker map-${kind}`; node.dataset.kind = kind; if (color) node.style.background = color; else if (kind in markerColors) node.style.background = markerColors[kind as keyof typeof markerColors]; node.dataset.name = name; node.setAttribute('aria-label', name); node.textContent = symbol;
    node.style.left = `${Math.max(1, Math.min(99, projectX(x) / 6))}%`; node.style.top = `${Math.max(1, Math.min(99, projectZ(z) / (6 * mapView.height / mapView.size)))}%`; markers.append(node); return node;
  };
  const you = marker(t('You'), 'player', player.x, player.z, ''); you.innerHTML = `${arrowSvg}`; you.style.transform = `translate(-50%, -50%) rotate(${heading}deg)`;
  const counts = new Map<string, number>();
  const symbols: Record<AnimalKind, string> = { ...savannaSymbols, ...insectSymbols, ...colonySymbols, 'grey-heron': 'Gh', 'great-egret': 'Eg', 'mallard-drake': 'Md', 'mallard-duck': 'Mk', 'mute-swan': 'Sw', 'swan-cygnet': 'Sc', otter: 'Ot', badger: 'Ba', partridge: 'Pt', 'black-grouse': 'Tg', 'black-grouse-hen': 'Th', osprey: 'Op', kingfisher: 'Kf', saiga: 'Sg', 'saiga-calf': 'Sk', 'little-suslik': 'Ls', 'steppe-marmot': 'Mr', bustard: 'Gb', argali: 'Ar', 'argali-lamb': 'Al', lynx: 'Ly', 'lynx-kitten': 'Lk', 'snow-leopard': 'Sn', wolf: 'W', bear: 'B', hare: 'H', slug: 'Sl', 'orange-slug': 'Or', rodent: 'Ra', 'red-deer': 'Rd', elk: 'El', 'elk-calf': 'Ec', 'roe-deer': 'Ro', 'wild-boar': 'Bo', 'boar-piglet': 'Pg', squirrel: 'Sq', hedgehog: 'He', 'hedgehog-juvenile': 'Hj', tortoise: 'To', 'pond-turtle': 'Tu', beaver: 'Bv', frog: 'Fr', crayfish: 'Cf', 'grass-snake': 'Gs', 'smooth-snake': 'Sm', adder: 'Ad', 'whip-snake': 'Wh', 'sand-boa': 'Sb', cobra: 'Co', 'sand-viper': 'Ev', halys: 'Hp', 'bactrian-camel': 'Bc', 'bactrian-calf': 'Bk', dromedary: 'Dr', 'dromedary-calf': 'Dk', 'scorpion-large': 'Sc', scorpion: 'Sp', 'scorpion-small': 'Ss', monitor: 'Mo', agama: 'Ag', tarantula: 'Ta', scarab: 'Sa', 'darkling-beetle': 'Db', suslik: 'Su', 'red-fox': 'Fx', 'dark-fox': 'Dx', blackbird: 'Bl', robin: 'Rb', 'great-tit': 'Gt', jay: 'J', woodpecker: 'Wp' };
  const entries: { symbol: string; name: string; color?: string; kind: string }[] = [{ symbol: '▲', name: t('You'), kind: 'player' }];
  if (mode === 'animals') {
    for (const animal of world.wildlife) {
      const count = (counts.get(animal.kind) ?? 0) + 1;
      counts.set(animal.kind, count);
      const node = marker(`${animalName(animal.kind)} ${count}`, animal.kind, animal.mesh.position.x, animal.mesh.position.z, symbols[animal.kind]);
      if (world.discoveries.individuals.has(animal)) {
        const tick = document.createElement('span'); tick.className = 'map-found-tick'; tick.textContent = '✓'; tick.setAttribute('aria-label', t('Already found')); node.append(tick);
      }
    }
    // Biomes far from the walker are not built yet: draw their animals at estimated spots, so the map shows everyone the legend counts.
    for (const stand of world.unbuiltAnimals()) {
      const count = (counts.get(stand.kind) ?? 0) + 1;
      counts.set(stand.kind, count);
      marker(`${animalName(stand.kind)} ${count}`, stand.kind, stand.x, stand.z, symbols[stand.kind]);
    }
    for (const [kind, count] of counts) entries.push({ symbol: symbols[kind as AnimalKind], name: `${animalName(kind as AnimalKind)} (${count})`, color: markerColors[kind as AnimalKind], kind });
    entries.push({ symbol: 'F', name: t('Forester'), color: markerColors.forester, kind: 'forester' });
  } else if (mode === 'droppings') {
    for (const dropping of [...world.droppings, ...world.unbuiltDroppings()]) {
      counts.set(dropping.kind, (counts.get(dropping.kind) ?? 0) + 1);
      const symbol = dropping.kind === 'eagle' ? 'Or' : symbols[dropping.kind];
      const node = marker(language === 'ru' ? dropping.text.ru : dropping.text.en, `d-${dropping.kind}`, dropping.x, dropping.z, symbol, '#7a5a34');
      node.classList.add('map-dropping');
    }
    for (const [kind, count] of counts) {
      const own = kind === 'eagle' ? { en: 'Eagle', ru: 'Орёл' } : { en: animalNames[kind as AnimalKind].english, ru: animalNames[kind as AnimalKind].russian };
      entries.push({ symbol: kind === 'eagle' ? 'Or' : symbols[kind as AnimalKind], name: `${language === 'ru' ? own.ru : own.en} (${count})`, color: '#7a5a34', kind: `d-${kind}` });
    }
  } else if (mode === 'tracks') {
    const ground = { grass: '#5d7a3a', mud: '#6b5236', sand: '#c4a863', snow: '#7f9ec0' };
    for (const trail of [...world.trackTrails, ...world.unbuiltTracks()]) {
      counts.set(trail.kind, (counts.get(trail.kind) ?? 0) + 1);
      const node = marker(language === 'ru' ? trail.text.ru : trail.text.en, `t-${trail.kind}`, trail.x, trail.z, symbols[trail.kind], ground[trail.substrate]);
      node.classList.add('map-track');
    }
    for (const [kind, count] of counts) entries.push({ symbol: symbols[kind as AnimalKind], name: `${animalName(kind as AnimalKind)} (${count})`, color: '#6f6a55', kind: `t-${kind}` });
  } else if (mode === 'fish') {
    // Each species gathers in two haunts on the lake; a marker sits at each, with a shaded patch behind it on the map.
    const caught = new Map<string, number>(); for (const entry of fish?.catches ?? []) caught.set(entry.kind, (caught.get(entry.kind) ?? 0) + 1);
    context.save(); context.lineWidth = 1.5;
    for (const info of lakeFish) for (const haunt of info.haunts) { context.globalAlpha = 0.3; context.fillStyle = info.color; context.beginPath(); context.arc(projectX(lake.x + haunt.dx), projectZ(lake.z + haunt.dz), metres(haunt.r), 0, Math.PI * 2); context.fill(); context.globalAlpha = 0.7; context.strokeStyle = info.color; context.stroke(); }
    context.restore();
    for (const info of lakeFish) {
      for (const haunt of info.haunts) marker(`${language === 'ru' ? info.russian : info.english}, ${info.minCm}-${info.maxCm} ${unit('cm')}`, `f-${info.kind}`, lake.x + haunt.dx, lake.z + haunt.dz, info.symbol, info.color);
      entries.push({ symbol: info.symbol, name: `${language === 'ru' ? info.russian : info.english} · ${info.minCm}-${info.maxCm} ${unit('cm')} · ${t('caught')}: ${caught.get(info.kind) ?? 0}`, color: info.color, kind: `f-${info.kind}` });
    }
  } else if (mode === 'berries') {
    for (const plant of world.berries.plants) {
      if (!plant.slots.some(slot => !slot.picked)) continue;
      const info = berrySpecies[plant.kind];
      counts.set(plant.kind, (counts.get(plant.kind) ?? 0) + 1);
      const node = marker(`${language === 'ru' ? info.russian : info.english}${info.edible ? '' : ` (${t('Poisonous in this game')})`}`, `b-${plant.kind}`, plant.x, plant.z, berrySymbols[plant.kind], info.berry);
      node.classList.add('map-berry'); if (!info.edible) node.classList.add('map-poison');
    }
    for (const [kind, count] of counts) {
      const info = berrySpecies[kind as BerryKind];
      entries.push({ symbol: berrySymbols[kind as BerryKind], name: `${language === 'ru' ? info.russian : info.english} (${count}) · ${t(info.edible ? 'Edible in this game' : 'Poisonous in this game')}`, color: info.berry, kind: `b-${kind}` });
    }
  } else {
    for (const specimen of specimens) {
      if (specimen.location !== 'world') continue;
      counts.set(specimen.kind, (counts.get(specimen.kind) ?? 0) + 1);
      const node = marker(mushroomName(specimen.kind), `m-${specimen.kind}`, specimen.position.x, specimen.position.z, mushroomSymbols[specimen.kind], species[specimen.kind].cap);
      node.classList.add('map-mushroom');
    }
    for (const [kind, count] of counts) entries.push({ symbol: mushroomSymbols[kind as MushroomKind], name: `${mushroomName(kind as MushroomKind)} (${count})`, color: species[kind as MushroomKind].cap, kind: `m-${kind}` });
  }
  const legend = document.querySelector('.map-legend')!; ensureMapSearch(legend); legend.querySelectorAll('.map-legend-item').forEach(node => node.remove());
  const searchInput = legend.querySelector<HTMLInputElement>('#map-search-input')!; searchInput.value = ''; mapQuery = '';
  searchInput.placeholder = language === 'ru' ? 'Поиск…' : 'Search…'; legend.querySelector<HTMLElement>('.map-search-none')!.textContent = language === 'ru' ? 'Ничего не найдено' : 'Nothing found';
  for (const entry of entries) {
    const item = document.createElement('span'); item.className = 'map-legend-item'; item.dataset.kind = entry.kind;
    item.addEventListener('pointerenter', () => { highlightKind = entry.kind; applyHighlight(); });
    item.addEventListener('pointerleave', () => { highlightKind = null; applyHighlight(); });
    const chip = document.createElement('b'); chip.className = 'map-legend-chip'; chip.textContent = entry.symbol; if (entry.color) chip.style.background = entry.color;
    item.append(chip, entry.name); legend.append(item);
  }
  if (mode === 'animals' && world.forester.mode !== 'absent') marker(t('Forester'), 'forester', world.forester.position.x, world.forester.position.z, 'F');
  applyHighlight(); applySearch();
  const total = [...counts.values()].reduce((sum, value) => sum + value, 0);
  element('map-status').textContent = mode === 'fish' ? t('Fish live in two haunts each. Row to a marked patch and cast there. Each fish is worth 20 points.') : mode === 'berries' ? (language === 'ru' ? `Кустов с ягодами: ${total}. Красная рамка: ядовитые` : `${total} berry plants with fruit. Red ring: poisonous`) : mode === 'tracks' ? (language === 'ru' ? `Цепочек следов: ${total}. Цвет метки: трава, грязь, песок или снег. Подойдите и посмотрите на след, чтобы узнать, чей он` : `${total} trails of footprints. Marker colour: grass, mud, sand or snow. Walk up and look at a print to learn whose it is`) : mode === 'droppings' ? (language === 'ru' ? `Куч помёта: ${total}. Подойдите и посмотрите на помёт, чтобы узнать, чей он` : `${total} droppings. Walk up and look at one to learn whose it is`) : mode === 'mushrooms' ? (language === 'ru' ? `Грибов на земле: ${total}` : `${total} mushrooms on the ground`) : language === 'ru' ? `Животных: ${world.animalTotal} · Лесник ${world.forester.mode === 'absent' ? 'не на обходе' : 'на обходе'}` : `${world.animalTotal} animals · Forester ${world.forester.mode === 'absent' ? 'not on patrol' : 'on patrol'}`;
}

let minimapTerrain: HTMLCanvasElement | null = null;
let lastMinimapDraw = -Infinity;
export function updateMinimap(world: ForestWorld, player: { x: number; z: number }, heading: number): void {
  if (!minimapTerrain) {
    updateForestMap(world, player, heading);
    minimapTerrain = document.createElement('canvas'); minimapTerrain.width = 600; minimapTerrain.height = Math.round(600 * mapView.height / mapView.width);
    minimapTerrain.getContext('2d')!.drawImage(element<HTMLCanvasElement>('forest-map'), 0, 0, 600, minimapTerrain.height);
    const shown = element<HTMLCanvasElement>('minimap-canvas'); shown.height = Math.round(400 * mapView.height / mapView.width);
  }
  const marker = element('minimap-player');
  marker.style.left = `${(player.x - mapView.x0) / mapView.width * 100}%`;
  marker.style.top = `${(player.z - mapView.z0) / mapView.height * 100}%`;
  marker.style.transform = `translate(-50%, -50%) rotate(${heading}deg)`;
  if (performance.now() - lastMinimapDraw < 100) return;
  lastMinimapDraw = performance.now();
  const context = element<HTMLCanvasElement>('minimap-canvas').getContext('2d')!;
  context.drawImage(minimapTerrain, 0, 0, 400, context.canvas.height);
  const projectX = (value: number) => (value - mapView.x0) / mapView.size * 400, projectZ = (value: number) => (value - mapView.z0) / mapView.size * 400;
  for (const animal of world.wildlife) {
    context.fillStyle = markerColors[animal.kind]; context.strokeStyle = '#ffffffcc'; context.lineWidth = 1.2;
    context.beginPath(); context.arc(projectX(animal.mesh.position.x), projectZ(animal.mesh.position.z), isInsect(animal.kind) ? 1.8 : isSlug(animal.kind) ? 3 : 4.5, 0, Math.PI * 2); context.fill(); context.stroke();
  }
  if (world.forester.mode !== 'absent') { context.fillStyle = markerColors.forester; context.strokeStyle = '#fff'; context.lineWidth = 1.5; context.fillRect(projectX(world.forester.position.x) - 5, projectZ(world.forester.position.z) - 5, 10, 10); context.strokeRect(projectX(world.forester.position.x) - 5, projectZ(world.forester.position.z) - 5, 10, 10); }
}

const discoveryMarks = new Map<AnimalInstance, HTMLElement>();
let lastAnimalScoreKey = '';
export function updateAnimalDiscoveries(world: ForestWorld, camera: THREE.Camera, showMarks: boolean): void {
  const found = world.discoveries;
  element('animal-score-value').textContent = String(found.score);
  const populations = world.animalCensus();
  element('animal-found-count').textContent = `${found.individuals.size} / ${world.animalTotal}`;
  const scoreKey = JSON.stringify([found.score, [...populations]]);
  if (lastAnimalScoreKey !== scoreKey) {
    lastAnimalScoreKey = scoreKey;
    const rows = element('animal-score-rows'); rows.replaceChildren();
    for (const [kind, population] of populations) {
      const count = found.counts.get(kind) ?? 0;
      const row = document.createElement('div'); row.className = 'animal-score-row'; row.dataset.kind = kind;
      const name = document.createElement('span'); name.textContent = animalName(kind);
      const total = document.createElement('span'); total.className = 'animal-score-progress'; total.textContent = `${count} / ${population}`; total.setAttribute('aria-label', language === 'ru' ? `Найдено ${count} из ${population}` : `${count} found out of ${population}`);
      const points = document.createElement('strong'); points.textContent = String(count * 5); points.setAttribute('aria-label', `${count * 5} ${pointsWord(count * 5)}`);
      row.append(name, total, points); rows.append(row);
    }
  }
  for (const [animal, mark] of discoveryMarks) if (!found.individuals.has(animal)) { mark.remove(); discoveryMarks.delete(animal); }
  const eye = camera.getWorldPosition(new THREE.Vector3());
  const forward = camera.getWorldDirection(new THREE.Vector3());
  for (const animal of found.individuals) {
    let mark = discoveryMarks.get(animal);
    if (!mark) {
      mark = document.createElement('span'); mark.className = 'animal-found-tick'; mark.textContent = '✓'; mark.dataset.kind = animal.kind;
      mark.setAttribute('aria-label', `${animalName(animal.kind)}: ${language === 'ru' ? 'уже найдено' : 'already found'}`);
      element('animal-discovery-marks').append(mark); discoveryMarks.set(animal, mark);
    }
    mark.hidden = true;
    if (!showMarks || !animal.mesh.visible) continue;
    const bounds = new THREE.Box3().setFromObject(animal.mesh);
    const center = bounds.getCenter(new THREE.Vector3());
    const toAnimal = center.clone().sub(eye);
    if (toAnimal.lengthSq() > 18 * 18 || toAnimal.dot(forward) <= 0) continue;
    const bodyPoint = center.clone().project(camera);
    const point = center.clone(); point.y = bounds.max.y + 0.15; point.project(camera);
    if (bodyPoint.z < -1 || bodyPoint.z > 1 || Math.abs(bodyPoint.x) > 1 || Math.abs(bodyPoint.y) > 1) continue;
    if (point.z < -1 || point.z > 1 || Math.abs(point.x) > 0.97 || Math.abs(point.y) > 0.97) continue;
    if (!world.hasClearView(eye, center)) continue;
    mark.hidden = false;
    mark.style.left = `${(point.x + 1) * 50}%`; mark.style.top = `${(1 - point.y) * 50}%`;
  }
}
/** Language buttons on the start screen. Choosing another language reloads the page in it. */
export function wireLanguageChoice(): void {
  for (const button of document.querySelectorAll<HTMLButtonElement>('#language button')) {
    button.setAttribute('aria-pressed', String(button.dataset.lang === language));
    button.addEventListener('click', () => setLanguage(button.dataset.lang as Language));
  }
}

/** Top-bar fish counter: fish landed so far. */
export function updateFishHud(basket: FishBasket): void { element('fish-count').textContent = `${basket.count} / ${lakeStockTotal}`; }

/** A landed fish: its name, size, weight and points. */
export function showFishFeedback(fish: FishCatch): void {
  const name = fishName(fish.kind, language === 'ru'), weight = fish.grams >= 1000 ? `${(fish.grams / 1000).toFixed(2)} ${unit('kg')}` : `${fish.grams} ${unit('g')}`;
  element('feedback').innerHTML = `<div class="finding-icon correct"><i data-lucide="fish"></i></div><div><span class="eyebrow">${t('Added to the fish basket')}</span><strong>${name}</strong><p>${fish.cm} ${unit('cm')} &middot; ${weight} &middot; +${fish.points} ${pointsWord(fish.points)}</p></div>`;
  element('feedback').hidden = false;
  createIcons({ icons });
  clearTimeout(feedbackTimer);
  feedbackTimer = setTimeout(() => { element('feedback').hidden = true; }, 5000);
}

/** The line at the bottom of the view while fishing: what to do next, and the reeling gauge. */
export function updateFishingHud(rod: Rod, riding: boolean): void {
  const hud = element('fishing-hud');
  const show = riding && rod.state !== 'stowed' && rod.message !== '';
  hud.hidden = !show; if (!show) return;
  element('fishing-message').textContent = t(rod.message) + (rod.state === 'ready' ? ` · ${t(rod.tackle === 'float' ? 'Float rod' : 'Spinning rod')} · ${t('1 float rod, 2 spinning')}` : '');
  const bar = hud.querySelector<HTMLElement>('.fishing-bar')!; bar.hidden = rod.state !== 'reeling';
  element('fishing-progress').style.width = `${Math.round(rod.progress * 100)}%`;
}
