import * as THREE from 'three';
import { lakeLevel } from './lake';
import { createFish, fishSpecies } from './fish';
import { hangingFishLength } from './fishing';
import type { Rod, Tackle } from './fishing';

interface RodModel { group: THREE.Group; segments: THREE.Group[]; tip: THREE.Object3D; crank: THREE.Group | null; flex: number }

/**
 * The two rods, drawn like the real things. Local +y runs along the rod; the underside (guides, reel) is local -z.
 * The float rod is a plain telescopic cane: cork grip, no reel, no guides, the line tied to the tip. The spinning rod has a foam-and-cork
 * grip, a chrome reel seat with a spinning reel hanging under it, and snake guides that shrink toward the tip ring.
 */
function buildRod(spinning: boolean): RodModel {
  const group = new THREE.Group(), segments: THREE.Group[] = [], tip = new THREE.Object3D();
  const cork = new THREE.MeshStandardMaterial({ color: '#a77c4a', roughness: 0.9 }), foam = new THREE.MeshStandardMaterial({ color: '#2b2a27', roughness: 0.85 });
  const blank = new THREE.MeshStandardMaterial({ color: spinning ? '#1b2733' : '#2a3326', roughness: 0.35, metalness: 0.25 });
  const chrome = new THREE.MeshStandardMaterial({ color: '#c9ccd0', metalness: 0.9, roughness: 0.25 });
  const thread = new THREE.MeshStandardMaterial({ color: '#8f1d1a', roughness: 0.6 }), gold = new THREE.MeshStandardMaterial({ color: '#b08a35', metalness: 0.7, roughness: 0.4 });
  const part = (geometry: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0): THREE.Mesh => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z); parent.add(mesh); return mesh; };
  let crank: THREE.Group | null = null;
  part(new THREE.CylinderGeometry(0.02, 0.024, 0.05, 14), foam, group, 0, -0.02, 0);
  if (spinning) {
    part(new THREE.CylinderGeometry(0.0235, 0.0215, 0.2, 14), cork, group, 0, 0.105, 0);
    part(new THREE.CylinderGeometry(0.0215, 0.019, 0.08, 14), foam, group, 0, 0.245, 0);
    part(new THREE.CylinderGeometry(0.0205, 0.0205, 0.045, 14), chrome, group, 0, 0.31, 0);
    part(new THREE.CylinderGeometry(0.0205, 0.0205, 0.035, 14), chrome, group, 0, 0.4, 0);
    part(new THREE.CylinderGeometry(0.0225, 0.0225, 0.014, 14), chrome, group, 0, 0.352, 0);
    part(new THREE.CylinderGeometry(0.019, 0.017, 0.1, 12), foam, group, 0, 0.472, 0);
    // Spinning reel: foot, body, spool with line, bail arm and a crank with a knob.
    const reel = new THREE.Group(); reel.position.set(0, 0.36, -0.03); group.add(reel);
    part(new THREE.BoxGeometry(0.014, 0.075, 0.012), chrome, reel, 0, 0, 0.018);
    part(new THREE.CylinderGeometry(0.026, 0.03, 0.05, 16), new THREE.MeshStandardMaterial({ color: '#2f3d4a', metalness: 0.6, roughness: 0.4 }), reel, 0, 0, -0.012);
    part(new THREE.CylinderGeometry(0.036, 0.036, 0.022, 20), new THREE.MeshStandardMaterial({ color: '#d7d9db', metalness: 0.8, roughness: 0.3 }), reel, 0, 0.032, -0.014);
    part(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 20), new THREE.MeshStandardMaterial({ color: '#cfd8cf', roughness: 0.9 }), reel, 0, 0.033, -0.014);
    part(new THREE.TorusGeometry(0.036, 0.0035, 6, 24, Math.PI), chrome, reel, 0, 0.056, -0.014).rotation.set(Math.PI / 2, 0, 0.4);
    part(new THREE.CylinderGeometry(0.006, 0.006, 0.05, 6), chrome, reel, 0.03, -0.01, -0.03).rotation.set(0, 0, Math.PI / 2);
    crank = new THREE.Group(); crank.position.set(0.055, -0.01, -0.03); reel.add(crank);
    part(new THREE.CylinderGeometry(0.004, 0.004, 0.06, 6), chrome, crank, 0, -0.03, 0);
    part(new THREE.SphereGeometry(0.011, 8, 6), foam, crank, 0, -0.062, 0);
    part(new THREE.CylinderGeometry(0.0125, 0.0165, 0.38, 10), blank, group, 0, 0.73, 0);
  } else {
    // A cane's grip: a long cork handle, then the blank straight out of it.
    part(new THREE.CylinderGeometry(0.0235, 0.021, 0.3, 14), cork, group, 0, 0.15, 0);
    part(new THREE.CylinderGeometry(0.0225, 0.0225, 0.012, 14), gold, group, 0, 0.306, 0);
    part(new THREE.CylinderGeometry(0.0135, 0.0165, 0.62, 10), blank, group, 0, 0.62, 0);
  }
  const bend = new THREE.Group(); bend.position.y = 0.92; group.add(bend);
  const count = spinning ? 10 : 11, step = spinning ? 0.095 : 0.1, base = spinning ? 0.0125 : 0.0135;
  let parent: THREE.Object3D = bend;
  for (let index = 0; index < count; index++) {
    const segment = new THREE.Group(); segment.position.y = index === 0 ? 0 : step; parent.add(segment); segments.push(segment); parent = segment;
    const lower = base - 0.0098 * (index / count), upper = base - 0.0098 * ((index + 1) / count);
    part(new THREE.CylinderGeometry(upper, lower, step, 8), blank, segment, 0, step / 2, 0);
    if (spinning ? index === 0 || index === 4 || index === 7 : index % 3 === 0) part(new THREE.CylinderGeometry(lower + 0.0016, lower + 0.0016, 0.012, 10), gold, segment, 0, 0.01, 0);
    if (spinning && index > 0) {
      const size = 0.0115 - 0.0065 * (index / count), y = step * 0.5;
      part(new THREE.CylinderGeometry(lower * 1.15, lower * 1.15, 0.016, 8), thread, segment, 0, y, 0);
      part(new THREE.CylinderGeometry(0.0012, 0.0012, size * 0.9, 4), chrome, segment, 0, y, -lower - size * 0.45).rotation.x = Math.PI / 2;
      part(new THREE.TorusGeometry(size, 0.0013, 5, 14), chrome, segment, 0, y, -lower - size * 1.4).rotation.y = Math.PI / 2;
    }
  }
  tip.position.set(0, step, spinning ? -0.012 : 0); parent.add(tip);
  if (spinning) part(new THREE.TorusGeometry(0.0042, 0.0012, 5, 12), chrome, parent, 0, step - 0.002, -0.0095).rotation.y = Math.PI / 2;
  else part(new THREE.TorusGeometry(0.0035, 0.0009, 5, 10), chrome, parent, 0, step + 0.001, 0).rotation.y = Math.PI / 2;
  group.visible = false;
  return { group, segments, tip, crank, flex: spinning ? 1.2 : 1.7 };
}

