"""audio.py — build the music bed and SFX stems from cues.json. 100 % free: CC0 library sounds + built-in synths.

  python tools/audio.py cues.json [--words work/words.json] [--out work]
Writes work/music.wav (stereo) and work/sfx.wav (48 kHz float), exactly as long as the voice (frames from web/timing.js).
Levels don't matter here: mix.py sets them against the voice.

cues.json:
{
  "music": {"track": "music/upbeat/happy-dance", "from": 0, "start": 0, "stop": "word:with", "drone": true},
  "sfx": [
    {"at": "word:laughed", "sound": "sfx/creature/creature-12"},     CC0 library sound (search: python tools/sounds.py laugh)
    {"at": 3.2, "type": "whoosh", "dur": 0.6},                       built-in synth
    {"at": "f:120", "sound": "sfx/kit-impacts/impact-heavy-hard", "gain": 0.8, "offset": -0.05}
  ]
}
music: "track" = a library track (python tools/sounds.py --music upbeat), "from" = seconds into the track to start,
       or "style": march|whimsy|mystery|epic|lofi (+ "bpm", "key", "minor") for the synth bed.
       "stop" ends the music (the twist); "drone": true carries a low drone after it. "fade_in"/"fade_out" seconds.
"auto_moves": false skips the camera whooshes from tools/auto_sfx.mjs (work/auto_sfx.json, mixed in by default).
"at": seconds | "f:<frame>" | "word:<word>" | "word:<word>#2" (2nd occurrence); optional "offset" seconds, "gain", "dur".
Synth types: whoosh swish thunk thud pop boing ting sparkle sting crash rumble creak snap scrape splash ribbit
             snore footsteps coin bell gulp wind water crowd tick boom click
"""
import argparse, json, os, re, sys
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
from _audio import save, load, SR

FPS = 30
NOTE = {'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'D#': 3, 'Eb': 3, 'E': 4, 'F': 5, 'F#': 6, 'Gb': 6, 'G': 7, 'G#': 8, 'Ab': 8, 'A': 9, 'A#': 10, 'Bb': 10, 'B': 11}
rng = np.random.default_rng(7)


def hz(midi):
    return 440.0 * 2 ** ((midi - 69) / 12)


def t_(d):
    return np.arange(int(d * SR)) / SR


def env(n, a=0.005, d=0.2, s=0.0, r=0.05, hold=None):
    """ADSR envelope of n samples."""
    e = np.zeros(n); A = max(1, int(a * SR)); D = max(1, int(d * SR)); R = max(1, int(r * SR))
    e[:A] = np.linspace(0, 1, A)[:n]
    if n > A:
        k = min(D, n - A); e[A:A + k] = np.linspace(1, s, D)[:k]
    if n > A + D:
        e[A + D:] = s
    if s > 0 and n > R:
        e[-R:] *= np.linspace(1, 0, R)
    return e


def lp(x, cut):
    """Low-pass (FFT domain, ~24 dB/oct)."""
    return fft_band(x, 0.001, cut)


def hp(x, cut):
    return fft_band(x, cut, 30000)


def noise(d):
    return rng.standard_normal(int(d * SR))


# fast filters for long buffers: FFT-domain shaping
def fft_band(x, lo=20, hi=20000):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR)
    m = 1 / (1 + (lo / np.maximum(f, 1)) ** 4) / (1 + (f / hi) ** 4)
    return np.fft.irfft(X * m, len(x))


def sweep_noise(d, f0, f1, q=1.0):
    """Noise through a moving band — whooshes."""
    n = int(d * SR); x = rng.standard_normal(n); out = np.zeros(n); blk = 1024
    for i in range(0, n, blk):
        k = i / max(1, n - 1); fc = f0 * (f1 / f0) ** k
        seg = x[max(0, i - blk):i + blk]
        out[i:i + blk] = fft_band(seg, fc / (1 + q), fc * (1 + q))[-min(blk, n - i):] if len(seg) > 8 else 0
    return out


def tone(f, d, harm=(1,), decay=3.0, vib=0.0):
    t = t_(d); y = np.zeros_like(t)
    ph = 2 * np.pi * np.cumsum(np.full_like(t, f) * (1 + vib * np.sin(2 * np.pi * 5.5 * t))) / SR
    for k, h in enumerate(harm):
        y += h * np.sin(ph * (k + 1))
    return y * np.exp(-decay * t)


