import * as THREE from 'three';
import { HareHunt } from './hunt';
import type { HunterKind, HunterPose } from './hunt';
import { animateAnimal, foxBoundRate } from './wildlife';
import type { AnimalInstance } from './wildlife';

export interface HuntHost {
  wildlife: AnimalInstance[];
  ground(x: number, z: number): number;
  /** Ground a hunted animal may not run onto: water, trees, the edge of the world. */
  blocked(x: number, z: number): boolean;
  /** A random place for a hare that has been eaten to reappear. */
  hareSpot(random: () => number): { x: number; z: number };
  cry(animal: AnimalInstance, distance: number): void;
  discover(animal: AnimalInstance): void;
  elapsed(): number;
}

/** How long a hunt may be waited for, and the gaps between hunts, in seconds. */
const firstHunt = [18, 40], gap = [55, 130], retry = 7;
const watchMin = 22, watchMax = 58;

interface Active { hunt: HareHunt; predator: AnimalInstance; hare: AnimalInstance; wolfHome?: THREE.Vector3; hareScale: number; predatorScale: number; discovered: boolean }

/**
 * Schedules and plays the foxes' and wolves' hunts for hares (see `hunt.ts`), arranged so that now and then one unfolds within sight of the walker:
 * a hare sitting tight 22–58 m away, a hunter that arrives from out of view. While a hunt runs its two animals belong to it (`animal.hunt`), and the
 * world's ordinary animal update skips them; a hare that is eaten is gone for a while and then turns up somewhere else.
 */
export class HuntDirector {
  active: Active | null = null;
  private readonly host: HuntHost;
  private readonly random: () => number;
  private nextAt: number;
  private readonly dead: { animal: AnimalInstance; until: number; scale: number }[] = [];
  constructor(host: HuntHost, random: () => number) {
    this.host = host; this.random = random; this.nextAt = host.elapsed() + firstHunt[0] + random() * (firstHunt[1] - firstHunt[0]);
  }

  /** Ends any hunt and brings every hare back, for a new run. */
  reset(): void {
    if (this.active) this.finish(this.active, true);
    for (const { animal, scale } of this.dead.splice(0)) this.revive(animal, scale, null);
    this.nextAt = this.host.elapsed() + firstHunt[0] + this.random() * (firstHunt[1] - firstHunt[0]);
  }

  update(delta: number, camera: THREE.Vector3, view: THREE.Vector3): void {
    if (delta <= 0) return;
    const now = this.host.elapsed();
    for (let index = this.dead.length - 1; index >= 0; index--) {
      const entry = this.dead[index];
      if (now >= entry.until && Math.hypot(camera.x - entry.animal.home.x, camera.z - entry.animal.home.z) > 40) { this.dead.splice(index, 1); this.revive(entry.animal, entry.scale, camera); }
    }
    if (!this.active) { if (now >= this.nextAt) this.tryStart(camera, view); return; }
    this.step(this.active, delta, camera);
  }

  // --- Starting ----------------------------------------------------------------------------------------------------------

  private inView(camera: THREE.Vector3, view: THREE.Vector3, x: number, z: number): boolean {
    const dx = x - camera.x, dz = z - camera.z, distance = Math.hypot(dx, dz);
    if (distance < 1) return true;
    return (dx * view.x + dz * view.z) / (distance * Math.max(0.001, Math.hypot(view.x, view.z))) > 0.3 && distance < 50;
  }

  private tryStart(camera: THREE.Vector3, view: THREE.Vector3): void {
    const { host, random } = this, now = host.elapsed();
    this.nextAt = now + retry;
    const near = (animal: AnimalInstance) => Math.hypot(animal.mesh.position.x - camera.x, animal.mesh.position.z - camera.z);
    const hares = host.wildlife.filter(a => a.kind === 'hare' && !a.hunt && a.mood === 'idle' && a.mesh.visible && !a.resting && near(a) > watchMin && near(a) < watchMax);
    if (!hares.length) return;
    const hare = hares[Math.floor(random() * hares.length)];
    const kind: HunterKind = random() < 0.62 ? 'fox' : 'wolf';
    const free = host.wildlife.filter(a => !a.hunt && !a.warning && (kind === 'wolf' ? a.kind === 'wolf' && a.mood === 'hidden' : (a.kind === 'red-fox' || a.kind === 'dark-fox') && a.mood === 'idle'));
    if (!free.length) return;
    // A wolf comes out of the den unseen, so it must be far from the walker; a fox already in sight may be used where it stands.
    const hp = hare.mesh.position;
    const predator = free.sort((a, b) => Math.hypot(a.mesh.position.x - hp.x, a.mesh.position.z - hp.z) - Math.hypot(b.mesh.position.x - hp.x, b.mesh.position.z - hp.z))[0];
    const pp = predator.mesh.position, there = Math.hypot(pp.x - hp.x, pp.z - hp.z);
    let start: { x: number; z: number } | null = null;
    if (kind === 'fox' && there > 20 && there < 40 && !host.blocked(pp.x, pp.z)) start = { x: pp.x, z: pp.z };
    else if (kind === 'fox' ? !this.inView(camera, view, pp.x, pp.z) : near(predator) > 55) {
      // Appears 26–34 m from the hare, on a side the walker cannot see.
      for (let attempt = 0; attempt < 24 && !start; attempt++) {
        const angle = random() * Math.PI * 2, reach = 26 + random() * 8, x = hp.x + Math.sin(angle) * reach, z = hp.z + Math.cos(angle) * reach;
        if (host.blocked(x, z) || Math.hypot(x - camera.x, z - camera.z) < 26 || this.inView(camera, view, x, z)) continue;
        start = { x, z };
      }
    }
    if (!start) return;
    const hunt = new HareHunt(kind, start, { x: hp.x, z: hp.z }, random);
    const active: Active = { hunt, predator, hare, hareScale: hare.mesh.scale.y, predatorScale: predator.mesh.scale.y, discovered: false, wolfHome: kind === 'wolf' ? predator.home.clone() : undefined };
    for (const animal of [predator, hare]) {
      animal.hunt = true; animal.wander = undefined; animal.resting = undefined; animal.warning = undefined; animal.mesh.rotation.order = 'YXZ'; animal.mesh.visible = true;
      if (animal.browse) animal.browse = undefined;
    }
    predator.mood = 'idle'; this.active = active;
    this.place(active, camera);
  }

