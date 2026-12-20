/**
 * A fox or wolf hunting a hare, as a self-contained little simulation on the ground plane (x, z). The world feeds it the walker's position and a
 * `blocked` test, and reads back where each animal is and what it is doing, so it can pose the meshes.
 *
 * The story it tells, with chance in every step:
 *  approach — the hunter drifts toward the area, stopping to sniff; the hare sits tight in its form.
 *  stalk    — once the hunter scents the hare it creeps closer, belly low.
 *  chase    — the hare bolts (when it feels the danger close, or the hunter rushes it): straight dashes broken by sharp sideways jumps and now
 *             and then one long leap; the hunter turns more slowly and tires. A pounce lands only if the hare is on the ground.
 *  caught   — struggle, then the hunter carries the hare off, lays it down and eats; or
 *  escaped  — the hunter gives up, pants, and trots off empty-mouthed.
 */
export type HunterKind = 'fox' | 'wolf';
export type HuntPhase = 'approach' | 'stalk' | 'chase' | 'pounce' | 'struggle' | 'carry' | 'eat' | 'giveup' | 'leave' | 'done';
export type HunterPose = 'walk' | 'sniff' | 'alert' | 'stalk' | 'sprint' | 'pounce' | 'miss' | 'carry' | 'eat' | 'pant' | 'trot';
export type HarePose = 'frozen' | 'run' | 'leap' | 'hang' | 'dead';

export interface HuntEnv { blocked(x: number, z: number): boolean; random(): number; walker: { x: number; z: number } }
export interface Body { x: number; z: number; heading: number }
export interface Hunter extends Body { speed: number; pose: HunterPose; /** Height of a pounce above the ground (m). */ air: number; /** Pitch of the body (rad), nose down positive. */ pitch: number }
export interface Hare extends Body { speed: number; pose: HarePose; /** Height above the ground (m) and the pitch of its body (nose up positive) during a jump. */ air: number; pitch: number; /** How much of it is left while being eaten (1 = whole). */ left: number }
export type HuntEvent = 'scent' | 'bolt' | 'pounce' | 'caught' | 'miss' | 'escaped' | 'eaten';

const TAU = Math.PI * 2;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const turnToward = (from: number, to: number, max: number) => { const d = wrap(to - from); return from + Math.sign(d) * Math.min(Math.abs(d), max); };
export const hunterTraits = {
  fox: { walk: 1.25, creep: 0.8, sprint: 9.4, carry: 3.6, turn: 4.2, scent: 17, pounce: 5.2, stamina: [8, 13] },
  wolf: { walk: 1.5, creep: 1.0, sprint: 10.4, carry: 4.2, turn: 3.4, scent: 22, pounce: 6.4, stamina: [11, 17] },
} as const;

export class HareHunt {
  phase: HuntPhase = 'approach';
  readonly kind: HunterKind;
  readonly hunter: Hunter;
  readonly hare: Hare;
  /** `caught` or `escaped` once decided. */
  outcome: 'caught' | 'escaped' | undefined;
  /** What happened this step, for sounds and the like (cleared at the start of every `update`). */
  events: HuntEvent[] = [];
  /** The hare is its own master again (it got away, or it was eaten). */
  hareFree = false;
  /** The hunter has finished and may return to normal life. */
  finished = false;
  clock = 0;
  private readonly traits;
  private env!: HuntEnv;
  private timer = 0; private sniffAt: number; private sniffTimer = 0;
  private scentRange: number; private notice: number; private pounceRange: number;
  private hareBoost: number; private hunterBoost: number; private hunterStamina: number; private hareStamina: number;
  private chaseTime = 0; private reaction = 0; private pounceT = 0; private pounceAim = { x: 0, z: 0 };
  private dash = 0; private jump = { t: 0, duration: 0, height: 0, turn: 0 };
  private destination = { x: 0, z: 0 };
  private wander = 0;

