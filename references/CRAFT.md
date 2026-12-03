# Craft notes: ideas, scripts, shots, retention

## What makes a perfect idea for this format
- **One surprising story with a physical cause and effect you can show.** Something breaks, fills, falls, explodes, floats or vanishes.
- A clear everyman lead, stakes that escalate, doubters, and a **twist in the last line**.
- A setting you can build from simple shapes plus cards: towns, bridges, ships, castles, deserts, labs, palaces, farms, mines, islands, courtrooms.
- Mix the 10 ideas across eras and themes: ancient, medieval, 1800s, modern, science, animals, inventions, disasters, weird laws, lucky accidents, folklore.
- Anything presented as true must be checked with a web search before you offer it. If it's a legend, say so in the idea list. In the script it becomes "Legend says..." or "The story goes...".
- Never use real living people as characters, brand mascots or logos, graphic injury, or politics.

## Idea card format (Stage 2)
**N. Title** (5-8 words, curiosity-driven)
- Hook: the first spoken sentence, stated as a paradox ("A man sold the Eiffel Tower. Twice.")
- Twist: the ironic payoff, which is the last words of the video
- Why it animates: 2-3 big visual moments
- True or legend: documented history / disputed / folklore / original fable

## Script formula (≈3.7 words per second)
| Length | Words |
|---|---|
| 15 s | 55 |
| 20 s | 75 |
| 30 s | 110 |
| 45 s | 165 |
| 60 s | 220 |

1. **Hook:** sentence 1, no setup. The absurd fact.
2. **Setting:** 1-2 lines with when, where, who, and one concrete detail.
3. **Escalation:** 2-4 beats, each bigger. Others doubt or mock. Add one exaggeration joke.
4. **Pivot:** "But..." or "You see,...". This is the real mechanism, ideally with an everyday analogy.
5. **Twist / payoff:** short and ironic, the last words. If you can, make it echo the hook so the loop reads (see below).

Style rules:
- Plain spoken English with contractions. Sentences of 8-15 words. Write numbers as words.
- Never describe what the viewer already sees.
- Punctuation drives the timing: every `.` `,` `!` `?` is a phrase boundary the picture can cut on.

## Retention (directional advice; practitioner sources, not controlled data)
- **The first frame is the hook image.** Frame 0 already shows the absurd thing, with no fade-in, logo or title card. Most swipe-aways happen in the first 1-3 s.
- **Loop endings:** a last shot that visually matches the first, or a final line that pays off the hook, increases rewatches. The kit makes this easy: reuse the hook's camera key as the final key.
- **Change something every 1.5-3 s:** a cut, a camera move, a new pose, an effect. The engine's creep and idle stop dead frames, but you still have to plan beats.
- **Don't end on "follow for part 2" or a pointer to another video.** End on the payoff word.
- **15-30 s holds retention best** for most story shorts. Go 45-60 s only when the story needs it.

