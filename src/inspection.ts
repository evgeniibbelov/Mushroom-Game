import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { biteMushroom, createMushroom } from './models';
import { grazedByDeer } from './mushrooms';
import { MushroomCollection, species } from './mushrooms';
import type { Decision, Finding } from './mushrooms';
import { groundHeight, clampToWorld } from './world';
import type { ForestAssets, ForestWorld } from './world';
import { HandRig } from './hand';
import { createCollider, planGrip, tightenCluster } from './stem';
import { berrySpecies, buildBerryGeometry } from './berries';
import type { BerryPick, BerryPlant } from './berries';

type Mode = 'walking' | 'reaching' | 'examining' | 'releasing' | 'picking' | 'berries';
interface FallingMushroom { id: number; body: RAPIER.RigidBody; time: number }

const reachSeconds = 1.2, releaseSeconds = 0.75;
const approachStart = new THREE.Vector3(0.34, -0.42, -0.42);
// Thickness of the stem where it is gripped, by cap family.
const up = new THREE.Vector3(0, 1, 0);
/** Stands a world mushroom up: along the ground normal it sprouts from (a trunk, stump or log), turned by its yaw about its own axis. */
function orientMushroom(mesh: THREE.Object3D, specimen: { yaw: number; normal?: { x: number; y: number; z: number } }): void {
  mesh.quaternion.setFromAxisAngle(up, specimen.yaw);
  if (specimen.normal) mesh.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(up, new THREE.Vector3(specimen.normal.x, specimen.normal.y, specimen.normal.z).normalize()));
}
const stemRadius = { bolete: 0.032, funnel: 0.014, russula: 0.034, frond: 0.03, puffball: 0.03 };
const baseHeldScale = 0.55;

/** Where each berry lies on the palm, as a fraction of the heap's spacing across and along it. */
// Three fruit in a tight triangle in the hollow of the palm, the fourth resting on top of them.
const berryLayout = [[-0.5, -0.3], [0.5, -0.3], [0, 0.55], [0, 0.05]];

export class InspectionController {
  readonly meshes = new Map<number, THREE.Group>();
  readonly foreground = new THREE.Scene();
  readonly viewCamera = new THREE.PerspectiveCamera(54, innerWidth / innerHeight, 0.01, 5);
  readonly hand = new THREE.Group();
  readonly heldDisplay = new THREE.Group();
  readonly basketView = new THREE.Group();
  readonly collection: MushroomCollection;
  readonly falling: FallingMushroom[] = [];
  mode: Mode = 'walking';
  /** Quick collect: the specimen is kept as soon as the hand has plucked it, with no examination. */
  quick = false;
  target: number | null = null;
  targetDistance = Infinity;
  zoom = 0.5;
  private readonly ray = new THREE.Raycaster();
  private readonly world: ForestWorld;
  private readonly camera: THREE.PerspectiveCamera;
  private progress = 0;
  private rotation = new THREE.Vector2(0, 0);
  private pendingDecision: Decision | null = null;
  private pendingCancel = false;
  private reachStart = new THREE.Vector3();
  private readonly decisionCallback: (finding: Finding) => void;
  private readonly handPose = new THREE.Group();
  private readonly rig = new HandRig();
  private elapsed = 0;

