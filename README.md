# create-cartoon (repo: cartoon-story-short)

A Claude skill that turns a voiceover and a script into a vertical (1080x1920) animated cartoon short. The look is flat 2D bean-head characters in a colourful 3D toon world, with ink outlines, depth of field, gliding cameras, music and sound effects. Every tool and asset it uses is free.

## Install
- **Claude Code (desktop or CLI):** clone or unzip this repo anywhere, then run `python install.py`, or `python install.py --fix` to also install any missing tools. Restart Claude Code.
- **Upload only the skill file:** upload `SKILL.md` as a skill or plugin on any Claude account. On first use, the skill downloads this repo to `~/.cartoon-story-short/repo` and checks its tools by itself.
- **Free Claude, fastest way:** in the Claude desktop app, add the free Desktop Commander extension (Settings > Extensions) and upload the skill. Claude then builds on your own PC: exact Whisper word timing and GPU rendering (a 60 s Short renders in a few minutes). Without it, the free chat's cloud sandbox still works, but renders on CPU (about 30-75 min for 60 s) and times words only to the phrase.

## Use
Type `/create-cartoon` (or ask Claude to "make a cartoon short").
1. It asks how long the video should be.
2. It asks for your voiceover and script.
3. It builds the video automatically: timing, shots, 3D world, characters, music and sound effects, mix, render, and quality checks.

## Requirements
Python 3.9+, Node 18+, ffmpeg, Playwright with Chromium, numpy and Pillow. `kit/tools/doctor.py --fix` installs whatever is missing. A GPU is recommended: about 20 fps at 1080x1920 on a GTX 1050 Ti.

## What's inside
- `kit/web/`: the render engine (three.js r160, toon shading, ink pass, DOF, grade), the canvas character library, painters and motion, plus the example story.
- `kit/web/assets/models/`: 762 KayKit 3D models (CC0).
- `kit/sounds/`: 1,533 sound effects and 45 music tracks (CC0).
- `kit/tools/`:
  - setup, doctor
  - transcribe (Whisper.cpp), timing
  - render, sheet
  - audio, mix, finish
  - sounds and models search
  - test voice
- `kit/remotion/`: a Remotion project for live Studio preview, optional captions and rendering.
- `references/`: the story API reference and the craft notes.

## Credits and licences
- **Code:** written for this skill.
- **three.js:** MIT (`kit/web/vendor/THREE_LICENSE.txt`).
- **3D models:** KayKit by Kay Lousberg, CC0.
- **Music:** HoliznaCC0, CC0.
- **Sound effects:** Kenney, rubberduck, artisticdude, bart, unicaegames, Alvana Audio, and wyzowl/sfx-kit, all CC0. See `kit/sounds/CREDITS-alvana.md`.
- **Remotion:** free licence for individuals and teams of up to 3 people.
- **Whisper.cpp:** MIT.
