import * as THREE from 'three';
import type { TreeModel } from './trees';

// Far trees as pictures of the real ones. Each tree shape is photographed once, from eight sides at four heights of view, into an
// atlas of its colour and an atlas of its surface normals; a far tree is then one quad turned to the camera, showing the photo
// taken from nearest the camera's direction (blended with its neighbours) and lit by the scene's own lights, so it keeps the
// real tree's leaves and branches instead of a cone or a ball.

/** Sides the tree is photographed from, round its trunk. */
export const impostorSides = 8;
/** Heights of view the tree is photographed from, from level to `topElevation`. */
export const impostorRows = 4;
/** The steepest view photographed: looking down from higher still shows this picture. */
export const topElevation = THREE.MathUtils.degToRad(75);
/** The picture's frame is this much bigger than the tree, so no leaf touches the next picture in the atlas. */
const margin = 1.06;

/** Where and how big the pictures are, in the model's own units. */
export interface ImpostorFrame {
  /** Middle of the model's box: the point the camera looks at and the quad turns round. */
  centre: THREE.Vector3;
  /** Farthest any part reaches from the trunk's upright axis through `centre`. */
  radius: number;
  /** Half the box's height. */
  halfHeight: number;
}

export function impostorFrame(model: TreeModel): ImpostorFrame {
  const box = new THREE.Box3();
  for (const part of model.parts) { part.geometry.computeBoundingBox(); box.union(part.geometry.boundingBox!); }
  const centre = box.getCenter(new THREE.Vector3());
  let radius = 0;
  for (const part of model.parts) {
    const position = part.geometry.getAttribute('position');
    for (let index = 0; index < position.count; index++) radius = Math.max(radius, Math.hypot(position.getX(index) - centre.x, position.getZ(index) - centre.z));
  }
  return { centre, radius, halfHeight: (box.max.y - box.min.y) / 2 };
}

/** Elevation of view row `row`, from level (0) to `topElevation`. */
export const rowElevation = (row: number) => topElevation * row / (impostorRows - 1);
/** Half the height a tree of this frame fills on screen, seen from `elevation` above level: its height foreshortened, plus its crown's depth. */
export const viewHalfHeight = (frame: ImpostorFrame, elevation: number) => frame.halfHeight * Math.cos(elevation) + frame.radius * Math.sin(elevation);

/** The direction, in the model's space, the picture in column `side` and row `row` is taken from (pointing at the camera). */
export function viewDirection(side: number, row: number): THREE.Vector3 {
  const azimuth = side / impostorSides * Math.PI * 2, elevation = rowElevation(row);
  return new THREE.Vector3(Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation), Math.cos(azimuth) * Math.cos(elevation));
}