let lureSky: THREE.Texture | null = null;
/**
 * The scene has no environment map, so bare metal would reflect nothing and look dark grey. The lure carries its own: a bright sky with a
 * sun, a pale horizon and darker water below, so the spoon flashes as it turns.
 */
function lureEnvironment(): THREE.Texture {
  if (lureSky) return lureSky;
  const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 128;
  const context = canvas.getContext('2d')!, sky = context.createLinearGradient(0, 0, 0, 128);
  sky.addColorStop(0, '#7fa6d6'); sky.addColorStop(0.2, '#b8d4f2'); sky.addColorStop(0.44, '#f6f9ff'); sky.addColorStop(0.5, '#ffffff');
  sky.addColorStop(0.52, '#5f7c7e'); sky.addColorStop(0.7, '#2a4046'); sky.addColorStop(1, '#101a1d');
  context.fillStyle = sky; context.fillRect(0, 0, 256, 128);
  // A dark ragged treeline on the far shore: the hard edge between it and the sky is what makes polished metal read as polished.
  context.fillStyle = '#1d2a1c'; context.beginPath(); context.moveTo(0, 64);
  for (let x = 0; x <= 256; x += 4) context.lineTo(x, 58 - 5 * Math.abs(Math.sin(x * 0.11)) - 4 * Math.abs(Math.sin(x * 0.037 + 1)));
  context.lineTo(256, 64); context.closePath(); context.fill();
  const sun = context.createRadialGradient(70, 30, 0, 70, 30, 26);
  sun.addColorStop(0, 'rgba(255,255,250,1)'); sun.addColorStop(0.35, 'rgba(255,252,235,0.9)'); sun.addColorStop(1, 'rgba(255,250,230,0)');
  context.fillStyle = sun; context.fillRect(0, 0, 256, 128);
  // A few soft bright clouds, so the reflection streaks as the spoon twists.
  context.fillStyle = 'rgba(255,255,255,0.85)';
  for (const [x, y, w, h] of [[150, 40, 40, 8], [200, 28, 30, 6], [20, 45, 34, 7], [110, 52, 26, 5]]) { context.beginPath(); context.ellipse(x, y, w, h, 0, 0, Math.PI * 2); context.fill(); }
  lureSky = new THREE.CanvasTexture(canvas); lureSky.mapping = THREE.EquirectangularReflectionMapping; lureSky.colorSpace = THREE.SRGBColorSpace;
  return lureSky;
}

