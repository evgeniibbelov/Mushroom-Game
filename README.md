# Understory

A first-person mushroom-gathering game for the browser. Explore a 216 x 216 metre rolling forest with a long loop trail, dense groves, sparse woodland and four grass meadows. Beyond its north-east corner stands a 380-metre mountain (130 m base radius, 11 times the height of the original hill): forest to 76 m, shrub to 144 m, alpine meadow to 220 m, bare rock to a snow line of about 250 m on the shaded north face and 330 m on the sunny south face, and snow above. Two foot trails spiral about 1.3 km up its flank to a ring path with two lookouts, and a summit trail climbs on to the top; wild strawberries grow along every footpath. The playable world is the forest square joined to a disc round the mountain, about 430 m across. More than 140 specimens represent 13 game species. Wildlife includes rodents, slugs, European hares, red deer, roe deer and wild boar.

## Run

Requires Node.js 22.12+ (Node.js 24 recommended) and a modern WebGL2-capable browser.

```powershell
npm.cmd install
npm.cmd run dev
```

Open the local URL printed by Vite. Windows commands use `npm.cmd` to avoid PowerShell execution-policy restrictions. On other operating systems use `npm`.

On a managed Windows network with a certificate-chain error, Node.js 24 can use the Windows trust store without disabling certificate validation:

```powershell
$env:NODE_USE_SYSTEM_CA = '1'
npm.cmd install
```

## Controls

| Action | Desktop | Touch |
| --- | --- | --- |
| Walk | Mouse wheel up/down, WASD or arrow keys | Direction pad |
| Look | Move the captured mouse | Drag the forest |
| Inspect a reachable mushroom | Aim the centred finder and left-click, or press E | Aim and tap Inspect |
| Rotate during inspection | Drag the held specimen or use rotation buttons | Drag or use rotation buttons |
| See the underside | Turn-over button or vertical drag | Turn-over button or vertical drag |
| Zoom while inspecting | Mouse wheel or slider | Slider |
| Keep, discard, put back | Inspection buttons | Inspection buttons |
| Basket | B | Basket icon |
| Cursor controls / resume | Tab, or click Resume | Pause / Resume buttons |
| Pause | Escape (does not resume on a second press) | Pause icon |
| Toggle sound | V, or speaker button in cursor-controls mode | Speaker button |
| Restart | Pause, then New walk | Pause, then New walk |

During desktop exploration the operating-system cursor is hidden and captured. The circular finder stays fixed in the centre, mouse movement turns the view, left-click targets the finder and the wheel walks forward/backward. Press Tab to pause, release the cursor and hide the finder; the sound and history controls can then be clicked normally. Press Tab again or click Resume to recapture the mouse. Escape also opens the pause menu, but never resumes automatically. Mushroom inspection releases the cursor for its controls and hides the finder. If the browser denies pointer capture, play stays paused and a message offers another Resume attempt.

Sound starts enabled on each new walk. V toggles it without releasing the mouse; muting is preserved across pause/resume. Graphics can be reduced from the pause menu. Losing focus or pointer capture pauses simulation and clears queued movement.

## The Desert

The south-east of the world, east of the forest square and south of the mountain, is a desert (`src/desert.ts`): a sandy rectangle from x 108 to 326 and z -108 to 108 (about 218 x 216 m) of barkhan dunes (crescent dunes with a gentle windward and a steep lee side, wind toward the south-east). `desertAmount(x, z)` is 0 in the forest and 1 on open sand; it eases in over a belt of about 40 m from the forest and from the foot of the mountain, and the forest's trees, bushes, grass, ferns, leaves, acorns and berries thin out and stop along it, so the woods dissolve into sand. Terrain, colours, the sand texture, walls, clamping and both maps know about it (the map shows it in sand yellow).

- **Plants** (`src/desert-flora.ts`, instanced and procedural): camel thorn (Alhagi) with spines and pink flowers, saxaul trees, ephedra, tumbleweed, dry grass tufts, dead wood, bleached bones and sandstone rocks and outcrops. They gather in the hollows between dunes and stay off the crests.
- **Camels** (`src/desert-models.ts`, `src/desert-life.ts`): two Bactrian (two-humped, shaggy, dark brown) and one Bactrian calf, two dromedary (one-humped, short sandy coat) and one dromedary calf. They are not afraid. They walk in family groups with a pacing gait, graze, lie down to rest, and when a walker comes within about 30 m they come over, stop a few metres away, turn their heads, sniff, sway their necks, chew and talk (groans, bleats, calf cries, snorts; one answers another). They never count as a disturbance for the forester and never hurt the walker.
- **Scorpions** (4 large yellow, 5 Central Asian, 4 small): they never run. Within 3.4 m (large), 2.9 m (middle) or 2.2 m (small) a scorpion turns to the walker, raises its claws and swings its tail from side to side with a loud rustle, three times. After the third swing, a walker still within 2.0 / 1.8 / 1.5 m is stung and the walk ends ("Scorpion sting" in the history); a walker who backs away calms it down.
- **Other animals:** 14 ground squirrels (susliks) that sit up on guard beside their 20 burrows (mounds with dark holes), whistle three times and dive into the hole; 3 grey monitors, 8 steppe agamas and 7 tarantulas that threaten and then run or rear up; 6 scarabs rolling dung balls and 8 darkling beetles that stand on their heads.
- **Snakes** (`src/snake.ts`): harmless Caspian whip snakes (3) and sand boas (3, half-buried when resting); venomous Central Asian cobras (2, hood spread when alarmed), sand vipers (3, sidewinding, a sizzling scale-rubbing rasp) and Halys pit vipers (2). The venomous ones follow the adder's rules (hiss, show fangs, bite and end the walk if you stay close).

