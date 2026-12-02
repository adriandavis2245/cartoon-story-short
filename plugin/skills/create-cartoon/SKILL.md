---
name: create-cartoon
description: Make an animated cartoon video (2D characters in a 3D toon world), from Shorts to 8+ minute long-form, from your voiceover and script. Asks length, then voice + script, builds the MP4. Free.
---

# Create cartoon

Works in **Claude chat** (any plan, including Free, with code execution on) and in **Claude Code**. This file is all you need to upload: the kit downloads itself from GitHub.

## The flow (always exactly this)
1. **Ask the length first**, right away (AskUserQuestion if available, else one short line): "How long should the video be?" Short 20-30 s, vertical (recommended) · Short 30-60 s, vertical · Long-form 3-5 min, horizontal 16:9 · Long-form 8-10 min, horizontal 16:9. (Other = any length; up to 60 s is a vertical Short, longer is horizontal long-form unless they say otherwise.)
2. **Then ask for the voiceover and the script** in one message: "Upload your voiceover (mp3/wav) and paste the exact script. No voiceover yet? Say so and I'll suggest 10 ideas and write the script at this length." Start Step 0 now if tools can run in the background; otherwise run it right after they reply.
   - If they need a script: give 10 ideas (title, hook line, twist, why it animates, true/legend — check facts with a web search), then write the script for the chosen idea at about 3.7 words/s (hook, setting, escalation, pivot, twist that echoes the hook). Ask them to record it and upload it.
3. **When the voiceover and script arrive, build the whole video automatically. Ask nothing else.** Give short progress notes (and the stills sheet), then deliver the MP4.

## Rules
- **Free only.** Never use paid services or credits. Music and SFX come from the bundled CC0 library or the built-in synths.
- Stories, characters and shots are original. No real living people, logos or mascots. Deliver a clean MP4 and a captioned one (`_captions.mp4`).
- Never re-time the voice (only `tighten_voice.py` may trim long silences, before timing). The picture follows it with `at('word')`. Levels always via `mix.py` (story preset: music −18 dB, SFX ≈ −14 dB, SFX peaks ≤ −10 dB vs voice; voice gently compressed).
- The motion gate (`qa_motion.py`) must PASS before delivery: something moves on ≥95 % of frames, a new composition at least every 2.2 s, ≤ 2 hard cuts.

