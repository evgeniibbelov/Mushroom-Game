import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hitching, trough, well } from './oasis';
import type { OasisKind, OasisSite } from './oasis';

/** Meshes of the oasis: date palms, Euphrates poplars, oleasters, tamarisks, reeds and green grass (instanced), and the well, trough and hitching post. */
function generator(seed: number): () => number {
  let state = (seed * 2654435761) >>> 0 || 1;
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
}
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const colour = (value: THREE.ColorRepresentation, jitter: number, random: () => number) => new THREE.Color(value).offsetHSL((random() - 0.5) * jitter * 0.3, 0, (random() - 0.5) * jitter);

/** Accumulates vertex-coloured triangles; one geometry per plant, merged once. */
class Pieces {
  positions: number[] = []; colours: number[] = [];
  triangle(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, ca: THREE.Color, cb = ca, cc = ca): void {
    for (const [p, k] of [[a, ca], [b, cb], [c, cc]] as const) { this.positions.push(p.x, p.y, p.z); this.colours.push(k.r, k.g, k.b); }
  }
  /** A tube along a polyline, tapering from `r0` to `r1`, coloured per ring by `paint(t)`. */
  tube(points: THREE.Vector3[], r0: number, r1: number, sides: number, paint: (t: number) => THREE.Color): void {
    const rings: THREE.Vector3[][] = [], up = V(0, 1, 0);
    points.forEach((point, index) => {
      const t = index / (points.length - 1), next = points[Math.min(index + 1, points.length - 1)], previous = points[Math.max(index - 1, 0)], tangent = next.clone().sub(previous).normalize();
      const side = new THREE.Vector3().crossVectors(tangent, Math.abs(tangent.y) > 0.95 ? V(1, 0, 0) : up).normalize(), other = new THREE.Vector3().crossVectors(tangent, side).normalize(), radius = r0 + (r1 - r0) * t;
      rings.push(Array.from({ length: sides }, (_, step) => { const angle = step / sides * Math.PI * 2; return point.clone().addScaledVector(side, Math.cos(angle) * radius).addScaledVector(other, Math.sin(angle) * radius); }));
    });
    for (let index = 0; index < rings.length - 1; index++) {
      const lower = paint(index / (rings.length - 1)), upper = paint((index + 1) / (rings.length - 1));
      for (let step = 0; step < sides; step++) {
        const next = (step + 1) % sides, a = rings[index][step], b = rings[index][next], c = rings[index + 1][next], d = rings[index + 1][step];
        this.triangle(a, b, c, lower, lower, upper); this.triangle(a, c, d, lower, upper, upper);
      }
    }
  }
  blob(centre: THREE.Vector3, size: [number, number, number], paint: THREE.Color, detail = 1, random?: () => number): void {
    const geometry = new THREE.IcosahedronGeometry(1, detail), position = geometry.getAttribute('position');
    for (let index = 0; index < position.count; index += 3) {
      const shade = 1 + ((random?.() ?? 0.5) - 0.5) * 0.18, tone = paint.clone().multiplyScalar(shade);
      const corners = [0, 1, 2].map(step => V(position.getX(index + step) * size[0], position.getY(index + step) * size[1], position.getZ(index + step) * size[2]).add(centre));
      this.triangle(corners[0], corners[1], corners[2], tone);
    }
  }
  geometry(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3)); geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colours, 3));
    geometry.computeVertexNormals(); return geometry;
  }
}

