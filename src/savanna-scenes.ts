import * as THREE from 'three';
import type { Creature, SavannaField, SavannaHooks } from './savanna-life';
import type { SavannaKind } from './savanna-kinds';
import { quillGeometry, quillMaterial } from './savanna-porcupine';

/**
 * The savanna's staged encounters. Now and then (never when the walker is far away, and a few minutes apart) the director picks actors that are already
 * near the walker and plays one of five scenes through them, suspending their ordinary behaviour (`Creature.scene` is set while they are in a scene):
 *  - `croc-fight`: a cheetah or leopard attacks a young crocodile in the shallows. The cat drags it ashore by the neck, or is drowned (a red stain spreads on the
 *    water), or both let go and part.
 *  - `giraffe-hunt`: a lion or lioness chases a giraffe, catches it, and is flung away by the hind-leg kick; it yelps and limps off.
 *  - `hyena-mob`: hyenas ring a lone lion, lioness, leopard or cheetah and lunge at it; the cat beats them off, or the pride arrives and they scatter.
 *  - `hyena-revenge`: a lion runs a hyena down, breaks its back, strangles it and leaves it dying.
 *  - `croc-ambush`: a monkey, antelope, buffalo or big cat comes down to drink; a crocodile glides up unseen, lies still, then lunges. The drinker is dragged under
 *    and torn apart, or tears itself free and bolts, or the crocodile misses and the drinker leaps away.
 *  - `buffalo-croc`: a buffalo charges a crocodile lying on the bank and tosses it, or the crocodile slips into the water in time.
 *  - `porcupine`: a big cat stalks a porcupine, bites its raised quills, yelps, and runs off to paw them out of its muzzle.
 * Scenes finish by releasing their actors back to the ordinary life, wherever they stand.
 */
export interface SceneTag {
  id: number; role: string;
  /** Pose overrides added by `poseSceneQuad`: jaw angle, neck angle, hind-leg kick, forepaw scrubbing the muzzle, a lame leg (+1 hind, -1 fore), dragged hind legs. */
  jaw?: number; headLow?: number; kick?: number; paw?: number; limp?: number; drag?: boolean;
  /** Visual overrides applied to the root after posing: roll and pitch (tumbling), lying on the side 0..1, a lift in metres, hidden, and the porcupine's raised quills 0..1. */
  roll?: number; pitch?: number; lie?: number; lift?: number; hidden?: boolean; quills?: number;
  /** A crocodile broken in two (0..1): its spine folds sharply in the middle and the jaw hangs open. */
  bend?: number;
}
export type SceneName = 'croc-fight' | 'giraffe-hunt' | 'hyena-mob' | 'hyena-revenge' | 'porcupine' | 'hippo-croc' | 'hippo-rhino' | 'croc-ambush' | 'buffalo-croc';
export type CrocOutcome = 'cat-wins' | 'croc-wins' | 'draw';
export const sceneNames: readonly SceneName[] = ['croc-fight', 'giraffe-hunt', 'hyena-mob', 'hyena-revenge', 'porcupine', 'hippo-croc', 'hippo-rhino', 'croc-ambush', 'buffalo-croc'];
/** Who may be caught at the water's edge by a crocodile lying in wait: monkeys, antelopes, buffalo and the big cats. */
const ambushPrey: readonly SavannaKind[] = ['baboon', 'vervet', 'impala', 'gazelle', 'topi', 'kudu', 'waterbuck', 'wildebeest', 'zebra', 'warthog', 'buffalo', 'lion', 'lioness', 'leopard', 'cheetah'];

interface Scene { name: SceneName; id: number; t: number; total: number; phase: string; actors: Creature[]; data: Record<string, number | string | boolean | undefined> }
export interface SceneWorld { creatures: Creature[] }

const angleDifference = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const clamp = THREE.MathUtils.clamp;
const bigCats: readonly SavannaKind[] = ['lion', 'lioness', 'leopard', 'cheetah'];
const distance = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

interface Blood { mesh: THREE.Mesh; age: number; max: number; hold: number }
/** A burst of water: an expanding ring on the surface and a spray of droplets. */
interface Splash { group: THREE.Group; ring: THREE.Mesh; drops: { mesh: THREE.Mesh; v: THREE.Vector3 }[]; age: number; size: number }

export class SavannaScenes {
  /** The scene being played, if any (one at a time). */
  active: Scene | null = null;
  completed = 0;
  private readonly field: SavannaField;
  private readonly random: () => number;
  private readonly group = new THREE.Group();
  private readonly blood: Blood[] = [];
  private readonly splashes: Splash[] = [];
  private clock = 0; private nextAt = 0; private nextId = 1;
  private readonly stained = new Map<Creature, THREE.Group>();

  constructor(parent: THREE.Object3D, field: SavannaField, random: () => number) {
    this.field = field; this.random = random; this.group.name = 'Savanna scenes'; parent.add(this.group);
    this.nextAt = 50 + random() * 70;
  }

  /** Ends any scene at once and clears the stains. */
  reset(): void {
    if (this.active) this.finish(this.active);
    for (const pool of this.blood) { this.group.remove(pool.mesh); (pool.mesh.material as THREE.Material).dispose(); }
    for (const splash of [...this.splashes]) this.removeSplash(splash);
    this.blood.length = 0; this.clock = 0; this.nextAt = 50 + this.random() * 70;
  }

  // --- Director ----------------------------------------------------------------------------------------------------------

  update(delta: number, viewer: THREE.Vector3, world: SceneWorld, hooks?: SavannaHooks): void {
    this.clock += delta;
    this.updateBlood(delta); this.updateSplashes(delta);
    const scene = this.active;
    if (scene) {
      scene.t += delta; scene.total += delta;
      const dist = Math.min(...scene.actors.map(c => Math.hypot(c.x - viewer.x, c.z - viewer.z)));
      // Out of sight, or the walker has walked into it: the scene is over.
      if (dist > 210 || dist < 4 || scene.total > 240) { this.finish(scene); return; }
      this.stepScene(scene, delta, viewer, hooks);
      for (const c of scene.actors) this.finishVisual(c);
      return;
    }
    if (this.clock < this.nextAt) return;
    const order = [...sceneNames].sort(() => this.random() - 0.5);
    for (const name of order) if (this.begin(name, world, viewer)) return;
    this.nextAt = this.clock + 8 + this.random() * 6;
  }

  /** Tries to start a scene with the creatures near the walker; false if the right actors are not close enough. */
  begin(name: SceneName, world: SceneWorld, viewer: { x: number; z: number }, outcome?: string): boolean {
    if (this.active) return false;
    const free = world.creatures.filter(c => !c.scene && c.state !== 'charge' && c.state !== 'lunge');
    const near = (c: Creature, range: number) => distance(c, viewer) < range && distance(c, viewer) > 18;
    const closest = <T extends { x: number; z: number }>(list: T[], to: { x: number; z: number }): T | undefined => list.sort((a, b) => distance(a, to) - distance(b, to))[0];
    let actors: Creature[] | null = null, data: Scene['data'] = {};
    if (name === 'croc-fight') {
      const crocs = free.filter(c => c.kind === 'crocodile-small' && near(c, 150));
      const croc = closest(crocs, viewer), cat = croc && closest(free.filter(c => (c.kind === 'cheetah' || c.kind === 'leopard' || c.kind === 'lion' || c.kind === 'lioness') && distance(c, croc) < 170), croc);
      if (croc && cat) { actors = [cat, croc]; data = { outcome: outcome ?? this.pickOutcome(cat.kind), hole: croc.group.plan.hole ?? 0 }; }
    } else if (name === 'giraffe-hunt') {
      const cat = closest(free.filter(c => (c.kind === 'lion' || c.kind === 'lioness') && near(c, 150)), viewer);
      const giraffe = cat && closest(free.filter(c => c.kind === 'giraffe' && distance(c, cat) < 130), cat);
      if (cat && giraffe) actors = [cat, giraffe];
    } else if (name === 'hyena-mob') {
      const cat = closest(free.filter(c => bigCats.includes(c.kind) && near(c, 130)), viewer);
      const hyenas = cat ? free.filter(c => c.kind === 'hyena' && distance(c, cat) < 170).sort((a, b) => distance(a, cat!) - distance(b, cat!)).slice(0, 4) : [];
      if (cat && hyenas.length >= 3) {
        actors = [cat, ...hyenas];
        const pride = free.filter(c => (c.kind === 'lion' || c.kind === 'lioness') && c !== cat && distance(c, cat) < 260);
        data = { outcome: outcome ?? (pride.length && (cat.kind === 'lion' || cat.kind === 'lioness') && this.random() < 0.5 ? 'help' : this.random() < 0.5 ? 'flee' : 'fightoff') };
        if (data.outcome === 'help') actors.push(...pride.sort((a, b) => distance(a, cat) - distance(b, cat)).slice(0, 2));
      }
    } else if (name === 'hyena-revenge') {
      const lion = closest(free.filter(c => (c.kind === 'lion' || c.kind === 'lioness') && near(c, 150)), viewer);
      const hyena = lion && closest(free.filter(c => c.kind === 'hyena' && distance(c, lion) < 120), lion);
      if (lion && hyena) actors = [lion, hyena];
    } else if (name === 'hippo-croc') {
      const hippo = closest(free.filter(c => c.kind === 'hippo' && near(c, 150)), viewer);
      const croc = hippo && closest(free.filter(c => (c.kind === 'crocodile' || c.kind === 'crocodile-small') && c.group.plan.hole === hippo.group.plan.hole && distance(c, hippo) < 70), hippo);
      if (hippo && croc) { actors = [hippo, croc]; data = { hole: hippo.group.plan.hole ?? 1 }; }
    } else if (name === 'croc-ambush') {
      const crocs = free.filter(c => c.kind === 'crocodile' && c.group.style === 'croc' && distance(c, viewer) < 190);
      let best: { prey: Creature; croc: Creature; hole: number } | undefined, bestGap = Infinity;
      for (const prey of free.filter(c => ambushPrey.includes(c.kind) && near(c, 150) && c.group.style !== 'croc')) {
        for (const croc of crocs) {
          const hole = croc.group.plan.hole ?? 0, centre = this.field.holes[hole]; if (!centre) continue;
          const gap = Math.hypot(prey.x - centre.x, prey.z - centre.z) - Math.max(centre.rx, centre.rz), away = distance(prey, viewer);
          if (gap < 55 && away < bestGap) { best = { prey, croc, hole }; bestGap = away; }
        }
      }
      if (best) { actors = [best.prey, best.croc]; data = { hole: best.hole, outcome: outcome ?? this.pickAmbush(best.prey.kind) }; }
    } else if (name === 'buffalo-croc') {
      const buffalo = closest(free.filter(c => c.kind === 'buffalo' && near(c, 150)), viewer);
      const croc = buffalo && closest(free.filter(c => (c.kind === 'crocodile' || c.kind === 'crocodile-small') && c.group.style === 'croc' && this.field.holeAt(c.x, c.z) < 0 && distance(c, buffalo) < 90), buffalo);
      if (buffalo && croc) { actors = [buffalo, croc]; data = { hole: croc.group.plan.hole ?? 0, outcome: outcome ?? (this.random() < 0.65 ? 'toss' : 'slip') }; }
    } else if (name === 'hippo-rhino') {
      const hippo = closest(free.filter(c => c.kind === 'hippo' && near(c, 150)), viewer);
      const rhino = hippo && closest(free.filter(c => c.kind === 'rhino' && distance(c, hippo) < 200), hippo);
      if (hippo && rhino) { actors = [hippo, rhino]; data = { hole: hippo.group.plan.hole ?? 1 }; }
    } else {
      const cat = closest(free.filter(c => (c.kind === 'lion' || c.kind === 'lioness' || c.kind === 'leopard') && near(c, 130)), viewer);
      const porcupine = cat && closest(free.filter(c => c.kind === 'porcupine' && distance(c, cat) < 110), cat);
      if (cat && porcupine) actors = [cat, porcupine];
    }
    if (!actors) return false;
    const scene: Scene = { name, id: this.nextId++, t: 0, total: 0, phase: this.firstPhase(name), actors, data };
    for (const [index, c] of actors.entries()) {
      // The prey is tagged only when the hunt breaks out; the stalkers go first.
      if (this.preyWaits(name, index) || (name === 'hyena-mob' && index > 0 && c.kind !== 'hyena')) continue;
      this.tag(c, scene, index === 0 ? 'predator' : 'other');
    }
    this.active = scene;
    return true;
  }