  // --- Playing -----------------------------------------------------------------------------------------------------------

  private step(active: Active, delta: number, camera: THREE.Vector3): void {
    const { hunt, hare, predator } = active, { host } = this;
    hunt.update(delta, { blocked: host.blocked, random: this.random, walker: { x: camera.x, z: camera.z } });
    for (const event of hunt.events) {
      if (event === 'caught') host.cry(hare, Math.hypot(camera.x - hare.mesh.position.x, camera.z - hare.mesh.position.z));
    }
    if (!active.discovered && hunt.phase !== 'approach' && Math.hypot(camera.x - predator.mesh.position.x, camera.z - predator.mesh.position.z) < 34) { active.discovered = true; host.discover(predator); host.discover(hare); }
    this.place(active, camera);
    if (hunt.hareFree && hare.hunt) this.releaseHare(active);
    if (hunt.finished) this.finish(active, false);
  }

  private moodFor(kind: HunterKind, pose: HunterPose): 'idle' | 'alert' | 'fleeing' {
    if (pose === 'sprint' || pose === 'pounce' || pose === 'miss') return kind === 'fox' ? 'fleeing' : 'idle';
    return 'idle';
  }

  /** Poses both animals' meshes from the simulation. */
  private place(active: Active, camera: THREE.Vector3): void {
    const { hunt, predator, hare } = active, { host } = this, now = host.elapsed();
    const h = hunt.hunter, pm = predator.mesh, kind = hunt.kind;
    const sprinting = h.pose === 'sprint' || h.pose === 'pounce';
    const bounce = sprinting ? (kind === 'fox' ? Math.max(0, Math.sin(now * foxBoundRate + 0.9)) * 0.24 : Math.abs(Math.sin(now * 11)) * 0.08) : h.pose === 'walk' || h.pose === 'trot' ? Math.abs(Math.sin(now * 8)) * 0.012 : 0;
    pm.position.set(h.x, host.ground(h.x, h.z) + h.air + bounce, h.z);
    pm.rotation.y = h.heading; pm.rotation.x = h.pose === 'stalk' ? 0.1 + h.pitch : h.pose === 'pant' ? 0.04 : h.pitch; pm.scale.y = active.predatorScale * (h.pose === 'stalk' ? 0.9 : 1);
    predator.mood = this.moodFor(kind, h.pose);
    const moving = h.speed > 0.25;
    const gait = h.pose === 'sprint' || h.pose === 'pounce' ? (kind === 'wolf' ? 1.7 : 1.4) : h.pose === 'trot' ? 1.3 : h.pose === 'carry' ? 1.0 : h.pose === 'stalk' ? 0.35 : 0.5;
    animateAnimal(predator, now, moving, gait);
    const head = pm.userData.head as THREE.Group | undefined, jaw = pm.userData.jaw as THREE.Object3D | undefined;
    if (head) {
      const t = now * (h.pose === 'sniff' ? 7 : h.pose === 'eat' ? 5 : 3);
      const target = h.pose === 'sniff' ? 0.75 + Math.sin(t) * 0.14 : h.pose === 'alert' ? -0.12 : h.pose === 'stalk' ? 0.5 : h.pose === 'sprint' || h.pose === 'miss' ? 0.12 : h.pose === 'pounce' ? -0.2
        : h.pose === 'carry' ? -0.05 : h.pose === 'eat' ? 0.95 + Math.sin(t) * 0.2 : h.pose === 'pant' ? 0.35 : 0.2;
      head.rotation.x = target; if (h.pose !== 'walk') head.rotation.y = h.pose === 'sniff' ? Math.sin(now * 1.7) * 0.3 : 0;
    }
    if (jaw) jaw.rotation.x = h.pose === 'pant' ? (0.3 + 0.2 * Math.sin(now * 10)) : h.pose === 'pounce' ? 0.35 : h.pose === 'eat' ? 0.15 + Math.max(0, Math.sin(now * 5)) * 0.2 : jaw.rotation.x;

    const r = hunt.hare, hm = hare.mesh, ground = host.ground(r.x, r.z);
    if (!hare.hunt) return;
    const frozen = r.pose === 'frozen';
    hm.scale.setScalar(active.hareScale); hm.scale.y = active.hareScale * (frozen ? 0.86 : 1);
    if (r.pose === 'dead' || r.pose === 'hang') {
      const carried = hunt.carrying;
      let x = r.x, y = ground + 0.07, z = r.z;
      if (carried && head) {
        pm.updateMatrixWorld(true);
        const tip = head.localToWorld(new THREE.Vector3(0, -0.05, 0.3 * head.scale.z));
        x = tip.x; y = tip.y - 0.1; z = tip.z;
        hm.rotation.set(0, h.heading + Math.PI / 2, 1.4 + Math.sin(now * 9) * 0.12);
      } else hm.rotation.set(0, r.heading, Math.PI / 2);
      hm.position.set(x, y, z);
      hm.scale.multiplyScalar(r.left);
      hare.mood = 'idle';
      for (const leg of (hm.userData.legs as { pivot: THREE.Group }[] | undefined) ?? []) leg.pivot.rotation.x = 0;
      return;
    }
    hm.position.set(r.x, ground + r.air, r.z); hm.rotation.set(-r.pitch, r.heading, 0);
    hare.mood = frozen ? 'idle' : 'fleeing';
    hm.userData.hareLeap = r.pose === 'leap';
    animateAnimal(hare, now, r.pose !== 'frozen', 2.1);
    if (r.pose === 'leap' && !hm.userData.hareRig) {
      for (const leg of (hm.userData.legs as { pivot: THREE.Group }[] | undefined) ?? []) {
        const front = ((leg.pivot.userData.restPosition as THREE.Vector3 | undefined)?.z ?? 0) > 0;
        leg.pivot.rotation.x = front ? -0.95 : 1.05;
      }
    }
  }

