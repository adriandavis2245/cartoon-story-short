#!/usr/bin/env node
// render.mjs — render frames of web/ to JPGs with headless Chromium (Playwright).
//   node tools/render.mjs <outDir> <frames> [--scale 0.5] [--workers 4] [--step 1] [--resume] [--cpu] [--quality 95] [--max-seconds 500] [--half (every 2nd frame; finish.py --half blends the rest)] [--fast] [--no-mblur|--mblur]
//   frames: "all" | "0-599" | "5,40,90" | "0-100,200"
// GPU (ANGLE) is tried first; --cpu or a failed GPU check falls back to SwiftShader (slow but always works).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJECT = path.resolve(HERE, '..');
const WEB = path.join(PROJECT, 'web');

const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf('--' + n); if (i < 0) return d; const v = args[i + 1]; return v === undefined || v.startsWith('--') ? true : v; };
const BOOL = new Set(['--resume', '--cpu']); const pos = []; for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) { if (!BOOL.has(args[i])) i++; } else pos.push(args[i]); }
if (pos.length < 2) { console.log('usage: node tools/render.mjs <outDir> <frames|all> [--scale s] [--workers n] [--step n] [--resume] [--cpu]'); process.exit(1); }
const OUT = path.resolve(pos[0]); const SPEC = pos[1];
const SCALE = parseFloat(flag('scale', '1')), STEP = flag('half', false) ? 2 : parseInt(flag('step', '1')), RESUME = flag('resume', false) || process.env.RESUME === '1';
const QUALITY = parseInt(flag('quality', '95')) / 100;
const SANDBOX = fs.existsSync('/mnt/user-data');   // Claude chat sandbox: commands are cut at ~5 min
const MAX_SEC = parseFloat(flag('max-seconds', SANDBOX ? '270' : '0'));   // stop cleanly after N s (for sandboxes with command time limits); re-run with --resume
let WORKERS = parseInt(flag('workers', String(Math.max(1, Math.min(4, Math.floor(os.cpus().length / 4))))));
let CPU = !!flag('cpu', false);
let FAST = !!flag('fast', false);
const MB = flag('no-mblur', false) ? 0 : flag('mblur', false) ? 1 : null;   // camera motion blur: on by default on GPU, off in fast CPU mode   // cheaper shadows, no MSAA: on by itself whenever rendering falls back to the CPU
fs.mkdirSync(OUT, { recursive: true });

// ---- playwright (local, or global npm root) ----
async function loadPlaywright() {
  try { return await import('playwright'); } catch {}
  try { const root = execSync('npm root -g', { encoding: 'utf8' }).trim(); const req = createRequire(path.join(root, 'noop.js')); return req('playwright'); } catch {}
  console.error('Playwright not found. Run: npm i -g playwright && npx playwright install chromium'); process.exit(2);
}

