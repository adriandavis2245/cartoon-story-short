"""chapters.py — split a long-form video (e.g. 8 minutes) into chapter projects that are built one by one and joined.

  python tools/chapters.py voice.wav script.txt [--target 75] [--no-remotion]
  python tools/chapters.py --sync                       copy shared/*.js into every chapter again after editing them

Before: run timing on the FULL voice in this project (tools/transcribe.mjs if available, then tools/timing.py) so
work/words.json exists. Chapters come from lines starting with '#' in script.txt ("# The Bet"); without them the script
is split automatically at sentence ends every ~--target seconds.

Makes chapters/chNN-<slug>/ (a normal project: web/ tools/ ... via setup.py) with its own voice.wav cut at the quietest
moment between chapters (never inside a word), its own script.txt, and shared/*.js (cast outfits, set builders) copied
into web/ as web/shared_<name>.js (import './shared_cast.js') so every chapter uses the same characters and places. Writes chapters.json (id, title, start, end, dir).
Then for each chapter: timing -> story -> stills -> sound -> render -> finish, and finally tools/assemble.py.
"""
import argparse, json, os, re, shutil, subprocess, sys
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
from _audio import load, duration

KIT = open('.kit').read().strip() if os.path.exists('.kit') else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
norm = lambda w: re.sub(r"[^a-z0-9']", '', w.lower())


def slug(t):
    return re.sub(r'[^a-z0-9]+', '-', t.lower()).strip('-')[:40] or 'chapter'


def read_chapters(text, words, target):
    """-> [(title, [script words], text)]"""
    chunks, cur_title, cur = [], None, []
    for line in text.splitlines():
        if line.strip().startswith('#'):
            if cur or cur_title:
                chunks.append((cur_title, ' '.join(cur)))
            cur_title, cur = line.strip().lstrip('#').strip(), []
        elif line.strip():
            cur.append(line.strip())
    chunks.append((cur_title, ' '.join(cur)))
    chunks = [(t, s) for t, s in chunks if norm(s)]
    if len(chunks) > 1 or chunks and chunks[0][0]:
        return [(t or f'Part {i + 1}', s) for i, (t, s) in enumerate(chunks)]
    # automatic: sentence groups of ~target seconds
    sents = re.split(r'(?<=[.!?])\s+', chunks[0][1]); out, cur, n0 = [], [], 0
    wi = 0
    for snt in sents:
        k = len([w for w in snt.split() if norm(w)]); cur.append(snt); wi += k
        t = words[min(wi, len(words)) - 1]['e'] if words else 0
        if t - n0 >= target:
            out.append(' '.join(cur)); cur = []; n0 = t
    if cur:
        if out and len(' '.join(cur).split()) < 25:
            out[-1] += ' ' + ' '.join(cur)
        else:
            out.append(' '.join(cur))
    return [(f'Part {i + 1}', s) for i, s in enumerate(out)]


def quiet_cut(env, hop, lo, hi):
    """Quietest 10 ms point in [lo, hi] seconds."""
    a, b = int(lo / hop), max(int(lo / hop) + 1, int(hi / hop))
    seg = env[a:b]
    return (a + int(np.argmin(seg))) * hop if len(seg) else (lo + hi) / 2