  /** Lions are big enough to win most fights against a young crocodile; the lighter cats are drowned more often. */
  private pickOutcome(kind?: SavannaKind): CrocOutcome { const roll = this.random(), lion = kind === 'lion' || kind === 'lioness'; return lion ? (roll < 0.6 ? 'cat-wins' : roll < 0.7 ? 'croc-wins' : 'draw') : roll < 0.4 ? 'cat-wins' : roll < 0.75 ? 'croc-wins' : 'draw'; }
  private pickAmbush(kind: SavannaKind): string {
    const roll = this.random(), big = kind === 'buffalo' || kind === 'lion' || kind === 'lioness' || kind === 'leopard' || kind === 'cheetah';
    return big ? (roll < 0.15 ? 'drown' : roll < 0.5 ? 'escape' : 'miss') : roll < 0.4 ? 'drown' : roll < 0.7 ? 'escape' : 'miss';
  }
  private firstPhase(name: SceneName): string {
    return { 'croc-ambush': 'approach', 'buffalo-croc': 'approach', 'croc-fight': 'approach', 'giraffe-hunt': 'stalk', 'hyena-mob': 'converge', 'hyena-revenge': 'stalk', porcupine: 'stalk', 'hippo-croc': 'stalk', 'hippo-rhino': 'approach' }[name];
  }
  private preyWaits(name: SceneName, index: number): boolean { return index === 1 && (name === 'giraffe-hunt' || name === 'hyena-revenge' || name === 'porcupine' || name === 'hippo-croc' || name === 'buffalo-croc'); }

  private go(scene: Scene, phase: string): void { scene.phase = phase; scene.t = 0; }

  private tag(c: Creature, scene: Scene, role: string): void {
    c.scene = { id: scene.id, role };
    c.animal.mood = 'idle'; c.animal.warning = undefined; c.charge = undefined; c.animal.charge = undefined; c.tree = undefined; c.wantElevation = 0;
    c.speed = 0; c.state = 'walk'; c.crouch = 0; c.jaw = 0;
  }

  /** Hands every actor back to ordinary life where it stands. */
  private finish(scene: Scene): void {
    for (const c of scene.actors) {
      if (!c.scene) continue;
      delete c.scene; this.clearQuills(c);
      const root = c.animal.mesh; root.rotation.order = 'XYZ'; root.rotation.z = 0; root.visible = true;
      const group = c.group;
      c.speed = 0; c.elevation = 0; c.wantElevation = 0; c.crouch = 0; c.jaw = 0; c.charge = undefined; c.animal.mood = 'idle'; c.animal.warning = undefined; c.timer = 4 + this.random() * 6;
      if (group.style === 'croc') { c.slot = { x: c.x - group.x, z: c.z - group.z }; c.state = this.field.holeAt(c.x, c.z) >= 0 ? 'swim' : 'bask'; }
      else {
        group.x = c.x - c.slot.x * 0.5; group.z = c.z - c.slot.z * 0.5; group.tx = group.x; group.tz = group.z; group.moveAt = this.clock + 20 + this.random() * 30;
        c.state = group.style === 'cat' || group.style === 'sentry' ? 'rest' : group.style === 'browser' ? 'browse' : 'graze';
      }
    }
    if (this.active === scene) this.active = null;
    this.completed++; this.nextAt = this.clock + 150 + this.random() * 180;
  }

  // --- Movement ----------------------------------------------------------------------------------------------------------

  /** Steers toward a point and moves at up to `speed`; returns the distance left. `free` ignores the field's fences (water, mounds). */
  private move(c: Creature, tx: number, tz: number, speed: number, dt: number, turn = 4, free = false): number {
    const want = Math.atan2(tx - c.x, tz - c.z), diff = angleDifference(want, c.heading);
    c.heading += clamp(diff, -turn * dt, turn * dt);
    const slow = Math.max(0.3, Math.cos(Math.min(Math.abs(diff), 1.3)));
    c.speed += (speed * slow - c.speed) * Math.min(1, dt * 4);
    const nx = c.x + Math.sin(c.heading) * c.speed * dt, nz = c.z + Math.cos(c.heading) * c.speed * dt;
    if (free || this.field.walkable(nx, nz)) { c.x = nx; c.z = nz; } else { c.speed *= 0.6; c.heading += (diff >= 0 ? 1 : -1) * 1.2 * dt; }
    return Math.hypot(tx - c.x, tz - c.z);
  }
  /** Runs from a point, swerving round whatever blocks the way. */
  private flee(c: Creature, from: { x: number; z: number }, speed: number, dt: number): void {
    const away = Math.atan2(c.x - from.x, c.z - from.z);
    for (const offset of [0, 0.5, -0.5, 1, -1, 1.7, -1.7, 2.4]) {
      const h = away + offset, reach = 4 + speed * 0.5;
      if (this.field.walkable(c.x + Math.sin(h) * reach, c.z + Math.cos(h) * reach)) { this.move(c, c.x + Math.sin(h) * 10, c.z + Math.cos(h) * 10, speed, dt, 5); return; }
    }
    c.speed *= 0.7;
  }
  private face(c: Creature, tx: number, tz: number, dt: number, rate = 4): void { const diff = angleDifference(Math.atan2(tx - c.x, tz - c.z), c.heading); c.heading += clamp(diff, -rate * dt, rate * dt); }
  private stand(c: Creature, dt: number): void { c.speed *= Math.max(0, 1 - dt * 6); }
  private sound(c: Creature, name: string, viewer: { x: number; z: number }, loud: number, hooks?: SavannaHooks): void { hooks?.sound(c.kind, name, distance(c, viewer), loud); }
  private set(c: Creature, state: Creature['state']): void { if (c.state !== state) c.state = state; }
  private tagOf(c: Creature): SceneTag { return c.scene ?? (c.scene = { id: 0, role: '' }); }
  private depth(x: number, z: number, hole: number): number { return this.field.waterSurface(hole) - this.field.ground(x, z); }

  // --- Visuals -----------------------------------------------------------------------------------------------------------

  /** Runs after posing: rolls, lies and hides the root as the scene asks. */
  private finishVisual(c: Creature): void {
    const tag = c.scene; if (!tag) return;
    const root = c.animal.mesh, yaw = c.shown ?? c.heading;
    root.visible = !tag.hidden && root.visible;
    if (tag.roll !== undefined || tag.pitch !== undefined || tag.lie) {
      const side = c.seed % 2 < 1 ? 1 : -1;
      root.rotation.set(tag.pitch ?? root.rotation.x, yaw, (tag.roll ?? 0) + (tag.lie ?? 0) * 1.45 * side, 'YXZ');
    }
    if (tag.bend && c.rig.type === 'croc') {
      const spine = c.rig.rig.spine, n = spine.length;
      spine.forEach((bone, index) => { const mid = Math.sin((index + 0.5) / n * Math.PI); bone.rotation.y = tag.bend! * mid * (index % 2 ? 1.5 : 1.1); bone.rotation.x = tag.bend! * mid * -0.35; });
      c.rig.rig.jaw.rotation.x = c.rig.jawClosed * (1 - 0.6 * tag.bend);
    }
    if (tag.lift) root.position.y += tag.lift;
    if (tag.lie) root.position.y += 0.18 * tag.lie;
  }
  private attachQuills(c: Creature, count: number): void {
    if (c.rig.type !== 'quad' || this.stained.has(c)) return;
    const holder = new THREE.Group(); holder.name = 'stuck quills';
    const geometry = quillGeometry(0.17, 0.0045);
    for (let index = 0; index < count; index++) {
      const quill = new THREE.Mesh(geometry, quillMaterial), spread = 0.5;
      quill.position.set((this.random() - 0.5) * 0.12, -0.03 + (this.random() - 0.5) * 0.06, 0.1 + this.random() * 0.1);
      quill.rotation.set(Math.PI / 2 - 0.3 + (this.random() - 0.5) * spread, (this.random() - 0.5) * spread * 2, (this.random() - 0.5) * spread);
      holder.add(quill);
    }
    c.rig.rig.head.add(holder); this.stained.set(c, holder);
  }
  private plucked(c: Creature, remaining: number): void { const holder = this.stained.get(c); if (holder) holder.children.forEach((quill, index) => { quill.visible = index < remaining; }); }
  private clearQuills(c: Creature): void { const holder = this.stained.get(c); if (holder) { holder.parent?.remove(holder); this.stained.delete(c); } }