  constructor(world: ForestWorld, camera: THREE.PerspectiveCamera, assets: ForestAssets, onDecision: (finding: Finding) => void) {
    this.world = world;
    this.camera = camera;
    this.decisionCallback = onDecision;
    this.collection = new MushroomCollection(world.spawns());
    world.mushroomHost = {
      sites: () => this.collection.specimens.filter(specimen => this.isNibbleable(specimen.id)).map(specimen => ({ id: specimen.id, position: this.meshes.get(specimen.id)!.position.clone() })),
      site: id => this.isNibbleable(id) ? this.meshes.get(id)!.position.clone() : undefined,
      bite: (id, amount) => {
        const specimen = this.collection.specimens[id], mesh = this.meshes.get(id);
        if (!specimen || !mesh) return;
        specimen.fullWeightGrams ??= specimen.weightGrams;
        specimen.eaten = Math.min(1, (specimen.eaten ?? 0) + amount);
        specimen.weightGrams = Math.max(5, Math.round(specimen.fullWeightGrams * (1 - 0.55 * specimen.eaten)));
        biteMushroom(mesh, specimen.eaten, id);
      },
    };
    for (const specimen of this.collection.specimens) {
      const mesh = createMushroom(specimen.kind, specimen.young, specimen.age, specimen.straight);
      mesh.scale.setScalar(0.7 * specimen.scale);
      orientMushroom(mesh, specimen);
      mesh.position.copy(specimen.position);
      mesh.userData.specimenId = specimen.id;
      this.meshes.set(specimen.id, mesh);
      world.scene.add(mesh);
    }
    this.foreground.add(new THREE.HemisphereLight('#fff8e9', '#69734a', 2.5));
    const light = new THREE.DirectionalLight('#fff2d6', 3.2);
    light.position.set(-2, 4, 3);
    this.foreground.add(light);
    if (assets.hand) this.rig.useModel(assets.hand);
    this.rig.group.rotation.set(0.25, 1.15, -0.3);
    this.handPose.add(this.rig.group);
    this.hand.add(this.handPose);
    this.hand.visible = false;
    this.foreground.add(this.hand);
    const basket = assets.basket.clone();
    const bounds = new THREE.Box3().setFromObject(basket);
    const center = bounds.getCenter(new THREE.Vector3());
    basket.position.sub(center);
    this.basketView.add(basket);
    this.basketView.scale.setScalar(0.9);
    this.basketView.rotation.set(0.30, -0.18, -0.12);
    this.basketView.position.set(-0.38, -0.43, -0.65);
    this.foreground.add(this.basketView);
  }

  /** A mushroom lying in the forest that deer and elk could still nibble. */
  private isNibbleable(id: number): boolean {
    const specimen = this.collection.specimens[id];
    return !!specimen && specimen.location === 'world' && (specimen.eaten ?? 0) < 0.98 && grazedByDeer(specimen.kind) && this.meshes.has(id) && !this.falling.some(item => item.id === id);
  }

  get inspecting(): boolean { return this.mode !== 'walking'; }
  get busy(): boolean { return this.mode === 'reaching' || this.mode === 'releasing' || this.mode === 'picking'; }
  /** Berries lying on the open palm, once picked. */
  get heldBerries(): BerryPick | null { return this.berryPick; }

  // The palm-up pose used for picking and holding berries.
  private static readonly palmView = new THREE.Euler(-1.2, 0.35, 0.1);
  private berryPlant: BerryPlant | null = null;
  private berryPick: BerryPick | null = null;
  private berryReach = new THREE.Vector3();
  /** Called when the berries on the palm are kept or thrown away. */
  onBerryDecision?: (decision: Decision, pick: BerryPick) => void;

  /** The hand reaches under the plant, closes on a few berries and brings them up on its palm. */
  pickBerries(plant: BerryPlant): boolean {
    if (this.inspecting || !this.world.berries) return false;
    this.conk = null;
    const centre = new THREE.Vector3();
    const live = plant.slots.filter(slot => !slot.picked);
    if (!live.length) return false;
    for (const slot of live) centre.add(slot.position);
    centre.divideScalar(live.length).add(new THREE.Vector3(0, -0.07, 0));
    this.berryReach.copy(centre); this.camera.worldToLocal(this.berryReach);
    this.berryPlant = plant; this.berryPick = null;
    this.mode = 'picking'; this.progress = 0; this.quick = false;
    this.rotation.set(0, 0); this.zoom = 0.5;
    this.rig.setCollider(null);
    this.rig.setStem([0.013, 0.013, 0.013, 0.013], 0.013);
    this.rig.setGrip(0.05);
    this.rig.setView(this.handPose, InspectionController.palmView.x, InspectionController.palmView.y, InspectionController.palmView.z);
    this.hand.visible = true;
    this.hand.position.copy(approachStart);
    this.heldDisplay.clear(); this.heldDisplay.visible = false;
    this.target = null;
    return true;
  }

