import * as THREE from 'three';
import type { BerrySpecies, PlantBuilder } from './berries';

/**
 * Wild fruit of the three open biomes, gathered into the same berry basket as the forest's berries:
 * the desert (caper, prickly pear, goji), the savanna (tsamma melon, num-num, buffalo thorn) and the steppe (steppe cherry, dog rose, blackthorn).
 * Sizes are field measurements in metres; every kind here is edible.
 */
export type DryKind = 'caper' | 'pricklypear' | 'goji' | 'tsamma' | 'numnum' | 'buffalothorn' | 'steppecherry' | 'dogrose' | 'blackthorn';
export const dryKinds: readonly DryKind[] = ['caper', 'pricklypear', 'goji', 'tsamma', 'numnum', 'buffalothorn', 'steppecherry', 'dogrose', 'blackthorn'];
export type DryZone = 'desert' | 'savanna' | 'steppe';

export const drySpecies: Record<DryKind, BerrySpecies> = {
  caper: { english: 'Caper bush', russian: 'Каперсы', latin: 'Capparis spinosa', edible: true, berry: '#7d9648', leaf: '#6f9a58', leafStyle: 'oval', shape: 'round', stretch: 1.55, marks: ['stalk', 'crown'], patches: 10, plants: [2, 3], berries: [4, 8], size: 0.0105, grams: 3, reach: 0.34, centre: 0.14, spacing: 5, roughness: 0.5, habitats: ['desert'] },
  pricklypear: { english: 'Prickly pear', russian: 'Опунция', latin: 'Opuntia ficus-indica', edible: true, berry: '#a8203f', leaf: '#6f9a4a', leafStyle: 'lance', shape: 'round', stretch: 1.4, upright: true, bloom: { color: '#d9822c', amount: 0.4 }, marks: ['scar', 'glochids'], patches: 9, plants: [1, 2], berries: [3, 6], sizes: [{ chance: 0.4, grow: 0.8 }, { chance: 0.38, grow: 1.5 }, { chance: 0.22, grow: 2.4 }], size: 0.02, grams: 70, reach: 0.4, centre: 0.3, spacing: 8, roughness: 0.55, habitats: ['desert'] },
  goji: { english: 'Goji (wolfberry)', russian: 'Дереза (годжи)', latin: 'Lycium barbarum', edible: true, berry: '#d5311d', leaf: '#85a763', leafStyle: 'lance', shape: 'round', stretch: 1.6, marks: ['calyx'], patches: 7, plants: [3, 4], berries: [8, 14], size: 0.0058, grams: 1.2, reach: 0.4, centre: 0.3, spacing: 5, roughness: 0.3, habitats: ['desert'] },
  tsamma: { english: 'Tsamma melon', russian: 'Тсама (дикий арбуз)', latin: 'Citrullus amarus', edible: true, berry: '#a9c46c', leaf: '#5f8f3a', leafStyle: 'lobed', shape: 'round', stretch: 0.95, stripes: { count: 10, color: '#4c7a2e', amount: 0.85 }, marks: ['stalk'], patches: 16, plants: [2, 3], berries: [2, 4], size: 0.04, grams: 150, reach: 0.4, centre: 0.06, spacing: 5, roughness: 0.4, habitats: ['savanna'] },
  numnum: { english: 'Num-num', russian: 'Карисса (нум-нум)', latin: 'Carissa bispinosa', edible: true, berry: '#b1172b', leaf: '#4f8a3f', leafStyle: 'oval', shape: 'round', stretch: 1.25, marks: ['calyx'], patches: 12, plants: [2, 3], berries: [5, 9], size: 0.0105, grams: 6, reach: 0.4, centre: 0.3, spacing: 5, roughness: 0.28, habitats: ['savanna'] },
  buffalothorn: { english: 'Buffalo thorn', russian: 'Зизифус (саванная ююба)', latin: 'Ziziphus mucronata', edible: true, berry: '#8c3a1c', leaf: '#5d9444', leafStyle: 'oval', shape: 'round', stretch: 0.95, marks: ['stalk', 'crown'], patches: 12, plants: [2, 4], berries: [6, 11], size: 0.0085, grams: 3, reach: 0.4, centre: 0.32, spacing: 5, roughness: 0.4, habitats: ['savanna'] },
  steppecherry: { english: 'Steppe cherry', russian: 'Вишня степная', latin: 'Prunus fruticosa', edible: true, berry: '#721024', leaf: '#4f8a3a', leafStyle: 'serrate', shape: 'round', stretch: 0.92, marks: ['stalk'], patches: 10, plants: [3, 4], berries: [8, 13], size: 0.0078, grams: 3, reach: 0.45, centre: 0.4, spacing: 6, roughness: 0.2, habitats: ['steppe'] },
  dogrose: { english: 'Dog rose', russian: 'Шиповник', latin: 'Rosa canina', edible: true, berry: '#d2301c', leaf: '#4e8a3c', leafStyle: 'serrate', shape: 'round', stretch: 1.3, marks: ['stalk', 'sepals'], patches: 10, plants: [3, 4], berries: [6, 11], size: 0.0085, grams: 3, reach: 0.45, centre: 0.4, spacing: 6, roughness: 0.3, habitats: ['steppe'] },
  blackthorn: { english: 'Blackthorn (sloe)', russian: 'Терн', latin: 'Prunus spinosa', edible: true, berry: '#29304d', leaf: '#4a7a38', leafStyle: 'serrate', shape: 'round', stretch: 0.95, bloom: { color: '#9aa6c8', amount: 0.55 }, marks: ['stalk'], patches: 10, plants: [3, 5], berries: [8, 14], size: 0.0085, grams: 4, reach: 0.42, centre: 0.35, spacing: 6, roughness: 0.55, habitats: ['steppe'] },
};

