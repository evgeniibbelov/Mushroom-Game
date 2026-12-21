import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SavannaScenes } from './savanna-scenes';
import type { SceneName } from './savanna-scenes';
import type { Creature, SavannaField } from './savanna-life';
import type { SavannaKind } from './savanna-kinds';

const lake = { x: 0, z: 0, r: 20 };
const field: SavannaField = {
  ground: (x, z) => (Math.hypot(x - lake.x, z - lake.z) < lake.r ? -0.2 : 0), walkable: (x, z) => Math.hypot(x - lake.x, z - lake.z) > lake.r + 1 && Math.abs(x) < 400 && Math.abs(z) < 400,
  spot: () => ({ x: 120, z: 120 }), holeAt: (x, z) => (Math.hypot(x - lake.x, z - lake.z) < lake.r ? 0 : -1),
  shore: (random, _hole, reach) => { const a = random() * 6.28; return { x: Math.sin(a) * (lake.r - reach), z: Math.cos(a) * (lake.r - reach), face: 0 }; },
  trees: [], mounds: [], waterSurface: () => 0.2, holes: [{ x: 0, z: 0, rx: lake.r, rz: lake.r }],
};
/** The same lake with the real `shore` convention: `reach` is metres outside the waterline. */
const bank: SavannaField = { ...field, shore: (random, _hole, reach) => { const a = random() * 6.28; return { x: Math.sin(a) * (lake.r + reach), z: Math.cos(a) * (lake.r + reach), face: 0 }; } };
const counter = (seed: number) => { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };

let seq = 0;
function make(kind: SavannaKind, x: number, z: number, style: string, hole = 0): Creature {
  const group = { id: seq++, style, plan: { hole }, members: [], x, z, tx: x, tz: z, moveAt: 0 };
  const mesh = new THREE.Group();
  const c = { kind, animal: { kind, mesh, mood: 'idle', home: new THREE.Vector3() }, rig: { type: 'none' }, group, state: 'graze', timer: 0, x, z, y: 0, heading: 0, speed: 0, phase: 0, seed: seq, slot: { x: 1, z: 1 }, crouch: 0, elevation: 0, wantElevation: 0, jaw: 0, head: 0, headYaw: 0 } as unknown as Creature;
  return c;
}
const run = (director: SavannaScenes, world: { creatures: Creature[] }, seconds: number, viewer = new THREE.Vector3(60, 0, 60)) => {
  const sounds: string[] = [];
  for (let t = 0; t < seconds; t += 0.05) director.update(0.05, viewer, world, { sound: (_k: string, name: string) => { sounds.push(name); } } as never);
  return sounds;
};
const finite = (list: Creature[]) => list.every(c => Number.isFinite(c.x + c.z + c.heading + c.speed + c.elevation));

