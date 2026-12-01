"""qa_motion.py — the motion quality gate. Measures a render frame by frame and compares it with what successful
animated story Shorts achieve (thresholds = what 75% of 19 measured top-channel videos reach).

  python tools/qa_motion.py out/video.mp4            (works on a low-res or partial preview too)

Per frame it fits the camera motion (pan/zoom/roll) to dense optical flow and measures the remaining LOCAL motion
(characters, props, FX, environment). The caption band is ignored so caption pops don't count as motion.
If it fails: add story actions, reactors, background life (water, smoke, birds, crowds) and foreground parallax, and
change the composition more often. Don't just add camera wiggle.

Needs: pip install opencv-python-headless  (free).
Adapted from the Ricks Clips Style Kit by @caesarscales (MIT): tools/study/motion.py + qa_motion.py.
"""
import json, os, subprocess, sys
import numpy as np

try:
    import cv2
except ImportError:
    sys.exit('qa_motion needs OpenCV: pip install opencv-python-headless')

FPS = 30
TARGETS = [  # name, op, target
    ('anything moving %', '>=', 95), ('local (non-camera) moving %', '>=', 91), ('dead frames %', '<=', 4.5),
    ('longest dead stretch s', '<=', 0.7), ('avg moving area %', '>=', 30), ('composition change every s', '<=', 2.2),
    ('hard cuts', '<=', 2),
]
ADVISORY = [('camera roll frames %', '>=', 25), ('pull-back frames %', '>=', 14)]


def probe(v):
    r = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', v], capture_output=True, text=True)
    w, h = (int(x) for x in r.stdout.strip().split(',')[:2]); return w, h


def measure(v):
    w0, h0 = probe(v); land = w0 > h0
    W, H = (320, 180) if land else (180, 320)
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', v, '-vf', f'scale={W}:{H}:flags=area', '-pix_fmt', 'gray', '-f', 'rawvideo', '-'], stdout=subprocess.PIPE)
    ys, xs = np.mgrid[4:H - 4:6, 4:W - 4:6]
    pts = np.stack([xs.ravel(), ys.ravel()], 1).astype(np.float32)
    cap = np.zeros((H, W), bool); cap[int(0.57 * H):int(0.77 * H)] = not land     # caption band (vertical videos)
    if land:
        cap[int(0.80 * H):] = True
    rows, prev = [], None
    while True:
        b = p.stdout.read(W * H)
        if len(b) < W * H:
            break
        f = np.frombuffer(b, np.uint8).reshape(H, W)
        if prev is None:
            prev = f; continue
        flow = cv2.calcOpticalFlowFarneback(prev, f, None, 0.5, 3, 15, 3, 5, 1.2, 0)
        fv = flow[ys, xs].reshape(-1, 2); keep = ~cap[ys, xs].ravel()
        A, _ = cv2.estimateAffinePartial2D(pts[keep], pts[keep] + fv[keep], method=cv2.RANSAC, ransacReprojThreshold=0.8)
        if A is None:
            A = np.array([[1, 0, 0], [0, 1, 0]], np.float32)
        sc = float(np.hypot(A[0, 0], A[1, 0])); rot = float(np.degrees(np.arctan2(A[1, 0], A[0, 0])))
        gx = A[0, 0] * np.arange(W)[None, :] + A[0, 1] * np.arange(H)[:, None] + A[0, 2] - np.arange(W)[None, :]
        gy = A[1, 0] * np.arange(W)[None, :] + A[1, 1] * np.arange(H)[:, None] + A[1, 2] - np.arange(H)[:, None]
        res = np.hypot(flow[..., 0] - gx, flow[..., 1] - gy)
        mov = (res > 0.5) & ~cap
        rows.append((float(np.mean(np.hypot(gx, gy))), sc, rot, float(mov.sum() / (~cap).sum())))
        prev = f
    D = np.array(rows, np.float32)
    return {'glob': D[:, 0], 'scale': D[:, 1], 'rot': D[:, 2], 'local': D[:, 3]}


