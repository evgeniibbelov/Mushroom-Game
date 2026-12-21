import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * The inside of the dissected termite mound. `planNest` lays out an irregular nest (one tall chimney, ventilation ducts along the walls, a royal cell,
 * brood nurseries, fungus gardens, food stores, a cool cellar and foraging galleries that leave at the foot) from a seeded random generator, so no two
 * halves are mirrored or straight. `paintNest` draws the cut face; `populateNest` fills it with termites: the queen and king, attendants, eggs,
 * larvae and nymphs, fungus combs, workers and soldiers on the galleries, and air drifting through the ducts.
 * Panel units: x runs across (0..aspect) and y up (0..1) with the same scale, so circles stay round.
 */
export type ChamberKind = 'royal' | 'nursery' | 'fungus' | 'storage' | 'cellar';
export interface Chamber { x: number; y: number; rx: number; ry: number; tilt: number; kind: ChamberKind }
export type TunnelKind = 'chimney' | 'vent' | 'gallery' | 'forage' | 'twig';
export interface Tunnel { points: [number, number][]; width: number; kind: TunnelKind; length: number; cumulative: number[] }
export interface Nest { chambers: Chamber[]; tunnels: Tunnel[]; aspect: number; bounds: (y: number) => [number, number]; topY: number }

export function makeRandom(seed: number): () => number {
  let state = (seed * 2654435761) >>> 0 || 1;
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
}

