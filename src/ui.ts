import type { IconNode } from 'lucide';
import {
  createIcons, Dog, Sprout, ShoppingBasket, VolumeX, Volume2, Pause, Play, Hand, Sun, Map as MapIcon,
  RotateCcw, RotateCw, FlipVertical2, ZoomOut, ZoomIn, Undo2, MoveDownRight,
  ArrowRight, TriangleAlert, X, Leaf, Check, ChevronUp, ChevronDown, ChevronLeft, ChevronRight, History, Keyboard, Footprints, Feather, ArrowUpFromLine,
} from 'lucide';
import type { Finding, Specimen, MushroomKind } from './mushrooms';
import { species, mushroomName } from './mushrooms';
import { t, translateDom, collectedText, unit, pointsWord, language, setLanguage } from './i18n';
import type { Language } from './i18n';
import type { InspectionController } from './inspection';
import type { AttemptHistory } from './history';
import { damSite, habitatAt, pond, streamCenter, streamExtent, trail, worldLimit } from './world';
import type { ForestWorld } from './world';
import { animalName, isSlug } from './wildlife';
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
  Mushroom, Dog, Sprout, ShoppingBasket, VolumeX, Volume2, Pause, Play, Hand, Sun, Map: MapIcon, RotateCcw, RotateCw,
  FlipVertical2, ZoomOut, ZoomIn, Undo2, MoveDownRight, ArrowRight, TriangleAlert,
  X, Leaf, Check, ChevronUp, ChevronDown, ChevronLeft, ChevronRight, History, Keyboard, Footprints, Feather, ArrowUpFromLine,
};

