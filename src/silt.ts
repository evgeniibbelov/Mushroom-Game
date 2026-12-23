import * as THREE from 'three';

/**
 * Silt stirred up from a lake bed: when a crayfish flips its tail it blasts a cloud of fine mud off the bottom that billows out,
 * hangs in the water, clouds it and settles again over ten seconds or so. Drawn two ways at once: soft particles under the
 * surface for the billowing cloud itself, and `uniform` (up to eight clouds: x, z, radius, strength) that the lake's water reads
 * to turn murky brown and opaque over them, so whatever is underneath is hidden for a while.
 */
const capacity = 720, maxClouds = 8;

interface Cloud { x: number; z: number; age: number; life: number; strength: number; reach: number }

export class SiltClouds {
  readonly points: THREE.Points;
  /** For the water shader: one vec4 (x, z, radius, strength) per cloud. */
  readonly uniform = { value: Array.from({ length: maxClouds }, () => new THREE.Vector4(0, 0, 1, 0)) };
  private readonly position = new Float32Array(capacity * 3);
  private readonly velocity = new Float32Array(capacity * 3);
  private readonly size = new Float32Array(capacity);
  private readonly alpha = new Float32Array(capacity);
  private readonly tone = new Float32Array(capacity);
  private readonly age = new Float32Array(capacity).fill(1e9);
  private readonly life = new Float32Array(capacity).fill(1);
  private readonly grow = new Float32Array(capacity);
  private readonly floor = new Float32Array(capacity);
  private next = 0;
  private clouds: Cloud[] = [];
  private readonly surface: number;
  private readonly random: () => number;

  constructor(parent: THREE.Object3D, surface: number, random: () => number) {
    this.surface = surface; this.random = random;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.position, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('tone', new THREE.BufferAttribute(this.tone, 1));
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uScale: { value: 600 }, fogColor: { value: new THREE.Color() }, fogDensity: { value: 0 } },
      vertexShader: `
attribute float size; attribute float alpha; attribute float tone;
uniform float uScale;
varying float vAlpha; varying float vTone; varying float vFogDepth;
void main() {
  vec4 view = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * view;
  gl_PointSize = size * uScale / max(0.05, -view.z);
  vAlpha = alpha; vTone = tone; vFogDepth = -view.z;
}`,
      fragmentShader: `
varying float vAlpha; varying float vTone; varying float vFogDepth;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = dot(p, p);
  if (r > 1.0) discard;
  float soft = (1.0 - r) * (1.0 - r);
  vec3 mud = mix(vec3(0.42, 0.37, 0.27), vec3(0.58, 0.53, 0.40), vTone);
  gl_FragColor = vec4(mud, vAlpha * soft);
}`,
    });
    this.points = new THREE.Points(geometry, material);
    this.points.name = 'Silt'; this.points.frustumCulled = false;
    // Drawn before the lake's surface (its renderOrder is 1), so the water lies over the cloud.
    this.points.renderOrder = 0.5;
    parent.add(this.points);
  }

  /** Viewport height in pixels and the camera's vertical field of view, so the particles keep their size in metres. */
  setViewport(height: number, fov: number): void {
    (this.points.material as THREE.ShaderMaterial).uniforms.uScale.value = height / (2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2));
  }

  /** A cloud off the bed at (x, bed, z): `strength` 1 is the blast of a big crayfish's tail-flip, `heading` the way the blast throws it. */
  puff(x: number, bed: number, z: number, strength: number, heading = 0, throwing = 0): void {
    const { random } = this, count = Math.round(14 + 70 * strength), depth = this.surface - bed;
    if (depth < 0.02) return;
    for (let index = 0; index < count; index++) {
      const slot = this.next; this.next = (this.next + 1) % capacity;
      const angle = random() * Math.PI * 2, speed = (0.08 + random() * 0.35) * (0.4 + strength);
      const forward = throwing * (0.2 + random() * 0.5);
      this.position[slot * 3] = x + (random() - 0.5) * 0.06; this.position[slot * 3 + 1] = bed + 0.01 + random() * 0.03; this.position[slot * 3 + 2] = z + (random() - 0.5) * 0.06;
      this.velocity[slot * 3] = Math.cos(angle) * speed + Math.sin(heading) * forward;
      this.velocity[slot * 3 + 1] = (0.03 + random() * 0.18) * (0.5 + strength);
      this.velocity[slot * 3 + 2] = Math.sin(angle) * speed + Math.cos(heading) * forward;
      this.age[slot] = 0; this.life[slot] = (6 + random() * 6) * (0.6 + 0.6 * strength);
      this.grow[slot] = (0.12 + random() * 0.3) * (0.5 + strength);
      this.size[slot] = 0.03; this.alpha[slot] = 0; this.tone[slot] = random();
      this.floor[slot] = bed;
    }
    (this.points.geometry.getAttribute('tone') as THREE.BufferAttribute).needsUpdate = true;
    this.clouds.push({ x, z, age: 0, life: 9 + 5 * strength, strength: Math.min(1, 0.35 + 0.75 * strength), reach: 0.5 + 1.1 * strength });
    if (this.clouds.length > 24) this.clouds.shift();
  }

  get active(): boolean { return this.clouds.length > 0; }

  update(delta: number): void {
    const { position, velocity } = this;
    for (let slot = 0; slot < capacity; slot++) {
      if (this.age[slot] > this.life[slot]) { if (this.alpha[slot] !== 0) { this.alpha[slot] = 0; this.size[slot] = 0; } continue; }
      const age = this.age[slot] += delta, t = age / this.life[slot];
      // Water drags the blast to a stop quickly; then the grains sink slowly back to the bed.
      const drag = Math.exp(-delta * 2.6);
      velocity[slot * 3] *= drag; velocity[slot * 3 + 2] *= drag;
      velocity[slot * 3 + 1] = velocity[slot * 3 + 1] * drag - delta * 0.012;
      position[slot * 3] += velocity[slot * 3] * delta;
      position[slot * 3 + 1] = Math.min(this.surface - 0.015, Math.max(this.floor[slot] + 0.005, position[slot * 3 + 1] + velocity[slot * 3 + 1] * delta));
      position[slot * 3 + 2] += velocity[slot * 3 + 2] * delta;
      this.size[slot] = 0.05 + this.grow[slot] * Math.sqrt(Math.min(1, t * 3));
      this.alpha[slot] = 0.5 * Math.min(1, t * 10) * (1 - t) ** 1.6;
    }
    const geometry = this.points.geometry;
    for (const name of ['position', 'size', 'alpha']) (geometry.getAttribute(name) as THREE.BufferAttribute).needsUpdate = true;
    for (const cloud of this.clouds) cloud.age += delta;
    this.clouds = this.clouds.filter(cloud => cloud.age < cloud.life);
    // The strongest clouds go to the water shader.
    const ranked = this.clouds.map(cloud => {
      const t = cloud.age / cloud.life, rise = Math.min(1, cloud.age / 0.6);
      return { cloud, strength: cloud.strength * rise * (1 - t) ** 1.3, radius: cloud.reach * (0.35 + 0.65 * Math.sqrt(Math.min(1, cloud.age / 3))) };
    }).sort((a, b) => b.strength - a.strength);
    this.uniform.value.forEach((slot, index) => {
      const entry = ranked[index];
      if (entry) slot.set(entry.cloud.x, entry.cloud.z, entry.radius, entry.strength); else slot.set(0, 0, 1, 0);
    });
  }

  clear(): void {
    this.age.fill(1e9); this.alpha.fill(0); this.clouds = [];
    for (const slot of this.uniform.value) slot.set(0, 0, 1, 0);
  }
}