  /** The hare's part is over (it escaped, or it was eaten). */
  private releaseHare(active: Active): void {
    const { hare, hunt } = active, hm = hare.mesh;
    if (hunt.outcome === 'caught') {
      hm.visible = false; this.dead.push({ animal: hare, until: this.host.elapsed() + 60 + this.random() * 60, scale: active.hareScale });
      return;
    }
    hm.userData.hareLeap = false;
    hare.hunt = false; hare.mood = 'idle'; hare.wander = undefined; hare.home.copy(hm.position); hm.rotation.set(0, hm.rotation.y, 0); hm.rotation.order = 'XYZ'; hm.scale.setScalar(active.hareScale);
  }

  private finish(active: Active, _abrupt: boolean): void {
    const { predator, hare } = active, pm = predator.mesh;
    if (hare.hunt && !this.dead.some(entry => entry.animal === hare)) this.releaseHare(active);
    pm.rotation.set(0, pm.rotation.y, 0); pm.rotation.order = 'XYZ'; pm.scale.y = active.predatorScale;
    const head = pm.userData.head as THREE.Group | undefined; if (head) head.rotation.set(0, 0, 0);
    predator.hunt = false; predator.wander = undefined;
    if (active.wolfHome) {
      // The wolf slips back to its den out of sight and goes back to being hidden.
      predator.mood = 'hidden'; predator.warning = undefined; predator.charge = undefined; predator.prowl = undefined; pm.visible = false;
      pm.position.set(active.wolfHome.x, active.wolfHome.y, active.wolfHome.z); predator.home.copy(active.wolfHome);
    } else { predator.mood = 'idle'; predator.home.copy(pm.position); }
    this.active = null;
    this.nextAt = this.host.elapsed() + gap[0] + this.random() * (gap[1] - gap[0]);
  }

  private revive(animal: AnimalInstance, scale: number, camera: THREE.Vector3 | null): void {
    const { host, random } = this;
    for (let attempt = 0; attempt < 40; attempt++) {
      const spot = host.hareSpot(random);
      if (host.blocked(spot.x, spot.z) || (camera && Math.hypot(spot.x - camera.x, spot.z - camera.z) < 40)) continue;
      animal.mesh.position.set(spot.x, host.ground(spot.x, spot.z), spot.z); animal.home.copy(animal.mesh.position); break;
    }
    animal.mesh.position.y = host.ground(animal.mesh.position.x, animal.mesh.position.z);
    animal.mesh.rotation.set(0, random() * 6.28, 0); animal.mesh.rotation.order = 'XYZ'; animal.mesh.scale.setScalar(scale); animal.mesh.visible = true;
    animal.hunt = false; animal.mood = 'idle'; animal.wander = undefined; animal.resting = undefined;
  }
}
