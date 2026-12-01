"""Shared audio helpers: load anything via ffmpeg, write float WAV, gated RMS, dB."""
import subprocess, struct, sys
import numpy as np

SR = 48000


def load(path, sr=SR, mono=True):
    """Decode any audio file with ffmpeg to float32 numpy (mono: shape (n,), stereo: (n,2))."""
    ch = 1 if mono else 2
    cmd = ['ffmpeg', '-v', 'error', '-i', str(path), '-f', 'f32le', '-ac', str(ch), '-ar', str(sr), '-']
    raw = subprocess.run(cmd, capture_output=True, check=True).stdout
    a = np.frombuffer(raw, dtype=np.float32).copy()
    return a if mono else a.reshape(-1, 2)


def save(path, a, sr=SR):
    """Write a 32-bit float WAV (mono or (n,2) stereo)."""
    a = np.asarray(a, dtype=np.float32)
    ch = 1 if a.ndim == 1 else a.shape[1]
    data = a.tobytes()
    with open(path, 'wb') as f:
        f.write(b'RIFF' + struct.pack('<I', 36 + len(data)) + b'WAVE')
        f.write(b'fmt ' + struct.pack('<IHHIIHH', 16, 3, ch, sr, sr * ch * 4, ch * 4, 32))
        f.write(b'data' + struct.pack('<I', len(data)) + data)


def duration(path):
    out = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(path)], capture_output=True, text=True).stdout
    return float(out.strip())


def db(x):
    return 20 * np.log10(max(float(x), 1e-12))


def gated_rms(a, sr=SR, block=0.4, hop=0.1, abs_gate_db=-60.0, rel_gate_db=-20.0):
    """Loudness-style gated RMS: 400 ms blocks, absolute gate, then relative gate below the mean.
    Silence and pauses don't drag the level down, so voice / music / SFX compare fairly."""
    m = a if a.ndim == 1 else a.mean(axis=1)
    n, h = int(block * sr), int(hop * sr)
    if len(m) < n:
        return float(np.sqrt(np.mean(m ** 2) + 1e-20))
    pw = np.array([np.mean(m[i:i + n] ** 2) for i in range(0, len(m) - n + 1, h)])
    pw = pw[pw > 10 ** (abs_gate_db / 10)]
    if len(pw) == 0:
        return 1e-9
    rel = np.mean(pw) * 10 ** (rel_gate_db / 10)
    pw = pw[pw > rel]
    return float(np.sqrt(np.mean(pw)))


def peak(a):
    return float(np.max(np.abs(a))) if len(a) else 0.0


def die(msg):
    print('ERROR:', msg, file=sys.stderr)
    sys.exit(1)
