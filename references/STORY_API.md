# story.js API (the only file you edit per video)

`web/story.js` is a plain ES module. The engine calls its exports every frame. Everything is a **pure function of the frame number `f`** (30 fps), so any frame renders the same way on any worker, in any order. Read the worked example in `kit/web/story.js` first: it uses every part below.

## Exports

| Export | Required | Returns |
|---|---|---|
| `TITLE` | yes | string |
| `FORMAT` | no | `'vertical'` 1080x1920 (default, Shorts) or `'landscape'` 1920x1080 (long-form) |
| `FRAMES` | yes | total frames: import `FRAMES` from `./timing_lib.js` (= voice length × 30) |
| `SHOTS` | yes | `[{id, a, b, light, in, whipDir, inLen, flashIn}]`, with `a` inclusive and `b` exclusive; they must cover 0..FRAMES. `in: 'dissolve'` (8-frame moving dissolve, the outgoing shot keeps moving and zooms) or `in: 'whip'` (6-frame speed-whip with directional blur; `whipDir` 1/-1, `inLen` frames) blends from the previous shot. `in: 'flash'` / `flashIn` = white flash (use at most once) |
| `shotAt(f)` | yes | the shot object containing f |
| `LOOP` | no | Shorts (vertical) loop by default: the last 8 frames dissolve into frame 0 so a replay flows into the hook. `false` turns it off, a number sets the frames. Long-form (landscape) never loops. |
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
- `at('word', nth=1, edge='s', lead=2)` gives the frame where the word starts, 2 frames early (reactions land 0-3 f before the word). Use `edge='e'` for the word's end. Exact words win; only when no exact word exists does a dash-joined word match by its parts (`at('looking')` finds "flooded-looking", but `at('flooded')` finds the plain word "flooded").
- `ph(i)` gives phrase i `{text, fs, fe}` in frames. Phrases split at `. , ! ? ; : —`.
- `stresses(a, b)` gives frames of long (stressed) words in a range, for head nods.
- `WORDS`, `PHRASES`, `FRAMES`.
If the script changes, re-run `timing.py`. Every shot moves with the words automatically.

## Motion (`motion.js`, import as `M`)
- Easing: `smooth smoother easeIn easeOut back spring`. `M.prog(f, a, b)` gives 0..1. `M.pulse(f, at, len)` gives a 0→1→0 bump.
- `M.camFromKeys(keys, f, {kicks, flow})`. Each key is `{f, pos, look, fov=40, roll=0, glide, ease:'flow'|'smoother'|'out'|'in'|'back'|'spring', via:[[x,y,z]...], creep=0.0035, orbit, snap, hold, cut}`.
  - `ease` defaults to `'flow'` (ramp up ~20 %, cruise, settle ~35 %). `orbit` (rad/frame, default ±0.003 alternating per key) is the slow arc around the look point during a hold. `snap: true` keeps that key's short glide (no flow stretch); `hold: true` stops the automatic in-between keys after it. `{flow: false}` turns the v3 flow behaviour off for the whole camera.
  - `creep` (default 0.0035) is the slow push-in during a hold; a NEGATIVE creep (e.g. −0.003) slowly pulls back instead, a drifting reveal (leave room behind the camera).
  - The move toward a key takes the `glide` frames that end at `key.f` (the default is the whole gap since the previous key; v3 stretches any glide to at least ~80 % of the gap, 24-60 frames, so moves cruise; holds over ~2.8 s get arcing in-between keys every ~45 frames). Between moves the camera creeps toward its look point, so it never freezes.
  - `via` points make a curved Catmull-Rom path.
  - `cut:true` jumps instead of gliding. Prefer separate shots for cuts.
  - `kicks: [{f, amp=0.06, roll=1.5}]` gives a damped ~9 Hz shake over 12 frames on impacts.
  - Eases never start at full speed: `out`, `back`, `spring` ramp up over the first ~26 % of the glide (no one-frame jolt), `in` and `linear` also ease into the stop. `snap` is the old instant-start ease-out, for a deliberate jolt only.
  - **Motion blur** is automatic: on fast camera moves the engine averages several camera positions inside a light 90° shutter (streak capped at 2.5 % of frame height), so whips and cranes read as smooth motion and faces stay sharp. Off in fast CPU mode; `render.mjs --no-mblur` / `--mblur` force it.
  - **Living camera** (on by default): a slow 1-2° roll drift, a small lateral sway and handheld float, so holds never look locked off. `{drift:false}` for a tripod, `{drift:0.5}` for half.
- **`M.poseAt(keys, f, len=7)`** — acting without snapping. `keys = [{f: at('word'), arms:'point', face:'grin', look, legs, ...}]`; spread the result into the actor: `{ id, who, x, z, ...M.poseAt(keys, f) }`. Arms tween with a tiny anticipation then overshoot, landing on `key.f`; face and other fields switch on the word with a blink; a small squash pops on each change.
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