export function mountUI(): void {
  document.querySelector('#app')!.innerHTML = `
    <canvas id="forest" aria-label="First-person woodland mushroom gathering game"></canvas>
    <div class="shade"></div>
    <header class="topbar">
      <div class="brand"><i data-lucide="sprout"></i><div><h1>Understory</h1><span>THE NORTHERN WOODLAND</span></div></div>
      <div class="compass" aria-label="Compass"><span>W</span><span class="compass-dot"></span><strong id="bearing">N</strong><span class="compass-dot"></span><span>E</span><div class="compass-needle"></div></div>
      <nav aria-label="Game actions">
        <div class="basket-totals"><button id="animal-scores" aria-label="Open animal overview" aria-controls="animal-overview" aria-expanded="false" title="Animals found / total in forest" hidden><span>ANIMALS</span><strong id="animal-found-count">0 / 0</strong><small id="animal-score-value">0</small></button><button id="basket-button" class="basket-button combined-basket" aria-label="Open basket" title="Mushroom points, count and weight - open basket (B)"><i data-lucide="shopping-basket"></i><span id="score-hud" class="basket-stat" aria-label="Mushroom score"><strong id="score-value">0</strong><small>points</small></span><span class="basket-stat"><strong id="basket-count">0</strong><small>mushrooms</small></span><span class="basket-stat"><strong id="basket-weight">0 g</strong><small>weight</small></span></button></div>
        <button id="sound-button" class="icon-button" aria-label="Mute forest sound" title="Forest sound" aria-pressed="true"><i data-lucide="volume-2"></i></button>
        <button id="pause-button" class="icon-button" aria-label="Pause walk" title="Pause (Escape)"><i data-lucide="pause"></i></button>
        <button id="history-button" class="icon-button" aria-label="Attempt history" title="Attempt history"><i data-lucide="history"></i></button>
        <button id="mushroom-map-button" class="icon-button" aria-label="Mushroom map" title="Mushroom map"><i data-lucide="mushroom"></i></button>
        <button id="map-button" class="icon-button" aria-label="Animal map" title="Animal map (M)"><i data-lucide="dog"></i></button>
        <button id="controls-button" class="icon-button" aria-label="Controls" title="Controls (H)"><i data-lucide="keyboard"></i></button>
      </nav>
    </header>
    <div id="weight-alert" role="alert" hidden><i data-lucide="triangle-alert"></i><span>Basket exceeds 2 kg</span><strong id="alert-weight"></strong></div>
    <div id="crosshair" aria-hidden="true"><span></span></div>
    <div id="animal-identification" role="status" aria-live="polite" hidden><strong id="animal-identification-name"></strong><span id="animal-identification-distance"></span></div>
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
      <h2>Your basket</h2><p id="basket-summary">No mushrooms collected</p><div class="basket-metrics"><div><span>MUSHROOMS</span><strong id="basket-total-count">0</strong></div><div><span>TOTAL WEIGHT</span><strong id="basket-total-weight">0 g</strong></div></div><progress id="basket-capacity" max="2000" value="0" aria-label="Basket weight relative to 2 kilograms"></progress><p id="basket-limit" hidden>Above the 2 kg basket threshold</p><div id="basket-items"></div>
      <button id="basket-resume" class="primary-button"><span>Return to the forest</span><i data-lucide="arrow-right"></i></button>
    </aside>
    <aside id="history-panel" role="dialog" aria-modal="true" aria-labelledby="history-title" hidden><div class="panel-top"><span class="eyebrow">PAST WALKS</span><button id="close-history" class="icon-button" aria-label="Close history" title="Close history"><i data-lucide="x"></i></button></div><h2 id="history-title">Attempt history</h2><p id="history-storage"></p><div class="history-scroll"><table><thead><tr><th>Attempt</th><th>Started</th><th>Score</th><th>Result</th></tr></thead><tbody id="history-rows"></tbody></table><p id="history-empty">No attempts yet.</p></div></aside>
    <div id="touch-controls" aria-label="Movement controls" hidden><div class="dpad"><button data-move="forward" aria-label="Walk forward"><i data-lucide="chevron-up"></i></button><button data-move="left" aria-label="Walk left"><i data-lucide="chevron-left"></i></button><button data-move="back" aria-label="Walk backward"><i data-lucide="chevron-down"></i></button><button data-move="right" aria-label="Walk right"><i data-lucide="chevron-right"></i></button></div><div class="touch-actions"><button id="run-toggle" class="icon-button" aria-label="Run" aria-pressed="false" title="Run"><i data-lucide="footprints"></i></button><button id="quiet-toggle" class="icon-button" aria-label="Quiet movement" aria-pressed="false" title="Quiet movement"><i data-lucide="feather"></i></button><button id="jump-button" class="icon-button" aria-label="Jump" title="Jump"><i data-lucide="arrow-up-from-line"></i></button></div></div>
  `;
  document.querySelector('#app')!.insertAdjacentHTML('beforeend', '<aside id="controls-panel" role="dialog" aria-modal="true" aria-labelledby="controls-title" hidden><div class="panel-top"><span class="eyebrow">HOW TO PLAY</span><button id="close-controls" class="icon-button" aria-label="Close controls" title="Close controls"><i data-lucide="x"></i></button></div><h2 id="controls-title">Controls</h2><div class="history-scroll"><table class="controls-table"><tbody><tr><th scope="row"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> <kbd>↑</kbd><kbd>←</kbd><kbd>↓</kbd><kbd>→</kbd></th><td>Walk</td></tr><tr><th scope="row"><kbd>Mouse</kbd></th><td>Look around</td></tr><tr><th scope="row"><kbd>Mouse wheel</kbd></th><td>Walk forward / back</td></tr><tr><th scope="row"><kbd>Shift (hold)</kbd></th><td>Run</td></tr><tr><th scope="row"><kbd>C (hold)</kbd></th><td>Move quietly</td></tr><tr><th scope="row"><kbd>Space</kbd></th><td>Jump</td></tr><tr><th scope="row"><kbd>E</kbd> <kbd>Left click</kbd></th><td>Inspect a mushroom, or name an animal</td></tr><tr><th scope="row"><kbd>B</kbd></th><td>Open the basket</td></tr><tr><th scope="row"><kbd>M</kbd></th><td>Animal map</td></tr><tr><th scope="row"><kbd>V</kbd></th><td>Forest sound on / off</td></tr><tr><th scope="row"><kbd>Esc</kbd> <kbd>Tab</kbd></th><td>Pause / resume</td></tr><tr><th scope="row"><kbd>H</kbd></th><td>This list of controls</td></tr><tr><th scope="row"><kbd>W</kbd> <kbd>S</kbd> <kbd>on a ladder</kbd></th><td>Climb up / down: walk into the foot of the ladder; on the tower, walk to the gap in the rail</td></tr></tbody></table></div><button id="controls-resume" class="primary-button">Resume walk</button></aside>');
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
  element('animal-identification-name').textContent = animalName(kind);
  element('animal-identification-distance').textContent = `${Math.round(distance)} ${unit('m')}`;
  element('animal-identification').hidden = false;
  animalNameTimeout = setTimeout(hideAnimalName, 4000);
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
  element('feedback').innerHTML = `<div class="finding-icon ${finding.correct ? 'correct' : 'incorrect'}"><i data-lucide="${finding.correct ? 'check' : 'triangle-alert'}"></i></div><div><span class="eyebrow">${action}</span><strong>${finding.name}</strong><p>${t(finding.edible ? 'Edible in this game' : 'Poisonous in this game')}${finding.points ? ` &middot; ${finding.points > 0 ? '+' : ''}${finding.points} ${pointsWord(finding.points)}` : ''}</p></div>`;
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
  element('basket-count').textContent = String(count);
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
    return `<article class="basket-item"><span class="specimen-swatch ${entry.kind}" style="background:${information.cap}22;color:${information.cap}"><i data-lucide="leaf"></i></span><div><h3>${mushroomName(entry.kind)}</h3><span>${t(information.edible ? 'Edible in this game' : 'Poisonous in this game')}</span></div><div class="species-totals"><strong>${entry.count} &times;</strong><span>${entry.weightGrams} ${unit('g')}</span></div></article>`;
  }).join('') : `<div class="empty-basket"><i data-lucide="shopping-basket"></i><span>${t('Nothing gathered yet.')}</span></div>`;
  createIcons({ icons });
}