/**
 * A spoon blade: a teardrop, widest toward the hook end, cupped across and arched along its length. Local +z is the nose (line end),
 * -z the tail; the convex back faces +y. UVs: u across the blade, v along it from nose to tail.
 */
function spoonGeometry(length: number, width: number, cup: number): THREE.BufferGeometry {
  const along = 28, across = 12, positions: number[] = [], uvs: number[] = [], indices: number[] = [];
  for (let i = 0; i <= along; i++) {
    const s = i / along, half = width / 2 * Math.pow(Math.sin(Math.PI * Math.pow(s, 1.3)), 0.55), z = length / 2 - s * length;
    const arch = cup * 0.6 * Math.sin(Math.PI * s);
    for (let j = 0; j <= across; j++) {
      const v = j / across * 2 - 1;
      positions.push(v * half, arch + cup * (1 - v * v) * Math.sqrt(Math.sin(Math.PI * s)), z); uvs.push(j / across, 1 - s);
    }
  }
  for (let i = 0; i < along; i++) for (let j = 0; j < across; j++) {
    const a = i * (across + 1) + j, b = a + across + 1;
    indices.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  return geometry;
}

/** The paint on the spoon's back: polished nickel with a red stripe down the middle and a fine hammered pattern (color map, then roughness/metal map). */
function spoonPaint(): { color: THREE.Texture; surface: THREE.Texture } {
  const make = (draw: (context: CanvasRenderingContext2D) => void): THREE.Texture => {
    const canvas = document.createElement('canvas'); canvas.width = 64; canvas.height = 256; draw(canvas.getContext('2d')!);
    const texture = new THREE.CanvasTexture(canvas); texture.anisotropy = 4; return texture;
  };
  const stripe = (context: CanvasRenderingContext2D): void => { context.beginPath(); context.ellipse(32, 136, 9, 92, 0, 0, Math.PI * 2); context.fill(); };
  const color = make(context => {
    context.fillStyle = '#ffffff'; context.fillRect(0, 0, 64, 256);
    // Hammered dimples catch the light unevenly.
    for (let index = 0; index < 90; index++) { const x = (index * 37) % 64, y = (index * 71) % 256; context.fillStyle = index % 2 ? 'rgba(225,229,236,0.45)' : 'rgba(255,255,255,1)'; context.beginPath(); context.arc(x, y, 3 + index % 3, 0, Math.PI * 2); context.fill(); }
    context.fillStyle = '#e8231a'; stripe(context);
    context.fillStyle = '#ffd23a'; context.beginPath(); context.ellipse(32, 210, 4, 10, 0, 0, Math.PI * 2); context.fill();
  });
  color.colorSpace = THREE.SRGBColorSpace;
  // Green = roughness, blue = metalness: mirror nickel everywhere but the enamel stripe.
  const surface = make(context => {
    context.fillStyle = 'rgb(0,34,255)'; context.fillRect(0, 0, 64, 256);
    for (let index = 0; index < 90; index++) { const x = (index * 37) % 64, y = (index * 71) % 256; context.fillStyle = `rgb(0,${index % 2 ? 50 : 10},255)`; context.beginPath(); context.arc(x, y, 3 + index % 3, 0, Math.PI * 2); context.fill(); }
    context.fillStyle = 'rgb(0,70,20)'; stripe(context); context.beginPath(); context.ellipse(32, 210, 4, 10, 0, 0, Math.PI * 2); context.fill();
  });
  return { color, surface };
}

/**
 * A treble hook hanging from a split ring: one shank, three bends 120° apart, each ending in a needle point with a barb on its inner side.
 * Built down the -z axis from `top`; the bends curve outward and back up toward the ring.
 */
function trebleHook(material: THREE.Material, top: number): THREE.Group {
  const treble = new THREE.Group(), wire = 0.0011;
  // The bend's profile in (radius, z) from the eye down: straight shank, round bend, then the point standing parallel to the shank.
  const profile: [number, number][] = [[0, top], [0, top - 0.012], [0, top - 0.024], [0.0032, top - 0.0305], [0.0082, top - 0.031], [0.0112, top - 0.0255], [0.0112, top - 0.0185], [0.0102, top - 0.0128]];
  for (let index = 0; index < 3; index++) {
    const angle = Math.PI / 2 + index * Math.PI * 2 / 3, out = new THREE.Vector3(Math.cos(angle), Math.sin(angle), 0);
    const at = (r: number, z: number): THREE.Vector3 => out.clone().multiplyScalar(r).setZ(z);
    const curve = new THREE.CatmullRomCurve3(profile.map(([r, z]) => at(r, z)), false, 'centripetal');
    treble.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 28, wire, 6), material));
    // The needle point: a cone carrying on along the wire's last direction.
    const end = curve.getPoint(1), tangent = curve.getTangent(1).normalize(), pointLength = 0.0048;
    const point = new THREE.Mesh(new THREE.ConeGeometry(wire, pointLength, 6), material);
    point.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent); point.position.copy(end).addScaledVector(tangent, pointLength / 2); treble.add(point);
    // The barb: a sharp spur just below the tip on the inner side, raked back down toward the bend.
    const inward = out.clone().negate(), barbDirection = inward.multiplyScalar(0.62).addScaledVector(tangent, -0.78).normalize(), barbLength = 0.0034;
    const barb = new THREE.Mesh(new THREE.ConeGeometry(wire * 0.85, barbLength, 5), material);
    barb.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), barbDirection);
    barb.position.copy(end).addScaledVector(tangent, pointLength * 0.35).addScaledVector(barbDirection, barbLength / 2).addScaledVector(out, -wire * 0.5); treble.add(barb);
  }
  // The hook's eye, at right angles to the split ring it hangs from.
  const eye = new THREE.Mesh(new THREE.TorusGeometry(0.0028, wire * 0.9, 6, 14), material); eye.position.z = top + 0.0024; eye.rotation.x = Math.PI / 2; treble.add(eye);
  return treble;
}