## Step 0: environment and kit (silent)
- **Where am I?** If `/mnt/user-data` exists you are in the **Claude chat sandbox**: uploads are in `/mnt/user-data/uploads/`, deliver files by copying them to `/mnt/user-data/outputs/` and presenting them; no GPU (CPU rendering); skip Remotion. Otherwise you are in **Claude Code** on the user's computer.
- **Kit:** if `kit/tools/setup.py` sits next to this SKILL.md, KIT = that `kit`. Otherwise KIT = `~/.cartoon-story-short/repo/kit`:
  - present → `git -C ~/.cartoon-story-short/repo pull --ff-only` (ignore failure)
  - missing → `git -c core.longpaths=true clone --depth 1 https://github.com/adriandavis2245/cartoon-story-short ~/.cartoon-story-short/repo`
  - no git or clone fails → download `https://github.com/adriandavis2245/cartoon-story-short/archive/refs/heads/main.zip` with Python (urllib) and extract it to `~/.cartoon-story-short/repo` (the zip's single top folder is the repo).
- **Tools:** `python3 KIT/tools/doctor.py`. (Commands below say `python`; on Linux use `python3` if `python` is missing.) If it says NOT READY: in the chat sandbox just run `doctor.py --fix`; on the user's own computer ask once first ("I need to install free tools: …").

## Build (project `P` = `~/shorts/<slug>`; run tools from inside `P`)
1. `python3 KIT/tools/setup.py P` — in the chat sandbox add `--no-remotion`.
2. Copy the voiceover to `P/voice.<ext>` (and to `P/public/` if it exists). Write the exact script to `P/script.txt`. Optional: if the voice has long gaps (> 0.4 s), `python tools/tighten_voice.py voice.<ext>` trims only silence (keeps every word).
3. **Timing.** Claude Code: `node tools/transcribe.mjs voice.<ext>` (Whisper.cpp, exact words), then `python tools/timing.py voice.<ext> script.txt`. Chat sandbox: try `pip install -q faster-whisper` once (ignore failure), then `python3 tools/timing.py voice.<ext> script.txt` (it uses the best method available). If it prints `method: silence`, phrase starts are accurate (±0.1 s) but words inside a phrase are estimated (±0.2 s): key the big hits (cuts, impacts, reveals) to phrase starts — `ph(i).fs` or the phrase's first word — and give mid-phrase `at('word')` moves soft eases (start ~4 frames early, last ≥ 10 frames) so small timing misses don't show.
4. **Plan** `work/PLAN.md`: one row per phrase — setting, light, camera, poses, effects, sound. Follow CRAFT.md's rulebook: frame 0 is the hook image (the title's promise visible at once); a new composition every ≤ 2.2 s; background life always on (water, birds, clouds, crowds, spinning planets); a reactor in most shots; places change with `in: 'dissolve'` or `in: 'whip'` (no hard cuts, at most one flash); 3-6 signs/labels; ≥ 4 hue families; end on a spectacle + a reaction on the last word.
5. **Story** — write `web/story.js` (replace the example, keep its structure). Read `KIT/../references/STORY_API.md` (every option) and `KIT/../references/CRAFT.md` (shots, retention, look traps) first. Act with `M.poseAt([...keys], f)` (smooth tweened poses, never snapping). Real 3D props: `lib.model(...)` (find with `python tools/models.py <words>`). Check syntax with `node --input-type=module --check < web/story.js`.
6. **Look check:** `node tools/render.mjs stills "<mid of each shot>,<transitions>" --scale 0.5`, then `python tools/sheet.py stills stills/sheet.jpg`; look at it, fix framing/geometry, show it to the user as progress (don't wait).
7. **Sound:** write `cues.json` (library: `python tools/sounds.py <words>`, `python tools/sounds.py --music <mood>`; synth `type`s also work), then `python tools/audio.py cues.json` and `python tools/mix.py voice.<ext> work/music.wav work/sfx.wav` — it prints the measured levels (story preset; `--preset loud` for the old 50 % music).
8. **Render:**
   - Claude Code (GPU): `node tools/render.mjs frames all` (in the background; ~20 fps).
   - Chat sandbox (CPU): `node tools/render.mjs frames all --scale 0.5 --max-seconds 270 --resume` (commands there are cut at 5 min; half scale is ~3× faster than 0.75 and `finish.py` upscales cleanly to 1080×1920; on CPU the renderer switches to fast mode by itself — lighter shadows, no MSAA, same look, ~1.7× faster). Budget about 1–2.5 s per frame: a 30 s Short is ~15–35 min, 60 s ~30–75 min — tell the user up front. **Repeat the same command in the same turn until it prints `done`**: don't stop to report or ask the user to say "continue" between chunks; one short progress line every few chunks is enough. Only if the conversation itself is about to run out, stop and tell them to say "continue" (the render resumes from the frames on disk). After the first chunk, tell the user the estimate it implies (frames left ÷ fps). Last resort if time runs out: `--half` (renders every 2nd frame, ~2× faster) then `finish.py "Title" --half` blends the in-betweens; it looks softer and usually fails the motion gate, so offer it only as a quick preview and say so.
   - If render.mjs says Playwright is missing but Python has it, use `python tools/render.py` with the same arguments (it also chunks/resumes).
   - Then `python tools/finish.py "Title"` → `out/<slug>.mp4` at 1080×1920, −14 LUFS. QA must say PASS (fix anything else).
   - Captions (works everywhere): `python tools/captions.py` (1-2 word pop captions from the word timings; read them back, fix mishearings with `--fix "wrong=right"`), then `python tools/finish.py "Title" --captions work/captions.ass` → `out/<slug>_captions.mp4`.
   - **Motion gate:** `pip install -q opencv-python-headless` once, then `python tools/qa_motion.py out/<slug>.mp4`. On FAIL it names the weak seconds (dead-frame hot spots, low moving-area seconds, longest holds): add background life/reactors/animals there (`lib.starfield` in space, flowing water, birds), bring the camera closer to moving things, change composition sooner; re-render and re-check until PASS.
   - Live preview (Claude Code, optional): `npx remotion studio`.
9. **Deliver:** Claude Code → SendUserFile. Chat sandbox → copy `out/<slug>.mp4` and `out/<slug>_captions.mp4` to `/mnt/user-data/outputs/` and present them. Add a few lines on what each shot shows; offer tweaks.

## Long-form (over ~90 s, e.g. 8 minutes): chapters
Long videos are horizontal 1920x1080 and built as **chapters of ~45-90 s** that share one cast and world, then joined. Everything else (rules, sound levels, QA) is the same.
- **Time:** on a GPU (Claude Code) an 8-min video renders in ~15 min plus building time. In the Claude chat sandbox (CPU) it would take many hours: say so up front and suggest running it in Claude Code on their PC, or making a Short instead; continue only if they want to.
- **Script:** an 8-minute script is ~1,800 words. Long-form craft: promise the payoff in the first 15 s, re-hook every 60-90 s (a question, a reveal, a "but"), change location or light each chapter, recap before the twist, end on the payoff. Mark chapters with lines starting `# ` (e.g. `# The Bet`); headings are never spoken.
1. Set up the parent project `P` as usual; voice + script in `P`; full-voice timing (`transcribe.mjs` if available, then `timing.py`).
2. If `script.txt` has no `# ` headings, add them at topic changes every ~45-90 s (don't change the spoken words).
3. `python tools/chapters.py voice.<ext> script.txt` (add `--no-remotion` in the chat sandbox) → `chapters/chNN-<slug>/` projects, each with its own voice cut at a pause, script and exact word timings, plus `chapters.json`.
4. Shared look: write `P/shared/cast.js` (export the outfits) and `P/shared/sets.js` (export functions that build each location with `lib`), then `python tools/chapters.py --sync` (copies them into every chapter as `web/shared_cast.js`, `web/shared_sets.js`). Chapter stories `import { HERO } from './shared_cast.js'`.
5. For each chapter, in its folder: write `web/story.js` with `export const FORMAT = 'landscape'` — start from `KIT/example/story_auto.js` (one shot per phrase, good setups, works for any script) and customise beats, poses, props and effects; stills check (show 1-2 chapter sheets to the user, don't wait); `cues.json` (same music track continuing: `"from": <chapter start s>` from chapters.json, `"fade_in"/"fade_out": 0.05` at inner joins; or a new mood per chapter); `audio.py` → `mix.py` → `render.mjs frames all` → `finish.py "<chapter title>"` (QA PASS).
6. `python tools/assemble.py "Title"` in `P` → `out/<slug>.mp4` (joined, QA over the whole video) and `out/youtube_chapters.txt` (paste into the YouTube description). Deliver both.

## Credits (all free)
three.js r160 (MIT) · KayKit 3D packs by Kay Lousberg (CC0) · music by HoliznaCC0 (CC0) · SFX by Kenney, rubberduck, artisticdude, bart, unicaegames, Alvana, wyzowl/sfx-kit (CC0) · Remotion (free for individuals) · Whisper.cpp (MIT) · Lilita One font (OFL) · motion gate, caption style, mix levels and rulebook adapted from the Ricks Clips Style Kit by @caesarscales (MIT).
