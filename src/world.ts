import { birdWatch } from './bird-watch';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createAlpineTexture, createSandTexture, createGrassGeometry, createLeafGeometry, createMeadowTexture, hasYoungForm, randomGenerator } from './models';
import type { MushroomKind, Position } from './mushrooms';
import { species } from './mushrooms';
import { createAnimal, animateAnimal, animalRules, advanceAnimalWarning, advanceIdleWander, turnAnimal, birdIdleStance, animalMovement, isRemoteAnimal, remoteDens, remoteAnimalLocation, birdSpecies, isBird, birdSongInterval, birdSongDelay, animalCallInterval, animalPopulation, animalWarningCalls, isSlug, isElk, isBrowser, isFox, isHedgehog, foxBoundRate, AnimalDiscoveries, animalNames } from './wildlife';
import { advanceHedgehog, newHedgehogBehavior, poseHedgehog } from './hedgehog';
import type { AnimalInstance, AnimalKind, RemoteAnimalKind } from './wildlife';
import { hareBound, hareTime } from './hare-hop';
import { FishLife, createFish, rippleGlsl } from './fish';
import type { FishKind } from './fish';
import type { WaterField } from './fish';
import { TurtleLife, createPondProps, poseTortoiseHead } from './turtle';
import type { TurtleHooks } from './turtle';
import { SnakeLife, desertSnakePopulation, isSnake, snakePopulation } from './snake';
import { EagleLife } from './eagles';
import { OverhangGround, createOverhangs } from './mountain-overhangs';
import { createTower, towerBaseHalf } from './tower';
import type { Ladder, Tower } from './tower';
import type { EagleSound } from './eagle-voice';
import { FrogLife, createFrogStones, loadFrogModel, frogLoudness, planRiverStones } from './frog';
import type { FrogHooks } from './frog';
import { BeaverLife } from './beavers';
import { Forester, FORESTER_MODEL_URL, animateForester, attachForesterModel, createForesterMesh } from './forester';
import { TreeClimbSurface } from './tree-climbing';
import { isWood, loadTreeModels, pickSpecies } from './trees';
import { loadHighlandModels, unloadHighlandModels } from './highland-photo';
import { loadSteppeModels, unloadSteppeModels } from './steppe-photo';
import { loadDesertModels, unloadDesertModels } from './desert-photo';
import { loadDesertCritters, unloadDesertCritters } from './desert-critters-photo';
import { buildDesertRemains, loadDesertRemains, remainLabel, unloadDesertRemains } from './desert-remains';
import { buildSavannaFlora, loadSavannaTrees, planSavannaSites, treeSpecs, unloadSavannaTrees } from './savanna-flora';
import { disposeTree } from './dispose';
import { bracketsOnTrees, bracketsOnWood, chagaOnTrunk, createLog, createStump, honeyOnTrunk, honeyOnWood } from './deadwood';
import type { WoodSite, WoodSpawn } from './deadwood';
import { unloadSavannaQuadModels } from './savanna-photo';
import { unloadSavannaBirdModels } from './savanna-birds-photo';
import { SavannaLife, savannaPlans } from './savanna-life';
import type { SavannaField, SavannaHooks } from './savanna-life';
import { buildSavannaRig, loadSavannaRigs } from './savanna-rigs';
import { isSavannaCreature, isSavannaDanger } from './savanna-kinds';
import { TermiteColony, buildDissection, loadTermiteModels, moundHeight, moundRadius, planMounds, planTrails, unloadTermiteModels } from './termites';
import type { Dissection } from './termites';
import type { SavannaFlora, SavannaSite } from './savanna-flora';
import { loadWildlifeModels } from './wildlife-photo';
import { hareRigLoaded, loadHareRig } from './hare-rig';
import { loadBirdModels } from './bird-photo';
import { loadSquirrelModel, squirrelScale, hasSquirrelScan } from './squirrel-photo';
import { loadSquirrelRig, riggedSquirrelBarkGap, squirrelRigLoaded } from './squirrel-rig';
import { SteppeLife, isSteppeCreature, steppePopulation } from './steppe-life';
import { buildSteppeFlora, planSteppeSites, steppeFlora, steppePlantNames } from './steppe-flora';
import { WaterSpray } from './waterfall';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import type { WaterLevels } from './water-voice';
import type { TreeModel } from './trees';
import { AcornField } from './acorns';
import { abandonForage, advanceForage } from './squirrel-forage';
import { abandonBrowse, advanceBrowse } from './browsing';
import type { MushroomHost } from './browsing';
import { abandonRooting, advanceRooting, digPose, isBoar } from './rooting';
import { DigDebris } from './dig-debris';
import type { BarkRoute } from './tree-climbing';
import { BushLayer, bushAt, bushKinds, bushModel, bushSpecies, planBush, planBushes, shrinkBush } from './bushes';
import type { Bush, BushKind, BushModel } from './bushes';
import { BerryField, berrySpecies, zoneKinds } from './berries';
import { dryZoneOf } from './dry-berries';
import type { DryKind } from './dry-berries';
import type { BerryKind } from './berries';
import { bog, bogBlend, bogField, bogOffset, hummockHeight, hummocks, inBog, poolField, pools } from './bog';
import { BogFlora, bogGroundTexture, bogWaterGeometry, inBogWater } from './bog-flora';
import type { BerryPlant } from './berries';
import { regionsAt } from './ambience';
import type { Regions } from './ambience';
import { altitude, ringRadius, brookHalfWidth, brookWetMargin, createMountain, iceAt, inMountainArea, mountain, mountainBlend, mountainScale, noise, snowLine, spurDistance, spurStretch, zoneAt, zoneLevel, zoneLimits } from './mountain';
import type { MountainZone } from './mountain';
import { createBridge, createLookout, signBoard } from './lookout';
import { t } from './i18n';
import { HighlandLife, highlandPopulation, isHighland } from './highland';
import { LakesideLife, isLakeside } from './lakeside';
import { HuntDirector } from './hunt-world';
import { InsectLife, isInsect } from './insects';
import { isColony } from './colony-types';
import { AntHill, planAntTrails } from './anthill';
import { BeeTree } from './beetree';
import { HornetNest } from './hornets';
import { binocularsSpot, createBinocularsModel } from './binoculars';
import { createEyrieTree } from './eyrie-tree';
import type { BeeSite } from './beetree';
import type { AntSite } from './anthill';
import { DesertLife, desertPopulation } from './desert-life';
import type { DesertHooks } from './desert-life';
import { buildDesertFlora, planDesertSites } from './desert-flora';
import { Tumbleweeds } from './tumbleweed';
import type { DesertSite } from './desert-flora';
import { LabelIndex } from './labels';
import type { LabelHit, LabelSpot, LabelText } from './labels';
import { droppingFor, droppingMaterial, droppingText, eagleDropping } from './droppings';
import type { DroppingSpec } from './droppings';
import { plantNames } from './plant-names';
import { buildTrail, planTrail, trackFor, trackMaterial } from './tracks';
import type { Substrate } from './tracks';
import { createSuslik, isDesertCreature } from './desert-models';
import type { DesertSound } from './desert-voice';
import { VultureSoar } from './vultures';
import { holeField, inSavannaRect, inSavannaZone, savanna, savannaAmount, termiteField, savannaBare, savannaClay, savannaColors, shoreMetres, savannaRelief, waterholes, waterLevel } from './savanna';
import { oasis, oasisColliders, oasisDepth, oasisField, oasisFlat, oasisGreen, oasisNames, oasisWet, oasisDrop, drinkingSpot, troughSpot, overTroughWater, troughDistance, troughWaterHeight, oasisPoint, planOasis, trough as oasisTrough, well as oasisWell, hitching as oasisHitching } from './oasis';
import { buildOasis } from './oasis-flora';
import { steppeSouthZ, desertNorthZ } from './east-belts';
import { desert, desertAmount, duneHeight, forestAllowed, inDesertRect, sandColors, scatterHash } from './desert';
import { basinEdgeX, basinForestKeep, inSteppe, inWoodsGap, woodsGap, lowScrubKeep, mountainForestKeep, plainDepth, plainGrassKeep, plainTreeKeep, smoothstep as smoothBetween, steppe, steppeAmount, steppeGrass, tallScrubKeep } from './steppe';
import { inLake, basin, beachAmount, clampToBasin, fringeAmount, hillRise, hillRock, inBasin, lake, lakeGround, lakeLevel, shoreDistance, shoreRadius, berth } from './lake';
import { stoneHash, stoneShapes, stoneTint } from './stones';
import { Droplets } from './droplets';
import { createLakeWater } from './lake-water';
import { lakePath, lakePathDistance, onPier, pier } from './lake';
import { LakeActivity } from './lake-activity';
import { coveAmount, coveBed, coveBlocked, coveCentre, createCove, planCove } from './crayfish-shore';
import type { CovePlan } from './crayfish-shore';
import { CrayfishLife } from './crayfish';
import { crayfishModelLoaded, loadCrayfishModel } from './crayfish-model';
import { loadCarcassModel } from './fish-carcass';
import { lakeFish } from './fishing';
import type { HighlandSound } from './highland';
import { createRimGeometry, FarWoods, type RimContext } from './world-rim';
import { WorldBackdrop } from './world-backdrop';

/** Half-size of the original forest square. The playable world is that square plus a disc round the mountain. */
export const worldLimit = 108;
/** Radius of the playable disc round the mountain (inside the mountain's own foot). */
export const highlandReach = mountain.radius * 1.12;
/**
 * Where the forest square, the lake basin and the mountain's disc meet at the north-west of the mountain they leave a pocket of open ground
 * that belongs to none of them (it is walled in on every side by the three). This patch closes it, so the pocket is walkable like the rest.
 */
const seam = { x0: 36, x1: 66, z0: -136, z1: -100 };
function inSeam(x: number, z: number, margin = 0): boolean { return x >= seam.x0 + margin && x <= seam.x1 - margin && z >= seam.z0 + margin && z <= seam.z1 - margin; }
/** True inside the playable world, `margin` metres from its edge: the forest square or the mountain's disc. */
export function inWorld(x: number, z: number, margin = 0): boolean {
  return (Math.abs(x) <= worldLimit - margin && Math.abs(z) <= worldLimit - margin) || spurDistance(x, z) <= highlandReach - margin || inDesertRect(x, z, margin) || inSavannaRect(x, z, margin) || inSteppe(x, z, margin) || inWoodsGap(x, z, margin) || inBasin(x, z, margin) || inSeam(x, z, margin);
}
/** The nearest playable point to (x, z), `margin` metres from the edge. */
/** The square that frames both parts of the world on the maps: the forest's west and south edges to the mountain's far east and north. */
export const mapView = { x0: -worldLimit, z0: savanna.z0, width: savanna.x1 + worldLimit, height: savanna.z1 - savanna.z0, size: savanna.x1 + worldLimit };
export function clampToWorld(x: number, z: number, margin = 0): { x: number; z: number } {
  if (inWorld(x, z, margin)) return { x, z };
  const limit = worldLimit - margin, square = { x: THREE.MathUtils.clamp(x, -limit, limit), z: THREE.MathUtils.clamp(z, -limit, limit) };
  const dx = x - mountain.x, dz = z - mountain.z, distance = Math.hypot(dx, dz) || 1, reach = (highlandReach - margin) * spurStretch(Math.atan2(dz, dx));
  const disc = { x: mountain.x + dx / distance * reach, z: mountain.z + dz / distance * reach };
  const sand = { x: THREE.MathUtils.clamp(x, desert.x0, desert.x1 - margin), z: THREE.MathUtils.clamp(z, desert.z0 + margin, desert.z1 - margin) };
  const veld = { x: THREE.MathUtils.clamp(x, savanna.x0, savanna.x1 - margin), z: THREE.MathUtils.clamp(z, savanna.z0 + margin, savanna.z1 - margin) };
  const plain = { x: THREE.MathUtils.clamp(x, steppe.x0, steppe.x1 - margin), z: THREE.MathUtils.clamp(z, steppe.z0 + margin, steppe.z1) };
  const gap = { x: THREE.MathUtils.clamp(x, woodsGap.x0, woodsGap.x1), z: THREE.MathUtils.clamp(z, woodsGap.z0, woodsGap.z1) };
  const patch = { x: THREE.MathUtils.clamp(x, seam.x0 + margin, seam.x1 - margin), z: THREE.MathUtils.clamp(z, seam.z0 + margin, seam.z1 - margin) };
  return [square, disc, sand, veld, plain, gap, clampToBasin(x, z, margin), patch].reduce((best, point) => Math.hypot(x - point.x, z - point.z) < Math.hypot(x - best.x, z - best.z) ? point : best);
}
export const meadows = [{ x: 14, z: -12, radius: 12 }, { x: 56, z: 42, radius: 20 }, { x: -49, z: -38, radius: 19 }, { x: -25, z: 67, radius: 16 }];
export type Habitat = 'meadow' | 'sparse' | 'woodland' | 'dense';
/** Where the forest square gives way to the lake basin's own habitats: a meandering line, never a ruler-straight edge. */
export function basinSeam(x: number): number {
  return -104 + Math.sin(x * 0.065 + 0.4) * 6 + Math.sin(x * 0.17 + 1.3) * 3 + Math.sin(x * 0.43 + 2.1) * 1.2;
}
export function habitatAt(x: number, z: number): Habitat {
  if (inMountainArea(x, z)) {
    const zone = zoneAt(x, z);
    if (zone) return zone === 'forest' ? 'woodland' : zone === 'shrub' ? 'sparse' : 'meadow';
  }
  if (z < basinSeam(x) && inBasin(x, z) && x < basinEdgeX(z) + 3) {
    // The lake basin: open beach and a grassy fringe by the water, thin woods behind them, and dense forest on the hills.
    const shore = shoreDistance(x, z);
    if (shore < 0 || fringeAmount(x, z) > 0.5) return 'meadow';
    return shore < 30 ? 'sparse' : Math.sin(x * 0.07 + 1) + Math.cos(z * 0.06) > 0.9 ? 'dense' : 'woodland';
  }
  if (inSavannaRect(x, z) && savannaAmount(x, z) > 0.5) return 'meadow';
  // Past the woods and the scrub belt the north is open steppe.
  if (inSteppe(x, z) && plainDepth(x, z) > 8) return 'meadow';
  if (meadows.some(area => Math.hypot(x - area.x, z - area.z) < area.radius)) return 'meadow';
  if ([[-18, 8], [38, -53], [-65, 27], [70, -5]].some(([centerX, centerZ]) => Math.hypot(x - centerX, z - centerZ) < 24)) return 'dense';
  return Math.sin(x * 0.045) + Math.cos(z * 0.036) > 0.6 ? 'sparse' : 'woodland';
}

/** Water runs past the playable edge to the terrain edge so the river never visibly ends. */
export const streamExtent = 172;
/** Where the river leaves the forest square and bends north-west across the basin's floor to empty into the lake's south-east shore. */
const mouthBend = (z: number) => THREE.MathUtils.smoothstep(-z, 96, 168);
export function streamCenter(z: number): number {
  const forest = 46 + Math.sin(z * 0.075) * 17 + Math.sin(z * 0.155 + 0.6) * 5;
  return forest + (MOUTH_X + Math.sin(z * 0.11) * 3 - forest) * mouthBend(z);
}
const MOUTH_X = 2;
/** 1 in the forest, growing to a broad delta where the river spreads out into the lake. */
const mouthSpread = (z: number) => 1 + 2.6 * THREE.MathUtils.smoothstep(-z, 128, 168);
export function streamHalfWidth(z: number, side = 1): number {
  return (1.9 + Math.sin(z * 0.12) * 0.5 + Math.sin(z * 0.32 + side) * 0.2 + Math.sin(z * 0.93 + side * 2) * 0.08) * mouthSpread(z);
}
export function pathHalfWidth(fraction: number, side = 1): number {
  const angle = fraction * Math.PI * 2;
  return 0.82 + Math.sin(angle * 5 + side) * 0.16 + Math.sin(angle * 23 + side * 2) * 0.09 + Math.sin(angle * 71 + side) * 0.035;
}
/** Stones rest on the bed, sunk a little into it: never hanging at the water's level where a beaver pool has deepened the river. */
const rockCentre = (rock: { x: number; z: number; radius: number }) => groundHeight(rock.x, rock.z) + rock.radius * 0.55;
/** True when the stone's top breaks the surface, so the water is cut away round it. */
const rockSitsAbove = (rock: { x: number; z: number; radius: number }) => rockCentre(rock) + rock.radius * 0.8 > riverSurface(rock.z) - 0.02;
export const streamRocks = Array.from({ length: 34 }, (_, index) => {
  const z = -110 + index * 6.6;
  return { x: streamCenter(z) + Math.sin(index * 2.4) * 0.5, z, radius: 0.14 + (Math.sin(index * 1.7) + 1) * 0.09 };
});
export function streamFlow(x: number, z: number): THREE.Vector2 {
  // The current runs toward -z, into the lake. The potential-flow wake is worked in a frame with z mirrored, then flipped back.
  const flow = new THREE.Vector2(0, 1);
  for (const rock of streamRocks) {
    const dx = x - rock.x, dz = rock.z - z;
    const distanceSquared = Math.max(dx * dx + dz * dz, rock.radius ** 2 * 1.1);
    const strength = rock.radius ** 2 / distanceSquared ** 2;
    flow.x -= 2 * strength * dx * dz;
    flow.y += strength * (dx * dx - dz * dz);
  }
  flow.y = -flow.y;
  return flow;
}
/** Still pond west of the path: an irregular ellipse. */
export const pond = { x: -20, z: 40, rx: 14.25, rz: 10.8 };
/** Normalised pond distance: 1 at the shoreline, below 1 in the water. */
export function pondField(x: number, z: number): number {
  const dx = x - pond.x, dz = z - pond.z, angle = Math.atan2(dz, dx);
  return Math.hypot(dx / pond.rx, dz / pond.rz) / (1 + Math.sin(angle * 3 + 1) * 0.12 + Math.sin(angle * 5) * 0.07);
}
const riverEdge = 0.76;

/** Beaver dam: a straight crest across the river. The river runs toward -z (into the lake), so the pool lies upstream at higher z and the starved reach downstream at lower z. */
export const damSite = { z: 8 };
export const damState = { progress: 0.9 };
const poolFade = { from: -24, full: -12 };
let riverEdges: Float32Array | null = null;
const edgeStep = 0.25, edgeFrom = -64, edgeTo = 56;
export function setDamProgress(progress: number): void { damState.progress = THREE.MathUtils.clamp(progress, 0, 1); riverEdges = null; }
/** How far the pool stands above the natural river at the dam. */
export function poolRise(progress = damState.progress): number { return 0.08 + 0.22 * progress; }
/** Water-surface shift caused by the dam at a river position: raised behind it, lowered below it. */
export function damLift(z: number): number {
  // The profile below is written with the pool at lower z; the river runs toward -z, so mirror z about the dam to put the pool upstream.
  const mirrored = 2 * damSite.z - z;
  if (mirrored < damSite.z - 0.5) return poolRise() * THREE.MathUtils.smoothstep(mirrored, poolFade.from, poolFade.full);
  const toTail = THREE.MathUtils.smoothstep(mirrored, damSite.z - 0.5, damSite.z + 0.7);
  return poolRise() * (1 - toTail) - (0.22 * toTail) * Math.exp(-Math.max(0, mirrored - damSite.z - 0.7) / 12);
}
function rawRiverSurface(z: number): number {
  const bank = naturalGround(streamCenter(z), z) - 0.32, toLake = THREE.MathUtils.smoothstep(-z, 112, 164);
  // Past the forest square the bed no longer follows the ground: the water settles to the lake's own level so the river runs gently down into it.
  return bank + (lakeLevel + 0.04 - bank) * toLake;
}
/** The river never stands below the lake it runs into: the basin's low ground near the mouth would otherwise make the water climb the last stretch. */
function naturalRiverSurface(z: number): number {
  // Beyond z = -70 the natural bed would dip and then climb the basin's rim, so the water simply holds the lake's level from there.
  return z < -40 ? Math.max(rawRiverSurface(Math.max(z, -70)), lakeLevel + 0.04) : rawRiverSurface(z);
}
export function riverSurface(z: number): number { return naturalRiverSurface(z) + damLift(z); }
/** Height of the finished dam's crest, a little above the highest the pool will stand. */
export const damCrest = () => naturalRiverSurface(damSite.z) + poolRise(1) + 0.42;
/** The beavers have cleared the bank around their work: no trees or shrubs grow within this circle. */
export const beaverClearing = () => ({ x: streamCenter(damSite.z) - 5, z: damSite.z + 4, radius: 14 });
export function inBeaverClearing(x: number, z: number, margin = 0): boolean { const area = beaverClearing(); return Math.hypot(x - area.x, z - area.z) < area.radius + margin; }
/** Edge of the water on one side of the river: the natural bank, or where the raised or lowered surface meets the real ground. */
export function riverHalfWidth(z: number, side = 1): number {
  const natural = streamHalfWidth(z, side), lift = Math.abs(damLift(z));
  if (z < edgeFrom || z > edgeTo || lift < 0.004) return natural;
  if (!riverEdges) {
    const rows = Math.round((edgeTo - edgeFrom) / edgeStep) + 1;
    riverEdges = new Float32Array(rows * 2);
    for (let row = 0; row < rows; row++) {
      const rowZ = edgeFrom + row * edgeStep, centre = streamCenter(rowZ), level = riverSurface(rowZ), lift = Math.abs(damLift(rowZ));
      for (const [slot, sign] of [[0, -1], [1, 1]] as const) {
        const nat = streamHalfWidth(rowZ, sign);
        let found = 5.5;
        for (let distance = nat * 0.4; distance < 5.5; distance += 0.1) {
          if (groundHeight(centre + sign * distance, rowZ) >= level) { found = distance; break; }
        }
        riverEdges[row * 2 + slot] = nat + (found - nat) * Math.min(1, lift / 0.04);
      }
    }
  }
  const position = (z - edgeFrom) / edgeStep, row = Math.min(Math.floor(position), Math.round((edgeTo - edgeFrom) / edgeStep) - 1), fraction = position - row, slot = side < 0 ? 0 : 1;
  return riverEdges[row * 2 + slot] * (1 - fraction) + riverEdges[(row + 1) * 2 + slot] * fraction;
}
/** Distance to open water, measured so that earlier thresholds tuned for a 0.76 m half-width river still keep clear of the banks. */
export function streamDistance(x: number, z: number): number {
  const river = Math.abs(z) <= streamExtent ? Math.abs(x - streamCenter(z)) - (riverHalfWidth(z, Math.sign(x - streamCenter(z)) || 1) - riverEdge) : Infinity;
  const pondDistance = (pondField(x, z) - 1) * Math.min(pond.rx, pond.rz) + riverEdge;
  const holeDistance = x > savanna.x0 - 10 ? Math.min(...waterholes.map(hole => (holeField(x, z, hole) - 1) * Math.min(hole.rx, hole.rz))) + riverEdge : Infinity;
  const oasisDistance = x > 150 && x < 280 && z > 10 && z < 100 ? (oasisField(x, z) - 1) * Math.min(oasis.rx, oasis.rz) + riverEdge : Infinity;
  return Math.min(river, pondDistance, holeDistance, oasisDistance, mountainTerrain.streamDistance(x, z) - brookHalfWidth + riverEdge, shoreDistance(x, z) + riverEdge);
}
export const pondSurface = () => naturalGround(pond.x, pond.z) - 0.3;
/** Height of the water surface at a point, or undefined on dry land. */
export function waterSurface(x: number, z: number): number | undefined {
  const hole = savannaHoleAt(x, z);
  if (hole >= 0) return savannaWaterSurface(hole);
  if (x > 150 && x < 280 && oasisField(x, z) < 1) return oasisSurface();
  if (pondField(x, z) < 1) return pondSurface();
  if (shoreDistance(x, z) < 0) return lakeLevel;
  if (Math.abs(z) > streamExtent) return undefined;
  const dx = x - streamCenter(z);
  return Math.abs(dx) < riverHalfWidth(z, Math.sign(dx) || 1) ? riverSurface(z) : mountainTerrain.waterSurface(x, z);
}
export function waterDepth(x: number, z: number): number {
  const surface = waterSurface(x, z);
  return surface === undefined ? 0 : Math.max(0, surface - groundHeight(x, z));
}
/**
 * Where a heavy object with a footprint of `radius` should rest on sloping ground: the height of its base plane at (x, z), lowered so no
 * part of the plane floats above the terrain, and the ground's up direction so the object can lean with the slope instead of hanging over it.
 */
export function settleOnGround(x: number, z: number, radius: number, normal = new THREE.Vector3()): number {
  const centre = groundHeight(x, z), step = Math.max(0.15, radius * 0.8);
  const gx = (groundHeight(x + step, z) - groundHeight(x - step, z)) / (2 * step), gz = (groundHeight(x, z + step) - groundHeight(x, z - step)) / (2 * step);
  normal.set(-gx, 1, -gz).normalize();
  let below = 0;
  for (let index = 0; index < 8; index++) {
    const angle = index * Math.PI / 4, dx = Math.cos(angle) * radius, dz = Math.sin(angle) * radius;
    below = Math.max(below, centre + gx * dx + gz * dz - groundHeight(x + dx, z + dz));
  }
  return centre - below;
}
/** The lowest ground within `radius` of a point (centre, then two rings): a rock whose base sits below this cannot hang over a gap. */
function lowestGround(x: number, z: number, radius: number): number {
  let lowest = groundHeight(x, z);
  for (const ring of [0.5, 1]) for (let index = 0; index < 8; index++) {
    const angle = index * Math.PI / 4 + ring, height = groundHeight(x + Math.cos(angle) * radius * ring, z + Math.sin(angle) * radius * ring);
    if (height < lowest) lowest = height;
  }
  return lowest;
}
/** A weathered boulder: a smooth, lumpy ovoid with worn flats, a flat base and unit footprint, shaded smoothly so no corner or spike shows. */
function angularRock(seed: number): THREE.BufferGeometry {
  const random = randomGenerator(seed), source = new THREE.IcosahedronGeometry(1, 2);
  source.deleteAttribute('normal'); source.deleteAttribute('uv');
  const geometry = mergeVertices(source, 1e-3), position = geometry.getAttribute('position');
  const cuts = Array.from({ length: 2 + Math.floor(random() * 2) }, () => ({ normal: new THREE.Vector3(random() - 0.5, random() * 0.8 - 0.1, random() - 0.5).normalize(), distance: 0.62 + random() * 0.2 }));
  const stretch = new THREE.Vector3(0.85 + random() * 0.5, 0.65 + random() * 0.4, 0.85 + random() * 0.5), phase = random() * 40;
  const point = new THREE.Vector3();
  for (let index = 0; index < position.count; index++) {
    point.set(position.getX(index), position.getY(index), position.getZ(index));
    // Broad lumps and fine wear, both smooth in space, so neighbouring points move together.
    const lump = noise(point.x * 1.4 + phase, point.z * 1.4 + point.y * 1.1) * 0.2 + noise(point.x * 3.1 - phase, point.z * 3.1 + point.y * 2.6) * 0.07;
    point.multiplyScalar(1 + lump);
    // Worn flats: the surface is pressed in gently, never cut to an edge.
    for (const cut of cuts) { const over = point.dot(cut.normal) - cut.distance; if (over > 0) point.addScaledVector(cut.normal, -over * 0.75); }
    point.multiply(stretch);
    if (point.y < -0.38) point.y = -0.38 + (point.y + 0.38) * 0.15;
    position.setXYZ(index, point.x, point.y, point.z);
  }
  geometry.computeBoundingBox(); const box = geometry.boundingBox!;
  geometry.translate(0, -box.min.y, 0);
  const footprint = Math.max(box.max.x, -box.min.x, box.max.z, -box.min.z);
  geometry.scale(1 / footprint, 1 / (box.max.y - box.min.y), 1 / footprint);
  geometry.computeVertexNormals();
  return geometry;
}
function naturalGround(x: number, z: number): number {
  const outerTerrain = 1 - Math.exp(-((Math.hypot(x, z - 26) / 28) ** 2));
  // The lake basin in the north-west reshapes the rolling ground: lake bed, beach and wooded hills.
  return lakeGround(x, z, Math.sin(x * 0.095) * 0.45 + Math.cos(z * 0.12) * 0.3 + Math.sin((x + z) * 0.19) * 0.13
    + outerTerrain * (3.4 * Math.sin(x * 0.027) * Math.cos(z * 0.031) + 1.7 * Math.sin((x - z) * 0.037)));
}
/** The savanna's rolling is only a gentle version of the forest's: the natural ground is flattened by this much on the open grass. */
const savannaFlatten = 0.55;
let holeBases: number[] | undefined;
/** Ground level (before the hollow is dug) at the centre of each savanna water hole: its water stands `waterLevel` above this. */
const holeBase = (index: number): number => (holeBases ??= waterholes.map(hole => naturalGround(hole.x, hole.z) * (1 - savannaFlatten)))[index];
export const savannaWaterSurface = (index: number): number => holeBase(index) + waterLevel;
/** Index of the savanna water hole whose water covers a point, or -1. */
export function savannaHoleAt(x: number, z: number): number {
  if (x < savanna.x0 || x > savanna.x1 || z < savanna.z0 || z > savanna.z1) return -1;
  return waterholes.findIndex(hole => holeField(x, z, hole) < 1);
}
let oasisBase: number | undefined;
/** The flat floor of the oasis's hollow: the dunes are levelled to this, and the pond is dug below it. */
const oasisFloor = (): number => (oasisBase ??= naturalGround(oasis.x, oasis.z) + 0.3 * duneHeight(oasis.x, oasis.z));
export const oasisSurface = (): number => oasisFloor() - oasisDrop;
/** The river's mouth is dug through the basin's rise so the channel always runs downhill into the lake. The mountain's brooks read the ground through this too, so they lie in the dug land. */
function digRiverMouth(x: number, z: number, height: number): number {
  if (z < -108 && z >= -streamExtent - 14) {
    const dx = x - streamCenter(z), width = streamHalfWidth(z, Math.sign(dx) || 1), bed = riverSurface(z) - 0.6, away = THREE.MathUtils.smoothstep(Math.abs(dx), width * 1.1, width * 3.4);
    const carved = bed + (height - bed) * away;
    if (carved < height) height += (carved - height) * THREE.MathUtils.smoothstep(-z, 108, 122) * THREE.MathUtils.smoothstep(streamExtent + 14 + z, 0, 14);
  }
  return height;
}
/** The terrain mesh's own surface on its 1 m grid (the plane's triangles split along the anti-diagonal), which is what the eye sees. */
export function meshGround(x: number, z: number): number {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const h00 = groundHeight(ix, iz), h10 = groundHeight(ix + 1, iz), h01 = groundHeight(ix, iz + 1);
  if (fx + fz <= 1) return h00 + fx * (h10 - h00) + fz * (h01 - h00);
  const h11 = groundHeight(ix + 1, iz + 1);
  return h11 + (1 - fx) * (h01 - h11) + (1 - fz) * (h10 - h11);
}

/** Ground height for things that stand on the plain: on the unrefined desert, savanna and steppe it is the drawn mesh, so feet and bellies touch what is seen (sharp dune crests lie above their mesh). */
export function terrainGround(x: number, z: number): number {
  return inDesertRect(x, z) || inSavannaRect(x, z) || inSteppe(x, z) ? meshGround(x, z) : groundHeight(x, z);
}

export function groundHeight(x: number, z: number): number {
  const covered = mountainTerrain.covers(x, z);
  let height = covered ? mountainTerrain.ground(x, z) : naturalGround(x, z), dip = 0;
  if (!covered && inSavannaZone(x, z)) {
    height *= 1 - savannaFlatten * savannaAmount(x, z);
    // Each water hole lies on level ground, so its water has one surface.
    waterholes.forEach((hole, index) => { const field = holeField(x, z, hole); if (field < 2.6) height += (holeBase(index) - height) * (1 - THREE.MathUtils.smoothstep(field, 1.0, 2.6)) * savannaAmount(x, z); });
  }
  const sand = desertAmount(x, z);
  if (sand > 0) height += sand * THREE.MathUtils.smoothstep(sand, 0.1, 0.8) * duneHeight(x, z);
  if (inSavannaZone(x, z)) height += savannaAmount(x, z) * savannaRelief(x, z);
  if (z >= -streamExtent - 14 && z <= streamExtent) {
    const dx = x - streamCenter(z), width = streamHalfWidth(z, Math.sign(dx) || 1);
    dip = 0.95 * Math.exp(-((Math.abs(dx) / (width * 0.96)) ** 2)) * THREE.MathUtils.smoothstep(streamExtent + 14 + z, 0, 14);
  }
  if (!covered) height = digRiverMouth(x, z, height);
  const field = pondField(x, z);
  if (field < 2) {
    const flatten = 1 - THREE.MathUtils.smoothstep(field, 1, 1.9);
    height += (naturalGround(pond.x, pond.z) - height) * flatten;
    dip = Math.max(dip, 0.9 * Math.exp(-((field / 0.95) ** 2)));
  }
  if (Math.abs(x - bog.x) < 26 && Math.abs(z - bog.z) < 20) height += bogOffset(x, z, height, naturalGround(bog.x, bog.z));
  const levelled = oasisFlat(x, z);
  if (levelled > 0) { height += (oasisFloor() - height) * levelled; dip = Math.max(dip, oasisDepth(x, z)); }
  let result = height - dip;
  if (z < -60 && z >= -streamExtent - 14) {
    // Low basin ground beside the river's last stretch lies under the lake's level: raise low banks so the water never floats above dry land.
    const dx = x - streamCenter(z), width = streamHalfWidth(z, Math.sign(dx) || 1), across = Math.abs(dx);
    const reach = width * 1.4 + 1.2, level = riverSurface(z);
    // A mountain brook's channel is left as it is where the brook joins the river, so its mouth stays open water.
    const brookWet = brookHalfWidth + brookWetMargin, brookClear = THREE.MathUtils.smoothstep(mountainTerrain.streamDistance(x, z), brookWet, brookWet + 1.5);
    const weight = (1 - THREE.MathUtils.smoothstep(across, reach + 4, reach + 12)) * THREE.MathUtils.smoothstep(-z, 60, 80) * THREE.MathUtils.smoothstep(shoreDistance(x, z), 0, 8) * THREE.MathUtils.smoothstep(streamExtent + 14 + z, 0, 14) * brookClear;
    // A shallow channel that climbs to a bank just above the water, so the surface always has ground to meet.
    const target = level - 0.6 + 0.8 * THREE.MathUtils.smoothstep(across, 0, reach);
    if (result < target) result += (target - result) * weight;
  }
  return result;
}
/** Surface of the bog pools. */
export const bogWaterLevel = () => naturalGround(bog.x, bog.z) - 0.22;

// A closed loop: the first point is not repeated at the end. A repeat makes a zero-length span at the seam, the curve hooks round
// tighter than the path is wide, and the ribbon folds over itself into a fan of dark slivers by the start.
export const trail = new THREE.CatmullRomCurve3([
  new THREE.Vector3(0, 0, 30), new THREE.Vector3(4, 0, 15),
  new THREE.Vector3(-5, 0, 1), new THREE.Vector3(1, 0, -15),
  new THREE.Vector3(16, 0, -22), new THREE.Vector3(25, 0, -8),
  new THREE.Vector3(19, 0, 12), new THREE.Vector3(48, 0, 32),
  new THREE.Vector3(80, 0, 12), new THREE.Vector3(70, 0, -48),
  new THREE.Vector3(30, 0, -78), new THREE.Vector3(-28, 0, -76),
  new THREE.Vector3(-75, 0, -40), new THREE.Vector3(-68, 0, 20),
  new THREE.Vector3(-32, 0, 65), new THREE.Vector3(12, 0, 75),
  new THREE.Vector3(35, 0, 52),
], true, 'catmullrom', 0.4);
const pathSamples = trail.getPoints(600);

/**
 * The ground plan of a mountain trail's ribbon: centre points at half-metre steps, so the ribbon follows the terrain mesh closely and never
 * dips beneath it, and for each one the points across it at `across` (multiples of the half-width). The ribbon is laid square to the trail's heading over a
 * metre and a half either way, not to the next half-metre step, so a kink in the line does not twist it. On a bend tighter than the
 * ribbon is wide the inner verge would swing back past where it lay a step before and fold the ribbon over itself (a folded triangle faces
 * down and draws as a black sliver), so there that side narrows just enough to keep every triangle face up.
 */
export function trailRibbonRows(base: { x: number; z: number }[], closed: boolean, halfWidth: number, across: number[]): { centre: { x: number; z: number }; verge: { x: number; z: number }[] }[] {
  type Point = { x: number; z: number };
  const dense: Point[] = [], pairs = closed ? base.length : base.length - 1;
  for (let index = 0; index < pairs; index++) { const a = base[index], b = base[(index + 1) % base.length], steps = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / 0.5)); for (let step = 0; step < steps; step++) dense.push({ x: a.x + (b.x - a.x) * step / steps, z: a.z + (b.z - a.z) * step / steps }); }
  if (!closed) dense.push({ x: base[base.length - 1].x, z: base[base.length - 1].z });
  // Points bunched closer than 0.2 m (where the line nearly stalls) give no heading of their own: keep one of them.
  const points: Point[] = [];
  for (const point of dense) if (!points.length || Math.hypot(point.x - points[points.length - 1].x, point.z - points[points.length - 1].z) > 0.2) points.push(point);
  if (!closed && points.length > 1) points[points.length - 1] = dense[dense.length - 1];
  const count = points.length, last = closed ? count : count - 1, mid = across.findIndex(side => side > 0);
  /** The point about 1.5 m along the line from `index` the way `direction` goes; an open trail stops at its ends instead of wrapping round. */
  const reach = (index: number, direction: number) => {
    let at = index, walked = 0;
    while (walked < 1.5 && Math.abs(at - index) < count) {
      const next = at + direction;
      if (!closed && (next < 0 || next >= count)) break;
      walked += Math.hypot(points[(next + count) % count].x - points[(at + count) % count].x, points[(next + count) % count].z - points[(at + count) % count].z); at = next;
    }
    return points[(at + count) % count];
  };
  const cross = (u: Point, v: Point, w: Point) => (v.x - u.x) * (w.z - u.z) - (v.z - u.z) * (w.x - u.x);
  // The lanes of each side, with the middle lane (which spans the centre line) counted on both.
  const sideLanes = [Array.from({ length: mid }, (_, lane) => lane), Array.from({ length: across.length - mid }, (_, lane) => mid - 1 + lane)];
  const rows: { centre: Point; verge: Point[] }[] = [];
  for (let index = 0; index <= last; index++) {
    const centre = points[index % count], behind = reach(index % count, -1), ahead = reach(index % count, 1);
    const length = Math.hypot(ahead.x - behind.x, ahead.z - behind.z) || 1, tx = (ahead.x - behind.x) / length, tz = (ahead.z - behind.z) / length;
    const scale = [1, 1];
    const lay = () => across.map((side, lane) => { const width = halfWidth * (1 + Math.sin(index * 0.7 + side * 3) * 0.07) * scale[lane < mid ? 0 : 1]; return { x: centre.x - tz * side * width, z: centre.z + tx * side * width }; });
    let verge = lay();
    const previous = rows[rows.length - 1]?.verge;
    if (previous) {
      // Each lane between this row and the last is drawn as two triangles; none of them may turn over.
      const folds = (lanes: number[]) => lanes.some(lane => cross(previous[lane], verge[lane], previous[lane + 1]) < -1e-6 || cross(previous[lane + 1], verge[lane], verge[lane + 1]) < -1e-6);
      for (const side of [0, 1]) for (const narrower of [0.8, 0.6, 0.4, 0.2, 0.1, 0]) { if (!folds(sideLanes[side])) break; scale[side] = narrower; verge = lay(); }
    }
    rows.push({ centre, verge });
  }
  return rows;
}
/** The mountain in the north-east: its ground, trails, brooks and lookouts. */
export const mountainTerrain = createMountain((x, z) => digRiverMouth(x, z, naturalGround(x, z)), streamCenter, naturalRiverSurface, pathSamples, riverHalfWidth);

export function thickenTreeBase(geometry: THREE.BufferGeometry): void {
  geometry.computeBoundingBox();
  const positions = geometry.getAttribute('position'), bottom = geometry.boundingBox!.min.y;
  const base = new THREE.Vector2(); let count = 0;
  for (let index = 0; index < positions.count; index++) if (positions.getY(index) < bottom + 0.06) { base.x += positions.getX(index); base.y += positions.getZ(index); count++; }
  if (!count) return;
  base.divideScalar(count);
  for (let index = 0; index < positions.count; index++) {
    const height = positions.getY(index) - bottom;
    if (height > 0.7) continue;
    const dx = positions.getX(index) - base.x, dz = positions.getZ(index) - base.y;
    const radius = Math.hypot(dx, dz), angle = Math.atan2(dz, dx);
    const minimum = 0.14 * Math.pow(1 - height / 0.7, 1.4) * (1 + Math.cos(angle * 5) * 0.06);
    if (radius < minimum && radius > 0.00001) positions.setXYZ(index, base.x + dx / radius * minimum, positions.getY(index), base.y + dz / radius * minimum);
  }
  positions.needsUpdate = true; geometry.computeVertexNormals(); geometry.computeBoundingBox(); geometry.computeBoundingSphere();
}

function pathDistance(x: number, z: number): number {
  let nearest = Infinity;
  for (const point of pathSamples) nearest = Math.min(nearest, (point.x - x) ** 2 + (point.z - z) ** 2);
  return Math.min(Math.sqrt(nearest), mountainTerrain.trailDistance(x, z), lakePathDistance(x, z));
}

/** Ground slope (rise over run) measured across 0.6 m. */
function groundSlope(x: number, z: number): number {
  const step = 0.3, dx = groundHeight(x + step, z) - groundHeight(x - step, z), dz = groundHeight(x, z + step) - groundHeight(x, z - step);
  return Math.hypot(dx, dz) / (2 * step);
}

/** How far a grass tuft reaches from its root at scale 1 (m): the blade bases spread up to 0.07 m and the tips lean a further 0.1 m. */
const grassReach = 0.17;
/** Banks steeper than this (rise over run, about 50 degrees) are left bare: a tuft there would hang off the slope. */
const grassSteepLimit = 1.2;
/** Clear of the mountain brooks by the tuft's own reach beyond the wet strip of the bank, so no blade hangs over the water, and never rooted under water. */
function clearOfWater(x: number, z: number, reach: number): boolean {
  if (mountainTerrain.streamDistance(x, z) < brookHalfWidth + brookWetMargin + reach) return false;
  const surface = waterSurface(x, z);
  return surface === undefined || surface < groundHeight(x, z) - 0.02;
}
/** The ground's upward normal at a point. */
function groundNormal(x: number, z: number, target: THREE.Vector3): THREE.Vector3 {
  const step = 0.15;
  return target.set(groundHeight(x - step, z) - groundHeight(x + step, z), 2 * step, groundHeight(x, z - step) - groundHeight(x, z + step)).normalize();
}

export interface ForestAssets {
  glove: THREE.Group;
  hand?: THREE.Group;
  basket: THREE.Group;
}

/** Terrain mesh: fine near the stream, coarse elsewhere, split into forest and meadow groups, with no cracks where detail levels meet. */
// Colours above 1 are deliberate: they lift the brown leaf-litter floor texture towards moss green.
const bogPeat = new THREE.Color().setRGB(0.75, 0.7, 0.45), bogMoss = new THREE.Color().setRGB(0.95, 1.75, 0.5), bogMud = new THREE.Color('#3f3a29');
const shrubTone = new THREE.Color('#b9b88a'), alpineGreen = new THREE.Color('#a9cf86'), rockDark = new THREE.Color('#74726d'), rockLight = new THREE.Color('#a39d90'), rockScree = new THREE.Color('#8e7f69');
const snowWhite = new THREE.Color('#f5f8fb'), iceBlue = new THREE.Color('#b4d4e8');
const sandPale = new THREE.Color(sandColors.pale), sandMid = new THREE.Color(sandColors.mid), sandDark = new THREE.Color(sandColors.dark), sandGravel = new THREE.Color(sandColors.gravel);
/** Colours the desert's sand: pale on the dune crests, ochre in the hollows, with patches of gravel; it takes over from the forest colours across the belt. */
function paintDesert(color: THREE.Color, x: number, z: number): void {
  const amount = desertAmount(x, z);
  if (amount <= 0) return;
  const rise = THREE.MathUtils.clamp((duneHeight(x, z) - 1.1) / 5, 0, 1), grain = noise(x * 0.9 + 5, z * 0.9);
  const sand = sandDark.clone().lerp(sandMid, Math.min(1, rise * 2.2)).lerp(sandPale, Math.max(0, rise - 0.35) * 1.5).lerp(sandGravel, THREE.MathUtils.smoothstep(noise(x * 0.07 + 2, z * 0.07 - 3), 0.45, 0.8) * 0.5);
  sand.offsetHSL(0, 0, grain * 0.015);
  color.lerp(sand, THREE.MathUtils.smoothstep(amount, 0.04, 0.5));
}
const oasisTurf = new THREE.Color('#7f9f48'), oasisTurfDry = new THREE.Color('#a3a85a'), oasisWetSand = new THREE.Color('#8d7a55');
/** Colours the oasis: dark wet sand at the water's edge, then green turf in patches that thins into the dunes. */
function paintOasis(color: THREE.Color, x: number, z: number): void {
  if (x < 150 || x > 280 || z < 10 || z > 100) return;
  const patch = noise(x * 0.13 + 3, z * 0.13 - 8), green = oasisGreen(x, z, patch) * THREE.MathUtils.smoothstep(patch, 0.12, 0.45), wet = oasisWet(x, z);
  if (green <= 0 && wet <= 0) return;
  const turf = oasisTurf.clone().lerp(oasisTurfDry, THREE.MathUtils.smoothstep(noise(x * 0.4, z * 0.4 + 5), 0.4, 0.8) * 0.6);
  color.lerp(turf, Math.min(1, green * 1.15)).lerp(oasisWetSand, wet);
}
const savannaGrass = new THREE.Color(savannaColors.grass), savannaDry = new THREE.Color(savannaColors.dry), savannaSoil = new THREE.Color(savannaColors.soil), savannaBareEarth = new THREE.Color(savannaColors.bare), savannaClayRed = new THREE.Color(savannaColors.clay), savannaClayGrey = new THREE.Color(savannaColors.greyClay), savannaClayCracked = new THREE.Color(savannaColors.crackedClay), savannaClayWet = new THREE.Color(savannaColors.wetClay);
/** Colours the savanna: straw-coloured grass with dry patches, going to red-brown earth where it is bare; it takes over from the sand across the border belt. */
const savannaStraw = new THREE.Color('#cdb985');
export function paintSavanna(color: THREE.Color, x: number, z: number): void {
  if (!inSavannaZone(x, z)) return;
  const amount = savannaAmount(x, z);
  // East of the desert's and the mountain's edge, before the savanna takes over, the ground is the same dry straw colour they end in, so there is no seam at the old rectangle's side.
  const wavy = x + Math.sin(z * 0.027 + 0.7) * 11 + Math.sin(z * 0.09 + 2) * 5 + Math.sin(z * 0.23) * 2;
  if (x >= savanna.x0 - 6 && amount < 1) color.lerp(savannaStraw, (1 - THREE.MathUtils.smoothstep(amount, 0.0, 0.5)) * THREE.MathUtils.smoothstep(wavy, savanna.x0 + 4, savanna.x0 + 34) * 0.85);
  if (amount <= 0) return;
  const patch = noise(x * 0.045 + 9, z * 0.045 - 4), fine = noise(x * 0.8 + 1, z * 0.8 - 2), bare = savannaBare(x, z);
  const ground = savannaGrass.clone().lerp(savannaDry, THREE.MathUtils.smoothstep(patch, 0.35, 0.75)).lerp(savannaSoil, THREE.MathUtils.smoothstep(noise(x * 0.11 - 6, z * 0.11 + 3), 0.62, 0.85) * 0.55).lerp(savannaBareEarth, bare);
  // Clay round and under the water holes: reddish and grey-brown clay with pale cracked patches on the bank, dark wet mud at the waterline and on the bed.
  const clay = savannaClay(x, z);
  if (clay > 0) {
    const edge = shoreMetres(x, z), mud = savannaClayRed.clone().lerp(savannaClayGrey, THREE.MathUtils.smoothstep(noise(x * 0.07 + 4, z * 0.07 - 9), 0.4, 0.7));
    mud.lerp(savannaClayCracked, THREE.MathUtils.smoothstep(noise(x * 0.35 - 2, z * 0.35 + 6), 0.55, 0.8) * THREE.MathUtils.smoothstep(edge, 1.5, 6) * 0.8);
    mud.lerp(savannaClayWet, 1 - THREE.MathUtils.smoothstep(edge, 0, 2.8));
    mud.offsetHSL(0, 0, (noise(x * 2.1, z * 2.1) - 0.5) * 0.04);
    ground.lerp(mud, Math.min(1, clay * 1.6));
  }
  ground.offsetHSL(0, 0, fine * 0.02);
  color.lerp(ground, THREE.MathUtils.smoothstep(amount, 0.04, 0.45));
}
const coveGravel = new THREE.Color('#7d7465'), coveWetGravel = new THREE.Color('#5f594d'), coveSilt = new THREE.Color('#5d5a44');
const lakeSand = new THREE.Color('#e6d7ab'), lakeWetSand = new THREE.Color('#b9a67a'), lakeBed = new THREE.Color('#6d6a50'), hillStone = new THREE.Color('#8f8b80');
/** Colours the lake basin: pale beach sand that darkens to wet sand at the waterline and to silt on the deep bed, and grey stone on the hill crowns. */
/** 1 on the bed and low banks of the river's last stretch, fading out sideways and upstream: the channel turns to sand and silt where it meets the lake. */
function riverMouthBed(x: number, z: number): number {
  if (z > -122 || z < -streamExtent) return 0;
  const across = Math.abs(x - streamCenter(z)), reach = streamHalfWidth(z) * 1.6 + 1.5;
  return (1 - THREE.MathUtils.smoothstep(across, reach * 0.55, reach * 1.35)) * THREE.MathUtils.smoothstep(-z, 122, 146) * (1 - THREE.MathUtils.smoothstep(-z, 150, 168));
}
function paintLake(color: THREE.Color, x: number, z: number): void {
  if (x > 64 || z > -90) return;
  const rock = hillRock(x, z);
  if (rock > 0) color.lerp(hillStone, rock * 0.8);
  const amount = beachAmount(x, z);
  if (amount <= 0) return;
  const distance = shoreDistance(x, z), sand = lakeSand.clone();
  if (distance < 0) sand.lerp(lakeBed, THREE.MathUtils.smoothstep(-distance, 2, 26) * 0.75);
  else sand.lerp(lakeWetSand, 1 - THREE.MathUtils.smoothstep(distance, 0, 1.8));
  // The crayfish cove: grey-brown gravel and grit instead of pale sand, olive silt between the stones under the water.
  const stony = coveAmount(x, z);
  if (stony > 0) {
    const gravel = (distance < 0 ? coveSilt : distance < 1.5 ? coveWetGravel : coveGravel).clone();
    gravel.offsetHSL(0, -0.02, noise(x * 3.1 + 1, z * 3.1) * 0.05 + noise(x * 9.7, z * 9.7 + 2) * 0.035);
    sand.lerp(gravel, stony * 0.92);
  }
  sand.offsetHSL(0, 0, noise(x * 0.9 + 3, z * 0.9) * 0.015);
  color.lerp(sand, THREE.MathUtils.smoothstep(amount, 0.04, 0.5));
}
const steppeTone = new THREE.Color(steppeGrass), plainGrassTotal = 36000;
/** Colours the terrain by mountain band: shrub-brown, alpine green, grey rock, then white snow broken by blue ice; bands blend over a few metres. */
function paintMountain(color: THREE.Color, x: number, z: number): void {
  if (!inMountainArea(x, z)) return;
  const q = altitude(x, z) + noise(x * 0.21 + 3, z * 0.21) * 0.035, step = THREE.MathUtils.smoothstep;
  color.lerp(shrubTone, step(q, zoneLimits.forest - 0.03, zoneLimits.forest + 0.03) * 0.75);
  color.lerp(alpineGreen, step(q, zoneLimits.shrub - 0.02, zoneLimits.shrub + 0.02));
  const grain = noise(x * 0.9, z * 0.9) * 0.5 + 0.5, patch = noise(x * 0.23 + 5, z * 0.23) * 0.5 + 0.5;
  const rock = rockDark.clone().lerp(rockLight, grain).lerp(rockScree, step(patch, 0.55, 0.8) * 0.65);
  color.lerp(rock, step(q, zoneLimits.meadow - 0.02, zoneLimits.meadow + 0.02));
  const snow = snowWhite.clone().lerp(iceBlue, iceAt(x, z) * 0.85);
  const line = snowLine(x, z);
  color.lerp(snow, step(q, line - 0.035, line + 0.015));
}
/** 0..1 snow cover at a point: a wide ragged band round the snow line, which the terrain shader breaks into drifts and patches. */
function snowAmount(x: number, z: number): number {
  if (!inMountainArea(x, z)) return 0;
  const q = altitude(x, z) + noise(x * 0.21 + 3, z * 0.21) * 0.035, line = snowLine(x, z);
  return THREE.MathUtils.smoothstep(q, line - 0.08, line + 0.03);
}
function alpineZone(zone: MountainZone | null): boolean { return zone === 'rock' || zone === 'snow'; }
/** Trees keep to the mountain's forest band. */
function mountainBlocksTrees(x: number, z: number): boolean { if (!inMountainArea(x, z)) return false; const zone = zoneAt(x, z); return zone !== null && zone !== 'forest'; }
function onAlpine(x: number, z: number): boolean { return inMountainArea(x, z) && alpineZone(zoneAt(x, z)); }

/**
 * Lets the alpine ground carry real-looking snow: wind-drifted cover that thins to ragged patches over the rock, a soft blue in the hollows,
 * fine glittering crystals and a smoother, sheenier surface where it lies.
 */
function snowyRock(material: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float snow;\nvarying float vSnow;\nvarying vec3 vSnowPos;\nvarying vec3 vSnowN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSnow = snow; vSnowPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vSnowN = normalize(mat3(modelMatrix) * normal);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying float vSnow;
varying vec3 vSnowPos;
varying vec3 vSnowN;
float snowHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float snowNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(snowHash(i), snowHash(i + vec2(1.0, 0.0)), f.x), mix(snowHash(i + vec2(0.0, 1.0)), snowHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float snowFbm(vec2 p) { return snowNoise(p) * 0.5 + snowNoise(p * 2.1 + 7.0) * 0.28 + snowNoise(p * 4.3 + 3.0) * 0.14 + snowNoise(p * 8.9) * 0.08; }
float snowCover = 0.0;`)
      // Triplanar rock: on steep faces the texture is projected from the side, so cliffs are not smeared into vertical streaks.
      .replace('#include <map_fragment>', `
#ifdef USE_MAP
  vec3 triWeight = pow(abs(vSnowN), vec3(4.0)); triWeight /= (triWeight.x + triWeight.y + triWeight.z);
  vec3 triPos = vSnowPos / 3.43;
  diffuseColor *= texture2D(map, triPos.xz) * triWeight.y + texture2D(map, triPos.zy) * triWeight.x + texture2D(map, triPos.xy) * triWeight.z;
#endif`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  {
    float drift = snowFbm(vSnowPos.xz * 0.22), fine = snowFbm(vSnowPos.xz * 1.7);
    snowCover = smoothstep(0.42, 0.62, vSnow + (drift - 0.5) * 0.7 + (fine - 0.5) * 0.18);
    vec3 shade = mix(vec3(0.80, 0.87, 0.97), vec3(0.97, 0.98, 1.0), smoothstep(0.25, 0.75, drift));
    vec3 snowColour = shade * (0.93 + 0.07 * fine);
    vec2 cell = floor(vSnowPos.xz * 90.0);
    float glint = step(0.992, snowHash(cell)) * (0.5 + 0.5 * snowHash(cell + 3.7));
    diffuseColor.rgb = mix(diffuseColor.rgb, snowColour, snowCover) + glint * snowCover * 0.45;
  }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 0.62, snowCover);');
  };
  return material;
}

/** The desert wind as the sand's shader sees it; `World.update` feeds it from the tumbleweeds' wind, so the sand and the weeds answer to the same gusts. */
export const sandWind = { uSandDir: { value: new THREE.Vector2(1, 0) }, uSandStrength: { value: 0.4 }, uSandGust: { value: 0 }, uSandDrift: { value: 0 }, uSandRect: { value: new THREE.Vector4(desert.x0, desert.x1, desert.z0, desert.z1) } };
/**
 * Lets the desert's sand ripple and move with the wind: wavering, asymmetric ripple crests lie across the wind and creep downwind (faster in a gust),
 * lit by a tilted normal so they read at a low sun, and on a gust pale streaks of skipping grains race over the surface.
 */
export function windblownSand(material: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, sandWind);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSandPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSandPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vSandPos;
uniform vec2 uSandDir; uniform float uSandStrength; uniform float uSandGust; uniform float uSandDrift; uniform vec4 uSandRect;
float sandHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float sandNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(sandHash(i), sandHash(i + vec2(1.0, 0.0)), f.x), mix(sandHash(i + vec2(0.0, 1.0)), sandHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float sandPhase = 0.0; float sandAmount = 0.0;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  {
    vec2 p = vSandPos.xz, d = uSandDir, q = vec2(-d.y, d.x);
    float s = dot(p, d), c = dot(p, q);
    float inside = smoothstep(uSandRect.x, uSandRect.x + 30.0, p.x) * (1.0 - smoothstep(uSandRect.y - 30.0, uSandRect.y, p.x)) * smoothstep(uSandRect.z, uSandRect.z + 30.0, p.y) * (1.0 - smoothstep(uSandRect.w - 30.0, uSandRect.w, p.y));
    float near = 1.0 - smoothstep(18.0, 80.0, length(vSandPos - cameraPosition));
    sandAmount = inside * near * (0.45 + 0.55 * uSandStrength);
    // Crests wander sideways (the warp) and breathe in spacing; the whole pattern is carried downwind by the accumulated drift.
    float warp = sandNoise(vec2(c * 0.45, s * 0.15)) * 3.2 + sandNoise(p * 1.7) * 0.9;
    sandPhase = (s - uSandDrift) * 11.0 + warp * 2.4;
    float ripple = 0.65 * sin(sandPhase) + 0.35 * sin(2.0 * sandPhase + 1.2);
    float swell = sandNoise(p * 0.18 + 9.0);
    diffuseColor.rgb *= 1.0 + ripple * 0.06 * sandAmount * (0.55 + 0.9 * swell);
    float grains = sandNoise(vec2((s - uSandDrift * 5.0) * 1.1, c * 10.0)) * sandNoise(vec2((s - uSandDrift * 3.0) * 0.4 + 5.0, c * 3.5));
    float streak = smoothstep(0.26, 0.5, grains) * uSandGust * sandAmount;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.1 + vec3(0.07, 0.055, 0.03), streak * 0.7);
  }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  {
    float slope = (0.65 * cos(sandPhase) + 0.7 * 0.35 * cos(2.0 * sandPhase + 1.2)) * 11.0 * 0.0075 * sandAmount;
    normal = normalize(normal - (viewMatrix * vec4(uSandDir.x, 0.0, uSandDir.y, 0.0)).xyz * slope);
  }`);
  };
  return material;
}

/** True where the playable terrain mesh draws the ground: the playable world and a strip a few metres past its edges (the rim carries on from there). */
export function terrainCovers(x: number, z: number): boolean {
  return (Math.abs(x) <= 120 && Math.abs(z) <= 120) || spurDistance(x, z) <= highlandReach + 16 || inDesertRect(x, z, -4) || inSavannaRect(x, z, -4) || inSteppe(x, z, -4) || inWoodsGap(x, z, -4) || inBasin(x, z, -12);
}
const rimForestFloor = new THREE.Color('#a7b88c'), rimClearing = new THREE.Color('#bdd995');
/** The land beyond the walls (see world-rim.ts) takes its look from the nearest edge of the world: its colours, its ground and how wooded it is. */
export const rimContext: RimContext = {
  inWorld, covered: terrainCovers, ground: groundHeight, clamp: (x, z) => clampToWorld(x, z, 1),
  surface(x, z) {
    const habitat = habitatAt(x, z), meadow = habitat === 'meadow';
    const color = rimForestFloor.clone().lerp(rimClearing, meadow ? 1 : 0);
    paintMountain(color, x, z); paintDesert(color, x, z); paintSavanna(color, x, z); paintLake(color, x, z);
    const plain = steppeAmount(x, z);
    color.lerp(steppeTone, plain * (0.55 + noise(x * 0.05, z * 0.05) * 0.25));
    // The same sand test as the terrain's: the dunes, and the savanna across its winding west border.
    const savannaWarp = x + Math.sin(z * 0.027 + 0.7) * 11 + Math.sin(z * 0.09 + 2) * 5 + Math.sin(z * 0.23) * 2;
    const veld = z >= savanna.z0 - 20 && z <= savanna.z1 + 20 ? THREE.MathUtils.smoothstep(savannaWarp, savanna.x0 - 14, savanna.x0 + 26) : 0;
    const sandy = Math.max(THREE.MathUtils.smoothstep(desertAmount(x, z), 0.1, 0.6), veld);
    const kind = sandy > 0.5 ? 3 : meadow && !onAlpine(x, z) ? 1 : 0;
    // Woods go on past wooded edges only: none beyond the dunes, the savanna, the steppe or a bare hill crown.
    const woods = { dense: 1, woodland: 0.9, sparse: 0.45, meadow: 0 }[habitat] * (1 - THREE.MathUtils.smoothstep(hillRock(x, z), 0.4, 0.8));
    return { color, kind, wooded: sandy > 0.3 || plain > 0.3 ? 0 : woods };
  },
  bounds: { x0: -worldLimit, x1: savanna.x1, z0: Math.min(basin.z0, steppe.z0, savanna.z0), z1: worldLimit },
};

export function createTerrainGeometry(): THREE.BufferGeometry {
    // The terrain covers the forest square and the disc round the mountain: one grid over their bounding box, with the cells outside both dropped.
    const terrainMinX = -120, terrainMaxX = Math.max(120, Math.ceil(mountain.x + highlandReach + 16), savanna.x1 + 16), terrainMinZ = Math.min(-120, Math.floor(mountain.z - highlandReach - 16)), terrainMaxZ = Math.max(120, savanna.z1 + 16);
    const terrainWidth = terrainMaxX - terrainMinX, terrainDepth = terrainMaxZ - terrainMinZ;
    const geometry = new THREE.PlaneGeometry(terrainWidth, terrainDepth, terrainWidth, terrainDepth);
    geometry.rotateX(-Math.PI / 2);
    geometry.translate((terrainMinX + terrainMaxX) / 2, 0, (terrainMinZ + terrainMaxZ) / 2);
    {
      // Texture coordinates stay world-based (one texture repeat per 240 m) however far the terrain reaches.
      const base = geometry.attributes.position, uvs = geometry.attributes.uv;
      for (let vertex = 0; vertex < base.count; vertex++) uvs.setXY(vertex, (base.getX(vertex) + 120) / 240, (120 - base.getZ(vertex)) / 240);
      const wanted: number[] = [], all = geometry.index!;
      for (let corner = 0; corner < all.count; corner += 3) {
        const a = all.getX(corner), b = all.getX(corner + 1), c = all.getX(corner + 2);
        const cx = (base.getX(a) + base.getX(b) + base.getX(c)) / 3, cz = (base.getZ(a) + base.getZ(b) + base.getZ(c)) / 3;
        if (terrainCovers(cx, cz)) wanted.push(a, b, c);
      }
      // Drop the vertices no kept triangle uses, so the dropped corners of the grid cost nothing.
      const remap = new Int32Array(base.count).fill(-1), keptPositions: number[] = [], keptUv: number[] = [], compact: number[] = [];
      for (const vertex of wanted) {
        if (remap[vertex] < 0) { remap[vertex] = keptPositions.length / 3; keptPositions.push(base.getX(vertex), base.getY(vertex), base.getZ(vertex)); keptUv.push(uvs.getX(vertex), uvs.getY(vertex)); }
        compact.push(remap[vertex]);
      }
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(keptPositions, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(keptUv, 2));
      geometry.deleteAttribute('normal');
      geometry.setIndex(compact);
    }
    const terrainPositions = Array.from(geometry.attributes.position.array);
    const terrainUv = Array.from(geometry.attributes.uv.array);
    const refinedIndices: number[] = [];
    const midpointCache = new Map<string, number>();
    const midpoint = (first: number, second: number): number => {
      const key = first < second ? `${first}:${second}` : `${second}:${first}`;
      const cached = midpointCache.get(key); if (cached !== undefined) return cached;
      const index = terrainPositions.length / 3;
      for (let axis = 0; axis < 3; axis++) terrainPositions.push((terrainPositions[first * 3 + axis] + terrainPositions[second * 3 + axis]) / 2);
      terrainUv.push((terrainUv[first * 2] + terrainUv[second * 2]) / 2, (terrainUv[first * 2 + 1] + terrainUv[second * 2 + 1]) / 2);
      midpointCache.set(key, index); return index;
    };
    const subdivide = (first: number, second: number, third: number, depth: number): void => {
      if (!depth) { refinedIndices.push(first, second, third); return; }
      const firstSecond = midpoint(first, second), secondThird = midpoint(second, third), thirdFirst = midpoint(third, first);
      subdivide(first, firstSecond, thirdFirst, depth - 1); subdivide(firstSecond, second, secondThird, depth - 1);
      subdivide(thirdFirst, secondThird, third, depth - 1); subdivide(firstSecond, secondThird, thirdFirst, depth - 1);
    };
    const coarseIndices = geometry.index!;
    const triangleDepth: number[] = [];
    const edgeKey = (first: number, second: number) => first < second ? `${first}:${second}` : `${second}:${first}`;
    const edgeDepths = new Map<string, Set<number>>();
    for (let index = 0; index < coarseIndices.count; index += 3) {
      const corners = [coarseIndices.getX(index), coarseIndices.getX(index + 1), coarseIndices.getX(index + 2)];
      const nearWater = corners.some(vertex => streamDistance(terrainPositions[vertex * 3], terrainPositions[vertex * 3 + 2]) < 2.4 || inBog(terrainPositions[vertex * 3], terrainPositions[vertex * 3 + 2], 2));
      const deepWater = corners.every(vertex => streamDistance(terrainPositions[vertex * 3], terrainPositions[vertex * 3 + 2]) < -0.8);
      const onMountainSide = corners.every(vertex => spurDistance(terrainPositions[vertex * 3], terrainPositions[vertex * 3 + 2]) < highlandReach + 18) && corners.some(vertex => Math.abs(terrainPositions[vertex * 3]) > 100 || Math.abs(terrainPositions[vertex * 3 + 2]) > 100 || mountainBlend(terrainPositions[vertex * 3], terrainPositions[vertex * 3 + 2]) > 0.5);
      const lakeCore = corners.every(vertex => shoreDistance(terrainPositions[vertex * 3], terrainPositions[vertex * 3 + 2]) < -6);
      const inBasinWater = nearWater && corners.every(vertex => terrainPositions[vertex * 3 + 2] < -112 && terrainPositions[vertex * 3] < 50);
      // Along the mountain trails the cells are halved too: on the steep flanks a whole-metre cell would cut the edge of a trail's bench
      // in a sawtooth and hide the trail under its corners.
      const nearMountainTrail = corners.some(vertex => mountainTerrain.trailDistance(terrainPositions[vertex * 3], terrainPositions[vertex * 3 + 2]) < 4.5);
      const depth = Math.max(lakeCore ? 0 : inBasinWater ? 1 : nearWater ? (onMountainSide ? 2 : deepWater ? 2 : 3) : 0, nearMountainTrail ? 1 : 0);
      triangleDepth.push(depth);
      for (let corner = 0; corner < 3; corner++) {
        const key = edgeKey(corners[corner], corners[(corner + 1) % 3]);
        (edgeDepths.get(key) ?? edgeDepths.set(key, new Set()).get(key)!).add(depth);
      }
    }
    // Edges shared by triangles of different detail would crack open (the finer side adds vertices at true ground height), so those edges are kept straight.
    const straightEdges: [number, number][] = [];
    for (const [key, depths] of edgeDepths) if (depths.size > 1) straightEdges.push(key.split(':').map(Number) as [number, number]);
    const coarseVertexCount = terrainPositions.length / 3;
    for (let index = 0; index < coarseIndices.count; index += 3) {
      subdivide(coarseIndices.getX(index), coarseIndices.getX(index + 1), coarseIndices.getX(index + 2), triangleDepth[index / 3]);
    }
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(terrainPositions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(terrainUv, 2));
    geometry.setIndex(refinedIndices);
    geometry.deleteAttribute('normal');
    const positions = geometry.attributes.position;
    const underwater: number[] = [], groundSand: number[] = [], colors: number[] = [], snow: number[] = [], sandMix: number[] = [], meadowMix: number[] = [], meadowBin: number[] = [], alpineBin: number[] = [];
    const forest = new THREE.Color('#a7b88c');
    const clearing = new THREE.Color('#bdd995');
    for (let index = 0; index < positions.count; index++) {
      const x = positions.getX(index), z = positions.getZ(index);
      positions.setY(index, groundHeight(x, z));
      // A submerged bed keeps the forest floor's tone and loses the meadow's bright turf, so the water over it is one colour from river to dam pool.
      const wet = THREE.MathUtils.smoothstep(waterDepth(x, z), 0, 0.12); underwater.push(wet);
      const color = forest.clone().lerp(clearing, habitatAt(x, z) === 'meadow' ? 1 - wet : 0);
      paintMountain(color, x, z);
      paintDesert(color, x, z);
      paintOasis(color, x, z);
      paintSavanna(color, x, z);
      paintLake(color, x, z);
      const mouth = riverMouthBed(x, z);
      if (mouth > 0) color.lerp(lakeWetSand, mouth * 0.8);
      color.lerp(steppeTone, steppeAmount(x, z) * (0.55 + noise(x * 0.05, z * 0.05) * 0.25));
      const peat = bogBlend(x, z);
      if (peat > 0) {
        // Dark wet peat between the mounds, bright sphagnum moss on them.
        const moss = Math.min(1, hummockHeight(x, z) / 0.22), mud = 1 - THREE.MathUtils.smoothstep(poolField(x, z), 0.8, 1.15);
        color.lerp(bogPeat.clone().lerp(bogMud, mud), peat * 0.8).lerp(bogMoss, moss * peat * 0.85);
      }
      colors.push(color.r, color.g, color.b); snow.push(snowAmount(x, z));
      // The beach and the grassy fringe are drawn as soft layers over the forest floor, so their edges fade instead of following the grid.
      const beach = x > 64 || z > -90 ? 0 : Math.max(THREE.MathUtils.smoothstep(beachAmount(x, z), 0.05, 0.6), riverMouthBed(x, z));
      const nearLake = !(x > 64 || z > -90);
      // The desert and the savanna fade in over the forest floor the same way, along their winding borders, never along the grid.
      const savannaWarp = x + Math.sin(z * 0.027 + 0.7) * 11 + Math.sin(z * 0.09 + 2) * 5 + Math.sin(z * 0.23) * 2;
      // 20 m past the north and south walls too: the terrain runs on a little beyond them, and there it must stay savanna, not forest floor.
      const veld = z >= savanna.z0 - 20 && z <= savanna.z1 + 20 ? THREE.MathUtils.smoothstep(savannaWarp, savanna.x0 - 14, savanna.x0 + 26) : 0;
      const dunes = THREE.MathUtils.smoothstep(desertAmount(x, z), 0.1, 0.6);
      groundSand.push(Math.max(dunes, veld)); sandMix.push(Math.max(beach, groundSand[groundSand.length - 1])); meadowMix.push(nearLake ? Math.max(beach, THREE.MathUtils.smoothstep(fringeAmount(x, z), 0.08, 0.6)) : 0);
      const alpine = onAlpine(x, z);
      meadowBin.push(!nearLake && !alpine && habitatAt(x, z) === 'meadow' ? 1 : 0); alpineBin.push(alpine ? 1 : 0);
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setAttribute('snow', new THREE.Float32BufferAttribute(snow, 1));
    const vertexAt = new Map<string, number>();
    for (let index = coarseVertexCount; index < positions.count; index++) vertexAt.set(`${positions.getX(index)},${positions.getZ(index)}`, index);
    const steps = 8;
    for (const [first, second] of straightEdges) {
      for (let step = 1; step < steps; step++) {
        const fraction = step / steps;
        const found = vertexAt.get(`${positions.getX(first) + (positions.getX(second) - positions.getX(first)) * fraction},${positions.getZ(first) + (positions.getZ(second) - positions.getZ(first)) * fraction}`);
        if (found !== undefined) positions.setY(found, positions.getY(first) + (positions.getY(second) - positions.getY(first)) * fraction);
      }
    }
    geometry.computeVertexNormals();
    const forestIndices: number[] = [], meadowIndices: number[] = [], alpineIndices: number[] = [], sandIndices: number[] = [], sandLayer: number[] = [], meadowLayer: number[] = [], alpineLayer: number[] = [];
    const original = geometry.index!;
    // Where one ground texture gives way to another the border follows the grid, so each is blurred over the mesh into a soft ramp and drawn as a fading layer.
    const soften = (field: number[], passes: number): Float32Array => {
      const count = field.length, degree = new Int32Array(count + 1);
      for (let corner = 0; corner < original.count; corner++) degree[original.getX(corner) + 1] += 2;
      for (let vertex = 0; vertex < count; vertex++) degree[vertex + 1] += degree[vertex];
      const fill = degree.slice(0, count), neighbours = new Int32Array(degree[count]);
      for (let corner = 0; corner < original.count; corner += 3) for (let k = 0; k < 3; k++) {
        const a = original.getX(corner + k), b = original.getX(corner + (k + 1) % 3), c = original.getX(corner + (k + 2) % 3);
        neighbours[fill[a]++] = b; neighbours[fill[a]++] = c;
      }
      let current = Float32Array.from(field), next = new Float32Array(count);
      for (let pass = 0; pass < passes; pass++) {
        for (let vertex = 0; vertex < count; vertex++) {
          let sum = current[vertex] * 2, weight = 2;
          for (let link = degree[vertex]; link < degree[vertex + 1]; link++) { sum += current[neighbours[link]]; weight++; }
          next[vertex] = sum / weight;
        }
        [current, next] = [next, current];
      }
      return current;
    };
    const ease = (value: number) => { const t = THREE.MathUtils.clamp(value, 0, 1); return t * t * (3 - 2 * t); };
    const meadowSoft = soften(meadowBin, 14).map((value, vertex) => Math.max(ease(value * 1.15) * (1 - underwater[vertex]), meadowMix[vertex]));
    const alpineSoft = soften(alpineBin, 14).map(value => ease(value * 1.15));
    for (let index = 0; index < original.count; index += 3) {
      const first = original.getX(index), second = original.getX(index + 1), third = original.getX(index + 2);
      const centerX = (positions.getX(first) + positions.getX(second) + positions.getX(third)) / 3;
      const centerZ = (positions.getZ(first) + positions.getZ(second) + positions.getZ(third)) / 3;
      if (sandMix[first] > 0 || sandMix[second] > 0 || sandMix[third] > 0) sandLayer.push(first, second, third);
      const lowest = (field: ArrayLike<number>) => Math.min(field[first], field[second], field[third]), highest = (field: ArrayLike<number>) => Math.max(field[first], field[second], field[third]);
      if (Math.min(groundSand[first], groundSand[second], groundSand[third]) > 0.995) { sandIndices.push(first, second, third); continue; }
      // A triangle wholly inside one ground is drawn plain; one on a border sits on the forest floor with the neighbouring grounds fading in over it.
      if (lowest(alpineSoft) > 0.995) { alpineIndices.push(first, second, third); continue; }
      const wholeMeadow = lowest(meadowSoft) > 0.995;
      (wholeMeadow ? meadowIndices : forestIndices).push(first, second, third);
      if (!wholeMeadow && highest(meadowSoft) > 0.005) meadowLayer.push(first, second, third);
      if (highest(alpineSoft) > 0.005) alpineLayer.push(first, second, third);
    }
    geometry.setIndex([...forestIndices, ...meadowIndices, ...alpineIndices, ...sandIndices]);
    geometry.clearGroups();
    geometry.addGroup(0, forestIndices.length, 0);
    geometry.addGroup(forestIndices.length, meadowIndices.length, 1);
    geometry.addGroup(forestIndices.length + meadowIndices.length, alpineIndices.length, 2);
    geometry.addGroup(forestIndices.length + meadowIndices.length + alpineIndices.length, sandIndices.length, 3);
    geometry.userData.lakeLayers = { sand: { indices: sandLayer, alpha: sandMix }, meadow: { indices: meadowLayer, alpha: Array.from(meadowSoft) }, alpine: { indices: alpineLayer, alpha: Array.from(alpineSoft) } };
  return geometry;
}

/** A charging wolf or bear gives up beyond this distance (m) or after this many seconds. */
const remoteChargeRelease = 18, remoteChargeLimit = 5, remoteLeapRange = 3.2, remoteLeapTime = 0.5;

/** Rise over one metre at a point (the larger of the east-west and north-south slopes). Woodland animals keep to ground below `steepLimit`, about 35 degrees. */
const steepLimit = 0.7;
/**
 * Boars keep to nearly level ground, about 11 degrees: their long, low body stands level, so on a steeper bank the downhill legs sink into it,
 * and their rooting needs the snout to meet the soil (see `snoutOnGround`), or no turned earth is left behind.
 */
const boarSteepLimit = 0.2, boarFootprint = 0.8;
const steepLimitFor = (kind?: AnimalKind): number => kind && isBoar(kind) ? boarSteepLimit : steepLimit;
function groundSteepness(x: number, z: number): number {
  return Math.max(Math.abs(groundHeight(x + 0.5, z) - groundHeight(x - 0.5, z)), Math.abs(groundHeight(x, z + 0.5) - groundHeight(x, z - 0.5)));
}
/** Steepest ground under a body about `radius` metres across: its centre and four points round it. */
function footprintSteepness(x: number, z: number, radius: number): number {
  return Math.max(groundSteepness(x, z), groundSteepness(x + radius, z), groundSteepness(x - radius, z), groundSteepness(x, z + radius), groundSteepness(x, z - radius));
}

/** Everything a lazily built biome put into the world: what to take out again when it is released. */
interface BiomeContent {
  roots: THREE.Object3D[]; colliders: RAPIER.Collider[]; labels: LabelSpot[]; animals: AnimalInstance[];
  droppings: ForestWorld['droppings']; tracks: ForestWorld['trackTrails'];
}

/** A far region that is built when the walker comes near and taken down again when they leave (see `manageBiomes`). */
interface Biome {
  name: string;
  /** Metres from its edge at which it starts loading, and past which it is taken down; the gap keeps it from flickering at the border. */
  loadRange: number; keepRange: number;
  distance: (position: THREE.Vector3) => number;
  load: (loader: GLTFLoader) => Promise<void>;
  unload: () => void;
  build: () => void;
  clear: () => void;
  /** The animals it holds, by kind, for the tally while it is not built. */
  census: () => [string, number][];
  content: BiomeContent | null;
  loading: boolean;
  retryAt: number;
  /** The animals the walker had found when it was taken down, in spawn order: they stay in the tally and are handed on to the animals of the next build. */
  found: (AnimalInstance | undefined)[];
}

const rectDistance = (position: THREE.Vector3, rect: { x0: number; x1: number; z0: number; z1: number }): number =>
  Math.hypot(Math.max(rect.x0 - position.x, 0, position.x - rect.x1), Math.max(rect.z0 - position.z, 0, position.z - rect.z1));

export class ForestWorld {
  readonly scene = new THREE.Scene();
  readonly physics = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  readonly obstacles: THREE.Object3D[] = [];
  readonly animals: THREE.Group[] = [];
  readonly wildlife: AnimalInstance[] = [];
  /** Set by the mushroom collection: lets deer and elk find and nibble boletes and fly agarics. */
  mushroomHost: MushroomHost | null = null;
  private readonly mushroomClaims = new Map<number, AnimalInstance>();
  private readonly digDebris = new DigDebris(groundHeight);
  readonly discoveries = new AnimalDiscoveries();
  /** Low outer-branch perches, near enough to eye level that a walker can see the bird. */
  readonly birdPerches: { trunk: THREE.Vector3; position: THREE.Vector3 }[] = [];
  readonly perches: { trunk: THREE.Vector3; position: THREE.Vector3; climb?: { surface: TreeClimbSurface; route: BarkRoute; matrix: THREE.Matrix4; inverse: THREE.Matrix4 } }[] = [];
  encounter: RemoteAnimalKind | 'adder' | 'snow-leopard' | 'scorpion' | 'tarantula' | 'savanna' | null = null;
  /** Which animal ended the walk when that is a snake or scorpion (for the message). */
  encounterKind: AnimalKind | null = null;
  disturbances = 0;
  readonly forester = new Forester();
  readonly foresterMesh = createForesterMesh();
  foresterSpeaking = false;
  /** Loudness of the playing recording (0..1) for lip sync; undefined means imitate syllables. */
  foresterMouth: number | undefined;
  private foresterFocus = new THREE.Vector3();
  private foresterYaw = Number.NaN;
  readonly bushes: Bush[] = [];
  /** Plants and droppings that can be named by looking at them (not the picked ones: mushrooms and berries). */
  readonly labels = new LabelIndex();
  /** Every dropping laid in the world, for the droppings map. */
  readonly droppings: { kind: AnimalKind | 'eagle'; x: number; z: number; text: LabelText }[] = [];
  /** Every trail of footprints in the world, for the tracks map. */
  readonly trackTrails: { kind: AnimalKind; x: number; z: number; substrate: Substrate; text: LabelText }[] = [];
  private readonly fernSpots: { x: number; z: number; scale: number }[] = [];
  private desertSites: DesertSite[] = [];
  acorns!: AcornField;
  berries!: BerryField;
  onAmbience?: (regions: Regions, seconds: number) => void;
  onAnimalCall?: (kind: AnimalKind, distance: number, repeats?: number, volume?: number) => void;
  private grass: THREE.InstancedMesh | undefined;
  /** The grass tufts as first planted, so they can be put back before a new round clears the ground around its mushrooms again. */
  private grassBase: Float32Array | undefined;
  private plainGrass: THREE.InstancedMesh | undefined;
  private plainGrassFull = 0;
  private bushLayer: BushLayer | undefined;
  private readonly occupiedBushes = new Set<Bush>();
  private sun: THREE.DirectionalLight;
  /** The sky and the land beyond the rim out to the horizon, drawn before the world (see world-backdrop.ts). */
  readonly backdrop: WorldBackdrop;
  private elapsed = 0;
  private readonly idleRandom = randomGenerator(4099);
  /** Every tree, adults first then young ones: parallel arrays indexed by tree. */
  private readonly treePositions: THREE.Vector3[] = [];
  private readonly treeMatrices: THREE.Matrix4[] = [];
  /** Trees swapped for a hand-built model (the eyrie tree): skipped when the instanced forest is drawn. */
  private readonly replacedTrees = new Set<number>();
  private readonly treeRadii: number[] = [];
  private readonly treeModels: TreeModel[] = [];
  private adultTreeCount = 0;
  private readonly treeGroups: { meshes: THREE.InstancedMesh[]; indices: number[] }[] = [];
  /** Stand-ins for trees past the detailed range, and the woods beyond the walls. */
  private farWoods?: FarWoods;
  private lastCull = -1;
  private lowQuality = false;
  /** Where the walker's camera points, with pitch; the hornets raid when it rests on the bees' hollow. */
  readonly lookDirection = new THREE.Vector3(0, 0, -1);
  private readonly lastViewPosition = new THREE.Vector3(0, 0, 26);
  private runSeed = Math.floor(Math.random() * 2147483647);
  private streamTexture: THREE.CanvasTexture | null = null;
  /** Viewing platforms on the mountain, for the map. */
  readonly lookouts: { name: string; x: number; z: number; summit: boolean }[] = [];
  /** Where the overhangs' rock stands at walking height, so the mountain's animals step round it. */
  private readonly overhangGround = new OverhangGround();
  private pondTexture: THREE.CanvasTexture | null = null;
  fish: FishLife | null = null;
  turtles: TurtleLife | null = null;
  snakes: SnakeLife | null = null;
  /** Two eagles that hunt rats, frogs and snakes near the walker and feed them to four eaglets in a big nest. */
  eagles: EagleLife | null = null;
  /** Timber lookout tower beside the eyrie, and its climbable ladders. */
  tower: Tower | null = null;
  get ladders(): Ladder[] { return this.tower ? [this.tower.ladder] : []; }
  /** Horizontal direction the walker faces, so the eagles hunt where it can be watched. */
  readonly viewDirection = new THREE.Vector3(0, 0, -1);
  private ratTemplate: { source: THREE.Group; chin: ReturnType<typeof splitRatChin> } | null = null;
  onEagleSound?: (sound: EagleSound, distance: number, volume?: number) => void;
  frogs: FrogLife | null = null;
  mountainFrogs: FrogLife | null = null;
  /** Argali herd and lynxes of the mountain's rock and snow. */
  highland: HighlandLife | null = null;
  onHighlandSound?: (sound: HighlandSound, distance: number, pitch?: number) => void;
  private readonly highlandHooks = {
    advance: (animal: AnimalInstance, distance: number, delta: number) => advanceAnimalWarning(animal, distance, delta),
    cry: (animal: AnimalInstance, distance: number, first: boolean) => {
      if (first) this.disturbances++;
      this.onHighlandSound?.(animal.kind === 'argali' || animal.kind === 'argali-lamb' ? 'argali-bleat' : animal.kind === 'snow-leopard' ? 'snow-leopard-growl' : 'lynx-hiss', distance, animal.kind === 'argali-lamb' ? 1.55 : animal.kind === 'lynx-kitten' ? 1.5 : 1);
    },
    flee: (animal: AnimalInstance) => { this.discoveries.discover(animal); },
    caught: () => { this.encounter ??= 'snow-leopard'; },
  };
  mountainSnakes: SnakeLife | null = null;
  /** Herons, swans, ducks, otters, grouse, an osprey and a kingfisher round the lake, with its own frogs and snakes. */
  lakeside: LakesideLife | null = null;
  lakeFrogs: FrogLife | null = null;
  /** Foxes and wolves that hunt hares, now and then within sight of the walker. */
  private hunts: HuntDirector | null = null;
  /** Dragonflies, butterflies, beetles, ladybirds and other small insects of the meadows, the water's edge and the forest floor. */
  insects: InsectLife | null = null;
  lakeSnakes: SnakeLife | null = null;
  /** Noble crayfish in the stony cove on the lake's north-west shore, and the silt their tail-flips stir up. */
  crayfish: CrayfishLife | null = null;
  private cove: CovePlan | undefined;
  private readonly lakeSilt = { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 1, 0)) };
  private readonly coveClear = { value: new THREE.Vector4(0, 0, 1, 0) };
  private readonly lakesideHooks = {
    advance: (animal: AnimalInstance, distance: number, delta: number) => advanceAnimalWarning(animal, distance, delta),
    cry: (animal: AnimalInstance, distance: number, first: boolean) => { if (first) this.disturbances++; this.onAnimalCall?.(animal.kind, distance, 1); },
    flee: (animal: AnimalInstance) => { this.discoveries.discover(animal); },
    splash: (x: number, y: number, z: number, strength: number) => { this.onFishSplash?.(x, y, z, strength); this.lakeFish?.ripple(x, z, Math.max(0.3, strength * 1.5)); },
    ripple: (x: number, z: number, size: number) => this.lakeFish?.ripple(x, z, size),
  };
  /**
   * A ring on whichever water is at x, z: each water body draws the rings of its own fish system (the lake, the mountain brooks, and the river,
   * pond and bog pools sharing one), so an animal's ring has to go to the system of the water it is in, or it never shows.
   */
  private readonly rippleAt = (x: number, z: number, size: number): void => {
    if (shoreDistance(x, z) < 1) { this.lakeFish?.ripple(x, z, size); return; }
    const inRiver = Math.abs(z) <= streamExtent && Math.abs(x - streamCenter(z)) < riverHalfWidth(z, Math.sign(x - streamCenter(z)) || 1) + 0.5;
    if (!inRiver && pondField(x, z) >= 1 && mountainTerrain.waterSurface(x, z) !== undefined) { this.brookFish?.ripple(x, z, size); return; }
    this.fish?.ripple(x, z, size);
  };
  /** Saiga herd, ground squirrels and bustards of the northern steppe. */
  steppeLife: SteppeLife | null = null;
  /** Camels, scorpions, ground squirrels, monitors, tarantulas and beetles of the desert, and its snakes. */
  desertLife: DesertLife | null = null;
  tumbleweeds: Tumbleweeds | null = null;
  desertSnakes: SnakeLife | null = null;
  savannaSnakes: SnakeLife | null = null;
  vultures: VultureSoar | null = null;
  onDesertSound?: (sound: DesertSound, distance: number, pitch?: number, volume?: number) => void;
  private readonly desertHooks: DesertHooks = {
    advance: (animal, distance, delta) => advanceAnimalWarning(animal, distance, delta),
    cry: (_animal, _distance, first) => { if (first) this.disturbances++; },
    sound: (sound, distance, pitch, volume) => this.onDesertSound?.(sound, distance, pitch, volume),
    discover: animal => { this.discoveries.discover(animal); },
    stung: kind => { this.encounter ??= kind === 'tarantula' ? 'tarantula' : 'scorpion'; this.encounterKind = kind; },
    drink: (x, surface, z, strength, snort) => {
      // Drops fly up from the lips; in the pond the surface rings too, and a snort throws the water further and sends a wider ring.
      this.droplets?.emit(x, surface + 0.03, z, surface, snort ? 26 : 7, snort ? 1.9 : 1.1, snort ? 1.4 : 0.7);
      if (surface === oasisSurface()) this.fish?.ripple(x, z, snort ? 0.5 : 0.22 + strength * 0.2);
    },
  };
  private droplets: Droplets | null = null;
  bogFrogs: FrogLife | null = null;
  bogSnakes: SnakeLife | null = null;
  private bogFlora: BogFlora | undefined;
  beavers: BeaverLife | null = null;
  private riverGeometry: THREE.BufferGeometry | undefined;
  /** Footprints of the plank bridges, so nothing else (washed-up branches, stones) is left lying through a deck. */
  private readonly bridgeSpans: { x: number; z: number; yaw: number; length: number }[] = [];
  private onBridge(x: number, z: number, margin: number, sideMargin = margin): boolean {
    return this.bridgeSpans.some(span => { const dx = x - span.x, dz = z - span.z, along = dx * Math.sin(span.yaw) + dz * Math.cos(span.yaw), across = dx * Math.cos(span.yaw) - dz * Math.sin(span.yaw); return Math.abs(along) < span.length / 2 + margin && Math.abs(across) < 0.68 + sideMargin; });
  }
  /** Frogs croak at their own pace and go off loudly when the walker draws near; being startled costs the walker nothing with the forester. */
  private readonly frogHooks: FrogHooks = {
    cry: (animal, distance, loud) => this.onAnimalCall?.('frog', distance, 1, loud ? frogLoudness : 1),
    flee: animal => { this.discoveries.discover(animal); },
  };
  private readonly turtleHooks: TurtleHooks = {
    advance: (animal, distance, delta) => advanceAnimalWarning(animal, distance, delta),
    cry: (animal, distance, first) => { if (first) this.disturbances++; this.onAnimalCall?.(animal.kind, distance, 1); },
    flee: animal => { this.discoveries.discover(animal); },
  };
  private brookFish: FishLife | undefined;
  private lakeFish: FishLife | undefined;
  /** The pier, rowing boat and fishing rod on the lake. */
  lake!: LakeActivity;
  private readonly lakeRipple = { value: Array.from({ length: 48 }, () => new THREE.Vector4(0, 0, -1, 1)) };
  private waterSpray: WaterSpray | undefined;
  private waterTimer = 0;
  /** Called about ten times a second with how loud the river, brooks and each waterfall should be. */
  onWater?: (levels: WaterLevels) => void;
  private readonly brookRipple = { value: Array.from({ length: 48 }, () => new THREE.Vector4(0, 0, -1, 1)) };
  private readonly rippleUniform = { value: Array.from({ length: 48 }, () => new THREE.Vector4(0, 0, -1, 1)) };
  onFishSplash?: (x: number, y: number, z: number, strength: number) => void;
  private readonly waterTime = { value: 0 };

  constructor() {
    // No background: the backdrop's sky (world-backdrop.ts) is drawn first, and a background would clear it away.
    this.scene.background = null;
    this.scene.add(this.digDebris.group);
    this.scene.fog = new THREE.FogExp2('#c7d9d6', 0.009);
    this.scene.add(new THREE.HemisphereLight('#e4f2fa', '#63744a', 2.4));
    this.sun = new THREE.DirectionalLight('#fff2d2', 3.2);
    this.sun.position.set(-18, 32, 16);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -23, right: 23, top: 23, bottom: -23, near: 0.5, far: 85 });
    this.sun.shadow.bias = -0.00015;
    this.sun.shadow.normalBias = 0.04;
    this.sun.shadow.radius = 2;
    this.scene.add(this.sun, this.sun.target);
    this.backdrop = new WorldBackdrop({ sun: this.sun, fog: this.scene.fog as THREE.FogExp2 }, '#c7d9d6', '#a9c5d3');
    this.foresterMesh.visible = false;
    this.scene.add(this.foresterMesh);
  }

  async initialize(onProgress: (fraction: number) => void): Promise<ForestAssets> {
    const manager = new THREE.LoadingManager();
    manager.onProgress = (_url, loaded, total) => onProgress(loaded / total);
    const loader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);
    const textures = new THREE.TextureLoader(manager);
    this.assetLoader = loader;
    await loadHareRig(loader);
    await loadWildlifeModels(loader, hareRigLoaded() ? ['hare'] : []);
    await loadBirdModels(loader);
    await loadSquirrelRig(loader);
    if (!squirrelRigLoaded()) await loadSquirrelModel(loader);
    await loadFrogModel(loader);
    await loadCrayfishModel(loader);
    await loadCarcassModel(loader);
    const [treeModels, fern, glove, handModel, basket, rodent, foresterModel, floor, floorNormal, mud, mudNormal, ...shrubs] = await Promise.all([
      loadTreeModels(loader),
      loader.loadAsync('/assets/fern_02/model.glb'),
      loader.loadAsync('/assets/garden_gloves_01/model.glb'),
      loader.loadAsync('/assets/hand/hand.glb'),
      loader.loadAsync('/assets/wicker_basket_01/model.glb'),
      loader.loadAsync('/assets/street_rat/model.glb'),
      loader.loadAsync(FORESTER_MODEL_URL),
      textures.loadAsync('/assets/forest_floor/Diffuse.jpg'),
      textures.loadAsync('/assets/forest_floor/nor_gl.jpg'),
      textures.loadAsync('/assets/brown_mud_leaves_01/Diffuse.jpg'),
      textures.loadAsync('/assets/brown_mud_leaves_01/nor_gl.jpg'),
      ...bushKinds.map(kind => loader.loadAsync(`/assets/${bushSpecies[kind].asset}/model.glb`)),
    ]);
    floor.colorSpace = mud.colorSpace = THREE.SRGBColorSpace;
    for (const map of [floor, floorNormal, mud, mudNormal]) {
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.anisotropy = 4;
    }
    floor.repeat.set(84, 84);
    floorNormal.repeat.set(84, 84);
    mud.repeat.set(1.5, 120);
    mudNormal.repeat.set(1.5, 120);
    this.buildTerrain(floor, floorNormal);
    this.buildWaterCrossings();
    this.buildPath(mud, mudNormal);
    this.buildPath(mud, mudNormal, lakePath);
    this.buildMountain(mud, mudNormal);
    this.buildCrags();
    this.buildStream();
    this.buildBrooks();
    this.buildVegetation(treeModels, fern.scene);
    this.buildDeadwood();
    this.buildBushes(Object.fromEntries(bushKinds.map((kind, index) => [kind, bushModel(shrubs[index].scene)])) as Record<BushKind, BushModel>);
    attachForesterModel(this.foresterMesh, foresterModel);
    this.buildAcorns();
    this.buildBog();
    this.buildBerries();
    this.buildWildlife(rodent.scene);
    this.buildFish();
    this.buildLake();
    this.buildBeavers();
    this.buildEagles();
    this.buildLabels();
    return { glove: glove.scene, hand: handModel.scene, basket: basket.scene };
  }

  private buildTerrain(map: THREE.Texture, normalMap: THREE.Texture): void {
    const geometry = createTerrainGeometry();
    const positions = geometry.attributes.position;
    const terrain = new THREE.Mesh(geometry, [
      new THREE.MeshStandardMaterial({ map, normalMap, normalScale: new THREE.Vector2(0.7, 0.7), vertexColors: true, roughness: 1 }),
      new THREE.MeshStandardMaterial({ map: createMeadowTexture(), vertexColors: true, roughness: 1 }),
      snowyRock(new THREE.MeshStandardMaterial({ map: createAlpineTexture(), vertexColors: true, roughness: 0.92 })),
      windblownSand(new THREE.MeshStandardMaterial({ map: createSandTexture(), vertexColors: true, roughness: 1 })),
    ]);
    terrain.receiveShadow = true;
    this.scene.add(terrain);
    // The land beyond the walls: the same grounds carried on into a low wooded ridge, so the world's edge never shows its cut-off side.
    const rim = new THREE.Mesh(createRimGeometry(rimContext), terrain.material);
    rim.receiveShadow = true; rim.name = 'Rim'; this.scene.add(rim);
    this.backdrop.build(rimContext, terrain.material as THREE.MeshStandardMaterial[]);
    // Beach sand and the grassy fringe of the lake, laid over the forest floor with per-vertex opacity so their edges blend softly.
    const layers = geometry.userData.lakeLayers as Record<'sand' | 'meadow' | 'alpine', { indices: number[]; alpha: number[] }>;
    const baseColor = geometry.attributes.color;
    const materials = terrain.material as THREE.MeshStandardMaterial[];
    for (const [name, texture, order] of [['meadow', materials[1].map!, -3], ['alpine', materials[2].map!, -2], ['sand', materials[3].map!, -1]] as const) {
      const layer = layers[name]; if (!layer.indices.length) continue;
      const soft = new THREE.BufferGeometry();
      soft.setAttribute('position', geometry.attributes.position); soft.setAttribute('normal', geometry.attributes.normal); soft.setAttribute('uv', geometry.attributes.uv); soft.setAttribute('snow', geometry.attributes.snow);
      const tint = new Float32Array(baseColor.count * 4);
      for (let vertex = 0; vertex < baseColor.count; vertex++) { tint[vertex * 4] = baseColor.getX(vertex); tint[vertex * 4 + 1] = baseColor.getY(vertex); tint[vertex * 4 + 2] = baseColor.getZ(vertex); tint[vertex * 4 + 3] = layer.alpha[vertex]; }
      soft.setAttribute('color', new THREE.BufferAttribute(tint, 4)); soft.setIndex(layer.indices);
      const layerMaterial = new THREE.MeshStandardMaterial({ map: texture, vertexColors: true, transparent: true, depthWrite: false, roughness: name === 'alpine' ? 0.92 : 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const mesh = new THREE.Mesh(soft, name === 'alpine' ? snowyRock(layerMaterial) : name === 'sand' ? windblownSand(layerMaterial) : layerMaterial);
      mesh.receiveShadow = true; mesh.renderOrder = order; mesh.name = `Ground ${name} layer`; this.scene.add(mesh);
    }
    this.buildBogGround(geometry);
    this.physics.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(positions.array), new Uint32Array(geometry.index!.array)).setFriction(0.9));
    // Walls round the forest square, left open on the north-east where the ground runs on to the mountain's disc and on the east where it runs on to the desert; the player is kept inside the world as a whole by clampToWorld.
    const northGap = mountain.x - Math.sqrt(highlandReach ** 2 - (mountain.z + 108) ** 2) - 4, eastEdge = savanna.x1 + 2, desertEdge = desert.x1 + 2, veldSouth = savanna.z1 + 2;
    // The lake basin opens the forest square's north wall: its own walls run along the basin's west, north and (beyond the mountain's foot) east edges.
    for (const boundary of [{ x: -110, z: -107, width: 1, depth: 217 }, { x: -30, z: -328, width: 80, depth: 1 }, { x: (desertEdge - 110) / 2, z: 110, width: (desertEdge + 110) / 2, depth: 1 }, { x: (desertEdge + eastEdge) / 2, z: veldSouth, width: (eastEdge - desertEdge) / 2, depth: 1 },
      { x: eastEdge, z: (savanna.z0 + veldSouth) / 2, width: 1, depth: (veldSouth - savanna.z0) / 2 + 2 }, { x: (savanna.x0 + eastEdge) / 2, z: savanna.z0 - 2, width: (eastEdge - savanna.x0) / 2, depth: 1 }]) {
      this.physics.createCollider(RAPIER.ColliderDesc.cuboid(boundary.width, 20, boundary.depth).setTranslation(boundary.x, 0, boundary.z));
    }
  }

  /**
   * The bog's own floor, laid over the forest floor like the lake's layers: peat and sphagnum in place of the forest's carpet of fallen leaves,
   * with only a few leaves of its own. It fades out over the bog's rim; under it, near the pools, the peat darkens, and on the hummocks it greens.
   */
  private buildBogGround(geometry: THREE.BufferGeometry): void {
    const texture = bogGroundTexture();
    if (!texture) return;
    const positions = geometry.attributes.position, index = geometry.index!, count = positions.count;
    const alpha = new Float32Array(count), tint = new Float32Array(count * 4), uv = new Float32Array(count * 2), indices: number[] = [];
    const near = (vertex: number) => Math.abs(positions.getX(vertex) - bog.x) < bog.rx * 1.6 && Math.abs(positions.getZ(vertex) - bog.z) < bog.rz * 1.6;
    const wet = new THREE.Color('#6f6a58'), mossy = new THREE.Color('#e6f0c0'), plain = new THREE.Color('#f2ecd8'), peaty = new THREE.Color('#cdb894'), shade = new THREE.Color();
    // The tile is turned off the grid and stretched a little, and broad patches of greener moss and browner peat are laid over it, so it never reads as a repeat.
    const turn = 0.37, cos = Math.cos(turn), sin = Math.sin(turn);
    for (let vertex = 0; vertex < count; vertex++) {
      if (!near(vertex)) continue;
      const x = positions.getX(vertex), z = positions.getZ(vertex);
      alpha[vertex] = 1 - THREE.MathUtils.smoothstep(bogField(x, z), 0.95, 1.45);
      const patch = noise(x * 0.21 + 11, z * 0.21 - 4);
      shade.copy(plain).lerp(patch > 0 ? mossy : peaty, Math.min(1, Math.abs(patch) * 1.4))
        .lerp(wet, 1 - THREE.MathUtils.smoothstep(poolField(x, z), 0.8, 1.25)).lerp(mossy, Math.min(1, hummockHeight(x, z) / 0.25));
      tint.set([shade.r, shade.g, shade.b, alpha[vertex]], vertex * 4);
      // Its own scale, about 3.5 m to a tile, whatever the forest floor's is.
      uv[vertex * 2] = (x * cos - z * sin) / 3.6; uv[vertex * 2 + 1] = (x * sin + z * cos) / 3.3;
    }
    for (let corner = 0; corner < index.count; corner += 3) {
      const a = index.getX(corner), b = index.getX(corner + 1), c = index.getX(corner + 2);
      if (alpha[a] > 0.003 || alpha[b] > 0.003 || alpha[c] > 0.003) indices.push(a, b, c);
    }
    if (!indices.length) return;
    const layer = new THREE.BufferGeometry();
    layer.setAttribute('position', positions); layer.setAttribute('normal', geometry.attributes.normal);
    layer.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); layer.setAttribute('color', new THREE.BufferAttribute(tint, 4)); layer.setIndex(indices);
    const material = new THREE.MeshStandardMaterial({ map: texture, vertexColors: true, transparent: true, depthWrite: false, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const mesh = new THREE.Mesh(layer, material);
    mesh.receiveShadow = true; mesh.renderOrder = -1; mesh.name = 'Ground bog layer';
    this.scene.add(mesh);
  }

  /** Compact plank bridges wherever a trail wades through the river, a brook or a pond: just long enough to step across, with the water running under the deck. */
  private buildWaterCrossings(): void {
    const densify = (base: { x: number; z: number }[]) => {
      const dense: { x: number; z: number }[] = [];
      for (let index = 0; index < base.length - 1; index++) { const a = base[index], b = base[index + 1], steps = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / 0.25)); for (let step = 0; step < steps; step++) dense.push({ x: a.x + (b.x - a.x) * step / steps, z: a.z + (b.z - a.z) * step / steps }); }
      dense.push(base[base.length - 1]); return dense;
    };
    const wet = (point: { x: number; z: number }) => waterSurface(point.x, point.z) !== undefined;
    const spots: { x: number; z: number }[] = [];
    const routes = [trail.getPoints(2400), lakePath.getPoints(1200), ...mountainTerrain.trails.map(route => route.samples)] as { x: number; z: number }[][];
    for (const route of routes) {
      const points = densify(route), runs: [number, number][] = [];
      points.forEach((point, index) => {
        if (!wet(point)) return;
        const last = runs[runs.length - 1];
        if (last && index - last[1] < 10) last[1] = index; else runs.push([index, index]);
      });
      for (const [firstWet, lastWet] of runs) {
        if (lastWet - firstWet < 2) continue;
        // Two metres of dry bank at each end, no more.
        const from = Math.max(0, firstWet - 5), to = Math.min(points.length - 1, lastWet + 5), first = points[from], last = points[to];
        const span = Math.hypot(last.x - first.x, last.z - first.z), length = Math.max(3.2, span), yaw = Math.atan2(last.x - first.x, last.z - first.z);
        const centre = { x: (first.x + last.x) / 2, z: (first.z + last.z) / 2 };
        if (spots.some(spot => Math.hypot(spot.x - centre.x, spot.z - centre.z) < 3)) continue;
        spots.push(centre); this.bridgeSpans.push({ x: centre.x, z: centre.z, yaw, length });
        const sx = Math.sin(yaw), sz = Math.cos(yaw);
        const hEnd = groundHeight(centre.x + sx * length / 2, centre.z + sz * length / 2), hStart = groundHeight(centre.x - sx * length / 2, centre.z - sz * length / 2);
        // The deck stands just clear above the highest water under it (allowing for the beavers' pool at its fullest), at both ends.
        let surface = -Infinity;
        for (let along = -length / 2; along <= length / 2; along += 0.25) { const height = waterSurface(centre.x + sx * along, centre.z + sz * along); if (height !== undefined) surface = Math.max(surface, Math.min(height, groundHeight(centre.x + sx * along, centre.z + sz * along) + 0.12)); }
        // The drawn brook ribbon is wider than the channel and, on a steep run, higher than the ground clamp above allows: clear the real ribbon of every brook sample near the deck.
        for (const brook of mountainTerrain.streams) for (const sample of brook.samples) {
          const dx = sample.x - centre.x, dz = sample.z - centre.z, along = dx * sx + dz * sz, across = dx * sz - dz * sx;
          if (Math.abs(along) < length / 2 + sample.half + 0.8 && Math.abs(across) < 0.68 + sample.half + 0.8) surface = Math.max(surface, sample.surface + 0.12);
        }
        const pitch = THREE.MathUtils.clamp(Math.atan2(hEnd - hStart, length), -0.25, 0.25), tilt = Math.abs(Math.sin(pitch)) * length / 2;
        const level = Math.max((hEnd + hStart) / 2 + 0.1, surface + 0.2 + Math.max(0, poolRise(1) - poolRise()) + tilt);
        const bridge = createBridge({ x: centre.x, z: centre.z, yaw, level, length, width: 1.35, pitch, groundAt: groundHeight });
        this.scene.add(bridge.group);
        for (const box of bridge.colliders) this.physics.createCollider(RAPIER.ColliderDesc.cuboid(box.half.x, box.half.y, box.half.z).setTranslation(box.position.x, box.position.y, box.position.z).setRotation({ x: box.quaternion.x, y: box.quaternion.y, z: box.quaternion.z, w: box.quaternion.w }));
      }
    }
  }

  private buildPath(map: THREE.Texture, normalMap: THREE.Texture, curve: THREE.Curve<THREE.Vector3> = trail): void {
    const positions: number[] = [], uv: number[] = [], indices: number[] = [], colors: number[] = [];
    const across = [-1.22, -1, -0.78, 0.78, 1, 1.22];
    // No trail under a bridge or in the water: those quads are left out.
    const covered: boolean[] = [];
    for (let index = 0; index <= 800; index++) { const centre = curve.getPoint(index / 800); covered.push(waterSurface(centre.x, centre.z) !== undefined || this.onBridge(centre.x, centre.z, 0.3, 1.2)); }
    for (let index = 0; index <= 800; index++) {
      const fraction = index / 800;
      const point = curve.getPoint(fraction);
      const tangent = curve.getTangent(fraction);
      const normal = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
      for (const side of across) {
        const width = pathHalfWidth(fraction, Math.sign(side));
        const x = point.x + normal.x * side * width;
        const z = point.z + normal.z * side * width;
        positions.push(x, groundHeight(x, z) + 0.017, z);
        uv.push((side / 1.22 + 1) / 2, fraction);
        // On the way down to the lake the trodden strip thins out and is lost in the sand, and does not come back on the beach.
        const sandy = curve === trail ? 0 : THREE.MathUtils.smoothstep(beachAmount(x, z), 0.05, 0.6);
        colors.push(1, 1, 1, (Math.abs(side) > 1.2 ? 0 : Math.abs(side) > 0.9 ? 0.55 : 1) * (1 - sandy));
      }
      if (index < 800 && !covered[index] && !covered[index + 1]) {
        for (let lane = 0; lane < across.length - 1; lane++) {
          const base = index * across.length + lane;
          indices.push(base, base + across.length, base + 1, base + 1, base + across.length, base + across.length + 1);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const path = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map, normalMap, color: '#d4c8b2', roughness: 1, side: THREE.DoubleSide, vertexColors: true, transparent: true, depthWrite: false }));
    path.receiveShadow = true;
    this.scene.add(path);
  }

  /** The mountain's trails, brooks, plank bridges, lookouts and boulders. */
  private buildMountain(map: THREE.Texture, normalMap: THREE.Texture): void {
    const mainLength = trail.getLength(), across = [-1.22, -1, -0.78, 0.78, 1, 1.22];
    for (const route of mountainTerrain.trails) {
      const rows = trailRibbonRows(route.samples, route.closed, route.halfWidth, across), last = rows.length - 1;
      const positions: number[] = [], uv: number[] = [], colors: number[] = [], indices: number[] = [];
      let travelled = 0;
      for (let index = 0; index <= last; index++) {
        const { centre: point, verge } = rows[index];
        if (index > 0) travelled += Math.hypot(point.x - rows[index - 1].centre.x, point.z - rows[index - 1].centre.z);
        const centre = groundHeight(point.x, point.z);
        across.forEach((side, lane) => {
          const { x, z } = verge[lane];
          // On a steep face the verge of the ribbon would climb or drop the wall beside the ledge: it stays within a hand of the ledge's own height.
          const ground = groundHeight(x, z);
          positions.push(x, Math.min(centre + 0.25, Math.max(centre - 0.25, ground)) + 0.09, z);
          uv.push((side / 1.22 + 1) / 2, travelled / mainLength);
          // Where the ledge is narrower than the ribbon, the verge is off the ground: sunk in the wall above, it would cut a sawtooth line into
          // the rock, and over the drop below it would hang in the air, its dark underside showing. There the ribbon fades out instead.
          const onGround = 1 - THREE.MathUtils.smoothstep(Math.abs(ground - centre), 0.15, 0.45);
          colors.push(1, 1, 1, (Math.abs(side) > 1.2 ? 0 : Math.abs(side) > 0.9 ? 0.55 : 1) * onGround);
        });
        if (index < last) {
          // Where a brook crosses, the bridge stands in for the trail.
          const over = [point, rows[index + 1].centre].some(item => waterSurface(item.x, item.z) !== undefined || this.onBridge(item.x, item.z, 0.3, 1.2));
          if (over) continue;
          for (let lane = 0; lane < across.length - 1; lane++) {
            const base = index * across.length + lane;
            indices.push(base, base + across.length, base + 1, base + 1, base + across.length, base + across.length + 1);
          }
        }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
      geometry.setIndex(indices); geometry.computeVertexNormals();
      const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map, normalMap, color: route.snow ? '#e4ebf0' : '#cfc3ad', roughness: 1, side: THREE.DoubleSide, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
      mesh.receiveShadow = true; mesh.name = route.name; this.scene.add(mesh);
    }

    // Trailhead signposts where the two foot trails leave the main path, so the way up is easy to spot.
    for (const route of mountainTerrain.trails) {
      if (route.name !== 'west trail' && route.name !== 'south trail') continue;
      const start = route.samples[0], next = route.samples[Math.min(4, route.samples.length - 1)];
      const heading = Math.atan2(next.x - start.x, next.z - start.z), side = new THREE.Vector2(Math.cos(heading), -Math.sin(heading));
      const px = start.x + side.x * 1.7, pz = start.z + side.y * 1.7, base = groundHeight(px, pz);
      const post = new THREE.Group(); post.position.set(px, base, pz); post.rotation.y = heading + Math.PI;
      const wood = new THREE.MeshStandardMaterial({ color: '#6b5436', roughness: 0.95 });
      for (const dx of [-0.5, 0.5]) { const beam = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.1, 0.09), wood); beam.position.set(dx, 0.95, 0); beam.castShadow = true; post.add(beam); }
      const board = signBoard(1.3, 0.65, [route.name === 'west trail' ? t('West trail') : t('South trail'), t('To the lookouts and the summit')]);
      board.position.set(0, 1.6, 0.06); post.add(board);
      const flag = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.12, 0.05), new THREE.MeshStandardMaterial({ color: '#c9402f', roughness: 0.9 }));
      flag.position.set(0, 2.02, 0.04); post.add(flag);
      this.scene.add(post);
    }

    // Lookouts.
    for (const spot of mountainTerrain.lookouts) {
      const deckTop = spot.height + 0.12;
      const lookout = createLookout({ x: spot.x, z: spot.z, yaw: spot.yaw, deckTop, ground: groundHeight, summit: spot.summit, sign: spot.summit ? [t('Top of the mountain')] : [t('Lookout'), t('Rest and look around')] });
      this.scene.add(lookout.group);
      for (const box of lookout.colliders) this.physics.createCollider(RAPIER.ColliderDesc.cuboid(box.half.x, box.half.y, box.half.z).setTranslation(box.position.x, box.position.y, box.position.z).setRotation({ x: box.quaternion.x, y: box.quaternion.y, z: box.quaternion.z, w: box.quaternion.w }));
      this.lookouts.push({ name: spot.name, x: spot.x, z: spot.z, summit: spot.summit });
    }

    // Rocks: rounded boulders and stones packed thickly over the bare rock between the meadow and the snow, with fewer in the snow and the upper meadow.
    // Every one is sunk below the lowest ground under its footprint, so it grows out of the hill and never hangs over a gap.
    const variants = Array.from({ length: 9 }, (_, seed) => angularRock(8803 + seed * 31)), perVariant = 700;
    const rockMaterial = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.97 });
    const rockMeshes = variants.map(shape => new THREE.InstancedMesh(shape, rockMaterial, perVariant)), counts = variants.map(() => 0);
    const random = randomGenerator(8803), transform = new THREE.Object3D(); let placed = 0;
    for (let attempt = 0; attempt < 260000 && placed < perVariant * variants.length * 0.9; attempt++) {
      const angle = random() * Math.PI * 2, reach = (2 + random() * 31) * mountainScale * spurStretch(angle), x = mountain.x + Math.cos(angle) * reach, z = mountain.z + Math.sin(angle) * reach, zone = zoneAt(x, z);
      if (!zone || !inWorld(x, z, 2)) continue;
      const chance = zone === 'rock' ? 0.97 : zone === 'snow' ? 0.4 : zone === 'meadow' ? 0.22 : zone === 'shrub' ? 0.05 : 0.03;
      if (random() > chance || mountainTerrain.trailDistance(x, z) < 2.4 || streamDistance(x, z) < 1.8) continue;
      const variant = Math.floor(random() * variants.length); if (counts[variant] >= perVariant) continue;
      // Mostly small stones and shards, now and then a big block.
      const size = (zone === 'rock' ? 0.16 + Math.pow(random(), 2.6) * 2.1 : 0.14 + Math.pow(random(), 2.4) * 1.0);
      const sx = size * (0.65 + random() * 0.9), sy = size * (0.45 + random() * 0.75), sz = size * (0.65 + random() * 0.9);
      const footprint = Math.max(sx, sz) * 1.05, floor = lowestGround(x, z, footprint);
      transform.rotation.set((random() - 0.5) * 0.3, random() * Math.PI * 2, (random() - 0.5) * 0.3, 'YXZ');
      transform.position.set(x, floor - sy * 0.3 - footprint * 0.16, z);
      transform.scale.set(sx, sy, sz); transform.updateMatrix();
      rockMeshes[variant].setMatrixAt(counts[variant], transform.matrix);
      rockMeshes[variant].setColorAt(counts[variant], new THREE.Color().setHSL(0.08 + random() * 0.06, 0.04 + random() * 0.08, zone === 'snow' ? 0.36 + random() * 0.14 : 0.28 + random() * 0.2));
      counts[variant]++; placed++;
      if (size > 0.8) this.physics.createCollider(RAPIER.ColliderDesc.ball(size * 0.5).setTranslation(x, floor + size * 0.12, z));
    }
    rockMeshes.forEach((mesh, index) => { mesh.count = counts[index]; mesh.castShadow = true; mesh.receiveShadow = true; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; this.scene.add(mesh); });
    // Edging: small rounded stones along both verges of the ledges in the rock and snow, so each trail reads as a laid path and not a raw cut.
    {
      const edging = new THREE.InstancedMesh(variants[0], rockMaterial.clone(), 2600), edgeRandom = randomGenerator(4417);
      let used = 0;
      for (const route of mountainTerrain.trails) for (let index = 0; index < route.samples.length - 1 && used < edging.count; index += 2) {
        const a = route.samples[index], b = route.samples[index + 1], zone = zoneAt(a.x, a.z);
        if (zone !== 'rock' && zone !== 'snow') continue;
        const tx = b.x - a.x, tz = b.z - a.z, length = Math.hypot(tx, tz) || 1, nx = -tz / length, nz = tx / length;
        for (const side of [-1, 1]) {
          if (edgeRandom() < 0.35) continue;
          const offset = route.halfWidth + 0.2 + edgeRandom() * 0.6, x = a.x + nx * side * offset, z = a.z + nz * side * offset;
          if (streamDistance(x, z) < 1.8 || used >= edging.count) continue;
          const size = 0.14 + Math.pow(edgeRandom(), 2) * 0.32, floor = lowestGround(x, z, size);
          transform.rotation.set((edgeRandom() - 0.5) * 0.3, edgeRandom() * Math.PI * 2, (edgeRandom() - 0.5) * 0.3, 'YXZ');
          transform.position.set(x, floor - size * 0.25, z);
          transform.scale.set(size * (0.8 + edgeRandom() * 0.6), size * (0.55 + edgeRandom() * 0.4), size * (0.8 + edgeRandom() * 0.6)); transform.updateMatrix();
          edging.setMatrixAt(used, transform.matrix);
          edging.setColorAt(used, new THREE.Color().setHSL(0.08 + edgeRandom() * 0.06, 0.04 + edgeRandom() * 0.07, zone === 'snow' ? 0.4 + edgeRandom() * 0.12 : 0.3 + edgeRandom() * 0.16));
          used++;
        }
      }
      edging.count = used; edging.castShadow = true; edging.receiveShadow = true; edging.instanceMatrix.needsUpdate = true; if (edging.instanceColor) edging.instanceColor.needsUpdate = true;
      this.scene.add(edging);
    }
    // Overhangs: cornices, arches and grottoes on the terrace cliffs, mostly along the east spur. Each is solid, so it can be climbed on and sheltered under.
    {
      const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97 });
      for (const piece of createOverhangs({ ground: groundHeight, trailDistance: (x, z) => mountainTerrain.trailDistance(x, z), streamDistance, lookouts: mountainTerrain.lookouts })) {
        const mesh = new THREE.Mesh(piece.geometry, material); mesh.castShadow = true; mesh.receiveShadow = true; this.scene.add(mesh);
        this.overhangGround.add(piece.geometry, groundHeight);
        this.physics.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(piece.geometry.getAttribute('position').array), new Uint32Array(piece.geometry.index!.array)).setFriction(0.9));
      }
    }
  }

  /** Rounded outcrops: standing stones, low slabs and worn ledges, on the bare rock and rising through the snow. */
  private buildCrags(): void {
    // A standing stone: a tall, rounded boulder, blunt at the top. A slab: a broad, low, rounded one used for ledges and fallen plates.
    const spire = angularRock(7101); spire.scale(0.8, 2.3, 0.8);
    const slab = angularRock(7001); slab.scale(1, 0.6, 1);
    const material = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.97 });
    const random = randomGenerator(9917), transform = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0);
    const spires = new THREE.InstancedMesh(spire, material, 330), slabs = new THREE.InstancedMesh(slab, material.clone(), 1200);
    let spireCount = 0, slabCount = 0;
    for (let attempt = 0; attempt < 80000 && (spireCount < spires.count || slabCount < slabs.count); attempt++) {
      const angle = random() * Math.PI * 2, reach = (5 + random() * 32) * mountainScale * spurStretch(angle), x = mountain.x + Math.cos(angle) * reach, z = mountain.z + Math.sin(angle) * reach, zone = zoneAt(x, z);
      if ((zone !== 'rock' && zone !== 'snow') || !inWorld(x, z, 2)) continue;
      if (mountainTerrain.trailDistance(x, z) < 2.8 || streamDistance(x, z) < 2 || mountainTerrain.lookouts.some(spot => Math.hypot(spot.x - x, spot.z - z) < (spot.summit ? 4.5 : 5))) continue;
      // Crags cluster along noisy ribs, so they read as outcrops and not scattered pebbles.
      const rib = noise(x * 0.17 + 2, z * 0.17 - 4); if (rib < (zone === 'rock' ? -0.25 : 0.05)) continue;
      const isSpire = random() < 0.42 && spireCount < spires.count, mesh = isSpire ? spires : slabs;
      if (!isSpire && slabCount >= slabs.count) continue;
      const size = isSpire ? 0.45 + Math.pow(random(), 2) * 1.1 : 0.6 + Math.pow(random(), 2) * 1.5;
      const lean = new THREE.Vector3(); settleOnGround(x, z, size * 0.7, lean); const base = lowestGround(x, z, size * 0.75);
      const heading = new THREE.Quaternion().setFromAxisAngle(up, random() * Math.PI * 2), tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler((random() - 0.5) * (isSpire ? 0.3 : 0.5), 0, (random() - 0.5) * (isSpire ? 0.3 : 0.5)));
      transform.quaternion.setFromUnitVectors(up, new THREE.Vector3(0, 1, 0).lerp(lean, 0.5).normalize()).multiply(heading).multiply(tilt);
      transform.position.set(x, base - 0.28 * size, z);
      transform.scale.set(size * (0.8 + random() * 0.5), size * (isSpire ? 0.8 + random() * 0.9 : 0.8 + random() * 0.6), size * (0.8 + random() * 0.5)); transform.updateMatrix();
      const index = isSpire ? spireCount++ : slabCount++;
      mesh.setMatrixAt(index, transform.matrix);
      // Weathered brown-grey rock; dusted pale where it stands in the snow.
      mesh.setColorAt(index, new THREE.Color().setHSL(0.08 + random() * 0.05, 0.04 + random() * 0.08, zone === 'snow' ? 0.27 + random() * 0.12 : 0.2 + random() * 0.12));
      if (isSpire && size > 0.9) this.physics.createCollider(RAPIER.ColliderDesc.cylinder(size * 0.9, size * 0.42).setTranslation(x, base + size * 0.9, z));
      else if (!isSpire && size > 1.1) this.physics.createCollider(RAPIER.ColliderDesc.cuboid(size * 0.45, size * 0.22, size * 0.45).setTranslation(x, base + size * 0.2, z));
    }
    for (const mesh of [spires, slabs]) { mesh.count = mesh === spires ? spireCount : slabCount; mesh.castShadow = true; mesh.receiveShadow = true; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; this.scene.add(mesh); }
  }

  private buildVegetation(models: TreeModel[], ferns: THREE.Group): void {
    const random = randomGenerator(1129);
    const transform = new THREE.Object3D();
    const adultModels = (species: string) => models.filter(model => model.species === species && !model.young);
    const youngModels = (species: string) => models.filter(model => model.species === species && model.young);
    const habitatMix = (habitat: string) => habitat === 'dense' ? 'dense' : habitat === 'sparse' ? 'sparse' : 'normal';
    const place = (model: TreeModel, x: number, z: number, scale: number, stretch: number) => {
      // A trunk stands upright, so its flat base is a level disc: plant it at the lowest ground under that disc (and a little beyond),
      // so on a slope the uphill side is buried and no cut-off trunk end hangs in the air downhill.
      transform.position.set(x, lowestGround(x, z, model.baseRadius * scale * 1.2 + 0.1) - 0.1, z);
      transform.scale.set(scale, scale * stretch, scale);
      transform.rotation.y = random() * Math.PI * 2;
      transform.updateMatrix();
      this.treePositions.push(transform.position.clone());
      this.treeMatrices.push(transform.matrix.clone());
      this.treeModels.push(model);
      const radius = model.baseRadius * scale;
      this.treeRadii.push(radius);
      const heightHere = Math.min(model.height * scale * stretch, 8);
      this.physics.createCollider(RAPIER.ColliderDesc.cylinder(heightHere / 2, radius).setTranslation(x, groundHeight(x, z) + heightHere / 2, z));
      const trunkTarget = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.25, heightHere, 6), new THREE.MeshBasicMaterial({ visible: false }));
      trunkTarget.position.set(x, groundHeight(x, z) + heightHere / 2, z);
      this.obstacles.push(trunkTarget);
      this.scene.add(trunkTarget);
    };
    for (let attempt = 0; attempt < 10000 && this.treePositions.length < 900; attempt++) {
      const x = (random() - 0.5) * 230, z = (random() - 0.5) * 230;
      const habitat = habitatAt(x, z);
      if (habitat === 'meadow' || mountainBlocksTrees(x, z) || !forestAllowed(x, z, 2.8) || streamDistance(x, z) < 2 || pathDistance(x, z) < 2.2 || Math.hypot(x, z - 26) < 4 || inBeaverClearing(x, z) || inBog(x, z, 2.5)) continue;
      if (random() > (habitat === 'dense' ? 0.98 : habitat === 'sparse' ? 0.10 : 0.54)) continue;
      const spacing = habitat === 'dense' ? 1.8 : habitat === 'sparse' ? 9 : 4.3;
      if (this.treePositions.some(point => Math.hypot(point.x - x, point.z - z) < spacing)) continue;
      const options = adultModels(pickSpecies(x, z, habitatMix(habitat), random()));
      const scale = 0.8 + random() * 0.4;
      place(options[Math.floor(random() * options.length)], x, z, scale, 0.92 + random() * 0.2);
    }
    // The mountain's forest band: conifers and beeches thinning toward the tree line.
    for (let attempt = 0, placed = 0; attempt < 40000 && placed < 700; attempt++) {
      const angle = random() * Math.PI * 2, reach = (18 + random() * 17) * mountainScale * spurStretch(angle), x = mountain.x + Math.cos(angle) * reach, z = mountain.z + Math.sin(angle) * reach;
      if (zoneAt(x, z) !== 'forest' || !inWorld(x, z, 4) || streamDistance(x, z) < 2 || pathDistance(x, z) < 2.2 || scatterHash(x, z) > mountainForestKeep(x, z)) continue;
      if (this.treePositions.some(point => Math.hypot(point.x - x, point.z - z) < 4.2)) continue;
      const options = adultModels(pickSpecies(x, z, 'dense', random()));
      place(options[Math.floor(random() * options.length)], x, z, (0.78 + random() * 0.35) * (1 - altitude(x, z) * 0.9), 0.92 + random() * 0.2);
      placed++;
    }
    // The lake basin's forest: open woods behind the beach, thickening to dense stands on the hills.
    for (let attempt = 0, placed = 0; attempt < 40000 && placed < 560; attempt++) {
      const x = basin.x0 + 2 + random() * (basin.x1 - basin.x0 - 4), z = basin.z0 + 2 + random() * (-106 - basin.z0);
      if (!inBasin(x, z, 3) || x > basinEdgeX(z) - 1 || scatterHash(x, z) > basinForestKeep(x, z)) continue;
      const habitat = habitatAt(x, z), shore = shoreDistance(x, z);
      if (habitat === 'meadow' || shore < 11 || hillRock(x, z) > 0.55 || streamDistance(x, z) < 2) continue;
      const hill = hillRise(x, z), mix = hill > 5 || habitat === 'dense' ? 'dense' : habitatMix(habitat), spacing = hill > 5 ? 2.6 : habitat === 'sparse' ? 6.5 : 3.8;
      if (random() > (hill > 5 ? 0.95 : habitat === 'sparse' ? 0.35 : 0.7)) continue;
      if (this.treePositions.some(point => Math.hypot(point.x - x, point.z - z) < spacing)) continue;
      const options = adultModels(pickSpecies(x, z, mix, random()));
      place(options[Math.floor(random() * options.length)], x, z, (0.8 + random() * 0.4) * (1 - hillRock(x, z) * 0.4), 0.92 + random() * 0.2);
      placed++;
    }
    // The mountain's forest runs on east of its foot, between the steppe and the desert, out to where the savanna begins.
    const eastWoods = randomGenerator(7733);
    for (let attempt = 0, placed = 0; attempt < 60000 && placed < 320; attempt++) {
      const x = mountain.x + 100 + eastWoods() * (steppe.x1 - mountain.x - 100), z = steppeSouthZ(x) + eastWoods() * (desertNorthZ(x) + 12 - steppeSouthZ(x)), u = plainDepth(x, z);
      if (u > -8 || savannaAmount(x, z) > 0.3 || spurDistance(x, z) < mountain.radius * 0.97 || !inWorld(x, z, 4) || !forestAllowed(x, z, 2.8)) continue;
      if (this.treePositions.some(point => Math.hypot(point.x - x, point.z - z) < 4.2)) continue;
      const options = adultModels(pickSpecies(x, z, 'normal', eastWoods()));
      place(options[Math.floor(eastWoods() * options.length)], x, z, (0.8 + eastWoods() * 0.35) * (1 - 0.3 * smoothBetween(savannaAmount(x, z), 0, 0.3)), 0.92 + eastWoods() * 0.2);
      placed++;
    }
    // The woods thin out onto the steppe, from the mountain's forest edge and from the basin's east woods: trees stand ever farther apart, then give way to scrub.
    const plain = randomGenerator(5531);
    const onPlain = (x: number, z: number, u: number) => u > -14 && u < 42 && inSteppe(x, z, 4) && savannaAmount(x, z) < 0.3 && !inBasin(x, z, -2) && spurDistance(x, z) > mountain.radius * 0.97 && streamDistance(x, z) > 2;
    for (let attempt = 0, placed = 0; attempt < 40000 && placed < 260; attempt++) {
      const x = steppe.x0 + plain() * (steppe.x1 - steppe.x0), z = steppe.z0 + 2 + plain() * (steppe.z1 - steppe.z0 - 2), u = plainDepth(x, z);
      if (!onPlain(x, z, u) || plain() > plainTreeKeep(u) * 0.65) continue;
      if (this.treePositions.some(point => Math.hypot(point.x - x, point.z - z) < 3.8 + 6 * smoothBetween(u, 0, 35))) continue;
      const options = adultModels(pickSpecies(x, z, u > 14 ? 'sparse' : 'normal', plain()));
      place(options[Math.floor(plain() * options.length)], x, z, (0.8 + plain() * 0.35) * (1 - 0.18 * smoothBetween(u, 0, 40)), 0.92 + plain() * 0.2);
      placed++;
    }
    this.adultTreeCount = this.treePositions.length;
    // Young trees of every species fill the gaps between the adults, in loose thickets.
    for (let attempt = 0, young = 0; attempt < 8000 && young < 420; attempt++) {
      const x = (random() - 0.5) * 230, z = (random() - 0.5) * 230;
      const habitat = habitatAt(x, z);
      if (habitat === 'meadow' || mountainBlocksTrees(x, z) || !forestAllowed(x, z, 2.8) || streamDistance(x, z) < 2 || pathDistance(x, z) < 1.8 || Math.hypot(x, z - 26) < 4 || inBeaverClearing(x, z) || inBog(x, z, 2.5)) continue;
      if (random() > (habitat === 'dense' ? 0.9 : habitat === 'sparse' ? 0.2 : 0.5)) continue;
      if (this.treePositions.some((point, index) => Math.hypot(point.x - x, point.z - z) < (index < this.adultTreeCount ? 2.2 + this.treeRadii[index] : 1.3))) continue;
      const options = youngModels(pickSpecies(x, z, habitatMix(habitat), random()));
      place(options[Math.floor(random() * options.length)], x, z, 0.6 + random() * 0.8, 0.9 + random() * 0.25);
      young++;
    }
    for (let attempt = 0, young = 0; attempt < 12000 && young < 260; attempt++) {
      const x = basin.x0 + 2 + random() * (basin.x1 - basin.x0 - 4), z = basin.z0 + 2 + random() * (-106 - basin.z0);
      if (!inBasin(x, z, 3) || x > basinEdgeX(z) - 1 || scatterHash(x, z) > basinForestKeep(x, z) || habitatAt(x, z) === 'meadow' || shoreDistance(x, z) < 11 || hillRock(x, z) > 0.55 || streamDistance(x, z) < 2) continue;
      if (this.treePositions.some((point, index) => Math.hypot(point.x - x, point.z - z) < (index < this.adultTreeCount ? 2.2 + this.treeRadii[index] : 1.3))) continue;
      const options = youngModels(pickSpecies(x, z, hillRise(x, z) > 5 ? 'dense' : 'normal', random()));
      place(options[Math.floor(random() * options.length)], x, z, 0.6 + random() * 0.8, 0.9 + random() * 0.25);
      young++;
    }
    for (let attempt = 0, placed = 0; attempt < 30000 && placed < 400; attempt++) {
      const angle = random() * Math.PI * 2, reach = (19 + random() * 16) * mountainScale * spurStretch(angle), x = mountain.x + Math.cos(angle) * reach, z = mountain.z + Math.sin(angle) * reach;
      if (zoneAt(x, z) !== 'forest' || !inWorld(x, z, 4) || streamDistance(x, z) < 2 || pathDistance(x, z) < 1.8 || scatterHash(x, z) > mountainForestKeep(x, z)) continue;
      if (this.treePositions.some((point, index) => Math.hypot(point.x - x, point.z - z) < (index < this.adultTreeCount ? 2.2 + this.treeRadii[index] : 1.3))) continue;
      const options = youngModels(pickSpecies(x, z, 'dense', random()));
      place(options[Math.floor(random() * options.length)], x, z, 0.6 + random() * 0.7, 0.9 + random() * 0.25);
      placed++;
    }
    for (let attempt = 0, young = 0; attempt < 20000 && young < 90; attempt++) {
      const x = steppe.x0 + plain() * (steppe.x1 - steppe.x0), z = steppe.z0 + 2 + plain() * (steppe.z1 - steppe.z0 - 2), u = plainDepth(x, z);
      if (!onPlain(x, z, u) || plain() > plainTreeKeep(u) * 0.4) continue;
      if (this.treePositions.some((point, index) => Math.hypot(point.x - x, point.z - z) < (index < this.adultTreeCount ? 2.2 + this.treeRadii[index] : 1.3))) continue;
      const options = youngModels(pickSpecies(x, z, 'sparse', plain()));
      place(options[Math.floor(plain() * options.length)], x, z, 0.6 + plain() * 0.7, 0.9 + plain() * 0.25);
      young++;
    }
    // One instanced mesh per part of each shape; each is culled by distance in update().
    for (const model of models) {
      const indices = this.treeModels.flatMap((other, index) => other === model ? [index] : []);
      if (!indices.length) continue;
      const meshes = model.parts.map(part => {
        const instances = new THREE.InstancedMesh(part.geometry, part.material, indices.length);
        indices.forEach((treeIndex, slot) => instances.setMatrixAt(slot, this.treeMatrices[treeIndex]));
        instances.castShadow = true;
        instances.receiveShadow = true;
        instances.computeBoundingSphere();
        this.scene.add(instances);
        return instances;
      });
      // Outside the detailed range every tree is drawn by `FarWoods` as a picture of this same shape, so no tree ever appears or vanishes with distance.
      this.treeGroups.push({ meshes, indices });
    }
    // Past the detailed range every tree is drawn as a picture of its own shape; the woods beyond the walls are planted there too.
    this.farWoods = new FarWoods(this.scene, () => this.lowQuality);
    const farTint = randomGenerator(6203);
    this.treeMatrices.forEach((matrix, index) => this.farWoods!.addWorldTree(this.treeModels[index], matrix, this.treePositions[index], farTint));
    this.farWoods.plantRim(rimContext, models, 8821);
    // Bird perches and squirrel climbs exist only on the broadleaf shapes that have branch geometry.
    this.treeMatrices.forEach((matrix, index) => {
      if (index >= this.adultTreeCount) return;
      const trunk = this.treePositions[index], model = this.treeModels[index];
      if (!inWorld(trunk.x, trunk.z, 5) || remoteDens.some(den => Math.hypot(trunk.x - den.x, trunk.z - den.z) < 32)) return;
      if (model.climb) this.perches.push({ trunk: trunk.clone(), position: model.climb.perch.clone().applyMatrix4(matrix), climb: { surface: model.climb.surface, route: model.climb.route, matrix: matrix.clone(), inverse: matrix.clone().invert() } });
      if (model.birdSpot) this.birdPerches.push({ trunk: trunk.clone(), position: model.birdSpot.clone().applyMatrix4(matrix) });
    });
    const fromStart = (item: { trunk: THREE.Vector3 }) => Math.hypot(item.trunk.x, item.trunk.z - 26);
    this.birdPerches.sort((first, second) => fromStart(first) - fromStart(second));
    this.perches.sort((first, second) => Math.hypot(first.trunk.x, first.trunk.z - 26) - Math.hypot(second.trunk.x, second.trunk.z - 26));
    this.grass = new THREE.InstancedMesh(createGrassGeometry(), new THREE.MeshStandardMaterial({ color: '#6f8c35', roughness: 0.95, side: THREE.DoubleSide }), 75000);
    let grassCount = 0;
    for (let attempt = 0; attempt < 90000 && grassCount < 75000; attempt++) {
      const x = (random() - 0.5) * 225, z = (random() - 0.5) * 225;
      if (streamDistance(x, z) < 0.85 || pathDistance(x, z) < 1.10 || Math.hypot(x, z - 23.4) < 0.6 || onAlpine(x, z) || !forestAllowed(x, z, 2.8) || inBogWater(x, z)) continue;
      const yaw = random() * Math.PI * 2, scale = (0.45 + random() * 0.85) * (habitatAt(x, z) === 'meadow' ? 1.8 : 1), slope = groundSlope(x, z);
      if (slope > grassSteepLimit || !clearOfWater(x, z, grassReach * scale)) continue;
      // The blades stand upright, so on a slope the tuft is set into the bank until its downhill blades meet the ground instead of floating above it.
      transform.position.set(x, groundHeight(x, z) - slope * 0.07 * scale, z);
      transform.rotation.set(0, yaw, 0);
      transform.scale.setScalar(scale);
      transform.updateMatrix();
      this.grass.setMatrixAt(grassCount, transform.matrix);
      this.grass.setColorAt(grassCount, new THREE.Color().setHSL(0.19 + random() * 0.045, 0.30 + random() * 0.2, 0.22 + random() * 0.12));
      grassCount++;
    }
    this.grass.count = grassCount;
    this.grassBase = (this.grass.instanceMatrix.array as Float32Array).slice(0, grassCount * 16);
    this.grass.receiveShadow = true;
    this.scene.add(this.grass);
    // Dry steppe grass: tall tufts that start green at the forest edge and bleach to straw out on the plain.
    this.plainGrass = new THREE.InstancedMesh(createGrassGeometry(), new THREE.MeshStandardMaterial({ color: '#a8a45c', roughness: 0.95, side: THREE.DoubleSide }), plainGrassTotal);
    const sow = randomGenerator(7211);
    let plainCount = 0;
    for (let attempt = 0; attempt < plainGrassTotal * 3 && plainCount < plainGrassTotal; attempt++) {
      const x = steppe.x0 + sow() * (steppe.x1 - steppe.x0), z = steppe.z0 + sow() * (steppe.z1 - steppe.z0), u = plainDepth(x, z);
      if (!inSteppe(x, z, 2) || savannaAmount(x, z) > 0.3 || inBasin(x, z, -2) || spurDistance(x, z) < mountain.radius * 0.95 || sow() > plainGrassKeep(u)) continue;
      transform.position.set(x, groundHeight(x, z), z);
      transform.rotation.set(0, sow() * Math.PI * 2, 0);
      transform.scale.setScalar((0.8 + sow()) * (1.5 + 0.8 * smoothBetween(u, 10, 50)));
      transform.updateMatrix();
      this.plainGrass.setMatrixAt(plainCount, transform.matrix);
      this.plainGrass.setColorAt(plainCount, new THREE.Color().setHSL(0.2 - 0.07 * smoothBetween(u, 0, 60) + sow() * 0.03, 0.32 + sow() * 0.16, 0.3 + sow() * 0.14));
      plainCount++;
    }
    this.plainGrass.count = plainCount; this.plainGrassFull = plainCount;
    this.plainGrass.receiveShadow = true;
    this.scene.add(this.plainGrass);
    const leaves = new THREE.InstancedMesh(createLeafGeometry(), new THREE.MeshStandardMaterial({ color: '#a1a478', roughness: 1, side: THREE.DoubleSide }), 9000);
    for (let index = 0; index < leaves.count; index++) {
      const x = (random() - 0.5) * 215, z = (random() - 0.5) * 215;
      if (streamDistance(x, z) < 0.85 || habitatAt(x, z) === 'meadow' || !forestAllowed(x, z) || !clearOfWater(x, z, 0.4)) { leaves.setMatrixAt(index, new THREE.Matrix4().makeScale(0, 0, 0)); continue; }
      // A fallen leaf lies along the ground, on a bank as on the flat, never sticking out of the slope.
      const normal = groundNormal(x, z, new THREE.Vector3());
      transform.position.set(x, groundHeight(x, z) + 0.028, z);
      transform.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, normal).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler((random() - 0.5) * 0.2, random() * Math.PI * 2, (random() - 0.5) * 0.18)));
      transform.scale.setScalar(0.55 + random());
      transform.updateMatrix();
      leaves.setMatrixAt(index, transform.matrix);
      leaves.setColorAt(index, new THREE.Color().setHSL(0.12 + random() * 0.12, 0.26, 0.32 + random() * 0.12));
    }
    leaves.receiveShadow = true;
    this.scene.add(leaves);
    for (let index = 0; index < 130; index++) {
      const x = (random() - 0.5) * 210, z = (random() - 0.5) * 210;
      if (streamDistance(x, z) < 1.2 || habitatAt(x, z) === 'meadow' || pathDistance(x, z) < 1.8 || Math.hypot(x, z - 23.4) < 2 || !forestAllowed(x, z)) continue;
      const fern = ferns.children[index % ferns.children.length].clone();
      const bounds = new THREE.Box3().setFromObject(fern);
      fern.position.sub(new THREE.Vector3(bounds.getCenter(new THREE.Vector3()).x, bounds.min.y, bounds.getCenter(new THREE.Vector3()).z));
      const group = new THREE.Group();
      group.add(fern);
      group.scale.setScalar(0.8 + random() * 0.8);
      group.position.set(x, groundHeight(x, z), z);
      group.rotation.y = random() * Math.PI * 2;
      this.scene.add(group);
      this.fernSpots.push({ x, z, scale: group.scale.x });
    }
  }

  private buildBushes(models: Record<BushKind, BushModel>): void {
    const meadowEdge = (random: () => number) => {
      const area = meadows[Math.floor(random() * meadows.length)], angle = random() * Math.PI * 2, distance = area.radius + (random() - 0.35) * 7;
      return { x: area.x + Math.cos(angle) * distance, z: area.z + Math.sin(angle) * distance };
    };
    const heights = Object.fromEntries(bushKinds.map(kind => [kind, models[kind].heights])) as Record<BushKind, number[]>;
    this.bushes.push(...planBushes(randomGenerator(2477), heights, {
      propose: (kind, random) => {
        if (kind === 'willow') { const z = (random() - 0.5) * 176; return { x: streamCenter(z) + (random() < 0.5 ? -1 : 1) * (1.8 + random() * 8), z }; }
        if (kind === 'blackthorn' && random() < 0.6) return meadowEdge(random);
        return { x: (random() - 0.5) * 200, z: (random() - 0.5) * 200 };
      },
      accept: (kind, x, z, radius) => {
        if (!inWorld(x, z, 8) || !forestAllowed(x, z, 1.7) || inBeaverClearing(x, z) || inBog(x, z, 1.5 + radius)) return false;
        const habitat = habitatAt(x, z);
        if (habitat === 'meadow' && !(kind === 'blackthorn' && meadows.some(area => Math.hypot(x - area.x, z - area.z) > area.radius - 1.5))) return false;
        if (kind === 'willow' ? streamDistance(x, z) < 1.8 : streamDistance(x, z) < radius * 0.6 + 1.4) return false;
        if (pathDistance(x, z) < radius * 0.8 + 1.2 || Math.hypot(x, z - 26) < 7 + radius * 0.5) return false;
        if (remoteDens.some(den => Math.hypot(x - den.x, z - den.z) < 30)) return false;
        return !this.treePositions.some(tree => Math.hypot(tree.x - x, tree.z - z) < 0.55 + radius * 0.25);
      },
    }));
    this.bushes.push(...this.planMountainBushes(heights), ...this.planSteppeScrub(heights));
    this.bushLayer = new BushLayer(this.scene, this.bushes, models, groundHeight);
    const occluder = new THREE.SphereGeometry(1, 12, 8), hidden = new THREE.MeshBasicMaterial({ visible: false });
    for (const bush of this.bushes) {
      const ground = groundHeight(bush.x, bush.z);
      // The dense core blocks the player like a real stem cluster, while the outer foliage can be brushed through.
      this.physics.createCollider(RAPIER.ColliderDesc.cylinder(Math.min(bush.height, 1.2) / 2, bush.radius * 0.2).setTranslation(bush.x, ground + Math.min(bush.height, 1.2) / 2, bush.z));
      const cover = new THREE.Mesh(occluder, hidden);
      cover.scale.set(bush.radius * 0.85, bush.height * 0.5, bush.radius * 0.85);
      cover.position.set(bush.x, ground + bush.height * 0.5, bush.z);
      cover.updateMatrixWorld(true);
      this.obstacles.push(cover); this.scene.add(cover);
    }
  }

  /** Hazel and blackthorn scrub across the mountain's shrub band and its upper forest edge. */
  private planMountainBushes(heights: Record<BushKind, number[]>): Bush[] {
    const random = randomGenerator(3911), result: Bush[] = [], kinds: BushKind[] = ['hazel', 'blackthorn'];
    for (let attempt = 0; attempt < 50000 && result.length < 600; attempt++) {
      const kind = kinds[Math.floor(random() * kinds.length)], angle = random() * Math.PI * 2, reach = (15 + random() * 17) * mountainScale * spurStretch(angle), x = mountain.x + Math.cos(angle) * reach, z = mountain.z + Math.sin(angle) * reach;
      const zone = zoneAt(x, z);
      if ((zone !== 'shrub' && !(zone === 'forest' && altitude(x, z) > 0.15)) || !inWorld(x, z, 5)) continue;
      const bush = planBush(kind, x, z, random, heights[kind]);
      if (streamDistance(x, z) < bush.radius * 0.6 + 1.4 || pathDistance(x, z) < bush.radius * 0.8 + 1.4) continue;
      if (this.treePositions.some(tree => Math.hypot(tree.x - x, tree.z - z) < 0.55 + bush.radius * 0.25)) continue;
      if (this.bushes.some(other => Math.hypot(other.x - x, other.z - z) < (other.radius + bush.radius) * 0.85 + 0.4) || result.some(other => Math.hypot(other.x - x, other.z - z) < (other.radius + bush.radius) * 0.85 + 0.9)) continue;
      result.push(bush);
    }
    return result;
  }

  /** Scrub on the way from the woods to the grass: tall hazel and blackthorn at the forest edge, then ever lower bushes, thinning out onto the plain. */
  private planSteppeScrub(heights: Record<BushKind, number[]>): Bush[] {
    const random = randomGenerator(6143), result: Bush[] = [], kinds: BushKind[] = ['hazel', 'blackthorn'];
    for (let attempt = 0; attempt < 80000 && result.length < 460; attempt++) {
      const x = steppe.x0 + random() * (steppe.x1 - steppe.x0), z = steppe.z0 + 2 + random() * (steppe.z1 - steppe.z0 - 2), u = plainDepth(x, z), low = random() < 0.6;
      if (!inSteppe(x, z, 5) || savannaAmount(x, z) > 0.3 || inBasin(x, z, -2) || spurDistance(x, z) < mountain.radius * 0.97 || random() > (low ? lowScrubKeep(u) : tallScrubKeep(u)) * 0.9) continue;
      const kind = low ? (random() < 0.7 ? 'blackthorn' : 'hazel') : kinds[Math.floor(random() * kinds.length)];
      const planned = planBush(kind, x, z, random, heights[kind]);
      // Low scrub shrinks the farther it stands from the trees.
      const bush = low ? shrinkBush(planned, (0.55 - 0.25 * smoothBetween(u, 30, 90)) * (0.85 + random() * 0.3)) : planned;
      if (streamDistance(x, z) < bush.radius * 0.6 + 1.4 || pathDistance(x, z) < bush.radius * 0.8 + 1.4) continue;
      if (this.treePositions.some(tree => Math.hypot(tree.x - x, tree.z - z) < 0.55 + bush.radius * 0.25)) continue;
      if (this.bushes.some(other => Math.hypot(other.x - x, other.z - z) < (other.radius + bush.radius) * 0.85 + 0.4) || result.some(other => Math.hypot(other.x - x, other.z - z) < (other.radius + bush.radius) * 0.85 + 0.9)) continue;
      result.push(bush);
    }
    return result;
  }

  /** Names for everything that is looked at but not picked: every tree, bush, fern and desert plant, and a few droppings of each animal. */
  private buildLabels(): void {
    for (let index = 0; index < this.treePositions.length; index++) {
      const position = this.treePositions[index], model = this.treeModels[index], height = model.height * this.treeMatrices[index].elements[5], radius = this.treeRadii[index];
      const crown = model.species === 'spruce' ? 0.15 : model.species === 'pine' ? 0.1 : 0.22;
      this.labels.add({ x: position.x, y: position.y, z: position.z, kind: 'plant', reach: model.young ? 7 : 13, text: plantNames[model.species], parts: [
        { y0: 0, y1: height * 0.5, r: Math.max(radius * 1.6, 0.2) },
        { y0: height * 0.3, y1: height, r: Math.max(radius * 2, height * crown) },
      ] });
    }
    for (const bush of this.bushes) this.labels.add({ x: bush.x, y: groundHeight(bush.x, bush.z), z: bush.z, kind: 'plant', reach: 9, text: plantNames[bush.kind], parts: [{ y0: 0, y1: Math.max(bush.height, 0.5), r: Math.max(bush.radius * 0.8, 0.4) }] });
    for (const fern of this.fernSpots) this.labels.add({ x: fern.x, y: groundHeight(fern.x, fern.z), z: fern.z, kind: 'plant', reach: 6, text: plantNames.fern, parts: [{ y0: 0, y1: 0.8 * fern.scale, r: 0.5 * fern.scale }] });
    this.buildDroppings();
    this.buildTracks();
  }

  /** Up to three droppings of every kind of animal, left near the places where that animal lives, on dry ground. */
  private buildDroppings(animals: readonly AnimalInstance[] = this.wildlife, seed = 7331, withEagle = true): void {
    const random = randomGenerator(this.runSeed + seed), material = droppingMaterial(), group = new THREE.Group();
    const byKind = new Map<AnimalKind, AnimalInstance[]>();
    for (const animal of animals) { const list = byKind.get(animal.kind); if (list) list.push(animal); else byKind.set(animal.kind, [animal]); }
    const dry = (x: number, z: number) => inWorld(x, z, 2) && waterDepth(x, z) < 0.02 && !inLake(x, z) && streamDistance(x, z) > 0.4 && !this.treePositions.some(tree => Math.hypot(tree.x - x, tree.z - z) < 0.5);
    const lay = (spec: DroppingSpec, text: LabelText, x: number, z: number, kind: AnimalKind | 'eagle') => {
      this.droppings.push({ kind, x, z, text });
      const geometry = spec.build(random), mesh = new THREE.Mesh(geometry, material), y = groundHeight(x, z);
      mesh.position.set(x, y - 0.004, z); mesh.rotation.y = random() * Math.PI * 2; mesh.receiveShadow = true; mesh.updateMatrix(); mesh.matrixAutoUpdate = false;
      group.add(mesh);
      this.labels.add({ x, y, z, kind: 'dropping', reach: 4.5, text, parts: [{ y0: -0.05, y1: 0.12, r: Math.max(0.16, spec.size * 0.8) }] });
    };
    for (const [kind, animals] of byKind) {
      const spec = droppingFor(kind);
      if (!spec || !animals.length) continue;
      const text = droppingText({ en: animalNames[kind].english, ru: animalNames[kind].russian }, spec);
      for (let index = 0; index < 3; index++) {
        const home = animals[Math.floor(index * animals.length / 3) % animals.length], origin = home.home ?? home.mesh.position;
        // Close to where the animal was put, drifting further out until the ground is dry.
        for (let attempt = 0; attempt < 120; attempt++) {
          const angle = random() * Math.PI * 2, distance = 1.2 + random() * 3 + attempt * 0.4, x = origin.x + Math.cos(angle) * distance, z = origin.z + Math.sin(angle) * distance;
          if (!dry(x, z)) continue;
          lay(spec, text, x, z, kind); break;
        }
      }
    }
    // The eagles' tree: whitewash on the ground below the eyrie.
    if (withEagle && this.eagles) {
      const trunk = this.eagles.nestOrigin, text = droppingText({ en: 'Eagle', ru: 'Орёл' }, eagleDropping);
      for (let index = 0, placed = 0; index < 40 && placed < 3; index++) {
        const angle = random() * Math.PI * 2, distance = 1.4 + random() * 2.2 + index * 0.05, x = trunk.x + Math.cos(angle) * distance, z = trunk.z + Math.sin(angle) * distance;
        if (!dry(x, z)) continue;
        lay(eagleDropping, text, x, z, 'eagle'); placed++;
      }
    }
    this.scene.add(group);
  }

  private trackSubstrate(x: number, z: number): Substrate {
    return zoneAt(x, z) === 'snow' ? 'snow' : desertAmount(x, z) > 0.4 || beachAmount(x, z) > 0.5 || savannaAmount(x, z) > 0.6 ? 'sand' : streamDistance(x, z) < 3 || shoreDistance(x, z) < 6 ? 'mud' : 'grass';
  }

  /** Stand-ins for the tracks of unbuilt biomes (three trails per kind, as when built), at estimated spots among that kind's stand-in animals, for the tracks map. */
  unbuiltTracks(): ForestWorld['trackTrails'] {
    const byKind = new Map<AnimalKind, { x: number; z: number }[]>(), out: ForestWorld['trackTrails'] = [];
    for (const stand of this.unbuiltAnimals()) { const list = byKind.get(stand.kind); if (list) list.push(stand); else byKind.set(stand.kind, [stand]); }
    const onWhat = { grass: { en: 'pressed into grass', ru: 'на траве' }, mud: { en: 'in wet mud', ru: 'во влажной грязи' }, sand: { en: 'in sand', ru: 'на песке' }, snow: { en: 'in snow', ru: 'на снегу' } };
    for (const [kind, list] of byKind) {
      const spec = trackFor(kind);
      if (!spec) continue;
      const own = { en: animalNames[kind].english, ru: animalNames[kind].russian };
      for (let index = 0; index < 3; index++) {
        const home = list[Math.floor(index * list.length / 3) % list.length], x = home.x - 2 - index, z = home.z + 2 + index, substrate = this.trackSubstrate(x, z), where = onWhat[substrate];
        out.push({ kind, x, z, substrate, text: { en: `Tracks: ${own.en}`, ru: `Следы: ${own.ru.charAt(0).toLowerCase()}${own.ru.slice(1)}`, detailEn: `${spec.detail.en} (${where.en})`, detailRu: `${spec.detail.ru} (${where.ru})` } });
      }
    }
    return out;
  }

  /** Footprints of every kind of animal: three trails each beside the places it lives, pressed into grass, mud, sand or snow, and one on the snow for the mountain animals. */
  private buildTracks(animals: readonly AnimalInstance[] = this.wildlife, seed = 9419): void {
    const random = randomGenerator(this.runSeed + seed), material = trackMaterial(), group = new THREE.Group();
    const byKind = new Map<AnimalKind, AnimalInstance[]>();
    for (const animal of animals) { const list = byKind.get(animal.kind); if (list) list.push(animal); else byKind.set(animal.kind, [animal]); }
    const dry = (x: number, z: number) => inWorld(x, z, 3) && waterDepth(x, z) < 0.02 && !inLake(x, z) && !this.treePositions.some(tree => Math.hypot(tree.x - x, tree.z - z) < 0.6);
    const substrateAt = (x: number, z: number) => this.trackSubstrate(x, z);
    const mountainKinds: AnimalKind[] = ['argali', 'snow-leopard', 'lynx', 'hare', 'red-fox', 'wolf'];
    const snowSpot = (): { x: number; z: number } | null => {
      for (let attempt = 0; attempt < 600; attempt++) {
        const angle = random() * Math.PI * 2, reach = Math.sqrt(random()) * mountain.radius * 0.9 * spurStretch(angle), x = mountain.x + Math.cos(angle) * reach, z = mountain.z + Math.sin(angle) * reach;
        if (zoneAt(x, z) === 'snow' && inWorld(x, z, 3)) return { x, z };
      }
      return null;
    };
    for (const [kind, animals] of byKind) {
      const spec = trackFor(kind);
      if (!spec || !animals.length) continue;
      const own = { en: animalNames[kind].english, ru: animalNames[kind].russian };
      for (let index = 0; index < 3; index++) {
        let spot: { x: number; z: number } | null = null;
        if (index === 2 && mountainKinds.includes(kind)) spot = snowSpot();
        if (!spot) {
          const home = animals[Math.floor(index * animals.length / 3) % animals.length], origin = home.home ?? home.mesh.position;
          for (let attempt = 0; attempt < 120 && !spot; attempt++) {
            const angle = random() * Math.PI * 2, distance = 1.5 + random() * 3 + attempt * 0.4, x = origin.x + Math.cos(angle) * distance, z = origin.z + Math.sin(angle) * distance;
            if (dry(x, z) && dry(x + Math.cos(angle) * 1.5, z + Math.sin(angle) * 1.5)) spot = { x, z };
          }
        }
        if (!spot) continue;
        const substrate = substrateAt(spot.x, spot.z), heading = random() * Math.PI * 2, sites = planTrail(spec, spot.x, spot.z, heading, random);
        group.add(buildTrail(sites, substrate, groundHeight, material));
        const onWhat = { grass: { en: 'pressed into grass', ru: 'на траве' }, mud: { en: 'in wet mud', ru: 'во влажной грязи' }, sand: { en: 'in sand', ru: 'на песке' }, snow: { en: 'in snow', ru: 'на снегу' } }[substrate];
        const text: LabelText = { en: `Tracks: ${own.en}`, ru: `Следы: ${own.ru.charAt(0).toLowerCase()}${own.ru.slice(1)}`, detailEn: `${spec.detail.en} (${onWhat.en})`, detailRu: `${spec.detail.ru} (${onWhat.ru})` };
        this.trackTrails.push({ kind, x: spot.x, z: spot.z, substrate, text });
        const every = spec.gait === 'slither' || (spec.count ?? 0) > 10 ? 4 : 1;
        sites.forEach((site, number) => {
          if (number % every) return;
          this.labels.add({ x: site.x, y: groundHeight(site.x, site.z), z: site.z, kind: 'track', reach: 5, text, parts: [{ y0: -0.08, y1: 0.1, r: Math.max(0.2, spec.size * 0.7) }] });
        });
      }
    }
    this.scene.add(group);
  }

  /** The plant or dropping under the finder, when one is near enough to read. */
  labelTarget(camera: THREE.Camera, magnified = false): LabelHit | null {
    const origin = camera.getWorldPosition(new THREE.Vector3()), direction = camera.getWorldDirection(new THREE.Vector3());
    const hit = magnified ? this.labels.aim(origin, direction, 90, 4) : this.labels.aim(origin, direction);
    if (!hit) return null;
    for (let distance = 0.5; distance < hit.distance; distance += 0.5) {
      const point = origin.clone().addScaledVector(direction, distance);
      if (point.y < groundHeight(point.x, point.z)) return null;
    }
    return hit;
  }

  /** One hundred acorns scattered beneath the trees, free of water, bushes, the path and the start clearing. */
  private buildAcorns(): void {
    this.acorns = new AcornField(this.treePositions, groundHeight, (x, z) =>
      inWorld(x, z, 8) && forestAllowed(x, z) && habitatAt(x, z) !== 'meadow' && !inBog(x, z, 1) && streamDistance(x, z) > 1.6 && pathDistance(x, z) > 1.2 && Math.hypot(x, z - 26) > 3
      && !this.bushes.some(bush => Math.hypot(bush.x - x, bush.z - z) < bush.radius + 0.2));
    this.acorns.scatter(randomGenerator(this.runSeed + 211));
    this.acorns.update(0, this.idleRandom);
    this.scene.add(this.acorns.mesh, this.acorns.heaps);
  }

  /**
   * Dark shallow pools in the bog basin, with sphagnum, sedge, cotton grass and thick grass round them; the peat colouring is painted onto the
   * terrain itself. The water is one sheet whose edge hides under the ground, so the waterline follows the ragged peat.
   */
  private buildBog(): void {
    const material = new THREE.MeshStandardMaterial({ color: '#2d2a1a', roughness: 0.08, metalness: 0.15, transparent: true, opacity: 0.82 });
    // The frogs' and snakes' rings (the river and pond's ripple list): mostly a tilt of the glossy surface, with only a faint pale crest on the dark peat water.
    material.onBeforeCompile = shader => {
      shader.uniforms.uRipples = this.rippleUniform; shader.uniforms.uDrift = { value: 0 };
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWaterWorld;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWaterWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWaterWorld;\n' + rippleGlsl.declarations)
        .replace('#include <map_fragment>', '#include <map_fragment>\nvec2 waterPoint = vWaterWorld.xz;\n' + rippleGlsl.compute + '\ndiffuseColor.rgb += vec3(0.22, 0.24, 0.2) * clamp(gRippleWave, -0.4, 0.8) * 0.5;')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + rippleGlsl.normal);
    };
    const water = new THREE.Mesh(bogWaterGeometry(bogWaterLevel()), material);
    water.renderOrder = 1; water.name = 'bog-pool';
    this.scene.add(water);
    this.bogFlora = new BogFlora(groundHeight, bogWaterLevel(), randomGenerator(this.runSeed + 1907));
    this.bogFlora.setDensity(this.lowQuality);
    this.scene.add(this.bogFlora.group);
    const size = { sphagnum: [0.12, 0.35], haircap: [0.08, 0.3], sedge: [0.6, 0.35], cottongrass: [0.5, 0.2] } as const;
    for (const site of this.bogFlora.sites) {
      const [height, radius] = size[site.kind];
      this.labels.add({ x: site.x, y: site.y, z: site.z, kind: 'plant', reach: 6, text: plantNames[site.kind], parts: [{ y0: 0, y1: height * site.scale, r: radius * site.scale }] });
    }
  }

  /** Berry patches, each kind in its own habitat; the poisonous kinds grow in the same woods as the edible ones. */
  private buildBerries(): void {
    const shrubBerries: BerryKind[] = ['blueberry', 'lingonberry', 'raspberry', 'stonebramble', 'strawberry', 'daphne'];
    const zoneSpot = (rect: { x0: number; x1: number; z0: number; z1: number }) => (random: () => number) => ({ x: rect.x0 + 8 + random() * (rect.x1 - rect.x0 - 16), z: rect.z0 + 8 + random() * (rect.z1 - rect.z0 - 16) });
    // Goji grows along the oasis's green fringe, where the ground is a little damper.
    const oasisSpot = (random: () => number) => oasisPoint(random() * Math.PI * 2, 3.7 + random() * 1.8);
    const zones: NonNullable<ConstructorParameters<typeof BerryField>[3]>['zones'] = {
      caper: { patches: 16, spot: zoneSpot(desert) }, pricklypear: { patches: 14, spot: zoneSpot(desert) }, goji: { patches: 7, spot: oasisSpot },
      tsamma: { patches: 18, spot: zoneSpot(savanna) }, numnum: { patches: 14, spot: zoneSpot(savanna) }, buffalothorn: { patches: 14, spot: zoneSpot(savanna) },
      steppecherry: { patches: 12, spot: zoneSpot(steppe) }, dogrose: { patches: 12, spot: zoneSpot(steppe) }, blackthorn: { patches: 12, spot: zoneSpot(steppe) },
    };
    this.berries = new BerryField(groundHeight, (x, z, kind, anywhere = false) =>
      zoneKinds.includes(kind) ? this.openForWildFruit(dryZoneOf(kind as DryKind), x, z) : inWorld(x, z, 10) && forestAllowed(x, z) && beachAmount(x, z) < 0.05 && (inMountainArea(x, z) && zoneAt(x, z) === 'shrub' ? shrubBerries.includes(kind) : inMountainArea(x, z) && zoneAt(x, z) !== null && zoneAt(x, z) !== 'forest' ? false : (anywhere || berrySpecies[kind].habitats.includes(habitatAt(x, z)))) && streamDistance(x, z) > 2.2 && pathDistance(x, z) > 1.3 && Math.hypot(x, z - 26) > 4
      && !inBeaverClearing(x, z) && (kind === 'cloudberry' || kind === 'bogbilberry' ? bogField(x, z) < 1.1 && poolField(x, z) > 1.3 : !inBog(x, z, 1.5)) && !this.bushes.some(bush => Math.hypot(bush.x - x, bush.z - z) < bush.radius + 0.3)
      && !this.treePositions.some(tree => Math.hypot(tree.x - x, tree.z - z) < 0.8),
    // Cloudberries grow only on the tops of the bog's moss hummocks.
    kind => {
      if (kind === 'cloudberry') return hummocks.filter(hummock => hummock.height > 0.3).map(hummock => ({ x: hummock.x, z: hummock.z }));
      if (kind === 'cranberry') return hummocks.flatMap(hummock => [{ x: hummock.x + hummock.radius * 0.25, z: hummock.z }, { x: hummock.x - hummock.radius * 0.3, z: hummock.z + hummock.radius * 0.2 }]);
      if (kind !== 'bogbilberry') return undefined;
      // Bog bilberry shrubs stand on the drier ground between the pools.
      const spots: { x: number; z: number }[] = [];
      for (let x = bog.x - bog.rx; x <= bog.x + bog.rx; x += 1.2) for (let z = bog.z - bog.rz; z <= bog.z + bog.rz; z += 1.2) {
        if (bogField(x, z) < 1.0 && poolField(x, z) > 1.5 && !hummocks.some(hummock => Math.hypot(hummock.x - x, hummock.z - z) < hummock.radius * 0.8)) spots.push({ x, z });
      }
      return spots;
    }, {
      zones,
      patches: { blueberry: 14, lingonberry: 14, raspberry: 12, stonebramble: 12, strawberry: 9, daphne: 6 },
      spot: random => { const angle = random() * Math.PI * 2, reach = (17 + random() * 14) * mountainScale * spurStretch(angle); return { x: mountain.x + Math.cos(angle) * reach, z: mountain.z + Math.sin(angle) * reach }; },
      // Round the lake, wherever there is scrub, clearing or grass between the water and the woods: wild strawberries and bilberries.
      lake: { patches: { strawberry: 26, blueberry: 22 }, spot: random => {
        for (let attempt = 0; attempt < 60; attempt++) {
          const angle = random() * Math.PI * 2, reach = 1.02 + random() * 0.55, x = lake.x + Math.cos(angle) * lake.rx * reach, z = lake.z + Math.sin(angle) * lake.rz * reach;
          const shore = shoreDistance(x, z);
          if (shore > 10 && shore < 32 && beachAmount(x, z) < 0.05 && habitatAt(x, z) !== 'dense' && streamDistance(x, z) > 2) return { x, z };
        }
        return { x: lake.x, z: lake.z + lake.rz + 6 };
      } },
      // Wild strawberry bushes line every footpath: the forest loop and the mountain trails.
      trail: { kind: 'strawberry', patches: 90, spot: random => {
        const lines: { x: number; z: number }[][] = [pathSamples, ...mountainTerrain.trails.map(route => route.samples)];
        const total = lines.reduce((sum, line) => sum + line.length, 0);
        let pick = Math.floor(random() * total), line = lines[0];
        for (const candidate of lines) { if (pick < candidate.length) { line = candidate; break; } pick -= candidate.length; }
        const at = Math.min(line.length - 1, pick), before = line[Math.max(0, at - 1)], after = line[Math.min(line.length - 1, at + 1)];
        const along = Math.hypot(after.x - before.x, after.z - before.z) || 1, side = random() < 0.5 ? -1 : 1, offset = 1.7 + random() * 1.4;
        return { x: line[at].x - (after.z - before.z) / along * side * offset, z: line[at].z + (after.x - before.x) / along * side * offset };
      } },
    });
    this.berries.scatter(randomGenerator(this.runSeed + 307));
    this.scene.add(this.berries.group);
  }

  private wildFruitBlockers: { desert: { x: number; z: number; r: number }[]; savanna: { x: number; z: number; r: number }[] } | null = null;

  /** What a wild fruit plant must keep clear of in the desert and the savanna, worked out from the same plans their flora is built from (the biomes themselves are built only when the walker nears). */
  private fruitBlockers(): NonNullable<typeof this.wildFruitBlockers> {
    if (this.wildFruitBlockers) return this.wildFruitBlockers;
    const desertRadius: Partial<Record<DesertSite['kind'], number>> = { thorn: 0.55, saxaul: 1.1, ephedra: 0.45, rock: 0.5, outcrop: 1.7, deadwood: 1 };
    const desertPlan = planDesertSites(groundHeight, randomGenerator(this.runSeed + 5501), (x, z) => oasisField(x, z) < 2.4);
    const veld = planSavannaSites(groundHeight, randomGenerator(this.runSeed + 5801));
    const savannaRadius = (site: SavannaSite): number => site.kind === 'baobab' ? site.scale * treeSpecs.baobab.trunk + 1.2 : site.kind === 'acacia' ? site.scale * treeSpecs.acacia.trunk + 0.9 : site.kind === 'rock' ? site.scale * 0.8 + 0.4 : site.kind === 'scrub' ? site.scale * 0.5 + 0.3 : 0;
    return this.wildFruitBlockers = {
      desert: desertPlan.filter(site => desertRadius[site.kind]).map(site => ({ x: site.x, z: site.z, r: site.scale * desertRadius[site.kind]! })),
      savanna: veld.filter(site => savannaRadius(site) > 0).map(site => ({ x: site.x, z: site.z, r: savannaRadius(site) })),
    };
  }

  /** True where the wild fruit of a dry biome may grow: on open, gently sloping ground clear of water, trees, shrubs and the biome's own flora. */
  private openForWildFruit(zone: 'desert' | 'savanna' | 'steppe', x: number, z: number): boolean {
    if (!inWorld(x, z, 10) || !this.fruitFlat(x, z)) return false;
    if (this.bushes.some(bush => Math.hypot(bush.x - x, bush.z - z) < bush.radius + 0.3) || this.treePositions.some(tree => Math.hypot(tree.x - x, tree.z - z) < 0.8)) return false;
    const clear = (list: { x: number; z: number; r: number }[]) => list.every(item => (item.x - x) ** 2 + (item.z - z) ** 2 > (item.r + 0.4) ** 2);
    if (zone === 'desert') return inDesertRect(x, z, 10) && desertAmount(x, z) > 0.85 && oasisField(x, z) > 3.2 && clear(this.fruitBlockers().desert);
    if (zone === 'savanna') return inSavannaRect(x, z, 8) && savannaAmount(x, z) > 0.9 && waterholes.every(hole => holeField(x, z, hole) > 1.4) && Math.hypot(x - termiteField.x, z - termiteField.z) > termiteField.radius && clear(this.fruitBlockers().savanna);
    return steppeAmount(x, z) > 0.6 && savannaAmount(x, z) < 0.2 && waterSurface(x, z) === undefined && spurDistance(x, z) > mountain.radius;
  }

  /** Ground gentle enough for a plant to stand on without looking planted on a slope. */
  private fruitFlat(x: number, z: number): boolean {
    return Math.abs(groundHeight(x + 0.8, z) - groundHeight(x - 0.8, z)) < 0.3 && Math.abs(groundHeight(x, z + 0.8) - groundHeight(x, z - 0.8)) < 0.3;
  }

  /** The berry plant the finder points at, unless a trunk or bush blocks the view. */
  berryTarget(camera: THREE.PerspectiveCamera): { plant: BerryPlant; distance: number } | null {
    const origin = camera.getWorldPosition(new THREE.Vector3()), direction = camera.getWorldDirection(new THREE.Vector3());
    const hit = this.berries?.aim(origin, direction);
    if (!hit) return null;
    const ray = new THREE.Raycaster(origin, direction, 0, hit.distance);
    return ray.intersectObjects(this.obstacles, false).length ? null : hit;
  }

  private buildWildlife(source: THREE.Group): void {
    const chin = splitRatChin(source);
    const bounds = new THREE.Box3().setFromObject(source);
    const center = bounds.getCenter(new THREE.Vector3());
    source.position.sub(new THREE.Vector3(center.x, bounds.min.y, center.z));
    this.ratTemplate = { source, chin };
    for (let index = 0; index < 9; index++) {
      const rodent = new THREE.Group();
      const body = source.clone();
      rodent.add(body);
      if (chin) rodent.userData.jaw = attachRatJaw(body, chin);
      rodent.scale.setScalar(2.1);
      rodent.position.set(7 + index * 5, groundHeight(7 + index * 5, 13 - index * 9), 13 - index * 9);
      this.scene.add(rodent);
      this.animals.push(rodent);
      this.wildlife.push({ kind: 'rodent', mesh: rodent, mood: 'idle', direction: new THREE.Vector3(0, 0, 1), phase: index, home: rodent.position.clone() });
    }
    const placements: { kind: Exclude<AnimalKind, 'rodent'>; x: number; z: number; cow?: boolean }[] = [
      ...Array.from({ length: animalPopulation.slug }, () => ({ kind: 'slug' as const, x: 0, z: 0 })),
      ...Array.from({ length: animalPopulation['orange-slug'] }, () => ({ kind: 'orange-slug' as const, x: 0, z: 0 })),
      ...Array.from({ length: animalPopulation.hare }, () => ({ kind: 'hare' as const, x: 0, z: 0 })),
      { kind: 'red-deer', x: -14, z: 6 }, { kind: 'red-deer', x: -61, z: 27 },
      { kind: 'roe-deer', x: 15, z: -17 }, { kind: 'roe-deer', x: 42, z: -48 }, { kind: 'roe-deer', x: -29, z: 60 },
      { kind: 'elk', x: 30, z: 35 }, { kind: 'elk', x: -45, z: -55 }, { kind: 'elk', x: 55, z: 62, cow: true }, { kind: 'elk-calf', x: 0, z: 0 }, { kind: 'elk-calf', x: 0, z: 0 },
      // Each sow comes with two piglets, placed right after her.
      ...[{ x: -9, z: -8 }, { x: 65, z: -9 }, { x: -68, z: -33 }].flatMap(({ x, z }) => [{ kind: 'wild-boar' as const, x, z }, { kind: 'boar-piglet' as const, x, z }, { kind: 'boar-piglet' as const, x, z }]),
      ...Array.from({ length: animalPopulation['red-fox'] }, () => ({ kind: 'red-fox' as const, x: 0, z: 0 })),
      ...Array.from({ length: animalPopulation['dark-fox'] }, () => ({ kind: 'dark-fox' as const, x: 0, z: 0 })),
      ...remoteDens,
      ...Array.from({ length: animalPopulation.squirrel }, () => ({ kind: 'squirrel' as const, x: 0, z: 0 })),
      ...Array.from({ length: animalPopulation.tortoise }, () => ({ kind: 'tortoise' as const, x: 0, z: 0 })),
      // Hoglets are placed after the adults and stay near the first two of them.
      ...Array.from({ length: animalPopulation.hedgehog }, () => ({ kind: 'hedgehog' as const, x: 0, z: 0 })),
      ...Array.from({ length: animalPopulation['hedgehog-juvenile'] }, () => ({ kind: 'hedgehog-juvenile' as const, x: 0, z: 0 })),
    ];
    const spawnRandom = randomGenerator(this.runSeed + 103);
    let remoteIndex = 0, sow: AnimalInstance | undefined, litter = 0, cow: AnimalInstance | undefined, calves = 0;
    const hedgehogs: AnimalInstance[] = []; let hoglets = 0;
    for (const [index, placement] of placements.entries()) {
      const mesh = createAnimal(placement.kind, { cow: placement.cow });
      if (placement.kind === 'wild-boar') litter = 0;
      const location: { x: number; z: number; bush?: Bush } = placement.kind === 'boar-piglet' && sow
        ? { x: sow.mesh.position.x + Math.sin(++litter * 2.4) * 1.1, z: sow.mesh.position.z + Math.cos(litter * 2.4) * 1.1, bush: sow.resting }
        : placement.kind === 'elk-calf' && cow
        ? { x: cow.mesh.position.x + Math.sin(++calves * 3.1) * 3, z: cow.mesh.position.z + Math.cos(calves * 3.1) * 3 }
        : placement.kind === 'hedgehog-juvenile' && hedgehogs.length
        ? this.hoglet(hedgehogs[hoglets++ % Math.min(2, hedgehogs.length)].mesh.position, spawnRandom)
        : placement.kind === 'hedgehog' && !hedgehogs.length ? this.hedgehogStart(spawnRandom)
        : isRemoteAnimal(placement.kind)
        ? remoteAnimalLocation(remoteIndex++, spawnRandom)
        : placement.kind === 'hare' && !this.wildlife.some(animal => animal.kind === 'hare')
          ? { x: 6 + spawnRandom() * 14, z: 8 + spawnRandom() * 8 }
          : this.animalLocation(placement.kind, spawnRandom);
      mesh.position.set(location.x, groundHeight(location.x, location.z), location.z);
      mesh.rotation.y = index * 1.7;
      mesh.userData.animalKind = placement.kind;
      this.scene.add(mesh);
      this.animals.push(mesh);
      const concealed = isRemoteAnimal(placement.kind);
      mesh.visible = !concealed;
      const instance: AnimalInstance = { kind: placement.kind, mesh, mood: concealed ? 'hidden' : 'idle', direction: new THREE.Vector3(0, 0, 1), phase: index * 1.7, home: mesh.position.clone(), resting: location.bush };
      if (placement.cow) cow = instance;
      if (placement.kind === 'wild-boar') sow = instance; else if (placement.kind === 'boar-piglet') instance.mother = sow;
      if (placement.kind === 'hedgehog') hedgehogs.push(instance);
      else if (placement.kind === 'hedgehog-juvenile') instance.mother = hedgehogs[(hoglets - 1) % Math.min(2, hedgehogs.length)];
      this.wildlife.push(instance);
    }
    for (const animal of this.wildlife.filter(item => item.kind === 'rodent')) {
      const location = this.animalLocation(animal.kind, spawnRandom);
      animal.mesh.position.set(location.x, groundHeight(location.x, location.z), location.z); animal.home.copy(animal.mesh.position); animal.resting = location.bush;
    }
    const usedPerches = new Set<THREE.Vector3>();
    for (const kind of Object.keys(birdSpecies) as (keyof typeof birdSpecies)[]) for (let index = 0; index < 2; index++) {
      const available = this.birdPerchPool().filter(perch => !usedPerches.has(perch.position));
      const mesh = createAnimal(kind), perch = available[Math.floor(spawnRandom() * available.length)];
      usedPerches.add(perch.position);
      mesh.position.copy(perch.position); mesh.rotation.y = spawnRandom() * Math.PI * 2; mesh.userData.animalKind = kind;
      this.scene.add(mesh); this.animals.push(mesh);
      this.wildlife.push({ kind, mesh, mood: 'idle', direction: new THREE.Vector3(0, 0, 1), phase: spawnRandom() * 6, home: perch.position.clone(), nextSongAt: this.elapsed + 1 + spawnRandom() * birdSongInterval * 3 });
    }
    (['robin', 'blackbird', 'great-tit'] as const).forEach((kind, index) => {
      const mesh = createAnimal(kind), spot = this.startBirdSpot(index, spawnRandom);
      mesh.position.copy(spot); mesh.rotation.y = spawnRandom() * Math.PI * 2; mesh.userData.animalKind = kind; mesh.userData.startBird = index;
      this.scene.add(mesh); this.animals.push(mesh);
      this.wildlife.push({ kind, mesh, mood: 'idle', direction: new THREE.Vector3(0, 0, 1), phase: spawnRandom() * 6, home: spot.clone(), nextSongAt: this.elapsed + 2 + spawnRandom() * 6 });
    });
    this.buildMountainWildlife();
    this.buildLakeside();
    this.buildInsects();
    this.buildAnthill();
    this.update(0, new THREE.Vector3(0, 0, 26));
  }

  /** Squirrels and birds of the mountain forest: they stay on its trees and flee only to its trees. */
  private mountainPerches(): { trunk: THREE.Vector3; position: THREE.Vector3 }[] {
    return (this.birdPerches.length ? this.birdPerches : this.perches).filter(perch => inMountainArea(perch.trunk.x, perch.trunk.z) && zoneAt(perch.trunk.x, perch.trunk.z) === 'forest');
  }

  private mountainSpot(random: () => number): { x: number; z: number } {
    for (let attempt = 0; attempt < 300; attempt++) {
      const angle = random() * Math.PI * 2, reach = (20 + random() * 14) * mountainScale * spurStretch(angle), x = mountain.x + Math.cos(angle) * reach, z = mountain.z + Math.sin(angle) * reach;
      if (zoneAt(x, z) !== 'forest' || !inWorld(x, z, 6) || streamDistance(x, z) < 2 || pathDistance(x, z) < 1.5 || this.blocksWander(new THREE.Vector3(x, 0, z))) continue;
      return { x, z };
    }
    return { x: mountain.x - 26 * mountainScale, z: mountain.z + 12 * mountainScale };
  }

  /** The desert's plants and animals: camels, scorpions, ground squirrels with burrows, monitors, agamas, tarantulas and beetles. */
  private savannaSites: SavannaSite[] = [];
  private savannaFlora: SavannaFlora | null = null;
  /** Antelope, giraffes, big cats, primates, birds and crocodiles of the savanna. */
  savannaLife: SavannaLife | null = null;
  termites: TermiteColony | null = null;
  dissection: Dissection | null = null;
  onSavannaSound?: (kind: AnimalKind, sound: string, distance: number, volume?: number) => void;
  private readonly savannaHooks: SavannaHooks = {
    advance: (animal, distance, delta) => advanceAnimalWarning(animal, distance, delta),
    cry: (animal, distance, first) => { if (first) this.disturbances++; },
    flee: animal => { this.discoveries.discover(animal); },
    discover: animal => { this.discoveries.discover(animal); },
    sound: (kind, sound, distance, volume) => this.onSavannaSound?.(kind, sound, distance, volume),
    caught: kind => { this.encounter ??= 'savanna'; this.encounterKind = kind; },
  };
  /** The savanna's acacias, baobabs, thorn scrub, grass and rocks; baobab and acacia trunks are solid. Then the termite field and the animals. */
  /** The insects, each at home in its own habitat: damselflies and dragonflies on stems by the river, pond and lake, butterflies and bees on the meadows' flowers, beetles on the wooded floor. */
  anthill: AntHill | null = null;
  beeTree: BeeTree | null = null;
  hornets: HornetNest | null = null;
  /** The binoculars lying on the lookout's rail (never carried off). */
  binoculars: THREE.Group | null = null;
  /** The point to aim at to pick them up, in world space. */
  /** Looking through binoculars from the platform, the rails, posts and roof are not drawn, so they never hide the eyrie; the floor stays. */
  setTowerSeeThrough(on: boolean): void {
    const tower = this.tower; if (!tower) return;
    tower.group.children.forEach((child, index) => { if (index !== 1) child.visible = !on; });
  }
  get binocularsPoint(): THREE.Vector3 | null { return this.binoculars ? this.binoculars.getWorldPosition(new THREE.Vector3()) : null; }

  /** A big old linden with a hollow full of wild bees, in the open ground within sight of the lookout tower and well clear of the eyrie. The hollow faces the tower. */
  private buildBeeTree(): void {
    const tower = this.tower, nest = this.eagles?.nestOrigin;
    if (!tower || !nest) return;
    const centre = tower.group.position, trunkRadius = 0.85;
    let best = null as { x: number; z: number; score: number; tilt: number } | null;
    // The watcher's eye on the platform; the tree stands within 15 m of the tower, with a clear line of sight to the hollow.
    const eye = new THREE.Vector3(centre.x, centre.y + tower.platformHeight + 1.55, centre.z);
    // The tree must lie across a span of rail, not behind a corner post: within ~28° of the middle of a wall (the ladder side is not used).
    const yaw = tower.group.rotation.y, cosYaw = Math.cos(yaw), sinYaw = Math.sin(yaw);
    for (const [room, aligned] of [[2.2, true], [1.2, true], [1.2, false]] as [number, boolean][]) {
      for (let step = 0; step < 24 * 6; step++) {
        const angle = (step % 24) / 24 * Math.PI * 2, reach = 9 + Math.floor(step / 24) * 1.2;
        const x = centre.x + Math.cos(angle) * reach, z = centre.z + Math.sin(angle) * reach;
        const nestGap = Math.hypot(x - nest.x, z - nest.z);
        if (aligned) {
          const lx = ((x - centre.x) * cosYaw - (z - centre.z) * sinYaw) / reach, lz = ((x - centre.x) * sinYaw + (z - centre.z) * cosYaw) / reach;
          if (Math.max(-lz, Math.abs(lx)) < 0.88) continue;
        }
        if (nestGap < 9 || !inWorld(x, z, 8) || inDesertRect(x, z, 6) || inSavannaRect(x, z, 6) || inSteppe(x, z, 6) || waterSurface(x, z) !== undefined || streamDistance(x, z) < 5 || shoreDistance(x, z) < 5 || pathDistance(x, z) < trunkRadius + 3.5) continue;   // never on a trail, with room to walk round the trunk
        let clear = Infinity;
        for (let index = 0; index < this.treePositions.length; index++) {
          const gap = Math.hypot(this.treePositions[index].x - x, this.treePositions[index].z - z) - (index < this.adultTreeCount ? this.treeRadii[index] : 0.2);
          if (gap < clear) clear = gap;
        }
        for (const bush of this.bushes) clear = Math.min(clear, Math.hypot(bush.x - x, bush.z - z) - bush.radius);
        if (clear < trunkRadius + room) continue;
        // How many trees (trunk and crown) stand in the way of the tower's view of it.
        let blockers = 0;
        for (let index = 0; index < this.adultTreeCount; index++) {
          const tree = this.treePositions[index], t = ((tree.x - centre.x) * (x - centre.x) + (tree.z - centre.z) * (z - centre.z)) / (reach * reach);
          if (t < 0.04 || t > 1.02) continue;
          if (Math.hypot(centre.x + (x - centre.x) * t - tree.x, centre.z + (z - centre.z) * t - tree.z) < this.treeRadii[index] + 3.2) blockers++;
        }
        const ground = groundHeight(x, z), tilt = Math.max(Math.abs(groundHeight(x + 1.5, z) - ground), Math.abs(groundHeight(x, z + 1.5) - ground));
        if (tilt > 0.35) continue;
        const score = -blockers * 6 - Math.abs(reach - 12) * 0.15 + Math.min(nestGap, 40) * 0.03 - tilt * 4 + Math.min(clear, 8) * 0.2;
        if (!best || score > best.score) best = { x, z, score, tilt };
      }
      if (best) break;
    }
    if (!best) return;
    const ground = groundHeight(best.x, best.z), hollow = Math.min(22, Math.max(5, tower.platformHeight - 0.5)), height = Math.max(10, hollow + 3.5);
    const site: BeeSite = { x: best.x, y: ground, z: best.z, facing: Math.atan2(centre.z - best.z, centre.x - best.x), height, hollow, trunkRadius, view: eye };
    const flower = (random: () => number): { x: number; z: number } => {
      let fallback = { x: best!.x + 25, z: best!.z };
      for (let attempt = 0; attempt < 30; attempt++) {
        const angle = random() * Math.PI * 2, reach = 14 + random() * 46, x = best!.x + Math.cos(angle) * reach, z = best!.z + Math.sin(angle) * reach;
        if (!inWorld(x, z, 4) || waterSurface(x, z) !== undefined) continue;
        fallback = { x, z };
        const habit = habitatAt(x, z);
        if (habit === 'meadow' || habit === 'sparse') return fallback;
      }
      return fallback;
    };
    tower.group.updateMatrixWorld(true);
    const local = tower.group.worldToLocal(new THREE.Vector3(site.x, ground, site.z)), spot = binocularsSpot(tower.floorHalf, tower.platformHeight + 1.02, { x: local.x, z: local.z });
    const binoculars = createBinocularsModel(); binoculars.position.set(spot.x, spot.y, spot.z); binoculars.rotation.y = spot.yaw; tower.group.add(binoculars); this.binoculars = binoculars;
    this.beeTree = new BeeTree(this.scene, site, { ground: groundHeight, flower }, randomGenerator(this.runSeed + 7411), this.treeModels.find(model => model.species === 'beech' && !model.young)?.parts);
    this.physics.createCollider(RAPIER.ColliderDesc.cylinder(height / 2, trunkRadius * 1.1).setTranslation(site.x, ground + height / 2, site.z));
    this.labels.add({ x: site.x, y: ground, z: site.z, kind: 'plant', reach: 30, text: plantNames.beeTree, parts: [{ y0: 0, y1: height, r: trunkRadius * 1.5 }] });
    for (const { spot, moving } of this.beeTree.labelSpots) { if (moving) this.labels.addMoving(spot); else this.labels.add(spot); }
    this.buildHornetNest(site);
    // Marked on the animal map.
    const marker = new THREE.Group(); marker.position.set(site.x, ground, site.z);
    const proxy = new THREE.Mesh(new THREE.CylinderGeometry(trunkRadius * 1.3, trunkRadius * 1.3, height, 8), new THREE.MeshBasicMaterial({ visible: false })); proxy.position.y = height / 2; marker.add(proxy);
    this.scene.add(marker);
    const animal = { kind: 'bee-tree', mesh: marker, mood: 'idle', direction: new THREE.Vector3(0, 0, 1), phase: 0, home: new THREE.Vector3(site.x, ground, site.z) } as unknown as AnimalInstance;
    this.wildlife.push(animal); this.animals.push(marker);
  }

  /** The hornets' nest: an earth mound with a ragged mouth beside a big tree in the woods some way from the bees' hollow; the hornets raid the hollow from it and forage over the whole wood, lake basin and mountain foot. */
  private buildHornetNest(bees: BeeSite): void {
    if (!this.beeTree) return;
    let best: { x: number; z: number; score: number; angle: number } | null = null;
    for (let index = 0; index < this.adultTreeCount; index++) {
      const tree = this.treePositions[index], treeRadius = this.treeRadii[index];
      if (treeRadius < 0.25 || !inWorld(tree.x, tree.z, 20) || inDesertRect(tree.x, tree.z, 6) || inSavannaRect(tree.x, tree.z, 6) || inSteppe(tree.x, tree.z, 6)) continue;
      const gap = Math.hypot(tree.x - bees.x, tree.z - bees.z);
      if (gap < 28 || gap > 62 || (zoneAt(tree.x, tree.z) ?? 'forest') !== 'forest' || streamDistance(tree.x, tree.z) < 6 || shoreDistance(tree.x, tree.z) < 8 || inBog(tree.x, tree.z, 6)) continue;
      const habit = habitatAt(tree.x, tree.z);
      if (habit !== 'woodland' && habit !== 'dense') continue;
      if (this.eagles && Math.hypot(this.eagles.nestOrigin.x - tree.x, this.eagles.nestOrigin.z - tree.z) < 25) continue;
      if (this.anthill && Math.hypot(this.anthill.site.x - tree.x, this.anthill.site.z - tree.z) < 12) continue;
      for (let step = 0; step < 8; step++) {
        const angle = (step / 8) * Math.PI * 2 + 0.2, reach = treeRadius + 0.5, x = tree.x + Math.cos(angle) * reach, z = tree.z + Math.sin(angle) * reach;
        if (waterSurface(x, z) !== undefined || pathDistance(x, z) < 4) continue;
        const ground = groundHeight(x, z), tilt = Math.max(Math.abs(groundHeight(x + 1, z) - ground), Math.abs(groundHeight(x, z + 1) - ground));
        if (tilt > 0.22) continue;
        let clear = Infinity;
        for (let other = 0; other < this.treePositions.length; other++) if (other !== index) clear = Math.min(clear, Math.hypot(this.treePositions[other].x - x, this.treePositions[other].z - z) - (other < this.adultTreeCount ? this.treeRadii[other] : 0.2));
        if (clear < 1.8) continue;
        const score = treeRadius * 3 - Math.abs(gap - 40) * 0.12 - tilt * 5 + Math.min(clear, 5) * 0.2 - Math.abs(pathDistance(x, z) - 12) * 0.03;
        if (!best || score > best.score) best = { x, z, score, angle };
      }
    }
    if (!best) return;
    const y = groundHeight(best.x, best.z);
    const surface = (x: number, z: number) => Math.max(groundHeight(x, z), waterSurface(x, z) ?? -Infinity);
    const valid = (x: number, z: number) => {
      if (!inWorld(x, z, 3) || inDesertRect(x, z, 0) || inSavannaRect(x, z, 0) || inSteppe(x, z, 0)) return false;
      const zone = zoneAt(x, z); return zone === null || zone === 'forest' || zone === 'shrub' || zone === 'meadow';
    };
    // Where the foragers range: the wood, the lake basin and the lower slopes and meadows round the mountain.
    const regions = [{ x: 0, z: 0, r: 95, weight: 4 }, { x: lake.x, z: lake.z, r: 60, weight: 2.5 }, { x: mountain.x, z: mountain.z, r: 120, weight: 3 }, { x: 50, z: -118, r: 30, weight: 1 }];
    this.hornets = new HornetNest(this.scene, { x: best.x, y, z: best.z, facing: best.angle }, this.beeTree, groundHeight, randomGenerator(this.runSeed + 7511), { surface, valid, regions });
    for (const { spot, moving } of this.hornets.labelSpots) { if (moving) this.labels.addMoving(spot); else this.labels.add(spot); }
    const marker = new THREE.Group(); marker.position.set(best.x, y, best.z);
    const proxy = new THREE.Mesh(new THREE.SphereGeometry(0.6, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); proxy.position.y = 0.2; marker.add(proxy);
    this.scene.add(marker);
    const animal = { kind: 'hornet-nest', mesh: marker, mood: 'idle', direction: new THREE.Vector3(0, 0, 1), phase: 0, home: new THREE.Vector3(best.x, y, best.z) } as unknown as AnimalInstance;
    this.wildlife.push(animal); this.animals.push(marker);
  }

  /** A big wood-ant hill against a large tree in a quiet stretch of forest, away from every animal's home, the stream, the path, the tower and the eyrie. */
  private buildAnthill(): void {
    const homes = this.wildlife.filter(animal => !isInsect(animal.kind) && !isColony(animal.kind)).map(animal => animal.home);
    const radius = 1.25, height = 0.85;
    let best: { site: AntSite; score: number } | null = null;
    for (let index = 0; index < this.adultTreeCount; index++) {
      const tree = this.treePositions[index], treeRadius = this.treeRadii[index];
      if (treeRadius < 0.3 || !inWorld(tree.x, tree.z, 30) || inDesertRect(tree.x, tree.z, 6) || inSavannaRect(tree.x, tree.z, 6) || inSteppe(tree.x, tree.z, 6)) continue;
      if ((zoneAt(tree.x, tree.z) ?? 'forest') !== 'forest' || streamDistance(tree.x, tree.z) < 14 || shoreDistance(tree.x, tree.z) < 14 || inBeaverClearing(tree.x, tree.z, 8) || inBog(tree.x, tree.z, 8)) continue;
      const habit = habitatAt(tree.x, tree.z), trail = pathDistance(tree.x, tree.z), start = Math.hypot(tree.x, tree.z - 26);
      if ((habit !== 'woodland' && habit !== 'dense') || trail < 7 || trail > 40 || start < 20 || start > 110) continue;
      let homeGap = Infinity;
      for (const home of homes) homeGap = Math.min(homeGap, Math.hypot(home.x - tree.x, home.z - tree.z));
      if (homeGap < 6) continue;
      if (this.tower && Math.hypot(this.tower.group.position.x - tree.x, this.tower.group.position.z - tree.z) < 20) continue;
      if (this.eagles && Math.hypot(this.eagles.nestOrigin.x - tree.x, this.eagles.nestOrigin.z - tree.z) < 25) continue;
      // The sunny side of the trunk with the most open ground around the mound.
      for (let step = 0; step < 12; step++) {
        const angle = (step / 12) * Math.PI * 2, reach = treeRadius + radius * 0.8;
        const x = tree.x + Math.cos(angle) * reach, z = tree.z + Math.sin(angle) * reach;
        let clear = Infinity;
        for (let other = 0; other < this.treePositions.length; other++) {
          if (other === index) continue;
          const gap = Math.hypot(this.treePositions[other].x - x, this.treePositions[other].z - z) - (other < this.adultTreeCount ? this.treeRadii[other] : 0.2);
          if (gap < clear) clear = gap;
        }
        for (const bush of this.bushes) clear = Math.min(clear, Math.hypot(bush.x - x, bush.z - z) - bush.radius);
        if (clear < radius + 0.35) continue;
        const ground = groundHeight(x, z), tilt = Math.max(Math.abs(groundHeight(x + 1.3, z) - ground), Math.abs(groundHeight(x, z + 1.3) - ground));
        if (tilt > 0.3 || waterSurface(x, z) !== undefined) continue;
        const sun = -Math.cos(angle - Math.PI / 2) * 0.5;   // south side (+z) is the sunny side
        const score = treeRadius * 6 + Math.min(homeGap, 40) * 0.5 - Math.abs(start - 55) * 0.05 - tilt * 6 + sun + Math.min(clear, 6) * 0.3;
        if (!best || score > best.score) best = { site: { x, y: ground, z, radius, height, treeAngle: Math.atan2(tree.z - z, tree.x - x) }, score };
      }
    }
    if (!best) return;
    const site = best.site;
    const blocked = (x: number, z: number): boolean => {
      if (waterSurface(x, z) !== undefined || streamDistance(x, z) < 0.6 || !inWorld(x, z, 2)) return true;
      for (let index = 0; index < this.treePositions.length; index++) {
        const tree = this.treePositions[index], gap = Math.hypot(tree.x - x, tree.z - z) - (index < this.adultTreeCount ? this.treeRadii[index] : 0.15);
        if (gap < 0.25) return true;
      }
      return this.bushes.some(bush => Math.hypot(bush.x - x, bush.z - z) < bush.radius * 0.8 + 0.2);
    };
    const trails = planAntTrails(site, { ground: groundHeight, blocked }, randomGenerator(this.runSeed + 7311));
    this.anthill = new AntHill(this.scene, site, trails, groundHeight, randomGenerator(this.runSeed + 7312));
    this.physics.createCollider(RAPIER.ColliderDesc.cylinder(height * 0.5, radius * 0.8).setTranslation(site.x, site.y + height * 0.5, site.z));
    this.labels.add({ x: site.x, y: site.y, z: site.z, kind: 'plant', reach: 18, text: plantNames.anthill, parts: [{ y0: 0, y1: height, r: radius * 1.3 }] });
    for (const trail of trails) trail.points.forEach((point, index) => { if (index > 4 && index % 3 === 0) this.labels.add({ x: point.x, y: point.y, z: point.z, kind: 'plant', reach: 4, text: plantNames.antTrail, parts: [{ y0: -0.05, y1: 0.1, r: 0.3 }] }); });
    // Marked on the animal map.
    const marker = new THREE.Group(); marker.position.set(site.x, site.y, site.z);
    const proxy = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.15, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); proxy.position.y = height * 0.4; marker.add(proxy);
    this.scene.add(marker);
    const animal = { kind: 'ant-hill', mesh: marker, mood: 'idle', direction: new THREE.Vector3(0, 0, 1), phase: 0, home: new THREE.Vector3(site.x, site.y, site.z) } as unknown as AnimalInstance;
    this.wildlife.push(animal); this.animals.push(marker);
  }

  private buildInsects(): void {
    const free = (x: number, z: number, margin = 0.5) => inWorld(x, z, 4) && !inDesertRect(x, z, 4) && !inSavannaRect(x, z, 4) && !inSteppe(x, z, 4) && !this.treePositions.some(tree => Math.hypot(x - tree.x, z - tree.z) < margin);
    const accepts = (habitat: 'water' | 'meadow' | 'wood' | 'steppe', x: number, z: number): boolean => {
      if (habitat === 'steppe') return inWorld(x, z, 4) && steppeAmount(x, z) > 0.5 && savannaAmount(x, z) < 0.2 && waterSurface(x, z) === undefined && spurDistance(x, z) > mountain.radius && !this.treePositions.some(tree => Math.hypot(x - tree.x, z - tree.z) < 0.5);
      if (!free(x, z)) return false;
      const wet = waterSurface(x, z) !== undefined, edge = streamDistance(x, z);
      if (habitat === 'water') return !wet && edge > 0.3 && edge < 4.5;
      if (wet || edge < 1.5) return false;
      const habit = habitatAt(x, z);
      return habitat === 'meadow' ? habit === 'meadow' || (habit === 'sparse' && pathDistance(x, z) < 6) : habit === 'woodland' || habit === 'dense';
    };
    const meadowPatches = [...meadows, { x: lake.x + lake.rx * 0.9, z: lake.z + lake.rz * 0.9, radius: 24 }];
    this.insects = new InsectLife(this.scene, {
      ground: groundHeight, water: waterSurface,
      spot: (habitat, random, near, radius = 10) => {
        for (let attempt = 0; attempt < 60; attempt++) {
          let x: number, z: number;
          if (near) { const angle = random() * Math.PI * 2, reach = Math.sqrt(random()) * radius; x = near.x + Math.cos(angle) * reach; z = near.z + Math.sin(angle) * reach; }
          else if (habitat === 'meadow') { const patch = meadowPatches[Math.floor(random() * meadowPatches.length)], angle = random() * Math.PI * 2, reach = Math.sqrt(random()) * patch.radius; x = patch.x + Math.cos(angle) * reach; z = patch.z + Math.sin(angle) * reach; }
          else if (habitat === 'water') {
            // By the river, the pond or the lake.
            const pick = random();
            if (pick < 0.5) { z = (random() - 0.5) * 180; x = streamCenter(z) + (random() < 0.5 ? -1 : 1) * (riverHalfWidth(z) + 0.5 + random() * 2.5); }
            else if (pick < 0.75) { const angle = random() * Math.PI * 2; x = pond.x + Math.cos(angle) * (pond.rx + 0.5 + random() * 2.5); z = pond.z + Math.sin(angle) * (pond.rz + 0.5 + random() * 2.5); }
            else { const angle = random() * Math.PI * 2, reach = shoreRadius(angle) + 0.5 + random() * 3; x = lake.x + Math.cos(angle) * reach; z = lake.z + Math.sin(angle) * reach; }
          } else if (habitat === 'steppe') { x = steppe.x0 + random() * (steppe.x1 - steppe.x0); z = steppe.z0 + random() * (steppe.z1 - steppe.z0); }
          else { x = (random() - 0.5) * 170; z = (random() - 0.5) * 170; }
          if (accepts(habitat, x, z)) return { x, z };
        }
        return null;
      },
    }, randomGenerator(this.runSeed + 9101));
    for (const animal of this.insects.animals) { this.wildlife.push(animal); this.animals.push(animal.mesh); }
  }

  // --- Biomes that are built when the walker comes near and taken down again when they leave -------------------------------------------------
  // Each one is a long way from the start, and its meshes and textures are a large share of the page's memory, so it is only kept while it can be reached.
  private assetLoader: GLTFLoader | null = null;
  private biomeTimer = 0;
  private readonly biomes: Biome[] = this.defineBiomes();
  /** The steppe's ground squirrel and bustard scans are also the desert's squirrel, so they stay loaded while either biome is built. */
  private readonly steppeModelUsers = new Set<string>();
  private steppeModels: Promise<void> | null = null;

  private useSteppeModels(user: string, loader: GLTFLoader): Promise<void> {
    this.steppeModelUsers.add(user);
    return this.steppeModels ??= loadSteppeModels(loader).catch(error => { this.steppeModels = null; throw error; });
  }
  private dropSteppeModels(user: string): void {
    this.steppeModelUsers.delete(user);
    if (!this.steppeModelUsers.size) { this.steppeModels = null; unloadSteppeModels(); }
  }

  private defineBiomes(): Biome[] {
    const make = (spec: Pick<Biome, 'name' | 'loadRange' | 'keepRange' | 'distance' | 'load' | 'unload' | 'build' | 'clear' | 'census'>): Biome => ({ ...spec, content: null, loading: false, retryAt: 0, found: [] });
    return [
      make({
        name: 'savanna', loadRange: 110, keepRange: 190, distance: position => rectDistance(position, savanna),
        load: async loader => { await Promise.all([loadSavannaTrees(loader).catch(() => undefined), loadSavannaRigs(loader).catch(() => undefined), loadTermiteModels(loader).catch(() => undefined)]); },
        unload: () => { unloadSavannaTrees(); unloadSavannaQuadModels(); unloadSavannaBirdModels(); unloadTermiteModels(); },
        build: () => { this.buildSavanna(); this.buildSavannaLabels(); this.savannaFlora?.setGrassDensity(this.lowQuality ? 0.35 : 1); },
        clear: () => { this.savannaFlora = null; this.savannaLife = null; this.termites = null; this.dissection = null; this.savannaSites = []; },
        census: () => savannaPlans.flatMap(plan => Object.entries(plan.members)),
      }),
      make({
        name: 'desert', loadRange: 70, keepRange: 150, distance: position => rectDistance(position, desert),
        load: async loader => { await Promise.all([this.useSteppeModels('desert', loader), loadDesertModels(loader), loadDesertCritters(loader), loadDesertRemains(loader)]); },
        unload: () => { unloadDesertModels(); unloadDesertCritters(); unloadDesertRemains(); this.dropSteppeModels('desert'); },
        build: () => { this.buildDesert(); this.buildDesertLabels(); },
        clear: () => { this.desertLife = null; this.tumbleweeds = null; this.desertSites = []; },
        census: () => Object.entries(desertPopulation),
      }),
      make({
        name: 'steppe', loadRange: 90, keepRange: 170, distance: position => rectDistance(position, steppe),
        load: async loader => { await this.useSteppeModels('steppe', loader); },
        unload: () => this.dropSteppeModels('steppe'),
        build: () => this.buildSteppe(),
        clear: () => { this.steppeLife = null; },
        census: () => Object.entries(steppePopulation),
      }),
      make({
        name: 'highland', loadRange: 90, keepRange: 170, distance: position => Math.max(0, spurDistance(position.x, position.z) - mountain.radius),
        load: async loader => { await loadHighlandModels(loader); },
        unload: () => unloadHighlandModels(),
        build: () => this.buildHighland(),
        clear: () => { this.highland = null; },
        census: () => Object.entries(highlandPopulation),
      }),
    ];
  }

  /** How many animals of each kind live in the world, counting those of biomes that are not built at the moment, so the tally never changes with where the walker stands. */
  animalCensus(): Map<AnimalKind, number> {
    const counts = new Map<AnimalKind, number>();
    for (const animal of this.wildlife) counts.set(animal.kind, (counts.get(animal.kind) ?? 0) + 1);
    for (const biome of this.biomes) if (!biome.content) for (const [kind, count] of biome.census()) counts.set(kind as AnimalKind, (counts.get(kind as AnimalKind) ?? 0) + count);
    return counts;
  }
  /**
   * Stand-ins for the animals of biomes that are not built at the moment, so the animal map still shows them. Their real spots are only chosen when the biome is
   * built, so these are deterministic guesses inside the biome (savanna: one patch per herd, pride or flock).
   */
  unbuiltAnimals(): { kind: AnimalKind; x: number; z: number }[] {
    const out: { kind: AnimalKind; x: number; z: number }[] = [];
    const unit = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
    const rectSpot = (rect: { x0: number; x1: number; z0: number; z1: number }, a: number, b: number) => ({ x: rect.x0 + 12 + unit(a, b) * (rect.x1 - rect.x0 - 24), z: rect.z0 + 12 + unit(b, a + 7) * (rect.z1 - rect.z0 - 24) });
    for (const biome of this.biomes) {
      if (biome.content) continue;
      if (biome.name === 'savanna') {
        savannaPlans.forEach((plan, id) => {
          const centre = rectSpot(savanna, id + 1, 3);
          let index = 0;
          for (const [kind, count] of Object.entries(plan.members)) for (let n = 0; n < (count ?? 0); n++, index++) out.push({ kind: kind as AnimalKind, x: centre.x + (unit(id, index) - 0.5) * 14, z: centre.z + (unit(index, id + 5) - 0.5) * 14 });
        });
      } else {
        let slot = 0;
        for (const [kind, count] of biome.census()) {
          slot++;
          for (let n = 0; n < count; n++) {
            if (biome.name === 'highland') { const angle = unit(slot, n) * Math.PI * 2, reach = mountain.radius * (0.3 + unit(n, slot) * 0.6) * spurStretch(angle); out.push({ kind: kind as AnimalKind, x: mountain.x + Math.cos(angle) * reach, z: mountain.z + Math.sin(angle) * reach }); }
            else { const spot = rectSpot(biome.name === 'desert' ? desert : steppe, slot, n + 1); out.push({ kind: kind as AnimalKind, x: spot.x, z: spot.z }); }
          }
        }
      }
    }
    return out;
  }
  /** Stand-ins for the droppings of unbuilt biomes (three per kind, as when built), at estimated spots among that kind's stand-in animals, for the droppings map. */
  unbuiltDroppings(): ForestWorld['droppings'] {
    const byKind = new Map<AnimalKind, { x: number; z: number }[]>(), out: ForestWorld['droppings'] = [];
    for (const stand of this.unbuiltAnimals()) { const list = byKind.get(stand.kind); if (list) list.push(stand); else byKind.set(stand.kind, [stand]); }
    for (const [kind, list] of byKind) {
      const spec = droppingFor(kind);
      if (!spec) continue;
      const text = droppingText({ en: animalNames[kind].english, ru: animalNames[kind].russian }, spec);
      for (let index = 0; index < 3; index++) { const home = list[Math.floor(index * list.length / 3) % list.length]; out.push({ kind, x: home.x + 1.5 + index, z: home.z - 1.5 + index, text }); }
    }
    return out;
  }
  get animalTotal(): number { let total = 0; for (const count of this.animalCensus().values()) total += count; return total; }

  private manageBiomes(position: THREE.Vector3): void {
    for (const biome of this.biomes) {
      const distance = biome.distance(position);
      if (!biome.content && !biome.loading && distance < biome.loadRange && this.elapsed >= biome.retryAt) void this.loadBiome(biome);
      else if (biome.content && distance > biome.keepRange) this.unloadBiome(biome);
    }
  }

  /** Runs `build` and returns everything it put into the world, so that `releaseBiome` can take it out again. */
  private captureBiome(build: () => void): BiomeContent {
    const sceneBefore = new Set(this.scene.children), wildlifeBefore = this.wildlife.length, droppingsBefore = this.droppings.length, tracksBefore = this.trackTrails.length;
    const colliders: RAPIER.Collider[] = [], labels: LabelSpot[] = [];
    const create = this.physics.createCollider;
    this.physics.createCollider = ((description: RAPIER.ColliderDesc, parent?: RAPIER.RigidBody) => { const collider = create.call(this.physics, description, parent); colliders.push(collider); return collider; }) as typeof create;
    this.labels.record(labels);
    try { build(); } finally { this.labels.record(null); delete (this.physics as { createCollider?: unknown }).createCollider; }
    return { roots: this.scene.children.filter(child => !sceneBefore.has(child)), colliders, labels, animals: this.wildlife.slice(wildlifeBefore), droppings: this.droppings.slice(droppingsBefore), tracks: this.trackTrails.slice(tracksBefore) };
  }

  private releaseBiome(content: BiomeContent): void {
    const gone = new Set<AnimalInstance>(content.animals), meshes = new Set<THREE.Object3D>(content.animals.map(animal => animal.mesh));
    for (const root of content.roots) { this.scene.remove(root); disposeTree(root); }
    for (const collider of content.colliders) { try { this.physics.removeCollider(collider, false); } catch { /* already gone */ } }
    this.labels.remove(content.labels);
    const droppings = new Set(content.droppings), tracks = new Set(content.tracks);
    this.droppings.splice(0, this.droppings.length, ...this.droppings.filter(item => !droppings.has(item)));
    this.trackTrails.splice(0, this.trackTrails.length, ...this.trackTrails.filter(item => !tracks.has(item)));
    this.wildlife.splice(0, this.wildlife.length, ...this.wildlife.filter(animal => !gone.has(animal)));
    this.animals.splice(0, this.animals.length, ...this.animals.filter(mesh => !meshes.has(mesh)));
  }

  private async loadBiome(biome: Biome): Promise<void> {
    const loader = this.assetLoader; if (!loader) return;
    biome.loading = true;
    try {
      await biome.load(loader);
      // The walker may have turned back while the meshes were coming in.
      if (biome.distance(this.lastViewPosition) >= biome.keepRange) { biome.unload(); return; }
      biome.content = this.captureBiome(() => {
        const before = this.wildlife.length;
        biome.build();
        // Droppings and footprints lie near the places where each animal lives, so they are laid with the animals.
        const animals = this.wildlife.slice(before);
        this.buildDroppings(animals, 7331 + this.biomes.indexOf(biome) * 31, false); this.buildTracks(animals, 9419 + this.biomes.indexOf(biome) * 31);
      });
      // Animals found on an earlier visit are found again: the new animal of the same place in the order takes over the old one's tick.
      biome.found.forEach((old, index) => {
        const animal = biome.content!.animals[index];
        if (!old || !animal || animal.kind !== old.kind || !this.discoveries.individuals.has(old)) return;
        this.discoveries.individuals.delete(old); this.discoveries.individuals.add(animal); animal.mesh.userData.discovered = true;
      });
      biome.found = [];
    } catch (error) {
      console.warn(`The ${biome.name} could not be loaded; trying again later.`, error);
      biome.unload(); biome.retryAt = this.elapsed + 20;
    } finally { biome.loading = false; }
  }

  private unloadBiome(biome: Biome): void {
    const content = biome.content; if (!content) return;
    this.releaseBiome(content);
    // An animal that was found keeps its place in the score, but only as an empty stand-in: its mesh goes with the rest.
    biome.found = content.animals.map(animal => {
      if (!this.discoveries.individuals.has(animal)) return undefined;
      const ghost = new THREE.Group(); ghost.visible = false; ghost.position.copy(animal.mesh.position); ghost.userData.animalKind = animal.kind; ghost.userData.discovered = true;
      animal.mesh = ghost; return animal;
    });
    biome.content = null; biome.clear(); biome.unload();
  }

  private buildDesertLabels(): void {
    const desertSize = { thorn: [0.7, 0.5], saxaul: [2.2, 1.3], ephedra: [0.9, 0.55], tumbleweed: [0.6, 0.45], grass: [0.5, 0.3] } as const;
    for (const site of this.desertSites) {
      if (site.kind === 'bones') { const spot = remainLabel(site); if (spot) this.labels.add(spot); continue; }
      // Tumbleweeds move, so they are labelled by `Tumbleweeds` itself.
      if (site.kind !== 'thorn' && site.kind !== 'saxaul' && site.kind !== 'ephedra' && site.kind !== 'grass') continue;
      const [height, radius] = desertSize[site.kind];
      this.labels.add({ x: site.x, y: site.y, z: site.z, kind: 'plant', reach: site.kind === 'saxaul' ? 10 : 6, text: plantNames[site.kind], parts: [{ y0: 0, y1: height * site.scale, r: radius * site.scale }] });
    }
    const openSand = (x: number, z: number) => inDesertRect(x, z, 8) && desertAmount(x, z) > 0.85;
    this.tumbleweeds = new Tumbleweeds(this.scene, this.desertSites, { ground: terrainGround, open: openSand }, randomGenerator(this.runSeed + 5507), this.labels, { ...plantNames.tumbleweed });
  }

  private buildSavannaLabels(): void {
    const veldSize = { rock: [0.5, 0.6], acacia: [1.5, 0.9], baobab: [1.85, 0.5], scrub: [1.1, 0.9], grass: [0.4, 0.14] } as const, veldNames = { rock: plantNames.veldrock, acacia: plantNames.acacia, baobab: plantNames.baobab, scrub: plantNames.scrub, grass: plantNames.veldgrass } as const;
    this.savannaSites.forEach((site, index) => {
      // Every fortieth grass tuft is named: enough to be found by looking at the grass, few enough to stay cheap.
      if ((site.kind === 'rock' && site.scale < 0.8) || site.kind === 'grassLow' || (site.kind === 'grass' && index % 40)) return;
      const [height, radius] = veldSize[site.kind];
      this.labels.add({ x: site.x, y: site.y, z: site.z, kind: 'plant', reach: site.kind === 'baobab' ? 16 : site.kind === 'acacia' ? 11 : 6, text: veldNames[site.kind], parts: [{ y0: 0, y1: height * site.scale, r: radius * site.scale }] });
    });
  }

  private buildSavanna(): void {
    this.savannaSites = planSavannaSites(groundHeight, randomGenerator(this.runSeed + 5801));
    const flora = this.savannaFlora = buildSavannaFlora(this.scene, this.savannaSites, this.runSeed + 93);
    const solid = (tree: { x: number; z: number; r: number; height: number }) => {
      const ground = groundHeight(tree.x, tree.z);
      this.physics.createCollider(RAPIER.ColliderDesc.cylinder(tree.height / 2, tree.r).setTranslation(tree.x, ground + tree.height / 2, tree.z));
    };
    flora.colliders.forEach(solid);
    const obstacles = new Map<number, { x: number; z: number; r: number }[]>();
    const cellOf = (x: number, z: number) => Math.floor(x / 10) * 10007 + Math.floor(z / 10);
    const addObstacle = (x: number, z: number, r: number) => { for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const key = cellOf(x + dx * 10, z + dz * 10); (obstacles.get(key) ?? obstacles.set(key, []).get(key)!).push({ x, z, r }); } };
    flora.colliders.forEach(tree => addObstacle(tree.x, tree.z, tree.r + 1.2));
    // The termite field.
    // A mound (or its trails) must clear every tree's crown, not just its trunk: acacia crowns spread about 0.9 m per unit of scale, baobabs' 1.2 m.
    const crowns = this.savannaSites.filter(site => site.kind === 'acacia' || site.kind === 'baobab').map(site => ({ x: site.x, z: site.z, r: site.scale * (site.kind === 'baobab' ? 1.2 : 0.9) + 2.4 }));
    const bare = (x: number, z: number) => inSavannaRect(x, z, 10) && waterholes.every(hole => holeField(x, z, hole) > 1.6) && crowns.every(crown => Math.hypot(x - crown.x, z - crown.z) > crown.r);
    const mounds = planMounds(groundHeight, bare, randomGenerator(this.runSeed + 6101));
    const trails = planTrails(mounds, groundHeight, bare, randomGenerator(this.runSeed + 6103));
    this.termites = new TermiteColony(this.scene, mounds, trails, randomGenerator(this.runSeed + 6107));
    for (const mound of mounds) {
      const radius = moundRadius * mound.scale, height = moundHeight * mound.scale;
      this.physics.createCollider(RAPIER.ColliderDesc.cylinder(height / 2, radius).setTranslation(mound.x, mound.y + height / 2, mound.z)); addObstacle(mound.x, mound.z, radius + 1.4);
      this.labels.add({ x: mound.x, y: mound.y, z: mound.z, kind: 'plant', reach: 20, text: plantNames.termiteMound, parts: [{ y0: 0, y1: height, r: radius * 1.5 }] });
    }
    trails.forEach(trail => trail.points.forEach((point, index) => { if (index % 2 === 0) this.labels.add({ x: point.x, y: point.y, z: point.z, kind: 'plant', reach: 5, text: plantNames.termites, parts: [{ y0: -0.05, y1: 0.12, r: 0.45 }] }); }));
    // One mound stands cut in half, its section turned toward the middle of the field.
    for (let attempt = 0; attempt < 40 && !this.dissection; attempt++) {
      const angle = 3.1 + attempt * 0.4, x = termiteField.x + Math.cos(angle) * (termiteField.radius + 8), z = termiteField.z + Math.sin(angle) * (termiteField.radius + 8);
      if (!bare(x, z) || mounds.some(mound => Math.hypot(mound.x - x, mound.z - z) < 9)) continue;
      this.dissection = buildDissection(this.scene, { x, z, y: groundHeight(x, z), scale: 1.7, yaw: Math.atan2(termiteField.x - x, termiteField.z - z), }, Math.atan2(termiteField.x - x, termiteField.z - z)) ?? null;
      if (this.dissection) {
        const half = moundRadius * 1.7;
        this.physics.createCollider(RAPIER.ColliderDesc.cylinder(moundHeight * 1.7 / 2, half).setTranslation(x, groundHeight(x, z) + moundHeight * 1.7 / 2, z)); addObstacle(x, z, half + 3);
        this.labels.add({ x, y: groundHeight(x, z), z, kind: 'plant', reach: 14, text: plantNames.termiteSection, parts: [{ y0: 0, y1: moundHeight * 1.7, r: half * 2.4 }] });
      }
    }
    const blocked = (x: number, z: number) => (obstacles.get(cellOf(x, z)) ?? []).some(item => Math.hypot(x - item.x, z - item.z) < item.r);
    const dryGround = (x: number, z: number) => inSavannaRect(x, z, 8) && savannaAmount(x, z) > 0.75 && waterholes.every(hole => holeField(x, z, hole) > 1.18) && !blocked(x, z);
    const field: SavannaField = {
      ground: terrainGround, walkable: dryGround,
      spot: random => { for (let attempt = 0; attempt < 200; attempt++) { const x = savanna.x0 + 20 + random() * (savanna.x1 - savanna.x0 - 40), z = savanna.z0 + 20 + random() * (savanna.z1 - savanna.z0 - 40); if (dryGround(x, z)) return { x, z }; } return { x: savanna.x0 + 150, z: savanna.z0 + 150 }; },
      holeAt: savannaHoleAt,
      shore: (random, index, reach) => {
        const hole = waterholes[index], angle = random() * Math.PI * 2, wobble = 1 + Math.sin(angle * 3 + hole.x) * 0.09 + Math.sin(angle * 7 + 1) * 0.04;
        const lx = Math.cos(angle) * wobble * hole.rx, lz = Math.sin(angle) * wobble * hole.rz, gx = lx / (hole.rx * hole.rx), gz = lz / (hole.rz * hole.rz), gl = Math.hypot(gx, gz) || 1;
        const px = lx + gx / gl * reach, pz = lz + gz / gl * reach, cos = Math.cos(hole.tilt), sin = Math.sin(hole.tilt);
        const x = hole.x + px * cos - pz * sin, z = hole.z + px * sin + pz * cos;
        return { x, z, face: Math.atan2(hole.x - x, hole.z - z) };
      },
      trees: this.savannaSites.filter(site => site.kind === 'acacia' || site.kind === 'baobab').map(site => ({ x: site.x, z: site.z, r: site.scale * treeSpecs[site.kind as 'acacia' | 'baobab'].trunk, height: site.scale * treeSpecs[site.kind as 'acacia' | 'baobab'].height, kind: site.kind as 'acacia' | 'baobab' })),
      mounds: mounds.map(mound => ({ x: mound.x, z: mound.z, height: moundHeight * mound.scale, radius: moundRadius * mound.scale })),
      waterSurface: savannaWaterSurface, holes: waterholes.map(hole => ({ x: hole.x, z: hole.z, rx: hole.rx, rz: hole.rz })),
    };
    this.savannaLife = new SavannaLife(this.scene, field, randomGenerator(this.runSeed + 6201), kind => buildSavannaRig(kind));
    for (const animal of this.savannaLife.animals) { this.wildlife.push(animal); this.animals.push(animal.mesh); }
  }

  private buildDesert(): void {
    const open = (x: number, z: number) => inDesertRect(x, z, 8) && desertAmount(x, z) > 0.85;
    const flora = planDesertSites(groundHeight, randomGenerator(this.runSeed + 5501), (x, z) => oasisField(x, z) < 2.4);
    buildDesertFlora(this.scene, flora, this.runSeed + 91);
    buildDesertRemains(this.scene, flora, groundHeight);
    this.desertSites = flora;
    const oasisSites = planOasis(groundHeight, randomGenerator(this.runSeed + 5601)), oasisSolid = oasisColliders(oasisSites);
    buildOasis(this.scene, oasisSites, groundHeight, this.runSeed + 5603);
    this.buildOasisLabels(oasisSites);
    for (const item of oasisSolid) this.physics.createCollider(RAPIER.ColliderDesc.cylinder(1.2, item.r).setTranslation(item.x, groundHeight(item.x, item.z) + 1.2, item.z));
    // Shrubs, stones, dead wood and outcrops are in the way of running animals: they go round them instead of through.
    const plantRadius: Partial<Record<DesertSite['kind'], number>> = { thorn: 0.42, saxaul: 0.5, ephedra: 0.38, grass: 0.26, deadwood: 0.5, rock: 0.34, outcrop: 1.0 }, plantCells = new Map<number, { x: number; z: number; r: number }[]>();
    const plantCell = (x: number, z: number) => Math.floor(x / 3) * 100003 + Math.floor(z / 3);
    for (const site of flora) { const r = (plantRadius[site.kind] ?? 0) * site.scale; if (r > 0) for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const key = plantCell(site.x + dx * 3, site.z + dz * 3); (plantCells.get(key) ?? plantCells.set(key, []).get(key)!).push({ x: site.x, z: site.z, r }); } }
    const onPlant = (x: number, z: number) => (plantCells.get(plantCell(x, z)) ?? []).some(item => Math.hypot(x - item.x, z - item.z) < item.r);
    const dry = (x: number, z: number) => open(x, z) && oasisField(x, z) > 1.04 && !oasisSolid.some(item => Math.hypot(x - item.x, z - item.z) < item.r + 0.5) && !onPlant(x, z);
    this.desertLife = new DesertLife(this.scene, {
      ground: terrainGround, walkable: dry, drink: drinkingSpot, trough: { x: oasisTrough.x, z: oasisTrough.z, spot: troughSpot },
      water: (x, z) => oasisField(x, z) < 0.985 ? oasisSurface() : overTroughWater(x, z) ? groundHeight(oasisTrough.x, oasisTrough.z) - 0.04 + troughWaterHeight : undefined,
      // A drinking animal may wade into the shallow edge of the pond and walk right up to the trough, but not through the well, the hitching post or the trees.
      wade: (x, z) => open(x, z) && !oasisSolid.some(item => (item.x === oasisTrough.x && item.z === oasisTrough.z ? troughDistance(x, z) < 0.55 : Math.hypot(x - item.x, z - item.z) < item.r + 0.4)) && (oasisField(x, z) > 0.72 || troughDistance(x, z) < 6),
      spot: random => {
        for (let attempt = 0; attempt < 200; attempt++) { const x = desert.x0 + 20 + random() * (desert.x1 - desert.x0 - 40), z = desert.z0 + 12 + random() * (desert.z1 - desert.z0 - 24); if (open(x, z)) return { x, z }; }
        return { x: 200, z: 20 };
      },
    }, randomGenerator(this.runSeed + 5503));
    for (const animal of this.desertLife.animals) { this.wildlife.push(animal); this.animals.push(animal.mesh); }
    this.droplets = new Droplets(this.scene);
  }

  /** Names for what stands round the oasis, so each plant and fitting can be looked at. */
  private buildOasisLabels(sites: ReturnType<typeof planOasis>): void {
    const size = { palm: [7.5, 0.5], poplar: [5.5, 1.2], oleaster: [3.5, 1.0], tamarisk: [2.2, 0.9], reed: [2.2, 0.45], grass: [0.4, 0.3] } as const;
    sites.forEach((site, index) => {
      if (site.kind === 'grass' && index % 6 !== 0) return;
      const [height, radius] = size[site.kind];
      this.labels.add({ x: site.x, y: site.y, z: site.z, kind: 'plant', reach: site.kind === 'palm' || site.kind === 'poplar' ? 16 : 8, text: oasisNames[site.kind], parts: [{ y0: 0, y1: height * site.scale, r: radius * site.scale }] });
    });
    const fitting = (spot: { x: number; z: number }, text: (typeof oasisNames)['well'], height: number, radius: number, reach = 10) => this.labels.add({ x: spot.x, y: groundHeight(spot.x, spot.z), z: spot.z, kind: 'plant', reach, text, parts: [{ y0: 0, y1: height, r: radius }] });
    fitting(oasisWell, oasisNames.well, 3.2, 1.3, 14); fitting(oasisTrough, oasisNames.trough, 0.8, 1.4); fitting(oasisHitching, oasisNames.hitching, 1.5, 1.3);
    this.labels.add({ x: oasis.x, y: oasisSurface(), z: oasis.z, kind: 'plant', reach: 18, text: oasisNames.spring, parts: [{ y0: -0.6, y1: 0.1, r: oasis.rz * 0.8 }] });
  }

  /** Saigas, ground squirrels and great bustards on the open steppe in the north. */
  private buildSteppe(): void {
    // Everything on the plain that an animal must walk round: bushes and trees, kept in a short list so the per-step test is cheap.
    const blockers = [...this.bushes.map(bush => ({ x: bush.x, z: bush.z, r: bush.radius + 0.4 })), ...this.treePositions.map((tree, index) => ({ x: tree.x, z: tree.z, r: (this.treeRadii[index] ?? 0.4) + 0.5 }))].filter(item => inSteppe(item.x, item.z, -6));
    const open = (x: number, z: number, depth: number): boolean => {
      if (!inSteppe(x, z, 6) || savannaAmount(x, z) > 0.3 || inBasin(x, z, -3) || plainDepth(x, z) < depth || spurDistance(x, z) < mountain.radius * 0.99 || waterSurface(x, z) !== undefined) return false;
      for (const item of blockers) { const dx = item.x - x, dz = item.z - z; if (dx * dx + dz * dz < item.r * item.r) return false; }
      return true;
    };
    // Feather grass, wormwood, caragana and the spring flowers, in drifts on the open plain (fewer on weak machines).
    const floraSites = planSteppeSites(groundHeight, randomGenerator(this.runSeed + 5121), (x, z) => open(x, z, 4), this.lowQuality ? 0.5 : 1);
    buildSteppeFlora(this.scene, floraSites, this.runSeed + 5123);
    floraSites.forEach((site, index) => {
      if ((site.kind === 'daisy' || site.kind === 'cornflower' || site.kind === 'adonis') && index % 3 !== 0) return;
      const [height, radius] = steppeFlora[site.kind].size;
      this.labels.add({ x: site.x, y: site.y, z: site.z, kind: 'plant', reach: site.kind === 'caragana' || site.kind === 'feather' || site.kind === 'wormwood' ? 9 : 5, text: steppePlantNames[site.kind], parts: [{ y0: 0, y1: height * site.scale, r: radius * site.scale }] });
    });
    this.steppeLife = new SteppeLife(this.scene, {
      ground: terrainGround, walkable: (x, z) => open(x, z, 14), grazing: (x, z) => open(x, z, 38),
      bounds: { x0: steppe.x0 + 10, x1: steppe.x1 - 10, z0: steppe.z0 + 10, z1: steppe.z1 - 10 },
    }, randomGenerator(this.runSeed + 5113));
    for (const animal of this.steppeLife.animals) { this.wildlife.push(animal); this.animals.push(animal.mesh); }
  }

  /** The lake's animals: the new lakeside life, frogs in the shallows, snakes in the grass, and hares, roe deer, an elk, a boar and a fox in the meadow and wood behind. */
  private buildLakeside(): void {
    const random = randomGenerator(this.runSeed + 7331);
    const clear = (x: number, z: number) => inBasin(x, z, 4) && shoreDistance(x, z) > 0.8 && !this.blocksWander(new THREE.Vector3(x, 0, z)) && !this.bushes.some(bush => Math.hypot(bush.x - x, bush.z - z) < bush.radius * 0.8 + 0.3);
    const around = (accept: (x: number, z: number, shore: number) => boolean, fallback: { x: number; z: number }) => (r: () => number) => {
      for (let attempt = 0; attempt < 400; attempt++) {
        const angle = r() * Math.PI * 2, reach = 0.4 + r() * 1.5, x = lake.x + Math.cos(angle) * lake.rx * reach, z = lake.z + Math.sin(angle) * lake.rz * reach, shore = shoreDistance(x, z);
        if (accept(x, z, shore)) return { x, z };
      }
      return fallback;
    };
    const south = { x: lake.x + 12, z: lake.z + lake.rz + 8 };
    const bankSpot = around((x, z, shore) => shore > 2.5 && shore < 12 && clear(x, z), south);
    const meadowSpot = around((x, z, shore) => shore > 10 && shore < 38 && clear(x, z) && habitatAt(x, z) !== 'dense', south);
    this.lakeside = new LakesideLife(this.scene, {
      ground: groundHeight, waterLevel: lakeLevel, shore: shoreDistance, walkable: clear,
      waterSpot: around((x, z, shore) => shore < -5, { x: lake.x, z: lake.z }),
      shallowSpot: around((x, z, shore) => shore < -0.4 && shore > -1.6, { x: lake.x + lake.rx * 0.9, z: lake.z }),
      bankSpot, meadowSpot, centre: { x: lake.x, z: lake.z },
    }, randomGenerator(this.runSeed + 7333));
    for (const animal of this.lakeside.animals) { this.wildlife.push(animal); this.animals.push(animal.mesh); }
    // Existing forest animals that also live here.
    const spawn: AnimalKind[] = ['hare', 'hare', 'roe-deer', 'roe-deer', 'elk', 'wild-boar', 'red-fox'];
    spawn.forEach((kind, index) => {
      const spot = kind === 'elk' || kind === 'wild-boar' || kind === 'red-fox' ? around((x, z, shore) => shore > 16 && shore < 60 && clear(x, z) && (kind !== 'wild-boar' || footprintSteepness(x, z, boarFootprint) <= boarSteepLimit), south)(random) : meadowSpot(random);
      const mesh = createAnimal(kind as Exclude<AnimalKind, 'rodent'>);
      mesh.position.set(spot.x, groundHeight(spot.x, spot.z), spot.z); mesh.rotation.y = index * 1.9; mesh.userData.animalKind = kind;
      this.scene.add(mesh); this.animals.push(mesh);
      this.wildlife.push({ kind, mesh, mood: 'idle', direction: new THREE.Vector3(0, 0, 1), phase: index * 1.7, home: mesh.position.clone() });
    });
  }

  /** Frogs on the lake's shallows and grass, and snakes (harmless ones and an adder) on its banks. Built once the pond's props exist. */
  private buildLakeWater(field: WaterField): void {
    const props = this.turtles!.props, random = randomGenerator(this.runSeed + 7341);
    const clear = (x: number, z: number) => inBasin(x, z, 4) && shoreDistance(x, z) > 0.8 && !this.blocksWander(new THREE.Vector3(x, 0, z)) && !this.bushes.some(bush => Math.hypot(bush.x - x, bush.z - z) < bush.radius * 0.8 + 0.3);
    const find = (low: number, high: number, extra?: (x: number, z: number) => boolean) => (r: () => number) => {
      for (let attempt = 0; attempt < 500; attempt++) {
        const angle = r() * Math.PI * 2, reach = 0.7 + r() * 0.9, x = lake.x + Math.cos(angle) * lake.rx * reach, z = lake.z + Math.sin(angle) * lake.rz * reach, shore = shoreDistance(x, z);
        if (shore > low && shore < high && clear(x, z) && (!extra || extra(x, z))) return { x, z };
      }
      return { x: lake.x + 14, z: lake.z + lake.rz + 6 };
    };
    this.lakeFrogs = new FrogLife(this.scene, field, randomGenerator(this.runSeed + 7343), props, {
      count: 8, habitat: 'river', noPerches: true, onPerches: 0, walkable: clear,
      spot: (_habitat, r) => find(0.8, 6)(r),
    });
    this.lakeFrogs.disturb = this.rippleAt;
    this.lakeFrogs.splash = (x, y, z, strength) => this.onFishSplash?.(x, y, z, strength);
    for (const animal of this.lakeFrogs.animals) { this.wildlife.push(animal); this.animals.push(animal.mesh); }
    this.lakeSnakes = new SnakeLife(this.scene, field, randomGenerator(this.runSeed + 7349), props, {
      counts: { 'grass-snake': 2, 'smooth-snake': 1, adder: 2 },
      walkable: (x, z) => clear(x, z) && shoreDistance(x, z) > 1.2,
      spot: r => find(3, 24)(r),
    });
    this.lakeSnakes.disturb = this.rippleAt;
    this.lakeSnakes.onBite = kind => { this.encounter ??= kind as 'adder'; };
    for (const animal of this.lakeSnakes.animals) { this.wildlife.push(animal); this.animals.push(animal.mesh); }
    void random;
  }

  /** Argali and lynxes on the mountain's rock and snow. */
  private buildHighland(): void {
    const lookouts = mountainTerrain.lookouts;
    this.highland = new HighlandLife(this.scene, {
      ground: groundHeight, centre: { x: mountain.x, z: mountain.z }, altitude, ringRadius: ringRadius,
      walkable: (x, z) => {
        if (!inWorld(x, z, 4) || !inMountainArea(x, z)) return false;
        const q = altitude(x, z);
        if (q < zoneLevel('shrub', 0.9) || zoneAt(x, z) === null) return false;
        return !lookouts.some(spot => Math.hypot(spot.x - x, spot.z - z) < (spot.summit ? 2.6 : 3.2)) && streamDistance(x, z) > 1.2 && !this.overhangGround.blocks(x, z);
      },
    }, randomGenerator(this.runSeed + 4217));
    for (const animal of this.highland.animals) { this.wildlife.push(animal); this.animals.push(animal.mesh); }
  }

  private buildMountainWildlife(): void {
    const random = randomGenerator(this.runSeed + 6151), perches = this.mountainPerches(), used = new Set<THREE.Vector3>();
    for (let index = 0; index < 16; index++) {
      const mesh = createAnimal('squirrel'), spot = this.mountainSpot(random);
      mesh.position.set(spot.x, groundHeight(spot.x, spot.z), spot.z); mesh.rotation.y = random() * 6; mesh.userData.animalKind = 'squirrel'; mesh.userData.mountain = true;
      this.scene.add(mesh); this.animals.push(mesh);
      this.wildlife.push({ kind: 'squirrel', mesh, mood: 'idle', direction: new THREE.Vector3(0, 0, 1), phase: random() * 6, home: mesh.position.clone() });
    }
    (['jay', 'woodpecker', 'robin', 'great-tit', 'blackbird', 'jay', 'jay', 'woodpecker', 'robin', 'great-tit', 'blackbird', 'robin', 'great-tit', 'jay', 'blackbird', 'woodpecker'] as const).forEach(kind => {
      const free = perches.filter(perch => !used.has(perch.position)); if (!free.length) return;
      const perch = free[Math.floor(random() * free.length)]; used.add(perch.position);
      const mesh = createAnimal(kind); mesh.position.copy(perch.position); mesh.rotation.y = random() * Math.PI * 2; mesh.userData.animalKind = kind; mesh.userData.mountain = true;
      this.scene.add(mesh); this.animals.push(mesh);
      this.wildlife.push({ kind, mesh, mood: 'idle', direction: new THREE.Vector3(0, 0, 1), phase: random() * 6, home: perch.position.clone(), nextSongAt: this.elapsed + 1 + random() * birdSongInterval * 3 });
    });
  }

  /** Open ground in front of the starting point (player at z=26 looks toward -z), so a few birds are in view from the first seconds. */
  /** Perches birds use: the 60 lowest of the 120 trees nearest the start (falls back to climbing perches). */
  private birdPerchPool(): { trunk: THREE.Vector3; position: THREE.Vector3 }[] {
    const source = this.birdPerches.length ? this.birdPerches : this.perches;
    return source.slice(0, 120).sort((first, second) => first.position.y - groundHeight(first.position.x, first.position.z) - (second.position.y - groundHeight(second.position.x, second.position.z))).slice(0, 60);
  }

  private startBirdSpot(index: number, random: () => number): THREE.Vector3 {
    const ahead = [9, 13, 17][index], side = [-3.5, 4, -1][index];
    for (let attempt = 0; attempt < 40; attempt++) {
      const x = side + (random() - 0.5) * (attempt + 1) * 0.5, z = 26 - ahead - (random() - 0.5) * (attempt + 1) * 0.5;
      const point = new THREE.Vector3(x, groundHeight(x, z), z);
      if (!this.blocksWander(point)) return point;
    }
    return new THREE.Vector3(side, groundHeight(side, 26 - ahead), 26 - ahead);
  }

  /** Slow searching walk for wolves and bears: wanders around the den, or sweeps toward the walker when alerted; returns whether it moved. */
  private prowl(animal: AnimalInstance, delta: number, away: THREE.Vector3, stalking: boolean): boolean {
    const mesh = animal.mesh, state = animal.prowl ??= { pause: 0 };
    if (state.pause > 0) { state.pause -= delta; return false; }
    if (this.idleRandom() < delta * 0.18) { state.pause = 1.2 + this.idleRandom() * 1.8; return false; }
    const toHome = new THREE.Vector3().subVectors(animal.home, mesh.position).setY(0), leash = stalking ? 8 : 5;
    // Hysteresis: once the leash is exceeded, head home until well inside it, so the heading does not flip back and forth.
    if (toHome.length() > leash) state.homing = true; else if (toHome.length() < leash * 0.5) state.homing = false;
    const sweep = Math.sin(this.elapsed * 0.55 + animal.phase) * 0.6;
    const desired = state.homing ? Math.atan2(toHome.x, toHome.z) : stalking ? Math.atan2(-away.x, -away.z) + sweep : animal.phase + this.elapsed * 0.05 + sweep;
    const blocked = (heading: number): boolean => {
      for (const reach of [1.2, 2.4]) {
        const x = mesh.position.x + Math.sin(heading) * reach, z = mesh.position.z + Math.cos(heading) * reach;
        if (!inWorld(x, z, 1.5) || streamDistance(x, z) < 1.5 || this.treePositions.some(tree => Math.hypot(x - tree.x, z - tree.z) < 1.4)) return true;
      }
      return false;
    };
    // Steer around obstacles: take the nearest free heading, keeping to the side already chosen so it never dithers.
    let goal: number | undefined;
    for (const offset of [0, 0.5, 1, 1.6, 2.3]) {
      const sides = offset === 0 ? [0] : state.side === -1 ? [-1, 1] : [1, -1];
      for (const side of sides) if (goal === undefined && !blocked(desired + offset * side)) { goal = desired + offset * side; if (offset > 0) state.side = side as 1 | -1; }
    }
    if (goal === undefined) { state.pause = 0.6 + this.idleRandom(); return false; }
    const diff = Math.atan2(Math.sin(goal - mesh.rotation.y), Math.cos(goal - mesh.rotation.y));
    mesh.rotation.y += Math.sign(diff) * Math.min(Math.abs(diff), delta * 0.9);
    // Walk in an arc while turning rather than pivoting on the spot; a sharp turn slows the animal.
    const speed = (stalking ? 1.2 : 0.8) * Math.max(0.35, Math.cos(Math.min(Math.abs(diff), 1.2)));
    mesh.position.x += Math.sin(mesh.rotation.y) * speed * delta; mesh.position.z += Math.cos(mesh.rotation.y) * speed * delta;
    return true;
  }

  private blocksWander(point: THREE.Vector3, from?: THREE.Vector3, kind?: AnimalKind): boolean {
    const limit = steepLimitFor(kind), steep = groundSteepness(point.x, point.z);
    return !inWorld(point.x, point.z, 3)
      // An animal standing on ground too steep for it may step off it, but a boar only onto gentler ground, never further up the bank.
      || (steep > limit && (!from || groundSteepness(from.x, from.z) <= limit || (limit !== steepLimit && steep >= groundSteepness(from.x, from.z))))
      || streamDistance(point.x, point.z) < 1.5
      || (remoteDens.some(den => Math.hypot(point.x - den.x, point.z - den.z) < 40) && !inMountainArea(point.x, point.z))
      || this.treePositions.some(tree => Math.hypot(point.x - tree.x, point.z - tree.z) < 1.1)
      || this.bushes.some(bush => {
        const reach = Math.hypot(point.x - bush.x, point.z - bush.z);
        // An animal already inside a bush may walk outward, never deeper in.
        return reach < bush.radius + 0.3 && (!from || reach < Math.hypot(from.x - bush.x, from.z - bush.z) + 0.001);
      });
  }

  /** A boar can only root where its snout meets the ground: not on a steep slope, where the snout would hang in the air or the soil would fly off the edge. */
  private snoutOnGround(animal: AnimalInstance): boolean {
    const { x, z } = animal.mesh.position, yaw = animal.mesh.rotation.y, reach = this.snoutReach(animal), here = groundHeight(x, z);
    // A rise of a quarter of the reach (0.14 m for the scanned boar): the ground boars keep to (`boarSteepLimit`) always passes.
    return Math.abs(groundHeight(x + Math.sin(yaw) * reach, z + Math.cos(yaw) * reach) - here) < 0.25 * reach;
  }

  /** How far ahead of its origin a boar's snout touches the ground at the bottom of a stroke; a piglet's is short. */
  private snoutReach(animal: AnimalInstance): number {
    return animal.kind === 'wild-boar' ? (animal.mesh.userData.photo ? 0.56 : 1.2) : 0.55;
  }

  /** Fires one spray of soil and leaves at the snout each time a boar's tusks strike the ground. The scanned boar's snout reaches 0.56 m ahead of its origin at the bottom of a stroke (measured on the skinned mesh); the older built boar's reaches 1.2 m. */
  private throwSoil(animal: AnimalInstance): void {
    const data = animal.mesh.userData, pose = digPose(animal, this.elapsed, animalCallInterval);
    if (!pose) { data.digKey = undefined; return; }
    if (pose.stroke < 0.9 || data.digKey === pose.key) return;
    data.digKey = pose.key;
    if (!this.snoutOnGround(animal)) return;
    const yaw = animal.mesh.rotation.y, reach = this.snoutReach(animal), point = new THREE.Vector3(animal.mesh.position.x + Math.sin(yaw) * reach, 0, animal.mesh.position.z + Math.cos(yaw) * reach);
    this.digDebris.burst(point, yaw, this.idleRandom, animal.kind === 'wild-boar' ? 1 : 0.5);
  }

  private cry(animal: AnimalInstance, distance: number, repeats = 1): void {
    animal.mesh.userData.callAt = this.elapsed; animal.mesh.userData.callRepeats = repeats;
    this.onAnimalCall?.(animal.kind, distance, repeats);
  }

  /** Tortoises crawl slowly all the time. Close up they stop, nod their head through three cries, then creep to the nearest bush and wait in it. */
  private updateTortoise(animal: AnimalInstance, delta: number, camera: THREE.Vector3): void {
    const mesh = animal.mesh, position = mesh.position;
    const state = animal.tortoise ??= { target: position.clone(), until: 0, hidden: false };
    const away = new THREE.Vector3(position.x - camera.x, 0, position.z - camera.z), distance = away.length();
    const alreadyFleeing = animal.mood === 'fleeing', alreadyWarning = !!animal.warning;
    if (delta > 0 && advanceAnimalWarning(animal, distance, delta)) {
      if (!alreadyWarning) this.disturbances++;
      this.cry(animal, distance); mesh.userData.callIndex = (animal.warning?.calls ?? 1) - 1;
    }
    if (delta > 0 && !alreadyFleeing && animal.mood === 'fleeing') this.discoveries.discover(animal);
    const fleeing = animal.mood === 'fleeing';
    let moving = false, gait = 0.17;
    if (delta > 0 && !animal.warning) {
      if (fleeing) {
        state.leaveAt = undefined;
        if (!state.refuge && !state.hidden) state.refuge = this.tortoiseRefuge(position, camera);
        gait = 0.3;
        if (state.refuge && Math.hypot(state.refuge.x - position.x, state.refuge.z - position.z) < state.refuge.radius * 0.3) state.hidden = true;
        if (!state.hidden) {
          const target = state.refuge ? new THREE.Vector3(state.refuge.x, 0, state.refuge.z) : position.clone().addScaledVector(away.lengthSq() > 0.01 ? away.normalize() : new THREE.Vector3(1, 0, 0), 5);
          moving = this.crawl(animal, target, 0.42, delta, true);
        }
      } else if (state.hidden) {
        state.leaveAt ??= this.elapsed + 15;
        if (this.elapsed >= state.leaveAt) { state.hidden = false; state.refuge = undefined; state.leaveAt = undefined; state.until = 0; animal.home.copy(position); }
      } else {
        state.refuge = undefined;
        if (this.elapsed >= state.until || Math.hypot(state.target.x - position.x, state.target.z - position.z) < 0.4) {
          for (let attempt = 0; attempt < 12; attempt++) {
            const angle = this.idleRandom() * Math.PI * 2, reach = 3 + this.idleRandom() * 11, point = new THREE.Vector3(animal.home.x + Math.sin(angle) * reach, 0, animal.home.z + Math.cos(angle) * reach);
            if (!this.blocksTortoise(point, false)) { state.target.copy(point); break; }
          }
          state.until = this.elapsed + 40 + this.idleRandom() * 40;
        }
        moving = this.crawl(animal, state.target, 0.1, delta, false);
      }
    }
    { const inside = clampToWorld(position.x, position.z, 1); position.x = inside.x; position.z = inside.z; }
    position.y = groundHeight(position.x, position.z);
    animateAnimal(animal, this.elapsed, moving, gait);
    poseTortoiseHead(mesh, this.elapsed, animal.phase, { moving, fleeing, hidden: state.hidden });
    mesh.userData.mood = animal.mood;
  }

  /**
   * Hedgehogs forage all the time: they walk, sniff the ground and root in the leaf litter. Within a few metres of the walker they stop, face them and snort;
   * closer than a metre they roll into a bristling ball and keep still until the walker has gone.
   */
  private updateHedgehog(animal: AnimalInstance, delta: number, camera: THREE.Vector3): void {
    const mesh = animal.mesh, position = mesh.position;
    const step = advanceHedgehog(animal, { elapsed: this.elapsed, delta, camera, random: this.idleRandom, blocked: point => this.blocksHedgehog(point) });
    if (step.startedHuff || step.startedBall) this.discoveries.discover(animal);
    if (step.cry) this.cry(animal, Math.hypot(position.x - camera.x, position.z - camera.z));
    { const inside = clampToWorld(position.x, position.z, 1); position.x = inside.x; position.z = inside.z; }
    position.y = groundHeight(position.x, position.z);
    const behavior = animal.hedgehog!;
    animal.mood = behavior.mode === 'huff' || behavior.mode === 'ball' ? 'alert' : 'idle';
    poseHedgehog(mesh, this.elapsed, behavior, step.moving);
    mesh.userData.mood = animal.mood;
  }

  private blocksHedgehog(point: THREE.Vector3): boolean {
    return !inWorld(point.x, point.z, 2) || streamDistance(point.x, point.z) < 2.5 || pondField(point.x, point.z) < 1.15
      || this.treePositions.some(tree => Math.hypot(point.x - tree.x, point.z - tree.z) < 0.7)
      || this.bushes.some(bush => Math.hypot(point.x - bush.x, point.z - bush.z) < bush.radius + 0.15);
  }

  /** The first hedgehog lives close to the start, so the walker meets it early. */
  private hedgehogStart(random: () => number): { x: number; z: number } {
    for (let attempt = 0; attempt < 40; attempt++) {
      const x = -16 + random() * 10, z = 6 + random() * 12;
      if (!this.blocksHedgehog(new THREE.Vector3(x, 0, z))) return { x, z };
    }
    return { x: -10, z: 12 };
  }

  private hoglet(mother: THREE.Vector3, random: () => number): { x: number; z: number } {
    for (let attempt = 0; attempt < 20; attempt++) {
      const angle = random() * Math.PI * 2, reach = 0.8 + random() * 1.2, x = mother.x + Math.sin(angle) * reach, z = mother.z + Math.cos(angle) * reach;
      if (!this.blocksHedgehog(new THREE.Vector3(x, 0, z))) return { x, z };
    }
    return { x: mother.x + 1, z: mother.z };
  }

  private blocksTortoise(point: THREE.Vector3, fleeing: boolean): boolean {
    return !inWorld(point.x, point.z, 2) || streamDistance(point.x, point.z) < (fleeing ? 1.2 : 6)
      || this.treePositions.some(tree => Math.hypot(point.x - tree.x, point.z - tree.z) < 0.8)
      || (!fleeing && this.bushes.some(bush => Math.hypot(point.x - bush.x, point.z - bush.z) < bush.radius + 0.2));
  }

  /** Turns slowly toward `target` and steps forward when roughly facing it. Returns true when it moved. */
  private crawl(animal: AnimalInstance, target: THREE.Vector3, speed: number, delta: number, fleeing: boolean): boolean {
    const mesh = animal.mesh, position = mesh.position, toTarget = new THREE.Vector3(target.x - position.x, 0, target.z - position.z);
    if (toTarget.length() < 0.15) return false;
    const difference = Math.atan2(Math.sin(Math.atan2(toTarget.x, toTarget.z) - mesh.rotation.y), Math.cos(Math.atan2(toTarget.x, toTarget.z) - mesh.rotation.y));
    mesh.rotation.y += Math.sign(difference) * Math.min(Math.abs(difference), delta * (fleeing ? 1.3 : 0.7));
    if (Math.abs(difference) > 0.8) return false;
    const next = position.clone().add(new THREE.Vector3(Math.sin(mesh.rotation.y), 0, Math.cos(mesh.rotation.y)).multiplyScalar(speed * delta));
    if (this.blocksTortoise(next, fleeing)) { if (animal.tortoise) animal.tortoise.until = 0; mesh.rotation.y += delta * 1.1; return false; }
    position.x = next.x; position.z = next.z;
    return true;
  }

  private tortoiseRefuge(position: THREE.Vector3, camera: THREE.Vector3): Bush | undefined {
    const own = Math.hypot(position.x - camera.x, position.z - camera.z);
    let best: Bush | undefined, bestScore = Infinity;
    for (const bush of this.bushes) {
      if (bush.radius < 0.8) continue;
      const gap = Math.hypot(bush.x - position.x, bush.z - position.z); if (gap > 60) continue;
      // Never creep toward the walker: only bushes on the far side count.
      if (Math.hypot(bush.x - camera.x, bush.z - camera.z) < own + 1) continue;
      if (gap < bestScore) { bestScore = gap; best = bush; }
    }
    return best;
  }

  private updateBird(animal: AnimalInstance, delta: number, camera: THREE.Vector3): void {
    const position = animal.mesh.position;
    const distance = Math.hypot(position.x - camera.x, position.z - camera.z);
    if (delta > 0 && !animal.flight) {
      // Like every other animal: watch, call three times, and only then take off.
      const alreadyWarning = !!animal.warning;
      if (advanceAnimalWarning(animal, distance, delta)) {
        if (!alreadyWarning) this.disturbances++;
        this.cry(animal, distance);
      }
      if (animal.mood === 'fleeing' && !animal.warning) {
        const target = (animal.mesh.userData.mountain ? this.mountainPerches() : this.birdPerchPool()).filter(perch => Math.hypot(perch.position.x - camera.x, perch.position.z - camera.z) > animalRules[animal.kind].safe && perch.position.distanceTo(position) > 12).sort((first, second) => first.position.distanceToSquared(position) - second.position.distanceToSquared(position))[0];
        if (target) {
          const away = position.clone().sub(camera).setY(0).normalize();
          const curve = new THREE.CatmullRomCurve3([position.clone(), position.clone().addScaledVector(away, 5).add(new THREE.Vector3(0, 3, 0)), target.position.clone().add(new THREE.Vector3(0, 2.5, 0)), target.position.clone()]);
          animal.flight = { curve, progress: 0, duration: Math.max(2, curve.getLength() / animalRules[animal.kind].speed) };
          this.discoveries.discover(animal);
        }
      }
    }
    if (animal.flight) {
      animal.mesh.userData.baseYaw = animal.mesh.userData.perchY = undefined;
      animal.flight.progress = Math.min(1, animal.flight.progress + delta / animal.flight.duration);
      position.copy(animal.flight.curve.getPoint(animal.flight.progress));
      const tangent = animal.flight.curve.getTangent(animal.flight.progress); animal.mesh.rotation.y = Math.atan2(tangent.x, tangent.z);
      if (animal.flight.progress === 1) { animal.home.copy(position); animal.flight = undefined; animal.mood = 'idle'; }
    } else if (delta > 0) {
      const stance = birdIdleStance(this.elapsed, animal.phase);
      let base = (animal.mesh.userData.baseYaw ??= animal.mesh.rotation.y - stance.yaw) as number;
      // A bird that has noticed the walker (or is calling at them) turns to look.
      if (animal.mood === 'alert' || animal.warning || distance < animalRules[animal.kind].alert * 1.4) {
        const wanted = Math.atan2(camera.x - position.x, camera.z - position.z), diff = Math.atan2(Math.sin(wanted - base), Math.cos(wanted - base));
        base += diff * Math.min(1, delta * 2.5); animal.mesh.userData.baseYaw = base;
        animal.mesh.userData.watching = true;
      } else animal.mesh.userData.watching = false;
      // Watching the walker, the bird also shifts its weight, hops a little on the perch and leans onto one foot.
      const watch = birdWatch(this.elapsed, animal.phase, (animal.mesh.userData.watchAttention as number | undefined) ?? 0);
      animal.mesh.rotation.y = base + stance.yaw + watch.shuffle;
      animal.mesh.rotation.z = watch.sway;
      position.y = (animal.mesh.userData.perchY ??= position.y) + stance.hop + watch.hop;
    }
    if (delta > 0 && this.elapsed >= (animal.nextSongAt ?? birdSongInterval)) {
      animal.nextSongAt = this.elapsed + birdSongDelay();
      if (!animal.flight && !animal.warning && distance < 60) this.cry(animal, distance);
    }
    animateAnimal(animal, this.elapsed, !!animal.flight); animal.mesh.userData.mood = animal.mood;
  }

  /** Distance from a trunk's bark to the climbing squirrel's origin, which grows with the animal so its belly and paws still touch the bark. */
  private squirrelBarkGap(): number { return squirrelRigLoaded() ? riggedSquirrelBarkGap : hasSquirrelScan() ? 0.22 * squirrelScale / 1.8 : 0.22; }

  private updateSquirrel(animal: AnimalInstance, delta: number, camera: THREE.Vector3): void {
    const position = animal.mesh.position;
    const state = animal.squirrel ??= { state: 'ground', trunk: new THREE.Vector3(), perch: new THREE.Vector3(), calls: 0, nextCallAt: 0 };
    let moving = false;
    const distance = Math.hypot(position.x - camera.x, position.z - camera.z);
    if (delta > 0 && state.state === 'ground') {
      // Like every other animal: a squirrel that has noticed the walker stops and sits up facing them; close up it scolds three times
      // and only then dashes for a tree.
      const alreadyWarning = !!animal.warning;
      if (advanceAnimalWarning(animal, distance, delta)) {
        if (!alreadyWarning) { this.disturbances++; this.discoveries.discover(animal); }
        this.cry(animal, distance); animal.mesh.userData.callIndex = (animal.warning?.calls ?? 1) - 1;
      }
      if (animal.warning || animal.mood === 'alert') {
        const wanted = Math.atan2(camera.x - position.x, camera.z - position.z), yaw = animal.mesh.rotation.y;
        animal.mesh.rotation.y = yaw + Math.atan2(Math.sin(wanted - yaw), Math.cos(wanted - yaw)) * Math.min(1, delta * 4);
      }
    }
    if (delta > 0 && state.state === 'ground' && animal.mood === 'fleeing' && !animal.warning) {
      const target = this.perches.filter(perch => perch.climb && Math.hypot(perch.trunk.x - camera.x, perch.trunk.z - camera.z) > distance + 3).sort((first, second) => first.trunk.distanceToSquared(position) - second.trunk.distanceToSquared(position))[0];
      if (target) {
        abandonForage(animal, { field: this.acorns, elapsed: this.elapsed, random: this.idleRandom });
        state.climb = { ...target.climb!, segment: 0, progress: 0 }; state.descending = false;
        const first = target.climb!.route.points[0], normal = first.normal.clone().applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(target.climb!.matrix)).setY(0).normalize();
        state.trunk.copy(first.position).applyMatrix4(target.climb!.matrix).addScaledVector(normal, this.squirrelBarkGap());
        // Its three calls were given on the ground, so it does not scold again from the perch.
        state.perch.copy(target.position); state.state = 'running'; animal.mood = 'fleeing'; state.calls = animalWarningCalls;
      }
    }
    const travel = (target: THREE.Vector3, speed: number) => {
      const direction = target.clone().sub(position), remaining = direction.length();
      if (remaining > 0.01) { direction.normalize(); position.addScaledVector(direction, Math.min(remaining, speed * delta)); animal.mesh.rotation.y = Math.atan2(direction.x, direction.z); moving = true; }
      return remaining <= speed * delta + 0.01;
    };
    if (state.state === 'running') {
      const leap = state.leap;
      if (leap) {
        // In the air: an arc from the take-off to a spot on the bark a little above the ground, where the climb carries on.
        leap.t = Math.min(1, leap.t + delta / leap.duration);
        const landing = state.trunk.clone(); landing.y += leap.height;
        position.lerpVectors(leap.from, landing, leap.t); position.y += Math.sin(Math.PI * leap.t) * 0.12;
        moving = true;
        if (leap.t >= 1) { state.leap = undefined; animal.mesh.userData.squirrelLeap = false; state.state = 'climbing'; if (state.climb) state.climb.skip = leap.height; }
      } else {
        const target = state.trunk.clone(); target.y = position.y;
        const near = Math.hypot(state.trunk.x - position.x, state.trunk.z - position.z);
        // The rigged squirrel ends its dash with a jump onto the trunk instead of running up the bark from the ground.
        if (animal.mesh.userData.squirrelMixer && delta > 0 && near < 0.9 && near > 0.35) {
          state.leap = { from: position.clone(), t: 0, height: 0.3, duration: 0.28 }; animal.mesh.userData.squirrelLeap = true; moving = true;
        } else if (travel(target, 3.2)) { state.state = 'climbing'; position.copy(state.trunk); }
        else position.y = groundHeight(position.x, position.z);
      }
    } else if ((state.state === 'climbing' || state.state === 'branch') && state.climb) {
      const climb = state.climb, points = climb.route.points;
      let remaining = delta * (state.state === 'climbing' ? 1.5 : 1.1) + (climb.skip ?? 0);
      climb.skip = 0;
      while (remaining > 0 && climb.segment < points.length - 1) {
        const first = points[climb.segment].position.clone().applyMatrix4(climb.matrix), next = points[climb.segment + 1].position.clone().applyMatrix4(climb.matrix);
        const length = Math.max(0.00001, first.distanceTo(next)), step = Math.min(remaining, length * (1 - climb.progress));
        climb.progress += step / length; remaining -= step;
        if (climb.progress >= 0.99999) { climb.segment++; climb.progress = 0; }
      }
      const nextIndex = Math.min(climb.segment + 1, points.length - 1);
      const desired = points[climb.segment].position.clone().lerp(points[nextIndex].position, climb.progress);
      const contact = climb.surface.closestPoint(desired);
      const normal = contact.normal.clone().applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(climb.matrix)).normalize();
      const bark = contact.position.clone().applyMatrix4(climb.matrix);
      const onTrunk = state.descending ? climb.segment >= climb.route.branchIndex : climb.segment < climb.route.branchIndex;
      state.state = onTrunk ? 'climbing' : 'branch';
      if (state.state === 'climbing') {
        const gap = this.squirrelBarkGap(), minimum = gap * 0.48;
        position.copy(bark).addScaledVector(normal, gap);
        for (let attempt = 0; attempt < 3; attempt++) {
          const nearest = climb.surface.closestPoint(position.clone().applyMatrix4(climb.inverse), climb.matrix);
          const wood = nearest.position.applyMatrix4(climb.matrix), away = position.clone().sub(wood), clearance = away.length();
          if (clearance >= minimum) break;
          const outward = nearest.normal.clone().applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(climb.matrix)).normalize();
          if (clearance < 0.00001 || away.dot(outward) < 0) {
            position.copy(wood).addScaledVector(outward, minimum);
          } else position.addScaledVector(away.normalize(), minimum - clearance);
        }
        const inward = normal.clone().negate(), up = new THREE.Vector3(0, 1, 0).addScaledVector(inward, -inward.y).normalize();
        if (up.lengthSq() < 0.5) up.set(0, 1, 0);
        const right = up.clone().cross(inward).normalize(); up.copy(inward).cross(right).normalize();
        animal.mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, inward));
      } else {
        const top = climb.surface.topPoint(desired);
        position.copy(top ? top.position.applyMatrix4(climb.matrix) : bark).add(new THREE.Vector3(0, 0.012, 0));
        const tangent = points[nextIndex].position.clone().sub(points[climb.segment].position).transformDirection(climb.matrix);
        // Pitched along the branch so a squirrel on a sloping limb keeps its feet on the wood instead of floating above or sinking into it.
        animal.mesh.rotation.set(-Math.atan2(tangent.y, Math.hypot(tangent.x, tangent.z)), Math.atan2(tangent.x, tangent.z), 0, 'YXZ');
      }
      moving = true;
      if (climb.segment === points.length - 1) {
        animal.mesh.rotation.set(0, animal.mesh.rotation.y, 0);
        if (state.descending) {
          // Back on the forest floor: calm again and ready to forage from wherever it landed.
          state.state = 'ground'; state.descending = false; state.climb = undefined; state.calls = 0; state.forage = undefined; animal.mood = 'idle';
          position.y = groundHeight(position.x, position.z); animal.home.copy(position); animal.wander = undefined;
        } else { state.state = 'perched'; state.perchedAt = this.elapsed; animal.mood = 'alert'; position.copy(state.perch); }
      }
    } else if (state.state === 'branch') {
      if (travel(state.perch, 1.1)) { state.state = 'perched'; animal.mood = 'alert'; }
    } else if (state.state === 'perched') {
      animal.mesh.rotation.y = Math.atan2(camera.x - position.x, camera.z - position.z);
      // Once the walker has been gone a while the squirrel climbs back down the way it came.
      if (delta > 0 && state.climb && distance > 26 && this.elapsed - (state.perchedAt ?? this.elapsed) > 10) {
        const { route } = state.climb, N = route.points.length;
        state.climb = { ...state.climb, route: { points: route.points.slice().reverse(), branchIndex: N - 1 - route.branchIndex }, segment: 0, progress: 0 };
        state.descending = true; state.state = 'branch'; animal.mood = 'idle';
      }
    } else if (state.state === 'ground') {
      const forageContext = {
        field: this.acorns, elapsed: this.elapsed, delta, random: this.idleRandom, calm: distance > animalRules.squirrel.flee + 2 && animal.mood === 'idle',
        blocked: (point: THREE.Vector3) => !inWorld(point.x, point.z, 3) || streamDistance(point.x, point.z) < 1.3
          || this.treePositions.some(tree => Math.hypot(point.x - tree.x, point.z - tree.z) < 0.85) || this.bushes.some(bush => Math.hypot(point.x - bush.x, point.z - bush.z) < bush.radius * 0.5),
      };
      const foraging = delta > 0 && this.acorns ? advanceForage(animal, forageContext) : undefined;
      // Watching or scolding the walker, it holds still.
      if (animal.warning || animal.mood === 'alert') { animal.wander = undefined; moving = false; }
      else moving = foraging ?? advanceIdleWander(animal, this.elapsed, delta, this.idleRandom, point => point.distanceTo(animal.home) > 6 || this.blocksWander(point));
      position.y = groundHeight(position.x, position.z);
    }
    if (delta > 0 && state.state === 'perched' && state.calls === 0) {
      state.calls = animalWarningCalls;
      this.cry(animal, distance, animalWarningCalls);
    }
    animal.mesh.userData.state = state.state;
    animateAnimal(animal, this.elapsed, moving);
  }

  update(delta: number, cameraPosition: THREE.Vector3): void {
    this.lastViewPosition.copy(cameraPosition);
    // The higher the eye, the thinner the haze: from a lookout or the summit the lake, forest, desert and steppe each show in their own colour.
    const loft = Math.min(1, Math.max(0, (cameraPosition.y - 12) / 80)), lift = loft * loft * (3 - 2 * loft);
    (this.scene.fog as THREE.FogExp2).density = 0.009 - 0.0076 * lift;
    this.elapsed += delta;
    this.waterTime.value = this.elapsed;
    this.biomeTimer -= delta;
    if (this.biomeTimer <= 0) { this.biomeTimer = 0.75; this.manageBiomes(cameraPosition); }
    this.fish?.update(delta, cameraPosition);
    this.brookFish?.update(delta, cameraPosition);
    this.lakeFish?.update(delta, cameraPosition);
    this.waterSpray?.update(delta, cameraPosition);
    this.waterTimer -= delta;
    if (this.waterTimer <= 0) { this.waterTimer = 0.1; this.onWater?.(this.waterLevels(cameraPosition)); this.onAmbience?.(regionsAt(cameraPosition.x, cameraPosition.z), this.elapsed); }
    this.acorns?.update(this.elapsed, this.idleRandom);
    this.digDebris.update(delta);
    this.turtles?.update(delta, cameraPosition, this.turtleHooks);
    this.beavers?.update(delta, cameraPosition, this.turtleHooks);
    this.snakes?.update(delta, cameraPosition, this.turtleHooks);
    this.frogs?.update(delta, cameraPosition, this.frogHooks);
    this.mountainFrogs?.update(delta, cameraPosition, this.frogHooks);
    this.highland?.update(delta, cameraPosition, this.highlandHooks);
    this.lakeside?.update(delta, cameraPosition, this.lakesideHooks);
    this.lakeFrogs?.update(delta, cameraPosition, this.frogHooks);
    this.anthill?.update(delta, cameraPosition);
    this.beeTree?.update(delta, cameraPosition);
    this.hornets?.update(delta, cameraPosition, this.lookDirection);
    this.insects?.update(delta, cameraPosition, { discover: animal => { this.discoveries.discover(animal); } });
    this.lakeSnakes?.update(delta, cameraPosition, this.turtleHooks);
    this.crayfish?.update(delta, cameraPosition, this.lookDirection, { ripple: (x, z, size) => this.lakeFish?.ripple(x, z, size), splash: (x, y, z, strength) => this.onFishSplash?.(x, y, z, strength) });
    this.steppeLife?.update(delta, cameraPosition, this.turtleHooks);
    this.savannaLife?.update(delta, cameraPosition, this.savannaHooks);
    this.termites?.update(delta, cameraPosition); this.dissection?.update(delta, cameraPosition);
    this.mountainSnakes?.update(delta, cameraPosition, this.turtleHooks);
    this.desertLife?.update(delta, cameraPosition, this.desertHooks);
    if (this.desertSnakes) this.desertLife?.trackSnakes(this.desertSnakes.snakes, cameraPosition, delta);
    this.droplets?.update(delta);
    this.tumbleweeds?.update(delta, cameraPosition);
    if (this.tumbleweeds) {
      // The sand moves with the same wind as the weeds: ripples creep downwind (metres per second, a little under the weeds' pace), and gusts raise streaks of grains.
      const wind = this.tumbleweeds.wind;
      sandWind.uSandDir.value.set(wind.x, wind.z); sandWind.uSandStrength.value = wind.strength; sandWind.uSandGust.value = THREE.MathUtils.smoothstep(wind.strength, 0.5, 0.85);
      sandWind.uSandDrift.value += delta * (0.05 + wind.strength * wind.strength * 0.6);
    }
    this.desertSnakes?.update(delta, cameraPosition, this.turtleHooks);
    this.savannaSnakes?.update(delta, cameraPosition, this.turtleHooks);
    this.vultures?.update(delta, cameraPosition);
    this.bogFrogs?.update(delta, cameraPosition, this.frogHooks);
    this.bogSnakes?.update(delta, cameraPosition, this.turtleHooks);
    if (this.eagles) { this.eagles.facing.copy(this.viewDirection); this.eagles.update(delta, cameraPosition); }
    if (this.streamTexture) this.streamTexture.offset.y -= delta * 0.035;
    if (this.pondTexture) { this.pondTexture.offset.x += delta * 0.004; this.pondTexture.offset.y += delta * 0.0025; }
    this.hunts ??= new HuntDirector({
      wildlife: this.wildlife, ground: groundHeight,
      blocked: (x, z) => !inWorld(x, z, 2) || streamDistance(x, z) < 1.3 || shoreDistance(x, z) < 0.8 || this.treePositions.some(tree => Math.hypot(x - tree.x, z - tree.z) < 0.9),
      hareSpot: random => this.animalLocation('hare', random), cry: (animal, distance) => this.cry(animal, distance), discover: animal => { this.discoveries.discover(animal); }, elapsed: () => this.elapsed,
    }, this.idleRandom);
    this.hunts.update(delta, cameraPosition, this.viewDirection);
    for (const animal of this.wildlife) {
      if (animal.hunt) continue;
      if (isBird(animal.kind)) { this.updateBird(animal, delta, cameraPosition); continue; }
      if (animal.kind === 'squirrel') { this.updateSquirrel(animal, delta, cameraPosition); continue; }
      if (animal.kind === 'pond-turtle' || animal.kind === 'frog' || animal.kind === 'beaver' || animal.kind === 'crayfish' || isSnake(animal.kind) || isHighland(animal.kind) || isLakeside(animal.kind) || isInsect(animal.kind) || isColony(animal.kind) || isDesertCreature(animal.kind) || isSteppeCreature(animal.kind) || isSavannaCreature(animal.kind)) continue;
      if (animal.mother) {
        // Piglets stay with their mother: she is their home, and they lie down where she lies.
        animal.home.copy(animal.mother.mesh.position);
        if (animal.mother.mood === 'idle' || animal.mother.mood === 'alert') animal.resting = animal.mother.resting;
      }
      if (animal.kind === 'tortoise') { this.updateTortoise(animal, delta, cameraPosition); continue; }
      if (isHedgehog(animal.kind)) { this.updateHedgehog(animal, delta, cameraPosition); continue; }
      const position = animal.mesh.position;
      const away = new THREE.Vector3(position.x - cameraPosition.x, 0, position.z - cameraPosition.z);
      const distance = away.length();
      if (animal.browse && animal.browse.task !== 'idle' && animal.mood !== 'idle') abandonBrowse(animal, { claims: this.mushroomClaims, elapsed: this.elapsed, random: this.idleRandom });
      if (animal.rooting && animal.rooting.task !== 'idle' && animal.mood !== 'idle') abandonRooting(animal, { field: this.acorns, elapsed: this.elapsed, random: this.idleRandom });
      const alreadyFleeing = animal.mood === 'fleeing';
      const alreadyWarning = !!animal.warning;
      if (delta > 0 && advanceAnimalWarning(animal, distance, delta)) {
        if (!alreadyWarning && !isRemoteAnimal(animal.kind)) this.disturbances++;
        if (isRemoteAnimal(animal.kind)) this.discoveries.discover(animal);
        this.cry(animal, distance);
      }
      if (delta > 0 && !alreadyFleeing && animal.mood === 'fleeing') this.discoveries.discover(animal);
      if (delta > 0 && isSlug(animal.kind) && distance < 1.2) this.discoveries.discover(animal);
      if (isRemoteAnimal(animal.kind)) {
        // Far away they patrol near the den, nearer they stalk toward the walker sniffing and scanning, and only close up do they face and roar.
        const rule = animalRules[animal.kind];
        const searching = animal.mood === 'alert' || (animal.mood === 'hidden' && distance < rule.alert + 16);
        animal.mesh.visible = animal.mood !== 'hidden' || searching;
        // A bear that notices the walker rumbles once as it comes into view, so it is heard even when a brook keeps it beyond roaring range.
        if (animal.kind === 'bear' && delta > 0) {
          if (animal.mood === 'alert' && !animal.mesh.userData.rumbled) { animal.mesh.userData.rumbled = true; this.cry(animal, distance); }
          else if (animal.mood === 'hidden' && distance > animalRules.bear.alert + 8) animal.mesh.userData.rumbled = false;
        }
        const walkingNow = searching && delta > 0 && this.prowl(animal, delta, away, animal.mood === 'alert');
        if (animal.mood === 'roaring') {
          const diff = Math.atan2(Math.sin(Math.atan2(-away.x, -away.z) - animal.mesh.rotation.y), Math.cos(Math.atan2(-away.x, -away.z) - animal.mesh.rotation.y));
          animal.mesh.rotation.y += delta > 0 ? Math.sign(diff) * Math.min(Math.abs(diff), delta * 3) : diff;
        }
        // After the third roar the animal charges, jaws wide: the walker can still outrun it; only when it reaches them is the walk over.
        let charging = false;
        if (animal.warning?.complete && delta > 0 && !this.encounter) {
          const charge = animal.charge ??= { time: 0 };
          charge.time += delta;
          if (!charge.leap && (distance > remoteChargeRelease || charge.time > remoteChargeLimit)) {
            animal.warning = undefined; animal.charge = undefined; animal.mood = 'hidden';
          } else {
            charging = true;
            const heading = Math.atan2(-away.x, -away.z), diff = Math.atan2(Math.sin(heading - animal.mesh.rotation.y), Math.cos(heading - animal.mesh.rotation.y));
            animal.mesh.rotation.y += Math.sign(diff) * Math.min(Math.abs(diff), delta * 6);
            const wolf = animal.kind === 'wolf';
            if (charge.leap) {
              // Airborne and committed: the leap carries on to where the walker stood, and landing ends the walk.
              const leap = charge.leap; if (leap.t === 0) this.cry(animal, distance); leap.t += delta;
              const f = Math.min(1, leap.t / remoteLeapTime);
              animal.mesh.position.x = THREE.MathUtils.lerp(leap.fromX, leap.toX, f); animal.mesh.position.z = THREE.MathUtils.lerp(leap.fromZ, leap.toZ, f);
              animal.mesh.userData.leapHeight = Math.sin(f * Math.PI) * (wolf ? 1.0 : 0.8);
              if (f >= 1) this.encounter ??= animal.kind;
            } else {
              // Speed builds steadily: a head start lets the walker run clear, but a slow walker is caught.
              const speed = (wolf ? 3 : 2.5) + (wolf ? 5.2 : 4.9) * Math.min(1, charge.time / 2.5);
              const step = Math.min(Math.max(distance - 0.6, 0), speed * delta);
              animal.mesh.position.x += Math.sin(animal.mesh.rotation.y) * step; animal.mesh.position.z += Math.cos(animal.mesh.rotation.y) * step;
              if (distance < remoteLeapRange) charge.leap = { t: 0, fromX: animal.mesh.position.x, fromZ: animal.mesh.position.z, toX: cameraPosition.x, toZ: cameraPosition.z };
            }
          }
        }
        animal.mesh.userData.charging = charging;
        if (!charging) animal.mesh.userData.leapHeight = 0;
        animal.mesh.position.y = groundHeight(animal.mesh.position.x, animal.mesh.position.z) + ((animal.mesh.userData.leapHeight as number | undefined) ?? 0);
        animateAnimal(animal, this.elapsed, walkingNow || charging, charging ? 1.6 : 0.45);
        animal.mesh.userData.mood = animal.mood;
        continue;
      }
      let moving = false, walking = false;
      if (isSlug(animal.kind)) {
        // Slugs wander: the heading drifts slowly and the glide pauses and resumes.
        if (delta > 0) animal.phase += Math.sin(this.elapsed * 0.17 + animal.phase * 5) * delta * 0.35;
        const glide = 0.15 + 0.85 * Math.max(0, Math.sin(this.elapsed * 0.4 + animal.phase * 3));
        position.x += Math.sin(animal.phase) * animalRules.slug.speed * glide * delta;
        position.z += Math.cos(animal.phase) * animalRules.slug.speed * glide * delta;
        animal.mesh.rotation.y = animal.phase;
      } else if (animal.mood === 'fleeing') {
        animal.wander = undefined;
        const preferred = animalMovement(animal.kind, animal.mood, away, this.elapsed, animal.phase);
        if (!alreadyFleeing) animal.direction.copy(preferred.direction);
        away.normalize();
        if (away.lengthSq() < 0.5) away.set(Math.sin(animal.phase), 0, Math.cos(animal.phase));
        let best: THREE.Vector3 | undefined;
        let bestScore = -Infinity;
        for (const angle of [0, -0.5, 0.5, -1, 1, -1.6, 1.6, -2.2, 2.2]) {
          const direction = preferred.direction.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
          const candidate = position.clone().addScaledVector(direction, 2.2);
          // Escape over land: never head into the river or pond, and look far enough ahead to turn along the shore.
          if ([1, 2.2, 4].some(reach => streamDistance(position.x + direction.x * reach, position.z + direction.z * reach) < 1.3)) continue;
          if (!inWorld(candidate.x, candidate.z, 2)) continue;
          if (remoteDens.some(den => Math.hypot(candidate.x - den.x, candidate.z - den.z) < 40)) continue;
          if (this.treePositions.some(tree => Math.hypot(candidate.x - tree.x, candidate.z - tree.z) < 0.95)) continue;
          const habitat = habitatAt(candidate.x, candidate.z);
          const cover = animal.kind !== 'red-deer' && !isElk(animal.kind) && bushAt(this.bushes, candidate.x, candidate.z, 0.7) ? 0.8 : 0;
          // No animal runs off a ledge or into a wall: ground that is steeper than it can walk counts heavily against a direction.
          const wall = [1, 2.2].some(reach => groundSteepness(position.x + direction.x * reach, position.z + direction.z * reach) > steepLimitFor(animal.kind)) ? 9 : 0;
          const score = direction.dot(preferred.direction) * 4 + direction.dot(away) + (habitat === 'dense' ? 0.3 : 0) + cover - wall;
          if (score > bestScore) { bestScore = score; best = direction; }
        }
        if (best) {
          animal.direction.lerp(best, Math.min(1, delta * 7)).normalize();
          const before = position.clone();
          position.addScaledVector(animal.direction, preferred.speed * delta);
          if (streamDistance(position.x, position.z) < 1.1) position.copy(before);
          animal.mesh.rotation.y = Math.atan2(animal.direction.x, animal.direction.z);
          moving = true;
        }
      } else if (animal.mood === 'alert') {
        // Turns to face the walker smoothly (a quick head-first look, then the body), not in one snap.
        const wanted = Math.atan2(-away.x, -away.z), remaining = turnAnimal(animal, wanted, delta);
        // A big turn is made with small shuffling steps of the feet (see `animateAnimal`), not by swivelling the body on the spot. Only the hare hops round.
        if (Math.abs(remaining) > 0.15 && animal.kind === 'hare') walking = true;
        animal.wander = undefined;
      } else {
        // Animals lying in a bush get up after a while and go about their day.
        if (animal.resting && delta > 0) {
          const until = (animal.mesh.userData.restUntil as number | undefined) ?? (animal.mesh.userData.restUntil = this.elapsed + 5 + this.idleRandom() * 12);
          if (this.elapsed >= until) { animal.resting = undefined; animal.mesh.userData.restUntil = undefined; }
        }
        if (!animal.resting) {
          const from = position.clone();
          const digging = !!animal.rooting && animal.rooting.task !== 'idle';
          const browsing = delta > 0 && !digging && this.mushroomHost && isBrowser(animal.kind)
            ? advanceBrowse(animal, { host: this.mushroomHost, claims: this.mushroomClaims, elapsed: this.elapsed, delta, random: this.idleRandom, calm: distance > animalRules[animal.kind].alert + 4 && animal.mood === 'idle', blocked: point => this.blocksWander(point, from, animal.kind) })
            : undefined;
          const rooting = delta > 0 && browsing === undefined && animal.kind === 'wild-boar'
            ? advanceRooting(animal, { field: this.acorns, elapsed: this.elapsed, delta, random: this.idleRandom, calm: distance > animalRules[animal.kind].alert + 4 && animal.mood === 'idle' && this.snoutOnGround(animal), blocked: point => this.blocksWander(point, from, animal.kind) })
            : undefined;
          walking = browsing ?? rooting ?? advanceIdleWander(animal, this.elapsed, delta, this.idleRandom, point => this.blocksWander(point, from, animal.kind));
          // A standing fox keeps its mood idle but still turns its head and body toward a nearby walker, rather than standing side-on to them.
          if (isFox(animal.kind) && !walking && animal.wander && distance < 14) { animal.wander.facing = Math.atan2(-away.x, -away.z); animal.wander.turnAt = this.elapsed + 1; }
          // A hare never swivels on the spot like a statue: a turn of any size is made with little hops.
          if (animal.kind === 'hare' && !walking && Math.abs((animal.mesh.userData.turnRemaining as number | undefined) ?? 0) > 0.2) walking = true;
        }
      }
      { const inside = clampToWorld(position.x, position.z, 1); position.x = inside.x; position.z = inside.z; }
      // Woodland animals cannot climb a cliff: if a step would put one on a wall, it stays where the ground was last gentle.
      { const data = animal.mesh.userData, last = data.lastGentle as { x: number; z: number } | undefined, limit = steepLimitFor(animal.kind);
        if (groundSteepness(position.x, position.z) > limit) {
          // On a wall with nowhere gentle remembered, it goes back to its home ground, and never stays hanging in the rock.
          const back = last ?? (groundSteepness(animal.home.x, animal.home.z) <= limit ? { x: animal.home.x, z: animal.home.z } : undefined);
          if (back) { position.x = back.x; position.z = back.z; }
        }
        else data.lastGentle = { x: position.x, z: position.z }; }
      // The rigged hare's clips lift its body themselves; only the older scan is raised through its bound here.
      position.y = groundHeight(position.x, position.z) + (animal.kind === 'hare' ? (!animal.mesh.userData.hareMixer && (moving || walking) ? hareBound(hareTime(animal.mesh.userData, this.elapsed, true), walking && !moving ? 0.4 : 1).lift : 0)
        : moving ? (isFox(animal.kind) ? Math.max(0, Math.sin(this.elapsed * foxBoundRate + 0.9)) * 0.24 : Math.abs(Math.sin(this.elapsed * 13 + animal.phase)) * 0.035) : 0);
      if (animal.mood === 'fleeing') animal.resting = undefined;
      else if (alreadyFleeing && animal.mood === 'idle' && !isSlug(animal.kind) && animal.kind !== 'red-deer' && !isElk(animal.kind)) animal.resting = bushAt(this.bushes, position.x, position.z, 0.7);
      this.poseResting(animal, delta);
      this.throwSoil(animal);
      animateAnimal(animal, this.elapsed, moving || walking, walking && !moving ? 0.4 : 1);
      animal.mesh.userData.mood = animal.mood;
    }
    if (this.elapsed - this.lastCull > 0.6) {
      this.lastCull = this.elapsed;
      // From high up trees stay drawn much further out, so the forest below reads as a forest and not bare ground.
      const reach = Math.min(1, Math.max(0, (cameraPosition.y - 12) / 120)), range = (this.lowQuality ? 38 : 62) + reach * (this.lowQuality ? 90 : 190);
      for (const group of this.treeGroups) {
        let visible = 0;
        for (const index of group.indices) {
          if (this.replacedTrees.has(index) || this.treePositions[index].distanceTo(cameraPosition) >= range) continue;
          for (const mesh of group.meshes) mesh.setMatrixAt(visible, this.treeMatrices[index]);
          visible++;
        }
        for (const mesh of group.meshes) { mesh.count = visible; mesh.instanceMatrix.needsUpdate = true; }
      }
      this.bushLayer?.cull(cameraPosition, this.lowQuality);
      // The pictures reach farther from high up too: from the summit the woods beyond the world's edge are 500-900 m off, and without them the
      // rim's bare floor would show there as a dark band round the forest.
      this.farWoods?.cull(cameraPosition, range, (this.lowQuality ? 240 : 480) + reach * (this.lowQuality ? 200 : 420), index => this.replacedTrees.has(index));
    }
    // The shadow box rides on the ground under the walker, so on the mountain's flanks too the shadows fall round them, not 30 m below them.
    const sunGround = groundHeight(cameraPosition.x, cameraPosition.z);
    this.sun.target.position.set(cameraPosition.x, sunGround, cameraPosition.z);
    this.sun.position.set(cameraPosition.x - 18, sunGround + 32, cameraPosition.z + 16);
    this.sun.target.updateMatrixWorld();
  }

  // Animals that hide in a bush lie flat while undisturbed and stand up the moment they bolt.
  private poseResting(animal: AnimalInstance, delta: number): void {
    const stored = animal.mesh.userData.restBaseScale as number | undefined;
    const base = stored ?? animal.mesh.scale.y;
    animal.mesh.userData.restBaseScale = base;
    const lying = !!animal.resting && (animal.mood === 'idle' || animal.mood === 'alert');
    const target = base * (lying ? 0.72 : 1);
    animal.mesh.scale.y = delta > 0 ? THREE.MathUtils.lerp(animal.mesh.scale.y, target, 1 - Math.exp(-delta * 6)) : target;
  }

  setQuality(low: boolean): void {
    this.lowQuality = low;
    this.lastCull = -1;
    this.sun.castShadow = !low;
    if (this.eagles) this.eagles.nestRange = low ? 34 : 58;
    if (this.grass) this.grass.count = low ? 23000 : 75000;
    if (this.plainGrass) this.plainGrass.count = low ? Math.floor(this.plainGrassFull * 0.35) : this.plainGrassFull;
    this.savannaFlora?.setGrassDensity(low ? 0.35 : 1);
    this.bogFlora?.setDensity(low);
    this.update(0, this.lastViewPosition);
  }

  resetWildlife(): void {
    this.hunts?.reset();
    this.lake?.reset();
    this.discoveries.reset(); for (const biome of this.biomes) biome.found = [];
    this.runSeed = (this.runSeed + 1 + Math.floor(Math.random() * 2147483646)) % 2147483647;
    const random = randomGenerator(this.runSeed + 103);
    this.encounter = null; this.encounterKind = null;
    this.mushroomClaims.clear();
    this.disturbances = 0;
    this.forester.reset();
    this.foresterMesh.visible = false; this.foresterSpeaking = false; this.foresterYaw = Number.NaN; this.foresterJump = null; this.foresterAir = 0; this.foresterSide = 0; this.foresterSpeed = 0; this.foresterHeading = Number.NaN;
    let remoteIndex = 0;
    let hareIndex = 0, hedgehogIndex = 0;
    const usedPerches = new Set<THREE.Vector3>();
    this.occupiedBushes.clear();
    this.turtles?.reset(); this.snakes?.reset(); this.frogs?.reset(); this.mountainSnakes?.reset(); this.desertLife?.reset(); this.steppeLife?.reset(); this.savannaLife?.reset(); this.desertSnakes?.reset(); this.savannaSnakes?.reset(); this.mountainFrogs?.reset(); this.lakeside?.reset(); this.insects?.reset(); this.lakeFrogs?.reset(); this.lakeSnakes?.reset(); this.crayfish?.reset(); this.bogFrogs?.reset(); this.bogSnakes?.reset(); this.highland?.reset(); this.beavers?.reset(); this.eagles?.reset(this.lastViewPosition);
    this.acorns?.scatter(random);
    this.berries?.scatter(randomGenerator(this.runSeed + 307));
    for (const animal of this.wildlife) {
      if (animal.kind === 'pond-turtle' || animal.kind === 'frog' || animal.kind === 'beaver' || animal.kind === 'crayfish' || isSnake(animal.kind) || isHighland(animal.kind) || isLakeside(animal.kind) || isInsect(animal.kind) || isColony(animal.kind) || isDesertCreature(animal.kind) || isSteppeCreature(animal.kind) || isSavannaCreature(animal.kind)) continue;
      if (isBird(animal.kind)) {
        const startIndex = animal.mesh.userData.startBird as number | undefined;
        if (startIndex !== undefined) {
          const spot = this.startBirdSpot(startIndex, random);
          animal.mesh.position.copy(spot); animal.home.copy(spot); animal.flight = undefined; animal.mood = 'idle'; animal.mesh.userData.baseYaw = animal.mesh.userData.perchY = undefined; animal.nextSongAt = this.elapsed + 2 + random() * 6; continue;
        }
        const available = (animal.mesh.userData.mountain ? this.mountainPerches() : this.birdPerchPool()).filter(perch => perch.position.distanceTo(animal.home) > 1 && !usedPerches.has(perch.position));
        const perch = available[Math.floor(random() * available.length)];
        usedPerches.add(perch.position);
        animal.mesh.position.copy(perch.position); animal.home.copy(perch.position); animal.flight = undefined; animal.mood = 'idle'; animal.mesh.userData.baseYaw = animal.mesh.userData.perchY = undefined; animal.nextSongAt = this.elapsed + 1 + random() * birdSongInterval * 3; continue;
      }
      const den = isRemoteAnimal(animal.kind) ? remoteDens[remoteIndex++] : null;
      const mother = animal.mother?.mesh.position;
      const location: { x: number; z: number; bush?: Bush } = mother ? { x: mother.x + Math.sin(animal.phase * 3.1) * 1.1, z: mother.z + Math.cos(animal.phase * 3.1) * 1.1, bush: animal.mother!.resting }
        : den ? remoteAnimalLocation(remoteIndex - 1, random)
        : animal.kind === 'hedgehog' && hedgehogIndex++ === 0 ? this.hedgehogStart(random)
        : animal.mesh.userData.mountain ? this.mountainSpot(random)
        : animal.kind === 'hare' && hareIndex++ === 0 ? { x: 6 + random() * 14, z: 8 + random() * 8 } : this.animalLocation(animal.kind, random);
      animal.phase = random() * Math.PI * 2;
      animal.home.set(location.x, groundHeight(location.x, location.z), location.z);
      animal.mesh.position.copy(animal.home);
      animal.resting = location.bush;
      animal.mesh.rotation.y = animal.phase;
      animal.mood = isRemoteAnimal(animal.kind) ? 'hidden' : 'idle';
      this.poseResting(animal, 0);
      animal.warning = undefined;
      abandonBrowse(animal, { claims: this.mushroomClaims, elapsed: this.elapsed, random: random });
      animal.browse = undefined; abandonRooting(animal, { field: this.acorns, elapsed: this.elapsed, random }); animal.rooting = undefined;
      animal.mesh.userData.squirrelLeap = false;
      animal.squirrel = undefined; animal.tortoise = undefined; animal.hedgehog = undefined; animal.wander = undefined; animal.mesh.rotation.x = 0;
      animal.mesh.visible = !isRemoteAnimal(animal.kind);
      animal.direction.set(0, 0, 1);
      animateAnimal(animal, 0, false);
      if (isHedgehog(animal.kind)) poseHedgehog(animal.mesh, 0, newHedgehogBehavior(animal.home, 0), false);
    }
  }

  private bushShelter(kind: AnimalKind, random: () => number): { x: number; z: number; bush: Bush } | null {
    const chance = kind === 'hare' ? 0.75 : kind === 'roe-deer' || kind === 'wild-boar' ? 0.85 : kind === 'rodent' ? 0.7 : 0;
    if (!chance || random() >= chance) return null;
    const minimum = kind === 'wild-boar' ? 1.5 : kind === 'roe-deer' ? 1.3 : kind === 'hare' ? 1 : 0.8;
    const candidates = this.bushes.filter(bush => !this.occupiedBushes.has(bush) && bush.radius >= minimum && bush.radius >= bushSpecies[bush.kind].minHideRadius * 0.9
      && !remoteDens.some(den => Math.hypot(bush.x - den.x, bush.z - den.z) < 48)
      // A sow and her piglets lie up only in a bush on level ground (the piglets lie round her within a metre and a half).
      && (!isBoar(kind) || footprintSteepness(bush.x, bush.z, boarFootprint + 1.1) <= boarSteepLimit));
    if (!candidates.length) return null;
    const bush = candidates[Math.floor(random() * candidates.length)];
    this.occupiedBushes.add(bush);
    return { x: bush.x + (random() - 0.5) * bush.radius * 0.3, z: bush.z + (random() - 0.5) * bush.radius * 0.3, bush };
  }

  private animalLocation(kind: AnimalKind, random: () => number): { x: number; z: number; bush?: Bush } {
    if (isRemoteAnimal(kind)) {
      const den = remoteDens.find(item => item.kind === kind)!;
      return { x: den.x + (random() - 0.5) * 6, z: den.z + (random() - 0.5) * 6 };
    }
    const shelter = this.bushShelter(kind, random);
    if (shelter) return shelter;
    for (let attempt = 0; attempt < 300; attempt++) {
      const x = (random() - 0.5) * 178, z = (random() - 0.5) * 178;
      if (remoteDens.some(den => Math.hypot(x - den.x, z - den.z) < 48)) continue;
      if (streamDistance(x, z) < 1.2 || this.treePositions.some(tree => Math.hypot(x - tree.x, z - tree.z) < 1.2)) continue;
      if (Math.hypot(x, z - 26) < 7) continue;
      // Tortoises live on dry ground, well away from the river and the pond.
      if (kind === 'tortoise' && (streamDistance(x, z) < 8 || habitatAt(x, z) === 'meadow')) continue;
      if (isHedgehog(kind) && this.blocksHedgehog(new THREE.Vector3(x, 0, z))) continue;
      // Boars start on level ground, with room round the sow for her piglets.
      if (isBoar(kind) && footprintSteepness(x, z, boarFootprint + 1.1) > boarSteepLimit) continue;
      return { x, z };
    }
    return { x: 10 + random() * 8, z: 8 + random() * 8 };
  }

  updateForester(delta: number, camera: THREE.Vector3, moving: boolean, quiet: boolean, forward = new THREE.Vector3(0, 0, -1)): void {
    const policy = this.forester;
    const origin = new THREE.Vector3(policy.position.x, groundHeight(policy.position.x, policy.position.z) + 1.6, policy.position.z);
    const direction = camera.clone().sub(origin);
    const ray = new THREE.Raycaster(origin, direction.clone().normalize(), 0, direction.length());
    const visible = policy.mode !== 'absent' && !ray.intersectObjects(this.obstacles, false).length;
    const before = { ...policy.position };
    this.foresterFocus.copy(camera);
    policy.update(delta, { x: camera.x, z: camera.z, moving, quiet, fx: forward.x, fz: forward.z, wet: !!this.wetAt(camera.x, camera.z) }, visible);
    if (policy.mode === 'questioning' && this.wetAt(policy.position.x, policy.position.z)) {
      // The meeting spot lies in front of the person: if that is water (they stand at the end of the pier or in the boat), he waits on the nearest dry boards or shore.
      const around = { ...policy.position };
      search: for (let radius = 0.5; radius <= 12; radius += 0.5) for (let angle = 0; angle < 16; angle++) {
        const x = around.x + Math.cos(angle / 16 * Math.PI * 2) * radius, z = around.z + Math.sin(angle / 16 * Math.PI * 2) * radius;
        if (!this.wetAt(x, z) && streamDistance(x, z) > 1.6) { policy.position.x = x; policy.position.z = z; break search; }
      }
    }
    if (policy.mode !== 'absent') this.keepForesterClear(before, delta);
    this.watchForesterProgress(delta);
    // Animate by the distance actually covered, so he never runs on the spot when something blocks the way.
    const covered = delta > 0 ? Math.hypot(policy.position.x - before.x, policy.position.z - before.z) / delta : 0;
    this.foresterSpeed += ((covered < 0.25 ? 0 : Math.min(covered, policy.speed)) - this.foresterSpeed) * (1 - Math.exp(-delta * 8));
    if (covered > 0.15) this.foresterHeading = Math.atan2(policy.position.x - before.x, policy.position.z - before.z);

    this.foresterMesh.visible = policy.mode !== 'absent';
    this.foresterMesh.position.set(policy.position.x, Math.max(groundHeight(policy.position.x, policy.position.z), onPier(policy.position.x, policy.position.z) ? pier.deckY : -Infinity, this.foresterJump ? this.foresterJump.level() : -Infinity) + this.foresterAir, policy.position.z);
    this.foresterFocus.copy(camera);
    this.turnForester(delta, true);
    this.playForester(delta);
  }

  private foresterBest = Infinity;
  private foresterStall = 0;

  /** If he makes no headway towards his goal (blocked by the lake, a tree ring, or circling), send him round via a dry waypoint. */
  private watchForesterProgress(delta: number): void {
    const policy = this.forester;
    if (policy.mode === 'absent' || policy.mode === 'questioning' || this.foresterJump || policy.waypoint) { this.foresterBest = Infinity; this.foresterStall = 0; return; }
    const goal = policy.destination;
    const distance = Math.hypot(goal.x - policy.position.x, goal.z - policy.position.z);
    if (distance < this.foresterBest - 0.8) { this.foresterBest = distance; this.foresterStall = 0; return; }
    this.foresterStall += delta;
    if (this.foresterStall < 2.5) return;
    this.foresterStall = 0; this.foresterBest = Infinity;
    const px = policy.position.x, pz = policy.position.z;
    const gx = goal.x - px, gz = goal.z - pz, gl = Math.hypot(gx, gz) || 1;
    const sideSign = Math.random() < 0.5 ? 1 : -1;
    for (const side of [sideSign, -sideSign]) for (const reach of [14, 20, 28]) for (const back of [0.3, 0, -0.3]) {
      const x = px + (gx / gl * back - gz / gl * side) * reach, z = pz + (gz / gl * back + gx / gl * side) * reach;
      if (Math.abs(x) > 98 || Math.abs(z) > 98 || this.wetAt(x, z) || streamDistance(x, z) < 2 || shoreDistance(x, z) < 3 || pondField(x, z) < 3 || this.treeNear(x, z)) continue;
      policy.detour({ x, z }); return;
    }
    policy.detour({ x: px - gx / gl * 10, z: pz - gz / gl * 10 });
  }

  private foresterJump: { from: { x: number; z: number; y: number }; to: { x: number; z: number; y: number }; t: number; duration: number; level: () => number } | null = null;
  private foresterAir = 0;
  private foresterSide = 0;
  private foresterSpeed = 0;
  private foresterHeading = Number.NaN;

  private wetAt(x: number, z: number): 'pond' | 'river' | 'lake' | null {
    if (pondField(x, z) < 1.2) return 'pond';
    if (shoreDistance(x, z) < 0.5 && !onPier(x, z, 0.5)) return 'lake';
    return Math.abs(z) <= streamExtent && streamDistance(x, z) < 0.9 ? 'river' : null;
  }

  /**
   * The forester never wades: he walks round the pond, and leaps over the river where it can be cleared.
   * Runs after the policy has moved him this frame.
   */
  private keepForesterClear(before: { x: number; z: number }, delta: number): void {
    const policy = this.forester, position = policy.position;
    if (this.foresterJump) {
      const jump = this.foresterJump;
      jump.t = Math.min(1, jump.t + delta / jump.duration);
      position.x = jump.from.x + (jump.to.x - jump.from.x) * jump.t; position.z = jump.from.z + (jump.to.z - jump.from.z) * jump.t;
      this.foresterAir = 4 * 0.85 * jump.t * (1 - jump.t);
      if (jump.t >= 1) { this.foresterJump = null; this.foresterAir = 0; }
      return;
    }
    this.foresterAir = 0;
    if (policy.mode === 'questioning') return;
    if (this.wetAt(before.x, before.z)) { // spawned or pushed into water: step out to the nearest dry ground
      for (let radius = 1; radius <= 24; radius++) for (let angle = 0; angle < 12; angle++) {
        const x = before.x + Math.cos(angle / 12 * Math.PI * 2) * radius, z = before.z + Math.sin(angle / 12 * Math.PI * 2) * radius;
        if (!this.wetAt(x, z) && streamDistance(x, z) > 1.6) { position.x = x; position.z = z; return; }
      }
      return;
    }
    const dx = position.x - before.x, dz = position.z - before.z, length = Math.hypot(dx, dz);
    if (length < 1e-6) return;
    const ux = dx / length, uz = dz / length;
    const aheadX = position.x + ux * 0.5, aheadZ = position.z + uz * 0.5;
    const wet = this.wetAt(position.x, position.z) ?? this.wetAt(aheadX, aheadZ);
    const nearPerson = Math.hypot(position.x - this.foresterFocus.x, position.z - this.foresterFocus.z) < 3.2;
    const tree = wet || nearPerson ? null : this.treeNear(position.x, position.z) ?? this.treeNear(aheadX, aheadZ);
    if (!wet && !tree) { if (pondField(position.x, position.z) > 1.8) this.foresterSide = 0; return; }
    if (wet === 'river') {
      let sawWater = false;
      for (let reach = 0.25; reach <= 12; reach += 0.25) {
        const x = position.x + ux * reach, z = position.z + uz * reach;
        if (streamDistance(x, z) < 0.9) sawWater = true;
        else if (sawWater && streamDistance(x, z) > 1.6 && pondField(x, z) > 1.3 && !this.treeNear(x, z)) {
          const from = { x: position.x, z: position.z, y: groundHeight(position.x, position.z) }, to = { x, z, y: groundHeight(x, z) };
          this.foresterJump = { from, to, t: 0, duration: Math.max(0.75, reach / 5), level: () => from.y + (to.y - from.y) * this.foresterJump!.t };
          return;
        }
      }
    }
    // Pond, a river too wide to clear, or a tree: slide round it, keeping to the same side until clear.
    const centre = wet === 'pond' ? pond : wet === 'lake' ? lake : wet === 'river' ? { x: streamCenter(position.z), z: position.z } : tree!;
    const cross = ux * (centre.z - position.z) - uz * (centre.x - position.x);
    const preferred = this.foresterSide || (cross > 0 ? -1 : 1);
    const free = (x: number, z: number) => !this.wetAt(x, z) && !this.treeNear(x, z);
    for (const side of [preferred, -preferred]) for (const turn of [0.4, 0.8, 1.2, 1.6]) {
      const angle = turn * side, cos = Math.cos(angle), sin = Math.sin(angle), vx = ux * cos - uz * sin, vz = ux * sin + uz * cos;
      if (free(before.x + vx * length, before.z + vz * length) && free(before.x + vx * (length + 0.5), before.z + vz * (length + 0.5))) {
        position.x = before.x + vx * length; position.z = before.z + vz * length; this.foresterSide = side; return;
      }
    }
    position.x = before.x; position.z = before.z;
  }

  /** The tree trunk (if any) within the forester's body clearance of the point. */
  private treeNear(x: number, z: number): THREE.Vector3 | null {
    for (const tree of this.treePositions) if (Math.hypot(tree.x - x, tree.z - z) < 0.85) return tree;
    return null;
  }

  private playForester(delta: number): void {
    animateForester(this.foresterMesh, delta, this.foresterJump ? 3.9 : this.forester.mode === 'questioning' ? 0 : this.foresterSpeed, this.foresterSpeaking, this.foresterMouth);
  }

  /** Turns the body: towards his heading while walking, towards the person once the talk starts. */
  private turnForester(delta: number, snapFirst: boolean): void {
    const policy = this.forester, focus = this.foresterFocus;
    const target = policy.mode === 'questioning'
      ? Math.atan2(focus.x - policy.position.x, focus.z - policy.position.z)
      : this.foresterSpeed > 0.4 && !Number.isNaN(this.foresterHeading) ? this.foresterHeading
      : Math.atan2(policy.destination.x - policy.position.x, policy.destination.z - policy.position.z);
    if ((snapFirst && Number.isNaN(this.foresterYaw)) || policy.mode === 'absent') this.foresterYaw = target;
    else {
      const diff = Math.atan2(Math.sin(target - this.foresterYaw), Math.cos(target - this.foresterYaw));
      const rate = policy.mode === 'questioning' ? 9 : 5;
      this.foresterYaw += Math.sign(diff) * Math.min(Math.abs(diff), delta * rate);
    }
    this.foresterMesh.rotation.y = this.foresterYaw;
  }

  /** Animation only; used while the conversation pauses the walk so the forester keeps turning, breathing and speaking. */
  animateForesterBody(delta: number): void {
    if (this.forester.mode === 'questioning') this.turnForester(delta, false);
    this.playForester(delta);
  }

  hasClearView(origin: THREE.Vector3, target: THREE.Vector3): boolean {
    const direction = target.clone().sub(origin), distance = direction.length();
    if (distance < 0.1) return true;
    const ray = new THREE.Raycaster(origin, direction.normalize(), 0.05, Math.max(0.05, distance - 0.08));
    if (ray.intersectObjects(this.obstacles, false).length) return false;
    for (let step = 0.25; step < distance - 0.08; step += 0.25) {
      const point = ray.ray.at(step, new THREE.Vector3());
      if (point.y < groundHeight(point.x, point.z) + 0.015) return false;
    }
    return true;
  }

  identifyAnimal(camera: THREE.Camera, point = new THREE.Vector2(), far = 70): { kind: AnimalKind; distance: number } | null {
    const ray = new THREE.Raycaster(); ray.setFromCamera(point, camera); ray.far = far;
    let closest: { kind: AnimalKind; distance: number } | null = null;
    for (const animal of this.wildlife) {
      if (!animal.mesh.visible) continue;
      const hit = ray.intersectObject(animal.mesh, true)[0];
      if (hit && (!closest || hit.distance < closest.distance)) closest = { kind: animal.kind, distance: hit.distance };
      // A snake is only a finger thick: anywhere along its body within a hand's width of the crosshair counts.
      else if (isInsect(animal.kind)) {
        // An insect is a speck: anywhere within a hand's width of the crosshair counts.
        const centre = animal.mesh.position.clone().add(new THREE.Vector3(0, 0.03, 0)), along = centre.clone().sub(ray.ray.origin), reach = along.length();
        if (reach < 25 && ray.ray.distanceToPoint(centre) < 0.05 + reach * 0.012 && (!closest || reach < closest.distance)) closest = { kind: animal.kind, distance: reach };
      }
      else if (isSnake(animal.kind)) {
        const body = animal.mesh.userData.snakeBody as THREE.Mesh | undefined, near = body && animal.mesh.position.distanceTo(ray.ray.origin) < 14;
        if (body && near) {
          const positions = body.geometry.getAttribute('position'), point = new THREE.Vector3(), reach = 0.1;
          body.updateWorldMatrix(true, false);
          for (let index = 0; index < positions.count; index += 3) {
            point.fromBufferAttribute(positions, index).applyMatrix4(body.matrixWorld);
            if (ray.ray.distanceSqToPoint(point) > reach * reach) continue;
            const along = point.clone().sub(ray.ray.origin).dot(ray.ray.direction);
            if (along > 0 && (!closest || along < closest.distance)) closest = { kind: animal.kind, distance: along };
          }
        }
      }
    }
    if (!closest) return null;
    const trunk = ray.intersectObjects(this.obstacles, false)[0];
    if (trunk && trunk.distance < closest.distance) return null;
    for (let distance = 0.5; distance < closest.distance; distance += 0.5) {
      const position = ray.ray.at(distance, new THREE.Vector3());
      if (position.y < groundHeight(position.x, position.z)) return null;
    }
    return closest;
  }

  /** Grass never grows through a mushroom: tufts rooted within reach of a ground mushroom's cap are left out. */
  private clearGrassAround(spawns: { position: Position; scale?: number; normal?: Position }[]): void {
    if (!this.grass || !this.grassBase) return;
    const array = this.grass.instanceMatrix.array as Float32Array, base = this.grassBase, count = base.length / 16;
    array.set(base);
    const spots = spawns.filter(spawn => !spawn.normal).map(spawn => ({ x: spawn.position.x, z: spawn.position.z, reach: 0.3 + 0.22 * (spawn.scale ?? 1) }));
    // Bucket the mushrooms on a coarse grid so each tuft only checks its neighbours.
    const cell = 1, grid = new Map<number, typeof spots>(), key = (cx: number, cz: number) => cx * 4096 + cz;
    for (const spot of spots) { const k = key(Math.floor(spot.x / cell), Math.floor(spot.z / cell)); (grid.get(k) ?? grid.set(k, []).get(k)!).push(spot); }
    for (let index = 0; index < count; index++) {
      const x = base[index * 16 + 12], z = base[index * 16 + 14], cx = Math.floor(x / cell), cz = Math.floor(z / cell);
      let hit = false;
      for (let dx = -1; dx <= 1 && !hit; dx++) for (let dz = -1; dz <= 1 && !hit; dz++) for (const spot of grid.get(key(cx + dx, cz + dz)) ?? []) if (Math.hypot(spot.x - x, spot.z - z) < spot.reach) { hit = true; break; }
      if (hit) for (let part = 0; part < 12; part++) array[index * 16 + part] = 0;
    }
    this.grass.instanceMatrix.needsUpdate = true;
  }

  spawns(): { kind: MushroomKind; position: Position; scale?: number; yaw?: number; young?: boolean; age?: number; straight?: boolean; normal?: Position }[] {
    const random = randomGenerator(this.runSeed);
    const positions = [[(random() - 0.5) * 0.04, 23.4 + (random() - 0.5) * 0.12], [-1.45 + (random() - 0.5) * 0.10, 22 + (random() - 0.5) * 0.10], [1.4 + random(), 20.8 + random()]];
    for (let index = 0; index < 200; index++) {
      const point = trail.getPoint((index + random()) / 200);
      const angle = random() * Math.PI * 2;
      const distance = 1.4 + random() * 5;
      const x = point.x + Math.cos(angle) * distance;
      const z = point.z + Math.sin(angle) * distance;
      if (streamDistance(x, z) > 1.2 && Math.hypot(x, z - 26) > 5 && !this.treePositions.some(tree => Math.hypot(tree.x - x, tree.z - z) < 0.8) && !this.bushes.some(bush => Math.hypot(bush.x - x, bush.z - z) < bush.radius + 0.4)) positions.push([x, z]);
    }
    const first: MushroomKind[] = ['porcini', 'fly-agaric', 'chanterelle'];
    // Bracket fungi (trutovik, chaga) never grow from the soil: they live on trunks only (see woodSpawns).
    const others = (Object.keys(species) as MushroomKind[]).filter(kind => species[kind].shape !== 'conk' && !['porcini', 'fly-agaric', 'chanterelle', 'hen-of-the-woods', 'honey-fungus'].includes(kind));
    const adults: { kind: MushroomKind; position: Position; scale?: number; yaw?: number; young?: boolean; age?: number; straight?: boolean; normal?: Position }[] = [
      ...positions.map(([x, z], index) => ({ kind: index < 3 ? first[index] : others[(index - 3) % others.length], position: { x, y: groundHeight(x, z), z } })),
      ...this.chanterelleGroups(),
      ...this.porciniSpawns(),
      ...this.mountainSpawns(),
    ];
    // Mushrooms rarely grow alone: beside every second full-grown one stands a young, half-size, closed-capped sibling.
    const youngRandom = randomGenerator(this.runSeed + 9127);
    const young = adults.filter(spawn => hasYoungForm(spawn.kind) && (spawn.scale ?? 1) >= 0.9).filter((_, index) => index % 2 === 0).map(parent => {
      const angle = youngRandom() * Math.PI * 2, distance = 0.22 + youngRandom() * 0.18;
      const x = parent.position.x + Math.cos(angle) * distance, z = parent.position.z + Math.sin(angle) * distance;
      return { kind: parent.kind, position: { x, y: groundHeight(x, z), z }, scale: (parent.scale ?? 1) * (0.42 + youngRandom() * 0.16), yaw: youngRandom() * Math.PI * 2, young: true };
    // A sibling that would land on a steep bank (beside a mountain trail) is left out: it would sink half into the slope.
    }).filter(spawn => groundSlope(spawn.position.x, spawn.position.z) < 0.6);
    const all = [...adults, ...young, ...this.henSpawns(), ...this.woodSpawns()];
    this.clearGrassAround(all);
    return all;
  }

  private woodSites: WoodSite[] = [];

  /** Stumps and fallen logs in the forest beside the trail: the places honey fungus grows. */
  private buildDeadwood(): void {
    const random = randomGenerator(7741), sites: WoodSite[] = [];
    const clear = (x: number, z: number, margin: number) => streamDistance(x, z) > 2 && Math.hypot(x, z - 26) > 6 && waterSurface(x, z) === undefined && !inBog(x, z, 1.5)
      && !this.treePositions.some((tree, index) => Math.hypot(tree.x - x, tree.z - z) < margin + (this.treeRadii[index] ?? 0.3)) && !this.bushes.some(bush => Math.hypot(bush.x - x, bush.z - z) < bush.radius + margin)
      && !sites.some(site => Math.hypot(site.x - x, site.z - z) < 3);
    const habitat = (x: number, z: number) => zoneAt(x, z) === 'forest' || habitatAt(x, z) === 'woodland' || habitatAt(x, z) === 'sparse';
    for (let attempt = 0; attempt < 4000 && sites.length < 18; attempt++) {
      const point = trail.getPoint(random()), angle = random() * Math.PI * 2, distance = 3 + random() * 11, x = point.x + Math.cos(angle) * distance, z = point.z + Math.sin(angle) * distance;
      if (!inWorld(x, z, 6) || !habitat(x, z)) continue;
      const stump = sites.filter(site => site.kind === 'stump').length < 10;
      if (stump) {
        if (!clear(x, z, 0.7)) continue;
        sites.push({ kind: 'stump', x, y: groundHeight(x, z) - 0.04, z, radius: 0.2 + random() * 0.18, size: 0.3 + random() * 0.45, yaw: random() * Math.PI * 2, pitch: 0 });
      } else {
        const yaw = random() * Math.PI * 2, length = 1.8 + random() * 1.8, dx = Math.cos(yaw) * length / 2, dz = -Math.sin(yaw) * length / 2;
        if (!clear(x, z, 1.2) || !clear(x + dx, z + dz, 0.5) || !clear(x - dx, z - dz, 0.5)) continue;
        const far = groundHeight(x + dx, z + dz), near = groundHeight(x - dx, z - dz);
        if (Math.abs(far - near) > 0.3) continue;
        sites.push({ kind: 'log', x, y: (far + near) / 2 - 0.02, z, radius: 0.13 + random() * 0.12, size: length, yaw, pitch: Math.atan2(far - near, length) });
      }
    }
    this.woodSites = sites;
    for (const site of sites) {
      const group = site.kind === 'stump' ? createStump(site) : createLog(site);
      group.name = site.kind === 'stump' ? 'Stump' : 'Fallen log'; this.scene.add(group);
      if (site.kind === 'stump') this.physics.createCollider(RAPIER.ColliderDesc.cylinder(site.size / 2, site.radius * 0.9).setTranslation(site.x, site.y + site.size / 2, site.z));
      else {
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, site.yaw, site.pitch, 'YZX'));
        this.physics.createCollider(RAPIER.ColliderDesc.cuboid(site.size / 2, site.radius * 0.75, site.radius * 0.75).setTranslation(site.x, site.y + site.radius * 0.8, site.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }));
      }
    }
  }

  /** Honey fungus tufts on the stumps, logs and a few trunk feet, and ten chaga on birch trunks, within a walker's reach. */
  private woodSpawns(): (WoodSpawn & { young?: boolean; age?: number; straight?: boolean })[] {
    const random = randomGenerator(this.runSeed + 8123), result: (WoodSpawn & { young?: boolean; age?: number; straight?: boolean })[] = [];
    const bracketRandom = randomGenerator(this.runSeed + 8221);
    for (const site of this.woodSites) {
      const honey = honeyOnWood(site, random);
      result.push(...honey);
      // Brackets on dead wood draw from their own stream, so the honey fungus and the rest of the woods stay where they were.
      result.push(...bracketsOnWood(site, bracketRandom, honey.map(spawn => spawn.position)));
    }
    const trunk = (index: number) => ({ x: this.treePositions[index].x, z: this.treePositions[index].z, ground: groundHeight(this.treePositions[index].x, this.treePositions[index].z), radius: this.treeRadii[index] / 1.1 });
    const near = (index: number) => Math.hypot(this.treePositions[index].x, this.treePositions[index].z - 26);
    const adults = Array.from({ length: this.adultTreeCount }, (_, index) => index).filter(index => near(index) < 70 && streamDistance(this.treePositions[index].x, this.treePositions[index].z) > 2);
    const pick = (candidates: number[], count: number) => { const pool = [...candidates], chosen: number[] = []; while (chosen.length < count && pool.length) chosen.push(pool.splice(Math.floor(random() * pool.length), 1)[0]); return chosen; };
    for (const index of pick(adults.filter(tree => this.treeModels[tree].species !== 'birch'), 5)) result.push(...honeyOnTrunk({ ...trunk(index), bark: this.barkProbe(index) }, random));
    // Chaga lives on birches only. Prefer ones by the trail; if the forest lacks them, take the nearest birches anywhere.
    const birches = Array.from({ length: this.adultTreeCount }, (_, index) => index).filter(index => this.treeModels[index].species === 'birch' && streamDistance(this.treePositions[index].x, this.treePositions[index].z) > 1.5)
      .sort((a, b) => near(a) - near(b));
    const chosen = pick(birches.slice(0, 40), 10);
    chosen.forEach((tree, index) => result.push(chagaOnTrunk(trunk(tree), index, random)));
    // Bracket fungi on the trees they favour, anywhere in the woods around the start.
    const hosts = Array.from({ length: this.adultTreeCount }, (_, index) => index).filter(index => near(index) < 110 && streamDistance(this.treePositions[index].x, this.treePositions[index].z) > 1.5 && !chosen.includes(index));
    result.push(...bracketsOnTrees(hosts.map(index => ({ ...trunk(index), species: this.treeModels[index].species, bark: this.barkProbe(index) })), random));
    return result;
  }

  /**
   * Distance from a tree's axis to its bark at a height above the ground and facing an angle, found by casting a ray at the
   * trunk's own wood: trunks are not round cylinders, and a bracket fungus must sit right on the bark.
   */
  private barkProbe(index: number): (height: number, angle: number) => number {
    const model = this.treeModels[index], matrix = this.treeMatrices[index], centre = this.treePositions[index];
    const ground = groundHeight(centre.x, centre.z), fallback = (height: number) => this.treeRadii[index] / 1.1 * 1.2 * (1 - 0.012 * height);
    const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    const wood = model.parts.filter(part => isWood(part.material)).map(part => { const mesh = new THREE.Mesh(part.geometry, material); mesh.matrixAutoUpdate = false; mesh.matrix.copy(matrix); mesh.matrixWorld.copy(matrix); return mesh; });
    const ray = new THREE.Raycaster(), origin = new THREE.Vector3(), direction = new THREE.Vector3(), cache = new Map<string, number>();
    return (height, angle) => {
      const start = this.treeRadii[index] * 3 + 0.6;
      direction.set(-Math.cos(angle), 0, -Math.sin(angle));
      origin.set(centre.x + Math.cos(angle) * start, ground + height, centre.z + Math.sin(angle) * start);
      ray.set(origin, direction); ray.far = start;
      // The first wood the ray meets may be a branch standing out from the trunk: take the first hit close to the axis.
      const key = `${Math.round(height * 25)},${Math.round(angle * 60)}`;
      if (!cache.has(key)) {
        const hit = ray.intersectObjects(wood, false).find(other => start - other.distance < this.treeRadii[index] * 2.2);
        cache.set(key, hit ? start - hit.distance : fallback(height));
      }
      return cache.get(key)!;
    };
  }

  /** Mushrooms of the mountain's forest band: only beside the trails that climb through it, on ground gentle enough to stand on. Off the trails the
   * flank is too steep: a mushroom there would half sink into the slope, and nobody could reach it to pick it. */
  private mountainSpawns(): { kind: MushroomKind; position: Position; scale: number; yaw: number }[] {
    const random = randomGenerator(this.runSeed + 5309), result: { kind: MushroomKind; position: Position; scale: number; yaw: number }[] = [];
    const kinds: MushroomKind[] = ['porcini', 'porcini', 'bay-bolete', 'chanterelle', 'chanterelle', 'fly-agaric', 'fly-agaric', 'slippery-jack', 'saffron-milkcap', 'green-russula', 'hedgehog', 'aspen-bolete', 'birch-bolete', 'sickener', 'panther-cap', 'milk-mushroom', 'deadly-webcap', 'death-cap', 'destroying-angel'];
    // The trail's cut banks and the open flank both fail this.
    const gentle = (x: number, z: number) => groundSlope(x, z) < 0.45;
    const free = (x: number, z: number) => { const gap = mountainTerrain.trailDistance(x, z); return gap > 1.1 && gap < 3.6 && zoneAt(x, z) === 'forest' && inWorld(x, z, 4) && streamDistance(x, z) > 1.4 && pathDistance(x, z) > 0.9 && waterSurface(x, z) === undefined && gentle(x, z)
      && !this.treePositions.some(tree => Math.hypot(tree.x - x, tree.z - z) < 0.8) && !this.bushes.some(bush => Math.hypot(bush.x - x, bush.z - z) < bush.radius + 0.4); };
    const add = (kind: MushroomKind, x: number, z: number, scale = 0.8 + random() * 0.45) => result.push({ kind, position: { x, y: groundHeight(x, z), z }, scale, yaw: random() * Math.PI * 2 });
    // Points beside the trails' forest stretches: a sample on a trail, then a step off to one side.
    const beside = mountainTerrain.trails.flatMap(route => route.samples).filter(sample => zoneAt(sample.x, sample.z) === 'forest');
    const nearTrail = () => { const sample = beside[Math.floor(random() * beside.length)], angle = random() * Math.PI * 2, distance = 1.2 + random() * 2.4; return { x: sample.x + Math.cos(angle) * distance, z: sample.z + Math.sin(angle) * distance }; };
    if (!beside.length) return result;
    for (let attempt = 0; attempt < 12000 && result.length < 200; attempt++) {
      const { x, z } = nearTrail();
      if (free(x, z)) add(kinds[Math.floor(random() * kinds.length)], x, z);
    }
    // Chanterelles fruit in small groups.
    for (let group = 0, attempt = 0; group < 20 && attempt < 4000; attempt++) {
      const { x: cx, z: cz } = nearTrail();
      if (!free(cx, cz)) continue;
      group++;
      for (let member = 0, count = 3 + Math.floor(random() * 5); member < count; member++) {
        const around = random() * Math.PI * 2, spread = Math.sqrt(random()) * 0.4, x = cx + Math.cos(around) * spread, z = cz + Math.sin(around) * spread;
        if (free(x, z)) add('chanterelle', x, z, 0.55 + random() * 0.6);
      }
    }
    return result;
  }

  /** Chanterelles fruit in groups: fourteen patches beside the trail holding between one and nine mushrooms each, in mixed sizes. */
  private chanterelleGroups(): { kind: MushroomKind; position: Position; scale: number; yaw: number }[] {
    const random = randomGenerator(this.runSeed + 4421);
    const free = (x: number, z: number) => streamDistance(x, z) > 1.2 && Math.hypot(x, z - 26) > 5 && !this.treePositions.some(tree => Math.hypot(tree.x - x, tree.z - z) < 0.8) && !this.bushes.some(bush => Math.hypot(bush.x - x, bush.z - z) < bush.radius + 0.4);
    const result: { kind: MushroomKind; position: Position; scale: number; yaw: number }[] = [];
    for (let patch = 0, attempts = 0; patch < 14 && attempts < 400; attempts++) {
      const point = trail.getPoint(random()), angle = random() * Math.PI * 2, distance = 1.6 + random() * 5.5;
      const cx = point.x + Math.cos(angle) * distance, cz = point.z + Math.sin(angle) * distance;
      if (!free(cx, cz)) continue;
      patch++;
      const count = 1 + Math.floor(Math.pow(random(), 1.4) * 9), spread = 0.1 + count * 0.035;
      for (let member = 0; member < count; member++) {
        const around = random() * Math.PI * 2, reach = Math.sqrt(random()) * spread;
        const x = cx + Math.cos(around) * reach, z = cz + Math.sin(around) * reach;
        if (!free(x, z)) continue;
        result.push({ kind: 'chanterelle', position: { x, y: groundHeight(x, z), z }, scale: 0.55 + random() * 0.6, yaw: random() * Math.PI * 2 });
      }
    }
    return result;
  }

  /** Seven extra porcini beside the trail, from a small young button to a full-grown cap. */
  private porciniSpawns(): { kind: MushroomKind; position: Position; scale: number; yaw: number }[] {
    const random = randomGenerator(this.runSeed + 7013);
    const sizes = [0.55, 0.68, 0.8, 0.92, 1.05, 1.18, 0.74];
    const result: { kind: MushroomKind; position: Position; scale: number; yaw: number }[] = [];
    for (let attempts = 0; result.length < sizes.length && attempts < 600; attempts++) {
      const point = trail.getPoint(random()), angle = random() * Math.PI * 2, distance = 1.4 + random() * 5;
      const x = point.x + Math.cos(angle) * distance, z = point.z + Math.sin(angle) * distance;
      if (streamDistance(x, z) > 1.2 && Math.hypot(x, z - 26) > 5 && !this.treePositions.some(tree => Math.hypot(tree.x - x, tree.z - z) < 0.8) && !this.bushes.some(bush => Math.hypot(bush.x - x, bush.z - z) < bush.radius + 0.4)) {
        result.push({ kind: 'porcini', position: { x, y: groundHeight(x, z), z }, scale: sizes[result.length], yaw: random() * Math.PI * 2 });
      }
    }
    return result;
  }

  /** Ten hens of the woods, each hugging the foot of a different tree beside the trail, in ten sizes. */
  private henSpawns(): { kind: MushroomKind; position: Position; scale: number; yaw: number }[] {
    const random = randomGenerator(this.runSeed + 6007);
    const candidates = this.treeMatrices.slice(0, this.adultTreeCount)
      .map((_, index) => ({ index, trunk: this.treePositions[index], girth: this.treeRadii[index] * 1.1 }))
      .filter(tree => {
        if (streamDistance(tree.trunk.x, tree.trunk.z) < 4 || Math.hypot(tree.trunk.x, tree.trunk.z - 26) < 8) return false;
        return pathDistance(tree.trunk.x, tree.trunk.z) < 14;
      });
    const chosen: typeof candidates = [];
    while (chosen.length < 10 && candidates.length) {
      const tree = candidates.splice(Math.floor(random() * candidates.length), 1)[0];
      if (chosen.every(other => other.trunk.distanceTo(tree.trunk) > 12)) chosen.push(tree);
    }
    return chosen.map((tree, index) => {
      const angle = random() * Math.PI * 2;
      const x = tree.trunk.x + Math.cos(angle) * tree.girth, z = tree.trunk.z + Math.sin(angle) * tree.girth;
      return { kind: 'hen-of-the-woods' as MushroomKind, position: { x, y: groundHeight(x, z), z }, scale: 0.8 + (index + random() * 0.6) / 10 * 0.6, yaw: Math.atan2(Math.cos(angle), Math.sin(angle)) };
    });
  }

  /** The eyrie sits near the top of the tallest sparse-woodland tree beside the first stretch of trail; the eagles live around it. */
  private buildEagles(): void {
    const template = this.ratTemplate; if (!template) return;
    let best = -1, bestScore = -Infinity;
    for (let index = 0; index < this.adultTreeCount; index++) {
      const trunk = this.treePositions[index], model = this.treeModels[index], fromStart = Math.hypot(trunk.x, trunk.z - 26), trail = pathDistance(trunk.x, trunk.z), habitat = habitatAt(trunk.x, trunk.z);
      if (fromStart < 20 || fromStart > 60 || trail < 5 || trail > 18 || streamDistance(trunk.x, trunk.z) < 6 || (habitat !== 'woodland' && habitat !== 'sparse')) continue;
      const height = model.height * this.treeMatrices[index].elements[5];
      const crowd = this.treePositions.reduce((count, other, otherIndex) => otherIndex < this.adultTreeCount && otherIndex !== index && Math.hypot(other.x - trunk.x, other.z - trunk.z) < 7 ? count + 1 : count, 0);
      const score = height * 1.5 - crowd * 1.3 - Math.abs(fromStart - 36) * 0.12 + (model.species === 'pine' ? 3 : model.species === 'spruce' ? -2 : 0);
      if (score > bestScore) { bestScore = score; best = index; }
    }
    if (best < 0) return;
    const trunk = this.treePositions[best], model = this.treeModels[best], height = model.height * this.treeMatrices[best].elements[5];
    // The nest leans out toward the nearest bit of trail, so it is seen from below as one walks by.
    let nearest = pathSamples[0];
    for (const point of pathSamples) if (Math.hypot(point.x - trunk.x, point.z - trunk.z) < Math.hypot(nearest.x - trunk.x, nearest.z - trunk.z)) nearest = point;
    const side = Math.atan2(nearest.z - trunk.z, nearest.x - trunk.x);
    // The tree is redrawn whole (see createEyrieTree): its trunk is thick enough at the fork to carry the nest on three limbs.
    const footRadius = Math.max(0.45, model.baseRadius * this.treeMatrices[best].elements[0]), eyrieForkRadius = Math.min(0.5, Math.max(0.34, footRadius * 0.5));
    const eagleFish = ['bream', 'perch', 'roach', 'tench', 'crucian', 'pike', 'rudd'] as const;
    let eagleFishCount = 0;
    this.eagles = new EagleLife(this.scene, {
      ground: groundHeight, limit: worldLimit, inside: inWorld,
      clearance: (x, z) => {
        if (!inWorld(x, z, 4)) return -1;
        // Not on scree, cliffs or snow: small animals live on ground they can cross.
        if (inMountainArea(x, z) && zoneAt(x, z) === 'snow') return -1;
        const here = groundHeight(x, z), slope = Math.max(Math.abs(groundHeight(x + 1.2, z) - here), Math.abs(groundHeight(x - 1.2, z) - here), Math.abs(groundHeight(x, z + 1.2) - here), Math.abs(groundHeight(x, z - 1.2) - here)) / 1.2;
        if (slope > 0.55) return -1;
        let gap = Math.min(8, streamDistance(x, z) - 1.6);
        for (let index = 0; index < this.treePositions.length; index++) {
          const tree = this.treePositions[index], dx = Math.abs(tree.x - x), dz = Math.abs(tree.z - z);
          if (dx < gap + 3 && dz < gap + 3) gap = Math.min(gap, Math.hypot(dx, dz) - this.treeRadii[index] - 0.4);
        }
        for (const bush of this.bushes) gap = Math.min(gap, Math.hypot(bush.x - x, bush.z - z) - bush.radius);
        return gap;
      },
      // Rodents, snakes and frogs live everywhere the eagles hunt, in the proportions each place suits: frogs by water, none in the desert.
      preyWeights: (x, z) => {
        const wet = streamDistance(x, z) < 16;
        if (inDesertRect(x, z)) return { rat: 1.6, frog: 0, snake: 1.8 };
        if (inSteppe(x, z) && plainDepth(x, z) > 4) return { rat: 2.2, frog: wet ? 1.2 : 0, snake: 1 };
        if (inMountainArea(x, z) && zoneAt(x, z) !== 'forest') return { rat: 1.2, frog: wet ? 1.6 : 0, snake: 1 };
        return { rat: 1, frog: wet ? 2.2 : 0.3, snake: wet ? 0.8 : 1 };
      },
      // The big north-west lake: eagles take its fish, skimming the surface and leaving a splash.
      lake: {
        level: (x, z) => shoreDistance(x, z) < 0 ? lakeLevel : undefined,
        depth: (x, z) => shoreDistance(x, z) < 0 && !onPier(x, z, 5) && Math.hypot(x - berth.x, z - berth.z) > 7 ? Math.max(0, lakeLevel - groundHeight(x, z)) : 0,
        shore: shoreDistance,
        makeFish: () => { const kind = eagleFish[eagleFishCount++ % eagleFish.length]; return { mesh: createFish(kind), kind }; },
        ripple: (x, z, size) => this.lakeFish?.ripple(x, z, size),
        splash: (x, y, z, strength) => this.onFishSplash?.(x, y, z, strength),
      },
      // In the desert the rodent an eagle takes is a ground squirrel, and a real one is lifted from the colony when the talons close.
      seized: (kind, x, z) => { if (kind === 'rat' && inDesertRect(x, z)) this.desertLife?.seizeSuslik(x, z); },
      makeRat: site => {
        if (site && inDesertRect(site.x, site.z)) { const squirrel = createSuslik(7).root; squirrel.scale.setScalar(1); const holder = new THREE.Group(); holder.add(squirrel); return holder; }
        const rodent = new THREE.Group(), body = template.source.clone();
        rodent.add(body);
        if (template.chin) rodent.userData.jaw = attachRatJaw(body, template.chin);
        rodent.scale.setScalar(2.1);
        return rodent;
      },
      nest: { trunk: trunk.clone(), trunkRadius: eyrieForkRadius, height: height * 0.9, side },
    }, randomGenerator(this.runSeed + 1777));
    this.eagles.onSound = (sound, distance, volume) => this.onEagleSound?.(sound, distance, volume);
    this.replacedTrees.add(best);
    const nestOrigin = this.eagles.nestOrigin, eyrieTree = createEyrieTree(model.parts, {
      nestHeight: height * 0.9, forkRadius: eyrieForkRadius, footRadius, nestRadius: this.eagles.nest.radius,
      nestOffset: new THREE.Vector2(nestOrigin.x - trunk.x, nestOrigin.z - trunk.z),
    }, randomGenerator(this.runSeed + 1778));
    eyrieTree.position.set(trunk.x, lowestGround(trunk.x, trunk.z, footRadius * 1.2 + 0.1) - 0.1, trunk.z); this.scene.add(eyrieTree);
    this.buildTower(this.eagles.nestOrigin, side);
  }

  /** A lookout tower on open ground a few metres from the eyrie, off the trail, with a clear view into the nest; its platform level with the nest. */
  private buildTower(nest: THREE.Vector3, side: number): void {
    const field = this.eagles; if (!field) return;
    let best: { x: number; z: number; score: number } | null = null;
    // Every direction round the nest, 6.5–14 m out.
    for (let step = 0; step < 72 * 11; step++) {
      const angle = side + (step % 72) / 72 * Math.PI * 2, radius = 6.5 + Math.floor(step / 72) * 0.75;
      const x = nest.x + Math.cos(angle) * radius, z = nest.z + Math.sin(angle) * radius;
      const height = nest.y - groundHeight(x, z) + 1.1, half = towerBaseHalf(height) + 1.4;
      if (height < 4 || !inWorld(x, z, 8) || streamDistance(x, z) < half + 3) continue;
      // Beside the trail, never on it: the trail and its plank bridges pass the tower by, with the footprint's corners (any yaw) a
      // metre clear of the trodden strip. Trees keep off the trail, so without this the open strip looks the best ground there is.
      if (pathDistance(x, z) < towerBaseHalf(height) * Math.SQRT2 + 2.5 || this.onBridge(x, z, half)) continue;
      let clear = Infinity;
      for (let index = 0; index < this.treePositions.length; index++) {
        const tree = this.treePositions[index], gap = Math.hypot(tree.x - x, tree.z - z) - this.treeRadii[index];
        if (gap < clear) clear = gap;
      }
      for (const bush of this.bushes) clear = Math.min(clear, Math.hypot(bush.x - x, bush.z - z) - bush.radius);
      if (clear < half) continue;
      let low = Infinity, high = -Infinity;
      for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const g = groundHeight(x + dx * half, z + dz * half); low = Math.min(low, g); high = Math.max(high, g); }
      // The watcher must see into the nest. Seen square from the side, the trunk rising out of the nest hides its far edge; seen from
      // the outer rim, the feeding adult stands in front of the chicks. In between (~60° off the outward side) the trunk is behind the nest.
      const offSide = Math.abs(Math.atan2(Math.sin(angle - side), Math.cos(angle - side)));
      // No other tree's trunk or crown across the line of sight (the eyrie tree itself is the nest's own).
      let blockers = 0;
      for (let index = 0; index < this.adultTreeCount; index++) {
        const tree = this.treePositions[index];
        if (Math.hypot(tree.x - nest.x, tree.z - nest.z) < 2.5) continue;
        const t = ((tree.x - x) * (nest.x - x) + (tree.z - z) * (nest.z - z)) / (radius * radius);
        if (t < 0.05 || t > 1.1) continue;
        if (Math.hypot(x + (nest.x - x) * t - tree.x, z + (nest.z - z) * t - tree.z) < this.treeRadii[index] + 2.6) blockers++;
      }
      const score = -(high - low) * 2 - Math.abs(radius - 8) * 0.4 - pathDistance(x, z) * 0.15 - Math.abs(offSide - 1.05) * 3 - blockers * 6;
      if (!best || score > best.score) best = { x, z, score };
    }
    if (!best) return;
    // The nest lies square across the middle of a wall, never behind a corner post; of the three walls without the ladder, the one
    // that leaves the ladder facing most nearly toward the nearest bit of trail, so walkers meet it as they approach.
    let nearest = pathSamples[0];
    for (const point of pathSamples) if (Math.hypot(point.x - best.x, point.z - best.z) < Math.hypot(nearest.x - best.x, nearest.z - best.z)) nearest = point;
    const toNest = Math.atan2(nest.x - best.x, nest.z - best.z), toTrail = Math.atan2(nearest.x - best.x, nearest.z - best.z);
    const yaw = [Math.PI, Math.PI / 2, -Math.PI / 2].map(turn => toNest + turn)
      .reduce((chosen, option) => Math.cos(option - toTrail) > Math.cos(chosen - toTrail) ? option : chosen);
    const tower = createTower({ x: best.x, z: best.z, ground: groundHeight, yaw, platformHeight: nest.y - groundHeight(best.x, best.z) + 1.1 });
    this.scene.add(tower.group);
    for (const box of tower.colliders) {
      this.physics.createCollider(RAPIER.ColliderDesc.cuboid(box.half.x, box.half.y, box.half.z).setTranslation(box.position.x, box.position.y, box.position.z).setRotation({ x: box.quaternion.x, y: box.quaternion.y, z: box.quaternion.z, w: box.quaternion.w }));
    }
    this.tower = tower;
    field.faceLookout(tower.group.position);
    this.buildBeeTree();
  }

  private buildFish(): void {
    const field = {
      surface: waterSurface, ground: groundHeight, pond,
      river: (z: number) => ({ x: streamCenter(z), half: Math.min(riverHalfWidth(z, -1), riverHalfWidth(z, 1)) }),
      riverZ: [-112, 112] as [number, number],
    };
    this.fish = new FishLife(this.scene, field, randomGenerator(this.runSeed + 509));
    this.rippleUniform.value = this.fish.rippleUniform.value;
    // Small fish in the calm pools of the mountain brooks (not the cascades), with their own ripples shown on the brook water.
    const pools: { x: number; z: number }[] = [];
    for (const brook of mountainTerrain.streams) {
      let lastRun = -99;
      for (const sample of brook.samples.slice(6, brook.samples.length - 8)) {
        if (sample.steep < 0.1 && sample.depth > 0.5 && sample.run - lastRun > 7 && mountainTerrain.trailDistance(sample.x, sample.z) > 6) { pools.push({ x: sample.x, z: sample.z }); lastRun = sample.run; }
      }
    }
    this.brookFish = new FishLife(this.scene, { ...field, river: () => ({ x: -999, half: 0 }), riverZ: [0, 0] as [number, number] }, randomGenerator(this.runSeed + 611), { pools, kinds: ['brown-trout', 'grayling'], perPool: 2, scale: 0.62 });
    this.brookRipple.value = this.brookFish.rippleUniform.value;
    this.brookFish.onSplash = (x, y, z, strength) => this.onFishSplash?.(x, y, z, strength);
    this.turtles = new TurtleLife(this.scene, field, randomGenerator(this.runSeed + 733));
    this.turtles.disturb = this.rippleAt;
    for (const animal of this.turtles.animals) { this.wildlife.push(animal); this.animals.push(animal.mesh); }
    this.scene.add(createPondProps(this.turtles.props));
    this.snakes = new SnakeLife(this.scene, field, randomGenerator(this.runSeed + 881), this.turtles.props, {
      counts: { 'grass-snake': snakePopulation['grass-snake'], 'smooth-snake': snakePopulation['smooth-snake'], adder: snakePopulation.adder },
      walkable: (x, z) => inWorld(x, z, 3) && streamDistance(x, z) > 2.5 && !this.treePositions.some(tree => Math.hypot(x - tree.x, z - tree.z) < 0.7),
      spot: random => {
        for (let attempt = 0; attempt < 200; attempt++) {
          const x = (random() - 0.5) * 170, z = (random() - 0.5) * 170;
          if (streamDistance(x, z) < 8 || habitatAt(x, z) === 'meadow' || remoteDens.some(den => Math.hypot(x - den.x, z - den.z) < 20) || Math.hypot(x, z - 26) < 8 || this.treePositions.some(tree => Math.hypot(x - tree.x, z - tree.z) < 1.2)) continue;
          return { x, z };
        }
        return { x: 20, z: -20 };
      },
    });
    this.snakes.disturb = this.rippleAt;
    this.snakes.onBite = kind => { this.encounter ??= kind as 'adder'; };
    for (const animal of this.snakes.animals) { this.wildlife.push(animal); this.animals.push(animal.mesh); }
    this.buildFrogs(field);
    this.buildMountainWater(field);
    this.buildBogWildlife(field);
    this.buildLakeWater(field);
    this.fish.onSplash = (x, y, z, strength) => this.onFishSplash?.(x, y, z, strength);
  }

  /** Frogs around the bog pools and the wet moss, with grass snakes and smooth snakes beside an adder or two on the drier hummocks. */
  private buildBogWildlife(field: WaterField): void {
    const props = this.turtles!.props;
    const open = (x: number, z: number) => inBog(x, z, 1.5) && poolField(x, z) > 1.45 && waterSurface(x, z) === undefined
      && !this.treePositions.some(tree => Math.hypot(x - tree.x, z - tree.z) < 0.7) && !this.bushes.some(bush => Math.hypot(bush.x - x, bush.z - z) < bush.radius * 0.8 + 0.2);
    const around = (random: () => number, inner: number, outer: number) => {
      for (let attempt = 0; attempt < 400; attempt++) {
        const lobes = pools[Math.floor(random() * pools.length)].lobes, pool = lobes[Math.floor(random() * lobes.length)], angle = random() * Math.PI * 2, reach = inner + random() * (outer - inner);
        const x = pool.x + Math.cos(angle) * pool.rx * reach, z = pool.z + Math.sin(angle) * pool.rz * reach;
        if (open(x, z)) return { x, z };
      }
      return { x: bog.x + 8, z: bog.z };
    };
    this.bogFrogs = new FrogLife(this.scene, field, randomGenerator(this.runSeed + 2111), props, {
      count: 9, habitat: 'pond', noPerches: true, onPerches: 0, walkable: open,
      spot: (_habitat, random) => around(random, 1.5, 2.6),
    });
    this.bogFrogs.disturb = this.rippleAt;
    this.bogFrogs.splash = (x, y, z, strength) => this.onFishSplash?.(x, y, z, strength);
    for (const animal of this.bogFrogs.animals) { this.wildlife.push(animal); this.animals.push(animal.mesh); }
    this.bogSnakes = new SnakeLife(this.scene, field, randomGenerator(this.runSeed + 3037), props, {
      counts: { 'grass-snake': 2, 'smooth-snake': 2, adder: 2 },
      walkable: open,
      spot: random => around(random, 1.6, 3.4),
    });
    this.bogSnakes.disturb = this.rippleAt;
    this.bogSnakes.onBite = kind => { this.encounter ??= kind as 'adder'; };
    for (const animal of this.bogSnakes.animals) { this.wildlife.push(animal); this.animals.push(animal.mesh); }
  }

  /** Frogs along the mountain's brooks and adders and smooth snakes sunning themselves on its meadows and rocks. */
  private buildMountainWater(field: WaterField): void {
    const props = this.turtles!.props;
    const open = (x: number, z: number) => inWorld(x, z, 3)
      && !this.treePositions.some(tree => Math.hypot(x - tree.x, z - tree.z) < 0.7) && !this.bushes.some(bush => Math.hypot(bush.x - x, bush.z - z) < bush.radius * 0.8 + 0.2);
    this.mountainFrogs = new FrogLife(this.scene, field, randomGenerator(this.runSeed + 1409), props, {
      count: 7, habitat: 'river', noPerches: true, onPerches: 0, walkable: (x, z) => open(x, z) && mountainTerrain.trailDistance(x, z) > 1.4,
      spot: (_habitat, random) => {
        for (let attempt = 0; attempt < 300; attempt++) {
          const brook = mountainTerrain.streams[Math.floor(random() * mountainTerrain.streams.length)], sample = brook.samples[Math.floor(random() * brook.samples.length)];
          const side = random() < 0.5 ? -1 : 1, x = sample.x + side * (1 + random() * 2.6), z = sample.z + (random() - 0.5) * 2;
          const d = mountainTerrain.streamDistance(x, z);
          if (d > 1 && d < 4.2 && open(x, z) && zoneAt(x, z) !== 'rock' && waterSurface(x, z) === undefined && mountainTerrain.trailDistance(x, z) > 1.6) return { x, z };
        }
        const sample = mountainTerrain.streams[0].samples[10]; return { x: sample.x + 1.5, z: sample.z };
      },
    });
    this.mountainFrogs.disturb = this.rippleAt;
    this.mountainFrogs.splash = (x, y, z, strength) => this.onFishSplash?.(x, y, z, strength);
    for (const animal of this.mountainFrogs.animals) { this.wildlife.push(animal); this.animals.push(animal.mesh); }
    this.mountainSnakes = new SnakeLife(this.scene, field, randomGenerator(this.runSeed + 887), props, {
      counts: { 'grass-snake': 0, 'smooth-snake': 2, adder: 3 },
      walkable: (x, z) => { const zone = inMountainArea(x, z) ? zoneAt(x, z) : null; return (zone === 'meadow' || zone === 'rock') && inWorld(x, z, 3) && streamDistance(x, z) > 2.5 && !this.treePositions.some(tree => Math.hypot(x - tree.x, z - tree.z) < 0.7); },
      spot: random => {
        for (let attempt = 0; attempt < 300; attempt++) {
          const angle = random() * Math.PI * 2, reach = (6 + random() * 14) * mountainScale * spurStretch(angle), x = mountain.x + Math.cos(angle) * reach, z = mountain.z + Math.sin(angle) * reach, zone = zoneAt(x, z);
          if ((zone === 'meadow' || zone === 'rock') && inWorld(x, z, 4) && mountainTerrain.trailDistance(x, z) > 3.2 && streamDistance(x, z) > 3) return { x, z };
        }
        return { x: mountain.x - 12 * mountainScale, z: mountain.z + 5 * mountainScale };
      },
    });
    this.mountainSnakes.disturb = this.rippleAt;
    this.mountainSnakes.onBite = kind => { this.encounter ??= kind as 'adder'; };
    for (const animal of this.mountainSnakes.animals) { this.wildlife.push(animal); this.animals.push(animal.mesh); }
    // Desert snakes: harmless whip snakes and sand boas; venomous cobras, sand vipers and Halys pit vipers.
    const sandy = (x: number, z: number) => inDesertRect(x, z, 8) && desertAmount(x, z) > 0.85;
    this.desertSnakes = new SnakeLife(this.scene, { ...field, ground: terrainGround }, randomGenerator(this.runSeed + 5507), props, {
      counts: desertSnakePopulation, walkable: sandy,
      spot: random => {
        for (let attempt = 0; attempt < 200; attempt++) { const x = desert.x0 + 20 + random() * (desert.x1 - desert.x0 - 40), z = desert.z0 + 12 + random() * (desert.z1 - desert.z0 - 24); if (sandy(x, z)) return { x, z }; }
        return { x: 200, z: 20 };
      },
    });
    this.desertSnakes.onBite = kind => { this.encounter ??= 'adder'; this.encounterKind = kind; };
    for (const animal of this.desertSnakes.animals) { this.wildlife.push(animal); this.animals.push(animal.mesh); }
    // Savanna snakes: the same cobras and sand vipers (stand-ins for mambas and puff adders) and whip snakes, in the dry grass away from the water holes.
    const veld = (x: number, z: number) => inSavannaRect(x, z, 10) && savannaHoleAt(x, z) < 0;
    this.savannaSnakes = new SnakeLife(this.scene, { ...field, ground: terrainGround }, randomGenerator(this.runSeed + 5611), props, {
      counts: { ...desertSnakePopulation, 'whip-snake': 3, 'sand-boa': 0, cobra: 4, 'sand-viper': 3, halys: 0 }, walkable: veld,
      spot: random => {
        for (let attempt = 0; attempt < 200; attempt++) { const x = savanna.x0 + 20 + random() * (savanna.x1 - savanna.x0 - 40), z = savanna.z0 + 20 + random() * (savanna.z1 - savanna.z0 - 40); if (veld(x, z)) return { x, z }; }
        return { x: savanna.x0 + 60, z: savanna.z0 + 60 };
      },
    });
    this.vultures = new VultureSoar(this.scene, groundHeight, randomGenerator(this.runSeed + 5719));
    this.savannaSnakes.onBite = kind => { this.encounter ??= 'adder'; this.encounterKind = kind; };
    for (const animal of this.savannaSnakes.animals) { this.wildlife.push(animal); this.animals.push(animal.mesh); }
  }

  /** Twenty edible frogs in the grass along the pond and the river, with flat stones in the river for them to bask on. */
  private buildFrogs(field: WaterField): void {
    const stones = planRiverStones(field, Array.from({ length: 16 }, (_, index) => -76 + index * 10.5));
    this.scene.add(createFrogStones(stones));
    // Open ground for a frog to hop over: clear of trees and bushes (the frogs themselves keep out of open water).
    const open = (x: number, z: number) => inWorld(x, z, 3)
      && !this.treePositions.some(tree => Math.hypot(x - tree.x, z - tree.z) < 0.7) && !this.bushes.some(bush => Math.hypot(bush.x - x, bush.z - z) < bush.radius * 0.8 + 0.2);
    const dry = (x: number, z: number) => open(x, z) && streamDistance(x, z) > 0.95 && pondField(x, z) > 1.03 && pathDistance(x, z) > 0.9 && Math.hypot(x, z - 26) > 3;
    this.frogs = new FrogLife(this.scene, field, randomGenerator(this.runSeed + 1301), this.turtles!.props, {
      stones, walkable: open,
      spot: (habitat, random) => {
        for (let attempt = 0; attempt < 300; attempt++) {
          if (habitat === 'pond') {
            const x = pond.x + (random() * 2 - 1) * pond.rx * 1.55, z = pond.z + (random() * 2 - 1) * pond.rz * 1.55, edge = pondField(x, z);
            if (edge > 1.08 && edge < 1.45 && dry(x, z)) return { x, z };
          } else {
            const z = -82 + random() * 160, side = random() < 0.5 ? -1 : 1, x = streamCenter(z) + side * (streamHalfWidth(z, side) + 0.3 + random() * 3.8);
            if (streamDistance(x, z) > 1 && streamDistance(x, z) < 4.5 && dry(x, z)) return { x, z };
          }
        }
        return { x: pond.x, z: pond.z + pond.rz * 1.3 };
      },
    });
    this.frogs.disturb = this.rippleAt;
    this.frogs.splash = (x, y, z, strength) => this.onFishSplash?.(x, y, z, strength);
    for (const animal of this.frogs.animals) { this.wildlife.push(animal); this.animals.push(animal.mesh); }
  }

  /** The beaver pair and their half-built dam; the river's water level and width follow the dam as sticks go in. */
  private buildBeavers(): void {
    const field = {
      surface: waterSurface, ground: groundHeight, center: streamCenter, edge: riverHalfWidth, damZ: damSite.z, crest: damCrest(),
      setProgress: (progress: number) => { setDamProgress(progress); this.refreshRiver(); },
    };
    this.beavers = new BeaverLife(this.scene, field, randomGenerator(this.runSeed + 1701));
    this.beavers.disturb = this.rippleAt;
    for (const animal of this.beavers.animals) { this.wildlife.push(animal); this.animals.push(animal.mesh); }
  }

  /** Re-lays the river ribbon after the dam changed the water level. */
  private refreshRiver(): void {
    const geometry = this.riverGeometry; if (!geometry) return;
    const position = geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let index = 0; index <= 800; index++) {
      const z = -streamExtent + index / 800 * streamExtent * 2, center = streamCenter(z);
      for (const side of [-1, 1]) position.setXYZ(index * 2 + (side + 1) / 2, center + side * riverHalfWidth(z, side), riverSurface(z), z);
    }
    position.needsUpdate = true; geometry.computeVertexNormals(); geometry.computeBoundingSphere();
  }

  /** The big lake in the north-west basin: wind-ruffled water over a sandy bed, with a shoal of fish that play in it. */
  /** The stony cove on the lake's north-west shore: boulders, fallen trees, snags and gravel, and the crayfish that live there. */
  private buildCove(): void {
    const plan = planCove(groundHeight, this.treePositions);
    this.cove = plan;
    this.scene.add(createCove(plan));
    // The walker stumbles over the big stones and the wood, not over pebbles.
    for (const stone of plan.stones) if (Math.min(stone.rx, stone.rz) > 0.24) this.physics.createCollider(RAPIER.ColliderDesc.ball(Math.min(stone.rx, stone.rz) * 0.85).setTranslation(stone.x, stone.y + stone.ry * 0.15, stone.z));
    for (const log of plan.logs) {
      const site = log.site, q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, site.yaw, site.pitch, 'YZX'));
      this.physics.createCollider(RAPIER.ColliderDesc.cuboid(site.size / 2, site.radius * 0.75, site.radius * 0.75).setTranslation(site.x, site.y + site.radius * 0.8, site.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }));
    }
    for (const snag of plan.snags) this.physics.createCollider(RAPIER.ColliderDesc.ball(snag.radius * 1.4).setTranslation(snag.x, snag.y + snag.radius, snag.z));
    this.coveClear.value.set(coveCentre.x, coveCentre.z, 22, 1);
    if (!crayfishModelLoaded()) return;
    this.crayfish = new CrayfishLife(this.scene, {
      bed: (x, z) => coveBed(plan, groundHeight, x, z), waterLevel: lakeLevel, shore: shoreDistance,
      blocked: (x, z, radius, allow) => coveBlocked(plan, x, z, radius, allow as CovePlan['stones'][number] | undefined),
      perches: plan.perches, dens: plan.dens, fishSpots: plan.fishSpots, centre: coveCentre,
    }, randomGenerator(this.runSeed + 9127));
    this.lakeSilt.value = this.crayfish.silt.uniform.value;
    for (const animal of this.crayfish.animals) { this.wildlife.push(animal); this.animals.push(animal.mesh); }
  }

  private buildLake(): void {
    this.scene.add(createLakeWater({ time: this.waterTime, ripples: this.lakeRipple, silt: this.lakeSilt, clear: this.coveClear }));
    this.buildCove();
    const field = {
      surface: waterSurface, ground: groundHeight, pond,
      river: () => ({ x: -999, half: 0 }), riverZ: [0, 0] as [number, number],
    };
    // Fish gather at their species' haunts (the same places the fish map shows): a small school at each.
    const pools: { x: number; z: number }[] = [], kinds: FishKind[] = [];
    for (const info of lakeFish) for (const haunt of info.haunts) { pools.push({ x: lake.x + haunt.dx, z: lake.z + haunt.dz }); kinds.push(info.kind); }
    this.lakeFish = new FishLife(this.scene, field, randomGenerator(this.runSeed + 4423), { pools, kinds, perPool: 3, scale: 1, leash: 9 });
    this.lakeRipple.value = this.lakeFish.rippleUniform.value;
    this.lakeFish.onSplash = (x, y, z, strength) => this.onFishSplash?.(x, y, z, strength);
    // To reach anyone at the lake the forester walks the lake path: first to its gate on the forest's north edge.
    const lakeWalk = lakePath.getPoints(48);
    this.forester.route = (from, goal) => {
      // He never wades: a goal in the water is moved to the nearest dry spot (the pier counts as dry), and the lake is reached only along its path.
      let to = goal;
      if (this.wetAt(to.x, to.z)) {
        search: for (let radius = 1; radius <= 40; radius++) for (let angle = 0; angle < 16; angle++) {
          const x = goal.x + Math.cos(angle / 16 * Math.PI * 2) * radius, z = goal.z + Math.sin(angle / 16 * Math.PI * 2) * radius;
          if (!this.wetAt(x, z) && streamDistance(x, z) > 1.6) { to = { x, z }; break search; }
        }
      }
      if (to.z >= -112) return to === goal ? null : to;
      if (from.z > -107) return { x: -29.5, z: -108 };
      let nearest = 0, best = Infinity;
      lakeWalk.forEach((point, index) => { const d = Math.hypot(point.x - from.x, point.z - from.z); if (d < best) { best = d; nearest = index; } });
      // Away from the path, rejoin it; on it, follow it a few steps ahead; past its end, go straight to the goal.
      if (best > 6) return { x: lakeWalk[nearest].x, z: lakeWalk[nearest].z };
      if (nearest < lakeWalk.length - 3 && Math.hypot(to.x - from.x, to.z - from.z) > 8) return { x: lakeWalk[nearest + 2].x, z: lakeWalk[nearest + 2].z };
      return to;
    };
    this.lake = new LakeActivity({
      scene: this.scene, ground: groundHeight,
      ripple: (x, z, size) => this.lakeFish?.ripple(x, z, size),
      splash: (x, y, z, strength) => this.onFishSplash?.(x, y, z, strength),
      collide: box => { this.physics.createCollider(RAPIER.ColliderDesc.cuboid(box.hx, box.hy, box.hz).setTranslation(box.x, box.y, box.z)); },
    });
  }

  private buildPond(): void {
    const segments = 72, positions = [pond.x, pondSurface(), pond.z], uv = [0.5, 0.5], indices: number[] = [];
    for (let index = 0; index <= segments; index++) {
      const angle = index / segments * Math.PI * 2, edge = 1 + Math.sin(angle * 3 + 1) * 0.12 + Math.sin(angle * 5) * 0.07;
      // Overshoot the shoreline slightly; the terrain hides the rim.
      const x = pond.x + Math.cos(angle) * pond.rx * edge * 1.02, z = pond.z + Math.sin(angle) * pond.rz * edge * 1.02;
      positions.push(x, pondSurface(), z); uv.push(0.5 + Math.cos(angle) * 0.5, 0.5 + Math.sin(angle) * 0.5);
      if (index < segments) indices.push(0, index + 2, index + 1);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.setIndex(indices); geometry.computeVertexNormals();
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256;
    const context = canvas.getContext('2d')!; context.fillStyle = '#5f8f86'; context.fillRect(0, 0, 256, 256);
    const random = randomGenerator(411);
    for (let index = 0; index < 160; index++) {
      context.strokeStyle = `rgba(230,244,232,${random() * 0.2})`; context.lineWidth = 1 + random();
      const x = random() * 256, y = random() * 256; context.beginPath(); context.ellipse(x, y, 6 + random() * 14, 2 + random() * 3, random() * 3, 0, Math.PI * 2); context.stroke();
    }
    this.pondTexture = new THREE.CanvasTexture(canvas); this.pondTexture.colorSpace = THREE.SRGBColorSpace; this.pondTexture.wrapS = this.pondTexture.wrapT = THREE.RepeatWrapping; this.pondTexture.repeat.set(3, 3);
    const material = new THREE.MeshStandardMaterial({ map: this.pondTexture, color: '#b3d6cc', roughness: 0.14, metalness: 0.12, transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide });
    material.onBeforeCompile = shader => {
      shader.uniforms.uRipples = this.rippleUniform; shader.uniforms.uDrift = { value: 0 };
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWaterWorld;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWaterWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWaterWorld;\n' + rippleGlsl.declarations)
        .replace('#include <map_fragment>', '#include <map_fragment>\nvec2 waterPoint = vWaterWorld.xz;\n' + rippleGlsl.compute + '\n' + rippleGlsl.colour)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + rippleGlsl.normal);
    };
    const water = new THREE.Mesh(geometry, material); water.name = 'Pond'; this.scene.add(water);
    // Clay-silted water: the same shader, tinted a muddy brown-green.
    const clayWater = material.clone(); clayWater.onBeforeCompile = material.onBeforeCompile; (clayWater as THREE.MeshStandardMaterial).color.set('#b9a67f'); clayWater.opacity = 0.72;
    this.buildSavannaWater(clayWater);
    this.buildOasisWater(material);
  }

  /** The oasis pond: the pond's water laid over the hollow, its edge following the wobbling shoreline. */
  private buildOasisWater(material: THREE.Material): void {
    const segments = 72, level = oasisSurface(), positions = [oasis.x, level, oasis.z], uv = [0.5, 0.5], indices: number[] = [], cos = Math.cos(oasis.tilt), sin = Math.sin(oasis.tilt);
    for (let step = 0; step <= segments; step++) {
      const angle = step / segments * Math.PI * 2, wobble = 1 + Math.sin(angle * 3 + 0.7) * 0.1 + Math.sin(angle * 5 + 2) * 0.06, u = Math.cos(angle) * wobble * oasis.rx * 1.03, v = Math.sin(angle) * wobble * oasis.rz * 1.03;
      positions.push(oasis.x + u * cos - v * sin, level, oasis.z + u * sin + v * cos); uv.push(0.5 + Math.cos(angle) * 0.5, 0.5 + Math.sin(angle) * 0.5);
      if (step < segments) indices.push(0, step + 2, step + 1);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.setIndex(indices); geometry.computeVertexNormals();
    const water = new THREE.Mesh(geometry, material); water.name = 'Oasis pond'; this.scene.add(water);
  }

  /** The savanna's lakes: the pond's water laid over each hollow, its edge following the wobbling shoreline (it overshoots slightly; the bank hides the rim). */
  private buildSavannaWater(material: THREE.Material): void {
    waterholes.forEach((hole, index) => {
      const segments = 96, positions = [hole.x, savannaWaterSurface(index), hole.z], uv = [0.5, 0.5], indices: number[] = [], cos = Math.cos(hole.tilt), sin = Math.sin(hole.tilt);
      for (let step = 0; step <= segments; step++) {
        const angle = step / segments * Math.PI * 2, wobble = 1 + Math.sin(angle * 3 + hole.x) * 0.09 + Math.sin(angle * 7 + 1) * 0.04;
        const u = Math.cos(angle) * wobble * hole.rx * 1.03, v = Math.sin(angle) * wobble * hole.rz * 1.03;
        positions.push(hole.x + u * cos - v * sin, savannaWaterSurface(index), hole.z + u * sin + v * cos); uv.push(0.5 + Math.cos(angle) * 0.5, 0.5 + Math.sin(angle) * 0.5);
        if (step < segments) indices.push(0, step + 2, step + 1);
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geometry.setIndex(indices); geometry.computeVertexNormals();
      const water = new THREE.Mesh(geometry, material); water.name = `Savanna water hole ${index + 1}`; this.scene.add(water);
    });
  }

  /** The mountain brooks: ribbons of water in the river's own colour and material, flowing along their winding course and foaming in the cascade. */
  private buildBrooks(): void {
    const material = new THREE.MeshStandardMaterial({ map: this.streamTexture, color: '#b5dad2', roughness: 0.22, metalness: 0.15, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false });
    material.onBeforeCompile = shader => {
      shader.uniforms.uFlowTime = this.waterTime;
      shader.uniforms.uRipples = this.brookRipple; shader.uniforms.uDrift = { value: 0.1 };
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aBrook;\nvarying vec4 vBrook;\nvarying vec3 vWaterWorld;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvBrook = aBrook;\nvWaterWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vBrook;\nvarying vec3 vWaterWorld;\nuniform float uFlowTime;\n' + rippleGlsl.declarations + `
        float brookHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float brookNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
          return mix(mix(brookHash(i), brookHash(i + vec2(1.0, 0.0)), u.x), mix(brookHash(i + vec2(0.0, 1.0)), brookHash(i + vec2(1.0, 1.0)), u.x), u.y);
        }`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
        vec2 waterPoint = vWaterWorld.xz;
        float run = vBrook.x, steep = vBrook.y, edgeFade = vBrook.z, fall = vBrook.w;
        float across = vMapUv.x;
        float speed = 1.0 + steep * 2.2;
        float ripple = sin(run * 22.0 - uFlowTime * 6.0 * speed + sin(across * 18.0 + uFlowTime * 0.8) * 0.9);
        float streak = sin(across * 16.0 + run * 0.45);
        float brightCrests = pow(max(0.0, ripple), 10.0) * (0.25 + 0.75 * streak * streak);
        vec2 flowUv = vMapUv + vec2(sin(run * 0.7) * 0.02, -uFlowTime * 0.20 * speed);
        vec4 sampledWater = texture2D(map, flowUv);
        diffuseColor *= vec4(sampledWater.rgb * (0.82 + ripple * 0.18), sampledWater.a);
        diffuseColor.a *= smoothstep(0.0, 0.045, across) * (1.0 - smoothstep(0.955, 1.0, across)) * edgeFade;
        // White water comes in broken patches drifting downstream (where the current breaks over a stone), never in bands across the stream:
        // on a riffle the water stays as clear as on a calm stretch, the bed showing through, with only a few flecks; the cascade itself froths.
        vec2 foamPoint = vec2(across * 5.0, run * 1.3 - uFlowTime * 1.1 * speed);
        float patches = brookNoise(foamPoint) * 0.65 + brookNoise(foamPoint * 2.7 + 3.1) * 0.35;
        float flecks = smoothstep(0.6, 0.85, patches) * steep * (1.0 - fall) * 0.45;
        float froth = fall * steep * (0.12 + 0.55 * smoothstep(0.45, 0.8, patches));
        float foam = max(flecks, froth);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.87, 0.95, 0.92), clamp(foam * 0.8 + brightCrests * 0.38, 0.0, 0.88));
        diffuseColor.a = clamp(diffuseColor.a + foam * 0.45 * edgeFade, 0.0, 0.9);
        ${rippleGlsl.compute}
        ${rippleGlsl.colour}
      `);
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + rippleGlsl.normal);
    };
    // The water is a mesh laid over the channel, not a flat strip: several points across (closer together toward the banks, where the water
    // meets the ground) and two rows to every sample along. Each point keeps to the water's level, except where the ground beneath falls away
    // (the downhill bank of a channel cut across a slope, a hollow): there it sinks onto the ground, so the water's edge lies on the earth
    // and never hangs in the air. Where the ground rises above the level the point is simply buried, and the shoreline is where they meet.
    const acrossSteps = [-1, -0.88, -0.72, -0.5, -0.25, 0, 0.25, 0.5, 0.72, 0.88, 1], columns = acrossSteps.length, rowsPerSample = 2;
    for (const brook of mountainTerrain.streams) {
      const positions: number[] = [], uv: number[] = [], extra: number[] = [], indices: number[] = [], samples = brook.samples, count = samples.length;
      const rows = samples.map((point, index) => {
        const before = samples[Math.max(0, index - 1)], after = samples[Math.min(count - 1, index + 1)];
        const tangent = new THREE.Vector2(after.x - before.x, after.z - before.z).normalize();
        // The water spreads a little where it nears the river so the two surfaces overlap and read as one.
        const inFall = brook.fall && index >= brook.fall.from - 1 && index <= brook.fall.to + 1 ? brook.fall.power * 0.22 : 0;
        const reach = point.half + 0.1 + THREE.MathUtils.smoothstep(index, count - 9, count - 1) * 0.3 + inFall;
        const fade = Math.min(1, index / 4) * (1 - THREE.MathUtils.smoothstep(index, count - 4, count - 1) * 0.9);
        // 1 over the cascade (and a sample either side), where the water froths; 0 elsewhere.
        const cascade = brook.fall && index >= brook.fall.from - 1 && index <= brook.fall.to + 1 ? 1 : 0;
        // Near and in the river the brook's water must stay level to merge with the river's surface, so it is not laid on the river bed.
        const fromRiver = Math.abs(point.x - streamCenter(point.z)) - riverHalfWidth(point.z, Math.sign(point.x - streamCenter(point.z)) || 1);
        const drape = THREE.MathUtils.smoothstep(fromRiver, 1, 4);
        return { x: point.x, z: point.z, nx: -tangent.y, nz: tangent.x, surface: point.surface, half: point.half, depth: point.depth, reach, run: point.run, steep: point.steep, fade, cascade, drape };
      });
      const mix = (a: number, b: number, t: number) => a + (b - a) * t;
      for (let index = 0; index < count; index++) for (let part = 0; part < (index < count - 1 ? rowsPerSample : 1); part++) {
        const a = rows[index], b = rows[Math.min(count - 1, index + 1)], t = part / rowsPerSample;
        const x = mix(a.x, b.x, t), z = mix(a.z, b.z, t), surface = mix(a.surface, b.surface, t), half = mix(a.half, b.half, t), depth = mix(a.depth, b.depth, t);
        const run = mix(a.run, b.run, t), steep = mix(a.steep, b.steep, t), fadeAlong = mix(a.fade, b.fade, t), drape = mix(a.drape, b.drape, t);
        const cascade = t < 0.5 ? a.cascade : b.cascade, normalLength = Math.hypot(mix(a.nx, b.nx, t), mix(a.nz, b.nz, t)) || 1;
        const nx = mix(a.nx, b.nx, t) / normalLength, nz = mix(a.nz, b.nz, t) / normalLength;
        for (const step of acrossSteps) {
          // Beyond the channel the water may lap a little way up or down each bank; how far wanders along the brook, so the edge is never a ruled line.
          const side = Math.sign(step) || 1, wander = Math.sin(run * 1.1 + side * 1.7) * Math.cos(run * 0.43 + side * 0.9) * 0.6 + Math.sin(run * 3.7 + side * 4.1) * 0.4;
          const lap = (0.1 + half * 0.6) * (0.6 + 0.4 * wander);
          const outer = mix(a.reach, b.reach, t) + lap, offset = step * outer, distance = Math.abs(offset);
          const px = x + nx * offset, pz = z + nz * offset, ground = groundHeight(px, pz);
          // How far above the ground the water may stand here: its full depth (and a little more, for a pool) on the centre line, a film at the edge.
          const standing = mix(depth + 0.25, 0.03, THREE.MathUtils.smoothstep(distance, half * 0.5, outer));
          positions.push(px, surface + (Math.min(surface, ground + standing) - surface) * drape, pz);
          // Shallow water over the banks is all but clear, and the band past the channel is only a wet film where the water laps the bank, so
          // the water fades from well inside the channel to nothing at its edge, more or less early along the brook: no ruled shoreline.
          const fade = fadeAlong * (1 - THREE.MathUtils.smoothstep(distance, half * (0.5 + 0.25 * wander), outer));
          uv.push((step + 1) / 2, run / (streamExtent * 2)); extra.push(run, steep, fade, cascade);
        }
      }
      const rowCount = positions.length / 3 / columns;
      for (let row = 0; row < rowCount - 1; row++) for (let column = 0; column < columns - 1; column++) {
        const base = row * columns + column;
        indices.push(base, base + 1, base + columns, base + 1, base + columns + 1, base + columns);
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geometry.setAttribute('aBrook', new THREE.Float32BufferAttribute(extra, 4));
      geometry.setIndex(indices); geometry.computeVertexNormals();
      const water = new THREE.Mesh(geometry, material);
      water.name = 'Mountain brook'; water.renderOrder = 1; this.scene.add(water);
    }
    this.waterSpray = new WaterSpray(this.scene, mountainTerrain.streams.filter(brook => brook.fall).map(brook => ({ fall: brook.fall!, samples: brook.samples })), randomGenerator(this.runSeed + 1777));
    this.buildBrookProps();
  }

  /** Pebbles, boulders and washed-up branches in and beside the brooks. */
  private buildBrookProps(): void {
    const random = randomGenerator(this.runSeed + 1881);
    const stoneMaterial = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 }), woodMaterial = new THREE.MeshStandardMaterial({ color: '#5b4733', roughness: 0.95 });
    const stones: { x: number; y: number; z: number; size: number; squash: number; spin: number }[] = [];
    const logs: THREE.BufferGeometry[] = [];
    for (const brook of mountainTerrain.streams) {
      const samples = brook.samples, count = samples.length, fall = brook.fall;
      for (let index = 3; index < count - 4; index++) {
        const sample = samples[index], inFall = fall && index >= fall.from - 1 && index <= fall.to + 2;
        const before = samples[index - 1], after = samples[index + 1], tx = after.x - before.x, tz = after.z - before.z, length = Math.hypot(tx, tz) || 1, nx = -tz / length, nz = tx / length;
        // More stones on the steep runs, a scatter elsewhere, and a few large ones that split the current.
        const amount = (inFall ? 1.6 : 0.35 + sample.steep * 1.1);
        for (let attempt = 0; attempt < 3; attempt++) {
          if (random() > amount * 0.5) continue;
          const offset = (random() * 2 - 1) * (brookHalfWidth + (random() < 0.4 ? 0.25 : -0.1)), big = random() < 0.12, size = big ? 0.22 + random() * 0.16 : 0.05 + random() * 0.1;
          const x = sample.x + nx * offset + (random() - 0.5) * 0.3, z = sample.z + nz * offset + (random() - 0.5) * 0.3;
          if (this.onBridge(x, z, 0.5)) continue;
          stones.push({ x, y: settleOnGround(x, z, size) + size * 0.2, z, size, squash: 0.5 + random() * 0.4, spin: random() * 6 });
        }
        // A washed-up branch now and then, lying across or along the channel on the calm stretches.
        if (!inFall && sample.steep < 0.3 && index % 9 === 4 && random() < 0.7 && !this.onBridge(sample.x, sample.z, 1.6)) {
          const long = 0.9 + random() * 1.1, radius = 0.035 + random() * 0.035, yaw = Math.atan2(tx, tz) + (random() < 0.5 ? Math.PI / 2 + (random() - 0.5) * 0.8 : (random() - 0.5) * 0.7);
          const make = (length: number, r: number, y: number, rotation: number, ox: number, oz: number, lean: number): void => {
            const geometry = new THREE.CylinderGeometry(r * 0.7, r, length, 6); geometry.rotateZ(Math.PI / 2 + lean); geometry.rotateY(rotation); geometry.translate(sample.x + ox, y, sample.z + oz); logs.push(geometry);
          };
          const y = sample.surface + radius * 0.4;
          make(long, radius, y, yaw, 0, 0, (random() - 0.5) * 0.15);
          // Two stubby side branches and a root end.
          const dx = Math.sin(yaw), dz = Math.cos(yaw);
          make(0.35 + random() * 0.25, radius * 0.5, y + 0.05, yaw + 0.7, dx * long * 0.2, dz * long * 0.2, 0.3);
          make(0.3 + random() * 0.2, radius * 0.45, y + 0.05, yaw - 0.8, -dx * long * 0.15, -dz * long * 0.15, -0.3);
        }
      }
    }
    if (stones.length) {
      // Each brook stone takes one of three shapes and a natural rock colour of its own.
      const shapes = stoneShapes(), kinds = stones.map((_, index) => Math.floor(stoneHash(index, 5.5) * 2.999)), placed = [0, 0, 0], transform = new THREE.Object3D();
      const meshes = shapes.map((geometry, kind) => new THREE.InstancedMesh(geometry, stoneMaterial, kinds.filter(value => value === kind).length));
      stones.forEach((stone, index) => {
        const kind = kinds[index], slot = placed[kind]++;
        transform.position.set(stone.x, stone.y, stone.z); transform.scale.set(stone.size, stone.size * stone.squash, stone.size * (1 + stoneHash(index, 1.7) * 0.4)); transform.rotation.set(stone.spin, stone.spin * 1.7, 0); transform.updateMatrix();
        meshes[kind].setMatrixAt(slot, transform.matrix); meshes[kind].setColorAt(slot, stoneTint(index, 9.1));
      });
      for (const mesh of meshes) { mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = 'Brook stones'; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; this.scene.add(mesh); }
    }
    if (logs.length) {
      const mesh = new THREE.Mesh(mergeGeometries(logs)!, woodMaterial); mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = 'Brook driftwood'; this.scene.add(mesh);
    }
  }

  /** How loud each kind of running water is for a listener at `at`, and from which side the falls come. */
  waterLevels(at: THREE.Vector3): WaterLevels {
    const z = THREE.MathUtils.clamp(at.z, -streamExtent, streamExtent), across = at.x - streamCenter(z);
    const toRiver = Math.hypot(Math.max(0, Math.abs(across) - riverHalfWidth(z, Math.sign(across) || 1)), Math.max(0, Math.abs(at.z) - streamExtent));
    let toBrook = Infinity;
    for (const brook of mountainTerrain.streams) for (let index = 0; index < brook.samples.length; index += 2) {
      const sample = brook.samples[index], gap = Math.hypot(sample.x - at.x, sample.z - at.z, (sample.surface - at.y) * 0.5) - brookHalfWidth;
      if (gap < toBrook) toBrook = gap;
    }
    const right = new THREE.Vector3(-this.viewDirection.z, 0, this.viewDirection.x).normalize();
    const falls = mountainTerrain.streams.filter(brook => brook.fall).map(brook => {
      const fall = brook.fall!, dx = fall.x - at.x, dz = fall.z - at.z, dy = (fall.top + fall.bottom) / 2 - at.y, gap = Math.hypot(dx, dy, dz);
      return { gain: 1 / (1 + (gap / (7 + fall.power * 6)) ** 1.6), pan: gap > 0.5 ? (dx * right.x + dz * right.z) / Math.hypot(dx, dz) * 0.85 : 0, tone: fall.tone, power: fall.power };
    });
    return { river: 1 / (1 + (Math.max(0, toRiver) / 7) ** 1.7), brook: 1 / (1 + (Math.max(0, toBrook) / 3.5) ** 1.8), falls };
  }


  private buildStream(): void {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#719b96'; context.fillRect(0, 0, 256, 256);
    const random = randomGenerator(873);
    for (let index = 0; index < 280; index++) {
      context.strokeStyle = `rgba(222,239,222,${random() * 0.25})`;
      const x = random() * 256, y = random() * 256;
      context.beginPath(); context.moveTo(x, y); context.quadraticCurveTo(x + 8, y + 8, x + 3, y + 26); context.stroke();
    }
    this.streamTexture = new THREE.CanvasTexture(canvas); this.streamTexture.colorSpace = THREE.SRGBColorSpace;
    this.streamTexture.wrapS = this.streamTexture.wrapT = THREE.RepeatWrapping; this.streamTexture.repeat.set(1, 130);
    const positions: number[] = [], uv: number[] = [], indices: number[] = [];
    for (let index = 0; index <= 800; index++) {
      const z = -streamExtent + index / 800 * streamExtent * 2;
      const center = streamCenter(z);
      for (const side of [-1, 1]) { positions.push(center + side * riverHalfWidth(z, side), riverSurface(z), z); uv.push((side + 1) / 2, index / 800); }
      if (index < 800) { const base = index * 2; indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2); }
    }
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geometry.setIndex(indices); geometry.computeVertexNormals();
    const waterMaterial = new THREE.MeshStandardMaterial({ map: this.streamTexture, color: '#b5dad2', roughness: 0.22, metalness: 0.15, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide });
    waterMaterial.onBeforeCompile = shader => {
      shader.uniforms.uFlowTime = this.waterTime;
      shader.uniforms.uRipples = this.rippleUniform; shader.uniforms.uDrift = { value: -0.22 };
      shader.uniforms.uFlowRocks = { value: streamRocks.map(rock => new THREE.Vector4(rock.x, rock.z, rock.radius, rockSitsAbove(rock) ? 1 : 0)) };
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWaterWorld;');
      shader.vertexShader = shader.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWaterWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWaterWorld;\nuniform float uFlowTime;\nuniform vec4 uFlowRocks[34];\n' + rippleGlsl.declarations);
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
        vec2 waterPoint = vWaterWorld.xz;
        // The current runs toward -z (into the lake). The wake maths below is written for +z, so work in a frame with z mirrored and flip back afterwards.
        vec2 current = vec2(0.0, 1.0);
        float exposedStone = 0.0;
        float foam = 0.0;
        for (int rockIndex = 0; rockIndex < 34; rockIndex++) {
          vec4 rock = uFlowRocks[rockIndex];
          vec2 offset = waterPoint - rock.xy; offset.y = -offset.y;
          float radiusSquared = rock.z * rock.z;
          float distanceSquared = max(dot(offset, offset), radiusSquared * 1.1);
          current += radiusSquared / (distanceSquared * distanceSquared) * vec2(-2.0 * offset.x * offset.y, offset.x * offset.x - offset.y * offset.y);
          exposedStone = max(exposedStone, rock.w * (1.0 - smoothstep(rock.z * 0.76, rock.z * 0.98, length(offset))));
          float downstream = smoothstep(0.0, 0.20, offset.y) * exp(-max(offset.y, 0.0) * 1.8);
          float wakeWidth = rock.z + max(offset.y, 0.0) * 0.12;
          float wakeOffset = abs(offset.x) - wakeWidth;
          foam += downstream * exp(-wakeOffset * wakeOffset * 180.0) * (0.5 + 0.5 * sin(offset.y * 35.0 - uFlowTime * 8.0));
        }
        current.y = -current.y;
        if (exposedStone > 0.8) discard;
        float riverCenter = 46.0 + sin(waterPoint.y * 0.075) * 17.0 + sin(waterPoint.y * 0.155 + 0.6) * 5.0;
        float acrossStream = waterPoint.x - riverCenter;
        float flowingPhase = waterPoint.y * 22.0 + uFlowTime * 6.0 + current.x * 3.0;
        float ripple = sin(flowingPhase + sin(acrossStream * 18.0 + uFlowTime * 0.8) * 0.9);
        float streak = sin(acrossStream * 16.0 + waterPoint.y * 0.45);
        float brightCrests = pow(max(0.0, ripple), 10.0) * (0.25 + 0.75 * streak * streak);
        vec2 flowUv = vMapUv + vec2(current.x * 0.06, uFlowTime * 0.20 * clamp(-current.y, 0.2, 1.8));
        vec4 sampledWater = texture2D(map, flowUv);
        diffuseColor *= vec4(sampledWater.rgb * (0.82 + ripple * 0.18), sampledWater.a);
        diffuseColor.a *= smoothstep(0.0, 0.045, vMapUv.x) * (1.0 - smoothstep(0.955, 1.0, vMapUv.x));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.87, 0.95, 0.92), clamp(foam * 0.52 + brightCrests * 0.38, 0.0, 0.66));
        // Where the river reaches the lake its water takes on the lake's own colour and body, then thins out to nothing inside the lake, so there is no seam.
        float toLake = 1.0 - smoothstep(-166.0, -122.0, waterPoint.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.28, 0.58, 0.58) + (sampledWater.rgb - vec3(0.44, 0.61, 0.59)) * 0.35, toLake);
        diffuseColor.a = mix(diffuseColor.a, 0.62 * smoothstep(0.0, 0.07, vMapUv.x) * (1.0 - smoothstep(0.93, 1.0, vMapUv.x)), toLake);
        diffuseColor.a *= smoothstep(-172.0, -146.0, waterPoint.y);
        ${rippleGlsl.compute}
        ${rippleGlsl.colour}
      `);
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + rippleGlsl.normal);
    };
    this.riverGeometry = geometry;
    const water = new THREE.Mesh(geometry, waterMaterial); water.name = 'River'; this.scene.add(water);
    this.buildPond();
    // River stones differ in shape (smooth pebble, lumpy boulder, angular chunk) and in natural rock colour (granite, basalt, flint, limestone, sandstone, gneiss).
    const rockShapes = stoneShapes(), rockHash = stoneHash;
    const rockMaterial = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.72 });
    const rockKinds = streamRocks.map((_, index) => Math.floor(rockHash(index, 11.3) * 2.999));
    const riverStones = rockShapes.map((geometry, kind) => new THREE.InstancedMesh(geometry, rockMaterial, rockKinds.filter(value => value === kind).length));
    const rockTransform = new THREE.Object3D(), placed = [0, 0, 0];
    streamRocks.forEach((rock, index) => {
      const kind = rockKinds[index], slot = placed[kind]++, mesh = riverStones[kind];
      rockTransform.position.set(rock.x, rockCentre(rock), rock.z);
      const flat = 0.5 + rockHash(index, 4.1) * 0.35, long = 0.95 + rockHash(index, 8.7) * 0.5;
      rockTransform.scale.set(rock.radius, rock.radius * flat, rock.radius * long); rockTransform.rotation.set(index * 0.8, index * 1.7, index * 0.3); rockTransform.updateMatrix(); mesh.setMatrixAt(slot, rockTransform.matrix);
      mesh.setColorAt(slot, stoneTint(index));
      this.physics.createCollider(RAPIER.ColliderDesc.ball(rock.radius * 0.65).setTranslation(rock.x, rockTransform.position.y, rock.z));
    });
    for (const mesh of riverStones) { mesh.castShadow = true; mesh.receiveShadow = true; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; this.scene.add(mesh); }
    const stones = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.13, 1), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95 }), 150);
    const transform = new THREE.Object3D();
    for (let index = 0; index < stones.count; index++) {
      const z = -streamExtent + 2 + random() * (streamExtent * 2 - 4), side = index % 2 ? -1 : 1, x = streamCenter(z) + side * (riverHalfWidth(z, side) + 0.12 + random() * 0.25);
      transform.position.set(x, groundHeight(x, z) - 0.02, z); transform.scale.set(0.6 + random(), 0.4 + random() * 0.5, 0.6 + random()); transform.rotation.set(random(), random(), random()); transform.updateMatrix(); stones.setMatrixAt(index, transform.matrix);
    }
    for (let index = 0; index < stones.count; index++) stones.setColorAt(index, stoneTint(index, 14.3));
    stones.receiveShadow = true; this.scene.add(stones);
  }
}
/** Rat model is one static mesh: hinge point of the lower jaw, in model units. */
const ratJawPivot = new THREE.Vector3(0, 0.0145, 0.026);

/** Moves the rat's chin triangles out of its mesh so they can swing open; returns the chin geometry. */
function splitRatChin(source: THREE.Object3D): { geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[] } | undefined {
  let mesh: THREE.Mesh | undefined;
  source.traverse(node => { if (!mesh && (node as THREE.Mesh).isMesh) mesh = node as THREE.Mesh; });
  if (!mesh) return undefined;
  const geometry = mesh.geometry, position = geometry.getAttribute('position');
  const index = geometry.getIndex(), count = index ? index.count : position.count;
  const upper: number[] = [], lower: number[] = [];
  for (let i = 0; i + 2 < count; i += 3) {
    const a = index ? index.getX(i) : i, b = index ? index.getX(i + 1) : i + 1, c = index ? index.getX(i + 2) : i + 2;
    const y = (position.getY(a) + position.getY(b) + position.getY(c)) / 3, z = (position.getZ(a) + position.getZ(b) + position.getZ(c)) / 3;
    (z > ratJawPivot.z && y < ratJawPivot.y ? lower : upper).push(a, b, c);
  }
  if (!lower.length) return undefined;
  const make = (indices: number[]) => { const part = geometry.clone(); part.setIndex(indices); return part; };
  const chin = make(lower);
  mesh.geometry = make(upper);
  return { geometry: chin, material: mesh.material };
}

/** Hangs a hinged chin (plus a dark mouth interior and incisors) on a cloned rat mesh; returns the hinge. */
function attachRatJaw(body: THREE.Object3D, chin: { geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[] }): THREE.Group {
  let mesh: THREE.Mesh | undefined;
  body.traverse(node => { if (!mesh && (node as THREE.Mesh).isMesh) mesh = node as THREE.Mesh; });
  const jaw = new THREE.Group();
  jaw.position.copy(ratJawPivot); jaw.userData.max = 0.7;
  const lower = new THREE.Mesh(chin.geometry, chin.material);
  lower.position.copy(ratJawPivot).negate();
  const inside = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshStandardMaterial({ color: '#5a2228', roughness: 0.7 }));
  inside.scale.set(0.0055, 0.0018, 0.010); inside.position.set(0, 0.0005, 0.012);
  jaw.add(lower, inside);
  (mesh ?? body).add(jaw);
  return jaw;
}
