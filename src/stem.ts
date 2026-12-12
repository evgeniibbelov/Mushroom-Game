import * as THREE from 'three';

type Outline = [number, number][];

export interface Collider { prepare(): void; distance(world: THREE.Vector3): number }
export interface GripPlan { grip: number; radii: number[]; thumbRadius: number }
export interface StemProfile { top: number; radiusAt(height: number): number }

// Outline (radius, height) of a lathe mesh at phi = 0.
export function latheOutline(mesh: THREE.Mesh): Outline {
  const geometry = mesh.geometry as THREE.LatheGeometry;
  const count = geometry.parameters.points.length;
  const position = geometry.attributes.position;
  const outline: Outline = [];
  for (let index = 0; index < count; index++) outline.push([Math.hypot(position.getX(index), position.getZ(index)), position.getY(index)]);
  return outline;
}

// Distance from (radius, height) to the outline, negative when inside it.
export function signedDistance(outline: Outline, radius: number, height: number): number {
  let inside = false, best = Infinity;
  for (let index = 0, previous = outline.length - 1; index < outline.length; previous = index++) {
    const [r1, y1] = outline[index], [r2, y2] = outline[previous];
    if ((y1 > height) !== (y2 > height) && radius < (r2 - r1) * (height - y1) / (y2 - y1) + r1) inside = !inside;
    const dr = r2 - r1, dy = y2 - y1, length = dr * dr + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((radius - r1) * dr + (height - y1) * dy) / length));
    best = Math.min(best, Math.hypot(radius - (r1 + dr * t), height - (y1 + dy * t)));
  }
  return inside ? -best : best;
}

export function lathes(model: THREE.Object3D): THREE.Mesh[] {
  const found: THREE.Mesh[] = [];
  model.traverse(object => {
    const mesh = object as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry instanceof THREE.LatheGeometry) found.push(mesh);
  });
  return found;
}

// Stem thickness by height, read from the model's first lathe mesh (the stem).
export function measureStem(model: THREE.Object3D): StemProfile | null {
  const stem = lathes(model)[0];
  if (!stem) return null;
  const profile = latheOutline(stem).filter(point => point[0] > 1e-4).map(([radius, height]) => [height, radius] as [number, number]);
  if (profile.length < 2) return null;
  profile.sort((a, b) => a[0] - b[0]);
  const top = profile[profile.length - 1][0];
  return {
    top,
    radiusAt(height) {
      const y = THREE.MathUtils.clamp(height, profile[0][0], top);
      for (let index = 1; index < profile.length; index++) {
        const [y0, r0] = profile[index - 1], [y1, r1] = profile[index];
        if (y <= y1) return y1 > y0 ? r0 + (r1 - r0) * (y - y0) / (y1 - y0) : r1;
      }
      return profile[profile.length - 1][1];
    },
  };
}

// Where to hold the mushroom and how thick the stem is under each finger (heldScale converts model units to hand units).
export function planGrip(model: THREE.Object3D, offsets: number[], heldScale: number, fallback: number): GripPlan {
  const stem = measureStem(model);
  if (!stem) return { grip: 0.07, radii: offsets.map(() => fallback), thumbRadius: fallback };
  // Lower-middle of the stem, but low enough on short stems that the fingers stay under the cap.
  // The cap (or a tall cap's rim) can start below the stem's top, so measure room under the lowest cap point.
  const capFloor = Math.min(stem.top, ...lathes(model).slice(1).map(mesh => Math.min(...latheOutline(mesh).filter(point => point[0] > 0.04).map(point => point[1]))));
  let grip = THREE.MathUtils.clamp(Math.min(stem.top * 0.45, capFloor - 0.13), -0.04, 0.13);
  // A stem shorter than the finger band is pinched: the index finger and thumb sit on it just under the cap and the lower
  // fingers curl loosely below the stem's foot instead of clenching it.
  const short = stem.top < 0.22;
  if (short) grip = Math.min(capFloor - 0.03, Math.max(stem.top * 0.6, stem.top - 0.05)) - offsets[0] / heldScale;
  return {
    grip,
    radii: offsets.map(offset => {
      const height = grip + offset / heldScale;
      return stem.radiusAt(height) * heldScale * (short && height < 0.01 ? 1.4 : 1);
    }),
    thumbRadius: stem.radiusAt(grip) * heldScale,
  };
}

// Signed distance (in the rig's units) from a world point to every lathe part of a held mushroom: stem, cap, ball.
export function createCollider(model: THREE.Object3D, rig: THREE.Object3D): Collider | null {
  const parts = lathes(model).map(mesh => ({ mesh, outline: latheOutline(mesh), inverse: new THREE.Matrix4(), scale: 1 }));
  if (!parts.length) return null;
  const local = new THREE.Vector3();
  let rigScale = 1;
  return {
    prepare() {
      rig.updateMatrixWorld(true);
      rigScale = new THREE.Vector3().setFromMatrixScale(rig.matrixWorld).x;
      for (const part of parts) {
        part.inverse.copy(part.mesh.matrixWorld).invert();
        part.scale = new THREE.Vector3().setFromMatrixScale(part.mesh.matrixWorld).x / rigScale;
      }
    },
    distance(world) {
      let best = Infinity;
      for (const part of parts) {
        local.copy(world).applyMatrix4(part.inverse);
        best = Math.min(best, signedDistance(part.outline, Math.hypot(local.x, local.z), local.y) * part.scale);
      }
      return best;
    },
  };
}

// Honey fungus grows in a fan of stems; the held view keeps one fruiting body so a hand can close on its stem.
export function tightenCluster(model: THREE.Object3D): void {
  if (model.children.length < 3 || !model.children.every(child => child.children.length > 0)) return;
  for (const body of [...model.children].slice(1)) model.remove(body);
}
