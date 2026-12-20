import * as THREE from 'three';
import { tumbleweed as tumbleweedGeometry } from './desert-flora';
import type { DesertSite } from './desert-flora';
import type { LabelIndex, LabelSpot, LabelText } from './labels';

/**
 * Wind and rolling tumbleweed in the desert.
 *  - `DesertWind` is a light breeze that never settles: its direction wanders slowly round the prevailing south-easterly (far enough to turn right
 *    round at times), and its strength swells and dies in gusts with calm spells between.
 *  - Each tumbleweed is a ball that the wind pushes. It lies still in a lull, starts to creep when a gust arrives, speeds up with some inertia, rolls
 *    (its turning is exactly distance / radius), skips over bumps in a strong gust, slows going uphill and runs on going down, is shoved aside by a
 *    walker, and turns back when it reaches the edge of the open sand.
 */
const TAU = Math.PI * 2;
const prevailing = Math.atan2(0.45, 0.9);

export class DesertWind {
  /** Heading the wind blows toward, in radians: the direction is (cos, sin) on (x, z), as in desert.ts. */
  angle = prevailing;
  /** 0 (calm) to 1 (strong gust). */
  strength = 0.4;
  private readonly phase: number[];
  constructor(random: () => number = Math.random) { this.phase = Array.from({ length: 8 }, () => random() * TAU); }
  update(time: number): void {
    const p = this.phase;
    // Direction: slow big swings plus faster small ones, so it sometimes blows back the way it came.
    this.angle = prevailing + 2.0 * Math.sin(time * 0.017 + p[0]) + 0.8 * Math.sin(time * 0.043 + p[1]) + 0.25 * Math.sin(time * 0.19 + p[2]);
    const swell = 0.5 + 0.3 * Math.sin(time * 0.037 + p[3]) + 0.2 * Math.sin(time * 0.11 + p[4]), gust = Math.max(0, Math.sin(time * 0.43 + p[5]) * Math.sin(time * 0.29 + p[6]));
    this.strength = THREE.MathUtils.clamp(swell + 0.35 * gust * gust + 0.06 * Math.sin(time * 1.7 + p[7]) - 0.05, 0, 1);
  }
  get x(): number { return Math.cos(this.angle); }
  get z(): number { return Math.sin(this.angle); }
}

export interface TumbleField { ground(x: number, z: number): number; open(x: number, z: number): boolean }
interface Weed { x: number; z: number; vx: number; vz: number; hop: number; vy: number; radius: number; mass: number; quaternion: THREE.Quaternion; spot: LabelSpot }

export class Tumbleweeds {
  readonly wind: DesertWind;
  readonly weeds: Weed[] = [];
  private readonly mesh: THREE.InstancedMesh;
  private readonly field: TumbleField;
  private readonly random: () => number;
  private time = 0;
  private readonly matrix = new THREE.Matrix4(); private readonly position = new THREE.Vector3(); private readonly scale = new THREE.Vector3(); private readonly axis = new THREE.Vector3(); private readonly turn = new THREE.Quaternion();
  private readonly up = new THREE.Vector3(0, 1, 0);

