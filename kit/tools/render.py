"""render.py — same as render.mjs, for machines that have Python Playwright but not Node Playwright.

  python tools/render.py <outDir> <frames|all> [--scale 0.75] [--workers 1] [--resume] [--cpu] [--quality 95] [--max-seconds 500]
Prints `PARTIAL ... left` when --max-seconds stops it early: run the same command again with --resume.
"""
import argparse, base64, functools, glob, http.server, os, sys, threading, time

HERE = os.path.dirname(os.path.abspath(__file__)); WEB = os.path.join(os.path.dirname(HERE), 'web')


def find_chromium():
    roots = [os.environ.get('PLAYWRIGHT_BROWSERS_PATH'), os.path.expanduser('~/.cache/ms-playwright'), '/opt/pw-browsers', '/ms-playwright',
             os.path.join(os.environ.get('LOCALAPPDATA', ''), 'ms-playwright')]
    rel = ['chrome-linux/chrome', 'chrome-linux64/chrome', 'chrome-win/chrome.exe', 'chrome-win64/chrome.exe']
    for r in filter(None, roots):
        for d in sorted(glob.glob(os.path.join(r, 'chromium*')), reverse=True):
            for x in rel:
                if os.path.exists(os.path.join(d, x)):
                    return os.path.join(d, x)
    for p in ('/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'):
        if os.path.exists(p):
            return p
    return None


def parse(spec, total):
    if spec == 'all':
        spec = f'0-{total - 1}'
    out = set()
    for part in str(spec).split(','):
        if '-' in part:
            a, b = part.split('-'); out.update(range(int(a), int(b) + 1))
        elif part.strip():
            out.add(int(part))
    return sorted(f for f in out if 0 <= f < total)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('out'); ap.add_argument('frames')
    ap.add_argument('--scale', type=float, default=1.0); ap.add_argument('--workers', type=int, default=1)
    ap.add_argument('--resume', action='store_true'); ap.add_argument('--cpu', action='store_true')
    ap.add_argument('--quality', type=int, default=95); ap.add_argument('--max-seconds', type=float, default=270 if os.path.exists('/mnt/user-data') else 0)
    a = ap.parse_args()
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        sys.exit('Python Playwright not found: pip install playwright && python -m playwright install chromium (or use render.mjs)')
    os.makedirs(a.out, exist_ok=True)
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *x):
            pass
    handler = functools.partial(Quiet, directory=WEB)
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler); port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] if a.cpu else ['--enable-gpu', '--ignore-gpu-blocklist']
    t0 = time.time(); done = 0
    with sync_playwright() as p:
        try:
            br = p.chromium.launch(headless=True, args=args)
        except Exception:
            exe = find_chromium()
            if not exe:
                raise
            print('using', exe); br = p.chromium.launch(headless=True, args=args, executable_path=exe)
        pg = br.new_page(viewport={'width': 540, 'height': 960})
        pg.on('pageerror', lambda e: print('[page error]', e))
        pg.goto(f'http://127.0.0.1:{port}/index.html?scale={a.scale}')
        pg.wait_for_function('window.ready || window.__err', timeout=180000)
        err = pg.evaluate('window.__err')
        if err:
            sys.exit('story/engine error: ' + err)
        meta = pg.evaluate('window.META')
        todo = parse(a.frames, meta['frames'])
        name = lambda f: os.path.join(a.out, f'f{f:04d}.jpg')
        if a.resume:
            todo = [f for f in todo if not os.path.exists(name(f))]
        print(f"renderer ready | {meta['W']}x{meta['H']} | rendering {len(todo)} frame(s) -> {a.out}")
        for f in todo:
            if a.max_seconds and time.time() - t0 > a.max_seconds:
                break
            b64 = pg.evaluate("([f,q]) => { window.renderFrame(f); return document.querySelector('canvas').toDataURL('image/jpeg', q).split(',')[1]; }", [f, a.quality / 100])
            open(name(f), 'wb').write(base64.b64decode(b64)); done += 1
            if done % 10 == 0:
                s = time.time() - t0; print(f'  {done}/{len(todo)}  {done / s:.2f} fps')
        br.close()
    srv.shutdown()
    left = len(todo) - done
    print(f'PARTIAL: {done} rendered, {left} left. Run the same command again with --resume to continue.' if left else f'done in {time.time() - t0:.1f} s')


if __name__ == '__main__':
    main()