export const dryZoneOf = (kind: DryKind): DryZone => drySpecies[kind].habitats[0] as DryZone;

const TAU = Math.PI * 2;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function coloured(geometry: THREE.BufferGeometry, color: THREE.Color, shade = 1): THREE.BufferGeometry {
  const out = geometry.index ? geometry.toNonIndexed() : geometry, count = out.getAttribute('position').count, values = new Float32Array(count * 3);
  for (let index = 0; index < count; index++) values.set([color.r * shade, color.g * shade, color.b * shade], index * 3);
  out.setAttribute('color', new THREE.BufferAttribute(values, 3));
  return out;
}

/** A thorn: a thin cone of bark colour pointing along `direction` from `at`. */
function thorn(plant: PlantBuilder, at: THREE.Vector3, direction: THREE.Vector3, length: number, color = '#6a5a3a'): void {
  const cone = new THREE.ConeGeometry(length * 0.12, length, 3).toNonIndexed();
  cone.translate(0, length / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), direction.clone().normalize())).translate(at.x, at.y, at.z);
  plant.stems.push(coloured(cone, new THREE.Color(color)));
}

/** A flattened ellipsoid pad (a cactus segment or a melon-leaf-like plate), standing on its edge with its face turned by `yaw`. */
function pad(plant: PlantBuilder, centre: THREE.Vector3, width: number, height: number, yaw: number, lean: number, color: THREE.Color): void {
  const geometry = new THREE.SphereGeometry(1, 12, 9).toNonIndexed();
  geometry.scale(width, height, 0.015).rotateZ(lean).rotateY(yaw).translate(centre.x, centre.y, centre.z);
  plant.stems.push(coloured(geometry, color, 0.9 + Math.abs(Math.sin(centre.x * 97 + centre.y * 31 + centre.z * 53)) * 0.15));
}