function tunnelOf(points: [number, number][], width: number, kind: TunnelKind): Tunnel {
  const cumulative = [0];
  for (let i = 1; i < points.length; i++) cumulative.push(cumulative[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  return { points, width, kind, length: cumulative[cumulative.length - 1], cumulative };
}

/** Position and direction at arc length `s` along a tunnel. */
export function sampleTunnel(tunnel: Tunnel, s: number, out: { x: number; y: number; dx: number; dy: number }): void {
  const last = tunnel.points.length - 1;
  s = Math.min(Math.max(s, 0), tunnel.length);
  let i = 1; while (i < last && tunnel.cumulative[i] < s) i++;
  const a = tunnel.points[i - 1], b = tunnel.points[i], span = tunnel.cumulative[i] - tunnel.cumulative[i - 1] || 1, f = (s - tunnel.cumulative[i - 1]) / span;
  out.x = a[0] + (b[0] - a[0]) * f; out.y = a[1] + (b[1] - a[1]) * f;
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; out.dx = (b[0] - a[0]) / length; out.dy = (b[1] - a[1]) / length;
}

export function planNest(random: () => number, aspect: number, bounds: (y: number) => [number, number]): Nest {
  let topY = 0.95; while (topY > 0.3) { const [l, h] = bounds(topY); if (h - l > 0.07) break; topY -= 0.01; }
  const mid = (y: number) => { const [l, h] = bounds(y); return (l + h) / 2; }, half = (y: number) => { const [l, h] = bounds(y); return (h - l) / 2; };
  const clampPoint = (p: [number, number], margin: number): [number, number] => {
    const y = Math.min(Math.max(p[1], 0.015), topY), [l, h] = bounds(y);
    return [Math.min(Math.max(p[0], l + margin), Math.max(l + margin, h - margin)), y];
  };
  const tunnels: Tunnel[] = [], chambers: Chamber[] = [];
  const phase = random() * 6, drift = (random() - 0.5) * 0.05;
  const chimney: [number, number][] = [];
  for (let y = 0.1; y <= topY - 0.02; y += 0.03) chimney.push(clampPoint([mid(y) + drift + Math.sin(y * 9 + phase) * 0.018 + Math.sin(y * 23 + phase * 2) * 0.006, y], 0.03));
  tunnels.push(tunnelOf(chimney, 0.022, 'chimney'));
  const chimneyAt = (y: number): number => { let best = chimney[0]; for (const p of chimney) if (Math.abs(p[1] - y) < Math.abs(best[1] - y)) best = p; return best[0]; };

  /** A winding passage between two points: a bent bezier with a little extra wobble. */
  const curve = (a: [number, number], b: [number, number], bend: number): [number, number][] => {
    const dx = b[0] - a[0], dy = b[1] - a[1], distance = Math.hypot(dx, dy) || 1, nx = -dy / distance, ny = dx / distance;
    const offset = (random() - 0.5) * 2 * bend * distance, cx = (a[0] + b[0]) / 2 + nx * offset, cy = (a[1] + b[1]) / 2 + ny * offset;
    const count = Math.max(8, Math.ceil(distance / 0.018)), wobblePhase = random() * 6, wobbleFrequency = 2 + random() * 3, points: [number, number][] = [];
    for (let i = 0; i <= count; i++) {
      const t = i / count, u = 1 - t, wobble = Math.sin(t * Math.PI * wobbleFrequency + wobblePhase) * 0.006 * Math.sin(t * Math.PI);
      points.push(clampPoint([u * u * a[0] + 2 * u * t * cx + t * t * b[0] + nx * wobble, u * u * a[1] + 2 * u * t * cy + t * t * b[1] + ny * wobble], 0.02));
    }
    return points;
  };

  // The royal cell low in the middle, and two flat cool cellars either side of the foot.
  const royalY = 0.085, royal: Chamber = { x: mid(royalY) + (random() - 0.5) * 0.05, y: royalY, rx: Math.min(0.1, half(royalY) * 0.5), ry: 0.042, tilt: (random() - 0.5) * 0.1, kind: 'royal' };
  chambers.push(royal);
  const cellars: Chamber[] = [];
  for (const side of [-1, 1]) {
    const y = 0.034 + random() * 0.006, w = half(y), cellar: Chamber = { x: mid(y) + side * w * (0.5 + random() * 0.12), y, rx: Math.min(0.075, w * 0.26), ry: 0.015 + random() * 0.004, tilt: (random() - 0.5) * 0.12, kind: 'cellar' };
    cellars.push(cellar); chambers.push(cellar);
  }
  // Scatter the other rooms: not touching, clear of the chimney, off the walls.
  const rooms: Chamber[] = [];
  for (let attempt = 0; attempt < 900 && rooms.length < 17; attempt++) {
    const y = 0.13 + random() * (topY * 0.86 - 0.13), [l, h] = bounds(y), rx = Math.min(0.025 + random() * 0.04, (h - l) * 0.2);
    if (h - l < 0.2) continue;
    const x = l + 0.08 + rx + random() * Math.max(0.001, h - l - 0.16 - rx * 2), ry = rx * (0.42 + random() * 0.28);
    if (Math.abs(x - chimneyAt(y)) < rx + 0.03) continue;
    if ([...chambers, ...rooms].some(other => ((x - other.x) / (rx + other.rx + 0.014)) ** 2 + ((y - other.y) / (ry + other.ry + 0.014)) ** 2 < 1)) continue;
    rooms.push({ x, y, rx, ry, tilt: (random() - 0.5) * 0.5, kind: 'fungus' });
  }
  const byRoyal = [...rooms].sort((a, b) => Math.hypot(a.x - royal.x, a.y - royal.y) - Math.hypot(b.x - royal.x, b.y - royal.y));
  byRoyal.filter(room => room.y < 0.5).slice(0, 3).forEach(room => { room.kind = 'nursery'; });
  const spare = byRoyal.filter(room => room.kind === 'fungus'); for (let n = 0; n < 2 && spare.length > 4; n++) spare.splice(Math.floor(random() * spare.length), 1)[0].kind = 'storage';
  chambers.push(...rooms);

  // The network: each room reaches the nearest one already connected, some a second one, some the chimney too.
  tunnels.push(tunnelOf(curve([royal.x, royal.y + royal.ry * 0.6], chimney[0], 0.2), 0.016, 'gallery'));
  for (const cellar of cellars) tunnels.push(tunnelOf(curve([cellar.x, cellar.y + cellar.ry * 0.5], [royal.x + (cellar.x < royal.x ? -royal.rx * 0.7 : royal.rx * 0.7), royal.y - royal.ry * 0.3], 0.25), 0.013, 'gallery'));
  const joined: Chamber[] = [royal, ...cellars];
  for (const room of byRoyal) {
    const ranked = [...joined].sort((a, b) => Math.hypot(a.x - room.x, a.y - room.y) - Math.hypot(b.x - room.x, b.y - room.y));
    tunnels.push(tunnelOf(curve([room.x, room.y], [ranked[0].x, ranked[0].y], 0.3), 0.009 + random() * 0.005, 'gallery'));
    if (ranked.length > 1 && random() < 0.4) tunnels.push(tunnelOf(curve([room.x, room.y], [ranked[1].x, ranked[1].y], 0.35), 0.008, 'gallery'));
    if (random() < 0.5) { const y = Math.min(topY - 0.04, Math.max(0.12, room.y)); tunnels.push(tunnelOf(curve([room.x, room.y], [chimneyAt(y), y + (random() - 0.5) * 0.04], 0.25), 0.008, 'gallery')); }
    joined.push(room);
  }
  // Ventilation ducts: thin, ridged, running near the walls and rejoining the chimney at the top and the cellar at the bottom.
  for (const side of [-1, 1]) for (let duct = 0; duct < 1 + (random() < 0.6 ? 1 : 0); duct++) {
    const inset = 0.045 + duct * 0.035, ductPhase = random() * 6, points: [number, number][] = [], reachY = topY * (0.7 + random() * 0.15);
    for (let y = 0.06; y <= reachY; y += 0.03) points.push(clampPoint([mid(y) + side * (half(y) - inset) + Math.sin(y * 11 + ductPhase) * 0.012, y], 0.02));
    const cellar = cellars[side < 0 ? 0 : 1], top = points[points.length - 1];
    tunnels.push(tunnelOf([...curve([cellar.x, cellar.y], points[0], 0.15), ...points, ...curve(top, [chimneyAt(Math.min(topY - 0.03, top[1] + 0.07)), Math.min(topY - 0.03, top[1] + 0.07)], 0.2)], 0.011, 'vent'));
  }
  // Foraging galleries leave at the foot, one or two from each cellar.
  for (const cellar of cellars) for (let n = 0; n < 1 + (random() < 0.5 ? 1 : 0); n++) {
    const side = cellar.x < royal.x ? -1 : 1, y = 0.018 + random() * 0.03, [l, h] = bounds(y), edge: [number, number] = [side < 0 ? l + 0.004 : h - 0.004, y];
    tunnels.push(tunnelOf(curve([cellar.x + side * cellar.rx * 0.6, cellar.y], edge, 0.2), 0.013, 'forage'));
  }
  // Dead-end twigs.
  for (const tunnel of [...tunnels]) {
    if (tunnel.kind === 'twig' || tunnel.kind === 'chimney' || random() < 0.45) continue;
    const index = 2 + Math.floor(random() * Math.max(1, tunnel.points.length - 4)), start = tunnel.points[Math.min(index, tunnel.points.length - 1)];
    const angle = random() * Math.PI * 2, points: [number, number][] = [start]; let a = angle;
    for (let step = 0; step < 4; step++) { a += (random() - 0.5) * 0.8; const last = points[points.length - 1]; points.push(clampPoint([last[0] + Math.cos(a) * 0.014, last[1] + Math.sin(a) * 0.014], 0.025)); }
    tunnels.push(tunnelOf(points, 0.006, 'twig'));
  }
  return { chambers, tunnels, aspect, bounds, topY };
}

// --- Painting ---------------------------------------------------------------------------------------------------------

function blob(context: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, tilt: number, random: () => number, wobble: number): void {
  const count = 30, phase = random() * 6; context.beginPath();
  for (let i = 0; i <= count; i++) {
    const a = i / count * Math.PI * 2, k = 1 + Math.sin(a * 3 + phase) * wobble + Math.sin(a * 5 + phase * 2) * wobble * 0.6, x = Math.cos(a) * rx * k, y = Math.sin(a) * ry * k;
    const px = cx + x * Math.cos(tilt) - y * Math.sin(tilt), py = cy + x * Math.sin(tilt) + y * Math.cos(tilt);
    if (i) context.lineTo(px, py); else context.moveTo(px, py);
  }
  context.closePath();
}

/** Paints the cut face. `height` is the canvas height in pixels; the width follows the nest's aspect. */
export function paintNest(nest: Nest, height: number, random: () => number): HTMLCanvasElement {
  const H = height, W = Math.round(H * nest.aspect), canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const context = canvas.getContext('2d')!, X = (x: number) => x * H, Y = (y: number) => (1 - y) * H;
  const gradient = context.createLinearGradient(0, 0, 0, H); gradient.addColorStop(0, '#a65f3d'); gradient.addColorStop(0.6, '#94502f'); gradient.addColorStop(1, '#7d4228');
  context.fillStyle = gradient; context.fillRect(0, 0, W, H);
  // Clay: layered streaks and grains.
  for (let i = 0; i < 260; i++) { context.strokeStyle = `rgba(${random() < 0.5 ? '62,30,18' : '190,128,92'},${0.05 + random() * 0.08})`; context.lineWidth = 1 + random() * 3; const y = random() * H, x = random() * W; context.beginPath(); context.moveTo(x, y); context.bezierCurveTo(x + 60, y + (random() - 0.5) * 18, x + 140, y + (random() - 0.5) * 18, x + 100 + random() * 200, y + (random() - 0.5) * 24); context.stroke(); }
  for (let i = 0; i < 26000; i++) { context.fillStyle = `rgba(${random() < 0.5 ? '70,34,22' : '190,128,92'},${0.07 + random() * 0.15})`; context.beginPath(); context.arc(random() * W, random() * H, 0.8 + random() * 2.6, 0, Math.PI * 2); context.fill(); }
  // The wall: a hard darker crust along the outline.
  const outline: [number, number][] = [];
  for (let y = 0; y <= 1; y += 0.01) outline.push([nest.bounds(y)[0], y]);
  for (let y = 1; y >= 0; y -= 0.01) outline.push([nest.bounds(y)[1], y]);
  context.lineJoin = 'round';
  for (const [width, colour] of [[0.05 * H, 'rgba(60,28,16,0.5)'], [0.022 * H, 'rgba(48,22,12,0.75)'], [0.008 * H, 'rgba(210,150,110,0.3)']] as const) {
    context.strokeStyle = colour; context.lineWidth = width; context.beginPath(); outline.forEach(([x, y], i) => { if (i) context.lineTo(X(x), Y(y)); else context.moveTo(X(x), Y(y)); }); context.stroke();
  }
  // Tunnels first (rooms are drawn over their mouths).
  context.lineCap = 'round';
  const drawTunnels = (kinds: TunnelKind[]) => {
    for (const tunnel of nest.tunnels.filter(t => kinds.includes(t.kind))) {
      for (const [extra, colour] of [[0.8, 'rgba(190,128,92,0.55)'], [0, tunnel.kind === 'vent' ? '#34211a' : tunnel.kind === 'forage' ? '#2a1a12' : '#25160f']] as const) {
        context.strokeStyle = colour; context.lineWidth = Math.max(2, (tunnel.width + extra * 0.004) * H); context.beginPath();
        tunnel.points.forEach(([x, y], i) => { if (i) context.lineTo(X(x), Y(y)); else context.moveTo(X(x), Y(y)); }); context.stroke();
      }
      if (tunnel.kind === 'vent' || tunnel.kind === 'chimney') {
        // Ridges across the duct, like the rings of a hose.
        context.strokeStyle = 'rgba(190,128,92,0.35)'; context.lineWidth = 1.6;
        for (let s = 0.01; s < tunnel.length; s += tunnel.kind === 'chimney' ? 0.018 : 0.014) {
          const o = { x: 0, y: 0, dx: 0, dy: 0 }; sampleTunnel(tunnel, s, o); const w = tunnel.width * 0.5 * H;
          context.beginPath(); context.moveTo(X(o.x) - o.dy * w, Y(o.y) - o.dx * w); context.lineTo(X(o.x) + o.dy * w, Y(o.y) + o.dx * w); context.stroke();
        }
      }
    }
  };
  drawTunnels(['twig', 'gallery', 'forage', 'vent', 'chimney']);
  // Rooms.
  for (const room of nest.chambers) {
    const cx = X(room.x), cy = Y(room.y), rx = room.rx * H, ry = room.ry * H, tilt = -room.tilt;
    context.fillStyle = 'rgba(190,128,92,0.5)'; blob(context, cx, cy, rx + 4, ry + 4, tilt, random, 0.05); context.fill();
    if (room.kind === 'fungus') {
      // A sponge-like comb of dark chewed plant matter with pale fungus knobs.
      context.fillStyle = '#3a271b'; blob(context, cx, cy, rx, ry, tilt, random, 0.07); context.fill();
      for (let i = 0; i < 60 + rx * 0.9; i++) {
        const a = random() * Math.PI * 2, r = Math.sqrt(random()) * 0.92, px = cx + Math.cos(a) * r * rx, py = cy + Math.sin(a) * r * ry;
        context.fillStyle = random() < 0.4 ? '#cfc2a3' : random() < 0.5 ? '#5b4331' : '#24160e'; context.beginPath(); context.arc(px, py, 1.5 + random() * 4, 0, Math.PI * 2); context.fill();
      }
    } else if (room.kind === 'nursery') {
      // Brood chamber: thin walls dividing it into small round cells, the floor paler.
      context.fillStyle = '#4a2c1c'; blob(context, cx, cy, rx, ry, tilt, random, 0.06); context.fill();
      context.save(); blob(context, cx, cy, rx, ry, tilt, random, 0.06); context.clip();
      for (let i = 0; i < 70; i++) { const a = random() * Math.PI * 2, r = Math.sqrt(random()) * 1.0; context.strokeStyle = 'rgba(176,118,84,0.55)'; context.lineWidth = 2; context.beginPath(); context.arc(cx + Math.cos(a) * r * rx, cy + Math.sin(a) * r * ry, 6 + random() * 5, 0, Math.PI * 2); context.stroke(); }
      context.restore();
    } else if (room.kind === 'royal') {
      // The royal cell: a low vault with a thick wall and a smooth floor, a few small ports so the workers can reach the queen but she cannot leave.
      context.fillStyle = '#2b180f'; blob(context, cx, cy, rx + 6, ry + 6, tilt, random, 0.03); context.fill();
      context.fillStyle = '#5a3524'; blob(context, cx, cy, rx, ry, tilt, random, 0.03); context.fill();
      context.fillStyle = 'rgba(200,150,110,0.25)'; context.beginPath(); context.ellipse(cx, cy + ry * 0.45, rx * 0.85, ry * 0.45, tilt, 0, Math.PI * 2); context.fill();
    } else if (room.kind === 'storage') {
      context.fillStyle = '#3f281a'; blob(context, cx, cy, rx, ry, tilt, random, 0.07); context.fill();
      for (let i = 0; i < 70; i++) { const a = random() * Math.PI * 2, r = Math.sqrt(random()) * 0.9; context.fillStyle = random() < 0.6 ? '#b99a62' : '#8a6a3c'; context.beginPath(); context.arc(cx + Math.cos(a) * r * rx, cy + Math.sin(a) * r * ry, 2 + random() * 2.5, 0, Math.PI * 2); context.fill(); }
    } else {
      // The cellar: cool, damp, darker, with a sheen on the floor.
      context.fillStyle = '#2f2420'; blob(context, cx, cy, rx, ry, tilt, random, 0.05); context.fill();
      context.fillStyle = 'rgba(120,150,170,0.28)'; context.beginPath(); context.ellipse(cx, cy + ry * 0.35, rx * 0.8, ry * 0.4, tilt, 0, Math.PI * 2); context.fill();
    }
  }
  // The opening of each tunnel into its room is dark again where it crosses the room's rim.
  drawTunnels(['chimney']);
  return canvas;
}

// --- Termites -----------------------------------------------------------------------------------------------------------

/** A soldier: pale body, a big rust-coloured head and a pair of crossed mandibles; unit length, head toward +z, feet on y = 0. */
export function soldierGeometry(): THREE.BufferGeometry {
  const paint = (geometry: THREE.BufferGeometry, colour: string): THREE.BufferGeometry => {
    const base = geometry.index ? geometry.toNonIndexed() : geometry, count = base.getAttribute('position').count, c = new THREE.Color(colour), colours = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) { colours[i * 3] = c.r; colours[i * 3 + 1] = c.g; colours[i * 3 + 2] = c.b; }
    base.setAttribute('color', new THREE.BufferAttribute(colours, 3)); return base;
  };
  const body = paint(new THREE.SphereGeometry(0.5, 10, 8).scale(0.34, 0.3, 0.62).translate(0, 0, -0.18), '#e9dcb9');
  const thorax = paint(new THREE.SphereGeometry(0.5, 8, 6).scale(0.26, 0.22, 0.3).translate(0, 0, 0.18), '#d9c08c');
  const head = paint(new THREE.SphereGeometry(0.5, 10, 8).scale(0.4, 0.34, 0.5).translate(0, 0.01, 0.44), '#b4602d');
  const mandible = (side: number) => paint(new THREE.ConeGeometry(0.035, 0.34, 6).rotateX(Math.PI / 2).rotateY(-side * 0.35).translate(side * 0.06, 0, 0.78), '#3d2314');
  const merged = mergeGeometries([body, thorax, head, mandible(1), mandible(-1)])!;
  merged.computeBoundingBox(); const box = merged.boundingBox!, length = box.max.z - box.min.z;
  merged.translate(0, -box.min.y, -(box.min.z + box.max.z) / 2); merged.scale(1 / length, 1 / length, 1 / length); return merged;
}

/** A reproductive: long abdomen (cream, banded), dark thorax, head. Faces +x, in metres for a 0.3 m queen. */
function royalPair(abdomenLength: number, abdomenThickness: number, tone: string, head: string): THREE.Group {
  const group = new THREE.Group(), belly = new THREE.MeshStandardMaterial({ color: tone, roughness: 0.5 }), band = new THREE.MeshStandardMaterial({ color: '#cdb88a', roughness: 0.6 });
  const dark = new THREE.MeshStandardMaterial({ color: '#8e5a35', roughness: 0.6 }), headMaterial = new THREE.MeshStandardMaterial({ color: head, roughness: 0.55 }), black = new THREE.MeshStandardMaterial({ color: '#16100c' });
  const a = abdomenLength / 2, abdomen = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), belly); abdomen.scale.set(a, abdomenThickness, abdomenThickness * 1.05); abdomen.position.set(-a * 0.55 - 0.012, 0, 0); abdomen.name = 'abdomen'; group.add(abdomen);
  for (let i = 0; i < 9; i++) {
    const t = -0.92 + i * 0.205, r = abdomenThickness * 1.04 * Math.sqrt(Math.max(0.05, 1 - t * t)) + 0.0015;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, abdomenThickness * 0.05, 6, 24), band); ring.rotation.y = Math.PI / 2; ring.position.set(-a * 0.55 - 0.012 + t * a, 0, 0); group.add(ring);
  }
  const thorax = new THREE.Mesh(new THREE.SphereGeometry(abdomenThickness * 0.52, 12, 10), dark); thorax.scale.set(1.2, 0.95, 1); thorax.position.set(abdomenThickness * 0.52, 0, 0); group.add(thorax);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(abdomenThickness * 0.5, 12, 10), headMaterial); skull.position.set(abdomenThickness * 1.5, 0, 0); group.add(skull);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(abdomenThickness * 0.1, 6, 5), black); eye.position.set(abdomenThickness * 1.75, side * abdomenThickness * 0.2, abdomenThickness * 0.28); group.add(eye);
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(abdomenThickness * 0.02, abdomenThickness * 0.03, abdomenThickness * 1.5, 4), dark); antenna.rotation.z = -Math.PI / 2 + side * 0.5; antenna.position.set(abdomenThickness * 2.1, side * abdomenThickness * 0.4, abdomenThickness * 0.1); group.add(antenna);
    for (let leg = 0; leg < 3; leg++) {
      const l = new THREE.Mesh(new THREE.CylinderGeometry(abdomenThickness * 0.04, abdomenThickness * 0.03, abdomenThickness * 1.3, 4), dark);
      l.rotation.x = side * (1.1 - leg * 0.15); l.position.set(abdomenThickness * (0.15 + leg * 0.35), side * abdomenThickness * 0.55, -abdomenThickness * 0.45); group.add(l);
    }
  }
  return group;
}

