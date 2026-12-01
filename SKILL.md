---
name: cartoon-story-short
description: Make a vertical (1080x1920) animated cartoon story short — flat 2D bean-head characters in a colourful 3D world (real CC0 3D buildings and props) with ink outlines, depth of field and gliding cameras — from the user's voiceover and script to a finished MP4 with free CC0 music and sound effects. Asks the length, then the voiceover and script, then builds everything automatically. 100% free tools. Self-installs its kit from GitHub on any account. Use for any cartoon short or animated story video request.
---

# Cartoon story short

## The flow (always exactly this)
1. **Ask the length first**, right away, with AskUserQuestion: "How long should the video be?" Options: 15-20 s, 20-30 s (Recommended), 30-45 s, 45-60 s.
2. **Then ask for the voiceover and the script** in one plain message: "Upload your voiceover (mp3/wav) and paste the exact script. No voiceover yet? Say so and I'll suggest 10 ideas and write the script at this length." While waiting, run Step 0 in the background.
   - If they need a script: give 10 ideas (title, hook line, twist, why it animates, true/legend; verify facts with a web search), then write the script for the chosen idea at about 3.7 words/s (hook, setting, escalation, pivot, twist that echoes the hook). Ask them to record it and upload it.
3. **When the voiceover and script arrive, build the whole video automatically. Ask nothing else.** Send the stills sheet as progress (don't wait), then the finished MP4.

## Rules
- **Free only.** Never use paid services or credits (no ElevenLabs generation). Music and SFX come from the bundled CC0 library or the built-in synths.
- Stories, characters and shots are original. No real living people, logos or brand mascots. No captions unless asked.
- Never edit or re-time the voice. The picture follows it with `at('word')`. Music sits at −6 dB (50 %) vs voice; SFX ≤ −6 dB. Always mix with `mix.py`.

## Step 0: get the kit (silent, every run)
- `<skill>` is the folder that holds this SKILL.md. If `<skill>/kit/tools/setup.py` exists, KIT = `<skill>/kit`.
- Otherwise (only SKILL.md was uploaded) KIT = `~/.cartoon-story-short/repo/kit`:
  - present → `git -C ~/.cartoon-story-short/repo pull --ff-only` (ignore failure when offline)
  - missing → `git -c core.longpaths=true clone --depth 1 https://github.com/adriandavis2245/cartoon-story-short ~/.cartoon-story-short/repo`
  - no git → download `https://github.com/adriandavis2245/cartoon-story-short/archive/refs/heads/main.zip` and extract it there with Python's zipfile.
- Run `python KIT/tools/doctor.py`. If NOT READY, ask once ("I need to install free tools: …") then `python KIT/tools/doctor.py --fix`.

## Step 4: build (from the project folder `<P>` = `~/shorts/<slug>`)
1. `python KIT/tools/setup.py <P>` (copies engine + tools + Remotion files; links the shared packages, 3D models and sounds).
2. Save the voiceover as `<P>/voice.<ext>` and also copy it to `<P>/public/`; write the exact script to `<P>/script.txt`.
3. Timing: `node tools/transcribe.mjs voice.<ext>` (Whisper.cpp, free, exact words) then `python tools/timing.py voice.<ext> script.txt`.
4. Plan `work/PLAN.md` (one row per phrase: setting, light, camera, poses, effects, sound). Frame 0 = hook image; vary shot sizes; light for beats; `flashIn` on time jumps; twist = music stop + sting + push-in with roll; payoff on the last word.
5. Write `web/story.js` (replace the example; keep its structure). Use `lib.model(...)` for real 3D buildings/props (`python tools/models.py <words>` to find them), `lib.*` helpers, cards from `cast.js`. Full reference: `references/STORY_API.md`, craft: `references/CRAFT.md`.
6. Look check: `node tools/render.mjs stills "<mid of each shot>,<transitions>" --scale 0.5`, `python tools/sheet.py stills stills/sheet.jpg`, read it, fix framing/geometry traps, send the sheet to the user.
7. Sound: write `cues.json` with library sounds (`python tools/sounds.py <words>`, `python tools/sounds.py --music <mood>`) or synth types; `python tools/audio.py cues.json`; `python tools/mix.py voice.<ext> work/music.wav work/sfx.wav` → confirm music −6.0 dB, SFX ≤ −6.0 dB.
8. Render: `node tools/render.mjs frames all` (run in background; GPU ~20 fps) then `python tools/finish.py "Title"` → `out/<slug>.mp4`, QA must say PASS.
   - Captions requested: `npx remotion render Short out/remotion.mp4 --props='{"captions":true}'` (run in background, ~10 s per second of video) then `python tools/finish.py "Title" --video out/remotion.mp4`.
   - Live preview for the user: `npx remotion studio` in `<P>`.
9. Deliver with SendUserFile and a few lines per shot. Offer tweaks or captions.

## Credits (all free)
three.js r160 (MIT) · KayKit 3D packs by Kay Lousberg (CC0) · music by HoliznaCC0 (CC0) · SFX by Kenney, rubberduck, artisticdude, bart, unicaegames, Alvana (CC0) and wyzowl/sfx-kit (CC0) · Remotion (free for individuals and teams ≤3) · Whisper.cpp (MIT).
