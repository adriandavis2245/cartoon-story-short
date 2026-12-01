"""test_voice.py — make a FREE placeholder narration from script.txt with the computer's built-in voice.
For testing the pipeline and making an animatic before the real voiceover exists. Never ship it as the final voice.

  python tools/test_voice.py script.txt voice_test.wav [--rate 0]
Windows: SAPI (System.Speech). macOS: `say`. Linux: espeak-ng / espeak.
"""
import argparse, os, re, shutil, subprocess, sys, tempfile


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('script'); ap.add_argument('out'); ap.add_argument('--rate', type=int, default=0)
    a = ap.parse_args()
    text = re.sub(r'\s+', ' ', open(a.script, encoding='utf-8').read()).strip()
    tmp = tempfile.mkdtemp()
    txt = os.path.join(tmp, 's.txt'); open(txt, 'w', encoding='utf-8').write(text)
    raw = os.path.join(tmp, 'raw.wav')
    if sys.platform == 'win32':
        ps = ("Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; "
              f"$s.Rate = {a.rate}; $s.SetOutputToWaveFile('{raw}'); $s.Speak([IO.File]::ReadAllText('{txt}')); $s.Dispose()")
        subprocess.run(['powershell', '-NoProfile', '-Command', ps], check=True)
    elif sys.platform == 'darwin':
        raw = os.path.join(tmp, 'raw.aiff'); subprocess.run(['say', '-o', raw, '-f', txt], check=True)
    else:
        exe = shutil.which('espeak-ng') or shutil.which('espeak')
        if not exe:
            sys.exit('install espeak-ng for a test voice')
        subprocess.run([exe, '-w', raw, '-f', txt], check=True)
    # add 0.25 s lead-in / 0.6 s tail like a real recording
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', raw, '-af', 'adelay=250|250,apad=pad_dur=0.6', '-ar', '48000', '-ac', '1', a.out], check=True)
    print('wrote', a.out, '(placeholder voice — replace with the real voiceover)')


if __name__ == '__main__':
    main()
