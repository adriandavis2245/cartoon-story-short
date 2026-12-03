"""build_all.py — sound + full GPU render + finish + motion gate in ONE run, on the user's own computer.

  Double-click RENDER.bat (Windows) or run ./render.sh (macOS/Linux) in the project folder. Both call:
  python tools/build_all.py [frames ...] [--title "Title"] [--no-audio] [--no-open] [--quiet]
  --quiet  when Claude runs it itself: phase lines only, then the report (cheap to read, no per-frame progress)

  frames   optional ranges to re-render after a story fix, e.g. 120-300 610-700. Without them it reads work/rerender.txt
           (Claude writes the ranges there, so the user just double-clicks again; renamed to .done afterwards), else
           renders all frames, resuming any already on disk, so a closed window or crash just continues.

Why: rendering a video is free on the user's GPU, but every minute Claude spends starting, waiting on and reading a
long render costs usage. With this script Claude only writes the story; the user's PC does the heavy part, and Claude
reads the short out/REPORT.txt afterwards (a few hundred words) instead of hours of render logs.

Long-form (a parent project with chapters.json): builds every chapter folder the same way (skipping chapters whose
report already says DONE and whose story is older than the video), then joins them with assemble.py. Title: --title,
else title.txt in the parent folder.

Steps: auto_sfx.mjs -> audio.py cues.json -> mix.py -> render.mjs frames -> finish.py -> qa_motion.py -> out/REPORT.txt
"""
import argparse, glob, os, re, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
P = os.path.dirname(HERE)
sys.path.insert(0, HERE)
from finish import slug  # noqa: E402

LOG = os.path.join(P, 'work', 'build.log')


QUIET = '--quiet' in sys.argv   # Claude runs it: print only the phase lines here; the report at the end has the details


def say(msg):
    if not QUIET or msg.lstrip().startswith('=='):
        print(msg, flush=True)
    with open(LOG, 'a', encoding='utf-8') as fh:
        fh.write(msg + '\n')


def run(cmd, live=False):
    """live: show the tool's own progress in the window (render). Otherwise capture and keep only the end."""
    with open(LOG, 'a', encoding='utf-8') as fh:
        fh.write('\n$ ' + ' '.join(cmd) + '\n')
    if live:
        r = subprocess.run(cmd, cwd=P)
        return r.returncode, ''
    r = subprocess.run(cmd, cwd=P, capture_output=True, text=True, encoding='utf-8', errors='replace')
    out = (r.stdout or '') + (r.stderr or '')
    with open(LOG, 'a', encoding='utf-8') as fh:
        fh.write(out)
    return r.returncode, out


def tail(text, n):
    lines = [l for l in text.splitlines() if l.strip() and not re.search(r'MODULE_TYPELESS|Reparsing|To eliminate|trace-warnings', l)]
    return lines[-n:]