/** Builds the plant of one kind into `plant`; `random` is the template's own deterministic sequence. */
export function buildDryPlant(kind: DryKind, plant: PlantBuilder, random: () => number, variant = 0): void {
  const around = (index: number, count: number) => (index / count) * TAU + (random() - 0.5) * 0.5;
  const hang = () => new THREE.Quaternion().setFromEuler(new THREE.Euler((random() - 0.5) * 0.5, random() * TAU, (random() - 0.5) * 0.5));
  const lying = () => new THREE.Quaternion().setFromEuler(new THREE.Euler(0, random() * TAU, 0));
  const flipped = () => new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI + (random() - 0.5) * 0.3, random() * TAU, (random() - 0.5) * 0.3));
  if (kind === 'caper') {
    // A sprawling grey-green cushion: trailing stems studded with round leaves; each fruit hangs on a long stalk below the leaf axil.
    for (let run = 0; run < 8; run++) {
      const angle = around(run, 8), length = 0.28 + random() * 0.2;
      let at = v(0, 0.05, 0);
      for (let step = 1; step <= 6; step++) {
        const bend = angle + Math.sin(step * 1.1 + run) * 0.3, f = step / 6;
        const next = at.clone().add(v(Math.cos(bend) * length / 6, 0.03 * Math.sin(f * Math.PI) - 0.004, Math.sin(bend) * length / 6));
        plant.stem(at, next, 0.0018 * (1.2 - f * 0.5), '#8a7a52');
        plant.leaf(next, 0.02, bend + 1.4, 0.15 + random() * 0.2, 1.05); plant.leaf(next, 0.02, bend - 1.4, 0.15 + random() * 0.2, 1.05);
        if (step >= 2 && step % 2 === 0) { const hung = next.clone().add(v(0.004, -0.045, 0.004)); plant.stem(next, hung.clone().setY(hung.y + 0.012), 0.0007, '#9aa070'); plant.berry(hung, hang()); }
        at = next;
      }
    }
  } else if (kind === 'pricklypear') {
    // A tree-like cactus: a woody trunk carrying branching chains of flat pads, each pad bearing daughter pads on its rim and a crown of red fruit.
    // Three sizes (variant 0 small, 1 medium, 2 large) with more pads, a taller trunk and far more fruit as the plant grows.
    const count = [5, 13, 28][variant] ?? 5, trunk = [0, 0.18, 0.4][variant] ?? 0, green = new THREE.Color('#6f9a4a');
    type Pad = { at: THREE.Vector3; axis: THREE.Vector3; side: THREE.Vector3; w: number; h: number; children: number };
    const pads: Pad[] = [];
    const make = (base: THREE.Vector3, axis: THREE.Vector3, w: number, h: number): Pad => {
      const up = axis.clone().normalize(), side = v(Math.cos(random() * TAU), 0, Math.sin(random() * TAU)).sub(up.clone().multiplyScalar(0)).cross(up).normalize();
      return { at: base.clone().add(up.clone().multiplyScalar(h * 0.85)), axis: up, side, w, h, children: 0 };
    };
    const top = v(0, trunk, 0);
    if (trunk > 0) {
      plant.stem(v(0, 0, 0), top, 0.014 + trunk * 0.08, '#7a6548');
      plant.stem(v(0, trunk * 0.5, 0), v(0.02, trunk * 0.5 + 0.03, 0.02), 0.004, '#7a6548');
    }
    // Main pads: one for a small plant, several fanned out of the trunk top on a larger one.
    const mains = variant === 0 ? 1 : variant === 1 ? 2 : 4;
    for (let main = 0; main < mains && pads.length < count; main++) {
      const angle = (main / mains) * TAU + random() * 0.6, tilt = mains === 1 ? 0.12 : 0.45 + random() * 0.25;
      const axis = v(Math.cos(angle) * Math.sin(tilt), Math.cos(tilt), Math.sin(angle) * Math.sin(tilt));
      const base = top.clone().add(v(Math.cos(angle) * 0.02, 0.01, Math.sin(angle) * 0.02));
      if (trunk > 0) plant.stem(top, base.clone().add(axis.clone().multiplyScalar(0.05)), 0.016 + trunk * 0.03, '#7a6548');
      pads.push(make(base, axis, 0.085 + random() * 0.02, 0.115 + random() * 0.025));
    }
    // Each further pad grows from the upper rim of an earlier one, leaning away from the centre; young pads are preferred as parents so the crown spreads.
    while (pads.length < count) {
      const pool = pads.filter(pad => pad.children < 3), parent = pool[Math.max(0, pool.length - 1 - Math.floor(random() * random() * pool.length))] ?? pads[pads.length - 1];
      const along = (random() - 0.5) * 1.3, rim = parent.at.clone().add(parent.axis.clone().multiplyScalar(parent.h * 0.9)).add(parent.side.clone().multiplyScalar(along * parent.w * 0.8));
      const out = v(rim.x - 0, 0, rim.z).length() > 0.02 ? v(rim.x, 0, rim.z).normalize() : v(Math.cos(random() * TAU), 0, Math.sin(random() * TAU));
      const spread = Math.hypot(rim.x, rim.z), limit = 0.22 + count * 0.012;
      const axis = parent.axis.clone().multiplyScalar(0.6).add(out.multiplyScalar(spread > limit ? -0.5 : 0.3)).add(v(0, 0.45, 0)).add(parent.side.clone().multiplyScalar((random() - 0.5) * 0.7)).normalize();
      if (axis.y < 0.3) { axis.y = 0.3; axis.normalize(); }
      parent.children++;
      pads.push(make(rim.clone().sub(parent.axis.clone().multiplyScalar(0.01)), axis, 0.07 + random() * 0.02, 0.095 + random() * 0.03));
    }
    pads.forEach((item, index) => {
      const normal = item.side.clone().cross(item.axis).normalize(), basis = new THREE.Matrix4().makeBasis(item.side, item.axis, normal);
      const geometry = new THREE.SphereGeometry(1, 12, 9).toNonIndexed();
      geometry.scale(item.w, item.h, 0.016).applyMatrix4(basis).translate(item.at.x, item.at.y, item.at.z);
      plant.stems.push(coloured(geometry, green, 0.88 + Math.abs(Math.sin(item.at.x * 97 + item.at.y * 31 + item.at.z * 53)) * 0.16));
      // Tufts of pale spines scattered over both faces.
      for (let spine = 0; spine < 7; spine++) {
        const u = (random() - 0.5) * 1.5, w = (random() - 0.5) * 1.5, face = random() < 0.5 ? 1 : -1;
        const local = item.side.clone().multiplyScalar(u * item.w * 0.8).add(item.axis.clone().multiplyScalar(w * item.h * 0.75)).add(normal.clone().multiplyScalar(face * 0.017));
        thorn(plant, item.at.clone().add(local), normal.clone().multiplyScalar(face).add(item.axis.clone().multiplyScalar(0.4)), 0.012, '#e8dcae');
      }
      // Fruit crown the upper rim of every pad but the first of a plant: more on the bigger pads of an older tree.
      if (index >= 1) {
        const fruits = pads.length < 8 ? 2 : 1 + (index % 3);
        for (let fruit = 0; fruit < fruits; fruit++) {
          const along = (fruit - (fruits - 1) / 2) * 0.6 + (random() - 0.5) * 0.15;
          const rimPoint = item.at.clone().add(item.axis.clone().multiplyScalar(item.h * (0.9 - Math.abs(along) * 0.18))).add(item.side.clone().multiplyScalar(along * item.w * 0.85));
          plant.berry(rimPoint.add(item.axis.clone().multiplyScalar(0.022)).add(normal.clone().multiplyScalar((random() - 0.5) * 0.02)), flipped());
        }
      }
      if (index >= 2 && index % 3 === 0) plant.leaf(item.at.clone().add(item.axis.clone().multiplyScalar(item.h * 0.9)), 0.006, random() * TAU, 0.9, 2.2);
    });
  } else if (kind === 'goji') {
    // Thorny grey canes that arch out and droop, with clusters of narrow leaves and scarlet berries hanging along the outer half.
    for (let cane = 0; cane < 7; cane++) {
      const angle = around(cane, 7), peak = 0.4 + random() * 0.18, reach = 0.35 + random() * 0.2;
      const points = [v(0, 0, 0), v(Math.cos(angle) * reach * 0.2, peak * 0.62, Math.sin(angle) * reach * 0.2), v(Math.cos(angle) * reach * 0.6, peak, Math.sin(angle) * reach * 0.6), v(Math.cos(angle) * reach, peak * 0.72, Math.sin(angle) * reach), v(Math.cos(angle) * reach * 1.25, peak * 0.4, Math.sin(angle) * reach * 1.25)];
      for (let step = 0; step < 4; step++) {
        plant.stem(points[step], points[step + 1], 0.0034 * (1 - step * 0.2), '#a3a08a');
        for (let node = 0; node < 3; node++) {
          const f = (node + 1) / 3, at = points[step].clone().lerp(points[step + 1], f), spin = random() * TAU;
          for (let tuft = 0; tuft < 3; tuft++) plant.leaf(at, 0.011, spin + tuft * 2.1, 0.35 + random() * 0.4, 2.8);
          if (step >= 1 && random() < 0.85) { const hung = at.clone().add(v(Math.cos(spin) * 0.01, -0.03, Math.sin(spin) * 0.01)); plant.stem(at, hung.clone().setY(hung.y + 0.008), 0.0006, '#a8b080'); plant.berry(hung, hang()); }
          if (random() < 0.4) thorn(plant, at, v(Math.cos(spin), 0.2, Math.sin(spin)), 0.02, '#8a8470');
        }
      }
    }
  } else if (kind === 'tsamma') {
    // Vines creeping over bare ground with deeply lobed leaves; the round striped melons lie where the vine touches the soil.
    for (let run = 0; run < 6; run++) {
      const angle = around(run, 6), length = 0.45 + random() * 0.3;
      let at = v(0, 0.012, 0);
      for (let step = 1; step <= 8; step++) {
        const bend = angle + Math.sin(step * 0.9 + run * 2) * 0.35, next = at.clone().add(v(Math.cos(bend) * length / 8, (random() - 0.5) * 0.004, Math.sin(bend) * length / 8));
        next.y = Math.max(0.01, next.y);
        plant.stem(at, next, 0.0022, '#7d9a58');
        const stalk = next.clone().add(v(Math.cos(bend + 1.5) * 0.035, 0.03, Math.sin(bend + 1.5) * 0.035));
        plant.stem(next, stalk, 0.0012, '#8aa062'); plant.leaf(stalk, 0.042, bend + 1.5, 0.1 + random() * 0.15, 1.0);
        at = next;
      }
    }
    for (let melon = 0; melon < 6; melon++) {
      const angle = around(melon, 6), reach = 0.1 + random() * 0.3;
      plant.berry(v(Math.cos(angle) * reach, 0.04, Math.sin(angle) * reach), lying());
    }
  } else if (kind === 'numnum') {
    // A dense, rounded, thorny shrub of forked branches: glossy leaves in opposite pairs and red plum-like fruit at the twig ends.
    for (let stem = 0; stem < 9; stem++) {
      const angle = around(stem, 9), lean = 0.05 + random() * 0.12, height = 0.4 + random() * 0.22, top = v(Math.cos(angle) * lean, height, Math.sin(angle) * lean);
      plant.stem(v(0, 0, 0), top, 0.0036, '#6a5a44');
      for (let fork = 0; fork < 3; fork++) {
        const t = 0.5 + fork * 0.2, at = v(top.x * t, top.y * t, top.z * t), turn = angle + (fork - 1) * 1.1 + random() * 0.5;
        const end = at.clone().add(v(Math.cos(turn) * 0.1, 0.07 + random() * 0.05, Math.sin(turn) * 0.1));
        plant.stem(at, end, 0.0018, '#6f6a4a');
        thorn(plant, at, v(Math.cos(turn + 0.8), 0.4, Math.sin(turn + 0.8)), 0.03, '#7a6a48'); thorn(plant, at, v(Math.cos(turn - 0.8), 0.4, Math.sin(turn - 0.8)), 0.03, '#7a6a48');
        for (let node = 1; node <= 4; node++) {
          const point = at.clone().lerp(end, node / 4), spin = turn + node * 1.9;
          plant.leaf(point, 0.013, spin, 0.3 + random() * 0.3, 1.3); plant.leaf(point, 0.013, spin + Math.PI, 0.3 + random() * 0.3, 1.3);
        }
        if (random() < 0.9) { const hung = end.clone().add(v(0, -0.02, 0)); plant.stem(end, hung.clone().setY(hung.y + 0.008), 0.001, '#7a6a48'); plant.berry(hung, hang()); }
        if (random() < 0.7) { const hung = at.clone().lerp(end, 0.6).add(v(0.01, -0.025, 0.01)); plant.berry(hung, hang()); }
      }
    }
  } else if (kind === 'buffalothorn') {
    // Zig-zag twigs, each bend carrying a pair of thorns and a three-veined glossy leaf; the round red-brown fruit hang from the bends.
    for (let stem = 0; stem < 6; stem++) {
      const angle = around(stem, 6), lean = 0.06 + random() * 0.1;
      let at = v(0, 0, 0);
      for (let bend = 1; bend <= 5; bend++) {
        const sway = angle + (bend % 2 ? 0.6 : -0.6), next = at.clone().add(v(Math.cos(sway) * lean * 0.7, 0.1 + random() * 0.04, Math.sin(sway) * lean * 0.7));
        plant.stem(at, next, 0.0032 * (1 - bend * 0.1), '#7a6048');
        const spin = angle + bend * 2.4;
        plant.leaf(next, 0.016, spin, 0.3 + random() * 0.3, 1.35); plant.leaf(next, 0.016, spin + 2.6, 0.3 + random() * 0.3, 1.35);
        thorn(plant, next, v(Math.cos(spin + 1.5), 0.1, Math.sin(spin + 1.5)), 0.016, '#8a7a5a');
        if (bend >= 2) { const hung = next.clone().add(v(Math.cos(spin) * 0.012, -0.022, Math.sin(spin) * 0.012)); plant.stem(next, hung.clone().setY(hung.y + 0.008), 0.0008, '#8a6a48'); plant.berry(hung, hang()); }
        at = next;
      }
    }
  } else if (kind === 'steppecherry') {
    // A low many-stemmed bush of upright, red-brown shoots; fruit hang in twos and threes on slender stalks among toothed leaves.
    for (let stem = 0; stem < 8; stem++) {
      const angle = around(stem, 8), lean = 0.06 + random() * 0.14, height = 0.55 + random() * 0.3, top = v(Math.cos(angle) * lean, height, Math.sin(angle) * lean);
      plant.stem(v(0, 0, 0), top, 0.0036, '#6b4a3c');
      for (let twig = 0; twig < 4; twig++) {
        const t = 0.4 + twig * 0.15, at = v(top.x * t, top.y * t, top.z * t), turn = random() * TAU;
        const end = at.clone().add(v(Math.cos(turn) * 0.09, 0.04 + random() * 0.04, Math.sin(turn) * 0.09));
        plant.stem(at, end, 0.0014, '#7a5a48');
        for (let node = 1; node <= 4; node++) {
          const point = at.clone().lerp(end, node / 4), spin = turn + node * 2.2;
          plant.leaf(point, 0.016, spin, 0.3 + random() * 0.3, 1.8);
          if (node >= 2 && random() < 0.85) for (let cherry = 0; cherry < 1 + (node % 2); cherry++) {
            const hung = point.clone().add(v(Math.cos(spin + cherry) * 0.01, -0.028, Math.sin(spin + cherry) * 0.01));
            plant.stem(point, hung.clone().setY(hung.y + 0.007), 0.0005, '#9aa060'); plant.berry(hung, hang());
          }
        }
      }
    }
  } else if (kind === 'dogrose') {
    // Arching green canes armed with hooked prickles, leaves of toothed leaflets, and scarlet hips hanging in small clusters.
    for (let cane = 0; cane < 6; cane++) {
      const angle = around(cane, 6), peak = 0.55 + random() * 0.3, reach = 0.4 + random() * 0.3;
      const points = [v(0, 0, 0), v(Math.cos(angle) * reach * 0.15, peak * 0.7, Math.sin(angle) * reach * 0.15), v(Math.cos(angle) * reach * 0.55, peak, Math.sin(angle) * reach * 0.55), v(Math.cos(angle) * reach, peak * 0.7, Math.sin(angle) * reach), v(Math.cos(angle) * reach * 1.3, peak * 0.35, Math.sin(angle) * reach * 1.3)];
      for (let step = 0; step < 4; step++) {
        plant.stem(points[step], points[step + 1], 0.0038 * (1 - step * 0.2), '#7a8a4a');
        for (let node = 0; node < 3; node++) {
          const f = (node + 1) / 3, at = points[step].clone().lerp(points[step + 1], f), spin = random() * TAU;
          thorn(plant, at, v(Math.cos(spin), -0.2, Math.sin(spin)), 0.014, '#9a4a38');
          for (let leaflet = 0; leaflet < 5; leaflet++) plant.leaf(at.clone().add(v(Math.cos(spin) * 0.012 * (leaflet % 3), 0.002 * leaflet, Math.sin(spin) * 0.012 * (leaflet % 3))), 0.0125, spin + (leaflet - 2) * 0.5, 0.25 + random() * 0.3, 1.4);
          if (step >= 1 && random() < 0.8) for (let hip = 0; hip < 1 + Math.floor(random() * 2); hip++) {
            const hung = at.clone().add(v(Math.cos(spin + hip * 1.4) * 0.014, -0.032, Math.sin(spin + hip * 1.4) * 0.014));
            plant.stem(at, hung.clone().setY(hung.y + 0.01), 0.0008, '#8a9a58'); plant.berry(hung, hang());
          }
        }
      }
    }
  } else {
    // Blackthorn: a tangle of dark, thorn-tipped twigs set at sharp angles, small toothed leaves, and bloomy blue-black sloes on short stalks.
    for (let stem = 0; stem < 9; stem++) {
      const angle = around(stem, 9), lean = 0.05 + random() * 0.1;
      let at = v(0, 0, 0), heading = angle;
      for (let bend = 1; bend <= 5; bend++) {
        heading += (bend % 2 ? 0.7 : -0.7) + (random() - 0.5) * 0.3;
        const next = at.clone().add(v(Math.cos(heading) * lean * 0.8, 0.09 + random() * 0.05, Math.sin(heading) * lean * 0.8));
        plant.stem(at, next, 0.003 * (1 - bend * 0.12), '#3a2c28');
        const spin = heading + 1.6;
        plant.leaf(next, 0.0125, spin, 0.3 + random() * 0.3, 1.5); plant.leaf(next, 0.0125, spin + 2.8, 0.3 + random() * 0.3, 1.5);
        thorn(plant, next, v(Math.cos(heading), 0.35, Math.sin(heading)), 0.026, '#3a2c28');
        if (bend >= 2) for (let sloe = 0; sloe < 2; sloe++) {
          const hung = next.clone().add(v(Math.cos(spin + sloe * 2) * 0.012, -0.014 - sloe * 0.006, Math.sin(spin + sloe * 2) * 0.012));
          plant.stem(next, hung.clone().setY(hung.y + 0.005), 0.0007, '#4a3a30'); plant.berry(hung, hang());
        }
        at = next;
      }
    }
  }
}