def composition_changes(v):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', v, '-vf', 'scale=36:64:flags=area', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], capture_output=True).stdout
    V = np.frombuffer(raw, np.uint8).reshape(-1, 64, 36, 3).astype(np.float32)
    Hh = np.array([np.concatenate([np.histogram(f[..., c], 16, (0, 256))[0] for c in range(3)]) / f[..., 0].size for f in V])
    d1 = np.abs(Hh[1:] - Hh[:-1]).sum(1); d8 = np.abs(Hh[8:] - Hh[:-8]).sum(1); ev, i = [], 0
    while i < len(d8):
        if d8[i] > 0.9:
            j = i
            while j < len(d8) and d8[j] > 0.9:
                j += 1
            seg = d1[i:j + 8]; ev.append(('cut' if seg.max() / max(seg.sum(), 1e-6) > 0.5 else 'soft', i / FPS)); i = j + 8
        else:
            i += 1
    return ev


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    v = os.path.abspath(sys.argv[1]); D = measure(v); N = len(D['local'])
    cam = np.maximum(D['glob'], np.abs(D['scale'] - 1) * 90); loc = D['local']
    dead = (cam <= 0.08) & (loc <= 0.01)
    runs, r, worst_end = [], 0, 0
    for k, x in enumerate(dead):
        r = r + 1 if x else 0; runs.append(r)
    longest = max(runs) if runs else 0; worst_end = int(np.argmax(runs)) if runs else 0
    ev = composition_changes(v); dur = N / FPS
    vals = {
        'anything moving %': 100 * np.mean((cam > 0.08) | (loc > 0.01)), 'local (non-camera) moving %': 100 * np.mean(loc > 0.01),
        'dead frames %': 100 * np.mean(dead), 'longest dead stretch s': longest / FPS, 'avg moving area %': 100 * loc.mean(),
        'composition change every s': dur / max(len(ev), 1), 'hard cuts': sum(1 for e in ev if e[0] == 'cut'),
        'camera roll frames %': 100 * np.mean(np.abs(D['rot']) > 0.03), 'pull-back frames %': 100 * np.mean(D['scale'] < 0.9992),
    }
    fails = 0
    for name, op, tgt in TARGETS:
        val = vals[name]; good = val >= tgt if op == '>=' else val <= tgt; fails += not good
        print(f"{'PASS' if good else 'FAIL'}  {name:30s} {val:7.2f}   (target {op} {tgt})")
    for name, op, tgt in ADVISORY:
        print(f"{'ok  ' if vals[name] >= tgt else 'LOW '}  {name:30s} {vals[name]:7.2f}   (advisory {op} {tgt})")
    if longest:
        print(f'      longest dead stretch ends at {worst_end / FPS:.2f} s (frame {worst_end})')
    # where the picture sits still for too long: list the 3 longest gaps between composition changes
    t = [0.0] + [e[1] for e in ev] + [dur]; gaps = sorted(((b - a, a, b) for a, b in zip(t, t[1:])), reverse=True)[:3]
    print('      longest holds without a new composition: ' + ', '.join(f'{g:.1f} s ({a:.1f}-{b:.1f})' for g, a, b in gaps))
    # where the dead frames are: seconds where >= 25 % of frames are dead (fix those shots first)
    secs = [(k, float(np.mean(dead[k * FPS:(k + 1) * FPS]))) for k in range(int(np.ceil(N / FPS)))]
    bad = [f'{k}s({int(p * 100)}%)' for k, p in secs if p >= 0.25]
    if bad:
        print('      dead-frame hot spots: ' + ' '.join(bad))
    # where too little of the frame moves (fix these if 'avg moving area' fails): bring the camera closer to moving
    # things, add background life over the empty areas (water flow, birds, crowds, lib.starfield in space)
    low = [f'{k}s({int(100 * loc[k * FPS:(k + 1) * FPS].mean())}%)' for k in range(int(np.ceil(N / FPS))) if loc[k * FPS:(k + 1) * FPS].mean() < 0.2]
    if low:
        print('      low moving-area seconds (<20 %): ' + ' '.join(low))
    out = os.path.splitext(v)[0] + '_qa_motion.json'
    json.dump({k: round(float(x), 3) for k, x in vals.items()} | {'fails': fails}, open(out, 'w'), indent=1)
    print('\nRESULT:', 'PASS' if not fails else f'{fails} FAIL(S): add story actions / reactors / background life / parallax / faster composition changes, then re-check')
    sys.exit(0 if not fails else 3)


if __name__ == '__main__':
    main()