  /** A few life-like berries resting on the palm, drawn about twice life size so they can be studied. */
  private showBerries(pick: BerryPick): void {
    const species = berrySpecies[pick.kind];
    this.heldDisplay.clear();
    const geometry = buildBerryGeometry(pick.kind), material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: species.roughness });
    // Big fruit (melons, prickly pears) are shown smaller than twice life size so four still fit on the palm.
    const scale = Math.min(Math.max(species.size * 2.6, 0.0125) * (species.shape === 'drupelets' ? 0.5 : species.shape === 'strawberry' ? 0.72 : 0.92), 0.022 / (species.stretch ?? 1));
    const gap = Math.max(0.02, scale * 2.3);
    // Palm axes in the hand's frame: x runs across the palm (up and down on screen), y along it towards the fingers.
    const offsets = [[-gap * 0.4, -gap * 0.55], [gap * 0.4, -gap * 0.5], [-gap * 0.05, gap * 0.6], [gap * 0.5, gap * 0.55]];
    for (let index = 0; index < pick.count; index++) {
      const berry = new THREE.Mesh(geometry, material);
      berry.scale.setScalar(scale * (0.92 + ((index * 37) % 5) / 30));
      berry.position.set(offsets[index][0], offsets[index][1], -0.02 - scale * 0.7 + (index === 3 ? scale * 0.9 : 0));
      berry.rotation.set(Math.PI / 2 + (index - 1.5) * 0.5, index * 1.7, 0);
      this.heldDisplay.add(berry);
    }
    this.rig.mount(this.heldDisplay, new THREE.Vector3(0.01, -0.045, 0));
  }

  private settleBerries = 0;
  private conk: THREE.Object3D | null = null;
  private conkScale = 1;
  private conkRested = false;

  /** Lays the bracket fungus flat on the skin of the open palm, pore side down, resting on the highest skin under it. */
  private restConk(): void {
    const held = this.conk;
    if (!held) return;
    this.conkRested = true;
    this.hand.updateWorldMatrix(true, true);
    const points = this.rig.skinPoints();
    if (!points.length) return;
    const frame = this.rig.palmFrame(), display = this.heldDisplay;
    held.scale.setScalar(this.conkScale);
    held.quaternion.identity(); held.position.set(0, 0, 0);
    const box = new THREE.Box3().setFromObject(held), size = box.getSize(new THREE.Vector3());
    // Footprint radius: the fungus is about as wide as its widest horizontal extent.
    const radius = Math.max(size.x, size.y, size.z) * 0.3;
    const vertex = new THREE.Vector3();
    let top = -Infinity;
    for (let index = 0; index < points.length; index += 3) {
      vertex.set(points[index], points[index + 1], points[index + 2]).sub(frame.origin);
      const a = vertex.dot(frame.across), b = vertex.dot(frame.along);
      if (a * a + b * b < radius * radius) top = Math.max(top, vertex.dot(frame.normal));
    }
    if (!Number.isFinite(top)) top = 0;
    // Local x -> across the palm, local y (towards the old trunk) -> along it, local z (pores) -> into the palm.
    const down = frame.normal.clone().negate(), forward = down.clone().cross(frame.across);
    const rotation = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(frame.across, forward, down));
    const centre = frame.origin.clone().addScaledVector(frame.normal, top + 0.002).addScaledVector(frame.along, -size.y * 0.15);
    const world = new THREE.Matrix4().compose(centre, rotation, new THREE.Vector3(this.conkScale, this.conkScale, this.conkScale));
    world.premultiply(new THREE.Matrix4().copy(display.matrixWorld).invert());
    world.decompose(held.position, held.quaternion, held.scale);
  }

  /** Lowers each berry onto the skin of the open palm: touching it, neither sunk in nor floating. */
  private restBerries(): void {
    this.hand.updateWorldMatrix(true, true);
    const points = this.rig.skinPoints();
    if (!points.length) return;
    const frame = this.rig.palmFrame(), display = this.heldDisplay;
    const toLocal = new THREE.Matrix4().copy(display.matrixWorld).invert();
    // Skin vertices in the palm's own frame: (across, along, height out of the palm).
    const skin: number[] = [], vertex = new THREE.Vector3();
    for (let index = 0; index < points.length; index += 3) {
      vertex.set(points[index], points[index + 1], points[index + 2]).sub(frame.origin);
      skin.push(vertex.dot(frame.across), vertex.dot(frame.along), vertex.dot(frame.normal));
    }
    const surface = (a: number, b: number, radius: number): number => {
      let top = -Infinity;
      for (let index = 0; index < skin.length; index += 3) {
        const da = skin[index] - a, db = skin[index + 1] - b, reach = radius * radius - da * da - db * db;
        // The highest skin under the berry, lifted by the sphere's curve over that vertex.
        if (reach > 0) top = Math.max(top, skin[index + 2] + Math.sqrt(reach));
      }
      return top;
    };
    const kids = display.children as THREE.Mesh[], local = new THREE.Vector3();
    const radii = kids.map(berry => { berry.updateMatrixWorld(true); const size = new THREE.Box3().setFromObject(berry).getSize(local); return Math.max(size.x, size.y, size.z) * 0.42; });
    // A tight heap in the middle of the palm: neighbours just touch, sized by the largest berry.
    const unit = Math.max(...radii) * 1.45;
    let base = -Infinity;
    kids.forEach((berry, index) => {
      const radius = radii[index], pattern = berryLayout[index % berryLayout.length], a = pattern[0] * unit, b = pattern[1] * unit;
      let height = surface(a, b, radius);
      if (index < 3 && Number.isFinite(height)) base = Math.max(base, height);
      if (index === 3 && Number.isFinite(base)) height = base + radius * 0.8;
      const world = frame.origin.clone().addScaledVector(frame.across, a).addScaledVector(frame.along, b).addScaledVector(frame.normal, Number.isFinite(height) ? height : 0);
      berry.position.copy(world.applyMatrix4(toLocal));
    });
    display.visible = true;
  }

  updateTarget(point = new THREE.Vector2()): void {
    this.targetDistance = Infinity;
    if (this.inspecting) { this.target = null; return; }
    this.ray.setFromCamera(point, this.camera);
    this.ray.far = 3.8;
    const candidates = [...this.meshes.entries()].filter(([id]) => this.collection.specimens[id].location === 'world' && !this.falling.some(item => item.id === id));
    const hits = this.ray.intersectObjects(candidates.map(([, mesh]) => mesh), true);
    this.target = null;
    if (!hits.length) return;
    const obstruction = this.ray.intersectObjects(this.world.obstacles, false)[0];
    if (obstruction && obstruction.distance < hits[0].distance) return;
    let object: THREE.Object3D | null = hits[0].object;
    while (object && object.userData.specimenId === undefined) object = object.parent;
    if (object) { this.target = object.userData.specimenId as number; this.targetDistance = hits[0].distance; }
  }

  inspect(quick = false): boolean {
    if (this.inspecting || this.target === null || !this.collection.inspect(this.target)) return false;
    const specimen = this.collection.held!;
    const mesh = this.meshes.get(specimen.id)!;
    this.reachStart.copy(mesh.position).add(new THREE.Vector3(0, 0.12, 0));
    this.camera.worldToLocal(this.reachStart);
    this.mode = 'reaching';
    this.quick = quick;
    this.progress = 0;
    this.rotation.set(0, 0);
    this.rig.setView(this.handPose, 0, 0, 0);
    this.zoom = 0.5;
    this.hand.visible = true;
    this.hand.position.copy(approachStart);
    this.heldDisplay.clear();
    const held = createMushroom(specimen.kind, specimen.young, specimen.age, specimen.straight);
    const heldScale = specimen.young ? baseHeldScale * 0.72 : baseHeldScale;
    if (specimen.eaten) biteMushroom(held, specimen.eaten, specimen.id);
    // Each finger closes on the stem thickness at its own height; the hand also backs off from the cap.
    if (species[specimen.kind].shape === 'honey') tightenCluster(held);
    const fallback = stemRadius[species[specimen.kind].shape as keyof typeof stemRadius] ?? 0.02;
    const plan = planGrip(held, this.rig.fingerOffsets, heldScale, fallback);
    // The mushroom hangs along the hand's own grip axis so the fingers wrap the stem, not cut across it.
    const size = this.rig.handSize;
    // A full-grown hen of the woods is as big as one or two heads: much bigger than a hand, and bigger still the larger the clump grew.
    const boost = species[specimen.kind].shape === 'frond' ? 2.2 * Math.sqrt(specimen.scale / 1.1) : 1;
    held.scale.setScalar(heldScale / size * boost);
    this.conk = species[specimen.kind].shape === 'conk' ? held : null;
    this.rig.mount(this.heldDisplay, new THREE.Vector3(0, this.rig.gripCenter - plan.grip * heldScale / size, 0));
    held.position.y = 0;
    this.heldDisplay.add(held);
    this.rig.group.updateMatrixWorld(true);
    if (this.conk) {
      // A bracket has no stem: it is plucked off the trunk and then lies on the open palm instead of being gripped.
      this.rig.setCollider(null);
      this.rig.setStem([0.012, 0.012, 0.012, 0.012], 0.012);
      this.conkScale = heldScale / size * 1.5;
      held.scale.setScalar(this.conkScale);
      this.conkRested = false;
      this.rig.mount(this.heldDisplay, new THREE.Vector3(0.01, -0.045, 0));
    } else {
      this.rig.setCollider(createCollider(held, this.rig.group));
      this.rig.setStem(plan.radii, plan.thumbRadius);
    }
    this.rig.setGrip(0);
    this.heldDisplay.visible = false;
    this.target = null;
    return true;
  }

  choose(decision: Decision): boolean {
    if (this.mode !== 'examining' && this.mode !== 'berries') return false;
    this.pendingDecision = decision;
    this.pendingCancel = false;
    this.mode = 'releasing';
    this.progress = 0;
    return true;
  }

  cancel(): boolean {
    if (this.mode !== 'examining' && this.mode !== 'berries') return false;
    this.pendingDecision = null;
    this.pendingCancel = true;
    this.mode = 'releasing';
    this.progress = 0;
    return true;
  }

  rotate(horizontal: number, vertical: number): void {
    if (this.mode === 'berries') {
      this.rotation.x = THREE.MathUtils.clamp(this.rotation.x + vertical * 0.004, -0.4, 0.5);
      this.rotation.y = THREE.MathUtils.clamp(this.rotation.y + horizontal * 0.004, -0.7, 0.7);
      return;
    }
    if (this.mode !== 'examining') return;
    this.rotation.x = THREE.MathUtils.clamp(this.rotation.x + vertical * 0.009, -Math.PI * 0.78, Math.PI * 0.78);
    this.rotation.y += horizontal * 0.009;
  }

  changeZoom(amount: number): void {
    this.zoom = THREE.MathUtils.clamp(this.zoom + amount, 0, 1);
  }

  turnOver(): void {
    if (this.mode === 'examining') this.rotation.x = this.rotation.x < -0.6 ? 0 : -1.35;
  }

  private finishBerries(): void {
    const pick = this.berryPick, plant = this.berryPlant;
    if (pick && plant) {
      if (this.pendingCancel) this.world.berries.restore(plant, pick.slots ?? []);
      else if (this.pendingDecision) this.onBerryDecision?.(this.pendingDecision, pick);
    }
    this.berryPick = null; this.berryPlant = null;
    this.mode = 'walking'; this.quick = false; this.hand.visible = false;
    this.pendingDecision = null; this.pendingCancel = false;
    this.heldDisplay.clear(); this.heldDisplay.visible = false;
  }

  private finishDecision(): void {
    if (this.berryPick) { this.finishBerries(); return; }
    const specimen = this.collection.held!;
    const mesh = this.meshes.get(specimen.id)!;
    const direction = this.camera.getWorldDirection(new THREE.Vector3());
    direction.y = 0;
    direction.normalize();
    const drop = this.camera.position.clone().addScaledVector(direction, 1.15);
    { const inside = clampToWorld(drop.x, drop.z, 1); drop.x = inside.x; drop.z = inside.z; }
    drop.y = groundHeight(drop.x, drop.z);
    if (this.pendingCancel) {
      this.collection.cancel(drop);
    } else if (this.pendingDecision) {
      const decision = this.pendingDecision;
      const finding = this.collection.decide(decision, drop)!;
      this.addBasketContents();
      this.decisionCallback(finding);
    }
    if (this.pendingCancel || this.pendingDecision === 'discard') {
        mesh.visible = true;
        mesh.position.set(drop.x - direction.x * 0.4, drop.y + 0.85, drop.z - direction.z * 0.4);
        const body = this.world.physics.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(mesh.position.x, mesh.position.y + 0.1, mesh.position.z)
          .setLinvel(direction.x * 1.2, 0.8, direction.z * 1.2)
          .setAngvel({ x: 0.6, y: 1.1, z: 0.4 }).setLinearDamping(1).setAngularDamping(2).setCcdEnabled(true));
        this.world.physics.createCollider(RAPIER.ColliderDesc.ball(0.115).setRestitution(0.12).setFriction(0.9), body);
        this.falling.push({ id: specimen.id, body, time: 0 });
    }
    this.mode = 'walking';
    this.quick = false;
    this.hand.visible = false;
    this.pendingDecision = null;
    this.pendingCancel = false;
    this.heldDisplay.clear();
  }

  private addBasketContents(): void {
    for (const child of [...this.basketView.children]) if (child.userData.basketSpecimen) this.basketView.remove(child);
    [...this.collection.basket].slice(-8).forEach((id, index) => {
      const mushroom = createMushroom(this.collection.specimens[id].kind, this.collection.specimens[id].young, this.collection.specimens[id].age, this.collection.specimens[id].straight);
      mushroom.scale.setScalar(0.25);
      mushroom.position.set((index % 3 - 1) * 0.08, 0.015 + Math.floor(index / 3) * 0.012, (Math.floor(index / 3) - 1) * 0.055);
      mushroom.rotation.set(0.4, index * 1.4, -0.3);
      mushroom.userData.basketSpecimen = true;
      this.basketView.add(mushroom);
    });
  }

  update(delta: number, moving: boolean): void {
    this.elapsed += delta;
    for (const dropped of [...this.falling]) {
      dropped.time += delta;
      const mesh = this.meshes.get(dropped.id)!;
      const position = dropped.body.translation();
      mesh.position.set(position.x, position.y - 0.1, position.z);
      mesh.quaternion.copy(dropped.body.rotation());
      if (dropped.time > 2.8 || dropped.body.isSleeping()) {
        mesh.rotation.set(0.10, dropped.time, Math.PI / 2 - 0.12);
        mesh.position.y = 0;
        mesh.updateMatrixWorld(true);
        const bounds = new THREE.Box3().setFromObject(mesh);
        mesh.position.y = groundHeight(position.x, position.z) - bounds.min.y + 0.008;
        this.collection.specimens[dropped.id].position = { x: mesh.position.x, y: mesh.position.y, z: mesh.position.z };
        this.world.physics.removeRigidBody(dropped.body);
        this.falling.splice(this.falling.indexOf(dropped), 1);
      }
    }
    this.viewCamera.fov = this.inspecting ? THREE.MathUtils.lerp(innerWidth < 640 ? 64 : 56, innerWidth < 640 ? 34 : 30, this.zoom) : (innerWidth < 640 ? 64 : 54);
    this.viewCamera.updateProjectionMatrix();
    const holdPosition = new THREE.Vector3(0, -0.035, -0.88 + this.zoom * 0.22);
    if (this.mode === 'reaching') {
      this.progress = Math.min(1, this.progress + delta / reachSeconds);
      const p = this.progress;
      const reach = this.reachStart.clone().clampLength(0, 1.1);
      const approach = THREE.MathUtils.smoothstep(p, 0, 0.45);
      const lift = THREE.MathUtils.smoothstep(p, 0.7, 1);
      // The hand settles onto the stem, closes its fingers, then twists the mushroom free and brings it up.
      const closing = THREE.MathUtils.smoothstep(p, 0.42, 0.68);
      this.hand.position.lerpVectors(approachStart, reach, approach);
      this.hand.position.y -= Math.sin(THREE.MathUtils.clamp((p - 0.4) / 0.3, 0, 1) * Math.PI) * 0.012;
      this.hand.position.lerp(holdPosition, lift);
      // Distant mushrooms are reached with a smaller hand so it lands on the mushroom in perspective.
      this.hand.scale.setScalar(THREE.MathUtils.lerp(THREE.MathUtils.lerp(1, Math.min(1, Math.max(0.6, 1.1 / this.reachStart.length())), approach), 1, lift));
      const pluck = THREE.MathUtils.smoothstep(p, 0.62, 0.8) * (1 - lift);
      if (this.conk) {
        // Pinch the fungus off the bark, then open the hand and turn the palm up under it.
        const open = THREE.MathUtils.smoothstep(p, 0.7, 0.9), palm = InspectionController.palmView;
        this.rig.setGrip((0.05 + closing * 0.55) * (1 - open) + 0.08 * open);
        this.rig.setView(this.handPose, ((1 - approach) * -0.45 + pluck * 0.18) * (1 - open) + palm.x * open, palm.y * open, palm.z * open + pluck * 0.22);
        if (p >= 0.92 && !this.conkRested) this.restConk();
      } else {
        this.rig.setGrip(0.05 + closing * 0.95);
        this.rig.setView(this.handPose, (1 - approach) * -0.45 + pluck * 0.18, 0, pluck * 0.22);
      }
      if (p >= 0.66 && !this.heldDisplay.visible) {
        this.heldDisplay.visible = true;
        const specimen = this.collection.held;
        if (specimen) this.meshes.get(specimen.id)!.visible = false;
      }
      if (p >= 1) { this.mode = 'examining'; if (this.quick) this.choose('keep'); }
    } else if (this.mode === 'picking') {
      this.progress = Math.min(1, this.progress + delta / 1.5);
      const p = this.progress, palm = InspectionController.palmView;
      const reach = this.berryReach.clone().clampLength(0, 1.0);
      const approach = THREE.MathUtils.smoothstep(p, 0, 0.42), lift = THREE.MathUtils.smoothstep(p, 0.7, 1);
      this.hand.position.lerpVectors(approachStart, reach, approach).lerp(holdPosition.clone().add(new THREE.Vector3(0, -0.04, 0.06)), lift);
      this.hand.scale.setScalar(THREE.MathUtils.lerp(THREE.MathUtils.lerp(1, Math.min(1, Math.max(0.55, 1.0 / reach.length())), approach), 1, lift));
      // Fingers curl in to strip the berries, then the hand opens flat again with them on the palm.
      const curl = THREE.MathUtils.smoothstep(p, 0.42, 0.58) * (1 - THREE.MathUtils.smoothstep(p, 0.62, 0.8));
      this.rig.setGrip(0.05 + curl * 0.7 * (1 - THREE.MathUtils.smoothstep(p, 0.62, 0.8)));
      const tilt = THREE.MathUtils.smoothstep(p, 0.4, 0.6) * (1 - THREE.MathUtils.smoothstep(p, 0.6, 0.8)) * 0.25;
      this.rig.setView(this.handPose, palm.x * (0.55 + 0.45 * approach) + tilt, palm.y, palm.z);
      if (p >= 0.62 && !this.berryPick && this.berryPlant) {
        const pick = this.world.berries.pick(this.berryPlant, this.camera.position);
        if (!pick) { this.mode = 'walking'; this.hand.visible = false; this.berryPlant = null; return; }
        this.berryPick = pick;
        this.showBerries(pick);
        this.heldDisplay.visible = false;
      }
      if (p >= 1) { this.mode = 'berries'; this.settleBerries = 0.4; }
    } else if (this.mode === 'berries') {
      const palm = InspectionController.palmView;
      this.hand.position.copy(holdPosition).add(new THREE.Vector3(0, -0.04, 0.06 + this.zoom * 0.1));
      this.hand.scale.setScalar(1);
      this.hand.position.y += Math.sin(this.elapsed * 1.5) * 0.002;
      this.rig.setView(this.handPose, palm.x + this.rotation.x, palm.y + this.rotation.y, palm.z);
      this.rig.setGrip(0);
      if (this.settleBerries > 0) { this.settleBerries -= delta; if (this.settleBerries <= 0) this.restBerries(); }
    } else if (this.mode === 'examining') {
      this.hand.position.copy(holdPosition);
      this.hand.scale.setScalar(1);
      this.hand.position.y += Math.sin(this.elapsed * 1.6) * 0.003;
      if (this.conk) {
        const palm = InspectionController.palmView;
        this.rig.setView(this.handPose, palm.x + this.rotation.x, palm.y + this.rotation.y, palm.z);
        this.rig.setGrip(0.08);
      } else {
        this.rig.setView(this.handPose, this.rotation.x, this.rotation.y, 0);
        this.rig.setGrip(0.97 + Math.sin(this.elapsed * 1.3) * 0.02);
      }
    } else if (this.mode === 'releasing') {
      this.progress = Math.min(1, this.progress + delta / releaseSeconds);
      const p = this.progress;
      const keep = this.pendingDecision === 'keep';
      const destination = keep ? new THREE.Vector3(-0.27, -0.25, -0.7) : new THREE.Vector3(0.10, -0.35, -1.05);
      this.hand.position.lerpVectors(holdPosition, destination, THREE.MathUtils.smoothstep(p, 0, 0.8));
      this.rig.setView(this.handPose, this.berryPick || this.conk ? this.rig.view.x : THREE.MathUtils.smoothstep(p, 0, 0.8) * 0.4, this.rig.view.y, this.rig.view.z);
      this.rig.setGrip(this.berryPick || this.conk ? 0 : 1 - THREE.MathUtils.smoothstep(p, keep ? 0.55 : 0.4, keep ? 0.85 : 0.75));
      this.heldDisplay.visible = p < (keep ? 0.72 : 0.78);
      if (p >= 1) this.finishDecision();
    }
    this.basketView.position.y = -0.43 + (moving && !this.inspecting ? Math.sin(this.elapsed * 8) * 0.008 : 0);
    this.basketView.visible = innerWidth > 640 && (!this.inspecting || (this.mode === 'releasing' && this.pendingDecision === 'keep'));
  }

  reset(): void {
    for (const dropped of this.falling) this.world.physics.removeRigidBody(dropped.body);
    this.falling.length = 0;
    for (const mesh of this.meshes.values()) this.world.scene.remove(mesh);
    this.meshes.clear();
    this.collection.reset(this.world.spawns());
    for (const specimen of this.collection.specimens) {
      const mesh = createMushroom(specimen.kind, specimen.young, specimen.age, specimen.straight); mesh.scale.setScalar(0.7 * specimen.scale); mesh.userData.specimenId = specimen.id;
      this.meshes.set(specimen.id, mesh); this.world.scene.add(mesh);
    }
    this.mode = 'walking';
    this.berryPick = null; this.berryPlant = null;
    this.target = null;
    this.hand.visible = false;
    this.heldDisplay.clear();
    this.pendingDecision = null;
    this.pendingCancel = false;
    for (const specimen of this.collection.specimens) {
      const mesh = this.meshes.get(specimen.id)!;
      mesh.position.copy(specimen.position);
      orientMushroom(mesh, specimen);
      mesh.visible = true;
    }
    this.addBasketContents();
  }
}