def saw(f, d, detune=0.0):
    t = t_(d); y = 0
    for dt in ([0] if not detune else [-detune, 0, detune]):
        ff = f * (1 + dt); y = y + 2 * ((t * ff) % 1) - 1
    return y / (1 if not detune else 3)


# ---------------------------------------------------------------- SFX
def sfx(kind, d=None):
    k = kind
    if k in ('whoosh', 'swish'):
        d = d or (0.7 if k == 'whoosh' else 0.35); x = sweep_noise(d, 300, 2500 if k == 'whoosh' else 4000, .7)
        return x * np.sin(np.pi * np.linspace(0, 1, len(x))) ** 1.5
    if k in ('thunk', 'thud'):
        d = d or 0.35; t = t_(d); f = (90 if k == 'thunk' else 60) * np.exp(-t * 9) + 40
        return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 11) + 0.25 * lp(noise(d), 900) * np.exp(-t * 30)
    if k == 'pop':
        d = 0.12; t = t_(d); return np.sin(2 * np.pi * np.cumsum(900 * np.exp(-t * 30) + 300) / SR) * np.exp(-t * 40)
    if k == 'boing':
        d = d or 0.6; t = t_(d); f = 220 + 160 * np.sin(2 * np.pi * 7 * t) * np.exp(-t * 4)
        return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 4)
    if k in ('ting', 'bell'):
        d = d or 1.6; base = 1320 if k == 'ting' else 660
        return sum(tone(base * r, d, decay=2.5 + i) * a for i, (r, a) in enumerate([(1, 1), (2.76, .4), (5.4, .2), (8.9, .1)]))
    if k == 'sparkle':
        d = d or 1.0; out = np.zeros(int(d * SR))
        for i in range(7):
            s = int(i * 0.09 * SR); g = tone(hz(84 + [0, 4, 7, 12, 16, 19, 24][i]), 0.5, decay=7)
            out[s:s + len(g)] += g[:len(out) - s] * .5
        return out
    if k == 'coin':
        a = tone(1975, .09, decay=5); b = tone(2637, .5, decay=6); return np.concatenate([a, b]) * .6
    if k == 'sting':
        d = d or 2.2; t = t_(d)
        hit = np.sin(2 * np.pi * np.cumsum(70 * np.exp(-t * 3) + 38) / SR) * np.exp(-t * 2.2)
        chord = sum(lp(saw(hz(m), d, .004), 1400) for m in (38, 45, 50, 53)) * env(len(t), .01, .6, .35, .9) * .3
        return hit + chord + 0.3 * lp(noise(d), 3000) * np.exp(-t * 14)
    if k in ('crash', 'boom'):
        d = d or 1.8; t = t_(d); n = noise(d)
        body = lp(n, 1800 if k == 'crash' else 500) * np.exp(-t * (3 if k == 'crash' else 2))
        low = np.sin(2 * np.pi * np.cumsum(55 * np.exp(-t * 2) + 30) / SR) * np.exp(-t * 2.5)
        return body * 1.2 + low
    if k == 'rumble':
        d = d or 2.5; t = t_(d); return lp(noise(d), 160) * 3 * np.sin(np.pi * np.linspace(0, 1, len(t))) ** .7
    if k == 'creak':
        d = d or 0.9; t = t_(d); f = 180 + 60 * np.sin(2 * np.pi * 1.3 * t)
        y = np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)) * (rng.random(len(t)) > .5)
        return lp(y.astype(float), 2200) * np.sin(np.pi * np.linspace(0, 1, len(t))) * .6
    if k == 'snap':
        d = 0.15; t = t_(d); return hp(noise(d), 1500) * np.exp(-t * 60)
    if k == 'scrape':
        d = d or 0.8; return fft_band(noise(d), 2000, 6000) * np.sin(np.pi * np.linspace(0, 1, int(d * SR))) * (1 + .5 * np.sin(np.arange(int(d * SR)) / SR * 2 * np.pi * 23))
    if k == 'splash':
        d = d or 1.0; t = t_(d); y = fft_band(noise(d), 500, 7000) * np.exp(-t * 5)
        for i in range(10):
            s = int(rng.random() * .5 * SR); g = tone(800 + rng.random() * 1600, .08, decay=40); y[s:s + len(g)] += g * .4
        return y
    if k == 'ribbit':
        d = 0.32; t = t_(d); car = np.sign(np.sin(2 * np.pi * 160 * t)); am = (np.sin(2 * np.pi * 34 * t) > 0)
        return lp((car * am).astype(float), 1400) * env(len(t), .01, .25, .3, .05) * .8
    if k == 'snore':
        d = d or 2.0; t = t_(d); x = lp(noise(d), 500) * (np.sin(np.pi * np.clip(t / (d * .55), 0, 1)) ** 2)
        return x * (1 + .8 * np.sin(2 * np.pi * 28 * t)) + 0.2 * fft_band(noise(d), 2500, 6000) * (t > d * .62) * np.exp(-(t - d * .62) * 6)
    if k == 'footsteps':
        d = d or 1.6; out = np.zeros(int(d * SR))
        for i in range(int(d / 0.4)):
            s = int(i * .4 * SR); g = sfx('thud', .15) * .6
            out[s:s + len(g)] += g[:len(out) - s]
        return out
    if k == 'gulp':
        d = .25; t = t_(d); return np.sin(2 * np.pi * np.cumsum(300 + 500 * t) / SR) * np.sin(np.pi * t / d)
    if k == 'tick':
        return tone(2000, .05, decay=80)
    if k == 'click':
        return hp(noise(.02), 3000) * np.exp(-t_(.02) * 200)
    if k == 'wind':
        d = d or 4; return sweep_noise(d, 300, 700, 1.5) * .7
    if k == 'water':
        d = d or 4; y = fft_band(noise(d), 300, 3000) * .3
        for i in range(int(d * 6)):
            s = int(rng.random() * (d - .1) * SR); g = tone(500 + rng.random() * 900, .06, decay=50) * .25; y[s:s + len(g)] += g
        return y
    if k == 'crowd':
        d = d or 3; y = np.zeros(int(d * SR))
        for i in range(8):
            f0 = 120 + rng.random() * 160; t = t_(d); y += lp(np.sin(2 * np.pi * f0 * t * (1 + .05 * np.sin(2 * np.pi * (2 + i) * t))) * (rng.random(len(t)) * .5 + .5), 900)
        return y * .2
    raise ValueError('unknown sfx type ' + kind)