  constructor(kind: HunterKind, hunter: { x: number; z: number }, hare: { x: number; z: number }, random: () => number) {
    this.kind = kind; this.traits = hunterTraits[kind];
    const toward = Math.atan2(hare.x - hunter.x, hare.z - hunter.z);
    this.hunter = { x: hunter.x, z: hunter.z, heading: toward, speed: 0, pose: 'walk', air: 0, pitch: 0 };
    this.hare = { x: hare.x, z: hare.z, heading: random() * TAU, speed: 0, pose: 'frozen', air: 0, pitch: 0, left: 1 };
    this.scentRange = this.traits.scent * (0.8 + random() * 0.4);
    this.notice = 6 + random() * 4.5; this.pounceRange = this.traits.pounce * (0.8 + random() * 0.4);
    this.hareBoost = 0.9 + random() * 0.25; this.hunterBoost = 0.92 + random() * 0.16;
    this.hunterStamina = this.traits.stamina[0] + random() * (this.traits.stamina[1] - this.traits.stamina[0]);
    this.hareStamina = 9 + random() * 8;
    this.sniffAt = 2 + random() * 3;
  }

  get gap(): number { return Math.hypot(this.hunter.x - this.hare.x, this.hunter.z - this.hare.z); }
  /** True while the hare still belongs to the hunt (the world must not move it). */
  get busy(): boolean { return !this.hareFree; }

  update(delta: number, env: HuntEnv): void {
    this.env = env; this.events = []; this.clock += delta;
    const { hunter } = this;
    switch (this.phase) {
      case 'approach': this.approach(delta); break;
      case 'stalk': this.stalk(delta); break;
      case 'chase': this.chase(delta); break;
      case 'pounce': this.pounce(delta); break;
      case 'struggle': hunter.speed = 0; hunter.pose = 'pounce'; this.timer -= delta; if (this.timer <= 0) this.pickUp(); break;
      case 'carry': this.carry(delta); break;
      case 'eat': this.eat(delta); break;
      case 'giveup': this.giveUp(delta); break;
      case 'leave': this.leave(delta); break;
    }
    // A hunter shies off if the walker comes too close, whatever it was doing (the world decides what happens to the hare).
    const near = Math.hypot(env.walker.x - hunter.x, env.walker.z - hunter.z);
    if (near < 7 && ['approach', 'stalk', 'giveup'].includes(this.phase)) { this.phase = 'leave'; this.hareFree = true; this.outcome ??= 'escaped'; }
    if (near < 9 && this.phase === 'eat') this.startCarry(true);
    if (near < 6 && this.phase === 'chase') this.releaseChase();
  }

  // --- Moving the bodies -----------------------------------------------------------------------------------------------

  private step(body: Body, speed: number, delta: number): boolean {
    const x = body.x + Math.sin(body.heading) * speed * delta, z = body.z + Math.cos(body.heading) * speed * delta;
    if (this.env.blocked(x, z)) return false;
    body.x = x; body.z = z; return true;
  }
  /** Walks toward a point, steering round anything in the way. */
  private walkTo(target: { x: number; z: number }, speed: number, turn: number, delta: number): boolean {
    const { hunter } = this, want = Math.atan2(target.x - hunter.x, target.z - hunter.z);
    for (const offset of [0, 0.6, -0.6, 1.2, -1.2, 2]) {
      const heading = turnToward(hunter.heading, want + offset, turn * delta);
      const x = hunter.x + Math.sin(heading) * Math.max(speed * 0.5, 0.6), z = hunter.z + Math.cos(heading) * Math.max(speed * 0.5, 0.6);
      if (!this.env.blocked(x, z)) { hunter.heading = heading; hunter.speed = speed; return this.step(hunter, speed, delta); }
    }
    hunter.speed = 0; return false;
  }

  // --- Before the chase ------------------------------------------------------------------------------------------------

  private approach(delta: number): void {
    const { hunter, hare } = this, random = this.env.random;
    hare.pose = 'frozen';
    if (this.sniffTimer > 0) {
      this.sniffTimer -= delta; hunter.speed = 0; hunter.pose = 'sniff';
    } else {
      this.sniffAt -= delta;
      if (this.sniffAt <= 0) { this.sniffTimer = 1 + random() * 1.8; this.sniffAt = 3 + random() * 4; }
      // Wanders in a loose weave toward the hare's side of the world.
      this.wander += delta;
      const want = Math.atan2(hare.x - hunter.x, hare.z - hunter.z) + Math.sin(this.wander * 0.7) * 0.8;
      hunter.heading = turnToward(hunter.heading, want, 1.5 * delta); hunter.pose = 'walk'; hunter.speed = this.traits.walk;
      if (!this.step(hunter, this.traits.walk, delta)) hunter.heading += 0.8;
    }
    const gap = this.gap;
    // Within range of the scent the chance of catching it climbs by the second.
    if (gap < this.scentRange && random() < delta * (0.25 + (1 - gap / this.scentRange) * 1.2)) {
      this.phase = 'stalk'; this.timer = 1.2; this.events.push('scent'); hunter.speed = 0; hunter.pose = 'alert';
    }
  }

