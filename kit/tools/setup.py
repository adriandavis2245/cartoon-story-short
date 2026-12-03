"""setup.py — create (or refresh) a short project from the kit.

  python <kit>/tools/setup.py <project_dir> [--force] [--no-remotion]

Project layout it makes:
  web/            engine.js cast.js paint.js motion.js timing_lib.js main.js index.html vendor/   (engine: don't edit)
  web/sets.js     ready-made sets at cartoon scale (sky, airliner, plane/train/bus cabin, lab/classroom/office, street, living room/kitchen) + camera helpers
  web/story.js    the example story — REPLACE with the new story (the only code file you edit)
  web/assets  ->  link to the kit's 3D models (not copied)
  tools/          timing transcribe audio mix render sheet finish test_voice doctor
  src/ remotion.config.ts package.json tsconfig.json     Remotion project (Studio preview, captions, render)
  node_modules -> link to the shared Remotion/three install (~/.cartoon-story-short/env, installed once)
  public/assets -> link to the models; public/voice.*, public/mix.wav are copied in by the tools
  cues.json script.txt (examples), work/ frames/ stills/ out/
  RENDER.bat / render.sh   one-click build on the user's own GPU (tools/build_all.py: sound, render, finish, motion gate,
                           out/REPORT.txt). Claude writes the story; the user's PC renders it, costing no Claude usage.

--force refreshes engine/tools/remotion files and keeps story.js, timing.js, cues.json, script.txt and your media.
Ends by running doctor.py (toolchain check).
"""
import argparse, json, os, shutil, subprocess, sys

KIT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HOME_DIR = os.path.join(os.path.expanduser('~'), '.cartoon-story-short')
ENV = os.path.join(HOME_DIR, 'env')
WIN = os.name == 'nt'


def link_dir(target, link):
    """Directory link: symlink, or an NTFS junction on Windows (no admin needed). Falls back to copying."""
    target = os.path.abspath(target)
    if os.path.islink(link) or (WIN and os.path.isdir(link) and is_junction(link)):
        if os.path.realpath(link) == os.path.realpath(target):
            return 'linked'
        unlink(link)
    elif os.path.exists(link):
        return 'exists (left as is)'
    os.makedirs(os.path.dirname(link), exist_ok=True)
    try:
        os.symlink(target, link, target_is_directory=True); return 'linked'
    except OSError:
        pass
    if WIN:
        r = subprocess.run(['cmd', '/c', 'mklink', '/J', link, target], capture_output=True, text=True)
        if r.returncode == 0:
            return 'linked'
    shutil.copytree(target, link); return 'copied'


def is_junction(p):
    try:
        return bool(os.lstat(p).st_file_attributes & 0x400)  # FILE_ATTRIBUTE_REPARSE_POINT
    except (AttributeError, OSError):
        return False


def unlink(p):
    if WIN and is_junction(p) and not os.path.islink(p):
        os.rmdir(p)
    else:
        os.unlink(p)


def ensure_env():
    """Install the shared Remotion + three.js packages once per machine."""
    os.makedirs(ENV, exist_ok=True)
    src = os.path.join(KIT, 'remotion', 'env', 'package.json'); dst = os.path.join(ENV, 'package.json')
    want = json.load(open(src, encoding='utf-8'))['dependencies']
    have = json.load(open(dst, encoding='utf-8')).get('dependencies', {}) if os.path.exists(dst) else {}
    ok = have == want and all(os.path.isdir(os.path.join(ENV, 'node_modules', *k.split('/'))) for k in want)
    if ok:
        return True
    shutil.copy2(src, dst)
    print('installing shared Remotion + three.js packages once (~300 MB) ...')
    r = subprocess.run('npm install --no-audit --no-fund --loglevel=error', cwd=ENV, shell=True)
    return r.returncode == 0


def copy_tree(src, dst, keep=()):
    for root, dirs, files in os.walk(src):
        dirs[:] = [d for d in dirs if d not in ('__pycache__', 'assets', 'node_modules')]
        rel = os.path.relpath(root, src); d = os.path.join(dst, rel); os.makedirs(d, exist_ok=True)
        for f in files:
            if f in keep or f.endswith('.pyc'):
                continue
            shutil.copy2(os.path.join(root, f), os.path.join(d, f))


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('project'); ap.add_argument('--force', action='store_true'); ap.add_argument('--no-remotion', action='store_true')
    a = ap.parse_args()
    P = os.path.abspath(os.path.expanduser(a.project))
    existing = os.path.exists(os.path.join(P, 'web', 'story.js'))
    if existing and not a.force:
        sys.exit(f'{P} already has a story. Use --force to refresh engine/tools (story.js, timing.js, cues.json, script.txt and media are kept).')
    os.makedirs(P, exist_ok=True)
    keep = {'story.js', 'timing.js'} if existing else set()
    copy_tree(os.path.join(KIT, 'web'), os.path.join(P, 'web'), keep)
    copy_tree(os.path.join(KIT, 'tools'), os.path.join(P, 'tools'))
    print('  web/assets  :', link_dir(os.path.join(KIT, 'web', 'assets'), os.path.join(P, 'web', 'assets')))
    for f in ('cues.json', 'script.txt'):
        if not os.path.exists(os.path.join(P, f)):
            shutil.copy2(os.path.join(KIT, 'example', f), os.path.join(P, f))
    for f in ('RENDER.bat', 'render.sh'):   # one-click local build (render on the user's GPU, no Claude usage)
        dst = os.path.join(P, f)
        if os.path.exists(dst) and 'start_build.py' in open(dst, encoding='utf-8', errors='ignore').read():
            continue   # a render pack's launcher (it may be running right now): keep it
        shutil.copy2(os.path.join(KIT, 'launch', f), dst)
        if f.endswith('.sh'):
            os.chmod(os.path.join(P, f), 0o755)
    for d in ('work', 'frames', 'out', 'stills', 'public'):
        os.makedirs(os.path.join(P, d), exist_ok=True)
    with open(os.path.join(P, '.kit'), 'w', encoding='utf-8') as fh:
        fh.write(KIT)
    if not a.no_remotion:
        rp = os.path.join(KIT, 'remotion', 'project')
        copy_tree(rp, P)
        print('  public/assets:', link_dir(os.path.join(KIT, 'web', 'assets'), os.path.join(P, 'public', 'assets')))
        if ensure_env():
            print('  node_modules:', link_dir(os.path.join(ENV, 'node_modules'), os.path.join(P, 'node_modules')))
        else:
            print('  node_modules: npm install failed — Remotion steps unavailable; the standalone render.mjs path still works')
    print('project ready:', P)
    subprocess.run([sys.executable, os.path.join(KIT, 'tools', 'doctor.py')])


if __name__ == '__main__':
    main()
