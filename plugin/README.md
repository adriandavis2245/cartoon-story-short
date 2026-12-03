# Create Cartoon — Claude plugin

Turns **your voiceover + script** into a finished animated cartoon video: 2D bean-head characters in a colourful
3D toon world, gliding cameras, music, sound effects. Vertical Shorts (20-60 s) or long-form 16:9 (3-10 min).
Every tool and asset is free. Type **/create-cartoon** (or ask "make a cartoon short").

## Which file do I upload?
| Where you use Claude | Upload | Speed for a 60 s Short |
|---|---|---|
| Claude Code (desktop app Code tab or CLI) | `create-cartoon-plugin.zip` as a plugin, or run `python install.py` from the GitHub repo | ~5-10 min, exact word timing (Whisper), GPU |
| Claude desktop app chat + the free **Desktop Commander** extension ("PC mode") | `create-cartoon-skill.zip` as a skill | ~5-10 min, exact word timing (Whisper), GPU |
| Claude chat (web or app, any plan incl. Free) with code execution on | `create-cartoon-skill.zip` as a skill | ~30-75 min (CPU), word timing to the phrase |

The skill downloads its kit (engine, 762 CC0 3D models, music and sound library) from
https://github.com/adriandavis2245/cartoon-story-short on first use into `~/.cartoon-story-short`.

## How a build goes
1. Claude asks how long the video should be.
2. You upload your voiceover (mp3/wav) and paste the exact script. No voiceover yet? It suggests 10 ideas and writes the script.
   In PC mode just attach it too: Claude finds the same file on your computer (Downloads, Desktop, Documents, Music).
3. It builds everything by itself: word timing, shot plan, 3D world and characters, stills check and sound plan.
4. On your own PC (Claude Code or PC mode) it renders on your GPU by itself, quietly (the render is free; Claude only
   reads a short report), runs the quality checks, fixes and re-renders weak shots if needed, and hands you the MP4
   (one clean video, no captions). Prefer to start it yourself? Ask, and it gives you RENDER.bat to double-click.

## Tips
- The script must match the recording word for word; the picture is timed to the words.
- Free chat (claude.ai, no PC access): Claude builds the whole video except the frames, then gives you a small
  render pack (zip). Unzip it and double-click RENDER.bat (Mac/Linux: bash render.sh): your own PC renders it for free in a
  few minutes and also makes the word timing exact. No more running out of tools halfway through a CPU render.
  (Phone only? Ask Claude to render in the chat instead: slow, in chunks, say "continue" if it stops.)
- Need tools on your own PC (ffmpeg, Node, Python, Playwright)? Claude asks once, then installs them (free).

## What's inside this zip
- `skills/create-cartoon/SKILL.md` — the instructions Claude follows
- `skills/create-cartoon/references/` — the story API and the craft rulebook (also in the kit)
- `.claude-plugin/plugin.json` — plugin manifest

MIT licence. Credits: three.js (MIT), KayKit models (CC0), HoliznaCC0 music (CC0), Kenney and other CC0 SFX,
Whisper.cpp (MIT), Lilita One font (OFL); motion gate and style rules adapted from the Ricks Clips Style Kit by @caesarscales (MIT).