def sync_shared(chapter_dirs):
    files = [f for f in os.listdir('shared') if f.endswith('.js')] if os.path.isdir('shared') else []
    for d in chapter_dirs:
        for f in files:
            shutil.copy2(os.path.join('shared', f), os.path.join(d, 'web', 'shared_' + f))   # never clobber engine files (cast.js!)
    return files


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('voice', nargs='?'); ap.add_argument('script', nargs='?')
    ap.add_argument('--target', type=float, default=75); ap.add_argument('--no-remotion', action='store_true'); ap.add_argument('--sync', action='store_true')
    a = ap.parse_args()
    if a.sync:
        man = json.load(open('chapters.json', encoding='utf-8'))
        print('synced', sync_shared([c['dir'] for c in man['chapters']]), 'into', len(man['chapters']), 'chapters'); return
    if not (a.voice and a.script):
        sys.exit(__doc__)
    if not os.path.exists('work/words.json'):
        sys.exit('work/words.json missing: run tools/timing.py on the FULL voice first (and tools/transcribe.mjs before it if available).')
    words = json.load(open('work/words.json', encoding='utf-8'))
    text = open(a.script, encoding='utf-8').read()
    chs = read_chapters(text, words, a.target)
    # map chapters onto the timed words by word count (timing.py words follow the script order, '#' lines excluded)
    counts = [len([w for w in s.split() if norm(w)]) for _, s in chs]
    if sum(counts) != len(words):
        print(f'note: script has {sum(counts)} words, timing has {len(words)}; boundaries are matched proportionally')
    total = duration(a.voice)
    y = load(a.voice, sr=16000); hop = 0.01; n = int(len(y) / 160)
    env = np.array([np.sqrt(np.mean(y[i * 160:(i + 1) * 160] ** 2) + 1e-12) for i in range(n)])
    bounds, k = [0.0], 0
    for c in counts[:-1]:
        k += c; i = min(len(words) - 1, round(k * len(words) / max(1, sum(counts))))
        prev_s, nxt_s = words[i - 1]['s'], words[i]['s']
        bounds.append(round(quiet_cut(env, hop, max(prev_s + 0.15, nxt_s - 0.9), max(prev_s + 0.2, nxt_s - 0.04)), 3))
    bounds.append(total)
    os.makedirs('chapters', exist_ok=True)
    man = {'voice': a.voice, 'duration': total, 'chapters': []}
    for i, ((title, s), t0, t1) in enumerate(zip(chs, bounds, bounds[1:])):
        d = os.path.join('chapters', f'ch{i + 1:02d}-{slug(title)}')
        if not os.path.exists(os.path.join(d, 'web', 'story.js')):
            cmd = [sys.executable, os.path.join(KIT, 'tools', 'setup.py'), d] + (['--no-remotion'] if a.no_remotion else [])
            subprocess.run(cmd, stdout=subprocess.DEVNULL)
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', a.voice, '-ss', f'{t0:.3f}', '-to', f'{t1:.3f}', '-ar', '48000', '-ac', '1', os.path.join(d, 'voice.wav')], check=True)
        if os.path.isdir(os.path.join(d, 'public')):
            shutil.copy2(os.path.join(d, 'voice.wav'), os.path.join(d, 'public', 'voice.wav'))
        open(os.path.join(d, 'script.txt'), 'w', encoding='utf-8').write(s + '\n')
        # exact word timings for this chapter, reused from the full voice (timing.py picks work/asr.json automatically)
        os.makedirs(os.path.join(d, 'work'), exist_ok=True)
        src = 'work/asr.json' if os.path.exists('work/asr.json') else 'work/words.json'
        cw = [{'w': w['w'], 's': round(max(0.0, w['s'] - t0), 3), 'e': round(min(t1, w['e']) - t0, 3)}
              for w in json.load(open(src, encoding='utf-8')) if t0 - 0.05 <= w['s'] < t1 - 0.02]
        json.dump(cw, open(os.path.join(d, 'work', 'asr.json'), 'w', encoding='utf-8'), indent=1)
        man['chapters'].append({'id': i + 1, 'title': title, 'start': t0, 'end': t1, 'dir': d.replace(os.sep, '/')})
        print(f'  ch{i + 1:02d}  {t0:7.2f}-{t1:7.2f} s ({t1 - t0:5.1f} s)  {title}')
    files = sync_shared([c['dir'] for c in man['chapters']])
    json.dump(man, open('chapters.json', 'w', encoding='utf-8'), indent=1)
    print(f'{len(chs)} chapters -> chapters.json' + (f' | shared files: {files}' if files else ' | tip: put shared cast/sets in shared/*.js, then --sync'))


if __name__ == '__main__':
    main()
