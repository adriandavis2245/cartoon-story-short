"""assemble.py — join finished chapters into the long-form video, check it, and write YouTube chapter timestamps.

  python tools/assemble.py "Title" [--out out]

Needs chapters.json (from tools/chapters.py) and each chapter's finished video (chapters/chNN-*/out/*.mp4 from finish.py).
Joins them without re-encoding the picture (the chapters share format; cuts sit in pauses of the voice), re-checks
loudness, runs the freeze/black QA over the whole video, makes out/qa_sheet.jpg and writes out/youtube_chapters.txt
("0:00 Intro" lines, ready to paste into the description; YouTube needs the first at 0:00 and each >= 10 s).
"""
import argparse, glob, json, os, re, subprocess, sys

sys.path.insert(0, os.path.dirname(__file__))
from finish import loudness, run, slug  # noqa: E402


def stamp(t):
    t = int(round(t)); h, m, s = t // 3600, (t // 60) % 60, t % 60
    return f'{h}:{m:02d}:{s:02d}' if h else f'{m}:{s:02d}'


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('title'); ap.add_argument('--out', default='out')
    a = ap.parse_args()
    man = json.load(open('chapters.json', encoding='utf-8')); os.makedirs(a.out, exist_ok=True)
    parts, missing = [], []
    for c in man['chapters']:
        vids = sorted((v for v in glob.glob(os.path.join(c['dir'], 'out', '*.mp4')) if not re.search(r'preview|remotion', v)), key=os.path.getmtime)
        (parts.append((c, vids[-1])) if vids else missing.append(c['dir']))
    if missing:
        sys.exit('not finished yet: ' + ', '.join(missing) + '  (run tools/finish.py inside each)')
    lst = os.path.join(a.out, '_parts.txt')
    with open(lst, 'w', encoding='utf-8') as f:
        for _, v in parts:
            f.write(f"file '{os.path.abspath(v).replace(os.sep, '/')}'\n")
    mp4 = os.path.join(a.out, slug(a.title) + '.mp4')
    r = run(['ffmpeg', '-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', '-movflags', '+faststart', '-metadata', f'title={a.title}', mp4])
    os.remove(lst)
    if r.returncode:
        sys.exit(r.stderr[-2000:])
    # chapter timestamps from the real chapter durations
    lines, t = [], 0.0
    for c, v in parts:
        d = float(run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', v]).stdout.strip())
        lines.append(f"{stamp(t)} {c['title']}"); t += d
    open(os.path.join(a.out, 'youtube_chapters.txt'), 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
    # QA over the whole video
    q = run(['ffmpeg', '-hide_banner', '-i', mp4, '-vf', 'freezedetect=n=-55dB:d=0.4,blackdetect=d=0.1:pic_th=0.98:pix_th=0.03', '-an', '-f', 'null', '-'])
    frozen = list(zip(re.findall(r'freeze_start: ([\d.]+)', q.stderr), re.findall(r'freeze_end: ([\d.]+)', q.stderr)))
    black = re.findall(r'black_start:([\d.]+)', q.stderr)
    I, P = loudness(mp4)
    n = max(1, int(t * 30 / 24))
    run(['ffmpeg', '-y', '-v', 'error', '-i', mp4, '-vf', f"select='not(mod(n\\,{n}))',scale=-2:360,tile=6x4:padding=6:color=0x18161c", '-frames:v', '1', os.path.join(a.out, 'qa_sheet.jpg')])
    ok = not frozen and not black and I is not None and abs(I + 14) < 1.5 and P is not None and P <= -0.5
    print(f'wrote {mp4}  ({stamp(t)}, {len(parts)} chapters) | {I:.1f} LUFS | peak {P:.1f} dBFS')
    print(f'  frozen >=0.4 s: {frozen or "none"} | black: {black or "none"}')
    print('  YouTube chapters (out/youtube_chapters.txt):\n    ' + '\n    '.join(lines))
    print(f"  QA {'PASS' if ok else 'CHECK THE ITEMS ABOVE'}")


if __name__ == '__main__':
    main()