Models are procedural and follow proportions from reference photographs; no photographs are bundled, so nothing is added to `ASSET_CREDITS.md`. The terrain vertex budget test now allows up to 500 000 vertices (the desert and the steppe add about 65 000).

## The Lake

North of the forest square and west of the mountain lies a lake basin (`src/lake.ts`): a lake about 90 x 150 m with a wobbling shoreline, ringed by a pale sand beach, a grassy fringe, open woods, and wooded hills that rise toward the west and north edges. The water (`src/lake-water.ts`) is ruffled by a light breeze: crossing swells, gust patches of finer ripple, glitter, and foam lapping the shore. A footpath leaves the forest trail's northern stretch and runs to a wooden pier (`src/pier.ts`); the forester walks the same path to reach anyone at the lake. A large rowing boat (`src/boat.ts`) is moored beside the pier.

- **Boat:** walk up to it and press E (or tap the prompt) to sit down; W/S, the wheel or the arrow keys row it in the direction you look, and E steps out again when the pier or the shore is within reach. On foot you can wade the shallows but not the deep water.
- **Fishing:** in the boat you hold a rod. Click to cast toward where you look, wait for the bobber to dip, click to strike, then hold the mouse button to reel in (let the line go slack too long and the fish is lost). The fish flies into a separate wicker basket standing in the bow.
- **Fish:** ten species, from a 9 cm bleak to a 110 cm pike (bleak, ruffe, roach, perch, rudd, crucian carp, bream, tench, carp, pike), each living in two haunts on the lake. The fish map (top bar) shows where each lives; the bite follows the haunts, and the visible fish swim there too. Each fish landed scores **20 points** and is counted by the separate fish counter in the top bar.

## Eagles

Twenty edible frogs (Wasserfrosch, `src/frog.ts`) live in the grass along the pond and the river, and some sit out on the pond's logs and stones or on flat river stones. They croak now and then (a synthesised, pulsed "kwek" in `src/frog-voice.ts`, with vocal sacs that swell in time). When the walker comes within 7.5 m they turn, look at them and croak very loudly; closer than 1 m they leap away toward the nearest water, dive in, swim a breaststroke to a free log or stone, climb out, rest and croak, and after a while swim back to the bank. Startling a frog does not count as a disturbance for the forester.

Two golden eagles soar above the forest on wide circles that follow the walker, so they pass overhead when you look up. Each hunts only every few minutes (about 2.5-4.5 min; the first hunts come after roughly 50 s and 2 min): it picks a rat, frog or snake on open ground 14-34 m from the walker, circles lower and lower, stoops with folded wings, seizes the animal in its talons and carries it, shrieking and thrashing, to a large stick eyrie near the top of a tall tree beside the first stretch of trail. Four downy eaglets beg and are fed there. Everything is procedural (no bundled assets): see `src/eagle-model.ts` (eagle, nest, eaglets, frog), `src/eagles.ts` (flight and hunt behaviour) and `src/eagle-voice.ts` (synthesised cries, squeals and peeps).

## Mushroom Decisions

Species names and the game's edible/poisonous classification are revealed only after keeping or discarding. Put back cancels without revealing anything. A poisonous specimen is not automatically rejected from the basket. Discarded specimens are physically thrown, settle on the terrain, and remain available for inspection. A previously identified specimen retains its revealed name. Inventory is in memory only; New walk or a reload resets it.

Keeping an edible mushroom awards **10 points**. Keeping a poisonous mushroom deducts **20 points**. Discarding or cancelling changes no points. The score starts at zero; a score below zero ends the walk immediately. Zero itself is not game over. Start a new walk to reset score, mushrooms, basket and wildlife.

The basket shows total count and weight, plus count and combined weight for every collected species. Weights are stable estimates for individual fresh fruiting bodies, not measurements. Above **2,000 g** a persistent warning appears; collection is not automatically blocked. Discarding and re-inspecting cannot change a specimen's assigned weight.

