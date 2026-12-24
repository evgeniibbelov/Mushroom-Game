import * as THREE from 'three';
import { noise } from './mountain';
import { rimRise, rimWidth, type RimContext } from './world-rim';

/**
 * The country beyond the world, as far as the eye reaches. The rim (world-rim.ts) carries the ground on for 90 m, which hides the world's
 * edge from inside it; from the summit, 300 m up, the eye looks down past that rim and would meet nothing but haze below the horizon, so
 * the world read as a plate floating in fog. This backdrop fills the view out to the horizon: land that goes on from each edge in the
 * edge's own colour (woods beyond the forest, grassland beyond the savanna, sand beyond the dunes), slowly rolling into low hills and
 * fading into the same haze as the world's own fog, with a faint range of far hills standing in the haze when seen from high up.
 *
 * It is drawn in a pass of its own before the world, with its own camera (near and far planes kilometres apart), and the depth is then
 * cleared: the world draws over it wherever it has anything to show, so the backdrop only ever shows through where the world is empty.
 * It needs no detail and never touches the world's own geometry or gameplay.
 */

/** How far the land reaches from the world's middle, metres; the sky dome lies beyond it. */
const reach = 9000;
const skyRadius = 15000;
/**
 * The haze. Up to `worldReach` (the walker's far plane: nothing of the world is drawn farther) the backdrop takes exactly the world's own
 * fog, so where the two meet they match. The world's fog is steep (it thickens with the square of the distance), and carried on it would
 * swallow the land a kilometre out, leaving the world in a sea of milk; past that reach the backdrop therefore keeps the fog it had there
 * and thickens only by its own, gentler haze, reaching the sky's colour just before the land's end at the horizon.
 */
const worldReach = 700, hazeReach = 3600;

const smooth = (value: number, from: number, to: number) => { const t = Math.min(1, Math.max(0, (value - from) / (to - from))); return t * t * (3 - 2 * t); };

/** Fractal noise, 0..1. */
function fbm(x: number, z: number, octaves: number): number {
  let sum = 0, weight = 0, amplitude = 1, frequency = 1;
  for (let octave = 0; octave < octaves; octave++) { sum += amplitude * noise(x * frequency + octave * 17.3, z * frequency - octave * 9.1); weight += amplitude; amplitude *= 0.5; frequency *= 2.03; }
  return sum / weight;
}

export interface BackdropLights { sun: THREE.DirectionalLight; fog: THREE.FogExp2 }

export class WorldBackdrop {
  readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(66, 1, 4, skyRadius * 1.2);
  private readonly sky: THREE.Mesh;
  private readonly sun = new THREE.DirectionalLight('#fff2d2', 3.2);
  private readonly lights: BackdropLights;
  /** 0 on the ground, 1 high up (the world thins its fog the same way): how far the far hills show through the haze. */
  private readonly clear = { value: 0 };
  private land: THREE.Mesh | undefined;

  constructor(lights: BackdropLights, horizon: THREE.ColorRepresentation, zenith: THREE.ColorRepresentation) {
    this.lights = lights;
    this.scene.fog = lights.fog;
    this.scene.add(new THREE.HemisphereLight('#e4f2fa', '#63744a', 2.4), this.sun, this.sun.target);
    this.sky = createSky(new THREE.Color(horizon), new THREE.Color(zenith));
    this.scene.add(this.sky);
  }

  /** Builds the land round the world from the world's own edges: their ground, colour and woods. */
  build(context: RimContext, terrain: THREE.MeshStandardMaterial[]): void {
    if (this.land) return;
    const material = createLandMaterial(this.clear);
    // The world's ground is its vertex colour times a texture; the backdrop has no texture, so its colours take each texture's mean.
    const tints = { 0: averageColor(terrain[0]?.map), 1: averageColor(terrain[1]?.map), 3: averageColor(terrain[3]?.map) };
    this.land = new THREE.Mesh(createLandGeometry(context, tints), material);
    this.land.name = 'Backdrop land'; this.land.frustumCulled = false;
    this.scene.add(this.land);
  }

