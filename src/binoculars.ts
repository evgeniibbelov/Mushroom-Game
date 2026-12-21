import * as THREE from 'three';

/**
 * Binoculars lying on the rail of the lookout platform. The walker picks them up (E or click) to look through them: the view narrows to a
 * figure-eight of two circles and magnifies 4× to 16× (mouse wheel). They are never carried away; putting them down leaves them on the rail.
 */
export const binocularsMinZoom = 4, binocularsMaxZoom = 16, binocularsStartZoom = 8;

/** The camera's vertical field of view for a given magnification, from the unmagnified one. */
export const magnifiedFov = (baseFov: number, zoom: number): number => THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(baseFov) / 2) / zoom));

/** Look-around speed multiplier at a magnification: the picture moves more slowly, so the hand stays steady. */
export const binocularsSensitivity = (zoom: number): number => 1 / Math.pow(zoom, 0.9);

/** Two barrels with a hinge bridge, lenses at the front, eyecups at the back. Local +z points to the objective lenses; the model is ~0.17 m long. */
export function createBinocularsModel(): THREE.Group {
  const group = new THREE.Group(), rubber = new THREE.MeshStandardMaterial({ color: '#56653f', roughness: 0.8 }), metal = new THREE.MeshStandardMaterial({ color: '#9aa0a2', roughness: 0.45, metalness: 0.6 });
  const glass = new THREE.MeshStandardMaterial({ color: '#2a3f66', roughness: 0.08, metalness: 0.7, emissive: '#0b1630', emissiveIntensity: 0.6 });
  const barrelGap = 0.032;
  for (const side of [-1, 1]) {
    const x = side * barrelGap;
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.0155, 0.0155, 0.1, 14), rubber); tube.rotation.x = Math.PI / 2; tube.position.set(x, 0, 0); group.add(tube);
    const objective = new THREE.Mesh(new THREE.CylinderGeometry(0.0235, 0.019, 0.05, 16), rubber); objective.rotation.x = Math.PI / 2; objective.position.set(x, 0, 0.07); group.add(objective);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.0205, 16), glass); lens.position.set(x, 0, 0.0955); group.add(lens);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.0212, 0.0025, 6, 18), metal); rim.position.set(x, 0, 0.0955); group.add(rim);
    const eyecup = new THREE.Mesh(new THREE.CylinderGeometry(0.0145, 0.0185, 0.028, 14), rubber); eyecup.rotation.x = Math.PI / 2; eyecup.position.set(x, 0, -0.062); group.add(eyecup);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.012, 0.045), metal); bridge.position.set(0, 0.004, 0.005); group.add(bridge);
  const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.016, 10), metal); wheel.position.set(0, 0.012, 0.012); group.add(wheel);
  group.traverse(object => { if (object instanceof THREE.Mesh) object.castShadow = true; });
  group.scale.setScalar(1.35);
  return group;
}

/** Where on the platform they lie: on the top rail, on the wall facing `towards`. Local tower space in, local tower space out. */
export function binocularsSpot(floorHalf: number, railTop: number, towards: { x: number; z: number }): { x: number; y: number; z: number; yaw: number } {
  const edge = floorHalf - 0.04;
  // The rail along the back wall is a board 0.07 thick lying flat; along the side walls it is 0.10 deep on edge (see tower.ts). The widest barrel hangs 0.032 below the model's origin.
  const restOn = (wallAlongX: boolean) => railTop + (wallAlongX ? 0.035 : 0.05) + 0.032 + 0.001;
  // The ladder gap is on the +z side, so the walls to choose from are -z, +x and -x.
  const sides: { x: number; z: number; nx: number; nz: number }[] = [{ x: 0, z: -edge, nx: 0, nz: -1 }, { x: edge, z: 0, nx: 1, nz: 0 }, { x: -edge, z: 0, nx: -1, nz: 0 }];
  const length = Math.hypot(towards.x, towards.z) || 1;
  let best = sides[0], bestDot = -Infinity;
  for (const side of sides) { const dot = (side.nx * towards.x + side.nz * towards.z) / length; if (dot > bestDot) { bestDot = dot; best = side; } }
  // Slide along the wall towards the target, but keep clear of the corner posts.
  const along = best.nx === 0 ? THREE.MathUtils.clamp(towards.x / length * edge, -edge * 0.5, edge * 0.5) : THREE.MathUtils.clamp(towards.z / length * edge, -edge * 0.5, edge * 0.5);
  const x = best.nx === 0 ? along : best.x, z = best.nx === 0 ? best.z : along;
  // The objective lenses point outward, towards the view.
  return { x, y: restOn(best.nx === 0), z, yaw: Math.atan2(best.nx, best.nz) };
}

