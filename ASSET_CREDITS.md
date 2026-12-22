# Asset Credits

## Poly Haven

The following downloaded models and textures are licensed under **CC0 1.0**. Original assets: https://polyhaven.com/. License: https://polyhaven.com/license and https://creativecommons.org/publicdomain/zero/1.0/.

| Asset | Creator(s) | Source | Use / modification |
| --- | --- | --- | --- |
| Tree Small 02 | Rico Cilliers | https://polyhaven.com/a/tree_small_02 | Retained source asset; no longer placed in the forest or shipped (kept in tests/fixtures for tests) |
| Pine Tree 01 | Rico Cilliers | https://polyhaven.com/a/pine_tree_01 | Scots pine adults (three variants); needles heavily simplified, diffuse texture only (`scripts/optimize-conifers.mjs`) |
| Pine Sapling Small | Rico Cilliers | https://polyhaven.com/a/pine_sapling_small | Young pines (three variants); simplified, diffuse texture only |
| Fern 02 | Rob Tuytel, Rico Cilliers | https://polyhaven.com/a/fern_02 | Textured fern variants |
| Garden Gloves 01 | Satyaki Mandal | https://polyhaven.com/a/garden_gloves_01 | Retained source asset; replaced in the hand view by an original posed hand |
| Wicker Basket 01 | Kuutti Siitonen | https://polyhaven.com/a/wicker_basket_01 | First-person collecting basket |
| Street Rat | Sean Buckley | https://polyhaven.com/a/street_rat | Scaled, moving woodland rodents |
| Shrub 01 | Rico Cilliers | https://polyhaven.com/a/shrub_01 | Common hazel (Haselnuss) sprigs; flower heads removed, plants split and simplified, assembled into bushes |
| Shrub 04 | Rico Cilliers | https://polyhaven.com/a/shrub_04 | Blackthorn (Schlehe) sprigs; plants split and simplified, assembled into dense thickets |
| Shrub 02 | Rico Cilliers | https://polyhaven.com/a/shrub_02 | Goat willow (Salweide) stems with real willow leaves; simplified and assembled into stream-side thickets |
| Forest Floor | eye-candy.xyz | https://polyhaven.com/a/forest_floor | Ground diffuse / normal textures |
| Brown Mud Leaves 01 | Poly Haven contributors | https://polyhaven.com/a/brown_mud_leaves_01 | Path diffuse / normal textures |

`public/assets/sources.json` records original source URLs. Texture maps are 1K versions. Any branding visible in scanned props is part of the original asset and does not imply affiliation.

Regenerate the tree alone with `node scripts/optimize-assets.mjs --tree-only`. Trunk simplification preserves borders and limits geometric error separately from foliage, preventing the base collapsing into a point. The current tree contains approximately 15,940 triangles.

Regenerate the bush sprigs with `node scripts/optimize-shrubs.mjs` after downloading the sources. Hazel, blackthorn and willow bushes are assembled at runtime from these scanned sprigs (`src/bushes.ts`); animals such as hares, roe deer, wild boar and rats rest hidden inside them.

## ez-tree

