# Abyssal Garden

**A dreamy underwater world you can swim through, right in your browser.**

Towering kelp forests, sunbeams pouring through a rippling surface, a sunken ship, manta rays gliding overhead.
And all of it is made by code: no images, no 3D models, no sound files. The whole world fits in **one 96 KB HTML file**.

![Kelp forest with a stone whale tail and a manta ray](.github/screenshots/whale-fluke.jpg)

## Try it

1. Download [`index.html`](index.html).
2. Open it in **Chrome** or **Edge** on a desktop computer.
3. Wait a few seconds while the world is built, then press **Dive in** and start swimming.

Nothing to install, and it works offline. It needs a browser with **WebGPU**. If you see *"This scene needs WebGPU"*, update your browser or switch to Chrome / Edge.

## What's down there

- **Kelp forests** that sway in the current and sparkle with tiny gold and green specks (in this fork every kelp has its own height, and each one reaches above half the depth of the water it stands in)
- **Light rays** streaming down from a wavy surface, with shimmering caustics on the sea floor
- **A sunken wooden ship**, a **giant stone whale tail**, rock arches, canyons and boulder fields (in the original the boulders hang in mid water; in this fork they lie on the sea floor)
- **Manta rays**, schools of fish, rising bubbles and drifting particles
- **More sea life** (added in this fork): clownfish living in host anemones, pufferfish that blow themselves up when you come close and let the air out again over about ten seconds once you leave them alone (two of them are the bigger, spotted kind with long spines), moray eels looking out of holes in the rocks and between the planks of the shipwreck, turning their heads a little to watch you, squid jetting through open water in small schools, moon jellyfish near the surface and large violet medusas with running lights deeper down; on the floor, the rocks and the walls, neon anemones in five colours swaying in the current, giant clams with patterned mantles that snap shut when you come close, and spiral-shelled snails; grey reef sharks and a loose group of hammerheads patrolling the open water; barracudas that hang still, burst off in a straight line and stop dead, strike through schools of small fish, shoot past you, and now and then come up beside you for a long look before they are gone again; blue and orange crabs that scurry off sideways and crouch when you come within two or three metres, and walk home when you have gone; abalone on the rocks that clamp down when you are close
- **More plants** (added in this fork): seagrass meadows on the open sandy floor that lie down and stand up together as the current passes, bull kelp (a thin stalk up to 17 m tall, a float, long streamers trailing from it), ruffled translucent sea lettuce on the rocks, and tufts of red feather seaweed on rocks, walls, the wreck and the foot of the whale's tail
- **More corals** (added in this fork): brain corals with their maze of grooves on the open floor, sea fans standing across the current on rocks and walls (a lattice of branches cut out by the shader), and red cushion coral in small groups on the rocks
- **A purple grotto** with glowing magenta ground cover, coral and barrel sponges
- **A soundscape** made up as you listen: a deep rumble, distant whale calls, soft chimes and bubbles

| | |
|---|---|
| ![Shipwreck](.github/screenshots/shipwreck.jpg) | ![Looking up through the kelp](.github/screenshots/kelp-forest.jpg) |
| ![Barrel sponges](.github/screenshots/sponge-garden.jpg) | ![Light rays over the kelp basin](.github/screenshots/light-rays.jpg) |

![The purple grotto](.github/screenshots/purple-grotto.jpg)

## Controls

| | Keyboard & mouse |
|---|---|
| Look around | Move the mouse |
| Swim | `W` `A` `S` `D` |
| Up / down | `E` / `Q` |
| Swim faster | Hold `Shift` |
| Jump to a viewpoint | `1` to `6` (the spots in the screenshots) |
| Visit the animals | `N` hops to the next kind of animal; keep pressing to go round them, a different individual each lap |
| Visit the new plants | `P` hops to the next place worth seeing them from: a meadow, a bull kelp, a sea-lettuce patch, a red-seaweed patch |
| Menu | `Esc` releases the mouse and opens the menu with the list of controls; **Resume** takes you back |
| Sound on / off | `M` (sound starts when you dive in) |
| Performance stats | `H` |
| Detail level | **Low**, **Medium** or **High** in the menu (reloads the page) |

