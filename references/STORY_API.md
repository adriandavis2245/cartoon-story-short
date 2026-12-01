# story.js API (the only file you edit per video)

`web/story.js` is a plain ES module. The engine calls its exports every frame. Everything is a **pure function of the frame number `f`** (30 fps), so any frame renders the same way on any worker, in any order. Read the worked example in `kit/web/story.js` first: it uses every part below.

## Exports

| Export | Required | Returns |
|---|---|---|
| `TITLE` | yes | string |
| `FRAMES` | yes | total frames: import `FRAMES` from `./timing_lib.js` (= voice length × 30) |
| `SHOTS` | yes | `[{id, a, b, light, flashIn}]`, with `a` inclusive and `b` exclusive; they must cover 0..FRAMES |
| `shotAt(f)` | yes | the shot object containing f |
| `camAt(f)` | yes | `{pos:[x,y,z], look:[x,y,z], fov, roll}` (usually `M.camFromKeys(keys, f, {kicks})`) |
| `buildWorld(ctx)` | yes | builds the 3D set once; returns a handle object `W` for animation |
| `worldAt(f, W)` | no | moves set pieces (doors, collapses, water level, visibility) |
| `actorsAt(f)` | no | list of character cards for this frame |
| `fxAt(f)` | no | list of effect / animal cards for this frame |
| `dofAt(f)` | no | `{focus: metres, cInf: px}`, where cInf is the blur size at 1080 wide (0 = sharp) |
| `lightAt(f)` | no | a preset name, `{a:'day', b:'golden', t:0.4}` to blend, or a custom object. Defaults to the shot's `light` |
| `gradeAt(f)` | no | `{flash 0..1, flashCol, sat, gain, fade 0..1}` |

Units are metres. +Y is up. Characters stand on y=0 unless you give them `y`. Cameras usually look toward −Z.

## Timing helpers (`timing_lib.js`), so you never hard-code frames
- `at('word', nth=1, edge='s', lead=2)` gives the frame where the word starts, 2 frames early (reactions land 0-3 f before the word). Use `edge='e'` for the word's end.
- `ph(i)` gives phrase i `{text, fs, fe}` in frames. Phrases split at `. , ! ? ; : —`.
- `stresses(a, b)` gives frames of long (stressed) words in a range, for head nods.
- `WORDS`, `PHRASES`, `FRAMES`.
If the script changes, re-run `timing.py`. Every shot moves with the words automatically.

## Motion (`motion.js`, import as `M`)
- Easing: `smooth smoother easeIn easeOut back spring`. `M.prog(f, a, b)` gives 0..1. `M.pulse(f, at, len)` gives a 0→1→0 bump.
- `M.camFromKeys(keys, f, {kicks})`. Each key is `{f, pos, look, fov=40, roll=0, glide, ease:'smoother'|'out'|'in'|'back'|'spring', via:[[x,y,z]...], creep=0.0025, cut}`.
  - The move toward a key takes the `glide` frames that end at `key.f` (the default is the whole gap since the previous key). Between moves the camera creeps toward its look point, so it never freezes.
  - `via` points make a curved Catmull-Rom path.
  - `cut:true` jumps instead of gliding. Prefer separate shots for cuts.
  - `kicks: [{f, amp=0.06, roll=1.5}]` gives a 7-frame flip-shake on impacts.
- `M.walk(f, f0, f1, speed=1.3)` returns `{dist, phase}`. Move the card by `dist` and pass `legs:'walk', phase`.
- `M.laugh(f, seed)` returns `{tilt, bob}`. `M.idle`, `M.blinkAt`, `M.nods(f, frames)` and `M.path(points, t)` are also available.
- The engine already adds breathing, sway and blinks to every character. Pass `still:true` or `noBlink:true` to switch them off.

## Characters: `actorsAt(f)` items
```js
{ id:'tomas', who: OUTFIT, x, z, y=0, scale=1, flip=false, tilt=0 /*deg, pivots at feet*/,
  arms:'hang', legs:'stand', phase /*walk cycles*/, face:'neutral', look:[dx,dy] /*-1..1 pupils*/,
  headTilt /*deg*/, bob /*0..1 head nod*/, prop:'shovel', propAng, propOpts:{text,color}, propL, propAngL,
  tears, blob /*contact shadow, default true*/, groundY, yaw /*lock rotation instead of facing camera*/ }
```
A card is 1.35 × 2.25 m. An adult is about 1.65 m tall. Use `scale` for kids and giants, and `build:'kid'` for child proportions.

