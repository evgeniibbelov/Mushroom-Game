import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildHornet, poseHornet, type HornetModel } from './hornet-model';

/**
 * The hornets' nest above ground: a small hill of spoil over an old burrow, with a ragged, uneven mouth on its front slope (local +z) and, behind the mouth,
 * a cavity you can look into: the grey paper envelope, open at the front, three combs of hexagonal cells with eggs, larvae and capped pupae, and the family
 * itself: the queen, workers walking the combs, feeding grubs, fanning their wings, and guards at the door. Everything inside lies above the ground,
 * so the walker sees it from outside; the interior is lit by emissive colours since no light reaches it.
 */

const TAU = Math.PI * 2;
const soil = (hex: string, roughness = 1, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color: hex, roughness, ...extra });

/** Smooth-ish noise from a few sines: cheap, deterministic and good enough for lumps. */
function lump(x: number, y: number, z: number, seed: number): number {
  return Math.sin(x * 4.1 + seed) * Math.sin(z * 3.7 - seed * 1.3) * 0.5 + Math.sin(x * 9.3 + y * 5.1 + seed * 2.1) * 0.25 + Math.sin(z * 11.7 - y * 7.3 + seed) * 0.2;
}

/** A hexagonal comb face: dark empty cells, cream larvae, capped pupae and a few eggs. */
function combTexture(random: () => number): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.Texture();   // headless (tests): nothing to draw on
  const size = 512, canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#5e5036'; g.fillRect(0, 0, size, size);
  const radius = 15, stepX = radius * Math.sqrt(3), stepY = radius * 1.5;
  for (let row = -1; row * stepY < size + radius; row++) for (let column = -1; column * stepX < size + radius; column++) {
    const cx = column * stepX + (row % 2 ? stepX / 2 : 0), cy = row * stepY;
    g.beginPath(); for (let k = 0; k < 6; k++) { const a = TAU / 6 * k + TAU / 12; g.lineTo(cx + Math.cos(a) * radius * 0.96, cy + Math.sin(a) * radius * 0.96); } g.closePath();
    const roll = random();
    g.fillStyle = '#7a6a4a'; g.fill();
    const inner = radius * 0.72;
    if (roll < 0.34) { g.fillStyle = '#ad9f7c'; g.beginPath(); g.arc(cx, cy, inner * 0.95, 0, TAU); g.fill(); g.strokeStyle = '#8f8262'; g.lineWidth = 1.5; g.beginPath(); g.arc(cx, cy, inner * 0.6, 0, TAU); g.stroke(); }   // capped pupa
    else if (roll < 0.58) { g.fillStyle = '#2a1c0e'; g.beginPath(); g.arc(cx, cy, inner, 0, TAU); g.fill(); g.fillStyle = '#d6ccac'; g.beginPath(); g.ellipse(cx + 1, cy + 1, inner * 0.62, inner * 0.78, random() * 3, 0, TAU); g.fill(); }   // larva
    else if (roll < 0.66) { g.fillStyle = '#2a1c0e'; g.beginPath(); g.arc(cx, cy, inner, 0, TAU); g.fill(); g.fillStyle = '#fff8e2'; g.fillRect(cx - 1, cy - inner * 0.55, 2.4, inner * 0.9); }   // egg
    else { g.fillStyle = '#21160a'; g.beginPath(); g.arc(cx, cy, inner, 0, TAU); g.fill(); g.fillStyle = '#3a2814'; g.beginPath(); g.arc(cx - 2, cy - 2, inner * 0.5, 0, TAU); g.fill(); }
  }
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4; return texture;
}

type Kind = 'worker' | 'queen' | 'feeder' | 'fanner' | 'guard';
interface Crawler {
  kind: Kind; model: HornetModel; /** Surface it walks on: a comb (underside) or the floor of the cavity. */ frame: THREE.Object3D; onComb: boolean; radius: number;
  u: number; w: number; heading: number; tu: number; tw: number; pause: number; seed: number; speed: number; busy: number;
}
interface Larva { mesh: THREE.Mesh; phase: number; base: THREE.Vector3 }

