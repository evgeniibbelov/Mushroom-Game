import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import type { AnimalKind } from './wildlife';
import type { LabelText } from './labels';

/**
 * Droppings of the animals in the game, modelled from field-guide descriptions of scat (shape, size, colour and contents):
 * round or pointed pellets for hares and deer, twisted hairy ropes for foxes and wolves, berry-filled piles for bears,
 * white-streaked whitewash for herons and eagles, and so on. Each model lies flat on y = 0 and is a few centimetres to a hand wide.
 */
type Random = () => number;
type Part = THREE.BufferGeometry;

export interface DroppingSpec {
  kinds: AnimalKind[];
  /** Name of the droppings' owner in the label, when it is not simply the animal's own name. */
  detail: { en: string; ru: string };
  build: (random: Random) => Part;
  /** Radius in metres of the label's aiming circle. */
  size: number;
}

const toneOf = (base: THREE.ColorRepresentation, random: Random, jitter: number): THREE.Color => new THREE.Color(base).offsetHSL((random() - 0.5) * 0.02, (random() - 0.5) * jitter, (random() - 0.5) * jitter);

/** Welds, smooths and colours a geometry; leaves only position, normal and colour so everything merges. */
function finish(geometry: Part, color: THREE.Color, smooth = true): Part {
  geometry.deleteAttribute('uv'); geometry.deleteAttribute('normal');
  geometry = mergeVertices(geometry, 1e-4);
  if (smooth) geometry.computeVertexNormals();
  const result = geometry.toNonIndexed(), count = result.getAttribute('position').count, colours = new Float32Array(count * 3);
  for (let index = 0; index < count; index++) { colours[index * 3] = color.r; colours[index * 3 + 1] = color.g; colours[index * 3 + 2] = color.b; }
  result.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return result;
}

const unitSphere = (): Part => { const sphere = new THREE.SphereGeometry(1, 8, 6); sphere.deleteAttribute('uv'); sphere.deleteAttribute('normal'); return mergeVertices(sphere, 1e-4); };
const pointedSphere = (): Part => {
  const geometry = unitSphere(), position = geometry.getAttribute('position');
  for (let index = 0; index < position.count; index++) {
    const x = position.getX(index), squeeze = x > 0 ? 1 - 0.62 * x : 1;
    position.setY(index, position.getY(index) * squeeze); position.setZ(index, position.getZ(index) * squeeze);
  }
  return geometry;
};
let roundBase: Part | undefined, pointBase: Part | undefined;

interface PelletOptions { count: number; length: number; width: number; height?: number; color: THREE.ColorRepresentation; spread: number; pointed?: boolean; jitter?: number; stack?: number; offset?: [number, number] }
/** A scatter of pellets, lying on their sides, most in a loose clump with a few strays. */
function pellets(random: Random, o: PelletOptions): Part {
  roundBase ??= unitSphere(); pointBase ??= pointedSphere();
  const base = o.pointed ? pointBase : roundBase, parts: Part[] = [], height = o.height ?? o.width, matrix = new THREE.Matrix4(), quaternion = new THREE.Quaternion(), euler = new THREE.Euler();
  for (let index = 0; index < o.count; index++) {
    const angle = random() * Math.PI * 2, reach = o.spread * Math.pow(random(), 0.65) * (random() < 0.12 ? 1.8 : 1);
    const lift = random() < (o.stack ?? 0.18) ? height * 0.75 : 0, scale = 0.85 + random() * 0.3;
    euler.set((random() - 0.5) * 0.4, random() * Math.PI * 2, (random() - 0.5) * 0.3);
    quaternion.setFromEuler(euler);
    matrix.compose(new THREE.Vector3((o.offset?.[0] ?? 0) + Math.cos(angle) * reach, height * 0.42 * scale + lift, (o.offset?.[1] ?? 0) + Math.sin(angle) * reach), quaternion, new THREE.Vector3(o.length / 2 * scale, height / 2 * scale * 0.92, o.width / 2 * scale));
    parts.push(finish(base.clone().applyMatrix4(matrix), toneOf(o.color, random, o.jitter ?? 0.12)));
  }
  return mergeGeometries(parts)!;
}

