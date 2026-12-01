"""install.py — install this skill for the current user on this computer (any Claude account).

  python install.py            copy this folder to ~/.claude/skills/create-cartoon (an older copy, or the old cartoon-story-short install, is moved to ~/.cartoon-story-short/backups)
  python install.py --fix      ... and then install missing tools (ffmpeg, Node, Playwright, numpy, Pillow)

Unzip the skill anywhere, run this once, and restart Claude Code. On another Claude account on the SAME Windows user
nothing is needed: skills live in the user folder, not in the account.
"""
import os, shutil, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
SKILLS = os.path.join(os.path.expanduser('~'), '.claude', 'skills')
DEST = os.path.join(SKILLS, 'create-cartoon')
OLD = os.path.join(SKILLS, 'cartoon-story-short')   # the skill's previous name


def main():
    if os.path.normcase(os.path.abspath(HERE)) != os.path.normcase(os.path.abspath(DEST)):
        for old in (DEST, OLD):
            if os.path.exists(old):
                # backups live OUTSIDE ~/.claude/skills, or Claude would load two copies of the skill
                bdir = os.path.join(os.path.expanduser('~'), '.cartoon-story-short', 'backups'); os.makedirs(bdir, exist_ok=True)
                bak = os.path.join(bdir, os.path.basename(old) + '_' + time.strftime('%Y%m%d_%H%M%S'))
                shutil.move(old, bak); print('old copy kept at', bak)
        shutil.copytree(HERE, DEST, ignore=shutil.ignore_patterns('.git', '__pycache__', '*.pyc', 'node_modules'))
        print('installed to', DEST)
    else:
        print('already installed at', DEST)
    args = [sys.executable, os.path.join(DEST, 'kit', 'tools', 'doctor.py')] + (['--fix'] if '--fix' in sys.argv else [])
    subprocess.run(args)
    print('\nRestart Claude Code (or start a new session) so it sees the skill. Then type /create-cartoon.')


if __name__ == '__main__':
    main()
