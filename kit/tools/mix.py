"""mix.py — set the music and SFX against the voice, then write work/mix.wav (finish.py adds one gain + a limiter).

  python tools/mix.py voice.mp3 work/music.wav work/sfx.wav [--preset story|loud] [--no-compress] [--out work/mix.wav]

Presets (levels are gated-RMS / peak differences to the voice):
  story (default)  music bed -18 dB under the voice, SFX RMS <= -14 dB, every SFX peak <= -10 dB under the voice peak.
                   Measured on 19 top animated story Shorts: bed ~20 dB under, SFX peaks ~12 dB under. The voice owns the mix.
  loud             the old balance: music -6 dB, SFX -6 dB, SFX peaks <= 0.7x the voice peak (busier, for comedy montages).
  Override any level: --music-db -16 --sfx-db -12 --sfx-peak-db -8
Voice: gentle 3:1 compression (every word equally present over the bed; never re-timed, never cut). --no-compress to skip.
No ducking: the ratio you hear is the ratio set here.
"""
import argparse, os, subprocess, sys
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
from _audio import load, save, gated_rms, peak, db, SR

PRESETS = {'story': (-18.0, -14.0, -10.0), 'loud': (-6.0, -6.0, -3.1)}


def fit(x, n):
    if len(x) >= n:
        return x[:n]
    pad = np.zeros((n - len(x),) + x.shape[1:], dtype=x.dtype)
    return np.concatenate([x, pad])


def sfx_rms(s):
    # SFX are sparse: gate relative to their own peak so the measurement is scale-independent
    return gated_rms(s, abs_gate_db=db(peak(s)) - 40)


def load_voice(path, compress):
    if not compress:
        return load(path)
    af = 'acompressor=threshold=-24dB:ratio=3:attack=6:release=90:knee=4:makeup=1'
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-af', af, '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()


def lin(d):
    return 10 ** (d / 20)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('voice'); ap.add_argument('music'); ap.add_argument('sfx')
    ap.add_argument('--out', default='work/mix.wav'); ap.add_argument('--preset', default='story', choices=list(PRESETS))
    ap.add_argument('--music-db', type=float); ap.add_argument('--sfx-db', type=float); ap.add_argument('--sfx-peak-db', type=float)
    ap.add_argument('--no-compress', action='store_true')
    a = ap.parse_args()
    md, sd, spd = PRESETS[a.preset]
    md = a.music_db if a.music_db is not None else md; sd = a.sfx_db if a.sfx_db is not None else sd; spd = a.sfx_peak_db if a.sfx_peak_db is not None else spd
    v = load_voice(a.voice, not a.no_compress); n = len(v)                  # voice: mono, centred
    m = fit(load(a.music, mono=False), n); s = fit(load(a.sfx), n)          # music: stereo
    vr, vp = gated_rms(v), peak(v)
    if peak(m) > 1e-6:
        m = m * (lin(md) * vr / gated_rms(m))
    if peak(s) > 1e-6:
        s = s * min(lin(sd) * vr / sfx_rms(s), lin(spd) * vp / peak(s))
    mix = (v + s)[:, None] + m                                              # stereo out
    save(a.out, mix.astype(np.float32))
    mr = gated_rms(m) if peak(m) > 0 else 0
    sr_ = sfx_rms(s) if peak(s) > 0 else 0
    print(f'voice : gated RMS {db(vr):6.1f} dBFS   peak {db(vp):6.1f} dBFS   ({"compressed 3:1" if not a.no_compress else "uncompressed"})')
    if mr:
        print(f'music : {db(mr) - db(vr):+5.1f} dB vs voice  (target {md:+.1f}, preset {a.preset})')
    if sr_:
        print(f'sfx   : {db(sr_) - db(vr):+5.1f} dB vs voice  (target <= {sd:+.1f})   peaks {db(peak(s)) - db(vp):+5.1f} dB vs voice peak (<= {spd:+.1f})')
    print(f'mix   : peak {db(peak(mix)):6.1f} dBFS -> {a.out}  ({n / SR:.2f} s, stereo)')
    if os.path.isdir('public'):                                             # Remotion Studio plays public/mix.wav
        import shutil; shutil.copy2(a.out, os.path.join('public', 'mix.wav'))


if __name__ == '__main__':
    main()