interface TubeOptions { points: [number, number, number][]; radius: number; color: THREE.ColorRepresentation; taper?: [number, number]; lumps?: number; twist?: number; jitter?: number; flat?: number }
/** A soft sausage of dropping along a path: tapered ends, optional constrictions, optionally a rope twisted from two strands. */
function tube(random: Random, o: TubeOptions): Part {
  const rings = 18, radial = 7, curve = new THREE.CatmullRomCurve3(o.points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const geometry = new THREE.TubeGeometry(curve, rings, o.radius, radial, false), position = geometry.getAttribute('position'), phase = random() * 6;
  for (let ring = 0; ring <= rings; ring++) {
    const along = ring / rings, centre = curve.getPointAt(along);
    const cap = (u: number) => Math.min(1, 0.12 + 0.88 * Math.sqrt(Math.min(1, u / 0.14))), head = o.taper?.[0] ?? 0.8, last = o.taper?.[1] ?? 0.5;
    const scale = cap(along) * cap(1 - along) * (head + (last - head) * along) / Math.max(head, last) * (1 + (o.lumps ?? 0) * Math.sin(along * Math.PI * 6 + phase) + (o.twist ?? 0) * Math.sin(along * Math.PI * 14));
    for (let step = 0; step <= radial; step++) {
      const index = ring * (radial + 1) + step;
      position.setXYZ(index, centre.x + (position.getX(index) - centre.x) * scale, centre.y + (position.getY(index) - centre.y) * scale * (o.flat ?? 1), centre.z + (position.getZ(index) - centre.z) * scale);
    }
  }
  return finish(geometry, toneOf(o.color, random, o.jitter ?? 0.1));
}

/** A soft lumpy heap: a flattened blob with a noisy surface. */
function heap(random: Random, radius: number, height: number, color: THREE.ColorRepresentation, o: { lumps?: number; at?: [number, number]; squash?: [number, number]; jitter?: number } = {}): Part {
  const geometry = new THREE.IcosahedronGeometry(1, 2), position = geometry.getAttribute('position'), seed = random() * 100, lumps = o.lumps ?? 0.22;
  for (let index = 0; index < position.count; index++) {
    const x = position.getX(index), y = position.getY(index), z = position.getZ(index);
    const wobble = 1 + lumps * (Math.sin(x * 4 + seed) * Math.cos(z * 5 - seed) + 0.6 * Math.sin(y * 7 + x * 3 + seed * 1.7));
    position.setXYZ(index, x * radius * (o.squash?.[0] ?? 1) * wobble + (o.at?.[0] ?? 0), Math.max(0, y * wobble) * height + (y < 0 ? 0.0 : 0), z * radius * (o.squash?.[1] ?? 1) * wobble + (o.at?.[1] ?? 0));
  }
  return finish(geometry, toneOf(color, random, o.jitter ?? 0.1));
}

/** Flat irregular splash on the ground: whitewash with a dark, solid core. */
function splash(random: Random, radius: number, o: { core: THREE.ColorRepresentation; white?: THREE.ColorRepresentation; streaks?: number }): Part {
  const parts: Part[] = [], lime = o.white ?? '#ece9dc';
  const disc = (r: number, y: number, color: THREE.ColorRepresentation, x = 0, z = 0, squash = 1) => {
    const segments = 14, geometry = new THREE.BufferGeometry(), positions: number[] = [x, y, z], indices: number[] = [], rot = random() * 6;
    for (let index = 0; index < segments; index++) {
      const angle = index / segments * Math.PI * 2 + rot, jag = r * (0.62 + random() * 0.55);
      positions.push(x + Math.cos(angle) * jag, y, z + Math.sin(angle) * jag * squash);
      indices.push(0, 1 + (index + 1) % segments, 1 + index);
    }
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const flat = geometry.toNonIndexed(), normals = flat.getAttribute('normal');
    for (let index = 0; index < normals.count; index++) normals.setXYZ(index, 0, 1, 0);
    const colours = new Float32Array(flat.getAttribute('position').count * 3), tone = toneOf(color, random, 0.06);
    for (let index = 0; index < colours.length; index += 3) { colours[index] = tone.r; colours[index + 1] = tone.g; colours[index + 2] = tone.b; }
    flat.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    return flat;
  };
  parts.push(disc(radius, 0.004, lime, 0, 0, 0.8 + random() * 0.4));
  for (let index = 0; index < (o.streaks ?? 3); index++) { const angle = random() * Math.PI * 2; parts.push(disc(radius * 0.4, 0.005, lime, Math.cos(angle) * radius * 0.9, Math.sin(angle) * radius * 0.9, 0.5)); }
  parts.push(heap(random, radius * 0.38, radius * 0.22, o.core, { at: [(random() - 0.5) * radius * 0.3, (random() - 0.5) * radius * 0.3], lumps: 0.3 }));
  return mergeGeometries(parts)!;
}

/** A few small pale-tipped specks, as left by lizards, snakes and small birds. */
function urateTipped(random: Random, length: number, radius: number, body: THREE.ColorRepresentation, tip = '#ece8db'): Part {
  const yaw = random() * Math.PI * 2, cos = Math.cos(yaw), sin = Math.sin(yaw), half = length / 2;
  const main = tube(random, { points: [[-half * cos, radius * 0.9, -half * sin], [0, radius * 0.9, 0], [half * 0.8 * cos, radius * 0.9, half * 0.8 * sin]], radius, color: body, taper: [0.9, 0.7], lumps: 0.12 });
  const cap = heap(random, radius * 1.15, radius * 1.1, tip, { at: [half * 0.95 * cos, half * 0.95 * sin], lumps: 0.15, jitter: 0.04 });
  return mergeGeometries([main, cap])!;
}

const rope = (random: Random, length: number, radius: number, color: THREE.ColorRepresentation, bend = 0.3, o: { twist?: number; lumps?: number } = {}): Part => {
  const yaw = random() * Math.PI * 2, cos = Math.cos(yaw), sin = Math.sin(yaw), half = length / 2, side = bend * length * (random() < 0.5 ? -1 : 1);
  const at = (along: number, sway: number): [number, number, number] => [along * cos - sway * sin, radius * 0.95, along * sin + sway * cos];
  return tube(random, { points: [at(-half, 0), at(-half * 0.4, side * 0.5), at(half * 0.2, side * 0.2), at(half, -side * 0.4)], radius, color, taper: [0.8, 0.3], lumps: o.lumps ?? 0.1, twist: o.twist ?? 0.12 });
};

const merge = (parts: Part[]): Part => mergeGeometries(parts)!;
const pile = (random: Random, pieces: number, length: number, radius: number, color: THREE.ColorRepresentation, spread: number, o: { twist?: number; lumps?: number } = {}): Part =>
  merge(Array.from({ length: pieces }, (_, index) => { const part = rope(random, length * (0.75 + random() * 0.5), radius, color, 0.15, o); part.translate((random() - 0.5) * spread, index * radius * 0.7, (random() - 0.5) * spread); return part; }));

export const droppingSpecs: DroppingSpec[] = [
  { kinds: ['hare'], size: 0.22, detail: { en: 'Flat, round, straw-coloured pellets about 1.5 cm across, full of chewed fibre', ru: 'Плоские круглые светло-бурые горошины около 1,5 см с волокнами трав' },
    build: random => pellets(random, { count: 22, length: 0.015, width: 0.014, height: 0.008, color: '#8a7447', spread: 0.1, jitter: 0.1 }) },
  { kinds: ['red-deer'], size: 0.28, detail: { en: 'Dark, glossy, acorn-shaped pellets about 2 cm long, pointed at one end, in a heap', ru: 'Тёмные блестящие жёлудеобразные катышки около 2 см, заострённые с одного конца, кучкой' },
    build: random => pellets(random, { count: 26, length: 0.022, width: 0.015, color: '#2a2218', spread: 0.14, pointed: true, stack: 0.3 }) },
  { kinds: ['roe-deer'], size: 0.22, detail: { en: 'Small black cylindrical pellets about 1 cm long, one end pointed, one dimpled', ru: 'Мелкие чёрные цилиндрические катышки около 1 см, один конец заострён, другой с ямкой' },
    build: random => pellets(random, { count: 30, length: 0.012, width: 0.0075, color: '#241d15', spread: 0.1, pointed: true, stack: 0.3 }) },
  { kinds: ['elk'], size: 0.34, detail: { en: 'Large oval, woody brown pellets about 2.5 cm long in a big pile', ru: 'Крупные овальные древесно-бурые катышки около 2,5 см в большой куче' },
    build: random => pellets(random, { count: 34, length: 0.027, width: 0.018, color: '#3b2d1c', spread: 0.2, pointed: true, stack: 0.35 }) },
  { kinds: ['saiga'], size: 0.24, detail: { en: 'Small tan-brown, rounded pellets about 1.2 cm long, dry and clumped, from steppe grass', ru: 'Мелкие светло-бурые округлые катышки около 1,2 см, сухие, из степных трав' },
    build: random => pellets(random, { count: 26, length: 0.013, width: 0.009, color: '#5a4b30', spread: 0.12, pointed: true }) },
  { kinds: ['argali'], size: 0.26, detail: { en: 'Dark, hard, almond-shaped pellets about 1.5 cm long, dropped in heaps on rocky ledges', ru: 'Тёмные твёрдые миндалевидные катышки около 1,5 см, кучками на скальных площадках' },
    build: random => pellets(random, { count: 28, length: 0.016, width: 0.01, color: '#2e251a', spread: 0.13, pointed: true, stack: 0.28 }) },
  { kinds: ['wild-boar'], size: 0.34, detail: { en: 'Thick, coarse, segmented dark brown lumps, soft and fibrous with seeds and root fibres', ru: 'Толстые грубые тёмно-бурые комки с перетяжками, мягкие, с волокнами корней и семенами' },
    build: random => merge([pile(random, 3, 0.14, 0.024, '#3b2e1d', 0.12, { lumps: 0.2, twist: 0.04 }), heap(random, 0.07, 0.03, '#33271a', { at: [0.1, 0.05] })]) },
  { kinds: ['bactrian-camel', 'dromedary'], size: 0.3, detail: { en: 'Dry, olive-brown, rounded pellets about 3 cm long, mostly crushed plant stems', ru: 'Сухие оливково-бурые округлые катышки около 3 см из измельчённых стеблей' },
    build: random => pellets(random, { count: 16, length: 0.032, width: 0.022, color: '#625030', spread: 0.15, jitter: 0.1, stack: 0.3 }) },
  { kinds: ['red-fox', 'dark-fox'], size: 0.2, detail: { en: 'Thin, twisted, tapering rope about 8 cm long, dark with fur, bone chips and berry seeds', ru: 'Тонкая скрученная суженная колбаска около 8 см, тёмная, со шерстью, осколками костей и косточками ягод' },
    build: random => rope(random, 0.09, 0.0105, '#3a3026', 0.35, { twist: 0.2 }) },
  { kinds: ['wolf'], size: 0.26, detail: { en: 'Thick ropes up to 15 cm, tapered at the end, grey-black and packed with hair and bone', ru: 'Толстые жгуты до 15 см, суженные к концу, серо-чёрные, набиты шерстью и костями' },
    build: random => merge([rope(random, 0.15, 0.0165, '#453e35', 0.28, { twist: 0.15 }), rope(random, 0.11, 0.015, '#4d463b', 0.25, { twist: 0.15 }).translate(0.04, 0.02, 0.05)]) },
  { kinds: ['bear'], size: 0.4, detail: { en: 'A large loose pile of dark, fibrous dung, in berry season stained purple and full of seeds', ru: 'Большая рыхлая куча тёмного волокнистого помёта, в ягодный сезон с лиловым оттенком и семенами' },
    build: random => { const base = merge([heap(random, 0.12, 0.05, '#35291d', { squash: [1.2, 1], lumps: 0.3 }), heap(random, 0.08, 0.04, '#3b2c22', { at: [0.1, 0.07] }), pile(random, 2, 0.12, 0.028, '#2f2418', 0.1)]); const berries = pellets(random, { count: 20, length: 0.006, width: 0.006, color: '#4b2a52', spread: 0.1, stack: 0.9, offset: [0, 0] }); berries.translate(0, 0.03, 0); return merge([base, berries]); } },
  { kinds: ['lynx'], size: 0.22, detail: { en: 'Segmented, blunt-ended cylinders about 8 cm long with fur and small bones, often partly buried', ru: 'Сегментированные цилиндры около 8 см с тупыми концами, со шерстью и мелкими костями' },
    build: random => pile(random, 2, 0.08, 0.014, '#3b3129', 0.04, { lumps: 0.18, twist: 0.05 }) },
  { kinds: ['snow-leopard'], size: 0.24, detail: { en: 'Pale grey-brown segmented cylinders about 10 cm long, full of wild sheep and marmot hair', ru: 'Светло-серо-бурые сегментированные цилиндры около 10 см, набиты шерстью горных баранов и сурков' },
    build: random => pile(random, 2, 0.1, 0.0155, '#5d554a', 0.05, { lumps: 0.2, twist: 0.05 }) },
  { kinds: ['badger'], size: 0.24, detail: { en: 'Soft, sloppy dark brown sausages, left in a small dug latrine pit', ru: 'Мягкие рыхлые тёмно-бурые колбаски, оставленные в маленькой копаной уборной-ямке' },
    build: random => merge([heap(random, 0.075, 0.012, '#4a3d2e', { lumps: 0.05 }), pile(random, 3, 0.07, 0.011, '#2d261d', 0.05, { lumps: 0.1, twist: 0.02 })]) },
  { kinds: ['otter'], size: 0.2, detail: { en: 'Tarry black spraint, greenish with fish scales and crayfish shell, on a stone or tussock; smells of fish', ru: 'Чёрный смолистый помёт (спрейнт) с рыбьей чешуёй и панцирями раков, пахнет рыбой' },
    build: random => merge([heap(random, 0.04, 0.017, '#232620', { squash: [1.3, 1] }), pellets(random, { count: 10, length: 0.004, width: 0.003, height: 0.0015, color: '#c8cdb5', spread: 0.04, stack: 0 }).translate(0, 0.008, 0)]) },
  { kinds: ['beaver'], size: 0.22, detail: { en: 'Oval pellets of compressed wood-chip, the colour of sawdust, about 3 cm long, often floating or at the bank', ru: 'Овальные катышки из спрессованной древесной щепы цвета опилок, около 3 см, у берега' },
    build: random => pellets(random, { count: 7, length: 0.03, width: 0.019, color: '#8c6d3d', spread: 0.07, jitter: 0.18, stack: 0.35 }) },
  { kinds: ['hedgehog'], size: 0.18, detail: { en: 'Small glossy black spindles, 3 to 4 cm long, shining with beetle wing-case fragments', ru: 'Мелкие блестящие чёрные веретёнца 3–4 см с блестящими обломками надкрыльев жуков' },
    build: random => merge([0, 1, 2].map(index => rope(random, 0.038, 0.0065, '#1d1a18', 0.12, { twist: 0.03, lumps: 0.15 }).translate((index - 1) * 0.03, 0, (random() - 0.5) * 0.04))) },
  { kinds: ['squirrel'], size: 0.16, detail: { en: 'A few tiny dark cylinders, 6 to 8 mm, under a gnawed tree or at the feeding spot', ru: 'Несколько крошечных тёмных цилиндриков 6–8 мм под погрызенным деревом' },
    build: random => pellets(random, { count: 7, length: 0.008, width: 0.0035, color: '#3a2c1f', spread: 0.06, stack: 0.1 }) },
  { kinds: ['rodent', 'suslik', 'little-suslik', 'steppe-marmot'], size: 0.14, detail: { en: 'Tiny dark spindles like grains of rice, 5 to 12 mm', ru: 'Крошечные тёмные веретёнца, похожие на рисовые зёрнышки, 5–12 мм' },
    build: random => pellets(random, { count: 10, length: 0.01, width: 0.0035, color: '#2b231c', spread: 0.05, pointed: true, stack: 0.05 }) },
  { kinds: ['tortoise', 'pond-turtle'], size: 0.18, detail: { en: 'Soft oblong dark green-brown plug with a streak of white urate', ru: 'Мягкий продолговатый тёмно-зелёно-бурый столбик с белой полоской мочевой кислоты' },
    build: random => urateTipped(random, 0.04, 0.0095, '#4a4a26', '#e4e0cf') },
  { kinds: ['frog'], size: 0.14, detail: { en: 'A tiny dark smear of insect remains, 1 cm wide', ru: 'Крошечное тёмное пятнышко с остатками насекомых, шириной около 1 см' },
    build: random => heap(random, 0.011, 0.005, '#2b2b1f', { squash: [1.3, 1] }) },
  { kinds: ['grass-snake', 'smooth-snake', 'whip-snake'], size: 0.17, detail: { en: 'Slim, dark, slightly shiny dropping capped with a chalky-white cap of urate', ru: 'Тонкая тёмная блестящая колбаска с меловой белой шапочкой мочевой кислоты' },
    build: random => urateTipped(random, 0.045, 0.0075, '#3d3326') },
  { kinds: ['adder', 'halys'], size: 0.17, detail: { en: 'Short, dark brown, rather stout dropping with a white urate tip, found near basking spots', ru: 'Короткий тёмно-бурый плотный помёт с белой верхушкой мочевой кислоты, возле мест прогрева' },
    build: random => urateTipped(random, 0.04, 0.0085, '#40342a') },
  { kinds: ['sand-boa', 'cobra', 'sand-viper'], size: 0.18, detail: { en: 'Dark brown, tapering dropping with a chalky-white cap of urate, in the sand near a burrow', ru: 'Тёмно-бурый суженный помёт с меловой белой шапочкой мочевой кислоты, в песке у норы' },
    build: random => urateTipped(random, 0.055, 0.01, '#4b3b2a') },
  { kinds: ['monitor'], size: 0.2, detail: { en: 'Thick dark pellets with a white urate cap, full of beetle shell and fur', ru: 'Толстые тёмные колбаски с белой шапочкой, с хитином жуков и шерстью' },
    build: random => urateTipped(random, 0.07, 0.014, '#3a2f24') },
  { kinds: ['agama'], size: 0.14, detail: { en: 'Tiny dark dropping tipped with white, mostly ant and beetle remains', ru: 'Крошечная тёмная колбаска с белым кончиком, остатки муравьёв и жуков' },
    build: random => urateTipped(random, 0.016, 0.0028, '#2f261c') },
  { kinds: ['scarab'], size: 0.16, detail: { en: 'A rolled ball of dung about 2 cm across, a scarab’s food and nursery', ru: 'Скатанный навозный шарик около 2 см, пища и «колыбель» скарабея' },
    build: random => merge([heap(random, 0.0105, 0.021, '#5b4426', { squash: [1, 1], lumps: 0.06 }), heap(random, 0.035, 0.007, '#6a5030', { at: [0.05, 0.02] })]) },
  { kinds: ['darkling-beetle'], size: 0.12, detail: { en: 'Barely visible black grains of dry frass', ru: 'Едва заметные чёрные крупинки сухого помёта' },
    build: random => pellets(random, { count: 8, length: 0.0025, width: 0.002, color: '#1c1a18', spread: 0.02, stack: 0 }) },
  { kinds: ['grey-heron', 'great-egret'], size: 0.3, detail: { en: 'Liquid chalk-white splashes with a grey-green core, pooled below roosts and on the shore', ru: 'Жидкие меловые брызги с серо-зелёным центром, на берегу и под присадами' },
    build: random => splash(random, 0.1, { core: '#556048', streaks: 4 }) },
  { kinds: ['osprey'], size: 0.3, detail: { en: 'Long chalk-white streaks with a dark core, dropped in a jet beneath the perch', ru: 'Длинные меловые белые полосы с тёмным центром, под присадой, выброшены струёй' },
    build: random => splash(random, 0.11, { core: '#3f3a31', streaks: 5 }) },
  { kinds: ['mallard-drake', 'mallard-duck'], size: 0.2, detail: { en: 'Greenish-brown, slimy lumps with a thin white cap, along the shore', ru: 'Зеленовато-бурые слизистые комочки с тонкой белой шапочкой, вдоль берега' },
    build: random => merge([urateTipped(random, 0.05, 0.0105, '#51522b'), urateTipped(random, 0.04, 0.009, '#4d4c28').translate(0.05, 0, 0.03)]) },
  { kinds: ['mute-swan'], size: 0.3, detail: { en: 'Large green droppings, thick as a thumb, full of half-digested water-weed', ru: 'Крупные зелёные «колбаски» толщиной с большой палец, из полупереваренных водорослей' },
    build: random => merge([rope(random, 0.11, 0.0125, '#4a5828', 0.3, { twist: 0.1 }), rope(random, 0.09, 0.012, '#44521f', 0.3, { twist: 0.1 }).translate(0.03, 0, 0.04)]) },
  { kinds: ['partridge'], size: 0.2, detail: { en: 'Small dark brown cylinders and a larger pale caecal dropping, on the dusting patches', ru: 'Мелкие тёмно-бурые цилиндры и крупный светлый слепокишечный помёт у пылевых ванн' },
    build: random => merge([pellets(random, { count: 7, length: 0.014, width: 0.0065, color: '#4e3f2a', spread: 0.05, stack: 0.05 }), heap(random, 0.012, 0.007, '#716335', { at: [0.07, 0.03] })]) },
  { kinds: ['black-grouse', 'black-grouse-hen'], size: 0.22, detail: { en: 'Green-brown, corrugated cylinders and a sticky caecal dropping, below the roost', ru: 'Зелёно-бурые рифлёные цилиндры и липкий слепокишечный помёт под присадой' },
    build: random => merge([pellets(random, { count: 8, length: 0.02, width: 0.009, color: '#4a4528', spread: 0.06, stack: 0.15 }), heap(random, 0.015, 0.009, '#2e2a18', { at: [0.06, 0.03] })]) },
  { kinds: ['bustard'], size: 0.26, detail: { en: 'Thick, dark green-brown dropping with a white urate cap, on short steppe grass', ru: 'Толстая тёмно-зелёно-бурая колбаска с белой шапочкой, на низкой степной траве' },
    build: random => urateTipped(random, 0.085, 0.0155, '#4a4528') },
  { kinds: ['kingfisher'], size: 0.16, detail: { en: 'A thin white splash with fish bones and scales, beneath a favourite perch', ru: 'Тонкие белые брызги с рыбьими косточками и чешуёй под любимой веткой' },
    build: random => splash(random, 0.035, { core: '#4a4a43', streaks: 2 }) },
  { kinds: ['blackbird', 'robin', 'great-tit', 'jay', 'woodpecker'], size: 0.16, detail: { en: 'Small white-and-dark splash, often purple with berry juice, on the ground below a perch', ru: 'Небольшое бело-тёмное пятнышко, нередко лиловое от ягодного сока, под присадой' },
    build: random => splash(random, 0.03, { core: '#40382f', streaks: 1 }) },
  // Savanna
  { kinds: ['giraffe'], size: 0.3, detail: { en: 'Dark, rounded, acacia-leaf pellets about 2.5 cm, scattered wide where they fell from a height', ru: 'Тёмные округлые катышки из листьев акации около 2,5 см, разбросаны широко — падали с высоты' },
    build: random => pellets(random, { count: 34, length: 0.025, width: 0.02, color: '#34291a', spread: 0.22, stack: 0.1 }) },
  { kinds: ['zebra'], size: 0.3, detail: { en: 'Round, grassy, golden-brown balls, 4–5 cm, lumped together in a heap', ru: 'Круглые травянистые золотисто-бурые шары 4–5 см, сложенные кучей' },
    build: random => pellets(random, { count: 9, length: 0.048, width: 0.042, color: '#6b5a2e', spread: 0.1, stack: 0.45, jitter: 0.14 }) },
  { kinds: ['wildebeest', 'topi', 'kudu'], size: 0.26, detail: { en: 'Heaps of dark, small, oval pellets, about 2 cm, dropped at the herd’s regular dung middens', ru: 'Кучки тёмных мелких овальных катышков около 2 см на постоянных «туалетных» местах стада' },
    build: random => pellets(random, { count: 28, length: 0.02, width: 0.014, color: '#30261a', spread: 0.14, pointed: true, stack: 0.3 }) },
  { kinds: ['gazelle', 'impala'], size: 0.22, detail: { en: 'Tiny dark, pointed pellets, about 1 cm, in a neat little pile', ru: 'Мелкие тёмные заострённые катышки около 1 см аккуратной кучкой' },
    build: random => pellets(random, { count: 32, length: 0.011, width: 0.007, color: '#2d2418', spread: 0.09, pointed: true, stack: 0.3 }) },
  { kinds: ['waterbuck'], size: 0.26, detail: { en: 'Soft, clumped, greenish-brown pellets, fused into a patty near water', ru: 'Мягкие слипшиеся зеленовато-бурые катышки, сплавленные в лепёшку у воды' },
    build: random => merge([heap(random, 0.09, 0.02, '#433a1e', { lumps: 0.15 }), pellets(random, { count: 10, length: 0.02, width: 0.014, color: '#3c3419', spread: 0.1, pointed: true })]) },
  { kinds: ['warthog'], size: 0.26, detail: { en: 'Coarse, segmented dark lumps, 4 cm thick, full of grass fibres and roots', ru: 'Грубые тёмные комки с перетяжками толщиной около 4 см, полные волокон трав и корней' },
    build: random => pile(random, 3, 0.1, 0.02, '#3a2e1c', 0.08, { lumps: 0.2, twist: 0.04 }) },
  { kinds: ['buffalo'], size: 0.36, detail: { en: 'Wide, flat, wet green-brown pats like a cow’s, 25 cm across', ru: 'Широкие плоские влажные зелёно-бурые лепёшки, как у коровы, поперечником 25 см' },
    build: random => merge([heap(random, 0.13, 0.025, '#3d3a1a', { lumps: 0.1 }), heap(random, 0.09, 0.02, '#443f1f', { at: [0.2, 0.08], lumps: 0.1 })]) },
  { kinds: ['elephant'], size: 0.5, detail: { en: 'Huge boluses of coarse fibre, 12 cm across, the size of grapefruits, in a heap; full of seeds and chopped grass', ru: 'Огромные шары грубого волокна по 12 см, размером с грейпфрут, кучей; полны семян и рубленой травы' },
    build: random => pellets(random, { count: 6, length: 0.13, width: 0.11, color: '#5a4a28', spread: 0.22, stack: 0.5, jitter: 0.18 }) },
  { kinds: ['rhino'], size: 0.42, detail: { en: 'A midden: a big mound of round, fibrous grass balls, 5 cm, scraped about with the hind feet', ru: 'Туалетный холм: большая куча круглых травяных шаров 5 см, разбросанная задними ногами' },
    build: random => pellets(random, { count: 22, length: 0.055, width: 0.05, color: '#4d4122', spread: 0.2, stack: 0.5, jitter: 0.16 }) },
  { kinds: ['hippo'], size: 0.42, detail: { en: 'Wide, flat, green-brown smear flung about by the tail, near the water’s edge', ru: 'Широкое плоское зелёно-бурое пятно, разбрызганное хвостом, у самой воды' },
    build: random => merge([heap(random, 0.2, 0.018, '#3b3e1e', { lumps: 0.2 }), pellets(random, { count: 12, length: 0.02, width: 0.014, color: '#33361a', spread: 0.3 })]) },
  { kinds: ['lion', 'lioness'], size: 0.28, detail: { en: 'Thick, blunt, segmented cylinders about 12 cm long, grey with hair and bone, going white as they dry', ru: 'Толстые тупые сегментированные цилиндры около 12 см, серые от шерсти и костей, высыхая белеют' },
    build: random => pile(random, 2, 0.12, 0.02, '#5a5248', 0.06, { lumps: 0.2, twist: 0.05 }) },
  { kinds: ['leopard'], size: 0.22, detail: { en: 'Dark, twisted, segmented cylinders, 8 cm, full of hair, often left on a rock or log', ru: 'Тёмные скрученные сегментированные цилиндры 8 см, набиты шерстью, часто на камне или бревне' },
    build: random => pile(random, 2, 0.08, 0.0145, '#3a3129', 0.05, { lumps: 0.18, twist: 0.08 }) },
  { kinds: ['cheetah'], size: 0.22, detail: { en: 'Slim, dark, pointed cylinders about 8 cm, full of gazelle hair, left on a termite mound', ru: 'Тонкие тёмные заострённые цилиндры около 8 см, полные шерсти газелей, на термитнике' },
    build: random => pile(random, 2, 0.085, 0.012, '#3a3027', 0.05, { lumps: 0.15, twist: 0.1 }) },
  { kinds: ['hyena'], size: 0.22, detail: { en: 'Chalk-white, crumbly pellets, 3 cm: the bone dust of a bone-crusher’s meals', ru: 'Меловые белые рассыпчатые катышки около 3 см — костная пыль от трапез костолома' },
    build: random => pellets(random, { count: 7, length: 0.03, width: 0.022, color: '#e6e1cc', spread: 0.07, stack: 0.35, jitter: 0.08 }) },
  { kinds: ['jackal'], size: 0.18, detail: { en: 'Thin twisted rope, 8 cm, full of fur, seeds and insect shell, left on a path or stone', ru: 'Тонкий скрученный жгут 8 см с шерстью, семенами и хитином, на тропе или камне' },
    build: random => rope(random, 0.08, 0.009, '#3a3026', 0.35, { twist: 0.2 }) },
  { kinds: ['baboon'], size: 0.22, detail: { en: 'Soft, loose, fruity brown lumps and seeds, under the sleeping rocks and trees', ru: 'Мягкие рыхлые бурые комки с семенами плодов, под скалами и деревьями для ночлега' },
    build: random => merge([pile(random, 3, 0.06, 0.012, '#4a3a22', 0.07, { lumps: 0.2 }), heap(random, 0.03, 0.012, '#53401f', { at: [0.05, 0.03] })]) },
  { kinds: ['vervet'], size: 0.16, detail: { en: 'Small soft brown lumps with seeds, in clusters below the tree', ru: 'Мелкие мягкие бурые комочки с семенами кучками под деревом' },
    build: random => pellets(random, { count: 8, length: 0.014, width: 0.008, color: '#4a3a22', spread: 0.06, stack: 0.15 }) },
  { kinds: ['ostrich', 'ostrich-hen'], size: 0.3, detail: { en: 'Thick, dark green-brown dropping with a chalky white urate cap, in a big loose heap', ru: 'Толстая тёмно-зелёно-бурая колбаска с меловой белой шапочкой, большой рыхлой кучей' },
    build: random => merge([urateTipped(random, 0.09, 0.018, '#4c4626'), heap(random, 0.05, 0.02, '#45401f', { at: [0.1, 0.04] })]) },
  { kinds: ['secretary-bird'], size: 0.2, detail: { en: 'White splashes with a dark core, under the thorn tree where it roosts', ru: 'Белые брызги с тёмным центром под колючим деревом, где птица ночует' },
    build: random => splash(random, 0.05, { core: '#4a463a', streaks: 2 }) },
  { kinds: ['guinea-fowl'], size: 0.18, detail: { en: 'Small dark cylinders and a pale caecal dropping, scattered along the foraging line', ru: 'Мелкие тёмные цилиндры и светлый слепокишечный помёт вдоль линии кормёжки' },
    build: random => merge([pellets(random, { count: 8, length: 0.014, width: 0.007, color: '#4a3e2a', spread: 0.06 }), heap(random, 0.012, 0.007, '#5f5430', { at: [0.07, 0.03] })]) },
  { kinds: ['flamingo'], size: 0.22, detail: { en: 'Pinkish-grey, runny splashes and shrimp shell, in the shallows and on the mud', ru: 'Розовато-серые жидкие брызги с панцирями рачков на мелководье и грязи' },
    build: random => splash(random, 0.05, { core: '#8a6a60', white: '#d9cfc8', streaks: 2 }) },
  { kinds: ['shoebill'], size: 0.24, detail: { en: 'Big white-and-green splashes full of fish scales, on the swamp edge', ru: 'Крупные бело-зелёные брызги с рыбьей чешуёй по краю болота' },
    build: random => splash(random, 0.08, { core: '#4d5a3c', streaks: 3 }) },
  { kinds: ['vulture'], size: 0.3, detail: { en: 'Long chalk-white streaks with a green-grey core, below the roost and the carcass', ru: 'Длинные меловые полосы с серо-зелёным центром под присадой и падалью' },
    build: random => splash(random, 0.12, { core: '#5a6046', streaks: 5 }) },
  { kinds: ['crocodile'], size: 0.3, detail: { en: 'Hard, chalk-white lumps full of bone and hair, with a dark green, runny part; left on the bank', ru: 'Твёрдые меловые комки с костями и шерстью и тёмно-зелёная жидкая часть; на берегу' },
    build: random => merge([urateTipped(random, 0.1, 0.02, '#3e432a', '#ece8d8'), heap(random, 0.04, 0.02, '#e2ddc8', { at: [0.1, 0.04], lumps: 0.2 })]) },
  { kinds: ['meerkat'], size: 0.14, detail: { en: 'Tiny dark pellets with insect shell, around the burrow latrine', ru: 'Крошечные тёмные катышки с хитином насекомых у норы-«туалета»' },
    build: random => pellets(random, { count: 12, length: 0.008, width: 0.0035, color: '#2c241a', spread: 0.04, pointed: true }) },
  { kinds: ['black-mamba'], size: 0.17, detail: { en: 'Slim, dark brown dropping with a white urate tip, near a termite mound', ru: 'Тонкая тёмно-бурая колбаска с белой верхушкой возле термитника' },
    build: random => urateTipped(random, 0.07, 0.011, '#38301f') },
  { kinds: ['tarantula'], size: 0.12, detail: { en: 'A tiny blot of white and black, dropped at the burrow’s mouth', ru: 'Крошечная бело-чёрная капля у входа в нору' },
    build: random => splash(random, 0.012, { core: '#222018', streaks: 0 }) },
];

droppingSpecs.push(
  { kinds: ['aardvark'], size: 0.2, detail: { en: 'A small heap of fibrous, termite-sand dung, scratched over with earth beside a burrow', ru: 'Небольшая кучка волокнистого помёта с термитным песком, присыпанная землёй у норы' },
    build: random => merge([heap(random, 0.06, 0.014, '#6a5841', { squash: [1.2, 1] }), pellets(random, { count: 6, length: 0.02, width: 0.012, color: '#3e3326', spread: 0.04, stack: 0.2 })]) },
  { kinds: ['porcupine'], size: 0.18, detail: { en: 'Oval, hard, dark brown pellets about 2 cm, in a clump, gnawed bones and quills nearby', ru: 'Овальные твёрдые тёмно-бурые катышки около 2 см кучкой, рядом обглоданные кости и иглы' },
    build: random => pellets(random, { count: 14, length: 0.02, width: 0.011, color: '#2f261b', spread: 0.06, stack: 0.25 }) },
  { kinds: ['scorpion-large', 'scorpion', 'scorpion-small'], size: 0.1, detail: { en: 'A barely visible dark speck with a white tip, the dry waste of a scorpion', ru: 'Едва заметная тёмная крупинка с белым кончиком — сухие отходы скорпиона' },
    build: random => urateTipped(random, 0.01, 0.0018, '#2b2518') },
);
/** Young animals leave the same droppings as their parents, only smaller. */
const youngDroppings: [AnimalKind, AnimalKind, number][] = [
  ['giraffe-calf', 'giraffe', 0.6], ['zebra-foal', 'zebra', 0.6], ['warthog-piglet', 'warthog', 0.5], ['elephant-calf', 'elephant', 0.55], ['hippo-calf', 'hippo', 0.5],
  ['lion-cub', 'lion', 0.55], ['baboon-infant', 'baboon', 0.5], ['vervet-infant', 'vervet', 0.5], ['ostrich-chick', 'ostrich', 0.4], ['crocodile-small', 'crocodile', 0.35],
  ['hedgehog-juvenile', 'hedgehog', 0.8], ['elk-calf', 'elk', 0.65], ['boar-piglet', 'wild-boar', 0.5], ['argali-lamb', 'argali', 0.6], ['lynx-kitten', 'lynx', 0.6],
  ['bactrian-calf', 'bactrian-camel', 0.6], ['dromedary-calf', 'dromedary', 0.6], ['saiga-calf', 'saiga', 0.65], ['swan-cygnet', 'mute-swan', 0.4],
];
for (const [young, adult, factor] of youngDroppings) {
  const parent = droppingSpecs.find(spec => spec.kinds.includes(adult));
  if (parent) droppingSpecs.push({ ...parent, kinds: [young], size: Math.max(0.12, parent.size * factor), build: random => parent.build(random).scale(factor, factor, factor) });
}

export const droppingFor = (kind: AnimalKind): DroppingSpec | undefined => droppingSpecs.find(spec => spec.kinds.includes(kind));

/** Eagles roost beside their eyrie: whitewash splashes below the nest tree. */
export const eagleDropping: DroppingSpec = {
  kinds: [], size: 0.34, detail: { en: 'Big chalk-white splashes with a dark core, thrown clear of the nest and streaked down the trunk', ru: 'Большие меловые белые брызги с тёмным центром, выброшены за край гнезда и стекают по стволу' },
  build: random => splash(random, 0.14, { core: '#3a352e', streaks: 6 }),
};

export const droppingMaterial = (): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0 });

export const droppingText = (name: LabelText, spec: DroppingSpec): LabelText => ({ en: `Droppings: ${name.en}`, ru: `Помёт: ${name.ru.charAt(0).toLowerCase()}${name.ru.slice(1)}`, detailEn: spec.detail.en, detailRu: spec.detail.ru });