export function updateHistory(history: AttemptHistory): void {
  element('history-storage').textContent = t(history.persistent ? 'Saved in this browser' : 'Session only: browser storage is unavailable');
  element('history-empty').hidden = history.records.length > 0;
  const rows = element('history-rows'); rows.replaceChildren();
  const labels = { playing: t('In progress'), score: t('Game over'), wolf: t('Wolf warning'), bear: t('Bear warning'), adder: t('Adder bite'), restarted: t('New walk'), left: t('Left walk') };
  history.records.forEach((record, index) => {
    const row = document.createElement('tr');
    const values = [String(history.records.length - index), new Date(record.startedAt).toLocaleString(language === 'ru' ? 'ru-RU' : undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }), String(record.score), labels[record.result]];
    for (const value of values) { const cell = document.createElement('td'); cell.textContent = value; row.append(cell); }
    rows.append(row);
  });
}

const arrowSvg = '<svg class="map-arrow" viewBox="-20 -20 40 40" aria-hidden="true"><path class="arrow-cone" d="M0 0 L-13 -19 A23 23 0 0 1 13 -19 Z"/><path class="arrow-head" d="M0 -14 L8 7 L0 3 L-8 7 Z"/></svg>';
export const markerColors: Record<AnimalKind | 'forester', string> = {
  wolf: '#a14d45', bear: '#665350', hare: '#8c7844', slug: '#30251d', 'orange-slug': '#f36d18', rodent: '#7a6a58', 'red-deer': '#9b5a2c', elk: '#4a3a2e', 'elk-calf': '#9a6540', 'roe-deer': '#c18a4a', 'wild-boar': '#4a3a30', 'boar-piglet': '#8a6a45',
  squirrel: '#aa5436', hedgehog: '#7b5f45', 'hedgehog-juvenile': '#a58865', tortoise: '#8a7a3a', 'pond-turtle': '#3f5a3a', beaver: '#6b4a2e', frog: '#5e8a34', 'grass-snake': '#6b7a45', 'smooth-snake': '#8a6a48', adder: '#a33a2a', 'red-fox': '#d9611c', 'dark-fox': '#5b3a26', blackbird: '#262826', robin: '#d4602a', 'great-tit': '#d6c326', jay: '#6f8fc4', woodpecker: '#c0262d', forester: '#2c7059',
};
let highlightKind: string | null = null;
function applyHighlight(): void {
  const markers = element('map-markers');
  markers.classList.toggle('map-focus', highlightKind !== null);
  markers.querySelectorAll<HTMLElement>('.map-marker').forEach(node => node.classList.toggle('map-hit', highlightKind !== null && node.dataset.kind === highlightKind));
  document.querySelectorAll<HTMLElement>('.map-legend-item').forEach(item => item.classList.toggle('active', highlightKind !== null && item.dataset.kind === highlightKind));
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
export type MapMode = 'animals' | 'mushrooms';
const mushroomSymbols: Record<MushroomKind, string> = {
  porcini: 'Pc', chanterelle: 'Ch', 'fly-agaric': 'FA', 'bay-bolete': 'BB', parasol: 'Pa', morel: 'Mo', 'saffron-milkcap': 'SM', hedgehog: 'WH', 'death-cap': 'DC', 'destroying-angel': 'DA', 'panther-cap': 'PC', 'deadly-webcap': 'DW', 'sulphur-tuft': 'ST', 'birch-bolete': 'Bi', 'aspen-bolete': 'As', 'slippery-jack': 'SJ', 'devils-bolete': 'Dv', 'honey-fungus': 'HF', 'green-russula': 'GR', sickener: 'Si', 'milk-mushroom': 'MM', 'hen-of-the-woods': 'Hn', 'common-puffball': 'Pf', earthball: 'Eb',
};
export function updateForestMap(world: ForestWorld, player: { x: number; z: number }, heading: number, mode: MapMode = 'animals', specimens: readonly Specimen[] = []): void {
  const canvas = element<HTMLCanvasElement>('forest-map'), context = canvas.getContext('2d')!;
  context.setTransform(2, 0, 0, 2, 0, 0);
  const project = (value: number) => (value + worldLimit) / (worldLimit * 2) * 600;
  const palette = { dense: '#456d50', woodland: '#698c65', sparse: '#91af7a', meadow: '#b5c77a' };
  for (let row = 0; row < 100; row++) for (let column = 0; column < 100; column++) {
    context.fillStyle = palette[habitatAt(column / 100 * 216 - 108, row / 100 * 216 - 108)]; context.fillRect(column * 6, row * 6, 6, 6);
  }
  context.strokeStyle = '#e4dfb9'; context.lineWidth = 3; context.beginPath();
  trail.getPoints(600).forEach((point, index) => { if (!index) context.moveTo(project(point.x), project(point.z)); else context.lineTo(project(point.x), project(point.z)); }); context.stroke();
  context.strokeStyle = '#78c3cf'; context.lineWidth = 8; context.beginPath();
  for (let z = -streamExtent; z <= streamExtent; z++) { if (z === -streamExtent) context.moveTo(project(streamCenter(z)), project(z)); else context.lineTo(project(streamCenter(z)), project(z)); } context.stroke();
  // The beavers' dam: a short brown bar across the river.
  context.strokeStyle = '#8b6a3f'; context.lineWidth = 3; context.beginPath(); context.moveTo(project(streamCenter(damSite.z)) - 8, project(damSite.z)); context.lineTo(project(streamCenter(damSite.z)) + 8, project(damSite.z)); context.stroke();
  context.fillStyle = '#78c3cf'; context.beginPath(); context.ellipse(project(pond.x), project(pond.z), pond.rx / (worldLimit * 2) * 600, pond.rz / (worldLimit * 2) * 600, 0, 0, Math.PI * 2); context.fill();
  wireMapTip();
  element('map-title').textContent = t(mode === 'animals' ? 'Animal map' : 'Mushroom map');
  const markers = element('map-markers'); markers.replaceChildren();
  highlightKind = null;
  const marker = (name: string, kind: string, x: number, z: number, symbol: string, color?: string) => {
    const node = document.createElement('span'); node.className = `map-marker map-${kind}`; node.dataset.kind = kind; if (color) node.style.background = color; else if (kind in markerColors) node.style.background = markerColors[kind as keyof typeof markerColors]; node.dataset.name = name; node.setAttribute('aria-label', name); node.textContent = symbol;
    node.style.left = `${Math.max(1, Math.min(99, project(x) / 6))}%`; node.style.top = `${Math.max(1, Math.min(99, project(z) / 6))}%`; markers.append(node); return node;
  };
  const you = marker(t('You'), 'player', player.x, player.z, ''); you.innerHTML = `${arrowSvg}`; you.style.transform = `translate(-50%, -50%) rotate(${heading}deg)`;
  const counts = new Map<string, number>();
  const symbols: Record<AnimalKind, string> = { wolf: 'W', bear: 'B', hare: 'H', slug: 'Sl', 'orange-slug': 'Or', rodent: 'Ra', 'red-deer': 'Rd', elk: 'El', 'elk-calf': 'Ec', 'roe-deer': 'Ro', 'wild-boar': 'Bo', 'boar-piglet': 'Pg', squirrel: 'Sq', hedgehog: 'He', 'hedgehog-juvenile': 'Hj', tortoise: 'To', 'pond-turtle': 'Tu', beaver: 'Bv', frog: 'Fr', 'grass-snake': 'Gs', 'smooth-snake': 'Sm', adder: 'Ad', 'red-fox': 'Fx', 'dark-fox': 'Dx', blackbird: 'Bl', robin: 'Rb', 'great-tit': 'Gt', jay: 'J', woodpecker: 'Wp' };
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
    for (const [kind, count] of counts) entries.push({ symbol: symbols[kind as AnimalKind], name: `${animalName(kind as AnimalKind)} (${count})`, color: markerColors[kind as AnimalKind], kind });
    entries.push({ symbol: 'F', name: t('Forester'), color: markerColors.forester, kind: 'forester' });
  } else {
    for (const specimen of specimens) {
      if (specimen.location !== 'world') continue;
      counts.set(specimen.kind, (counts.get(specimen.kind) ?? 0) + 1);
      const node = marker(mushroomName(specimen.kind), `m-${specimen.kind}`, specimen.position.x, specimen.position.z, mushroomSymbols[specimen.kind], species[specimen.kind].cap);
      node.classList.add('map-mushroom');
    }
    for (const [kind, count] of counts) entries.push({ symbol: mushroomSymbols[kind as MushroomKind], name: `${mushroomName(kind as MushroomKind)} (${count})`, color: species[kind as MushroomKind].cap, kind: `m-${kind}` });
  }
  const legend = document.querySelector('.map-legend')!; legend.replaceChildren();
  for (const entry of entries) {
    const item = document.createElement('span'); item.className = 'map-legend-item'; item.dataset.kind = entry.kind;
    item.addEventListener('pointerenter', () => { highlightKind = entry.kind; applyHighlight(); });
    item.addEventListener('pointerleave', () => { highlightKind = null; applyHighlight(); });
    const chip = document.createElement('b'); chip.className = 'map-legend-chip'; chip.textContent = entry.symbol; if (entry.color) chip.style.background = entry.color;
    item.append(chip, entry.name); legend.append(item);
  }
  if (mode === 'animals' && world.forester.mode !== 'absent') marker(t('Forester'), 'forester', world.forester.position.x, world.forester.position.z, 'F');
  applyHighlight();
  const total = [...counts.values()].reduce((sum, value) => sum + value, 0);
  element('map-status').textContent = mode === 'mushrooms' ? (language === 'ru' ? `Грибов на земле: ${total}` : `${total} mushrooms on the ground`) : language === 'ru' ? `Животных: ${world.wildlife.length} · Лесник ${world.forester.mode === 'absent' ? 'не на обходе' : 'на обходе'}` : `${world.wildlife.length} animals · Forester ${world.forester.mode === 'absent' ? 'not on patrol' : 'on patrol'}`;
}