  private stalk(delta: number): void {
    const { hunter, hare } = this, random = this.env.random;
    hare.pose = 'frozen';
    if (this.timer > 0) { this.timer -= delta; hunter.pose = 'alert'; hunter.speed = 0; hunter.heading = turnToward(hunter.heading, Math.atan2(hare.x - hunter.x, hare.z - hunter.z), 3 * delta); return; }
    const gap = this.gap;
    // Creeps in, now and then freezing mid-step; the hare may lose its nerve and bolt.
    const frozen = Math.sin(this.clock * 1.3) > 0.82;
    hunter.pose = 'stalk'; hunter.speed = frozen ? 0 : this.traits.creep;
    hunter.heading = turnToward(hunter.heading, Math.atan2(hare.x - hunter.x, hare.z - hunter.z) + Math.sin(this.clock * 2.1) * 0.15, 3 * delta);
    if (!frozen) this.step(hunter, hunter.speed, delta);
    const nerve = gap < this.notice ? 1.4 : gap < 14 ? 0.07 : 0;
    const walkerGap = Math.hypot(this.env.walker.x - hare.x, this.env.walker.z - hare.z);
    if (random() < delta * nerve || walkerGap < 5) this.startChase(false);
    else if (gap < this.pounceRange) this.startChase(true);
  }

  /** The hunter bursts out (`rush`: it chose the moment, the hare is caught flat-footed) or the hare bolts first. */
  private startChase(rush: boolean): void {
    this.phase = 'chase'; this.chaseTime = 0; this.dash = 0;
    this.reaction = rush ? 0.2 + this.env.random() * 0.25 : 0;
    this.hunter.pose = 'sprint'; this.events.push(rush ? 'pounce' : 'bolt');
    if (!rush) this.beginDash(true);
  }

  // --- The chase ---------------------------------------------------------------------------------------------------------

  /** Picks a fresh dash heading: mostly away from the hunter, never straight into something. */
  private beginDash(first: boolean): void {
    const { hare, hunter } = this, random = this.env.random;
    const away = Math.atan2(hare.x - hunter.x, hare.z - hunter.z);
    for (let attempt = 0; attempt < 10; attempt++) {
      const turn = (first ? 0.9 : 0.8 + random() * 1.1) * (random() < 0.5 ? -1 : 1);
      const heading = away + turn * (0.6 + random() * 0.5);
      if (!this.env.blocked(hare.x + Math.sin(heading) * 3, hare.z + Math.cos(heading) * 3)) { hare.heading = heading; break; }
    }
    this.dash = 0.4 + random() * 0.6;
    hare.pose = 'run';
  }
  private beginJump(long: boolean): void {
    const { hare, hunter } = this, random = this.env.random;
    const away = Math.atan2(hare.x - hunter.x, hare.z - hunter.z), side = random() < 0.5 ? -1 : 1;
    // A quick hop sideways, or a long soaring leap mostly straight on.
    const heading = long ? away + side * (0.1 + random() * 0.5) : away + side * (0.9 + random() * 0.9);
    for (const sign of [1, -1]) {
      const candidate = long ? heading : away + sign * side * Math.abs(heading - away);
      if (!this.env.blocked(hare.x + Math.sin(candidate) * (long ? 4 : 2), hare.z + Math.cos(candidate) * (long ? 4 : 2))) { hare.heading = candidate; break; }
    }
    this.jump = long ? { t: 0, duration: 0.62, height: 1.05, turn: 0 } : { t: 0, duration: 0.34, height: 0.5, turn: 0 };
    hare.pose = 'leap';
  }