/** The fruit's small extras (stalk stub, flower scar, sepals, glochids), drawn into a fruit of unit radius whose stalk end is up and whose flower end is down. */
export function buildDryFruitMarks(species: BerrySpecies, random: () => number): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [], stretch = species.stretch ?? 1, base = new THREE.Color(species.berry);
  const paint = (geometry: THREE.BufferGeometry, color: THREE.ColorRepresentation) => coloured(geometry, new THREE.Color(color));
  for (const mark of species.marks ?? []) {
    if (mark === 'stalk') parts.push(paint(new THREE.CylinderGeometry(0.07, 0.09, 0.38, 5).toNonIndexed().translate(0, stretch + 0.1, 0), '#6a5a38'));
    else if (mark === 'crown') parts.push(paint(new THREE.TorusGeometry(0.22, 0.06, 5, 5).toNonIndexed().rotateX(Math.PI / 2).translate(0, -stretch * 0.97, 0), base.clone().multiplyScalar(0.35)));
    else if (mark === 'scar') parts.push(paint(new THREE.CircleGeometry(0.5, 8).toNonIndexed().rotateX(Math.PI / 2).translate(0, -stretch * 0.93, 0), base.clone().multiplyScalar(0.45)));
    else if (mark === 'calyx' || mark === 'sepals') {
      const bottom = mark === 'sepals', y = bottom ? -stretch * 0.92 : stretch * 0.86, points = 5;
      for (let index = 0; index < points; index++) {
        const sepal = new THREE.ConeGeometry(0.16, 0.7, 3).toNonIndexed().translate(0, 0.35, 0).rotateZ(bottom ? -(Math.PI / 2 + 0.5) : Math.PI / 2 - 0.55).rotateY((index / points) * TAU + random() * 0.2).translate(0, y, 0);
        parts.push(paint(sepal, bottom ? '#5a4a28' : '#6a8a3a'));
      }
    } else if (mark === 'glochids') {
      for (let index = 0; index < 16; index++) {
        const y = (random() * 1.5 - 0.75) * stretch, ring = Math.sqrt(Math.max(0, 1 - (y / stretch) ** 2)), angle = random() * TAU;
        parts.push(paint(new THREE.SphereGeometry(0.06, 4, 3).toNonIndexed().translate(Math.cos(angle) * ring * 0.97, y, Math.sin(angle) * ring * 0.97), '#d9b04a'));
      }
    }
  }
  return parts;
}