function datePalm(random: () => number): THREE.BufferGeometry {
  const pieces = new Pieces(), height = 6.2 + random() * 1.2, bend = 0.5 + random() * 0.6, bark = new THREE.Color('#7c6648'), scar = new THREE.Color('#5d4a34'), trunk: THREE.Vector3[] = [];
  for (let index = 0; index <= 24; index++) { const t = index / 24; trunk.push(V(bend * t * t * 1.4, t * height, 0)); }
  pieces.tube(trunk, 0.26, 0.17, 7, t => (Math.round(t * 24) % 2 === 0 ? bark : scar).clone().offsetHSL(0, 0, (random() - 0.5) * 0.03));
  const top = trunk[trunk.length - 1].clone();
  // The crown: a spiral of arching fronds, the young ones upright in the middle, the old ones drooping.
  const fronds = 20;
  for (let index = 0; index < fronds; index++) {
    const turn = index * 2.399963 + random() * 0.2, tilt = 1.15 - (index / fronds) * 1.75, length = 3.0 + random() * 0.7 + (1 - Math.abs(tilt) / 1.2) * 0.4;
    const flat = V(Math.cos(turn), 0, Math.sin(turn)), side = V(-Math.sin(turn), 0, Math.cos(turn)), steps = 12, points: THREE.Vector3[] = [];
    for (let step = 0; step <= steps; step++) { const s = step / steps; points.push(top.clone().addScaledVector(flat, Math.cos(tilt) * s * length).add(V(0, Math.sin(tilt) * s * length - s * s * length * 0.5, 0))); }
    const rib = new THREE.Color('#8b8f4c');
    for (let step = 0; step < steps; step++) { const a = points[step], b = points[step + 1], w = 0.025; pieces.triangle(a.clone().addScaledVector(side, w), a.clone().addScaledVector(side, -w), b, rib); }
    for (let step = 2; step <= steps; step++) {
      const s = step / steps, base = points[step], tangent = points[Math.min(step + 1, steps)].clone().sub(points[step - 1]).normalize(), size = Math.pow(Math.sin(Math.PI * Math.min(1, s * 0.95 + 0.04)), 0.7) * 0.95 + 0.1;
      for (const sign of [-1, 1]) {
        const direction = side.clone().multiplyScalar(sign).addScaledVector(tangent, 0.45).add(V(0, -0.55, 0)).normalize();
        const tip = base.clone().addScaledVector(direction, size), mid = base.clone().addScaledVector(tangent, 0.12);
        const green = colour(s < 0.4 ? '#5f8a3b' : '#76a043', 0.12, random);
        pieces.triangle(base, tip, mid, green, green.clone().offsetHSL(0.01, 0, 0.05), green);
      }
    }
  }
  // Dates hang in heavy clusters under the crown.
  for (let cluster = 0; cluster < 3; cluster++) {
    const turn = random() * 6.28, at = top.clone().add(V(Math.cos(turn) * 0.3, -0.35, Math.sin(turn) * 0.3));
    for (let fruit = 0; fruit < 16; fruit++) pieces.blob(at.clone().add(V((random() - 0.5) * 0.4, -random() * 0.5, (random() - 0.5) * 0.4)), [0.045, 0.06, 0.045], colour('#b5622a', 0.2, random), 0);
  }
  return pieces.geometry();
}
function poplar(random: () => number): THREE.BufferGeometry {
  const pieces = new Pieces(), bark = new THREE.Color('#7d7567'), trunk: THREE.Vector3[] = [], height = 4.2 + random() * 1.2;
  for (let index = 0; index <= 8; index++) { const t = index / 8; trunk.push(V(Math.sin(t * 3 + 1) * 0.35, t * height, Math.cos(t * 2.4) * 0.3)); }
  pieces.tube(trunk, 0.34, 0.16, 7, () => bark.clone().offsetHSL(0, 0, (random() - 0.5) * 0.05));
  const leaf = ['#7f9b62', '#93ab72', '#6f8d5a', '#a0b47e'];
  for (let limb = 0; limb < 5; limb++) {
    const start = trunk[3 + (limb % 4)], turn = limb * 1.9 + random(), reach = 1.6 + random() * 1.1, points = [0, 1, 2, 3].map(step => start.clone().add(V(Math.cos(turn) * reach * step / 3, step * 0.55 + step * step * 0.08, Math.sin(turn) * reach * step / 3)));
    pieces.tube(points, 0.13, 0.05, 5, () => bark);
    const end = points[3];
    for (let blob = 0; blob < 6; blob++) pieces.blob(end.clone().add(V((random() - 0.5) * 1.8, random() * 1.1 - 0.2, (random() - 0.5) * 1.8)), [0.55 + random() * 0.3, 0.42, 0.55 + random() * 0.3], colour(leaf[(limb + blob) % 4], 0.12, random), 1, random);
  }
  const crown = trunk[trunk.length - 1];
  for (let blob = 0; blob < 7; blob++) pieces.blob(crown.clone().add(V((random() - 0.5) * 1.6, 0.1 + random() * 1.1, (random() - 0.5) * 1.6)), [0.7, 0.5, 0.7], colour(leaf[blob % 4], 0.12, random), 1, random);
  return pieces.geometry();
}
function oleaster(random: () => number): THREE.BufferGeometry {
  const pieces = new Pieces(), bark = new THREE.Color('#6f6350'), silver = ['#a8b79a', '#95a98a', '#b9c4a6'];
  for (let stem = 0; stem < 4; stem++) {
    const turn = stem * 1.6 + random(), lean = 0.35 + random() * 0.4, height = 2.6 + random() * 1.1, points = [0, 1, 2, 3, 4].map(step => V(Math.cos(turn) * lean * step * step / 16 * 1.6, step / 4 * height, Math.sin(turn) * lean * step * step / 16 * 1.6));
    pieces.tube(points, 0.1, 0.04, 5, () => bark);
    for (let blob = 0; blob < 4; blob++) pieces.blob(points[4].clone().add(V((random() - 0.5) * 1.1, -0.5 + random() * 0.9, (random() - 0.5) * 1.1)), [0.8, 0.5, 0.8], colour(silver[(stem + blob) % 3], 0.08, random), 1, random);
  }
  return pieces.geometry();
}
function tamarisk(random: () => number): THREE.BufferGeometry {
  const pieces = new Pieces(), bark = new THREE.Color('#6b4a3a');
  for (let twig = 0; twig < 24; twig++) {
    const turn = random() * 6.28, spread = 0.25 + random() * 0.55, length = 1.3 + random() * 0.9, points = [0, 1, 2, 3, 4].map(step => { const s = step / 4; return V(Math.cos(turn) * spread * s * length, s * length * (1 - 0.3 * s) * 1.05, Math.sin(turn) * spread * s * length); });
    pieces.tube(points, 0.014, 0.006, 4, () => bark);
    for (let tuft = 0; tuft < 9; tuft++) { const at = points[1 + (tuft % 4)].clone().add(V((random() - 0.5) * 0.14, (random() - 0.5) * 0.1, (random() - 0.5) * 0.14)); const pink = random() > 0.78; pieces.blob(at, pink ? [0.045, 0.07, 0.045] : [0.07, 0.12, 0.07], colour(pink ? '#e0a4b4' : '#9ab48a', 0.1, random), 0, random); }
  }
  return pieces.geometry();
}
function reed(random: () => number): THREE.BufferGeometry {
  const pieces = new Pieces();
  for (let blade = 0; blade < 16; blade++) {
    const turn = random() * 6.28, height = 1.7 + random() * 1.0, lean = 0.1 + random() * 0.55, width = 0.022 + random() * 0.012, base = V((random() - 0.5) * 0.2, 0, (random() - 0.5) * 0.2), green = colour(random() > 0.25 ? '#7f9c4a' : '#a9a85a', 0.1, random);
    const side = V(-Math.sin(turn), 0, Math.cos(turn)), flat = V(Math.cos(turn), 0, Math.sin(turn)), points = [0, 1, 2, 3].map(step => { const s = step / 3; return base.clone().addScaledVector(flat, lean * s * s * height).add(V(0, s * height * (1 - 0.1 * s), 0)); });
    for (let step = 0; step < 3; step++) {
      const w0 = width * (1 - step / 3.4), w1 = width * (1 - (step + 1) / 3.4), a = points[step], b = points[step + 1];
      pieces.triangle(a.clone().addScaledVector(side, w0), a.clone().addScaledVector(side, -w0), b.clone().addScaledVector(side, w1), green); pieces.triangle(a.clone().addScaledVector(side, -w0), b.clone().addScaledVector(side, -w1), b.clone().addScaledVector(side, w1), green);
    }
    if (blade < 2) pieces.blob(points[3].clone().add(V(0, 0.05, 0)), [0.03, 0.17, 0.03], colour('#a89570', 0.15, random), 0, random);
  }
  return pieces.geometry();
}
function greenGrass(random: () => number): THREE.BufferGeometry {
  const pieces = new Pieces();
  for (let blade = 0; blade < 24; blade++) {
    const turn = random() * 6.28, height = 0.22 + random() * 0.3, bend = 0.05 + random() * 0.2, base = V((random() - 0.5) * 0.14, 0, (random() - 0.5) * 0.14), green = colour(random() > 0.3 ? '#6f9a3c' : '#8aa947', 0.12, random);
    const flat = V(Math.cos(turn), 0, Math.sin(turn)), side = V(-Math.sin(turn), 0, Math.cos(turn)), tip = base.clone().addScaledVector(flat, bend).add(V(0, height, 0)), mid = base.clone().addScaledVector(flat, bend * 0.25).add(V(0, height * 0.55, 0));
    pieces.triangle(base.clone().addScaledVector(side, 0.012), base.clone().addScaledVector(side, -0.012), mid.clone().addScaledVector(side, 0.008), green.clone().multiplyScalar(0.8), green.clone().multiplyScalar(0.8), green);
    pieces.triangle(base.clone().addScaledVector(side, -0.012), mid.clone().addScaledVector(side, -0.008), mid.clone().addScaledVector(side, 0.008), green.clone().multiplyScalar(0.8), green, green); pieces.triangle(mid.clone().addScaledVector(side, 0.008), mid.clone().addScaledVector(side, -0.008), tip, green);
  }
  return pieces.geometry();
}