**Cartoon scale: heads are big.** Build every set around these numbers, not real-world sizes:

| build | head width | face centre standing | face centre sitting (`legs:'sit'`) |
|---|---|---|---|
| normal | 0.52 m | 1.32 m | 1.02 m |
| stout | 0.53 m | 1.28 m | 1.01 m |
| thin | 0.49 m | 1.38 m | 1.06 m |
| kid | 0.48 m | 0.88 m | 0.71 m |

- Objects the story is about (windows, doors, signs, screens, tools) should be at least head-sized: a plane window ~0.6 × 0.85 m, a door ~1.1 × 2.1 m. Real-size props look like toys next to these heads.
- Put props characters interact with at **their** face height: a window beside a seated passenger is centred at ~1.0 m, not at a real 1.25 m.
- Camera distance for a face: ~2.5-3.2 m for a close-up (face ~35-45 % of the frame width at fov 40-46), ~4-5 m for a medium, ≥ 6 m for a group. Closer than ~2 m is a HUGE face. Interiors therefore need ~4-5 m of free floor in front of the action for the camera: make floors and ceilings deep enough.
- Macros of small objects (a hole, a button, a coin) are fine at 0.4-1 m, but keep every character's head more than ~0.7 m from the lens there (INSIDE), and route glides with a `via` point so they don't pass through a character.