**Outfit** (`who`): `{ skin, hair:{style, color}, top:{style, color, inner}, shoes, hat:{type, color, band, crest}, beard:{type, color}, extras:[...], build, capeColor, apronColor, tieColor, scarfColor, beltColor, sleeves:false }`
- hair.style: `short long bald bun spiky curly pony sides`
- top.style: `shirt tunic coat robe dress armor vest`
- hat.type: `cap top bowler straw helmet crown hood chef wizard hardhat bandana`
- beard.type: `full mustache goatee`
- extras: `glasses apron cape belt tie scarf badge`
- build: `normal stout thin kid tall`

**arms**: `hang point pointL wave up hip cross reach lift cheek temple thumb shrug hold holdR belly shield spear facepalm run cheer dig` (`wave` and `dig` animate on their own)

**legs**: `stand walk run sit kneel jump wide tiptoe`

**face**: `neutral happy laugh grin sad cry angry shout surprised shock scared worried smug determined stubborn squint sleepy snore dizzy love confused talk`

**props** (drawn in the right hand; use `propL` for the left): `sword spear shovel hammer pickaxe book scroll mug torch lantern bag flag sign umbrella coin key letter rod bucket`. Text goes in `propOpts:{text}`.

## Effects / animals: `fxAt(f)` items
`{ type, x, y, z, size=1 /*m*/, t /*0..1 progress*/, id /*stable id for animals*/, flip, species, color, unlit }`
- types: `dust smoke sparkle zzz exclaim question sweat hearts splash stars speed note drop coin leaf swirl boom animal`
- `type:'animal'` takes `species: frog bird chicken cat dog sheep` (bird wings and dog tail animate). Give each one a stable `id`.
- Drive `t` with `M.prog(f, start, end)`. Looping effects use `(f % 30) / 30`.

## World: `buildWorld({lib, tbox, toon, add, tex, unlit, THREE, M, scene, camera})`
- `lib.ground(size, 'grass'|'sand'|'dirt'|'stone'|'snow'|..., {tile, texOpts:{color}})`
- `lib.hill(x, z, r, color)`, `lib.mountain(x, z, r, h, {color, snow, round})`, `lib.tree(x, z, {type:'round'|'pine'|'cypress'|'palm', s, color})`, `lib.bush`, `lib.rock`
- `lib.house(x, z, {w, d, h, wall, roof, door, wallTex:'plaster'|'brick'|'stone', ry, chimney})`, `lib.well(x, z)` (returns `.userData.water`), `lib.fence(x0, z0, x1, z1)`, `lib.water(x, z, w, d, {flow})`
- `lib.sign('TEXT\nLINE 2', {x, z, ry, w, post, style:'wood'|'paper'|'carved'})` makes diegetic text that always reads the right way round.
- `lib.clouds(n, {arc:[a0,a1], dist, h})` and `lib.ring(n, r, (x, z, i) => ...)`
- `tbox(w, h, d, 'planks'|'stone'|'brick'|'plaster'|'roof'|'marble'|'metal'|..., {x, y, z, ry, tile, texOpts:{color}, parent})` makes a textured box with its bottom at y and constant texel density.
- `toon({color, tex, texOpts, repeat, emissive})` gives a toon material. Pass it to `add(geometry, material, {x, y, z, rx, ry, rz, s, parent, cast, receive})`.
- Painters (paint.js): `planks stone brick plaster roof grass dirt sand marble bark leaves water metal snow fabric flat`. To add a new one, write it in the same flat-colour-plus-dark-seams style.
- Set pieces: build a `THREE.Group` pivoted where it should hinge, return it in `W`, and rotate or move it in `worldAt` from eased 0..1 progress.
- Set `mesh.userData.nd = 'hide'` on meshes that must not get ink (glows, particles, glass).

## Light presets (`lightAt` or shot `light`)
`day golden night storm interior`. You can blend between two: `{a:'day', b:'golden', t}`. You can also override fields: `{...LIGHTS.day, sunEl: 20}` (import LIGHTS from engine.js). The sun is placed relative to each shot's opening camera, so every shot is lit from a good side. Fog takes the horizon colour.

## Lens
DOF is for close-ups and mediums only: `cInf` 8-14 px, with focus on the subject's eyes (the distance from the camera to the card). Wides stay sharp (`cInf:0`). A rack focus is a `focus` value eased over ~14 frames.

## Framing math (vertical 9:16)
Horizontal half-width at distance d: `d · tan(hfov/2)`, where `hfov = 2·atan(tan(vfov/2)·0.5625)`. At fov 40: 4 m → ±0.73 m, 6 m → ±1.1 m. Stage people in depth, not side by side. Keep props more than 2 m from the lens. For balcony or rail shots, put the lens about 2.5 m high so the rails cross legs, not faces.