  private addSplash(x: number, y: number, z: number, size: number, count = 10): void {
    const group = new THREE.Group(); group.position.set(x, y, z);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 1, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#eef6f2', transparent: true, opacity: 0.65, depthWrite: false, side: THREE.DoubleSide }));
    ring.scale.setScalar(0.2); group.add(ring);
    const geometry = new THREE.SphereGeometry(0.07 * Math.max(0.6, size * 0.5), 5, 4), material = new THREE.MeshBasicMaterial({ color: '#dfeeee', transparent: true, opacity: 0.85 });
    const drops: Splash['drops'] = [];
    for (let index = 0; index < count; index++) {
      const mesh = new THREE.Mesh(geometry, material), a = this.random() * Math.PI * 2, out = (0.5 + this.random()) * size;
      drops.push({ mesh, v: new THREE.Vector3(Math.sin(a) * out, (2.2 + this.random() * 2.5) * Math.min(1.6, size), Math.cos(a) * out) }); group.add(mesh);
    }
    this.group.add(group); this.splashes.push({ group, ring, drops, age: 0, size });
  }
  private removeSplash(splash: Splash): void {
    this.group.remove(splash.group); splash.ring.geometry.dispose(); (splash.ring.material as THREE.Material).dispose();
    const first = splash.drops[0]; if (first) { first.mesh.geometry.dispose(); (first.mesh.material as THREE.Material).dispose(); }
    const index = this.splashes.indexOf(splash); if (index >= 0) this.splashes.splice(index, 1);
  }
  private updateSplashes(delta: number): void {
    for (const splash of [...this.splashes]) {
      splash.age += delta;
      const grow = clamp(splash.age / 1.6, 0, 1);
      splash.ring.scale.setScalar(0.2 + splash.size * 2.2 * grow); (splash.ring.material as THREE.MeshBasicMaterial).opacity = 0.65 * (1 - grow);
      for (const drop of splash.drops) { drop.v.y -= 9.8 * delta; drop.mesh.position.addScaledVector(drop.v, delta); if (drop.mesh.position.y < 0) { drop.mesh.position.y = 0; drop.v.set(0, 0, 0); drop.mesh.visible = splash.age < 1.2; } }
      if (splash.age > 2) this.removeSplash(splash);
    }
  }
  /** Number of splashes alive (for tests). */
  get splashCount(): number { return this.splashes.length; }

