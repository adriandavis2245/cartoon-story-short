"""mix.py — lock the music and SFX to the voice: music at 50 % of the voice level (-6 dB, gated RMS),
SFX at 50 % or less with every SFX peak capped at 0.7x the voice peak. The voice itself is untouched.

  python tools/mix.py voice.mp3 work/music.wav work/sfx.wav [--out work/mix.wav] [--music-level 0.5] [--sfx-level 0.5] [--sfx-peak 0.7]
No ducking, no compression: the ratio you hear is the ratio set here. finish.py adds one linear gain + a limiter.
"""
import argparse, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
from _audio import load, save, gated_rms, peak, db, SR


def fit(x, n):
    if len(x) >= n:
        return x[:n]
    pad = np.zeros((n - len(x),) + x.shape[1:], dtype=x.dtype)
    return np.concatenate([x, pad])


def sfx_rms(s):
    # SFX are sparse: gate relative to their own peak so the measurement is scale-independent
    return gated_rms(s, abs_gate_db=db(peak(s)) - 40)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('voice'); ap.add_argument('music'); ap.add_argument('sfx')
    ap.add_argument('--out', default='work/mix.wav'); ap.add_argument('--music-level', type=float, default=0.5)
    ap.add_argument('--sfx-level', type=float, default=0.5); ap.add_argument('--sfx-peak', type=float, default=0.7)
    a = ap.parse_args()
    v = load(a.voice); n = len(v)                                  # voice: mono, centred
    m = fit(load(a.music, mono=False), n); s = fit(load(a.sfx), n)  # music: stereo
    vr, vp = gated_rms(v), peak(v)
    if peak(m) > 1e-6:
        mg = a.music_level * vr / gated_rms(m); m = m * mg
    if peak(s) > 1e-6:
        g_rms = a.sfx_level * vr / sfx_rms(s)
        g_pk = a.sfx_peak * vp / peak(s)
        s = s * min(g_rms, g_pk)
    mix = (v + s)[:, None] + m                                    # stereo out
    save(a.out, mix.astype(np.float32))
    mr = gated_rms(m) if peak(m) > 0 else 0
    sr_ = sfx_rms(s) if peak(s) > 0 else 0
    print(f'voice : gated RMS {db(vr):6.1f} dBFS   peak {db(vp):6.1f} dBFS')
    if mr:
        print(f'music : gated RMS {db(mr):6.1f} dBFS   = {db(mr) - db(vr):+5.1f} dB vs voice  (target -6.0)')
    if sr_:
        print(f'sfx   : gated RMS {db(sr_):6.1f} dBFS   = {db(sr_) - db(vr):+5.1f} dB vs voice  (target <= -6.0)   peak {db(peak(s)) - db(vp):+5.1f} dB vs voice peak')
    print(f'mix   : peak {db(peak(mix)):6.1f} dBFS -> {a.out}  ({n / SR:.2f} s, stereo)')
    if os.path.isdir('public'):                                   # Remotion Studio plays public/mix.wav
        import shutil; shutil.copy2(a.out, os.path.join('public', 'mix.wav'))


if __name__ == '__main__':
    main()