# ---------------------------------------------------------------- music
STYLES = {
    #        drums pattern (16 steps): K kick, S snare, H hat, '.' rest      bass rhythm     lead
    'march':   dict(drums='K.H.S.H.K.HKS.H.', bass='x...x...x...x...', pad=.25, lead='pluck', bpm=112),
    'whimsy':  dict(drums='K...H.S.K.H.S...', bass='x.....x.x.....x.', pad=.15, lead='glock', bpm=124),
    'mystery': dict(drums='K.......K..K....', bass='x.......x.......', pad=.35, lead='pluck', bpm=92, minor=True),
    'epic':    dict(drums='K.K.S..KK.K.S.SS', bass='x.x.x.x.x.x.x.x.', pad=.4, lead='brass', bpm=100, minor=True),
    'lofi':    dict(drums='K..HS..HK.KHS..H', bass='x.....x...x.....', pad=.3, lead='glock', bpm=84),
}


def drum(kind):
    if kind == 'K':
        t = t_(.3); return np.sin(2 * np.pi * np.cumsum(110 * np.exp(-t * 25) + 45) / SR) * np.exp(-t * 9)
    if kind == 'S':
        t = t_(.22); return (fft_band(noise(.22), 900, 7000) * .7 + np.sin(2 * np.pi * 190 * t) * .4) * np.exp(-t * 18)
    t = t_(.06); return fft_band(noise(.06), 6000, 16000) * np.exp(-t * 60) * .5


