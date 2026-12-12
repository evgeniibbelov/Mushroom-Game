import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { biteMushroom, createMushroom } from './models';
import { grazedByDeer } from './mushrooms';
import { MushroomCollection, species } from './mushrooms';
import type { Decision, Finding } from './mushrooms';
import { groundHeight, worldLimit } from './world';
import type { ForestAssets, ForestWorld } from './world';
import { HandRig } from './hand';
import { createCollider, planGrip, tightenCluster } from './stem';

type Mode = 'walking' | 'reaching' | 'examining' | 'releasing';
interface FallingMushroom { id: number; body: RAPIER.RigidBody; time: number }

const reachSeconds = 1.2, releaseSeconds = 0.75;
const approachStart = new THREE.Vector3(0.34, -0.42, -0.42);
// Thickness of the stem where it is gripped, by cap family.
const stemRadius = { bolete: 0.032, funnel: 0.014, russula: 0.034, frond: 0.03, puffball: 0.03 };
const baseHeldScale = 0.55;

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
      const mesh = createMushroom(specimen.kind, specimen.young);
      mesh.scale.setScalar(0.7 * specimen.scale);
      mesh.rotation.y = specimen.yaw;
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
  get busy(): boolean { return this.mode === 'reaching' || this.mode === 'releasing'; }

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

  inspect(): boolean {
    if (this.inspecting || this.target === null || !this.collection.inspect(this.target)) return false;
    const specimen = this.collection.held!;
    const mesh = this.meshes.get(specimen.id)!;
    this.reachStart.copy(mesh.position).add(new THREE.Vector3(0, 0.12, 0));
    this.camera.worldToLocal(this.reachStart);
    this.mode = 'reaching';
    this.progress = 0;
    this.rotation.set(0, 0);
    this.rig.setView(this.handPose, 0, 0, 0);
    this.zoom = 0.5;
    this.hand.visible = true;
    this.hand.position.copy(approachStart);
    this.heldDisplay.clear();
    const held = createMushroom(specimen.kind, specimen.young);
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
    this.rig.mount(this.heldDisplay, new THREE.Vector3(0, this.rig.gripCenter - plan.grip * heldScale / size, 0));
    held.position.y = 0;
    this.heldDisplay.add(held);
    this.rig.group.updateMatrixWorld(true);
    this.rig.setCollider(createCollider(held, this.rig.group));
    this.rig.setStem(plan.radii, plan.thumbRadius);
    this.rig.setGrip(0);
    this.heldDisplay.visible = false;
    this.target = null;
    return true;
  }

  choose(decision: Decision): boolean {
    if (this.mode !== 'examining') return false;
    this.pendingDecision = decision;
    this.pendingCancel = false;
    this.mode = 'releasing';
    this.progress = 0;
    return true;
  }

  cancel(): boolean {
    if (this.mode !== 'examining') return false;
    this.pendingDecision = null;
    this.pendingCancel = true;
    this.mode = 'releasing';
    this.progress = 0;
    return true;
  }

  rotate(horizontal: number, vertical: number): void {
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

  private finishDecision(): void {
    const specimen = this.collection.held!;
    const mesh = this.meshes.get(specimen.id)!;
    const direction = this.camera.getWorldDirection(new THREE.Vector3());
    direction.y = 0;
    direction.normalize();
    const drop = this.camera.position.clone().addScaledVector(direction, 1.15);
    drop.x = THREE.MathUtils.clamp(drop.x, -worldLimit + 1, worldLimit - 1);
    drop.z = THREE.MathUtils.clamp(drop.z, -worldLimit + 1, worldLimit - 1);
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
    this.hand.visible = false;
    this.pendingDecision = null;
    this.pendingCancel = false;
    this.heldDisplay.clear();
  }

  private addBasketContents(): void {
    for (const child of [...this.basketView.children]) if (child.userData.basketSpecimen) this.basketView.remove(child);
    [...this.collection.basket].slice(-8).forEach((id, index) => {
      const mushroom = createMushroom(this.collection.specimens[id].kind, this.collection.specimens[id].young);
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
      this.rig.setGrip(0.05 + closing * 0.95);
      const pluck = THREE.MathUtils.smoothstep(p, 0.62, 0.8) * (1 - lift);
      this.rig.setView(this.handPose, (1 - approach) * -0.45 + pluck * 0.18, 0, pluck * 0.22);
      if (p >= 0.66 && !this.heldDisplay.visible) {
        this.heldDisplay.visible = true;
        const specimen = this.collection.held;
        if (specimen) this.meshes.get(specimen.id)!.visible = false;
      }
      if (p >= 1) this.mode = 'examining';
    } else if (this.mode === 'examining') {
      this.hand.position.copy(holdPosition);
      this.hand.scale.setScalar(1);
      this.hand.position.y += Math.sin(this.elapsed * 1.6) * 0.003;
      this.rig.setView(this.handPose, this.rotation.x, this.rotation.y, 0);
      this.rig.setGrip(0.97 + Math.sin(this.elapsed * 1.3) * 0.02);
    } else if (this.mode === 'releasing') {
      this.progress = Math.min(1, this.progress + delta / releaseSeconds);
      const p = this.progress;
      const keep = this.pendingDecision === 'keep';
      const destination = keep ? new THREE.Vector3(-0.27, -0.25, -0.7) : new THREE.Vector3(0.10, -0.35, -1.05);
      this.hand.position.lerpVectors(holdPosition, destination, THREE.MathUtils.smoothstep(p, 0, 0.8));
      this.rig.setView(this.handPose, THREE.MathUtils.smoothstep(p, 0, 0.8) * 0.4, this.rig.view.y, this.rig.view.z);
      this.rig.setGrip(1 - THREE.MathUtils.smoothstep(p, keep ? 0.55 : 0.4, keep ? 0.85 : 0.75));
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
      const mesh = createMushroom(specimen.kind, specimen.young); mesh.scale.setScalar(0.7 * specimen.scale); mesh.userData.specimenId = specimen.id;
      this.meshes.set(specimen.id, mesh); this.world.scene.add(mesh);
    }
    this.mode = 'walking';
    this.target = null;
    this.hand.visible = false;
    this.heldDisplay.clear();
    this.pendingDecision = null;
    this.pendingCancel = false;
    for (const specimen of this.collection.specimens) {
      const mesh = this.meshes.get(specimen.id)!;
      mesh.position.copy(specimen.position);
      mesh.rotation.set(0, specimen.yaw, 0);
      mesh.visible = true;
    }
    this.addBasketContents();
  }
}