import * as THREE from 'three';

/** Frees the GPU copies of everything under `root`: geometries, materials and the textures they use. Harmless on something still shared, which simply uploads again on its next draw. */
export function disposeTree(root: THREE.Object3D): void {
  root.traverse(object => {
    const mesh = object as THREE.Mesh;
    mesh.geometry?.dispose();
    if ((object as THREE.InstancedMesh).isInstancedMesh) (object as THREE.InstancedMesh).dispose();
    if (mesh.material) disposeMaterials(mesh.material);
  });
}

export function disposeMaterials(material: THREE.Material | THREE.Material[]): void {
  for (const item of Array.isArray(material) ? material : [material]) {
    for (const value of Object.values(item)) if (value && (value as THREE.Texture).isTexture) (value as THREE.Texture).dispose();
    item.dispose();
  }
}

/** Drops a loaded mesh source (geometry and material) so the memory can be reclaimed. */
export function disposeSource(source: { geometry?: THREE.BufferGeometry; material?: THREE.Material | THREE.Material[] } | undefined): void {
  source?.geometry?.dispose();
  if (source?.material) disposeMaterials(source.material);
}