Sources consulted (2026): [vidIQ: get more views on Shorts](https://vidiq.com/blog/post/get-more-views-youtube-shorts/), [OpusClip: ideal Shorts length](https://www.opus.pro/blog/ideal-youtube-shorts-length-format-retention), [OpusClip: hook formulas](https://www.opus.pro/blog/youtube-shorts-hook-formulas), [Social Media Examiner: hooks and curiosity loops](https://www.socialmediaexaminer.com/youtube-shorts-hooks-and-curiosity-loops-that-explode-your-views/). Treat specific percentages in such posts as unverified.

## Shot language
- **Usually one shot per phrase.** Merge phrases shorter than about 0.6 s into the next shot.
- **Vary sizes:** hook MCU → wide reveal → two-shot → insert close-up on the key object → reaction CU → environment move for the payoff.
- **Light carries the beats.** Day is normal. Golden is decline or drama. Night is waiting, explanation or time passing. Storm is danger. A place or time jump gets `in: 'dissolve'` (calm) or `in: 'whip'` (energetic) plus a swish SFX. White flashes: 0-1 per video.
- **Continuity:** prefer continuous moves (pull back from a CU into the wide, crane, push into an object, a tilt from an insert up to a face). Avoid hard cuts (≤ 2 per video): use dissolves/whips between places.
- **Twist line:** the music stops, a sting hits, and the camera pushes in with a 3-5° roll plus a kick. The physical payoff lands on the final word.
- **Reactions land 0-3 frames before their word.** `at()` already leads by 2 frames.
- **Illustrate every sentence literally.** Props carry the jokes: a sign, a giant object, an animal.

## Look check traps (look at every stills sheet for these)
- A character cut off by the frame edge (the 9:16 frame is narrow: check the framing math in STORY_API.md).
- The camera inside a house, roof, tree, the ground or a character during a glide or a long hold. Check mid-glide frames and the END of long holds too (the slow push-in keeps moving; it is capped at ~1.8 m, but a character standing close in front of the lens can still be reached).
- A foreground prop under 2 m from the lens turns into a huge blob.
- A hero hidden behind a post, pillar or well roof.
- Distant mountains fully swallowed by fog turn into flat pale triangles. Keep them at 150-260 m, or raise the preset's `fogFar`.
- Mirrored text. Use `lib.sign`, which always reads correctly.
- Rails or posts crossing faces.
- Sets built at real-world size: a 0.4 m window next to a 0.52 m cartoon head, or a cabin too shallow for the camera to back off. Build at cartoon scale (STORY_API.md, Cartoon scale).
- A seat, desk or counter in front of a character card hiding the body or a held sign; a kid's head covering the sign they hold.
- Force arrows pointing straight away from the lens (they read as dots).
- Pose readability: a pose has to read in silhouette (`up` hands can hide behind a wide hat brim, so use `shrug` or `cheer`).
- Night shots too dark: raise `hemiI`, or use `lightAt` with `{a:'night', b:'day', t:.2}`.

## The rulebook (measured on top animated story Shorts; adapted from the Ricks Clips Style Kit by @caesarscales, MIT)
- **Title test:** the title's promise is visible in frame 0 (the Moon in the sky before it vanishes, the giant crack, the flood).
- **Triple hook in the first 2 s:** an image that asks a question + the spoken hook + a sound hit.
- **Story skeleton:** hook → what normally happens → the change → 2-3 consequences, each bigger → a turn ("But...") → payoff spectacle + a character's reaction on the last word.
- **Seven motion layers, at least three on screen at any time:** camera move, character acting (`M.poseAt`), reactors, props/set pieces, effects, background life (water flow, birds, clouds, crowds, spinning planets, starfields), light changes.
- **A new composition at least every 2.2 s** (a camera key with a fast move in and slow drift after, a new place, or a big set change).
- **Background life never stops.** Dead frames come from static wide shots of empty sky or sand: bring the camera closer to moving things, add animals or crowds.
- **3-6 signs/labels** per Short (they read instantly with sound off). **≥ 4 hue families.** No frames that show only a body part.
- **Ending:** the biggest image of the video (a pull-back, a spectacle) and a reaction, landing on the final word. No "follow for part 2".
- **Sound:** music under the voice (−18 dB), SFX on actions (≈ −14 dB, peaks ≤ −10 dB), voice compressed 3:1, master −14 LUFS.
- **Check it:** `python tools/qa_motion.py out/<slug>.mp4` must PASS (it prints the weak seconds to fix).
- **How the gate sees motion:** it shrinks the video to 180x320 and counts pixels that move *differently from the camera*. So a pan alone adds little; a dolly or crane with near and far objects (parallax) adds a lot. Thin things (1-px rain lines, tiny distant birds) vanish at that size. Big fixes for "avg moving area": `lib.rain` in storms, flowing water (`lib.water` with `flow` ≈ [0.015, 0.006]) over large areas, crowds or flocks, and closer cameras on moving things.


## Smooth camera (what makes it feel like a top story channel)
**Flow (v3, measured frame by frame on Ricks Clips "Why Perfect Railroads Don't Work", 599K likes):** the picture changes ~4.5x more per frame than our v2 renders (median 11.7 vs 2.6 luma levels at 72x128) and the camera is travelling on ~75 % of frames. Moves last 1-1.5 s: ~6 frames ramp up, a long even-speed cruise, ~10 frames settle, and only short settles (0.2-0.5 s) before the next move. Fast moves streak with heavy motion blur, scene changes are zoom-blur dissolves, and the camera rides low and close to textured surfaces (rails, planks, gravel, rock) with a wide lens, so near-ground parallax makes even modest moves read as speed. How to get it:
- **A new camera key every 30-45 frames** (1-1.5 s), each to a clearly different composition (15-40 deg of arc, or 30-60 % closer/farther, or a crane up/down). Leave `glide` out or use 24-45: the default ease is `'flow'` and the engine stretches every move to at least ~80 % of the gap (24-60 frames), so the camera cruises from one composition straight into the next. `snap: true` on a key keeps its short glide; `hold: true` keeps a long hold still-ish.
- Long holds (> 2.8 s) automatically get in-between keys that arc ~9 deg around the subject every 1.5 s, and every hold slowly orbits as it creeps; still, plan real moves for every line of narration.
- **Low and close for outdoor/action shots:** camera at 0.5-1.2 m, a textured surface or prop within 1-3 m of the lens (ground, rails, fence, table edge), fov 55-70 for travel shots. Near parallax is what reads as speed.
- **Detail everywhere the camera passes close:** textured ground, clutter, trim. Flat-coloured planes near the lens read as static even when the camera moves.
- `preflight.mjs` prints `flow: camera travelling N%` (aim >= 55 %) and names the slowest shots.
- **Pull-backs:** finished Shorts are checked for pull-back frames (picture zooming out, target ≥ 14 %); push-in creeps alone score ~5 %. Plan one reveal per scene: start close on a detail and glide back to show the place (glide 20-45, same subject, no turn), or hold with `creep: -0.003`. `preflight.mjs` estimates the share before rendering and names the shots without one.
- Each composition is reached by ONE flowing move that lands on the word (`ease:'flow'`, the default; `'out'` for a punchier arrival). Then the camera creeps and orbits until the next move starts; it never parks.
- Big turns (> 90 degrees) need a longer glide (20-28 frames) and usually a `via` point so the camera arcs around the subject instead of spinning in place.
- Glides into consecutive keys must fit in the gap between them; the engine clamps them, which makes the move faster, so space keys at least ~14 frames apart.
- `kicks` only on real impacts (1-3 per video). `ease:'snap'` (instant start) only for a deliberate jolt.
- Check before rendering: `node tools/preflight.mjs` (syntax + `qa_camera.mjs`: jolts > 6 deg/frame^2, moves > 30 deg/frame + `qa_framing.mjs`: empty sets, cropped / huge / tiny faces, lens inside a character).
- Use `at(word, n)` with the nth EXACT word; a dash-joined word ("flooded-looking") only matches by its parts when no exact word exists.