/** Pixel size of one picture in the atlas: taller trees get more pixels, and the width follows the crown's shape. */
export function cellSize(frame: ImpostorFrame, low: boolean): { width: number; height: number } {
  const height = (frame.halfHeight > 5 ? 256 : 128) / (low ? 2 : 1);
  const width = Math.max(16, Math.ceil(height * frame.radius / frame.halfHeight / 8) * 8);
  return { width, height };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Photographing. The pictures are drawn at twice the size and averaged down, so thin twigs keep their share of each pixel.

const bakeVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  #ifdef USE_COLOR
    varying vec3 vColor;
  #endif
  void main() {
    vUv = uv;
    vNormal = normalMatrix * normal;
    #if defined( USE_COLOR_ALPHA )
      vColor = color.rgb;
    #elif defined( USE_COLOR )
      vColor = color;
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
const bakeFragment = /* glsl */ `
  uniform sampler2D map;
  uniform vec3 diffuse;
  uniform float alphaTest;
  uniform bool normals;
  varying vec2 vUv;
  varying vec3 vNormal;
  #ifdef USE_COLOR
    varying vec3 vColor;
  #endif
  void main() {
    vec4 texel = texture2D(map, vUv);
    if (texel.a < alphaTest) discard;
    if (normals) {
      // Facing the camera, as a double-sided leaf is lit from whichever side it is seen.
      vec3 n = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
      gl_FragColor = vec4(n * 0.5 + 0.5, 1.0);
      return;
    }
    vec3 colour = diffuse * texel.rgb;
    #ifdef USE_COLOR
      colour *= vColor;
    #endif
    gl_FragColor = vec4(colour, 1.0);
  }`;

const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
white.needsUpdate = true;

function bakeMaterial(source: THREE.Material, normals: boolean): THREE.ShaderMaterial {
  const standard = source as THREE.MeshStandardMaterial;
  return new THREE.ShaderMaterial({
    vertexShader: bakeVertex, fragmentShader: bakeFragment, side: THREE.DoubleSide, vertexColors: !!standard.vertexColors,
    uniforms: { map: { value: standard.map ?? white }, diffuse: { value: standard.color?.clone() ?? new THREE.Color(1, 1, 1) }, alphaTest: { value: Math.max(source.alphaTest, 0.01) }, normals: { value: normals } },
  });
}

const downsampleVertex = /* glsl */ `void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const downsampleFragment = /* glsl */ `
  uniform sampler2D source;
  void main() {
    ivec2 at = ivec2(gl_FragCoord.xy) * 2;
    gl_FragColor = 0.25 * (texelFetch(source, at, 0) + texelFetch(source, at + ivec2(1, 0), 0) + texelFetch(source, at + ivec2(0, 1), 0) + texelFetch(source, at + ivec2(1, 1), 0));
  }`;

/** The two atlases of one tree shape. */
export interface ImpostorAtlas { colour: THREE.Texture; normal: THREE.Texture; frame: ImpostorFrame; cell: { width: number; height: number } }

function atlasTarget(width: number, height: number, srgb: boolean, mipmaps: boolean): THREE.WebGLRenderTarget {
  const target = new THREE.WebGLRenderTarget(width, height, { depthBuffer: !mipmaps, generateMipmaps: mipmaps, minFilter: mipmaps ? THREE.LinearMipmapLinearFilter : THREE.NearestFilter, magFilter: mipmaps ? THREE.LinearFilter : THREE.NearestFilter });
  target.texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (mipmaps) target.texture.anisotropy = 4;
  return target;
}

/** Photographs every tree shape into its atlases with `renderer`, keeping and restoring the renderer's own state. */
function bakeAtlases(renderer: THREE.WebGLRenderer, models: TreeModel[], low: boolean): Map<TreeModel, ImpostorAtlas> {
  const atlases = new Map<TreeModel, ImpostorAtlas>();
  const previous = { target: renderer.getRenderTarget(), autoClear: renderer.autoClear, clearColor: renderer.getClearColor(new THREE.Color()), clearAlpha: renderer.getClearAlpha(), shadows: renderer.shadowMap.autoUpdate, xr: renderer.xr.enabled };
  renderer.autoClear = false; renderer.shadowMap.autoUpdate = false; renderer.xr.enabled = false;
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(), quadScene = new THREE.Scene();
  const downsample = new THREE.ShaderMaterial({ vertexShader: downsampleVertex, fragmentShader: downsampleFragment, uniforms: { source: { value: null } }, depthTest: false, depthWrite: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), downsample);
  quad.frustumCulled = false; quadScene.add(quad);
  const scratches = new Map<string, THREE.WebGLRenderTarget>();
  try {
    for (const model of models) {
      const frame = impostorFrame(model), cell = cellSize(frame, low), width = cell.width * impostorSides, height = cell.height * impostorRows;
      const key = `${width}x${height}`;
      const scratch = scratches.get(key) ?? scratches.set(key, atlasTarget(width * 2, height * 2, true, false)).get(key)!;
      const meshes = model.parts.map(part => {
        const mesh = new THREE.Mesh(part.geometry);
        mesh.frustumCulled = false;
        return { mesh, colour: bakeMaterial(part.material, false), normal: bakeMaterial(part.material, true) };
      });
      for (const { mesh } of meshes) scene.add(mesh);
      const textures: THREE.Texture[] = [];
      for (const normals of [false, true]) {
        for (const { mesh, colour, normal } of meshes) mesh.material = normals ? normal : colour;
        renderer.setRenderTarget(scratch);
        scratch.scissorTest = false; scratch.viewport.set(0, 0, width * 2, height * 2);
        renderer.setRenderTarget(scratch); renderer.clear();
        for (let row = 0; row < impostorRows; row++) for (let side = 0; side < impostorSides; side++) {
          const direction = viewDirection(side, row), halfHeight = viewHalfHeight(frame, rowElevation(row)) * margin, halfWidth = frame.radius * margin;
          const distance = frame.halfHeight * 2 + frame.radius * 2 + 1;
          camera.left = -halfWidth; camera.right = halfWidth; camera.top = halfHeight; camera.bottom = -halfHeight;
          camera.near = 0.01; camera.far = distance * 2; camera.updateProjectionMatrix();
          camera.position.copy(frame.centre).addScaledVector(direction, distance); camera.up.set(0, 1, 0); camera.lookAt(frame.centre); camera.updateMatrixWorld();
          scratch.viewport.set(side * cell.width * 2, row * cell.height * 2, cell.width * 2, cell.height * 2);
          renderer.setRenderTarget(scratch);
          renderer.render(scene, camera);
        }
        const target = atlasTarget(width, height, !normals, true);
        downsample.uniforms.source.value = scratch.texture;
        renderer.setRenderTarget(target); renderer.clear(); renderer.render(quadScene, camera);
        textures.push(target.texture);
      }
      for (const { mesh, colour, normal } of meshes) { scene.remove(mesh); colour.dispose(); normal.dispose(); }
      atlases.set(model, { colour: textures[0], normal: textures[1], frame, cell });
    }
  } finally {
    for (const scratch of scratches.values()) scratch.dispose();
    downsample.dispose(); quad.geometry.dispose();
    renderer.setRenderTarget(previous.target);
    renderer.autoClear = previous.autoClear; renderer.setClearColor(previous.clearColor, previous.clearAlpha);
    renderer.shadowMap.autoUpdate = previous.shadows; renderer.xr.enabled = previous.xr;
  }
  return atlases;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Drawing. One instanced quad per far tree, with the instance's own placement (position, turn about the trunk, size).

const impostorVertexHead = /* glsl */ `
  uniform vec3 impostorCentre;
  uniform vec3 impostorShape; // radius, half height, margin
  varying vec2 vQuad;
  varying vec4 vCells;   // side A, side B, row A, row B
  varying vec2 vBlend;   // share of side B, share of row B
  varying vec2 vStretch; // how much taller the quad is than the pictures of rows A and B
  varying vec3 vRight;
  varying vec3 vUp;
  varying vec3 vFacing;
  float viewHalf(float elevation) { return impostorShape.y * cos(elevation) + impostorShape.x * sin(elevation); }
`;
const impostorVertexBody = /* glsl */ `
  vec3 axisX = instanceMatrix[0].xyz, axisY = instanceMatrix[1].xyz, axisZ = instanceMatrix[2].xyz;
  float across = length(axisX), upright = length(axisY);
  vec3 centre = (modelMatrix * instanceMatrix * vec4(impostorCentre, 1.0)).xyz;
  vec3 toCamera = cameraPosition - centre;
  float range = max(length(toCamera), 0.001);
  vec3 facing = toCamera / range;
  // The camera's direction in the tree's own space picks the pictures.
  vec3 local = vec3(dot(facing, axisX / across), facing.y, dot(facing, axisZ / length(axisZ)));
  float azimuth = atan(local.x, local.z);
  float elevation = clamp(asin(clamp(local.y, -1.0, 1.0)), 0.0, ${topElevation.toFixed(6)});
  float side = mod(azimuth / ${(Math.PI * 2 / impostorSides).toFixed(6)} + ${impostorSides}.0, ${impostorSides}.0);
  float sideA = floor(side);
  float rowStep = ${(topElevation / (impostorRows - 1)).toFixed(6)};
  float rowA = min(floor(elevation / rowStep), ${impostorRows - 2}.0);
  vCells = vec4(sideA, mod(sideA + 1.0, ${impostorSides}.0), rowA, rowA + 1.0);
  vBlend = vec2(side - sideA, clamp(elevation / rowStep - rowA, 0.0, 1.0));
  float halfNow = viewHalf(elevation);
  vStretch = vec2(halfNow / viewHalf(rowA * rowStep), halfNow / viewHalf((rowA + 1.0) * rowStep));
  vec3 right = cross(vec3(0.0, 1.0, 0.0), facing);
  right = length(right) < 0.001 ? axisX / across : normalize(right);
  vec3 up = cross(facing, right);
  // Brought a little toward the camera (and shrunk to look the same size), so the slope behind the trunk does not cut its foot.
  float nearer = min(impostorShape.x * across, range * 0.5), shrink = (range - nearer) / range;
  vec3 world = centre + facing * nearer
    + right * position.x * impostorShape.x * impostorShape.z * across * shrink
    + up * position.y * (impostorShape.y * cos(elevation) * upright + impostorShape.x * sin(elevation) * across) * impostorShape.z * shrink;
  vQuad = position.xy * 0.5 + 0.5;
  vRight = (viewMatrix * vec4(right, 0.0)).xyz;
  vUp = (viewMatrix * vec4(up, 0.0)).xyz;
  vFacing = (viewMatrix * vec4(facing, 0.0)).xyz;
  vec4 mvPosition = viewMatrix * vec4(world, 1.0);
  gl_Position = projectionMatrix * mvPosition;
`;
const impostorFragmentHead = /* glsl */ `
  uniform sampler2D impostorColour;
  uniform sampler2D impostorNormal;
  uniform float impostorGlow;
  varying vec2 vQuad;
  varying vec4 vCells;
  varying vec2 vBlend;
  varying vec2 vStretch;
  varying vec3 vRight;
  varying vec3 vUp;
  varying vec3 vFacing;
  // One picture's pixel under this fragment, premultiplied by how much of it the tree covers; nothing outside the picture.
  vec4 impostorSample(sampler2D atlas, float side, float row, float stretch) {
    vec2 at = vec2(vQuad.x, 0.5 + (vQuad.y - 0.5) * stretch);
    if (at.y < 0.0 || at.y > 1.0) return vec4(0.0);
    return texture2D(atlas, (vec2(side, row) + at) / vec2(${impostorSides}.0, ${impostorRows}.0));
  }
  vec4 impostorBlend(sampler2D atlas) {
    vec4 rowA = mix(impostorSample(atlas, vCells.x, vCells.z, vStretch.x), impostorSample(atlas, vCells.y, vCells.z, vStretch.x), vBlend.x);
    vec4 rowB = mix(impostorSample(atlas, vCells.x, vCells.w, vStretch.y), impostorSample(atlas, vCells.y, vCells.w, vStretch.y), vBlend.x);
    return mix(rowA, rowB, vBlend.y);
  }
`;

/** A lit material drawing far trees of one shape from its atlases. */
function impostorMaterial(atlas: ImpostorAtlas): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0 });
  const uniforms = {
    impostorCentre: { value: atlas.frame.centre },
    impostorShape: { value: new THREE.Vector3(atlas.frame.radius, atlas.frame.halfHeight, margin) },
    impostorColour: { value: atlas.colour }, impostorNormal: { value: atlas.normal },
    // The real leaves are lit a little from inside too (see `trees.ts`), so shaded crowns never go black.
    impostorGlow: { value: 0.26 },
  };
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = impostorVertexHead + shader.vertexShader.replace('#include <project_vertex>', impostorVertexBody).replace('#include <worldpos_vertex>', 'vec4 worldPosition = vec4(world, 1.0);');
    shader.fragmentShader = impostorFragmentHead + shader.fragmentShader
      .replace('#include <map_fragment>', /* glsl */ `
        vec4 picture = impostorBlend(impostorColour);
        // Far off, where one pixel holds many leaves, the cover is lifted so the crown does not thin into lace.
        vec2 texels = vQuad * vec2(textureSize(impostorColour, 0)) / vec2(${impostorSides}.0, ${impostorRows}.0);
        float level = max(0.0, 0.5 * log2(max(dot(dFdx(texels), dFdx(texels)), dot(dFdy(texels), dFdy(texels)))) - 1.0);
        float cover = picture.a * (1.0 + level * 0.3);
        if (cover < 0.45) discard;
        diffuseColor.rgb *= picture.rgb / max(picture.a, 0.001);`)
      .replace('#include <alphatest_fragment>', '')
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        vec4 bent = impostorBlend(impostorNormal);
        vec3 surface = bent.rgb / max(bent.a, 0.001) * 2.0 - 1.0;
        normal = normalize(vRight * surface.x + vUp * surface.y + vFacing * max(surface.z, 0.0) + vFacing * 0.08);`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * impostorGlow;');
  };
  material.customProgramCacheKey = () => 'tree-impostor';
  return material;
}