Things the address bar understands: `index.html?at=squid` (or `clown`, `puffer`, `eel`, `moon`, `medusa`, `anemone`, `clam`, `snail`, `shark`, `hammer`, `barracuda`, `crab`, `abalone`, `braincoral`, `seafan`, `redcoral`; add `&i=3` for another individual, `&i=-1` for the last one) starts the camera next to one of the new animals; `index.html?parade` lines one of each up in front of the first viewpoint, for comparing them in the same light; `index.html?stats` writes a few counts to the browser's console (boulders, kelp leaves, clownfish, morays, corals, the sharks' sizes and loops, and how many crabs, morays and sharks stand in each viewpoint's picture) and names any animal whose numbers are not finite; `index.html?plants` does the same for the four new plants (`?plants=1`..`4` starts close to each clump, `5`..`8` where each grows by itself; it combines with `parade`); `index.html?look=x,y,z,tx,ty,tz` puts the camera at x,y,z looking at tx,ty,tz (metres; y is 0 at the surface and negative below; a height written with an `f`, as in `6f`, is measured up from the sea floor at that spot) and `&t=40` starts the scene's clock at that second; and `index.html?from=<url>` adds a **Back** button to the menu that leads to a page on the same site (this is how [NTK-TV](https://github.com/sergio-caracas/NTK-TV) opens the garden).

The seabed, cliffs and arches are solid: you glide along the rock instead of swimming into it, and you still fit through every tunnel and arch. Kelp, plants, corals, sponges, loose rocks, the boulders, the ship and the whale tail you can swim through.

**On a touchscreen:** hold one finger down to swim forward and slide it to steer. Put a second finger down to go faster. The `≡` button in the corner opens the menu. Phones always show the scene in landscape and start on Low or Medium detail. (Touch support is experimental.)

## Detail levels

The **Low**, **Medium** and **High** buttons in the menu pick the detail level; the current one is lit. Each level is the same world, built with less in it:

| Level | What it is | Picked on a first visit for |
|---|---|---|
| **High** | The full scene | Computers |
| **Medium** | Half of the leaves, sparkles and pebbles; small rocks, sponges and corals cast no shadows | Phones with 8 GB of memory |
| **Low** | A quarter of the leaves, no anti-aliasing, coarser rocks and corals, simpler lighting, 480p to start with | Other phones, and computers with 4 GB of memory or less |

If loading crashes the tab, or the graphics driver gives up, the page starts again one level lower. Your browser remembers the level, and the resolution and draw distance the scene settled on, for the next visit.

## How it works

- The seabed is sculpted on your graphics card every time the page opens, then decorated with about two million kelp leaves and plants, tens of thousands of rocks, and thousands of sponges, corals and fish.
- Everything is drawn with **WebGPU** directly. No game engine or 3D library is used.
- The ship, whale tail, mantas, fish and corals are built from simple mathematical shapes.
- The sound is synthesized live with the Web Audio API.
- It's built to run smoothly: about 180 fps at 2560×1440 on an RTX 5070 Ti. On slower hardware it aims for 60 fps by lowering first the resolution and then how far away plants and rocks are drawn, in small steps. The scene is already running, blurred, behind the start menu, so most of that tuning is done before you dive in. A low-end phone (Samsung Galaxy A16) reaches about 20 fps at 670×372 on Low.

## Make it your own

The readable source code is in the [`source`](source) folder. To change something and rebuild `index.html` you need [Node.js](https://nodejs.org) 18 or newer:

```bash
cd source
npm install
npm run build
```

This writes a new `index.html` next to this README. `npm run build:readable` writes an unminified version instead, which is easier to debug in the browser's developer tools.

`npm run build:dev` writes a separate `dev.html` with two extra tools that are not part of `index.html`: `F` flies the camera along a one-minute path through the whole world, and `B` runs that flight as a benchmark and reports frame and GPU times.

| File | What's inside |
|---|---|
| [`source/src/world.js`](source/src/world.js) | The world layout: rock walls, arches, tunnels, kelp forests, sponge gardens, fish schools, mantas, the ship and the whale tail, and where the new animals live (near the end of `makeWorld`). **A good place to start.** |
| [`source/src/creatures.js`](source/src/creatures.js) | The animals added in this fork: their meshes, how each one moves and how its skin is painted (see [The new animals](#the-new-animals)) |
| [`source/src/shaders.js`](source/src/shaders.js) | The look: water and fog colors, lighting, kelp, rocks, the water surface and light rays (WGSL shader code) |
| [`source/src/main.js`](source/src/main.js) | The renderer, the camera, the controls, the six viewpoints and the camera path the world is laid out around; the `KINDS` table that says how each new animal is drawn, and the animal tour (`N`) |
| [`source/src/audio.js`](source/src/audio.js) | The soundscape |
| [`source/src/quality.js`](source/src/quality.js) | The detail levels: which one a device starts on, and what is remembered between visits |
| [`source/src/math.js`](source/src/math.js) | Noise, random numbers and mesh-building helpers |
| [`source/src/dev.js`](source/src/dev.js) | Development tools (fly-through and benchmark), only in `dev.html` |
| [`source/template.html`](source/template.html) | The page around the scene: loading bar, start menu, links and their styles |

### The new animals

They live in their own file, [`source/src/creatures.js`](source/src/creatures.js), which holds for each kind:

- **a mesh builder** (`meshAnemone`, `meshClam`, `meshSnail`, `meshClown`, `meshPuffer`, `meshEel`, `meshSquid`, `meshMoon`, `meshMedusa`). Each takes a quality: 2 is the detailed mesh, 1 the one used up close on Low detail, 0 the simple one drawn at a distance. A vertex is 20 bytes: position, normal, a weight (how much that vertex moves), and four small numbers the shaders paint with (which part of the animal it is, two pattern coordinates, an id). The helper class `CMesh` at the top makes grids, tubes, fans and domes with those filled in;
- **a pair of shaders** in `W_CRE` (`vsClown` / `fsClown` and so on). The vertex shader moves the animal: where it is on its path, then fins, jaws, arms, bells and valves by part and weight. The fragment shader paints the skin from the pattern coordinates (bars, spots, honeycomb, ribs, canals) and hands it to the shared `skin()` function, which lights it like the rest of the scene: sun through the moving caustics, the scene's shadow map, light from the water around, light through thin fins, a wet highlight, then the water in between.

What the garden does with them is in [`main.js`](source/src/main.js), in the `KINDS` table: one line per kind with its shaders, mesh, the distance up to which the detailed mesh is drawn (`near`), the distance at which it stops being drawn (`far`) and how it moves. Every frame `cullKinds()` goes through the animals, drops the ones behind the camera, outside the view or too far, and sorts the rest into a near and a far run, so only what you can see is drawn and only what is close gets the detailed mesh. The two jellyfish are see-through: they are drawn after the water, the farthest first, the far side of each bell before the near side.

Where they are is decided by the generator near the end of `makeWorld` in [`world.js`](source/src/world.js): 8 numbers per animal (each array has a comment saying what they mean). Clownfish get a host anemone planted for them and live around its crown, and small groups of two or three have also moved in at some of the ordinary neon anemones (the two nearest each viewpoint and about one in six of the rest), keeping within a body length or so of the arms; eels are anchored to a point on their rock's own surface, facing the most open water, and only where the packed end of the body stays inside the rock (the nearest rocks 4 to 16 m ahead of each viewpoint get one turned toward the viewpoint; a viewpoint with no such rock gets a hole in a slope of the ground, or failing that a boulder of its own, so every viewpoint has a moray in its picture; size 0.8 to 1.35, which is a body 14 to 26 cm deep with 0.5 to 1.8 m of it outside the hole; up to 56 in rocks on High, 28 on Low); more morays live in the wreck: `makeWorld` knows the hull's shape (`shipPt`) and its breaches (`shipHole`, `shipBreaches`) and puts 10 of them (5 on Low) between the planks, clear of the breaches and of the parts in the ground (`?at=eel&i=wreck`, `&j=1` and so on for the next ones); a third kind of moray, orange-brown with blue spots that glimmer faintly, lives only where the least sky light arrives (the generator reads the baked light volume, takes wall and slope points with at most 30 % sky light and keeps 18 at least 8 m apart, 9 on Low: `?at=eel&i=-1` goes to one of them); anemones, clams and snails stand on the sea floor, on rocks and on walls, and nothing is planted inside a sponge or coral. Low detail halves the group sizes. The five neon colours are the `neon()` function in `creatures.js`.

Two tools in `source/tools` are for checking changes:

- [`creature-viewer`](source/tools/creature-viewer) builds a small page that draws a single animal with the real shaders, close up, at any moment of its animation;
- [`scene-shots`](source/tools/scene-shots) renders the whole garden to pictures without a graphics card, using the software WebGPU in headless Chromium (slow, a few seconds a frame, but it is the real scene). `scene.py <site root> <out dir> "par:parade@3" "eel:at=eel@3"` writes `par.png` and `eel.png`.

### Sharks, barracudas, crabs, abalone

Added in a second round, built the same way (mesh builder, shader pair, a line in `KINDS`, a block of their own in `makeWorld`):

- **grey reef shark** (`meshShark`, `vsShark` / `fsShark`) and **hammerhead** (`meshHammer`, `vsHammer` / `fsHammer`): each reef shark (3 to 4 m long) has a patrol loop of its own in open mid water, a little over 1 m/s, and every viewpoint has a shark's or the hammerheads' loop in its picture where the water leaves room for one (five or six sharks on High, three to six on Low); the hammerheads (4.6 to 5.8 m) share one loop as a loose group, each a little further out and 8 to 11 m behind the one before. They began at half that length and looked tiny beside the garden's manta rays, which are 7 to 10 m across. The generator only accepts a loop with open water all the way round, clear of the boulders, the wreck, the whale's tail and dense kelp, and gives each viewpoint one where it can;
- **barracuda** (`meshCuda`, `vsCuda` / `fsCuda`, steered by `cudaUpdate` in `main.js`): bars on the upper flank, dark blotches below, a dark tail with pale tips, a jutting lower jaw. They live in loose groups; each group has up to 14 spots in open water and the straight lines between them that the generator found free. A barracuda hangs facing the current, then dashes (10 to 14 m/s) to another spot and stops dead. Some dashes go through the middle of a school of small fish, some close past the diver, and about once a minute the nearest one comes up beside the diver, a little ahead, holds there for 4 to 8 seconds with its head turned to look, and shoots off (at once, if you turn on it). `?cuda=dash`, `pass`, `strike` or `stare` makes the nearest one do that again and again, and `&watch` keeps the camera turned to it;
- **crab** (`meshCrab`, `vsCrab` / `fsCrab`, moved by `crabUpdate`): blue ones and orange ones, 0.3 to 0.46 m across the shell, eight walking legs that step in turn. Some stand in the open in front of each viewpoint, beyond the distance at which they run; the rest are at the foot of rocks, on top of them and along the swim paths. When the diver comes within 2.5 m a crab bolts sideways for 1.5 to 2.5 m and crouches; when the diver has been more than 5 m away for 3 seconds it walks home (`CRAB_SEE`, `CRAB_DASH`, `CRAB_SAFE`, `CRAB_WAIT`). The generator measures each crab's home ground in a ring of directions (how far it can run before a rock, a coral or a step in the floor, and how the floor rises that way), so a crab neither runs into things nor floats;
- **abalone** (`meshAbalone`, `vsAbalone` / `fsAbalone`): a low ear-shaped shell with its row of breathing holes, the foot and a fringe of feelers showing round the edge; it pulls them in and clamps down when the diver is close;
- **pufferfish**: no longer on a timer. `pufferUpdate` blows one up in half a second when the diver is nearer than 1.7 m plus the fish's own size, and lets it down over ten seconds once the diver is farther than 3 m plus its size (`PUFF_NEAR`, `PUFF_OFF`, `PUFF_UP`, `PUFF_DOWN` in `main.js`). A seed of 1 or more is the bigger spotted kind with long spines: one is near the first viewpoint, one near the fourth.

**Animals with a memory.** A shader cannot remember what happened a second ago, and these need to. A kind that does puts a function `update` on its line in `KINDS`; `updateKinds()` calls it once a frame, before the culling, as `update(dt, t)`. In it the kind may rewrite its animals' 8 numbers and fill four more per animal (`kind.c`), which reach the shaders as `c` in `struct CI`. For trying things out: `&calm` stops the crabs and pufferfish reacting to the camera, `&hurry=10` runs their clocks ten times as fast, `&debug` puts the tables in `window.__garden` for test scripts, and `&hide=crab,shark` leaves kinds out.

### The new corals

Brain coral, sea fan and red cushion coral are built like the animals (a mesh builder and a shader pair in `creatures.js`, one line each in `KINDS`), because they need patterns of their own:

- **brain coral** (`meshBrain`, `fsBrain`): a lumpy dome. The grooves are stripes that run one way across the coral and are bent by a smooth field in space (sines of the position at two scales), so they meander side by side as on the real thing; no texture, no seam, three colourings;
- **sea fan** (`meshFan`, `vsFan`, `fsFan`): a small flat sheet that stands nearly upright on its rock (a little towards the rock's normal), faces the current and bends with it. The branches are not geometry: the fragment shader draws ribs that fork three times and the links between them, and discards the rest. From far off, where the lattice would be finer than a pixel, it is drawn as a darker sheet so it does not sparkle;
- **red cushion coral** (`meshCushion`, `fsCushion`): a lumpy cushion dotted with polyps, its lower third inside the rock so that no edge stands free on a curved boulder, darker in the hollows between its lumps; like the clownfish it shows part of its red by itself, because red is the first colour the water takes away.

They are placed by the block that starts with `rseed(21)` near the end of `makeWorld`: brain corals on open floor that the sky light reaches, fans on walls, ledges and the tops of floor rocks, red coral on rocks, and a few of each where every viewpoint looks. `?at=braincoral`, `?at=seafan` and `?at=redcoral` go to them.

### The new plants

Seagrass, bull kelp, sea lettuce and red feather seaweed are leaves like the kelp: the same vertex shader in `W_LEAF` (`shaders.js`) bends them, as leaf types 8 to 12, and a fragment shader of their own (`fsV`) paints them, with the same sun, caustics, shadow map and fog as everything else. The bull kelp's float is one quad drawn as a rounded pear (`vsBulb` / `fsBulb`). They all lean and sway with one current (`CUR` in the shader, `FLOW` in `world.js`), the one the kelp uses.

They are planted by the last block of `makeWorld` in `world.js`, with a random stream of its own, so the rest of the world stays exactly where it was: meadows on flat sandy floor (`sandy`, `tryMeadow`), bull kelp in open water away from the kelp forest and the swim path (`tryBull`, `bullGroup`), lettuce and red seaweed on floor rocks, rock faces, the wreck and the whale's tail (`lettuceAt`, `redAt`), and a few patches placed where each viewpoint can see them (`colonies`). Nothing is planted in a sponge, a coral or on an anemone, clam or snail.

They are drawn in distance bands like the kelp (`vegBand` and the `pVeg…` pipelines in `main.js`): full blades up close, fewer rows further off, and a thinned set of wider blades in the distance. On High detail there are about 95,000 seagrass blades in 29 meadows, 58 bull kelp, 311 lettuce rosettes and 521 red tufts; Low detail has about half. They receive shadows but do not cast them.

Some easy first tweaks:

- **Water color:** `WCOL` (blue-green water) and `PCOL` (purple grotto) near the top of the shared scene code in `shaders.js`
- **Caustics and the water surface:** both read one small water texture (`W_WATER` in `shaders.js`: 20 travelling waves; `r` = fine light pattern, `g` = large light pattern, `ba` = slope) through the lookups in `S_WAT`, two layers at 7.3 m and 17.9 m turned against each other and bent so no repeat shows. `WSPEED` sets how fast the water moves, `WL1` / `WL2` the size of the two layers, and the gain and exponent in `causI` how strong and how crisp the light on the floor is
- **Sunlight color:** `SUNC` right next to them
- **Brightness and light rays:** `EXPO` and `RAYS` in `main.js`
- **Swimming speed:** search for `26 : 7` in `main.js` (fast speed : normal speed)
- **How much of the new plants:** the counts in the last block of `makeWorld` (meadow radius and density in `tryMeadow`, the number of bull kelp sites, the rock and wall loops for lettuce and red seaweed)
- **How many animals:** the group sizes in the `SCH` fish schools and in the clownfish / pufferfish / squid / jellyfish sections of `world.js`
- **How far off the animals are drawn, and with which mesh:** `near` and `far` in the `KINDS` table in `main.js`

## License

[MIT](LICENSE): free to use, change and share, including in your own projects.