/** The spinning lure: a bright nickel spoon with a red-enamel stripe, split rings at both ends, and a treble hook with barbed points at the tail. */
export function buildLure(): THREE.Group {
  const lure = new THREE.Group(), length = 0.09, sky = lureEnvironment(), paint = spoonPaint();
  const back = new THREE.MeshStandardMaterial({ color: '#ffffff', map: paint.color, metalness: 1, roughness: 1, metalnessMap: paint.surface, roughnessMap: paint.surface, envMap: sky, envMapIntensity: 1.6, emissive: '#2a2c30', side: THREE.FrontSide });
  const hollow = new THREE.MeshStandardMaterial({ color: '#f6f8fb', metalness: 1, roughness: 0.16, envMap: sky, envMapIntensity: 1.8, emissive: '#2a2c30', side: THREE.BackSide });
  const steel = new THREE.MeshStandardMaterial({ color: '#e4e7ea', metalness: 1, roughness: 0.18, envMap: sky, envMapIntensity: 1.4, emissive: '#1c1e20' });
  const blade = spoonGeometry(length, 0.042, 0.007);
  lure.add(new THREE.Mesh(blade, back), new THREE.Mesh(blade, hollow));
  // Split rings through holes drilled at the nose and the tail.
  const nose = new THREE.Mesh(new THREE.TorusGeometry(0.0055, 0.0012, 6, 16), steel); nose.position.set(0, 0.002, length / 2 + 0.002); nose.rotation.y = Math.PI / 2; lure.add(nose);
  const tail = new THREE.Mesh(new THREE.TorusGeometry(0.0048, 0.0012, 6, 16), steel); tail.position.set(0, 0.002, -length / 2 - 0.001); tail.rotation.y = Math.PI / 2; lure.add(tail);
  // Drawn a little larger than life, so its points and barbs still read at arm's length.
  const treble = trebleHook(steel, 0); treble.scale.setScalar(1.4); treble.position.z = -length / 2 - 0.0085 * 1.4 + 0.0016; lure.add(treble);
  lure.userData.noseOffset = length / 2 + 0.0075;
  return lure;
}

