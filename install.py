"""install.py — install this skill for the current user on this computer (any Claude account).

  python install.py            copy this folder to ~/.claude/skills/cartoon-story-short (an older copy is moved to ~/.cartoon-story-short/backups)
  python install.py --fix      ... and then install missing tools (ffmpeg, Node, Playwright, numpy, Pillow)

Unzip the skill anywhere, run this once, and restart Claude Code. On another Claude account on the SAME Windows user
nothing is needed: skills live in the user folder, not in the account.
"""
import os, shutil, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
DEST = os.path.join(os.path.expanduser('~'), '.claude', 'skills', 'cartoon-story-short')


def main():
    if os.path.normcase(os.path.abspath(HERE)) != os.path.normcase(os.path.abspath(DEST)):
        if os.path.exists(DEST):
            # backups live OUTSIDE ~/.claude/skills, or Claude would load two skills with the same name
            bdir = os.path.join(os.path.expanduser('~'), '.cartoon-story-short', 'backups'); os.makedirs(bdir, exist_ok=True)
            bak = os.path.join(bdir, 'cartoon-story-short_' + time.strftime('%Y%m%d_%H%M%S'))
            shutil.move(DEST, bak); print('old copy kept at', bak)
        shutil.copytree(HERE, DEST, ignore=shutil.ignore_patterns('__pycache__', '*.pyc', 'node_modules'))
        print('installed to', DEST)
    else:
        print('already installed at', DEST)
    args = [sys.executable, os.path.join(DEST, 'kit', 'tools', 'doctor.py')] + (['--fix'] if '--fix' in sys.argv else [])
    subprocess.run(args)
    print('\nRestart Claude Code (or start a new session) so it sees the skill. Then ask: "make a cartoon short".')


if __name__ == '__main__':
    main()
