"""finish.py — loudness, encode and QA.

  python tools/finish.py "Title" [--frames frames] [--mix work/mix.wav] [--out out] [--step 1] [--lufs -14]
  python tools/finish.py "Title" --video out/remotion.mp4      (Remotion render: master + mux + QA)
  python tools/finish.py "Title" --captions work/captions.ass  (burn in 1-2 word captions from tools/captions.py)

1. Measures the mix's integrated loudness and applies ONE linear gain to reach -14 LUFS (Shorts/TikTok/Reels norm),
   then a -1 dBFS true-peak-style limiter. The voice/music/SFX ratios from mix.py are preserved.
2. Encodes H.264 CRF 17 (yuv420p, +faststart) + AAC 192k, the frames' shape at 1080p @ 30 fps (--size 1440x2560 / 2560x1440 for 2K). --step 2 = preview from every 2nd frame. --half = final video from every 2nd frame (render.mjs --half), in-betweens blended to 30 fps.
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
    ap.add_argument('--step', type=int, default=1); ap.add_argument('--half', action='store_true', help='frames were rendered with --half (every 2nd frame): blend the in-betweens for a full 30 fps video'); ap.add_argument('--lufs', type=float, default=-14.0); ap.add_argument('--crf', type=int, default=17); ap.add_argument('--size', default='auto'); ap.add_argument('--video', default=None); ap.add_argument('--captions', default=None)
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    files = [] if a.video else sorted(glob.glob(os.path.join(a.frames, 'f*.jpg')))
    if not a.video and not files:
        sys.exit('no frames in ' + a.frames)
    nums = [int(re.findall(r'\d+', os.path.basename(f))[0]) for f in files]
    if a.half:   # use the even frames only (a folder may still hold older full-rate frames)
        a.step = 2; files = [f for f, n in zip(files, nums) if n % 2 == 0]; nums = [n for n in nums if n % 2 == 0]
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
    master = os.path.join(a.out, f'_master_{os.getpid()}.wav'); I0, P0 = loudness(a.mix); gain = a.lufs - I0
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
    name = slug(a.title) + ('_captions' if a.captions else '') + ('_preview' if a.step > 1 and not a.half else '')
    mp4 = os.path.join(a.out, name + '.mp4')
    # burned-in captions (tools/captions.py): relative paths keep ffmpeg's filter syntax happy on Windows
    subs = ''
    if a.captions:
        if not os.path.exists(a.captions):
            sys.exit('captions file not found: ' + a.captions)
        fonts = os.path.relpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fonts')).replace(os.sep, '/')
        subs = f",subtitles={os.path.relpath(a.captions).replace(os.sep, '/')}:fontsdir={fonts}"
    if a.video and subs:   # captions on an already-encoded picture: re-encode the video once
        cmd = ['ffmpeg', '-y', '-v', 'error', '-i', a.video, '-i', master, '-map', '0:v:0', '-map', '1:a:0',
               '-vf', 'format=yuv420p' + subs, '-c:v', 'libx264', '-preset', 'slow', '-crf', str(a.crf),
               '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', '-metadata', f'title={a.title}', mp4]
        r = run(cmd)
        if r.returncode:
            sys.exit(r.stderr[-2000:])
        lst = None
    elif a.video:   # a picture already encoded (e.g. Remotion): keep its video stream, replace the sound
        cmd = ['ffmpeg', '-y', '-v', 'error', '-i', a.video, '-i', master, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy',
               '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', '-metadata', f'title={a.title}', mp4]
        r = run(cmd)
        if r.returncode:
            sys.exit(r.stderr[-2000:])
        lst = None
    else:
        # image2 sequence with the frame numbers we have (step>1 = every Nth frame, played at 30/N then resampled to 30).
        # setpts rebuilds exact timestamps: concat's rounded 0.033333 s durations made fps=30 repeat every 6th frame.
        lst = os.path.join(a.out, f'_frames_{os.getpid()}.txt')   # per-process name: two finishes in one folder don't collide
        with open(lst, 'w', encoding='utf-8') as f:
            for p in files[::1]:
                f.write(f"file '{os.path.abspath(p).replace(os.sep, '/')}'\nduration {a.step / 30:.6f}\n")
            f.write(f"file '{os.path.abspath(files[-1]).replace(os.sep, '/')}'\n")
        nums = [int(os.path.basename(p)[1:-4]) for p in files]
        if a.step == 1 and nums == list(range(nums[0], nums[0] + len(nums))):
            # contiguous full-rate frames: plain image2 input at exactly 30 fps (no timestamp rounding, no repeated frames)
            src = ['-framerate', '30', '-start_number', str(nums[0]), '-i', os.path.join(a.frames, 'f%04d.jpg')]
        else:
            src = ['-f', 'concat', '-safe', '0', '-i', lst]
        cmd = ['ffmpeg', '-y', '-v', 'error', *src, '-i', master,
               '-vf', f"setpts=N*{a.step}/30/TB," + ('framerate=fps=30:interp_start=0:interp_end=255:scene=100,' if a.half else 'fps=30,') + f"scale={a.size.replace('x', ':')}:flags=lanczos,format=yuv420p" + subs, '-c:v', 'libx264', '-preset', 'slow', '-crf', str(a.crf),
               '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', '-metadata', f'title={a.title}', mp4]
        r = run(cmd)
        if r.returncode:
            sys.exit(r.stderr[-2000:])
    if lst:
        try: os.remove(lst)
        except OSError: pass
    try: os.remove(master)
    except OSError: pass
    # ---- QA
    qa = {'file': mp4}
    r = run(['ffmpeg', '-hide_banner', '-i', mp4, '-vf', 'freezedetect=n=-55dB:d=0.4,blackdetect=d=0.1:pic_th=0.98:pix_th=0.03', '-an', '-f', 'null', '-'])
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