**Staging cards with furniture.** Characters are flat cards that always face the camera, so 3D pieces near them can cover them:
- Keep seat backs, desks and counters **behind** the card (their front face at or behind the card's z). A seat cushion or desk edge in front of the card hides the body and any held prop.
- Small characters (`build:'kid'`) holding a `sign` hide its top half behind their own head. For a number or label that must read, use a world `lib.sign` (pops in with `scale` in `worldAt`) or give the sign to an adult.
- If a character only needs to stand next to seated people, let them stand in the aisle without a seat.
- Arrows and other "force" props that point straight away from the camera read as dots: tilt them 30-60° across the frame.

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

- Eyes glance around by themselves (a saccade every 0.6-2 s) whenever an actor has no `look`; set `look:[x,y]` to aim them, or `noDarts:true` to keep them centred.

**props** (drawn in the right hand; use `propL` for the left): `sword spear shovel hammer pickaxe book scroll mug torch lantern bag flag sign umbrella coin key letter rod bucket`. Text goes in `propOpts:{text}`. A held `sign` is drawn in front of the arms, shrinks its text to fit (about 12 characters per line at a readable size; `
` gives two lines) and never mirrors on a `flip:true` character.

## Ready-made sets (`sets.js`, import as `SETS`)
Sets already built at cartoon scale, with furniture behind the character spots and room for the camera. Use them instead of building common places from boxes, then dress them with `lib` props and signs.
```js
import * as SETS from './sets.js';
export function buildWorld(ctx) {
  return { sky: SETS.sky(ctx, { x: 400 }), jet: SETS.airliner(ctx, { x: 400 }),
           cab: SETS.cabin(ctx, { kind: 'plane' }),                       // 'plane' | 'train' | 'bus'
           lab: SETS.room(ctx, { kind: 'lab', x: -300, text: 'PRESSURE
LAB' }) };   // 'lab' | 'classroom' | 'office'
}
export function worldAt(f, W) { for (const k in W) W[k].update(f); }
```
| builder | what you get |
|---|---|
| `sky(ctx, {x, y, z, deckY=-14, puffs=34, color})` | cloud deck + puffs streaming toward −x (a subject at x seems to fly +x). `update(f, speed)` |
| `airliner(ctx, {x, y, z, s, body, stripe, tail})` | cartoon jet, 30 m fuselage, nose +x, windows on +z, gentle bob. Frame the whole plane from ≥ 30 m |
| `cabin(ctx, {x, z, kind, length=24, rows, style})` | window wall at z−1.4 with real holes and a scrolling outside view (sky / countryside / city), seats, bins or bus handles. `spots`: window seats (z−1.0, `legs:'sit'`), then aisle-side seats; `windows[i]` = {x, y, z, a, b}; `aisle.z`; `view` (material: `.color.set('#ffcf9e')` for golden hour) |
| `street(ctx, {x, z, w=40, shops:[names], cars=2, night})` | town street seen from the near sidewalk: shop fronts with signs (`shops[i]` = {x, name}), awnings, trees, lamps, and cars looping both ways on the road BEHIND the characters (background life). `spots`: 4 standing places at z−0.5; camera room on +z |
| `home(ctx, {x, z, kind:'living'\|'kitchen', w=12, wall, view})` | back wall z−5 with a window (drifting clouds, `view:'country'\|'city'`). living: sofa seats `spots[0..1]` (`legs:'sit'`), standing `spots[2]`, glowing TV, lamp, rug. kitchen: counter, fridge, stove with a rattling pot lid, `spots[0..1]` standing in front of the counter |
| `room(ctx, {x, z, kind, w=14, text, boardW})` | back wall at z−5, floor to z+10, a board with auto-fit `text` (
 for lines). `spots[0]` = presenter beside the board; lab: 2 stations, classroom: 4 kid spots (`build:'kid'`) with desks behind, office: 2 desk spots with glowing monitors. `shots.board` = a ready wide key showing board + presenter |

The `spots` are world positions: `actorsAt` → `{ x: s.x, z: s.z, legs: s.legs || 'stand' }`. Node-side checks (preflight) run without a world, so compute spots the story needs from the same numbers (or keep them in constants).

**Camera helpers** (work with any set):
- `SETS.face(x, z, {legs, build, y, scale})` → the face centre `[x, y, z]` exactly as the renderer and `qa_framing` see it.
- `SETS.shot(target, size, {yaw, tilt, fov=44, lookOffset})` → `{pos, look, fov}` at a cartoon-correct distance: `'macro'` 0.8 m, `'cu'` 3.2 m (face ~45 % wide), `'mcu'` 3.9, `'medium'` 5.0, `'wide'` 8.0, `'establish'` 13, or a number. `yaw` swings around the target (+ = camera to the right), `lookOffset` shifts the look point (e.g. `[-0.3, 0, 0]` to bring a window beside the face into frame). Spread it into a key: `{ f, ...SETS.shot(SETS.face(s.x, s.z, {legs:'sit'}), 'cu', {yaw: 0.2}), glide: 18, ease: 'out' }`.
- In a cabin, swing `yaw` positive (camera toward +x) for the window passenger so the aisle-side neighbour slides out of frame instead of being cut at the edge.

## Effects / animals: `fxAt(f)` items
`{ type, x, y, z, size=1 /*m*/, t /*0..1 progress*/, id /*stable id for animals*/, flip, species, color, unlit }`
- types: `dust smoke sparkle zzz exclaim question sweat hearts splash stars speed note drop coin leaf swirl boom animal` (`swirl` is a dark cartoon "dizzy" spiral, not a whirlpool: for draining water use small `splash` loops)
- `type:'animal'` takes `species: frog bird chicken cat dog sheep crab fish gull` (bird/gull wings, dog tail, crab claws and fish tail animate). Give each one a stable `id`.
- Drive `t` with `M.prog(f, start, end)`. Looping effects use `(f % 30) / 30`.

## World: `buildWorld({lib, tbox, toon, add, tex, unlit, THREE, M, scene, camera, model})` (may be async)
- `lib.ground(size, 'grass'|'sand'|'dirt'|'stone'|'snow'|..., {tile, texOpts:{color}})`
- `lib.hill(x, z, r, color)`, `lib.mountain(x, z, r, h, {color, snow, round})`, `lib.tree(x, z, {type:'round'|'pine'|'cypress'|'palm', s, color})`, `lib.bush`, `lib.rock`
- `lib.house(x, z, {w, d, h, wall, roof, door, wallTex:'plaster'|'brick'|'stone', ry, chimney})`, `lib.well(x, z)` (returns `.userData.water`), `lib.fence(x0, z0, x1, z1)`, `lib.water(x, z, w, d, {flow=[0.005,0.003], y, color})` (the texture flows every frame: cheap background life), `lib.starfield(x, y, z, {n=9000, r=150, size=1.5, spin=0.0028})` (drifting, twinkling star shell around a space set; call twice with different `r`/`spin` for parallax), `lib.rain({amount = 1 | f => 0..1, speed, slant})` (cartoon rain: two scrolling streak sheets that ride in front of the lens; pass a function of `f` or set `.userData.rain.amount` in `worldAt` to fade it; this is what makes storm shots pass the motion gate, while thin 1-px line rain is invisible to it)
- `lib.sign('TEXT\nLINE 2', {x, z, ry, w, post, style:'wood'|'paper'|'carved'})` makes diegetic text that always reads the right way round.
- `lib.clouds(n, {arc:[a0,a1], dist, h})` and `lib.ring(n, r, (x, z, i) => ...)`
- `tbox(w, h, d, 'planks'|'stone'|'brick'|'plaster'|'roof'|'marble'|'metal'|..., {x, y, z, ry, tile, texOpts:{color}, parent})` makes a textured box with its bottom at y and constant texel density.
- `toon({color, tex, texOpts, repeat, emissive})` gives a toon material. Pass it to `add(geometry, material, {x, y, z, rx, ry, rz, s, parent, cast, receive})`.
- Painters (paint.js): `planks stone brick plaster roof grass dirt sand marble bark leaves water metal snow fabric flat`. To add a new one, write it in the same flat-colour-plus-dark-seams style.
- Set pieces: build a `THREE.Group` pivoted where it should hinge, return it in `W`, and rotate or move it in `worldAt` from eased 0..1 progress.
- Set `mesh.userData.nd = 'hide'` on meshes that must not get ink (glows, particles, glass).

## Real 3D models: `lib.model(name, opts)` (762 free CC0 KayKit models)
```js
lib.model('medieval/buildings/yellow/building_tavern_yellow', { x: 8, z: -10, ry: -0.4, height: 8 });
lib.model('dungeon/barrel_small', { x: 1, z: 2, height: 1.1 });
lib.model('halloween/tree_pine_orange_large', { x: -6, z: -9, height: 7, tint: '#cfe0a0' });
```
- Find models with `python tools/models.py <words>`, for example `tavern`, `tree pine`, `barrel`, `grave`, `car`, `table`, `castle`. It prints each model's native size.
- Size options: `height` or `width` (metres) scales the model to fit; `s` is a raw scale (KayKit units are small, so always set `height` or `width`). `ry` rotates. Use `ground:false` to keep the model's own origin, `center:true` to centre it on x/z, and `parent` to attach it to a group for set pieces.
- Look options: `tint:'#hex'` multiplies the colours, `color` replaces them all, `emissive` adds a glow, `cast:false` turns off shadows (use it on huge background pieces).
- Every model gets the toon shading and black ink automatically. The engine waits for all models to load before the first frame.
- Packs:
  - `medieval`: houses, tavern, church, market, windmill, castle, towers, walls, bridges, trees, hills, mountains, rocks, props and hex tiles.
  - `city`: modern buildings, roads, cars, street lights.
  - `dungeon`: castle interiors, barrels, chests, torches, banners, tables, stairs.
  - `furniture`: home interiors.
  - `restaurant`: kitchens and food.
  - `halloween`: graves, pumpkins, spooky trees, fences, lanterns.
  - `space`: a sci-fi base, landers and rovers.
- Mix models with `lib.*` primitives freely. A face-on building facing the camera turns with `ry: Math.atan2(camX - x, camZ - z)`.

## Sound library (free, CC0): use it in `cues.json`
- `python tools/sounds.py <words>` searches 1,533 sound effects. Examples: `whoosh slow`, `splash`, `thud`, `spring` (a cartoon boing), `snore`, `cinematic`, `shimmer`, `crowd`, `door`, `explosion`, `footsteps`, `coin`. Run `--cats` to see the categories.
- `python tools/sounds.py --music <mood>` lists 45 music tracks. Moods: upbeat, chill, calm, funk, hiphop, lofi, chiptune, intro, sad, dark, horror, ambient, scifi, synthwave. Each track is 75 s, and each listing shows its BPM, intensity and whether it starts instantly.
- In cues: `{"at": "word:frogs", "sound": "sfx/water/splash-15"}` and `"music": {"track": "music/upbeat/happy-dance", "stop": "word:with"}`. The built-in synth `type`s still work, for example a `ribbit` or `sting` the library lacks.

## Light presets (`lightAt` or shot `light`)
`day golden night storm interior`. You can blend between two: `{a:'day', b:'golden', t}`. You can also override fields: `{...LIGHTS.day, sunEl: 20}` (import LIGHTS from engine.js). The sun is placed relative to each shot's opening camera, so every shot is lit from a good side. Fog takes the horizon colour.

## Lens
DOF is for close-ups and mediums only: `cInf` 8-14 px, with focus on the subject's eyes (the distance from the camera to the card). Wides stay sharp (`cInf:0`). A rack focus is a `focus` value eased over ~14 frames.

## Framing math (vertical 9:16; landscape below)
Faces are ~0.5 m wide (see Cartoon scale above), so a vertical close-up needs ~2.5-3 m between lens and face.
Horizontal half-width at distance d: `d · tan(hfov/2)`, where `hfov = 2·atan(tan(vfov/2)·0.5625)`. At fov 40: 4 m → ±0.73 m, 6 m → ±1.1 m. Stage people in depth, not side by side. Keep props more than 2 m from the lens. For balcony or rail shots, put the lens about 2.5 m high so the rails cross legs, not faces.

Landscape 16:9: horizontal half-width at distance d = `d · tan(hfov/2)`, `hfov = 2·atan(tan(vfov/2)·1.778)`. At fov 38: 4 m → ±2.4 m, so two-shots and groups fit side by side, and close-ups need the subject off-centre (rule of thirds) with the background telling the place. `kit/example/story_auto.js` has six landscape-tested setups.
