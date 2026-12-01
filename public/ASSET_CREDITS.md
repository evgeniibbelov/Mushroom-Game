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