def music(cfg, total):
    st = STYLES.get(cfg.get('style', 'march'), STYLES['march'])
    bpm = cfg.get('bpm', st['bpm']); minor = cfg.get('minor', st.get('minor', False))
    root = 48 + NOTE.get(cfg.get('key', 'D'), 2)
    seed = cfg.get('seed', 3); r = np.random.default_rng(seed)
    step = 60 / bpm / 4
    prog = [0, 7, 9, 5] if not minor else [0, 8, 3, 10]  # I V vi IV  |  i VI III VII
    third = 3 if minor else 4
    out = np.zeros(int(total * SR) + SR)
    bars = int(total / (step * 16)) + 1
    mel = [0, 2, 4, 7, 4, 2, 7, 9] if not minor else [0, 3, 7, 10, 7, 3, 5, 7]
    for b in range(bars):
        ch = prog[b % 4]; t0 = b * 16 * step
        # pad chord
        if st['pad']:
            dpad = 16 * step
            q = 3 if minor and ch in (0, 5) else third
            chord = sum(lp(saw(hz(root + 12 + ch + iv), dpad, .005), 1100) for iv in (0, q, 7)) / 3
            chord *= env(len(chord), .25, .3, .8, .3) * st['pad']
            s = int(t0 * SR); out[s:s + len(chord)] += chord[:len(out) - s]
        for i in range(16):
            ts = int((t0 + i * step) * SR)
            if ts >= len(out):
                break
            dk = st['drums'][i]
            if dk != '.':
                g = drum(dk) * (.9 if dk == 'K' else .6); out[ts:ts + len(g)] += g[:len(out) - ts]
            if st['bass'][i] == 'x':
                n = root - 12 + ch + (7 if i % 8 == 4 else 0); g = lp(saw(hz(n), step * 2.5), 500) * env(int(step * 2.5 * SR), .005, .25, .2, .05) * .55
                out[ts:ts + len(g)] += g[:len(out) - ts]
            if i % 2 == 0 and (b % 2 == 1 or i % 4 == 0):
                n = root + 24 + ch + mel[(i // 2 + b * 3) % len(mel)] - (12 if st['lead'] == 'brass' else 0)
                if st['lead'] == 'glock':
                    g = tone(hz(n + 12), .5, harm=(1, .25), decay=7) * .22
                elif st['lead'] == 'brass':
                    g = lp(saw(hz(n), step * 1.8, .003), 1600) * env(int(step * 1.8 * SR), .03, .2, .6, .05) * .2
                else:
                    g = tone(hz(n), .35, harm=(1, .5, .25, .12), decay=9) * .25
                out[ts:ts + len(g)] += g[:len(out) - ts]
    return out[:int(total * SR)]


# ---------------------------------------------------------------- main
def resolve(at, words, offset=0.0):
    if isinstance(at, (int, float)):
        return float(at) + offset
    at = str(at)
    if at.startswith('f:'):
        return int(at[2:]) / FPS + offset
    if at.startswith('word:'):
        w, _, nth = at[5:].partition('#'); nth = int(nth or 1)
        nw = lambda s: re.sub(r"[^a-z0-9']", '', s.lower())
        hits = [x for x in words if nw(x['w']) == nw(w)]
        if not hits:   # same rule as timing_lib.at(): a dash-joined word ("defect—it's") matches by its parts
            hits = [x for x in words if any(nw(p) == nw(w) for p in re.split(r'[—–-]+', x['w']))]
        if not hits:
            sys.exit(f'cue word "{w}" not found in words.json')
        return hits[min(nth, len(hits)) - 1]['s'] + offset
    return float(at) + offset


def sounds_root():
    """The kit's CC0 sound library: <kit>/sounds (project/.kit says where the kit is)."""
    for cand in (os.environ.get('CARTOON_SOUNDS'), os.path.join(open('.kit').read().strip(), 'sounds') if os.path.exists('.kit') else None,
                 os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'sounds')):
        if cand and os.path.isdir(cand):
            return cand
    sys.exit('sound library not found (expected <kit>/sounds). Re-run setup.py for this project.')


def lib_sound(sid, stereo=False):
    path = sid if os.path.exists(sid) else os.path.join(sounds_root(), sid + ('' if sid.endswith(('.ogg', '.wav', '.mp3')) else '.ogg'))
    if not os.path.exists(path):
        sys.exit(f'sound "{sid}" not found. Search with: python tools/sounds.py <keywords>')
    return load(path, mono=not stereo)


def stereo(x):
    return np.stack([x, x], axis=1) if x.ndim == 1 else x


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('cues'); ap.add_argument('--words', default='work/words.json')
    ap.add_argument('--timing', default='web/timing.js'); ap.add_argument('--out', default='work')
    a = ap.parse_args()
    cues = json.load(open(a.cues, encoding='utf-8')); words = json.load(open(a.words, encoding='utf-8'))
    T = json.loads(open(a.timing, encoding='utf-8').read().split('export default ', 1)[1].rstrip().rstrip(';'))
    total = T['frames'] / FPS; N = int(total * SR)
    os.makedirs(a.out, exist_ok=True)
    # ---- music (stereo): a CC0 library track ("track") or the built-in synth ("style")
    mus = np.zeros((N, 2))
    mc = cues.get('music')
    if mc:
        start = resolve(mc.get('start', 0), words); stop = resolve(mc['stop'], words, mc.get('stop_offset', -0.05)) if mc.get('stop') else total
        s0, s1 = int(max(0, start) * SR), int(min(stop, total) * SR)
        if mc.get('track'):
            bed = lib_sound(mc['track'], stereo=True)
            skip = int(mc.get('from', 0) * SR); bed = bed[skip:]
            while len(bed) < s1 - s0:                                     # loop with a short crossfade if needed
                xf = int(.5 * SR); tail = bed[-xf:] * np.linspace(1, 0, xf)[:, None]; head = bed[:xf] * np.linspace(0, 1, xf)[:, None]
                bed = np.concatenate([bed[:-xf], tail + head, bed[xf:]])
            print(f'  music {mc["track"]} {start:.2f}-{stop:.2f} s')
        else:
            bed = stereo(music(mc, total))
            print(f'  music synth "{mc.get("style", "march")}" {start:.2f}-{stop:.2f} s')
        mus[s0:s1] = bed[:s1 - s0]
        fo = int(mc.get('fade_out', .12) * SR); fo = min(fo, s1 - s0); mus[s1 - fo:s1] *= np.linspace(1, 0, fo)[:, None]
        fi = min(int(mc.get('fade_in', .3) * SR), s1 - s0); mus[s0:s0 + fi] *= np.linspace(0, 1, fi)[:, None]
        if mc.get('drone', True) and s1 < N - SR // 4:
            d = (N - s1) / SR; t = t_(d); root = 36 + NOTE.get(mc.get('key', 'D'), 2)
            dr = (lp(saw(hz(root), d, .004), 300) + .5 * np.sin(2 * np.pi * hz(root + 7) * t)) * np.minimum(1, t / .4) * .5
            dr = dr / (np.max(np.abs(dr)) + 1e-9) * np.max(np.abs(mus[s0:s1])) * .5
            mus[s1:s1 + len(dr)] += stereo(dr)[:N - s1]
        tail = min(int(.25 * SR), N); mus[N - tail:] *= np.linspace(1, 0, tail)[:, None]
    # ---- sfx (mono): a CC0 library sound ("sound") or a synth ("type")
    fx = np.zeros(N + 4 * SR)
    sfx_list = list(cues.get('sfx', []))
    auto_p = os.path.join(a.out, 'auto_sfx.json')
    if cues.get('auto_moves', True) and os.path.exists(auto_p):     # camera whooshes from tools/auto_sfx.mjs
        hits = [(resolve(c['at'], words, c.get('offset', 0.0)), c.get('type') in ('whoosh', 'swish') or 'whoosh' in str(c.get('sound', '')))
                for c in sfx_list if 'ambience' not in str(c.get('sound', ''))]
        # a hand-placed whoosh wins within 0.3 s; any other hand-placed hit wins within 0.2 s (keeps ~8 hits per 10 s, not a wash)
        auto = [c for c in json.load(open(auto_p, encoding='utf-8')) if all(abs(c['at'] - t) > (0.3 if w else 0.2) for t, w in hits)]
        print(f'  + {len(auto)} auto camera whooshes (work/auto_sfx.json; "auto_moves": false to skip)')
        sfx_list += auto
    for c in sfx_list:
        t = resolve(c['at'], words, c.get('offset', 0.0))
        if c.get('sound'):
            g = lib_sound(c['sound']); name = c['sound']
            if c.get('dur'):
                g = g[:int(c['dur'] * SR)]; g[-min(len(g), int(.05 * SR)):] *= np.linspace(1, 0, min(len(g), int(.05 * SR)))
        else:
            g = sfx(c['type'], c.get('dur')); name = c['type']
        g = g / (np.max(np.abs(g)) + 1e-9) * c.get('gain', 1.0)
        s = int(max(0, t) * SR); fx[s:s + len(g)] += g[:len(fx) - s]
        if not c.get('auto'): print(f'  sfx {name:34s} at {t:6.2f} s (f{round(t * FPS)})')
    fx = fx[:N]
    save(os.path.join(a.out, 'music.wav'), mus.astype(np.float32)); save(os.path.join(a.out, 'sfx.wav'), fx.astype(np.float32))
    print(f'wrote {a.out}/music.wav (stereo) and {a.out}/sfx.wav ({total:.2f} s)')


if __name__ == '__main__':
    main()