  /** Draws the sky and the far land with the walker's view, then clears the depth so the world draws over them. */
  render(renderer: THREE.WebGLRenderer, view: THREE.PerspectiveCamera): void {
    const camera = this.camera;
    if (camera.fov !== view.fov || camera.aspect !== view.aspect || camera.zoom !== view.zoom || camera.view?.enabled !== view.view?.enabled) {
      camera.fov = view.fov; camera.aspect = view.aspect; camera.zoom = view.zoom;
      if (view.view?.enabled) camera.setViewOffset(view.view.fullWidth, view.view.fullHeight, view.view.offsetX, view.view.offsetY, view.view.width, view.view.height); else camera.clearViewOffset();
      camera.updateProjectionMatrix();
    }
    view.getWorldPosition(camera.position); view.getWorldQuaternion(camera.quaternion); camera.updateMatrixWorld();
    this.sky.position.copy(camera.position);
    // The world's sun follows the walker; only its direction and light matter here.
    const sun = this.lights.sun;
    this.sun.color.copy(sun.color); this.sun.intensity = sun.intensity;
    this.sun.position.copy(sun.position).sub(sun.target.position); this.sun.target.position.set(0, 0, 0);
    const loft = Math.min(1, Math.max(0, (camera.position.y - 12) / 80));
    this.clear.value = loft * loft * (3 - 2 * loft);
    renderer.render(this.scene, camera);
    renderer.clearDepth();
  }
}

/** A dome round the eye: the haze's own colour at and below the horizon, a little bluer overhead. */
function createSky(horizon: THREE.Color, zenith: THREE.Color): THREE.Mesh {
  const geometry = new THREE.SphereGeometry(skyRadius, 48, 24), position = geometry.getAttribute('position'), colors = new Float32Array(position.count * 3), color = new THREE.Color();
  for (let index = 0; index < position.count; index++) {
    const up = position.getY(index) / skyRadius;
    color.copy(horizon).lerp(zenith, smooth(up, 0.03, 0.75));
    colors.set([color.r, color.g, color.b], index * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false });
  const sky = new THREE.Mesh(geometry, material);
  sky.name = 'Backdrop sky'; sky.renderOrder = -10; sky.frustumCulled = false;
  return sky;
}

/** The mean colour of a texture (white when it cannot be read), in the working colour space. */
function averageColor(map: THREE.Texture | null | undefined): THREE.Color {
  const image = map?.image as CanvasImageSource & { width?: number; height?: number } | undefined, color = new THREE.Color(1, 1, 1);
  if (!image || !image.width) return color;
  try {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 16;
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    context.drawImage(image, 0, 0, 16, 16);
    const data = context.getImageData(0, 0, 16, 16).data, sum = [0, 0, 0];
    for (let index = 0; index < data.length; index += 4) for (let channel = 0; channel < 3; channel++) sum[channel] += data[index + channel];
    const pixels = data.length / 4;
    color.setRGB(sum[0] / pixels / 255, sum[1] / pixels / 255, sum[2] / pixels / 255, map!.colorSpace === THREE.SRGBColorSpace ? THREE.SRGBColorSpace : THREE.LinearSRGBColorSpace);
  } catch { /* An unreadable image: the colours stay as painted. */ }
  return color;
}