/** The picked-up view: the black two-circle mask, a fine reticle and the magnification. */
export class BinocularsView {
  private readonly root: HTMLDivElement;
  private readonly holes: [SVGCircleElement, SVGCircleElement];
  private readonly readout: HTMLSpanElement;
  private readonly mask: SVGSVGElement;
  on = false;
  zoom = binocularsStartZoom;
  /** Called by the on-screen buttons (touch screens): a zoom factor to apply, and putting the binoculars down. */
  onZoom: (factor: number) => void = () => undefined;
  onClose: () => void = () => undefined;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div'); this.root.id = 'binoculars-view'; this.root.hidden = true; this.root.setAttribute('aria-hidden', 'true');
    this.root.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg"><defs><filter id="binoculars-soft" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="2.5"/></filter><mask id="binoculars-mask" maskUnits="userSpaceOnUse"><rect width="100%" height="100%" fill="#fff"/><circle fill="#000" filter="url(#binoculars-soft)"/><circle fill="#000" filter="url(#binoculars-soft)"/></mask><radialGradient id="binoculars-rim"><stop offset="78%" stop-color="#000" stop-opacity="0"/><stop offset="100%" stop-color="#000" stop-opacity="0.4"/></radialGradient></defs><rect width="100%" height="100%" fill="#000" mask="url(#binoculars-mask)"/><circle class="rim" fill="url(#binoculars-rim)"/><circle class="rim" fill="url(#binoculars-rim)"/><g class="reticle"><line/><line/><line/><line/><circle r="1.5"/></g></svg><span id="binoculars-zoom"></span><div id="binoculars-buttons"><button type="button" data-act="out" aria-label="Zoom out">−</button><button type="button" data-act="in" aria-label="Zoom in">+</button><button type="button" data-act="close" aria-label="Put the binoculars down">✕</button></div>`;
    parent.append(this.root);
    this.mask = this.root.querySelector('svg')!;
    const circles = this.root.querySelectorAll<SVGCircleElement>('mask circle');
    this.holes = [circles[0], circles[1]];
    this.readout = this.root.querySelector('#binoculars-zoom')!;
    this.root.querySelector('#binoculars-buttons')!.addEventListener('click', event => {
      const act = (event.target as HTMLElement).closest('button')?.dataset.act;
      if (act === 'in') this.onZoom(1.25); else if (act === 'out') this.onZoom(0.8); else if (act === 'close') this.onClose();
    });
    addEventListener('resize', () => this.layout());
  }

  private layout(): void {
    const w = innerWidth, h = innerHeight, r = Math.min(h * 0.47, w / 3.7), offset = r * 0.78;
    this.mask.setAttribute('viewBox', `0 0 ${w} ${h}`); this.mask.setAttribute('width', String(w)); this.mask.setAttribute('height', String(h));
    const mask = this.mask.querySelector('mask')!; mask.setAttribute('x', '0'); mask.setAttribute('y', '0'); mask.setAttribute('width', String(w)); mask.setAttribute('height', String(h));
    this.holes.forEach((hole, index) => { hole.setAttribute('cx', String(w / 2 + (index ? offset : -offset))); hole.setAttribute('cy', String(h / 2)); hole.setAttribute('r', String(r)); });
    this.mask.querySelectorAll<SVGCircleElement>('circle.rim').forEach((rim, index) => { rim.setAttribute('cx', String(w / 2 + (index ? offset : -offset))); rim.setAttribute('cy', String(h / 2)); rim.setAttribute('r', String(r)); });
    const lines = this.mask.querySelectorAll('.reticle line'), c = [w / 2, h / 2], gap = 7, arm = 26;
    const set = (line: Element, x1: number, y1: number, x2: number, y2: number) => { line.setAttribute('x1', String(x1)); line.setAttribute('y1', String(y1)); line.setAttribute('x2', String(x2)); line.setAttribute('y2', String(y2)); };
    set(lines[0], c[0] - gap - arm, c[1], c[0] - gap, c[1]); set(lines[1], c[0] + gap, c[1], c[0] + gap + arm, c[1]);
    set(lines[2], c[0], c[1] - gap - arm, c[0], c[1] - gap); set(lines[3], c[0], c[1] + gap, c[0], c[1] + gap + arm);
    this.mask.querySelector('.reticle circle')!.setAttribute('cx', String(c[0])); this.mask.querySelector('.reticle circle')!.setAttribute('cy', String(c[1]));
  }

  show(zoom: number): void { this.on = true; this.root.hidden = false; this.layout(); this.setZoom(zoom); }
  hide(): void { this.on = false; this.root.hidden = true; }
  setZoom(zoom: number): void { this.zoom = THREE.MathUtils.clamp(zoom, binocularsMinZoom, binocularsMaxZoom); this.readout.textContent = `${this.zoom.toFixed(1).replace(/\.0$/, '')}×`; }
}

/** Small, slow hand tremor in radians: the more magnified, the more it shows. */
export function handSway(time: number, zoom: number, out: THREE.Vector2): THREE.Vector2 {
  const amount = 0.00045 * Math.sqrt(zoom);
  return out.set((Math.sin(time * 1.3) + 0.6 * Math.sin(time * 2.9 + 1.1)) * amount, (Math.sin(time * 1.1 + 2) + 0.6 * Math.sin(time * 3.3)) * amount);
}
