import * as THREE from 'three';
import type { LabelSpot, LabelText } from './labels';
import { buildHornet, type HornetModel } from './hornet-model';
import { buildMound, type HornetMound } from './hornet-mound';
import { HornetRoamers, type RoamerWorld } from './hornet-roamers';

/**
 * European hornets (Vespa crabro) of the forest. Their nest is a hole in the ground under a tree; from time to time one flies out, crosses to the wild bees' hollow
 * and takes the slowest bees at the door, chewing each one on the bark below the opening. Now and then a hornet pushes into the hollow itself; the workers
 * ball round it, shivering their flight muscles until the heat in the ball kills it. Many of the bees die too, and the survivors drag the body out.
 */

const TAU = Math.PI * 2;

/** What the hornets need from the bees' hollow; `BeeTree` provides it. */
export interface HiveLink {
  /** Whether the walker is near enough for the bees to be live. */
  active: boolean;
  lipWorld(into: THREE.Vector3): THREE.Vector3;
  entranceWorld(into: THREE.Vector3): THREE.Vector3;
  insideWorld(into: THREE.Vector3): THREE.Vector3;
  perchWorld(into: THREE.Vector3): THREE.Vector3;
  readonly outward: THREE.Vector3;
  pickVictim(): number | null;
  victimAt(index: number, into: THREE.Vector3): boolean;
  removeVictim(index: number): void;
  startBall(centre: THREE.Vector3): void;
  endBall(kill: number): void;
  setPorters(target: THREE.Vector3 | null, frame?: THREE.Object3D): void;
  moveBall(centre: THREE.Vector3): void;
  shedDead(): void;
}

export interface HornetSite { x: number; y: number; z: number; /** Direction (radians) the hole opens toward. */ facing: number }

// --- The hornet -------------------------------------------------------------------------------------------------

// --- The colony --------------------------------------------------------------------------------------------------

type State = 'nest' | 'emerge' | 'go' | 'hover' | 'strike' | 'eat' | 'return' | 'descend' | 'enter' | 'ball' | 'dead' | 'push' | 'drop' | 'fallen' | 'gone';
interface Hornet {
  model: HornetModel; state: State; t: number; timer: number;
  from: THREE.Vector3; to: THREE.Vector3; mid: THREE.Vector3; duration: number;
  victim: number; catches: number; seed: number; velocity: THREE.Vector3; spin: number; crumb: THREE.Mesh;
  heading: number; flap: number;
}

export class HornetNest {
  readonly group = new THREE.Group();
  /** Hornets the walker can aim at and have named, and the nest hole. */
  readonly labelSpots: { spot: LabelSpot; moving: boolean }[] = [];
  private readonly hornets: Hornet[] = [];
  private readonly site: HornetSite;
  private readonly hive: HiveLink;
  private readonly ground: (x: number, z: number) => number;
  private readonly random: () => number;
  private readonly hole = new THREE.Vector3();
  private readonly mound: HornetMound; private readonly rim: THREE.Vector3; private readonly innerPoint: THREE.Vector3; private readonly outward: THREE.Vector3;
  private readonly roamers: HornetRoamers;
  private readonly glow: THREE.Mesh;
  private elapsed = 0;
  private raidTimer = 0; private watch = 0; private wasRaiding = false;
  /** Hornets out on a raid; a new wave leaves only when all are home again. `waiting` are hornets of the wave still to climb out, with the seconds to wait. */
  private readonly raiders = new Set<Hornet>();
  private readonly waiting: { h: Hornet; delay: number }[] = [];
  private readonly spots = new Map<Hornet, LabelSpot>();
  private readonly tmp = new THREE.Vector3(); private readonly tmpB = new THREE.Vector3(); private readonly tmpC = new THREE.Vector3();