| Species | Game classification | Individual fresh-weight range |
| --- | --- | --- |
| Porcini | Edible | 80-240 g |
| Chanterelle | Edible | 8-30 g |
| Bay bolete | Edible | 45-140 g |
| Parasol mushroom | Edible | 60-180 g |
| Common morel | Edible | 10-35 g |
| Saffron milkcap | Edible | 25-80 g |
| Wood hedgehog | Edible | 20-70 g |
| Birch bolete (Подберёзовик) | Edible | 40-160 g |
| Orange birch bolete (Подосиновик) | Edible | 50-200 g |
| Slippery jack (Маслёнок) | Edible | 20-70 g |
| Honey fungus (Опёнок) | Edible | 30-120 g (tuft) |
| Green-cracking russula (Сыроежка) | Edible | 20-70 g |
| Milk mushroom (Груздь) | Edible | 60-200 g |
| Hen of the woods (Гриб-баран) | Edible | 150-450 g |
| Common puffball (Дождевик) | Edible | 8-30 g |
| Fly agaric | Poisonous | 50-150 g |
| Death cap | Poisonous | 40-100 g |
| Destroying angel | Poisonous | 35-90 g |
| Panther cap | Poisonous | 40-110 g |
| Deadly webcap | Poisonous | 12-40 g |
| Sulphur tuft | Poisonous | 5-20 g |
| Devil's bolete (Сатанинский гриб) | Poisonous | 90-300 g |
| The sickener (Сыроежка рвотная) | Poisonous | 15-50 g |
| Common earthball (Ложный дождевик) | Poisonous | 20-70 g |

Mammals watch you at their alert distance. At the closer flee distance, hares, deer, boar and rodents make two louder recorded calls before running. Escape headings curve smoothly over time while avoiding trunks and boundaries and preferring wooded routes. Calls are predecoded before Start is enabled, normalized and mixed through a limiter; pause and mute stop them. The hare uses a real rabbit growl as an explicitly documented proxy, not an authenticated European-hare call. Bears and wolves give three loud recorded warnings 2.35 seconds apart; the walk ends only after the third two-second call finishes. Slugs remain silent and crawl slowly.

There are eight hares and fifty slugs: twenty-five black-brown and twenty-five bright orange. Ten squirrels alternate ground sitting and short runs, retreat to a nearby tree when approached, climb its trunk, sit on a branch facing the player and give two recorded calls. Climbing routes follow the actual trunk and branch triangles, transformed for each tree's scale and rotation; the old fixed-offset vertical climb is not used. Surface sampling keeps the body close to bark, and upward-facing wood supports branch running and perching. Only connected, reachable boughs are selected. Their audio is a field-recorded fox-squirrel proxy for the red-squirrel model.

Blackbirds, robins, great tits, Eurasian jays and great spotted woodpeckers perch on visible tree branches. Two birds of each species sing their recorded voices every five seconds while perched, with staggered initial timing, and fly on curved routes to safer branches when approached. The forester is a skinned human character (bearded face, green ranger coat and hat) with retargeted idle, walk and run animations; the mouth, head and right hand move while he speaks. He always walks round to stand about 1.9 m directly in front of the person he is meeting and faces them. On the first meeting of a walk he greets, explains who he is and what his duty is, explains the rules of the forest, and only then gives his statement; later meetings are a greeting and the statement. Lines are pre-recorded in a male neural voice (Piper, CC0 "joe" voice) in `public/assets/forester/voice/`, lip-synced to the audio level and shown as captions; a male browser voice is the fallback. He walks round the pond and jumps across the river. `node scripts/build-forester-model.mjs` regenerates `public/assets/forester/forester.glb`; `scripts/build-forester-voice.py` regenerates the recordings from `src/forester-lines.json`.

The map (M or the map button) includes every spawned animal, with a species legend and current locations. A north-up live minimap at the bottom right tracks position and heading during exploration; on mobile it sits above the movement buttons. Every new walk reseeds animal placements, including both wolves and both bears, and changes bird perches; remote animals remain far from the starting trail. One hare stays in the wider starting-route area at a changing location.

**This is a game, not a foraging guide. Its simplified models and classifications must never be used to identify wild mushrooms for eating. There is no eating mechanic.**

## Finder and Animal Names

The centre finder uses a bright white ring and dot with a dark outline, including when no mushroom is targeted. In captured desktop gameplay, left-click an animal through the finder to show its name and distance for four seconds without pausing or releasing mouse-look. Hidden animals and animals behind trunks or terrain are not identified. If a reachable mushroom and animal overlap, the nearer target takes priority. Clicking to identify an animal does not itself award discovery points.

## Animal Discovery Points