describe('savanna scenes', () => {
  const setups: Record<SceneName, () => Creature[]> = {
    'croc-fight': () => [make('cheetah', 70, 50, 'sentry'), make('crocodile-small', 5, 5, 'croc')],
    'giraffe-hunt': () => [make('lion', 80, 60, 'cat'), make('giraffe', 110, 80, 'browser')],
    'hyena-mob': () => [make('lioness', 80, 60, 'cat'), make('hyena', 100, 80, 'pack'), make('hyena', 102, 82, 'pack'), make('hyena', 104, 80, 'pack'), make('hyena', 106, 82, 'pack'), make('lion', 150, 100, 'cat')],
    'hyena-revenge': () => [make('lion', 80, 60, 'cat'), make('hyena', 110, 70, 'pack')],
    porcupine: () => [make('leopard', 80, 60, 'cat'), make('porcupine', 100, 70, 'grazer')],
    'hippo-croc': () => [make('hippo', 8, 0, 'wader'), make('crocodile', -8, 6, 'croc')],
    'hippo-rhino': () => [make('hippo', 8, 0, 'wader'), make('rhino', 60, -30, 'heavy')],
    'croc-ambush': () => [make('impala', 60, 40, 'grazer'), make('crocodile', -8, 6, 'croc')],
    'buffalo-croc': () => [make('buffalo', 70, 40, 'heavy'), make('crocodile', 30, 5, 'croc')],
  };
  for (const name of Object.keys(setups) as SceneName[]) {
    it(`${name} starts, ends and hands its actors back`, () => {
      const world = { creatures: setups[name]() }, director = new SavannaScenes(new THREE.Group(), field, counter(7));
      expect(director.begin(name, world, { x: 60, z: 60 })).toBe(true);
      expect(world.creatures.some(c => c.scene)).toBe(true);
      run(director, world, 200);
      expect(director.active).toBeNull();
      expect(world.creatures.every(c => !c.scene)).toBe(true);
      expect(finite(world.creatures)).toBe(true);
    });
  }

  it('does not begin without actors near the walker', () => {
    const world = { creatures: setups['giraffe-hunt']() }, director = new SavannaScenes(new THREE.Group(), field, counter(3));
    expect(director.begin('giraffe-hunt', world, { x: 900, z: 900 })).toBe(false);
    expect(director.begin('porcupine', world, { x: 60, z: 60 })).toBe(false);
  });

  it('giraffe hunt: the lion is flung and limps, the giraffe kicks', () => {
    const world = { creatures: setups['giraffe-hunt']() }, director = new SavannaScenes(new THREE.Group(), field, counter(5));
    director.begin('giraffe-hunt', world, { x: 60, z: 60 });
    const phases = new Set<string>(); let kicked = false, limped = false;
    for (let t = 0; t < 120 && director.active; t += 0.05) { director.update(0.05, new THREE.Vector3(60, 0, 60), world); phases.add(director.active?.phase ?? 'end'); if (world.creatures[1].scene?.kick) kicked = true; if (world.creatures[0].scene?.limp) limped = true; }
    expect([...phases]).toEqual(expect.arrayContaining(['stalk', 'chase', 'grab', 'kick', 'fling', 'limp']));
    expect(kicked && limped).toBe(true);
  });

  it('croc fight: each outcome plays, and a drowning leaves a stain', () => {
    for (const outcome of ['cat-wins', 'croc-wins', 'draw']) {
      const world = { creatures: setups['croc-fight']() }, director = new SavannaScenes(new THREE.Group(), field, counter(11));
      expect(director.begin('croc-fight', world, { x: 60, z: 60 }, outcome)).toBe(true);
      const seen = new Set<string>(); let stains = 0, hidden = false;
      for (let t = 0; t < 200 && director.active; t += 0.05) { director.update(0.05, new THREE.Vector3(60, 0, 60), world); seen.add(director.active?.phase ?? 'end'); stains = Math.max(stains, director.stains); if (world.creatures[0].scene?.hidden) hidden = true; }
      expect(seen.has(outcome === 'cat-wins' ? 'drag' : outcome === 'croc-wins' ? 'drown' : 'part')).toBe(true);
      expect(stains > 0).toBe(outcome === 'croc-wins');
      expect(hidden).toBe(outcome === 'croc-wins');
      expect(world.creatures.every(c => !c.scene && c.animal.mesh.visible)).toBe(true);
    }
  });

  it('hippo croc: the crocodile is bitten, tossed, floats, sinks, and the lake is left with a stain', () => {
    const world = { creatures: setups['hippo-croc']() }, director = new SavannaScenes(new THREE.Group(), bank, counter(13));
    expect(director.begin('hippo-croc', world, { x: 60, z: 60 })).toBe(true);
    const seen = new Set<string>(); let stains = 0, splashes = 0, high = 0, bent = false, hidden = false;
    for (let t = 0; t < 120 && director.active; t += 0.05) {
      director.update(0.05, new THREE.Vector3(60, 0, 60), world); seen.add(director.active?.phase ?? 'end'); stains = Math.max(stains, director.stains); splashes = Math.max(splashes, director.splashCount);
      const tag = world.creatures[1].scene; if (tag) { high = Math.max(high, tag.lift ?? 0); if (tag.bend) bent = true; if (tag.hidden) hidden = true; }
    }
    expect([...seen]).toEqual(expect.arrayContaining(['stalk', 'chase', 'seize', 'crush', 'toss', 'float', 'sink']));
    expect(stains > 0 && splashes > 0 && bent && hidden).toBe(true);
    expect(high).toBeGreaterThan(2);
    expect(world.creatures.every(c => !c.scene && c.animal.mesh.visible)).toBe(true);
  });

  it('hippo rhino: they lock heads, the rhino tries to toss, loses and is driven off while the hippo returns to the water', () => {
    const world = { creatures: setups['hippo-rhino']() }, director = new SavannaScenes(new THREE.Group(), bank, counter(21));
    expect(director.begin('hippo-rhino', world, { x: 60, z: 60 })).toBe(true);
    const seen = new Set<string>(); let tossed = false, bit = false, minGap = Infinity;
    for (let t = 0; t < 160 && director.active; t += 0.05) {
      director.update(0.05, new THREE.Vector3(60, 0, 60), world); seen.add(director.active?.phase ?? 'end');
      if (director.active?.phase === 'clash') { minGap = Math.min(minGap, Math.hypot(world.creatures[0].x - world.creatures[1].x, world.creatures[0].z - world.creatures[1].z)); if (world.creatures[0].scene?.lift) tossed = true; if ((world.creatures[0].scene?.jaw ?? 0) > 0.8) bit = true; }
    }
    expect([...seen]).toEqual(expect.arrayContaining(['approach', 'face', 'clash', 'drive', 'return']));
    expect(tossed && bit).toBe(true);
    expect(minGap).toBeLessThan(3.5);
    expect(director.active).toBeNull();
    expect(world.creatures.every(c => !c.scene)).toBe(true);
    expect(world.creatures.every(c => Number.isFinite(c.x + c.z))).toBe(true);
  });

  it('croc ambush: each outcome plays through to the end and hands the actors back', () => {
    const want: Record<string, string[]> = { drown: ['drink', 'lunge', 'grab', 'drag', 'roll', 'eat'], escape: ['drink', 'lunge', 'grab', 'break'], miss: ['drink', 'lunge', 'snap'] };
    for (const outcome of Object.keys(want)) {
      const world = { creatures: setups['croc-ambush']() }, director = new SavannaScenes(new THREE.Group(), bank, counter(17));
      expect(director.begin('croc-ambush', world, { x: 60, z: 60 }, outcome)).toBe(true);
      const seen = new Set<string>(); let hidden = false, stains = 0;
      for (let t = 0; t < 200 && director.active; t += 0.05) { director.update(0.05, new THREE.Vector3(60, 0, 60), world); seen.add(director.active?.phase ?? 'end'); stains = Math.max(stains, director.stains); if (world.creatures[0].scene?.hidden) hidden = true; }
      expect([...seen]).toEqual(expect.arrayContaining(want[outcome]));
      expect(hidden).toBe(outcome === 'drown');
      expect(stains > 0).toBe(outcome !== 'miss');
      expect(director.active).toBeNull();
      expect(world.creatures.every(c => !c.scene && c.animal.mesh.visible && Number.isFinite(c.x + c.z + c.elevation))).toBe(true);
    }
  });

  it('buffalo croc: the buffalo tosses the crocodile, or the crocodile slips away', () => {
    for (const outcome of ['toss', 'slip']) {
      const world = { creatures: setups['buffalo-croc']() }, director = new SavannaScenes(new THREE.Group(), bank, counter(19));
      expect(director.begin('buffalo-croc', world, { x: 60, z: 60 }, outcome)).toBe(true);
      const seen = new Set<string>(); let high = 0;
      for (let t = 0; t < 200 && director.active; t += 0.05) { director.update(0.05, new THREE.Vector3(60, 0, 60), world); seen.add(director.active?.phase ?? 'end'); high = Math.max(high, world.creatures[1].scene?.lift ?? 0); }
      expect([...seen]).toEqual(expect.arrayContaining(outcome === 'toss' ? ['charge', 'gore', 'toss', 'land'] : ['charge', 'stop']));
      expect(high > 1).toBe(outcome === 'toss');
      expect(director.active).toBeNull();
      expect(world.creatures.every(c => !c.scene && Number.isFinite(c.x + c.z))).toBe(true);
    }
  });

  it('hyena revenge: the hyena is crippled, lies dying, then the scene ends', () => {
    const world = { creatures: setups['hyena-revenge']() }, director = new SavannaScenes(new THREE.Group(), field, counter(9));
    director.begin('hyena-revenge', world, { x: 60, z: 60 });
    const seen = new Set<string>(); let drag = false;
    for (let t = 0; t < 150 && director.active; t += 0.05) { director.update(0.05, new THREE.Vector3(60, 0, 60), world); seen.add(director.active?.phase ?? 'end'); if (world.creatures[1].scene?.drag) drag = true; }
    expect([...seen]).toEqual(expect.arrayContaining(['chase', 'seize', 'crippled', 'strangle', 'leave']));
    expect(drag).toBe(true);
  });

  it('the director starts scenes by itself after its cooldown, then waits minutes', () => {
    const world = { creatures: setups['giraffe-hunt']() }, director = new SavannaScenes(new THREE.Group(), field, counter(2));
    run(director, world, 130);
    expect(director.completed + (director.active ? 1 : 0)).toBeGreaterThan(0);
    run(director, world, 400);
    expect(director.completed).toBeLessThan(5);
  });

  it('aborts when the walker blunders into the scene', () => {
    const world = { creatures: setups['giraffe-hunt']() }, director = new SavannaScenes(new THREE.Group(), field, counter(4));
    director.begin('giraffe-hunt', world, { x: 60, z: 60 });
    director.update(0.05, new THREE.Vector3(80, 0, 60), world);
    expect(director.active).toBeNull();
    expect(world.creatures.every(c => !c.scene)).toBe(true);
  });
});