const wood = (variation = 0.5) => new THREE.Color('#6b5338').offsetHSL(0, 0, (variation - 0.5) * 0.08);
/** The stone well, its sweep (a counterweighted pole), the trough and the hitching post, in world position. */
function structures(random: () => number): THREE.Group {
  const group = new THREE.Group(); group.name = 'oasis-structures';
  const stone = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.95 }), timber = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.9 });
  const paint = (geometry: THREE.BufferGeometry, tone: THREE.Color) => { const count = geometry.getAttribute('position').count, colours = new Float32Array(count * 3); for (let index = 0; index < count; index++) { colours[index * 3] = tone.r; colours[index * 3 + 1] = tone.g; colours[index * 3 + 2] = tone.b; } geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3)); return geometry; };
  const place = (geometry: THREE.BufferGeometry, tone: THREE.Color, at: THREE.Vector3, rotation: THREE.Euler = new THREE.Euler()) => { const mesh = geometry.clone(); paint(mesh, tone); mesh.applyMatrix4(new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromEuler(rotation), V(1, 1, 1))); return mesh.index ? mesh.toNonIndexed() : mesh; };
  const wells: THREE.BufferGeometry[] = [], woods: THREE.BufferGeometry[] = [];
  // The curb: two courses of rough blocks round a shaft a metre across.
  for (let course = 0; course < 3; course++) for (let block = 0; block < 12; block++) {
    const angle = (block + course * 0.5) / 12 * Math.PI * 2, tone = new THREE.Color('#a59d8a').offsetHSL(0, 0, (random() - 0.5) * 0.1);
    wells.push(place(new THREE.BoxGeometry(0.55, 0.3, 0.34), tone, V(Math.cos(angle) * 0.82, 0.15 + course * 0.3, Math.sin(angle) * 0.82), new THREE.Euler(0, -angle + (random() - 0.5) * 0.12, 0)));
  }
  // The sweep: an upright post with a crossbar, a long pole that swings on it, a stone counterweight and a bucket on a rope.
  woods.push(place(new THREE.BoxGeometry(0.2, 3.0, 0.2), wood(0.3), V(0, 1.5, -1.7)));
  woods.push(place(new THREE.BoxGeometry(0.16, 0.16, 1.5), wood(0.6), V(0, 2.9, -1.7), new THREE.Euler(0, Math.PI / 2, 0)));
  const pole = new THREE.CylinderGeometry(0.06, 0.1, 5.2, 6); woods.push(place(pole, wood(0.4), V(0, 3.1, -0.2), new THREE.Euler(Math.PI / 2 - 0.22, 0, 0)));
  wells.push(place(new THREE.DodecahedronGeometry(0.36, 0), new THREE.Color('#8f877a'), V(0, 3.45, -2.8)));
  woods.push(place(new THREE.CylinderGeometry(0.012, 0.012, 1.7, 4), new THREE.Color('#8a7a5a'), V(0, 2.3, 0.78)));
  woods.push(place(new THREE.CylinderGeometry(0.17, 0.13, 0.28, 10, 1), wood(0.7), V(0, 1.35, 0.78)));
  const wellMesh = new THREE.Mesh(mergeGeometries(wells)!, stone), wellWood = new THREE.Mesh(mergeGeometries(woods)!, timber);
  const dark = new THREE.Mesh(new THREE.CircleGeometry(0.58, 16).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#233a3a', roughness: 0.15, metalness: 0.2 })); dark.position.y = 0.38;
  const set = new THREE.Group(); set.add(wellMesh, wellWood, dark); [wellMesh, wellWood].forEach(mesh => { mesh.castShadow = true; mesh.receiveShadow = true; });
  set.position.set(well.x, 0, well.z); set.rotation.y = well.yaw; set.name = 'well'; group.add(set);
  // The trough: a hollowed log with the water standing in it, on two flat stones.
  const trunk = new THREE.Group(), logs: THREE.BufferGeometry[] = [];
  logs.push(place(new THREE.BoxGeometry(2.4, 0.1, 0.62), wood(0.3), V(0, 0.32, 0)), place(new THREE.BoxGeometry(2.4, 0.4, 0.09), wood(0.5), V(0, 0.5, 0.27)), place(new THREE.BoxGeometry(2.4, 0.4, 0.09), wood(0.4), V(0, 0.5, -0.27)), place(new THREE.BoxGeometry(0.09, 0.4, 0.62), wood(0.6), V(1.16, 0.5, 0)), place(new THREE.BoxGeometry(0.09, 0.4, 0.62), wood(0.7), V(-1.16, 0.5, 0)));
  logs.push(place(new THREE.BoxGeometry(0.5, 0.26, 0.7), new THREE.Color('#9b9382'), V(0.8, 0.13, 0)), place(new THREE.BoxGeometry(0.5, 0.26, 0.7), new THREE.Color('#948c7b'), V(-0.8, 0.13, 0)));
  const troughMesh = new THREE.Mesh(mergeGeometries(logs)!, timber); troughMesh.castShadow = true; troughMesh.receiveShadow = true; trunk.add(troughMesh);
  const fill = new THREE.Mesh(new THREE.PlaneGeometry(2.25, 0.46).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#4c7f80', roughness: 0.1, metalness: 0.15, transparent: true, opacity: 0.85 })); fill.position.y = 0.6; trunk.add(fill);
  trunk.position.set(trough.x, 0, trough.z); trunk.rotation.y = trough.yaw; trunk.name = 'trough'; group.add(trunk);
  // The hitching post: two stout posts and a rail.
  const rail = [place(new THREE.BoxGeometry(0.16, 1.5, 0.16), wood(0.3), V(-1.1, 0.75, 0)), place(new THREE.BoxGeometry(0.16, 1.5, 0.16), wood(0.5), V(1.1, 0.75, 0)), place(new THREE.CylinderGeometry(0.06, 0.06, 2.5, 6), wood(0.4), V(0, 1.25, 0), new THREE.Euler(0, 0, Math.PI / 2)), place(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6), wood(0.6), V(0, 0.8, 0), new THREE.Euler(0, 0, Math.PI / 2))];
  const post = new THREE.Mesh(mergeGeometries(rail)!, timber); post.castShadow = true; post.position.set(hitching.x, 0, hitching.z); post.rotation.y = hitching.yaw; post.name = 'hitching'; group.add(post);
  return group;
}

