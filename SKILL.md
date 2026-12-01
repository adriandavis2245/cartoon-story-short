---
name: cartoon-story-short
description: Make a vertical animated cartoon short (2D characters in a 3D toon world) from your voiceover and script. Asks length, then voice and script, then builds the MP4. Free tools only.
---

# Cartoon story short

Works in **Claude chat** (any plan, including Free, with code execution on) and in **Claude Code**. This file is all you need to upload: the kit downloads itself from GitHub.

## The flow (always exactly this)
1. **Ask the length first**, right away (AskUserQuestion if available, else one short line): "How long should the video be?" 15-20 s · 20-30 s (recommended) · 30-45 s · 45-60 s.
2. **Then ask for the voiceover and the script** in one message: "Upload your voiceover (mp3/wav) and paste the exact script. No voiceover yet? Say so and I'll suggest 10 ideas and write the script at this length." Start Step 0 now if tools can run in the background; otherwise run it right after they reply.
   - If they need a script: give 10 ideas (title, hook line, twist, why it animates, true/legend — check facts with a web search), then write the script for the chosen idea at about 3.7 words/s (hook, setting, escalation, pivot, twist that echoes the hook). Ask them to record it and upload it.
3. **When the voiceover and script arrive, build the whole video automatically. Ask nothing else.** Give short progress notes (and the stills sheet), then deliver the MP4.

## Rules
- **Free only.** Never use paid services or credits. Music and SFX come from the bundled CC0 library or the built-in synths.
- Stories, characters and shots are original. No real living people, logos or mascots. No captions unless asked.
- Never edit or re-time the voice. The picture follows it with `at('word')`. Music −6 dB (50 %) vs voice, SFX ≤ −6 dB, always via `mix.py`.

## Step 0: environment and kit (silent)
- **Where am I?** If `/mnt/user-data` exists you are in the **Claude chat sandbox**: uploads are in `/mnt/user-data/uploads/`, deliver files by copying them to `/mnt/user-data/outputs/` and presenting them; no GPU (CPU rendering); skip Remotion. Otherwise you are in **Claude Code** on the user's computer.
- **Kit:** if `kit/tools/setup.py` sits next to this SKILL.md, KIT = that `kit`. Otherwise KIT = `~/.cartoon-story-short/repo/kit`:
  - present → `git -C ~/.cartoon-story-short/repo pull --ff-only` (ignore failure)
  - missing → `git -c core.longpaths=true clone --depth 1 https://github.com/adriandavis2245/cartoon-story-short ~/.cartoon-story-short/repo`
  - no git or clone fails → download `https://github.com/adriandavis2245/cartoon-story-short/archive/refs/heads/main.zip` with Python (urllib) and extract it to `~/.cartoon-story-short/repo` (the zip's single top folder is the repo).
- **Tools:** `python3 KIT/tools/doctor.py`. (Commands below say `python`; on Linux use `python3` if `python` is missing.) If it says NOT READY: in the chat sandbox just run `doctor.py --fix`; on the user's own computer ask once first ("I need to install free tools: …").

## Build (project `P` = `~/shorts/<slug>`; run tools from inside `P`)
1. `python3 KIT/tools/setup.py P` — in the chat sandbox add `--no-remotion`.
2. Copy the voiceover to `P/voice.<ext>` (and to `P/public/` if it exists). Write the exact script to `P/script.txt`.
3. **Timing.** Claude Code: `node tools/transcribe.mjs voice.<ext>` (Whisper.cpp, exact words), then `python tools/timing.py voice.<ext> script.txt`. Chat sandbox: try `pip install -q faster-whisper` once (ignore failure), then `python3 tools/timing.py voice.<ext> script.txt` (it uses the best method available; the no-install fallback is phrase-accurate).
4. **Plan** `work/PLAN.md`: one row per phrase — setting, light, camera, poses, effects, sound. Frame 0 is the hook image; vary shot sizes; light for beats; `flashIn` on time jumps; twist = music stop + sting + push-in with roll; payoff on the last word.
5. **Story** — write `web/story.js` (replace the example, keep its structure). Read `KIT/../references/STORY_API.md` (every option) and `KIT/../references/CRAFT.md` (shots, retention, look traps) first. Real 3D props: `lib.model(...)` (find with `python tools/models.py <words>`).
6. **Look check:** `node tools/render.mjs stills "<mid of each shot>,<transitions>" --scale 0.5`, then `python tools/sheet.py stills stills/sheet.jpg`; look at it, fix framing/geometry, show it to the user as progress (don't wait).
7. **Sound:** write `cues.json` (library: `python tools/sounds.py <words>`, `python tools/sounds.py --music <mood>`; synth `type`s also work), then `python tools/audio.py cues.json` and `python tools/mix.py voice.<ext> work/music.wav work/sfx.wav` — confirm music −6.0 dB and SFX ≤ −6.0 dB vs voice.
8. **Render:**
   - Claude Code (GPU): `node tools/render.mjs frames all` (in the background; ~20 fps).
   - Chat sandbox (CPU): `node tools/render.mjs frames all --scale 0.75 --max-seconds 500 --resume` and **repeat the same command until it prints `done`** (each run stops cleanly before the command time limit and prints `PARTIAL … left`). Tell the user roughly how long (CPU ≈ 2–6 s per frame).
   - If render.mjs says Playwright is missing but Python has it, use `python tools/render.py` with the same arguments (it also chunks/resumes).
   - Then `python tools/finish.py "Title"` → `out/<slug>.mp4` at 1080×1920, −14 LUFS. QA must say PASS (fix anything else).
   - Captions (Claude Code only): `npx remotion render Short out/remotion.mp4 --props='{"captions":true}'` then `python tools/finish.py "Title" --video out/remotion.mp4`. Live preview: `npx remotion studio`.
9. **Deliver:** Claude Code → SendUserFile. Chat sandbox → copy `out/<slug>.mp4` to `/mnt/user-data/outputs/` and present it. Add a few lines on what each shot shows; offer tweaks.

## Credits (all free)
three.js r160 (MIT) · KayKit 3D packs by Kay Lousberg (CC0) · music by HoliznaCC0 (CC0) · SFX by Kenney, rubberduck, artisticdude, bart, unicaegames, Alvana, wyzowl/sfx-kit (CC0) · Remotion (free for individuals) · Whisper.cpp (MIT).