Mushroom scoring is unchanged. One compact basket label combines mushroom points, collected count and weight; clicking anywhere on it opens the basket. The adjacent compact ANIMALS label shows **found / total in the forest** and animal points. Release the cursor with Tab, then click ANIMALS to open the per-type overview. Close or Escape dismisses the overview while paused; Resume or Tab returns to walking. The overview lists every animal type, including zero discoveries, with its own found/forest count and points. Each individual still awards **5 points once per walk**.

A discovery counts when a mammal starts fleeing, a squirrel starts its retreat to a tree, or a bird takes flight. Silent slugs count within 1.2 metres; wolves and bears count when their close-warning sequence begins. Reapproaching the same individual never adds points. Green world ticks follow discovered animals only while they are visible, within 18 metres and unobstructed by trunks, rocks or terrain. Ticks disappear when animals leave view or run behind cover; discovery points and the full-map ticks remain recorded. Starting a new walk clears animal points, per-species totals and ticks. Mushroom score history remains independent; walk-end results show both scores separately. Wildlife disturbance rules still apply.

## Standalone Release

Run `npm.cmd run package` to generate `releases/Understory-Shareable.zip` and the extracted `releases/Understory/` folder.
Generated releases are ignored by Git and can be rebuilt locally.

- **Windows/macOS:** open `Understory-Standalone.html` in a current desktop browser. It embeds the game code, models, textures, fonts and sounds and needs no server, npm installation or internet connection.
- **iOS/Android:** publish the contents of `releases/Understory/web/` at an HTTPS website root and share that website link. Open in Safari/Chrome and use Add to Home Screen/Install. After the first complete online load and service-worker installation, the game can reload offline. The same web edition supports desktop installation.
- `START-HERE.txt`, asset credits and third-party licence notices are included. The standalone HTML also embeds the notices. This is a standalone browser game/PWA, not four signed native application installers. Physical iOS/Android hardware has not been tested; browser touch emulation is not a hardware certification.

Release verification: set `UNDERSTORY_RELEASE_TEST=1` and run Playwright cases matching `shareable standalone file` and `installable web edition precaches`. The latter expects a production preview at `UNDERSTORY_RELEASE_URL` (default `http://localhost:5174`). The standalone case disables networking and verifies mushroom collection without HTTP requests.

## Checks

```powershell
npm.cmd run typecheck
npm.cmd run test
npm.cmd run build
npx.cmd playwright install chromium
npm.cmd run test:e2e
```

Playwright tests cover desktop and mobile layouts, rendered-canvas pixel variation, movement, pause, basket, inspection, zoom/rotation, cancel, keep, reset and discard. Screenshots are written under `test-results`. Chromium touch emulation is not a substitute for testing on a physical phone.

## Stream and Paths

The stream has pronounced meanders, independently uneven banks, wider pools and narrower sections. Animated surface crests show the current, which is visually deflected around in-channel stones with downstream wakes. Banks use locally refined terrain so the narrow water surface remains continuous. The water is a lightweight real-time visual flow model, not a full fluid simulation. Paths also vary in width and have feathered, irregular edges.

## Assets

Runtime models, textures, fonts and animal recordings are served locally. Attribution and licenses are listed in `ASSET_CREDITS.md`. The tree mesh is simplified for real-time rendering. Mushroom meshes, surface detail, grass blades, leaf-litter, forester, bird, squirrel and slug geometry are generated in Three.js. Wind, footsteps and collection effects are synthesized in Web Audio; animal and bird voices use licensed natural recordings. Run `node --use-system-ca scripts/download-animal-audio.mjs` to regenerate recordings and attribution; existing completed files are cached.

To regenerate downloaded assets, with internet access:

```powershell
node --use-system-ca scripts/download-assets.mjs
node scripts/optimize-assets.mjs
node --use-system-ca scripts/download-fonts.mjs
```

## Prototype Limits

- One daylight environment; no saving, quests, multiplayer or seasons.
- Mushrooms have game-friendly scale and simplified identification details. They are not botanically certified scans.
- The visible hand is a continuous organic mesh posed around the stem, with a shared hand/specimen rotation and stronger inspection zoom. It is not a motion-captured human hand.
- The five added animal types are textured procedural game models with animated limbs. Proximity reactions and local obstacle avoidance are simplified, not a full wildlife simulation.
- Performance depends on GPU/browser. Reduced detail disables sun shadows and lowers vegetation density and pixel resolution. No 60 fps guarantee has been established on physical devices.

## Extension Points

`MushroomCollection` owns specimen state, identification history and basket membership independently of Three.js. Species and spawn data can be extended without changing inventory rules. `ForestWorld` owns terrain, vegetation, lighting, wildlife and physics. `PlayerController` owns first-person movement. `InspectionController` owns hand-held rendering and pickup/release. The UI and sound modules remain separate from game state.