  constructor(scene: THREE.Scene, site: HornetSite, hive: HiveLink, ground: (x: number, z: number) => number, random: () => number, world: RoamerWorld) {
    this.site = site; this.hive = hive; this.ground = ground; this.random = random;
    // The hill stands just beyond the tree's roots, its mouth facing away from the trunk. Its base sits on the highest ground under it.
    const out = { x: Math.cos(site.facing), z: Math.sin(site.facing) };
    const cx = site.x + out.x * 0.55, cz = site.z + out.z * 0.55;
    let base = ground(cx, cz);
    for (let step = 0; step < 12; step++) base = Math.max(base, ground(cx + Math.cos(step / 12 * TAU) * 0.85, cz + Math.sin(step / 12 * TAU) * 0.85));
    this.group.name = 'hornet nest'; this.group.position.set(cx, base - 0.08, cz); this.group.rotation.y = Math.atan2(out.x, out.z);
    this.mound = buildMound(random); this.group.add(this.mound.group); this.group.updateMatrixWorld(true);
    this.rim = this.group.localToWorld(this.mound.rim.clone()); this.innerPoint = this.group.localToWorld(this.mound.inner.clone());
    this.outward = new THREE.Vector3(out.x, 0, out.z);
    this.hole.copy(this.rim);
    const glowMaterial = new THREE.MeshBasicMaterial({ color: '#ff7a2a', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    this.glow = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), glowMaterial); this.glow.visible = false; scene.add(this.glow);
    const text = (en: string, ru: string, detailEn: string, detailRu: string): LabelText => ({ en, ru, detailEn, detailRu });
    for (let index = 0; index < 5; index++) {
      const model = buildHornet(); model.group.visible = false; scene.add(model.group);
      const crumb = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), new THREE.MeshStandardMaterial({ color: '#8a6a30', roughness: 0.8 })); crumb.visible = false; scene.add(crumb);
      const hornet: Hornet = { model, state: 'nest', t: 0, timer: 0, from: new THREE.Vector3(), to: new THREE.Vector3(), mid: new THREE.Vector3(), duration: 1, victim: -1, catches: 0, seed: random() * 100, velocity: new THREE.Vector3(), spin: 0, crumb, heading: 0, flap: random() * 6 };
      this.hornets.push(hornet);
      const spot: LabelSpot = { x: 0, y: -100, z: 0, kind: 'plant', reach: 70, bias: 3, parts: [{ y0: -0.12, y1: 0.12, r: 0.2 }], text: text('European hornet (Vespa crabro)', 'Европейский шершень (Vespa crabro)', 'The largest social wasp of Europe, up to 3.5 cm; a russet head and thorax and a yellow-and-brown banded abdomen. It hunts large insects, including honey bees, and chews them into a paste to feed its grubs', 'Крупнейшая общественная оса Европы, до 3,5 см: рыжевато-коричневая голова и грудь, брюшко с жёлто-коричневыми полосами. Охотится на крупных насекомых, в том числе на пчёл, и скармливает личинкам разжёванную кашицу') };
      this.spots.set(hornet, spot); this.labelSpots.push({ spot, moving: true });
    }
    const hornetText = text('European hornet (Vespa crabro)', 'Европейский шершень (Vespa crabro)', 'The largest social wasp of Europe, up to 3.5 cm; a russet head and thorax and a yellow-and-brown banded abdomen. It hunts large insects, including honey bees, and chews them into a paste to feed its grubs', 'Крупнейшая общественная оса Европы, до 3,5 см: рыжевато-коричневая голова и грудь, брюшко с жёлто-коричневыми полосами. Охотится на крупных насекомых, в том числе на пчёл, и скармливает личинкам разжёванную кашицу');
    this.roamers = new HornetRoamers(scene, { rim: this.rim, inner: this.innerPoint, outward: this.outward }, world, random, 9, hornetText);
    this.roamers.labelSpots.forEach(spot => this.labelSpots.push({ spot, moving: true }));
    const hole: LabelSpot = { x: cx, y: base + 0.3, z: cz, kind: 'plant', reach: 40, parts: [{ y0: -0.3, y1: 0.5, r: 0.9 }], text: text('Hornet nest in an earth mound (Vespa crabro)', 'Гнездо шершней в земляном холмике (Vespa crabro)', 'A burrow under the roots, heaped over with spoil. Through the ragged mouth you can see the grey paper envelope and the combs with eggs, grubs and capped pupae, with the queen, the workers feeding the brood, fanning their wings and guarding the door; hornets walk in and out of it all day, and the workers that scout bee hollows come from here', 'Нора под корнями, засыпанная выброшенной землёй. В рваный лаз видны серая бумажная оболочка и соты с яйцами, личинками и запечатанными куколками, матка, рабочие, которые кормят расплод, вентилируют гнездо крыльями и стерегут вход; шершни снуют туда-сюда весь день, а разведчики пчелиных дупел вылетают отсюда') };
    this.labelSpots.push({ spot: hole, moving: false });
    scene.add(this.group);
  }

  private bezier(h: Hornet, t: number, into: THREE.Vector3): THREE.Vector3 {
    const a = 1 - t; return into.set(0, 0, 0).addScaledVector(h.from, a * a).addScaledVector(h.mid, 2 * a * t).addScaledVector(h.to, t * t);
  }
  private fly(h: Hornet, state: State, to: THREE.Vector3, speed: number, arc = 3): void {
    h.state = state; h.t = 0; h.from.copy(h.model.group.position); h.to.copy(to);
    h.mid.copy(h.from).lerp(h.to, 0.5); h.mid.y = Math.max(h.from.y, h.to.y) + arc * (0.5 + this.random());
    h.mid.addScaledVector(this.tmpC.set(-(h.to.z - h.from.z), 0, h.to.x - h.from.x).normalize(), (this.random() - 0.5) * 6);
    h.duration = Math.max(0.5, h.from.distanceTo(h.to) / speed);
  }

  /** Poses a hornet: wings, legs and abdomen. `flying` beats the wings, otherwise they rest folded; `dead` curls the legs. */
  private pose(h: Hornet, flying: boolean, dead = false, chew = 0): void {
    const m = h.model;
    h.flap += 0.016 * 60;
    m.wings.forEach(wing => {
      const side = wing.userData.side as number, pair = wing.userData.pair as number;
      if (dead) { wing.rotation.set(0.1, side * 0.35, side * -0.35); return; }
      if (flying) { const beat = Math.sin(this.elapsed * 190 + pair * 0.8 + h.seed) * 0.7; wing.rotation.set(0, side * (0.45 - pair * 0.15), side * beat); }
      else wing.rotation.set(0.05, side * 0.18, side * -0.25);
    });
    m.legs.forEach((leg, index) => { leg.rotation.x = dead ? 0.9 + (index % 2) * 0.2 : flying ? -0.6 + (index % 3) * 0.15 : 0; leg.rotation.z = dead ? (index < 3 ? -0.5 : 0.5) : 0; });
    m.abdomen.rotation.x = dead ? 0.25 : flying ? -0.18 + Math.sin(this.elapsed * 14 + h.seed) * 0.06 : 0;
    m.head.rotation.x = chew ? 0.35 + Math.sin(this.elapsed * 30 + h.seed) * chew * 0.25 : 0;
  }
  private face(h: Hornet, dir: THREE.Vector3): void {
    const dx = dir.x, dz = dir.z; if (dx * dx + dz * dz < 1e-8) return;
    h.heading = Math.atan2(dx, dz);
    const pitch = -Math.atan2(dir.y, Math.hypot(dx, dz)) * 0.6;
    h.model.group.rotation.set(pitch, h.heading, 0, 'YXZ');
  }

  update(delta: number, viewer: THREE.Vector3, viewDirection?: THREE.Vector3): void {
    const near = Math.hypot(viewer.x - this.site.x, viewer.z - this.site.z), visible = this.hive.active || near < 120;
    this.group.visible = near < 160;
    this.roamers.update(delta, viewer);
    if (near < 30) this.mound.update(delta, near);
    if (!visible) { this.hornets.forEach(h => { h.model.group.visible = false; h.crumb.visible = false; }); this.glow.visible = false; return; }
    delta = Math.min(delta, 0.05); this.elapsed += delta;
    // A raid every so often while the walker is near the bees; the first soon after arriving.
    // A wave comes when the walker has been looking towards the hollow for about 4 s (binoculars or not), and at most 15-35 s after the last wave ended.
    const idle = this.raiders.size === 0 && this.waiting.length === 0;
    if (!this.hive.active) { this.watch = 0; }
    else {
      if (viewDirection) {
        this.hive.lipWorld(this.tmp).sub(viewer);
        const distance = this.tmp.length(), facing = distance > 1 ? this.tmp.divideScalar(distance).dot(viewDirection) : 1;
        this.watch = facing > 0.94 && distance < 140 ? this.watch + delta : Math.max(0, this.watch - delta * 0.5);
      } else this.watch += delta;
      if (idle && this.wasRaiding) { this.wasRaiding = false; this.raidTimer = 15 + this.random() * 20; }
      else if (idle) {
        this.raidTimer -= delta;
        if (this.raidTimer <= 0 && this.watch >= 4) {
          const ready = this.hornets.filter(h => h.state === 'nest');
          if (ready.length) {
            const count = Math.min(ready.length, 1 + Math.floor(this.random() * 3));
            for (let n = 0; n < count; n++) { this.raiders.add(ready[n]); this.waiting.push({ h: ready[n], delay: n * (2.5 + this.random() * 3) }); }
            this.wasRaiding = true;
          } else this.raidTimer = 10;
        }
      }
    }
    for (let n = this.waiting.length - 1; n >= 0; n--) {
      const w = this.waiting[n]; w.delay -= delta;
      if (w.delay <= 0) { w.h.catches = 0; this.begin(w.h); this.waiting.splice(n, 1); }
    }
    for (const h of this.hornets) this.step(h, delta);
    this.hornets.forEach(h => {
      const spot = this.spots.get(h)!, p = h.model.group.position;
      if (h.model.group.visible) { spot.x = p.x; spot.y = p.y; spot.z = p.z; } else spot.y = -100;
    });
  }

  private begin(h: Hornet): void {
    h.state = 'emerge'; h.t = 0; h.model.group.visible = true;
    h.model.group.position.copy(this.innerPoint); h.heading = Math.atan2(this.outward.x, this.outward.z);
  }

  private step(h: Hornet, delta: number): void {
    const m = h.model, position = m.group.position, tmp = this.tmp, hive = this.hive;
    h.crumb.visible = false;
    switch (h.state) {
      case 'nest': case 'gone': m.group.visible = false; if (h.state === 'gone') { h.timer -= delta; if (h.timer <= 0) h.state = 'nest'; } return;
      case 'emerge': {
        // Crawls out through the mouth and stands a moment on its lip, rubbing its antennae, before it takes off.
        h.t += delta;
        position.lerpVectors(this.innerPoint, this.rim, Math.min(1, h.t / 1.6));
        this.face(h, tmp.copy(this.outward));
        this.pose(h, false);
        if (h.t > 2.4) {
          hive.lipWorld(tmp).addScaledVector(hive.outward, 1.3); tmp.y += 0.4;
          this.fly(h, 'go', tmp.clone(), 8.5, 3);
        }
        return;
      }
      case 'go': case 'return': case 'enter': {
        h.t += delta / h.duration;
        const t = Math.min(h.t, 1); this.tmpB.copy(position);
        this.bezier(h, t * t * (3 - 2 * t) * 0.35 + t * 0.65, position);
        position.x += Math.sin(this.elapsed * 9 + h.seed) * 0.03; position.y += Math.sin(this.elapsed * 12 + h.seed) * 0.025;
        this.face(h, tmp.copy(position).sub(this.tmpB)); this.pose(h, true);
        if (t >= 1) {
          if (h.state === 'go') { h.state = 'hover'; h.timer = 1.2 + this.random() * 1.8; h.t = 0; }
          else if (h.state === 'return') { h.state = 'descend'; h.t = 0; }
          else { this.beginBall(h); }
        }
        return;
      }
      case 'hover': {
        // Hangs in front of the hollow, sliding from side to side and watching the door for a bee that moves too slowly.
        h.timer -= delta; h.t += delta;
        hive.lipWorld(tmp); this.tmpB.copy(hive.outward); this.tmpC.set(-this.tmpB.z, 0, this.tmpB.x);
        position.copy(tmp).addScaledVector(this.tmpB, 0.85 + Math.sin(h.t * 1.3) * 0.12).addScaledVector(this.tmpC, Math.sin(h.t * 1.1 + h.seed) * 0.45); position.y += 0.35 + Math.sin(h.t * 2.1) * 0.07;
        this.face(h, tmp.sub(position).multiplyScalar(1)); this.pose(h, true);
        if (h.timer <= 0) {
          const victim = hive.pickVictim();
          if (victim === null) { h.timer = 1.5; return; }
          h.victim = victim; h.state = 'strike'; h.t = 0; h.from.copy(position);
        }
        return;
      }
      case 'strike': {
        // A short dive onto a bee that cannot get away.
        h.t += delta / 0.55;
        if (!hive.victimAt(h.victim, this.tmpB)) { h.state = 'hover'; h.timer = 1; return; }
        position.lerpVectors(h.from, this.tmpB, Math.min(1, h.t * h.t));
        this.face(h, tmp.copy(this.tmpB).sub(h.from)); this.pose(h, true);
        if (h.t >= 1) {
          hive.removeVictim(h.victim); h.catches++;
          hive.perchWorld(tmp); tmp.x += (this.random() - 0.5) * 0.12; tmp.y += (this.random() - 0.5) * 0.06;
          this.fly(h, 'eat', tmp.clone(), 2.5, 0.2); h.timer = 0;
        }
        return;
      }
      case 'eat': {
        if (h.t < 1) {
          // Carries the bee to a spot on the bark just below the hollow.
          h.t += delta / h.duration; const t = Math.min(h.t, 1); this.tmpB.copy(position);
          this.bezier(h, t, position); this.face(h, tmp.copy(position).sub(this.tmpB)); this.pose(h, true);
          h.crumb.visible = true; h.crumb.position.copy(position).addScaledVector(hive.outward, 0.01); h.crumb.position.y += 0.012;
          if (t >= 1) { h.t = 1; h.timer = 4.5 + this.random() * 2; }
          return;
        }
        // Clings to the bark, stripping the bee: head and jaws working, wings folded. It chews the soft body into a pellet and drops the wings and legs.
        h.timer -= delta;
        hive.perchWorld(tmp); position.set(h.to.x, h.to.y, h.to.z);
        this.face(h, tmp.copy(hive.outward).multiplyScalar(-1).setY(-0.2));
        this.pose(h, false, false, 1);
        m.group.rotation.x = -0.9;   // clinging head-up to the trunk
        h.crumb.visible = h.timer > 1.2; h.crumb.position.copy(position).addScaledVector(hive.outward, 0.03); h.crumb.position.y += 0.03 + Math.sin(this.elapsed * 30) * 0.003;
        if (h.timer <= 0) {
          const roll = this.random();
          if (h.catches < 3 && roll < 0.45) { h.state = 'hover'; h.timer = 1.5 + this.random() * 2; h.t = 0; this.launch(h); }
          else if (roll < 0.8 && !this.ballActive()) { hive.entranceWorld(tmp); this.fly(h, 'enter', hive.insideWorld(this.tmpB).clone(), 2.2, 0.15); }
          else { this.home(h); }
        }
        return;
      }
      case 'descend': {
        // Folds its wings, settles on the lip and crawls into the mouth.
        h.t += delta; position.lerpVectors(this.rim, this.innerPoint, Math.min(1, h.t / 1.4)); this.face(h, tmp.copy(this.outward).negate()); this.pose(h, false);
        if (h.t >= 1.5) { h.state = 'nest'; h.model.group.visible = false; this.raiders.delete(h); }
        return;
      }
      case 'ball': {
        // Inside the ball the hornet fights: it heaves from side to side, buzzes its wings, kicks and curls its sting at the bees. Dead bees drop out of the ball while it lives.
        // Its strength fails in bursts, each weaker, until it stops.
        h.t += delta; hive.insideWorld(this.tmpB);
        const total = 14, progress = Math.min(1, h.t / total), vigor = (1 - progress * progress) * (0.65 + 0.35 * Math.sin(h.t * 2.3 + h.seed) ** 2);
        position.copy(this.tmpB);
        position.x += Math.sin(this.elapsed * 13 + h.seed) * 0.05 * vigor; position.y += Math.cos(this.elapsed * 11) * 0.04 * vigor + 0.03; position.z += Math.sin(this.elapsed * 9) * 0.03 * vigor;
        m.group.rotation.set(Math.sin(this.elapsed * 7) * 0.5 * vigor, h.heading + Math.sin(this.elapsed * 4.1 + h.seed) * 1.1 * vigor, Math.sin(this.elapsed * 8.3) * 0.9 * vigor);
        this.pose(h, progress < 0.85, false, 1);
        m.legs.forEach((leg, index) => { leg.rotation.x = Math.sin(this.elapsed * 16 + index * 1.3) * 0.9 * vigor - 0.2; leg.rotation.z = Math.sin(this.elapsed * 12 + index) * 0.5 * vigor * (index < 3 ? -1 : 1); });
        m.abdomen.rotation.x = -0.3 + Math.sin(this.elapsed * 9 + h.seed) * 0.7 * vigor;   // curls the sting forwards and back
        m.head.rotation.x = Math.sin(this.elapsed * 21) * 0.35 * vigor;
        hive.moveBall(position);
        h.timer -= delta; if (h.timer <= 0) { hive.shedDead(); h.timer = 0.35 + this.random() * 0.4; }
        this.glow.visible = true; this.glow.position.copy(position); this.glow.scale.setScalar(0.12 + progress * 0.03);
        (this.glow.material as THREE.MeshBasicMaterial).opacity = 0.06 + progress * 0.3 + Math.sin(this.elapsed * 12) * 0.03;
        if (h.t >= total) {
          hive.endBall(0.4); this.glow.visible = false;
          h.state = 'dead'; h.t = 0; h.heading = Math.atan2(hive.outward.x, hive.outward.z); this.pose(h, false, true);
        }
        return;
      }
      case 'dead': {
        // Rolls onto its back in the hollow, head to the door, while the survivors settle; then the workers gather round and take hold.
        h.t += delta; hive.insideWorld(position); position.y += 0.03;
        m.group.rotation.set(0.1, h.heading, Math.PI * 0.95 * Math.min(1, h.t / 0.9)); this.pose(h, false, true);
        if (h.t > 4) { h.state = 'push'; h.t = 0; h.from.copy(position); hive.setPorters(position, m.group); }
        return;
      }
      case 'push': {
        // Dragged over the floor of the hollow in jerks, fifteen workers gripping its body, then at the lip heaved up: the head tips over the edge, the body pivots on it and the porters let go.
        h.t += delta / 12; const t = Math.min(1, h.t), slide = Math.min(1, t / 0.75), heave = Math.max(0, (t - 0.75) / 0.25), lift = heave * heave * (3 - 2 * heave);
        hive.lipWorld(this.tmpB).addScaledVector(hive.outward, 0.04);
        const jerk = slide + Math.sin(slide * 30) * 0.012 * (1 - slide);
        position.lerpVectors(h.from, this.tmpB, Math.max(0, jerk * jerk * (3 - 2 * jerk)));
        position.y += Math.sin(this.elapsed * 9) * 0.002 + lift * 0.05;
        position.addScaledVector(hive.outward, lift * 0.05);
        m.group.rotation.set(0.1 - lift * 1.3 + Math.sin(this.elapsed * 7) * 0.04 * (1 - lift), h.heading + Math.sin(slide * 9) * 0.12, Math.PI * 0.95 + Math.sin(this.elapsed * 5) * 0.08 + lift * 0.5); this.pose(h, false, true);
        hive.setPorters(position, m.group);
        if (t >= 1) {
          h.state = 'drop'; h.t = 0; h.catches = 0; h.velocity.copy(hive.outward).multiplyScalar(1.1); h.velocity.y = 0.5;
          h.mid.set((this.random() - 0.5) * 9, (this.random() - 0.5) * 6, (this.random() - 0.5) * 9); hive.setPorters(null);
        }
        return;
      }
      case 'drop': {
        // Tumbles about all three axes down the trunk, catching on the bark once, and bounces when it hits the ground.
        h.t += delta; h.velocity.y -= 9.8 * delta; position.addScaledVector(h.velocity, delta);
        h.velocity.x *= 1 - 0.4 * delta; h.velocity.z *= 1 - 0.4 * delta;
        m.group.rotation.x += h.mid.x * delta; m.group.rotation.y += h.mid.y * delta; m.group.rotation.z += h.mid.z * delta; this.pose(h, false, true);
        const floor = this.ground(position.x, position.z) + 0.02;
        if (position.y <= floor) {
          position.y = floor;
          if (h.catches < 2 && h.velocity.y < -1.5) { h.catches++; h.velocity.y *= -0.3; h.velocity.x *= 0.5; h.velocity.z *= 0.5; h.mid.multiplyScalar(0.5); }
          else { h.state = 'fallen'; h.timer = 180; m.group.rotation.set(0, h.heading, Math.PI * 0.93); }
        }
        return;
      }
      case 'fallen': {
        h.timer -= delta; this.pose(h, false, true);
        if (h.timer <= 0) { h.state = 'gone'; h.timer = 60; m.group.visible = false; this.raiders.delete(h); }
        return;
      }
    }
  }
  private ballActive(): boolean { return this.hornets.some(h => h.state === 'ball' || h.state === 'dead' || h.state === 'push' || h.state === 'drop'); }
  private launch(h: Hornet): void { this.hive.lipWorld(this.tmp).addScaledVector(this.hive.outward, 0.9); this.tmp.y += 0.3; this.fly(h, 'go', this.tmp.clone(), 3, 0.4); }
  private home(h: Hornet): void { this.tmp.copy(this.rim); this.tmp.y += 0.1; this.fly(h, 'return', this.tmp.clone(), 6.5, 4); }
  private beginBall(h: Hornet): void {
    this.hive.insideWorld(this.tmp); h.model.group.position.copy(this.tmp);
    h.state = 'ball'; h.t = 0; h.timer = 0; h.heading = Math.atan2(-this.hive.outward.x, -this.hive.outward.z);
    this.hive.startBall(this.tmp);
  }
}
