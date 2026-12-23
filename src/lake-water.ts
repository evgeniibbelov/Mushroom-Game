import * as THREE from 'three';
import { lake, lakeLevel, shoreRadius } from './lake';
import { rippleGlsl } from './fish';

/** Uniforms the lake's water shares with the rest of the world: the clock, and the ripples its own fish stir. */
export interface LakeUniforms {
  time: { value: number }; ripples: { value: THREE.Vector4[] };
  /** Silt clouds stirred off the bed (x, z, radius, strength; up to eight): the water turns murky brown and opaque over them. */
  silt?: { value: THREE.Vector4[] };
  /** A stretch of clear shallows (x, z, radius, strength) where the bed shows through better: the crayfish cove. */
  clear?: { value: THREE.Vector4 };
}

/**
 * The lake surface: a fan of rings that follows the wobbling shoreline (and runs a little under the beach, which hides the rim).
 * A light breeze is drawn in the shader: several crossing swells, patches of finer ripple where gusts brush the water, a faint glitter,
 * and a lapping line of foam at the shore. Colour shades from clear shallows to deep green-blue by the distance from the shore.
 */
export function createLakeWater(uniforms: LakeUniforms): THREE.Mesh {
  const rings = 30, segments = 180, overshoot = 1.035;
  const positions: number[] = [], shore: number[] = [], indices: number[] = [];
  positions.push(lake.x, lakeLevel, lake.z); shore.push(1000);
  for (let ring = 1; ring <= rings; ring++) {
    const fraction = ring / rings * overshoot;
    for (let segment = 0; segment < segments; segment++) {
      const angle = segment / segments * Math.PI * 2, reach = shoreRadius(angle);
      positions.push(lake.x + Math.cos(angle) * reach * fraction, lakeLevel, lake.z + Math.sin(angle) * reach * fraction);
      shore.push(reach * (1 - fraction));
    }
  }
  for (let segment = 0; segment < segments; segment++) indices.push(0, 1 + (segment + 1) % segments, 1 + segment);
  for (let ring = 1; ring < rings; ring++) for (let segment = 0; segment < segments; segment++) {
    const a = 1 + (ring - 1) * segments + segment, b = 1 + (ring - 1) * segments + (segment + 1) % segments, c = a + segments, d = b + segments;
    indices.push(a, b, c, b, d, c);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aShore', new THREE.Float32BufferAttribute(shore, 1));
  geometry.setIndex(indices);
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(positions.length / 3 * 3).map((_, index) => index % 3 === 1 ? 1 : 0), 3));
  geometry.computeBoundingSphere();

  const material = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.1, metalness: 0.08, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  material.onBeforeCompile = shader => {
    shader.uniforms.uTime = uniforms.time; shader.uniforms.uRipples = uniforms.ripples; shader.uniforms.uDrift = { value: 0 };
    shader.uniforms.uSilt = uniforms.silt ?? { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 1, 0)) };
    shader.uniforms.uClear = uniforms.clear ?? { value: new THREE.Vector4(0, 0, 1, 0) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aShore;\nvarying float vShore;\nvarying vec3 vWaterWorld;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvShore = aShore;\nvWaterWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying float vShore;
varying vec3 vWaterWorld;
uniform float uTime;
uniform vec4 uSilt[8];
uniform vec4 uClear;
${rippleGlsl.declarations}
float lakeHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float lakeNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(lakeHash(i), lakeHash(i + vec2(1.0, 0.0)), f.x), mix(lakeHash(i + vec2(0.0, 1.0)), lakeHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
/** Slope of the water surface (d height / d x and d z): crossing swells scaled by the gusts, plus fine wind ripples in the gusty patches. */
vec2 lakeSlope(vec2 p, float gust) {
  vec2 grad = vec2(0.0);
  const int waves = 5;
  vec2 dirs[5] = vec2[5](vec2(0.80, 0.60), vec2(-0.50, 0.86), vec2(0.95, -0.31), vec2(0.31, 0.95), vec2(-0.91, -0.41));
  float lengths[5] = float[5](11.0, 6.5, 3.8, 2.3, 1.4);
  float slopes[5] = float[5](0.030, 0.026, 0.024, 0.020, 0.016);
  for (int index = 0; index < waves; index++) {
    float k = 6.2832 / lengths[index], speed = sqrt(9.81 * k) * 0.55;
    float phase = k * dot(dirs[index], p) - speed * uTime + float(index) * 1.7 + lakeNoise(p * 0.05 + float(index)) * 1.6;
    grad += dirs[index] * slopes[index] * cos(phase) * (0.45 + 0.9 * gust);
  }
  vec2 drift = vec2(0.55, 0.35) * uTime;
  float e = 0.18;
  vec2 q = p * 1.9 - drift;
  float n0 = lakeNoise(q), nx = lakeNoise(q + vec2(e, 0.0)), nz = lakeNoise(q + vec2(0.0, e));
  grad += vec2(nx - n0, nz - n0) / e * 0.045 * gust;
  vec2 r = p * 4.3 + drift * 1.6;
  float m0 = lakeNoise(r), mx = lakeNoise(r + vec2(e, 0.0)), mz = lakeNoise(r + vec2(0.0, e));
  grad += vec2(mx - m0, mz - m0) / e * 0.03 * gust * gust;
  return grad;
}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
vec2 waterPoint = vWaterWorld.xz;
float lakeGust = smoothstep(0.25, 0.8, lakeNoise(waterPoint * 0.022 + vec2(uTime * 0.018, -uTime * 0.011)) * 0.65 + lakeNoise(waterPoint * 0.07 - vec2(uTime * 0.03, 0.0)) * 0.35);
vec2 lakeGrad = lakeSlope(waterPoint, lakeGust);
${rippleGlsl.compute}
float deepness = smoothstep(1.0, 34.0, vShore);
vec3 shallowColour = vec3(0.30, 0.64, 0.62), deepColour = vec3(0.06, 0.22, 0.30);
diffuseColor.rgb = mix(shallowColour, deepColour, pow(deepness, 0.8));
float crest = clamp(length(lakeGrad) * 7.0, 0.0, 1.0);
diffuseColor.rgb += vec3(0.55, 0.65, 0.62) * crest * crest * 0.16 * (0.4 + lakeGust);
float lap = 0.5 + 0.5 * sin(uTime * 0.85 + waterPoint.x * 0.31 + waterPoint.y * 0.19 + lakeNoise(waterPoint * 0.4) * 5.0);
float foam = smoothstep(0.15 + lap * 0.9, 0.0, vShore) * smoothstep(-0.4, 0.2, vShore);
float foamBreak = lakeNoise(waterPoint * 2.6 + vec2(uTime * 0.2, 0.0));
foam *= smoothstep(0.25, 0.7, foamBreak);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.94, 0.97, 0.95), foam * 0.8);
diffuseColor.a = mix(0.62, 0.94, smoothstep(0.0, 12.0, vShore)) * smoothstep(-0.5, 0.35, vShore);
diffuseColor.a = max(diffuseColor.a, foam * 0.55 * step(-0.4, vShore));
// Clear shallows: the stony bed and whatever moves on it show through.
float clearWater = uClear.w * (1.0 - smoothstep(uClear.z * 0.65, uClear.z, distance(waterPoint, uClear.xy))) * (1.0 - smoothstep(5.0, 13.0, vShore));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.14, 0.22, 0.19), clearWater * 0.55);
diffuseColor.a *= mix(1.0, 0.32, clearWater);
// Silt stirred off the bed: brown, opaque water that hides the bottom until the mud settles.
float murk = 0.0;
for (int index = 0; index < 8; index++) {
  vec4 cloud = uSilt[index];
  if (cloud.w <= 0.0) continue;
  float edge = lakeNoise(waterPoint * 6.0 + float(index) * 3.1) * 0.35;
  murk += cloud.w * (1.0 - smoothstep(cloud.z * (0.3 + edge), cloud.z * (1.0 + edge * 0.5), distance(waterPoint, cloud.xy)));
}
murk = clamp(murk, 0.0, 1.0);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.29, 0.25, 0.16), murk * 0.85);
diffuseColor.a = mix(diffuseColor.a, 0.95, murk * 0.9);
${rippleGlsl.colour}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
normal = normalize(normal + (viewMatrix * vec4(-lakeGrad.x, 0.0, -lakeGrad.y, 0.0)).xyz * 1.1);
${rippleGlsl.normal}`);
  };
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Lake'; mesh.renderOrder = 1;
  return mesh;
}
