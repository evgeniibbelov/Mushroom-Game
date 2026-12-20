/**
 * Many animals of one kind are skinned the same way: the same mesh, the same size, the same bone layout. Their geometry (positions, normals, UVs, skin
 * indices and weights) is then identical, so it is built once per `owner` (the scan the animals are made from) and `key` and shared by all of them; only the
 * bones and the skeleton belong to the individual animal. The cache is held weakly by `owner`, so it goes with the scan when a biome's meshes are unloaded.
 */
const caches = new WeakMap<object, Map<string, unknown>>();

export function shared<T>(owner: object, key: string, build: () => T): T {
  let cache = caches.get(owner);
  if (!cache) { cache = new Map(); caches.set(owner, cache); }
  if (!cache.has(key)) cache.set(key, build());
  return cache.get(key) as T;
}