def build_chapters(a):
    import json
    chs = sorted(d for d in glob.glob(os.path.join(P, 'chapters', 'ch*')) if os.path.isdir(d))
    if not chs:
        sys.exit('chapters.json found but no chapters/ch* folders: run tools/chapters.py first.')
    tt = os.path.join(P, 'title.txt')
    title = a.title or (open(tt, encoding='utf-8').read().strip() if os.path.exists(tt) else os.path.basename(P))
    t0, report, ok = time.time(), [], True
    say(f'== Long-form "{title}": {len(chs)} chapters')
    for n, d in enumerate(chs, 1):
        rep, story = os.path.join(d, 'out', 'REPORT.txt'), os.path.join(d, 'web', 'story.js')
        done = os.path.exists(rep) and open(rep, encoding='utf-8').read().startswith('BUILD DONE') and os.path.getmtime(rep) > os.path.getmtime(story)
        if done and not a.frames:
            say(f'== chapter {n}/{len(chs)} {os.path.basename(d)}: already built'); report.append(f'{os.path.basename(d)}: already built'); continue
        say(f'\n== chapter {n}/{len(chs)} {os.path.basename(d)}')
        r = subprocess.run([sys.executable, os.path.join(d, 'tools', 'build_all.py'), '--no-open'] + (['--quiet'] if a.quiet else []), cwd=d, stdout=subprocess.DEVNULL if a.quiet else None)
        first = open(rep, encoding='utf-8').read().splitlines()[:1] if os.path.exists(rep) else ['no report']
        report.append(f'{os.path.basename(d)}: {first[0]}')
        if os.path.exists(rep):
            report += ['  ' + l for l in open(rep, encoding='utf-8').read().splitlines() if 'FAIL' in l]
        if r.returncode:
            ok = False; break
    if ok:
        say('\n== joining chapters')
        code, out = run([sys.executable, 'tools/assemble.py', title])
        say('\n'.join(tail(out, 8))); report += ['Assemble: ' + ('ok' if code == 0 else 'FAILED')] + ['  ' + l for l in tail(out, 8)]
        ok = code == 0
    mp4 = os.path.join(P, 'out', slug(title) + '.mp4')
    head = [f'BUILD {"DONE" if ok else "FAILED"}  ({(time.time() - t0) / 60:.1f} min)  "{title}"', f'Video: {mp4}' if ok else 'Video: not made',
            f'YouTube chapters: {os.path.join(P, "out", "youtube_chapters.txt")}' if ok else '', '']
    with open(os.path.join(P, 'out', 'REPORT.txt'), 'w', encoding='utf-8') as fh:
        fh.write('\n'.join(head + report) + '\n\nEach chapter has its own out/REPORT.txt and work/build.log.\n')
    if a.quiet:
        print('\n' + open(os.path.join(P, 'out', 'REPORT.txt'), encoding='utf-8').read(), flush=True)
    else:
        say('\n' + '\n'.join(head) + 'Report: out/REPORT.txt  (tell Claude "render done" and it will read it)')
    return ok


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('frames', nargs='*'); ap.add_argument('--title'); ap.add_argument('--no-audio', action='store_true'); ap.add_argument('--no-open', action='store_true')
    ap.add_argument('--quiet', action='store_true', help='for Claude: no per-frame progress, ends by printing out/REPORT.txt')
    a = ap.parse_args()
    os.makedirs(os.path.join(P, 'work'), exist_ok=True); os.makedirs(os.path.join(P, 'out'), exist_ok=True)
    open(LOG, 'w', encoding='utf-8').close()
    if os.path.exists(os.path.join(P, 'chapters.json')) and os.path.isdir(os.path.join(P, 'chapters')):   # long-form parent
        ok = build_chapters(a)
        if ok and not a.no_open and os.name == 'nt':
            os.startfile(os.path.join(P, 'out'))
        sys.exit(0 if ok else 1)
    t0 = time.time(); node, py = 'node', sys.executable
    report, ok = [], True

    title = a.title
    if not title:
        m = re.search(r"export\s+const\s+TITLE\s*=\s*['\"`](.+?)['\"`]", open(os.path.join(P, 'web', 'story.js'), encoding='utf-8').read())
        title = m.group(1) if m else os.path.basename(P)
    say(f'== Building "{title}" in {P}')

    # 1. sound (seconds)
    voice = sorted(f for f in glob.glob(os.path.join(P, 'voice.*')) if os.path.splitext(f)[1].lower() in ('.mp3', '.wav', '.m4a', '.flac', '.ogg'))
    if not a.no_audio:
        if not voice:
            sys.exit('No voice.* in the project folder: copy the voiceover in as voice.mp3 (or .wav) first.')
        say('== 1/4 sound: camera whooshes, music + SFX, mix')
        for cmd in ([node, 'tools/auto_sfx.mjs'], [py, 'tools/audio.py', 'cues.json'], [py, 'tools/mix.py', os.path.basename(voice[0]), 'work/music.wav', 'work/sfx.wav']):
            code, out = run(cmd)
            if code:
                say('\n'.join(tail(out, 12))); report += [f'SOUND FAILED at {cmd[1]}:'] + tail(out, 12); ok = False; break
        else:
            report += ['Sound: ' + ' | '.join(l.strip() for l in tail(out, 3))]

    # 2. render on the GPU (the long part; render.mjs prints its own progress)
    if ok:
        rr = os.path.join(P, 'work', 'rerender.txt')   # Claude writes the shots to redo after a fix, so a plain double-click does only those
        ranges = a.frames or (open(rr, encoding='utf-8').read().split() if os.path.exists(rr) else []) or ['all']
        say(f'== 2/4 render ({", ".join(ranges)}) on this computer\'s GPU. You can leave this window open and do other things.')
        for rg in ranges:
            cmd = [node, 'tools/render.mjs', 'frames', rg] + (['--resume'] if rg == 'all' else [])
            code, _ = run(cmd, live=not a.quiet)
            if code:
                report.append(f'RENDER FAILED for frames {rg} (see work/build.log)'); ok = False; break
        if ok and not a.frames and os.path.exists(rr):
            os.replace(rr, rr + '.done')

    # 3. finish: loudness, encode, QA
    mp4 = os.path.join(P, 'out', slug(title) + '.mp4')
    if ok:
        say('== 3/4 finish: loudness, encode, QA')
        code, out = run([py, 'tools/finish.py', title])
        say('\n'.join(tail(out, 8)))
        report += ['Finish: ' + ('ok' if code == 0 else 'FAILED')] + ['  ' + l for l in tail(out, 8)]
        ok = code == 0 and os.path.exists(mp4)

    # 4. motion gate
    if ok:
        say('== 4/4 motion gate')
        code, out = run([py, 'tools/qa_motion.py', mp4])
        if 'needs OpenCV' in out:
            report.append('Motion gate: skipped (OpenCV missing: pip install opencv-python-headless)')
        else:
            keep = [l for l in out.splitlines() if re.match(r'\s*(PASS|FAIL|LOW|ok)\s', l) or 'RESULT' in l or 'hot spots' in l or 'low moving-area' in l or 'longest' in l]
            say('\n'.join(keep[-14:]))
            report += ['Motion gate:'] + ['  ' + l.strip() for l in keep[-16:]]

    mins = (time.time() - t0) / 60
    head = [f'BUILD {"DONE" if ok else "FAILED"}  ({mins:.1f} min)  "{title}"', f'Video: {mp4}' if ok else 'Video: not made', '']
    with open(os.path.join(P, 'out', 'REPORT.txt'), 'w', encoding='utf-8') as fh:
        fh.write('\n'.join(head + report) + '\n\nFull log: work/build.log\n')
    if a.quiet:
        print('\n' + open(os.path.join(P, 'out', 'REPORT.txt'), encoding='utf-8').read(), flush=True)
    else:
        say('\n' + '\n'.join(head) + 'Report: out/REPORT.txt  (tell Claude "render done" and it will read it)')
    if ok and not a.no_open:
        out_dir = os.path.join(P, 'out')
        try:
            if os.name == 'nt': os.startfile(out_dir)  # noqa: E701
            elif sys.platform == 'darwin': subprocess.run(['open', out_dir])  # noqa: E701
            else: subprocess.run(['xdg-open', out_dir])  # noqa: E701
        except Exception:
            pass
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