Spruce, birch, oak and beech (adults and young trees) are generated with **ez-tree** by Daniel Greenheck (https://github.com/dgreenheck/ez-tree, npm `@dgreenheck/ez-tree`), **MIT** licence, including its bundled bark and leaf textures. Presets Pine Medium, Aspen Medium, Oak Medium and Ash Medium are retinted and thinned, then baked to `public/assets/trees/<species>/<species>.glb` by `scripts/build-broadleaf-trees.mjs` (source copied to `.asset-sources/ez-tree/`).

## Blender Studio

| Asset | Creator | Source | Use / modification |
| --- | --- | --- | --- |
| Human Base Meshes hand and forearm | Blender Studio | https://www.blender.org/download/demo-files/ (via https://github.com/PabloMesquida/the-hand `static/hand.glb`) | First-person hand (`public/assets/hand/hand.glb`); CC0 per Blender Studio. Mirrored to a right hand, skinned with the game's skin material and posed at runtime around each mushroom's stem |

## Fonts and Icons

- DM Sans, The DM Sans Project Authors: https://github.com/googlefonts/dm-fonts. SIL Open Font License 1.1; license included at `public/assets/fonts/DM-Sans-OFL.txt`.
- Newsreader, The Newsreader Project Authors: https://github.com/productiontype/Newsreader. SIL Open Font License 1.1; license included at `public/assets/fonts/Newsreader-OFL.txt`.
- Lucide icons: https://lucide.dev/license. ISC license, distributed through the `lucide` package.

## Animal Recordings

Local files and complete source metadata are bundled in `public/assets/audio/`. Regenerate with `node --use-system-ca scripts/download-animal-audio.mjs`.

| In-game animal | Recording / creator | Source | License |
| --- | --- | --- | --- |
| Red deer | Hirsch roehrt / Jugrue (Wikimedia username Jugrü) | https://commons.wikimedia.org/wiki/File:Hirsch_roehrt.ogg | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) |
| Roe deer | Male roe deer growl / 1bumer | https://commons.wikimedia.org/wiki/File:Male_roe_deer_growl.ogg | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| Wild boar | wild boar squeak field recording / Garuda1982 | https://freesound.org/people/Garuda1982/sounds/425241/ | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| Hare (proxy) | Rabbit 3 / quetzalcontla | https://freesound.org/people/quetzalcontla/sounds/397312/ | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Rodent | Rats Gnawing, Scratching, Squeaking and Scuttling / iainmccurdy | https://freesound.org/people/iainmccurdy/sounds/640245/ | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Brown bear | Yellowstone sound library - Grizzly Bears Roar - 001 / NPS & MSU Acoustic Atlas, Jennifer Jerrett | https://commons.wikimedia.org/wiki/File:Yellowstone_sound_library_-_Grizzly_Bears_Roar_-_001.mp3 | Public domain |
| Wolf | Wolf howls | https://commons.wikimedia.org/wiki/File:Wolf_howls.ogg | Public domain; complete source metadata bundled in audio/sources.json |
| Elk (moose) and elk calves | Moose mate (US Fish & Wildlife Service remote-camera recording) | https://commons.wikimedia.org/wiki/File:Moose_mate.ogg | Public domain; complete source metadata bundled in audio/sources.json |
| Red and dark foxes | Red Fox (Vulpes vulpes) (W1CDR0001529 BD12) | https://commons.wikimedia.org/wiki/File:Red_Fox_(Vulpes_vulpes)_(W1CDR0001529_BD12).ogg | CC BY-SA 4.0; complete source metadata bundled in audio/sources.json |
| Blackbird | Turdus merula 2 / Oona Raisanen (Mysid) | https://commons.wikimedia.org/wiki/File:Turdus_merula_2.ogg | Public domain |
| Robin | European Robin XC473253 / Marie-Lan Tay Pamart | https://commons.wikimedia.org/wiki/File:Erithacus_rubecula_-_European_Robin_XC473253.mp3 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| Great tit | Great Tit XC129643 / Gavin Vella | https://commons.wikimedia.org/wiki/File:Parus_major_-_Great_Tit_XC129643.ogg | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) |
| Eurasian jay | Eurasian Jay XC493584 / Marie-Lan Tay Pamart | https://commons.wikimedia.org/wiki/File:Garrulus_glandarius_-_Eurasian_Jay_XC493584.mp3 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| Great spotted woodpecker | Great Spotted Woodpecker XC542957 / Benoit Van Hecke | https://commons.wikimedia.org/wiki/File:Dendrocopos_major_-_Great_Spotted_Woodpecker_XC542957.mp3 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| Squirrel (proxy) | SquirrelFussingOct13th2015 / kvgarlic | https://freesound.org/people/kvgarlic/sounds/324917/ | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |

The hare uses a real rabbit growl as a game approximation, not an authenticated European-hare call. The red-squirrel model uses a field-recorded fox-squirrel alarm as a proxy, not a species-authenticated European red-squirrel recording. Original recordings and Freesound MP3 previews are stored unmodified. At runtime, a two-second excerpt is selected, peak-normalized and faded at its edges. Adapted deer and bird audio remains available under its respective ShareAlike license. Exact original artist names and full source/licence metadata are bundled in audio/sources.json. These recordings are not scientific models of alarm behaviour. Slugs remain silent. Bear/wolf encounters play three recorded warnings, with game over after the third finishes.

## Original Game Content

Mushroom profiles, textures and underside detail, the posed organic hand, sleeve, grass blades, fallen-leaf geometry, world layout, and synthesized audio are generated by this project. The slug, European hare, red deer, roe deer and wild boar meshes, fur textures and gait animations are original procedural game assets. The mushrooms and assigned weights are illustrative game representations, not reliable real-world identification references or biological measurements.

| Forester character | Ready Player Me avatar (`readyplayer.me.glb`) and Mixamo Idle/Walk/Run animations (`Soldier.glb`), both as shipped in the three.js examples: https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf | Forester model (`public/assets/forester/forester.glb`, built by `scripts/build-forester-model.mjs`); animations retargeted to the avatar skeleton. Licence is NOT CC0: Ready Player Me avatars and Mixamo animations carry their own terms, so confirm they permit your distribution before release or swap the file |

## Chanterelle Textures

The chanterelle model's cap and ridge textures (`public/assets/chanterelle/`) are polar unwraps of a real photograph, "Cantharellus cibarius 149403743.jpg", Wikimedia Commons, [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/): https://commons.wikimedia.org/wiki/File:Cantharellus_cibarius_149403743.jpg. Built by `scripts/build-chanterelle-textures.py`.

| Forester voice | Piper TTS (https://github.com/OHF-Voice/piper1-gpl) with the en_US "joe" medium voice, https://huggingface.co/rhasspy/piper-voices (dataset https://github.com/OHF-Voice/voice-datasets) | CC0; recordings in `public/assets/forester/voice/*.wav`, rendered by `scripts/build-forester-voice.py` |

## Berry plant leaf textures (public/assets/berries)

Leaf textures are cropped, colour-corrected details of Wikimedia Commons photographs; the plant and fruit meshes are procedural and follow these photographs for shape and colour. Photographers and licences as listed on each file page at commons.wikimedia.org.

| Plant | Source file | Licence |
| --- | --- | --- |
| Bilberry (blueberry-leaf) | Atlas roslin pl Borówka czarna 357 8144.jpg | CC BY-SA 4.0 |
| Lingonberry (lingonberry-leaf) | Aaa01.jpg | CC BY 2.5 |
| Raspberry (raspberry-leaf) | 2018-06-18 (102) Rubus idaeus (raspberry) at Bichlhäusl in Frankenfels, Austria.jpg | CC BY-SA 4.0 |
| Wild strawberry (strawberry-leaf) | Fragaria vesca Atlas roslin pl Poziomka pospolita 7 7005.jpg | CC BY-SA 4.0 |
| Stone bramble (stonebramble-leaf) | Rubus saxatilis fruits 1.jpg | CC BY-SA 3.0 |
| Cloudberry (cloudberry-leaf) | Cloudberry (Molte) (Rubus chamaemorus) - Sortland, Norway 2023-07-14.jpg | CC BY-SA 4.0 |
| Bog bilberry (bogbilberry-leaf) | Bog Bilberry (Vaccinium uliginosum) - Eidfjord, Norway 2021-07-25 (01).jpg | CC BY-SA 4.0 |

Additional colour and shape references: Cloudberry Tromsø 2023-07-07 and Rosaceae- Rubus chamaemorus (Cloudberry) 2.jpg; Rubus saxatilis (Krasnoyarsk Stolby); Bog Bilberry Sandnes 2021-08-02; Blueberries in the forest (28392020202).jpg.

Small cranberry leaf (cranberry-leaf): detail of "Bog Cranberry (Stortranebær) (Vaccinium oxycoccos) - Sortland, Norway 2023-07-14.jpg", CC BY-SA 4.0. Shape and berry colour references: "Jõhvikamarjad.JPG" (CC BY-SA 3.0), "Vaccinium oxycoccos (s. str.) sl22.jpg" (CC BY-SA 4.0).

## Mint 3D models

The argali and lynx on the mountain use two scanned-style meshes from https://mint.gg/free-3d-models (**CC0 1.0**): Argali Sheep (https://mint.gg/free-3d-models/argali-sheep) and Canada Lynx (https://mint.gg/free-3d-models/canada-lynx). The maker is not named on the site. The meshes are static, so `src/highland-photo.ts` skins them at load time (bones for spine, neck, head, tail and legs); the lynx fur is tinted warmer. Lambs and the kitten are the same meshes at a smaller size, with the lamb's horns collapsed. The snow leopard is the Snow Leopard mesh from the same site (https://mint.gg/free-3d-models/snow-leopard, **CC0 1.0**), turned square to its axes and skinned the same way.

## Steppe animals

The saiga, ground squirrel and great bustard of the northern steppe use three scanned-style meshes from https://mint.gg/free-3d-models (**CC0 1.0**; the maker is not named on the site): Saiga Antelope (https://mint.gg/free-3d-models/saiga-antelope), Prairie Dog (https://mint.gg/free-3d-models/prairie-dog) and Ring-necked Pheasant (https://mint.gg/free-3d-models/ring-necked-pheasant). All are static, so `src/highland-photo.ts` (saiga) and `src/steppe-photo.ts` (squirrel, bustard) skin them at load time. Changes: the saiga's nose is swollen; the prairie dog's tail is halved; the pheasant is the bustard's body, with its diffuse texture recoloured offline (grey head and neck, sandy back, pale belly), its tail shortened and lowered and its crest removed (`public/assets/steppe/bustard.glb`). Voices (`public/assets/audio/saiga.mp3`, `saiga-calf.mp3`, `steppe-suslik.mp3`, `bustard.mp3`) are CC0 Freesound recordings by Kinoton, TheKingOfGeeks360, jsbarrett, burgersmoke and rockeso3; sources are listed in `public/assets/audio/sources.json`. The saiga's bleat and snort are goat and blackbuck proxies.

## Lakeside animals

The lake's herons, egrets, ducks, swans, otters, badgers, partridges, black grouse, osprey and kingfisher are procedural models built in code (`src/lakeside-models-*.ts`); no pixels are copied. Proportions and colours were checked against Wikimedia Commons photos: "Ardea cinerea (Grey heron) eating fish.jpg" (Basile Morin, CC BY-SA 4.0), "Drake mallard Anas platyrhynchos performing the grunt-whistle.jpg" (Darekk2, CC BY-SA 4.0), "European badger (Meles meles taxus) Drenthe.jpg" and its head view (CC BY-SA 4.0), "Eurasian otter.3.JPG" (Erik Christensen, CC BY-SA 4.0), "Fischotter in Schönbrunn.jpg" (DaKoPP, CC BY 4.0), "Grey Partridge Perdix perdix, Netherlands 1.jpg" (Bernard Stam, CC BY-SA 2.0), "Tetrao tetrix 1876.jpg" (Keulemans, public domain), "Osprey. (Pandion haliaetus).jpg" and "Pandion haliaetus (Osprey).jpg" (MinoZig, CC BY-SA 4.0), "Common kingfisher (Alcedo atthis ispida) female.jpg" (Charles J. Sharp, CC BY-SA 4.0). Their calls are synthesised in `src/lakeside-voice.ts`.

The camels of the desert use three scanned-style meshes from https://mint.gg/free-3d-models (**CC0 1.0**; the maker is not named on the site): Bactrian Camel (https://mint.gg/free-3d-models/bactrian-camel), Dromedary Camel (https://mint.gg/free-3d-models/dromedary-camel) and Baby Camel (https://mint.gg/free-3d-models/baby-camel), stored unmodified in `public/assets/desert/`. They are static, so `src/desert-photo.ts` skins them at load time (spine, three-bone neck, head, jaw, tail and two joints per leg). The Bactrian calf is the baby mesh tinted darker. The procedural camels in `src/desert-models.ts` remain as a fallback until the meshes have loaded.

## Woodland and lakeside mammals (scanned meshes)

The moose (bull, cow, calf), red deer hind, roe deer, wild boar (also scaled down for piglets), grey wolf, brown bear, red fox (also tinted for the dark morph), European hare, Eurasian otter and European badger use meshes from https://mint.gg/free-3d-models (**CC0 1.0**; the maker is not named on the site): Bull Moose, Cow Moose, Moose Calf, Red Deer Hind, Roe Deer, Wild Boar, Wolf, Walking Brown Bear, Red Fox, European Brown Hare, River Otter and European Badger, stored unmodified in `public/assets/wildlife/`. They are static, so `src/wildlife-photo.ts` skins them at load time with the routine in `src/highland-photo.ts` (spine, neck, head, jaw, tail, ears and two joints per leg). The procedural models in `src/animal-models.ts`, `src/animal-elk.ts`, `src/animal-mammals.ts` and `src/lakeside-models-mammals.ts` remain as a fallback until the meshes have loaded. The red deer is a hind. The hare is now played by `public/assets/wildlife/hare-rigged.glb`, built from the same seated hare mesh by `scripts/blender/hare/build.py` (Blender): a skeleton with automatic weights and authored sit, alert, graze, slow-hop and gallop clips (`src/hare-rig.ts`); the skinned scan above remains the fallback.

The grey heron, mute swan, mallard drake and robin use meshes from https://mint.gg/free-3d-models (**CC0 1.0**; the maker is not named on the site): Grey Heron, White Swan, Mallard Duck and Robin, stored unmodified in `public/assets/wildlife/`. Their wings are folded, so `src/bird-photo.ts` skins them at load time (spine, neck, head, beak, tail, legs) and shows them while the bird stands, walks or swims; the procedural model with spread wings takes over while it flies. The swan scan is a seated pose, so it replaces the procedural swan only on water.

The red squirrel uses the Red Squirrel mesh from https://mint.gg/free-3d-models (**CC0 1.0**; the maker is not named on the site), stored unmodified as `public/assets/wildlife/red-squirrel.glb`. `src/squirrel-photo.ts` skins it at load time and binds it in the sitting pose, so the procedural squirrel's poses (run, climb, crouch, sit, eat) drive it. Setting `useSquirrelScan` to false there restores the procedural squirrel. The squirrel is now played by `public/assets/wildlife/squirrel-rigged.glb`, built from the same seated mesh by `scripts/blender/squirrel/build.py` (Blender): the tail is cut free of the back, the mesh gets a skeleton with automatic weights (eight tail bones) and authored sit, alert, eat, low, dig, hop, run, climb and leap clips, each with its own tail pose (`src/squirrel-rig.ts`). It is drawn larger than the scan. The skinned scan above remains the fallback.

The desert's small animals and the remains of animals also use CC0 meshes from https://mint.gg/free-3d-models (the maker is not named on the site), shrunk by `scripts/build-desert-fauna.mjs` (base-colour texture only; sources kept in `.asset-sources/mint-desert/`) and skinned at load time by `src/desert-critters-photo.ts`: the grey monitor is the Nile Monitor Lizard (https://mint.gg/free-3d-models/nile-monitor-lizard) recoloured sand-grey with its tongue cut away; the steppe agama is the Texas Horned Lizard (https://mint.gg/free-3d-models/texas-horned-lizard), a stand-in for a toad-headed agama; the scorpion is Desert Scorpion (https://mint.gg/free-3d-models/desert-scorpion); the tarantula is Brown Tarantula (https://mint.gg/free-3d-models/brown-tarantula); the scarab and the darkling beetle are Dung Beetle (https://mint.gg/free-3d-models/dung-beetle); the desert ground squirrel is the steppe's Prairie Dog mesh. Bones scattered in the desert (`src/desert-remains.ts`): Horse Skeleton, Horse Skull and Horse Leg Bones stand in for a camel's (no free camel skeleton exists), Rat Skeleton for a ground squirrel's, Snake Skeleton, and Crocodile Skull for a monitor's (https://mint.gg/free-3d-models/horse-skeleton, /horse-skull, /horse-leg-bones, /rat-skeleton, /snake-skeleton, /crocodile-skull; all **CC0 1.0**); the skeleton's display base is cut away.

The bullfrog scan (American Bullfrog, https://mint.gg/free-3d-models, **CC0 1.0**; the maker is not named on the site) is stored unmodified as `public/assets/wildlife/american-bullfrog.glb`. `src/frog.ts` can show it while a frog sits; the flag `useFrogScan` is currently off.

The African savanna (east of the desert) uses about fifty CC0 meshes from https://mint.gg/free-3d-models (**CC0 1.0**; the maker is not named on the site): plains zebra, zebra foal, blue wildebeest, giraffe, baby giraffe, African elephant, baby elephant, hippopotamus, white rhinoceros, Cape buffalo, impala, Thomson's gazelle, springbok, topi, hartebeest, waterbuck, greater kudu, gemsbok, warthog, African lion, lioness, lion cub, leopard, cheetah, serval, spotted hyena, black-backed jackal, bat-eared fox, olive baboon, vervet monkey, meerkat, mongoose, aardvark, ostrich, secretary bird, guinea fowl, pink flamingo, shoebill, griffon vulture, sandhill crane, crocodile, Nile monitor lizard, Egyptian cobra, black mamba, sulcata tortoise, savanna acacia tree, baobab tree, termite mound and termite worker. They are optimised by `scripts/optimize-savanna.mjs` (1024 px base-colour texture only; acacia, baobab, mound and termite meshes simplified) into `public/assets/savanna/`. `src/savanna-photo.ts` (four-legged animals) and `src/savanna-birds-photo.ts` (birds, crocodile) skin them at load time. Changes: the ostrich hen and chick are the ostrich mesh recoloured; the vervet monkey is the baboon mesh tinted; the lion cub is a tinted small lioness; the secretary bird and flamingo have their raised leg replaced by a copy of the planted one; the crocodile tail is straightened and its body flattened.

Savanna animal voices (`public/assets/audio/savanna-*.mp3`, fetched by `scripts/download-savanna-audio.mjs` from Wikimedia Commons, licences checked per file in `public/assets/audio/sources.json`; trimmed to a short mono MP3, otherwise unmodified): elephant trumpeting, "Elephant voice - trumpeting" by தகவலுழவன் (**CC0**); yellow baboon (Papio cynocephalus) and impala (Aepyceros melampus) recordings from the British Library digital collections / Wildlife Sound Recording Society (**CC BY 4.0**, https://creativecommons.org/licenses/by/4.0/); spotted hyena giggle call by Mathevon N, Koralek A, Weldele M, Glickman S and Theunissen F, from BMC Ecology 2010, 10:9 (**CC BY 2.0**, https://creativecommons.org/licenses/by/2.0/). Other savanna animals still borrow voices through `savannaVoiceProxy`.