  /** Procedural blotchy blood textures (irregular soft edge, dark-to-bright red mottling), built once and shared. */
  private static bloodTextures: THREE.CanvasTexture[] | undefined;
  private static bloodGeometry: THREE.PlaneGeometry | undefined;
  private static makeBloodTextures(): THREE.CanvasTexture[] {
    const size = 128, textures: THREE.CanvasTexture[] = [];
    for (let variant = 0; variant < 3; variant++) {
      const seed = variant * 37.7 + 11.3;
      const hash = (x: number, y: number): number => { const v = Math.sin(x * 127.1 + y * 311.7 + seed) * 43758.5453; return v - Math.floor(v); };
      const noise = (x: number, y: number): number => {
        const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
        return (hash(ix, iy) * (1 - ux) + hash(ix + 1, iy) * ux) * (1 - uy) + (hash(ix, iy + 1) * (1 - ux) + hash(ix + 1, iy + 1) * ux) * uy;
      };
      const fbm = (x: number, y: number): number => noise(x, y) * 0.5 + noise(x * 2.1, y * 2.1) * 0.3 + noise(x * 4.3, y * 4.3) * 0.2;
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
      const ctx = canvas.getContext('2d'); if (!ctx) continue;
      const image = ctx.createImageData(size, size);
      for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
        const x = (px + 0.5) / size * 2 - 1, y = (py + 0.5) / size * 2 - 1, r = Math.hypot(x, y), a = Math.atan2(y, x);
        // Ragged outline: the radius wobbles with the angle and with noise.
        const edge = 0.62 + (fbm(Math.cos(a) * 1.6 + 5, Math.sin(a) * 1.6 + 5) - 0.5) * 0.7 + Math.sin(a * 3 + seed) * 0.05;
        const soft = Math.min(1, Math.max(0, (edge - r) / 0.2));
        const mottle = fbm(x * 3 + 20, y * 3 + 20), swirl = fbm(x * 6 + 50, y * 6 + 50);
        // Dark clots in the middle, brighter thin red toward the rim, uneven in between.
        const t = Math.min(1, Math.max(0, mottle * 1.25 + (r / Math.max(edge, 0.1)) * 0.35 - 0.25));
        const red = 70 + t * 130 + swirl * 25, green = 6 + t * 22, blue = 8 + t * 14;
        const alpha = soft * (0.55 + 0.45 * (1 - t * 0.5)) * (0.75 + swirl * 0.4);
        const i = (py * size + px) * 4;
        image.data[i] = red; image.data[i + 1] = green; image.data[i + 2] = blue; image.data[i + 3] = Math.min(255, alpha * 255);
      }
      ctx.putImageData(image, 0, 0);
      const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; textures.push(texture);
    }
    return textures;
  }
  private addBlood(x: number, y: number, z: number, radius: number): void {
    SavannaScenes.bloodTextures ??= SavannaScenes.makeBloodTextures();
    SavannaScenes.bloodGeometry ??= new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    const textures = SavannaScenes.bloodTextures, map = textures[Math.floor(this.random() * textures.length) % textures.length];
    const mesh = new THREE.Mesh(SavannaScenes.bloodGeometry, new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    mesh.position.set(x, y, z); mesh.rotation.y = this.random() * Math.PI * 2; mesh.scale.set(0.05, 1, 0.05); mesh.renderOrder = 3; this.group.add(mesh);
    this.blood.push({ mesh, age: 0, max: radius * 1.5, hold: 25 + this.random() * 10 });
  }
  private updateBlood(delta: number): void {
    for (let index = this.blood.length - 1; index >= 0; index--) {
      const pool = this.blood[index]; pool.age += delta;
      const grow = clamp(pool.age / 6, 0, 1), size = pool.max * (1 - (1 - grow) * (1 - grow)), fade = clamp((pool.age - pool.hold) / 10, 0, 1);
      pool.mesh.scale.set(size * 1.1, 1, size * 0.9); (pool.mesh.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - fade);
      if (fade >= 1) { this.group.remove(pool.mesh); (pool.mesh.material as THREE.Material).dispose(); this.blood.splice(index, 1); }
    }
  }
  /** Number of stains alive (for tests). */
  get stains(): number { return this.blood.length; }

  // --- Scenes ------------------------------------------------------------------------------------------------------------

  private stepScene(scene: Scene, dt: number, viewer: THREE.Vector3, hooks?: SavannaHooks): void {
    switch (scene.name) {
      case 'croc-fight': return this.stepCroc(scene, dt, viewer, hooks);
      case 'giraffe-hunt': return this.stepGiraffe(scene, dt, viewer, hooks);
      case 'hyena-mob': return this.stepMob(scene, dt, viewer, hooks);
      case 'hyena-revenge': return this.stepRevenge(scene, dt, viewer, hooks);
      case 'porcupine': return this.stepPorcupine(scene, dt, viewer, hooks);
      case 'hippo-croc': return this.stepHippoCroc(scene, dt, viewer, hooks);
      case 'hippo-rhino': return this.stepHippoRhino(scene, dt, viewer, hooks);
      case 'croc-ambush': return this.stepAmbush(scene, dt, viewer, hooks);
      case 'buffalo-croc': return this.stepBuffaloCroc(scene, dt, viewer, hooks);
    }
  }

  /** (a) A cheetah or leopard against a young crocodile in the shallows. */
  private stepCroc(scene: Scene, dt: number, viewer: THREE.Vector3, hooks?: SavannaHooks): void {
    const [cat, croc] = scene.actors, hole = scene.data.hole as number, outcome = scene.data.outcome as CrocOutcome, catTag = this.tagOf(cat), crocTag = this.tagOf(croc);
    const centre = this.field.holes[hole];
    if (!scene.data.spotX) {
      // The crocodile noses into a shallow spot near the bank; the cat comes down to the water's edge.
      for (let attempt = 0; attempt < 30; attempt++) {
        const s = this.field.shore(this.random, hole, -0.5 - this.random() * 0.8);
        if (this.depth(s.x, s.z, hole) < 0.7 || attempt === 29) { scene.data.spotX = s.x; scene.data.spotZ = s.z; break; }
      }
    }
    const sx = scene.data.spotX as number, sz = scene.data.spotZ as number;
    // The crocodile: while the cat is still coming it floats at its spot; in the fight it thrashes.
    const thrash = scene.phase === 'fight' || scene.phase === 'drag' || scene.phase === 'drown';
    if (scene.phase === 'approach' || scene.phase === 'lunge') {
      this.set(croc, 'lurk'); croc.jaw = 0;
      if (this.move(croc, sx, sz, 0.8, dt, 2, true) < 0.6) croc.speed *= 0.5;
    }
    if (scene.phase === 'approach') {
      this.set(cat, 'walk'); catTag.headLow = 0.4;
      const stop = this.move(cat, sx, sz, distance(cat, { x: sx, z: sz }) > 30 ? 4.5 : 1.6, dt, 3.5, true);
      if (stop < 11 && distance(croc, { x: sx, z: sz }) < 3) this.go(scene, 'lunge');
    } else if (scene.phase === 'lunge') {
      this.set(cat, 'run'); catTag.headLow = undefined; catTag.jaw = 0.5;
      const reach = this.move(cat, croc.x, croc.z, 9, dt, 6, true);
      if (reach < 1.1) { this.go(scene, 'fight'); this.sound(croc, 'alarm', viewer, 0.9, hooks); this.sound(cat, 'alarm', viewer, 0.7, hooks); }
    } else if (scene.phase === 'fight') {
      // Cat on the crocodile's neck, both thrashing; the fight lasts a while before it is decided.
      this.set(cat, 'walk'); this.set(croc, 'lunge'); croc.speed = 1.3; cat.speed = 0.4; catTag.jaw = 0.22; catTag.headLow = 0.6;
      const wobble = Math.sin(scene.t * 9) * 0.35, side = croc.heading + Math.PI / 2;
      cat.x = croc.x + Math.sin(side) * 0.7 + Math.sin(scene.t * 13) * 0.08; cat.z = croc.z + Math.cos(side) * 0.7 + Math.cos(scene.t * 11) * 0.08;
      cat.heading = side + Math.PI + wobble * 0.5; croc.heading += Math.sin(scene.t * 7) * dt * 1.5;
      catTag.roll = Math.sin(scene.t * 10) * 0.12; crocTag.roll = Math.sin(scene.t * 8 + 1) * 0.18;
      if (Math.floor(scene.t * 1.4) !== Math.floor((scene.t - dt) * 1.4)) this.sound(cat, 'alarm', viewer, 0.45, hooks);
      if (scene.t > 7 + (scene.total % 3)) { catTag.roll = crocTag.roll = undefined; this.go(scene, outcome === 'cat-wins' ? 'drag' : outcome === 'croc-wins' ? 'drown' : 'part'); if (outcome === 'croc-wins') this.addBlood(croc.x, this.field.waterSurface(hole) + 0.04, croc.z, 2.4); }
    } else if (scene.phase === 'drag') {
      // The cat backs out of the water with the crocodile hanging from its jaws, to dry ground, and lays it down.
      this.set(croc, 'bask'); croc.jaw = 0; croc.speed = 0.5; catTag.jaw = 0.15; catTag.headLow = 0.3; crocTag.roll = 0;
      const away = Math.atan2(cat.x - centre.x, cat.z - centre.z), tx = cat.x + Math.sin(away) * 10, tz = cat.z + Math.cos(away) * 10;
      this.set(cat, 'walk'); this.move(cat, tx, tz, 1.2, dt, 3, true);
      croc.x = cat.x - Math.sin(cat.heading) * 0.85; croc.z = cat.z - Math.cos(cat.heading) * 0.85; croc.heading = cat.heading;
      if (this.field.holeAt(cat.x, cat.z) < 0 && this.field.walkable(cat.x, cat.z) && scene.t > 3) { this.go(scene, 'feast'); cat.speed = 0; }
    } else if (scene.phase === 'feast') {
      this.stand(cat, dt); cat.speed = 0; croc.speed = 0; this.set(cat, 'rest'); cat.crouch += (1 - cat.crouch) * Math.min(1, dt); catTag.jaw = undefined; catTag.headLow = 0.5;
      crocTag.lie = Math.min(1, scene.t / 1.5);
      croc.x = cat.x - Math.sin(cat.heading) * 0.9; croc.z = cat.z - Math.cos(cat.heading) * 0.9;
      if (scene.t > 16) this.finishCroc(scene, true);
    } else if (scene.phase === 'drown') {
      // The crocodile rolls and drags the cat under; the stain spreads.
      this.set(croc, 'lunge'); croc.speed = 1.4; crocTag.roll = Math.sin(scene.t * 9) * 0.5;
      const sink = clamp(scene.t / 2.6, 0, 1);
      catTag.roll = Math.sin(scene.t * 11) * 0.3; catTag.jaw = 0.4; cat.elevation = -sink * (Math.max(0.5, this.depth(cat.x, cat.z, hole)) + 0.6); cat.speed = 0;
      cat.x = croc.x + Math.sin(croc.heading + Math.PI / 2) * 0.7; cat.z = croc.z + Math.cos(croc.heading + Math.PI / 2) * 0.7;
      catTag.hidden = sink >= 1;
      if (scene.t > 2.6 && scene.t < 2.7) this.sound(cat, 'alarm', viewer, 0.6, hooks);
      if (scene.t > 6) this.finishCroc(scene, false);
    } else if (scene.phase === 'part') {
      // Both let go: the croc slips off into the deep water, the cat backs away and walks off.
      this.set(croc, 'swim'); croc.jaw = 0; catTag.jaw = undefined; catTag.headLow = undefined; this.set(cat, 'walk');
      this.move(croc, centre.x, centre.z, 1.4, dt, 3, true);
      const away = Math.atan2(cat.x - centre.x, cat.z - centre.z); this.move(cat, cat.x + Math.sin(away) * 20, cat.z + Math.cos(away) * 20, 2.4, dt, 3, true);
      if (scene.t > 9) this.finishCroc(scene, false);
    }
    void thrash;
  }
  private finishCroc(scene: Scene, carcass: boolean): void {
    const [cat, croc] = scene.actors, hole = scene.data.hole as number;
    const tagC = cat.scene, tagK = croc.scene;
    if (tagC) { tagC.roll = tagC.hidden ? tagC.roll : undefined; }
    if (scene.data.outcome === 'croc-wins') {
      // The drowned cat never comes back; another one turns up on the plain later.
      const spot = this.field.spot(this.random); cat.x = spot.x; cat.z = spot.z; cat.elevation = 0;
      if (tagC) tagC.hidden = false;
    }
    if (carcass) { const s = this.field.shore(this.random, hole, -2); croc.x = s.x; croc.z = s.z; }
    if (tagK) { tagK.roll = undefined; tagK.lie = undefined; }
    this.finish(scene);
  }

  /** (b) A lion or lioness hunts a giraffe, is kicked away and limps off. */
  private stepGiraffe(scene: Scene, dt: number, viewer: THREE.Vector3, hooks?: SavannaHooks): void {
    const [lion, giraffe] = scene.actors, lionTag = this.tagOf(lion);
    const gap = distance(lion, giraffe);
    if (scene.phase === 'stalk') {
      this.set(lion, 'walk'); lionTag.headLow = 0.5;
      this.move(lion, giraffe.x, giraffe.z, gap > 60 ? 3.4 : 1.4, dt, 2.5);
      if (gap < 24 || scene.t > 70) { if (gap < 40) { this.tag(giraffe, scene, 'prey'); giraffe.animal.mood = 'idle'; this.go(scene, 'chase'); this.sound(giraffe, 'alarm', viewer, 0.8, hooks); } else this.finish(scene); }
    } else if (scene.phase === 'chase') {
      lionTag.headLow = undefined; this.set(lion, 'run'); this.set(giraffe, 'run');
      this.flee(giraffe, lion, 9, dt);
      this.move(lion, giraffe.x, giraffe.z, 12.5, dt, 6);
      if (distance(lion, giraffe) < 2.6) { this.go(scene, 'grab'); this.sound(lion, 'roar', viewer, 1, hooks); }
      else if (scene.t > 25) { this.go(scene, 'done'); }
    } else if (scene.phase === 'grab') {
      // The lion leaps onto the giraffe's flank and bites; the giraffe slows, then lashes out.
      lionTag.jaw = 0.6; this.set(lion, 'walk'); this.set(giraffe, 'walk');
      const side = giraffe.heading + Math.PI / 2;
      lion.x = giraffe.x - Math.sin(giraffe.heading) * 1.0 + Math.sin(side) * 0.8; lion.z = giraffe.z - Math.cos(giraffe.heading) * 1.0 + Math.cos(side) * 0.8;
      lion.heading = giraffe.heading - 0.3; lion.speed = 3; giraffe.speed += (3 - giraffe.speed) * Math.min(1, dt * 3);
      giraffe.x += Math.sin(giraffe.heading) * giraffe.speed * dt; giraffe.z += Math.cos(giraffe.heading) * giraffe.speed * dt;
      lionTag.pitch = -0.35;
      if (scene.t > 1.4) { lionTag.pitch = undefined; this.go(scene, 'kick'); }
    } else if (scene.phase === 'kick') {
      const giraffeTag = this.tagOf(giraffe);
      giraffe.speed *= Math.max(0, 1 - dt * 5); giraffeTag.kick = Math.sin(clamp(scene.t / 0.6, 0, 1) * Math.PI);
      lion.x = giraffe.x - Math.sin(giraffe.heading) * 1.1; lion.z = giraffe.z - Math.cos(giraffe.heading) * 1.1; lion.speed = 0;
      if (scene.t > 0.3 && !scene.data.flung) {
        scene.data.flung = true; scene.data.vx = -Math.sin(giraffe.heading) * 8 + Math.cos(giraffe.heading) * (this.random() - 0.5) * 6; scene.data.vz = -Math.cos(giraffe.heading) * 8 - Math.sin(giraffe.heading) * (this.random() - 0.5) * 6; scene.data.vy = 5.5;
        this.sound(lion, 'alarm', viewer, 1, hooks);
      }
      if (scene.data.flung) this.go(scene, 'fling');
    } else if (scene.phase === 'fling') {
      // The lion tumbles through the air, lands and slides.
      const giraffeTag = this.tagOf(giraffe), vy = (scene.data.vy as number) - 14 * dt; scene.data.vy = vy;
      giraffeTag.kick = Math.max(0, (giraffeTag.kick ?? 0) - dt * 3);
      lion.x += (scene.data.vx as number) * dt; lion.z += (scene.data.vz as number) * dt; lionTag.lift = Math.max(0, (lionTag.lift ?? 0) + vy * dt);
      const air = (lionTag.lift ?? 0) > 0.02 || vy > 0;
      lionTag.roll = (lionTag.roll ?? 0) + (air ? 9 : 3) * dt; lionTag.pitch = Math.sin(scene.t * 8) * 0.3; lionTag.jaw = 0.8;
      if (!air) { scene.data.vx = (scene.data.vx as number) * Math.max(0, 1 - dt * 5); scene.data.vz = (scene.data.vz as number) * Math.max(0, 1 - dt * 5); }
      this.flee(giraffe, lion, 10, dt); this.set(giraffe, 'run');
      if (!air && scene.t > 0.8) { lionTag.roll = 0; lionTag.pitch = 0; lionTag.lift = 0; lionTag.jaw = undefined; lionTag.limp = 1; this.go(scene, 'limp'); lion.speed = 0; this.sound(lion, 'alarm', viewer, 0.9, hooks); }
    } else if (scene.phase === 'limp') {
      this.set(lion, 'walk'); lionTag.limp = 1; lionTag.headLow = 0.45; this.flee(lion, giraffe, 1.0, dt); this.flee(giraffe, lion, 8, dt);
      if (distance(giraffe, lion) > 70 || scene.t > 8) { giraffe.speed *= 0.9; if (giraffe.scene) { this.set(giraffe, 'alert'); } }
      if (Math.floor(scene.t / 4.5) !== Math.floor((scene.t - dt) / 4.5)) this.sound(lion, 'alarm', viewer, 0.5, hooks);
      if (scene.t > 20) this.finish(scene);
    } else this.finish(scene);
  }

  /** (c) Hyenas ring a lone cat and harry it. */
  private stepMob(scene: Scene, dt: number, viewer: THREE.Vector3, hooks?: SavannaHooks): void {
    const cat = scene.actors[0], outcome = scene.data.outcome as string, helpers = outcome === 'help' ? scene.actors.filter(c => c.kind === 'lion' || c.kind === 'lioness').slice(1) : [];
    const hyenas = scene.actors.filter(c => c.kind === 'hyena'), catTag = this.tagOf(cat);
    hyenas.forEach(h => this.tagOf(h));
    const ring = (h: Creature, index: number, radius: number) => { const a = (index / hyenas.length) * Math.PI * 2 + scene.t * 0.35; return { x: cat.x + Math.sin(a) * radius, z: cat.z + Math.cos(a) * radius }; };
    if (scene.phase === 'converge') {
      this.set(cat, 'alert'); this.stand(cat, dt); catTag.headLow = undefined;
      let arrived = 0;
      hyenas.forEach((h, index) => { this.set(h, 'run'); const at = ring(h, index, 6); if (this.move(h, at.x, at.z, 8.5, dt, 5) < 3) arrived++; });
      const nearest = hyenas.reduce((best, h) => distance(h, cat) < distance(best, cat) ? h : best, hyenas[0]);
      this.face(cat, nearest.x, nearest.z, dt, 2.5);
      if (cat.kind === 'leopard' && cat.elevation > 0.1) cat.elevation *= 0.9;
      if (arrived >= hyenas.length - 1 || scene.t > 20) { this.go(scene, 'harry'); this.sound(hyenas[0], 'alarm', viewer, 0.9, hooks); }
    } else if (scene.phase === 'harry') {
      this.set(cat, 'roar'); this.stand(cat, dt); catTag.jaw = 0.5 + 0.4 * Math.sin(scene.t * 7);
      const lunger = Math.floor(scene.t / 1.8) % hyenas.length, phase = (scene.t % 1.8) / 1.8;
      hyenas.forEach((h, index) => {
        if (index === lunger && phase < 0.55) {
          // A dash in at the cat, a snap, and back.
          this.set(h, 'run'); const reach = phase < 0.3 ? 1.3 : 3.5; this.move(h, cat.x, cat.z, 7, dt, 7, false); if (distance(h, cat) < reach && phase >= 0.3) this.flee(h, cat, 7, dt);
          if (phase < 0.08 && !scene.data[`s${index}`]) { scene.data[`s${index}`] = true; this.sound(h, 'alarm', viewer, 0.5, hooks); }
          this.face(cat, h.x, h.z, dt, 5);
        } else { this.set(h, 'walk'); scene.data[`s${index}`] = false; const at = ring(h, index, 4.2); this.move(h, at.x, at.z, 3.2, dt, 4); }
      });
      if (helpers.length) for (const c of helpers) { if (!c.scene) this.tag(c, scene, 'helper'); this.set(c, 'run'); const gap = this.move(c, cat.x, cat.z, 9.5, dt, 4); if (gap < 7 && scene.t > 8 && !scene.data.arrived) scene.data.arrived = true; }
      const limit = helpers.length ? 40 : 18;
      if (helpers.length ? scene.data.arrived : scene.t > limit * 0.7) { this.go(scene, outcome === 'flee' ? 'bolt' : 'scatter'); this.sound(cat, 'roar', viewer, 1, hooks); }
      else if (scene.t > limit) this.go(scene, 'scatter');
    } else if (scene.phase === 'scatter') {
      // Help has come (or the cat has charged through them): the hyenas bolt in every direction.
      catTag.jaw = 0.7; this.set(cat, 'run'); const nearest = hyenas.reduce((best, h) => distance(h, cat) < distance(best, cat) ? h : best, hyenas[0]);
      this.move(cat, nearest.x, nearest.z, 8, dt, 5);
      for (const h of hyenas) { this.set(h, 'run'); this.flee(h, cat, 9, dt); }
      for (const c of helpers) { this.set(c, 'run'); this.move(c, cat.x + 4, cat.z + 4, 8, dt, 4); }
      if (scene.t > 5) { for (const h of hyenas) h.speed *= 0.6; this.finish(scene); }
    } else if (scene.phase === 'bolt') {
      // The cat breaks out of the ring and runs for it; the hyenas follow a little way.
      catTag.jaw = undefined; this.set(cat, 'run'); const centre = hyenas.reduce((sum, h) => ({ x: sum.x + h.x / hyenas.length, z: sum.z + h.z / hyenas.length }), { x: 0, z: 0 });
      this.flee(cat, centre, 10, dt);
      hyenas.forEach(h => { this.set(h, 'run'); this.move(h, cat.x, cat.z, scene.t < 3.5 ? 8.5 : 2, dt, 5); });
      if (scene.t > 7) this.finish(scene);
    } else this.finish(scene);
  }

  /** (d) A lion runs down a hyena, breaks its back and strangles it. */
  private stepRevenge(scene: Scene, dt: number, viewer: THREE.Vector3, hooks?: SavannaHooks): void {
    const [lion, hyena] = scene.actors, lionTag = this.tagOf(lion), gap = distance(lion, hyena);
    if (scene.phase === 'stalk') {
      this.set(lion, 'walk'); lionTag.headLow = 0.5; this.move(lion, hyena.x, hyena.z, gap > 60 ? 3.6 : 1.5, dt, 2.5);
      if (gap < 26) { this.tag(hyena, scene, 'prey'); this.go(scene, 'chase'); this.sound(lion, 'roar', viewer, 0.9, hooks); }
      else if (scene.t > 70) this.finish(scene);
    } else if (scene.phase === 'chase') {
      lionTag.headLow = undefined; this.set(lion, 'run'); this.set(hyena, 'run');
      this.flee(hyena, lion, 9.2, dt); this.move(lion, hyena.x, hyena.z, 12.5, dt, 6);
      if (distance(lion, hyena) < 2.2) { this.go(scene, 'seize'); this.sound(hyena, 'alarm', viewer, 1, hooks); }
      else if (scene.t > 25) this.finish(scene);
    } else if (scene.phase === 'seize') {
      // The lion takes the hyena by the back without stopping; the crack of the spine.
      const hTag = this.tagOf(hyena); lionTag.jaw = 0.35; lionTag.headLow = 0.3;
      lion.x = hyena.x - Math.sin(hyena.heading) * 0.55; lion.z = hyena.z - Math.cos(hyena.heading) * 0.55; lion.heading = hyena.heading; this.set(lion, 'run');
      hyena.speed *= Math.max(0, 1 - dt * 1.8); hyena.x += Math.sin(hyena.heading) * hyena.speed * dt; hyena.z += Math.cos(hyena.heading) * hyena.speed * dt; hTag.roll = Math.sin(scene.t * 18) * 0.15;
      if (scene.t > 1.3) { hTag.roll = undefined; hTag.drag = true; this.go(scene, 'crippled'); this.sound(hyena, 'alarm', viewer, 1, hooks); }
    } else if (scene.phase === 'crippled') {
      // The hyena drags itself along on its forelegs; the lion lets it, then pins it.
      const hTag = this.tagOf(hyena); hTag.drag = true; this.set(hyena, 'walk'); this.set(lion, 'walk'); lionTag.jaw = undefined; lionTag.headLow = 0.2; hyena.speed = 0.7; hyena.heading += Math.sin(scene.t * 3) * dt * 0.8;
      hyena.x += Math.sin(hyena.heading) * 0.7 * dt; hyena.z += Math.cos(hyena.heading) * 0.7 * dt;
      this.move(lion, hyena.x, hyena.z, 2.5, dt, 4);
      if (Math.floor(scene.t / 1.4) !== Math.floor((scene.t - dt) / 1.4)) this.sound(hyena, 'alarm', viewer, 0.7, hooks);
      if (scene.t > 4.5 && distance(lion, hyena) < 1.4) this.go(scene, 'strangle');
    } else if (scene.phase === 'strangle') {
      // Jaws closed on the throat; the hyena goes down on its side and struggles.
      const hTag = this.tagOf(hyena); hyena.speed = 0; hTag.drag = false; hTag.lie = Math.min(1, scene.t / 1.0); this.set(hyena, 'rest'); hTag.roll = Math.sin(scene.t * 10) * 0.08 * (1 - scene.t / 7);
      lionTag.jaw = 0.12; lionTag.headLow = 0.55; this.set(lion, 'rest'); lion.crouch += (0.6 - lion.crouch) * Math.min(1, dt * 2); lion.speed = 0;
      lion.x = hyena.x + Math.sin(hyena.heading + Math.PI / 2) * 0.9; lion.z = hyena.z + Math.cos(hyena.heading + Math.PI / 2) * 0.9; lion.heading = hyena.heading - Math.PI / 2;
      if (scene.t > 7) { lionTag.jaw = undefined; lionTag.headLow = undefined; this.go(scene, 'leave'); }
    } else if (scene.phase === 'leave') {
      // The lion walks off; the hyena twitches, whimpers, and lies still. Afterwards the carcass stays a while.
      const hTag = this.tagOf(hyena); lion.crouch *= 0.9; this.set(lion, 'walk'); this.flee(lion, hyena, 1.8, dt); hyena.speed = 0;
      hTag.lie = 1; hTag.roll = scene.t < 20 ? Math.sin(scene.t * 6) * 0.05 * (1 - scene.t / 20) : 0;
      if (scene.t < 18 && Math.floor(scene.t / 5) !== Math.floor((scene.t - dt) / 5)) this.sound(hyena, 'alarm', viewer, 0.35, hooks);
      if (scene.t > 60 || (scene.t > 25 && distance(viewer, hyena) > 150)) {
        // The carcass is gone (scavenged): a hyena of the clan is back at its anchor.
        hTag.lie = 0; hTag.roll = 0; hyena.x = hyena.group.x + hyena.slot.x; hyena.z = hyena.group.z + hyena.slot.z; this.finish(scene);
      }
    } else this.finish(scene);
  }

  /** (e) A big cat tries a porcupine and learns better. */
  private stepPorcupine(scene: Scene, dt: number, viewer: THREE.Vector3, hooks?: SavannaHooks): void {
    const [cat, porcupine] = scene.actors, catTag = this.tagOf(cat), gap = distance(cat, porcupine);
    if (scene.phase === 'stalk') {
      this.set(cat, 'walk'); catTag.headLow = 0.55; this.move(cat, porcupine.x, porcupine.z, gap > 40 ? 3.2 : 1.1, dt, 2.5);
      if (gap < 10) { this.tag(porcupine, scene, 'prey'); this.go(scene, 'bristle'); }
      else if (scene.t > 60) this.finish(scene);
    } else if (scene.phase === 'bristle') {
      // The porcupine turns its rump to the cat, raises every quill and stamps; the cat circles.
      const pTag = this.tagOf(porcupine); this.set(porcupine, 'walk'); porcupine.speed *= 0.8;
      const away = Math.atan2(porcupine.x - cat.x, porcupine.z - cat.z); porcupine.heading += clamp(angleDifference(away + Math.PI, porcupine.heading), -4 * dt, 4 * dt);
      pTag.quills = Math.min(1, scene.t / 0.8);
      const angle = Math.atan2(cat.x - porcupine.x, cat.z - porcupine.z) + dt * 0.6; const r = Math.max(2.2, gap - dt * 1.2);
      cat.x = porcupine.x + Math.sin(angle) * r; cat.z = porcupine.z + Math.cos(angle) * r; cat.heading = angle + Math.PI; cat.speed = 1;
      if (scene.t > 3.2) { this.go(scene, 'lunge'); }
    } else if (scene.phase === 'lunge') {
      const pTag = this.tagOf(porcupine); catTag.headLow = 0.35; catTag.jaw = 0.6; this.set(cat, 'run'); porcupine.speed = 0;
      const reach = this.move(cat, porcupine.x, porcupine.z, 8, dt, 7, true);
      if (reach < 0.9) { this.attachQuills(cat, 10); this.go(scene, 'yelp'); pTag.quills = 1; this.sound(cat, 'alarm', viewer, 1, hooks); catTag.jaw = 0.9; }
    } else if (scene.phase === 'yelp') {
      // Jaws full of quills: the cat leaps back yelping and bolts.
      this.set(cat, 'run'); catTag.headLow = 0.6; this.flee(cat, porcupine, 8, dt); catTag.jaw = 0.8 + 0.2 * Math.sin(scene.t * 12);
      if (Math.floor(scene.t * 1.5) !== Math.floor((scene.t - dt) * 1.5)) this.sound(cat, 'alarm', viewer, 1, hooks);
      const pTag = this.tagOf(porcupine); porcupine.speed = 0; pTag.quills = scene.t > 4 ? Math.max(0, 1 - (scene.t - 4) / 2) : 1;
      if (scene.t > 3.2) { this.go(scene, 'pull'); }
    } else if (scene.phase === 'pull') {
      // Safe at a distance, the cat paws at its muzzle, shakes its head, and picks out the quills one by one.
      const pTag = this.tagOf(porcupine); pTag.quills = Math.max(0, (pTag.quills ?? 0) - dt * 0.4);
      cat.speed *= Math.max(0, 1 - dt * 3); this.set(cat, 'alert'); catTag.paw = 1; catTag.headLow = 0.6; catTag.jaw = 0.3 + 0.3 * Math.max(0, Math.sin(scene.t * 5)); catTag.limp = undefined;
      this.plucked(cat, Math.max(0, 10 - Math.floor(scene.t / 2.2)));
      if (Math.floor(scene.t / 3.5) !== Math.floor((scene.t - dt) / 3.5)) this.sound(cat, 'alarm', viewer, 0.7, hooks);
      if (scene.t > 24) { catTag.paw = undefined; catTag.jaw = undefined; this.finish(scene); }
    } else this.finish(scene);
    // The porcupine ambles off once the scene is past the bite.
    if (scene.phase === 'pull' && scene.t > 3) { this.set(porcupine, 'walk'); this.move(porcupine, porcupine.x + Math.sin(porcupine.heading + 3) * 5, porcupine.z + Math.cos(porcupine.heading + 3) * 5, 1.2, dt, 2); }
  }

  /** (f) A hippo in the lake runs a crocodile down, bites it in two and flings the pieces out of the water. */
  private stepHippoCroc(scene: Scene, dt: number, viewer: THREE.Vector3, hooks?: SavannaHooks): void {
    const [hippo, croc] = scene.actors, hole = scene.data.hole as number, hTag = this.tagOf(hippo), surface = this.field.waterSurface(hole), gap = distance(hippo, croc);
    const cTag = croc.scene;
    if (scene.phase === 'stalk') {
      // The bull wades toward the crocodile with only its back showing, jaw a little open.
      this.set(hippo, 'walk'); hTag.headLow = 0.25; hTag.jaw = 0.25;
      this.move(hippo, croc.x, croc.z, gap > 25 ? 2.6 : 1.6, dt, 2.5, true);
      if (gap < 14) { this.tag(croc, scene, 'prey'); hTag.headLow = undefined; this.go(scene, 'chase'); this.sound(hippo, 'roar', viewer, 1, hooks); }
      else if (scene.t > 40) { hTag.headLow = undefined; hTag.jaw = undefined; this.finish(scene); }
    } else if (cTag && scene.phase === 'chase') {
      // The crocodile bolts across the water, the hippo thunders after it along the bed.
      this.set(hippo, 'run'); this.set(croc, 'swim'); hTag.jaw = 0.6;
      if (scene.data.tx === undefined || scene.t - (scene.data.pickAt as number ?? 0) > 3) {
        let best = this.field.shore(this.random, hole, -2.5), far = distance(best, croc);
        for (let attempt = 0; attempt < 6; attempt++) { const s = this.field.shore(this.random, hole, -2 - this.random() * 2); if (distance(s, croc) > far) { best = s; far = distance(s, croc); } }
        scene.data.tx = best.x; scene.data.tz = best.z; scene.data.pickAt = scene.t;
      }
      this.move(croc, scene.data.tx as number, scene.data.tz as number, 4.2, dt, 4, true);
      this.move(hippo, croc.x, croc.z, 5.8, dt, 5, true);
      if (Math.floor(scene.t * 5) !== Math.floor((scene.t - dt) * 5)) this.addSplash(hippo.x, surface, hippo.z, 0.5, 4);
      if (distance(hippo, croc) < 2.3) { this.go(scene, 'seize'); this.sound(croc, 'alarm', viewer, 0.9, hooks); }
      else if (scene.t > 20) { hTag.jaw = undefined; cTag.roll = undefined; this.finish(scene); }
    } else if (cTag && scene.phase === 'seize') {
      // The huge jaws gape and close across the crocodile's body.
      hTag.jaw = 1.0; hTag.headLow = 0.4; hippo.speed = 0; this.set(hippo, 'walk'); croc.speed = 0;
      croc.x = hippo.x + Math.sin(hippo.heading) * 1.7; croc.z = hippo.z + Math.cos(hippo.heading) * 1.7; croc.heading = hippo.heading + Math.PI / 2;
      cTag.roll = Math.sin(scene.t * 18) * 0.4;
      if (scene.t > 1.0) this.go(scene, 'crush');
    } else if (cTag && scene.phase === 'crush') {
      // The bite: the crocodile's back snaps and it folds in the middle.
      hTag.jaw = scene.t < 0.2 ? 1.0 - scene.t * 4 : 0.05; hTag.headLow = 0.4; cTag.bend = Math.min(1, scene.t / 0.25); cTag.roll = Math.sin(scene.t * 22) * 0.3 * (1 - scene.t);
      croc.x = hippo.x + Math.sin(hippo.heading) * 1.5; croc.z = hippo.z + Math.cos(hippo.heading) * 1.5;
      if (!scene.data.bitten) { scene.data.bitten = true; this.addBlood(croc.x, surface + 0.04, croc.z, 3.2); this.addSplash(croc.x, surface, croc.z, 1.2, 14); this.sound(hippo, 'roar', viewer, 1, hooks); this.sound(croc, 'alarm', viewer, 1, hooks); }
      if (scene.t > 0.8) { scene.data.vy = 8.5; scene.data.vx = Math.sin(hippo.heading) * 3.6; scene.data.vz = Math.cos(hippo.heading) * 3.6; cTag.lift = 0.5; this.go(scene, 'toss'); }
    } else if (cTag && scene.phase === 'toss') {
      // The hippo flings its head up and the carcass tumbles through the air.
      hTag.headLow = -0.55; hTag.jaw = 0.9;
      const vy = (scene.data.vy as number) - 13 * dt; scene.data.vy = vy;
      croc.x += (scene.data.vx as number) * dt; croc.z += (scene.data.vz as number) * dt; cTag.lift = (cTag.lift ?? 0) + vy * dt;
      cTag.roll = (cTag.roll ?? 0) + 9 * dt; cTag.pitch = Math.sin(scene.t * 6) * 0.6;
      if ((cTag.lift ?? 0) <= 0 && vy < 0) { cTag.lift = -0.05; cTag.pitch = 0; cTag.roll = Math.PI; this.addSplash(croc.x, surface, croc.z, 1.5, 18); this.addBlood(croc.x, surface + 0.04, croc.z, 2.6); this.go(scene, 'float'); this.sound(croc, 'alarm', viewer, 0.5, hooks); }
    } else if (cTag && scene.phase === 'float') {
      // Belly up on the water, bleeding; the hippo snorts and turns away.
      hTag.headLow = scene.t < 2 ? 0.1 : undefined; hTag.jaw = scene.t < 2 ? 0.8 : undefined; this.set(hippo, 'walk'); this.stand(hippo, dt); cTag.lift = -0.05 + Math.sin(scene.t * 1.5) * 0.02; croc.speed = 0;
      if (scene.t > 2) this.move(hippo, this.field.holes[hole].x, this.field.holes[hole].z, 1.2, dt, 2, true);
      if (scene.t > 9) this.go(scene, 'sink');
    } else if (cTag && scene.phase === 'sink') {
      cTag.lift = -0.05 - Math.min(1.6, scene.t * 0.55); cTag.hidden = scene.t > 3;
      if (scene.t > 4) {
        // The carcass is gone; another crocodile of the lake turns up at its anchor on the far side from the walker.
        cTag.hidden = false; cTag.lift = undefined; cTag.bend = undefined; cTag.roll = undefined;
        let best = this.field.shore(this.random, hole, 0.8), far = distance(best, viewer);
        for (let attempt = 0; attempt < 8; attempt++) { const s = this.field.shore(this.random, hole, 0.8); if (distance(s, viewer) > far) { best = s; far = distance(s, viewer); } }
        croc.x = best.x; croc.z = best.z; hTag.headLow = undefined; hTag.jaw = undefined; this.finish(scene);
      }
    } else { hTag.headLow = undefined; hTag.jaw = undefined; this.finish(scene); }
  }

  /** (g) On the bank a hippo and a rhino lock heads and shove; the rhino tries to toss, the hippo's mass and jaws always win. */
  private stepHippoRhino(scene: Scene, dt: number, viewer: THREE.Vector3, hooks?: SavannaHooks): void {
    const [hippo, rhino] = scene.actors, hole = scene.data.hole as number, hTag = this.tagOf(hippo), rTag = this.tagOf(rhino);
    const a = scene.data.axis as number | undefined;
    if (scene.phase === 'approach') {
      if (scene.data.bx === undefined) {
        // A spot on dry ground just off the water, and the rhino's place a few strides inland of it.
        // The bank spot nearest the rhino, so it does not have to walk round the lake.
        let bank = this.field.shore(this.random, hole, 2.5), best = Infinity;
        for (let attempt = 0; attempt < 60; attempt++) { const s = this.field.shore(this.random, hole, 2 + (attempt % 5) * 0.5); if (this.field.walkable(s.x, s.z) && distance(s, rhino) < best) { bank = s; best = distance(s, rhino); } }
        const centre = this.field.holes[hole], out = Math.atan2(bank.x - centre.x, bank.z - centre.z);
        scene.data.bx = bank.x; scene.data.bz = bank.z; scene.data.out = out;
        scene.data.rx = bank.x + Math.sin(out) * 3.2; scene.data.rz = bank.z + Math.cos(out) * 3.2;
      }
      this.set(hippo, 'walk'); this.set(rhino, 'walk');
      const hGap = this.move(hippo, scene.data.bx as number, scene.data.bz as number, 2.4, dt, 3, true);
      const rGap = this.move(rhino, scene.data.rx as number, scene.data.rz as number, 2.8, dt, 3);
      if ((hGap < 0.9 && rGap < 1.4) || scene.t > 70) { if (scene.t > 70 && (hGap > 6 || rGap > 6)) { this.finish(scene); return; } scene.data.axis = Math.atan2(rhino.x - hippo.x, rhino.z - hippo.z); this.go(scene, 'face'); this.sound(hippo, 'roar', viewer, 1, hooks); }
    } else if (a !== undefined && scene.phase === 'face') {
      // Eye to eye: the hippo gapes, the rhino lowers its horn and snorts.
      this.stand(hippo, dt); this.stand(rhino, dt); this.set(hippo, 'roar'); this.set(rhino, 'alert');
      this.face(hippo, rhino.x, rhino.z, dt, 3); this.face(rhino, hippo.x, hippo.z, dt, 3);
      hTag.jaw = 0.7 + 0.3 * Math.sin(scene.t * 5); rTag.headLow = 0.45;
      if (Math.floor(scene.t / 1.6) !== Math.floor((scene.t - dt) / 1.6)) this.sound(scene.t % 3.2 < 1.6 ? hippo : rhino, 'roar', viewer, 1, hooks);
      if (scene.t > 3.5) { scene.data.hx = hippo.x; scene.data.hz = hippo.z; scene.data.push = 0; this.go(scene, 'clash'); }
    } else if (a !== undefined && scene.phase === 'clash') {
      // Foreheads together. The pair is held on one axis; the hippo gains ground, the rhino jerks its horn up and the hippo snaps at it.
      this.set(hippo, 'walk'); this.set(rhino, 'walk'); hippo.speed = 0.9; rhino.speed = 0.8;
      const sway = 0.5 + 0.5 * Math.sin(scene.t * 1.9), step = dt * (0.12 + 0.33 * sway);
      const pushed = (scene.data.push as number) + step, hx = (scene.data.hx as number) + Math.sin(a) * pushed, hz = (scene.data.hz as number) + Math.cos(a) * pushed;
      const rx = hx + Math.sin(a) * 3.0, rz = hz + Math.cos(a) * 3.0;
      if (this.field.walkable(rx, rz)) { scene.data.push = pushed; hippo.x = hx; hippo.z = hz; rhino.x = rx; rhino.z = rz; }
      else { hippo.x = (scene.data.hx as number) + Math.sin(a) * (scene.data.push as number); hippo.z = (scene.data.hz as number) + Math.cos(a) * (scene.data.push as number); rhino.x = hippo.x + Math.sin(a) * 3.0; rhino.z = hippo.z + Math.cos(a) * 3.0; }
      hippo.heading = a; rhino.heading = a + Math.PI;
      const toss = scene.t % 3.2, bite = (scene.t + 1.1) % 2.4;
      hTag.headLow = 0.5; rTag.headLow = 0.55; hTag.jaw = bite < 0.7 ? 0.95 : 0.2; hTag.lift = undefined; hTag.pitch = undefined;
      if (toss < 0.8) {
        // The rhino heaves its horn upward and the hippo's front end is hoisted a little, then drops back.
        const k = Math.sin(toss / 0.8 * Math.PI); rTag.headLow = 0.55 - 0.95 * k; hTag.lift = 0.22 * k; hTag.pitch = -0.2 * k;
        if (toss < dt) this.sound(rhino, 'alarm', viewer, 0.7, hooks);
      }
      if (bite < dt) this.sound(hippo, 'roar', viewer, 0.8, hooks);
      if (scene.t > 13) { hTag.lift = undefined; hTag.pitch = undefined; this.go(scene, 'drive'); this.sound(hippo, 'roar', viewer, 1, hooks); }
    } else if (scene.phase === 'drive') {
      // The rhino breaks off and runs; the hippo chases it a few strides, jaws wide.
      this.set(rhino, 'run'); rTag.headLow = undefined; this.flee(rhino, hippo, 7, dt);
      this.set(hippo, 'run'); hTag.jaw = 0.9; hTag.headLow = 0.3; this.move(hippo, rhino.x, rhino.z, 5.2, dt, 4, true);
      if (scene.t > 3.2) { hTag.jaw = undefined; hTag.headLow = undefined; this.go(scene, 'return'); }
    } else if (scene.phase === 'return') {
      // The hippo, victorious, trots back into the water; the rhino is already far off.
      this.set(rhino, 'run'); this.flee(rhino, hippo, 7, dt);
      const centre = this.field.holes[hole]; this.set(hippo, 'walk'); hTag.jaw = undefined;
      this.move(hippo, centre.x, centre.z, 2.4, dt, 3, true);
      const inLake = this.field.holeAt(hippo.x, hippo.z) === hole && this.depth(hippo.x, hippo.z, hole) > 0.25;
      if (inLake || scene.t > 20) this.finish(scene);
    } else this.finish(scene);
  }

  /** (h) A drinker at the water's edge; a crocodile glides up submerged, waits, lunges. Outcomes: `drown` (dragged under and torn), `escape` (wrenches free) or `miss` (leaps clear). */
  private stepAmbush(scene: Scene, dt: number, viewer: THREE.Vector3, hooks?: SavannaHooks): void {
    const [prey, croc] = scene.actors, hole = scene.data.hole as number, outcome = scene.data.outcome as string, pTag = this.tagOf(prey), cTag = this.tagOf(croc);
    const centre = this.field.holes[hole], surface = this.field.waterSurface(hole), monkey = prey.kind === 'baboon' || prey.kind === 'vervet';
    const out = scene.data.out as number | undefined;
    // `out` is the direction from the water to the bank at the drinking spot; the crocodile attacks from the opposite side.
    const wx = (reach: number) => (scene.data.sx as number) - Math.sin(out ?? 0) * reach, wz = (reach: number) => (scene.data.sz as number) - Math.cos(out ?? 0) * reach;
    if (scene.phase === 'approach') {
      if (scene.data.sx === undefined) {
        let spot = this.field.shore(this.random, hole, 0.8), best = Infinity;
        for (let attempt = 0; attempt < 60; attempt++) { const s = this.field.shore(this.random, hole, 0.7 + (attempt % 4) * 0.3); if (this.field.walkable(s.x, s.z) && distance(s, prey) < best) { spot = s; best = distance(s, prey); } }
        scene.data.sx = spot.x; scene.data.sz = spot.z; scene.data.out = Math.atan2(spot.x - centre.x, spot.z - centre.z);
        this.set(croc, 'lurk');
      }
      this.set(prey, 'walk');
      const gap = this.move(prey, scene.data.sx as number, scene.data.sz as number, distance(prey, { x: scene.data.sx as number, z: scene.data.sz as number }) > 30 ? 3.6 : 1.4, dt, 3);
      // The crocodile holds off in deeper water, only the eyes showing.
      this.set(croc, 'lurk'); croc.jaw = 0; this.move(croc, wx(9), wz(9), 1.2, dt, 2, true);
      if (gap < 0.9) { prey.speed = 0; this.go(scene, 'drink'); }
      else if (scene.t > 70) this.finish(scene);
    } else if (scene.phase === 'drink') {
      // The drinker lowers its head; the crocodile creeps in without a ripple, slows and lies still a few metres off.
      this.stand(prey, dt); this.set(prey, monkey ? 'graze' : 'drink'); this.face(prey, centre.x, centre.z, dt, 1.5);
      const gap = distance(croc, { x: prey.x, z: prey.z }); this.set(croc, 'lurk'); croc.jaw = 0;
      const lieAt = wx(2.4), lieZ = wz(2.4);
      if (gap > 5.5) this.move(croc, lieAt, lieZ, gap > 14 ? 1.5 : 0.45, dt, 2.5, true);
      else { croc.speed *= Math.max(0, 1 - dt * 3); this.face(croc, prey.x, prey.z, dt, 2); }
      if (gap <= 5.5 && scene.data.still === undefined) scene.data.still = scene.t;
      if (scene.data.still !== undefined && scene.t - (scene.data.still as number) > 2.2 + (scene.total % 2)) { scene.data.tx = prey.x; scene.data.tz = prey.z; this.go(scene, 'lunge'); }
      else if (scene.t > 60) { this.finish(scene); }
    } else if (scene.phase === 'lunge') {
      // A burst from the water; the jaws gape wide.
      this.set(croc, 'lunge'); croc.jaw = 1;
      const reach = this.move(croc, scene.data.tx as number, scene.data.tz as number, 9, dt, 9, true);
      if (scene.t < 0.12) { this.addSplash(croc.x, surface, croc.z, 1.1, 12); this.sound(croc, 'roar', viewer, 1, hooks); }
      if (outcome === 'miss') {
        // The drinker's head snaps up and it bounds backward from the bank just as the jaws close.
        this.set(prey, 'run'); pTag.headLow = undefined; this.flee(prey, croc, 9, dt); prey.elevation = Math.max(0, Math.sin(clamp(scene.t / 0.45, 0, 1) * Math.PI)) * 0.55;
        if (scene.t < dt * 2) this.sound(prey, 'alarm', viewer, 1, hooks);
        if (reach < 1.2 || scene.t > 0.9) this.go(scene, 'snap');
      } else if (distance(croc, prey) < 1.7 || scene.t > 1.2) { this.go(scene, 'grab'); this.sound(prey, 'alarm', viewer, 1, hooks); this.addSplash(prey.x, surface, prey.z, 0.9, 10); }
      else this.set(prey, monkey ? 'alert' : 'alert');
    } else if (scene.phase === 'snap') {
      // The jaws slam on empty water; the crocodile sinks back and swims off, the drinker runs from the bank.
      pTag.headLow = undefined; prey.elevation = 0; this.set(croc, 'lunge'); croc.jaw = Math.max(0, 1 - scene.t * 6); croc.speed *= Math.max(0, 1 - dt * 5);
      if (scene.t < dt * 2) { this.addSplash(croc.x, surface, croc.z, 0.8, 8); this.sound(croc, 'alarm', viewer, 0.7, hooks); }
      this.set(prey, scene.t < 3.5 ? 'run' : 'walk'); this.flee(prey, croc, scene.t < 3.5 ? 8.5 : 2.2, dt);
      if (scene.t > 0.8) { this.set(croc, 'swim'); croc.jaw = 0; this.move(croc, centre.x, centre.z, 1.6, dt, 3, true); }
      if (scene.t > 7) this.finish(scene);
    } else if (scene.phase === 'grab') {
      // The jaws close on the drinker's head, neck or leg; it braces against the bank and thrashes.
      this.set(croc, 'lunge'); croc.jaw = 0.05; croc.speed = 0.4; this.set(prey, 'walk'); prey.speed = 0.3; pTag.headLow = 0.2; pTag.roll = Math.sin(scene.t * 11) * 0.22; cTag.roll = Math.sin(scene.t * 9) * 0.2;
      croc.x = prey.x - Math.sin(out ?? 0) * 1.5; croc.z = prey.z - Math.cos(out ?? 0) * 1.5; croc.heading = Math.atan2(prey.x - croc.x, prey.z - croc.z);
      if (Math.floor(scene.t * 3) !== Math.floor((scene.t - dt) * 3)) { this.sound(prey, 'alarm', viewer, 0.9, hooks); this.addSplash(prey.x - Math.sin(out ?? 0) * 0.8, surface, prey.z - Math.cos(out ?? 0) * 0.8, 0.5, 5); }
      if (scene.t > (outcome === 'escape' ? 3.2 : 1.8)) { pTag.roll = cTag.roll = undefined; this.go(scene, outcome === 'escape' ? 'break' : 'drag'); }
    } else if (scene.phase === 'break') {
      // The prey rips free (bleeding, one leg favoured) and bolts; the crocodile is left with a mouthful of water.
      pTag.headLow = undefined; pTag.limp = prey.kind === 'baboon' || prey.kind === 'vervet' ? undefined : 1; this.set(prey, 'run'); this.flee(prey, croc, scene.t < 4 ? 8.5 : 3, dt);
      this.set(croc, 'lunge'); croc.jaw = Math.max(0, 1 - scene.t * 3); croc.speed *= Math.max(0, 1 - dt * 4);
      if (scene.t < dt * 2) { this.addBlood(prey.x - Math.sin(out ?? 0) * 1, surface + 0.04, prey.z - Math.cos(out ?? 0) * 1, 1.2); this.addSplash(croc.x, surface, croc.z, 1, 10); }
      if (scene.t > 1) { this.set(croc, 'swim'); croc.jaw = 0; this.move(croc, centre.x, centre.z, 1.8, dt, 3, true); }
      if (scene.t > 8) { pTag.limp = undefined; this.finish(scene); }
    } else if (scene.phase === 'drag') {
      // Hauled backward into the water by the crocodile, which backs away with the drinker in its jaws.
      this.set(croc, 'lunge'); croc.jaw = 0.05; this.set(prey, 'walk'); pTag.roll = Math.sin(scene.t * 10) * 0.3; pTag.headLow = 0.3;
      const gone = this.move(croc, centre.x, centre.z, 1.5 + scene.t * 0.5, dt, 1.2, true);
      croc.heading = Math.atan2(centre.x - croc.x, centre.z - croc.z);
      prey.x = croc.x + Math.sin(croc.heading + Math.PI) * 1.4; prey.z = croc.z + Math.cos(croc.heading + Math.PI) * 1.4; prey.heading = croc.heading; prey.speed = 0;
      const deep = Math.max(0.5, this.depth(prey.x, prey.z, hole)), sink = clamp((scene.t - 1.2) / 2.2, 0, 1);
      prey.elevation = -sink * (deep + 0.7); pTag.hidden = sink >= 1;
      if (Math.floor(scene.t * 2.5) !== Math.floor((scene.t - dt) * 2.5)) this.addSplash(croc.x, surface, croc.z, 0.7, 6);
      if (sink >= 1 || gone < 2) { this.addBlood(croc.x, surface + 0.04, croc.z, 2.2); pTag.roll = undefined; this.go(scene, 'roll'); }
    } else if (scene.phase === 'roll') {
      // The death roll and the tearing: spray, a spreading stain, the water boils.
      pTag.hidden = true; this.set(croc, 'lunge'); croc.jaw = 0.05; croc.speed = 0; cTag.roll = scene.t * 7; cTag.lift = -0.1;
      if (Math.floor(scene.t * 4) !== Math.floor((scene.t - dt) * 4)) { this.addSplash(croc.x + (this.random() - 0.5), surface, croc.z + (this.random() - 0.5), 1, 8); }
      if (scene.t > 4.5) { cTag.roll = undefined; cTag.lift = undefined; this.addBlood(croc.x, surface + 0.04, croc.z, 3); this.go(scene, 'eat'); }
    } else if (scene.phase === 'eat') {
      // The crocodile floats with the remains and swallows; the scene ends and the drinker is gone for good (another of its kind turns up elsewhere).
      this.set(croc, 'lurk'); croc.jaw = 0; croc.speed *= Math.max(0, 1 - dt * 3);
      if (scene.t > 5) {
        const spot = this.field.spot(this.random); prey.x = spot.x; prey.z = spot.z; prey.elevation = 0; pTag.hidden = false; pTag.roll = undefined; this.finish(scene);
      }
    } else this.finish(scene);
  }

  /** (i) A buffalo charges a crocodile lying on the bank and tosses it on its horns, or the crocodile slides into the water in time. */
  private stepBuffaloCroc(scene: Scene, dt: number, viewer: THREE.Vector3, hooks?: SavannaHooks): void {
    const [buffalo, croc] = scene.actors, hole = scene.data.hole as number, outcome = scene.data.outcome as string, bTag = this.tagOf(buffalo), cTag = croc.scene;
    const gap = distance(buffalo, croc), centre = this.field.holes[hole], surface = this.field.waterSurface(hole);
    if (scene.phase === 'approach') {
      this.set(buffalo, 'walk'); bTag.headLow = 0.3;
      this.move(buffalo, croc.x, croc.z, gap > 40 ? 3 : 1.4, dt, 2.5);
      if (gap < 18) { bTag.headLow = 0.5; this.tag(croc, scene, 'prey'); this.set(croc, 'bask'); this.go(scene, 'charge'); this.sound(buffalo, 'roar', viewer, 1, hooks); }
      else if (scene.t > 60) { bTag.headLow = undefined; this.finish(scene); }
    } else if (cTag && scene.phase === 'charge') {
      this.set(buffalo, 'run'); bTag.headLow = 0.6; this.move(buffalo, croc.x, croc.z, 8, dt, 4);
      if (outcome === 'slip') {
        // The crocodile hears it coming and scuttles for the water with a hissing gape.
        this.set(croc, 'walk'); croc.jaw = 1; this.move(croc, centre.x, centre.z, 2.6, dt, 4, true);
        if (this.field.holeAt(croc.x, croc.z) >= 0 || distance(buffalo, croc) < 3 || scene.t > 8) this.go(scene, 'stop');
      } else {
        this.set(croc, 'bask'); croc.speed = 0;
        if (gap < 2.4) { this.go(scene, 'gore'); this.sound(croc, 'alarm', viewer, 1, hooks); }
        else if (scene.t > 12) { bTag.headLow = undefined; this.finish(scene); }
      }
    } else if (cTag && scene.phase === 'stop') {
      // The buffalo skids to a halt at the water's edge, snorting and stamping; the crocodile swims off.
      this.set(croc, 'swim'); croc.jaw = 0; this.move(croc, centre.x, centre.z, 1.8, dt, 3, true);
      this.set(buffalo, 'alert'); this.stand(buffalo, dt); bTag.headLow = 0.45; this.face(buffalo, croc.x, croc.z, dt, 2);
      if (scene.t > 6) { bTag.headLow = undefined; this.finish(scene); }
    } else if (cTag && scene.phase === 'gore') {
      // Head down, horns under the crocodile's belly, up and away.
      bTag.headLow = -0.5; this.set(buffalo, 'walk'); buffalo.speed = 1; this.stand(buffalo, dt);
      cTag.lift = 0.3; scene.data.vy = 7.5; scene.data.vx = Math.sin(buffalo.heading) * 4.2; scene.data.vz = Math.cos(buffalo.heading) * 4.2;
      this.addBlood(croc.x, this.field.ground(croc.x, croc.z) + 0.04, croc.z, 1); this.go(scene, 'toss'); this.sound(buffalo, 'alarm', viewer, 1, hooks);
    } else if (cTag && scene.phase === 'toss') {
      bTag.headLow = -0.4;
      const vy = (scene.data.vy as number) - 13 * dt; scene.data.vy = vy;
      const nx = croc.x + (scene.data.vx as number) * dt, nz = croc.z + (scene.data.vz as number) * dt; if (this.field.walkable(nx, nz) || this.field.holeAt(nx, nz) >= 0) { croc.x = nx; croc.z = nz; }
      cTag.lift = (cTag.lift ?? 0) + vy * dt; cTag.roll = (cTag.roll ?? 0) + 8 * dt; cTag.pitch = Math.sin(scene.t * 6) * 0.5; croc.speed = 0;
      if ((cTag.lift ?? 0) <= 0 && vy < 0) { cTag.lift = undefined; cTag.pitch = 0; cTag.roll = Math.PI; if (this.field.holeAt(croc.x, croc.z) >= 0) this.addSplash(croc.x, surface, croc.z, 1.3, 14); this.go(scene, 'land'); }
    } else if (cTag && scene.phase === 'land') {
      // The crocodile lies stunned on its back; the buffalo snorts over it and turns away. The crocodile then rolls upright and crawls for the water.
      cTag.roll = scene.t < 4 ? Math.PI : Math.PI * Math.max(0, 1 - (scene.t - 4) / 1.2); cTag.pitch = 0; croc.speed = 0; this.set(croc, 'bask');
      this.set(buffalo, scene.t < 2.5 ? 'alert' : 'walk'); bTag.headLow = scene.t < 2.5 ? 0.4 : undefined; if (scene.t < 2.5) this.stand(buffalo, dt); else this.flee(buffalo, croc, 1.6, dt);
      if (scene.t > 6) { cTag.roll = undefined; cTag.pitch = undefined; bTag.headLow = undefined; this.finish(scene); }
    } else { bTag.headLow = undefined; this.finish(scene); }
  }
}
