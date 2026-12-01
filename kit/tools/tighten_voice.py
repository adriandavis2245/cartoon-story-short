"""tighten_voice.py — remove dead air from a voiceover WITHOUT ever clipping a word (optional, before timing).

  python tools/tighten_voice.py voice.mp3 voice_tight.wav [--keep 0.12] [--max 0.35]

- Only true silence is shortened: audio below -58 dB, with 90 ms of guard kept around every word (breaths and soft
  consonant tails live between -58 and -45 dB, so trimming at -45 dB cuts words: never do that).
- Each inner pause keeps at least --keep s and at most --max s (top story Shorts measure: max pause ~0.45 s, ~3.7 words/s).
- No time-stretching: speeding a voice up (even 1.1x) smears it. If it's too long, shorten the script instead.
Then use voice_tight.wav as the voice and run transcribe/timing on it.
Adapted from the Ricks Clips Style Kit by @caesarscales (MIT).
"""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
from _audio import load, save, SR

args = [a for a in sys.argv[1:] if not a.startswith('--')]
if len(args) < 2:
    sys.exit(__doc__)
opt = lambda k, d: float(sys.argv[sys.argv.index(k) + 1]) if k in sys.argv else d
keep, mx = opt('--keep', 0.12), opt('--max', 0.35)
THR_DB, GUARD, WIN = -58.0, 0.09, 0.01
y = load(args[0]); n = int(WIN * SR); frames = len(y) // n
rms = np.sqrt(np.mean(y[: frames * n].reshape(frames, n) ** 2, axis=1) + 1e-12)
loud = 20 * np.log10(rms) > THR_DB
g = int(GUARD / WIN); keep_mask = np.convolve(loud.astype(int), np.ones(2 * g + 1, int), 'same') > 0
out, i, cut = [], 0, 0
while i < frames:
    j = i
    while j < frames and keep_mask[j] == keep_mask[i]:
        j += 1
    seg = y[i * n: j * n]
    if not keep_mask[i] and 0 < i and j < frames:                 # inner silence
        want = min(len(seg), max(int(keep * SR), min(len(seg), int(mx * SR))))
        h = want // 2; cut += len(seg) - want
        seg = np.concatenate([seg[:h], seg[len(seg) - (want - h):]])
    out.append(seg); i = j
z = np.concatenate(out + [y[frames * n:]])
save(args[1], z.astype(np.float32))
print(f'{len(y) / SR:.2f} s -> {len(z) / SR:.2f} s  (removed {cut / SR:.2f} s of silence; pauses kept {keep}-{mx} s; no words touched)')
