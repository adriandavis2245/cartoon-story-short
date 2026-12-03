"""start_build.py — run by RENDER.bat / render.sh in a render pack made by Claude (tools/pack.py).

1. Gets the free cartoon kit once (git clone, or the GitHub zip if git is missing) into ~/.cartoon-story-short/repo.
2. Sets this folder up as a project (keeps the story, timing, cues, script and voice that are already here).
3. Checks the free tools (Node, ffmpeg, the browser renderer); asks before installing anything missing.
4. If the word timing was only estimated (no speech model in the chat sandbox), re-times it exactly with Whisper.
5. Runs the normal one-click build: sound, GPU render, finish, motion check -> out/<title>.mp4 and out/REPORT.txt.
Run it again any time: finished frames are kept, so it picks up where it stopped.
"""
import io, json, os, re, shutil, subprocess, sys, urllib.request, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.join(os.path.expanduser('~'), '.cartoon-story-short', 'repo')
URL = 'https://github.com/adriandavis2245/cartoon-story-short'


def run(cmd, cwd=HERE, check=False):
    print('$', ' '.join(cmd), flush=True)
    r = subprocess.run(cmd, cwd=cwd)
    if check and r.returncode:
        sys.exit(f'step failed: {" ".join(cmd)}')
    return r.returncode


def get_kit():
    if os.path.isdir(os.path.join(REPO, 'kit', 'tools')):
        if shutil.which('git') and os.path.isdir(os.path.join(REPO, '.git')):
            run(['git', '-C', REPO, 'pull', '--ff-only'])
        return
    print('== getting the free cartoon kit (one time, a few hundred MB) ...', flush=True)
    os.makedirs(os.path.dirname(REPO), exist_ok=True)
    if shutil.which('git') and run(['git', '-c', 'core.longpaths=true', 'clone', '--depth', '1', URL, REPO]) == 0:
        return
    data = urllib.request.urlopen(URL + '/archive/refs/heads/main.zip').read()
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        top = z.namelist()[0].split('/')[0]
        tmp = REPO + '_tmp'
        z.extractall(tmp)
    shutil.move(os.path.join(tmp, top), REPO); shutil.rmtree(tmp, ignore_errors=True)


def estimated(d):
    try:
        tj = open(os.path.join(d, 'web', 'timing.js'), encoding='utf-8').read()
        return json.loads(tj.split('export default', 1)[1].strip().rstrip(';')).get('method') == 'silence'
    except Exception:
        return False


def setup(d, whisper=False):   # the Whisper step needs the shared Node install that comes with the Remotion setup
    run([sys.executable, os.path.join(REPO, 'kit', 'tools', 'setup.py'), d, '--force'] + ([] if whisper else ['--no-remotion']), check=True)


def tools_ready():
    r = subprocess.run([sys.executable, os.path.join(REPO, 'kit', 'tools', 'doctor.py')], capture_output=True, text=True)
    print(r.stdout[-1500:])
    if 'NOT READY' not in r.stdout:
        return True
    ans = input('Some free tools are missing. Install them now? [Y/n] ').strip().lower()
    if ans in ('', 'y', 'yes'):
        run([sys.executable, os.path.join(REPO, 'kit', 'tools', 'doctor.py'), '--fix'])
        return 'NOT READY' not in subprocess.run([sys.executable, os.path.join(REPO, 'kit', 'tools', 'doctor.py')], capture_output=True, text=True).stdout
    return False


def exact_timing(d):
    """Sandbox timing may be estimated (method 'silence'); Whisper on this PC makes it word-exact. Keeps the old one on failure."""
    tj = os.path.join(d, 'web', 'timing.js')
    if not estimated(d):
        return
    voice = next((f for f in os.listdir(d) if f.startswith('voice.')), None)
    if not voice or not shutil.which('node'):
        return
    print('== making the word timing exact with Whisper (free, one-time model download) ...', flush=True)
    shutil.copy2(tj, tj + '.estimated')
    ok = run(['node', 'tools/transcribe.mjs', voice], cwd=d) == 0 and \
        run([sys.executable, 'tools/timing.py', voice, 'script.txt'], cwd=d) == 0 and \
        run(['node', 'tools/preflight.mjs'], cwd=d) == 0
    if not ok:
        print('   exact timing did not work out; keeping the estimated timing.')
        shutil.copy2(tj + '.estimated', tj)


def main():
    get_kit()
    chapters = os.path.exists(os.path.join(HERE, 'chapters.json'))
    dirs = [HERE] if not chapters else [os.path.join(HERE, 'chapters', c) for c in sorted(os.listdir(os.path.join(HERE, 'chapters')))]
    if chapters:
        os.makedirs(os.path.join(HERE, 'tools'), exist_ok=True)
        for f in os.listdir(os.path.join(REPO, 'kit', 'tools')):
            s = os.path.join(REPO, 'kit', 'tools', f)
            if os.path.isfile(s):
                shutil.copy2(s, os.path.join(HERE, 'tools', f))
        with open(os.path.join(HERE, '.kit'), 'w', encoding='utf-8') as fh:
            fh.write(os.path.join(REPO, 'kit'))
    for d in dirs:
        setup(d, whisper=not chapters and estimated(d) and bool(shutil.which('node')))
    if not tools_ready():
        sys.exit('The free tools are not ready yet. Install them (see above), then double-click RENDER.bat again.')
    if not chapters:
        exact_timing(HERE)
    sys.exit(run([sys.executable, os.path.join('tools', 'build_all.py')] + sys.argv[1:]))


if __name__ == '__main__':
    main()