// ---- tiny static server ----
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.css': 'text/css', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname); let p = path.normalize(path.join(WEB, u === '/' ? 'index.html' : u));
  if (!p.startsWith(WEB) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end('404'); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(p).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const PORT = server.address().port;

const { chromium } = await loadPlaywright();
const gpuArgs = ['--use-angle=' + (process.platform === 'win32' ? 'd3d11' : 'default'), '--enable-gpu', '--ignore-gpu-blocklist', '--enable-webgl'];
const cpuArgs = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'];

async function openPage(browser) {
  const page = await browser.newPage({ viewport: { width: 540, height: 960 } });
  page.on('pageerror', e => console.error('[page error]', e.message));
  page.on('console', m => { if (m.type() === 'error') console.error('[console]', m.text()); });
  await page.goto(`http://127.0.0.1:${PORT}/index.html?scale=${SCALE}${FAST ? '&fast=1' : ''}${MB !== null ? '&mblur=' + MB : ''}`);
  await Promise.race([                                       // fail fast on a syntax/runtime error instead of waiting 3 minutes
    page.waitForFunction(() => window.ready || window.__err, null, { timeout: 180000 }),
    new Promise((_, rej) => page.once('pageerror', e => rej(new Error('story/engine error: ' + e.message + '  (check web/*.js: node --input-type=module --check < web/story.js)')))),
  ]);
  const err = await page.evaluate(() => window.__err); if (err) throw new Error('story/engine error: ' + err);
  return page;
}
// Find any installed Chromium/Chrome (sandboxes often pre-install a browser whose revision differs from the npm package)
function findChromium() {
  const roots = [process.env.PLAYWRIGHT_BROWSERS_PATH, path.join(os.homedir(), '.cache', 'ms-playwright'), '/opt/pw-browsers', '/ms-playwright',
    path.join(process.env.LOCALAPPDATA || '', 'ms-playwright'), path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright')].filter(Boolean);
  const rel = ['chrome-linux/chrome', 'chrome-linux64/chrome', 'chrome-win/chrome.exe', 'chrome-win64/chrome.exe', 'chrome-mac/Chromium.app/Contents/MacOS/Chromium',
    'chrome-linux/headless_shell', 'chrome-headless-shell-linux64/chrome-headless-shell'];
  for (const r of roots) { let dirs = []; try { dirs = fs.readdirSync(r).filter(d => d.startsWith('chromium')).sort().reverse(); } catch { continue; }
    for (const d of dirs) for (const x of rel) { const p = path.join(r, d, x); if (fs.existsSync(p)) return p; } }
  for (const p of ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable']) if (fs.existsSync(p)) return p;
  return null;
}
async function launch(cpu) {
  const args = cpu ? cpuArgs : gpuArgs;
  try { return await chromium.launch({ headless: true, args }); }
  catch (e) {
    const exe = findChromium();
    if (!exe) throw e;
    console.log('default browser failed to launch; using', exe);
    return chromium.launch({ headless: true, args, executablePath: exe });
  }
}

// GPU check
let browser = await launch(CPU), probe = await openPage(browser);
const META = await probe.evaluate(() => window.META);
const gl = await probe.evaluate(() => { const c = document.createElement('canvas').getContext('webgl2'); const d = c && c.getExtension('WEBGL_debug_renderer_info'); return d ? c.getParameter(d.UNMASKED_RENDERER_WEBGL) : 'unknown'; });
if (!CPU && /swiftshader|llvmpipe|basic render/i.test(gl)) { console.log('GPU not available in headless Chromium, using CPU (SwiftShader).'); CPU = true; }
if (CPU) WORKERS = Math.max(1, Math.min(WORKERS, Math.floor(os.cpus().length / 3)));
if (CPU && !flag('no-fast', false) && !FAST) { FAST = true; await browser.close(); browser = await launch(CPU); probe = await openPage(browser); }
console.log(`renderer: ${gl} | ${META.W}x${META.H} | ${META.frames} frames total | workers ${WORKERS}`);

// frame list
function parseSpec(spec, total) {
  if (spec === 'all') spec = `0-${total - 1}`;
  const out = new Set();
  for (const part of String(spec).split(',')) { const [a, b] = part.split('-').map(Number); if (b === undefined || isNaN(b)) out.add(a); else for (let i = a; i <= b; i += STEP) out.add(i); }
  return [...out].filter(f => f >= 0 && f < total).sort((x, y) => x - y);
}
const name = f => path.join(OUT, `f${String(f).padStart(4, '0')}.jpg`);
let todo = parseSpec(SPEC, META.frames); if (RESUME) todo = todo.filter(f => !fs.existsSync(name(f)));
console.log(`rendering ${todo.length} frame(s) -> ${OUT}`);

const t0 = Date.now(); let done = 0, next = 0;
async function worker(page) {
  while (next < todo.length) {
    if (MAX_SEC && (Date.now() - t0) / 1000 > MAX_SEC) return;
    const f = todo[next++];
    const b64 = await page.evaluate(([f, q]) => { window.renderFrame(f); return document.querySelector('canvas').toDataURL('image/jpeg', q).split(',')[1]; }, [f, QUALITY]);
    fs.writeFileSync(name(f), Buffer.from(b64, 'base64')); done++;
    if (done % 10 === 0 || done === todo.length) { const s = (Date.now() - t0) / 1000; console.log(`  ${done}/${todo.length}  ${(done / s).toFixed(2)} fps  eta ${Math.round((todo.length - done) / (done / s))} s`); }
  }
}
const pages = [probe];
for (let i = 1; i < WORKERS && i < todo.length; i++) pages.push(await openPage(browser));
await Promise.all(pages.map(worker));
await browser.close(); server.close();
const left = todo.length - done;
if (left > 0) console.log(`PARTIAL: ${done} rendered, ${left} left. Run the same command again with --resume to continue.`);
else console.log(`done in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
if (process.env.CI || left > 0) process.exitCode = left > 0 ? 3 : 0;
