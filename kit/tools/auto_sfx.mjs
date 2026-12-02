#!/usr/bin/env node
// auto_sfx.mjs — whooshes that follow the camera, read straight from web/story.js (run from the project folder).
//   node tools/auto_sfx.mjs [--gain 1]
// Writes work/auto_sfx.json. audio.py mixes it in automatically (set "auto_moves": false in cues.json to skip it), and
// drops any auto cue within 0.3 s of a whoosh/swish you placed by hand. Fast camera moves get a synth whoosh shaped to the
// move (length and loudness follow its speed), whips get a swish, dissolves a soft air whoosh. Rate-limited so it never
// turns into a constant wash (about 1 per 0.8 s at most).
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
process.removeAllListeners('warning');
const args = process.argv.slice(2), gi = args.indexOf('--gain'), G = gi >= 0 ? parseFloat(args[gi + 1]) : 1;
const S = await import(pathToFileURL(path.resolve('web/story.js')).href);
const FPS = 30, sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = v => Math.hypot(...v);
function speed(f) {
  const a = S.camAt(f), b = S.camAt(f + 1), da = sub(a.look, a.pos), db = sub(b.look, b.pos), La = len(da), Lb = len(db);
  const ang = Math.acos(Math.max(-1, Math.min(1, (da[0] * db[0] + da[1] * db[1] + da[2] * db[2]) / (La * Lb)))) * 180 / Math.PI;
  return ang + (len(sub(b.pos, a.pos)) / Math.max(0.5, La)) * 180 / Math.PI + Math.abs((b.fov ?? 40) - (a.fov ?? 40)) * 0.5;
}
const cues = [];
for (const sh of S.SHOTS) {
  if (sh.a > 0 && sh.in === 'whip') cues.push({ t: (sh.a - 3) / FPS, prio: 3, c: { sound: 'sfx/whoosh/swish-7', gain: 0.75 * G } }, { t: (sh.a - 4) / FPS, prio: 3, c: { type: 'whoosh', dur: 0.35, gain: 0.45 * G } });
  else if (sh.a > 0 && sh.in === 'dissolve') cues.push({ t: (sh.a - 2) / FPS, prio: 1, c: { type: 'whoosh', dur: 0.55, gain: 0.28 * G } });
  else if (sh.a > 0 && !sh.in) cues.push({ t: (sh.a - 1) / FPS, prio: 1, c: { sound: 'sfx/whoosh/swish-3', gain: 0.4 * G } });   // hard cut: a light swish
  // camera moves inside the shot: runs of frames faster than 2.5 deg/frame
  let f = sh.a + 1;
  while (f < sh.b - 2) {
    if (speed(f) < 2.5) { f++; continue; }
    let g = f, peak = 0; while (g < sh.b - 1 && speed(g) >= 0.8) { peak = Math.max(peak, speed(g)); g++; }
    let s0 = f; while (s0 > sh.a && speed(s0 - 1) > 0.6) s0--;
    const dur = Math.min(1.2, Math.max(0.3, (g - s0) / FPS));   // slow cranes get a long, quiet air whoosh
    cues.push({ t: s0 / FPS - 0.04, prio: 2, c: { type: 'whoosh', dur: +dur.toFixed(2), gain: +(Math.min(0.8, 0.3 + peak / 35) * G).toFixed(2) } });
    f = g + 1;
  }
}
cues.sort((a, b) => a.t - b.t);
const out = []; let last = -9;
for (const q of cues) {
  if (q.t - last < 0.8) { if (out.length && q.prio > out[out.length - 1].prio && q.t - out[out.length - 1].t < 0.3) out.pop(); else if (q.prio < 3) continue; }
  out.push(q); last = q.t;
}
const sfx = out.map(q => ({ at: +Math.max(0, q.t).toFixed(3), ...q.c, auto: true }));
fs.mkdirSync('work', { recursive: true });
fs.writeFileSync('work/auto_sfx.json', JSON.stringify(sfx, null, 1));
const dur = S.FRAMES / FPS;
console.log(`auto_sfx: ${sfx.length} camera/transition whooshes over ${dur.toFixed(1)} s (${(sfx.length / dur * 10).toFixed(1)} per 10 s) -> work/auto_sfx.json`);