  private moveHare(delta: number): void {
    const { hare } = this, random = this.env.random;
    const tired = Math.max(0.55, 1 - Math.max(0, this.chaseTime - this.hareStamina) * 0.09);
    if (hare.pose === 'leap') {
      this.jump.t += delta; const k = Math.min(1, this.jump.t / this.jump.duration);
      hare.air = Math.sin(k * Math.PI) * this.jump.height; hare.pitch = (0.5 - k) * 0.9;
      hare.speed = (this.jump.height > 0.8 ? 13.5 : 11) * this.hareBoost * tired;
      if (!this.step(hare, hare.speed, delta)) hare.heading += 1.5;
      if (k >= 1) { hare.air = 0; hare.pitch = 0; hare.pose = 'run'; this.dash = 0.35 + random() * 0.65; }
    } else {
      hare.air = 0; hare.pitch = 0; hare.speed = 10.2 * this.hareBoost * tired;
      if (!this.step(hare, hare.speed, delta)) { this.beginJump(false); return; }
      this.dash -= delta;
      // After a straight run: sometimes a long jump when the hunter is close, otherwise a sharp hop to the side.
      if (this.dash <= 0) this.beginJump(this.gap < 9 && random() < 0.3);
    }
  }

  private chase(delta: number): void {
    const { hunter, hare } = this, random = this.env.random;
    this.chaseTime += delta;
    if (this.reaction > 0) { this.reaction -= delta; hare.pose = 'frozen'; if (this.reaction <= 0) this.beginDash(true); }
    else this.moveHare(delta);
    // The hunter: head toward where the hare will be, burn out gradually.
    const lead = Math.min(0.35, this.gap / 25), aimX = hare.x + Math.sin(hare.heading) * hare.speed * lead, aimZ = hare.z + Math.cos(hare.heading) * hare.speed * lead;
    const tired = Math.max(0.5, 1 - Math.max(0, this.chaseTime - this.hunterStamina) * 0.1);
    hunter.pose = 'sprint'; hunter.speed = this.traits.sprint * this.hunterBoost * tired;
    hunter.heading = turnToward(hunter.heading, Math.atan2(aimX - hunter.x, aimZ - hunter.z), this.traits.turn * delta);
    if (!this.step(hunter, hunter.speed, delta)) hunter.heading += 0.9 * (random() < 0.5 ? 1 : -1);
    const gap = this.gap;
    if (gap < 2.4 && hunter.speed > 5 && hare.air < 0.35) {
      this.phase = 'pounce'; this.pounceT = 0; this.pounceAim = { x: hare.x + Math.sin(hare.heading) * 0.8, z: hare.z + Math.cos(hare.heading) * 0.8 };
      hunter.pose = 'pounce'; this.events.push('pounce');
    } else if (this.chaseTime > 20 || gap > 32 || (tired < 0.7 && gap > 11)) this.releaseChase();
  }

  /** A pounce: the hunter launches itself at where the hare was; the hare keeps running meanwhile. It lands only if the hare is not in the air. */
  private pounce(delta: number): void {
    const { hunter, hare } = this;
    this.pounceT += delta; const k = Math.min(1, this.pounceT / 0.42);
    if (hare.pose !== 'frozen') this.moveHare(delta);
    hunter.heading = turnToward(hunter.heading, Math.atan2(this.pounceAim.x - hunter.x, this.pounceAim.z - hunter.z), 9 * delta);
    hunter.speed = this.traits.sprint * 1.25; hunter.air = Math.sin(k * Math.PI) * 0.7; hunter.pitch = (k - 0.35) * 0.9;
    this.step(hunter, hunter.speed, delta);
    if (k >= 1) {
      hunter.air = 0; hunter.pitch = 0;
      if (this.gap < 2.8 && hare.air < 0.3 && this.env.random() < (this.kind === 'fox' ? 0.5 : 0.62)) {
        this.phase = 'struggle'; this.timer = 0.9; this.outcome = 'caught'; hare.pose = 'hang'; hare.speed = 0; hare.air = 0; hare.pitch = 0; hunter.speed = 0;
        hare.x = hunter.x + Math.sin(hunter.heading) * 0.5; hare.z = hunter.z + Math.cos(hunter.heading) * 0.5;
        this.events.push('caught');
      } else {
        // Missed: the hunter skids, the hare is away.
        this.events.push('miss'); hunter.pose = 'miss'; this.chaseTime += 2.5; this.phase = 'chase'; this.reaction = 0;
      }
    }
  }