interface Agent { kind: 'lane' | 'tend'; tunnel?: Tunnel; s: number; dir: 1 | -1; speed: number; phase: number; soldier: boolean; guard: boolean; carry: number; home?: { x: number; y: number; rx: number; ry: number; tilt: number }; face?: { x: number; y: number } }

export interface NestContents { group: THREE.Group; update(delta: number, clock: number): void }

/** Everything alive in the nest. `place` maps panel units (x, y, depth) to the group's metres; `unit` is the metres of one panel unit. */
export function populateNest(nest: Nest, place: (x: number, y: number, z: number) => THREE.Vector3, unit: number, worker: { geometry: THREE.BufferGeometry; material: THREE.Material }, seed: number): NestContents {
  const random = makeRandom(seed), group = new THREE.Group(); group.name = 'nest contents';
  const matrix = new THREE.Matrix4(), quaternion = new THREE.Quaternion(), size = new THREE.Vector3(), colour = new THREE.Color();
  const pale = new THREE.MeshStandardMaterial({ color: '#f3ecd8', roughness: 0.5 });
  const inRoom = (room: Chamber, spread = 0.85) => { const a = random() * Math.PI * 2, r = Math.sqrt(random()) * spread, lx = Math.cos(a) * r * room.rx, ly = Math.sin(a) * r * room.ry; return { x: room.x + lx * Math.cos(room.tilt) - ly * Math.sin(room.tilt), y: room.y + lx * Math.sin(room.tilt) + ly * Math.cos(room.tilt) }; };
  const rooms = (kind: ChamberKind) => nest.chambers.filter(room => room.kind === kind);
  const royal = rooms('royal')[0];

  // Static things: eggs, larvae, nymphs, fungus combs and nodules, stored pellets.
  const eggs: THREE.Matrix4[] = [], larvae: THREE.Matrix4[] = [], larvaeColours: number[] = [], combs: THREE.Matrix4[] = [], combColours: number[] = [], nodules: THREE.Matrix4[] = [], noduleColours: number[] = [];
  const put = (list: THREE.Matrix4[], x: number, y: number, z: number, sx: number, sy: number, sz: number, angle: number): void => {
    quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), angle); list.push(new THREE.Matrix4().compose(place(x, y, z), quaternion, size.set(sx, sy, sz)));
  };
  for (let i = 0; i < 44; i++) { const p = inRoom(royal, 0.9); put(eggs, p.x, p.y - royal.ry * 0.25 * random() - 0.004, 0.022 + random() * 0.01, 1, 1, 1, random() * 3); }
  for (const room of rooms('nursery')) {
    const n = 20 + Math.floor(room.rx * 420);
    for (let i = 0; i < n; i++) {
      const p = inRoom(room, 0.88), roll = random(), z = 0.02 + random() * 0.012;
      if (roll < 0.5) put(eggs, p.x, p.y, z, 0.9 + random() * 0.2, 1, 1, random() * 6.28);
      else { put(larvae, p.x, p.y, z, 1, 1, 1, random() * 6.28); larvaeColours.push(roll < 0.88 ? 0 : 1); }
    }
  }
  for (const room of rooms('fungus')) {
    const n = 12 + Math.floor(room.rx * 380);
    for (let i = 0; i < n; i++) {
      const p = inRoom(room, 0.9), s = 0.022 + random() * 0.03, z = 0.02 + random() * 0.012;
      put(combs, p.x, p.y, z, s * (0.9 + random() * 0.6), s * (0.6 + random() * 0.4), s * 0.55, random() * 3); combColours.push(random());
      if (random() < 0.8) for (let k = 0; k < 2; k++) { const q = { x: p.x + (random() - 0.5) * 0.02, y: p.y + (random() - 0.5) * 0.012 }; put(nodules, q.x, q.y, z + s * 0.45, 1, 1, 1, 0); noduleColours.push(0); }
    }
  }
  for (const room of rooms('storage')) for (let i = 0; i < 34; i++) { const p = inRoom(room, 0.9); put(nodules, p.x, p.y, 0.02 + random() * 0.01, 1.5, 1.5, 1.5, 0); noduleColours.push(1 + (random() < 0.5 ? 1 : 0)); }
  const instanced = (geometry: THREE.BufferGeometry, material: THREE.Material, list: THREE.Matrix4[], colours?: (index: number) => THREE.Color) => {
    const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, list.length)); list.forEach((m, index) => { mesh.setMatrixAt(index, m); if (colours) mesh.setColorAt(index, colours(index)); });
    mesh.count = list.length; mesh.frustumCulled = false; mesh.castShadow = false; group.add(mesh); return mesh;
  };
  instanced(new THREE.SphereGeometry(0.0095, 10, 8).scale(1.6, 1, 1), pale, eggs);
  const bent = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-0.014, 0, 0), new THREE.Vector3(-0.005, 0.007, 0), new THREE.Vector3(0.007, 0.006, 0), new THREE.Vector3(0.014, -0.002, 0)]), 8, 0.0065, 7);
  instanced(bent, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.55 }), larvae, index => colour.set(larvaeColours[index] ? '#e6d29a' : '#f7f1df'));
  instanced(new THREE.SphereGeometry(1, 9, 7), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1 }), combs, index => colour.setHSL(0.07, 0.35, 0.1 + combColours[index] * 0.1));
  instanced(new THREE.SphereGeometry(0.0055, 7, 5), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 }), nodules, index => colour.set(['#efe6cf', '#b99a62', '#8a6a3c'][noduleColours[index]]));

  // The royal pair, with the queen's slow pulse.
  const queen = royalPair(0.21, 0.052, '#f4ecd6', '#c98a58'), king = royalPair(0.055, 0.015, '#dcc9a2', '#b87a4a');
  const queenScale = Math.min(1.3, (royal.rx * unit * 1.55) / 0.3);
  queen.scale.setScalar(queenScale); queen.position.copy(place(royal.x - royal.rx * 0.08, royal.y + 0.002, 0.045 * queenScale)); queen.rotation.z = royal.tilt;
  king.scale.setScalar(queenScale * 1.2); king.position.copy(place(royal.x + royal.rx * 0.5, royal.y - royal.ry * 0.35, 0.03)); king.rotation.z = 0.35;
  group.add(queen, king);
  const abdomen = queen.getObjectByName('abdomen') as THREE.Mesh, abdomenBase = abdomen.scale.clone();
  const laid = new THREE.Mesh(new THREE.SphereGeometry(0.0095, 10, 8).scale(1.6, 1, 1), pale); group.add(laid);
  const rear = place(royal.x - royal.rx * 0.08 - 0.17 * queenScale * Math.cos(royal.tilt) / unit, royal.y - 0.17 * queenScale * Math.sin(royal.tilt) / unit, 0.03);

  // Walkers: workers and soldiers on the passages, attendants round the queen, nursemaids and gardeners in their rooms.
  const agents: Agent[] = [], walkable = nest.tunnels.filter(t => t.kind !== 'twig'), total = walkable.reduce((sum, t) => sum + t.length, 0);
  const pickTunnel = () => { let r = random() * total; for (const t of walkable) { r -= t.length; if (r <= 0) return t; } return walkable[0]; };
  for (let i = 0; i < 300; i++) { const tunnel = pickTunnel(); agents.push({ kind: 'lane', tunnel, s: random() * tunnel.length, dir: random() < 0.5 ? 1 : -1, speed: 0.010 + random() * 0.012, phase: random() * 6, soldier: false, guard: false, carry: i < 28 ? i : -1 }); }
  const forage = nest.tunnels.filter(t => t.kind === 'forage');
  for (const tunnel of forage) for (let i = 0; i < 2; i++) agents.push({ kind: 'lane', tunnel, s: tunnel.length * (0.55 + i * 0.12 + random() * 0.05), dir: 1, speed: 0, phase: random() * 6, soldier: true, guard: true, carry: -1 });
  for (let i = 0; i < 18; i++) { const tunnel = pickTunnel(); agents.push({ kind: 'lane', tunnel, s: random() * tunnel.length, dir: random() < 0.5 ? 1 : -1, speed: 0.005 + random() * 0.006, phase: random() * 6, soldier: true, guard: false, carry: -1 }); }
  for (let i = 0; i < 11; i++) { const a = i / 11 * Math.PI * 2 + 0.4; agents.push({ kind: 'tend', s: 0, dir: 1, speed: 0, phase: random() * 6, soldier: false, guard: false, carry: -1, home: { x: royal.x + Math.cos(a) * royal.rx * 0.9, y: royal.y + Math.sin(a) * royal.ry * 0.85, rx: 0.004, ry: 0.004, tilt: 0 }, face: { x: royal.x, y: royal.y } }); }
  for (const room of [...rooms('nursery'), ...rooms('fungus')]) for (let i = 0; i < (room.kind === 'nursery' ? 5 : 3); i++) agents.push({ kind: 'tend', s: 0, dir: 1, speed: 0.15 + random() * 0.2, phase: random() * 6, soldier: false, guard: false, carry: -1, home: { x: room.x, y: room.y, rx: room.rx * 0.8, ry: room.ry * 0.8, tilt: room.tilt } });
  const workers = agents.filter(a => !a.soldier), soldiers = agents.filter(a => a.soldier);
  const crawlers = new THREE.InstancedMesh(worker.geometry, worker.material, workers.length); crawlers.frustumCulled = false; group.add(crawlers);
  const soldierMesh = new THREE.InstancedMesh(soldierGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), soldiers.length); soldierMesh.frustumCulled = false; group.add(soldierMesh);
  const carried = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0085, 8, 6).scale(1.5, 1, 1), pale, 28); carried.frustumCulled = false; carried.count = 0; group.add(carried);
  // Air drifting up the chimney and down the side ducts.
  const air = nest.tunnels.filter(t => t.kind === 'chimney' || t.kind === 'vent'), airParticles = Array.from({ length: 90 }, () => { const tunnel = air[Math.floor(random() * air.length)]; return { tunnel, s: random() * tunnel.length, offset: (random() - 0.5) * tunnel.width * 0.6, speed: (tunnel.kind === 'chimney' ? 1 : -1) * (0.012 + random() * 0.01) }; });
  const mist = new THREE.InstancedMesh(new THREE.SphereGeometry(0.007, 6, 5), new THREE.MeshBasicMaterial({ color: '#bcd2e0', transparent: true, opacity: 0.4, depthWrite: false }), airParticles.length); mist.frustumCulled = false; group.add(mist);

  const spot = { x: 0, y: 0, dx: 0, dy: 0 }, up = new THREE.Vector3(0, 0, 1), side = new THREE.Vector3(), forward = new THREE.Vector3(), basis = new THREE.Matrix4();
  const orient = (agent: Agent, x: number, y: number, dx: number, dy: number, clock: number, length: number, mesh: THREE.InstancedMesh, index: number): THREE.Vector3 => {
    const sway = Math.sin(clock * 6 + agent.phase) * 0.12, c = Math.cos(sway), s = Math.sin(sway);
    forward.set(dx * c - dy * s, dx * s + dy * c, 0).normalize(); side.crossVectors(up, forward).normalize(); basis.makeBasis(side, up, forward); quaternion.setFromRotationMatrix(basis);
    const position = place(x + side.x * Math.sin(clock * 2 + agent.phase) * 0.002, y + side.y * Math.sin(clock * 2 + agent.phase) * 0.002, 0.012 + Math.abs(Math.sin(clock * 11 + agent.phase)) * 0.0016);
    matrix.compose(position, quaternion, size.setScalar(length)); mesh.setMatrixAt(index, matrix); return position;
  };
  const update = (delta: number, clock: number): void => {
    let w = 0, s = 0, loads = 0;
    for (const agent of agents) {
      let x: number, y: number, dx: number, dy: number;
      if (agent.kind === 'lane' && agent.tunnel) {
        if (agent.speed > 0) {
          agent.s += agent.dir * agent.speed * delta * (Math.sin(clock * 0.7 + agent.phase * 3) > 0.9 ? 0.1 : 1);
          if (agent.s > agent.tunnel.length) { agent.s = agent.tunnel.length; agent.dir = -1; } else if (agent.s < 0) { agent.s = 0; agent.dir = 1; }
        }
        sampleTunnel(agent.tunnel, agent.s, spot); x = spot.x; y = spot.y; dx = spot.dx * agent.dir; dy = spot.dy * agent.dir;
        if (agent.guard) { dx = agent.tunnel.points[agent.tunnel.points.length - 1][0] < spot.x ? -1 : 1; dy = Math.sin(clock * 0.6 + agent.phase) * 0.3; }
      } else if (agent.home) {
        // Tending: a small circuit round the spot, or standing by the queen and facing her.
        const home = agent.home;
        if (agent.face) { x = home.x + Math.sin(clock * 0.7 + agent.phase) * 0.003; y = home.y; dx = agent.face.x - x; dy = agent.face.y - y; }
        else {
          const a = clock * agent.speed + agent.phase, lx = Math.cos(a) * home.rx, ly = Math.sin(a * 1.3) * home.ry;
          x = home.x + lx * Math.cos(home.tilt) - ly * Math.sin(home.tilt); y = home.y + lx * Math.sin(home.tilt) + ly * Math.cos(home.tilt);
          dx = -Math.sin(a) * home.rx * Math.cos(home.tilt) - Math.cos(a * 1.3) * 1.3 * home.ry * -Math.sin(home.tilt); dy = -Math.sin(a) * home.rx * Math.sin(home.tilt) + Math.cos(a * 1.3) * 1.3 * home.ry * Math.cos(home.tilt);
        }
      } else continue;
      if (agent.soldier) orient(agent, x, y, dx, dy, clock, 0.095, soldierMesh, s++);
      else {
        const position = orient(agent, x, y, dx, dy, clock, 0.07, crawlers, w++);
        // Carriers bear an egg on the front of the head.
        if (agent.carry >= 0 && loads < 28) { forward.set(dx, dy, 0).normalize(); matrix.compose(position.clone().addScaledVector(forward, 0.04).add(new THREE.Vector3(0, 0, 0.018)), quaternion.identity().setFromAxisAngle(up, Math.atan2(forward.y, forward.x)), size.setScalar(1)); carried.setMatrixAt(loads++, matrix); }
      }
    }
    carried.count = loads; carried.instanceMatrix.needsUpdate = true; crawlers.instanceMatrix.needsUpdate = true; soldierMesh.instanceMatrix.needsUpdate = true;
    airParticles.forEach((particle, index) => {
      particle.s += particle.speed * delta; if (particle.s > particle.tunnel.length) particle.s = 0; else if (particle.s < 0) particle.s = particle.tunnel.length;
      sampleTunnel(particle.tunnel, particle.s, spot); matrix.compose(place(spot.x - spot.dy * particle.offset, spot.y + spot.dx * particle.offset, 0.014), quaternion.identity(), size.setScalar(1)); mist.setMatrixAt(index, matrix);
    });
    mist.instanceMatrix.needsUpdate = true;
    // The queen's abdomen swells and eases in a slow rhythm; every so often an egg is laid and then carried off.
    const breath = Math.sin(clock * 0.9) * 0.012; abdomen.scale.set(abdomenBase.x * (1 + breath * 0.4), abdomenBase.y * (1 + breath), abdomenBase.z * (1 + breath));
    const cycle = (clock % 9) / 9, grow = Math.min(1, cycle / 0.18), gone = cycle > 0.55 ? 0 : 1;
    laid.position.copy(rear).add(new THREE.Vector3(-0.012 * cycle * 6, 0, 0)); laid.scale.setScalar(grow * gone + 0.001);
    void delta;
  };
  return { group, update };
}
