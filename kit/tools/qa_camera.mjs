#!/usr/bin/env node
// qa_camera.mjs — camera smoothness check straight from web/story.js (no render needed).
//   node tools/qa_camera.mjs            (run from the project folder)
// Flags, per shot: jolts (speed changes faster than 6 deg per frame per frame inside a shot) and moves faster than
// 30 deg per frame (even with motion blur these strobe). Fix by lengthening that key's `glide`, moving its pos/look closer,
// or using `via` to round a sharp turn. Shot changes (dissolve/whip/cut) are not counted.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
process.removeAllListeners('warning');
const S = await import(pathToFileURL(path.resolve('web/story.js')).href);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = v => Math.hypot(...v);
function speed(f) {   // deg of view change per frame around frame f
  const a = S.camAt(f), b = S.camAt(f + 1), da = sub(a.look, a.pos), db = sub(b.look, b.pos), La = len(da), Lb = len(db);
  const ang = Math.acos(Math.max(-1, Math.min(1, (da[0] * db[0] + da[1] * db[1] + da[2] * db[2]) / (La * Lb)))) * 180 / Math.PI;
  return ang + (len(sub(b.pos, a.pos)) / Math.max(0.5, La)) * 180 / Math.PI + Math.abs((b.fov ?? 40) - (a.fov ?? 40)) * 0.5 + Math.abs((b.roll || 0) - (a.roll || 0));
}
const shotOf = f => S.SHOTS.find(s => f >= s.a && f < s.b);
let bad = 0;
for (const sh of S.SHOTS) {
  const v = []; for (let f = sh.a; f < sh.b - 1; f++) v.push(speed(f));
  const jolts = [], fast = [];
  for (let i = 1; i < v.length; i++) if (Math.abs(v[i] - v[i - 1]) > 6) jolts.push(sh.a + i);
  v.forEach((x, i) => { if (x > 30) fast.push(sh.a + i); });
  const peak = Math.max(...v, 0), still = v.filter(x => x < 0.02).length / Math.max(1, v.length);
  const msg = [];
  if (jolts.length) msg.push(`jolts at f${[...new Set(jolts)].slice(0, 6).join(', f')}`);
  if (fast.length) msg.push(`too fast (>30 deg/f) f${fast[0]}-f${fast[fast.length - 1]}`);
  if (still > 0.17) msg.push(`camera parked ${Math.round(still * 100)}% of the shot`);
  if (msg.length) bad++;
  console.log(`${(sh.id + '').padEnd(12)} f${String(sh.a).padStart(5)}-${String(sh.b).padEnd(5)} peak ${peak.toFixed(1).padStart(5)} deg/f  ${msg.length ? 'FIX ' + msg.join('; ') : 'ok'}`);
}
// Advisory (not a fail): pull-backs, the camera backing away along its view (or widening) without turning, so the
// picture zooms OUT. qa_motion.py wants 'pull-back frames %' >= 14 on the finished video; it measures the whole picture's
// flow, which people and parallax dilute, so the camera-side share is converted with 0.53 (calibrated on a finished Short:
// 13.7 % camera -> 7.25 % measured).
{ const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], tn = c => Math.tan(((c.fov ?? 40) * Math.PI / 180) / 2);
  let n = 0, pb = 0; const per = [];
  for (const sh of S.SHOTS) { let k = 0; for (let f = sh.a; f < sh.b - 1; f++) { const a = S.camAt(f), b = S.camAt(f + 1); n++;
      const da = sub(a.look, a.pos), db = sub(b.look, b.pos), La = len(da), Lb = len(db);
      const turn = Math.acos(Math.min(1, dot(da, db) / (La * Lb))) * 180 / Math.PI, back = -dot(sub(b.pos, a.pos), da) / (La * La) + Math.log(tn(b) / tn(a));
      if (back > 0.0008 && turn < 0.5) { pb++; k++; } } per.push([sh.id, k]); }
  const est = 0.53 * 100 * pb / Math.max(1, n);
  console.log(`pull-back frames ~${est.toFixed(1)}% expected in the video (aim >= 14%)` + (est < 14 ? `  ADVICE add pull-back reveals: a key that ends farther back or wider on the same subject (glide 20-45, ease 'smoother'), or creep: -0.003 on a hold. Shots with none: ${per.filter(p => !p[1]).map(p => p[0]).slice(0, 8).join(', ')}` : ''));
}
// Advisory: FLOW, how much of the time the camera is really travelling (>= 1.2 deg/frame of view change). Measured on top
// story Shorts (Ricks Clips "Why Perfect Railroads Don't Work"): ~75 % of frames, moves of 1-1.5 s that cruise at an even
// speed with short settles. A story built from quick 0.5 s moves plus slow drifts lands near 25 % and looks static next to it.
{ let n = 0, go = 0; const per = [];
  for (const sh of S.SHOTS) { let k = 0, m = 0; for (let f = sh.a; f < sh.b - 1; f++) { m++; n++; if (speed(f) >= 1.2) { go++; k++; } } per.push([sh.id, m ? k / m : 1]); }
  const pct = 100 * go / Math.max(1, n), low = per.filter(p => p[1] < 0.45).sort((a, b) => a[1] - b[1]).map(p => `${p[0]} ${Math.round(p[1] * 100)}%`);
  console.log(`flow: camera travelling ${pct.toFixed(0)}% of frames (top Shorts ~75%, aim >= 55%)` + (pct < 55 ? `  ADVICE longer flowing moves: a key every 30-45 frames with glide 24-40 (ease 'flow', the default), so a new move starts as the last one settles. Slowest shots: ${low.slice(0, 6).join(', ')}` : ''));
}
console.log(bad ? `\n${bad} shot(s) to smooth: lengthen the glide into the flagged key, or bring pos/look closer.` : '\nPASS camera is smooth');
process.exit(bad ? 1 : 0);