  /** The hunter stops running: out of breath or out of hope. The hare, still bounding, soon leaves the hunt. */
  private releaseChase(): void {
    this.phase = 'giveup'; this.timer = 2.8; this.outcome = 'escaped'; this.hunter.pose = 'pant'; this.events.push('escaped');
  }
  private giveUp(delta: number): void {
    const { hunter, hare } = this;
    this.timer -= delta; hunter.speed = approach(hunter.speed, 0, 6, delta); hunter.pose = 'pant';
    // The hare keeps going a while, then settles.
    if (!this.hareFree) { if (this.gap < 28) this.moveHare(delta); else if (hare.air === 0) this.hareFree = true; }
    if (this.timer <= 0) { this.phase = 'leave'; this.hareFree = true; this.timer = 0; this.destination = this.awayFromWalker(24 + this.env.random() * 12); }
  }

  // --- After the kill ----------------------------------------------------------------------------------------------------

  private awayFromWalker(distance: number): { x: number; z: number } {
    const { hunter, env } = this, random = env.random;
    const away = Math.atan2(hunter.x - env.walker.x, hunter.z - env.walker.z);
    for (let attempt = 0; attempt < 12; attempt++) {
      const heading = away + (random() - 0.5) * 1.6, x = hunter.x + Math.sin(heading) * distance, z = hunter.z + Math.cos(heading) * distance;
      if (!env.blocked(x, z)) return { x, z };
    }
    return { x: hunter.x + Math.sin(away) * distance, z: hunter.z + Math.cos(away) * distance };
  }
  private pickUp(): void { this.startCarry(false); }
  private startCarry(hurried: boolean): void {
    this.phase = 'carry'; this.hunter.pose = 'carry'; this.hare.pose = 'dead';
    this.destination = this.awayFromWalker(hurried ? 20 + this.env.random() * 10 : 11 + this.env.random() * 9);
    this.timer = 40;
  }
  private carry(delta: number): void {
    const { hunter, hare } = this;
    this.timer -= delta; hunter.pose = 'carry'; hare.pose = 'dead';
    const arrived = Math.hypot(this.destination.x - hunter.x, this.destination.z - hunter.z) < 1.2;
    if (arrived || this.timer <= 0 || !this.walkTo(this.destination, this.traits.carry * (Math.hypot(this.env.walker.x - hunter.x, this.env.walker.z - hunter.z) < 14 ? 1.5 : 1), 3, delta) && this.timer < 35) {
      this.phase = 'eat'; this.timer = 11 + this.env.random() * 5; hunter.speed = 0; hunter.pose = 'eat';
      // The hare is laid down just ahead of the hunter's front paws.
      hare.x = hunter.x + Math.sin(hunter.heading) * 0.55; hare.z = hunter.z + Math.cos(hunter.heading) * 0.55; hare.heading = hunter.heading + 1.1;
    }
  }
  private eat(delta: number): void {
    const { hunter, hare } = this;
    this.timer -= delta; hunter.speed = 0; hunter.pose = 'eat'; hare.pose = 'dead';
    hare.left = Math.max(0.12, this.timer / 14);
    if (this.timer <= 0) { this.events.push('eaten'); this.hareFree = true; this.phase = 'leave'; this.destination = this.awayFromWalker(30); }
  }

  private leave(delta: number): void {
    const { hunter } = this;
    hunter.pose = 'trot';
    if (Math.hypot(this.destination.x - hunter.x, this.destination.z - hunter.z) < 2 || this.timer > 14) { this.phase = 'done'; this.finished = true; hunter.speed = 0; return; }
    this.timer += delta;
    if (!this.walkTo(this.destination, this.traits.walk * 2.6, 3, delta)) this.destination = this.awayFromWalker(20);
  }

  /** The place where the hunter holds the hare's scruff, relative to nothing: the world positions the mesh at the hunter's mouth itself. */
  get carrying(): boolean { return this.phase === 'struggle' || this.phase === 'carry' || (this.phase === 'leave' && this.outcome === 'caught' && !this.hareFree); }
}

function approach(current: number, target: number, rate: number, delta: number): number { return current + (target - current) * Math.min(1, rate * delta); }