export interface HornetMound {
  group: THREE.Group;
  /** Where the dome meets the sky at the lower lip of the mouth (a hornet stands here), the dark just inside it, and a point out in front (all local). */
  rim: THREE.Vector3; inner: THREE.Vector3; mouth: THREE.Vector3;
  /** Advances the family; `near` is the walker's distance, past some metres nothing inside is drawn. */
  update(delta: number, near: number): void;
  dispose(): void;
}

export function buildMound(random: () => number): HornetMound {
  const group = new THREE.Group(); group.name = 'hornet mound';
  const seed = random() * 20;
  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(item: T): T => { disposables.push(item); return item; };

  // --- The hill and its ragged mouth ---
  const radius = 0.95, height = 0.66, windowAz = 0.5, windowEl = 0.88, windowHalfEl = 0.44;
  const phases = [random() * TAU, random() * TAU, random() * TAU, random() * TAU];
  const windowRadius = (angle: number) => 1 + 0.2 * Math.sin(3 * angle + phases[0]) + 0.13 * Math.sin(5 * angle + phases[1]) + 0.09 * Math.sin(9 * angle + phases[2]) + 0.06 * Math.sin(14 * angle + phases[3]);
  const insideWindow = (x: number, y: number, z: number): boolean => {
    const az = Math.atan2(x, z), el = Math.asin(THREE.MathUtils.clamp(y, -1, 1)), u = az / windowAz, v = (el - windowEl) / windowHalfEl;
    return Math.cos(az) > 0 && Math.hypot(u, v) < windowRadius(Math.atan2(v, u)) + lump(x * 3, y * 3, z * 3, seed) * 0.1;
  };
  const sphere = new THREE.SphereGeometry(1, 72, 30, 0, TAU, 0, Math.PI / 2 + 0.3).toNonIndexed();
  const source = sphere.getAttribute('position'), keep: number[] = [];
  for (let tri = 0; tri < source.count; tri += 3) {
    let cx = 0, cy = 0, cz = 0; for (let k = 0; k < 3; k++) { cx += source.getX(tri + k); cy += source.getY(tri + k); cz += source.getZ(tri + k); }
    const length = Math.hypot(cx, cy, cz) || 1;
    if (!insideWindow(cx / length, cy / length, cz / length)) keep.push(tri, tri + 1, tri + 2);
  }
  const positions: number[] = [], colors: number[] = [], color = new THREE.Color();
  for (const index of keep) {
    const x = source.getX(index), y = source.getY(index), z = source.getZ(index);
    const bump = 1 + lump(x, y, z, seed) * 0.11 + Math.sin(x * 23 + z * 19 + seed) * 0.015;
    const px = x * radius * bump, py = y * height * bump, pz = z * radius * bump;
    positions.push(px, py, pz);
    const mossy = THREE.MathUtils.clamp(0.25 + y * 0.7 + lump(x * 2, 0, z * 2, seed + 3) * 0.7, 0, 1);
    color.set('#4a3826').lerp(new THREE.Color('#4d5a2a'), mossy * 0.75).multiplyScalar(0.88 + lump(x * 5, y * 5, z * 5, seed + 7) * 0.2);
    colors.push(color.r, color.g, color.b);
  }
  const raw = new THREE.BufferGeometry();
  raw.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); raw.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const hill = track(mergeVertices(raw, 1e-4)); hill.computeVertexNormals(); raw.dispose();
  const outer = new THREE.Mesh(hill, track(soil('#ffffff', 1, { vertexColors: true }))); outer.castShadow = true; outer.receiveShadow = true; group.add(outer);
  const lining = new THREE.Mesh(hill, track(new THREE.MeshStandardMaterial({ color: '#3a2a1c', roughness: 1, side: THREE.BackSide, emissive: '#1d1208', emissiveIntensity: 0.9 }))); lining.scale.setScalar(0.985); group.add(lining);

  // The little rise the hill stands on: a wide, low, lumpy apron of earth, fuller on the side of the mouth where the spoil was thrown out.
  const apronGeometry = track(new THREE.SphereGeometry(1, 40, 14, 0, TAU, 0, Math.PI / 2 + 0.2)), apronPosition = apronGeometry.getAttribute('position'), apronColors: number[] = [];
  for (let k = 0; k < apronPosition.count; k++) {
    const x = apronPosition.getX(k), y = apronPosition.getY(k), z = apronPosition.getZ(k), forward = 1 + Math.max(0, z) * 0.12;
    const wobble = 1 + lump(x * 2, 0, z * 2, seed + 9) * 0.12 + Math.sin(Math.atan2(x, z) * 7 + seed) * 0.025;
    apronPosition.setXYZ(k, x * 1.25 * wobble * forward, y * 0.05 * wobble - 0.05, z * 1.25 * wobble * forward);
    color.set('#52472c').lerp(new THREE.Color('#62703a'), THREE.MathUtils.clamp(0.4 + lump(x * 3, 0, z * 3, seed + 2), 0, 1) * 0.7).multiplyScalar(0.85 + random() * 0.3); apronColors.push(color.r, color.g, color.b);
  }
  apronGeometry.setAttribute('color', new THREE.Float32BufferAttribute(apronColors, 3)); apronGeometry.computeVertexNormals();
  const apron = new THREE.Mesh(apronGeometry, track(soil('#ffffff', 1, { vertexColors: true }))); apron.receiveShadow = true; group.add(apron);

  // Spoil heaped along the edge of the mouth, plus loose clods, root ends and dry leaves on the slope.
  const clodGeometry = track(new THREE.IcosahedronGeometry(1, 0)), clodMaterial = track(soil('#52402c'));
  const onDome = (az: number, el: number, lift = 0): THREE.Vector3 => new THREE.Vector3(Math.sin(az) * Math.cos(el) * radius * (1 + lift), Math.sin(el) * height * (1 + lift), Math.cos(az) * Math.cos(el) * radius * (1 + lift));
  for (let k = 0; k < 24; k++) {
    const angle = (k / 24) * TAU + random() * 0.15, rho = windowRadius(angle) + 0.1 + random() * 0.14;
    const spot = onDome(Math.cos(angle) * windowAz * rho, windowEl + Math.sin(angle) * windowHalfEl * rho, 0.01);
    const clod = new THREE.Mesh(clodGeometry, clodMaterial), size = 0.01 + random() * 0.026; clod.scale.set(size * (1 + random() * 0.5), size * (0.7 + random() * 0.4), size); clod.position.copy(spot);
    clod.rotation.set(random() * 3, random() * 3, random() * 3); clod.castShadow = true; group.add(clod);
  }
  for (let k = 0; k < 16; k++) {
    const az = (random() - 0.5) * 5, el = random() * 0.5 - 0.05; if (Math.abs(az) < 0.5 && el > 0.2 && el < 1) continue;
    const clod = new THREE.Mesh(clodGeometry, clodMaterial), size = 0.02 + random() * 0.04; clod.scale.set(size, size * 0.7, size * 1.1); clod.position.copy(onDome(az, el, 0.02)); clod.rotation.set(random() * 3, random() * 3, 0); group.add(clod);
  }
  const rootMaterial = track(soil('#5a4632', 0.95)), rootGeometry = track(new THREE.CylinderGeometry(0.02, 0.035, 0.5, 6));
  for (let k = 0; k < 3; k++) {
    const root = new THREE.Mesh(rootGeometry, rootMaterial); const az = Math.PI + (random() - 0.5) * 1.6; root.position.copy(onDome(az, 0.25, 0)); root.rotation.set(0.3 + random() * 0.5, az, Math.PI / 2 - 0.2 + random() * 0.4); root.scale.y = 0.8 + random() * 0.8; group.add(root);
  }
  const leafGeometry = track(new THREE.CircleGeometry(0.04, 6)), leafMaterials = ['#8a5a22', '#6e4a1c', '#9c7a2c', '#5c3c18'].map(hex => track(soil(hex, 1, { side: THREE.DoubleSide })));
  for (let k = 0; k < 14; k++) {
    const az = (random() - 0.5) * 4, el = random() * 0.9; if (Math.abs(az) < 0.5 && el > 0.2 && el < 1) continue;
    const leaf = new THREE.Mesh(leafGeometry, leafMaterials[k % 4]); leaf.position.copy(onDome(az, el, 0.015)); leaf.lookAt(leaf.position.clone().multiplyScalar(2)); leaf.rotateZ(random() * TAU); leaf.scale.set(1, 0.6 + random() * 0.6, 1); group.add(leaf);
  }

  // --- The cavity ---
  const dark = track(new THREE.MeshStandardMaterial({ color: '#2c1f13', roughness: 1, emissive: '#2a1a0c', emissiveIntensity: 0.8 }));
  const floor = new THREE.Mesh(track(new THREE.CircleGeometry(0.82, 24)), dark); floor.rotation.x = -Math.PI / 2; floor.position.y = 0.025; group.add(floor);
  const interior = new THREE.Group(); interior.name = 'hornet nest interior'; interior.position.set(0, 0, 0.02); group.add(interior);

  // The tunnel's last stretch: a worn ramp of packed earth from the floor up to the lip of the mouth, the way the hornets walk in and out.
  const ramp = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.03, 0.56)), dark); ramp.position.set(0, 0.2, 0.59); ramp.rotation.x = -0.65; group.add(ramp);

  // The paper envelope: a shell of grey layers, banded and scalloped, with the front torn open.
  const envelopeGeometry = track(new THREE.SphereGeometry(1, 40, 24, Math.PI / 2 + 0.95, TAU - 1.9, 0.12, Math.PI * 0.82));
  const envelopePosition = envelopeGeometry.getAttribute('position'), envelopeColors: number[] = [];
  for (let k = 0; k < envelopePosition.count; k++) {
    const x = envelopePosition.getX(k), y = envelopePosition.getY(k), z = envelopePosition.getZ(k), scallop = 1 + Math.sin(y * 34 + Math.atan2(x, z) * 3) * 0.035 + lump(x * 3, y * 3, z * 3, seed + 5) * 0.06;
    envelopePosition.setXYZ(k, x * scallop * 0.34, y * scallop * 0.36 + 0.3, z * scallop * 0.34 - 0.1);
    const band = 0.5 + 0.5 * Math.sin(y * 28 + lump(x * 4, 0, z * 4, seed) * 3);
    color.set('#8d826a').lerp(new THREE.Color('#b0a384'), band).lerp(new THREE.Color('#6a6048'), Math.max(0, -y) * 0.6); envelopeColors.push(color.r, color.g, color.b);
  }
  envelopeGeometry.setAttribute('color', new THREE.Float32BufferAttribute(envelopeColors, 3)); envelopeGeometry.computeVertexNormals();
  const paper = track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide, emissive: '#2c2414', emissiveIntensity: 0.9 }));
  interior.add(new THREE.Mesh(envelopeGeometry, paper));

  // Three combs hanging from pillars, tilted toward the mouth so their cells face it.
  const texture = track(combTexture(random));
  const combFace = track(new THREE.MeshStandardMaterial({ map: texture, roughness: 0.9, emissive: '#ffffff', emissiveMap: texture, emissiveIntensity: 0.16 }));
  const combRim = track(new THREE.MeshStandardMaterial({ color: '#9a8a68', roughness: 0.95, emissive: '#2c2414', emissiveIntensity: 0.9 }));
  const pillarGeometry = track(new THREE.CylinderGeometry(0.012, 0.018, 1, 6));
  const combs: { frame: THREE.Group; radius: number }[] = [];
  const combPlan = [{ x: 0.13, y: 0.17, z: 0.27, r: 0.16, tilt: 0.5, yaw: -0.3 }, { x: -0.16, y: 0.2, z: 0.2, r: 0.14, tilt: 0.6, yaw: 0.35 }, { x: 0, y: 0.27, z: 0.04, r: 0.21, tilt: 0.45, yaw: 0.05 }];
  for (const plan of combPlan) {
    const frame = new THREE.Group(); frame.position.set(plan.x, plan.y, plan.z); frame.rotation.set(plan.tilt, plan.yaw, 0, 'YXZ');
    const disc = new THREE.Mesh(track(new THREE.CylinderGeometry(plan.r, plan.r * 0.96, 0.03, 36)), [combRim, combFace, combRim]);
    disc.scale.set(1, 1, 0.92); frame.add(disc);
    for (const [px, pz] of [[0.4, 0.2], [-0.35, -0.3], [0.05, 0.5]]) { const pillar = new THREE.Mesh(pillarGeometry, combRim); pillar.scale.y = 0.16; pillar.position.set(px * plan.r, -0.09, pz * plan.r); frame.add(pillar); }
    interior.add(frame); combs.push({ frame, radius: plan.r });
  }
  // The brood is not only on the combs: grubs with white heads poke out of a few cells and wriggle.
  const larvae: Larva[] = [];
  const larvaGeometry = track(new THREE.SphereGeometry(1, 8, 6)), larvaMaterial = track(new THREE.MeshStandardMaterial({ color: '#f2ead0', roughness: 0.6, emissive: '#6a6048', emissiveIntensity: 0.5 }));
  for (let k = 0; k < 14; k++) {
    const comb = combs[k % combs.length], angle = random() * TAU, reach = Math.sqrt(random()) * comb.radius * 0.8;
    const mesh = new THREE.Mesh(larvaGeometry, larvaMaterial); mesh.scale.set(0.009, 0.015, 0.009);
    const base = new THREE.Vector3(Math.cos(angle) * reach, 0.02, Math.sin(angle) * reach); mesh.position.copy(base); comb.frame.add(mesh); larvae.push({ mesh, phase: random() * 6, base });
  }

  // --- The family ---
  const crawlers: Crawler[] = [];
  const make = (kind: Kind, frame: THREE.Object3D, onComb: boolean, radiusOn: number, scale: number): void => {
    const model = buildHornet(true); model.group.scale.setScalar(scale); frame.add(model.group);
    const angle = random() * TAU, reach = Math.sqrt(random()) * radiusOn;
    crawlers.push({ kind, model, frame, onComb, radius: radiusOn, u: Math.cos(angle) * reach, w: Math.sin(angle) * reach, heading: random() * TAU, tu: 0, tw: 0, pause: random() * 3, seed: random() * 50, speed: 0.012 + random() * 0.012, busy: 0 });
  };
  make('queen', combs[2].frame, true, combs[2].radius * 0.6, 1.05);
  for (let k = 0; k < 4; k++) make('worker', combs[2].frame, true, combs[2].radius * 0.85, 0.8);
  for (let k = 0; k < 3; k++) make('worker', combs[0].frame, true, combs[0].radius * 0.85, 0.8);
  for (let k = 0; k < 3; k++) make('worker', combs[1].frame, true, combs[1].radius * 0.85, 0.8);
  for (let k = 0; k < 3; k++) make('feeder', combs[k].frame, true, combs[k].radius * 0.7, 0.8);
  for (let k = 0; k < 2; k++) make('guard', ramp, false, 0.2, 0.8);
  make('fanner', ramp, false, 0.2, 0.8);
  crawlers.forEach(crawler => crawler.model.group.traverse(object => { object.castShadow = false; }));

  const rim = new THREE.Vector3(0, 0.375, 0.8), inner = new THREE.Vector3(0, 0.08, 0.4), mouth = onDome(0, windowEl + 0.1, 0.45);

  const axis = new THREE.Vector3(0, 1, 0);
  let elapsed = 0;
  const wander = (c: Crawler, delta: number): void => {
    // Walks to a goal on its surface, pauses, turns to another; a hornet that is busy (feeding, fanning) stays put.
    c.pause -= delta;
    if (c.pause > 0) return;
    const dx = c.tu - c.u, dw = c.tw - c.w, distance = Math.hypot(dx, dw);
    if (distance < 0.01 || c.busy < 0) {
      const angle = random() * TAU, reach = Math.sqrt(random()) * c.radius; c.tu = Math.cos(angle) * reach; c.tw = Math.sin(angle) * reach;
      if (c.kind === 'guard') { c.tu = (random() - 0.5) * 0.2; c.tw = (random() - 0.5) * 0.4; }
      c.pause = 0.4 + random() * (c.kind === 'queen' ? 6 : 2.5); c.busy = 0; return;
    }
    const want = Math.atan2(dx, dw), turn = Math.atan2(Math.sin(want - c.heading), Math.cos(want - c.heading));
    c.heading += Math.sign(turn) * Math.min(Math.abs(turn), delta * 4);
    const step = Math.min(distance, c.speed * delta * (c.kind === 'queen' ? 0.6 : 1) * 10); c.u += dx / distance * step; c.w += dw / distance * step;
  };

  return {
    group, rim, inner, mouth,
    update(delta: number, near: number): void {
      const shown = near < 14; interior.visible = shown; crawlers.forEach(crawler => { crawler.model.group.visible = shown; });
      if (!shown) return;
      delta = Math.min(delta, 0.05); elapsed += delta;
      for (const larva of larvae) { const s = Math.sin(elapsed * 1.6 + larva.phase); larva.mesh.scale.y = 0.015 + s * 0.004; larva.mesh.position.y = larva.base.y + s * 0.003; }
      for (const c of crawlers) {
        const model = c.model;
        const moving = c.pause <= 0 && Math.hypot(c.tu - c.u, c.tw - c.w) > 0.01;
        if (c.kind === 'fanner') {
          // Stands at the door, wings a blur, body trembling: ventilating the nest.
          c.u = 0.09; c.w = 0.1; c.pause = 1;
          poseHornet(model, elapsed, c.seed, true); model.abdomen.rotation.x = Math.sin(elapsed * 30 + c.seed) * 0.12;
        } else {
          wander(c, delta);
          poseHornet(model, elapsed, c.seed, false);
          if (c.kind === 'feeder' && !moving) { model.head.rotation.x = 0.4 + Math.sin(elapsed * 5 + c.seed) * 0.35; model.abdomen.rotation.x = Math.sin(elapsed * 3 + c.seed) * 0.1; }
          else { model.head.rotation.x = moving ? Math.sin(elapsed * 9 + c.seed) * 0.06 : Math.sin(elapsed * 2 + c.seed) * 0.1; model.abdomen.rotation.x = moving ? 0 : Math.sin(elapsed * 1.4 + c.seed) * 0.05; }
          if (c.kind === 'worker' && !moving && Math.sin(elapsed * 0.4 + c.seed) > 0.9) model.head.rotation.y = Math.sin(elapsed * 14) * 0.3; else model.head.rotation.y = 0;   // antennae trading signals
        }
        model.group.position.set(c.u, c.onComb ? 0.017 : 0.016, c.w);
        model.group.quaternion.setFromAxisAngle(axis, c.kind === 'fanner' ? Math.PI / 2 : c.heading);
        model.group.position.y += moving ? Math.abs(Math.sin(elapsed * 12 + c.seed)) * 0.0015 : 0;
      }
    },
    dispose(): void { disposables.forEach(item => item.dispose()); crawlers.forEach(c => c.model.group.removeFromParent()); },
  };
}