/**
 * Far trees drawn from photographs of their real shapes. `mesh(model, capacity)` gives the instanced quads for one shape; the
 * photographs are taken over the first frames drawn, one shape a frame, with the renderer drawing them.
 */
export class TreeImpostors {
  private readonly meshes = new Map<TreeModel, THREE.InstancedMesh>();
  private readonly materials = new Map<TreeModel, THREE.MeshStandardMaterial>();
  private readonly geometry = new THREE.PlaneGeometry(2, 2);

  private readonly scene: THREE.Scene;
  private readonly low: () => boolean;

  constructor(scene: THREE.Scene, low: () => boolean = () => false) { this.scene = scene; this.low = low; }

  mesh(model: TreeModel, capacity: number): THREE.InstancedMesh {
    let mesh = this.meshes.get(model);
    if (mesh) return mesh;
    // Until the photographs exist the quads draw nothing: the material swaps in at the first frame.
    const placeholder = new THREE.MeshBasicMaterial({ visible: false });
    mesh = new THREE.InstancedMesh(this.geometry, placeholder, Math.max(1, capacity));
    mesh.count = 0; mesh.frustumCulled = false; mesh.name = `Far ${model.species}`;
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, capacity) * 3).fill(1), 3);
    this.meshes.set(model, mesh); this.scene.add(mesh);
    if (this.meshes.size === 1) this.watch();
    return mesh;
  }

  /** Shapes whose photographs are still to be taken. */
  get pending(): number { return [...this.meshes.keys()].filter(model => !this.materials.has(model)).length; }

  /**
   * An empty object drawn every frame until all the photographs are taken: before each frame it photographs one more shape, so the
   * work is spread over the first frames (behind the start screen) instead of stalling one.
   */
  private watch(): void {
    const trigger = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)), new THREE.MeshBasicMaterial());
    trigger.frustumCulled = false; trigger.name = 'Tree impostor baker';
    trigger.onBeforeRender = renderer => {
      const model = [...this.meshes.keys()].find(other => !this.materials.has(other));
      if (!model) return;
      const mesh = this.meshes.get(model)!, material = impostorMaterial(bakeAtlases(renderer, [model], this.low()).get(model)!);
      (mesh.material as THREE.Material).dispose();
      mesh.material = material; this.materials.set(model, material);
      if (this.pending === 0) queueMicrotask(() => { this.scene.remove(trigger); trigger.geometry.dispose(); (trigger.material as THREE.Material).dispose(); });
    };
    this.scene.add(trigger);
  }
}