const builders: Record<OasisKind, (random: () => number) => THREE.BufferGeometry> = { palm: datePalm, poplar, oleaster, tamarisk, reed, grass: greenGrass };
/** Adds the oasis's plants and structures to `parent`; `ground` places the structures on the terrain. */
export function buildOasis(parent: THREE.Object3D, sites: OasisSite[], ground: (x: number, z: number) => number, seed = 11): THREE.Group {
  const group = new THREE.Group(); group.name = 'oasis'; const random = generator(seed);
  const matrix = new THREE.Matrix4(), rotation = new THREE.Quaternion(), tilt = new THREE.Quaternion(), position = new THREE.Vector3(), scale = new THREE.Vector3(), up = V(0, 1, 0), lean = V(1, 0, 0);
  for (const kind of Object.keys(builders) as OasisKind[]) {
    const list = sites.filter(site => site.kind === kind); if (!list.length) continue;
    const variants = kind === 'palm' || kind === 'poplar' ? 3 : 1, geometries = Array.from({ length: variants }, () => builders[kind](random));
    for (let variant = 0; variant < variants; variant++) {
      const mine = list.filter((_, index) => index % variants === variant); if (!mine.length) continue;
      const mesh = new THREE.InstancedMesh(geometries[variant], new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), mine.length);
      mine.forEach((site, index) => {
        rotation.setFromAxisAngle(up, site.yaw); tilt.setFromAxisAngle(lean, kind === 'palm' ? site.lean * 0.4 : kind === 'poplar' ? site.lean * 0.3 : 0); rotation.multiply(tilt);
        position.set(site.x, site.y - 0.05, site.z); scale.setScalar(site.scale); matrix.compose(position, rotation, scale); mesh.setMatrixAt(index, matrix);
      });
      mesh.castShadow = kind === 'palm' || kind === 'poplar' || kind === 'oleaster'; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.name = `oasis-${kind}`; group.add(mesh);
    }
  }
  const built = structures(random);
  for (const child of built.children) child.position.y = ground(child.position.x, child.position.z) - 0.04;
  group.add(built); parent.add(group);
  return group;
}
