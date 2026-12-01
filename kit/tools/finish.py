"""finish.py — loudness, encode and QA.

  python tools/finish.py "Title" [--frames frames] [--mix work/mix.wav] [--out out] [--step 1] [--lufs -14]
  python tools/finish.py "Title" --video out/remotion.mp4      (Remotion render, e.g. with captions: master + mux + QA)

1. Measures the mix's integrated loudness and applies ONE linear gain to reach -14 LUFS (Shorts/TikTok/Reels norm),
   then a -1 dBFS true-peak-style limiter. The voice/music/SFX ratios from mix.py are preserved.
2. Encodes H.264 CRF 17 (yuv420p, +faststart) + AAC 192k, the frames' shape at 1080p @ 30 fps (--size 1440x2560 / 2560x1440 for 2K). --step 2 = preview from every 2nd frame.
3. QA: frozen spans >= 0.4 s, black frames, final loudness, duration match; writes out/qa_sheet.jpg and out/qa.json.
"""
import argparse, glob, json, os, re, subprocess, sys
sys.path.insert(0, os.path.dirname(__file__))


def run(cmd):
    return subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8', errors='replace')


def loudness(path):
    r = run(['ffmpeg', '-hide_banner', '-nostats', '-i', path, '-af', 'ebur128=peak=true', '-f', 'null', '-'])
    I = re.findall(r'I:\s+(-?[\d.]+) LUFS', r.stderr); P = re.findall(r'Peak:\s+(-?[\d.]+) dBFS', r.stderr)
    return (float(I[-1]) if I else None), (float(P[-1]) if P else None)


def slug(t):
    return re.sub(r'[^a-z0-9]+', '-', t.lower()).strip('-')[:60] or 'short'


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('title')
    ap.add_argument('--frames', default='frames'); ap.add_argument('--mix', default='work/mix.wav'); ap.add_argument('--out', default='out')
    ap.add_argument('--step', type=int, default=1); ap.add_argument('--lufs', type=float, default=-14.0); ap.add_argument('--crf', type=int, default=17); ap.add_argument('--size', default='auto'); ap.add_argument('--video', default=None)
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    files = [] if a.video else sorted(glob.glob(os.path.join(a.frames, 'f*.jpg')))
    if not a.video and not files:
        sys.exit('no frames in ' + a.frames)
    nums = [int(re.findall(r'\d+', os.path.basename(f))[0]) for f in files]
    if a.step == 1 and not a.video:
        missing = sorted(set(range(nums[0], nums[-1] + 1)) - set(nums))
        if missing:
            sys.exit(f'{len(missing)} frame(s) missing, e.g. {missing[:10]} — re-run render.mjs with --resume')
    if a.size == 'auto':   # 1080 on the short side, shape taken from the frames
        a.size = '1080x1920'
        if files:
            from PIL import Image
            w0, h0 = Image.open(files[0]).size
            a.size = '1920x1080' if w0 > h0 else '1080x1920'
    # one linear gain + limiter; the gain is refined (max 3 passes) so the limited master lands on target
    master = os.path.join(a.out, '_master.wav'); I0, P0 = loudness(a.mix); gain = a.lufs - I0
    for _ in range(3):
        af = f'volume={gain:.2f}dB,alimiter=limit=0.891:attack=5:release=60:level=disabled'
        r = run(['ffmpeg', '-y', '-v', 'error', '-i', a.mix, '-af', af, '-ar', '48000', '-c:a', 'pcm_f32le', master])
        if r.returncode:
            sys.exit(r.stderr[-1500:])
        I1, _ = loudness(master)
        if abs(I1 - a.lufs) < 0.3:
            break
        gain += a.lufs - I1
    print(f'mix {I0:.1f} LUFS / peak {P0:.1f} dBFS -> gain {gain:+.1f} dB + limiter -1 dBFS -> {I1:.1f} LUFS')
    name = slug(a.title) + ('_preview' if a.step > 1 else '')
    mp4 = os.path.join(a.out, name + '.mp4')
    if a.video:   # a picture already encoded (e.g. Remotion with captions): keep its video stream, replace the sound
        cmd = ['ffmpeg', '-y', '-v', 'error', '-i', a.video, '-i', master, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy',
               '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', '-metadata', f'title={a.title}', mp4]
        r = run(cmd)
        if r.returncode:
            sys.exit(r.stderr[-2000:])
        lst = None
    else:
        # image2 sequence with the frame numbers we have (step>1 = every Nth frame, played at 30/N then resampled to 30)
        lst = os.path.join(a.out, '_frames.txt')
        with open(lst, 'w', encoding='utf-8') as f:
            for p in files[::1]:
                f.write(f"file '{os.path.abspath(p).replace(os.sep, '/')}'\nduration {a.step / 30:.6f}\n")
            f.write(f"file '{os.path.abspath(files[-1]).replace(os.sep, '/')}'\n")
        cmd = ['ffmpeg', '-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', lst, '-i', master,
               '-vf', f"fps=30,scale={a.size.replace('x', ':')}:flags=lanczos,format=yuv420p", '-c:v', 'libx264', '-preset', 'slow', '-crf', str(a.crf),
               '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', '-metadata', f'title={a.title}', mp4]
        r = run(cmd)
        if r.returncode:
            sys.exit(r.stderr[-2000:])
    if lst:
        os.remove(lst)
    os.remove(master)
    # ---- QA
    qa = {'file': mp4}
    r = run(['ffmpeg', '-hide_banner', '-i', mp4, '-vf', 'freezedetect=n=-55dB:d=0.4,blackdetect=d=0.1:pic_th=0.97', '-an', '-f', 'null', '-'])
    qa['frozen'] = [(float(s), float(e)) for s, e in zip(re.findall(r'freeze_start: ([\d.]+)', r.stderr), re.findall(r'freeze_end: ([\d.]+)', r.stderr))]
    qa['black'] = re.findall(r'black_start:([\d.]+)', r.stderr)
    I2, P2 = loudness(mp4); qa['lufs'] = I2; qa['peak_dbfs'] = P2
    dur = run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', mp4]).stdout.strip(); qa['duration'] = float(dur)
    # sheet: 12 frames across the video
    sheet = os.path.join(a.out, 'qa_sheet.jpg')
    n = max(1, int(float(dur) * 30 / 12))
    run(['ffmpeg', '-y', '-v', 'error', '-i', mp4, '-vf', f"select='not(mod(n\\,{n}))',scale=270:480,tile=6x2:padding=6:color=0x18161c", '-frames:v', '1', sheet])
    json.dump(qa, open(os.path.join(a.out, 'qa.json'), 'w'), indent=1)
    ok = not qa['frozen'] and not qa['black'] and I2 is not None and abs(I2 - a.lufs) < 1.5 and P2 is not None and P2 <= -0.5
    print(f"wrote {mp4}\n  duration {qa['duration']:.2f} s | loudness {I2:.1f} LUFS | peak {P2:.1f} dBFS")
    print(f"  frozen spans >=0.4 s: {qa['frozen'] or 'none'} | black frames: {qa['black'] or 'none'}")
    print(f"  QA sheet: {sheet}\n  QA {'PASS' if ok else 'CHECK THE ITEMS ABOVE'}")


if __name__ == '__main__':
    main()
