"""pack.py — bundle a finished-but-unrendered project into a small zip the user renders on their own PC (free, GPU).

  python tools/pack.py            (run in the project folder) -> out/<slug>-render-pack.zip

Used in the Claude chat sandbox (no GPU, tight tool limits): Claude writes the story, checks it (preflight, stills),
writes cues.json, then packs instead of rendering for an hour on CPU. The user downloads the zip, unzips it and
double-clicks RENDER.bat (macOS/Linux: render.sh). That fetches the kit once, sets the folder up, improves the word
timing with Whisper when the sandbox only estimated it, and runs the normal one-click build (tools/build_all.py).

Packed: web/story.js, web/timing.js, web/shared_*.js, script.txt, cues.json, voice.*, title.txt, work/words.json,
work/phrases.json; for long-form also chapters.json, shared/ and the same files inside every chapters/<ch>/ folder.
"""
import glob, os, re, sys, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
P = os.getcwd()
KIT = os.path.dirname(HERE) if os.path.isdir(os.path.join(os.path.dirname(HERE), 'launch')) else \
    (open(os.path.join(P, '.kit')).read().strip() if os.path.exists(os.path.join(P, '.kit')) else None)
sys.path.insert(0, HERE)


def title_of(d):
    for name in ('title.txt',):
        f = os.path.join(d, name)
        if os.path.exists(f):
            return open(f, encoding='utf-8').read().strip()
    s = os.path.join(d, 'web', 'story.js')
    if os.path.exists(s):
        m = re.search(r"export const TITLE\s*=\s*['\"`](.+?)['\"`]", open(s, encoding='utf-8').read())
        if m:
            return m.group(1)
    return os.path.basename(d)


def project_files(d):
    pats = ['web/story.js', 'web/timing.js', 'web/shared_*.js', 'script.txt', 'cues.json', 'voice.*', 'title.txt',
            'work/words.json', 'work/phrases.json', 'work/rerender.txt']
    out = []
    for p in pats:
        out += [f for f in glob.glob(os.path.join(d, p)) if os.path.isfile(f)]
    return out


def main():
    if not os.path.exists(os.path.join(P, 'web', 'story.js')) and not os.path.exists(os.path.join(P, 'chapters.json')):
        sys.exit('run pack.py inside the project folder (web/story.js not found)')
    if not KIT or not os.path.isdir(os.path.join(KIT, 'launch', 'pack')):
        sys.exit('kit launch/pack folder not found (update the kit)')
    try:
        from finish import slug
        name = slug(title_of(P))
    except Exception:
        name = re.sub(r'[^a-z0-9]+', '-', title_of(P).lower()).strip('-') or 'cartoon'
    files = project_files(P)
    if os.path.exists(os.path.join(P, 'chapters.json')):
        files.append(os.path.join(P, 'chapters.json'))
        files += [f for f in glob.glob(os.path.join(P, 'shared', '**', '*'), recursive=True) if os.path.isfile(f)]
        for ch in sorted(glob.glob(os.path.join(P, 'chapters', '*'))):
            if os.path.isdir(ch):
                files += project_files(ch)
    if not any(os.path.basename(f).startswith('voice.') for f in files):
        sys.exit('no voice.<ext> in the project: copy the voiceover there first')
    os.makedirs(os.path.join(P, 'out'), exist_ok=True)
    zpath = os.path.join(P, 'out', f'{name}-render-pack.zip')
    with zipfile.ZipFile(zpath, 'w', zipfile.ZIP_DEFLATED) as z:
        for f in files:
            z.write(f, f'{name}/' + os.path.relpath(f, P).replace(os.sep, '/'))
        for f in sorted(os.listdir(os.path.join(KIT, 'launch', 'pack'))):
            src = os.path.join(KIT, 'launch', 'pack', f)
            info = zipfile.ZipInfo(f'{name}/{f}')
            info.external_attr = (0o755 if f.endswith('.sh') else 0o644) << 16
            info.compress_type = zipfile.ZIP_DEFLATED
            z.writestr(info, open(src, 'rb').read())
    mb = os.path.getsize(zpath) / 1e6
    print(f'wrote {os.path.relpath(zpath, P)}  ({mb:.1f} MB, {len(files)} project files)')
    print('User: download, unzip, double-click RENDER.bat (Mac/Linux: render.sh). It renders free on their PC.')


if __name__ == '__main__':
    main()
