"""doctor.py — the skill checks (and on request installs) everything it needs, on any machine or account.

  python <skill>/kit/tools/doctor.py            check only; prints a JSON summary on the last line
  python <skill>/kit/tools/doctor.py --fix      install whatever is missing (ask the user once before running this)
  python <skill>/kit/tools/doctor.py --fix --optional   also install exact word timing (faster-whisper)

Needs only Python 3.9+ to start. Installs, per OS:
  ffmpeg         Windows: winget Gyan.FFmpeg | macOS: brew | Linux: apt/dnf
  Node.js        Windows: winget OpenJS.NodeJS.LTS | macOS: brew | Linux: apt/dnf
  numpy, Pillow  pip --user
  Playwright + Chromium   npm i -g playwright && npx playwright install chromium
  (optional) faster-whisper   pip --user
Everything else (three.js, 3D models, engine, Remotion template) ships inside the skill folder.
"""
import json, os, platform, shutil, subprocess, sys

WIN = os.name == 'nt'
SYS = platform.system()


def sh(cmd, check=False, quiet=True):
    try:
        r = subprocess.run(cmd, capture_output=quiet, text=True, shell=isinstance(cmd, str) or WIN)
        if check and r.returncode:
            print('  failed:', cmd if isinstance(cmd, str) else ' '.join(cmd), '\n', (r.stderr or '')[-800:] if quiet else '')
        return r
    except FileNotFoundError:
        return None


def refresh_path():
    """After winget installs, pick up the new PATH without restarting the terminal."""
    if not WIN:
        return
    r = sh(['powershell', '-NoProfile', '-Command', "[Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')"])
    if r and r.returncode == 0:
        os.environ['PATH'] = r.stdout.strip() + os.pathsep + os.environ.get('PATH', '')
    # winget's ffmpeg lands in a Links folder that is only added on new shells
    links = os.path.expandvars(r'%LOCALAPPDATA%\Microsoft\WinGet\Links')
    if os.path.isdir(links) and links not in os.environ['PATH']:
        os.environ['PATH'] += os.pathsep + links


def node_version():
    r = sh(['node', '-v'])
    if not r or r.returncode:
        return None
    try:
        return int(r.stdout.strip().lstrip('v').split('.')[0])
    except ValueError:
        return None


def has_py(mod):
    r = subprocess.run([sys.executable, '-c', f'import {mod}'], capture_output=True)
    return r.returncode == 0


def playwright_ok():
    r = sh('npm root -g')
    if not r or r.returncode:
        return False
    root = r.stdout.strip()
    if not (os.path.isdir(os.path.join(root, 'playwright')) or os.path.isdir(os.path.join(root, 'playwright-core'))):
        return False
    cache = {'Windows': os.path.expandvars(r'%LOCALAPPDATA%\ms-playwright'), 'Darwin': os.path.expanduser('~/Library/Caches/ms-playwright')}.get(SYS, os.path.expanduser('~/.cache/ms-playwright'))
    cache = os.environ.get('PLAYWRIGHT_BROWSERS_PATH', cache)
    return os.path.isdir(cache) and any(n.startswith('chromium') for n in os.listdir(cache))


def gpu_name():
    if shutil.which('nvidia-smi'):
        r = sh(['nvidia-smi', '--query-gpu=name', '--format=csv,noheader'])
        if r and r.returncode == 0 and r.stdout.strip():
            return r.stdout.strip().splitlines()[0]
    return None


def check():
    nv = node_version()
    st = {
        'python': sys.version.split()[0],
        'ffmpeg': bool(shutil.which('ffmpeg') and shutil.which('ffprobe')),
        'node': nv is not None and nv >= 18,
        'node_version': nv,
        'numpy': has_py('numpy'),
        'pillow': has_py('PIL'),
        'playwright': False,
        'faster_whisper (optional)': has_py('faster_whisper'),
        'stable_ts (optional)': has_py('stable_whisper'),
        'opencv (motion gate)': has_py('cv2'),
        'gpu': gpu_name() or 'none detected (CPU rendering is slower but works)',
        'claude_chat_sandbox': os.path.isdir('/mnt/user-data'),
    }
    if st['node']:
        st['playwright'] = playwright_ok()
    if not st['playwright'] and has_py('playwright'):          # Python Playwright works too (tools/render.py)
        st['playwright'] = 'python (use tools/render.py)'
    st['ready'] = all(st[k] for k in ('ffmpeg', 'node', 'numpy', 'pillow', 'playwright'))
    return st


def install_pkg(winget_id, brew, apt):
    if WIN:
        if not shutil.which('winget'):
            print(f'  winget not found: install {winget_id} manually'); return
        sh(['winget', 'install', '-e', '--id', winget_id, '--accept-package-agreements', '--accept-source-agreements', '--silent'], check=True, quiet=False)
        refresh_path()
    elif SYS == 'Darwin':
        if shutil.which('brew'):
            sh(['brew', 'install', brew], check=True, quiet=False)
        else:
            print(f'  install Homebrew, then: brew install {brew}')
    else:
        mgr = 'apt-get' if shutil.which('apt-get') else 'dnf' if shutil.which('dnf') else None
        if mgr:
            pre = [] if (hasattr(os, 'geteuid') and os.geteuid() == 0) or not shutil.which('sudo') else ['sudo']
            if mgr == 'apt-get':
                sh(pre + ['apt-get', 'update', '-qq'], quiet=True)
            sh(pre + [mgr, 'install', '-y', apt], check=True, quiet=False)
        else:
            print(f'  install {apt} with your package manager')


def fix(st, optional=False):
    if not st['ffmpeg']:
        print('installing ffmpeg ...'); install_pkg('Gyan.FFmpeg', 'ffmpeg', 'ffmpeg')
    if not st['node']:
        print('installing Node.js LTS ...'); install_pkg('OpenJS.NodeJS.LTS', 'node', 'nodejs')
    pkgs = [p for p, ok in (('numpy', st['numpy']), ('pillow', st['pillow']), ('opencv-python-headless', st['opencv (motion gate)'])) if not ok]
    if optional and not st['faster_whisper (optional)']:
        pkgs.append('faster-whisper')
    if pkgs:
        print('installing python packages', pkgs, '...')
        r = sh([sys.executable, '-m', 'pip', 'install', '--user', '--quiet', *pkgs], quiet=True)
        if not r or r.returncode:      # managed/venv Pythons (Linux sandboxes): plain, then --break-system-packages
            r = sh([sys.executable, '-m', 'pip', 'install', '--quiet', *pkgs], quiet=True)
        if not r or r.returncode:
            sh([sys.executable, '-m', 'pip', 'install', '--quiet', '--break-system-packages', *pkgs], check=True, quiet=False)
    st2 = check()
    if st2['node'] and not st2['playwright']:
        print('installing Playwright + Chromium (about 150 MB) ...')
        sh('npm i -g playwright', check=True, quiet=False)
        sh('npx -y playwright install chromium', check=True, quiet=False)
        if SYS == 'Linux':             # browser system libraries (fonts, nss, ...) on bare Linux images
            sh('npx -y playwright install-deps chromium', quiet=True)


def main():
    do_fix = '--fix' in sys.argv; optional = '--optional' in sys.argv
    refresh_path()
    st = check()
    if do_fix and (not st['ready'] or optional):
        fix(st, optional); refresh_path(); st = check()
    for k, v in st.items():
        print(f'  {k:28s} {v}')
    if not st['ready']:
        print('NOT READY: run  python', os.path.abspath(__file__), '--fix   (ask the user first: it installs software)')
    print(json.dumps(st))


if __name__ == '__main__':
    main()