/**
 * What the walker sees while fishing: the rod held at the lower right of the view (in the foreground scene, like the basket), the bobber
 * and the line out on the water, and the landed fish flying into the boat's basket.
 */
export class FishingGear {
  readonly view = new THREE.Group();
  private readonly models: Record<Tackle, RodModel>;
  private model: RodModel;
  private readonly lure: THREE.Group;
  private readonly bobber = new THREE.Group();
  private readonly line: THREE.Line;
  /** A bright flash on the water where a cast lure lands. */
  private readonly glint: THREE.Sprite;
  private glintAge = 99;
  private lastState = '';
  private readonly linePoints = Array.from({ length: 16 }, () => new THREE.Vector3());
  private fishMesh: THREE.Object3D | null = null;
  private fishKind = '';
  private clock = 0;
  private readonly hanger = new THREE.Group();
  private lift = 0;
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly aim = new THREE.Vector3();
  private readonly hookPoint = new THREE.Vector3();
  private readonly start = new THREE.Vector3();
  private readonly mouth = new THREE.Vector3();
  private readonly rest = new THREE.Vector3();

  private readonly worldScene: THREE.Scene;
  constructor(foreground: THREE.Scene, world: THREE.Scene) {
    this.worldScene = world;
    this.models = { float: buildRod(false), spinning: buildRod(true) };
    this.view.add(this.models.float.group, this.models.spinning.group); this.model = this.models.float;
    this.view.position.set(0.36, -0.42, -0.5);
    this.view.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-0.2, 0.34, -0.92).normalize());
    this.view.visible = false; foreground.add(this.view);
    // The bobber: a red-and-white float with a thin stalk.
    // A real float: a slim balsa body with a keel, a thin antenna painted white with a red tip, and a ring where the line ties on.
    const body = new THREE.Mesh(new THREE.LatheGeometry([[0.001, -0.09], [0.006, -0.08], [0.016, -0.03], [0.02, 0.0], [0.016, 0.04], [0.006, 0.08], [0.003, 0.09]].map(([x, y]) => new THREE.Vector2(x, y)), 14), new THREE.MeshStandardMaterial({ color: '#c9a56a', roughness: 0.5 }));
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.1, 6), new THREE.MeshStandardMaterial({ color: '#f4f0e0', roughness: 0.4 })); stripe.position.y = 0.14;
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0035, 0.05, 6), new THREE.MeshStandardMaterial({ color: '#d8392b', roughness: 0.4 })); antenna.position.y = 0.215;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.0215, 0.0215, 0.012, 14), new THREE.MeshStandardMaterial({ color: '#d8392b', roughness: 0.4 })); band.position.y = 0.012;
    this.bobber.add(body, stripe, antenna, band); this.bobber.position.y = 0.0; this.bobber.visible = false; world.add(this.bobber);
    this.lure = buildLure();
    this.lure.visible = false; world.add(this.lure);
    const geometry = new THREE.BufferGeometry().setFromPoints(this.linePoints);
    this.line = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 1, toneMapped: false }));
    this.line.frustumCulled = false; this.line.visible = false; world.add(this.line);
    // The landing flash: a four-pointed sparkle with a soft halo, drawn additively over the water.
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 128;
    const context = canvas.getContext('2d')!, halo = context.createRadialGradient(64, 64, 0, 64, 64, 64);
    halo.addColorStop(0, 'rgba(255,255,255,1)'); halo.addColorStop(0.18, 'rgba(255,250,230,0.8)'); halo.addColorStop(0.5, 'rgba(255,240,200,0.18)'); halo.addColorStop(1, 'rgba(255,240,200,0)');
    context.fillStyle = halo; context.fillRect(0, 0, 128, 128);
    context.fillStyle = 'rgba(255,255,255,0.95)';
    for (const [w, h] of [[120, 5], [5, 120]]) { context.beginPath(); context.ellipse(64, 64, w / 2, h / 2, 0, 0, Math.PI * 2); context.fill(); }
    this.glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }));
    this.glint.visible = false; world.add(this.glint);
  }

  /** World position of the rod tip, given the view camera that the rod is drawn for. */
  tipWorld(camera: THREE.Camera, out = new THREE.Vector3()): THREE.Vector3 {
    this.view.updateMatrixWorld(true); this.model.tip.getWorldPosition(out);
    return camera.localToWorld(out);
  }

  /**
   * Pose everything for this frame: `camera` is the walker's camera, `basket` the boat basket's mouth, where a landed fish arcs to.
   */
  update(delta: number, rod: Rod, camera: THREE.Camera, basket: THREE.Vector3, hull?: { lineRest(tip: THREE.Vector3, end: THREE.Vector3, sag: number, out?: THREE.Vector3): THREE.Vector3 | null }): void {
    this.clock += delta;
    const active = rod.state !== 'stowed';
    this.view.visible = active;
    if (!active) { this.bobber.visible = this.lure.visible = this.line.visible = this.glint.visible = false; this.removeFish(); return; }
    const spinning = rod.tackle === 'spinning';
    // A spinner that has just landed flashes on the water so the walker can see where it fell.
    if (spinning && rod.state === 'waiting' && this.lastState === 'casting') { this.glintAge = 0; this.glint.position.set(rod.bobber.x, lakeLevel + 0.08, rod.bobber.z); }
    this.lastState = rod.state; this.glintAge += delta;
    this.glint.visible = this.glintAge < 1.8;
    if (this.glint.visible) { const k = this.glintAge / 1.8, pulse = 0.65 + 0.35 * Math.sin(this.glintAge * 22); this.glint.scale.setScalar((0.5 + 1.6 * Math.sin(Math.min(1, k * 2.2) * Math.PI / 2)) * (1 + 0.5 * (1 - k))); (this.glint.material as THREE.SpriteMaterial).opacity = (1 - k) ** 1.3 * pulse; }
    this.model = this.models[rod.tackle]; this.models.float.group.visible = !spinning; this.models.spinning.group.visible = spinning;
    // Rod pose: a swing for the cast, a tremble on a bite, a bend while reeling.
    let swing = 0, bend = 0.12, shake = 0;
    if (rod.state === 'casting') { const k = Math.min(1, rod.clock / 0.75); swing = k < 0.3 ? -0.5 * (k / 0.3) : -0.5 + 1.1 * Math.min(1, (k - 0.3) / 0.25) - (k > 0.55 ? 0.6 * (k - 0.55) / 0.45 : 0); bend = 0.12 + (k > 0.3 && k < 0.6 ? 0.5 : 0); }
    if (rod.state === 'bite') { shake = Math.sin(this.clock * 55) * (spinning ? 0.05 : 0.03); if (spinning) bend = 0.95 + Math.sin(this.clock * 40) * 0.08; }
    if (rod.state === 'reeling') { bend = 0.35 + (1 - rod.progress) * 0.5 + (rod.reelHeld ? 0.1 : 0); shake = Math.sin(this.clock * 30) * 0.02; }
    if (rod.state === 'hanging') { bend = 0.4 + Math.max(0, Math.sin(this.clock * 2.3)) * 0.15; shake = Math.sin(this.clock * 24) * 0.012; }
    if (rod.state === 'waiting') bend = spinning ? 0.2 + Math.sin(this.clock * 6) * 0.012 : 0.1 + Math.sin(this.clock * 0.8) * 0.01;
    if (this.model.crank) this.model.crank.rotation.x += delta * (rod.state === 'waiting' ? (rod.reelHeld ? 16 : 6) : rod.state === 'reeling' && rod.reelHeld ? 18 : 0);
    const segments = this.model.segments, weights = segments.map((_, index) => 0.4 + index), total = weights.reduce((sum, w) => sum + w, 0);
    segments.forEach((segment, index) => { const w = weights[index] / total; segment.rotation.set(-bend * this.model.flex * w, 0, shake * 1.5 * w); });
    this.view.position.y = -0.42 + swing * 0.08 + Math.sin(this.clock * 1.1) * 0.003;
    this.view.position.z = -0.5 - swing * 0.05;
    // With a fish on the line the rod is raised, so the catch hangs clear of the water and the boat's side.
    const raised = rod.state === 'landing' ? Math.min(1, rod.clock / 0.8) : rod.state === 'hanging' ? 1 : rod.state === 'dropping' ? 1 - Math.min(1, rod.clock / 0.6) * 0.4 : 0;
    this.lift += (raised - this.lift) * Math.min(1, delta * 6);
    this.view.quaternion.setFromUnitVectors(this.up, this.aim.set(-0.2, 0.34 + this.lift * 0.85, -0.92).normalize());
    // Bobber and line.
    const position = new THREE.Vector3(rod.bobber.x, lakeLevel, rod.bobber.z);
    const tip = this.tipWorld(camera);
    if (rod.state === 'casting') { const flight = rod.flight(); position.set(flight.x, flight.y, flight.z); }
    else if (rod.state === 'waiting') position.y = spinning ? lakeLevel - 0.04 : lakeLevel + 0.03 + Math.sin(this.clock * 2.1) * 0.012;
    else if (rod.state === 'bite') position.y = spinning ? lakeLevel - 0.2 : lakeLevel - 0.05 + Math.sin(this.clock * 40) * 0.02;
    else if (rod.state === 'reeling') {
      // The float comes in as the fish does, and jerks as it runs.
      const pull = Math.pow(THREE.MathUtils.clamp((rod.progress - 0.2) / 0.8, 0, 1), 1.1);
      position.x += (tip.x - position.x) * pull * 0.9 + Math.sin(this.clock * 9) * 0.25 * (1 - pull); position.z += (tip.z - position.z) * pull * 0.9;
      position.y = lakeLevel + 0.02;
    } else if ((rod.state === 'landing' || rod.state === 'hanging' || rod.state === 'dropping') && rod.fish) {
      const fish = rod.fish;
      if (!this.fishMesh || this.fishKind !== fish.kind) {
        this.removeFish(); const mesh = createFish(fish.kind); this.fishKind = fish.kind;
        // Size it to the catch, with the mouth on the pivot (the hook) and the body hanging below it.
        const box = new THREE.Box3().setFromObject(mesh), unit = box.getSize(new THREE.Vector3()).z / (fishSpecies[fish.kind].length * 1.3), snout = box.max.z / (fishSpecies[fish.kind].length * 1.3);
        const length = hangingFishLength(fish.cm); mesh.scale.setScalar(length / unit); mesh.position.set(0, 0, -snout * length / unit);
        this.hanger.clear(); this.hanger.add(mesh); this.hanger.rotation.order = 'YXZ'; this.worldScene.add(this.hanger); this.fishMesh = mesh;
        this.start.set(rod.bobber.x, lakeLevel, rod.bobber.z);
      }
      const hook = tip.clone(); hook.y -= 0.42 + Math.min(0.15, fish.cm / 500);
      // Thrashing comes in bursts: the fish hangs for a moment, then convulses, twisting and snapping its tail.
      const t = this.clock, burst = rod.state === 'hanging' ? 0.3 + 0.7 * Math.pow(Math.max(0, Math.sin(t * 2.3)), 2) * (0.7 + 0.3 * Math.sin(t * 0.7)) : 0.5;
      const w = t * (11 + 7 * burst), mesh = this.fishMesh!;
      const front = mesh.getObjectByName('front'), rear = mesh.getObjectByName('rear'), tail = mesh.getObjectByName('tail');
      if (front) front.rotation.y = Math.sin(w) * 0.3 * burst; if (rear) rear.rotation.y = Math.sin(w - 0.9) * 0.45 * burst; if (tail) tail.rotation.y = Math.sin(w - 1.9) * 0.55 * burst;
      mesh.rotation.z = Math.sin(w * 0.5) * 0.7 * burst;
      for (const name of ['pectoralL', 'pectoralR']) { const fin = mesh.getObjectByName(name); if (fin) fin.rotation.z = Math.sin(w * 1.3) * 0.5 * burst; }
      if (rod.state === 'landing') {
        const k = Math.min(1, rod.clock / 1.1), ease = 1 - (1 - k) * (1 - k);
        this.hanger.position.lerpVectors(this.start, hook, ease); this.hanger.position.y += Math.sin(k * Math.PI) * 0.5;
        this.hanger.rotation.set(0, Math.atan2(tip.x - this.start.x, tip.z - this.start.z), 0); this.hanger.rotateX(-Math.PI / 2 * ease);
      } else if (rod.state === 'hanging') {
        // The fish turns its flank to the walker whichever way they face (fins lie in the fish's own side plane, so a fish seen back-on has no visible tail).
        const look = camera.getWorldDirection(new THREE.Vector3()), viewYaw = Math.atan2(-look.x, -look.z);
        this.hanger.position.copy(hook); this.hanger.position.x += Math.sin(t * 7.3) * 0.05 * burst; this.hanger.position.z += Math.cos(t * 6.1) * 0.04 * burst;
        this.hanger.rotation.set(-Math.PI / 2 + Math.sin(t * 5.1) * 0.22 * burst, Math.PI / 2 + viewYaw + Math.sin(t * 1.3) * 0.5, Math.sin(t * 7.3) * 0.3 * burst + Math.sin(t * 1.9) * 0.06);
      } else {
        const k = Math.min(1, rod.clock / 0.6);
        this.hanger.position.set(hook.x + (basket.x - hook.x) * k, hook.y + (basket.y - hook.y) * k * k, hook.z + (basket.z - hook.z) * k);
        this.hanger.rotation.set(-Math.PI / 2 + k * 2.4, k * 3, k * 2);
      }
      this.mouth.copy(rod.state === 'dropping' ? hook : this.hanger.position); this.hookPoint.copy(hook);
      position.copy(this.mouth);
    }
    if (rod.state !== 'landing' && rod.state !== 'hanging' && rod.state !== 'dropping') this.removeFish();
    const carrying = rod.state === 'landing' || rod.state === 'hanging' || rod.state === 'dropping', shown = rod.state !== 'ready' && (!carrying || spinning || rod.state !== 'landing');
    // With a fish on the line the float rides the line above it and the spinner sits in its mouth.
    if (carrying && !spinning) position.lerpVectors(tip, this.mouth, 0.45);
    // Reeled in with nothing on it, the spinner hangs from the tip on a short length of line, hooks showing.
    const dangling = spinning && rod.state === 'ready';
    if (dangling) position.set(tip.x, tip.y - 0.42, tip.z);
    this.bobber.visible = shown && !spinning; this.lure.visible = (shown || dangling) && spinning; this.lure.scale.setScalar(dangling ? 1.6 : 1);
    // Hanging, the spoon twists back and forth on the line and its faces flash in turn; in the water it wobbles as it is retrieved.
    const twist = dangling ? Math.sin(this.clock * 0.9) * 1.6 : 0, wobble = rod.state === 'waiting' ? Math.sin(this.clock * 9) * 0.5 : 0;
    this.lure.position.copy(position); this.lure.rotation.set(rod.state === 'casting' ? 0.4 : carrying || dangling ? -Math.PI / 2 + (dangling ? Math.sin(this.clock * 1.6) * 0.12 : 0) : 0, Math.atan2(tip.x - position.x, tip.z - position.z) + twist, rod.state === 'bite' ? 0.6 : wobble, 'YXZ');
    // It hangs by the split ring at its nose, so the line ends at the ring rather than at the middle of the blade.
    if (dangling) this.lure.position.y -= this.lure.userData.noseOffset * this.lure.scale.y;
    this.bobber.position.copy(position);
    this.bobber.rotation.z = rod.state === 'bite' ? 0.5 : Math.sin(this.clock * 1.7) * 0.06;
    // The line: a sagging curve from the rod tip to the float (to the fish's mouth when landing).
    const end = carrying ? this.mouth : position, taut = dangling ? 0.02 : rod.state === 'reeling' ? 0.04 : rod.state === 'casting' ? 0.15 : spinning && (rod.state === 'waiting' || rod.state === 'bite') ? (rod.state === 'bite' ? 0.02 : 0.12) : 0.5;
    const sag = taut * (0.4 + Math.min(1, tip.distanceTo(end) / 12));
    // A line out on the water behind or beside the boat cannot pass through the hull: it lies over the gunwale and drops from there.
    const rest = !carrying && !dangling && rod.state !== 'casting' && hull ? hull.lineRest(tip, end, sag, this.rest) : null;
    if (rest) {
      const inboard = 4, count = this.linePoints.length, outSag = taut * (0.4 + Math.min(1, rest.distanceTo(end) / 12));
      for (let index = 0; index < count; index++) {
        if (index <= inboard) { this.linePoints[index].lerpVectors(tip, rest, index / inboard); this.linePoints[index].y -= Math.sin(index / inboard * Math.PI) * 0.02; continue; }
        const t = (index - inboard) / (count - 1 - inboard);
        this.linePoints[index].lerpVectors(rest, end, t); this.linePoints[index].y -= Math.sin(t * Math.PI) * outSag;
      }
    } else for (let index = 0; index < this.linePoints.length; index++) {
      const t = index / (this.linePoints.length - 1);
      this.linePoints[index].lerpVectors(tip, end, t); this.linePoints[index].y -= Math.sin(t * Math.PI) * sag;
    }
    this.line.geometry.setFromPoints(this.linePoints); this.line.visible = rod.state !== 'ready' || dangling;
  }

  private removeFish(): void { if (this.fishMesh) { this.hanger.removeFromParent(); this.hanger.clear(); this.fishMesh = null; this.fishKind = ''; } }
}