let minimapTerrain: HTMLCanvasElement | null = null;
let lastMinimapDraw = -Infinity;
export function updateMinimap(world: ForestWorld, player: { x: number; z: number }, heading: number): void {
  if (!minimapTerrain) {
    updateForestMap(world, player, heading);
    minimapTerrain = document.createElement('canvas'); minimapTerrain.width = minimapTerrain.height = 600;
    minimapTerrain.getContext('2d')!.drawImage(element<HTMLCanvasElement>('forest-map'), 0, 0, 600, 600);
  }
  const marker = element('minimap-player');
  marker.style.left = `${(player.x + worldLimit) / (worldLimit * 2) * 100}%`;
  marker.style.top = `${(player.z + worldLimit) / (worldLimit * 2) * 100}%`;
  marker.style.transform = `translate(-50%, -50%) rotate(${heading}deg)`;
  if (performance.now() - lastMinimapDraw < 100) return;
  lastMinimapDraw = performance.now();
  const context = element<HTMLCanvasElement>('minimap-canvas').getContext('2d')!;
  context.drawImage(minimapTerrain, 0, 0, 400, 400);
  const project = (value: number) => (value + worldLimit) / (worldLimit * 2) * 400;
  for (const animal of world.wildlife) {
    context.fillStyle = markerColors[animal.kind]; context.strokeStyle = '#ffffffcc'; context.lineWidth = 1.2;
    context.beginPath(); context.arc(project(animal.mesh.position.x), project(animal.mesh.position.z), isSlug(animal.kind) ? 3 : 4.5, 0, Math.PI * 2); context.fill(); context.stroke();
  }
  if (world.forester.mode !== 'absent') { context.fillStyle = markerColors.forester; context.strokeStyle = '#fff'; context.lineWidth = 1.5; context.fillRect(project(world.forester.position.x) - 5, project(world.forester.position.z) - 5, 10, 10); context.strokeRect(project(world.forester.position.x) - 5, project(world.forester.position.z) - 5, 10, 10); }
}

const discoveryMarks = new Map<AnimalInstance, HTMLElement>();
let lastAnimalScoreKey = '';
export function updateAnimalDiscoveries(world: ForestWorld, camera: THREE.Camera, showMarks: boolean): void {
  const found = world.discoveries;
  element('animal-score-value').textContent = String(found.score);
  const populations = new Map<AnimalKind, number>();
  for (const animal of world.wildlife) populations.set(animal.kind, (populations.get(animal.kind) ?? 0) + 1);
  element('animal-found-count').textContent = `${found.individuals.size} / ${world.wildlife.length}`;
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