  constructor(parent: THREE.Object3D, sites: readonly DesertSite[], field: TumbleField, random: () => number, labels?: LabelIndex, text: LabelText = { en: 'Tumbleweed', ru: 'Перекати-поле' }) {
    this.field = field; this.random = random;
    this.wind = new DesertWind(random);
    const list = sites.filter(site => site.kind === 'tumbleweed');
    this.mesh = new THREE.InstancedMesh(tumbleweedGeometry(random), new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 1 }), Math.max(1, list.length));
    this.mesh.count = list.length; this.mesh.name = 'desert-tumbleweed'; this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
    for (const site of list) {
      const radius = 0.34 * site.scale, spot: LabelSpot = { x: site.x, y: site.y, z: site.z, kind: 'plant', reach: 6, parts: [{ y0: 0, y1: radius * 2, r: radius }], text };
      this.weeds.push({
        x: site.x, z: site.z, vx: 0, vz: 0, hop: 0, vy: 0, radius, mass: 0.75 + random() * 0.5,
        quaternion: new THREE.Quaternion().setFromEuler(new THREE.Euler(random() * TAU, random() * TAU, random() * TAU)), spot,
      });
      if (labels) labels.addMoving(this.weeds[this.weeds.length - 1].spot);
    }
    this.time = random() * 500; this.wind.update(this.time);
    this.pose();
    parent.add(this.mesh);
  }

  update(delta: number, viewer?: THREE.Vector3): void {
    delta = Math.min(delta, 0.1);
    this.time += delta; this.wind.update(this.time);
    if (delta <= 0) return;
    const { wind, field } = this, speedWanted = Math.max(0, wind.strength - 0.2) / 0.8 * 5.5;
    for (const weed of this.weeds) {
      // The wind's pull, softened by the ball's weight; in a lull friction wins and the ball stops.
      const target = speedWanted / weed.mass, pull = Math.min(1, delta * (target > 0.01 ? 0.8 : 1.8));
      weed.vx += (wind.x * target - weed.vx) * pull; weed.vz += (wind.z * target - weed.vz) * pull;
      // Slope: uphill slows it, downhill speeds it.
      const here = field.ground(weed.x, weed.z), sx = (field.ground(weed.x + 0.6, weed.z) - field.ground(weed.x - 0.6, weed.z)) / 1.2, sz = (field.ground(weed.x, weed.z + 0.6) - field.ground(weed.x, weed.z - 0.6)) / 1.2;
      weed.vx -= sx * 2.2 * delta; weed.vz -= sz * 2.2 * delta;
      // A walker close by sends it rolling away.
      if (viewer) {
        const dx = weed.x - viewer.x, dz = weed.z - viewer.z, distance = Math.hypot(dx, dz), reach = weed.radius + 0.55;
        if (distance < reach && distance > 0.01) { const push = (reach - distance) * 7 * delta; weed.vx += dx / distance * push; weed.vz += dz / distance * push; }
      }
      let speed = Math.hypot(weed.vx, weed.vz);
      if (speed > 0.02) {
        const nx = weed.x + weed.vx * delta, nz = weed.z + weed.vz * delta;
        if (field.open(nx, nz)) {
          weed.x = nx; weed.z = nz;
        } else {
          // The edge of the open sand: turn back, losing some speed (and let the wind choose again).
          const away = Math.atan2(weed.vz, weed.vx) + Math.PI + (this.random() - 0.5) * 1.2; speed *= 0.4; weed.vx = Math.cos(away) * speed; weed.vz = Math.sin(away) * speed;
        }
        // Rolling without slipping: turn about the horizontal axis at right angles to the motion by distance / radius.
        this.axis.set(weed.vz, 0, -weed.vx).normalize();
        this.turn.setFromAxisAngle(this.axis, speed * delta / weed.radius); weed.quaternion.premultiply(this.turn).normalize();
      } else { weed.vx = weed.vz = 0; }
      // Skipping: in a hard gust a fast ball bounces off bumps and comes down with a smaller hop each time.
      if (weed.hop <= 0 && weed.vy <= 0) {
        if (speed > 2 && wind.strength > 0.65 && this.random() < delta * 1.2 * (speed / 5)) weed.vy = 1.4 + this.random() * 1.8;
        else { weed.hop = 0; weed.vy = 0; }
      }
      if (weed.vy !== 0 || weed.hop > 0) {
        weed.vy -= 9.8 * delta; weed.hop += weed.vy * delta;
        if (weed.hop <= 0) { weed.hop = 0; weed.vy = weed.vy < -0.8 ? -weed.vy * 0.3 : 0; }
      }
      weed.spot.x = weed.x; weed.spot.z = weed.z; weed.spot.y = here + weed.hop;
    }
    this.pose();
  }

  private pose(): void {
    this.weeds.forEach((weed, index) => {
      const ground = this.field.ground(weed.x, weed.z);
      this.position.set(weed.x, ground + weed.radius * 0.9 + weed.hop, weed.z); this.scale.setScalar(weed.radius / 0.34);
      this.matrix.compose(this.position, weed.quaternion, this.scale); this.mesh.setMatrixAt(index, this.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