/** The land's ground: a polar grid round the world's middle, fine near the world and coarser out to the horizon. */
export function createLandGeometry(context: RimContext, tints: Record<0 | 1 | 3, THREE.Color>): THREE.BufferGeometry {
  const { x0, x1, z0, z1 } = context.bounds, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const radii: number[] = [];
  for (let radius = 0; radius < 900; radius += 12) radii.push(radius);
  for (let radius = 900; radius < reach; radius *= 1.055) radii.push(radius);
  radii.push(reach);
  const segments = 360;
  // The world's edge, a point every few metres just inside it, each with the ground's look there.
  const step = 8, border: { x: number; z: number; color: THREE.Color; wooded: number; scatter: number; ground: number }[] = [];
  for (let x = x0 - step; x <= x1 + step; x += step) for (let z = z0 - step; z <= z1 + step; z += step) {
    if (!context.inWorld(x, z, 0) || [[step, 0], [-step, 0], [0, step], [0, -step]].every(([dx, dz]) => context.inWorld(x + dx, z + dz, 0))) continue;
    const surface = context.surface(x, z);
    border.push({ x, z, color: surface.color.clone().multiply(tints[surface.kind]), wooded: surface.wooded, scatter: surface.kind === 3 ? 0.55 : surface.wooded < 0.2 ? 0.25 : 0, ground: context.ground(x, z) });
  }
  const positions = new Float32Array(radii.length * segments * 3), colors = new Float32Array(radii.length * segments * 3), cover = new Float32Array(radii.length * segments * 3);
  const color = new THREE.Color(), lush = new THREE.Color('#93a35e'), woods = new THREE.Color('#4f6d3d'), nearest = new THREE.Color();
  for (const [ring, radius] of radii.entries()) for (let segment = 0; segment < segments; segment++) {
    const angle = segment / segments * Math.PI * 2, x = cx + Math.cos(angle) * radius, z = cz + Math.sin(angle) * radius, slot = (ring * segments + segment) * 3;
    if (context.inWorld(x, z, 12)) {
      // Under the world: never seen (the world draws over it), only kept below the world's ground.
      positions.set([x, context.ground(x, z) - 4, z], slot); colors.set([0.4, 0.45, 0.3], slot);
      continue;
    }
    const near = context.clamp(x, z), outside = Math.hypot(x - near.x, z - near.z);
    // The look of the land is the edge's, weighted by nearness (inverse-distance weighting over the whole edge): right at the edge it is the
    // nearest stretch's own, farther out it blends smoothly between the edges in view, never splitting into wedges at the world's corners.
    color.setRGB(0, 0, 0); let wooded = 0, scatter = 0, ground = 0, total = 0, closest = Infinity, nearWooded = 0, nearScatter = 0;
    for (const point of border) {
      const squared = (point.x - x) ** 2 + (point.z - z) ** 2, weight = 1 / (squared + 400) ** 1.5;
      color.r += point.color.r * weight; color.g += point.color.g * weight; color.b += point.color.b * weight;
      wooded += point.wooded * weight; scatter += point.scatter * weight; ground += point.ground * weight; total += weight;
      if (squared < closest) { closest = squared; nearest.copy(point.color); nearWooded = point.wooded; nearScatter = point.scatter; }
    }
    color.multiplyScalar(1 / total); wooded /= total; scatter /= total; ground /= total;
    const own = 1 - smooth(outside, 20, 140);
    color.lerp(nearest, own); wooded = THREE.MathUtils.lerp(wooded, nearWooded, own); scatter = THREE.MathUtils.lerp(scatter, nearScatter, own);
    // Far off the country greens and the woods gather: open land with copses, whatever the edge it grew from.
    const far = smooth(outside, 250, 2200);
    color.lerp(lush, far * 0.45);
    wooded = THREE.MathUtils.lerp(wooded, smooth(fbm(x * 0.0011 + 3, z * 0.0011 - 7, 3), 0.4, 0.6), far * 0.8);
    scatter = THREE.MathUtils.lerp(scatter, 0.35, far);
    // Seen from above, woods are their crowns' green, not the floor under them.
    color.lerp(woods, wooded * 0.75);
    // The ground: under the rim it follows the rim's own surface (so where the rim ends the backdrop goes on from it), then it settles to
    // the edge's mean level and rolls into ever larger hills; far out a broken range of hills rises out of the haze.
    let height: number;
    if (outside <= rimWidth) height = context.ground(x, z) + rimRise(x, z, outside, nearWooded) - 0.6;
    else {
      const settle = smooth(outside, rimWidth, 420);
      const rimEnd = context.ground(x, z) + rimRise(x, z, rimWidth, nearWooded) - 0.6;
      const level = ground - 9 * (1 - smooth(outside, 200, 700));
      const rolling = (fbm(x * 0.004 + 1.3, z * 0.004 - 4.2, 3) - 0.45) * (8 + outside * 0.018) * smooth(outside, 120, 600);
      height = THREE.MathUtils.lerp(rimEnd, level, settle) + rolling;
    }
    const range = smooth(radius, 3600, 6200) * (1 - smooth(radius, 7600, reach - 200));
    const ridge = Math.max(0, 1 - Math.abs(fbm(Math.cos(angle) * 7 + 2, Math.sin(angle) * 7 - 5, 4) * 2 - 1) * 1.6);
    const lift = range * (90 + 420 * smooth(fbm(Math.cos(angle) * 2.2, Math.sin(angle) * 2.2 + 4, 2), 0.35, 0.7)) * (0.35 + 0.65 * ridge);
    height += lift;
    color.offsetHSL(0, 0, (noise(x * 0.01 + 4, z * 0.01 - 2) - 0.5) * 0.06);
    positions.set([x, height, z], slot); colors.set([color.r, color.g, color.b], slot);
    cover.set([Math.min(1, wooded), Math.min(1, scatter), lift > 15 ? Math.min(1, lift / 200) : 0], slot);
  }
  const index: number[] = [];
  for (let ring = 0; ring < radii.length - 1; ring++) for (let segment = 0; segment < segments; segment++) {
    const next = (segment + 1) % segments, a = ring * segments + segment, b = ring * segments + next, c = a + segments, d = b + segments;
    index.push(a, b, c, b, d, c);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('cover', new THREE.BufferAttribute(cover, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Lambert-lit like the world (the same lights and tone mapping), with the woods and the bush drawn into the ground as dark copses and
 * dots, and a haze that is always at least the world's own fog, so the backdrop is never sharper than the world in front of it.
 */
function createLandMaterial(clear: { value: number }): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = shader => {
    shader.uniforms.uClear = clear;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 cover;\nvarying vec3 vCover;\nvarying vec2 vGround;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCover = cover;\nvGround = (modelMatrix * vec4(transformed, 1.0)).xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uClear;
varying vec3 vCover;
varying vec2 vGround;
float backdropHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float backdropNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(backdropHash(i), backdropHash(i + vec2(1.0, 0.0)), u.x), mix(backdropHash(i + vec2(0.0, 1.0)), backdropHash(i + vec2(1.0, 1.0)), u.x), u.y);
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  // Copses and single crowns fade to their mean shade with distance, where they would only shimmer.
  float depth = vFogDepth, fine = 1.0 - smoothstep(300.0, 1100.0, depth), coarse = 1.0 - smoothstep(1500.0, 5000.0, depth);
  float crowns = backdropNoise(vGround / 6.0) * 0.6 + backdropNoise(vGround / 17.0 + 7.0) * 0.4;
  float copses = backdropNoise(vGround / 70.0 - 3.0) * 0.65 + backdropNoise(vGround / 190.0 + 11.0) * 0.35;
  float crownShade = mix(0.86, mix(0.64, 1.1, smoothstep(0.3, 0.75, crowns)), fine);
  diffuseColor.rgb *= mix(1.0, crownShade, vCover.x);
  float bush = mix(0.08, smoothstep(0.74, 0.86, backdropNoise(vGround / 9.0 + 3.0)), fine) * vCover.y;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 0.66, 0.5), bush * 0.5);
  diffuseColor.rgb *= mix(1.0, 0.88 + 0.24 * copses, coarse);
}`)
      .replace('#include <fog_fragment>', `#ifdef USE_FOG
  float fogDepth = min(vFogDepth, ${worldReach.toFixed(1)}), haze = vFogDepth / ${hazeReach.toFixed(1)};
  float fogFactor = max(1.0 - exp(-fogDensity * fogDensity * fogDepth * fogDepth), 1.0 - exp(-haze * haze));
  // From high up the far range stands faintly in the haze, as real hills do on the horizon.
  fogFactor = min(fogFactor, 1.0 - uClear * vCover.z * 0.14);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
#endif`);
  };
  return material;
}
